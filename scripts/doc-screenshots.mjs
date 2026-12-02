#!/usr/bin/env node
// Produit les captures d'écran de la documentation (docs/images/<langue>/), à partir d'une instance NEUVE de
// Lookout qu'il remplit lui-même de données de démonstration. Aucune dépendance : Chrome est piloté par son
// protocole de débogage.
//
// Usage :
//   DATA_DIR=/tmp/lookout-demo PORT=8090 node server.js &
//   node scripts/doc-screenshots.mjs http://localhost:8090   (« localhost », et non son adresse : les clés d'accès y sont offertes)
//
// Les images des articles et les logos d'équipes sont désactivés dans la démonstration : les captures ne
// reprennent ainsi aucune photo de presse ni aucun logo. La maison, l'agenda, les médias (séries, films, affiches) et les
// mesures du serveur sont inventés (voir « Démonstration »).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { launchChrome } from './browser.mjs';
import { defaultConfig, normalize, newSection, youtubeSection, youtubeFeedURL, feedSource, hassEntity, stockSymbol, calendarSource, linkItem, imageItem, noteItem, mailAccount, league, newPage, categorySection, digestRole, mediaService, metricSource, metricItem, FEED_CATALOG } from '../public/shared.js';
import { EN } from '../public/i18n.js';

const base = (process.argv[2] ?? 'http://127.0.0.1:8090').replace(/\/+$/, '');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ADMIN = { name: 'Alex', password: 'demo-lookout-1' };

