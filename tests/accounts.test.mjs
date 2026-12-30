// Comptes et profils : fichiers abîmés, essais de connexion, copies de profil, articles lus.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Accounts, AUTH_EPOCH } from '../lib/accounts.js';
import { prepareReset, resetPassword } from '../lib/reset.js';
import { Backups, latestBackup } from '../lib/backups.js';
import { DamagedFile, UnreadableFile, inaccessible, restrict, writeJSON } from '../lib/files.js';
import { ReadState, dayNumber } from '../lib/read-state.js';
import { Limiter } from '../lib/limiter.js';
import { newSection, calendarSource, watchedPage } from '../public/shared.js';

const folder = (t) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-comptes-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const PASSWORD = 'un-mot-de-passe';
const quiet = (t) => { const real = console.error; console.error = () => {}; t.after(() => { console.error = real; }); };
/** Installation avec un compte, une section reconnaissable et une sauvegarde. */
function installation(t, { backup = true } = {}) {
  quiet(t);
  const dir = folder(t), accounts = new Accounts(dir), admin = accounts.create({ name: 'Alex', password: PASSWORD });
  const config = structuredClone(accounts.profile(admin.id).config);
  config.sections[0].title = 'Ma section à moi';
  accounts.saveConfig(admin.id, config);
  accounts.setSharedKeys({ tmdbKey: 'cle-tmdb', anthropicKey: 'cle-anthropic' });
  if (backup) new Backups(dir, accounts).create();
  return { dir, admin, file: (...parts) => path.join(dir, ...parts), profile: (...parts) => path.join(dir, 'profiles', admin.id, ...parts) };
}
const titles = (accounts, id) => accounts.profile(id).config.sections.map((s) => s.title);

test('liste des comptes abîmée : reprise de la sauvegarde, jamais une installation neuve', (t) => {
  const { dir, admin, file } = installation(t);
  fs.writeFileSync(file('users.json'), '{"users": [{"id": "tronq');
  const accounts = new Accounts(dir);
  assert.equal(accounts.hasUsers, true);
  assert.equal(accounts.user(admin.id).name, 'Alex');
  assert.ok(fs.readdirSync(dir).some((name) => name.startsWith('users-illisible-')), 'le fichier abîmé est mis de côté');
  assert.equal(JSON.parse(fs.readFileSync(file('users.json'), 'utf8')).users.length, 1);
  const notices = accounts.takeNotices(accounts.user(admin.id));
  assert.equal(notices.length, 1);
  assert.deepEqual(accounts.takeNotices(accounts.user(admin.id)), [], 'montré une seule fois');
});

test('liste des comptes abîmée ou absente, sans sauvegarde : refus, et le fichier n’est pas touché', (t) => {
  const { dir, file } = installation(t, { backup: false });
  fs.writeFileSync(file('users.json'), 'abîmé');
  assert.throws(() => new Accounts(dir), DamagedFile);
  assert.equal(fs.readFileSync(file('users.json'), 'utf8'), 'abîmé');
  fs.rmSync(file('users.json'));
  assert.throws(() => new Accounts(dir), DamagedFile, 'des profils existent : ce n’est pas une installation neuve');
  fs.rmSync(file('profiles'), { recursive: true });
  assert.equal(new Accounts(dir).hasUsers, false, 'sans aucun profil, c’en est une');
});

test('liste des comptes disparue ou vidée : reprise de la sauvegarde', (t) => {
  const { dir, admin, file } = installation(t);
  fs.rmSync(file('users.json'));
  assert.equal(new Accounts(dir).user(admin.id)?.name, 'Alex');
  fs.writeFileSync(file('users.json'), '{"users": []}');
  assert.equal(new Accounts(dir).user(admin.id)?.name, 'Alex');
});

test('réglages disparus : repris de la sauvegarde ; un profil neuf reçoit ceux de départ', (t) => {
  const { dir, admin, profile } = installation(t);
  fs.rmSync(profile('config.json'));
  const accounts = new Accounts(dir);
  assert.ok(titles(accounts, admin.id).includes('Ma section à moi'));
  assert.match(accounts.takeNotices(accounts.user(admin.id))[0].args[0], /disparu/);
  const guest = accounts.create({ name: 'Camille', password: PASSWORD });
  assert.ok(!titles(accounts, guest.id).includes('Ma section à moi'));
  assert.deepEqual(accounts.takeNotices(accounts.user(guest.id)), []);
});

