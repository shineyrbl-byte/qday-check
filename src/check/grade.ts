// Turns what a TLS handshake revealed into a quantum-readiness grade with plain-language reasons.
// Pure functions: the server probe (api/check.ts) gathers the facts; this file decides what they mean.

export type KeyExchange = { name: string; type: string; size?: number };
export type CertKey = { type: string; bits?: number; curve?: string };

export interface ProbeFacts {
  host: string;
  /** "TLSv1.3", "TLSv1.2", ... */
  tlsVersion: string;
  cipher: string;
  keyExchange: KeyExchange | null;
  cert: { key: CertKey; issuer: string; validTo: string; daysLeft: number; subjectAltNames: number; trusted?: boolean; trustError?: string };
  /** Did our probe itself offer post-quantum groups? If not, "classical" is unknown, not a fail. */
  probeOfferedPq: boolean;
  server?: string | null;
  checkedAt: string;
}

export type Level = 'good' | 'ok' | 'warn' | 'bad' | 'info';
export interface Finding { id: string; level: Level; title: string; detail: string }
export interface Fix { title: string; steps: string[]; snippet?: string }
export interface Grade {
  grade: 'A+' | 'A' | 'B' | 'D' | 'F' | '?';
  headline: string;
  /** Can traffic recorded today be decrypted by a future quantum computer? */
  harvestNowRisk: 'protected' | 'at-risk' | 'unknown';
  findings: Finding[];
  topFix: Fix | null;
}

/** Hybrid ML-KEM key-exchange groups (TLS 1.3). */
const PQ_GROUPS = /mlkem|kyber/i;
export const isPqGroup = (name: string | undefined) => !!name && PQ_GROUPS.test(name);
const PQ_CERT = /ml-?dsa|slh-?dsa|dilithium|sphincs|falcon/i;

export function describeKex(k: KeyExchange | null): string {
  if (!k) return 'unknown';
  if (isPqGroup(k.name)) return `${k.name} (hybrid: X25519 + ML-KEM-768, post-quantum)`;
  if (/x25519/i.test(k.name)) return `${k.name} (elliptic curve, classical)`;
  if (/^(P-|prime|secp)/i.test(k.name)) return `${k.name} (elliptic curve, classical)`;
  if (/dh/i.test(k.type)) return `${k.name || 'finite-field DH'}${k.size ? ` ${k.size}-bit` : ''} (classical)`;
  return `${k.name} (classical)`;
}

export function describeCert(c: CertKey): string {
  if (PQ_CERT.test(c.type)) return `${c.type.toUpperCase()} (post-quantum signature)`;
  if (c.type === 'rsa') return `RSA-${c.bits ?? '?'}`;
  if (c.type === 'ec') return `ECDSA ${c.curve ?? ''}`.trim();
  if (c.type === 'ed25519' || c.type === 'ed448') return c.type.toUpperCase();
  return c.type || 'unknown';
}

const versionRank = (v: string) => ({ 'TLSv1.3': 4, 'TLSv1.2': 3, 'TLSv1.1': 2, TLSv1: 1 } as Record<string, number>)[v] ?? 0;

/** Guess the host/provider from headers and certificate issuer, to tailor the fix. */
export function provider(f: ProbeFacts): 'cloudflare' | 'nginx' | 'apache' | 'caddy' | 'aws' | 'vercel' | 'netlify' | 'github-pages' | 'other' {
  const s = `${f.server ?? ''}`.toLowerCase();
  if (s.includes('cloudflare')) return 'cloudflare';
  if (s.includes('vercel')) return 'vercel';
  if (s.includes('netlify')) return 'netlify';
  if (s.includes('github.com') || s.includes('github')) return 'github-pages';
  if (s.includes('awselb') || s.includes('cloudfront') || s.includes('amazons3')) return 'aws';
  if (s.includes('caddy')) return 'caddy';
  if (s.includes('nginx')) return 'nginx';
  if (s.includes('apache')) return 'apache';
  return 'other';
}

