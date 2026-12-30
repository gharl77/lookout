// Lookout — tableau de bord.
import { h, raw, icon, sfIcon, badge, fmt, t, tn, refreshTimes, keepCopy, copyHere, copyTexts, renewCopy, forgetDevice, fromCopy, whenOffline, api, openMenu, openDialog, confirmDialog, hasOverlay, closeOverlays, keepFocus, whenSignedOut, viewProfile } from './ui.js';
import { showAuth, showPasswordChange, signOut } from './auth.js';
import { runOnboarding } from './onboarding.js';
import { setLangProvider, resolveLang, getLang } from './i18n.js';
import { cardBody, refreshImages, refreshNotes, shownArticles, setRankProvider, setTopicProvider, setCoverageProvider, weatherShown, WMO } from './cards.js';
import { nextGestures, KINDS, LOCAL_KINDS, TEXT_SIZES, FEED_CATALOG, articleSection, template, youtubeSection, categorySection, newPage, fetchSignature, youtubeVideoID, articleFilter, articleKeys, placeStories, topicClusters, outletsOf, searcher, fold, uuid, movePageIn, removePageFrom, seedSection, HYDRO_PARTS, MEDIA_SERVICES, METRIC_SOURCES, webSearch, LIMITS } from './shared.js';
import { openSettings, refreshSettings } from './settings.js';
import { openRadar } from './radar.js';
import { openBulletin } from './bulletin.js';
import { openEvent, moments } from './event.js';
import { openMonth, openNewEvent } from './month.js';
import { shownAt, glanceOf, dueText, whenText } from './useful.js';
import { followDialog } from './finder.js';
import { openReader } from './reader.js';
import { openStory } from './story.js';
import { listenTo } from './briefing.js';
import { openBrowse } from './browse.js';
import { openNotices } from './notices.js';
import { enablePull } from './pull.js';
import { openSaved, askKeep } from './saved.js';
import { openPodcast } from './podcast.js';
import { mountYear } from './year.js';
import { playAudio } from './player.js';
import { accentColors } from './colors.js';
import { merge, adopt } from './merge.js';
import { SECRETS, SECRET_LISTS, ADDRESSED, waiting, hold, release, resume, slotOf } from './pending.js';
import { AWAY, readMarks, sinceFor, arrive, leave, prune } from './visits.js';

const $ = (id) => document.getElementById(id);

// Préférences propres à cet appareil (page affichée, heure de la dernière visite). Le stockage peut être
// refusé par le navigateur (navigation privée) : dans ce cas on s'en passe.
function remembered(key) { try { return localStorage.getItem(key); } catch { return null; } }
function remember(key, value) { try { localStorage.setItem(key, String(value)); } catch { /* stockage indisponible */ } }
/** Empreinte courte d'un texte : l'adresse d'une icône change avec celle du site. */
const shortHash = (text) => ([...String(text)].reduce((n, c) => (n * 31 + c.codePointAt(0)) | 0, 7) >>> 0).toString(36);
const localStore = () => { try { return localStorage; } catch { return null; } };
const state = {
  config: null,
  base: null,             // réglages tels que le serveur les a : ce qui en diffère reste à enregistrer
  revision: null,         // empreinte de cette version
  readRevision: null,     // dernier changement connu de l'état de lecture
  savedStamp: '',
  unseen: 0,              // notifications arrivées depuis la dernière ouverture de leur journal
  data: new Map(),        // id de section -> réponse du serveur
  loading: new Set(),
  signatures: new Map(),  // id de section -> empreinte des dernières données demandées
  readIDs: new Set(),
  saved: [],              // articles gardés « à lire plus tard »
  podcastQueue: [],       // articles du prochain épisode du balado (à part de « à lire plus tard »)
  editing: false,
  page: remembered('lookout.page'),
};
const cards = new Map();  // id de section -> élément de carte

const general = () => state.config.general;
const pages = () => state.config.pages;
/** Page affichée : celle retenue sur cet appareil, sinon la première. */
function currentPage() {
  const list = pages();
  return (list.find((p) => p.id === state.page) ?? list[0]).id;
}
/** Sections affichées : celles de la page courante qui ne sont pas masquées. */
const visible = () => { const page = currentPage(); return state.config.sections.filter((s) => s.enabled && s.page === page); };
const section = (id) => state.config.sections.find((s) => s.id === id);
/** Sections non masquées d'une page, affichée ou non. */
const onPage = (page) => state.config.sections.filter((s) => s.enabled && s.page === page);

// --- Langue ---
let language = 'fr';
setLangProvider(() => language);
function applyLanguage() {
  const next = resolveLang(general().language, navigator.languages ?? [navigator.language]);
  const changed = next !== language;
  language = next;
  if (!app.viewing) remember('lookout.langue', next);
  document.documentElement.lang = language;
  for (const [id, label] of [['btn-refresh', 'Actualiser'], ['btn-edit', 'Organiser'], ['btn-settings', 'Réglages']]) $(id).setAttribute('aria-label', t(label));
  $('btn-refresh').title = t('Recharger les sections (les sources sont interrogées selon leur intervalle)');
  $('btn-edit').title = t('Réorganiser, redimensionner ou masquer les sections');
  $('btn-settings').title = t('Configurer les sections et les sources');
  $('btn-saved').title = t('À lire plus tard');
  $('btn-podcast').title = t('Balado');
  $('btn-year').title = t('L’année');
  $('btn-year').setAttribute('aria-label', t('L’année'));
  $('btn-podcast').setAttribute('aria-label', t('Balado'));
  $('btn-readall').title = t('Tout marquer comme lu sur cette page ( M )');
  $('btn-readall').setAttribute('aria-label', t('Tout marquer comme lu sur cette page'));
  $('btn-all').title = t('Tout voir sur cette page ( T )');
  $('btn-all').setAttribute('aria-label', t('Tout voir sur cette page'));
  $('btn-search').title = t('Rechercher dans les articles ( / )');
  $('btn-search').setAttribute('aria-label', t('Rechercher dans les articles'));
  $('btn-saved').setAttribute('aria-label', t('À lire plus tard'));
  $('display-exit').textContent = t('Quitter le mode affichage');
  return changed;
}

// --- Thème ---
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const g = general(), root = document.documentElement;
  const dark = g.appearance === 'dark' || (g.appearance === 'system' && darkQuery.matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.density = g.density;
  root.style.setProperty('--ts', String(TEXT_SIZES[g.textSize] ?? 1));
  root.dataset.tinted = String(g.tintedBackdrop);
  const accent = accentColors(g.accentHex, dark);
  for (const [name, color] of [['--accent', g.accentHex], ['--accent-fill', accent.fill], ['--on-accent', accent.on], ['--accent-text', accent.text]]) root.style.setProperty(name, color);
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.content = dark ? '#1c1c1e' : '#f5f5f7';
}
darkQuery.addEventListener('change', () => state.config && applyTheme());

// --- Enregistrement de la configuration ---
// Seules les sections changées sont envoyées, avec la version d'où l'on part. Si un autre appareil en a enregistré une
// autre entre-temps, le serveur refuse et la renvoie : les deux sont réunies (voir merge.js), puis on recommence.
let saveTimer = null, retryTimer = null, savePromise = Promise.resolve(), saving = 0;
let lastSaved = '';      // réglages d'ici au dernier enregistrement
let unsaved = false;     // le dernier enregistrement a échoué : on réessaie
const isDirty = () => Boolean(state.base) && !app.viewing && JSON.stringify(state.config) !== lastSaved;

/** Réponse du serveur : les réglages d'un côté, leur version et les messages à montrer de l'autre ; `before` : ceux qu'ils remplacent, mis de côté. */
const split = ({ revision, notices = [], received = [], before, ...config }) => ({ revision, notices, received, before, config });
/** Réglages reçus du serveur : ceux de la page, et la version dont ses changements partiront. */
function takeConfig(answer) {
  const { revision, config } = split(answer);
  Object.assign(state, { config, base: structuredClone(config), revision });
  lastSaved = JSON.stringify(config);
  releasePending();   // réglages remplacés (importation, réinitialisation) : ce qui attendait ne les concerne plus
}
function pendingChanges() {
  const known = new Map(state.base.sections.map((s) => [s.id, JSON.stringify(s)])), { sections, ...rest } = state.config;
  return { ...rest, revision: state.revision, order: sections.map((s) => s.id), sections: sections.filter((s) => known.get(s.id) !== JSON.stringify(s)) };
}
/**
 * Après un enregistrement, la page ne garde d'un secret que ce que le serveur en montre : le masque d'une clé tapée ici,
 * ou rien si le masque envoyé ne correspondait à aucune (section importée d'ailleurs). Ce qui a été retapé entre-temps reste.
 */
function settleSecrets(config, sent) {
  const before = new Map(sent.sections.map((s) => [s.id, s])), after = new Map(config.sections.map((s) => [s.id, s]));
  const settle = (obj, was, now, key) => { if (was && now && obj[key] === was[key]) obj[key] = now[key]; };
  for (const s of state.config.sections) {
    const was = before.get(s.id), now = after.get(s.id);
    delete s.copyOf;
    for (const [group, key] of SECRETS) settle(s[group], was?.[group], now?.[group], key);
    for (const [list, key] of SECRET_LISTS) {
      for (const item of list(s) ?? []) { delete item.copyOf; settle(item, list(was)?.find((x) => x.id === item.id), list(now)?.find((x) => x.id === item.id), key); }
    }
  }
  for (const list of ADDRESSED) for (const s of state.config.sections) (list(s) ?? []).forEach((item, i) => {
    const same = (x) => (item.id === undefined ? list(x)?.[i] : list(x)?.find((y) => y.id === item.id));
    settle(item, same(before.get(s.id)), same(after.get(s.id)), 'url');
  });
  settle(state.config.digest, sent.digest, config.digest, 'anthropicKey');
}
// Ce que le serveur n'a pas reçu, ou dont on ne sait pas s'il l'a reçu (la page se ferme, le réseau tombe), reste sur cet
// appareil et sera repris à la prochaine ouverture. Chaque envoi porte un numéro : le serveur dit alors s'il l'a eu.
const slot = uuid().slice(0, 8);
let ticket = null, ticketFor = '', refusedFor = '', held = false;
function holdPending() {
  if (app.viewing || !app.user) return;
  const now = JSON.stringify(state.config);
  if (!isDirty() || now === refusedFor) return releasePending();
  held = hold(localStore(), slot, { user: app.user.id, ticket: ticketFor === now ? ticket : null, base: state.base, config: state.config });
}
function releasePending() {
  if (held) release(localStore(), [slotOf(slot)]);
  held = false;
}
/** Reprend ce qu'une page fermée avait laissé, réuni à ce qui a pu changer ailleurs depuis. */
function resumePending(entries, received) {
  const config = resume(entries, app.user.id, state.config, received), others = entries.map((x) => x.key).filter((key) => key !== slotOf(slot));
  if (!config) return release(localStore(), others);
  state.config = config;
  holdPending();
  if (held) release(localStore(), others);
  saveNow().then(() => { if (!unsaved) showNotice(t('Vos changements faits hors connexion ont été enregistrés.')); });
}

async function pushConfig(leaving, tries = 0) {
  if (!isDirty()) return;
  const sent = JSON.stringify(state.config);
  ticket = uuid();
  ticketFor = sent;
  if (leaving) holdPending();
  try {
    const answer = await api('/api/config', { method: 'PUT', body: { ...pendingChanges(), ticket }, keepalive: leaving }), { revision, config } = split(answer);
    const unchanged = JSON.stringify(state.config) === sent;
    Object.assign(state, { base: config, revision });
    settleSecrets(config, JSON.parse(sent));
    lastSaved = unchanged ? JSON.stringify(state.config) : sent;   // ce qui a changé pendant l'envoi suivra
    renewCopy('/api/config', answer);
    if (held) holdPending();
    if (unsaved) { unsaved = false; updateToolbar(); }
  } catch (error) {
    if (error.status === 409 && error.data?.config && tries < 4) {
      reconcile(error.data.config);
      return pushConfig(leaving, tries + 1);
    }
    // Refus définitif (réglage invalide) : le répéter ne servirait à rien. Panne : on réessaie jusqu'à ce que ça passe.
    if (error.status >= 400 && error.status < 500 && error.status !== 429) {
      refusedFor = sent;
      releasePending();
      return showToast(t('Enregistrement impossible : {0}', error.message), 'OK', () => {}, { persistent: true });
    }
    unsaved = true;
    holdPending();
    updateToolbar();
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => saveNow(), 10e3);
  }
}
function saveNow({ leaving = false } = {}) {
  clearTimeout(saveTimer);
  clearTimeout(retryTimer);
  saveTimer = null;
  saving++;
  savePromise = savePromise.then(() => pushConfig(leaving)).finally(() => { saving--; });
  return savePromise;
}
/** Réglages enregistrés par un autre appareil : repris ici, réunis à ce qui n'est pas encore enregistré. */
function reconcile(answer, { quiet = false } = {}) {
  const { revision, config: theirs } = split(answer), clean = !isDirty(), before = new Map(state.config.sections.map((s) => [s.id, signatureOf(s)]));
  adopt(state.config, structuredClone(clean ? theirs : merge(state.base, state.config, theirs)));
  Object.assign(state, { base: theirs, revision });
  lastSaved = clean ? JSON.stringify(state.config) : JSON.stringify(theirs);
  if (quiet) return;   // à l'ouverture, la suite s'en charge
  renewCopy('/api/config', answer);
  dataChanged();
  hideToast();   // « Annuler » remettrait aussi en arrière ce qui vient d'ailleurs
  renderAll();
  refreshNotes(section);
  refreshSettings();
  for (const s of visible()) if (before.get(s.id) !== signatureOf(s) || !state.data.has(s.id)) loadSection(s.id);
  loadOtherPages();
}

// --- Ce qui a changé sur un autre appareil ---
let syncing = null, syncedAt = 0;
/** Réglages, articles lus et liste « à lire plus tard » changés ailleurs. Demandé au retour dans la page, puis chaque minute. */
function sync() {
  if (app.viewing || !state.config) return Promise.resolve();
  syncedAt = Date.now();
  syncing ??= (async () => {
    const answer = await api(`/api/sync?config=${encodeURIComponent(state.revision)}&read=${state.readRevision ?? ''}&saved=${encodeURIComponent(state.savedStamp)}`);
    // Un enregistrement en route réglera lui-même la question s'il rencontre une autre version.
    if (answer.config && answer.revision !== state.revision && !saving) {
      const dirty = isDirty();
      reconcile(answer.config);
      if (dirty) saveNow();
    }
    const first = state.readRevision === null;
    state.readRevision = answer.read;
    noteUnseen(answer.unseen);
    if (answer.saved) { state.savedStamp = answer.savedStamp; applySaved(withGestes(answer.saved)); }
    sendGestes();
    if (answer.changes === null && !first) {
      // Trop de changements pour les connaître un à un : les articles seront redemandés, avec leur état.
      for (const payload of state.data.values()) if (payload.articles) payload.nextUpdateAt = 0;
      for (const s of visible()) if (state.data.get(s.id)?.articles) loadSection(s.id);
      loadOtherPages();
    } else if (answer.changes?.length) applyReads(answer.changes);
  })().catch(() => { /* serveur injoignable : on réessaiera */ }).finally(() => { syncing = null; });
  return syncing;
}
function applyReads(changes) {
  let changed = false;
  for (const [id, read] of changes) {
    if (pendingRead(id) || state.readIDs.has(id) === Boolean(read)) continue;
    if (read) state.readIDs.add(id); else state.readIDs.delete(id);
    changed = true;
  }
  if (!changed) return;
  articlesChanged();
  for (const s of visible()) if (state.data.get(s.id)?.articles) renderCard(s.id);
  updateReadAll();
  updatePageCounts();
}
// Rien n'attend quand on s'en va : ce qui reste à enregistrer part tout de suite, même si la page se ferme.
function flushAll() {
  if (!state.config) return;
  if (saveTimer || unsaved) saveNow({ leaving: true });
  holdPending();
  flushRead(true);
}
window.addEventListener('pagehide', flushAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushAll(); });
window.addEventListener('online', () => { if (unsaved) saveNow(); flushRead(); sendGestes(); });
window.addEventListener('beforeunload', (e) => { if (unsaved && !held) e.preventDefault(); });

let renderTimer = null, syncTimer = null;
/** À appeler après toute modification de la configuration. */
function commit() {
  if (app.viewing) return;   // profil d'un autre, en lecture seule : rien n'est enregistré
  dataChanged();
  if (unsaved) holdPending();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveNow(), 400);
  clearTimeout(renderTimer);
  renderTimer = setTimeout(renderAll, 120);
  clearTimeout(syncTimer);
  // Ne recharge que les sections dont les sources ont changé, une fois la saisie terminée.
  syncTimer = setTimeout(async () => {
    await (saveTimer ? saveNow() : savePromise);
    for (const s of visible()) {
      if (state.signatures.get(s.id) !== signatureOf(s)) loadSection(s.id);
    }
  }, 900);
}

// --- Données ---
/** Ce qui oblige à redemander une section : ses sources, et, pour des articles, la langue où on veut leurs titres. */
const signatureOf = (s) => fetchSignature(s, general().units) + (general().translateTitles && ['feed', 'api', 'top'].includes(s.kind) ? `|${language}|${general().translateKeep.join()}` : '');
const readAtLoad = new Map();     // id de section -> articles déjà lus quand ses données sont arrivées
const refreshTries = new Map();   // id de section -> nombre de retours pendant une mise à jour en arrière-plan
const askedAt = new Map();        // id de section -> moment de sa dernière demande
const quiet = new Set();   // sections en cours de chargement discret
/** Une demande est en route, et pas depuis trop longtemps : une connexion coupée (appareil endormi) peut la laisser sans réponse. */
const isLoading = (id) => state.loading.has(id) && Date.now() - (askedAt.get(id) ?? 0) < 45e3;
async function loadSection(id, force = false, { silent = false } = {}) {
  const s = section(id);
  if (!s) return;
  const signature = signatureOf(s);
  state.signatures.set(id, signature);
  // Notes, images : rien à demander au serveur.
  if (LOCAL_KINDS.has(s.kind)) {
    if (!state.data.has(id)) state.data.set(id, { kind: s.kind, local: true, error: null, sourceErrors: {}, updatedAt: null, nextUpdateAt: Infinity });
    renderCard(id);
    return;
  }
  askedAt.set(id, Date.now());
  // Sans bruit (une carte « en direct » redemandée toutes les trente secondes) : rien ne tourne à l'écran.
  if (silent) quiet.add(id); else { state.loading.add(id); renderCard(id); updateToolbar(); }
  let payload, failed = false;
  const turn = gestures.get(id);
  // « force » : mise à jour immédiate demandée pour cette section seulement (le serveur la limite à une par minute).
  try { payload = await api(`/api/section/${encodeURIComponent(id)}${force ? '?force=1' : ''}`); }
  catch (error) { failed = true; payload = { ...(state.data.get(id) ?? {}), error: error.message, sourceErrors: {} }; }
  if (silent) quiet.delete(id);
  if (state.signatures.get(id) !== signature) return;   // une demande plus récente est en cours
  if (gestures.get(id) !== turn) { state.loading.delete(id); renderCard(id); return updateToolbar(); }   // un geste fait entre-temps en sait plus
  // Demande ratée : la copie d'avant ne sait rien de ce qu'on a lu depuis, elle ne remet pas ces articles en non lus.
  if (!failed) noteRead(payload.articles);
  state.data.set(id, payload);
  dataChanged();
  state.loading.delete(id);
  // L'ordre « non lus d'abord » se fie aux articles lus à l'arrivée des données : un article qu'on vient d'ouvrir
  // reste à sa place, au lieu de sauter au bas de la carte sous le doigt.
  if (payload.articles && (!payload.refreshing || !readAtLoad.has(id))) readAtLoad.set(id, new Set(state.readIDs));
  renderCard(id);
  // Données servies depuis le cache pendant que le serveur interroge les sources : on revient les chercher sous peu.
  if (payload.refreshing) {
    const tries = (refreshTries.get(id) ?? 0) + 1;
    refreshTries.set(id, tries);
    if (tries <= 15) setTimeout(() => { if (state.signatures.get(id) === signature && !state.loading.has(id)) loadSection(id); }, Math.max(1500, payload.nextUpdateAt - Date.now()));
  } else refreshTries.delete(id);
  // Les sections placées après celle-ci peuvent maintenant avoir des doublons à écarter (ou à reprendre) ; celles
  // placées avant indiquent, sous leurs articles, que cette section les reçoit aussi.
  if (payload.articles && general().dedupeArticles) {
    for (const s of visible()) if (s.id !== id && state.data.get(s.id)?.articles) renderCard(s.id);
  }
  renderHero();
  updateToolbar();
  updatePageCounts();
  syncShown();
}

// --- Cartes qui s'affichent au bon moment ---
// Une carte peut n'apparaître que si elle a quelque chose à dire, ou à certaines heures. En mode « Organiser », tout se voit.
let peeking = null;   // id de la page dont on a demandé à voir aussi les cartes en attente
/** Un article lu depuis l'arrivée des données compte encore : la carte ne disparaît pas sous le doigt. */
const shownNow = (s) => state.editing || peeking === s.page || shownAt(s, state.data.get(s.id), { isRead: (a) => isReadIn(readAtLoad.get(s.id) ?? state.readIDs, a) });
/** Une carte dont on se sert reste là jusqu'à ce qu'on la quitte. */
const inHand = (s) => { const card = cards.get(s.id); return Boolean(card) && (inUse(card) || card.contains(document.activeElement)); };
/** Sections de la page affichée que l'on montre en ce moment. */
const displayed = () => visible().filter((s) => shownNow(s) || inHand(s));
/** Hors de ses heures, une carte n'est pas demandée : elle le sera en se montrant. */
const asleep = (s) => s.when.mode === 'hours' && !shownNow(s);
/** Redessine la page si une carte doit apparaître ou disparaître. */
function syncShown() {
  const list = displayed();
  if (list.length === cards.size && list.every((s) => cards.has(s.id))) return drawLater(list);
  if (drag) { drag.stale = true; return; }
  keepFocus(drawPage);
  scheduleLayout();
  catchUp();
}
/** Au bas de la page : les cartes en attente, qu'on peut regarder quand même. */
function drawLater(list) {
  const count = visible().length - list.length, later = $('later'), on = peeking === currentPage() && !state.editing && visible().some((s) => s.when.mode !== 'always');
  later.hidden = app.display || (!count && !on) || (!list.length && !on);
  if (later.hidden) return later.replaceChildren();
  const label = on ? t('Cacher les cartes en attente') : tn(count, 'Une carte en attente', '{0} cartes en attente');
  if (later.textContent !== label) later.replaceChildren(h('button', { 'data-act': 'later', title: 'Cartes qui ne s’affichent que si elles ont quelque chose à dire, ou à certaines heures', onClick: () => { peeking = on ? null : currentPage(); renderAll(); catchUp(); } }, icon('clock'), raw(label)));
}