test('réglages abîmés : repris de la sauvegarde, ou mis de côté sans rien écraser', (t) => {
  const { dir, admin, profile } = installation(t);
  fs.writeFileSync(profile('config.json'), '{"sections": [');
  let accounts = new Accounts(dir);
  assert.ok(titles(accounts, admin.id).includes('Ma section à moi'));
  assert.match(accounts.takeNotices(accounts.user(admin.id))[0].key, /repris/);
  // Deux fois de suite : chaque fichier abîmé garde son propre nom.
  fs.writeFileSync(profile('config.json'), 'encore abîmé');
  accounts = new Accounts(dir);
  accounts.profile(admin.id);
  assert.equal(fs.readdirSync(profile()).filter((name) => name.startsWith('config-illisible-')).length, 2);
  // Sans sauvegarde : tableau de départ, et un message qui dit où est le fichier d'origine.
  fs.rmSync(path.join(dir, 'backups'), { recursive: true });
  fs.writeFileSync(profile('config.json'), 'toujours abîmé');
  accounts = new Accounts(dir);
  assert.ok(!titles(accounts, admin.id).includes('Ma section à moi'));
  assert.match(accounts.takeNotices(accounts.user(admin.id))[0].args[1], /^config-illisible-/);
});

test('clés partagées abîmées : reprises de la sauvegarde avant d’en enregistrer une autre', (t) => {
  const { dir, file } = installation(t);
  fs.writeFileSync(file('shared-keys.json'), '{"tmdbKey": "x');
  const accounts = new Accounts(dir);
  accounts.setSharedKeys({ tomtomKey: 'nouvelle' });
  assert.deepEqual([accounts.sharedKey('tmdbKey'), accounts.sharedKey('anthropicKey'), accounts.sharedKey('tomtomKey')], ['cle-tmdb', 'cle-anthropic', 'nouvelle']);
});

test('fichier sans droit de lecture : signalé, jamais remplacé', { skip: process.getuid?.() === 0 && 'root lit tout' }, (t) => {
  const { dir, admin, file, profile } = installation(t);
  assert.deepEqual(inaccessible(dir), []);
  fs.chmodSync(profile('config.json'), 0);
  assert.deepEqual(inaccessible(dir), [profile('config.json')]);
  assert.throws(() => new Accounts(dir).profile(admin.id), UnreadableFile);
  fs.chmodSync(profile('config.json'), 0o600);
  assert.ok(titles(new Accounts(dir), admin.id).includes('Ma section à moi'), 'les réglages sont intacts');
  fs.chmodSync(file('users.json'), 0);
  assert.throws(() => new Accounts(dir), UnreadableFile);
  fs.chmodSync(file('users.json'), 0o600);
});

test('les fichiers de données ne sont lisibles que par le serveur', (t) => {
  const { dir, file } = installation(t);
  fs.writeFileSync(file('geocode.json'), '{}', { mode: 0o664 });
  fs.chmodSync(file('geocode.json'), 0o664);
  restrict(dir);
  assert.equal(fs.statSync(file('geocode.json')).mode & 0o777, 0o600);
  writeJSON(file('nouveau.json'), {});
  assert.equal(fs.statSync(file('nouveau.json')).mode & 0o777, 0o600);
});

test('sauvegarde la plus récente : une sauvegarde abîmée laisse la place à la précédente', (t) => {
  const { dir, file } = installation(t);
  const [name] = fs.readdirSync(file('backups'));
  fs.copyFileSync(file('backups', name), file('backups', 'lookout-2026-01-02.json'));
  fs.writeFileSync(file('backups', name), 'abîmée');
  assert.equal(latestBackup(dir).day, '2026-01-02');
});

