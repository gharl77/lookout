// Adresses refusées, liens venus d'ailleurs, redirections et textes de calendrier : ce qui protège le serveur et la maison.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { checkURL, isMetadataAddress, webLink, fetchJSON, sameService } from '../lib/util.js';
import { homeJSON, homeImage } from '../lib/home.js';
import { eventText } from '../lib/dav.js';
import { fetchMetrics } from '../lib/metrics.js';
import { fetchSignature, metricSource, metricItem, newSection } from '../public/shared.js';

/** Petit serveur : `answer(req, res, port)` répond. Renvoie { base, port, asked }. */
async function serve(t, answer) {
  const asked = [];
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    asked.push({ path: new URL(req.url, 'http://x').pathname, headers: req.headers, body });
    answer(req, res, server.address().port, body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const { port } = server.address();
  return { base: `http://127.0.0.1:${port}`, port, asked };
}

test('les services de métadonnées des nuages ne sont jamais demandés, sous aucune forme', () => {
  for (const address of ['http://169.254.169.254/latest/meta-data/', 'http://169.254.170.2/v2/credentials', 'http://100.100.100.200/latest', 'http://[fd00:ec2::254]/latest',
    'http://0xA9FEA9FE/', 'http://2852039166/', 'http://[::ffff:169.254.169.254]/', 'http://[::ffff:a9fe:a9fe]/', '169.254.169.254/computeMetadata/v1/']) {
    assert.throws(() => checkURL(address), /Adresse invalide/, address);
  }
  assert.equal(isMetadataAddress('169.254.169.254'), true);
  assert.equal(isMetadataAddress('FD00:EC2:0::254'), true);
  // Le reste de la maison, et du web, passe.
  for (const address of ['http://192.168.1.10:8989', 'http://169.254.10.20/', 'https://exemple.com/', 'http://[fd00::1]/', 'http://nas.local:8096']) assert.doesNotThrow(() => checkURL(address), address);
  assert.equal(isMetadataAddress('8.8.8.8'), false);
  assert.equal(isMetadataAddress('pas une adresse'), false);
});

test('un lien venu d’ailleurs n’est gardé que s’il est une adresse web', () => {
  assert.equal(webLink('https://www.espn.com/nhl/game?id=1'), 'https://www.espn.com/nhl/game?id=1');
  assert.equal(webLink(' http://exemple.com/a '), 'http://exemple.com/a');
  for (const bad of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,<b>x</b>', '/relatif', '', null, undefined, 42, 'https://a b']) assert.equal(webLink(bad), null, String(bad));
});

test('une clé de la maison ne suit pas une redirection vers un autre service de la même machine', async (t) => {
  const other = await serve(t, (req, res) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"autre":true}'); });
  const { base, asked } = await serve(t, (req, res) => {
    if (req.url === '/port') { res.writeHead(302, { Location: `${other.base}/ok` }); return res.end(); }
    if (req.url === '/meme') { res.writeHead(302, { Location: '/ok' }); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true}');
  });
  await assert.rejects(homeJSON(`${base}/port`, { headers: { 'X-Api-Key': 'cle' } }), /renvoie à une autre adresse/);
  assert.equal(other.asked.length, 0);
  assert.deepEqual(await homeJSON(`${base}/meme`, { headers: { 'X-Api-Key': 'cle' } }), { ok: true });
  assert.equal(asked.at(-1).headers['x-api-key'], 'cle');
});

test('une image de la maison garde son type exact, sans rien de plus', async (t) => {
  const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
  const { base } = await serve(t, (req, res) => {
    const type = { '/param': 'image/PNG; charset=binary', '/colle': 'image/png<script>', '/svg': 'image/svg+xml' }[req.url] ?? 'image/png';
    res.writeHead(200, { 'Content-Type': type }); res.end(PNG);
  });
  assert.equal((await homeImage(`${base}/param`)).type, 'image/png');
  await assert.rejects(homeImage(`${base}/colle`), /pas une image/);
  await assert.rejects(homeImage(`${base}/svg`), /pas une image/);
});

test('un texte de rendez-vous ne peut pas ajouter de ligne au calendrier', () => {
  const text = eventText({ uid: 'u1', title: 'Souper\rX-INJECTE:1\u2028BEGIN:VALARM\nfin', location: 'Ici,\r\nlà; partout\u0000', description: 'a\\b', start: Date.UTC(2026, 11, 8, 18), end: Date.UTC(2026, 11, 8, 19), allDay: false }, Date.UTC(2026, 11, 1));
  const lines = text.split('\r\n').filter(Boolean).map((line) => line.replace(/^ /, ''));
  assert.ok(!lines.some((line) => /^(X-INJECTE|BEGIN:VALARM)/.test(line)), text);
  assert.ok(!/[\r\u2028\u0000]/.test(text.replaceAll('\r\n', '')), 'ni retour seul ni caractère de contrôle');
  assert.match(text, /SUMMARY:Souper\\nX-INJECTE:1\\nBEGIN:VALARM\\nfin/);
  assert.match(text.replace(/\r\n /g, ''), /LOCATION:Ici\\,\\nlà\\; partout\r\n/);
});

test('Pi-hole : une seule session, gardée tant qu’elle sert, même quand on actualise', async (t) => {
  let made = 0;
  const { base, asked } = await serve(t, (req, res, port, body) => {
    const json = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)); };
    if (req.url === '/api/auth') { made++; return json(200, { session: { valid: JSON.parse(body).password === 'secret', sid: `S${made}`, validity: 1800 } }); }
    if (req.url === '/api/stats/summary') return req.headers['x-ftl-sid'] === `S${made}` ? json(200, { queries: { total: 10, percent_blocked: 12.5 }, clients: { active: 3 } }) : json(401, {});
    json(404, {});
  });
  const options = { sources: [{ ...metricSource('pihole'), id: 'pi', url: base, key: 'secret' }], items: [metricItem('pi', { id: 'p', query: 'percent' })] };
  for (const fresh of [false, true, true, false]) assert.equal((await fetchMetrics(options, { fresh })).metrics[0].value, 12.5);
  assert.equal(asked.filter((x) => x.path === '/api/auth').length, 1, 'une seule connexion');
  // Pi-hole a oublié la session (redémarrage) : une nouvelle, une seule fois.
  made++;
  assert.equal((await fetchMetrics(options, { fresh: true })).metrics[0].value, 12.5);
  assert.equal(asked.filter((x) => x.path === '/api/auth').length, 2);
});

