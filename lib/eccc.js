// Environnement Canada : ce que mesure la station la plus proche, et le bulletin de prévisions, pour un lieu du Canada (API GeoMet,
// sans clé). Ces données accompagnent les prévisions ; elles ne les font jamais attendre longtemps, ni échouer.
import { fetchJSON, Cache } from './util.js';
import { getLang } from '../public/i18n.js';

const CITIES = 'https://api.weather.gc.ca/collections/citypageweather-realtime/items';
const cities = new Cache(200), KNOWN_MS = 8 * 60e3, KEPT_MS = 3 * 3600e3;
const FAR = 45, OLD = 110 * 60e3;   // au-delà de 45 km, ou de près de deux heures, ce n'est plus le temps qu'il fait ici

// Icônes d'Environnement Canada -> codes météo de l'OMM, pour que le dessin dise la même chose que les mots.
const CODES = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 2, 5: 2, 6: 80, 7: 68, 8: 85, 9: 95, 10: 3, 11: 61, 12: 61, 13: 65, 14: 66, 15: 68, 16: 71, 17: 73, 18: 75, 19: 95, 23: 45, 24: 45, 25: 71, 26: 71, 27: 96, 28: 51,
  30: 0, 31: 1, 32: 2, 33: 3, 34: 2, 35: 2, 36: 80, 37: 68, 38: 85, 39: 95, 40: 73, 44: 45 };
const number = (x) => (Number.isFinite(x) ? x : null);
/** Distance approchée, en kilomètres. */
export const distance = (a, b) => Math.hypot((a.longitude - b.longitude) * 111.32 * Math.cos(((a.latitude + b.latitude) / 2) * Math.PI / 180), (a.latitude - b.latitude) * 110.57);
/** Refroidissement éolien, par la formule d'Environnement Canada ; elle ne vaut que par temps de gel et avec du vent. */
export const windChill = (temperature, wind) => (temperature <= 0 && wind >= 5 ? 13.12 + 0.6215 * temperature - 11.37 * wind ** 0.16 + 0.3965 * temperature * wind ** 0.16 : null);
const coordinate = (text) => { const m = /^([\d.]+)([NSEWO])$/.exec(String(text ?? '')); return m ? Number(m[1]) * (/[SWO]/.test(m[2]) ? -1 : 1) : null; };

/** Ce que disent les données d'une ville, dans la langue en cours : { observed, bulletin }. */
export function readCity(feature, here, now = Date.now()) {
  const p = feature.properties ?? {}, c = p.currentConditions ?? {}, lang = getLang() === 'en' ? 'en' : 'fr';
  const said = (x) => x?.[lang] ?? x?.en ?? x?.fr ?? null, value = (x) => number(said(x?.value));
  const at = Date.parse(said(c.timestamp) ?? '') || null, temperature = value(c.temperature), latitude = coordinate(said(c.station?.lat)), longitude = coordinate(said(c.station?.lon));
  const km = latitude !== null && longitude !== null ? distance(here, { latitude, longitude }) : distance(here, { longitude: feature.geometry.coordinates[0], latitude: feature.geometry.coordinates[1] });
  const wind = value(c.wind?.speed), humidex = value(c.humidex);
  const observed = temperature === null || !at || now - at > OLD || km > FAR ? null : {
    at, station: String(said(c.station?.value) ?? '').slice(0, 80), km: Math.round(km), temperature,
    // Au Canada, le ressenti est le refroidissement éolien ou l'humidex ; sans l'un ni l'autre, c'est la température.
    apparent: windChill(temperature, wind) ?? (humidex !== null && humidex > temperature ? humidex : temperature), humidity: value(c.relativeHumidity),
    windSpeed: wind, windGusts: value(c.wind?.gust), windDirection: value(c.wind?.bearing),
    condition: String(said(c.condition) ?? '').slice(0, 80), code: CODES[c.iconCode?.value] ?? null };
  const periods = (p.forecastGroup?.forecasts ?? []).slice(0, 14).map((f) => ({ title: String(said(f.period?.textForecastName) ?? '').slice(0, 60), text: String(said(f.textSummary) ?? '').slice(0, 600) })).filter((x) => x.title && x.text);
  const bulletin = periods.length ? { city: String(said(p.name) ?? '').slice(0, 80), at: Date.parse(said(p.forecastGroup?.timestamp) ?? '') || null, normals: String(said(p.forecastGroup?.regionalNormals?.textSummary) ?? '').slice(0, 200), periods, link: String(said(p.url) ?? '').slice(0, 300) } : null;
  return { observed, bulletin, km };
}

/** Conditions mesurées et bulletin les plus proches d'un lieu : { observed, bulletin }, chacun nul s'il n'y en a pas. */
export async function cityWeather(latitude, longitude) {
  const here = { latitude, longitude }, key = `${latitude.toFixed(2)}|${longitude.toFixed(2)}|${getLang()}`;
  const known = cities.get(key, KNOWN_MS);
  if (known) return known;
  // De près d'abord : chaque ville pèse trente kilo-octets.
  const around = async (d, limit) => {
    const url = new URL(CITIES);
    url.search = new URLSearchParams({ f: 'json', limit: String(limit), bbox: [longitude - d * 1.4, latitude - d, longitude + d * 1.4, latitude + d].map((n) => n.toFixed(3)).join(',') });
    return ((await fetchJSON(url, {}, 6000, false)).features ?? []).filter((x) => x.geometry?.coordinates);
  };
  let features;
  try {
    features = await around(0.1, 12);
    if (!features.some((x) => readCity(x, here).observed)) features = [...features, ...await around(0.4, 12)];
  } catch {
    const old = cities.get(key, KEPT_MS);
    return old ? { ...old, observed: old.observed && Date.now() - old.observed.at < OLD ? old.observed : null } : { observed: null, bulletin: null };
  }
  const read = features.map((f) => ({ ...readCity(f, here), far: distance(here, { longitude: f.geometry.coordinates[0], latitude: f.geometry.coordinates[1] }) })).sort((a, b) => a.far - b.far);
  // Le bulletin est celui de la ville la plus proche ; la mesure, celle de la station la plus proche.
  const observed = read.filter((x) => x.observed).sort((a, b) => a.observed.km - b.observed.km || b.observed.at - a.observed.at)[0]?.observed ?? null;
  return cities.set(key, { observed, bulletin: read.find((x) => x.bulletin && x.far < 60)?.bulletin ?? null });
}
