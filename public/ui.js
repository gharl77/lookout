// Petites briques d'interface : éléments DOM, icônes, formats, menus et dialogues.
import { ICONS } from './icons.js';
import { t, tn, tr, getLang } from './i18n.js';
import { firstOfMonth, formatter } from './shared.js';
export { t, tn };

const TRANSLATED_ATTRIBUTES = new Set(['title', 'aria-label', 'placeholder', 'alt']);
/** Texte qui ne vient pas de l'interface (titre d'article, nom d'une source, d'une équipe…) : montré tel quel, jamais traduit. */
export const raw = (text) => document.createTextNode(String(text ?? ''));

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    // Les textes statiques connus sont traduits automatiquement (voir i18n.js).
    if (TRANSLATED_ATTRIBUTES.has(key)) el.setAttribute(key, value instanceof Node ? value.textContent : tr(value));
    else if (key === 'class') el.className = value;
    else if (key === 'style' && typeof value === 'object') for (const [k, v] of Object.entries(value)) (k.startsWith('--') ? el.style.setProperty(k, v) : (el.style[k] = v));
    else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key in el && !['list', 'form'].includes(key) && typeof value !== 'string') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false).map((c) => (typeof c === 'string' ? tr(c) : c)));
  return el;
}

// Chaque icône n'est lue qu'une fois : les suivantes sont des copies du modèle, bien moins chères qu'une nouvelle lecture du SVG
// (une page en montre des centaines, trois par article).
const models = new Map();   // « ui|nom|classe » ou « sf|nom » -> élément modèle
function svg(key, inner, cls = '') {
  let model = models.get(key);
  if (!model) {
    const t = document.createElement('template');
    t.innerHTML = `<svg class="icon ${cls}" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">${inner}</svg>`;
    model = document.importNode(t.content.firstChild, true);
    models.set(key, model);
  }
  return model.cloneNode(true);
}
export const icon = (name, cls = '') => svg(`ui|${name}|${cls}`, ICONS.ui[name] ?? '', cls);
/** Icône de section. Les noms enregistrés dans la configuration sont des noms de symboles SF (voir scripts/build-icons.py). */
export const sfIcon = (name) => { const known = ICONS.sf[name] ? name : 'newspaper.fill'; return svg(`sf|${known}`, ICONS.sf[known]); };
export const SF_NAMES = Object.keys(ICONS.sf);
export const badge = (section, small) => h('span', { class: `badge${small ? ' small' : ''}`, style: { '--c': section.colorHex } }, sfIcon(section.icon));