function fixFor(f: ProbeFacts): Fix {
  const p = provider(f);
  const common = 'Then run this check again: the key exchange should read X25519MLKEM768.';
  switch (p) {
    case 'cloudflare':
      return { title: 'Turn on post-quantum TLS to your visitors (Cloudflare)', steps: ['Cloudflare enables hybrid ML-KEM by default for browsers that offer it, so check SSL/TLS settings for anything that limits TLS 1.3.', 'Make sure the minimum TLS version allows TLS 1.3 and TLS 1.3 is on.', common] };
    case 'nginx':
      return { title: 'Enable hybrid ML-KEM in nginx', steps: ['Use nginx built against OpenSSL 3.5 or newer (check with `nginx -V`).', 'Add the group list below to your server block and reload nginx.', common], snippet: 'ssl_protocols TLSv1.2 TLSv1.3;\nssl_ecdh_curve X25519MLKEM768:X25519:prime256v1;' };
    case 'apache':
      return { title: 'Enable hybrid ML-KEM in Apache', steps: ['Use Apache httpd with mod_ssl linked against OpenSSL 3.5 or newer.', 'Set the curves below and restart Apache.', common], snippet: 'SSLProtocol -all +TLSv1.2 +TLSv1.3\nSSLOpenSSLConfCmd Curves X25519MLKEM768:X25519:prime256v1' };
    case 'caddy':
      return { title: 'Update Caddy', steps: ['Recent Caddy releases offer hybrid ML-KEM by default; update to the latest version.', 'If you set `curves` in your Caddyfile, add x25519mlkem768 first.', common] };
    case 'aws':
      return { title: 'Choose a post-quantum TLS policy (AWS)', steps: ['On your load balancer or CloudFront distribution, pick a security policy that includes ML-KEM (AWS names them with "PQ").', common] };
    default:
      return { title: 'Ask your host to enable hybrid post-quantum key exchange', steps: ['Ask your hosting provider or IT team: "Can you enable TLS 1.3 with the X25519MLKEM768 key exchange?" It is a configuration change, not new hardware.', 'Self-hosted? Use a web server built against OpenSSL 3.5 or newer and put X25519MLKEM768 first in its group list.', common], snippet: '# nginx example\nssl_ecdh_curve X25519MLKEM768:X25519:prime256v1;' };
  }
}

