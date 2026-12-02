// Météo : prévisions et qualité de l'air d'Open-Meteo (sans clé), l'Institut météorologique de Norvège en relève ;
// alertes, radar, mesures et bulletin d'Environnement Canada.
import { UserError, fetchJSON, fetchText, settle, Cache } from './util.js';
import { inCanada } from './places.js';
import { fetchMetNo } from './metno.js';
import { cityWeather } from './eccc.js';
import { getLang } from '../public/i18n.js';
import { ALERT_COLORS, dayIn } from '../public/shared.js';

// --- Alertes ---
const lastAlerts = new Cache(200);   // dernières alertes connues de chaque endroit
const KEPT = 2 * 3600e3;
const TYPES = ['warning', 'watch', 'advisory', 'statement'];
// Une alerte sans couleur : un bulletin est gris ; pour les autres, son type en donne une idée.
const COLOR_OF_TYPE = { warning: 'red', watch: 'orange', advisory: 'yellow', statement: 'grey' };

/**
 * Alertes en vigueur pour un point, d'après Environnement et Changement climatique Canada (API GeoMet). Les prévisions
 * n'attendent pas ce service : s'il tarde ou ne répond pas, les dernières alertes connues restent jusqu'à leur fin.
 */
async function fetchAlerts(latitude, longitude) {
  if (!inCanada(latitude, longitude)) return [];   // le service ne couvre rien d'autre : ailleurs, il n'est pas interrogé
  const fr = getLang() === 'fr', d = 0.02;
  const url = new URL('https://api.weather.gc.ca/collections/weather-alerts/items');
  url.search = new URLSearchParams({ f: 'json', limit: '20',
    bbox: [longitude - d, latitude - d, longitude + d, latitude + d].map((n) => n.toFixed(4)).join(',') });
  const key = `${getLang()}|${url.searchParams.get('bbox')}`;
  let data;
  try { data = await fetchJSON(url, {}, 5000, false); } catch { return (lastAlerts.get(key, KEPT) ?? []).filter((a) => !a.until || a.until > Date.now()); }
  const alerts = new Map(), now = Date.now();
  const said = (p, name) => String((fr ? p[`${name}_fr`] : p[`${name}_en`]) ?? p[`${name}_en`] ?? p[`${name}_fr`] ?? '').trim();
  for (const feature of data.features ?? []) {
    const p = feature.properties ?? {};
    const expires = Date.parse(p.expiration_datetime ?? '') || null, name = said(p, 'alert_name');
    if (!name || (expires && expires < now) || /ended|terminé/i.test(`${p.status_en} ${p.status_fr}`)) continue;
    const text = said(p, 'alert_text'), type = TYPES.includes(p.alert_type) ? p.alert_type : 'statement';
    const given = String(p.risk_colour_en ?? '').toLowerCase(), color = ALERT_COLORS.includes(given) ? given : COLOR_OF_TYPE[type];
    const alert = { type, color, name: name.charAt(0).toUpperCase() + name.slice(1), summary: text.split(/\n\s*\n/)[0].slice(0, 300), text: text.slice(0, 2500),
      impact: said(p, 'impact'), confidence: said(p, 'confidence'), until: Date.parse(p.event_end_datetime ?? '') || expires };
    // Deux zones voisines peuvent porter la même alerte : on garde la plus grave.
    const known = alerts.get(name);
    if (!known || ALERT_COLORS.indexOf(color) < ALERT_COLORS.indexOf(known.color)) alerts.set(name, alert);
  }
  // Les plus graves d'abord.
  const rank = (a) => ALERT_COLORS.indexOf(a.color) * 10 + TYPES.indexOf(a.type);
  return lastAlerts.set(key, [...alerts.values()].sort((x, y) => rank(x) - rank(y)));
}

// --- Qualité de l'air ---
const airs = new Cache(200);
/** Indice de la qualité de l'air (échelle américaine, 0 à 500), ou null. La météo n'attend pas ce service s'il tarde. */
async function fetchAir(latitude, longitude) {
  const url = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
  url.search = new URLSearchParams({ latitude, longitude, current: 'us_aqi', timezone: 'auto' });
  const known = airs.get(url.search, 30 * 60e3);
  if (known !== undefined) return known;
  try {
    const value = (await fetchJSON(url, {}, 5000, false)).current?.us_aqi;
    return airs.set(url.search, Number.isFinite(value) ? Math.round(value) : null);
  } catch { return airs.get(url.search, 6 * 3600e3) ?? null; }
}

