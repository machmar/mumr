// Copies Project2's simulator core (simulator/core/*.js), the loco's 3D model (simulator/view/loco_model.js), the trained networks
// (simulator/networks/*.json) and the core's own tests into this app, as they are on disk, with CRLF turned to LF.
//   node apps/nudgy/tools/sync-core.js [path to Project2/simulator]
// core/, view/ and networks/ are never edited here: change Project2's simulator, run its tests, then run this again. The core's tests
// land in apps/nudgy/test/core/ with their require paths one folder deeper, so `node --test "apps/nudgy/test/core/*.test.js"` runs them.
const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..');
const SRC = path.resolve(process.argv[2] || path.join(APP, '..', '..', '..', 'SchoolShit', 'Semestr9', 'KTE', 'Project2', 'simulator'));
const CORE_TESTS = ['gru', 'int8', 'loop', 'nets', 'plant', 'teacher', 'loco_model'];
const lf = (s) => s.replace(/\r\n/g, '\n');

function copyText(from, to, edit = (s) => s) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, edit(lf(fs.readFileSync(from, 'utf8'))));
}

function sync(src = SRC, app = APP) {
  const coreDir = path.join(src, 'core');
  if (!fs.existsSync(coreDir)) throw new Error(`no core at ${coreDir}`);
  const files = fs.readdirSync(coreDir).filter((f) => f.endsWith('.js')).sort();
  for (const f of files) copyText(path.join(coreDir, f), path.join(app, 'core', f));
  for (const f of fs.readdirSync(path.join(app, 'core'))) if (f.endsWith('.js') && !files.includes(f)) fs.unlinkSync(path.join(app, 'core', f));
  copyText(path.join(src, 'view', 'loco_model.js'), path.join(app, 'view', 'loco_model.js'));
  const nets = path.join(src, 'networks');
  if (fs.existsSync(nets)) for (const f of fs.readdirSync(nets).filter((x) => x.endsWith('.json'))) copyText(path.join(nets, f), path.join(app, 'networks', f));
  for (const t of CORE_TESTS) {
    const from = path.join(src, 'test', `${t}.test.js`);
    if (fs.existsSync(from)) copyText(from, path.join(app, 'test', 'core', `${t}.test.js`), (s) => s.replace(/require\('\.\.\/(core|view)\//g, "require('../../$1/"));
  }
  return files;
}

if (require.main === module) {
  const files = sync();
  console.log(`synced ${files.length} core files, the loco model, the networks and the core's tests from ${SRC}`);
}
module.exports = { sync };
