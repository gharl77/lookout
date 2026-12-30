// Agenda : prochains événements de calendriers publiés au format iCalendar (.ics) — Google, iCloud, Outlook… —, d'un compte CalDAV
// (voir dav.js) ou de Home Assistant (voir hass.js). Les répétitions courantes sont développées.
import { UserError, fetchText, settle, Cache, decodeEntities, plain } from './util.js';
import { davEvents } from './dav.js';
import { hassEvents } from './hass.js';
import { withLeave } from './leave.js';
import { withWeather } from './eventweather.js';
import { t } from '../public/i18n.js';

const cache = new Cache();
const SHARED_MS = 60e3;   // un même calendrier placé dans plusieurs sections n'est téléchargé qu'une fois par minute
const DAY = 24 * 3600e3;
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

// Noms de fuseaux de Windows (Outlook, Exchange) et leur équivalent.
const WINDOWS_ZONES = new Map(`Dateline Standard Time=Etc/GMT+12|UTC-11=Etc/GMT+11|Aleutian Standard Time=America/Adak|Hawaiian Standard Time=Pacific/Honolulu|Marquesas Standard Time=Pacific/Marquesas
Alaskan Standard Time=America/Anchorage|UTC-09=Etc/GMT+9|Pacific Standard Time (Mexico)=America/Tijuana|UTC-08=Etc/GMT+8|Pacific Standard Time=America/Los_Angeles|US Mountain Standard Time=America/Phoenix
Mountain Standard Time (Mexico)=America/Mazatlan|Mountain Standard Time=America/Denver|Yukon Standard Time=America/Whitehorse|Central America Standard Time=America/Guatemala|Central Standard Time=America/Chicago
Easter Island Standard Time=Pacific/Easter|Central Standard Time (Mexico)=America/Mexico_City|Canada Central Standard Time=America/Regina|SA Pacific Standard Time=America/Bogota
Eastern Standard Time (Mexico)=America/Cancun|Eastern Standard Time=America/Toronto|Haiti Standard Time=America/Port-au-Prince|Cuba Standard Time=America/Havana|US Eastern Standard Time=America/Indiana/Indianapolis
Turks And Caicos Standard Time=America/Grand_Turk|Paraguay Standard Time=America/Asuncion|Atlantic Standard Time=America/Halifax|Venezuela Standard Time=America/Caracas|Central Brazilian Standard Time=America/Cuiaba
SA Western Standard Time=America/La_Paz|Pacific SA Standard Time=America/Santiago|Newfoundland Standard Time=America/St_Johns|Tocantins Standard Time=America/Araguaina|E. South America Standard Time=America/Sao_Paulo
SA Eastern Standard Time=America/Cayenne|Argentina Standard Time=America/Argentina/Buenos_Aires|Greenland Standard Time=America/Nuuk|Montevideo Standard Time=America/Montevideo|Magallanes Standard Time=America/Punta_Arenas
Saint Pierre Standard Time=America/Miquelon|Bahia Standard Time=America/Bahia|UTC-02=Etc/GMT+2|Azores Standard Time=Atlantic/Azores|Cape Verde Standard Time=Atlantic/Cape_Verde|UTC=Etc/UTC|GMT Standard Time=Europe/London
Greenwich Standard Time=Atlantic/Reykjavik|Sao Tome Standard Time=Africa/Sao_Tome|Morocco Standard Time=Africa/Casablanca|W. Europe Standard Time=Europe/Berlin|Central Europe Standard Time=Europe/Budapest
Romance Standard Time=Europe/Paris|Central European Standard Time=Europe/Warsaw|W. Central Africa Standard Time=Africa/Lagos|Jordan Standard Time=Asia/Amman|GTB Standard Time=Europe/Bucharest
Middle East Standard Time=Asia/Beirut|Egypt Standard Time=Africa/Cairo|E. Europe Standard Time=Europe/Chisinau|Syria Standard Time=Asia/Damascus|West Bank Standard Time=Asia/Hebron|South Africa Standard Time=Africa/Johannesburg
FLE Standard Time=Europe/Kiev|Israel Standard Time=Asia/Jerusalem|South Sudan Standard Time=Africa/Juba|Kaliningrad Standard Time=Europe/Kaliningrad|Sudan Standard Time=Africa/Khartoum|Libya Standard Time=Africa/Tripoli
Namibia Standard Time=Africa/Windhoek|Arabic Standard Time=Asia/Baghdad|Turkey Standard Time=Europe/Istanbul|Arab Standard Time=Asia/Riyadh|Belarus Standard Time=Europe/Minsk|Russian Standard Time=Europe/Moscow
E. Africa Standard Time=Africa/Nairobi|Iran Standard Time=Asia/Tehran|Arabian Standard Time=Asia/Dubai|Astrakhan Standard Time=Europe/Astrakhan|Azerbaijan Standard Time=Asia/Baku|Russia Time Zone 3=Europe/Samara
Mauritius Standard Time=Indian/Mauritius|Saratov Standard Time=Europe/Saratov|Georgian Standard Time=Asia/Tbilisi|Volgograd Standard Time=Europe/Volgograd|Caucasus Standard Time=Asia/Yerevan|Afghanistan Standard Time=Asia/Kabul
West Asia Standard Time=Asia/Tashkent|Ekaterinburg Standard Time=Asia/Yekaterinburg|Pakistan Standard Time=Asia/Karachi|Qyzylorda Standard Time=Asia/Qyzylorda|India Standard Time=Asia/Calcutta|Sri Lanka Standard Time=Asia/Colombo
Nepal Standard Time=Asia/Katmandu|Central Asia Standard Time=Asia/Almaty|Bangladesh Standard Time=Asia/Dhaka|Omsk Standard Time=Asia/Omsk|Myanmar Standard Time=Asia/Rangoon|SE Asia Standard Time=Asia/Bangkok
Altai Standard Time=Asia/Barnaul|W. Mongolia Standard Time=Asia/Hovd|North Asia Standard Time=Asia/Krasnoyarsk|N. Central Asia Standard Time=Asia/Novosibirsk|Tomsk Standard Time=Asia/Tomsk|China Standard Time=Asia/Shanghai
North Asia East Standard Time=Asia/Irkutsk|Singapore Standard Time=Asia/Singapore|W. Australia Standard Time=Australia/Perth|Taipei Standard Time=Asia/Taipei|Ulaanbaatar Standard Time=Asia/Ulaanbaatar
Aus Central W. Standard Time=Australia/Eucla|Transbaikal Standard Time=Asia/Chita|Tokyo Standard Time=Asia/Tokyo|North Korea Standard Time=Asia/Pyongyang|Korea Standard Time=Asia/Seoul|Yakutsk Standard Time=Asia/Yakutsk
Cen. Australia Standard Time=Australia/Adelaide|AUS Central Standard Time=Australia/Darwin|E. Australia Standard Time=Australia/Brisbane|AUS Eastern Standard Time=Australia/Sydney|West Pacific Standard Time=Pacific/Port_Moresby
Tasmania Standard Time=Australia/Hobart|Vladivostok Standard Time=Asia/Vladivostok|Lord Howe Standard Time=Australia/Lord_Howe|Bougainville Standard Time=Pacific/Bougainville|Magadan Standard Time=Asia/Magadan
Norfolk Standard Time=Pacific/Norfolk|Sakhalin Standard Time=Asia/Sakhalin|Central Pacific Standard Time=Pacific/Guadalcanal|New Zealand Standard Time=Pacific/Auckland|UTC+12=Etc/GMT-12|Fiji Standard Time=Pacific/Fiji
Chatham Islands Standard Time=Pacific/Chatham|UTC+13=Etc/GMT-13|Tonga Standard Time=Pacific/Tongatapu|Samoa Standard Time=Pacific/Apia|Line Islands Standard Time=Pacific/Kiritimati`
  .split(/[|\n]/).map((x) => x.split('=')));

