// Fils RSS / Atom et API JSON générique.
import crypto from 'node:crypto';
import { UserError, fetchText, fetchJSON, plain, plainTitle, decodeEntities, parseDate, settle } from './util.js';
import { articleAddress } from '../public/shared.js';
import { attribute } from './html.js';
import { t } from '../public/i18n.js';

// Les recherches ci-dessous avancent toujours : un fil mal formé, ou fait exprès, ne fait pas relire vingt fois la même chose.
/** Contenu d'un passage, sans les marques CDATA. */
function cdata(text) {
  let out = '', at = 0;
  for (;;) {
    const open = text.indexOf('<![CDATA[', at), close = open < 0 ? -1 : text.indexOf(']]>', open + 9);
    if (close < 0) return (out + text.slice(at)).trim();
    out += text.slice(at, open) + text.slice(open + 9, close);
    at = close + 3;
  }
}

/** Contenu de la première de ces balises qui en a un. */
function tag(block, ...names) {
  for (const name of names) {
    const open = new RegExp(`<${name}(?:\\s[^<>]*)?>`, 'i').exec(block);
    if (!open) continue;
    const start = open.index + open[0].length, close = new RegExp(`</${name}>`, 'ig');
    close.lastIndex = start;
    const end = close.exec(block), text = end ? block.slice(start, end.index) : '';
    if (text.trim()) return cdata(text);
  }
  return '';
}

const MAX_ITEMS = 60, MAX_BLOCK = 400000;
/** Articles d'un fil, tels quels. La recherche s'arrête au premier qui n'est pas fermé : rien n'est relu deux fois. */
function itemBlocks(xml) {
  const out = [], open = /<(item|entry)[\s>]/ig;
  for (let m = open.exec(xml); m && out.length < MAX_ITEMS; m = open.exec(xml)) {
    const close = new RegExp(`</${m[1]}\\s*>`, 'ig');
    close.lastIndex = open.lastIndex;
    const end = close.exec(xml);
    if (!end) break;
    out.push(xml.slice(m.index, Math.min(end.index, m.index + MAX_BLOCK)));
    open.lastIndex = close.lastIndex;
  }
  return out;
}
/** Première image d'un contenu, sans les pixels de mesure. */
function firstImage(html) {
  for (let at = html.search(/<img[\s/]/i), n = 0; at >= 0 && n < 8; n++) {
    const end = html.indexOf('>', at);
    if (end < 0) return '';
    const tag = html.slice(at, Math.min(end + 1, at + 8000)), src = attribute(tag, 'src');
    if (src && !/^data:/i.test(src) && !/^[01]$/.test(attribute(tag, 'width')) && !/^[01]$/.test(attribute(tag, 'height'))) return src;
    const next = html.slice(end).search(/<img[\s/]/i);
    at = next < 0 ? -1 : end + next;
  }
  return '';
}

/** Adresse complète (les liens d'un fil sont parfois relatifs à son site), ou null. */
function absolute(link, base) {
  const text = decodeEntities(String(link ?? '').trim());
  if (!text) return null;
  try { const url = new URL(text, base); return /^https?:$/.test(url.protocol) ? (/^https?:/i.test(text) ? text : url.href) : null; } catch { return null; }
}

/**
 * Identité d'un article, la même dans toutes les sections et tous les profils : lu à un endroit, il l'est partout.
 * - `id` : l'identifiant que donne le fil (guid), car il ne change pas quand un titre, donc souvent l'adresse, est retouché.
 *   Quand c'est une adresse, elle est ramenée à sa forme simple : certains y ajoutent une ancre à chaque mise à jour.
 *   À défaut, l'adresse de l'article ; sinon son titre.
 * - `key` : son adresse, quand elle n'appartient qu'à lui dans ce fil. C'est elle qui le fait reconnaître dans un autre fil.
 * Un article donné deux fois par un même fil (même adresse, même titre) n'est gardé qu'une fois, le plus récent.
 */
const hash = (text) => crypto.createHash('sha1').update(text).digest('base64url').slice(0, 14);
export function identify(list, feed) {
  const unique = new Map();
  for (const a of list) {
    const same = `${(a.link && articleAddress(a.link)) || a.guid || ''}|${a.title}`, before = unique.get(same);
    if (!before || (a.date ?? 0) > (before.date ?? 0)) unique.set(same, a);
  }
  const articles = [...unique.values()];
  let host = feed;
  try { host = new URL(feed).hostname.replace(/^www\./, ''); } catch { /* adresse libre : telle quelle */ }
  const addressOf = (link) => { const address = link ? articleAddress(link) : null; return address && `u:${address}`; };
  const named = articles.map((a) => ({ a, guid: a.guid ? (/^https?:/i.test(a.guid) && addressOf(decodeEntities(a.guid))) || `g:${host}|${a.guid}` : null, link: addressOf(a.link) }));
  const uses = (field) => { const n = new Map(); for (const x of named) if (x[field]) n.set(x[field], (n.get(x[field]) ?? 0) + 1); return (x) => n.get(x[field]) === 1; };
  const ownGuid = uses('guid'), ownLink = uses('link');
  for (const x of named) {
    x.a.id = hash(ownGuid(x) ? x.guid : ownLink(x) ? x.link : `r:${feed}|${x.a.guid || x.a.link || ''}|${x.a.title}`);
    if (ownLink(x)) x.a.key = hash(x.link);
    delete x.a.guid;
  }
  return articles;
}

