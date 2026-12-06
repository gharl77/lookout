// Home Assistant : états d'entités choisies par le profil, lus avec un jeton d'accès longue durée, courbes et commandes.
// Le jeton reste sur le serveur ; le navigateur ne reçoit que les états.
import { UserError, Refusals, fetchJSON, fetchFile, checkURL, connectionError, settle, Cache } from './util.js';
import { HASS_ACTIONS, completeURL, searcher } from '../public/shared.js';
import { t } from '../public/i18n.js';

const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;

function access(options) {
  const base = completeURL(options.url).replace(/\/+$/, ''), token = String(options.token ?? '').trim();
  if (!base || !token) throw new UserError('Adresse ou jeton Home Assistant manquant');
  checkURL(base);
  return { base, headers: { Authorization: `Bearer ${token}` } };
}

/** Traduit les refus de Home Assistant en messages clairs. */
function explain(error, entity = '') {
  if (error.status === 401 || error.status === 403) return new UserError('Jeton Home Assistant refusé');
  if (error.status === 404 && entity) return new UserError('Entité introuvable : {0}', entity);
  return new UserError('Home Assistant : {0}', error.message);
}

const number = (value) => (value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null);
const words = (list, max, size = 60) => (Array.isArray(list) ? list.map((x) => String(x).slice(0, size)).slice(0, max) : []);
/** Ce qu'on peut régler d'une entité, d'après ce qu'elle annonce (chaque domaine a ses propres indicateurs). */
function controls(domain, attrs, state) {
  const has = (bit) => (Number(attrs.supported_features) & bit) !== 0, range = (min, max, step) => ({ min: number(min), max: number(max), step: number(step) });
  if (domain === 'light') {
    const dims = (Array.isArray(attrs.supported_color_modes) && attrs.supported_color_modes.some((m) => m !== 'onoff')) || attrs.brightness != null;
    return dims ? { level: state === 'on' && number(attrs.brightness) !== null ? Math.max(1, Math.round((attrs.brightness / 255) * 100)) : null, dims } : {};
  }
  if (domain === 'fan') return number(attrs.percentage) === null ? {} : { level: Math.round(attrs.percentage), dims: true };
  if (domain === 'cover') return { level: number(attrs.current_position), stops: has(8) };
  if (domain === 'climate') return { modes: words(attrs.hvac_modes, 8, 30), ...range(attrs.min_temp, attrs.max_temp, attrs.target_temp_step) };
  if (domain === 'vacuum') return { starts: has(8192) || has(1), pauses: has(4), docks: has(16) };
  if (domain === 'lawn_mower') return { starts: has(1), pauses: has(2), docks: has(4) };
  if (domain === 'media_player') return { plays: has(16384) || has(1), skips: has(32), level: has(4) && number(attrs.volume_level) !== null ? Math.round(attrs.volume_level * 100) : null,
    media: [attrs.media_title, attrs.media_artist].filter(Boolean).map(String).join(' — ').slice(0, 120) };
  if (domain === 'number' || domain === 'input_number') return range(attrs.min, attrs.max, attrs.step);
  if (domain === 'select' || domain === 'input_select') return { options: words(attrs.options, 40) };
  if (domain === 'todo') return { adds: has(1), removes: has(2), edits: has(4) };
  return {};
}

const MAX_TODO = 100;
/** Éléments des listes de tâches : entité -> [{ uid, text, done, due }]. Une liste qui ne répond pas n'a que son nombre. */
async function todoItems(base, headers, ids) {
  if (!ids.length) return {};
  try {
    const response = await fetch(`${base}/api/services/todo/get_items?return_response`, { method: 'POST', redirect: 'manual', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ entity_id: ids, status: ['needs_action', 'completed'] }), signal: AbortSignal.timeout(8000) });
    if (!response.ok) return {};
    const said = (await response.json()).service_response ?? {};
    return Object.fromEntries(Object.entries(said).map(([id, list]) => [id, (Array.isArray(list?.items) ? list.items : []).slice(0, 400).map((x) => ({ uid: String(x.uid ?? x.summary ?? '').slice(0, 300), text: String(x.summary ?? '').slice(0, 300), done: x.status === 'completed', due: String(x.due ?? '').slice(0, 30) || null })).filter((x) => x.uid && x.text)]));
  } catch { return {}; }
}

