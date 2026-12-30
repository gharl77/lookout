// Agenda : lecture d'un fichier iCalendar, répétitions, exceptions et fuseaux.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { parseICS, property, eventsBetween, fetchCalendar, meetingLink, tidyText } from '../lib/calendar.js';
import { calendarSource } from '../public/shared.js';

const ics = (body) => `BEGIN:VCALENDAR\r\nX-WR-CALNAME:Essai\r\n${body.trim().replace(/\n/g, '\r\n')}\r\nEND:VCALENDAR\r\n`;
const ZONE = 'America/Toronto';
const from = Date.parse('2026-11-22T05:00:00Z'), to = from + 10 * 86400e3;   // du 22 novembre au 2 décembre, heure de l'Est
// eventsBetween trie large (un jour de marge) : comme fetchCalendar, on ne garde ici que la période exacte.
const titles = (text) => eventsBetween(text, from, to, ZONE).events.filter((e) => e.end >= from && e.start <= to).sort((a, b) => a.start - b.start).map((e) => `${new Date(e.start).toISOString()} ${e.title}`);

test('lignes repliées, texte échappé et blocs imbriqués', () => {
  const { name, events } = parseICS(ics(`BEGIN:VEVENT
UID:1
DTSTART:20261123T140000Z
SUMMARY:Réunion\\, équipe et
  partenaires
LOCATION:Salle A\\nÉtage 2
BEGIN:VALARM
SUMMARY:Rappel
END:VALARM
END:VEVENT`));
  assert.equal(name, 'Essai');
  assert.equal(events.length, 1);
  assert.equal(events[0].SUMMARY[0].value, 'Réunion\\, équipe et partenaires');
  assert.equal(events[0].SUMMARY.length, 1, "le titre de l'alarme ne remplace pas celui de l'événement");
});

test("heure locale d'un fuseau, y compris au changement d'heure", () => {
  const text = ics(`BEGIN:VEVENT
UID:1
DTSTART;TZID=America/Toronto:20261023T090000
RRULE:FREQ=WEEKLY;BYDAY=FR
SUMMARY:Hebdo
END:VEVENT`);
  const all = eventsBetween(text, Date.parse('2026-10-20T00:00:00Z'), Date.parse('2026-11-10T00:00:00Z'), ZONE).events.map((e) => new Date(e.start).toISOString());
  // 9 h reste 9 h : 13 h UTC en heure avancée, 14 h UTC après le 1er novembre.
  assert.deepEqual(all, ['2026-10-23T13:00:00.000Z', '2026-10-30T13:00:00.000Z', '2026-11-06T14:00:00.000Z']);
});

test('un vol : le départ et l’arrivée dans deux fuseaux gardent chacun leur heure', () => {
  const text = ics(`BEGIN:VEVENT
UID:vol-1
DTSTART;TZID=America/Toronto:20261230T180000
DTEND;TZID=Europe/Paris:20261231T070000
SUMMARY:Toronto – Paris
END:VEVENT
BEGIN:VEVENT
UID:vol-2
DTSTART;TZID=Europe/Paris:20270110T130000
DTEND;TZID=America/Toronto:20270110T143000
SUMMARY:Paris – Toronto
END:VEVENT
BEGIN:VEVENT
UID:vol-3
DTSTART;TZID=America/Toronto:20270104T180000
DTEND;TZID=America/Vancouver:20270104T200000
RRULE:FREQ=WEEKLY;COUNT=2
SUMMARY:Toronto – Vancouver
END:VEVENT`);
  const all = eventsBetween(text, Date.parse('2026-12-29T00:00:00Z'), Date.parse('2027-01-20T00:00:00Z'), ZONE).events.map((e) => [e.title, new Date(e.start).toISOString(), new Date(e.end).toISOString()]).sort((a, b) => a[1].localeCompare(b[1]));
  assert.deepEqual(all, [
    ['Toronto – Paris', '2026-12-30T23:00:00.000Z', '2026-12-31T06:00:00.000Z'],
    ['Toronto – Vancouver', '2027-01-04T23:00:00.000Z', '2027-01-05T04:00:00.000Z'],
    ['Paris – Toronto', '2027-01-10T12:00:00.000Z', '2027-01-10T19:30:00.000Z'],
    ['Toronto – Vancouver', '2027-01-11T23:00:00.000Z', '2027-01-12T04:00:00.000Z'],
  ]);
});

