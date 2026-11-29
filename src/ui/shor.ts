import { runShor, goodBase, gcd, qubitsFor, readMeasurement, DEMO_NUMBERS, type ShorRun, type Reading } from '../quantum/shor.ts';
import { sample } from '../quantum/statevector.ts';
import { esc, svgEl } from './util.ts';

export function mountShor(): void {
  const nSel = document.querySelector<HTMLSelectElement>('#shor-n')!;
  const aSel = document.querySelector<HTMLSelectElement>('#shor-a')!;
  const btn = document.querySelector<HTMLButtonElement>('#shor-run')!;
  const out = document.querySelector<HTMLDivElement>('#shor')!;

  nSel.innerHTML = DEMO_NUMBERS.map((N) => `<option value="${N}">${N} (${qubitsFor(N).total} qubits)</option>`).join('');
  const fillBases = () => {
    const N = +nSel.value, good = goodBase(N);
    aSel.innerHTML = Array.from({ length: N - 2 }, (_, i) => i + 2).filter((a) => gcd(a, N) === 1)
      .map((a) => `<option value="${a}" ${a === good ? 'selected' : ''}>${a}</option>`).join('');
  };
  nSel.addEventListener('change', fillBases);
  fillBases();

  btn.addEventListener('click', () => {
    btn.disabled = true; out.innerHTML = '<p class="spinner">Simulating every amplitude…</p>';
    setTimeout(() => {
      const t0 = performance.now();
      const run = runShor(+nSel.value, +aSel.value, { shots: 0 });
      render(run, performance.now() - t0);
      btn.disabled = false;
    }, 30);
  });

  function render(run: ShorRun, ms: number) {
    const { N, a, n, t, Q } = run;
    const readings: Reading[] = [];
    const amps = 2 ** (n + t);
    out.innerHTML = `
      <div class="card step"><div class="num">1</div><div>
        <h3>The classical trick: factoring = finding a period</h3>
        <p>Pick a number <b>a = ${a}</b>. The powers of ${a}, divided by ${N}, leave remainders that repeat. If we know how often they repeat (the <b>period r</b>), a little maths gives the factors of ${N}.</p>
        <div class="powers">${run.powers.map((p, x) => `<span class="${p === 1 && x > 0 ? 'one' : ''}">${a}<sup>${x}</sup> mod ${N} = ${p}</span>`).join('')}<span>…</span></div>
        <p class="small">Here the pattern is short and easy to see. For a real 2048-bit key the period is astronomically long, and no ordinary computer can find it. A quantum computer can.</p>
      </div></div>
      <div class="card step"><div class="num">2</div><div>
        <h3>The quantum circuit: ${n + t} qubits, ${run.gates.length} gates</h3>
        <p>${t} <b>counting qubits</b> go into superposition (H gates), so the machine evaluates <i>every</i> power of ${a} at once in the ${n} <b>work qubits</b>. The <b>inverse quantum Fourier transform</b> (QFT†) turns the repeating pattern into peaks. The simulator tracked ${amps.toLocaleString()} complex amplitudes in ${ms.toFixed(0)} ms.</p>
        <div class="circuit">${circuitSvg(run)}</div>
      </div></div>
      <div class="card step"><div class="num">3</div><div>
        <h3>Measure: results cluster near multiples of ${Q}/r</h3>
        <p>Each bar is the probability of reading that number from the ${t} counting qubits (0 to ${Q - 1}). Interference piles the probability into ${clusters(run)} clusters${run.trueOrder ? `, spaced about ${(Q / run.trueOrder).toFixed(1)} apart` : ''}; everything else cancels out.</p>
        ${histSvg(run)}
        <p><button class="measure" type="button">Measure once</button> <button class="link measure5" type="button">measure 5 times</button></p>
        <div class="readings-wrap"></div>
      </div></div>
      <div class="card step"><div class="num">4</div><div>
        <h3>So how close is a real attack?</h3>
        <div class="scale">
          <div><b>${n + t}</b>perfect simulated qubits to factor ${N} here</div>
          <div><b>&lt; 1 million</b>noisy physical qubits, running under a week, to factor RSA-2048 (<a href="https://arxiv.org/abs/2505.15917" target="_blank" rel="noopener">Gidney 2025</a>)</div>
          <div><b>~1,000</b>physical qubits in today's largest machines, too noisy for this</div>
        </div>
        <p class="small">Nobody can break RSA-2048 today. The worry is data recorded today and decrypted later, and that's what post-quantum key exchange (the check above) prevents.</p>
      </div></div>`;
    const wrap = out.querySelector<HTMLDivElement>('.readings-wrap')!;
    const measure = (k: number) => {
      for (const y of sample(run.distribution, k)) readings.push(readMeasurement(y, Q, a, N));
      wrap.innerHTML = readingsTable(readings, run);
    };
    out.querySelector('.measure')!.addEventListener('click', () => measure(1));
    out.querySelector('.measure5')!.addEventListener('click', () => measure(5));
    if (run.lucky) wrap.innerHTML = `<p class="factored">Lucky: gcd(${a}, ${N}) = ${run.lucky[0]}, so ${N} = ${run.lucky[0]} × ${run.lucky[1]} without any quantum step. Pick another a to see the circuit work.</p>`;
  }
}

