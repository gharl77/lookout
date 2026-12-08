// Entrées piégées : règles de répétition démesurées, HTML et adresses mal formés. Chacune se traite vite, et les entrées
// ordinaires donnent exactement ce qu'elles donnaient avant les bornes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { eventsBetween, tidyText } from '../lib/calendar.js';
import { textToHTML, letterHTML } from '../lib/mime.js';

const DAY = 86400e3;
const ics = (body) => `BEGIN:VCALENDAR\r\nX-WR-CALNAME:Essai\r\n${body.trim().replace(/\n/g, '\r\n')}\r\nEND:VCALENDAR\r\n`;
const vevent = (uid, start, rule) => `BEGIN:VEVENT\nUID:${uid}\n${start}\nRRULE:${rule}\nSUMMARY:${uid}\nEND:VEVENT`;
// Large marge : les machines de GitHub sont lentes, et sans les limites ces calculs prendraient des minutes.
const fast = (label, work, most = 2000) => {
  const t = performance.now(), result = work();
  const spent = performance.now() - t;
  assert.ok(spent < most, `${label} : ${Math.round(spent)} ms`);
  return result;
};
const from = Date.parse('2026-11-22T05:00:00Z'), to = from + 30 * DAY;
// eventsBetween trie large (un jour de marge) : comme fetchCalendar, on ne garde que la période exacte.
const starts = (text) => eventsBetween(text, from, to, 'UTC').events.filter((e) => e.end >= from && e.start <= to).map((e) => e.start).sort((x, y) => x - y);

// --- Calendrier ---

test('une liste BY… répétée des centaines de fois vaut la même liste sans doublons', () => {
  const once = starts(ics(vevent('a', 'DTSTART:19500101T100000Z', 'FREQ=DAILY;COUNT=99999999;BYMONTHDAY=15')));
  const repeated = `FREQ=DAILY;COUNT=99999999;BYMONTHDAY=${Array(600).fill(15).join(',')}`;
  const many = fast('BYMONTHDAY répété', () => starts(ics(Array.from({ length: 5 }, (_, i) => vevent(`a${i}`, 'DTSTART:19500101T100000Z', repeated)).join('\n'))));
  assert.deepEqual(many, Array(5).fill(once[0]));
  assert.deepEqual(once, [Date.parse('2026-12-15T10:00:00Z')]);
  const ranks = Array.from({ length: 120 }, (_, i) => `${(i % 60) - 30 || 1}MO`).join(',');
  fast('BYDAY à rangs', () => starts(ics(vevent('b', 'DTSTART:19000101T100000Z', `FREQ=YEARLY;COUNT=99999999;BYDAY=${ranks}`))));
  fast('BYSETPOS', () => starts(ics(vevent('c', 'DTSTART:19000101T100000Z', `FREQ=MONTHLY;COUNT=99999999;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=${Array.from({ length: 366 }, (_, i) => i + 1).join(',')}`))));
});

test('une règle démesurée ne rend que son premier événement', () => {
  const rule = `FREQ=DAILY;BYMONTHDAY=${Array(20000).fill(15).join(',')}`;
  const found = fast('RRULE géante', () => eventsBetween(ics(vevent('a', 'DTSTART:20261123T100000Z', rule)), from, to, 'UTC').events);
  assert.deepEqual(found.map((e) => e.start), [Date.parse('2026-11-23T10:00:00Z')]);
});

test('le développement des répétitions a un budget pour tout le calendrier', () => {
  const heavy = 'FREQ=MONTHLY;COUNT=99999999;BYDAY=MO,TU,WE,TH,FR,SA,SU;BYMONTHDAY=1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28';
  fast('300 règles lourdes depuis 1900', () => eventsBetween(ics(Array.from({ length: 300 }, (_, i) => vevent(`e${i}`, 'DTSTART:19000101T100000Z', heavy)).join('\n')), from, to, 'UTC'));
  fast('300 règles quotidiennes filtrées depuis 1900', () => eventsBetween(ics(Array.from({ length: 300 }, (_, i) => vevent(`d${i}`, 'DTSTART:19000101T100000Z', 'FREQ=DAILY;COUNT=99999999;BYDAY=MO,WE')).join('\n')), from, to, 'UTC'));
});

