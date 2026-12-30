// Traductions : accord des nombres, et mêmes parties variables dans les deux langues.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EN, t, tn, tr, setLangProvider } from '../public/i18n.js';

const inEnglish = (run) => { setLangProvider(() => 'en'); try { return run(); } finally { setLangProvider(() => 'fr'); } };

test('une phrase s’accorde avec son nombre, à la manière de chaque langue', () => {
  const say = (n) => tn(n, '{0} section', '{0} sections');
  assert.deepEqual([0, 1, 2].map(say), ['0 section', '1 section', '2 sections']);
  assert.deepEqual(inEnglish(() => [0, 1, 2].map(say)), ['0 sections', '1 section', '2 sections']);
  assert.equal(tn(1, '{0} profil · {1} en ligne', '{0} profils · {1} en ligne', 1), '1 profil · 1 en ligne');
});

test('une traduction reprend les parties variables de la phrase d’origine', () => {
  const parts = (text) => [...new Set(text.match(/\{\d\}/g) ?? [])].sort().join('');
  for (const [french, english] of Object.entries(EN)) assert.equal(parts(english), parts(french), french);
});

test('un texte inconnu est rendu tel quel, un texte connu garde ses espaces', () => {
  assert.equal(inEnglish(() => t('Un titre choisi')), 'Un titre choisi');
  assert.equal(inEnglish(() => tr(' Météo ')), ' Weather ');
  assert.equal(tr(' Météo '), ' Météo ');
});

test('les phrases d’un rendez-vous sans durée, et le « à » entre ses heures, existent en anglais', () => {
  for (const key of ['{0}, à {1}', 'à']) assert.ok(key in EN, key);
  assert.equal(inEnglish(() => t('{0}, à {1}', 'Monday, January 4', '2:00 p.m.')), 'Monday, January 4, at 2:00 p.m.');
});
