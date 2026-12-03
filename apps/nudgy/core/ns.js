// Shared namespace for the Nudgy simulator core. In the browser every core file attaches to globalThis.NUDGY;
// in Node each file does `module.exports = require('./ns.js')`, so they all share this one object.
module.exports = {};
