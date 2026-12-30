// Hydro-Québec : pannes en cours et interruptions planifiées autour d'une adresse, événements de pointe. Données ouvertes, sans clé.
// L'adresse ne quitte pas le serveur : la liste est celle de tout le Québec, et c'est ici qu'on la trie.
import { inflateRawSync } from 'node:zlib';
import { UserError, Cache, fetchJSON, fetchBinary, settle } from './util.js';
import { wallToUTC } from './calendar.js';
import { HYDRO_OFFERS } from '../public/shared.js';

const BASE = 'https://pannes.hydroquebec.com/pannes/donnees/v3_0', PEAKS = 'https://donnees.hydroquebec.com/api/explore/v2.1/catalog/datasets/evenements-pointe/records';
const ZONE = 'America/Toronto', MAX = 60;
const files = new Map(), versions = new Cache(4), peaks = new Cache(20);   // `files` : la dernière liste de chaque sorte ; un jour de verglas, elle est lourde
const VERSION_MS = 2 * 60e3, PEAKS_MS = 10 * 60e3;

/** « 2026-12-01 12:31:56 », à l'heure du Québec. */
function moment(text) {
  const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)(?::(\d\d))?$/.exec(String(text ?? '').trim());
  return m ? wallToUTC(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)), ZONE) : null;
}
/** « [-74.05, 45.86] » : la longitude, puis la latitude. */
function point(text) {
  const m = /^\[?\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/.exec(String(text ?? ''));
  return m ? { longitude: Number(m[1]), latitude: Number(m[2]) } : null;
}
/** Distance entre deux points, en kilomètres. */
export function kilometers(a, b) {
  const rad = (d) => (d * Math.PI) / 180, dLat = rad(b.latitude - a.latitude), dLon = rad(b.longitude - a.longitude);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(x)));
}

