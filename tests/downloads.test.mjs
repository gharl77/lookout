// Carte Médias : ce qui se télécharge (Sonarr, Radarr, Bookshelf) et les livres à paraître.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { fetchMedia, mediaImage, queueState } from '../lib/media.js';
import { mediaService, newSection } from '../public/shared.js';

const NOW = Date.now(), DAY = 864e5, PNG = Buffer.from('89504e470d0a1a0a', 'hex');
async function serve(t, routes) {
  const asked = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    asked.push({ path: url.pathname, query: url.searchParams, key: req.headers['x-api-key'] });
    if (req.headers['x-api-key'] !== 'cle') { res.writeHead(401); return res.end('{}'); }
    const out = typeof routes[url.pathname] === 'function' ? routes[url.pathname](url.searchParams) : routes[url.pathname];
    if (out === undefined) { res.writeHead(404); return res.end('{}'); }
    if (typeof out === 'number') { res.writeHead(out); return res.end('{}'); }
    if (Buffer.isBuffer(out)) { res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(out); }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(out));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return { base: `http://127.0.0.1:${server.address().port}`, asked };
}
const service = (type, base, more = {}) => ({ ...mediaService(type), id: type, url: `${base}/${type}`, key: 'cle', ...more });
const options = (services, more = {}) => ({ ...newSection('media').media, services, ...more });

test('l’état d’un téléchargement', () => {
  assert.equal(queueState({ status: 'downloading', trackedDownloadState: 'downloading', trackedDownloadStatus: 'ok' }), 'downloading');
  assert.equal(queueState({ status: 'paused' }), 'paused');
  assert.equal(queueState({ status: 'queued' }), 'queued');
  assert.equal(queueState({ status: 'delay' }), 'queued');
  assert.equal(queueState({ status: 'completed', trackedDownloadState: 'importPending' }), 'importing');
  assert.equal(queueState({ status: 'completed', trackedDownloadState: 'importBlocked' }), 'problem');
  assert.equal(queueState({ status: 'downloading', trackedDownloadStatus: 'warning' }), 'problem');
  assert.equal(queueState({ status: 'downloadClientUnavailable' }), 'problem');
});

test('la file de Sonarr et de Radarr : une saison en une ligne, la progression, la fin prévue, ce qui coince', async (t) => {
  const show = { title: 'Les Bâtisseurs' }, at = new Date(NOW + 20 * 60e3).toISOString();
  const { base, asked } = await serve(t, {
    '/sonarr/api/v3/calendar': [],
    '/sonarr/api/v3/queue': { page: 1, totalRecords: 3, records: [
      { id: 1, downloadId: 'D1', seriesId: 4, series: show, episode: { seasonNumber: 2, episodeNumber: 1, title: 'Un' }, size: 1000, sizeleft: 250, status: 'downloading', trackedDownloadState: 'downloading', estimatedCompletionTime: at },
      { id: 2, downloadId: 'D1', seriesId: 4, series: show, episode: { seasonNumber: 2, episodeNumber: 2, title: 'Deux' }, size: 1000, sizeleft: 250, status: 'downloading', trackedDownloadState: 'downloading', estimatedCompletionTime: at },
      { id: 3, downloadId: 'D2', seriesId: 5, series: { title: 'Nord' }, episode: { seasonNumber: 1, episodeNumber: 3, title: 'Trois' }, size: 500, sizeleft: 0, status: 'completed', trackedDownloadState: 'importBlocked', trackedDownloadStatus: 'warning', statusMessages: [{ title: 'x', messages: ['Épisode introuvable'] }] }] },
    '/radarr/api/v3/calendar': [],
    '/radarr/api/v3/queue': { records: [{ id: 9, downloadId: 'D3', movieId: 6, movie: { title: 'Orbite', year: 2026 }, size: 2000, sizeleft: 2000, status: 'paused' }] },
  });
  const { media, sourceErrors } = await fetchMedia(options([service('sonarr', base), service('radarr', base)]), { now: NOW });
  assert.deepEqual(sourceErrors, {});
  assert.deepEqual(media.downloads.map((x) => [x.title, x.state, x.progress, x.episodes && (x.episodes.from !== undefined ? `${x.episodes.from}-${x.episodes.to}` : x.episodes.list.join(',')), x.note, x.image]),
    [['Nord', 'problem', 1, '3', 'Épisode introuvable', '5'], ['Les Bâtisseurs', 'downloading', 0.75, '1-2', '', '4'], ['Orbite', 'paused', 0, null, '', '6']]);
  assert.equal(media.downloads[1].eta, Date.parse(at));
  assert.equal(media.downloads[2].year, 2026);
  assert.match(media.downloads[0].link, /\/sonarr\/activity\/queue$/);
  const sonarrQueue = asked.find((x) => x.path === '/sonarr/api/v3/queue');
  assert.deepEqual([sonarrQueue.query.get('includeSeries'), sonarrQueue.query.get('includeEpisode')], ['true', 'true']);
  assert.equal(asked.find((x) => x.path === '/radarr/api/v3/queue').query.get('includeMovie'), 'true');
});