/** Décalage d'un fuseau à un instant donné, en millisecondes (heure locale − UTC). */
const formatters = new Map();
function zoneOffset(ms, zone) {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    if (formatters.size >= 300) formatters.clear();   // des fuseaux inventés à la chaîne ne font pas grossir la mémoire
    formatters.set(zone, f);
  }
  const at = Math.floor(ms / 1000) * 1000;
  // « 3/8/2026, 03:00:00 », lu d'une expression : trois fois plus rapide que formatToParts, appelé deux fois par date d'un agenda.
  const m = /^(\d+)\/(\d+)\/(\d+),? (\d+):(\d+):(\d+)$/.exec(f.format(ms));
  if (m) return Date.UTC(+m[3], m[1] - 1, +m[2], +m[4], +m[5], +m[6]) - at;
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - at;
}
/** Instant réel d'une heure « au mur » (exprimée comme si elle était en UTC) dans un fuseau. */
export function wallToUTC(wall, zone) {
  if (!zone) return wall;
  const first = wall - zoneOffset(wall, zone);
  return wall - zoneOffset(first, zone);   // second passage : corrige autour des changements d'heure
}
// Vérifier un nom de fuseau coûte cher (un formateur créé pour rien), et un agenda répète le même pour chaque date : le verdict est gardé.
const zones = new Map();   // nom -> son nom habituel s'il est valide (« aMeRiCa/tOrOnTo » -> « America/Toronto »), sinon null
function validZone(name) {
  if (!name) return null;
  let known = zones.get(name);
  if (known === undefined) {
    try { known = new Intl.DateTimeFormat('en-US', { timeZone: name }).resolvedOptions().timeZone; } catch { known = null; }
    if (zones.size >= 500) zones.clear();   // des noms inventés à la chaîne ne font pas grossir la liste
    zones.set(name, known);
  }
  return known;
}
/** Fuseau d'une date iCalendar : nom habituel, nom de Windows, ou nom habituel à la fin d'un chemin (« /mozilla.org/…/America/Toronto »). */
const zoneNamed = (name) => validZone(name) ?? validZone(WINDOWS_ZONES.get(name)) ?? validZone(/([A-Za-z_]+\/[A-Za-z_+-]+(?:\/[A-Za-z_]+)?)$/.exec(name ?? '')?.[1]);

