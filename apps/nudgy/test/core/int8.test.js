const test = require('node:test');
const assert = require('node:assert');
const N = require('../../core/index.js');

test('lookup tables: sigmoid(0) = 0.5, tanh odd, monotonic', () => {
  const L = N.int8.makeLuts();
  assert.strictEqual(N.int8.lut(L.sig, 0), 2048);
  assert.strictEqual(N.int8.lut(L.th, 0), 0);
  let last = -1e9;
  for (let p = -32768; p <= 32767; p += 37) {
    const y = N.int8.lut(L.th, p);
    assert.ok(y >= last); last = y;
    assert.ok(Math.abs(y / 4096 - Math.tanh(p / 4096)) < 0.004, `tanh(${p / 4096})`);
  }
});

test('int8 GRU tracks the float GRU and stays inside int32', () => {
  for (const H of [8, 12]) {
    const g = new N.GRU({ nIn: 3, nH: H, seed: 21 });
    const rng = N.rng(5);
    for (let i = 0; i < g.nParams; i++) g.params[i] *= 2.5; // larger weights than the init, like a trained net
    const qn = new N.int8.GRUInt8(N.int8.quantize(g));
    const h = g.zeroState();
    let se = 0, n = 0;
    let x = [0, 0, 0];
    for (let t = 0; t < 2000; t++) {
      // slowly varying, realistic input ranges (speed +-0.4, current +-0.5, command +-0.4)
      x = [0.97 * x[0] + 0.03 * rng.uniform(-0.4, 0.4), 0.95 * x[1] + 0.05 * rng.uniform(-0.5, 0.5), rng.chance(0.02) ? rng.uniform(-0.4, 0.4) : x[2]];
      const xq = Int16Array.from(x.map((v) => Math.round(v * 4096)));
      const yf = g.step(Array.from(xq).map((v) => v / 4096), h);
      const yq = qn.step(xq) / 4096;
      se += (yf - yq) ** 2; n++;
    }
    const rms = Math.sqrt(se / n);
    assert.ok(rms < 0.03, `H=${H} rms ${rms}`);
    assert.ok(qn.maxAbsAcc < 2 ** 30, `acc ${qn.maxAbsAcc}`);
  }
});

test('int8 model survives a JSON round trip unchanged', () => {
  const g = new N.GRU({ nIn: 3, nH: 8, seed: 3 });
  const m = N.int8.quantize(g);
  const m2 = N.int8.fromJSON(JSON.parse(JSON.stringify(N.int8.toJSON(m))));
  const a = new N.int8.GRUInt8(m), b = new N.int8.GRUInt8(m2);
  for (let t = 0; t < 100; t++) {
    const xq = Int16Array.from([t * 13 % 900 - 450, t * 7 % 600 - 300, (t % 50) * 20]);
    assert.strictEqual(a.step(xq), b.step(xq));
  }
});
