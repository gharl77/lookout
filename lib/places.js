// Lieux et adresses : recherche d'une ville (Open-Meteo), et repli sur OpenStreetMap (Nominatim) pour le reste.
import { fetchJSON, OWN_NAME } from './util.js';
import { getLang } from '../public/i18n.js';

let last = 0, queue = Promise.resolve();
/** Une demande à Nominatim (OpenStreetMap) : au plus une par seconde, conformément à ses conditions d'utilisation. */
export function nominatim(path, params) {
  const run = async () => {
    const wait = last + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    const url = new URL(`https://nominatim.openstreetmap.org/${path}`);
    url.search = new URLSearchParams({ format: 'jsonv2', 'accept-language': getLang(), ...params });
    return fetchJSON(url, { 'User-Agent': OWN_NAME });   // Nominatim demande que l'application se nomme
  };
  const job = queue.then(run);
  queue = job.catch(() => {});
  return job;
}

/** Nom d'un lieu de Nominatim, sans le détail des rues : { label, shortLabel }. */
function names(place, fallback = '') {
  const a = place?.address ?? {}, town = a.city || a.town || a.village || a.municipality || a.hamlet || a.suburb || a.county || place?.name || fallback;
  return { label: [town, a.state, a.country].filter(Boolean).join(', '), shortLabel: [town, a.state].filter(Boolean).join(', ') };
}
/** Le lieu qui se trouve à ces coordonnées. Son nom vient d'OpenStreetMap ; à défaut, on donne celui qu'on a. */
async function placeAt(latitude, longitude, fallback) {
  const place = await nominatim('reverse', { lat: String(latitude), lon: String(longitude), zoom: '10', addressdetails: '1' }).catch(() => null);
  const named = names(place, fallback);
  return { id: `${latitude},${longitude}`, latitude, longitude, label: named.label || fallback, shortLabel: named.shortLabel || fallback };
}

const COORDINATES = /^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/;
// Code postal canadien, complet ou réduit à sa région de tri (« G1R 2B5 », « G1R »).
const POSTAL = /^([ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z])(?:[\s-]*\d[ABCEGHJ-NPRSTV-Z]\d)?$/i;
/** « St-Jean », « Ste Adèle » : les saints s'écrivent en toutes lettres dans les répertoires de lieux. */
const spelledOut = (text) => text.replace(/\bste[\s.-]+(?=\p{L})/giu, 'Sainte-').replace(/\bst[\s.-]+(?=\p{L})/giu, 'Saint-');

async function byName(name) {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.search = new URLSearchParams({ name, count: '8', language: getLang() });
  return ((await fetchJSON(url)).results ?? []).map((p) => ({
    id: p.id, latitude: p.latitude, longitude: p.longitude,
    label: [p.name, p.admin1, p.country].filter(Boolean).join(', '),
    shortLabel: [p.name, p.admin1].filter(Boolean).join(', '),
  }));
}

/** Une adresse complète (« 123, rue des Érables, Québec »), au numéro près si OpenStreetMap le connaît. */
async function byAddress(text) {
  const found = await nominatim('search', { q: text, limit: '5', addressdetails: '1', countrycodes: 'ca' }).catch(() => []);
  return (Array.isArray(found) ? found : []).filter((p) => p.address?.road && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon))).map((p) => {
    const street = [p.address.house_number, p.address.road].filter(Boolean).join(', '), { label, shortLabel } = names(p);
    return { id: `osm${p.osm_id}`, latitude: Number(p.lat), longitude: Number(p.lon), label: [street, label].filter(Boolean).join(', '), shortLabel: [street, shortLabel.split(',')[0]].filter(Boolean).join(', '), precise: true };
  });
}
/**
 * Lieux qui répondent à ce qu'on a tapé : une ville, un code postal, des coordonnées, ou n'importe quel nom d'OpenStreetMap.
 * `address` : une adresse complète est comprise aussi.
 */
export async function searchPlaces(query, { address = false } = {}) {
  const text = String(query ?? '').trim().slice(0, 120);
  if (!text) return [];
  const point = COORDINATES.exec(text);
  if (point && Math.abs(point[1]) <= 90 && Math.abs(point[2]) <= 180) return [{ ...await placeAt(Number(point[1]), Number(point[2]), `${point[1]}, ${point[2]}`), precise: true }];
  if (address && /^\d+\s?[a-z]?\b.*\p{L}{3}/iu.test(text)) { const found = await byAddress(text); if (found.length) return found; }
  const postal = POSTAL.exec(text);
  if (postal) {
    const area = await fetchJSON(`https://api.zippopotam.us/ca/${postal[1].toUpperCase()}`).catch(() => null), found = area?.places?.[0];
    if (found) return [await placeAt(Number(found.latitude), Number(found.longitude), String(found['place name'] ?? text))];
  }
  const tried = [...new Set([text, spelledOut(text)])];
  for (const name of tried) { const found = await byName(name); if (found.length) return found; }
  // Rien dans le répertoire des villes : quartier, hameau, « Longueuil Québec »… OpenStreetMap connaît davantage de noms.
  const others = await nominatim('search', { q: tried.at(-1), limit: '5', addressdetails: '1' }).catch(() => []);
  const places = (Array.isArray(others) ? others : []).map((p) => ({ id: `osm${p.osm_id}`, latitude: Number(p.lat), longitude: Number(p.lon), ...names(p, text) }))
    .filter((p) => p.label && Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
  return [...new Map(places.map((p) => [p.label, p])).values()];
}

/** Coordonnées d'une adresse, d'après OpenStreetMap : { lat, lon }, ou null. */
export async function locate(address) {
  const found = await nominatim('search', { q: address, limit: '1' });
  return found?.[0] ? { lat: Number(found[0].lat), lon: Number(found[0].lon) } : null;
}

/** Vrai pour un point du Canada (ou tout près) : les services fédéraux ne couvrent rien d'autre. */
export const inCanada = (latitude, longitude) => latitude >= 41.6 && latitude <= 83.2 && longitude >= -141.1 && longitude <= -52.5;
