// Échéances des listes, affichage conditionnel des cartes, coup d'œil, et moment reconnu dans un texte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tidyDue, dueState, dueAt, nextDue, moveDue, reminderAt, dayOf, dateKey } from '../public/due.js';
import { inHours, usefulNow, shownAt, glanceOf, whenText, dueText } from '../public/useful.js';
import { parseWhen, endAfter } from '../public/when.js';
import { taskEvents } from '../lib/notify.js';
import { newSection, normalize, noteItem, metricItem, league, GLANCE_ITEMS } from '../public/shared.js';

const at = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime(), NOW = at(2026, 12, 1, 18, 30);   // un mardi
const item = (values) => ({ ...noteItem('Sortir le bac'), ...values });

test('une échéance n’a ni heure ni rappel sans date, et une date inexistante n’en est pas une', () => {
  assert.equal(dayOf('2026-02-30'), null);
  const kept = tidyDue(item({ due: '2026-12-08', time: '25:00', repeat: 'lune', remind: 'eve' }));
  assert.deepEqual([kept.due, kept.time, kept.repeat, kept.remind], ['2026-12-08', '', '', 'eve']);
  const none = tidyDue(item({ due: 'demain', time: '10:00', repeat: 'week', remind: 'at' }));
  assert.deepEqual([none.due, none.time, none.repeat, none.remind], ['', '', '', '']);
});

test('en retard, aujourd’hui, demain, plus tard', () => {
  assert.deepEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-20', ''].map((due) => dueState(item({ due }), NOW)), ['late', 'today', 'tomorrow', 'later', '']);
  assert.equal(dueState(item({ due: '2026-12-01', time: '18:00' }), NOW), 'late');   // l'heure est passée
  assert.equal(dueState(item({ due: '2026-12-01', time: '19:00' }), NOW), 'today');
  assert.equal(dueAt(item({ due: '2026-12-01', time: '19:00' })), at(2026, 12, 1, 19));
});

test('la fois suivante : après aujourd’hui, sans rattraper les fois manquées', () => {
  const next = (due, repeat, now = NOW) => nextDue(item({ due, repeat }), now);
  assert.equal(next('2026-12-01', 'day'), '2026-12-02');
  assert.equal(next('2026-11-03', 'week'), '2026-12-08');        // cinq mardis manqués
  assert.equal(next('2026-11-24', 'fortnight'), '2026-12-08');
  assert.equal(next('2026-12-04', 'work', at(2026, 12, 4, 12)), '2026-12-07');   // vendredi -> lundi
  assert.equal(next('2027-01-31', 'month', at(2027, 1, 31, 12)), '2027-02-28');
  assert.equal(next('2026-12-31', 'month', at(2027, 2, 28, 12)), '2027-03-31');   // le 31 revient quand le mois l'a
  assert.equal(next('2024-02-29', 'year'), '2027-02-28');
  assert.equal(next('2026-12-01', ''), '');
});

test('moment du rappel, et notification dite une fois, sans date lointaine ni élément coché', () => {
  const of = (values) => reminderAt(item({ due: '2026-12-02', ...values }));
  assert.equal(of({ remind: 'eve' }), at(2026, 12, 1, 19));
  assert.equal(of({ remind: 'day' }), at(2026, 12, 2, 8));
  assert.equal(of({ remind: 'at' }), at(2026, 12, 2, 8));            // sans heure, le matin même
  assert.equal(of({ remind: 'at', time: '14:00' }), at(2026, 12, 2, 14));
  assert.equal(of({ remind: 'hour', time: '14:00' }), at(2026, 12, 2, 13));
  assert.equal(of({ remind: '' }), null);
  const section = newSection('notes', { title: 'À faire' }), told = new Map();
  section.notes.items = [item({ due: '2026-12-02', remind: 'eve' }), item({ due: '2026-12-02', remind: 'eve', done: true }), item({ due: '2026-12-20', remind: 'eve' }), item({ due: '2026-11-01', remind: 'at' })];
  assert.deepEqual(taskEvents(section, told, NOW), []);
  const [event, ...more] = taskEvents(section, told, at(2026, 12, 1, 19, 1));
  assert.equal(more.length, 0);
  assert.deepEqual([event.title, event.kind, event.body], ['Sortir le bac', 'task', 'À faire · demain']);
  assert.deepEqual(taskEvents(section, told, at(2026, 12, 1, 19, 2)), []);
  // Reporté à la fois suivante : un nouveau rappel.
  section.notes.items[0].due = '2026-12-09';
  assert.equal(taskEvents(section, told, at(2026, 12, 8, 19, 0)).length, 1);
});

