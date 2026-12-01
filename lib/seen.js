// Quand Lookout a-t-il reçu chaque article pour la première fois ? C'est ce moment, et non la date de publication, qui
// dit si un article est nouveau depuis une visite : un fil publie souvent en retard, et les sources ne sont interrogées
// qu'à intervalle. Commun à tous les profils : rien ici ne dit qui a vu quoi.
import { readJSON, writeJSON } from './files.js';

const HOUR = 3600e3, DAY = 24 * HOUR;
const KNOWN = 36 * HOUR;       // une source muette depuis plus longtemps est reprise comme une source neuve
const FRESH = 2 * DAY;         // un article plus vieux qui refait surface n'est pas une nouveauté
const KEEP_ARTICLES = 10, KEEP_SOURCES = 30;   // jours

export class Seen {
  #file; #sources; #articles; #dirty = false;

  constructor(file) {
    this.#file = file;
    const saved = readJSON(file, { fallback: {} }) ?? {};
    this.#sources = new Map(Object.entries(saved.sources ?? {}));     // adresse -> dernière réponse
    this.#articles = new Map(Object.entries(saved.articles ?? {}));   // identifiant -> [première fois, dernier jour]
  }

  /**
   * Note les articles qu'une source vient de donner, et inscrit sur chacun le moment où il a été reçu (`seen`).
   * Une source interrogée pour la première fois ne rend pas tous ses articles nouveaux : leur date de publication compte.
   */
  note(source, articles, now = Date.now()) {
    const known = now - (this.#sources.get(source) ?? 0) < KNOWN, day = Math.floor(now / DAY);
    this.#sources.set(source, now);
    this.#dirty = true;
    for (const article of articles) {
      const entry = this.#articles.get(article.id);
      if (entry) { entry[1] = day; article.seen = entry[0]; } else {
        const published = article.date ? Math.min(article.date, now) : null;
        article.seen = published !== null && now - published > FRESH ? published : known ? now : published ?? 0;
        this.#articles.set(article.id, [article.seen, day]);
      }
      // Daté de quelques heures dans le futur : le fil se trompe de fuseau. Le moment où on l'a reçu est plus juste, et
      // l'article ne reste pas en tête jusque-là. Une date plus lointaine annonce un événement : elle est gardée.
      if (article.date > now + 5 * 60e3 && article.date < now + 15 * HOUR) article.date = article.seen || now;
    }
    return articles;
  }

  /** Écrit ce qui a changé, en oubliant ce qui n'est plus dans aucun fil. */
  flush(now = Date.now()) {
    if (!this.#dirty) return;
    this.#dirty = false;
    const day = Math.floor(now / DAY);
    for (const [id, [, last]] of this.#articles) if (day - last > KEEP_ARTICLES) this.#articles.delete(id);
    for (const [source, last] of this.#sources) if (now - last > KEEP_SOURCES * DAY) this.#sources.delete(source);
    writeJSON(this.#file, { sources: Object.fromEntries(this.#sources), articles: Object.fromEntries(this.#articles) });
  }
}
