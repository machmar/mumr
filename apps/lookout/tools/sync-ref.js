// Copies the product simulator's phone app (simulator/app.html, appui/ui.js, core/species.js) UNCHANGED into appui/ref/: the reference that appui/compare.html shows next to appui/canvas.js.
//   node apps/lookout/tools/sync-ref.js [path to Project4/simulator]
const fs = require('node:fs');
const path = require('node:path');
const APP = path.join(__dirname, '..');
const SRC = path.resolve(process.argv[2] || path.join(APP, '..', '..', '..', 'SchoolShit', 'Semestr9', 'KTE', 'Project4', 'simulator'));
for (const f of ['app.html', 'appui/ui.js', 'core/species.js']) {
  const to = path.join(APP, 'appui', 'ref', f);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(path.join(SRC, f), to);
}
console.log('synced the reference app from', SRC);
