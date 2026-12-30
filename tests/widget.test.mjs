// Widget de l'iPhone : le rendez-vous choisi (lib/widget.js), le script de Scriptable (public/scriptable.txt), la route /widget et sa clé.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { nextEvent, upcoming, forecast, gamesFor, commutes, partsOf } from '../lib/widget.js';
import { startLookout } from './fixtures/serveur.mjs';

const ZONE = 'America/Toronto', at = (text) => Date.parse(text);
const timed = (title, start, end) => ({ title, start: at(start), end: at(end), allDay: false });
const whole = (title, first, after) => ({ title, start: at(`${first}T00:00:00Z`), end: at(`${after}T00:00:00Z`), allDay: true });

test('le prochain rendez-vous : ni fini, ni un match, et pas caché par une journée entière', () => {
  const day = whole('Congé', '2026-12-16', '2026-12-17'), dentist = timed('Dentiste', '2026-12-16T19:00:00Z', '2026-12-16T20:00:00Z'), tomorrow = timed('Réunion', '2026-12-17T14:00:00Z', '2026-12-17T15:00:00Z');
  const noon = at('2026-12-16T17:00:00Z'), evening = at('2026-12-17T01:30:00Z');   // midi, puis 20 h 30, à Toronto
  assert.equal(nextEvent([day, dentist, tomorrow], ZONE, noon).title, 'Dentiste');
  assert.equal(nextEvent([day, tomorrow], ZONE, noon).title, 'Congé');
  // À 20 h 30, il est déjà le 17 en temps universel : le congé du 16 n'est pas fini pour autant.
  assert.equal(nextEvent([day, dentist, tomorrow], ZONE, evening).title, 'Congé');
  assert.equal(nextEvent([day, tomorrow], ZONE, at('2026-12-17T06:00:00Z')).title, 'Réunion');
  assert.equal(nextEvent([{ ...dentist, game: true }], ZONE, noon), null);
  assert.equal(nextEvent(undefined, undefined, noon), null);
});

test('ce que les widgets reçoivent : rendez-vous à venir, jours de prévision, matchs dans l’ordre utile, trajets en minutes', () => {
  const noon = at('2026-12-16T17:00:00Z'), hour = 3600e3;
  const events = [timed('Fini', '2026-12-16T13:00:00Z', '2026-12-16T14:00:00Z'), whole('Congé', '2026-12-16', '2026-12-17'), { ...timed('Match', '2026-12-16T19:00:00Z', '2026-12-16T22:00:00Z'), game: true },
    timed('Dentiste', '2026-12-16T19:00:00Z', '2026-12-16T20:00:00Z'), timed('Réunion', '2026-12-17T14:00:00Z', '2026-12-17T15:00:00Z')];
  assert.deepEqual(upcoming(events, ZONE, noon, 2).map((e) => e.title), ['Congé', 'Dentiste']);
  assert.deepEqual(upcoming(undefined, undefined, noon), []);
  // La météo garde la veille : la prévision commence aujourd'hui.
  const days = [-1, 0, 1, 2].map((i) => ({ date: at('2026-12-16T05:00:00Z') + i * 24 * hour, high: i }));
  assert.deepEqual(forecast(days, noon, 2, 'America/Toronto').map((d) => d.high), [0, 1]);
  const game = (state, offset, name) => ({ league: 'LNH', state, detail: state, date: noon + offset * hour, away: { abbreviation: name, name, score: 1 }, home: { abbreviation: 'MTL', name: 'Canadiens', score: 2 }, link: null });
  const games = [game('final', -30, 'Avant-hier'), game('final', -20, 'Hier'), game('scheduled', 30, 'Demain'), game('scheduled', 6, 'Ce soir'), game('live', -1, 'En cours'), game('other', 2, 'Reporté'), { state: 'live' }];
  assert.deepEqual(gamesFor(games, noon, 4).map((g) => g.away.abbreviation.slice(0, 6)), ['En cou', 'Ce soi', 'Demain', 'Hier']);
  assert.deepEqual(gamesFor(games, noon, 1)[0].away, { abbreviation: 'En cou', name: 'En cours', score: '1' });
  assert.deepEqual(gamesFor(undefined), []);
  assert.deepEqual(commutes([{ name: 'Bureau', duration: 1130, distance: 21400, via: 'A-40', error: null }, { name: 'Maison', duration: 0, distance: 0, via: '', error: 'Clé refusée' }]),
    [{ name: 'Bureau', minutes: 19, km: 21, via: 'A-40', error: null }, { name: 'Maison', minutes: null, km: null, via: null, error: 'Clé refusée' }]);
  // La prévision se lit à la date, au fuseau de l'endroit : le jour du retour à l'heure normale dure 25 h et reste « aujourd'hui » jusqu'à minuit.
  const fall = [Date.UTC(2026, 9, 31, 4), Date.UTC(2026, 10, 1, 4), Date.UTC(2026, 10, 2, 5)].map((date, i) => ({ date, high: i }));
  assert.deepEqual(forecast(fall, Date.UTC(2026, 10, 2, 4, 30), 5, 'America/Toronto').map((d) => d.high), [1, 2]);
  assert.deepEqual(forecast(fall, Date.UTC(2026, 10, 2, 5, 30), 5, 'America/Toronto').map((d) => d.high), [2]);
  assert.deepEqual([...partsOf('games, Podcast,nimporte')], ['games', 'podcast']);
  assert.deepEqual([...partsOf(null)], ['news', 'weather', 'next']);
});

