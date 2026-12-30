// Réglages que le serveur n'a peut-être pas reçus : gardés sur l'appareil, repris à l'ouverture suivante.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hold, waiting, release, resume, withoutTyped, slotOf } from '../public/pending.js';
import { normalize, newSection, noteItem, calendarSource, mailAccount, imageItem, SECRET_MASK } from '../public/shared.js';

/** Un faux localStorage. `refuses` : il ne veut rien garder. */
const storage = (refuses = false) => Object.create({ setItem(k, v) { if (refuses) throw new Error('plein'); this[k] = String(v); }, getItem(k) { return this[k] ?? null; }, removeItem(k) { delete this[k]; } });
const copy = (x) => structuredClone(x);
function grocery() {
  const s = newSection('notes', { title: 'Épicerie' });
  s.notes.items = ['Lait', 'Pain'].map(noteItem);
  return normalize({ sections: [s, newSection('weather')] });
}
const list = (config) => config.sections[0].notes.items.map((x) => x.text + (x.done ? '✓' : '')).join();

test('hors connexion : ce qu’on a changé est repris, réuni à ce qui a changé ailleurs', () => {
  const store = storage(), base = grocery(), mine = copy(base), theirs = copy(base);
  mine.sections[0].notes.items[0].done = true;
  mine.sections[0].notes.items.push(noteItem('Beurre'));
  mine.general.displayName = 'Alex';
  assert.equal(hold(store, 'a', { user: 'u', ticket: null, base, config: mine }), true);
  // Pendant ce temps, sur un autre appareil : le pain est pris, un élément et une section s'ajoutent.
  theirs.sections[0].notes.items[1].done = true;
  theirs.sections[0].notes.items.push(noteItem('Œufs'));
  theirs.sections.push(normalize({ sections: [newSection('stocks')] }).sections[0]);
  const back = resume(waiting(store), 'u', theirs);
  assert.deepEqual(list(back).split(',').sort(), ['Beurre', 'Lait✓', 'Pain✓', 'Œufs']);
  assert.deepEqual([back.general.displayName, back.sections.length], ['Alex', 3]);
  assert.equal(resume(waiting(store), 'u', back), null, 'déjà réuni : rien à enregistrer');
  assert.equal(resume(waiting(store), 'quelqu’un d’autre', theirs), null, 'pas les changements d’un autre profil');
  release(store, [slotOf('a')]);
  assert.deepEqual(waiting(store), []);
});

test('hors connexion : un envoi que le serveur a reçu n’est pas refait, et ne défait rien', () => {
  const store = storage(), base = grocery(), mine = copy(base);
  mine.sections[0].notes.items[0].done = true;
  hold(store, 'a', { user: 'u', ticket: 't1', base, config: mine });
  // Le serveur l'avait reçu ; depuis, un autre appareil a décoché le lait.
  assert.equal(resume(waiting(store), 'u', copy(base), ['t1']), null);
  // Pas reçu : c'est à reprendre.
  assert.equal(list(resume(waiting(store), 'u', copy(base), ['autre'])), 'Lait✓,Pain');
  // Deux onglets : chacun a sa place, et les deux sont repris.
  const other = copy(base);
  other.sections[0].notes.items[1].done = true;
  hold(store, 'b', { user: 'u', ticket: null, base, config: other });
  assert.equal(list(resume(waiting(store), 'u', copy(base))), 'Lait✓,Pain✓');
});

test('hors connexion : les clés et mots de passe qu’on vient de taper ne restent pas sur l’appareil', () => {
  const at = (kind, group) => Object.assign(newSection(kind), group);
  const base = normalize({ digest: { anthropicKey: SECRET_MASK }, sections: [at('hass', { hass: { url: 'http://h', token: SECRET_MASK } }), at('calendar', { calendar: { calendars: [{ ...calendarSource('A'), id: 'c', url: SECRET_MASK }] } }),
    at('mail', { mail: { accounts: [{ ...mailAccount(), id: 'm', host: 'h', password: SECRET_MASK }] } }), at('image', { image: { items: [{ ...imageItem('P', SECRET_MASK), id: 'p', proxy: true }, { ...imageItem('V', 'https://v.test/a.jpg'), id: 'v' }] } })] });
  const mine = copy(base);
  mine.sections[0].hass.token = 'JETON-TAPÉ';
  mine.sections[0].title = 'Ma maison';
  mine.sections[1].calendar.calendars[0].url = 'https://agenda.test/SECRET';
  mine.sections[1].calendar.calendars.push({ ...calendarSource('B', 'https://agenda.test/NEUF'), id: 'd' });
  mine.sections[2].mail.accounts[0].password = 'MOT-DE-PASSE';
  mine.sections[3].image.items[0].url = 'http://nom:CACHÉ@camera/';
  mine.sections.push(at('commute', { commute: { ...newSection('commute').commute, tomtomKey: 'CLÉ-NEUVE' } }));
  mine.digest.anthropicKey = 'sk-ant-TAPÉE';
  const kept = withoutTyped(mine, base), text = JSON.stringify(kept);
  for (const secret of ['JETON-TAPÉ', 'SECRET"', 'NEUF', 'MOT-DE-PASSE', 'CACHÉ', 'CLÉ-NEUVE', 'sk-ant-TAPÉE']) assert.ok(!text.includes(secret), secret);
  assert.deepEqual([kept.sections[0].hass.token, kept.sections[0].title, kept.sections[1].calendar.calendars.map((c) => c.url), kept.sections[3].image.items[1].url, kept.digest.anthropicKey],
    [SECRET_MASK, 'Ma maison', [SECRET_MASK, ''], 'https://v.test/a.jpg', SECRET_MASK]);
  assert.equal(mine.sections[0].hass.token, 'JETON-TAPÉ', 'la page, elle, garde ce qu’on vient de taper');
});

test('hors connexion : un stockage refusé, ou illisible, ne casse rien', () => {
  const base = grocery();
  assert.equal(hold(storage(true), 'a', { user: 'u', ticket: null, base, config: base }), false);
  assert.equal(hold(null, 'a', { user: 'u', ticket: null, base, config: base }), false);
  assert.deepEqual(waiting(null), []);
  const store = storage();
  store.setItem(slotOf('x'), '{');
  store.setItem(slotOf('y'), '{"base":{},"config":{}}');
  store.setItem('lookout.page', 'p');
  assert.deepEqual(waiting(store), []);
  assert.deepEqual(Object.keys(store), ['lookout.page'], 'ce qui est illisible est effacé, le reste ne l’est pas');
  release(null, ['x']);
});

test('gestes en attente : des lots que le serveur applique en entier, un article ouvert part seul', async () => {
  const { nextGestures, MAX_GESTURES } = await import('../public/shared.js');
  const waiting = Array.from({ length: 450 }, (_, i) => ({ remove: `a${i}`, at: i }));
  const sent = [];
  while (waiting.length) { const batch = nextGestures(waiting); assert.ok(batch.length && batch.length <= MAX_GESTURES); sent.push(batch.length); waiting.splice(0, batch.length); }
  assert.deepEqual(sent, [300, 150]);   // « Tout retirer » sur 450 articles : rien ne revient
  const mixed = [{ remove: 'a', at: 1 }, { add: { id: 'b' }, at: 2 }, { opened: { id: 'c' }, at: 3 }, { remove: 'd', at: 4 }];
  assert.deepEqual([nextGestures(mixed).length, nextGestures(mixed.slice(2)), nextGestures([])], [2, [mixed[2]], []]);
});
