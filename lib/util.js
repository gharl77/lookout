// Outils partagés : requêtes HTTP, texte HTML, erreurs lisibles.
import { isIP, BlockList } from 'node:net';
import { createHash } from 'node:crypto';
import { ENTITIES } from './entities.js';
import { t, getLang } from '../public/i18n.js';
import { completeURL } from '../public/shared.js';

/** Erreur destinée à l'utilisateur. Le message (clé française + arguments) est traduit dans la langue de la requête. */
export class UserError extends Error {
  // `key` et `args` : de quoi redire le message dans une autre langue (une erreur notée en arrière-plan, puis montrée à quelqu'un).
  constructor(key, ...args) { super(t(key, ...args)); this.key = key; this.args = args; }
}

// Identification de type navigateur : certains sites (MacGeneration…) refusent les agents inconnus. D'autres, à l'inverse
// (The Guardian), refusent un navigateur qui n'en est pas un : devant un refus, on se présente sous son propre nom, et on
// s'en souvient pour ce site.
const BROWSER = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15 Lookout/1.0';
export const OWN_NAME = 'Lookout/1.0 (+https://github.com/gharl77/lookout)';
const byName = new Set();   // sites à qui l'on se présente sous son propre nom
const fixes = (headers, name) => Object.keys(headers).some((key) => key.toLowerCase() === name);
/** En-têtes par défaut, sauf ceux que la demande fixe elle-même (leur casse ne compte pas). */
const withDefaults = (defaults, headers) => ({ ...Object.fromEntries(Object.entries(defaults).filter(([name]) => !fixes(headers, name.toLowerCase()))), ...headers });
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Fait une requête, avec un agent et la langue en cours ; si le site refuse l'agent (403), la refait une fois sous l'autre nom. */
export async function withAgent(host, headers, run) {
  const named = byName.has(host);
  const ask = (own) => run(withDefaults({ 'User-Agent': own ? OWN_NAME : BROWSER, 'Accept-Language': getLang() === 'en' ? 'en-CA,en;q=0.9,fr;q=0.6' : 'fr-CA,fr;q=0.9,en;q=0.7' }, headers));
  try { return await ask(named); } catch (error) {
    if (error.status !== 403 || fixes(headers, 'user-agent')) throw error;
    // Un site qui refuse ferme souvent la connexion : la demande suivante peut tomber sur celle qui se ferme.
    const other = () => ask(!named).catch((e) => (e.transient ? pause(400).then(() => ask(!named)) : Promise.reject(e)));
    const answer = await other().catch(() => { throw error; });   // refusé sous les deux noms : ce n'est pas l'agent
    if (named) byName.delete(host); else byName.add(host);
    return answer;
  }
}

/** Adresse web valide (« https:// » peut manquer), sinon une erreur claire. */
export function checkURL(string) {
  const trimmed = completeURL(string);
  let url;
  try { url = new URL(trimmed); } catch { throw new UserError(trimmed ? 'Adresse invalide' : 'Adresse manquante'); }
  if (!['http:', 'https:'].includes(url.protocol) || isMetadataAddress(url.hostname)) throw new UserError('Adresse invalide');
  return url;
}

// Services de métadonnées des nuages (AWS, Google, Azure, Oracle, DigitalOcean, OpenStack ; conteneurs ECS ; Alibaba) : ils donnent les
// clés de la machine à qui les demande. Aucune maison n'en a : Lookout ne s'y adresse jamais, ni directement, ni après une redirection,
// ni par un nom qui y mène (voir lib/dns-cache.js).
const METADATA = new Set(['169.254.169.254', '169.254.170.2', '169.254.170.23', '100.100.100.200', 'fd00:ec2::254', 'fd00:ec2::23']);
/** Vrai pour l'adresse IP d'un service de métadonnées, sous l'une ou l'autre de ses formes (« [::ffff:a9fe:a9fe] »). */
export function isMetadataAddress(address) {
  let ip = String(address ?? '').toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  if (isIP(ip) === 6) {
    try { ip = new URL(`http://[${ip}]`).hostname.slice(1, -1); } catch { return false; }
    const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(ip);
    if (mapped) { const [high, low] = [mapped[1], mapped[2]].map((x) => parseInt(x, 16)); ip = [high >> 8, high & 255, low >> 8, low & 255].join('.'); }
  }
  return METADATA.has(ip);
}
/** Adresse web d'un lien venu d'ailleurs (une ligue, un annuaire) : http ou https seulement, sinon null. */
export const webLink = (link) => (typeof link === 'string' && /^https?:\/\/[^\s]+$/i.test(link.trim()) ? link.trim() : null);

