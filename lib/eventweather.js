// Météo aux rendez-vous : pour un rendez-vous des prochains jours qui a un lieu, la prévision à cet endroit et à cette heure.
// Réglage de la section Agenda, éteint au départ : le lieu des rendez-vous est alors cherché chez Open-Meteo et OpenStreetMap.
import { searchPlaces } from './places.js';
import { somewhere } from './leave.js';
import { fetchJSON } from './util.js';

const WAIT_MS = 1500;   // ce que l'agenda attend de la météo ; le reste arrive après
const AHEAD = 3 * 24 * 3600e3, MAX_PLACES = 6, FOUND_MS = 12 * 3600e3, MISSED_MS = 3600e3, FORECAST_MS = 30 * 60e3;
const places = new Map();      // lieu écrit -> { at, point } ; point nul : introuvable
const asking = new Map();      // lieu écrit -> recherche en cours
const forecasts = new Map();   // endroit arrondi -> { at, hours: Map(heure -> { code, temp, rain }) }

async function pointOf(location, now) {
  const key = location.trim().toLowerCase();
  const known = places.get(key);
  if (known && now - known.at < (known.point ? FOUND_MS : MISSED_MS)) return known.point;
  if (!asking.has(key)) asking.set(key, search(location, key, now).finally(() => asking.delete(key)));
  return asking.get(key);
}
async function search(location, key, now) {
  let point = null;
  try {
    const [found] = await searchPlaces(location, { address: true });
    if (found && Number.isFinite(found.latitude) && Number.isFinite(found.longitude)) point = { latitude: found.latitude, longitude: found.longitude };
  } catch { /* introuvable ou service muet : pas de météo pour ce rendez-vous */ }
  places.set(key, { at: now, point });
  if (places.size > 500) places.delete(places.keys().next().value);
  return point;
}

async function forecastAt(point, imperial, now) {
  const key = `${point.latitude.toFixed(2)},${point.longitude.toFixed(2)}|${imperial}`, known = forecasts.get(key);
  if (known && now - known.at < FORECAST_MS) return known.hours;
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({ latitude: point.latitude, longitude: point.longitude, hourly: 'temperature_2m,weather_code,precipitation_probability',
    timezone: 'auto', timeformat: 'unixtime', forecast_days: '5', ...(imperial ? { temperature_unit: 'fahrenheit' } : {}) });
  const r = await fetchJSON(url, {}, 8000, false), hourly = r.hourly ?? {}, hours = new Map();
  (hourly.time ?? []).forEach((time, i) => hours.set(time, { code: hourly.weather_code?.[i], temp: hourly.temperature_2m?.[i], rain: hourly.precipitation_probability?.[i] }));
  forecasts.set(key, { at: now, hours });
  if (forecasts.size > 100) forecasts.delete(forecasts.keys().next().value);
  return hours;
}

/**
 * Ajoute `weather` ({ code, temp, rain }) aux rendez-vous des trois prochains jours qui ont un lieu : le temps prévu à cet endroit, à l'heure du
 * rendez-vous. `imperial` : températures en °F. Un lieu introuvable, un service muet : le rendez-vous n'a pas de météo.
 * On n'attend pas plus que `wait` : renvoie alors { later }, la promesse du travail qui se poursuit sur ces mêmes rendez-vous ; sinon {}.
 */
export async function withWeather(events, { imperial = false, wait = WAIT_MS } = {}, now = Date.now()) {
  const soon = events.filter((e) => !e.allDay && !e.game && e.end > now && e.start - now < AHEAD && somewhere(e.location));
  const byPlace = new Map();
  for (const e of soon) { const key = e.location.trim().toLowerCase(); if (byPlace.has(key)) byPlace.get(key).push(e); else if (byPlace.size < MAX_PLACES) byPlace.set(key, [e]); }
  if (!byPlace.size) return {};
  let timer;
  const job = fill([...byPlace.values()], imperial, now).catch(() => {});
  const done = await Promise.race([job.then(() => true), new Promise((resolve) => { timer = setTimeout(resolve, wait, false); })]);
  clearTimeout(timer);
  return done ? {} : { later: job };
}

async function fill(groups, imperial, now) {
  // Un lieu après l'autre (OpenStreetMap demande au plus une demande par seconde), ceux qu'on connaît déjà d'abord.
  const known = (group) => Number(places.has(group[0].location.trim().toLowerCase()));
  for (const group of groups.sort((a, b) => known(b) - known(a))) {
    const point = await pointOf(group[0].location, now);
    if (!point) continue;
    let hours;
    try { hours = await forecastAt(point, imperial, now); } catch { continue; }
    const times = [...hours.keys()];
    for (const e of group) {
      const wanted = Math.max(e.start, now) / 1000, time = times.reduce((best, x) => (best === undefined || Math.abs(x - wanted) < Math.abs(best - wanted) ? x : best), undefined);
      const hour = time !== undefined && Math.abs(time - wanted) <= 3600 ? hours.get(time) : null;
      if (hour && Number.isFinite(hour.temp)) e.weather = { code: hour.code, temp: Math.round(hour.temp), rain: Number.isFinite(hour.rain) ? Math.round(hour.rain) : null };
    }
  }
}
