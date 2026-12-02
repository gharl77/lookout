// Petit client IMAP : ouvre un dossier en lecture seule, compte les messages non lus et lit l'en-tête des plus récents.
// Rien n'est modifié sur le serveur, aucun message n'est marqué comme lu.
import net from 'node:net';
import tls from 'node:tls';
import { UserError } from './util.js';

const TIMEOUT = 12000, WHOLE_MS = 45e3, MAX_BYTES = 4e6;
const late = () => Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' });

/** Nom de dossier dans l'encodage d'IMAP (UTF-7 modifié) : « Éléments » -> « &AMk-l&AOk-ments ». */
export const mailboxName = (name) => String(name).replace(/&/g, '&-').replace(/[^\x20-\x7e]+/g, (run) => `&${Buffer.from(run, 'utf16le').swap16().toString('base64').replace(/=+$/, '').replace(/\//g, ',')}-`);
const quoted = (text) => `"${String(text).replace(/[\\"]/g, '\\$&')}"`;

const WORD = /=\?([^?*\s]+)(?:\*[^?]*)?\?([bq])\?([^?]*)\?=/gi;
/** Texte d'un en-tête de courriel : mots encodés (=?utf-8?B?…?=), suites repliées, octets bruts. */
export function decodeHeader(text) {
  const decode = (charset, bytes) => { try { return new TextDecoder(charset).decode(bytes); } catch { return bytes.toString('latin1'); } };
  const bytesOf = (how, body) => (/b/i.test(how) ? Buffer.from(body, 'base64') : Buffer.from(body.replace(/_/g, ' ').replace(/=([0-9a-f]{2})/gi, (x, hex) => String.fromCharCode(parseInt(hex, 16))), 'latin1'));
  return String(text ?? '').slice(0, 8000).replace(/\r?\n[ \t]+/g, ' ')
    // Les mots qui se suivent se lisent d'un trait : un caractère peut être coupé entre deux.
    .replace(/=\?[^?]+\?[bq]\?[^?]*\?=(?:\s*=\?[^?]+\?[bq]\?[^?]*\?=)*/gi, (run) => {
      let out = '', charset = '', parts = [];
      const flush = () => { if (parts.length) out += decode(charset, Buffer.concat(parts)); parts = []; };
      for (const [, name, how, body] of run.matchAll(WORD)) {
        if (name.toLowerCase() !== charset) { flush(); charset = name.toLowerCase(); }
        parts.push(bytesOf(how, body));
      }
      flush();
      return out;
    })
    .replace(/\p{Cc}+/gu, ' ').replace(/\s+/g, ' ').trim();
}
/** Serveur tel qu'on l'a tapé (« imap.exemple.com », « imap.exemple.com:993 », « imaps://… ») : { host, port }. */
export function mailServer(typed, port) {
  const text = String(typed ?? '').trim().replace(/^\w+:\/\//, '').replace(/\/.*$/, ''), [, name = text, own] = /^(\[[^\]]+\]|[^:]+):(\d{1,5})$/.exec(text) ?? [];
  return { host: name.replace(/^\[|\]$/g, ''), port: Number(own) || Number(port) };
}
/** Nom de l'expéditeur : « Alex Tremblay » <a@b.ca> -> Alex Tremblay. */
export function senderName(from) {
  const text = decodeHeader(from), named = /^\s*"?([^"<]*?)"?\s*<([^>]*)>/.exec(text);
  return ((named ? named[1].trim() || named[2] : text) || '').replace(/\\(.)/g, '$1').slice(0, 120);
}

