// Semaine en revue : les fils ne gardent qu'environ une journée d'articles. Un journal note donc, plusieurs fois par jour, les
// sujets du moment (ceux du résumé du jour, sans appel au modèle), pour qu'en fin de semaine on puisse en retenir les plus marquants.
import fs from 'node:fs';
import path from 'node:path';
import { readJSON, writeJSON } from './files.js';
import { fold } from '../public/shared.js';

const DAYS_KEPT = 8;   // une semaine, plus le jour en cours
const PER_DAY = 60;    // sujets gardés par jour, les plus couverts d'abord
const SOURCES = 10;    // médias gardés par sujet

/** Deux sujets parlent-ils du même événement ? Un lien en commun, ou le même titre. */
export function same(a, b) {
  if (a.key && a.key === b.key) return true;
  const links = new Set(a.sources.map((s) => s.link));
  return b.sources.some((s) => links.has(s.link));
}
/** Réunit `extra` dans `topic` : médias réunis, le résumé le plus long, la couverture la plus large vue. */
export function merge(topic, extra) {
  const sources = new Map(topic.sources.map((s) => [s.link, s]));
  for (const s of extra.sources) if (!sources.has(s.link)) sources.set(s.link, s);
  topic.sources = [...sources.values()].slice(0, SOURCES);
  topic.count = Math.max(topic.count, extra.count, topic.sources.length);
  if ((extra.summary ?? '').length > (topic.summary ?? '').length) topic.summary = extra.summary;
  topic.image ??= extra.image ?? null;
  topic.date = Math.max(topic.date ?? 0, extra.date ?? 0) || null;
}
/** Un sujet tel que le journal le garde, réduit à ce qui servira (textes bornés, adresses web seulement). */
export function kept(topic, page) {
  const sources = (Array.isArray(topic.sources) ? topic.sources : []).filter((s) => /^https?:\/\//i.test(String(s?.link)))
    .map((s) => ({ name: String(s.name ?? '').slice(0, 100), link: String(s.link).slice(0, 2000), title: String(s.title ?? '').slice(0, 300) })).slice(0, SOURCES);
  if (!sources.length) return null;
  const title = String(topic.title ?? '').slice(0, 300);
  return { key: fold(title), title, summary: String(topic.summary ?? '').slice(0, 240), page: String(page ?? '').slice(0, 60), section: String(topic.section ?? '').slice(0, 80),
    image: /^https?:\/\//i.test(String(topic.image)) ? String(topic.image).slice(0, 2000) : null, date: Number(topic.date) || null, count: sources.length, sources };
}

export class WeekJournal {
  #dir;
  constructor(dir) { this.#dir = dir; }
  #file(userID) { return path.join(this.#dir, `${String(userID).replace(/[^\w-]/g, '')}.json`); }
  #read(userID) { const data = readJSON(this.#file(userID), { fallback: {} }); return data && typeof data === 'object' && !Array.isArray(data) ? data : {}; }

  /**
   * Ajoute au jour `day` (AAAA-MM-JJ) les sujets d'une édition : `pages` = [{ name, topics }] (voir collectEdition).
   * Un sujet déjà noté ce jour-là est complété plutôt que doublé. Les jours de plus d'une semaine sont oubliés.
   */
  record(userID, day, pages) {
    const data = this.#read(userID), list = data[day] ?? [];
    for (const page of pages ?? []) {
      for (const raw of page.topics ?? []) {
        const topic = kept(raw, page.name);
        if (!topic) continue;
        const known = list.find((x) => same(x, topic));
        known ? merge(known, topic) : list.push(topic);
      }
    }
    data[day] = list.sort((a, b) => b.count - a.count || (b.date ?? 0) - (a.date ?? 0)).slice(0, PER_DAY);
    for (const old of Object.keys(data).sort().slice(0, -DAYS_KEPT)) delete data[old];
    fs.mkdirSync(this.#dir, { recursive: true });
    writeJSON(this.#file(userID), data);
    return data[day].length;
  }

  /**
   * Les sujets des sept jours qui finissent à `day` (inclus), réunis d'un jour à l'autre, groupés par page dans l'ordre
   * `pageOrder` (noms) : [{ name, topics }]. Chaque sujet porte `days`, le nombre de jours où il est revenu.
   */
  week(userID, day, { pageOrder = [], perPage = 30 } = {}) {
    const data = this.#read(userID), end = new Date(`${day}T12:00:00`), all = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(end);
      d.setDate(end.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      for (const raw of data[key] ?? []) {
        const topic = { ...raw, sources: [...raw.sources], days: 1 }, known = all.find((x) => same(x, topic));
        if (known) { merge(known, topic); known.days++; } else all.push(topic);
      }
    }
    const byPage = new Map();
    for (const topic of all) { if (!byPage.has(topic.page)) byPage.set(topic.page, []); byPage.get(topic.page).push(topic); }
    const names = [...pageOrder.filter((n) => byPage.has(n)), ...[...byPage.keys()].filter((n) => !pageOrder.includes(n))];
    // Les plus couverts, puis ceux qui ont duré : une nouvelle reprise trois jours de suite compte plus qu'un fait divers.
    return names.map((name) => ({ name, topics: byPage.get(name).sort((a, b) => b.count + b.days - (a.count + a.days) || (b.date ?? 0) - (a.date ?? 0)).slice(0, perPage) }));
  }

  /** Tout ce que le journal tient encore : { jour: [sujets] }. L'archive de l'année s'en sert à son premier relevé. */
  all(userID) { return this.#read(userID); }

  /** Jours notés (pour savoir depuis quand le journal tient). */
  days(userID) { return Object.keys(this.#read(userID)).sort(); }

  /** Profil supprimé : son journal aussi. */
  forget(userID) { fs.rmSync(this.#file(userID), { force: true }); }
}
