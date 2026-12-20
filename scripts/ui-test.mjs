#!/usr/bin/env node
// Essai de l'interface dans un vrai navigateur (Chrome sans fenêtre) : connexion, articles, clavier, pages, réglages,
// téléphone. Tout est local : une installation neuve dans un dossier temporaire, et des fils servis par ce script.
//
// Usage : node scripts/ui-test.mjs            (CHROME=… pour un navigateur rangé ailleurs)
// En cas d'échec, une capture de la page est laissée à côté (LOOKOUT_SHOT=dossier, sinon le dossier temporaire).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from './browser.mjs';
import { KINDS, newPage, newSection, feedSource, youtubeSection, league, hassEntity, commuteRoute, calendarSource, stockSymbol, linkItem, imageItem, noteItem, mailAccount, mediaService, metricSource, metricItem, followedShow, watchedPage } from '../public/shared.js';
import { dateKey } from '../public/due.js';
import { zip } from '../tests/fixtures/gtfs.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ACCOUNT = { name: 'Alex', password: 'essai-interface-1' };
const freePort = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });

let passed = 0;
function check(what, ok, detail = '') {
  if (!ok) throw new Error(`${what}${detail === '' ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
  passed++;
  console.log(`  ✓ ${what}`);
}
const step = (title) => console.log(`\n${title}`);

// --- Transport en commun : un autobus aux 10 minutes, jour et nuit (trajet « à fréquence ») ---
const GTFS = zip([
  ['agency.txt', 'agency_id,agency_name,agency_url,agency_timezone\nE,Transport d’essai,https://exemple.test,America/Toronto\n'],
  ['routes.txt', 'route_id,agency_id,route_short_name,route_long_name,route_type,route_color,route_text_color\nR7,E,7,Des Pins,3,009EE0,FFFFFF\n'],
  ['stops.txt', 'stop_id,stop_code,stop_name,stop_lat,stop_lon,location_type,parent_station\nP1,50001,Des Pins / Du Parc,0,0,0,\nP2,50002,Terminus des Pins,0,0,0,\n'],
  ['trips.txt', 'route_id,service_id,trip_id,trip_headsign,direction_id\nR7,TOUS,B7,Ouest,0\n'],
  ['stop_times.txt', 'trip_id,arrival_time,departure_time,stop_id,stop_sequence\nB7,00:00:00,00:00:00,P1,1\nB7,00:10:00,00:10:00,P2,2\n'],
  ['frequencies.txt', 'trip_id,start_time,end_time,headway_secs\nB7,00:00:00,24:00:00,600\n'],
  ['calendar.txt', 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nTOUS,1,1,1,1,1,1,1,20200101,20991231\n'],
]);

// --- Fils : trois sources, douze articles chacune, dont un commun aux deux premières ---
const feeds = http.createServer((q, r) => {
  // L'horaire de transport, et une page à suivre.
  if (q.url === '/gtfs.zip') { r.writeHead(200, { 'Content-Type': 'application/zip' }); return r.end(GTFS); }
  if (q.url === '/suivie') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end('<html><head><title>Billets</title></head><body><main><h1>Billets du concert</h1><ul><li>Vendredi : complet</li><li>Samedi : 12 billets</li></ul></main></body></html>'); }
  // Un site qui annonce son fil, et une image : pour « Suivre un site » et les cartes d'images.
  if (q.url === '/site') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<html><head><title>Un site</title><link rel="alternate" type="application/rss+xml" title="Le fil du site" href="/fil/7"></head><body></body></html>'); }
  if (q.url.startsWith('/image')) { r.writeHead(200, { 'Content-Type': 'image/png' }); return r.end(fs.readFileSync(path.join(ROOT, 'public', 'lookout-180.png'))); }
  if (q.url === '/service') return r.end('ok');
  // Une page à garder, et une maison : Sonarr, Immich, une API de mesures.
  if (q.url === '/page') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end(`<html><head><title>Une recette de tourtière</title></head><body><article><h1>Une recette de tourtière</h1>${'<p>Mélanger la viande hachée, les oignons et les épices, puis laisser mijoter à feu doux pendant une bonne demi-heure.</p>'.repeat(8)}</article></body></html>`); }
  const url = new URL(q.url, 'http://x'), keyed = q.headers['x-api-key'] === 'cle-maison', reply = (value) => { r.writeHead(keyed || url.pathname === '/mesures' || url.pathname.startsWith('/prom/') ? 200 : 401, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify(value)); };
  // Un téléchargement en cours ; un Prometheus qui suit deux machines (la seconde sans capteur de température).
  if (url.pathname === '/sonarr/api/v3/queue') return reply({ records: [{ id: 5, downloadId: 'd5', series: { title: 'La série du soir' }, episode: { seasonNumber: 2, episodeNumber: 4, title: 'La suite' }, size: 100, sizeleft: 38, status: 'downloading', trackedDownloadState: 'downloading', estimatedCompletionTime: new Date(Date.now() + 30 * 60e3).toISOString() }] });
  if (url.pathname === '/prom/api/v1/query') {
    const query = url.searchParams.get('query') ?? '', vector = (list) => ({ status: 'success', data: { resultType: 'vector', result: list.map(([metric, value]) => ({ metric, value: [Date.now() / 1000, String(value)] })) } });
    const machines = [{ job: 'Maison', instance: 'maison:9100', nodename: 'maison' }, { job: 'NAS', instance: 'nas:9100', nodename: 'nas' }];
    return reply(query === 'node_uname_info' ? vector(machines.map((m) => [m, 1])) : query.includes('windows_os_info') || query.includes('container_cpu_usage_seconds_total') ? vector([]) : query.includes('node_hwmon_temp_celsius') && query.startsWith('count') ? vector([[{ instance: 'maison:9100' }, 2]])
      : query.startsWith('count by (instance) (node_filesystem') ? vector(machines.map((m) => [{ instance: m.instance }, 1])) : vector([[{}, 12]]));
  }
  if (url.pathname === '/sonarr/api/v3/calendar') return reply([{ id: 1, seriesId: 7, seasonNumber: 2, episodeNumber: 3, title: 'Le retour', airDateUtc: new Date(Date.now() + 3600e3).toISOString(), hasFile: true, series: { title: 'La série du soir', titleSlug: 'la-serie', network: 'ICI Télé' } }]);
  if (/^\/sonarr\/api\/v3\/mediacover\/7\/|^\/immich\/api\/assets\/.*\/thumbnail$/.test(url.pathname)) { r.writeHead(keyed ? 200 : 401, { 'Content-Type': 'image/png' }); return r.end(fs.readFileSync(path.join(ROOT, 'public', 'lookout-180.png'))); }
  if (url.pathname === '/immich/api/memories') return reply([2021, 2019].map((year, i) => ({ type: 'on_this_day', data: { year }, assets: [{ id: `00000000-0000-4000-8000-00000000000${i}`, type: 'IMAGE', localDateTime: `${year}-12-01T10:00:00.000Z` }] })));
  if (url.pathname === '/mesures') return reply({ disque: 93.4, salon: 21.6 });
  if (q.url === '/agenda.ics') {
    const at = (minutes) => new Date(Date.now() + minutes * 60e3).toISOString().replace(/[-:]|\.\d+/g, ''), event = (id, title, from, to, ...more) => ['BEGIN:VEVENT', `UID:${id}`, `DTSTART:${at(from)}`, `DTEND:${at(to)}`, `SUMMARY:${title}`, ...more, 'END:VEVENT'];
    r.writeHead(200, { 'Content-Type': 'text/calendar' });
    return r.end(['BEGIN:VCALENDAR', ...event('a', 'Réunion d’équipe', 5, 65, 'X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij'), ...event('b', 'Dentiste', 24 * 60, 25 * 60, 'LOCATION:123\\, rue des Érables', 'DESCRIPTION:Apporter la carte.\\nPlan : https://exemple.test/plan'), 'END:VCALENDAR'].join('\r\n'));
  }
  const n = Number(/\d+/.exec(q.url)?.[0] ?? 0), now = Date.now();
  // Les fils 20 et 21 sont deux médias (deux sites) qui racontent une même nouvelle, chacun à sa façon (un titre repris mot pour mot
  // serait une dépêche, qui ne compte pas comme un second média) : pour L'essentiel et sa couverture complète.
  if (n >= 20) {
    const titles = n === 20 ? ['Le nouveau pont du port ouvrira au printemps', 'Les pommiers fleurissent tôt cette année'] : ['Le nouveau pont du port ouvrira ses voies au printemps', 'Un orchestre de jeunes part en tournée'];
    const site = n === 20 ? 'courrier-essai.test' : 'gazette-essai.test';
    r.writeHead(200, { 'Content-Type': 'application/rss+xml; charset=utf-8' });
    return r.end(`<rss><channel><title>Média ${n}</title>${titles.map((title, i) => `<item><title>${title}</title><link>https://${site}/${i}</link><guid>m${n}-${i}</guid><description>Ce que le média ${n} en dit.</description><pubDate>${new Date(now - (i + 1) * 900e3 - n * 1000).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`);
  }
  const items = Array.from({ length: 12 }, (_, i) => {
    const shared = i === 0 && n < 2, title = shared ? `Une tempête de neige paralyse ${n ? 'toute ' : ''}la région de Québec` : `Nouvelle numéro ${i} du fil ${n}, avec un titre assez long pour être coupé sur deux lignes au moins`;
    return `<item><title>${title}</title><link>${shared ? `https://journal-${n}.test/tempete` : `http://127.0.0.1/${n}/${i}`}</link><guid>${n}-${i}</guid><description>Chapeau de la nouvelle ${i}.</description><pubDate>${new Date(now - (i + 1) * 600e3 - n * 1000).toUTCString()}</pubDate></item>`;
  });
  r.writeHead(200, { 'Content-Type': 'application/rss+xml; charset=utf-8' });
  r.end(`<rss><channel><title>Fil ${n}</title>${items.join('')}</channel></rss>`);
});
await new Promise((resolve) => feeds.listen(0, '127.0.0.1', resolve));
const feedURL = (n) => `http://127.0.0.1:${feeds.address().port}/fil/${n}`;

