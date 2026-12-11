// Configuration : valeurs par défaut, et secrets jamais renvoyés au navigateur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, defaultConfig, newSection, newPage, movePageIn, removePageFrom, calendarSource, noteItem, trimNotes, LIMITS, SECRET_MASK, KINDS, KIND_REFRESH, REFRESH_CHOICES } from '../public/shared.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { redact, restoreSecrets, addressedSecrets } from '../lib/secrets.js';
import { Bindings } from '../lib/bindings.js';
import { EN } from '../public/i18n.js';

test('chaque type de section a un intervalle valide et un libellé traduit', () => {
  for (const [kind, k] of Object.entries(KINDS)) {
    assert.ok(kind in KIND_REFRESH, kind);
    assert.ok(KIND_REFRESH[kind] === 0 || REFRESH_CHOICES.includes(KIND_REFRESH[kind]), kind);
    assert.ok(k.label in EN, `traduction manquante : ${k.label}`);
    assert.ok(k.detail in EN, `traduction manquante : ${k.detail}`);
  }
});

test('une configuration ancienne ou incomplète est complétée', () => {
  const config = normalize({ sections: [{ kind: 'feed', title: 'Vieux fil' }, { kind: 'inconnu' }, { kind: 'calendar', calendar: { calendars: [{ url: 'https://exemple.test/a.ics' }] } }] });
  assert.equal(config.sections.length, 2);
  assert.equal(config.pages.length, 1);
  assert.ok(config.sections.every((s) => s.page === config.pages[0].id && s.id));
  assert.ok(config.sections[1].calendar.calendars[0].id, 'chaque calendrier reçoit un identifiant');
  assert.equal(normalize(defaultConfig()).sections.length, defaultConfig().sections.length);
});

test("clés et adresses de calendrier : masquées à l'aller, conservées au retour", () => {
  const section = newSection('calendar', { id: 's1' });
  section.calendar.calendars = [{ ...calendarSource('Perso', 'https://exemple.test/secret.ics'), id: 'c1' }];
  section.releases.tmdbKey = 'cle-tmdb';
  section.api.headers = 'Authorization: Bearer abc\nAccept: application/json';
  const stored = { sections: [section] };
  const sent = redact(stored);
  assert.ok(!JSON.stringify(sent).includes('secret.ics') && !JSON.stringify(sent).includes('cle-tmdb') && !JSON.stringify(sent).includes('abc'));
  assert.equal(sent.sections[0].calendar.calendars[0].url, SECRET_MASK);
  assert.equal(stored.sections[0].calendar.calendars[0].url, 'https://exemple.test/secret.ics', "l'original n'est pas modifié");
  const back = restoreSecrets(structuredClone(sent), stored);
  assert.equal(back.sections[0].calendar.calendars[0].url, 'https://exemple.test/secret.ics');
  assert.equal(back.sections[0].releases.tmdbKey, 'cle-tmdb');
  assert.match(back.sections[0].api.headers, /Bearer abc/);
  // Un masque sans valeur d'origine (section copiée ailleurs) est vidé, jamais enregistré tel quel.
  const orphan = structuredClone(sent);
  orphan.sections[0].id = 'autre';
  assert.equal(restoreSecrets(orphan, stored).sections[0].calendar.calendars[0].url, '');
});

test('le jeton Home Assistant est masqué, puis conservé quand le masque revient', () => {
  const section = newSection('hass');
  Object.assign(section.hass, { url: 'http://ha.test:8123', token: 'jeton-secret' });
  const stored = normalize({ sections: [section] });
  const sent = redact(stored);
  assert.equal(sent.sections[0].hass.token, SECRET_MASK);
  assert.ok(!JSON.stringify(sent).includes('jeton-secret'));
  assert.equal(restoreSecrets(normalize(sent), stored).sections[0].hass.token, 'jeton-secret');
});

test('les heures invalides reviennent à leur valeur par défaut', () => {
  const g = normalize({ general: { quietStart: '25:00', quietEnd: '06:30', morningTime: 'matin' }, sections: [] }).general;
  assert.deepEqual([g.quietStart, g.quietEnd, g.morningTime], ['22:00', '06:30', '07:00']);
});

