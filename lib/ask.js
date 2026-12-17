// « Demander à Lookout » : choisit, parmi les articles de la personne, ceux qui touchent la question, avant d'en parler à Claude.
import { fold } from '../public/shared.js';

// Mots trop courants pour départager les articles (français et anglais).
const EMPTY = new Set(('les des une est pour que qui dans sur avec par pas plus son ses aux ont été etre être cette ces tout tous fait faire quoi quel quelle quels quelles '
  + 'comment pourquoi quand combien qu est-ce passe passé passée semaine aujourd hui hier dernier derniere dernière nouvelles nouvelle '
  + 'the and for are was were with what which who why how when this that these those about from have has had did does news week today yesterday latest').split(/\s+/));
const DAY = 24 * 3600e3;

/** Mots qui comptent dans un texte, ramenés à l'essentiel (sans accents ni majuscules), sans les mots trop courants. */
export const termsOf = (text) => [...new Set(fold(String(text ?? '')).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !EMPTY.has(w)))];

/**
 * Les articles les plus proches de la question : un mot du titre compte double, un article récent un peu plus.
 * Un mot de la question peut n'être que le début d'un mot de l'article (« élection » trouve « élections »).
 * Renvoie au plus `limit` articles, sans doublon d'adresse ; aucun si la question n'a pas de mot utile.
 */
export function relevantArticles(question, articles, { limit = 60, now = Date.now() } = {}) {
  const wanted = termsOf(question);
  if (!wanted.length) return [];
  const scored = [], seen = new Set();
  for (const a of articles) {
    const key = a.link ?? `${a.source}|${a.title}`;
    if (seen.has(key)) continue;
    // Un article traduit se trouve aussi par ses mots d'origine.
    const title = termsOf(`${a.title} ${a.original?.title ?? ''}`), body = termsOf(`${a.summary ?? ''} ${a.original?.summary ?? ''}`);
    const hits = (words) => wanted.filter((w) => words.some((x) => x.startsWith(w) || (w.length > 5 && w.startsWith(x) && x.length > 4))).length;
    const score = hits(title) * 2 + hits(body);
    if (!score) continue;
    seen.add(key);
    const age = a.date ? Math.max(0, now - a.date) / DAY : 7;
    scored.push({ a, score: score + Math.max(0, 1 - age / 7) });
  }
  return scored.sort((x, y) => y.score - x.score || (y.a.date ?? 0) - (x.a.date ?? 0)).slice(0, limit).map((x) => x.a);
}
