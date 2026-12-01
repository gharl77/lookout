// Nouvelle version : une fois par jour, la dernière publiée sur GitHub est comparée à celle-ci. Rien n'est envoyé ni installé.
import { fetchJSON, OWN_NAME } from './util.js';

const LATEST = 'https://api.github.com/repos/gharl77/lookout/releases/latest', DAY = 24 * 3600e3;
const numbers = (version) => String(version).replace(/^v/, '').split('.').map(Number);
/** La version `a` est-elle plus récente que `b` ? (« 2026.12.1 » suit « 2026.11.16 ».) */
export function newer(a, b) {
  const x = numbers(a), y = numbers(b);
  if (![...x, ...y].every(Number.isFinite)) return false;
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}
export class Updates {
  #current; #allowed; #found = null; #at = 0;
  /** `allowed()` : l'administrateur veut-il être prévenu ? */
  constructor(current, allowed) { this.#current = current; this.#allowed = allowed; }
  /** Version plus récente, si l'on en connaît une : { version, url }. */
  get available() { return this.#allowed() ? this.#found : null; }
  async check(now = Date.now()) {
    if (!this.#allowed() || now - this.#at < DAY - 3600e3) return this.available;
    this.#at = now;
    try {
      const latest = await fetchJSON(LATEST, { 'User-Agent': OWN_NAME, Accept: 'application/vnd.github+json' }, 10000, false), version = String(latest.tag_name ?? '').replace(/^v/, '');
      this.#found = newer(version, this.#current) && /^https:\/\/github\.com\//.test(String(latest.html_url)) ? { version: version.slice(0, 20), url: latest.html_url } : null;
    } catch { /* GitHub injoignable : on redemandera demain */ }
    return this.available;
  }
  start() {
    setTimeout(() => this.check(), 90e3).unref();
    setInterval(() => this.check(), 6 * 3600e3).unref();
  }
}
