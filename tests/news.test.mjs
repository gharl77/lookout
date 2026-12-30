// L'essentiel, sujets regroupés, « les plus couvertes d'abord » ; grandes nouvelles annoncées ; journal des notifications.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { rankStories, topSections, fetchTop } from '../lib/top.js';
import { storyEvents, gasEvents, showEvents, diffEvents } from '../lib/notify.js';
import { Notices } from '../lib/notices.js';
import { Accounts } from '../lib/accounts.js';
import { topicClusters, outletOf, outletsOf, present, newSection, normalize, feedSource, NOTICE_KINDS } from '../public/shared.js';

const NOW = new Date(2026, 11, 1, 18).getTime(), H = 3600e3;
let n = 0;
const article = (title, host, more = {}) => ({ id: `a${++n}`, key: `k${n}`, title, link: `https://${host}/${n}`, source: host, date: NOW - H, summary: '', ...more });

test('un média n’est compté qu’une fois, quels que soient ses fils', () => {
  assert.equal(outletOf(article('x', 'www.lapresse.ca')), outletOf(article('x', 'lapresse.ca')));
  assert.equal(outletOf(article('x', 'ici.radio-canada.ca')), 'radio-canada.ca');
  assert.equal(outletOf(article('x', 'www.bbc.co.uk')), 'bbc.co.uk');
  // Google Actualités : le média est celui que nomme la source.
  const google = (source) => ({ ...article('x', 'news.google.com'), source });
  assert.notEqual(outletOf(google('La Presse')), outletOf(google('Le Devoir')));
  assert.equal(outletsOf([article('Titre un', 'lapresse.ca'), article('Titre deux', 'www.lapresse.ca'), article('Titre trois', 'ledevoir.com')]), 2);
});

const QUAKE = [article('Séisme au Chili : au moins douze morts à Valparaiso', 'lapresse.ca'), article('Chili : un séisme fait douze morts près de Valparaiso', 'ledevoir.com'), article('Un puissant séisme secoue Valparaiso, au Chili', 'ici.radio-canada.ca')];
const RATE = [article('La Banque du Canada abaisse son taux directeur à 2 %', 'lapresse.ca'), article('Taux directeur : la Banque du Canada coupe encore', 'ledevoir.com')];

test('une vraie nouvelle n’est pas prise pour un rabais parce que son titre dit « deal »', () => {
  const peace = [article('Ukraine and Russia sign peace deal in Geneva', 'bbc.co.uk'), article('Russia and Ukraine reach peace deal after Geneva talks', 'cbc.ca'), article('Peace deal signed by Ukraine and Russia in Geneva', 'theguardian.com')];
  const shop = [article('Best deals on Samsung TVs this week', 'cnet.com'), article('Samsung TVs: the best deals on TVs this week', 'theverge.com')];
  const off = [article('Dyson vacuums are 40% off at Amazon today', 'cnet.com'), article('Amazon has Dyson vacuums at 40% off today', 'theverge.com')];
  const stories = rankStories([...peace, ...shop, ...off], { min: 2, now: NOW });
  assert.deepEqual(stories.map((a) => a.story.outlets), [3]);
  assert.match(stories[0].title, /peace deal/i);
});

test('les nouvelles dont le plus de médias parlent passent devant ; seules, elles n’y sont pas', () => {
  const alone = article('Le chat du premier ministre a disparu', 'lapresse.ca'), sale = [article('Vendredi fou : les meilleures aubaines de téléviseurs Samsung', 'lapresse.ca'), article('Vendredi fou : les aubaines sur les téléviseurs Samsung', 'ledevoir.com')];
  const stories = rankStories([...RATE, ...QUAKE, alone, ...sale], { min: 2, now: NOW });
  assert.deepEqual(stories.map((a) => a.story.outlets), [3, 2]);
  assert.match(stories[0].title, /Valparaiso/);
  assert.equal(stories[0].members.length, 3);
  assert.deepEqual(stories[0].others.length, 2);
  assert.deepEqual(rankStories([...RATE, ...QUAKE], { min: 3, now: NOW }).length, 1);
  // Une nouvelle d'hier, même plus reprise, finit par passer derrière.
  const old = QUAKE.map((a) => ({ ...a, date: NOW - 30 * H }));
  assert.match(rankStories([...RATE, ...old], { min: 2, now: NOW })[0].title, /Banque/);
});

