// Widget de l'iPhone : le prochain rendez-vous à montrer, parmi ceux de la section Agenda (déjà en ordre).

/** Date « 2026-12-17 » d'un moment, dans un fuseau. */
const dayOf = (ms, zone) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);

/**
 * Le prochain rendez-vous, ou null. Une journée entière va de minuit à minuit UTC (une date, sans fuseau) : elle est finie quand sa date
 * l'est ici. Elle ne cache pas un rendez-vous à heure fixe du même jour. Les matchs suivis n'en sont pas.
 */
export function nextEvent(events, zone, now = Date.now()) {
  const today = dayOf(now, zone);
  const left = (events ?? []).filter((e) => !e.game && (e.allDay ? dayOf(e.end, 'UTC') > today : e.end > now));
  const first = left[0];
  if (!first?.allDay) return first ?? null;
  const day = [dayOf(first.start, 'UTC'), today].sort().at(-1);
  return left.find((e) => !e.allDay && dayOf(e.start, zone) === day) ?? first;
}
