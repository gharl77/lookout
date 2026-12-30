// Lecteur d'article : télécharge une page et n'en garde que le texte principal, pour le lire dans Lookout.
// Le résultat est une liste de blocs (jamais de HTML) : le navigateur construit l'affichage lui-même.
import { UserError, decodeText, decodeEntities, plain, plainTitle, Cache } from './util.js';
import { tokenize, pairs, attribute } from './html.js';
import { fetchPublic } from './public-fetch.js';
import { fold } from '../public/shared.js';

const cache = new Cache(80);   // quelques dizaines d'articles récents suffisent
const MAX_BYTES = 3e6, MAX_TEXT = 6000;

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
// Balises qui ne coupent pas un mot : « l'<em>Actualité</em>, », « (<a>source</a>) ».
const GLUED = new Set('! a abbr acronym b bdi bdo big cite code data del dfn em font i ins kbd mark meter q rp rt ruby s samp small span strike strong sub sup time tt u var wbr'.split(' '));
const BOLD = new Set(['b', 'strong']), ITALIC = new Set(['i', 'em', 'cite']);

// Restes de page : des encadrés que leur nom trahit, s'ils ne sont qu'une petite part de l'article ; des lignes qui n'en sont pas.
const NOISE = /(^|[\s_-])(comments?|commentaires?|respond|related|similaires?|recommended|recommendations?|newsletters?|infolettres?|share|sharing|partager?|social|outbrain|taboola|breadcrumbs?|lire-?aussi|a-?lire|read-?also|subscribe|promo|advert|advertisement|cookies?)([\s_-]|$)/i;
const NOISY = new Set(['div', 'section', 'ul', 'ol']);
const LEFTOVER = [
  /^(à|a) (lire|voir|écouter|découvrir|consulter) (aussi|également|ensuite)\b/, /^(lire|voir|écouter|lisez|voyez) (aussi|également)\b/, /^(sur le même sujet|dans la même (rubrique|catégorie))\b/, /^articles? (liés?|similaires?|connexes?|recommandés?)(?!\p{L})/u,
  /^(read|see|watch) (also|more|next)\b/, /^(also read|related( articles?| stories| coverage| topics)?|recommended( for you| reading)?|more (from|on) .{0,40}|read more about.{0,30})\s*:?$/, /^(listen to|écouter) (this|cet) article\b/, /^(story|article) continues below\b/,
  /^(advertisement|publicité|annonce|sponsored|contenu commandité)(?!\p{L}).{0,30}$/u, /^(sign up|subscribe|register)\b.*\b(newsletter|newsletters|inbox|email|today|now|free|journal|youtube|accès)\b/, /^(get|sign up for)\b.{0,70}\b(newsletter|in your inbox|straight to your inbox)/,
  /^(abonnez|inscrivez|rejoignez)-vous\b.*\b(infolettre|newsletter|whatsapp|chaîne|accès|illimité|communauté)/, /^(newsletter|infolettre)\b.{0,160}$/, /^recevez\b.*\b(newsletter|infolettre|boîte|boite)/, /^rejoignez le club\b/,
  /^partage[rz]?( (cet|cette|l['’]|sur|via|par)\b.{0,50}|\s*:?)$/, /^share( (this|on|via|by)\b.{0,60}|\s*:?)$/, /^(suivez|follow)[- ](nous|us)\b.{0,90}$/, /^tous nos articles sont aussi sur\b/, /^(commentaires?|comments?)( \(\d+\))?$/, /^\(?\d+\)? (commentaires?|comments?)$/,
  /^(tous droits réservés|all rights reserved|©)/, /^(déjà abonnée?s?|already a subscriber|connectez-vous|log in|se connecter)(?!\p{L})/u, /^(skip to|aller au) (main )?(content|contenu)/, /^(télécharge[rz]?|download) (notre|our|l['’]).{0,40}app/, /^(cliquez ici|click here)\b.{0,60}$/,
  /^(temps de lecture|reading time)\b.{0,20}$/, /^\d+ min(utes?)? (de lecture|read)$/, /^en cliquant sur\b.*consent/, /^vous gardez la possibilité de retirer votre consentement/, /^thank you for your patience while we verify access/, /^consulter le contenu original\b/,
  /^si vous avez aimé cet article\b.{0,120}inscri/, /^ce texte vous a plu\b.{0,20}recevez/,
];
const isLeftover = (text) => { const low = text.trim().toLowerCase(); return low.length < 320 && LEFTOVER.some((pattern) => pattern.test(low)); };
/** Où commencent les commentaires des lecteurs : la suite n'est plus l'article. */
const COMMENTS = /^((les )?(\d+ )?commentaires?( \(\d+\)| des (lecteurs|internautes))?|(\d+ )?comments( \(\d+\))?|\d+ comment|(laisser|publier|ajouter|écrire) un commentaire.*|leave a (comment|reply).*|\d+ (réponses?|replies)( à .*)?)\s*:?$/i;

const absolute = (src, base) => { if (!String(src ?? '').trim()) return null; try { const u = new URL(decodeEntities(src), base); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };
/** Un titre, tel qu'on le compare : sans accents, sans ponctuation, sans le nom du site à la fin. */
const bareTitle = (text) => fold(text ?? '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const titlesOf = (...titles) => new Set(titles.flatMap((title) => [title, ...String(title ?? '').split(/\s+[|–—·-]\s+/).filter((part) => part.length > 15)]).map(bareTitle).filter(Boolean));

/** Adresse de l'image d'une balise : la plus grande qui reste raisonnable, sans celles qui ne font qu'attendre la vraie. */
function bestImage(tag, sources, base) {
  const list = [attribute(tag, 'srcset'), attribute(tag, 'data-srcset'), attribute(tag, 'data-lazy-srcset'), ...sources].find((x) => x && !/^data:/i.test(x)) ?? '';
  // « adresse taille, adresse taille » lu mot à mot (une adresse peut contenir des virgules) : une expression qui
  // revenait en arrière sur une longue valeur sans espaces prenait un temps quadratique.
  const sized = [], words = decodeEntities(list).trim().split(/\s+/);
  for (let k = 0; k < words.length - 1; k++) {
    const size = /^(\d+(?:\.\d+)?)([wx]),?$/.exec(words[k + 1]);
    if (size) { sized.push({ url: words[k].replace(/^,/, ''), size: size[2] === 'x' ? Number(size[1]) * 800 : Number(size[1]) }); k++; }
  }
  sized.sort((a, b) => a.size - b.size);
  const chosen = sized.filter((x) => x.size <= 1600).at(-1) ?? sized[0];
  for (const src of [chosen?.url, attribute(tag, 'data-src'), attribute(tag, 'data-lazy-src'), attribute(tag, 'data-original'), attribute(tag, 'src'), list.split(/[\s,]/)[0]]) {
    if (src && !/^data:/i.test(src)) { const url = absolute(src, base); if (url) return url; }
  }
  return null;
}

/**
 * Extrait le titre et les blocs lisibles d'une page HTML : { type, text, runs }, où `runs` découpe le texte en passages (gras,
 * italique, lien) quand il y en a, et { type: 'img', src, alt, caption }. `given` : le titre qu'on connaît déjà ; `whole` : tout
 * est du texte (contenu donné par un fil).
 */
export function extract(html, url, { title: given = '', whole = false } = {}) {
  const tokens = tokenize(html), raw = (token) => html.slice(token.at, token.end);
  const metas = new Map();
  let lang = '';
  for (const token of tokens) {
    if (token.close) continue;
    if (token.name === 'html' && !lang) lang = attribute(raw(token).slice(0, 2000), 'lang').slice(0, 2).toLowerCase();
    if (token.name !== 'meta') continue;
    const tag = raw(token).slice(0, 4000), key = (attribute(tag, 'property') || attribute(tag, 'name')).toLowerCase();
    if (key && !metas.has(key)) metas.set(key, decodeEntities(attribute(tag, 'content')).trim());
  }
  const meta = (...names) => names.map((name) => metas.get(name)).find(Boolean) ?? '';
  const titleAt = tokens.findIndex((token) => token.name === 'title' && !token.close);
  const pageTitle = titleAt >= 0 && tokens[titleAt + 1] ? plainTitle(html.slice(tokens[titleAt].end, tokens[titleAt + 1].at)) : '', title = meta('og:title', 'twitter:title') || pageTitle;
  const titles = titlesOf(title, pageTitle, given);

  // Passages écartés, et longueur du texte visible avant chaque balise : celle d'un passage se lit ensuite d'un coup.
  const closing = pairs(tokens, new Set([...SKIPPED, ...CONTAINERS, ...NOISY, 'blockquote', 'pre', 'figure'])), hidden = new Array(tokens.length).fill(false), shown = new Array(tokens.length).fill(true), length = new Array(tokens.length + 1).fill(0);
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
  const article = largest('article'), strict = !whole && !(article?.size > 400);   // sans <article>, on ne garde que les vrais paragraphes
  const main = strict ? largest('main') ?? largest('body') ?? { open: -1, close: tokens.length } : article ?? { open: -1, close: tokens.length };
  // Encadrés de l'article que leur nom trahit (partage, infolettre, articles liés, commentaires).
  const total = length[main.close] - length[main.open + 1];
  if (!whole) for (let i = main.open + 1; i < main.close; i++) {
    const token = tokens[i], end = closing.get(i);
    if (token.close || hidden[i] || !NOISY.has(token.name) || end === undefined || end > main.close || length[end] - length[i] > Math.max(400, total * 0.25)) continue;
    const tag = raw(token).slice(0, 1500);
    if (!NOISE.test(`${attribute(tag, 'class')} ${attribute(tag, 'id')}`)) continue;
    for (let k = i; k <= end; k++) { hidden[k] = true; shown[k] = k === end; }
    i = end;
  }

  const blocks = [], seen = new Set();
  let over = false;   // les commentaires des lecteurs ont commencé
  // Bloc en cours : { name, parts, until (fin connue d'une citation ou d'un bloc de code), filled, size, linked, href, bold, italic, gap, images, list, lists, inside }
  let current = null, figure = null, sources = [];
  /** Menu ou liste de liens, plutôt que du texte : trop court, ou (dans une page sans <article>) fait de liens ou de sous-listes. */
  const navigation = (kind, { size, linked, list }, text) => !whole && (kind === 'p' ? strict && text.length < 60
    : kind === 'li' && (text.length < (strict ? 60 : 25) || (strict && (list || linked > size * 0.6))));
  /** Passages d'un bloc : les blancs se réduisent, et deux passages de même allure n'en font qu'un. */
  const runsOf = (parts) => {
    const runs = [];
    let left = MAX_TEXT, open = true;   // `open` : un blanc de plus ne compterait pas
    for (const part of parts) {
      let text = decodeEntities(part.text).replace(/\s+/g, ' ');
      if (part.gap) text = ` ${text}`.replace(/^ {2,}/, ' ');
      if (open) text = text.replace(/^ /, '');
      text = text.slice(0, left);
      if (!text) continue;
      open = text.endsWith(' ');
      left -= text.length;
      const last = runs.at(-1);
      if (last && last.b === part.b && last.i === part.i && last.h === part.h) last.t += text; else runs.push({ t: text, b: part.b, i: part.i, h: part.h });
    }
    if (runs.length) runs.at(-1).t = runs.at(-1).t.replace(/ $/, '');
    return runs.filter((x) => x.t).map(({ t, b, i, h }) => ({ t, ...(b ? { b: 1 } : {}), ...(i ? { i: 1 } : {}), ...(h ? { h } : {}) }));
  };
  const finish = () => {
    const block = current, kind = BLOCKS[block.name];
    current = null;
    // Le texte d'un bloc de code garde ses lignes ; ailleurs, les espaces se réduisent.
    const runs = kind === 'pre' ? [] : runsOf(block.parts);
    const text = kind === 'pre' ? decodeEntities(block.parts.map((x) => x.text).join('')).replace(/^\s*\n|\s+$/g, '').slice(0, MAX_TEXT) : runs.map((x) => x.t).join('');
    if (!whole && kind === 'h' && COMMENTS.test(text)) over = true;
    if (over) return;
    if (text && !seen.has(text) && !navigation(kind, block, text) && !(kind !== 'pre' && isLeftover(text))) {
      seen.add(text);
      blocks.push({ type: kind, text, ...(kind !== 'h' && runs.some((x) => x.b || x.i || x.h) ? { runs } : {}) });
    }
    for (const image of block.images) picture(image);
  };
  /** Ajoute une image, si ce n'est ni une icône, ni un avatar, ni un pixel de mesure. */
  const picture = (image) => {
    if (!image.src || over || seen.has(image.src) || (image.width && image.width < 200) || /\.svg(\?|$)|pixel|sprite|logo|avatar/i.test(image.src)) return;
    seen.add(image.src);
    blocks.push({ type: 'img', src: image.src, alt: image.alt, ...(image.caption ? { caption: image.caption } : {}) });
  };
  const imageAt = (i) => {
    const tag = raw(tokens[i]).slice(0, 8000);
    let caption = '';
    // La légende d'une figure n'est cherchée qu'une fois, même si elle contient des centaines d'images, et jamais au-delà de la
    // figure suivante : des figures imbriquées par milliers ne relancent pas chacune la lecture jusqu'à leur fermeture.
    if (figure && i < figure.close) {
      if (figure.caption === undefined) {
        figure.caption = '';
        for (let k = figure.open + 1; k < figure.close && tokens[k].name !== 'figure'; k++) if (tokens[k].name === 'figcaption' && !tokens[k].close) { figure.caption = plain(html.slice(tokens[k].end, tokens[closing.get(k) ?? k].at)).slice(0, 300); break; }
      }
      caption = figure.caption;
    }
    const image = { src: bestImage(tag, sources, url), width: parseInt(attribute(tag, 'width'), 10) || 0, alt: decodeEntities(attribute(tag, 'alt')).slice(0, 200), caption };
    sources = [];
    return image;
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
    if (text) { current.parts.push({ text, b: current.bold > 0, i: current.italic > 0, h: current.href, gap: current.gap }); current.gap = false; }
    current.size += text.length;
    current.filled ||= /\S/.test(text);
    if (current.link) current.linked += text.length;
  };
  for (let i = main.open + 1; i < main.close; i++) {
    const token = tokens[i], { name } = token;
    take(i);
    if (hidden[i]) { if (current) current.gap = true; continue; }
    if (name === 'figure') figure = token.close ? null : { open: i, close: closing.get(i) ?? i };
    if (name === 'source' && !token.close) { const set = attribute(raw(token).slice(0, 8000), 'srcset'); if (set) sources.push(set); }
    if (name === 'picture') sources = [];
    if (current && ends(token, i)) finish();
    else if (current) {
      const step = token.close ? -1 : 1;
      if (name === 'a') {
        current.link = !token.close;
        const href = token.close ? '' : attribute(raw(token).slice(0, 4000), 'href');
        current.href = href && !href.startsWith('#') ? absolute(href, url) : null;
      } else if (BOLD.has(name)) current.bold = Math.max(0, current.bold + step);
      else if (ITALIC.has(name)) current.italic = Math.max(0, current.italic + step);
      else if (name === 'img' && !token.close) current.images.push(imageAt(i));
      if (!GLUED.has(name)) current.gap = true;
      if (LISTS.has(name)) { current.list = true; current.lists = Math.max(0, current.lists + step); }
      if (OUTER.has(name)) current.inside.set(name, Math.max(0, (current.inside.get(name) ?? 0) + step));
      continue;
    }
    if (token.close) continue;
    // Une citation ou un bloc de code jamais refermé n'en est pas un : ses paragraphes comptent pour eux-mêmes.
    const until = name === 'blockquote' || name === 'pre' ? closing.get(i) ?? Infinity : null;
    if (BLOCKS[name] && !(until !== null && until >= main.close)) current = { name, parts: [], until, filled: false, size: 0, linked: 0, link: false, href: null, bold: 0, italic: 0, gap: false, images: [], list: false, lists: 0, inside: new Map() };
    else if (name === 'img') picture(imageAt(i));
  }
  take(main.close);
  if (current) finish();   // dernier paragraphe jamais fermé
  // Un contenu de fil sans aucun paragraphe : tout son texte en fait un.
  if (whole && !blocks.some((b) => b.text)) { const text = plain(html).slice(0, MAX_TEXT); if (text) blocks.unshift({ type: 'p', text }); }
  // Le titre de la page n'est pas répété ; un titre de section sans texte à sa suite n'apporte rien.
  let lastText = -1, texts = 0;
  blocks.forEach((b, i) => { if (b.type !== 'h' && b.type !== 'img') lastText = i; });
  const kept = blocks.filter((b, i) => {
    if (!b.text) return true;
    const same = titles.has(bareTitle(b.text)) && (b.type === 'h' || texts < 3);
    texts++;
    return !same && !(b.type === 'h' && i > lastText);
  });
  const words = kept.filter((b) => b.text).reduce((n, b) => n + b.text.split(/\s+/).length, 0);
  const locked = /"isAccessibleForFree"\s*:\s*"?false/i.test(html) || meta('article:content_tier') === 'locked';
  const found = structured(html, tokens);
  const about = words < 80 ? nature(found, html, tokens, meta, url, kept, length[tokens.length]) : nature(found, html, tokens, meta, url, kept, Infinity, true);
  // Le chapeau de l'article, pour les sources qui n'en donnent pas : celui de ses données structurées, sinon sa description si elle
  // dit autre chose que le titre, sinon son premier vrai paragraphe.
  const said = (text) => { const clean = plain(String(text ?? '')).trim(); return clean.length >= 40 && !titles.has(bareTitle(clean)) ? clean : ''; };
  const story = found.find((f) => f.types.some((type) => /Article$|^(BlogPosting|Report)$/.test(type)))?.node;
  const lede = (said(story?.description) || said(meta('og:description', 'description', 'twitter:description')) || said(kept.find((b) => b.type === 'p' && b.text.length >= 60)?.text)).slice(0, 320);
  return { title, site: meta('og:site_name'), byline: meta('author', 'article:author').replace(/^https?:\/\/\S+$/, ''), lang: /^[a-z]{2}$/.test(lang) ? lang : '',
    published: Date.parse(meta('article:published_time', 'date')) || null, image: absolute(meta('og:image') || '', url), locked,
    blocks: kept.slice(0, 400), words, minutes: Math.max(1, Math.round(words / 220)), ...about, ...(lede ? { lede } : {}),
    ...(words < 80 && meta('og:description', 'description') ? { description: plain(meta('og:description', 'description')).slice(0, 600) } : {}) };
}

// --- Ce qu'est une page qui n'est pas (seulement) du texte ---
/** Objets des données structurées de la page (JSON-LD), à plat : { types, node, top } (`top` : au premier niveau). */
function structured(html, tokens) {
  const found = [];
  const visit = (node, top, depth) => {
    if (depth > 6 || !node || typeof node !== 'object' || found.length > 200) return;
    if (Array.isArray(node)) { for (const item of node.slice(0, 50)) visit(item, top, depth + 1); return; }
    const types = [node['@type']].flat().filter((x) => typeof x === 'string');
    if (types.length) found.push({ types, node, top });
    for (const [key, value] of Object.entries(node)) if (value && typeof value === 'object') visit(value, key === '@graph' && top, depth + 1);
  };
  for (let i = 0; i < tokens.length - 1; i++) {
    const token = tokens[i];
    if (token.close || token.name !== 'script' || !/ld\+json/i.test(attribute(html.slice(token.at, token.end), 'type'))) continue;
    try { visit(JSON.parse(html.slice(token.end, tokens[i + 1].at).slice(0, 500000)), true, 0); } catch { /* données mal formées : ignorées */ }
  }
  return found;
}
/** « PT1H02M30S » -> 3750 secondes. */
const isoSeconds = (text) => {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?)?$/i.exec(String(text ?? '').trim());
  const total = m ? ((Number(m[1] ?? 0) * 24 + Number(m[2] ?? 0)) * 60 + Number(m[3] ?? 0)) * 60 + Number(m[4] ?? 0) : Number(text);
  return Number.isFinite(total) && total > 0 ? Math.round(total) : null;
};
const VIDEO_FILE = /\.(mp4|m4v|webm|mov|m3u8)(\?|$)/i, AUDIO_FILE = /\.(mp3|m4a|aac|ogg|oga|opus|wav)(\?|$)/i;

/**
 * Nature d'une page : { kind, media, count, scripted }, seulement ce qui s'applique. `kind` : 'video', 'audio' ou 'gallery' quand la
 * page en est surtout une ; `media` : { kind, seconds, src, mime, poster }, de quoi la lire ici si son adresse est libre ;
 * `scripted` : la page construit son texte par du JavaScript. `mediaOnly` : un vrai article, dont seule la nature compte.
 */
function nature(found, html, tokens, meta, base, blocks, visible, mediaOnly = false) {
  const top = new Set(found.filter((f) => f.top).flatMap((f) => f.types)), ogType = meta('og:type').toLowerCase();
  const isArticle = [...top].some((type) => /Article$|^(BlogPosting|LiveBlogPosting|Report)$/.test(type));
  const node = (...types) => (found.find((f) => f.top && f.types.some((x) => types.includes(x))) ?? found.find((f) => f.types.some((x) => types.includes(x))))?.node;
  const address = (value) => { const first = [value].flat()[0], text = typeof first === 'string' ? first : first?.contentUrl ?? first?.url; return typeof text === 'string' ? absolute(text, base) : null; };
  let kind = '';
  if (ogType.startsWith('video') || (top.has('VideoObject') && !isArticle)) kind = 'video';
  else if (/^(music|audio)|podcast/.test(ogType) || ((top.has('AudioObject') || top.has('PodcastEpisode')) && !isArticle)) kind = 'audio';
  else if (!mediaOnly && (top.has('ImageGallery') || top.has('MediaGallery'))) kind = 'gallery';
  if (mediaOnly && !kind) return {};
  const out = kind ? { kind } : {};
  if (kind === 'video' || kind === 'audio') {
    const item = kind === 'video' ? node('VideoObject') : node('AudioObject', 'PodcastEpisode'), inner = item?.associatedMedia ?? item;
    const declared = kind === 'video' ? [meta('og:video:secure_url', 'og:video:url', 'og:video'), meta('og:video:type')] : [meta('og:audio:secure_url', 'og:audio:url', 'og:audio'), meta('og:audio:type')];
    let src = address(inner?.contentUrl), mime = String(inner?.encodingFormat ?? '');
    if (!src && declared[0] && !/html/i.test(declared[1])) [src, mime] = [absolute(declared[0], base), declared[1]];
    // Une adresse qui mène à une page (un lecteur intégré) n'est pas un fichier à lire.
    if (src && !(/^(?:(?:video|audio)\/[\w.+-]+|application\/(?:x-|vnd\.apple\.)mpegurl)$/i.test(mime) || (kind === 'video' ? VIDEO_FILE : AUDIO_FILE).test(src))) src = null;
    out.media = { kind, seconds: isoSeconds(item?.duration ?? inner?.duration) ?? isoSeconds(meta('video:duration', 'og:video:duration', 'music:duration')), src, mime: /^[\w.+-]+\/[\w.+-]+$/.test(mime) ? mime : '', poster: address(item?.thumbnailUrl) };
  }
  if (kind === 'gallery') {
    const gallery = node('ImageGallery', 'MediaGallery'), listed = [gallery?.associatedMedia ?? gallery?.image ?? []].flat().length;
    out.count = Math.max(listed, blocks.filter((b) => b.type === 'img').length) || null;
  }
  if (!mediaOnly) {
    // Peu de texte visible, beaucoup de code, ou une page vide que remplit un cadriciel : le texte n'arrive qu'avec JavaScript.
    let code = 0;
    for (let i = 0; i < tokens.length - 1; i++) if (!tokens[i].close && tokens[i].name === 'script') code += tokens[i + 1].at - tokens[i].end;
    if (/<div\s+id=["'](?:root|app|__next|__nuxt|svelte)["'][^<>]*>\s*<\/div>/i.test(html) || /<app-root[\s>]/i.test(html) || (code > 150000 && visible < 1500)) out.scripted = true;
  }
  return out;
}

/** Le nom d'un site, tel qu'on le dit : son adresse sans « www. ». */
const siteOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

// Sites qui refusent les lecteurs automatisés sur chacune de leurs pages d'article (les journaux de Québecor, derrière Akamai) :
// deux articles distincts refusés (403) en une heure, et le site est tenu pour fermé une heure. Le lecteur répond alors tout de
// suite, avec ce que le fil donne de l'article, sans redemander au site ce qu'il refuse ; Lookout ne contourne pas ce refus.
// Un seul refus ne suffit pas : il peut ne viser qu'une page.
const CLOSED_MS = 60 * 60e3, CLOSED_MAX = 200;
const closings = new Map();   // site -> { links: Set, at }
/** Note qu'un site a refusé (403) la page à cette adresse. */
export function noteRefusal(url) {
  const site = siteOf(url), now = Date.now(), before = closings.get(site);
  const entry = before && now - before.at < CLOSED_MS ? before : { links: new Set(), at: now };
  entry.links.add(url);
  entry.at = now;
  closings.delete(site);   // remis en dernier : l'ordre de la Map est l'ordre d'ancienneté
  closings.set(site, entry);
  while (closings.size > CLOSED_MAX) closings.delete(closings.keys().next().value);
}
/** Vrai si le site de cette adresse a refusé deux de ses pages depuis une heure : inutile de lui en demander une autre. */
export function refusesReaders(url) {
  const entry = closings.get(siteOf(url));
  return Boolean(entry && entry.links.size >= 2 && Date.now() - entry.at < CLOSED_MS);
}

/** Pourquoi la page n'a pas pu être téléchargée, dit simplement. */
function explain(error, site) {
  const status = error.status;
  if ([401, 402, 403, 451].includes(status)) return new UserError('{0} ne laisse pas Lookout lire ses articles (erreur {1}). Ouvrez-le sur le site.', site, status);
  if ([404, 410].includes(status)) return new UserError('Cet article n’est plus sur {0} (erreur {1}) : il a peut-être été retiré ou déplacé.', site, status);
  if (status === 429) return new UserError('{0} limite le nombre de lectures. Réessayez dans quelques minutes, ou ouvrez l’article sur le site.', site);
  if (status >= 500) return new UserError('{0} a un problème de son côté (erreur {1}). Réessayez plus tard, ou ouvrez l’article sur le site.', site, status);
  const known = {
    "Délai d'attente dépassé": '{0} n’a pas répondu à temps. Réessayez plus tard, ou ouvrez l’article sur le site.',
    'Serveur introuvable ou connexion impossible': '{0} est injoignable pour le moment. Réessayez plus tard, ou ouvrez l’article sur le site.',
    'Trop de redirections': '{0} renvoie d’une adresse à l’autre sans jamais montrer l’article. Ouvrez-le sur le site.',
    'Réponse trop volumineuse': 'Cette page est trop lourde pour être lue ici. Ouvrez-la sur le site.',
  }[error.key];
  return known ? new UserError(known, site) : error;
}

/**
 * La page de l'article. Une vidéo, un extrait audio, une galerie ou un texte court se montrent tels quels (voir `kind` et `short`) ;
 * sinon, sans texte exploitable, une erreur dit pourquoi.
 */
async function readPage(url, title) {
  if (refusesReaders(url)) throw explain({ status: 403 }, siteOf(url));   // tenu pour fermé : voir noteRefusal
  let response;
  try { response = await fetchPublic(url, { Accept: 'text/html,application/xhtml+xml' }, { maxBytes: MAX_BYTES }); } catch (error) {
    if (error.status === 403) noteRefusal(url);
    throw explain(error, siteOf(url));
  }
  const site = siteOf(response.url);
  if (/pdf/i.test(response.type)) throw new UserError('Cet article est un document PDF. Ouvrez-le sur le site.');
  if (!/html/i.test(response.type || 'text/html')) throw new UserError("Cette page n'est pas un article lisible ici");
  const result = extract(decodeText(response.bytes, response.type, /<meta[^>]+charset=["']?([\w-]+)/i), response.url, { title });
  const done = { ...result, url: response.url }, fail = (key, ...args) => Object.assign(new UserError(key, ...args), { partial: result });
  if (result.words >= 80 || result.kind === 'video' || result.kind === 'audio') return done;
  if (result.kind === 'gallery' && result.blocks.filter((b) => b.type === 'img').length >= 2) return done;
  if (result.locked) throw fail('Cet article est réservé aux abonnés de {0}. Ouvrez-le sur le site pour le lire.', result.site || site);
  if (result.kind === 'gallery') throw fail('Cet article est une galerie de photos, qui ne s’affiche que sur le site.');
  if (result.scripted) throw fail('{0} affiche ses articles avec JavaScript, que Lookout n’exécute pas. Ouvrez-le sur le site.', result.site || site);
  // Une brève : peu de texte, mais c'est peut-être tout l'article.
  if (result.words >= 25) return { ...done, short: true };
  throw fail("Le texte de cet article n'a pas pu être extrait. Ouvrez-le sur le site.");
}

/**
 * Article lisible à cette adresse. `title` : son titre dans le fil ; `feedText` : le texte que le fil en donne, qui sert si la page
 * ne se laisse pas lire, ou en dit moins.
 */
export async function readArticle(url, { title = '', feedText = null } = {}) {
  const own = feedText ? extract(`<article>${feedText}</article>`, url, { title, whole: true }) : null;
  // Le titre donné filtre ce que la page répète de lui : la page gardée vaut pour cette adresse avec ce titre seulement.
  const key = `${url}\n${title}`;
  let page = cache.get(key, 30 * 60e3), failure = null;
  if (!page) try { page = cache.set(key, await readPage(url, title)); } catch (error) { failure = error; }
  if (own?.words && (!page || own.words > page.words * 1.3)) {
    const about = page ?? failure?.partial ?? {};
    return { ...own, site: about.site ?? '', byline: about.byline ?? '', lang: about.lang || own.lang, image: about.image ?? null, published: about.published ?? null, locked: false, fromFeed: true, url: page?.url ?? url,
      ...(page?.kind === 'video' || page?.kind === 'audio' ? { kind: page.kind, media: page.media } : {}) };
  }
  if (failure) throw failure;
  return page;
}