test('d’où L’essentiel est tiré : les fils affichés, sans YouTube ni ceux mis à part', async () => {
  const feed = (title, more = {}) => { const s = newSection('feed', { title, ...more }); s.feed.sources = [feedSource('x', 'https://exemple.test/rss')]; return s; };
  const news = feed('Actualités'), hidden = feed('Cachée', { enabled: false }), videos = feed('Vidéos'), apart = feed('À part'), top = newSection('top');
  videos.feed.youtube = true;
  top.top.exclude = [apart.id];
  news.feed.excludeKeywords = 'taux';
  const config = normalize({ sections: [news, hidden, videos, apart, top] });
  assert.deepEqual(topSections(config, top.top).map((s) => s.title), ['Actualités']);
  const { articles, looked } = await fetchTop(top.top, config, async () => ({ articles: [...QUAKE, ...RATE] }), NOW);
  assert.deepEqual([articles.length, looked.sections], [1, 1]);   // les mots exclus de la section comptent aussi
  await assert.rejects(fetchTop(top.top, normalize({ sections: [top] }), async () => null, NOW), /section de fils/);
});

test('deux morceaux d’un même événement ne font qu’un sujet ; deux événements restent deux', () => {
  const topics = topicClusters([...QUAKE, ...RATE, article('Michael Caine est mort à 93 ans', 'a.ca'), article('L’acteur Michael Caine s’éteint à 93 ans', 'b.ca'), article('Mort de Michael Caine : le monde du cinéma en deuil', 'c.ca')]);
  const of = (list) => new Set(list.map((a) => topics.get(a.id)));
  assert.equal(of(QUAKE).size, 1);
  assert.equal(of(RATE).size, 1);
  assert.notDeepEqual([...of(QUAKE)], [...of(RATE)]);
  // Des mois, des années, des mots passe-partout ne rapprochent pas.
  const apart = [article('Calendrier des spectacles de décembre 2026 à Montréal', 'a.ca'), article('Les meilleurs films de décembre 2026', 'b.ca')], map = topicClusters(apart);
  assert.ok(map.get(apart[0].id) === undefined || map.get(apart[0].id) !== map.get(apart[1].id));
});

test('« les plus couvertes d’abord », puis les plus récentes', () => {
  const list = [article('Un', 'a.ca', { date: NOW - 1 * H }), article('Deux', 'b.ca', { date: NOW - 3 * H }), article('Trois', 'c.ca', { date: NOW - 2 * H })], cover = new Map([[list[1].id, 4]]);
  const shown = present(list, { ...newSection('feed').feed, maxAgeHours: 0, ordering: 'covered' }, [], 10, {}, null, null, (a) => cover.get(a.id) ?? 1);
  assert.deepEqual(shown.map((a) => a.title), ['Deux', 'Un', 'Trois']);
});

test('une grande nouvelle est annoncée une fois, même quand elle grossit ; rien au démarrage', () => {
  const section = newSection('top'), memory = {}, told = new Map(), general = {};
  section.top.notify = 3;
  const story = (title, ids, outlets) => ({ ...article(title, 'lapresse.ca'), story: { outlets }, members: ids.map((id) => ({ id })) }), see = (list, at = NOW) => storyEvents(section, { articles: list }, memory, told, general, at).map((e) => [e.title, e.body]);
  assert.deepEqual(see([story('Déjà là', ['1', '2', '3'], 4)]), []);
  assert.deepEqual(see([story('Déjà là', ['1', '2', '3', '9'], 5), story('Petite', ['4', '5'], 2)]), []);
  assert.deepEqual(see([story('Petite devenue grande', ['4', '5', '6'], 3)]), [['3 médias en parlent', 'Petite devenue grande']]);
  assert.deepEqual(see([story('Autre titre', ['6', '7', '8'], 6)]), []);   // la même, par un de ses articles
  // Redémarrage : ce qui a été dit est retenu, et la surveillance reprend aussitôt.
  assert.deepEqual(storyEvents(section, { articles: [story('Petite', ['4'], 5), story('Toute neuve', ['20', '21'], 3)] }, {}, told, general, NOW).map((e) => e.body), ['Toute neuve']);
  section.top.notify = 2;   // le seuil change : on repart de là
  assert.deepEqual(see([story('Deux médias', ['30', '31'], 2)]), []);
  section.top.notify = 0;
  assert.deepEqual(see([story('Énorme', ['40'], 9)]), []);
});

