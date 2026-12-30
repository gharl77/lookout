// L'agenda au mois : une grille, les rendez-vous du jour choisi, et l'ajout d'un rendez-vous.
import { h, raw, icon, fmt, t, tn, api, openDialog } from './ui.js';
import { getLang } from './i18n.js';
import { openEvent, joinable, joinLink, placeName } from './event.js';
import { parseWhen, endAfter } from './when.js';

const two = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const dateOf = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
/** Premier jour de la semaine, selon la langue et le pays : dimanche au Canada. */
function weekStart() {
  const locale = new Intl.Locale(getLang() === 'en' ? 'en-CA' : 'fr-CA');
  return ((locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 7) % 7;
}
/** Jours que couvre un événement : « 2026-12-24 », « 2026-12-25 »… */
export function daysOf(e) {
  const out = [];
  if (e.allDay) {   // des dates sans fuseau (minuit UTC) ; la fin est le lendemain du dernier jour
    for (let at = e.start; at < Math.max(e.end, e.start + 1) && out.length < 62; at += 864e5) out.push(new Date(at).toISOString().slice(0, 10));
    return out;
  }
  const last = e.end > e.start ? e.end - 1 : e.start;
  for (let d = new Date(new Date(e.start).setHours(0, 0, 0, 0)); d.getTime() <= last && out.length < 62; d.setDate(d.getDate() + 1)) out.push(keyOf(d));
  return out;
}

const loaded = new Map(), KEPT = 2 * 60e3;   // « section|mois » -> { at, events }
const choices = new Map();                   // section -> { month: « 2026-12 », day } : gardé tant que la page reste ouverte
/** Les mois affichés ne valent plus (un rendez-vous vient d'être ajouté). */
export function forgetMonths(id) { for (const key of loaded.keys()) if (key.startsWith(`${id}|`)) loaded.delete(key); }

/**
 * Vue du mois d'une section. `events` : ceux que la carte a déjà ; `wide` : les titres dans les cases ; `add(date)` : ajouter un
 * rendez-vous ce jour-là, nul si rien ne l'accepte ; `error(message)`.
 */
export function monthView(section, { events = [], wide = false, add = null, interactive = true } = {}) {
  const host = h('div', { class: `month${wide ? ' wide' : ''}` }), today = keyOf(new Date()), known = choices.get(section.id);
  // Un autre jour choisi reste choisi ; le choix resté sur « aujourd'hui » suit le jour qui change (page ouverte depuis la veille).
  const stale = known && known.today !== today && known.day === known.today && known.month === known.today.slice(0, 7);
  const choice = known && !stale ? known : { month: today.slice(0, 7), day: today };
  choice.today = today;
  choices.set(section.id, choice);
  let failure = '';
  const bounds = () => {
    const [year, month] = choice.month.split('-').map(Number), first = new Date(year, month - 1, 1), from = new Date(year, month - 1, 1 - ((first.getDay() - weekStart() + 7) % 7));
    const rows = Math.ceil((Math.round((new Date(year, month, 0) - from) / 864e5) + 1) / 7);
    return { from, to: new Date(from.getFullYear(), from.getMonth(), from.getDate() + rows * 7), rows };
  };
  const keyFor = () => `${section.id}|${choice.month}`;
  const load = async () => {
    const key = keyFor(), known = loaded.get(key);
    if (!interactive || (known && Date.now() - known.at < KEPT)) return;
    const { from, to } = bounds();
    try {
      const answer = await api(`/api/section/${encodeURIComponent(section.id)}/events?from=${from.getTime()}&to=${to.getTime()}`);
      loaded.set(key, { at: Date.now(), events: answer.events });
      failure = Object.values(answer.sourceErrors ?? {})[0] ?? '';
    } catch (error) { failure = error.message; }
    if (host.isConnected || !host.parentElement) draw();
  };
  const shift = (offset) => { const [y, m] = choice.month.split('-').map(Number); choice.month = keyOf(new Date(y, m - 1 + offset, 1)).slice(0, 7); draw(); load(); host.querySelector(`[data-act="${offset < 0 ? 'mois-avant' : 'mois-apres'}"]`)?.focus(); };
  const pick = (key, focus = false) => { choice.day = key; if (key.slice(0, 7) !== choice.month) { choice.month = key.slice(0, 7); load(); } draw(); if (focus) host.querySelector(`[data-day="${key}"]`)?.focus(); };
  const draw = () => {
    const { from, rows } = bounds(), today = keyOf(new Date()), [year, month] = choice.month.split('-').map(Number), known = loaded.get(keyFor()), all = known?.events ?? events, byDay = new Map();
    for (const e of all) for (const key of daysOf(e)) { if (!byDay.has(key)) byDay.set(key, []); byDay.get(key).push(e); }
    const order = (list) => [...list].sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start);
    const title = fmt.date(new Date(year, month - 1, 1), { month: 'long', year: 'numeric' }), button = (act, label, ic, run) => h('button', { class: 'icon-btn', 'data-act': act, title: label, 'aria-label': label, onClick: run }, icon(ic));
    const cells = Array.from({ length: rows * 7 }, (_, i) => {
      const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i), key = keyOf(date), list = order(byDay.get(key) ?? []), out = date.getMonth() !== month - 1;
      const label = `${fmt.date(date, { weekday: 'long', day: 'numeric', month: 'long' })}${list.length ? `, ${tn(list.length, '{0} rendez-vous', '{0} rendez-vous')}` : ''}`;
      const cls = `m-day${out ? ' out' : ''}${key === today ? ' today' : ''}${key === choice.day ? ' on' : ''}`;
      const content = [h('span', { class: 'm-num' }, String(date.getDate())), wide
        ? h('span', { class: 'm-list' }, list.slice(0, 3).map((e) => h('i', { class: `m-event${e.allDay ? ' all' : ''}`, style: { '--c': e.colorHex || section.colorHex } }, raw(`${e.allDay ? '' : `${fmt.time(e.start).replace(' h 00', ' h')} `}${e.title || t('(sans titre)')}`))), list.length > 3 && h('i', { class: 'm-more' }, raw(`+${list.length - 3}`)))
        : h('span', { class: 'm-dots' }, list.slice(0, 4).map((e) => h('i', { style: { '--c': e.colorHex || section.colorHex } })))];
      return interactive ? h('button', { class: cls, 'data-day': key, tabindex: key === choice.day ? '0' : '-1', 'aria-label': raw(label), 'aria-pressed': String(key === choice.day), 'aria-current': key === today ? 'date' : null, onClick: () => pick(key, true), onDblclick: add ? () => add(key) : null }, content) : h('div', { class: cls }, content);
    });
    const names = Array.from({ length: 7 }, (_, i) => { const day = new Date(2026, 10, 1 + ((weekStart() + i) % 7)); return h('span', { title: raw(fmt.weekday(day, undefined, 'long')), 'aria-hidden': 'true' }, raw(fmt.weekday(day, undefined, wide ? 'short' : 'narrow').replace('.', ''))); });
    const grid = h('div', { class: 'm-grid', role: 'group', 'aria-label': raw(title), style: { '--rows': String(rows) }, onKeydown: (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], here = e.target.closest?.('[data-day]')?.dataset.day;
      if (!step || !here) return;
      e.preventDefault();
      e.stopPropagation();
      const d = dateOf(here);
      pick(keyOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + step)), true);
    } }, names, cells);
    const chosen = order(byDay.get(choice.day) ?? []), day = fmt.longDate(dateOf(choice.day));
    const list = interactive && h('div', { class: 'm-side' }, h('h3', {}, raw(day)), chosen.length ? chosen.map((e) => h('div', { class: 'agenda-row', style: { '--c': e.colorHex || section.colorHex } },
      h('button', { class: 'agenda-open', 'aria-haspopup': 'dialog', onClick: () => openEvent(e) }, h('time', {}, e.allDay ? t('Journée') : fmt.time(e.start)), h('span', { class: 'agenda-text' }, h('span', { class: 'a-title' }, e.title ? raw(e.title) : '(sans titre)'), (e.calendar || e.location) && h('span', { class: 'a-meta' }, raw([e.calendar, placeName(e.location)].filter(Boolean).join(' · '))))),
      joinable(e) && joinLink(e))) : h('p', { class: 'a-meta' }, 'Rien de prévu ce jour-là.'),
    add && h('button', { class: 'btn small', 'data-act': 'ajouter', onClick: () => add(choice.day) }, icon('plus'), 'Ajouter'));
    host.replaceChildren(h('div', { class: 'm-head' }, h('b', {}, raw(title.charAt(0).toUpperCase() + title.slice(1))), !known && interactive && !failure && h('span', { class: 'spinner' }),
      interactive && h('span', { class: 'm-nav' }, choice.month !== today.slice(0, 7) && h('button', { class: 'btn small', 'data-act': 'mois-present', onClick: () => pick(today, true) }, "Aujourd'hui"), button('mois-avant', 'Mois précédent', 'left', () => shift(-1)), button('mois-apres', 'Mois suivant', 'right', () => shift(1)))),
    h('div', { class: 'm-body' }, grid, list || ''), failure ? h('p', { class: 'note' }, raw(failure)) : '');
  };
  draw();
  load();
  return host;
}

