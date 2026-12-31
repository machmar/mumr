// WHAT A VR PLAYER GETS IN PLACE OF THE CAMERA PICTURE (an ES module; the page gives it THREE): the room as plain boxes, the people as plain
// figures, outlines of whatever is too near, and one message. What to show is blind.js; this only draws it. Rule 1: these are the real room and the
// real people in their real places, from the shared data, drawn for the one player who cannot see them.
//
//   const si = createStandins({ THREE, world, colours })          world: the floor group (floor plan (x, y, z) is THREE (x, z, -y))
//   si.update({ on, room, solids, people, warn, notice, head })   every frame: room (room.js, this page's floor plan) and its blind.solids;
//        people [{ key, slot, live, items }] (bodyproxy.js items); warn: blind.warn's sets; notice: a text or null; head [x, y, heading, height, pitch]
//
// The ROOM is a backdrop: drawn first (BACKDROP), and then the depth is put back to far, so that it hides nothing of the game, as a camera picture
// would not: the dim, the lights on the walls and a card flat on a real table work as they do over the real room. The PEOPLE are solid things.
// Nothing here uses the scene's lights (an app may switch them off): the shade is by which way a face looks.
const BACKDROP = -110, OVER = 1000;             // render orders (dim3d.js COVER_ORDER is -102)
const GREY = { floor: 0x3a3d42, ceiling: 0x2c2e32, wall: 0x6b6f76, furniture: 0x8a8e95, top: 0x8a8e95, skirt: 0x55585e, edge: 0x24262a, opening: 0xb9bdc4 };
const LOST = 0x8a8a8a, WARNING = 0xffffff, TOP_T = 0.04, BAR = 0.012;
const MAX_SPHERES = 500, MAX_TUBES = 300, SAY_W = 0.9, SAY_AHEAD = 1.2, SAY_UP = 0.2;

