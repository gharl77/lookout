// Lecteur d'article : extraction du texte principal, et refus des adresses du réseau local.
import test from 'node:test';
import assert from 'node:assert/strict';
import { extract, noteRefusal, refusesReaders, readArticle } from '../lib/reader.js';
import http from 'node:http';
import zlib from 'node:zlib';
import { fetchPublic } from '../lib/public-fetch.js';
import { isPrivateAddress, Cache } from '../lib/util.js';

const para = (n) => `Paragraphe numéro ${n} avec assez de mots pour compter comme du vrai texte d'article, pas comme un menu. `.repeat(4).trim();
const page = `<!doctype html><html><head><title>Titre de la page | Site</title>
<meta property="og:title" content="Un titre &amp; son sous-titre"><meta property="og:site_name" content="Le Site">
<meta property="og:image" content="/images/une.jpg"></head><body>
<nav><ul><li><a href="/">Accueil du site avec un long libellé de menu</a></li></ul></nav>
<article><h1>Un titre &amp; son sous-titre</h1><p>${para(1)}</p>
<script>alert("jamais affiché")</script>
<h2>Intertitre</h2><p>${para(2)} <a href="/x">un <b>lien</b></a>.</p>
<img src="/images/photo.jpg" width="800" alt="Une photo"><img src="/pixel.gif" width="1">
<blockquote>Une citation assez longue pour être conservée telle quelle.</blockquote>
<ul><li>Premier élément de liste assez long pour être gardé.</li><li>Court</li></ul>
<h2>Intertitre orphelin</h2></article>
<footer><p>${para(99)}</p></footer></body></html>`;

test("texte principal, sans menus, scripts ni pied de page", () => {
  const out = extract(page, 'https://exemple.test/article/1');
  const texts = out.blocks.map((b) => b.text ?? b.src);
  assert.equal(out.title, 'Un titre & son sous-titre');
  assert.equal(out.site, 'Le Site');
  assert.equal(out.image, 'https://exemple.test/images/une.jpg');
  assert.deepEqual(out.blocks.map((b) => b.type), ['p', 'h', 'p', 'img', 'quote', 'li']);
  assert.ok(texts[2].endsWith('un lien .') || texts[2].includes('un lien'), 'les balises internes disparaissent, le texte reste');
  assert.equal(out.blocks[3].src, 'https://exemple.test/images/photo.jpg');
  assert.ok(!JSON.stringify(out).includes('jamais affiché'));
  assert.ok(!texts.some((x) => x.includes('numéro 99')), 'le pied de page est écarté');
  assert.ok(!texts.includes('Intertitre orphelin'), 'un intertitre sans texte à sa suite est retiré');
  assert.ok(out.blocks.every((b) => !/[<>]/.test(b.text ?? '')), 'aucun bloc ne contient de HTML');
});

test('page sans <article> : les listes de texte sont gardées, pas les menus ; commentaires et encadrés ne coupent rien', () => {
  const sentence = 'Une phrase assez longue pour compter comme un point de résumé, avec un <a href="/x">lien</a> au milieu.';
  const out = extract(`<html><body><ul><li>${sentence}</li><li><a href="/a">Un titre d'article entièrement cliquable, proposé à la suite de la page</a></li>
    <li>Rubriques du site<ul><li>Politique et société, culture et communications, sports et loisirs</li></ul></li></ul>
    <p>${para(1)} <!-- mesure d'audience --> suite<div class="encadre">Encadré</div> et fin du paragraphe.</p></body></html>`, 'https://s.test/a');
  const texts = out.blocks.map((b) => b.text);
  assert.equal(texts.filter((x) => x.startsWith('Une phrase')).length, 1);
  assert.ok(!texts.some((x) => /entièrement cliquable|Rubriques/.test(x)));
  assert.ok(texts.some((x) => x.includes('suite Encadré et fin du paragraphe.')), texts.join('\n'));
  assert.ok(!texts.some((x) => x.includes('mesure')), 'un commentaire n’est pas du texte');
});

test('balises facultatives omises ou jamais refermées : rien n’est avalé ni perdu', () => {
  const kinds = (html) => extract(`<html><body><article>${html}</article></body></html>`, 'https://s.test/').blocks.map((b) => `${b.type} ${(b.text ?? b.src).match(/^Intertitre|numéro (\w+)/)?.[1] ?? b.text?.slice(0, 10)}`);
  const all = ['p 1', 'li 2', 'li 3', 'p 4', 'p 5'];
  assert.deepEqual(kinds(`<p>${para(1)}</p><ul><li>${para(2)}</li><li>${para(3)}</li></ul><p>${para(4)}</p><p>${para(5)}</p>`), all);
  assert.deepEqual(kinds(`<p>${para(1)}<ul><li>${para(2)}<li>${para(3)}</ul><p>${para(4)}<p>${para(5)}`), all, '</p> et </li> omis');
  assert.deepEqual(kinds(`<p>${para(1)}</p><ul><li>${para(2)}<ul><li>${para(7)}<li>${para(8)}</ul><li>${para(3)}</ul><p>${para(4)}</p><p>${para(5)}</p>`), all, 'liste imbriquée');
  assert.deepEqual(kinds(`<div><p>${para(1)}</div><p>${para(4)}</p>`), ['p 1', 'p 4'], 'le parent se ferme');
  assert.deepEqual(kinds(`<p>${para(1)}</p><blockquote><p>${para(4)}</p><p>${para(5)}</p>`), ['p 1', 'p 4', 'p 5'], 'citation jamais refermée');
  assert.deepEqual(kinds(`<p>${para(1)}</p><h2>Intertitre<p>${para(4)}</p>`), ['p 1', 'h Intertitre', 'p 4'], 'titre jamais refermé');
  assert.deepEqual(kinds(`<p>${para(1)}</p><pre>code<p>${para(4)}</p>`), ['p 1', 'p 4']);
});

