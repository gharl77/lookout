// Textes entiers que certains fils donnent avec leurs articles (blogues, Mastodon, Bluesky) : gardés en mémoire seulement, pour
// les lire ici quand la page de l'article ne se laisse pas lire. Les plus anciens cèdent la place.
const MAX_BYTES = 12e6, MAX_TEXT = 80000;
const texts = new Map();
let size = 0;

export function keepText(id, html) {
  const text = String(html).slice(0, MAX_TEXT), before = texts.get(id);
  if (before !== undefined) { size -= before.length; texts.delete(id); }   // remis en dernier : l'ordre de la Map est l'ordre d'ancienneté
  texts.set(id, text);
  size += text.length;
  for (const [old, kept] of texts) { if (size <= MAX_BYTES) break; texts.delete(old); size -= kept.length; }
}
export const textOf = (id) => texts.get(id) ?? null;