const SCRIPT = fs.readFileSync(new URL('../public/scriptable.txt', import.meta.url), 'utf8');
/** Exécute le script avec de faux objets de Scriptable. Renvoie { texts, asked, shown, files }. `files` : ce que l'iPhone a gardé. */
async function runScript(answer, { now, script = SCRIPT, family = 'medium', parameter = null, files = new Map(), images = true, where = { runsInWidget: true } }) {
  const texts = [], asked = {}, symbols = [], links = [], fetched = [];
  // Un bloc accepte tout ce que Scriptable offre (addSpacer, layoutVertically…) ; seuls les textes et les images sont notés.
  const block = () => new Proxy({}, { get: (own, name) => (name in own ? own[name] : name === 'addText' ? (text) => { texts.push(text); return block(); } : name === 'addStack' ? block
    : name === 'addImage' ? (image) => { symbols.push(image); return {}; } : typeof name === 'symbol' || name === 'then' ? undefined : () => {}), set: (own, name, value) => { own[name] = value; if (name === 'url') links.push(value); return true; } });
  class FakeDate extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
  // La première demande est celle des données ; les suivantes vont chercher des images (photos, logo).
  class Request { constructor(url) { this.url = url; asked.url ??= url; } async loadJSON() { asked.headers = this.headers; if (answer instanceof Error) throw answer; return structuredClone(answer); }
    async loadImage() { fetched.push(this.url); if (!images) throw new Error('image'); return { size: { width: 1200, height: 800 }, from: this.url }; } }
  let shown = null;
  const context = { config: { widgetFamily: family, ...where }, args: { widgetParameter: parameter }, ListWidget: function ListWidget() { return block(); }, Color: class { static dynamic() { return {}; } }, Request, Date: FakeDate, JSON,
    Font: { systemFont() {}, semiboldSystemFont() {}, mediumSystemFont() {} }, SFSymbol: { named: (name) => ({ image: name }) }, Size: class {}, Rect: class {}, Promise, Math,
    DrawContext: class { drawImageInRect(image) { this.image = image; } getImage() { return `photo:${this.image.from}`; } },
    FileManager: { local: () => ({ cacheDirectory: () => '/cache', joinPath: (a, b) => `${a}/${b}`, fileExists: (path) => files.has(path), readString: (path) => files.get(path), writeString: (path, text) => files.set(path, text),
      readImage: (path) => files.get(path), writeImage: (path, image) => files.set(path, 'logo') }) },
    Data: { fromString: (text) => ({ toBase64String: () => Buffer.from(text).toString('base64') }) }, Script: { setWidget(w) { shown = w; }, complete() {} } };
  await vm.runInNewContext(`(async () => {${script}\n})()`, context);
  return { texts, asked, shown, symbols, links, files, fetched };
}
const local = (...parts) => new Date(...parts).getTime();   // l'iPhone raisonne à son heure
const reply = (next, lang = 'fr') => ({ lang, open: 'https://lookout.test', headlines: [{ title: 'Une nouvelle' }], weather: { temperature: 3, condition: 'Couvert', high: 5, low: -2 }, next });

test('le script : le jour du rendez-vous est dit quand ce n’est pas aujourd’hui', async () => {
  const now = local(2026, 11, 16, 9, 0), line = async (next, lang) => (await runScript(reply({ title: 'Dentiste', allDay: false, ...next }, lang), { now })).texts.find((x) => x.includes('Dentiste'));
  assert.match(await line({ start: local(2026, 11, 16, 14, 30) }), /^14\D+30.* · Dentiste$/);
  assert.match(await line({ start: local(2026, 11, 17, 14, 30) }), /^Demain 14/);
  assert.match(await line({ start: local(2026, 11, 19, 14, 30) }), /^sam\.? 19 déc\.? 14/);
  assert.match(await line({ start: local(2026, 11, 16, 8, 30) }), /^En cours · /);
  assert.match(await line({ start: local(2026, 11, 17, 14, 30) }, 'en'), /^Tomorrow 2/);
  // Journée entière : une date à minuit UTC, la même dans tous les fuseaux.
  assert.equal(await line({ start: Date.UTC(2026, 11, 16), allDay: true }), 'Aujourd’hui · Dentiste');
  assert.equal(await line({ start: Date.UTC(2026, 11, 17), allDay: true }), 'Demain · Dentiste');
  assert.match(await line({ start: Date.UTC(2026, 11, 19), allDay: true }), /^sam\.? 19 déc\.? · Dentiste$/);
});

