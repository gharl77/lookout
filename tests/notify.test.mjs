// Notifications : heures calmes, mots-clés suivis et résumé du matin.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isQuiet, diffEvents, morningBrief, commuteOpen, commuteEvents, reminders, rainEvents } from '../lib/notify.js';
import { Usual } from '../lib/usual.js';
import { newSection, normalize } from '../public/shared.js';

const at = (h, m = 0) => new Date(2026, 10, 23, h, m);

test('les heures calmes peuvent enjamber minuit', () => {
  const g = { quietHours: true, quietStart: '22:00', quietEnd: '07:00' };
  assert.equal(isQuiet(g, at(23)), true);
  assert.equal(isQuiet(g, at(3)), true);
  assert.equal(isQuiet(g, at(6, 59)), true);
  assert.equal(isQuiet(g, at(7)), false);
  assert.equal(isQuiet(g, at(12)), false);
  assert.equal(isQuiet({ ...g, quietHours: false }, at(23)), false);
  assert.equal(isQuiet({ quietHours: true, quietStart: '13:00', quietEnd: '14:00' }, at(13, 30)), true);
  assert.equal(isQuiet({ quietHours: true, quietStart: '13:00', quietEnd: '14:00' }, at(14)), false);
});

const article = (id, title) => ({ id, title, summary: '', link: `https://exemple.test/${id}`, date: Date.now(), source: 'Fil' });

test('un mot-clé suivi déclenche une notification, sans annoncer les autres articles', () => {
  const section = newSection('feed'), memory = {}, prefs = { general: {}, keywords: ['tempête'] };
  assert.deepEqual(diffEvents(section, { articles: [article('a', 'Rien de spécial')] }, memory, prefs), []);   // première observation
  const events = diffEvents(section, { articles: [article('a', 'Rien de spécial'), article('b', 'Tempête sur Montréal'), article('c', 'Budget déposé')] }, memory, prefs);
  assert.equal(events.length, 1);
  assert.equal(events[0].body, 'Tempête sur Montréal');
  assert.match(events[0].title, /tempête/);
  // Déjà vu : rien de plus au tour suivant.
  assert.deepEqual(diffEvents(section, { articles: [article('b', 'Tempête sur Montréal')] }, memory, prefs), []);
});

test('sans mot-clé ni option de section, rien n’est surveillé', () => {
  const section = newSection('feed'), memory = {};
  diffEvents(section, { articles: [article('a', 'Un')] }, memory, { general: {}, keywords: [] });
  assert.deepEqual(diffEvents(section, { articles: [article('a', 'Un'), article('b', 'Deux')] }, memory, { general: {}, keywords: [] }), []);
});

test('le résumé du matin réunit météo, rendez-vous et grands titres', async () => {
  const now = at(7), weather = newSection('weather'), calendar = newSection('calendar'), feed = newSection('feed');
  const config = normalize({ general: { displayName: 'Alex' }, sections: [weather, calendar, feed] });
  const payloads = {
    weather: { weather: { temperature: 2.6, code: 71, days: [{ high: 4.4, low: -2 }], alerts: [] } },
    calendar: { events: [{ title: 'Dentiste', start: at(9, 30).getTime(), end: at(10).getTime(), allDay: false },
      { title: 'Demain seulement', start: at(33).getTime(), end: at(34).getTime(), allDay: false },
      { title: 'Congé', start: Date.UTC(2026, 10, 23), end: Date.UTC(2026, 10, 24), allDay: true }] },
    feed: { articles: [{ id: '1', title: 'Grand titre du jour', summary: '', date: now.getTime() - 3600e3 }, { id: '2', title: 'Plus ancien', summary: '', date: now.getTime() - 7200e3 }] },
  };
  const brief = await morningBrief(config, async (section) => payloads[section.kind], now);
  assert.equal(brief.title, 'Bonjour, Alex');
  assert.match(brief.body, /Montréal : 3°, neige faible, max\. 4°/);
  assert.match(brief.body, /2 rendez-vous : Congé · .*Dentiste/);
  assert.doesNotMatch(brief.body, /Demain seulement/);
  assert.match(brief.body, /• Grand titre du jour/);
  assert.equal(await morningBrief(normalize({ sections: [] }), async () => null, now), null);
});