test('essais de connexion : par adresse, par profil, et même envoyés tous à la fois', async (t) => {
  const { dir } = installation(t), tries = async (n, source) => {
    const out = [];
    for (let i = 0; i < n; i++) out.push(await accounts.login('Alex', `faux-${i}`, source(i)).then(() => 200, (e) => e.status));
    return out;
  };
  let accounts = new Accounts(dir);
  assert.deepEqual(await tries(7, () => '1.2.3.4'), [401, 401, 401, 401, 401, 429, 429]);
  assert.equal((await accounts.login('alex', PASSWORD, '5.6.7.8')).name, 'Alex', 'une autre adresse n’est pas touchée');
  // Changer d'adresse à chaque essai ne suffit plus.
  const many = await tries(40, (i) => `10.0.0.${i}`);
  assert.equal(many.filter((x) => x === 401).length, 30);
  assert.equal(many.at(-1), 429);
  // Le titulaire, lui, entre encore depuis une adresse où il est déjà connecté.
  await assert.rejects(accounts.login('Alex', PASSWORD, '7.7.7.7'), (e) => e.status === 429);
  accounts.startSession(accounts.list()[0] && accounts.user(accounts.list()[0].id), 'Navigateur', '8.8.8.8');
  assert.equal((await accounts.login('Alex', PASSWORD, '8.8.8.8')).name, 'Alex');
  assert.ok(!fs.readFileSync(path.join(dir, 'sessions.json'), 'utf8').includes('8.8.8.8'), 'l’adresse elle-même n’est pas gardée');
  // Dix essais envoyés en même temps : pas plus de cinq sont faits.
  accounts = new Accounts(dir);
  const burst = await Promise.all(Array.from({ length: 10 }, () => accounts.login('Alex', 'faux', '9.9.9.9').then(() => 200, (e) => e.status)));
  assert.ok(burst.filter((x) => x === 401).length <= 5);
  // Le mot de passe redemandé avant une opération sensible est limité aussi.
  const { id } = accounts.list()[0];
  assert.equal(await accounts.checkOwnPassword(id, PASSWORD), true);
  for (let i = 0; i < 10; i++) await accounts.checkOwnPassword(id, 'faux');
  await assert.rejects(accounts.checkOwnPassword(id, PASSWORD), (e) => e.status === 429);
});

test('limiteur : l’attente finit, et la mémoire reste bornée', () => {
  const limiter = new Limiter({ window: 1000, lock: 500, max: 10 });
  assert.equal(limiter.take([['a', 2]], 0), true);
  assert.equal(limiter.take([['a', 2]], 1), true);
  assert.equal(limiter.take([['a', 2]], 2), false);
  assert.equal(limiter.take([['a', 2]], 600), true);
  for (let i = 0; i < 100; i++) limiter.take([[`k${i}`, 5]], 3000 + i);
  assert.ok(limiter.size <= 11);
});

test('limiteur : un flot de clés jetables ne lève pas une attente en cours', () => {
  const limiter = new Limiter({ window: 1000, lock: 500, max: 10 });
  limiter.take([['*|alex', 1]], 0);
  for (let i = 0; i < 50; i++) limiter.take([[`m${i}|mcp`, 20]], 1 + i);
  assert.ok(limiter.size <= 11);
  assert.equal(limiter.locked([['*|alex']], 100), true);
  assert.equal(limiter.take([['*|alex', 1]], 100), false);
});

test('connexion : les essais d’un nom ne s’oublient pas sous un flot de clés MCP', async (t) => {
  const { dir } = installation(t, { backup: false }), accounts = new Accounts(dir);
  for (let i = 0; i < 30; i++) await accounts.login('Alex', 'faux', `10.0.${i}.1`).catch(() => {});
  await assert.rejects(accounts.login('Alex', PASSWORD, '10.1.0.1'), (e) => e.status === 429);
  for (let i = 0; i < 5100; i++) { try { accounts.mcpKeyOwner('x', `10.2.${i >> 8}.${i & 255}`); } catch { /* clé inconnue */ } }
  await assert.rejects(accounts.login('Alex', PASSWORD, '10.1.0.2'), (e) => e.status === 429);
});