test('prix de l’essence sous le seuil : une fois, jusqu’à ce qu’il remonte', () => {
  const section = newSection('gas'), memory = {}, see = (price, options) => gasEvents(section, { gas: { lowest: price, stations: [{ brand: 'Costco', address: '300 rue Bridge', km: 2.1, price }, { brand: 'Esso', km: 3, price: price + 2 }] } }, memory, options);
  section.gas.notifyBelow = 145;
  assert.deepEqual(see(150), []);
  assert.deepEqual(see(144.9, { quiet: true }), []);
  const [event] = see(144.9);
  assert.deepEqual([event.title, event.body, event.kind], ['Essence à 144,9 ¢', 'Costco, 300 rue Bridge · à 2,1 km', 'gas']);
  assert.deepEqual([see(143), see(145.2), see(144)].flat(), []);   // à peine au-dessus : ce n'est pas remonté
  assert.deepEqual(see(150), []);
  assert.equal(see(140).length, 1);
  assert.deepEqual(gasEvents(section, { gas: { stations: null } }, {}), []);
});

test('épisode d’une série suivie : le jour même, à partir de neuf heures', () => {
  const section = newSection('releases'), told = new Map(), shows = [{ show: 1, name: 'STAT', where: 'ICI Télé', next: { season: 5, number: 3, name: 'Titre', day: '2026-12-01', at: new Date(2026, 11, 1, 19, 30).getTime() }, previous: { season: 5, number: 2, day: '2026-11-30', at: null } }, { show: 2, name: 'Demain', next: { season: 1, number: 1, day: '2026-12-02', at: null } }];
  assert.deepEqual(showEvents(section, { shows }, told, { now: new Date(2026, 11, 1, 8).getTime() }), []);
  assert.deepEqual(showEvents(section, { shows }, told, { now: NOW, quiet: true }), []);
  const [event, ...more] = showEvents(section, { shows }, told, { now: NOW });
  assert.deepEqual([event.title, event.kind, more.length], ['STAT', 'show', 0]);
  assert.match(event.body, /^Saison 5, épisode 3 · Titre · 19/);
  assert.deepEqual(showEvents(section, { shows }, told, { now: NOW }), []);
});

test('alertes des autres lieux de la carte : une seule notification pour plusieurs lieux', () => {
  const section = newSection('weather'), memory = {}, prefs = { alerts: true, general: {} }, snow = { type: 'warning', name: 'Avertissement de neige', color: 'yellow', summary: 'Beaucoup.' };
  const see = (main, ...places) => diffEvents(section, { weather: { alerts: main }, places: places.map(([name, alerts]) => ({ id: name, name, weather: { alerts } })) }, memory, prefs).map((e) => [e.title, e.kind]);
  assert.deepEqual(see([], ['Québec', []]), []);
  assert.deepEqual(see([snow], ['Québec', [snow]]), [['Avertissement de neige (jaune) — Montréal, Québec, Québec', 'alert']]);
  assert.deepEqual(see([snow], ['Québec', [snow]], ['Saguenay', [snow]]), []);   // lieu ajouté : point de départ
  assert.deepEqual(see([snow], ['Québec', [{ ...snow, color: 'red' }]], ['Saguenay', [snow]]), [['Avertissement de neige (rouge) — Québec', 'alert']]);
  // Un lieu qui ne répond pas une fois garde ce qu'on en savait.
  assert.deepEqual(see([snow], ['Saguenay', [snow]]), []);
  assert.deepEqual(see([snow], ['Québec', [{ ...snow, color: 'red' }]], ['Saguenay', [snow]]), []);
  section.weather.alertPlaces = false;
  assert.deepEqual(see([snow], ['Québec', [{ ...snow, name: 'Tempête hivernale' }]]), []);
});

