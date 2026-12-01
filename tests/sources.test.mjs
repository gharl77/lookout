// Sources de données autres que les fils : météo, pointages, trajets, bourse, sorties, YouTube, Google. Le réseau est
// remplacé : chaque test dit ce que le service répond, et vérifie ce qui lui est demandé.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fetchWeather, searchPlaces } from '../lib/weather.js';
import { fetchSports, fetchTeams, searchAPISportsLeagues } from '../lib/sports.js';
import { fetchStandings } from '../lib/standings.js';
import { fetchCommute, initGeocodeCache } from '../lib/commute.js';
import { fetchStocks, searchSymbols } from '../lib/stocks.js';
import { fetchReleases } from '../lib/releases.js';
import { resolveChannel } from '../lib/youtube.js';
import * as google from '../lib/google.js';
import { setLangProvider } from '../public/i18n.js';

/** Règles : [motif de l'adresse, réponse] ; la première qui correspond répond. Renvoie la liste de ce qui est demandé. */
function network(t, rules) {
  const real = globalThis.fetch, asked = [];
  globalThis.fetch = async (input, options = {}) => {
    const url = String(input);
    asked.push({ url, headers: options.headers ?? {}, body: String(options.body ?? '') });
    for (const [pattern, answer] of rules) {
      if (!pattern.test(url)) continue;
      const out = typeof answer === 'function' ? await answer(url, options) : answer;
      return out instanceof Response ? out : new Response(typeof out === 'string' ? out : JSON.stringify(out));
    }
    return new Response('{}', { status: 404 });
  };
  t.after(() => { globalThis.fetch = real; });
  return asked;
}
const status = (code) => () => new Response('', { status: code });
const english = (t) => { setLangProvider(() => 'en'); t.after(() => setLangProvider(() => 'fr')); };
const HOUR = 3600e3, DAY = 24 * HOUR;

// --- Météo ---

const hours = (n) => Array.from({ length: n }, (_, i) => Math.floor((Date.now() + (i - 2) * HOUR) / 1000));
const forecast = { timezone: 'America/Toronto',
  current: { temperature_2m: -3.4, apparent_temperature: -9, relative_humidity_2m: 71.6, weather_code: 71, wind_speed_10m: 22, is_day: 0 },
  hourly: { time: hours(40), temperature_2m: hours(40).map((_, i) => (i === 5 ? null : i)), weather_code: hours(40).map(() => 3), precipitation_probability: hours(40).map(() => 30), is_day: hours(40).map(() => 1) },
  daily: { time: [0, 1, 2].map((d) => Math.floor(Date.now() / 1000) + d * 86400), weather_code: [71, 3, 0], temperature_2m_max: [-1, 2, null], temperature_2m_min: [-8, -5, -4], precipitation_probability_max: [80, null, 10], sunrise: [1796040000], sunset: [1796073000] } };
const alert = (name, extra = {}) => ({ properties: { alert_type: 'advisory', alert_name_fr: name, alert_name_en: `${name} (en)`, alert_text_fr: `${name}.\n\nSuite.`, status_fr: 'en vigueur', status_en: 'issued',
  expiration_datetime: new Date(Date.now() + 5 * HOUR).toISOString(), ...extra } });
const MONTREAL = { latitude: 45.5, longitude: -73.57 };

test('météo : conditions, heures et jours utiles seulement ; unités', async (t) => {
  const asked = network(t, [[/open-meteo/, forecast], [/weather\.gc\.ca/, { features: [] }]]);
  const { weather } = await fetchWeather(MONTREAL, 'metric');
  assert.deepEqual([weather.temperature, weather.humidity, weather.isDay, weather.windUnit, weather.sunset], [-3.4, 72, false, 'km/h', 1796073000e3]);
  assert.ok(weather.hours.every((h) => h.time > Date.now() - HOUR && h.temperature !== null));
  assert.ok(weather.hours.length <= 26);
  assert.deepEqual(weather.days.map((d) => [d.low, d.high, d.pop]), [[-8, -1, 80], [-5, 2, 0]], 'un jour incomplet est omis');
  await fetchWeather(MONTREAL, 'imperial');
  assert.match(asked.filter((x) => x.url.includes('open-meteo')).at(-1).url, /temperature_unit=fahrenheit/);
  globalThis.fetch = async () => new Response('{"current":null}');
  await assert.rejects(fetchWeather({ ...MONTREAL, showAlerts: false }, 'metric'), /inattendue/);
});