test('le script : clé dans l’en-tête, portail facultatif, panne dite', async () => {
  const now = local(2026, 11, 16, 9, 0), filled = SCRIPT.replace(/^const CLE = .*$/m, "const CLE = 'ma-cle';").replace(/^const PORTAIL = .*$/m, "const PORTAIL = 'a:b';");
  const { asked, texts, shown } = await runScript(reply(null), { now, script: filled, family: 'large' });
  assert.equal(asked.url, 'https://lookout.example.com/widget?show=news,weather,next&n=4');
  assert.deepEqual({ ...asked.headers }, { 'X-Lookout-Key': 'ma-cle', Authorization: `Basic ${Buffer.from('a:b').toString('base64')}` });
  assert.ok(texts.includes('Une nouvelle') && shown);
  assert.ok((await runScript(new Error('réseau'), { now })).texts.some((x) => /ne répond pas/.test(x)));
  assert.ok((await runScript({ error: 'Clé inconnue / Unknown key' }, { now })).texts.includes('Clé inconnue / Unknown key'));
});

const FULL = { lang: 'fr', open: 'https://lookout.test', updatedAt: local(2026, 11, 16, 8, 0), news: 'L’essentiel',
  headlines: [{ title: 'Une nouvelle', source: 'Média', date: local(2026, 11, 16, 8, 30), link: 'https://media.test/1' }, { title: 'Une autre', source: 'Journal', date: null, link: null }],
  weather: { place: 'Québec', temperature: -3, condition: 'Neige', code: 73, isDay: true, high: -1, low: -9, units: 'C',
    forecast: [0, 1, 2, 3, 4].map((i) => ({ date: local(2026, 11, 16 + i), high: -1 - i, low: -9 - i, code: i ? 3 : 73, condition: i ? 'Couvert' : 'Neige', pop: 40 })) },
  next: { title: 'Dentiste', start: local(2026, 11, 16, 14, 30), allDay: false },
  events: [{ title: 'Dentiste', start: local(2026, 11, 16, 14, 30), allDay: false, location: 'Clinique' }, { title: 'Réunion', start: local(2026, 11, 17, 10, 0), allDay: false, location: null }],
  commutes: { title: 'Trajets', routes: [{ name: 'Maison vers Bureau', minutes: 19, km: 21, via: 'A-40', error: null }, { name: 'Bureau vers Maison', minutes: null, km: null, via: null, error: 'Clé refusée' }] },
  games: [{ league: 'LNH', state: 'live', detail: '11:37 - 3e', date: local(2026, 11, 16, 8, 0), away: { abbreviation: 'MTL', score: '3' }, home: { abbreviation: 'MIN', score: '2' } },
    { league: 'LNH', state: 'scheduled', detail: '', date: local(2026, 11, 17, 19, 0), away: { abbreviation: 'TOR', score: '' }, home: { abbreviation: 'MTL', score: '' } }],
  podcast: { title: 'Le balado du jour', date: local(2026, 11, 16, 6, 0), minutes: 12 },
  moments: [{ date: '2026-12-14', category: 'Québec', title: 'Une tempête paralyse la région' }] };
const now16 = local(2026, 11, 16, 9, 0);
const draw = (parameter, family = 'medium', answer = FULL, extra = {}) => runScript(answer, { now: now16, parameter, family, ...extra });

test('le script : le mot du champ « Parameter » choisit le widget, et ce qu’il demande à Lookout', async () => {
  const asked = async (parameter, family) => (await draw(parameter, family)).asked.url.split('?')[1];
  assert.equal(await asked(null), 'show=news,weather,next&n=2');
  assert.equal(await asked('titres', 'large'), 'show=news&n=4');
  assert.equal(await asked(' Agenda ', 'small'), 'show=events,weather&n=3');
  assert.equal(await asked('météo'), 'show=weather,forecast&n=4');
  assert.equal(await asked('commute'), 'show=commutes&n=4');
  assert.equal(await asked('game'), 'show=games&n=4');
  assert.equal(await asked('podcast'), 'show=podcast&n=4');
  assert.equal(await asked('year', 'accessoryRectangular'), 'show=moments&n=2');
  // Les titres d'une page ou d'une section : son nom après le mot, ou seul (le résumé, avec ses titres).
  assert.equal(await asked('titres Actualités'), 'show=news&n=2&from=Actualit%C3%A9s');
  assert.equal(await asked('Headlines  Le monde '), 'show=news&n=2&from=Le%20monde');
  assert.equal(await asked('Actualités'), 'show=news,weather,next&n=2&from=Actualit%C3%A9s');
  assert.equal(await asked('meteo Québec'), 'show=weather,forecast&n=4');
});

