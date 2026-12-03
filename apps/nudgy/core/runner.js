// Training / test engine for the viewer's workbench. It runs the same trainer and test suite as the Node scripts,
// in time slices, and talks by messages, so it can run in a Web Worker (simulator/worker.js, full speed) or in the
// page itself (when the page is opened from disk, where browsers block workers).
//
// Commands (page -> runner):
//   {cmd: 'train', net, opts, view}  start a new training run from this network (a nets.toFile() object);
//                                  opts: Trainer options (episodes, forced, updates, iters, lr, seed, ...);
//                                  view: also send 'view' snapshots of the episode being simulated (≤ 25 per s)
//   {cmd: 'pause'} / {cmd: 'resume'}   stop / continue the run; the collected data and the optimiser state are kept
//   {cmd: 'snapshot', which}       send the current student ('latest', also mid-iteration) or the best one so far
//   {cmd: 'eval', net, nRandom, int8, teacher, id}   the test suite + nRandom held-out random episodes
// Replies (runner -> page): progress, iter (with the latest and best networks), done, paused, snapshot,
//   evalProgress, evalDone, error.
(function (N) {
  N.runner = function (post, sliceMs = 40) {
    let trainer = null, gen = null, running = false;
    let evalGen = null, evalId = null, evalOf = 0;
    let lastProg = 0;
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const fail = (e) => { running = false; evalGen = null; post({ type: 'error', message: String((e && e.stack) || e) }); };
    const info = () => ({ iter: trainer.iter, dataMin: trainer.steps / 6000, keptMin: trainer.keptSteps / 6000 });

    // Snapshots of the episode being simulated, for the viewer's training view: the world once per episode, then the
    // loco, the hand, the child's action and both commands, at most every 40 ms of real time.
    function makeWatch() {
      let epId = 0, ep = null, sent = false, last = 0, steps = 0;
      return {
        start(kind, sc, P) {
          ep = { id: ++epId, kind, floor: P.floorName, duration: sc.duration,
            obstacles: sc.world.obstacles.map((o) => ({ cx: o.cx, hx: o.hx, hz: o.hz, kind: o.kind })),
            patches: sc.world.patches.map((p) => ({ cx: p.cx, hx: p.hx, kind: p.kind })) };
          sent = false;
        },
        step(r, loop, ut) {
          steps++;
          const t = now();
          if (t - last < 40) return;
          last = t;
          const pl = loop.plant, h = pl.hand;
          post({ type: 'view', simSec: steps / 100, ep: sent ? { id: ep.id } : ep, t: r.t, x: pl.x, z: pl.z, th: pl.th,
            v: r.truth.v, ws: pl.wheelSpeed || 0, lifted: !!r.truth.lifted, u: Math.sign(r.uNext), ut: Math.sign(ut || 0),
            asleep: !!r.asleep, action: loop.action || null, actionDir: loop.actionDir || 0, hand: h.mode !== 'none' });
          sent = true;
        },
      };
    }

    function pumpTrain() {
      if (!running) return;
      const until = now() + sliceMs;
      try {
        while (now() < until) {
          const r = gen.next();
          if (r.done) {
            running = false;
            post({ type: 'done', bestIter: trainer.best ? trainer.best.iter : null, ...info() });
            return;
          }
          const p = r.value;
          if (p.phase === 'iter') {
            post({ type: 'iter', rec: p.rec, latest: N.nets.toFile(trainer.student), best: N.nets.toFile(trainer.best.gru),
              bestIter: trainer.best.iter, lossCurve: trainer.lossCurve.slice(-600), ...info() });
          } else if (now() - lastProg > 150) {
            lastProg = now();
            post({ type: 'progress', ...p, lossCurve: p.phase === 'train' ? trainer.lossCurve.slice(-600) : null, ...info() });
          }
        }
      } catch (e) { fail(e); return; }
      setTimeout(pumpTrain, 0);
    }

    function pumpEval() {
      if (!evalGen) return;
      const until = now() + sliceMs;
      try {
        while (now() < until) {
          const r = evalGen.next();
          if (r.done) { const id = evalId; evalGen = null; post({ type: 'evalDone', id, res: r.value }); return; }
          if (now() - lastProg > 150) { lastProg = now(); post({ type: 'evalProgress', id: evalId, done: r.value.done, of: evalOf }); }
        }
      } catch (e) { fail(e); return; }
      setTimeout(pumpEval, 0);
    }

    function handle(m) {
      try {
        if (m.cmd === 'train') {
          const net = N.nets.fromJSON(m.net);
          trainer = new N.trainer.Trainer(Object.assign({}, m.opts, { gru: net, watch: m.view ? makeWatch() : null }));
          gen = trainer.run();
          running = true;
          pumpTrain();
        } else if (m.cmd === 'pause') {
          running = false;
          post({ type: 'paused', ...(trainer ? info() : {}) });
        } else if (m.cmd === 'resume') {
          if (gen && !running) { running = true; pumpTrain(); }
        } else if (m.cmd === 'snapshot') {
          if (!trainer) return post({ type: 'snapshot', which: m.which, net: null });
          const g = m.which === 'best' && trainer.best ? trainer.best.gru : trainer.student;
          post({ type: 'snapshot', which: m.which, net: N.nets.toFile(g), bestIter: trainer.best ? trainer.best.iter : null, ...info(), tag: m.tag });
        } else if (m.cmd === 'eval') {
          let make;
          if (m.teacher) make = () => null;
          else {
            const net = N.nets.fromJSON(m.net);
            const q = m.int8 ? N.int8.quantize(net) : null;
            make = () => (q ? new N.int8.NNControllerInt8(q) : new N.NNController(net.clone()));
          }
          evalId = m.id; evalOf = N.scenarios.suite().length + m.nRandom;
          evalGen = N.trainer.evaluate(make, m.nRandom);
          pumpEval();
        }
      } catch (e) { fail(e); }
    }
    return { handle };
  };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
