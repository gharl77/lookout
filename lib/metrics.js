// Mesures : des nombres venus de Prometheus, Pi-hole, Portainer ou de n'importe quelle API JSON.
import { createHash } from 'node:crypto';
import { UserError, Cache, settle } from './util.js';
import { baseOf, homeJSON } from './home.js';
import { t } from '../public/i18n.js';

const POINTS = 48, HOURS = 24, MAX_SERIES = 12;
const number = (x) => { if (x === null || x === undefined || x === '') return null; const n = Number(typeof x === 'string' ? x.replace(/\s/g, '').replace(',', '.') : x); return Number.isFinite(n) ? n : null; };
/** « nom:mot de passe » : authentification simple ; sinon un jeton. */
const keyHeaders = (key) => { const text = String(key ?? '').trim(); return !text ? {} : /^[^\s:]+:[^\s]/.test(text) && !/^Bearer\s/i.test(text) ? { Authorization: `Basic ${Buffer.from(text).toString('base64')}` } : { Authorization: /^\w+\s/.test(text) ? text : `Bearer ${text}` }; };

// --- Prometheus ---
/** Étiquettes qui distinguent une série : « plex », « sda1 · /mnt ». */
const label = (metric) => Object.entries(metric ?? {}).filter(([name]) => !['__name__', 'job'].includes(name)).sort(([a], [b]) => Number(b === 'name') - Number(a === 'name') || Number(b === 'instance') - Number(a === 'instance')).map(([, value]) => value).slice(0, 2).join(' · ').slice(0, 60);
async function prometheus(source, items, { fresh, now }) {
  const base = baseOf(source.url), given = { headers: keyHeaders(source.key), insecure: source.insecure, who: source.key ? [base, source.key] : null, fresh };
  const ask = async (path, values) => {
    const answer = await homeJSON(`${base}/api/v1/${path}?${new URLSearchParams(values)}`, given).catch((error) => { throw error.status === 400 || error.status === 422 ? new UserError('Requête refusée par Prometheus') : error; });
    if (answer?.status !== 'success') throw new UserError('Requête refusée par Prometheus');
    return answer.data;
  };
  return settle(items, async (item) => {
    const data = await ask('query', { query: item.query, time: String(now / 1000) }), vector = data.resultType === 'vector' ? data.result : data.resultType === 'scalar' ? [{ metric: {}, value: data.result }] : [];
    const rows = vector.map((x) => ({ label: label(x.metric), value: number(x.value?.[1]) })).filter((x) => x.value !== null);
    if (!rows.length) throw new UserError('Aucune valeur pour cette requête');
    const out = { value: rows[0].value, ...(rows.length > 1 ? { rows: rows.slice(0, MAX_SERIES) } : {}) };
    if (item.display === 'curve') {
      const range = await ask('query_range', { query: item.query, start: String(now / 1000 - HOURS * 3600), end: String(now / 1000), step: String(Math.round((HOURS * 3600) / POINTS)) }).catch(() => null);
      const points = (range?.result?.[0]?.values ?? []).map(([at, y]) => [(at * 1000 - (now - HOURS * 3600e3)) / (HOURS * 3600e3), number(y)]).filter(([, y]) => y !== null);
      if (points.length > 1) out.curve = points.map(([x, y]) => [Math.round(Math.min(1, Math.max(0, x)) * 1000) / 1000, y]);
    }
    return out;
  });
}

