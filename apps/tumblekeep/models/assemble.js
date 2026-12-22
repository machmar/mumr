// Writes a whole map's land (../land.js), as the pages build it, for build.py's assemble() to show in Blender:
//   node apps/tumblekeep/models/assemble.js <file> [map] [length in m] [width in m]
const fs = require('node:fs');
const T = require('../land.js');
const [file, map = 's', l = '1.4', w = '0.7'] = process.argv.slice(2);
const L = T.landscape({ hx: l / 2, hy: w / 2 }, map);
if (!file || !L) throw new Error('usage: assemble.js <file> [map] [length] [width] (a map with giants, on a table it fits on)');
fs.writeFileSync(file, JSON.stringify({ stone: L.stone, glow: L.glow, place: L.place, giants: L.giants }));
