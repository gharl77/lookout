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
import { KINDS, newPage, newSection, feedSource, youtubeSection, league, hassEntity, commuteRoute, calendarSource, stockSymbol, linkItem, imageItem, noteItem, mailAccount } from '../public/shared.js';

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

// --- Fils : trois sources, douze articles chacune, dont un commun aux deux premières ---
const feeds = http.createServer((q, r) => {
  // Un site qui annonce son fil, et une image : pour « Suivre un site » et les cartes d'images.
  if (q.url === '/site') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<html><head><title>Un site</title><link rel="alternate" type="application/rss+xml" title="Le fil du site" href="/fil/7"></head><body></body></html>'); }
  if (q.url.startsWith('/image')) { r.writeHead(200, { 'Content-Type': 'image/png' }); return r.end(fs.readFileSync(path.join(ROOT, 'public', 'lookout-180.png'))); }
  if (q.url === '/service') return r.end('ok');
  const n = Number(/\d+/.exec(q.url)?.[0] ?? 0), now = Date.now();
  const items = Array.from({ length: 12 }, (_, i) => {
    const shared = i === 0 && n < 2, title = shared ? 'Une tempête de neige paralyse la région de Québec' : `Nouvelle numéro ${i} du fil ${n}, avec un titre assez long pour être coupé sur deux lignes au moins`;
    return `<item><title>${title}</title><link>http://127.0.0.1/${n}/${i}</link><guid>${n}-${i}</guid><description>Chapeau de la nouvelle ${i}.</description><pubDate>${new Date(now - (i + 1) * 600e3 - n * 1000).toUTCString()}</pubDate></item>`;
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
const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, DATA_DIR: data, PORT: String(port), TZ: 'America/Toronto', LOOKOUT_PASSWORD: '' } });
for (const stream of [server.stdout, server.stderr]) stream.on('data', (x) => log.push(String(x)));
const stopServer = () => (server.exitCode === null && !server.killed ? new Promise((resolve) => { server.once('exit', resolve); server.kill(); }) : Promise.resolve());
for (let i = 0; i < 60; i++) { try { if ((await fetch(`${base}/healthz`)).ok) break; } catch { /* pas encore prêt */ } await sleep(150); }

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

  step('Articles');
  check('une même nouvelle n’est montrée qu’une fois, et nomme l’autre source', await run(`return document.body.innerText.split('Une tempête de neige').length === 2 && !!document.querySelector('.a-related, .a-also')`));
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

  step('Téléphone');
  await browser.viewport(390, 844, 2, true);
  await browser.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await browser.open('/', 600);
  await settled();
  await audit('téléphone');
  check('les boutons d’un article ne sont jamais sur son titre', await run(`return [...document.querySelectorAll('.article-row')].every((row) => { const t = row.querySelector('.row-link').getBoundingClientRect(); return [...row.querySelectorAll('.row-save')].filter((x) => x.getClientRects().length).every((x) => { const b = x.getBoundingClientRect(); return b.top >= t.bottom - 1 || b.left >= t.right - 1; }); })`));
  await run(`document.getElementById('btn-user').click()`);
  await until(`document.querySelector('.menu')`, 'menu du compte');
  check('« Réglages » et « Organiser » sont dans le menu du compte', await run(`const text = document.querySelector('.menu').textContent; return text.includes('Réglages') && text.includes('Organiser')`));
  await press('Escape');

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
