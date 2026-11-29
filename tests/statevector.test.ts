import { test } from 'node:test';
import assert from 'node:assert/strict';
import { StateVector, sample, seeded } from '../src/quantum/statevector.ts';

const close = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('H on |0> gives an equal superposition; H twice is identity', () => {
  const s = new StateVector(1).h(0);
  close(s.re[0], Math.SQRT1_2); close(s.re[1], Math.SQRT1_2);
  s.h(0); close(s.re[0], 1); close(s.re[1], 0);
});

test('Bell-like phase: cp only touches |11>', () => {
  const s = new StateVector(2).h(0).h(1).cp(0, 1, Math.PI);
  close(s.re[3], -0.5); close(s.re[0], 0.5); close(s.re[1], 0.5); close(s.re[2], 0.5);
});

test('swap exchanges qubits', () => {
  const s = new StateVector(3).x(0); // |001>
  s.swap(0, 2); close(s.re[4], 1); close(s.re[1], 0);
});

test('QFT matches the direct discrete Fourier transform on a random state', () => {
  const k = 5, Q = 1 << k, rand = seeded(7);
  const s = new StateVector(k);
  let n = 0; for (let i = 0; i < Q; i++) { s.re[i] = rand() - 0.5; s.im[i] = rand() - 0.5; n += s.re[i] ** 2 + s.im[i] ** 2; }
  for (let i = 0; i < Q; i++) { s.re[i] /= Math.sqrt(n); s.im[i] /= Math.sqrt(n); }
  const r0 = Float64Array.from(s.re), i0 = Float64Array.from(s.im);
  s.qft([0, 1, 2, 3, 4]);
  for (let y = 0; y < Q; y++) {
    let er = 0, ei = 0;
    for (let x = 0; x < Q; x++) { const a = (2 * Math.PI * x * y) / Q; er += r0[x] * Math.cos(a) - i0[x] * Math.sin(a); ei += r0[x] * Math.sin(a) + i0[x] * Math.cos(a); }
    close(s.re[y], er / Math.sqrt(Q), 1e-9); close(s.im[y], ei / Math.sqrt(Q), 1e-9);
  }
});

test('iQFT undoes QFT and keeps the norm', () => {
  const s = new StateVector(6).x(1).x(4).h(2);
  const r0 = Float64Array.from(s.re);
  s.qft([0, 1, 2, 3, 4, 5]).iqft([0, 1, 2, 3, 4, 5]);
  close(s.norm(), 1);
  for (let i = 0; i < s.size; i++) close(s.re[i], r0[i], 1e-9);
});

test('controlled permutation acts only when the control is 1 and rejects non-bijections', () => {
  const perm = Int32Array.from([1, 2, 3, 0]); // +1 mod 4 on qubits 1..2
  const s = new StateVector(3).x(0).cperm(0, [1, 2], perm); // control set: |reg=0> -> |reg=1>
  close(s.re[0b011], 1);
  const t = new StateVector(3).cperm(0, [1, 2], perm); // control clear: unchanged
  close(t.re[0], 1);
  assert.throws(() => new StateVector(3).cperm(0, [1, 2], Int32Array.from([0, 0, 1, 2])), /bijection/);
});

test('marginal sums to 1 and sampling follows the distribution', () => {
  const s = new StateVector(3).h(0).h(1);
  const m = s.marginal([0, 1]);
  m.forEach((p) => close(p, 0.25));
  const draws = sample(m, 4000, seeded(1));
  const counts = [0, 0, 0, 0]; draws.forEach((d) => counts[d]++);
  counts.forEach((c) => assert.ok(c > 850 && c < 1150, `count ${c}`));
});
