// The Lookout's world as it is drawn: ONE module for the headset page (app.js) and the PC view (view.js), so that they cannot differ (engine rule).
// DESIGN.md 17: the simulator's own scene code draws the house, the animals and the weather (sim/scene.js, loaded unchanged under three r170 with a THREE shim: L.SceneParts), all of it
// inside ONE THREE.Group, `feeder`, placed at the Document's feeder pose. That group IS the house -> room transform: the simulator's numbers (house frame: the pole at the origin, the
// front +Z) are used as they are, nothing is mapped by hand. The birds (instanced, for the Quest), the rail, the truth tags and the camera are children of the same group.
// What it draws comes from shared things only: the Document and the simulator's frames (the page's L.RemoteWorld, sim.js). Nothing is simulated. No material, light or geometry is
// made after createLookout(); nothing is allocated per frame (DESIGN.md 14).
import { materials } from '../look/look.js';
import * as P3 from '../look/props3d.js';
import { createBirds } from './birds.js';
import { createRail } from './labels.js';
import { createLight } from './light.js';
import { createConsole } from './console3d.js';
import { createTruth } from './truth.js';
import { createPhone } from './phone3d.js';
import { createCamShot } from './camshot.js';
import { createDock } from './instruments3d.js';
import { createProps, plaque } from './props3d.js';
import { mergeStatic } from './merge.js';

