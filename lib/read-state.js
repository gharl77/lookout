// Articles lus d'un profil. Un article reste lu tant qu'il figure dans un fil : chaque fois qu'une section le montre,
// la date où on l'a vu est rafraîchie, et seuls les articles disparus des fils depuis longtemps sont oubliés.

const DAY = 86400e3;
export const dayNumber = (now = Date.now()) => Math.floor(now / DAY);
const KEEP_DAYS = 45;         // un article absent de tous les fils depuis ce temps peut être oublié
const PRUNE_ABOVE = 5000;     // en dessous, rien n'est oublié : la place ne manque pas
const MAX = 40000;            // plafond absolu
const LEGACY_DAYS = 60;       // identifiants de l'ancien format gardés le temps que leurs articles reviennent une fois
const LOG_SIZE = 4000;

export class ReadState {
  #read; #legacy; #legacySince; #revision; #log = []; dirty = false;

  /** `saved` : { read: { identifiant: jour }, legacy, legacySince }, ou la liste d'identifiants des versions précédentes. */
  constructor(saved = null) {
    const list = Array.isArray(saved) ? saved : Array.isArray(saved?.legacy) ? saved.legacy : [];
    const read = saved && !Array.isArray(saved) && saved.read && typeof saved.read === 'object' ? Object.entries(saved.read) : [];
    this.#read = new Map(read.filter(([, day]) => Number.isFinite(day)));
    this.#legacy = new Set(list.filter((id) => typeof id === 'string'));
    this.#legacySince = Number(saved?.legacySince) || dayNumber();
    if (dayNumber() - this.#legacySince > LEGACY_DAYS) this.#legacy.clear();
    if (Array.isArray(saved)) this.dirty = true;
    // Le compteur part de l'heure : après un redémarrage, les appareils voient que leur repère ne vaut plus.
    this.#revision = Date.now();
  }

  get size() { return this.#read.size; }
  get revision() { return this.#revision; }
  has(id) { return this.#read.has(id); }
  ids() { return [...this.#read.keys()]; }

  /** Marque un article comme lu ou non lu. */
  set(id, read, day = dayNumber()) {
    if (typeof id !== 'string' || !id || id.length > 300 || this.#read.has(id) === read) return;
    if (read) this.#read.set(id, day); else this.#read.delete(id);
    this.dirty = true;
    this.#log.push([++this.#revision, id, read ? 1 : 0]);
    if (this.#log.length > LOG_SIZE) this.#log.splice(0, this.#log.length - LOG_SIZE);
  }

  /**
   * Cet article est-il lu, sous son identifiant ou sous son adresse (`key`, voir lib/feeds.js) ? Rafraîchit la date où on
   * l'a vu, et reprend au passage ce qu'on savait de lui sous l'ancien identifiant (`article.legacy`). `touch` faux :
   * simple consultation, rien n'est noté.
   */
  flag(article, day = dayNumber(), touch = true) {
    const names = article.key && article.key !== article.id ? [article.id, article.key] : [article.id];
    if (!touch) return names.some((name) => this.#read.has(name)) || this.#legacy.has(article.legacy);
    if (this.#legacy.size && this.#legacy.delete(article.legacy)) {
      this.dirty = true;
      for (const name of names) if (!this.#read.has(name)) this.#read.set(name, day);
    }
    let read = false;
    for (const name of names) {
      const seen = this.#read.get(name);
      if (seen === undefined) continue;
      read = true;
      if (seen < day) { this.#read.set(name, day); this.dirty = true; }
    }
    return read;
  }

  /** Changements faits depuis ce repère, ou null s'il est trop ancien pour qu'on les connaisse tous. */
  changesSince(revision) {
    const from = Number(revision);
    if (from === this.#revision) return [];
    const first = this.#log[0]?.[0];
    if (!Number.isFinite(from) || from > this.#revision || first === undefined || from < first - 1) return null;
    return this.#log.filter(([n]) => n > from).map(([, id, read]) => [id, read]);
  }

  /** Oublie les articles sortis des fils depuis longtemps. */
  prune(day = dayNumber()) {
    if (this.#read.size <= PRUNE_ABOVE) return;
    for (const [id, seen] of this.#read) if (day - seen > KEEP_DAYS) this.#read.delete(id);
    if (this.#read.size <= MAX) return;
    const oldest = [...this.#read].sort((a, b) => a[1] - b[1]).slice(0, this.#read.size - Math.round(MAX * 0.75));
    for (const [id] of oldest) this.#read.delete(id);
  }

  toJSON() {
    return { version: 2, read: Object.fromEntries(this.#read), ...(this.#legacy.size ? { legacy: [...this.#legacy], legacySince: this.#legacySince } : {}) };
  }
}