// --- Cartes repliées ---
// Sur cet appareil seulement : on replie au téléphone ce qu'on garde ouvert à l'ordinateur.
const foldedCards = new Set((() => { try { return JSON.parse(remembered('lookout.repliees')) ?? []; } catch { return []; } })());
function foldCard(s, on) {
  if (on) foldedCards.add(s.id); else foldedCards.delete(s.id);
  remember('lookout.repliees', JSON.stringify([...foldedCards].slice(-300)));
  renderCard(s.id);
}
const isFolded = (s) => foldedCards.has(s.id) && !state.editing;

// --- Compteurs des autres pages ---
// Pour afficher le nombre de nouveaux articles sur chaque onglet, les sections d'articles des pages non affichées
// sont demandées en arrière-plan, sans indicateur d'activité. Le serveur les sert depuis son cache.
const hasArticles = (s) => articleSection(s) || s.kind === 'top';
async function loadQuietly(s) {
  if (quiet.has(s.id) || state.loading.has(s.id)) return;
  const signature = signatureOf(s);
  quiet.add(s.id);
  try {
    const payload = await api(`/api/section/${encodeURIComponent(s.id)}`);
    // La page a pu être ouverte entre-temps : le chargement normal a alors pris le relais.
    if (state.loading.has(s.id) || signatureOf(s) !== signature) return;
    state.signatures.set(s.id, signature);
    noteRead(payload.articles);
    state.data.set(s.id, payload);
    dataChanged();
    if (payload.articles && !readAtLoad.has(s.id)) readAtLoad.set(s.id, new Set(state.readIDs));
    if (cards.has(s.id)) renderCard(s.id);   // sa page s'est affichée pendant la demande
    if (payload.articles && general().dedupeArticles) redrawPlaced();
    updatePageCounts();
    if (inGlance(s)) renderHero();
    // Copie servie pendant que le serveur interroge les sources (au retour d'une absence, souvent) : on revient chercher
    // ce qui est arrivé dès qu'il l'annonce, au lieu d'attendre la vérification suivante, trente secondes plus tard.
    if (payload.refreshing) {
      const tries = (refreshTries.get(s.id) ?? 0) + 1;
      refreshTries.set(s.id, tries);
      if (tries <= 15) {
        setTimeout(() => {
          const current = section(s.id);
          if (!current?.enabled || state.data.get(s.id) !== payload) return;   // retirée, ou une autre demande a pris le relais
          if (!visible().some((x) => x.id === s.id)) loadQuietly(current);
          else if (!isLoading(s.id) && !asleep(current)) loadSection(s.id);   // sa page est maintenant affichée
        }, Math.max(1500, (payload.nextUpdateAt ?? 0) - Date.now()));
      }
    } else refreshTries.delete(s.id);
  } catch { /* le compteur attendra la prochaine vérification */ } finally { quiet.delete(s.id); }
}
// Une nouvelle de la page affichée peut être chez elle dans la section d'une autre page qui vient d'arriver : elle s'y efface.
// Les cartes sont redessinées une fois quand plusieurs sections arrivent ensemble (au démarrage).
let placedTimer = null;
function redrawPlaced() {
  placedTimer ??= setTimeout(() => { placedTimer = null; for (const v of visible()) if (state.data.get(v.id)?.articles) renderCard(v.id); }, 100);
}
const GLANCED = { weather: ['weather'], calendar: ['event'], sports: ['game'], hydro: ['peak', 'outage'], links: ['service'] };
/** Cette section, d'une autre page, sert-elle au coup d'œil ? Les trajets n'y sont pris que sur leur page. */
const inGlance = (s) => general().showGreeting && general().showGlance && Boolean(GLANCED[s.kind]?.some((x) => general().glance.includes(x)))
  && (s.kind !== 'weather' || !visible().some((x) => x.kind === 'weather')) && (s.kind !== 'sports' || s.sports.leagues.some((l) => l.enabled && l.teams?.length));
function loadOtherPages() {
  if (app.viewing || pages().length < 2) return;
  const page = currentPage();
  // En mode affichage, les onglets n'ont pas de compteur ; les sections d'articles des autres pages sont quand même demandées
  // quand chaque nouvelle ne doit paraître qu'une fois : il faut les connaître pour savoir où elle est chez elle.
  for (const s of state.config.sections) {
    if (!s.enabled || s.page === page || !(hasArticles(s) && (!app.display || general().dedupeArticles)) && !inGlance(s)) continue;
    const payload = state.data.get(s.id);
    if (!payload || payload.refreshing || (payload.nextUpdateAt ?? 0) <= Date.now()) loadQuietly(s);
  }
}

/** Demande toutes les sections de la page (bouton « Actualiser », réglages qui les touchent toutes). */
function refreshAll() {
  for (const s of visible()) if (!asleep(s)) loadSection(s.id);
  updateToolbar();
  loadOtherPages();
}
/** Demande ce qui manque : une section sans données, en erreur, ou dont l'intervalle est écoulé. Les autres sont déjà à jour. */
function catchUp() {
  const now = Date.now();
  for (const s of visible()) {
    const payload = state.data.get(s.id);
    if (isLoading(s.id) || asleep(s)) continue;
    if (!payload || payload.error || (payload.nextUpdateAt ?? 0) <= now || state.signatures.get(s.id) !== signatureOf(s)) loadSection(s.id);
  }
  updateToolbar();
  loadOtherPages();
}

let refreshTimer = null;
function restartTimer() {
  clearInterval(refreshTimer);
  // Vérifie toutes les 30 secondes : le serveur ne réinterroge une source que lorsque son intervalle est écoulé.
  refreshTimer = setInterval(() => {
    if (document.hidden) return;
    const due = visible().filter((s) => (state.data.get(s.id)?.nextUpdateAt ?? 0) <= Date.now() && !isLoading(s.id) && !quiet.has(s.id) && !asleep(s));
    for (const s of due) loadSection(s.id, false, { silent: s.kind === 'hass' && s.hass.live !== false && Boolean(state.data.get(s.id)?.entities) });
    updateToolbar();
    loadOtherPages();
    if (Date.now() - syncedAt > 55e3) sync();
    checkVersion();
  }, 30e3);
}
// Au retour dans l'app (iPhone réveillé, onglet réaffiché), rattrape une actualisation manquée.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && state.config) { sync(); catchUp(); checkVersion(); }
});

