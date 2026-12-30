// Échéances des éléments d'une liste : date, heure, répétition et rappel. Module sans interface, partagé par le serveur et la page.
// Une date est celle du calendrier (« 2026-12-08 »), une heure celle de la montre (« 19:00 ») : elles n'ont pas de fuseau.

/** Répétitions offertes : [code, nom]. */
export const REPEATS = [['', 'Une seule fois'], ['day', 'Chaque jour'], ['work', 'Du lundi au vendredi'], ['week', 'Chaque semaine'], ['fortnight', 'Toutes les deux semaines'], ['month', 'Chaque mois'], ['year', 'Chaque année']];
/** Rappels offerts : [code, nom]. « day » : sans heure, le matin même. */
export const DUE_REMINDERS = [['', 'Aucun'], ['at', 'À l’heure dite'], ['hour', 'Une heure avant'], ['day', 'Le jour même, à 8 h'], ['eve', 'La veille, à 19 h']];
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/, CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

const two = (n) => String(n).padStart(2, '0');
/** « 2026-12-08 », à l'heure locale. */
export const dateKey = (date = new Date()) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
/** Minuit, au début de cette date ; null si elle n'existe pas (« 2026-02-30 »). */
export function dayOf(key) {
  const m = DATE.exec(key ?? '');
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return dateKey(date) === key ? date : null;
}

/**
 * Jour du mois visé par une échéance mensuelle ou annuelle. Reportée au dernier jour d'un mois plus court (le 31 devenu le 28
 * février, un 29 février devenu le 28), elle garde son jour d'origine dans `dueDay` ; sinon c'est le jour de sa date.
 */
function aimedDay(item, start) {
  const last = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate(), day = Number(item.dueDay);
  return (item.repeat === 'month' || item.repeat === 'year') && Number.isInteger(day) && day <= 31 && day > start.getDate() && start.getDate() === last ? day : start.getDate();
}

/** Ramène l'échéance d'un élément à ce qui est permis. Sans date, elle n'a ni heure, ni répétition, ni rappel. */
export function tidyDue(item) {
  item.due = dayOf(item.due) ? item.due : '';
  item.time = item.due && CLOCK.test(item.time ?? '') ? item.time : '';
  item.repeat = item.due && REPEATS.some(([id]) => id === item.repeat) ? item.repeat : '';
  item.remind = item.due && DUE_REMINDERS.some(([id]) => id === item.remind) ? item.remind : '';
  // Le jour d'origine ne vaut que tant que la date est restée là où le report l'a mise : une date choisie à la main l'efface.
  const start = dayOf(item.due), aimed = start ? aimedDay(item, start) : 0;
  if (aimed && aimed !== start.getDate()) item.dueDay = aimed; else delete item.dueDay;
  return item;
}

/** Moment de l'échéance : le début du jour si elle n'a pas d'heure. */
export function dueAt(item) {
  const day = dayOf(item.due), clock = CLOCK.exec(item.time ?? '');
  return day && (clock ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), Number(clock[1]), Number(clock[2])).getTime() : day.getTime());
}
/** Où en est une échéance : « late », « today », « tomorrow », « later », ou vide s'il n'y en a pas. */
export function dueState(item, now = Date.now()) {
  const at = dueAt(item);
  if (at === null) return '';
  const today = dateKey(new Date(now)), next = new Date(now);
  next.setDate(next.getDate() + 1);
  if (item.due < today || (item.time && at < now)) return 'late';
  return item.due === today ? 'today' : item.due === dateKey(next) ? 'tomorrow' : 'later';
}

/** Reporte une échéance qui se répète à `next` (voir `nextDue`), sans oublier son jour d'origine si le mois d'arrivée est plus court. */
export function moveDue(item, next) {
  const from = dayOf(item.due), aimed = from ? aimedDay(item, from) : 0;
  item.due = next;
  if (aimed) item.dueDay = aimed;
  return tidyDue(item);
}

/** Date suivante d'une échéance qui se répète, après aujourd'hui ; les fois manquées sont passées. Vide si elle ne se répète pas. */
export function nextDue(item, now = Date.now()) {
  const start = dayOf(item.due);
  if (!start || !item.repeat) return '';
  const today = dateKey(new Date(now));
  for (let n = 1; n < 4000; n++) {
    let date;
    if (item.repeat === 'month' || item.repeat === 'year') {
      // Le 31 : le dernier jour des mois plus courts, sans perdre le 31 pour les suivants (même après un report, voir `moveDue`).
      const month = start.getMonth() + (item.repeat === 'month' ? n : 12 * n), last = new Date(start.getFullYear(), month + 1, 0).getDate();
      date = new Date(start.getFullYear(), month, Math.min(aimedDay(item, start), last));
    } else date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + n * (item.repeat === 'week' ? 7 : item.repeat === 'fortnight' ? 14 : 1));
    if (item.repeat === 'work' && (date.getDay() === 0 || date.getDay() === 6)) continue;
    const key = dateKey(date);
    if (key > today && key > item.due) return key;
  }
  return '';
}

/** Moment du rappel d'un élément, ou null. */
export function reminderAt(item) {
  const day = dayOf(item.due), at = dueAt(item);
  if (!day || !item.remind) return null;
  const on = (offset, hour) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset, hour).getTime();
  if (item.remind === 'eve') return on(-1, 19);
  if (item.remind === 'day' || !item.time) return on(0, 8);
  return item.remind === 'hour' ? at - 3600e3 : at;
}
