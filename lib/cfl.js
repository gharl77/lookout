// Ligue canadienne de football : le fil public de son propre site (toute la saison, sans clé). ESPN ne la suit plus depuis 2022.
// Le classement n'y figure pas : il est établi d'après les résultats de la saison.
import { UserError, fetchJSON, parseDate, Cache } from './util.js';
import { t, getLang } from '../public/i18n.js';

const FEED = 'https://cflscoreboard.cfl.ca/json/scoreboard/rounds.json';
const EAST = new Set(['MTL', 'TOR', 'OTT', 'HAM', 'ATL']);
const seasons = new Cache(1);
// Le nom d'une équipe sans sa ville : « Winnipeg Blue Bombers » -> « Blue Bombers ».
const nickname = (name) => String(name ?? '?').replace(/^\S+\s+(?=\S)/, '');

function stateOf(game, date) {
  const status = String(game.status ?? '').toLowerCase();
  if (/complete|final|finished/.test(status)) return 'final';
  if (/postpon|cancel|suspend|delay|abandon/.test(status)) return 'other';
  if (/schedul|pre|upcoming|not.?started/.test(status)) return 'scheduled';
  return game.activePeriod || game.clock || (date <= Date.now() && Date.now() - date < 5 * 3600e3) ? 'live' : 'scheduled';
}
/** « 12:34 - 2e » pendant un match. */
function liveDetail(game) {
  const given = game.activePeriod, period = String((given && typeof given === 'object' ? given.name ?? given.number : given) ?? '').replace(/^Q(?=\d)/i, '');
  const said = /^\d$/.test(period) ? (getLang() === 'en' ? ['1st', '2nd', '3rd', '4th'][period - 1] ?? `${period}th` : period === '1' ? '1er' : `${period}e`) : /^OT/i.test(period) ? t('Prol.') : period;
  return [game.clock && String(game.clock), said].filter(Boolean).join(' - ') || t('En cours');
}

/** Matchs de la saison, réduits à l'essentiel. `fresh` : rien n'est repris de ce qu'on sait déjà. */
async function season(fresh = false) {
  const known = !fresh && seasons.get('rounds', 50e3);
  if (known) return known;
  let rounds;
  try { rounds = await fetchJSON(FEED); } catch { throw new UserError('Ligue introuvable ou indisponible'); }
  if (!Array.isArray(rounds)) throw new UserError('Ligue introuvable ou indisponible');
  const games = [], team = (x) => ({ id: String(x?.shortName ?? ''), name: String(x?.name ?? ''), score: Number(x?.score) || 0 });
  for (const round of rounds) {
    for (const g of round?.tournaments ?? []) {
      const date = parseDate(g?.date), home = team(g?.homeSquad), away = team(g?.awaySquad);
      if (!date || g.isHidden || !home.id || !away.id) continue;
      games.push({ id: String(g.cflId ?? g.id), date, home, away, type: String(round.type ?? ''), state: stateOf(g, date), clock: g.clock, activePeriod: g.activePeriod });
    }
  }
  if (!games.length) throw new UserError('Ligue introuvable ou indisponible');
  return seasons.set('rounds', games.sort((a, b) => a.date - b.date));
}
const link = (id) => `https://www.cfl.ca/games/${encodeURIComponent(id)}/`;

/** Matchs de la période, au format des pointages. */
export async function cflGames(league, { start, end }, fresh) {
  return (await season(fresh)).filter((g) => g.date >= start && g.date < end).map((g) => {
    const side = (mine, other) => ({ id: mine.id, abbreviation: mine.id, name: nickname(mine.name), score: g.state === 'scheduled' ? '' : String(mine.score), logo: null,
      isWinner: g.state === 'final' && mine.score > other.score });
    return { id: league.id + g.id, leagueID: league.id, league: league.name, date: g.date, state: g.state, detail: g.state === 'final' ? t('Final') : g.state === 'other' ? t('Remis') : liveDetail(g),
      away: side(g.away, g.home), home: side(g.home, g.away), link: link(g.id) };
  });
}

export async function cflTeams() {
  const teams = new Map();
  for (const g of await season()) for (const x of [g.home, g.away]) if (x.id !== 'TBD' && !teams.has(x.id)) teams.set(x.id, { id: x.id, name: x.name, logo: null });
  return [...teams.values()];
}

