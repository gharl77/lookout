// YouTube sans clé ni compte : chaque chaîne publie un fil Atom de ses dernières vidéos.
// Ce module retrouve une chaîne à partir de ce que l'utilisateur colle : son adresse, son @nom, son identifiant, ou
// l'adresse d'une de ses vidéos. L'adresse d'une liste de lecture donne le fil de cette liste.
import { UserError, fetchText, fetchJSON, decodeEntities } from './util.js';
import { completeURL, youtubeVideoID } from '../public/shared.js';
import { t } from '../public/i18n.js';

const ID = /UC[\w-]{22}/;
const BROWSER = { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36',
  'Accept-Language': 'fr-CA,fr;q=0.9,en;q=0.8', Cookie: 'CONSENT=YES+1' };
const FEED = 'https://www.youtube.com/feeds/videos.xml';
const channelFeed = (id) => `${FEED}?channel_id=${id}`;
const notFound = () => new UserError('Chaîne YouTube introuvable');
const HINT = 'Entrez une adresse de chaîne ou un @nom';

/** Titre d'un fil YouTube, ou une erreur s'il n'existe pas. */
async function feedTitle(url) {
  try { return decodeEntities(/<title>([^<]*)<\/title>/.exec(await fetchText(url))?.[1] ?? ''); } catch { throw notFound(); }
}

/** Adresse de la page de la chaîne qui a publié une vidéo (service public oEmbed). */
async function authorOf(video) {
  try {
    const { author_url: page } = await fetchJSON(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${video}`)}`);
    const url = new URL(page);
    if (/(^|\.)youtube\.com$/.test(url.hostname)) return url;
  } catch { /* vidéo privée, retirée ou non intégrable */ }
  throw new UserError('Vidéo introuvable : collez plutôt l’adresse de la chaîne');
}

/** Retrouve une chaîne (ou une liste de lecture) : renvoie { id, name, url } (url = adresse de son fil de vidéos). */
export async function resolveChannel(input) {
  const text = String(input ?? '').trim();
  if (!text) throw new UserError(HINT);
  let id = /^UC[\w-]{22}$/.test(text) ? text : /(?:\/channel\/|channel_id=)(UC[\w-]{22})/.exec(text)?.[1] ?? null;
  let name = '';
  if (!id) {
    // @nom ou nom seul : la page de la chaîne. Une adresse peut être collée sans « https:// » (« youtube.com/@nom »).
    let page;
    if (/^@?[\w-][\w.-]{1,59}$/.test(text) && !/\.(com|be)$/i.test(text)) page = new URL(`https://www.youtube.com/@${text.replace(/^@/, '')}`);
    else {
      try { page = new URL(completeURL(text)); } catch { throw new UserError(/\s/.test(text) ? HINT : 'Adresse invalide'); }
      if (!/^https?:$/.test(page.protocol)) throw new UserError('Adresse invalide');
      if (!/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(page.hostname)) throw new UserError("Ce n'est pas une adresse YouTube");
      const list = page.searchParams.get('list'), video = youtubeVideoID(page.href);
      if (/^\/playlist$/.test(page.pathname) && /^(PL|UU|OL|FL)[\w-]{10,60}$/.test(list ?? '')) {
        const url = `${FEED}?playlist_id=${list}`;
        return { id: list, name: (await feedTitle(url)) || t('Liste de lecture'), url };
      }
      if (video) page = await authorOf(video);
    }
    id = /\/channel\/(UC[\w-]{22})/.exec(page.pathname)?.[1] ?? null;
    if (!id) {
      let html;
      try { html = await fetchText(`https://www.youtube.com${page.pathname}`, BROWSER); } catch { throw notFound(); }
      id = new RegExp(`<link rel="canonical" href="https://www\\.youtube\\.com/channel/(${ID.source})"`).exec(html)?.[1]
        ?? new RegExp(`"externalId":"(${ID.source})"`).exec(html)?.[1] ?? null;
      if (!id) throw notFound();
      name = decodeEntities(/<meta property="og:title" content="([^"]*)"/.exec(html)?.[1] ?? '');
    }
  }
  return { id, name: name || (await feedTitle(channelFeed(id))) || id, url: channelFeed(id) };
}