// Au plus 8 requêtes sortantes à la fois : au-delà, elles se ralentissent mutuellement (résolution DNS,
// poignées de main TLS) jusqu'à dépasser les délais. La maison (Home Assistant, caméras) a sa propre file : un geste n'attend
// pas derrière deux cents fils.
const MAX_CONCURRENT = 8;
const LANES = { web: { active: 0, waiting: [] }, home: { active: 0, waiting: [] } };
async function withSlot(lane, task) {
  if (lane.active >= MAX_CONCURRENT) await new Promise((resolve) => lane.waiting.push(resolve)); else lane.active++;
  try { return await task(); } finally { const next = lane.waiting.shift(); if (next) next(); else lane.active--; }
}

// Sites qui limitent les demandes. Quand l'un d'eux le dit (429, ou plus rien de permis), on le laisse en paix le temps qu'il
// demande ; ensuite, on lui parle une demande à la fois.
const resting = new Map(), REST_MAX = 15 * 60e3;
const paced = new Map(['news.google.com', 'bing.com', 'reddit.com'].map((site) => [site, Promise.resolve()]));   // site -> sa dernière demande
const siteOf = (host) => host.replace(/^www\./, '');
export const pace = { ms: 1200 };   // (les essais n'attendent pas)
/** Temps de repos que demande une réponse, en millisecondes (0 : aucun). */
export function restWanted(status, headers, now = Date.now()) {
  const retry = headers.get('retry-after'), left = headers.get('x-ratelimit-remaining'), reset = Number(headers.get('x-ratelimit-reset'));
  if (status !== 429 && !(left !== null && Number(left) <= 0 && reset > 0)) return 0;
  const said = /^\d+$/.test(retry ?? '') ? Number(retry) * 1000 : retry ? Date.parse(retry) - now : reset > 1e9 ? reset * 1000 - now : reset > 0 ? reset * 1000 : 60e3;
  return Math.min(REST_MAX, Math.max(1000, Number.isFinite(said) ? said : 60e3));
}
function noteRest(site, status, headers) {
  const wait = restWanted(status, headers);
  if (wait && status === 429 && !paced.has(site)) paced.set(site, Promise.resolve());
  if (wait) resting.set(site, Date.now() + wait);
}
const limited = (site) => Object.assign(new UserError('Ce site limite les demandes : nouvel essai dans {0} min', Math.max(1, Math.ceil((resting.get(site) - Date.now()) / 60e3))), { status: 429, limited: true });
const inPeace = (site) => (resting.get(site) ?? 0) > Date.now();
/** Pour les essais : plus aucun site n'est à laisser en paix. */
export const forgetLimits = () => resting.clear();
/** Attend son tour auprès d'un site qui limite les demandes, puis laisse un moment passer avant la suivante. */
async function inTurn(site, task) {
  if (!paced.has(site)) return task();
  const before = paced.get(site);
  let done;
  paced.set(site, new Promise((resolve) => { done = resolve; }));
  await before;
  try { return await task(); } finally { if (inPeace(site)) done(); else setTimeout(done, pace.ms); }   // à qui l'on ne demande plus rien, personne n'attend
}