// --- À lire plus tard ---
// Les articles gardés sont enregistrés sur le serveur, par profil : on les retrouve sur tous ses appareils,
// même une fois sortis des fils.
function applySaved(list, copy = true) {
  state.saved = list;
  if (copy) renewCopy('/api/saved', list);
  const button = $('btn-saved');
  button.hidden = Boolean(app.viewing);
  button.replaceChildren(list.length ? sfIcon('bookmark.fill') : icon('bookmark'), ...(list.length ? [h('span', { class: 'count' }, String(list.length))] : []));
  for (const s of visible()) if (state.data.get(s.id)?.articles) renderCard(s.id);
  articlesChanged();
  clearTimeout(textsTimer);
  textsTimer = setTimeout(() => { if (offlineSince === null && !app.viewing) copyTexts(state.saved.map((a) => a.id)); }, 4000);   // une fois la page tranquille
}
let textsTimer = null;
/** Article gardé qui est celui-ci : même identifiant, ou même adresse si elle n'appartient qu'à lui dans son fil. */
const savedAs = (article) => state.saved.find((a) => a.id === article.id || (article.key && a.link === article.link));
// Garder, retirer, ouvrir un article : fait ici tout de suite, puis dit au serveur. S'il ne répond pas, le geste reste sur l'appareil
// et repart à son retour.
const GESTES = 'lookout.gestes', GESTES_MAX = 400;
let waitingGestes = [], gestesBusy = false, gestesTaken = false;   // { add }, { remove } ou { label } (à lire plus tard), { opened, at } (historique)
// Un autre onglet peut avoir ses propres gestes en attente : ceux qu'on trouve gardés sont conservés en écrivant, sauf ceux
// que cet onglet a déjà envoyés (chaque geste a sa clé).
const gestesSent = new Set(), gesteKey = (g) => g.key ?? JSON.stringify(g);
function storedOf(key, field) { try { const kept = JSON.parse(remembered(key)); return kept?.user === app.user.id && Array.isArray(kept[field]) ? kept[field] : []; } catch { return []; } }
function storeGestes() {
  const mine = new Set(waitingGestes.map(gesteKey));
  const list = [...storedOf(GESTES, 'list').filter((g) => !mine.has(gesteKey(g)) && !gestesSent.has(gesteKey(g))), ...waitingGestes].sort((a, b) => (a.at ?? 0) - (b.at ?? 0)).slice(-GESTES_MAX);
  try { if (list.length) localStorage.setItem(GESTES, JSON.stringify({ user: app.user.id, list })); else localStorage.removeItem(GESTES); } catch { /* stockage indisponible */ }
}
const sentGestes = (gestes) => { for (const g of gestes) gestesSent.add(gesteKey(g)); waitingGestes = waitingGestes.filter((g) => !gestes.includes(g)); };
function takeGestes() {
  if (gestesTaken) return;
  gestesTaken = true;
  let kept = null;
  try { kept = JSON.parse(remembered(GESTES)); } catch { /* illisible */ }
  if (kept?.user === app.user.id && Array.isArray(kept.list)) waitingGestes = [...kept.list, ...waitingGestes];
}
/** La liste du serveur, avec les gestes qu'il n'a pas encore reçus. */
const withGestes = (list) => waitingGestes.reduce((all, g) => (g.add ? [{ ...g.add, savedAt: g.at }, ...all.filter((a) => a.id !== g.add.id)] : g.remove ? all.filter((a) => a.id !== g.remove) : g.label ? all.map((a) => (a.id === g.label.id ? { ...a, labels: g.label.labels } : a)) : all), list);
async function sendGestes() {
  if (gestesBusy || !waitingGestes.length || app.viewing) return;
  gestesBusy = true;
  try {
    while (waitingGestes.length) {
      const [first] = waitingGestes, batch = nextGestures(waitingGestes);
      const list = first.opened ? await api('/api/history', { method: 'POST', body: { add: first.opened, at: first.at } }) : await api('/api/saved', { method: 'POST', body: { changes: batch.map(({ add, remove, label }) => (add ? { add } : label ? { label } : { remove })) } });
      sentGestes(batch);   // ceux-là seulement : d'autres ont pu s'ajouter (ou être repris de l'appareil) pendant l'envoi
      storeGestes();
      if (!first.opened) applySaved(withGestes(list));
    }
  } catch (error) {
    if (!error.offline && error.status < 500) {   // refusé (liste pleine) : le répéter ne servirait à rien
      const [refused] = waitingGestes;
      sentGestes([refused]);
      storeGestes();
      if (!refused.opened) { showNotice(error.message); api('/api/saved').then((list) => applySaved(withGestes(list))).catch(() => {}); }
    }
  } finally { gestesBusy = false; }
}
function noteGeste(geste) {
  waitingGestes.push({ ...geste, at: Date.now(), key: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` });
  storeGestes();
  if (!geste.opened) applySaved(withGestes(state.saved));
  return sendGestes();
}
async function toggleSaved(article, section) {
  const saved = savedAs(article);
  await noteGeste(saved ? { remove: saved.id } : { add: { id: article.id, title: article.title, link: article.link, image: article.image, date: article.date, source: article.source || section?.title } });
}
/** Le texte d'un article ({ url, id, title, source, date }) : celui gardé avec lui s'il est « à lire plus tard », qui se lit aussi sans connexion. */
async function loadText(asked) {
  const kept = !app.viewing && state.saved.find((a) => a.id === asked.id || a.link === asked.url);
  if (kept) try { return await api(`/api/saved-text/${encodeURIComponent(kept.id)}`); } catch (error) { if (error.status !== 404) throw error; }
  return api('/api/reader', { method: 'POST', body: asked, asViewed: false });
}
/** Redessine une liste d'articles ; au clavier, on reste au même rang (ou sur `fallback` s'il n'en reste aucun). */
function redrawList(body, children, fallback) {
  const rows = () => [...body.querySelectorAll('.saved-item')], focused = body.contains(document.activeElement) ? document.activeElement : null;
  const at = focused ? rows().indexOf(focused.closest('.saved-item')) : -1, kind = focused?.dataset.act ? `[data-act="${focused.dataset.act}"]` : 'a';
  body.replaceChildren(...children);
  if (focused) (rows()[Math.min(Math.max(0, at), rows().length - 1)]?.querySelector(kind) ?? fallback())?.focus({ preventScroll: true });
}
/** Lien d'un article d'une liste : lu ici si c'est le réglage, sinon dans un nouvel onglet ; dans les deux cas, noté comme ouvert. */
const articleLink = (a, ...content) => (a.letter ? h('a', { href: '#', onClick: (e) => { e.preventDefault(); openHere(a, null, e); } }, ...content)   // une infolettre : dans le lecteur
  : h('a', { href: a.link, target: '_blank', rel: 'noopener noreferrer', onClick: (e) => follow(e, a), onAuxclick: (e) => { if (e.button === 1) setTimeout(() => opened(a)); } }, ...content));
// --- Balado : la file du prochain épisode, à part de « À lire plus tard » ---
const inPodcast = (a) => state.podcastQueue.some((x) => x.id === a.id || (a.link && x.link === a.link));
function applyPodcastQueue(list) {
  state.podcastQueue = Array.isArray(list) ? list : [];
  const button = $('btn-podcast'), n = state.podcastQueue.length;
  button.hidden = Boolean(app.viewing);
  button.replaceChildren(sfIcon('headphones'), ...(n ? [h('span', { class: 'count' }, String(n))] : []));
  for (const s of visible()) if (state.data.get(s.id)?.articles) renderCard(s.id);
  document.dispatchEvent(new Event('lookout:podcast'));
}
/** Ajoute un article au prochain épisode, ou l'en retire. */
async function togglePodcast(article, section) {
  const there = inPodcast(article);
  try {
    const list = await api('/api/podcast/queue', { method: 'POST', body: there
      ? { remove: state.podcastQueue.filter((x) => x.id === article.id || x.link === article.link).map((x) => x.id) }
      : { add: { id: article.id, title: article.title, link: article.link, source: article.source || section?.title, date: article.date, summary: article.summary } } });
    applyPodcastQueue(list);
    if (!there) showToast(t('Ajouté au balado ({0} dans la file)', list.length), 'Ouvrir', podcastDialog);
  } catch (error) { showNotice(error.message); }
}
/** Le balado : la file, les épisodes ; les préférences sont dans les réglages. */
function podcastDialog() {
  if (app.viewing) return;
  closeOverlays();
  openPodcast({ queue: () => state.podcastQueue, setQueue: applyPodcastQueue, link: articleLink, settings: () => openSettings(app, { tab: 'podcast' }) });
}
// --- L'année : les moments marquants de chaque mois, sur leur propre page (« #annee », ou « #annee/2026 ») ---
const YEAR_HASH = /^#annee(?:\/(\d{4}))?$/;
let yearPage = null, yearPushed = false, boardScroll = 0;
function applyYear() {
  const button = $('btn-year');
  button.hidden = !state.config?.year?.enabled || Boolean(app.viewing);
  if (!button.firstChild) button.append(sfIcon('calendar'));
  syncYear();
}
/** Ouvre la page de l'année ou revient au tableau de bord, selon l'adresse. */
function syncYear() {
  const asked = YEAR_HASH.exec(location.hash), wanted = Boolean(asked) && Boolean(state.config?.year?.enabled) && !app.viewing && !app.display;
  if (wanted && yearPage) return yearPage.show(asked[1]);
  if (wanted === Boolean(yearPage)) return;
  const page = $('year-page'), board = $('main');
  if (wanted) {
    boardScroll = window.scrollY;
    closeOverlays();
    board.hidden = true;
    page.hidden = false;
    document.body.classList.add('in-year');
    yearPage = mountYear(page, { year: asked[1] ?? '', back: leaveYear, toast: (message, label, action) => showToast(message, label ?? t('OK'), action ?? (() => {})),
      load: (year) => api(`/api/year${year ? `?year=${encodeURIComponent(year)}` : ''}`), build: (month) => api('/api/year/build', { method: 'POST', body: { month } }),
      hide: (month, id, restore = null) => api('/api/year/moment', { method: 'POST', body: { month, id, ...(restore ? { restore } : {}) } }), settings: () => openSettings(app, { tab: 'year' }),
      // L'année montrée reste dans l'adresse, sans ajouter d'étape au bouton Retour.
      onYear: (year) => { if (yearPage && YEAR_HASH.test(location.hash)) history.replaceState(history.state, '', `${location.pathname}${location.search}#annee/${year}`); } });
    window.scrollTo(0, 0);
    yearPage.focus();
  } else {
    yearPage.close();
    yearPage = null;
    yearPushed = false;
    page.hidden = true;
    board.hidden = false;
    document.body.classList.remove('in-year');
    scheduleLayout();
    window.scrollTo(0, boardScroll);
    if ($('btn-year').offsetParent) $('btn-year').focus({ preventScroll: true });
  }
  $('btn-year').setAttribute('aria-pressed', String(Boolean(yearPage)));
  countPages();   // le titre de l'onglet dit où l'on est
}
function enterYear() {
  if (yearPage) return leaveYear();
  yearPushed = true;
  location.hash = '#annee';
}
/** Retour au tableau de bord : par le bouton Retour du navigateur quand la page a été ouverte d'ici, pour ne pas la laisser derrière. */
function leaveYear() {
  if (yearPushed) return history.back();
  history.replaceState(history.state, '', location.pathname + location.search);
  syncYear();
}
window.addEventListener('hashchange', syncYear);
window.addEventListener('popstate', syncYear);
function savedDialog() {
  if (hasOverlay()) return;
  api('/api/saved').then((list) => { if (offlineSince === null) applySaved(withGestes(list)); }).catch(() => {});   // une page a pu être gardée d'ailleurs
  openSaved({ book: app.viewing ? null : epubBook, list: () => state.saved, link: articleLink, read: (a) => (readable(a) ? () => readArticle(a) : null), add: keepPage, label: (id, labels) => noteGeste({ label: { id, labels } }),
    remove: (ids) => {
      for (const id of ids) waitingGestes.push({ remove: id, at: Date.now() });
      storeGestes();
      applySaved(withGestes(state.saved));
      sendGestes();
    } });
}
/**
 * Livre EPUB pour une liseuse : `book(articles, send, part)` (`part` : { n, of }, un livre d'une série) le télécharge, ou l'envoie à l'adresse de la liseuse (réglage Général) ; la
 * promesse rend le message à montrer. `reader()` : y a-t-il une adresse de liseuse.
 */
const epubBook = Object.assign(async (items, send, part = null) => {
  const result = await api('/api/epub', { method: 'POST', body: { items, send: send === true, part }, asViewed: false });
  const left = result.skipped?.length ? ` ${tn(result.skipped.length, '{0} article n’a pas de texte et a été laissé de côté.', '{0} articles n’ont pas de texte et ont été laissés de côté.')}` : '';
  if (result.sent) return t('Livre envoyé à {0} ({1}).', result.to, tn(result.count, '{0} article', '{0} articles')) + left;
  const link = h('a', { href: URL.createObjectURL(new Blob([Uint8Array.from(atob(result.data), (c) => c.charCodeAt(0))], { type: 'application/epub+zip' })), download: result.name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  return t('Livre téléchargé ({0}).', tn(result.count, '{0} article', '{0} articles')) + left;
}, { reader: () => !app.viewing && Boolean(general().readerEmail) });
/** Garde une page par son adresse : le serveur en prend le titre et le texte. Renvoie l'article gardé. */
async function keepPage(url, title = '') {
  const { kept, saved } = await api('/api/saved', { method: 'POST', body: { url, title } });
  applySaved(withGestes(saved));
  return kept;
}
/** Page envoyée par un signet ou par le menu Partager (« ?garder=… »). */
function askedToKeep() {
  const query = new URLSearchParams(location.search), given = ['garder', 'texte', 'titre'].map((name) => query.get(name) ?? '');
  if (!given.some(Boolean)) return;
  for (const name of ['garder', 'texte', 'titre']) query.delete(name);
  history.replaceState(null, '', `${location.pathname}${query.size ? `?${query}` : ''}${location.hash}`);
  // Selon l'app qui partage, l'adresse est à sa place, ou quelque part dans le texte.
  const url = given.map((x) => /https?:\/\/[^\s<>"]+/i.exec(x)?.[0]).find(Boolean) ?? (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(given[0]) ? given[0] : null);
  if (url && !app.viewing && !app.display) askKeep({ url, title: given[2] === url ? '' : given[2].slice(0, 300) }, keepPage);
}

// --- Lecture d'une vidéo YouTube sans quitter Lookout ---
function playVideo(article) {
  const id = youtubeVideoID(article.link);
  if (!id) return;
  openDialog((close) => [
    h('div', { class: 'video-frame' }, h('iframe', { src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`, title: raw(article.title),
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' })),
    h('h3', {}, raw(article.title)),
    h('div', { class: 'actions' },
      h('span', { class: 'a-meta grow' }, raw([article.source, article.date && fmt.ago(article.date)].filter(Boolean).join(' · '))),
      h('a', { class: 'btn', href: article.link, target: '_blank', rel: 'noopener noreferrer' }, icon('open'), 'Ouvrir sur YouTube'),
      h('button', { class: 'btn primary', onClick: close }, 'Fermer'))], { cls: 'dialog video' });
}

// --- Image en grand ---
/** Montre une image en grand, et la remplace quand `source(maintenant)` change d'adresse : la nouvelle n'apparaît qu'une fois reçue. */
function openPicture(title, first, source, seconds) {
  const img = h('img', { src: first, alt: raw(title), referrerpolicy: 'no-referrer' });
  let asked = first;
  const timer = setInterval(() => {
    const src = document.hidden ? null : source(Date.now());
    if (!src || src === asked) return;
    asked = src;
    const next = new Image();
    next.referrerPolicy = 'no-referrer';
    next.onload = () => { if (asked === src) img.src = src; };
    next.src = src;
  }, Math.max(2, seconds / 2) * 1000);
  openDialog((close) => [h('div', { class: 'picture-frame' }, img), h('div', { class: 'actions' }, h('h3', { class: 'grow' }, raw(title)), h('button', { class: 'btn primary', autofocus: true, onClick: close }, 'Fermer'))],
    { cls: 'dialog picture-dialog', label: title, onClose: () => clearInterval(timer) });
}

// --- Ouvrir un article ---
/** Article qui a un texte à lire dans Lookout (pas une vidéo, ni un épisode audio sans page). Une infolettre en a toujours un. */
const readable = (article) => Boolean(article.letter) || (Boolean(article.link) && !youtubeVideoID(article.link) && article.link !== article.audio);
/** Un article est ouvert, d'une façon ou d'une autre : il est lu, et entre dans l'historique. */
function opened(article, section = null) {
  if (app.viewing) return;
  setRead([article.id], true);
  if (general().keepHistory === false || !article.link) return;
  const add = { id: article.id, title: article.title, link: article.link, source: article.source || (section && t(section.title)) || '', date: article.date };
  api('/api/history', { method: 'POST', keepalive: true, body: { add } }).catch((error) => { if (error.offline) noteGeste({ opened: add }); });
}
/** Écoute un épisode dans la barre du bas. */
function playEpisode(article, section = null) {
  opened(article, section);
  playAudio(article);
}
/**
 * Ouvre un article comme le ferait sa carte : une vidéo ou un épisode sur place, le lecteur intégré s'il est choisi par
 * défaut. Sinon, et avec Cmd/Ctrl/Maj, renvoie faux : le lien ouvre un nouvel onglet.
 */
function openHere(article, section, event) {
  if (article.letter) { readArticle(article, section ?? state.config.sections.find((s) => s.id === article.letter) ?? null); return true; }   // une infolettre n'a pas d'autre page
  if (event?.metaKey || event?.ctrlKey || event?.shiftKey) return false;
  const inline = section?.feed.playInline !== false;
  if (inline && youtubeVideoID(article.link)) { playVideo(article); return true; }
  if (inline && article.audio) { playEpisode(article, section); return true; }
  if (!general().readerDefault || !readable(article)) return false;
  readArticle(article, section);
  return true;
}
/** Un clic sur un article d'une liste (à lire plus tard, historique, recherche). Le lecteur et le balado le notent eux-mêmes comme ouvert. */
function follow(event, article, section = null) {
  const here = openHere(article, section, event);
  if (here) event.preventDefault();
  if (!here || youtubeVideoID(article.link)) opened(article, section);
}
/** Lit un article ici ; on passe de l'un à l'autre parmi ceux de sa carte, ou de la liste d'où il vient. */
function readArticle(article, section = null, list = null) {
  const own = section && state.data.get(section.id)?.articles;
  openReader(article, { list: (list ?? (own ? shownArticles(section, own, general(), skipFor(section)) : [article])).filter(readable), images: section ? section.feed.showImages !== false : true, singleKeys: general().singleKeys !== false,
    on: { book: app.viewing ? null : Object.assign((a, send) => epubBook([a], send), { reader: epubBook.reader }), autoTranslate: (lang) => general().translateReader && !general().translateKeep.includes(lang), opened: (a) => opened(a, section), isSaved: (a) => Boolean(savedAs(a)), toggleSaved: app.viewing ? null : (a) => toggleSaved(a, section), inPodcast, togglePodcast: app.viewing ? null : (a) => togglePodcast(a, section), load: loadText, summarize: canAskClaude() } });
}
/** Claude peut-il servir ici : le profil a une clé (la sienne, dans Réglages → Résumé par courriel, ou la clé partagée). */
const canAskClaude = () => !app.viewing && Boolean(app.sharedKeys?.anthropicKey || state.config.digest?.anthropicKey);
/**
 * Couverture complète d'une nouvelle de L'essentiel, ou d'un sujet regroupé dans les fils de la page : ses articles par
 * média, et leur comparaison par Claude. Pour un sujet des fils, le serveur reprend ses articles dans les sections nommées.
 */
function storyDialog(article, s) {
  const topic = article.story ? null : coverage(article, s);
  if (!article.story && !topic) return;
  const body = topic ? { id: article.id, members: topic.refs } : { section: s.id, id: article.id };
  openStory(topic ? { ...article, story: topic, members: topic.members } : article, { link: articleLink, read: (a, list) => readArticle(a, null, list),
    compare: canAskClaude() ? () => api('/api/top/coverage', { method: 'POST', body, asViewed: false }) : null,
    podcast: canAskClaude() ? () => api('/api/podcast/story', { method: 'POST', body, asViewed: false }) : null });
}

// --- Journal des notifications ---
function noteUnseen(count = 0) {
  if (state.unseen === count) return;
  state.unseen = count;
  renderUserButton();
}
/** Ce que fait un toucher sur une notification du journal : l'article, sa carte, ou la page qu'elle annonce. */
function noticeAction(x) {
  if (x.article?.letter && typeof x.article.id === 'string') return () => openHere(x.article, section(x.section) ?? null, null);
  if (x.article && /^https?:\/\//i.test(x.article.link ?? '')) return () => { const from = section(x.section) ?? null; if (openHere(x.article, from, null)) { if (youtubeVideoID(x.article.link)) opened(x.article, from); } else { window.open(x.article.link, '_blank', 'noopener'); opened(x.article, from); } };
  if (/^https?:\/\//i.test(x.url ?? '')) return () => window.open(x.url, '_blank', 'noopener');
  return x.section && section(x.section)?.enabled ? () => goToCard(x.section) : null;
}
function noticesDialog() {
  if (hasOverlay() || app.viewing || app.display) return;
  openNotices({ open: noticeAction, settings: () => openSettings(app, { tab: 'notifications' }), seen: () => noteUnseen(0) });
}

/**
 * L'article d'une notification, réduit à ce qu'elle porte (voir lib/notify.js), avec des adresses web seulement ; null s'il ne
 * nomme pas une section de ce profil. L'adresse de la page (« #ouvrir=… ») peut venir d'un lien piégé : les identifiants des
 * sections sont tirés au hasard, un inconnu ne peut pas les deviner.
 */
function notifiedArticle(a, id) {
  const web = (x) => (typeof x === 'string' && /^https?:\/\//i.test(x) ? x : ''), words = (x, max) => (typeof x === 'string' ? x.slice(0, max) : '');
  if (!a || typeof a !== 'object' || typeof a.id !== 'string' || !a.id || !section(id)) return null;
  return { id: a.id.slice(0, 300), title: words(a.title, 500), link: web(a.link), source: words(a.source, 200), ...(Number.isFinite(a.date) ? { date: a.date } : {}),
    ...(typeof a.letter === 'string' && section(a.letter) ? { letter: a.letter } : {}),
    ...(web(a.audio) ? { audio: web(a.audio), image: web(a.image), ...(Number.isFinite(a.duration) ? { duration: a.duration } : {}) } : {}) };
}
/** Article ouvert par une notification : comme le ferait sa carte ; s'il doit s'ouvrir sur son site, on le propose (un lien ne s'ouvre que d'un geste). */
function openNotified({ article: asked, section: id, podcast }) {
  if (app.viewing || !state.config) return;
  if (podcast === true) return closeOverlays(), podcastDialog();   // un épisode de balado prêt
  if (!asked) return closeOverlays(), goToCard(id);   // une alerte, un match : sa carte
  const article = notifiedArticle(asked, id), from = section(id) ?? null;
  if (!article) return;
  if (article.letter) return closeOverlays(), openHere(article, from, null);   // une infolettre : dans le lecteur
  if (!article.link) return;
  closeOverlays();
  if (openHere(article, from, null)) { if (youtubeVideoID(article.link)) opened(article, from); } else showToast(article.title, 'Ouvrir', () => { window.open(article.link, '_blank', 'noopener'); opened(article, from); });
}
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'ouvrir') openNotified(e.data); });
/** Article demandé par l'adresse de la page (« #ouvrir=… », une notification touchée quand Lookout était fermé). */
function openAsked() {
  const asked = /^#ouvrir=(.+)$/.exec(location.hash)?.[1];
  if (!asked) return;
  history.replaceState(null, '', location.pathname + location.search);
  try { openNotified(JSON.parse(decodeURIComponent(asked))); } catch { /* adresse abîmée */ }
}

// --- Tout voir ---
/** Tous les articles de ces sections, dans une fenêtre. */
function browse(title, sections) {
  openBrowse({ title, sections, general: general(), ctx, read: readArticle, known: (s) => state.data.get(s.id)?.articles ?? [],
    load: async (s) => { const { articles } = await api(`/api/section/${encodeURIComponent(s.id)}?all=1`); noteRead(articles); return articles; } });
}
/** Les articles de toute la page affichée (L'essentiel n'ajoute rien à ce que les autres sections reçoivent). */
function browsePage() {
  if (hasOverlay() || app.display) return;
  const list = displayed().filter((s) => hasArticles(s) && s.kind !== 'top'), top = displayed().filter((s) => s.kind === 'top');
  if (list.length || top.length) browse(pages().length > 1 ? pageName(pages().find((p) => p.id === currentPage())) : t('Tous les articles'), list.length ? list : top);
}

// --- Historique de lecture ---
/** Les articles ouverts, les plus récents d'abord, avec une recherche. */
async function historyDialog() {
  if (hasOverlay()) return;
  let list;
  try { list = await api('/api/history'); } catch (error) { return showNotice(error.message); }
  if (hasOverlay()) return;   // une autre fenêtre s'est ouverte pendant la demande (H pressé deux fois, L…)
  openDialog((close) => {
    const STEP = 200;
    let limit = STEP;
    const body = h('div', { class: 'saved-list' }), input = h('input', { class: 'field search-input', type: 'search', placeholder: t('Rechercher dans l’historique'), 'aria-label': 'Rechercher dans l’historique', autocomplete: 'off', spellcheck: 'false', onInput: () => { limit = STEP; draw(); } });
    const day = (ms) => { const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 864e5); return days === 0 ? t("Aujourd'hui") : days === 1 ? t('Hier') : fmt.longDate(ms); };
    const change = async (payload) => { try { list = await api('/api/history', { method: 'POST', body: payload }); draw(); } catch (error) { showNotice(error.message); } };
    const draw = () => {
      const has = searcher(input.value), found = list.filter((a) => !has || has(`${a.title} ${a.source}`)), out = [];
      let current = null;
      for (const a of found.slice(0, limit)) {
        if (day(a.at) !== current) out.push(h('h4', { class: 'day-label' }, raw(current = day(a.at))));
        out.push(h('div', { class: 'saved-item' }, articleLink(a, h('span', { class: 'a-title' }, raw(a.title || a.link)), h('span', { class: 'a-meta' }, raw([a.source, fmt.time(a.at)].filter(Boolean).join(' · ')))),
        readable(a) && h('button', { class: 'icon-btn', 'data-act': 'read', title: 'Lire ici', 'aria-label': t('{0} : {1}', t('Lire ici'), a.title), onClick: () => readArticle(a) }, icon('reader')),
        h('button', { class: 'icon-btn', 'data-act': 'remove', title: 'Retirer de l’historique', 'aria-label': t('Retirer {0}', a.title), onClick: () => change({ remove: [a.id] }) }, icon('close'))));
      }
      if (found.length > limit) out.push(h('div', { class: 'line' }, h('small', { class: 'grow' }, t('{0} articles sur {1}', limit, found.length)), h('button', { class: 'btn small', onClick: () => { const at = limit; limit += STEP; draw(); body.querySelectorAll('.saved-item')[at]?.querySelector('a').focus(); } }, 'Afficher la suite')));
      redrawList(body, out.length ? out : [h('p', {}, list.length ? 'Rien ne contient ces mots.' : general().keepHistory === false ? 'L’historique est désactivé (Réglages → Lecture et filtres).' : 'Les articles que vous ouvrez apparaîtront ici.')], () => input);
    };
    draw();
    return [h('h3', {}, 'Historique de lecture'), input, body, h('div', { class: 'actions' },
      list.length > 0 && h('button', { class: 'btn', onClick: async () => { if (await confirmDialog('Effacer l’historique ?', 'La liste des articles ouverts sera vidée. Les articles restent marqués comme lus.', 'Effacer')) change({ clear: true }); } }, 'Tout effacer'),
      h('button', { class: 'btn primary', onClick: close }, 'Fermer'))];
  }, { cls: 'dialog wide' });
}

// --- Masquer une source ou un mot, depuis un article ---
function muteSource(article, section) {
  const source = section.feed.sources.find((x) => x.enabled && x.name === article.source);
  if (source) withUndo(t('Source masquée : {0}', source.name), () => { section.feed.sources.find((x) => x.id === source.id).enabled = false; });
}
function muteWord() {
  openDialog((close) => {
    const input = h('input', { class: 'field', placeholder: t('ex. horoscope'), 'aria-label': 'Mot à masquer', maxlength: '60', autofocus: true });
    return h('form', { style: { display: 'contents' }, novalidate: true, onSubmit: (e) => {
      e.preventDefault();
      const word = input.value.replaceAll(',', ' ').trim();
      if (!word) return input.focus();
      close();
      withUndo(t('Articles masqués : « {0} »', word), () => { general().muteKeywords = [general().muteKeywords, word].filter((x) => x.trim()).join(', '); });
    } }, h('h3', {}, 'Masquer les articles qui contiennent…'), h('p', {}, 'Dans toutes vos sections. La liste des mots masqués est dans Réglages → Lecture et filtres.'), input,
    h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onClick: close }, 'Annuler'), h('button', { class: 'btn primary', type: 'submit' }, 'Masquer')));
  });
}

// --- Au clavier : d'un article à l'autre ---
/** Va à l'article suivant (ou précédent) de la page. Sans article courant : au premier visible à l'écran. */
function stepArticle(delta) {
  const links = [...document.querySelectorAll('#grid .article-row .row-link')], at = links.indexOf(document.activeElement);
  const top = $('topbar').offsetHeight, next = at >= 0 ? links[at + delta] : links.find((a) => a.getBoundingClientRect().top >= top) ?? links[0];
  if (!next) return;
  tabbing = true;   // on se déplace au clavier : les flèches ne changent plus de page sous nous
  next.focus({ preventScroll: true });
  next.closest('.article-row').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
/** L'article qui a le focus, et sa section. */
function focusedArticle() {
  const row = document.activeElement?.closest?.('.article-row'), s = row && section(row.closest('.card')?.dataset.id);
  const article = s && state.data.get(s.id)?.articles?.find((a) => a.id === row.dataset.article);
  return article ? { article, section: s } : null;
}

// --- Abonnements YouTube tenus à jour d'après le compte Google relié ---
/** Au chargement : annonce le résultat d'une connexion à Google, puis resynchronise les sections qui datent de plus d'un jour. */
async function googleFollowUp() {
  const query = new URLSearchParams(location.search), outcome = query.get('google');
  if (outcome) {
    query.delete('google');
    history.replaceState(null, '', `${location.pathname}${query.size ? `?${query}` : ''}`);
    showNotice(t(outcome === 'ok' ? 'Compte Google relié : vos abonnements YouTube sont importés.'
      : outcome === 'refuse' ? "Connexion à Google annulée : rien n'a été modifié." : 'La connexion à Google a échoué. Réessayez depuis les réglages de la section.'));
  }
  const stale = state.config.sections.filter((s) => s.kind === 'feed' && s.feed.youtubeSync && Date.now() - (s.feed.youtubeSyncedAt || 0) > 24 * 3600e3);
  for (const s of stale) {
    try {
      await saveNow();
      const done = await api('/api/youtube/sync', { method: 'POST', body: { section: s.id } });
      reconcile(done.config);   // réunit sans remplacer les objets : une fenêtre de réglages ouverte reste liée à ceux de la page
    } catch { /* compte délié ou Google injoignable : la liste actuelle reste en place, l'erreur est visible dans les réglages */ }
  }
}

// --- Recherche dans les articles ---
// Cherche dans les articles de toutes les sections (toutes pages confondues) et dans « À lire plus tard ».
// Les sections des autres pages sont demandées au serveur à l'ouverture ; il les sert depuis son cache.
function searchDialog() {
  if (hasOverlay()) return;
  const calendars = state.config.sections.filter((s) => s.enabled && s.kind === 'calendar');
  const feeds = state.config.sections.filter((s) => s.enabled && articleSection(s));
  for (const s of [...feeds, ...calendars]) if (!state.data.has(s.id) && !state.loading.has(s.id)) loadSection(s.id);
  let timer = null, past = [];   // `past` : l'historique de lecture, cherché lui aussi
  const ready = app.viewing || general().keepHistory === false ? Promise.resolve([]) : api('/api/history').catch(() => []);
  openDialog((close) => {
    // Recherche web : Entrée ouvre le moteur du profil ; « !yt chats » cherche sur YouTube (voir webSearch).
    const onWeb = () => (general().webSearch !== false && !app.display ? webSearch(input.value, general(), getLang()) : null);
    const goWeb = (web) => { window.open(web.url, '_blank', 'noopener'); close(); };
    const asked = general().webSearch !== false && !app.display ? 'Rechercher dans les articles ou sur le web' : 'Rechercher dans les articles';
    const input = h('input', { class: 'field search-input', type: 'search', placeholder: t(asked), 'aria-label': asked, autofocus: true,
      enterkeyhint: 'search', autocomplete: 'off', spellcheck: 'false', onInput: () => draw(),
      onKeydown: (e) => {
        if (e.key !== 'Enter' || e.isComposing) return;
        // Une question (finie par « ? ») va à Claude ; le reste, au web.
        if (askable() && /\?\s*$/.test(input.value)) { e.preventDefault(); askLookout(); return; }
        const web = onWeb();
        if (web) { e.preventDefault(); goWeb(web); }
      } });
    const results = h('div', { class: 'saved-list search-results' }), status = h('p', { class: 'a-meta' }), hays = new WeakMap();   // texte de chaque article, préparé une seule fois
    // Demander à Lookout : Claude répond à partir des articles de vos fils, avec ses sources numérotées.
    const answer = h('div', { class: 'ask-answer', hidden: true, 'aria-live': 'polite' });
    let asking = false;
    const askable = () => canAskClaude() && !app.display && input.value.trim().split(/\s+/).filter((w) => w.length > 1).length >= 2;
    const askLookout = async () => {
      const question = input.value.trim();
      if (asking || !question) return;
      asking = true;
      answer.hidden = false;
      answer.replaceChildren(h('p', { class: 'ask-question' }, raw(question)), h('p', { class: 'a-meta' }, h('span', { class: 'spinner' }), ' ', t('Claude lit vos articles…')));
      try {
        const reply = await api('/api/ask', { method: 'POST', body: { question } });
        if (!answer.isConnected) return;
        const cite = (n) => { const x = reply.sources.find((src) => src.n === n); return x ? h('a', { class: 'ask-cite', href: x.link, target: '_blank', rel: 'noopener noreferrer', title: raw(x.title) }, raw(String(n))) : null; };
        const text = String(reply.text).split(/(\[\d+\])/).map((part) => { const m = /^\[(\d+)\]$/.exec(part); return m ? cite(Number(m[1])) : part ? raw(part) : null; }).filter(Boolean);
        answer.replaceChildren(h('p', { class: 'ask-question' }, raw(question)), h('p', { class: 'ask-text' }, ...text),
          reply.sources.length ? h('ol', { class: 'ask-sources' }, ...reply.sources.map((x) => h('li', {}, h('a', { href: x.link, target: '_blank', rel: 'noopener noreferrer', onClick: (e) => follow(e, { id: x.id, link: x.link, title: x.title, source: x.source }) }, raw(x.title)), x.source && h('span', { class: 'a-meta' }, ' · ', raw(x.source))))) : null,
          h('p', { class: 'a-meta' }, reply.considered ? tn(reply.considered, 'Réponse de Claude, d’après {0} article de vos fils.', 'Réponse de Claude, d’après {0} articles de vos fils.') : t('Réponse de Lookout, sans appel à Claude.')));
      } catch (error) {
        if (answer.isConnected) answer.replaceChildren(h('p', { class: 'ask-question' }, raw(question)), h('p', { class: 'form-note error' }, icon('warning'), ' ', raw(error.message)));
      } finally { asking = false; }
    };
    const draw = () => {
      const web = onWeb(), has = web?.bang ? null : searcher(input.value);   // un raccourci « !yt » ne cherche que sur le web
      const found = new Map();
      if (has) {
        const match = (a) => { let hay = hays.get(a); if (hay === undefined) hays.set(a, hay = fold(`${a.title} ${a.summary ?? ''} ${a.original?.title ?? ''} ${a.original?.summary ?? ''} ${a.source ?? ''}`)); return has.folded(hay); };
        for (const s of feeds) {
          const keep = articleFilter({ ...s.feed, maxAgeHours: 0 }, general());   // les mots masqués le restent ; l'âge ne compte pas
          for (const a of state.data.get(s.id)?.articles ?? []) if (keep(a) && match(a) && !found.has(a.link ?? a.id)) found.set(a.link ?? a.id, { ...a, where: t(s.title), section: s });
        }
        for (const a of state.saved) if (match(a) && !found.has(a.link)) found.set(a.link, { ...a, where: t('À lire plus tard') });
        for (const a of past) if (match(a) && !found.has(a.link)) found.set(a.link, { ...a, where: t('Historique') });
        // Événements des agendas : cherchés dans le titre et le lieu.
        for (const s of calendars) {
          for (const e of state.data.get(s.id)?.events ?? []) {
            if (has(`${e.title} ${e.location ?? ''} ${e.calendar ?? ''} ${e.description ?? ''}`)) found.set(`e:${s.id}:${e.start}:${e.title}`, { title: e.title || t('(sans titre)'), link: null, date: e.start, event: e, where: t(s.title) });
          }
        }
      }
      const list = [...found.values()].sort((a, b) => (b.date ?? 0) - (a.date ?? 0)).slice(0, 60);
      const terms = web?.bang ? input.value.trim().split(/\s+/).filter((w) => w.toLowerCase() !== `!${web.bang}`).join(' ') : '';
      const webRow = web && h('a', { class: 'saved-item search-item search-web', href: web.url, target: '_blank', rel: 'noopener noreferrer', onClick: (e) => { e.preventDefault(); goWeb(web); } },
        h('span', { class: 'a-title' }, icon('search'), ' ', raw(!web.bang ? t('Chercher « {0} » sur le web', input.value.trim()) : terms ? t('{0} : « {1} »', t(web.name), terms) : t('Ouvrir {0}', t(web.name)))),
        h('span', { class: 'a-meta' }, raw(web.bang ? t('Entrée : ouvrir {0}', t(web.name)) : t('Entrée : chercher avec {0}', t(web.name)))));
      // Un rendez-vous et une infolettre s'ouvrent dans une fenêtre de Lookout ; un article, sur son site ou dans le lecteur.
      const askRow = askable() && !web?.bang && h('button', { class: 'saved-item search-item search-web search-ask', type: 'button', onClick: askLookout },
        h('span', { class: 'a-title' }, sfIcon('bolt.fill'), ' ', raw(t('Demander à Lookout : « {0} »', input.value.trim()))),
        h('span', { class: 'a-meta' }, t('Claude répond à partir de vos articles, avec ses sources. Une question finie par « ? » : Entrée la pose.')));
      results.replaceChildren(...(askRow ? [askRow] : []), ...(webRow ? [webRow] : []), ...list.map((a) => h(a.event || a.letter ? 'button' : a.link ? 'a' : 'div', { class: 'saved-item search-item', href: a.letter ? null : a.link, ...(a.link && !a.letter ? { target: '_blank', rel: 'noopener noreferrer' } : {}), 'aria-haspopup': a.event || a.letter ? 'dialog' : null,
        onClick: (e) => {
          if (a.event) openEvent(a.event); else if (a.link || a.letter) follow(e, a, a.section);
        }, onAuxclick: (e) => { if (e.button === 1 && !a.event && a.link) setTimeout(() => opened(a, a.section)); } },
      h('span', { class: 'a-title' }, raw(a.title)), h('span', { class: 'a-meta' }, raw((a.event
        ? [a.where, a.event.allDay ? fmt.date(a.date, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : fmt.dayTime(a.date), a.event.location]
        : [a.where, a.source !== a.where && a.source, a.date && fmt.ago(a.date)]).filter(Boolean).join(' · '))))));
      const pendingCount = [...feeds, ...calendars].filter((s) => state.loading.has(s.id)).length;
      status.textContent = web?.bang ? t('Raccourci « !{0} » : la recherche se fait sur {1}.', web.bang, t(web.name))
        : !has ? [t('Tapez un ou plusieurs mots. La recherche couvre les articles de toutes vos pages, vos agendas et « À lire plus tard ».'), general().webSearch !== false && !app.display && t('Entrée cherche sur le web ; « !yt », « !w » ou « !gm » devant les mots cherchent sur YouTube, Wikipédia ou Google Maps.')].filter(Boolean).join(' ')
        : pendingCount ? tn(list.length, '{0} résultat — chargement des autres sections…', '{0} résultats — chargement des autres sections…')
        : list.length ? tn(list.length, '{0} résultat', '{0} résultats') : askRow ? t('Aucun article ne contient tous ces mots, mais Lookout peut y répondre.') : t('Rien ne contient ces mots.');
      // Tant que des sections arrivent, les résultats se complètent d'eux-mêmes.
      clearTimeout(timer);
      if (pendingCount) timer = setTimeout(draw, 600);
    };
    draw();
    ready.then((list) => { past = list; if (input.isConnected && input.value) draw(); });
    return [input, status, answer, results, h('div', { class: 'actions' }, h('button', { class: 'btn primary', onClick: close }, 'Fermer'))];
  }, { cls: 'dialog wide', label: 'Rechercher dans les articles', onClose: () => clearTimeout(timer) });
}

// --- Mode affichage (écran mural, télé) ---
// Plein écran, sans boutons, avec l'heure ; les pages défilent et l'écran reste allumé. L'adresse garde
// « ?affichage=1 » : une tablette murale peut l'enregistrer en signet et y revenir après un redémarrage.
let displayTimer = null, displaySeconds = null, clockTimer = null, wakeLock = null, exitTimer = null, wentFullscreen = false;
const setDisplayParam = (on) => {
  const query = new URLSearchParams(location.search);
  if (on) query.set('affichage', '1'); else query.delete('affichage');
  history.replaceState(null, '', `${location.pathname}${query.size ? `?${query}` : ''}`);
};
async function keepAwake() {
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* refusé ou non pris en charge : l'écran suivra ses réglages */ }
}
function tickClock() {
  $('clock').textContent = fmt.time(Date.now());
}
function scheduleDisplay() {
  const seconds = app.display && state.config ? Number(general().displaySeconds) || 0 : 0;
  if (seconds === displaySeconds) return;   // rien n'a changé : la minuterie en cours continue
  clearInterval(displayTimer);
  displaySeconds = seconds;
  if (!seconds) return;
  displayTimer = setInterval(() => {
    const list = pages();
    if (list.length < 2 || hasOverlay()) return;
    showPage(list[(list.findIndex((p) => p.id === currentPage()) + 1) % list.length].id);
  }, seconds * 1000);
}
function startDisplay({ fullscreen = true } = {}) {
  if (app.display) return;
  app.display = true;
  state.editing = false;
  document.body.classList.add('display');
  setDisplayParam(true);
  // Le plein écran exige un geste de l'utilisateur : au chargement direct de l'adresse, on s'en passe.
  if (fullscreen) document.documentElement.requestFullscreen?.().then(() => { wentFullscreen = true; }).catch(() => {});
  keepAwake();
  $('clock').hidden = false;
  tickClock();
  clockTimer = setInterval(tickClock, 5000);
  scheduleDisplay();
  if (state.config) renderAll();
}
function stopDisplay() {
  if (!app.display) return;
  app.display = false;
  document.body.classList.remove('display');
  setDisplayParam(false);
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  wakeLock?.release?.().catch(() => {});
  wakeLock = null;
  wentFullscreen = false;
  scheduleDisplay();
  clearInterval(clockTimer);
  $('clock').hidden = true;
  $('display-exit').hidden = true;
  renderAll();
}
// Un mouvement de souris ou un toucher fait apparaître « Quitter » quelques secondes.
for (const type of ['pointermove', 'pointerdown']) document.addEventListener(type, () => {
  if (!app.display) return;
  $('display-exit').hidden = false;
  clearTimeout(exitTimer);
  exitTimer = setTimeout(() => { $('display-exit').hidden = true; }, 4000);
});
// Sortir du plein écran (touche Échap) quitte aussi le mode affichage.
document.addEventListener('fullscreenchange', () => { if (app.display && wentFullscreen && !document.fullscreenElement) stopDisplay(); });
// L'écran peut relâcher le maintien en éveil quand l'onglet passe en arrière-plan : on le redemande au retour.
document.addEventListener('visibilitychange', () => { if (app.display && !document.hidden) keepAwake(); });

// --- Lecture des articles ---
// Chaque article reçu dit s'il est lu. Un geste fait ici l'emporte sur ce drapeau tant que le serveur ne l'a pas reçu, et
// quelques secondes encore : une section demandée juste avant peut arriver avec l'ancien état.
// Un article porte deux noms, son identifiant et son adresse (`key`) : l'un ou l'autre suffit à le savoir lu. C'est ce qui
// le rend lu partout à la fois quand deux fils le donnent.
// Une nouvelle de « L'essentiel » en réunit plusieurs (`members`) : en lire un suffit.
const isReadIn = (set, article) => set.has(article.id) || (article.key !== undefined && set.has(article.key)) || Boolean(article.members?.some((m) => isReadIn(set, m)));
/** Identifiants à noter pour marquer un article comme lu : le sien, ou ceux de tous les articles de la nouvelle. */
const idsOf = (article) => (article.members ? article.members.map((m) => m.id) : [article.id]);
let nameMemo = { version: -1 };
/** Noms sous lesquels noter un article. Pour le rendre non lu, il faut aussi ceux que d'autres fils lui donnent. */
function namesOf(ids, read) {
  if (nameMemo.version !== dataVersion) {
    nameMemo = { version: dataVersion, keys: new Map(), twins: new Map() };
    for (const payload of state.data.values()) for (const a of (payload.articles ?? []).flatMap((x) => (x.members ? [x, ...x.members] : [x]))) if (a.key) {
      nameMemo.keys.set(a.id, a.key);
      if (!nameMemo.twins.has(a.key)) nameMemo.twins.set(a.key, new Set());
      nameMemo.twins.get(a.key).add(a.id);
    }
  }
  const out = new Set(ids);
  for (const id of ids) {
    const key = nameMemo.keys.get(id);
    if (key === undefined) continue;
    out.add(key);
    if (!read) for (const twin of nameMemo.twins.get(key)) out.add(twin);
  }
  return out;
}
const readQueue = new Map();    // id -> lu ou non : gestes pas encore reçus par le serveur
const readSent = new Map();     // id -> moment où le serveur l'a reçu
let readBusy = false, readRetry = null;
// Ces gestes restent aussi sur cet appareil : ceux que le serveur n'a pas reçus repartent à la prochaine ouverture, les autres
// complètent la copie hors connexion, qui date d'avant eux.
const READS = 'lookout.lus', READS_MAX = 2000, READS_MS = 3 * 24 * 3600e3;
const readLog = new Map();      // id -> [lu, moment, reçu par le serveur]
function storeReads() {
  // Ceux d'un autre onglet, gardés sur l'appareil, ne sont pas effacés : pour un même article, le geste le plus récent reste.
  const all = new Map(storedOf(READS, 'log').filter(([id, entry]) => Array.isArray(entry) && (!readLog.has(id) || readLog.get(id)[1] < entry[1])));
  for (const [id, entry] of readLog) if (!all.has(id)) all.set(id, entry);
  const kept = [...all].filter(([, [, at, received]]) => !received || (Date.now() - at < READS_MS && copyHere(general()))).sort(([, a], [, b]) => a[1] - b[1]).slice(-READS_MAX);
  try { if (kept.length) localStorage.setItem(READS, JSON.stringify({ user: app.user.id, log: kept })); else localStorage.removeItem(READS); } catch { /* stockage indisponible */ }
}
let readsTaken = false, fromDevice = false;   // `fromDevice` : les articles montrés viennent d'une copie, plus ancienne que ce qu'on a fait ici
/** Reprend les gestes de lecture de cet appareil ; ceux que le serveur n'a pas reçus repartiront. `all` : ceux qu'il a reçus aussi (une copie est plus ancienne qu'eux). */
function takeReads(all) {
  let kept = null;
  if (!readsTaken) try { kept = JSON.parse(remembered(READS)); } catch { /* illisible */ }
  readsTaken = true;
  if (kept?.user === app.user.id && Array.isArray(kept.log)) for (const [id, entry] of kept.log) if (!readLog.has(id)) { readLog.set(id, entry); if (!entry[2]) readQueue.set(id, entry[0]); }
  for (const [id, [read, , received]] of readLog) if (all || !received) { if (read) state.readIDs.add(id); else state.readIDs.delete(id); }
}
function pendingRead(id) {
  if (readQueue.has(id)) return true;
  const sent = readSent.get(id);
  if (sent && Date.now() - sent > 8000) readSent.delete(id);
  return readSent.has(id);
}
function noteRead(articles) {
  for (const a of (articles ?? []).flatMap((x) => (x.members ? [x, ...x.members] : [x]))) {
    if (typeof a.read !== 'boolean' || pendingRead(a.id)) continue;
    const known = (offlineSince !== null || fromDevice) && readLog.get(a.id);   // une copie : plus ancienne que ce qu'on a fait ici
    if (known ? known[0] : a.read) state.readIDs.add(a.id);
    else { state.readIDs.delete(a.id); if (a.key && !pendingRead(a.key)) state.readIDs.delete(a.key); }
  }
}
async function flushRead(leaving = false) {
  if (!readQueue.size || (readBusy && !leaving)) return;
  clearTimeout(readRetry);
  const batch = [...readQueue].slice(0, 1200);
  readBusy = true;
  let failed = false;
  try {
    await api('/api/read', { method: 'POST', keepalive: true, body: { add: batch.filter(([, read]) => read).map(([id]) => id), remove: batch.filter(([, read]) => !read).map(([id]) => id) } });
    for (const [id, read] of batch) {
      if (readQueue.get(id) === read) readQueue.delete(id);
      readSent.set(id, Date.now());
      if (readLog.get(id)?.[0] === read) readLog.get(id)[2] = true;
    }
    storeReads();
  } catch (error) {
    failed = true;
    if (error.offline || error.status >= 500) readRetry = setTimeout(() => flushRead(), 10e3);
    else { for (const [id] of batch) { readQueue.delete(id); readLog.delete(id); } storeReads(); }   // refusé : le répéter ne servirait à rien
  } finally { readBusy = false; }
  if (readQueue.size && !failed) flushRead(leaving);
}
/** Les articles lus depuis l'arrivée des données passent derrière les autres (« non lus d'abord »). */
function rerank() {
  for (const s of visible()) if (readAtLoad.has(s.id)) readAtLoad.set(s.id, new Set(state.readIDs));
}
/** Un article vient d'être lu, gardé ou marqué : la fenêtre « Tout voir » le montre aussi. */
const articlesChanged = () => document.dispatchEvent(new CustomEvent('lookout:articles'));
function setRead(ids, read, advance = false) {
  if (app.viewing) return;   // on ne marque rien comme lu à la place de quelqu'un d'autre
  for (const id of namesOf(ids, read)) {
    if (read) state.readIDs.add(id); else state.readIDs.delete(id);
    readQueue.set(id, read);
    readLog.delete(id);   // remis en dernier
    readLog.set(id, [read, Date.now(), false]);
  }
  storeReads();
  flushRead();
  articlesChanged();
  // « Tout marquer comme lu » : on a fini ces articles, les cartes passent tout de suite aux non lus suivants.
  if (advance) rerank();
  for (const s of visible()) if (state.data.get(s.id)?.articles) renderCard(s.id);
  updateReadAll();
  updatePageCounts();
}
// --- Nouveautés depuis la dernière visite ---
// Un article est « nouveau » si Lookout l'a reçu après votre départ précédent de sa page, sur cet appareil : chaque page a
// son repère (public/visits.js). C'est le moment où l'article est arrivé qui compte (`seen`), pas sa date de publication :
// un article paru juste avant votre départ mais arrivé après n'a pas pu être vu.
const MARKS = 'lookout.reperes';
// Une version précédente gardait un seul repère pour tout l'appareil : il sert de point de départ à chaque page.
let marks = readMarks(remembered(MARKS), { newSince: remembered('lookout.newSince'), leftAt: remembered('lookout.leftAt'), page: state.page });
let shownPage = null;   // la page dont la visite est en cours sur cet appareil
/** Arrivé depuis le départ précédent de la page de sa section (la page affichée, à défaut). */
function arrivedSince(article, s) {
  const page = s?.page ?? shownPage, since = page ? sinceFor(marks, page, Date.now(), page === shownPage && !document.hidden) : marks.base;
  return (article.seen ?? article.date ?? 0) > since;
}
/** Relit les repères avant d'écrire : un autre onglet ouvert sur Lookout a pu noter ses propres pages. */
function saveMarks(change) {
  const stored = remembered(MARKS);
  if (stored) marks = readMarks(stored, {}, Date.now());
  const result = change(marks);
  if (state.config && !app.viewing) prune(marks, pages().map((p) => p.id));   // les pages d'un autre profil ne sont pas les vôtres
  remember(MARKS, JSON.stringify(marks));
  return result;
}
/**
 * Suit la page affichée, juste avant de la dessiner : celle qu'on quitte garde l'heure du départ, celle où l'on arrive avance
 * son repère si on l'avait quittée depuis dix minutes. Le tableau de quelqu'un d'autre ne touche pas à vos repères.
 */
function followPage() {
  if (!state.config) return;
  const page = app.viewing ? null : currentPage(), before = shownPage;
  if (page === before) return;
  shownPage = page;
  const now = Date.now();
  saveMarks((m) => { if (before) leave(m, before, now); if (page) arrive(m, page, now); });
  // L'onglet de la page quittée suit son repère dix minutes plus tard.
  if (before) setTimeout(updatePageCounts, AWAY + 1000);
}
window.addEventListener('pagehide', () => { if (shownPage) saveMarks((m) => leave(m, shownPage, Date.now())); });
document.addEventListener('visibilitychange', () => {
  if (!shownPage) return;
  if (document.hidden) saveMarks((m) => leave(m, shownPage, Date.now()));
  else if (saveMarks((m) => arrive(m, shownPage, Date.now())) && state.config) { rerank(); renderAll(); }
  else updatePageCounts();   // les autres pages ont pu passer leurs dix minutes pendant l'absence
});

// --- Une même nouvelle n'apparaît qu'une fois par page ---
// Une nouvelle reprise par plusieurs fils (à la une, international, politique…) reste dans la première section qui
// l'affiche, dans l'ordre de la page ; les suivantes montrent à la place l'article suivant de leur liste.
// --- Sujets regroupés ---
// Les articles de la page affichée qui parlent du même événement (sources différentes, titres proches) forment un
// sujet : un seul est affiché, et il nomme les autres sources. Le calcul est repris quand les données changent.
// Les sujets se regroupent page par page : le compteur d'un onglet doit donner le même résultat que la page une fois ouverte.
const topicMemos = new Map();   // id de page -> { version, stamp, topics, members }
let dataVersion = 0;            // avance dès que des articles arrivent ou que les réglages changent
function dataChanged() { dataVersion++; }
function topics(page = currentPage()) {
  const known = topicMemos.get(page);
  if (known?.version === dataVersion) return known;
  const g = general(), sections = g.groupTopics && g.dedupeArticles ? onPage(page).filter((s) => (s.kind === 'feed' && !s.feed.youtube) || s.kind === 'api') : [];
  const loaded = sections.map((s) => [s, state.data.get(s.id)?.articles]).filter(([, articles]) => articles);
  // Le calcul n'est repris que si un article est arrivé, parti, ou si un filtre a changé.
  const stamp = `${loaded.map(([s, articles]) => `${s.id}:${articles.map((a) => a.id)}:${s.feed.includeKeywords}|${s.feed.excludeKeywords}|${s.feed.maxAgeHours}`).join('~')}${g.muteKeywords}`;
  if (known?.stamp === stamp) { known.version = dataVersion; return known; }
  // Les épisodes d'une émission ont des titres qui se ressemblent sans parler de la même chose.
  const all = loaded.flatMap(([s, articles]) => articles.filter(articleFilter(s.feed, g)).filter((a) => !a.audio).map((a) => ({ ...a, section: s })));
  const map = topicClusters(all), members = new Map();
  for (const a of all) { const topic = map.get(a.id); if (topic != null) { if (!members.has(topic)) members.set(topic, []); members.get(topic).push(a); } }
  const memo = { version: dataVersion, stamp, topics: map, members };
  topicMemos.set(page, memo);
  return memo;
}
setTopicProvider((section) => { const { topics: map } = topics(section.page); return map.size ? (a) => map.get(a.id) ?? null : null; });
// Nombre de médias qui parlent de la même chose sur la page : « les plus couvertes d'abord ».
setCoverageProvider((section) => {
  const memo = topics(section.page);
  memo.coverage ??= new Map([...memo.members].map(([topic, list]) => [topic, outletsOf(list)]));
  return (a) => memo.coverage.get(memo.topics.get(a.id)) ?? 1;
});
/** Ce qui identifie une nouvelle pour l'écarter ailleurs : son adresse, son titre, et son sujet quand il est regroupé. */
function keysOf(article, page = currentPage()) {
  const map = topics(page).topics, keys = articleKeys(article);
  for (const a of article.members ?? [article]) {
    const topic = map.get(a.id);
    if (topic != null) keys.push(`s:${page}:${topic}`);   // les sujets sont regroupés page par page : le même numéro ailleurs est un autre sujet
    if (a.key) keys.push(`k:${a.key}`);
  }
  return keys;
}
/** Autres sources qui couvrent le même sujet : une par source, la plus récente, quatre au plus. */
function related(article) {
  if (article.others) return article.others.slice(0, 4);
  const { topics: map, members } = topics(), topic = map.get(article.id);
  if (topic == null) return [];
  const bySource = new Map();
  for (const a of members.get(topic).sort((x, y) => (y.date ?? 0) - (x.date ?? 0))) {
    if (a.link && a.link !== article.link && a.source && a.source !== article.source && !bySource.has(a.source)) bySource.set(a.source, a);
  }
  return [...bySource.values()].slice(0, 4);
}
/**
 * Le sujet d'un article de fil quand au moins deux médias de la page en parlent (toutes ses sections de fils, en français
 * comme en anglais) : { outlets, articles, first, members, refs }. Nul ailleurs, et dans L'essentiel qui a les siens.
 */
function coverage(article, section) {
  if (article.story || !section || section.kind === 'top') return null;
  const memo = topics(section.page), topic = memo.topics.get(article.id);
  if (topic == null) return null;
  memo.stories ??= new Map();
  if (!memo.stories.has(topic)) {
    const list = memo.members.get(topic), outlets = outletsOf(list), dates = list.map((a) => a.date).filter(Boolean);
    memo.stories.set(topic, outlets < 2 ? null : { outlets, articles: list.length, first: dates.length ? Math.min(...dates) : null,
      members: list.map(({ section: _, ...a }) => a), refs: list.map((a) => ({ section: a.section.id, id: a.id })) });
  }
  return memo.stories.get(topic);
}

// Une nouvelle, une section (placeStories) : parmi toutes les sections d'articles, de toutes les pages, dont on a les données et qui
// s'affichent en ce moment (une carte qui n'est pas là laisse ce qu'elle aurait montré aux autres). Celles d'une autre page dont
// les données ne sont pas encore arrivées ne comptent pas : on ne peut écarter que ce qu'on connaît.
const placeable = () => pages().flatMap((p) => onPage(p.id)).filter((s) => articleSection(s) && shownNow(s) && state.data.get(s.id)?.articles);
let placed = null;   // { version, homeOf } : la place de chaque nouvelle, calculée une fois par dessin
function placement() {
  if (placed?.version === dataVersion) return placed.homeOf;
  const g = general();
  const homeOf = placeStories(placeable(), { articlesOf: (s) => state.data.get(s.id).articles.filter(articleFilter(s.feed, g)),
    shownOf: (s, skip) => shownArticles(s, state.data.get(s.id).articles, g, skip), keysOf: (a, s) => keysOf(a, s.page) });
  placed = { version: dataVersion, homeOf };
  queueMicrotask(() => { placed = null; });
  return homeOf;
}
/** Filtre pour une section : vrai pour un article dont la nouvelle est chez elle dans une autre section, de cette page ou d'une autre. Nul si l'option est coupée. */
function skipFor(section) {
  if (!general().dedupeArticles || section.kind === 'top') return null;   // L'essentiel garde son classement
  const homeOf = placement();
  return (a) => { const home = homeOf(a); return home !== null && home !== section.id; };
}

// Clés des articles qu'une section afficherait sans le tri des doublons (mémorisées tant que ses données et ses filtres ne changent pas).
const keyIndex = new Map();   // id de section -> { articles, stamp, keys }
function sectionKeys(s) {
  const articles = state.data.get(s.id)?.articles;
  if (!articles) return null;
  const stamp = `${s.feed.includeKeywords}|${s.feed.excludeKeywords}|${s.feed.maxAgeHours}|${general().muteKeywords}`, known = keyIndex.get(s.id);
  if (known?.articles === articles && known.stamp === stamp && known.topics === topics(s.page)) return known.keys;
  const keys = new Set(articles.filter(articleFilter(s.feed, general())).flatMap((a) => keysOf(a, s.page)));
  keyIndex.set(s.id, { articles, stamp, keys, topics: topics(s.page) });
  return keys;
}
/** Titres des autres sections, de cette page ou d'une autre (nommée alors entre parenthèses), qui reçoivent la même nouvelle et ne l'affichent donc pas. */
function alsoIn(article, section) {
  if (!general().dedupeArticles || section.kind === 'top') return [];
  const keys = keysOf(article, section.page);
  if (!keys.length) return [];
  const several = pages().length > 1, receives = (s) => { const theirs = sectionKeys(s); return theirs && keys.some((key) => theirs.has(key)); };
  return pages().flatMap((p) => onPage(p.id).filter((s) => s.id !== section.id && articleSection(s) && shownNow(s) && receives(s))
    .map((s) => (several && p.id !== section.page ? `${t(s.title)} (${pageName(p)})` : t(s.title))));
}

/** Ajoute un rendez-vous ; un bandeau permet de l'enlever, si le calendrier le permet. */
function addEvent(s, day) {
  const reload = () => { loadSection(s.id); renderCard(s.id); };
  openNewEvent(s, day, (title, undo) => {
    reload();
    if (undo) showToast(t('Ajouté : {0}', title), undoLabel(), () => undo().then(reload).catch((error) => showNotice(error.message))); else showNotice(t('Ajouté : {0}', title));
  });
}

// --- Home Assistant : actionner une entité depuis sa carte ---
const gestures = new Map(), afterGesture = new Map();   // id de section -> gestes faits (une lecture partie avant ne compte plus), relectures prévues
async function callEntity(s, entity, command = null, value = null) {
  const count = () => gestures.set(s.id, (gestures.get(s.id) ?? 0) + 1);
  count();
  try {
    const payload = await api('/api/hass/call', { method: 'POST', body: { section: s.id, entity, command, value } });
    state.data.set(s.id, payload);
    dataChanged();
    // Un store, un aspirateur, un thermostat mettent quelques secondes à changer d'état.
    for (const timer of afterGesture.get(s.id) ?? []) clearTimeout(timer);
    afterGesture.set(s.id, [2000, 6000, 12000].map((ms) => setTimeout(() => { if (!document.hidden && section(s.id)) loadSection(s.id, false, { silent: true }); }, ms)));
  } catch (error) { showNotice(error.message); }
  count();
  renderCard(s.id);
  syncShown();
}

// --- Nouveaux et non lus d'abord ---
setRankProvider((s) => {
  if (!general().unreadFirst) return null;
  const read = readAtLoad.get(s.id) ?? state.readIDs;
  return (a) => (isReadIn(read, a) ? 2 : arrivedSince(a, s) ? 0 : 1);
});

const ctx = { get general() { return general(); }, get browse() { return app.display ? null : (s) => browse(t(s.title), [s]); }, skipFor, alsoIn, related, coverage, get viewing() { return Boolean(app.viewing); }, get openRadar() { return app.display ? null : openRadar; }, get openBulletin() { return app.display ? null : openBulletin; }, get redraw() { return app.display ? null : renderCard; }, get openPicture() { return app.display ? null : openPicture; }, get openEvent() { return app.display ? null : openEvent; }, get openMonth() { return app.display ? null : openMonth; }, get addEvent() { return app.display || app.viewing ? null : addEvent; },
  sectionOf: section, get edit() { return app.viewing || app.display ? null : commit; }, get withUndo() { return app.viewing || app.display ? null : withUndo; }, iconURL: (s, item) => `/api/links/icon?${new URLSearchParams({ section: s.id, id: item.id, v: shortHash(item.url) })}`,
  cameraURL: (s, entity, at) => (app.viewing ? null : `/api/hass/camera?${new URLSearchParams({ section: s.id, entity, at: String(at ?? 0) })}`), get configure() { return app.viewing || app.display ? null : (s) => openSettings(app, { sectionID: s.id }); }, get callEntity() { return app.viewing ? null : callEntity; }, isRead: (article) => isReadIn(state.readIDs, article), setRead,
  get canSave() { return !app.viewing && !app.display; }, get playVideo() { return app.display ? null : playVideo; }, get readArticle() { return app.display ? null : readArticle; }, get openStory() { return app.display ? null : storyDialog; },
  opened, openRelated: (other, article, event) => { follow(event, other, other.section); setRead([article.id], true); }, get playEpisode() { return app.display ? null : playEpisode; }, get muteSource() { return app.viewing || app.display ? null : muteSource; }, muteWord, isSaved: (article) => Boolean(savedAs(article)), toggleSaved, inPodcast, get togglePodcast() { return app.viewing || app.display ? null : togglePodcast; },
  isNew: (article, s) => arrivedSince(article, s) && !isReadIn(state.readIDs, article) };

// --- Barre supérieure et en-tête ---
/** « Mis à jour à 14 h 05 · prochaine à 14 h 35 » : l'heure réelle des données, pas celle du dernier clic. */
function freshness() {
  const payloads = displayed().map((s) => state.data.get(s.id)).filter(Boolean);
  const updated = Math.max(0, ...payloads.map((p) => p.updatedAt ?? 0));
  const next = Math.min(...payloads.map((p) => p.nextUpdateAt ?? Infinity));
  if (!updated) return '';
  if (matchMedia('(max-width: 560px)').matches) return t('Mis à jour à {0}', fmt.time(updated));
  return Number.isFinite(next) && next > Date.now() ? t('Mis à jour à {0} · prochaine à {1}', fmt.time(updated), fmt.time(next)) : t('Mis à jour à {0}', fmt.time(updated));
}

// Le serveur ne répond pas : la page montre la copie gardée sur l'appareil, et le dit.
let offlineSince = null;   // heure de la plus ancienne donnée montrée, ou nul
whenOffline((kept) => {
  const next = kept === null ? null : kept && offlineSince ? Math.min(kept, offlineSince) : kept || offlineSince || Date.now();
  if (next === offlineSince) return;
  offlineSince = next;
  if (state.config) updateToolbar();
});
function updateToolbar() {
  const busy = state.loading.size > 0;
  $('btn-refresh').classList.toggle('spinning', busy);
  // Un lecteur d'écran annonce ce qui ne va pas, pas chaque mise à jour.
  const trouble = unsaved || offlineSince !== null;
  $('subtitle').setAttribute('aria-live', trouble ? 'polite' : 'off');
  $('subtitle').classList.toggle('problem', trouble);
  $('subtitle').textContent = unsaved ? t('Changements non enregistrés : nouvel essai…') : offlineSince !== null ? t('Hors connexion · données de {0}', new Date(offlineSince).toDateString() === new Date().toDateString() ? fmt.time(offlineSince) : fmt.dayTime(offlineSince)) : busy ? t('Actualisation…') : freshness();
  $('btn-edit').setAttribute('aria-pressed', String(state.editing));
  updateReadAll();
}
/** Le bouton « tout lu » de la page n'apparaît que s'il reste des articles non lus à l'écran. */
function updateReadAll() {
  $('btn-all').hidden = app.display || state.editing || !state.config || !displayed().some(hasArticles);
  $('btn-readall').hidden = Boolean(app.viewing) || app.display || state.editing || !state.config || !displayed().some((s) => unreadIDs(s).length > 0);
}

function renderHero() {
  const g = general(), hero = $('hero');
  if (!g.showGreeting) return hero.replaceChildren();
  const now = new Date(), hour = now.getHours();
  const greeting = t(hour < 5 ? 'Bonne nuit' : hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir');
  const name = g.displayName.trim();
  const parts = [h('div', {}, h('div', { class: 'hero-date' }, fmt.longDate(now)), h('h1', { class: 'hero-greeting' }, name ? `${greeting}, ${name}` : greeting))];
  // Résumé en un coup d'œil : ce qui compte en ce moment, d'où que ça vienne.
  if (g.showGlance) {
    const chips = glanceOf(app.viewing ? visible() : state.config.sections.filter((s) => s.enabled), (id) => state.data.get(id), { wanted: g.glance, here: currentPage(), now: now.getTime() }).map((x) => glanceChip(x, now.getTime()));
    if (chips.length) parts.push(h('div', { class: 'glance' }, chips));
  }
  if (parts.length === hero.children.length && parts.every((part, i) => part.outerHTML === hero.children[i].outerHTML)) return;   // rien n'a changé
  keepFocus(() => hero.replaceChildren(...parts));
}
/** Une puce du coup d'œil : elle mène à sa carte. */
function glanceChip(x, now) {
  const s = x.section, days = (ms) => Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 864e5), at = (ms) => (days(ms) === 1 ? t('demain, {0}', fmt.time(ms)) : fmt.time(ms));
  const [sign, text, tone = ''] = ({
    weather: () => [WMO.icon(x.weather.code, x.weather.isDay), `${Math.round(x.weather.temperature)}° · ${WMO.label(x.weather.code)}`],
    commute: () => [icon(x.route.mode === 'walking' ? 'walk' : x.route.mode === 'transit' ? 'transit' : 'car'), `${x.route.name} · ${fmt.duration(x.route.duration)}`],
    event: () => {
      const e = x.event, title = e.title || t('(sans titre)');
      if (e.leave && now < e.start && e.leave.at - now < 90 * 60e3) return [icon('car'), t('Partir à {0} · {1}', fmt.time(e.leave.at), title), e.leave.at - now < 15 * 60e3 ? 'warn' : ''];
      return [icon('calendar'), e.allDay ? title : e.start <= now ? t('{0} · jusqu’à {1}', title, fmt.time(e.end)) : `${at(e.start)} · ${title}`];
    },
    game: () => {
      const g = x.game, short = (team) => team.abbreviation || team.name, score = `${short(g.away)} ${g.away.score} – ${g.home.score} ${short(g.home)}`;
      return [sfIcon(s.symbol), g.state === 'scheduled' ? [`${short(g.away)} – ${short(g.home)}`, fmt.time(g.date), g.tv?.join(', ')].filter(Boolean).join(' · ') : `${score} · ${g.detail}`, g.state === 'live' ? 'live' : ''];
    },
    peak: () => [icon('warning'), x.peak.start <= now ? t('Pointe jusqu’à {0}', fmt.time(x.peak.end)) : t('Pointe : {0}', at(x.peak.start)), 'warn'],
    outage: () => [icon('warning'), x.outage.planned ? t('Interruption planifiée à votre adresse') : x.mine ? t('Panne à votre adresse') : t('Panne à {0} km', fmt.number(x.outage.km)), 'bad'],
    service: () => [icon('offline'), x.names.length === 1 ? t('{0} ne répond pas', x.names[0]) : t('{0} services ne répondent pas', x.names.length), 'bad'],
    task: () => [icon('check-on'), x.tasks.length === 1 ? x.tasks[0].text : t('{0} à faire', x.tasks.length), x.late ? 'warn' : ''],
  })[x.kind]();
  const content = [sign, h('span', {}, raw(text))], cls = `chip${tone ? ` tone-${tone}` : ''}`;
  if (app.display) return h('span', { class: cls }, content);
  const title = x.kind === 'task' ? x.tasks.slice(0, 12).map((item) => [item.text, dueText(item, fmt, now)].join(' — ')).join('\n') : x.kind === 'service' ? x.names.join(', ') : t('Aller à la section « {0} »', t(s.title));
  return h('button', { class: cls, type: 'button', 'data-act': `glance-${x.kind}`, title: raw(title), onClick: () => goToCard(s.id) }, content);
}
/** Va à une carte, sur quelque page qu'elle soit, et la signale un instant. */
function goToCard(id) {
  const s = section(id);
  if (!s) return;
  showPage(s.page);
  if (!shownNow(s)) { peeking = s.page; renderAll(); catchUp(); }   // une carte en attente se montre, puisqu'on l'a demandée
  if (isFolded(s)) foldCard(s, false);
  setTimeout(() => {
    const card = cards.get(id);
    if (!card) return;
    layout();
    const frame = frames.get(id), top = $('grid').getBoundingClientRect().top + (frame?.y ?? 0);
    if (top < $('topbar').offsetHeight + 8 || top + Math.min(frame?.h ?? 0, 260) > innerHeight) window.scrollBy({ top: top - $('topbar').offsetHeight - 16, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    card.classList.remove('just-added');
    requestAnimationFrame(() => card.classList.add('just-added'));
  }, 120);
}

// --- Le temps qui passe ---
// Une page reste ouverte des heures (écran mural, onglet épinglé) : les heures relatives avancent, et ce qui dépend du
// jour, de l'heure ou d'un rendez-vous qui finit est redessiné au bon moment, sans attendre la prochaine mise à jour.
let tickedAt = Date.now();
function tick() {
  if (!state.config || document.hidden) return;
  const now = new Date(), before = new Date(tickedAt);
  tickedAt = now.getTime();
  if (now.toDateString() !== before.toDateString()) return renderAll();
  refreshTimes();
  renderHero();
  const passed = (ms) => ms > before.getTime() && ms <= now.getTime();
  for (const s of visible()) {
    const payload = state.data.get(s.id);
    if (s.kind === 'weather' ? payload?.weather && (now.getHours() !== before.getHours() || (payload.weather.soon?.length && Math.floor(now / 3e5) !== Math.floor(before / 3e5)))
      : s.kind === 'hydro' ? payload?.hydro && [...payload.hydro.peaks ?? [], ...payload.hydro.planned ?? []].some((x) => passed(x.start) || passed(x.end))
      : s.kind === 'transit' ? payload?.transit?.stops && Math.floor(now / 60e3) !== Math.floor(before / 60e3)   // « dans 4 min » : chaque minute
      : s.kind === 'calendar' && payload?.events?.some((e) => moments(e).some(passed))) renderCard(s.id);
  }
  syncShown();
}
setInterval(tick, 30e3);
setInterval(() => { if (state.config && !document.hidden) refreshImages(section); }, 5e3);
document.addEventListener('visibilitychange', tick);

// --- Ajouter une section ---
// En mode « Organiser », une palette propose les types de section et les catégories de fils. Un clic ajoute la
// section à la page ; à la souris, on peut aussi la glisser à l'endroit voulu (voir « Glisser une nouvelle section »).
function paletteItems() {
  const lang = document.documentElement.lang;
  return {
    kinds: [...Object.entries(KINDS).map(([kind, k]) => ({ label: k.label, detail: k.detail, icon: k.icon, color: k.color, make: () => template(kind) })),
      { label: 'YouTube', detail: 'Dernières vidéos de vos chaînes et abonnements', icon: 'film.fill', color: '#EF4444', span: 2, make: youtubeSection }],
    categories: FEED_CATALOG.map((c) => ({ label: c.name, icon: c.icon, color: c.color, make: () => categorySection(c, lang) })),
  };
}

/** Limites du profil (voir LIMITS) : le message à montrer quand on les atteint, sinon false. */
const sectionsFull = () => state.config.sections.length >= LIMITS.sections && t('Un profil compte au plus {0} sections.', LIMITS.sections);
const pagesFull = () => pages().length >= LIMITS.tabs && t('Un profil compte au plus {0} pages.', LIMITS.tabs);

/** Ajoute une section à la page affichée : à l'endroit visé (`target`, voir dropTargetAt) ou dans la colonne la moins remplie. */
function addSection(item, target = null) {
  if (sectionsFull()) return showNotice(sectionsFull());
  const s = seedSection(item.make(), state.config);
  s.title = t(s.title);
  s.page = currentPage();
  withUndo(t('Section « {0} » ajoutée', s.title), () => {
    state.config.sections.push(s);
    if (target) placeCard(s.id, target);
  }, ['Configurer…', () => openSettings(app, { sectionID: s.id })]);
  // La carte arrive parfois sous le bas de l'écran : on l'amène en vue et on la signale un instant.
  setTimeout(() => {
    const card = cards.get(s.id);
    if (!card) return;
    card.classList.add('just-added');
    const frame = frames.get(s.id), top = $('grid').getBoundingClientRect().top + (frame?.y ?? 0);
    if (top < 80 || top + Math.min(frame?.h ?? 0, 200) > innerHeight) window.scrollBy({ top: top - innerHeight / 3, behavior: 'smooth' });
  }, 350);
}

// --- Pages ---
// Les onglets apparaissent dès qu'il y a deux pages. En mode « Organiser », ils sont toujours là et se modifient
// sur place : « + » crée une page, un double-clic la renomme, on les glisse pour changer leur ordre.
let renaming = null;                       // id de la page dont on saisit le nom dans son onglet
let lastTabClick = { id: null, at: 0 };    // pour reconnaître un double-clic même si l'onglet a été redessiné entre les deux
let suppressClick = false;                 // le clic qui suit un glisser ne doit rien déclencher
const pageName = (p) => t(p.name || 'Sans titre');

function renderPages() {
  const nav = $('pages'), list = pages(), current = currentPage(), editing = state.editing && !app.viewing;
  nav.hidden = list.length < 2 && !editing;
  nav.classList.toggle('editing', editing);
  if (nav.hidden) { placeTabs(); return nav.replaceChildren(); }
  if (renaming && nav.querySelector('input')) return;   // saisie en cours : on n'y touche pas
  nav.replaceChildren(...[...list.flatMap((p) => {
    if (editing && renaming === p.id) return [renameField(p)];
    const tab = h('button', { class: 'page-tab', 'aria-current': p.id === current ? 'page' : null,
      title: editing ? 'Double-cliquez pour renommer, glissez pour changer l’ordre' : null,
      onClick: () => {
        if (suppressClick) return;
        const twice = editing && lastTabClick.id === p.id && Date.now() - lastTabClick.at < 450;
        lastTabClick = { id: p.id, at: Date.now() };
        if (twice) renamePage(p.id); else showPage(p.id);
      } }, pageName(p));
    tab.dataset.page = p.id;
    if (!editing) return [tab];
    enableTabDrag(tab, p.id);
    return p.id === current ? [tab, h('button', { class: 'page-more', title: 'Options de la page', 'aria-label': t('Options de la page {0}', pageName(p)), 'aria-haspopup': 'menu',
      onClick: (e) => pageMenu(e.currentTarget, p) }, icon('more'))] : [tab];
  }), editing && h('button', { class: 'page-tab add', title: pagesFull() || 'Ajouter une page', 'aria-label': 'Ajouter une page', 'aria-haspopup': 'menu', disabled: Boolean(pagesFull()), onClick: (e) => addPageMenu(e.currentTarget) }, icon('plus'), h('span', {}, 'Page'))].filter(Boolean));
  paintCounts();
  updatePageCounts();
  placeTabs(true);
}
const phoneScreen = matchMedia('(max-width: 720px) and (pointer: coarse)');
/** Les onglets au bas de l'écran, sur un téléphone ; celui de la page affichée y est toujours en vue. */
function placeTabs(reveal = false) {
  if (!state.config) return;
  const nav = $('pages'), low = phoneScreen.matches && general().phoneTabs !== 'top' && !nav.hidden && !state.editing && !app.display;
  document.body.classList.toggle('tabs-low', low);
  if (low && reveal) { const tab = nav.querySelector('[aria-current]'); if (tab) nav.scrollLeft = tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2; }
}
phoneScreen.addEventListener('change', () => placeTabs(true));

// --- Au doigt : glisser d'une page à l'autre ---
let swipe = null;   // { x, y, at, dx, on }
/** Ce qui défile de côté garde son geste. */
function scrollsSideways(el) {
  for (; el && el.id !== 'main'; el = el.parentElement) if (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
  return false;
}
function endSwipe() {
  if (swipe?.on) { const grid = $('grid'); grid.classList.remove('swiping'); grid.style.removeProperty('--swipe'); grid.style.removeProperty('--swiped'); }
  swipe = null;
}
document.addEventListener('touchstart', (e) => {
  endSwipe();
  if (e.touches.length !== 1 || !state.config || yearPage || state.editing || app.display || hasOverlay() || pages().length < 2 || general().swipePages === false) return;
  const { clientX: x, clientY: y } = e.touches[0];
  // Les bords de l'écran sont au système (revenir en arrière) ; un curseur, un champ, un texte sélectionné ont leur propre geste.
  if (x < 28 || x > innerWidth - 28 || e.target.closest('input, textarea, select, .note-grip, #pages, #topbar, #layer, .player, .toast') || !(document.getSelection()?.isCollapsed ?? true) || scrollsSideways(e.target)) return;
  swipe = { x, y, at: Date.now(), dx: 0, on: false };
}, { passive: true });
document.addEventListener('touchmove', (e) => {
  if (!swipe) return;
  if (e.touches.length !== 1) return endSwipe();
  const dx = e.touches[0].clientX - swipe.x, dy = e.touches[0].clientY - swipe.y;
  if (!swipe.on) {
    if (Math.abs(dy) > 10 && Math.abs(dy) * 1.5 > Math.abs(dx)) return endSwipe();   // on fait défiler la page
    if (Math.abs(dx) < 16 || Math.abs(dx) < Math.abs(dy) * 2) return;
    swipe.on = true;
    $('grid').classList.add('swiping');
  }
  swipe.dx = dx;
  const list = pages(), next = list[list.findIndex((p) => p.id === currentPage()) + (dx < 0 ? 1 : -1)], pull = next ? dx * 0.5 : dx * 0.15;   // au bout, la page résiste
  $('grid').style.setProperty('--swipe', `${pull}px`);
  $('grid').style.setProperty('--swiped', String(next ? Math.min(0.5, Math.abs(dx) / 400) : 0));
}, { passive: true });
document.addEventListener('touchend', () => {
  if (!swipe?.on) { swipe = null; return; }
  const { dx, at } = swipe, side = dx < 0 ? 1 : -1, list = pages(), next = list[list.findIndex((p) => p.id === currentPage()) + side], flick = Date.now() - at < 260;
  endSwipe();
  if (!next || Math.abs(dx) < (flick ? 40 : Math.min(110, innerWidth * 0.28))) return;
  showPage(next.id);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) $('grid').animate([{ transform: `translateX(${side * 60}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' });
});
document.addEventListener('touchcancel', endSwipe);

enablePull({ allowed: (target) => Boolean(state.config) && !yearPage && !state.editing && !app.display && !hasOverlay() && !drag && !target.closest('input, textarea, select, .note-grip, #pages, #layer, .player, .toast'),
  refresh: () => { refreshAll(); sync(); }, busy: () => state.loading.size > 0 });

function showPage(id) {
  if (id === currentPage()) return;
  state.page = id;
  peeking = null;
  if (!app.viewing) remember('lookout.page', id);
  hideToast();
  rerank();
  renderAll();
  catchUp();
  window.scrollTo({ top: 0 });
}

/** Champ de saisie qui remplace l'onglet pendant qu'on renomme la page. Entrée ou un clic ailleurs valide, Échap annule. */
function renameField(p) {
  const shown = t(p.name);   // une page au nom d'origine (« Accueil ») suit la langue de l'interface
  const input = h('input', { class: 'page-tab rename', value: shown, maxlength: '40', placeholder: 'Nom de la page', 'aria-label': 'Nom de la page' });
  const fit = () => { input.style.width = `${Math.max(7, input.value.length + 2)}ch`; };
  const done = (save) => {
    if (renaming !== p.id) return;
    renaming = null;
    const name = input.value.trim().slice(0, 40);
    if (save && name && name !== shown) withUndo('Page renommée', () => { p.name = name; });
    renderPages();
  };
  input.addEventListener('input', fit);
  input.addEventListener('blur', () => done(true));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') done(true);
    else if (e.key === 'Escape') { e.stopPropagation(); done(false); }
  });
  fit();
  setTimeout(() => { input.focus(); input.select(); });
  return input;
}

function renamePage(id) {
  renaming = id;
  renderPages();
}

// Pages déjà garnies : un point de départ qu'on ajuste ensuite comme n'importe quelle page.
const PAGE_TEMPLATES = [
  { name: 'Matin', icon: 'sun.max.fill', detail: 'Météo, trajets, agenda et grands titres', kinds: ['weather', 'commute', 'calendar'], feeds: ['Actualités'] },
  { name: 'Actualités', icon: 'newspaper.fill', detail: 'L’essentiel, à la une, international, politique, économie', kinds: ['top'], feeds: ['Actualités', 'International', 'Politique', 'Économie'] },
  { name: 'Sports', icon: 'sportscourt.fill', detail: 'Pointages et nouvelles du sport', kinds: ['sports'], feeds: ['Sports'] },
  { name: 'Maison', icon: 'house.fill', detail: 'Pannes et pointes, essence, liste à cocher', kinds: ['hydro', 'gas', 'notes'] },
  { name: 'Serveur', icon: 'gauge', detail: 'Services, mesures, médias', kinds: ['links', 'metrics', 'media'] },
  { name: 'Cinéma et séries', icon: 'film.fill', detail: 'Sorties de la semaine, films, séries', kinds: ['releases'], feeds: ['Films', 'Séries et télé'] },
  { name: 'Techno', icon: 'cpu.fill', detail: 'Techno, intelligence artificielle, jeux vidéo', feeds: ['Techno', 'Intelligence artificielle', 'Jeux vidéo'] },
  { name: 'Culture', icon: 'music.note', detail: 'Culture, musique, livres', feeds: ['Culture', 'Musique', 'Livres'] },
  { name: 'Vidéos', icon: 'film.fill', detail: 'Les dernières vidéos de vos chaînes YouTube', youtube: true },
];
function templateSections(tpl) {
  const lang = document.documentElement.lang;
  const feeds = (tpl.feeds ?? []).map((name) => FEED_CATALOG.find((c) => c.name === name)).filter(Boolean).map((c) => categorySection(c, lang));
  // Le premier fil d'une page d'actualités prend la place d'honneur.
  if (feeds[0] && feeds.length + (tpl.kinds?.length ?? 0) > 2) Object.assign(feeds[0], { span: 2, maxItems: 7 }, { feed: { ...feeds[0].feed, layout: 'headline', showSummary: true } });
  return [...(tpl.kinds ?? []).map((kind) => template(kind)), ...(tpl.youtube ? [youtubeSection()] : []), ...feeds].map((s) => ({ ...s, title: t(s.title) }));
}

/** Menu du bouton « + Page » : une page vide, ou une page déjà garnie. */
function addPageMenu(anchor) {
  openMenu(anchor, [
    { label: 'Page vide', icon: icon('plus'), action: () => addPage() },
    '-', { heading: 'Page déjà garnie' },
    // Un modèle qui ferait dépasser le nombre de sections du profil n'est pas offert.
    ...PAGE_TEMPLATES.map((tpl) => ({ label: tpl.name, detail: tpl.detail, icon: sfIcon(tpl.icon), disabled: state.config.sections.length + templateSections(tpl).length > LIMITS.sections, action: () => addPage(null, tpl) })),
  ]);
}

/** Crée une page et l'affiche. Vide : propose aussitôt de la nommer. `sectionID` : une section à y emporter. `tpl` : un modèle. */
function addPage(sectionID = null, tpl = null) {
  if (pagesFull()) return showNotice(pagesFull());
  if (tpl && state.config.sections.length + templateSections(tpl).length > LIMITS.sections) return showNotice(t('Un profil compte au plus {0} sections.', LIMITS.sections));
  const page = newPage(t(tpl ? tpl.name : 'Nouvelle page'));
  withUndo(sectionID ? 'Section déplacée vers une nouvelle page' : tpl ? t('Page « {0} » ajoutée', page.name) : 'Page ajoutée', () => {
    pages().push(page);
    const s = sectionID && section(sectionID);
    if (s) { s.page = page.id; s.column = -1; }
    if (tpl) for (const x of templateSections(tpl)) state.config.sections.push(seedSection({ ...x, page: page.id }, state.config));
  });
  state.page = page.id;
  remember('lookout.page', page.id);
  state.editing = true;
  renaming = tpl ? null : page.id;
  renderAll();
  window.scrollTo({ top: 0 });
}

function movePage(p, direction) {
  withUndo('Pages réorganisées', () => movePageIn(pages(), p.id, direction));
}

async function deletePage(p) {
  const count = state.config.sections.filter((s) => s.page === p.id).length;
  if (pages().length < 2) return;
  if (count && !await confirmDialog('Supprimer cette page ?', tn(count, 'Sa section sera déplacée vers une autre page, pas supprimée.', 'Ses {0} sections seront déplacées vers une autre page, pas supprimées.'), 'Supprimer')) return;
  withUndo('Page supprimée', () => removePageFrom(state.config, p.id));
  state.page = pages()[0].id;
  remember('lookout.page', state.page);
  renderAll();
  catchUp();
}

function pageMenu(anchor, p) {
  const list = pages(), i = list.indexOf(p);
  openMenu(anchor, [
    { label: 'Renommer', action: () => renamePage(p.id) },
    { label: 'Déplacer à gauche', icon: icon('left'), disabled: i === 0, action: () => movePage(p, -1) },
    { label: 'Déplacer à droite', icon: icon('right'), disabled: i === list.length - 1, action: () => movePage(p, 1) },
    '-',
    { label: 'Supprimer la page', icon: icon('trash'), disabled: list.length < 2, action: () => deletePage(p) },
  ]);
}

/** Change l'ordre des pages en glissant un onglet : il prend sa place à mesure qu'on le déplace. */
let tabDrag = null;
function enableTabDrag(tab, id) {
  tab.addEventListener('pointerdown', (e) => {
    if (tabDrag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    tabDrag = { id, tab, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, active: false };
    window.addEventListener('pointermove', moveTab);
    window.addEventListener('pointerup', endTab);
    window.addEventListener('pointercancel', endTab);
  });
}
function moveTab(e) {
  if (!tabDrag || e.pointerId !== tabDrag.pointerId) return;
  const nav = $('pages'), { tab } = tabDrag;
  if (!tabDrag.active) {
    if (Math.hypot(e.clientX - tabDrag.startX, e.clientY - tabDrag.startY) < 8) return;
    tabDrag.active = true;
    tab.classList.add('moving');
    document.body.classList.add('is-dragging');
    nav.querySelector('.page-more')?.remove();
  }
  // L'onglet devant lequel s'insérer : le premier dont le milieu est après le pointeur, rangée par rangée.
  const before = [...nav.querySelectorAll('.page-tab[data-page]')].filter((el) => el !== tab).find((el) => {
    const r = el.getBoundingClientRect();
    return e.clientY < r.top || (e.clientY <= r.bottom && e.clientX < r.left + r.width / 2);
  }) ?? nav.querySelector('.page-tab.add');
  if (tab.nextElementSibling !== before) nav.insertBefore(tab, before);
}
function endTab(e) {
  if (!tabDrag || e.pointerId !== tabDrag.pointerId) return;
  const { active } = tabDrag;
  tabDrag = null;
  window.removeEventListener('pointermove', moveTab);
  window.removeEventListener('pointerup', endTab);
  window.removeEventListener('pointercancel', endTab);
  if (!active) return;
  document.body.classList.remove('is-dragging');
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 50);
  const order = [...$('pages').querySelectorAll('.page-tab[data-page]')].map((el) => el.dataset.page);
  if (e.type === 'pointerup') withUndo('Pages réorganisées', () => { pages().sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); });
  renderPages();
}

let showCategories = false;
function renderBanner() {
  const banner = $('edit-banner');
  banner.hidden = !state.editing;
  $('edit-zone').classList.toggle('editing', state.editing);
  if (!state.editing) return;
  // Sur un grand écran, la palette et les onglets restent sous la barre du haut pendant qu'on fait défiler la page.
  document.documentElement.style.setProperty('--topbar-h', `${$('topbar').offsetHeight}px`);
  const { kinds, categories } = paletteItems();
  const tile = (item) => {
    const el = h('button', { class: 'pal', title: item.detail ?? null, disabled: Boolean(sectionsFull()) }, badge({ icon: item.icon, colorHex: item.color }, true), h('span', {}, item.label));
    enableTileDrag(el, item);
    return el;
  };
  banner.replaceChildren(...[
    h('div', { class: 'edit-top' },
      h('strong', {}, 'Ajouter une section'),
      h('span', { class: 'grow' }, sectionsFull() || 'Cliquez sur un type, ou glissez-le à l’endroit voulu sur la page.'),
      h('button', { class: 'btn', title: 'Replace toutes les cartes de cette page dans les colonnes les moins remplies',
        onClick: () => withUndo('Disposition réorganisée', () => { for (const s of visible()) s.column = -1; }) }, icon('grid'), 'Réorganiser automatiquement'),
      h('button', { class: 'btn primary', onClick: () => setEditing(false) }, 'Terminé')),
    h('div', { class: 'palette' }, h('button', { class: 'pal', title: 'L’adresse d’un site suffit : Lookout trouve son fil', disabled: Boolean(sectionsFull()), onClick: () => followDialog((s) => addSection({ make: () => s })) }, icon('search'), h('span', {}, 'Site ou sujet…')), kinds.map(tile),
      h('button', { class: 'pal toggle', 'aria-expanded': String(showCategories), onClick: () => { showCategories = !showCategories; renderBanner(); } },
        h('span', {}, 'Fils par catégorie'), icon(showCategories ? 'up' : 'down'))),
    showCategories && h('div', { class: 'palette categories' }, categories.map(tile)),
    h('div', { class: 'edit-hint' }, icon('drag'), h('span', {}, 'Glissez une carte par son en-tête pour la déplacer ; déposez-la sur un onglet pour la changer de page.'))].filter(Boolean));
}

function setEditing(on) {
  state.editing = on;
  renderAll();
  if (on) catchUp();   // les cartes en attente se montrent aussi
}

// --- Annuler ---
// Après un déplacement, un masquage ou un changement de largeur, un bandeau propose d'annuler pendant
// quelques secondes : il remet les sections exactement comme elles étaient.
let toastTimer = null, lasting = null;   // `lasting` : message qui reste jusqu'à ce qu'on le ferme ; un message bref peut le recouvrir
const toast = h('div', { class: 'toast', role: 'status', hidden: true });
document.body.append(toast);

function drawToast({ message, buttons }) {
  toast.replaceChildren(h('span', {}, message), ...buttons.map(([label, run]) => h('button', { class: 'btn small', onClick: run }, label)));
  toast.hidden = false;
}
/** Retire le message bref ; celui qu'il recouvrait, s'il y en a un, revient. */
function hideToast() {
  clearTimeout(toastTimer);
  toast.hidden = true;
  if (lasting) drawToast(lasting);
}

/** « Annuler » ce qui vient d'être fait. Ailleurs, le même mot renonce à une action : l'anglais en a deux. */
const undoLabel = () => (getLang() === 'en' ? 'Undo' : 'Annuler');

/**
 * Applique un changement de disposition et propose de l'annuler. Annuler ne défait que lui : ce qu'on a écrit ou coché
 * entre-temps reste.
 */
function withUndo(message, change, extra = null) {
  const now = () => ({ general: state.config.general, sections: state.config.sections, pages: state.config.pages });
  const before = structuredClone(now()), page = state.page;
  change();
  const after = structuredClone(now());
  if (JSON.stringify(after) === JSON.stringify(before)) return;
  commit();
  showToast(message, undoLabel(), () => {
    const back = merge(after, before, now());
    adopt(state.config, { ...state.config, ...structuredClone(back) });
    state.page = page;
    renaming = null;
    commit();
    refreshSettings();
  }, { extra });
}

/** Bandeau en bas de l'écran : un message et une action (plus une seconde, `extra`). Il disparaît seul, sauf s'il est persistant. */
function showToast(message, actionLabel, action, { persistent = false, extra = null } = {}) {
  const close = (run) => () => { if (persistent) lasting = null; hideToast(); run(); };
  const entry = { message, buttons: [extra, [actionLabel, action]].filter(Boolean).map(([label, run]) => [label, close(run)]) };
  clearTimeout(toastTimer);
  drawToast(entry);
  if (persistent) lasting = entry; else toastTimer = setTimeout(hideToast, 8000);
}

// --- Nouvelle version installée sur le serveur ---
// Une page peut rester ouverte des jours (onglet oublié, app sur l'écran d'accueil de l'iPhone). Elle vérifie
// donc régulièrement si le serveur a été mis à jour ; si oui elle se recharge, sauf si vous êtes en train de
// faire quelque chose, auquel cas elle vous le propose.
let versionChecked = 0;
async function checkVersion(now = false) {
  if (!app.build || (!now && Date.now() - versionChecked < 60e3)) return;
  versionChecked = Date.now();
  let about;
  try { about = await api('/api/about'); } catch { return; }
  if (offlineSince !== null) return;   // une copie : elle ne dit rien de la version installée
  if (!about.build || about.build === app.build) return;
  // Recharge en changeant l'adresse de la page, pour contourner un éventuel cache de la page elle-même.
  const reload = () => {
    try { sessionStorage.setItem('lookout.reloadedFor', about.build); } catch { /* stockage indisponible */ }
    const query = new URLSearchParams(location.search);
    query.set('v', about.build);   // garde le reste de l'adresse (profil consulté, par exemple)
    location.replace(`${location.pathname}?${query}`);
  };
  // Déjà rechargée pour cette version sans succès (un cache sert encore l'ancienne page) : on n'insiste pas,
  // pour ne jamais recharger en boucle. On le signale seulement.
  let alreadyTried = false;
  try { alreadyTried = sessionStorage.getItem('lookout.reloadedFor') === about.build; } catch { /* stockage indisponible */ }
  const busy = hasOverlay() || state.editing || drag || document.activeElement?.matches?.('input, textarea, select');
  if (!busy && !alreadyTried) return reload();
  showToast('Nouvelle version de Lookout disponible', 'Recharger', reload, { persistent: true });
}

// --- Cartes ---
function updateSection(id, message, change) {
  withUndo(message, () => { const s = section(id); if (s) change(s); });
}

/** Monte ou descend une carte d'un cran dans sa colonne (boutons du mode « Organiser »). */
function moveInColumn(id, direction) {
  const mine = frames.get(id);
  if (!mine) return;
  const neighbours = [...frames].filter(([other, f]) => other !== id && f.col < mine.col + mine.span && mine.col < f.col + f.span)
    .map(([other, f]) => ({ id: other, y: f.y })).sort((x, y) => x.y - y.y);
  const target = direction < 0 ? neighbours.filter((n) => n.y < mine.y).at(-1) : neighbours.find((n) => n.y > mine.y);
  if (!target) return;
  const list = state.config.sections;
  withUndo('Carte déplacée', () => {
    const from = list.findIndex((x) => x.id === id);
    if (from < 0 || !list.some((x) => x.id === target.id)) return;   // retirée entre-temps sur un autre appareil
    const [moved] = list.splice(from, 1), at = list.findIndex((x) => x.id === target.id);
    list.splice(direction < 0 ? at : at + 1, 0, moved);
  });
}

const SPANS = [[1, '1 colonne'], [2, '2 colonnes'], [3, '3 colonnes'], [99, 'Pleine largeur']];
/** Largeur suivante quand on appuie sur le bouton du mode « Organiser » : 1 → 2 → 3 → pleine largeur → 1. */
const nextSpan = (span) => SPANS[(SPANS.findIndex(([value]) => value === span) + 1) % SPANS.length][0];

/** Nombre d'articles non lus qu'une section a à montrer, au-delà de ceux qui tiennent dans la carte. */
function unreadIDs(s, skip = skipFor(s)) {
  const articles = state.data.get(s.id)?.articles;
  return articles ? shownArticles(s, articles, general(), skip, Infinity).filter((a) => !isReadIn(state.readIDs, a)).flatMap(idsOf) : [];
}
/** Articles « Nouveau » d'une section : parus depuis la dernière visite et pas encore lus (les mêmes que l'étiquette). */
function newIDs(s) {
  const articles = state.data.get(s.id)?.articles;
  return articles ? shownArticles(s, articles, general(), skipFor(s)).filter((a) => ctx.isNew(a, s)).map((a) => a.id) : [];
}
/** Marque comme lus tous les articles non lus de la section, affichés ou en réserve ; un bandeau permet de revenir en arrière. */
function markAllRead(s) {
  const ids = unreadIDs(s);
  if (!ids.length) return;
  setRead(ids, true, true);
  showToast(ids.length > 1 ? t('{0} articles marqués comme lus', ids.length) : t('Article marqué comme lu'), undoLabel(), () => setRead(ids, false, true));
}
/** Marque comme lus tous les articles affichés sur la page courante, toutes sections confondues. */
function markPageRead() {
  // Doublons compris : sinon un article écarté d'une section referait surface dès que celle d'avant est vidée.
  const ids = [...new Set(displayed().flatMap((s) => unreadIDs(s, null)))];
  if (!ids.length) return;
  setRead(ids, true, true);
  showToast(ids.length > 1 ? t('{0} articles marqués comme lus', ids.length) : t('Article marqué comme lu'), undoLabel(), () => setRead(ids, false, true));
}

/** Nouvelles d'une carte qu'on peut écouter (lues par la voix de l'appareil) : ni vidéos ni épisodes. */
function listenable(s) {
  if (!('speechSynthesis' in window) || !(s.kind === 'top' || (s.kind === 'feed' && !s.feed.youtube))) return [];
  return shownArticles(s, state.data.get(s.id)?.articles ?? [], general(), skipFor(s)).filter((a) => !a.audio && !youtubeVideoID(a.link));
}
function cardMenu(anchor, s) {
  const payload = state.data.get(s.id), listen = listenable(s).length > 0 && { label: 'Écouter les nouvelles', icon: icon('play'), action: () => listenTo(listenable(s), s.id, t(s.title)) };
  // Profil d'un autre : on peut seulement redemander les données.
  if (app.viewing) return openMenu(anchor, [{ label: 'Mettre à jour maintenant', icon: icon('refresh'), action: () => loadSection(s.id, true) }, payload?.articles && { label: 'Tout voir', icon: icon('list'), action: () => browse(t(s.title), [s]) }, listen]);
  openMenu(anchor, [
    { label: isFolded(s) ? 'Déplier' : 'Replier', detail: 'Sur cet appareil', icon: icon(isFolded(s) ? 'down' : 'up'), action: () => foldCard(s, !isFolded(s)) },
    !LOCAL_KINDS.has(s.kind) && { label: 'Mettre à jour maintenant', icon: icon('refresh'), action: () => loadSection(s.id, true) },
    payload?.articles && { label: 'Tout voir', icon: icon('list'), action: () => browse(t(s.title), [s]) },
    listen,
    payload?.articles && { label: 'Tout marquer comme lu', icon: icon('check-on'), action: () => markAllRead(s) },
    '-',
    { heading: 'Largeur' },
    ...SPANS.map(([value, label]) => ({ label, checked: s.span === value, action: () => updateSection(s.id, 'Largeur modifiée', (x) => { x.span = value; }) })),
    '-',
    { label: 'Configurer…', icon: icon('gear'), action: () => openSettings(app, { sectionID: s.id }) },
    // Avec plusieurs pages : envoyer la carte sur une autre.
    ...(pages().length > 1 ? ['-', { heading: 'Déplacer vers la page' }, ...pages().filter((p) => p.id !== s.page).map((p) => ({
      label: p.name || 'Sans titre', action: () => updateSection(s.id, 'Section déplacée', (x) => { x.page = p.id; x.column = -1; }) }))] : []),
    // Administrateur : déposer une copie de cette section chez un autre profil.
    ...(app.user?.role === 'admin' ? ['-', { label: 'Envoyer à un profil…', icon: icon('users'), action: () => sendSection(anchor, s) }] : []),
    '-',
    { label: 'Masquer', icon: icon('hide'), action: () => updateSection(s.id, 'Section masquée', (x) => { x.enabled = false; }) },
  ]);
}

/** Menu des profils à qui envoyer une copie de la section (réglages et clés compris). */
async function sendSection(anchor, s) {
  let others;
  try {
    await saveNow();   // le serveur copie ce qu'il a enregistré : les derniers changements doivent y être
    others = (await api('/api/users')).filter((u) => u.id !== app.user.id);
  } catch (error) { return showNotice(error.message); }
  if (!others.length) return showNotice(t('Aucun autre profil à qui envoyer cette section.'));
  const send = async (targets, done) => {
    try {
      await api(`/api/section/${encodeURIComponent(s.id)}/send`, { method: 'POST', body: { to: targets.map((u) => u.id) } });
      showNotice(done);
    } catch (error) { showNotice(error.message); }
  };
  openMenu(anchor, [
    { heading: t('Envoyer « {0} » à', t(s.title)) },
    ...others.map((u) => ({ label: u.name, action: () => send([u], t('Section envoyée à {0}. Elle apparaîtra dans sa page d’ici une minute.', u.name)) })),
    ...(others.length > 1 ? ['-', { label: 'Tous les profils', icon: icon('users'), action: () => send(others, t('Section envoyée à {0} profils.', others.length)) }] : []),
  ]);
}
/** Message bref, sans action à annuler. */
function showNotice(message) { showToast(message, 'OK', () => {}); }
document.addEventListener('lookout:notice', (e) => showNotice(e.detail));

function sourceErrorText(s, payload) {
  const names = new Map([...s.feed.sources, ...s.sports.leagues, ...s.standings.leagues, ...s.calendar.calendars, ...s.hass.entities.map((e) => ({ id: e.id, name: e.name || e.entity })),
    ...s.weather.places, ...s.stocks.symbols.map((x) => ({ id: x.id, name: x.name || x.symbol })), ...(s.mail?.accounts ?? []).map((x) => ({ id: x.id, name: x.name || x.user })), ...(s.hydro ? HYDRO_PARTS.map(([id, name]) => ({ id, name: t(name) })) : []), ...(s.media?.services ?? []).map((x) => ({ id: x.id, name: x.name || t(MEDIA_SERVICES.find(([id]) => id === x.type)?.[1] ?? '') })),
    ...(s.metrics?.sources ?? []).map((x) => ({ id: x.id, name: x.name || t(METRIC_SOURCES.find(([id]) => id === x.type)?.[1] ?? '') })), ...(s.metrics?.items ?? []).map((x) => ({ id: x.id, name: x.name || x.query })), ...s.releases.shows, ...(s.transit ? [{ id: 'realtime', name: t('Temps réel') }] : [])].map((x) => [x.id, x.name]));
  return Object.entries(payload.sourceErrors ?? {}).map(([id, message]) => t('{0} : {1}', names.get(id) ?? t('Source'), message)).sort().join('\n');
}

/** Pastille du nombre d'articles « Nouveau » : « 12 », « 99+ » au-delà. Rien à zéro, ni dans le profil d'un autre. */
function countPill(count) {
  if (!count || app.viewing || app.display) return null;
  // Un lecteur d'écran dit « Actualités, 12 nouveaux depuis votre dernière visite », et non « Actualités12 ».
  const label = count > 1 ? t('{0} nouveaux depuis votre dernière visite', count) : t('1 nouveau depuis votre dernière visite');
  return h('span', { class: 'new-count', title: raw(label) }, h('span', { 'aria-hidden': 'true' }, count > 99 ? '99+' : String(count)), h('span', { class: 'sr-only' }, raw(`, ${label}`)));
}
/** Articles « Nouveau » d'une page, toutes sections confondues (un article repris par deux sections compte une fois). */
const newOnPage = (page) => new Set(onPage(page).filter(shownNow).flatMap(newIDs)).size;
/**
 * Met à jour la pastille de chaque onglet, sans redessiner les onglets (une saisie ou un glisser peut être en cours).
 * Le calcul passe en revue tous les articles de toutes les pages : à l'ouverture, quand les sections arrivent l'une après
 * l'autre, il n'est fait qu'une fois pour plusieurs.
 */
let countsTimer = null;
function updatePageCounts() { countsTimer ??= setTimeout(() => { countsTimer = null; countPages(); }, 150); }
const pageCounts = new Map();   // id de page -> dernier nombre connu
function countPages() {
  if (!state.config) return;
  for (const p of pages()) pageCounts.set(p.id, newOnPage(p.id));
  paintCounts();
  // Dans le titre de l'onglet : « (12) Lookout ».
  const total = general().showBadge !== false && !app.viewing && !app.display ? [...pageCounts.entries()].filter(([id]) => pages().some((p) => p.id === id)).reduce((n, [, count]) => n + count, 0) : 0;
  document.title = `${total ? `(${total > 99 ? '99+' : total}) ` : ''}${yearPage ? `${t('L’année')} · ` : ''}Lookout`;
}
/** Pastille de l'icône de l'app : les notifications reçues depuis la dernière visite. On vient de les voir. */
function clearBadge() {
  if (document.hidden) return;
  navigator.clearAppBadge?.().catch(() => {});
  globalThis.caches?.delete('lookout-pastille').catch(() => {});
}
clearBadge();
document.addEventListener('visibilitychange', clearBadge);
function paintCounts() {
  const nav = $('pages'), changes = [];
  for (const tab of nav.querySelectorAll('.page-tab[data-page]')) {
    const pill = !state.editing && countPill(pageCounts.get(tab.dataset.page)), old = tab.querySelector('.new-count');
    if (old && pill ? !old.isEqualNode(pill) : old || pill) changes.push([tab, old, pill]);
  }
  // Les mêmes chiffres : rien à toucher, et rien à mesurer (chaque mesure oblige le navigateur à refaire la mise en page).
  if (!changes.length) return;
  const shown = () => { const tab = nav.querySelector('[aria-current]')?.getBoundingClientRect(), r = nav.getBoundingClientRect(); return !tab || (tab.left >= r.left - 1 && tab.right <= r.right + 1); }, before = shown();
  for (const [tab, old, pill] of changes) { if (old && pill) old.replaceWith(pill); else if (old) old.remove(); else tab.append(pill); }
  if (before && !shown()) placeTabs(true);   // les chiffres élargissent les onglets : celui de la page reste en vue
}

function buildCard(s) {
  const payload = state.data.get(s.id), loading = state.loading.has(s.id);
  const hasContent = payload && (payload.hydro || payload.gas || payload.media || payload.photos || payload.metrics || payload.articles || payload.weather || payload.games || payload.routes || payload.releases || payload.events || payload.entities || payload.quotes || payload.tables || payload.local || payload.links || payload.pages || payload.wiki || payload.transit || payload.mail || payload.private);
  const errors = payload && !payload.links ? sourceErrorText(s, payload) : '';   // l'état d'un service se voit sur sa tuile

  const controls = state.editing
    ? h('div', { class: 'edit-controls' },
      h('button', { class: 'icon-btn', title: 'Monter', 'aria-label': 'Monter', onClick: () => moveInColumn(s.id, -1) }, icon('up')),
      h('button', { class: 'icon-btn', title: 'Descendre', 'aria-label': 'Descendre', onClick: () => moveInColumn(s.id, 1) }, icon('down')),
      h('button', { class: 'icon-btn', title: s.span === 99 ? 'Réduire' : 'Élargir', 'aria-label': 'Changer la largeur',
        onClick: () => updateSection(s.id, 'Largeur modifiée', (x) => { x.span = nextSpan(x.span); }) }, icon(s.span === 99 ? 'narrow' : 'widen')),
      h('button', { class: 'icon-btn', title: 'Configurer…', 'aria-label': 'Configurer…', onClick: () => openSettings(app, { sectionID: s.id }) }, icon('gear')),
      h('button', { class: 'icon-btn', title: 'Masquer la section', 'aria-label': 'Masquer la section', onClick: () => updateSection(s.id, 'Section masquée', (x) => { x.enabled = false; }) }, icon('hide')))
    : [
      !loading && errors && h('span', { class: 'warn', title: errors, role: 'img', 'aria-label': 'Certaines sources sont en erreur' }, icon('warning')),
      // Tout marquer comme lu : offert seulement quand il reste des articles non lus à l'écran.
      !app.viewing && !app.display && unreadIDs(s).length > 0 && h('button', { class: 'icon-btn', title: 'Tout marquer comme lu',
        'data-act': 'read-all', 'aria-label': t('Tout marquer comme lu dans la section {0}', t(s.title)), onClick: () => markAllRead(s) }, icon('check-on')),
      !LOCAL_KINDS.has(s.kind) && h('button', { class: `icon-btn reload${loading ? ' spinning' : ''}`, 'data-act': 'reload', 'aria-disabled': loading ? 'true' : null, 'aria-busy': String(loading),
        'aria-label': t('Mettre à jour la section {0} maintenant', t(s.title)),
        title: payload?.updatedAt ? t('Mettre à jour maintenant (données de {0})', fmt.time(payload.updatedAt)) : 'Mettre à jour maintenant',
        onClick: () => { if (!isLoading(s.id)) loadSection(s.id, true); } }, icon('refresh')),
      // Profil d'un autre : d'une note ou d'une image, il n'y a rien à redemander.
      isFolded(s) && h('button', { class: 'icon-btn', 'data-act': 'unfold', 'aria-expanded': 'false', title: 'Déplier', 'aria-label': t('Déplier la section {0}', t(s.title)), onClick: () => foldCard(s, false) }, icon('down')),
      !(app.viewing && LOCAL_KINDS.has(s.kind)) && h('button', { class: 'icon-btn', 'data-act': 'options', 'aria-haspopup': 'menu', 'aria-label': t('Options de la section {0}', t(s.title)),
        title: payload?.updatedAt ? t('Mis à jour {0}', fmt.ago(payload.updatedAt)) : 'Options', 'data-updated': payload?.updatedAt ? String(payload.updatedAt) : null, onClick: (e) => cardMenu(e.currentTarget, s) }, icon('more')),
    ];

  let body;
  if (isFolded(s)) body = null;
  else if (hasContent) {
    body = [cardBody(s, payload, ctx),
      payload.error && h('div', { class: 'note' }, icon('offline'), t('Actualisation impossible : {0}', payload.error))];
  } else if (payload?.error && !loading) {
    body = h('div', { class: 'error-state' }, icon('warning'), h('span', {}, payload.error),
      h('div', {}, h('button', { class: 'btn small', onClick: () => loadSection(s.id, true) }, 'Réessayer'), ' ',
        !app.viewing && h('button', { class: 'btn small', onClick: () => openSettings(app, { sectionID: s.id }) }, 'Configurer…')));
  } else {
    body = h('div', { class: 'skeleton', role: 'status', 'aria-label': 'Chargement' },
      Array.from({ length: (s.kind === 'weather' ? 3 : Math.min(s.maxItems, 5)) * 2 }, () => h('i')));
  }

  const card = h('article', { class: `card${state.editing ? ' editing' : ''}${isFolded(s) ? ' folded' : ''}`, 'data-id': s.id, 'aria-label': s.title },
    h('header', { class: 'card-head' }, badge(s),
      h('div', { class: 'card-title' }, h('h2', {}, s.title, !state.editing && countPill(newIDs(s).length)), state.editing && s.when.mode !== 'always' ? h('small', { class: 'when-note' }, icon('clock'), raw(whenText(s.when, fmt)))
        : s.kind === 'weather' && h('small', {}, raw(payload?.weather ? weatherShown(s, payload).name : s.weather.locationName))), controls),
    h('div', { class: 'card-body', inert: state.editing }, body));   // en mode « Organiser », on ne va pas dans le contenu

  enableDrag(card, s.id);
  madeFrom.set(card, [s, payload]);
  return card;
}

const madeFrom = new WeakMap();   // carte -> la section et les données dont elle est faite
/**
 * Carte à jour d'une section. Si rien n'a changé à l'écran, celle en place est rendue telle quelle : elle garde son focus,
 * son défilement et ce qu'on y a déplié.
 */
/** Une carte qu'on est en train d'utiliser (curseur tenu, liste ouverte, texte en cours de saisie) n'est pas redessinée sous la main. */
const inUse = (card) => Boolean(card.querySelector('[data-held], .ha-extra select:focus, textarea:focus, input[type=search]:focus, input[type=text]:focus:not(.ha-todo .note-add:placeholder-shown)'));
function freshCard(s, old) {
  if (old && inUse(old)) { clearTimeout(heldTimers.get(s.id)); heldTimers.set(s.id, setTimeout(() => renderCard(s.id), 1500)); return old; }
  const card = buildCard(s);
  if (!old) return card;
  card.style.cssText = old.style.cssText;   // garde la position, pour animer le déplacement
  const open = [...old.querySelectorAll('details')], now = card.querySelectorAll('details');
  open.forEach((x, i) => { if (x.open && now[i]) now[i].open = true; });
  const [section, payload] = madeFrom.get(old) ?? [];
  // Comparées nœud à nœud par le navigateur : bien plus rapide que d'écrire les deux cartes en HTML pour comparer les textes.
  return section === s && payload === state.data.get(s.id) && old.isEqualNode(card) ? old : card;
}

const heldTimers = new Map();
function renderCard(id) {
  const s = section(id), old = cards.get(id);
  if (!s || !s.enabled || !old) return;
  // Pendant un déplacement, les cartes ne sont pas reconstruites : tout est redessiné au dépôt.
  if (drag) { drag.stale = true; return; }
  const card = freshCard(s, old);
  if (card === old) return;
  observer.unobserve(old);
  keepFocus(() => old.replaceWith(card));
  cards.set(id, card);
  observer.observe(card);
  scheduleLayout();
}

function renderAll() {
  if (drag) { drag.stale = true; return; }
  // Un changement de langue touche aussi les textes fournis par le serveur (erreurs, états des matchs).
  if (applyLanguage() && state.data.size) refreshAll();
  applyTheme();
  applyYear();
  scheduleDisplay();
  keepFocus(drawPage);
  scheduleLayout();
}
/** Dessine toute la page : accueil, onglets, palette et cartes. */
function drawPage() {
  followPage();
  renderHero();
  renderPages();
  renderBanner();
  updateToolbar();
  const grid = $('grid'), list = displayed(), previous = new Map(cards);
  for (const card of cards.values()) observer.unobserve(card);
  cards.clear();
  for (const s of list) cards.set(s.id, freshCard(s, previous.get(s.id)));
  const elements = [...cards.values()];
  // Les mêmes cartes au même endroit : rien à redisposer, et le focus reste en place.
  if (elements.length !== grid.children.length || elements.some((card, i) => grid.children[i] !== card)) grid.replaceChildren(...elements);
  for (const card of elements) observer.observe(card);

  drawLater(list);
  const empty = $('empty'), waitingCards = visible().length;
  empty.hidden = list.length > 0;
  if (!list.length) {
    if (waitingCards) empty.replaceChildren(h('div', { class: 'error-state' }, h('h2', { style: { margin: '0', color: 'var(--text)' } }, 'Rien à signaler'),
      h('span', {}, tn(waitingCards, 'La carte de cette page s’affichera au bon moment.', 'Les {0} cartes de cette page s’afficheront au bon moment.')),
      !app.display && h('div', {}, h('button', { class: 'btn', onClick: () => { peeking = currentPage(); renderAll(); catchUp(); } }, icon('show'), 'Les voir quand même'))));
    else if (app.viewing) empty.replaceChildren(h('div', { class: 'error-state' }, h('span', {}, 'Ce profil n’affiche aucune section sur cette page.')));
    else if (state.editing) empty.replaceChildren(h('div', { class: 'error-state drop-here' }, h('h2', { style: { margin: '0', color: 'var(--text)' } }, 'Cette page est vide'),
      h('span', {}, 'Cliquez sur un type de section ci-dessus, ou glissez-le ici.')));
    else empty.replaceChildren(h('div', { class: 'error-state' }, h('h2', { style: { margin: '0', color: 'var(--text)' } }, pages().length > 1 ? 'Cette page est vide' : 'Votre tableau de bord est vide'),
      h('span', {}, 'Ajoutez des sections ici même, ou réactivez-en dans les réglages.'),
      h('div', {}, h('button', { class: 'btn primary', onClick: () => setEditing(true) }, icon('plus'), 'Ajouter une section'), ' ',
        h('button', { class: 'btn', onClick: () => openSettings(app) }, 'Ouvrir les réglages'))));
  }
}

// --- Déplacement des cartes par glisser-déposer ---
// Chaque carte a une colonne à elle (« column » dans la configuration). Déposer une carte quelque part ne
// touche donc qu'à la colonne d'arrivée et à celle de départ : le reste du tableau de bord ne bouge pas.
// Pendant le geste, rien ne se réorganise ; un trait indique seulement où la carte va atterrir.
//
// À la souris, on saisit une carte par son en-tête à tout moment. Au doigt, seulement en mode « Organiser »,
// pour que le défilement de la page reste naturel le reste du temps.
const frames = new Map();   // id de section -> emplacement { x, y, w, h, col, span } calculé par layout()
const metrics = { columns: 1, columnWidth: 0, gap: 16 };
let drag = null;
const dropLine = h('div', { class: 'drop-line', hidden: true });

function dragTransform() {
  const rect = $('grid').getBoundingClientRect();
  return `translate(${drag.x - rect.left - drag.offsetX}px, ${drag.y - rect.top - drag.offsetY}px) scale(1.02)`;
}

function enableDrag(card, id) {
  const head = card.querySelector('.card-head');
  head.addEventListener('pointerdown', (e) => {
    if (drag || app.viewing || app.display || e.target.closest('button, a, input')) return;
    if (e.pointerType === 'mouse' ? e.button !== 0 : !state.editing) return;
    if (!frames.has(id)) layout();   // mise en page pas encore calculée (onglet resté en arrière-plan)
    const frame = frames.get(id), rect = $('grid').getBoundingClientRect();
    if (!frame) return;
    drag = { id, card, head, pointerId: e.pointerId, active: false, stale: false, target: null,
      startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY,
      offsetX: e.clientX - rect.left - frame.x, offsetY: e.clientY - rect.top - frame.y };
    // La capture garantit qu'on reçoit la suite du geste même si le pointeur sort de l'en-tête.
    try { head.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
  });
  head.addEventListener('pointermove', (e) => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!drag.active) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;   // simple clic : on ne déplace rien
      drag.active = true;
      card.classList.add('dragging');
      document.body.classList.add('is-dragging');
      $('grid').append(dropLine);
      autoScroll();
    }
    e.preventDefault();
    updateDrag();
  });
  const finish = (cancelled) => (e) => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    endDrag(cancelled);
  };
  head.addEventListener('pointerup', finish(false));
  head.addEventListener('pointercancel', finish(true));
}

/** Où la carte atterrirait si on la lâchait maintenant : colonne, carte devant laquelle s'insérer, hauteur du trait. */
function dropTargetAt(clientX, clientY, span, exceptID = null) {
  const rect = $('grid').getBoundingClientRect(), px = clientX - rect.left, py = clientY - rect.top;
  const { columns, columnWidth, gap } = metrics;
  const col = Math.min(Math.max(0, Math.floor(px / (columnWidth + gap))), columns - span);
  // Les cartes déjà présentes dans la ou les colonnes visées, de haut en bas.
  const others = [...frames].filter(([id, f]) => id !== exceptID && f.col < col + span && col < f.col + f.span)
    .map(([id, f]) => ({ id, ...f })).sort((a, b) => a.y - b.y);
  const before = others.find((f) => py < f.y + f.h / 2) ?? null;
  const last = others.at(-1);
  const y = before ? before.y - gap / 2 : (last ? last.y + last.h + gap / 2 : 0);
  return { col, before: before?.id ?? null, after: before ? null : (last?.id ?? null), y };
}

/** Trait d'insertion pour une carte de `span` colonnes à l'emplacement `target`. */
function showDropLine(target, span) {
  const { columnWidth, gap } = metrics;
  dropLine.hidden = false;
  dropLine.style.width = `${columnWidth * span + gap * (span - 1)}px`;
  dropLine.style.transform = `translate(${target.col * (columnWidth + gap)}px, ${Math.max(0, target.y - 2)}px)`;
}

/** Onglet de page sous le pointeur (ou le « + »), pour y déposer une carte ; jamais celui de la page affichée. */
function tabUnder(x, y) {
  const nav = $('pages');
  if (nav.hidden) return null;
  const current = currentPage();
  return [...nav.querySelectorAll('.page-tab[data-page], .page-tab.add')].find((el) => {
    const r = el.getBoundingClientRect();
    return el.dataset.page !== current && x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 6 && y <= r.bottom + 6;
  }) ?? null;
}
function markTab(tab) {
  for (const el of $('pages').querySelectorAll('.drop-target')) if (el !== tab) el.classList.remove('drop-target');
  tab?.classList.add('drop-target');
}

function updateDrag() {
  drag.card.style.transform = dragTransform();
  const tab = drag.tab = tabUnder(drag.x, drag.y);
  markTab(tab);
  drag.card.classList.toggle('over-tab', Boolean(tab));
  if (tab) { drag.target = null; dropLine.hidden = true; return; }
  const span = frames.get(drag.id).span;
  showDropLine(drag.target = dropTargetAt(drag.x, drag.y, span, drag.id), span);
}

/** Fait défiler la page quand on approche du haut ou du bas de l'écran pendant un glisser. */
function scrollNearEdge(y) {
  const edge = 70, speed = 14;
  if (y < edge) window.scrollBy(0, -speed * (1 - Math.max(0, y) / edge));
  else if (y > innerHeight - edge) window.scrollBy(0, speed * (1 - Math.max(0, innerHeight - y) / edge));
}
function autoScroll() {
  if (!drag?.active) return;
  scrollNearEdge(drag.y);
  updateDrag();
  requestAnimationFrame(autoScroll);
}

function endDrag(cancelled) {
  const { id, card, head, pointerId, active, target, tab, stale } = drag;
  try { if (head.hasPointerCapture(pointerId)) head.releasePointerCapture(pointerId); } catch { /* déjà relâché */ }
  drag = null;
  card.classList.remove('dragging', 'over-tab');
  document.body.classList.remove('is-dragging');
  markTab(null);
  dropLine.hidden = true;
  dropLine.remove();
  if (active && !cancelled && tab) return tab.dataset.page ? moveToPage(id, tab.dataset.page) : addPage(id);
  if (active && !cancelled && target) withUndo('Carte déplacée', () => placeCard(id, target));
  if (active) layout();   // la carte glisse jusqu'à son emplacement
  if (stale) renderAll();
}

/** Dépose une carte : fixe sa colonne et l'insère à l'endroit visé dans l'ordre des sections. */
function placeCard(id, target) {
  if (!section(id)) return false;   // retirée entre-temps sur un autre appareil
  const list = state.config.sections, before = JSON.stringify(list.map((s) => [s.id, s.column]));
  if (metrics.columns > 1) {
    // Au premier déplacement, chaque carte garde la colonne où elle se trouve : plus rien ne se replace tout seul.
    for (const s of list) if (s.column < 0 && frames.has(s.id)) s.column = frames.get(s.id).col;
    list.find((s) => s.id === id).column = target.col;
  }
  const anchor = target.before ?? target.after;
  if (anchor && anchor !== id) {
    const moved = list.splice(list.findIndex((s) => s.id === id), 1)[0];
    const at = list.findIndex((s) => s.id === anchor);
    list.splice(target.before ? at : at + 1, 0, moved);
  }
  return JSON.stringify(list.map((s) => [s.id, s.column])) !== before;
}

/** Envoie une section sur une autre page ; elle s'y range dans la colonne la moins remplie. */
function moveToPage(id, pageID) {
  const page = pages().find((p) => p.id === pageID), s = section(id);
  if (!page || !s) return;
  withUndo(t('Section déplacée vers « {0} »', pageName(page)), () => { s.page = pageID; s.column = -1; }, ['Voir la page', () => showPage(pageID)]);
  renderAll();
}

// --- Glisser une nouvelle section depuis la palette ---
// À la souris ou au stylet seulement : au doigt, un toucher ajoute la section, qu'on déplace ensuite comme les autres.
let newDrag = null;
function enableTileDrag(tile, item) {
  tile.addEventListener('click', () => { if (!suppressClick) addSection(item); });
  tile.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.button !== 0 || newDrag || drag) return;
    newDrag = { item, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, active: false, ghost: null, target: null };
    window.addEventListener('pointermove', moveNew);
    window.addEventListener('pointerup', endNew);
    window.addEventListener('pointercancel', endNew);
  });
}
function updateNew() {
  const d = newDrag, grid = $('grid').getBoundingClientRect(), span = Math.min(d.item.span ?? 1, metrics.columns);
  d.ghost.style.transform = `translate(${d.x + 14}px, ${d.y + 12}px)`;
  // Au-dessus de la grille (palette, onglets) : rien ne serait ajouté en lâchant ici.
  d.target = d.y > grid.top - 12 ? dropTargetAt(d.x, d.y, span) : null;
  d.ghost.classList.toggle('ready', Boolean(d.target));
  if (d.target) showDropLine(d.target, span); else dropLine.hidden = true;
}
function moveNew(e) {
  const d = newDrag;
  if (!d || e.pointerId !== d.pointerId) return;
  d.x = e.clientX;
  d.y = e.clientY;
  if (!d.active) {
    if (Math.hypot(d.x - d.startX, d.y - d.startY) < 6) return;
    d.active = true;
    if (!metrics.columnWidth || frames.size !== cards.size) layout();
    d.ghost = h('div', { class: 'pal ghost' }, badge({ icon: d.item.icon, colorHex: d.item.color }, true), h('span', {}, d.item.label));
    document.body.append(d.ghost);
    document.body.classList.add('is-dragging');
    $('grid').append(dropLine);
    const loop = () => { if (!newDrag?.active) return; scrollNearEdge(newDrag.y); updateNew(); requestAnimationFrame(loop); };
    loop();
  }
  e.preventDefault();
  updateNew();
}
function endNew(e) {
  const d = newDrag;
  if (!d || (e && e.pointerId !== d.pointerId)) return;
  newDrag = null;
  window.removeEventListener('pointermove', moveNew);
  window.removeEventListener('pointerup', endNew);
  window.removeEventListener('pointercancel', endNew);
  if (!d.active) return;
  d.ghost.remove();
  document.body.classList.remove('is-dragging');
  dropLine.hidden = true;
  dropLine.remove();
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 50);
  if (e?.type === 'pointerup' && d.target) addSection(d.item, d.target);
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (drag?.active) endDrag(true);
  if (newDrag?.active) endNew(null);
});