// --- Formats (français ou anglais du Canada, selon la langue de l'interface) ---
const locale = () => (getLang() === 'en' ? 'en-CA' : 'fr-CA');
export const fmt = {
  ago(ms, now = Date.now()) {
    const s = Math.round((now - ms) / 1000);
    if (Math.abs(s) < 60) return t("à l'instant");
    const rtf = formatter(Intl.RelativeTimeFormat, locale(), { style: 'short', numeric: 'always' });
    const m = Math.round(s / 60);
    if (Math.abs(m) < 60) return rtf.format(-m, 'minute');
    const hr = Math.round(m / 60);
    if (Math.abs(hr) < 24) return rtf.format(-hr, 'hour');
    return rtf.format(-Math.round(hr / 24), 'day');
  },
  /** Nombre dans la langue de l'interface, avec au plus `digits` décimales. */
  number(value, digits = 1) { return formatter(Intl.NumberFormat, locale(), { maximumFractionDigits: digits }).format(value); },
  /** Nombre abrégé : « 2,1 M », « 64 k ». */
  compact(value) { return formatter(Intl.NumberFormat, locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(value); },
  /** « 42 % » en français (espace insécable), « 42% » en anglais. */
  percent(value) { return getLang() === 'en' ? `${value}%` : `${value}\u00a0%`; },
  duration(seconds) {
    const minutes = Math.max(1, Math.round(seconds / 60));
    return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
  },
  distance(meters, units) {
    const value = units === 'metric' ? meters / 1000 : meters / 1609.344, unit = units === 'metric' ? 'km' : 'mi';
    const short = value.toFixed(1);
    return value < 10 ? `${getLang() === 'en' ? short : short.replace('.', ',')} ${unit}` : `${Math.round(value)} ${unit}`;
  },
  time(ms, timeZone) {
    if (getLang() === 'en') return formatter(Intl.DateTimeFormat, 'en-CA', { hour: 'numeric', minute: '2-digit', timeZone }).format(ms);
    // « 19 h 26 » partout : pour la même langue, Safari écrit « 19:26 ».
    const parts = formatter(Intl.DateTimeFormat, 'en-GB', { hour: 'numeric', minute: '2-digit', hourCycle: 'h23', timeZone }).formatToParts(ms), part = (type) => parts.find((p) => p.type === type).value;
    return `${Number(part('hour'))} h ${part('minute')}`;
  },
  hour(ms, timeZone) {
    if (getLang() === 'en') return formatter(Intl.DateTimeFormat, 'en-CA', { hour: 'numeric', timeZone }).format(ms);
    return `${formatter(Intl.DateTimeFormat, 'en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(ms).replace(/^0/, '')} h`;
  },
  weekday(ms, timeZone, style = 'short') {
    const s = formatter(Intl.DateTimeFormat, locale(), { weekday: style, timeZone }).format(ms);
    return s.charAt(0).toUpperCase() + s.slice(1);
  },
  /** « dim. 17 h 00 » : jour et heure, pour la fin d'une alerte. */
  dayTime(ms, timeZone) {
    return `${formatter(Intl.DateTimeFormat, locale(), { weekday: 'short', timeZone }).format(ms)} ${fmt.time(ms, timeZone)}`;
  },
  /** Date dans la langue de l'interface ; en français, le premier du mois est « 1er ». */
  date(ms, options) { return firstOfMonth(formatter(Intl.DateTimeFormat, locale(), options).format(ms)); },
  longDate(ms) {
    const s = fmt.date(ms, { weekday: 'long', day: 'numeric', month: 'long' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  },
};

const WEB_ADDRESS = /https?:\/\/[^\s<>"«»]+/g;
/** Sans la ponctuation qui suit l'adresse dans la phrase (une parenthèse fermante compte si l'adresse en ouvre une). */
const trimAddress = (url) => { let out = url.replace(/[.,;:!?\]…]+$/, ''); while (out.endsWith(')') && out.split(')').length > out.split('(').length) out = out.slice(0, -1).replace(/[.,;:!?]+$/, ''); return out; };
/** Adresses web d'un texte, une fois chacune. */
export const webAddresses = (text) => [...new Set((text.match(WEB_ADDRESS) ?? []).map(trimAddress))];
const shortAddress = (url) => { const text = url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''); return text.length > 60 ? `${text.slice(0, 59)}…` : text; };
/** Texte où les adresses web sont des liens. */
export function withLinks(value) {
  return value.split(/(https?:\/\/[^\s<>"«»]+)/g).filter(Boolean).map((part) => {
    if (!/^https?:\/\//.test(part)) return raw(part);
    const url = trimAddress(part), rest = part.slice(url.length);
    return [h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, raw(shortAddress(url))), rest && raw(rest)].filter(Boolean);
  });
}

/** « il y a 5 min », tenu à jour tant que la page reste ouverte (voir refreshTimes). */
export const ago = (ms, tag = 'span') => h(tag, { 'data-ago': String(ms) }, raw(fmt.ago(ms)));
/** Remet à l'heure ce qui dépend de l'instant présent : heures relatives, heures d'arrivée. Rien n'est redessiné. */
export function refreshTimes() {
  const now = Date.now(), put = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  for (const el of document.querySelectorAll('[data-ago]')) put(el, fmt.ago(Number(el.dataset.ago), now));
  for (const el of document.querySelectorAll('[data-arrival]')) put(el, t('arrivée {0}', fmt.time(now + Number(el.dataset.arrival) * 1000)));
  for (const el of document.querySelectorAll('[data-updated]')) el.title = t('Mis à jour {0}', fmt.ago(Number(el.dataset.updated), now));
}

// --- Focus ---
// Une partie de la page est redessinée dès que ses données changent. Qui se déplace au clavier doit retrouver sa place :
// l'élément qui avait le focus est reconnu dans ce qui l'a remplacé.
const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])';
const focusables = (root) => [...root.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
const REGIONS = '.card[data-id], .settings, #hero, #later, #pages, #edit-banner, #empty';
/** Ce qui fait reconnaître une commande : son rôle (`data-act`), sa page, sinon son nom. */
const focusKey = (el) => el.dataset.act ?? el.dataset.page ?? `${el.tagName}|${el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 60)}`;

/** Repère de l'élément qui a le focus, pour le retrouver une fois sa région redessinée ; null hors de ces régions. */
function focusMark(el = document.activeElement) {
  const region = el?.closest?.(REGIONS);
  if (!region) return null;
  const row = el.closest('[data-article]'), list = focusables(row ?? region), key = focusKey(el);
  return { region: region.dataset.id ? `.card[data-id="${CSS.escape(region.dataset.id)}"]` : region.id ? `#${region.id}` : '.settings', itself: el === region,
    article: row?.dataset.article ?? null, rowAt: row ? [...region.querySelectorAll('[data-article]')].indexOf(row) : -1,
    key, nth: list.filter((x) => focusKey(x) === key).indexOf(el), at: list.indexOf(el) };
}
function restoreFocus(mark) {
  const region = mark && document.querySelector(mark.region);
  if (!region) return;
  if (mark.itself) return region.focus({ preventScroll: true });
  // L'article n'est plus là (lu, remplacé par un autre) : celui qui a pris sa place.
  const rows = mark.article === null ? [] : [...region.querySelectorAll('[data-article]')];
  const row = rows.find((x) => x.dataset.article === mark.article) ?? rows[Math.min(mark.rowAt, rows.length - 1)];
  const list = focusables(row ?? region), same = list.filter((x) => focusKey(x) === mark.key);
  (same[Math.min(mark.nth, same.length - 1)] ?? list[Math.min(mark.at, list.length - 1)])?.focus({ preventScroll: true });
}
/** Redessine quelque chose en gardant le focus là où il était. */
export function keepFocus(draw) {
  const mark = focusMark();
  draw();
  if (mark && (!document.activeElement || document.activeElement === document.body)) restoreFocus(mark);
}

/** Redessine une liste à cocher en restant, au clavier, sur l'élément du même rang. */
export function refill(list, children) {
  const at = [...list.children].indexOf(document.activeElement);
  list.replaceChildren(...children);
  list.children[at]?.focus({ preventScroll: true });
}

// --- Couche flottante : menus, panneaux, dialogues ---
// Tant qu'une couche est ouverte, ce qui est derrière ne répond plus, ni à la souris ni au clavier ni au lecteur d'écran.
const layer = () => document.getElementById('layer');
const stack = [];   // { wrap, close }, la plus récente à la fin
const BEHIND = ['topbar', 'main', 'display-exit'];
function updateInert() {
  for (const id of BEHIND) { const el = document.getElementById(id); if (el) el.inert = stack.length > 0; }
  stack.forEach((entry, i) => { entry.wrap.inert = i < stack.length - 1; });
}

/** Ajoute une couche. Une fois son contenu en place, `focusIn` y amène le focus ; à la fermeture, il revient d'où il venait. */
function mount(panel, { dim = false, anchor = null, onClose } = {}) {
  const wrap = h('div', { style: { position: 'absolute', inset: '0' } });
  const previous = document.activeElement, mark = focusMark(previous);
  const entry = { wrap, close: () => {
    const i = stack.indexOf(entry);
    if (i < 0) return;
    const top = i === stack.length - 1;
    stack.splice(i, 1);
    wrap.remove();
    updateInert();
    onClose?.();
    if (!top || (document.activeElement && document.activeElement !== document.body)) return;
    if (previous?.isConnected && previous !== document.body) previous.focus({ preventScroll: true }); else restoreFocus(mark);
  } };
  wrap.append(h('div', { class: `scrim${dim ? ' dim' : ''}`, onClick: () => entry.close() }), panel);
  layer().append(wrap);
  stack.push(entry);
  updateInert();
  if (anchor) place(panel, anchor);
  return entry.close;
}
/** Amène le focus dans une couche : à l'élément prévu pour, sinon au premier qui s'y prête. */
function focusIn(panel) {
  (panel.querySelector('[data-focus], [autofocus]') ?? focusables(panel)[0] ?? panel).focus?.({ preventScroll: true });
}
/** Nom d'une fenêtre pour un lecteur d'écran : celui donné, sinon son titre. */
let named = 0;
function nameDialog(panel, label) {
  const title = !label && panel.querySelector('h2, h3');
  if (title) { title.id ||= `dialogue-${++named}`; panel.setAttribute('aria-labelledby', title.id); } else if (label) panel.setAttribute('aria-label', tr(label));
}

function place(panel, anchor) {
  const r = anchor.getBoundingClientRect(), w = panel.offsetWidth, ht = panel.offsetHeight;
  const vw = window.innerWidth, vh = window.innerHeight, m = 8;
  let left = Math.min(Math.max(m, r.right - w), vw - w - m);
  if (r.left + w + m <= vw && r.left < vw / 2) left = Math.max(m, r.left);
  let top = r.bottom + 6;
  if (top + ht + m > vh) top = Math.max(m, r.top - ht - 6 > m ? r.top - ht - 6 : vh - ht - m);
  panel.style.left = `${left}px`;
  panel.style.top = `${top}px`;
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && stack.length) { e.preventDefault(); stack.at(-1).close(); }
});
export const hasOverlay = () => stack.length > 0;
/** Referme tout ce qui est ouvert par-dessus la page. */
export const closeOverlays = () => { for (const entry of [...stack].reverse()) entry.close(); };

