// Textes entiers que certains fils donnent avec leurs articles (blogues, Mastodon, Bluesky) : gardés en mémoire seulement, pour
// les lire ici quand la page de l'article ne se laisse pas lire. Les plus anciens cèdent la place.
const MAX_BYTES = 12e6, MAX_TEXT = 80000;
const texts = new Map();
let size = 0;

// Un texte est rangé sous le fil qui l'a donné : un fil quelconque ne peut pas remplacer celui d'un article d'un autre média
// (même adresse, donc même identifiant) pour un profil qui ne le suit pas.
const keyOf = (source, id) => `${source}\n${id}`;
export function keepText(id, html, source = '') {
  const key = keyOf(source, id), text = String(html).slice(0, MAX_TEXT), before = texts.get(key);
  if (before !== undefined) { size -= before.length; texts.delete(key); }   // remis en dernier : l'ordre de la Map est l'ordre d'ancienneté
  texts.set(key, text);
  size += text.length;
  for (const [old, kept] of texts) { if (size <= MAX_BYTES) break; texts.delete(old); size -= kept.length; }
}
/** Le texte d'un article donné par l'un de ces fils (leurs adresses), sinon null. */
export function textOf(id, sources) {
  for (const source of sources) { const text = texts.get(keyOf(source, id)); if (text !== undefined) return text; }
  return null;
}