// --- Grille en colonnes ---
let layoutFrame = 0;
function scheduleLayout() {
  cancelAnimationFrame(layoutFrame);
  layoutFrame = requestAnimationFrame(layout);
}

function layout() {
  const grid = $('grid'), width = grid.clientWidth;
  if (!width || !state.config) return;   // rien à placer tant que la configuration n'est pas chargée
  const gap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--grid-gap')) || 16;
  const fixed = general().columns;
  // Même avec un nombre fixe, une colonne ne descend jamais sous 260 px.
  const columns = fixed > 0 ? Math.min(fixed, Math.max(1, Math.floor((width + gap) / (260 + gap))))
    : Math.min(4, Math.max(1, Math.floor((width + gap) / (330 + gap))));
  const columnWidth = (width - (columns - 1) * gap) / columns;
  Object.assign(metrics, { columns, columnWidth, gap });
  const heights = new Array(columns).fill(0);
  frames.clear();
  const items = visible().filter((s) => cards.has(s.id)).map((s) => ({ s, card: cards.get(s.id), span: Math.min(Math.max(1, s.span), columns) })).filter((x) => x.card);
  for (const item of items) item.card.style.width = `${columnWidth * item.span + gap * (item.span - 1)}px`;
  // Toutes les mesures d'abord, puis toutes les positions : une seule mise en page, au lieu d'une par carte.
  for (const item of items) Object.assign(item, { height: item.card.offsetHeight, width: item.card.offsetWidth });
  for (const { s, card, span, height, width } of items) {
    let col, y;
    if (s.column >= 0) {
      // Colonne choisie par l'utilisateur (ramenée dans la grille si l'écran a moins de colonnes).
      col = Math.min(s.column, columns - span);
      y = Math.max(...heights.slice(col, col + span));
    } else {
      // Pas encore placée à la main : la colonne la moins remplie.
      col = 0;
      y = Infinity;
      for (let start = 0; start <= columns - span; start++) {
        const top = Math.max(...heights.slice(start, start + span));
        if (top < y - 0.5) { y = top; col = start; }
      }
    }
    const x = col * (columnWidth + gap);
    frames.set(s.id, { x, y, w: width, h: height, col, span });
    if (drag?.active && drag.id === s.id) card.style.transform = dragTransform();   // elle suit le pointeur
    else card.style.transform = `translate(${x}px, ${y}px)`;
    for (let i = col; i < col + span; i++) heights[i] = y + height + gap;
  }
  grid.style.height = `${Math.max(0, Math.max(...heights) - gap)}px`;
  requestAnimationFrame(() => grid.classList.add('ready'));
}
const observer = new ResizeObserver(scheduleLayout);
new ResizeObserver(scheduleLayout).observe($('grid'));