test('avec COUNT, une répétition partie de loin saute les périodes passées sans fausser le compte', () => {
  // Tous les jours depuis 1900, la dernière occurrence tombe le 25 novembre 2026.
  const count = (Date.UTC(2026, 10, 25) - Date.UTC(1900, 0, 1)) / DAY + 1;
  const daily = fast('quotidien depuis 1900', () => starts(ics(vevent('a', 'DTSTART:19000101T100000Z', `FREQ=DAILY;COUNT=${count}`))));
  assert.deepEqual(daily, [22, 23, 24, 25].map((d) => Date.UTC(2026, 10, d, 10)));
  // Lundi, mercredi et vendredi depuis le jeudi 5 janvier 1950 : le compte se fait jour par jour.
  const first = Date.UTC(1950, 0, 5), wanted = new Set([1, 3, 5]);
  let last = first, n = 0;
  for (let day = first; day <= Date.UTC(2026, 10, 27); day += DAY) if (wanted.has(new Date(day).getUTCDay())) { n++; last = day; }
  const weekly = fast('hebdomadaire depuis 1950', () => starts(ics(vevent('b', 'DTSTART:19500105T100000Z', `FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=${n}`))));
  assert.equal(weekly.at(-1), last + 10 * 3600e3);
  assert.deepEqual(weekly.map((t) => new Date(t).getUTCDate()), [23, 25, 27]);
});

