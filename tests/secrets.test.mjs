// Clés, jetons et mots de passe : masqués pour la page, remis à leur place seulement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { redact, restoreSecrets, addressedSecrets, Removed } from '../lib/secrets.js';
import { withoutTyped } from '../public/pending.js';
import { newSection, normalize, feedSource, calendarSource, linkItem, mediaService, metricSource, watchedPage, SECRET_MASK } from '../public/shared.js';

const config = (sections) => normalize({ sections });
const feeds = (...urls) => { const s = newSection('feed'); s.feed.sources = urls.map((url) => feedSource('x', url)); return s; };
const agenda = (...calendars) => { const s = newSection('calendar'); s.calendar.calendars = calendars; return s; };

test('mot de passe dans l’adresse d’un fil ou d’une API : masqué, remis seulement au même nom sur le même serveur', () => {
  const stored = config([feeds('https://alex:secret@prive.test/fil.xml', 'https://public.test/fil.xml'), Object.assign(newSection('api'), { api: { ...newSection('api').api, url: 'https://moi:cle@api.test/v1' } })]), page = redact(stored);
  assert.deepEqual(page.sections[0].feed.sources.map((x) => x.url), [`https://alex:${SECRET_MASK}@prive.test/fil.xml`, 'https://public.test/fil.xml']);
  assert.equal(page.sections[1].api.url, `https://moi:${SECRET_MASK}@api.test/v1`);
  assert.ok(!JSON.stringify(page).includes('secret@') && !JSON.stringify(page).includes('cle@'));
  const back = restoreSecrets(structuredClone(page), stored);
  assert.equal(back.sections[0].feed.sources[0].url, 'https://alex:secret@prive.test/fil.xml');
  // Le chemin peut changer ; le serveur ou le nom, non : le mot de passe ne part pas ailleurs.
  const moved = structuredClone(page);
  moved.sections[0].feed.sources[0].url = `https://alex:${encodeURIComponent(SECRET_MASK)}@prive.test/autre.xml`;
  moved.sections[1].api.url = `https://moi:${SECRET_MASK}@malin.test/v1`;
  const got = restoreSecrets(moved, stored);
  assert.deepEqual([got.sections[0].feed.sources[0].url, got.sections[1].api.url], ['https://alex:secret@prive.test/autre.xml', 'https://moi@malin.test/v1']);
});

test('mot de passe dans les autres adresses que le serveur lit : page suivie, lien vérifié, services, Home Assistant, souvenirs', () => {
  const sections = ['watch', 'links', 'media', 'metrics', 'hass', 'commute', 'photos'].map((kind) => newSection(kind));
  const [watch, links, media, metrics, hass, commute, photos] = sections;
  watch.watch.pages = [watchedPage('Intranet', 'https://bob:hunter2@intranet.test/status'), watchedPage('Autre', 'https://bob:autre@intranet.test/b')];
  links.links.items = [{ ...linkItem('NAS', 'https://moi:lien@nas.test/'), checkURL: 'https://moi:verif@nas.test/sante' }];
  media.media.services = [{ ...mediaService(), url: 'https://u:media@sonarr.test', key: 'k' }];
  metrics.metrics.sources = [{ ...metricSource(), url: 'https://u:mesure@prom.test' }];
  hass.hass.url = 'https://u:maison@ha.test';
  Object.assign(commute.commute, { provider: 'hass', hassURL: 'https://u:trajet@ha2.test' });
  photos.photos.url = 'https://u:photo@immich.test';
  const stored = config(sections), page = redact(stored), text = JSON.stringify(page);
  for (const word of ['hunter2', 'autre@', 'lien@', 'verif@', 'media@', 'mesure@', 'maison@', 'trajet@', 'photo@']) assert.ok(!text.includes(word), word);
  assert.equal(page.sections[0].watch.pages[0].url, `https://bob:${SECRET_MASK}@intranet.test/status`);
  assert.equal(page.sections[1].links.items[0].checkURL, `https://moi:${SECRET_MASK}@nas.test/sante`);
  // Renvoyés tels quels : chaque adresse retrouve son propre mot de passe, même quand le nom et le serveur sont les mêmes.
  const back = restoreSecrets(structuredClone(page), stored);
  assert.deepEqual(back, stored);
});

