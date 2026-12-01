// Durée habituelle d'un trajet, apprise au fil des jours : sert à dire qu'il est plus long que d'habitude quand le service
// ne le sait pas lui-même. Gardée sur disque, sans aucune adresse : seulement l'identifiant du trajet, l'heure et la durée.
import { readJSON, writeJSON } from './files.js';

const DAY = 24 * 3600e3, KEPT = 45 * DAY, EVERY = 8 * 60e3, MAX = 4000, NEAR = 45, ENOUGH = 4;
const minutesOf = (ms) => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes(); };
const dayOf = (ms) => new Date(ms).toDateString();

export class Usual {
  #file; #routes; #dirty = false;
  constructor(file) { this.#file = file; this.#routes = new Map(Object.entries(readJSON(file, { fallback: {} }) ?? {})); }
  /** Retient une durée observée (en secondes), au plus une fois toutes les huit minutes : il en faut plusieurs semaines. */
  note(key, duration, now = Date.now()) {
    const list = (this.#routes.get(key) ?? []).filter(([at]) => now - at < KEPT), last = list.at(-1)?.[0] ?? 0;
    if (now >= last && now - last < EVERY) return;
    list.push([Math.round(now), Math.round(duration)]);
    this.#routes.set(key, list.slice(-MAX));
    this.#dirty = true;
  }
  /** Durée habituelle autour de cette heure : la médiane des jours précédents, ou null tant qu'on n'en sait pas assez. */
  of(key, now = Date.now()) {
    const at = minutesOf(now), byDay = new Map();
    for (const [time, duration] of this.#routes.get(key) ?? []) {
      if (dayOf(time) === dayOf(now) || now - time > KEPT || Math.abs(minutesOf(time) - at) > NEAR) continue;
      byDay.set(dayOf(time), [...(byDay.get(dayOf(time)) ?? []), duration]);
    }
    const median = (list) => { const sorted = [...list].sort((a, b) => a - b); return sorted[Math.floor(sorted.length / 2)]; };
    return byDay.size >= ENOUGH ? median([...byDay.values()].map(median)) : null;
  }
  flush() {
    if (!this.#dirty) return;
    this.#dirty = false;
    // Un trajet qu'on n'observe plus (retiré, ou sans alerte) finit par être oublié.
    const latest = Math.max(0, ...[...this.#routes.values()].map((list) => list.at(-1)?.[0] ?? 0));
    for (const [key, list] of this.#routes) if (latest - (list.at(-1)?.[0] ?? 0) >= KEPT) this.#routes.delete(key);
    writeJSON(this.#file, Object.fromEntries(this.#routes));
  }
}
