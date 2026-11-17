// Copies the product simulator's core (Project4/simulator/core/*.js), its page code (view/scene.js, view/audio.js, view/panels.js, index.html (the dock's markup and style), app.html, appui/ui.js) and its test into this app, as they are on disk.
//   node apps/lookout/tools/sync-core.js [path to Project4/simulator]
// core/ is never edited here: change Project4's simulator/core/, run its tests, then run this again. The core test is copied to
// apps/lookout/core.test.js with its one require path changed ('../core/index.js' -> './core/index.js') so that
// `node --test "apps/lookout/*.test.js"` runs it here too.
const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..');
const SRC = path.resolve(process.argv[2] || path.join(APP, '..', '..', '..', 'SchoolShit', 'Semestr9', 'KTE', 'Project4', 'simulator'));

function sync(src = SRC, app = APP) {
  const coreDir = path.join(src, 'core');
  if (!fs.existsSync(path.join(coreDir, 'index.js'))) throw new Error(`no core at ${coreDir}`);
  fs.mkdirSync(path.join(app, 'core'), { recursive: true });
  const files = fs.readdirSync(coreDir).filter((f) => f.endsWith('.js'));
  for (const f of files) fs.copyFileSync(path.join(coreDir, f), path.join(app, 'core', f));
  for (const f of fs.readdirSync(path.join(app, 'core'))) if (f.endsWith('.js') && !files.includes(f)) fs.unlinkSync(path.join(app, 'core', f));
  const t = path.join(src, 'test', 'core.test.js');
  if (fs.existsSync(t)) fs.writeFileSync(path.join(app, 'core.test.js'), fs.readFileSync(t, 'utf8').replace("require('../core/index.js')", "require('./core/index.js')"));
  // the simulator's page code, unchanged: the scene's builders and the sound (loaded under three r170 with the THREE shim), the phone app (appui/ref: the same app.html and ui.js)
  for (const [from, to] of [['view/scene.js', 'sim/scene.js'], ['view/audio.js', 'sim/audio.js'], ['view/panels.js', 'sim/panels.js'], ['index.html', 'sim/index.html'], ['app.html', 'appui/ref/app.html'], ['appui/ui.js', 'appui/ref/appui/ui.js'], ['core/species.js', 'appui/ref/core/species.js']]) {
    fs.mkdirSync(path.dirname(path.join(app, to)), { recursive: true });
    fs.copyFileSync(path.join(src, from), path.join(app, to));
  }
  return files;
}

if (require.main === module) {
  const files = sync();
  console.log(`synced ${files.length} core files and the core test from ${SRC}`);
}
module.exports = { sync };