test('alertes météo : au Canada seulement, les plus graves d’abord, sans celles qui sont finies', async (t) => {
  const asked = network(t, [[/open-meteo/, forecast], [/weather\.gc\.ca/, { features: [alert('smog'), alert('tempête hivernale', { alert_type: 'warning' }), alert('tempête hivernale', { alert_type: 'warning' }),
    alert('pluie', { expiration_datetime: new Date(Date.now() - HOUR).toISOString() }), alert('vent', { status_fr: 'terminé' }), alert('autre', { alert_type: 'inconnu' })] }]]);
  const place = { latitude: 46.1, longitude: -71.2 }, { weather } = await fetchWeather(place, 'metric');
  assert.deepEqual(weather.alerts.map((a) => [a.type, a.name]), [['warning', 'Tempête hivernale'], ['advisory', 'Smog'], ['statement', 'Autre']]);
  assert.equal(weather.alerts[0].summary, 'tempête hivernale.');
  english(t);
  assert.equal((await fetchWeather(place, 'metric')).weather.alerts[1].name, 'Smog (en)');
  asked.length = 0;
  assert.deepEqual((await fetchWeather({ latitude: 48.85, longitude: 2.35 }, 'metric')).weather.alerts, []);
  assert.ok(asked.every((x) => !x.url.includes('weather.gc.ca')), 'Paris : le service canadien n’est pas interrogé');
  await fetchWeather({ ...place, showAlerts: false }, 'metric');
  assert.ok(asked.every((x) => !x.url.includes('weather.gc.ca')));
});

test('alertes météo : pendant une panne du service, les dernières connues restent, une seule demande est faite', async (t) => {
  let broken = false;
  const soon = alert('brève', { event_end_datetime: new Date(Date.now() + 40).toISOString() });
  const asked = network(t, [[/open-meteo/, forecast], [/weather\.gc\.ca/, () => (broken ? new Response('', { status: 503 }) : { features: [alert('verglas', { alert_type: 'warning' }), soon] })]]);
  const place = { latitude: 47.2, longitude: -70.3 };
  assert.equal((await fetchWeather(place, 'metric')).weather.alerts.length, 2);
  broken = true;
  asked.length = 0;
  await new Promise((resolve) => setTimeout(resolve, 60));
  const start = Date.now();
  assert.deepEqual((await fetchWeather(place, 'metric')).weather.alerts.map((a) => a.name), ['Verglas'], 'celle qui est finie disparaît');
  assert.ok(Date.now() - start < 500, 'pas de second essai');
  assert.equal(asked.filter((x) => x.url.includes('weather.gc.ca')).length, 1);
});

test('recherche de lieux : dans la langue de l’interface', async (t) => {
  const asked = network(t, [[/geocoding/, { results: [{ id: 1, latitude: 46.8, longitude: -71.2, name: 'Québec', admin1: 'Québec', country: 'Canada' }] }]]);
  assert.deepEqual((await searchPlaces('Québec'))[0], { id: 1, latitude: 46.8, longitude: -71.2, label: 'Québec, Québec, Canada', shortLabel: 'Québec, Québec' });
  english(t);
  await searchPlaces('Quebec');
  assert.deepEqual(asked.map((x) => new URL(x.url).searchParams.get('language')), ['fr', 'en']);
});

// --- Pointages ---

const side = (homeAway, abbreviation, score, winner) => ({ homeAway, score, winner, team: { abbreviation, shortDisplayName: abbreviation } });
const game = (id, date, state, shortDetail, extra = {}) => ({ id, date: new Date(date).toISOString(), status: { type: { state, shortDetail, completed: state === 'post', ...extra } },
  competitions: [{ competitors: [side('home', 'MTL', '3', true), side('away', 'TOR', '2', false)] }], links: [{ href: `https://espn.test/${id}` }] });
