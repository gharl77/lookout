// --- Repères « Nouveau depuis votre dernière visite » : un par page, sur cet appareil ---
// Un article est nouveau sur une page s'il est arrivé après votre départ précédent de cette page. Pendant qu'on regarde
// la page, son repère ne bouge pas ; une fois la page quittée (une autre page, une autre app, Lookout fermé), il avance au
// moment du départ quand l'absence a duré dix minutes. Un aller-retour rapide n'efface donc pas les « Nouveau » qu'on
// lisait, et une page qu'on n'a pas ouverte garde les siens, même si l'on est revenu dans Lookout entre-temps.

export const AWAY = 10 * 60e3;

const moment = (value) => (Number.isFinite(value) && value > 0 ? value : 0);

/**
 * Repères gardés sur l'appareil : `{ base, pages: { id: { since, left } } }`. `since` : le repère de la page ; `left` : son
 * dernier départ ; `base` : le repère des pages pas encore vues ici. Sans rien de lisible, on reprend l'ancien repère unique
 * (`legacy`, d'une version précédente) pour toutes les pages, sinon on part de maintenant.
 */
export function readMarks(stored, legacy = {}, now = Date.now()) {
  try {
    const value = JSON.parse(stored);
    if (moment(value?.base) && value.pages && typeof value.pages === 'object' && !Array.isArray(value.pages)) {
      const pages = {};
      for (const [id, entry] of Object.entries(value.pages)) if (moment(entry?.since)) pages[id] = { since: entry.since, left: moment(entry.left) };
      return { base: value.base, pages };
    }
  } catch { /* illisible : on repart de l'ancien repère */ }
  const base = moment(Number(legacy.newSince)) || now, leftAt = moment(Number(legacy.leftAt));
  // La page affichée au départ reprend l'heure de ce départ, comme le faisait l'ancien repère au retour.
  return { base, pages: legacy.page && leftAt ? { [legacy.page]: { since: base, left: leftAt } } : {} };
}

const entryOf = (marks, page) => marks.pages[page] ?? { since: marks.base, left: 0 };
const away = (entry, now) => entry.left > entry.since && now - entry.left >= AWAY;

/** Repère en vigueur pour une page : celui de la visite en cours si on la regarde, sinon son départ s'il date de dix minutes. */
export function sinceFor(marks, page, now, viewing) {
  const entry = entryOf(marks, page);
  return !viewing && away(entry, now) ? entry.left : entry.since;
}

/** On arrive sur une page : son repère avance à son départ précédent si l'absence a duré. Vrai s'il a bougé. */
export function arrive(marks, page, now) {
  const entry = entryOf(marks, page), moved = away(entry, now);
  marks.pages[page] = { since: moved ? entry.left : entry.since, left: entry.left };
  return moved;
}

/** On quitte une page : une autre page, ou Lookout caché ou fermé. */
export function leave(marks, page, now) {
  marks.pages[page] = { since: entryOf(marks, page).since, left: now };
}

/** Oublie les pages qui n'existent plus. */
export function prune(marks, ids) {
  for (const id of Object.keys(marks.pages)) if (!ids.includes(id)) delete marks.pages[id];
  return marks;
}
