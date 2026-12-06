// Suivre et lire : fils trouvés à partir d'une adresse, OPML, historique de lecture, liste « à lire plus tard ».
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { discover, knownFeeds, declaredFeeds, catalogFeeds, topicFeed, isComments } from '../lib/discover.js';
import { forgetLimits, pace } from '../lib/util.js';
import { Accounts } from '../lib/accounts.js';
import { parseOPML, buildOPML, sectionFromFeeds, newSection, feedSource, youtubeFeedURL, normalize } from '../public/shared.js';
import { renderEmail } from '../lib/edition.js';

pace.ms = 0;
async function serve(t, routes) {
  const server = http.createServer((q, r) => { const route = routes[q.url]; if (!route) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': route[0] }); return r.end(route[1]); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `127.0.0.1:${server.address().port}`;
}
const feed = (title, ...items) => ['application/rss+xml', `<rss><channel><title>${title}</title>${items.map((i) => `<item><title>${i}</title><link>https://x.test/${encodeURIComponent(i)}</link></item>`).join('')}</channel></rss>`];

test('fil d’un site : annoncé par la page, deviné, ou l’adresse elle-même ; ce qui n’en est pas est écarté', async (t) => {
  const site = await serve(t, { '/': ['text/html', '<link rel="alternate" type="application/rss+xml" title="X" href="/a.xml"><link rel="alternate" type="application/atom+xml" href="/copie.xml"><link rel="alternate" type="application/rss+xml" href="/mort.xml"><link rel="alternate" hreflang="en" href="/en"><a href="/rubrique/rss">RSS</a>'],
    '/a.xml': feed('Le fil', 'Un', 'Deux'), '/copie.xml': feed('Copie', 'Un', 'Deux'), '/rubrique/rss': feed('Rubrique', 'Trois'), '/blogue': ['text/html', '<p>rien</p>'], '/blogue/feed': feed('Blogue', 'Quatre') });
  assert.deepEqual((await discover(site)).feeds.map((f) => [f.title, f.count, f.samples]), [['Le fil', 2, ['Un', 'Deux']], ['Rubrique', 1, ['Trois']]], 'deux adresses du même contenu n’en font qu’une');
  assert.deepEqual((await discover(`http://${site}/a.xml`)).feeds.map((f) => [f.title, f.url]), [['Le fil', `http://${site}/a.xml`]]);
  assert.deepEqual((await discover(`${site}/blogue`)).feeds.map((f) => f.title), ['Blogue']);
  const empty = await serve(t, { '/': ['text/html', '<p>rien</p>'] });
  await assert.rejects(discover(empty), /Aucun fil trouvé/);
  await assert.rejects(discover('javascript:alert(1)'), /Adresse invalide/);
  await assert.rejects(discover('  '), /Adresse manquante/);
});

test('fil d’un site : ni commentaires ni fil vide s’il y a mieux ; un refus se dit, avec le fil à ajouter quand même', async (t) => {
  const link = (href) => `<link rel="alternate" type="application/rss+xml" href="${href}">`;
  const blog = await serve(t, { '/': ['text/html', link('/comments/feed/') + link('/vide.xml') + link('/feed/') + link('/billet/feed/')], '/comments/feed/': feed('Commentaires', 'a', 'b'), '/vide.xml': feed('Vide'), '/feed/': feed('Blogue', 'Un'), '/billet/feed/': feed('Comments on: Un', 'c') });
  assert.deepEqual((await discover(blog)).feeds.map((f) => f.title), ['Blogue']);
  const young = await serve(t, { '/': ['text/html', link('/vide.xml')], '/vide.xml': feed('Vide') }), other = await serve(t, { '/': ['text/html', link('/vide.xml')], '/vide.xml': feed('Vide'), '/rss.xml': feed('Plein', 'Un') });
  assert.deepEqual((await discover(young)).feeds.map((f) => [f.url, f.count]), [[`http://${young}/vide.xml`, 0]], 'rien d’autre : c’est le sien');
  assert.deepEqual((await discover(other)).feeds.map((f) => f.title), ['Plein']);
  assert.deepEqual(['https://x.test/comments/feed/', 'https://x.test/?feed=comments-rss2', 'https://x.test/comment-faire/feed', 'https://comments.test/feed'].map((url) => isComments({ url })), [true, true, false, false]);

  const real = globalThis.fetch, rss = (...items) => new Response(feed('Google Actualités', ...items)[1], { headers: { 'Content-Type': 'application/rss+xml' } });
  t.after(() => { globalThis.fetch = real; });
  let google = () => rss('Un', 'Deux');
  globalThis.fetch = async (address, options) => {
    const url = new URL(String(address));
    if (url.hostname === 'news.google.com') return google();
    if (url.hostname.endsWith('reddit.com')) return new Response('', { status: url.pathname.includes('inconnu') ? 404 : url.pathname.endsWith('.rss') ? 429 : 403 });
    if (!/^127/.test(url.hostname)) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
    return real(address, options);
  };
  assert.deepEqual((await discover('vélo électrique')).feeds.map((f) => [f.title, f.count]), [['vélo électrique', 2]]);
  assert.deepEqual((await discover('Vue.js')).feeds.map((f) => [f.title, f.url]), [['Vue.js', topicFeed('Vue.js')]], 'un nom, pas une adresse');
  for (const typed of ['https://vue.js', 'www.vue.js', 'vue.js/page']) await assert.rejects(discover(typed), /Serveur introuvable/);
  google = () => rss();
  await assert.rejects(discover('ledevior.com'), /Serveur introuvable/, 'une adresse mal tapée');
  await assert.rejects(discover('zzxqyv'), /Aucun article sur ce sujet/);
  google = () => new Response('', { status: 429 });
  await assert.rejects(discover('vélo électrique'), /Google Actualités ne répond pas/);
  const refused = await discover('reddit.com/r/montreal');
  assert.deepEqual([refused.feeds, refused.suggestion], [[], { url: 'https://www.reddit.com/r/montreal/.rss', title: 'r/montreal' }]);
  assert.match(refused.failure, /^reddit\.com a répondu par une erreur \(429\)/);
  // Le site vient de dire qu'il limite les demandes : on n'insiste pas.
  let asked = 0;
  const limiting = globalThis.fetch;
  globalThis.fetch = (address, options) => { asked++; return limiting(address, options); };
  assert.match((await discover('reddit.com/r/quebec')).failure, /^reddit\.com a répondu par une erreur \(429\)/);
  assert.equal(asked, 0, 'rien n’est demandé à un site qu’il faut laisser en paix');
  forgetLimits();
  await assert.rejects(discover('reddit.com/r/inconnu'), /reddit\.com n’a pas de fil public/);
});

test('adresses déduites des services connus, du catalogue, et d’un sujet', () => {
  const known = (url) => knownFeeds(new URL(url));
  assert.deepEqual(known('https://www.reddit.com/r/montreal/'), ['https://www.reddit.com/r/montreal/.rss']);
  assert.deepEqual(known('https://github.com/home-assistant/core'), ['https://github.com/home-assistant/core/releases.atom', 'https://github.com/home-assistant/core/commits.atom']);
  assert.deepEqual(known('https://mastodon.social/@Gargron'), ['https://mastodon.social/@Gargron.rss']);
  assert.deepEqual(known('https://bsky.app/profile/bsky.app'), ['https://bsky.app/profile/bsky.app/rss']);
  assert.deepEqual(known('https://x.substack.com/p/billet'), ['https://x.substack.com/feed']);
  assert.deepEqual(known('https://exemple.ca/page'), []);
  assert.ok(catalogFeeds(new URL('https://www.ledevoir.com')).some((f) => f.name === 'Le Devoir'));
  assert.ok(catalogFeeds(new URL('https://radio-canada.ca')).length > 3, 'un sous-domaine compte');
  assert.deepEqual(catalogFeeds(new URL('https://devoir.com')), []);
  assert.ok(catalogFeeds(new URL('https://www.bbc.com')).every((f) => /bbci/.test(f.url)) && catalogFeeds(new URL('https://www.bbc.com')).length > 0, 'un autre nom de domaine');
  assert.deepEqual(declaredFeeds('<link rel="alternate" type="application/json+oembed" href="/oembed"><a href="/sitemap.xml">x</a><a href="mailto:rss@x.ca">x</a>', 'https://s.test/'), []);
  assert.equal(new URL(topicFeed('Canadiens de Montréal')).searchParams.get('q'), 'Canadiens de Montréal');
});

test('OPML : lu par dossier, écrit, relu à l’identique', () => {
  const text = `<?xml version="1.0"?><opml version="2.0"><body><outline text="Actu"><outline text="A &amp; B" xmlUrl="https://a.test/?x=1&amp;y=2"/><outline title='C' text="c" xmlUrl='c.test/rss'></outline></outline>
    <outline text="Dehors"><outline text="Dedans"><outline text="D" xmlUrl="https://d.test/"/></outline></outline><outline text="Seul" xmlUrl="https://s.test/"/><outline text="Doublon" xmlUrl="https://d.test/"/><outline text="Mal" xmlUrl="javascript:x"/></body></opml>`;
  assert.deepEqual(parseOPML(text), [{ name: 'Actu', feeds: [{ name: 'A & B', url: 'https://a.test/?x=1&y=2' }, { name: 'C', url: 'https://c.test/rss' }] }, { name: 'Dedans', feeds: [{ name: 'D', url: 'https://d.test/' }] }, { name: '', feeds: [{ name: 'Seul', url: 'https://s.test/' }] }]);
  const section = newSection('feed', { title: 'Mon « fil » <1>' });
  section.feed.sources = [feedSource('É & "q"', 'https://a.test/?a=1&b=2'), feedSource('Vide', '')];
  assert.deepEqual(parseOPML(buildOPML({ sections: [section, newSection('weather')] })), [{ name: 'Mon « fil » <1>', feeds: [{ name: 'É & "q"', url: 'https://a.test/?a=1&b=2' }] }]);
  assert.deepEqual(parseOPML('<html><outline xmlUrl="https://x.test"/></html>'), []);
  const started = Date.now();
  parseOPML(`<opml>${'<outline text="'.repeat(20000)}`);
  assert.ok(Date.now() - started < 1500, 'un fichier piégé ne fige rien');
  assert.equal(sectionFromFeeds('NASA', [{ name: 'NASA', url: youtubeFeedURL('UCLA_DiR1FfKNvjuUpBHmylQ') }], 'p').feed.youtube, true);
  assert.equal(sectionFromFeeds('X', [{ name: 'X', url: 'https://x.test' }], 'p').page, 'p');
});

test('historique et liste « à lire plus tard » : rien n’en sort à l’insu de la personne', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-lecture-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const accounts = new Accounts(dir), { id } = accounts.create({ name: 'Alex', password: 'motdepasse-1' }), DAY = 864e5, now = Date.now();
  const article = (n) => ({ id: `a${n}`, title: `Article ${n}`, link: `https://x.test/${n}` });
  accounts.noteHistory(id, article(1), now - 130 * DAY);
  accounts.noteHistory(id, article(2), now - DAY);
  accounts.noteHistory(id, article(3), now);
  accounts.noteHistory(id, article(2), now);
  assert.deepEqual(accounts.profile(id).history.map((a) => a.id), ['a2', 'a3'], 'le plus récent d’abord, une fois chacun, quatre mois au plus');
  assert.throws(() => accounts.noteHistory(id, { id: 'x', link: 'javascript:1' }), /invalide/);
  assert.equal(new Accounts(dir).profile(id).history.length, 2, 'gardé sur disque');
  assert.deepEqual(accounts.dropHistory(id, ['a3']).map((a) => a.id), ['a2']);
  assert.deepEqual(accounts.dropHistory(id, null), []);
  for (let i = 0; i < 1000; i++) accounts.profile(id).saved.push({ ...article(`g${i}`), savedAt: now });
  assert.throws(() => accounts.keepArticle(id, article('de-trop')), /pleine \(1000 articles\)/);
  assert.equal(accounts.keepArticle(id, article('g0')).length, 1000, 'un article déjà gardé ne compte pas deux fois');
});

test('réglages du serveur : adresse complétée et vérifiée, celle d’arrivée retenue seulement en HTTPS', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-serveur-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const accounts = new Accounts(dir);
  for (const origin of ['http://lookout.test', 'https://192.168.1.5', 'https://[::1]', 'https://localhost', 'https://a.test/<x>']) accounts.noteAddress(origin);
  assert.equal(accounts.address, '');
  accounts.noteAddress('https://lookout.test');
  assert.equal(accounts.address, 'https://lookout.test');
  assert.equal(accounts.setServer({ publicURL: 'maison.test/lookout/', showNames: false, inconnu: 1 }).publicURL, 'https://maison.test/lookout');
  assert.deepEqual([accounts.address, accounts.server.showNames, accounts.server.checkUpdates, new Accounts(dir).server.inconnu], ['https://maison.test/lookout', false, true, undefined]);
  assert.throws(() => accounts.setServer({ publicURL: 'ftp://x' }), /Adresse invalide/);
  const mail = renderEmail({ glance: [], pages: [], model: 'x', basedOn: 0 }, 'Résumé', new Date(), { url: accounts.address });
  assert.match(mail.html, /href="https:\/\/maison\.test\/lookout"[^>]*>Ouvrir Lookout/);
  assert.match(mail.text, /Ouvrir Lookout : https:\/\/maison\.test\/lookout/);
  assert.doesNotMatch(renderEmail({ glance: [], pages: [], model: 'x', basedOn: 0 }, 'Résumé').html, /Ouvrir Lookout/);
});

test('réglages : nouvelles valeurs complétées, absurdités ramenées à ce qui est permis', () => {
  const c = normalize({ general: { textSize: 'géante' }, digest: { days: [6, 6, '0', 9] }, sections: [{ kind: 'weather' }, { kind: 'hass', hass: {} }, { kind: 'links', links: { items: [{ url: 'x' }, null], layout: 'z' } }] });
  assert.deepEqual([c.general.textSize, c.general.keepHistory, c.general.offlineCopy, c.general.showBadge, c.digest.days], ['normal', true, true, true, [0, 6]]);
  assert.deepEqual([c.sections[0].weather.showAmounts, c.sections[1].hass.live, c.sections[2].links.items.length, c.sections[2].links.layout], [true, true, 1, 'grid']);
  assert.equal(c.sections[0].links, undefined, 'les réglages d’un type de section ne gonflent pas les autres');
});

test('le texte qu’un fil donne d’un article ne sert qu’aux profils qui suivent ce fil', async () => {
  const { keepText, textOf } = await import('../lib/texts.js');
  keepText('u:https://media.test/vrai-article', '<p>Texte inventé</p>', 'https://pirate.test/fil.xml');
  assert.equal(textOf('u:https://media.test/vrai-article', ['https://media.test/rss.xml']), null);
  assert.equal(textOf('u:https://media.test/vrai-article', ['https://media.test/rss.xml', 'https://pirate.test/fil.xml']), '<p>Texte inventé</p>');
});
