// Services de la maison : médias, souvenirs, mesures — lus par le serveur, avec leurs clés.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { homeJSON, homeImage, askHome, baseOf } from '../lib/home.js';
import { fetchMedia, mediaImage, span } from '../lib/media.js';
import { fetchPhotos, photoImage } from '../lib/photos.js';
import { fetchMetrics, valueAt, metricChoices } from '../lib/metrics.js';
import { measureEvents } from '../lib/notify.js';
import { mediaService, metricSource, metricItem, metricState, metricText, newSection, normalize } from '../public/shared.js';
import { redact, restoreSecrets, addressedSecrets } from '../lib/secrets.js';

const KEY = 'cle', NOW = new Date(2026, 11, 1, 12).getTime(), iso = (d) => new Date(NOW + d * 864e5).toISOString(), PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
/** Faux service : `routes` donne, par chemin, une réponse, un état HTTP ou une fonction. Renvoie { base, asked }. */
async function serve(t, routes) {
  const asked = [], server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let body = '';
    for await (const chunk of req) body += chunk;
    asked.push({ path: url.pathname, query: url.searchParams, headers: req.headers, method: req.method, body });
    const made = routes[url.pathname], out = typeof made === 'function' ? made(url.searchParams, req, body && JSON.parse(body)) : made;
    if (out === undefined) { res.writeHead(404); return res.end('{}'); }
    if (typeof out === 'number') { res.writeHead(out); return res.end('{}'); }
    if (out.redirect) { res.writeHead(302, { Location: out.redirect }); return res.end(); }
    if (Buffer.isBuffer(out)) { res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(out); }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(typeof out === 'string' ? out : JSON.stringify(out));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { base: `http://127.0.0.1:${server.address().port}`, port: server.address().port, asked };
}
const needs = (name, make) => (q, req, body) => (req.headers[name] === KEY ? make(q, req, body) : 401);

test('une demande à la maison : refus, redirection vers une autre machine, réponse trop grosse, clé mal recopiée', async (t) => {
  const { base, port, asked } = await serve(t, { '/ok': { a: 1 }, '/non': 401, '/panne': 500, '/texte': 'pas du JSON', '/ici': { redirect: '/ok' }, '/ailleurs': { redirect: `http://localhost.exemple.test:${1}/ok` }, '/gros': 'x'.repeat(5000), '/image': PNG, '/page': { a: 1 } });
  assert.deepEqual(await homeJSON(`${base}/ok`), { a: 1 });
  assert.deepEqual(await homeJSON(`${base}/ici`), { a: 1 });
  await assert.rejects(homeJSON(`${base}/ailleurs`, { headers: { 'X-Api-Key': KEY } }), /renvoie à une autre adresse/);
  await assert.rejects(homeJSON(`${base}/panne`), /Erreur HTTP 500/);
  await assert.rejects(homeJSON(`${base}/texte`), /JSON/);
  await assert.rejects(askHome(`${base}/gros`, { max: 1000 }), /volumineuse/);
  await assert.rejects(homeJSON(`${base}/ok`, { headers: { 'X-Api-Key': 'clé\n' } }), /caractère/);
  await assert.rejects(homeJSON('http://127.0.0.1:1/ok'), /connexion impossible/);
  await assert.rejects(homeJSON('ftp://127.0.0.1/ok'), /Adresse invalide/);
  // Une clé refusée n'est pas présentée de nouveau, sauf si la personne le demande.
  const who = [base, 'mauvaise'];
  asked.length = 0;
  for (let i = 0; i < 3; i++) await assert.rejects(homeJSON(`${base}/non`, { who }), /Clé refusée/);
  assert.equal(asked.length, 1);
  await assert.rejects(homeJSON(`${base}/non`, { who, fresh: true }), /Clé refusée/);
  assert.equal(asked.length, 2);
  assert.deepEqual((await homeImage(`${base}/image`)).bytes, PNG);
  await assert.rejects(homeImage(`${base}/page`), /pas une image/);
  // Identifiants dans l'adresse : ils partent dans un en-tête.
  await homeJSON(`http://nom:secret@127.0.0.1:${port}/ok`);
  assert.equal(asked.at(-1).headers.authorization, `Basic ${Buffer.from('nom:secret').toString('base64')}`);
  assert.equal(baseOf(' nas.local:8989/ '), 'http://nas.local:8989');
});

