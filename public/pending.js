// Réglages que le serveur n'a peut-être pas reçus : gardés sur cet appareil, ils survivent à la fermeture de l'app. Module sans
// interface, partagé avec les tests ; `store` est un stockage du navigateur (localStorage).
import { merge } from './merge.js';

const PREFIX = 'lookout.attente.';

/** Où sont les clés et les jetons d'une section : [groupe, champ], puis les listes dont chaque élément porte le sien. */
export const SECRETS = [['sports', 'apiSportsKey'], ['commute', 'tomtomKey'], ['commute', 'hassToken'], ['releases', 'tmdbKey'], ['hass', 'token'], ['photos', 'key'], ['api', 'headers']];
export const SECRET_LISTS = [[(s) => s?.calendar?.calendars, 'url', (item) => item.type !== 'caldav' && item.type !== 'hass'], [(s) => s?.calendar?.calendars, 'password', () => true], [(s) => s?.mail?.accounts, 'password', () => true], [(s) => s?.media?.services, 'key', () => true], [(s) => s?.metrics?.sources, 'key', () => true], [(s) => s?.image?.items, 'url', (item) => item.proxy]];

/** Adresses qui peuvent porter un mot de passe (« https://nom:secret@serveur/… ») : fils, API JSON. */
export const ADDRESSED = [(s) => s?.feed?.sources, (s) => (s?.api ? [s.api] : [])];
const typedPassword = (url) => String(url).replace(/^(\w+:\/\/[^/?#@:]*):(?!•+@)[^/?#@]+@/, '$1@');

/** Les mêmes réglages, avec les secrets qu'a le serveur (masqués) plutôt que ceux qu'on vient de taper : ces derniers ne restent pas sur l'appareil. */
export function withoutTyped(config, base) {
  const out = structuredClone(config), known = new Map(base.sections.map((s) => [s.id, s]));
  for (const s of out.sections) {
    const before = known.get(s.id);
    for (const [group, key] of SECRETS) if (s[group]?.[key]) s[group][key] = before?.[group]?.[key] ?? '';
    for (const list of ADDRESSED) for (const item of list(s) ?? []) if (item.url) item.url = typedPassword(item.url);
    for (const [list, key, secret] of SECRET_LISTS) for (const item of list(s) ?? []) if (item[key] && secret(item)) item[key] = list(before)?.find((x) => x.id === item.id)?.[key] ?? '';
  }
  if (out.digest?.anthropicKey) out.digest.anthropicKey = base.digest?.anthropicKey ?? '';
  return out;
}

/** Ce qui attend, laissé par cette page ou par une autre : [{ key, user, ticket, base, config }]. Ce qui est illisible est effacé. */
export function waiting(store) {
  const out = [];
  try {
    for (const key of Object.keys(store).filter((k) => k.startsWith(PREFIX))) {
      let entry = null;
      try { entry = JSON.parse(store.getItem(key)); } catch { /* illisible */ }
      if (Array.isArray(entry?.base?.sections) && Array.isArray(entry.config?.sections)) out.push({ ...entry, key }); else store.removeItem(key);
    }
  } catch { /* stockage refusé */ }
  return out;
}
/** Garde ces réglages sous un nom propre à cette page (deux onglets ne s'effacent pas l'un l'autre). Faux si le navigateur refuse. */
export function hold(store, name, { user, ticket, base, config }) {
  try { store.setItem(PREFIX + name, JSON.stringify({ user, ticket, base, config: withoutTyped(config, base) })); return true; } catch { return false; }
}
export function release(store, keys) { try { for (const key of keys) store.removeItem(key); } catch { /* rien à effacer */ } }
export const slotOf = (name) => PREFIX + name;

/**
 * Réunit aux réglages du serveur (`theirs`) ce qui attendait pour ce profil. `received` : les envois que le serveur dit avoir
 * reçus — ils sont déjà dans ses réglages, et ce qu'un autre appareil a pu y changer depuis ne doit pas être défait.
 */
export function resume(entries, user, theirs, received = []) {
  let config = theirs;
  for (const entry of entries) if (entry.user === user && !(entry.ticket && received.includes(entry.ticket))) config = merge(entry.base, entry.config, config);
  return JSON.stringify(config) === JSON.stringify(theirs) ? null : structuredClone(config);
}
