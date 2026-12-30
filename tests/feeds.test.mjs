// Fils : liens, entités, dates, identité des articles et moment où ils sont reçus.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fetchFeeds, fetchJSONAPI, parseFeed } from '../lib/feeds.js';
import { decodeEntities, plain, plainTitle, parseDate, fetchJSON } from '../lib/util.js';
import { Seen } from '../lib/seen.js';
import { articleAddress, articleKeys } from '../public/shared.js';

/** Serveur local qui répond à chaque adresse par une fonction. */
async function serve(t, routes) {
  const server = http.createServer((q, r) => { const route = routes[q.url.split('?')[0]]; if (route) route(q, r); else { r.writeHead(404); r.end(); } });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${server.address().port}`;
}
const source = (url, id = 'S1') => ({ id, name: id, url, enabled: true });
const rss = (items, head = '') => `<?xml version="1.0"?><rss><channel>${head}${items}</channel></rss>`;

test('liens : apostrophe, relatifs, base du site ou xml:base', async (t) => {
  const base = await serve(t, {
    '/atom': (q, r) => r.end('<feed xml:base="https://site.test/blog/"><entry><title>Un</title><id>1</id><link href="https://site.test/l\'article-complet"/></entry><entry><title>Deux</title><id>2</id><link href="billet-2"/></entry></feed>'),
    '/rss': (q, r) => r.end(rss('<item><title>Trois</title><link>/nouvelles/3</link><enclosure url="/img/3.jpg" type="image/jpeg"/></item><item><title>Quatre</title><link>javascript:alert(1)</link></item>', '<link>https://journal.test/</link>')),
  });
  const atom = (await fetchFeeds([source(`${base}/atom`)])).articles;
  assert.deepEqual(atom.map((a) => a.link), ["https://site.test/l'article-complet", 'https://site.test/blog/billet-2']);
  const feed = (await fetchFeeds([source(`${base}/rss`)])).articles;
  assert.deepEqual(feed.map((a) => a.link), ['https://journal.test/nouvelles/3', null]);
  assert.equal(feed[0].image, 'https://journal.test/img/3.jpg');
});

test('liens relatifs d’un fil protégé : le mot de passe de son adresse n’y passe pas', () => {
  const given = source('https://bob:hunter2@feeds.test/rss');
  const xml = parseFeed(rss('<item><title>A</title><guid>a</guid><link>/post/1</link><enclosure url="/a.mp3" type="audio/mpeg"/><itunes:image href="/a.jpg"/></item><item><title>B</title><guid>b</guid><link>https://moi:ok@ailleurs.test/b</link></item>'), given).articles;
  assert.deepEqual(xml.map((a) => [a.link, a.audio ?? null, a.image]), [['https://feeds.test/post/1', 'https://feeds.test/a.mp3', 'https://feeds.test/a.jpg'], ['https://moi:ok@ailleurs.test/b', null, null]]);
  const json = parseFeed(JSON.stringify({ version: 'https://jsonfeed.org/version/1.1', items: [{ id: 'a', url: '/a', title: 'Un', image: '/i.png' }] }), given).articles;
  assert.deepEqual(json.map((a) => [a.link, a.image]), [['https://feeds.test/a', 'https://feeds.test/i.png']]);
  assert.ok(!JSON.stringify([xml, json].map((list) => list.map(({ legacy, ...a }) => a))).includes('hunter2'));
});

test('textes : entités, balises d’un titre, contenu démesuré', () => {
  assert.equal(decodeEntities('Bj&ouml;rk &uuml; &iacute; &ntilde; &times; &frac12; &#146; &#8217; &scaron; &inconnue;'), 'Björk ü í ñ × ½ ’ ’ š &inconnue;');
  assert.equal(plainTitle('L&#39;élément &lt;dialog&gt; en <b>HTML</b>'), "L'élément <dialog> en HTML");
  assert.equal(plainTitle('3 &lt; 5 et 7 &gt; 2'), '3 < 5 et 7 > 2');
  assert.equal(plain('a <b>b</b> <script>x < y</script> c <img alt="<3"> d'), 'a b c d');
  assert.equal(plain('texte <balise jamais fermée'), 'texte');
  const start = Date.now();
  plain('<'.repeat(200000)); plain('<a'.repeat(100000)); plain('<script>'.repeat(25000));
  assert.ok(Date.now() - start < 1000, 'un contenu piégé ne fige pas le serveur');
});

test('dates : fuseaux abrégés, mois français, valeurs absurdes', () => {
  const iso = (text) => { const ms = parseDate(text); return ms === null ? null : new Date(ms).toISOString(); };
  assert.equal(iso('Mon, 30 Nov 2026 10:00:00 CET'), '2026-11-30T09:00:00.000Z');
  assert.equal(iso('Tue, 30 Jun 2026 10:00:00 BST'), '2026-06-30T09:00:00.000Z');
  assert.equal(iso('Mon, 30 Nov 2026 10:00:00 EST'), '2026-11-30T15:00:00.000Z');
  assert.equal(iso('Mon, 30 Nov 2026 10:00:00 +0530'), '2026-11-30T04:30:00.000Z');
  assert.equal(iso('mardi 25 août 2026 10:00:00 GMT'), '2026-08-25T10:00:00.000Z');
  // Le premier du mois s'écrit « 1er ».
  assert.equal(iso('mardi 1er décembre 2026 10:00:00 GMT'), '2026-12-01T10:00:00.000Z');
  assert.equal(iso('1er janvier 2027 08:30:00 GMT'), '2027-01-01T08:30:00.000Z');
  assert.equal(iso('0001-01-01T00:00:00Z'), null);
  assert.equal(iso('hier'), null);
  assert.equal(parseDate(1796000000), 1796000000000);
});

test('identité : la même d’une section à l’autre, reconnue d’un fil à l’autre, stable quand l’adresse change', async (t) => {
  const item = (guid, link) => `<item><title>Nouvelle</title><link>${link}</link><guid>${guid}</guid></item>`;
  let first = item('abc', 'https://www.journal.test/a/1?utm_source=rss');
  const base = await serve(t, { '/un': (q, r) => r.end(rss(first)), '/deux': (q, r) => r.end(rss(item('xyz', 'https://journal.test/a/1/'))) });
  const get = async (path, id) => (await fetchFeeds([source(`${base}${path}`, id)])).articles[0];
  const a = await get('/un', 'S1'), b = await get('/un', 'S2'), c = await get('/deux', 'S3');
  assert.equal(a.id, b.id, 'deux sections, un même fil');
  assert.notEqual(a.id, c.id);
  assert.equal(a.key, c.key, 'deux fils, une même adresse');
  assert.ok(a.id.length < 20 && a.key.length < 20);
  assert.deepEqual([a.legacy, b.legacy], ['S1abc', 'S2abc'], 'l’ancien identifiant reste connu, pour reprendre l’état de lecture');
  assert.ok(!('guid' in a));
  first = item('abc', 'https://www.journal.test/a/1-titre-corrige');
  assert.equal((await get('/un', 'S1')).id, a.id, 'titre et adresse retouchés : toujours le même article');
});

test('identité : ancre qui change à chaque mise à jour, adresse commune à tout un fil, guid répété', async (t) => {
  let anchor = 0;
  const base = await serve(t, {
    '/ancre': (q, r) => r.end(rss(`<item><title>Mis à jour</title><link>https://bbc.test/articles/x?at_medium=RSS</link><guid isPermaLink="false">https://bbc.test/articles/x#${anchor}</guid></item>`)),
    '/notes': (q, r) => r.end(rss('<item><title>Version 1</title><link>https://outil.test/notes</link><guid>v1</guid></item><item><title>Version 2</title><link>https://outil.test/notes</link><guid>v2</guid></item>')),
    '/deuxfois': (q, r) => r.end(rss('<item><title>Deux fois</title><link>https://bbc.test/y?a=1</link><guid>https://bbc.test/y#1</guid><pubDate>Mon, 30 Nov 2026 10:00:00 GMT</pubDate></item><item><title>Deux fois</title><link>https://bbc.test/y?a=1</link><guid>https://bbc.test/y#4</guid><pubDate>Mon, 30 Nov 2026 11:00:00 GMT</pubDate></item>')),
    '/repete': (q, r) => r.end(rss('<item><title>Un</title><link>https://s.test/1</link><guid>x</guid></item><item><title>Deux</title><link>https://s.test/2</link><guid>x</guid></item><item><title>Trois</title></item>')) });
  const get = async (path) => (await fetchFeeds([source(`${base}${path}`)])).articles;
  const before = (await get('/ancre'))[0].id;
  anchor = 5;
  assert.equal((await get('/ancre'))[0].id, before);
  const [v1, v2] = await get('/notes');
  assert.notEqual(v1.id, v2.id);
  assert.ok(!v1.key && !v2.key, 'une adresse commune ne fait pas reconnaître un article');
  const twice = await get('/deuxfois');
  assert.equal(twice.length, 1);
  assert.equal(new Date(twice[0].date).getUTCHours(), 11);
  assert.ok(twice[0].key);
  const list = await get('/repete');
  assert.equal(new Set(list.map((x) => x.id)).size, 3);
  assert.equal(list[0].id, list[0].key, 'guid répété : l’adresse sert d’identifiant');
});