test('une ancienne carte « Résumé du jour » devient les réglages du résumé par courriel, clé comprise', () => {
  const news = newSection('feed', { title: 'À la une' }), tech = newSection('feed', { title: 'Techno' }), weather = newSection('weather'), hidden = newSection('feed', { title: 'Masquée', enabled: false });
  const old = { kind: 'summary', id: 'ANCIENNE', title: 'Résumé du jour', enabled: true, maxItems: 7,
    summary: { anthropicKey: 'cle-secrete', model: 'claude-sonnet-5-5', sections: [tech.id], focus: 'le Québec', time: '06:15', email: true, emailTo: 'moi@exemple.test' } };
  const config = normalize({ sections: [weather, news, tech, hidden, old] });
  assert.ok(!config.sections.some((s) => s.kind === 'summary'));   // la carte a disparu
  assert.deepEqual(config.digest, { enabled: true, time: '06:15', days: [0, 1, 2, 3, 4, 5, 6], emailTo: 'moi@exemple.test', sections: [weather.id, tech.id], model: 'claude-sonnet-5-5', anthropicKey: 'cle-secrete', focus: 'le Québec', points: 7, weekly: 'off', weekDay: 0 });
  // « Toutes mes sections » : les sections affichées, pas les masquées. Sans courriel réglé, le résumé reste coupé.
  const all = normalize({ sections: [weather, news, tech, hidden, { ...old, summary: { ...old.summary, sections: [], email: false } }] });
  assert.deepEqual(all.digest.sections, [weather.id, news.id, tech.id]);
  assert.equal(all.digest.enabled, false);
  // La clé ne revient jamais au navigateur, et elle est conservée quand le masque revient.
  const sent = redact(config);
  assert.equal(sent.digest.anthropicKey, SECRET_MASK);
  assert.ok(!JSON.stringify(sent).includes('cle-secrete'));
  assert.equal(restoreSecrets(normalize(sent), config).digest.anthropicKey, 'cle-secrete');
});

test('les réglages du résumé par courriel sont bornés et ignorent les sections inconnues', () => {
  const news = newSection('feed'), stocks = newSection('stocks');
  const d = normalize({ sections: [news, stocks], digest: { enabled: 1, time: '99:00', sections: [news.id, stocks.id, 'inconnue', news.id], points: 40, model: 'autre' } }).digest;
  assert.deepEqual([d.enabled, d.time, d.sections, d.points, d.model], [true, '05:30', [news.id], 10, 'claude-opus-5-5']);
  assert.equal(normalize({ sections: [] }).digest.enabled, false);
});

test('une section dupliquée garde ses clés', () => {
  const section = newSection('hass', { id: 'h1' });
  Object.assign(section.hass, { url: 'http://ha.test:8123', token: 'jeton' });
  section.calendar.calendars = [{ ...calendarSource('Perso', 'https://exemple.test/secret.ics'), id: 'c1' }];
  section.api.headers = 'Authorization: Bearer abc';
  const stored = normalize({ sections: [section] }), copy = { ...structuredClone(redact(stored).sections[0]), id: 'h2', copyOf: 'h1' };
  copy.calendar.calendars = copy.calendar.calendars.map((c) => ({ ...c, id: 'c2', copyOf: 'c1' }));
  const out = restoreSecrets(normalize({ sections: [redact(stored).sections[0], copy] }), stored).sections[1];
  assert.equal(out.hass.token, 'jeton');
  assert.equal(out.calendar.calendars[0].url, 'https://exemple.test/secret.ics');
  assert.match(out.api.headers, /Bearer abc/);
  assert.ok(!('copyOf' in out) && !('copyOf' in out.calendar.calendars[0]));
});

