/* Species that visit or are heard at a central-European garden feeder. Masses are typical values (rounded; BTO /
   literature ranges), behaviour numbers are modelling estimates (EST). Calls are drawn as time-frequency strokes
   [t0 s, dur s, f0 Hz, f1 Hz, bandwidth Hz, level 0..1]; the spectrogram and the optional synthesis use the same strokes. */
(function (g) {
  const L = (g.Lookout = g.Lookout || {});

  const rep = (n, gap, strokes) => { const out = []; for (let i = 0; i < n; i++) for (const s of strokes) out.push([s[0] + i * gap, ...s.slice(1)]); return out; };

  // shared call shapes
  const SEEE = [[0, 0.35, 7600, 7700, 250, 0.7]];                                     // aerial alarm: thin, high, hard to locate
  const CHURR = rep(6, 0.07, [[0, 0.05, 2500, 7000, 3500, 0.8]]);                      // mobbing: broadband, easy to locate

  L.SPECIES = [
    { id: 'greattit', en: 'Great tit', cz: 'sýkora koňadra', la: 'Parus major', mass: 18.0, sd: 1.1, len: 14,
      look: { head: 0x111111, cheek: 0xf2f2ee, back: 0x7f9a4a, belly: 0xf1d23c, wing: 0x6f7f8c, beak: 0x222222 },
      use: 'perch', stay: [5, 18], seedPerVisit: 0.25, flock: [1, 2], rate: 14, shy: 0.4, fattening: 0.085,
      seasons: { winter: 1, spring: 0.8, summer: 0.4, autumn: 0.9 },
      calls: {
        song: rep(4, 0.42, [[0, 0.14, 5200, 4700, 300, 0.9], [0.2, 0.16, 3300, 3100, 300, 0.85]]),   // "tea-cher"
        contact: [[0, 0.06, 4800, 4300, 500, 0.6], [0.12, 0.05, 4600, 4200, 500, 0.5]],              // "pink pink"
        alarm: SEEE, mobbing: CHURR } },
    { id: 'bluetit', en: 'Blue tit', cz: 'sýkora modřinka', la: 'Cyanistes caeruleus', mass: 11.0, sd: 0.8, len: 12,
      look: { head: 0x2f6fd0, cheek: 0xf7f7f4, back: 0x93a85a, belly: 0xf3dc4a, wing: 0x3d78c8, beak: 0x2a2a2a },
      use: 'perch', stay: [4, 14], seedPerVisit: 0.15, flock: [1, 3], rate: 12, shy: 0.35, fattening: 0.09,
      seasons: { winter: 1, spring: 0.8, summer: 0.5, autumn: 0.9 },
      calls: {
        song: [[0, 0.1, 7200, 6800, 400, 0.7], [0.15, 0.1, 7000, 6600, 400, 0.7], ...rep(8, 0.06, [[0.35, 0.04, 6000, 5000, 900, 0.75]])],
        contact: [[0, 0.08, 6500, 6200, 600, 0.55], [0.12, 0.08, 6400, 6000, 600, 0.5], ...rep(4, 0.05, [[0.3, 0.04, 4000, 3500, 1200, 0.5]])],
        alarm: SEEE, mobbing: CHURR } },
    { id: 'coaltit', en: 'Coal tit', cz: 'sýkora uhelníček', la: 'Periparus ater', mass: 9.0, sd: 0.6, len: 11,
      look: { head: 0x151515, cheek: 0xf4f4f0, back: 0x6e7378, belly: 0xd9c2a0, wing: 0x5c6268, beak: 0x222222 },
      use: 'perch', stay: [3, 9], seedPerVisit: 0.15, flock: [1, 1], rate: 5, shy: 0.5, fattening: 0.09,
      seasons: { winter: 1, spring: 0.5, summer: 0.3, autumn: 0.8 },
      calls: { song: rep(5, 0.3, [[0, 0.1, 6200, 5600, 400, 0.8], [0.13, 0.1, 5000, 5300, 400, 0.8]]),
               contact: [[0, 0.07, 7000, 6600, 500, 0.5]], alarm: SEEE, mobbing: CHURR } },
    { id: 'sparrow', en: 'House sparrow', cz: 'vrabec domácí', la: 'Passer domesticus', mass: 28.0, sd: 2.0, len: 15,
      look: { head: 0x8a8f94, cheek: 0xd8d2c4, back: 0x8a5a33, belly: 0xc9c2b4, wing: 0x7a4f2c, beak: 0x2c2a28, bib: 0x1a1a1a },
      use: 'both', stay: [25, 110], seedPerVisit: 1.4, flock: [3, 8], rate: 4, shy: 0.25, fattening: 0.06, recruits: true,
      seasons: { winter: 1, spring: 1, summer: 1, autumn: 1 },
      calls: { song: rep(6, 0.35, [[0, 0.12, 4800, 3200, 1800, 0.8]]),
               contact: [[0, 0.1, 4500, 3300, 1800, 0.6]],
               food: rep(5, 0.22, [[0, 0.1, 5000, 3400, 2200, 0.85]]),                     // "chirrup": announces food
               alarm: rep(5, 0.08, [[0, 0.06, 3000, 6000, 3000, 0.8]]), mobbing: CHURR } },
    { id: 'chaffinch', en: 'Chaffinch', cz: 'pěnkava obecná', la: 'Fringilla coelebs', mass: 24.0, sd: 1.8, len: 15,
      look: { head: 0x5f7fa0, cheek: 0xc98a70, back: 0x8c6a4a, belly: 0xd99a86, wing: 0x2e2e2e, beak: 0x9aa3ab, bar: 0xf2f2f2 },
      use: 'tray', stay: [20, 70], seedPerVisit: 0.9, flock: [1, 4], rate: 4, shy: 0.45, fattening: 0.07,
      seasons: { winter: 1, spring: 0.9, summer: 0.6, autumn: 1 },
      calls: { song: [...rep(7, 0.11, [[0, 0.07, 6000, 5200, 600, 0.75]]), [0.85, 0.25, 4500, 2500, 900, 0.85]],
               contact: [[0, 0.06, 3600, 3300, 600, 0.6]], alarm: [[0, 0.2, 2800, 3200, 300, 0.6]], mobbing: CHURR } },
    { id: 'goldfinch', en: 'Goldfinch', cz: 'stehlík obecný', la: 'Carduelis carduelis', mass: 16.0, sd: 1.0, len: 12,
      look: { head: 0xf3f3ef, face: 0xc8282a, back: 0xa07a52, belly: 0xefe6d8, wing: 0x1b1b1b, beak: 0xe6d6b8, bar: 0xf5cf1f },
      use: 'perch', stay: [30, 120], seedPerVisit: 0.8, flock: [2, 6], rate: 2.5, shy: 0.5, fattening: 0.075,
      seasons: { winter: 0.8, spring: 1, summer: 1, autumn: 1 },
      calls: { song: rep(12, 0.09, [[0, 0.06, 4000, 7500, 1500, 0.65]]), contact: rep(3, 0.1, [[0, 0.06, 5000, 4000, 1500, 0.55]]),
               alarm: SEEE, mobbing: CHURR } },
    { id: 'robin', en: 'Robin', cz: 'červenka obecná', la: 'Erithacus rubecula', mass: 18.0, sd: 1.2, len: 14,
      look: { head: 0x7d6446, face: 0xe8752e, back: 0x7d6446, belly: 0xece6dc, wing: 0x6d553a, beak: 0x1e1e1e },
      use: 'tray', stay: [8, 25], seedPerVisit: 0.4, flock: [1, 1], rate: 3, shy: 0.3, fattening: 0.08, territorial: true,
      seasons: { winter: 1, spring: 0.9, summer: 0.6, autumn: 1 },
      calls: { song: [[0, 0.2, 3500, 6500, 1200, 0.75], [0.25, 0.15, 7000, 4200, 900, 0.7], [0.45, 0.3, 2500, 5000, 1500, 0.7], [0.8, 0.2, 6000, 7500, 600, 0.6]],
               contact: rep(3, 0.25, [[0, 0.02, 7500, 6500, 2500, 0.55]]), alarm: SEEE, mobbing: rep(5, 0.2, [[0, 0.02, 7500, 6500, 2500, 0.7]]) } },
    { id: 'nuthatch', en: 'Nuthatch', cz: 'brhlík lesní', la: 'Sitta europaea', mass: 23.0, sd: 1.5, len: 14,
      look: { head: 0x6e8aa5, cheek: 0xf1ece2, back: 0x6e8aa5, belly: 0xd79a62, wing: 0x5d7690, beak: 0x2a2a2a, stripe: 0x111111 },
      use: 'perch', stay: [3, 8], seedPerVisit: 0.4, flock: [1, 1], rate: 2.5, shy: 0.4, fattening: 0.07,
      seasons: { winter: 1, spring: 0.6, summer: 0.4, autumn: 0.9 },
      calls: { song: rep(10, 0.08, [[0, 0.05, 3200, 3000, 400, 0.8]]), contact: rep(2, 0.25, [[0, 0.08, 2800, 3600, 500, 0.7]]),
               alarm: SEEE, mobbing: CHURR } },
    { id: 'greenfinch', en: 'Greenfinch', cz: 'zvonek zelený', la: 'Chloris chloris', mass: 28.0, sd: 2.0, len: 15,
      look: { head: 0x6f8f3a, cheek: 0x7f9a40, back: 0x5f7a30, belly: 0x9db04a, wing: 0x4f5f2a, beak: 0xd8c4a8, bar: 0xf0d020 },
      use: 'both', stay: [30, 90], seedPerVisit: 1.2, flock: [1, 3], rate: 1.5, shy: 0.4, fattening: 0.07,
      seasons: { winter: 1, spring: 0.9, summer: 0.8, autumn: 1 },
      calls: { song: [[0, 0.6, 3500, 3700, 1800, 0.6]], contact: rep(4, 0.08, [[0, 0.05, 3500, 2800, 900, 0.55]]),
               alarm: SEEE, mobbing: CHURR } },
    { id: 'blackbird', en: 'Blackbird', cz: 'kos černý', la: 'Turdus merula', mass: 100, sd: 8, len: 25,
      look: { head: 0x141414, cheek: 0x141414, back: 0x161616, belly: 0x1b1b1b, wing: 0x121212, beak: 0xf0a020 },
      use: 'tray', stay: [15, 60], seedPerVisit: 2.5, flock: [1, 1], rate: 1.4, shy: 0.5, fattening: 0.04,
      seasons: { winter: 1, spring: 1, summer: 0.8, autumn: 1 },
      calls: { song: [[0, 0.5, 1800, 2600, 500, 0.85], [0.6, 0.4, 2600, 1900, 500, 0.8], [1.1, 0.3, 3200, 4200, 800, 0.6]],
               contact: [[0, 0.05, 7600, 7400, 300, 0.4]], alarm: rep(6, 0.15, [[0, 0.06, 3000, 6500, 3000, 0.85]]), mobbing: rep(6, 0.15, [[0, 0.06, 3000, 6500, 3000, 0.85]]) } },
    { id: 'dove', en: 'Collared dove', cz: 'hrdlička zahradní', la: 'Streptopelia decaocto', mass: 200, sd: 15, len: 32,
      look: { head: 0xc8b8a8, cheek: 0xc8b8a8, back: 0xb8a898, belly: 0xd8ccc0, wing: 0xa89888, beak: 0x333333, collar: 0x222222 },
      use: 'tray', stay: [40, 150], seedPerVisit: 5, flock: [1, 2], rate: 0.35, shy: 0.6, fattening: 0.02, heavy: true,
      seasons: { winter: 1, spring: 1, summer: 1, autumn: 1 },
      calls: { song: rep(3, 0.5, [[0, 0.15, 520, 540, 80, 0.8], [0.18, 0.25, 600, 560, 80, 0.85]]), contact: [[0, 0.5, 600, 540, 90, 0.6]],
               alarm: [[0, 0.3, 1200, 900, 400, 0.4]], mobbing: [[0, 0.3, 1200, 900, 400, 0.4]] } },
  ];

  // heard nearby, never at the feeder
  L.HEARD_ONLY = [
    { id: 'jay', en: 'Jay', cz: 'sojka obecná', la: 'Garrulus glandarius', perHour: 0.25, hours: [7, 16], call: [[0, 0.4, 1500, 2500, 3000, 0.9]] },
    { id: 'bullfinch', en: 'Bullfinch', cz: 'hýl obecný', la: 'Pyrrhula pyrrhula', perHour: 0.3, hours: [8, 15], call: [[0, 0.3, 2200, 2000, 200, 0.6]], seasons: ['winter', 'autumn'] },
    { id: 'woodpecker', en: 'Great spotted woodpecker', cz: 'strakapoud velký', la: 'Dendrocopos major', perHour: 0.35, hours: [7, 16], call: rep(20, 0.05, [[0, 0.02, 800, 2000, 2000, 0.7]]) },
    { id: 'wren', en: 'Wren', cz: 'střízlík obecný', la: 'Troglodytes troglodytes', perHour: 0.5, hours: [6, 17], call: rep(25, 0.06, [[0, 0.04, 6000, 8000, 1500, 0.75]]) },
    { id: 'owl', en: 'Tawny owl', cz: 'puštík obecný', la: 'Strix aluco', perHour: 0.6, hours: [18, 30], call: [[0, 0.6, 700, 850, 150, 0.7], [1.6, 1.4, 800, 650, 150, 0.7]] },
    { id: 'crow', en: 'Hooded crow', cz: 'vrána šedá', la: 'Corvus cornix', perHour: 0.3, hours: [7, 16], call: rep(3, 0.5, [[0, 0.3, 1200, 1100, 1500, 0.8]]) },
  ];

  // individuals living round a typical garden in winter (EST; the World panel scales it)
  L.POPULATION = { greattit: 6, bluetit: 5, coaltit: 2, sparrow: 12, chaffinch: 4, goldfinch: 6, robin: 1, nuthatch: 1, greenfinch: 2, blackbird: 2, dove: 2 };
  L.POP_PRESETS = [
    { id: 'balcony', name: 'Quiet balcony', pop: 0.35, rate: 0.6 },
    { id: 'garden', name: 'Typical garden', pop: 1, rate: 1 },
    { id: 'village', name: 'Busy village garden', pop: 1.7, rate: 1.2 },
  ];
  // Wikipedia article titles (checked 2026-11-17 with the Wikipedia API; each Latin name redirects to them)
  L.WIKI = {
    greattit: ['Great tit', 'Sýkora koňadra'], bluetit: ['Eurasian blue tit', 'Sýkora modřinka'], coaltit: ['Coal tit', 'Sýkora uhelníček'],
    sparrow: ['House sparrow', 'Vrabec domácí'], chaffinch: ['Eurasian chaffinch', 'Pěnkava obecná'], goldfinch: ['European goldfinch', 'Stehlík obecný'],
    robin: ['European robin', 'Červenka obecná'], nuthatch: ['Eurasian nuthatch', 'Brhlík lesní'], greenfinch: ['European greenfinch', 'Zvonek zelený'],
    blackbird: ['Common blackbird', 'Kos černý'], dove: ['Eurasian collared dove', 'Hrdlička zahradní'], jay: ['Eurasian jay', 'Sojka obecná'],
    bullfinch: ['Eurasian bullfinch', 'Hýl obecný'], woodpecker: ['Great spotted woodpecker', 'Strakapoud velký'], wren: ['Eurasian wren', 'Střížlík obecný'],
    owl: ['Tawny owl', 'Puštík obecný'], crow: ['Hooded crow', 'Vrána šedá'],
  };
  L.SPECIES_BY_ID = Object.fromEntries([...L.SPECIES, ...L.HEARD_ONLY].map((s) => [s.id, s]));
  L.callDuration = (strokes) => strokes.reduce((m, s) => Math.max(m, s[0] + s[1]), 0);
})(typeof globalThis !== 'undefined' ? globalThis : this);
