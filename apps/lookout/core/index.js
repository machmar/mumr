/* Node entry: load the core scripts in page order and return the namespace. */
for (const f of ['data', 'base', 'species', 'birds', 'sensors', 'app', 'world', 'remote']) require('./' + f + '.js');
module.exports = globalThis.Lookout;
