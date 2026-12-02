// Autour de chez soi : météo du Canada, routes, essence, heure de partir, LNH, bourse, séries, balados, agenda qu'on peut remplir.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readCity, distance, windChill } from '../lib/eccc.js';
import { dayCode } from '../lib/weather.js';
import { roadNotices } from '../lib/roads.js';
import { readStations, cents, fetchGas } from '../lib/gas.js';
import { somewhere } from '../lib/leave.js';
import { channels, goalsOf, isNHL, nhlCode } from '../lib/nhl.js';
import { pointsOf, sessionCurve, fetchStocks } from '../lib/stocks.js';
import { fetchReleases, searchShows } from '../lib/releases.js';
import { findPodcasts, discover } from '../lib/discover.js';
import { eventText, fold, addDavEvent, removeDavEvent } from '../lib/dav.js';
import { diffEvents, leaveEvents } from '../lib/notify.js';
import { shortTeam } from '../lib/standings.js';
import { newSection, league, calendarSource } from '../public/shared.js';
import { setLangProvider } from '../public/i18n.js';

const NOW = Date.UTC(2026, 11, 1, 23), json = (value) => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });
const inEnglish = (run) => { setLangProvider(() => 'en'); try { return run(); } finally { setLangProvider(() => 'fr'); } };
/** Remplace le réseau par ces réponses : [motif, réponse ou fonction de l'adresse]. Renvoie les adresses demandées. */
function web(t, answers) {
  const real = globalThis.fetch, asked = [];
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (input) => { const url = String(input); asked.push(url); const found = answers.find(([pattern]) => pattern.test(url)); if (!found) return new Response('', { status: 404 }); const value = typeof found[1] === 'function' ? found[1](new URL(url)) : found[1]; return value instanceof Response ? value : json(value); };
  return asked;
}

test('journée de pluie et de neige : les deux ; trois gouttes n’en font pas une journée de pluie', () => {
  assert.equal(dayCode({ code: 73, pop: 90, rain: 5, snow: 2.1 }), 68);
  assert.equal(dayCode({ code: 85, pop: 80, rain: 12, snow: 0.2 }), 65);   // un flocon sous la pluie
  assert.equal(dayCode({ code: 71, pop: 60, rain: 2, snow: 0 }), 61);
  assert.equal(dayCode({ code: 51, pop: 10, rain: 0.1, snow: 0 }, [3, 3, 51, 2]), 3);   // le ciel du jour
  assert.equal(dayCode({ code: 61, pop: 60, rain: 0.3, snow: 0 }, [3, 3]), 61);
  assert.equal(dayCode({ code: 95, pop: 70, rain: 8, snow: 0 }), 95);
  assert.equal(dayCode({ code: 66, pop: 10, rain: 0, snow: 0 }, [3]), 66);   // verglas : toujours dit
  assert.equal(dayCode({ code: 2 }, [2]), 2);
});