test('le script : chaque widget montre ses données, dans chaque taille', async () => {
  const has = async (parameter, family, ...wanted) => { const { texts } = await draw(parameter, family); for (const x of wanted) assert.ok(texts.some((text) => (x instanceof RegExp ? x.test(text) : text === x)), `${parameter} ${family} : ${x} absent de ${JSON.stringify(texts)}`); return texts; };
  await has('titres', 'medium', 'L’ESSENTIEL', 'Une nouvelle', 'Une autre');
  await has('titres', 'large', 'Média · 30 min', 'Journal', /^Lookout · mis à jour à 0?8/);
  await has('titres', 'medium', 'Média · 30 min');
  // Moyen ou grand : chaque titre ouvre son article ; petit : le widget n'a qu'une destination.
  assert.ok((await draw('titres', 'medium')).links.includes('https://media.test/1'));
  assert.deepEqual((await draw('titres', 'small')).links, ['https://lookout.test']);
  await has('agenda', 'medium', 'AGENDA', '-3°', /^14\D+30 · Clinique$/, 'Dentiste', /^Demain 10/, 'Réunion');
  await has('agenda', 'small', /^14\D+30$/);
  await has('meteo', 'small', '-3°', 'Neige', '↑ -1°  ↓ -9°', 'Québec');
  const week = await has('meteo', 'medium', 'Auj.', 'jeu', '-2°', '-13°');
  assert.equal(week.filter((x) => /^(Auj\.|jeu|ven|sam|dim)$/.test(x)).length, 5);
  await has('meteo', 'large', 'Auj. · Neige', 'jeu · Couvert', '-3° / -11°');
  assert.deepEqual((await draw('meteo', 'medium')).symbols.slice(0, 3), ['cloud.snow.fill', 'cloud.snow.fill', 'cloud.fill']);
  await has('trajets', 'medium', 'TRAJETS', 'Maison vers Bureau', '21 km · par A-40', '19 min', 'Bureau vers Maison', 'Clé refusée', '—');
  await has('trajets', 'small', 'Maison vers Bureau', '19 min');
  await has('match', 'medium', 'LNH', 'MTL 3 – 2 MIN', '11:37 - 3e', /^TOR – MTL · Demain 19/);
  assert.deepEqual((await has('match', 'small', 'MTL', '3', 'MIN', '2')).filter((x) => /TOR/.test(x)), []);
  await has('balado', 'medium', 'BALADO', 'Le balado du jour', 'Aujourd’hui · 12 min');
  await has('annee', 'medium', 'L’ANNÉE', /^14 déc\.? · Québec$/, 'Une tempête paralyse la région');
  assert.deepEqual((await draw('annee')).links, ['https://lookout.test/#annee']);
  // Le résumé : la température et son symbole plutôt que des mots coupés, le rendez-vous, puis les titres.
  const summary = await draw(null, 'small');
  assert.deepEqual([summary.texts.slice(0, 3), summary.symbols], [['-3°', '-1° / -9°', summary.texts[2]], ['cloud.snow.fill']]);
  assert.match(summary.texts[2], /^14\D+30 · Dentiste$/);
  await has(null, 'medium', '-3°', 'Neige', 'Une nouvelle', 'Une autre');
  await has(null, 'large', 'Média · 30 min', /^Lookout · mis à jour/);
  // En anglais, les mots du script suivent la langue du profil.
  assert.ok((await draw('podcast', 'medium', { ...FULL, lang: 'en' })).texts.includes('Today · 12 min'));
});

test('le script : la photo de chaque nouvelle et le logo, en moyen et en grand ; sans eux, le widget tient quand même', async () => {
  const withPhoto = { ...FULL, headlines: [{ ...FULL.headlines[0], image: 'https://media.test/photo.jpg' }, { ...FULL.headlines[1], image: null }] };
  const medium = await draw('titres', 'medium', withPhoto);
  assert.deepEqual(medium.fetched, ['https://media.test/photo.jpg', 'https://lookout.example.com/lookout-180.png']);
  // Le logo en tête, puis la photo réduite de la première nouvelle ; la seconde n'en a pas.
  assert.deepEqual(medium.symbols.map((x) => x.from ?? x), ['https://lookout.example.com/lookout-180.png', 'photo:https://media.test/photo.jpg']);
  // Le logo est gardé : il n'est pas redemandé à chaque mise à jour.
  assert.deepEqual((await draw('titres', 'medium', withPhoto, { files: medium.files })).fetched, ['https://media.test/photo.jpg']);
  // Un petit widget et l'écran verrouillé ne vont chercher aucune photo.
  assert.deepEqual((await draw('titres', 'small', withPhoto, { files: medium.files })).fetched, []);
  assert.deepEqual((await draw('titres', 'accessoryRectangular', withPhoto)).fetched, []);
  assert.deepEqual((await draw('resume', 'large', withPhoto)).fetched, ['https://media.test/photo.jpg']);
  assert.deepEqual((await draw('meteo', 'medium', withPhoto)).fetched, []);
  // Photos et logo en panne : les titres, et le symbole du widget à la place du logo.
  const bare = await draw('titres', 'medium', withPhoto, { images: false });
  assert.deepEqual([bare.symbols, bare.texts.includes('Une nouvelle')], [['newspaper.fill'], true]);
});

