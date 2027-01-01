// Where the recordings are: a folder in the browser's private storage, on the disk. A recording grows there while it is made (recwriter.js), stays there when the
// page or the browser dies, and is copied to Downloads from there, so none of it is ever in memory.
//
//   const f = await open(name)   f.write(bytes)   f.room(n)   f.length(seconds)   f.size   f.close()      (each a promise; a write that fails rejects, and so does every one after it)
//   list() -> [{ name, size }], the oldest first (and what a dead page's look at the disk left is deleted)   save(name): the browser's own download   remove(name)
import { ROOM } from './recwriter.js';

const FOLDER = 'recordings';
const folder = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(FOLDER, { create: true });

export async function open(name) {
  const worker = new Worker(new URL('./recwriter.js', import.meta.url), { type: 'module' }), asked = new Map();
  let id = 0, dead = null;
  const fail = (why) => { dead = why; for (const a of asked.values()) a.no(new Error(why)); asked.clear(); };
  worker.onmessage = ({ data: [n, error, value] }) => { const a = asked.get(n); asked.delete(n); if (!a) return; if (error) a.no(new Error(error)); else a.ok(value); };
  worker.onerror = (e) => fail(e.message || 'the file writer did not start');
  const ask = (what, args, move = []) => new Promise((ok, no) => { if (dead) { no(new Error(dead)); return; } asked.set(++id, { ok, no }); worker.postMessage([id, what, ...args], move); });
  const f = {
    size: 0,
    async write(bytes) { const b = bytes.slice(); await ask('write', [b], [b.buffer]); f.size += bytes.byteLength; },
    room: (n) => ask('room', [n]),
    length: (seconds) => ask('length', [seconds]),
    async close() { try { await ask('close', []); } finally { worker.terminate(); } },
  };
  try { await ask('open', [FOLDER, name]); } catch (e) { worker.terminate(); throw e; }
  return f;
}

export async function list() {
  const out = [], dir = await folder(), left = [];
  for await (const h of dir.values()) if (h.name.endsWith(ROOM)) left.push(h.name); else if (h.kind === 'file') out.push({ name: h.name, size: (await h.getFile()).size });
  for (const name of left) await dir.removeEntry(name).catch(() => {});      // (a page that died left it, perhaps 1 GB long; one that another page still uses cannot be deleted)
  return out.sort((a, b) => (a.name < b.name ? -1 : 1));
}

export async function save(name) {
  const file = await (await (await folder()).getFileHandle(name)).getFile(), a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();       // (the address stands for the file on the disk: it holds no memory, and a long copy needs it)
}

export const remove = async (name) => (await folder()).removeEntry(name);
