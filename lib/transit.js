// Transport en commun : les prochains passages aux arrêts choisis, d'après l'horaire GTFS d'une société de transport (une archive .zip
// publiée en données ouvertes), corrigés par ses prédictions en temps réel (GTFS-realtime) quand elle en publie.
//
// L'archive est téléchargée une fois, puis revérifiée chaque jour sans être retéléchargée si elle n'a pas changé. Elle peut être grosse
// (70 Mo pour la STM, bien plus une fois décompressée) : elle est lue en continu, sans être décompressée sur le disque ni gardée en
// mémoire. Une lecture complète en tire l'index des arrêts (pour les chercher dans les réglages) ; une autre, l'horaire des seuls arrêts
// choisis. Les deux sont gardés sur le disque. Ce travail se fait en arrière-plan, une lecture à la fois : en attendant, la carte dit
// qu'il est en cours. Le temps réel est un message « protobuf », décodé ici sans dépendance.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { Readable } from 'node:stream';
import { UserError, OWN_NAME, checkURL, connectionError, fetchBinary, isMetadataAddress, tooBig } from './util.js';
import { readJSON, writeJSON } from './files.js';
import { t } from '../public/i18n.js';
import { fold, transitSource, transitNeedsKey } from '../public/shared.js';

const FORMAT = 1;                 // forme des fichiers tirés d'une archive : la changer les fait refaire
const CHECK_MS = 864e5;           // l'horaire est revérifié chaque jour
const RETRY_MS = 15 * 60e3;       // après un échec (téléchargement, archive illisible)
const MAX_ZIP = 400e6;            // au-delà, ce n'est pas l'horaire d'une société de transport
const LIVE_MS = 30e3;             // le temps réel est redemandé au plus toutes les 30 secondes, pour tous les profils
const STALE_LIVE = 15 * 60e3;     // des prédictions plus vieilles ne valent plus rien
const PAST_MS = 30 * 60e3;        // un passage prévu il y a une demi-heure peut encore venir, s'il est en retard
const PER_LINE = 4;               // passages gardés par ligne et direction
const KEEP_MS = 864e5;            // le ménage épargne ce qui a moins d'un jour : une section en cours de réglage
// Bornes d'une archive : bien au-delà du plus gros horaire d'un pays entier, mais une archive piégée (quelques Mo qui en font des
// centaines de Go une fois décompressés) ou démesurée ne remplit ni la mémoire ni des heures de calcul.
const MAX_TABLE = 4e9;            // caractères d'un fichier de l'archive
const MAX_ROUTES = 1e5, MAX_STOPS = 2e6, MAX_TRIPS = 3e6;
const MAX_RECORD = 4e6;           // caractères d'une ligne : des guillemets jamais refermés, ce n'est pas un horaire
const MAX_COMBOS = 1e6;           // lignes et directions de l'index (quelques milliers pour la STM ou la TTC)
const MAX_ROWS = 2e6;             // passages aux arrêts choisis (au plus quelques centaines de milliers pour 8 arrêts très achalandés)
const MAX_WINDOWS = 1e3, MAX_ALL_WINDOWS = 1e6;   // plages « à fréquence » d'un trajet, et de tout l'horaire

let folder = null;
/** Dossier des horaires : DATA_DIR/transit. */
export function initTransit(dataDir) { folder = path.join(dataDir, 'transit'); fs.mkdirSync(folder, { recursive: true }); }

const unreadable = () => new UserError('Archive GTFS illisible');
const huge = () => new UserError('Horaire GTFS trop volumineux');
const hash = (text) => crypto.createHash('sha256').update(text).digest('hex').slice(0, 20);
const fileOf = (url, suffix) => path.join(folder, `${hash(url)}${suffix}`);
/** Le serveur d'une adresse, pour le journal : l'adresse entière peut porter une clé. */
const hostOf = (url) => { try { return new URL(url).host; } catch { return '?'; } };
/** Une erreur notée en arrière-plan, redite dans la langue de la demande en cours. */
const again = (error) => (error instanceof UserError && error.key ? new UserError(error.key, ...error.args) : new UserError('Erreur interne du serveur'));

// --- Archive zip : la liste de ses fichiers, puis chacun en continu ---
const SIGN = { end: 0x06054b50, end64: 0x06064b50, locator64: 0x07064b50, central: 0x02014b50, local: 0x04034b50 };
/** Fichiers d'une archive ouverte : Map nom (sans dossier, en minuscules) → { name, method, length, packed, offset }. ZIP64 compris. */
export async function zipEntries(handle) {
  const { size } = await handle.stat(), tailSize = Math.min(size, 22 + 65535 + 20), tail = Buffer.alloc(tailSize);
  await handle.read(tail, 0, tailSize, size - tailSize);
  let at = -1;
  for (let i = tailSize - 22; i >= 0; i--) if (tail.readUInt32LE(i) === SIGN.end) { at = i; break; }
  if (at < 0) throw unreadable();
  let count = tail.readUInt16LE(at + 10), dirSize = tail.readUInt32LE(at + 12), dirAt = tail.readUInt32LE(at + 16);
  if (count === 0xffff || dirSize === 0xffffffff || dirAt === 0xffffffff) {
    if (at < 20 || tail.readUInt32LE(at - 20) !== SIGN.locator64) throw unreadable();
    const record = Buffer.alloc(56);
    await handle.read(record, 0, 56, Number(tail.readBigUInt64LE(at - 20 + 8)));
    if (record.readUInt32LE(0) !== SIGN.end64) throw unreadable();
    [count, dirSize, dirAt] = [32, 40, 48].map((p) => Number(record.readBigUInt64LE(p)));
  }
  if (dirSize > 64e6 || dirAt + dirSize > size) throw unreadable();
  const dir = Buffer.alloc(dirSize), entries = new Map();
  await handle.read(dir, 0, dirSize, dirAt);
  for (let p = 0, n = 0; n < count; n++) {
    if (p + 46 > dir.length || dir.readUInt32LE(p) !== SIGN.central) throw unreadable();
    const method = dir.readUInt16LE(p + 10), nameLength = dir.readUInt16LE(p + 28), extraLength = dir.readUInt16LE(p + 30), noteLength = dir.readUInt16LE(p + 32);
    let packed = dir.readUInt32LE(p + 20), length = dir.readUInt32LE(p + 24), offset = dir.readUInt32LE(p + 42);
    if (p + 46 + nameLength + extraLength > dir.length) throw unreadable();
    const name = dir.toString('utf8', p + 46, p + 46 + nameLength);
    // ZIP64 : ce qui ne tient pas sur 32 bits est dans le champ 0x0001, dans cet ordre.
    for (let e = p + 46 + nameLength, end = e + extraLength; e + 4 <= end;) {
      const id = dir.readUInt16LE(e), fieldSize = dir.readUInt16LE(e + 2);
      if (id === 1) {
        let q = e + 4;
        if (length === 0xffffffff && q + 8 <= end) { length = Number(dir.readBigUInt64LE(q)); q += 8; }
        if (packed === 0xffffffff && q + 8 <= end) { packed = Number(dir.readBigUInt64LE(q)); q += 8; }
        if (offset === 0xffffffff && q + 8 <= end) offset = Number(dir.readBigUInt64LE(q));
      }
      e += 4 + fieldSize;
    }
    const base = name.split('/').pop().toLowerCase();
    if (base && !name.endsWith('/') && !entries.has(base)) entries.set(base, { name, method, length, packed, offset });
    p += 46 + nameLength + extraLength + noteLength;
  }
  return entries;
}