/** Décode une valeur de texte iCalendar (\n, \, \;). */
const unescape = (value) => value.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();

/** Lit une date iCalendar. Renvoie { wall, zone, allDay } : `wall` est l'heure au mur, écrite comme un instant UTC. */
function readDate(value, params, fallbackZone) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  if (!m[4]) return { wall, zone: null, allDay: true };
  if (m[7]) return { wall, zone: null, allDay: false };   // déjà en UTC
  // Fuseau inconnu ou heure « flottante » : celui de l'installation.
  return { wall, zone: zoneNamed(params.TZID) ?? fallbackZone, allDay: false };
}
const toInstant = (d) => (d.allDay ? d.wall : wallToUTC(d.wall, d.zone));

function readDuration(value) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value.trim());
  if (!m) return 0;
  const ms = (+(m[2] ?? 0) * 7 + +(m[3] ?? 0)) * DAY + +(m[4] ?? 0) * 3600e3 + +(m[5] ?? 0) * 60e3 + +(m[6] ?? 0) * 1000;
  return m[1] === '-' ? -ms : ms;
}

/** L'adresse mène-t-elle chez Google (calendar.google.com) ? D'après le nom du serveur, pas d'un bout de l'adresse. */
const isGoogle = (url) => { try { return /(^|\.)google\.com$/i.test(new URL(url).hostname); } catch { return false; } };

/** Découpe un fichier iCalendar en événements bruts : { NOM: [{ value, params }] }. */
export function parseICS(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const events = [];
  let current = null, depth = 0, name = '';
  for (const line of lines) {
    if (/^BEGIN:VEVENT$/i.test(line)) { current = {}; depth = 0; continue; }
    if (/^END:VEVENT$/i.test(line)) { if (current) events.push(current); current = null; continue; }
    if (!current) {
      const cal = /^X-WR-CALNAME[^:]*:(.*)$/i.exec(line);
      if (cal) name = unescape(cal[1]);
      continue;
    }
    // Alarmes et autres blocs imbriqués dans l'événement : ignorés.
    if (/^BEGIN:/i.test(line)) { depth++; continue; }
    if (/^END:/i.test(line)) { depth--; continue; }
    if (depth > 0) continue;
    const found = property(line);
    if (found) (current[found.name] ??= []).push({ value: found.value, params: found.params });
  }
  return { name, events };
}

/**
 * Une ligne « NOM;PARAM=valeur;PARAM="valeur:avec;signes":contenu » : { name, params, value }, ou null si ce n'en est pas une.
 * Lue d'un trait, caractère par caractère : une ligne piégée (des milliers de paramètres sans « : » final) ne peut pas faire durer
 * la lecture, comme le faisait une expression régulière qui essayait toutes les façons de la découper.
 */
export function property(line) {
  const name = /^[A-Za-z0-9-]+/.exec(line)?.[0];
  if (!name) return null;
  const params = {}, delimiter = (c) => c === ':' || c === ';';
  let i = name.length;
  while (line[i] === ';') {
    let j = i + 1;
    while (j < line.length && !delimiter(line[j]) && line[j] !== '=') j++;
    if (j === i + 1 || line[j] !== '=') return null;   // paramètre sans nom, ou sans « = »
    const key = line.slice(i + 1, j).toUpperCase(), close = line[j + 1] === '"' ? line.indexOf('"', j + 2) : -1;
    if (close !== -1 && delimiter(line[close + 1] ?? '')) { params[key] = line.slice(j + 2, close); i = close + 1; continue; }
    let end = j + 1;
    while (end < line.length && !delimiter(line[end])) end++;
    params[key] = line.slice(j + 1, end).replace(/^"|"$/g, '');
    i = end;
  }
  return line[i] === ':' ? { name: name.toUpperCase(), params, value: line.slice(i + 1) } : null;
}

