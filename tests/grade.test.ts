import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grade, parseHost, provider, isPqGroup, type ProbeFacts } from '../src/check/grade.ts';

const base = (o: Partial<ProbeFacts> = {}): ProbeFacts => ({
  host: 'example.com', tlsVersion: 'TLSv1.3', cipher: 'TLS_AES_256_GCM_SHA384',
  keyExchange: { type: 'TLSGroup', name: 'X25519MLKEM768' },
  cert: { key: { type: 'ec', curve: 'prime256v1' }, issuer: 'Test CA', validTo: '2027-02-01', daysLeft: 60, subjectAltNames: 2 },
  probeOfferedPq: true, server: 'cloudflare', checkedAt: '2026-11-30T00:00:00Z', ...o,
});

test('hybrid ML-KEM on TLS 1.3 gets an A and is protected against harvest-now', () => {
  const g = grade(base());
  assert.equal(g.grade, 'A'); assert.equal(g.harvestNowRisk, 'protected'); assert.equal(g.topFix, null);
});

test('classical X25519 on TLS 1.3 gets a B with a provider-specific fix', () => {
  const g = grade(base({ keyExchange: { type: 'ECDH', name: 'X25519', size: 253 }, server: 'nginx/1.27' }));
  assert.equal(g.grade, 'B'); assert.equal(g.harvestNowRisk, 'at-risk');
  assert.match(g.topFix!.title, /nginx/); assert.match(g.topFix!.snippet!, /X25519MLKEM768/);
});

test('if our runtime could not offer ML-KEM, classical is "unknown", not a fail', () => {
  const g = grade(base({ keyExchange: { type: 'ECDH', name: 'X25519' }, probeOfferedPq: false }));
  assert.equal(g.grade, '?'); assert.equal(g.harvestNowRisk, 'unknown');
});

test('TLS 1.2 only gets a D; expired certificate gets an F', () => {
  assert.equal(grade(base({ tlsVersion: 'TLSv1.2', keyExchange: { type: 'ECDH', name: 'prime256v1' } })).grade, 'D');
  assert.equal(grade(base({ cert: { ...base().cert, daysLeft: -3 } })).grade, 'F');
});

test('untrusted certificate gets an F', () => {
  assert.equal(grade(base({ cert: { ...base().cert, trusted: false, trustError: 'SELF_SIGNED_CERT_IN_CHAIN' } })).grade, 'F');
});

test('post-quantum certificate plus ML-KEM gets A+', () => {
  assert.equal(grade(base({ cert: { ...base().cert, key: { type: 'ml-dsa-65' } } })).grade, 'A+');
});

test('RSA-1024 certificate is flagged as bad today', () => {
  const g = grade(base({ cert: { ...base().cert, key: { type: 'rsa', bits: 1024 } } }));
  assert.equal(g.findings.find((f) => f.id === 'cert')!.level, 'bad');
});

test('provider detection and PQ group names', () => {
  assert.equal(provider(base({ server: 'Vercel' })), 'vercel');
  assert.equal(provider(base({ server: 'AmazonS3' })), 'aws');
  assert.ok(isPqGroup('X25519MLKEM768')); assert.ok(isPqGroup('SecP256r1MLKEM768')); assert.ok(!isPqGroup('X25519'));
});

test('parseHost normalises URLs and refuses IPs, localhost and junk', () => {
  assert.deepEqual(parseHost(' https://Example.COM/path?q=1 '), { host: 'example.com' });
  assert.deepEqual(parseHost('school.k12.ca.us.'), { host: 'school.k12.ca.us' });
  for (const bad of ['', '127.0.0.1', 'localhost', 'printer.local', 'not a site', '[::1]', 'a..b']) assert.ok('error' in parseHost(bad), bad);
});

import { moscaVerdict } from '../src/ui/timeline.ts';
test("Mosca's inequality: x + y > z means at risk, with the exposed window", () => {
  const v = moscaVerdict({ x: 10, y: 3, z: 12 }, 2026);
  assert.equal(v.atRisk, true); assert.equal(v.exposedFrom, 2028); assert.equal(v.exposedTo, 2029);
  assert.equal(moscaVerdict({ x: 1, y: 1, z: 10 }, 2026).atRisk, false);
});
