// Balado : quelques articles gardés deviennent une conversation entre deux animateurs. Claude écrit le dialogue
// (lib/summary.js), les voix Chirp 3 HD de Google le disent, réplique par réplique, et les morceaux MP3 sont mis bout à bout.
// Chaque profil garde ses derniers épisodes dans data/podcasts/<profil>/, avec un fil RSS privé (adresse secrète) pour
// les écouter dans une app de balados.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { UserError } from './util.js';
import { readJSON, writeJSON } from './files.js';
import { PODCAST_VOICES, PODCAST_LENGTHS } from '../public/shared.js';

// Adresse du service : celle de Google, sauf si l'installation passe par une passerelle (variable GOOGLE_TTS_BASE_URL).
const TTS = `${String(process.env.GOOGLE_TTS_BASE_URL || 'https://texttospeech.googleapis.com').replace(/\/+$/, '')}/v1/text:synthesize`;
/** Épisodes gardés par profil, au plus (en plus de la durée choisie dans les réglages). */
export const MAX_EPISODES = 60;
/** Articles dans la file d'un épisode. */
export const MAX_ARTICLES = 10;
export const LENGTHS = PODCAST_LENGTHS;
/** Voix offertes, par langue : [nom Google, genre]. Les animateurs prennent un prénom accordé à la voix. */
export const VOICES = { fr: PODCAST_VOICES, en: PODCAST_VOICES };
const LOCALE = { fr: 'fr-CA', en: 'en-US' };
const NAMES = { fr: { f: ['Camille', 'Émilie'], m: ['Mathieu', 'Olivier'] }, en: { f: ['Emma', 'Olivia'], m: ['Jack', 'Liam'] } };
export const DEFAULT_VOICES = ['Aoede', 'Charon'];

/**
 * Les animateurs : voix choisies (sinon celles par défaut), prénoms selon le genre de la voix, jamais deux fois le même.
 * `format` « solo » : un seul animateur, avec la première voix.
 */
export function hostsFor(lang, wanted = [], format = 'duo') {
  const offered = VOICES[lang] ?? VOICES.fr, names = NAMES[lang] ?? NAMES.fr;
  const picked = [0, 1].map((i) => offered.find(([name]) => name === wanted[i]) ?? offered.find(([name]) => name === DEFAULT_VOICES[i]));
  if (picked[0][0] === picked[1][0]) picked[1] = offered.find(([name]) => name !== picked[0][0]);
  const hosts = picked.map(([voice, gender], i) => ({ voice, gender, name: names[gender][picked[0][1] === gender && i === 1 ? 1 : 0] }));
  return format === 'solo' ? hosts.slice(0, 1) : hosts;
}

// --- MP3 ---
const BITRATES = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

/** En-tête de trame MPEG couche III à cet endroit : { size, samples, rate }, sinon null. */
function frameAt(buf, at) {
  if (at + 4 > buf.length || buf[at] !== 0xff || (buf[at + 1] & 0xe0) !== 0xe0) return null;
  const version = (buf[at + 1] >> 3) & 3, layer = (buf[at + 1] >> 1) & 3, bitIndex = buf[at + 2] >> 4, rateIndex = (buf[at + 2] >> 2) & 3, pad = (buf[at + 2] >> 1) & 1;
  if (version === 1 || layer !== 1 || bitIndex === 0 || bitIndex === 15 || rateIndex === 3) return null;
  const mpeg1 = version === 3, bitrate = BITRATES[mpeg1 ? 1 : 2][bitIndex] * 1000, rate = RATES[version][rateIndex];
  const samples = mpeg1 ? 1152 : 576;
  return { size: Math.floor((samples / 8) * bitrate / rate) + pad, samples, rate };
}

/** Saute l'étiquette ID3v2 du début, s'il y en a une. */
function afterTag(buf) {
  if (buf.length < 10 || buf.toString('latin1', 0, 3) !== 'ID3') return 0;
  return 10 + ((buf[6] & 0x7f) << 21 | (buf[7] & 0x7f) << 14 | (buf[8] & 0x7f) << 7 | (buf[9] & 0x7f)) + (buf[5] & 0x10 ? 10 : 0);
}

