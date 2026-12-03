// Node-only entry for the tests: the core, then Nudgy's game modules in dependency order.
// (The browser loads the same files with <script> tags in index.html, after /mumr/all.js.)
require('../core/index.js');
for (const f of ['engine.js', 'hands.js', 'room.js', 'marks.js', 'stats.js', 'things.js', 'sim.js', 'status.js', 'graphs.js', 'netgraph.js', 'holo.js', 'wire.js', 'capture.js', 'replica.js', 'textures.js']) require('./' + f);
module.exports = require('../core/ns.js');
