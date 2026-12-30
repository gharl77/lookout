// Envoi d'un fichier par morceau (les MP3 du balado) : le fichier est refermé même si le client coupe en cours de route.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pipeFile } from '../lib/files.js';

test('un téléchargement interrompu par le client referme le fichier', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-flux-')), file = path.join(dir, 'episode.mp3'), size = 20e6;
  fs.writeFileSync(file, Buffer.alloc(size));
  let stream = null;
  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Length': size }); stream = pipeFile(file, res); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  // Safari, ou une app de balados : quelques octets, puis la connexion est coupée (saut dans l'épisode, pause, fermeture).
  await new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: server.address().port }, (res) => res.once('data', () => { req.destroy(); resolve(); }));
    req.on('error', () => {});
  });
  for (let i = 0; i < 100 && !stream.destroyed; i++) await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(stream.destroyed, true, 'le fichier reste ouvert');
});

test('un morceau demandé est envoyé tel quel, et le fichier refermé à la fin', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-flux-')), file = path.join(dir, 'episode.mp3');
  fs.writeFileSync(file, '0123456789');
  let stream = null;
  const server = http.createServer((req, res) => { res.writeHead(206); stream = pipeFile(file, res, { start: 2, end: 5 }); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const text = await (await fetch(`http://127.0.0.1:${server.address().port}/`)).text();
  assert.equal(text, '2345');
  assert.equal(stream.destroyed, true);
});