// --- Pi-hole ---
const sessions = new Cache(50), opening = new Map(), printOf = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('base64url');
/** Mesures offertes par Pi-hole : [code, valeur d'après la version 6, d'après la version 5]. */
const PIHOLE = { percent: [(s) => s.queries?.percent_blocked, (s) => s.ads_percentage_today], queries: [(s) => s.queries?.total, (s) => s.dns_queries_today], blocked: [(s) => s.queries?.blocked, (s) => s.ads_blocked_today], clients: [(s) => s.clients?.active, (s) => s.unique_clients], domains: [(s) => s.gravity?.domains_being_blocked, (s) => s.domains_being_blocked] };
async function pihole(source, items, { fresh }) {
  const base = baseOf(source.url).replace(/\/admin$/, ''), who = [base, source.key], print = printOf(...who), given = { insecure: source.insecure, fresh };
  /**
   * Session ouverte avec le mot de passe ; sans mot de passe, il n'en faut pas. Elle sert tant que Pi-hole l'accepte : il n'en permet
   * que quelques-unes à la fois, et une session de plus à chaque actualisation finirait par bloquer sa propre interface.
   */
  const open = async () => {
    if (!source.key) return {};
    const known = sessions.get(print, Infinity);
    if (known) return known;
    if (!opening.has(print)) {
      opening.set(print, homeJSON(`${base}/api/auth`, { ...given, method: 'POST', json: { password: source.key }, who }).then((answer) => {
        if (!answer?.session?.valid) throw Object.assign(new UserError('Clé refusée'), { status: 401 });
        return sessions.set(print, answer.session.sid ? { 'X-FTL-SID': answer.session.sid } : {});
      }).finally(() => opening.delete(print)));
    }
    return opening.get(print);
  };
  let stats, old = false;
  const read = async () => homeJSON(`${base}/api/stats/summary`, { ...given, headers: await open() });
  try { stats = await read(); } catch (error) {
    if (error.status === 401 && source.key && sessions.get(print, Infinity)) { sessions.set(print, null); stats = await read(); }   // session échue
    else if (error.status === 404) { old = true; stats = await homeJSON(`${base}/admin/api.php?${new URLSearchParams({ summaryRaw: '', ...(source.key ? { auth: source.key } : {}) })}`, given); }
    else throw error;
  }
  return settle(items, async (item) => {
    const value = number(PIHOLE[item.query]?.[old ? 1 : 0](stats ?? {}));
    if (value === null) throw new UserError('Mesure inconnue');
    return { value };
  });
}