test('médias : ce qui arrive, ce qui est ajouté, ce qui est demandé', async (t) => {
  const series = { title: 'Severance', titleSlug: 'severance', network: 'Apple TV' }, episode = (id, n, day) => ({ id, seriesId: 1, seasonNumber: 3, episodeNumber: n, title: `É${n}`, airDateUtc: iso(day), hasFile: n === 1, series });
  const { base, asked } = await serve(t, {
    '/sonarr/api/v3/calendar': needs('x-api-key', () => [episode(1, 1, 0.1), episode(2, 2, 2), episode(3, 3, 2), { id: 9, seriesId: 2, title: 'sans date' }]),
    '/radarr/api/v3/calendar': needs('x-api-key', () => [{ id: 5, title: 'Film', titleSlug: '42', inCinemas: iso(-60), digitalRelease: '2026-12-02T00:00:00Z', hasFile: false }, { id: 6, title: 'Trop loin', digitalRelease: iso(90) }]),
    '/emby/Items': needs('x-emby-token', () => ({ Items: [{ Id: 'a', Name: 'Film', Type: 'Movie', ProductionYear: 2025, DateCreated: iso(-1), ServerId: 's' }, ...[3, 2, 1].map((n) => ({ Id: `e${n}`, Name: `É${n}`, Type: 'Episode', SeriesName: 'The Pitt', SeriesId: 'p', ParentIndexNumber: 2, IndexNumber: n, DateCreated: iso(-0.5), ServerId: 's' }))] })),
    '/jellyfin/Items': (q, req) => (req.headers.authorization === 'MediaBrowser Token="cle"' ? { Items: [] } : 401),
    '/seerr/api/v1/request': needs('x-api-key', () => ({ results: [{ id: 1, status: 2, type: 'movie', media: { tmdbId: 7, status: 5 }, createdAt: iso(-3), requestedBy: { displayName: 'Camille' } }, { id: 2, status: 1, type: 'tv', media: { tmdbId: 8, status: 2 }, seasons: [{ seasonNumber: 1 }], createdAt: iso(-4) }, { id: 3, status: 1, type: 'movie', media: { tmdbId: 404 } }] })),
    '/seerr/api/v1/movie/7': { title: 'Dune', releaseDate: '2026-12-18', posterPath: '/a1.jpg' }, '/seerr/api/v1/tv/8': { name: 'Slow Horses', posterPath: '../x' },
    '/sonarr/api/v3/mediacover/1/poster-250.jpg': needs('x-api-key', () => PNG), '/emby/Items/p/Images/Primary': needs('x-emby-token', () => PNG) });
  const service = (type, more = {}) => ({ ...mediaService(type), id: type, url: `${base}/${type}`, key: KEY, ...more }), options = { ...newSection('media').media, services: ['sonarr', 'radarr', 'emby', 'jellyfin', 'seerr'].map((x) => service(x)) };
  options.services[0].web = 'https://sonarr.exemple.test/';
  const { media, sourceErrors } = await fetchMedia(options, { now: NOW });
  assert.deepEqual(sourceErrors, {});
  assert.deepEqual(media.upcoming.map((x) => [x.title, x.episodes ?? x.how, x.have]), [['Severance', { list: [1] }, true], ['Film', 'digital', false], ['Severance', { from: 2, to: 3 }, false]]);
  assert.equal(media.upcoming[0].link, 'https://sonarr.exemple.test/series/severance');   // l'adresse à ouvrir n'est pas celle du serveur
  assert.deepEqual(media.added.map((x) => [x.title, x.season, x.episodes]), [['The Pitt', 2, { from: 1, to: 3 }], ['Film', null, null]]);
  assert.match(media.added[0].link, /\/emby\/web\/index\.html#!\/item\?id=p&serverId=s$/);
  assert.deepEqual(media.requests.map((x) => [x.title, x.status, x.poster]), [['Slow Horses', 'pending', null], ['Dune', 'available', 'https://image.tmdb.org/t/p/w185/a1.jpg']]);   // à approuver d'abord
  assert.equal(JSON.stringify(media).includes(KEY), false, 'aucune clé dans ce que reçoit la page');
  // Une image : un numéro, jamais un chemin.
  assert.deepEqual((await mediaImage(options, 'sonarr', '1')).bytes, PNG);
  assert.deepEqual((await mediaImage(options, 'emby', 'p')).bytes, PNG);
  for (const [id, ref] of [['sonarr', '../config/host'], ['sonarr', '1/../../x'], ['emby', 'a/../../System/Info'], ['seerr', '1'], ['inconnu', '1'], ['sonarr', '']]) await assert.rejects(mediaImage(options, id, ref), /Introuvable/);
  // Un service muet n'empêche pas les autres ; tous muets, la carte le dit.
  const half = await fetchMedia({ ...options, services: [service('emby'), service('sonarr', { key: 'fausse' })] }, { now: NOW });
  assert.deepEqual([half.media.added.length, half.sourceErrors], [2, { sonarr: 'Clé refusée' }]);
  await assert.rejects(fetchMedia({ ...options, services: [service('sonarr', { key: 'autre' })] }, { now: NOW }), /Clé refusée/);
  await assert.rejects(fetchMedia({ ...options, services: [] }), /Ajoutez un service/);
  asked.length = 0;
  await fetchMedia({ ...options, showUpcoming: false, showRequests: false, showQueue: false }, { now: NOW });
  assert.deepEqual([...new Set(asked.map((x) => x.path))].sort(), ['/emby/Items', '/jellyfin/Items']);   // ce qu'on ne montre pas n'est pas demandé
  assert.deepEqual([span([3, 1, 2]), span([1, 4]), span([5])], [{ from: 1, to: 3 }, { list: [1, 4] }, { list: [5] }]);
});

test('souvenirs : les photos du jour, sans vidéo, corbeille ni dossier verrouillé ; une version sans souvenirs aussi', async (t) => {
  const assets = (n) => [{ id: uuid(n), type: 'IMAGE', localDateTime: '2021-12-01T10:00:00.000Z', exifInfo: { city: 'Lévis', country: 'Canada' } }, { id: uuid(n + 1), type: 'VIDEO' }, { id: uuid(n + 2), type: 'IMAGE', isTrashed: true }, { id: uuid(n + 3), type: 'IMAGE', visibility: 'locked' }, { id: '../x', type: 'IMAGE' }];
  const { base, asked } = await serve(t, { '/api/memories': needs('x-api-key', () => [{ type: 'on_this_day', data: { year: 2021 }, assets: assets(10) }, { type: 'on_this_day', data: { year: 2024 }, assets: assets(20) }]), [`/api/assets/${uuid(10)}/thumbnail`]: needs('x-api-key', () => PNG) });
  const options = { ...newSection('photos').photos, url: base, key: KEY }, { photos } = await fetchPhotos(options, { now: NOW });
  assert.deepEqual(photos.map((x) => [x.id, x.year, x.place]), [[uuid(20), 2024, 'Lévis, Canada'], [uuid(10), 2021, 'Lévis, Canada']]);
  assert.equal(asked[0].query.get('for'), '2026-12-01T00:00:00.000Z');
  await fetchPhotos(options, { now: NOW });
  assert.equal(asked.length, 1);   // la même journée n'est pas redemandée
  assert.deepEqual((await photoImage(options, uuid(10))).bytes, PNG);
  assert.equal(asked.at(-1).query.get('size'), 'preview');
  assert.throws(() => photoImage(options, '../../users/me'), /Introuvable/);
  const old = await serve(t, { '/api/search/metadata': needs('x-api-key', (q, req, body) => ({ assets: { items: body.takenAfter.startsWith('2023') ? [{ id: uuid(1), type: 'IMAGE' }] : [] } })) });
  assert.deepEqual((await fetchPhotos({ ...options, url: old.base }, { now: NOW })).photos.map((x) => x.year), [2023]);
  await assert.rejects(fetchPhotos({ ...options, key: 'fausse' }, { now: NOW }), /memory\.read/);
  await assert.rejects(fetchPhotos({ ...options, key: '' }), /Clé d’API manquante/);
});

test('mesures : Prometheus, Pi-hole, Portainer et une API, avec ce qui ne répond pas', async (t) => {
  const vector = (list) => ({ status: 'success', data: { resultType: 'vector', result: list.map(([metric, v]) => ({ metric, value: [1, v] })) } });
  let session = 'S1';
  const { base, asked } = await serve(t, {
    '/api/v1/query': (q) => ({ cpu: vector([[{}, '23.4']]), topk: vector([[{ name: 'plex' }, '41'], [{ name: 'immich' }, '9']]), vide: vector([]), faux: 400 })[q.get('query')] ?? vector([[{}, 'NaN']]),
    '/api/v1/query_range': () => ({ status: 'success', data: { result: [{ values: [[NOW / 1000 - 86400, '1'], [NOW / 1000, '3']] }] } }),
    '/api/auth': (q, req, body) => (body.password === KEY ? { session: { valid: true, sid: session } } : 401), '/api/stats/summary': (q, req) => (req.headers['x-ftl-sid'] === session ? { queries: { total: 100, percent_blocked: 24.6 }, clients: { active: 3 } } : 401),
    '/api/endpoints': needs('x-api-key', () => [{ Id: 2 }]), '/api/endpoints/2/docker/containers/json': needs('x-api-key', () => [{ Names: ['/plex'], State: 'running', Status: 'Up 3 days (healthy)' }, { Names: ['/immich'], State: 'running', Status: 'Up (unhealthy)' }, { Names: ['/vieux'], State: 'exited', Status: 'Exited (0)' }]),
    '/valeur': (q, req) => (req.headers.authorization === 'Bearer cle' ? { data: { temp: 21.6, porte: true, mode: 'auto', liste: [{ v: '1 234,5' }] } } : 401) });
  const source = (id, type, path = '') => ({ ...metricSource(type), id, url: base + path, key: type === 'prometheus' ? '' : KEY }), item = (id, from, query, more = {}) => ({ ...metricItem(from, { query, ...more }), id });
  const options = { sources: [source('pr', 'prometheus'), source('pi', 'pihole'), source('po', 'portainer'), source('js', 'json', '/valeur')], items: [item('cpu', 'pr', 'cpu', { display: 'curve' }), item('top', 'pr', 'topk'), item('vide', 'pr', 'vide'), item('faux', 'pr', 'faux'), item('nan', 'pr', 'nan'),
    item('bloque', 'pi', 'percent'), item('rien', 'pi', 'inconnu'), item('marche', 'po', 'running'), item('mal', 'po', 'unhealthy'), item('plex', 'po', 'container:Plex'), item('vieux', 'po', 'container:vieux'), item('absent', 'po', 'container:absent'), item('temp', 'js', 'data.temp'), item('porte', 'js', 'data.porte'), item('mode', 'js', 'data.mode'), item('v', 'js', 'data.liste[0].v')] };
  const { metrics, sourceErrors } = await fetchMetrics(options, { now: NOW }), by = Object.fromEntries(metrics.map((x) => [x.id, x]));
  assert.deepEqual([by.cpu.value, by.cpu.curve], [23.4, [[0, 1], [1, 3]]]);
  assert.deepEqual(by.top.rows, [{ label: 'plex', value: 41 }, { label: 'immich', value: 9 }]);
  assert.deepEqual([by.bloque.value, by.marche.value, by.mal.value, by.mal.detail], [24.6, 2, 1, 'immich']);
  assert.deepEqual([by.plex.value, by.plex.text, by.vieux.value, by.vieux.text], [1, 'En marche', 0, 'Arrêté']);
  assert.deepEqual([by.temp.value, by.porte.value, by.mode.value, by.mode.text, by.v.value], [21.6, 1, null, 'auto', 1234.5]);
  assert.deepEqual(Object.keys(sourceErrors).sort(), ['absent', 'faux', 'nan', 'rien', 'vide']);
  assert.match(sourceErrors.faux, /refusée par Prometheus/);
  // Session de Pi-hole échue : elle est rouverte, une fois.
  session = 'S2';
  asked.length = 0;
  assert.equal((await fetchMetrics({ ...options, items: [item('bloque', 'pi', 'percent')] }, { now: NOW })).metrics[0].value, 24.6);
  assert.deepEqual(asked.map((x) => x.path), ['/api/stats/summary', '/api/auth', '/api/stats/summary']);
  assert.deepEqual(await metricChoices(options.sources[2]), ['immich', 'plex', 'vieux']);
  assert.equal(valueAt({ a: [{ b: 2 }] }, 'a[0].b'), 2);
  // Pi-hole 5 : son ancienne adresse.
  const old = await serve(t, { '/admin/api.php': { ads_percentage_today: 20, dns_queries_today: 5 } });
  assert.equal((await fetchMetrics({ sources: [{ ...metricSource('pihole'), id: 'v5', url: `${old.base}/admin` }], items: [item('x', 'v5', 'percent')] })).metrics[0].value, 20);
  await assert.rejects(fetchMetrics({ sources: [], items: [] }), /Ajoutez une source/);
  await assert.rejects(fetchMetrics({ sources: options.sources, items: [] }), /Ajoutez une mesure/);
});

test('une mesure et son unité ; ses seuils, dans un sens ou dans l’autre', () => {
  const number = (n, d) => n.toFixed(d).replace('.', ','), say = (value, unit, decimals = 1) => metricText({ unit, decimals }, value, number);
  assert.deepEqual([say(42.46, '%'), say(3.2e9, 'octets'), say(900, 'octets'), say(12345678, 'octets/s'), say(2.5e6, 'bytes'), say(21.6, '°C'), say(5, '', 0), say(NaN, '%')], ['42,5 %', '3,0 Go', '900 o', '11,8 Mo/s', '2,4 Mo', '21,6 °C', '5', '—']);
  assert.deepEqual([say(1051200, 'durée'), say(7500, 'duration'), say(130, 'durée'), say(8, 'durée')], ['12 j 4 h', '2 h 5 min', '2 min', '8 s']);
  const high = { warn: 70, alert: 90, below: false }, low = { warn: 20, alert: 5, below: true };
  assert.deepEqual([50, 70, 95, NaN].map((v) => metricState(high, v)), ['ok', 'warn', 'alert', 'ok']);
  assert.deepEqual([50, 20, 5].map((v) => metricState(low, v)), ['ok', 'warn', 'alert']);
  assert.equal(metricState({ warn: null, alert: null, below: false }, 1e9), 'ok');
});

test('seuil passé : annoncé à la deuxième lecture, et au retour ; rien au démarrage, ni pour une lecture répétée', () => {
  const section = newSection('metrics', { title: 'Serveur' }), memory = {};
  section.metrics.items = [{ ...metricItem('a', { name: 'Disque', unit: '%', decimals: 0, warn: 80, alert: 90, notify: true }), id: 'd' }, { ...metricItem('a', { name: 'Muette', alert: 1 }), id: 'm' }];
  let at = 0;
  const read = (value, options) => measureEvents(section, { metrics: [{ id: 'd', value }, { id: 'm', value: 5 }], updatedAt: ++at }, memory, options).map((e) => e.title);
  assert.deepEqual(read(50), []);
  assert.deepEqual(read(95), []);
  assert.deepEqual(measureEvents(section, { metrics: [{ id: 'd', value: 95 }], updatedAt: at }, memory), []);   // les mêmes données
  assert.deepEqual(read(95), ['Disque : seuil d’alerte passé']);
  assert.deepEqual(read(96), []);
  assert.deepEqual(read(85), []);
  assert.deepEqual(read(85), ['Disque : sous le seuil d’alerte']);
  assert.deepEqual([read(40), read(40)].flat(), ['Disque : retour à la normale']);
  // Pendant les heures calmes : dit ensuite, si c'est encore vrai.
  assert.deepEqual([read(95, { quiet: true }), read(95, { quiet: true }), read(95)].flat(), ['Disque : seuil d’alerte passé']);
  // Déjà passé quand la surveillance commence : seul le retour est dit.
  const fresh = {}, once = (value) => measureEvents(section, { metrics: [{ id: 'd', value }], updatedAt: ++at }, fresh).map((e) => e.title);
  assert.deepEqual([once(95), once(95), once(10), once(10)].flat(), ['Disque : retour à la normale']);
});

test('les clés de ces services ne sortent pas du serveur, et ne partent qu’à leur adresse', () => {
  const media = newSection('media'), photos = newSection('photos'), metrics = newSection('metrics');
  media.media.services = [{ ...mediaService('sonarr'), id: 's', url: 'http://nas:8989', key: 'secret-1' }];
  Object.assign(photos.photos, { url: 'http://nas:2283', key: 'secret-2' });
  metrics.metrics.sources = [{ ...metricSource('pihole'), id: 'p', url: 'http://pi', key: 'secret-3' }];
  const stored = normalize({ sections: [media, photos, metrics] }), shown = redact(stored);
  assert.doesNotMatch(JSON.stringify(shown), /secret-/);
  const back = restoreSecrets(structuredClone(shown), stored);
  assert.deepEqual([back.sections[0].media.services[0].key, back.sections[1].photos.key, back.sections[2].metrics.sources[0].key], ['secret-1', 'secret-2', 'secret-3']);
  assert.deepEqual(stored.sections.flatMap(addressedSecrets).map(([secret, url]) => [secret, url]), [['secret-1', 'http://nas:8989'], ['secret-2', 'http://nas:2283'], ['secret-3', 'http://pi']]);
  // Retapée en toutes lettres : la personne la connaît.
  const typed = [], again = structuredClone(shown);
  again.sections[0].media.services[0].key = 'nouvelle';
  restoreSecrets(again, stored, { typed: (x) => typed.push(x) });
  assert.deepEqual(typed, ['nouvelle']);
});

test('réglages de ces sections ramenés à ce qui est permis', () => {
  const fix = (kind, own) => normalize({ sections: [{ ...newSection(kind), [kind]: own }] }).sections[0][kind];
  const media = fix('media', { services: [{ type: 'plex', url: 5 }, null], days: 99, showAdded: 'oui' });
  assert.deepEqual([media.services.length, media.services[0].type, media.services[0].url, media.days, media.showAdded], [1, 'sonarr', '5', 7, true]);
  assert.deepEqual(fix('photos', { seconds: 7, insecure: 'oui' }), { url: '', web: '', key: '', insecure: false, seconds: 30, showDate: true });
  const metrics = fix('metrics', { sources: [{ type: 'x' }], items: [{ decimals: 9, display: 'z', min: 'a', warn: '', alert: '12', below: 1, query: 'q'.repeat(3000) }] }), [m] = metrics.items;
  assert.deepEqual([metrics.sources[0].type, m.decimals, m.display, m.min, m.warn, m.alert, m.below, m.query.length], ['prometheus', 4, 'number', 0, null, 12, false, 1000]);
  assert.equal('media' in normalize({ sections: [newSection('weather')] }).sections[0], false);   // seulement dans les sections de leur type
});