test('page mal formée ou piégée : lue sans figer le serveur', () => {
  for (const unit of ['<nav>', '<p>', '<!--', '<script>', '<article>', '<', '<meta ', '<img>', '<li><ul>', '<p><article>']) {
    const start = Date.now();
    extract(unit.repeat(1.5e6 / unit.length), 'https://s.test/');
    assert.ok(Date.now() - start < 1500, unit);
  }
});

test('adresses locales reconnues et refusées', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.16.0.1', '169.254.1.1', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:192.168.1.1', '::ffff:c0a8:101', '[::ffff:7f00:1]', '64:ff9b::7f00:1', '2002:7f00:1::', '::7f00:1', 'fec0::1', 'fe80::1%en0', 'pas une adresse']) assert.ok(isPrivateAddress(ip), ip);
  for (const ip of ['8.8.8.8', '172.32.0.1', '100.128.0.1', '2606:4700::1111', '::ffff:8.8.8.8']) assert.ok(!isPrivateAddress(ip), ip);
  for (const url of ['http://127.0.0.1:8080/', 'http://[::1]/', 'http://localhost/', 'http://[::ffff:127.0.0.1]/', 'http://2130706433/', 'http://0x7f.1/']) await assert.rejects(fetchPublic(url), /réseau local/, url);
  await assert.rejects(fetchPublic('ftp://exemple.test/'), /invalide/);
});