// --- Petit client HTTP avec témoin de session, pour préparer les données ---
let cookie = '';
async function call(pathname, { method = 'GET', body } = {}) {
  // Cette session compte comme un téléphone dans la liste des appareils connectés.
  const response = await fetch(base + pathname, { method, headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Version/19.0 Mobile/15E148 Safari/604.1', 'X-Requested-With': 'lookout', Cookie: cookie, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const set = response.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${method} ${pathname} : ${data.error ?? response.status}`);
  return data;
}

// --- Démonstration ---
// Textes propres à la démonstration ; les autres viennent du dictionnaire de l'interface.
const DEMO = { Loisirs: 'Leisure', Maison: 'House', "Vers l'aéroport": 'To the airport', 'Ancien fil': 'Old feed', 'Température du salon': 'Living room', 'Humidité de la chambre': 'Bedroom humidity', "Porte d'entrée": 'Front door', 'Lumières de la cuisine': 'Kitchen lights',
  'Thermostat': 'Thermostat', 'Aspirateur': 'Vacuum', 'Scène du soir': 'Evening scene', 'Dollar canadien': 'Canadian dollar', 'Dentiste': 'Dentist', "Réunion d'équipe": 'Team meeting', 'Souper chez Camille': 'Dinner at Camille’s', 'Cours de natation': 'Swimming lesson', 'Vacances': 'Holidays', 'Famille': 'Family',
  'À la maison': 'Around the house', 'Changer le filtre': 'Change the filter', 'Arroser les plantes': 'Water the plants', 'Sortir le bac bleu': 'Put out the recycling', 'Ordre du jour : budget, calendrier, varia.': 'Agenda: budget, schedule, other business.', 'Au quotidien': 'Every day', 'Mes services': 'My services', 'Routeur': 'Router', 'Sauvegardes': 'Backups', 'Imprimante': 'Printer', 'Photos': 'Photos', 'Musique': 'Music', 'Épicerie': 'Groceries', 'Lait': 'Milk', 'Pain de blé entier': 'Whole wheat bread', 'Pommes': 'Apples', 'Café': 'Coffee', 'Piles AA': 'AA batteries',
  'Vue du lac': 'Lake view', 'Courriels': 'Mail', 'Personnel': 'Personal', 'Rendez-vous confirmé pour jeudi': 'Appointment confirmed for Thursday', 'Votre colis arrive demain': 'Your parcel arrives tomorrow', 'Photos de la fin de semaine': 'Photos from the weekend', 'Clinique dentaire': 'Dental clinic', 'Livraison': 'Delivery',
  // Séries et films inventés de la carte « Médias »
  'Les Bâtisseurs': 'The Builders', 'Cuisine de rue': 'Street Kitchen', 'Nord': 'North', 'Fondations': 'Foundations', 'Le retour': 'The Return', 'La tempête': 'The Storm', 'La Grande Marée': 'The Great Tide', 'Orbite': 'Orbit',
  'Le Phare': 'The Lighthouse', 'Petits matins': 'Early Mornings', 'Les Saisons': 'The Seasons', 'Ciel ouvert': 'Open Sky' };
const translator = (lang) => (text) => (lang === 'en' ? DEMO[text] ?? EN[text] ?? text : text);

/** Image PNG dessinée point par point : `pixel(x, y)` en donne la couleur [rouge, vert, bleu]. */
function png(width, height, pixel) {
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rows.set(pixel(x, y).map((v) => Math.max(0, Math.min(255, Math.round(v)))), y * (width * 3 + 1) + 1 + x * 3);
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(zlib.crc32(body), body.length + 4); return out; };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

/** Un paysage (ciel, soleil, collines, lac) : l'image de la fausse webcam. */
function landscape(width = 640, height = 360) {
  const hill = (x, base, amp, f, shift) => base + amp * (Math.sin(x / f + shift) + 0.5 * Math.sin(x / (f * 0.43) + shift * 2));
  return png(width, height, (x, y) => {
    let color = mix([64, 124, 190], [248, 206, 150], Math.min(1, y / (height * 0.62)));
    const sun = Math.hypot(x - width * 0.7, y - height * 0.36);
    if (sun < 90) color = mix([255, 240, 200], color, Math.min(1, Math.max(0, (sun - 22) / 68)));
    if (y > hill(x, height * 0.55, 14, 70, 1)) color = [112, 132, 160];
    if (y > hill(x, height * 0.62, 12, 48, 3)) color = [74, 102, 118];
    if (y > height * 0.72) color = mix([210, 178, 148], [70, 112, 152], Math.min(1, (y - height * 0.72) / (height * 0.2) + 0.06 * Math.sin(y * 1.7 + x / 23)));
    if (y > hill(x, height * 0.93, 8, 60, 5)) color = [38, 62, 52];
    return color;
  });
}

/** Une affiche inventée : un dégradé, un astre et un horizon, différents pour chaque titre (`seed`, de 0 à 6). */
const SKIES = [[46, 64, 120], [120, 44, 70], [24, 96, 104], [150, 92, 40], [70, 50, 130], [30, 110, 70], [104, 40, 40]];
function poster(seed, width = 200, height = 300) {
  const top = SKIES[seed % SKIES.length], bottom = mix(SKIES[(seed * 3 + 2) % SKIES.length], [250, 210, 160], 0.45), cx = width * (0.25 + ((seed * 7) % 10) / 20);
  return png(width, height, (x, y) => {
    let color = mix(top, bottom, y / height);
    const glow = Math.hypot(x - cx, y - height * 0.36);
    if (glow < width * 0.24) color = mix([252, 238, 212], color, Math.min(1, Math.max(0, (glow - width * 0.15) / (width * 0.09))));
    if (y > height * (0.7 + 0.03 * Math.sin(x / 17 + seed))) color = mix(color, [16, 20, 34], 0.6);
    return color;
  });
}

/** Faux Home Assistant, faux agenda, fausse boîte de courriel et faux services, servis par ce script : aucune vraie maison ne figure dans les captures. */
async function demoServer() {
  const states = { 'sensor.salon': ['21.4', { unit_of_measurement: '°C', device_class: 'temperature' }], 'sensor.chambre': ['43', { unit_of_measurement: '%', device_class: 'humidity' }], 'binary_sensor.entree': ['off', { device_class: 'door' }],
    'light.cuisine': ['on', { supported_color_modes: ['brightness'], brightness: 166 }], 'climate.thermostat': ['heat', { current_temperature: 21, temperature: 22, hvac_modes: ['off', 'heat', 'auto'], min_temp: 7, max_temp: 30, target_temp_step: 0.5 }], 'vacuum.robot': ['docked', { battery_level: 98, supported_features: 8220 }], 'scene.soir': ['unknown', {}], 'todo.maison': ['2', { supported_features: 7 }] };
  const picture = landscape();
  // Page « Serveur » : Sonarr, Radarr, Jellyfin, Seerr, Prometheus et Pi-hole, avec des séries et des films inventés.
  const DAY = 864e5, HOUR = 3600e3, at = (ms) => new Date(Date.now() + ms).toISOString();
  const COVERS = { 1: 0, 2: 1, 3: 2, s3: 2, 5: 3, 6: 4, a1: 5, a2: 6 }, covers = {};
  /** Ce que Prometheus répond : [motif de la requête, valeur] ou [motif, null, séries]. */
  const PROMETHEUS = [[/node_cpu_seconds/, 23.4], [/MemAvailable/, 61.2], [/node_filesystem_avail/, 82.4], [/node_hwmon_temp/, 48], [/node_boot_time/, 12 * 86400 + 4 * 3600 + 600],
    [/container_cpu/, null, [['plex', 41.2], ['immich', 18.9], ['lookout', 3.1], ['pihole', 1.4]]]];
  const prometheus = (query) => { const [, value, rows] = PROMETHEUS.find(([pattern]) => pattern.test(query)) ?? [null, 1]; return rows ? rows.map(([name, v]) => [{ name }, v]) : [[{}, value]]; };
  const FAKES = {
    '/sonarr/api/v3/calendar': (q, tell) => {
      const builders = { id: 1, title: tell('Les Bâtisseurs'), titleSlug: 'les-batisseurs', network: 'Canal 9' }, kitchen = { id: 2, title: tell('Cuisine de rue'), titleSlug: 'cuisine-de-rue', network: 'Studio Est' }, north = { id: 3, title: tell('Nord'), titleSlug: 'nord', network: 'Canal 9' };
      const episode = (id, series, season, number, title, ms) => ({ id, seriesId: series.id, seasonNumber: season, episodeNumber: number, title: tell(title), airDateUtc: at(ms), hasFile: false, monitored: true, series });
      return [episode(11, builders, 2, 1, 'Fondations', 3 * HOUR), ...[1, 2, 3, 4].map((n) => episode(20 + n, kitchen, 1, n, '', 2 * DAY)), episode(31, north, 2, 6, 'La tempête', 4 * DAY), episode(12, builders, 2, 2, 'Le retour', 7 * DAY)];
    },
    '/radarr/api/v3/calendar': (q, tell) => [{ id: 5, title: tell('La Grande Marée'), titleSlug: 'la-grande-maree', inCinemas: at(3 * DAY), hasFile: false }, { id: 6, title: tell('Orbite'), titleSlug: 'orbite', digitalRelease: at(5 * DAY), hasFile: false }],
    '/jellyfin/Items': (q, tell) => ({ Items: [{ Id: 'a1', Name: tell('Le Phare'), Type: 'Movie', ProductionYear: 2025, DateCreated: at(-2 * HOUR), ServerId: 'demo' },
      ...[4, 3].map((n) => ({ Id: `e${n}`, Name: '', Type: 'Episode', SeriesId: 's3', SeriesName: tell('Nord'), ParentIndexNumber: 2, IndexNumber: n, DateCreated: at(-DAY - n * 60e3), ServerId: 'demo' })),
      { Id: 'a2', Name: tell('Petits matins'), Type: 'Movie', ProductionYear: 2024, DateCreated: at(-3 * DAY), ServerId: 'demo' }] }),
    '/seerr/api/v1/request': () => ({ results: [{ id: 1, status: 1, type: 'movie', media: { tmdbId: 100, status: 2 }, createdAt: at(-HOUR), requestedBy: { displayName: 'Camille' } },
      { id: 2, status: 2, type: 'tv', media: { tmdbId: 200, status: 3, mediaType: 'tv' }, seasons: [{ seasonNumber: 1 }], createdAt: at(-2 * DAY), requestedBy: { displayName: 'Alex' } }] }),
    // Seerr donne ses titres dans la langue demandée.
    '/seerr/api/v1/movie/100': (q) => ({ title: translator(q.get('language'))('Les Saisons'), releaseDate: '2026-02-13' }),
    '/seerr/api/v1/tv/200': (q) => ({ name: translator(q.get('language'))('Ciel ouvert'), firstAirDate: '2025-09-07' }),
    '/prometheus/api/v1/query': (q) => ({ status: 'success', data: { resultType: 'vector', result: prometheus(q.get('query')).map(([metric, v]) => ({ metric, value: [Date.now() / 1000, String(v)] })) } }),
    '/prometheus/api/v1/query_range': (q) => {
      const [[, value]] = prometheus(q.get('query')), start = Number(q.get('start')), step = Number(q.get('step'));
      return { status: 'success', data: { resultType: 'matrix', result: [{ metric: {}, values: Array.from({ length: 48 }, (_, i) => [start + i * step, String(value * (1 + 0.3 * Math.sin(i / 4) + 0.12 * Math.sin(i * 1.9)))]) }] } };
    },
    '/pihole/api/stats/summary': () => ({ queries: { total: 48210, blocked: 11873, percent_blocked: 24.63 }, clients: { active: 31, total: 44 }, gravity: { domains_being_blocked: 162450 } }),
  };
  let lang = 'fr';
  const server = http.createServer((q, r) => {
    const entity = /^\/api\/states\/(.+)$/.exec(q.url)?.[1], state = (id) => ({ entity_id: id, state: states[id][0], attributes: { friendly_name: id, ...states[id][1] } });
    if (entity && states[entity]) return r.end(JSON.stringify(state(entity)));
    if (q.url.startsWith('/api/services/todo/get_items')) { q.resume(); return r.end(JSON.stringify({ service_response: { 'todo.maison': { items: [['Changer le filtre', 'needs_action'], ['Arroser les plantes', 'needs_action'], ['Sortir le bac bleu', 'completed']].map(([summary, status], i) => ({ uid: String(i), summary: translator(lang)(summary), status })) } } })); }
    if (q.url === '/api/states') return r.end(JSON.stringify(Object.keys(states).map(state)));
    const u = new URL(q.url, 'http://demo'), tell = translator(lang), hour = 3600e3;
    if (u.pathname.startsWith('/api/history/')) return r.end(JSON.stringify(u.searchParams.get('filter_entity_id').split(',').map((id) => Array.from({ length: 96 }, (_, i) => ({ ...(i ? {} : { entity_id: id }),
      state: String(Number(states[id]?.[0]) * (1 + 0.05 * Math.sin(i / 11) + 0.02 * Math.sin(i / 3))), last_changed: new Date(Date.now() - (96 - i) * hour / 4).toISOString() })))));
    if (u.pathname === '/webcam.png') { r.writeHead(200, { 'Content-Type': 'image/png' }); return r.end(picture); }
    if (u.pathname.startsWith('/service/')) { r.writeHead(u.pathname.endsWith('panne') ? 503 : 200); return r.end('ok'); }
    const cover = /^\/(?:sonarr|radarr)\/api\/v3\/mediacover\/(\d+)\/|^\/jellyfin\/Items\/(\w+)\/Images\//.exec(u.pathname)?.slice(1).find(Boolean);
    if (cover) { r.writeHead(200, { 'Content-Type': 'image/png' }); return r.end(covers[cover] ??= poster(COVERS[cover] ?? 0)); }
    if (FAKES[u.pathname]) return r.end(JSON.stringify(FAKES[u.pathname](u.searchParams, tell)));
    if (u.pathname === '/.well-known/jmap') return r.end(JSON.stringify({ apiUrl: '/jmap/', primaryAccounts: { 'urn:ietf:params:jmap:mail': 'demo' } }));
    if (u.pathname === '/jmap/') {
      const letters = [['Clinique dentaire', 'Rendez-vous confirmé pour jeudi', 0.4], ['Livraison', 'Votre colis arrive demain', 2], ['Camille', 'Photos de la fin de semaine', 5]].map(([from, subject, ago], i) => ({ id: String(i), from: [{ name: tell(from) }], subject: tell(subject), receivedAt: new Date(Date.now() - ago * hour).toISOString(), preview: '' }));
      let text = '';
      q.on('data', (part) => { text += part; });
      return q.on('end', () => r.end(JSON.stringify({ methodResponses: JSON.parse(text).methodCalls.map(([name, , id]) => [name, name === 'Mailbox/get' ? { list: [{ id: 'in', name: 'Inbox', role: 'inbox', unreadEmails: letters.length }] } : name === 'Email/get' ? { list: letters } : { ids: letters.map((l) => l.id) }, id]) })));
    }
    if (q.url.startsWith('/agenda')) {
      const tr = translator(lang), at = (day, hour) => { const d = new Date(); d.setDate(d.getDate() + day); d.setHours(hour, hour === 9 ? 30 : 0, 0, 0); return d.toISOString().replace(/[-:]|\.\d+/g, ''); };
      const event = (title, day, hour, ...more) => `BEGIN:VEVENT\r\nUID:${title}\r\nDTSTART:${at(day, hour)}\r\nDTEND:${at(day, hour + 1)}\r\nSUMMARY:${tr(title)}\r\n${more.map((x) => `${x}\r\n`).join('')}END:VEVENT\r\n`;
      return r.end(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${event("Réunion d'équipe", 1, 9, 'X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij', `DESCRIPTION:${tr('Ordre du jour : budget, calendrier, varia.')}\\nhttps://exemple.test/documents`)}${event('Dentiste', 1, 14)}${event('Cours de natation', 2, 17)}${event('Souper chez Camille', 4, 18)}END:VCALENDAR\r\n`);
    }
    r.writeHead(404); return r.end('{}');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, speak: (next) => { lang = next; }, close: () => server.close() };
}

/** Tableau de bord de démonstration, dans la langue demandée. `home` : adresse du faux serveur. */
function demoConfig(lang, home) {
  const tr = translator(lang);
  const config = normalize(defaultConfig());
  Object.assign(config.general, { onboarded: true, displayName: 'Alex', appearance: 'light', language: lang });
  const second = newPage(tr('Loisirs')), third = newPage(tr('Maison')), fourth = newPage(tr('Au quotidien')), fifth = newPage(tr('Serveur'));
  config.pages.push(second, third, fourth, fifth);
  for (const s of config.sections) {
    // En anglais, des fils en anglais : ceux de la même catégorie du catalogue.
    const category = lang === 'en' && s.kind === 'feed' && FEED_CATALOG.find((c) => c.name === (s.title === 'À la une' ? 'Actualités' : s.title));
    if (category) s.feed.sources = categorySection(category, 'en').feed.sources;
    s.title = tr(s.title);
    s.feed.showImages = false;
    s.sports.showLogos = false;
    for (const lg of s.sports.leagues) { lg.name = tr(lg.name); lg.teams = [{ id: 'MTL', name: 'Montreal Canadiens', logo: null }]; }
    for (const route of s.commute.routes) route.name = tr(route.name);
  }
  const youtube = youtubeSection();
  youtube.page = second.id;
  youtube.feed.sources = [feedSource('NASA', youtubeFeedURL('UCLA_DiR1FfKNvjuUpBHmylQ')), feedSource('NASA Jet Propulsion Laboratory', youtubeFeedURL('UCryGec9PdUCLjpJW2mgCuLw'))];
  const extras = ['Films', 'Science'].map((name) => {
    const s = categorySection(FEED_CATALOG.find((c) => c.name === name), lang);
    Object.assign(s, { title: tr(s.title), page: second.id });
    s.feed.showImages = false;
    return s;
  });
  // Une source volontairement morte, pour la rubrique « État des sources ».
  extras[1].feed.sources.push(feedSource(tr('Ancien fil'), 'https://fil-disparu.invalid/rss'));
  // Troisième page : la maison, l'agenda, la bourse et un classement.
  const card = (kind, extra = {}) => { const s = newSection(kind, { page: third.id, ...extra }); s.title = tr(s.title); return s; };
  const hass = card('hass'), calendar = card('calendar'), stocks = card('stocks'), standings = card('standings', { span: 2 });
  Object.assign(hass.hass, { url: home, token: 'demonstration', entities: [['sensor.salon', 'Température du salon'], ['sensor.chambre', 'Humidité de la chambre'], ['binary_sensor.entree', "Porte d'entrée"], ['light.cuisine', 'Lumières de la cuisine'],
    ['climate.thermostat', 'Thermostat'], ['vacuum.robot', 'Aspirateur'], ['scene.soir', 'Scène du soir'], ['todo.maison', 'À la maison']].map(([entity, name]) => hassEntity(entity, tr(name))) });
  calendar.calendar.calendars = [{ ...calendarSource(tr('Famille'), `${home}/agenda-${lang}.ics`) }];
  stocks.stocks.symbols = [stockSymbol('^GSPTSE', 'TSX'), stockSymbol('^GSPC', 'S&P 500'), stockSymbol('CADUSD=X', tr('Dollar canadien')), stockSymbol('GC=F', lang === 'en' ? 'Gold' : 'Or')];
  standings.standings.leagues = [{ ...league(tr('LNH'), 'hockey/nhl'), teams: [{ id: 'MTL', name: 'Montreal Canadiens' }] }];
  // Quatrième page : les services de la maison, une liste, une webcam et les courriels.
  const daily = (kind, title, options, extra = {}) => { const s = newSection(kind, { page: fourth.id, ...extra }); s.title = tr(title); Object.assign(s[kind], options); return s; };
  const service = (name, icon, where = 'ok') => ({ ...linkItem(tr(name), `${home}/service/${where}`), icon });
  const links = daily('links', 'Mes services', { items: [service('Home Assistant', 'house.fill'), service('Routeur', 'antenna.radiowaves.left.and.right'), service('NAS', 'square.grid.2x2.fill'), service('Photos', 'camera.fill'), service('Musique', 'music.note'), service('Sauvegardes', 'bookmark.fill'), service('Imprimante', 'doc.text.fill', 'panne')] });
  const notes = daily('notes', 'Épicerie', { mode: 'list', items: ['Lait', 'Pain de blé entier', 'Pommes', 'Café', 'Piles AA'].map((x, i) => ({ ...noteItem(tr(x)), done: i > 2 })) });
  const webcam = daily('image', 'Vue du lac', { items: [imageItem('', `${home}/webcam.png`)] });
  const mail = daily('mail', 'Courriels', { webmail: 'https://mail.example.com', accounts: [{ ...mailAccount(), name: tr('Personnel'), protocol: 'jmap', host: home, password: 'demonstration' }] });
  const hydro = daily('hydro', 'Hydro-Québec', { locationName: 'Québec, Québec', latitude: 46.8139, longitude: -71.208, radius: 10, offer: 'CPC-D' }, { maxItems: 2 });
  // Première page : L'essentiel, les nouvelles que plusieurs médias de ces fils reprennent.
  const top = newSection('top');
  top.title = tr(top.title);
  top.feed.showImages = false;
  // Cinquième page : les mesures du serveur et les médias de la maison (services inventés, servis par le faux serveur).
  const rack = (kind, title, options, extra = {}) => { const s = newSection(kind, { page: fifth.id, ...extra }); s.title = tr(title); Object.assign(s[kind], options); return s; };
  const prom = { ...metricSource('prometheus'), name: 'Prometheus', url: `${home}/prometheus` }, hole = { ...metricSource('pihole'), name: 'Pi-hole', url: `${home}/pihole` };
  const measure = (source, name, values) => metricItem(source.id, { name: tr(name), ...values });
  const metrics = rack('metrics', 'Mesures', { sources: [prom, hole], items: [
    measure(prom, 'Processeur', { query: '100 - avg(rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100', unit: '%', display: 'curve', warn: 75, alert: 90 }),
    measure(prom, 'Mémoire', { query: '(1 - node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes) * 100', unit: '%', display: 'gauge', decimals: 0, warn: 80, alert: 92 }),
    measure(prom, 'Disque', { query: '100 - node_filesystem_avail_bytes{mountpoint="/"} / node_filesystem_size_bytes{mountpoint="/"} * 100', unit: '%', display: 'gauge', decimals: 0, warn: 80, alert: 90 }),
    measure(hole, 'Requêtes bloquées', { query: 'percent', unit: '%', display: 'gauge' }),
    measure(prom, 'Température', { query: 'max(node_hwmon_temp_celsius)', unit: '°C', decimals: 0, warn: 75, alert: 90 }),
    measure(prom, 'En marche depuis', { query: 'time() - node_boot_time_seconds', unit: 'durée' }),
    measure(prom, 'Conteneurs les plus actifs', { query: 'topk(5, sum by (name) (rate(container_cpu_usage_seconds_total{name!=""}[5m])) * 100)', unit: '%' })] });
  const media = rack('media', 'Médias', { services: [['sonarr', 'Sonarr'], ['radarr', 'Radarr'], ['jellyfin', 'Jellyfin'], ['seerr', 'Seerr']].map(([type, name]) => ({ ...mediaService(type), name, url: `${home}/${type}`, key: `demo-${type}` })) }, { span: 2 });
  config.sections.push(youtube, ...extras, hass, calendar, stocks, standings, links, webcam, notes, hydro, mail, top, metrics, media);
  Object.assign(config.digest, { enabled: true, time: '06:30', emailTo: 'alex@example.com', sections: config.sections.filter((s) => digestRole(s) && s.page !== second.id).map((s) => s.id) });
  return normalize(config);
}

// Morceaux de script exécutés dans la page.
const CLICK = (selector, text) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => ${text ? `el.textContent.trim() === ${JSON.stringify(text)}` : 'true'})?.click();`;
const WAIT = (ms) => `await new Promise((resolve) => setTimeout(resolve, ${ms}));`;
const LOGIN = (name, password) => `await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'lookout' }, body: JSON.stringify({ name: ${JSON.stringify(name)}, password: ${JSON.stringify(password)} }) });`;
const LOGOUT = `await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'lookout' }, body: '{}' });`;
const CLOSE = `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); [...document.querySelectorAll('.dialog .btn.primary, .settings-head .btn.primary')].pop()?.click();`;

async function capture(lang, browser, newcomer, home) {
  const out = path.join(ROOT, 'docs', 'images', lang);
  fs.mkdirSync(out, { recursive: true });
  const tr = translator(lang);
  home.speak(lang);
  const file = (name) => path.join(out, `${name}.jpg`);
  /** Attend que les sections aient fini de charger (une source lente ne retient pas la capture indéfiniment). */
  const settled = () => browser.until(`!document.querySelector('.tool.spinning, .card .skeleton')`, 'cartes chargées', 30000).catch(() => {});
  const shot = async (name) => console.log('  ', path.relative(ROOT, file(name)), `${Math.round(await browser.shot(file(name)) / 1024)} Ko`);
  console.log(`\nCaptures — ${lang}`);

  await call('/api/config?replace=1', { method: 'PUT', body: demoConfig(lang, home.url) });
  await call('/api/saved', { method: 'POST', body: { clear: true } });
  await browser.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
    acceptLanguage: lang === 'en' ? 'en-CA,en' : 'fr-CA,fr' });
  await browser.send('Emulation.setLocaleOverride', { locale: lang === 'en' ? 'en-CA' : 'fr-CA' }).catch(() => {});
  await browser.viewport(1280, 820);

  // Écran de connexion
  await browser.open('/', 1500);
  await browser.run(LOGOUT);
  await browser.open('/', 1500);
  await shot('connexion');

  // Tableau de bord
  await browser.run(LOGIN(ADMIN.name, ADMIN.password));
  await browser.open('/', 3000);
  await settled();
  await shot('tableau-de-bord');

  // L'essentiel : les nouvelles que le plus de médias reprennent (une marge sous la page laisse monter la carte jusqu'en haut)
  await browser.run(`const config = await (await fetch('/api/config')).json(), id = config.sections.find((s) => s.kind === 'top')?.id; document.body.style.paddingBottom = '900px';
    document.querySelector('.card[data-id="' + id + '"]')?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -100); ${WAIT(600)}`);
  await shot('l-essentiel');
  await browser.run(`document.body.style.paddingBottom = ''; window.scrollTo(0, 0); ${WAIT(300)}`);

  // Météo : la carte et son radar (au Canada)
  await browser.run(`const card = [...document.querySelectorAll('.card')].find((c) => c.querySelector('.w-foot')); card.scrollIntoView({ block: 'center' }); ${WAIT(300)} card.querySelector('.w-foot .btn')?.click(); ${WAIT(9000)}`);
  await shot('meteo');
  await browser.run(`${CLOSE} ${WAIT(400)} window.scrollTo(0, 0); ${WAIT(300)}`);

  // Menu d'une carte
  await browser.run(`const card = [...document.querySelectorAll('.card')].find((c) => c.querySelector('.article-row')); card.scrollIntoView({ block: 'start' }); window.scrollBy(0, -80); ${WAIT(300)} [...card.querySelectorAll('.card-head button')].pop().click(); ${WAIT(400)}`);
  await shot('menu-carte');
  await browser.run(`document.body.click(); ${CLOSE} window.scrollTo(0, 0); ${WAIT(300)}`);

  // Mode Organiser
  await browser.run(`document.getElementById('btn-edit').click(); ${WAIT(500)}`);
  await shot('organiser');
  // Suivre un site : plusieurs fils trouvés à son adresse
  await browser.run(`document.querySelector('.palette .pal').click(); ${WAIT(500)} const field = document.querySelector('.dialog input.field'); field.value = ${JSON.stringify(lang === 'en' ? 'theguardian.com' : 'ledevoir.com')}; field.dispatchEvent(new Event('input', { bubbles: true })); field.closest('form').requestSubmit(); ${WAIT(6000)}`);
  await shot('site-ou-sujet');
  await browser.run(`${CLOSE} ${WAIT(400)}`);
  await browser.open('/', 2500);
  await settled();

  // À lire plus tard : on garde trois articles, puis on ouvre la liste
  await browser.run(`for (const i of [0, 1, 2]) { document.querySelectorAll('[data-act=save]')[i].click(); ${WAIT(600)} } document.getElementById('btn-saved').click(); ${WAIT(500)}`);
  await shot('a-lire-plus-tard');
  await browser.run(CLOSE + WAIT(300));

  // Historique : une douzaine d'articles ouverts, sans quitter la page
  await browser.run(`const config = await (await fetch('/api/config')).json(); for (const s of config.sections.filter((x) => x.kind === 'feed').slice(0, 4)) { const p = await (await fetch('/api/section/' + s.id)).json(); for (const a of (p.articles ?? []).slice(0, 3)) await fetch('/api/history', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'lookout' }, body: JSON.stringify({ add: { id: a.id, title: a.title, link: a.link, source: a.source, date: a.date } }) }); } document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true })); ${WAIT(900)}`);
  await shot('historique');
  await browser.run(CLOSE + WAIT(300));

  // Recherche
  await browser.run(`document.getElementById('btn-search').click(); ${WAIT(500)} const input = document.querySelector('.search-input'); input.value = ${JSON.stringify(lang === 'en' ? 'canada' : 'québec')}; input.dispatchEvent(new Event('input', { bubbles: true })); ${WAIT(5000)}`);
  await shot('recherche');
  await browser.run(CLOSE + WAIT(300));

  // Deuxième page : YouTube et fils par catégorie
  await browser.run(`${CLICK('.page-tab', tr('Loisirs'))} ${WAIT(3000)}`);
  await settled();
  await shot('youtube');

  // Troisième page : classement, maison, agenda, bourse (les logos d'équipes sont retirés de l'image)
  await browser.run(`${CLICK('.page-tab', tr('Maison'))} ${WAIT(2000)}`);
  await settled();
  await browser.run(`const style = document.createElement('style'); style.textContent = '.st .logo { display: none; }'; document.head.append(style); window.scrollTo(0, 0); ${WAIT(500)}`);
  await shot('maison');
  await browser.run(`document.querySelector('.agenda-open').click(); ${WAIT(600)}`);
  await shot('rendez-vous');
  await browser.run(CLOSE + WAIT(300));

  // Quatrième page : liens et services, image, liste, courriels
  await browser.run(`${CLICK('.page-tab', tr('Au quotidien'))} ${WAIT(2500)}`);
  await settled();
  await browser.run(`window.scrollTo(0, 0); ${WAIT(800)}`);
  await shot('cartes');

  // Cinquième page : les mesures du serveur et les médias (les affiches arrivent après les cartes)
  await browser.run(`${CLICK('.page-tab', tr('Serveur'))} ${WAIT(2500)}`);
  await settled();
  await browser.run(`window.scrollTo(0, 0); ${WAIT(1500)}`);
  await shot('serveur');

  // Réglages
  const pane = async (label, name, wait = 700, extra = '') => {
    await browser.run(`${CLICK('.s-nav-item', tr(label))} ${WAIT(wait)} ${extra}`);
    await shot(name);
  };
  await browser.run(`${CLICK('.page-tab', tr('Accueil'))} ${WAIT(1500)} document.getElementById('btn-settings').click(); ${WAIT(800)}`);
  await shot('reglages-sections');
  await browser.run(`document.querySelectorAll('.s-item')[1].click(); ${WAIT(500)}`);
  await shot('reglages-fils');
  await pane('Apparence', 'reglages-apparence');
  await pane('Lecture et filtres', 'reglages-lecture');
  await pane('Résumé par courriel', 'reglages-resume', 1500);
  await pane('Notifications', 'reglages-notifications', 1500);
  await pane('Mon compte', 'reglages-compte', 1200, `const pane = document.querySelector('.s-pane'); pane.scrollTop = pane.scrollHeight; ${WAIT(300)}`);
  await pane('Mode affichage', 'reglages-affichage');
  await pane('Profils', 'reglages-profils', 1800);
  await pane('Serveur', 'reglages-serveur', 1200);
  await pane('Clés partagées', 'reglages-cles', 1800);
  await pane('Mes données', 'reglages-donnees', 1500, `const list = document.querySelector('.s-pane'); list.scrollTop = list.scrollHeight; ${WAIT(300)}`);
  await pane('État des sources', 'reglages-sources', 1800);
  await pane('Sauvegarde', 'reglages-sauvegarde');
  await browser.run(CLOSE + WAIT(400));

  // Mode affichage
  await browser.open('/?affichage=1', 3000);
  await settled();
  await shot('mode-affichage');

  // Téléphone
  await browser.send('Emulation.setTouchEmulationEnabled', { enabled: true });   // au doigt : les onglets sont au bas de l'écran
  await browser.viewport(390, 844, 2, true);
  await browser.open('/', 3000);
  await settled();
  await shot('telephone-tableau-de-bord');
  // Sur un téléphone, les réglages s'ouvrent depuis le menu du compte.
  await browser.run(`document.getElementById('btn-user').click(); ${WAIT(400)} ${CLICK('.menu button', tr('Réglages'))} ${WAIT(800)}`);
  await shot('telephone-reglages');
  await browser.run(`${CLICK('.s-nav-item', tr('Apparence'))} ${WAIT(600)}`);
  await shot('telephone-reglages-rubrique');
  await browser.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await browser.viewport(1280, 820);

  // Nouveau profil : mot de passe provisoire, puis questions d'accueil
  await browser.run(LOGOUT + LOGIN(newcomer.name, newcomer.password));
  await browser.open('/', 2000);
  await shot('mot-de-passe-provisoire');
  await browser.run(`await fetch('/api/auth/password', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'lookout' }, body: JSON.stringify({ next: 'demo-accueil-2' }) });`);
  // Même présentation que le reste : thème clair, sans photos de presse derrière la fenêtre d'accueil.
  await browser.run(`const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'lookout' }; const config = await (await fetch('/api/config')).json();
    config.general.appearance = 'light'; config.general.language = ${JSON.stringify(lang)}; for (const s of config.sections) { s.feed.showImages = false; s.sports.showLogos = false; }
    await fetch('/api/config', { method: 'PUT', headers, body: JSON.stringify(config) });`);
  await browser.open('/', 7000);
  await shot('accueil-1');
  await browser.run(`${CLICK('.onboarding .btn.primary')} ${WAIT(500)}`);
  await shot('accueil-2');
  await browser.run(LOGOUT);
}

// --- Déroulement ---
const state = await call('/api/auth/state');
if (!state.setup) throw new Error(`${base} a déjà un compte : lancez ce script sur une instance neuve (dossier de données vide).`);
await call('/api/auth/setup', { method: 'POST', body: ADMIN });
const newcomers = { fr: { name: 'Camille', password: 'bienvenue-1' }, en: { name: 'Sam', password: 'welcome-12' } };
for (const person of Object.values(newcomers)) await call('/api/users', { method: 'POST', body: person });
await call('/api/shared-keys', { method: 'PUT', body: { tomtomKey: 'demonstration', tmdbKey: 'demonstration', anthropicKey: 'demonstration', smtpHost: 'smtp.example.com', smtpFrom: 'lookout@example.com' } });

const home = await demoServer(), browser = await launchChrome({ base });
try {
  for (const lang of ['fr', 'en']) await capture(lang, browser, newcomers[lang], home);
} finally { await browser.close(); home.close(); }
console.log('\nTerminé.');
