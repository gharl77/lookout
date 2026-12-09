// Trajets : OSRM (libre, sans circulation), TomTom (clé, circulation en direct) ou capteur Home Assistant (ex. Waze).
import path from 'node:path';
import { UserError, Refusals, fetchJSON, settle, Cache } from './util.js';
import { locate } from './places.js';
import { roadNotices } from './roads.js';
import { readJSON, writeJSON } from './files.js';
import { t, getLang } from '../public/i18n.js';
import { completeURL } from '../public/shared.js';

const tomtomLanguage = () => (getLang() === 'en' ? 'en-US' : 'fr-FR');

// Les adresses géocodées sont conservées sur disque : une adresse n'est demandée qu'une fois.
let geocodeFile = null, geocodes = {};
// Adresses introuvables (ex. « Souper chez Julie ») : pas redemandées avant quelques heures. Une panne du service n'est pas notée.
const unknown = new Cache(200), UNKNOWN_MS = 6 * 3600e3;
export function initGeocodeCache(dataDir) {
  geocodeFile = path.join(dataDir, 'geocode.json');
  geocodes = readJSON(geocodeFile, { fallback: {} }) ?? {};
}

async function geocode(text, options) {
  const key = String(text).trim().toLowerCase();
  if (geocodes[key]) return geocodes[key];
  let point = null;
  const tomtom = String(options.tomtomKey ?? '').trim(), missKey = `${options.provider === 'tomtom' && tomtom ? 't' : 'o'}|${key}`;
  if (unknown.get(missKey, UNKNOWN_MS)) throw new UserError('Adresse introuvable : « {0} »', text);
  if (options.provider === 'tomtom' && tomtom) {
    const data = await fetchJSON(`https://api.tomtom.com/search/2/geocode/${encodeURIComponent(text)}.json?limit=1&language=${tomtomLanguage()}&key=${encodeURIComponent(tomtom)}`);
    const p = data.results?.[0]?.position;
    if (p) point = { lat: p.lat, lon: p.lon };
  } else {
    point = await locate(text);
  }
  if (!point) { unknown.set(missKey, true); throw new UserError('Adresse introuvable : « {0} »', text); }
  geocodes[key] = point;
  // Ce fichier contient des adresses (domicile, travail) : comme les autres, il n'est lisible que par le serveur.
  if (geocodeFile) try { writeJSON(geocodeFile, geocodes); } catch (error) { console.error('Adresse non enregistrée :', error.message); }
  return point;
}

async function osrm(result, a, b, mode) {
  const walking = mode === 'walking';
  const host = walking ? 'routing.openstreetmap.de/routed-foot' : 'router.project-osrm.org';
  const data = await fetchJSON(`https://${host}/route/v1/${walking ? 'foot' : 'driving'}/${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson&alternatives=true&steps=false`);
  const best = data.routes?.[0];
  if (!best) throw new UserError('Aucun itinéraire trouvé');
  result.duration = best.duration;
  result.distance = best.distance;
  result.alternates = data.routes.slice(1, 3).map((r) => ({ name: '', duration: r.duration }));
  return best.geometry?.coordinates ?? null;
}

async function tomtom(result, a, b, mode, key, arriveAt = null) {
  key = String(key ?? '').trim();
  if (!key) throw new UserError('Clé TomTom manquante (voir les réglages de la section)');
  const url = new URL(`https://api.tomtom.com/routing/1/calculateRoute/${a.lat},${a.lon}:${b.lat},${b.lon}/json`);
  url.search = new URLSearchParams({ key, traffic: 'true', travelMode: mode === 'walking' ? 'pedestrian' : 'car',
    maxAlternatives: '2', computeTravelTimeFor: 'all', language: tomtomLanguage(), ...(arriveAt ? { arriveAt: new Date(arriveAt).toISOString().replace(/\.\d+Z$/, 'Z') } : {}) });
  let data;
  try { data = await fetchJSON(url); } catch (e) {
    if (e.status === 403) throw new UserError('Clé TomTom refusée');
    throw Object.assign(new UserError('TomTom : {0}', e.message), { transient: e.transient, status: e.status });
  }
  const given = (data.routes ?? []).filter((r) => r.summary).sort((x, y) => x.summary.travelTimeInSeconds - y.summary.travelTimeInSeconds), routes = given.map((r) => r.summary);
  if (!routes.length) throw new UserError('Aucun itinéraire trouvé');
  result.duration = routes[0].travelTimeInSeconds;
  result.distance = routes[0].lengthInMeters;
  // Durée ordinaire à cette heure de ce jour de la semaine, d'après l'historique de TomTom.
  if (routes[0].historicTrafficTravelTimeInSeconds > 0) result.usual = routes[0].historicTrafficTravelTimeInSeconds;
  const delay = routes[0].trafficDelayInSeconds ?? 0;
  if (delay >= 120) result.notices.push(t('Circulation : +{0} min', Math.round(delay / 60)));
  result.alternates = routes.slice(1, 3).map((r) => ({ name: '', duration: r.travelTimeInSeconds }));
  return (given[0].legs ?? []).flatMap((leg) => leg.points ?? []).map((p) => [p.longitude, p.latitude]);
}

