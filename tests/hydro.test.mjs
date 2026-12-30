// Hydro-Québec : tri autour d'une adresse, zones touchées, heures du Québec, notifications.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { kilometers, outagesNear, plannedNear, zonesOf, within, unzipFirst, fetchHydro } from '../lib/hydro.js';
import { hydroEvents } from '../lib/notify.js';
import { newSection, normalize, seedSection, defaultConfig } from '../public/shared.js';

const HERE = { latitude: 46.8, longitude: -71.2 };
const square = (lon, lat, half) => [[lon - half, lat - half], [lon + half, lat - half], [lon + half, lat + half], [lon - half, lat + half], [lon - half, lat - half]];
const outage = (lon, lat, extra = {}) => [extra.clients ?? 10, extra.start ?? '2026-12-01 12:31:56', extra.end ?? '', extra.kind ?? 'P', `[${lon}, ${lat}]`, extra.state ?? 'L', '5', extra.cause ?? '51', '1445', ''];

test('distance et zone : un point dans un contour', () => {
  assert.equal(Math.round(kilometers({ latitude: 45.508, longitude: -73.554 }, { latitude: 46.813, longitude: -71.208 })), 232);
  assert.equal(within(HERE, square(-71.2, 46.8, 0.01)), true);
  assert.equal(within(HERE, square(-71.3, 46.8, 0.01)), false);
  // Un contour en « U » : le creux n'en fait pas partie.
  const u = [[0, 0], [3, 0], [3, 3], [2, 3], [2, 1], [1, 1], [1, 3], [0, 3], [0, 0]];
  assert.deepEqual([[0.5, 2], [1.5, 2], [2.5, 2], [1.5, 0.5]].map(([longitude, latitude]) => within({ longitude, latitude }, u)), [true, false, true, true]);
});

test('zones d’un KMZ : l’archive, puis ses contours par centre', () => {
  const kml = '<kml><Document><Placemark id="a"><ExtendedData><Data name="centroid"><value>-71.2,46.8</value></Data></ExtendedData><Polygon><outerBoundaryIs><LinearRing><coordinates>-71.21,46.79,0.0 -71.19,46.79,0.0 -71.19,46.81,0.0 -71.21,46.81,0.0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark><Placemark><value>illisible</value></Placemark></Document></kml>';
  const data = deflateRawSync(Buffer.from(kml)), name = Buffer.from('doc.kml');
  // Tailles absentes de l'en-tête local, comme les écrivent les serveurs qui produisent l'archive au fil de l'eau.
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 6); local.writeUInt16LE(8, 8); local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(data.length, 20); central.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt32LE(30 + name.length + data.length, 16);
  const zip = Buffer.concat([local, name, data, central, name, end]);
  assert.equal(unzipFirst(zip).toString(), kml);
  const zones = zonesOf(kml);
  assert.deepEqual([...zones.keys()], ['-71.2,46.8']);
  assert.equal(within(HERE, zones.get('-71.2,46.8')[0]), true);
  assert.throws(() => unzipFirst(Buffer.from('pas une archive')));
});

test('pannes : dans le rayon ou sur l’adresse, la sienne d’abord, à l’heure du Québec', () => {
  const list = { rows: [outage(-71.21, 46.8, { clients: 3 }), outage(-71.6, 46.8), outage(-71.25, 46.8, { clients: 900, kind: 'I', state: 'N', cause: '61', end: '2026-12-01 16:00:00' }), outage(-71.9, 46.8, { clients: 4000 }), outage('x', 'y')],
    zones: new Map([['-71.9,46.8', [square(-71.5, 46.8, 0.4)]]]) };
  const found = outagesNear(list, HERE, 5);
  assert.deepEqual(found.map((x) => [x.clients, x.inside, x.km, x.planned, x.state, x.cause]), [[4000, true, 53.3, false, 'L', 'trees'], [3, false, 0.8, false, 'L', 'trees'], [900, false, 3.8, true, null, null]]);
  assert.equal(found[1].start, Date.UTC(2026, 11, 1, 17, 31, 56));   // heure de l'Est, l'hiver
  assert.equal(found[1].end, null);
  assert.equal(outagesNear({ rows: [outage(-71.2, 46.8, { start: '2026-07-01 08:00:00' })], zones: new Map() }, HERE, 1)[0].start, Date.UTC(2026, 6, 1, 12));   // l'été
});

test('interruptions planifiées : à venir seulement, avec leur date de remise', () => {
  const row = (start, end, later, state = 'N') => [22, '132632', '2026-11-27 08:00:00', '2026-11-27 11:00:00', start, end, later, later, '', '', '61', '10', '', '22040', state, '[-71.21, 46.8]'];
  const now = Date.UTC(2026, 11, 2, 12), list = plannedNear({ rows: [row('2026-12-05 08:00:00', '2026-12-05 11:00:00', '2026-12-09 08:00:00'), row('2026-12-04 08:00:00', '2026-12-04 11:00:00', '2026-12-04 08:00:00', 'R'), row('2026-12-01 08:00:00', '2026-12-01 11:00:00', ''), row('', '', '')], zones: new Map() }, HERE, 5, now);
  assert.deepEqual(list.map((x) => [new Date(x.start).toISOString().slice(0, 16), x.postponed, x.later && new Date(x.later).toISOString().slice(0, 10)]), [['2026-12-04T13:00', true, null], ['2026-12-05T13:00', false, '2026-12-09']]);
});

