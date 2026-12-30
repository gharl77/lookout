// L'année : les moments marquants de chaque mois. Le journal de la semaine oublie ses sujets après huit jours ; ici, les plus
// couverts de chaque mois sont gardés (« candidats »), et les moments du mois en sont tirés : par Claude, qui les range par
// catégorie et les résume, ou sans lui, selon la couverture seulement. La date d'un moment est celle du premier jour où ses
// médias en ont parlé : elle vient des fils, jamais du modèle.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readJSON, writeJSON } from './files.js';
import { same, merge, kept } from './week.js';
import { dayKey } from './edition.js';

export const CANDIDATES = 200;   // sujets gardés par mois, les plus couverts d'abord
export const OFFERED = 150;      // sujets d'un mois montrés à Claude
const SOURCES = 4;               // médias gardés par sujet
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/, DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** Ce qu'un sujet pèse : le nombre de médias, et surtout le nombre de jours où il est revenu. */
export const weight = (topic) => (topic.count ?? 1) + 2 * (topic.days?.length ?? 1);
const byWeight = (a, b) => weight(b) - weight(a) || (b.date ?? 0) - (a.date ?? 0);
const idOf = (topic) => crypto.createHash('sha256').update(`${topic.first}|${topic.key}`).digest('hex').slice(0, 16);
const sourcesOf = (topics) => [...new Map(topics.flatMap((x) => x.sources).map((s) => [s.name, { name: s.name, link: s.link, title: s.title }])).values()].slice(0, 6);