// --- Zones touchées (KMZ : une archive ZIP d'un seul fichier KML) ---
export function unzipFirst(bytes) {
  const end = bytes.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1')), central = end < 0 ? -1 : bytes.readUInt32LE(end + 16);
  if (central < 0 || central + 46 > bytes.length || bytes.readUInt32LE(central) !== 0x02014b50) throw new Error('archive illisible');
  const method = bytes.readUInt16LE(central + 10), size = bytes.readUInt32LE(central + 20), at = bytes.readUInt32LE(central + 42);
  const start = at + 30 + bytes.readUInt16LE(at + 26) + bytes.readUInt16LE(at + 28), data = bytes.subarray(start, start + size);
  return method === 0 ? data : inflateRawSync(data, { maxOutputLength: 40e6 });
}
/** Ce point est-il dans ce contour ([longitude, latitude]…) ? */
export function within(here, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > here.latitude) !== (yj > here.latitude) && here.longitude < ((xj - xi) * (here.latitude - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Contours d'un KML, par centre de la panne : « lon,lat » -> [contour]. */
export function zonesOf(kml) {
  const zones = new Map();
  for (const mark of kml.split('<Placemark').slice(1)) {
    const center = point(/<value>([^<]*)<\/value>/.exec(mark)?.[1]);
    if (!center) continue;
    const rings = [...mark.matchAll(/<outerBoundaryIs>[^]*?<coordinates>([^<]*)<\/coordinates>/g)].map((m) => m[1].trim().split(/\s+/).map((x) => x.split(',').map(Number)).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));
    const key = `${center.longitude},${center.latitude}`;
    zones.set(key, [...zones.get(key) ?? [], ...rings]);
  }
  return zones;
}

// --- Fichiers du moment ---
/** Liste (« bis » : en cours, « aip » : planifiées) et zones du moment. Une zone illisible ne cache pas la liste. */
async function currentList(kind) {
  const version = versions.get(kind, VERSION_MS) ?? versions.set(kind, String(await fetchJSON(`${BASE}/${kind}version.json`)));
  if (!/^\d{8,20}$/.test(version)) throw new UserError('Réponse inattendue de Hydro-Québec');
  const known = files.get(kind);
  if (known?.version === version) return known;
  let complete = true;
  const [list, zones] = await Promise.all([
    fetchJSON(`${BASE}/${kind}markers${version}.json`).catch((error) => { if (error.status === 404) versions.set(kind, undefined); throw error; }),
    fetchBinary(`${BASE}/${kind}poly${version}.kmz`).then(({ bytes }) => zonesOf(unzipFirst(bytes).toString('utf8'))).catch(() => { complete = false; return new Map(); }),
  ]);
  const rows = Array.isArray(list) ? list : list?.pannes;
  if (!Array.isArray(rows)) throw new UserError('Réponse inattendue de Hydro-Québec');
  const current = { version, rows: rows.filter(Array.isArray), zones };
  // Contours non reçus : la liste sert telle quelle cette fois, et ils sont redemandés au prochain passage.
  if (complete) files.set(kind, current);
  return current;
}

const CAUSES = [['equipment', [11, 12, 13, 14, 15, 58, 70, 72, 73, 74, 79]], ['weather', [21, 22, 24, 25, 26]], ['accident', [31, 32, 33, 34, 41, 42, 43, 44, 54, 55, 56, 57]], ['trees', [51]], ['animal', [52, 53]]];
const causeOf = (code) => CAUSES.find(([, codes]) => codes.includes(Number(code)))?.[0] ?? null;
/** Ce qui touche l'adresse, ou se trouve dans le rayon : { km, inside }, sinon null. */
function near(row, coordinates, zones, here, radius) {
  const center = point(coordinates);
  if (!center) return null;
  const km = kilometers(here, center), inside = km < 60 && (zones.get(`${center.longitude},${center.latitude}`) ?? []).some((ring) => within(here, ring));
  return inside || km <= radius ? { km: Math.round(km * 10) / 10, inside } : null;
}

/** Pannes en cours autour d'une adresse, la plus proche d'abord. */
export function outagesNear({ rows, zones }, here, radius) {
  return rows.map((x) => {
    const place = near(x, x[4], zones, here, radius);
    return place && { id: `${x[1]}|${x[4]}`.replace(/\s+/g, ''), clients: Number(x[0]) || 0, start: moment(x[1]), end: moment(x[2]), planned: x[3] === 'I', state: ['A', 'L', 'R'].includes(x[5]) ? x[5] : null, cause: causeOf(x[7]), ...place };
  }).filter(Boolean).sort((a, b) => Number(b.inside) - Number(a.inside) || a.km - b.km).slice(0, MAX);
}
/** Interruptions planifiées à venir autour d'une adresse, la plus proche dans le temps d'abord. `later` : la date de remise prévue, s'il faut la reporter. */
export function plannedNear({ rows, zones }, here, radius, now = Date.now()) {
  return rows.map((x) => {
    const place = near(x, x[15], zones, here, radius);
    if (!place) return null;
    const start = moment(x[4]) ?? moment(x[2]), end = moment(x[5]) ?? moment(x[3]), later = moment(x[6]);
    return start && end && end > now ? { id: `${x[1]}|${start}`, clients: Number(x[0]) || 0, start, end, postponed: x[14] === 'R', later: later && later > start ? later : null, ...place } : null;
  }).filter(Boolean).sort((a, b) => a.start - b.start || a.km - b.km).slice(0, MAX);
}

/** Événements de pointe d'une offre, en cours et à venir : [{ start, end }]. */
async function peakEvents(offer) {
  const known = peaks.get(offer, PEAKS_MS);
  if (known) return known;
  const since = new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 19);
  const { results } = await fetchJSON(`${PEAKS}?${new URLSearchParams({ where: `offre="${offer}" and datefin>=date'${since}Z'`, order_by: 'datedebut', limit: '20' })}`);
  if (!Array.isArray(results)) throw new UserError('Réponse inattendue de Hydro-Québec');
  return peaks.set(offer, results.map((x) => ({ start: Date.parse(x.datedebut), end: Date.parse(x.datefin) })).filter((x) => Number.isFinite(x.start) && Number.isFinite(x.end)));
}

/** Tout ce que la section demande : { hydro: { outages, planned, peaks } } (null : pas demandé, ou pas reçu). */
export async function fetchHydro(options) {
  const here = Number.isFinite(options.latitude) && Number.isFinite(options.longitude) ? { latitude: options.latitude, longitude: options.longitude } : null, radius = Number(options.radius) || 5;
  const offer = HYDRO_OFFERS.some(([id]) => id === options.offer) ? options.offer : '';
  const jobs = [here && options.showOutages !== false && ['outages', async () => outagesNear(await currentList('bis'), here, radius)], here && options.showPlanned !== false && ['planned', async () => plannedNear(await currentList('aip'), here, radius)],
    offer && ['peaks', () => peakEvents(offer)]].filter(Boolean);
  if (!jobs.length) throw new UserError('Indiquez votre adresse dans les réglages de la section');
  const hydro = { outages: null, planned: null, peaks: null }, sourceErrors = {};
  for (const { item: [key], value, error } of await settle(jobs, ([, run]) => run())) if (error) sourceErrors[key] = error; else hydro[key] = value;
  if (Object.keys(sourceErrors).length === jobs.length) throw new UserError('{0}', Object.values(sourceErrors)[0]);
  return { hydro, sourceErrors };
}
