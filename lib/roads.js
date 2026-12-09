// Québec 511 : l'état des routes l'hiver, les fermetures et les chantiers, le long d'un trajet (données ouvertes du ministère des
// Transports, sans clé). Sans réponse de ce service, le trajet s'affiche quand même.
import { fetchJSON, Cache } from './util.js';
import { wallToUTC } from './calendar.js';
import { inQuebec } from '../public/shared.js';
import { getLang } from '../public/i18n.js';

const SERVICE = 'https://ws.mapserver.transports.gouv.qc.ca/swtq?service=wfs&version=2.0.0&request=getfeature&srsname=EPSG:4326&outputformat=geojson&typename=ms:';
const LAYERS = { conditions: ['conditions_routieres', 10 * 60e3], events: ['evenements', 5 * 60e3], works: ['chantiers_mtmdet', 30 * 60e3] };
const layers = new Cache(5), asking = new Map();
const KEPT_MS = 2 * 3600e3;
/** Éléments d'une couche, gardés le temps qu'il faut ; ceux d'avant si le service ne répond pas. */
async function layer(name) {
  const [type, fresh] = LAYERS[name], known = layers.get(name, fresh);
  if (known) return known;
  if (!asking.has(name)) asking.set(name, fetchJSON(`${SERVICE}${type}`, {}, 12000, false).then((data) => layers.set(name, (data.features ?? []).filter((f) => f.geometry?.coordinates?.length))).finally(() => asking.delete(name)));
  try { return await asking.get(name); } catch { return layers.get(name, KEPT_MS) ?? []; }
}

// Le plan est découpé en cases d'environ 130 m : un point est « sur le trajet » si sa case, ou une voisine, est traversée.
const CELL = 0.0012, STEP = 0.0008;
const columnOf = (lon) => Math.floor(lon / CELL / 1.4), rowOf = (lat) => Math.floor(lat / CELL), cellOf = (lon, lat) => `${columnOf(lon)}|${rowOf(lat)}`;
/** Direction d'un segment, sans son sens : de 0 à 180 degrés. */
const heading = ([x0, y0], [x1, y1]) => ((Math.atan2(y1 - y0, (x1 - x0) * Math.cos((y0 * Math.PI) / 180)) * 180) / Math.PI + 360) % 180;
/** Cases que traverse un trajet ([[longitude, latitude], …]) et leurs voisines, avec la direction qu'il y prend. */
function cellsOf(path) {
  const cells = new Map();
  for (let i = 1; i < path.length; i++) {
    const [x0, y0] = path[i - 1], [x1, y1] = path[i], n = Math.max(1, Math.ceil(Math.hypot((x1 - x0) / 1.4, y1 - y0) / STEP));
    for (let k = 0; k <= n; k++) {
      const column = columnOf(x0 + ((x1 - x0) * k) / n), row = rowOf(y0 + ((y1 - y0) * k) / n);
      if (cells.has(`${column}|${row}`) && k > 0 && k < n) continue;
      const way = x0 === x1 && y0 === y1 ? null : heading(path[i - 1], path[i]);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (!cells.has(`${column + a}|${row + b}`) || (!a && !b)) cells.set(`${column + a}|${row + b}`, way);
    }
  }
  return cells;
}
const lines = (geometry) => (geometry.type === 'LineString' ? [geometry.coordinates] : geometry.type === 'MultiLineString' ? geometry.coordinates : geometry.type === 'Point' ? [[geometry.coordinates]] : []);
/** Longueur d'une ligne qui se trouve sur le trajet, et sa longueur totale, en kilomètres. */
function shared(geometry, cells) {
  let on = 0, total = 0, touches = false;
  for (const line of lines(geometry)) {
    for (let i = 0; i < line.length; i++) {
      const [x, y] = line[i], here = cells.has(cellOf(x, y));
      touches ||= here;
      if (!i) continue;
      const [px, py] = line[i - 1], km = Math.hypot((x - px) * 111.32 * Math.cos((y * Math.PI) / 180), (y - py) * 110.57);
      total += km;
      if (here && cells.has(cellOf(px, py))) on += km;
    }
  }
  return { on, total, touches };
}

