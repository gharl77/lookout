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
import { KINDS, newPage, newSection, feedSource, youtubeSection, league, hassEntity, commuteRoute, calendarSource, stockSymbol } from '../public/shared.js';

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
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-interface-')), port = await freePort(), base = `http://127.0.0.1:${port}`;
const log = [];
const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, DATA_DIR: data, PORT: String(port), TZ: 'America/Toronto', LOOKOUT_PASSWORD: '' } });
for (const stream of [server.stdout, server.stderr]) stream.on('data', (x) => log.push(String(x)));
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
  await type('tempête');
  await until(`document.querySelector('.search-item')`, 'résultat de recherche');
  await audit('recherche');
  await press('Escape');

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

  check('aucune erreur dans la page', browser.problems.length === 0, browser.problems);
  check('aucune erreur dans le serveur', !/non gérée|TypeError|ReferenceError/.test(log.join('')), log.join('').slice(-600));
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
  if (server.exitCode === null) await new Promise((resolve) => { server.once('exit', resolve); server.kill(); });
  feeds.close();
  feeds.closeAllConnections();
  fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