test('répétition hebdomadaire, exception et occurrence déplacée', () => {
  assert.deepEqual(titles(ics(`BEGIN:VEVENT
UID:a
DTSTART;TZID=America/Toronto:20260105T090000
DTEND;TZID=America/Toronto:20260105T100000
RRULE:FREQ=WEEKLY;BYDAY=MO,WE
EXDATE;TZID=America/Toronto:20261125T090000
SUMMARY:Réunion
END:VEVENT
BEGIN:VEVENT
UID:a
RECURRENCE-ID;TZID=America/Toronto:20261130T090000
DTSTART;TZID=America/Toronto:20261130T140000
SUMMARY:Réunion déplacée
END:VEVENT`)), ['2026-11-23T14:00:00.000Z Réunion', '2026-11-30T19:00:00.000Z Réunion déplacée']);
});

test('répétition mensuelle par rang, quotidienne ancienne, limites COUNT et UNTIL', () => {
  assert.deepEqual(titles(ics(`BEGIN:VEVENT
UID:m
DTSTART;TZID=America/Toronto:20260106T180000
RRULE:FREQ=MONTHLY;BYDAY=-1FR
SUMMARY:Dernier vendredi
END:VEVENT
BEGIN:VEVENT
UID:c
DTSTART:20261120T120000Z
RRULE:FREQ=DAILY;COUNT=4
SUMMARY:Quatre fois
END:VEVENT
BEGIN:VEVENT
UID:u
DTSTART:20261101T120000Z
RRULE:FREQ=DAILY;UNTIL=20261122T120000Z
SUMMARY:Jusqu'au 22
END:VEVENT`)).sort(), ["2026-11-22T12:00:00.000Z Jusqu'au 22", '2026-11-22T12:00:00.000Z Quatre fois', '2026-11-23T12:00:00.000Z Quatre fois', '2026-11-27T23:00:00.000Z Dernier vendredi']);
  // Une répétition commencée il y a des années atteint tout de même la période demandée.
  const old = eventsBetween(ics(`BEGIN:VEVENT
UID:o
DTSTART:20100310T150000Z
RRULE:FREQ=DAILY
SUMMARY:Quotidien
END:VEVENT`), from, to, ZONE).events;
  assert.ok(old.length >= 10);
});

test('journée entière, événement annulé, durée', () => {
  const { events } = eventsBetween(ics(`BEGIN:VEVENT
UID:j
DTSTART;VALUE=DATE:20261124
DTEND;VALUE=DATE:20261126
SUMMARY:Congé
END:VEVENT
BEGIN:VEVENT
UID:x
DTSTART:20261124T150000Z
STATUS:CANCELLED
SUMMARY:Annulé
END:VEVENT
BEGIN:VEVENT
UID:d
DTSTART:20261124T150000Z
DURATION:PT1H30M
SUMMARY:Durée
END:VEVENT`), from, to, ZONE);
  const day = events.find((e) => e.title === 'Congé'), timed = events.find((e) => e.title === 'Durée');
  assert.equal(events.length, 2);
  assert.equal(day.allDay, true);
  assert.equal(new Date(day.start).toISOString(), '2026-11-24T00:00:00.000Z');
  assert.equal(day.end - day.start, 2 * 86400e3);
  assert.equal(timed.end - timed.start, 90 * 60e3);
});

/** Jours d'une règle entre deux dates, événement d'une journée entière. */
const days = (rule, start, first, last) => eventsBetween(ics(`BEGIN:VEVENT\nUID:x\nDTSTART;VALUE=DATE:${start}\nRRULE:${rule}\nSUMMARY:t\nEND:VEVENT`), Date.parse(first), Date.parse(last), ZONE).events
  .map((e) => new Date(e.start).toISOString().slice(0, 10)).filter((d) => d >= first && d <= last).join(' ');

test('répétitions annuelles : rang dans le mois, plusieurs mois, rang dans l’année', () => {
  assert.equal(days('FREQ=YEARLY;BYMONTH=10;BYDAY=2MO', '20241014', '2026-10-01', '2026-10-31'), '2026-10-12');
  assert.equal(days('FREQ=YEARLY;BYMONTH=5;BYDAY=2SU', '20240512', '2026-01-01', '2027-12-31'), '2026-05-10 2027-05-09');
  assert.equal(days('FREQ=YEARLY;BYMONTH=1,7;BYMONTHDAY=15', '20240115', '2026-01-01', '2026-12-31'), '2026-01-15 2026-07-15');
  assert.equal(days('FREQ=YEARLY;BYDAY=20MO', '20240513', '2026-01-01', '2026-12-31'), '2026-05-18');
  assert.equal(days('FREQ=YEARLY;BYYEARDAY=100', '20240409', '2026-01-01', '2026-12-31'), '2026-04-10');
  assert.equal(days('FREQ=YEARLY', '20240229', '2026-01-01', '2028-12-31'), '2028-02-29');
});

