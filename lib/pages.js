// Pages sans fil et pages suivies.
// - Une page sans fil (la rubrique d'un site qui n'en publie pas) se lit comme un fil : ses liens vers des articles en sont
//   les articles (voir fetchSource dans lib/feeds.js). Un lien est daté du moment où Lookout l'a vu paraître.
// - Une page suivie est relue de temps en temps, en entier ou seulement une partie (« #prix », « .annonces ») : les lignes de
//   texte apparues ou disparues depuis la fois précédente sont notées, et annoncées si on le veut. Ce qu'on en garde (le texte
//   de la dernière lecture, le dernier changement) reste sur le serveur, dans pages.json.
import path from 'node:path';
import crypto from 'node:crypto';
import { tokenize, pairs, attribute } from './html.js';
import { UserError, fetchPage, decodeEntities, settle } from './util.js';
import { readJSON, writeJSON } from './files.js';
import { keywordFinder } from '../public/shared.js';

const MAX_HTML = 3e6;
const HTML_ACCEPT = { Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' };
const spaces = (text) => text.replace(/\s+/g, ' ').trim();
const textOf = (html) => spaces(decodeEntities(html.replace(/<[^<>]*>/g, ' ')));   // (pas « [^>]* » : des « < » sans fin le rendraient très lent)

/** Pour chaque balise, est-elle à l'intérieur d'un de ces éléments ? (un tableau de booléens, rang par rang) */
function insideOf(tokens, names) {
  const delta = new Int32Array(tokens.length + 1);
  for (const [open, close] of pairs(tokens, names)) { delta[open]++; delta[close]--; }
  const inside = new Uint8Array(tokens.length);
  for (let i = 0, depth = 0; i < tokens.length; i++) { depth += delta[i]; inside[i] = depth > 0 ? 1 : 0; }
  return inside;
}

// --- Page sans fil : ses liens d'articles ---
// Ce qui entoure les articles d'une page, et ce qu'un lien vers autre chose qu'un article a souvent dans son adresse.
const AROUND = new Set(['nav', 'header', 'footer', 'aside', 'form', 'script', 'style', 'noscript', 'template', 'svg', 'button', 'select']);
const CHORE = /^\/(?:[\w-]+\/)?(?:tags?|categor(?:y|ies|ie)|rubriques?|sections?|auteurs?|authors?|login|connexion|signin|sign-in|register|inscription|abonnements?|subscribe|account|compte|search|recherche|contact|about|a-propos|privacy|confidentialite|terms|conditions|cookies|feed|rss|share|partage|wp-login\.php)(?:[/?#.]|$)/i;
const FILE = /\.(?:jpe?g|png|gif|webp|svg|zip|mp3|mp4|css|js|xml|json)(?:[?#]|$)/i;
/** Un même site : « www. » à part, et ses sous-domaines. */
const sameSite = (a, b) => { const x = a.replace(/^www\./, ''), y = b.replace(/^www\./, ''); return x === y || x.endsWith(`.${y}`) || y.endsWith(`.${x}`); };

/**
 * Les liens d'articles d'une page, dans l'ordre de la page : [{ title, link }]. Sont écartés les menus, en-têtes et pieds de
 * page, les liens vers d'autres sites, vers la page elle-même ou l'accueil, vers une rubrique, un mot-clé ou un compte, et ceux
 * dont le texte est trop court pour être un titre.
 */
export function pageLinks(html, base, limit = 40) {
  const text = String(html ?? '').slice(0, MAX_HTML), tokens = tokenize(text), skip = insideOf(tokens, AROUND), ends = pairs(tokens, new Set(['a']));
  let page;
  try { page = new URL(base); } catch { return []; }
  const here = page.href.split('#')[0], found = new Map();
  for (const [open, close] of ends) {
    if (skip[open]) continue;
    const tag = text.slice(tokens[open].at, tokens[open].end), href = attribute(tag, 'href');
    if (!href || /^\s*(#|javascript:|mailto:|tel:)/i.test(href)) continue;
    let url;
    try { url = new URL(decodeEntities(href), page); } catch { continue; }
    url.hash = '';
    if (!/^https?:$/.test(url.protocol) || !sameSite(url.hostname, page.hostname) || url.href === here || url.pathname === '/' || CHORE.test(url.pathname) || FILE.test(url.pathname)) continue;
    // Le texte d'un lien est pris dans ses premiers 6000 caractères : des liens imbriqués par milliers rendraient sinon le
    // calcul quadratique. Un titre de plus de 300 caractères est de toute façon écarté.
    let title = textOf(text.slice(tokens[open].end, Math.min(tokens[close].at, tokens[open].end + 6000)).replace(/<[^<>]*$/, ''));
    if (title.length < 20) title = spaces(decodeEntities(attribute(tag, 'title') || attribute(tag, 'aria-label'))) || title;
    if (title.length < 20 || title.length > 300 || title.split(' ').length < 3) continue;
    const before = found.get(url.href);
    if (!before) found.set(url.href, { title, link: url.href, at: open });
    else if (title.length > before.title.length) before.title = title;   // l'image et le titre mènent souvent au même article
  }
  return [...found.values()].sort((a, b) => a.at - b.at).slice(0, limit).map(({ title, link }) => ({ title, link }));
}

/** Les articles d'une page sans fil, tels que les donne un fil (sans date : voir fetchFeeds). */
export async function pageArticles(source) {
  const page = await fetchPage(source.url, HTML_ACCEPT);
  if (/\b(json|xml)\b/i.test(page.type) && !/html/i.test(page.type)) throw new UserError('Cette adresse n’est pas celle d’une page web');
  const links = pageLinks(page.text, page.url);
  if (!links.length) throw new UserError('Aucun lien d’article trouvé sur cette page');
  return links.map((x) => ({ title: x.title, summary: '', link: x.link, date: null, image: null, source: source.name }));
}

// --- Page suivie : son texte, ligne par ligne ---
// Ce qui coupe une ligne, et ce qui n'est jamais du texte affiché.
const BLOCK = new Set('p div li td th tr h1 h2 h3 h4 h5 h6 br hr section article header footer nav aside main ul ol table thead tbody tfoot dd dt dl blockquote pre form figure figcaption option label button summary details address center'.split(' '));
const HIDDEN = new Set(['head', 'script', 'style', 'noscript', 'template', 'svg', 'iframe', 'object', 'canvas', 'select']);

/** « div#prix.grand », « .annonces », « [itemprop=price] » : une balise, un identifiant, des classes, un attribut. Nul si illisible. */
export function parsePart(part) {
  const m = /^\s*([a-z][a-z0-9-]*)?((?:[#.][\w-]+)*)(?:\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\])?\s*$/i.exec(String(part ?? ''));
  if (!m || !(m[1] || m[2] || m[3])) return null;
  const marks = [...(m[2] ?? '').matchAll(/([#.])([\w-]+)/g)];
  return { tag: m[1]?.toLowerCase() ?? null, id: marks.find((x) => x[1] === '#')?.[2] ?? null, classes: marks.filter((x) => x[1] === '.').map((x) => x[2]), attr: m[3] ?? null, value: m[4] ?? null };
}
/** Rangs (balise ouvrante, balise fermante) du premier élément qui répond à `part`, ou nul. */
function findPart(text, tokens, part) {
  const wanted = parsePart(part);
  if (!wanted) throw new UserError('Partie de la page illisible : {0}', String(part).slice(0, 80));
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.close || token.name === '!' || (wanted.tag && token.name !== wanted.tag)) continue;
    const tag = text.slice(token.at, token.end);
    if (wanted.id && attribute(tag, 'id') !== wanted.id) continue;
    if (wanted.classes.length) { const own = attribute(tag, 'class').split(/\s+/); if (!wanted.classes.every((c) => own.includes(c))) continue; }
    if (wanted.attr && (!new RegExp(`\\s${wanted.attr}(\\s*=|[\\s/>])`, 'i').test(tag) || (wanted.value !== null && attribute(tag, wanted.attr) !== wanted.value))) continue;
    const close = pairs(tokens.slice(i), new Set([token.name])).get(0);
    return [i, close === undefined ? tokens.length : i + close];
  }
  return null;
}

/** Le texte d'une page (ou d'une de ses parties), ligne par ligne, sans répétition. Nul si la partie demandée n'y est pas. */
export function pageLines(html, part = '') {
  const text = String(html ?? '').slice(0, MAX_HTML), tokens = tokenize(text), hidden = insideOf(tokens, HIDDEN);
  let from = 0, to = tokens.length;
  if (String(part ?? '').trim()) { const found = findPart(text, tokens, part); if (!found) return null; [from, to] = found; }
  const lines = [], seen = new Set();
  let line = '';
  const flush = () => { const done = spaces(decodeEntities(line)).slice(0, 500); line = ''; if (/[\p{L}\p{N}]/u.test(done) && !seen.has(done)) { seen.add(done); lines.push(done); } };
  for (let i = from; i < to; i++) {
    const token = tokens[i];
    if (BLOCK.has(token.name)) flush();
    if (!hidden[i]) line += ` ${text.slice(token.end, tokens[i + 1]?.at ?? text.length)}`;
    if (lines.length >= 2000) break;
  }
  flush();
  return lines;
}

/** Ce qui a changé d'une lecture à l'autre : les lignes apparues et disparues. Une ligne qui a seulement bougé ne compte pas. */
export function pageChange(before, after) {
  const old = new Set(before), now = new Set(after);
  return { added: after.filter((x) => !old.has(x)), removed: before.filter((x) => !now.has(x)) };
}

// --- Mémoire des pages suivies ---
let file = null, memory = {}, dirty = false;
const REST_LINES = 5000, printOf = (line) => crypto.createHash('sha256').update(line).digest('base64url').slice(0, 10);
const KEEP_CHARS = 60000, FORGET_MS = 30 * 864e5, SHOWN_ADDED = 12, SHOWN_REMOVED = 6;
export function initPages(dataDir) { file = path.join(dataDir, 'pages.json'); memory = readJSON(file, { fallback: {} }) ?? {}; }
function save() {
  if (!file || !dirty) return;
  dirty = false;
  const now = Date.now();
  for (const [key, entry] of Object.entries(memory)) if (now - (entry.checkedAt ?? 0) > FORGET_MS) delete memory[key];   // une page qu'on ne suit plus
  try { writeJSON(file, memory); } catch (error) { console.error('Pages suivies non gardées :', error.message); }
}
/** Une page suivie se reconnaît à son élément de la section, à son adresse et à la partie lue : en changer, c'est recommencer. */
const keyOf = (item) => `${item.id}|${crypto.createHash('sha256').update(`${item.url}\n${item.part ?? ''}`).digest('base64url').slice(0, 12)}`;
/** Garde les premières lignes d'une liste, sans dépasser `chars` caractères en tout. */
const upTo = (list, count, chars = 4000) => { const out = []; let size = 0; for (const x of list) { if (out.length >= count || size + x.length > chars) break; out.push(x.slice(0, 300)); size += x.length; } return out; };

/** Lit une page suivie et note ce qui a changé : { id, name, url, checkedAt, changedAt, since, added, removed, count }. */
async function checkPage(item, now) {
  const page = await fetchPage(item.url, HTML_ACCEPT);
  const lines = pageLines(page.text, item.part);
  if (!lines) throw new UserError('Partie introuvable : {0}', String(item.part).slice(0, 80));
  if (!lines.length) throw new UserError('Aucun texte sur cette page');
  const key = keyOf(item), before = memory[key];
  // Les lignes telles qu'elles sont gardées : 300 caractères au plus chacune, le début de la page jusqu'à KEEP_CHARS. La lecture
  // suivante leur est comparée sous la même forme : un long paragraphe ne passe pas pour changé à chaque fois.
  const kept = upTo(lines, 2000, KEEP_CHARS), whole = new Map(kept.map((x, i) => [x, lines[i]]));
  // Une page plus longue que ce qui est gardé : de ses lignes suivantes on ne retient qu'une empreinte, pour qu'une ligne qui
  // passe le bord (une autre ajoutée ou retirée plus haut) ne semble ni paraître ni disparaître.
  const cut = lines.map((x) => x.slice(0, 300)), rest = cut.slice(kept.length, kept.length + REST_LINES).map(printOf);
  const entry = before ? { ...before, checkedAt: now } : { since: now, checkedAt: now, changedAt: null, added: [], removed: [] };
  if (before?.lines) {
    const change = pageChange(before.lines, kept), beyond = new Set(before.rest ?? []), still = new Set(cut), find = keywordFinder(item.words);
    const added = change.added.filter((x) => !beyond.has(printOf(x))).map((x) => whole.get(x) ?? x), removed = change.removed.filter((x) => !still.has(x));
    // « Seulement si ces mots apparaissent » : un changement qui ne les montre pas met la mémoire à jour sans rien signaler.
    if ((added.length || removed.length) && (!find || added.some((x) => find({ title: x }) !== null))) Object.assign(entry, { changedAt: now, added: upTo(added, SHOWN_ADDED), removed: upTo(removed, SHOWN_REMOVED), more: Math.max(0, added.length - SHOWN_ADDED) });
  }
  entry.lines = kept;
  if (rest.length) entry.rest = rest; else delete entry.rest;
  memory[key] = entry;
  dirty = true;
  return { id: item.id, name: item.name || page.url, url: item.url, checkedAt: now, changedAt: entry.changedAt, since: entry.since, added: entry.added, removed: entry.removed, more: entry.more ?? 0, count: lines.length };
}

/** Pages d'une section « Pages suivies » : { pages, sourceErrors }. Une page qui ne répond pas garde ce qu'on en savait. */
export async function fetchWatch(options) {
  const items = (options.pages ?? []).filter((x) => x.enabled !== false && String(x.url ?? '').trim());
  if (!items.length) throw new UserError('Ajoutez une page dans les réglages de la section');
  const now = Date.now(), results = await settle(items, (item) => checkPage(item, now)), pages = [], sourceErrors = {};
  for (const { item, value, error } of results) {
    if (value) { pages.push(value); continue; }
    sourceErrors[item.id] = error;
    const known = memory[keyOf(item)];
    pages.push({ id: item.id, name: item.name || item.url, url: item.url, checkedAt: known?.checkedAt ?? null, changedAt: known?.changedAt ?? null, since: known?.since ?? null, added: known?.added ?? [], removed: known?.removed ?? [], more: known?.more ?? 0, count: 0, error });
  }
  save();
  if (!pages.some((p) => !p.error)) throw new UserError('{0}', Object.values(sourceErrors)[0]);
  return { pages, sourceErrors };
}
