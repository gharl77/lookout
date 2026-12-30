// « Dentiste mardi 14 h » : le moment d'un rendez-vous, reconnu dans ce qu'on tape (français et anglais). Module sans interface, partagé
// avec les tests.
const DAYS = [['dimanche', 'sunday', 'dim', 'sun'], ['lundi', 'monday', 'lun', 'mon'], ['mardi', 'tuesday', 'mar', 'tue', 'tues'], ['mercredi', 'wednesday', 'mer', 'wed'], ['jeudi', 'thursday', 'jeu', 'thu', 'thur', 'thurs'], ['vendredi', 'friday', 'ven', 'fri'], ['samedi', 'saturday', 'sam', 'sat']];
const MONTHS = [['janvier', 'january', 'janv', 'jan'], ['fevrier', 'february', 'fevr', 'fev', 'feb'], ['mars', 'march', 'mar'], ['avril', 'april', 'avr', 'apr'], ['mai', 'may'], ['juin', 'june', 'jun'], ['juillet', 'july', 'juil', 'jul'], ['aout', 'august', 'aug'], ['septembre', 'september', 'sept', 'sep'], ['octobre', 'october', 'oct'], ['novembre', 'november', 'nov'], ['decembre', 'december', 'dec']];
const any = (lists, only = null) => lists.flat().filter((x) => !only || only(x)).sort((a, b) => b.length - a.length).join('|');
const indexIn = (lists, word) => lists.findIndex((x) => x.includes(word));
// Un jour abrégé (« mar », « sam ») n'est reconnu que suivi d'un point : seul, c'est souvent autre chose.
const LONG = any(DAYS, (x) => x.length > 4 || ['lundi', 'mardi', 'jeudi'].includes(x)), SHORT = any(DAYS, (x) => x.length <= 4 && !['mardi'].includes(x));
const MONTH = any(MONTHS);
/** Fin proposée pour un rendez-vous qui commence à `time` (« HH:MM ») : une heure après, et jamais à l'heure du début en fin de soirée. */
export const endAfter = (time) => { const [hour, minute] = String(time).split(':').map(Number); return hour >= 23 ? '23:59' : `${two(hour + 1)}:${two(minute)}`; };
const two = (n) => String(n).padStart(2, '0'), keyOf = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/** Heure et minutes d'un passage, ou null : « 14 h 30 », « 14:30 », « 9h », « 2 pm ». */
function clock(h, m, half) {
  let hour = Number(h);
  const minute = Number(m ?? 0);
  if (half) { if (hour < 1 || hour > 12) return null; hour = (hour % 12) + (/^p/.test(half) ? 12 : 0); }
  return hour <= 23 && minute <= 59 ? `${two(hour)}:${two(minute)}` : null;
}

/**
 * Ce qu'un texte dit d'un moment : { title, date, time, end }, où `title` est le texte sans ces mots ; chaque partie est vide si elle
 * n'y est pas. Une heure sans jour vaut pour aujourd'hui, ou demain si elle est passée.
 */
