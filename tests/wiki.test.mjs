// Wikipédia du jour : le flux « featured » de Wikimédia, lu et ramené à ce que la carte montre (serveur local, rien ne part sur le web).
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { fetchWiki, mainPage, newsPage, forgetWiki } from '../lib/wiki.js';
import { normalize, newSection, template, fetchSignature, KINDS } from '../public/shared.js';

async function serve(t, answer) {
  const asked = [];
  const server = http.createServer((q, r) => { asked.push(q.url); answer(q, r); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { base: `http://127.0.0.1:${server.address().port}/feed/featured`, asked };
}
const json = (body) => (q, r) => { r.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); r.end(JSON.stringify(body)); };
const page = (title, extra = {}) => ({ titles: { normalized: title }, content_urls: { desktop: { page: `https://fr.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}` } }, ...extra });

const FEED = {
  tfa: { ...page('Croiseur Esmeralda'), description: 'Croiseur protégé', extract: `Le croiseur Esmeralda ${'est un navire. '.repeat(60)}`, thumbnail: { source: 'https://upload.wikimedia.org/a.jpg' } },
  image: { title: 'File:Rainette (Nyctimystes infrafrenatus).jpg', thumbnail: { source: 'https://upload.wikimedia.org/thumb/r.jpg', width: 640, height: 427 },
    file_page: 'https://commons.wikimedia.org/wiki/File:Rainette.jpg', artist: { html: '<bdi><a href="https://www.wikidata.org/wiki/Q1">Charles J. Sharp</a></bdi>' },
    license: { type: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0' }, description: { html: '<i>Rainette à lèvres blanches</i>, Daintree' } },
  onthisday: [
    { year: 1959, text: 'à Fréjus, la rupture du barrage de Malpasset fait 423 morts.', pages: [page('Fréjus', { description: 'commune française du Var' }), page('Barrage de Malpasset', { description: 'barrage effondré en 1959' })] },
    { year: 2015, text: 'In San Bernardino, a mass shooting.', pages: [page('San Bernardino, California'), page('2015 San Bernardino attack')] },
    { year: 1845, text: 'le président James K. Polk parle au Congrès.', pages: [page('James K. Polk'), page('Destinée manifeste')] },
    { year: -44, text: 'assassinat de Jules César.', pages: [page('Jules César')] },
    { year: 1900, text: 'un événement sans page.', pages: [{ titles: { normalized: 'Sans adresse' } }] },
    { year: 'x', text: 'année illisible', pages: [] },
  ],
  mostread: { articles: [page('Michael Caine', { views: 2148566, description: 'acteur britannique' }), { ...page('Spécial:Recherche', { views: 9e6 }), namespace: { id: -1 } }, page('David Lisnard', { views: 35251 })] },
  news: [
    { story: '<!--Dec 01--><time datetime="2026-11-17"><a href="./17_novembre" title="17 novembre">17</a> <a title="Novembre 2026">novembre</a></time> : <b><a rel="mw:WikiLink" href="./Ukhnaagiin_Kh%C3%BCrels%C3%BCkh" title="Ukhnaagiin Khürelsükh">Ukhnaagiin Khürelsükh</a></b> est élu &amp; investi.',
      links: [page('17 novembre'), page('Novembre 2026'), page('Ukhnaagiin Khürelsükh')] },
    { story: 'Le <a title="Sommet du G20">sommet du G20</a> se tient à Rio.', links: [page('Novembre 2026'), page('Sommet du G20')] },
  ],
};

test('le flux du jour est ramené à ce que la carte montre', async (t) => {
  forgetWiki();
  const { base, asked } = await serve(t, json(FEED));
  const now = new Date(2026, 11, 2, 10).getTime(), { wiki, sourceErrors } = await fetchWiki({ lang: 'fr' }, { base, now });
  assert.deepEqual(asked, ['/feed/featured/2026/12/02'], 'le jour du serveur, en AAAA/MM/JJ');
  assert.deepEqual(sourceErrors, {});
  assert.equal(wiki.lang, 'fr');
  assert.equal(wiki.day, '2026-12-02');
  assert.equal(wiki.date, '2026-12-02');
  assert.equal(wiki.featured.title, 'Croiseur Esmeralda');
  assert.ok(wiki.featured.extract.length <= 601 && wiki.featured.extract.endsWith('…'), 'extrait coupé à un mot');
  assert.equal(wiki.image.artist, 'Charles J. Sharp', 'auteur sans balises');
  assert.equal(wiki.image.caption, 'Rainette à lèvres blanches, Daintree');
  assert.equal(wiki.image.license, 'CC BY-SA 4.0');
  assert.equal(wiki.image.title, 'Rainette (Nyctimystes infrafrenatus)', 'nom de fichier sans préfixe ni extension');
  assert.deepEqual([wiki.image.width, wiki.image.height], [640, 427]);
  assert.equal(wiki.events.length, 5, 'une année illisible est écartée');
  assert.equal(wiki.events[0].text.slice(0, 9), 'À Fréjus,', 'première lettre en majuscule');
  assert.equal(wiki.events[0].page, 'Barrage de Malpasset', 'la page qui porte l’année, dans sa description');
  assert.equal(wiki.events[1].page, '2015 San Bernardino attack', 'la page qui porte l’année, dans son titre');
  assert.equal(wiki.events[2].page, 'James K. Polk', 'sinon la première');
  assert.equal(wiki.events[3].year, -44);
  assert.equal(wiki.events[4].url, null, 'une page sans adresse ne donne pas de lien');
  assert.deepEqual(wiki.read.map((p) => p.title), ['Michael Caine', 'David Lisnard'], 'les pages spéciales sont écartées');
  assert.equal(wiki.read[0].views, 2148566);
  assert.equal(wiki.news[0].page, 'Ukhnaagiin Khürelsükh', 'la page en gras, pas la date');
  assert.match(wiki.news[0].text, /^17 novembre : Ukhnaagiin Khürelsükh est élu & investi\.$/);
  assert.equal(wiki.news[1].page, 'Sommet du G20', 'sans gras : la première page qui n’est pas une date');

  // Le même jour, dans la même langue : une seule demande pour tous les profils.
  await fetchWiki({ lang: 'fr' }, { base, now: now + 3600e3 / 2 });
  assert.equal(asked.length, 1);
});

test('un jour pas encore publié cède la place à la veille ; une langue inconnue revient au français', async (t) => {
  forgetWiki();
  const { base, asked } = await serve(t, (q, r) => (q.url.endsWith('/2026/12/02') ? (r.writeHead(404), r.end()) : json({ onthisday: [] })(q, r)));
  const { wiki } = await fetchWiki({ lang: 'xx' }, { base, now: new Date(2026, 11, 2, 0, 30).getTime() });
  assert.deepEqual(asked, ['/feed/featured/2026/12/02', '/feed/featured/2026/12/01']);
  assert.equal(wiki.lang, 'fr');
  assert.equal(wiki.day, '2026-12-02');
  assert.equal(wiki.date, '2026-12-01');
  assert.equal(wiki.featured, null);
  assert.equal(wiki.image, null);
  assert.deepEqual([wiki.events, wiki.read, wiki.news], [[], [], []]);
});

test('une panne de Wikipédia est une erreur, et un flux illisible aussi', async (t) => {
  forgetWiki();
  const { base } = await serve(t, (q, r) => (q.url.includes('/2026/12/03') ? json([1, 2])(q, r) : (r.writeHead(503), r.end())));
  await assert.rejects(fetchWiki({ lang: 'en' }, { base, now: new Date(2026, 11, 2, 9).getTime() }), /HTTP 503/);
  await assert.rejects(fetchWiki({ lang: 'en' }, { base, now: new Date(2026, 11, 3, 9).getTime() }), /inattendue/);
});

test('pages principales : année, puis première ; nouvelles : gras, puis pas une date', () => {
  assert.equal(mainPage({ year: 1971, pages: [page('Émirats arabes unis'), page('Fondation des Émirats', { description: '1968–1972' }), page('Zayed', { description: 'président de 1971 à 2004' })] }).titles.normalized, 'Zayed');
  assert.equal(mainPage({ year: 1962, pages: [] }), null);
  assert.equal(newsPage({ story: 'rien', links: [page('3 décembre'), page('Décembre 2026')] }).titles.normalized, '3 décembre', 'que des dates : la première');
  assert.equal(newsPage({ story: 'rien', links: [] }), null);
});

test('la section Wikipédia du jour : réglages complétés, langue de l’interface, signature selon la langue', () => {
  assert.equal(KINDS.wiki.icon, 'book.fill');
  const s = normalize({ sections: [{ kind: 'wiki', wiki: { lang: 'klingon', showRead: 'oui', showImage: false } }] }).sections[0];
  assert.equal(s.wiki.lang, 'fr');
  assert.equal(s.wiki.showRead, false, 'une valeur qui n’est pas un booléen reprend celle par défaut');
  assert.equal(s.wiki.showImage, false);
  assert.equal(s.wiki.showEvents, true);
  assert.ok(['fr', 'en'].includes(template('wiki').wiki.lang));
  const a = newSection('wiki'), b = structuredClone(a);
  b.wiki.showNews = true;
  assert.equal(fetchSignature(a, 'metric'), fetchSignature(b, 'metric'), 'ce qu’on montre ne redemande rien');
  b.wiki.lang = 'de';
  assert.notEqual(fetchSignature(a, 'metric'), fetchSignature(b, 'metric'));
});
