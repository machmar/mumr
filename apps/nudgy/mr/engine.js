// Nudgy's game modules on the engine: capture.js moves snapshots between frames with N.mr.align (toCommon, fromCommon, yawToCommon,
// yawFromCommon). Those are the engine's own (engine/client/align.js has the same functions): one copy, not two.
(function (N) {
  const M = typeof module !== 'undefined' ? require('../../../engine/client/index.js') : globalThis.MUMR;
  N.mr = N.mr || {};
  N.mr.align = M.align;
})(typeof module !== 'undefined' ? (module.exports = require('../core/ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