test('une section de plusieurs milliers d’articles n’est pas annoncée en boucle', () => {
  const section = newSection('feed'), memory = {}, prefs = { general: {}, keywords: [] };
  Object.assign(section.feed, { notify: true, maxAgeHours: 0 });
  const many = Array.from({ length: 3270 }, (_, i) => article(`v${i}`, `Vidéo ${i}`));
  for (let i = 0; i < 4; i++) assert.deepEqual(diffEvents(section, { articles: many }, memory, prefs), [], `passage ${i + 1}`);
  const events = diffEvents(section, { articles: [article('neuf', 'Vidéo neuve'), ...many] }, memory, prefs);
  assert.deepEqual(events.map((e) => e.body), ['Vidéo neuve']);
});

test('alerte météo : annoncée avec sa couleur, et de nouveau si elle s’aggrave', () => {
  const section = newSection('weather'), memory = {}, prefs = { alerts: true, general: {} };
  const see = (...alerts) => diffEvents(section, { weather: { alerts: alerts.map(([name, color]) => ({ type: 'warning', name, color, summary: 'Neige.' })) } }, memory, prefs);
  assert.deepEqual(see(), [], 'première observation');
  assert.deepEqual(see(['Avertissement de neige', 'yellow']).map((e) => [e.title, e.body]), [['Avertissement de neige (jaune) — Montréal, Québec', 'Neige.']]);
  assert.deepEqual(see(['Avertissement de neige', 'yellow']), []);
  assert.deepEqual(see(['Avertissement de neige', 'orange']).map((e) => e.body), ['L’alerte passe au niveau orange. Neige.']);
  assert.deepEqual(see(['Avertissement de neige', 'yellow']), [], 'un retour au calme ne s’annonce pas');
  assert.equal(see(['Avertissement de neige', 'yellow'], ['Bulletin', 'grey'])[0].title, 'Bulletin — Montréal, Québec');
});

test('pointages : une ligue muette un instant ne fait pas manquer le début de ses matchs', () => {
  const section = newSection('sports'), memory = {}, prefs = { gameStart: true, gameEnd: true, general: {} };
  section.sports.leagues = [{ id: 'L', enabled: true, teams: [{ id: 'MTL' }] }];
  const see = (state, sourceErrors = {}) => diffEvents(section, { games: state ? [{ id: 'Lg1', leagueID: 'L', league: 'LNH', state, home: { id: 'MTL', name: 'Canadiens' }, away: { id: 'TOR', name: 'Leafs' } }] : [], sourceErrors }, memory, prefs).map((e) => e.title);
  assert.deepEqual(see('scheduled'), []);
  assert.deepEqual(see(null, { L: 'Délai dépassé' }), []);
  assert.deepEqual(see('live'), ['Début du match']);
  assert.deepEqual(see('final'), ['Résultat final']);
});

test('le résumé du matin s’arrête à minuit, même un jour de changement d’heure', async () => {
  const calendar = newSection('calendar'), config = normalize({ sections: [calendar] }), zone = process.env.TZ;
  process.env.TZ = 'America/Toronto';
  try {
    const event = (title, ...when) => ({ title, start: new Date(...when).getTime(), end: new Date(...when).getTime() + 3600e3, allDay: false });
    const said = async (now, ...events) => (await morningBrief(config, async () => ({ events }), now))?.body ?? '';
    assert.match(await said(new Date(2026, 10, 1, 7), event('Tard le soir', 2026, 10, 1, 23, 30)), /Tard le soir/, '25 heures');
    assert.equal(await said(new Date(2027, 2, 14, 7), event('Le lendemain', 2027, 2, 15, 0, 30)), '', '23 heures');
  } finally { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone; }
});