const dayOf = (url) => /dates=(\d{4})(\d{2})(\d{2})/.exec(url).slice(1).map(Number);
const noon = (url) => { const [y, m, d] = dayOf(url); return new Date(y, m - 1, d, 12).getTime(); };
const espn = (id, path, extra = {}) => ({ id, name: id, path, provider: 'espn', enabled: true, teams: [], ...extra });
const ESPN_DAY = /scoreboard\?dates=/;

test('pointages ESPN : états, prolongation, jours demandés', async (t) => {
  const today = new Date().setHours(0, 0, 0, 0);
  network(t, [[ESPN_DAY, (url) => { const at = noon(url); return { events: at < today ? [game('h', at, 'post', 'Final/SO'), game('i', at, 'post', 'Postponed', { completed: false })] : at < today + DAY ? [game('a', at, 'in', '2e 10:00')] : [game('d', at, 'pre', '19 h')] }; }]]);
  const { games } = await fetchSports({ leagues: [espn('nhl', 'hockey/nhl')], showYesterday: true, showUpcoming: true });
  assert.deepEqual(games.map((g) => [g.state, g.detail]), [['final', 'Final (TB)'], ['other', 'Remis'], ['live', '2e 10:00'], ['scheduled', '19 h']]);
  assert.deepEqual([games[0].home.score, games[0].home.isWinner, games[0].away.id, games[0].link], ['3', true, 'TOR', 'https://espn.test/h']);
  assert.equal((await fetchSports({ leagues: [espn('nhl', 'hockey/nhl')], showYesterday: false, showUpcoming: false })).games.length, 1);
  await assert.rejects(fetchSports({ leagues: [] }), /Aucune ligue/);
  await assert.rejects(fetchSports({ leagues: [espn('x', 'hockey')] }), /Chemin de ligue invalide/);
});

test('pointages ESPN : l’état d’un match est dit dans la langue de l’interface', async (t) => {
  let text = '';
  network(t, [[ESPN_DAY, (url) => ({ events: [game('1', noon(url), 'in', text)] })]]);
  const detail = async (path) => (await fetchSports({ leagues: [espn('x', path)] }, { fresh: true })).games[0].detail;
  for (const [path, said, french] of [['hockey/nhl', '7:53 - 1st', '7:53 - 1re'], ['hockey/nhl', 'End of 2nd', 'Fin 2e'], ['hockey/nhl', '3:10 - OT', '3:10 - Prol.'], ['hockey/nhl', '0:00 - 2OT', '0:00 - 2e prol.'], ['hockey/nhl', 'SO', 'TB'],
    ['football/nfl', '2:00 - 1st', '2:00 - 1er'], ['basketball/nba', 'Halftime', 'Mi-temps'], ['baseball/mlb', 'Top 1st', 'Haut 1re'], ['baseball/mlb', 'Bot 7th', 'Bas 7e'], ['baseball/mlb', 'Rain Delay, Mid 5th', 'Retard (pluie), Milieu 5e'], ['soccer/eng.1', 'HT', 'Mi-temps'], ['soccer/eng.1', "45'+2'", "45'+2'"]]) {
    text = said;
    assert.equal(await detail(path), french, said);
  }
  english(t);
  text = '7:53 - 1st';
  assert.equal(await detail('hockey/nhl'), '7:53 - 1st');
});