test('API JSON : sans lien, l’identifiant ne dépend pas du rang', async (t) => {
  let list = [{ title: 'Un' }, { title: 'Deux' }];
  const base = await serve(t, { '/api': (q, r) => r.end(`﻿${JSON.stringify(list)}`) });
  const options = { url: `${base}/api`, headers: '', itemsPath: '', titlePath: 'title', linkPath: '', datePath: '', imagePath: '', subtitlePath: '' };
  const before = (await fetchJSONAPI(options, 'API')).articles.find((a) => a.title === 'Un').id;
  list = [{ title: 'Nouveau' }, ...list];
  assert.equal((await fetchJSONAPI(options, 'API')).articles.find((a) => a.title === 'Un').id, before);
});

test('adresses : les paramètres de suivi ne comptent pas, les autres oui', () => {
  const same = (a, b) => assert.equal(articleAddress(a), articleAddress(b));
  same('https://www.journal.test/a/1/?utm_source=x&fbclid=y#haut', 'http://journal.test/a/1');
  same('https://youtu.be/abcdefghijk', 'https://www.youtube.com/watch?v=abcdefghijk&t=10');
  assert.notEqual(articleAddress('https://news.test/item?id=1'), articleAddress('https://news.test/item?id=2'));
  assert.equal(articleAddress('pas une adresse'), null);
  assert.deepEqual(articleKeys({ title: 'Court', link: 'https://news.test/item?id=1' }), ['u:news.test/item?id=1']);
});

