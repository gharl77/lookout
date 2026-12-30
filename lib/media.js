// Médias de la maison : ce qui arrive (Sonarr, Radarr, Bookshelf), ce qui se télécharge, ce qui vient d'être ajouté (Emby, Jellyfin) et ce qui est
// demandé (Seerr).
import { UserError, Cache, settle } from './util.js';
import { baseOf, homeJSON, homeImage } from './home.js';
import { completeURL } from '../public/shared.js';
import { getLang } from '../public/i18n.js';

const DAY = 864e5, MAX_UPCOMING = 60, MAX_ADDED = 24, MAX_REQUESTS = 20, MAX_DOWNLOADS = 30;
const titles = new Cache(400);
const text = (x, max = 160) => String(x ?? '').slice(0, max);
/** Où s'ouvre un service dans le navigateur : l'adresse donnée pour cela, sinon celle que le serveur utilise. */
const webOf = (service) => { const web = completeURL(service.web ?? '').trim().replace(/\/+$/, ''); return /^https?:\/\//i.test(web) ? web : baseOf(service.url); };
/** Épisodes d'une même série qui se suivent : « 3 », « 1 à 8 », « 1, 4 ». */
export function span(numbers) {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  return sorted.length > 1 && sorted.at(-1) - sorted[0] === sorted.length - 1 ? { from: sorted[0], to: sorted.at(-1) } : { list: sorted };
}

async function sonarr(service, options, { fresh, now }) {
  if (!options.showUpcoming) return {};
  const base = baseOf(service.url), start = new Date(now).setHours(0, 0, 0, 0), end = start + (options.days + 1) * DAY;
  const list = await homeJSON(`${base}/api/v3/calendar?${new URLSearchParams({ start: new Date(start).toISOString(), end: new Date(end).toISOString(), includeSeries: 'true', unmonitored: 'false' })}`, { headers: { 'X-Api-Key': service.key }, insecure: service.insecure, who: [base, service.key], fresh });
  if (!Array.isArray(list)) throw new UserError('Réponse inattendue de ce service');
  // Plusieurs épisodes de la même série au même moment : une seule ligne.
  const groups = new Map();
  for (const x of list) {
    const date = Date.parse(x.airDateUtc ?? ''), key = `${x.seriesId}|${x.seasonNumber}|${date}`;
    if (!date) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(x);
  }
  return { upcoming: [...groups.values()].map((episodes) => {
    const [x] = episodes, series = x.series ?? {};
    return { id: `${service.id}-${x.id}`, kind: 'episode', title: text(series.title ?? x.title), season: x.seasonNumber ?? 0, episodes: span(episodes.map((e) => e.episodeNumber)), name: episodes.length > 1 ? '' : text(x.title), date: Date.parse(x.airDateUtc),
      have: episodes.every((e) => e.hasFile), where: text(series.network, 40), service: service.id, image: Number.isInteger(x.seriesId) ? String(x.seriesId) : null, link: series.titleSlug ? `${webOf(service)}/series/${encodeURIComponent(series.titleSlug)}` : webOf(service) };
  }) };
}

/**
 * Jour d'une sortie donnée sans heure (« 2026-12-30T00:00:00Z ») : minuit d'ici ce jour-là. Lu comme un instant, minuit UTC
 * tombe la veille au soir à l'ouest de Greenwich : la sortie s'afficherait un jour trop tôt, et disparaîtrait le jour même.
 */
function releaseDay(value) {
  const at = new Date(value ?? '');
  return Number.isNaN(at.getTime()) ? NaN : new Date(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()).getTime();
}

async function radarr(service, options, { fresh, now }) {
  if (!options.showUpcoming) return {};
  const base = baseOf(service.url), start = new Date(now).setHours(0, 0, 0, 0), end = start + (options.days + 1) * DAY;
  const list = await homeJSON(`${base}/api/v3/calendar?${new URLSearchParams({ start: new Date(start).toISOString(), end: new Date(end).toISOString(), unmonitored: 'false' })}`, { headers: { 'X-Api-Key': service.key }, insecure: service.insecure, who: [base, service.key], fresh });
  if (!Array.isArray(list)) throw new UserError('Réponse inattendue de ce service');
  return { upcoming: list.flatMap((x) => {
    const dates = [['digital', x.digitalRelease], ['physical', x.physicalRelease], ['cinema', x.inCinemas]].map(([how, at]) => [how, releaseDay(at)]).filter(([, at]) => at >= start && at < end).sort((a, b) => a[1] - b[1]);
    if (!dates.length) return [];
    return [{ id: `${service.id}-${x.id}`, kind: 'movie', title: text(x.title), how: dates[0][0], date: dates[0][1], dateOnly: true, have: x.hasFile === true, where: '', service: service.id, image: Number.isInteger(x.id) ? String(x.id) : null, link: x.titleSlug ? `${webOf(service)}/movie/${encodeURIComponent(x.titleSlug)}` : webOf(service) }];
  }) };
}

// --- Bookshelf (et Readarr, dont il reprend l'API) : les livres à paraître ---
/** Couverture d'un livre : « 12.jpg » (numéro et extension), d'après ses images ; null sans couverture. */
const coverOf = (book) => { const url = (book?.images ?? []).find((x) => x?.coverType === 'cover')?.url ?? ''; return Number.isInteger(book?.id) ? `${book.id}.${/\.(jpg|png|gif)(\?|$)/i.exec(url)?.[1]?.toLowerCase() ?? 'jpg'}` : null; };
async function books(service, options, { fresh, now }) {
  if (!options.showUpcoming) return {};
  const base = baseOf(service.url), start = new Date(now).setHours(0, 0, 0, 0), end = start + (options.days + 1) * DAY;
  const list = await homeJSON(`${base}/api/v1/calendar?${new URLSearchParams({ start: new Date(start).toISOString(), end: new Date(end).toISOString(), unmonitored: 'false', includeAuthor: 'true' })}`, { headers: { 'X-Api-Key': service.key }, insecure: service.insecure, who: [base, service.key], fresh });
  if (!Array.isArray(list)) throw new UserError('Réponse inattendue de ce service');
  return { upcoming: list.filter((x) => releaseDay(x.releaseDate) >= start).map((x) => ({ id: `${service.id}-${x.id}`, kind: 'book', title: text(x.title), author: text(x.author?.authorName ?? x.authorTitle, 80),
    date: releaseDay(x.releaseDate), dateOnly: true, have: Number(x.statistics?.bookFileCount) > 0, where: '', service: service.id, image: coverOf(x), link: x.titleSlug ? `${webOf(service)}/book/${encodeURIComponent(x.titleSlug)}` : webOf(service) })) };
}

// --- Ce qui se télécharge : la file de Sonarr, Radarr et Bookshelf ---
const QUEUES = { sonarr: ['v3', { includeSeries: 'true', includeEpisode: 'true' }], radarr: ['v3', { includeMovie: 'true' }], bookshelf: ['v1', { includeAuthor: 'true', includeBook: 'true' }] };
/** Où en est un téléchargement : « downloading », « paused », « queued », « importing » ou « problem ». */
export function queueState(x) {
  const status = String(x.status ?? '').toLowerCase(), tracked = String(x.trackedDownloadState ?? '').toLowerCase(), health = String(x.trackedDownloadStatus ?? '').toLowerCase();
  if (['failed', 'warning', 'downloadclientunavailable'].includes(status) || ['failed', 'failedpending', 'importblocked'].includes(tracked) || ['warning', 'error'].includes(health)) return 'problem';
  if (['importpending', 'importing'].includes(tracked) || status === 'completed') return 'importing';
  if (status === 'paused') return 'paused';
  return status === 'downloading' ? 'downloading' : 'queued';
}
async function queue(service, { fresh }) {
  const [version, extra] = QUEUES[service.type], base = baseOf(service.url), web = webOf(service);
  const answer = await homeJSON(`${base}/api/${version}/queue?${new URLSearchParams({ page: '1', pageSize: String(MAX_DOWNLOADS), ...extra })}`, { headers: { 'X-Api-Key': service.key }, insecure: service.insecure, who: [base, service.key], fresh });
  if (!Array.isArray(answer?.records)) throw new UserError('Réponse inattendue de ce service');
  // Une saison entière est un seul téléchargement : une seule ligne.
  const groups = new Map();
  for (const x of answer.records) { const key = String(x.downloadId || `file-${x.id}`); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(x); }
  return { downloads: [...groups.values()].map((list) => {
    const [x] = list, size = Number(x.size) || 0, left = Math.max(0, Number(x.sizeleft) || 0), state = queueState(x);
    const kind = service.type === 'sonarr' ? 'episode' : service.type === 'radarr' ? 'movie' : 'book', numbers = list.map((e) => e.episode?.episodeNumber).filter(Number.isInteger);
    const title = kind === 'episode' ? x.series?.title : kind === 'movie' ? x.movie?.title : x.book?.title;
    const note = state === 'problem' ? text(x.errorMessage || x.statusMessages?.[0]?.messages?.[0] || x.statusMessages?.[0]?.title || '', 120) : '';
    return { id: `${service.id}-q-${x.downloadId || x.id}`, kind, title: text(title || x.title), season: kind === 'episode' ? (x.episode?.seasonNumber ?? x.seasonNumber ?? null) : null, episodes: numbers.length ? span(numbers) : null,
      name: kind === 'episode' && numbers.length === 1 ? text(x.episode?.title) : '', author: kind === 'book' ? text(x.author?.authorName, 80) : '', year: kind === 'movie' && Number.isInteger(x.movie?.year) ? x.movie.year : null,
      progress: size > 0 ? Math.round(Math.min(1, Math.max(0, 1 - left / size)) * 1000) / 1000 : null, eta: state === 'downloading' ? Date.parse(x.estimatedCompletionTime ?? '') || null : null, state, note, service: service.id,
      image: kind === 'episode' ? (Number.isInteger(x.seriesId) ? String(x.seriesId) : null) : kind === 'movie' ? (Number.isInteger(x.movieId) ? String(x.movieId) : null) : coverOf(x.book), link: `${web}/activity/queue` };
  }) };
}
/** Ce qui arrive, et ce qui se télécharge : la file est un plus, elle ne fait pas échouer le reste. */
const withQueue = (upcoming) => async (service, options, ctx) => {
  const [coming, loading] = await Promise.allSettled([upcoming(service, options, ctx), options.showQueue ? queue(service, ctx) : {}]);
  if (coming.status === 'rejected') throw coming.reason;
  if (loading.status === 'rejected' && !options.showUpcoming) throw loading.reason;   // la file était tout ce qu'on demandait
  return { ...coming.value, ...(loading.status === 'fulfilled' ? loading.value : {}) };
};

/** Emby et Jellyfin ont la même origine, et la même façon de donner leurs derniers ajouts. */
const mediaHeaders = (service) => (service.type === 'jellyfin' ? { Authorization: `MediaBrowser Token="${String(service.key).replace(/["\\\r\n]/g, '')}"` } : { 'X-Emby-Token': service.key });
async function library(service, options, { fresh }) {
  if (!options.showAdded) return {};
  const base = baseOf(service.url), web = webOf(service);
  const answer = await homeJSON(`${base}/Items?${new URLSearchParams({ SortBy: 'DateCreated', SortOrder: 'Descending', Recursive: 'true', IncludeItemTypes: 'Movie,Episode', Limit: '80', Fields: 'DateCreated,ProductionYear', EnableTotalRecordCount: 'false' })}`, { headers: mediaHeaders(service), insecure: service.insecure, who: [base, service.key], fresh });
  if (!Array.isArray(answer?.Items)) throw new UserError('Réponse inattendue de ce service');
  const groups = new Map();
  for (const x of answer.Items) {
    const key = x.Type === 'Episode' && x.SeriesId ? `s|${x.SeriesId}|${x.ParentIndexNumber ?? ''}` : `i|${x.Id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(x);
  }
  const open = (id, server) => (service.type === 'jellyfin' ? `${web}/web/#/details?id=${encodeURIComponent(id)}${server ? `&serverId=${encodeURIComponent(server)}` : ''}` : `${web}/web/index.html#!/item?id=${encodeURIComponent(id)}${server ? `&serverId=${encodeURIComponent(server)}` : ''}`);
  return { added: [...groups.values()].slice(0, MAX_ADDED).map((list) => {
    const [x] = list, series = x.Type === 'Episode';
    return { id: `${service.id}-${x.Id}`, kind: series ? 'episode' : 'movie', title: text(series ? x.SeriesName ?? x.Name : x.Name), season: series ? x.ParentIndexNumber ?? null : null, episodes: series ? span(list.map((e) => e.IndexNumber).filter(Number.isInteger)) : null, name: series && list.length === 1 ? text(x.Name) : '',
      year: Number.isInteger(x.ProductionYear) ? x.ProductionYear : null, date: Date.parse(x.DateCreated ?? '') || null, service: service.id, image: text(series ? x.SeriesId ?? x.Id : x.Id, 60) || null, link: open(series && list.length > 1 ? x.SeriesId : x.Id, x.ServerId) };
  }) };
}

const REQUEST = { 1: 'pending', 3: 'declined', 4: 'failed' };
async function seerr(service, options, { fresh }) {
  if (!options.showRequests) return {};
  const base = baseOf(service.url), web = webOf(service), given = { headers: { 'X-Api-Key': service.key }, insecure: service.insecure, who: [base, service.key], fresh };
  const answer = await homeJSON(`${base}/api/v1/request?take=${MAX_REQUESTS}&skip=0&sort=added&filter=all`, given);
  if (!Array.isArray(answer?.results)) throw new UserError('Réponse inattendue de ce service');
  const lang = getLang() === 'en' ? 'en' : 'fr';
  const found = await settle(answer.results, async (x) => {
    const tv = x.type === 'tv' || x.media?.mediaType === 'tv', id = x.media?.tmdbId;
    if (!Number.isInteger(id)) throw new UserError('Introuvable');
    const key = `${base}|${tv}|${id}|${lang}`, about = titles.get(key, DAY) ?? titles.set(key, await homeJSON(`${base}/api/v1/${tv ? 'tv' : 'movie'}/${id}?language=${lang}`, given));
    // Une demande « terminée » (5) est disponible, même si le média a été retiré depuis ; « en partie » l'emporte.
    const status = REQUEST[x.status] ?? (x.media?.status === 4 ? 'partial' : x.media?.status === 5 || x.status === 5 ? 'available' : 'approved');
    return { id: `${service.id}-${x.id}`, kind: tv ? 'series' : 'movie', title: text(about.name ?? about.title), year: Number(String(about.releaseDate ?? about.firstAirDate ?? '').slice(0, 4)) || null, seasons: tv ? (x.seasons ?? []).map((s) => s.seasonNumber).filter(Number.isInteger).slice(0, 30) : [],
      status, by: text(x.requestedBy?.displayName, 60), date: Date.parse(x.createdAt ?? '') || null, poster: /^\/[\w-]+\.(jpg|png)$/.test(about.posterPath ?? '') ? `https://image.tmdb.org/t/p/w185${about.posterPath}` : null, service: service.id, link: `${web}/${tv ? 'tv' : 'movie'}/${id}` };
  });
  return { requests: found.map((r) => r.value).filter(Boolean) };
}

const READERS = { sonarr: withQueue(sonarr), radarr: withQueue(radarr), bookshelf: withQueue(books), emby: library, jellyfin: library, seerr };
/** Données de la carte : { media: { upcoming, added, requests }, sourceErrors }. */
export async function fetchMedia(options, { fresh = false, now = Date.now() } = {}) {
  const services = (options.services ?? []).filter((x) => x.enabled !== false && x.url.trim());
  if (!services.length) throw new UserError('Ajoutez un service dans les réglages de la section');
  const media = { upcoming: [], added: [], requests: [], downloads: [] }, sourceErrors = {};
  for (const r of await settle(services, (service) => READERS[service.type](service, options, { fresh, now }))) {
    if (r.error) sourceErrors[r.item.id] = r.error; else for (const [part, list] of Object.entries(r.value)) media[part].push(...list);
  }
  if (Object.keys(sourceErrors).length === services.length) throw new UserError('{0}', Object.values(sourceErrors)[0]);
  media.upcoming = media.upcoming.sort((a, b) => a.date - b.date).slice(0, MAX_UPCOMING);
  media.added = media.added.sort((a, b) => (b.date ?? 0) - (a.date ?? 0)).slice(0, MAX_ADDED);
  // Ce qui avance d'abord, puis ce qui attend ; un problème se voit en premier.
  const order = { problem: 0, downloading: 1, importing: 2, paused: 3, queued: 4 };
  media.downloads = media.downloads.sort((a, b) => order[a.state] - order[b.state] || (a.eta ?? Infinity) - (b.eta ?? Infinity)).slice(0, MAX_DOWNLOADS);
  media.requests.sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || (b.date ?? 0) - (a.date ?? 0));
  return { media, sourceErrors };
}

/** Affiche d'un titre, prise par le serveur : le navigateur n'a ni la clé ni, souvent, l'adresse. `ref` n'est qu'un numéro. */
export async function mediaImage(options, serviceID, ref) {
  const service = (options.services ?? []).find((x) => x.id === serviceID && x.enabled !== false && x.url.trim()), base = service && baseOf(service.url);
  if (service && ['sonarr', 'radarr'].includes(service.type) && /^\d{1,9}$/.test(ref)) return homeImage(`${base}/api/v3/mediacover/${ref}/poster-250.jpg`, { headers: { 'X-Api-Key': service.key }, insecure: service.insecure, max: 4e6 });
  const book = service?.type === 'bookshelf' && /^(\d{1,9})\.(jpg|png|gif)$/.exec(ref);
  if (book) return homeImage(`${base}/api/v1/mediacover/book/${book[1]}/cover.${book[2]}`, { headers: { 'X-Api-Key': service.key }, insecure: service.insecure, max: 4e6 });
  if (service && ['emby', 'jellyfin'].includes(service.type) && /^[0-9A-Za-z-]{1,60}$/.test(ref)) return homeImage(`${base}/Items/${ref}/Images/Primary?maxHeight=360&quality=80`, { headers: mediaHeaders(service), insecure: service.insecure, max: 4e6 });
  throw Object.assign(new UserError('Introuvable'), { status: 404 });
}
