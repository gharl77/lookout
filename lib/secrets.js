// Clés et jetons : ils sont enregistrés sur le serveur, mais ne sont jamais renvoyés au navigateur.
// L'interface reçoit un masque à la place ; si elle renvoie ce masque tel quel, la valeur enregistrée
// est conservée. Ainsi, quelqu'un qui ouvre la page (ou un fichier exporté) ne peut pas lire les clés.
import { SECRET_MASK, transitSource } from '../public/shared.js';

/** Éléments d'une section qui portent chacun un secret : [élément, nom du champ]. L'adresse d'un calendrier, ou d'une image prise par le serveur, peut en contenir un ; d'un compte CalDAV, c'est le mot de passe. */
const listed = (s) => [...(s.calendar?.calendars ?? []).flatMap((c) => (c.type === 'caldav' ? [[c, 'password']] : c.type === 'hass' ? [] : [[c, 'url']])),
  ...(s.mail?.accounts ?? []).map((a) => [a, 'password']), ...(s.media?.services ?? []).map((x) => [x, 'key']), ...(s.metrics?.sources ?? []).map((x) => [x, 'key']), ...(s.image?.items ?? []).filter((i) => i.proxy).map((i) => [i, 'url'])];
/** Champs secrets d'une section : [objet, nom du champ]. */
const fields = (s) => [[s.sports, 'apiSportsKey'], [s.commute, 'tomtomKey'], [s.commute, 'hassToken'], [s.releases, 'tmdbKey'], [s.hass, 'token'], ...(s.photos ? [[s.photos, 'key']] : []), ...(s.transit ? [[s.transit, 'realtimeKey']] : [])];

