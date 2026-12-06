// Réglages modifiés sur deux appareils : réunion des deux versions, sans rien perdre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { merge, adopt, mergeText, caretAfter } from '../public/merge.js';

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

test('une note écrite sur deux appareils : rien de ce que chacun a ajouté n’est perdu', () => {
  const cases = [
    ['a\nb\nc', 'A\nb\nc', 'a\nb\nC', 'A\nb\nC'],                       // à deux endroits
    ['a\nb', 'a\nb\nmoi', 'a\nb\neux', 'a\nb\nmoi\neux'],                // au même endroit
    ['a\nb\nc', 'a\nX\nc', 'a\nY\nc', 'a\nX\nY\nc'],                    // la même ligne
    ['', 'moi', 'eux', 'moi\neux'],
    ['a\nb', 'b', 'a\nb\nc', 'b\nc'],                                      // retirée ici, ajoutée là
    ['a\nb\nc', 'a\nc', 'a\nb2\nc', 'a\nb2\nc'],                         // retirée ici, changée là
    ['a\nb', '', 'a\nb\nc', 'c'],
    ['bon\njour', 'bonne\njour', 'en haut\nbon\njour\nà la fin', 'en haut\nbonne\njour\nà la fin'],
  ];
  for (const [base, mine, theirs, expected] of cases) assert.equal(mergeText(base, mine, theirs), expected, `${mine} + ${theirs}`);
  const notes = (text, items = []) => ({ sections: [{ id: 's', notes: { mode: 'note', text, items } }] });
  const [out] = merge(notes('a'), notes('a\nmoi', [{ id: '1' }]), notes('a\neux', [{ id: '2' }])).sections;
  assert.equal(out.notes.text, 'a\nmoi\neux');
  assert.equal(out.notes.items.map((x) => x.id).sort().join(''), '12');
  const long = (k) => Array.from({ length: 9000 }, (_, i) => k + i).join('\n'), at = Date.now();
  mergeText(long('a'), long('b'), long('c'));
  assert.ok(Date.now() - at < 3000, 'un texte démesuré ne fige pas la page');
});

test('le curseur suit sa ligne quand la note change ailleurs', () => {
  const at = (before, after, where) => { const i = caretAfter(before, after, before.indexOf(where) + where.length); return `${after.slice(0, i)}|${after.slice(i)}`; };
  assert.equal(at('bon\njour', 'en haut\nbon\njour\nfin', 'bon'), 'en haut\nbon|\njour\nfin');
  assert.equal(at('a\nb\nc', 'a\nc', 'c'), 'a\nc|');
  assert.equal(at('a\nb\nc', 'a\nbb\nc', 'b'), 'a\nb|b\nc');
  assert.equal(at('a', '', 'a'), '|');
});

test('une clé « __proto__ » venue d’un réglage lu ne touche pas les autres objets', () => {
  const evil = JSON.parse('{"general":{"__proto__":{"pollue":1}},"__proto__":{"pollue":2}}');
  adopt({ general: { density: 'compact' } }, evil);
  merge({ general: {} }, { general: { density: 'compact' } }, evil);
  assert.equal(({}).pollue, undefined);
});
