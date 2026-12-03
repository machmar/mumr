// Node-only entry: loads every core file in dependency order (the browser does the same with <script> tags).
const files = [
  'design_data.js', 'rng.js', 'params.js', 'plant.js', 'sensors.js', 'preproc.js', 'supervisor.js', 'loop.js',
  'teacher.js', 'scenarios.js', 'gru.js', 'nets.js', 'gru_int8.js', 'metrics.js', 'trainer.js', 'runner.js', 'weights.js',
];
const fs = require('fs');
const path = require('path');
for (const f of files) {
  if (fs.existsSync(path.join(__dirname, f))) require('./' + f);
}
module.exports = require('./ns.js');