const utcDay = (wall) => { const d = new Date(wall); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
const daysIn = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
// Listes BY… sans doublons et bornées : une règle piégée (« BYMONTHDAY=15,15,15… » par milliers) ne se relit pas à chaque jour.
const numbers = (text, limit, most = Infinity) => [...new Set(String(text ?? '').split(',').map((x) => parseInt(x, 10)).filter((x) => x && Math.abs(x) <= limit))].slice(0, most);
// Une vraie règle tient en quelques dizaines de caractères ; au-delà de celle-ci, elle n'est pas développée.
const LONGEST_RULE = 2000;
// Travail permis pour développer les répétitions d'un calendrier (jours examinés, toutes règles confondues). Un vrai
// calendrier en use une fraction ; épuisé, les règles suivantes ne rendent que leur premier événement.
const EXPANSION_BUDGET = 4e6;

/**
 * Occurrences d'une règle de répétition (RFC 5545, heures au mur) entre deux bornes : jour, semaine, mois et année, avec
 * BYMONTH, BYMONTHDAY, BYYEARDAY, BYDAY (avec rang), BYSETPOS et WKST. Une fréquence plus fine qu'un jour n'est pas
 * développée : seul le premier événement est rendu. `budget` est partagé par les règles d'un même calendrier.
 */
function expand(start, rule, fromWall, toWall, instantOf = (wall) => wall, budget = { left: EXPANSION_BUDGET }) {
  if (rule.length > LONGEST_RULE || budget.left <= 0) return [start];
  const spend = (n) => { budget.left -= n; };
  const parts = Object.fromEntries(rule.split(';').map((x) => x.split('=')).filter((x) => x.length === 2).map(([k, v]) => [k.trim().toUpperCase(), v.trim().toUpperCase()]));
  const freq = parts.FREQ, interval = Math.max(1, parseInt(parts.INTERVAL ?? '1', 10) || 1);
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq)) return [start];
  let remaining = parts.COUNT ? parseInt(parts.COUNT, 10) : Infinity;
  const untilRaw = parts.UNTIL && /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2}))?/.exec(parts.UNTIL);
  // « UNTIL » avec une heure est un instant en UTC ; sans heure, c'est une date au mur (dernier jour compris).
  const untilValue = untilRaw ? Date.UTC(+untilRaw[1], +untilRaw[2] - 1, +untilRaw[3], +(untilRaw[4] ?? 23), +(untilRaw[5] ?? 59), +(untilRaw[6] ?? 59)) : Infinity;
  const beyond = (wall) => (untilRaw?.[4] ? instantOf(wall) > untilValue : wall > untilValue);
  const horizon = Math.min(toWall, untilValue + DAY);   // borne large pour arrêter le parcours ; `beyond` tranche au cas par cas
  const first = new Date(start), firstDay = utcDay(start), timeOfDay = start - firstDay, firstDate = first.getUTCDate();

  const byMonth = new Set(numbers(parts.BYMONTH, 12).map((m) => m - 1)), byMonthDay = numbers(parts.BYMONTHDAY, 31), byYearDay = numbers(parts.BYYEARDAY, 366, 366), bySetPos = numbers(parts.BYSETPOS, 366, 53);
  // Un rang au-delà de 53 ne tombe jamais : ramené à 54, il ne compte qu'une fois.
  const byDay = [...new Map((parts.BYDAY ?? '').split(',').map((x) => /^([+-]?\d+)?([A-Z]{2})$/.exec(x.trim())).filter(Boolean)
    .map((m) => ({ nth: m[1] ? Math.max(-54, Math.min(54, parseInt(m[1], 10))) : 0, day: WEEKDAYS.indexOf(m[2]) })).filter((x) => x.day >= 0)
    .map((x) => [`${x.nth}${x.day}`, x])).values()].slice(0, 35);
  const weekStart = Math.max(0, WEEKDAYS.indexOf(parts.WKST ?? 'MO'));
  const weekday = (day) => new Date(day).getUTCDay(), inMonth = (day) => !byMonth.size || byMonth.has(new Date(day).getUTCMonth());
  const onWeekday = (day) => !byDay.length || byDay.some((x) => x.day === weekday(day));
  const onMonthDay = (day) => {
    if (!byMonthDay.length) return true;
    const d = new Date(day), n = daysIn(d.getUTCFullYear(), d.getUTCMonth());
    return byMonthDay.some((x) => (x > 0 ? x : n + 1 + x) === d.getUTCDate());
  };

  /** Jours d'une suite de jours consécutifs retenus par BYDAY ; un rang (« 2MO », « -1FR ») se compte dans cette suite. */
  const pickWeekdays = (from, length) => {
    const out = new Set(), w = weekday(from);
    for (const { nth, day } of byDay) {
      // Ce jour de semaine tombe tous les 7 jours à partir du premier : `count` fois dans la suite.
      const offset = (day - w + 7) % 7, count = offset < length ? Math.floor((length - 1 - offset) / 7) + 1 : 0, at = (k) => from + (offset + 7 * k) * DAY;
      if (!nth) for (let k = 0; k < count; k++) out.add(at(k));
      else { const k = nth > 0 ? nth - 1 : count + nth; if (k >= 0 && k < count) out.add(at(k)); }
    }
    spend(1 + byDay.length + out.size * (1 + byMonthDay.length));
    return [...out];
  };
  const monthDays = (y, m) => {
    const n = daysIn(y, m), base = Date.UTC(y, m, 1);
    if (byDay.length) return pickWeekdays(base, n).filter(onMonthDay);
    if (byMonthDay.length) {
      spend(byMonthDay.length);
      return [...new Set(byMonthDay.map((x) => (x > 0 ? x : n + 1 + x)).filter((x) => x >= 1 && x <= n))].sort((a, b) => a - b).map((x) => base + (x - 1) * DAY);
    }
    return firstDate <= n ? [base + (firstDate - 1) * DAY] : [];
  };
  const yearDays = (y) => {
    const base = Date.UTC(y, 0, 1), length = Math.round((Date.UTC(y + 1, 0, 1) - base) / DAY), months = byMonth.size ? [...byMonth] : [...Array(12).keys()];
    if (byYearDay.length) {
      spend(byYearDay.length * (1 + byDay.length));
      return byYearDay.map((x) => base + (x > 0 ? x - 1 : length + x) * DAY).filter((d) => inMonth(d) && onWeekday(d));
    }
    if (byDay.length && !byMonth.size && !byMonthDay.length) return pickWeekdays(base, length);   // rang dans l'année
    if (byMonth.size || byMonthDay.length) return months.flatMap((m) => monthDays(y, m));
    return monthDays(y, first.getUTCMonth());
  };
  /** Jours de la période numéro `step`, et début de cette période (pour savoir quand s'arrêter). */
  const period = (step) => {
    if (freq === 'DAILY') { const day = firstDay + step * interval * DAY; return [day, inMonth(day) && onWeekday(day) && onMonthDay(day) ? [day] : []]; }
    if (freq === 'WEEKLY') {
      const monday = firstDay - ((weekday(firstDay) - weekStart + 7) % 7) * DAY + step * interval * 7 * DAY;
      const days = byDay.length ? byDay.map((x) => x.day) : [weekday(firstDay)];
      return [monday, [...new Set(days)].map((d) => monday + ((d - weekStart + 7) % 7) * DAY).filter(inMonth)];
    }
    if (freq === 'MONTHLY') {
      const index = first.getUTCMonth() + step * interval, y = first.getUTCFullYear() + Math.floor(index / 12), m = index % 12;
      return [Date.UTC(y, m, 1), byMonth.size && !byMonth.has(m) ? [] : monthDays(y, m)];
    }
    const y = first.getUTCFullYear() + step * interval;
    return [Date.UTC(y, 0, 1), yearDays(y)];
  };

  /** Jours retenus de la période numéro `step` : BYSETPOS choisit parmi ses jours (« le dernier jour ouvrable du mois »). */
  const chosenIn = (step) => {
    const [begins, days] = period(step);
    spend(1 + byDay.length + byMonthDay.length + days.length + bySetPos.length);
    days.sort((a, b) => a - b);
    return [begins, bySetPos.length ? [...new Set(bySetPos.map((p) => (p > 0 ? days[p - 1] : days[days.length + p])))].filter((d) => d !== undefined).sort((a, b) => a - b) : days];
  };

  const out = [];
  // Inutile de parcourir les années passées : on saute juste avant la période demandée. Avec « COUNT », seulement si chaque
  // période compte autant d'occurrences (jour sans filtre, semaine sans BYMONTH) : on décompte alors celles sautées.
  const unit = freq === 'DAILY' ? interval * DAY : freq === 'WEEKLY' ? interval * 7 * DAY : freq === 'MONTHLY' ? interval * 31 * DAY : interval * 366 * DAY;
  const even = freq === 'DAILY' ? !byMonth.size && !byDay.length && !byMonthDay.length : freq === 'WEEKLY' && !byMonth.size;
  const skip = remaining === Infinity || even ? Math.max(0, Math.floor((fromWall - firstDay) / unit) - 1) : 0;
  if (skip && remaining !== Infinity) {
    const taken = (step) => chosenIn(step)[1].filter((day) => day + timeOfDay >= start).length;
    remaining -= taken(0) + (skip - 1) * taken(1);
  }
  for (let step = skip, guard = 0; guard < 40000 && remaining > 0 && budget.left > 0; step++, guard++) {
    const [begins, chosen] = chosenIn(step);
    if (begins > horizon) break;
    for (const day of chosen) {
      const wall = day + timeOfDay;
      if (wall < start) continue;
      if (beyond(wall) || remaining <= 0) return out;
      remaining--;
      if (wall >= fromWall && wall <= toWall) out.push(wall);
    }
  }
  return out;
}

