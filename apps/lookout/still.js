// A still picture of an iframe's document for a texture (DESIGN.md 17): the document serialised into an SVG foreignObject, with what a copy of the DOM loses put back (canvases, scroll
// offsets, the images as data: URLs), drawn onto a canvas. Used by the phone (phone.js) and the instrument dock (instruments.js).
const FONTS = [['Inter', 'inter-latin-400-normal', 400], ['Inter', 'inter-latin-500-normal', 500], ['Inter', 'inter-latin-600-normal', 600], ['Bricolage Grotesque', 'bricolage-grotesque-latin-700-normal', '600 700']];
const EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
const b64 = (buf) => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };


export async function loadFontCss() {
  const parts = await Promise.all(FONTS.flatMap(([family, file, weight]) => [[file, ''], [file.replace('-latin-', '-latin-ext-'), EXT]].map(([f, range]) =>
    fetch(`fonts/${f}.woff2`).then((r) => r.arrayBuffer()).then((buf) => `@font-face{font-family:"${family}";font-weight:${weight};font-style:normal;src:url(data:font/woff2;base64,${b64(buf)}) format("woff2");${range ? `unicode-range:${range};` : ''}}`).catch(() => ''))));
  return parts.join('');
}

// win, doc: the iframe's; W, H: its size in px; canvas: drawn at its own size; fontCss: loadFontCss(); onImg: called when a late image has come in (draw again)
export function createStill({ win, doc, W, H, canvas, fontCss, onImg = () => {} }) {
  const g = canvas.getContext('2d');
  const latin = fontCss.split('@font-face').filter((x) => x && !x.includes('unicode-range')).map((x) => `@font-face${x}`).join(''), fontsEnc = {};
  // ---- the picture: the iframe's document serialised into an SVG foreignObject, with what a copy of the DOM loses put back (canvases, scroll offsets)
  const imgs = new Map();                                                                      // url -> data: URL, or null while it is on its way
  function inlineImg(url, b) {
    b.removeAttribute('loading');                                                              // (a lazy image in a still picture never loads)
    const d = imgs.get(url);
    if (d) { b.setAttribute('src', d); return; }
    b.removeAttribute('src');
    if (d === undefined && url) {
      imgs.set(url, null);
      fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status)))).then((bl) => new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(bl); }))
        .then((u) => { imgs.set(url, u); onImg(); }).catch(() => imgs.delete(url));
    }
  }
  function serialise() {
    const root = doc.documentElement, copy = root.cloneNode(true);
    const live = root.querySelectorAll('*'), cl = copy.querySelectorAll('*');                // (the same order: a clone of a tree)
    for (let i = 0; i < live.length; i++) {
      const a = live[i], b = cl[i];
      if (a.tagName === 'CANVAS') { const im = doc.createElement('img'); try { im.setAttribute('src', a.toDataURL()); } catch (e) { /* tainted */ } im.setAttribute('style', `${a.getAttribute('style') || ''};width:${a.clientWidth}px;height:${a.clientHeight}px;display:${win.getComputedStyle(a).display}`); b.replaceWith(im); continue; }
      if (a.tagName === 'IMG' && !/^data:/.test(a.getAttribute('src') || '')) inlineImg(a.src, b);                // (nothing external inside an image that is drawn on a canvas: the gallery's photos come in as data: URLs)
      if (a.scrollTop || a.scrollLeft) {                                                    // a scrolled box: its children move by the offset, the box clips
        b.style.overflow = 'hidden';
        for (const c of b.children) c.style.transform = `translate(${-a.scrollLeft}px,${-a.scrollTop}px) ${c.style.transform || ''}`;
      }
    }
    for (const n of copy.querySelectorAll('script,link,base,meta,#lk-fonts')) n.remove();
    const still = doc.createElement('style'); still.textContent = '*{animation:none!important;transition:none!important}';      // (a still picture restarts every animation at its first frame: the pop-in of a photo is then invisible)
    copy.querySelector('head').appendChild(still);
    copy.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    copy.setAttribute('style', `width:${W}px;height:${H}px;overflow:hidden`);
    return new XMLSerializer().serializeToString(copy);
  }
  // lang: the app's language (Czech needs the extended-Latin fonts, English does not) -> the size of the svg text (a draw)
  async function draw(lang = 'en') {
    const xml = serialise();
    // (a data: URL: Chrome taints the canvas of a blob: URL's SVG, and a tainted canvas cannot be a texture. The fonts are encoded once.)
    const fk = lang === 'cz' ? 'all' : 'latin';
    if (!fontsEnc[fk]) fontsEnc[fk] = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject x="0" y="0" width="${W}" height="${H}"><style xmlns="http://www.w3.org/1999/xhtml">${fk === 'all' ? fontCss : latin}</style>`);
    const rest = xml + '</foreignObject></svg>', im = new Image();
    im.src = 'data:image/svg+xml;charset=utf-8,' + fontsEnc[fk] + encodeURIComponent(rest); await im.decode();
    g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(im, 0, 0, canvas.width, canvas.height);
    return rest.length;
  }
  return { draw };
}