test('pointages ESPN : hier terminé, demain et les classements ne sont pas redemandés à chaque fois', async (t) => {
  let late = true;
  const standings = { children: [{ name: 'Eastern Conference', standings: { entries: [{ team: { abbreviation: 'MTL', shortDisplayName: 'Canadiens' }, stats: [{ name: 'points', displayValue: '30' }, { name: 'gamesPlayed', value: 22 }, { name: 'overall', displayValue: '14-6-2, 30 PTS' }] }, { team: { abbreviation: 'TOR' }, stats: [] }] } }] };
  const asked = network(t, [[ESPN_DAY, (url) => ({ events: [game(String(noon(url)), noon(url), noon(url) < new Date().setHours(0, 0, 0, 0) && late ? 'in' : 'post', 'x')] })], [/standings/, standings]]);
  const options = { leagues: [espn('nhl', 'hockey/ahl', { teams: [{ id: 'MTL' }] })], showYesterday: true, showUpcoming: true };
  const run = async (extra) => { asked.length = 0; const r = await fetchSports(options, extra); return { ...r, days: asked.filter((x) => ESPN_DAY.test(x.url)).length, tables: asked.filter((x) => /standings/.test(x.url)).length }; };
  const first = await run();
  assert.deepEqual([first.days, first.tables], [3, 1]);
  assert.deepEqual([first.standings[0].group, first.standings[0].record, first.standings[0].points, first.standings.length], ["Association de l'Est", '14-6-2', 30, 1]);
  assert.deepEqual([(await run()).days, asked.length], [2, 2], 'un match d’hier n’est pas fini : sa journée est redemandée, comme celle d’aujourd’hui');
  late = false;
  await run();
  const settled = await run();
  assert.deepEqual([settled.days, settled.tables, settled.games.length, settled.standings.length], [1, 0, 3, 1]);
  const forced = await run({ fresh: true });
  assert.deepEqual([forced.days, forced.tables], [3, 1], 'demande explicite');
});

test('pointages : une ligue en échec n’empêche pas les autres ; toutes, si', async (t) => {
  network(t, [[/hockey\/nhl\/scoreboard/, (url) => ({ events: [game('1', noon(url), 'post', 'Final')] })]]);
  const { games, sourceErrors } = await fetchSports({ leagues: [espn('bon', 'hockey/nhl'), espn('mauvais', 'hockey/xyz'), espn('coupe', 'hockey/abc', { enabled: false })] });
  assert.deepEqual([games.length, Object.keys(sourceErrors)], [1, ['mauvais']]);
  await assert.rejects(fetchSports({ leagues: [espn('mauvais', 'hockey/xyz')] }), /introuvable ou indisponible/);
});

test('pointages HockeyTech : états, entracte, anglais quand le français est vide', async (t) => {
  const at = new Date(); at.setHours(12, 0, 0, 0);
  const row = (ID, GameStatus, extra = {}) => ({ ID, GameStatus, GameDateISO8601: at.toISOString(), HomeGoals: '4', VisitorGoals: '1', HomeCode: 'ROU', HomeID: '5', HomeNickname: 'Huskies', VisitorCode: 'VDO', VisitorID: '8', VisitorNickname: 'Foreurs', ...extra });
  const asked = network(t, [[/lang=fr/, { SiteKit: { Scorebar: [] } }], [/lang=en/, { SiteKit: { Scorebar: [row('1', '4', { GameStatusStringLong: 'Final OT' }), row('2', '2', { PeriodNameShort: '2', GameClock: '10:00' }), row('3', '3', { Intermission: '1', PeriodNameShort: '1' }), row('4', '1')] } }]]);
  const league = { id: 'q', name: 'LHJMQ', path: 'lhjmq', key: 'cle', provider: 'hockeytech', enabled: true, teams: [] }, { games } = await fetchSports({ leagues: [league] });
  assert.deepEqual(games.map((g) => [g.state, g.detail]), [['final', 'Final (Prol.)'], ['live', 'P2 10:00'], ['live', 'Entracte 1'], ['scheduled', '']]);
  assert.deepEqual([games[0].home.name, games[0].home.isWinner, games[0].link], ['Huskies', true, 'https://chl.ca/lhjmq/gamecentre/1/']);
  assert.equal(asked.length, 2);
  await assert.rejects(fetchSports({ leagues: [{ ...league, key: '' }] }), /HockeyTech manquant/);
});