test('le script : rien à montrer se dit, sans planter', async () => {
  const said = async (parameter, answer) => (await draw(parameter, 'medium', { lang: 'fr', open: 'https://lookout.test', updatedAt: now16, ...answer })).texts.join(' | ');
  assert.match(await said('titres', { news: null, headlines: [] }), /Aucun titre/);
  assert.match(await said('titres Inconnue', { news: null, headlines: [], notFound: true }), /Aucune page ni section « Inconnue »/);
  assert.match(await said('Inconnue', { news: null, headlines: [], notFound: true, weather: null, next: null }), /Aucune page ni section « Inconnue »/);
  assert.match(await said('agenda', { events: [], weather: null }), /Rien à l’agenda/);
  assert.match(await said('meteo', { weather: null }), /Aucune section Météo/);
  assert.match(await said('trajets', { commutes: null }), /Aucun trajet/);
  assert.match(await said('match', { games: null }), /Aucune section Sports/);
  assert.match(await said('match', { games: [] }), /Aucun match ces jours-ci/);
  assert.match(await said('balado', { podcast: null }), /Aucun épisode prêt/);
  assert.match(await said('annee', { moments: null }), /n’est pas activée/);
  assert.match(await said('annee', { moments: [] }), /Aucun moment noté/);
});

test('le script : l’écran verrouillé tient en une ligne, trois lignes ou un rond', async () => {
  const lock = async (parameter, family) => (await draw(parameter, family)).texts;
  assert.deepEqual(await lock('trajets', 'accessoryInline'), ['Maison vers Bureau · 19 min']);
  assert.deepEqual(await lock('trajets', 'accessoryCircular'), ['19', 'min']);
  assert.deepEqual(await lock('trajets', 'accessoryRectangular'), ['Maison vers Bureau', '19 min']);
  assert.deepEqual(await lock('match', 'accessoryInline'), ['MTL 3 – 2 MIN · 11:37 - 3e']);
  assert.deepEqual(await lock('match', 'accessoryCircular'), ['3–2', 'MTL']);
  assert.deepEqual(await lock('meteo', 'accessoryRectangular'), ['-3° Neige', '↑ -1°  ↓ -9°', 'Québec']);
  assert.deepEqual(await lock('meteo', 'accessoryCircular'), ['-3°']);
  assert.deepEqual(await lock('titres', 'accessoryInline'), ['Une nouvelle']);
  assert.deepEqual(await lock('titres', 'accessoryRectangular'), ['L’essentiel', 'Une nouvelle', 'Une autre']);
  assert.equal((await lock('agenda', 'accessoryRectangular'))[1], 'Dentiste');
  assert.match((await lock(null, 'accessoryInline'))[0], /^-3° Neige · 14\D+30 · Dentiste$/);
  assert.deepEqual(await lock('annee', 'accessoryInline'), ['Une tempête paralyse la région']);
  // Sans valeur à mettre dans le rond : le symbole du widget.
  const round = await draw('balado', 'accessoryCircular');
  assert.deepEqual([round.texts, round.symbols], [[], ['headphones']]);
  // Le rond de l'agenda n'a que l'heure : un rendez-vous d'un autre jour le dit dessous.
  assert.equal((await lock('agenda', 'accessoryCircular')).length, 1);
  const later = await draw('agenda', 'accessoryCircular', { ...FULL, events: FULL.events.slice(1) });
  assert.deepEqual(later.texts.slice(1), ['jeu']);
  // Scriptable peut ne signaler que l'écran verrouillé : le widget s'y pose quand même, sans menu d'aperçu.
  const locked = await draw('trajets', 'accessoryInline', FULL, { where: { runsInWidget: false, runsInAccessoryWidget: true } });
  assert.ok(locked.shown && locked.texts.length === 1);
});

