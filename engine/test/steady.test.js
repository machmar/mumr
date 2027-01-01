// One error in a frame must not stop the pictures (three.js asks for the next one only when this one came through): a player who cannot see the
// room would walk on in a picture that stands still (a controller's model did it twice on 2026-12-31, 20:18 and 20:28).
const test = require('node:test');
const assert = require('node:assert');
const M = require('../client/index.js');

test('an error in a frame: it is said, the picture is drawn all the same, and the next frame comes', () => {
  const said = [], drawn = []; let bad = true;
  const frame = M.life.steady((t) => { if (bad) throw new Error('the game'); drawn.push(`whole ${t}`); }, (t) => drawn.push(`only the people ${t}`), (e) => said.push(e.message));
  frame(1); bad = false; frame(2);
  assert.deepEqual(drawn, ['only the people 1', 'whole 2']);
  assert.deepEqual(said, ['the game']);
});

test('an error in the drawing itself: nothing is thrown either', () => {
  const said = [], boom = () => { throw new Error('the drawing'); };
  M.life.steady(boom, boom, (e) => said.push(e.message))(1);
  assert.deepEqual(said, ['the drawing', 'the drawing']);
});