test('API-Sports : clé exigée, erreurs du service lues dans la réponse, quota ménagé', async (t) => {
  const at = new Date(); at.setHours(12, 0, 0, 0);
  const asked = network(t, [[/v1\.hockey/, { errors: [], response: [{ id: 7, date: at.toISOString(), status: { short: 'AOT' }, league: { id: 57 }, scores: { home: 2, away: 3 }, teams: { home: { id: 1, name: 'Lions' }, away: { id: 2, name: 'Aigles' } } },
    { id: 8, date: at.toISOString(), status: { short: 'P2' }, league: { id: 99 }, teams: {} }] }], [/v1\.rugby/, { errors: { token: 'Clé inconnue' } }], [/v3\.football.*leagues/, { errors: [], response: [{ league: { id: 61, name: 'Ligue 1' }, country: { name: 'France' }, seasons: [{ year: 2025 }, { year: 2026, current: true }] }] }]]);
  const league = { id: 'l', name: 'SHL', path: 'hockey/57', provider: 'apisports', enabled: true, teams: [] };
  await assert.rejects(fetchSports({ leagues: [league] }), /Clé API-Sports manquante/);
  const { games } = await fetchSports({ leagues: [league], apiSportsKey: ' ma-cle ' });
  assert.deepEqual(games.map((g) => [g.state, g.detail, g.away.isWinner, g.home.abbreviation]), [['final', 'Final (Prol.)', true, 'LIO']]);
  assert.equal(asked[0].headers['x-apisports-key'], 'ma-cle');
  await fetchSports({ leagues: [league], apiSportsKey: 'ma-cle' }, { fresh: true });
  assert.equal(asked.length, 1, 'une seconde demande est servie de mémoire : le forfait gratuit est de 100 par jour');
  await assert.rejects(fetchSports({ leagues: [{ ...league, path: 'rugby/1' }], apiSportsKey: 'x' }), /Clé inconnue/);
  assert.deepEqual(await searchAPISportsLeagues('football', 'ligue', 'x'), [{ id: '61', name: 'Ligue 1', country: 'France', season: '2026' }]);
});

test('équipes d’une ligue : triées, sans les adversaires hors ligue', async (t) => {
  network(t, [[/espn\.com.*teams/, { sports: [{ leagues: [{ teams: [{ team: { abbreviation: 'TOR', displayName: 'Toronto' } }, { team: { abbreviation: 'MTL', displayName: 'Montréal', logos: [{ href: 'l.png' }] } }, { team: {} }] }] }] }],
    [/hockeytech/, { SiteKit: { Teamsbyseason: [{ id: '2', name: '- Invités -' }, { id: '1', name: ' Huskies ' }] } }]]);
  assert.deepEqual((await fetchTeams(espn('nhl', 'hockey/nhl'))).map((x) => x.name), ['Montréal', 'Toronto']);
  assert.deepEqual(await fetchTeams({ provider: 'hockeytech', path: 'lhjmq', key: 'k' }), [{ id: '1', name: 'Huskies', logo: null }]);
});

test('classements : un tableau indisponible laisse les meneurs et les équipes', async (t) => {
  const leaders = { leaders: { categories: [{ name: 'points', leaders: [{ displayValue: '40', athlete: { displayName: 'Une joueuse' }, team: { abbreviation: 'MTL' } }] }] } };
  network(t, [[/hockey\/nhl\/standings/, status(404)], [/hockey\/nhl\/leaders/, leaders], [/schedule/, { team: { displayName: 'Canadiens' }, events: [] }], [/nhl\/teams\/MTL$/, { team: { id: 10 } }]]);
  const options = { leagues: [espn('nhl', 'hockey/nhl', { teams: [{ id: 'MTL', name: 'MTL' }] }), espn('rien', 'hockey/xyz')] };
  const { tables, sourceErrors } = await fetchStandings(options, 5);
  assert.deepEqual([tables.length, tables[0].groups.length, tables[0].leaders[0].players[0].name, tables[0].teams[0].name], [1, 0, 'Une joueuse', 'Canadiens']);
  assert.deepEqual(Object.keys(sourceErrors).sort(), ['nhl', 'rien']);
  assert.ok(!('failure' in tables[0]));
});

// --- Trajets ---