/** Événements d'un calendrier dans la période, répétitions développées. */
export function eventsBetween(text, from, to, fallbackZone) {
  const { name, events: raw } = parseICS(text);
  const one = (e, key) => e[key]?.[0];
  // Occurrences modifiées à la main : elles remplacent celle que la règle de répétition aurait produite.
  const overridden = new Set();
  for (const e of raw) {
    const rid = one(e, 'RECURRENCE-ID'), uid = one(e, 'UID')?.value;
    const d = rid && readDate(rid.value, rid.params, fallbackZone);
    if (d && uid) overridden.add(`${uid}|${toInstant(d)}`);
  }
  const out = [], budget = { left: EXPANSION_BUDGET };   // un seul budget pour toutes les répétitions du calendrier
  for (const e of raw) {
    const startProp = one(e, 'DTSTART');
    const start = startProp && readDate(startProp.value, startProp.params, fallbackZone);
    if (!start || /^CANCELLED$/i.test(one(e, 'STATUS')?.value ?? '')) continue;
    const endProp = one(e, 'DTEND'), end = endProp && readDate(endProp.value, endProp.params, fallbackZone);
    // Départ et arrivée dans deux fuseaux (un vol) : la durée est celle qui sépare les deux instants, pas l'écart des heures au mur.
    const real = end && !start.allDay && !end.allDay && end.zone !== start.zone ? Math.max(0, toInstant(end) - toInstant(start)) : null;
    const length = real ?? (end ? Math.max(0, end.wall - start.wall) : one(e, 'DURATION') ? Math.max(0, readDuration(one(e, 'DURATION').value)) : (start.allDay ? DAY : 0));
    const uid = one(e, 'UID')?.value ?? '', rule = one(e, 'RRULE')?.value, isOverride = Boolean(one(e, 'RECURRENCE-ID'));
    const excluded = new Set((e.EXDATE ?? []).flatMap((x) => x.value.split(',').map((v) => readDate(v, x.params, fallbackZone))).filter(Boolean).map(toInstant));
    // Marge d'un jour de chaque côté : les heures au mur et les instants réels diffèrent du décalage du fuseau.
    const walls = rule && !isOverride ? expand(start.wall, rule, from - length - DAY, to + DAY, (wall) => toInstant({ ...start, wall }), budget) : [start.wall];
    // Dates ajoutées une à une (RDATE) ; d'une période, on ne retient que le début.
    const added = isOverride ? [] : (e.RDATE ?? []).flatMap((x) => x.value.split(',').map((v) => readDate(v.split('/')[0], x.params, fallbackZone))).filter(Boolean);
    for (const d of added) walls.push(d.allDay || start.allDay ? d.wall : d.wall + (toInstant(d) - toInstant({ ...start, wall: d.wall })));
    let info = null;   // les mêmes détails pour toutes les répétitions
    for (const wall of new Set(walls)) {
      const at = toInstant({ ...start, wall }), until = start.allDay ? wall + length : real !== null ? at + real : toInstant({ ...start, wall: wall + length });
      if (at > to + DAY || until < from - DAY) continue;   // tri grossier ; fetchCalendar tranche selon le fuseau
      if (excluded.has(at) || (!isOverride && rule && overridden.has(`${uid}|${at}`))) continue;
      out.push({ id: `${uid}|${at}`, title: unescape(one(e, 'SUMMARY')?.value ?? ''), start: at, end: until, allDay: start.allDay, ...(info ??= details(e, unescape)) });
    }
  }
  return { name, events: out };
}

