// Météo aux rendez-vous (lib/eventweather.js) : le temps prévu au lieu et à l'heure d'un rendez-vous.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withWeather } from '../lib/eventweather.js';
import { startLookout } from './fixtures/serveur.mjs';

const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; });

const NOW = Date.parse('2026-12-16T15:00:00Z'), HOUR = 3600e3;
const event = (over) => ({ id: 'e', title: 'Dentiste', allDay: false, start: NOW + 3 * HOUR, end: NOW + 4 * HOUR, location: 'Clinique, Trois-Rivières, QC', ...over });
function fakeServices(seen) {
  globalThis.fetch = async (url) => {
    const u = new URL(String(url));
    seen.push(u.host);
    const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    if (u.host.startsWith('geocoding-api')) return json({ results: [/Gatineau/.test(u.searchParams.get('name')) ? { id: 2, name: 'Gatineau', admin1: 'Québec', country: 'Canada', latitude: 45.47, longitude: -75.7 } : { id: 1, name: 'Trois-Rivières', admin1: 'Québec', country: 'Canada', latitude: 46.34, longitude: -72.54 }] });
    const times = Array.from({ length: 48 }, (_, i) => Math.floor(NOW / 1000 / 3600) * 3600 + i * 3600);
    return json({ hourly: { time: times, temperature_2m: times.map((_, i) => i), weather_code: times.map(() => 61), precipitation_probability: times.map(() => 70) } });
  };
}

test('un rendez-vous avec un lieu reçoit le temps prévu à son heure', async () => {
  const seen = [];
  fakeServices(seen);
  const a = event();
  assert.deepEqual(await withWeather([a], {}, NOW), {});
  assert.deepEqual(a.weather, { code: 61, temp: 3, rain: 70 });
});

test('les rendez-vous d’un même lieu partagent une seule prévision ; les autres n’en ont pas', async () => {
  const seen = [];
  fakeServices(seen);
  const list = [event({ id: 'a', location: 'Cabinet, Gatineau, QC' }), event({ id: 'b', start: NOW + 5 * HOUR, end: NOW + 6 * HOUR, location: 'Cabinet, Gatineau, QC' }),
    event({ id: 'c', allDay: true }), event({ id: 'd', location: '' }), event({ id: 'e', location: 'https://meet.example.com/abc' }), event({ id: 'f', start: NOW + 5 * 24 * HOUR, end: NOW + 5 * 24 * HOUR + HOUR })];
  await withWeather(list, {}, NOW);
  assert.deepEqual(list.map((e) => Boolean(e.weather)), [true, true, false, false, false, false]);
  assert.equal(seen.filter((host) => host.startsWith('api.open-meteo')).length, 1);
});

test('un lieu introuvable ou un service muet laisse le rendez-vous sans météo', async () => {
  globalThis.fetch = async () => { throw new Error('réseau coupé'); };
  const a = event({ location: 'Quelque part, Ailleurs, XX' });
  await withWeather([a], {}, NOW);
  assert.equal(a.weather, undefined);
});

test('un service lent ne retient pas l’agenda : la météo se pose ensuite sur les mêmes rendez-vous', async () => {
  fakeServices([]);
  const quick = globalThis.fetch;
  globalThis.fetch = async (...args) => { await new Promise((resolve) => setTimeout(resolve, 120)); return quick(...args); };
  const a = event({ location: 'Hôpital, Shawinigan, QC' }), started = Date.now();
  const { later } = await withWeather([a], { wait: 30 }, NOW);
  assert.ok(Date.now() - started < 110, 'on n’attend pas la réponse');
  assert.equal(a.weather, undefined);
  assert.ok(later instanceof Promise);
  await later;
  assert.equal(a.weather.code, 61);
});

test('sur le serveur : l’agenda répond sans attendre, se dit à compléter, puis rend la météo', async (t) => {
  // Les services de lieux et de météo du serveur sont remplacés dans son processus, et répondent en une seconde.
  const preload = `const real = globalThis.fetch; globalThis.fetch = async (url, options) => { const u = new URL(String(url.url ?? url));
    if (!/open-meteo|nominatim/.test(u.host)) return real(url, options);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const hour = Math.floor(Date.now() / 3600e3) * 3600, times = Array.from({ length: 48 }, (_, i) => hour + i * 3600);
    return new Response(JSON.stringify(u.host.startsWith('geocoding') ? { results: [{ id: 1, name: 'Trois-Rivières', admin1: 'Québec', country: 'Canada', latitude: 46.34, longitude: -72.54 }] }
      : { hourly: { time: times, temperature_2m: times.map(() => 4), weather_code: times.map(() => 61), precipitation_probability: times.map(() => 80) } }), { headers: { 'content-type': 'application/json' } }); };`;
  const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, ''), start = Date.now() + 2 * HOUR;
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:1', `DTSTART:${stamp(start)}`, `DTEND:${stamp(start + HOUR)}`, 'SUMMARY:Dentiste', 'LOCATION:Clinique\\, Trois-Rivières', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  const { ask, fakePort } = await startLookout(t, { answer: (req) => (req.url === '/agenda.ics' ? { type: 'text/calendar', body: ics } : null), env: { NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(preload)}` } });
  const config = (await ask('/api/config')).body, page = config.pages[0].id;
  await ask('/api/config?replace=1', { method: 'PUT', body: { ...config, sections: [{ id: 'agenda', kind: 'calendar', title: 'Agenda', page, colorHex: '#336699', calendar: { weather: true, calendars: [{ id: 'c', name: 'Essai', type: 'ics', url: `http://127.0.0.1:${fakePort}/agenda.ics`, enabled: true }] } }] } });
  const first = (await ask('/api/section/agenda')).body;
  assert.equal(first.events?.[0]?.title, 'Dentiste', JSON.stringify(first).slice(0, 300));
  assert.equal(first.refreshing, true);
  assert.ok(first.nextUpdateAt - Date.now() < 10e3);
  assert.equal(first.events[0].weather, undefined);
  assert.ok(!('later' in first));
  let next;
  for (let i = 0; i < 50; i++) { next = (await ask('/api/section/agenda')).body; if (!next.refreshing) break; await new Promise((resolve) => setTimeout(resolve, 100)); }
  assert.deepEqual(next.events[0].weather, { code: 61, temp: 4, rain: 80 });
  assert.equal(next.updatedAt, first.updatedAt, 'l’agenda n’a pas été redemandé');
});