// --- Démarrage ---
const app = {
  user: null,
  sharedKeys: {},
  display: false,   // mode affichage (écran mural)
  startDisplay,
  viewing: null,   // { id, name } quand un administrateur consulte le profil d'un autre, en lecture seule
  version: '',
  build: '',
  state, commit, withUndo, saveNow, loadSection, refreshAll, restartTimer, renderAll, currentPage, openNotices: () => noticesDialog(),
  /** Réglages remplacés d'un coup (importation, réinitialisation, retour à une version) ; `message` : on propose d'annuler. */
  async replaceConfig(answer, message = '') {
    const { before, ...kept } = answer;
    if (message && before) showToast(message, undoLabel(), async () => { try { await app.replaceConfig(await api('/api/config/versions', { method: 'POST', body: { restore: before } })); refreshSettings(); } catch (error) { showNotice(error.message); } });
    answer = kept;
    takeConfig(answer);
    renewCopy('/api/config', answer);
    state.data.clear();
    state.signatures.clear();
    dataChanged();
    renderAll();
    restartTimer();
    refreshAll();
  },
};

/**
 * Adresse « ?voir=<profil> » : un administrateur consulte le tableau de bord d'un autre profil.
 * Tout est en lecture seule, et un bandeau le rappelle en permanence.
 */
