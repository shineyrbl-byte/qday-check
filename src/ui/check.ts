import { grade, parseHost, describeKex, describeCert, type ProbeFacts } from '../check/grade.ts';
import { esc } from './util.ts';

export function mountCheck(): void {
  const form = document.querySelector<HTMLFormElement>('#check-form')!;
  const input = document.querySelector<HTMLInputElement>('#host')!;
  const out = document.querySelector<HTMLDivElement>('#result')!;
  const btn = form.querySelector('button')!;

  async function run(value: string) {
    const parsed = parseHost(value);
    if ('error' in parsed) { out.innerHTML = `<p class="error">${esc(parsed.error)}</p>`; return; }
    input.value = parsed.host;
    history.replaceState(null, '', `?host=${encodeURIComponent(parsed.host)}#check`);
    btn.disabled = true;
    out.innerHTML = `<p class="spinner">Connecting to ${esc(parsed.host)} and offering post-quantum key exchange…</p>`;
    try {
      const r = await fetch(`/api/check?host=${encodeURIComponent(parsed.host)}`);
      const body = await r.json() as { facts?: ProbeFacts; error?: string };
      if (!body.facts) throw new Error(body.error ?? 'The check failed.');
      render(body.facts);
    } catch (e) {
      out.innerHTML = `<p class="error">${esc((e as Error).message)}</p>`;
    } finally { btn.disabled = false; }
  }

  function render(f: ProbeFacts) {
    const g = grade(f);
    const risk = { protected: 'Protected from "harvest now, decrypt later"', 'at-risk': 'Recorded traffic could be decrypted on Q-Day', unknown: 'Harvest-now risk: not tested' }[g.harvestNowRisk];
    out.innerHTML = `
      <div class="card">
        <div class="result-head">
          <div class="grade g-${esc(g.grade)}" aria-label="Grade ${esc(g.grade)}">${esc(g.grade)}</div>
          <div><h3>${esc(f.host)}</h3><p>${esc(g.headline)}</p><span class="risk ${g.harvestNowRisk}">${esc(risk)}</span></div>
        </div>
        <ul class="findings">${g.findings.map((x) => `<li class="${x.level}"><strong>${esc(x.title)}</strong><span>${esc(x.detail)}</span></li>`).join('')}</ul>
      </div>
      ${g.topFix ? `<div class="card fix"><h3>🛠 Top fix: ${esc(g.topFix.title)}</h3><ol>${g.topFix.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>${g.topFix.snippet ? `<pre>${esc(g.topFix.snippet)}</pre>` : ''}</div>` : ''}
      <p class="actions-row"><button type="button" class="link" id="print-report">🖨 Print a one-page report</button> · <button type="button" class="link" id="copy-link">Copy link to this result</button></p>
      <p class="meta">${esc(f.tlsVersion)} · ${esc(f.cipher)} · key exchange ${esc(describeKex(f.keyExchange))} · certificate ${esc(describeCert(f.cert.key))} · server ${esc(f.server ?? 'unknown')} · checked ${esc(new Date(f.checkedAt).toLocaleString())}</p>`;
  }

  out.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.id === 'print-report') { document.body.classList.add('printing'); window.print(); document.body.classList.remove('printing'); }
    if (t.id === 'copy-link') navigator.clipboard?.writeText(location.href).then(() => { t.textContent = 'Link copied'; });
  });

  form.addEventListener('submit', (e) => { e.preventDefault(); run(input.value); });
  document.querySelectorAll<HTMLButtonElement>('[data-host]').forEach((b) => b.addEventListener('click', () => { input.value = b.dataset.host!; run(b.dataset.host!); }));
  const initial = new URLSearchParams(location.search).get('host');
  if (initial) { input.value = initial; run(initial); }
}