test('une carte à certaines heures, même passé minuit', () => {
  const morning = { start: '06:00', end: '09:30', days: [1, 2, 3, 4, 5] }, night = { start: '22:00', end: '02:00', days: [5] };
  assert.deepEqual([at(2026, 12, 1, 5, 59), at(2026, 12, 1, 6), at(2026, 12, 1, 9, 30), at(2026, 12, 5, 7)].map((x) => inHours(morning, x)), [false, true, false, false]);
  assert.deepEqual([at(2026, 12, 4, 23), at(2026, 12, 5, 1), at(2026, 12, 5, 23), at(2026, 12, 4, 1)].map((x) => inHours(night, x)), [true, true, false, false]);
  assert.equal(inHours({ start: '08:00', end: '08:00', days: [2] }, NOW), true);   // toute la journée
});

test('réglages d’affichage ramenés à ce qui est permis', () => {
  const fix = (kind, when) => normalize({ sections: [{ ...newSection(kind), when }] }).sections[0].when;
  assert.deepEqual(fix('weather', { mode: 'useful' }), { mode: 'useful', start: '06:00', end: '09:30', days: [1, 2, 3, 4, 5] });
  assert.equal(fix('feed', { mode: 'useful' }).mode, 'always');   // un fil a toujours quelque chose à dire
  assert.deepEqual(fix('stocks', { mode: 'hours', start: '9:00', end: '16:00', days: [9, '1'] }), { mode: 'hours', start: '06:00', end: '16:00', days: [1] });
  assert.equal(fix('feed', 'toujours').mode, 'always');
  assert.deepEqual(normalize({ general: { glance: ['task', 'x', 'task', 'weather'] }, sections: [] }).general.glance, ['task', 'weather']);
  assert.deepEqual(normalize({ sections: [] }).general.glance, GLANCE_ITEMS.map(([id]) => id));
});

test('quand une carte a quelque chose à dire', () => {
  const s = (kind, fill) => { const x = newSection(kind); fill?.(x); return x; }, useful = (section, payload, options = {}) => usefulNow(section, payload, { now: NOW, ...options });
  assert.equal(useful(s('weather'), { weather: { alerts: [], soon: [{ time: NOW, water: 0 }] } }), false);
  assert.equal(useful(s('weather'), { weather: { alerts: [] }, places: [{ weather: { alerts: [{ name: 'Neige' }] } }] }), true);
  assert.equal(useful(s('weather'), { weather: { alerts: [], soon: [{ time: NOW + 30 * 60e3, water: 0.4 }] } }), true);
  assert.equal(useful(s('links'), { links: [{ state: 'up' }, { state: 'down' }] }), true);
  assert.equal(useful(s('links'), { links: [{ state: 'up' }] }), false);
  assert.equal(useful(s('mail'), { mail: { unread: 0 } }), false);
  assert.equal(useful(s('hass'), { entities: [{ domain: 'binary_sensor', state: 'on', deviceClass: 'motion' }] }), false);
  assert.equal(useful(s('hass'), { entities: [{ domain: 'binary_sensor', state: 'on', deviceClass: 'moisture' }] }), true);
  assert.equal(useful(s('commute'), { routes: [{ roads: [{ level: 1, text: 'x' }], notices: [] }] }), false);
  assert.equal(useful(s('commute'), { routes: [{ roads: [{ level: 3, text: 'Fermeture' }] }] }), true);
  const list = s('notes', (x) => { x.notes.items = [item({ due: '2026-12-25' })]; });
  assert.equal(useful(list, null), false);   // rien de pressant
  list.notes.items.push(item({}));
  assert.equal(useful(list, null), true);
  const metrics = s('metrics', (x) => { x.metrics.items = [{ ...metricItem('a', { alert: 90 }), id: 'm' }]; });
  assert.equal(useful(metrics, { metrics: [{ id: 'm', value: 50 }] }), false);
  assert.equal(useful(metrics, { metrics: [{ id: 'm', value: 95 }] }), true);
  const top = s('top'), story = { id: 'a' };
  assert.equal(useful(top, { articles: [story] }, { isRead: () => false }), true);
  assert.equal(useful(top, { articles: [story] }, { isRead: () => true }), false);
  // Une journée entière est une date : celle de demain compte, celle d'après-demain non.
  const day = (d) => ({ events: [{ start: Date.UTC(2026, 11, d), end: Date.UTC(2026, 11, d + 1), allDay: true }] });
  assert.deepEqual([1, 2, 3].map((d) => useful(s('calendar'), day(d))), [true, true, false]);
  assert.equal(useful(s('feed'), { articles: [] }), true);
  assert.equal(useful(s('links'), null), false);   // sans données, rien à dire
  assert.equal(shownAt({ ...s('links'), when: { mode: 'useful' } }, null, { now: NOW }), false);
  assert.equal(shownAt(s('links'), null, { now: NOW }), true);
});