/** Contenu d'un fichier de l'archive, décompressé à mesure qu'on le lit. L'archive reste ouverte : elle peut être remplacée entre-temps. */
async function entryStream(handle, entry) {
  const header = Buffer.alloc(30);
  await handle.read(header, 0, 30, entry.offset);
  if (header.readUInt32LE(0) !== SIGN.local || ![0, 8].includes(entry.method)) throw unreadable();
  if (!entry.packed) return Readable.from([]);
  const start = entry.offset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
  const raw = handle.createReadStream({ start, end: start + entry.packed - 1, highWaterMark: 1 << 20, autoClose: false });
  if (entry.method === 0) return raw;
  const inflate = zlib.createInflateRaw({ chunkSize: 1 << 20 });
  raw.on('error', (error) => inflate.destroy(error));
  return raw.pipe(inflate);
}

// --- Fichiers CSV du GTFS ---
/** Champs d'une ligne qui contient des guillemets (« "Berri-UQAM, quai 2",… »). */
export function splitQuoted(line) {
  const out = [];
  let field = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (line[i + 1] === '"') { field += '"'; i++; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { out.push(field); field = ''; } else field += c;
  }
  out.push(field);
  return out;
}
/**
 * Lit un fichier CSV, ligne par ligne, sans le garder en mémoire. `begin(col)` reçoit de quoi trouver une colonne par son nom (-1 si
 * elle manque) et rend la fonction qui reçoit chaque ligne (un tableau de textes). Un champ entre guillemets peut contenir une virgule
 * ou un saut de ligne.
 */
export async function eachRow(stream, begin) {
  // `rest` : le début d'une ligne pas encore finie, déjà parcouru ; `quoted` : des guillemets y sont ouverts. Chaque caractère n'est
  // examiné qu'une fois, même quand une ligne s'étend sur plusieurs morceaux.
  let handle = null, rest = '', first = true, size = 0, quoted = false;
  const take = (record) => {
    if (record.endsWith('\r')) record = record.slice(0, -1);
    if (!record.trim()) return;
    const fields = record.includes('"') ? splitQuoted(record) : record.split(',');
    if (handle) { handle(fields); return; }
    const names = fields.map((x) => x.trim().toLowerCase());
    handle = begin((name) => names.indexOf(name));
  };
  stream.setEncoding('utf8');
  for await (let text of stream) {
    if ((size += text.length) > MAX_TABLE) throw huge();
    if (first) { if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); first = false; }
    // Les prochains guillemets et le prochain saut de ligne, cherchés à nouveau seulement une fois dépassés.
    const find = (c, from) => { const p = text.indexOf(c, from); return p < 0 ? Infinity : p; };
    let start = 0, at = 0, quote = find('"', 0), end = find('\n', 0);
    for (;;) {
      if (quote < at) quote = find('"', at);
      if (end < at) end = find('\n', at);
      if (quoted) {
        if (quote === Infinity) break;   // la ligne continue au morceau suivant
        quoted = false; at = quote + 1;
      } else if (quote < end) { quoted = true; at = quote + 1; }   // guillemets ouverts : un saut de ligne n'y finit pas la ligne
      else if (end === Infinity) break;
      else {
        if (rest.length + end - start > MAX_RECORD) throw unreadable();
        take(rest + text.slice(start, end));
        rest = ''; start = at = end + 1;
      }
      if (rest.length + at - start > MAX_RECORD) throw unreadable();
    }
    rest += text.slice(start);
    if (rest.length > MAX_RECORD) throw unreadable();
  }
  if (rest) take(rest);
}

/** « 25:10:00 » : secondes depuis le début du jour de service (au-delà de 24 h après minuit). null si l'heure manque. */
export function seconds(text) {
  if (!text) return null;
  const a = text.indexOf(':'), b = text.indexOf(':', a + 1);
  if (a < 1 || b < 0) return null;
  const value = Number(text.slice(0, a)) * 3600 + Number(text.slice(a + 1, b)) * 60 + Number(text.slice(b + 1));
  return Number.isFinite(value) && value >= 0 ? value : null;
}
const hex = (value) => (/^[0-9a-f]{6}$/i.test(String(value ?? '').trim()) ? String(value).trim().toUpperCase() : '');
const validZone = (zone) => { try { return Boolean(zone) && Boolean(new Intl.DateTimeFormat('en', { timeZone: zone })); } catch { return false; } };
const pushTo = (map, key, value) => { const list = map.get(key); if (list) list.push(value); else map.set(key, [value]); };