test('trajets OSRM : adresses trouvées une fois, itinéraires de rechange, erreurs par trajet', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-trajets-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  initGeocodeCache(dir);
  const asked = network(t, [[/nominatim.*introuvable/, []], [/nominatim/, [{ lat: '45.5', lon: '-73.6' }]], [/route\/v1\/driving/, { routes: [{ duration: 1500, distance: 12000 }, { duration: 1700 }] }], [/routed-foot/, { routes: [] }]]);
  const route = (id, extra = {}) => ({ id, name: id, mode: 'driving', from: 'Chez moi', to: 'Bureau', enabled: true, ...extra });
  const { routes } = await fetchCommute({ provider: 'osrm', routes: [route('a'), route('b', { mode: 'walking' }), route('c', { mode: 'transit' }), route('d', { to: '' }), route('e', { to: 'introuvable' }), route('f', { enabled: false })] });
  assert.deepEqual(routes.map((r) => r.error && r.error.slice(0, 22)), [null, 'Aucun itinéraire trouv', 'Le transport en commun', 'Indiquez un départ et ', 'Adresse introuvable : ']);
  assert.deepEqual([routes[0].duration, routes[0].distance, routes[0].alternates], [1500, 12000, [{ name: '', duration: 1700 }]]);
  assert.equal(asked.filter((x) => /nominatim/.test(x.url)).length, 3, 'deux adresses et l’introuvable, une fois chacune');
  assert.match(asked[0].headers['User-Agent'], /^Lookout\//, 'Nominatim demande que l’application se nomme');
  assert.equal(fs.statSync(path.join(dir, 'geocode.json')).mode & 0o077, 0);
  await assert.rejects(fetchCommute({ provider: 'osrm', routes: [] }), /Aucun trajet/);
});

