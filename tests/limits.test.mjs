// Sites qui limitent les demandes, identifiants dans une adresse, files d'attente.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { fetchText, fetchJSON, restWanted, splitCredentials, forgetLimits, pace } from '../lib/util.js';

pace.ms = 0;
let answer = () => ({ status: 200, body: 'ok' });
const asked = [];
const server = http.createServer(async (req, res) => {
  asked.push({ url: req.url, authorization: req.headers.authorization });
  const { status = 200, headers = {}, body = 'ok', wait = 0 } = answer(req);
  if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
  res.writeHead(status, headers); res.end(body);
});
await new Promise((resolve) => server.listen(0, resolve));   // 127.0.0.1 et localhost : deux sites
test.after(() => { server.closeAllConnections(); server.close(); });
const { port } = server.address(), base = `http://127.0.0.1:${port}`;

test('temps de repos demandé : en secondes, en date, ou par les en-têtes de Reddit', () => {
  const wait = (status, headers) => Math.round(restWanted(status, new Headers(headers), Date.parse('2026-12-01T12:00:00Z')) / 1000);
  assert.equal(wait(200, {}), 0);
  assert.equal(wait(503, { 'retry-after': '30' }), 0);
  assert.equal(wait(429, { 'retry-after': '30' }), 30);
  assert.equal(wait(429, { 'retry-after': 'Tue, 01 Dec 2026 12:02:00 GMT' }), 120);
  assert.equal(wait(429, {}), 60);
  assert.equal(wait(429, { 'retry-after': '86400' }), 900);
  assert.equal(wait(200, { 'x-ratelimit-remaining': '0.0', 'x-ratelimit-reset': '45' }), 45);
  assert.equal(wait(200, { 'x-ratelimit-remaining': '3', 'x-ratelimit-reset': '45' }), 0);
});

test('un site qui limite les demandes est laissé en paix, sans nouvel essai, puis reprend', async () => {
  asked.length = 0;
  answer = (req) => (req.headers.host.startsWith('127.') ? { status: 429, headers: { 'retry-after': '120' } } : {});
  await assert.rejects(fetchText(`${base}/a`), (e) => e.limited && e.status === 429 && /nouvel essai dans 2 min/.test(e.message));
  await assert.rejects(fetchText(`${base}/b`), /limite les demandes/);
  assert.deepEqual(asked.map((x) => x.url), ['/a'], 'une seule demande est partie');
  assert.equal(await fetchText(`http://localhost:${port}/c`), 'ok', 'un autre site n’est pas concerné');
  forgetLimits();
  answer = () => ({});
  assert.equal(await fetchText(`${base}/d`), 'ok');
});

test('un site qui a limité ses demandes n’en reçoit plus qu’une à la fois', async () => {
  let now = 0, most = 0;
  answer = () => { now++; most = Math.max(most, now); setTimeout(() => { now--; }, 40); return { wait: 40 }; };
  await Promise.all(['1', '2', '3'].map((x) => fetchText(`${base}/${x}`)));
  assert.equal(most, 1);
  answer = () => ({});
});

test('nom et mot de passe dans une adresse : envoyés en en-tête, jamais dans l’adresse', async () => {
  const { url, authorization } = splitCredentials(new URL('https://al%40ex:p%3Ass@exemple.test/fil'));
  assert.deepEqual([url.href, Buffer.from(authorization.slice(6), 'base64').toString()], ['https://exemple.test/fil', 'al@ex:p:ss']);
  assert.equal(splitCredentials(new URL('https://exemple.test/')).authorization, null);
  asked.length = 0;
  answer = () => ({ body: '{"ok":true}' });
  assert.deepEqual(await fetchJSON(`http://alex:secret@127.0.0.1:${port}/prive`), { ok: true });
  assert.deepEqual(asked, [{ url: '/prive', authorization: `Basic ${Buffer.from('alex:secret').toString('base64')}` }]);
});

test('la maison n’attend pas derrière les fils', async () => {
  answer = (req) => ({ body: '{}', wait: req.url.startsWith('/lent') ? 600 : 0 });
  const slow = Array.from({ length: 24 }, (_, i) => fetchText(`http://localhost:${port}/lent${i}`).catch(() => {})), t0 = Date.now();
  await new Promise((resolve) => setTimeout(resolve, 50));
  await fetchJSON(`${base}/maison`, {}, 5000, false, true);
  assert.ok(Date.now() - t0 < 500, `${Date.now() - t0} ms`);
  await Promise.all(slow);
});
