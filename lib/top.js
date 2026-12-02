// « L'essentiel » : les nouvelles dont le plus de médias parlent, tirées de toutes les sections de fils d'un profil. Aucun service
// n'est consulté : les titres déjà reçus sont regroupés par événement (voir topicClusters), puis comptés.
import { UserError } from './util.js';
import { articleFilter, articleAddress, topicClusters, topicWords, outletsOf, outletOf } from '../public/shared.js';

const MAX_STORIES = 60, MAX_OTHERS = 6, HALF_LIFE = 12 * 3600e3;
// Les rabais sont dans tous les sites à la fois, sans être une nouvelle.
const SHOPPING = /\b(cyber ?monday|black ?friday|vendredi fou|promo codes?|codes? promos?|coupons?|deals?|bons? plans?|soldes|rabais|aubaines?|on sale)\b/i;

/** Sections dont L'essentiel est tiré : les fils affichés, sans les chaînes YouTube ni celles qu'on a mises à part. */
export const topSections = (config, options) => config.sections.filter((s) => s.enabled && s.kind === 'feed' && !s.feed.youtube && s.feed.sources.some((x) => x.enabled) && !options.exclude.includes(s.id));

/** L'article qui dit le mieux de quoi il s'agit : celui dont le titre ressemble le plus aux autres ; à peu près égal, un qui a une image. */
function representative(members) {
  const words = members.map((a) => topicWords(a.title));
  const likeness = words.map((mine, i) => words.reduce((n, other, j) => { if (i === j) return n; let same = 0; for (const w of mine) if (other.has(w)) same++; return n + same / Math.max(4, mine.size); }, 0));
  const best = Math.max(...likeness), close = members.filter((a, i) => likeness[i] >= best * 0.85);
  return close.sort((a, b) => Number(Boolean(b.image)) - Number(Boolean(a.image)) || (b.date ?? 0) - (a.date ?? 0))[0];
}

/**
 * Classe les nouvelles d'une liste d'articles : [article, avec `story` (médias, articles, premier et dernier moment), `others` (un par
 * autre média) et `members` (tous)]. Un sujet compte selon son nombre de médias, qui pèse deux fois moins douze heures après son
 * dernier article. `min` : nombre de médias qu'il faut.
 */
export function rankStories(articles, { min = 2, now = Date.now() } = {}) {
  const topics = topicClusters(articles), groups = new Map();
  for (const a of articles) {
    const topic = topics.get(a.id);
    if (topic === undefined) continue;
    if (!groups.has(topic)) groups.set(topic, []);
    groups.get(topic).push(a);
  }
  const stories = [];
  for (const members of groups.values()) {
    const outlets = outletsOf(members);
    if (outlets < min || members.filter((a) => SHOPPING.test(a.title)).length * 2 >= members.length) continue;
    const main = representative(members), others = new Map(), dates = members.map((a) => a.date ?? a.seen ?? now);
    for (const a of [...members].sort((x, y) => (y.date ?? 0) - (x.date ?? 0))) if (a !== main && a.link && outletOf(a) !== outletOf(main) && !others.has(outletOf(a))) others.set(outletOf(a), a);
    const last = Math.max(...dates);
    stories.push({ score: outlets * 0.5 ** (Math.max(0, now - last) / HALF_LIFE), article: { ...main,
      // Nouvelle depuis qu'on en a reçu le premier article : un média de plus n'en fait pas une autre.
      seen: Math.min(...members.map((a) => a.seen ?? a.date ?? now)),
      story: { outlets, articles: members.length, first: Math.min(...dates), last },
      others: [...others.values()].slice(0, MAX_OTHERS).map(({ id, key, title, link, source, date }) => ({ id, key, title, link, source, date })),
      members: members.map(({ id, key }) => ({ id, key })) } });
  }
  return stories.sort((a, b) => b.score - a.score || b.article.story.last - a.article.story.last).slice(0, MAX_STORIES).map((x) => x.article);
}

/** Nouvelles d'une section « L'essentiel ». `load(section)` : données d'une section de fils, par le cache habituel. */
export async function fetchTop(options, config, load, now = Date.now()) {
  const sections = topSections(config, options);
  if (!sections.length) throw new UserError('L’essentiel est tiré de vos fils : ajoutez d’abord une section de fils');
  const known = new Map();
  const payloads = await Promise.all(sections.map((s) => Promise.resolve(load(s)).catch(() => null)));
  sections.forEach((s, i) => {
    const keep = articleFilter({ ...s.feed, maxAgeHours: options.hours }, config.general, now);
    for (const a of payloads[i]?.articles ?? []) {
      if (a.audio || !a.link || !a.date || !keep(a)) continue;
      const address = articleAddress(a.link) ?? a.id;
      if (!known.has(address)) known.set(address, a);
    }
  });
  const articles = rankStories([...known.values()], { min: options.min, now });
  return { articles, looked: { sections: sections.length, articles: known.size }, sourceErrors: {} };
}