// --- Portainer ---
async function portainer(source, items, { fresh }) {
  const base = baseOf(source.url), given = { headers: { 'X-API-Key': source.key }, insecure: source.insecure, who: [base, source.key], fresh };
  const endpoints = await homeJSON(`${base}/api/endpoints`, given);
  if (!Array.isArray(endpoints)) throw new UserError('Réponse inattendue de ce service');
  const lists = await settle(endpoints.slice(0, 10), (x) => homeJSON(`${base}/api/endpoints/${Number(x.Id)}/docker/containers/json?all=1`, given));
  if (lists.length && lists.every((r) => r.error)) throw new UserError('{0}', lists[0].error);
  const all = lists.flatMap((r) => (Array.isArray(r.value) ? r.value : [])).map((c) => ({ name: String(c.Names?.[0] ?? '').replace(/^\//, ''), state: String(c.State ?? ''), status: String(c.Status ?? '').slice(0, 80), sick: /unhealthy/i.test(c.Status ?? '') }));
  const COUNTS = { running: (c) => c.state === 'running', stopped: (c) => c.state !== 'running', unhealthy: (c) => c.sick, total: () => true };
  return settle(items, async (item) => {
    const named = /^container:(.+)$/i.exec(item.query.trim())?.[1].trim().toLowerCase();
    if (named) {
      const c = all.find((x) => x.name.toLowerCase() === named);
      if (!c) throw new UserError('Conteneur introuvable : {0}', named);
      return { value: c.state === 'running' && !c.sick ? 1 : 0, text: c.sick ? t('En difficulté') : c.state === 'running' ? t('En marche') : c.state === 'paused' ? t('En pause') : t('Arrêté'), detail: c.status };
    }
    const match = COUNTS[item.query.trim().toLowerCase()];
    if (!match) throw new UserError('Mesure inconnue');
    const list = all.filter(match);
    return { value: list.length, ...(item.query !== 'running' && item.query !== 'total' && list.length ? { detail: list.slice(0, 6).map((c) => c.name).join(', ') + (list.length > 6 ? '…' : '') } : {}) };
  });
}

// --- API JSON ---
/** Valeur à un chemin : « data.temp », « 0.value », « results[0].value ». */
export const valueAt = (data, path) => String(path ?? '').replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean).reduce((x, key) => (x === null || x === undefined ? undefined : x[key]), data);
async function json(source, items, { fresh }) {
  const data = await homeJSON(baseOf(source.url), { headers: keyHeaders(source.key), insecure: source.insecure, who: source.key ? [source.url, source.key] : null, fresh });
  return settle(items, async (item) => {
    const found = valueAt(data, item.query), value = typeof found === 'boolean' ? Number(found) : number(found);
    if (value === null) { if (typeof found === 'string' && found) return { value: null, text: found.slice(0, 60) }; throw new UserError('Aucune valeur à « {0} »', item.query || '—'); }
    return { value };
  });
}

// Courbes de ce qui n'a pas d'historique : ce que Lookout a lui-même relevé depuis son démarrage, une fois par quart d'heure au plus.
const past = new Cache(400);
function remembered(key, value, now) {
  const list = (past.get(key, Infinity) ?? []).filter(([at]) => now - at < HOURS * 3600e3);
  if (!list.length || now - list.at(-1)[0] >= 10 * 60e3) list.push([now, value]);
  past.set(key, list);
  return list.length > 2 ? list.map(([at, y]) => [Math.round(((at - (now - HOURS * 3600e3)) / (HOURS * 3600e3)) * 1000) / 1000, y]) : null;
}

const READERS = { prometheus, pihole, portainer, json };
/** Données de la carte : { metrics: [{ id, value, text, detail, rows, curve }], sourceErrors }. `sourceErrors` : par source, ou par mesure. */
export async function fetchMetrics(options, { fresh = false, now = Date.now() } = {}) {
  const sources = new Map((options.sources ?? []).filter((x) => x.enabled !== false && x.url.trim()).map((x) => [x.id, x])), items = (options.items ?? []).filter((x) => x.enabled !== false && sources.has(x.source));
  if (!sources.size) throw new UserError('Ajoutez une source dans les réglages de la section');
  if (!items.length) throw new UserError('Ajoutez une mesure dans les réglages de la section');
  const used = [...sources.values()].filter((s) => items.some((x) => x.source === s.id)), known = new Map(), sourceErrors = {};
  const read = await settle(used, (s) => READERS[s.type](s, items.filter((x) => x.source === s.id), { fresh, now }));
  for (const r of read) {
    if (r.error) { sourceErrors[r.item.id] = r.error; continue; }
    for (const x of r.value) if (x.error) sourceErrors[x.item.id] = x.error; else known.set(x.item.id, x.value);
  }
  if (!known.size) throw new UserError('{0}', Object.values(sourceErrors)[0] ?? t('Aucune valeur'));
  return { metrics: items.filter((x) => known.has(x.id)).map((x) => {
    const value = known.get(x.id), source = sources.get(x.source);
    if (x.display === 'curve' && !value.curve && value.value !== null) { const curve = remembered(printOf(source.url, source.key, x.query), value.value, now); if (curve) value.curve = curve; }
    return { id: x.id, ...value };
  }), sourceErrors };
}

/** Ce qu'une source peut donner, pour aider à choisir : les conteneurs de Portainer. */
export async function metricChoices(source) {
  if (source.type !== 'portainer') return [];
  const base = baseOf(source.url), given = { headers: { 'X-API-Key': source.key }, insecure: source.insecure, fresh: true };
  const endpoints = await homeJSON(`${base}/api/endpoints`, given);
  const lists = await settle((Array.isArray(endpoints) ? endpoints : []).slice(0, 10), (x) => homeJSON(`${base}/api/endpoints/${Number(x.Id)}/docker/containers/json?all=1`, given));
  return [...new Set(lists.flatMap((r) => (Array.isArray(r.value) ? r.value : [])).map((c) => String(c.Names?.[0] ?? '').replace(/^\//, '')).filter(Boolean))].sort();
}