test('conditions mesurées et bulletin : la langue, la station, ce qui est trop vieux ou trop loin', () => {
  const here = { latitude: 45.5, longitude: -73.6 }, both = (fr, en) => ({ fr, en });
  const city = (more = {}) => ({ geometry: { coordinates: [-73.6, 45.5] }, properties: { name: both('Montréal', 'Montreal'), currentConditions: { timestamp: both('2026-12-01T22:00:00Z', '2026-12-01T22:00:00Z'), temperature: { value: both(-8, -8) }, wind: { speed: { value: both(20, 20) }, gust: { value: both(40, 40) } }, relativeHumidity: { value: both(62, 62) }, station: { value: both('Aéroport', 'Airport'), lat: both('45.47N', '45.47N'), lon: both('73.74O', '73.74W') }, condition: both('Neige', 'Snow'), iconCode: { value: 16 }, ...more },
    forecastGroup: { timestamp: both('2026-12-01T21:00:00Z'), forecasts: [{ period: { textForecastName: both('Ce soir et cette nuit', 'Tonight') }, textSummary: both('Neige. Minimum moins 10.', 'Snow. Low minus 10.') }] } } });
  const { observed, bulletin } = readCity(city(), here, NOW);
  assert.deepEqual([observed.temperature, observed.station, observed.km, observed.code, Math.round(observed.apparent)], [-8, 'Aéroport', 11, 71, Math.round(windChill(-8, 20))]);
  assert.deepEqual(bulletin.periods, [{ title: 'Ce soir et cette nuit', text: 'Neige. Minimum moins 10.' }]);
  assert.equal(inEnglish(() => readCity(city(), here, NOW).bulletin.periods[0].title), 'Tonight');
  assert.equal(readCity(city({ timestamp: { fr: '2026-12-01T20:00:00Z' } }), here, NOW).observed, null);   // trois heures
  assert.equal(readCity(city(), { latitude: 46.8, longitude: -71.2 }, NOW).observed, null);               // trop loin
  assert.equal(readCity(city({ temperature: {} }), here, NOW).observed, null);
  assert.equal(windChill(5, 30), null);
  assert.equal(Math.round(windChill(-20, 30)), -33);
  assert.equal(Math.round(distance({ latitude: 45.5, longitude: -73.6 }, { latitude: 46.8, longitude: -71.2 })), 234);
});

test('routes : ce qui est sur le trajet, pas ce qui le croise', async (t) => {
  const line = (points) => ({ type: 'LineString', coordinates: points }), path = [[-71.2, 46.8], [-71.1, 46.8], [-71.0, 46.8]], now = new Date().toISOString();
  web(t, [[/conditions_routieres/, { features: [
    { geometry: line([[-71.19, 46.8], [-71.05, 46.8]]), properties: { CodeEtatChaussee: 'E', DescriptionEtatChausseeFR: 'Enneigée', DescriptionEtatChausseeEN: 'Snow-covered', NomRoute: 'autoroute 20', CodeVisibilite: 'B', EnVigueurDepuis: now } },
    { geometry: line([[-71.19, 46.8], [-71.05, 46.8]]), properties: { CodeEtatChaussee: 'Ds', NomRoute: 'route 132', CodeVisibilite: 'B', EnVigueurDepuis: now } },
    { geometry: line([[-72.2, 46.8], [-72.1, 46.8]]), properties: { CodeEtatChaussee: 'G', DescriptionEtatChausseeFR: 'Glacée', NomRoute: 'ailleurs', EnVigueurDepuis: now } }] }],
  [/evenements/, { features: [{ geometry: { type: 'Point', coordinates: [-71.1, 46.8] }, properties: { entrave: 'Fermeture', localisation: 'Pont', cause: 'Accident' } }, { geometry: line([[-71.15, 46.79], [-71.15, 46.81]]), properties: { entrave: 'Fermeture', localisation: 'Viaduc qui passe au-dessus' } }, { geometry: { type: 'Point', coordinates: [-71.1, 46.8] }, properties: { entrave: 'Fermeture', cause: 'Fermeture hivernale' } }] }],
  [/chantiers/, { features: [{ geometry: { type: 'Point', coordinates: [-71.05, 46.8] }, properties: { entrave: '1 voie sur 2 fermée', entraveType: 'Majeure', localisation: 'Sortie 305', debut: '2026/01/01 00:00', fin: '2030/01/01 00:00' } }, { geometry: { type: 'Point', coordinates: [-71.05, 46.8] }, properties: { entrave: 'Accotement', entraveType: 'Mineure' } }] }]]);
  const notices = await roadNotices(path);
  assert.deepEqual(notices.map((x) => x.level), [3, 2, 1]);
  assert.match(notices[0].text, /^Fermeture — Pont — Accident$/);
  assert.match(notices[1].text, /^Autoroute 20 : enneigée \(1\d km\)$/);
  assert.match(notices[2].text, /Sortie 305/);
  assert.deepEqual(await roadNotices([[2.3, 48.8], [2.4, 48.9]]), []);   // hors du Québec : rien n'est demandé
  assert.deepEqual(await roadNotices([]), []);
});

