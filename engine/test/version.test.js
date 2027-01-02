// The engine's version is the newest one in CHANGELOG.md, everywhere it is written.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const json = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));

test('package.json, package-lock.json and the newest version in CHANGELOG.md are the same', () => {
  const heads = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8').split(/\r?\n/).filter((l) => l.startsWith('## '));
  assert.strictEqual(heads[0], '## Unreleased', 'new changes go under Unreleased, at the top');
  const m = /^## (\d+\.\d+\.\d+) - \d{4}-\d\d-\d\d - \S/.exec(heads[1]);
  assert.ok(m, `"${heads[1]}" is not "## 1.2.3 - 2027-01-02 - Name"`);
  const lock = json('package-lock.json');
  assert.deepStrictEqual([json('package.json').version, lock.version, lock.packages[''].version], [m[1], m[1], m[1]]);
});
