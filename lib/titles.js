// Titres et résumés des articles écrits dans une autre langue que celle du profil, traduits par Claude. La langue est
// reconnue ici, sans frais : seuls les articles d'une autre langue partent chez Claude. Chaque traduction est gardée
// quelques jours, pour n'être payée qu'une fois, quels que soient le nombre de chargements et de profils.
import crypto from 'node:crypto';
import { readJSON, writeJSON } from './files.js';

const DAY = 24 * 3600e3;
const KEPT_MS = 10 * DAY;      // une traduction qui n'a plus servi est oubliée
const KEPT_MAX = 20000;
const PAUSE_MS = 10 * 60e3;    // après un échec (clé refusée, limite atteinte), on laisse passer un moment
const BATCH = 30, BATCHES = 4; // articles par appel, et appels lancés par demande
const SPLITS = 5;              // appels d'un paquet qui échoue encore partout avant d'y renoncer
const SUMMARY = 500;           // du résumé, ce qu'une carte peut montrer
export const LANGUAGES = ['fr', 'en', 'es', 'de', 'it', 'pt'];   // celles que la reconnaissance sait distinguer

// Mots les plus courants, propres à chaque langue autant que possible.
const COMMON = Object.fromEntries(Object.entries({
  fr: 'le la les des une du au aux est sont dans pour que qui sur avec pas ne ce cette ces été après selon chez mais ou où son ses leur plus contre entre et à d l qu s n j m c',
  en: 'the and of to is are was were with that for from on at by it its be has have will after says new how why what as this his her their not but who more over',
  es: 'el los las una uno del que por para con sobre sus como más pero este esta hay fue ser entre tras según y en se lo al',
  de: 'der die das und ist nicht mit für auf dem den ein eine einen von zu im sich auch nach bei wird sind hat aus als wie er sie',
  it: 'il gli che di della delle dei nel nella per con non una anche come più dopo sono tra ha è lo al alla dal',
  pt: 'os uma que do da dos das em não com mais foi são pelo pela após ao à se seu sua já',
}).map(([lang, words]) => [lang, new Set(words.split(' '))]));

/** Langue d'un texte d'après ses mots courants : { lang, score, lead } ; `lang` vide quand rien ne la désigne. */
export function guessTextLang(text) {
  const words = String(text ?? '').toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
  const scores = Object.entries(COMMON).map(([lang, set]) => [lang, words.reduce((n, w) => n + set.has(w), 0)]).sort((a, b) => b[1] - a[1]);
  const [[lang, score], [, second]] = scores;
  return score >= 2 && score > second ? { lang, score, lead: score - second } : { lang: '', score, lead: 0 };
}

const textOf = (a) => `${a.title ?? ''} ${a.summary ?? ''}`;
/**
 * La langue de chaque source, d'après tous ses articles réunis : un titre seul compte souvent trop peu de mots courants
 * pour la dire (« Apple unveils iPad »).
 */
function sourceLangs(articles) {
  const texts = new Map();
  for (const a of articles.flatMap((x) => [x, ...(x.members ?? [])])) texts.set(a.source ?? '', `${texts.get(a.source ?? '') ?? ''} ${textOf(a)}`);
  return new Map([...texts].map(([source, text]) => [source, guessTextLang(text.slice(0, 8000)).lang]));
}
/** La langue d'un article : la sienne quand elle est nette, sinon celle de sa source. */
function langOf(article, sources) {
  const own = guessTextLang(textOf(article));
  if (own.score >= 3 && own.lead >= 2) return own.lang;
  return sources.get(article.source ?? '') || own.lang;
}

export class TitleTranslations {
  #file; #now; #cache = new Map();   // empreinte -> { title, summary, at } ; title vide : déjà dans la langue
  #pending = new Map();              // empreinte -> demande en route
  #paused = new Map();               // payeur -> moment où l'on réessaie
  #errors = new Map();               // payeur -> { message, at } : le dernier échec, tant qu'aucune demande n'a réussi depuis
  #dirty = false;

  constructor(file, { now = Date.now } = {}) {
    this.#file = file;
    this.#now = now;
    for (const [key, entry] of Object.entries(readJSON(file, { fallback: {} }) ?? {})) if (typeof entry?.title === 'string') this.#cache.set(key, entry);
  }