test('un jeton déjà accepté par un serveur ne part pas vers un autre, à moins d’être ressaisi', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-jetons-')), file = path.join(dir, 'bindings.json');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let bindings = new Bindings(file);
  bindings.check('jeton', 'http://ha.test:8123');           // jamais servi : libre
  bindings.confirm('jeton', 'http://ha.test:8123');
  bindings = new Bindings(file);                            // gardé d'un démarrage à l'autre
  bindings.check('jeton', 'http://HA.test:8123/');
  assert.throws(() => bindings.check('jeton', 'http://pirate.test/'), /ressaisissez/);
  assert.throws(() => bindings.check('jeton', 'http://ha.test:9999/'), /ressaisissez/);
  bindings.check('autre jeton', 'http://pirate.test/');
  bindings.typed('jeton');
  bindings.check('jeton', 'http://nouveau.test/');
  bindings.confirm('jeton', 'http://nouveau.test/');
  bindings.check('jeton', 'http://ha.test:8123');           // l'ancienne adresse reste bonne
  assert.throws(() => bindings.check('jeton', 'http://pirate.test/'), /ressaisissez/);
  assert.ok(!fs.readFileSync(file, 'utf8').includes('"jeton"'), 'le jeton lui-même n’est pas écrit');
});

test('seuls les secrets reçus en toutes lettres, dans une section envoyée, comptent comme ressaisis', () => {
  const section = newSection('hass', { id: 'h1' }), typed = [];
  Object.assign(section.hass, { url: 'http://ha.test', token: 'jeton' });
  const stored = normalize({ sections: [section] });
  restoreSecrets(normalize(redact(stored)), stored, { typed: (x) => typed.push(x) });
  restoreSecrets(normalize(stored), stored, { typed: (x) => typed.push(x), received: new Set(['autre']) });
  assert.deepEqual(typed, []);
  restoreSecrets(normalize(stored), stored, { typed: (x) => typed.push(x), received: new Set(['h1']) });
  assert.deepEqual(typed, ['jeton']);
  assert.deepEqual(addressedSecrets(stored.sections[0]), [['jeton', 'http://ha.test']]);
  const api = newSection('api');
  Object.assign(api.api, { url: 'https://api.test/x', headers: 'Authorization: Bearer abc\nAccept: application/json' });
  assert.deepEqual(addressedSecrets(api), [['Bearer abc', 'https://api.test/x'], ['application/json', 'https://api.test/x']]);
});

test('mise à jour : les jetons déjà en place restent valables à toutes leurs adresses', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-jetons-')), file = path.join(dir, 'bindings.json');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let bindings = new Bindings(file);
  assert.equal(bindings.fresh, true);
  // Le même jeton à deux adresses (réseau local et domaine), le même en-tête dans deux sections.
  bindings.trust([['jeton', 'http://10.0.0.5:8123'], ['jeton', 'https://maison.test'], ['application/json', 'https://a.test/x'], ['application/json', 'https://b.test/y'], ['', 'http://x.test'], ['sans adresse', '']]);
  bindings.confirm('jeton', 'http://10.0.0.5:8123');
  bindings = new Bindings(file);
  assert.equal(bindings.fresh, false);
  for (const [secret, url] of [['jeton', 'http://10.0.0.5:8123'], ['jeton', 'https://maison.test/'], ['application/json', 'https://a.test/z'], ['application/json', 'https://b.test/z']]) bindings.check(secret, url);
  assert.throws(() => bindings.check('jeton', 'http://pirate.test'), /ressaisissez/);
});

test('restaurer une version ou envoyer une section n’ouvre pas un jeton connu à une nouvelle adresse', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-jetons-')), file = path.join(dir, 'bindings.json');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bindings = new Bindings(file);
  bindings.trust([['jeton', 'http://ha.local:8123']]);
  // Adresse changée à côté du jeton masqué, version enregistrée puis restaurée : le jeton ne part pas chez le pirate.
  bindings.trust([['jeton', 'https://pirate.test']]);
  assert.throws(() => bindings.check('jeton', 'https://pirate.test'), /ressaisissez/);
  bindings.check('jeton', 'http://ha.local:8123');
  // Ressaisi en toutes lettres, il peut servir ailleurs.
  bindings.typed('jeton');
  bindings.check('jeton', 'https://ailleurs.test');
});