/**
 * Lit l'archive. Sans `wanted` : l'index des arrêts, et les lignes et directions qui passent à chacun. Avec `wanted` (identifiants
 * d'arrêts ; une station compte pour ses quais) : l'horaire de ces arrêts seulement, avec ce qu'il faut pour savoir quels jours
 * chaque passage a lieu.
 */
export async function readFeed(file, wanted, version) {
  const handle = await fs.promises.open(file, 'r');
  try { return await readOpen(handle, wanted, version); } finally { await handle.close(); }
}
async function readOpen(handle, wanted, version) {
  const entries = await zipEntries(handle);
  const table = async (name, begin, required = true) => {
    const entry = entries.get(name);
    if (!entry) { if (required) throw new UserError('Horaire GTFS incomplet : il manque {0}', name); return; }
    try { await eachRow(await entryStream(handle, entry), begin); } catch (error) { throw error instanceof UserError ? error : /^Z_/.test(error?.code ?? '') ? unreadable() : error; }
  };
  let timeZone = null, agency = '';
  await table('agency.txt', (col) => { const zone = col('agency_timezone'), name = col('agency_name'); return (f) => { if (timeZone === null) { timeZone = f[zone]?.trim() ?? ''; agency = f[name]?.trim() ?? ''; } }; });
  if (!validZone(timeZone)) throw new UserError('Horaire GTFS illisible : fuseau horaire inconnu');

  const routes = [], routeAt = new Map();
  await table('routes.txt', (col) => {
    const [id, short, long, color, text, type] = ['route_id', 'route_short_name', 'route_long_name', 'route_color', 'route_text_color', 'route_type'].map(col);
    return (f) => { if (!routeAt.has(f[id])) { if (routes.length >= MAX_ROUTES) throw huge(); routeAt.set(f[id], routes.length); routes.push([f[short]?.trim() ?? '', f[long]?.trim() ?? '', hex(f[color]), hex(f[text]), Number(f[type]) || 0]); } };
  });
  const stops = new Map();
  await table('stops.txt', (col) => {
    const [id, code, name, parent, type] = ['stop_id', 'stop_code', 'stop_name', 'parent_station', 'location_type'].map(col);
    return (f) => { if (stops.size >= MAX_STOPS && !stops.has(f[id])) throw huge(); stops.set(f[id], { code: f[code]?.trim() ?? '', name: f[name]?.trim() ?? '', parent: f[parent]?.trim() ?? '', type: Number(f[type]) || 0 }); };
  });
  const trips = new Map();
  await table('trips.txt', (col) => {
    const [id, route, service, sign] = ['trip_id', 'route_id', 'service_id', 'trip_headsign'].map(col);
    return (f) => {
      const r = routeAt.get(f[route]);
      if (r === undefined) return;
      if (trips.size >= MAX_TRIPS && !trips.has(f[id])) throw huge();
      trips.set(f[id], [r, f[service] ?? '', f[sign]?.trim() ?? '']);
    };
  });

  if (!wanted) {
    // L'index : les lignes et directions qui passent à chaque arrêt. Une station réunit celles de ses quais.
    const combos = [], comboAt = new Map(), tripCombo = new Map(), served = new Map();
    const comboOf = (route, sign) => {
      const key = `${route}\u0000${sign}`;
      let n = comboAt.get(key);
      if (n === undefined) { if (combos.length >= MAX_COMBOS) throw huge(); n = combos.length; comboAt.set(key, n); combos.push([route, sign]); }
      return n;
    };
    await table('stop_times.txt', (col) => {
      const [tripCol, stopCol, signCol] = ['trip_id', 'stop_id', 'stop_headsign'].map(col);
      return (f) => {
        const tripID = f[tripCol], trip = trips.get(tripID), stopID = f[stopCol];
        if (!trip || !stops.has(stopID)) return;   // un arrêt absent de stops.txt ne sera jamais offert
        const sign = signCol >= 0 ? f[signCol]?.trim() : '';
        let combo = sign ? comboOf(trip[0], sign) : tripCombo.get(tripID);
        if (combo === undefined) { combo = comboOf(trip[0], trip[2]); tripCombo.set(tripID, combo); }
        const set = served.get(stopID);
        if (set) set.add(combo); else served.set(stopID, new Set([combo]));
      };
    });
    for (const [id, s] of stops) {
      if (!s.parent || !served.has(id)) continue;
      const set = served.get(s.parent) ?? new Set();
      for (const c of served.get(id)) set.add(c);
      served.set(s.parent, set);
    }
    const list = [];
    for (const [id, s] of stops) if (served.has(id) && (s.type === 0 || s.type === 1)) list.push([id, s.code, s.name, s.type, [...served.get(id)]]);
    return { format: FORMAT, version, agency, timeZone, routes, combos, stops: list };
  }

  // Les arrêts voulus, et les quais d'une station voulue, ramenés à l'arrêt choisi.
  const chosen = new Map(wanted.map((id) => [id, id]));
  for (const [id, s] of stops) if (s.parent && chosen.has(s.parent) && !chosen.has(id)) chosen.set(id, s.parent);

  // Trajets « à fréquence » (un métro toutes les 4 minutes) : leurs heures sont un modèle, à décaler.
  const frequencies = new Map();
  let windows = 0;
  await table('frequencies.txt', (col) => {
    const [id, start, end, headway] = ['trip_id', 'start_time', 'end_time', 'headway_secs'].map(col);
    return (f) => {
      const from = seconds(f[start]), to = seconds(f[end]), every = Number(f[headway]);
      if (!trips.has(f[id]) || from === null || !(to > from) || !(every >= 30)) return;
      if (++windows > MAX_ALL_WINDOWS || frequencies.get(f[id])?.length >= MAX_WINDOWS) throw huge();
      pushTo(frequencies, f[id], [from, to, every]);
    };
  }, false);

  const last = new Map(), rows = [], firstTime = new Map(), known = new Map(), pending = new Map();
  await table('stop_times.txt', (col) => {
    const [tripCol, arrival, departure, stopCol, sequence, pickup, signCol] = ['trip_id', 'arrival_time', 'departure_time', 'stop_id', 'stop_sequence', 'pickup_type', 'stop_headsign'].map(col);
    return (f) => {
      const tripID = f[tripCol], trip = trips.get(tripID);
      if (!trip) return;
      const seq = Number(f[sequence]);
      if (!(seq <= last.get(tripID))) last.set(tripID, seq);
      const time = seconds(f[departure]) ?? seconds(f[arrival]);
      if (time !== null) {
        if (frequencies.has(tripID) && !(firstTime.get(tripID) <= time)) firstTime.set(tripID, time);
        // Un arrêt voulu sans heure (pas un « point de contrôle ») : entre les heures de ceux d'avant et d'après, au prorata des numéros.
        const waiting = pending.get(tripID);
        if (waiting) {
          for (const p of waiting) if (p.before && p.row[3] > p.before[0] && p.row[3] < seq) p.row[2] = Math.round(p.before[1] + (time - p.before[1]) * (p.row[3] - p.before[0]) / (seq - p.before[0]));
          pending.delete(tripID);
        }
        known.set(tripID, [seq, time]);
      }
      const stopID = f[stopCol];
      if (!chosen.has(stopID) || (pickup >= 0 && f[pickup]?.trim() === '1')) return;   // pas un arrêt voulu, ou on n'y monte pas
      const sign = signCol >= 0 ? f[signCol]?.trim() ?? '' : '';
      const row = [tripID, stopID, time, seq, sign && sign !== trip[2] ? sign : ''];
      if (rows.length >= MAX_ROWS) throw huge();
      if (time === null) pushTo(pending, tripID, { row, before: known.get(tripID) });
      rows.push(row);
    };
  });

  // Ni le terminus d'un trajet (on n'y monte pas), ni un arrêt resté sans heure.
  const times = rows.filter((r) => r[2] !== null && r[3] !== last.get(r[0]));
  const usedTrips = new Set(times.map((r) => r[0])), services = new Map([...new Set([...usedTrips].map((id) => trips.get(id)[1]))].map((id) => [id, ['0000000', '', '', [], []]]));
  let lastDay = '';
  await table('calendar.txt', (col) => {
    const [id, start, end] = ['service_id', 'start_date', 'end_date'].map(col), days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map(col);
    return (f) => {
      const until = f[end]?.trim() ?? '', s = services.get(f[id]);
      if (until > lastDay) lastDay = until;
      if (s) { s[0] = days.map((d) => (f[d]?.trim() === '1' ? '1' : '0')).join(''); s[1] = f[start]?.trim() ?? ''; s[2] = until; }
    };
  }, false);
  await table('calendar_dates.txt', (col) => {
    const [id, date, type] = ['service_id', 'date', 'exception_type'].map(col);
    return (f) => {
      const day = f[date]?.trim() ?? '', added = f[type]?.trim() !== '2', s = services.get(f[id]);
      if (added && day > lastDay) lastDay = day;
      if (s) (added ? s[3] : s[4]).push(day);
    };
  }, false);
  const names = {}, platforms = {};
  for (const id of wanted) { const s = stops.get(id); if (s) names[id] = [s.name, s.code]; }
  for (const r of times) if (chosen.get(r[1]) !== r[1]) platforms[r[1]] = chosen.get(r[1]);
  return { format: FORMAT, version, agency, timeZone, lastDay: /^\d{8}$/.test(lastDay) ? lastDay : '', routes,
    trips: Object.fromEntries([...usedTrips].map((id) => [id, trips.get(id)])), services: Object.fromEntries(services), stops: names, platforms, times,
    frequencies: Object.fromEntries([...frequencies].filter(([id]) => usedTrips.has(id) && firstTime.has(id)).map(([id, windows]) => [id, { first: firstTime.get(id), windows }])) };
}