/** Dit si ce qu'un bouton ouvre est ouvert. (Un menu contextuel s'ouvre sur une rangée, qui n'est pas un bouton.) */
const expanded = (anchor, open) => { if (anchor?.matches?.('button')) anchor.setAttribute('aria-expanded', String(open)); };

/** items : { label, detail?, icon?, checked?, disabled?, action } | '-' | { heading } */
export function openMenu(anchor, items) {
  const menu = h('div', { class: 'menu', role: 'menu', tabindex: '-1', 'aria-label': raw(anchor?.getAttribute?.('aria-label') ?? '') });
  const close = mount(menu, { anchor, onClose: () => expanded(anchor, false) });
  expanded(anchor, true);
  // Un trait ne sert qu'entre deux choix : pas au début, pas à la fin, pas deux de suite.
  const list = items.filter(Boolean);
  for (const item of list.filter((x, i) => x !== '-' || (i > 0 && i < list.length - 1 && list[i - 1] !== '-'))) {
    if (item === '-') menu.append(h('hr'));
    else if (item.heading) menu.append(h('h4', { role: 'presentation' }, item.heading));
    else {
      const choice = item.checked !== undefined;
      menu.append(h('button', { role: choice ? 'menuitemradio' : 'menuitem', 'aria-checked': choice ? String(Boolean(item.checked)) : null, tabindex: '-1', disabled: item.disabled, onClick: () => { close(); item.action?.(); } },
        item.icon, h('span', {}, item.label, item.detail && h('small', {}, item.detail)), item.checked && icon('check', 'check')));
    }
  }
  // Flèches, début et fin, première lettre ; Tab referme le menu.
  menu.addEventListener('keydown', (e) => {
    const list = [...menu.querySelectorAll('button:not(:disabled)')], at = list.indexOf(document.activeElement);
    const step = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: -1 }[e.key];
    if (step !== undefined) { e.preventDefault(); list.at(step % list.length)?.focus(); }
    else if (e.key === 'Tab') { e.preventDefault(); close(); }
    else if (e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      const letter = e.key.toLocaleLowerCase(), order = [...list.slice(at + 1), ...list.slice(0, at + 1)];
      order.find((x) => x.textContent.trim().toLocaleLowerCase().startsWith(letter))?.focus();
    }
  });
  place(menu, anchor);
  const first = menu.querySelector('button:not(:disabled)');
  first?.setAttribute('tabindex', '0');   // le point d'entrée du menu ; les flèches font le reste
  first?.focus({ preventScroll: true });
  return close;
}

