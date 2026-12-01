// Prévisions de relève : l'Institut météorologique de Norvège (Yr), sans clé, pour le monde entier. Il ne sert que lorsque
// le service habituel ne répond pas : il ne donne ni la probabilité de précipitations, ni l'indice UV, ni le fuseau horaire.
import { UserError, fetchJSON, OWN_NAME } from './util.js';
import { dayIn } from '../public/shared.js';

// Symboles de Yr -> codes météo de l'OMM.
const CODES = { clearsky: 0, fair: 1, partlycloudy: 2, cloudy: 3, fog: 45, lightrain: 61, rain: 63, heavyrain: 65, lightrainshowers: 80, rainshowers: 81, heavyrainshowers: 82,
  lightsnow: 71, snow: 73, heavysnow: 75, lightsnowshowers: 85, snowshowers: 85, heavysnowshowers: 86, lightsleet: 68, sleet: 68, heavysleet: 69, lightsleetshowers: 68, sleetshowers: 68, heavysleetshowers: 69 };
export function codeOf(symbol) {
  const base = String(symbol ?? '').replace(/_(day|night|polartwilight)$/, '');
  return /andthunder$/.test(base) ? 95 : CODES[base] ?? 3;
}

/** Température ressentie : refroidissement éolien par temps froid, humidex par temps chaud (formules d'Environnement Canada). */
export function feelsLike(temperature, humidity, wind) {
  if (temperature <= 10 && wind >= 5) { const v = wind ** 0.16; return Math.min(temperature, 13.12 + 0.6215 * temperature - 11.37 * v + 0.3965 * temperature * v); }
  if (temperature >= 20 && humidity > 0) {
    const a = Math.log(humidity / 100) + (17.625 * temperature) / (243.04 + temperature), dew = (243.04 * a) / (17.625 - a);
    return Math.max(temperature, temperature + (5 / 9) * (6.11 * Math.exp(5417.753 * (1 / 273.16 - 1 / (273.15 + dew))) - 10));
  }
  return temperature;
}

/** Lever et coucher du soleil du jour d'un instant (à une ou deux minutes près), ou null aux pôles quand il n'y en a pas. */
export function sunTimes(ms, latitude, longitude) {
  const rad = Math.PI / 180, n = Math.round(ms / 864e5 - 0.0009 - (10957.5 - longitude / 360)), noon = n + 0.0009 - longitude / 360;
  const M = (357.5291 + 0.98560028 * noon) % 360, C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  const L = (M + C + 180 + 102.9372) % 360, transit = noon + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad);
  const sinD = Math.sin(L * rad) * Math.sin(23.44 * rad), cosD = Math.cos(Math.asin(sinD));
  const cosH = (Math.sin(-0.833 * rad) - Math.sin(latitude * rad) * sinD) / (Math.cos(latitude * rad) * cosD);
  if (Math.abs(cosH) > 1) return { sunrise: null, sunset: null };
  const half = Math.acos(cosH) / rad / 360, at = (days) => Math.round((days + 10957.5) * 864e5);
  return { sunrise: at(transit - half), sunset: at(transit + half) };
}

/** Prévisions au format de lib/weather.js (unités métriques) : { temperature…, hours, days }. */
export async function fetchMetNo(latitude, longitude, timeZone) {
  const place = `lat=${Number(latitude).toFixed(3)}&lon=${Number(longitude).toFixed(3)}`;
  const data = await fetchJSON(`https://api.met.no/weatherapi/locationforecast/2.0/complete?${place}`, { 'User-Agent': OWN_NAME });
  const series = data.properties?.timeseries;
  if (!Array.isArray(series) || !series.length) throw new UserError('Réponse météo inattendue');
  const now = Date.now(), kmh = (ms) => (Number.isFinite(ms) ? ms * 3.6 : null);
  const points = series.map((p) => {
    const d = p.data?.instant?.details ?? {}, time = Date.parse(p.time), block = p.data?.next_1_hours ?? p.data?.next_6_hours ?? null;
    const code = codeOf(block?.summary?.symbol_code), water = block?.details?.precipitation_amount ?? 0, snowy = [71, 73, 75, 85, 86].includes(code);
    const { sunrise, sunset } = sunTimes(time, latitude, longitude);
    return { time, hourly: Boolean(p.data?.next_1_hours), temperature: d.air_temperature, humidity: d.relative_humidity, wind: kmh(d.wind_speed), gusts: kmh(d.wind_speed_of_gust), direction: d.wind_from_direction ?? null,
      code, water, snow: snowy ? water * 0.7 : 0, rain: snowy ? 0 : water, block, isDay: sunrise ? time >= sunrise && time < sunset : true };
  }).filter((p) => p.time && Number.isFinite(p.temperature) && p.block);
  if (!points.length) throw new UserError('Réponse météo inattendue');
  const current = points.filter((p) => p.time <= now).at(-1) ?? points[0];
  const hours = points.filter((p) => p.hourly && p.time > now - 3600e3).slice(0, 26)
    .map((p) => ({ time: p.time, temperature: p.temperature, code: p.code, isDay: p.isDay, pop: 0, water: p.water, snow: p.snow, uv: null }));
  const byDay = new Map();
  for (const p of points) { const key = dayIn(p.time, timeZone); if (!byDay.has(key)) byDay.set(key, []); byDay.get(key).push(p); }
  const days = [...byDay.values()].map((list) => {
    const six = list.flatMap((p) => [p.temperature, p.hourly ? null : p.block.details?.air_temperature_max, p.hourly ? null : p.block.details?.air_temperature_min]).filter(Number.isFinite);
    // Le temps du jour : le plus marquant entre le lever et le coucher (une tempête compte plus qu'une éclaircie).
    const lit = list.filter((p) => p.isDay), codes = (lit.length ? lit : list).map((p) => p.code), middle = list[Math.floor(list.length / 2)];
    return { date: list[0].time, code: Math.max(...codes), low: Math.min(...six), high: Math.max(...six), pop: 0, rain: list.reduce((n, p) => n + p.rain, 0), snow: list.reduce((n, p) => n + p.snow, 0),
      gusts: Math.max(...list.map((p) => p.gusts ?? 0)) || null, uv: null, ...sunTimes(middle.time, latitude, longitude), points: list.length };
  }).filter((d, i) => i === 0 || d.points >= 4).slice(0, 10);   // le dernier jour, incomplet, ne dit rien de juste
  return { temperature: current.temperature, apparent: feelsLike(current.temperature, current.humidity, current.wind ?? 0), humidity: Math.round(current.humidity), windSpeed: current.wind ?? 0, windGusts: current.gusts,
    windDirection: current.direction, code: current.code, isDay: current.isDay, hours, days };
}
