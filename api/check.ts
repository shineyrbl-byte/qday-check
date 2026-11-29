// GET /api/check?host=example.com  ->  { facts } | { error }
// Opens one TLS connection to the site (port 443), offering hybrid post-quantum groups first, and reports what was
// negotiated. Grading happens in the browser (src/check/grade.ts). Self-contained: no imports outside node:*.
import tls from 'node:tls';
import dns from 'node:dns/promises';
import net from 'node:net';

const GROUPS_PQ = 'X25519MLKEM768:SecP256r1MLKEM768:X25519:P-256:P-384';
const GROUPS_CLASSICAL = 'X25519:P-256:P-384';
const TIMEOUT_MS = 8000;

/** Can this Node/OpenSSL offer ML-KEM groups at all? */
export const runtimeOffersPq: boolean = (() => {
  try { tls.createSecureContext({ ecdhCurve: GROUPS_PQ }); return true; } catch { return false; }
})();

function hostError(input: string): { host: string } | { error: string } {
  let s = String(input ?? '').trim().toLowerCase();
  s = s.replace(/^[a-z]+:\/\//, '').split(/[/?#]/)[0].replace(/:\d+$/, '').replace(/\.$/, '');
  if (!s) return { error: 'Type a website address, like example.com.' };
  if (net.isIP(s) || s.includes(':')) return { error: 'Use a domain name, not an IP address.' };
  if (!/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/.test(s)) return { error: 'That doesn\'t look like a website address.' };
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp)$/.test(s)) return { error: 'Only public websites can be checked.' };
  return { host: s };
}

/** True for loopback, private, link-local, carrier-NAT, multicast and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
  }
  const s = ip.toLowerCase();
  if (s === '::' || s === '::1') return true;
  if (s.startsWith('::ffff:')) return isPrivateAddress(s.slice(7));
  return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(s);
}

function orgOf(dn: string | undefined): string {
  if (!dn) return '';
  const m = /(?:^|\n)O=([^\n]+)/.exec(dn) ?? /(?:^|\n)CN=([^\n]+)/.exec(dn);
  return m ? m[1].trim() : dn.split('\n')[0];
}

export interface Facts {
  host: string; address: string; tlsVersion: string; cipher: string;
  keyExchange: { name: string; type: string; size?: number } | null;
  cert: { key: { type: string; bits?: number; curve?: string }; issuer: string; validTo: string; daysLeft: number; subjectAltNames: number; trusted: boolean; trustError?: string };
  probeOfferedPq: boolean; server: string | null; checkedAt: string; ms: number;
}

export async function probe(input: string): Promise<Facts> {
  const parsed = hostError(input);
  if ('error' in parsed) throw new UserError(parsed.error);
  const host = parsed.host;
  let addrs: { address: string; family: number }[];
  try { addrs = await dns.lookup(host, { all: true }); } catch { throw new UserError(`Couldn't find ${host}. Check the spelling.`); }
  if (!addrs.length) throw new UserError(`Couldn't find ${host}.`);
  if (addrs.some((a) => isPrivateAddress(a.address))) throw new UserError('Only public websites can be checked.');
  const address = (addrs.find((a) => a.family === 4) ?? addrs[0]).address;

  const t0 = Date.now();
  return await new Promise<Facts>((resolve, reject) => {
    // Connect to the address we vetted (not a fresh DNS lookup) and send SNI for the host.
    const socket = tls.connect({ host: address, port: 443, servername: host, ecdhCurve: runtimeOffersPq ? GROUPS_PQ : GROUPS_CLASSICAL, ALPNProtocols: ['http/1.1'], rejectUnauthorized: false, timeout: TIMEOUT_MS });
    const done = setTimeout(() => { socket.destroy(); reject(new UserError(`${host} didn't answer on port 443 in time.`)); }, TIMEOUT_MS);
    let facts: Omit<Facts, 'server'> | null = null, raw = '';
    socket.once('secureConnect', () => {
      const x = socket.getPeerX509Certificate();
      const det = (x?.publicKey.asymmetricKeyDetails ?? {}) as { modulusLength?: number; namedCurve?: string };
      const validTo = x?.validTo ?? '';
      const eph = socket.getEphemeralKeyInfo() as { type?: string; name?: string; size?: number } | null;
      facts = {
        host, address, tlsVersion: socket.getProtocol() ?? '', cipher: socket.getCipher()?.standardName ?? '',
        keyExchange: eph && (eph.name || eph.type) ? { name: eph.name ?? '', type: eph.type ?? '', ...(eph.size ? { size: eph.size } : {}) } : null,
        cert: {
          key: { type: x?.publicKey.asymmetricKeyType ?? 'unknown', ...(det.modulusLength ? { bits: det.modulusLength } : {}), ...(det.namedCurve ? { curve: det.namedCurve } : {}) },
          issuer: orgOf(x?.issuer), validTo: validTo ? new Date(validTo).toISOString() : '',
          daysLeft: validTo ? Math.floor((new Date(validTo).getTime() - Date.now()) / 86400000) : 0,
          subjectAltNames: (x?.subjectAltName ?? '').split(',').filter(Boolean).length,
          trusted: socket.authorized, ...(socket.authorized ? {} : { trustError: String(socket.authorizationError ?? 'not trusted') }),
        },
        probeOfferedPq: runtimeOffersPq, checkedAt: new Date().toISOString(), ms: Date.now() - t0,
      };
      // One HEAD request on the same connection, only to read the Server header (to tailor the fix).
      socket.write(`HEAD / HTTP/1.1\r\nHost: ${host}\r\nUser-Agent: QDayCheck/1.0\r\nConnection: close\r\n\r\n`);
    });
    const finish = () => {
      clearTimeout(done);
      if (!facts) return reject(new UserError(`Couldn't open a secure connection to ${host}.`));
      const server = /\r\nserver:\s*([^\r\n]+)/i.exec('\r\n' + raw.split('\r\n\r\n')[0])?.[1]?.slice(0, 80) ?? null;
      resolve({ ...facts, server });
    };
    socket.on('data', (d: Buffer) => { raw += d.toString('latin1'); if (raw.includes('\r\n\r\n') || raw.length > 16384) { socket.destroy(); finish(); } });
    socket.on('end', finish);
    socket.on('close', () => { if (facts) finish(); });
    socket.on('error', (e: NodeJS.ErrnoException) => {
      clearTimeout(done);
      if (facts) return finish();
      reject(new UserError(/ECONNREFUSED|EHOSTUNREACH|ETIMEDOUT/.test(e.code ?? '') ? `${host} doesn't accept HTTPS connections.` : `Secure connection to ${host} failed (${e.code ?? e.message}).`));
    });
  });
}

export class UserError extends Error {}

// Best-effort rate limit per client per warm instance.
const hits = new Map<string, number[]>();
function limited(ip: string): boolean {
  const now = Date.now(), list = (hits.get(ip) ?? []).filter((t) => now - t < 60000);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > 20;
}

const json = (body: unknown, status = 200, cache = 'no-store') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache } });

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  if (limited(ip)) return json({ error: 'Too many checks in a minute. Wait a moment and try again.' }, 429);
  try {
    const facts = await probe(url.searchParams.get('host') ?? '');
    return json({ facts }, 200, 'public, s-maxage=300');
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.message }, 400);
    return json({ error: 'The check failed unexpectedly.' }, 500);
  }
}
