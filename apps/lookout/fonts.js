// The bundled fonts (fonts/, all SIL OFL: fonts/LICENSES.md), loaded like apps/jenga/look.js loadFonts. Nothing is drawn on a canvas before they resolve:
// a canvas drawn in a fallback font stays wrong until its next redraw (DESIGN.md 3.2).
//   Inter 400/500/600/700 (running text), Bricolage Grotesque 700/800 (product numbers and headlines), IBM Plex Mono 500/600 (world numbers, the clock).
// They are the Latin subset: the Czech letters (latin-ext) come with the EN/CZ switch (phase 3).
const FILES = [
  ['Inter', 'inter-latin-400-normal.woff2', '400'], ['Inter', 'inter-latin-500-normal.woff2', '500'], ['Inter', 'inter-latin-600-normal.woff2', '600'], ['Inter', 'inter-latin-700-normal.woff2', '700'],
  ['Bricolage Grotesque', 'bricolage-grotesque-latin-700-normal.woff2', '700'], ['Bricolage Grotesque', 'bricolage-grotesque-latin-800-normal.woff2', '800'],
  ['IBM Plex Mono', 'ibm-plex-mono-latin-500-normal.woff2', '500'], ['IBM Plex Mono', 'ibm-plex-mono-latin-600-normal.woff2', '600'],
];
let fontsP = null;
export function loadFonts(base = 'fonts/') {
  if (fontsP) return fontsP;
  if (typeof FontFace === 'undefined') return (fontsP = Promise.resolve(false));
  fontsP = Promise.all(FILES.map(([family, file, weight]) => fetch(base + file).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(file))))
    .then((buf) => new FontFace(family, buf, { weight }).load()).then((f) => { document.fonts.add(f); return true; }).catch(() => false)))
    .then((ok) => ok.every(Boolean));
  return fontsP;
}