// --- Détails d'un événement ---
// Réunions en ligne : où qu'en soit l'adresse dans l'événement, elle se reconnaît à son service.
const STOP = '[^\\s<>"\'«»)\\]]';
const MEETING = new RegExp(`https?://(?:meet\\.google\\.com/[a-z]{3,4}-[a-z]{3,4}-[a-z]{3,4}|(?:[\\w-]+\\.)?zoom\\.us/(?:j|my|w|s|wc)/${STOP}+|teams\\.(?:microsoft|live)\\.(?:com|us)/(?:l/meetup-join|meet)/${STOP}+`
  + `|[\\w-]+\\.webex\\.com/${STOP}+|meet\\.goto\\.com/${STOP}+|(?:global\\.)?gotomeet(?:ing)?\\.(?:com|me)/${STOP}+|whereby\\.com/${STOP}+|meet\\.jit\\.si/${STOP}+|facetime\\.apple\\.com/join${STOP}+)`, 'i');
const URL_ONLY = /^https?:\/\/\S+$/i, web = (text) => (URL_ONLY.test(String(text ?? '').trim()) ? String(text).trim().slice(0, 2000) : null);
/** Adresse de la réunion en ligne d'un événement : dite comme telle, reconnue dans ses textes, ou seule à la place du lieu. */
export function meetingLink({ said = [], location = '', link = '', description = '' }) {
  const known = said.map(web).find(Boolean) ?? MEETING.exec([location, link, description].join('\n').slice(0, 20000).replace(/&amp;/g, '&'))?.[0] ?? web(location);
  return known ? known.replace(/[.,;:!?]+$/, '').slice(0, 2000) : null;
}
const LONGEST = 1500;
/** Description d'un événement, en texte : certains services y mettent du HTML, ou un pavé de connexion qui ne se lit pas. */
export function tidyText(value) {
  let text = String(value ?? '').slice(0, 6000).replace(/-::~[:~]*::-[\s\S]*?-::~[:~]*::-/g, '');
  if (/<(?:br|p|div|a|b|i|u|ul|ol|li|span|html|table)\b[^>]*>/i.test(text)) {
    // Balise bornée, qui s'arrête au premier « < » : des « <a href='x' » jamais refermés ne font pas tourner l'expression.
    text = text.replace(/<a\b[^<>]{0,1000}\bhref\s*=\s*["']([^"']{1,3000})["'][^<>]{0,1000}>([\s\S]{0,3000}?)<\/a>/gi, (_, href, label) => { const said = plain(label); return /^https?:/i.test(href) && said !== href && !href.includes(said) ? `${said} (${href})` : /^https?:/i.test(href) ? href : said; })
      .replace(/<br\b[^>]*>|<\/(?:p|div|li|tr|h[1-6])>/gi, '\n').replace(/<li\b[^>]*>/gi, '• ').split('\n').map(plain).join('\n');
  } else text = decodeEntities(text);
  text = text.replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return text.length > LONGEST ? `${text.slice(0, LONGEST).replace(/\s+\S*$/, '')}…` : text;
}
/** Lieu, lien, réunion et description d'un événement iCalendar. */
function details(e, read) {
  const value = (key) => read(e[key]?.[0]?.value ?? ''), location = value('LOCATION').replace(/\n/g, ', ').slice(0, 300), link = web(e.URL?.[0]?.value), description = value('DESCRIPTION');
  const said = ['X-GOOGLE-CONFERENCE', 'X-MICROSOFT-SKYPETEAMSMEETINGURL', 'X-MICROSOFT-ONLINEMEETINGEXTERNALLINK', 'CONFERENCE'].flatMap((key) => (e[key] ?? []).map((x) => read(x.value)));
  const join = meetingLink({ said, location, link, description });
  return { location: location === join ? '' : location, link: link === join ? null : link, join, description: tidyText(description) };
}

