// Mesures : des nombres venus de Prometheus, Pi-hole, Portainer ou de n'importe quelle API JSON.
import { createHash } from 'node:crypto';
import { UserError, Cache, settle } from './util.js';
import { baseOf, homeJSON } from './home.js';
import { t } from '../public/i18n.js';
import { REAL_DISKS } from '../public/metric-presets.js';

const POINTS = 48, HOURS = 24, MAX_SERIES = 12;
const number = (x) => { if (x === null || x === undefined || x === '') return null; const n = Number(typeof x === 'string' ? x.replace(/\s/g, '').replace(',', '.') : x); return Number.isFinite(n) ? n : null; };
/** « nom:mot de passe » : authentification simple ; sinon un jeton. */
const keyHeaders = (key) => { const text = String(key ?? '').trim(); return !text ? {} : /^[^\s:]+:[^\s]/.test(text) && !/^Bearer\s/i.test(text) ? { Authorization: `Basic ${Buffer.from(text).toString('base64')}` } : { Authorization: /^\w+\s/.test(text) ? text : `Bearer ${text}` }; };

// --- Prometheus ---
/** Étiquettes qui distinguent une série : « plex », « sda1 · /mnt ». */
const label = (metric) => Object.entries(metric ?? {}).filter(([name]) => !['__name__', 'job'].includes(name)).sort(([a], [b]) => Number(b === 'name') - Number(a === 'name') || Number(b === 'instance') - Number(a === 'instance')).map(([, value]) => value).slice(0, 2).join(' · ').slice(0, 60);
// Le nom d'une ligne : la première de ces étiquettes qui distingue toutes les séries. Le nom donné à une machine dans Prometheus (« job »)
// passe avant son adresse (« instance »), qui n'est qu'un numéro.
const NAMING = ['name', 'job', 'nodename', 'hostname', 'mountpoint', 'volume', 'device', 'container', 'instance'];
const distinctBy = (series, keys) => keys.find((name) => { const values = series.map((x) => String(x.metric?.[name] ?? '')); return values.every(Boolean) && new Set(values).size === values.length; });
export function rowLabels(series) {
  // Des disques : leur nom, et celui de leur machine s'il faut les distinguer (« NAS · /volume1 »).
  if (series.length > 1 && series.every((x) => x.metric?.mountpoint)) {
    const disks = series.map((x) => diskName(x.metric)), machine = distinctBy(series, ['job', 'nodename', 'hostname', 'instance']);
    if (new Set(disks).size === disks.length) return disks.map((x) => x.slice(0, 60));
    return series.map((x, i) => `${machine ? x.metric[machine] : label(x.metric)} · ${disks[i]}`.slice(0, 60));
  }
  const key = series.length > 1 && distinctBy(series, NAMING);
  return series.map((x) => (key ? String(x.metric[key]).slice(0, 60) : label(x.metric)));
}