test('moment de réception : une source neuve ne rend pas tout nouveau, un article arrivé en retard le devient', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-recus-')), file = path.join(dir, 'seen.json'), H = 3600e3, now = Date.UTC(2026, 10, 30, 12);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const article = (id, date) => ({ id, date });
  let seen = new Seen(file);
  const first = seen.note('fil', [article('a', now - 5 * H), article('sans-date', null)], now);
  assert.deepEqual(first.map((x) => x.seen), [now - 5 * H, 0]);
  // Une heure plus tard : « b » est paru il y a deux heures mais n'arrive que maintenant ; « vieux » refait surface.
  const later = now + H, next = seen.note('fil', [article('a', now - 5 * H), article('b', now - H), article('c', null), article('vieux', now - 90 * H), article('futur', later + 5 * H)], later);
  assert.deepEqual(next.map((x) => x.seen), [now - 5 * H, later, later, now - 90 * H, later]);
  seen.flush(later);
  // Après un redémarrage, rien n'est oublié.
  seen = new Seen(file);
  assert.equal(seen.note('fil', [article('b', now - H)], later + H)[0].seen, later);
  // Source muette depuis plus d'un jour et demi : sa date de publication compte de nouveau.
  const back = later + 40 * H;
  assert.equal(seen.note('fil', [article('d', back - 10 * H)], back)[0].seen, back - 10 * H);
  // Les articles sortis des fils depuis longtemps sont oubliés.
  seen.flush(back + 20 * 24 * H);
  const { articles } = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(!('a' in articles) && !('d' in articles));
});

