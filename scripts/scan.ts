// Scans a list of public sites with the same probe the app uses and writes docs/scan.json + docs/SCAN.md.
// Run: node --experimental-strip-types scripts/scan.ts
import { writeFileSync } from 'node:fs';
import { probe } from '../api/check.ts';
import { grade } from '../src/check/grade.ts';

const SITES: Record<string, string[]> = {
  'Big tech & CDNs': ['google.com', 'cloudflare.com', 'microsoft.com', 'apple.com', 'amazon.com', 'github.com', 'wikipedia.org', 'mozilla.org'],
  'Universities': ['mit.edu', 'stanford.edu', 'ox.ac.uk', 'cam.ac.uk', 'iitb.ac.in', 'bits-pilani.ac.in', 'nus.edu.sg', 'utoronto.ca'],
  'Health': ['who.int', 'nhs.uk', 'mayoclinic.org', 'cdc.gov', 'clevelandclinic.org', 'aiims.edu', 'webmd.com', 'medlineplus.gov'],
  'Government': ['gov.uk', 'usa.gov', 'india.gov.in', 'canada.ca', 'europa.eu', 'australia.gov.au', 'nist.gov', 'irs.gov'],
  'Banks & payments': ['chase.com', 'hsbc.com', 'barclays.co.uk', 'sbi.co.in', 'hdfcbank.com', 'paypal.com', 'stripe.com', 'visa.com'],
};

type Row = { group: string; host: string; grade: string; tls?: string; kex?: string; cert?: string; error?: string };
const rows: Row[] = [];
for (const [group, hosts] of Object.entries(SITES)) {
  for (const host of hosts) {
    try {
      const f = await probe(host); const g = grade(f);
      rows.push({ group, host, grade: g.grade, tls: f.tlsVersion, kex: f.keyExchange?.name, cert: `${f.cert.key.type}${f.cert.key.bits ? '-' + f.cert.key.bits : f.cert.key.curve ? ' ' + f.cert.key.curve : ''}` });
    } catch (e) { rows.push({ group, host, grade: '–', error: (e as Error).message }); }
    console.log(rows.at(-1));
  }
}
const date = new Date().toISOString().slice(0, 10);
writeFileSync('docs/scan.json', JSON.stringify({ date, rows }, null, 2));
const ok = rows.filter((r) => !r.error);
const pq = (rs: Row[]) => rs.filter((r) => /mlkem/i.test(r.kex ?? '')).length;
let md = `# Post-quantum readiness scan (${date})\n\nOne TLS handshake per site from a single location, offering \`X25519MLKEM768\` first (same probe as the app). A site can serve different configurations to different locations, so treat this as a snapshot.\n\n`;
md += `**${pq(ok)} of ${ok.length} reachable sites (${Math.round((pq(ok) / ok.length) * 100)}%) negotiated post-quantum key exchange.**\n\n| Group | Post-quantum | Sites |\n|---|---|---|\n`;
for (const g of Object.keys(SITES)) { const rs = ok.filter((r) => r.group === g); md += `| ${g} | ${pq(rs)} / ${rs.length} | ${rs.map((r) => `${r.host} (${r.grade})`).join(', ')} |\n`; }
md += `\n| Site | Grade | TLS | Key exchange | Certificate key |\n|---|---|---|---|---|\n`;
for (const r of rows) md += `| ${r.host} | ${r.grade} | ${r.tls ?? ''} | ${r.kex ?? r.error ?? ''} | ${r.cert ?? ''} |\n`;
writeFileSync('docs/SCAN.md', md);
console.log(`PQ: ${pq(ok)}/${ok.length}`);