// --- Téléchargement et préparation, en arrière-plan ---
let line = Promise.resolve();
/** Une lecture d'archive à la fois : elles prennent du temps de calcul. */
const queued = (task) => { const run = line.then(task); line = run.catch(() => {}); return run; };

/** Télécharge l'archive dans `file`, si elle a changé depuis `before` ({ etag, lastModified }). { changed, etag, lastModified, bytes } */
export async function download(url, file, before = null) {
  const target = checkURL(url), headers = { 'User-Agent': OWN_NAME, Accept: 'application/zip, application/octet-stream;q=0.9, */*;q=0.5' };
  if (before?.etag) headers['If-None-Match'] = before.etag;
  if (before?.lastModified) headers['If-Modified-Since'] = before.lastModified;
  const signal = AbortSignal.timeout(15 * 60e3);
  let response, at = target;
  // Les redirections sont suivies une à une : chacune est vérifiée avant d'être demandée, comme dans fetchOnce (lib/util.js).
  for (let hop = 0; ; hop++) {
    try { response = await fetch(at, { headers, redirect: 'manual', signal }); } catch (error) { throw connectionError(error); }
    const next = response.status >= 300 && response.status < 400 && response.headers.get('location');
    if (!next) break;
    await response.body?.cancel().catch(() => {});
    let to;
    try { to = new URL(next, at); } catch { throw new UserError('Adresse invalide'); }
    // Une redirection vers un service de métadonnées n'est pas suivie (voir isMetadataAddress).
    if (!/^https?:$/.test(to.protocol) || isMetadataAddress(to.hostname)) throw new UserError('Adresse invalide');
    if (hop >= 10) throw connectionError(new Error('redirect count exceeded'));
    at = to;
  }
  if (response.status === 304 && before) return { changed: false };
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw Object.assign(new UserError('Erreur HTTP {0}', response.status), { status: response.status });
  }
  if (Number(response.headers.get('content-length') ?? 0) > MAX_ZIP) { await response.body?.cancel().catch(() => {}); throw tooBig(); }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const part = `${file}.part`, out = fs.createWriteStream(part, { mode: 0o600 });
  let bytes = 0;
  try {
    for await (const chunk of response.body ?? []) {
      bytes += chunk.length;
      if (bytes > MAX_ZIP) throw tooBig();
      if (!out.write(chunk)) await new Promise((resolve, reject) => { out.once('drain', resolve); out.once('error', reject); });
    }
    await new Promise((resolve, reject) => { out.once('error', reject); out.end(resolve); });
  } catch (error) {
    out.destroy();
    fs.rmSync(part, { force: true });
    throw error instanceof UserError ? error : connectionError(error);
  }
  fs.renameSync(part, file);
  return { changed: true, etag: response.headers.get('etag'), lastModified: response.headers.get('last-modified'), bytes };
}

