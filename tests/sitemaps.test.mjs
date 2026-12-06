// Sources sans fil et pages sans texte : plans de site pour Google Actualités, témoins posés pendant les redirections,
// nature d'une page (vidéo, audio, galerie, JavaScript) et articles qui sont des vidéos.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { parseFeed, expandSitemaps, fetchFeeds, withDetails, joinSame, fixFuture, futureShift } from '../lib/feeds.js';
import { FEED_CATALOG, catalogSources, categorySection } from '../public/shared.js';
import { extract } from '../lib/reader.js';
import { fetchPublic } from '../lib/public-fetch.js';
import { cookieJar, fetchText } from '../lib/util.js';
import { discover } from '../lib/discover.js';

const source = { id: 's', name: 'Sports', url: 'https://sports.example/news.xml' };
const entry = (n, { date = `2026-12-06T1${n}:00:00Z`, video = '', image = '' } = {}) => `<url><loc>https://sports.example/article/${n}</loc>
  <news:news><news:publication><news:name>Sports Express</news:name><news:language>fr</news:language></news:publication>
  <news:publication_date>${date}</news:publication_date><news:title>Titre numéro ${n} &amp; suite</news:title></news:news>${image}${video}</url>`;
const urlset = (...entries) => `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${entries.join('')}</urlset>`;
const index = (...locs) => `<?xml version="1.0"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${locs.map((loc) => `<sitemap><loc>${loc}</loc></sitemap>`).join('')}</sitemapindex>`;

test('un plan de site pour Google Actualités se lit comme un fil, les plus récents d’abord', () => {
  const feed = parseFeed(urlset(entry(1), entry(3, { image: '<image:image><image:loc>/img/3.jpg</image:loc></image:image>' }),
    entry(2, { video: '<video:video><video:thumbnail_loc>https://sports.example/v.jpg</video:thumbnail_loc><video:duration>95</video:duration><video:description>Les faits saillants</video:description></video:video>' })), source);
  assert.equal(feed.kind, 'sitemap');
  assert.equal(feed.title, 'Sports Express');
  assert.deepEqual(feed.articles.map((a) => a.title), ['Titre numéro 3 & suite', 'Titre numéro 2 & suite', 'Titre numéro 1 & suite']);
  const [third, second] = feed.articles;
  assert.equal(third.link, 'https://sports.example/article/3');
  assert.equal(third.image, 'https://sports.example/img/3.jpg');
  assert.equal(third.date, Date.parse('2026-12-06T13:00:00Z'));
  assert.equal(second.video, true);
  assert.equal(second.duration, 95);
  assert.equal(second.image, 'https://sports.example/v.jpg');
  assert.equal(second.summary, 'Les faits saillants');
  assert.equal(third.video, undefined);
});

test('un plan de site ordinaire (toutes les pages) n’est pas un fil ; un index mène à ses plans pour Google Actualités', async () => {
  const plain = parseFeed('<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://sports.example/a-propos</loc></url></urlset>', source);
  assert.equal(plain.kind, null);
  assert.equal(plain.articles.length, 0);
  const feed = parseFeed(index('https://sports.example/pages-0.xml', 'https://sports.example/news-0.xml'), source);
  assert.equal(feed.kind, null);
  assert.deepEqual(feed.sitemaps, ['https://sports.example/news-0.xml', 'https://sports.example/pages-0.xml'], 'ceux pour Google Actualités d’abord');
  const asked = [];
  const pages = { 'https://sports.example/news-0.xml': urlset(entry(1), entry(2)), 'https://sports.example/pages-0.xml': urlset(entry(2), entry(4)) };
  const full = await expandSitemaps(feed, source, async (url) => { asked.push(url); return pages[url]; });
  assert.equal(full.kind, 'sitemap');
  assert.deepEqual(full.articles.map((a) => a.link.split('/').pop()), ['4', '2', '1'], 'réunis, sans doublon, du plus récent au plus ancien');
  assert.equal(asked.length, 2);
  const nothing = await expandSitemaps(parseFeed(index('https://sports.example/x.xml'), source), source, async () => '<html></html>');
  assert.equal(nothing.kind, null);
});

test('un article de fil RSS qui est une vidéo le dit, avec sa durée', () => {
  const rss = `<?xml version="1.0"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>Télé</title>
    <item><title>Le résumé du match</title><link>https://tele.example/v/1</link><media:content url="https://tele.example/v/1.mp4" medium="video" duration="132"/><media:thumbnail url="https://tele.example/v/1.jpg"/></item>
    <item><title>Une chronique</title><link>https://tele.example/c/2</link><enclosure url="https://tele.example/c/2.jpg" type="image/jpeg"/></item></channel></rss>`;
  const [clip, column] = parseFeed(rss, { id: 't', name: 'Télé', url: 'https://tele.example/rss' }).articles;
  assert.equal(clip.video, true);
  assert.equal(clip.duration, 132);
  assert.equal(clip.image, 'https://tele.example/v/1.jpg');
  assert.equal(column.video, undefined);
});

