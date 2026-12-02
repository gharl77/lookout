// Transport en commun : archive GTFS fabriquée ici (zip ordinaire et ZIP64), horaire servi par un serveur local, temps réel encodé à
// la main en protobuf. Rien ne part sur le web.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { Readable } from 'node:stream';
import { initTransit, forgetTransit, readFeed, eachRow, splitQuoted, seconds, dayOf, serviceStart, runs, decodeTripUpdates, predict, upcoming,
  fetchTransit, searchStops, pruneTransit, zipEntries } from '../lib/transit.js';
import { normalize, newSection, template, fetchSignature, transitSource, transitNeedsKey, TRANSIT_AGENCIES, KINDS, LIMITS } from '../public/shared.js';
import { redact, restoreSecrets, addressedSecrets } from '../lib/secrets.js';
import { zip, FEED } from './fixtures/gtfs.mjs';

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-transit-'));
initTransit(DIR);
test.after(() => fs.rmSync(DIR, { recursive: true, force: true }));
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const at = (local) => new Date(`${local}-05:00`).getTime();   // heure normale de l'Est, en décembre
const hhmm = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);

test('CSV : guillemets, virgules et sauts de ligne dans un champ, marque d’ordre, fins de ligne Windows', async () => {
  assert.deepEqual(splitQuoted('a,"b, c","d ""e"""'), ['a', 'b, c', 'd "e"']);
  const rows = [];
  await eachRow(Readable.from(['\uFEFFNom,Texte\r\n1,"x,', 'y"\r\n2,"il a dit ""bonjour"""\n3,"deux\nlignes"\n\n4,fin']), (col) => {
    assert.equal(col('texte'), 1);
    assert.equal(col('absent'), -1);
    return (f) => rows.push(f);
  });
  assert.deepEqual(rows, [['1', 'x,y'], ['2', 'il a dit "bonjour"'], ['3', 'deux\nlignes'], ['4', 'fin']]);
  assert.equal(seconds('25:10:00'), 90600);
  assert.equal(seconds('8:05:30'), 29130);
  assert.equal(seconds(''), null);
  assert.equal(seconds('abc'), null);
});

test('archive : zip ordinaire et ZIP64, index des arrêts et horaire des arrêts choisis', async () => {
  for (const zip64 of [false, true]) {
    const file = path.join(DIR, `essai-${zip64}.zip`);
    fs.writeFileSync(file, zip(FEED, { zip64 }));
    const handle = await fs.promises.open(file, 'r');
    try { assert.deepEqual([...(await zipEntries(handle)).keys()], FEED.map(([name]) => name.split('/').pop())); } finally { await handle.close(); }

    const index = await readFeed(file, null, 'v1');
    assert.equal(index.timeZone, 'America/Toronto');
    assert.equal(index.agency, 'Société d’essai');
    assert.deepEqual(index.routes[0], ['24', 'Sherbrooke', '009EE0', 'FFFFFF', 3]);
    assert.deepEqual(index.routes[3], ['X', 'Sans couleur', '', '', 3], 'une couleur invalide est laissée de côté');
    const byID = new Map(index.stops.map((s) => [s[0], s]));
    assert.ok(!byID.has('S9'), 'un arrêt où rien ne passe n’est pas offert');
    assert.equal(byID.get('S4')[2], 'Place, des Arts');
    assert.equal(byID.get('STA')[3], 1, 'une station');
    const signs = (id) => byID.get(id)[4].map((c) => `${index.routes[index.combos[c][0]][0]} ${index.combos[c][1]}`).sort();
    assert.deepEqual(signs('STA'), ['1 Angrignon'], 'une station réunit ce qui passe à ses quais');
    assert.ok(signs('S1').includes('24 Est express'), 'la direction propre à un arrêt (stop_headsign)');

    const schedule = await readFeed(file, ['S1', 'S2', 'STA'], 'v1');
    const row = (trip, stop) => schedule.times.find((r) => r[0] === trip && r[1] === stop);
    assert.equal(row('T1', 'S1')[2], 8 * 3600);
    assert.equal(row('T1', 'S2')[2], 8 * 3600 + 600, 'un arrêt sans heure : entre celles d’avant et d’après');
    assert.equal(row('T2', 'S1')[2], 25 * 3600 + 600, 'après minuit, sur le jour de service de la veille');
    assert.equal(row('T5', 'S1'), undefined, 'on ne monte pas à bord ici (pickup_type 1)');
    assert.equal(row('T6', 'S1'), undefined, 'le terminus d’un trajet');
    assert.equal(row('T7', 'S1')[4], 'Est express');
    assert.equal(schedule.platforms.P1, 'STA');
    assert.deepEqual(schedule.stops.STA, ['Station Berri-UQAM', '']);
    assert.deepEqual(schedule.frequencies.T4, { first: 8 * 3600, windows: [[7 * 3600, 9 * 3600, 600]] });
    assert.deepEqual(schedule.services.WK, ['1111100', '20260101', '20271231', [], ['20261225']]);
    assert.deepEqual(schedule.services.SAT, ['0000010', '20260101', '20271231', ['20261224'], []]);
    assert.equal(schedule.lastDay, '20271231');
  }
  const broken = path.join(DIR, 'abime.zip');
  fs.writeFileSync(broken, Buffer.from('ceci n’est pas une archive'));
  await assert.rejects(readFeed(broken, null, 'v'), /Archive GTFS illisible/);
  fs.writeFileSync(broken, zip(FEED.filter(([name]) => !name.endsWith('stop_times.txt'))));
  await assert.rejects(readFeed(broken, null, 'v'), /il manque stop_times\.txt/);
});

