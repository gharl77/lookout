// Clés d'accès (WebAuthn) : se connecter avec Face ID, Touch ID, le code de l'appareil ou une clé de sécurité. Le serveur ne
// garde qu'une clé publique ; la clé privée ne quitte jamais l'appareil, et elle ne sert qu'à l'adresse où elle a été créée.
import crypto from 'node:crypto';
import { UserError } from './util.js';

const TTL = 15 * 60e3, MAX_CHALLENGES = 2000;
export const b64 = (bytes) => Buffer.from(bytes).toString('base64url');
const bytesOf = (text) => Buffer.from(String(text ?? ''), 'base64url');
const sha256 = (data) => crypto.createHash('sha256').update(data).digest();
const refused = (why) => Object.assign(new UserError('Cette clé d’accès n’a pas été acceptée'), { why });

// --- Défis : des nombres au hasard, à usage unique ---
// Les défis de connexion se demandent sans compte : chaque adresse n'en garde que quelques-uns, pour qu'une seule ne chasse pas
// ceux des autres. Ceux d'inscription (personne connectée) sont gardés à part : une avalanche anonyme ne les touche pas.
const PER_SOURCE = 10;
const stores = { get: new Map(), create: new Map() };   // défi -> { kind, userID, source, expires }
export function challenge(kind, userID = null, now = Date.now(), source = '') {
  const challenges = stores[kind];
  for (const [key, entry] of challenges) if (entry.expires < now) challenges.delete(key);
  const same = [...challenges].filter(([, entry]) => entry.source === source && entry.userID === userID);
  for (const [key] of same.slice(0, Math.max(0, same.length - PER_SOURCE + 1))) challenges.delete(key);
  while (challenges.size >= MAX_CHALLENGES) challenges.delete(challenges.keys().next().value);
  const value = b64(crypto.randomBytes(32));
  challenges.set(value, { kind, userID, source, expires: now + TTL });
  return value;
}
function take(value, kind, userID, now = Date.now()) {
  const challenges = stores[kind] ?? new Map(), entry = challenges.get(value);
  challenges.delete(value);
  if (!entry || entry.kind !== kind || entry.userID !== userID || entry.expires < now) throw Object.assign(new UserError('Cette demande a expiré. Recommencez.'), { why: 'défi inconnu ou expiré' });
}

// --- CBOR : le strict nécessaire pour lire ce qu'envoie un authentificateur ---
/** Lit une valeur CBOR : { value, end }. Les clés d'un objet sont des nombres ou des textes (Map). */
export function readCBOR(bytes, start = 0, depth = 0) {
  if (depth > 8) throw refused('données trop imbriquées');
  let at = start;
  const need = (n) => { if (at + n > bytes.length) throw refused('données tronquées'); };
  need(1);
  const head = bytes[at++], major = head >> 5, info = head & 31;
  let size = info;
  if (info === 24) { need(1); size = bytes[at]; at += 1; } else if (info === 25) { need(2); size = bytes.readUInt16BE(at); at += 2; } else if (info === 26) { need(4); size = bytes.readUInt32BE(at); at += 4; } else if (info > 26) throw refused('longueur non prise en charge');
  if (major === 0) return { value: size, end: at };
  if (major === 1) return { value: -1 - size, end: at };
  if (major === 2 || major === 3) { need(size); const part = bytes.subarray(at, at + size); return { value: major === 2 ? part : part.toString('utf8'), end: at + size }; }
  if (major === 4 || major === 5) {
    if (size > 64) throw refused('données trop longues');
    const out = major === 4 ? [] : new Map();
    for (let i = 0; i < size; i++) {
      const first = readCBOR(bytes, at, depth + 1);
      at = first.end;
      if (major === 4) { out.push(first.value); continue; }
      const second = readCBOR(bytes, at, depth + 1);
      at = second.end;
      out.set(first.value, second.value);
    }
    return { value: out, end: at };
  }
  if (major === 7 && info >= 20 && info <= 22) return { value: [false, true, null][info - 20], end: at };
  throw refused('type non pris en charge');
}

