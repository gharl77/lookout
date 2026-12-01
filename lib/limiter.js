// Freine les essais répétés : au-delà d'un nombre d'essais par clé, la clé est mise en attente.
export class Limiter {
  #entries = new Map(); #window; #lock; #max;
  constructor({ window = 10 * 60e3, lock = 5 * 60e3, max = 5000 } = {}) { this.#window = window; this.#lock = lock; this.#max = max; }

  /**
   * Compte un essai sur chaque clé ([nom, limite]) et dit s'il peut avoir lieu. L'essai est compté d'avance : des essais
   * envoyés tous en même temps ne passent donc pas sous la limite.
   */
  take(keys, now = Date.now()) {
    if (keys.some(([key]) => (this.#entries.get(key)?.until ?? 0) > now)) return false;
    for (const [key, limit] of keys) {
      let entry = this.#entries.get(key);
      if (!entry || now - entry.first > this.#window) entry = { count: 0, first: now, until: 0 };
      entry.count++;
      if (entry.count >= limit) entry.until = now + this.#lock;
      this.#entries.delete(key);          // réinsérée en dernier : l'ordre de la Map est l'ordre d'ancienneté
      this.#entries.set(key, entry);
    }
    if (this.#entries.size > this.#max) this.#prune(now);
    return true;
  }
  /** Essai réussi : le compte de ces clés repart de zéro. */
  clear(keys) { for (const [key] of keys) this.#entries.delete(key); }

  get size() { return this.#entries.size; }
  #prune(now) {
    for (const [key, entry] of this.#entries) if (entry.until < now && now - entry.first > this.#window) this.#entries.delete(key);
    for (const key of this.#entries.keys()) { if (this.#entries.size <= this.#max) break; this.#entries.delete(key); }
  }
}