test('répétitions mensuelles : jour ouvrable, dernier vendredi, vendredi 13, mois choisis', () => {
  assert.equal(days('FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1', '20240131', '2026-11-01', '2026-12-31'), '2026-11-30 2026-12-31');
  assert.equal(days('FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=1', '20240101', '2026-12-01', '2027-01-10'), '2026-12-01 2027-01-01');
  assert.equal(days('FREQ=MONTHLY;BYDAY=-1FR', '20240126', '2026-11-01', '2026-12-31'), '2026-11-27 2026-12-25');
  assert.equal(days('FREQ=MONTHLY;BYDAY=FR;BYMONTHDAY=13', '20240913', '2026-01-01', '2026-12-31'), '2026-02-13 2026-03-13 2026-11-13');
  assert.equal(days('FREQ=MONTHLY;BYMONTH=6,7,8;BYMONTHDAY=10', '20240610', '2026-11-01', '2026-11-30'), '');
  assert.equal(days('FREQ=MONTHLY;BYMONTHDAY=-1', '20240131', '2026-02-01', '2026-03-31'), '2026-02-28 2026-03-31');
});

test('semaines : le premier jour compte quand on en saute une ; mois choisis ; nombre d’occurrences', () => {
  assert.equal(days('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,SU', '20261102', '2026-11-01', '2026-11-30'), '2026-11-02 2026-11-08 2026-11-16 2026-11-22 2026-11-30');
  assert.equal(days('FREQ=WEEKLY;INTERVAL=2;WKST=SU;BYDAY=MO,SU', '20261102', '2026-11-01', '2026-11-30'), '2026-11-02 2026-11-15 2026-11-16 2026-11-29 2026-11-30');
  assert.equal(days('FREQ=DAILY;BYMONTH=7', '20240701', '2026-11-28', '2026-11-30'), '');
  assert.equal(days('FREQ=WEEKLY;COUNT=3', '20261102', '2026-11-01', '2026-12-31'), '2026-11-02 2026-11-09 2026-11-16');
});

test('dates ajoutées une à une, et fuseaux de Windows', () => {
  assert.deepEqual(titles(ics('BEGIN:VEVENT\nUID:r\nDTSTART;TZID=America/Toronto:20261123T100000\nRDATE;TZID=America/Toronto:20261125T100000\nEXDATE;TZID=America/Toronto:20261123T100000\nSUMMARY:Ajoutée\nEND:VEVENT')), ['2026-11-25T15:00:00.000Z Ajoutée']);
  assert.deepEqual(titles(ics('BEGIN:VEVENT\nUID:p\nDTSTART;TZID=Pacific Standard Time:20261125T100000\nSUMMARY:Pacifique\nEND:VEVENT')), ['2026-11-25T18:00:00.000Z Pacifique']);
  assert.deepEqual(titles(ics('BEGIN:VEVENT\nUID:m\nDTSTART;TZID=/mozilla.org/20050126_1/America/Los_Angeles:20261125T100000\nSUMMARY:Chemin\nEND:VEVENT')), ['2026-11-25T18:00:00.000Z Chemin']);
});

