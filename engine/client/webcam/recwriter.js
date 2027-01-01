// The recorder's file on the disk: a worker that writes it in the browser's private storage (OPFS) while it records (recfile.js talks to it). A sync access
// handle writes in place, so what is written is there even when the tab or the browser dies; a file stream (createWritable) keeps nothing before it is closed.
//
//   new Writer(handle, probe)   .write(bytes)   .room(n) -> is there room for n more bytes   .size   .length(seconds)   .close()
const FULL = 'the disk is full';
export const ROOM = '.room';               // the end of the name of the empty file that room() uses

export class Writer {
  constructor(handle, probe) { this.handle = handle; this.probe = probe; this.size = 0; this.why = null; }
  write(bytes) {
    if (this.why) throw new Error(this.why);
    let n = 0;
    try { n = this.handle.write(bytes, { at: this.size }); if (n < bytes.byteLength) this.why = FULL; } catch (e) { this.why = e.name === 'QuotaExceededError' ? FULL : e.message; }
    if (this.why) { try { this.handle.truncate(this.size); } catch (e) { /* the half piece stays at the end */ } throw new Error(this.why); }
    this.size += n;
  }
  // (no browser tells how much of the disk is really free: navigator.storage.estimate() is the share it allows. So an empty file is made that long
  // for a moment: not the recording, which would keep a long empty end if the page died just then)
  room(n) {
    try { this.probe.truncate(n); return true; } catch (e) { return false; } finally { this.probe.truncate(0); }
  }
  // An .mp4 in fragments does not say how long it is, and Windows then shows no length: the three durations in its moov (mvhd, tkhd, mdhd) are filled in
  length(seconds) {
    const head = new Uint8Array(16384), n = this.handle.read(head, { at: 0 }), v = new DataView(head.buffer);
    let scale = 0, end = 0;
    const walk = (at, stop) => {
      for (let size; at + 8 <= stop; at += size) {
        size = v.getUint32(at); const type = String.fromCharCode(...head.subarray(at + 4, at + 8));
        if (size < 8) return;
        if (type === 'moov') { if (at + size > n) return; end = at + size; }
        if (type === 'moov' || type === 'trak' || type === 'mdia') walk(at + 8, at + size);
        if (type !== 'mvhd' && type !== 'tkhd' && type !== 'mdhd') continue;
        const long = head[at + 8] === 1, p = at + 12 + (long ? 16 : 8);                      // (after the version, the flags and the two dates)
        if (type === 'mvhd') scale = v.getUint32(p);
        const d = Math.round(seconds * (type === 'mdhd' ? v.getUint32(p) : scale)), q = p + (type === 'tkhd' ? 8 : 4);
        if (long) v.setBigUint64(q, BigInt(d)); else v.setUint32(q, d);
      }
    };
    walk(0, n);
    if (end) this.handle.write(head.subarray(0, end), { at: 0 });
  }
  close() { this.probe.close(); this.handle.flush(); this.handle.close(); }
}

if (typeof DedicatedWorkerGlobalScope !== 'undefined') {
  let w = null, done = null;
  const DO = {
    open: async (folder, name) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder, { create: true });
      const file = async (n) => (await dir.getFileHandle(n, { create: true })).createSyncAccessHandle();
      w = new Writer(await file(name), await file(name + ROOM)); done = () => dir.removeEntry(name + ROOM).catch(() => {});
    },
    write: (bytes) => w.write(bytes),
    room: (n) => w.room(n),
    length: (seconds) => w.length(seconds),
    close: () => { w.close(); return done(); },
  };
  self.onmessage = async ({ data: [id, what, ...args] }) => {
    try { self.postMessage([id, null, await DO[what](...args)]); } catch (e) { self.postMessage([id, e.message || e.name]); }
  };
}