/** Ce que la carte affiche d'une entité : rien d'autre ne quitte le serveur. */
function describe(raw) {
  const attrs = raw.attributes ?? {}, entity = String(raw.entity_id), domain = entity.split('.')[0], state = String(raw.state ?? '').slice(0, 60);
  return { entity, domain, name: String(attrs.friendly_name ?? entity).slice(0, 80), state,
    unit: String(attrs.unit_of_measurement ?? '').slice(0, 12), deviceClass: String(attrs.device_class ?? '').slice(0, 30),
    // Thermostat : température mesurée et consigne. Aspirateur, tondeuse : niveau de batterie.
    current: number(attrs.current_temperature), target: number(attrs.temperature), battery: number(attrs.battery_level),
    changed: Date.parse(raw.last_changed ?? '') || null, action: HASS_ACTIONS[domain] ?? null, ...controls(domain, attrs, state) };
}

// --- Courbes des dernières 24 heures ---
const HISTORY_MS = 10 * 60e3, POINTS = 48, FIRST_WAIT_MS = 1500;
const histories = new Cache(100), asked = new Set();
/** Une valeur par demi-heure, d'après les états enregistrés par Home Assistant (la dernière connue vaut jusqu'à la suivante). */
export function sample(states, from, to) {
  const known = states.map((x) => ({ at: Date.parse(x.last_changed ?? x.last_updated ?? ''), value: number(x.state) })).filter((x) => x.at && x.value !== null).sort((a, b) => a.at - b.at);
  if (known.length < 2) return null;
  const out = [];
  for (let i = 0, k = 0, last = known[0].value; i < POINTS; i++) {
    const end = from + ((i + 1) * (to - from)) / POINTS, seen = [];
    while (k < known.length && known[k].at <= end) { last = known[k].value; seen.push(last); k++; }
    out.push(Number((seen.length ? seen.reduce((n, v) => n + v, 0) / seen.length : last).toPrecision(5)));
  }
  return Math.max(...out) > Math.min(...out) ? out : null;   // une ligne plate n'apprend rien
}
/** Courbes des capteurs d'une section. Elles sont demandées en arrière-plan ; la première fois, les états les attendent un peu. */
async function historyOf(base, headers, ids) {
  const key = `${base}|${ids.join(',')}`, known = histories.get(key, Infinity);
  if ((!known || Date.now() - known.at > HISTORY_MS) && !asked.has(key) && ids.length) {
    asked.add(key);
    const to = Date.now(), from = to - 24 * 3600e3;
    const reading = fetchJSON(`${base}/api/history/period/${new Date(from).toISOString()}?${new URLSearchParams({ filter_entity_id: ids.join(','), end_time: new Date(to).toISOString() })}&minimal_response&no_attributes`, headers, 20000, false, true)
      .then((lists) => {
        const curves = {};
        for (const list of Array.isArray(lists) ? lists : []) { const id = list?.[0]?.entity_id, curve = id && sample(list, from, to); if (curve) curves[id] = curve; }
        histories.set(key, { at: Date.now(), curves });
      })
      .catch(() => histories.set(key, { at: Date.now(), curves: known?.curves ?? {} }))   // historique désactivé ou injoignable : pas de courbe
      .finally(() => asked.delete(key));
    if (!known) {
      let timer;
      await Promise.race([reading, new Promise((resolve) => { timer = setTimeout(resolve, FIRST_WAIT_MS); })]);
      clearTimeout(timer);
    }
  }
  return histories.get(key, Infinity)?.curves ?? {};
}