export function parseWhen(text, now = new Date()) {
  // Sans accents ni majuscules, lettre pour lettre : les positions restent les mêmes.
  const source = String(text ?? '').normalize('NFC'), plain = source.replace(/[^\0-\x7f]/g, (c) => (/[\u2018\u2019\u02bc]/.test(c) ? "'" : /[\u00a0\u202f]/.test(c) ? ' ' : c.normalize('NFD')[0])).toLowerCase();
  if (plain.length !== source.length) return { title: source.trim(), date: '', time: '', end: '' };
  const cuts = [], at = (day) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + day);
  let date = null, time = '', end = '', rest = plain;
  /** Cherche un motif ; trouvé et accepté, il sort du texte. */
  const take = (pattern, use) => {
    const m = pattern.exec(rest);
    if (!m || !use(m)) return false;
    cuts.push([m.index, m.index + m[0].length]);
    rest = rest.slice(0, m.index) + ' '.repeat(m[0].length) + rest.slice(m.index + m[0].length);
    return true;
  };
  const CLOCK = '(\\d{1,2})(?:\\s?h(?:eures?)?\\s?(\\d{2})?|:(\\d{2}))(?![\\d%])', AMPM = '(\\d{1,2})(?::(\\d{2}))?\\s?(am|pm|a\\.m\\.|p\\.m\\.)';
  const START = '(?<![\\w])(?:a |at |de |from |vers )?';
  // L'heure : de… à…, puis seule.
  take(new RegExp(`${START}${CLOCK}\\s?(?:a|-|–|to|jusqu'a)\\s?${CLOCK}`), (m) => { time = clock(m[1], m[2] ?? m[3]) ?? ''; end = clock(m[4], m[5] ?? m[6]) ?? ''; return Boolean(time); })
    || take(new RegExp(`${START}${AMPM}\\s?(?:-|–|to)\\s?${AMPM}`), (m) => { time = clock(m[1], m[2], m[3]) ?? ''; end = clock(m[4], m[5], m[6]) ?? ''; return Boolean(time); })
    || take(new RegExp(`${START}${AMPM}(?!\\w)`), (m) => { time = clock(m[1], m[2], m[3]) ?? ''; return Boolean(time); })
    || take(new RegExp(`${START}${CLOCK}(?!\\w)`), (m) => { time = clock(m[1], m[2] ?? m[3]) ?? ''; return Boolean(time); })
    || take(/(?<!\w)(?:a )?(midi|noon|minuit|midnight)(?!\w)/, (m) => { time = /mi(di)|noon/.test(m[1]) && m[1] !== 'minuit' ? '12:00' : '00:00'; return true; });
  const dated = (day, month, year) => {
    const d = new Date(year ?? now.getFullYear(), month, day);
    if (d.getDate() !== day || d.getMonth() !== month) return false;
    if (year === undefined && d < at(0)) d.setFullYear(d.getFullYear() + 1);   // déjà passé cette année
    date = d;
    return true;
  };
  const DAY_BEFORE = `(?:(?:${LONG}|(?:${SHORT})\\.)\\s)?(?:le |on )?`;
  take(/(?<!\w)(\d{4})-(\d{2})-(\d{2})(?!\w)/, (m) => dated(+m[3], +m[2] - 1, +m[1]))
    || take(new RegExp(`(?<!\\w)${DAY_BEFORE}(\\d{1,2})(?:er|st|nd|rd|th)?\\s(?:de |of )?(${MONTH})\\.?(?:\\s(\\d{4}))?(?!\\w)`), (m) => dated(+m[1], indexIn(MONTHS, m[2]), m[3] ? +m[3] : undefined))
    || take(new RegExp(`(?<!\\w)(?:(?:${LONG}),?\\s)?(?:on )?(${MONTH})\\.?\\s(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s(\\d{4}))?(?!\\w)`), (m) => dated(+m[2], indexIn(MONTHS, m[1]), m[3] ? +m[3] : undefined))
    || take(/(?<!\w)(apres-demain|day after tomorrow)(?!\w)/, () => { date = at(2); return true; })
    || take(/(?<!\w)(demain|tomorrow)(?!\w)(?: (matin|morning|soir|evening))?/, () => { date = at(1); return true; })
    || take(/(?<!\w)(aujourd'hui|today|ce soir|tonight)(?!\w)/, () => { date = at(0); return true; })
    || take(/(?<!\w)(?:dans|in) (\d{1,2}) (jours?|days?|semaines?|weeks?)(?!\w)/, (m) => { date = at(Number(m[1]) * (/^(s|w)/.test(m[2]) ? 7 : 1)); return true; })
    || take(new RegExp(`(?<!\\w)(?:le |on |this |next |ce )?(${LONG})(?:(?: de la semaine)? (prochaine?|next))?(?!\\w)`), (m) => {
      const day = indexIn(DAYS, m[1]), ahead = ((day - now.getDay() + 7) % 7) || 7, again = /^next/.test(m[0]) || Boolean(m[2]);
      date = at(ahead + (again && ahead < 7 && day !== 0 && now.getDay() !== 0 && ahead + now.getDay() <= 6 ? 7 : 0));
      return true;
    })
    || take(/(?<!\w)le (\d{1,2})(?:er)?(?!\w)/, (m) => { const day = Number(m[1]); for (let i = 0; i < 12; i++) { const d = new Date(now.getFullYear(), now.getMonth() + i, day); if (d.getDate() === day && d >= at(0)) { date = d; return true; } } return false; });
  if (!date && time) { const [hour, minute] = time.split(':').map(Number); date = at(hour * 60 + minute <= now.getHours() * 60 + now.getMinutes() ? 1 : 0); }
  let title = '', from = 0;
  for (const [a, b] of cuts.sort((x, y) => x[0] - y[0])) { title += `${source.slice(from, a)} `; from = b; }
  title = `${title}${source.slice(from)}`.replace(/\s+/g, ' ').replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '').replace(/\s(?:a|à|le|at|on|de|from)$/i, '').trim();
  return { title, date: date ? keyOf(date) : '', time, end };
}
