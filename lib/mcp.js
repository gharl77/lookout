// Serveur MCP (Model Context Protocol) : un assistant comme Claude lit le tableau de bord d'un profil (nouvelles, météo, agenda,
// listes) et peut ajouter à ses listes, à son agenda ou à « À lire plus tard ». Transport « Streamable HTTP » sans session : chaque
// demande POST porte un message JSON-RPC et reçoit sa réponse en JSON. La clé MCP d'un profil (Réglages → Mon compte) ne permet
// rien d'autre que ces outils. Les descriptions des outils sont en anglais : elles s'adressent au modèle, pas à la personne.
import { UserError } from './util.js';
import { redact } from './secrets.js';
import { t } from '../public/i18n.js';
import { WMO_LABELS, LIMITS, LOCAL_KINDS, articleSection, articleFilter, alertName, dayIn, fold, noteItem, searcher, trimNotes } from '../public/shared.js';
import { dueState, nextDue, moveDue } from '../public/due.js';

/** Versions du protocole comprises, de la plus récente à la plus ancienne. */
export const MCP_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];

const text = (description, extra = {}) => ({ type: 'string', description, ...extra });
const count = (description, maximum) => ({ type: 'integer', minimum: 1, maximum, description });
const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const NONE = { type: 'object', properties: {} };
export const TOOLS = [
  { name: 'get_briefing', title: 'Briefing', annotations: READ, inputSchema: NONE,
    description: 'What matters right now on the Lookout dashboard: current weather and the forecast with alerts, the next 24 hours of appointments, tasks due today or late, and the top news stories (those the most outlets cover). Start here for “what’s up today?”.' },
  { name: 'list_sections', title: 'Sections', annotations: READ, inputSchema: NONE,
    description: 'Pages and sections (cards) of the dashboard, with their id, title and kind (feed, weather, calendar, notes, sports, stocks…). Give an id or a title to read_section.' },
  { name: 'read_section', title: 'Read a section', annotations: READ,
    inputSchema: { type: 'object', properties: { section: text('Section id or title (see list_sections)'), limit: count('How many articles or items at most (default 15)', 50) }, required: ['section'] },
    description: 'Content of one dashboard section, as its card shows it: the articles of a news feed (title, source, date, link, read or not), the weather, appointments, list items, scores, quotes… A mail section shows the senders and subjects of unread messages.' },
  { name: 'search_articles', title: 'Search articles', annotations: READ,
    inputSchema: { type: 'object', properties: { query: text('Words to look for'), limit: count('How many results at most (default 20)', 50) }, required: ['query'] },
    description: 'Find articles in all the news feeds of the dashboard, the reading list and the reading history, by the words of their title or summary. Accents and case do not matter.' },
  { name: 'get_agenda', title: 'Agenda', annotations: READ,
    inputSchema: { type: 'object', properties: { days: count('How many days ahead (default 7)', 31) } },
    description: 'Upcoming appointments from all the calendar sections (Google, iCloud, Outlook, CalDAV, Home Assistant…), in order. Times are local to the server’s time zone.' },
  { name: 'get_lists', title: 'Lists and notes', annotations: READ, inputSchema: NONE,
    description: 'The notes and checklists of the dashboard (groceries, to-dos…), with each item’s id, text, done state and due date.' },
  { name: 'get_reading_list', title: 'Reading list', annotations: READ,
    inputSchema: { type: 'object', properties: { limit: count('How many articles at most (default 30)', 100) } },
    description: 'Articles kept “for later”, newest first, with their labels.' },
  { name: 'add_list_item', title: 'Add to a list', annotations: WRITE,
    inputSchema: { type: 'object', properties: { list: text('List id or title (see get_lists); may be left out when there is only one list'), text: text('The item, as it should read', { maxLength: 300 }), due: text('Due date, YYYY-MM-DD (optional)', { pattern: '^\\d{4}-\\d{2}-\\d{2}$' }) }, required: ['text'] },
    description: 'Add an item to a checklist of the dashboard, for example the grocery list.' },
  { name: 'check_list_item', title: 'Check off an item', annotations: { ...WRITE, idempotentHint: true },
    inputSchema: { type: 'object', properties: { list: text('List id or title (optional)'), item: text('Item id, or its text'), done: { type: 'boolean', description: 'false to uncheck it (default true)' } }, required: ['item'] },
    description: 'Mark a checklist item as done, or not done again. An item that repeats moves to its next date instead.' },
  { name: 'save_for_later', title: 'Save for later', annotations: { ...WRITE, openWorldHint: true },
    inputSchema: { type: 'object', properties: { url: text('Address of the page (http or https)'), title: text('Its title, if known (optional)'), label: text('A label to file it under (optional)', { maxLength: 30 }) }, required: ['url'] },
    description: 'Keep a web page in the reading list (“À lire plus tard”), with its text when the site allows it.' },
  { name: 'add_event', title: 'Add an appointment', annotations: WRITE,
    inputSchema: { type: 'object', properties: { title: text('What it is'), start: text('Start: YYYY-MM-DDTHH:MM, or YYYY-MM-DD for an all-day event'), end: text('End, in the same form (optional: one hour later, or the same day)'),
      location: text('Where (optional)'), description: text('Notes (optional)'), calendar: text('Name of the calendar (optional: the first one that accepts additions)') }, required: ['title', 'start'] },
    description: 'Add an appointment to a calendar that accepts additions (a CalDAV account, or a local calendar of Home Assistant). Times are local to the server’s time zone.' },
];