export function createStandins({ THREE, world, colours }) {
  const M = window.MUMR, V = (p) => new THREE.Vector3(p[0], p[2], -p[1]);
  const group = new THREE.Group(); group.name = 'standins'; group.visible = false; world.add(group);

  // ---- the room
  const roomGroup = new THREE.Group(), warnGroup = new THREE.Group(); group.add(roomGroup, warnGroup);
  const wallMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), edgeMat = new THREE.LineBasicMaterial({ color: GREY.edge }), openMat = new THREE.LineBasicMaterial({ color: GREY.opening, depthTest: false });
  const warnMat = new THREE.MeshBasicMaterial({ color: WARNING, depthTest: false, depthWrite: false, transparent: true });
  const cube = new THREE.BoxGeometry(1, 1, 1);
  // (the depth put back to far once the backdrop is there)
  const far = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ colorWrite: false, depthWrite: true, depthFunc: THREE.AlwaysDepth,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }' }));
  far.frustumCulled = false; far.renderOrder = BACKDROP + 1; group.add(far);
  const col = new THREE.Color();
  function shade(geo, hex) {
    const n = geo.attributes.normal, c = new Float32Array(n.count * 3);
    for (let i = 0; i < n.count; i++) { col.setHex(hex).multiplyScalar(n.getY(i) > 0.5 ? 1 : n.getY(i) < -0.5 ? 0.6 : Math.abs(n.getX(i)) > 0.5 ? 0.78 : 0.9); c.set([col.r, col.g, col.b], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return geo;
  }
  const put = (o, order) => { o.renderOrder = order; roomGroup.add(o); return o; };
  function addBox(b, z0, z1, hex) {
    const geo = shade(new THREE.BoxGeometry(2 * b.hx, z1 - z0, 2 * b.hy), hex);
    for (const o of [put(new THREE.Mesh(geo, wallMat), BACKDROP), put(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat), BACKDROP)]) { o.position.set(b.cx, (z0 + z1) / 2, -b.cy); o.rotation.y = b.ang; }
  }
  function flat(pts, z, hex) {
    const geo = new THREE.ShapeGeometry(new THREE.Shape(pts.map((q) => new THREE.Vector2(q[0], q[1])))); geo.rotateX(-Math.PI / 2);
    put(new THREE.Mesh(shade(geo, hex), wallMat), BACKDROP).position.y = z;
  }
  // the twelve edges of a box as bars that show over everything (a line one pixel wide is no warning in a headset)
  const m4 = new THREE.Matrix4();
  function bars(b) {
    const o = new THREE.InstancedMesh(cube, warnMat, 12), h = b.z1 - b.z0, s = [2 * b.hx, h, 2 * b.hy];
    let k = 0;
    for (let a = 0; a < 3; a++) for (const i of [-0.5, 0.5]) for (const j of [-0.5, 0.5]) {
      const at = [0, 0, 0], size = [BAR, BAR, BAR]; size[a] = s[a]; at[(a + 1) % 3] = i * s[(a + 1) % 3]; at[(a + 2) % 3] = j * s[(a + 2) % 3];
      o.setMatrixAt(k++, m4.makeScale(...size).setPosition(...at));
    }
    o.position.set(b.cx, (b.z0 + b.z1) / 2, -b.cy); o.rotation.y = b.ang; o.frustumCulled = false; o.renderOrder = OVER; o.visible = false;
    warnGroup.add(o);
  }
  let shown;
  function setRoom(room, solids) {
    if (room === shown) return;
    shown = room;
    for (const o of [...roomGroup.children]) { roomGroup.remove(o); o.geometry.dispose(); }
    for (const o of [...warnGroup.children]) { warnGroup.remove(o); o.dispose(); }
    if (!room) return;
    const kind = M.room.kind, floors = room.planes.filter((pl) => kind(pl) === 'floor'), ceilings = room.planes.filter((pl) => kind(pl) === 'ceiling');
    for (const pl of floors) flat(pl.p, pl.p[0][2], GREY.floor);
    for (const pl of ceilings.length ? ceilings : floors) flat(pl.p, M.room.ceilingHeight(room), GREY.ceiling);
    for (const b of solids) {
      if (b.kind === 'top') { addBox(b, b.z0, b.z1 - TOP_T, GREY.skirt); addBox(b, b.z1 - TOP_T, b.z1, GREY.top); } else addBox(b, b.z0, b.z1, GREY[b.kind]);
      bars(b);
    }
    for (const pl of room.planes) if (kind(pl) === 'opening') put(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pl.p.map(V)), openMat), BACKDROP);
  }

  // ---- the people: spheres and open cylinders (a capsule is a cylinder with a sphere at each end), filled again each frame
  const bodyMat = new THREE.MeshBasicMaterial();
  bodyMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vUp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vUp = normalize(mat3(instanceMatrix) * normal).y;');
    sh.fragmentShader = 'varying float vUp;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 0.72 + 0.28 * vUp;');
  };
  const mk = (geo, max) => { const o = new THREE.InstancedMesh(geo, bodyMat, max); o.setColorAt(0, col.setHex(LOST)); o.frustumCulled = false; o.count = 0; group.add(o); return o; };
  const spheres = mk(new THREE.SphereGeometry(1, 16, 12), MAX_SPHERES), tubes = mk(new THREE.CylinderGeometry(1, 1, 1, 16, 1, true), MAX_TUBES);
  const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.05, 6, 32).rotateX(Math.PI / 2), warnMat, 24); rings.frustumCulled = false; rings.renderOrder = OVER; rings.count = 0; group.add(rings);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const at = (v, p) => v.set(p[0], p[2], -p[1]);
  function setPeople(people, warned) {
    let ns = 0, nt = 0, nr = 0;
    const ball = (p, r) => { if (ns < MAX_SPHERES) { spheres.setMatrixAt(ns, m4.compose(at(a, p), one, s.set(r, r, r))); spheres.setColorAt(ns++, col); } };
    const ring = (p, r) => { if (nr < 24) rings.setMatrixAt(nr++, m4.compose(at(a, p), one, s.set(r, r, r))); };
    for (const p of people) {
      col.setHex(p.live ? colours[p.slot % colours.length] : LOST);
      for (const it of p.items) {
        ball(it.a, it.r);
        if (it.kind !== 'capsule') continue;
        ball(it.b, it.r);
        d.subVectors(at(b, it.b), at(a, it.a)); const len = d.length();
        if (len < 1e-5 || nt >= MAX_TUBES) continue;
        q.setFromUnitVectors(up, d.multiplyScalar(1 / len));
        tubes.setMatrixAt(nt, m4.compose(a.add(b).multiplyScalar(0.5), q, s.set(it.r, len, it.r))); tubes.setColorAt(nt++, col);
      }
      if (warned.has(p.key) && p.items.length > 2) { const [head, chest, legs] = p.items; ring(head.a, head.r); ring(chest.a, chest.r); ring(legs.b, legs.r); }      // (bodyproxy.js: the head, the chest, the legs)
    }
    spheres.count = ns; tubes.count = nt; rings.count = nr;
    for (const o of [spheres, tubes, rings]) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
    // the label over whoever is lost
    const lost = people.filter((p) => !p.live && p.items.length);
    while (labels.length < lost.length) { const l = new THREE.Sprite(new THREE.SpriteMaterial({ map: textOf('not tracked', 384, 80).tex, depthTest: false })); l.scale.set(0.36, 0.075, 1); l.renderOrder = OVER; labels.push(l); group.add(l); }
    labels.forEach((l, i) => { l.visible = i < lost.length; if (l.visible) { const h = lost[i].items[0]; l.position.set(h.a[0], h.a[2] + h.r + 0.1, -h.a[1]); } });
  }
  const labels = [];

  // ---- the words
  function textOf(text, w, h) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv);
    cv.width = w; cv.height = h; tex.colorSpace = THREE.SRGBColorSpace;
    const draw = (t) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#111111'; g.textAlign = 'center'; g.textBaseline = 'middle';
      let px = h * 0.6, lines;
      for (; ; px -= 2) {                                                  // (the biggest letters that fit, over as many lines as they need)
        g.font = `600 ${px}px system-ui, sans-serif`; lines = [''];
        for (const word of t.split(' ')) { const k = lines.length - 1, more = lines[k] ? `${lines[k]} ${word}` : word; if (g.measureText(more).width <= w * 0.92 || !lines[k]) lines[k] = more; else lines.push(word); }
        if (px <= 12 || (lines.length * px * 1.25 <= h * 0.9 && lines.every((l) => g.measureText(l).width <= w * 0.92))) break;
      }
      lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * px * 1.25)); tex.needsUpdate = true;
    };
    draw(text);
    return { tex, draw };
  }
  let said = null, words = null, board = null;
  function setNotice(text, head) {
    if (board) board.visible = !!text;
    if (!text) return;
    if (!board) {
      words = textOf(text, 1152, 256); said = text;
      board = new THREE.Mesh(new THREE.PlaneGeometry(SAY_W, SAY_W * 256 / 1152), new THREE.MeshBasicMaterial({ map: words.tex, depthTest: false, transparent: true })); board.renderOrder = OVER + 1; group.add(board);
    }
    if (text !== said) { said = text; words.draw(text); }
    // (in front of the eyes wherever they look, a little above the middle: somebody who looks at the floor must see it too)
    const p = head[4] || 0, f = Math.cos(p) * SAY_AHEAD - Math.sin(p) * SAY_UP;
    board.position.set(head[0] + Math.cos(head[2]) * f, head[3] + Math.sin(p) * SAY_AHEAD + Math.cos(p) * SAY_UP, -(head[1] + Math.sin(head[2]) * f));
    board.rotation.set(p, head[2] - Math.PI / 2, 0, 'YXZ');
  }

  return {
    group,
    update({ on, room, solids, people, warn, notice, head }) {
      group.visible = on;
      if (!on) return;
      setRoom(room, solids);
      warnGroup.children.forEach((o, i) => { o.visible = warn.solids.has(i); });
      setPeople(people, warn.people);
      setNotice(notice, head);
    },
  };
}
