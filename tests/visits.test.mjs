// Repères « Nouveau depuis votre dernière visite » : un par page, sur l'appareil.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AWAY, readMarks, sinceFor, arrive, leave, prune } from '../public/visits.js';

const MIN = 60e3, T = Date.UTC(2026, 11, 4, 13);

test('une page jamais vue garde ses nouveaux articles quand on revient dans Lookout après une absence', () => {
  const marks = readMarks(null, {}, T);
  arrive(marks, 'accueil', T);
  leave(marks, 'accueil', T + 5 * MIN);   // Lookout fermé
  assert.equal(arrive(marks, 'accueil', T + 65 * MIN), true);
  assert.equal(sinceFor(marks, 'accueil', T + 65 * MIN, true), T + 5 * MIN);
  // « Techno » n'a pas été ouverte : son repère n'a pas bougé, ses articles arrivés entre-temps comptent encore.
  assert.equal(sinceFor(marks, 'techno', T + 65 * MIN, false), T);
});

test('un aller-retour de moins de dix minutes n’efface pas les « Nouveau » de la page', () => {
  const marks = readMarks(null, {}, T);
  arrive(marks, 'techno', T);
  leave(marks, 'techno', T + 2 * MIN);
  assert.equal(sinceFor(marks, 'techno', T + 9 * MIN, false), T, 'l’onglet annonce ce que la page montrerait');
  assert.equal(arrive(marks, 'techno', T + 9 * MIN), false);
  assert.equal(sinceFor(marks, 'techno', T + 9 * MIN, true), T);
});

test('une page quittée depuis dix minutes ne compte plus que ce qui est arrivé depuis, onglet et page d’accord', () => {
  const marks = readMarks(null, {}, T);
  arrive(marks, 'techno', T);
  leave(marks, 'techno', T + 2 * MIN);
  const later = T + 2 * MIN + AWAY;
  assert.equal(sinceFor(marks, 'techno', later, false), T + 2 * MIN, 'l’onglet, page non affichée');
  assert.equal(arrive(marks, 'techno', later), true);
  assert.equal(sinceFor(marks, 'techno', later, true), T + 2 * MIN, 'la page, une fois ouverte');
  // Pendant qu'on la regarde, le repère ne bouge plus.
  assert.equal(sinceFor(marks, 'techno', later + 3 * AWAY, true), T + 2 * MIN);
});

test('l’ancien repère unique devient celui de chaque page, et la page affichée au départ reprend l’heure du départ', () => {
  const marks = readMarks(null, { newSince: String(T), leftAt: String(T + 30 * MIN), page: 'accueil' }, T + 90 * MIN);
  assert.equal(marks.base, T);
  assert.equal(arrive(marks, 'accueil', T + 90 * MIN), true);
  assert.equal(sinceFor(marks, 'accueil', T + 90 * MIN, true), T + 30 * MIN);
  assert.equal(sinceFor(marks, 'techno', T + 90 * MIN, false), T);
});

test('des repères illisibles ou abîmés ne cassent rien', () => {
  for (const stored of ['{', '[]', '{"base":"x","pages":{}}', '{"base":5,"pages":[]}', 'null']) {
    assert.equal(readMarks(stored, {}, T).base, T, stored);
  }
  const kept = readMarks(JSON.stringify({ base: T, pages: { a: { since: T + MIN, left: 'x' }, b: { since: -1 }, c: null } }), {}, T + 5 * MIN);
  assert.deepEqual(kept, { base: T, pages: { a: { since: T + MIN, left: 0 } } });
});

test('les repères des pages supprimées sont oubliés', () => {
  const marks = readMarks(null, {}, T);
  for (const page of ['a', 'b', 'c']) leave(marks, page, T + MIN);
  assert.deepEqual(Object.keys(prune(marks, ['a', 'c']).pages), ['a', 'c']);
});