test('trajets TomTom : circulation signalée, clé refusée', async (t) => {
  initGeocodeCache(fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-trajets-')));
  let refused = false;
  const summary = (travelTimeInSeconds, trafficDelayInSeconds) => ({ summary: { travelTimeInSeconds, trafficDelayInSeconds, lengthInMeters: 9000 } });
  const asked = network(t, [[/tomtom.*geocode/, { results: [{ position: { lat: 45, lon: -73 } }] }], [/calculateRoute/, () => (refused ? new Response('', { status: 403 }) : { routes: [summary(2000, 30), summary(1800, 400)] })]]);
  const options = { provider: 'tomtom', tomtomKey: 'cle', routes: [{ id: 'a', name: 'a', mode: 'driving', from: 'x', to: 'y', enabled: true }] };
  const [route] = (await fetchCommute(options)).routes;
  assert.deepEqual([route.duration, route.notices, route.alternates[0].duration], [1800, ['Circulation : +7 min'], 2000]);
  english(t);
  await fetchCommute(options);
  assert.deepEqual(asked.filter((x) => /calculateRoute/.test(x.url)).map((x) => new URL(x.url).searchParams.get('language')), ['fr-FR', 'en-US']);
  setLangProvider(() => 'fr');
  refused = true;
  assert.equal((await fetchCommute(options)).routes[0].error, 'Clé TomTom refusée');
  assert.match((await fetchCommute({ ...options, tomtomKey: '' })).routes[0].error, /manquante|introuvable/);
});

test('trajets Home Assistant : minutes ou secondes, capteur indisponible, jeton refusé', async (t) => {
  const states = { 'sensor.a': { state: '25', attributes: { distance: 14.5, route: 'A-20' } }, 'sensor.b': { state: '900', attributes: { unit_of_measurement: 's' } }, 'sensor.c': { state: 'unavailable' } };
  const asked = network(t, [[/sensor\.d/, status(401)], [/api\/states\//, (url) => states[url.split('/').pop()] ?? new Response('', { status: 404 })]]);
  const route = (entity) => ({ id: entity, name: entity, entity, enabled: true });
  const { routes } = await fetchCommute({ provider: 'hass', hassURL: 'http://ha.local:8123/', hassToken: 'jeton', routes: ['sensor.a', 'sensor.b', 'sensor.c', 'sensor.d', 'sensor.e', 'pas une entité'].map(route) });
  assert.deepEqual(routes.slice(0, 2).map((r) => [r.duration, r.distance, r.via]), [[1500, 14500, 'A-20'], [900, 0, '']]);
  assert.deepEqual(routes.slice(2).map((r) => r.error.slice(0, 20)), ['Capteur indisponible', 'Jeton Home Assistant', 'Entité introuvable :', 'Indiquez l\'entité du']);
  assert.equal(asked[0].headers.Authorization, 'Bearer jeton');
});

// --- Bourse ---

test('bourse : variation, symbole invalide ou inconnu, service saturé', async (t) => {
  const chart = (meta) => ({ chart: { result: [{ meta }] } });
  const asked = network(t, [[/AAPL/, chart({ regularMarketPrice: 110, chartPreviousClose: 100, shortName: 'Apple', currency: 'USD', regularMarketTime: 1796000000 })], [/CADUSD%3DX/, chart({ regularMarketPrice: 0.71 })], [/VIDE/, chart({})], [/search/, { quotes: [{ symbol: 'SHOP.TO', shortname: 'Shopify', exchDisp: 'Toronto' }, { symbol: 'pas bon !' }] }]]);
  const item = (symbol, extra = {}) => ({ id: symbol, symbol, enabled: true, ...extra });
  const { quotes, sourceErrors } = await fetchStocks({ symbols: [item('aapl'), item('CADUSD=X', { name: 'Dollar' }), item('VIDE'), item('a b'), item('INCONNU'), item('XX', { enabled: false })] });
  assert.deepEqual(quotes.map((q) => [q.symbol, q.name, q.change, q.changePct && Math.round(q.changePct)]), [['AAPL', 'Apple', 10, 10], ['CADUSD=X', 'Dollar', null, null]]);
  assert.deepEqual(Object.entries(sourceErrors).map(([k, v]) => `${k} ${v.slice(0, 18)}`).sort(), ['INCONNU Symbole introuvabl', 'VIDE Aucun cours pour V', 'a b Symbole invalide :']);
  assert.match(asked[0].headers['User-Agent'], /^Lookout\//);
  await assert.rejects(fetchStocks({ symbols: [] }), /au moins un symbole/);
  assert.deepEqual(await searchSymbols('shop'), [{ symbol: 'SHOP.TO', name: 'Shopify', where: 'Toronto' }]);
  assert.deepEqual(await searchSymbols('s'), []);
});

// --- Sorties ---

test('sorties : premières de saison du pays, films avec une clé seulement', async (t) => {
  const at = (days) => new Date(Date.now() + days * DAY).toISOString();
  const show = (id, name, extra = {}) => ({ id, name, type: 'Scripted', url: `https://tvmaze.test/${id}`, weight: 80, network: { name: 'ICI', country: { code: 'CA' } }, ...extra });
  const episode = (s, extra = {}) => ({ number: 1, season: 2, airstamp: at(1), show: s, ...extra });
  const asked = network(t, [[/schedule\?country/, [episode(show(1, 'Nouvelle saison')), episode(show(1, 'Nouvelle saison')), episode(show(2, 'Suite'), { number: 4 }), episode(show(3, 'Bulletin', { type: 'News' })), episode(show(4, 'Ailleurs', { network: { country: { code: 'US' } } }))]],
    [/schedule\/web/, [episode(null, { show: undefined, _embedded: { show: show(5, 'En ligne', { network: null, webChannel: { name: 'Service', country: null } }) } }), episode(show(6, 'Peu connue', { network: null, weight: 10, webChannel: { name: 'Service', country: null } }))]],
    [/themoviedb.*now_playing/, { results: [{ id: 1, title: 'À l’affiche', release_date: at(-3).slice(0, 10), popularity: 5 }, { id: 2, title: 'Trop vieux', release_date: at(-90).slice(0, 10) }] }], [/themoviedb.*upcoming/, { results: [{ id: 3, title: 'Bientôt', release_date: at(3).slice(0, 10), poster_path: '/p.jpg' }, { id: 1, title: 'À l’affiche', release_date: at(-3).slice(0, 10) }] }]]);
  const series = await fetchReleases({ country: 'CA', days: 3, showSeries: true, showMovies: true });
  assert.deepEqual([series.releases.map((r) => r.title).sort(), series.needsKey], [['En ligne', 'Nouvelle saison'], true]);
  assert.ok(asked.every((x) => !x.url.includes('themoviedb')));
  const films = await fetchReleases({ country: 'CA', days: 7, showMovies: true, tmdbKey: 'courte' });
  assert.deepEqual(films.releases.map((r) => [r.title, r.image]), [['Bientôt', 'https://image.tmdb.org/t/p/w342/p.jpg'], ['À l’affiche', null]], 'à venir d’abord');
  assert.match(asked.at(-1).url, /api_key=courte/);
  const long = 'x'.repeat(80);
  await fetchReleases({ country: 'CA', showMovies: true, tmdbKey: long });
  assert.equal(asked.at(-1).headers.Authorization, `Bearer ${long}`, 'un jeton long ne va pas dans l’adresse');
  assert.ok(!asked.at(-1).url.includes(long));
  globalThis.fetch = async () => new Response('', { status: 401 });
  await assert.rejects(fetchReleases({ showMovies: true, tmdbKey: 'mauvaise' }), /Clé TMDB refusée/);
});

// --- YouTube et Google ---

const CHANNEL = 'UCLA_DiR1FfKNvjuUpBHmylQ';

test('YouTube : chaîne retrouvée par identifiant, adresse ou @nom', async (t) => {
  const asked = network(t, [[/feeds\/videos\.xml/, '<feed><title>NASA &amp; cie</title></feed>'], [/youtube\.com\/(@nasa|c\/nasa)$/, `<link rel="canonical" href="https://www.youtube.com/channel/${CHANNEL}"><meta property="og:title" content="NASA">`], [/@vide/, '<html></html>']]);
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL}`;
  assert.deepEqual(await resolveChannel(CHANNEL), { id: CHANNEL, name: 'NASA & cie', url });
  assert.deepEqual(await resolveChannel(`https://www.youtube.com/channel/${CHANNEL}/videos`), { id: CHANNEL, name: 'NASA & cie', url });
  for (const input of ['@nasa', 'nasa', 'https://m.youtube.com/c/nasa?x=1']) assert.deepEqual(await resolveChannel(input), { id: CHANNEL, name: 'NASA', url });
  assert.ok(asked.every((x) => x.url.startsWith('https://www.youtube.com/')), 'jamais une autre adresse que YouTube');
  await assert.rejects(resolveChannel('https://exemple.test/@nasa'), /pas une adresse YouTube/);
  await assert.rejects(resolveChannel('@vide'), /introuvable/);
  await assert.rejects(resolveChannel(''), /Entrez/);
});

test('Google : lecture seule demandée, abonnements page par page, connexion expirée reconnue', async (t) => {
  const url = new URL(google.authURL('client', 'https://lookout.test/retour', 'etat'));
  assert.deepEqual([url.searchParams.get('scope'), url.searchParams.get('access_type'), url.searchParams.get('state')], ['https://www.googleapis.com/auth/youtube.readonly', 'offline', 'etat']);
  let expired = false;
  const item = (id, title) => ({ snippet: { resourceId: { channelId: id }, title } });
  const asked = network(t, [[/oauth2.*token/, () => (expired ? new Response('{"error":"invalid_grant"}', { status: 400 }) : { access_token: 'court', refresh_token: 'long' })],
    [/pageToken=p2/, { items: [item('UC'.padEnd(24, 'b'), 'Deux'), item('autre chose', 'Non')] }], [/subscriptions/, { items: [item('UC'.padEnd(24, 'a'), 'Un')], nextPageToken: 'p2' }]]);
  assert.equal((await google.exchangeCode('c', 's', 'r', 'code')).refresh_token, 'long');
  assert.match(asked[0].body, /client_secret=s/, 'le secret voyage dans le corps');
  assert.ok(!asked[0].url.includes('client_secret'));
  assert.deepEqual((await google.listSubscriptions('court')).map((c) => c.name), ['Un', 'Deux']);
  expired = true;
  await assert.rejects(google.refreshAccess('c', 's', 'long'), (e) => e.expired === true);
});