export function createLookout({ THREE, L, LK, parent, scene, renderer, lights = null, life = () => {}, emit = null, sim, phoneApp = null, instruments = null }) {
  const mats = materials(THREE);
  const light = createLight({ THREE, scene, renderer, lights });
  const SP = L.SceneParts;

  // ---- the feeder's group: the simulator's house, animals and weather, placed by the Document's `feeder` pose
  const feeder = new THREE.Group(); feeder.name = 'feeder'; parent.add(feeder);
  const house = SP.buildHouse(feeder), precip = SP.buildPrecip(feeder);
  const POLE = L.POLE_H - 0.01, pole = house.grp.children.find((c) => c.geometry && c.geometry.parameters && c.geometry.parameters.radiusTop === 0.02 && Math.abs(c.geometry.parameters.height - POLE) < 1e-9);   // (scene.js's pole: 0 to POLE)
  const squirrel = SP.makeSquirrel(), cat = SP.makeCat(), hawk = SP.makeHawk();
  for (const o of [squirrel, cat, hawk]) { o.visible = false; feeder.add(o); }
  const rail = createRail({ THREE, L, parent: feeder, mats });
  const birds = createBirds({ THREE, L, parent: feeder });
  const truth = createTruth({ THREE, L, parent: feeder, house: house.grp, mats });
  const camshot = emit ? createCamShot({ THREE, L, feeder, scene, renderer, sim, house, emit, life }) : null;

  // ---- the waiting branch, placed by the Document's `branch` pose; its tips are the garden the host gives the simulator (host.js), so check them against the table the host uses
  const branch = P3.waitingBranch(THREE, mats, LK.BRANCH.seed); branch.name = 'branch'; parent.add(branch); mergeStatic(THREE, branch);
  { let worst = 0; const tips = branch.userData.perches; tips.forEach((p, i) => { const t = LK.BRANCH.tips[i]; worst = Math.max(worst, Math.hypot(p.x - t[0], p.y - t[1], p.z - t[2])); });
    life(`lookout: branch tips ${tips.length}, the host's table is off by up to ${(worst * 1000).toFixed(2)} mm`); if (worst > 0.001 || tips.length !== LK.BRANCH.tips.length) life('lookout: THE BRANCH TIPS DISAGREE WITH branch.js (run tools/make-branch-tips.js)'); }

  const con = createConsole({ THREE, L, LK, parent, mats });
  const dock = createDock({ THREE, parent, mats, app: instruments });
  const props = createProps({ THREE, LK, parent, mats });
  const phone = createPhone({ THREE, L, LK, parent, mats, app: phoneApp });
  // name plates: what each thing is and how to use it (the props' are on their table)
  { const p = plaque(THREE, 'World console', 'Runs the world: speed, time, events, faults. Press its buttons. Pinch its rim to move it.', 0.24); p.position.set(0, -0.2, 0.17); p.rotation.x = -0.3; con.rig.add(p); }
  { const p = plaque(THREE, 'The owner\'s phone', 'The real Lookout app. Tap and drag the screen. Pinch its frame to move it.', 0.2); p.position.set(0, -0.255, 0.215); p.rotation.x = -0.5; phone.rig.add(p); }
  { const p = plaque(THREE, 'Instruments', 'What the feeder measures. Tap a tab. Pinch its frame or stand to move it.', 0.2); p.position.set(0, -0.42, -0.045); dock.rig.add(p); }

  // ---- placing things (only when their pose changed)
  const placed = { f: [NaN, NaN, NaN], b: [NaN, NaN, NaN] };
  const place = (obj, key, p) => {
    const a = placed[key];
    if (a[0] === p.x && a[1] === p.y && a[2] === p.yaw && a[3] === (p.z || 0)) return;
    a[0] = p.x; a[1] = p.y; a[2] = p.yaw; a[3] = p.z || 0;
    obj.position.set(p.x, p.z || 0, -p.y);
    if (key === 'f' && pole) { const z = p.z || 0; pole.scale.y = (POLE + z) / POLE; pole.position.y = POLE / 2 - z / 2; }      // (a lifted feeder: its pole grows down to the floor)
    // the feeder's house frame has its front on +Z, which must face the common heading yaw: THREE rotation.y = yaw + pi/2; the branch group is turned by its yaw directly (flight.js branchTips)
    obj.rotation.y = key === 'f' ? p.yaw + Math.PI / 2 : p.yaw;
    obj.updateMatrixWorld(true);
  };
  const putAnimal = (o, s) => { o.visible = !!s; if (s) { o.position.set(s.pos[0], s.pos[1], s.pos[2]); o.rotation.y = s.yaw; } };   // (the simulator's scene.js update does the same)
  let railLang = null, railSnap = null, xray = null;
  const camF = [0, 0, 0], tmp = new THREE.Vector3();

  // doc: the Document (session.doc); t: the SERVER's clock in seconds (the birds' flourishes follow it, so that every page shows the same flap and the same head turn at the same moment);
  // cam: the camera's place in the world, [x, y, z] THREE; ctx: { touches, phoneTouches (this page's board touches at the console and the phone), rank (0: the PC view, 1 + slot: a
  // player: who makes the camera picture), perfMs, dt }
  function update(doc, t, cam, ctx) {
    const fp = doc.feeder || LK.DEFAULT_FEEDER;
    place(feeder, 'f', fp);
    place(branch, 'b', doc.branch || LK.defaultBranch(fp));
    const g = doc.game || {}, lang = g.lang || 'en', w = sim.world;
    if (w && w.cur) {
      const rs = w.renderState(), l = w.nature.loads(w.t); rs.cellLoads = [l.tray, ...l.perch];
      house.update(rs, w.appSnapshot(), rs.t);
      precip.update(rs.w, ctx.dt);
      putAnimal(squirrel, rs.squirrel); if (rs.squirrel && rs.squirrel.state === 'climb') { squirrel.rotation.x = -Math.PI / 2; squirrel.position.z = 0.04; } else squirrel.rotation.x = 0;
      putAnimal(cat, rs.cat); putAnimal(hawk, rs.hawk);
      tmp.set(cam[0], cam[1], cam[2]); feeder.worldToLocal(tmp); camF[0] = tmp.x; camF[1] = tmp.y; camF[2] = tmp.z;
      birds.update(rs.birds, t, camF);
      truth.update(rs.birds, !!g.truth, lang, cam, !!g.cone);
      const snap = w.appSnapshot();
      if (snap !== railSnap || lang !== railLang) { railSnap = snap; railLang = lang; rail.update(snap, lang); }
    }
    if (!!g.xray !== xray) { xray = !!g.xray; house.setXray(xray); }
    const seen = ctx.seen || { console: true, dock: true };                                 // (what this page can see: the rest is not redrawn)
    con.update(doc, sim, ctx.touches, ctx.perfMs, ctx.dt, seen.console);
    props.update(doc, sim.flags || {});
    dock.update(doc, ctx.dt); if (seen.dock) instruments.update(doc, ctx.perfMs);
    phone.update(doc, ctx.phoneTouches, ctx.perfMs, ctx.dt);
    if (camshot && w && w.cur && ctx.synced) {          // (before the server's clock is known a page's own clock would stamp the picture, and it would win for ever)
      camshot.maybe(doc, t * 1000, ctx.perfMs, ctx.rank, !!g.xray); camshot.photos(doc, !!g.xray); }
  }
  return { feeder, house, rail, branch, birds, light, mats, update, console: con, dock, props, truth, phone, camshot, squirrel, cat, hawk, precip };
}