async function enterViewMode() {
  const id = new URLSearchParams(location.search).get('voir');
  if (!id || id === app.user.id || app.user.role !== 'admin') return;
  let target;
  try { target = (await api('/api/users')).find((u) => u.id === id); } catch { return; }
  if (!target) return;
  app.viewing = { id: target.id, name: target.name };
  viewProfile(target.id);
  document.body.classList.add('viewing');
  const leave = () => { location.href = location.pathname; };
  $('view-banner').hidden = false;
  $('view-banner').replaceChildren(icon('users'), h('span', { class: 'grow' }, t('Profil de {0} — lecture seule. Rien de ce que vous faites ici ne modifie ses réglages.', target.name)),
    h('button', { class: 'btn primary', onClick: leave }, 'Revenir à mon profil'));
}

/** Pastille du compte, en haut à droite : initiale du nom, menu du compte. */
function renderUserButton() {
  const button = $('btn-user');
  button.hidden = false;
  button.textContent = app.user.name.charAt(0).toUpperCase();
  button.setAttribute('aria-haspopup', 'menu');
  const update = app.sharedKeys?.update;
  const unseen = app.viewing ? 0 : state.unseen, news = unseen ? tn(unseen, '{0} nouvelle notification', '{0} nouvelles notifications') : '';
  button.title = [update ? t('{0} — Lookout {1} est disponible', app.user.name, update.version) : app.user.name, news].filter(Boolean).join(' — ');
  button.setAttribute('aria-label', [t('Compte'), news].filter(Boolean).join(', '));
  button.classList.toggle('has-update', Boolean(update));
  button.classList.toggle('has-news', unseen > 0);
  // Sur un téléphone, la barre ne garde que l'essentiel : le reste se trouve dans ce menu (voir app.css, « Téléphone »).
  const phone = () => matchMedia('(max-width: 560px)').matches;
  button.onclick = () => openMenu(button, app.viewing ? [
    { heading: app.user.name },
    { label: 'Revenir à mon profil', icon: icon('back'), action: () => { location.href = location.pathname; } },
    '-',
    { label: 'Se déconnecter', icon: icon('signout'), action: signOut },
  ] : [
    { heading: app.user.name },
    app.sharedKeys?.update && { label: t('Lookout {0} est disponible', app.sharedKeys.update.version), detail: 'Voir ce qui change', icon: icon('download'), action: () => window.open(app.sharedKeys.update.url, '_blank', 'noopener') },
    app.sharedKeys?.update && '-',
    phone() && { label: state.saved.length ? t('À lire plus tard ({0})', state.saved.length) : 'À lire plus tard', icon: sfIcon('bookmark.fill'), action: savedDialog },
    phone() && displayed().some(hasArticles) && { label: 'Tout voir sur cette page', icon: icon('list'), action: browsePage },
    { label: state.unseen ? t('Notifications ({0})', state.unseen) : 'Notifications', icon: icon('bell'), action: noticesDialog },
    { label: 'Historique de lecture', icon: icon('history'), action: historyDialog },
    !app.viewing && { label: state.podcastQueue.length ? t('Balado ({0})', state.podcastQueue.length) : 'Balado', icon: sfIcon('headphones'), action: podcastDialog },
    phone() && !app.viewing && state.config.year?.enabled && { label: 'L’année', icon: sfIcon('calendar'), action: enterYear },
    phone() && { label: 'Organiser', icon: icon('grid'), action: () => setEditing(!state.editing) },
    phone() && { label: 'Réglages', icon: icon('gear'), action: () => openSettings(app) },
    phone() && '-',
    { label: 'Mon compte…', icon: icon('user'), action: () => openSettings(app, { tab: 'account' }) },
    { label: 'Mode affichage', icon: sfIcon('desktopcomputer'), action: () => startDisplay() },
    !matchMedia('(pointer: coarse)').matches && { label: 'Raccourcis clavier', icon: icon('key'), action: shortcutsDialog },
    app.user.role === 'admin' && { label: 'Profils…', icon: icon('users'), action: () => openSettings(app, { tab: 'users' }) },
    '-',
    { label: 'Se déconnecter', icon: icon('signout'), action: signOut },
  ]);
}

