// A small gate-level quantum state-vector simulator.
// Qubit q is bit q of the basis-state index (qubit 0 = least significant bit).
// Amplitudes are kept as two Float64Arrays (real, imaginary) of length 2^n.

export type Gate =
  | { kind: 'h'; target: number }
  | { kind: 'x'; target: number }
  | { kind: 'cp'; control: number; target: number; theta: number }
  | { kind: 'swap'; a: number; b: number }
  | { kind: 'cperm'; control: number; register: number[]; label: string; perm: Int32Array };

export const MAX_QUBITS = 22;

export class StateVector {
  readonly n: number;
  readonly re: Float64Array;
  readonly im: Float64Array;
  /** Every gate applied, in order (for drawing the circuit). */
  readonly log: Gate[] = [];

  constructor(n: number) {
    if (!Number.isInteger(n) || n < 1 || n > MAX_QUBITS) throw new RangeError(`qubits must be 1..${MAX_QUBITS}`);
    this.n = n;
    this.re = new Float64Array(1 << n);
    this.im = new Float64Array(1 << n);
    this.re[0] = 1;
  }

  get size(): number { return this.re.length; }

  /** Set the state to the basis state |index>. */
  reset(index = 0): this {
    this.re.fill(0); this.im.fill(0); this.re[index] = 1; this.log.length = 0; return this;
  }

  private check(q: number): void {
    if (!Number.isInteger(q) || q < 0 || q >= this.n) throw new RangeError(`qubit ${q} out of range`);
  }

  h(target: number): this {
    this.check(target);
    const bit = 1 << target, s = Math.SQRT1_2, { re, im } = this;
    for (let i = 0; i < re.length; i++) {
      if (i & bit) continue;
      const j = i | bit;
      const ar = re[i], ai = im[i], br = re[j], bi = im[j];
      re[i] = (ar + br) * s; im[i] = (ai + bi) * s;
      re[j] = (ar - br) * s; im[j] = (ai - bi) * s;
    }
    this.log.push({ kind: 'h', target });
    return this;
  }

