// Un rendez-vous : ses détails dans une fenêtre, et le bouton qui mène à sa réunion en ligne.
import { h, raw, icon, fmt, t, openDialog, withLinks } from './ui.js';

const JOIN_EARLY = 10 * 60e3;
/** Peut-on rejoindre la réunion maintenant ? De dix minutes avant le début jusqu'à la fin. */
export const joinable = (e, now = Date.now()) => Boolean(e.join) && !e.allDay && now >= e.start - JOIN_EARLY && now < Math.max(e.end, e.start + 30 * 60e3);
/** Moments où la carte change d'allure : le début, la fin, et dix minutes avant une réunion en ligne. */
export const moments = (e) => (e.allDay ? [] : [e.start, e.end, ...(e.leave ? [e.leave.at] : []), ...(e.join ? [e.start - JOIN_EARLY, e.start + 30 * 60e3] : [])]);
export const joinLink = (e, cls = 'btn small') => h('a', { class: `${cls} join`, href: e.join, target: '_blank', rel: 'noopener noreferrer', 'aria-label': t('Rejoindre : {0}', e.title || t('(sans titre)')) }, icon('video'), h('span', {}, 'Rejoindre'));
/** Le lieu tient-il dans une adresse web ? On n'en montre que le site. */
export const placeName = (location) => { if (!/^https?:\/\/\S+$/i.test(location ?? '')) return location ?? ''; try { return new URL(location).host.replace(/^www\./, ''); } catch { return location; } };

/** « mardi 1er décembre, de 10 h 00 à 11 h 00 », « du 1er au 3 décembre ». */
function whenOf(e) {
  const long = { weekday: 'long', day: 'numeric', month: 'long' }, cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  if (e.allDay) {
    // Journée entière : des dates sans fuseau (minuit UTC) ; la fin est le lendemain du dernier jour.
    const last = Math.max(e.start, e.end - 864e5), day = (ms) => fmt.date(ms, { ...long, timeZone: 'UTC' });
    return cap(last > e.start ? t('Du {0} au {1}', day(e.start), day(last)) : day(e.start));
  }
  const day = (ms) => fmt.date(ms, long), same = new Date(e.start).toDateString() === new Date(e.end).toDateString();
  if (e.end <= e.start) return cap(t('{0}, à {1}', day(e.start), fmt.time(e.start)));
  return cap(same ? t('{0}, de {1} à {2}', day(e.start), fmt.time(e.start), fmt.time(e.end)) : t('Du {0}, {1}, au {2}, {3}', day(e.start), fmt.time(e.start), day(e.end), fmt.time(e.end)));
}

export function openEvent(e) {
  const place = e.location && (/^https?:\/\//i.test(e.location) ? e.location : `https://maps.apple.com/?${new URLSearchParams({ q: e.location })}`);
  const row = (name, ...content) => h('div', { class: 'event-row' }, icon(name), h('div', {}, ...content));
  openDialog((close) => [
    h('h3', {}, e.title ? raw(e.title) : '(sans titre)'),
    h('div', { class: 'event-info' },
      row('clock', raw(whenOf(e))),
      e.leave && row('car', raw(t('Partir à {0} ({1} de route)', fmt.time(e.leave.at), fmt.duration(e.leave.duration)))),
      e.calendar && row('calendar', raw(e.calendar)),
      e.tv?.length > 0 && row('tv', raw(e.tv.join(', '))),
      place && row('pin', h('a', { href: place, target: '_blank', rel: 'noopener noreferrer' }, raw(placeName(e.location)))),
      e.join && row('video', h('a', { href: e.join, target: '_blank', rel: 'noopener noreferrer' }, raw(placeName(e.join))))),
    e.description && !e.game && h('div', { class: 'event-text' }, withLinks(e.description)),
    h('div', { class: 'actions' }, e.link && h('a', { class: 'btn', href: e.link, target: '_blank', rel: 'noopener noreferrer' }, 'Ouvrir'),
      h('button', { class: `btn${e.join ? '' : ' primary'}`, onClick: close }, 'Fermer'), e.join && joinLink(e, 'btn primary')),
  ], { cls: 'dialog event' });
}