test('trajet : annoncé une fois par jour s’il dépasse sa durée habituelle, aux jours et heures choisis', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-usual-')), file = path.join(dir, 'usual.json'), usual = new Usual(file), memory = {};
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const section = normalize({ sections: [{ kind: 'commute', commute: { provider: 'tomtom', alertOn: true, alertDays: [1, '2', 9, 'x'], alertExtra: 10, alertStart: 'zz' } }] }).sections[0];
  assert.deepEqual([section.commute.alertDays, section.commute.alertStart], [[1, 2], '06:30']);
  assert.equal(commuteOpen(section.commute, at(7)), true, 'lundi 7 h');
  for (const [o, now] of [[section.commute, at(9)], [section.commute, at(31)], [{ ...section.commute, alertOn: false }, at(7)], [{ ...section.commute, provider: 'osrm' }, at(7)], [section.commute, at(7 + 5 * 24)]]) assert.equal(commuteOpen(o, now) && now.getDay() > 2, false);
  const see = (duration, now, extra = {}) => commuteEvents(section, { routes: [{ id: 'r', name: 'Bureau', duration, notices: ['Circulation : +15 min'], error: null, ...extra }] }, memory, usual, now);
  assert.deepEqual(see(2400, at(7), { usual: 2100 }), [], 'cinq minutes de plus : rien');
  assert.deepEqual(see(3000, at(7, 5), { usual: 2100 }).map((e) => [e.title, e.body]), [['Bureau : 50 min (+15 min)', 'D’habitude, à cette heure : 35 min. Circulation : +15 min']]);
  assert.deepEqual(see(3600, at(7, 10), { usual: 2100 }), [], 'une seule fois par jour');
  assert.equal(see(3600, at(7 + 24), { usual: 2100 }).length, 1);
  // Sans durée habituelle fournie : apprise des jours précédents, à la même heure.
  const learned = new Usual(path.join(dir, 'b.json')), mind = {};
  for (let day = 1; day <= 5; day++) commuteEvents(section, { routes: [{ id: 'r', name: 'Bureau', duration: 1800 + day, error: null }] }, mind, learned, at(7 + day * 24));
  assert.equal(learned.of(`${section.id}|r`, at(7 + 6 * 24).getTime()), 1803);
  assert.equal(learned.of(`${section.id}|r`, at(17 + 6 * 24).getTime()), null, 'une autre heure');
  assert.equal(commuteEvents(section, { routes: [{ id: 'r', name: 'Bureau', duration: 2700, error: null }, { id: 'x', error: 'Panne' }] }, mind, learned, at(7 + 6 * 24)).length, 1);
  learned.flush();
  assert.equal(new Usual(path.join(dir, 'b.json')).of(`${section.id}|r`, at(7 + 6 * 24).getTime()), 1803);
  // Comme le fait la surveillance : un tour par minute pendant une plage de six heures, des données qui changent aux quinze minutes.
  const real = new Usual(path.join(dir, 'c.json')), kept = {}, told = [];
  for (let day = 1; day <= 12; day++) for (let minute = 0; minute < 6 * 60; minute++) {
    const now = at(7 + day * 24, minute), updatedAt = now.getTime() - (minute % 15) * 60e3;
    told.push(...commuteEvents(section, { updatedAt, routes: [{ id: 'r', name: 'Bureau', duration: day === 12 ? 3000 : 1200 + (minute % 7), error: null }] }, kept, real, now).map(() => day));
  }
  assert.deepEqual(told, [12], 'au treizième jour, trente minutes de plus : annoncé, une fois');
  real.flush();
  assert.ok(fs.statSync(path.join(dir, 'c.json')).size < 12e3, 'une mesure par lecture');
  // Les trajets qu'on n'observe plus sont oubliés.
  real.note('ancien|x', 900, at(0).getTime());
  real.note('autre|y', 900, at(50 * 24).getTime());
  real.flush();
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(dir, 'c.json'), 'utf8'))).filter((k) => !k.startsWith(section.id)), ['autre|y']);
});

// --- Version 2026.12.2 ---
test('rappels : une fois chacun, à l’avance choisie, jamais pour une journée entière', () => {
  const now = Date.UTC(2026, 11, 1, 15), section = newSection('calendar'), told = new Map([['vieux', now - 2 * 3600e3]]);
  section.calendar.remind = 10;
  const payload = { events: [{ id: 'a', title: 'Dentiste', start: now + 9 * 60e3, end: now + 3600e3, location: 'Rue des Érables' }, { id: 'b', title: 'Plus tard', start: now + 3600e3, end: now + 2 * 3600e3 }, { id: 'c', title: 'Congé', start: now + 60e3, end: now + 864e5, allDay: true }, { id: 'd', title: 'Commencé', start: now - 60e3, end: now + 3600e3 }, { id: 'e', title: '', start: now + 5 * 60e3, end: now + 3600e3, join: 'https://meet.google.com/abc-defg-hij' }] };
  const events = reminders(section, payload, told, now);
  assert.deepEqual(events.map((e) => [e.title, e.url]), [['Dentiste', undefined], ['(sans titre)', 'https://meet.google.com/abc-defg-hij']]);
  assert.match(events[0].body, /^Dans 9 min · .+ · Rue des Érables$/);
  assert.deepEqual(reminders(section, payload, told, now + 60e3), []);
  assert.deepEqual([...told.keys()].sort(), ['a', 'e'], 'les rendez-vous passés sont oubliés');
  section.calendar.remind = 0;
  assert.deepEqual(reminders(section, payload, new Map(), now), []);
});

