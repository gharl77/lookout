// Couleurs tirées de l'accent : toujours lisibles, quelle que soit la couleur choisie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { accentColors, contrast } from '../public/colors.js';
import { SWATCHES } from '../public/shared.js';

test('contraste d’une couleur avec une autre', () => {
  assert.equal(Math.round(contrast('#000000', '#ffffff')), 21);
  assert.equal(contrast('#3b82f6', '#3b82f6'), 1);
  assert.ok(Math.abs(contrast('#777777', '#ffffff') - 4.48) < 0.01);
});

test('texte sur un bouton plein, et accent employé comme texte : au moins 4,5 pour 1', () => {
  const steps = ['00', '33', '66', '99', 'cc', 'ff'], all = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => `#${r}${g}${b}`)));
  for (const accent of [...SWATCHES, ...all]) {
    for (const [dark, surfaces] of [[false, ['#ffffff', '#f5f5f7']], [true, ['#1c1c1e', '#2c2c2e']]]) {
      const { fill, on, text } = accentColors(accent, dark);
      assert.ok(contrast(fill, on) >= 4.5, `${accent} : bouton ${fill} / ${on}`);
      for (const surface of surfaces) assert.ok(contrast(text, surface) >= 4.5, `${accent} : texte ${text} sur ${surface}`);
    }
  }
});

test('une couleur claire garde son éclat ; une valeur invalide revient à la couleur de départ', () => {
  assert.deepEqual([accentColors('#F59E0B', false).fill, accentColors('#F59E0B', false).on], ['#f59e0b', '#1d1d1f']);
  assert.equal(accentColors('#000000', false).fill, '#000000');
  assert.deepEqual(accentColors('bleu', true), accentColors('#3B82F6', true));
});
