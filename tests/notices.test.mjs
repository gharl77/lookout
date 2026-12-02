// Journal des notifications : gardé par profil, et relu si son fichier change (une sauvegarde restaurée).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Notices } from '../lib/notices.js';

test('le journal suit son fichier : ce qu’on y ajoute, ce qu’une restauration y remet', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-journal-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = (id) => path.join(dir, `${id}.json`), notices = new Notices(file);
  notices.add('p1', { kind: 'alert', title: 'Avertissement de neige', body: '20 cm' }, { devices: 1, delivered: 1 });
  assert.deepEqual(notices.list('p1').list.map((x) => x.title), ['Avertissement de neige']);
  assert.equal(notices.unseen('p1'), 1);
  // Restauration : le fichier est remplacé par celui d'une sauvegarde.
  fs.writeFileSync(file('p1'), JSON.stringify({ seenAt: 0, list: [{ id: 'a', at: Date.now() - 1000, kind: 'goal', title: 'But', body: '' }, { id: 'b', at: Date.now() - 2000, kind: 'task', title: 'Bac bleu', body: '' }] }));
  assert.deepEqual(notices.list('p1').list.map((x) => x.title), ['But', 'Bac bleu']);
  notices.add('p1', { kind: 'event', title: 'Dentiste' });
  assert.deepEqual(notices.list('p1').list.map((x) => x.title), ['Dentiste', 'But', 'Bac bleu'], 'l’ajout suit la version restaurée');
  notices.seen('p1');
  assert.equal(notices.unseen('p1'), 0);
  assert.equal(JSON.parse(fs.readFileSync(file('p1'), 'utf8')).list.length, 3);
});
