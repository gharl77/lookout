// Météo aux rendez-vous (lib/eventweather.js) : le temps prévu au lieu et à l'heure d'un rendez-vous.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withWeather } from '../lib/eventweather.js';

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
  const [a] = await withWeather([event()], {}, NOW);
  assert.deepEqual(a.weather, { code: 61, temp: 3, rain: 70 });
});

test('les rendez-vous d’un même lieu partagent une seule prévision ; les autres n’en ont pas', async () => {
  const seen = [];
  fakeServices(seen);
  const list = await withWeather([event({ id: 'a', location: 'Cabinet, Gatineau, QC' }), event({ id: 'b', start: NOW + 5 * HOUR, end: NOW + 6 * HOUR, location: 'Cabinet, Gatineau, QC' }),
    event({ id: 'c', allDay: true }), event({ id: 'd', location: '' }), event({ id: 'e', location: 'https://meet.example.com/abc' }), event({ id: 'f', start: NOW + 5 * 24 * HOUR, end: NOW + 5 * 24 * HOUR + HOUR })], {}, NOW);
  assert.deepEqual(list.map((e) => Boolean(e.weather)), [true, true, false, false, false, false]);
  assert.equal(seen.filter((host) => host.startsWith('api.open-meteo')).length, 1);
});

test('un lieu introuvable ou un service muet laisse le rendez-vous sans météo', async () => {
  globalThis.fetch = async () => { throw new Error('réseau coupé'); };
  const [a] = await withWeather([event({ location: 'Quelque part, Ailleurs, XX' })], {}, NOW);
  assert.equal(a.weather, undefined);
});
