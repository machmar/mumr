// The game's sound, for the recorder: whatever the app plays (its own AudioContexts, as it hears it: from the page's camera, which on this page is the webcam)
// is also sent to a MediaStream per context, without the app knowing. Every connect() to a context's speakers is doubled to that context's tap.
//   gameStreams()    the taps' MediaStreams so far      onGameStream(fn)   fn(stream) for each new one (a context the app makes later)
// shortcut: only connects made after this module loads are heard (apps make their AudioContext on the first click, after the page loads); an app that
// wires its speakers up at load time, before start.js, would need this imported earlier.
const taps = new Map(), fns = new Set();
const connect = AudioNode.prototype.connect;

AudioNode.prototype.connect = function (dst, output, ...rest) {
  const out = connect.call(this, dst, output, ...rest);
  if (dst instanceof AudioDestinationNode && typeof AudioContext !== 'undefined' && dst.context instanceof AudioContext) {
    let tap = taps.get(dst.context);
    if (!tap) { tap = dst.context.createMediaStreamDestination(); taps.set(dst.context, tap); for (const fn of fns) fn(tap.stream); }
    connect.call(this, tap, output);
  }
  return out;
};

export const gameStreams = () => [...taps.values()].map((t) => t.stream);
export const onGameStream = (fn) => { fns.add(fn); };
