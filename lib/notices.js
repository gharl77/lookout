// Journal des notifications d'un profil : ce qui a été annoncé à ses appareils, et ce que les heures calmes ont tu.
import fs from 'node:fs';
import { readJSON, writeJSON } from './files.js';
import { uuid } from '../public/shared.js';

const KEPT = 200, KEPT_MS = 30 * 864e5;
/** Moment et taille du fichier : ce qui dit qu'il a changé. */
const stampOf = (file) => { try { const { mtimeMs, size } = fs.statSync(file); return `${mtimeMs}|${size}`; } catch { return ''; } };
const text = (value, max) => String(value ?? '').slice(0, max);

export class Notices {
  #fileOf; #known = new Map();

  /** `fileOf(id)` : le fichier d'un profil. */
  constructor(fileOf) { this.#fileOf = fileOf; }

  /** Le journal d'un profil, relu si son fichier a changé depuis (une sauvegarde restaurée, par exemple). */
  #of(id) {
    const file = this.#fileOf(id), stamp = stampOf(file), known = this.#known.get(id);
    if (!known || known.stamp !== stamp) {
      const kept = readJSON(file, { fallback: null });
      this.#known.set(id, { seenAt: Number(kept?.seenAt) || 0, list: (Array.isArray(kept?.list) ? kept.list : []).filter((x) => x && typeof x === 'object' && typeof x.id === 'string'), stamp });
    }
    return this.#known.get(id);
  }
  #save(id) {
    const { seenAt, list } = this.#of(id), file = this.#fileOf(id);
    writeJSON(file, { seenAt, list });
    this.#known.get(id).stamp = stampOf(file);
  }

  /** Note une notification. `outcome` : { devices, delivered, muted, quiet } ; rien n'est perdu si personne ne l'a reçue. */
  add(id, message, { devices = 0, delivered = 0, muted = 0, quiet = false } = {}, now = Date.now()) {
    const all = this.#of(id), article = message.article;
    all.list.unshift({ id: uuid(), at: now, kind: text(message.kind, 20), title: text(message.title, 300), body: text(message.body, 800), url: text(message.url, 2000) || undefined, section: text(message.section, 60) || undefined,
      ...(article && typeof article.id === 'string' ? { article, here: Boolean(message.here) } : {}), devices, delivered, ...(muted ? { muted } : {}), ...(quiet ? { quiet: true } : {}) });
    all.list = all.list.filter((x) => now - x.at < KEPT_MS).slice(0, KEPT);
    this.#save(id);
  }
  list(id) { return this.#of(id); }
  /** Nombre de notifications arrivées depuis la dernière ouverture du journal. */
  unseen(id) { const { seenAt, list } = this.#of(id); return list.filter((x) => x.at > seenAt).length; }
  seen(id, now = Date.now()) { if (!this.unseen(id)) return; this.#of(id).seenAt = now; this.#save(id); }
  remove(id, entry) { const all = this.#of(id), before = all.list.length; all.list = all.list.filter((x) => x.id !== entry); if (all.list.length !== before) this.#save(id); }
  clear(id) { const all = this.#of(id); if (all.list.length) { all.list = []; this.#save(id); } }
  /** Profil supprimé ou remis à neuf : ce qu'on en sait est oublié. */
  forget(id) { this.#known.delete(id); }
}
