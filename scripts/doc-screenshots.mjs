#!/usr/bin/env node
// Produit les captures d'écran de la documentation (docs/images/<langue>/), à partir d'une instance NEUVE de
// Lookout qu'il remplit lui-même de données de démonstration. Aucune dépendance : Chrome est piloté par son
// protocole de débogage.
//
// Usage :
//   DATA_DIR=/tmp/lookout-demo PORT=8090 node server.js &
//   node scripts/doc-screenshots.mjs http://127.0.0.1:8090
//
// Les images des articles et les logos d'équipes sont désactivés dans la démonstration : les captures ne
// reprennent ainsi aucune photo de presse ni aucun logo. La maison et l'agenda sont inventés (voir « Démonstration »).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome } from './browser.mjs';
import { defaultConfig, normalize, newSection, youtubeSection, youtubeFeedURL, feedSource, hassEntity, stockSymbol, calendarSource, league, newPage, categorySection, digestRole, FEED_CATALOG } from '../public/shared.js';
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
  'Thermostat': 'Thermostat', 'Aspirateur': 'Vacuum', 'Scène du soir': 'Evening scene', 'Dollar canadien': 'Canadian dollar', 'Dentiste': 'Dentist', 'Réunion du mardi': 'Tuesday meeting', 'Souper chez Camille': 'Dinner at Camille’s', 'Cours de natation': 'Swimming lesson', 'Vacances': 'Holidays', 'Famille': 'Family' };
const translator = (lang) => (text) => (lang === 'en' ? DEMO[text] ?? EN[text] ?? text : text);

/** Faux Home Assistant et faux agenda, servis par ce script : aucune vraie maison ne figure dans les captures. */
async function demoServer() {
  const states = { 'sensor.salon': ['21.4', { unit_of_measurement: '°C', device_class: 'temperature' }], 'sensor.chambre': ['43', { unit_of_measurement: '%', device_class: 'humidity' }], 'binary_sensor.entree': ['off', { device_class: 'door' }],
    'light.cuisine': ['on', {}], 'climate.thermostat': ['heat', { current_temperature: 21, temperature: 22 }], 'vacuum.robot': ['docked', { battery_level: 98 }], 'scene.soir': ['unknown', {}] };
  let lang = 'fr';
  const server = http.createServer((q, r) => {
    const entity = /^\/api\/states\/(.+)$/.exec(q.url)?.[1], state = (id) => ({ entity_id: id, state: states[id][0], attributes: { friendly_name: id, ...states[id][1] } });
    if (entity && states[entity]) return r.end(JSON.stringify(state(entity)));
    if (q.url === '/api/states') return r.end(JSON.stringify(Object.keys(states).map(state)));
    if (q.url.startsWith('/agenda')) {
      const tr = translator(lang), at = (day, hour) => { const d = new Date(); d.setDate(d.getDate() + day); d.setHours(hour, hour === 9 ? 30 : 0, 0, 0); return d.toISOString().replace(/[-:]|\.\d+/g, ''); };
      const event = (title, day, hour, place = '') => `BEGIN:VEVENT\r\nUID:${title}\r\nDTSTART:${at(day, hour)}\r\nDTEND:${at(day, hour + 1)}\r\nSUMMARY:${tr(title)}\r\n${place ? `LOCATION:${place}\r\n` : ''}END:VEVENT\r\n`;
      return r.end(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${event('Réunion du mardi', 1, 9, 'Zoom')}${event('Dentiste', 1, 14)}${event('Cours de natation', 2, 17)}${event('Souper chez Camille', 4, 18)}END:VCALENDAR\r\n`);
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
  const second = newPage(tr('Loisirs')), third = newPage(tr('Maison'));
  config.pages.push(second, third);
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
    ['climate.thermostat', 'Thermostat'], ['vacuum.robot', 'Aspirateur'], ['scene.soir', 'Scène du soir']].map(([entity, name]) => hassEntity(entity, tr(name))) });
  calendar.calendar.calendars = [{ ...calendarSource(tr('Famille'), `${home}/agenda-${lang}.ics`) }];
  stocks.stocks.symbols = [stockSymbol('^GSPTSE', 'TSX'), stockSymbol('^GSPC', 'S&P 500'), stockSymbol('CADUSD=X', tr('Dollar canadien')), stockSymbol('GC=F', lang === 'en' ? 'Gold' : 'Or')];
  standings.standings.leagues = [{ ...league(tr('LNH'), 'hockey/nhl'), teams: [{ id: 'MTL', name: 'Montreal Canadiens' }] }];
  config.sections.push(youtube, ...extras, standings, hass, calendar, stocks);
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

  // Menu d'une carte
  await browser.run(`const card = [...document.querySelectorAll('.card')].find((c) => c.querySelector('.article-row')); card.scrollIntoView({ block: 'start' }); window.scrollBy(0, -80); ${WAIT(300)} [...card.querySelectorAll('.card-head button')].pop().click(); ${WAIT(400)}`);
  await shot('menu-carte');
  await browser.run(`document.body.click(); ${CLOSE} window.scrollTo(0, 0); ${WAIT(300)}`);

  // Mode Organiser
  await browser.run(`document.getElementById('btn-edit').click(); ${WAIT(500)}`);
  await shot('organiser');
  await browser.run(`document.getElementById('btn-edit').click(); ${WAIT(300)}`);

  // À lire plus tard : on garde trois articles, puis on ouvre la liste
  await browser.run(`for (const i of [0, 1, 2]) { document.querySelectorAll('[data-act=save]')[i].click(); ${WAIT(600)} } document.getElementById('btn-saved').click(); ${WAIT(500)}`);
  await shot('a-lire-plus-tard');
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
  await pane('Clés partagées', 'reglages-cles', 1800);
  await pane('État des sources', 'reglages-sources', 1800);
  await pane('Sauvegarde', 'reglages-sauvegarde');
  await browser.run(CLOSE + WAIT(400));

  // Mode affichage
  await browser.open('/?affichage=1', 3000);
  await settled();
  await shot('mode-affichage');

  // Téléphone
  await browser.viewport(390, 844, 2, true);
  await browser.open('/', 3000);
  await settled();
  await shot('telephone-tableau-de-bord');
  // Sur un téléphone, les réglages s'ouvrent depuis le menu du compte.
  await browser.run(`document.getElementById('btn-user').click(); ${WAIT(400)} ${CLICK('.menu button', tr('Réglages'))} ${WAIT(800)}`);
  await shot('telephone-reglages');
  await browser.run(`${CLICK('.s-nav-item', tr('Apparence'))} ${WAIT(600)}`);
  await shot('telephone-reglages-rubrique');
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