function parseFeed(xml, source) {
  const blocks = itemBlocks(xml);
  // Base des liens relatifs : celle que le fil déclare, sinon l'adresse du site, sinon celle du fil.
  const head = xml.slice(0, Math.max(0, xml.search(/<(item|entry)[\s>]/i))).slice(0, 20000), declared = /\sxml:base=["']([^"']+)["']/i.exec(head)?.[1];
  const site = declared || tag(head, 'link') || (head.match(/<link\b[^<>]*>/gi) ?? []).filter((el) => !/rel=["'](self|hub)["']/i.test(el)).map((el) => attribute(el, 'href')).find(Boolean);
  const base = absolute(site, source.url) ?? source.url;
  const articles = [];
  for (const block of blocks) {
    const title = plainTitle(tag(block, 'title'));
    if (!title) continue;

    // Lien : texte de <link> (RSS) ou attribut href (Atom, de préférence rel="alternate").
    let link = '';
    for (const el of block.match(/<link\b[^<>]*>/gi) ?? []) {
      const href = attribute(el, 'href');
      if (href && ((attribute(el, 'rel') || 'alternate') === 'alternate' || !link)) link = href;
    }
    if (!link) link = tag(block, 'link');
    const raw = decodeEntities(link.trim());

    const summaryHTML = tag(block, 'description', 'summary');
    const contentHTML = tag(block, 'content:encoded', 'content');
    let image = '';
    for (const el of block.match(/<(enclosure|media:content|media:thumbnail)\b[^<>]*>/gi) ?? []) {
      const type = attribute(el, 'type') || attribute(el, 'medium') || 'image';
      if (attribute(el, 'url') && type.startsWith('image')) { image = attribute(el, 'url'); break; }
    }
    if (!image) image = firstImage(decodeEntities((contentHTML + summaryHTML).slice(0, 60000)));

    const guid = tag(block, 'guid', 'id');
    articles.push({
      guid, legacy: source.id + (guid || raw || source.url + title),   // identifiant de l'ancien format
      title,
      summary: plain(summaryHTML || contentHTML).slice(0, 320),
      link: absolute(raw, base),
      date: parseDate(tag(block, 'pubDate', 'published', 'dc:date', 'updated')),
      image: absolute(image, base),
      source: source.name,
    });
  }
  return identify(articles, source.url);
}

// Fil YouTube d'une chaîne ou de sa liste « vidéos ».
const YOUTUBE_FEED = /^https:\/\/www\.youtube\.com\/feeds\/videos\.xml\?/;

async function fetchSource(source) {
  const youtube = YOUTUBE_FEED.test(source.url);
  let xml;
  try { xml = await fetchText(source.url); } catch (error) {
    // Une chaîne sans vidéo longue (seulement des Shorts ou des directs) n'a pas de liste « vidéos » : YouTube répond
    // 404. Ce n'est pas une panne : elle n'a simplement rien à montrer.
    if (youtube && error.status === 404 && source.url.includes('playlist_id=')) return [];
    throw error;
  }
  const articles = parseFeed(xml, source);
  if (!articles.length && !youtube) throw new UserError('Aucun article trouvé (fil RSS invalide ?)');
  return articles;
}

/**
 * Télécharge toutes les sources actives en parallèle. Échoue seulement si aucune ne répond.
 * `received(adresse, articles)` est appelé pour chaque source qui a répondu (voir lib/seen.js).
 */
export async function fetchFeeds(sources, received = null) {
  const active = (sources ?? []).filter((s) => s.enabled);
  if (!active.length) throw new UserError('Aucune source active');
  const articles = [], sourceErrors = {};
  for (const r of await settle(active, fetchSource)) {
    if (r.error) { sourceErrors[r.item.id] = r.error; continue; }
    received?.(r.item.url, r.value);
    articles.push(...r.value);
  }
  const first = Object.values(sourceErrors)[0];
  if (!articles.length && first) {
    if (active.length === 1) throw new UserError('{0}', first);
    throw new UserError("Aucune source n'a répondu ({0})", first);
  }
  return { articles, sourceErrors };
}

// --- API JSON générique ---

/** Navigue dans le JSON avec un chemin pointé : « data.items », « 0.title ». */
function valueAt(path, root) {
  let current = root;
  for (const key of String(path ?? '').split('.').filter(Boolean)) {
    if (Array.isArray(current) && /^\d+$/.test(key)) current = current[Number(key)];
    else if (current && typeof current === 'object' && key in current) current = current[key];
    else return undefined;
  }
  return current ?? undefined;
}

const stringAt = (path, root) => {
  if (!String(path ?? '').trim()) return null;
  const v = valueAt(path, root);
  return typeof v === 'string' ? v : (typeof v === 'number' ? String(v) : null);
};

export async function fetchJSONAPI(options, sourceName, received = null) {
  const headers = {};
  for (const line of String(options.headers ?? '').split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) headers[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  const root = await fetchJSON(options.url, headers);
  const list = valueAt(options.itemsPath, root);
  if (!Array.isArray(list)) throw new UserError('Aucune liste trouvée au chemin « {0} »', options.itemsPath || t('(racine)'));
  const articles = [];
  list.slice(0, 100).forEach((item, index) => {
    const title = stringAt(options.titlePath, item);
    if (!title) return;
    const link = stringAt(options.linkPath, item);
    const image = stringAt(options.imagePath, item);
    const rawDate = String(options.datePath ?? '').trim() ? valueAt(options.datePath, item) : null;
    articles.push({
      legacy: link || `${options.url}#${index}#${title}`,   // identifiant de l'ancien format
      title: plainTitle(title), summary: plain(stringAt(options.subtitlePath, item) ?? ''),
      link: link && /^https?:/i.test(link) ? link : null, date: parseDate(rawDate),
      image: image && /^https?:/i.test(image) ? image : null, source: sourceName,
    });
  });
  if (!articles.length) throw new UserError('Aucun élément avec le champ « {0} »', options.titlePath);
  const known = identify(articles, options.url);
  received?.(options.url, known);
  return { articles: known, sourceErrors: {} };
}
