// Sujets suivis. Google Actualités réunit le plus de journaux, mais son fil ne donne que des adresses à lui, que le lecteur ne
// peut pas ouvrir ; celui de Bing donne l'adresse directe des articles. On prend les deux, et l'on cherche chez Bing l'adresse
// d'un article que Google seul a donné.
import { fetchText, Cache } from './util.js';
import { fold } from '../public/shared.js';

const FRENCH = /[?&]hl=fr/;
/** Adresse du fil d'un sujet, limitée à la semaine : sans cela, Google rend les articles les plus pertinents de tous les temps, et peu de récents. */
export function topicAddress(url) {
  const address = new URL(url), words = address.searchParams.get('q') ?? '';
  if (!/\b(when|after|before):/.test(words)) address.searchParams.set('q', `${words} when:7d`);
  return address.href;
}
const search = (words, french, week) => `https://www.bing.com/news/search?${new URLSearchParams({ q: words, format: 'rss', mkt: french ? 'fr-CA' : 'en-CA', setlang: french ? 'fr-CA' : 'en-CA', cc: 'CA', ...(week ? { qft: 'interval="8"' } : {}) })}`;
/** Le même sujet chez Bing, sur la semaine. */
export const bingAddress = (url) => search((new URL(url).searchParams.get('q') ?? '').replace(/\s*\b(when|after|before):\S+/g, ''), FRENCH.test(url), true);

const words = (title) => new Set(fold(title).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
/** Part des mots que deux titres ont en commun (0 à 1). */
export function alike(a, b) {
  const x = words(a), y = words(b), small = Math.min(x.size, y.size);
  if (!small) return 0;
  let same = 0;
  for (const w of x) if (y.has(w)) same++;
  return same / small * (small >= 3 ? 1 : 0.5);
}
const DAYS = 24 * 3600e3;
/** Parus à quelques jours l'un de l'autre : « Résumé du match » revient à chaque match. */
const together = (a, b) => !a.date || !b.date || Math.abs(a.date - b.date) < 2 * DAYS;
const hosted = (link) => { try { return new URL(link).hostname.replace(/^www\./, ''); } catch { return ''; } };
const readable = (link) => /^https?:\/\//i.test(link ?? '') && !/(^|\.)msn\.com$/.test(hosted(link));   // les pages de MSN ne sont que du code

// Ce que Bing a déjà dit d'un article de Google : son fil ne donne pas les mêmes à chaque fois.
const known = new Cache(1500), KNOWN_MS = 4 * DAYS;
/** Réunit les articles des deux services. Un article que les deux donnent garde l'identité que lui donne Google, avec l'adresse, l'image et le chapeau de Bing. */
export function joinTopic(google, bing) {
  const left = [...bing], out = google.map((a) => {
    const at = left.findIndex((b) => b.link && alike(a.title, b.title) >= 0.9 && together(a, b)), [b] = at < 0 ? [] : left.splice(at, 1);
    const said = b ? known.set(a.link, { ...(readable(b.link) ? { link: b.link, ...(b.key ? { key: b.key } : {}) } : {}), image: b.image, summary: b.summary }) : known.get(a.link, KNOWN_MS);
    return said ? { ...a, ...said, image: a.image ?? said.image ?? null, summary: a.summary || said.summary || '' } : a;
  });
  return [...out, ...left];
}

export const isGoogleLink = (link) => /^https:\/\/news\.google\.com\/(rss\/)?articles\//.test(String(link));
// Ce que la recherche a trouvé (ou pas) pour le lecteur. Le titre, la source et la date viennent de la page qui demande : la
// réponse est rangée sous tout ce qui a servi à la chercher, jamais dans `known` que reprennent les fils de tous les profils.
const found = new Cache(1500);
/** L'adresse directe d'un article donné par Google Actualités ({ link, title, source, date }) ; null si elle reste inconnue. `parse` lit un fil. */
export async function directAddress(article, parse) {
  const said = known.get(article.link, KNOWN_MS);
  if (said?.link) return said.link;
  const key = [article.link, fold(article.title ?? ''), fold(article.source ?? ''), article.date ?? ''].join('\n'), before = found.get(key, KNOWN_MS);
  if (before && (before.link || found.get(key, 3600e3))) return before.link;   // introuvable : cherché de nouveau après une heure
  const french = /[àâçéèêëîïôûùüœ]|\b(le|la|les|des|une|dans|pour|avec)\b/i.test(article.title);
  const near = parse(await fetchText(search(article.title, french, false))).articles.filter((a) => readable(a.link) && together(a, article))
    .map((a) => ({ a, score: alike(article.title, a.title), same: Boolean(article.source) && alike(article.source, a.source) >= 0.5 })).filter((x) => x.score >= 0.75)
    .sort((x, y) => Number(y.same) - Number(x.same) || y.score - x.score)[0];
  found.set(key, { link: near?.a.link ?? null });
  return near?.a.link ?? null;
}
