// Une nouvelle, une section : où une nouvelle reçue par plusieurs sections (de plusieurs pages) est chez elle.
import test from 'node:test';
import assert from 'node:assert/strict';

import { sameTheme, pathThemes, sectionFit, placeStories, present, articleKeys } from '../public/shared.js';

const now = Date.now();
const section = (id, title, maxItems = 7) => ({ id, title, maxItems, feed: { ordering: 'newest', maxAgeHours: 0, includeKeywords: '', excludeKeywords: '', sources: [] } });
const article = (id, link, source, age = 1, title = `Une nouvelle assez longue pour être reconnue à son titre ${id}`) => ({ id, title, link, source, summary: '', date: now - age * 60e3 });
/** Place les nouvelles comme le tableau de bord : les articles d'une section dans l'ordre de `present`, jusqu'à son nombre d'articles. */
function place(sections, data) {
  return placeStories(sections, { articlesOf: (s) => data.get(s.id), keysOf: (a) => articleKeys(a),
    shownOf: (s, skip) => present(data.get(s.id), s.feed, [], s.maxItems, {}, skip) });
}

test('deux mots disent la même rubrique : le même, l’un au début de l’autre, ou la même famille', () => {
  assert.ok(sameTheme('sports', 'sport') && sameTheme('tech', 'technologie') && sameTheme('monde', 'international') && sameTheme('politics', 'politique') && sameTheme('musique', 'music'));
  assert.ok(!sameTheme('hockey', 'sports') && !sameTheme('arts', 'article') && !sameTheme('canada', 'politique'));
});

test('la rubrique d’un article se lit dans son adresse, pas dans son titre en adresse, ses dates ni ses numéros', () => {
  assert.deepEqual(pathThemes('https://www.lapresse.ca/actualites/politique/2026-12-11/un-vote-serre.php'), [['actualites', 0], ['politique', 1]]);
  assert.deepEqual(pathThemes('https://www.journaldemontreal.com/2026/12/11/les-sports-en-folie'), [], 'une date puis le titre : rien');
  assert.deepEqual(pathThemes('https://www.tvasports.ca/article/un-match-serre-1234'), [['article', 0]]);
  assert.deepEqual(pathThemes('https://exemple.test/%C3%A9conomie/123456/slug'), [['economie', 0]], 'adresse encodée');
  assert.deepEqual(pathThemes('pas une adresse'), []);
  assert.deepEqual(pathThemes(null), []);
});

test('une section reconnaît sa rubrique dans l’adresse (la plus précise l’emporte), sinon dans le nom du fil', () => {
  const sports = article('a', 'https://www.lapresse.ca/sports/hockey/2026-12-11/un-match.php', 'La Presse');
  assert.equal(sectionFit(section('s', 'Sports'), sports), 3);
  assert.equal(sectionFit(section('h', 'Hockey'), sports), 4, 'hockey est plus précis que sports');
  assert.equal(sectionFit(section('u', 'À la une'), sports), 0, 'un titre sans mot de rubrique ne dit rien');
  assert.equal(sectionFit(section('v', 'Vie'), sports), 0, 'un mot de trois lettres non plus');
  const politics = article('b', 'https://www.lapresse.ca/actualites/politique/2026-12-11/un-vote.php', 'La Presse');
  assert.ok(sectionFit(section('p', 'Politique'), politics) > sectionFit(section('n', 'Actualités'), politics), 'Politique l’emporte sur Actualités');
  assert.equal(sectionFit(section('i', 'International'), article('c', 'https://www.ledevoir.com/monde/europe/123456/slug', 'Le Devoir')), 3, 'monde et international : même famille');
  assert.equal(sectionFit(section('t', 'Techno'), article('d', 'https://www.numerama.com/technologie/123456-slug.html', 'Numerama')), 3, 'techno et technologie');
  // Sans rubrique dans l'adresse (les journaux de Québecor) : le fil qui porte le nom de la section.
  const jdm = (source) => article('e', 'https://www.journaldemontreal.com/2026/12/11/un-match-serre', source);
  assert.equal(sectionFit(section('s', 'Sports'), jdm('Le Journal de Montréal – Sports')), 2);
  assert.equal(sectionFit(section('s', 'Sports'), jdm('TVA Sports')), 2);
  assert.equal(sectionFit(section('s', 'Sports'), jdm('Le Journal de Montréal')), 0);
});

