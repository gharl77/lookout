// Wikipédia du jour : l'image et l'article du jour, ce qui s'est passé à pareille date, les articles les plus lus la veille et
// l'actualité, tels que Wikipédia les met en avant sur sa page d'accueil (API REST de Wikimédia, sans clé ni compte).
import { dayIn, WIKI_LANGS } from '../public/shared.js';
import { Cache, OWN_NAME, UserError, decodeEntities, fetchJSON, plain } from './util.js';

const FRESH_MS = 3600e3;     // l'actualité et les plus lus bougent dans la journée : une heure suffit
const known = new Cache(40);   // « langue|jour » -> flux du jour : une seule demande pour tous les profils
const asking = new Map();      // demandes en cours, pour ne pas les doubler
const MOST = { events: 20, read: 10, news: 10 };

const https = (url) => (typeof url === 'string' && /^https:\/\/[^\s]+$/i.test(url) ? url : null);
const link = (page) => https(page?.content_urls?.desktop?.page);
const titleOf = (page) => plain(page?.titles?.normalized ?? page?.normalizedtitle ?? page?.title ?? '').slice(0, 300);
const shorten = (text, max) => (text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text);
/** « à Fréjus, … » -> « À Fréjus, … » : les événements de Wikipédia en français commencent par une minuscule. */
const capital = (text) => text.charAt(0).toLocaleUpperCase() + text.slice(1);
/** Jour d'avant : « 2026-12-02 » -> « 2026-12-01 ». */
function dayBefore(day) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Page principale d'un événement, celle que son lien ouvre : la première dont le titre, sinon la description, porte l'année
 * (« 2015 San Bernardino attack », « barrage effondré en 1959 ») ; sinon la première nommée.
 */
export function mainPage(event) {
  const pages = (Array.isArray(event?.pages) ? event.pages : []).filter(link);
  const year = Number.isInteger(event?.year) ? new RegExp(`(^|\\D)${Math.abs(event.year)}(\\D|$)`) : null;
  return (year && (pages.find((p) => year.test(titleOf(p))) ?? pages.find((p) => year.test(String(p.description ?? ''))))) ?? pages[0] ?? null;
}

/** Page principale d'une nouvelle : celle en gras dans le texte, sinon la première qui n'est pas une date (« 17 novembre », « Novembre 2026 »). */
export function newsPage(story) {
  const links = (Array.isArray(story?.links) ? story.links : []).filter(link);
  const bold = /<b\b[^>]*>\s*<a\b[^>]*\btitle="([^"]+)"/i.exec(String(story?.story ?? ''))?.[1];
  const named = bold && decodeEntities(bold).replace(/_/g, ' ');
  const dated = (p) => /^\d{1,2}(er)? \p{L}+$|^\p{L}+ \d{4}$|^\d{4}$/u.test(titleOf(p));
  return (named && links.find((p) => titleOf(p) === named)) ?? links.find((p) => !dated(p)) ?? links[0] ?? null;
}

/** Flux du jour d'une langue, gardé une heure. Un jour que Wikipédia n'a pas encore (serveur en avance sur lui) cède la place à la veille. */
async function featured(lang, day, base) {
  const key = `${lang}|${day}|${base ?? ''}`, kept = known.get(key, FRESH_MS);
  if (kept) return kept;
  if (asking.has(key)) return asking.get(key);
  const root = base ?? `https://${lang}.wikipedia.org/api/rest_v1/feed/featured`;
  // Wikimédia demande qu'un programme se nomme et donne un moyen de le joindre.
  const get = (d) => fetchJSON(`${root}/${d.replaceAll('-', '/')}`, { 'User-Agent': OWN_NAME }, 20000);
  const job = (async () => {
    let feed, date = day;
    try { feed = await get(day); } catch (error) {
      if (error.status !== 404) throw error;
      date = dayBefore(day);
      feed = await get(date);
    }
    if (!feed || typeof feed !== 'object' || Array.isArray(feed)) throw new UserError('Réponse inattendue de Wikipédia');
    return known.set(key, { feed, date });
  })().finally(() => asking.delete(key));
  asking.set(key, job);
  return job;
}

/**
 * Wikipédia du jour, dans la langue choisie : { wiki: { lang, day, date, featured, image, events, read, news } }. `day` : le jour
 * demandé (celui du serveur) ; `date` : celui que Wikipédia a servi. Tout est pris : la carte montre ce que la section demande.
 * `base` (essais) : adresse du flux à la place de celle de Wikipédia.
 */
export async function fetchWiki(options, { base = null, now = Date.now() } = {}) {
  const lang = WIKI_LANGS.some(([id]) => id === options?.lang) ? options.lang : 'fr';
  const day = dayIn(now);   // le jour du serveur (variable TZ du conteneur)
  const { feed, date } = await featured(lang, day, base);
  const tfa = feed.tfa && link(feed.tfa) ? feed.tfa : null, picture = feed.image && https(feed.image.thumbnail?.source) ? feed.image : null;
  const featuredArticle = tfa && { title: titleOf(tfa), url: link(tfa), description: plain(tfa.description ?? '').slice(0, 200),
    extract: shorten(plain(tfa.extract ?? ''), 600), image: https(tfa.thumbnail?.source) };
  const image = picture && { url: picture.thumbnail.source, width: Number(picture.thumbnail.width) || null, height: Number(picture.thumbnail.height) || null,
    page: https(picture.file_page), title: plain(picture.title ?? '').replace(/^[^:]+:/, '').replace(/\.\w+$/, '').slice(0, 200),
    caption: shorten(plain(picture.description?.text ?? picture.description?.html ?? ''), 300),
    artist: shorten(plain(picture.artist?.text ?? picture.artist?.html ?? ''), 120),
    license: plain(picture.license?.type ?? '').slice(0, 60), licenseURL: https(picture.license?.url) };
  const events = (Array.isArray(feed.onthisday) ? feed.onthisday : []).filter((e) => e && Number.isInteger(e.year) && typeof e.text === 'string').slice(0, MOST.events).map((e) => {
    const page = mainPage(e);
    return { year: e.year, text: capital(shorten(plain(e.text), 400)), url: page ? link(page) : null, page: page ? titleOf(page) : '' };
  });
  const read = (Array.isArray(feed.mostread?.articles) ? feed.mostread.articles : []).filter((p) => link(p) && (p.namespace?.id ?? 0) === 0).slice(0, MOST.read)
    .map((p) => ({ title: titleOf(p), url: link(p), description: plain(p.description ?? '').slice(0, 200), views: Number(p.views) || 0 }));
  const news = (Array.isArray(feed.news) ? feed.news : []).filter((n) => n && typeof n.story === 'string').slice(0, MOST.news).map((n) => {
    const page = newsPage(n);
    return { text: shorten(plain(n.story), 400), url: page ? link(page) : null, page: page ? titleOf(page) : '' };
  }).filter((n) => n.text);
  return { wiki: { lang, day, date, featured: featuredArticle, image, events, read, news }, sourceErrors: {} };
}

export const forgetWiki = () => known.clear();