test('copie de profil : ni courriel, ni clé, ni prénom de l’autre', async (t) => {
  const { dir, admin } = installation(t), accounts = new Accounts(dir);
  const config = structuredClone(accounts.profile(admin.id).config), feed = config.sections.find((s) => s.kind === 'feed');
  config.general.displayName = 'Alex';
  feed.feed.youtubeSync = true;
  Object.assign(config.digest, { enabled: true, emailTo: 'alex@exemple.test', anthropicKey: 'cle-personnelle', sections: [feed.id], points: 7 });
  accounts.saveConfig(admin.id, config);
  const guest = accounts.create({ name: 'Camille', password: PASSWORD, copyFrom: admin.id }), copy = accounts.profile(guest.id).config;
  assert.ok(copy.sections.some((s) => s.title === 'Ma section à moi'));
  assert.deepEqual([copy.digest.enabled, copy.digest.emailTo, copy.digest.anthropicKey, copy.digest.points], [false, '', '', 7]);
  assert.equal(copy.general.displayName, 'Camille');
  assert.ok(copy.sections.every((s) => !s.feed.youtubeSync));
  // Remplacer les réglages d'un profil existant : son propre résumé reste le sien.
  const own = structuredClone(copy);
  Object.assign(own.digest, { enabled: true, emailTo: 'camille@exemple.test', time: '08:15' });
  accounts.saveConfig(guest.id, own);
  accounts.copyProfile(admin.id, guest.id);
  const { digest } = accounts.profile(guest.id).config;
  assert.deepEqual([digest.enabled, digest.emailTo, digest.anthropicKey, digest.time], [true, 'camille@exemple.test', '', '08:15']);
});

test('copie de profil : l’adresse de la liseuse reste à chacun', (t) => {
  const { dir, admin } = installation(t), accounts = new Accounts(dir);
  const config = structuredClone(accounts.profile(admin.id).config);
  config.general.readerEmail = 'alex@kindle.exemple.test';
  accounts.saveConfig(admin.id, config);
  // Profil neuf : rien n'est envoyé à la liseuse d'un autre.
  const guest = accounts.create({ name: 'Camille', password: PASSWORD, copyFrom: admin.id });
  assert.equal(accounts.profile(guest.id).config.general.readerEmail ?? '', '');
  // Profil existant : il garde la sienne.
  const own = structuredClone(accounts.profile(guest.id).config);
  own.general.readerEmail = 'camille@kindle.exemple.test';
  accounts.saveConfig(guest.id, own);
  accounts.copyProfile(admin.id, guest.id);
  assert.equal(accounts.profile(guest.id).config.general.readerEmail, 'camille@kindle.exemple.test');
});

test('mot de passe trop court refusé, et rien n’est changé à moitié', async (t) => {
  const { dir, admin } = installation(t), accounts = new Accounts(dir);
  await assert.rejects(accounts.update(admin.id, { name: 'Nouveau nom', password: 'court12' }), /8 caractères/);
  assert.equal(accounts.user(admin.id).name, 'Alex');
  await assert.rejects(accounts.update(admin.id, { password: PASSWORD }), /différent/);
  await accounts.update(admin.id, { name: 'Sam', password: 'autre-mot-de-passe' });
  assert.equal((await accounts.login('Sam', 'autre-mot-de-passe', 'x')).id, admin.id);
});

// --- Articles lus ---

test('anciens identifiants : repris sous le nouveau dès que l’article revient', (t) => {
  const { dir, admin, profile } = installation(t);
  fs.writeFileSync(profile('read.json'), JSON.stringify(['S1guid-1', 'S2guid-1', 'S1guid-2']));
  const accounts = new Accounts(dir), { read } = accounts.profile(admin.id);
  assert.equal(read.flag({ id: 'n1', legacy: 'S1guid-1' }), true);
  assert.equal(read.flag({ id: 'n9', legacy: 'S1guid-9' }), false);
  accounts.touchRead(admin.id);
  accounts.flush();
  assert.ok(fs.existsSync(profile('read.json')), 'l’ancien fichier reste en place');
  const again = new Accounts(dir).profile(admin.id).read;
  assert.equal(again.has('n1'), true);
  assert.equal(again.flag({ id: 'n2', legacy: 'S1guid-2' }), true);
});

test('lu sous son identifiant ou sous son adresse', () => {
  const read = new ReadState();
  read.set('adresse', true);
  assert.equal(read.flag({ id: 'i1', key: 'adresse' }), true, 'lu dans un autre fil');
  assert.equal(read.flag({ id: 'adresse' }), true);
  assert.equal(read.flag({ id: 'i2', key: 'autre' }), false);
  const old = new ReadState(['S1g']);
  old.flag({ id: 'n', key: 'k', legacy: 'S1g' });
  assert.ok(old.has('n') && old.has('k'));
});