test('jours de service : midi moins douze heures, changements d’heure compris', () => {
  const local = (ms, zone) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(ms);
  for (const [date, zone] of [['20261101', 'America/Toronto'], ['20260308', 'America/Toronto'], ['20261202', 'America/Vancouver'], ['20261025', 'Europe/Paris'], ['20261004', 'Australia/Sydney'], ['20261202', 'Pacific/Kiritimati']]) {
    const start = serviceStart(date, zone);
    assert.equal(local(start + 12 * 3600e3, zone), `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}, 12:00`, `${date} ${zone}`);
  }
  // Le jour où l'heure recule, « 08:00:00 » est bien 8 h (et non 7 h).
  assert.equal(local(serviceStart('20261101', 'America/Toronto') + 8 * 3600e3, 'America/Toronto'), '2026-11-01, 08:00');
  assert.equal(local(serviceStart('20260308', 'America/Toronto') + 8 * 3600e3, 'America/Toronto'), '2026-03-08, 08:00');
  assert.equal(dayOf(at('2026-12-02T23:30:00'), 'America/Toronto'), '20261202');
  assert.equal(dayOf(at('2026-12-02T23:30:00'), 'Europe/Paris'), '20261203');
  const week = ['1111100', '20260101', '20271231', new Set(['20261226']), new Set(['20261225'])];
  assert.equal(runs(week, '20261202'), true);
  assert.equal(runs(week, '20261205'), false, 'un samedi');
  assert.equal(runs(week, '20261225'), false, 'retiré ce jour-là');
  assert.equal(runs(week, '20261226'), true, 'ajouté ce jour-là');
  assert.equal(runs(week, '20251231'), false, 'avant le début');
});

// --- Temps réel : un petit encodeur protobuf ---
const varint = (n) => { const out = []; let v = BigInt.asUintN(64, BigInt(n)); do { let b = Number(v & 0x7fn); v >>= 7n; if (v) b |= 0x80; out.push(b); } while (v); return Buffer.from(out); };
const field = (number, value) => (Buffer.isBuffer(value) || typeof value === 'string'
  ? Buffer.concat([varint(number * 8 + 2), varint(Buffer.byteLength(value)), Buffer.from(value)]) : Buffer.concat([varint(number * 8), varint(value)]));
const msg = (...fields) => Buffer.concat(fields);
const tripUpdate = (trip, date, { relation = 0, stops = [], delay = null } = {}) => field(2, msg(field(1, `e-${trip}`), field(3, msg(
  field(1, msg(field(1, trip), field(3, date), field(4, relation))),
  ...stops.map((s) => field(2, msg(...(s.seq ? [field(1, s.seq)] : []), ...(s.stop ? [field(4, s.stop)] : []), ...(s.skipped ? [field(5, 1)] : []),
    field(s.arrival ? 2 : 3, msg(...(s.delay !== undefined ? [field(1, s.delay)] : []), ...(s.time ? [field(2, Math.round(s.time / 1000))] : [])))))),
  ...(delay !== null ? [field(5, delay)] : [])))));