// --- Raccourcis clavier ---
// Le troisième élément marque les raccourcis à une seule touche, qu'on peut désactiver.
const SHORTCUTS = [[['/'], 'Rechercher dans les articles et les agendas', true], [['⌘', 'K'], 'Rechercher (Ctrl+K sous Windows et Linux)'], [['R'], 'Actualiser les sections', true],
  [['E'], 'Organiser le tableau de bord', true], [['T'], 'Tout voir sur la page', true], [['M'], 'Tout marquer comme lu sur la page', true], [['L'], 'Ouvrir « À lire plus tard »', true], [['H'], 'Ouvrir l’historique de lecture', true], [['N'], 'Ouvrir le journal des notifications', true], [['J', 'K'], 'Article suivant ou précédent', true], [['O'], 'Ouvrir l’article', true], [['V'], 'Lire l’article ici', true], [['C'], 'Couverture complète d’une nouvelle de L’essentiel', true], [['S'], 'Garder l’article, ou le retirer', true], [['B'], 'Ajouter l’article au balado, ou l’en retirer', true], [['U'], 'Marquer l’article comme lu ou non lu', true], [['1', '…', '9'], 'Aller à la page de ce rang', true], [['←', '→'], 'Page précédente ou suivante'],
  [['⌘', ','], 'Ouvrir les réglages'], [['?'], 'Afficher cette aide', true], [['Échap'], 'Fermer une fenêtre, quitter le mode affichage']];
