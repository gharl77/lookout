// CalDAV : les calendriers d'un compte (iCloud, Nextcloud, Stalwart, Fastmail, Radicale…), avec un nom et un mot de passe
// d'application, ou un jeton. PROPFIND pour trouver les calendriers, REPORT pour leurs événements, PUT pour en ajouter un : Lookout ne
// change ni ne retire rien d'autre que ce qu'il vient d'ajouter.
import { createHash, randomUUID } from 'node:crypto';
import { UserError, Refusals, Cache, OWN_NAME, checkURL, connectionError, decodeEntities, settle, tooBig } from './util.js';

const MAX_BYTES = 15e6, MAX_CALENDARS = 60, HOPS = 5;
const refusals = new Refusals(), found = new Cache(100), answered = new Cache(40);
const KNOWN_MS = 6 * 3600e3, SHARED_MS = 60e3;
const hash = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('base64url');

// --- XML ---
const local = (name) => name.slice(name.indexOf(':') + 1).toLowerCase();
/** Fin d'une balise : le premier « > » hors de la valeur d'un attribut. */
function tagEnd(text, from) {
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (c === '>') return i;
    if (c === '"' || c === "'") { i = text.indexOf(c, i + 1); if (i < 0) return -1; }
  }
  return -1;
}
/** Arbre d'un document XML. Les préfixes ne comptent pas : « d:href », « D:href » et « href » sont le même élément. */
export function parseXML(text) {
  const root = { name: '', tag: '', children: [], text: '' }, stack = [root];
  for (let at = 0; at < text.length;) {
    const open = text.indexOf('<', at), top = stack.at(-1);
    if (open < 0) { top.text += decodeEntities(text.slice(at)); break; }
    if (open > at) top.text += decodeEntities(text.slice(at, open));
    if (text.startsWith('<!--', open)) { const end = text.indexOf('-->', open + 4); if (end < 0) break; at = end + 3; continue; }
    if (text.startsWith('<![CDATA[', open)) { const end = text.indexOf(']]>', open + 9); if (end < 0) break; top.text += text.slice(open + 9, end); at = end + 3; continue; }
    const close = tagEnd(text, open + 1);
    if (close < 0) break;
    const tag = text.slice(open + 1, close);
    at = close + 1;
    if (tag[0] === '?' || tag[0] === '!') continue;
    if (tag[0] === '/') { const name = local(tag.slice(1).trim()), i = stack.findLastIndex((x, n) => n > 0 && x.name === name); if (i > 0) stack.length = i; continue; }
    const child = { name: local(/^[^\s/]*/.exec(tag)[0]), tag, children: [], text: '' };
    top.children.push(child);
    if (!tag.endsWith('/') && stack.length < 60) stack.push(child);
  }
  return root;
}
const all = (node, name) => (node?.children ?? []).filter((x) => x.name === name);
const one = (node, ...path) => path.reduce((n, name) => n?.children.find((x) => x.name === name), node);
const textOf = (node) => (node?.text ?? '').trim();
const hrefIn = (node) => textOf(one(node, 'href'));

/** Réponses d'un « multistatus » : [{ href, props }], sans les propriétés que le serveur dit ne pas avoir. */
function answers(text) {
  const multi = one(parseXML(text), 'multistatus');
  if (!multi) throw new UserError('Cette adresse ne répond pas en CalDAV');
  return all(multi, 'response').map((r) => {
    const props = {};
    for (const stat of all(r, 'propstat')) {
      const status = textOf(one(stat, 'status'));
      if (!status || / 2\d\d/.test(status)) for (const p of one(stat, 'prop')?.children ?? []) props[p.name] = p;
    }
    return { href: hrefIn(r), props };
  });
}