test('essence : les prix déclarés, autour d’un lieu', async (t) => {
  assert.deepEqual(['142.9¢', '142,9 ¢', 'N/D', '5¢'].map(cents), [142.9, 142.9, null, null]);
  const station = (name, lon, lat, regular, more = {}) => ({ geometry: { coordinates: [lon, lat] }, properties: { Name: name, brand: name, Address: 'rue', Prices: [{ GasType: 'Régulier', Price: `${regular}¢`, ...more }, { GasType: 'Diesel', Price: '170.9¢' }] } });
  const list = { features: [station('Près', -73.57, 45.51, 144.9), station('Moins cher', -73.56, 45.52, 139.9), station('Loin', -72.5, 45.5, 100), station('Fermée', -73.57, 45.5, 1, { IsAvailable: false }), { properties: {} }] };
  assert.deepEqual(readStations(list).map((s) => [s.name, s.prices.regular ?? null]), [['Près', 144.9], ['Moins cher', 139.9], ['Loin', 100], ['Fermée', null]]);
  const asked = web(t, [[/regieessencequebec/, list]]), options = { ...newSection('gas').gas, latitude: 45.5, longitude: -73.57, radius: 5 };
  const { gas } = await fetchGas(options);
  assert.deepEqual([gas.stations.map((s) => s.name), gas.lowest, gas.average, gas.count], [['Moins cher', 'Près'], 139.9, 142.4, 2]);
  assert.deepEqual((await fetchGas({ ...options, sort: 'distance' })).gas.stations.map((s) => s.name), ['Près', 'Moins cher']);
  assert.equal(asked.length, 1, 'une seule liste pour tout le monde');
  assert.doesNotMatch(asked[0], /45\.|73\./, 'l’adresse ne sort pas du serveur');
  assert.equal((await fetchGas({ ...options, latitude: null })).gas.stations, null);
  await assert.rejects(fetchGas({ ...options, latitude: 48.8, longitude: 2.3 }), /Québec/);
});

test('un lieu où l’on se rend ; l’heure de partir n’est dite qu’une fois', () => {
  assert.deepEqual(['123 rue Principale, Lévis', 'Clinique dentaire Tremblay', 'https://zoom.us/j/1', 'Teams', 'Salle 204', 'Bureau', '', 'Zoom, lien à venir'].map(somewhere), [true, true, false, false, false, false, false, false]);
  const section = newSection('calendar'), told = new Map(), events = [{ id: 'a', title: 'Dentiste', start: NOW + 3600e3, location: 'Lévis', leave: { at: NOW + 1800e3, duration: 1500 } }];
  assert.deepEqual(leaveEvents(section, { events }, told, NOW), []);
  const [event] = leaveEvents(section, { events }, told, NOW + 1800e3);
  assert.deepEqual([event.title, event.kind], ['Partez pour : Dentiste', 'event']);
  assert.match(event.body, /25 min de route/);
  assert.deepEqual(leaveEvents(section, { events }, told, NOW + 1900e3), []);
});

