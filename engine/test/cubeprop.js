// For the tests written against the old cube (2026-10-22..27): the cube app's prop (props.js) with the old Cube's methods, on a page's floor
// plan (space: align.Space, or none: the common frame). The physics, the room and the hands are props.js's; only the names are the old ones.
const M = require('../client/index.js');
const C = require('../../apps/cube/cube.js');

class Cube {
  constructor(cfg = {}, Engine, space = null) {
    this.P = new M.props.Props(Object.assign({}, C.PROPS, { cfg }), Engine);
    this.sp = space && space.ok ? space : null;
    this.P.place(0, this._c([0.5, 0]));
  }
  _c(p) { return this.sp ? this.sp.toCommon(p) : p.slice(); }
  _p(c) { return this.sp ? this.sp.fromCommon(c) : c.slice(); }
  get list() { return this.P.list[0]; }
  get body() { return this.list.body; }
  get world() { return this.P.pw; }
  get cfg() { return this.P.cfg; }
  _at() { const b = this.body; return this._p([b.p[0], b.p[1], b.p[2]]); }
  get x() { return this._at()[0]; } get y() { return this._at()[1]; } get z() { return this._at()[2]; }
  set z(v) { const p = this._at(); this.body.p = this._c([p[0], p[1], v]); this.world.wake(this.body); }
  get vx() { return this.body.v[0]; } set vx(v) { this.body.v[0] = v; this.world.wake(this.body); }
  get vy() { return this.body.v[1]; } set vy(v) { this.body.v[1] = v; this.world.wake(this.body); }
  get held() { return this.list.held; }
  get onHand() { return this.list.onHand ? { id: this.list.onHand } : null; }
  get steer() { return this.list.steer; } set steer(at) { this.P.steer(0, at ? this._c(at) : null); }
  set room(r) { this.P.room = r; } get room() { return this.P.room; }
  _src(s) { return this.sp ? (s || []).map((q) => Object.assign({}, q, { points: (q.points || []).map((p) => { const c = this.sp.toCommon([p.x, p.y, p.z]); return Object.assign({}, p, { x: c[0], y: c[1], z: c[2] }); }), joints: q.joints ? q.joints.map((j) => this.sp.toCommon(j)) : undefined })) : s; }
  step(dt, t, sources) { this.P.step(dt, t, this._src(sources)); }
  place(x, y) { this.P.place(0, this._c([x, y])); }
  put(x, y, z) { this.P.place(0, this._c([x, y, z])); }
  moving() { return this.P.moving(); }
  drawn() { const d = this.P.drawn(0), p = this._p([d.x, d.y, d.z]); return Object.assign({}, d, { x: p[0], y: p[1], z: p[2] }); }
  nearest(s) { return this.P.nearest(0, this._src(s)); }
}
// the old adapter: hands on the floor plan, requests 'place' { x, y } and 'put' { x, y, z } in the common frame
function adapter(cube) {
  const a = cube.P.adapter(null, (own) => cube._src(own)), d = a.do;
  a.do = (what, args) => (what === 'put' ? d('place', { i: 0, at: [args.x, args.y, args.z] }) : what === 'place' && !args.at ? d('place', { i: 0, at: [args.x, args.y] }) : d(what, args));
  return a;
}
// the cube app's host module as it was (cube.js is the host module now: props.js hostSetup)
const HOSTMOD = { session: C.session, setup: (ctx) => M.props.hostSetup(C.props, Object.assign({ room: { local: () => null }, life: () => {} }, ctx)) };

module.exports = { Cube, adapter, HOSTMOD, C };
