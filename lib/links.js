// Liens et services : l'état de chaque adresse (répond-elle, en combien de temps, son certificat est-il encore bon ?) et
// l'icône du site. Les modules http et https sont utilisés directement : eux seuls disent ce que vaut le certificat.
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { UserError, settle, Cache } from './util.js';
import { tokenize, attribute } from './html.js';
import { completeURL } from '../public/shared.js';
import { t } from '../public/i18n.js';

const TIMEOUT = 8000, REDIRECTS = 4, DAY = 24 * 3600e3;
const OWN_NAME = 'Lookout/1.0 (+https://github.com/gharl77/lookout)';
// Certificat que la machine ne reconnaît pas : courant sur un réseau local, ce n'est pas une panne.
const EXPIRED = new Set(['CERT_HAS_EXPIRED', 'CERT_NOT_YET_VALID']);

const REASONS = { ENOTFOUND: 'Adresse introuvable', EAI_AGAIN: 'Adresse introuvable', ECONNREFUSED: 'Connexion refusée', ECONNRESET: 'Connexion coupée', EHOSTUNREACH: 'Machine injoignable', ENETUNREACH: 'Machine injoignable',
  EHOSTDOWN: 'Machine injoignable', ETIMEDOUT: "Délai d'attente dépassé", TIMEOUT: "Délai d'attente dépassé" };
const reason = (error) => (error instanceof UserError ? error.message : t(REASONS[error?.code] ?? 'Connexion impossible'));
const timeout = () => Object.assign(new Error('timeout'), { code: 'TIMEOUT' });

/**
 * Requête GET qui suit les redirections : { status, ms, type, cert, body }. `cert` : { problem, days } d'une adresse HTTPS.
 * `max` : octets à lire de la réponse (aucun, pour un simple contrôle). Un certificat douteux est noté, pas refusé.
 */
function request(address, { max = 0, accept = '*/*', timeoutMs = TIMEOUT } = {}) {
  const started = Date.now(), seen = { cert: null };
  const ask = (url, left) => new Promise((resolve, reject) => {
    const secure = url.protocol === 'https:';
    if (!secure && url.protocol !== 'http:') return reject(new UserError('Adresse invalide'));
    const req = (secure ? https : http).request(url, { method: 'GET', agent: false, rejectUnauthorized: false, headers: { 'User-Agent': OWN_NAME, Accept: accept, Connection: 'close' } }, (res) => {
      if (secure && !seen.cert) {
        const socket = res.socket, peer = socket.getPeerCertificate?.(), until = Date.parse(peer?.valid_to ?? ''), problem = socket.authorized ? null : String(socket.authorizationError?.code ?? socket.authorizationError ?? '');
        seen.cert = { problem: problem || null, days: until ? Math.floor((until - Date.now()) / DAY) : null };
      }
      const next = [301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location;
      if (next && left > 0) {
        res.destroy();
        let to;
        try { to = new URL(next, url); } catch { return reject(new UserError('Adresse invalide')); }
        return resolve(ask(to, left - 1));
      }
      const answer = { status: res.statusCode, type: String(res.headers['content-type'] ?? ''), ms: Date.now() - started, url: url.href, cert: seen.cert };
      if (!max) { res.destroy(); return resolve({ ...answer, body: null }); }
      const chunks = [];
      let size = 0;
      res.on('data', (chunk) => { size += chunk.length; if (size > max) { res.destroy(); reject(new UserError('Réponse trop volumineuse')); } else chunks.push(chunk); });
      res.on('end', () => resolve({ ...answer, body: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    req.setTimeout(timeoutMs, () => req.destroy(timeout()));
    req.on('error', reject);
    req.end();
  });
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(timeout()), timeoutMs + 2000); });
  return Promise.race([ask(address, REDIRECTS), late]).finally(() => clearTimeout(timer));
}

/** Un port TCP répond-il ? (« tcp://nas.local:22 ») */
function knock(host, port) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    socket.setTimeout(TIMEOUT, () => socket.destroy(timeout()));
    socket.on('connect', () => { socket.destroy(); resolve({ ms: Date.now() - started }); });
    socket.on('error', reject);
  });
}

async function check(target) {
  const tcp = /^tcp:\/\/(\[[^\]]+\]|[^:/\s]+):(\d{1,5})\/?$/i.exec(target);
  if (tcp) return { state: 'up', ...await knock(tcp[1].replace(/^\[|\]$/g, ''), Number(tcp[2])) };
  let url;
  try { url = new URL(completeURL(target)); } catch { throw new UserError('Adresse invalide'); }
  const { status, ms, cert } = await request(url);
  if (status >= 500) throw new UserError('Erreur HTTP {0}', status);
  const out = { state: 'up', ms, status };
  if (cert?.problem && EXPIRED.has(cert.problem)) return { ...out, state: 'warn', note: t('Certificat expiré') };
  if (cert && cert.days !== null && cert.days <= 10 && !cert.problem) return { ...out, state: 'warn', note: cert.days > 0 ? t('Certificat : expire dans {0} j', cert.days) : t('Certificat : expire aujourd’hui') };
  return out;
}