test('un article encore publié reste lu, si nombreux soient les autres', () => {
  const read = new ReadState(), today = dayNumber();
  read.set('vieux-mais-publié', true, today - 60);
  for (let i = 0; i < 6000; i++) read.set(`a${i}`, true, today - 60);
  assert.equal(read.flag({ id: 'vieux-mais-publié' }, today), true);   // le fil le montre encore
  read.prune(today);
  assert.equal(read.has('vieux-mais-publié'), true);
  assert.equal(read.has('a0'), false);
  const few = new ReadState();
  few.set('ancien', true, today - 300);
  few.prune(today);
  assert.equal(few.has('ancien'), true, 'sans nécessité, rien n’est oublié');
});

test('changements suivis d’un appareil à l’autre', () => {
  const read = new ReadState(), start = read.revision;
  assert.deepEqual(read.changesSince(start), []);
  read.set('a', true); read.set('b', true); read.set('a', false); read.set('a', false);
  assert.deepEqual(read.changesSince(start), [['a', 1], ['b', 1], ['a', 0]]);
  assert.deepEqual(read.changesSince(read.revision), []);
  assert.equal(read.changesSince(start - 10), null, 'repère d’avant le redémarrage');
  assert.equal(read.changesSince(''), null);
  assert.equal(read.changesSince(read.revision + 5), null);
});

test('sauvegarde et restauration : ancien et nouveau format de l’état de lecture', (t) => {
  const { dir, admin } = installation(t), accounts = new Accounts(dir);
  accounts.profile(admin.id).read.set('lu', true);
  const backup = structuredClone(accounts.exportAll());
  accounts.restoreAll(JSON.parse(JSON.stringify(backup)));
  assert.equal(accounts.profile(admin.id).read.has('lu'), true);
  backup.profiles[admin.id].read = ['S1guid-7'];
  accounts.restoreAll(JSON.parse(JSON.stringify(backup)));
  assert.equal(accounts.profile(admin.id).read.flag({ id: 'n7', legacy: 'S1guid-7' }), true);
});

test('à lire plus tard : un long identifiant est gardé entier, une même adresse n’y est qu’une fois', (t) => {
  const { dir, admin } = installation(t), accounts = new Accounts(dir), id = 'x'.repeat(403);
  assert.equal(accounts.keepArticle(admin.id, { id, title: 'Un', link: 'https://exemple.test/1' })[0].id, id);
  assert.equal(accounts.keepArticle(admin.id, { id: 'autre', title: 'Un', link: 'https://exemple.test/1' }).length, 1);
  assert.equal(accounts.keepArticle(admin.id, { id: 'voisin', title: 'Deux', link: 'https://exemple.test/1' }).length, 2, 'même page, autre article');
  accounts.dropArticles(admin.id, ['voisin']);
  assert.equal(accounts.dropArticles(admin.id, ['autre']).length, 0);
});

test('langue d’un compte : celle de son interface, sauf s’il en a choisi une', (t) => {
  const { dir, admin } = installation(t), accounts = new Accounts(dir), user = accounts.user(admin.id), config = { general: { language: 'auto' } };
  assert.equal(accounts.languageOf(user, config), 'fr');
  accounts.noteLanguage(user, 'en');
  assert.equal(accounts.languageOf(user, config), 'en');
  assert.equal(accounts.languageOf(user, { general: { language: 'fr' } }), 'fr');
});

test('une section déposée dans un profil s’y ajoute', (t) => {
  const { dir, admin } = installation(t), accounts = new Accounts(dir), guest = accounts.create({ name: 'Camille', password: PASSWORD });
  const before = accounts.profile(guest.id).config.sections.length;
  accounts.addSection(guest.id, newSection('feed', { title: 'Déposée' }));
  assert.equal(accounts.profile(guest.id).config.sections.length, before + 1);
  assert.equal(accounts.profile(admin.id).config.sections.some((s) => s.title === 'Déposée'), false);
});

