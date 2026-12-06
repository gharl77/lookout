// Clés d'accès : un authentificateur simulé crée une clé, se connecte, puis triche de toutes les façons.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { challenge, readCBOR, publicKeyOf, verifyRegistration, verifyAssertion } from '../lib/passkeys.js';
import { newer, Updates } from '../lib/updates.js';
import { Accounts } from '../lib/accounts.js';

const sha = (x) => crypto.createHash('sha256').update(x).digest(), b64 = (x) => Buffer.from(x).toString('base64url');
// --- CBOR, dans l'autre sens ---
const head = (major, n) => (n < 24 ? Buffer.from([(major << 5) | n]) : n < 256 ? Buffer.from([(major << 5) | 24, n]) : Buffer.from([(major << 5) | 25, n >> 8, n & 255]));
const cbor = (v) => (typeof v === 'number' ? head(v < 0 ? 1 : 0, v < 0 ? -1 - v : v) : typeof v === 'string' ? Buffer.concat([head(3, Buffer.byteLength(v)), Buffer.from(v)])
  : Buffer.isBuffer(v) ? Buffer.concat([head(2, v.length), v]) : Buffer.concat([head(5, v.size), ...[...v].flatMap(([k, x]) => [cbor(k), cbor(x)])]));
const clientData = (type, value, origin) => b64(JSON.stringify({ type, challenge: value, origin, crossOrigin: false }));
function authData(host, { flags = 5, counter = 0, credential = null } = {}) {
  const counted = Buffer.alloc(4);
  counted.writeUInt32BE(counter);
  return Buffer.concat([sha(host), Buffer.from([flags | (credential ? 64 : 0)]), counted, ...(credential ? [Buffer.alloc(16), Buffer.from([credential.id.length >> 8, credential.id.length & 255]), credential.id, credential.cose] : [])]);
}
/** Appareil simulé : une paire de clés, et ce qu'il répondrait. */
function device(kind = 'EC') {
  const { publicKey, privateKey } = kind === 'EC' ? crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }) : kind === 'OKP' ? crypto.generateKeyPairSync('ed25519') : crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' }), bin = (x) => Buffer.from(x, 'base64url'), id = crypto.randomBytes(20);
  const cose = cbor(kind === 'EC' ? new Map([[1, 2], [3, -7], [-1, 1], [-2, bin(jwk.x)], [-3, bin(jwk.y)]]) : kind === 'OKP' ? new Map([[1, 1], [3, -8], [-1, 6], [-2, bin(jwk.x)]]) : new Map([[1, 3], [3, -257], [-1, bin(jwk.n)], [-2, bin(jwk.e)]]));
  return { id, register: (user, host = 'lookout.test', { origin = `https://${host}`, flags } = {}) => ({ clientDataJSON: clientData('webauthn.create', challenge('create', user), origin),
    attestationObject: b64(cbor(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', authData(host, { flags, credential: { id, cose } })]]))) }),
  sign: (value, { host = 'lookout.test', origin = `https://${host}`, counter = 0, flags, type = 'webauthn.get' } = {}) => {
    const data = authData(host, { flags, counter }), client = clientData(type, value, origin);
    return { clientDataJSON: client, authenticatorData: b64(data), signature: b64(crypto.sign(kind === 'OKP' ? null : 'sha256', Buffer.concat([data, sha(Buffer.from(client, 'base64url'))]), privateKey)) };
  } };
}

test('une clé créée sert à se connecter (P-256, Ed25519, RSA)', () => {
  for (const kind of ['EC', 'OKP', 'RSA']) {
    const d = device(kind), known = verifyRegistration(d.register('u1'), 'u1', 'lookout.test');
    assert.deepEqual([known.rpId, known.publicKey.kty, known.id], ['lookout.test', kind, b64(d.id)]);
    assert.equal(verifyAssertion(d.sign(challenge('get')), known), 0, kind);
  }
});

test('une avalanche de défis anonymes venue d’une adresse ne chasse ni ceux des autres ni ceux d’inscription', () => {
  const d = device(), known = verifyRegistration(d.register('u1'), 'u1', 'lookout.test');
  const mine = challenge('get', null, Date.now(), '192.0.2.1'), creating = challenge('create', 'u1');
  for (let i = 0; i < 3000; i++) challenge('get', null, Date.now(), '203.0.113.9');
  assert.equal(verifyAssertion(d.sign(mine), known), 0);
  assert.ok(verifyRegistration({ ...device().register('u1'), clientDataJSON: clientData('webauthn.create', creating, 'https://lookout.test') }, 'u1', 'lookout.test'));
});

test('une création douteuse est refusée : autre adresse, autre profil, personne non vérifiée, défi réutilisé', () => {
  const d = device(), no = /n’a pas été acceptée|a expiré/;
  assert.throws(() => verifyRegistration(d.register('u1'), 'u2', 'lookout.test'), no);
  assert.throws(() => verifyRegistration(d.register('u1', 'autre.test'), 'u1', 'lookout.test'), no);
  assert.throws(() => verifyRegistration(d.register('u1', 'lookout.test', { origin: 'http://lookout.test' }), 'u1', 'lookout.test'), no, 'sans HTTPS');
  assert.throws(() => verifyRegistration(d.register('u1', 'lookout.test', { flags: 1 }), 'u1', 'lookout.test'), no, 'sans Face ID ni code');
  const answer = d.register('u1');
  verifyRegistration(answer, 'u1', 'lookout.test');
  assert.throws(() => verifyRegistration(answer, 'u1', 'lookout.test'), no);
  for (const broken of [null, {}, { clientDataJSON: '???' }, { ...d.register('u1'), attestationObject: 'AAAA' }, { ...d.register('u1'), attestationObject: b64(Buffer.alloc(3000, 0x9f)) }]) assert.throws(() => verifyRegistration(broken, 'u1', 'lookout.test'), no);
});

test('une connexion douteuse est refusée : signature, défi, adresse, compteur qui recule', () => {
  const d = device(), other = device(), known = verifyRegistration(d.register('u1'), 'u1', 'lookout.test'), no = /n’a pas été acceptée|a expiré/;
  assert.throws(() => verifyAssertion(other.sign(challenge('get')), known), no, 'signée par une autre clé');
  assert.throws(() => verifyAssertion(d.sign('inventé'), known), no);
  assert.throws(() => verifyAssertion(d.sign(challenge('create', 'u1')), known), no, 'défi d’une création');
  assert.throws(() => verifyAssertion(d.sign(challenge('get'), { origin: 'https://lookout.test.mechant.ca' }), known), no);
  assert.throws(() => verifyAssertion(d.sign(challenge('get'), { host: 'mechant.ca', origin: 'https://lookout.test' }), known), no);
  assert.throws(() => verifyAssertion(d.sign(challenge('get'), { flags: 1 }), known), no);
  assert.throws(() => verifyAssertion(d.sign(challenge('get'), { type: 'webauthn.create' }), known), no);
  const value = challenge('get'), answer = d.sign(value);
  assert.equal(verifyAssertion(answer, known), 0);
  assert.throws(() => verifyAssertion(answer, known), no, 'rejouée');
  assert.equal(verifyAssertion(d.sign(challenge('get'), { counter: 7 }), { ...known, counter: 6 }), 7);
  for (const counter of [5, 6, 0]) assert.throws(() => verifyAssertion(d.sign(challenge('get'), { counter }), { ...known, counter: 6 }), no);
  // Une proposition faite dans le champ du nom attend un moment, mais pas sans fin ; le refus dit alors quoi faire.
  assert.equal(verifyAssertion(d.sign(challenge('get', null, Date.now() - 14 * 60e3)), known), 0);
  assert.throws(() => verifyAssertion(d.sign(challenge('get', null, Date.now() - 16 * 60e3)), known), /a expiré/, 'défi expiré');
});

test('CBOR : lu sans s’y perdre, refusé s’il est tronqué ou démesuré', () => {
  assert.deepEqual(readCBOR(cbor(new Map([[1, -7], ['a', Buffer.from('xy')]]))).value, new Map([[1, -7], ['a', Buffer.from('xy')]]));
  for (const bytes of [Buffer.alloc(0), Buffer.from([0x58]), Buffer.from([0x58, 200, 1]), Buffer.from([0xbf]), Buffer.from([0x9b, 255, 255, 255, 255, 255, 255, 255, 255]), Buffer.from(new Array(40).fill(0x81))]) assert.throws(() => readCBOR(bytes));
  assert.throws(() => publicKeyOf(new Map([[1, 2], [3, -7], [-1, 2]])));
});

test('comptes : clés ajoutées, montrées sans leur clé publique, retirées ; un mot de passe redonné par un administrateur les efface', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-cles-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const accounts = new Accounts(dir), admin = accounts.create({ name: 'Alex', password: 'motdepasse-1' }), sam = accounts.create({ name: 'Sam', password: 'motdepasse-2' }), d = device();
  accounts.addPasskey(sam.id, verifyRegistration(d.register(sam.id), sam.id, 'lookout.test'), '  iPhone ');
  assert.deepEqual(accounts.passkeys(sam.id).map((k) => [k.label, k.rpId, k.publicKey, k.lastUsedAt]), [['iPhone', 'lookout.test', undefined, null]]);
  assert.throws(() => accounts.addPasskey(admin.id, { id: b64(d.id), rpId: 'x', publicKey: {}, counter: 0 }, 'x'), /déjà enregistrée/);
  const login = (id, answer) => accounts.loginWithPasskey(id, (key) => verifyAssertion(answer, key), '1.2.3.4');
  assert.equal(login(b64(d.id), d.sign(challenge('get'), { counter: 3 })).id, sam.id);
  assert.ok(accounts.passkeys(sam.id)[0].lastUsedAt);
  assert.throws(() => login('inconnue', {}), /n’est plus connue/);
  assert.equal(accounts.user(new Accounts(dir).login ? sam.id : '').passkeys.length, 1);
  const saved = accounts.exportAll();
  await accounts.update(sam.id, { password: 'autre-motdepasse' }, null, true);
  assert.deepEqual(accounts.passkeys(sam.id), []);
  accounts.restoreAll(JSON.parse(JSON.stringify(saved)));
  assert.equal(accounts.passkeys(sam.id).length, 1, 'une sauvegarde les reprend');
  assert.deepEqual(accounts.removePasskey(sam.id, b64(d.id)), []);
  let refused = 0;
  for (let i = 0; i < 25; i++) try { login('inconnue', {}); } catch (error) { if (/Trop/.test(error.message)) refused++; }
  assert.ok(refused >= 4, 'les essais sont limités');
});

test('nouvelle version : comparée nombre par nombre, demandée une fois par jour, seulement si on le veut', async (t) => {
  for (const [a, b, expected] of [['2026.12.1', '2026.11.16', true], ['2026.11.16', '2026.11.16', false], ['2026.11.9', '2026.11.16', false], ['2027.1.1', '2026.12.30', true], ['v2026.12.2', '2026.12.1', true], ['2026.12', '2026.12.0', false], ['abc', '2026.1.1', false]]) assert.equal(newer(a, b), expected, `${a} > ${b}`);
  const real = globalThis.fetch;
  let asked = 0, allowed = true;
  globalThis.fetch = async () => { asked++; return new Response(JSON.stringify({ tag_name: '2026.12.3', html_url: 'https://github.com/gharl77/lookout/releases/tag/2026.12.3' })); };
  t.after(() => { globalThis.fetch = real; });
  const updates = new Updates('2026.12.1', () => allowed);
  assert.deepEqual(await updates.check(), { version: '2026.12.3', url: 'https://github.com/gharl77/lookout/releases/tag/2026.12.3' });
  await updates.check();
  assert.equal(asked, 1);
  allowed = false;
  assert.equal(updates.available, null);
  assert.equal(await new Updates('2026.12.3', () => true).check(), null, 'déjà à jour');
});