test('les mots passe-partout et les noms de médias ne disent pas une rubrique', () => {
  const rc = article('r', 'https://ici.radio-canada.ca/nouvelle/2123456/un-match', 'Radio-Canada – Sports');
  assert.equal(sectionFit(section('n', 'Nouvelles'), rc), 0, '« nouvelle » est dans toutes les adresses de Radio-Canada');
  assert.equal(sectionFit(section('s', 'Sports'), rc), 2);
  assert.equal(sectionFit(section('n', 'Nouvelles'), article('t', 'https://exemple.test/2026/a', 'TVA Nouvelles')), 0);
  const world = (source) => article('w', 'https://exemple.test/2026/a', source);
  assert.equal(sectionFit(section('c', 'Canada'), world('Radio-Canada – Monde')), 0);
  assert.equal(sectionFit(section('c', 'Canada'), world('Radio-Canada')), 0);
  assert.equal(sectionFit(section('i', 'International'), world('Radio-Canada – Monde')), 2);
  assert.equal(sectionFit(section('i', 'International'), world('BBC World')), 2);
  assert.equal(sectionFit(section('i', 'Monde'), world('Le Monde')), 0, 'le nom du journal, pas une rubrique');
  assert.equal(sectionFit(section('m', 'Montréal'), world('Le Journal de Montréal')), 0);
});

test('une même nouvelle sur plusieurs pages : une seule section l’affiche, la plus logique, sinon la première', () => {
  const une = section('une', 'À la une'), sports = section('sports', 'Sports'), monde = section('monde', 'International');   // dans l'ordre des pages
  const match = 'https://www.lapresse.ca/sports/hockey/2026-12-11/un-match.php', europe = 'https://www.ledevoir.com/monde/europe/123456/slug', plain = 'https://exemple.test/2026/12/11/slug';
  const data = new Map([
    ['une', [article('m1', match, 'La Presse'), article('e1', europe, 'Le Devoir'), article('p1', plain, 'Exemple')]],
    ['sports', [article('m2', match, 'La Presse – Sports')]],
    ['monde', [article('e2', europe, 'Le Devoir – Monde'), article('p2', plain, 'Exemple')]],
  ]);
  const homeOf = place([une, sports, monde], data), home = (sectionID, i) => homeOf(data.get(sectionID)[i]);
  assert.equal(home('une', 0), 'sports', 'le match est chez lui dans Sports');
  assert.equal(home('sports', 0), 'sports');
  assert.equal(home('une', 1), 'monde', 'l’Europe dans International');
  assert.equal(home('monde', 0), 'monde');
  assert.equal(home('une', 2), 'une', 'sans rubrique : la première dans l’ordre des pages');
  assert.equal(home('monde', 1), 'une');
});

test('une section pleine laisse la nouvelle à la suivante ; refusée partout, elle reste en réserve dans la première', () => {
  const match = (n) => `https://www.lapresse.ca/sports/hockey/2026-12-11/match-${n}.php`;
  const une = section('une', 'À la une', 1), sports = section('sports', 'Sports', 1);
  const x1 = article('x1', match(1), 'La Presse', 2), x2 = article('x2', match(2), 'La Presse', 3), w = article('w', 'https://exemple.test/2026/12/11/w', 'Exemple', 1);
  const data = new Map([['une', [w, x1, x2]], ['sports', [article('y1', match(1), 'La Presse – Sports', 2), article('y2', match(2), 'La Presse – Sports', 3)]]]);
  const homeOf = place([une, sports], data);
  assert.equal(homeOf(x1), 'sports', 'le plus récent des deux matchs est affiché par Sports');
  assert.equal(homeOf(w), 'une');
  // Sports est pleine : le second match passe à À la une, qui n'a de place que pour sa propre nouvelle : il reste à Sports, en réserve.
  assert.equal(homeOf(x2), 'sports');
  const shownUne = present(data.get('une'), une.feed, [], Infinity, {}, (a) => homeOf(a) !== 'une'), shownSports = present(data.get('sports'), sports.feed, [], Infinity, {}, (a) => homeOf(a) !== 'sports');
  assert.deepEqual([shownUne.map((a) => a.id), shownSports.map((a) => a.id)], [['w'], ['y1', 'y2']], 'chaque nouvelle compte dans une seule section');

  // Avec de la place dans la première : le second match y passe.
  const roomy = section('une', 'À la une', 2), again = place([roomy, sports], data);
  assert.equal(again(x2), 'une');
});

test('une même nouvelle se reconnaît à son titre d’un site à l’autre ; un article sans adresse ni titre long n’est chez personne', () => {
  const a = section('a', 'Nouvelles'), b = section('b', 'Autres');
  const title = 'Une tempête de neige paralyse toute la région de Québec';
  const data = new Map([['a', [article('t1', 'https://journal-0.test/tempete', 'Journal 0', 1, title), { id: 'court', title: 'Météo', link: '', source: 'Journal 0', summary: '', date: now }]],
    ['b', [article('t2', 'https://journal-1.test/tempete', 'Journal 1', 1, title)]]]);
  const homeOf = place([a, b], data);
  assert.equal(homeOf(data.get('a')[0]), 'a');
  assert.equal(homeOf(data.get('b')[0]), 'a', 'même titre : même nouvelle, affichée par la première');
  assert.equal(homeOf(data.get('a')[1]), null);
});