/** Une rue qui croise le trajet, par un pont ou un viaduc, n'en fait pas partie. */
function crosses(geometry, cells) {
  for (const line of lines(geometry)) {
    const first = line[0], last = line.at(-1);
    if (!first || Math.hypot((last[0] - first[0]) * 78, (last[1] - first[1]) * 111) < 0.02) continue;   // vingt mètres : sans direction
    const at = line.find(([x, y]) => cells.has(cellOf(x, y))), way = at && cells.get(cellOf(at[0], at[1]));
    if (way === null || way === undefined) continue;
    const turn = Math.abs(way - heading(first, last));
    return Math.min(turn, 180 - turn) > 40;
  }
  return false;
}

const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const shorten = (text, max) => (text.length > max ? `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : text);
const moment = (text) => { const m = /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2})/.exec(text ?? ''); return m ? wallToUTC(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]), 'America/Toronto') : null; };

/**
 * Ce qu'il y a à savoir d'un trajet : [{ level, text }], le plus grave d'abord. `level` : 3 pour une fermeture, 2 pour une chaussée
 * enneigée ou glacée, 1 pour le reste. `path` : [[longitude, latitude], …].
 */
export async function roadNotices(path, now = Date.now()) {
  if (!Array.isArray(path) || path.length < 2 || !path.some(([lon, lat]) => inQuebec(lat, lon))) return [];
  const [conditions, events, works] = await Promise.all(['conditions', 'events', 'works'].map(layer)), cells = cellsOf(path), en = getLang() === 'en', out = [];
  // L'état de la chaussée, réuni par route et par état.
  const surfaces = new Map();
  for (const { geometry, properties: p } of conditions) {
    const code = String(p.CodeEtatChaussee ?? ''), bare = /^(Ds|Dm)$/i.test(code), clear = p.CodeVisibilite === 'B' || !p.CodeVisibilite;
    if ((bare && clear) || now - (Date.parse(p.EnVigueurDepuis ?? '') || now) > 36 * 3600e3) continue;
    const { on, total } = shared(geometry, cells);
    if (on < 1.5 && on < total * 0.4) continue;
    const road = clean(p.NomRoute) || (p.NumeroRoute ? `${en ? 'route' : 'route'} ${p.NumeroRoute}` : '');
    const said = [!bare && clean(en ? p.DescriptionEtatChausseeEN : p.DescriptionEtatChausseeFR), !clear && (en ? `visibility: ${clean(p.DescriptionVisibiliteEN)}` : `visibilité : ${clean(p.DescriptionVisibiliteFR)}`)].filter(Boolean).join(', ').toLowerCase();
    const key = `${road}|${said}`, known = surfaces.get(key) ?? { road, said, km: 0, level: bare || /^P/i.test(code) ? 1 : 2 };
    known.km += on;
    surfaces.set(key, known);
  }
  for (const s of [...surfaces.values()].sort((a, b) => b.level - a.level || b.km - a.km)) out.push({ level: s.level, text: `${s.road.charAt(0).toUpperCase()}${s.road.slice(1)} : ${s.said}${s.km >= 5 ? ` (${Math.round(s.km)} km)` : ''}` });
  for (const { geometry, properties: p } of events) {
    const what = clean(p.entrave);
    if (!what || /hivernale/i.test(`${p.cause}`) || !shared(geometry, cells).touches || crosses(geometry, cells)) continue;
    out.push({ level: /^fermeture$|ferm(é|ée|eture) complète|route fermée|pont fermé/i.test(what) ? 3 : 2, text: shorten([what, clean(p.localisation), clean(p.cause)].filter(Boolean).join(' — '), 160) });
  }
  for (const { geometry, properties: p } of works) {
    const from = moment(p.debut), to = moment(p.fin), what = clean(p.entrave);
    if (!/^majeure/i.test(p.entraveType ?? '') || (from && from > now) || (to && to < now) || /^accès/i.test(what) || /aucune/i.test(what)) continue;
    const { on, total, touches } = shared(geometry, cells);
    if (!touches || (total > 0.5 && on < total * 0.3) || crosses(geometry, cells)) continue;
    out.push({ level: /fermé|fermeture complète/i.test(what) && /en tout temps/i.test(what) ? 3 : 1, text: shorten([what, clean(p.localisation)].filter(Boolean).join(' — '), 160) });
  }
  return out.sort((a, b) => b.level - a.level).slice(0, 6);
}
