// viewer.js: the network viewer as an engine Body (token holo, packet 3), with pretend headsets (rewritten from Project2's
// test/mr_holoshare.test.js). The viewer's nodes are in each page's XR space; on the wire they are in the common frame.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js');
const { Hub } = require('../../engine/test/hubfake.js');
const N = require('./mr/index.js');
const V = require('./viewer.js');

V.register();
const FA = { x: 0, y: 0, yaw: 0, z: 0 }, FB = { x: 1, y: 0.5, yaw: 40 * Math.PI / 180, z: 0 }, FC = { x: -0.5, y: 1, yaw: -1, z: 0 };
const graph = () => N.mr.netgraph.build(new N.mr.Sim({ ctrl: 'int8' }).ctrl);

function page(hub, name, frame, floorY) {
  const S = new M.session.Session(hub.link(name), { game: {}, player: {}, actions: [], press: () => null });
  const space = new M.align.Space(frame, floorY), holo = new N.mr.holo.Holo(graph());
  const p = { S, space, holo, hands: [], t: 0 };
  p.adapter = V.adapter(holo, space);
  p.body = new M.body.Body(S, { token: 'holo', type: 'holo', adapter: p.adapter, every: 33 });
  S.link.onBin = (b) => p.body.receive(M.wire.decode(b), p.t);
  return p;
}
function world() {
  const hub = new Hub({ bodies: ['sim', 'holo'], owned: { 1: 'sim', 3: 'holo' } });
  const pages = [page(hub, 'A', FA, 0), page(hub, 'B', FB, -0.3)];
  hub.flush(); for (const p of pages) p.S.setLined({ dist: 3 }); hub.flush();
  // the viewer stands at the same place in the room for both: 1 m in front of the common origin, 1.2 m up
  for (const p of pages) p.holo.place(p.space.commonToXr([1, 0, 1.2]), 0);
  const w = { hub, pages, t: 0 };
  w.step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      w.t += 1000 / 60;
      for (const p of w.pages) { p.t = w.t; p.body.frame(w.t, p.hands); }
      hub.flush();
      for (const p of w.pages) { p.holo.step(1 / 60, []); p.body.send(w.t); }
      hub.flush();
    }
  };
  return w;
}
// a fingertip at a node, on the floor plan of that page (XR [x, y, z] -> [x, -z, y - floorY])
const atNode = (p, k) => { const q = p.holo.nodes[k].p; return { id: 'right', points: [{ name: 'index', x: q[0], y: -q[2], z: q[1] - p.space.floorY }] }; };
const inCommon = (p, xr) => p.space.xrToCommon(xr);
const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('a hand in a node takes the viewer', () => {
  const w = world(), [a, b] = w.pages;
  w.step(2);
  assert.strictEqual(a.body.mine, true);
  b.hands = [atNode(b, 4)];
  w.step(3);
  assert.strictEqual(b.body.mine, true, 'B reached into a node and holds the viewer');
});

test('the other page sees the pushed node within 2 mm', () => {
  const w = world(), [a, b] = w.pages;
  w.step(2);
  a.holo.nodes[5].p = [a.holo.nodes[5].p[0] + 0.1, a.holo.nodes[5].p[1], a.holo.nodes[5].p[2]];     // A's hand pushed it 10 cm
  a.body.send(w.t + 100); w.hub.flush();
  const inc = b.adapter.incoming(w.t + 100);
  assert.ok(inc, 'B has what A sends');
  assert.ok(d3(inCommon(b, inc.nodes[5]), inCommon(a, a.holo.nodes[5].p)) < 0.002, 'the node is where A has it, in the room');
  assert.ok(d3(inCommon(b, [inc.anchor.x, inc.anchor.y, inc.anchor.z]), [1, 0, 1.2]) < 0.002, 'and so is the viewer');
});

test('with no viewer shown nothing is sent and nothing throws', () => {
  const hub = new Hub({ bodies: ['sim', 'holo'], owned: { 1: 'sim', 3: 'holo' } });
  const S = new M.session.Session(hub.link('A'), { game: {}, player: {}, actions: [], press: () => null }), space = new M.align.Space(FA, 0);
  const body = new M.body.Body(S, Object.assign({ token: 'holo', type: 'holo', adapter: V.adapter(() => null, space) }, V.BODY));
  const other = new M.session.Session(hub.link('B'), { game: {}, player: {}, actions: [], press: () => null });
  hub.flush(); S.setLined({ dist: 3 }); other.setLined({ dist: 3 }); hub.flush();
  for (let t = 0; t < 2000; t += 16) { body.frame(t, []); assert.strictEqual(body.send(t), false); }
});

test('a joiner whose keyframe comes before its line-up still sees the viewer', () => {
  const w = world(), [a] = w.pages;
  a.holo.place(a.space.commonToXr([0.4, -0.7, 1.0]), 0.3);
  w.step(5);
  const c = page(w.hub, 'C', null, 0.1); c.t = w.t;
  w.hub.flush(); w.hub.flush();
  c.space.set(FC, 0.1); c.S.setLined({ dist: 3 }); w.hub.flush();
  c.body.frame(w.t, []);
  const inc = c.adapter.incoming(w.t);
  assert.ok(inc && d3(inCommon(c, [inc.anchor.x, inc.anchor.y, inc.anchor.z]), [0.4, -0.7, 1.0]) < 0.002);
});

test('a joiner sees the viewer where it stands', () => {
  const w = world(), [a] = w.pages;
  a.holo.place(a.space.commonToXr([0.4, -0.7, 1.0]), 0.3);
  w.step(5);
  const c = page(w.hub, 'C', FC, 0.1); c.t = w.t;
  w.hub.flush(); c.S.setLined({ dist: 3 }); w.hub.flush(); w.hub.flush();
  const inc = c.adapter.incoming(w.t);
  assert.ok(inc, 'C got the viewer');
  assert.ok(d3(inCommon(c, [inc.anchor.x, inc.anchor.y, inc.anchor.z]), [0.4, -0.7, 1.0]) < 0.002);
});
