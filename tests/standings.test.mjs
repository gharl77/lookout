// Classements et statistiques : configuration de la section.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, template, fetchSignature } from '../public/shared.js';
import { fetchStandings, gameBetween, GAME_MS } from '../lib/standings.js';

test('une section de classements incomplète est complétée', () => {
  const s = normalize({ sections: [{ kind: 'standings', standings: { leagues: [{ name: 'LNH', path: 'hockey/nhl' }], grouping: 'fantaisie' } }] }).sections[0];
  assert.equal(s.standings.grouping, 'conference');
  assert.deepEqual(s.standings.leagues[0].teams, []);
  assert.equal(s.standings.leagues[0].provider, 'espn');
  assert.ok(s.standings.leagues[0].id);
  assert.equal(s.refreshMinutes, 60);
});

test('changer une ligue, le regroupement ou le nombre de meneurs redemande les données', () => {
  const s = template('standings'), before = fetchSignature(s, 'metric');
  s.standings.grouping = 'division';
  const grouped = fetchSignature(s, 'metric');
  assert.notEqual(grouped, before);
  s.maxItems = 3;
  assert.notEqual(fetchSignature(s, 'metric'), grouped);
  s.standings.onlyMine = true;   // affichage seulement : rien à retélécharger
  s.maxItems = 5;
  s.standings.grouping = 'conference';
  assert.equal(fetchSignature(s, 'metric'), before);
});

test('sans ligue active, ou avec une ligue API-Sports seule, le message est clair', async () => {
  await assert.rejects(fetchStandings({ leagues: [] }), /Aucune ligue active/);
  await assert.rejects(fetchStandings({ leagues: [{ id: 'a', name: 'X', path: 'hockey/1', provider: 'apisports', enabled: true, teams: [] }] }), /API-Sports/);
});

test('un match commencé reste dans la période jusqu’à sa fin, comme un rendez-vous', () => {
  const now = Date.parse('2026-12-30T00:05:00Z'), week = now + 7 * 864e5;
  assert.equal(gameBetween({ date: now - 5 * 60e3 }, now, week), true, 'commencé il y a cinq minutes');
  assert.equal(gameBetween({ date: now - GAME_MS - 60e3 }, now, week), false, 'fini');
  assert.equal(gameBetween({ date: now + 3600e3 }, now, week), true);
  assert.equal(gameBetween({ date: week + 60e3 }, now, week), false, 'après la période');
  assert.equal(gameBetween({ date: now + 3600e3, off: true }, now, week), false, 'remis');
  assert.equal(gameBetween({ date: null }, now, week), false);
});

test('calendrier venu de Home Assistant : son empreinte suit l’adresse et le jeton de la section désignée', () => {
  const config = normalize({ sections: [{ id: 'maison', kind: 'hass', title: 'Maison', hass: { url: 'http://ha.test:8123', token: 'jeton-a' } },
    { id: 'agenda', kind: 'calendar', title: 'Agenda', calendar: { calendars: [{ id: 'c1', name: 'Famille', type: 'hass', home: 'maison', enabled: true }] } }] });
  const [home, agenda] = config.sections, moved = [{ ...home, hass: { ...home.hass, url: 'http://autre.test:8123' } }, agenda], rekeyed = [{ ...home, hass: { ...home.hass, token: 'jeton-b' } }, agenda];
  const same = fetchSignature(agenda, 'metric', config.sections);
  assert.equal(fetchSignature(agenda, 'metric', structuredClone(config.sections)), same);
  assert.notEqual(fetchSignature(agenda, 'metric', moved), same, 'autre maison : autres rendez-vous');
  assert.notEqual(fetchSignature(agenda, 'metric', rekeyed), same);
});
