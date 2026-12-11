// Fils RSS / Atom et API JSON générique.
import crypto from 'node:crypto';
import { UserError, fetchText, fetchJSON, plain, plainTitle, decodeEntities, decodeText, parseDate, settle, Cache } from './util.js';
import { extract, noteRefusal, refusesReaders } from './reader.js';
import { articleAddress, completeURL, isTopicFeed } from '../public/shared.js';
import { attribute } from './html.js';
import { t } from '../public/i18n.js';
import { topicAddress, bingAddress, joinTopic } from './topics.js';
import { keepText } from './texts.js';
import { pageArticles } from './pages.js';
import { fetchPublic } from './public-fetch.js';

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
function itemBlocks(xml, names = 'item|entry', limit = MAX_ITEMS) {
  const out = [], open = new RegExp(`<(${names})[\\s>]`, 'ig');
  for (let m = open.exec(xml); m && out.length < limit; m = open.exec(xml)) {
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

/** Lien qui passe par un service de mesure : l'adresse où il mène (Bing Actualités, alertes Google). */
function unwrap(link) {
  if (!/^https?:\/\/(www\.)?(bing\.com\/news\/apiclick|google\.[a-z.]+\/url\?)/i.test(link)) return link;
  try { const to = new URL(link).searchParams.get('url'); return /^https?:\/\//i.test(to ?? '') ? to : link; } catch { return link; }
}

/** Adresse complète (les liens d'un fil sont parfois relatifs à son site), ou null. */
function absolute(link, base) {
  const text = decodeEntities(String(link ?? '').trim());
  if (!text) return null;
  try {
    const url = new URL(text, base);
    if (!/^https?:$/.test(url.protocol)) return null;
    if (/^https?:/i.test(text)) return text;
    url.username = url.password = '';   // le mot de passe d'un fil sert à le lire, il ne passe pas dans les liens de ses articles
    return url.href;
  } catch { return null; }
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

/** Titre d'un article qui n'en a pas (message de Mastodon, note) : sa première phrase, ou son début coupé à un mot. */
function headline(text) {
  const first = /^(.{20,120}?[.!?…])(?=\s|$)/.exec(text)?.[1] ?? text;
  if (first.length <= 120) return first;
  return `${first.slice(0, 119).replace(/\s+\S*$/, '')}…`;
}
/** Durée d'un épisode, en secondes : « 1:02:03 », « 45:10 » ou un nombre. */
function seconds(text) {
  const parts = String(text ?? '').trim().split(':').map(Number);
  return parts.length && parts.length < 4 && parts.every((n) => Number.isFinite(n) && n >= 0) ? Math.round(parts.reduce((total, n) => total * 60 + n, 0)) || null : null;
}
const AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|flac|wav)(\?|$)/i;

/** Texte entier d'un article, s'il dit plus que son chapeau, ou s'il est tout l'article (un message sans titre). */
const fullText = (content, summary, title) => (content.length > 1200 ? content : (!title || summary.length > 1200) && (content || summary)) || '';

/** Contenu d'un fil RSS ou Atom : { title, articles }. */
function parseXML(xml, source) {
  const blocks = itemBlocks(xml);
  // Base des liens relatifs : celle que le fil déclare, sinon l'adresse du site, sinon celle du fil.
  const head = xml.slice(0, Math.max(0, xml.search(/<(item|entry)[\s>]/i))).slice(0, 20000), declared = /\sxml:base=["']([^"']+)["']/i.exec(head)?.[1];
  const site = declared || tag(head, 'link') || (head.match(/<link\b[^<>]*>/gi) ?? []).filter((el) => !/rel=["'](self|hub)["']/i.test(el)).map((el) => attribute(el, 'href')).find(Boolean);
  const base = absolute(site, source.url) ?? source.url;
  // Vignette d'une émission (balado) : celle de l'épisode, sinon celle de l'émission. Un fil d'articles ne s'en sert pas.
  const cover = (text) => attribute((text.match(/<itunes:image\b[^<>]*>/i) ?? [''])[0], 'href');
  const show = cover(head);
  const articles = [];
  for (const block of blocks) {
    const summaryHTML = tag(block, 'description', 'summary', 'itunes:summary');
    const contentHTML = tag(block, 'content:encoded', 'content');
    const text = plain(summaryHTML || contentHTML);
    let given = plainTitle(tag(block, 'title')), outlet = '';
    // Fil qui en réunit d'autres (Google Actualités) : chaque article nomme son journal, répété à la fin du titre.
    if (/<source\b/i.test(block)) {
      outlet = plain(tag(block, 'source')).slice(0, 60);
      if (outlet && given.endsWith(` - ${outlet}`)) given = given.slice(0, -outlet.length - 3).trim(); else outlet = '';
    }
    const press = /<News:Source>/i.test(block) ? plain(tag(block, 'News:Source')).replace(/\s+(via|on|sur) MSN$/i, '').slice(0, 60) : '';   // Bing Actualités
    const title = given || headline(text);
    if (!title) continue;

    // Lien : texte de <link> (RSS) ou attribut href (Atom, de préférence rel="alternate").
    let link = '';
    for (const el of block.match(/<link\b[^<>]*>/gi) ?? []) {
      const href = attribute(el, 'href');
      if (href && ((attribute(el, 'rel') || 'alternate') === 'alternate' || !link)) link = href;
    }
    if (!link) link = tag(block, 'link');
    const raw = unwrap(decodeEntities(link.trim()));

    let image = '', audio = null, video = null;
    for (const el of block.match(/<(enclosure|media:content|media:thumbnail)\b[^<>]*>/gi) ?? []) {
      const type = attribute(el, 'type') || attribute(el, 'medium'), url = attribute(el, 'url');
      if (!url) continue;
      if (type ? type.startsWith('audio') : AUDIO.test(url)) audio ??= absolute(url, base);
      else if (/^video/i.test(type)) video ??= { seconds: Math.round(Number(attribute(el, 'duration'))) || null };   // un article qui est une vidéo
      else if (!image && (!type || type.startsWith('image'))) image = url;
    }
    if (!image && audio) image = cover(block) || show;
    if (!image && press) image = decodeEntities(tag(block, 'News:Image')).replace(/^http:\/\/(www\.bing\.com\/th\?.*)$/i, 'https://$1&w=480&h=270&c=14');
    if (!image) image = firstImage(decodeEntities((contentHTML + summaryHTML).slice(0, 60000)));

    const guid = tag(block, 'guid', 'id');
    articles.push({
      guid, legacy: source.id + (guid || raw || source.url + title),   // identifiant de l'ancien format
      title,
      summary: outlet || !(given || text.length > title.length) ? '' : text.slice(0, 320),   // celui d'un fil réuni n'est que la liste des titres
      link: absolute(raw, base) ?? audio,
      date: parseDate(tag(block, 'pubDate', 'published', 'dc:date', 'updated')),
      image: absolute(image, base),
      source: outlet || press || source.name,
      ...(audio ? { audio, duration: seconds(tag(block, 'itunes:duration')) } : video ? { video: true, duration: video.seconds ?? seconds(tag(block, 'itunes:duration')) } : {}),
      // Le texte entier, quand le fil le donne : il sert si la page de l'article ne se laisse pas lire (voir lib/texts.js).
      full: outlet || press ? '' : fullText(contentHTML, summaryHTML, given),
    });
  }
  return { title: plainTitle(tag(head, 'title')), articles };
}

/** Contenu d'un fil JSON Feed (jsonfeed.org) : { title, articles }. */
function parseJSONFeed(root, source) {
  const base = absolute(root.home_page_url, source.url) ?? source.url, articles = [];
  const word = (value) => (typeof value === 'string' ? value : '');
  for (const item of (Array.isArray(root.items) ? root.items : []).slice(0, MAX_ITEMS)) {
    if (!item || typeof item !== 'object') continue;
    const html = word(item.content_html), text = plain(word(item.summary) || word(item.content_text) || html), given = plainTitle(word(item.title)), title = given || headline(text);
    if (!title) continue;
    const link = absolute(word(item.url) || word(item.external_url), base), guid = item.id == null ? '' : String(item.id);
    const sound = (Array.isArray(item.attachments) ? item.attachments : []).find((x) => String(x?.mime_type ?? '').startsWith('audio/')), audio = sound ? absolute(word(sound.url), base) : null;
    articles.push({ guid, legacy: source.id + (guid || link || source.url + title), title, summary: given || text.length > title.length ? text.slice(0, 320) : '', link: link ?? audio,
      date: parseDate(item.date_published ?? item.date_modified), image: absolute(word(item.image) || word(item.banner_image) || firstImage(html.slice(0, 60000)), base), source: source.name,
      ...(audio ? { audio, duration: Math.round(Number(sound.duration_in_seconds)) || null } : {}), full: fullText(html || word(item.content_text), word(item.summary), given) });
  }
  return { title: plainTitle(word(root.title)), articles };
}

// --- Plans de site pour Google Actualités ---
// Un site sans fil en publie souvent un (« news.xml », annoncé dans son robots.txt) : ses articles récents, avec leur titre et leur
// date de parution. Il se lit comme un fil. Un plan qui n'est pas pour Google Actualités (toutes les pages d'un site) n'en est pas un.
const MAX_URLS = 1000, MAX_SITEMAPS = 3;
/** Articles d'un plan de site pour Google Actualités : { title, articles }, les plus récents d'abord. */
function parseSitemap(xml, source) {
  const articles = [];
  for (const block of itemBlocks(xml, 'url', MAX_URLS)) {
    const news = tag(block, 'news:news'), title = plainTitle(tag(news, 'news:title')), link = absolute(decodeEntities(tag(block, 'loc')), source.url);
    if (!title || !link) continue;
    const video = tag(block, 'video:video'), image = tag(block, 'image:loc') || tag(video, 'video:thumbnail_loc');
    articles.push({ guid: '', legacy: source.id + link, title, summary: plain(tag(video, 'video:description')).slice(0, 320), link,
      date: parseDate(tag(news, 'news:publication_date')), image: image ? absolute(decodeEntities(image), link) : null, source: source.name,
      ...(video ? { video: true, duration: Math.round(Number(tag(video, 'video:duration'))) || null } : {}), full: '' });
  }
  articles.sort((a, b) => (b.date ?? 0) - (a.date ?? 0));
  return { title: plainTitle(tag(xml.slice(0, 20000), 'news:name')), articles: articles.slice(0, MAX_ITEMS) };
}
/** Adresses des plans de site d'un index, ceux qui sont pour Google Actualités d'abord. */
function sitemapsOf(xml) {
  const all = itemBlocks(xml, 'sitemap', 200).map((block) => decodeEntities(tag(block, 'loc'))).filter((loc) => /^https?:\/\//i.test(loc));
  return [...all.filter((loc) => /news/i.test(loc)), ...all.filter((loc) => !/news/i.test(loc))];
}

/** Articles reconnaissables, et à part le texte entier de ceux dont le fil le donne (par identifiant). */
function finish(feed, source, kind) {
  const articles = identify(feed.articles, source.url), full = new Map();
  for (const a of articles) { if (a.full) full.set(a.id, a.full); delete a.full; }
  return { title: feed.title, articles, full, kind };
}
/** Contenu d'un fil, quel que soit son format : { title, articles, full, kind }. `kind` est nul si le texte n'est pas un fil. */
export function parseFeed(text, given) {
  const source = { ...given, url: completeURL(given.url) }, start = text.slice(0, 2000).trimStart();
  if (/^\{/.test(start)) {
    let root;
    try { root = JSON.parse(text); } catch { return { title: '', articles: [], full: new Map(), kind: null }; }
    if (!/^(https?:\/\/)?(www\.)?jsonfeed\.org\//i.test(String(root?.version).trim())) return { title: '', articles: [], full: new Map(), kind: null };
    return finish(parseJSONFeed(root, source), source, 'json');
  }
  const head = text.slice(0, 4000);
  if (/<sitemapindex[\s>]/i.test(head)) return { title: '', articles: [], full: new Map(), kind: null, sitemaps: sitemapsOf(text) };
  if (/<urlset[\s>]/i.test(head)) return /<news:news[\s>]/i.test(text) ? finish(parseSitemap(text, source), source, 'sitemap') : { title: '', articles: [], full: new Map(), kind: null };
  return finish(parseXML(text, source), source, /<(rss|feed|rdf:RDF)[\s>]/i.test(head) ? 'xml' : null);
}

/**
 * Un fil déjà lu, ou, si c'est un index de plans de site, ses premiers plans réunis (`get(adresse)` en donne le texte). Un index
 * qui ne mène à aucun plan pour Google Actualités n'est pas un fil.
 */
export async function expandSitemaps(feed, source, get) {
  if (!feed.sitemaps) return feed;
  const parts = (await settle(feed.sitemaps.slice(0, MAX_SITEMAPS), async (url) => parseFeed(await get(url), source))).map((r) => r.value).filter((part) => part?.kind);
  if (!parts.length) return { title: '', articles: [], full: new Map(), kind: null };
  const unique = new Map();
  for (const article of parts.flatMap((part) => part.articles)) if (!unique.has(article.id)) unique.set(article.id, article);
  const articles = [...unique.values()].sort((a, b) => (b.date ?? 0) - (a.date ?? 0)).slice(0, MAX_ITEMS);
  return { title: parts.find((part) => part.title)?.title ?? '', articles, full: new Map(), kind: 'sitemap' };
}

// Fil YouTube d'une chaîne ou de sa liste « vidéos ».
const YOUTUBE_FEED = /^https:\/\/www\.youtube\.com\/feeds\/videos\.xml\?/;

/** Sujet suivi : Google Actualités, complété par Bing, qui donne l'adresse directe des articles. L'un suffit si l'autre ne répond pas. */
export async function fetchTopic(source) {
  // Bing répond parfois une page vide : on lui redemande une fois.
  const second = async () => { const text = await fetchText(bingAddress(source.url)); return /<rss/i.test(text.slice(0, 300)) ? text : fetchText(bingAddress(source.url)); };
  const [google, bing] = await Promise.allSettled([fetchText(topicAddress(source.url)), second()]);
  const read = (answer) => (answer.status === 'fulfilled' ? parseFeed(answer.value, source) : null), main = read(google), other = read(bing);
  if (!main && !other?.articles.length) throw google.reason;
  return joinTopic(main?.articles ?? [], other?.articles ?? []);
}

// Image et résumé des articles dont la source n'en donne pas (plan de site, page sans fil) : ceux de leur page. Ils sont cherchés
// en arrière-plan, quelques articles à chaque lecture de la source, et paraissent à la suivante. Une page qui refuse d'être lue
// (TVA Nouvelles) n'est pas redemandée avant une journée, et un site qui refuse toutes ses pages (voir lib/reader.js) n'est pas
// sollicité du tout.
const details = new Cache(3000), looking = new Set(), DETAILS_AT_ONCE = 6, DETAILS_MS = 7 * 24 * 3600e3, REFUSED_MS = 24 * 3600e3;
async function lookUpDetails(link, title) {
  looking.add(link);
  try {
    if (refusesReaders(link)) throw Object.assign(new Error('site fermé'), { status: 403, known: true });
    const page = await fetchPublic(link, { Accept: 'text/html,application/xhtml+xml' }, { timeout: 8000, maxBytes: 2e6 });
    const found = extract(decodeText(page.bytes, page.type, /<meta[^>]+charset=["']?([\w-]+)/i), page.url, { title });
    details.set(link, { image: found.image ?? '', summary: found.lede ?? '' });
  } catch (error) {
    if (error?.status === 403 && !error.known) noteRefusal(link);
    details.set(link, { image: '', summary: '', refused: true });
  } finally { looking.delete(link); }
}
/** Les articles, avec l'image et le résumé de leur page quand ils sont déjà connus ; quelques autres sont cherchés pour la prochaine fois. */
export function withDetails(articles, lookUp = lookUpDetails) {
  let started = 0;
  return articles.map((article) => {
    if ((article.image && article.summary) || !article.link) return article;
    const known = details.get(article.link, DETAILS_MS), stale = known?.refused && !details.get(article.link, REFUSED_MS);
    if ((!known || stale) && !looking.has(article.link) && started < DETAILS_AT_ONCE) { started++; lookUp(article.link, article.title); }
    return known ? { ...article, image: article.image || known.image || null, summary: article.summary || known.summary } : article;
  });
}

/**
 * Dates venues du futur. Certains fils (Noovo, CTV) donnent l'heure UTC avec le décalage de Montréal : tous leurs articles
 * récents paraissent avoir quelques heures d'avance, et le fil entier est reculé d'autant d'heures entières. Un article daté
 * de plus de deux jours plus tard (un spectacle annoncé) n'a pas de date utile. Une seule vidéo en avance (une première
 * YouTube annoncée) ne déplace rien.
 */
export function futureShift(articles, now = Date.now()) {
  const leads = articles.map((a) => (a.date ?? 0) - now).filter((lead) => lead > 5 * 60e3 && lead <= 2 * 24 * 3600e3);
  const lead = Math.max(0, ...leads);
  return leads.length >= 3 && lead <= 14 * 3600e3 ? Math.ceil(lead / 3600e3) * 3600e3 : 0;
}
export function fixFuture(articles, now = Date.now(), shift = futureShift(articles, now)) {
  if (!shift && !articles.some((a) => a.date - now > 2 * 24 * 3600e3)) return articles;
  return articles.map((a) => (!a.date ? a : a.date - now > 2 * 24 * 3600e3 ? { ...a, date: null } : shift ? { ...a, date: a.date - shift } : a));
}
// L'avance vue juste après une parution est le vrai décalage ; plus tard, l'article le plus récent a vieilli et l'avance
// paraît moindre. Le plus grand décalage vu dans la journée est donc gardé pour chaque fil. Un fil de sujet réunit plusieurs
// médias : l'erreur d'un seul ne déplace pas les autres, seules ses dates lointaines sont oubliées.
const shifts = new Cache(1000);

async function fetchSource(source) {
  const articles = await sourceArticles(source), now = Date.now();
  if (isTopicFeed(source.url)) return fixFuture(articles, now, 0);
  const seen = futureShift(articles, now), shift = Math.max(seen, shifts.get(source.url, 24 * 3600e3) ?? 0);
  if (seen) shifts.set(source.url, shift);
  return fixFuture(articles, now, shift);
}
async function sourceArticles(source) {
  if (isTopicFeed(source.url)) return fetchTopic(source);
  if (source.page === true) return withDetails(identify(await pageArticles(source), source.url));   // page sans fil : ses liens d'articles
  const youtube = YOUTUBE_FEED.test(source.url);
  let xml;
  try { xml = await fetchText(source.url); } catch (error) {
    // Une chaîne sans vidéo longue (seulement des Shorts ou des directs) n'a pas de liste « vidéos » : YouTube répond
    // 404. Ce n'est pas une panne : elle n'a simplement rien à montrer.
    if (youtube && error.status === 404 && source.url.includes('playlist_id=')) return [];
    throw error;
  }
  const { articles, full, kind } = await expandSitemaps(parseFeed(xml, source), source, (url) => fetchText(url));
  for (const [id, html] of full) keepText(id, html, source.url);
  if (kind === 'sitemap') return withDetails(articles);
  if (articles.length || youtube) return articles;
  // Un fil valide mais vide (compte sans message, saison terminée) n'est pas une panne.
  if (kind) return [];
  throw new UserError('Aucun article trouvé : cette adresse n’est pas celle d’un fil');
}

// Derniers articles reçus de chaque source. Celle qui ne répond pas une fois garde les siens, au lieu de disparaître de la
// carte jusqu'à son retour ; celle d'un site qui limite les demandes attend son tour sans passer pour une panne.
const lastGood = new Cache(3000), KEPT_MS = 24 * 3600e3, PATIENT_MS = 6 * 3600e3;
/** L'adresse sans mot de passe : ce qu'on note ailleurs ne doit pas le contenir. */
const bare = (url) => String(url).replace(/^(\w+:\/\/)[^/?#@]*@/, '$1');

/**
 * Télécharge toutes les sources actives en parallèle. Échoue seulement si aucune ne répond.
 * `received(adresse, articles)` est appelé pour chaque source qui a répondu (voir lib/seen.js).
 */
export async function fetchFeeds(sources, received = null) {
  const active = (sources ?? []).filter((s) => s.enabled);
  if (!active.length) throw new UserError('Aucune source active');
  const articles = [], sourceErrors = {}, age = (s) => lastGood.get(s.url, Infinity)?.at ?? 0;
  let answered = 0;
  // Chez un site qui n'accorde qu'une demande à la fois, la source la plus ancienne passe la première.
  const results = await settle([...active].sort((x, y) => age(x) - age(y)), fetchSource);
  for (const r of results.sort((x, y) => active.indexOf(x.item) - active.indexOf(y.item))) {
    const before = lastGood.get(r.item.url, KEPT_MS);
    if (r.error) {
      if (!(r.reason?.limited && before && Date.now() - before.at < PATIENT_MS)) sourceErrors[r.item.id] = r.error;
      for (const a of before?.articles ?? []) articles.push({ ...a, source: a.source === before.name ? r.item.name : a.source });
      continue;
    }
    answered++;
    received?.(bare(r.item.url), r.value);
    // Page sans fil : un lien est daté du moment où il a paru. Ceux de la première lecture restent sans date, dans l'ordre de la page.
    if (r.item.page === true) for (const a of r.value) if (!a.date && a.seen) a.date = a.seen;
    lastGood.set(r.item.url, { at: Date.now(), name: r.item.name, articles: r.value });
    articles.push(...r.value);
  }
  const first = Object.values(sourceErrors)[0];
  if (!answered && first) {
    if (active.length === 1) throw new UserError('{0}', first);
    throw new UserError("Aucune source n'a répondu ({0})", first);
  }
  return { articles: joinSame(articles), sourceErrors };
}

/**
 * Un même article donné par deux sources d'une section (le fil d'un site, en retard, et sa liste pour Google Actualités, à jour)
 * n'en fait qu'un : celui de la première source, complété de ce que l'autre en dit (résumé, image, date).
 */
export function joinSame(articles) {
  const at = new Map(), out = [];
  for (const article of articles) {
    const before = article.key ? at.get(article.key) : undefined;
    if (before === undefined) { if (article.key) at.set(article.key, out.length); out.push(article); continue; }
    const kept = out[before];
    out[before] = { ...kept, summary: kept.summary || article.summary, image: kept.image || article.image, date: kept.date ?? article.date };
  }
  return out;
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