test('changer le tri de l’essence redemande les prix', () => {
  const s = newSection('gas');
  Object.assign(s.gas, { latitude: 45.5, longitude: -73.6 });
  const before = JSON.stringify(fetchSignature(s, 'metric'));
  s.gas.sort = 'distance';
  assert.notEqual(JSON.stringify(fetchSignature(s, 'metric')), before);
});

test('un en-tête secret ne suit pas une redirection vers un autre serveur ; un fil public, si', async (t) => {
  const other = await serve(t, (req, res) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ailleurs":true}'); });
  const { base, asked } = await serve(t, (req, res) => {
    if (req.url === '/loin') { res.writeHead(302, { Location: `${other.base}/vole` }); return res.end(); }
    if (req.url === '/pres') { res.writeHead(301, { Location: '/ok' }); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true}');
  });
  await assert.rejects(fetchJSON(`${base}/loin`, { 'X-Api-Key': 'secret' }, 5000, false), /renvoie à une autre adresse/);
  await assert.rejects(fetchJSON(`${base}/loin`, { Authorization: 'Bearer jeton' }, 5000, false), /renvoie à une autre adresse/);
  assert.equal(other.asked.length, 0, 'l’autre serveur n’a rien reçu');
  assert.deepEqual(await fetchJSON(`${base}/pres`, { 'X-Api-Key': 'secret' }, 5000, false), { ok: true });
  assert.equal(asked.at(-1).headers['x-api-key'], 'secret');
  // Sans secret, une redirection mène où elle veut (un fil déménagé).
  assert.deepEqual(await fetchJSON(`${base}/loin`, { Accept: 'application/json' }, 5000, false), { ailleurs: true });
  assert.equal(other.asked.at(-1).headers['x-api-key'], undefined);
});

test('même service : même adresse et même port, ou de http à https', () => {
  const u = (x) => new URL(x);
  assert.equal(sameService(u('http://nas:8989/a'), u('http://nas:8989/b')), true);
  assert.equal(sameService(u('http://nas/a'), u('https://nas/b')), true);
  assert.equal(sameService(u('http://nas:8989/a'), u('https://nas:8989/b')), true);
  assert.equal(sameService(u('https://nas/a'), u('http://nas/b')), false, 'jamais en clair après https');
  assert.equal(sameService(u('http://nas:8989/a'), u('http://nas:9999/b')), false, 'un autre port est un autre service');
  assert.equal(sameService(u('http://nas/a'), u('http://autre/b')), false);
});
