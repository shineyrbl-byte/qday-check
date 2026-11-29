// Shor's algorithm on the gate-level simulator: quantum period finding + the classical maths around it.
import { StateVector, sample, seeded, type Gate } from './statevector.ts';

export const gcd = (a: number, b: number): number => { while (b) [a, b] = [b, a % b]; return Math.abs(a); };
export const modpow = (b: number, e: number, m: number): number => {
  let r = 1 % m, x = b % m;
  while (e > 0) { if (e & 1) r = (r * x) % m; x = (x * x) % m; e >>= 1; }
  return r;
};
const bits = (n: number) => Math.ceil(Math.log2(n + 1));

/** Classical order of a mod N (for checking the quantum answer). */
export function order(a: number, N: number): number {
  let x = a % N; for (let r = 1; r <= N; r++) { if (x === 1) return r; x = (x * a) % N; }
  return 0;
}

/** Numbers this demo can factor: odd composites that are not prime powers, small enough to simulate. */
export const DEMO_NUMBERS = [15, 21, 33, 35] as const;

export function qubitsFor(N: number): { n: number; t: number; total: number } {
  const n = bits(N), t = 2 * n; return { n, t, total: n + t };
}

/** Continued-fraction convergents p/q of y/Q. */
export function convergents(y: number, Q: number): { p: number; q: number }[] {
  const out: { p: number; q: number }[] = [];
  let [h1, h2, k1, k2] = [1, 0, 0, 1], a = y, b = Q;
  while (b !== 0) {
    const t = Math.floor(a / b);
    [h1, h2] = [t * h1 + h2, h1]; [k1, k2] = [t * k1 + k2, k1];
    out.push({ p: h1, q: k1 });
    [a, b] = [b, a - t * b];
  }
  return out;
}

export interface Reading {
  y: number;
  /** y / Q as a decimal. */
  phase: number;
  convergents: { p: number; q: number }[];
  /** Smallest denominator q (or a small multiple) with a^q = 1 mod N, if any. */
  period: number | null;
  factors: [number, number] | null;
  why: string;
}

export interface ShorRun {
  N: number; a: number; n: number; t: number; Q: number;
  /** a^x mod N for x = 0..r (the repeating pattern the circuit finds). */
  powers: number[];
  trueOrder: number;
  /** Probability of each counting-register result y (length Q). */
  distribution: Float64Array;
  /** Results with probability above 1% — the peaks near multiples of Q/r. */
  peaks: { y: number; p: number }[];
  readings: Reading[];
  factors: [number, number] | null;
  gates: Gate[];
  /** Shortcut: gcd(a, N) > 1, so no quantum step is needed. */
  lucky: [number, number] | null;
}

/** Interpret one measurement y of the counting register. */
export function readMeasurement(y: number, Q: number, a: number, N: number): Reading {
  const phase = y / Q, cs = convergents(y, Q);
  const base: Omit<Reading, 'period' | 'factors' | 'why'> = { y, phase, convergents: cs };
  if (y === 0) return { ...base, period: null, factors: null, why: 'y = 0 carries no information about the period; measure again.' };
  let period: number | null = null;
  for (const { q } of cs) {
    if (q < 1 || q > N) continue;
    for (let m = 1; m * q <= N; m++) if (modpow(a, m * q, N) === 1) { period = m * q; break; }
    if (period) break;
  }
  if (!period) return { ...base, period: null, factors: null, why: 'No convergent gives a period; measure again.' };
  if (period % 2 === 1) return { ...base, period, factors: null, why: `Period r = ${period} is odd, so a^(r/2) does not exist; try another a.` };
  const half = modpow(a, period / 2, N);
  if (half === N - 1) return { ...base, period, factors: null, why: `a^(r/2) ≡ −1 (mod N), which gives only trivial factors; try another a.` };
  const f1 = gcd(half - 1, N), f2 = gcd(half + 1, N);
  const f = [f1, f2].find((x) => x > 1 && x < N);
  if (!f) return { ...base, period, factors: null, why: 'gcd gave only trivial factors; measure again.' };
  return { ...base, period, factors: [Math.min(f, N / f), Math.max(f, N / f)], why: `r = ${period}: gcd(${a}^${period / 2} ± 1, ${N}) = ${f1}, ${f2}.` };
}

/** Pick a base a: coprime to N with an even order whose half power isn't −1 (what a careful run would land on). */
export function goodBase(N: number): number {
  for (let a = 2; a < N; a++) {
    if (gcd(a, N) !== 1) continue;
    const r = order(a, N);
    if (r % 2 === 0 && modpow(a, r / 2, N) !== N - 1) return a;
  }
  throw new Error(`no good base for ${N}`);
}

/**
 * Run Shor's period finding on the simulator.
 * Counting register: qubits 0..t-1. Work register: qubits t..t+n-1, starts in |1>.
 */
export function runShor(N: number, a: number, opts: { shots?: number; seed?: number } = {}): ShorRun {
  if (!Number.isInteger(N) || N < 15 || N % 2 === 0) throw new RangeError('N must be an odd composite ≥ 15');
  const { n, t } = qubitsFor(N), Q = 1 << t;
  if (n + t > 18) throw new RangeError(`N = ${N} needs ${n + t} qubits; this demo stops at 18`);
  const lucky = gcd(a, N) > 1 ? ([gcd(a, N), N / gcd(a, N)].sort((x, y) => x - y) as [number, number]) : null;
  const trueOrder = lucky ? 0 : order(a, N);
  const powers = lucky ? [] : Array.from({ length: trueOrder + 1 }, (_, x) => modpow(a, x, N));

  const s = new StateVector(n + t);
  const counting = Array.from({ length: t }, (_, i) => i);
  const work = Array.from({ length: n }, (_, i) => t + i);
  s.x(work[0]); // work = |1>
  for (const q of counting) s.h(q);
  if (!lucky) {
    for (let j = 0; j < t; j++) {
      // controlled-U^(2^j): multiply the work register by a^(2^j) mod N (exponent reduced mod the order)
      const mult = modpow(a, Number(2n ** BigInt(j) % BigInt(trueOrder)), N);
      const perm = new Int32Array(1 << n);
      for (let v = 0; v < perm.length; v++) perm[v] = v < N ? (v * mult) % N : v; // unitary: multiplication by a unit mod N
      s.cperm(counting[j], work, perm, `×${mult} mod ${N}`);
    }
    s.iqft(counting);
  }
  const distribution = s.marginal(counting);
  const peaks = [...distribution].map((p, y) => ({ y, p })).filter((x) => x.p > 0.01).sort((x, y) => y.p - x.p);
  const draws = sample(distribution, opts.shots ?? 6, seeded(opts.seed ?? 2026));
  const readings = lucky ? [] : draws.map((y) => readMeasurement(y, Q, a, N));
  const factors = lucky ?? readings.find((r) => r.factors)?.factors ?? null;
  return { N, a, n, t, Q, powers, trueOrder, distribution, peaks, readings, factors, gates: s.log, lucky };
}