test('le script : sans réseau, les dernières données reçues, et l’heure où elles l’ont été', async () => {
  const files = new Map();
  await draw('trajets', 'medium', FULL, { files });
  assert.deepEqual([...files.keys()], ['/cache/lookout-trajets.json']);
  const { texts } = await draw('trajets', 'medium', new Error('réseau'), { files });
  assert.ok(texts.includes('19 min') && texts.some((x) => /^Hors ligne · Aujourd’hui 0?8/.test(x)), JSON.stringify(texts));
  // Sur l'écran verrouillé aussi, la copie se dit : des minutes de trajet d'hier ne passent pas pour celles de maintenant.
  const offline = async (family) => (await draw('trajets', family, new Error('réseau'), { files })).texts;
  assert.deepEqual(await offline('accessoryInline'), ['Hors ligne · Maison vers Bureau · 19 min']);
  const lines = await offline('accessoryRectangular'), round = await offline('accessoryCircular');
  assert.deepEqual(lines.slice(0, 2), ['Maison vers Bureau', '19 min']);
  assert.match(lines[2] ?? '', /^Hors ligne · Aujourd’hui 0?8/, JSON.stringify(lines));
  assert.equal(round[0], '19');
  assert.match(round[1] ?? '', /^0?8\D/, JSON.stringify(round));
  // Chaque widget a sa copie : celle des trajets ne sert pas aux titres.
  assert.ok((await draw('titres', 'medium', new Error('réseau'), { files })).texts.some((x) => /ne répond pas/.test(x)));
  // Une copie vieillit : le lendemain, le rendez-vous fini et la journée entière passée n'y sont plus, ni la prévision de la veille.
  const day = (d, h = 0) => local(2026, 11, d, h), old = { ...FULL, events: [{ title: 'Dentiste', start: day(16, 14), end: day(16, 15), allDay: false }, { title: 'Congé', start: Date.UTC(2026, 11, 16), end: Date.UTC(2026, 11, 17), allDay: true },
    { title: 'Réunion', start: day(17, 10), end: day(17, 11), allDay: false }], weather: { ...FULL.weather, forecast: [16, 17, 18].map((d) => ({ date: day(d), high: d, low: 0, code: 3, pop: 0 })) } };
  const stale = (parameter) => runScript(new Error('réseau'), { now: day(17, 9), parameter, family: 'large', files });
  await draw('agenda', 'large', old, { files });
  const agenda = (await stale('agenda')).texts;
  assert.ok(agenda.includes('Réunion') && !agenda.includes('Dentiste') && !agenda.includes('Congé') && !agenda.includes('En cours'), JSON.stringify(agenda));
  await draw('meteo', 'large', old, { files });
  const sky = (await stale('meteo')).texts;
  assert.deepEqual(sky.filter((x) => / \/ /.test(x)), ['17° / 0°', '18° / 0°'], JSON.stringify(sky));
  // Les écarts du jour ne sont pas ceux de la veille : ceux de la prévision d'aujourd'hui, gardée dans la copie.
  assert.ok(sky.includes('↑ 17°  ↓ 0°') && !sky.includes('↑ -1°  ↓ -9°'), JSON.stringify(sky));
  // Les matchs aussi vieillissent : celui d'hier soir n'est plus « en cours », ni en direct ni à venir ; un résultat reste vrai.
  const team = (abbreviation, score = '') => ({ abbreviation, score }), game = (state, date, away, home, detail = '') => ({ league: 'LNH', state, detail, date, away, home });
  await draw('match', 'large', { ...FULL, games: [game('live', day(16, 19), team('MTL', '1'), team('BOS', '0'), '2e'), game('scheduled', day(16, 20), team('TOR'), team('OTT')),
    game('scheduled', day(17, 19), team('VAN'), team('CGY')), game('final', day(15, 19), team('NYR', '2'), team('DET', '4'), 'Final')] }, { files });
  const ice = (await stale('match')).texts.join(' | ');
  assert.ok(!/En cours|MTL|TOR/.test(ice) && /VAN/.test(ice) && /NYR/.test(ice), ice);
  // Chaque taille garde ce qu'elle a demandé : le petit agenda ne remplace pas les six rendez-vous du grand par ses trois.
  const sizes = new Map(), six = { ...FULL, events: Array.from({ length: 6 }, (_, i) => ({ title: `RV ${i + 1}`, start: local(2026, 11, 16, 10 + i), end: local(2026, 11, 16, 11 + i), allDay: false })) };
  await draw('agenda', 'large', six, { files: sizes });
  await draw('agenda', 'small', { ...six, events: six.events.slice(0, 3) }, { files: sizes });
  const kept = async (family) => (await draw('agenda', family, new Error('réseau'), { files: sizes })).texts.filter((x) => /^RV /.test(x)).length;
  assert.deepEqual([await kept('small'), await kept('large')], [3, 6]);
  // Une réponse d'erreur (clé retirée) n'écrase pas la copie.
  await draw('trajets', 'medium', { error: 'Clé inconnue / Unknown key' }, { files });
  assert.match(files.get('/cache/lookout-trajets.json'), /Maison vers Bureau/);
});