const feeds = new Map();   // adresse de l'horaire → { url, meta, index, job, error, failedAt, schedules }
function feedOf(url) {
  let feed = feeds.get(url);
  if (feed) return feed;
  const zip = fs.existsSync(fileOf(url, '.zip')), meta = zip ? readJSON(fileOf(url, '.json'), { fallback: null }) : null;
  const index = meta ? readJSON(fileOf(url, '-index.json'), { fallback: null }) : null;
  feed = { url, meta, index: index?.format === FORMAT && index.version === meta?.version ? index : null, job: null, error: null, failedAt: 0, schedules: new Map() };
  feeds.set(url, feed);
  return feed;
}
/** Remet l'horaire à jour au besoin : chaque jour, et tant qu'il n'a pas d'index. Ne fait rien attendre. */
function refresh(feed, now = Date.now()) {
  if (feed.job || (feed.index && now - (feed.meta?.checkedAt ?? 0) < CHECK_MS) || now - feed.failedAt < RETRY_MS) return;
  feed.job = (async () => {
    const zip = fileOf(feed.url, '.zip');
    // Une archive vérifiée depuis peu, mais sans index (sa forme a changé) : elle est relue sans être retéléchargée.
    const recent = feed.meta && now - (feed.meta.checkedAt ?? 0) < CHECK_MS;
    const got = recent ? { changed: false } : await download(feed.url, zip, feed.meta);
    const meta = { ...(got.changed ? { format: FORMAT, version: hash(`${got.etag}|${got.lastModified}|${got.bytes}|${Date.now()}`), etag: got.etag, lastModified: got.lastModified, bytes: got.bytes, fetchedAt: Date.now() } : feed.meta), checkedAt: Date.now() };
    if (!got.changed && feed.index) { feed.meta = meta; writeJSON(fileOf(feed.url, '.json'), meta); return; }
    const index = await queued(() => readFeed(zip, null, meta.version));
    writeJSON(fileOf(feed.url, '-index.json'), index);
    writeJSON(fileOf(feed.url, '.json'), meta);
    Object.assign(feed, { meta, index, folded: null, error: null, failedAt: 0 });
  })().catch((error) => {
    if (!(error instanceof UserError)) console.error(`Transport en commun, horaire de ${hostOf(feed.url)} :`, error);
    else console.warn(`Transport en commun, horaire de ${hostOf(feed.url)} : ${error.message}`);
    Object.assign(feed, { error, failedAt: Date.now() });
  }).finally(() => { feed.job = null; });
}
const scheduleFile = (feed, version, stops) => fileOf(feed.url, `-s-${hash(`${version}|${FORMAT}|${stops.join('\n')}`)}.json`);
/** Horaire lu du disque ou tout juste tiré de l'archive, prêt à servir : les dates d'exception en ensembles. */
function ready(schedule) {
  for (const s of Object.values(schedule.services)) { s[3] = new Set(s[3]); s[4] = new Set(s[4]); }
  return schedule;
}
/**
 * Horaire des arrêts choisis (identifiants triés). Celui de l'archive en place s'il est prêt ; sinon sa préparation commence, et en
 * attendant c'est celui de l'archive d'avant, s'il y en a un, ou null.
 */
function scheduleOf(feed, stops, now = Date.now()) {
  const id = hash(stops.join('\n')), version = feed.meta.version;
  let entry = feed.schedules.get(id);
  if (entry?.schedule && entry.version === version) return entry.schedule;
  if (!entry) {
    if (feed.schedules.size >= 30) feed.schedules.delete(feed.schedules.keys().next().value);
    feed.schedules.set(id, entry = { version: null, schedule: null, job: null, error: null, failedVersion: null, at: 0 });
  }
  const file = scheduleFile(feed, version, stops), saved = entry.job ? null : readJSON(file, { fallback: null });
  if (saved?.format === FORMAT && saved.version === version) return Object.assign(entry, { version, schedule: ready(saved) }).schedule;
  if (!entry.job && !(entry.failedVersion === version && now - entry.at < RETRY_MS)) {
    entry.job = queued(() => readFeed(fileOf(feed.url, '.zip'), stops, version)).then((schedule) => {
      writeJSON(file, schedule);
      Object.assign(entry, { version, schedule: ready(schedule), error: null, failedVersion: null });
    }, (error) => {
      if (!(error instanceof UserError)) console.error(`Transport en commun, horaire de ${hostOf(feed.url)} :`, error);
      Object.assign(entry, { error, failedVersion: version, at: Date.now() });
    }).finally(() => { entry.job = null; });
  }
  if (entry.schedule) return entry.schedule;
  if (!entry.job && entry.error) throw again(entry.error);
  return null;
}

