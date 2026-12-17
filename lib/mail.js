// Envoi de courriels par SMTP, sans dépendance : juste ce qu'il faut pour remettre un message à un serveur d'envoi
// (celui d'un fournisseur de courriel ou d'un service d'envoi), avec chiffrement et authentification.
import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';
import { UserError } from './util.js';
import { t } from '../public/i18n.js';

const ADDRESS = /^[^\s<>@,;"]+@[^\s<>@,;"]+\.[^\s<>@,;"]+$/;
/** Adresse de courriel valide, ou erreur claire. Aucun retour de ligne ne peut s'y glisser (en-têtes forgés). */
export function checkAddress(value) {
  const address = String(value ?? '').trim();
  if (!ADDRESS.test(address) || address.length > 254) throw new UserError('Adresse de courriel invalide');
  return address;
}

// Pannes courantes, dites simplement (clés à traduire).
const REASONS = { ENOTFOUND: 'Serveur introuvable', EAI_AGAIN: 'Serveur introuvable', ECONNREFUSED: 'Connexion refusée par le serveur', ECONNRESET: 'Connexion coupée', EHOSTUNREACH: 'Machine injoignable', ENETUNREACH: 'Machine injoignable',
  ETIMEDOUT: "Délai d'attente dépassé", DEPTH_ZERO_SELF_SIGNED_CERT: 'Certificat non reconnu', SELF_SIGNED_CERT_IN_CHAIN: 'Certificat non reconnu', UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'Certificat non reconnu', CERT_HAS_EXPIRED: 'Certificat expiré',
  ERR_TLS_CERT_ALTNAME_INVALID: 'Le certificat n’est pas celui de ce serveur' };
const b64 = (text) => Buffer.from(text, 'utf8').toString('base64');
/** En-tête contenant autre chose que de l'ASCII : encodé selon la RFC 2047. */
const header = (text) => { const clean = String(text ?? '').replace(/[\r\n]+/g, ' ').trim(); return /^[\x20-\x7e]*$/.test(clean) ? clean : `=?UTF-8?B?${b64(clean)}?=`; };
const wrap = (base64) => base64.replace(/.{1,76}/g, '$&\r\n');

/**
 * Texte complet du message (en-têtes et corps en deux versions, texte et HTML).
 * `inline` : images jointes au message et affichées dans le HTML par « cid:<cid> » — [{ cid, type, data }]. C'est
 * le seul moyen d'afficher une image (un logo) sans la servir depuis une adresse publique.
 */
export function buildMessage({ from, to, subject, text, html, name = 'Lookout', inline = [], attachments = [] }) {
  const id = crypto.randomBytes(12).toString('hex'), alt = `lookout-alt-${id}`, rel = `lookout-rel-${id}`, domain = from.split('@')[1];
  const part = (type, content) => [`Content-Type: ${type}; charset=utf-8`, 'Content-Transfer-Encoding: base64', '', wrap(b64(content)).trimEnd()];
  const images = inline.filter((x) => Buffer.isBuffer(x?.data) && /^[\w.@-]+$/.test(String(x.cid)) && /^image\/(png|jpeg|gif)$/.test(String(x.type)));
  const htmlPart = images.length ? [`Content-Type: multipart/related; boundary="${rel}"`, '', `--${rel}`, ...part('text/html', html),
    ...images.flatMap((x) => [`--${rel}`, `Content-Type: ${x.type}`, 'Content-Transfer-Encoding: base64', `Content-ID: <${x.cid}>`, 'Content-Disposition: inline', '', wrap(x.data.toString('base64')).trimEnd()]),
    `--${rel}--`] : part('text/html', html);
  const heads = [`From: ${header(name)} <${from}>`, `To: <${to}>`, `Subject: ${header(subject)}`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${crypto.randomBytes(16).toString('hex')}@${domain}>`, 'MIME-Version: 1.0', 'Auto-Submitted: auto-generated'];
  const alternative = [`Content-Type: multipart/alternative; boundary="${alt}"`, '', `--${alt}`, ...part('text/plain', text), `--${alt}`, ...htmlPart, `--${alt}--`];
  // Pièces jointes (un livre EPUB) : le texte et le HTML du message vont dans la première partie d'un « multipart/mixed ».
  const files = attachments.filter((x) => Buffer.isBuffer(x?.data) && /^[\w.+-]+\/[\w.+-]+$/.test(String(x.type)));
  if (!files.length) return [...heads, ...alternative, ''].join('\r\n');
  const mix = `lookout-mix-${id}`;
  return [...heads, `Content-Type: multipart/mixed; boundary="${mix}"`, '', `--${mix}`, ...alternative,
    ...files.flatMap((x) => { const file = String(x.name || 'fichier').replace(/[^\w.-]+/g, '_').slice(0, 100); return [`--${mix}`, `Content-Type: ${x.type}; name="${file}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${file}"`, '', wrap(x.data.toString('base64')).trimEnd()]; }),
    `--${mix}--`, ''].join('\r\n');
}

/**
 * Remet un message au serveur SMTP. `config` : { host, port, security: 'starttls' | 'tls' | 'none', user, password, from }.
 * Le mot de passe ne figure jamais dans une erreur ni dans un journal.
 */
export async function sendMail(config, message) {
  const host = String(config.host ?? '').trim(), security = ['tls', 'none'].includes(config.security) ? config.security : 'starttls';
  if (!host) throw new UserError("L'envoi de courriels n'est pas configuré sur ce serveur");
  const from = checkAddress(config.from), to = checkAddress(message.to);
  const port = Number(config.port) || (security === 'tls' ? 465 : 587);
  const data = buildMessage({ ...message, from, to });

  // Un nom de serveur ne peut pas être une adresse IP.
  const servername = net.isIP(host) ? undefined : host;
  let socket = security === 'tls' ? tls.connect({ host, port, servername }) : net.connect({ host, port });
  let buffer = '', waiting = null, failure = null;
  const listen = (s) => {
    s.setEncoding('utf8');
    s.setTimeout(20000, () => s.destroy(new Error(t('délai dépassé'))));
    s.on('data', (chunk) => { buffer += chunk; flush(); });
    s.on('error', (error) => { failure = error; flush(); });
    s.on('close', () => { failure ??= new Error(t('connexion fermée')); flush(); });
  };
  // Une réponse est complète quand sa dernière ligne porte un code suivi d'une espace (« 250 OK », pas « 250-… »).
  const flush = () => {
    if (!waiting) return;
    const lines = buffer.split('\r\n'), end = lines.findIndex((line) => /^\d{3}( |$)/.test(line));
    if (end >= 0 && end < lines.length - 1) {
      const reply = lines.slice(0, end + 1);
      buffer = lines.slice(end + 1).join('\r\n');
      const done = waiting; waiting = null;
      done.resolve({ code: Number(reply[end].slice(0, 3)), text: reply.join(' ') });
    } else if (failure) { const done = waiting; waiting = null; done.reject(failure); }
  };
  const reply = () => new Promise((resolve, reject) => { waiting = { resolve, reject }; flush(); });
  const command = async (line, expected, what) => {
    if (line !== null) socket.write(`${line}\r\n`);
    const answer = await reply();
    if (!expected.includes(answer.code)) throw new UserError('Le serveur de courriel a refusé ({0}) : {1}', what, answer.text.replace(/\s+/g, ' ').slice(0, 160));
    return answer;
  };
  listen(socket);
  try {
    await command(null, [220], t('connexion'));
    let hello = await command('EHLO lookout.local', [250], 'EHLO');
    if (security === 'starttls') {
      await command('STARTTLS', [220], 'STARTTLS');
      socket.removeAllListeners('data'); socket.removeAllListeners('error'); socket.removeAllListeners('close');
      socket = tls.connect({ socket, host, servername });
      failure = null; buffer = '';
      listen(socket);
      await new Promise((resolve, reject) => { socket.once('secureConnect', resolve); socket.once('error', reject); });
      hello = await command('EHLO lookout.local', [250], 'EHLO');
    }
    const user = String(config.user ?? ''), password = String(config.password ?? '');
    if (user) {
      // Sans chiffrement, le mot de passe voyagerait en clair : on refuse plutôt que de l'exposer.
      if (security === 'none') throw new UserError("Le serveur de courriel exige un chiffrement pour s'authentifier");
      if (/AUTH[ =][^\r\n]*PLAIN/i.test(hello.text) || !/AUTH[ =][^\r\n]*LOGIN/i.test(hello.text)) {
        await command(`AUTH PLAIN ${b64(`\0${user}\0${password}`)}`, [235], t('authentification'));
      } else {
        await command('AUTH LOGIN', [334], t('authentification'));
        await command(b64(user), [334], t('authentification'));
        await command(b64(password), [235], t('authentification'));
      }
    }
    await command(`MAIL FROM:<${from}>`, [250], t('expéditeur'));
    await command(`RCPT TO:<${to}>`, [250, 251], t('destinataire'));
    await command('DATA', [354], 'DATA');
    // Une ligne qui commence par un point est doublée, pour ne pas être prise pour la fin du message.
    await command(`${data.replace(/\r\n\./g, '\r\n..')}\r\n.`, [250], t('message'));
    // Le message est accepté : on prend congé poliment, sans faire dépendre le résultat de cette dernière réponse.
    await command('QUIT', [221], 'QUIT').catch(() => {});
    return { ok: true };
  } catch (error) {
    if (error instanceof UserError) throw error;
    throw new UserError('Serveur de courriel injoignable ({0})', REASONS[error.code] ? t(REASONS[error.code]) : String(error.message ?? error).slice(0, 120));
  } finally { socket.destroy(); }
}
