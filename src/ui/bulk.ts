import { grade, parseHost, type ProbeFacts } from '../check/grade.ts';
import { esc } from './util.ts';

export const BULK_MAX = 15;
type Row = { host: string; grade: string; risk: string; tls: string; kex: string; cert: string; fix: string; error?: string };

/** Turn rows into CSV (RFC 4180 quoting). */
export function toCsv(rows: Row[]): string {
  const cols: (keyof Row)[] = ['host', 'grade', 'risk', 'tls', 'kex', 'cert', 'fix', 'error'];
  const q = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => q(r[c])).join(','))].join('\n') + '\n';
}

/** Split pasted text into unique valid hosts plus the lines that weren't. */
export function parseList(text: string): { hosts: string[]; bad: string[] } {
  const hosts: string[] = [], bad: string[] = [];
  for (const line of text.split(/[\n,;\s]+/).map((l) => l.trim()).filter(Boolean)) {
    const p = parseHost(line);
    if ('error' in p) bad.push(line); else if (!hosts.includes(p.host)) hosts.push(p.host);
  }
  return { hosts, bad };
}

export function mountBulk(): void {
  const ta = document.querySelector<HTMLTextAreaElement>('#bulk-hosts')!;
  const run = document.querySelector<HTMLButtonElement>('#bulk-run')!;
  const csv = document.querySelector<HTMLButtonElement>('#bulk-csv')!;
  const out = document.querySelector<HTMLDivElement>('#bulk-out')!;
  let rows: Row[] = [];

  const draw = (pending: string[]) => {
    const done = rows.filter((r) => !r.error), safe = done.filter((r) => r.risk === 'protected').length;
    out.innerHTML = `${done.length ? `<p class="verdict ${safe === done.length ? 'good' : 'bad'}">${safe} of ${done.length} site${done.length === 1 ? '' : 's'} protected against "harvest now, decrypt later".</p>` : ''}
      <table class="readings"><thead><tr><th>Site</th><th>Grade</th><th>TLS</th><th>Key exchange</th><th>Top fix</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td><a href="?host=${encodeURIComponent(r.host)}#check">${esc(r.host)}</a></td><td><b>${esc(r.grade)}</b></td><td>${esc(r.tls)}</td><td class="mono">${esc(r.error ?? r.kex)}</td><td>${esc(r.fix)}</td></tr>`).join('')}
      ${pending.map((h) => `<tr><td>${esc(h)}</td><td colspan="4" class="spinner">checking…</td></tr>`).join('')}
      </tbody></table>`;
  };

  run.addEventListener('click', async () => {
    const { hosts, bad } = parseList(ta.value);
    if (!hosts.length) { out.innerHTML = `<p class="error">Paste at least one website address.</p>`; return; }
    const list = hosts.slice(0, BULK_MAX);
    rows = []; csv.hidden = true; run.disabled = true;
    const note = [hosts.length > BULK_MAX ? `Checking the first ${BULK_MAX}.` : '', bad.length ? `Skipped: ${bad.join(', ')}.` : ''].filter(Boolean).join(' ');
    const queue = [...list];
    const worker = async () => {
      while (queue.length) {
        const host = queue.shift()!;
        try {
          const r = await fetch(`/api/check?host=${encodeURIComponent(host)}`);
          const body = await r.json() as { facts?: ProbeFacts; error?: string };
          if (!body.facts) throw new Error(body.error ?? 'failed');
          const f = body.facts, g = grade(f);
          rows.push({ host, grade: g.grade, risk: g.harvestNowRisk, tls: f.tlsVersion, kex: f.keyExchange?.name ?? '', cert: `${f.cert.key.type}${f.cert.key.bits ? '-' + f.cert.key.bits : ''}`, fix: g.topFix?.title ?? '—' });
        } catch (e) { rows.push({ host, grade: '–', risk: '', tls: '', kex: '', cert: '', fix: '', error: (e as Error).message }); }
        rows.sort((a, b) => list.indexOf(a.host) - list.indexOf(b.host));
        draw(list.filter((h) => !rows.some((r) => r.host === h)));
      }
    };
    draw(list);
    await Promise.all([worker(), worker(), worker()]);
    if (note) out.insertAdjacentHTML('beforeend', `<p class="small">${esc(note)}</p>`);
    csv.hidden = false; run.disabled = false;
  });

  csv.addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `qday-check-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}