test('pages suivies copiées : chaque copie a sa propre mémoire de la page', (t) => {
  const { dir, admin } = installation(t, { backup: false }), accounts = new Accounts(dir), other = accounts.create({ name: 'Autre', password: PASSWORD });
  const config = structuredClone(accounts.profile(admin.id).config);
  const suivies = newSection('watch', { title: 'Suivies' });
  suivies.watch.pages = [watchedPage('Prix', 'https://boutique.test/article')];
  config.sections.push(suivies);
  accounts.saveConfig(admin.id, config);
  const ids = (id) => accounts.profile(id).config.sections.filter((s) => s.kind === 'watch').flatMap((s) => s.watch.pages.map((p) => p.id));
  const [original] = ids(admin.id);
  accounts.addSection(other.id, accounts.profile(admin.id).config.sections.at(-1));
  assert.equal(ids(other.id).length, 1);
  assert.notEqual(ids(other.id)[0], original);
  accounts.copyProfile(admin.id, other.id);
  assert.equal(ids(other.id).length, 1);
  assert.notEqual(ids(other.id)[0], original);
  assert.deepEqual(ids(admin.id), [original], 'l’original garde les siens');
});

const DAY = 24 * 3600e3;
/** Sessions telles qu'un serveur les aurait laissées sur le disque. */
function leave(file, change) {
  const saved = JSON.parse(fs.readFileSync(file('sessions.json'), 'utf8'));
  for (const session of Object.values(saved.sessions)) change(session);
  fs.writeFileSync(file('sessions.json'), JSON.stringify({ ...saved, epoch: AUTH_EPOCH }));
}

test('un appareil inutilisé depuis six mois doit se reconnecter ; un appareil dont on se sert voit son témoin prolongé', (t) => {
  const { dir, admin, file } = installation(t);
  const before = new Accounts(dir), token = before.startSession(before.user(admin.id), 'Safari/ iPhone');
  assert.equal(before.renew(token), false, 'témoin tout neuf');
  leave(file, (s) => { s.createdAt -= 8 * DAY; s.lastSeen -= 8 * DAY; });
  const week = new Accounts(dir);
  assert.equal(week.sessionUser(token)?.id, admin.id);
  assert.deepEqual([week.renew(token), week.renew(token)], [true, false], 'une fois par semaine');
  week.flush();
  leave(file, (s) => { s.lastSeen -= 200 * DAY; });
  const later = new Accounts(dir);
  assert.equal(later.sessionUser(token), null);
  assert.deepEqual(later.devices(admin.id), []);
  assert.equal(later.renew(token), false);
});

test('appareils : chacun déconnecte les siens, un par un ou tous les autres', (t) => {
  const { dir, admin } = installation(t), accounts = new Accounts(dir), alex = accounts.user(admin.id);
  const guest = accounts.create({ name: 'Camille', password: PASSWORD });
  const [mac, phone, tablet] = ['Macintosh Chrome/1', 'iPhone Safari/1', 'iPad Safari/1'].map((agent) => accounts.startSession(alex, agent)), other = accounts.startSession(guest, 'Windows Firefox/1');
  const list = accounts.devices(admin.id, mac);
  assert.deepEqual(list.map((d) => d.label).sort(), ['Chrome · Mac', 'Safari · iPad', 'Safari · iPhone']);
  assert.deepEqual(list.filter((d) => d.current).map((d) => d.label), ['Chrome · Mac']);
  assert.ok(!JSON.stringify(list).includes(mac), 'le jeton n’est jamais montré');
  accounts.endDevice(guest.id, list.find((d) => d.label.includes('iPhone')).id);
  assert.ok(accounts.sessionUser(phone), 'l’appareil d’un autre compte n’est pas touché');
  accounts.endDevice(admin.id, list.find((d) => d.label.includes('iPhone')).id);
  assert.equal(accounts.sessionUser(phone), null);
  assert.ok(accounts.sessionUser(tablet));
  accounts.endSessions(admin.id, mac);
  assert.deepEqual([mac, tablet, other].map((x) => Boolean(accounts.sessionUser(x))), [true, false, true]);
});