/**
 * Un morceau MP3 prêt à mettre bout à bout : sans étiquette ID3 ni trame d'information (Xing, Info, VBRI), qui
 * annonceraient aux lecteurs la durée de ce seul morceau. Renvoie { data, seconds }.
 */
export function mp3Part(buf) {
  let at = afterTag(buf);
  while (at < buf.length && !frameAt(buf, at)) at++;   // premier en-tête valide
  const start = at;
  let seconds = 0, first = true, skip = 0;
  while (at < buf.length) {
    const frame = frameAt(buf, at);
    if (!frame || frame.size < 4) break;
    if (first) {
      const head = buf.toString('latin1', at + 4, Math.min(buf.length, at + 64));
      if (/Xing|Info|VBRI/.test(head)) skip = frame.size;
      first = false;
    }
    if (!(skip && at === start)) seconds += frame.samples / frame.rate;
    at += frame.size;
  }
  return { data: buf.subarray(start + skip, Math.min(at, buf.length)), seconds };
}

// --- Voix ---
/** Une réplique dite par une voix Google : MP3. La clé passe dans un en-tête, jamais dans l'adresse. */
export async function speakLine(text, voice, lang, key, { fetchImpl = fetch } = {}) {
  const locale = LOCALE[lang] ?? LOCALE.fr;
  const body = JSON.stringify({ input: { text }, voice: { languageCode: locale, name: `${locale}-Chirp3-HD-${voice}` }, audioConfig: { audioEncoding: 'MP3' } });
  for (let attempt = 0; ; attempt++) {
    const response = await fetchImpl(TTS, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(60e3),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body });
    if (response.ok) {
      const audio = (await response.json())?.audioContent;
      if (typeof audio !== 'string' || !audio) throw new UserError('Google n’a renvoyé aucun son');
      return Buffer.from(audio, 'base64');
    }
    if ((response.status === 429 || response.status >= 500) && attempt < 2) { await new Promise((r) => setTimeout(r, 1500 * (attempt + 1))); continue; }
    const detail = await response.json().then((x) => String(x?.error?.message ?? ''), () => '');
    if (response.status === 400 && /api key/i.test(detail)) throw new UserError('Clé Google refusée : vérifiez la clé Text-to-Speech');
    if (response.status === 403) throw new UserError('Google refuse la clé ({0}) : l’API Cloud Text-to-Speech est-elle activée pour ce projet ?', detail.slice(0, 160) || '403');
    throw new UserError('Les voix Google ne répondent pas ({0})', `${response.status}${detail ? ` : ${detail.slice(0, 160)}` : ''}`);
  }
}

/**
 * Toutes les répliques, quatre à la fois, mises bout à bout dans l'ordre. Renvoie { audio, starts } : le début de chaque
 * réplique en secondes, pour la transcription et les chapitres.
 */
export async function speakAll(lines, hosts, lang, key, { fetchImpl = fetch, onProgress = () => {} } = {}) {
  const parts = new Array(lines.length);
  let next = 0, done = 0;
  const worker = async () => {
    while (next < lines.length) {
      const i = next++, line = lines[i];
      parts[i] = mp3Part(await speakLine(line.text, hosts[line.who].voice, lang, key, { fetchImpl }));
      onProgress(++done, lines.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, lines.length) }, worker));
  const starts = [];
  let at = 0;
  for (const part of parts) { starts.push(Math.round(at * 10) / 10); at += part.seconds; }
  return { audio: Buffer.concat(parts.map((p) => p.data)), starts, seconds: Math.round(at) };
}

// --- Épisodes gardés ---
const ID = /^[\w-]{1,64}$/;