// --- Radar ---
const radars = new Cache(4);
const RADAR_STEP = 6 * 60e3, RADAR_FRAMES = 10;
/** Images radar de la dernière heure, au Canada : { layer, times } (instants, du plus ancien au plus récent). `cold` : il neige plutôt qu'il ne pleut. */
export async function radarFrames(cold) {
  const layer = cold ? 'RADAR_1KM_RSNO' : 'RADAR_1KM_RRAI';
  const known = radars.get(layer, 2 * 60e3);
  if (known) return known;
  const text = await fetchText(`https://geo.weather.gc.ca/geomet?service=WMS&version=1.3.0&request=GetCapabilities&layer=${layer}`);
  const latest = Date.parse(/<Dimension name="time"[^>]*default="([^"]+)"/.exec(text)?.[1] ?? '');
  if (!latest) throw new UserError('Radar indisponible pour le moment');
  return radars.set(layer, { layer, times: Array.from({ length: RADAR_FRAMES }, (_, i) => latest - (RADAR_FRAMES - 1 - i) * RADAR_STEP) });
}

// --- Les deux prochaines heures ---
const STEPS = 9, soons = new Cache(200);
/** Par quart d'heure : { time, water (mm), snow (cm), code }. */
const quarters = (m) => (m?.time ?? []).map((t, i) => ({ time: t * 1000, water: m.precipitation?.[i] ?? 0, snow: m.snowfall?.[i] ?? 0, code: m.weather_code?.[i] ?? 0 }));
/** Les prochains quarts d'heure d'un endroit, redemandés aux dix minutes (pour annoncer la pluie qui approche). */
export async function nowcast(latitude, longitude) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({ latitude, longitude, minutely_15: 'precipitation,snowfall,weather_code', forecast_minutely_15: String(STEPS), timeformat: 'unixtime', timezone: 'auto' });
  return soons.get(url.search, 10 * 60e3) ?? soons.set(url.search, quarters((await fetchJSON(url, {}, 8000, false)).minutely_15));
}

// --- Prévisions ---
const zones = new Cache(200);   // fuseau de chaque endroit, d'après la dernière réponse du service habituel
const number = (value) => (Number.isFinite(value) ? value : null);

// Codes météo de l'OMM où il tombe quelque chose.
const wet = (code) => code >= 51, snowy = (code) => [71, 73, 75, 77, 85, 86].includes(code);
/**
 * Code d'une journée. Celui du service est le plus grave de ses heures : trois gouttes au petit matin font une journée de bruine, et
 * un flocon une journée de neige sous la pluie. Sans quantité ni probabilité notables, c'est le ciel du jour qui compte ; avec
 * de la pluie et de la neige, les deux. `codes` : ceux de ses heures, de 7 h à 21 h ; quantités en mm et en cm.
 */