export function openPopover(anchor, build, { width = 300 } = {}) {
  const panel = h('div', { class: 'popover', role: 'dialog', tabindex: '-1', 'aria-label': raw(anchor.getAttribute('aria-label') ?? anchor.title ?? ''), style: { width: `min(${width}px, calc(100vw - 16px))` } });
  const close = mount(panel, { anchor, onClose: () => expanded(anchor, false) });
  expanded(anchor, true);
  panel.append(...[build(close, () => place(panel, anchor))].flat());
  place(panel, anchor);
  focusIn(panel);
  return close;
}

/** `label` : nom de la fenêtre, si elle n'a pas de titre. */
export function openDialog(build, { cls = 'dialog', onClose, label } = {}) {
  const panel = h('div', { class: cls, role: 'dialog', 'aria-modal': 'true', tabindex: '-1' });
  const close = mount(panel, { dim: true, onClose });
  panel.append(...[build(close)].flat());
  nameDialog(panel, label);
  focusIn(panel);
  return close;
}

export function confirmDialog(title, message, actionLabel, danger = true) {
  return new Promise((resolve) => {
    let answer = false;
    openDialog((close) => [
      h('h3', {}, title), h('p', {}, message),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', autofocus: true, onClick: close }, 'Annuler'),
        h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, onClick: () => { answer = true; close(); } }, actionLabel)),
    ], { onClose: () => resolve(answer) });
  });
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); } catch {
    // Hors HTTPS, l'API du presse-papiers n'existe pas : méthode de repli.
    const area = h('textarea', { style: { position: 'fixed', opacity: '0' } }, text);
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
}

