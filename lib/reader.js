// Lecteur d'article : télécharge une page et n'en garde que le texte principal, pour le lire dans Lookout.
// Le résultat est une liste de blocs de texte (jamais de HTML) : le navigateur construit l'affichage lui-même.
import { UserError, decodeText, decodeEntities, plainTitle, spaces, Cache } from './util.js';
import { tokenize, pairs, attribute } from './html.js';
import { fetchPublic } from './public-fetch.js';

const cache = new Cache(80);   // quelques dizaines d'articles récents suffisent
const MAX_BYTES = 3e6;

// Ce qui n'est jamais du texte d'article, et les balises qui forment ses blocs.
const SKIPPED = new Set('script style noscript svg iframe form nav header footer aside button select textarea template figcaption'.split(' '));
const CONTAINERS = new Set(['article', 'main', 'body']);
const BLOCKS = { p: 'p', h1: 'h', h2: 'h', h3: 'h', h4: 'h', li: 'li', blockquote: 'quote', pre: 'pre' };
// Le HTML permet d'omettre </p> et </li>, et des pages en oublient d'autres. Un bloc resté ouvert finit donc aussi :
// - à l'ouverture d'une de ces balises (un encadré, une image ou un filet glissés au milieu ne le coupent pas : sa suite
//   serait perdue) ;
const BREAKS = new Set('p h1 h2 h3 h4 h5 h6 ul ol li section article blockquote pre table main'.split(' '));
// - à la fermeture d'une de celles-ci, si elle était ouverte avant lui ;
const OUTER = new Set('div section article main body ul ol li dl dd dt table tbody tr td th blockquote figure center'.split(' '));
// - et un élément de liste, au suivant.
const LISTS = new Set(['ul', 'ol']);

