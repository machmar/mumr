// The bundled fonts (fonts/, all SIL OFL: fonts/LICENSES.md), loaded like apps/jenga/look.js loadFonts. Nothing is drawn on a canvas before they resolve:
// a canvas drawn in a fallback font stays wrong until its next redraw (DESIGN.md 3.2).
//   Inter 400/500/600/700 (running text), Bricolage Grotesque 700/800 (product numbers and headlines), IBM Plex Mono 500/600 (world numbers, the clock).
// Latin and latin-ext (Czech). The male and female signs (U+2642, U+2640) are in none of the three families' subsets: they are drawn from the system font on purpose (a
// fallback the browser picks; Quest's browser has them), and nothing depends on their width.
const FILES = [
  ['Inter', 'inter-latin-400-normal.woff2', '400'], ['Inter', 'inter-latin-500-normal.woff2', '500'], ['Inter', 'inter-latin-600-normal.woff2', '600'], ['Inter', 'inter-latin-700-normal.woff2', '700'],
  ['Bricolage Grotesque', 'bricolage-grotesque-latin-700-normal.woff2', '700'], ['Bricolage Grotesque', 'bricolage-grotesque-latin-800-normal.woff2', '800'],
  ['IBM Plex Mono', 'ibm-plex-mono-latin-500-normal.woff2', '500'], ['IBM Plex Mono', 'ibm-plex-mono-latin-600-normal.woff2', '600'],
];
// the latin-ext subsets (Czech: č ě š ž ř ů ...) come as second files of the same families, each for its own range of characters
const EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
for (const [family, file, weight] of FILES.slice()) FILES.push([family, file.replace('-latin-', '-latin-ext-'), weight, EXT]);
let fontsP = null;
export function loadFonts(base = 'fonts/') {
  if (fontsP) return fontsP;
  if (typeof FontFace === 'undefined') return (fontsP = Promise.resolve(false));
  fontsP = Promise.all(FILES.map(([family, file, weight, range]) => fetch(base + file).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(file))))
    .then((buf) => new FontFace(family, buf, range ? { weight, unicodeRange: range } : { weight }).load()).then((f) => { document.fonts.add(f); return true; }).catch(() => false)))
    .then((ok) => ok.every(Boolean));
  return fontsP;
}
