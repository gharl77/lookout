// Sauvegardes automatiques : une par jour, les plus anciennes retirées, noms de fichiers contrôlés.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Backups } from '../lib/backups.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-backups-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const accounts = { hasUsers: true, exportAll: () => ({ format: 'lookout-backup', createdAt: new Date().toISOString(), users: [{ id: 'a' }, { id: 'b' }] }) };
const day = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

test('une sauvegarde est écrite, listée et relue', () => {
  const backups = new Backups(dir, accounts, 3);
  assert.equal(backups.due(new Date(2026, 10, 23, 4)), true);
  const name = backups.create();
  assert.equal(name, `lookout-${day(new Date())}.json`);
  const [file] = backups.list();
  assert.equal(file.users, 2);
  assert.equal(backups.read(name).format, 'lookout-backup');
  assert.equal(fs.statSync(path.join(dir, 'backups', name)).mode & 0o077, 0);   // lisible par le serveur seulement
  assert.equal(backups.due(new Date()), false);
});

test('seules les plus récentes sont gardées', () => {
  const backups = new Backups(dir, accounts, 3);
  for (const old of ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04']) fs.writeFileSync(path.join(dir, 'backups', `lookout-${old}.json`), '{}');
  backups.create();
  const names = backups.list().map((f) => f.name);
  assert.equal(names.length, 3);
  assert.equal(names[0], `lookout-${day(new Date())}.json`);
  assert.ok(!names.includes('lookout-2026-01-01.json'));
});

test('un nom de fichier fantaisiste est refusé', () => {
  const backups = new Backups(dir, accounts);
  assert.throws(() => backups.read('../users.json'), /introuvable/);
  assert.throws(() => backups.read('lookout-2020-01-01.json'), /introuvable/);
});

test('avant 3 h, la sauvegarde de la veille suffit ; sans compte, rien n’est écrit', () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-backups-'));
  const backups = new Backups(empty, { hasUsers: false, exportAll: () => ({}) });
  assert.equal(backups.create(), null);
  fs.mkdirSync(path.join(empty, 'backups'));
  fs.writeFileSync(path.join(empty, 'backups', 'lookout-2026-11-22.json'), '{}');
  assert.equal(backups.due(new Date(2026, 10, 23, 1)), false);
  assert.equal(backups.due(new Date(2026, 10, 23, 3, 5)), true);
  assert.equal(backups.due(new Date(2026, 10, 25, 1)), true);   // plus d'un jour de retard : on n'attend pas
  fs.rmSync(empty, { recursive: true, force: true });
});

/** Installation factice, avec les messages annoncés aux administrateurs. */
function installation(t, copyDir) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-backups-')), told = [], real = [console.error, console.log];
  console.error = console.log = () => {};
  t.after(() => { [console.error, console.log] = real; fs.rmSync(root, { recursive: true, force: true }); });
  const copy = copyDir === undefined ? path.join(root, 'ailleurs', 'lookout') : copyDir && path.join(root, copyDir);
  return { root, copy, told, backups: new Backups(root, { ...accounts, tell: (to, key, ...args) => told.push([to, key, ...args]) }, 3, copy) };
}

test('second dossier : chaque sauvegarde y est recopiée, y compris celles manquées, et les anciennes retirées', (t) => {
  const { root, copy, backups, told } = installation(t), here = () => fs.readdirSync(copy).sort();
  backups.run();
  assert.deepEqual(here(), [`lookout-${day(new Date())}.json`]);
  assert.equal(fs.statSync(path.join(copy, here()[0])).mode & 0o077, 0);
  for (const old of ['2026-01-01', '2026-01-02', '2026-01-03']) fs.writeFileSync(path.join(root, 'backups', `lookout-${old}.json`), '{"format":"lookout-backup"}');
  fs.writeFileSync(path.join(copy, 'lookout-2025-12-31.json'), '{}');
  fs.writeFileSync(path.join(copy, 'autre-fichier.json'), '{}');
  backups.run();
  assert.equal(here().length, 3, 'pas de nouvelle sauvegarde : le second dossier n’est pas touché');
  new Backups(root, accounts, 3, copy).run();   // au démarrage suivant, tout est vérifié
  assert.deepEqual(here(), ['autre-fichier.json', 'lookout-2026-01-02.json', 'lookout-2026-01-03.json', `lookout-${day(new Date())}.json`], 'un fichier étranger n’est pas touché');
  const stamp = fs.statSync(path.join(copy, here()[1])).mtimeMs;
  new Backups(root, accounts, 3, copy).run();
  assert.equal(fs.statSync(path.join(copy, here()[1])).mtimeMs, stamp, 'rien n’est recopié pour rien');
  fs.rmSync(path.join(copy, here()[1]));
  backups.now();
  assert.equal(here().length, 4);
  const { copy: report, error, files } = backups.report();
  assert.deepEqual([report.dir, report.count, report.day, report.error, error, files.length], [copy, 3, day(new Date()), null, null, 3]);
  assert.deepEqual(told, []);
});

test('un échec est annoncé une fois, montré tant qu’il dure, puis oublié', (t) => {
  const { root, copy, backups, told } = installation(t);
  fs.writeFileSync(path.join(root, 'ailleurs'), 'un fichier à la place du dossier');
  backups.run();
  backups.run();
  assert.equal(told.length, 1);
  assert.equal(told[0][0], 'admin');
  assert.match(told[0][1], /second dossier/);
  assert.equal(backups.report().copy.error, 'un fichier porte le nom de ce dossier', 'la cause est dite simplement');
  assert.equal(told[0][2], 'un fichier porte le nom de ce dossier');
  assert.equal(backups.report().error, null, 'la sauvegarde elle-même est faite');
  assert.equal(backups.report().files.length, 1);
  fs.rmSync(path.join(root, 'ailleurs'));
  backups.run();
  assert.equal(backups.report().copy.error, null);
  assert.equal(fs.readdirSync(copy).length, 1);
});

test('sauvegarde impossible : annoncée, et dite tout de suite à qui la demande', (t) => {
  const { root, backups, told } = installation(t, '');
  fs.writeFileSync(path.join(root, 'backups'), 'un fichier à la place du dossier');
  backups.run();
  assert.match(told[0][1], /sauvegarde automatique/);
  assert.ok(backups.report().error);
  assert.equal(backups.report().copy, null);
  assert.throws(() => backups.now(), /La sauvegarde a échoué/);
  fs.rmSync(path.join(root, 'backups'));
  backups.now();
  assert.equal(backups.report().error, null);
});