function shortcutsDialog() {
  if (hasOverlay()) return;
  openDialog((close) => [h('h3', {}, 'Raccourcis clavier'),
    h('dl', { class: 'shortcuts' }, SHORTCUTS.filter(([, , single]) => !single || general().singleKeys !== false).map(([keys, label]) => [h('dt', {}, keys.map((k) => (k === '…' ? h('span', {}, '…') : h('kbd', {}, k)))), h('dd', {}, label)])),
    h('p', {}, general().singleKeys !== false ? 'Les raccourcis à une seule touche se désactivent dans Réglages → Général.' : 'Les raccourcis à une seule touche sont désactivés (Réglages → Général).'),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary', onClick: close }, 'Fermer'))]);
}

// Se déplace-t-on au clavier ? Une flèche ne doit alors pas arracher la page sous l'élément où l'on se trouve. Après un clic,
// un lien garde aussi le focus, mais on n'y « est » pas : les flèches changent de page comme d'habitude.
let tabbing = false;
document.addEventListener('keydown', (e) => { if (e.key === 'Tab') tabbing = true; }, true);
document.addEventListener('pointerdown', () => { tabbing = false; }, true);

$('btn-refresh').append(icon('refresh'));
$('btn-edit').append(icon('grid'));
$('btn-settings').append(icon('gear-bold'));
$('btn-refresh').addEventListener('click', () => refreshAll());
$('btn-edit').addEventListener('click', () => setEditing(!state.editing));
$('btn-settings').addEventListener('click', () => openSettings(app));
$('btn-saved').addEventListener('click', savedDialog);
$('btn-podcast').addEventListener('click', podcastDialog);
$('btn-year').addEventListener('click', enterYear);
$('btn-readall').append(icon('check-on'));
$('btn-readall').addEventListener('click', markPageRead);
$('btn-all').append(icon('list'));
$('btn-all').addEventListener('click', browsePage);
$('btn-search').append(icon('search'));
$('btn-search').addEventListener('click', searchDialog);
$('display-exit').addEventListener('click', stopDisplay);
document.addEventListener('keydown', (e) => {
  // defaultPrevented : cet Échap vient de fermer une fenêtre (ui.js), il ne quitte pas aussi le mode affichage
  if (e.key === 'Escape' && app.display && !e.defaultPrevented && !hasOverlay() && !document.fullscreenElement) return stopDisplay();
  if (hasOverlay() || e.target.matches?.('input, textarea, select')) return;
  if (!state.config || yearPage) return;   // les raccourcis sont ceux du tableau de bord
  const chord = e.metaKey || e.ctrlKey, single = !chord && !e.altKey && general().singleKeys !== false;
  if ((e.key === '/' && single) || (e.key === 'k' && chord)) { e.preventDefault(); if (!app.display) searchDialog(); }
  if (e.key === ',' && chord) { e.preventDefault(); openSettings(app); }
  if (e.key === 'r' && single) refreshAll();
  if (chord || e.altKey || app.display) return;
  // Pages, de proche en proche : avec les flèches, depuis les onglets, ou quand on ne se déplace pas au clavier dans la page.
  const list = pages(), at = list.findIndex((p) => p.id === currentPage()), onTabs = $('pages').contains(document.activeElement);
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (step && list.length > 1 && (onTabs || (single && (!tabbing || document.activeElement === document.body)))) {
    e.preventDefault();
    showPage(list[(at + step + list.length) % list.length].id);
    if (onTabs) $('pages').querySelector('[aria-current]')?.focus();
  }
  if (!single) return;
  if (/^[?cemtlhnjkosuv]$/.test(e.key)) e.preventDefault();   // la lettre ne s'écrit pas dans le champ d'une fenêtre qui vient de s'ouvrir
  if (e.key === '?') shortcutsDialog();
  if (e.key === 'e' && !app.viewing) setEditing(!state.editing);
  if (e.key === 'm' && !app.viewing) markPageRead();
  if (e.key === 't') browsePage();
  if (e.key === 'l' && !app.viewing) savedDialog();
  if (e.key === 'h' && !app.viewing) historyDialog();
  if (e.key === 'n') noticesDialog();
  if (e.key === 'j' || e.key === 'k') { e.preventDefault(); stepArticle(e.key === 'j' ? 1 : -1); }
  const here = ['b', 'c', 'o', 's', 'u', 'v'].includes(e.key) && !app.viewing && focusedArticle();
  if (here && e.key === 'c' && (here.article.story || coverage(here.article, here.section))) storyDialog(here.article, here.section);
  if (here && e.key === 'o') document.activeElement.closest('.article-row')?.querySelector('.row-link')?.click();   // le titre, pas le bouton qui a le focus
  if (here && e.key === 'v' && readable(here.article)) readArticle(here.article, here.section);
  if (here && e.key === 's' && here.article.link) toggleSaved(here.article, here.section);
  if (here && e.key === 'b' && here.article.link) togglePodcast(here.article, here.section);
  if (here && e.key === 'u') setRead(idsOf(here.article), !isReadIn(state.readIDs, here.article));
  if (/^[1-9]$/.test(e.key) && list[Number(e.key) - 1] && list.length > 1) showPage(list[Number(e.key) - 1].id);
});

// --- Ouverture ---
/** Rien n'est à personne : l'écran de connexion (ou la création de l'administrateur) suit le thème de l'appareil. */
function plainTheme() { Object.assign(document.documentElement.dataset, { theme: darkQuery.matches ? 'dark' : 'light', tinted: 'true' }); }
/** Section reçue avec l'ouverture de la page. */
function takeSection(id, payload) {
  const s = section(id);
  if (!s) return;
  state.signatures.set(id, signatureOf(s));
  noteRead(payload.articles);
  state.data.set(id, payload);
  if (payload.articles) readAtLoad.set(id, new Set(state.readIDs));
  // Servie depuis le cache pendant que le serveur interroge les sources : on revient la chercher sous peu.
  if (payload.refreshing) setTimeout(() => { const now = section(id); if (state.data.get(id) === payload && !state.loading.has(id) && now && !asleep(now)) loadSection(id); }, Math.max(1500, payload.nextUpdateAt - Date.now()));
}
/**
 * La page telle qu'elle était la dernière fois sur cet appareil, montrée tout de suite : le serveur confirmera ou corrigera. Rien de
 * plus n'est fait avant sa réponse. `answered()` : la réponse est-elle déjà là ? Sur le réseau de la maison, elle arrive souvent avant
 * que la copie soit lue : la page n'est alors dessinée qu'une fois, avec les données du serveur.
 */
async function showKept(answered = () => false) {
  const kept = await fromCopy(['/api/auth/state', '/api/config', '/api/about', '/api/shared-keys']);
  if (!kept || app.user || answered()) return false;
  const [auth, config, about, keys] = kept;
  if (!auth.user || auth.user.mustChangePassword || auth.user.id !== remembered('lookout.copieDe') || !Array.isArray(config.sections) || config.general?.onboarded === false) return false;
  if ((/\/v\/([0-9a-f]{12})\//.exec(import.meta.url)?.[1] ?? about.build) !== about.build) return false;   // gardé par une autre version
  app.user = auth.user;
  app.sharedKeys = keys;
  app.version = about.version;
  app.build = about.build;
  takeConfig(config);
  fromDevice = true;
  takeReads(true);
  takeGestes();   // avant qu'un geste fait ici n'écrive la liste : ceux d'avant repartiront avec lui
  const list = visible().filter((s) => !LOCAL_KINDS.has(s.kind) && s.kind !== 'hass' && s.kind !== 'mail');
  await Promise.all(list.map(async (s) => { const [payload] = await fromCopy([`/api/section/${encodeURIComponent(s.id)}`]) ?? []; if (payload && !state.data.has(s.id)) takeSection(s.id, { ...payload, refreshing: false, nextUpdateAt: 0 }); }));
  state.loading.add('ouverture');   // « Actualisation… », en attendant la réponse
  renderUserButton();
  renderAll();
  return true;
}

(async () => {
  let shown = null;   // la page d'avant, si l'on a pu la montrer
  try {
    language = ['fr', 'en'].includes(remembered('lookout.langue')) ? remembered('lookout.langue') : resolveLang('auto', navigator.languages ?? [navigator.language]);
    document.documentElement.lang = language;
    const viewed = new URLSearchParams(location.search).has('voir'), left = viewed ? [] : waiting(localStore()), tickets = left.map((x) => x.ticket).filter(Boolean);
    const early = globalThis.lookoutStart?.lang === language && !left.length ? globalThis.lookoutStart.answer : null;
    const asked = api(`/api/start?${new URLSearchParams({ page: state.page ?? '', ...(tickets.length ? { tickets: tickets.join(',') } : {}) })}`, { early });
    let answered = false;
    asked.then(() => { answered = true; }, () => {});
    if (!viewed && !left.length) shown = showKept(() => answered).catch(() => false);
    let start;
    try { start = await asked; } catch (error) {
      if (!error.offline || !await shown) throw error;
      offlineSince ??= Date.now();   // le serveur ne répond pas : la page d'avant reste là
      start = null;
    }
    shown = await shown;
    fromDevice = false;
    state.loading.delete('ouverture');
    // Qui est là ? Sans session, on affiche la connexion (ou la création de l'administrateur) et on s'arrête.
    if (start && !start.auth.user) {
      await forgetDevice();
      if (shown) return location.reload();
      plainTheme();
      return showAuth(start.auth);
    }
    // Mot de passe provisoire donné par un administrateur : on choisit le sien avant d'aller plus loin.
    if (start?.auth.user.mustChangePassword) {
      if (shown) { await forgetDevice(); return location.reload(); }
      plainTheme();
      return showPasswordChange(start.auth.user);
    }
    if (start) {
      // Un autre profil sur cet appareil : la copie du précédent n'est pas la sienne.
      if (remembered('lookout.copieDe') && remembered('lookout.copieDe') !== start.auth.user.id) { await forgetDevice(); if (shown) return location.reload(); }
      app.user = start.auth.user;
      remember('lookout.copieDe', app.user.id);
      app.sharedKeys = start.sharedKeys;   // clés d'API fournies par l'administrateur : { tomtomKey: true, … }
    }
    whenSignedOut(() => location.reload());
    renderUserButton();
    await enterViewMode();
    // Un autre profil : ses réglages remplacent les nôtres, et rien de ce qui suit ne concerne cet appareil.
    const config = app.viewing ? await api('/api/config') : start?.config;
    if (start) {
      app.version = start.about.version;
      // Version de l'interface réellement chargée : elle est dans l'adresse de ce script (« /v/<empreinte>/app.js »).
      app.build = /\/v\/([0-9a-f]{12})\//.exec(import.meta.url)?.[1] ?? start.about.build;
      if (app.build !== start.about.build && offlineSince === null) checkVersion(true);   // page plus ancienne que le serveur : on se met à jour
      renderUserButton();   // une nouvelle version à signaler ?
    }
    const { notices, received } = config ? split(config) : { notices: [], received: [] };
    if (shown && config) reconcile(config, { quiet: true }); else if (config) takeConfig(config);
    if (!app.viewing) {
      for (const [id, payload] of Object.entries(start?.sections ?? {})) takeSection(id, payload);
      dataChanged();
      resumePending(left, offlineSince === null ? received : []);
      takeReads(offlineSince !== null);
      flushRead();
      takeGestes();
    }
    // Articles gardés, et repère à partir duquel suivre ce qui change sur les autres appareils.
    sync();
    // La liste « à lire plus tard » et l'état de lecture viennent de là quand le serveur ne répond pas ; en temps normal, la copie est ainsi tenue à jour.
    if (!app.viewing) api('/api/saved').then((list) => { if (offlineSince !== null) applySaved(withGestes(list), false); }).catch(() => {});
    if (!app.viewing) api('/api/podcast/queue').then(applyPodcastQueue).catch(() => {});
    if (notices.length) showToast(notices.join(' '), 'OK', () => {}, { persistent: true });
    if (!app.viewing) googleFollowUp();
    // Profil tout neuf : quelques questions pour remplacer le tableau de bord d'exemple par le sien.
    if (!app.viewing && !app.display && state.config.general.onboarded === false) runOnboarding(app);
    // Copie pour lire hors connexion, et mise à jour du service worker avec l'application.
    if (!app.viewing) keepCopy(copyHere(general())).then(() => navigator.serviceWorker?.getRegistration()).then((registration) => registration?.update()).catch(() => {});
    if (new URLSearchParams(location.search).has('affichage')) startDisplay({ fullscreen: false });
    renderAll();
    restartTimer();
    catchUp();
    updatePageCounts();
    openAsked();
    askedToKeep();
  } catch (error) {
    $('empty').hidden = false;
    $('empty').replaceChildren(h('div', { class: 'error-state' }, icon('offline'), h('span', {}, error.message),
      h('button', { class: 'btn', onClick: () => location.reload() }, 'Réessayer')));
  }
})();