test('la route /widget : sa propre clé, qui n’ouvre rien d’autre', async (t) => {
  const rss = `<?xml version="1.0"?><rss version="2.0"><channel><title>Média</title>${[1, 2, 3].map((n) => `<item><title>Nouvelle numéro ${n}</title><link>http://127.0.0.1:1/${n}</link><pubDate>${new Date(Date.now() - n * 600e3).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;
  const { ask, post, fakePort } = await startLookout(t, { answer: (req) => (req.url === '/rss' ? { type: 'application/rss+xml', body: rss } : null) });
  const config = (await ask('/api/config')).body, page = config.pages[0].id;
  await ask('/api/config?replace=1', { method: 'PUT', body: { ...config, sections: [{ id: 'fil', kind: 'feed', title: 'Média', page, colorHex: '#336699', feed: { sources: [{ id: 's', name: 'Média', url: `http://127.0.0.1:${fakePort}/rss`, enabled: true }] } }] } });
  const widget = (headers, options = {}) => ask('/widget?n=2', { headers: { cookie: '', ...headers }, ...options });
  assert.equal((await widget({})).status, 401);
  assert.equal((await ask('/api/widget/key')).body.key, null);
  const mcp = (await post('/api/mcp/key', {})).body.made, key = (await post('/api/widget/key', {})).body.made;
  assert.match(key, /^lookout_widget_/);
  const { status, body } = await widget({ 'x-lookout-key': key });
  assert.equal(status, 200);
  assert.deepEqual(body.headlines.map((x) => x.title), ['Nouvelle numéro 1', 'Nouvelle numéro 2']);
  assert.deepEqual([body.weather, body.next], [null, null]);
  // Chaque titre dit son média, son heure, son adresse et sa photo (ici, le fil n'en donne pas) ; le logo se lit sans session.
  assert.deepEqual(Object.keys(body.headlines[0]).sort(), ['date', 'image', 'link', 'source', 'title']);
  assert.equal(body.headlines[0].image, null);
  assert.equal((await ask('/lookout-180.png', { headers: { cookie: '' } })).status, 200);
  // Chaque widget ne reçoit que ce qu'il demande ; sans rien demander, la réponse d'avant.
  assert.deepEqual(Object.keys(body).sort(), ['headlines', 'lang', 'news', 'next', 'open', 'updatedAt', 'weather']);
  const parts = async (show) => (await ask(`/widget?show=${show}`, { headers: { cookie: '', 'x-lookout-key': key } })).body;
  assert.deepEqual(Object.keys(await parts('commutes,games')).sort(), ['commutes', 'games', 'lang', 'open', 'updatedAt']);
  assert.deepEqual(await parts('commutes,games,podcast,moments,events').then(({ commutes, games, podcast, moments, events }) => ({ commutes, games, podcast, moments, events })),
    { commutes: null, games: null, podcast: null, moments: null, events: [] });
  assert.deepEqual(Object.keys(await parts('nimporte,quoi')).sort(), ['headlines', 'lang', 'news', 'next', 'open', 'updatedAt', 'weather']);
  // Les titres d'une page ou d'une section nommée, sans égard aux accents ni à la casse ; un nom inconnu se dit.
  const pageName = config.pages[0].name, from = async (name) => parts(`news&from=${encodeURIComponent(name)}`);
  assert.deepEqual((await from('média')).headlines.map((x) => x.title), ['Nouvelle numéro 1', 'Nouvelle numéro 2', 'Nouvelle numéro 3']);
  const ofPage = await from(pageName.toUpperCase());
  assert.deepEqual([ofPage.headlines.map((x) => x.title), ofPage.headlines[0].source, 'notFound' in ofPage], [['Nouvelle numéro 1', 'Nouvelle numéro 2', 'Nouvelle numéro 3'], 'Média', false]);
  assert.ok(ofPage.news);
  assert.deepEqual(await from('Page qui n’existe pas').then(({ news, headlines, notFound }) => ({ news, headlines, notFound })), { news: null, headlines: [], notFound: true });
  assert.equal((await widget({ authorization: `Bearer ${key}` })).status, 200);
  assert.equal((await widget({ 'x-lookout-key': key }, { method: 'POST' })).status, 405);
  // Chaque clé a son usage, et créer celle du widget n'a pas retiré celle de l'assistant.
  const rpc = (secret) => ask('/mcp', { method: 'POST', headers: { cookie: '', accept: 'application/json, text/event-stream', authorization: `Bearer ${secret}` }, body: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} } });
  assert.equal((await rpc(mcp)).status, 200);
  assert.equal((await rpc(key)).status, 401);
  assert.equal((await widget({ 'x-lookout-key': mcp })).status, 401);
  assert.equal((await ask('/api/config', { headers: { cookie: '', authorization: `Bearer ${key}` } })).status, 401);
  await post('/api/widget/key', { remove: true });
  assert.equal((await widget({ 'x-lookout-key': key })).status, 401);
  assert.equal((await rpc(mcp)).status, 200);
});