/** Partage un lien avec les moyens de l'appareil ; à défaut, le copie. Renvoie « copié » quand il a fallu le copier. */
export async function share(title, url) {
  if (navigator.share) { try { await navigator.share({ title, url }); return 'partagé'; } catch (error) { if (error.name === 'AbortError') return 'annulé'; } }
  await copyText(url);
  document.dispatchEvent(new CustomEvent('lookout:notice', { detail: t('Lien copié.') }));
  return 'copié';
}

// --- Clés d'accès (Face ID, Touch ID…) ---
const toBytes = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const toText = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** Ce navigateur peut-il se servir de clés d'accès à cette adresse ? (Il faut HTTPS et un nom, pas une adresse IP.) */
export const passkeysOffered = () => Boolean(window.PublicKeyCredential && window.isSecureContext && navigator.credentials) && !/^[\d.]+$|^\[/.test(location.hostname);
/** Crée une clé d'accès pour la personne connectée, et l'enregistre sous ce nom. Renvoie la liste de ses clés. */
export async function createPasskey(label) {
  const options = await api('/api/auth/passkeys/options', { method: 'POST', body: {} });
  const made = await navigator.credentials.create({ publicKey: { ...options, challenge: toBytes(options.challenge), user: { ...options.user, id: toBytes(options.user.id) }, excludeCredentials: options.excludeCredentials.map((c) => ({ ...c, id: toBytes(c.id) })) } });
  return api('/api/auth/passkeys', { method: 'POST', body: { label, response: { clientDataJSON: toText(made.response.clientDataJSON), attestationObject: toText(made.response.attestationObject) } } });
}
/** Se connecte avec une clé d'accès. `conditional` : proposée dans le champ du nom, sans fenêtre, tant que rien d'autre n'est fait (`signal`). */
export async function passkeySignIn({ conditional = false, signal } = {}) {
  const { challenge } = await api('/api/auth/passkey/challenge', { method: 'POST', body: {} });
  const got = await navigator.credentials.get({ publicKey: { challenge: toBytes(challenge), rpId: location.hostname, userVerification: 'required', timeout: 120e3 }, ...(conditional ? { mediation: 'conditional' } : {}), signal });
  const r = got.response;
  return api('/api/auth/passkey/login', { method: 'POST', body: { id: got.id, response: { clientDataJSON: toText(r.clientDataJSON), authenticatorData: toText(r.authenticatorData), signature: toText(r.signature) } } });
}
/** La personne a fermé la fenêtre de l'appareil : ce n'est pas une erreur à montrer. */
export const passkeyDismissed = (error) => ['NotAllowedError', 'AbortError'].includes(error?.name);

// --- Lecture hors connexion ---
/** La page peut-elle se garder une copie pour quand le serveur ne répond pas ? (HTTPS, et pas de mot de passe global.) */
/** Lookout est derrière son mot de passe global (LOOKOUT_PASSWORD) : le serveur le dit à la page. */
export const behindPassword = () => Boolean(document.querySelector('meta[name="lookout-mot-de-passe"]'));
export const copyOffered = () => Boolean(window.isSecureContext && 'serviceWorker' in navigator && window.caches && !document.querySelector('meta[name="lookout-copie"][content="non"]'));
let copyWanted = true;
/**
 * Copie voulue sur cet appareil : c'est lui qui choisit (`choice`) ; à défaut, ce qu'on avait réglé pour tout le profil
 * quand ce choix était commun à ses appareils (2026.12.1).
 */
export function copyHere(general, choice) {
  try {
    if (choice !== undefined) localStorage.setItem('lookout.copie', choice ? 'oui' : 'non');
    const mine = localStorage.getItem('lookout.copie');
    if (mine) return mine === 'oui';
  } catch { /* stockage indisponible */ }
  return general.offlineCopy !== false;
}
/** Inscrit le service worker : avec la copie pour lire hors connexion, ou sans (il ne sert alors qu'aux notifications). */
export function registerWorker() {
  const url = new URL('sw.js', document.baseURI);
  if (copyOffered() && copyWanted) url.searchParams.set('copie', '1');
  return navigator.serviceWorker.register(url, { updateViaCache: 'none' });
}
/** La personne veut-elle une copie hors connexion sur cet appareil ? Sinon, celle qui existe est effacée. */
export async function keepCopy(wanted) {
  copyWanted = wanted;
  // Copie interdite par le serveur (mot de passe général) : celle qu'un appareil avait déjà est effacée, et le service
  // de la page est réinscrit sans elle.
  const forbidden = !copyOffered();
  if (forbidden && !(window.isSecureContext && 'serviceWorker' in navigator && window.caches)) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (wanted || registration) await registerWorker();
    if (!wanted || forbidden) for (const name of ['lookout-donnees', 'lookout-interface']) await window.caches.delete(name);
  } catch { /* refusé par le navigateur : on s'en passe */ }
}
/** Ce qui suit un changement reçu par le serveur : la copie hors connexion de `path` devient `data`, sans être redemandée. */
export async function renewCopy(path, data) {
  if (!copyOffered() || !copyWanted || viewedProfile || !navigator.serviceWorker.controller) return;
  try {
    if (!await window.caches.has('lookout-donnees')) return;   // pas de copie ici
    await (await window.caches.open('lookout-donnees')).put(location.origin + path, new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json', 'X-Lookout-Saved': String(Date.now()) } }));
  } catch { /* stockage refusé */ }
}
const NO_TEXT = 'lookout.sansTexte', RETRY_TEXT = 3 * 24 * 3600e3;
/** Garde sur cet appareil le texte des articles « à lire plus tard » (`ids`, les plus récents d'abord), et oublie celui des articles retirés. */
export async function copyTexts(ids) {
  if (!copyOffered() || !copyWanted || viewedProfile || !navigator.serviceWorker.controller) return;
  try {
    if (!await window.caches.has('lookout-donnees')) return;
    let failed = {};
    try { failed = JSON.parse(localStorage.getItem(NO_TEXT)) ?? {}; } catch { /* rien de retenu */ }
    const shelf = await window.caches.open('lookout-donnees'), path = (id) => `${location.origin}/api/saved-text/${encodeURIComponent(id)}`, wanted = new Set(ids.map(path));
    for (const request of await shelf.keys()) if (/\/api\/saved-text\//.test(request.url) && !wanted.has(request.url)) await shelf.delete(request);
    for (const id of ids.slice(0, 100)) {
      if (Date.now() - (failed[id] ?? 0) < RETRY_TEXT || await shelf.match(path(id))) continue;
      // Le service worker garde la réponse. Un site qui refuse n'est pas redemandé à chaque ouverture.
      try { await api(`/api/saved-text/${encodeURIComponent(id)}`); } catch (error) { if (error.offline) return; failed[id] = Date.now(); }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    const left = Object.entries(failed).filter(([id, at]) => ids.includes(id) && Date.now() - at < RETRY_TEXT);
    if (left.length) localStorage.setItem(NO_TEXT, JSON.stringify(Object.fromEntries(left))); else localStorage.removeItem(NO_TEXT);
  } catch { /* stockage refusé */ }
}
/** Ce que la copie hors connexion garde de ces adresses : de quoi montrer la page avant que le serveur réponde. Nul si l'une manque. */
export async function fromCopy(paths) {
  if (!copyOffered() || !navigator.serviceWorker.controller) return null;
  try {
    if (!await window.caches.has('lookout-donnees')) return null;
    const shelf = await window.caches.open('lookout-donnees'), kept = await Promise.all(paths.map(async (path) => (await shelf.match(location.origin + path))?.json() ?? null));
    return kept.includes(null) ? null : kept;
  } catch { return null; }
}
/** Efface ce qui est gardé d'un profil sur cet appareil (déconnexion, changement de profil) : la copie, et ce qui attendait le serveur. */
export async function forgetDevice() {
  try { for (const key of Object.keys(localStorage)) if (key.startsWith('lookout.attente.') || ['lookout.lus', 'lookout.gestes', NO_TEXT].includes(key)) localStorage.removeItem(key); } catch { /* rien à effacer */ }
  try { await window.caches?.delete('lookout-donnees'); } catch { /* rien à effacer */ }
}
let onOffline = null;
/** Appelé à chaque réponse : avec l'heure de la copie si elle vient de là, ou nul si le serveur a répondu. */
export function whenOffline(handler) { onOffline = handler; }

// --- API du serveur ---
let onSignedOut = null;
// Profil consulté par un administrateur (lecture seule) : ses réglages et ses sections sont demandés à sa place.
let viewedProfile = null;
export function viewProfile(id) { viewedProfile = id; }
/** Ce qu'il faut faire quand le serveur répond que la session n'est plus valide. */
export function whenSignedOut(handler) { onSignedOut = handler; }

/**
 * `keepalive` : la requête se termine même si la page se ferme. Les navigateurs limitent alors sa taille à 64 ko ;
 * au-delà, elle part comme les autres. `early` : la même demande, déjà partie.
 */
export async function api(path, { method = 'GET', body, asViewed = true, keepalive = false, early = null } = {}) {
  let response;
  const text = body ? JSON.stringify(body) : undefined;
  try {
    response = await early ?? await fetch(path, { method, keepalive: keepalive && (text?.length ?? 0) < 30000, headers: { 'X-Lang': getLang(), 'X-Requested-With': 'lookout', ...(viewedProfile && asViewed ? { 'X-View-As': viewedProfile } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: text });
  } catch { throw Object.assign(new Error(t('Serveur Lookout injoignable')), { offline: true }); }
  if (method === 'GET') { const kept = response.headers.get('X-Lookout-Offline'); onOffline?.(kept === null ? null : Number(kept) || 0); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Session terminée ailleurs (mot de passe changé, profil supprimé) : retour à l'écran de connexion.
    if (response.status === 401 && onSignedOut && !path.startsWith('/api/auth/')) onSignedOut();
    throw Object.assign(new Error(data.error ?? t('Erreur {0}', response.status)), { status: response.status, data });
  }
  return data;
}
