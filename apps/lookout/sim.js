// The page's mirror of the simulator's world: the simulator's own L.RemoteWorld, filled from the messages the host relays as Document things (doc.js simfull, simf, simd,
// simsnap, simset), exactly as the simulator's view/main.js fills it from its server. One per page; every page holds the same world. No THREE, no DOM.
//   const sim = createSim(L);   every frame: sim.update(session.doc)   then sim.world (null until the simulator has spoken), sim.speed, sim.ff, sim.calls (the calls that arrived since the last update)
export function createSim(L) {
  const S = { world: null, worldId: null, scenario: '', scenarioName: '', speed: 1, ff: null, settings: null, calls: [], flags: {}, frames: 0, resets: 0 };
  let f = null, d = null, snap = null, set = null;
  S.update = (doc) => {
    S.calls.length = 0;
    const full = doc.simfull;
    if (full && full.worldId !== S.worldId && full.frame && full.dock && full.snap) {      // the start (or another world: a new scenario, a reset): build the mirror again
      S.world = new L.RemoteWorld(full, full.scenario); S.worldId = full.worldId; S.scenario = full.scenario; S.scenarioName = L.SCENARIOS[full.scenario].name; S.settings = full.settings;
      S.speed = full.frame.sim ? full.frame.sim.speed : 1; S.flags = full.dock.flags || {}; f = full.frame; d = full.dock; snap = full.snap; set = null; S.resets++;
    }
    const w = S.world; if (!w) return false;
    const mf = doc.simf;
    if (mf && mf !== f && mf.sim && mf.sim.worldId === S.worldId) { f = mf; for (const c of w.onFrame(mf)) S.calls.push(c); S.speed = mf.sim.speed; S.ff = mf.sim.ff; S.frames++; }
    const md = doc.simd; if (md && md !== d) { d = md; w.onDock(md); S.flags = md.flags || {}; }
    const ms = doc.simsnap; if (ms && ms !== snap && ms.snap && ms.snap.worldId === S.worldId) { snap = ms; w.snap = ms.snap; }
    const mt = doc.simset; if (mt && mt !== set) { set = mt; S.settings = mt.settings; }
    return true;
  };
  return S;
}

// The simulator's scene.js is three r128 code that uses the global THREE: it is loaded unchanged under r170 with the same shim as Project4's docs/mumr/lookdev.html (THREE as a plain object
// plus OrbitControls). It only adds L.SceneParts (the house, the animals, the precipitation builders); its own L.Scene (canvas, renderer, camera) is not used.
export function loadSimScene(THREE, OrbitControls) {
  window.THREE = Object.assign({}, THREE, { OrbitControls });
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'sim/scene.js'; s.onload = ok; s.onerror = () => no(new Error('sim/scene.js did not load')); document.head.appendChild(s); });
}
