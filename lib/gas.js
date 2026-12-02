// Essence : les prix à la pompe au Québec, déclarés par les stations à la Régie de l'énergie (données publiques, sans clé). La liste de
// toute la province est téléchargée une fois pour tous les profils ; le choix autour d'un lieu se fait ici.
import path from 'node:path';
import { createHash } from 'node:crypto';
import { UserError, fetchJSON, Cache } from './util.js';
import { distance } from './eccc.js';
import { readJSON, writeJSON } from './files.js';
import { inQuebec } from '../public/shared.js';

const LIST = 'https://regieessencequebec.ca/stations.geojson.gz', TYPES = { 'Régulier': 'regular', Super: 'super', Diesel: 'diesel' };
const lists = new Cache(2), FRESH_MS = 10 * 60e3, KEPT_MS = 6 * 3600e3;
let asking = null;
/** Prix d'un texte comme « 142.9¢ », en cents. */
export const cents = (text) => { const n = Number(/([\d]+(?:[.,]\d+)?)/.exec(String(text ?? ''))?.[1]?.replace(',', '.')); return Number.isFinite(n) && n > 20 && n < 900 ? n : null; };
/** Stations de la liste : { name, brand, address, latitude, longitude, prices }. */
export function readStations(data) {
  return (data?.features ?? []).map((f) => {
    const p = f.properties ?? {}, [longitude, latitude] = f.geometry?.coordinates ?? [], prices = {};
    for (const x of p.Prices ?? []) { const type = TYPES[x.GasType], price = cents(x.Price); if (type && price !== null && x.IsAvailable !== false) prices[type] = price; }
    return { name: String(p.Name ?? '').trim().slice(0, 80), brand: String(p.brand ?? '').trim().slice(0, 40), address: String(p.Address ?? '').trim().slice(0, 120), latitude, longitude, prices };
  }).filter((s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude) && Object.keys(s.prices).length);
}
async function stations() {
  const known = lists.get('tout', FRESH_MS);
  if (known) return known;
  asking ??= fetchJSON(LIST, {}, 20000).then((data) => {
    const list = readStations(data);
    if (!list.length) throw new UserError('La Régie de l’énergie n’a donné aucun prix');
    return lists.set('tout', { list, at: Date.parse(data.metadata?.generated_at ?? '') || Date.now() });
  }).finally(() => { asking = null; });
  try { return await asking; } catch (error) { const old = lists.get('tout', KEPT_MS); if (old) return old; throw error; }
}

// Moyenne de chaque jour autour d'un lieu, pour dire si les prix montent ou baissent. Gardée sur le disque, sans adresse.
let file = null, past = {};
export function initGas(dataDir) { file = path.join(dataDir, 'gas.json'); past = readJSON(file, { fallback: {} }) ?? {}; }
const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function trend(key, average, now = Date.now()) {
  const days = past[key] ??= {}, today = dayKey(now), before = Object.keys(days).filter((d) => d < today).sort().at(-1);
  if (days[today] !== average) {
    days[today] = average;
    for (const old of Object.keys(days).sort().slice(0, -14)) delete days[old];
    for (const other of Object.keys(past)) { const last = Object.keys(past[other]).sort().at(-1); if (!last || now - Date.parse(last) > 40 * 864e5) delete past[other]; }
    if (file) try { writeJSON(file, past); } catch (error) { console.error('Prix de l’essence non gardés :', error.message); }
  }
  // La veille, ou le dernier jour connu s'il n'est pas trop vieux.
  return before && now - Date.parse(`${before}T12:00:00`) < 4 * 864e5 ? { change: Math.round((average - days[before]) * 10) / 10, since: before } : null;
}

/** Prix autour d'un lieu : { gas: { stations, average, lowest, trend, at } }, ou gas nul si aucun lieu n'est choisi. */
export async function fetchGas(options) {
  if (options.latitude === null) return { gas: { stations: null }, sourceErrors: {} };
  const here = { latitude: options.latitude, longitude: options.longitude };
  if (!inQuebec(here.latitude, here.longitude)) throw new UserError('La Régie de l’énergie ne donne que les prix du Québec');
  const { list, at } = await stations();
  const near = list.map((s) => ({ ...s, km: Math.round(distance(here, s) * 10) / 10, price: s.prices[options.type] ?? null })).filter((s) => s.km <= options.radius && s.price !== null);
  const average = near.length ? Math.round((near.reduce((n, s) => n + s.price, 0) / near.length) * 10) / 10 : null;
  const key = createHash('sha256').update(JSON.stringify([here.latitude.toFixed(2), here.longitude.toFixed(2), options.radius, options.type])).digest('base64url').slice(0, 16);
  return { gas: { at, average, lowest: near.length ? Math.min(...near.map((s) => s.price)) : null, count: near.length, trend: average === null ? null : trend(key, average),
    stations: near.sort((a, b) => (options.sort === 'distance' ? a.km - b.km : a.price - b.price || a.km - b.km)).slice(0, 60).map(({ prices, ...s }) => s) }, sourceErrors: {} };
}
