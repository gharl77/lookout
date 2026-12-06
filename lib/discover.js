// Trouver le fil d'un site à partir de son adresse : celle qu'annonce la page, celle qu'on sait déduire pour les services
// connus, ou l'une des adresses habituelles. Chaque fil proposé a été lu : on sait ce qu'il contient.
import { UserError, fetchPage, fetchJSON, settle, decodeEntities } from './util.js';
import { tokenize, attribute } from './html.js';
import { parseFeed, fetchTopic, expandSitemaps } from './feeds.js';
import { resolveChannel } from './youtube.js';
import { pageLinks } from './pages.js';
import { completeURL, fold, FEED_CATALOG } from '../public/shared.js';
import { getLang, t } from '../public/i18n.js';

const MAX = 8;
const TYPES = /^application\/(rss|atom|feed)\+(xml|json)|^application\/json$|^text\/xml$/i;
const USUAL = [['feed', 'rss', 'feed.xml', 'rss.xml'], ['atom.xml', 'index.xml', 'feeds/posts/default', '?feed=rss2']];

/** Fil d'un sujet : les résultats de Google Actualités, dans la langue de l'interface. */
export function topicFeed(words) {
  const french = getLang() !== 'en';
  return `https://news.google.com/rss/search?${new URLSearchParams({ q: words, hl: french ? 'fr-CA' : 'en-CA', gl: 'CA', ceid: french ? 'CA:fr' : 'CA:en' })}`;
}