const feedMessage = (time, ...entities) => msg(field(1, msg(field(1, '2.0'), field(3, Math.round(time / 1000)))), field(2, msg(field(1, 'x'), field(4, msg(field(1, 'position'))))), ...entities);

test('temps réel : décodage protobuf, retards, annulations, arrêt sauté, retard qui se propage', () => {
  const now = at('2026-12-02T07:55:00');
  const bytes = feedMessage(now,
    tripUpdate('T1', '20261202', { stops: [{ seq: 1, delay: 120 }, { seq: 3, arrival: true, time: at('2026-12-02T08:25:00') }] }),
    tripUpdate('T7', '20261202', { relation: 3 }),
    tripUpdate('T2', '20261201', { stops: [{ stop: 'S1', delay: -60 }] }),
    tripUpdate('T3', '20261202', { delay: 300 }),
    tripUpdate('T9', '20261202', { stops: [{ seq: 1, skipped: true }] }));
  const { at: when, trips } = decodeTripUpdates(bytes);
  assert.equal(when, now);
  assert.equal(trips.get('T7')[0].canceled, true);
  assert.equal(trips.get('T2')[0].stops[0].delay, -60, 'un retard négatif (en avance), sur 10 octets');
  const scheduled = at('2026-12-02T08:00:00');
  assert.deepEqual(predict(trips, { trip: 'T1', stop: 'S1', seq: 1, date: '20261202', scheduled }), { at: scheduled + 120e3, delay: 120 });
  assert.deepEqual(predict(trips, { trip: 'T1', stop: 'S2', seq: 2, date: '20261202', scheduled: scheduled + 600e3 }), { at: scheduled + 720e3, delay: 120 }, 'le retard de l’arrêt d’avant');
  assert.deepEqual(predict(trips, { trip: 'T1', stop: 'S3', seq: 3, date: '20261202', scheduled: scheduled + 1200e3 }), { at: scheduled + 1500e3, delay: 300 });
  assert.equal(predict(trips, { trip: 'T1', stop: 'S1', seq: 1, date: '20261203', scheduled }), null, 'un autre jour de service');
  assert.deepEqual(predict(trips, { trip: 'T7', stop: 'S1', seq: 1, date: '20261202', scheduled }), { cancelled: true });
  assert.deepEqual(predict(trips, { trip: 'T9', stop: 'S1', seq: 1, date: '20261202', scheduled }), { cancelled: true });
  assert.deepEqual(predict(trips, { trip: 'T2', stop: 'S1', seq: 1, date: '20261201', scheduled }), { at: scheduled - 60e3, delay: -60 }, 'sans numéro d’arrêt : par son identifiant');
  assert.deepEqual(predict(trips, { trip: 'T3', stop: 'S1', seq: 1, date: '20261202', scheduled }), { at: scheduled + 300e3, delay: 300 }, 'le retard du trajet entier');
  assert.equal(predict(trips, { trip: 'T4', stop: 'P1', seq: 1, date: '20261202', scheduled }), null);
  assert.throws(() => decodeTripUpdates(Buffer.from([0x12, 0x50, 0x01])), /Temps réel illisible/);
});