const reply = (id, result) => ({ jsonrpc: '2.0', id, result });
const failure = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
/** Corps illisible : la réponse que le protocole prévoit. */
export const parseFailure = () => failure(null, -32700, 'Parse error');

/**
 * Réponse à un message JSON-RPC, ou null quand il n'y a rien à répondre (une notification, ou la réponse du client à une de nos
 * demandes, que nous ne faisons jamais). `call(name, args)` fait le travail d'un outil ; une UserError devient un résultat en erreur,
 * que le modèle lit.
 */
export async function answerMCP(message, { call, info, instructions }) {
  if (!message || typeof message !== 'object' || Array.isArray(message) || message.jsonrpc !== '2.0') return failure(null, -32600, 'Invalid Request');
  if (typeof message.method !== 'string') return 'result' in message || 'error' in message ? null : failure(message.id ?? null, -32600, 'Invalid Request');
  if (!('id' in message)) return null;   // notifications/initialized, notifications/cancelled…
  const { id, method } = message, params = message.params && typeof message.params === 'object' ? message.params : {};
  if (method === 'initialize') {
    return reply(id, { protocolVersion: MCP_VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : MCP_VERSIONS[0], capabilities: { tools: { listChanged: false } }, serverInfo: info, instructions });
  }
  if (method === 'ping') return reply(id, {});
  if (method === 'tools/list') return reply(id, { tools: TOOLS });
  if (method === 'tools/call') {
    const tool = TOOLS.find((x) => x.name === params.name);
    if (!tool) return failure(id, -32602, `Unknown tool: ${String(params.name ?? '').slice(0, 80)}`);
    try {
      const value = await call(tool.name, params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments) ? params.arguments : {});
      return reply(id, { content: [{ type: 'text', text: JSON.stringify(value) }], isError: false });
    } catch (error) {
      if (!(error instanceof UserError)) console.error(`MCP, outil ${tool.name} :`, error);
      return reply(id, { content: [{ type: 'text', text: error instanceof UserError ? error.message : t('Erreur interne du serveur') }], isError: true });
    }
  }
  return failure(id, -32601, `Method not found: ${method.slice(0, 80)}`);
}

// --- Ce que les outils rendent : des objets courts, aux dates lisibles ---
/** « 2026-12-02 16:05 », dans un fuseau. */
export function clockIn(timeZone) {
  let f;
  try { f = new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); } catch { f = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); }
  return (ms) => (Number.isFinite(ms) && ms > 0 ? f.format(ms) : undefined);
}
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);   // jour d'un événement d'une journée entière (minuit UTC)
/** Un rendez-vous touche-t-il cette période ? Une journée entière se compare en jours : ses bornes sont à minuit UTC, pas à minuit ici. */
const within = (e, from, to, day) => (e.allDay ? utcDay(e.end - 1) >= day(from) && utcDay(e.start) <= day(to) : e.end > from && e.start < to);
/** Ordre des rendez-vous : une journée entière commence à minuit, heure du serveur. */
const startOf = (e) => (e.allDay ? new Date(`${utcDay(e.start)}T00:00`).getTime() : e.start);
const cut = (value, max) => { const s = String(value ?? '').replace(/\s+/g, ' ').trim(); return s.length > max ? `${s.slice(0, max - 1)}…` : s || undefined; };
const web = (url) => (/^https?:\/\/\S+$/i.test(String(url ?? '')) ? url : undefined);
const round = (n) => (Number.isFinite(n) ? Math.round(n) : undefined);
const condition = (code) => (Number.isFinite(code) && WMO_LABELS[code] ? t(WMO_LABELS[code]) : undefined);
const nameOf = (s) => t(s.title);