const MAX_EVENTS = 200, MAX_DETAILS = 80000;
/** Par son adresse (.ics). */
async function readLink(c, from, to, zone, { fresh }) {
  // « webcal:// » est l'adresse d'abonnement habituelle : c'est le même fichier, servi en HTTPS.
  const url = String(c.url).trim().replace(/^webcal:\/\//i, 'https://');
  let text = fresh ? undefined : cache.get(url, SHARED_MS);
  if (!text) {
    try { text = cache.set(url, await fetchText(url, { Accept: 'text/calendar, text/plain;q=0.8, */*;q=0.5' })); } catch (error) {
      // Le service ne reconnaît pas l'adresse : calendrier non public, lien incomplet ou révoqué.
      if (error.status === 404 || error.status === 403 || error.status === 401) {
        throw new UserError(isGoogle(url) ? "Google ne trouve pas ce calendrier. Utilisez l'« Adresse secrète au format iCal » : l'adresse publique ne fonctionne que si le calendrier est public."
          : "Calendrier introuvable à cette adresse. Vérifiez qu'elle est complète et que le calendrier est bien partagé ou publié.");
      }
      throw error;
    }
  }
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new UserError("Cette adresse ne renvoie pas un calendrier (.ics)");
  const { name, events } = eventsBetween(text, from, to, zone);
  return { events: events.map((e) => ({ ...e, calendar: c.name || name || '', color: null })) };
}
/** Par un compte CalDAV : chaque calendrier a son nom et sa couleur. */
async function readAccount(c, from, to, zone, { fresh }) {
  const { calendars, failed } = await davEvents(c, from, to, { fresh });
  return { failed, events: calendars.flatMap((x) => eventsBetween(x.text, from, to, zone).events.map((e) => ({ ...e, id: `${x.href}|${e.id}`, calendar: calendars.length > 1 || !c.name ? x.name : c.name, color: x.color }))) };
}
/** Par Home Assistant : la connexion est celle d'une section Home Assistant du profil. */
async function readHome(c, from, to, zone, { fresh, home }) {
  const options = home?.(c.home);
  if (!options) throw new UserError("La section Home Assistant de ce calendrier n'existe plus : choisissez-en une autre");
  const { calendars, failed } = await hassEvents(options, c.only ?? [], from, to, { fresh });
  return { failed, events: calendars.flatMap((x) => x.events.map((e) => {
    const join = meetingLink(e), location = e.location === join ? '' : e.location;
    return { id: `${x.entity}|${e.uid}|${e.start}`, title: e.title, start: e.start, end: e.end, allDay: e.allDay, location, link: null, join, description: tidyText(e.description), calendar: calendars.length > 1 || !c.name ? x.name : c.name, color: null };
  })) };
}
/** Cette source est-elle remplie ? */
const filled = (c) => c.enabled !== false && (c.type === 'hass' ? Boolean(c.home) : Boolean(String(c.url ?? '').trim()));

/**
 * Événements à venir des calendriers d'une section. `fresh` : mise à jour demandée, le calendrier est redemandé ; `home(id)` :
 * connexion d'une section Home Assistant. `options` : { calendars: [{ id, type, name, url, enabled, colorHex… }], days, showEnded }.
 */
export async function fetchCalendar(options, zone, { fresh = false, home = null, games = null, range = null, via = {} } = {}) {
  const calendars = (options.calendars ?? []).filter(filled), wanted = options.games && games;
  if (!calendars.length && !wanted) throw new UserError("Ajoutez l'adresse d'un calendrier dans les réglages de la section");
  const fallbackZone = validZone(zone) ?? validZone(process.env.TZ) ?? 'UTC';
  const now = Date.now();
  // Début de la journée en cours dans le fuseau de l'installation : les événements d'aujourd'hui restent visibles.
  // Minuit se calcule avec le décalage de minuit : le jour d'un changement d'heure, celui de maintenant n'est plus le même.
  const offset = zoneOffset(now, fallbackZone), today = wallToUTC(Math.floor((now + offset) / DAY) * DAY, fallbackZone);
  const from = range ? range.from : options.showEnded ? today : now, to = range ? range.to : today + Math.max(1, Number(options.days) || 7) * DAY;
  // La période demandée aux serveurs est la même toute la journée, avec un jour de marge : leurs fuseaux ne sont pas les nôtres.
  const first = range ? range.from : today, playing = wanted ? games(from, to).catch(() => []) : [];
  const fetched = await settle(calendars, (c) => (c.type === 'caldav' ? readAccount(c, first - DAY, to + DAY, fallbackZone, { fresh }) : c.type === 'hass' ? readHome(c, first - DAY, to + DAY, fallbackZone, { fresh, home }) : readLink(c, from, to, fallbackZone, { fresh })));
  const sourceErrors = {}, events = [];
  for (const { item, value, error } of fetched) {
    if (error || value.failed) sourceErrors[item.id] = error ?? value.failed;
    if (error) continue;
    for (const { color, ...e } of value.events) {
      // Journée entière : une date sans fuseau. On la garde telle quelle (minuit UTC) et le navigateur l'affiche sans conversion.
      if (e.allDay ? (e.end <= first + zoneOffset(first, fallbackZone) || e.start >= to + zoneOffset(to, fallbackZone)) : (e.end < from || e.start > to)) continue;
      events.push({ ...e, id: `${item.id}|${e.id}`, colorHex: item.colorHex || color || null });
    }
  }
  // Les matchs des équipes suivies, comme des rendez-vous (sans rappel : le début d'un match s'annonce autrement).
  for (const g of await playing) if (g.end > from && g.start < to) events.push({ id: `match|${g.id}`, title: g.title, start: g.start, end: g.end, allDay: false, calendar: g.league, location: g.place, link: g.link, join: null, description: g.tv.length ? t('À la télé : {0}', g.tv.join(', ')) : '', colorHex: '#F59E0B', game: true, tv: g.tv });
  if (fetched.length && fetched.every((r) => r.error) && !events.length) throw new UserError(fetched[0].error);
  // Une journée entière commence à minuit, ici : celle de demain ne passe pas devant un rendez-vous de ce soir.
  const at = (e) => (e.allDay ? e.start - offset : e.start);
  events.sort((a, b) => at(a) - at(b) || Number(b.allDay) - Number(a.allDay) || a.title.localeCompare(b.title));
  const shown = events.slice(0, range ? 800 : MAX_EVENTS);
  // Les descriptions des événements les plus proches d'abord : la liste entière doit rester légère.
  let room = MAX_DETAILS;
  for (const e of shown) { room -= e.description.length; if (room < 0) e.description = ''; }
  if (!range && String(options.leaveFrom ?? '').trim()) await withLeave(shown, { from: options.leaveFrom, margin: options.leaveMargin ?? 10, via });
  // La météo qui tarde n'est pas attendue : `later` finit de la poser sur ces mêmes rendez-vous.
  const { later } = !range && options.weather ? await withWeather(shown, options.weather) : {};
  return { events: shown, zone: fallbackZone, sourceErrors, ...(later ? { later } : {}) };
}
