// Courriels non lus : le nombre et les derniers messages de chaque boîte, par IMAP ou par JMAP. Lookout ne lit que les
// en-têtes (et un court aperçu, en JMAP), et ne modifie rien. Le mot de passe reste sur le serveur.
import { UserError, Refusals, fetchJSON, settle, connectionError, checkURL } from './util.js';
import { unreadIMAP, latestIMAP, messageIMAP, mailServer } from './imap.js';
import { readableHTML, textToHTML, letterHTML, withoutChores } from './mime.js';
import { extract } from './reader.js';
import { completeURL } from '../public/shared.js';

const COUNT = 15, refusals = new Refusals();
const REASONS = { ENOTFOUND: 'Serveur introuvable', EAI_AGAIN: 'Serveur introuvable', ECONNREFUSED: 'Connexion refusée par le serveur', ECONNRESET: 'Connexion coupée', EHOSTUNREACH: 'Machine injoignable', ENETUNREACH: 'Machine injoignable',
  ETIMEDOUT: "Délai d'attente dépassé", DEPTH_ZERO_SELF_SIGNED_CERT: 'Certificat non reconnu', SELF_SIGNED_CERT_IN_CHAIN: 'Certificat non reconnu', UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'Certificat non reconnu', CERT_HAS_EXPIRED: 'Certificat expiré', ERR_TLS_CERT_ALTNAME_INVALID: 'Le certificat n’est pas celui de ce serveur' };
const explain = (error) => (error instanceof UserError ? error : new UserError(REASONS[error?.code] ?? (error?.refused ? 'Le serveur a refusé : {0}' : 'Connexion impossible'), error?.message ?? ''));
const CORE = 'urn:ietf:params:jmap:core', MAIL = 'urn:ietf:params:jmap:mail';

/** Connexion à un compte JMAP : { call(methodCalls), accountId }. */
async function openJMAP({ host, user, password }) {
  const base = completeURL(host).replace(/\/+$/, '');
  // Sans utilisateur, le mot de passe est un jeton d'accès (Fastmail).
  const headers = { Authorization: user ? `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}` : `Bearer ${password}` };
  const refused = (error) => { throw error.status === 401 || error.status === 403 ? Object.assign(new UserError('Connexion refusée : vérifiez l’utilisateur et le mot de passe d’application'), { login: true }) : error; };
  const session = await fetchJSON(/\/(jmap|\.well-known)\b/.test(new URL(base).pathname) ? base : `${base}/.well-known/jmap`, headers, 12000, false).catch(refused);
  // L'adresse de l'API vient du serveur : elle passe le même contrôle que celles qu'on saisit (jamais un service de métadonnées).
  const accountId = session.primaryAccounts?.[MAIL], api = session.apiUrl && checkURL(new URL(session.apiUrl, base).href).href;
  if (!accountId || !api) throw new UserError('Ce serveur ne répond pas comme un serveur JMAP');
  const call = async (methodCalls) => {
    let response;
    try { response = await fetch(api, { method: 'POST', redirect: 'manual', headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ using: [CORE, MAIL], methodCalls }), signal: AbortSignal.timeout(12000) }); } catch (error) { throw connectionError(error); }
    if (!response.ok) refused(Object.assign(new UserError('Erreur HTTP {0}', response.status), { status: response.status }));
    const answers = (await response.json().catch(() => ({}))).methodResponses ?? [], failed = answers.find(([name]) => name === 'error');
    if (failed) throw new UserError('Le serveur a refusé : {0}', String(failed[1]?.type ?? '').slice(0, 100));
    return Object.fromEntries(answers.map(([, value, id]) => [id, value]));
  };
  return { call, accountId };
}
/** Dossier d'un compte JMAP : celui qu'on a nommé, sinon la boîte de réception. */
async function boxJMAP(call, accountId, folder) {
  const { boxes } = await call([['Mailbox/get', { accountId, properties: ['name', 'role', 'unreadEmails'] }, 'boxes']]);
  const wanted = String(folder ?? '').trim().toLowerCase(), box = (boxes?.list ?? []).find((x) => (wanted ? String(x.name).toLowerCase() === wanted : x.role === 'inbox'));
  if (!box) throw new UserError('Dossier introuvable : {0}', folder || 'INBOX');
  return box;
}
const messageOf = (m) => ({ id: String(m.id), from: String(m.from?.[0]?.name || m.from?.[0]?.email || '').slice(0, 120),
  subject: String(m.subject ?? '').slice(0, 200), date: Date.parse(m.receivedAt ?? '') || null, preview: String(m.preview ?? '').replace(/\s+/g, ' ').trim().slice(0, 160) });

