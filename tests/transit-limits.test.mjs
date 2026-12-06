// Bornes de lecture d'un horaire GTFS : un fichier piégé ne prend ni des minutes de calcul ni toute la mémoire.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { initTransit, readFeed, eachRow } from '../lib/transit.js';
import { zip, FEED } from './fixtures/gtfs.mjs';

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-transit-limits-'));
initTransit(DIR);
test.after(() => fs.rmSync(DIR, { recursive: true, force: true }));

/** Un texte découpé en morceaux de `size` caractères, comme les rend la décompression. */
const pieces = (text, size) => { const out = []; for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size)); return out; };
const read = async (chunks) => { const rows = []; await eachRow(Readable.from(chunks), () => (f) => rows.push(f)); return rows; };
const feedWith = (name, change) => FEED.map(([file, content]) => [file, file.endsWith(name) ? change(content) : content]);

test('CSV : des guillemets jamais refermés sur des millions de sauts de ligne se lisent ou s’arrêtent vite', async () => {
  // Sous la borne : une seule ligne, lue en un temps linéaire.
  let t0 = performance.now();
  const rows = await read(pieces(`a,b\n1,"${'\n'.repeat(3.9e6)}`, 16384));
  assert.ok(performance.now() - t0 < 1000, `lu en ${Math.round(performance.now() - t0)} ms`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0][1].length, 3.9e6);
  // Au-delà : refusé, en petits morceaux comme d'un seul tenant.
  for (const size of [16384, 5e6]) {
    t0 = performance.now();
    await assert.rejects(read(pieces(`a,b\n1,"${'\n'.repeat(4.5e6)}`, size)), /Archive GTFS illisible/);
    assert.ok(performance.now() - t0 < 1000, `refusé en ${Math.round(performance.now() - t0)} ms`);
  }
  // Beaucoup de guillemets sur une très longue ligne : pas de relecture à chaque paire.
  t0 = performance.now();
  const quoted = await read(pieces(`a,b\n1,${'"x""y",'.repeat(4e5)}z\n2,fin\n`, 16384));
  assert.ok(performance.now() - t0 < 1000);
  assert.equal(quoted.length, 2);
  assert.equal(quoted[0][1], 'x"y');
  assert.deepEqual(quoted[1], ['2', 'fin']);
});

test('CSV : un fichier ordinaire se lit pareil, quel que soit le découpage en morceaux', async () => {
  const text = '﻿Nom,Texte,Autre\r\n1,"x, y",a\r\n2,"il a dit ""bonjour""",b\n3,"deux\nlignes\r\net trois",c\n\n4,fin,\n5,"""",""\n6,"a""\n""b",z\r\n7,dernier,sans fin';
  const expected = [['1', 'x, y', 'a'], ['2', 'il a dit "bonjour"', 'b'], ['3', 'deux\nlignes\r\net trois', 'c'], ['4', 'fin', ''], ['5', '"', ''],
    ['6', 'a"\n"b', 'z'], ['7', 'dernier', 'sans fin']];
  for (const size of [1, 2, 3, 5, 7, 11, text.length]) assert.deepEqual(await read(pieces(text, size)), expected, `morceaux de ${size}`);
});

test('index : un arrêt absent de stops.txt ne compte pas, ni sa direction', async () => {
  const unknown = Array.from({ length: 5000 }, (_, i) => `T1,08:00:00,08:00:00,FANTOME${i},${10 + i},,Direction fantôme ${i}\n`).join('');
  const file = path.join(DIR, 'fantomes.zip');
  fs.writeFileSync(file, zip(feedWith('stop_times.txt', (content) => content + unknown)));
  const plain = path.join(DIR, 'ordinaire.zip');
  fs.writeFileSync(plain, zip(FEED));
  const [index, reference] = [await readFeed(file, null, 'v1'), await readFeed(plain, null, 'v1')];
  assert.deepEqual(index, reference);
  assert.ok(!index.combos.some(([, sign]) => sign.startsWith('Direction fantôme')));
});

test('horaire : trop de plages « à fréquence » pour un trajet s’arrêtent à une borne claire', async () => {
  const many = Array.from({ length: 1001 }, (_, i) => `T4,07:00:${String(i % 60).padStart(2, '0')},09:00:00,600\n`).join('');
  const file = path.join(DIR, 'frequences.zip');
  fs.writeFileSync(file, zip(feedWith('frequencies.txt', (content) => content + many)));
  await assert.rejects(readFeed(file, ['S1'], 'v1'), /Horaire GTFS trop volumineux/);
  // Mille plages en tout, c'est encore un horaire.
  fs.writeFileSync(file, zip(feedWith('frequencies.txt', (content) => content + many.split('\n').slice(0, 999).join('\n') + '\n')));
  assert.equal((await readFeed(file, ['P1'], 'v1')).frequencies.T4.windows.length, 1000);
});
