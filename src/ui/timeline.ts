// Mosca's inequality: data is at risk if  shelf life (x) + migration time (y) > years until a quantum computer (z).
import { esc } from './util.ts';

export interface Mosca { x: number; y: number; z: number }
export function moscaVerdict({ x, y, z }: Mosca, year = new Date().getFullYear()) {
  const atRisk = x + y > z;
  // Protection starts after migration (year + y). Data sent before then must stay secret until (sent + x).
  // It is exposed if sent + x > year + z, i.e. data sent after (year + z - x) and before (year + y).
  const exposedFrom = Math.max(year, year + z - x), exposedTo = year + y;
  return { atRisk, exposedFrom, exposedTo, qday: year + z, safeFrom: year + y, gap: x + y - z };
}

const PRESETS: [string, number][] = [['Login sessions', 1], ['Financial records', 7], ['Student records', 10], ['Medical records', 25], ['Government secrets', 50]];

export function mountTimeline(): void {
  const root = document.querySelector<HTMLDivElement>('#timeline')!;
  root.innerHTML = `
    <div class="card">
      <div class="tl-controls">
        <label>x · How long must your data stay secret? <output id="ox"></output><input id="x" type="range" min="1" max="50" value="10" />
          <span class="presets">${PRESETS.map(([n, v]) => `<button type="button" data-x="${v}">${esc(n)}</button>`).join('')}</span></label>
        <label>y · How long would switching take you? <output id="oy"></output><input id="y" type="range" min="0" max="15" value="3" />
          <span class="small">Turning on hybrid key exchange can take a day. Replacing old systems can take years.</span></label>
        <label>z · Years until a quantum computer breaks RSA? <output id="oz"></output><input id="z" type="range" min="3" max="30" value="12" />
          <span class="small">Nobody knows. Experts surveyed by the <a href="https://globalriskinstitute.org/publication/quantum-threat-timeline-report-2025b/" target="_blank" rel="noopener">Global Risk Institute</a> give a real chance within 10 years. Pick your own assumption.</span></label>
      </div>
      <div class="tl-bar" id="bar"></div>
      <p class="verdict" id="verdict"></p>
      <p class="small" id="explain"></p>
    </div>`;
  const get = (id: string) => root.querySelector<HTMLInputElement>(`#${id}`)!;
  const update = () => {
    const m = { x: +get('x').value, y: +get('y').value, z: +get('z').value };
    root.querySelector('#ox')!.textContent = `${m.x} yr`; root.querySelector('#oy')!.textContent = `${m.y} yr`; root.querySelector('#oz')!.textContent = `${m.z} yr`;
    const v = moscaVerdict(m), year = new Date().getFullYear();
    const span = Math.max(m.x + m.y, m.z) + 4, pct = (yr: number) => `${((yr - year) / span) * 100}%`;
    // Yellow: still switching (classical encryption). Purple: the last classically-encrypted data (sent when the switch
    // finishes) must stay secret this long. Red: the part of that secrecy period that falls after Q-Day.
    const lastSecretUntil = year + m.y + m.x, redFrom = Math.max(v.qday, year + m.y);
    root.querySelector('#bar')!.innerHTML = `
      <div class="track"></div>
      <div class="seg" style="left:0;width:${pct(year + m.y)};background:var(--warn)" title="still switching"></div>
      <div class="seg" style="left:${pct(year + m.y)};width:${pct(year + m.x)};background:var(--accent);opacity:.75" title="last classical data must stay secret"></div>
      ${v.atRisk ? `<div class="seg" style="left:${pct(redFrom)};width:${pct(year + (lastSecretUntil - redFrom))};background:var(--bad)" title="secret data exposed after Q-Day"></div>` : ''}
      <div class="qday" style="left:${pct(v.qday)}"><span>Q-Day ${v.qday}</span></div>
      ${[0, Math.round(span / 2), span].map((d) => `<span class="tick" style="left:${(d / span) * 100}%">${year + d}</span>`).join('')}`;
    const vEl = root.querySelector('#verdict')!;
    vEl.className = `verdict ${v.atRisk ? 'bad' : 'good'}`;
    vEl.textContent = v.atRisk
      ? `At risk: data sent between ${v.exposedFrom} and ${v.exposedTo} could still be secret-worthy on Q-Day (${v.gap} year${v.gap === 1 ? '' : 's'} too late).`
      : `On track: if you switch within ${m.y} year${m.y === 1 ? '' : 's'}, your data expires before Q-Day.`;
    root.querySelector('#explain')!.textContent = `x + y = ${m.x + m.y} years ${v.atRisk ? '>' : '≤'} z = ${m.z} years. Yellow: years still on classical encryption while you switch. Purple: how long the last of that data must stay secret. Red: secret data still exposed after Q-Day.`;
  };
  root.querySelectorAll('input').forEach((i) => i.addEventListener('input', update));
  root.querySelectorAll<HTMLButtonElement>('[data-x]').forEach((b) => b.addEventListener('click', () => { get('x').value = b.dataset.x!; update(); }));
  update();
}
