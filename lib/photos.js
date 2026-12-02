// Souvenirs : les photos prises ce jour-là, les années passées (Immich). Le serveur les prend ; le navigateur n'a pas la clé.
import { UserError, Cache, settle } from './util.js';
import { baseOf, homeJSON, homeImage } from './home.js';
import { dateKey } from '../public/due.js';

const MAX = 60, YEARS = 15;
const found = new Cache(50);
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function access(options) {
  const base = baseOf(options.url), key = String(options.key ?? '').trim();
  if (!key) throw new UserError('Clé d’API manquante');
  return { base, given: { headers: { 'x-api-key': key }, insecure: options.insecure === true, who: [base, key] } };
}
const usable = (x) => x && ID.test(x.id ?? '') && (x.type ?? 'IMAGE') === 'IMAGE' && !x.isTrashed && !['locked', 'hidden'].includes(x.visibility);
const photo = (x, year) => ({ id: x.id, year, date: Date.parse(x.localDateTime ?? x.fileCreatedAt ?? '') || null, place: [x.exifInfo?.city, x.exifInfo?.country].filter(Boolean).join(', ').slice(0, 80) });

/** Photos des années passées, prises ce jour-là (au plus `MAX`), les plus récentes d'abord : { photos }. */
export async function fetchPhotos(options, { fresh = false, now = Date.now() } = {}) {
  const { base, given } = access(options), today = dateKey(new Date(now)), key = `${base}|${options.key}|${today}`, known = !fresh && found.get(key, 3 * 3600e3);
  if (known) return { photos: known, sourceErrors: {} };
  let list = [];
  try {
    const memories = await homeJSON(`${base}/api/memories?${new URLSearchParams({ for: `${today}T00:00:00.000Z` })}`, { ...given, fresh });
    list = (Array.isArray(memories) ? memories : []).filter((m) => (m.type ?? 'on_this_day') === 'on_this_day').flatMap((m) => (m.assets ?? []).filter(usable).map((x) => photo(x, Number(m.data?.year) || null)));
  } catch (error) {
    if (error.status !== 404 && error.status !== 400) throw error.status === 401 || error.status === 403 ? new UserError('Immich a refusé la clé : il lui faut les droits « memory.read », « asset.read » et « asset.view »') : error;
  }
  // Souvenirs désactivés dans Immich, ou version plus ancienne : la même journée, année par année.
  if (!list.length) {
    const [year, month, day] = today.split('-').map(Number), past = Array.from({ length: YEARS }, (_, i) => year - 1 - i);
    const searched = await settle(past, async (y) => {
      const start = new Date(Date.UTC(y, month - 1, day)), answer = await homeJSON(`${base}/api/search/metadata`, { ...given, fresh, method: 'POST', json: { takenAfter: start.toISOString(), takenBefore: new Date(start.getTime() + 864e5 - 1).toISOString(), type: 'IMAGE', size: 8, withExif: true } });
      return (answer?.assets?.items ?? []).filter(usable).map((x) => photo(x, y));
    });
    if (searched.every((r) => r.error)) throw new UserError('Immich : {0}', searched[0].error);
    list = searched.flatMap((r) => r.value ?? []);
  }
  list = list.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || (a.date ?? 0) - (b.date ?? 0));
  // Beaucoup de photos la même année : quelques-unes de chacune.
  const perYear = new Map(), years = new Set(list.map((x) => x.year)).size || 1, most = Math.max(3, Math.ceil(MAX / years));
  const photos = list.filter((x) => { const n = (perYear.get(x.year) ?? 0) + 1; perYear.set(x.year, n); return n <= most; }).slice(0, MAX);
  return { photos: found.set(key, photos), sourceErrors: {} };
}

/** Une de ces photos, à la taille d'un écran. */
export function photoImage(options, id) {
  if (!ID.test(id ?? '')) throw Object.assign(new UserError('Introuvable'), { status: 404 });
  const { base, given } = access(options);
  return homeImage(`${base}/api/assets/${id}/thumbnail?size=preview`, { headers: given.headers, insecure: given.insecure, max: 12e6 });
}