const refusals = new Refusals();
/** États des entités activées d'une section, dans l'ordre choisi. `fresh` : demandé par la personne. */
export async function fetchHass(options, { fresh = false } = {}) {
  const { base, headers } = access(options), who = [base, headers.Authorization];
  if (!fresh && refusals.recent(who)) throw new UserError('Jeton Home Assistant refusé');
  const wanted = (options.entities ?? []).filter((e) => e.enabled !== false && String(e.entity ?? '').trim());
  if (!wanted.length) throw new UserError('Choisissez au moins une entité dans les réglages de la section');
  const entities = [], sourceErrors = {};
  let mute = false;   // pas même un refus
  const read = async (item) => {
    const id = String(item.entity).trim().toLowerCase();
    if (!ENTITY.test(id)) throw new UserError('Entité invalide : {0}', id);
    try { return await fetchJSON(`${base}/api/states/${id}`, headers, 15000, true, true); } catch (error) {
      if (error.status === 401 || error.status === 403) refusals.note(who);
      mute ||= !error.status;
      throw explain(error, id);
    }
  };
  // Un jeton encore jamais accepté n'est essayé qu'une fois : douze refus d'un coup pourraient faire bannir le serveur.
  const first = refusals.accepted(who) ? [] : await settle(wanted.slice(0, 1), read);
  if (first.length && refusals.recent(who)) throw new UserError('Jeton Home Assistant refusé');
  if (mute) throw new UserError('{0}', first[0].error);   // il ne répond pas : les autres entités attendraient autant pour rien
  const results = [...first, ...await settle(wanted.slice(first.length), read)];
  for (const r of results) {
    if (r.error) sourceErrors[r.item.id] = r.error;
    else entities.push({ id: r.item.id, ...describe(r.value) });
  }
  // Listes de tâches : leurs éléments, à faire d'abord.
  const lists = await todoItems(base, headers, entities.filter((e) => e.domain === 'todo' && e.state !== 'unavailable').map((e) => e.entity));
  for (const e of entities) if (lists[e.entity]) e.items = [...lists[e.entity].filter((x) => !x.done).slice(0, MAX_TODO), ...lists[e.entity].filter((x) => x.done).slice(0, 30)];
  // Une courbe pour chaque capteur qui mesure quelque chose (une valeur avec son unité).
  if (options.showHistory !== false) {
    const curves = await historyOf(base, headers, entities.filter((e) => e.domain === 'sensor' && e.unit && number(e.state) !== null).map((e) => e.entity));
    for (const e of entities) if (curves[e.entity]) e.curve = curves[e.entity];
  }
  if (entities.length) refusals.forget(who);
  // Rien n'a répondu : c'est l'adresse ou le jeton, pas une entité en particulier.
  if (!entities.length) throw new UserError('{0}', Object.values(sourceErrors)[0]);
  return { entities, sourceErrors };
}

/** Entités de Home Assistant qui contiennent le texte cherché (nom ou identifiant), pour le choix dans les réglages. */
export async function searchHass(options, query) {
  const { base, headers } = access(options);
  let all;
  try { all = await fetchJSON(`${base}/api/states`, headers, 15000, true, true); } catch (error) { throw explain(error); }
  if (!Array.isArray(all)) throw new UserError('Réponse inattendue de Home Assistant');
  const match = searcher(query);
  return all.map(describe)
    .filter((e) => !match || match(`${e.name} ${e.entity}`))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    .slice(0, 80)
    .map(({ entity, domain, name, state, unit }) => ({ entity, domain, name, state, unit }));
}