test('pages : déplacées ou retirées par leur identifiant ; une page déjà partie n’en emporte pas une autre', () => {
  const pages = ['Un', 'Deux', 'Trois'].map(newPage), names = (list) => list.map((p) => p.name).join();
  movePageIn(pages, pages[0].id, 1);
  assert.equal(names(pages), 'Deux,Un,Trois');
  movePageIn(pages, pages[0].id, -1);
  movePageIn(pages, pages[2].id, 1);
  for (const offset of [1, -1]) movePageIn(pages, 'partie', offset);
  assert.equal(names(pages), 'Deux,Un,Trois');
  const config = { pages, sections: pages.map((p, i) => ({ id: `s${i}`, page: p.id, column: 2 })) };
  removePageFrom(config, 'partie');
  assert.equal(names(config.pages), 'Deux,Un,Trois');
  const gone = pages[1].id;
  removePageFrom(config, gone);
  removePageFrom(config, gone);
  assert.deepEqual([names(config.pages), config.sections.map((s) => [s.page, s.column])], ['Deux,Trois', [[pages[0].id, 2], [pages[0].id, -1], [pages[1].id, 2]]]);
  for (const p of [...config.pages]) removePageFrom(config, p.id);
  assert.equal(config.pages.length, 1, 'la dernière reste');
});

test('limites : une liste pleine garde ce qui reste à faire ; une longue adresse n’est pas coupée', () => {
  const list = Array.from({ length: LIMITS.notes + 2 }, (_, i) => ({ ...noteItem(`n${i}`), done: i === 3 || i === 7 }));
  const kept = trimNotes(list);
  assert.deepEqual([kept.length, kept.some((x) => x.text === 'n3' || x.text === 'n7'), kept.at(-1).text], [LIMITS.notes, false, `n${LIMITS.notes + 1}`], 'les éléments cochés cèdent la place');
  assert.equal(trimNotes(list.map((x) => ({ ...x, done: false }))).at(-1).text, `n${LIMITS.notes - 1}`);
  const url = `https://exemple.test/?${'x'.repeat(1500)}`;
  const [links, image, notes] = normalize({ sections: [{ kind: 'links', links: { items: [{ url, checkURL: url }] } }, { kind: 'image', image: { items: [{ url, link: url }] } }, { kind: 'notes', notes: { items: list, text: 'y'.repeat(30000) } }] }).sections;
  assert.deepEqual([links.links.items[0].url, links.links.items[0].checkURL, image.image.items[0].link, notes.notes.items.length, notes.notes.text.length], [url, url, url, LIMITS.notes, LIMITS.note]);
});

test('limites : une section répétée ne compte qu’une fois ; sections, pages et listes sont bornées', () => {
  const notes = newSection('notes', { id: 'n1' });
  assert.deepEqual(normalize({ sections: Array.from({ length: 1000 }, () => notes) }).sections.map((s) => s.id), ['n1']);
  assert.equal(normalize({ sections: Array.from({ length: LIMITS.sections + 50 }, () => ({ kind: 'notes' })) }).sections.length, LIMITS.sections);
  const pages = Array.from({ length: LIMITS.tabs + 50 }, (_, i) => ({ id: `p${i % (LIMITS.tabs + 10)}`, name: `Page ${i}` }));
  const config = normalize({ pages, sections: [{ kind: 'notes', page: `p${LIMITS.tabs + 5}` }, { kind: 'notes', page: 'p3' }] });
  assert.equal(config.pages.length, LIMITS.tabs);
  assert.deepEqual(config.sections.map((s) => s.page), ['p0', 'p3'], 'une page retirée renvoie à la première');
  const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));
  const [feed, commute, sports, standings] = normalize({ sections: [
    { kind: 'feed', feed: { sources: [null, ...many(LIMITS.feeds + 5, (i) => ({ url: `https://f${i}.test/` }))] } },
    { kind: 'commute', commute: { routes: many(LIMITS.routes + 5, (i) => ({ name: `r${i}` })) } },
    { kind: 'sports', sports: { leagues: many(LIMITS.leagues + 5, (i) => ({ name: `l${i}`, path: 'hockey/nhl' })) } },
    { kind: 'standings', standings: { leagues: [null, { name: 'LCF', path: 'football/cfl' }] } }] }).sections;
  assert.deepEqual([feed.feed.sources.length, commute.commute.routes.length, sports.sports.leagues.length], [LIMITS.feeds, LIMITS.routes, LIMITS.leagues]);
  assert.ok(feed.feed.sources.every((x) => typeof x.id === 'string' && x.enabled === true) && commute.commute.routes[0].mode === 'driving');
  assert.deepEqual(standings.standings.leagues.map((x) => [x.provider, x.path, x.teams]), [['cfl', 'cfl', []]]);
});