test('un serveur qui répond puis se tait : délai dépassé, et non « JSON invalide »', async (t) => {
  const base = await serve(t, { '/lent': (q, r) => { r.writeHead(200, { 'Content-Type': 'application/json' }); r.write('{"a":'); }, '/faux': (q, r) => r.end('<html>'), '/gros': (q, r) => { r.writeHead(200, { 'Content-Length': '30000000' }); r.write('x'); } });
  await assert.rejects(fetchJSON(`${base}/lent`, {}, 300), /Délai d'attente dépassé/);
  await assert.rejects(fetchJSON(`${base}/faux`), /JSON valide/);
  await assert.rejects(fetchJSON(`${base}/gros`), /trop volumineuse/);
});

test('fil mal formé ou piégé : lu sans figer le serveur', async (t) => {
  let body = '';
  const base = await serve(t, { '/': (q, r) => r.end(body) });
  const inside = (text) => rss(`<item><title>Bonjour</title>${text}<link>https://e.test/a</link></item>`);
  const many = (text, size = 400000) => text.repeat(size / text.length);
  for (const xml of [inside(many('<title ')), inside(many('<link ')), inside(`<description>${many('<![CDATA[')}</description>`), inside(`<description>${many('<img ')}</description>`),
    inside(many('<media:content ')), rss(many('<item>', 4e6)), rss(many('<item><title>a</title></item>', 4e6))]) {
    body = xml;
    const start = Date.now();
    await fetchFeeds([source(`${base}/`)]).catch(() => {});
    assert.ok(Date.now() - start < 1000, xml.slice(0, 60));
  }
  body = rss(many('<item><title>Titre</title><guid>1</guid></item>', 40000));
  assert.ok((await fetchFeeds([source(`${base}/`)])).articles.length <= 60);
});

test('contenu et image : CDATA, pixel de mesure écarté', async (t) => {
  const base = await serve(t, { '/': (q, r) => r.end(rss('<item><title><![CDATA[Un <b>titre</b> & un autre]]></title><guid>1</guid><description><![CDATA[<img src="https://m.test/pixel.gif" width="1" height="1"><p>Texte</p><img src="https://s.test/photo.jpg" width=640>]]> suite</description></item>')) });
  const [article] = (await fetchFeeds([source(`${base}/`)])).articles;
  assert.equal(article.title, 'Un titre & un autre');
  assert.equal(article.image, 'https://s.test/photo.jpg');
  assert.equal(article.summary, 'Texte suite');
});

test('un site qui refuse un agent en accepte un autre, et on s’en souvient ; un agent choisi est respecté', async (t) => {
  const agents = [], hung = [];
  const base = await serve(t, {
    '/strict': (q, r) => { agents.push(q.headers['user-agent']); if (/Mozilla/.test(q.headers['user-agent'])) { r.writeHead(403); return r.end(); } r.end('{"ok":true}'); },
    '/ferme': (q, r) => { agents.push(q.headers['user-agent']); r.writeHead(403); r.end(); },
    '/raccroche': (q, r) => { hung.push(1); if (hung.length === 1) { r.writeHead(403); return r.end('refus'); } if (hung.length === 2) return q.socket.destroy(); r.end('{"ok":true}'); },
    '/langue': (q, r) => r.end(JSON.stringify({ accept: q.headers.accept, langue: q.headers['accept-language'] })) });
  assert.deepEqual(await fetchJSON(`${base}/strict`), { ok: true });
  assert.deepEqual(agents.map((a) => /^Mozilla/.test(a)), [true, false]);
  assert.match(agents[1], /^Lookout\//);
  agents.length = 0;
  await fetchJSON(`${base}/strict`);
  assert.equal(agents.length, 1, 'le bon nom du premier coup');
  agents.length = 0;
  await assert.rejects(fetchJSON(`${base}/ferme`), (e) => e.status === 403);
  assert.equal(agents.length, 2, 'les deux noms essayés, pas davantage');
  agents.length = 0;
  await assert.rejects(fetchJSON(`${base}/ferme`, { 'user-agent': 'Le mien' }), (e) => e.status === 403);
  assert.deepEqual(agents, ['Le mien']);
  assert.deepEqual(await fetchJSON(`${base}/raccroche`), { ok: true }, 'la connexion qui se ferme après le refus ne compte pas comme un second refus');
  assert.deepEqual(await fetchJSON(`${base}/langue`, { accept: 'application/vnd.test+json' }), { accept: 'application/vnd.test+json', langue: 'fr-CA,fr;q=0.9,en;q=0.7' });
});

test('date de quelques heures dans le futur : le moment de réception compte ; un événement annoncé garde la sienne', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-futur-'));
  const seen = new Seen(path.join(dir, 'seen.json')), now = Date.UTC(2026, 10, 30, 12), hour = 3600e3;
  seen.note('fil', [], now - hour);
  const note = (date, at) => { const [a] = seen.note('fil', [{ id: 'a' + date, date }], at); return a.date; };
  assert.equal(note(now + 4 * hour, now), now, 'mauvais fuseau');
  assert.equal(note(now + 4 * hour, now + hour), now, 'la même date une heure plus tard');
  assert.equal(note(now + 4 * hour, now + 5 * hour), now + 4 * hour, 'une fois l’heure passée, celle du fil vaut');
  assert.equal(note(now + 2 * 60e3, now), now + 2 * 60e3, 'horloges mal réglées : sans importance');
  assert.equal(note(now + 72 * hour, now), now + 72 * hour);
  fs.rmSync(dir, { recursive: true });
});

test('articles sans titre, épisodes audio et fil valide mais vide', async (t) => {
  const base = await serve(t, {
    '/notes': (q, r) => r.end(rss('<item><guid>1</guid><link>https://m.test/1</link><description>&lt;p&gt;Bonjour à &lt;a href="x"&gt;#&lt;span&gt;Tous&lt;/span&gt;&lt;/a&gt;, ceci est une phrase complète. Et une autre, plus longue, qui suit.&lt;/p&gt;</description></item><item><guid>2</guid><link>https://m.test/2</link></item><item><guid>3</guid><link>https://m.test/3</link><description>Court</description></item>')),
    '/balado': (q, r) => r.end(rss('<item><title>Épisode 1</title><guid>e1</guid><enclosure url="https://s.test/e1.mp3?x=1" type="audio/mpeg" length="1"/><itunes:duration>1:02:03</itunes:duration></item><item><title>Épisode 2</title><guid>e2</guid><link>https://s.test/e2</link><enclosure url="/e2.m4a"/><itunes:image href="/e2.jpg"/><itunes:duration>754</itunes:duration></item>', '<link>https://s.test/</link><itunes:image href="https://s.test/emission.jpg"/>')),
    '/vide': (q, r) => r.end(rss('', '<title>Rien encore</title>')),
    '/page': (q, r) => r.end('<!doctype html><html><head><title>Une page</title></head><body><p>Bonjour</p></body></html>'),
  });
  const notes = (await fetchFeeds([source(`${base}/notes`)])).articles;
  assert.deepEqual(notes.map((a) => [a.title, a.link]), [['Bonjour à #Tous, ceci est une phrase complète.', 'https://m.test/1'], ['Court', 'https://m.test/3']]);
  assert.match(notes[0].summary, /Et une autre/);
  assert.equal(notes[1].summary, '', 'le titre ne se répète pas en résumé');
  const episodes = (await fetchFeeds([source(`${base}/balado`)])).articles;
  assert.deepEqual(episodes.map((a) => [a.audio, a.duration, a.image, a.link]), [['https://s.test/e1.mp3?x=1', 3723, 'https://s.test/emission.jpg', 'https://s.test/e1.mp3?x=1'], ['https://s.test/e2.m4a', 754, 'https://s.test/e2.jpg', 'https://s.test/e2']]);
  assert.deepEqual((await fetchFeeds([source(`${base}/vide`)])).articles, []);
  await assert.rejects(fetchFeeds([source(`${base}/page`)]), /pas celle d’un fil/);
  assert.equal((await fetchFeeds([source(`${base.replace('http://', '')}/notes`)])).articles.length, 2, 'l’adresse peut être tapée sans « http:// »');
});

test('JSON Feed : titres, dates, images et pièces jointes audio', async (t) => {
  const base = await serve(t, {
    '/feed.json': (q, r) => r.end(JSON.stringify({ version: 'https://jsonfeed.org/version/1.1', title: 'Un carnet', home_page_url: 'https://c.test/', items: [
      { id: 'a', url: '/a', title: 'Un', content_html: '<p>Du <b>texte</b>.</p><img src="/i.png">', date_published: '2026-11-30T10:00:00Z' },
      { id: 2, content_text: 'Une note sans titre, assez longue pour être coupée. La suite de la note vient ensuite.', attachments: [{ url: 'https://c.test/s.mp3', mime_type: 'audio/mpeg', duration_in_seconds: 61.4 }] }, null, 'x', { id: 'vide' }] })),
    '/autre.json': (q, r) => r.end('{"a":1}'), '/casse.json': (q, r) => r.end('{"version": "https://jsonfeed.org'),
  });
  const list = (await fetchFeeds([source(`${base}/feed.json`)])).articles;
  assert.deepEqual(list.map((a) => [a.title, a.link, a.image, a.audio ?? null, a.duration ?? null]), [['Un', 'https://c.test/a', 'https://c.test/i.png', null, null],
    ['Une note sans titre, assez longue pour être coupée.', 'https://c.test/s.mp3', null, 'https://c.test/s.mp3', 61]]);
  assert.equal(list[0].summary, 'Du texte.');
  for (const name of ['autre', 'casse']) await assert.rejects(fetchFeeds([source(`${base}/${name}.json`)]), /pas celle d’un fil/);
});

test('une balise de mise en forme ne coupe pas un mot', () => {
  assert.equal(plain('<p>Le <a href="x">ministre</a>, dit <b>gr</b>as.</p><p>Suite<br>ligne</p>'), 'Le ministre, dit gras. Suite ligne');
  assert.equal(plainTitle('L’<em>Étranger</em>, de <b>Camus</b>'), 'L’Étranger, de Camus');
});