test('le coup d’œil : ce qui compte, toutes pages, dans l’ordre', () => {
  const weather = newSection('weather', { page: 'b' }), commute = newSection('commute', { page: 'b' }), calendar = newSection('calendar', { page: 'b' }), links = newSection('links', { page: 'b' }), notes = newSection('notes', { page: 'b' }), sports = newSection('sports', { page: 'b' });
  links.links.items = [{ id: 'p', name: 'Plex', url: 'http://plex' }];
  notes.notes.items = [item({ due: '2026-11-30' }), item({ due: '2026-12-25' })];
  sports.sports.leagues = [{ ...league('LNH', 'hockey/nhl'), id: 'l', teams: [{ id: 'MTL', name: 'Montréal' }] }];
  const game = (id, state, date) => ({ id, leagueID: 'l', state, date, home: { id: 'MTL' }, away: { id: 'TOR' } });
  const data = new Map([[weather.id, { weather: { temperature: 1, code: 3 } }], [commute.id, { routes: [{ name: 'Bureau', duration: 600 }] }],
    [calendar.id, { events: [{ id: '1', title: 'Passé', start: NOW - 5 * 3600e3, end: NOW - 4 * 3600e3 }, { id: '2', title: 'Souper', start: NOW + 3600e3, end: NOW + 2 * 3600e3 }, { id: '3', title: 'Match', start: NOW + 600e3, end: NOW + 9e6, game: true }] }],
    [links.id, { links: [{ id: 'p', state: 'down' }] }], [sports.id, { games: [game('a', 'final', NOW - 5 * 3600e3), game('b', 'live', NOW - 3600e3)] }]]);
  const sections = [weather, commute, calendar, links, notes, sports], all = GLANCE_ITEMS.map(([id]) => id), look = (options) => glanceOf(sections, (id) => data.get(id), { wanted: all, here: 'a', now: NOW, ...options });
  assert.deepEqual(look().map((x) => x.kind), ['weather', 'event', 'game', 'service', 'task']);   // le trajet n'est pris que sur sa page
  assert.deepEqual(look({ here: 'b' }).map((x) => x.kind), ['weather', 'commute', 'event', 'game', 'service', 'task']);
  const by = Object.fromEntries(look().map((x) => [x.kind, x]));
  assert.equal(by.event.event.title, 'Souper');
  assert.equal(by.game.game.id, 'b');
  assert.deepEqual([by.service.names, by.task.late, by.task.tasks.length], [['Plex'], true, 1]);
  assert.deepEqual(look({ wanted: ['task'] }).map((x) => x.kind), ['task']);
});