// --- Jours de service et heures ---
const formats = new Map();
const formatIn = (timeZone, options) => {
  const key = `${timeZone}|${JSON.stringify(options)}`;
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat('en-CA', { timeZone, ...options }));
  return formats.get(key);
};
/** Jour (« 20261202 ») d'un instant, dans un fuseau. */
export function dayOf(ms, timeZone) {
  const parts = formatIn(timeZone, { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(ms), v = (type) => parts.find((p) => p.type === type)?.value;
  return `${v('year')}${v('month')}${v('day')}`;
}
const shiftDay = (date, days) => { const d = new Date(Date.UTC(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6, 8) + days)); return d.toISOString().slice(0, 10).replaceAll('-', ''); };
/** Écart du fuseau avec UTC, en millisecondes, à un instant. */
function offsetAt(ms, timeZone) {
  const parts = formatIn(timeZone, { hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(ms);
  const v = (type) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(v('year'), v('month') - 1, v('day'), v('hour') % 24, v('minute'), v('second')) - Math.floor(ms / 1000) * 1000;
}
/** Début d'un jour de service : midi moins 12 heures (la règle du GTFS, qui tient compte des changements d'heure). */
export function serviceStart(date, timeZone) {
  const noon = Date.UTC(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6, 8), 12);
  let local = noon - offsetAt(noon, timeZone);
  local = noon - offsetAt(local, timeZone);   // l'écart à midi, heure du lieu (pas à midi UTC)
  return local - 12 * 3600e3;
}
/** Le service roule-t-il ce jour-là ? Les exceptions passent avant le calendrier de la semaine. */
export function runs(service, date) {
  if (!service) return false;
  const [days, start, end, added, removed] = service;
  if (removed.has(date)) return false;
  if (added.has(date)) return true;
  if (!start || date < start || date > end) return false;
  const weekday = new Date(Date.UTC(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6, 8))).getUTCDay();
  return days[(weekday + 6) % 7] === '1';   // le GTFS commence la semaine le lundi
}

// --- Temps réel : GTFS-realtime (protobuf) ---
const brokenLive = () => new UserError('Temps réel illisible');
/** Entier « varint » : sa valeur (exacte jusqu'à 2^53) et ses 32 bits du bas (pour un int32 négatif). */
function varint(bytes, p) {
  let value = 0, low = 0, scale = 1, i = 0, b;
  do {
    if (p >= bytes.length || i > 9) throw brokenLive();
    b = bytes[p++];
    if (i < 5) low |= (b & 0x7f) << (7 * i);
    value += (b & 0x7f) * scale;
    scale *= 128;
    i++;
  } while (b & 0x80);
  return [value, low, p];
}
/** Champs d'un message : [numéro, valeur, 32 bits du bas] pour un nombre ; [numéro, [début, fin]] pour un message ou un texte. */
function message(bytes, start = 0, end = bytes.length) {
  const out = [];
  for (let p = start; p < end;) {
    const [key, , q] = varint(bytes, p), number = Math.floor(key / 8), wire = key % 8;
    p = q;
    if (wire === 0) { const [value, low, r] = varint(bytes, p); out.push([number, value, low]); p = r; } else if (wire === 2) {
      const [length, , r] = varint(bytes, p);
      if (r + length > end) throw brokenLive();
      out.push([number, [r, r + length]]);
      p = r + length;
    } else if (wire === 1) p += 8;
    else if (wire === 5) p += 4;
    else throw brokenLive();
    if (p > end) throw brokenLive();
  }
  return out;
}
const text = (bytes, [start, end]) => bytes.toString('utf8', start, end);
/** Moment d'un arrêt (StopTimeEvent) : { time (ms), delay (s) }. */
function moment(bytes, range) {
  const out = {};
  for (const [n, value, low] of message(bytes, ...range)) {
    if (n === 1 && !Array.isArray(value)) out.delay = low | 0;
    else if (n === 2 && !Array.isArray(value) && value > 0) out.time = value * 1000;
  }
  return out;
}
/**
 * Mises à jour des trajets d'un flux GTFS-realtime : { at (ms, l'heure du flux), trips: Map trajet → [{ date, canceled, delay, stops }] }.
 * Chaque arrêt : { seq, stop, time, delay, skipped, noData }.
 */
export function decodeTripUpdates(bytes) {
  const trips = new Map();
  let at = null;
  for (const [n, range] of message(bytes)) {
    if (!Array.isArray(range)) continue;
    if (n === 1) { for (const [m, value] of message(bytes, ...range)) if (m === 3 && !Array.isArray(value)) at = value * 1000; }
    if (n !== 2) continue;
    for (const [m, part] of message(bytes, ...range)) {
      if (m !== 3 || !Array.isArray(part)) continue;   // une mise à jour de trajet (pas une position, pas un avis)
      const update = { date: '', canceled: false, delay: null, stops: [] };
      let tripID = '';
      for (const [k, value, low] of message(bytes, ...part)) {
        if (k === 1 && Array.isArray(value)) {
          for (const [d, field] of message(bytes, ...value)) {
            if (d === 1 && Array.isArray(field)) tripID = text(bytes, field);
            else if (d === 3 && Array.isArray(field)) update.date = text(bytes, field);
            else if (d === 4 && !Array.isArray(field)) update.canceled = field === 3 || field === 7;   // CANCELED, DELETED
          }
        } else if (k === 2 && Array.isArray(value)) {
          const stop = { seq: null, stop: '', time: null, delay: null, skipped: false, noData: false };
          let arrival = {}, departure = {};
          for (const [s, field] of message(bytes, ...value)) {
            if (s === 1 && !Array.isArray(field)) stop.seq = field;
            else if (s === 4 && Array.isArray(field)) stop.stop = text(bytes, field);
            else if (s === 2 && Array.isArray(field)) arrival = moment(bytes, field);
            else if (s === 3 && Array.isArray(field)) departure = moment(bytes, field);
            else if (s === 5 && !Array.isArray(field)) { stop.skipped = field === 1; stop.noData = field === 2; }
          }
          stop.time = departure.time ?? arrival.time ?? null;
          stop.delay = departure.delay ?? arrival.delay ?? null;
          update.stops.push(stop);
        } else if (k === 5 && !Array.isArray(value)) update.delay = low | 0;
      }
      if (tripID) pushTo(trips, tripID, update);
    }
  }
  return { at, trips };
}

const live = new Map();   // adresse et clé → { at, data } ou { job }
async function liveUpdates(source, key, now = Date.now()) {
  const id = hash(`${source.realtime}|${key}`), known = live.get(id);
  if (known?.data && now - known.at < LIVE_MS) return known.data;
  if (known?.job) return known.job;
  const inURL = source.realtime.includes('{key}');
  const job = fetchBinary(inURL ? source.realtime.replaceAll('{key}', encodeURIComponent(key)) : source.realtime,
    { Accept: 'application/x-protobuf, application/octet-stream;q=0.9, */*;q=0.5', ...(key && source.header && !inURL ? { [source.header]: key } : {}) }, 20000)
    .then(({ bytes }) => decodeTripUpdates(bytes));
  live.set(id, { job });
  try {
    const data = await job;
    live.delete(id);
    if (live.size >= 20) live.delete(live.keys().next().value);
    live.set(id, { at: Date.now(), data });
    return data;
  } catch (error) { live.delete(id); throw error; }
}
/** Le passage prévu `scheduled` d'un trajet à un arrêt, d'après le temps réel : { at, delay } ; { cancelled } ; ou null (pas de nouvelles). */
export function predict(updates, { trip, stop, seq, date, scheduled }) {
  const update = updates?.get(trip)?.find((u) => !u.date || u.date === date);
  if (!update) return null;
  if (update.canceled) return { cancelled: true };
  let before = null;
  for (const s of update.stops) {
    if (s.seq !== null ? s.seq === seq : s.stop === stop) {
      if (s.skipped) return { cancelled: true };
      if (s.noData) return null;
      if (s.time) return { at: s.time, delay: Math.round((s.time - scheduled) / 1000) };
      if (s.delay !== null) return { at: scheduled + s.delay * 1000, delay: s.delay };
      break;
    }
    if (s.seq !== null && s.seq < seq) before = s;
  }
  // Pas de nouvelles de cet arrêt : le retard du dernier arrêt connu avant lui se propage (la règle du GTFS-realtime).
  const delay = before ? (before.noData ? null : before.delay) : update.delay;
  return delay === null || delay === undefined ? null : { at: scheduled + delay * 1000, delay };
}

/**
 * Prochains passages aux arrêts choisis, de `now` à `now + minutes`, par arrêt puis par ligne et direction. `chosen` : les arrêts de la
 * section ([{ id, stop, name, routes }] ; `routes` : « 24, 51 » pour ne garder que ces lignes).
 */
export function upcoming(schedule, chosen, { now = Date.now(), minutes = 60, updates = null } = {}) {
  const zone = schedule.timeZone, today = dayOf(now, zone), until = now + minutes * 60e3;
  const days = [-1, 0, 1].map((n) => shiftDay(today, n)).map((date) => ({ date, start: serviceStart(date, zone),
    active: new Set(Object.entries(schedule.services).filter(([, s]) => runs(s, date)).map(([id]) => id)) }));
  const places = new Map(), entries = chosen.map((x) => ({ x, lines: new Map(), only: new Set(String(x.routes ?? '').split(/[,;\s]+/).map((r) => fold(r)).filter(Boolean)) }));
  for (const entry of entries) pushTo(places, entry.x.stop, entry);
  const add = (targets, row, trip, route, date, scheduled, guessing) => {
    const guess = guessing ? predict(updates, { trip: row[0], stop: row[1], seq: row[3], date, scheduled }) : null;
    const at = guess?.at ?? scheduled;
    if (guess?.cancelled ? scheduled < now - 60e3 || scheduled > until : at < now - 30e3 || at > until) return;
    const sign = row[4] || trip[2] || route[1], key = `${trip[0]}|${sign}`;
    const time = guess?.cancelled ? { at: scheduled, cancelled: true } : { at, scheduled, ...(guess ? { live: true, delay: guess.delay } : {}) };
    for (const entry of targets) {
      if (entry.only.size && !entry.only.has(fold(route[0])) && !entry.only.has(fold(route[1]))) continue;
      let group = entry.lines.get(key);
      if (!group) entry.lines.set(key, group = { route: route[0], name: route[1], color: route[2], text: route[3], type: route[4], headsign: sign, times: [] });
      group.times.push(time);
    }
  };
  for (const row of schedule.times) {
    const trip = schedule.trips[row[0]], targets = places.get(schedule.platforms[row[1]] ?? row[1]), route = trip && schedule.routes[trip[0]];
    if (!targets || !route) continue;
    const repeat = schedule.frequencies[row[0]];
    for (const { date, start, active } of days) {
      if (!active.has(trip[1])) continue;
      if (!repeat) {
        const scheduled = start + row[2] * 1000;
        if (scheduled >= now - PAST_MS && scheduled <= until) add(targets, row, trip, route, date, scheduled, Boolean(updates));
        continue;
      }
      // Un trajet « à fréquence » n'a pas d'heures à lui : le temps réel ne peut pas s'y rapporter.
      const offset = row[2] - repeat.first;
      for (const [from, to, every] of repeat.windows) {
        const low = Math.max(0, Math.ceil(((now - 30e3 - start) / 1000 - offset - from) / every));
        const high = Math.min(Math.floor((to - 1 - from) / every), Math.floor(((until - start) / 1000 - offset - from) / every));
        for (let k = low; k <= high && k - low < 200; k++) add(targets, row, trip, route, date, start + (from + k * every + offset) * 1000, false);
      }
    }
  }
  return entries.map(({ x, lines }) => {
    const info = schedule.stops[x.stop];
    return { id: x.id, stop: x.stop, name: x.name || info?.[0] || '', code: info?.[1] ?? '', ...(info ? {} : { missing: true }),
      lines: [...lines.values()].map((group) => ({ ...group, times: group.times.sort((a, b) => a.at - b.at).slice(0, PER_LINE) })).sort((a, b) => a.times[0].at - b.times[0].at) };
  });
}

/** Données d'une section « Transport en commun ». Tant que l'horaire se prépare : { transit: { preparing: true } }, sans rien attendre. */
export async function fetchTransit(options, { now = Date.now() } = {}) {
  const source = transitSource(options);
  if (!source.gtfs) throw new UserError('Choisissez une société de transport, ou donnez l’adresse de son horaire GTFS');
  checkURL(source.gtfs);
  const feed = feedOf(source.gtfs), chosen = options.stops.filter((x) => x.enabled !== false && x.stop);
  refresh(feed, now);
  const base = { agency: source.name || feed.index?.agency || '', minutes: options.minutes };
  if (!feed.index) {
    if (feed.job) return { transit: { ...base, preparing: true }, sourceErrors: {} };
    throw feed.error ? again(feed.error) : new UserError('Archive GTFS illisible');
  }
  if (!chosen.length) return { transit: { ...base, stops: [] }, sourceErrors: {} };
  const schedule = scheduleOf(feed, [...new Set(chosen.map((x) => x.stop))].sort(), now);
  if (!schedule) return { transit: { ...base, preparing: true }, sourceErrors: {} };
  const sourceErrors = {}, key = String(options.realtimeKey ?? '').trim();
  let updates = null;
  if (source.realtime && (key || !transitNeedsKey(source))) {
    try {
      const data = await liveUpdates(source, key, now);
      if (data.at && now - data.at > STALE_LIVE) sourceErrors.realtime = t('Le temps réel n’est pas à jour (dernières nouvelles il y a {0} min)', Math.round((now - data.at) / 60e3));
      else updates = data.trips;
    } catch (error) {
      if (!(error instanceof UserError)) console.error('Temps réel :', error);
      sourceErrors.realtime = error instanceof UserError ? error.message : t('Erreur interne du serveur');
    }
  }
  const today = dayOf(now, schedule.timeZone);
  return { transit: { ...base, agency: base.agency || schedule.agency, live: Boolean(updates), ...(schedule.lastDay && schedule.lastDay < today ? { expired: schedule.lastDay } : {}),
    stops: upcoming(schedule, chosen, { now, minutes: options.minutes, updates }) }, sourceErrors };
}

/** Arrêts dont le nom, le numéro affiché ou l'identifiant correspond à ces mots : pour les choisir dans les réglages. */
export function searchStops(options, query, now = Date.now()) {
  const source = transitSource(options);
  if (!source.gtfs) throw new UserError('Choisissez une société de transport, ou donnez l’adresse de son horaire GTFS');
  checkURL(source.gtfs);
  const feed = feedOf(source.gtfs);
  refresh(feed, now);
  if (!feed.index) return feed.job ? { state: 'preparing' } : { state: 'failed', error: (feed.error ? again(feed.error) : new UserError('Archive GTFS illisible')).message };
  const words = fold(String(query ?? '').slice(0, 200)).split(/\s+/).filter(Boolean).slice(0, 6);
  const { stops, combos, routes, agency } = feed.index;
  if (!words.length) return { state: 'ready', agency, stops: [] };
  feed.folded ??= stops.map((x) => fold(x[2]));
  const found = [];
  stops.forEach(([id, code], i) => {
    const plain = feed.folded[i], exact = words.length === 1 && (fold(code) === words[0] || fold(id) === words[0]);
    if (!exact && !words.every((w) => plain.includes(w) || (code && fold(code).startsWith(w)))) return;
    found.push({ rank: exact ? 0 : plain.startsWith(words[0]) ? 1 : 2, i });
  });
  found.sort((a, b) => a.rank - b.rank || stops[a.i][2].localeCompare(stops[b.i][2]) || stops[a.i][1].localeCompare(stops[b.i][1], undefined, { numeric: true }));
  return { state: 'ready', agency, more: found.length > 25, stops: found.slice(0, 25).map(({ i }) => {
    const [id, code, name, type, served] = stops[i];
    const lines = served.map((c) => { const [r, sign] = combos[c], route = routes[r]; return { route: route[0], name: route[1], color: route[2], text: route[3], headsign: sign }; })
      .sort((a, b) => a.route.localeCompare(b.route, undefined, { numeric: true }) || a.headsign.localeCompare(b.headsign));
    return { id, code, name, station: type === 1, lines: lines.slice(0, 12), more: Math.max(0, lines.length - 12) };
  }) };
}

/**
 * Ménage : efface les horaires dont plus aucune section ne se sert (`uses` : les réglages de toutes les sections « Transport en
 * commun », de tous les profils), et les horaires d'arrêts qui ne servent plus. Ce qui a moins d'un jour reste.
 */
export function pruneTransit(uses, now = Date.now()) {
  if (!folder) return;
  const wanted = new Map();   // empreinte d'une adresse → { url, lists : les listes d'arrêts voulues }
  for (const options of uses) {
    const { gtfs } = transitSource(options);
    if (!gtfs) continue;
    const id = hash(gtfs);
    if (!wanted.has(id)) wanted.set(id, { url: gtfs, lists: [] });
    wanted.get(id).lists.push([...new Set((options.stops ?? []).filter((x) => x.enabled !== false && x.stop).map((x) => x.stop))].sort());
  }
  for (const name of fs.readdirSync(folder)) {
    const file = path.join(folder, name), use = wanted.get(name.slice(0, 20));
    let age;
    try { age = now - fs.statSync(file).mtimeMs; } catch { continue; }
    if (age < KEEP_MS) continue;
    let keep = Boolean(use) && !/\.(part|tmp)$/.test(name);
    if (keep && name.slice(20).startsWith('-s-')) {
      const version = feeds.get(use.url)?.meta?.version;
      keep = !version || use.lists.some((stops) => path.basename(scheduleFile({ url: use.url }, version, stops)) === name);
    }
    if (!keep) fs.rmSync(file, { force: true });
  }
  for (const [url, feed] of feeds) if (!feed.job && !fs.existsSync(fileOf(url, '.zip')) && now - feed.failedAt >= RETRY_MS) feeds.delete(url);
}
/** Pour les essais : oublie les horaires en mémoire. */
export function forgetTransit() { feeds.clear(); live.clear(); }