function articleOut(a, local, where) {
  return { title: cut(a.title, 300), source: a.source || undefined, section: where, date: local(a.date), link: web(a.link), summary: cut(a.summary, 300),
    ...(a.read ? { read: true } : {}), ...(a.letter ? { newsletter: true } : {}) };
}
/** Une nouvelle de L'essentiel : son titre, combien de médias en parlent, lesquels. */
function storyOut(a, local) {
  const sources = [...new Set([a.source, ...(a.members ?? []).map((m) => m.source)].filter(Boolean))];
  return { title: cut(a.title, 300), outlets: sources.length, sources: sources.slice(0, 8), date: local(a.date), link: web(a.link), ...(a.read ? { read: true } : {}) };
}
function eventOut(e, local) {
  const span = e.allDay ? { date: utcDay(e.start), ...(e.end - e.start > 864e5 ? { until: utcDay(e.end - 864e5) } : {}), allDay: true } : { start: local(e.start), end: local(e.end) };
  return { title: cut(e.title, 300) ?? t('(sans titre)'), ...span, location: cut(e.location, 200), calendar: e.calendar || undefined, ...(e.game ? { game: true } : {}) };
}
function weatherOut(s, p) {
  const w = p.weather ?? {}, day = (d) => ({ date: dayIn(d.date, w.timeZone), low: round(d.low), high: round(d.high), condition: condition(d.code), precipitationChance: round(d.pop) });
  return { place: s.weather.locationName || undefined, temperature: round(w.temperature), feelsLike: round(w.apparent), unit: w.temperatureUnit, condition: condition(w.code), humidity: round(w.humidity),
    wind: Number.isFinite(w.windSpeed) ? `${Math.round(w.windSpeed)} ${w.windUnit ?? 'km/h'}` : undefined, days: (w.days ?? []).slice(0, 7).map(day),
    alerts: (w.alerts ?? []).map((a) => alertName(a)).filter(Boolean), others: (p.places ?? []).map((x) => ({ place: x.name, temperature: round(x.weather?.temperature), condition: condition(x.weather?.code) })) };
}
function listOut(s) {
  const o = s.notes;
  return o.mode === 'note' ? { id: s.id, title: nameOf(s), kind: 'note', text: cut(o.text, 4000) ?? '' }
    : { id: s.id, title: nameOf(s), kind: 'checklist', items: o.items.map((x) => ({ id: x.id, text: x.text, done: x.done || undefined, due: x.due ? `${x.due}${x.time ? ` ${x.time}` : ''}` : undefined, repeats: x.repeat || undefined })) };
}
const DROPPED = new Set(['id', 'image', 'images', 'thumbnail', 'icon', 'logo', 'color', 'colorHex', 'svg', 'spark', 'points', 'history', 'curve', 'legacy', 'raw', 'html', 'sourceErrors', 'nextUpdateAt', 'refreshing', 'kind', 'local', 'private', 'error']);
const MOMENTS = new Set(['date', 'start', 'end', 'time', 'at', 'updatedAt', 'changedAt', 'checkedAt', 'since', 'published', 'sunrise', 'sunset', 'when', 'until', 'starts', 'ends']);
/** Données d'une carte d'un autre genre, ramenées à l'essentiel : ni images ni couleurs, des dates lisibles, des listes courtes. */
export function compact(value, local, limit = 20, depth = 0) {
  if (depth > 5 || value === null || value === undefined || typeof value === 'function') return undefined;
  if (typeof value === 'string') return cut(value, 400);
  if (typeof value !== 'object') return Number.isFinite(value) || typeof value === 'boolean' ? value : undefined;
  if (Array.isArray(value)) return value.slice(0, limit).map((x) => compact(x, local, limit, depth + 1)).filter((x) => x !== undefined);
  const out = {};
  for (const [key, x] of Object.entries(value)) {
    if (DROPPED.has(key)) continue;
    const shown = MOMENTS.has(key) && typeof x === 'number' && x > 1e11 ? local(x) : compact(x, local, limit, depth + 1);
    if (shown !== undefined && !(typeof shown === 'object' && !Array.isArray(shown) && !Object.keys(shown).length)) out[key] = shown;
  }
  return out;
}