/** Clé publique COSE -> JWK. Courbes P-256 (ES256) et Ed25519, RSA (RS256). */
export function publicKeyOf(cose) {
  const get = (k) => cose.get(k), bin = (k) => { const v = get(k); if (!Buffer.isBuffer(v) && !(v instanceof Uint8Array)) throw refused('clé illisible'); return b64(v); };
  if (get(1) === 2 && get(3) === -7 && get(-1) === 1) return { kty: 'EC', crv: 'P-256', x: bin(-2), y: bin(-3) };
  if (get(1) === 1 && get(3) === -8 && get(-1) === 6) return { kty: 'OKP', crv: 'Ed25519', x: bin(-2) };
  if (get(1) === 3 && get(3) === -257) return { kty: 'RSA', n: bin(-1), e: bin(-2) };
  throw refused('algorithme non pris en charge');
}
export const ALGORITHMS = [-7, -8, -257].map((alg) => ({ type: 'public-key', alg }));

/** Données de l'authentificateur : adresse visée, présence et vérification de la personne, compteur, clé créée. */
function readAuthData(bytes) {
  if (bytes.length < 37) throw refused('données tronquées');
  const flags = bytes[32], out = { rpIdHash: bytes.subarray(0, 32), present: (flags & 1) !== 0, verified: (flags & 4) !== 0, counter: bytes.readUInt32BE(33) };
  if (flags & 64) {
    if (bytes.length < 55) throw refused('données tronquées');
    const length = bytes.readUInt16BE(53), id = bytes.subarray(55, 55 + length);
    if (!length || length > 1023 || id.length !== length) throw refused('identifiant illisible');
    out.credential = { id, publicKey: publicKeyOf(readCBOR(bytes, 55 + length).value) };
  }
  return out;
}

/** Ce que le navigateur a signé : le bon type, le bon défi, une origine sûre. Renvoie le nom d'hôte de l'origine. */
function readClientData(text, type, kind, userID) {
  let data;
  try { data = JSON.parse(bytesOf(text).toString('utf8')); } catch { throw refused('données illisibles'); }
  if (data.type !== type || data.crossOrigin === true) throw refused('type inattendu');
  take(String(data.challenge), kind, userID);
  let origin;
  try { origin = new URL(String(data.origin)); } catch { throw refused('origine illisible'); }
  if (origin.protocol !== 'https:' && origin.hostname !== 'localhost') throw refused('origine non sûre');
  return origin.hostname;
}
const sameHost = (hash, host) => { const wanted = sha256(host); return hash.length === wanted.length && crypto.timingSafeEqual(hash, wanted); };

/** Vérifie la création d'une clé. Renvoie ce qu'il faut garder : { id, rpId, publicKey, counter }. `host` : celui de ce serveur. */
export function verifyRegistration(answer, userID, host) {
  const origin = readClientData(answer?.clientDataJSON, 'webauthn.create', 'create', userID);
  if (origin !== host) throw refused('autre adresse');
  const object = readCBOR(bytesOf(answer?.attestationObject)).value;
  if (!(object instanceof Map) || !object.get('authData')) throw refused('données illisibles');
  const data = readAuthData(Buffer.from(object.get('authData')));
  if (!sameHost(data.rpIdHash, host) || !data.present || !data.verified || !data.credential) throw refused('personne non vérifiée');
  return { id: b64(data.credential.id), rpId: host, publicKey: data.credential.publicKey, counter: data.counter };
}

/** Vérifie une connexion avec la clé gardée (`known`). Renvoie le nouveau compteur. */
export function verifyAssertion(answer, known) {
  const origin = readClientData(answer?.clientDataJSON, 'webauthn.get', 'get', null);
  if (origin !== known.rpId) throw refused('autre adresse');
  const raw = bytesOf(answer?.authenticatorData), data = readAuthData(raw);
  if (!sameHost(data.rpIdHash, known.rpId) || !data.present || !data.verified) throw refused('personne non vérifiée');
  const key = crypto.createPublicKey({ format: 'jwk', key: known.publicKey }), signed = Buffer.concat([raw, sha256(bytesOf(answer.clientDataJSON))]);
  if (!crypto.verify(known.publicKey.kty === 'OKP' ? null : 'sha256', signed, key, bytesOf(answer.signature))) throw refused('signature fausse');
  // Un compteur qui recule trahit une clé copiée. (La plupart des appareils n'en tiennent pas : il reste à zéro.)
  if ((data.counter || known.counter) && data.counter <= known.counter) throw refused('compteur');
  return data.counter;
}