test('LNH : chaînes du pays choisi, buteurs, buts annoncés', () => {
  const game = { homeTeam: { abbrev: 'MTL' }, awayTeam: { abbrev: 'TOR' }, tvBroadcasts: [{ market: 'H', countryCode: 'CA', network: 'TSN2' }, { market: 'N', countryCode: 'CA', network: 'TVAS' }, { market: 'N', countryCode: 'US', network: 'ESPN' }, { market: 'N', countryCode: 'CA', network: 'Prime' }],
    goals: [{ teamAbbrev: { default: 'MTL' }, firstName: { default: 'Nick' }, lastName: { default: 'Suzuki' }, goalsToDate: 14, periodDescriptor: { number: 2, periodType: 'REG' }, timeInPeriod: '12:44', awayScore: 0, homeScore: 1, strength: 'pp' }, { teamAbbrev: { default: 'TOR' }, lastName: { default: 'X' }, periodDescriptor: { periodType: 'SO' } }] };
  assert.deepEqual(channels(game, 'CA'), ['TVA Sports', 'Prime Video', 'TSN2']);
  assert.deepEqual(channels(game, 'US'), ['ESPN']);
  assert.deepEqual(goalsOf(game).map((x) => [x.side, x.name, x.count, x.period, x.time, x.how]), [['home', 'Nick Suzuki', 14, '2e', '12:44', 'pp']]);   // la fusillade n'est pas un but
  assert.deepEqual([nhlCode('LA'), nhlCode('MTL'), isNHL(league('LNH', '/hockey/nhl/')), isNHL(league('LNH', 'nhl', 'hockeytech'))], ['LAK', 'MTL', true, false]);
  assert.equal(shortTeam('Canadiens de Montréal', league('LNH', 'hockey/nhl')).length > 0, true);
  const section = newSection('sports'), memory = {};
  section.sports.leagues = [{ ...league('LNH', 'hockey/nhl'), id: 'l', teams: [{ id: 'MTL' }] }];
  const payload = (away, home, goals) => ({ games: [{ id: 'g', leagueID: 'l', league: 'LNH', state: 'live', detail: '2e', away: { id: 'TOR', name: 'Toronto', score: String(away) }, home: { id: 'MTL', name: 'Montréal', score: String(home) }, goals }] });
  const see = (away, home, goals, prefs = { goals: 'mine' }) => diffEvents(section, payload(away, home, goals), memory, prefs).map((e) => [e.title, e.body, e.kind]);
  assert.deepEqual(see(0, 0), []);
  assert.deepEqual(see(0, 1, goalsOf(game)), [['But — Toronto 0, Montréal 1', 'Nick Suzuki (14) · 2e, 12:44 · avantage numérique · LNH', 'goal']]);
  assert.deepEqual(see(1, 1), []);                                   // l'autre équipe
  assert.deepEqual(see(1, 2, [], { goals: 'mine' }), [['But — Toronto 1, Montréal 2', 'Montréal · 2e · LNH', 'goal']]);   // marqueur pas encore connu
  assert.deepEqual(see(2, 2, [], { goals: 'all' }).map(([title]) => title), ['But — Toronto 2, Montréal 2']);
  assert.deepEqual(see(2, 1), []);                                   // but refusé
  assert.deepEqual(see(2, 2, [], { goals: '' }), []);
});

test('courbes de la bourse : chaque cours à sa place dans la séance, et le dernier mois', async (t) => {
  const open = Date.UTC(2026, 11, 1, 14, 30) / 1000, close = open + 6.5 * 3600, result = (times, closes, meta = {}) => ({ meta: { regularMarketPrice: 12, chartPreviousClose: 10, currency: 'CAD', currentTradingPeriod: { regular: { start: open, end: close } }, ...meta }, timestamp: times, indicators: { quote: [{ close: closes }] } });
  assert.deepEqual(sessionCurve(result([open, open + 3.25 * 3600], [10, 11]), 10), { base: 10, points: [[0, 10], [0.5, 11]] });
  assert.deepEqual(sessionCurve(result([open - 86400, open - 43200], [1, 2]), 1).points.map(([x]) => x), [0, 1]);   // séance d'hier : toute la largeur
  assert.equal(sessionCurve(result([open], [10]), 10), null);
  const many = pointsOf(result(Array.from({ length: 300 }, (_, i) => open + i), Array.from({ length: 300 }, (_, i) => (i === 5 ? null : i))));
  assert.deepEqual([many.length, many.at(-1)[1]], [60, 299]);
  const asked = web(t, [[/range=1d/, { chart: { result: [result([open, open + 60], [10, 12])] } }], [/range=1mo/, { chart: { result: [result([1, 2, 3, 4], [8, 9, 10, 11])] } }]]);
  const symbols = [{ id: 'a', symbol: 'SHOP.TO', enabled: true }];
  assert.deepEqual((await fetchStocks({ symbols, curve: '1mo' })).quotes[0].curve.points.map(([, y]) => y), [8, 9, 10, 12]);   // jusqu'au cours du moment
  assert.equal((await fetchStocks({ symbols, curve: '' })).quotes[0].curve, undefined);
  assert.match(asked[0], /interval=1d/);
  assert.equal((await fetchStocks({ symbols, curve: '1d' })).quotes[0].curve.base, 10);
  assert.match(asked.at(-1), /interval=5m/);
});