/** Messages non lus de la boîte de réception (ou du dossier nommé) d'un compte JMAP. */
async function unreadJMAP(account, count) {
  const { call, accountId } = await openJMAP(account), box = await boxJMAP(call, accountId, account.folder);
  const { list } = await call([['Email/query', { accountId, filter: { operator: 'AND', conditions: [{ inMailbox: box.id }, { notKeyword: '$seen' }] }, sort: [{ property: 'receivedAt', isAscending: false }], limit: count }, 'found'],
    ['Email/get', { accountId, '#ids': { resultOf: 'found', name: 'Email/query', path: '/ids' }, properties: ['subject', 'from', 'receivedAt', 'preview'] }, 'list']]);
  return { unread: Number(box.unreadEmails) || 0, messages: (list?.list ?? []).map(messageOf) };
}
/** Les derniers messages d'un dossier JMAP, lus ou non. */
async function latestJMAP(account, count) {
  const { call, accountId } = await openJMAP(account), box = await boxJMAP(call, accountId, account.folder);
  const { list } = await call([['Email/query', { accountId, filter: { inMailbox: box.id }, sort: [{ property: 'receivedAt', isAscending: false }], limit: count }, 'found'],
    ['Email/get', { accountId, '#ids': { resultOf: 'found', name: 'Email/query', path: '/ids' }, properties: ['subject', 'from', 'receivedAt', 'preview'] }, 'list']]);
  return (list?.list ?? []).map(messageOf);
}
/** HTML (ou texte mis en HTML) d'un message JMAP ; nul s'il n'existe plus. */
async function messageJMAP(account, id) {
  const { call, accountId } = await openJMAP(account);
  const { got } = await call([['Email/get', { accountId, ids: [String(id)], properties: ['htmlBody', 'textBody', 'bodyValues'], fetchHTMLBodyValues: true, fetchTextBodyValues: true, maxBodyValueBytes: 2e6 }, 'got']]);
  const message = got?.list?.[0];
  if (!message) return null;
  const value = (parts) => (parts ?? []).map((part) => message.bodyValues?.[part.partId]?.value).find((x) => typeof x === 'string');
  const html = (message.htmlBody ?? []).some((part) => part.type === 'text/html') ? value(message.htmlBody) : null;
  return html ?? (value(message.textBody) !== undefined ? textToHTML(value(message.textBody)) : null);
}

/** Boîtes prêtes à interroger d'une section. */
const usable = (options) => (options.accounts ?? []).filter((a) => a.enabled !== false && String(a.host ?? '').trim());
/** Une boîte interrogée : son mot de passe vérifié, ses refus retenus (un mot de passe refusé n'est pas réessayé à chaque minute). */
async function withAccount(account, fresh, run) {
  const host = String(account.host).trim();
  if (!String(account.password ?? '')) throw new UserError('Mot de passe manquant');
  if (account.protocol !== 'jmap' && (!String(account.user ?? '').trim() || /[\r\n\0]/.test(account.user + account.password))) throw new UserError('Utilisateur manquant');
  const who = [account.protocol, host, account.port, account.user, account.password];
  if (!fresh && refusals.recent(who)) throw new UserError('Connexion refusée : vérifiez l’utilisateur et le mot de passe d’application');
  try {
    const found = await run(account.protocol === 'jmap' ? { ...account, host } : { ...account, ...mailServer(host, account.port) });
    refusals.forget(who);
    return found;
  } catch (error) {
    if (error.login) refusals.note(who);
    throw explain(error);
  }
}

/**
 * Courriels non lus de toutes les boîtes d'une section : { mail: { unread, accounts, messages } }. `fresh` : demandé par la personne.
 * Section d'infolettres (`letters`) : voir fetchLetters.
 */
