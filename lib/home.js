// Demandes aux services de la maison (Sonarr, Immich, Prometheus…). Les modules http et https sont utilisés directement : un certificat
// fait maison y est accepté si la personne l'a permis, et pour ce service seulement.
import http from 'node:http';
import https from 'node:https';
import { UserError, Refusals, OWN_NAME, checkURL, splitCredentials, tooBig } from './util.js';
import { completeURL } from '../public/shared.js';

const MAX_BYTES = 12e6, REDIRECTS = 3, AT_ONCE = 8;
const UNKNOWN_CERTIFICATE = new Set(['DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'ERR_TLS_CERT_ALTNAME_INVALID', 'CERT_HAS_EXPIRED', 'CERT_NOT_YET_VALID', 'CERT_UNTRUSTED']);
const refusals = new Refusals();

// La maison a sa propre file : elle n'attend pas derrière deux cents fils.
let active = 0;
const waiting = [];
async function inLane(task) {
  if (active >= AT_ONCE) await new Promise((resolve) => waiting.push(resolve)); else active++;
  try { return await task(); } finally { const next = waiting.shift(); if (next) next(); else active--; }
}

/** Adresse d'un service, sans la barre finale. */
export function baseOf(url) {
  const base = completeURL(url).trim().replace(/\/+$/, '');
  if (!base) throw new UserError('Adresse manquante');
  checkURL(base);
  return base;
}

function explain(error) {
  if (error instanceof UserError) return error;
  if (UNKNOWN_CERTIFICATE.has(error.code)) return new UserError('Certificat non reconnu : permettez-le dans les réglages de la section, ou donnez une adresse http');
  return Object.assign(new UserError(error.code === 'ETIMEDOUT' || error.code === 'TIMEOUT' ? "Délai d'attente dépassé" : 'Serveur introuvable ou connexion impossible'), { code: error.code ?? null });
}

function once(url, { method, headers, body, insecure, timeoutMs, max }, left = REDIRECTS) {
  return new Promise((resolve, reject) => {
    const { url: target, authorization } = splitCredentials(url), secure = target.protocol === 'https:';
    const req = (secure ? https : http).request(target, { method, agent: false, rejectUnauthorized: !insecure, headers: { 'User-Agent': OWN_NAME, ...(authorization && !headers.Authorization ? { Authorization: authorization } : {}), ...headers, Connection: 'close' } }, (res) => {
      const next = [301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location;
      if (next) {
        res.destroy();
        let to;
        try { to = new URL(next, target); } catch { return reject(new UserError('Adresse invalide')); }
        // La clé ne suit pas vers une autre machine, ni vers un autre service de la même (un autre port), ni en clair après HTTPS. Seul
        // le passage de http à https, à la même adresse, est suivi.
        const same = to.host === target.host || (target.protocol === 'http:' && to.protocol === 'https:' && to.hostname === target.hostname && !to.port && (!target.port || target.port === '80'));
        if (!left || !/^https?:$/.test(to.protocol) || !same || (secure && to.protocol !== 'https:') || method !== 'GET') return reject(new UserError('Ce service renvoie à une autre adresse : {0}', to.origin));
        return resolve(once(to, { method, headers, body, insecure, timeoutMs, max }, left - 1));
      }
      const chunks = [];
      let size = 0;
      res.on('data', (chunk) => { size += chunk.length; if (size > max) { res.destroy(); reject(tooBig()); } else chunks.push(chunk); });
      res.on('end', () => resolve({ status: res.statusCode, type: String(res.headers['content-type'] ?? ''), headers: res.headers, bytes: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    const late = () => req.destroy(Object.assign(new Error('timeout'), { code: 'TIMEOUT' }));
    const timer = setTimeout(late, timeoutMs);
    req.on('close', () => clearTimeout(timer));
    req.on('error', reject);
    req.end(body);
  });
}

/** Demande à un service : { status, type, headers, bytes }. Un refus (4xx, 5xx) est rendu tel quel ; une panne lève une erreur. */
export function askHome(address, { method = 'GET', headers = {}, json, insecure = false, timeoutMs = 12000, max = MAX_BYTES } = {}) {
  const body = json === undefined ? undefined : JSON.stringify(json);
  return inLane(() => once(checkURL(address), { method, headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}), ...headers }, body, insecure, timeoutMs, max }).catch((error) => { throw explain(error); }));
}

/**
 * Réponse JSON d'un service. `who` : ce qui identifie la clé ([adresse, clé]) ; refusée, elle n'est pas présentée de nouveau avant une
 * heure, sauf si la personne le demande (`fresh`).
 */
export async function homeJSON(address, { who = null, fresh = false, ...options } = {}) {
  if (Object.values(options.headers ?? {}).some((value) => /[^\t\x20-\x7e\x80-\xff]/.test(String(value)))) throw new UserError('Cette clé contient un caractère qui n’y a pas sa place');
  if (who && !fresh && refusals.recent(who)) throw Object.assign(new UserError('Clé refusée'), { status: 401 });
  const { status, bytes } = await askHome(address, options);
  if (status === 401 || status === 403) { if (who) refusals.note(who); throw Object.assign(new UserError('Clé refusée'), { status }); }
  if (status < 200 || status >= 300) throw Object.assign(new UserError('Erreur HTTP {0}', status), { status });
  if (who) refusals.forget(who);
  const text = bytes.toString('utf8');
  try { return JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text); } catch { throw new UserError("La réponse n'est pas du JSON valide"); }
}

/** Image d'un service : { bytes, type }. */
export async function homeImage(address, options = {}) {
  const { status, type, bytes } = await askHome(address, { ...options, headers: { ...options.headers, Accept: 'image/*' } });
  if (status !== 200) throw Object.assign(new UserError('Introuvable'), { status: status === 404 ? 404 : 502 });
  const kind = /^\s*image\/(jpeg|png|webp|gif|avif)\s*(;|$)/i.exec(type)?.[1];
  if (!kind) throw new UserError('Cette adresse ne renvoie pas une image');
  return { bytes, type: `image/${kind.toLowerCase()}` };   // le type tel qu'on le connaît, sans rien de plus
}