test('un plan de site se suit comme source ; les images manquantes sont cherchées quelques-unes à la fois', async (t) => {
  const server = http.createServer((q, r) => {
    const base = `http://127.0.0.1:${server.address().port}`;
    if (q.url === '/news.xml') { r.writeHead(200, { 'Content-Type': 'text/xml' }); return r.end(index(`${base}/news-0.xml`)); }
    if (q.url === '/news-0.xml') { r.writeHead(200, { 'Content-Type': 'text/xml' }); return r.end(urlset(entry(1), entry(2))); }
    r.writeHead(404); r.end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const { articles } = await fetchFeeds([{ id: 'p', name: 'Sports', url: `http://127.0.0.1:${server.address().port}/news.xml`, enabled: true }]);
  assert.deepEqual(articles.map((a) => a.title), ['Titre numéro 2 & suite', 'Titre numéro 1 & suite']);

  const looked = [], list = Array.from({ length: 10 }, (_, i) => ({ title: `${i}`, link: `https://images.example/${i}` }));
  const shown = withDetails([{ title: 'a', link: 'https://images.example/deja', image: 'https://images.example/deja.jpg', summary: 'Déjà résumé.' }, ...list], (link) => looked.push(link));
  assert.equal(looked.length, 6, 'pas plus de six pages à la fois');
  assert.ok(!looked.includes('https://images.example/deja'), 'un article qui a son image et son résumé n’est pas cherché');
  assert.equal(shown[0].image, 'https://images.example/deja.jpg');
  assert.ok(shown.slice(1).every((a) => !a.image));
});

test('les témoins posés pendant une suite de redirections sont rendus à la suivante, et à elle seule', async (t) => {
  let visits = 0;
  const server = http.createServer((q, r) => {
    if (q.url === '/article' && /visiteur=42/.test(q.headers.cookie ?? '')) { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<p>Le texte</p>'); }
    if (q.url === '/article') { visits++; r.writeHead(307, { Location: '/identifier?next=/article' }); return r.end(); }
    if (q.url.startsWith('/identifier')) { r.writeHead(307, { Location: '/article', 'Set-Cookie': ['visiteur=42; Path=/; HttpOnly', 'autre=1; Domain=.ca'] }); return r.end(); }
    r.writeHead(404); r.end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetchPublic(`${base}/article`, {}, { allowPrivate: true })).bytes.toString(), '<p>Le texte</p>');
  assert.equal(await fetchText(`${base}/article`), '<p>Le texte</p>');
  assert.equal(visits, 2, 'chaque lecture recommence sans témoin');
});

test('un témoin ne va qu’à son site et à ses sous-domaines', () => {
  const jar = cookieJar(), at = (url) => new URL(url);
  jar.take(at('https://www.sports.example.com/a'), ['seul=1', 'large=2; Domain=.sports.example.com', 'groupe=3; Domain=example.com', 'ailleurs=4; Domain=autre.example.com', 'fini=5; Max-Age=0', 'mauvais nom=6', 'pays=7; Domain=.com']);
  assert.equal(jar.header(at('https://www.sports.example.com/b')), 'seul=1; large=2; groupe=3');
  assert.equal(jar.header(at('https://videos.sports.example.com/')), 'large=2; groupe=3');
  assert.equal(jar.header(at('https://autre.example.com/')), 'groupe=3');
  assert.equal(jar.header(at('https://ailleurs.com/')), '');
  const narrow = cookieJar();
  narrow.take(at('https://sports.ca/'), ['tous=1; Domain=.ca']);
  assert.equal(narrow.header(at('https://journal.ca/')), '', 'jamais pour un domaine entier comme « .ca »');
  jar.take(at('https://www.sports.example.com/'), ['seul=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT']);
  assert.equal(jar.header(at('https://www.sports.example.com/')), 'large=2; groupe=3', 'un témoin expiré s’efface');
});

const page = (body, head = '') => `<html lang="fr"><head><title>Claude et le papier</title><meta property="og:title" content="Claude et le papier"><meta property="og:image" content="https://media.example/grande.jpg"><meta name="description" content="Une exposition à Nicolet.">${head}</head><body>${body}</body></html>`;
const ld = (data) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

test('une page vidéo est reconnue : durée, adresse du flux, image', () => {
  const out = extract(page('<main><h1>Claude et le papier</h1></main>', ld({ '@type': 'WebPage' }) + ld({ '@context': 'https://schema.org', '@type': 'VideoObject', duration: 'PT00H02M00S',
    contentUrl: 'https://cdn.example/media.m3u8?id=1', thumbnailUrl: ['https://media.example/vignette.jpg'] })), 'https://nouvelles.example/en-bref/1');
  assert.equal(out.words, 0);
  assert.equal(out.kind, 'video');
  assert.deepEqual(out.media, { kind: 'video', seconds: 120, src: 'https://cdn.example/media.m3u8?id=1', mime: '', poster: 'https://media.example/vignette.jpg' });
  assert.equal(out.description, 'Une exposition à Nicolet.');
  // Un lecteur intégré (une page) n'est pas un fichier à lire ici.
  const embedded = extract(page('', '<meta property="og:type" content="video.other"><meta property="og:video" content="https://player.example/embed/1"><meta property="og:video:type" content="text/html">'), 'https://nouvelles.example/v/2');
  assert.equal(embedded.kind, 'video');
  assert.equal(embedded.media.src, null);
});

test('un article qui contient une vidéo reste un article ; galerie, audio et page en JavaScript sont reconnus', () => {
  const text = '<p>' + 'Le musée présente des crèches faites de papier, de colle et de patience. '.repeat(12) + '</p>';
  const article = extract(page(`<article>${text}</article>`, ld({ '@type': 'NewsArticle', headline: 'x', video: { '@type': 'VideoObject', duration: 'PT1M', contentUrl: 'https://cdn.example/a.mp4' } })), 'https://nouvelles.example/a');
  assert.ok(article.words >= 80);
  assert.equal(article.kind, undefined);
  assert.equal(article.media, undefined);
  assert.equal(article.description, undefined, 'la description ne sert qu’aux pages sans texte');
  const gallery = extract(page('<main><img src="/1.jpg"><img src="/2.jpg"><img src="/3.jpg"></main>', ld({ '@type': 'ImageGallery', associatedMedia: [{}, {}, {}, {}] })), 'https://nouvelles.example/g');
  assert.equal(gallery.kind, 'gallery');
  assert.equal(gallery.count, 4);
  const audio = extract(page('', ld({ '@type': 'PodcastEpisode', associatedMedia: { '@type': 'AudioObject', contentUrl: 'https://cdn.example/e.mp3', duration: 'PT4M5S' } })), 'https://radio.example/e');
  assert.equal(audio.kind, 'audio');
  assert.equal(audio.media.src, 'https://cdn.example/e.mp3');
  assert.equal(audio.media.seconds, 245);
  const app = extract(page('<div id="root"></div><script src="/app.js"></script>'), 'https://appli.example/a');
  assert.equal(app.scripted, true);
  assert.equal(extract(page('<main><p>Peu de texte.</p></main>'), 'https://nouvelles.example/b').scripted, undefined);
});

test('un même article donné par deux sources n’en fait qu’un, complété de l’autre', () => {
  const late = { id: 'a', key: 'k1', title: 'Le pont rouvre', summary: 'Les travaux sont finis.', image: 'https://j.example/p.jpg', date: 10, source: 'Journal' };
  const live = [{ id: 'a', key: 'k1', title: 'Le pont rouvre', summary: '', image: null, date: 10, source: 'Journal (en continu)' }, { id: 'b', key: 'k2', title: 'Neige ce soir', summary: '', image: null, date: 20, source: 'Journal (en continu)' }];
  const out = joinSame([...live, late, { id: 'c', title: 'Sans adresse', summary: '', date: 5 }]);
  assert.deepEqual(out.map((a) => a.id), ['a', 'b', 'c']);
  assert.equal(out[0].summary, 'Les travaux sont finis.');
  assert.equal(out[0].image, 'https://j.example/p.jpg');
  assert.equal(out[0].source, 'Journal (en continu)', 'la première source le garde');
  assert.equal(live[0].summary, '', 'les articles reçus ne sont pas modifiés');
});

test('le chapeau d’un article : ses données structurées, sinon une description qui n’est pas le titre, sinon son premier paragraphe', () => {
  const body = '<article><p>Court.</p><p>Même privée de son meneur en attaque, l’équipe tourne à plein régime depuis deux semaines.</p></article>';
  const structuredLede = extract(page(body, ld({ '@type': 'NewsArticle', description: 'L’équipe présente une fiche de 8-1 depuis la blessure de son meilleur marqueur.' })), 'https://sports.example/a');
  assert.equal(structuredLede.lede, 'L’équipe présente une fiche de 8-1 depuis la blessure de son meilleur marqueur.');
  const sameAsTitle = extract(page(body).replace('Une exposition à Nicolet.', 'Claude et le papier'), 'https://sports.example/b');
  assert.equal(sameAsTitle.lede, 'Même privée de son meneur en attaque, l’équipe tourne à plein régime depuis deux semaines.');
  const described = extract(page(body).replace('Une exposition à Nicolet.', 'Une exposition de crèches en papier, à Nicolet, jusqu’en mars.'), 'https://sports.example/c');
  assert.equal(described.lede, 'Une exposition de crèches en papier, à Nicolet, jusqu’en mars.');
});

test('un site qui refuse sa page d’accueil se trouve encore par son fil à l’adresse habituelle (Le Journal de Québec)', async (t) => {
  const rss = `<?xml version="1.0"?><rss version="2.0"><channel><title>Le Journal</title><item><title>Une nouvelle</title><link>https://journal.example/a</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`;
  const server = http.createServer((q, r) => {
    if (q.url === '/rss.xml') { r.writeHead(200, { 'Content-Type': 'application/rss+xml' }); return r.end(rss); }
    r.writeHead(q.url === '/' ? 403 : 404); r.end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const found = await discover(`${base}/`);
  assert.deepEqual(found.feeds.map((f) => [f.url, f.count]), [[`${base}/rss.xml`, 1]]);
});

test('un fil qui donne l’heure UTC avec le décalage de Montréal est remis à l’heure ; une date lointaine est oubliée', () => {
  const now = Date.parse('2026-12-06T18:40:00Z'), at = (iso) => ({ title: iso, date: Date.parse(iso) });
  // Noovo : « 18:24:04 -0400 » pour un article paru à 13 h 24 à Montréal.
  const noovo = fixFuture([at('2026-12-06T18:24:04-04:00'), at('2026-12-06T18:15:12-04:00'), at('2026-12-06T18:02:35-04:00'), at('2026-12-06T12:00:00-04:00')], now);
  assert.deepEqual(noovo.map((a) => new Date(a.date).toISOString()), ['2026-12-06T18:24:04.000Z', '2026-12-06T18:15:12.000Z', '2026-12-06T18:02:35.000Z', '2026-12-06T12:00:00.000Z']);
  // Le Journal de Québec : un spectacle annoncé pour 2027 n'a plus de date ; les autres ne bougent pas.
  const jdq = fixFuture([at('2026-12-06T05:00:00Z'), at('2027-10-29T14:00:00Z')], now);
  assert.deepEqual(jdq.map((a) => a.date), [Date.parse('2026-12-06T05:00:00Z'), null]);
  // Plus tard, l'article le plus récent a vieilli : son avance paraît moindre (2 h 24), mais le décalage gardé (4 h) s'applique.
  const later = Date.parse('2026-12-06T20:00:00Z'), feed = [at('2026-12-06T18:24:04-04:00'), at('2026-12-06T18:15:12-04:00'), at('2026-12-06T18:02:35-04:00')];
  assert.equal(futureShift(feed, later), 3 * 3600e3);
  assert.equal(new Date(fixFuture(feed, later, 4 * 3600e3)[0].date).toISOString(), '2026-12-06T18:24:04.000Z');
  // Une seule première YouTube annoncée : rien ne bouge.
  const one = [at('2026-12-06T21:00:00Z'), at('2026-12-06T10:00:00Z')];
  assert.equal(fixFuture(one, now), one);
});

test('les suggestions : TVA Nouvelles amène sa liste en continu, et les nouveaux médias d’ici sont offerts', () => {
  const news = FEED_CATALOG.find((c) => c.name === 'Actualités').feeds, tva = news.find((f) => f[0] === 'TVA Nouvelles');
  assert.deepEqual(catalogSources(tva).map((x) => x.url), ['https://www.tvanouvelles.ca/rss.xml', 'https://www.tvanouvelles.ca/news.xml']);
  for (const name of ['Le Journal de Québec', 'Le Soleil', 'Noovo Info', 'CTV News', 'Montreal Gazette', 'Toronto Star', 'National Post']) assert.ok(news.some((f) => f[0] === name), name);
  assert.equal(new Set(FEED_CATALOG.flatMap((c) => c.feeds.map((f) => f[1]))).size, FEED_CATALOG.flatMap((c) => c.feeds).length, 'aucune adresse en double');
  assert.equal(categorySection(FEED_CATALOG[0], 'fr').feed.sources.length, 3);
});