test('pluie qui approche : annoncée une fois, si le temps est sec', () => {
  const now = Date.UTC(2026, 11, 1, 15), section = newSection('weather'), steps = (...water) => water.map((w, i) => ({ time: now + i * 15 * 60e3, water: w, snow: 0 })), memory = {};
  const [event] = rainEvents(section, steps(0, 0, 0.4, 1.2, 0.8, 0, 0, 0), memory, now);
  assert.equal(event.title, 'Pluie dans 30 min');
  assert.match(event.body, /^Montréal · 2,4 mm/);
  assert.deepEqual(rainEvents(section, steps(0, 0.4, 1.2, 0.8, 0, 0, 0, 0), memory, now + 10 * 60e3), [], 'pas deux fois');
  assert.deepEqual(rainEvents(section, steps(0.5, 1, 1, 1, 0, 0, 0, 0), {}, now), [], 'il pleut déjà');
  assert.deepEqual(rainEvents(section, steps(0, 0, 0.1, 0, 0, 0, 0, 0), {}, now), [], 'quelques gouttes');
  assert.deepEqual(rainEvents(section, steps(0, 0, 0, 0, 0, 0, 0, 1), {}, now), [], 'trop loin');
  assert.deepEqual(rainEvents(section, null, {}, now), []);
  assert.equal(rainEvents(section, steps(0, 0, 0.4, 1.2, 0.8, 0, 0, 0).map((x) => ({ ...x, snow: x.water })), {}, now)[0].title, 'Neige dans 30 min');
  const wet = {};
  rainEvents(section, steps(0.5, 0, 0, 0, 0, 0, 0, 0), wet, now);
  assert.deepEqual(rainEvents(section, steps(0, 0, 1, 1, 1, 0, 0, 0).map((x) => ({ ...x, time: x.time + 20 * 60e3 })), wet, now + 20 * 60e3), [], 'une éclaircie entre deux averses n’est pas une annonce');
});

test('une panne qui dure au-delà des heures calmes est annoncée ensuite, pas celle qui est passée', () => {
  const section = newSection('links'), memory = {}, at = { n: 0 };
  section.links = { ...section.links, notify: true, check: true, items: [{ id: 'nas', name: 'NAS', url: 'http://nas' }, { id: 'web', name: 'Web', url: 'http://web' }] };
  const tell = (nas, web, quiet) => diffEvents(section, { updatedAt: ++at.n, links: [{ id: 'nas', state: nas }, { id: 'web', state: web }] }, memory, { general: {}, quiet }).map((e) => e.title);
  tell('up', 'up', false);
  assert.deepEqual([tell('down', 'down', true), tell('down', 'down', true), tell('down', 'up', true)], [[], [], []]);
  assert.deepEqual(tell('down', 'up', false), ['NAS ne répond plus']);
  assert.deepEqual(tell('up', 'up', true), []);
  assert.deepEqual(tell('up', 'up', false), ['NAS répond de nouveau']);
});

test('un article annoncé dit comment l’ouvrir, et une notification reste petite', () => {
  const section = newSection('feed'), memory = {}, prefs = { general: { openInReader: true, readerOpens: true }, keywords: '' };
  section.feed.notify = true;
  diffEvents(section, { articles: [] }, memory, prefs);
  const [event] = diffEvents(section, { articles: [{ ...article('a', 'Un titre'), summary: 'x'.repeat(5000), image: 'https://exemple.test/i.jpg' }] }, memory, prefs);
  assert.deepEqual([event.section, event.article.id, event.article.title, event.url, event.article.summary], [section.id, 'a', 'Un titre', 'https://exemple.test/a', undefined]);
  assert.equal(typeof event.here, 'boolean');
  assert.ok(event.ttl >= 3600);
  assert.ok(JSON.stringify(event).length < 1500);
});

test('résumé du matin : les événements de pointe du jour', async () => {
  const config = normalize({ sections: [newSection('hydro')] });
  Object.assign(config.sections[0].hydro, { offer: 'CPC-D', latitude: 46.8, longitude: -71.2 });
  const now = new Date(2026, 11, 2, 7), peak = { start: new Date(2026, 11, 2, 16).getTime(), end: new Date(2026, 11, 2, 20).getTime() }, tomorrow = { start: peak.start + 864e5, end: peak.end + 864e5 };
  const brief = await morningBrief(config, async () => ({ updatedAt: 1, hydro: { peaks: [peak, tomorrow] } }), now);
  assert.match(brief.body, /^Événement de pointe : 16 ?.+ – 20 ?.+$/);
  assert.equal(await morningBrief(config, async () => ({ updatedAt: 1, hydro: { peaks: [tomorrow] } }), now), null);
});