test('prochains passages : fenêtre, lignes et directions, métro à fréquence, après minuit, fériés, filtre de lignes', async () => {
  const file = path.join(DIR, 'passages.zip');
  fs.writeFileSync(file, zip(FEED));
  const schedule = await readFeed(file, ['S1', 'S2', 'STA', 'S8'], 'v1');
  for (const s of Object.values(schedule.services)) { s[3] = new Set(s[3]); s[4] = new Set(s[4]); }
  const chosen = [{ id: 'a', stop: 'S1', name: '', routes: '' }, { id: 'b', stop: 'STA', name: 'Métro', routes: '' }, { id: 'c', stop: 'S2', name: '', routes: '' },
    { id: 'd', stop: 'S8', name: '', routes: '' }, { id: 'e', stop: 'S1', name: 'Seulement la X', routes: 'x' }];
  const [s1, station, s2, missing, onlyX] = upcoming(schedule, chosen, { now: at('2026-12-02T07:55:00'), minutes: 60 });
  assert.equal(s1.name, 'Sherbrooke / Saint-Denis');
  assert.equal(s1.code, '51001');
  assert.deepEqual(s1.lines.map((l) => [l.route, l.headsign, l.times.map((x) => hhmm(x.at))]),
    [['24', 'Est', ['08:00']], ['24', 'Est express', ['08:15']], ['X', 'Centre-ville, via "Saint-Denis"', ['08:45']]]);
  assert.equal(s1.lines[0].color, '009EE0');
  assert.deepEqual(station.lines.map((l) => [l.route, l.headsign, l.times.map((x) => hhmm(x.at))]), [['1', 'Angrignon', ['08:00', '08:10', '08:20', '08:30']]]);
  assert.equal(station.name, 'Métro', 'le nom donné dans les réglages');
  assert.deepEqual(s2.lines[0].times.map((x) => hhmm(x.at)), ['08:10']);
  assert.equal(missing.missing, true);
  assert.deepEqual(onlyX.lines.map((l) => l.route), ['X']);
  // Après minuit, le trajet de 25:10 du mercredi ; le samedi, la 51 ; le vendredi de Noël, rien en semaine ; le jeudi 24, l'horaire du samedi.
  assert.deepEqual(upcoming(schedule, chosen.slice(0, 1), { now: at('2026-12-03T01:00:00') })[0].lines.map((l) => hhmm(l.times[0].at)), ['01:10']);
  assert.deepEqual(upcoming(schedule, chosen.slice(0, 1), { now: at('2026-12-05T08:30:00') })[0].lines.map((l) => [l.route, hhmm(l.times[0].at)]), [['51', '09:00']]);
  assert.deepEqual(upcoming(schedule, chosen.slice(0, 1), { now: at('2026-12-25T07:55:00') })[0].lines, []);
  assert.deepEqual(upcoming(schedule, chosen.slice(0, 1), { now: at('2026-12-24T08:30:00') })[0].lines.map((l) => [l.route, hhmm(l.times[0].at)]), [['X', '08:45'], ['51', '09:00']]);
  // Un passage déjà parti n'est plus montré ; un autobus en retard, si.
  const { trips } = decodeTripUpdates(feedMessage(at('2026-12-02T08:05:00'), tripUpdate('T1', '20261202', { stops: [{ seq: 1, delay: 420 }] }), tripUpdate('T7', '20261202', { relation: 3 })));
  const late = upcoming(schedule, chosen.slice(0, 1), { now: at('2026-12-02T08:05:00'), updates: trips })[0];
  assert.deepEqual(late.lines.map((l) => [l.headsign, l.times[0]]), [
    ['Est', { at: at('2026-12-02T08:07:00'), scheduled: at('2026-12-02T08:00:00'), live: true, delay: 420 }],
    ['Est express', { at: at('2026-12-02T08:15:00'), cancelled: true }],
    ['Centre-ville, via "Saint-Denis"', { at: at('2026-12-02T08:45:00'), scheduled: at('2026-12-02T08:45:00') }]]);
});

