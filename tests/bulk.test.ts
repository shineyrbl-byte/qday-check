import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseList, toCsv } from '../src/ui/bulk.ts';

test('parseList dedupes, normalises and reports bad lines', () => {
  const r = parseList('https://A.org/x\na.org, b.org; localhost\nnot a site');
  assert.deepEqual(r.hosts, ['a.org', 'b.org']);
  assert.ok(r.bad.includes('localhost'));
});

test('toCsv quotes commas and quotes', () => {
  const csv = toCsv([{ host: 'a.org', grade: 'B', risk: 'at-risk', tls: 'TLSv1.3', kex: 'X25519', cert: 'ec', fix: 'Ask your host, "please"' }]);
  assert.match(csv, /^host,grade,risk,tls,kex,cert,fix,error\n/);
  assert.match(csv, /"Ask your host, ""please"""/);
});