// Sites dont les fils sont sous un autre nom de domaine.
const ALIASES = { 'bbc.com': 'bbci.co.uk', 'bbc.co.uk': 'bbci.co.uk' };
/** Fils du catalogue de Lookout qui viennent de ce site : plusieurs journaux ne les annoncent pas sur leur page d'accueil. */
export function catalogFeeds(url) {
  const bare = (host) => host.replace(/^(www|m|feeds?|rss)\./, ''), wanted = ALIASES[bare(url.hostname)] ?? bare(url.hostname);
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
/** Le fil des commentaires d'un blogue, que plusieurs annoncent à côté de celui des articles. */
export const isComments = ({ url, title = '' }) => /comments[/_.-]?(feed|rss|atom|default|xml)|feed[/=]comments/i.test(url.replace(/^\w+:\/\/[^/]+/, '')) || /^\s*(commentaires (sur|pour|de)|comments (on|for|from))\b/i.test(title);

/**
 * Lit chaque adresse et garde celles qui sont vraiment des fils, dans l'ordre proposé, sans deux fois le même contenu :
 * { feeds, failures }. Les fils de commentaires, et ceux qui sont vides, cèdent la place aux autres.
 */
async function verify(candidates) {
  const failures = [];
  const read = await settle(candidates.slice(0, MAX + 4), async ({ url, name }) => {
    try {
      const page = await fetchPage(url, {}, 10000), source = { id: '', name: '', url: page.url };
      const feed = await expandSitemaps(parseFeed(page.text, source), source, async (address) => (await fetchPage(address, {}, 10000)).text);
      if (!feed.kind && !feed.articles.length) throw new UserError('Aucun article trouvé : cette adresse n’est pas celle d’un fil');
      return describe(url, feed, name);
    } catch (error) { failures.push({ url, name, error }); throw error; }
  });
  const seen = new Set(), found = read.map((r) => r.value).filter((feed) => {
    const key = feed && (feed.samples.length ? feed.samples.join('|') : feed.url);
    return feed && !seen.has(key) && seen.add(key);
  });
  const main = found.filter((feed) => !isComments(feed)), full = main.filter((feed) => feed.count);
  return { feeds: (full.length ? full : main.length ? main : found).slice(0, MAX), failures };
}
// Plans de site pour Google Actualités : ceux qu'annonce le robots.txt du site, sinon leurs noms habituels.
const NEWS_SITEMAPS = ['/news.xml', '/sitemap-news.xml', '/news-sitemap.xml', '/sitemap_news.xml'];
/** Le plan de site pour Google Actualités d'un site sans fil, s'il en a un : il se suit comme un fil. */
async function newsSitemaps(origin) {
  const robots = await fetchPage(new URL('/robots.txt', origin).href, { Accept: 'text/plain' }, 8000).catch(() => null);
  const declared = robots && !/html/i.test(robots.type) ? [...robots.text.slice(0, 200000).matchAll(/^[ \t]*sitemap[ \t]*:[ \t]*(https?:\/\/\S+)/gim)].map((m) => m[1]).filter((u) => /news/i.test(u)) : [];
  const { feeds } = await verify([...new Set(declared.length ? declared : NEWS_SITEMAPS.map((name) => new URL(name, origin).href))].slice(0, 6).map((url) => ({ url, name: '' })));
  return feeds.filter((feed) => feed.count).slice(0, 1);
}

/**
 * Les fils d'un site, et sa liste pour Google Actualités si elle a des articles parus plus d'une heure après le plus récent de ses
 * fils : certains fils (TVA Nouvelles) sont servis avec des heures de retard. Les deux se suivent ensemble sans doublon : la liste
 * donne les articles à temps, le fil leurs résumés.
 */
async function withFresher(feeds, origin) {
  const newest = Math.max(0, ...feeds.map((feed) => feed.latest ?? 0)), [sitemap] = await newsSitemaps(origin).catch(() => []);
  if (!sitemap?.latest || sitemap.latest < newest + 3600e3 || feeds.some((feed) => feed.url === sitemap.url)) return feeds;
  return [...feeds, { ...sitemap, title: t('{0} (en continu)', sitemap.title), fresher: true }].slice(0, MAX);
}

/** L'actualité d'un sujet. S'il ne s'est rien écrit cette semaine, il suffit qu'il se soit écrit quelque chose un jour. */
async function followTopic(words) {
  const url = topicFeed(words), away = () => { throw new UserError('Google Actualités ne répond pas pour le moment. Réessayez plus tard.'); };
  let articles = await fetchTopic({ id: '', name: words, url }).catch(away);
  if (!articles.length) articles = parseFeed((await fetchPage(url, {}, 10000).catch(away)).text, { id: '', name: words, url }).articles;
  if (!articles.length) throw new UserError('Aucun article sur ce sujet. Essayez d’autres mots.');
  return { feeds: [{ ...describe(url, { title: words, articles }), title: words }] };
}

const PODCAST_WORD = /(^|\s)(balados?|balado(?:diffusion)?s?|podcasts?)(?=\s|$)/gi;
/**
 * Balados dont le nom (ou l'auteur) contient ces mots, d'après l'annuaire d'Apple ; tous ceux qu'il trouve si « balado » est dans ce
 * qu'on a tapé.
 */
export async function findPodcasts(words, limit = 5) {
  const asked = PODCAST_WORD.test(words), term = words.replace(PODCAST_WORD, ' ').replace(/\s+/g, ' ').trim();
  PODCAST_WORD.lastIndex = 0;
  if (term.length < 3) return [];
  const french = getLang() !== 'en', data = await fetchJSON(`https://itunes.apple.com/search?${new URLSearchParams({ media: 'podcast', entity: 'podcast', term, country: 'CA', lang: french ? 'fr_ca' : 'en_us', limit: '20' })}`, {}, 8000);
  const wanted = fold(term).split(/[^a-z0-9]+/).filter((w) => w.length > 2), near = (x) => { const hay = fold(`${x.collectionName} ${x.artistName}`); return wanted.length > 0 && wanted.every((w) => hay.includes(w)); };
  return (data.results ?? []).filter((x) => /^https?:\/\//.test(x.feedUrl ?? '') && (asked || near(x))).slice(0, limit)
    .map((x) => ({ url: x.feedUrl, title: String(x.collectionName).slice(0, 120), count: Number(x.trackCount) || 0, latest: Date.parse(x.releaseDate) || null, audio: true, samples: [x.artistName].filter(Boolean).map((name) => String(name).slice(0, 120)) }));
}
/** Des mots : l'actualité de ce sujet, et les balados qui portent ce nom. */
async function fromWords(words) {
  const asked = PODCAST_WORD.test(words);
  PODCAST_WORD.lastIndex = 0;
  const [topic, podcasts] = await Promise.all([asked ? null : followTopic(words).catch((error) => ({ error })), findPodcasts(words, asked ? 8 : 5).catch(() => [])]);
  const feeds = [...topic?.feeds ?? [], ...podcasts];
  if (!feeds.length) throw topic?.error ?? new UserError('Aucun balado de ce nom dans l’annuaire d’Apple.');
  return { feeds };
}

/**
 * Fils trouvés pour ce qu'on a tapé : l'adresse d'un fil, d'un site, d'une chaîne YouTube, d'un balado (Apple), ou quelques
 * mots — dont on suit alors l'actualité, ou le balado qui porte ce nom. Renvoie { feeds: [{ url, title, count, latest, audio, samples }] }, ou aucun fil avec
 * { failure, suggestion } : le site a bien un fil, mais ne l'a pas donné cette fois-ci.
 */
export async function discover(input) {
  const typed = String(input ?? '').trim().slice(0, 2000);
  if (!typed) throw new UserError('Adresse manquante');
  let url = null;
  try { url = new URL(completeURL(typed)); } catch { /* ce n'est pas une adresse */ }
  // Des mots : le fil d'actualité de ce sujet.
  if (!url || !/^https?:$/.test(url.protocol)) {
    if (/^[a-z][a-z0-9+.-]*:\S/i.test(typed)) throw new UserError('Adresse invalide');
    return fromWords(typed.slice(0, 120));
  }
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(url.hostname) && !url.pathname.startsWith('/feeds/')) {
    const channel = await resolveChannel(url.href);
    return { feeds: (await verify([{ url: channel.url, name: channel.name }])).feeds.map((feed) => ({ ...feed, title: channel.name, youtube: true })) };
  }
  // Balado : la page d'Apple ne contient pas son fil, mais son annuaire le donne.
  const podcast = /(^|\.)(podcasts|itunes)\.apple\.com$/.test(url.hostname) && /\/id(\d+)/.exec(url.pathname)?.[1];
  if (podcast) {
    const found = (await fetchJSON(`https://itunes.apple.com/lookup?id=${podcast}`)).results?.[0];
    if (found?.feedUrl) return { feeds: (await verify([{ url: found.feedUrl, name: found.collectionName }])).feeds };
  }
  const front = url.pathname === '/' && !url.search, certain = knownFeeds(url).map((x) => ({ url: x, name: '' })), known = [...certain, ...(front ? catalogFeeds(url) : [])];
  const accept = { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' };
  let page = null, failure = null;
  try { page = await fetchPage(url.href, accept, 12000); } catch (error) {
    failure = error;
    // Plusieurs sites ne répondent qu'avec « www. ».
    if (!error.status && url.hostname.split('.').length === 2) { const twin = new URL(url); twin.hostname = `www.${url.hostname}`; page = await fetchPage(twin.href, accept, 12000).catch(() => null); }
  }
  let empty = [];
  if (page) {
    const source = { id: '', name: '', url: page.url };
    const feed = await expandSitemaps(parseFeed(page.text, source), source, async (address) => (await fetchPage(address, {}, 10000)).text);
    if (feed.kind || feed.articles.length) return { feeds: [describe(url.href, feed)] };
  }
  if (page || known.length) {
    const { feeds, failures } = await verify([...known, ...(page ? declaredFeeds(page.text, page.url) : [])]);
    if (feeds.some((feed) => feed.count)) return { feeds: front ? await withFresher(feeds, url.origin) : feeds };
    empty = feeds;
    // Un service dont on connaît l'adresse du fil, mais qui ne l'a pas donné (Reddit limite les demandes d'un même serveur).
    const refused = !feeds.length && failures.find((f) => f.error.status && certain.some((c) => c.url === f.url)), site = url.hostname.replace(/^www\./, '');
    if (refused && [404, 410].includes(refused.error.status)) throw new UserError('{0} n’a pas de fil public à cette adresse.', site);
    if (refused) return { feeds: [], failure: t('{0} a répondu par une erreur ({1}) au lieu de son fil. Réessayez plus tard, ou ajoutez-le quand même.', site, refused.error.status), suggestion: { url: refused.url, title: url.pathname.replace(/^\/|\/$/g, '') || site } };
  }
  if (!page) {
    // « Node.js » : un nom, pas une adresse. Si l'actualité en parle, c'est ce qu'on voulait.
    if (failure.code === 'ENOTFOUND' && /^[^\s/:@]+\.[^\s/:@]+$/.test(typed) && !/^www\./i.test(typed)) { const topic = await followTopic(typed).catch(() => null); if (topic) return topic; }
    // La page ne se laisse pas lire (Le Journal de Québec refuse sa page d'accueil aux serveurs), mais ses fils, aux adresses
    // habituelles, se lisent peut-être ; sinon son site publie peut-être la liste de ses articles pour Google Actualités.
    if (failure.code !== 'ENOTFOUND') {
      for (const wave of USUAL) {
        const { feeds } = await verify(wave.map((name) => ({ url: new URL(name, `${url.origin}/`).href, name: '' })));
        if (feeds.some((feed) => feed.count)) return { feeds: await withFresher(feeds.filter((feed) => feed.count).slice(0, 1), url.origin) };
      }
      const sitemap = await newsSitemaps(url.origin).catch(() => []);
      if (sitemap.length) return { feeds: sitemap };
    }
    throw failure;
  }
  // Rien d'annoncé : les adresses habituelles, à côté de la page puis à la racine du site.
  const base = new URL(page.url), roots = [...new Set([new URL(base.pathname.replace(/\/?$/, '/'), base.origin).href, `${base.origin}/`])];
  for (const wave of USUAL) {
    const { feeds } = await verify(roots.flatMap((root) => wave.map((name) => ({ url: new URL(name, root).href, name: '' }))));
    if (feeds.some((feed) => feed.count)) return { feeds: feeds.slice(0, 1) };
    empty.push(...feeds);
  }
  const others = front ? [] : (await verify(catalogFeeds(url))).feeds;   // une page intérieure d'un site du catalogue
  if (others.length) return { feeds: others };
  if (empty.length) return { feeds: empty.slice(0, 1) };   // rien encore, mais c'est bien son fil
  // Aucun fil nulle part : le plan de site pour Google Actualités (tout le site : d'abord pour une page d'accueil), sinon la page
  // elle-même, par ses liens d'articles (voir lib/pages.js).
  const sitemap = () => newsSitemaps(new URL(page.url).origin).catch(() => []);
  if (front) { const found = await sitemap(); if (found.length) return { feeds: found }; }
  const links = pageLinks(page.text, page.url);
  if (links.length >= 3) {
    const title = decodeEntities(/<title[^<>]*>([^<]{1,300})/i.exec(page.text)?.[1] ?? '').replace(/\s+/g, ' ').trim();
    return { feeds: [], failure: t('Cette page n’a pas de fil, mais Lookout peut suivre ses liens d’articles ({0} en ce moment).', links.length),
      page: { url: page.url, title: title.split(/\s+[|–—·-]\s+/)[0] || url.hostname.replace(/^www\./, ''), count: links.length, samples: links.slice(0, 3).map((x) => x.title) } };
  }
  if (!front) { const found = await sitemap(); if (found.length) return { feeds: found }; }
  throw new UserError('Aucun fil trouvé sur cette page. Essayez l’adresse d’une de ses rubriques, ou celle du fil lui-même.');
}
