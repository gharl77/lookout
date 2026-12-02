// LNH : les chaînes de télé, les buteurs et le calendrier des équipes, par l'API publique de la ligue. Les pointages viennent d'ESPN, qui
// ne connaît que les chaînes américaines : ceci les complète, et leur absence n'empêche rien.
import { fetchJSON, parseDate, Cache } from './util.js';
import { getLang } from '../public/i18n.js';

const API = 'https://api-web.nhle.com/v1';
// Cinq équipes n'ont pas le même sigle chez ESPN.
const CODES = { LA: 'LAK', NJ: 'NJD', SJ: 'SJS', TB: 'TBL', UTAH: 'UTA' };
export const nhlCode = (espn) => CODES[espn] ?? espn;
export const isNHL = (league) => (league.provider ?? 'espn') === 'espn' && /^[/\s]*hockey\/nhl[/\s]*$/i.test(String(league.path ?? ''));

const days = new Cache(40), seasons = new Cache(40);
const LIVE = /^(LIVE|CRIT)$/;
/** Matchs d'une journée (« 2026-12-02 »), tels que la ligue les donne. Pendant un match, ils sont redemandés chaque minute. */
async function dayOf(key, fresh) {
  const known = days.get(key, Infinity), playing = known?.games.some((g) => LIVE.test(g.gameState) || (g.gameState === 'PRE') || (g.gameState === 'FUT' && Date.parse(g.startTimeUTC) < Date.now() + 10 * 60e3 && Date.parse(g.startTimeUTC) > Date.now() - 4 * 3600e3));
  if (known && !fresh && Date.now() - known.at < (playing ? 45e3 : known.games.every((g) => /^(OFF|FINAL)$/.test(g.gameState)) && known.games.length ? 6 * 3600e3 : 15 * 60e3)) return known.games;
  try { return days.set(key, { at: Date.now(), games: (await fetchJSON(`${API}/score/${key}`, {}, 6000, false)).games ?? [] }).games; } catch (error) { if (known) return known.games; throw error; }
}

/** Chaînes d'un match pour un pays : celles de tout le pays d'abord, puis les locales. */
export function channels(game, country) {
  const order = { N: 0, H: 1, A: 2 };
  const list = (game.tvBroadcasts ?? []).filter((x) => x.countryCode === country && x.network).sort((a, b) => (order[a.market] ?? 3) - (order[b.market] ?? 3));
  return [...new Set(list.map((x) => (/^TVAS\d?$/.test(x.network) ? `TVA Sports${x.network.slice(4) && ` ${x.network.slice(4)}`}` : x.network === 'Prime' ? 'Prime Video' : String(x.network).slice(0, 20))))].slice(0, 4);
}
const period = (d) => { const n = d?.number ?? 0, en = getLang() === 'en'; return d?.periodType === 'OT' ? (en ? 'OT' : 'Prol.') : d?.periodType === 'SO' ? (en ? 'SO' : 'TB') : en ? ['', '1st', '2nd', '3rd'][n] ?? `${n}th` : n === 1 ? '1re' : `${n}e`; };
/** Buts d'un match, dans l'ordre : { side, name, short, count, period, time, away, home, how }. */
export function goalsOf(game) {
  return (game.goals ?? []).filter((x) => x.periodDescriptor?.periodType !== 'SO').map((x) => ({ side: x.teamAbbrev?.default === game.homeTeam?.abbrev || x.teamAbbrev === game.homeTeam?.abbrev ? 'home' : 'away',
    name: [x.firstName?.default, x.lastName?.default].filter(Boolean).join(' ') || x.name?.default || '?', short: x.lastName?.default ?? x.name?.default ?? '?', count: Number(x.goalsToDate) || null,
    period: period(x.periodDescriptor), time: String(x.timeInPeriod ?? '').slice(0, 5), away: Number(x.awayScore) || 0, home: Number(x.homeScore) || 0,
    how: x.goalModifier === 'empty-net' ? 'empty' : x.strength === 'pp' ? 'pp' : x.strength === 'sh' ? 'sh' : '' }));
}

const key = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
/**
 * Ajoute aux matchs d'une ligue ce que la LNH en dit : `tv` (chaînes du pays choisi) et `goals` (matchs des équipes suivies). `games` :
 * au format des pointages, avec les sigles d'ESPN.
 */
export async function withNHL(games, league, { tv = 'CA', showGoals = true, fresh = false } = {}) {
  if (!games.length || (!tv && !showGoals)) return games;
  const followed = new Set((league.teams ?? []).map((x) => x.id)), given = [];
  await Promise.all([...new Set(games.map((g) => key(g.date)))].map(async (day) => { try { given.push(...await dayOf(day, fresh)); } catch { /* sans ces détails */ } }));
  return games.map((g) => {
    const match = given.find((x) => x.awayTeam?.abbrev === nhlCode(g.away.id) && x.homeTeam?.abbrev === nhlCode(g.home.id) && Math.abs(Date.parse(x.startTimeUTC) - g.date) < 12 * 3600e3);
    if (!match) return g;
    const mine = followed.has(g.away.id) || followed.has(g.home.id), list = tv && g.state !== 'final' ? channels(match, tv) : [];
    return { ...g, ...(list.length ? { tv: list } : {}), ...(showGoals && mine && ['live', 'final'].includes(g.state) ? { goals: goalsOf(match) } : {}) };
  });
}

/** Matchs d'une équipe pour la saison : [{ id, date, home, opponent, place, tv, played, link }]. `code` : son sigle chez ESPN. */
export async function nhlSchedule(code, country) {
  const team = nhlCode(code), known = seasons.get(team, 6 * 3600e3);
  const games = known ?? seasons.set(team, (await fetchJSON(`${API}/club-schedule-season/${encodeURIComponent(team)}/now`)).games ?? []);
  return games.map((g) => {
    const home = g.homeTeam?.abbrev === team, other = home ? g.awayTeam : g.homeTeam, lang = getLang();
    return { id: String(g.id), date: parseDate(g.startTimeUTC), home, opponent: other?.commonName?.[lang] ?? other?.commonName?.default ?? other?.abbrev ?? '?', place: String(g.venue?.[lang] ?? g.venue?.default ?? '').slice(0, 80),
      tv: country ? channels(g, country) : [], played: /^(OFF|FINAL)$/.test(g.gameState), off: g.gameScheduleState !== 'OK', link: g.gameCenterLink ? `https://www.nhl.com${lang === 'fr' ? '/fr' : ''}${g.gameCenterLink}` : null };
  }).filter((g) => g.date);
}
