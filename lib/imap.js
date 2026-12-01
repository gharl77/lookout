// Petit client IMAP : ouvre un dossier en lecture seule, compte les messages non lus et lit l'en-tête des plus récents.
// Rien n'est modifié sur le serveur, aucun message n'est marqué comme lu.
import net from 'node:net';
import tls from 'node:tls';
import { UserError } from './util.js';

const TIMEOUT = 12000, MAX_BYTES = 4e6;

/** Nom de dossier dans l'encodage d'IMAP (UTF-7 modifié) : « Éléments » -> « &AMk-l&AOk-ments ». */
export const mailboxName = (name) => String(name).replace(/&/g, '&-').replace(/[^\x20-\x7e]+/g, (run) => `&${Buffer.from(run, 'utf16le').swap16().toString('base64').replace(/=+$/, '').replace(/\//g, ',')}-`);
const quoted = (text) => `"${String(text).replace(/[\\"]/g, '\\$&')}"`;

/** Texte d'un en-tête de courriel : mots encodés (=?utf-8?B?…?=), suites repliées, octets bruts. */
export function decodeHeader(text) {
  const decode = (charset, bytes) => { try { return new TextDecoder(charset).decode(bytes); } catch { return bytes.toString('latin1'); } };
  return String(text ?? '').replace(/\r?\n[ \t]+/g, ' ').replace(/(=\?[^?]+\?[bq]\?[^?]*\?=)\s+(?==\?[^?]+\?[bq]\?)/gi, '$1')
    .replace(/=\?([^?*]+)(?:\*[^?]*)?\?([bq])\?([^?]*)\?=/gi, (m, charset, how, body) => decode(charset, /b/i.test(how) ? Buffer.from(body, 'base64')
      : Buffer.from(body.replace(/_/g, ' ').replace(/=([0-9a-f]{2})/gi, (x, hex) => String.fromCharCode(parseInt(hex, 16))), 'latin1')))
    .replace(/\p{Cc}+/gu, ' ').replace(/\s+/g, ' ').trim();
}
/** Nom de l'expéditeur : « Alex Tremblay » <a@b.ca> -> Alex Tremblay. */
export function senderName(from) {
  const text = decodeHeader(from), named = /^\s*"?([^"<]*?)"?\s*<([^>]*)>/.exec(text);
  return ((named ? named[1].trim() || named[2] : text) || '').replace(/\\(.)/g, '$1').slice(0, 120);
}

class Session {
  #socket; #buffer = Buffer.alloc(0); #waiting = null; #failure = null; #tag = 0; #received = 0;
  constructor(socket) { this.#attach(socket); }
  #attach(socket) {
    this.#socket = socket;
    socket.setTimeout(TIMEOUT, () => this.#fail(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
    socket.on('data', (chunk) => {
      this.#received += chunk.length;
      if (this.#received > MAX_BYTES) return this.#fail(new UserError('Réponse trop volumineuse'));
      this.#buffer = Buffer.concat([this.#buffer, chunk]);
      this.#waiting?.();
    });
    socket.on('error', (error) => this.#fail(error));
    socket.on('close', () => this.#fail(Object.assign(new Error('closed'), { code: 'ECONNRESET' })));
  }
  #fail(error) { this.#failure ??= error; this.#socket.destroy(); this.#waiting?.(); }
  close() { this.#socket.removeAllListeners('close'); this.#socket.end(); this.#socket.destroy(); }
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
        throw Object.assign(new Error(answer.slice(0, 200)), { refused: true, code: /\[(\w+)/.exec(answer)?.[1] ?? '' });
      }
      lines.push(line);
    }
  }
  /** Passe la connexion en TLS (après STARTTLS). */
  secure(servername) {
    const plain = this.#socket;
    for (const event of ['data', 'error', 'close', 'timeout']) plain.removeAllListeners(event);
    return new Promise((resolve, reject) => {
      const socket = tls.connect({ socket: plain, servername }, () => { socket.removeListener('error', reject); this.#buffer = Buffer.alloc(0); this.#attach(socket); resolve(); });
      socket.once('error', reject);
    });
  }
}

/** Une connexion ouverte : TLS dès le départ, ou en clair (STARTTLS ensuite, ou réseau local). */
const connect = (host, port, secure) => new Promise((resolve, reject) => {
  const socket = secure ? tls.connect({ host, port, servername: net.isIP(host) ? undefined : host }) : net.connect({ host, port });
  const timer = setTimeout(() => socket.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })), TIMEOUT);
  socket.once(secure ? 'secureConnect' : 'connect', () => { clearTimeout(timer); socket.removeListener('error', reject); resolve(socket); });
  socket.once('error', (error) => { clearTimeout(timer); reject(error); });
});

const header = (block, name) => new RegExp(`^${name}:[ \\t]*((?:[^\\r\\n]|\\r?\\n[ \\t])*)`, 'im').exec(block)?.[1] ?? '';
/** Octets d'en-tête : UTF-8 s'il se lit, sinon les caractères tels quels. */
function bytesToText(bytes) { try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return bytes.toString('latin1'); } }

/** Messages non lus d'un dossier : { unread, messages: [{ id, from, subject, date }] }, les plus récents d'abord. */
export async function unreadIMAP({ host, port, security, user, password, folder }, count) {
  const session = new Session(await connect(host, port, security === 'tls'));
  try {
    const hello = await session.line();
    if (!/^\* (OK|PREAUTH)/i.test(hello.text)) throw new UserError('Ce serveur ne répond pas comme un serveur IMAP');
    if (security === 'starttls') { await session.command('STARTTLS'); await session.secure(host); }
    try { await session.command(`LOGIN ${quoted(user)} ${quoted(password)}`); } catch (error) {
      if (error.refused) throw Object.assign(new UserError('Connexion refusée : vérifiez l’utilisateur et le mot de passe d’application'), { login: true });
      throw error;
    }
    try { await session.command(`EXAMINE ${quoted(mailboxName(folder || 'INBOX'))}`); } catch (error) {
      if (error.refused) throw new UserError('Dossier introuvable : {0}', folder || 'INBOX');
      throw error;
    }
    const found = (await session.command('UID SEARCH UNSEEN')).map((l) => /^\* SEARCH\b(.*)$/i.exec(l.text)?.[1]).filter((x) => x !== undefined).join(' ');
    const uids = found.trim().split(/\s+/).filter(Boolean).map(Number).filter(Number.isFinite).sort((a, b) => a - b), wanted = uids.slice(-count);
    const messages = [];
    if (wanted.length) {
      for (const line of await session.command(`UID FETCH ${wanted.join(',')} (UID INTERNALDATE BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])`)) {
        const uid = /\bUID (\d+)/i.exec(line.text)?.[1];
        if (!uid || !/FETCH/i.test(line.text)) continue;
        const block = line.literals.length ? bytesToText(line.literals[0]) : '', received = Date.parse(/INTERNALDATE "\s*([^"]+)"/i.exec(line.text)?.[1]?.replace(/^(\d{1,2})-(\w{3})-(\d{4})/, '$1 $2 $3') ?? '');
        messages.push({ id: uid, from: senderName(header(block, 'From')), subject: decodeHeader(header(block, 'Subject')).slice(0, 200), date: received || Date.parse(header(block, 'Date')) || null });
      }
    }
    await session.command('LOGOUT').catch(() => {});
    return { unread: uids.length, messages: messages.sort((a, b) => (b.date ?? 0) - (a.date ?? 0)) };
  } finally { session.close(); }
}
