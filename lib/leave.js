// « Partez à… » : pour un rendez-vous qui a un lieu, l'heure à laquelle partir, d'après le temps de parcours depuis une adresse.
import { travelTime } from './commute.js';
import { distance } from './eccc.js';

const AHEAD = 18 * 3600e3, MAX = 6, NEAR_KM = 0.3, FAR_KM = 400;
/** Un lieu où l'on se rend : ni une adresse web, ni une salle ou un mot vague (il faut un chiffre, une virgule, ou plusieurs mots). */
export const somewhere = (location) => { const text = String(location ?? '').trim(); return text.length >= 6 && !/^https?:\/\//i.test(text) && !/^(teams|zoom|google meet|en ligne|online|virtuel|virtual|salle|room|bureau|local)\b/i.test(text) && (/\d/.test(text) || /,/.test(text) || text.split(/\s+/).length >= 2); };

/**
 * Ajoute `leave` ({ at, duration }, en ms et en secondes) aux prochains rendez-vous qui ont un lieu. `from` : adresse de départ ; `margin` :
 * minutes de marge ; `via` : service de calcul. Un lieu introuvable ou trop loin n'a rien.
 */
export async function withLeave(events, { from, margin, via }, now = Date.now()) {
  const soon = events.filter((e) => !e.allDay && !e.game && e.start > now && e.start - now < AHEAD && somewhere(e.location)).slice(0, MAX);
  await Promise.all(soon.map(async (e) => {
    try {
      const { duration, a, b } = await travelTime(from, e.location, { ...via, arriveAt: e.start });
      const km = distance({ latitude: a.lat, longitude: a.lon }, { latitude: b.lat, longitude: b.lon });
      if (km < NEAR_KM || km > FAR_KM) return;
      e.leave = { at: e.start - duration * 1000 - margin * 60e3, duration: Math.round(duration) };
    } catch { /* lieu introuvable, service muet : l'heure de départ n'est pas donnée */ }
  }));
  return events;
}