/** Un moment reçu de l'extérieur (remis par la page, ou lu dans une sauvegarde) : réduit à ce qu'un moment contient, textes bornés et adresses web seulement. */
export function cleanMoment(raw, id = raw?.id) {
  const sources = (Array.isArray(raw?.sources) ? raw.sources : []).filter((s) => /^https?:\/\//i.test(String(s?.link))).slice(0, 6)
    .map((s) => ({ name: String(s.name ?? '').slice(0, 100), link: String(s.link).slice(0, 2000), title: String(s.title ?? '').slice(0, 300) }));
  if (!/^[0-9a-f]{16}$/.test(String(id)) || !DAY.test(String(raw?.date)) || !sources.length || !String(raw.title ?? '').trim()) return null;
  return { id, date: raw.date, category: String(raw.category ?? '').slice(0, 60), title: String(raw.title).trim().slice(0, 160), text: String(raw.text ?? '').slice(0, 400), sources,
    outlets: Math.min(99, Math.max(1, Math.round(Number(raw.outlets)) || 1)), days: Math.min(31, Math.max(1, Math.round(Number(raw.days)) || 1)) };
}

/**
 * Les moments d'un mois sans Claude : dans chaque page du tableau de bord (elle tient lieu de catégorie), les `count` sujets
 * les plus couverts, avec leur titre et leur résumé d'origine.
 */
export function plainMoments(candidates, count, hidden = []) {
  const gone = new Set(hidden), groups = new Map();
  for (const topic of [...candidates].sort(byWeight)) {
    if (gone.has(idOf(topic))) continue;
    const list = groups.get(topic.page) ?? groups.set(topic.page, []).get(topic.page);
    if (list.length < count) list.push({ id: idOf(topic), date: topic.first, category: topic.page, title: topic.title, text: topic.summary ?? '', sources: sourcesOf([topic]), outlets: topic.count ?? 1, days: topic.days?.length ?? 1 });
  }
  return [...groups.values()].flat().sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Les moments choisis par Claude, rattachés à leurs sujets. `picked` : [{ category, title, text, topics: [numéros] }], les numéros
 * comptés de 1 dans `offered`. Un moment sans sujet connu, hors catégorie ou retiré par le lecteur est écarté ; `count` par catégorie.
 */
export function chosenMoments(offered, picked, categories, count, hidden = []) {
  const gone = new Set(hidden), used = new Set(), per = new Map(), moments = [];
  for (const entry of Array.isArray(picked) ? picked : []) {
    const category = categories.find((c) => c === entry?.category);
    const cited = [...new Set((Array.isArray(entry?.topics) ? entry.topics : []).map((n) => offered[Number(n) - 1]).filter(Boolean))];
    const title = typeof entry?.title === 'string' ? entry.title.trim() : '';
    if (!category || !cited.length || !title) continue;
    const first = cited.reduce((a, b) => (a.first <= b.first ? a : b)), id = idOf(first);
    if (gone.has(id) || used.has(id) || (per.get(category) ?? 0) >= count) continue;
    used.add(id);
    per.set(category, (per.get(category) ?? 0) + 1);
    moments.push({ id, date: first.first, category, title: title.slice(0, 160), text: typeof entry.text === 'string' ? entry.text.trim().slice(0, 400) : '', sources: sourcesOf(cited),
      outlets: Math.max(...cited.map((x) => x.count ?? 1)), days: new Set(cited.flatMap((x) => x.days ?? [x.first])).size });
  }
  return moments.sort((a, b) => a.date.localeCompare(b.date));
}

export class YearArchive {
  #dir;
  constructor(dir) { this.#dir = dir; }
  #folder(userID) { return path.join(this.#dir, String(userID).replace(/[^\w-]/g, '')); }
  #file(userID, month) { return path.join(this.#folder(userID), `${month}.json`); }
  #read(userID, month) {
    const data = MONTH.test(month) ? readJSON(this.#file(userID, month), { fallback: null }) : null, ok = data && typeof data === 'object' && !Array.isArray(data);
    return { candidates: ok && Array.isArray(data.candidates) ? data.candidates : [], moments: ok && Array.isArray(data.moments) ? data.moments : [], hidden: ok && Array.isArray(data.hidden) ? data.hidden : [],
      days: ok && Array.isArray(data.days) ? data.days : [], builtAt: ok ? Number(data.builtAt) || null : null, plain: ok ? data.plain !== false : true, final: ok ? Boolean(data.final) : false, model: ok ? data.model ?? null : null,
      // Moments d'une sauvegarde remis dans un mois encore en cours : ils restent, quoi que le mois choisisse ensuite.
      kept: ok && Array.isArray(data.kept) ? data.kept : [] };
  }
  #write(userID, month, data) { fs.mkdirSync(this.#folder(userID), { recursive: true }); writeJSON(this.#file(userID, month), data); }

  /**
   * Ajoute aux candidats du mois de `day` (AAAA-MM-JJ) les sujets d'un relevé : `pages` = [{ name, topics }] (voir collectEdition).
   * Un sujet déjà connu est complété, et ce jour s'ajoute à ceux où il est revenu. Renvoie le nombre de candidats du mois.
   * Un relevé couvre les dernières 24 h : le premier du mois, un sujet dont le dernier article est de la veille appartient au
   * mois d'avant, et y est rangé à la date de la veille.
   */
  record(userID, day, pages) {
    if (!DAY.test(day)) return 0;
    const eve = dayKey(new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8)) - 1)), carried = [], own = [];
    for (const page of pages ?? []) {
      for (const raw of page.topics ?? []) {
        const topic = kept(raw, page.name ?? raw.page);
        if (!topic) continue;
        (eve.slice(0, 7) !== day.slice(0, 7) && topic.date && dayKey(new Date(topic.date)) === eve ? carried : own).push(topic);
      }
    }
    if (carried.length) this.#add(userID, eve, carried);
    return this.#add(userID, day, own);
  }
  #add(userID, day, topics) {
    const month = day.slice(0, 7), data = this.#read(userID, month);
    for (const topic of topics) {
      const known = data.candidates.find((x) => same(x, topic));
      if (known) {
        merge(known, topic);
        delete known.image;
        known.sources = known.sources.slice(0, SOURCES);
        if (!known.days.includes(day)) known.days.push(day);
        if (day < known.first) known.first = day;
      } else { delete topic.image; data.candidates.push({ ...topic, sources: topic.sources.slice(0, SOURCES), first: day, days: [day] }); }
    }
    data.candidates = data.candidates.sort(byWeight).slice(0, CANDIDATES);
    if (!data.days.includes(day)) data.days = [...data.days, day].sort();
    this.#write(userID, month, data);
    return data.candidates.length;
  }

  /** Les candidats d'un mois, les plus couverts d'abord, et ce que le lecteur en a retiré. */
  candidates(userID, month) { const data = this.#read(userID, month); return { candidates: [...data.candidates].sort(byWeight), hidden: data.hidden }; }

  /** Enregistre les moments d'un mois. `plain` : choisis sans Claude ; `final` : le mois est fini, on n'y revient plus seul. */
  setMoments(userID, month, moments, { plain, final = false, model = null, now = Date.now() }) {
    const data = this.#read(userID, month), ids = new Set(moments.map((m) => m.id)), kept = data.kept.filter((m) => !ids.has(m.id) && !data.hidden.includes(m.id));
    this.#write(userID, month, { ...data, moments: kept.length ? [...kept, ...moments].sort((a, b) => String(a.date).localeCompare(String(b.date))) : moments, plain: Boolean(plain), final: Boolean(final), model, builtAt: now });
  }

  /** Arrête un mois tel qu'il est : ses moments restent ceux qu'il a. */
  finalize(userID, month) {
    const data = this.#read(userID, month);
    this.#write(userID, month, { ...data, final: true });
  }

  /** Retire un moment (ou le remet) : un mois refait ne le reprendra pas. Renvoie les moments du mois. */
  hide(userID, month, id, restore = null) {
    const data = this.#read(userID, month);
    if (restore && typeof restore === 'object' && restore.id === id) {
      data.hidden = data.hidden.filter((x) => x !== id);
      if (!data.moments.some((x) => x.id === id)) data.moments = [...data.moments, restore].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    } else {
      if (!data.moments.some((x) => x.id === id)) return data.moments;
      data.moments = data.moments.filter((x) => x.id !== id);
      data.hidden = [...new Set([...data.hidden, id])].slice(-500);
    }
    this.#write(userID, month, data);
    return data.moments;
  }

  /** L'état d'un mois, sans ses candidats : { month, moments, days, builtAt, plain, final, candidates: nombre }. */
  month(userID, month) {
    const data = this.#read(userID, month);
    return { month, moments: data.moments, days: data.days.length, builtAt: data.builtAt, plain: data.plain, final: data.final, candidates: data.candidates.length };
  }

  /** Mois notés, du plus ancien au plus récent. */
  months(userID) {
    try { return fs.readdirSync(this.#folder(userID)).map((name) => name.replace(/\.json$/, '')).filter((name) => MONTH.test(name)).sort(); } catch { return []; }
  }

  /** Pour la sauvegarde complète : les moments de chaque mois. Les candidats n'y sont pas : ils ne servent qu'à refaire un mois. */
  export(userID) {
    return Object.fromEntries(this.months(userID).map((month) => { const d = this.#read(userID, month); return [month, { moments: d.moments, hidden: d.hidden, days: d.days, builtAt: d.builtAt, plain: d.plain, model: d.model }]; }));
  }

  /**
   * Restauration : les mois de la sauvegarde absents du disque y reviennent, arrêtés (sans candidats, ils ne se refont pas) ;
   * un mois déjà là reste tel quel. Le mois en cours (`current`, AAAA-MM) n'est pas arrêté : il continue de se remplir, et garde
   * les moments de la sauvegarde. Renvoie le nombre de mois remis.
   */
  restore(userID, data, current = '') {
    let done = 0;
    for (const [month, saved] of Object.entries(data && typeof data === 'object' && !Array.isArray(data) ? data : {}).slice(0, 600)) {
      if (!MONTH.test(month) || !saved || typeof saved !== 'object' || fs.existsSync(this.#file(userID, month))) continue;
      const moments = (Array.isArray(saved.moments) ? saved.moments : []).slice(0, 200).map((m) => cleanMoment(m)).filter(Boolean);
      this.#write(userID, month, { candidates: [], moments, hidden: (Array.isArray(saved.hidden) ? saved.hidden : []).filter((x) => /^[0-9a-f]{16}$/.test(String(x))).slice(-500),
        days: (Array.isArray(saved.days) ? saved.days : []).filter((x) => DAY.test(String(x))).slice(0, 31), builtAt: Number(saved.builtAt) || null, plain: saved.plain !== false, final: month < current || !current, kept: month < current || !current ? [] : moments, model: typeof saved.model === 'string' ? saved.model.slice(0, 60) : null });
      done++;
    }
    return done;
  }

  /** Profil supprimé : son archive aussi. */
  forget(userID) { fs.rmSync(this.#folder(userID), { recursive: true, force: true }); }
}
