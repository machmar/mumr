// The page's files (index.html, view.html) all put their names in one place (TUMBLE): none may overwrite another's. Loaded apart, as in the other tests, that would not show.
const { test } = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');

for (const page of ['index.html', 'view.html']) test(`${page}: no two files give one name two meanings`, () => {
  const seen = {};
  for (const [, f] of fs.readFileSync(path.join(__dirname, page), 'utf8').matchAll(/<script src="([^"/][^"]*\.js)"/g)) for (const [n, v] of Object.entries(require(`./${f}`))) {
    if (n in seen) assert.strictEqual(v, seen[n].v, `${n}: in ${seen[n].f} and in ${f}`); else seen[n] = { v, f };
  }
  assert.ok(Object.keys(seen).length > 50);
});

test('webcam.html: the PC view\'s files, with the engine\'s webcam page around them', () => {
  const list = (p) => [...fs.readFileSync(path.join(__dirname, p), 'utf8').matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]), v = list('view.html');
  assert.deepStrictEqual(list('webcam.html'), [v[0], '/mumr/webcam/all.js', ...v.slice(1), '/mumr/webcam/start.js']);
});