test('mot de passe oublié : provisoire, préparé à côté du serveur en marche, appliqué à la connexion', async (t) => {
  const real = console.log;
  console.log = () => {};
  t.after(() => { console.log = real; });
  const { dir, admin, file } = installation(t), accounts = new Accounts(dir), token = accounts.startSession(accounts.user(admin.id));
  for (let i = 0; i < 30; i++) await accounts.login('Alex', 'oublié', '10.0.0.1').catch(() => {});
  assert.deepEqual(prepareReset(dir, 'Personne'), { names: ['Alex'] });
  const { name, password } = prepareReset(dir, ' alex ');
  assert.equal(name, 'Alex');
  assert.match(password, /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
  assert.equal(fs.statSync(file('password-reset.json')).mode & 0o777, 0o600);
  assert.ok(!fs.readFileSync(file('password-reset.json'), 'utf8').includes(password));
  const user = await accounts.login('Alex', password, '10.0.0.1');
  assert.equal(user.mustChangePassword, true);
  assert.equal(accounts.sessionUser(token), null, 'les appareils sont déconnectés');
  assert.ok(!fs.existsSync(file('password-reset.json')), 'la demande ne sert qu’une fois');
  await assert.rejects(accounts.login('Alex', PASSWORD, '10.0.0.2'), /incorrect/);
  assert.equal((await new Accounts(dir).login('Alex', password, '10.0.0.3')).id, admin.id, 'gardé après un redémarrage');
});

test('mot de passe oublié : une demande ancienne, abîmée ou pour un compte inconnu ne change rien', async (t) => {
  const { dir, admin, file } = installation(t);
  const { password } = prepareReset(dir, 'Alex'), request = JSON.parse(fs.readFileSync(file('password-reset.json'), 'utf8'));
  for (const content of [JSON.stringify({ ...request, at: Date.now() - 2 * 3600e3 }), JSON.stringify({ ...request, user: 'x' }), JSON.stringify({ ...request, password: '' }), JSON.stringify({ ...request, at: null }), 'abîmée']) {
    fs.writeFileSync(file('password-reset.json'), content);
    const accounts = new Accounts(dir);
    await assert.rejects(accounts.login('Alex', password, '10.0.0.1'), /incorrect/, content);
    assert.equal((await accounts.login('Alex', PASSWORD, '10.0.0.2')).id, admin.id);
    assert.ok(!fs.existsSync(file('password-reset.json')));
  }
});

test('mot de passe oublié : les clés d’avant (widget, MCP, partage) ne servent plus', async (t) => {
  const real = console.log;
  console.log = () => {};
  t.after(() => { console.log = real; });
  const { dir, admin } = installation(t), accounts = new Accounts(dir);
  const widget = accounts.createWidgetKey(admin.id), mcp = accounts.createMcpKey(admin.id), keep = accounts.createKeepKey(admin.id);
  const { password } = prepareReset(dir, 'Alex');
  await accounts.login('Alex', password, '10.0.0.1');
  assert.deepEqual([accounts.widgetKey(admin.id), accounts.mcpKey(admin.id), accounts.keepKey(admin.id)], [null, null, null]);
  // Le nouveau mot de passe choisi, elles ne reviennent pas.
  await accounts.update(admin.id, { password: 'nouveau-mot-de-passe-5678' });
  assert.throws(() => accounts.widgetKeyOwner(widget, '10.0.0.1'), /inconnue/);
  assert.throws(() => accounts.mcpKeyOwner(mcp, '10.0.0.1'), /inconnue/);
  assert.throws(() => accounts.keepKeyOwner(keep, '10.0.0.1'), /inconnue/);
});

test('mot de passe oublié : la commande dit quoi faire', (t) => {
  const { dir } = installation(t);
  const run = (...args) => { const lines = []; const code = resetPassword(...args, (x) => lines.push(x)); return { code, text: lines.join('\n') }; };
  assert.deepEqual(run(dir, 'Alex').code, 0);
  assert.match(run(dir, 'Alex').text, /Mot de passe provisoire de « Alex » : \S{14}\n[\s\S]*Temporary password for “Alex”: \S{14}/);
  assert.match(run(dir, '').text, /reset-password "Nom"[\s\S]*Alex/);
  assert.equal(run(dir, 'Personne').code, 1);
  assert.match(run(path.join(dir, 'ailleurs'), 'Alex').text, /no account/);
});

// --- Version 2026.12.2 ---
test('versions des réglages : gardées, bornées, et relues', (t) => {
  const { dir, admin, profile } = installation(t, { backup: false }), accounts = new Accounts(dir);
  const change = (title) => { const config = structuredClone(accounts.profile(admin.id).config); config.sections[0].title = title; accounts.saveConfig(admin.id, config); };
  fs.rmSync(profile('versions'), { recursive: true, force: true });
  const first = accounts.keepVersion(admin.id, 'importation');
  change('Après');
  const [version] = accounts.versions(admin.id);
  assert.deepEqual([version.id, version.why, version.config.sections[0].title], [first, 'importation', 'Ma section à moi']);
  assert.equal(titles(accounts, admin.id)[0], 'Après');
  // Un fichier abîmé, ou étranger, ne gêne pas les autres.
  fs.writeFileSync(profile('versions', `${Date.now() + 1}-jour.json`), '{"sections"');
  fs.writeFileSync(profile('versions', 'autre.txt'), 'x');
  assert.equal(accounts.versions(admin.id).length, 1);
  // Au-delà de quarante, les plus anciennes sortent ; des jours passés, la première de chaque jour suffit.
  fs.rmSync(profile('versions'), { recursive: true, force: true });
  const now = Date.now(), DAY = 864e5, put = (at, why) => writeJSON(profile('versions', `${at}-${why}.json`), accounts.profile(admin.id).config);
  for (let i = 0; i < 4; i++) put(now - 3 * DAY - i * 3600e3 * 0.1, 'jour');
  for (let i = 0; i < 45; i++) put(now - 2 * DAY - i * 1000, 'importation');
  accounts.keepVersion(admin.id, 'jour');
  const kept = accounts.versions(admin.id);
  assert.ok(kept.length <= 40, String(kept.length));
  assert.equal(kept[0].why, 'jour');
  assert.ok(kept.filter((v) => v.why === 'jour' && v.at < now - DAY).length <= 1);
});

test('texte des articles gardés : avec la liste, borné, retiré avec l’article', (t) => {
  const { dir, admin, profile } = installation(t, { backup: false }), accounts = new Accounts(dir), page = (n) => ({ title: 'Un titre', blocks: Array.from({ length: n }, () => ({ type: 'p', text: 'x'.repeat(1000) })) });
  accounts.keepText(admin.id, 'a', page(2));
  assert.equal(accounts.savedText(admin.id, 'a'), null, 'pas dans la liste : rien n’est gardé');
  accounts.keepArticle(admin.id, { id: 'a', title: 'Un titre', link: 'https://exemple.test/a' });
  accounts.keepText(admin.id, 'a', page(2));
  assert.equal(accounts.savedText(admin.id, 'a').blocks.length, 2);
  accounts.keepText(admin.id, 'a', page(2000));
  assert.ok(fs.statSync(profile('texts', fs.readdirSync(profile('texts'))[0])).size < 320e3);
  accounts.dropArticles(admin.id, ['a']);
  assert.deepEqual([accounts.savedText(admin.id, 'a'), fs.readdirSync(profile('texts'))], [null, []]);
  fs.mkdirSync(profile('versions'), { recursive: true });
  fs.chmodSync(profile('texts'), 0o000);
  const told = inaccessible(dir);
  fs.chmodSync(profile('texts'), 0o700);
  assert.ok(process.getuid?.() === 0 || told.some((x) => x.endsWith('texts')), 'un dossier illisible est signalé au démarrage');
});

test('copie d’un profil ou d’une section : ni mot de passe de boîte, ni de compte CalDAV', (t) => {
  const { dir, admin } = installation(t, { backup: false }), accounts = new Accounts(dir), other = accounts.create({ name: 'Autre', password: PASSWORD });
  const agenda = newSection('calendar', { title: 'Agenda' }), config = structuredClone(accounts.profile(admin.id).config);
  agenda.calendar.calendars = [{ ...calendarSource('Compte', 'https://dav.test', 'caldav'), user: 'alex', password: 'mdp' }, calendarSource('Lien', 'https://agenda.test/a.ics')];
  config.sections.push(agenda);
  accounts.saveConfig(admin.id, config);
  const passwords = (id) => accounts.profile(id).config.sections.filter((s) => s.title === 'Agenda').map((s) => s.calendar.calendars.map((c) => [c.user, c.password, c.url]));
  const expected = [['alex', '', 'https://dav.test'], ['', '', 'https://agenda.test/a.ics']];
  accounts.addSection(other.id, accounts.profile(admin.id).config.sections.at(-1));
  assert.deepEqual(passwords(other.id), [expected]);
  accounts.copyProfile(admin.id, other.id);
  assert.deepEqual(passwords(other.id), [expected]);
  assert.equal(passwords(admin.id)[0][0][1], 'mdp', 'l’original garde le sien');
});