export function grade(f: ProbeFacts): Grade {
  const findings: Finding[] = [];
  const v = versionRank(f.tlsVersion);
  const pqKex = isPqGroup(f.keyExchange?.name);
  const pqCert = PQ_CERT.test(f.cert.key.type);

  // 1. Protocol
  if (v >= 4) findings.push({ id: 'tls', level: 'good', title: 'TLS 1.3', detail: 'The newest TLS version, needed for post-quantum key exchange.' });
  else if (v === 3) findings.push({ id: 'tls', level: 'bad', title: `${f.tlsVersion} only`, detail: 'Post-quantum key exchange only exists in TLS 1.3. Enable TLS 1.3 first.' });
  else findings.push({ id: 'tls', level: 'bad', title: `${f.tlsVersion || 'Old TLS'}`, detail: 'This TLS version is outdated and unsafe even against ordinary attackers.' });

  // 2. Key exchange: decides "harvest now, decrypt later"
  let harvestNowRisk: Grade['harvestNowRisk'];
  if (pqKex) {
    harvestNowRisk = 'protected';
    findings.push({ id: 'kex', level: 'good', title: 'Post-quantum key exchange', detail: `${describeKex(f.keyExchange)}. Traffic recorded today stays private even against a future quantum computer, as long as ML-KEM holds.` });
  } else if (!f.probeOfferedPq) {
    harvestNowRisk = 'unknown';
    findings.push({ id: 'kex', level: 'info', title: 'Key exchange: could not test post-quantum', detail: `Negotiated ${describeKex(f.keyExchange)}, but this checker's runtime could not offer post-quantum groups, so the site may support them anyway.` });
  } else {
    harvestNowRisk = 'at-risk';
    findings.push({ id: 'kex', level: 'bad', title: 'Classical key exchange only', detail: `${describeKex(f.keyExchange)}. We offered ML-KEM and the site chose a classical group. Anyone recording this traffic today could decrypt it once a large quantum computer exists ("harvest now, decrypt later").` });
  }

  // 3. Certificate: matters only after Q-Day (forgery), not retroactively
  const ck = f.cert.key;
  if (pqCert) findings.push({ id: 'cert', level: 'good', title: 'Post-quantum certificate', detail: `${describeCert(ck)}. Rare today.` });
  else {
    const weakRsa = ck.type === 'rsa' && (ck.bits ?? 0) < 2048;
    findings.push({ id: 'cert', level: weakRsa ? 'bad' : 'info', title: `Certificate key: ${describeCert(ck)}`,
      detail: weakRsa ? 'Under 2048 bits is weak even against today\'s computers. Replace the certificate now.'
        : 'Shor\'s algorithm will break this signature on Q-Day, letting an attacker impersonate the site from then on. It cannot unlock past traffic. Browsers do not accept post-quantum certificates yet, so there is nothing to change today; plan for it.' });
  }

  // 4. Expiry
  if (f.cert.daysLeft < 0) findings.push({ id: 'expiry', level: 'bad', title: 'Certificate expired', detail: `Expired ${-f.cert.daysLeft} days ago.` });
  else if (f.cert.daysLeft < 14) findings.push({ id: 'expiry', level: 'warn', title: `Certificate expires in ${f.cert.daysLeft} days`, detail: 'Renew it soon (automate with ACME / Let\'s Encrypt).' });
  else findings.push({ id: 'expiry', level: 'ok', title: `Certificate valid for ${f.cert.daysLeft} more days`, detail: `Issued by ${f.cert.issuer || 'unknown'}.` });

  if (f.cert.trusted === false) findings.push({ id: 'trust', level: 'bad', title: 'Certificate not trusted', detail: `Browsers will warn visitors (${f.cert.trustError ?? 'not trusted'}).` });

  // Grade
  let g: Grade['grade'], headline: string;
  if (v < 3 || f.cert.daysLeft < 0 || f.cert.trusted === false) { g = 'F'; headline = 'Unsafe today, before quantum computers even arrive.'; }
  else if (v === 3) { g = 'D'; headline = 'Stuck on TLS 1.2, so post-quantum protection is impossible until TLS 1.3 is turned on.'; }
  else if (pqKex && pqCert) { g = 'A+'; headline = 'Post-quantum key exchange and a post-quantum certificate. Ahead of almost everyone.'; }
  else if (pqKex) { g = 'A'; headline = 'Quantum-safe against "harvest now, decrypt later". Traffic recorded today stays private.'; }
  else if (harvestNowRisk === 'unknown') { g = '?'; headline = 'TLS 1.3 is on, but this check could not test post-quantum key exchange.'; }
  else { g = 'B'; headline = 'Safe against today\'s attackers, but traffic recorded today could be decrypted on Q-Day.'; }

  const topFix = g === 'B' ? fixFor(f)
    : g === 'D' ? { title: 'Turn on TLS 1.3', steps: ['Enable TLS 1.3 on your web server or hosting panel (most hosts support it).', 'Then enable the X25519MLKEM768 key exchange and run this check again.'] }
    : g === 'F' ? { title: 'Fix the basics first', steps: ['Install a valid certificate (free from Let\'s Encrypt) and enable TLS 1.2 and 1.3.', 'Then come back for the post-quantum step.'] }
    : null;
  return { grade: g, headline, harvestNowRisk, findings, topFix };
}

/** Normalise user input ("https://Example.com/path") to a hostname, or explain why not. */
export function parseHost(input: string): { host: string } | { error: string } {
  let s = input.trim().toLowerCase();
  if (!s) return { error: 'Type a website address, like example.com.' };
  s = s.replace(/^[a-z]+:\/\//, '').split(/[/?#]/)[0].replace(/:\d+$/, '').replace(/\.$/, '');
  if (s.length > 253) return { error: 'That address is too long.' };
  if (/^\d+\.\d+\.\d+\.\d+$/.test(s) || s.includes(':')) return { error: 'Use a domain name, not an IP address.' };
  if (!/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/.test(s)) return { error: 'That doesn\'t look like a website address.' };
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp)$/.test(s)) return { error: 'Only public websites can be checked.' };
  return { host: s };
}
