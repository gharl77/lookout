// Bourse et devises : cours d'un titre, d'un indice ou d'une paire de devises (Yahoo Finance, sans clé).
// Ce service n'a pas de contrat public : s'il change, la section affiche une erreur sans toucher au reste.
import { UserError, fetchJSON, settle, Cache } from './util.js';

const SYMBOL = /^[A-Za-z0-9.^=-]{1,20}$/;
// Ce service refuse les agents qui se présentent comme un navigateur sans en être un : Lookout s'y annonce sous son propre nom.
const HEADERS = { 'User-Agent': 'Lookout/1.0' };

const POINTS = 60, months = new Cache(200), MONTH_MS = 3 * 3600e3;
const chartURL = (symbol, range, interval) => `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`;
/** Points d'une série de cours : [moment (ms), cours], au plus `POINTS`, le dernier toujours compris. */
export function pointsOf(result) {
  const closes = result?.indicators?.quote?.[0]?.close ?? [], all = (result?.timestamp ?? []).map((at, i) => [at * 1000, closes[i]]).filter(([, y]) => Number.isFinite(y));
  if (all.length <= POINTS) return all;
  const step = (all.length - 1) / (POINTS - 1);
  return Array.from({ length: POINTS }, (_, i) => all[Math.round(i * step)]);
}
/** La séance : chaque cours à sa place entre l'ouverture et la fermeture ; celle d'un autre jour occupe toute la largeur. */
export function sessionCurve(result, previous) {
  const points = pointsOf(result), period = result?.meta?.currentTradingPeriod?.regular;
  if (points.length < 2) return null;
  let [from, to] = [points[0][0], points.at(-1)[0]];
  if (period && period.end > period.start && to >= period.start * 1000 && from >= period.start * 1000 - 60e3 && to <= period.end * 1000 + 30 * 60e3) [from, to] = [period.start * 1000, Math.max(period.end * 1000, to)];
  return to > from ? { base: Number.isFinite(previous) ? previous : null, points: points.map(([at, y]) => [Math.round(Math.min(1, Math.max(0, (at - from) / (to - from))) * 1000) / 1000, y]) } : null;
}
/** Le dernier mois, un cours par séance, jusqu'au cours du moment. */
async function monthCurve(symbol, price) {
  const known = months.get(symbol, MONTH_MS) ?? months.set(symbol, pointsOf((await fetchJSON(chartURL(symbol, '1mo', '1d'), HEADERS))?.chart?.result?.[0]).map(([, y]) => y));
  const list = [...known.slice(0, -1), price];
  return list.length > 2 ? { base: null, points: list.map((y, i) => [Math.round((i / (list.length - 1)) * 1000) / 1000, y]) } : null;
}

async function quote(item, curve) {
  const symbol = String(item.symbol ?? '').trim().toUpperCase();
  if (!SYMBOL.test(symbol)) throw new UserError('Symbole invalide : {0}', symbol || '?');
  let data;
  try { data = await fetchJSON(chartURL(symbol, '1d', curve === '1d' ? '5m' : '1d'), HEADERS); } catch (error) {
    if (error.status === 404) throw new UserError('Symbole introuvable : {0}', symbol);
    if (error.status === 429) throw new UserError('Le service de cours limite les demandes pour le moment');
    throw error;
  }
  const result = data?.chart?.result?.[0], meta = result?.meta;
  const price = Number(meta?.regularMarketPrice), previous = Number(meta?.chartPreviousClose ?? meta?.previousClose);
  if (!Number.isFinite(price)) throw new UserError('Aucun cours pour {0}', symbol);
  const change = Number.isFinite(previous) && previous ? price - previous : null;
  // Sans courbe, le cours reste : elle ne fait pas échouer le reste.
  const line = curve === '1d' ? sessionCurve(result, previous) : curve === '1mo' ? await monthCurve(symbol, price).catch(() => null) : null;
  return { ...(line ? { curve: line } : {}), id: item.id, symbol, name: String(item.name || meta.shortName || meta.longName || symbol).slice(0, 60), price,
    change, changePct: change === null ? null : (change / previous) * 100, currency: String(meta.currency ?? '').slice(0, 6),
    type: String(meta.instrumentType ?? '').slice(0, 20), time: meta.regularMarketTime ? meta.regularMarketTime * 1000 : null };
}

export async function fetchStocks(options) {
  const wanted = (options.symbols ?? []).filter((x) => x.enabled !== false && String(x.symbol ?? '').trim());
  if (!wanted.length) throw new UserError('Ajoutez au moins un symbole dans les réglages de la section');
  const quotes = [], sourceErrors = {};
  for (const r of await settle(wanted, (item) => quote(item, options.curve))) {
    if (r.error) sourceErrors[r.item.id] = r.error; else quotes.push(r.value);
  }
  if (!quotes.length) throw new UserError('{0}', Object.values(sourceErrors)[0]);
  return { quotes, sourceErrors };
}

/** Titres, indices et devises qui correspondent à une recherche, pour le choix dans les réglages. */
export async function searchSymbols(query) {
  const q = String(query ?? '').trim().slice(0, 40);
  if (q.length < 2) return [];
  const url = new URL('https://query1.finance.yahoo.com/v1/finance/search');
  url.search = new URLSearchParams({ q, quotesCount: '10', newsCount: '0' });
  const data = await fetchJSON(url, HEADERS);
  return (data?.quotes ?? []).filter((x) => SYMBOL.test(String(x.symbol ?? ''))).slice(0, 10)
    .map((x) => ({ symbol: x.symbol, name: String(x.shortname ?? x.longname ?? x.symbol).slice(0, 60), where: [x.exchDisp, x.typeDisp].filter(Boolean).join(' · ') }));
}