test('la route /widget : les titres d’une page ne viennent que de ses fils, les plus couverts d’abord', async (t) => {
  const item = (title, link, minutes) => `<item><title>${title}</title><link>http://${link}</link><enclosure url="http://${link}.jpg" type="image/jpeg"/><pubDate>${new Date(Date.now() - minutes * 60e3).toUTCString()}</pubDate></item>`;
  const rss = (name, ...items) => ({ type: 'application/rss+xml', body: `<?xml version="1.0"?><rss version="2.0"><channel><title>${name}</title>${items.join('')}</channel></rss>` });
  const feeds = { '/journal': rss('Journal', item('Le budget du Québec est déposé à l’Assemblée nationale', 'journal.test/1', 120), item('Une nouvelle locale sans écho', 'journal.test/2', 10)),
    '/gazette': rss('Gazette', item('Budget du Québec déposé à l’Assemblée nationale : ce qu’il faut savoir', 'gazette.test/1', 90)), '/sport': rss('Sport', item('Victoire du Canadien 3 à 2 en prolongation', 'sport.test/1', 1)) };
  const { ask, post, fakePort } = await startLookout(t, { answer: (req) => feeds[req.url] ?? null });
  const config = (await ask('/api/config')).body, home = config.pages[0], source = (name) => ({ id: name, name, url: `http://127.0.0.1:${fakePort}/${name.toLowerCase()}`, enabled: true });
  // La section des sports est la première de la liste, mais sur la seconde page.
  const saved = await ask('/api/config?replace=1', { method: 'PUT', body: { ...config, pages: [home, { id: 'sports', name: 'Sports' }], sections: [
    { id: 'fil-sport', kind: 'feed', title: 'Hockey', page: 'sports', colorHex: '#336699', feed: { sources: [source('Sport')] } },
    { id: 'fil-nouvelles', kind: 'feed', title: 'Nouvelles', page: home.id, colorHex: '#336699', feed: { sources: [source('Journal'), source('Gazette')] } }] } });
  assert.equal(saved.status, 200);
  const key = (await post('/api/widget/key', {})).body.made;
  const titles = async (query) => { const { body } = await ask(`/widget?show=news${query}`, { headers: { cookie: '', 'x-lookout-key': key } }); return [body.news, ...body.headlines.map((x) => (/budget/i.test(x.title) ? 'budget' : x.title.split(' ').slice(0, 3).join(' ')))]; };
  // Sans nom : la première section de titres dans l'ordre des pages, pas dans celui de la liste.
  assert.equal((await titles(''))[0], 'Nouvelles');
  assert.ok(!(await titles('')).includes('Victoire du Canadien'));
  // Une page : la nouvelle que deux médias couvrent passe avant la plus récente, une seule fois ; rien des autres pages.
  assert.deepEqual(await titles(`&from=${encodeURIComponent(home.name)}`), [home.name, 'budget', 'Une nouvelle locale']);
  assert.deepEqual(await titles('&from=sports'), ['Sports', 'Victoire du Canadien']);
  assert.deepEqual(await titles('&from=hockey'), ['Hockey', 'Victoire du Canadien']);
  // Une section : ses articles les plus récents d'abord, toutes sources confondues, comme la page les montre.
  assert.deepEqual(await titles('&from=nouvelles&n=2'), ['Nouvelles', 'Une nouvelle locale', 'budget']);
  // … et sans ceux que ses filtres écartent ; une page qui n'a que L'essentiel montre L'essentiel.
  const again = (await ask('/api/config')).body;
  assert.equal((await ask('/api/config?replace=1', { method: 'PUT', body: { ...again, pages: [...again.pages, { id: 'une', name: 'À la une' }], sections: [...again.sections.map((s) => (s.id === 'fil-nouvelles' ? { ...s, feed: { ...s.feed, excludeKeywords: 'locale' } } : s)),
    { id: 'essentiel', kind: 'top', title: 'L’essentiel', page: 'une', colorHex: '#336699' }] } })).status, 200);
  assert.deepEqual(await titles('&from=nouvelles'), ['Nouvelles', 'budget', 'budget']);
  assert.deepEqual(await titles(`&from=${encodeURIComponent(home.name)}`), [home.name, 'budget']);
  assert.deepEqual(await titles(`&from=${encodeURIComponent('à la une')}`), ['À la une', 'budget']);
  // La photo de la nouvelle accompagne son titre.
  assert.equal((await ask('/widget?show=news&from=hockey', { headers: { cookie: '', 'x-lookout-key': key } })).body.headlines[0].image, 'http://sport.test/1.jpg');
});

test('météo : les jours de prévision se nomment au fuseau de l’endroit, pas à celui du téléphone', async () => {
  // Minuit à Tokyo (UTC+9) : la veille en matinée pour un téléphone à Toronto, qui nommerait chaque jour un jour trop tôt.
  const tokyo = (d) => Date.UTC(2026, 11, d - 1, 15);
  const answer = { ...FULL, weather: { ...FULL.weather, timeZone: 'Asia/Tokyo', forecast: [16, 17, 18, 19, 20].map((d) => ({ date: tokyo(d), high: 1, low: 0, code: 3, condition: 'Couvert', pop: 0 })) } };
  const { texts } = await runScript(answer, { now: tokyo(16) + 3600e3, family: 'medium', parameter: 'meteo' });
  assert.deepEqual(texts.filter((x) => /^(Auj\.|lun|mar|mer|jeu|ven|sam|dim)$/.test(x)), ['Auj.', 'jeu', 'ven', 'sam', 'dim']);
});
