// Calibration screens (engine/client/calscreen.js): another screen shows the webcam calibration's marks and flashes, for a laptop's own webcam.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../client/index.js');
const { Hub } = require('./hubfake.js');
const CS = M.calscreen;

test('a flash schedule on the server clock: when each entry is set, and what the screen shows at any moment', () => {
  const flash = { t0: 10000, sched: [{ colour: 'black', hold: 800 }, { colour: 'white', hold: 400 }, { colour: 'black', hold: 500 }] };
  assert.deepStrictEqual(CS.sets(flash), [10000, 10800, 11200]);
  assert.deepStrictEqual([9000, 10000, 10799, 10800, 11199, 11200, 99999].map((t) => CS.colourAt(flash, t)), ['black', 'black', 'black', 'white', 'white', 'black', 'black']);
  assert.strictEqual(CS.colourAt(null, 5), 'black');
  const w = { t0: 10000, sched: [{ colour: 'white', hold: 800 }, { colour: 'black', hold: 400 }] };
  assert.deepStrictEqual([9000, 10799, 10800].map((t) => [CS.colourAt(w, t), CS.initialAt(w, t)]), [['white', true], ['white', true], ['black', false]], 'a white start, before t0 too, with the marks');
});

test('what is kept is checked: a screen\'s size, a command\'s step and schedule', () => {
  assert.deepStrictEqual(CS.cleanScreen({ id: 'scr-1', w: 390.4, h: 844, dpr: 3, name: 'phone', at: 5 }), { id: 'scr-1', w: 390, h: 844, dpr: 3, name: 'phone', at: 5, rtt: null });
  assert.strictEqual(CS.cleanScreen({ id: 'scr-1', w: 390, h: 844, rtt: 12 }).rtt, 12); assert.strictEqual(CS.cleanScreen({ id: 'scr-1', w: 390, h: 844, rtt: -3 }).rtt, null, 'a round trip below 0 is nonsense');
  assert.strictEqual(CS.cleanScreen({ id: 'scr 1', w: 390, h: 844 }), null, 'an id with a space');
  assert.strictEqual(CS.cleanScreen({ id: 'scr-1', w: 20, h: 844 }), null, 'too small to be a screen');
  assert.ok(CS.cleanCommand({ id: 'cal-1', screen: 'scr-1', step: 'board' }));
  assert.strictEqual(CS.cleanCommand({ id: 'cal-1', screen: 'scr-1', step: 'dance' }), null);
  assert.strictEqual(CS.cleanCommand({ id: 'cal-1', screen: 'scr-1', step: 'flash', flash: { t0: 1, sched: [{ colour: 'red', hold: 100 }] } }), null, 'a flash of another colour');
  assert.strictEqual(CS.cleanCommand({ id: 'cal-1', screen: 'scr-1', step: 'flash' }), null, 'a flash with no schedule');
  assert.strictEqual(CS.pick({ a: { id: 'a', at: 5 }, b: { id: 'b', at: 9 } }).id, 'b', 'the screen that said it was there last');
  assert.strictEqual(CS.pick({}), null);
});

test('through the server: the phone says it is there, the webcam page tells it what to show, and both go with the page that made them', () => {
  const hub = new Hub(), phone = new M.session.Session(hub.link('phone'), {}), pc = new M.session.Session(hub.link('pc'), {});
  hub.flush();
  phone.emit({ k: 'cscr', id: 'scr-1', w: 390, h: 844, dpr: 3, name: 'phone', at: 100 }); hub.flush();
  assert.strictEqual(CS.pick(pc.doc.calscreens).w, 390);
  const flash = { t0: 5000, sched: [{ colour: 'black', hold: 800 }, { colour: 'white', hold: 400 }] };
  pc.emit({ k: 'ccal', id: 'cal-1', screen: 'scr-1', step: 'flash', flash }); hub.flush();
  const cmd = Object.values(phone.doc.calcmds).find((c) => c.screen === 'scr-1');
  assert.strictEqual(cmd.step, 'flash'); assert.strictEqual(CS.colourAt(cmd.flash, 5900), 'white');
  hub.leave(phone.me); hub.flush();
  assert.deepStrictEqual(pc.doc.calscreens, {}, 'the phone left: its screen is gone');
  pc.emit({ k: 'ccal-', id: 'cal-1' }); hub.flush();
  assert.deepStrictEqual(pc.doc.calcmds, {});
});