export async function fetchMail(options, { fresh = false, section = '', received = null } = {}) {
  const accounts = usable(options);
  if (!accounts.length) throw new UserError('Ajoutez une boîte dans les réglages de la section');
  if (options.letters) return fetchLetters(accounts, { fresh, section, received });
  const results = await settle(accounts, (account) => withAccount(account, fresh, (ready) => (account.protocol === 'jmap' ? unreadJMAP(ready, COUNT) : unreadIMAP(ready, COUNT))));
  const sourceErrors = {}, messages = [], known = [];
  for (const { item, value, error } of results) {
    if (error) { sourceErrors[item.id] = error; continue; }
    const name = item.name || item.user || item.host;
    known.push({ id: item.id, name, unread: value.unread });
    messages.push(...value.messages.map((m) => ({ ...m, id: `${item.id}|${m.id}`, account: name })));
  }
  if (!known.length) throw new UserError('{0}', Object.values(sourceErrors)[0]);
  return { mail: { unread: known.reduce((n, a) => n + a.unread, 0), accounts: known, messages: messages.sort((a, b) => (b.date ?? 0) - (a.date ?? 0)).slice(0, 40) }, sourceErrors };
}

// --- Infolettres ---
// Un dossier de courriel (« Infolettres », par exemple, où un filtre du serveur range les abonnements) se lit comme un fil :
// chaque message est un article, lu dans le lecteur. Rien n'est modifié dans la boîte : l'état « lu » est celui de Lookout.
const LETTERS = 30, LETTER_DAYS = 30;
/** Les derniers messages du dossier de chaque boîte : { articles, letters: { accounts } }. `section` : son identifiant, que chaque article garde. */
async function fetchLetters(accounts, { fresh, section, received }) {
  const results = await settle(accounts, (account) => withAccount(account, fresh, (ready) => (account.protocol === 'jmap' ? latestJMAP(ready, LETTERS) : latestIMAP(ready, LETTERS, LETTER_DAYS))));
  const sourceErrors = {}, articles = [], known = [];
  for (const { item, value, error } of results) {
    if (error) { sourceErrors[item.id] = error; continue; }
    known.push({ id: item.id, name: item.name || item.user || item.host });
    const mine = value.map((m) => ({ id: `${item.id}|${m.id}`, title: m.subject || '—', source: m.from, date: m.date, summary: m.preview ?? '', letter: section }));
    received?.(`courriel:${item.id}`, mine);   // moment où Lookout a reçu chaque message (voir lib/seen.js)
    articles.push(...mine);
  }
  if (!known.length) throw new UserError('{0}', Object.values(sourceErrors)[0]);
  return { articles: articles.sort((a, b) => (b.date ?? 0) - (a.date ?? 0)), letters: { accounts: known }, sourceErrors };
}

const letters = new Map();   // « boîte|message|serveur|dossier » -> { time, page } : un message se relit sans rouvrir la boîte
/**
 * Une infolettre à lire : { title, blocks, words, minutes, url, … } comme une page du lecteur. `id` : celui de son article
 * (« boîte|message »). `url` est l'adresse de sa version en ligne quand elle en donne une, sinon une adresse propre au message.
 */
export async function readLetter(options, id) {
  const at = String(id).indexOf('|'), accountID = String(id).slice(0, at), messageID = String(id).slice(at + 1);
  const account = at > 0 && usable(options).find((a) => a.id === accountID);
  if (!account || !messageID) throw new UserError('Message introuvable');
  // Un numéro de message IMAP ne vaut que dans son dossier : le serveur et le dossier font partie de la clé. Les identifiants aussi :
  // la copie d'une section envoyée à un autre profil garde les mêmes boîtes, sans le mot de passe, et ne doit rien relire d'ici.
  const key = JSON.stringify([id, account.protocol, account.host, account.port, account.folder, account.user, account.password]), known = letters.get(key);
  if (known && Date.now() - known.time < 30 * 60e3) return known.page;
  const html = await withAccount(account, true, async (ready) => (account.protocol === 'jmap' ? messageJMAP(ready, messageID) : readableHTML(await messageIMAP(ready, messageID) ?? '')));
  if (!html) throw new UserError('Ce message n’a pas de texte à lire');
  const { html: clean, online } = letterHTML(html);
  const read = extract(`<article>${clean}</article>`, online ?? 'https://courriel.invalid/', { whole: true }), blocks = withoutChores(read.blocks);
  const words = blocks.filter((b) => b.text).reduce((n, b) => n + b.text.split(/\s+/).length, 0);
  // Le nom du site serait celui de l'outil d'envoi, ou rien : c'est l'expéditeur qui est montré (voir readFor).
  const page = { ...read, site: '', blocks, words, minutes: Math.max(1, Math.round(words / 220)), url: online ?? `courriel:${encodeURIComponent(id)}`, online: Boolean(online) };
  if (!page.words) throw new UserError('Ce message n’a pas de texte à lire');
  if (letters.size > 60) letters.clear();
  letters.set(key, { time: Date.now(), page });
  return page;
}