test('une redirection est vérifiée avant d’être suivie ; compression et taille contrôlées', async (t) => {
  let reached = 0;
  const server = http.createServer((q, r) => {
    if (q.url === '/vers-local') { r.writeHead(302, { Location: '/secret' }); return r.end(); }
    if (q.url === '/secret') { reached++; return r.end('secret'); }
    if (q.url === '/boucle') { r.writeHead(301, { Location: '/boucle' }); return r.end(); }
    if (q.url === '/gzip') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Encoding': 'gzip' }); return r.end(zlib.gzipSync('<p>été</p>')); }
    if (q.url === '/bombe') { r.writeHead(200, { 'Content-Encoding': 'gzip' }); return r.end(zlib.gzipSync(Buffer.alloc(8e6))); }
    r.writeHead(403); r.end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`, inside = { allowPrivate: true };
  await assert.rejects(fetchPublic(`${base}/vers-local`), /réseau local/);
  assert.equal(reached, 0, 'la requête vers le réseau local n’est pas partie');
  assert.equal((await fetchPublic(`${base}/vers-local`, {}, inside)).url, `${base}/secret`);
  assert.equal((await fetchPublic(`${base}/gzip`, {}, inside)).bytes.toString(), '<p>été</p>');
  await assert.rejects(fetchPublic(`${base}/boucle`, {}, inside), /redirections/);
  await assert.rejects(fetchPublic(`${base}/bombe`, {}, inside), /trop volumineuse/);
  await assert.rejects(fetchPublic(`${base}/interdit`, {}, inside), (e) => e.status === 403);
});

test('cache borné : les plus anciennes entrées sortent', () => {
  const cache = new Cache(2);
  cache.set('a', 1); cache.set('b', 2); cache.set('a', 3); cache.set('c', 4);
  assert.equal(cache.get('b', 1e9), undefined);
  assert.equal(cache.get('a', 1e9), 3);
  assert.equal(cache.get('c', 1e9), 4);
});

// --- Version 2026.12.2 ---
const sheet = (body, head = '') => `<html lang="fr"><head><title>Le pont rouvre lundi | Le Journal</title><meta property="og:title" content="Le pont rouvre lundi">${head}</head><body><article>${body}</article></body></html>`;
const texts = (out) => out.blocks.map((b) => b.text ?? b.src);

test('le titre de l’article n’est pas répété dans son texte, quelle que soit sa forme', () => {
  for (const title of ['<h1>Le pont rouvre lundi</h1>', '<h2>Le pont rouvre lundi </h2>', '<p><strong>Le pont rouvre lundi</strong></p>']) assert.deepEqual(texts(extract(sheet(`${title}<p>${para(1)}</p><p>${para(2)}</p>`), 'https://journal.test/a')), [para(1), para(2)], title);
  // Le titre que donne le fil, quand la page en a un autre.
  assert.deepEqual(texts(extract(sheet(`<h2>Pont : la réouverture est pour lundi</h2><p>${para(1)}</p>`), 'https://journal.test/a', { title: 'Pont : la réouverture est pour lundi' })), [para(1)]);
});

test('restes de la page écartés ; un intertitre qui commence par « Comment » reste', () => {
  const out = texts(extract(sheet(`<p>${para(1)}</p><p>Partager l’article</p><p>À lire aussi : un autre article</p><div class="newsletter-signup"><p>Inscrivez-vous à notre infolettre du matin pour tout savoir.</p></div><h2>Comment le chantier a pris du retard</h2><p>${para(2)}</p><p>Publicité</p><section id="comments"><h2>Commentaires</h2><p>${para(3)}</p></section>`), 'https://journal.test/a'));
  assert.deepEqual(out, [para(1), 'Comment le chantier a pris du retard', para(2)]);
});

test('gras, italique et liens sont gardés, sans espaces en trop', () => {
  const [p] = extract(sheet(`<p>Le <b>gr</b>as, l’<i>italique</i>, <a href="/lien?a=1&amp;b=2">un lien</a>, et <a href="javascript:alert(1)">rien</a>. ${para(1)}</p>`), 'https://journal.test/a').blocks;
  assert.ok(p.text.startsWith('Le gras, l’italique, un lien, et rien. '), p.text.slice(0, 60));
  assert.equal(p.runs.map((r) => r.t).join(''), p.text);
  assert.deepEqual(p.runs.filter((r) => r.b || r.i || r.h).map((r) => [r.t, r.b ? 'b' : r.i ? 'i' : r.h]), [['gr', 'b'], ['italique', 'i'], ['un lien', 'https://journal.test/lien?a=1&b=2']]);
});

test('images : la légende, l’adresse différée et la plus grande', () => {
  const out = extract(sheet(`<p>${para(1)}</p><figure><img src="data:image/gif;base64,R0" data-src="/grande.jpg" alt="Le pont" width="900"><figcaption>Le pont, hier. <span>PHOTO LE JOURNAL</span></figcaption></figure><p>${para(2)}</p>`), 'https://journal.test/a').blocks.find((b) => b.type === 'img');
  assert.deepEqual([out.src, out.alt], ['https://journal.test/grande.jpg', 'Le pont']);
  assert.match(out.caption, /^Le pont, hier\./);
});

test('langue de la page, article réservé aux abonnés, texte donné par un fil', () => {
  assert.equal(extract(sheet(`<p>${para(1)}</p>`), 'https://journal.test/a').lang, 'fr');
  assert.equal(extract(sheet(`<p>${para(1)}</p>`, '<script type="application/ld+json">{"@type":"NewsArticle","isAccessibleForFree":false}</script>'), 'https://journal.test/a').locked, true);
  assert.equal(extract(sheet(`<p>${para(1)}</p>`), 'https://journal.test/a').locked ?? false, false);
  const whole = extract('<p>Court message, <b>tout</b> compte.</p><p>Deuxième.</p>', 'https://social.test/@x/1', { whole: true });
  assert.deepEqual(texts(whole), ['Court message, tout compte.', 'Deuxième.']);
});

// --- Version 2026.12.16 ---
test('un site qui a refusé deux articles en une heure est tenu pour fermé : le lecteur répond sans le redemander', async () => {
  assert.equal(refusesReaders('https://ferme.test/a'), false);
  noteRefusal('https://ferme.test/a');
  noteRefusal('https://ferme.test/a');   // le même article refusé deux fois : un seul refus
  assert.equal(refusesReaders('https://ferme.test/b'), false, 'un seul refus peut ne viser qu’une page');
  noteRefusal('https://www.ferme.test/b');   // « www. » ou non : le même site
  assert.equal(refusesReaders('https://ferme.test/c'), true);
  assert.equal(refusesReaders('https://ouvert.test/c'), false);
  // Sans toucher au réseau (ferme.test n'existe pas) : le message du refus, et le texte du fil sert quand même.
  await assert.rejects(readArticle('https://ferme.test/c'), /ferme\.test ne laisse pas Lookout lire ses articles \(erreur 403\)/);
  const own = await readArticle('https://ferme.test/d', { feedText: `<p>${para(1)}</p>` });
  assert.equal(own.fromFeed, true);
  assert.deepEqual(texts(own), [para(1)]);
});

test('une page sans image annoncée n’a pas d’image : son adresse n’en tient pas lieu', () => {
  const page = (head) => extract(`<html><head><title>Un titre</title>${head}</head><body><article><p>${'mot '.repeat(120)}</p></article></body></html>`, 'https://exemple.test/a/article');
  assert.equal(page('').image, null);
  assert.equal(page('<meta property="og:image" content="">').image, null);
  assert.equal(page('<meta property="og:image" content="/une.jpg">').image, 'https://exemple.test/une.jpg');
});
