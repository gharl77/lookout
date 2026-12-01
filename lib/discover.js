// Trouver le fil d'un site à partir de son adresse : celle qu'annonce la page, celle qu'on sait déduire pour les services
// connus, ou l'une des adresses habituelles. Chaque fil proposé a été lu : on sait ce qu'il contient.
import { UserError, fetchPage, fetchJSON, settle, decodeEntities } from './util.js';
import { tokenize, attribute } from './html.js';
import { parseFeed } from './feeds.js';
import { resolveChannel } from './youtube.js';
import { completeURL, FEED_CATALOG } from '../public/shared.js';
import { getLang } from '../public/i18n.js';

const MAX = 8;
const TYPES = /^application\/(rss|atom|feed)\+(xml|json)|^application\/json$|^text\/xml$/i;
const USUAL = [['feed', 'rss', 'feed.xml', 'rss.xml'], ['atom.xml', 'index.xml', 'feeds/posts/default', '?feed=rss2']];

/** Fil d'un sujet : les résultats de Google Actualités, dans la langue de l'interface. */
export function topicFeed(words) {
  const french = getLang() !== 'en';
  return `https://news.google.com/rss/search?${new URLSearchParams({ q: words, hl: french ? 'fr-CA' : 'en-CA', gl: 'CA', ceid: french ? 'CA:fr' : 'CA:en' })}`;
}

/** Fils du catalogue de Lookout qui viennent de ce site : plusieurs journaux ne les annoncent pas sur leur page d'accueil. */
export function catalogFeeds(url) {
  const bare = (host) => host.replace(/^(www|m|feeds?|rss)\./, ''), wanted = bare(url.hostname);
  return FEED_CATALOG.flatMap((c) => c.feeds).filter(([, feed]) => { const host = bare(new URL(feed).hostname); return host === wanted || host.endsWith(`.${wanted}`) || wanted.endsWith(`.${host}`); })
    .map(([name, feed]) => ({ url: feed, name }));
}

/** Adresses de fils qu'on sait déduire de celle d'une page, pour les services connus. */
export function knownFeeds(url) {
  const host = url.hostname.replace(/^(www|m|old|new)\./, ''), parts = url.pathname.split('/').filter(Boolean), [first = '', second = ''] = parts;
  const at = (path) => new URL(path, url.origin).href;
  if (host === 'reddit.com' && ['r', 'user', 'u'].includes(first) && second) return [`https://www.reddit.com/${first === 'u' ? 'user' : first}/${second}/.rss`];
  if (host === 'github.com' && second) return [`https://github.com/${first}/${second}/releases.atom`, `https://github.com/${first}/${second}/commits.atom`];
  if (host === 'github.com' && first) return [`https://github.com/${first}.atom`];
  if (host === 'news.ycombinator.com') return ['https://news.ycombinator.com/rss'];
  if (host === 'bsky.app' && first === 'profile' && second) return [`https://bsky.app/profile/${second}/rss`];
  if (host === 'medium.com' && first) return [`https://medium.com/feed/${first}`];
  if (host === 'dev.to' && first) return [`https://dev.to/feed/${first}`];
  if (host === 'letterboxd.com' && first) return [`https://letterboxd.com/${first}/rss/`];
  if (/\.(substack|medium)\.com$/.test(host)) return [at('/feed')];
  if (/\.tumblr\.com$/.test(host)) return [at('/rss')];
  if (/\.(blogspot\.\w+|blogger\.com)$/.test(host)) return [at('/feeds/posts/default')];
  if (/^@[\w.-]+$/.test(first) && parts.length === 1) return [at(`/${first}.rss`)];   // Mastodon et ses semblables
  return [];
}

/** Fils annoncés par une page : d'abord dans son en-tête, puis par un lien qui a tout l'air de mener à un fil. */
export function declaredFeeds(html, base) {
  const head = [], links = [];
  const absolute = (href) => { try { const url = new URL(decodeEntities(href), base); return /^https?:$/.test(url.protocol) ? url.href : null; } catch { return null; } };
  for (const token of tokenize(html.slice(0, 600000))) {
    if (token.close || (token.name !== 'link' && token.name !== 'a')) continue;
    const tag = html.slice(token.at, Math.min(token.end, token.at + 2000)), href = attribute(tag, 'href');
    if (!href) continue;
    if (token.name === 'link') { if (/\balternate\b/i.test(attribute(tag, 'rel')) && TYPES.test(attribute(tag, 'type')) && !/oembed|wp-json/i.test(href)) head.push(absolute(href)); }
    else if (/(^|[/.?=_-])(rss|atom|feed|fil)s?([/.?&_-]|$)|\.(rss|xml|atom)(\?|$)/i.test(href) && !/sitemap|facebook|twitter|mailto:/i.test(href)) links.push(absolute(href));
  }
  return [...new Set([...head, ...links.slice(0, 6)].filter(Boolean))].map((url) => ({ url, name: '' }));
}