// Une adresse peut porter un mot de passe (« https://nom:secret@serveur/fil.xml ») : seul le mot de passe est masqué. Comme
// pour new URL, le serveur commence après le dernier « @ » : un mot de passe peut en contenir un.
const ADDRESS = /^(\w+:\/\/)([^/?#@:]*):([^/?#]*)@([^/?#@]*)/;
// Toutes les adresses que le serveur lit lui-même (fil, API, page suivie, lien vérifié, service…) : [objet, nom du champ].
const addresses = (s) => [...[...(s.feed?.sources ?? []), ...(s.api ? [s.api] : []), ...(s.watch?.pages ?? []), ...(s.links?.items ?? []), ...(s.media?.services ?? []),
  ...(s.metrics?.sources ?? []), ...(s.hass ? [s.hass] : []), ...(s.photos ? [s.photos] : [])].map((x) => [x, 'url']),
  ...(s.links?.items ?? []).map((x) => [x, 'checkURL']), ...(s.commute ? [[s.commute, 'hassURL']] : [])].filter(([x, key]) => typeof x[key] === 'string' && ADDRESS.test(x[key].trim()));
const isMask = (text) => { try { return decodeURIComponent(text) === SECRET_MASK; } catch { return false; } };
const maskAddress = (url) => url.trim().replace(ADDRESS, (all, scheme, user, password, host) => `${scheme}${user}:${password ? SECRET_MASK : ''}@${host}`);
/** À qui ce mot de passe appartient : le même nom, sur le même serveur. */
const ownerOf = (url) => { const m = ADDRESS.exec(url.trim()); return m && `${m[1]}${m[2]}@${m[4]}`.toLowerCase(); };

// En-têtes HTTP d'une section « API JSON » : le nom reste visible, la valeur est masquée.
const headerLines = (text) => String(text ?? '').split(/\r?\n/).map((line) => {
  const i = line.indexOf(':');
  return i > 0 ? { name: line.slice(0, i).trim(), value: line.slice(i + 1).trim() } : { raw: line };
});
const joinHeaders = (lines) => lines.map((l) => (l.raw !== undefined ? l.raw : `${l.name}: ${l.value}`)).join('\n');

/** Secrets d'une section qui partent vers une adresse choisie par le profil : [secret, adresse, élément qui le porte] (voir lib/bindings.js). */
export function addressedSecrets(s) {
  if (s.kind === 'hass') return [[s.hass.token, s.hass.url]];
  if (s.kind === 'commute') return s.commute.provider === 'hass' ? [[s.commute.hassToken, s.commute.hassURL]] : [];
  if (s.kind === 'calendar') return s.calendar.calendars.filter((c) => c.type === 'caldav' && c.password && c.url).map((c) => [c.password, c.url, c.id]);
  if (s.kind === 'mail') return (s.mail?.accounts ?? []).filter((a) => a.password && a.host).map((a) => [a.password, /:\/\//.test(a.host) ? a.host : `https://${a.host}`, a.id]);
  if (s.kind === 'media' || s.kind === 'metrics') return (s.kind === 'media' ? s.media.services : s.metrics.sources).filter((x) => x.key && x.url.trim()).map((x) => [x.key, x.url, x.id]);
  if (s.kind === 'photos') return s.photos.key && s.photos.url.trim() ? [[s.photos.key, s.photos.url]] : [];
  // La clé du temps réel ne part que vers la société où elle a servi (« realtime » : confirmée seulement si le temps réel a répondu).
  if (s.kind === 'transit') { const { realtime } = transitSource(s.transit); return s.transit.realtimeKey && realtime ? [[s.transit.realtimeKey, realtime, 'realtime']] : []; }
  if (s.kind === 'api') return headerLines(s.api.headers).filter((l) => l.value).map((l) => [l.value, s.api.url]);
  return [];
}

/** Copie de la configuration sans aucun secret, destinée au navigateur. */
export function redact(config) {
  const copy = structuredClone(config);
  for (const s of copy.sections) {
    for (const [obj, key] of fields(s)) if (obj[key]) obj[key] = SECRET_MASK;
    s.api.headers = joinHeaders(headerLines(s.api.headers).map((l) => (l.raw !== undefined || !l.value ? l : { ...l, value: SECRET_MASK })));
    // L'adresse d'un calendrier contient un jeton qui donne accès à tout l'agenda.
    for (const [item, key] of listed(s)) if (item[key]) item[key] = SECRET_MASK;
    for (const [item, key] of addresses(s)) item[key] = maskAddress(item[key]);
  }
  if (copy.digest?.anthropicKey) copy.digest.anthropicKey = SECRET_MASK;   // clé du résumé par courriel
  return copy;
}

/**
 * Ce que la page vient de retirer et qui portait un secret : elle n'en a que le masque, et « Annuler » doit pouvoir le remettre.
 * Gardé en mémoire dix minutes, par profil.
 */
export class Removed {
  #users = new Map();
  #alive(user, now) { return (this.#users.get(user) ?? []).filter((x) => now - x.at < 10 * 60e3).slice(-60); }
  note(user, before, after, now = Date.now()) {
    const kept = new Map(after.sections.map((s) => [s.id, s])), gone = [];
    for (const s of before.sections) {
      const next = kept.get(s.id);
      if (!next) gone.push({ at: now, section: structuredClone(s) });
      else { const ids = new Set(listed(next).map(([item]) => item.id)); for (const [item, key] of listed(s)) if (item[key] && !ids.has(item.id)) gone.push({ at: now, item: `${item.id}|${key}`, value: item[key] }); }
    }
    const list = [...this.#alive(user, now), ...gone];
    if (list.length) this.#users.set(user, list); else this.#users.delete(user);
  }
  /** { sections, items } : sections retirées par identifiant, secrets d'éléments retirés par « identifiant|champ ». */
  of(user, now = Date.now()) {
    const list = this.#alive(user, now);
    return { sections: new Map(list.filter((x) => x.section).map((x) => [x.section.id, x.section])), items: new Map(list.filter((x) => x.item).map((x) => [x.item, x.value])) };
  }
}

/**
 * Remet les secrets enregistrés là où la configuration reçue contient encore le masque. Une section dupliquée (`copyOf`)
 * reprend ceux de l'originale ; une section ou un élément retirés puis remis (`gone`, voir Removed), les leurs. `typed(secret)` est
 * appelé pour chaque jeton ou en-tête reçu en toutes lettres dans une section de `received` (identifiants ; toutes par défaut).
 */
export function restoreSecrets(incoming, stored, { typed = null, received = null, gone = null } = {}) {
  const previous = new Map([...gone?.sections ?? [], ...stored.sections.map((s) => [s.id, s])]);
  const password = ([item, key]) => ADDRESS.exec(item[key].trim())[3];
  const passwords = new Map([...previous.values()].flatMap(addresses).map((pair) => [ownerOf(pair[0][pair[1]]), password(pair)]));
  for (const s of incoming.sections) {
    const old = previous.get(s.id) ?? previous.get(s.copyOf);
    const oldFields = old ? fields(old) : [], fresh = typed && (!received || received.has(s.id));
    fields(s).forEach(([obj, key], i) => {
      // Masque sans valeur d'origine (section importée d'ailleurs) : le champ est vidé.
      if (obj[key] === SECRET_MASK) obj[key] = oldFields[i]?.[0][oldFields[i][1]] ?? '';
      else if (fresh && obj[key]) typed(obj[key]);
    });
    // Par élément et par champ : l'adresse d'un calendrier ne devient pas le mot de passe d'un compte.
    const oldItems = new Map((old ? listed(old) : []).map(([item, key]) => [`${item.id}|${key}`, item[key]]));
    for (const [item, key] of listed(s)) {
      if (item[key] === SECRET_MASK) item[key] = oldItems.get(`${item.id}|${key}`) ?? oldItems.get(`${item.copyOf}|${key}`) ?? gone?.items.get(`${item.id}|${key}`) ?? '';
      else if (fresh && (key === 'password' || key === 'key') && item[key]) typed(item[key]);
      delete item.copyOf;
    }
    // Mot de passe masqué dans une adresse : celui du même nom sur le même serveur, sinon rien. Le même élément d'abord, car un
    // même nom peut avoir deux mots de passe sur un serveur (une page suivie, un lien vérifié).
    const own = new Map((old ? addresses(old) : []).map((pair) => [`${pair[0].id ?? ''}|${pair[1]}|${ownerOf(pair[0][pair[1]])}`, password(pair)]));
    for (const [item, key] of addresses(s)) {
      const url = item[key].trim(), [all, scheme, user, hidden, host] = ADDRESS.exec(url);
      if (!isMask(hidden)) continue;
      const known = own.get(`${item.id ?? ''}|${key}|${ownerOf(url)}`) ?? passwords.get(ownerOf(url));
      item[key] = `${scheme}${user}${known === undefined ? '' : `:${known}`}@${host}${url.slice(all.length)}`;
    }
    // Image qui ne passe plus par le serveur, calendrier devenu un compte : leur adresse, jusque-là cachée, est à ressaisir.
    for (const item of [...s.image?.items ?? [], ...s.calendar?.calendars ?? []]) { if (item.url === SECRET_MASK) item.url = ''; delete item.copyOf; }
    const oldHeaders = new Map(headerLines(old?.api.headers).filter((l) => l.name).map((l) => [l.name.toLowerCase(), l.value]));
    s.api.headers = joinHeaders(headerLines(s.api.headers).map((l) => {
      if (l.value === SECRET_MASK) return { ...l, value: oldHeaders.get(l.name.toLowerCase()) ?? '' };
      if (fresh && l.value) typed(l.value);
      return l;
    }));
    delete s.copyOf;
  }
  if (incoming.digest?.anthropicKey === SECRET_MASK) incoming.digest.anthropicKey = stored.digest?.anthropicKey ?? '';
  return incoming;
}