  x(target: number): this {
    this.check(target);
    const bit = 1 << target, { re, im } = this;
    for (let i = 0; i < re.length; i++) {
      if (i & bit) continue;
      const j = i | bit;
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
    this.log.push({ kind: 'x', target });
    return this;
  }

  /** Controlled phase: multiplies |..1(control)..1(target)..> by e^{i theta}. */
  cp(control: number, target: number, theta: number): this {
    this.check(control); this.check(target);
    if (control === target) throw new RangeError('control and target must differ');
    const mask = (1 << control) | (1 << target), c = Math.cos(theta), s = Math.sin(theta), { re, im } = this;
    for (let i = 0; i < re.length; i++) {
      if ((i & mask) !== mask) continue;
      const r = re[i], m = im[i];
      re[i] = r * c - m * s; im[i] = r * s + m * c;
    }
    this.log.push({ kind: 'cp', control, target, theta });
    return this;
  }

  swap(a: number, b: number): this {
    this.check(a); this.check(b);
    if (a === b) return this;
    const ba = 1 << a, bb = 1 << b, { re, im } = this;
    for (let i = 0; i < re.length; i++) {
      // visit each pair once: bit a set, bit b clear
      if ((i & ba) && !(i & bb)) {
        const j = (i & ~ba) | bb;
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    this.log.push({ kind: 'swap', a, b });
    return this;
  }

  /**
   * Controlled permutation of a register: when `control` is 1, the register's value v becomes perm[v].
   * perm must be a bijection on 0..2^register.length-1 (so the gate is unitary).
   */
  cperm(control: number, register: number[], perm: Int32Array, label = 'U'): this {
    this.check(control);
    register.forEach((q) => { this.check(q); if (q === control) throw new RangeError('control inside register'); });
    const m = register.length, dim = 1 << m;
    if (perm.length !== dim) throw new RangeError('perm size must be 2^register');
    const seen = new Uint8Array(dim);
    for (const v of perm) { if (v < 0 || v >= dim || seen[v]) throw new RangeError('perm is not a bijection'); seen[v] = 1; }
    const cbit = 1 << control, { re, im } = this;
    let regMask = 0; for (const q of register) regMask |= 1 << q;
    const read = (i: number) => { let v = 0; for (let k = 0; k < m; k++) if (i & (1 << register[k])) v |= 1 << k; return v; };
    const write = (i: number, v: number) => { let o = i & ~regMask; for (let k = 0; k < m; k++) if (v & (1 << k)) o |= 1 << register[k]; return o; };
    const nre = new Float64Array(re), nim = new Float64Array(im);
    for (let i = 0; i < re.length; i++) {
      if (!(i & cbit)) continue;
      const j = write(i, perm[read(i)]);
      nre[j] = re[i]; nim[j] = im[i];
    }
    // indices with control set were all moved (bijection), so copying back is exact
    for (let i = 0; i < re.length; i++) if (i & cbit) { re[i] = nre[i]; im[i] = nim[i]; }
    this.log.push({ kind: 'cperm', control, register: [...register], label, perm });
    return this;
  }

  /** Quantum Fourier transform on qubits[0..k-1] (qubits[0] least significant): |x> -> 1/sqrt(Q) sum_y e^{2 pi i x y / Q} |y>. */
  qft(qubits: number[]): this {
    const k = qubits.length;
    for (let j = k - 1; j >= 0; j--) {
      this.h(qubits[j]);
      for (let m = j - 1; m >= 0; m--) this.cp(qubits[m], qubits[j], Math.PI / (1 << (j - m)));
    }
    for (let j = 0; j < Math.floor(k / 2); j++) this.swap(qubits[j], qubits[k - 1 - j]);
    return this;
  }

  /** Inverse QFT: the gates of qft() in reverse order with negated phases. */
  iqft(qubits: number[]): this {
    const k = qubits.length;
    for (let j = Math.floor(k / 2) - 1; j >= 0; j--) this.swap(qubits[j], qubits[k - 1 - j]);
    for (let j = 0; j < k; j++) {
      for (let m = 0; m < j; m++) this.cp(qubits[m], qubits[j], -Math.PI / (1 << (j - m)));
      this.h(qubits[j]);
    }
    return this;
  }

  probabilities(): Float64Array {
    const p = new Float64Array(this.size);
    for (let i = 0; i < p.length; i++) p[i] = this.re[i] ** 2 + this.im[i] ** 2;
    return p;
  }

  /** Marginal distribution of a register (qubits[0] least significant). */
  marginal(qubits: number[]): Float64Array {
    const out = new Float64Array(1 << qubits.length), p = this.probabilities();
    for (let i = 0; i < p.length; i++) {
      if (p[i] === 0) continue;
      let v = 0; for (let k = 0; k < qubits.length; k++) if (i & (1 << qubits[k])) v |= 1 << k;
      out[v] += p[i];
    }
    return out;
  }

  norm(): number { let s = 0; for (let i = 0; i < this.size; i++) s += this.re[i] ** 2 + this.im[i] ** 2; return s; }
}

/** Sample `shots` values from a probability distribution, with an injectable random source for tests. */
export function sample(dist: ArrayLike<number>, shots: number, rand: () => number = Math.random): number[] {
  const cdf = new Float64Array(dist.length); let acc = 0;
  for (let i = 0; i < dist.length; i++) { acc += dist[i]; cdf[i] = acc; }
  const out: number[] = [];
  for (let s = 0; s < shots; s++) {
    const r = rand() * acc; let lo = 0, hi = cdf.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cdf[mid] < r) lo = mid + 1; else hi = mid; }
    out.push(lo);
  }
  return out;
}

/** Seeded PRNG (mulberry32) so runs can be reproduced. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