test('la file est un plus : en panne, ce qui arrive reste ; seule demandée, son erreur se voit', async (t) => {
  const { base } = await serve(t, { '/sonarr/api/v3/calendar': [], '/sonarr/api/v3/queue': 500 });
  assert.deepEqual((await fetchMedia(options([service('sonarr', base)]), { now: NOW })).media.downloads, []);
  await assert.rejects(fetchMedia(options([service('sonarr', base)], { showUpcoming: false }), { now: NOW }), /Erreur HTTP 500/);
  const quiet = await serve(t, { '/sonarr/api/v3/calendar': [] });
  await fetchMedia(options([service('sonarr', quiet.base)], { showQueue: false }), { now: NOW });
  assert.ok(!quiet.asked.some((x) => x.path.endsWith('/queue')), 'la file n’est pas demandée si on n’en veut pas');
});

test('Bookshelf : les livres à paraître, leur auteur, leur couverture ; et sa file', async (t) => {
  const day = (n) => new Date(new Date(NOW).setHours(0, 0, 0, 0) + n * DAY).toISOString();
  const { base, asked } = await serve(t, {
    '/bookshelf/api/v1/calendar': [{ id: 7, title: 'La Grande Marée', titleSlug: 'la-grande-maree', releaseDate: day(2), author: { authorName: 'Claire Dubé' }, images: [{ coverType: 'cover', url: '/MediaCover/Books/7/cover.png?lastWrite=1' }], statistics: { bookFileCount: 0 } },
      { id: 8, title: 'Déjà sorti', releaseDate: day(-3), author: { authorName: 'X' } }, { id: 9, title: 'Reçu', releaseDate: day(1), author: { authorName: 'Y' }, statistics: { bookFileCount: 1 } }],
    '/bookshelf/api/v1/queue': { records: [{ id: 1, downloadId: 'B1', bookId: 9, book: { id: 9, title: 'Reçu' }, author: { authorName: 'Y' }, size: 10, sizeleft: 5, status: 'downloading' }] },
    '/bookshelf/api/v1/mediacover/book/7/cover.png': PNG,
  });
  const s = service('bookshelf', base), { media } = await fetchMedia(options([s]), { now: NOW });
  assert.deepEqual(media.upcoming.map((x) => [x.kind, x.title, x.author, x.dateOnly, x.have, x.image]), [['book', 'Reçu', 'Y', true, true, '9.jpg'], ['book', 'La Grande Marée', 'Claire Dubé', true, false, '7.png']]);
  assert.match(media.upcoming[1].link, /\/bookshelf\/book\/la-grande-maree$/);
  assert.equal(asked.find((x) => x.path === '/bookshelf/api/v1/calendar').query.get('includeAuthor'), 'true');
  assert.deepEqual(media.downloads.map((x) => [x.kind, x.title, x.author, x.progress, x.image]), [['book', 'Reçu', 'Y', 0.5, '9.jpg']]);
  assert.deepEqual((await mediaImage(options([s]), 'bookshelf', '7.png')).bytes, PNG);
  for (const bad of ['7.svg', '../7.png', '7']) await assert.rejects(mediaImage(options([s]), 'bookshelf', bad), /Introuvable/, bad);
});

test('Seerr : une demande terminée est disponible, même si le média a été retiré depuis', async (t) => {
  const { base } = await serve(t, {
    '/seerr/api/v1/request': { results: [{ id: 1, status: 5, type: 'movie', media: { tmdbId: 1, status: 7 }, createdAt: new Date(NOW).toISOString(), requestedBy: { displayName: 'Alex' } }, { id: 2, status: 5, type: 'tv', media: { tmdbId: 2, status: 4, mediaType: 'tv' }, seasons: [{ seasonNumber: 1 }] }] },
    '/seerr/api/v1/movie/1': { title: 'Orbite', releaseDate: '2026-01-01' }, '/seerr/api/v1/tv/2': { name: 'Nord', firstAirDate: '2025-01-01' },
  });
  const { media } = await fetchMedia(options([service('seerr', base)]), { now: NOW });
  assert.deepEqual(media.requests.map((x) => [x.title, x.status]).sort(), [['Nord', 'partial'], ['Orbite', 'available']]);
});

test('une date de sortie sans heure (minuit UTC) reste à son jour, et celle d’aujourd’hui est gardée', async (t) => {
  const now = new Date(2026, 11, 30, 20).getTime(), local = (y, m, d) => new Date(y, m, d).getTime();
  const { base } = await serve(t, {
    '/radarr/api/v3/calendar': [{ id: 5, title: 'Film du jour', digitalRelease: '2026-12-30T00:00:00Z' }, { id: 6, title: 'Film du jour de l’An', inCinemas: '2027-01-01T00:00:00Z' }, { id: 7, title: 'Film d’hier', digitalRelease: '2026-12-29T00:00:00Z' }],
    '/bookshelf/api/v1/calendar': [{ id: 7, title: 'Livre du jour', releaseDate: '2026-12-30T00:00:00Z', author: { authorName: 'A' } }, { id: 8, title: 'Livre d’hier', releaseDate: '2026-12-29T00:00:00Z' }],
  });
  const { media } = await fetchMedia(options([service('radarr', base), service('bookshelf', base)], { showQueue: false }), { now });
  assert.deepEqual(media.upcoming.map((x) => [x.title, x.date]).sort((a, b) => a[0].localeCompare(b[0])),
    [['Film du jour', local(2026, 11, 30)], ['Film du jour de l’An', local(2027, 0, 1)], ['Livre du jour', local(2026, 11, 30)]]);
});