export class Podcasts {
  #dir;
  #cache = new Map();   // profil -> { episodes, feedToken }
  constructor(dir) {
    this.#dir = dir;
    // Une création interrompue par un redémarrage ne finira jamais.
    for (const user of this.#users()) {
      const index = this.#index(user);
      if (index.episodes.some((e) => e.status === 'working')) {
        for (const e of index.episodes) if (e.status === 'working') Object.assign(e, { status: 'error', error: 'Création interrompue par un redémarrage du serveur' });
        this.#save(user);
      }
    }
  }
  #users() { try { return fs.readdirSync(this.#dir).filter((name) => ID.test(name)); } catch { return []; } }
  #folder(user) { if (!ID.test(user)) throw new UserError('Profil invalide'); return path.join(this.#dir, user); }
  #index(user) {
    if (!this.#cache.has(user)) {
      const read = readJSON(path.join(this.#folder(user), 'episodes.json'), { fallback: {} }) ?? {};
      this.#cache.set(user, { episodes: Array.isArray(read.episodes) ? read.episodes : [], feedToken: typeof read.feedToken === 'string' ? read.feedToken : '',
        queue: Array.isArray(read.queue) ? read.queue : [], dailyDay: typeof read.dailyDay === 'string' ? read.dailyDay : '' });
    }
    return this.#cache.get(user);
  }
  #save(user) { writeJSON(path.join(this.#folder(user), 'episodes.json'), this.#index(user), { durable: true }); }

  list(user) { return this.#index(user).episodes; }

  // --- File : les articles choisis pour le prochain épisode, à part de « À lire plus tard » ---
  queue(user) { return this.#index(user).queue; }
  /** Ajoute un article à la file (une fois). Pleine, elle le dit plutôt que de pousser le plus ancien. */
  enqueue(user, article) {
    const index = this.#index(user);
    if (index.queue.some((a) => a.id === article.id || (article.link && a.link === article.link))) return index.queue;
    if (index.queue.length >= MAX_ARTICLES) throw new UserError('La file du balado est pleine ({0} articles) : créez l’épisode ou retirez-en', MAX_ARTICLES);
    index.queue.push(article);
    this.#save(user);
    return index.queue;
  }
  /** Retire ces articles de la file (null : tous). */
  dequeue(user, ids = null) {
    const index = this.#index(user), drop = ids && new Set(ids);
    const kept = drop ? index.queue.filter((a) => !drop.has(a.id)) : [];
    if (kept.length !== index.queue.length) { index.queue = kept; this.#save(user); }
    return index.queue;
  }
  /** Jour du dernier balado du résumé du jour (« AAAA-MM-JJ »), pour n'en faire qu'un. */
  dailyDay(user, day = null) {
    const index = this.#index(user);
    if (day !== null && index.dailyDay !== day) { index.dailyDay = day; this.#save(user); }
    return index.dailyDay;
  }
  /** Retire les épisodes plus vieux que `days` jours (0 : on les garde), sauf celui en préparation. */
  prune(user, days, now = Date.now()) {
    const index = this.#index(user);
    if (!days) return index.episodes;
    const old = index.episodes.filter((e) => e.status !== 'working' && now - e.createdAt > days * 86400e3);
    if (!old.length) return index.episodes;
    index.episodes = index.episodes.filter((e) => !old.includes(e));
    for (const e of old) fs.rm(this.audioFile(user, e.id), { force: true }, () => {});
    this.#save(user);
    return index.episodes;
  }
  get(user, id) { return this.#index(user).episodes.find((e) => e.id === id) ?? null; }
  busy(user) { return this.#index(user).episodes.some((e) => e.status === 'working'); }

  /** Un nouvel épisode, « en préparation ». Les plus anciens au-delà de MAX_EPISODES partent, avec leur son. */
  start(user, fields) {
    const index = this.#index(user), episode = { id: crypto.randomBytes(9).toString('base64url'), createdAt: Date.now(), status: 'working', progress: 0, ...fields };
    index.episodes.unshift(episode);
    for (const old of index.episodes.splice(MAX_EPISODES)) fs.rm(this.audioFile(user, old.id), { force: true }, () => {});
    this.#save(user);
    return episode;
  }
  /** Change un épisode ; `audio` (MP3) est écrit à côté. */
  update(user, id, fields, audio = null) {
    const episode = this.get(user, id);
    if (!episode) return null;
    if (audio) { fs.mkdirSync(this.#folder(user), { recursive: true }); fs.writeFileSync(this.audioFile(user, id), audio, { mode: 0o600 }); }
    Object.assign(episode, fields);
    if (fields.status !== undefined || audio) this.#save(user);   // l'avancement seul reste en mémoire
    return episode;
  }
  remove(user, id) {
    const index = this.#index(user), before = index.episodes.length;
    index.episodes = index.episodes.filter((e) => e.id !== id || e.status === 'working');
    if (index.episodes.length !== before) { fs.rm(this.audioFile(user, id), { force: true }, () => {}); this.#save(user); }
    return index.episodes;
  }
  /** Profil supprimé : ses épisodes et son fil partent avec lui. */
  forget(user) { this.#cache.delete(user); fs.rmSync(this.#folder(user), { recursive: true, force: true }); }
  audioFile(user, id) { if (!ID.test(id)) throw new UserError('Épisode introuvable'); return path.join(this.#folder(user), `${id}.mp3`); }

  /** Jeton du fil privé : créé à la première demande ; `renew` en donne un nouveau, l'ancien ne sert plus. */
  feedToken(user, { renew = false, create = true } = {}) {
    const index = this.#index(user);
    if ((!index.feedToken && create) || renew) { index.feedToken = crypto.randomBytes(24).toString('base64url'); this.#save(user); }
    return index.feedToken;
  }
  /** Le profil à qui appartient ce jeton, comparé à temps constant. */
  userOfToken(token) {
    const given = Buffer.from(String(token ?? ''));
    if (given.length < 20) return null;
    for (const user of this.#users()) {
      const own = Buffer.from(this.#index(user).feedToken || '');
      if (own.length === given.length && crypto.timingSafeEqual(own, given)) return user;
    }
    return null;
  }
}

// --- Fil RSS privé ---
// Les caractères de contrôle (sauf tabulation et fins de ligne) sont interdits en XML.
const printable = (s) => [...String(s ?? '')].filter((c) => c >= ' ' || c === '\t' || c === '\n' || c === '\r').join('');
const xml = (s) => printable(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);
const clock = (s) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Le fil d'un profil : ses épisodes prêts, le son à `${base}/<id>.mp3`. */
export function feedXML(episodes, base, { title, lang, image = '' }) {
  const items = episodes.filter((e) => e.status === 'ready').map((e) => {
    const notes = (e.articles ?? []).map((a) => `<li><a href="${xml(a.link)}">${xml(a.title)}</a>${a.source ? ` (${xml(a.source)})` : ''}</li>`).join('');
    return `<item><title>${xml(e.title)}</title><guid isPermaLink="false">lookout-${xml(e.id)}</guid><pubDate>${new Date(e.createdAt).toUTCString()}</pubDate>`
      + `<enclosure url="${xml(`${base}/${e.id}.mp3`)}" length="${Number(e.bytes) || 0}" type="audio/mpeg"/><itunes:duration>${clock(Number(e.seconds) || 0)}</itunes:duration>`
      + `<description>${xml(`<ul>${notes}</ul>`)}</description></item>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel>`
    + `<title>${xml(title)}</title><link>${xml(base.replace(/\/balado\/.*$/, '/'))}</link><language>${lang === 'en' ? 'en' : 'fr-CA'}</language><description>${xml(title)}</description>`
    + `<itunes:block>Yes</itunes:block>${image ? `<itunes:image href="${xml(image)}"/>` : ''}\n${items}\n</channel></rss>\n`;
}

/** « bytes=début-fin » d'une requête Range : [début, fin] inclus, null si absent ou hors limites. */
export function byteRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header ?? '').trim());
  if (!m || (!m[1] && !m[2])) return null;
  let start, end;
  if (!m[1]) { start = Math.max(0, size - Number(m[2])); end = size - 1; } else { start = Number(m[1]); end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1; }
  return start <= end && start < size ? [start, end] : null;
}
