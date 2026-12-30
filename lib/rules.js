// Règles automatiques : quand un article qui arrive dans un fil contient certains mots, Lookout le garde « à lire plus tard »
// (avec une étiquette), le marque comme lu, ou envoie une notification. Une règle ne prend que les articles reçus après sa
// création, et chacun une seule fois : les passages se suivent sans se chevaucher (voir `ruleMatches`). Un article retiré de
// « À lire plus tard » n'y revient donc pas.
import { keywordFinder, articleFilter, articleSection } from '../public/shared.js';

/** Règles d'un profil qui font quelque chose. */
export const activeRules = (general) => (Array.isArray(general?.rules) ? general.rules : []).filter((r) => r.enabled !== false && (r.keep || r.read || r.notify) && keywordFinder(r.words));

/** Sections d'un profil que ces règles regardent. */
export const ruledSections = (config, rules) => config.sections.filter((s) => s.enabled && articleSection(s) && rules.some((r) => !r.section || r.section === s.id));

/** Durée de la mémoire des passages : au-delà, un article qui reparaît dans un fil est trop vieux pour être pris. */
export const RULE_MEMORY_MS = 24 * 3600e3;

/**
 * Articles d'une section que les règles prennent : [{ rule, article, word }]. Seuls comptent ceux que Lookout a reçus entre
 * `since` (exclu) et `until` (inclus), après la création de la règle, et que la carte afficherait (mots masqués, âge).
 * `known` (voir `rememberArticles`) : les articles déjà passés devant les règles de cette section. Avec elle, un article qui
 * n'y est pas est pris même reçu avant `since` — une autre copie du même fil (autre profil, autre langue) a pu le recevoir
 * d'abord, et cette section ne le montrer qu'ensuite.
 */
export function ruleMatches(rules, section, articles, general, since, until, known = null) {
  const out = [], shown = articleFilter(section.feed, general);
  for (const rule of rules) {
    if (rule.section && rule.section !== section.id) continue;
    const find = keywordFinder(rule.words), created = Number(rule.created) || 0, from = Math.max(since, created);
    for (const article of articles) {
      const at = Number(article.seen) || 0;
      if (known ? known.has(article.id) || at <= created || at <= since - RULE_MEMORY_MS : at <= from || at > until) continue;
      // Un article sans adresse web (ou avec une adresse douteuse) n'est pris que s'il est une infolettre, qui se lit dans Lookout.
      if (article.audio || !(article.letter || /^https?:\/\//i.test(String(article.link))) || !shown(article)) continue;
      const word = find(article);
      if (word !== null) out.push({ rule, article, word });
    }
  }
  return out;
}

/** La mémoire des passages d'une section, après celui-ci : Map(identifiant → premier passage), sans ce qui a plus d'un jour. */
export function rememberArticles(known, articles, now) {
  const next = new Map([...(known ?? [])].filter(([, at]) => at > now - RULE_MEMORY_MS));
  for (const article of articles) if (!next.has(article.id)) next.set(article.id, now);
  return next;
}

/**
 * Ce qu'il faut faire des articles pris, sans doublon : { keep: [{ article, labels }], read: [articles], notify: [{ rule, article, word }] }.
 * Un article pris par deux règles est gardé une fois, avec les étiquettes des deux.
 */
export function ruleActions(taken) {
  const keep = new Map(), read = new Map(), notify = new Map();
  for (const { rule, article, word } of taken) {
    if (rule.keep && /^https?:\/\//i.test(String(article.link))) {   // une infolettre n'a pas d'adresse à garder
      const entry = keep.get(article.id) ?? { article, labels: [] };
      if (rule.label && !entry.labels.includes(rule.label)) entry.labels.push(rule.label);
      keep.set(article.id, entry);
    }
    if (rule.read) read.set(article.id, article);
    if (rule.notify && !notify.has(article.id)) notify.set(article.id, { rule, article, word });
  }
  return { keep: [...keep.values()], read: [...read.values()], notify: [...notify.values()] };
}