/** Messages de pickSection, selon ce qu'on cherche. */
const PICKING = {
  section: { none: 'Aucune section sur ce tableau de bord', which: 'Précisez la section : {0}', missing: 'Section introuvable : « {0} ». Choix : {1}' },
  list: { none: 'Aucune liste à cocher sur ce tableau de bord', which: 'Précisez la liste : {0}', missing: 'Liste introuvable : « {0} ». Choix : {1}' },
};
/**
 * Section d'un profil, d'après son identifiant ou son titre (sans égard aux accents ni aux majuscules ; un bout de titre suffit s'il
 * n'en désigne qu'une). Sans rien de précis : la seule qui convienne. `what` : 'section' ou 'list', pour les messages d'erreur.
 */
export function pickSection(sections, wanted, what = 'section') {
  const key = String(wanted ?? '').trim(), say = PICKING[what], names = () => sections.map((s) => `« ${nameOf(s)} »`).join(', ');
  if (!sections.length) throw new UserError(say.none);
  if (!key) {
    if (sections.length === 1) return sections[0];
    throw new UserError(say.which, names());
  }
  const folded = fold(key), titled = (s) => [fold(s.title), fold(nameOf(s))];
  const found = sections.find((s) => s.id === key) ?? sections.find((s) => titled(s).includes(folded));
  if (found) return found;
  const close = sections.filter((s) => titled(s).some((x) => x.includes(folded)));
  if (close.length === 1) return close[0];
  throw new UserError(say.missing, key.slice(0, 80), names());
}

/** « 2026-12-24T18:30 » ou « 2026-12-24 » : l'instant (heure du serveur), et si c'est une journée entière. Sinon null. */
export function readMoment(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/.exec(String(value ?? '').trim());
  if (!m) { const at = Date.parse(String(value ?? '')); return Number.isFinite(at) && /\d{4}-\d{2}-\d{2}T/.test(String(value)) ? { at, allDay: false } : null; }
  const [y, mo, d, hh, mm] = m.slice(1).map((x) => (x === undefined ? null : Number(x)));
  if (mo < 1 || mo > 12 || d < 1 || new Date(Date.UTC(y, mo - 1, d)).getUTCDate() !== d || (hh !== null && (hh > 23 || mm > 59))) return null;   // ni 30 février ni 25 h
  return hh === null ? { at: Date.UTC(y, mo - 1, d), allDay: true } : { at: new Date(y, mo - 1, d, hh, mm).getTime(), allDay: false };
}

/**
 * Fait le travail d'un outil pour un profil. `host`, ce que le serveur prête : config() (ses réglages), payload(section, all)
 * (données de la carte), saved() et history() (articles gardés, articles ouverts), save(config) (réglages modifiés), keep(page)
 * (garder une adresse), writable(section) ([{ source, href, name, account }]), addEvent(section, source, href, event), timeZone.
 */