/** Fiche de chaque équipe d'après les matchs joués de la saison régulière, par division, dans l'ordre du classement. */
async function records(fresh) {
  const rows = new Map();
  for (const g of await season(fresh)) {
    if (g.type !== 'REG') continue;
    for (const [mine, other] of [[g.home, g.away], [g.away, g.home]]) {
      if (mine.id === 'TBD') continue;
      if (!rows.has(mine.id)) rows.set(mine.id, { teamID: mine.id, name: nickname(mine.name), fullName: mine.name, east: EAST.has(mine.id), played: 0, wins: 0, losses: 0, ties: 0, diff: 0, streak: [] });
      if (g.state !== 'final') continue;
      const row = rows.get(mine.id), result = mine.score > other.score ? 'W' : mine.score < other.score ? 'L' : 'T';
      row.played++;
      row[{ W: 'wins', L: 'losses', T: 'ties' }[result]]++;
      row.diff += mine.score - other.score;
      if (row.streak[0]?.[0] === result) row.streak.unshift(result); else row.streak = [result];
    }
  }
  const all = [...rows.values()].map((r) => ({ ...r, points: r.wins * 2 + r.ties, record: [r.wins, r.losses, ...(r.ties ? [r.ties] : [])].join('-') }));
  all.sort((a, b) => b.points - a.points || b.wins - a.wins || b.diff - a.diff || a.name.localeCompare(b.name));
  return [true, false].map((east) => ({ name: t(east ? 'Division Est' : 'Division Ouest'), rows: all.filter((r) => r.east === east) })).filter((g) => g.rows.length);
}

/** Classement des équipes suivies, pour les pointages. */
export async function cflStandings(league, fresh) {
  const chosen = new Set(league.teams.map((x) => x.id));
  return (await records(fresh)).flatMap((group) => group.rows.map((row, i) => ({ leagueID: league.id, league: league.name, teamID: row.teamID, name: row.name, logo: null,
    rank: i + 1, group: group.name, record: row.record, points: row.points, gamesPlayed: row.played }))).filter((row) => chosen.has(row.teamID));
}

/** Classement complet. Trois équipes par division vont aux séries (ou deux et une « croisée », selon les points). */
export async function cflTable() {
  const groups = await records(), french = getLang() !== 'en';
  if (!groups.some((g) => g.rows.some((r) => r.played))) throw new UserError('Classement indisponible pour cette ligue');
  const label = ([fr, en, minor]) => ({ label: french ? fr : en, minor: Boolean(minor) });
  return { columns: [['MJ', 'GP'], ['V', 'W'], ['D', 'L'], ['N', 'T'], ['PTS', 'PTS'], ['DIFF', 'DIFF', true], ['SÉQ', 'STRK', true]].map(label), cut: 3,
    groups: groups.map((g) => ({ name: g.name, rows: g.rows.map((r, i) => ({ rank: i + 1, teamID: r.teamID, name: r.name, logo: null, points: r.points,
      values: [r.played, r.wins, r.losses, r.ties, r.points, `${r.diff > 0 ? '+' : ''}${r.diff}`, r.streak.length ? `${french ? { W: 'V', L: 'D', T: 'N' }[r.streak[0]] : r.streak[0]}${r.streak.length}` : '–'].map(String) })) })) };
}

/** Fiche d'une équipe : ses matchs joués et à venir, et sa fiche de la saison. */
export async function cflTeamSheet(team, split) {
  const games = (await season()).filter((g) => g.state !== 'other' && (g.home.id === team.id || g.away.id === team.id)).map((g) => {
    const home = g.home.id === team.id, mine = home ? g.home : g.away, other = home ? g.away : g.home, played = g.state === 'final';
    return { id: g.id, date: g.date, played, home, opponent: nickname(other.name), logo: null, mine: played ? String(mine.score) : '', theirs: played ? String(other.score) : '',
      won: !played || mine.score === other.score ? null : mine.score > other.score, extra: '', link: link(g.id) };
  });
  const row = (await records()).flatMap((g) => g.rows).find((r) => r.teamID === team.id);
  return { teamID: team.id, name: row?.fullName ?? team.name, logo: null, record: row?.played ? row.record : '', standing: '', ...split(games), leaders: [] };
}