// --- Disques (node_exporter) ---
// Un même disque peut être monté à plusieurs endroits : les partages d'un NAS (« /share/Media », « /share/Video ») sont son volume de données ;
// les fichiers qu'une extension de Home Assistant voit (« /etc/hosts ») viennent de sa partition de données.
const SAYS_MORE = /^\/(volume\d*|mnt|media|data|srv|home|share)(\/|$)/;
const diskRank = (mountpoint) => (mountpoint === '/' ? 0 : SAYS_MORE.test(mountpoint) ? 1 : mountpoint.startsWith('/etc/') ? 3 : 2);
/** Le nom d'un disque : son point de montage, ou son périphérique (« sda7 ») quand il n'est monté que comme un fichier de /etc. */
export const diskName = (metric) => { const where = String(metric?.mountpoint ?? ''); return where.startsWith('/etc/') ? String(metric.device ?? where).replace(/^\/dev\/(mapper\/)?/, '') : where; };
/** Une ligne par disque : celle de son point de montage le plus parlant (« / », puis « /volume1 », « /mnt/… », puis le plus court). */
export function oneRowPerDisk(series) {
  if (series.length < 2 || !series.every((x) => x.metric?.mountpoint && x.metric?.device)) return series;
  const best = new Map();
  for (const x of series) {
    const key = `${x.metric.instance ?? ''}|${x.metric.device}`, known = best.get(key), rank = diskRank(x.metric.mountpoint);
    if (!known || rank < diskRank(known.metric.mountpoint) || (rank === diskRank(known.metric.mountpoint) && x.metric.mountpoint.length < known.metric.mountpoint.length)) best.set(key, x);
  }
  return series.filter((x) => [...best.values()].includes(x));
}
async function prometheus(source, items, { fresh, now }) {
  const base = baseOf(source.url), given = { headers: keyHeaders(source.key), insecure: source.insecure, who: source.key ? [base, source.key] : null, fresh };
  const ask = async (path, values) => {
    const answer = await homeJSON(`${base}/api/v1/${path}?${new URLSearchParams(values)}`, given).catch((error) => { throw error.status === 400 || error.status === 422 ? new UserError('Requête refusée par Prometheus') : error; });
    if (answer?.status !== 'success') throw new UserError('Requête refusée par Prometheus');
    return answer.data;
  };
  return settle(items, async (item) => {
    const data = await ask('query', { query: item.query, time: String(now / 1000) }), vector = oneRowPerDisk((data.resultType === 'vector' ? data.result : data.resultType === 'scalar' ? [{ metric: {}, value: data.result }] : []).filter((x) => number(x.value?.[1]) !== null));
    const names = rowLabels(vector), rows = vector.map((x, i) => ({ label: names[i], value: number(x.value?.[1]) }));
    if (!rows.length) throw new UserError('Aucune valeur pour cette requête');
    // Plusieurs lignes (une par machine, par disque…) : les seuils et l'alerte jugent la pire.
    const worst = rows.reduce((a, b) => ((item.below ? b.value < a.value : b.value > a.value) ? b : a));
    const out = { value: rows.length > 1 ? worst.value : rows[0].value, ...(rows.length > 1 ? { rows: rows.slice(0, MAX_SERIES), worst: worst.label } : {}) };
    if (rows.length === 1 && vector[0].metric?.mountpoint) out.detail = diskName(vector[0].metric);   // le disque le plus plein dit lequel il est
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

// --- MySpeed ---
// Les derniers tests de vitesse, du plus récent au plus ancien ; un mot de passe, s'il y en a un, part dans l'en-tête que MySpeed lit.
const SPEED = { download: 'download', upload: 'upload', ping: 'ping', jitter: 'jitter' };
const SPEED_PAGE = 500, SPEED_PAGES = 4, SPEED_POINTS = 96;
async function myspeed(source, items, { fresh, now }) {
  const base = baseOf(source.url), key = String(source.key ?? ''), given = { headers: key ? { 'x-password': encodeURIComponent(key) } : {}, insecure: source.insecure, who: key ? [base, key] : null, fresh };
  // Sans courbe, les derniers tests suffisent (le plus récent peut avoir échoué). Avec une courbe, toute la journée : MySpeed donne ses tests du
  // plus récent au plus ancien, par pages ; on s'arrête au premier qui a plus de 24 heures.
  const curve = items.some((x) => x.display === 'curve'), list = [];
  let afterId = null;
  for (let page = 0; page < (curve ? SPEED_PAGES : 1); page++) {
    const batch = await homeJSON(`${base}/api/speedtests?${new URLSearchParams({ limit: String(curve ? SPEED_PAGE : 10), ...(afterId ? { afterId: String(afterId) } : {}) })}`, given);
    if (!Array.isArray(batch)) throw new UserError('Réponse inattendue de ce service');
    list.push(...batch);
    const oldest = batch.at(-1);
    if (batch.length < SPEED_PAGE || !Number.isInteger(oldest?.id) || now - (Date.parse(oldest.created ?? '') || 0) > HOURS * 3600e3) break;
    afterId = oldest.id;
  }
  const tests = list.filter((x) => x && !x.error && number(x.download) !== null).map((x) => ({ ...x, at: Date.parse(x.created ?? '') || null }));
  if (!tests.length) throw new UserError('Aucun test de vitesse pour le moment');
  return settle(items, async (item) => {
    const field = SPEED[item.query.trim().toLowerCase()];
    if (!field) throw new UserError('Mesure inconnue');
    const value = number(tests[0][field]);
    if (value === null) throw new UserError('Aucune valeur pour cette mesure');
    const out = { value };
    if (item.display === 'curve') {
      let points = tests.filter((x) => x.at && now - x.at <= HOURS * 3600e3 && number(x[field]) !== null).reverse().map((x) => [Math.round(((x.at - (now - HOURS * 3600e3)) / (HOURS * 3600e3)) * 1000) / 1000, number(x[field])]);
      // Un test toutes les cinq minutes en fait près de trois cents : la courbe en garde une centaine, régulièrement espacés.
      if (points.length > SPEED_POINTS) { const step = (points.length - 1) / (SPEED_POINTS - 1); points = Array.from({ length: SPEED_POINTS }, (_, i) => points[Math.round(i * step)]); }
      if (points.length > 1) out.curve = points;
    }
    return out;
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

const READERS = { prometheus, pihole, portainer, myspeed, json };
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

// Machines suivies par un Prometheus : Linux (node_exporter) et Windows (windows_exporter). Une valeur d'étiquette est protégée avant d'entrer
// dans une requête.
const GENERIC_JOBS = /^(node|nodes|node[-_]?exporter|windows|windows[-_]?exporter|prometheus|integrations\/.*)$/i;
const quoted = (value) => `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
/**
 * Les machines : [{ kind, name, job, instance, matcher, missing }], triées par nom. `matcher` désigne la machine dans une requête ; `missing`, ce
 * qu'elle ne donne pas (« temperature », « disk » : pas de capteur, pas de disque « / »), d'après `has` : { temperature, disk }, des listes d'instances.
 */
export function machinesOf(node, windows, has = null) {
  const all = [...node.map((x) => ({ kind: 'node', metric: x.metric ?? {} })), ...windows.map((x) => ({ kind: 'windows', metric: x.metric ?? {} }))].filter((x) => x.metric.instance);
  const jobs = new Map();
  for (const { metric } of all) jobs.set(metric.job, (jobs.get(metric.job) ?? 0) + 1);
  const seen = new Set();
  return all.filter(({ kind, metric }) => !seen.has(`${kind}|${metric.instance}`) && seen.add(`${kind}|${metric.instance}`)).map(({ kind, metric }) => {
    const own = metric.job && jobs.get(metric.job) === 1 && !GENERIC_JOBS.test(metric.job), host = metric.nodename || metric.hostname;
    const missing = kind === 'node' && has ? Object.entries(has).filter(([, list]) => !list.some((x) => x.metric?.instance === metric.instance)).map(([what]) => what) : [];
    return { kind, name: String(own ? metric.job : host || metric.instance.replace(/:\d+$/, '')).slice(0, 60), job: metric.job ?? '', instance: metric.instance, matcher: `instance=${quoted(metric.instance)}`, missing };
  }).sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
}

/**
 * Ce qu'une source peut donner, pour aider à choisir : les conteneurs de Portainer ; d'un Prometheus, { machines, containers } — ses machines,
 * et s'il a des mesures de conteneurs (cAdvisor).
 */
export async function metricChoices(source) {
  if (source.type === 'prometheus') {
    const base = baseOf(source.url), given = { headers: keyHeaders(source.key), insecure: source.insecure, fresh: true };
    const ask = async (query) => { const answer = await homeJSON(`${base}/api/v1/query?${new URLSearchParams({ query })}`, given); return answer?.status === 'success' && Array.isArray(answer.data?.result) ? answer.data.result : []; };
    const [node, windows, temperature, disk, containers] = await Promise.all([ask('node_uname_info'), ...['count by (job, instance) (windows_os_info)', 'count by (instance) (node_hwmon_temp_celsius)',
      `count by (instance) (node_filesystem_size_bytes{${REAL_DISKS}})`, 'count(container_cpu_usage_seconds_total)'].map((query) => ask(query).catch(() => []))]);
    return { machines: machinesOf(node, windows, { temperature, disk }), containers: containers.length > 0 };
  }
  if (source.type !== 'portainer') return [];
  const base = baseOf(source.url), given = { headers: { 'X-API-Key': source.key }, insecure: source.insecure, fresh: true };
  const endpoints = await homeJSON(`${base}/api/endpoints`, given);
  const lists = await settle((Array.isArray(endpoints) ? endpoints : []).slice(0, 10), (x) => homeJSON(`${base}/api/endpoints/${Number(x.Id)}/docker/containers/json?all=1`, given));
  return [...new Set(lists.flatMap((r) => (Array.isArray(r.value) ? r.value : [])).map((c) => String(c.Names?.[0] ?? '').replace(/^\//, '')).filter(Boolean))].sort();
}