// Taille maximale d'une réponse : au-delà, l'adresse n'est pas celle d'un fil (vidéo, archive, flux audio…).
const MAX_BYTES = 25e6;
/** Panne de réseau ou délai dépassé, à la connexion comme pendant la lecture de la réponse. */
export const connectionError = (error) => Object.assign(new UserError(['TimeoutError', 'AbortError'].includes(error?.name) || error?.cause?.name === 'TimeoutError'
  ? "Délai d'attente dépassé" : 'Serveur introuvable ou connexion impossible'), { transient: true, code: error?.cause?.code ?? null });
export const tooBig = () => new UserError('Réponse trop volumineuse');

async function drain(response) {
  let size = 0;
  try { for await (const chunk of response.body ?? []) { size += chunk.length; if (size > 65536) break; } } catch { /* rien à en tirer */ }
}
// En-têtes que n'importe quel site peut recevoir. Tout autre (une clé, un jeton, des identifiants) ne quitte pas son serveur : fetch ne
// retire qu'« Authorization » d'une redirection vers une autre origine, et garderait par exemple « X-Api-Key ».
const PLAIN_HEADERS = new Set(['accept', 'accept-language', 'user-agent', 'cache-control', 'pragma', 'if-none-match', 'if-modified-since']);
const MAX_REDIRECTS = 5;
/** Une redirection reste chez le même service : même adresse et même port, ou le passage de http à https à la même adresse. */
export function sameService(from, to) {
  if (to.host === from.host && (to.protocol === from.protocol || (from.protocol === 'http:' && to.protocol === 'https:'))) return true;
  return from.protocol === 'http:' && to.protocol === 'https:' && to.hostname === from.hostname && !to.port && (!from.port || from.port === '80');
}

/**
 * Témoins (cookies) posés pendant une suite de redirections, rendus aux demandes suivantes de cette suite seulement. Certains sites
 * (TVA Sports) font passer chaque visiteur par une adresse qui pose un témoin, puis le renvoient à la page : sans lui, la page renvoie
 * de nouveau à cette adresse, sans fin. Rien n'est gardé une fois la page obtenue.
 */
