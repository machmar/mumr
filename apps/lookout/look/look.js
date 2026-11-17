// Lookout MR: the look. Design tokens, material recipes and the light rules, in one place.
// An ES module with no imports; THREE is handed in where it is needed. Copy it to apps/lookout/look/look.js unchanged.
// DESIGN.md section 3 explains every value here. Change a value here, never a copy of it in another file.
//
//   VOICE          the two voices: WORLD (the exhibit: console, truth labels) and PRODUCT (the app: phone, mass tags)
//   CALL           call type -> colour (the app's own tokens, so a ring over a bird matches the app's chip)
//   FONT           canvas font families (bundle the woff2 files, see DESIGN.md 3.4)
//   SIZE           text sizes in metres of glyph height at a viewing distance, and the tag's scale rule
//   MOTION         durations and easings for everything that is not a bird
//   PAL            the colours of the physical things (house, props, console wood)
//   materials(THREE, env)   every shared material, created once (no material is ever made later: no shader compiles in XR)
//   sky(sunElev, cloud)     the room's dim, warmth and the sky light's colour for the sun's elevation (DESIGN.md 3.6)
//   shade(kind, dim)        how much a virtual thing darkens with the room
//   ease                    the easing functions MOTION names

export const VOICE = {
  // WORLD: what is really happening. Cream "chalk" on smoked glass, mono numerals, one amber accent.
  world: {
    glass0: '#101814', glass1: '#1b2620', ink: '#efe8d8', mute: '#aaa393', faint: '#6f6c63',
    line: 'rgba(239,232,216,0.14)', well: 'rgba(0,0,0,0.28)', accent: '#f2b45a', accentGlow: 'rgba(242,180,90,0.22)',
    ok: '#8fd3a8', warn: '#f2b45a', bad: '#ef7c7c',
  },
  // PRODUCT: what the Lookout app knows. The app's light-theme tokens (simulator/app.html :root), unchanged.
  product: {
    bg: '#eef1ec', card: '#ffffff', ink: '#18211c', mute: '#5f6c64', faint: '#8d9891', line: '#e1e6df',
    green: '#2d5a43', green2: '#e2efe6', orange: '#d9692b', orange2: '#fbe9dd', violet: '#6d52b3', violet2: '#ece7f8',
    red: '#c13d3d', red2: '#f8e1e1', blue: '#2f73a8', blue2: '#e0edf7', yellow: '#c79a12', yellow2: '#fbf2d4',
  },
};

// Call type -> [ring colour (bright, for over a bird in a dim room), app chip colour]. Same names as the core's call types.
export const CALL = {
  song: ['#7fd39f', VOICE.product.green],
  call: ['#7bb9e8', VOICE.product.blue],     // contact call
  food: ['#f0935a', VOICE.product.orange],   // the sparrow's chirrup
  alarm: ['#ff6b6b', VOICE.product.red],
  scold: ['#b49cf0', VOICE.product.violet],  // mobbing "chur"
};

export const FONT = {
  display: '"Bricolage Grotesque", "Segoe UI", system-ui, sans-serif',   // product headlines (the app's)
  ui: 'Inter, "Segoe UI", system-ui, sans-serif',                         // all running text, both voices
  mono: '"IBM Plex Mono", ui-monospace, Consolas, monospace',             // world numbers: clock, truth, tiles, small caps
};

// Legibility on Quest 3 (about 20-25 px per degree): body text at least 0.75 deg of glyph height, small caps at least 0.55 deg.
// deg -> metres at distance d: h = d * tan(deg).
export const SIZE = {
  minBodyDeg: 0.75, minCapsDeg: 0.55, clockDeg: 3.2,
  // a floating tag keeps its angular size between 0.6 m and 2.5 m, and shrinks like a real thing closer than 0.6 m
  tag: { w: 0.064, h: 0.024, near: 0.6, far: 2.5, lift: 0.055 },   // metres at 0.6 m; lift = above the bird's head
  ring: { r0: 0.012, r1: 0.075, life: 0.7, width: 0.0035 },        // call ring: grows r0 -> r1 over life (s)
  consoleW: 0.60, consoleH: 0.40, consoleTex: [2048, 1366],          // the glass face, 1024 x 683 layout units at 2x
  phoneScreen: [0.3487, 0.1609], phoneTex: [1080, 2340],             // 15" at 19.5:9
};

export const MOTION = {
  press: { ms: 90, scale: 0.96, darken: 0.12 },   // a pressed control, while touched (web app: same)
  release: { ms: 160 },
  panel: { ms: 220, ease: 'outCubic' },            // a cover opening, a banner sliding down, a tab changing
  tagIn: { ms: 180, ease: 'outCubic' }, tagOut: { ms: 260, ease: 'inCubic' },
  dimFade: { ms: 4000 },                           // the room light never snaps (spec 25)
  consoleTurn: { degPerS: 20 },                    // the console turns lazily to the players
  status: { sendingMs: 600, confirmedHoldMs: 1800 }, // "Sending to the feeder..." then "Feeder confirmed"
};

export const ease = {
  linear: (x) => x,
  outCubic: (x) => 1 - (1 - x) ** 3,
  inCubic: (x) => x * x * x,
  inOutSine: (x) => 0.5 - 0.5 * Math.cos(Math.PI * x),
  outBack: (x) => { const c = 1.4; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; },   // birds landing only
};

