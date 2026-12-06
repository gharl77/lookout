// Lecture d'un courriel brut (MIME) : en-têtes, parties, encodages. Juste ce qu'il faut pour lire une infolettre : son HTML,
// ou à défaut son texte. Les pièces jointes sont laissées de côté.

/** En-têtes d'un bloc : nom (en minuscules) -> valeur, les lignes repliées réunies. Le premier de chaque nom compte. */
function headersOf(text) {
  const out = new Map();
  for (const line of text.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const at = line.indexOf(':');
    if (at > 0) { const name = line.slice(0, at).trim().toLowerCase(); if (!out.has(name)) out.set(name, line.slice(at + 1).trim()); }
  }
  return out;
}
/** Paramètre d'un en-tête (charset, boundary…). */
const param = (value, name) => { const found = new RegExp(`;\\s*${name}\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, 'i').exec(value ?? ''); return found ? found[1] ?? found[2] : ''; };
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Corps d'une partie (octets en latin1), décodé (base64, quoted-printable) puis lu dans son jeu de caractères. */
function bodyText(body, headers) {
  const how = (headers.get('content-transfer-encoding') ?? '').toLowerCase().trim();
  let bytes;
  if (how === 'base64') bytes = Buffer.from(body.replace(/[^A-Za-z0-9+/=]/g, ''), 'base64');
  else if (how === 'quoted-printable') bytes = Buffer.from(body.replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (m, hex) => String.fromCharCode(parseInt(hex, 16))), 'latin1');
  else bytes = Buffer.from(body, 'latin1');
  const charset = (param(headers.get('content-type'), 'charset') || 'utf-8').toLowerCase();
  try { return new TextDecoder(charset).decode(bytes); } catch { return new TextDecoder('utf-8').decode(bytes); }
}

/**
 * Parties de texte d'un message, dans l'ordre : [{ type, text }]. `raw` : le message entier (Buffer, ou texte en latin1).
 * Les parties « multipart » sont parcourues (sur huit niveaux au plus) ; un message transféré aussi.
 */
export function mimeParts(raw, depth = 0) {
  const text = typeof raw === 'string' ? raw : Buffer.from(raw).toString('latin1');
  const cut = /\r?\n\r?\n/.exec(text), head = cut ? text.slice(0, cut.index) : text;
  let body = cut ? text.slice(cut.index + cut[0].length) : '';
  const headers = headersOf(head), type = (headers.get('content-type') ?? 'text/plain').split(';')[0].trim().toLowerCase();
  if (depth > 8) return [];
  if (type.startsWith('multipart/')) {
    const boundary = param(headers.get('content-type'), 'boundary');
    if (!boundary) return [];
    const end = body.indexOf(`--${boundary}--`);
    if (end >= 0) body = body.slice(0, end);
    // Avant la première frontière : le préambule (« This is a multi-part message »), qui n'est pas une partie.
    return body.split(new RegExp(`(?:^|\\r?\\n)--${escapeRegex(boundary)}[ \\t]*\\r?\\n`)).slice(1).flatMap((part) => mimeParts(part, depth + 1));
  }
  if (type === 'message/rfc822') return mimeParts(body, depth + 1);
  if (!type.startsWith('text/') || /^\s*attachment/i.test(headers.get('content-disposition') ?? '')) return [];
  return [{ type, text: bodyText(body, headers) }];
}

const escapeHTML = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/**
 * Adresses d'un texte déjà échappé, en liens. « &amp; » en fait partie, pas « &gt; » (« <https://…> ») ; ni la ponctuation qui
 * la suit, ni une parenthèse fermante de trop (« (voir https://…) »).
 */
const linked = (text) => text.replace(/https?:\/\/(?:[^\s<>"&]|&amp;){1,4096}/g, (found) => {
  // Parenthèses comptées une fois, puis on recule : une adresse qui finit par mille « ) » ne se recompte pas à chaque pas.
  let end = found.length, open = 0, closed = 0;
  for (const c of found) { if (c === '(') open++; else if (c === ')') closed++; }
  while (end > 0) {
    const c = found[end - 1];
    if (".,;:!?'»".includes(c)) end--;
    else if (c === ')' && closed > open) { closed--; end--; }
    else break;
  }
  const url = found.slice(0, end);
  return `<a href="${url}">${url}</a>${found.slice(end)}`;
});
/** Texte brut -> HTML simple : un paragraphe par bloc séparé d'une ligne vide, les adresses en liens. */
export function textToHTML(text) {
  return String(text).replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
    .map((p) => `<p>${linked(escapeHTML(p).replace(/\n/g, '<br>'))}</p>`).join('\n');
}

/** Ce qu'on lit d'un message : son HTML, sinon son texte mis en HTML. Null si le message n'a rien à lire. */
export function readableHTML(raw) {
  const parts = mimeParts(raw), html = parts.find((p) => p.type === 'text/html'), plain = parts.find((p) => p.type === 'text/plain');
  return html ? html.text : plain ? textToHTML(plain.text) : null;
}

// Pixels espions (1 × 1, cachés) : ils ne disent rien au lecteur, seulement à l'expéditeur qu'on a ouvert le message. La largeur
// ou la hauteur elle-même, pas « border-width:0px » ni « data-width », que portent bien des vraies images.
const TRACKER = /\s(?:width|height)\s*=\s*["']?[0-2](?:px)?["'\s/>]|[\s;"'](?:width|height)\s*:\s*[0-2]px|display\s*:\s*none|visibility\s*:\s*hidden/i;
const ONLINE = /voir (?:la version |ce courriel |cette infolettre |le message )?(?:en ligne|dans (?:le|votre) navigateur|sur le web)|version (?:web|en ligne)|afficher dans (?:le|votre) navigateur|view (?:it |this email |this )?(?:in|on) (?:your |a )?(?:web )?browser|view (?:it )?online|web version|read (?:it )?online|open in browser/i;

/**
 * Prépare le HTML d'une infolettre pour le lecteur : sans pixels espions, sans le lien vers sa version en ligne (« Voir dans le
 * navigateur »), dont l'adresse est rendue à part, et avec des paragraphes là où une mise en page en tableaux n'en a pas : le
 * texte d'une cellule ou d'un bloc devient un paragraphe. Renvoie { html, online }.
 */
export function letterHTML(html) {
  // (Une balise s'arrête au premier « < » : un message mal formé, plein de « <img » jamais refermés, ne fait pas tourner ces
  // expressions des heures ; ce qui n'en est pas une reste tel quel.)
  let clean = String(html).replace(/<img\b[^<>]*>/gi, (tag) => (TRACKER.test(tag) ? '' : tag)), online = null;
  // (Les attributs aussi sont bornés : une seule balise ouverte, pleine de « href », ne se relit pas pour chacun.)
  for (const found of clean.matchAll(/<a\b[^<>]{0,2000}?\bhref\s*=\s*["'](https?:\/\/[^"'<>\s]{1,4096})["'][^<>]{0,2000}>([\s\S]{0,300}?)<\/a>/gi)) {
    if (!ONLINE.test(found[2].replace(/<[^<>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' '))) continue;
    online = found[1].replace(/&amp;/g, '&');
    clean = clean.replace(found[0], '');
    break;
  }
  clean = clean.replace(/<(td|th|div)\b[^<>]*>/gi, '<p>').replace(/<\/(td|th|div)\s*>/gi, '</p>').replace(/(<br\s*\/?>\s*){2,}/gi, '</p><p>');
  return { html: clean, online };
}

// Lignes de service d'une infolettre, qui ne sont pas à lire : désabonnement, préférences, adresse de l'expéditeur.
const CHORES = /d[ée]sabonn|unsubscribe|(g[ée]rer|modifier|mettre à jour) (vos|mes|tes) (pr[ée]f[ée]rences|abonnements)|(update|manage) (your )?(preferences|subscription)|vous recevez (ce|cet) (courriel|message)|you (are )?receiv(ed|ing) this (email|message)|ajoutez-nous à votre carnet|add us to your address book|^(©|copyright)/i;
/** Blocs d'une infolettre sans ses lignes de service. */
export const withoutChores = (blocks) => blocks.filter((b) => !b.text || b.text.length > 300 || !CHORES.test(b.text));
