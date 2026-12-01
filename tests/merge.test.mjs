// Réglages modifiés sur deux appareils : réunion des deux versions, sans rien perdre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { merge, adopt } from '../public/merge.js';

const config = () => ({ general: { appearance: 'system', units: 'metric' }, pages: [{ id: 'p1', name: 'Accueil' }], digest: { sections: ['a', 'b'] },
  sections: [{ id: 'a', title: 'A', feed: { sources: [{ id: 's1', url: 'x' }, { id: 's2', url: 'y' }] } }, { id: 'b', title: 'B', feed: { sources: [] } }, { id: 'c', title: 'C', feed: { sources: [] } }] });
const ids = (list) => list.map((x) => x.id).join('');

test('un réglage changé ici et une section ajoutée ailleurs sont tous deux gardés', () => {
  const base = config(), mine = config(), theirs = config();
  mine.general.appearance = 'dark';
  theirs.sections.push({ id: 'd', title: 'D' });
  const out = merge(base, mine, theirs);
  assert.equal(out.general.appearance, 'dark');
  assert.equal(ids(out.sections), 'abcd');
});

test('deux champs d’une même section changés sur deux appareils sont réunis', () => {
  const base = config(), mine = config(), theirs = config();
  mine.sections[0].title = 'Titre d’ici';
  theirs.sections[0].feed.sources.push({ id: 's3', url: 'z' });
  theirs.sections[0].feed.sources.shift();
  const [a] = merge(base, mine, theirs).sections;
  assert.equal(a.title, 'Titre d’ici');
  assert.equal(a.feed.sources.map((s) => s.id).join(','), 's2,s3');
});

test('la même valeur changée des deux côtés : le geste fait ici l’emporte', () => {
  const base = config(), mine = config(), theirs = config();
  mine.general.units = 'imperial';
  theirs.general.units = 'autre';
  assert.equal(merge(base, mine, theirs).general.units, 'imperial');
});

test('une section retirée ailleurs disparaît, sauf si elle a été modifiée ici', () => {
  const base = config(), mine = config(), theirs = config();
  theirs.sections = theirs.sections.filter((s) => s.id === 'a');
  mine.sections[1].title = 'B modifiée';
  assert.equal(ids(merge(base, mine, theirs).sections), 'ab');
  // Et l'inverse : retirée ici, intacte ailleurs.
  const mine2 = config();
  mine2.sections.splice(2, 1);
  assert.equal(ids(merge(base, mine2, config()).sections), 'ab');
});

test('l’ordre changé d’un côté est gardé, et les ajouts de l’autre y trouvent leur place', () => {
  const base = config(), mine = config(), theirs = config();
  mine.sections.reverse();
  theirs.sections.splice(1, 0, { id: 'n', title: 'N' });
  assert.equal(ids(merge(base, mine, theirs).sections), 'cban');
  const mine2 = config(), theirs2 = config();
  mine2.sections.push({ id: 'z', title: 'Z' });
  theirs2.sections.reverse();
  assert.equal(ids(merge(base, mine2, theirs2).sections), 'czba');
});

test('une liste de choix simples réunit ajouts et retraits', () => {
  const base = config(), mine = config(), theirs = config();
  mine.digest.sections = ['a', 'b', 'c'];
  theirs.digest.sections = ['b'];
  assert.deepEqual(merge(base, mine, theirs).digest.sections.sort(), ['b', 'c']);
});

test('les objets qu’un formulaire modifie restent les mêmes', () => {
  const mine = config(), open = mine.sections[0], source = open.feed.sources[1], next = config();
  next.sections[0].title = 'Nouveau';
  next.sections.splice(1, 1);
  adopt(mine, next);
  assert.equal(mine.sections[0], open);
  assert.equal(open.title, 'Nouveau');
  assert.equal(open.feed.sources[1], source);
  assert.equal(ids(mine.sections), 'ac');
  delete next.general.units;
  adopt(mine, next);
  assert.ok(!('units' in mine.general));
});