const absolute = (src, base) => { try { const u = new URL(decodeEntities(src), base); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };

/** Extrait le titre et les blocs lisibles d'une page HTML. */
export function extract(html, url) {
  const tokens = tokenize(html), raw = (token) => html.slice(token.at, token.end);
  const metas = new Map();
  for (const token of tokens) {
    if (token.name !== 'meta' || token.close) continue;
    const tag = raw(token).slice(0, 4000), key = (attribute(tag, 'property') || attribute(tag, 'name')).toLowerCase();
    if (key && !metas.has(key)) metas.set(key, decodeEntities(attribute(tag, 'content')).trim());
  }
  const meta = (...names) => names.map((name) => metas.get(name)).find(Boolean) ?? '';
  const titleAt = tokens.findIndex((token) => token.name === 'title' && !token.close);
  const title = meta('og:title', 'twitter:title') || (titleAt >= 0 && tokens[titleAt + 1] ? plainTitle(html.slice(tokens[titleAt].end, tokens[titleAt + 1].at)) : '');

  // Passages écartés, et longueur du texte visible avant chaque balise : celle d'un passage se lit ensuite d'un coup.
  const closing = pairs(tokens, new Set([...SKIPPED, ...CONTAINERS, 'blockquote', 'pre'])), hidden = new Array(tokens.length).fill(false), shown = new Array(tokens.length).fill(true), length = new Array(tokens.length + 1).fill(0);
  let until = -1;   // `shown` : le texte qui suit cette balise est visible
  tokens.forEach((token, i) => {
    if (i > until && !token.close && SKIPPED.has(token.name) && closing.has(i)) until = closing.get(i);
    hidden[i] = i <= until;
    shown[i] = !hidden[i] || i === until;
    length[i + 1] = length[i] + (shown[i] ? (tokens[i + 1]?.at ?? html.length) - token.end : 0);
  });
  /** Le plus long passage d'une balise (les pages ont parfois plusieurs <article> : résumés, encadrés…). */
  const largest = (name) => {
    let best = null;
    for (const [open, close] of closing) {
      if (tokens[open].name !== name || hidden[open]) continue;
      const size = length[close] - length[open];
      if (!best || size > best.size) best = { open, close, size };
    }
    return best;
  };
  const article = largest('article'), strict = !(article?.size > 400);   // sans <article>, on ne garde que les vrais paragraphes
  const main = strict ? largest('main') ?? largest('body') ?? { open: -1, close: tokens.length } : article;

  const blocks = [], seen = new Set();
  // Bloc en cours : { name, parts, until (fin connue d'une citation ou d'un bloc de code), filled, size, linked, link, list, lists, inside }
  let current = null;
  /** Menu ou liste de liens, plutôt que du texte : trop court, ou (dans une page sans <article>) fait de liens ou de sous-listes. */
  const navigation = (kind, { size, linked, list }, text) => (kind === 'p' ? strict && text.length < 60
    : kind === 'li' && (text.length < (strict ? 60 : 25) || (strict && (list || linked > size * 0.6))));
  const finish = () => {
    const block = current, kind = BLOCKS[block.name];
    current = null;
    // Le texte d'un bloc de code garde ses lignes ; ailleurs, les espaces se réduisent.
    const text = kind === 'pre' ? decodeEntities(block.parts.join('')).replace(/^\s*\n|\s+$/g, '') : spaces(decodeEntities(block.parts.join(' ')));
    if (!text || seen.has(text) || navigation(kind, block, text)) return;
    seen.add(text);
    blocks.push({ type: kind, text: text.slice(0, 6000) });
  };
  /** Le bloc en cours finit-il à cette balise ? */
  const ends = ({ name, close }, i) => {
    const block = current;
    if (block.until !== null) return i === block.until;
    const item = block.name === 'li';
    if (!close) return item ? name === 'li' && !block.lists : BREAKS.has(name) && (block.name === 'p' || block.filled);
    if (item ? name === 'li' && !block.lists : block.name === 'p' ? name === 'p' : BLOCKS[name] === 'h') return true;
    if (item && LISTS.has(name)) return !block.lists;
    return OUTER.has(name) && !(item && name === 'li') && !block.inside.get(name);
  };
  /** Ajoute au bloc en cours le texte qui précède cette balise. */
  const take = (i) => {
    if (!current || !shown[i - 1]) return;
    const text = html.slice(tokens[i - 1].end, tokens[i]?.at ?? html.length);
    current.parts.push(text);
    current.size += text.length;
    current.filled ||= /\S/.test(text);
    if (current.link) current.linked += text.length;
  };
  for (let i = main.open + 1; i < main.close; i++) {
    const token = tokens[i], { name } = token;
    take(i);
    if (hidden[i]) continue;
    if (current && ends(token, i)) finish();
    else if (current) {
      const step = token.close ? -1 : 1;
      if (name === 'a') current.link = !token.close;
      if (LISTS.has(name)) { current.list = true; current.lists = Math.max(0, current.lists + step); }
      if (OUTER.has(name)) current.inside.set(name, Math.max(0, (current.inside.get(name) ?? 0) + step));
      continue;
    }
    if (token.close) continue;
    // Une citation ou un bloc de code jamais refermé n'en est pas un : ses paragraphes comptent pour eux-mêmes.
    const until = name === 'blockquote' || name === 'pre' ? closing.get(i) ?? Infinity : null;
    if (BLOCKS[name] && !(until !== null && until >= main.close)) current = { name, parts: [], until, filled: false, size: 0, linked: 0, link: false, list: false, lists: 0, inside: new Map() };
    else if (name === 'img') {
      const tag = raw(token).slice(0, 8000), src = attribute(tag, 'src') || attribute(tag, 'data-src'), width = parseInt(attribute(tag, 'width'), 10) || 0;
      // Les petites images sont des icônes, des avatars ou des pixels de mesure.
      const href = src && !/^data:/i.test(src) && absolute(src, url);
      if (href && !(width && width < 200) && !seen.has(href) && !/\.svg(\?|$)|pixel|sprite|logo|avatar/i.test(href)) {
        seen.add(href);
        blocks.push({ type: 'img', src: href, alt: decodeEntities(attribute(tag, 'alt')).slice(0, 200) });
      }
    }
  }
  take(main.close);
  if (current) finish();   // dernier paragraphe jamais fermé
  // Un titre de section sans texte à sa suite n'apporte rien ; le titre de la page n'est pas répété.
  let lastText = -1;
  blocks.forEach((b, i) => { if (b.type !== 'h' && b.type !== 'img') lastText = i; });
  const kept = blocks.filter((b, i) => !(b.type === 'h' && (b.text === title || i > lastText)));
  const words = kept.filter((b) => b.text).reduce((n, b) => n + b.text.split(/\s+/).length, 0);
  return { title, site: meta('og:site_name'), byline: meta('author', 'article:author').replace(/^https?:\/\/\S+$/, ''),
    published: Date.parse(meta('article:published_time', 'date')) || null, image: absolute(meta('og:image') || '', url),
    blocks: kept.slice(0, 400), words, minutes: Math.max(1, Math.round(words / 220)) };
}

/** Article lisible à cette adresse. Lève une erreur claire si la page n'a pas de texte exploitable. */
export async function readArticle(url) {
  const hit = cache.get(url, 30 * 60e3);
  if (hit) return hit;
  let response;
  try { response = await fetchPublic(url, { Accept: 'text/html,application/xhtml+xml' }, { maxBytes: MAX_BYTES }); } catch (error) {
    // Le site refuse les lecteurs automatiques ou réserve l'article à ses abonnés.
    if ([401, 402, 403, 451].includes(error.status)) throw new UserError("Ce site ne permet pas de lire cet article ici. Ouvrez-le sur le site.");
    throw error;
  }
  if (!/html/i.test(response.type || 'text/html')) throw new UserError("Cette page n'est pas un article lisible ici");
  const html = decodeText(response.bytes, response.type, /<meta[^>]+charset=["']?([\w-]+)/i);
  const result = extract(html, response.url);
  // Trop peu de texte : page protégée par un abonnement, ou construite entièrement par du JavaScript.
  if (result.words < 80) throw new UserError("Le texte de cet article n'a pas pu être extrait. Ouvrez-le sur le site.");
  return cache.set(url, { ...result, url: response.url });
}