// Physical things. Matte, warm, a little stylised; no pure white, no pure black, nothing glossy except glass and steel.
export const PAL = {
  houseWall: 0xe8e2d0, houseBase: 0x3f5f49, houseRoof: 0x5a3b2e, tray: 0xdedad0,   // as the product CAD renders (scene.js)
  ash: 0xd9c4a0, ashDark: 0xb89c72, walnut: 0x6b4a33, steel: 0x9aa3a8, steelDark: 0x4a5056, brass: 0xc9a25a,
  ceramic: 0xe9e4da, ceramicBlue: 0x3f6e8f, jute: 0xb69a6a, juteDark: 0x8a7148, print: 0x2d5a43,
  bristle: 0xc8a46a, rubber: 0x2b2e31, felt: 0x7b8fa6, glass: 0xcfe6ee, aluminium: 0x8e9398, screenOff: 0x0b0f0d,
  branch: 0x6e5a48, branchLight: 0x8b7560, cream: 0xefe8d8, amber: 0xf2b45a,
};

export function materials(THREE, env = null) {
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.75, metalness: o.m ?? 0, envMap: env, envMapIntensity: o.env ?? 0.6,
    transparent: !!o.op, opacity: o.op ?? 1, depthWrite: o.dw ?? true, side: o.side ?? THREE.FrontSide, emissive: o.e ?? 0x000000, emissiveIntensity: o.ei ?? 1 });
  return {
    ash: std(PAL.ash, { r: 0.62 }), ashDark: std(PAL.ashDark, { r: 0.66 }), walnut: std(PAL.walnut, { r: 0.55 }),
    steel: std(PAL.steel, { r: 0.32, m: 0.85, env: 1 }), steelDark: std(PAL.steelDark, { r: 0.4, m: 0.8 }), brass: std(PAL.brass, { r: 0.3, m: 0.9, env: 1 }),
    ceramic: std(PAL.ceramic, { r: 0.35, env: 0.9 }), ceramicBlue: std(PAL.ceramicBlue, { r: 0.35, env: 0.9 }),
    jute: std(PAL.jute, { r: 0.95 }), juteDark: std(PAL.juteDark, { r: 0.95 }), print: std(PAL.print, { r: 0.9 }),
    bristle: std(PAL.bristle, { r: 0.9 }), rubber: std(PAL.rubber, { r: 0.7 }), felt: std(PAL.felt, { r: 1 }),
    aluminium: std(PAL.aluminium, { r: 0.38, m: 0.8, env: 1 }), screenOff: std(PAL.screenOff, { r: 0.18, m: 0.2, env: 1.2 }),
    branch: std(PAL.branch, { r: 0.95 }), cream: std(PAL.cream, { r: 0.8 }),
    glass: std(PAL.glass, { r: 0.05, op: 0.22, dw: false, env: 1.4 }),
    // lit information: never darkens with the room (MeshBasic: no light, no shader variants per light count)
    lit: (map) => new THREE.MeshBasicMaterial({ map, toneMapped: false }),
    litAlpha: (map) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
    glow: (color, op = 0.5) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
  };
}

// The sky table of spec section 25, as one function. Every page calls it with the shared clock's sun and cloud.
//   dim: the engine's room dim (0..0.92), warmth: dim3d warmth (0..0.35), colour: the sky light (hex), sunPower: 0..1
export function sky(sunElev, cloud = 0) {
  const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
  const mix = (a, b, t) => { t = Math.max(0, Math.min(1, t)); const c = (s) => [(s >> 16) & 255, (s >> 8) & 255, s & 255]; const A = c(a), B = c(b);
    return (Math.round(lerp(A[0], B[0], t)) << 16) | (Math.round(lerp(A[1], B[1], t)) << 8) | Math.round(lerp(A[2], B[2], t)); };
  const MOON = 0x5d6f9a, BLUE = 0x3e4a78, AMBER = 0xffb27a, DAY = 0xf4f1ea;
  let dim, warmth, colour;
  if (sunElev < -6) { dim = 0.85; warmth = 0; colour = MOON; }
  else if (sunElev < 0) { const t = (sunElev + 6) / 6; dim = lerp(0.85, 0.35, t); warmth = lerp(0, 0.35, t); colour = mix(BLUE, AMBER, t); }
  else if (sunElev < 10) { const t = sunElev / 10; dim = lerp(0.35, 0.1, t); warmth = lerp(0.35, 0.05, t); colour = mix(AMBER, DAY, t); }
  else { dim = 0.1 * cloud; warmth = 0; colour = DAY; }
  if (cloud > 0.7 && sunElev > -6) { dim += 0.15; warmth = 0; colour = mix(colour, 0xc9ced3, 0.5); }
  const sunPower = sunElev > 0 ? Math.min(1, sunElev / 20 + 0.15) * (1 - 0.7 * cloud) : 0;
  return { dim: Math.min(0.92, dim), warmth, colour, sunPower };
}

// How much a virtual thing darkens with the room (spec 25): props and the house a lot, birds less, information not at all.
export function shade(kind, dim) {
  if (kind === 'lit') return 1;
  return 1 - (kind === 'bird' ? 0.6 : 0.8) * dim;
}
