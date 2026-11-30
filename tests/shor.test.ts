import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runShor, convergents, readMeasurement, goodBase, order, modpow, qubitsFor, DEMO_NUMBERS } from '../src/quantum/shor.ts';

test('modpow and order', () => {
  assert.equal(modpow(7, 4, 15), 1);
  assert.equal(order(7, 15), 4);
  assert.equal(order(2, 21), 6);
});

test('convergents of 3/8 end at 3/8', () => {
  const c = convergents(3, 8);
  assert.deepEqual(c.at(-1), { p: 3, q: 8 });
});

test('N = 15, a = 7: the circuit puts all probability on multiples of Q/4 and finds 3 × 5', () => {
  const run = runShor(15, 7);
  assert.equal(run.Q, 256);
  for (const y of [0, 64, 128, 192]) assert.ok(Math.abs(run.distribution[y] - 0.25) < 1e-9, `p(${y}) = ${run.distribution[y]}`);
  assert.equal(run.peaks.length, 4);
  assert.deepEqual(run.factors, [3, 5]);
});

test('N = 21, a = 2 (order 6): peaks sit near multiples of Q/6 and it finds 3 × 7', () => {
  const run = runShor(21, 2, { shots: 10 });
  assert.equal(run.trueOrder, 6);
  const near = run.peaks.slice(0, 6).every(({ y }) => { const k = (y * 6) / run.Q; return Math.abs(k - Math.round(k)) < 0.05; });
  assert.ok(near, JSON.stringify(run.peaks.slice(0, 6)));
  const total = [...run.distribution].reduce((s, p) => s + p, 0);
  assert.ok(Math.abs(total - 1) < 1e-9);
  assert.deepEqual(run.factors, [3, 7]);
});

test('every demo number factors correctly with its default base', () => {
  for (const N of DEMO_NUMBERS) {
    const a = goodBase(N), run = runShor(N, a, { shots: 12 });
    assert.ok(run.factors, `no factors for ${N}`);
    assert.equal(run.factors![0] * run.factors![1], N);
    assert.ok(qubitsFor(N).total <= 18);
  }
});

test('a measurement of 0 or an unlucky base is explained, not hidden', () => {
  assert.match(readMeasurement(0, 256, 7, 15).why, /no information/);
  // a = 14 ≡ −1 mod 15: order 2, a^(r/2) = −1
  assert.match(readMeasurement(128, 256, 14, 15).why, /−1/);
});

test('lucky base: gcd(a, N) > 1 needs no quantum step', () => {
  const run = runShor(21, 6);
  assert.deepEqual(run.lucky, [3, 7]);
});

// Independent cross-check: the closed-form distribution of Shor's counting register,
// P(y) = (1/Q^2) * sum_{k<r} | sum_{x<Q, x≡k (mod r)} e^{2πi x y / Q} |^2,
// must match what the gate-by-gate simulation produced.
function analytic(Q: number, r: number): Float64Array {
  const P = new Float64Array(Q);
  for (let y = 0; y < Q; y++) {
    let tot = 0;
    for (let k = 0; k < r; k++) {
      let re = 0, im = 0;
      for (let x = k; x < Q; x += r) { const a = (2 * Math.PI * x * y) / Q; re += Math.cos(a); im += Math.sin(a); }
      tot += re * re + im * im;
    }
    P[y] = tot / (Q * Q);
  }
  return P;
}

test('gate-level simulation matches the closed-form Shor distribution (N = 21, 33, 35)', () => {
  for (const [N, a] of [[21, 2], [33, 5], [35, 2]] as const) {
    const run = runShor(N, a, { shots: 1 });
    const P = analytic(run.Q, run.trueOrder);
    let maxErr = 0;
    for (let y = 0; y < run.Q; y++) maxErr = Math.max(maxErr, Math.abs(P[y] - run.distribution[y]));
    assert.ok(maxErr < 1e-9, `N=${N} a=${a} max error ${maxErr}`);
  }
});
