// The page's files (index.html, view.html) all put their names in one place (TUMBLE): none may overwrite another's. Loaded apart, as in the other tests, that would not show.
const { test } = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');

for (const page of ['index.html', 'view.html']) test(`${page}: no two files give one name two meanings`, () => {
  const seen = {};
  for (const [, f] of fs.readFileSync(path.join(__dirname, page), 'utf8').matchAll(/<script src="([^"/][^"]*\.js)"/g)) for (const [n, v] of Object.entries(require(`./${f}`))) {
    if (n in seen) assert.strictEqual(v, seen[n].v, `${n}: in ${seen[n].f} and in ${f}`); else seen[n] = { v, f };
  }
  assert.ok(Object.keys(seen).length > 50);
});