function readingsTable(rs: Reading[], run: ShorRun): string {
  const win = rs.find((r) => r.factors);
  return `<table class="readings"><thead><tr><th>Read y</th><th>y / ${run.Q}</th><th>Continued fraction guesses</th><th>Result</th></tr></thead><tbody>
    ${rs.map((r) => `<tr><td class="mono">${r.y}</td><td class="mono">${r.phase.toFixed(4)}</td><td class="mono">${r.convergents.filter((c) => c.q <= run.N).map((c) => `${c.p}/${c.q}`).join(', ') || '–'}</td><td>${esc(r.why)}</td></tr>`).join('')}
  </tbody></table>${win ? `<p class="factored">${run.N} = ${win.factors![0]} × ${win.factors![1]}, found by the quantum period r = ${win.period}.</p>` : ''}`;
}

function clusters(run: ShorRun): number {
  const ys = run.peaks.map((p) => p.y).sort((a, b) => a - b);
  let c = 0, last = -Infinity;
  for (const y of ys) { if (y - last > run.Q / 40) c++; last = y; }
  return c;
}

function circuitSvg(run: ShorRun): string {
  const { n, t } = run, rows = n + t, rowH = 26, x0 = 70, colW = 52;
  const ctrl = run.gates.filter((g) => g.kind === 'cperm');
  const cols = 1 + Math.max(1, ctrl.length) + 1 + 1; // H, controlled-U..., QFT†, measure
  const W = x0 + cols * colW + 40, H = rows * rowH + 34;
  // counting qubits on top, work register below with a small gap
  const yq = (q: number) => (q < t ? 14 + q * rowH : 14 + q * rowH + 6);
  let s = '';
  for (let q = 0; q < rows; q++) {
    s += svgEl('line', { x1: x0 - 8, y1: yq(q), x2: W - 20, y2: yq(q), stroke: 'currentColor', 'stroke-opacity': 0.35 });
    s += svgEl('text', { x: 4, y: yq(q) + 4, 'font-size': 11 }, q < t ? `c${q} |0⟩` : `w${q - t} |${q === t ? 1 : 0}⟩`);
  }
  // H column
  for (let q = 0; q < t; q++) {
    s += svgEl('rect', { x: x0, y: yq(q) - 9, width: 20, height: 18, rx: 3, fill: 'var(--accent)' });
    s += svgEl('text', { x: x0 + 6, y: yq(q) + 4, 'font-size': 11, fill: '#fff', style: 'fill:#fff' }, 'H');
  }
  // controlled multiplications
  ctrl.forEach((g, i) => {
    if (g.kind !== 'cperm') return;
    const cx = x0 + colW * (i + 1) + 8;
    const top = yq(t), bot = yq(rows - 1);
    s += svgEl('line', { x1: cx + 16, y1: yq(g.control), x2: cx + 16, y2: top - 9, stroke: 'var(--accent-2)', 'stroke-width': 1.5 });
    s += svgEl('circle', { cx: cx + 16, cy: yq(g.control), r: 4, fill: 'var(--accent-2)' });
    s += svgEl('rect', { x: cx, y: top - 9, width: 34, height: bot - top + 18, rx: 4, fill: 'var(--accent-2)', 'fill-opacity': 0.85 });
    s += svgEl('text', { x: cx + 3, y: (top + bot) / 2 + 4, 'font-size': 10, fill: '#fff', style: 'fill:#fff' }, g.label.split(' ')[0]);
  });
  // QFT† box
  const qx = x0 + colW * (Math.max(1, ctrl.length) + 1) + 8;
  s += svgEl('rect', { x: qx, y: yq(0) - 10, width: 40, height: yq(t - 1) - yq(0) + 20, rx: 5, fill: 'var(--peak)' });
  s += svgEl('text', { x: qx + 4, y: (yq(0) + yq(t - 1)) / 2 + 4, 'font-size': 11, fill: '#fff', style: 'fill:#fff' }, 'QFT†');
  // measure
  const mx = qx + colW;
  for (let q = 0; q < t; q++) {
    s += svgEl('rect', { x: mx, y: yq(q) - 9, width: 22, height: 18, rx: 3, fill: 'var(--card)', stroke: 'currentColor' });
    s += svgEl('path', { d: `M${mx + 4} ${yq(q) + 5} Q${mx + 11} ${yq(q) - 6} ${mx + 18} ${yq(q) + 5}`, fill: 'none', stroke: 'currentColor' });
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Shor circuit: ${t} counting qubits with H gates, ${ctrl.length} controlled modular multiplications on ${n} work qubits, inverse QFT, measurement" style="color:var(--fg)">${s}</svg>`;
}

function histSvg(run: ShorRun): string {
  const { Q, distribution } = run, W = 900, H = 220, pad = 30;
  const max = Math.max(...distribution);
  const bw = (W - pad * 2) / Q;
  let bars = '';
  for (let y = 0; y < Q; y++) {
    const p = distribution[y]; if (p < 1e-6) continue;
    const h = (p / max) * (H - pad - 20);
    bars += svgEl('rect', { x: pad + y * bw, y: H - pad - h, width: Math.max(1, bw), height: h, fill: p > 0.01 ? 'var(--peak)' : 'var(--amp)' });
  }
  // label only the tallest bar of each cluster
  const shown: { y: number; p: number }[] = [];
  for (const pk of run.peaks) if (shown.length < 12 && !shown.some((s) => Math.abs(s.y - pk.y) < Q / 40)) shown.push(pk);
  const labels = shown.sort((a, b) => a.y - b.y).map(({ y, p }) =>
    svgEl('text', { x: pad + y * bw + bw / 2, y: H - pad - (p / max) * (H - pad - 20) - 5, 'font-size': 12, 'text-anchor': 'middle', fill: 'var(--fg)' }, String(y))).join('');
  const axis = svgEl('line', { x1: pad, y1: H - pad, x2: W - pad, y2: H - pad, stroke: 'currentColor', 'stroke-opacity': 0.4 })
    + svgEl('text', { x: pad, y: H - 10, 'font-size': 12, fill: 'var(--muted)' }, '0')
    + svgEl('text', { x: W - pad, y: H - 10, 'font-size': 12, 'text-anchor': 'end', fill: 'var(--muted)' }, String(Q - 1));
  return `<svg class="hist" viewBox="0 0 ${W} ${H}" role="img" aria-label="Measurement probabilities with ${run.peaks.length} peaks" style="color:var(--fg)">${bars}${labels}${axis}</svg>`;
}
