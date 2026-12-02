// Quand une carte a quelque chose à dire, et ce que le coup d'œil retient de toutes les sections. Module sans interface, partagé avec
// les tests.
import { t } from './i18n.js';
import { dueState } from './due.js';
import { metricState } from './shared.js';

const DAY = 864e5;
const midnight = (now, days = 0) => { const d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime(); };
const minutesOf = (clock) => { const [h, m] = String(clock).split(':').map(Number); return h * 60 + m; };

/** Sommes-nous dans les heures d'une carte ? La plage peut enjamber minuit ; le jour est alors celui de son début. */
export function inHours({ start, end, days }, now = Date.now()) {
  const d = new Date(now), at = d.getHours() * 60 + d.getMinutes(), from = minutesOf(start), to = minutesOf(end), today = d.getDay(), before = (today + 6) % 7;
  if (from === to) return days.includes(today);
  if (from < to) return days.includes(today) && at >= from && at < to;
  return (days.includes(today) && at >= from) || (days.includes(before) && at < to);
}

/** Un événement de l'agenda touche-t-il cette période ? Une journée entière est faite de dates (minuit UTC). */
const touches = (e, from, to) => { const shift = e.allDay ? new Date(from).getTimezoneOffset() * 60e3 : 0; return e.start + shift < to && Math.max(e.end, e.start + 1) + shift > from; };
const followed = (section) => new Map(section.sports.leagues.filter((l) => l.enabled).map((l) => [l.id, new Set((l.teams ?? []).map((x) => x.id))]));
/** Matchs d'aujourd'hui des équipes suivies d'une section (de toutes, si aucune n'est choisie). Un match en cours compte, même commencé hier. */
export function gamesToday(section, payload, now = Date.now()) {
  const teams = followed(section);
  return (payload?.games ?? []).filter((g) => { const mine = teams.get(g.leagueID); return mine && (!mine.size || mine.has(g.home.id) || mine.has(g.away.id)) && (g.state === 'live' || (g.date >= midnight(now) && g.date < midnight(now, 1))); });
}
/** Éléments d'une liste à faire aujourd'hui, ou en retard. */
export const tasksDue = (section, now = Date.now()) => (section.notes?.mode === 'list' ? section.notes.items.filter((x) => !x.done && ['late', 'today'].includes(dueState(x, now))) : []);
const outagesNear = (section, payload) => (payload?.hydro?.outages ?? []).filter((x) => x.inside || !x.planned);
const peaksSoon = (payload, now) => (payload?.hydro?.peaks ?? []).filter((x) => x.end > now && x.start < now + 1.5 * DAY);
const ALARMING = new Set(['moisture', 'smoke', 'gas', 'carbon_monoxide', 'safety', 'tamper', 'door', 'garage_door', 'window', 'opening', 'lock', 'heat', 'cold', 'battery', 'problem']);

/** Cette section a-t-elle quelque chose à signaler ? Sans données, non. `isRead(article)` : pour L'essentiel et les infolettres. */
export function usefulNow(section, payload, { now = Date.now(), isRead = () => false } = {}) {
  if (section.kind === 'notes') return section.notes.mode === 'note' ? section.notes.text.trim() !== '' : section.notes.items.some((x) => !x.done && dueState(x, now) !== 'later');
  if (!payload) return false;
  switch (section.kind) {
    case 'weather': return [payload.weather, ...(payload.places ?? []).map((p) => p.weather)].some((w) => w?.alerts?.length || (w?.soon ?? []).some((x) => x.time > now - 15 * 60e3 && x.water >= (w.waterUnit === 'po' ? 0.004 : 0.1)));
    case 'commute': return (payload.routes ?? []).some((r) => r.notices?.length || r.roads?.some((x) => x.level > 1) || (r.usual && r.duration - r.usual >= section.commute.alertExtra * 60));
    case 'sports': return gamesToday(section, payload, now).length > 0;
    case 'calendar': return (payload.events ?? []).some((e) => touches(e, now, midnight(now, 2)));
    case 'hass': return (payload.entities ?? []).some((e) => e.domain === 'binary_sensor' && e.state === 'on' && ALARMING.has(e.deviceClass));
    case 'hydro': return outagesNear(section, payload).length > 0 || peaksSoon(payload, now).length > 0 || (payload.hydro?.planned ?? []).some((x) => x.start < now + 2 * DAY && x.end > now && (x.inside || !section.hydro.precise));
    case 'links': return (payload.links ?? []).some((x) => x.state === 'down' || x.state === 'warn');
    case 'mail': return payload.letters ? (payload.articles ?? []).some((a) => !isRead(a)) : (payload.mail?.unread ?? 0) > 0;
    case 'metrics': return (payload.metrics ?? []).some((x) => { const item = section.metrics.items.find((y) => y.id === x.id); return item && metricState(item, x.value) !== 'ok'; });
    case 'media': return (payload.media?.upcoming ?? []).some((x) => x.date >= midnight(now) && x.date < midnight(now, 1)) || (payload.media?.requests ?? []).some((x) => x.status === 'pending');
    case 'photos': return (payload.photos ?? []).length > 0;
    case 'gas': return Boolean(payload.gas?.stations?.length) && ((section.gas.notifyBelow > 0 && payload.gas.lowest <= section.gas.notifyBelow) || (payload.gas.trend?.change ?? 0) <= -2);
    case 'top': return (payload.articles ?? []).some((a) => !isRead(a));
    case 'watch': return (payload.pages ?? []).some((p) => p.changedAt && now - p.changedAt < DAY);
    default: return true;
  }
}

/** Une carte s'affiche-t-elle en ce moment ? */
export function shownAt(section, payload, options = {}) {
  const when = section.when;
  if (!when || when.mode === 'always') return true;
  return when.mode === 'hours' ? inHours(when, options.now) : usefulNow(section, payload, options);
}