// --- Requêtes ---
/** Un mot de passe ne suit une redirection que chez le même propriétaire, et jamais vers une adresse sans chiffrement. */
export function mayFollow(from, to) {
  if (!['http:', 'https:'].includes(to.protocol) || (from.protocol === 'https:' && to.protocol !== 'https:')) return false;
  if (from.hostname === to.hostname) return true;
  const domain = (host) => (/^[\d.]+$|:/.test(host) ? host : host.toLowerCase().split('.').slice(-2).join('.'));
  return domain(from.hostname) === domain(to.hostname);
}
async function bodyOf(response) {
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of response.body ?? []) { size += chunk.length; if (size > MAX_BYTES) throw tooBig(); chunks.push(chunk); }
  } catch (error) { throw error instanceof UserError ? error : connectionError(error); }
  return Buffer.concat(chunks).toString('utf8');
}
async function ask(session, address, method, depth, body, hops = 0) {
  const url = new URL(address, session.base);
  if (!mayFollow(session.base, url)) throw new UserError('Ce serveur renvoie vers une autre adresse : {0}', url.host);
  let response;
  try {
    response = await fetch(url, { method, redirect: 'manual', signal: AbortSignal.timeout(15000), body: `<?xml version="1.0" encoding="utf-8"?>${body}`,
      headers: { Authorization: session.authorization, Depth: depth, 'Content-Type': 'application/xml; charset=utf-8', Accept: 'application/xml, text/xml;q=0.9', 'User-Agent': OWN_NAME } });
  } catch (error) { throw connectionError(error); }
  const moved = response.status >= 300 && response.status < 400 && response.headers.get('location');
  if (moved) {
    await response.body?.cancel().catch(() => {});
    if (hops >= HOPS) throw new UserError('Erreur HTTP {0}', response.status);
    // Derrière un proxy mal réglé, un serveur se croit souvent en « http:// » : la même machine est rejointe en HTTPS.
    const next = new URL(moved, url);
    if (url.protocol === 'https:' && next.protocol === 'http:' && next.hostname === url.hostname) { next.protocol = 'https:'; next.port = url.port; }
    return ask(session, next, method, depth, body, hops + 1);
  }
  if (response.status !== 207) {
    const offered = response.headers.get('www-authenticate') ?? '';
    await response.body?.cancel().catch(() => {});
    if (response.status === 401) throw Object.assign(offered && !/basic|bearer/i.test(offered) ? new UserError('Ce serveur demande une forme de connexion que Lookout ne connaît pas')
      : /(^|\.)google(apis|usercontent)?\.com$/i.test(url.hostname) ? new UserError("Google n'accepte pas de mot de passe ici : ajoutez plutôt ce calendrier par son lien, avec l'« Adresse secrète au format iCal »")
        : new UserError('Connexion refusée : vérifiez l’utilisateur et le mot de passe d’application'), { status: 401, login: true });
    throw Object.assign(new UserError(response.status < 300 || response.status === 404 || response.status === 405 ? 'Cette adresse ne répond pas en CalDAV' : 'Erreur HTTP {0}', response.status), { status: response.status, transient: response.status >= 500 });
  }
  return { url, list: answers(await bodyOf(response)) };
}