const section = (extra = {}) => { const s = newSection('hydro'); Object.assign(s.hydro, { locationName: 'Québec', latitude: 46.8, longitude: -71.2, precise: true, offer: 'CPC-D', notifyOutage: true, notifyPlanned: true, notifyPeak: true, ...extra }); return s; };
const NOW = Date.UTC(2026, 11, 2, 15), out = (id, extra = {}) => ({ id, clients: 52, start: NOW - 3600e3, end: NOW + 3600e3, planned: false, km: 1.2, inside: false, ...extra });
const payload = (outages, planned = [], peaks = []) => ({ hydro: { outages, planned, peaks } });

test('notifications : une panne nouvelle, puis le retour du courant chez soi', () => {
  const s = section(), memory = {}, told = new Map(), tell = (p, extra) => hydroEvents(s, p, memory, told, { now: NOW, ...extra });
  assert.deepEqual(tell(payload([out('ancienne')])), [], 'déjà là quand on commence à regarder');
  const [first] = tell(payload([out('ancienne'), out('b', { inside: true })]));
  assert.match(`${first.title} | ${first.body}`, /^Panne à votre adresse \| 52 clients touchés · rétablissement prévu/);
  assert.deepEqual(tell(payload([out('b', { inside: true })])), [], 'ni répétée, ni la fin de celle des autres');
  assert.deepEqual(tell(payload([out('c', { inside: true })])).map((x) => x.title), ['Panne à votre adresse'], 'le numéro change, la zone est toujours touchée : le courant n’est pas revenu');
  assert.deepEqual(tell(payload([])).map((x) => x.title), ['Courant rétabli']);
  assert.deepEqual(tell(payload([out('d'), out('e')])).map((x) => x.title), ['2 pannes près de chez vous']);
  assert.deepEqual(tell({ error: 'panne', hydro: null }), []);
});

test('notifications : pendant les heures calmes rien, ensuite ce qui est encore vrai', () => {
  const s = section(), memory = {}, told = new Map(), tell = (p, quiet) => hydroEvents(s, p, memory, told, { now: NOW, quiet });
  tell(payload([]), false);
  assert.deepEqual(tell(payload([out('a'), out('b')]), true), []);
  assert.deepEqual(tell(payload([out('b')]), false).map((x) => x.title), ['Panne à 1,2 km']);
});

test('notifications : événements de pointe et interruptions planifiées, une seule fois chacun', () => {
  const s = section(), memory = {}, told = new Map(), peak = { start: NOW + 20 * 3600e3, end: NOW + 24 * 3600e3 }, plan = { id: 'p1', clients: 5, start: NOW + 48 * 3600e3, end: NOW + 52 * 3600e3, km: 2, inside: false };
  const tell = () => hydroEvents(s, payload([], [plan], [{ start: NOW - 3600e3, end: NOW + 3600e3 }, peak]), memory, told, { now: NOW });
  assert.deepEqual(tell().map((x) => x.title), ['Interruption planifiée à 2 km', 'Événement de pointe']);
  assert.deepEqual(tell(), []);
  assert.deepEqual(hydroEvents(section({ notifyPeak: false, notifyPlanned: false }), payload([], [plan], [peak]), {}, new Map(), { now: NOW }), []);
});

test('réglages : valeurs ramenées à ce qui est permis, lieu repris de la météo', () => {
  const clean = (hydro) => normalize({ sections: [{ ...newSection('hydro'), hydro }] }).sections[0].hydro;
  assert.deepEqual(clean({ latitude: '46', longitude: -71, radius: 7, offer: 'XX', notifyPeak: 'oui' }), { locationName: '', latitude: null, longitude: null, precise: false, radius: 5, showOutages: true, showPlanned: true, offer: '', notifyOutage: false, notifyPlanned: false, notifyPeak: false });
  const config = normalize(defaultConfig()), s = seedSection(newSection('hydro'), config), weather = config.sections.find((x) => x.kind === 'weather').weather;
  assert.deepEqual([s.hydro.locationName, s.hydro.latitude, s.hydro.precise], [weather.locationName, weather.latitude, false]);
  assert.equal(seedSection(newSection('feed'), config).hydro, undefined);
});

test('contours des pannes non reçus une fois : redemandés au passage suivant, pas oubliés jusqu’à la prochaine version', async (t) => {
  const kml = '<kml><Document><Placemark id="a"><ExtendedData><Data name="centroid"><value>-71.9,46.8</value></Data></ExtendedData><Polygon><outerBoundaryIs><LinearRing><coordinates>-72.3,46.4,0.0 -71.1,46.4,0.0 -71.1,47.2,0.0 -72.3,47.2,0.0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>';
  const data = deflateRawSync(Buffer.from(kml)), name = Buffer.from('doc.kml');
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 6); local.writeUInt16LE(8, 8); local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(data.length, 20); central.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt32LE(30 + name.length + data.length, 16);
  const zip = Buffer.concat([local, name, data, central, name, end]), real = globalThis.fetch;
  let down = true;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (/bisversion\.json/.test(url)) return new Response('"20261230120000"', { status: 200 });
    if (/bismarkers/.test(url)) return new Response(JSON.stringify({ pannes: [outage(-71.9, 46.8, { clients: 4000 })] }), { status: 200 });
    if (/bispoly/.test(url)) return down ? new Response('', { status: 503 }) : new Response(zip, { status: 200 });
    return new Response('', { status: 404 });
  };
  const options = { ...HERE, radius: 5, showPlanned: false };
  assert.deepEqual((await fetchHydro(options)).hydro.outages, [], 'sans contours, la panne dont le centre est loin ne se voit pas');
  down = false;
  assert.deepEqual((await fetchHydro(options)).hydro.outages.map((x) => [x.clients, x.inside]), [[4000, true]]);
});