/**
 * Ce que le coup d'œil montre, dans l'ordre : [{ kind, section, … }]. `sections` : celles à considérer ; `dataOf(id)` : leurs données ;
 * `here` : la page affichée (le trajet n'est pris que là). `wanted` : ce qu'on veut y voir.
 */
export function glanceOf(sections, dataOf, { wanted, here, now = Date.now() }) {
  const on = new Set(wanted), out = [], of = (kind) => sections.filter((s) => s.kind === kind).map((s) => [s, dataOf(s.id)]).filter(([, p]) => p);
  const add = (kind, section, details) => { if (on.has(kind)) out.push({ kind, section, ...details }); };
  // Le lieu de la page affichée d'abord.
  const weather = of('weather').filter(([, p]) => p.weather).sort(([a], [b]) => Number(b.page === here) - Number(a.page === here))[0];
  if (weather) add('weather', weather[0], { weather: weather[1].weather });
  const commute = of('commute').filter(([s]) => s.page === here).flatMap(([s, p]) => (p.routes ?? []).filter((r) => !r.error).map((r) => [s, r]))[0];
  if (commute) add('commute', commute[0], { route: commute[1] });
  // Le rendez-vous en cours ou le prochain, d'ici demain matin ; l'heure de partir passe avant tout.
  const events = of('calendar').flatMap(([s, p]) => (p.events ?? []).filter((e) => !e.game && touches(e, now, Math.max(midnight(now, 1), now + 14 * 3600e3))).map((e) => [s, e]));
  const next = events.filter(([, e]) => !e.allDay && e.end > now && e.start > now - 2 * 3600e3).sort((a, b) => a[1].start - b[1].start)[0] ?? events.filter(([, e]) => e.allDay)[0];
  if (next) add('event', next[0], { event: next[1] });
  const games = of('sports').filter(([s]) => s.sports.leagues.some((l) => l.enabled && l.teams?.length)).flatMap(([s, p]) => gamesToday({ ...s, sports: { ...s.sports, leagues: s.sports.leagues.filter((l) => l.teams?.length) } }, p, now).map((g) => [s, g]));
  const game = games.find(([, g]) => g.state === 'live') ?? games.filter(([, g]) => g.state === 'scheduled').sort((a, b) => a[1].date - b[1].date)[0] ?? games.find(([, g]) => g.state === 'final');
  if (game) add('game', game[0], { game: game[1] });
  const hydro = of('hydro'), peak = hydro.flatMap(([s, p]) => peaksSoon(p, now).filter((x) => x.start < now + DAY).map((x) => [s, x]))[0], outage = hydro.flatMap(([s, p]) => outagesNear(s, p).filter((x) => (x.inside && s.hydro.precise) || (!x.planned && x.km <= 2)).map((x) => [s, x]))[0];
  if (peak) add('peak', peak[0], { peak: peak[1] });
  if (outage) add('outage', outage[0], { outage: outage[1], mine: Boolean(outage[1].inside && outage[0].hydro.precise) });
  const down = of('links').flatMap(([s, p]) => (p.links ?? []).filter((x) => x.state === 'down').map((x) => [s, s.links.items.find((y) => y.id === x.id)])).filter(([, item]) => item);
  if (down.length) add('service', down[0][0], { names: down.map(([, item]) => item.name || item.url) });
  const tasks = sections.filter((s) => s.kind === 'notes').flatMap((s) => tasksDue(s, now).map((x) => [s, x]));
  if (tasks.length) add('task', tasks[0][0], { tasks: tasks.map(([, x]) => x), late: tasks.some(([, x]) => dueState(x, now) === 'late') });
  return out;
}

/** Échéance d'un élément, en quelques mots : « aujourd'hui, 19 h 00 », « mar. 8 déc. ». `fmt` : les formats de la page. */
export function dueText(item, fmt, now = Date.now()) {
  const state = dueState(item, now);
  if (!state) return '';
  const [y, m, d] = item.due.split('-').map(Number), [hour, minute] = (item.time || '0:0').split(':').map(Number), at = new Date(y, m - 1, d, hour, minute).getTime();
  const same = new Date(now).toDateString() === new Date(at).toDateString(), tomorrow = new Date(midnight(now, 1)).toDateString() === new Date(at).toDateString();
  const day = same ? t('aujourd’hui') : tomorrow ? t('demain') : fmt.date(at, { weekday: 'short', day: 'numeric', month: 'short', ...(Math.abs(at - now) > 300 * DAY ? { year: 'numeric' } : {}) });
  return item.time ? `${day}, ${fmt.time(at)}` : day;
}

/** Quand une carte s'affiche, en quelques mots : « Quand c'est utile », « 6 h 00 – 9 h 30, lun., mar. ». */
export function whenText(when, fmt) {
  if (when.mode !== 'hours') return t(when.mode === 'useful' ? 'Quand elle a quelque chose à dire' : 'Toujours');
  const clock = (text) => fmt.time(new Date(2024, 0, 1, ...text.split(':').map(Number)).getTime()), hours = when.start === when.end ? t('toute la journée') : `${clock(when.start)} – ${clock(when.end)}`;
  if (when.days.length === 7) return hours;
  // Lundi d'abord ; le 1er janvier 2024 est un lundi.
  const days = [1, 2, 3, 4, 5, 6, 0].filter((d) => when.days.includes(d)), name = (d) => fmt.date(new Date(2024, 0, d || 7).getTime(), { weekday: 'short' });
  return `${hours}, ${String(days) === '1,2,3,4,5' ? t('en semaine') : String(days) === '6,0' ? t('la fin de semaine') : days.map(name).join(' ')}`;
}
