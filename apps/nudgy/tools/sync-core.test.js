// sync-core.js: Project2's simulator core, the loco model, the networks and the core's tests, copied into the app.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { sync } = require('./sync-core.js');

const put = (dir, rel, text) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), text); };

test('sync copies core, the loco model and the networks, and removes stale core files', () => {
  const src = fs.mkdtempSync(path.join(os.tmpdir(), 'nudgy-src-')), app = fs.mkdtempSync(path.join(os.tmpdir(), 'nudgy-app-'));
  put(src, 'core/a.js', 'one\r\ntwo\r\n');
  put(src, 'view/loco_model.js', 'model\r\n');
  put(src, 'networks/n1.json', '{"w":1}');
  put(src, 'test/plant.test.js', "const N = require('../core/index.js');\r\nconst V = require('../view/loco_model.js');\r\n");
  put(app, 'core/old.js', 'stale');
  assert.deepStrictEqual(sync(src, app), ['a.js']);
  assert.strictEqual(fs.readFileSync(path.join(app, 'core/a.js'), 'utf8'), 'one\ntwo\n');
  assert.strictEqual(fs.readFileSync(path.join(app, 'view/loco_model.js'), 'utf8'), 'model\n');
  assert.strictEqual(fs.readFileSync(path.join(app, 'networks/n1.json'), 'utf8'), '{"w":1}');
  assert.ok(!fs.existsSync(path.join(app, 'core/old.js')));
  const t = fs.readFileSync(path.join(app, 'test/core/plant.test.js'), 'utf8');
  assert.ok(t.includes("require('../../core/index.js')") && t.includes("require('../../view/loco_model.js')"));
});