test('journal : ce qui a été envoyé, tu ou refusé ; vu, retiré, effacé, borné', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'journal-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const notices = new Notices((id) => path.join(dir, `${id}.json`)), add = (title, outcome, at = NOW) => notices.add('a', { kind: 'alert', title, body: 'x' }, outcome, at);
  add('Un', { devices: 2, delivered: 2 });
  add('Deux', { quiet: true }, NOW + 1000);
  add('Trois', { muted: 2 }, NOW + 2000);
  assert.deepEqual(notices.list('a').list.map((x) => [x.title, x.delivered, x.quiet ?? false, x.muted ?? 0]), [['Trois', 0, false, 2], ['Deux', 0, true, 0], ['Un', 2, false, 0]]);
  assert.equal(notices.unseen('a'), 3);
  notices.seen('a', NOW + 1500);
  assert.equal(notices.unseen('a'), 1);
  notices.remove('a', notices.list('a').list[0].id);
  assert.deepEqual(new Notices((id) => path.join(dir, `${id}.json`)).list('a').list.map((x) => x.title), ['Deux', 'Un']);   // gardé sur le disque
  for (let i = 0; i < 230; i++) add(`n${i}`, {}, NOW + 5000 + i);
  assert.equal(notices.list('a').list.length, 200);
  add('Plus tard', {}, NOW + 40 * 864e5);
  assert.deepEqual(notices.list('a').list.map((x) => x.title), ['Plus tard']);   // trente jours
  notices.clear('a');
  assert.deepEqual(notices.list('a').list, []);
  assert.deepEqual(notices.list('b').list, []);
});

test('chaque appareil choisit ce qu’il reçoit, et le garde quand il se réabonne', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'appareils-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const accounts = new Accounts(dir), { id } = accounts.create({ name: 'Alex', password: 'motdepasse' }), token = accounts.startSession({ id }, 'x', '1'), subscription = { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'a', auth: 'b' } };
  accounts.addPush(id, token, subscription, 'fr');
  assert.deepEqual(accounts.mutePush(id, subscription.endpoint), []);
  assert.deepEqual(accounts.mutePush(id, subscription.endpoint, ['goal', 'inconnu', 'article']), ['goal', 'article']);
  accounts.addPush(id, token, subscription, 'fr');
  assert.deepEqual(accounts.pushSubscriptions(id)[0].mute, ['goal', 'article']);
  assert.equal(accounts.mutePush(id, 'https://fcm.googleapis.com/autre', []), null);
  assert.deepEqual(accounts.mutePush(id, subscription.endpoint, []), []);
  assert.ok(NOTICE_KINDS.every(([kind, name]) => /^[a-z]+$/.test(kind) && name));
});

test('clé de partage et étiquettes : une clé n’ajoute que des pages, pour son profil', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'garder-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const accounts = new Accounts(dir), { id } = accounts.create({ name: 'Alex', password: 'motdepasse' });
  assert.equal(accounts.keepKey(id), null);
  const key = accounts.createKeepKey(id);
  assert.equal(accounts.keepKeyOwner(key, '1.1.1.1').id, id);
  assert.ok(accounts.keepKey(id).lastUsedAt);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, 'users.json'), 'utf8'), new RegExp(key.slice(10, 30)), 'seule son empreinte est gardée');
  const again = accounts.createKeepKey(id);
  assert.throws(() => accounts.keepKeyOwner(key, '1.1.1.2'), /Clé de partage inconnue/);
  assert.equal(accounts.keepKeyOwner(again, '1.1.1.1').id, id);
  accounts.removeKeepKey(id);
  assert.throws(() => accounts.keepKeyOwner(again, '1.1.1.3'));
  for (let i = 0; i < 30; i++) try { accounts.keepKeyOwner('fausse', '9.9.9.9'); } catch { /* attendu */ }
  assert.throws(() => accounts.keepKeyOwner('fausse', '9.9.9.9'), /essais|Trop|Réessayez/i);   // comme à la connexion
  const [saved] = accounts.keepArticle(id, { id: 'p', title: 'Page', link: 'https://exemple.test/p', labels: ['  Recettes ', 'recettes', '', 'x'.repeat(60)] });
  assert.deepEqual(saved.labels, ['Recettes', 'x'.repeat(30)]);
  accounts.keepArticle(id, { id: 'p', title: 'Page', link: 'https://exemple.test/p' });
  assert.deepEqual(accounts.profile(id).saved[0].labels, ['Recettes', 'x'.repeat(30)]);   // gardé de nouveau : ses étiquettes restent
  accounts.labelArticle(id, 'p', []);
  assert.equal('labels' in accounts.profile(id).saved[0], false);
});