// Depuis quand chaque adresse est dans son état présent (le temps que le serveur tourne).
const since = new Map();
function dated(key, up, now = Date.now()) {
  const before = since.get(key);
  if (!before || before.up !== up) { if (since.size > 2000) since.clear(); since.set(key, { up, at: now, known: Boolean(before) }); }
  return since.get(key);
}

/** État de chaque lien d'une section : { links: [{ id, state, ms, note, error, since }] }. `state` : up, warn ou down. */
export async function fetchLinks(options) {
  const items = (options.items ?? []).filter((x) => x.enabled !== false && options.check !== false && x.check !== false && String(x.checkURL || x.url).trim());
  const results = await settle(items, async (item) => {
    const target = String(item.checkURL || item.url).trim();
    // Un faux pas passager n'est pas une panne : un second essai, un peu plus tard.
    try { return await check(target); } catch (error) {
      if (error instanceof UserError && !/HTTP/.test(error.message)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1500));
      try { return await check(target); } catch (again) { throw new UserError('{0}', reason(again)); }
    }
  });
  const sourceErrors = {}, links = results.map(({ item, value, error }) => {
    const moment = dated(`${item.id}|${item.checkURL || item.url}`, !error);
    if (error) sourceErrors[item.id] = error;
    return { id: item.id, ...(value ?? { state: 'down', error }), since: moment.known ? moment.at : null };
  });
  return { links, sourceErrors };
}

// --- Icône d'un site ---
const icons = new Cache(300);
const IMAGE = /^image\/(png|x-icon|vnd\.microsoft\.icon|jpeg|gif|webp|svg\+xml|avif)\b/i, MAX_ICON = 200e3;

/** Icônes annoncées par une page, la meilleure d'abord : celle d'une app, une image vectorielle, puis la plus grande. */
export function declaredIcons(html, base) {
  const found = [];
  for (const token of tokenize(html.slice(0, 300000))) {
    if (token.name !== 'link' || token.close) continue;
    const tag = html.slice(token.at, Math.min(token.end, token.at + 2000)), rel = attribute(tag, 'rel').toLowerCase(), href = attribute(tag, 'href');
    if (!href || /^data:/i.test(href) || !/\b(icon|apple-touch-icon(-precomposed)?)\b/.test(rel) || /mask-icon/.test(rel)) continue;
    let url;
    try { url = new URL(href, base); } catch { continue; }
    if (!/^https?:$/.test(url.protocol)) continue;
    const size = Math.max(0, ...(attribute(tag, 'sizes').match(/\d+/g) ?? []).map(Number));
    found.push({ url: url.href, score: rel.includes('apple') ? 1000 : /svg/.test(attribute(tag, 'type') + url.pathname) ? 900 : Math.min(size, 256) });
  }
  return found.sort((a, b) => b.score - a.score).map((x) => x.url);
}

/** Icône du site d'un lien : { bytes, type }, ou une erreur s'il n'en a pas. */
export async function siteIcon(address) {
  let site;
  try { site = new URL(completeURL(address)); } catch { throw new UserError('Adresse invalide'); }
  const known = icons.get(site.origin, 7 * DAY);
  if (known !== undefined) { if (!known) throw new UserError('Introuvable'); return known; }
  const read = async (url) => {
    const r = await request(new URL(url), { max: MAX_ICON, accept: 'image/*' }), type = r.type.split(';')[0].trim();
    if (r.status !== 200 || !r.body?.length) throw new UserError('Introuvable');
    // Beaucoup de serveurs donnent « favicon.ico » sans dire que c'est une image.
    const ico = r.body.length > 4 && r.body.readUInt32LE(0) === 0x00010000;
    if (!IMAGE.test(type) && !ico) throw new UserError('Introuvable');
    return { bytes: r.body, type: ico && !IMAGE.test(type) ? 'image/x-icon' : type };
  };
  let candidates = [];
  for (const address of new Set([site.href, `${site.origin}/`])) {
    try {
      const page = await request(new URL(address), { max: 1.5e6, accept: 'text/html' });
      if (page.status < 400 && page.body) candidates = declaredIcons(page.body.toString('utf8'), page.url);
    } catch { /* page injoignable ou trop lourde : il reste l'adresse habituelle */ }
    if (candidates.length) break;
  }
  for (const url of [...candidates.slice(0, 3), new URL('/favicon.ico', site).href]) {
    try { return icons.set(site.origin, await read(url)); } catch { /* la suivante */ }
  }
  icons.set(site.origin, null);
  throw new UserError('Introuvable');
}