// --- Calendriers ---
const days = new Cache(100);
/** Moment d'un événement : une date seule (journée entière, minuit UTC) ou un instant. */
function moment(value) {
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value?.date ?? '');
  if (date) return { at: Date.UTC(+date[1], +date[2] - 1, +date[3]), allDay: true };
  const at = Date.parse(value?.dateTime ?? (typeof value === 'string' ? value : ''));
  return Number.isFinite(at) ? { at, allDay: false } : null;
}
async function asHome(options, fresh, task) {
  const { base, headers } = access(options), who = [base, headers.Authorization];
  if (!fresh && refusals.recent(who)) throw new UserError('Jeton Home Assistant refusé');
  try {
    const done = await task(base, headers);
    refusals.forget(who);
    return done;
  } catch (error) {
    if (error.status === 401 || error.status === 403) refusals.note(who);
    throw error instanceof UserError && !error.status && !error.transient ? error : explain(error);
  }
}
/** Sans calendrier, Home Assistant ne connaît pas même cette adresse. */
const listCalendars = async (base, headers) => {
  const list = await fetchJSON(`${base}/api/calendars`, headers, 15000, true, true).catch((error) => { if (error.status === 404) return []; throw error; });
  return Array.isArray(list) ? list : [];
};
/** Calendriers que Home Assistant connaît : [{ href: entité, name, color }]. */
export const hassCalendars = (options) => asHome(options, true, async (base, headers) => {
  const list = await listCalendars(base, headers);
  return list.filter((x) => /^calendar\.[a-z0-9_]+$/.test(x?.entity_id ?? '')).slice(0, 60).map((x) => ({ href: x.entity_id, name: String(x.name ?? x.entity_id).slice(0, 120), color: null }));
});
/** Événements des calendriers retenus (tous, si `only` est vide) : { calendars: [{ entity, name, events }], failed }. */
export const hassEvents = (options, only, from, to, { fresh = false } = {}) => asHome(options, fresh, async (base, headers) => {
  const listKey = `${base}|${headers.Authorization}`, known = (fresh ? null : days.get(listKey, 3600e3)) ?? days.set(listKey, await listCalendars(base, headers));
  const wanted = new Set(only), listed = known.filter((x) => /^calendar\.[a-z0-9_]+$/.test(x?.entity_id ?? '') && (!wanted.size || wanted.has(x.entity_id))).slice(0, 60);
  if (!listed.length) throw new UserError(wanted.size ? 'Les calendriers choisis n’existent plus dans Home Assistant' : 'Home Assistant n’a aucun calendrier');
  const range = new URLSearchParams({ start: new Date(from).toISOString(), end: new Date(to).toISOString() });
  const results = await settle(listed, async (x) => {
    const key = `${listKey}|${x.entity_id}|${range}`;
    return (fresh ? null : days.get(key, 60e3)) ?? days.set(key, await fetchJSON(`${base}/api/calendars/${x.entity_id}?${range}`, headers, 15000, true, true));
  });
  const calendars = [];
  let failed = null;
  for (const { item, value, reason } of results) {
    if (!Array.isArray(value)) { failed ??= `${item.name} : ${reason?.message ?? t('Erreur')}`; if (reason?.status === 401) throw reason; continue; }
    const events = value.slice(0, 500).map((e) => {
      const start = moment(e.start), end = moment(e.end);
      return start && { uid: String(e.uid ?? e.summary ?? '').slice(0, 200), title: String(e.summary ?? '').slice(0, 300), start: start.at, end: Math.max(start.at, end?.at ?? start.at + (start.allDay ? 864e5 : 0)), allDay: start.allDay,
        location: String(e.location ?? '').replace(/\s*\n\s*/g, ', ').slice(0, 300), description: String(e.description ?? '') };
    }).filter(Boolean);
    calendars.push({ entity: item.entity_id, name: String(item.name ?? item.entity_id).slice(0, 120), events });
  }
  if (!calendars.length) throw new UserError('{0}', failed);
  return { calendars, failed };
});

/** Calendriers de Home Assistant où l'on peut ajouter un événement : [{ href: entité, name }]. */
export const writableCalendars = (options) => asHome(options, true, async (base, headers) => {
  const list = (await listCalendars(base, headers)).filter((x) => /^calendar\.[a-z0-9_]+$/.test(x?.entity_id ?? '')).slice(0, 60);
  const states = await settle(list, (x) => fetchJSON(`${base}/api/states/${x.entity_id}`, headers, 8000, false, true));
  return states.filter((r) => Number(r.value?.attributes?.supported_features) & 1).map((r) => ({ href: r.item.entity_id, name: String(r.item.name ?? r.item.entity_id).slice(0, 120), color: null }));
});
/** Ajoute un événement à un calendrier de Home Assistant. Il n'offre pas de service pour l'enlever. */
export async function addHassEvent(options, entity, { title, start, end, allDay, location, description }) {
  const { base, headers } = access(options);
  if (!/^calendar\.[a-z0-9_]+$/.test(entity ?? '')) throw new UserError('Entité invalide : {0}', String(entity).slice(0, 80));
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const when = allDay ? { start_date: day(start), end_date: day(Math.max(end, start + 864e5)) } : { start_date_time: new Date(start).toISOString(), end_date_time: new Date(Math.max(end, start + 60e3)).toISOString() };
  let response;
  try {
    response = await fetch(`${base}/api/services/calendar/create_event`, { method: 'POST', redirect: 'manual', headers: { ...headers, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ entity_id: entity, summary: title, ...(description ? { description } : {}), ...(location ? { location } : {}), ...when }) });
  } catch (error) { throw explain(connectionError(error)); }
  if (!response.ok) throw explain(Object.assign(new Error(`HTTP ${response.status}`), { status: response.status }), entity);
  days.clear();
}