export async function runTool(host, name, args = {}, now = Date.now()) {
  const config = host.config(), local = clockIn(host.timeZone), day = (ms) => local(ms).slice(0, 10), shown = config.sections.filter((s) => s.enabled !== false);
  const limit = (value, fallback, max) => Math.min(max, Math.max(1, Math.round(Number(value)) || fallback));
  const lists = (sections) => sections.filter((s) => s.kind === 'notes' && s.enabled !== false && s.notes.mode === 'list');
  const load = (s, all = false) => host.payload(s, all).catch(() => null);
  if (name === 'list_sections') {
    return { pages: config.pages.map((p) => ({ name: p.name || t('Accueil'), sections: shown.filter((s) => s.page === p.id).map((s) => ({ id: s.id, title: nameOf(s), kind: s.kind })) })) };
  }
  if (name === 'get_briefing') {
    const weather = [], events = [], tasks = [];
    for (const s of shown.filter((x) => x.kind === 'weather').slice(0, 3)) { const p = await load(s); if (p?.weather) weather.push(weatherOut(s, p)); }
    // Les 24 prochaines heures ; des journées entières, celle d'aujourd'hui.
    for (const s of shown.filter((x) => x.kind === 'calendar')) for (const e of (await load(s))?.events ?? []) if (within(e, now, e.allDay ? now : now + 864e5, day) && !events.some((x) => x.id === e.id)) events.push(e);
    for (const s of lists(shown)) for (const x of s.notes.items) if (!x.done && ['late', 'today'].includes(dueState(x, now))) tasks.push({ list: nameOf(s), text: x.text, due: x.due, late: dueState(x, now) === 'late' || undefined });
    const top = shown.find((x) => x.kind === 'top'), news = top ?? shown.find(articleSection), payload = news && await load(news);
    const stories = (payload?.articles ?? []).slice(0, top ? 8 : 6).map((a) => (top ? storyOut(a, local) : articleOut(a, local, nameOf(news))));
    return { now: local(now), timeZone: host.timeZone, weather, appointments: events.sort((a, b) => startOf(a) - startOf(b)).slice(0, 15).map((e) => eventOut(e, local)), tasks: tasks.slice(0, 20),
      [top ? 'topStories' : 'headlines']: stories };
  }
  if (name === 'read_section') {
    const s = pickSection(shown, args.section, 'section'), n = limit(args.limit, 15, 50);
    if (s.kind === 'notes') return { ...listOut(s), kind: 'notes', format: s.notes.mode === 'note' ? 'note' : 'checklist' };
    // Rien à aller chercher : ses réglages, sans secret (l'adresse d'une caméra que le serveur va chercher porte souvent un jeton).
    if (LOCAL_KINDS.has(s.kind)) return { id: s.id, title: nameOf(s), kind: s.kind, ...compact(redact({ sections: [s] }).sections[0][s.kind] ?? {}, local, n) };
    const p = await host.payload(s, false), base = { id: s.id, title: nameOf(s), kind: s.kind, updated: local(p?.updatedAt), ...(p?.error ? { error: p.error } : {}) };
    if (!p) return base;
    if (s.kind === 'top') return { ...base, stories: (p.articles ?? []).slice(0, n).map((a) => storyOut(a, local)) };
    if (p.articles) return { ...base, articles: p.articles.slice(0, n).map((a) => articleOut(a, local)) };
    if (p.weather) return { ...base, ...weatherOut(s, p) };
    if (p.events) return { ...base, appointments: p.events.slice(0, n).map((e) => eventOut(e, local)) };
    const rest = compact(p, local, n);
    for (const key of ['updatedAt']) delete rest[key];
    const out = { ...base, ...rest };
    return JSON.stringify(out).length > 60000 ? { ...base, ...compact(p, local, Math.max(3, Math.floor(n / 4))) } : out;
  }
  if (name === 'search_articles') {
    const has = searcher(String(args.query ?? '').slice(0, 200));
    if (!has) throw new UserError('Donnez un ou plusieurs mots à chercher');
    const found = new Map(), match = (a) => has(`${a.title ?? ''} ${a.summary ?? ''} ${a.source ?? ''}`);
    for (const s of shown.filter(articleSection)) {
      const keep = articleFilter({ ...s.feed, maxAgeHours: 0 }, config.general);   // les mots masqués le restent
      for (const a of (await load(s, true))?.articles ?? []) if (keep(a) && match(a) && !found.has(a.link ?? a.id)) found.set(a.link ?? a.id, articleOut(a, local, nameOf(s)));
    }
    for (const [list, where] of [[host.saved(), t('À lire plus tard')], [host.history(), t('Historique')]]) for (const a of list) if (match(a) && !found.has(a.link)) found.set(a.link, articleOut({ ...a, date: a.date ?? a.savedAt ?? a.at }, local, where));
    const results = [...found.values()].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')));
    return { query: String(args.query), total: results.length, results: results.slice(0, limit(args.limit, 20, 50)) };
  }
  if (name === 'get_agenda') {
    const until = now + limit(args.days, 7, 31) * 864e5, events = [];
    for (const s of shown.filter((x) => x.kind === 'calendar')) for (const e of (await load(s))?.events ?? []) if (within(e, now, until, day) && !events.some((x) => x.id === e.id)) events.push(e);
    return { now: local(now), timeZone: host.timeZone, appointments: events.sort((a, b) => startOf(a) - startOf(b)).slice(0, 100).map((e) => eventOut(e, local)),
      ...(shown.some((x) => x.kind === 'calendar') ? {} : { note: t('Aucune section d’agenda sur ce tableau de bord') }) };
  }
  if (name === 'get_lists') return { lists: shown.filter((s) => s.kind === 'notes').map(listOut) };
  if (name === 'get_reading_list') {
    return { articles: [...host.saved()].sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0)).slice(0, limit(args.limit, 30, 100)).map((a) => ({ title: cut(a.title, 300) ?? a.link, link: web(a.link), source: a.source || undefined,
      saved: local(a.savedAt), labels: Array.isArray(a.labels) && a.labels.length ? a.labels : undefined })) };
  }
  if (name === 'add_list_item') {
    const words = String(args.text ?? '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.noteItem);
    if (!words) throw new UserError('Il manque le texte de l’élément');
    const due = readMoment(args.due)?.allDay ? String(args.due).trim() : '';
    if (args.due && !due) throw new UserError('Date invalide : {0} (AAAA-MM-JJ)', String(args.due).slice(0, 40));
    const next = structuredClone(config), s = pickSection(lists(next.sections), args.list, 'list'), item = { ...noteItem(words), due };
    s.notes.items = trimNotes([...s.notes.items, item]);
    host.save(next);
    return { added: { id: item.id, text: words, ...(due ? { due } : {}) }, list: nameOf(s) };
  }
  if (name === 'check_list_item') {
    const next = structuredClone(config), within = args.list ? [pickSection(lists(next.sections), args.list, 'list')] : lists(next.sections);
    const key = String(args.item ?? '').trim(), folded = fold(key), pool = within.flatMap((s) => s.notes.items.map((x) => [s, x]));
    if (!key) throw new UserError('Précisez l’élément');
    const exact = pool.filter(([, x]) => x.id === key || fold(x.text) === folded), found = exact.length ? exact : pool.filter(([, x]) => fold(x.text).includes(folded));
    if (!found.length) throw new UserError('Élément introuvable : « {0} »', key.slice(0, 80));
    if (found.length > 1) throw new UserError('Plusieurs éléments correspondent à « {0} » : {1}. Donnez son identifiant ou sa liste.', key.slice(0, 80), found.slice(0, 6).map(([s, x]) => `${x.text} (${nameOf(s)}, ${x.id})`).join(' ; '));
    const [s, item] = found[0], done = args.done !== false, again = done && !item.done && nextDue(item, now);
    if (again) moveDue(item, again); else item.done = done;
    host.save(next);
    return { item: { id: item.id, text: item.text, done: item.done, ...(again ? { nextDue: again } : {}) }, list: nameOf(s) };
  }
  if (name === 'save_for_later') {
    const kept = await host.keep({ url: String(args.url ?? '').trim(), title: cut(args.title, 300) ?? '', labels: args.label ? [String(args.label).replace(/\s+/g, ' ').trim().slice(0, 30)] : undefined });
    return { saved: { title: kept.title, link: kept.link } };
  }
  if (name === 'add_event') {
    const title = cut(args.title, 300), start = readMoment(args.start), end = args.end ? readMoment(args.end) : null;
    if (!title) throw new UserError('Donnez un titre au rendez-vous');
    if (!start || (args.end && (!end || end.allDay !== start.allDay))) throw new UserError('Dates invalides');
    const allDay = start.allDay, last = allDay ? (end ? end.at + 864e5 : start.at + 864e5) : end ? end.at : start.at + 3600e3;
    if (last <= start.at) throw new UserError('La fin est avant le début.');   // une journée entière qui finit la veille aussi
    const wanted = fold(String(args.calendar ?? '').trim());
    for (const s of shown.filter((x) => x.kind === 'calendar' && x.calendar.canAdd !== false)) {
      const found = (await host.writable(s)).find((c) => !wanted || [c.name, c.account, `${c.name} (${c.account})`].some((x) => fold(String(x ?? '')) === wanted));
      if (!found) continue;
      await host.addEvent(s, found.source, found.href, { title, location: cut(args.location, 300) ?? '', description: cut(args.description, 4000) ?? '', allDay, start: start.at, end: last });
      return { added: { title, ...(allDay ? { date: utcDay(start.at), ...(last - start.at > 864e5 ? { until: utcDay(last - 864e5) } : {}) } : { start: local(start.at), end: local(last) }) }, calendar: found.name };
    }
    throw new UserError(wanted ? 'Calendrier introuvable, ou qui n’accepte pas d’ajout : « {0} »' : 'Aucun de vos calendriers n’accepte d’ajout : il faut un compte CalDAV (avec le droit d’écrire), ou un calendrier local de Home Assistant.', String(args.calendar ?? '').slice(0, 80));
  }
  throw new UserError('Outil inconnu');
}