async function serve(t, answer) {
  const asked = [];
  const server = http.createServer((q, r) => { asked.push({ url: q.url, headers: q.headers }); answer(q, r); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { base: `http://127.0.0.1:${server.address().port}`, asked };
}
async function until(get, test) {
  for (let i = 0; i < 300; i++) { const value = await get(); if (test(value)) return value; await pause(20); }
  throw new Error('trop long');
}

test('section : téléchargement, préparation en arrière-plan, recherche d’arrêts, temps réel avec sa clé, revérification sans retéléchargement', async (t) => {
  forgetTransit();
  const archive = zip(FEED);
  let live = feedMessage(at('2026-12-02T07:54:30'), tripUpdate('T1', '20261202', { stops: [{ seq: 1, delay: 180 }] }));
  const { base, asked } = await serve(t, (q, r) => {
    if (q.url === '/gtfs.zip') {
      if (q.headers['if-none-match'] === '"v1"') { r.writeHead(304); r.end(); return; }
      r.writeHead(200, { 'Content-Type': 'application/zip', ETag: '"v1"' }); r.end(archive); return;
    }
    if (q.url === '/rt' && q.headers['x-cle'] === 'secret') { r.writeHead(200, { 'Content-Type': 'application/x-protobuf' }); r.end(live); return; }
    r.writeHead(q.url === '/rt' ? 401 : 404); r.end();
  });
  const options = { agency: 'custom', gtfsURL: `${base}/gtfs.zip`, realtimeURL: `${base}/rt`, realtimeHeader: 'X-Cle', realtimeKey: '', minutes: 60,
    stops: [{ id: 'a', stop: 'S1', name: '', routes: '', enabled: true }, { id: 'b', stop: 'S2', name: '', routes: '', enabled: false }] };
  const now = at('2026-12-02T07:55:00');
  assert.deepEqual((await fetchTransit(options, { now })).transit, { agency: '', minutes: 60, preparing: true });
  const found = await until(() => searchStops(options, 'sherbrooke'), (x) => x.state === 'ready');
  assert.equal(found.agency, 'Société d’essai');
  assert.deepEqual(found.stops.map((s) => s.code), ['51002', '51001']);
  assert.deepEqual(found.stops[1].lines.map((l) => `${l.route} ${l.headsign}`), ['24 Est', '24 Est express', '24 Ouest', '51 Ouest', 'X Centre-ville, via "Saint-Denis"']);
  assert.deepEqual(searchStops(options, '51004').stops.map((s) => s.name), ['Place, des Arts'], 'par le numéro affiché à l’arrêt');
  assert.deepEqual(searchStops(options, 'berri uqam').stops.map((s) => [s.name, s.station]), [['Berri-UQAM direction Angrignon', false], ['Station Berri-UQAM', true]]);
  assert.deepEqual(searchStops(options, '').stops, []);

  // Sans clé, l'horaire seulement ; la clé n'est jamais montrée.
  const plain = await until(() => fetchTransit(options, { now }), (x) => !x.transit.preparing);
  assert.equal(plain.transit.agency, 'Société d’essai');
  assert.equal(plain.transit.live, false);
  assert.deepEqual(plain.transit.stops.map((s) => s.id), ['a'], 'un arrêt mis de côté');
  assert.deepEqual(plain.transit.stops[0].lines[0].times[0], { at: at('2026-12-02T08:00:00'), scheduled: at('2026-12-02T08:00:00') });
  assert.equal(asked.filter((x) => x.url === '/rt').length, 0, 'pas de temps réel sans clé, quand il en faut une');
  const withKey = await fetchTransit({ ...options, realtimeKey: 'secret' }, { now });
  assert.equal(withKey.transit.live, true);
  assert.deepEqual(withKey.transit.stops[0].lines[0].times[0], { at: at('2026-12-02T08:03:00'), scheduled: at('2026-12-02T08:00:00'), live: true, delay: 180 });
  assert.equal(asked.find((x) => x.url === '/rt').headers['x-cle'], 'secret');
  assert.ok(!JSON.stringify(withKey).includes('secret'));
  // Mauvaise clé : l'horaire reste, avec un mot sur le temps réel. Des prédictions trop vieilles : de même.
  const refused = await fetchTransit({ ...options, realtimeKey: 'autre' }, { now });
  assert.equal(refused.transit.live, false);
  assert.match(refused.sourceErrors.realtime, /401/);
  forgetTransit();
  live = feedMessage(at('2026-12-02T07:20:00'));
  const stale = await until(() => fetchTransit({ ...options, realtimeKey: 'secret' }, { now }), (x) => !x.transit.preparing);
  assert.match(stale.sourceErrors.realtime, /35 min/);
  // Le lendemain, l'archive est revérifiée : elle n'a pas changé (304), rien n'est retéléchargé ni relu.
  const zips = () => asked.filter((x) => x.url === '/gtfs.zip').length;
  const before = zips();
  await fetchTransit(options, { now: Date.now() + 2 * 864e5 });
  await until(() => asked.filter((x) => x.url === '/gtfs.zip').length, (n) => n > before);
  assert.equal(asked.at(-1).headers['if-none-match'], '"v1"');
  // Une adresse qui ne mène à rien : l'erreur est dite, et la carte n'attend pas.
  const lost = { ...options, gtfsURL: `${base}/absent.zip` };
  await fetchTransit(lost, { now });
  const failed = await until(() => searchStops(lost, 'x'), (x) => x.state !== 'preparing');
  assert.deepEqual(failed, { state: 'failed', error: 'Erreur HTTP 404' });
  await assert.rejects(fetchTransit(lost, { now }), /Erreur HTTP 404/);
});

test('ménage : les horaires que plus aucune section n’utilise, après un jour', async (t) => {
  forgetTransit();
  const { base } = await serve(t, (q, r) => { r.writeHead(200); r.end(zip(FEED)); });
  const options = { agency: 'custom', gtfsURL: `${base}/garde.zip`, stops: [{ id: 'a', stop: 'S1', enabled: true }], minutes: 60 };
  const folder = path.join(DIR, 'transit'), others = new Set(fs.readdirSync(folder));
  await until(() => fetchTransit(options, { now: at('2026-12-02T07:55:00') }), (x) => !x.transit.preparing && x.transit.stops);
  const mine = fs.readdirSync(folder).filter((x) => !others.has(x));
  assert.deepEqual(mine.map((x) => x.slice(20).replace(/-s-\w+/, '-s-')).sort(), ['-index.json', '-s-.json', '.json', '.zip']);
  for (const name of others) fs.utimesSync(path.join(folder, name), new Date(Date.now() - 3 * 864e5), new Date(Date.now() - 3 * 864e5));
  const old = path.join(folder, `${'0'.repeat(20)}.zip`), oldPart = path.join(folder, `${'1'.repeat(20)}.zip.part`);
  for (const file of [old, oldPart]) { fs.writeFileSync(file, 'x'); fs.utimesSync(file, new Date(Date.now() - 3 * 864e5), new Date(Date.now() - 3 * 864e5)); }
  const young = path.join(folder, `${'2'.repeat(20)}.zip`);
  fs.writeFileSync(young, 'x');
  for (const name of mine) fs.utimesSync(path.join(folder, name), new Date(Date.now() - 3 * 864e5), new Date(Date.now() - 3 * 864e5));
  pruneTransit([options]);
  const left = fs.readdirSync(folder);
  assert.ok(!left.includes(path.basename(old)) && !left.includes(path.basename(oldPart)));
  assert.ok(left.includes(path.basename(young)), 'moins d’un jour : peut-être une section en cours de réglage');
  assert.deepEqual(left.filter((x) => !mine.includes(x)), [path.basename(young)], 'ce qui ne sert plus à personne est parti');
  for (const name of mine) assert.ok(left.includes(name), name);
  // Les arrêts ont changé : l'horaire des anciens s'en va ; la section disparue : tout s'en va.
  pruneTransit([{ ...options, stops: [{ id: 'b', stop: 'S2', enabled: true }] }]);
  assert.ok(!fs.readdirSync(folder).some((x) => x.includes('-s-')));
  pruneTransit([]);
  assert.deepEqual(fs.readdirSync(folder), [path.basename(young)]);
});

test('réglages : société, arrêts, clé masquée et liée à l’adresse du temps réel', () => {
  assert.equal(KINDS.transit.icon, 'tram.fill');
  const s = normalize({ pages: [{ id: 'p', name: 'Accueil' }], sections: [{ ...template('transit'), id: 'T' }] }).sections.find((x) => x.id === 'T');
  assert.deepEqual(s.transit, { agency: 'stm', gtfsURL: '', realtimeURL: '', realtimeHeader: '', realtimeKey: '', stops: [], minutes: 60 });
  const messy = normalize({ sections: [{ ...newSection('transit'), id: 'M', transit: { agency: 'inconnue', realtimeHeader: 'X Cle: oups', minutes: 45, realtimeKey: 7,
    stops: [...Array(12)].map((_, i) => ({ stop: `S${i}`, enabled: i !== 1 })).concat(['x', null]) } }] }).sections.find((x) => x.id === 'M').transit;
  assert.equal(messy.agency, 'stm');
  assert.equal(messy.realtimeHeader, '');
  assert.equal(messy.minutes, 60);
  assert.equal(messy.realtimeKey, '7');
  assert.equal(messy.stops.length, LIMITS.stops);
  assert.equal(messy.stops[1].enabled, false);
  assert.ok(messy.stops.every((x) => x.id && x.routes === ''));
  assert.deepEqual(transitSource({ agency: 'stm', gtfsURL: 'https://ailleurs.example/x.zip' }).gtfs, TRANSIT_AGENCIES[0][2], 'une société connue garde ses adresses');
  assert.deepEqual(transitSource({ agency: 'custom', gtfsURL: ' https://exemple.org/gtfs.zip ', realtimeURL: 'https://exemple.org/rt?cle={key}' }),
    { id: 'custom', name: '', gtfs: 'https://exemple.org/gtfs.zip', realtime: 'https://exemple.org/rt?cle={key}', header: '', keys: '' });
  assert.equal(transitNeedsKey(transitSource({ agency: 'stm' })), true);
  assert.equal(transitNeedsKey(transitSource({ agency: 'rtc' })), false);
  assert.equal(transitNeedsKey(transitSource({ agency: 'translink' })), true);
  for (const [id, name, gtfs, realtime] of TRANSIT_AGENCIES) {
    assert.ok(id && name);
    for (const url of [gtfs, realtime].filter(Boolean)) assert.match(url, /^https:\/\//);
  }
  // La clé : masquée pour la page, remise à l'enregistrement, et liée à l'adresse du temps réel de la société.
  const config = normalize({ sections: [{ ...newSection('transit'), id: 'K', transit: { agency: 'stm', realtimeKey: 'cle-stm', stops: [{ stop: 'S1' }] } }] });
  const shown = redact(config);
  assert.notEqual(shown.sections.find((x) => x.id === 'K').transit.realtimeKey, 'cle-stm');
  const back = restoreSecrets(structuredClone(shown), config);
  assert.equal(back.sections.find((x) => x.id === 'K').transit.realtimeKey, 'cle-stm');
  assert.deepEqual(addressedSecrets(config.sections.find((x) => x.id === 'K')), [['cle-stm', TRANSIT_AGENCIES[0][3], 'realtime']]);
  assert.deepEqual(addressedSecrets(normalize({ sections: [{ ...newSection('transit'), id: 'R', transit: { agency: 'rtc', realtimeKey: 'x' } }] }).sections.find((x) => x.id === 'R')), []);
  // Ce qui demande de recharger : la société, la clé, les arrêts ; pas leur nom.
  const sign = (change) => { const c = structuredClone(config.sections.find((x) => x.id === 'K')); change(c.transit); return fetchSignature(c, 'metric'); };
  const base = sign(() => {});
  assert.notEqual(sign((o) => { o.agency = 'rtc'; }), base);
  assert.notEqual(sign((o) => { o.stops[0].stop = 'S2'; }), base);
  assert.notEqual(sign((o) => { o.minutes = 90; }), base);
  assert.equal(sign((o) => { o.stops[0].name = 'Chez moi'; }), base);
  assert.equal(sign((o) => { o.gtfsURL = 'https://autre.example/x.zip'; }), base, 'une société connue ne lit pas ces adresses');
});

test('une archive démesurée s’arrête à une borne claire, sans remplir la mémoire', async () => {
  const many = `route_id,agency_id,route_short_name,route_long_name,route_type\n${Array.from({ length: 100001 }, (_, i) => `R${i},A,${i},Ligne ${i},3`).join('\n')}\n`;
  const file = path.join(DIR, 'demesuree.zip');
  fs.writeFileSync(file, zip(FEED.map(([name, content]) => [name, name.endsWith('routes.txt') ? many : content])));
  await assert.rejects(readFeed(file, null, 'v1'), /Horaire GTFS trop volumineux/);
  assert.equal((await readFeed(path.join(DIR, 'essai-false.zip'), null, 'v1')).routes.length, 4, 'un horaire ordinaire se lit toujours');
});
