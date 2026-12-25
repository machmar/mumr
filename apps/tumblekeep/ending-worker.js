// Works out how both giants of a map break (ending.js), beside the page: it takes a second or more on a headset, and is ready long before a match ends.
//   gets { table, map, height, features, trees, parts: { giant, eyelids } }; answers [side 0's, side 1's], their lists as arrays for the graphics card, y up as THREE wants it
importScripts('/mumr/util.js', '/mumr/physics.js', 'maps.js', 'models/giants.js', 'belly.js', 'log.js', 'course.js', 'models/kit.js', 'post.js', 'screw.js', 'land.js', 'ending.js');
const up = (v) => [v[0], v[2], -v[1]], points = (P) => { const o = new Float32Array(P.length); for (let k = 0; k < P.length; k += 3) { o[k] = P[k]; o[k + 1] = P[k + 2]; o[k + 2] = -P[k + 1]; } return o; };
onmessage = ({ data }) => {
  const T = globalThis.TUMBLE, L = T.landscape(data.table, data.map, data.height, data.features, data.trees);
  postMessage([0, 1].map((k) => {
    const e = T.ending(L, k, data.parts), join = (list) => { const o = new Uint16Array(4 * list.length); list.forEach((b, i) => { o[4 * i] = b; }); return o; };
    return Object.assign(e, { lids: e.lids.map((l) => Object.assign(l, { at: up(l.at), axis: up(l.axis) })), light: e.light.map((l) => Object.assign(l, { p: up(l.p), n: up(l.n) })),
      stone: { p: points(e.stone.p), n: points(e.stone.n), r: points(e.stone.r), m: points(e.stone.m), w: new Float32Array(e.stone.w), t: new Float32Array(e.stone.t), s: new Float32Array(e.stone.s), b: join(e.stone.b), limb: e.stone.limb }, cracks: { p: points(e.cracks.p), b: join(e.cracks.b), d: new Float32Array(e.cracks.d), eye: new Float32Array(e.cracks.eye) } });
  }));
};
