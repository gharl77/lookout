// Agenda : lecture d'un fichier iCalendar, répétitions, exceptions et fuseaux.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { parseICS, eventsBetween, fetchCalendar } from '../lib/calendar.js';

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