  #key(article, target) {
    return crypto.createHash('sha256').update(`${target}\n${article.title ?? ''}\n${String(article.summary ?? '').slice(0, SUMMARY)}`).digest('base64url');
  }

  /**
   * Les articles avec ce qu'on a déjà de traduit, et ce qui manque. Un article traduit garde ses mots d'origine dans
   * `original` : les filtres par mots-clés cherchent dans les deux. `doubt` : un article dont la langue ne se reconnaît
   * pas est demandé aussi (un titre seul, dans une notification).
   */
  apply(articles, target, { doubt = false, keep = [] } = {}) {
    const sources = sourceLangs(articles), missing = new Map(), now = this.#now();
    const one = (article) => {
      const lang = langOf(article, sources);
      if (!article.title || lang === target || (!lang && !doubt) || keep.includes(lang)) return article;
      const key = this.#key(article, target), hit = this.#cache.get(key);
      if (!hit) {
        missing.set(key, { key, title: article.title, summary: String(article.summary ?? '').slice(0, SUMMARY) });
        return article;
      }
      if (now - hit.at > DAY || !hit.from) { hit.at = now; hit.from ||= article.title; this.#dirty = true; }
      if (!hit.title) return article;
      return { ...article, title: hit.title, ...(article.summary ? { summary: hit.summary || article.summary } : {}),
        original: { title: article.title, summary: article.summary ?? '' } };
    };
    return { articles: articles.map((a) => (a.members ? { ...one(a), members: a.members.map(one) } : one(a))), missing: [...missing.values()] };
  }

  /**
   * Fait traduire ce qui manque, par paquets, avec `translate([{ title, summary }])`, qui rend à la même place
   * { title, summary }, ou null pour ce qui est déjà dans la langue. Renvoie une promesse quand une réponse est à
   * attendre, sinon null (rien à demander, ou une pause après un échec de ce payeur).
   */
  request(missing, payer, translate) {
    if ((this.#paused.get(payer) ?? 0) > this.#now()) return null;
    const waiting = new Set(), fresh = [];
    for (const item of missing) {
      const running = this.#pending.get(item.key);
      if (running) waiting.add(running);
      else if (!this.#cache.has(item.key)) fresh.push(item);
    }
    for (let at = 0; at < Math.min(fresh.length, BATCH * BATCHES); at += BATCH) {
      const batch = fresh.slice(at, at + BATCH);
      const job = this.#run(batch, payer, translate).finally(() => { for (const item of batch) this.#pending.delete(item.key); });
      for (const item of batch) this.#pending.set(item.key, job);
      waiting.add(job);
    }
    return waiting.size ? Promise.all(waiting) : null;
  }

  /**
   * Un paquet à traduire. Quand Claude le refuse ou le rend illisible (« billed »), le paquet est coupé en deux et chaque
   * moitié refaite : un seul titre fautif ne doit empêcher ni les autres, ni payer chaque fois le même paquet. Une panne
   * du service ou de la clé, elle, met ce payeur en pause.
   */
  async #run(batch, payer, translate) {
    const queue = [batch], alone = [];
    let calls = 0, done = 0, problem = null;
    while (queue.length && (done || calls < SPLITS)) {
      const part = queue.shift();
      calls++;
      try {
        const found = await translate(part.map(({ title, summary }) => ({ title, summary })));
        // Ce que la réponse a omis est tenu pour déjà traduit : sinon chaque chargement le redemanderait, et le paierait.
        part.forEach((item, i) => this.#cache.set(item.key, { title: found[i]?.title ?? '', summary: found[i]?.summary ?? '', from: item.title, at: this.#now() }));
        this.#dirty = true;
        done++;
      } catch (error) {
        problem = error;
        if (!error.billed) break;
        if (part.length > 1) queue.push(part.slice(0, Math.ceil(part.length / 2)), part.slice(Math.ceil(part.length / 2)));
        else alone.push(part[0]);
      }
    }
    if (!problem) { this.#errors.delete(payer); return; }
    if (done && !queue.length && problem.billed) {
      // Seuls ces titres-là échouent : ils restent tels quels, et ne sont plus redemandés.
      for (const item of alone) this.#cache.set(item.key, { title: '', summary: '', from: item.title, at: this.#now() });
      this.#dirty = true;
      this.#errors.delete(payer);
      return;
    }
    if (!((this.#paused.get(payer) ?? 0) > this.#now())) console.warn(`Traduction des titres : ${problem.message}`);
    this.#paused.set(payer, this.#now() + PAUSE_MS);
    this.#errors.set(payer, { message: problem.message, at: this.#now() });
  }

  /** Le dernier échec de ce payeur, { message, at }, ou null. */
  errorOf(payer) { return this.#errors.get(payer) ?? null; }

  /** Le titre d'origine d'un titre traduit (pour retrouver l'article sur un moteur de recherche), ou null. */
  originalOf(title) {
    const wanted = String(title ?? '').slice(0, 300);
    if (!wanted) return null;
    for (const entry of this.#cache.values()) if (entry.from && entry.title && entry.title.slice(0, 300) === wanted) return entry.from;
    return null;
  }

  flush() {
    if (!this.#dirty) return;
    const old = this.#now() - KEPT_MS;
    for (const [key, entry] of this.#cache) if (entry.at < old) this.#cache.delete(key);
    if (this.#cache.size > KEPT_MAX) this.#cache = new Map([...this.#cache].sort((a, b) => b[1].at - a[1].at).slice(0, KEPT_MAX));
    writeJSON(this.#file, Object.fromEntries(this.#cache));
    this.#dirty = false;
  }
}