test('« Mettre à jour maintenant » redemande vraiment le calendrier', async (t) => {
  let asked = 0;
  const server = http.createServer((q, r) => { asked++; r.end(ics(`BEGIN:VEVENT\nUID:1\nDTSTART:${new Date(Date.now() + 3600e3).toISOString().replace(/[-:]|\.\d+/g, '')}\nSUMMARY:version ${asked}\nEND:VEVENT`)); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const options = { calendars: [{ id: 'a', url: `http://127.0.0.1:${server.address().port}/c.ics`, enabled: true }], days: 7 };
  assert.equal((await fetchCalendar(options, ZONE)).events[0].title, 'version 1');
  assert.equal((await fetchCalendar(options, ZONE)).events[0].title, 'version 1', 'le même calendrier n’est pas redemandé deux fois de suite');
  assert.equal((await fetchCalendar(options, ZONE, { fresh: true })).events[0].title, 'version 2');
});

// --- Version 2026.12.2 : détails, réunions en ligne, calendriers de Home Assistant ---
test('réunion en ligne : reconnue où qu’elle soit, et dite par le service quand il le dit', () => {
  const link = (x) => meetingLink(x);
  assert.equal(link({ said: ['https://meet.google.com/abc-defg-hij'] }), 'https://meet.google.com/abc-defg-hij');
  assert.equal(link({ location: 'Salle 2 / https://us02web.zoom.us/j/123456?pwd=abc' }), 'https://us02web.zoom.us/j/123456?pwd=abc');
  assert.equal(link({ description: 'Rejoindre : <https://teams.microsoft.com/l/meetup-join/19%3ameeting_x%40thread.v2/0?context=a>.' }), 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_x%40thread.v2/0?context=a');
  assert.equal(link({ location: 'https://visio.exemple.test/salle' }), 'https://visio.exemple.test/salle');
  assert.equal(link({ location: '123, rue des Érables', description: 'Plan : https://exemple.test/plan', link: 'https://exemple.test' }), null);
  assert.equal(link({ said: ['javascript:alert(1)'] }), null);
});

test('description : en texte, sans HTML ni pavé de connexion', () => {
  assert.equal(tidyText('<p>Ordre du jour</p><ul><li>Un</li><li>Deux</li></ul><a href="https://exemple.test/x">le document</a><script>alert(1)</script>'), 'Ordre du jour\n• Un\n• Deux\nle document (https://exemple.test/x)');
  assert.equal(tidyText('Bonjour\n\n\n\n-::~:~::~:~:~:~::-\nRejoindre Google Meet\nNe pas modifier\n-::~:~::~:~:~::-'), 'Bonjour');
  assert.equal(tidyText('a < b &amp; c'), 'a < b & c');
  assert.ok(tidyText('mot '.repeat(2000)).length <= 1501);
});

test('un événement .ics avec son lieu, sa description et sa réunion', () => {
  const ics = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:a', 'DTSTART:20261201T150000Z', 'DTEND:20261201T160000Z', 'SUMMARY:Revue', 'LOCATION:https://zoom.us/j/99', 'URL:https://agenda.test/a', 'DESCRIPTION:Un\\nDeux\\, trois', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const [e] = eventsBetween(ics, Date.UTC(2026, 11, 1), Date.UTC(2026, 11, 2), 'America/Toronto').events;
  assert.deepEqual([e.location, e.join, e.link, e.description], ['', 'https://zoom.us/j/99', 'https://agenda.test/a', 'Un\nDeux, trois']);
});

test('calendriers de Home Assistant : heures, journées entières, choix, section disparue', async (t) => {
  const seen = [], soon = Date.now() + 3600e3, tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10), after = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    seen.push(url.pathname);
    res.setHeader('Content-Type', 'application/json');
    if (req.headers.authorization !== 'Bearer bon') { res.statusCode = 401; return res.end('{}'); }
    if (url.pathname === '/api/calendars') return res.end(JSON.stringify([{ entity_id: 'calendar.famille', name: 'Famille' }, { entity_id: 'calendar.dechets', name: 'Déchets' }, { entity_id: 'sensor.x', name: 'x' }]));
    if (url.pathname === '/api/calendars/calendar.famille') { assert.ok(Date.parse(url.searchParams.get('end')) > Date.parse(url.searchParams.get('start'))); return res.end(JSON.stringify([{ uid: 'f', summary: 'Souper', start: { dateTime: new Date(soon).toISOString() }, end: { dateTime: new Date(soon + 3600e3).toISOString() }, location: 'Chez Maman\n123 rue', description: 'Dessert' }])); }
    if (url.pathname === '/api/calendars/calendar.dechets') return res.end(JSON.stringify([{ summary: 'Bac bleu', start: { date: tomorrow }, end: { date: after } }, { summary: 'sans date' }]));
    res.statusCode = 404; res.end('{}');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const hass = { url: `http://127.0.0.1:${server.address().port}`, token: 'bon' }, source = (only = []) => ({ ...calendarSource('', '', 'hass'), home: 's1', only }), home = (id) => (id === 's1' ? hass : null);
  const all = await fetchCalendar({ calendars: [source()], days: 7 }, 'America/Toronto', { home });
  assert.deepEqual(all.events.map((e) => [e.title, e.allDay, e.calendar, e.location, e.description]), [['Souper', false, 'Famille', 'Chez Maman, 123 rue', 'Dessert'], ['Bac bleu', true, 'Déchets', '', '']]);
  assert.equal(all.events[0].start, Math.floor(soon));
  assert.deepEqual((await fetchCalendar({ calendars: [source(['calendar.dechets'])], days: 7 }, 'America/Toronto', { home })).events.map((e) => e.title), ['Bac bleu']);
  await assert.rejects(fetchCalendar({ calendars: [{ ...source(), home: 'disparue' }], days: 7 }, 'America/Toronto', { home }), /n'existe plus/);
  // Un jeton refusé n'est présenté qu'une fois.
  const wrong = { calendars: [source()], days: 7 }, refused = { home: () => ({ ...hass, token: 'mauvais' }) };
  seen.length = 0;
  await assert.rejects(fetchCalendar(wrong, 'America/Toronto', refused), /Jeton Home Assistant refusé/);
  await assert.rejects(fetchCalendar(wrong, 'America/Toronto', refused), /Jeton Home Assistant refusé/);
  assert.equal(seen.length, 1);
});

test('une ligne piégée se lit d’un trait, et les paramètres entre guillemets gardent leurs signes', () => {
  // L'ancienne expression régulière doublait son temps à chaque « ;9="" » de plus : une trentaine bloquait le serveur des secondes.
  const started = Date.now();
  assert.equal(property(`X-PIEGE${';9=""'.repeat(200000)}`), null);
  assert.equal(parseICS(`BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY-${';9=""'.repeat(50000)}\nSUMMARY:Gardé\nEND:VEVENT\nEND:VCALENDAR`).events[0].SUMMARY[0].value, 'Gardé');
  assert.ok(Date.now() - started < 3000, `lecture trop longue : ${Date.now() - started} ms`);
  assert.deepEqual(property('ATTENDEE;CN="Doe, John";ROLE=REQ-PARTICIPANT:mailto:j@example.com'), { name: 'ATTENDEE', params: { CN: 'Doe, John', ROLE: 'REQ-PARTICIPANT' }, value: 'mailto:j@example.com' });
  assert.deepEqual(property('description;altrep="http://example.com/a;b:c":Texte'), { name: 'DESCRIPTION', params: { ALTREP: 'http://example.com/a;b:c' }, value: 'Texte' });
  assert.deepEqual(property('DTSTART;TZID=America/Toronto:20261202T100000').params, { TZID: 'America/Toronto' });
  assert.equal(property('X;A:v'), null);
  assert.equal(property(':v'), null);
});

test('fuseau écrit de mille façons : lu sous son nom habituel ; plus de fuseaux que la mémoire n’en garde restent justes', () => {
  const spell = (i) => [...'America/Toronto'].map((c, k) => ((i >> (k % 12)) & 1 ? c.toUpperCase() : c.toLowerCase())).join('');
  const zones = Intl.supportedValuesOf('timeZone');
  assert.ok(zones.length > 300);
  const body = [...Array.from({ length: 50 }, (_, i) => `BEGIN:VEVENT\nUID:c${i}\nDTSTART;TZID=${spell(i)}:20261125T100000\nSUMMARY:Casse\nEND:VEVENT`),
    ...zones.map((z, i) => `BEGIN:VEVENT\nUID:z${i}\nDTSTART;TZID=${z}:20261125T100000\nSUMMARY:${z}\nEND:VEVENT`)].join('\n');
  const { events } = eventsBetween(ics(body), from - 2 * 86400e3, to, ZONE);
  const cased = events.filter((e) => e.title === 'Casse');
  assert.equal(cased.length, 50);
  for (const e of cased) assert.equal(new Date(e.start).toISOString(), '2026-11-25T15:00:00.000Z');
  // Après que la mémoire des formateurs a été vidée, chaque heure reste 10 h dans son propre fuseau.
  const hour = (ms, zone) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);
  const zoned = events.filter((e) => zones.includes(e.title));
  assert.equal(zoned.length, zones.length);
  for (const e of zoned) assert.equal(hour(e.start, e.title), '10:00', e.title);
});

test('jour du changement d’heure : « aujourd’hui » commence à minuit, pas une heure plus tard', async (t) => {
  // Le 1er novembre 2026 à 10 h, heure normale : minuit, lui, était encore à l'heure avancée (4 h UTC).
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-01T15:00:00Z') });
  const server = http.createServer((q, r) => r.end(ics('BEGIN:VEVENT\nUID:nuit\nDTSTART;TZID=America/Toronto:20261101T001500\nDTEND;TZID=America/Toronto:20261101T004500\nSUMMARY:Après minuit\nEND:VEVENT')));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const options = { calendars: [{ id: 'dst', url: `http://127.0.0.1:${server.address().port}/heure.ics`, enabled: true }], days: 7, showEnded: true };
  assert.deepEqual((await fetchCalendar(options, ZONE)).events.map((e) => e.title), ['Après minuit']);
});
