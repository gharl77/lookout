// Courriels non lus : le nombre et les derniers messages de chaque boîte, par IMAP ou par JMAP. Lookout ne lit que les
// en-têtes (et un court aperçu, en JMAP), et ne modifie rien. Le mot de passe reste sur le serveur.
import { UserError, Refusals, fetchJSON, settle, connectionError } from './util.js';
import { unreadIMAP, mailServer } from './imap.js';
import { completeURL } from '../public/shared.js';

const COUNT = 15, refusals = new Refusals();
const REASONS = { ENOTFOUND: 'Serveur introuvable', EAI_AGAIN: 'Serveur introuvable', ECONNREFUSED: 'Connexion refusée par le serveur', ECONNRESET: 'Connexion coupée', EHOSTUNREACH: 'Machine injoignable', ENETUNREACH: 'Machine injoignable',
  ETIMEDOUT: "Délai d'attente dépassé", DEPTH_ZERO_SELF_SIGNED_CERT: 'Certificat non reconnu', SELF_SIGNED_CERT_IN_CHAIN: 'Certificat non reconnu', UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'Certificat non reconnu', CERT_HAS_EXPIRED: 'Certificat expiré', ERR_TLS_CERT_ALTNAME_INVALID: 'Le certificat n’est pas celui de ce serveur' };
const explain = (error) => (error instanceof UserError ? error : new UserError(REASONS[error?.code] ?? (error?.refused ? 'Le serveur a refusé : {0}' : 'Connexion impossible'), error?.message ?? ''));
const CORE = 'urn:ietf:params:jmap:core', MAIL = 'urn:ietf:params:jmap:mail';

/** Messages non lus de la boîte de réception (ou du dossier nommé) d'un compte JMAP. */
async function unreadJMAP({ host, user, password, folder }, count) {
  const base = completeURL(host).replace(/\/+$/, '');
  // Sans utilisateur, le mot de passe est un jeton d'accès (Fastmail).
  const headers = { Authorization: user ? `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}` : `Bearer ${password}` };
  const refused = (error) => { throw error.status === 401 || error.status === 403 ? Object.assign(new UserError('Connexion refusée : vérifiez l’utilisateur et le mot de passe d’application'), { login: true }) : error; };
  const session = await fetchJSON(/\/(jmap|\.well-known)\b/.test(new URL(base).pathname) ? base : `${base}/.well-known/jmap`, headers, 12000, false).catch(refused);
  const accountId = session.primaryAccounts?.[MAIL], api = session.apiUrl && new URL(session.apiUrl, base).href;
  if (!accountId || !api) throw new UserError('Ce serveur ne répond pas comme un serveur JMAP');
  const call = async (methodCalls) => {
    let response;
    try { response = await fetch(api, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ using: [CORE, MAIL], methodCalls }), signal: AbortSignal.timeout(12000) }); } catch (error) { throw connectionError(error); }
    if (!response.ok) refused(Object.assign(new UserError('Erreur HTTP {0}', response.status), { status: response.status }));
    const answers = (await response.json().catch(() => ({}))).methodResponses ?? [], failed = answers.find(([name]) => name === 'error');
    if (failed) throw new UserError('Le serveur a refusé : {0}', String(failed[1]?.type ?? '').slice(0, 100));
    return Object.fromEntries(answers.map(([, value, id]) => [id, value]));
  };
  const { boxes } = await call([['Mailbox/get', { accountId, properties: ['name', 'role', 'unreadEmails'] }, 'boxes']]);
  const wanted = String(folder ?? '').trim().toLowerCase(), box = (boxes?.list ?? []).find((x) => (wanted ? String(x.name).toLowerCase() === wanted : x.role === 'inbox'));
  if (!box) throw new UserError('Dossier introuvable : {0}', folder || 'INBOX');
  const { list } = await call([['Email/query', { accountId, filter: { operator: 'AND', conditions: [{ inMailbox: box.id }, { notKeyword: '$seen' }] }, sort: [{ property: 'receivedAt', isAscending: false }], limit: count }, 'found'],
    ['Email/get', { accountId, '#ids': { resultOf: 'found', name: 'Email/query', path: '/ids' }, properties: ['subject', 'from', 'receivedAt', 'preview'] }, 'list']]);
  return { unread: Number(box.unreadEmails) || 0, messages: (list?.list ?? []).map((m) => ({ id: String(m.id), from: String(m.from?.[0]?.name || m.from?.[0]?.email || '').slice(0, 120),
    subject: String(m.subject ?? '').slice(0, 200), date: Date.parse(m.receivedAt ?? '') || null, preview: String(m.preview ?? '').replace(/\s+/g, ' ').trim().slice(0, 160) })) };
}

/** Courriels non lus de toutes les boîtes d'une section : { mail: { unread, accounts, messages } }. `fresh` : demandé par la personne. */
export async function fetchMail(options, { fresh = false } = {}) {
  const accounts = (options.accounts ?? []).filter((a) => a.enabled !== false && String(a.host ?? '').trim());
  if (!accounts.length) throw new UserError('Ajoutez une boîte dans les réglages de la section');
  const results = await settle(accounts, async (account) => {
    const host = String(account.host).trim();
    if (!String(account.password ?? '')) throw new UserError('Mot de passe manquant');
    if (account.protocol !== 'jmap' && (!String(account.user ?? '').trim() || /[\r\n\0]/.test(account.user + account.password))) throw new UserError('Utilisateur manquant');
    const who = [account.protocol, host, account.port, account.user, account.password];
    if (!fresh && refusals.recent(who)) throw new UserError('Connexion refusée : vérifiez l’utilisateur et le mot de passe d’application');
    try {
      const found = account.protocol === 'jmap' ? await unreadJMAP({ ...account, host }, COUNT) : await unreadIMAP({ ...account, ...mailServer(host, account.port) }, COUNT);
      refusals.forget(who);
      return found;
    } catch (error) {
      if (error.login) refusals.note(who);
      throw explain(error);
    }
  });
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