export function cookieJar() {
  const jar = new Map();
  const matches = (host, cookie) => (cookie.hostOnly ? host === cookie.domain : host === cookie.domain || host.endsWith(`.${cookie.domain}`));
  return {
    /** Les témoins que pose la réponse de cette adresse (lignes « Set-Cookie »). */
    take(url, lines = []) {
      const host = url.hostname.toLowerCase();
      for (const line of [lines].flat().slice(0, 50)) {
        const [pair, ...attributes] = String(line).split(';'), at = pair.indexOf('=');
        const name = pair.slice(0, at).trim(), value = pair.slice(at + 1).trim();
        if (at < 1 || !/^[!#$%&'*+.^`|~\w-]+$/.test(name) || value.length > 4096) continue;
        const attribute = (key) => attributes.map((a) => a.trim()).find((a) => a.toLowerCase().startsWith(`${key}=`))?.slice(key.length + 1).trim() ?? '';
        const asked = attribute('domain').replace(/^\./, '').toLowerCase();
        // Un témoin ne vaut que pour son site et ses sous-domaines, jamais pour un domaine entier comme « .ca ».
        if (asked && (!asked.includes('.') || (host !== asked && !host.endsWith(`.${asked}`)))) continue;
        const cookie = { name, value, domain: asked || host, hostOnly: !asked }, key = `${name}|${cookie.domain}`;
        const age = attribute('max-age'), expires = Date.parse(attribute('expires'));
        if ((age !== '' && Number(age) <= 0) || expires < Date.now()) jar.delete(key);
        else if (jar.size < 30 || jar.has(key)) jar.set(key, cookie);
      }
    },
    /** L'en-tête « Cookie » pour cette adresse, ou rien. */
    header(url) {
      const host = url.hostname.toLowerCase(), sent = [...jar.values()].filter((cookie) => matches(host, cookie));
      return sent.length ? sent.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ') : '';
    },
  };
}
const MAX_HOPS = 10;

async function fetchOnce(url, headers, timeoutMs, site) {
  const guarded = Object.keys(headers).some((name) => !PLAIN_HEADERS.has(name.toLowerCase())), signal = AbortSignal.timeout(timeoutMs);
  const jar = fixes(headers, 'cookie') ? null : cookieJar();
  let response, at = new URL(url);
  // Les redirections sont suivies une à une : chacune est vérifiée, et les témoins qu'elle pose sont rendus à la suivante.
  for (let hop = 0; ; hop++) {
    const cookie = jar?.header(at);
    try {
      response = await fetch(at, { headers: cookie ? { ...headers, Cookie: cookie } : headers, signal, redirect: 'manual' });
    } catch (error) { throw connectionError(error); }
    const next = response.status >= 300 && response.status < 400 && response.headers.get('location');
    if (!next) break;
    jar?.take(at, response.headers.getSetCookie?.() ?? []);
    await response.body?.cancel().catch(() => {});
    let to;
    try { to = new URL(next, at); } catch { throw new UserError('Adresse invalide'); }
    if (guarded && (hop >= MAX_REDIRECTS || !sameService(at, to))) throw new UserError('Ce service renvoie à une autre adresse : {0}', to.origin);
    // Une redirection vers un service de métadonnées n'est pas suivie (voir isMetadataAddress).
    if (!/^https?:$/.test(to.protocol) || isMetadataAddress(to.hostname)) throw new UserError('Adresse invalide');
    if (hop >= MAX_HOPS) throw connectionError(new Error('redirect count exceeded'));
    at = to;
  }
  if (site) noteRest(site, response.status, response.headers);
  if (!response.ok) {
    // Le corps d'un refus est bref : il est lu, plutôt qu'abandonné, pour que la connexion reste utilisable ou se ferme bien.
    await Promise.race([drain(response), pause(800)]);
    if (response.status === 429 && site && inPeace(site)) throw limited(site);
    const failure = new UserError('Erreur HTTP {0}', response.status);
    failure.status = response.status;
    // Panne passagère du service distant : vaut la peine de réessayer.
    failure.transient = response.status >= 500;
    throw failure;
  }
  // Le délai vaut aussi pour le corps : un serveur qui répond puis se tait n'est pas un serveur qui répond mal.
  const chunks = [];
  let size = 0;
  try {
    if (Number(response.headers.get('content-length') ?? 0) > MAX_BYTES) { response.body?.cancel().catch(() => {}); throw tooBig(); }
    for await (const chunk of response.body ?? []) {
      size += chunk.length;
      if (size > MAX_BYTES) throw tooBig();
      chunks.push(chunk);
    }
  } catch (error) { throw error instanceof UserError ? error : connectionError(error); }
  return { bytes: Buffer.concat(chunks), type: response.headers.get('content-type') ?? '', url: at.href };
}

/** « https://nom:secret@serveur/… » : l'adresse sans ses identifiants, et l'en-tête qui les porte. */
export function splitCredentials(url) {
  if (!url.username && !url.password) return { url, authorization: null };
  const plain = new URL(url), word = (text) => { try { return decodeURIComponent(text); } catch { return text; } };
  const authorization = `Basic ${Buffer.from(`${word(url.username)}:${word(url.password)}`).toString('base64')}`;
  plain.username = plain.password = '';
  return { url: plain, authorization };
}

/**
 * Requête GET : renvoie { bytes, type, url } (`url` : adresse finale, après les redirections). Une panne passagère (réseau, délai,
 * erreur 5xx) est retentée une fois, sauf si `retry` est faux. `home` : la maison, qui n'attend pas derrière le reste.
 */
async function fetchBytes(address, headers = {}, timeoutMs = 15000, retry = true, home = false) {
  const { url: target, authorization } = splitCredentials(checkURL(address)), all = authorization && !fixes(headers, 'authorization') ? { ...headers, Authorization: authorization } : headers;
  const { host } = target, site = siteOf(host), lane = home ? LANES.home : LANES.web;
  const once = () => inTurn(site, () => {
    if (!home && inPeace(site)) throw limited(site);
    return withAgent(host, all, (given) => withSlot(lane, () => fetchOnce(target, given, timeoutMs, home ? null : site)));
  });
  try { return await once(); } catch (error) {
    if (!error.transient || !retry) throw error;
    await pause(700);
    return once();
  }
}

export async function fetchJSON(url, headers = {}, timeoutMs = 15000, retry = true, home = false) {
  const { bytes } = await fetchBytes(url, withDefaults({ Accept: 'application/json' }, headers), timeoutMs, retry, home);
  const text = bytes.toString('utf8');   // certains services commencent par une marque d'ordre des octets
  try { return JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text); } catch { throw new UserError("La réponse n'est pas du JSON valide"); }
}

/** Page ou fil, avec son adresse finale : { text, type, url }. Une seule tentative. */
export async function fetchPage(url, headers = {}, timeoutMs = 15000) {
  const { bytes, type, url: final } = await fetchBytes(url, headers, timeoutMs, false);
  return { text: decodeText(bytes, type, XML_ENCODING, META_CHARSET), type, url: final };
}
/** Fichier binaire du web : { bytes, type }. */
export const fetchBinary = (url, headers = {}, timeoutMs = 15000) => fetchBytes(url, headers, timeoutMs);
/** Fichier binaire de la maison (l'image d'une caméra) : { bytes, type }. */
export const fetchFile = (url, headers = {}, timeoutMs = 15000) => fetchBytes(url, headers, timeoutMs, false, true);

/** Décode des octets selon le jeu de caractères annoncé (`type` : en-tête HTTP ; `inside` : ce que le document en dit). */
const XML_ENCODING = /^[^<]*<\?xml[^>]*encoding=["']([\w-]+)["']/i, META_CHARSET = /<meta[^>]+charset=["']?([\w-]+)/i;
/** Texte décodé selon le jeu de caractères de l'en-tête HTTP, sinon le premier que disent les expressions `inside` (dans l'ordre) au début du fichier. */
export function decodeText(bytes, type, ...inside) {
  const head = bytes.subarray(0, 2000).toString('latin1');
  const charset = /charset=["']?([\w-]+)/i.exec(type ?? '')?.[1] ?? inside.map((x) => x.exec(head)?.[1]).find(Boolean);
  try { return new TextDecoder(charset || 'utf-8').decode(bytes); } catch { return bytes.toString('utf8'); }
}
/** Texte d'une réponse, décodé selon le jeu de caractères annoncé (en-tête HTTP ou prologue XML). */
export async function fetchText(url, headers = {}) {
  const { bytes, type } = await fetchBytes(url, headers);
  return decodeText(bytes, type, XML_ENCODING);
}

// Anciens fils : les codes 128 à 159 sont en fait ceux de Windows (&#146; pour l'apostrophe).
const WINDOWS = new TextDecoder('windows-1252');
export function decodeEntities(input) {
  if (!input.includes('&')) return input;
  return input.replace(/&(#[xX]?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);/g, (match, key) => {
    if (key[0] === '#') {
      const hex = key[1] === 'x' || key[1] === 'X';
      const code = parseInt(key.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (code >= 128 && code < 160) return WINDOWS.decode(Uint8Array.of(code));
      try { return Number.isFinite(code) ? String.fromCodePoint(code) : match; } catch { return match; }
    }
    return ENTITIES.get(key) ?? match;
  });
}

// Balises de mise en forme qu'on trouve dans un titre. Les autres (« l'élément <dialog> ») font partie du texte.
const INLINE = new Set('a abbr b big br center cite code del div em font i img ins mark p q s small span strike strong sub sup tt u wbr'.split(' '));
// Celles qui ne coupent pas un mot : « <b>gr</b>as », « le <a>ministre</a>, ».
const GLUED = new Set([...INLINE].filter((name) => !['br', 'center', 'div', 'img', 'p'].includes(name)));
/** Retire les balises, en une seule passe. `only` : seules ces balises sont retirées. */
function stripTags(s, only = null) {
  let out = '', at = 0;
  for (;;) {
    const open = s.indexOf('<', at);
    if (open < 0) return out + s.slice(at);
    const name = /^\/?([a-z][a-z0-9:-]*)|^[!?]/i.exec(s.slice(open + 1, open + 40));
    const close = name ? s.indexOf('>', open + 1) : -1;
    if (name && close < 0) return out + s.slice(at, open);   // balise jamais fermée : la suite n'est pas du texte
    const tag = name?.[1]?.toLowerCase();
    if (!name || (only && !only.has(tag))) { out += s.slice(at, open + 1); at = open + 1; continue; }
    out += s.slice(at, open) + (GLUED.has(tag) ? '' : ' ');
    at = close + 1;
    if ((tag === 'script' || tag === 'style') && s[open + 1] !== '/') {
      const end = new RegExp(`</${tag}\\b[^<>]*>`, 'ig');
      end.lastIndex = at;
      if (!end.exec(s)) return out;
      at = end.lastIndex;
    }
  }
}
const LONGEST = 200000;   // au-delà, ce n'est plus un titre ni un chapeau
export const spaces = (s) => s.replace(/\s+/g, ' ').trim();
/** Texte d'un fragment HTML. Certains fils encodent le HTML deux fois : on décode avant et après le retrait des balises. */
export const plain = (html) => spaces(decodeEntities(stripTags(decodeEntities(String(html ?? '').slice(0, LONGEST)))));
/** Texte d'un titre : seules les balises de mise en forme disparaissent. */
export const plainTitle = (html) => spaces(decodeEntities(stripTags(decodeEntities(String(html ?? '').slice(0, 4000)), INLINE)));

// Fuseaux abrégés que Date.parse ne connaît pas (il ne reconnaît que ceux des États-Unis).
const ZONES = { WET: '+0000', WEST: '+0100', BST: '+0100', CET: '+0100', CEST: '+0200', MET: '+0100', MEST: '+0200', EET: '+0200', EEST: '+0300', MSK: '+0300', SAST: '+0200',
  JST: '+0900', KST: '+0900', HKT: '+0800', SGT: '+0800', AWST: '+0800', ACST: '+0930', ACDT: '+1030', AEST: '+1000', AEDT: '+1100', NZST: '+1200', NZDT: '+1300',
  AST: '-0400', ADT: '-0300', NST: '-0330', NDT: '-0230', AKST: '-0900', AKDT: '-0800', HST: '-1000', BRT: '-0300' };
const MONTHS = [[/janv(ier)?/, 'Jan'], [/f[ée]vr?(ier)?/, 'Feb'], [/mars/, 'Mar'], [/avr(il)?/, 'Apr'], [/mai/, 'May'], [/juin/, 'Jun'], [/juil(let)?/, 'Jul'], [/ao[uû]t/, 'Aug'],
  [/sept(embre)?/, 'Sep'], [/octobre/, 'Oct'], [/novembre/, 'Nov'], [/d[ée]c(embre)?/, 'Dec']].map(([fr, en]) => [new RegExp(`(^|[^a-zà-ÿ])${fr.source}\\.?(?![a-zà-ÿ])`, 'i'), `$1${en}`]);

export function parseDate(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'number') return value > 1e11 ? value : value > 0 ? value * 1000 : null;
  const text = String(value).trim().replace(/\s([A-Z]{3,4})$/, (match, zone) => (ZONES[zone] ? ` ${ZONES[zone]}` : match));
  let ms = Date.parse(text);
  if (Number.isNaN(ms)) {
    // Date en français (« lundi 30 novembre 2026 10:00 ») : le mois est traduit, le jour de la semaine ignoré.
    let english = text.replace(/^(lun|mar|mer|jeu|ven|sam|dim)[a-z]*\.?,?\s+/i, '').replace(/(^|\s)1er(?=\s)/i, (match, lead) => `${lead}1`);
    for (const [pattern, month] of MONTHS) english = english.replace(pattern, month);
    ms = Date.parse(english);
  }
  return ms > 0 ? ms : null;
}

/** Exécute des tâches en parallèle et sépare les réussites des échecs. */
export async function settle(items, task) {
  const results = await Promise.allSettled(items.map(task));
  return results.map((r, i) => ({ item: items[i], value: r.status === 'fulfilled' ? r.value : null,
    error: r.status === 'rejected' ? (r.reason?.message ?? t('Erreur')) : null, reason: r.reason ?? null }));
}

/** Petit cache en mémoire avec durée de vie et taille bornée : au-delà de `max` entrées, les plus anciennes sortent. */
export class Cache {
  #store = new Map();
  #max;
  constructor(max = 500) { this.#max = max; }
  get(key, maxAgeMs) {
    const entry = this.#store.get(key);
    return entry && Date.now() - entry.time < maxAgeMs ? entry.value : undefined;
  }
  set(key, value) {
    this.#store.delete(key);   // réinsérée en dernier : l'ordre de la Map est l'ordre d'ancienneté
    this.#store.set(key, { time: Date.now(), value });
    while (this.#store.size > this.#max) this.#store.delete(this.#store.keys().next().value);
    return value;
  }
  clear() { this.#store.clear(); }
}

/**
 * Identifiants qu'un serveur vient de refuser : ils ne lui sont pas présentés de nouveau avant une heure, sauf si la personne le
 * demande. Certains serveurs bannissent une adresse après trop d'essais manqués, ou préviennent de chacun.
 */
export class Refusals {
  #seen = new Cache(300);
  #key(parts) { return createHash('sha256').update(JSON.stringify(parts)).digest('base64url'); }
  recent(parts) { return this.#seen.get(this.#key(parts), 3600e3) === true; }
  /** Ont-ils déjà été acceptés ? */
  accepted(parts) { return this.#seen.get(this.#key(parts), Infinity) === false; }
  note(parts) { this.#seen.set(this.#key(parts), true); }
  forget(parts) { this.#seen.set(this.#key(parts), false); }
}

// Adresses locales, privées ou réservées (RFC 6890) : aucune ne mène à un site public.
const RESERVED = new BlockList();
for (const [network, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) RESERVED.addSubnet(network, bits, 'ipv4');
// En IPv6, y compris les formes qui contiennent une adresse IPv4 (traduction NAT64, 6to4, Teredo, ancien format).
for (const [network, bits] of [['::', 96], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 32], ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10],
  ['fec0::', 10], ['ff00::', 8]]) RESERVED.addSubnet(network, bits, 'ipv6');

/** Vrai pour une adresse IP locale ou privée (boucle locale, réseau domestique, lien local, adresses réservées). */
export function isPrivateAddress(address) {
  const ip = String(address).toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  if (isIP(ip) === 4) return RESERVED.check(ip, 'ipv4');
  if (isIP(ip) !== 6) return true;   // pas une adresse : on ne peut pas dire où elle mène
  // « ::ffff:192.168.1.1 » et « ::ffff:c0a8:101 » sont la même adresse IPv4.
  const mapped = /^\[::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})\]$/.exec(new URL(`http://[${ip}]`).hostname);
  if (mapped) { const [high, low] = [mapped[1], mapped[2]].map((x) => parseInt(x, 16)); return RESERVED.check([high >> 8, high & 255, low >> 8, low & 255].join('.'), 'ipv4'); }
  return RESERVED.check(ip, 'ipv6');
}

/** Refus d'une adresse du réseau local : sans lui, le lecteur d'article pourrait montrer l'interface d'un routeur ou d'un NAS. */
export const localNetwork = () => new UserError("Le lecteur n'ouvre pas les adresses du réseau local");
