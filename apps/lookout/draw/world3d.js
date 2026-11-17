// The Lookout's world as it is drawn: ONE module for the headset page (app.js) and the PC view (view.js), so that they cannot differ (engine rule).
// Everything here is drawn from shared things only: the Document (where the feeder and the branch stand, what is so at the feeder, the app's snapshot)
// and the host's flock. Nothing is simulated. `parent` is the common frame as THREE: (x, z, -y), moved by this page's line-up (the PC view: the world itself).
// No material, light or geometry is made after createLookout(); nothing is allocated per frame (DESIGN.md 14).
import { materials } from '../look/look.js';
import * as P3 from '../look/props3d.js';
import { createHouse } from './feeder3d.js';
import { createBirds } from './birds.js';
import { createAnimals } from './animals.js';
import { createRail } from './labels.js';
import { createLight } from './light.js';
import { createConsole } from './console3d.js';
import { createTruth } from './truth.js';
import { createPhone } from './phone3d.js';
import { createCamShot } from './camshot.js';

export function createLookout({ THREE, L, LK, parent, scene, renderer, lights = null, life = () => {}, emit = null }) {
  const mats = materials(THREE);
  const light = createLight({ THREE, scene, renderer, lights });

  // ---- the feeder: the house on its pole, in its own group (the house frame) placed by the Document's `feeder` pose
  const feeder = new THREE.Group(); feeder.name = 'feeder'; parent.add(feeder);
  const house = createHouse(THREE, L)(feeder);
  const rail = createRail({ THREE, L, parent: feeder, mats });

  // ---- the waiting branch, placed by the Document's `branch` pose; its tips are the core's tree (host.js), so check them against the table the host uses
  const branch = P3.waitingBranch(THREE, mats, LK.BRANCH.seed); branch.name = 'branch'; parent.add(branch);
  { let worst = 0; const tips = branch.userData.perches; tips.forEach((p, i) => { const t = LK.BRANCH.tips[i]; worst = Math.max(worst, Math.hypot(p.x - t[0], p.y - t[1], p.z - t[2])); });
    life(`lookout: branch tips ${tips.length}, the host's table is off by up to ${(worst * 1000).toFixed(2)} mm`); if (worst > 0.001 || tips.length !== LK.BRANCH.tips.length) life('lookout: THE BRANCH TIPS DISAGREE WITH branch.js (run tools/make-branch-tips.js)'); }

  const birds = createBirds({ THREE, L, parent });
  const con = createConsole({ THREE, L, LK, parent, mats });
  const phone = createPhone({ THREE, L, LK, parent, mats });
  const camshot = emit ? createCamShot({ THREE, L, feeder, scene, renderer, emit, life }) : null;
  const truth = createTruth({ THREE, L, parent, house: house.grp, mats });
  const animals = createAnimals({ THREE, parent });

  // ---- placing things (only when their pose changed)
  const placed = { f: [NaN, NaN, NaN], b: [NaN, NaN, NaN] };
  const place = (obj, key, p) => {
    const a = placed[key];
    if (a[0] === p.x && a[1] === p.y && a[2] === p.yaw) return;
    a[0] = p.x; a[1] = p.y; a[2] = p.yaw;
    obj.position.set(p.x, 0, -p.y);
    // the feeder's core +Z faces the common heading yaw: THREE rotation.y = yaw + pi/2; the branch group is turned by its yaw directly (flight.js branchTips)
    obj.rotation.y = key === 'f' ? p.yaw + Math.PI / 2 : p.yaw;
  };
  let wstate = null, asnap = null, railLang = null;
  const rs = { seed: 0, capacity: 1, snowTray: 0, dirt: 0, baffle: false, bay: { fan: false, heater: 0, phoneOn: false } };

  // doc: the Document (session.doc); flock: net.js's { birds } (blended to now minus the delay) or null; t: the SERVER's clock in seconds (the birds' flourishes
  // follow it, so that every page shows the same flap and the same head turn at the same moment); cam: the camera's place in `parent`'s frame, [x, y, z] THREE
  // (for the birds' level of detail and the tags); ctx: { touches, phoneTouches (this page's board touches at the console and the phone), mineScroll (this page's finger
  // scrolls the phone), rank (0: the PC view, 1 + slot: a player: who makes the camera picture), perfMs, dt }
  let xray = null;
  function update(doc, flock, t, cam, ctx) {
    const fp = doc.feeder || LK.DEFAULT_FEEDER;
    place(feeder, 'f', fp);
    place(branch, 'b', doc.branch || LK.defaultBranch(fp));
    if (doc.wstate !== wstate) {
      wstate = doc.wstate;
      if (wstate) { rs.seed = wstate.seed; rs.capacity = wstate.capacity; rs.snowTray = wstate.snowTray; rs.dirt = wstate.dirt; rs.baffle = wstate.baffle; rs.bay.fan = wstate.fan; rs.bay.heater = wstate.heater; rs.bay.phoneOn = wstate.phoneOn; house.update(rs); }
    }
    const g = doc.game || {}, lang = g.lang || 'en';
    if (doc.asnap !== asnap || lang !== railLang) { asnap = doc.asnap; railLang = lang; rail.update(asnap, lang); }
    if (!!g.xray !== xray) { xray = !!g.xray; house.setXray(xray); }
    const list = flock ? flock.birds : EMPTY;
    birds.update(list, t, cam);
    animals.update(list);
    truth.update(list, doc.wstate, !!g.truth, lang, cam, !!g.cone);
    con.update(doc, t * 1000, ctx.touches, ctx.perfMs, ctx.dt);
    phone.update(doc, t * 1000, ctx.phoneTouches, ctx.perfMs, ctx.dt, ctx.mineScroll);
    if (camshot && doc.asnap) camshot.maybe(doc, t * 1000, ctx.perfMs, ctx.rank);
  }
  const EMPTY = [];
  return { feeder, house, rail, branch, birds, animals, light, mats, update, console: con, truth, phone, camshot };
}
