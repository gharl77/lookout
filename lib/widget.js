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

const active = (events, zone, now) => { const today = dayOf(now, zone); return (events ?? []).filter((e) => !e.game && (e.allDay ? dayOf(e.end, 'UTC') > today : e.end > now)); };
/** Les prochains rendez-vous, dans l'ordre de l'agenda : ni finis, ni des matchs. */
export const upcoming = (events, zone, now = Date.now(), count = 5) => active(events, zone, now).slice(0, count);

/** Les jours de prévision à partir d'aujourd'hui, à la date (un jour de changement d'heure ne dure pas 24 h). */
export function forecast(days, now = Date.now(), count = 5, zone = undefined) {
  const today = dayOf(now, zone);
  return (days ?? []).filter((d) => dayOf(d.date, zone) >= today).slice(0, count);
}

/**
 * Les matchs à montrer, le plus utile d'abord : en cours, puis à venir (le plus proche), puis finis (le plus récent).
 * La section ne reçoit déjà que les matchs des équipes suivies, quand il y en a.
 */
export function gamesFor(games, now = Date.now(), count = 4) {
  const rank = (g) => (g.state === 'live' ? 0 : g.state === 'scheduled' && g.date > now - 4 * 3600e3 ? 1 : 2);
  const side = (team) => ({ abbreviation: String(team?.abbreviation ?? '?').slice(0, 6), name: String(team?.name ?? '').slice(0, 40), score: String(team?.score ?? '').slice(0, 4) });
  return (games ?? []).filter((g) => g.state !== 'other' && g.away && g.home).map((g) => ({ g, r: rank(g) }))
    .sort((a, b) => a.r - b.r || (a.r === 2 ? b.g.date - a.g.date : a.g.date - b.g.date)).slice(0, count)
    .map(({ g }) => ({ league: String(g.league ?? '').slice(0, 40), state: g.state, detail: String(g.detail ?? '').slice(0, 40), date: g.date, away: side(g.away), home: side(g.home), link: g.link ?? null }));
}

/** Les trajets, réduits à l'essentiel : minutes, kilomètres, par où. Un trajet en panne garde son nom et dit pourquoi. */
export const commutes = (routes, count = 4) => (routes ?? []).slice(0, count).map((r) => ({ name: String(r.name ?? '').slice(0, 60), minutes: r.error ? null : Math.round(r.duration / 60),
  km: r.error || !r.distance ? null : Math.round(r.distance / 1000), via: String(r.via ?? '').slice(0, 60) || null, error: r.error ? String(r.error).slice(0, 120) : null }));

/** Ce que le widget peut demander (« ?show=news,weather »). Sans rien : comme avant, les titres, la météo et le prochain rendez-vous. */
export const PARTS = ['news', 'weather', 'next', 'events', 'forecast', 'commutes', 'games', 'podcast', 'moments'];
export function partsOf(text) {
  const asked = String(text ?? '').split(',').map((x) => x.trim().toLowerCase()).filter((x) => PARTS.includes(x));
  return new Set(asked.length ? asked : ['news', 'weather', 'next']);
}