const refusals = new Refusals();
const REFUSED = 'Jeton Home Assistant refusé';
/** Durée d'un trajet d'après un capteur de Home Assistant. `access` : { base, who, headers } ; `state` : ce qu'on apprend en route. */
async function homeAssistant(result, route, { base, who, headers }, state) {
  const entity = String(route.entity ?? '').trim();
  if (!/^[a-z_]+\.[a-z0-9_]+$/.test(entity)) throw new UserError("Indiquez l'entité du capteur (ex. sensor.waze_travail)");
  let data;
  try { data = await fetchJSON(`${base}/api/states/${entity}`, headers, 15000, true, true); } catch (e) {
    if (e.status === 401 || e.status === 403) { refusals.note(who); throw new UserError(REFUSED); }
    if (e.status === 404) throw new UserError('Entité introuvable : {0}', entity);
    const error = new UserError('Home Assistant : {0}', e.message);
    if (!e.status) state.mute = error;
    throw error;
  }
  refusals.forget(who);
  const minutes = Number(data.state);
  if (!Number.isFinite(minutes)) throw new UserError('Capteur indisponible ({0})', data.state);
  const attrs = data.attributes ?? {};
  // Les capteurs de temps de trajet (Waze, Google…) donnent des minutes ; certains donnent des secondes.
  result.duration = ['s', 'sec'].includes(attrs.unit_of_measurement) ? minutes : minutes * 60;
  if (Number.isFinite(Number(attrs.distance))) result.distance = Number(attrs.distance) * 1000;
  if (typeof attrs.route === 'string') result.via = attrs.route;
}

const blank = (route) => ({ id: route.id, name: route.name, mode: route.mode, via: '', duration: 0, distance: 0, notices: [], roads: [], alternates: [], error: null });

/** Trajets tirés de Home Assistant. Un jeton refusé n'est pas présenté de nouveau avant une heure, et s'il se tait, les autres trajets n'attendent pas à leur tour. */
async function fromHomeAssistant(routes, options, fresh) {
  const base = completeURL(options.hassURL).replace(/\/+$/, ''), token = String(options.hassToken ?? '').trim();
  const headers = { Authorization: `Bearer ${token}` }, who = [base, headers.Authorization], state = { mute: null };
  const read = async (route) => {
    const result = blank(route);
    try {
      if (!base || !token) throw new UserError('Adresse ou jeton Home Assistant manquant');
      if (state.mute) throw state.mute;
      if (refusals.recent(who) && !(fresh && !state.tried)) throw new UserError(REFUSED);
      state.tried = true;
      await homeAssistant(result, route, { base, who, headers }, state);
    } catch (error) { result.error = error.message ?? t('Erreur'); }
    return result;
  };
  const first = await read(routes[0]);
  return [first, ...(await settle(routes.slice(1), read)).map((r) => r.value)];
}

const travels = new Cache(200);
/**
 * Temps de parcours en voiture entre deux adresses, en secondes, avec les points trouvés : { duration, a, b }. `arriveAt` : moment où l'on veut
 * être arrivé ; TomTom en tient compte (circulation prévue), sauf à moins d'une demi-heure, où c'est la circulation du moment qui compte.
 */
export async function travelTime(from, to, { provider = 'osrm', tomtomKey = '', arriveAt = null } = {}) {
  const options = { provider, tomtomKey }, a = await geocode(from, options), b = await geocode(to, options), traffic = provider === 'tomtom' && String(tomtomKey).trim();
  const later = traffic && arriveAt && arriveAt - Date.now() > 45 * 60e3 ? arriveAt : null, key = JSON.stringify([a, b, Boolean(traffic), later]);
  const known = travels.get(key, traffic ? 10 * 60e3 : 12 * 3600e3);
  if (known) return known;
  const result = blank({ id: '', name: '', mode: 'driving' });
  if (traffic) await tomtom(result, a, b, 'driving', tomtomKey, later); else await osrm(result, a, b, 'driving');
  return travels.set(key, { duration: result.duration, a, b });
}
/** L'état des routes complète un trajet : s'il tarde ou manque, le trajet s'affiche sans lui. */
async function within(job, ms) {
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(() => resolve([]), ms); });
  return Promise.race([job.catch(() => []), late]).finally(() => clearTimeout(timer));
}
/** `fresh` : demandé par la personne. */
export async function fetchCommute(options, { fresh = false } = {}) {
  const routes = (options.routes ?? []).filter((r) => r.enabled);
  if (!routes.length) throw new UserError('Aucun trajet actif');
  if (options.provider === 'hass') return { routes: await fromHomeAssistant(routes, options, fresh), sourceErrors: {} };
  const results = [];
  let down = null;   // le service ne répond pas : les autres trajets attendraient autant pour rien
  for (const route of routes) {
    const result = blank(route);
    try {
      if (!String(route.from ?? '').trim() || !String(route.to ?? '').trim()) throw new UserError('Indiquez un départ et une destination dans les réglages');
      if (route.mode === 'transit') throw new UserError("Le transport en commun n'est pas offert par ce service");
      if (down) throw down;
      const a = await geocode(route.from, options), b = await geocode(route.to, options);
      const way = options.provider === 'tomtom' ? await tomtom(result, a, b, route.mode, options.tomtomKey) : await osrm(result, a, b, route.mode);
      if (options.showRoads !== false && route.mode === 'driving' && way) result.roads = await within(roadNotices(way), 7000);
    } catch (error) {
      if (error.transient && !error.status) down = error;
      result.error = error.message ?? t('Erreur');
    }
    results.push(result);
  }
  return { routes: results, sourceErrors: {} };
}