const describe = (url, feed, name = '') => ({ url, title: name || feed.title || new URL(url).hostname.replace(/^www\./, ''), count: feed.articles.length,
  latest: Math.max(0, ...feed.articles.map((a) => a.date ?? 0)) || null, audio: feed.articles.filter((a) => a.audio).length > feed.articles.length / 2, samples: feed.articles.slice(0, 3).map((a) => a.title) });

/** Lit chaque adresse et garde celles qui sont vraiment des fils, dans l'ordre proposé, sans deux fois le même contenu. */
async function verify(candidates) {
  const read = await settle(candidates.slice(0, MAX + 4), async ({ url, name }) => {
    const page = await fetchPage(url, {}, 10000), feed = parseFeed(page.text, { id: '', name: '', url: page.url });
    if (!feed.kind && !feed.articles.length) throw new UserError('Aucun article trouvé : cette adresse n’est pas celle d’un fil');
    return describe(url, feed, name);
  });
  const seen = new Set();
  return read.map((r) => r.value).filter((feed) => {
    const key = feed && (feed.samples.length ? feed.samples.join('|') : feed.url);
    return feed && !seen.has(key) && seen.add(key);
  }).slice(0, MAX);
}

/**
 * Fils trouvés pour ce qu'on a tapé : l'adresse d'un fil, d'un site, d'une chaîne YouTube, d'un balado (Apple), ou quelques
 * mots — dont on suit alors l'actualité. Renvoie { feeds: [{ url, title, count, latest, audio, samples }] }.
 */
export async function discover(input) {
  const typed = String(input ?? '').trim().slice(0, 2000);
  if (!typed) throw new UserError('Adresse manquante');
  let url = null;
  try { url = new URL(completeURL(typed)); } catch { /* ce n'est pas une adresse */ }
  // Des mots : le fil d'actualité de ce sujet.
  if (!url || !/^https?:$/.test(url.protocol)) {
    if (/^[a-z][a-z0-9+.-]*:\S/i.test(typed)) throw new UserError('Adresse invalide');
    const words = typed.slice(0, 120);
    return { feeds: (await verify([{ url: topicFeed(words), name: words }])).map((feed) => ({ ...feed, title: words })) };
  }
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(url.hostname) && !url.pathname.startsWith('/feeds/')) {
    const channel = await resolveChannel(url.href);
    return { feeds: (await verify([{ url: channel.url, name: channel.name }])).map((feed) => ({ ...feed, title: channel.name, youtube: true })) };
  }
  // Balado : la page d'Apple ne contient pas son fil, mais son annuaire le donne.
  const podcast = /(^|\.)(podcasts|itunes)\.apple\.com$/.test(url.hostname) && /\/id(\d+)/.exec(url.pathname)?.[1];
  if (podcast) {
    const found = (await fetchJSON(`https://itunes.apple.com/lookup?id=${podcast}`)).results?.[0];
    if (found?.feedUrl) return { feeds: await verify([{ url: found.feedUrl, name: found.collectionName }]) };
  }
  const front = url.pathname === '/' && !url.search, known = [...knownFeeds(url).map((x) => ({ url: x, name: '' })), ...(front ? catalogFeeds(url) : [])];
  const accept = { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' };
  let page = null, failure = null;
  try { page = await fetchPage(url.href, accept, 12000); } catch (error) {
    failure = error;
    // Plusieurs sites ne répondent qu'avec « www. ».
    if (!error.status && url.hostname.split('.').length === 2) { const twin = new URL(url); twin.hostname = `www.${url.hostname}`; page = await fetchPage(twin.href, accept, 12000).catch(() => null); }
  }
  if (page) {
    const feed = parseFeed(page.text, { id: '', name: '', url: page.url });
    if (feed.kind || feed.articles.length) return { feeds: [describe(url.href, feed)] };
    const declared = await verify([...known, ...declaredFeeds(page.text, page.url)]);
    if (declared.length) return { feeds: declared };
  } else if (known.length) {
    const feeds = await verify(known);
    if (feeds.length) return { feeds };
  }
  if (!page) throw failure;
  // Rien d'annoncé : les adresses habituelles, à côté de la page puis à la racine du site.
  const base = new URL(page.url), roots = [...new Set([new URL(base.pathname.replace(/\/?$/, '/'), base.origin).href, `${base.origin}/`])];
  for (const wave of USUAL) {
    const feeds = await verify(roots.flatMap((root) => wave.map((name) => ({ url: new URL(name, root).href, name: '' }))));
    if (feeds.length) return { feeds: feeds.slice(0, 1) };
  }
  const others = front ? [] : await verify(catalogFeeds(url));   // une page intérieure d'un site du catalogue
  if (others.length) return { feeds: others };
  throw new UserError('Aucun fil trouvé sur cette page. Essayez l’adresse d’une de ses rubriques, ou celle du fil lui-même.');
}

