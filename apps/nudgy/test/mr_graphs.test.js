const test = require('node:test');
const assert = require('node:assert');
const N = require('../mr/index.js');
const G = N.mr.graphs;

// a recording stand-in for CanvasRenderingContext2D
function fakeCtx() {
  const texts = [], calls = [];
  const g = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 80 }) : k === 'fillText' ? (s) => { texts.push(String(s)); } : typeof k === 'string' && !(k in t) ? () => { calls.push(k); } : t[k]), set: (t, k, v) => { t[k] = v; return true; } });
  return { g, texts, calls };
}
const pusher = (T) => (T < 0.1 || T > 0.7 ? [] : [{ id: 'R', points: [{ name: 'index', x: -0.11 + 0.3 * (T - 0.1), y: 0, z: 0.04 }] }]);

test('the big panel holds the four graphs stacked, and two buttons in its title bar', () => {
  const lay = G.layoutAll();
  assert.deepStrictEqual(lay.graphs.map((r) => r.def.id), ['speed', 'current', 'setp', 'net']);
  for (const r of lay.graphs.concat(lay.buttons)) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= lay.w && r.y + r.h <= lay.h);
  for (let i = 1; i < lay.graphs.length; i++) assert.ok(lay.graphs[i].y >= lay.graphs[i - 1].y + lay.graphs[i - 1].h, 'no overlap');
  assert.ok(lay.graphs[0].h > 180 && lay.graphs[0].w > 1200, 'each graph is far larger than the whole scope was');
  for (const b of lay.buttons) { assert.ok(b.y + b.h <= lay.graphs[0].y); assert.strictEqual(G.hit(lay, (b.x + b.w / 2) / lay.w, (b.y + b.h / 2) / lay.h), b.id); }
  assert.deepStrictEqual(lay.buttons.map((b) => b.id), ['split', 'graphsClose']);
  assert.strictEqual(G.hit(lay, 0.5, 0.5), null);
  assert.strictEqual(G.hit(lay, 1.1, 0.5), null);
});

test('a panel of its own for each graph, with a button to join them again', () => {
  for (const def of G.LIST) {
    const lay = G.layoutOne(def.id);
    assert.strictEqual(lay.graphs.length, 1); assert.strictEqual(lay.graphs[0].def.id, def.id);
    const b = lay.buttons[0];
    assert.strictEqual(b.id, 'split');
    assert.strictEqual(G.hit(lay, (b.x + b.w / 2) / lay.w, (b.y + b.h / 2) / lay.h), 'split');
  }
  // both shapes of panel keep the canvas's proportions when the page sizes them in metres
  assert.ok(G.ALL.PW > G.ONE.PW && G.ALL.W / G.ALL.H < G.ONE.W / G.ONE.H);
});

test('each graph picks a scale that fits its own signal; the network output keeps a fixed one', () => {
  const speed = G.LIST[0], net = G.LIST[3];
  assert.strictEqual(G.scaleFor([], speed), 0.25);
  assert.strictEqual(G.scaleFor([{ x0: 0.1 }, { x0: -0.2 }], speed), 0.25);
  assert.strictEqual(G.scaleFor([{ x0: 0.3 }], speed), 0.5);
  assert.strictEqual(G.scaleFor([{ x0: -1.7 }], speed), 2);
  assert.strictEqual(G.scaleFor([{ x0: 3.9 }], speed), 8);
  assert.strictEqual(G.scaleFor([{ y: 0.01 }], net), 1);
});

test('they draw from a running simulation: titles, the value now, the start and stop levels, the teacher', () => {
  const sim = new N.mr.Sim();
  let T = 0;
  for (let k = 0; k < 300; k++) { T += 0.01; sim.advance(0.01, pusher(T)); }
  const a = fakeCtx();
  G.draw(a.g, G.layoutAll(), sim, { pressed: 'split', hover: 'graphsClose' });
  for (const t of ['Speed', 'Current', 'Set-point', 'Network output', 'start', 'stop', 'now', 'One panel each', 'Back into the panel']) assert.ok(a.texts.includes(t), t);
  assert.ok(a.texts.some((t) => /^[+−]\d\.\d\d$/.test(t)), 'a value readout');
  assert.ok(a.calls.includes('setLineDash') && a.calls.includes('stroke'));
  assert.ok(sim.hist.some((h) => h.ut === 1), 'the teacher\'s command is in the records it draws');
  const b = fakeCtx();
  G.draw(b.g, G.layoutOne('net'), sim, {});
  assert.ok(b.texts.includes('Network output') && b.texts.includes('Join') && !b.texts.includes('Speed'));
  G.draw(fakeCtx().g, G.layoutAll(), null, {});          // nothing running yet
});

test('the wrist card: a top bar with the state and one button big enough to poke, then four graphs or one', () => {
  const four = G.layoutWrist({ wristMode: 'four' }), one = G.layoutWrist({ wristMode: 'one' });
  assert.strictEqual(four.kind, 'wrist'); assert.strictEqual(four.graphs.length, 4); assert.strictEqual(one.graphs.length, 1);
  assert.deepStrictEqual(four.graphs.map((r) => r.def.id), ['speed', 'current', 'setp', 'net']);
  assert.strictEqual(G.layoutWrist(null).graphs.length, 4, 'four unless told otherwise');
  for (const lay of [four, one]) {
    const b = lay.buttons[0], cm = (px) => px / lay.w * G.WRIST.PW * 100;
    assert.strictEqual(b.id, 'wristMode');
    assert.ok(cm(b.w) >= 4 && cm(b.h) >= 1.4, `the button is ${cm(b.w).toFixed(1)} x ${cm(b.h).toFixed(1)} cm`);
    assert.strictEqual(G.hit(lay, (b.x + b.w / 2) / lay.w, (b.y + b.h / 2) / lay.h), 'wristMode');
    assert.ok(lay.status.x + lay.status.w <= b.x, 'the state text stops before the button');
    for (const r of lay.graphs) {
      assert.ok(r.x >= 0 && r.y >= b.y + b.h && r.x + r.w <= lay.w && r.y + r.h <= lay.h, 'graphs below the bar, inside the card');
      assert.strictEqual(G.hit(lay, (r.x + r.w / 2) / lay.w, (r.y + r.h / 2) / lay.h), null);
    }
  }
  assert.strictEqual(four.buttons[0].label, 'One graph'); assert.strictEqual(one.buttons[0].label, 'Four graphs');
  for (let i = 1; i < 4; i++) assert.ok(four.graphs[i].y >= four.graphs[i - 1].y + four.graphs[i - 1].h, 'one under the other');
  const sim = new N.mr.Sim({ ctrl: 'teacher' }); let T = 0;
  for (let k = 0; k < 150; k++) { T += 0.01; sim.advance(0.01, pusher(T)); }
  let c = fakeCtx(); G.draw(c.g, four, sim, {});
  for (const name of ['Speed', 'Current', 'Set-point', 'Network output', 'One graph']) assert.ok(c.texts.includes(name), name);
  assert.ok(c.texts.some((t) => /driving|stopped|waiting/.test(t)), 'the state is on the card');
  c = fakeCtx(); G.draw(c.g, one, sim, {});
  for (const name of ['Speed', 'Current', 'Set-point', 'Network', 'Four graphs']) assert.ok(c.texts.includes(name), name);
  G.draw(fakeCtx().g, four, null, {});
});