export function dayCode({ code, pop = 0, rain = 0, snow = 0 }, codes = []) {
  const rainy = rain >= 1, white = snow >= 0.5;
  if (rainy && white && code < 95) return 68;
  if (snowy(code) && rainy && !white) return rain >= 8 ? 65 : 61;
  if (!wet(code) || rainy || white || pop >= 40 || (code >= 95 && pop >= 20) || [56, 57, 66, 67].includes(code)) return code;
  const sky = codes.map((x) => (wet(x) ? 3 : x));
  if (!sky.length) return code;
  const counts = new Map();
  for (const x of sky) counts.set(x, (counts.get(x) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
}

/** Températures du modèle canadien (GEM), pour les mêmes heures et les mêmes jours, ou null s'il tarde ou ne répond pas. */
async function canadianModel(options, imperial) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({ latitude: options.latitude, longitude: options.longitude, models: 'gem_seamless', hourly: 'temperature_2m', daily: 'temperature_2m_max,temperature_2m_min',
    timezone: 'auto', timeformat: 'unixtime', forecast_days: '10', past_days: '1', ...(imperial ? { temperature_unit: 'fahrenheit' } : {}) });
  try {
    const r = await fetchJSON(url, {}, 6000, false), at = (group, name) => new Map((group?.time ?? []).map((t, i) => [t, group[name]?.[i]]));
    return { hours: at(r.hourly, 'temperature_2m'), highs: at(r.daily, 'temperature_2m_max'), lows: at(r.daily, 'temperature_2m_min') };
  } catch { return null; }
}
/** Moyenne de deux modèles ; l'un des deux, si l'autre n'a pas de valeur. */
const mean = (a, b) => (Number.isFinite(a) && Number.isFinite(b) ? (a + b) / 2 : Number.isFinite(a) ? a : b ?? a);

/** Prévisions d'Open-Meteo. Au Canada, les températures sont la moyenne de son modèle et du modèle canadien : elles se trompent moins à deux. */
async function openMeteo(options, imperial) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  const params = {
    latitude: options.latitude, longitude: options.longitude,
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,is_day',
    hourly: 'temperature_2m,weather_code,precipitation_probability,is_day,precipitation,snowfall,uv_index',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,rain_sum,showers_sum,snowfall_sum,wind_gusts_10m_max,uv_index_max,sunrise,sunset',
    minutely_15: 'precipitation,snowfall,weather_code', forecast_minutely_15: String(STEPS),
    timezone: 'auto', timeformat: 'unixtime', forecast_days: '10', past_days: '1',
  };
  if (imperial) Object.assign(params, { temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', precipitation_unit: 'inch' });
  url.search = new URLSearchParams(params);
  const [r, gem] = await Promise.all([fetchJSON(url), inCanada(Number(options.latitude), Number(options.longitude)) ? canadianModel(options, imperial) : null]);
  if (!r.current || !r.hourly || !r.daily) throw new UserError('Réponse météo inattendue');
  const list = (group, name) => group[name] ?? [], now = Date.now(), today = dayIn(now, r.timezone);
  const temperatureAt = (i) => mean(r.hourly.temperature_2m[i], gem?.hours.get(r.hourly.time[i]));
  const nearest = (ms) => { let best = -1; r.hourly.time.forEach((t, i) => { if (best < 0 || Math.abs(t * 1000 - ms) < Math.abs(r.hourly.time[best] * 1000 - ms)) best = i; }); return best >= 0 && Math.abs(r.hourly.time[best] * 1000 - ms) < 3600e3 ? temperatureAt(best) : null; };
  const mm = imperial ? 25.4 : 1, cm = imperial ? 2.54 : 1;
  const codesOf = (day) => r.hourly.time.map((t, i) => [t * 1000, r.hourly.weather_code?.[i]]).filter(([ms, code]) => Number.isFinite(code) && ms >= day + 7 * 3600e3 && ms < day + 21 * 3600e3).map(([, code]) => code);
  return {
    // Écart avec hier à la même heure, d'après les mêmes modèles.
    yesterday: (() => { const then = nearest(now - 864e5), present = nearest(now); return Number.isFinite(then) && Number.isFinite(present) ? Math.round((present - then) * 10) / 10 : null; })(),
    models: gem ? ['gem'] : [],
    timeZone: r.timezone, temperature: r.current.temperature_2m, apparent: r.current.apparent_temperature,
    humidity: Math.round(r.current.relative_humidity_2m), windSpeed: r.current.wind_speed_10m,
    windGusts: number(r.current.wind_gusts_10m), windDirection: number(r.current.wind_direction_10m),
    code: r.current.weather_code, isDay: r.current.is_day === 1, soon: quarters(r.minutely_15),
    hours: r.hourly.time.map((t, i) => ({
      time: t * 1000, temperature: temperatureAt(i), code: r.hourly.weather_code[i] ?? 0,
      isDay: (r.hourly.is_day[i] ?? 1) === 1, pop: r.hourly.precipitation_probability[i] ?? 0,
      // Quantité attendue dans l'heure : l'eau (neige fondue comprise), et la neige au sol.
      water: list(r.hourly, 'precipitation')[i] ?? 0, snow: list(r.hourly, 'snowfall')[i] ?? 0, uv: number(list(r.hourly, 'uv_index')[i]),
    })).filter((h) => h.temperature != null && h.time > now - 3600e3).slice(0, 26),
    days: r.daily.time.map((t, i) => ({
      date: t * 1000, low: mean(r.daily.temperature_2m_min[i], gem?.lows.get(t)), high: mean(r.daily.temperature_2m_max[i], gem?.highs.get(t)), pop: r.daily.precipitation_probability_max[i] ?? 0,
      rain: (list(r.daily, 'rain_sum')[i] ?? 0) + (list(r.daily, 'showers_sum')[i] ?? 0), snow: list(r.daily, 'snowfall_sum')[i] ?? 0,
      get code() { return dayCode({ code: r.daily.weather_code[i] ?? 0, pop: this.pop, rain: this.rain * mm, snow: this.snow * cm }, codesOf(this.date)); },
      gusts: number(list(r.daily, 'wind_gusts_10m_max')[i]), uv: number(list(r.daily, 'uv_index_max')[i]),
      sunrise: list(r.daily, 'sunrise')[i] ? r.daily.sunrise[i] * 1000 : null, sunset: list(r.daily, 'sunset')[i] ? r.daily.sunset[i] * 1000 : null,
    })).filter((d) => d.low != null && d.high != null && dayIn(d.date, r.timezone) >= today).map((d) => ({ ...d })),
  };
}

/** Les mêmes prévisions, de l'Institut norvégien : il prend la relève quand Open-Meteo ne répond pas. */
async function metNo(options, imperial) {
  const key = `${options.latitude}|${options.longitude}`, timeZone = zones.get(key, Infinity) ?? (process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone);
  const w = { timeZone, ...await fetchMetNo(Number(options.latitude), Number(options.longitude), timeZone), source: 'metno' };
  if (!imperial) return w;
  const f = (c) => (c * 9) / 5 + 32, mph = (v) => (v == null ? null : v / 1.609344), inches = (mm) => mm / 25.4, depth = (cm) => cm / 2.54;
  return { ...w, temperature: f(w.temperature), apparent: f(w.apparent), windSpeed: mph(w.windSpeed), windGusts: mph(w.windGusts),
    hours: w.hours.map((h) => ({ ...h, temperature: f(h.temperature), water: inches(h.water), snow: depth(h.snow) })),
    days: w.days.map((d) => ({ ...d, low: f(d.low), high: f(d.high), rain: inches(d.rain), snow: depth(d.snow), gusts: mph(d.gusts) })) };
}

/** Météo d'un lieu : prévisions, alertes, qualité de l'air, et au Canada ce que mesure la station la plus proche. */
async function placeWeather(place, options, imperial) {
  const at = { ...options, latitude: Number(place.latitude), longitude: Number(place.longitude) }, { latitude, longitude } = at, canadian = inCanada(latitude, longitude);
  const forecast = openMeteo(at, imperial).then((w) => { zones.set(`${latitude}|${longitude}`, w.timeZone); return w; },
    // Service surchargé ou injoignable : l'autre prend la relève. S'il ne répond pas non plus, c'est la première panne qui compte.
    (error) => metNo(at, imperial).catch(() => { throw error; }));
  const [w, alerts, air, city] = await Promise.all([forecast, options.showAlerts === false ? [] : fetchAlerts(latitude, longitude), options.showAir === false ? null : fetchAir(latitude, longitude),
    canadian ? cityWeather(latitude, longitude) : { observed: null, bulletin: null }]);
  const today = w.days[0], seen = options.observed === false ? null : city.observed, f = (c) => (imperial && c !== null ? (c * 9) / 5 + 32 : c), mph = (v) => (imperial && v !== null ? v / 1.609344 : v);
  const measured = seen ? { temperature: f(seen.temperature), apparent: f(seen.apparent), ...(seen.humidity !== null ? { humidity: Math.round(seen.humidity) } : {}), ...(seen.windSpeed !== null ? { windSpeed: mph(seen.windSpeed), windGusts: mph(seen.windGusts), windDirection: seen.windDirection } : {}),
    ...(seen.code !== null ? { code: seen.code } : {}), observed: { at: seen.at, station: seen.station, km: seen.km, condition: seen.condition } } : {};
  return { ...w, ...measured, uv: today?.uv ?? null, air, radar: canadian, bulletin: city.bulletin, sunrise: today?.sunrise ?? null, sunset: today?.sunset ?? null, alerts,
    temperatureUnit: imperial ? '°F' : '°C', windUnit: imperial ? 'mi/h' : 'km/h', waterUnit: imperial ? 'po' : 'mm', snowUnit: imperial ? 'po' : 'cm' };
}
/** Météo d'une section : son lieu, et les autres lieux de la carte. */
export async function fetchWeather(options, units) {
  const imperial = units === 'imperial', sourceErrors = {}, places = [];
  const [weather, others] = await Promise.all([placeWeather(options, options, imperial), settle(options.places ?? [], (place) => placeWeather(place, options, imperial))]);
  for (const r of others) if (r.error) sourceErrors[r.item.id] = r.error; else places.push({ id: r.item.id, name: r.item.name, weather: r.value });
  return { weather, places, sourceErrors };
}
