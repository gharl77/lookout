// Pages sans fil (leurs liens d'articles, lus comme un fil) et pages suivies (ce qui change dans leur texte).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { pageLinks, pageLines, parsePart, pageChange, fetchWatch, initPages } from '../lib/pages.js';
import { fetchFeeds } from '../lib/feeds.js';
import { discover } from '../lib/discover.js';
import { diffEvents } from '../lib/notify.js';
import { newSection, normalize, template, watchedPage, fetchSignature, articleSection } from '../public/shared.js';
import { usefulNow } from '../public/useful.js';

async function serve(t, routes) {
  const server = http.createServer((q, r) => { const route = routes[q.url.split('?')[0]]; if (route) route(q, r); else { r.writeHead(404); r.end(); } });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${server.address().port}`;
}
const html = (body) => (q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(typeof body === 'function' ? body() : body); };

const SECTION_PAGE = (base) => `<html><head><title>Communiqués — Ville de Lac-Bleu</title></head><body>
<header><a href="/communiques/menu-principal-de-la-ville">Le menu principal de la ville de Lac-Bleu</a></header>
<nav><a href="/communiques/archives-de-tous-les-communiques">Archives de tous les communiqués de presse</a></nav>
<main>
  <a href="/communiques/2026/collecte-des-feuilles"><img src="/img/feuilles.jpg" alt=""></a>
  <h2><a href="/communiques/2026/collecte-des-feuilles">La collecte des feuilles mortes est prolongée d’une semaine</a></h2>
  <h2><a href="${base}/communiques/2026/avis-d-ebullition#details">Avis d’ébullition préventif levé dans le secteur nord</a></h2>
  <h2><a href="https://nouvelles.lac-bleu.test/2026/budget">Le budget 2027 sera présenté au conseil lundi</a></h2>
  <a href="/communiques/2026/court">Lire</a>
  <a href="/tag/environnement">Tous les articles sur l’environnement et le climat</a>
  <a href="/auteurs/marie-tremblay">Les textes signés par Marie Tremblay au fil des ans</a>
  <a href="https://ailleurs.test/un-article-d-un-autre-site">Un article d’un autre site qui parle de la ville</a>
  <a href="javascript:void(0)">Afficher plus de communiqués de la ville</a>
  <a href="/">Retour à la page d’accueil du site de la ville</a>
  <a href="/communiques/rapport-annuel.pdf">Le rapport annuel de la ville en format PDF</a>
</main>
<footer><a href="/communiques/plan-du-site-complet">Plan du site complet de la ville</a></footer>
</body></html>`;

test('page sans fil : ses liens d’articles, dans l’ordre de la page, sans menus, rubriques ni autres sites', () => {
  const base = 'https://www.lac-bleu.test/communiques/';
  const links = pageLinks(SECTION_PAGE('https://www.lac-bleu.test'), base);
  assert.deepEqual(links.map((x) => [x.title, x.link]), [
    ['La collecte des feuilles mortes est prolongée d’une semaine', 'https://www.lac-bleu.test/communiques/2026/collecte-des-feuilles'],
    ['Avis d’ébullition préventif levé dans le secteur nord', 'https://www.lac-bleu.test/communiques/2026/avis-d-ebullition'],
    ['Le budget 2027 sera présenté au conseil lundi', 'https://nouvelles.lac-bleu.test/2026/budget'],
    ['Le rapport annuel de la ville en format PDF', 'https://www.lac-bleu.test/communiques/rapport-annuel.pdf'],
  ]);
  assert.deepEqual(pageLinks('<a href="/a/b">Un titre assez long pour compter ici</a>', 'pas une adresse'), []);
  assert.equal(pageLinks(`<main>${'<a href="/x/{i}">Un titre assez long numéro {i} pour compter</a>'.repeat(1)}</main>`, 'https://a.test/').length, 1);
  const many = Array.from({ length: 60 }, (_, i) => `<a href="/n/${i}">Un titre assez long, le numéro ${i}</a>`).join('');
  assert.equal(pageLinks(many, 'https://a.test/').length, 40, 'pas plus de quarante');
  assert.equal(pageLinks('<a href="/n/1" title="Un titre donné par l’attribut du lien">Lire</a>', 'https://a.test/')[0]?.title, 'Un titre donné par l’attribut du lien');
});

test('page sans fil dans une section de fils : des articles sans date à la première lecture, puis datés à leur arrivée', async (t) => {
  let extra = '';
  const base = await serve(t, { '/communiques/': html(() => SECTION_PAGE('').replace('<main>', `<main>${extra}`)), '/vide': html('<p>Rien</p>'), '/json': (q, r) => { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end('{}'); } });
  const source = { id: 'p', name: 'Ville', url: `${base}/communiques/`, enabled: true, page: true };
  const known = new Map();
  // Comme lib/seen.js : un article déjà vu garde son moment (0 : la première lecture d'une source) ; un nouveau prend celui-ci.
  const received = (address, list) => { for (const a of list) { if (!known.has(a.id)) known.set(a.id, 5000); a.seen = known.get(a.id); } };
  const first = (await fetchFeeds([source], (address, list) => { for (const a of list) { known.set(a.id, 0); a.seen = 0; } })).articles;
  assert.deepEqual(first.map((a) => [a.date, a.source]).slice(0, 2), [[null, 'Ville'], [null, 'Ville']]);
  extra = '<h2><a href="/communiques/2026/deneigement">Le déneigement commence ce soir dans tous les quartiers</a></h2>';
  const second = (await fetchFeeds([source], received)).articles;
  const fresh = second.find((a) => a.link.endsWith('/deneigement'));
  assert.equal(fresh.date, 5000, 'daté du moment où Lookout l’a vu paraître');
  assert.ok(second.filter((a) => a !== fresh).every((a) => a.date === null));
  assert.equal(new Set(second.map((a) => a.id)).size, second.length);
  await assert.rejects(fetchFeeds([{ ...source, url: `${base}/vide` }]), /Aucun lien d’article/);
  await assert.rejects(fetchFeeds([{ ...source, url: `${base}/json` }]), /pas celle d’une page web/);
  // Sans `page`, la même adresse n'est pas un fil.
  await assert.rejects(fetchFeeds([{ ...source, page: false }]), /pas celle d’un fil/);
});

test('recherche d’un fil : une page qui n’en a pas peut se suivre par ses liens', async (t) => {
  const base = await serve(t, { '/communiques/': html(SECTION_PAGE('')) });
  const found = await discover(`${base}/communiques/`);
  assert.deepEqual([found.feeds.length, found.page.url, found.page.title, found.page.count], [0, `${base}/communiques/`, 'Communiqués', 3], 'le lien vers un autre site (nouvelles.lac-bleu.test) ne compte pas ici');
  assert.match(found.failure, /n’a pas de fil, mais Lookout peut suivre ses liens/);
  assert.equal(found.page.samples[0], 'La collecte des feuilles mortes est prolongée d’une semaine');
});

test('page suivie : son texte ligne par ligne, ou celui d’une partie désignée comme en CSS', () => {
  const page = `<html><head><title>Titre</title><style>.x{}</style></head><body><script>var a = "<p>caché</p>";</script>
    <div id="entete">Bienvenue &amp; bonjour<br>Il est 10 h 42</div>
    <main><div class="produit vedette" itemprop="offers"><h1>Billets — Concert du 12</h1><p>Prix : <b>89,50 $</b></p><span itemprop="availability">Épuisé</span></div>
    <ul class="annonces"><li>Une</li><li>Deux</li><li>Une</li></ul></main><!-- un commentaire --></body></html>`;
  assert.deepEqual(pageLines(page), ['Bienvenue & bonjour', 'Il est 10 h 42', 'Billets — Concert du 12', 'Prix : 89,50 $', 'Épuisé', 'Une', 'Deux']);
  assert.deepEqual(pageLines(page, '#entete'), ['Bienvenue & bonjour', 'Il est 10 h 42']);
  assert.deepEqual(pageLines(page, 'div.produit.vedette'), ['Billets — Concert du 12', 'Prix : 89,50 $', 'Épuisé']);
  assert.deepEqual(pageLines(page, '.annonces'), ['Une', 'Deux']);
  assert.deepEqual(pageLines(page, '[itemprop=availability]'), ['Épuisé']);
  assert.deepEqual(pageLines(page, 'main').length, 5);
  assert.equal(pageLines(page, '#absent'), null);
  assert.throws(() => pageLines(page, 'div > p'), /illisible/);
  assert.deepEqual(parsePart('a#b.c.d[e="f"]'), { tag: 'a', id: 'b', classes: ['c', 'd'], attr: 'e', value: 'f' });
  assert.equal(parsePart(''), null);
  assert.deepEqual(pageChange(['a', 'b', 'c'], ['c', 'a', 'd']), { added: ['d'], removed: ['b'] }, 'une ligne qui a seulement bougé ne compte pas');
});

test('page suivie : la première lecture retient, les suivantes notent ce qui a paru ou disparu ; les mots demandés filtrent', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-pages-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  initPages(dir);
  let stock = 'Épuisé', price = '89,50 $', down = false;
  const base = await serve(t, { '/billets': (q, r) => { if (down) { r.writeHead(503); return r.end(); } html(`<p>Il est ${Date.now()}</p><div id="offre"><p>Prix : ${price}</p><p>${stock}</p></div>`)(q, r); } });
  const item = { ...watchedPage('Billets', `${base}/billets`), id: 'w1', part: '#offre' }, other = { ...watchedPage('Sans mot', `${base}/billets`), id: 'w2', part: '#offre', words: 'disponible' };
  const options = { pages: [item, other] };
  const one = await fetchWatch(options);
  assert.deepEqual(one.pages.map((p) => [p.id, p.changedAt, p.count]), [['w1', null, 2], ['w2', null, 2]], 'première lecture : rien à signaler');
  price = '79,50 $';
  const two = await fetchWatch(options);
  assert.ok(two.pages[0].changedAt > 0);
  assert.deepEqual([two.pages[0].added, two.pages[0].removed], [['Prix : 79,50 $'], ['Prix : 89,50 $']]);
  assert.equal(two.pages[1].changedAt, null, 'le mot demandé n’a pas paru');
  stock = 'Billets disponibles';
  const three = await fetchWatch(options);
  assert.deepEqual(three.pages[1].added, ['Billets disponibles']);
  assert.ok(fs.existsSync(path.join(dir, 'pages.json')), 'gardé sur le serveur');
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'pages.json'), 'utf8'));
  assert.ok(Object.keys(saved).every((key) => /^w[12]\|/.test(key)));
  // En panne : ce qu'on savait reste, avec l'erreur.
  down = true;
  const four = await fetchWatch({ pages: [item, { ...watchedPage('Autre', `${base}/autre`), id: 'w3' }] }).catch((error) => error);
  assert.match(four.message, /Erreur HTTP 503|404/);
  down = false;
  const five = await fetchWatch({ pages: [item, { ...watchedPage('Autre', `${base}/autre`), id: 'w3' }] });
  assert.deepEqual([five.pages[0].error ?? null, Boolean(five.pages[1].error), Object.keys(five.sourceErrors)], [null, true, ['w3']]);
  await assert.rejects(fetchWatch({ pages: [{ ...item, part: '#rien' }] }), /Partie introuvable/);
  await assert.rejects(fetchWatch({ pages: [] }), /Ajoutez une page/);
});

test('page suivie : un paragraphe de plus de 300 caractères ne passe pas pour changé à chaque lecture', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-pages-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  initPages(dir);
  const long = `Le règlement municipal sur le stationnement de nuit ${'s’applique du 15 novembre au 1er avril, de minuit à 7 h, dans toutes les rues du quartier. '.repeat(6)}`;
  let notice = 'Aucun avis en cours.';
  const base = await serve(t, { '/avis': html(() => `<main><p>${long}</p><p>${notice}</p></main>`) });
  const options = { pages: [{ ...watchedPage('Avis', `${base}/avis`), id: 'w1' }] };
  assert.ok(long.length > 500);
  await fetchWatch(options);
  const again = await fetchWatch(options);
  assert.equal(again.pages[0].changedAt, null, 'rien n’a changé');
  notice = 'Opération de déneigement cette nuit : stationnement interdit dans la rue Principale.';
  const changed = await fetchWatch(options);
  assert.ok(changed.pages[0].changedAt > 0);
  assert.deepEqual([changed.pages[0].added, changed.pages[0].removed], [[notice], ['Aucun avis en cours.']], 'seule la ligne changée compte');
});

test('page suivie : section, carte utile et notification du changement', () => {
  const s = template('watch');
  assert.equal(s.watch.pages.length, 1);
  const [n] = normalize({ sections: [{ ...newSection('watch'), watch: { pages: [{ url: 'https://a.test', notify: 'non', part: 7 }, null] } }] }).sections;
  assert.deepEqual([n.watch.pages.length, n.watch.pages[0].notify, n.watch.pages[0].part, typeof n.watch.pages[0].id], [1, true, '7', 'string']);
  assert.notEqual(fetchSignature(n), fetchSignature({ ...n, watch: { pages: [{ ...n.watch.pages[0], part: '#x' }] } }));
  assert.equal(articleSection(n), false);
  const now = Date.now();
  assert.equal(usefulNow(n, { pages: [{ changedAt: now - 3600e3 }] }, { now }), true);
  assert.equal(usefulNow(n, { pages: [{ changedAt: now - 3 * 864e5 }, { changedAt: null }] }, { now }), false);
  const section = { ...n, watch: { pages: [{ ...n.watch.pages[0], id: 'w1', notify: true }, { ...n.watch.pages[0], id: 'w2', notify: false }] } };
  const page = (id, changedAt, added = ['Billets disponibles']) => ({ id, name: `Page ${id}`, url: 'https://a.test/billets', changedAt, added, removed: [] });
  const memory = {};
  assert.deepEqual(diffEvents(section, { pages: [page('w1', 100), page('w2', 100)] }, memory, { general: {} }), [], 'la première fois, on retient');
  const events = diffEvents(section, { pages: [page('w1', 200), page('w2', 200)] }, memory, { general: {} });
  assert.deepEqual(events.map((e) => [e.title, e.kind, e.body, e.url]), [['Page w1 a changé', 'page', 'Billets disponibles', 'https://a.test/billets']]);
  assert.deepEqual(diffEvents(section, { pages: [page('w1', 200)] }, memory, { general: {} }), [], 'le même changement n’est dit qu’une fois');
  assert.equal(diffEvents(section, { pages: [page('w1', 300, [])] }, memory, { general: {} })[0].body, 'Du texte a disparu de la page.');
});

test('une page pleine de « < » sans fin se lit vite (ses liens comme son texte)', () => {
  const started = performance.now();
  pageLinks(`<p><a href="/une-nouvelle-au-titre-assez-long">${'<'.repeat(400000)}</a></p>`, 'https://exemple.test/');
  pageLines(`<div>${'<b '.repeat(200000)}</div>`);
  assert.ok(performance.now() - started < 3000, `trop lent : ${Math.round(performance.now() - started)} ms`);
});

test('page suivie plus longue que ce qui est gardé : une ligne ajoutée ou retirée en tête ne fait pas paraître ou disparaître celles du bord', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-pages-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  initPages(dir);
  const body = Array.from({ length: 900 }, (_, i) => `<p>Ligne ${String(i).padStart(4, '0')} ${'x'.repeat(90)}</p>`).join('');
  let head = '';
  const base = await serve(t, { '/longue': (q, r) => html(`${head}${body}`)(q, r) });
  const options = { pages: [{ ...watchedPage('Longue', `${base}/longue`), id: 'w9' }] };
  assert.equal((await fetchWatch(options)).pages[0].changedAt, null);
  head = '<p>Nouvelle ligne en tête</p>';
  const two = (await fetchWatch(options)).pages[0];
  assert.deepEqual([two.added, two.removed], [['Nouvelle ligne en tête'], []]);
  head = '';
  const three = (await fetchWatch(options)).pages[0];
  assert.deepEqual([three.added, three.removed], [[], ['Nouvelle ligne en tête']]);
});
