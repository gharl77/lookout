// Sources : redirections de l'archive GTFS, adresses introuvables, heures des chantiers du Québec, requêtes de liens qui traînent.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { download } from '../lib/transit.js';
import { travelTime } from '../lib/commute.js';
import { roadNotices } from '../lib/roads.js';
import { siteIcon } from '../lib/links.js';

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-audit-sources-'));
test.after(() => fs.rmSync(DIR, { recursive: true, force: true }));

async function serve(t, answer) {
  const asked = [], sockets = new Set();
  const server = http.createServer((q, r) => { asked.push(q.url); answer(q, r); });
  server.on('connection', (socket) => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { base: `http://127.0.0.1:${server.address().port}`, asked, sockets };
}
/** Remplace le réseau par une fonction de l'adresse. Renvoie les adresses demandées. */
function web(t, answer) {
  const real = globalThis.fetch, asked = [];
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (input) => { const url = String(input); asked.push(url); return answer(new URL(url)); };
  return asked;
}
const json = (value) => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });

test('archive GTFS : une redirection vers un service de métadonnées n’est jamais demandée ; les autres sont suivies', async (t) => {
  const { base, asked } = await serve(t, (q, r) => {
    if (q.url === '/meta.zip') { r.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' }); return r.end(); }
    if (q.url === '/loin.zip') { r.writeHead(301, { Location: '/ici.zip' }); return r.end(); }
    if (q.url === '/boucle.zip') { r.writeHead(302, { Location: '/boucle.zip' }); return r.end(); }
    if (q.url === '/ici.zip') {
      if (q.headers['if-none-match'] === '"v1"') { r.writeHead(304); return r.end(); }
      r.writeHead(200, { 'Content-Type': 'application/zip', ETag: '"v1"' }); return r.end('PK');
    }
    r.writeHead(404); r.end();
  });
  const real = globalThis.fetch, wanted = [];
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = (input, init) => { wanted.push(String(input)); return real(input, init); };
  await assert.rejects(download(`${base}/meta.zip`, path.join(DIR, 'a.zip')), /Adresse invalide/);
  assert.ok(!wanted.some((url) => url.includes('169.254')), 'le service de métadonnées n’est pas demandé');
  const got = await download(`${base}/loin.zip`, path.join(DIR, 'b.zip'));
  assert.equal(got.changed, true);
  assert.equal(fs.readFileSync(path.join(DIR, 'b.zip'), 'utf8'), 'PK');
  assert.deepEqual(await download(`${base}/loin.zip`, path.join(DIR, 'b.zip'), { etag: '"v1"' }), { changed: false });
  await assert.rejects(download(`${base}/boucle.zip`, path.join(DIR, 'c.zip')), /connexion impossible/);
  assert.ok(asked.filter((x) => x === '/boucle.zip').length <= 11);
});

test('adresse introuvable : pas redemandée à OpenStreetMap à chaque fois ; une panne, si', async (t) => {
  let down = true;
  const asked = web(t, (url) => {
    if (url.hostname !== 'nominatim.openstreetmap.org') return new Response('', { status: 404 });
    if (down && url.searchParams.get('q') === 'Panne passagère 1') return new Response('', { status: 503 });
    return json([]);
  });
  const searches = (q) => asked.filter((x) => new URL(x).searchParams.get('q') === q).length;
  await assert.rejects(travelTime('Souper chez Julie 1', 'Bureau 2'), /Adresse introuvable/);
  await assert.rejects(travelTime('Souper chez Julie 1', 'Bureau 2'), /Adresse introuvable/);
  assert.equal(searches('Souper chez Julie 1'), 1);
  await assert.rejects(travelTime('Panne passagère 1', 'Bureau 2'));
  const before = searches('Panne passagère 1');
  down = false;
  await assert.rejects(travelTime('Panne passagère 1', 'Bureau 2'), /Adresse introuvable/);
  assert.ok(searches('Panne passagère 1') > before, 'une panne du service n’est pas retenue comme « introuvable »');
});

test('chantiers du Québec : leurs heures sont celles du Québec, quel que soit le fuseau du serveur', async (t) => {
  const route = [[-71.2, 46.8], [-71.1, 46.8], [-71.0, 46.8]];
  // Débute le 10 décembre à 20 h, heure du Québec : 1 h UTC le 11.
  web(t, (url) => json({ features: /chantiers/.test(url.href) ? [{ geometry: { type: 'Point', coordinates: [-71.05, 46.8] }, properties: { entrave: 'Fermeture complète', entraveType: 'Majeure', localisation: 'Sortie 305', debut: '2026/12/10 20:00', fin: '2026/12/12 06:00' } }] : [] }));
  assert.deepEqual(await roadNotices(route, Date.UTC(2026, 11, 11, 0, 30)), [], 'pas encore commencé (19 h 30 au Québec)');
  assert.match((await roadNotices(route, Date.UTC(2026, 11, 11, 1, 30)))[0]?.text ?? '', /Sortie 305/);
  assert.match((await roadNotices(route, Date.UTC(2026, 11, 12, 10, 30)))[0]?.text ?? '', /Sortie 305/, '5 h 30 au Québec : pas encore fini');
});

test('icône d’un site qui répond goutte à goutte : la connexion est coupée quand le délai est passé', { timeout: 30000 }, async (t) => {
  const { base, sockets } = await serve(t, (q, r) => {
    r.writeHead(200, { 'Content-Type': 'text/html' });
    const drip = setInterval(() => r.write(' '), 500);
    r.on('close', () => clearInterval(drip));
  });
  await assert.rejects(siteIcon(`${base}/flux`));
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(sockets.size, 0, 'aucune connexion ne reste ouverte');
});