test('les répétitions ordinaires ne changent pas', () => {
  const RULES = [
    ['DTSTART;TZID=America/Toronto:20250106T093000', 'FREQ=WEEKLY;BYDAY=MO,WE,FR'],
    ['DTSTART;TZID=America/Toronto:20240110T150000', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=TU;COUNT=80'],
    ['DTSTART:20200101T140000Z', 'FREQ=DAILY;COUNT=2530'],
    ['DTSTART;VALUE=DATE:20190315', 'FREQ=MONTHLY;BYDAY=-1FR'],
    ['DTSTART;TZID=America/Toronto:20210104T090000', 'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=80'],
    ['DTSTART;VALUE=DATE:19850412', 'FREQ=YEARLY'],
    ['DTSTART;VALUE=DATE:20101125', 'FREQ=YEARLY;BYMONTH=11;BYDAY=4TH;COUNT=30'],
    ['DTSTART;TZID=America/Toronto:20230115T120000', 'FREQ=MONTHLY;BYMONTHDAY=15,-1;UNTIL=20261231T235959Z'],
    ['DTSTART;VALUE=DATE:20220101', 'FREQ=YEARLY;BYYEARDAY=1,-1,330'],
    ['DTSTART:20150601T130000Z', 'FREQ=DAILY;INTERVAL=3;BYDAY=MO,TU,WE,TH,FR;COUNT=1000'],
    ['DTSTART;TZID=America/Toronto:20260301T080000', 'FREQ=WEEKLY;WKST=SU;BYDAY=SU,SA;INTERVAL=3'],
  ];
  // Relevé fait avec le code d'avant les bornes, du 1er novembre 2026 au 1er janvier 2027 (dates en UTC, sans l'année).
  const before = {
    r0: '11-02T14:30 11-04T14:30 11-06T14:30 11-09T14:30 11-11T14:30 11-13T14:30 11-16T14:30 11-18T14:30 11-20T14:30 11-23T14:30 11-25T14:30 11-27T14:30 11-30T14:30 12-02T14:30 12-04T14:30 12-07T14:30 12-09T14:30 12-11T14:30 12-14T14:30 12-16T14:30 12-18T14:30 12-21T14:30 12-23T14:30 12-25T14:30 12-28T14:30 12-30T14:30 01-01T14:30',
    r1: '11-10T20:00 11-24T20:00 12-08T20:00 12-22T20:00',
    r2: '10-31T14:00 11-01T14:00 11-02T14:00 11-03T14:00 11-04T14:00 11-05T14:00 11-06T14:00 11-07T14:00 11-08T14:00 11-09T14:00 11-10T14:00 11-11T14:00 11-12T14:00 11-13T14:00 11-14T14:00 11-15T14:00 11-16T14:00 11-17T14:00 11-18T14:00 11-19T14:00 11-20T14:00 11-21T14:00 11-22T14:00 11-23T14:00 11-24T14:00 11-25T14:00 11-26T14:00 11-27T14:00 11-28T14:00 11-29T14:00 11-30T14:00 12-01T14:00 12-02T14:00 12-03T14:00 12-04T14:00',
    r3: '11-27T00:00 12-25T00:00',
    r4: '11-30T14:00 12-31T14:00',
    r6: '11-26T00:00',
    r7: '10-31T16:00 11-15T17:00 11-30T17:00 12-15T17:00 12-31T17:00',
    r8: '11-26T00:00 12-31T00:00 01-01T00:00',
    r9: '11-03T13:00 11-06T13:00 11-09T13:00 11-12T13:00 11-18T13:00 11-24T13:00 11-27T13:00',
    r10: '11-08T13:00 11-14T13:00 11-29T13:00 12-05T13:00 12-20T13:00 12-26T13:00',
  };
  const text = ics(RULES.map(([start, rule], i) => vevent(`r${i}`, start, rule)).join('\n'));
  const { events } = eventsBetween(text, Date.parse('2026-11-01T04:00:00Z'), Date.parse('2027-01-01T05:00:00Z'), 'America/Toronto');
  const now = {};
  for (const e of events.sort((a, b) => a.start - b.start)) (now[e.title] ??= []).push(new Date(e.start).toISOString().slice(5, 16));
  assert.deepEqual(Object.fromEntries(Object.entries(now).map(([k, v]) => [k, v.join(' ')])), before);
});

test('tidyText : des liens jamais refermés ne font pas tourner l’expression', () => {
  const traps = ["<a href='x' ", "<a href='", "<a href=' href='", "<a href='x' x"].map((frag) => `<p>${frag.repeat(1000)}`);
  // Une description par événement, jusqu'à 200 par calendrier : la borne vaut pour la série.
  fast('descriptions piégées', () => { for (let i = 0; i < 10; i++) traps.forEach(tidyText); });
});

test('tidyText : le HTML ordinaire donne le même texte', () => {
  const html = '<p>Rejoindre : <a href="https://zoom.us/j/123" target="_blank">cliquer ici</a><br>Ordre du jour</p><ul><li>Un</li><li><a class="x" href=\'https://exemple.ca/a?b=1&amp;c=2\'>https://exemple.ca/a?b=1&amp;c=2</a></li></ul><a href="mailto:a@b.c">Écrire</a>';
  assert.equal(tidyText(html), 'Rejoindre : cliquer ici (https://zoom.us/j/123)\nOrdre du jour\n• Un\n• https://exemple.ca/a?b=1&c=2 (https://exemple.ca/a?b=1&c=2)\nÉcrire');
});

// --- Courriel ---

test('textToHTML : une adresse qui finit par une longue suite de « ) » ou « .) » se coupe en temps linéaire', () => {
  const a = fast('« ) » en série', () => textToHTML(`https://x.y/${')'.repeat(30000)}`));
  assert.ok(a.startsWith('<p><a href="https://x.y/">https://x.y/</a>)))'));
  fast('« .) » en série', () => textToHTML(`https://x.y/${'.)'.repeat(15000)}`));
  fast('adresse géante', () => textToHTML(`https://x.y/${'a'.repeat(200000)}`));
});

test('textToHTML : les adresses ordinaires donnent les mêmes liens', () => {
  assert.equal(textToHTML('Voir https://fr.wikipedia.org/wiki/Montr%C3%A9al_(Qu%C3%A9bec). Et (https://exemple.ca/x?a=1&b=2), puis https://exemple.ca/«y»!\n\n<https://a.b/c> fin'),
    '<p>Voir <a href="https://fr.wikipedia.org/wiki/Montr%C3%A9al_(Qu%C3%A9bec)">https://fr.wikipedia.org/wiki/Montr%C3%A9al_(Qu%C3%A9bec)</a>. Et (<a href="https://exemple.ca/x?a=1&amp;b=2">https://exemple.ca/x?a=1&amp;b=2</a>), puis <a href="https://exemple.ca/«y">https://exemple.ca/«y</a>»!</p>\n<p>&lt;<a href="https://a.b/c">https://a.b/c</a>&gt; fin</p>');
});

test('letterHTML : une balise <a> jamais refermée, pleine de « href », se lit vite', () => {
  fast('href en série', () => letterHTML(`<a ${"href='http://x.y/' ".repeat(20000)}`));
  fast('<a> en série', () => letterHTML(`<a href='http://x.y/'>`.repeat(20000)));
});

test('letterHTML : une infolettre ordinaire donne le même HTML', () => {
  const html = '<table><tr><td><a style="color:#333" href="https://news.exemple.ca/web?id=1&amp;u=2" target="_blank"><span>Voir la version en ligne</span></a></td></tr><tr><td>Bonjour<img src="https://t.x/p.gif" width="1" height="1"><br><br>Suite <a href="https://exemple.ca/article">Article</a></td></tr></table>';
  assert.deepEqual(letterHTML(html), {
    html: '<table><tr><p></p></tr><tr><p>Bonjour</p><p>Suite <a href="https://exemple.ca/article">Article</a></p></tr></table>',
    online: 'https://news.exemple.ca/web?id=1&u=2',
  });
});