// --- Les calendriers d'un compte ---
const NS = 'xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/" xmlns:n="http://nextcloud.com/ns"';
const LOOK = `<d:propfind ${NS}><d:prop><d:resourcetype/><d:displayname/><d:current-user-principal/><c:calendar-home-set/><c:supported-calendar-component-set/><a:calendar-color/><n:deleted-at/><d:current-user-privilege-set/></d:prop></d:propfind>`;
/** Un calendrier d'événements (et non une liste de tâches, une boîte d'invitations ou un calendrier dans la corbeille) : { href, name, color }. */
function calendarOf({ href, props }, url) {
  const kinds = new Set((props.resourcetype?.children ?? []).map((x) => x.name));
  if (!href || !kinds.has('calendar') || kinds.has('deleted-calendar') || textOf(props['deleted-at'])) return null;
  const holds = all(props['supported-calendar-component-set'], 'comp').map((x) => /name\s*=\s*["']([^"']+)/i.exec(x.tag)?.[1]?.toUpperCase());
  if (holds.length && !holds.includes('VEVENT')) return null;
  const full = new URL(href, url), last = full.pathname.split('/').filter(Boolean).at(-1) ?? '';
  let name = textOf(props.displayname);
  if (!name) try { name = decodeURIComponent(last); } catch { name = last; }
  // Ce que le compte peut y faire : sans réponse à cette question, l'ajout est essayé.
  const rights = props['current-user-privilege-set'], may = all(rights, 'privilege').flatMap((x) => x.children.map((c) => c.name));
  return { href: full.href, name: name.slice(0, 120), color: /^#[0-9a-f]{6}/i.exec(textOf(props['calendar-color']))?.[0].toUpperCase() ?? null, writable: !kinds.has('subscribed') && (!rights || !may.length || may.some((x) => ['all', 'write', 'write-content', 'bind'].includes(x))) };
}
async function listAt(session, home) {
  const { url, list } = await ask(session, home, 'PROPFIND', '1', LOOK);
  return list.map((x) => calendarOf(x, url)).filter(Boolean);
}
/** Cherche les calendriers à partir d'une adresse : un calendrier, le compte, ou la racine du serveur (RFC 4791 et 6764). */
async function listFrom(session, address) {
  const { url, list } = await ask(session, address, 'PROPFIND', '0', LOOK);
  const here = list[0], itself = here && calendarOf(here, url);
  if (itself) return [itself];
  let homes = all(here?.props['calendar-home-set'], 'href').map(textOf), from = url;
  const principal = hrefIn(here?.props['current-user-principal']);
  if (!homes.length && principal) {
    const next = await ask(session, new URL(principal, url), 'PROPFIND', '0', LOOK);
    homes = all(next.list[0]?.props['calendar-home-set'], 'href').map(textOf); from = next.url;
  }
  const out = new Map();
  for (const home of homes.length ? homes.slice(0, 5).map((x) => new URL(x, from)) : [url]) for (const c of await listAt(session, home)) out.set(c.href, c);
  if (!out.size) throw new UserError('Aucun calendrier à cette adresse');
  return [...out.values()].slice(0, MAX_CALENDARS);
}
async function discover(session) {
  // Adresse du serveur seule : l'adresse convenue d'abord, puis celle donnée, puis les chemins habituels. Un chemin saisi est essayé en
  // premier, et seul s'il est celui d'un calendrier : effacé, il ne doit pas faire apparaître tous les autres.
  const agreed = new URL('/.well-known/caldav', session.base), path = session.base.pathname;
  const tries = path.length <= 1 ? [agreed, session.base, ...['/remote.php/dav/', '/dav/', '/caldav/', '/dav.php/'].map((x) => new URL(x, session.base))] : /\/(dav|caldav|calendars|principals|remote\.php|SOGo)(\/|\.|$)/i.test(path) ? [session.base] : [session.base, agreed];
  const failures = [];
  for (const address of tries) {
    try { return await listFrom(session, address); } catch (error) {
      if (error.login || error.transient) throw error;
      failures.push([address, error]);
    }
  }
  throw failures.find(([address]) => address === session.base)[1];
}

/** Ouvre un compte : { url, user, password }. Sans utilisateur, le mot de passe est un jeton. */
function open({ url, user, password }) {
  if (!String(password ?? '')) throw new UserError('Mot de passe manquant');
  const base = checkURL(url), name = String(user ?? '').trim();
  base.username = base.password = '';
  return { base, who: [base.origin, name, password], key: hash(base.href, name, password), authorization: name ? `Basic ${Buffer.from(`${name}:${password}`).toString('base64')}` : `Bearer ${password}` };
}
/** Fait quelque chose avec un compte. Un mot de passe refusé n'est pas présenté de nouveau avant une heure, sauf demande. */
async function withAccount(source, fresh, task) {
  const session = open(source);
  if (!fresh && refusals.recent(session.who)) throw new UserError('Connexion refusée : vérifiez l’utilisateur et le mot de passe d’application');
  try {
    const done = await task(session);
    refusals.forget(session.who);
    return done;
  } catch (error) {
    if (error.login) refusals.note(session.who);
    throw error;
  }
}
async function calendarsOf(session, fresh) {
  return (fresh ? null : found.get(session.key, KNOWN_MS)) ?? found.set(session.key, await discover(session));
}
/** Calendriers d'un compte, pour les réglages : [{ href, name, color }]. */
export const davCalendars = (source) => withAccount(source, true, (session) => calendarsOf(session, true));

const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, '');
/**
 * Événements des calendriers retenus (`only` : leurs adresses ; vide : tous) entre deux moments, en texte iCalendar :
 * { calendars: [{ href, name, color, text }], failed: message d'un calendrier qui n'a pas répondu, ou null }.
 */
export const davEvents = (source, from, to, { fresh = false } = {}) => withAccount(source, fresh, async (session) => {
  const wanted = new Set(source.only ?? []), listed = (await calendarsOf(session, fresh)).filter((c) => !wanted.size || wanted.has(c.href));
  if (!listed.length) throw new UserError('Les calendriers choisis n’existent plus dans ce compte');
  const query = `<c:calendar-query ${NS}><d:prop><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${stamp(from)}" end="${stamp(to)}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`;
  const calendars = [];
  let failed = null;
  const read = async (c) => {
    const key = hash(session.key, c.href, stamp(from), stamp(to)), kept = fresh ? null : answered.get(key, SHARED_MS);
    return { ...c, text: kept ?? answered.set(key, (await ask(session, c.href, 'REPORT', '1', query)).list.map((x) => textOf(x.props['calendar-data'])).join('\n')) };
  };
  for (let i = 0; i < listed.length; i += 3) {   // trois à la fois : bien des comptes limitent leurs demandes
    for (const { item, value, reason } of await settle(listed.slice(i, i + 3), read)) {
      if (value) { calendars.push(value); continue; }
      if (reason.login) throw reason;
      if (reason.status === 404) found.set(session.key, undefined);   // calendrier supprimé : la liste est à relire
      failed ??= `${item.name} : ${reason.message}`;
    }
    if (failed && !calendars.length) break;
  }
  if (!calendars.length) throw new UserError('{0}', failed);
  return { calendars, failed };
});

// --- Ajouter un événement ---
// Un retour de ligne, sous toutes ses formes, devient « \n » : aucun texte ne peut ajouter une ligne au calendrier. Les autres caractères
// de contrôle n'ont rien à y faire.
const escape = (text) => String(text ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|[\r\n\u2028\u2029\u0085]/g, '\\n').replace(/\p{Cc}/gu, (c) => (c === '\t' ? c : ''));
/** Une ligne iCalendar, pliée à 75 octets. */
export function fold(line) {
  const out = [];
  let part = '', size = 0;
  for (const c of line) {
    const n = Buffer.byteLength(c);
    if (size + n > 74) { out.push(part); part = ''; size = 0; }
    part += c;
    size += n;
  }
  return [...out, part].join('\r\n ');
}
/** Texte iCalendar d'un événement : { uid, title, start, end, allDay, location, description } ; une journée entière va de minuit à minuit, UTC. */
export function eventText({ uid, title, start, end, allDay, location, description }, now = Date.now()) {
  const day = (ms) => new Date(ms).toISOString().slice(0, 10).replaceAll('-', ''), at = (ms) => stamp(ms);
  return [['BEGIN', 'VCALENDAR'], ['VERSION', '2.0'], ['PRODID', '-//Lookout//FR'], ['CALSCALE', 'GREGORIAN'], ['BEGIN', 'VEVENT'], ['UID', uid], ['DTSTAMP', at(now)],
    ...(allDay ? [['DTSTART;VALUE=DATE', day(start)], ['DTEND;VALUE=DATE', day(Math.max(end, start + 864e5))]] : [['DTSTART', at(start)], ['DTEND', at(Math.max(end, start))]]),
    ['SUMMARY', escape(title)], location && ['LOCATION', escape(location)], description && ['DESCRIPTION', escape(description)], ['END', 'VEVENT'], ['END', 'VCALENDAR']].filter(Boolean).map(([k, v]) => fold(`${k}:${v}`)).join('\r\n') + '\r\n';
}
async function write(session, address, method, headers, body, hops = 0) {
  const url = new URL(address, session.base);
  if (!mayFollow(session.base, url)) throw new UserError('Ce serveur renvoie vers une autre adresse : {0}', url.host);
  let response;
  try { response = await fetch(url, { method, redirect: 'manual', signal: AbortSignal.timeout(15000), body, headers: { Authorization: session.authorization, 'User-Agent': OWN_NAME, ...headers } }); } catch (error) { throw connectionError(error); }
  const moved = response.status >= 300 && response.status < 400 && response.headers.get('location');
  await response.body?.cancel().catch(() => {});
  if (moved && hops < HOPS) return write(session, new URL(moved, url), method, headers, body, hops + 1);
  if (response.status === 401) throw Object.assign(new UserError('Connexion refusée : vérifiez l’utilisateur et le mot de passe d’application'), { status: 401, login: true });
  if (response.status === 403 || response.status === 405) throw Object.assign(new UserError('Ce calendrier n’accepte pas d’ajout'), { status: response.status });
  if (!response.ok) throw Object.assign(new UserError('Erreur HTTP {0}', response.status), { status: response.status });
  return { url: url.href, etag: response.headers.get('etag') };
}
/** Ajoute un événement à un calendrier du compte. Renvoie { url, etag } : de quoi l'enlever. */
export const addDavEvent = (source, href, event) => withAccount(source, true, async (session) => {
  const calendar = (await calendarsOf(session, false)).find((c) => c.href === href);
  if (!calendar) throw new UserError('Les calendriers choisis n’existent plus dans ce compte');
  const uid = randomUUID(), base = calendar.href.endsWith('/') ? calendar.href : `${calendar.href}/`;
  const made = await write(session, `${base}${uid}.ics`, 'PUT', { 'Content-Type': 'text/calendar; charset=utf-8', 'If-None-Match': '*' }, eventText({ ...event, uid }));
  answered.clear();
  return made;
});
/** Enlève un événement que Lookout vient d'ajouter. */
export const removeDavEvent = (source, { url, etag }) => withAccount(source, true, async (session) => {
  await write(session, url, 'DELETE', etag ? { 'If-Match': etag } : {});
  answered.clear();
});