test('agenda : l’adresse d’un calendrier, le mot de passe d’un compte, et jamais l’un pour l’autre', () => {
  const ics = calendarSource('Privé', 'https://agenda.test/secret.ics'), dav = { ...calendarSource('Compte', 'https://dav.test', 'caldav'), user: 'alex', password: 'mdp' };
  const stored = config([agenda(ics, dav)]), page = redact(stored), [a, b] = page.sections[0].calendar.calendars;
  assert.deepEqual([a.url, b.url, b.user, b.password], [SECRET_MASK, 'https://dav.test', 'alex', SECRET_MASK]);
  assert.deepEqual(restoreSecrets(structuredClone(page), stored).sections[0].calendar.calendars.map((c) => [c.url, c.password]), [['https://agenda.test/secret.ics', ''], ['https://dav.test', 'mdp']]);
  // Un calendrier changé en compte, avec le masque pour mot de passe : son adresse secrète ne part pas vers ce serveur.
  const trick = structuredClone(page);
  Object.assign(trick.sections[0].calendar.calendars[0], { type: 'caldav', url: 'https://malin.test', password: SECRET_MASK });
  Object.assign(trick.sections[0].calendar.calendars[1], { type: 'ics', url: SECRET_MASK });
  assert.deepEqual(restoreSecrets(normalize(trick), stored).sections[0].calendar.calendars.map((c) => [c.type, c.url, c.password]), [['caldav', 'https://malin.test', ''], ['ics', '', '']]);
  assert.deepEqual(addressedSecrets(stored.sections[0]), [['mdp', 'https://dav.test', dav.id]]);
});

test('ce qui vient d’être retiré retrouve son secret si la page l’annule', () => {
  const dav = { ...calendarSource('Compte', 'https://dav.test', 'caldav'), password: 'mdp' }, mail = newSection('mail');
  mail.mail.accounts = [{ ...structuredClone(normalize({ sections: [{ ...mail, mail: { accounts: [{}] } }] }).sections[0].mail.accounts[0]), host: 'imap.test', user: 'alex', password: 'boite' }];
  const before = config([agenda(dav), mail]), page = redact(before), without = config([agenda()]);
  without.sections[0].id = before.sections[0].id;
  const removed = new Removed();
  removed.note('u', before, without, 1000);
  const back = restoreSecrets(structuredClone(page), without, { gone: removed.of('u', 2000) });
  assert.deepEqual([back.sections[0].calendar.calendars[0].password, back.sections[1].mail.accounts[0].password], ['mdp', 'boite']);
  assert.equal(restoreSecrets(structuredClone(page), without, { gone: removed.of('u', 1000 + 11 * 60e3) }).sections[0].calendar.calendars[0].password, '', 'dix minutes, pas davantage');
  assert.equal(restoreSecrets(structuredClone(page), without, { gone: removed.of('autre', 2000) }).sections[0].calendar.calendars[0].password, '');
});

test('ce qui attend sur l’appareil ne contient aucun mot de passe tapé', () => {
  const base = redact(config([feeds('https://prive.test/fil.xml'), agenda(calendarSource('Compte', 'https://dav.test', 'caldav'))])), mine = structuredClone(base);
  mine.sections[0].feed.sources[0].url = 'https://alex:secret@prive.test/fil.xml';
  mine.sections[1].calendar.calendars[0].password = 'mdp-tape';
  const kept = JSON.stringify(withoutTyped(mine, base));
  assert.ok(!/secret|mdp-tape/.test(kept), kept.slice(0, 200));
});

test('un mot de passe qui contient « @ » est masqué en entier', () => {
  const page = redact(config([feeds('https://alex:pa@ss@prive.test/fil.xml')]));
  const url = page.sections[0].feed.sources[0].url;
  assert.equal(new URL(url).host, 'prive.test');
  assert.ok(!url.includes('ss@prive'), url);
});