test('séries suivies : le prochain épisode, le dernier, et ce qui manque', async (t) => {
  const episode = (number, airdate, airtime = '') => ({ season: 2, number, name: `É${number}`, airdate, airtime, airstamp: `${airdate}T17:00:00+00:00` });
  web(t, [[/shows\/1\?/, { name: 'STAT', status: 'Running', url: 'https://www.tvmaze.com/shows/1', network: { name: 'ICI Télé' }, image: { medium: 'https://static.tvmaze.com/a.jpg' }, _embedded: { nextepisode: episode(3, '2026-12-02', '19:00'), previousepisode: episode(2, '2026-11-30') } }], [/shows\/2\?/, { name: 'Finie', status: 'Ended', url: 'javascript:x' }], [/search\/shows/, [{ show: { id: 1, name: 'STAT', premiered: '2022-09-12', network: { name: 'ICI Télé', country: { code: 'CA' } } } }, { show: { id: 'x' } }]]]);
  const { shows, releases, sourceErrors } = await fetchReleases({ showSeries: false, showMovies: false, shows: [{ id: 'a', show: 1 }, { id: 'b', show: 2 }, { id: 'c', show: 3 }] });
  assert.deepEqual(shows.map((x) => [x.name, x.next?.number ?? null, x.next?.at !== null && x.next !== null, x.previous?.at ?? null, x.ended, x.link]), [['STAT', 3, true, null, false, 'https://www.tvmaze.com/shows/1'], ['Finie', null, false, null, true, null]]);
  assert.deepEqual([releases, Object.keys(sourceErrors)], [[], ['c']]);
  assert.deepEqual((await searchShows('stat')).map((x) => [x.show, x.detail]), [[1, '2022 · ICI Télé · CA']]);
  assert.deepEqual(await searchShows('s'), []);
});

test('un balado se trouve par son nom ; des mots donnent aussi l’actualité du sujet', async (t) => {
  const pod = (collectionName, artistName) => ({ collectionName, artistName, feedUrl: `https://feeds.test/${encodeURIComponent(collectionName)}`, trackCount: 12, releaseDate: '2026-11-20T00:00:00Z' });
  const asked = web(t, [[/itunes\.apple\.com\/search/, { results: [pod('Moteur de recherche', 'Radio-Canada'), pod('Autre chose', 'X'), { collectionName: 'Sans fil' }] }], [/news\.google|bing\.com/, () => new Response('<rss><channel><item><title>Un article</title><link>https://exemple.test/a</link><pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>', { headers: { 'Content-Type': 'application/rss+xml' } })]]);
  assert.deepEqual((await findPodcasts('moteur de recherche')).map((x) => x.title), ['Moteur de recherche']);
  assert.deepEqual((await findPodcasts('balado science')).map((x) => x.title), ['Moteur de recherche', 'Autre chose']);   // « balado » : tout ce que l'annuaire trouve
  assert.equal(new URL(asked.at(-1)).searchParams.get('term'), 'science');
  const { feeds } = await discover('moteur de recherche');
  assert.deepEqual(feeds.map((f) => [f.title, Boolean(f.audio)]), [['moteur de recherche', false], ['Moteur de recherche', true]]);
  assert.deepEqual((await discover('podcast science')).feeds.map((f) => f.audio), [true, true]);
});