// --- Installation neuve ---
// « localhost », et non son adresse : le navigateur y offre les clés d'accès et la lecture hors connexion, comme en HTTPS.
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-interface-')), port = await freePort(), base = `http://localhost:${port}`;
const log = [];
let server;
async function startServer() {
  server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, DATA_DIR: data, PORT: String(port), TZ: 'America/Toronto', LOOKOUT_PASSWORD: '' } });
  for (const stream of [server.stdout, server.stderr]) stream.on('data', (x) => log.push(String(x)));
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${base}/healthz`)).ok) break; } catch { /* pas encore prêt */ } await sleep(150); }
}
const stopServer = () => (server.exitCode === null && !server.killed ? new Promise((resolve) => { server.once('exit', resolve); server.kill(); }) : Promise.resolve());
await startServer();

let cookie = '';
async function call(pathname, method = 'GET', body) {
  const response = await fetch(base + pathname, { method, headers: { 'X-Requested-With': 'lookout', 'Content-Type': 'application/json', Cookie: cookie }, body: body && JSON.stringify(body) });
  const set = response.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  const answer = await response.json();
  if (!response.ok) throw new Error(`${method} ${pathname} : ${answer.error}`);
  return answer;
}

let browser = null;
try {
  browser = await launchChrome({ base, port: await freePort() });
  // L'écran de connexion suit la langue du navigateur : elle est fixée, quelle que soit celle de la machine.
  const { userAgent } = await browser.send('Browser.getVersion');
  await browser.send('Emulation.setUserAgentOverride', { userAgent, acceptLanguage: 'fr-CA,fr;q=0.9' });
  const { run, until, press, type, click } = browser;
  const focus = () => run(`const el = document.activeElement; return { tag: el.tagName, act: el.dataset.act ?? null, page: el.dataset.page ?? null, label: el.getAttribute('aria-label'), article: el.closest('[data-article]')?.dataset.article ?? null, card: el.closest('.card')?.dataset.id ?? null };`);
  const asked = () => run(`return performance.getEntriesByType('resource').filter((x) => x.name.includes('/api/section/')).length`);
  const settled = () => until(`document.querySelectorAll('.card').length > 0 && !document.querySelector('.card .skeleton') && !document.querySelector('.tool.spinning')`, 'cartes chargées');
  /** Défauts qui ne dépendent pas de l'écran montré. */
  const audit = async (where) => {
    const found = await run(`const out = [], shown = (el) => el.getClientRects().length > 0;
      for (const el of document.querySelectorAll('a a, a button, button a, button button, a input, label button')) out.push('commandes imbriquées : ' + el.outerHTML.slice(0, 80));
      for (const el of document.querySelectorAll('button, a[href], input, select, textarea')) if (shown(el) && !(el.getAttribute('aria-label') || el.labels?.length || el.textContent.trim() || el.title || el.closest('label'))) out.push('sans nom : ' + el.outerHTML.slice(0, 100));
      for (const el of document.querySelectorAll('img:not([alt])')) out.push('image sans alt');
      for (const el of document.querySelectorAll('[role=dialog]')) { const id = el.getAttribute('aria-labelledby'); if (!(el.getAttribute('aria-label') || (id && document.getElementById(id)?.textContent.trim()))) out.push('fenêtre sans nom'); }
      const ids = [...document.querySelectorAll('[id]')].map((x) => x.id); for (const id of new Set(ids)) if (ids.filter((x) => x === id).length > 1) out.push('id en double : ' + id);
      if (document.documentElement.scrollWidth > innerWidth + 1) out.push('défilement horizontal : ' + document.documentElement.scrollWidth);
      return [...new Set(out)];`);
    check(`${where} : commandes nommées et distinctes, rien ne déborde`, found.length === 0, found);
  };

  step('Première visite');
  await browser.viewport(1280, 860, 1);
  await browser.open('/', 600);
  await until(`document.querySelector('.auth-card')`, 'écran de création du compte');
  check('le compte administrateur est proposé', (await run(`return document.querySelectorAll('.auth-card input[type=password]').length`)) === 2);
  await audit('création du compte');

  // Installation prête : deux pages de fils locaux, sans rien demander à l'extérieur.
  await call('/api/auth/setup', 'POST', ACCOUNT);
  const config = await call('/api/config');
  Object.assign(config.general, { onboarded: true, displayName: 'Alex', appearance: 'light', language: 'fr' });
  config.pages = [newPage('Accueil'), newPage('Techno')];
  const section = (title, page, feedsOf, extra = {}) => { const s = newSection('feed', { title, page: config.pages[page].id, maxItems: 5, ...extra }); s.feed.sources = feedsOf.map((n) => feedSource(`Fil ${n}`, feedURL(n))); return s; };
  config.sections = [section('Nouvelles', 0, [0, 1]), section('Titres', 0, [1]), section('Autres', 1, [2])];
  config.sections[1].feed.layout = 'compact';
  await call('/api/config?replace=1', 'PUT', config);

  step('Connexion');
  await browser.open('/', 600);
  await until(`document.querySelector('.auth-card input[name=password]')`, 'écran de connexion');
  await click('.auth-card input[name=password]');
  await type('mauvais-mot-de-passe');
  await press('Enter');
  await until(`!document.querySelector('.auth-error').hidden`, 'message d’erreur');
  check('un mauvais mot de passe est refusé, et on dit quoi faire', await run(`return [...document.querySelectorAll('.auth-note')].some((x) => !x.hidden && /administrateur/.test(x.textContent))`));
  await run(`const input = document.querySelector('.auth-card input[name=password]'); input.value = ''; input.focus();`);
  await type(ACCOUNT.password);
  await press('Enter');
  await settled();
  check('le tableau de bord s’affiche', (await run(`return document.querySelectorAll('.card').length`)) === 2);
  await audit('tableau de bord');

  step('Compteurs des pages');
  // Chaque page a son repère « depuis votre dernière visite » sur l'appareil. Ici, Accueil vient d'être vue, et Techno ne
  // l'a pas été depuis longtemps : tous ses articles non lus sont nouveaux.
  const homePage = config.pages[0].id, technoPage = config.pages[1].id, farSection = config.sections[2];
  const tabCount = (page) => `document.querySelector('.page-tab[data-page="${page}"] .new-count')`;
  const markTechno = (leftAgo) => run(`localStorage.setItem('lookout.reperes', JSON.stringify({ base: Date.now(), pages: { '${technoPage}': { since: 1, left: ${leftAgo ? `Date.now() - ${leftAgo}` : 0} } } }))`);
  // Au retour d'une absence, le serveur sert sa copie pendant qu'il interroge les sources (« refreshing ») : l'onglet d'une
  // autre page compte ce qui est arrivé dès que la mise à jour est finie, et non à la vérification suivante, 30 s plus tard.
  const { identifier: copyFirst } = await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const real = window.fetch; window.farAsks = [];
    window.fetch = async (u, o) => {
      if (!String(u).startsWith('/api/section/${farSection.id}')) return real(u, o);
      window.farAsks.push(Date.now());
      const answer = await real(u, o);
      if (window.farAsks.length > 1) return answer;
      const payload = await answer.json();
      return new Response(JSON.stringify({ ...payload, articles: [], refreshing: true, nextUpdateAt: Date.now() + 1000 }), { headers: { 'Content-Type': 'application/json' } });
    }; }` });
  await markTechno(0);
  await browser.open('/', 600);
  await settled();
  await until(`${tabCount(technoPage)} && window.farAsks.length >= 2`, 'compteur de la page Techno', 12000);
  const [farAsks, farShown] = await run(`return [window.farAsks, ${tabCount(technoPage)}.firstChild.textContent]`);
  check('l’onglet d’une autre page compte ses nouveaux articles dès la fin de la mise à jour du serveur', farAsks[1] - farAsks[0] < 6000 && Number(farShown) > 0, { farAsks, farShown });
  check('chaque page a son repère : Accueil, qu’on vient de voir, n’annonce rien', !(await run(`return Boolean(${tabCount(homePage)})`)));
  await browser.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: copyFirst });
  // Quittée il y a une minute : le chiffre de l'onglet est le nombre de « Nouveau » qu'on voit en ouvrant la page.
  await markTechno(60e3);
  await browser.open('/', 600);
  await settled();
  await until(tabCount(technoPage), 'compteur de Techno, quittée il y a une minute');
  const technoNew = Number(await run(`return ${tabCount(technoPage)}.firstChild.textContent`));
  await run(`document.querySelector('.page-tab[data-page="${technoPage}"]').click()`);
  await until(`document.querySelector('.card[data-id="${farSection.id}"] .article-row')`, 'page Techno');
  check('le chiffre d’un onglet est le nombre de « Nouveau » de sa page', technoNew > 0 && (await run(`return document.querySelectorAll('.card[data-id="${farSection.id}"] .new-pill').length`)) === technoNew, technoNew);
  await run(`document.querySelector('.page-tab[data-page="${homePage}"]').click()`);
  await until(`document.querySelector('.page-tab[aria-current]').dataset.page === '${homePage}'`, 'retour à l’accueil');
  // Quittée depuis plus de dix minutes : seul ce qui est arrivé depuis compte (ici, rien).
  await markTechno(601e3);
  await browser.open('/', 600);
  await settled();
  await until(`performance.getEntriesByType('resource').some((x) => x.name.includes('/api/section/${farSection.id}'))`, 'articles de Techno');
  await sleep(800);
  check('une page quittée depuis dix minutes ne compte plus ce qu’on y avait vu', !(await run(`return Boolean(${tabCount(technoPage)})`)));
  await run(`localStorage.removeItem('lookout.reperes')`);
  await browser.open('/', 600);
  await settled();

  step('Articles');
  check('une même nouvelle n’est montrée qu’une fois, et nomme l’autre source', await run(`return document.body.innerText.split('Une tempête de neige').length === 2 && !!document.querySelector('.a-related, .a-also')`));
  // Deux médias sur le même sujet : le nombre ouvre la couverture complète, comme dans L'essentiel.
  const stormRow = `[...document.querySelectorAll('.article-row')].find((x) => x.textContent.includes('Une tempête de neige'))`;
  check('un sujet couvert par deux médias le dit (« 2 médias »)', await run(`return ${stormRow}?.querySelector('[data-act=story]')?.textContent === '2 médias'`), await run(`return ${stormRow}?.querySelector('.a-meta')?.textContent`));
  await run(`${stormRow}.querySelector('[data-act=story]').click()`);
  await until(`document.querySelectorAll('.dialog .story-list .day-label').length === 2`, 'couverture d’un sujet des fils');
  check('la couverture d’un sujet des fils montre ses deux articles, avec leurs résumés', await run(`const d = document.querySelector('.dialog'); return d.querySelectorAll('.story-item').length === 2 && d.querySelectorAll('.story-item .a-summary').length === 2`));
  await press('Escape');
  await until(`!document.querySelector('.dialog')`, 'couverture fermée');
  check('le lien d’un article couvre toute sa rangée', await run(`const row = document.querySelector('.article-row'), r = row.getBoundingClientRect(); return [[4, 4], [r.width - 4, r.height - 4], [r.width / 2, r.height - 3]].every(([x, y]) => document.elementFromPoint(r.left + x, r.top + y)?.closest('.row-link')?.closest('.article-row') === row)`));
  const first = await run(`return document.querySelector('.article-row').dataset.article`);
  await click('.article-row .a-title', { button: 'right' });
  await until(`document.querySelector('.menu')`, 'menu contextuel');
  await run(`[...document.querySelectorAll('.menu button')].find((x) => x.textContent === 'Marquer comme lu').click()`);
  await until(`document.querySelector('[data-article="${first}"]').classList.contains('read')`, 'article marqué comme lu');
  check('le menu contextuel marque un article comme lu', true);
  await run(`document.querySelectorAll('.article-row')[1].querySelector('[data-act=save]').focus()`);
  const before = await focus();
  await press('Enter');
  await until(`!document.getElementById('btn-saved').hidden`, 'liste « à lire plus tard »');
  check('« À lire plus tard » au clavier : le focus reste sur le même bouton', JSON.stringify(await focus()) === JSON.stringify(before) && (await run(`return document.activeElement.getAttribute('aria-pressed')`)) === 'true', await focus());
  await sleep(1300);
  check('l’état de lecture est enregistré sur le serveur', (await call('/api/section/' + config.sections[0].id)).articles.find((a) => a.id === first)?.read === true);

  step('Clavier');
  await run(`document.querySelector('.card [data-act=options]').focus()`);
  await press('Enter');
  await until(`document.querySelector('.menu')`, 'menu de la carte');
  check('un menu prend le focus, et le reste ne répond plus', (await focus()).tag === 'BUTTON' && await run(`return document.activeElement.closest('.menu') !== null && document.getElementById('main').inert`));
  await press('End');
  check('« Fin » mène au dernier choix', await run(`const all = [...document.querySelectorAll('.menu button')]; return document.activeElement === all.at(-1)`));
  await press('Escape');
  check('Échap le referme et rend le focus', (await focus()).act === 'options' && await run(`return !document.getElementById('main').inert`));
  await run(`document.activeElement.blur()`);
  await press('/');
  await until(`document.activeElement.classList.contains('search-input')`, 'champ de recherche');
  await type('tempete');
  await until(`document.querySelector('.search-item')`, 'résultat de recherche, accents ou non');
  await audit('recherche');
  await press('Escape');
  await run(`document.activeElement.blur()`);
  await press('j');
  await press('j');
  const second = await run(`return document.querySelectorAll('.card .article-row')[1].dataset.article`);
  check('J mène d’un article au suivant', (await focus()).article === second, await focus());
  await press('u');
  await until(`document.querySelector('[data-article="${second}"]').classList.contains('read')`, 'article marqué comme lu');
  await press('v');
  await until(`document.querySelector('.dialog.reader')`, 'lecteur');
  await press('Escape');
  await run(`document.activeElement.blur()`);
  await press('h');
  await until(`document.querySelector('.saved-item')`, 'historique');
  check('un article ouvert est dans l’historique', (await call('/api/history')).some((a) => a.id === second));
  await audit('historique');
  await press('Escape');
  await click('.article-row .a-title', { button: 'right' });
  await until(`document.querySelector('.menu')`, 'menu contextuel');
  await run(`[...document.querySelectorAll('.menu button')].find((x) => x.textContent.startsWith('Masquer Fil')).click()`);
  await until(`document.querySelector('.toast')`, 'message « Annuler »');
  await sleep(900);
  check('masquer une source depuis un article', (await call('/api/config')).sections[0].feed.sources.filter((x) => !x.enabled).length === 1);
  await run(`document.querySelector('.toast .btn').click()`);
  await sleep(900);
  check('et y revenir', (await call('/api/config')).sections[0].feed.sources.every((x) => x.enabled));

  step('Pages');
  const requests = await asked();
  await run(`document.activeElement.blur()`);
  await press('ArrowRight');
  await until(`document.querySelector('.page-tab[aria-current]').dataset.page === '${config.pages[1].id}'`, 'seconde page');
  await settled();
  const visited = await asked();
  await press('1');
  await until(`document.querySelector('.page-tab[aria-current]').dataset.page === '${config.pages[0].id}'`, 'première page');
  await press('2');
  await sleep(400);
  check('changer de page ne redemande pas ce qui est à jour', (await asked()) === visited && visited - requests <= 1, { requests, visited, now: await asked() });
  await run(`document.querySelector('.page-tab[aria-current]').focus()`);
  await press('ArrowLeft');
  await sleep(200);
  check('les flèches suivent les onglets, focus compris', (await focus()).page === config.pages[0].id);
  await run(`document.querySelector('.card [data-act=options]').focus()`);
  await press('Tab');
  check('Tab mène des commandes de la carte au premier article', (await focus()).act === 'open', await focus());
  await press('ArrowRight');
  await sleep(200);
  check('une flèche dans un article ne change pas de page', await run(`return document.querySelector('.page-tab[aria-current]').dataset.page === '${config.pages[0].id}'`));

  step('Réglages');
  await run(`document.getElementById('btn-settings').click()`);
  await until(`document.querySelector('.settings')`, 'réglages');
  const tabs = await run(`return document.querySelectorAll('.s-nav-item').length`);
  for (let i = 0; i < tabs; i++) {
    await run(`document.querySelectorAll('.s-nav-item')[${i}].click()`);
    await until(`!document.querySelector('.settings .spinner')`, 'rubrique chargée');
    await audit(`réglages, ${await run(`return document.querySelector('.settings-head h2').textContent`)}`);
  }
  const tab = (label) => run(`[...document.querySelectorAll('.s-nav-item')].find((x) => x.textContent.includes(${JSON.stringify(label)})).click()`);
  await tab('Apparence');
  await run(`[...document.querySelectorAll('.seg button')].find((x) => x.textContent === 'Sombre').click()`);
  await until(`document.documentElement.dataset.theme === 'dark'`, 'thème sombre');
  check('un réglage s’applique tout de suite', true);
  await tab('Général');
  await run(`document.querySelector('input[aria-label="Raccourcis à une seule touche"]').click()`);
  await sleep(900);
  check('et il est enregistré', (await call('/api/config')).general.singleKeys === false && (await call('/api/config')).general.appearance === 'dark');
  await tab('Clés partagées');
  await until(`document.querySelector('input[name=shared-tmdbKey]')`, 'clés partagées');
  await run(`document.querySelector('input[name=shared-tmdbKey]').focus()`);
  await type('cle-d-essai');
  check('une clé est cachée pendant la saisie', await run(`const input = document.querySelector('input[name=shared-tmdbKey]'); return input.type === 'password' || getComputedStyle(input).webkitTextSecurity === 'disc'`));
  await press('Enter');
  await until(`document.querySelector('input[name=shared-tmdbKey]')?.value === '••••••••'`, 'clé masquée');
  check('une clé enregistrée n’est plus dans la page', !(await run(`return document.documentElement.outerHTML.includes('cle-d-essai') || [...document.querySelectorAll('input')].some((x) => x.value.includes('cle-d-essai'))`)));
  await press('Escape');
  await until(`!document.querySelector('.settings')`, 'réglages fermés');
  await run(`document.activeElement.blur()`);
  await press('e');
  await sleep(150);
  check('les raccourcis à une touche sont désactivés', (await run(`return document.getElementById('btn-edit').getAttribute('aria-pressed')`)) === 'false');

  step('Deux appareils');
  const elsewhere = await call('/api/config');
  elsewhere.sections[0].title = 'Renommée ailleurs';
  await call('/api/config', 'PUT', elsewhere);
  await run(`document.getElementById('btn-edit').click()`);
  await run(`[...document.querySelectorAll('.card')].find((x) => x.dataset.id === '${config.sections[1].id}').querySelector('[aria-label="Changer la largeur"]').click()`);
  await until(`document.body.innerText.includes('Renommée ailleurs')`, 'réglage venu d’ailleurs');
  await sleep(700);
  const both = await call('/api/config');
  check('deux changements faits en même temps sont gardés tous les deux', both.sections[0].title === 'Renommée ailleurs' && both.sections[1].span === 2, both.sections.map((s) => [s.title, s.span]));
  await run(`document.getElementById('btn-edit').click()`);

  step('Liens, images, notes, courriels');
  const before3 = await call('/api/config'), daily = newPage('Quotidien'), here = `http://127.0.0.1:${feeds.address().port}`;
  const add = (kind, title, options) => { const x = newSection(kind, { title, page: daily.id }); Object.assign(x[kind], options); before3.sections.push(x); return x; };
  add('links', 'Services', { items: [linkItem('Ici', `${here}/service`), linkItem('Muet', 'http://127.0.0.1:1/')] });
  const list = add('notes', 'Épicerie', { mode: 'list', items: [noteItem('Lait')] }), note = add('notes', 'Pense-bête', { mode: 'note', text: 'Première ligne' });
  add('image', 'Vue', { items: [imageItem('Cour', `${here}/image.png`), { ...imageItem('Par le serveur', `${here}/image2.png`), proxy: true }] });
  add('mail', 'Courriels', { accounts: [{ ...mailAccount(), name: 'Maison', host: '127.0.0.1', port: 1, security: 'none', user: 'moi', password: 'secret-courriel' }] });
  before3.pages.push(daily);
  before3.general.singleKeys = true;
  await call('/api/config', 'PUT', before3);
  await browser.open('/', 600);
  await settled();
  await run(`document.querySelector('.page-tab[data-page="${daily.id}"]').click()`);
  await until(`document.querySelectorAll('.card').length === 5`, 'page du quotidien');
  await settled();
  await until(`document.querySelector('.link-tile .status-dot.up') && document.querySelector('.link-tile .status-dot.down')`, 'état des services');
  check('un service qui répond et un autre qui se tait', true);
  await until(`[...document.querySelectorAll('.images img')].filter((x) => x.naturalWidth > 0).length === 2`, 'images');
  check('une image directe, et une autre prise par le serveur', true);
  await audit('page du quotidien');
  await run(`document.querySelector('.images .picture').click()`);
  await until(`document.querySelector('.picture-dialog img')?.naturalWidth > 0`, 'image en grand');
  await audit('image en grand');
  await press('Escape');
  await run(`document.querySelector('.card[data-id="${list.id}"] .note-add').focus()`);
  await type('Beurre');
  await press('Enter');
  await run(`document.querySelector('.card[data-id="${list.id}"] input[type=checkbox]').click()`);
  await run(`const area = document.querySelector('.card[data-id="${note.id}"] textarea'); area.focus(); area.setSelectionRange(area.value.length, area.value.length)`);
  await type(' écrite ici');
  // Ailleurs, au même moment : une ligne de plus, et un élément coché.
  await sleep(900);
  const far = await call('/api/config'), farNote = far.sections.find((x) => x.id === note.id), farList = far.sections.find((x) => x.id === list.id);
  check('une liste et une note s’écrivent dans la carte', farList.notes.items.map((x) => `${x.text}${x.done ? '*' : ''}`).join() === 'Lait*,Beurre' && farNote.notes.text === 'Première ligne écrite ici', [farList.notes.items, farNote.notes.text]);
  farNote.notes.text += '\nLigne d’ailleurs';
  await call('/api/config', 'PUT', far);
  await type(' !');
  await until(`document.querySelector('.card[data-id="${note.id}"] textarea').value.includes('Ligne d’ailleurs')`, 'note venue d’ailleurs');
  await sleep(900);
  check('une note écrite sur deux appareils à la fois garde les deux', (await call('/api/config')).sections.find((x) => x.id === note.id).notes.text === 'Première ligne écrite ici !\nLigne d’ailleurs', (await call('/api/config')).sections.find((x) => x.id === note.id).notes.text);
  await run(`document.activeElement.blur(); document.querySelector('.card[data-id="${list.id}"] [data-act=options]').click()`);
  await until(`document.querySelector('.menu')`, 'menu de la liste');
  check('le menu d’une liste ne commence ni ne finit par un trait', await run(`const menu = document.querySelector('.menu'); return menu.firstElementChild.tagName !== 'HR' && menu.lastElementChild.tagName !== 'HR'`));
  await press('Escape');
  check('un mot de passe de courriel n’est pas dans la page', !(await run(`return JSON.stringify(await (await fetch('/api/config')).json()).includes('secret-courriel')`)));
  await run(`document.activeElement.blur(); document.getElementById('btn-edit').click()`);
  await until(`document.querySelector('.palette .pal')`, 'palette');
  await run(`document.querySelector('.palette .pal').click()`);
  await until(`document.querySelector('.dialog input.field')`, 'suivre un site');
  await audit('suivre un site');
  await type(`127.0.0.1:${feeds.address().port}/site`);
  await press('Enter');
  await until(`[...document.querySelectorAll('.card')].some((x) => x.textContent.includes('du fil 7'))`, 'section du site');
  await sleep(900);
  const followed = (await call('/api/config')).sections.at(-1);
  check('l’adresse d’un site suffit à suivre son fil', followed.title !== '' && followed.feed.sources.map((x) => x.url).join() === `${here}/fil/7`, [followed.title, followed.feed.sources]);
  await run(`document.getElementById('btn-edit').click()`);

  step('Listes, agenda, retour en arrière');
  const fifth = await call('/api/config'), agenda = newSection('calendar', { title: 'Mon agenda', page: daily.id });
  agenda.calendar.calendars = [calendarSource('Perso', `${here}/agenda.ics`)];
  fifth.sections.push(agenda);
  await call('/api/config', 'PUT', fifth);
  await browser.open('/', 600);
  await settled();
  await run(`document.querySelector('.page-tab[data-page="${daily.id}"]').click()`);
  await until(`document.querySelector('.card[data-id="${agenda.id}"] .agenda-row')`, 'agenda');
  await settled();
  const inList = `.card[data-id="${list.id}"]`, items = async () => (await call('/api/config')).sections.find((x) => x.id === list.id).notes.items.map((x) => `${x.text}${x.done ? '*' : ''}`).join();
  const ofItem = async (text, label) => {
    await run(`[...document.querySelectorAll('${inList} .note-row')].find((x) => x.textContent.includes(${JSON.stringify(text)})).querySelector('.note-more').click()`);
    await until(`document.querySelector('.menu')`, 'menu de l’élément');
    await run(`[...document.querySelectorAll('.menu button')].find((x) => x.textContent === ${JSON.stringify(label)}).click()`);
  };
  await run(`document.querySelector('${inList} .note-add').focus()`);
  await type('Voir https://exemple.test/recette.');
  await press('Enter');
  await ofItem('Voir', 'Monter');
  await ofItem('Beurre', 'Modifier');
  await until(`document.activeElement.classList.contains('note-edit')`, 'correction d’un élément');
  await type('Beurre doux');
  await press('Enter');
  await sleep(900);
  check('un élément de liste se modifie et se déplace', (await items()) === 'Lait*,Voir https://exemple.test/recette.,Beurre doux', await items());
  check('une adresse y est un lien', (await run(`return document.querySelector('${inList} .note-row a').href`)) === 'https://exemple.test/recette');
  // À la souris, par la poignée : « Beurre doux » passe devant.
  const spot = (sel) => run(`const r = [...document.querySelectorAll('${inList} .note-row')].find((x) => x.textContent.includes(${JSON.stringify(sel)})); r.scrollIntoView({ block: 'center' }); const g = r.querySelector('.note-grip').getBoundingClientRect(), b = r.getBoundingClientRect(); return { x: g.x + g.width / 2, y: g.y + g.height / 2, top: b.top, bottom: b.bottom };`);
  const grip = await spot('Beurre'), goal = (await spot('Voir')).top - 6, from = (await spot('Beurre')), mouse = (kind, y) => browser.send('Input.dispatchMouseEvent', { type: kind, x: from.x, y, button: 'left', buttons: kind === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  await mouse('mousePressed', from.y);
  for (let i = 1; i <= 6; i++) await mouse('mouseMoved', from.y + ((goal + (from.y - grip.y) - from.y) * i) / 6);
  await mouse('mouseReleased', goal + (from.y - grip.y));
  await sleep(900);
  check('et se glisse par sa poignée', (await items()) === 'Lait*,Beurre doux,Voir https://exemple.test/recette.', await items());
  check('une réunion qui commence se rejoint de la carte', (await run(`return document.querySelector('.agenda-row .join')?.href`)) === 'https://meet.google.com/abc-defg-hij');
  await run(`[...document.querySelectorAll('.agenda-open')].find((x) => x.textContent.includes('Dentiste')).click()`);
  await until(`document.querySelector('.dialog.event')`, 'détails du rendez-vous');
  check('les détails d’un rendez-vous : lieu, description, lien', await run(`const d = document.querySelector('.dialog.event'); return d.textContent.includes('123, rue des Érables') && d.textContent.includes('Apporter la carte.') && !!d.querySelector('.event-text a[href="https://exemple.test/plan"]')`));
  await audit('détails d’un rendez-vous');
  await press('Escape');
  // Annuler ne défait que le geste annulé : ce qui a été fait entre-temps reste.
  await run(`document.querySelector('.card[data-id="${note.id}"] [data-act=options]').click()`);
  await until(`document.querySelector('.menu')`, 'menu de la note');
  await run(`[...document.querySelectorAll('.menu button')].find((x) => /^Masquer/.test(x.textContent)).click()`);
  await until(`!document.querySelector('.card[data-id="${note.id}"]')`, 'note masquée');
  await run(`[...document.querySelectorAll('${inList} .note-row')].find((x) => x.textContent.includes('Beurre')).querySelector('input').click()`);
  await run(`[...document.querySelectorAll('.toast button')].find((x) => x.textContent === 'Annuler').click()`);
  await until(`document.querySelector('.card[data-id="${note.id}"]')`, 'note revenue');
  await sleep(900);
  check('« Annuler » garde ce qui a été fait entre-temps', (await items()).includes('Beurre doux*'), await items());
  // Un mot masqué partout, depuis un article.
  await run(`document.querySelector('.page-tab[data-page="${config.pages[0].id}"]').click()`);
  await until(`document.body.innerText.includes('Une tempête de neige')`, 'article à masquer');
  await settled();
  await run(`window.scrollTo(0, 0)`);
  await sleep(400);
  await click('.article-row .a-title', { button: 'right' });
  await until(`document.querySelector('.menu')`, 'menu contextuel');
  await run(`[...document.querySelectorAll('.menu button')].find((x) => /^Masquer un mot/.test(x.textContent)).click()`);
  await until(`document.querySelector('.dialog input.field')`, 'mot à masquer');
  await type('tempête');
  await press('Enter');
  await until(`!document.body.innerText.includes('Une tempête de neige')`, 'article masqué');
  await sleep(900);
  check('un mot masqué l’est partout', (await call('/api/config')).general.muteKeywords === 'tempête');
  // Les réglages d'avant.
  await run(`document.getElementById('btn-settings').click()`);
  await until(`document.querySelector('.settings')`, 'réglages');
  await tab('Mes données');
  await until(`[...document.querySelectorAll('.settings .btn')].some((x) => x.textContent === 'Revenir…')`, 'versions précédentes');
  await audit('versions précédentes');
  await run(`[...document.querySelectorAll('.settings .btn')].filter((x) => x.textContent === 'Revenir…').at(-1).click()`);
  await until(`document.querySelector('.dialog .btn.danger, .dialog .btn.primary')`, 'confirmation');
  await run(`[...document.querySelectorAll('.dialog .btn')].find((x) => x.textContent === 'Revenir').click()`);
  // Le message du mot masqué, avec son propre « Annuler », peut être encore là : on attend celui du retour en arrière.
  await until(`!document.querySelector('.toast').hidden && document.querySelector('.toast').textContent.includes('Réglages remis comme ils étaient')`, 'réglages remis');
  const older = await call('/api/config');
  check('on revient aux réglages d’avant', !older.sections.some((x) => x.id === agenda.id) && older.general.muteKeywords !== 'tempête', older.sections.map((x) => x.title));
  await run(`[...document.querySelectorAll('.toast button')].find((x) => x.textContent === 'Annuler').click()`);
  // Une machine lente peut prendre quelques secondes ; sans retour, on dit ce que la page montre.
  let back = null;
  for (let i = 0; i < 80 && !back; i++) { back = (await call('/api/config')).sections.find((x) => x.id === agenda.id) ?? null; if (!back) await sleep(150); }
  const backEvents = back ? await call('/api/section/' + agenda.id) : null;
  check('et l’on peut annuler', back?.calendar.calendars.length === 1 && backEvents?.events.length === 2, back ? backEvents?.error : await run(`return [...document.querySelectorAll('.toast, .notice')].map((x) => x.textContent).join(' | ') || 'rien à l’écran'`));
  await press('Escape');

  // La liste et les mots masqués reprennent ce que la suite attend.
  const sixth = await call('/api/config');
  sixth.sections.find((x) => x.id === list.id).notes.items = [{ ...noteItem('Lait'), done: true }, noteItem('Beurre')];
  sixth.general.muteKeywords = '';
  await call('/api/config', 'PUT', sixth);

  step('Lecteur');
  await browser.open('/', 600);
  await settled();
  await run(`document.querySelector('.page-tab[data-page="${config.pages[0].id}"]').click()`);
  await settled();
  // Le texte vient d'un site : il est donné ici, comme la voix de l'appareil.
  await run(`const real = window.fetch; window.realFetch = real; const page = { url: 'https://journal.test/a', title: 'Un titre', site: 'Le Journal', lang: 'fr', image: null, locked: true, words: 12, blocks: [{ type: 'p', text: 'Première phrase. Un lien, du gras.', runs: [{ t: 'Première phrase. ' }, { t: 'Un lien', h: 'https://journal.test/b' }, { t: ', du ' }, { t: 'gras', b: true }, { t: '.' }] }, { type: 'h', text: 'Intertitre' }, { type: 'p', text: 'Dernière phrase.' }] };
    window.fetch = (u, o) => (String(u).split('?')[0] === '/api/reader' || String(u).startsWith('/api/saved-text/') ? Promise.resolve(new Response(JSON.stringify(page), { headers: { 'Content-Type': 'application/json' } })) : real(u, o));
    window.said = [];
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [{ lang: 'fr-CA', localService: true, name: 'Essai' }], cancel() {}, speak(line) { window.said.push(line.text); setTimeout(() => line.onend?.(), 20); }, addEventListener() {} } });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    document.querySelector('.article-row .row-read').click();`);
  await until(`document.querySelector('.reader-body a')`, 'article dans le lecteur');
  check('le lecteur garde les liens et le gras, et dit qu’un article est réservé aux abonnés', await run(`const b = document.querySelector('.reader-body'); return b.querySelector('a').href === 'https://journal.test/b' && b.querySelector('b, strong').textContent === 'gras' && /abonnés/.test(document.querySelector('.dialog.reader').textContent)`));
  await audit('lecteur');
  await run(`[...document.querySelectorAll('.reader-tools .btn')].find((x) => /Écouter/.test(x.textContent + x.getAttribute('aria-label'))).click()`);
  await until(`window.said.length >= 4 && !document.querySelector('.spoken')`, 'lecture à voix haute');
  check('l’article s’écoute du titre à la fin', (await run(`return window.said.join(' | ')`)).endsWith('Intertitre | Dernière phrase.'), await run(`return window.said.join(' | ')`));
  await press('Escape');
  // Une page qui est une vidéo, sans texte : ce qu'elle est, sa durée, son résumé et le chemin vers le site, sans outils de texte.
  await run(`const video = { url: 'https://journal.test/v', title: 'Une vidéo', site: 'Le Journal', lang: 'fr', image: 'https://journal.test/large.jpg', words: 0, blocks: [{ type: 'img', src: 'https://journal.test/haute.jpg', alt: '' }], minutes: 1, kind: 'video',
      media: { kind: 'video', seconds: 120, src: null, mime: '', poster: 'https://journal.test/haute-grande.jpg' }, description: 'Ce que montre la vidéo.' };
    window.fetch = (u, o) => (String(u).split('?')[0] === '/api/reader' ? Promise.resolve(new Response(JSON.stringify(video), { headers: { 'Content-Type': 'application/json' } })) : window.realFetch(u, o));
    document.querySelector('.article-row .row-read').click();`);
  await until(`/vidéo/.test(document.querySelector('.reader-body')?.textContent ?? '')`, 'vidéo dans le lecteur');
  check('une page vidéo le dit, avec sa durée, son résumé et un lien vers le site', await run(`const d = document.querySelector('.dialog.reader'), b = d.querySelector('.reader-body'), kids = [...b.children];
    const at = (test) => kids.findIndex(test), image = at((x) => x.matches('figure')), lead = at((x) => x.matches('.reader-lead')), note = at((x) => x.matches('.reader-note'));
    return b.querySelectorAll('figure').length === 1 && image === 0 && lead === 1 && note === 2 && /une vidéo \\(2:00\\)/.test(b.textContent) && /Ce que montre la vidéo/.test(b.textContent) && [...b.querySelectorAll('a.btn')].some((a) => /Voir la vidéo sur le site/.test(a.textContent))
      && !d.querySelector('.reader-tools .btn') && /Vidéo 2:00/.test(d.textContent)`), await run(`return document.querySelector('.dialog.reader').textContent.slice(0, 400)`));
  await press('Escape');

  step('Nouveautés de décembre');
  const seventh = await call('/api/config'), fresh = newPage('Nouveautés'), H = `http://127.0.0.1:${feeds.address().port}`;
  const put = (kind, title, fill) => { const x = newSection(kind, { title, page: fresh.id }); fill?.(x); seventh.sections.push(x); return x; };
  const top = put('top', 'Grands titres', (x) => { x.top.min = 2; }), due = put('notes', 'À faire', (x) => { x.notes.items = [{ ...noteItem('Sortir le bac'), due: dateKey(new Date(Date.now() - 864e5)), repeat: 'week', remind: 'eve' }, { ...noteItem('Plus tard'), due: dateKey(new Date(Date.now() + 40 * 864e5)) }]; });
  const media = put('media', 'Médias', (x) => { x.media.services = [{ ...mediaService('sonarr'), url: `${H}/sonarr`, key: 'cle-maison' }]; }), memories = put('photos', 'Souvenirs', (x) => Object.assign(x.photos, { url: `${H}/immich`, key: 'cle-maison', seconds: 0 }));
  const gauges = put('metrics', 'Mesures', (x) => { const m = { ...metricSource('json'), url: `${H}/mesures` }; x.metrics.sources = [m, { ...metricSource('prometheus'), url: `${H}/prom` }]; x.metrics.items = [metricItem(m.id, { name: 'Disque', query: 'disque', unit: '%', decimals: 0, display: 'gauge', warn: 80, alert: 90 }), metricItem(m.id, { name: 'Salon', query: 'salon', unit: '°C' })]; });
  const quietCard = put('links', 'Tout va bien', (x) => { x.when.mode = 'useful'; x.links.items = [linkItem('Ici', `${H}/service`)]; }), nightCard = put('notes', 'La nuit', (x) => { const hour = new Date().getHours(), two = (n) => String(n % 24).padStart(2, '0'); x.notes.items = [noteItem('Dormir')]; x.when = { mode: 'hours', start: `${two(hour + 5)}:00`, end: `${two(hour + 6)}:00`, days: [0, 1, 2, 3, 4, 5, 6] }; });
  const month = put('calendar', 'Mon mois', (x) => { x.calendar.view = 'month'; x.calendar.calendars = [calendarSource('Perso', `${H}/agenda.ics`)]; });
  seventh.pages.push(fresh);
  await call('/api/config', 'PUT', seventh);
  await browser.open('/', 600);
  await settled();
  const toFresh = async () => { await run(`document.querySelector('.page-tab[data-page="${fresh.id}"]').click()`); await until(`document.querySelector('.card[data-id="${gauges.id}"] .metric')`, 'page des nouveautés'); await settled(); };
  await toFresh();
  const card = (x) => `.card[data-id="${x.id}"]`;
  check('L’essentiel : une nouvelle reprise par deux médias, et leur nombre', await run(`const c = document.querySelector('${card(top)}'); return c.querySelectorAll('.article-row').length === 0 || /2 médias/.test(c.textContent)`));
  check('une carte sans rien à dire, et une autre hors de ses heures, attendent', await run(`return !document.querySelector('${card(quietCard)}') && !document.querySelector('${card(nightCard)}') && /2 cartes en attente/.test(document.getElementById('later').textContent)`));
  await audit('page des nouveautés');
  await run(`document.querySelector('#later button').click()`);
  await until(`document.querySelector('${card(quietCard)}') && document.querySelector('${card(nightCard)}')`, 'cartes en attente montrées');
  await run(`document.querySelector('#later button').click()`);
  await until(`!document.querySelector('${card(quietCard)}')`, 'cartes en attente cachées');
  await run(`document.getElementById('btn-edit').click()`);
  await until(`document.querySelector('${card(nightCard)} .when-note')`, 'cartes montrées pour les organiser');
  check('en mode « Organiser », tout se voit', true);
  await run(`document.getElementById('btn-edit').click()`);
  check('les affiches et les photos passent par le serveur, sans la clé', await run(`return [...document.querySelectorAll('${card(media)} img, ${card(memories)} img')].every((x) => x.src.startsWith(location.origin)) && !document.documentElement.outerHTML.includes('cle-maison')`) && !JSON.stringify(await call('/api/config')).includes('cle-maison'));
  await until(`[...document.querySelectorAll('${card(media)} img, ${card(memories)} img')].filter((x) => x.naturalWidth > 0).length === 2`, 'affiche et photo');
  await run(`document.querySelector('${card(memories)} [aria-label="Photo suivante"]').click()`);
  await until(`document.querySelector('.memory-at').textContent === '2 / 2'`, 'photo suivante');
  check('une affiche et des souvenirs', /Il y a \d+ ans/.test(await run(`return document.querySelector('.memory-text').textContent`)));
  check('un téléchargement en cours : sa progression et l’heure de fin', await run(`const row = document.querySelector('${card(media)} .show.download'); return Boolean(row) && /62.%/.test(row.textContent) && /fin vers/.test(row.textContent) && row.querySelector('[role=progressbar]').getAttribute('aria-valuenow') === '62'`));
  const mediaNow = await call(`/api/section/${media.id}`);
  check('une carte Médias qui télécharge se met à jour toutes les deux minutes', mediaNow.nextUpdateAt - mediaNow.updatedAt <= 2 * 60e3 + 1000, `${Math.round((mediaNow.nextUpdateAt - mediaNow.updatedAt) / 1000)} s`);
  check('une mesure au-dessus de son seuil', await run(`const m = document.querySelector('${card(gauges)} .metric.is-alert'); return /93.%/.test(m.textContent) && m.querySelector('[role=meter]').getAttribute('aria-valuenow') === '93.4'`));
  // Mesures : un Prometheus qui suit deux machines. On choisit la machine, puis la mesure ; ce qu'elle ne fournit pas est grisé.
  await run(`document.querySelector('${card(gauges)} [data-act=options]').click()`);
  await until(`document.querySelector('.menu')`, 'menu de la carte Mesures');
  await run(`[...document.querySelectorAll('.menu button')].find((x) => /^Configurer/.test(x.textContent)).click()`);
  await until(`[...document.querySelectorAll('.settings button')].some((x) => x.textContent.trim() === 'Prometheus')`, 'réglages de la carte Mesures');
  await run(`[...document.querySelectorAll('.settings button')].find((x) => x.textContent.trim() === 'Prometheus').click()`);
  await until(`[...document.querySelectorAll('.menu button')].some((x) => x.textContent.startsWith('NAS'))`, 'machines du Prometheus');
  check('les machines d’un Prometheus, et toutes à la fois', await run(`const items = [...document.querySelectorAll('.menu button')].map((x) => x.textContent); return items.some((x) => x.startsWith('Maison')) && items.some((x) => x.startsWith('NAS')) && items.some((x) => /Toutes, une ligne par machine/.test(x))`));
  check('sans mesures de conteneurs, pas de modèles cAdvisor', await run(`const menu = document.querySelector('.menu'); return !/cAdvisor/.test(menu.textContent) && /Cibles en panne/.test(menu.textContent)`));
  await run(`[...document.querySelectorAll('.menu button')].find((x) => x.textContent.startsWith('NAS')).click()`);
  await until(`[...document.querySelectorAll('.menu button')].some((x) => x.textContent.startsWith('Processeur — NAS'))`, 'mesures de la machine');
  check('ce qu’une machine ne fournit pas est grisé', await run(`const b = [...document.querySelectorAll('.menu button')].find((x) => x.textContent.startsWith('Température — NAS')); return Boolean(b) && b.disabled && /Aucune donnée/.test(b.textContent)`));
  await run(`[...document.querySelectorAll('.menu button')].find((x) => x.textContent.startsWith('Processeur — NAS')).click()`);
  const addedMetric = async () => (await call('/api/config')).sections.find((x) => x.id === gauges.id).metrics.items.find((x) => x.name === 'Processeur — NAS');
  for (let i = 0; i < 30 && !(await addedMetric()); i++) await sleep(150);
  check('la mesure ajoutée vise sa machine', (await addedMetric())?.query.includes('instance="nas:9100"'), (await addedMetric())?.query);
  await press('Escape');
  // Échéances : en retard, reportée une fois cochée, et l'on peut annuler.
  const dues = async () => (await call('/api/config')).sections.find((x) => x.id === due.id).notes.items.map((x) => x.due);
  check('une échéance en retard', await run(`return document.querySelector('${card(due)} .due.late') !== null`));
  await run(`document.querySelector('${card(due)} input[type=checkbox]').click()`);
  await until(`!document.querySelector('${card(due)} .due.late')`, 'élément reporté');
  await sleep(900);
  const moved = (await dues())[0];
  check('un élément répété, une fois coché, est reporté d’une semaine', moved === dateKey(new Date(Date.now() + 6 * 864e5)), moved);
  await run(`[...document.querySelectorAll('.toast button')].find((x) => x.textContent === 'Annuler').click()`);
  await sleep(900);
  check('et l’on peut revenir en arrière', (await dues())[0] === dateKey(new Date(Date.now() - 864e5)));
  await run(`document.querySelectorAll('${card(due)} .due')[1].click()`);
  await until(`document.querySelector('.dialog input[type=date]')`, 'échéance');
  await audit('échéance');
  await run(`[...document.querySelectorAll('.dialog .btn')].find((x) => /Retirer/.test(x.textContent)).click()`);
  await sleep(900);
  check('une échéance se retire', (await dues())[1] === '');
  // Coup d'œil : une puce mène à sa carte, d'une autre page.
  await run(`document.querySelector('.page-tab[data-page="${config.pages[0].id}"]').click()`);
  await settled();
  await until(`document.querySelector('[data-act=glance-task]')`, 'puce des échéances');
  await run(`document.querySelector('[data-act=glance-task]').click()`);
  await until(`document.querySelector('${card(due)}.just-added')`, 'carte désignée');
  check('une puce du coup d’œil mène à sa carte, sur une autre page', true);
  // Replier.
  await run(`document.querySelector('${card(media)} [data-act=options]').click()`);
  await until(`document.querySelector('.menu')`, 'menu de la carte');
  await run(`[...document.querySelectorAll('.menu button')].find((x) => /^Replier/.test(x.textContent)).click()`);
  await until(`document.querySelector('${card(media)}.folded')`, 'carte repliée');
  await browser.open('/', 600);
  await settled();
  await toFresh();
  check('une carte repliée le reste', await run(`return document.querySelector('${card(media)}.folded') !== null && !document.querySelector('${card(media)} .media')`));
  await run(`document.querySelector('${card(media)} [data-act=unfold]').click()`);
  await until(`document.querySelector('${card(media)} .media')`, 'carte dépliée');
  // Le mois.
  check('l’agenda au mois', (await run(`return document.querySelectorAll('${card(month)} .m-day').length`)) >= 28);
  // Tout voir : les articles de la page, et ce qui y est lu. (Les titres d'essai se ressemblent : sans regroupement.)
  const apart = await call('/api/config');
  apart.general.groupTopics = false;
  await call('/api/config', 'PUT', apart);
  await browser.open('/', 600);
  await settled();
  await run(`document.querySelector('.page-tab[data-page="${config.pages[0].id}"]').click()`);
  await settled();
  await run(`document.activeElement.blur()`);
  await press('t');
  await until(`document.querySelector('.dialog.browse')`, 'tout voir');
  await run(`[...document.querySelectorAll('.dialog.browse .seg button')].find((x) => /^Tous/.test(x.textContent)).click()`);
  await until(`document.querySelectorAll('.dialog.browse .article-row').length > 10`, 'articles de la page');
  await audit('tout voir');
  await run(`document.querySelector('.dialog.browse input[type=search]').focus()`);
  await type('numéro 7');
  await until(`document.querySelectorAll('.dialog.browse .article-row').length < 6`, 'recherche dans la liste');
  check('« Tout voir » montre tous les articles de la page, et on y cherche', await run(`return [...document.querySelectorAll('.dialog.browse .a-title')].every((x) => /numéro 7/.test(x.textContent))`));
  await press('Escape');
  await run(`document.querySelector('.dialog.browse') && [...document.querySelectorAll('.dialog.browse .btn, .dialog.browse .icon-btn')].find((x) => /Fermer/.test(x.textContent + x.getAttribute('aria-label')))?.click()`);
  await until(`!document.querySelector('.dialog.browse')`, 'liste fermée');
  // Garder une page d'ailleurs : collée dans la liste, puis envoyée par un raccourci.
  await run(`document.activeElement.blur()`);
  await press('l');
  await until(`document.querySelector('.dialog input[inputmode=url]')`, 'à lire plus tard');
  await run(`document.querySelector('.dialog input[inputmode=url]').focus()`);
  await type(`${H}/page`);
  await press('Enter');
  await until(`/Gardé|réseau local|impossible/i.test(document.querySelector('.dialog [role=status]:not([hidden])')?.textContent ?? '')`, 'page gardée');
  await audit('à lire plus tard');
  await press('Escape');
  const { made } = await call('/api/keep/key', 'POST', {}), outside = await (await fetch(`${base}/api/keep`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: made, url: 'https://exemple.test/une-recette-de-tourtiere', title: 'Une recette' }) })).json();
  check('un raccourci garde une page, avec sa seule clé', outside.ok === true && (await call('/api/saved')).some((a) => a.link === 'https://exemple.test/une-recette-de-tourtiere'), outside);
  check('une autre clé n’y peut rien', (await fetch(`${base}/api/keep`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'lookout_x', url: 'https://exemple.test/' }) })).status === 401);
  // Journal des notifications : vide ici, aucun appareil n'est abonné.
  await run(`document.activeElement.blur()`);
  await press('n');
  await until(`document.querySelector('.notices-dialog .hint')`, 'journal');
  await audit('journal des notifications');
  await press('Escape');
  // Une adresse « #ouvrir=… » fabriquée ailleurs (un lien piégé) : sans section du profil, rien ne s'ouvre ni n'entre dans
  // l'historique. Avec la section d'une vraie notification, l'article est proposé.
  // (Une adresse chaque fois différente : Lookout est chargé de nouveau, comme dans un nouvel onglet. Changer l'ancre seule ne le relit pas.)
  let openings = 0;
  const opening = (article, section) => browser.open(`/?essai=${++openings}#ouvrir=${encodeURIComponent(JSON.stringify({ article, section }))}`, 600);
  await opening({ id: 'piege', title: 'Article piégé', link: 'https://exemple.test/piege', audio: 'https://exemple.test/piege.mp3' }, 'inconnue');
  await settled();
  await until(`location.hash === ''`, 'adresse lue');
  check('« #ouvrir=… » venu d’ailleurs : rien ne s’ouvre, rien n’entre dans l’historique', (await run(`return !document.querySelector('.player') && !document.querySelector('.toast').textContent.includes('Article piégé')`))
    && !JSON.stringify(await call('/api/history')).includes('piege'));
  const announced = (await call('/api/config')).sections.find((s) => s.kind === 'feed' && s.enabled);
  await opening({ id: 'annonce', title: 'Article annoncé', link: 'https://exemple.test/annonce' }, announced.id);
  await settled();
  await until(`document.querySelector('.toast:not([hidden])')?.textContent.includes('Article annoncé')`, 'article d’une notification proposé');
  check('« #ouvrir=… » d’une vraie notification : l’article est proposé', true);
  // La suite attend les mêmes pages qu'avant.
  const eighth = await call('/api/config');
  eighth.sections = eighth.sections.filter((x) => x.page !== fresh.id);
  eighth.pages = eighth.pages.filter((x) => x.id !== fresh.id);
  eighth.general.groupTopics = true;
  await call('/api/config', 'PUT', eighth);
  await run(`localStorage.setItem('lookout.page', '${config.pages[0].id}')`);

  step('Nouvelles et lecture, et outils');
  const ninth = await call('/api/config'), tools = newPage('Outils');
  const place = (kind, title, fill) => { const x = newSection(kind, { title, page: tools.id }); fill?.(x); ninth.sections.push(x); return x; };
  place('feed', 'Deux médias', (x) => { x.feed.sources = [feedSource('Le Courrier', `${H}/fil/20`), feedSource('La Gazette', `${H}/fil/21`)]; });
  const essential = place('top', 'Grands titres', (x) => { x.top.min = 2; }), watched = place('watch', 'Pages suivies', (x) => { x.watch.pages = [watchedPage('Billets du concert', `${H}/suivie`)]; });
  const wikiCard = place('wiki', 'Wikipédia du jour'), bus = place('transit', 'Autobus', (x) => Object.assign(x.transit, { agency: 'custom', gtfsURL: `${H}/gtfs.zip` })), web = place('search', 'Recherche web');
  ninth.pages.push(tools);
  await call('/api/config', 'PUT', ninth);
  // Wikipédia ne se joint pas d'ici : la page reçoit le flux du jour tel que le serveur le lui donnerait.
  const today = dateKey(), wikiPayload = { kind: 'wiki', error: null, sourceErrors: {}, updatedAt: Date.now(), nextUpdateAt: Date.now() + 3600e3,
    wiki: { lang: 'fr', day: today, date: today, image: null, featured: { title: 'Le castor', url: 'https://fr.wikipedia.org/wiki/Castor', description: 'Rongeur semi-aquatique', extract: 'Le castor est un grand rongeur.', image: null },
      events: [{ year: 1867, text: 'Un événement d’essai.', url: 'https://fr.wikipedia.org/wiki/1867', page: '1867' }], read: [], news: [] } };
  const { identifier } = await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const real = window.fetch, answer = ${JSON.stringify(JSON.stringify(wikiPayload))};
    window.fetch = (u, o) => (String(u).startsWith('/api/section/${wikiCard.id}') ? Promise.resolve(new Response(answer, { headers: { 'Content-Type': 'application/json' } })) : real(u, o)); }` });
  await browser.open('/', 600);
  await settled();
  await run(`document.querySelector('.page-tab[data-page="${tools.id}"]').click()`);
  for (const [what, selector] of [['page suivie', `${card(watched)} .watch-page`], ['Wikipédia du jour', `${card(wikiCard)} .wiki`], ['nouvelle de L’essentiel', `${card(essential)} [data-act=story]`], ['carte Transport en commun', `${card(bus)} .hint`]]) {
    await until(`document.querySelector('${selector}')`, `${what} : ${selector}`, 20000);
  }
  check('Pages suivies, Wikipédia du jour et Transport en commun ont leur carte, pas un squelette', await run(`return ['${watched.id}', '${wikiCard.id}', '${bus.id}'].every((id) => !document.querySelector('.card[data-id="' + id + '"] .skeleton'))
    && document.querySelector('${card(watched)} .watch-page .a-title').textContent === 'Billets du concert' && document.querySelector('${card(wikiCard)} .wiki-featured').textContent.includes('Le castor')`));
  await audit('page des outils');
  // Recherche web : « !w » mène à Wikipédia, dans un nouvel onglet.
  await run(`window.opened = []; window.open = (url) => { window.opened.push(url); return null; }; document.querySelector('${card(web)} .search-box').focus()`);
  await type('!w Québec');
  await until(`document.querySelector('${card(web)} .search-hint').textContent.includes('Wikipédia')`, 'raccourci reconnu');
  await press('Enter');
  check('la recherche web suit son raccourci (« !w ») et ouvre un onglet', (await run(`return window.opened.join()`)) === 'https://fr.wikipedia.org/w/index.php?search=Qu%C3%A9bec', await run(`return window.opened.join()`));
  // Couverture complète : les articles d'une nouvelle de L'essentiel, rangés par média.
  await run(`[...document.querySelectorAll('${card(essential)} .article-row')].find((x) => x.textContent.includes('Le nouveau pont')).querySelector('[data-act=story]').click()`);
  await until(`document.querySelectorAll('.dialog .story-list .day-label').length >= 2`, 'couverture complète');
  check('la couverture complète d’une nouvelle montre ses articles, par média', await run(`const d = document.querySelector('.dialog'); return d.querySelectorAll('.story-item').length === 2 && d.querySelectorAll('.day-label').length === 2 && d.textContent.includes('Le nouveau pont du port ouvrira ses voies au printemps') && d.textContent.includes('Le nouveau pont du port ouvrira au printemps')`));
  await audit('couverture complète');
  await press('Escape');
  await until(`!document.querySelector('.dialog')`, 'couverture fermée');
  // Écouter les nouvelles : la voix de l'appareil est remplacée ici, et elle ne finit jamais sa phrase.
  const firstStory = await run(`return document.querySelector('${card(essential)} .article-row .a-title').textContent.trim()`);
  await run(`window.said = []; Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [{ lang: 'fr-CA', localService: true, name: 'Essai' }], cancel() {}, pause() {}, resume() {}, speak(line) { window.said.push(line.text); }, addEventListener() {} } });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    document.querySelector('${card(essential)} [data-act=options]').click();`);
  await until(`[...document.querySelectorAll('.menu button')].some((x) => x.textContent.includes('Écouter les nouvelles'))`, 'menu de L’essentiel');
  await run(`[...document.querySelectorAll('.menu button')].find((x) => x.textContent.includes('Écouter les nouvelles')).click()`);
  await until(`document.querySelector('.player.briefing') && window.said.length > 0`, 'écoute des nouvelles');
  check('« Écouter les nouvelles » lit la nouvelle de la carte, et la barre la nomme', (await run(`return window.said[0]`)).includes(firstStory) && (await run(`return document.querySelector('.player.briefing').textContent`)).includes(firstStory.slice(0, 30)), await run(`return window.said.join(' | ')`));
  await audit('écoute des nouvelles');
  await run(`document.querySelector('.player.briefing .player-close').click()`);
  await until(`!document.querySelector('.player.briefing')`, 'écoute arrêtée');
  // Transport en commun : un arrêt se cherche dans l'horaire de la société, puis la carte montre ses prochains passages.
  await run(`document.querySelector('${card(bus)} [data-act=options]').click()`);
  await until(`document.querySelector('.menu')`, 'menu de la carte Transport');
  await run(`[...document.querySelectorAll('.menu button')].find((x) => /^Configurer/.test(x.textContent)).click()`);
  await until(`[...document.querySelectorAll('.settings button')].some((x) => x.textContent.includes('Choisir des arrêts'))`, 'réglages du transport');
  await audit('réglages du transport en commun');
  await run(`[...document.querySelectorAll('.settings button')].find((x) => x.textContent.includes('Choisir des arrêts')).click()`);
  await until(`document.querySelector('.dialog input[aria-label="Chercher un arrêt"]')`, 'choix des arrêts');
  await run(`document.querySelector('.dialog input[aria-label="Chercher un arrêt"]').focus()`);
  await type('pins parc');
  const found = `[...document.querySelectorAll('.dialog .pick')].find((x) => x.textContent.includes('Des Pins / Du Parc'))`;
  await until(found, 'arrêt trouvé', 30000);
  check('un arrêt se trouve par ses rues, avec son numéro et ses lignes', await run(`const b = ${found}; return b.textContent.includes('arrêt 50001') && b.querySelector('.transit-route')?.textContent === '7' && b.textContent.includes('Ouest')`));
  await audit('choix des arrêts');
  await run(`${found}.click()`);
  await until(`document.querySelector('.dialog .pick[aria-checked="true"]')`, 'arrêt choisi');
  await run(`[...document.querySelectorAll('.dialog .btn.primary')].find((x) => x.textContent.trim() === 'Terminé').click()`);
  await until(`!document.querySelector('.dialog input[aria-label="Chercher un arrêt"]')`, 'choix fermé');
  const stopsNow = async () => (await call('/api/config')).sections.find((x) => x.id === bus.id).transit.stops.map((x) => `${x.stop} ${x.name} ${x.code}`).join();
  for (let i = 0; i < 30 && (await stopsNow()) === ''; i++) await sleep(150);
  check('l’arrêt choisi est gardé', (await stopsNow()) === 'P1 Des Pins / Du Parc 50001', await stopsNow());
  await press('Escape');
  await until(`document.querySelector('${card(bus)} .transit-stop .transit-lines li')`, 'prochains passages', 40000);
  check('la carte Transport en commun montre les prochains passages de l’arrêt', await run(`const c = document.querySelector('${card(bus)}'); return c.querySelector('.transit-stop h3').textContent.includes('Des Pins / Du Parc') && c.querySelector('.transit-route').textContent === '7'
    && c.querySelector('.transit-sign').textContent === 'Ouest' && c.querySelectorAll('.transit-times > span').length >= 3 && c.textContent.includes('Transport d’essai')`));
  // Règles automatiques, dans « Lecture et filtres ».
  await run(`document.getElementById('btn-settings').click()`);
  await until(`document.querySelector('.s-nav-item')`, 'réglages');
  await run(`[...document.querySelectorAll('.s-nav-item')].find((x) => x.textContent.trim() === 'Lecture et filtres').click()`);
  await until(`[...document.querySelectorAll('.settings button')].some((x) => x.textContent.includes('Ajouter une règle'))`, 'règles automatiques');
  await run(`[...document.querySelectorAll('.settings button')].find((x) => x.textContent.includes('Ajouter une règle')).click()`);
  await until(`document.querySelector('.settings input[aria-label="Mots de la règle"]')`, 'nouvelle règle');
  await run(`document.querySelector('.settings input[aria-label="Mots de la règle"]').focus()`);
  await type('pont');
  await audit('règles automatiques');
  const rulesNow = async () => (await call('/api/config')).general.rules ?? [];
  for (let i = 0; i < 30 && !(await rulesNow()).some((x) => x.words === 'pont'); i++) await sleep(150);
  check('une règle automatique s’ajoute : ses mots, et « Garder pour plus tard »', (await rulesNow()).some((x) => x.words === 'pont' && x.keep && x.enabled), await rulesNow());
  // Assistant (MCP) : une clé se crée dans « Mon compte », et un assistant s'en sert pour lire le tableau de bord.
  await run(`[...document.querySelectorAll('.s-nav-item')].find((x) => x.textContent.trim() === 'Mon compte').click()`);
  const inMcp = `[...([...document.querySelectorAll('.settings .group')].find((g) => g.querySelector('h3')?.textContent.trim() === 'Assistant (MCP)')?.querySelectorAll('button') ?? [])]`;
  await until(`${inMcp}.some((x) => x.textContent.trim() === 'Créer')`, 'clé MCP à créer');
  await run(`${inMcp}.find((x) => x.textContent.trim() === 'Créer').click()`);
  await until(`document.querySelector('.dialog .copy-row code')`, 'marche à suivre de l’assistant');
  await audit('brancher un assistant');
  const mcpKey = await run(`return [...document.querySelectorAll('.dialog .copy-row code')].map((x) => x.textContent.split('/mcp/')[1]).find(Boolean)`);
  check('la clé MCP est dans la marche à suivre, et pas dans les réglages', typeof mcpKey === 'string' && mcpKey.length >= 20 && !JSON.stringify(await call('/api/config')).includes(mcpKey));
  const rpc = async (method, params = {}) => {
    const response = await fetch(`${base}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${mcpKey}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
    return { status: response.status, ...(await response.json().catch(() => ({}))) };
  };
  const listed = await rpc('tools/list');
  check('un assistant lit les outils de Lookout avec cette clé', listed.result?.tools?.some((x) => x.name === 'get_briefing'), listed.status);
  const sections = await rpc('tools/call', { name: 'list_sections', arguments: {} });
  check('et les sections du tableau de bord', JSON.stringify(sections.result ?? {}).includes('Pages suivies'), sections.status);
  await run(`[...document.querySelectorAll('.dialog .btn.primary')].find((x) => x.textContent.trim() === 'Fermer').click()`);
  await until(`${inMcp}.some((x) => x.textContent.trim() === 'Retirer')`, 'clé MCP à retirer');
  await run(`${inMcp}.find((x) => x.textContent.trim() === 'Retirer').click()`);
  for (let i = 0; i < 30 && (await rpc('tools/list')).status !== 401; i++) await sleep(150);
  check('une clé retirée ne donne plus accès', (await rpc('tools/list')).status === 401);
  // Widget de l'iPhone : sa propre clé, et le script copié avec l'adresse et la clé.
  const inWidget = inMcp.replace('Assistant (MCP)', 'Widget pour l’iPhone');
  await run(`window.copied = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { window.copied = text; } } });`);
  await run(`${inWidget}.find((x) => x.textContent.trim() === 'Créer').click()`);
  await until(`document.querySelector('.dialog [data-act=copy-script]')`, 'marche à suivre du widget');
  await audit('widget de l’iPhone');
  await run(`document.querySelector('.dialog [data-act=copy-script]').click()`);
  await until(`window.copied`, 'script copié');
  const script = await run(`return window.copied`), widgetKey = /^const CLE = "(lookout_widget_[\w-]+)";$/m.exec(script)?.[1];
  check('le script du widget est copié avec l’adresse et la clé', Boolean(widgetKey) && script.includes(`const ADRESSE = "${base}";`) && script.includes('ListWidget'), script.slice(0, 500));
  const widgetStatus = async () => (await fetch(`${base}/widget`, { headers: { 'X-Lookout-Key': widgetKey } })).status;
  check('cette clé ouvre le widget', (await widgetStatus()) === 200);
  await run(`[...document.querySelectorAll('.dialog .btn.primary')].find((x) => x.textContent.trim() === 'Fermer').click()`);
  await until(`${inWidget}.some((x) => x.textContent.trim() === 'Retirer')`, 'clé du widget à retirer');
  await run(`${inWidget}.find((x) => x.textContent.trim() === 'Retirer').click()`);
  for (let i = 0; i < 30 && (await widgetStatus()) !== 401; i++) await sleep(150);
  check('et plus une fois retirée', (await widgetStatus()) === 401);
  await press('Escape');
  // La suite attend les mêmes pages qu'avant, sans règle.
  await browser.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  const tenth = await call('/api/config');
  tenth.sections = tenth.sections.filter((x) => x.page !== tools.id);
  tenth.pages = tenth.pages.filter((x) => x.id !== tools.id);
  tenth.general.rules = [];
  await call('/api/config', 'PUT', tenth);
  await run(`localStorage.setItem('lookout.page', '${config.pages[0].id}')`);

  step('Livres pour la liseuse et balado d’une nouvelle');
  const keptBefore = (await call('/api/saved')).map((x) => x.id);
  await call('/api/saved', 'POST', { changes: Array.from({ length: 45 }, (_, i) => ({ add: { id: `livre-${i}`, title: `Article gardé ${i}`, link: `http://127.0.0.1:1/livre-${i}`, source: 'Essai', date: Date.now() } })) });
  const before45 = await call('/api/config');
  await call('/api/config', 'PUT', { ...before45, general: { ...before45.general, readerEmail: 'liseuse@example.test' } });
  await call('/api/shared-keys', 'PUT', { anthropicKey: 'sk-ant-essai', googleTtsKey: 'essai' });
  await browser.open('/', 600);
  await settled();
  // Les deux routes sont remplacées ici (tests/livres.test.mjs les essaie pour vrai) : on regarde ce que la page demande.
  await run(`window.asked = []; window.files = []; const real = window.fetch;
    HTMLAnchorElement.prototype.click = function () { if (this.download) window.files.push(this.download); };
    window.fetch = (url, options) => { const route = String(url).replace(/^.*\\/api\\//, '/api/'); if (!['/api/epub', '/api/podcast/story'].includes(route)) return real(url, options);
      const body = JSON.parse(options.body); window.asked.push({ route, ...body });
      const answer = route === '/api/epub' ? (body.send ? { sent: true, to: 'liseuse@example.test', count: body.items.length, skipped: [] } : { name: 'livre-' + (body.part?.n ?? 0) + '.epub', count: body.items.length, skipped: [], data: btoa('PK') }) : { id: 'e', kind: 'story', status: 'working', articles: [] };
      return Promise.resolve(new Response(JSON.stringify(answer), { headers: { 'Content-Type': 'application/json' } })); };`);
  await run(`document.getElementById('btn-saved').click()`);
  await until(`document.querySelectorAll('.saved-item').length >= 45`, 'quarante-cinq articles gardés');
  const bookButton = `[...document.querySelectorAll('.dialog .actions button')].find((x) => x.textContent.trim() === 'Livre EPUB')`, menuItem = (text) => `[...document.querySelectorAll('.menu button')].find((x) => x.textContent.trim().startsWith('${text}'))`;
  const total = keptBefore.length + 45, lastBook = total - 40;
  await run(`${bookButton}.click()`);
  await until(`document.querySelector('.menu')`, 'menu du livre');
  check('plus de vingt articles : trois livres, et on le dit', await run(`const menu = document.querySelector('.menu').textContent, note = document.querySelector('.dialog [role=status]:not([hidden])')?.textContent ?? ''; return menu.includes('Télécharger le livre 1 (20 articles)') && menu.includes('Télécharger le livre 3 (${lastBook} articles)') && menu.includes('Envoyer les 3 livres') && note.includes('voici 3 livres')`), await run(`return document.querySelector('.menu').textContent`));
  await audit('livres EPUB');
  await run(`${menuItem('Télécharger le livre 3')}.click()`);
  await until(`window.files.length === 1`, 'livre téléchargé');
  check('un livre de la série se télécharge, avec ses articles', await run(`const [x] = window.asked; return window.files[0] === 'livre-3.epub' && x.items.length === ${lastBook} && x.part.n === 3 && x.part.of === 3 && !x.send`), await run(`return window.asked`));
  await run(`window.asked = []; ${bookButton}.click()`);
  await until(`document.querySelector('.menu')`, 'menu du livre');
  await run(`${menuItem('Envoyer les 3 livres')}.click()`);
  await until(`window.asked.length === 3`, 'trois livres envoyés');
  check('« Envoyer à ma liseuse » envoie tous les livres, sans article en double', await run(`return window.asked.every((x, i) => x.send && x.part.n === i + 1) && new Set(window.asked.flatMap((x) => x.items.map((a) => a.id))).size === ${total}`), await run(`return window.asked.map((x) => [x.send, x.part, x.items.length])`));
  await until(`document.querySelector('.dialog [role=status]').textContent.split('liseuse@example.test').length === 4`, 'les trois envois sont dits');
  await press('Escape');
  await until(`!document.querySelector('.dialog')`, 'liste fermée');
  // Raconter une nouvelle en balado, depuis sa couverture.
  await run(`window.asked = []; document.querySelector('.card [data-act=story]').click()`);
  await until(`document.querySelector('.dialog [data-act=cast]')`, '« Raconter en balado »');
  await audit('couverture avec balado');
  await run(`document.querySelector('.dialog [data-act=cast]').click()`);
  await until(`window.asked.length === 1`, 'épisode demandé');
  await until(`document.body.textContent.includes('Épisode en préparation')`, 'épisode annoncé');
  check('« Raconter en balado » demande un épisode sur cette nouvelle', await run(`const [x] = window.asked; return x.route === '/api/podcast/story' && Boolean(x.id) && (Boolean(x.section) || x.members.length >= 2)`), await run(`return window.asked`));
  await press('Escape');
  await call('/api/saved', 'POST', { remove: Array.from({ length: 45 }, (_, i) => `livre-${i}`) });
  const after45 = await call('/api/config');
  await call('/api/config', 'PUT', { ...after45, general: { ...after45.general, readerEmail: '' } });
  await call('/api/shared-keys', 'PUT', { anthropicKey: '', googleTtsKey: '' });

  step('L’année');
  await browser.open('/', 600);
  await settled();
  check('le bouton « L’année » n’est pas là tant qu’elle n’est pas activée', await run(`return document.getElementById('btn-year').hidden`));
  await run(`document.getElementById('btn-settings').click()`);
  await until(`document.querySelector('.s-nav-item')`, 'réglages');
  await run(`[...document.querySelectorAll('.s-nav-item')].find((x) => x.textContent.trim() === 'L’année').click()`);
  await until(`document.querySelector('.settings input[aria-label="Garder les moments marquants"]')`, 'volet de l’année');
  await run(`document.querySelector('.settings input[aria-label="Garder les moments marquants"]').click()`);
  await until(`document.querySelector('.settings input[aria-label="Catégories"]')`, 'catégories');
  check('les catégories proposées : Québec, Canada, Monde, Sport', (await run(`return document.querySelector('.settings input[aria-label="Catégories"]').value`)) === 'Québec, Canada, Monde, Sport');
  check('sans clé Anthropic, on le dit', await run(`return document.querySelector('.settings').textContent.includes('Aucune clé Anthropic')`));
  await audit('réglages de l’année');
  for (let i = 0; i < 40 && !(await call('/api/config')).year.enabled; i++) await sleep(150);
  check('l’année s’active depuis les réglages', (await call('/api/config')).year.enabled === true);
  await press('Escape');
  await until(`!document.querySelector('.settings') && !document.getElementById('btn-year').hidden`, 'bouton de l’année');
  // Une page, pas une fenêtre : elle a son adresse, et le bouton Retour du navigateur ramène au tableau de bord.
  const yp = `document.getElementById('year-page')`, moments = `document.querySelectorAll('#year-page .ym:not(.ym-skeleton)').length`, thisMonth = new Date().toLocaleDateString('en-CA').slice(0, 7);
  await run(`window.scrollTo(0, 0); document.getElementById('btn-year').click()`);
  await until(`!${yp}.hidden && document.querySelectorAll('#year-page .yp-month').length === 12`, 'page de l’année');
  check('« L’année » est une page : son adresse, le tableau de bord caché, aucune fenêtre', await run(`return location.hash.startsWith('#annee') && document.getElementById('main').hidden && !document.querySelector('.dialog') && document.title.includes('L’année') && document.activeElement === document.querySelector('#year-page h1')`), await run(`return [location.hash, document.title, document.activeElement?.tagName]`));
  await until(`${moments} >= 1`, 'premiers moments', 60000);
  await until(`location.hash === '#annee/${thisMonth.slice(0, 4)}'`, 'année dans l’adresse');
  check('le mois en cours a ses moments, et le repère des mois les compte', await run(`const s = document.querySelector('#year-page .yp-section[data-month="${thisMonth}"]'), b = document.querySelector('#year-page .yp-month[data-month="${thisMonth}"] b'); return s.querySelectorAll('.ym').length === ${moments} && Number(b.textContent) === ${moments} && s.querySelector('h2 .yp-count').textContent === b.textContent`));
  check('un moment a sa date, son titre et ses médias, en liens', await run(`return [...document.querySelectorAll('#year-page .ym')].every((x) => /^\\d{4}-\\d{2}-\\d{2}$/.test(x.querySelector('time').dateTime) && x.querySelector('h3').textContent.trim() && x.querySelectorAll('.ym-sources a').length && [...x.querySelectorAll('.ym-sources a')].every((a) => /^https?:/.test(a.href) && a.rel.includes('noopener')))`));
  check('sans Claude, la page le dit', await run(`return document.querySelector('#year-page .yp-section[data-month="${thisMonth}"] .yp-meta').textContent.includes('Classés selon la couverture')`));
  check('les outils du tableau de bord ne sont pas offerts sur cette page', await run(`return ['btn-edit', 'btn-refresh'].every((id) => !document.getElementById(id).offsetParent) && document.getElementById('btn-year').getAttribute('aria-pressed') === 'true'`));
  await audit('l’année');
  const had = await run(`return ${moments}`), firstTitle = await run(`return document.querySelector('#year-page .ym h3').textContent`), titlesNow = `[...document.querySelectorAll('#year-page .ym h3')].map((x) => x.textContent)`;
  await run(`document.querySelector('#year-page .ym [data-act=remove]').click()`);
  await until(`${moments} === ${had - 1}`, 'moment retiré');
  check('un moment se retire', !(await run(`return ${titlesNow}`)).includes(firstTitle));
  await run(`document.querySelector('#year-page .yp-section[data-month="${thisMonth}"] .yp-redo').click()`);
  await until(`!document.querySelector('#year-page .yp-section[aria-busy=true]') && ${moments} >= 1`, 'mois refait');
  check('refaire le mois ne ramène pas un moment retiré', !(await run(`return ${titlesNow}`)).includes(firstTitle));
  const kept = await run(`return ${moments}`);
  await run(`document.querySelector('#year-page .ym [data-act=remove]').click()`);
  await until(`${moments} === ${kept - 1} && [...document.querySelectorAll('.toast button')].some((x) => x.textContent.trim() === 'Annuler')`, 'retrait à annuler');
  await run(`[...document.querySelectorAll('.toast button')].find((x) => x.textContent.trim() === 'Annuler').click()`);
  await until(`${moments} === ${kept}`, 'moment remis');
  check('« Annuler » remet le moment retiré', true);
  await run(`history.back()`);
  await until(`${yp}.hidden && !document.getElementById('main').hidden`, 'retour au tableau de bord');
  check('le bouton Retour du navigateur ramène au tableau de bord, cartes en place', await run(`return !location.hash && document.querySelectorAll('#grid .card').length > 0 && document.querySelector('#grid .card').offsetWidth > 100 && !document.body.classList.contains('in-year')`));
  // Catégories, recherche et années : la réponse du serveur est remplacée ici (tests/year.test.mjs essaie pour vrai les moments choisis par Claude).
  await run(`window.realFetch = window.fetch; window.fetch = (url, options) => { const u = String(url); if (!u.includes('/api/year')) return window.realFetch(url, options);
    const year = /year=(\\d+)/.exec(u)?.[1] ?? '2026', m = (id, date, category, title) => ({ id: id.repeat(16), date, category, title, text: title + ', en une phrase.', sources: [{ name: 'Média', link: 'https://media.invalid/' + id, title }], outlets: 2, days: 2 });
    const filler = Array.from({ length: 6 }, (_, i) => m(String(i), '2026-06-1' + i, 'Canada', 'Un fait de juin ' + i));
    const months = year === '2025' ? [{ month: '2025-03', moments: [m('a', '2025-03-02', 'Sport', 'Une coupe gagnée')], days: 3, builtAt: 1, plain: false, final: true, candidates: 9 }]
      : [{ month: '2026-01', moments: [m('b', '2026-01-14', 'Québec', 'Un premier ministre démissionne'), m('c', '2026-01-20', 'Monde', 'Un sommet'), m('d', '2026-01-25', 'Québec', 'Une course à la direction')], days: 20, builtAt: 1, plain: false, final: true, candidates: 50 },
        { month: '2026-06', moments: filler, days: 20, builtAt: 1, plain: false, final: true, candidates: 50 }];
    return Promise.resolve(new Response(JSON.stringify({ year, years: ['2025', '2026'], today: '2026-12-19', enabled: true, claude: true, categories: ['Québec', 'Canada', 'Monde', 'Sport'], months }), { headers: { 'Content-Type': 'application/json' } })); };
    location.hash = '#annee/2026';`);
  await until(`!${yp}.hidden && ${moments} === 9`, 'année d’essai, par son adresse');
  if (process.env.LOOKOUT_VUES) { await run(`window.scrollTo(0, 0)`); await sleep(400); await browser.shot(`${process.env.LOOKOUT_VUES}/annee-ordi.png`, { format: 'png' }); }
  const chip = (name) => `[...document.querySelectorAll('#year-page .yp-chip')].find((x) => x.querySelector('span').textContent === '${name}')`;
  check('une adresse « #annee/2026 » ouvre cette année', await run(`return document.querySelector('#year-page .yp-year').textContent === '2026'`));
  check('les catégories des réglages sont offertes avec leur nombre, et chaque moment porte la sienne', await run(`return [...document.querySelectorAll('#year-page .yp-chip')].map((x) => x.textContent).join() === 'Tout9,Québec2,Canada6,Monde1,Sport0' && [...document.querySelectorAll('#year-page .yp-section[data-month="2026-01"] .ym-cat')].map((x) => x.textContent).join() === 'Québec,Monde,Québec'`), await run(`return [...document.querySelectorAll('#year-page .yp-chip')].map((x) => x.textContent)`));
  check('les mois sont dans l’ordre, les suites de mois vides réunies en une ligne', await run(`return [...document.querySelectorAll('#year-page .yp-line > *')].map((x) => x.className.split(' ')[0] + ':' + x.dataset.month + (x.dataset.until ? '-' + x.dataset.until.slice(5) : '')).join() === 'yp-section:2026-01,yp-gap:2026-02-05,yp-section:2026-06,yp-gap:2026-07-11,yp-section:2026-12' && document.querySelector('#year-page .yp-gap').textContent === 'Février à mai : rien de noté.'`), await run(`return [...document.querySelectorAll('#year-page .yp-line > *')].map((x) => x.className + ':' + x.dataset.month + ':' + x.textContent.slice(0, 40))`));
  check('les moments d’un mois sont dans l’ordre des dates, et le mois dit « Choisis par Claude »', await run(`const s = document.querySelector('#year-page .yp-section[data-month="2026-01"]'); return [...s.querySelectorAll('time')].map((x) => x.dateTime.slice(8)).join() === '14,20,25' && s.querySelector('.yp-meta').textContent === 'Choisis par Claude'`));
  await run(`${chip('Québec')}.click()`);
  await until(`${moments} === 2`, 'catégorie Québec');
  check('une catégorie ne montre que ses moments, et le repère compte les siens', await run(`return ${chip('Québec')}.getAttribute('aria-pressed') === 'true' && document.querySelector('#year-page .yp-month[data-month="2026-01"] b').textContent === '2' && document.querySelector('#year-page .yp-month[data-month="2026-06"] b').textContent === '' && [...document.querySelectorAll('#year-page .yp-line > *')].map((x) => x.dataset.month).join() === '2026-01'`));
  await audit('l’année, par catégorie');
  if (process.env.LOOKOUT_VUES) await browser.shot(`${process.env.LOOKOUT_VUES}/annee-categorie.png`, { format: 'png' });
  await run(`${chip('Sport')}.click()`);
  await until(`document.querySelector('#year-page .yp-state')`, 'catégorie vide');
  check('une catégorie sans moment le dit, et « Tout afficher » en sort', await run(`return ${moments} === 0 && document.querySelector('#year-page .yp-state').textContent.includes('Rien ne correspond')`));
  await run(`document.querySelector('#year-page .yp-state button').click()`);
  await until(`${moments} === 9`, 'toutes les catégories');
  await run(`const q = document.querySelector('#year-page .yp-search'); q.value = 'demissionne'; q.dispatchEvent(new Event('input', { bubbles: true }))`);
  await until(`${moments} === 1`, 'recherche');
  check('la recherche trouve un moment, sans tenir compte des accents', await run(`return document.querySelector('#year-page .ym h3').textContent === 'Un premier ministre démissionne'`));
  await run(`const q = document.querySelector('#year-page .yp-search'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true }))`);
  await until(`${moments} === 9`, 'recherche vidée');
  await run(`document.querySelector('#year-page .yp-month[data-month="2026-03"]').click()`);
  await until(`(() => { const r = document.querySelector('#year-page .yp-gap').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; })()`, 'mars, dans sa ligne de mois vides', 8000);
  await run(`document.querySelector('#year-page .yp-month[data-month="2026-06"]').click()`);
  await until(`document.querySelector('#year-page .yp-month[data-month="2026-06"]').hasAttribute('aria-current')`, 'juin en vue', 8000);
  check('le repère mène à un mois et le marque comme celui en vue', await run(`const r = document.querySelector('#year-page .yp-section[data-month="2026-06"]').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight / 2 && document.querySelectorAll('#year-page .yp-month[aria-current]').length === 1`));
  await run(`document.querySelector('#year-page .yp-years button').click()`);
  await until(`document.querySelector('#year-page .yp-year').textContent === '2025' && ${moments} === 1`, 'année précédente');
  check('l’année précédente s’ouvre, son adresse suit, et il n’y a rien avant elle', await run(`return location.hash === '#annee/2025' && document.querySelector('#year-page .ym h3').textContent === 'Une coupe gagnée' && document.querySelector('#year-page .yp-years button').disabled`));
  await run(`document.querySelector('#year-page .yp-back').click()`);
  await until(`${yp}.hidden && !document.getElementById('main').hidden`, 'retour par le lien');
  check('« Tableau de bord » ramène au tableau de bord', await run(`return !location.hash && !document.body.classList.contains('in-year')`));
  await run(`window.fetch = window.realFetch`);

  step('Téléphone');
  await browser.viewport(390, 844, 2, true);
  await browser.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await browser.open('/', 600);
  await settled();
  await audit('téléphone');
  check('les boutons d’un article ne sont jamais sur son titre', await run(`return [...document.querySelectorAll('.article-row')].every((row) => { const t = row.querySelector('.row-link').getBoundingClientRect(); return [...row.querySelectorAll('.row-save')].filter((x) => x.getClientRects().length).every((x) => { const b = x.getBoundingClientRect(); return b.top >= t.bottom - 1 || b.left >= t.right - 1; }); })`));
  await run(`document.getElementById('btn-user').click()`);
  await until(`document.querySelector('.menu')`, 'menu du compte');
  check('« L’année » est dans le menu du compte', await run(`return document.querySelector('.menu').textContent.includes('L’année')`));
  // Sur un téléphone : le menu mène à la page, les mois en bande au-dessus du fil.
  await run(`[...document.querySelectorAll('.menu button')].find((x) => x.textContent.trim() === 'L’année').click()`);
  await until(`!document.getElementById('year-page').hidden && document.querySelector('#year-page .ym:not(.ym-skeleton)')`, 'année sur téléphone');
  check('sur un téléphone, les mois sont une bande qui défile, sous la barre du haut', await run(`const rail = document.querySelector('#year-page .yp-rail'), r = rail.getBoundingClientRect(); return getComputedStyle(rail).flexDirection === 'row' && rail.scrollWidth > rail.clientWidth && r.width <= innerWidth && document.documentElement.scrollWidth <= innerWidth`));
  await audit('l’année sur téléphone');
  if (process.env.LOOKOUT_VUES) await browser.shot(`${process.env.LOOKOUT_VUES}/annee-tel.png`, { format: 'png' });
  await run(`document.querySelector('#year-page .yp-back').click()`);
  await until(`document.getElementById('year-page').hidden`, 'retour sur téléphone');
  await run(`document.getElementById('btn-user').click()`);
  await until(`document.querySelector('.menu')`, 'menu du compte');
  check('« Réglages » et « Organiser » sont dans le menu du compte', await run(`const text = document.querySelector('.menu').textContent; return text.includes('Réglages') && text.includes('Organiser')`));
  await press('Escape');

  check('les onglets des pages sont au bas de l’écran', await run(`const r = document.getElementById('pages').getBoundingClientRect(); return document.body.classList.contains('tabs-low') && r.bottom >= innerHeight - 40 && r.bottom <= innerHeight + 1`));
  const swipe = async (from, to) => {
    await browser.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y: 430 }] });
    for (let i = 1; i <= 8; i++) { await browser.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from + ((to - from) * i) / 8, y: 432 }] }); await sleep(20); }
    await browser.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(500);
  };
  const shownPage = () => run(`return document.querySelector('.page-tab[aria-current]').dataset.page`), start = await shownPage();
  await swipe(320, 110);
  const next = await shownPage();
  await swipe(90, 310);
  check('un glissement de côté change de page, et y revient', next !== start && (await shownPage()) === start, { start, next, now: await shownPage() });

  step('Réglages sur un petit écran');
  // Une section de chaque genre, masquée : seul son éditeur est essayé, rien n'est demandé à l'extérieur.
  const every = await call('/api/config');
  const samples = [...Object.keys(KINDS).map((kind) => newSection(kind, { title: kind })), youtubeSection()];
  for (const x of samples) {
    Object.assign(x, { enabled: false, page: every.pages[0].id });
    if (x.kind === 'feed') x.feed.sources = [feedSource('Une source au nom plutôt long', 'https://exemple.test/un/chemin/assez/long/fil.xml')];
    else if (x.kind === 'sports' || x.kind === 'standings') x[x.kind].leagues = [league('Ligue au nom assez long', 'hockey/nhl')];
    else if (x.kind === 'hass') x.hass.entities = [{ ...hassEntity(), entity: 'sensor.temperature_exterieure_du_balcon' }];
    else if (x.kind === 'commute') x.commute.routes = [commuteRoute()];
    else if (x.kind === 'calendar') x.calendar.calendars = [calendarSource()];
    else if (x.kind === 'stocks') x.stocks.symbols = [stockSymbol('^GSPTSE', 'S&P/TSX')];
    else if (x.kind === 'links') x.links.items = [{ ...linkItem('Un service au nom plutôt long', 'https://service.maison.exemple.test:8443/page'), checkURL: 'tcp://nas.maison.exemple.test:22' }];
    else if (x.kind === 'image') x.image.items = [imageItem('Webcam', 'https://exemple.test/un/chemin/assez/long/webcam.jpg')];
    else if (x.kind === 'weather') x.weather.places = [{ id: 'q', name: 'Une ville au nom plutôt long', latitude: 46.8, longitude: -71.2 }];
    else if (x.kind === 'releases') x.releases.shows = [followedShow(1, 'Une série au titre plutôt long')];
    else if (x.kind === 'media') x.media.services = ['sonarr', 'emby'].map((type) => ({ ...mediaService(type), url: 'https://service.maison.exemple.test:8443' }));
    else if (x.kind === 'metrics') { x.metrics.sources = [{ ...metricSource('prometheus'), id: 'p', url: 'https://prometheus.maison.exemple.test:9090' }]; x.metrics.items = [metricItem('p', { name: 'Une mesure au nom plutôt long', query: '100 - avg(rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100' })]; }
    else if (x.kind === 'mail') x.mail.accounts = [{ ...mailAccount(), name: 'Maison', host: 'imap.exemple.test', user: 'une.adresse.plutot.longue@exemple.test' }];
  }
  every.sections.push(...samples);
  await call('/api/config', 'PUT', every);
  /** Ce qui sort de sa rangée, ou en recouvre une partie. */
  const rows = `const out = [], box = (el) => el.getBoundingClientRect(), text = (el) => el.textContent.trim().slice(0, 50);
    for (const row of document.querySelectorAll('.settings .line, .settings .item')) {
      if (!row.offsetParent) continue;
      const r = box(row), parts = [...row.children].filter((x) => x.offsetParent && box(x).width);
      for (const x of row.querySelectorAll('*')) { const b = box(x); if (b.width && (b.right > r.right + 1 || b.left < r.left - 1) && !x.closest('.sr-only')) { out.push('déborde : ' + text(row)); break; } }
      for (const a of parts) for (const b of parts) { const p = box(a), q = box(b); if (a !== b && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) { out.push('se recouvrent : ' + text(row)); break; } }
      for (const x of row.querySelectorAll('.fields > input')) if (box(x).width < 60) out.push('champ trop étroit : ' + (x.value || x.placeholder));
    }
    const pane = document.querySelector('.s-pane');
    if (pane && pane.scrollWidth > pane.clientWidth + 1) out.push('plus large que l’écran');
    return [...new Set(out)];`;
  for (const [width, height, label] of [[360, 780, 'téléphone'], [768, 1024, 'tablette']]) {
    await browser.viewport(width, height, 1, true);
    await browser.open('/', 600);
    await settled();
    if (width < 561) {
      await run(`document.getElementById('btn-user').click()`);
      await until(`document.querySelector('.menu')`, 'menu du compte');
      await run(`[...document.querySelectorAll('.menu button')].find((x) => x.textContent.includes('Réglages')).click()`);
    } else await run(`document.getElementById('btn-settings').click()`);
    await until(`document.querySelector('.settings')`, 'réglages');
    const found = [], measure = async () => { const where = await run(`return document.querySelector('.settings-head h2').textContent`); found.push(...(await run(rows)).map((x) => `${where} — ${x}`)); };
    const back = async (reached, what) => { await run(`document.querySelector('.s-back').click()`); await until(reached, what); };
    const tabs = await run(`return document.querySelectorAll('.s-nav-item').length`);
    for (let i = 0; i < tabs; i++) {
      await run(`document.querySelectorAll('.s-nav-item')[${i}].click()`);
      await until(`!document.querySelector('.settings.at-nav') && !document.querySelector('.settings .spinner')`, 'rubrique');
      await measure();
      const editors = await run(`return document.querySelectorAll('.s-item').length`);
      for (let k = 0; k < editors; k++) {
        await run(`document.querySelectorAll('.s-item')[${k}].click()`);
        await until(`document.querySelector('.settings-body.detail')`, 'éditeur de section');
        await measure();
        await back(`!document.querySelector('.settings-body.detail')`, 'liste des sections');
      }
      await back(`document.querySelector('.settings.at-nav')`, 'rubriques');
    }
    check(`réglages, ${label} : rien ne déborde ni ne se recouvre`, found.length === 0, found);
  }

  step('Clé d’accès');
  await browser.send('WebAuthn.enable');
  const { authenticatorId } = await browser.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await browser.viewport(1280, 860, 1);
  await browser.open('/', 600);
  await settled();
  await run(`document.getElementById('btn-settings').click()`);
  await until(`document.querySelector('.settings')`, 'réglages');
  await tab('Mon compte');
  await until(`[...document.querySelectorAll('.settings .btn')].some((x) => /Ajouter une clé/.test(x.textContent) && !x.disabled)`, 'ajout d’une clé d’accès');
  await run(`[...document.querySelectorAll('.settings .btn')].find((x) => /Ajouter une clé/.test(x.textContent)).click()`);
  await until(`[...document.querySelectorAll('.form-note')].some((x) => /Clé d’accès ajoutée/.test(x.textContent))`, 'clé d’accès ajoutée');
  check('une clé d’accès s’ajoute dans « Mon compte »', (await call('/api/auth/passkeys')).length === 1);
  await call('/api/server', 'PUT', { showNames: false, checkUpdates: false });
  await browser.send('WebAuthn.setAutomaticPresenceSimulation', { authenticatorId, enabled: false });   // sans quoi la clé d'accès serait prise avant même de voir l'écran
  await run(`localStorage.removeItem('lookout.user'); await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'lookout' }, body: '{}' })`);
  await browser.open('/', 600);
  await until(`document.querySelector('.auth-card input[name=password]')`, 'écran de connexion');
  check('l’écran de connexion ne montre plus aucun nom', !(await run(`return document.body.innerHTML.includes(${JSON.stringify(ACCOUNT.name)})`)));
  await browser.send('WebAuthn.setAutomaticPresenceSimulation', { authenticatorId, enabled: true });
  await run(`[...document.querySelectorAll('.auth-card .btn')].find((x) => /clé d’accès/.test(x.textContent))?.click()`).catch(() => {});
  await until(`document.querySelectorAll('.card').length > 0`, 'connexion par clé d’accès');
  check('et elle suffit à se connecter', true);
  await browser.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId });

  step('Anglais, puis déconnexion');
  const last = await call('/api/config');
  last.general.language = 'en';
  await call('/api/config', 'PUT', last);
  await browser.viewport(1280, 860, 1);
  await browser.open('/', 600);
  await settled();
  check('l’interface passe en anglais', (await run(`return document.documentElement.lang + document.getElementById('btn-settings').getAttribute('aria-label')`)) === 'enSettings');
  await run(`document.getElementById('btn-user').click()`);
  await until(`document.querySelector('.menu')`, 'menu du compte');
  await run(`[...document.querySelectorAll('.menu button')].at(-1).click()`);
  await until(`document.querySelector('.auth-card')`, 'écran de connexion');
  check('la déconnexion ramène à l’écran de connexion', true);
  check('et rien ne reste dans le navigateur', !(await run(`return (await caches.keys()).includes('lookout-donnees')`)));

  check('aucune erreur dans la page', browser.problems.length === 0, browser.problems);
  check('aucune erreur dans le serveur', !/non gérée|TypeError|ReferenceError/.test(log.join('')), log.join('').slice(-600));

  step('Sans connexion');
  await run(`await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'lookout' }, body: ${JSON.stringify(JSON.stringify(ACCOUNT))} })`);
  for (let i = 0; i < 2; i++) { await browser.open('/', 1200); await settled(); }   // la première visite installe la copie, la seconde la remplit
  await until(`navigator.serviceWorker.controller && (await caches.keys()).includes('lookout-donnees')`, 'copie sur l’appareil');
  await stopServer();
  await browser.open('/', 1500);
  await until(`document.querySelectorAll('.card').length > 0 && /Offline/.test(document.getElementById('subtitle').textContent)`, 'tableau de bord sans serveur', 20000);
  check('le serveur arrêté, le tableau de bord s’ouvre avec ses dernières données', await run(`return document.querySelectorAll('.article-row').length > 0`));
  check('les courriels n’y sont pas gardés', !(await run(`const out = []; for (const name of await caches.keys()) for (const k of await (await caches.open(name)).keys()) out.push(k.url); return out.some((u) => u.includes('${before3.sections.find((x) => x.kind === 'mail').id}'))`)));
  // Dans le métro : une case cochée, un élément ajouté, un article lu ; l'app est fermée avant que le serveur revienne.
  await run(`document.querySelector('.page-tab[data-page="${daily.id}"]').click()`);
  await until(`document.querySelector('.card[data-id="${list.id}"] .note-add')`, 'liste hors connexion');
  await run(`[...document.querySelectorAll('.card[data-id="${list.id}"] .note-row')].find((x) => x.textContent.includes('Beurre')).querySelector('input').click()`);
  await run(`document.querySelector('.card[data-id="${list.id}"] .note-add').focus()`);
  await type('Farine');
  await press('Enter');
  await run(`document.querySelector('.page-tab[data-page="${config.pages[0].id}"]').click()`);
  await until(`document.querySelector('.article-row')`, 'article');
  const [touched, wasRead] = await run(`const row = document.querySelector('.article-row'); row.querySelector('.row-link').focus(); return [row.dataset.article, row.classList.contains('read')]`);
  await press('u');
  await sleep(900);
  await run(`window.onbeforeunload = null`);
  await browser.send('Page.navigate', { url: 'about:blank' });
  await sleep(500);
  await browser.open('/', 1500);
  const there = `[...document.querySelectorAll('.card[data-id="${list.id}"] .note-row')].map((x) => x.textContent.trim() + (x.querySelector('input').checked ? '*' : '')).sort().join()`;
  await until(`document.querySelector('.page-tab[data-page="${daily.id}"]')`, 'tableau de bord rouvert', 20000);
  await run(`document.querySelector('.page-tab[data-page="${daily.id}"]').click()`);
  await until(`${there} === 'Beurre*,Farine,Lait*'`, 'ce qui a été fait hors connexion est encore là');
  check('l’app fermée et rouverte sans serveur garde ce qu’on y a fait', true);
  await startServer();
  await browser.open('/', 1500);
  for (let i = 0; i < 40 && !JSON.stringify(await call('/api/config')).includes('Farine'); i++) await sleep(250);
  const saved = (await call('/api/config')).sections.find((x) => x.id === list.id).notes.items.map((x) => x.text + (x.done ? '*' : '')).sort().join();
  check('le serveur revenu, tout y est enregistré', saved === 'Beurre*,Farine,Lait*', saved);
  for (let i = 0; i < 20 && (await call('/api/read')).includes(touched) === wasRead; i++) await sleep(250);
  check('l’article marqué aussi', (await call('/api/read')).includes(touched) !== wasRead, { touched, wasRead });
  check('et rien n’attend plus sur l’appareil', !(await run(`return Object.keys(localStorage).some((k) => k.startsWith('lookout.attente.'))`)));
  // La copie suit ce qui change pendant que la page est ouverte.
  await run(`document.querySelector('.page-tab[data-page="${daily.id}"]').click()`);
  await until(`document.querySelector('.card[data-id="${list.id}"] .note-add')`, 'liste');
  await run(`document.querySelector('.card[data-id="${list.id}"] .note-add').focus()`);
  await type('Sucre');
  await press('Enter');
  await sleep(1500);
  await stopServer();
  await browser.open('/', 1500);
  await until(`document.querySelector('.page-tab[data-page="${daily.id}"]')`, 'tableau de bord sans serveur', 20000);
  await run(`document.querySelector('.page-tab[data-page="${daily.id}"]').click()`);
  await until(`${there} === 'Beurre*,Farine,Lait*,Sucre'`, 'la copie suit les changements');
  check('la copie hors connexion suit ce qu’on change', true);
  console.log(`\n${passed} vérifications réussies.`);
} catch (error) {
  console.error(`\n✗ ${error.message}`);
  if (browser) {
    const shot = path.join(process.env.LOOKOUT_SHOT ?? os.tmpdir(), 'lookout-interface.png');
    try { await browser.shot(shot, { format: 'png' }); console.error(`  capture : ${shot}`); } catch { /* le navigateur ne répond plus */ }
    if (browser.problems.length) console.error('  page :', browser.problems.join('\n  '));
  }
  console.error('  serveur :', log.join('').slice(-800));
  process.exitCode = 1;
} finally {
  await browser?.close();
  // Le serveur écrit une dernière fois en s'arrêtant : on l'attend avant de retirer son dossier.
  await stopServer();
  feeds.close();
  feeds.closeAllConnections();
  fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