test('en quelques mots : une échéance, et quand une carte s’affiche', () => {
  const fmt = { time: (ms) => `${new Date(ms).getHours()} h`, date: (ms, o) => new Intl.DateTimeFormat('fr-CA', o).format(ms) };
  assert.equal(dueText(item({ due: '2026-12-01', time: '19:00' }), fmt, NOW), 'aujourd’hui, 19 h');
  assert.equal(dueText(item({ due: '2026-12-02' }), fmt, NOW), 'demain');
  assert.match(dueText(item({ due: '2026-12-08' }), fmt, NOW), /8 déc/);
  assert.equal(whenText({ mode: 'hours', start: '06:00', end: '09:00', days: [1, 2, 3, 4, 5] }, fmt), '6 h – 9 h, en semaine');
  assert.equal(whenText({ mode: 'hours', start: '06:00', end: '09:00', days: [0, 6] }, fmt), '6 h – 9 h, la fin de semaine');
  assert.match(whenText({ mode: 'hours', start: '06:00', end: '06:00', days: [1] }, fmt), /^toute la journée, lun/);
});

test('« Dentiste mardi 14 h » : le moment reconnu, en français et en anglais', () => {
  const now = new Date(2026, 11, 1, 18, 30), say = (text) => { const x = parseWhen(text, now); return [x.title, x.date, x.time, x.end]; };
  assert.deepEqual(say('Dentiste mardi 14 h'), ['Dentiste', '2026-12-08', '14:00', '']);   // mardi, déjà aujourd'hui : le suivant
  assert.deepEqual(say('Souper demain 18h30'), ['Souper', '2026-12-02', '18:30', '']);
  assert.deepEqual(say('Réunion le 8 décembre de 9 h à 10 h 30'), ['Réunion', '2026-12-08', '09:00', '10:30']);
  assert.deepEqual(say('Lunch Friday 12:15 pm'), ['Lunch', '2026-12-04', '12:15', '']);
  assert.deepEqual(say('Vacances 2027-07-04'), ['Vacances', '2027-07-04', '', '']);
  assert.deepEqual(say('Payer Hydro dans 2 semaines'), ['Payer Hydro', '2026-12-15', '', '']);
  assert.deepEqual(say('Rappeler à 17 h'), ['Rappeler', '2026-12-02', '17:00', '']);   // l'heure est passée : demain
  assert.deepEqual(say('Acheter 3 citrons'), ['Acheter 3 citrons', '', '', '']);
  assert.deepEqual(say('Film à 25 h'), ['Film à 25 h', '', '', '']);
  assert.equal(dateKey(new Date(2026, 11, 1)), '2026-12-01');
});

test('nouveau rendez-vous : la fin proposée suit le début d’une heure, sans jamais lui être égale en fin de soirée', () => {
  assert.deepEqual(['09:00', '09:30', '22:15', '23:00', '23:40'].map(endAfter), ['10:00', '10:30', '23:15', '23:59', '23:59']);
});

test('cochée mois après mois, l’échéance du 31 revient au 31 ; un 29 février annuel retrouve son 29', () => {
  // Chaque coche reporte l'élément, le jour même de son échéance.
  const chain = (first, repeat, times) => { const x = tidyDue({ due: first, repeat }), seen = []; for (let i = 0; i < times; i++) { moveDue(x, nextDue(x, dayOf(x.due).getTime() + 12 * 3600e3)); seen.push(x.due); } return [seen, x]; };
  assert.deepEqual(chain('2027-01-31', 'month', 5)[0], ['2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30']);
  assert.deepEqual(chain('2027-01-30', 'month', 3)[0], ['2027-02-28', '2027-03-30', '2027-04-30']);
  assert.deepEqual(chain('2028-02-29', 'year', 4)[0], ['2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
  // Le jour d'origine n'est gardé que tant qu'il sert, et ne survit pas à une date choisie à la main.
  const [, kept] = chain('2027-01-31', 'month', 1);
  assert.equal(kept.dueDay, 31);
  assert.equal('dueDay' in chain('2027-01-31', 'month', 2)[1], false);
  assert.equal('dueDay' in tidyDue({ ...kept, due: '2027-02-15' }), false);
  assert.equal(nextDue({ ...kept, due: '2027-02-15' }, new Date(2027, 1, 15, 12).getTime()), '2027-03-15');
  assert.equal('dueDay' in tidyDue({ ...kept, repeat: 'week' }), false);
  // Les réglages rangés par le serveur le gardent.
  const section = newSection('notes');
  section.notes.items = [{ ...noteItem('Loyer'), ...kept }];
  assert.equal(normalize({ sections: [section] }).sections[0].notes.items[0].dueDay, 31);
});