test('un rendez-vous écrit dans un calendrier : son texte, son ajout, et l’annulation', async (t) => {
  assert.ok(fold(`SUMMARY:${'é'.repeat(100)}`).split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
  const text = eventText({ uid: 'u1', title: 'Souper; chez Max, 19 h', start: Date.UTC(2026, 11, 2, 0), end: Date.UTC(2026, 11, 2, 2), allDay: false, location: 'Lévis', description: 'a\nb' }, NOW);
  assert.match(text, /DTSTART:20261202T000000Z\r\nDTEND:20261202T020000Z\r\nSUMMARY:Souper\\; chez Max\\, 19 h\r\nLOCATION:Lévis\r\nDESCRIPTION:a\\nb\r\n/);
  assert.match(eventText({ uid: 'u', title: 'x', start: Date.UTC(2026, 11, 24), end: Date.UTC(2026, 11, 24), allDay: true }, NOW), /DTSTART;VALUE=DATE:20261224\r\nDTEND;VALUE=DATE:20261225/);
  const stored = new Map(), multi = (body) => `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">${body}</d:multistatus>`, rights = (write) => `<d:current-user-privilege-set><d:privilege><d:read/></d:privilege>${write ? '<d:privilege><d:write/></d:privilege>' : ''}</d:current-user-privilege-set>`;
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    if (req.headers.authorization !== `Basic ${Buffer.from('alex:secret').toString('base64')}`) { res.writeHead(401, { 'WWW-Authenticate': 'Basic' }); return res.end(); }
    if (req.method === 'PUT') { if (req.url.startsWith('/lecture/')) { res.writeHead(403); return res.end(); } stored.set(req.url, body); res.writeHead(201, { ETag: '"1"' }); return res.end(); }
    if (req.method === 'DELETE') { if (req.headers['if-match'] !== '"1"' || !stored.delete(req.url)) { res.writeHead(412); return res.end(); } res.writeHead(204); return res.end(); }
    res.writeHead(207, { 'Content-Type': 'application/xml' });
    const calendar = (href, name, write) => `<d:response><d:href>${href}</d:href><d:propstat><d:prop><d:displayname>${name}</d:displayname><d:resourcetype><d:collection/><c:calendar/></d:resourcetype><c:supported-calendar-component-set><c:comp name="VEVENT"/></c:supported-calendar-component-set>${rights(write)}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
    res.end(multi(`<d:response><d:href>/</d:href><d:propstat><d:prop><d:current-user-principal><d:href>/</d:href></d:current-user-principal><c:calendar-home-set><d:href>/</d:href></c:calendar-home-set><d:resourcetype><d:collection/></d:resourcetype></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>${calendar('/perso/', 'Perso', true)}${calendar('/lecture/', 'Partagé', false)}`));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}`, source = { ...calendarSource('', `${base}/`, 'caldav'), user: 'alex', password: 'secret' }, event = { title: 'Dentiste', start: Date.UTC(2026, 11, 8, 19), end: Date.UTC(2026, 11, 8, 20), allDay: false };
  const made = await addDavEvent(source, `${base}/perso/`, event);
  assert.equal(stored.size, 1);
  assert.match([...stored.values()][0], /SUMMARY:Dentiste/);
  await removeDavEvent(source, made);
  assert.equal(stored.size, 0);
  await assert.rejects(addDavEvent(source, `${base}/lecture/`, event), /n’accepte pas d’ajout/);
  await assert.rejects(addDavEvent(source, `${base}/inconnu/`, event), /n’existent plus/);
});
