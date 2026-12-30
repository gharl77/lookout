// Mot de passe oublié, sur un vrai serveur : ce qui donnait accès au profil avant la remise ne sert plus après.
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareReset } from '../lib/reset.js';
import { startLookout } from './fixtures/serveur.mjs';

test('mot de passe oublié : le fil de balado et la clé de widget d’avant ne répondent plus, le nouveau mot de passe choisi', async (t) => {
  const { ask, post, data, base } = await startLookout(t);
  const feed = new URL((await post('/api/podcast/feed', {})).body.feed).pathname;
  const { made } = (await post('/api/widget/key', {})).body;
  assert.equal((await fetch(base + feed)).status, 200);
  assert.equal((await fetch(`${base}/widget?n=2`, { headers: { authorization: `Bearer ${made}` } })).status, 200);
  const { password } = prepareReset(data, 'essai');
  assert.equal((await post('/api/auth/login', { name: 'essai', password })).status, 200);
  assert.equal((await post('/api/auth/password', { next: 'nouveau-mot-de-passe-5678' })).status, 200);
  assert.equal((await ask('/api/auth')).body.auth?.user?.mustChangePassword ?? false, false);
  assert.equal((await fetch(base + feed)).status, 404, 'le fil d’avant répond encore');
  assert.equal((await fetch(`${base}/widget?n=2`, { headers: { authorization: `Bearer ${made}` } })).status, 401, 'la clé de widget d’avant répond encore');
  // Un nouveau fil se demande, à une nouvelle adresse.
  assert.notEqual(new URL((await post('/api/podcast/feed', {})).body.feed).pathname, feed);
});

test('en IPv6, l’appareil déjà connecté n’est pas enfermé dehors par les mauvais essais des autres', async (t) => {
  const { ask } = await startLookout(t);
  const login = (password, from) => ask('/api/auth/login', { method: 'POST', body: { name: 'essai', password }, headers: { 'x-forwarded-for': from } });
  // La maison, en IPv6 : une session y est ouverte.
  assert.equal((await login('mot-de-passe-essai-1234', '2001:db8:1:2::abcd')).status, 200);
  // Quelqu'un qui connaît le nom du profil : trente mauvais mots de passe, d'un peu partout.
  for (let i = 0; i < 30; i++) assert.equal((await login('faux', `203.0.113.${i + 1}`)).status, 401);
  assert.equal((await login('mot-de-passe-essai-1234', '198.51.100.7')).status, 429);   // le nom est fermé aux inconnus
  // Le propriétaire, lui, entre encore : même bloc /64, l'adresse de l'appareil y change à sa guise.
  assert.equal((await login('mot-de-passe-essai-1234', '2001:db8:1:2::ef01')).status, 200);
});