class Session {
  #socket; #buffer = Buffer.alloc(0); #waiting = null; #failure = null; #tag = 0; #received = 0; #stop = null;
  constructor(socket) { this.#attach(socket); }
  #attach(socket) {
    this.#socket = socket;
    socket.setTimeout(TIMEOUT, () => this.#fail(late()));
    socket.on('data', (chunk) => {
      this.#received += chunk.length;
      if (this.#received > MAX_BYTES) return this.#fail(new UserError('Réponse trop volumineuse'));
      this.#buffer = Buffer.concat([this.#buffer, chunk]);
      this.#waiting?.();
    });
    socket.on('error', (error) => this.#fail(error));
    socket.on('close', () => this.#fail(Object.assign(new Error('closed'), { code: 'ECONNRESET' })));
  }
  #fail(error) { this.#failure ??= error; this.#socket.destroy(); this.#waiting?.(); this.#stop?.(error); }
  close() { this.#socket.removeAllListeners('close'); this.#socket.end(); this.#socket.destroy(); }
  /** Trop long : un serveur qui répond au compte-gouttes ne bloque pas la section. */
  expire() { this.#fail(late()); }
  async #more() {
    if (this.#failure) throw this.#failure;
    await new Promise((resolve) => { this.#waiting = resolve; });
    this.#waiting = null;
    if (this.#failure && !this.#buffer.length) throw this.#failure;
  }
  /** Une ligne de réponse, avec ses passages littéraux ({n} octets) : { text, literals }. */
  async line() {
    const literals = [];
    let text = '';
    for (;;) {
      const end = this.#buffer.indexOf('\r\n');
      if (end < 0) { await this.#more(); continue; }
      const part = this.#buffer.subarray(0, end).toString('latin1'), size = /\{(\d+)\+?\}$/.exec(part);
      if (!size) { this.#buffer = this.#buffer.subarray(end + 2); return { text: text + part, literals }; }
      const length = Number(size[1]), start = end + 2;
      if (length > MAX_BYTES) throw new UserError('Réponse trop volumineuse');
      if (this.#buffer.length < start + length) { await this.#more(); continue; }
      literals.push(this.#buffer.subarray(start, start + length));
      text += `${part.slice(0, -size[0].length)}\u0000${literals.length - 1}\u0000`;
      this.#buffer = this.#buffer.subarray(start + length);
    }
  }
  /** Envoie une commande et renvoie les lignes non sollicitées reçues avant sa réponse ; une erreur porte le refus du serveur. */
  async command(text) {
    const tag = `L${++this.#tag}`, lines = [];
    this.#socket.write(`${tag} ${text}\r\n`);
    for (;;) {
      const line = await this.line();
      if (line.text.startsWith(`${tag} `)) {
        const answer = line.text.slice(tag.length + 1);
        if (/^OK\b/i.test(answer)) return lines;
        throw Object.assign(new Error(bytesToText(Buffer.from(answer.slice(0, 200), 'latin1'))), { refused: true, code: /\[(\w+)/.exec(answer)?.[1] ?? '' });
      }
      lines.push(line);
    }
  }
  /** Passe la connexion en TLS (après STARTTLS). */
  secure(host) {
    const plain = this.#socket;
    for (const event of ['data', 'error', 'close', 'timeout']) plain.removeAllListeners(event);
    return new Promise((resolve, reject) => {
      // Un nom de serveur ne peut pas être une adresse IP.
      const socket = tls.connect({ socket: plain, host, servername: net.isIP(host) ? undefined : host }, () => { done(); this.#buffer = Buffer.alloc(0); this.#attach(socket); resolve(); });
      const timer = setTimeout(() => { plain.destroy(); this.#stop?.(late()); }, TIMEOUT), done = () => { clearTimeout(timer); this.#stop = null; socket.removeListener('error', failed); };
      const failed = this.#stop = (error) => { done(); socket.on('error', () => {}); reject(error); };
      socket.once('error', failed);
    });
  }
}

/** Une connexion ouverte : TLS dès le départ, ou en clair (STARTTLS ensuite, ou réseau local). */
const connect = (host, port, secure) => new Promise((resolve, reject) => {
  const socket = secure ? tls.connect({ host, port, servername: net.isIP(host) ? undefined : host }) : net.connect({ host, port });
  const timer = setTimeout(() => socket.destroy(late()), TIMEOUT);
  socket.once(secure ? 'secureConnect' : 'connect', () => { clearTimeout(timer); socket.removeListener('error', reject); resolve(socket); });
  socket.once('error', (error) => { clearTimeout(timer); reject(error); });
});

const header = (block, name) => new RegExp(`^${name}:[ \\t]*((?:[^\\r\\n]|\\r?\\n[ \\t])*)`, 'im').exec(block)?.[1] ?? '';
/** Octets d'en-tête : UTF-8 s'il se lit, sinon les caractères tels quels. */
function bytesToText(bytes) { try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return bytes.toString('latin1'); } }

/** Un refus qui ne dit rien du mot de passe : panne passagère, trop de connexions… Le répéter plus tard ne fera pas bannir le serveur. */
const passing = ({ code, message }) => /^(UNAVAILABLE|INUSE|SERVERBUG|LIMIT|CONTACTADMIN|PRIVACYREQUIRED)$/i.test(code) || /too many|simultaneous|try again|temporar|unavailable/i.test(message);
const said = (message) => message.replace(/^(NO|BAD)\s+/i, '').replace(/^\[[^\]]*\]\s*/, '').slice(0, 120) || message;

/** Ouvre un dossier en lecture seule (EXAMINE) : { session, whole }, à refermer. Les refus sont dits clairement. `wholeMs` borne tout, connexion comprise. */
async function openFolder({ host, port, security, user, password, folder }, wholeMs) {
  const session = new Session(await connect(host, port, security === 'tls')), whole = setTimeout(() => session.expire(), wholeMs);
  try {
    const hello = await session.line();
    if (!/^\* (OK|PREAUTH)/i.test(hello.text)) throw new UserError('Ce serveur ne répond pas comme un serveur IMAP');
    if (security === 'starttls') { await session.command('STARTTLS'); await session.secure(host); }
    try { await session.command(`LOGIN ${quoted(user)} ${quoted(password)}`); } catch (error) {
      if (!error.refused) throw error;
      if (passing(error)) throw new UserError('Le serveur a refusé : {0}', said(error.message));
      throw Object.assign(new UserError('Connexion refusée : vérifiez l’utilisateur et le mot de passe d’application'), { login: true });
    }
    try { await session.command(`EXAMINE ${quoted(mailboxName(folder || 'INBOX'))}`); } catch (error) {
      if (error.refused) throw new UserError('Dossier introuvable : {0}', folder || 'INBOX');
      throw error;
    }
    return { session, whole };
  } catch (error) { clearTimeout(whole); session.close(); throw error; }
}
/** Une session ouverte sur le dossier, le temps de `work(session)` ; jamais plus de `wholeMs` en tout. */
async function inFolder(account, wholeMs, work) {
  const { session, whole } = await openFolder(account, wholeMs);
  try {
    const result = await work(session);
    await session.command('LOGOUT').catch(() => {});
    return result;
  } finally { clearTimeout(whole); session.close(); }
}
const uidsOf = (lines) => lines.map((l) => /^\* SEARCH\b(.*)$/i.exec(l.text)?.[1]).filter((x) => x !== undefined).join(' ').trim().split(/\s+/).filter(Boolean).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
/** En-têtes des messages `uids` : [{ id, from, subject, date }], les plus récents d'abord. */
async function headersOfUIDs(session, uids) {
  const messages = [];
  if (!uids.length) return messages;
  for (const line of await session.command(`UID FETCH ${uids.join(',')} (UID INTERNALDATE BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])`)) {
    const uid = /\bUID (\d+)/i.exec(line.text)?.[1];
    if (!uid || !/FETCH/i.test(line.text)) continue;
    const block = line.literals.length ? bytesToText(line.literals[0]) : '', received = Date.parse(/INTERNALDATE "\s*([^"]+)"/i.exec(line.text)?.[1]?.replace(/^(\d{1,2})-(\w{3})-(\d{4})/, '$1 $2 $3') ?? '');
    messages.push({ id: uid, from: senderName(header(block, 'From')), subject: decodeHeader(header(block, 'Subject')).slice(0, 200), date: received || Date.parse(header(block, 'Date')) || null });
  }
  return messages.sort((a, b) => (b.date ?? 0) - (a.date ?? 0));
}

/** Messages non lus d'un dossier : { unread, messages: [{ id, from, subject, date }] }, les plus récents d'abord. */
export function unreadIMAP(account, count, wholeMs = WHOLE_MS) {
  return inFolder(account, wholeMs, async (session) => {
    const uids = uidsOf(await session.command('UID SEARCH UNSEEN UNDELETED'));
    return { unread: uids.length, messages: await headersOfUIDs(session, uids.slice(-count)) };
  });
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Les derniers messages d'un dossier, lus ou non, reçus depuis `days` jours : [{ id, from, subject, date }]. */
export function latestIMAP(account, count, days = 30, wholeMs = WHOLE_MS) {
  const since = new Date(Date.now() - days * 864e5), day = `${since.getUTCDate()}-${MONTHS[since.getUTCMonth()]}-${since.getUTCFullYear()}`;
  return inFolder(account, wholeMs, async (session) => headersOfUIDs(session, uidsOf(await session.command(`UID SEARCH SINCE ${day} UNDELETED`)).slice(-count)));
}

/** Un message entier, tel quel (octets) ; nul s'il n'existe plus. Il n'est pas marqué comme lu. */
export function messageIMAP(account, uid, wholeMs = WHOLE_MS) {
  if (!/^\d{1,10}$/.test(String(uid))) throw new UserError('Message introuvable');
  return inFolder(account, wholeMs, async (session) => {
    for (const line of await session.command(`UID FETCH ${uid} (UID BODY.PEEK[])`)) if (/FETCH/i.test(line.text) && line.literals.length) return line.literals[0];
    return null;
  });
}