// Commandes permises, par domaine : service appelé, et ce qu'il attend comme valeur. Les serrures et les alarmes n'y sont pas.
const within = (value, min, max) => { const n = number(value); if (n === null) throw new UserError('Valeur invalide'); return Math.min(max, Math.max(min, n)); };
const percent = (key, min = 0) => (value) => ({ [key]: Math.round(within(value, min, 100)) });
const textOf = (value) => { const text = String(value ?? '').trim().slice(0, 255); if (!text) throw new UserError('Valeur invalide'); return text; };
const word = (key) => (value) => { const text = String(value ?? '').slice(0, 60); if (!text) throw new UserError('Valeur invalide'); return { [key]: text }; };
const COMMANDS = {
  light: { level: ['turn_on', percent('brightness_pct', 1)] },
  fan: { level: ['set_percentage', percent('percentage')] },
  cover: { open: ['open_cover'], close: ['close_cover'], stop: ['stop_cover'], level: ['set_cover_position', percent('position')] },
  climate: { target: ['set_temperature', (value) => ({ temperature: within(value, -50, 150) })], mode: ['set_hvac_mode', word('hvac_mode')] },
  vacuum: { start: ['start'], pause: ['pause'], dock: ['return_to_base'] },
  lawn_mower: { start: ['start_mowing'], pause: ['pause'], dock: ['dock'] },
  media_player: { play: ['media_play_pause'], next: ['media_next_track'], level: ['volume_set', (value) => ({ volume_level: Math.round(within(value, 0, 100)) / 100 })] },
  number: { value: ['set_value', (value) => ({ value: within(value, -1e9, 1e9) })] },
  input_number: { value: ['set_value', (value) => ({ value: within(value, -1e9, 1e9) })] },
  select: { option: ['select_option', word('option')] },
  input_select: { option: ['select_option', word('option')] },
  todo: { add: ['add_item', (value) => ({ item: textOf(value) })], check: ['update_item', (value) => ({ item: textOf(value?.uid), status: value?.done ? 'completed' : 'needs_action' })], remove: ['remove_item', (value) => ({ item: textOf(value?.uid) })], clear: ['remove_completed_items'] },
};

/**
 * Actionne une entité. Sans `command`, son geste principal (basculer une lumière, lancer une scène…) ; sinon une des
 * commandes de son domaine, avec sa valeur. Seuls les domaines de HASS_ACTIONS et de COMMANDS sont permis.
 */
export async function callHass(options, entity, command = null, value = null) {
  const { base, headers } = access(options);
  const id = String(entity ?? '').trim().toLowerCase(), domain = id.split('.')[0], own = (table) => Object.hasOwn(table, domain);
  const asked = command === null || command === undefined ? own(HASS_ACTIONS) && [HASS_ACTIONS[domain]] : own(COMMANDS) && Object.hasOwn(COMMANDS[domain], command) && COMMANDS[domain][command];
  if (!ENTITY.test(id) || !asked) throw new UserError('Cette entité ne peut pas être actionnée depuis Lookout');
  const [service, build] = asked, data = build ? build(value) : {};
  let response;
  try {
    response = await fetch(`${base}/api/services/${domain}/${service}`, { method: 'POST', redirect: 'manual', headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity_id: id, ...data }), signal: AbortSignal.timeout(8000) });
  } catch (error) { throw explain(connectionError(error)); }
  if (!response.ok) throw explain(Object.assign(new Error(`HTTP ${response.status}`), { status: response.status }), id);
  // Home Assistant répond avant que l'appareil ait changé d'état : on lui laisse un instant.
  await new Promise((resolve) => setTimeout(resolve, 600));
  return { ok: true };
}

/** Image d'une caméra : { bytes, type }. */
export async function cameraImage(options, entity) {
  const { base, headers } = access(options), id = String(entity ?? '').trim().toLowerCase();
  if (!/^camera\.[a-z0-9_]+$/.test(id)) throw new UserError('Entité invalide : {0}', id);
  let found;
  try { found = await fetchFile(`${base}/api/camera_proxy/${id}`, { ...headers, Accept: 'image/*' }, 12000); } catch (error) { throw explain(error, id); }
  if (!/^image\/(jpeg|png|webp|gif|avif)\b/i.test(found.type)) throw new UserError('Cette adresse ne renvoie pas une image');
  return found;
}