/** Le mois en grand, dans une fenêtre. */
export function openMonth(section, events, add) {
  openDialog((close) => [h('div', { class: 'browse-head' }, h('h3', {}, raw(t(section.title))), h('button', { class: 'icon-btn', title: 'Fermer', 'aria-label': 'Fermer', onClick: close }, icon('close'))),
    monthView(section, { events, wide: matchMedia('(min-width: 760px)').matches, add })], { cls: 'dialog month-dialog', label: t(section.title) });
}

// --- Ajouter un rendez-vous ---
const LAST = 'lookout.calendrier';
const remembered = () => { try { return localStorage.getItem(LAST); } catch { return null; } };
/** Peut-on ajouter un rendez-vous à cette section ? (Un compte CalDAV, ou Home Assistant.) */
export const canAdd = (section) => section.calendar.canAdd !== false && section.calendar.calendars.some((c) => c.enabled !== false && (c.type === 'caldav' || c.type === 'hass'));

/** Fenêtre d'ajout. `day` : jour proposé ; `done(undo)` : le rendez-vous est ajouté, `undo` le retire (nul si c'est impossible). */
export function openNewEvent(section, day, done) {
  openDialog((close) => {
    const now = new Date(), start = day && day !== keyOf(now) ? 9 : Math.min(23, now.getHours() + 1), touched = new Set();
    const title = h('input', { class: 'field', maxlength: '300', placeholder: t('Titre — ou « Dentiste mardi 14 h »'), 'aria-label': 'Titre', autofocus: true, autocomplete: 'off' }), hint = h('p', { class: 'a-meta', role: 'status' });
    const date = h('input', { class: 'field', type: 'date', value: day ?? keyOf(now), 'aria-label': 'Date', onInput: () => touched.add('date') });
    const from = h('input', { class: 'field', type: 'time', value: `${two(start)}:00`, 'aria-label': 'Début', onInput: () => { touched.add('time'); follow(); } }), to = h('input', { class: 'field', type: 'time', value: endAfter(`${two(start)}:00`), 'aria-label': 'Fin', onInput: () => touched.add('end') });
    const whole = h('input', { class: 'switch', type: 'checkbox', role: 'switch', 'aria-label': 'Toute la journée', onChange: () => { from.disabled = to.disabled = whole.checked; } });
    const place = h('input', { class: 'field', maxlength: '300', placeholder: t('Lieu (facultatif)'), 'aria-label': 'Lieu', autocomplete: 'off' }), notes = h('textarea', { class: 'field', rows: '2', maxlength: '4000', placeholder: t('Notes (facultatif)'), 'aria-label': 'Notes' });
    const calendars = h('select', { class: 'field', 'aria-label': 'Calendrier', disabled: true }, h('option', {}, t('Chargement…'))), problem = h('p', { class: 'form-note error', role: 'alert', hidden: true }), add = h('button', { class: 'btn primary', type: 'submit', disabled: true }, 'Ajouter');
    let list = [], read = { title: '' };
    /** La fin suit le début, d'une heure, tant qu'on n'y touche pas. */
    const follow = () => { if (!touched.has('end') && from.value) to.value = endAfter(from.value); };
    title.addEventListener('input', () => {
      read = parseWhen(title.value);
      if (read.date && !touched.has('date')) date.value = read.date;
      if (read.time && !touched.has('time')) { from.value = read.time; whole.checked = false; from.disabled = to.disabled = false; if (read.end && !touched.has('end')) to.value = read.end; else follow(); }
      hint.textContent = read.date || read.time ? t('Compris : {0}', [read.title, fmt.longDate(dateOf(date.value || read.date)), !whole.checked && fmt.time(new Date(`${date.value}T${from.value}`).getTime())].filter(Boolean).join(' · ')) : '';
    });
    const say = (message) => { problem.hidden = !message; problem.textContent = message; };
    api(`/api/calendar/writable?section=${encodeURIComponent(section.id)}`).then((found) => {
      list = found;
      calendars.replaceChildren(...(list.length ? list.map((c) => h('option', { value: `${c.source}|${c.href}`, selected: `${c.source}|${c.href}` === remembered() }, raw(c.account && c.account !== c.name ? `${c.name} (${c.account})` : c.name))) : [h('option', {}, t('Aucun'))]));
      calendars.disabled = list.length < 2;
      add.disabled = !list.length;
      if (!list.length) say(t('Aucun de vos calendriers n’accepte d’ajout : il faut un compte CalDAV (avec le droit d’écrire), ou un calendrier local de Home Assistant.'));
    }).catch((error) => say(error.message));
    const submit = async (e) => {
      e.preventDefault();
      // Les mots qui disent le moment ne sont pas du titre, si ce moment est bien celui des champs.
      const same = (read.date || read.time) && read.title && (!read.date || read.date === date.value) && (!read.time || whole.checked || read.time === from.value), name = (same ? read.title : title.value).trim();
      if (!name) return title.focus();
      const [y, m, d] = (date.value || keyOf(now)).split('-').map(Number), at = (value) => { const [hour, minute] = value.split(':').map(Number); return new Date(y, m - 1, d, hour, minute).getTime(); };
      const first = whole.checked ? Date.UTC(y, m - 1, d) : at(from.value || '09:00'), last = whole.checked ? first + 864e5 : to.value ? at(to.value) : first + 3600e3;
      if (last < first) return say(t('La fin est avant le début.'));
      const [source, href] = [calendars.value.slice(0, calendars.value.indexOf('|')), calendars.value.slice(calendars.value.indexOf('|') + 1)];
      add.disabled = true;
      say('');
      try {
        const { undo } = await api('/api/calendar/events', { method: 'POST', body: { section: section.id, source, href, title: name, location: place.value, description: notes.value, allDay: whole.checked, start: first, end: last } });
        try { localStorage.setItem(LAST, calendars.value); } catch { /* stockage indisponible */ }
        forgetMonths(section.id);
        close();
        done(name, undo && (() => api('/api/calendar/events/undo', { method: 'POST', body: { undo } }).then(() => forgetMonths(section.id))));
      } catch (error) { say(error.message); add.disabled = false; }
    };
    const row = (label, ...fields) => h('div', { class: 'form-row' }, h('span', {}, label), h('div', {}, fields));
    return h('form', { style: { display: 'contents' }, novalidate: true, onSubmit: submit }, h('h3', {}, 'Ajouter un rendez-vous'), title, hint,
      row('Date', date), row('Toute la journée', whole), row('De', from, h('span', {}, 'à'), to), row('Calendrier', calendars), place, notes, problem,
      h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onClick: close }, 'Annuler'), add));
  }, { cls: 'dialog new-event' });
}
