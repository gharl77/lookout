// Lookout — réglages : sections (liste + éditeur), général, données.
import { h, raw, icon, sfIcon, badge, fmt, SF_NAMES, t, tn, api, passkeysOffered, createPasskey, passkeyDismissed, registerWorker, keepCopy, copyHere, copyOffered, openMenu, openPopover, openDialog, confirmDialog, keepFocus, refill, copyText } from './ui.js';
import { signOut } from './auth.js';
import { getLang } from './i18n.js';
import { KINDS, SWATCHES, FEED_CATALOG, catalogSources, LEAGUES, PROVIDER_LABELS, REFRESH_CHOICES, template, feedSource, league as newLeague, commuteRoute, calendarSource, REMIND_CHOICES, HYDRO_OFFERS, HYDRO_RADIUS, seedSection, hassEntity, stockSymbol, YOUTUBE_REFRESH, newPage, uuid, SECRET_MASK, MIN_PASSWORD, digestRole,
  categorySection, youtubeSection, youtubeFeedURL, youtubeChannelID, parseSubscriptions, SUMMARY_MODELS, searcher, completeURL, parseOPML, buildOPML, sectionFromFeeds, movePageIn, removePageFrom, LIMITS, linkItem, imageItem, mailAccount, LOCAL_KINDS, GLANCE_ITEMS, NOTICE_KINDS, PODCAST_VOICES, PODCAST_LENGTHS, PODCAST_KEEP, YEAR_COUNTS, fold } from './shared.js';
import { searchFeeds, followDialog } from './finder.js';
import { moreEditors } from './settings-more.js';

let closeCurrent = null, renderCurrent = null;
/** Réglages changés par un autre appareil : la fenêtre ouverte les montre, sauf si l'on est en train d'y écrire. */
export function refreshSettings() { renderCurrent?.(); }

/**
 * Menu « Ajouter une section » : les types de section, YouTube, puis les catégories de fils prêtes à l'emploi.
 * `add(section)` reçoit la section créée (titre déjà dans la langue de l'interface).
 */
function addSectionMenu(anchor, add) {
  const lang = document.documentElement.lang;
  const ready = (s) => { s.title = t(s.title); add(s); };
  openMenu(anchor, [
    { label: 'Suivre un site ou un sujet…', detail: 'L’adresse d’un site suffit : Lookout trouve son fil', icon: icon('search'), action: () => followDialog(add) },
    '-',
    ...Object.entries(KINDS).map(([kind, k]) => ({ label: k.label, detail: k.detail, icon: sfIcon(k.icon), action: () => ready(template(kind)) })),
    { label: 'YouTube', detail: 'Dernières vidéos de vos chaînes et abonnements', icon: sfIcon('film.fill'), action: () => ready(youtubeSection()) },
    '-',
    { label: 'Fils par catégorie…', detail: 'Films, séries, culture, science, jeux vidéo…', icon: sfIcon('tag.fill'), action: () => openMenu(anchor, [
      { heading: 'Section prête à l’emploi' },
      ...FEED_CATALOG.map((c) => ({ label: c.name, icon: sfIcon(c.icon), action: () => ready(categorySection(c, lang)) }))]) },
  ]);
}

export function openSettings(app, { sectionID = null, tab = null } = {}) {
  if (app.viewing) return;   // profil d'un autre, en lecture seule : aucun réglage à modifier
  closeCurrent?.();
  const config = () => app.state.config;
  // `nav` ne compte que sur un petit écran : on y voit d'abord la liste des rubriques, puis la rubrique choisie.
  const ui = { tab: tab ?? 'sections', selected: sectionID ?? config().sections[0]?.id ?? null, detail: Boolean(sectionID), nav: !tab && !sectionID, query: '' };
  const root = h('div', { class: 'settings-root', style: { display: 'contents' } });
  const commit = () => app.commit();

  // --- Contrôles de formulaire ---
  const group = (title, rows, footer) => h('div', { class: 'group' }, title && h('h3', {}, title),
    h('div', { class: 'box' }, rows), footer && h('p', {}, footer));
  const line = (label, ...control) => h('div', { class: 'line' }, h('span', { class: 'lbl' }, label), h('div', { class: 'ctl' }, control));
  /** Une fois la saisie finie, l'adresse est complétée (« ledevoir.com » -> « https://ledevoir.com »). */
  const completeOn = (obj, key) => (e) => {
    const full = completeURL(e.target.value);
    if (full !== e.target.value) { e.target.value = obj[key] = full; commit(); }
  };
  const text = (obj, key, { placeholder = '', mono = false, bare = true, label, onInput, type = 'text', url = false, max = null } = {}) =>
    h('input', { class: `field${bare ? ' bare' : ''}${mono ? ' mono' : ''}`, type, value: obj[key] ?? '', placeholder, 'aria-label': label ?? placeholder, maxlength: max,
      autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
      inputmode: url ? 'url' : null, onChange: url ? completeOn(obj, key) : null,
      onInput: (e) => { obj[key] = e.target.value; commit(); onInput?.(); } });
  // Clés, jetons et mots de passe d'un service : cachés pendant la saisie, avec un bouton pour les montrer. Ce ne sont pas
  // des champs « password » : le navigateur proposerait d'enregistrer la clé comme mot de passe de Lookout.
  const CAN_HIDE = CSS.supports('-webkit-text-security', 'disc');
  function secretField(props, { hidden = true } = {}) {
    const input = h('input', { class: `field bare mono${hidden ? ' secret' : ''}`, type: hidden && !CAN_HIDE ? 'password' : 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',
      'data-1p-ignore': '', 'data-lpignore': 'true', 'data-bwignore': '', 'data-form-type': 'other', ...props,
      onFocus: (e) => { if (e.target.value === SECRET_MASK) e.target.select(); } });
    const label = t(props['aria-label'] ?? props.placeholder ?? '');
    const eye = h('button', { class: 'icon-btn', type: 'button', 'aria-pressed': 'false', title: 'Afficher', 'aria-label': t('Afficher : {0}', label), onClick: () => {
      const show = eye.getAttribute('aria-pressed') !== 'true';
      eye.setAttribute('aria-pressed', String(show));
      input.classList.toggle('secret', !show);
      if (!CAN_HIDE) input.type = show ? 'text' : 'password';
      eye.replaceChildren(icon(show ? 'hide' : 'show'));
    } }, icon('show'));
    const refresh = () => { eye.hidden = !hidden || !input.value || input.value === SECRET_MASK; };   // le masque n'a rien à montrer
    input.addEventListener('input', refresh);
    refresh();
    return { input, refresh, box: [input, eye] };
  }
  /** Secret d'une section. Une fois enregistré, il ne reste ici que le masque : le champ le montre dès qu'on le quitte. */
  const secret = (obj, key, { placeholder = '', label, hidden = true, ...props } = {}) => {
    const { input, refresh, box } = secretField({ value: obj[key] ?? '', placeholder, 'aria-label': label ?? placeholder, ...props,
      onInput: (e) => { obj[key] = e.target.value.trim(); commit(); },
      onBlur: async () => { await app.saveNow(); if (document.activeElement !== input) { input.value = obj[key] ?? ''; refresh(); } } }, { hidden });
    return box;
  };
  const toggle = (obj, key, { label, rerender = false } = {}) =>
    h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: Boolean(obj[key]), 'aria-label': label,
      onChange: (e) => { obj[key] = e.target.checked; commit(); if (rerender) render(); else refreshList(); } });
  /** `quiet` : un choix passager (dans une fenêtre), qui n'est pas un réglage. */
  const select = (obj, key, options, { rerender = false, label, quiet = false } = {}) => {
    const el = h('select', { class: 'field', 'aria-label': label,
      onChange: (e) => { obj[key] = options[e.target.selectedIndex][0]; if (!quiet) commit(); if (rerender) render(); } },
    options.map(([value, name]) => h('option', { selected: obj[key] === value }, name)));
    return el;
  };
  const seg = (obj, key, options, { rerender = true } = {}) => h('div', { class: 'seg', role: 'group' },
    options.map(([value, name, ic]) => h('button', { 'aria-pressed': String(obj[key] === value),
      onClick: () => { obj[key] = value; commit(); if (rerender) render(); } }, ic && icon(ic), name)));
  const stepper = (obj, key, min, max) => {
    const value = h('b', {}, String(obj[key]));
    const step = (d) => () => { obj[key] = Math.min(max, Math.max(min, Number(obj[key]) + d)); value.textContent = String(obj[key]); commit(); };
    return h('div', { class: 'stepper' }, value, h('div', { class: 'seg' },
      h('button', { 'aria-label': 'Diminuer', onClick: step(-1) }, icon('minus')), h('button', { 'aria-label': 'Augmenter', onClick: step(1) }, icon('plus'))));
  };
  const swatches = (obj, key, onChange) => h('div', { class: 'swatches' },
    SWATCHES.map((c) => h('button', { class: 'swatch', style: { '--c': c }, 'aria-label': t('Couleur {0}', c), 'aria-pressed': String(obj[key].toUpperCase() === c),
      onClick: () => { obj[key] = c; commit(); onChange?.(); render(); } }, obj[key].toUpperCase() === c && icon('check'))),
    h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(obj[key]) ? obj[key] : '#3B82F6', title: 'Couleur personnalisée', 'aria-label': 'Couleur personnalisée',
      onInput: (e) => { obj[key] = e.target.value.toUpperCase(); commit(); onChange?.(); refreshList(); } }));
  /** De quoi parle-t-on ? Le nom d'un élément d'une liste, pour un message. */
  const nameOf = (x) => String([x.name, x.symbol, x.entity, x.host, x.user, x.url].find((v) => v && v !== SECRET_MASK) ?? '').slice(0, 40);
  /** Boutons monter / descendre / supprimer pour un élément d'une liste modifiable. Sa place est cherchée au moment du geste : un autre appareil a pu la changer depuis. */
  const rowControls = (list, item) => {
    const i = list.indexOf(item);
    const move = (offset) => () => {
      const at = list.indexOf(item), to = at + offset;
      if (at >= 0 && list[to]) { [list[at], list[to]] = [list[to], list[at]]; commit(); }
      render();
    };
    const remove = () => {
      app.withUndo(nameOf(item) ? t('Supprimé : {0}', nameOf(item)) : 'Élément supprimé', () => { const at = list.indexOf(item); if (at >= 0) list.splice(at, 1); });
      render();
    };
    return h('div', { class: 'ctrls' },
      h('button', { class: 'icon-btn', title: 'Monter', 'aria-label': 'Monter', disabled: i === 0, onClick: move(-1) }, icon('up')),
      h('button', { class: 'icon-btn', title: 'Descendre', 'aria-label': 'Descendre', disabled: i >= list.length - 1, onClick: move(1) }, icon('down')),
      h('button', { class: 'icon-btn', title: 'Supprimer', 'aria-label': 'Supprimer', onClick: remove }, icon('trash')));
  };
  /** Liste qui a une limite : une fois pleine, l'ajout s'arrête et on dit pourquoi, au lieu de perdre ce qui dépasse. */
  const full = (list, max) => list.length >= max;
  const fullText = (max) => t('C’est le maximum : {0}.', max);
  const fullNote = (list, max) => full(list, max) && h('small', {}, fullText(max));
  /** Liste de sources pleine en cours d'ajout (fils, chaînes) : ce qui dépasse n'est pas ajouté, et on le dit. */
  const fullList = () => t('Cette liste est pleine : {0} éléments.', LIMITS.feeds);
  const sectionsFull = () => full(config().sections, LIMITS.sections) && t('Un profil compte au plus {0} sections.', LIMITS.sections);
  const pagesFull = () => full(config().pages, LIMITS.tabs) && t('Un profil compte au plus {0} pages.', LIMITS.tabs);
  const statusDot = (section, id, enabled) => {
    if (!enabled) return null;
    const payload = app.state.data.get(section.id);
    if (!payload || app.state.loading.has(section.id)) return null;
    const error = payload.sourceErrors?.[id] ?? (payload.updatedAt ? null : payload.error);
    return error ? h('span', { class: 'status-bad', title: error, role: 'img', 'aria-label': t('Erreur : {0}', error) }, icon('warning'))
      : h('span', { class: 'status-ok', title: 'Source fonctionnelle', role: 'img', 'aria-label': 'Source fonctionnelle' }, icon('check-on'));
  };

  const more = moreEditors({ app, config, commit, render: () => render(), group, line, text, toggle, select, secret, rowControls, statusDot, full, fullNote, completeOn, placeSearch, daysRow, noteView: (note) => noteView(note) });

  // --- Éditeur de section ---
  const SPANS = [[1, '1 colonne'], [2, '2 colonnes'], [3, '3 colonnes'], [99, 'Pleine largeur']];
  const INTERVAL_LABELS = { 5: 'Toutes les 5 minutes', 10: 'Toutes les 10 minutes', 15: 'Toutes les 15 minutes', 30: 'Toutes les 30 minutes', 60: 'Toutes les heures', 120: 'Toutes les 2 heures' };
  const intervalLabel = (minutes) => t(INTERVAL_LABELS[minutes] ?? 'Toutes les 30 minutes');
  const ITEMS_LABEL = { transit: 'Lignes par arrêt', wiki: 'Lignes par rubrique', watch: 'Nombre de pages', calendar: "Nombre d'événements", feed: "Nombre d'articles", api: "Nombre d'articles", sports: 'Nombre de matchs', commute: 'Nombre de trajets', releases: 'Nombre de sorties', hass: "Nombre d'entités", stocks: 'Nombre de cours', standings: 'Meneurs par catégorie', links: 'Adresses affichées', image: 'Images affichées', notes: 'Éléments affichés', mail: 'Messages affichés', hydro: 'Lignes par rubrique', top: 'Nombre de nouvelles', gas: 'Stations affichées', media: 'Titres par rubrique', metrics: 'Mesures affichées' };

  function iconPicker(s) {
    return h('button', { class: 'btn', 'aria-label': 'Choisir une icône', onClick: (e) => openPopover(e.currentTarget, (close) =>
      h('div', { class: 'icon-grid', style: { '--c': s.colorHex } }, SF_NAMES.map((name) =>
        h('button', { 'aria-label': name, 'aria-pressed': String(name === s.icon), 'data-focus': name === s.icon ? '' : null, onClick: () => { s.icon = name; commit(); close(); render(); } }, sfIcon(name)))),
    { width: 348 }) }, badge(s, true), icon('down'));
  }

  function commonGroup(s) {
    const title = text(s, 'title', { label: 'Titre', onInput: refreshList });
    title.value = t(s.title);   // un titre d'origine (« Météo ») suit la langue de l'interface, comme sur la carte
    return group(KINDS[s.kind].label, [
      line('Titre', title),
      line('Icône', iconPicker(s)),
      line('Couleur', swatches(s, 'colorHex')),
      line('Afficher dans le tableau de bord', toggle(s, 'enabled', { label: 'Afficher dans le tableau de bord' })),
      line('Largeur', select(s, 'span', SPANS, { label: 'Largeur' })),
      line('Page', pageSelect(s)),
      !['weather', 'photos', 'search'].includes(s.kind) && !(s.kind === 'notes' && s.notes.mode === 'note') && line(ITEMS_LABEL[s.kind], stepper(s, 'maxItems', 1, s.kind === 'standings' ? 10 : 40)),
      more.whenRows(s),
      // Après le changement, on redemande la section : le serveur applique tout de suite le nouvel intervalle.
      !LOCAL_KINDS.has(s.kind) && line('Interroger les sources', h('span', { onChange: () => app.saveNow().then(() => app.loadSection(s.id)) }, select(s, 'refreshMinutes',
        [[0, t('Par défaut ({0} min)', s.kind === 'feed' && s.feed.youtube ? YOUTUBE_REFRESH : config().general.refreshMinutes)], ...REFRESH_CHOICES.map((m) => [m, intervalLabel(m)])], { label: 'Interroger les sources' }))),
    ], more.whenNote(s) ?? KINDS[s.kind].detail);
  }

  /** Choix de la page d'une section ; la dernière entrée crée une page et y place la section. */
  function pageSelect(s) {
    const list = config().pages;
    return h('select', { class: 'field', 'aria-label': 'Page', onChange: async (e) => {
      if (e.target.value !== '+') { s.page = e.target.value; s.column = -1; commit(); return render(); }
      const name = !pagesFull() && await askText('Nouvelle page', 'Nom de la page', 'Créer');
      if (name) { const page = newPage(name.slice(0, 40)); list.push(page); s.page = page.id; s.column = -1; commit(); }
      render();   // annulé : le choix revient à la page actuelle
    } },
    list.map((p) => h('option', { value: p.id, selected: p.id === s.page }, p.name || t('Sans titre'))),
    h('option', { value: '+', disabled: Boolean(pagesFull()), title: pagesFull() || null }, t('Nouvelle page…')));
  }
  /** Jours de la semaine, du lundi au dimanche : des boutons qu'on active un à un. */
  function daysRow(obj, key) {
    const name = (day, weekday) => new Intl.DateTimeFormat(document.documentElement.lang, { weekday, timeZone: 'UTC' }).format(Date.UTC(2026, 10, 1 + day));   // le 1er novembre 2026 est un dimanche
    return h('div', { class: 'seg days', role: 'group', 'aria-label': 'Jours' }, [1, 2, 3, 4, 5, 6, 0].map((day) => h('button', { type: 'button', 'aria-pressed': String(obj[key].includes(day)), 'aria-label': raw(name(day, 'long')), title: raw(name(day, 'long')),
      onClick: (e) => { obj[key] = obj[key].includes(day) ? obj[key].filter((d) => d !== day) : [...obj[key], day].sort(); e.currentTarget.setAttribute('aria-pressed', String(obj[key].includes(day))); commit(); } }, raw(name(day, 'narrow').toUpperCase()))));
  }
  /** Demande un court texte dans une fenêtre. Renvoie le texte, ou null si la fenêtre est fermée. */
  const askText = (title, placeholder, actionLabel) => new Promise((resolve) => {
    let answer = null;
    openDialog((close) => {
      const input = h('input', { class: 'field', placeholder: t(placeholder), 'aria-label': placeholder, maxlength: '40', autofocus: true });
      return h('form', { style: { display: 'contents' }, novalidate: true, onSubmit: (e) => { e.preventDefault(); if (!input.value.trim()) return input.focus(); answer = input.value.trim(); close(); } },
        h('h3', {}, title), input,
        h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onClick: close }, 'Annuler'), h('button', { class: 'btn primary', type: 'submit' }, actionLabel)));
    }, { onClose: () => resolve(answer) });
  });

  /** Marche à suivre pour exporter ses abonnements YouTube depuis Google Takeout. */
  function takeoutHelp() {
    const STEPS = [
      "Ouvrez takeout.google.com, connecté au compte Google que vous utilisez sur YouTube.",
      "Cliquez « Tout désélectionner », en haut de la liste des produits.",
      "Tout en bas de la liste, cochez « YouTube et YouTube Music ».",
      "Sur cette même ligne, cliquez « Toutes les données YouTube incluses », puis « Tout désélectionner », et cochez seulement « abonnements ». Validez.",
      "Cliquez « Étape suivante », puis « Créer une exportation ». Google vous envoie un courriel quand l'archive est prête, d'ordinaire en quelques minutes.",
      "Téléchargez l'archive et ouvrez-la : le fichier se trouve dans Takeout → YouTube et YouTube Music → abonnements → abonnements.csv.",
      "Revenez ici et choisissez ce fichier avec « Importer mes abonnements… ».",
    ];
    openDialog((close) => [h('h3', {}, 'Exporter mes abonnements YouTube'),
      h('ol', { class: 'steps' }, STEPS.map((step) => h('li', {}, step))),
      h('p', {}, "Le fichier ne contient que la liste de vos chaînes. Lookout n'a jamais accès à votre compte Google."),
      h('div', { class: 'actions' },
        h('a', { class: 'btn', href: 'https://takeout.google.com/', target: '_blank', rel: 'noopener noreferrer' }, icon('open'), 'Ouvrir Google Takeout'),
        h('button', { class: 'btn primary', onClick: close }, 'Compris'))], { cls: 'dialog wide' });
  }

  // --- YouTube : les sources sont des chaînes ---
  const youtube = { note: null, busy: false };
  let googleStatus = null, googleNote = null;   // { configured, connected, redirectURI }
  /** Deux façons de tenir la liste des chaînes : à la main (adresse, @nom, fichier Takeout) ou d'après le compte Google. */
  function googleSyncGroup(s) {
    if (!googleStatus) {
      api('/api/google/status').then((status) => { googleStatus = status; }).catch(() => { googleStatus = { configured: false, connected: false }; }).then(() => render());
      return null;
    }
    const o = s.feed, synced = o.youtubeSync && googleStatus.connected;
    const run = async (work, done) => {
      try { await work(); googleNote = done ? { text: t(done), ok: true } : null; } catch (error) { googleNote = { text: error.message, ok: false }; }
      googleStatus = null;
      render();
    };
    const sync = () => run(async () => {
      await app.saveNow();
      const done = await api('/api/youtube/sync', { method: 'POST', body: { section: s.id } });
      await app.replaceConfig(done.config);
      googleNote = { text: t('Abonnements à jour. Chaînes : {0} ; ajoutées : {1} ; retirées : {2}.', done.total, done.added, done.removed), ok: true };
    });
    const note = noteView(googleNote);
    googleNote = null;
    return group('Mes abonnements', [
      line('Liste des chaînes', h('span', {}, synced ? 'Tenue à jour par mon compte Google' : 'Tenue à la main')),
      (googleStatus.configured || note) && h('div', { class: 'line wrap' },
        h('div', {}, note ?? h('span', { class: 'sub-line' }, synced ? t('Synchronisé {0}', fmt.ago(o.youtubeSyncedAt)) : googleStatus.connected ? t('Compte Google relié.') : '')),
        !googleStatus.configured ? null
          : !googleStatus.connected ? h('button', { class: 'btn', onClick: async () => { await app.saveNow(); location.href = `api/google/connect?section=${encodeURIComponent(s.id)}`; } }, icon('link'), 'Relier mon compte Google')
          : [h('button', { class: 'btn', onClick: sync }, icon('refresh'), synced ? 'Synchroniser maintenant' : 'Synchroniser avec mes abonnements'),
            synced && h('button', { class: 'btn', onClick: () => { o.youtubeSync = false; commit(); render(); } }, 'Revenir à la liste manuelle'),
            h('button', { class: 'btn', onClick: () => run(async () => { await api('/api/google/disconnect', { method: 'POST', body: {} }); o.youtubeSync = false; commit(); }, 'Compte Google délié.') }, 'Délier')]),
    ], !googleStatus.configured ? "À la main : ajoutez les chaînes une à une ou importez le fichier de Google Takeout, ci-dessous. La synchronisation avec un compte Google n'est pas offerte sur ce serveur : un administrateur doit d'abord enregistrer un identifiant client Google (Réglages → Clés partagées)."
      : synced ? "La liste suit vos abonnements YouTube : elle est remise à jour une fois par jour, à l'ouverture de Lookout. Les chaînes ajoutées à la main qui ne font pas partie de vos abonnements sont retirées à chaque synchronisation."
        : "À la main : ajoutez les chaînes une à une ou importez le fichier de Google Takeout, ci-dessous. Compte Google : Lookout lit la liste de vos abonnements (lecture seule, rien d'autre) et la tient à jour tout seul.");
  }
  function youtubeSources(s) {
    const list = s.feed.sources, o = s.feed;
    const videosOnly = list.length > 0 && list.every((src) => !youtubeChannelID(src.url) || src.url.includes('playlist_id='));
    const has = (id) => list.some((src) => youtubeChannelID(src.url) === id);
    const say = (text, ok = false) => { youtube.note = { text, ok }; render(); };
    const input = h('input', { class: 'field', placeholder: t('Adresse de la chaîne ou @nom'), 'aria-label': 'Adresse de la chaîne ou @nom', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    const addChannel = async (e) => {
      e.preventDefault();
      if (!input.value.trim() || youtube.busy) return;
      youtube.busy = true;
      try {
        const channel = await api(`/api/youtube/channel?q=${encodeURIComponent(input.value.trim())}`);
        if (has(channel.id)) say(t('{0} est déjà dans la liste.', channel.name));
        else if (full(list, LIMITS.feeds)) say(fullList());
        else { list.push(feedSource(channel.name, youtubeFeedURL(channel.id, videosOnly))); commit(); say(t('Chaîne ajoutée : {0}', channel.name), true); }
      } catch (error) { say(error.message); } finally { youtube.busy = false; }
    };
    const fileInput = h('input', { type: 'file', accept: '.csv,text/csv,text/plain', hidden: true, onChange: async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const channels = parseSubscriptions(await file.text()).filter((c) => !has(c.id));
      if (!channels.length) return say(t("Aucune nouvelle chaîne trouvée dans ce fichier. Il faut le fichier « abonnements.csv » de Google Takeout."));
      // Au-delà de la limite, on ajoute ce qui entre et on dit que la liste est pleine.
      const room = channels.slice(0, Math.max(0, LIMITS.feeds - list.length));
      if (!room.length) return say(fullList());
      for (const c of room) list.push(feedSource(c.name, youtubeFeedURL(c.id, videosOnly)));
      commit();
      say([tn(room.length, '{0} chaîne ajoutée.', '{0} chaînes ajoutées.'), room.length < channels.length && fullList()].filter(Boolean).join(' '), true);
    } });
    const note = noteView(youtube.note);
    youtube.note = null;
    return [googleSyncGroup(s), group('Chaînes', [
      list.map((src) => h('div', { class: 'item' },
        toggle(src, 'enabled', { label: t('Activer {0}', src.name), rerender: true }),
        h('div', { class: 'fields' }, text(src, 'name', { placeholder: 'Nom de la chaîne' })),
        statusDot(s, src.id, src.enabled), rowControls(list, src))),
      h('form', { class: 'line', novalidate: true, onSubmit: addChannel }, input, h('button', { class: 'btn', type: 'submit', disabled: full(list, LIMITS.feeds) }, icon('plus'), 'Ajouter')),
      full(list, LIMITS.feeds) && h('div', { class: 'line' }, fullNote(list, LIMITS.feeds)),
      h('div', { class: 'line wrap' }, h('div', { class: 'grow' }, note),
        h('button', { class: 'info-btn', title: "Comment obtenir le fichier de mes abonnements", 'aria-label': "Comment obtenir le fichier de mes abonnements", onClick: takeoutHelp }, 'i'),
        h('button', { class: 'btn', disabled: full(list, LIMITS.feeds), onClick: () => fileInput.click() }, icon('upload'), 'Importer mes abonnements…'), fileInput),
    ], "Collez l'adresse d'une chaîne (youtube.com/@nom) ou son @nom. Pour reprendre tous vos abonnements d'un coup : sur takeout.google.com, exportez seulement « YouTube » → « abonnements », puis importez ici le fichier abonnements.csv. Aucune clé ni connexion à votre compte Google n'est nécessaire ; la liste ne suit pas vos futurs abonnements."),
    group('Vidéos', [
      line('Lire les vidéos dans Lookout', toggle(o, 'playInline', { label: 'Lire les vidéos dans Lookout' })),
      line('Masquer les Shorts et les directs', h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: videosOnly, disabled: !list.length, 'aria-label': 'Masquer les Shorts et les directs',
        onChange: (e) => { for (const src of list) { const id = youtubeChannelID(src.url); if (id) src.url = youtubeFeedURL(id, e.target.checked); } commit(); render(); } })),
    ], o.sources.length > 60 ? "Avec autant de chaînes, chaque mise à jour interroge YouTube une fois par chaîne : gardez un intervalle d'au moins 30 minutes." : null)];
  }

  // --- Ajouter un fil : l'adresse d'un site ou d'un fil, ou les mots d'un sujet ---
  const finder = { note: null, typed: '', busy: false };
  /** Fichier choisi sur l'appareil, lu comme du texte. */
  const pickFile = (accept, onText) => {
    const input = h('input', { type: 'file', accept, hidden: true, onChange: async (e) => { const file = e.target.files[0]; e.target.value = ''; if (file) onText(await file.text()); } });
    return input;
  };

  function feedSources(s) {
    const list = s.feed.sources;
    const say = (text, ok = false, extra = null) => { finder.note = { text, ok, extra }; render(); };
    const add = (feeds) => {
      const fresh = feeds.filter((f) => !list.some((x) => x.url === f.url));
      if (!fresh.length) return feeds.length ? say(t('{0} est déjà dans la liste.', feeds[0].title ?? feeds[0].name)) : render();
      // Au-delà de la limite, on ajoute ce qui entre et on dit que la liste est pleine.
      const room = fresh.slice(0, Math.max(0, LIMITS.feeds - list.length));
      if (!room.length) return say(fullList());
      for (const f of room) list.push({ ...feedSource(f.title ?? f.name, f.url), ...(f.page ? { page: true } : {}) });
      finder.typed = '';
      commit();
      say([room.length > 1 ? t('{0} fils ajoutés.', room.length) : t('Fil ajouté : {0}', room[0].title ?? room[0].name), room.length < fresh.length && fullList()].filter(Boolean).join(' '), true);
    };
    const input = h('input', { class: 'field', value: finder.typed, placeholder: t('Adresse d’un site ou d’un fil, ou un sujet'), 'aria-label': 'Adresse d’un site ou d’un fil, ou un sujet', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
      onInput: (e) => { finder.typed = e.target.value; } });
    const submit = async (e) => {
      e.preventDefault();
      const typed = input.value.trim();
      if (!typed || finder.busy) return;
      finder.busy = true;
      finder.note = null;
      render();
      try { add(await searchFeeds(typed)); } catch (error) {
        // Un fil momentanément en panne, ou que Lookout ne sait pas reconnaître : on peut l'ajouter tout de même.
        const url = completeURL(typed), anyway = error.suggestion ?? (/^https?:\/\//i.test(url) ? { title: new URL(url).hostname.replace(/^www\./, ''), url } : null);
        say(error.message, false, error.page ? h('button', { class: 'btn small', onClick: () => add([error.page]) }, 'Suivre ses liens')
          : anyway && h('button', { class: 'btn small', onClick: () => add([anyway]) }, 'Ajouter quand même'));
      } finally { finder.busy = false; render(); }
    };
    const opml = pickFile('.opml,.xml,text/xml,text/x-opml', (text) => {
      const feeds = parseOPML(text).flatMap((folder) => folder.feeds);
      if (!feeds.length) return say(t('Aucun fil dans ce fichier. Il faut un fichier OPML, exporté par un lecteur de fils.'));
      add(feeds);
    });
    const note = noteView(finder.note), extra = finder.note?.extra;
    if (!finder.busy) finder.note = null;
    return group('Sources', [
      list.map((src) => h('div', { class: 'item' },
        toggle(src, 'enabled', { label: t('Activer {0}', src.name), rerender: true }),
        h('div', { class: 'fields' }, text(src, 'name', { placeholder: 'Nom de la source' }),
          h('input', { class: 'sub mono', value: src.url, placeholder: 'https://exemple.com/rss', 'aria-label': 'Adresse du fil', inputmode: 'url',
            autocapitalize: 'off', spellcheck: 'false', onChange: completeOn(src, 'url'), onInput: (e) => { src.url = e.target.value; commit(); } }),
          src.page === true && h('small', { class: 'sub-line' }, 'Page sans fil : Lookout suit ses liens d’articles')),
        statusDot(s, src.id, src.enabled), rowControls(list, src))),
      h('form', { class: 'line', novalidate: true, onSubmit: submit }, input, h('button', { class: 'btn', type: 'submit', disabled: finder.busy || full(list, LIMITS.feeds) }, finder.busy ? h('span', { class: 'spinner' }) : icon('plus'), 'Ajouter')),
      full(list, LIMITS.feeds) && h('div', { class: 'line' }, fullNote(list, LIMITS.feeds)),
      (note || extra) && h('div', { class: 'line wrap' }, h('div', { class: 'grow' }, note), extra),
      h('div', { class: 'line wrap' },
        // Catalogue en deux temps : la catégorie, puis ses fils (dans la langue de l'interface d'abord).
        h('button', { class: 'btn', onClick: (e) => {
          const anchor = e.currentTarget, lang = document.documentElement.lang;
          openMenu(anchor, [{ heading: 'Catégories' }, ...FEED_CATALOG.map((c) => ({ label: c.name, icon: sfIcon(c.icon), action: () => openMenu(anchor, [
            { heading: c.name },
            // Une suggestion qui en amène une autre (TVA Nouvelles et sa liste en continu) reste offerte tant qu'il en manque une.
            ...[...c.feeds].sort((x, y) => (y[2] === lang) - (x[2] === lang)).map((feed) => {
              const missing = catalogSources(feed).filter((source) => !list.some((x) => x.url === source.url));
              return { label: feed[0], disabled: !missing.length || list.length + missing.length > LIMITS.feeds, action: () => { list.push(...missing); commit(); render(); } };
            })]) }))]);
        } }, 'Suggestions', icon('down')),
        h('button', { class: 'btn', disabled: full(list, LIMITS.feeds), onClick: () => opml.click() }, icon('upload'), 'Importer un OPML…'), opml),
    ], "Collez l'adresse d'un site : Lookout trouve son fil. Celle d'un fil RSS, Atom ou JSON, d'un compte Mastodon ou Bluesky, d'un dépôt GitHub ou d'un balado convient aussi. Quelques mots (« Canadiens de Montréal ») donnent un fil d'actualité sur ce sujet. L'ordre des sources sert à alterner les articles.");
  }

  /** `part` : « feed » (fils), « api », « top » (L'essentiel, qui a son propre ordre et sa propre période) ou « letters » (infolettres). */
  function articleDisplay(s, part) {
    const o = s.feed, isFeed = part !== 'api', letters = part === 'letters';
    return [
      group('Affichage', [
        line('Présentation', select(o, 'layout', [['list', 'Liste'], ['headline', 'À la une'], ['grid', 'Vignettes'], ['compact', 'Titres seulement']], { rerender: true, label: 'Présentation' })),
        part === 'feed' && line('Ordre', select(o, 'ordering', [['newest', "Plus récents d'abord"], ['balanced', 'Alterner entre les sources'], ...(o.youtube ? [] : [['covered', 'Les plus couvertes d’abord']])], { label: 'Ordre' })),
        o.layout !== 'compact' && line('Images', toggle(o, 'showImages', { label: 'Images' })),
        o.layout !== 'compact' && line(letters ? 'Début du message (JMAP)' : isFeed ? 'Résumé' : 'Sous-titre', toggle(o, 'showSummary', { label: letters ? 'Début du message' : 'Résumé' })),
        isFeed && o.layout !== 'compact' && line(letters ? 'Expéditeur' : 'Nom de la source', toggle(o, 'showSource', { label: letters ? 'Expéditeur' : 'Nom de la source' })),
        line('Heure de publication', toggle(o, 'showTime', { label: 'Heure de publication' })),
      ]),
      group('Filtres', [
        part !== 'top' && line('Âge maximal', select(o, 'maxAgeHours', [[0, 'Aucune limite'], [12, '12 heures'], [24, '24 heures'], [48, '48 heures'], [72, '3 jours'], [168, '7 jours']], { label: 'Âge maximal' })),
        line('Doit contenir', text(o, 'includeKeywords', { placeholder: 'ex. Canadiens, budget', label: 'Doit contenir' })),
        line('Exclure', text(o, 'excludeKeywords', { placeholder: 'ex. horoscope, publicité', label: 'Exclure' })),
        line('Mettre en évidence', text(o, 'highlightKeywords', { placeholder: 'ex. Montréal, grève', label: 'Mettre en évidence' })),
      ], 'Mots-clés séparés par des virgules, recherchés dans le titre et le résumé, sans tenir compte des accents. Un mot de trois lettres ou moins doit être entier ; un plus long compte dès le début d’un mot (tarif : tarifs, tarifaire). Entre guillemets : le mot exact.'),
      part !== 'top' && group('Notifications', [
        line(letters ? 'Notifier les nouvelles infolettres' : 'Notifier les nouveaux articles', toggle(o, 'notify', { label: letters ? 'Notifier les nouvelles infolettres' : 'Notifier les nouveaux articles' })),
      ], "Chaque nouvel article qui passe les filtres ci-dessus envoie une notification aux appareils abonnés (Réglages → Notifications). Un toucher sur la notification ouvre l'article. Au-delà de trois nouveautés d'un coup, une seule notification les annonce."),
    ];
  }

  /** Choix d'un lieu : `done(lieu)` reçoit ce qu'on a choisi. `address` : une adresse complète est comprise. */
  function placeSearch(done, { address = false, placeholder = 'Ville ou code postal' } = {}) {
    const results = h('div', {});
    const query = h('input', { class: 'field', placeholder, 'aria-label': 'Changer de lieu', enterkeyhint: 'search' });
    const search = async () => {
      const q = query.value.trim();
      if (q.length < 2) return;
      results.replaceChildren(h('div', { class: 'line' }, h('span', { class: 'spinner' })));
      try {
        const places = await (address ? api('/api/places', { method: 'POST', body: { q } }) : api(`/api/weather/search?q=${encodeURIComponent(q)}`));
        results.replaceChildren(...(places.length ? places.map((p) => h('button', { class: 'line', style: { width: '100%', textAlign: 'left' },
          onClick: () => { done(p); commit(); render(); } },
        h('span', {}, raw(p.label)), icon('right'))) : [h('div', { class: 'line' }, t('Aucun lieu trouvé pour « {0} ».', q))]));
      } catch (error) { results.replaceChildren(h('div', { class: 'line' }, error.message)); }
    };
    query.addEventListener('keydown', (e) => { if (e.key === 'Enter') search(); });
    return [h('div', { class: 'line' }, query, h('button', { class: 'btn', onClick: search }, 'Rechercher')), results];
  }
  function hydroEditor(s) {
    const o = s.hydro, km = (n) => t('{0} km', n);
    return [
      group('Lieu', [
        line('Lieu actuel', h('span', {}, icon('pin'), ' ', o.locationName ? raw(o.locationName) : 'Aucun')),
        placeSearch((p) => Object.assign(o, { locationName: p.shortLabel, latitude: p.latitude, longitude: p.longitude, precise: p.precise === true }), { address: true, placeholder: 'Adresse, ville ou code postal' }),
        line('Rayon', select(o, 'radius', HYDRO_RADIUS.map((n) => [n, km(n)]), { label: 'Rayon' })),
      ], 'Avec une adresse complète, Lookout dit aussi si vous êtes dans la zone touchée. Elle est cherchée une fois dans OpenStreetMap, puis reste sur votre serveur : Hydro-Québec n’en reçoit rien.'),
      group('Affichage', [
        line('Pannes en cours', toggle(o, 'showOutages', { label: 'Pannes en cours' })),
        line('Interruptions planifiées', toggle(o, 'showPlanned', { label: 'Interruptions planifiées' })),
        line('Événements de pointe', select(o, 'offer', [['', 'Ne pas afficher'], ...HYDRO_OFFERS], { label: 'Événements de pointe', rerender: true })),
      ], 'Choisissez l’offre à laquelle vous êtes inscrit. Les événements de pointe ont lieu de décembre à mars ; l’avis officiel envoyé par Hydro-Québec a toujours priorité.'),
      group('Notifications', [
        line('Panne près de chez moi, et retour du courant', toggle(o, 'notifyOutage', { label: 'Panne près de chez moi' })),
        line('Nouvelle interruption planifiée', toggle(o, 'notifyPlanned', { label: 'Nouvelle interruption planifiée' })),
        o.offer && line('Événement de pointe annoncé', toggle(o, 'notifyPeak', { label: 'Événement de pointe annoncé' })),
      ], 'Réglages → Notifications pour abonner un appareil. Ce qui arrive pendant les heures calmes est annoncé ensuite, si c’est encore vrai.'),
    ];
  }
  function weatherEditor(s) {
    const o = s.weather;
    return [
      group('Lieu', [
        line('Lieu actuel', h('span', {}, icon('pin'), ' ', o.locationName)),
        placeSearch((p) => Object.assign(o, { locationName: p.shortLabel, latitude: p.latitude, longitude: p.longitude })),
      ]),
      more.placesGroup(s),
      group('Affichage', [
        line('Conditions mesurées à la station la plus proche (au Canada)', toggle(o, 'observed', { label: 'Conditions mesurées à la station la plus proche' })),
        line('Écart avec hier à la même heure', toggle(o, 'showYesterday', { label: 'Écart avec hier à la même heure' })),
        line('Alertes météo (Environnement Canada)', toggle(o, 'showAlerts', { label: 'Alertes météo' })),
        line('Ressenti, vent, humidité, soleil et UV', toggle(o, 'showDetails', { label: 'Détails', rerender: true })),
        o.showDetails && line('Qualité de l’air', toggle(o, 'showAir', { label: 'Qualité de l’air' })),
        line('Quantités de neige et de pluie', toggle(o, 'showAmounts', { label: 'Quantités de neige et de pluie' })),
        line('Pluie et neige des deux prochaines heures', toggle(o, 'showSoon', { label: 'Pluie et neige des deux prochaines heures' })),
        line('Bouton du radar (au Canada)', toggle(o, 'showRadar', { label: 'Bouton du radar' })),
        line('Bouton du bulletin d’Environnement Canada', toggle(o, 'showBulletin', { label: 'Bouton du bulletin d’Environnement Canada' })),
        line('Prévisions horaires', toggle(o, 'showHourly', { label: 'Prévisions horaires', rerender: true })),
        o.showHourly && line('Heures affichées', stepper(o, 'hourlyCount', 4, 24)),
        o.showHourly && line('Courbe des températures', toggle(o, 'showCurve', { label: 'Courbe des températures' })),
        line('Prévisions quotidiennes', toggle(o, 'showDaily', { label: 'Prévisions quotidiennes', rerender: true })),
        o.showDaily && line('Jours affichés', stepper(o, 'dailyCount', 2, 10)),
      ]),
      group('Notifications', [
        line('La pluie ou la neige approche', toggle(o, 'notifyRain', { label: 'La pluie ou la neige approche' })),
      ], 'Annoncée une fois, de dix à cinquante minutes d’avance, si le temps est sec. Rien pendant les heures calmes (Réglages → Notifications pour abonner un appareil). Les alertes d’Environnement Canada se règlent là aussi.'),
    ];
  }

  function commuteEditor(s) {
    const o = s.commute, hass = o.provider === 'hass';
    const modes = [['driving', 'Voiture', 'car'], ['walking', 'À pied', 'walk']];
    return [
      group('Trajets', [
        o.routes.map((r) => h('div', { class: 'item top tall' },
          toggle(r, 'enabled', { label: t('Activer {0}', r.name), rerender: true }),
          h('div', { class: 'fields' },
            text(r, 'name', { placeholder: 'Nom du trajet (ex. Maison → Bureau)' }),
            hass ? text(r, 'entity', { placeholder: 'Entité du capteur (ex. sensor.waze_travail)', mono: true })
              : [text(r, 'from', { placeholder: 'Adresse de départ' }), text(r, 'to', { placeholder: 'Adresse de destination' }),
                h('div', {}, seg(r, 'mode', modes))]),
          rowControls(o.routes, r))),
        h('div', { class: 'line wrap' }, h('button', { class: 'btn', disabled: full(o.routes, LIMITS.routes), onClick: () => { if (full(o.routes, LIMITS.routes)) return; o.routes.push(commuteRoute()); commit(); render(); } }, icon('plus'), 'Ajouter un trajet'), fullNote(o.routes, LIMITS.routes)),
      ], hass ? "Chaque trajet lit un capteur de temps de trajet de Home Assistant (intégration Waze Travel Time ou Google Maps)."
        : 'Entrez des adresses complètes ou des noms de lieux. Le temps de parcours est calculé pour un départ immédiat.'),
      group('Calcul', [
        line('Service', select(o, 'provider', [['osrm', 'OSRM (sans circulation)'], ['tomtom', 'TomTom (avec circulation)'], ['hass', 'Home Assistant (Waze)']], { rerender: true, label: 'Service' })),
        o.provider === 'tomtom' && line('Clé TomTom', secret(o, 'tomtomKey', { placeholder: app.sharedKeys?.tomtomKey ? "Fournie par l'administrateur" : 'Clé gratuite de developer.tomtom.com', label: 'Clé TomTom' })),
        hass && line('Adresse', text(o, 'hassURL', { placeholder: 'http://homeassistant.local:8123', mono: true, url: true })),
        hass && line('Jeton', secret(o, 'hassToken', { placeholder: "Jeton d'accès longue durée", label: "Jeton d'accès" })),
        !hass && line('Afficher les itinéraires de rechange', toggle(o, 'showAlternates', { label: 'Itinéraires de rechange' })),
        !hass && line('État des routes, fermetures et chantiers (Québec 511)', toggle(o, 'showRoads', { label: 'État des routes, fermetures et chantiers' })),
      ], o.provider === 'osrm' ? 'OSRM est un service libre, sans données de circulation en direct.'
        : o.provider === 'tomtom' ? 'TomTom tient compte de la circulation en direct. Une fois enregistrée, la clé reste sur le serveur et n\'est plus affichée.'
          : 'Le temps affiché est celui que Waze fournit à Home Assistant. Une fois enregistré, le jeton reste sur le serveur et n\'est plus affiché.'),
      o.provider !== 'osrm' && group('Alerte', [
        line('Me prévenir d’un trajet anormalement long', toggle(o, 'alertOn', { label: 'Me prévenir d’un trajet anormalement long', rerender: true })),
        o.alertOn && line('De', text(o, 'alertStart', { type: 'time', bare: false, label: 'Début de la surveillance' })),
        o.alertOn && line('À', text(o, 'alertEnd', { type: 'time', bare: false, label: 'Fin de la surveillance' })),
        o.alertOn && line('Jours', daysRow(o, 'alertDays')),
        o.alertOn && line('Quand il dépasse d’au moins', select(o, 'alertExtra', [5, 10, 15, 20, 30].map((n) => [n, t('{0} min', n)]), { label: 'Quand il dépasse d’au moins' })),
      ], o.provider === 'tomtom' ? 'Une notification par trajet et par jour, si sa durée dépasse celle que TomTom donne pour ce jour et cette heure (Réglages → Notifications pour abonner un appareil).'
        : 'Une notification par trajet et par jour, si sa durée dépasse celle des jours précédents à la même heure : Lookout l’apprend en quelques jours (Réglages → Notifications pour abonner un appareil).'),
    ];
  }

  function teamButton(s, lg) {
    const title = () => (lg.teams.length === 0 ? t('Toutes les équipes') : lg.teams.length === 1 ? lg.teams[0].name : t('{0} équipes', lg.teams.length));
    const label = h('span', {}, title());
    const button = h('button', { class: `pill${lg.teams.length ? ' on' : ''}`, title: 'Choisir les équipes à afficher', onClick: () => openPopover(button, () => {
      // Liste du fournisseur, complétée par les équipes déjà choisies ou vues dans les matchs chargés.
      const seen = (app.state.data.get(s.id)?.games ?? []).filter((g) => g.leagueID === lg.id).flatMap((g) => [g.home, g.away]).map((t) => ({ id: t.id, name: t.name }));
      let provided = [], message = t('Chargement des équipes…');
      const listEl = h('div', { class: 'pick-list' }), note = h('small', { style: { color: 'var(--text2)' } }, message);
      const query = h('input', { class: 'field', placeholder: 'Rechercher une équipe', 'aria-label': 'Rechercher une équipe', onInput: () => draw() });
      const sync = () => { label.textContent = title(); button.classList.toggle('on', lg.teams.length > 0); commit(); draw(); };
      const pick = (name, on, action, bold) => h('button', { class: 'pick', role: 'checkbox', 'aria-checked': String(on), onClick: action },
        icon(on ? 'check-on' : 'check-off'), h('span', { style: { fontWeight: bold ? '500' : '400' } }, name));
      function draw() {
        const byID = new Map([...seen, ...lg.teams, ...provided].map((t) => [t.id, t]));
        const match = searcher(query.value);
        const all = [...byID.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr')).filter((t) => !match || match(t.name));
        refill(listEl, [pick('Toutes les équipes', lg.teams.length === 0, () => { lg.teams = []; sync(); }, true), h('hr', { style: { width: '100%', border: '0', borderTop: '0.5px solid var(--sep)' } }),
          ...all.map((t) => pick(t.name, lg.teams.some((x) => x.id === t.id), () => {
            const i = lg.teams.findIndex((x) => x.id === t.id);
            if (i >= 0) lg.teams.splice(i, 1); else lg.teams.push({ id: t.id, name: t.name, logo: t.logo ?? null });
            sync();
          }))]);
        note.textContent = message;
        note.hidden = !message;
      }
      draw();
      // Le serveur doit connaître la ligue avant de pouvoir lister ses équipes.
      app.saveNow().then(() => api(`/api/teams?section=${encodeURIComponent(s.id)}&league=${encodeURIComponent(lg.id)}`))
        .then((teams) => { provided = teams; message = ''; })
        .catch((error) => { message = t('Liste complète indisponible ({0}). Les équipes des matchs récents restent sélectionnables.', error.message); })
        .finally(draw);
      return [query, listEl, note];
    }) }, label, icon('down'));
    return button;
  }

  function apiSportsSearch(s) {
    openDialog((close) => {
      const sport = { value: 'hockey' }, results = h('div', { class: 'pick-list', style: { minHeight: '120px' } }, h('p', {}, 'Tapez au moins 3 lettres, puis Rechercher.'));
      const query = h('input', { class: 'field', placeholder: 'ex. NHL, Canada, Premier League', 'aria-label': 'Nom de la ligue', autofocus: true });
      const note = h('p', {});
      const search = async () => {
        const q = query.value.trim();
        if (q.length < 3) return;
        results.replaceChildren(h('span', { class: 'spinner' }));
        try {
          await app.saveNow();
          const found = await api(`/api/apisports/leagues?section=${encodeURIComponent(s.id)}&sport=${sport.value}&q=${encodeURIComponent(q)}`);
          results.replaceChildren(...(found.length ? found.map((l) => h('button', { class: 'pick', onClick: () => {
            if (full(s.sports.leagues, LIMITS.leagues)) { note.textContent = fullText(LIMITS.leagues); return; }
            s.sports.leagues.push(newLeague(l.name, `${sport.value}/${l.id}`, 'apisports', l.season));
            commit(); render();
            note.textContent = t('« {0} » ajoutée.', l.name);
          } }, icon('plus'), h('span', {}, l.name, h('small', {}, [l.country, l.season].filter(Boolean).join(' · '))))) : [h('p', {}, 'Aucune ligue trouvée.')]));
        } catch (error) { results.replaceChildren(h('p', {}, error.message)); }
      };
      query.addEventListener('keydown', (e) => { if (e.key === 'Enter') search(); });
      return [h('h3', {}, 'Ajouter une ligue API-Sports'),
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } }, select(sport, 'value', LEAGUES.apisports.map(([name, id]) => [id, name]), { label: 'Sport' }),
          h('div', { style: { flex: '1 1 160px', display: 'flex', gap: '8px' } }, query, h('button', { class: 'btn', onClick: search }, 'Rechercher'))),
        results, note, h('div', { class: 'actions' }, h('button', { class: 'btn primary', onClick: close }, 'Terminé'))];
    });
  }

  function sportsEditor(s) {
    const o = s.sports, list = o.leagues, hasKey = Boolean(o.apiSportsKey.trim()) || Boolean(app.sharedKeys?.apiSportsKey);
    const has = (provider, path) => list.some((l) => l.provider === provider && l.path === path);
    const add = (lg) => { if (full(list, LIMITS.leagues)) return; list.push(lg); commit(); render(); };
    return [
      group('Ligues et équipes', [
        list.map((lg) => h('div', { class: 'item league' },
          toggle(lg, 'enabled', { label: t('Activer {0}', lg.name), rerender: true }),
          h('div', { class: 'fields' }, text(lg, 'name', { placeholder: 'Nom de la ligue' }),
            h('div', { class: 'sub-line' }, h('span', {}, PROVIDER_LABELS[lg.provider] ?? 'ESPN'),
              (lg.provider ?? 'espn') === 'espn' && [h('span', {}, '·'), h('input', { class: 'sub mono', value: lg.path, placeholder: 'sport/ligue', 'aria-label': 'Chemin ESPN',
                autocapitalize: 'off', spellcheck: 'false', onInput: (e) => { lg.path = e.target.value; commit(); } })])),
          teamButton(s, lg), statusDot(s, lg.id, lg.enabled), rowControls(list, lg))),
        h('div', { class: 'line wrap' }, h('button', { class: 'btn', disabled: full(list, LIMITS.leagues), onClick: (e) => openMenu(e.currentTarget, [
          { heading: 'ESPN' },
          ...LEAGUES.espn.map(([name, path]) => ({ label: name, disabled: has('espn', path), action: () => add(newLeague(t(name), path)) })),
          { label: 'Autre ligue ESPN…', action: () => add(newLeague('', '')) },
          { heading: 'Ligue canadienne de football' },
          ...LEAGUES.cfl.map(([name, code]) => ({ label: name, disabled: has('cfl', code), action: () => add(newLeague(t(name), code, 'cfl')) })),
          { heading: 'HockeyTech — hockey junior, féminin et LAH' },
          ...LEAGUES.hockeytech.map(([name, code, key]) => ({ label: name, disabled: has('hockeytech', code), action: () => add(newLeague(t(name), code, 'hockeytech', key)) })),
          { heading: 'API-Sports' },
          { label: hasKey ? 'Rechercher une ligue…' : 'Rechercher une ligue… (clé requise ci-dessous)', disabled: !hasKey, action: () => apiSportsSearch(s) },
        ]) }, icon('plus'), 'Ajouter une ligue'), fullNote(list, LIMITS.leagues)),
      ], 'Pour chaque ligue, choisissez « Toutes les équipes » ou seulement celles que vous suivez. Chemin ESPN : sport/ligue (ex. hockey/nhl, soccer/ita.1).'),
      group('API-Sports', [
        line('Clé API-Sports', secret(o, 'apiSportsKey', { placeholder: app.sharedKeys?.apiSportsKey ? "Fournie par l'administrateur" : 'Facultatif', label: 'Clé API-Sports' })),
        h('div', { class: 'line' }, h('a', { href: 'https://dashboard.api-football.com/register', target: '_blank', rel: 'noopener noreferrer', class: 'link' },
          'Obtenir une clé gratuite sur api-sports.io')),
      ], 'Nécessaire seulement pour les ligues API-Sports. Le forfait gratuit permet 100 requêtes par jour et par sport ; Lookout met les réponses en cache pour le respecter. Une fois enregistrée, la clé reste sur le serveur et n\'est plus affichée.'),
      group('Affichage', [
        line("Résultats d'hier", toggle(o, 'showYesterday', { label: "Résultats d'hier" })),
        line('Matchs de demain', toggle(o, 'showUpcoming', { label: 'Matchs de demain' })),
        line('Logos des équipes', toggle(o, 'showLogos', { label: 'Logos des équipes' })),
        line('Chaîne de télé', select(o, 'tv', [['CA', 'Au Canada'], ['US', 'Aux États-Unis'], ['', 'Ne pas afficher']], { label: 'Chaîne de télé' })),
        line('Marqueurs (hockey)', toggle(o, 'showGoals', { label: 'Marqueurs' })),
        line('Classement de mes équipes', toggle(o, 'showStandings', { label: 'Classement de mes équipes' })),
        line('Suivre les matchs en direct (mise à jour chaque minute)', toggle(o, 'liveRefresh', { label: 'Suivre les matchs en direct' })),
      ], 'Les chaînes et les marqueurs sont ceux de la LNH ; pour les autres ligues, les chaînes sont celles que donne la source. Les notifications de but se choisissent dans Réglages → Notifications.'),
    ];
  }

  function apiEditor(s) {
    const o = s.api;
    return [
      group('Requête', [
        h('div', { class: 'line stack' }, h('label', {}, 'Adresse'), text(o, 'url', { placeholder: 'https://api.exemple.com/v1/articles', mono: true, bare: false, url: true, label: 'Adresse' })),
        h('div', { class: 'line stack' }, h('label', {}, 'En-têtes HTTP'),
          h('textarea', { class: 'field mono', 'aria-label': 'En-têtes HTTP', spellcheck: 'false', onInput: (e) => { o.headers = e.target.value; commit(); },
            onBlur: async (e) => { const area = e.target; await app.saveNow(); if (document.activeElement !== area) area.value = o.headers; } }, document.createTextNode(o.headers))),
      ], 'Un en-tête par ligne, au format « Nom: valeur » (ex. Authorization: Bearer …). Une fois enregistrées, les valeurs restent sur le serveur et sont masquées.'),
      group('Correspondance des champs', [
        line('Liste des éléments', text(o, 'itemsPath', { placeholder: 'ex. data.items (vide = racine)', mono: true })),
        line('Titre', text(o, 'titlePath', { placeholder: 'ex. title', mono: true })),
        line('Sous-titre', text(o, 'subtitlePath', { placeholder: 'facultatif', mono: true })),
        line('Lien', text(o, 'linkPath', { placeholder: 'ex. url', mono: true })),
        line('Date', text(o, 'datePath', { placeholder: 'facultatif — ISO 8601 ou Unix', mono: true })),
        line('Image', text(o, 'imagePath', { placeholder: 'facultatif', mono: true })),
      ], 'Chemins pointés dans le JSON : « hits » pour la liste, puis « title » ou « author.name » dans chaque élément.'),
    ];
  }

  // --- Sorties : films et séries ---
  function releasesEditor(s) {
    const o = s.releases, shared = app.sharedKeys?.tmdbKey;
    return [more.showsGroup(s), group('Contenu', [
      line('Pays', select(o, 'country', [['CA', 'Canada'], ['US', 'États-Unis'], ['FR', 'France'], ['GB', 'Royaume-Uni'], ['BE', 'Belgique'], ['CH', 'Suisse']], { label: 'Pays' })),
      line('Période', select(o, 'days', [[3, '3 jours'], [7, '7 jours'], [14, '14 jours'], [30, '30 jours']], { label: 'Période' })),
      line('Nouvelles saisons de séries', toggle(o, 'showSeries', { label: 'Nouvelles saisons de séries' })),
      line('Films en salle et à venir', toggle(o, 'showMovies', { label: 'Films en salle et à venir', rerender: true })),
      o.showMovies && line('Clé TMDB', secret(o, 'tmdbKey', { placeholder: shared ? "Fournie par l'administrateur" : 'Clé gratuite de themoviedb.org', label: 'Clé TMDB' })),
      o.showMovies && !shared && h('div', { class: 'line' }, h('a', { href: 'https://www.themoviedb.org/settings/api', target: '_blank', rel: 'noopener noreferrer', class: 'link' },
        'Obtenir une clé gratuite sur themoviedb.org')),
    ], "Les séries viennent de TVmaze, sans clé : premier épisode de chaque nouvelle saison, à la télé du pays choisi et sur les grands services en ligne. Les films viennent de TMDB et demandent une clé gratuite. Ce produit utilise l'API de TMDB mais n'est ni approuvé ni certifié par TMDB.")];
  }

  // --- Agenda ---
  function calendarHelp() {
    const LINKS = [
      ['Google Agenda', "Sur ordinateur : Paramètres → cliquez le calendrier dans la colonne de gauche → « Intégrer l'agenda » → copiez l'« Adresse secrète au format iCal »."],
      ['iCloud', "Dans l'app Calendrier ou sur icloud.com : partagez le calendrier, cochez « Calendrier public », puis copiez le lien (il commence par webcal://)."],
      ['Outlook', "Sur outlook.com : Paramètres → Calendrier → Calendriers partagés → « Publier un calendrier » → copiez le lien ICS."],
    ];
    const ACCOUNTS = [
      ['iCloud', 'Serveur caldav.icloud.com, votre adresse Apple, et un mot de passe pour app (account.apple.com → Connexion et sécurité). Le calendrier reste privé.'],
      ['Nextcloud', 'L’adresse de votre Nextcloud, votre nom, et un mot de passe d’application (Paramètres → Sécurité).'],
      ['Stalwart, Fastmail, Radicale, Synology…', 'L’adresse du serveur, votre nom, et un mot de passe d’application ou un jeton.'],
      ['Google, Microsoft 365', 'Ils n’acceptent pas de mot de passe : utilisez l’adresse du calendrier.'],
    ];
    const list = (rows) => h('ol', { class: 'steps' }, rows.map(([name, how]) => h('li', {}, h('b', {}, name), ' — ', h('span', {}, how))));
    openDialog((close) => [h('h3', {}, "Trouver l'adresse d'un calendrier"),
      list(LINKS),
      h('p', {}, "Cette adresse donne accès à tout le calendrier en lecture : ne la partagez pas. Lookout la garde sur le serveur et ne l'affiche plus une fois enregistrée."),
      h('h4', {}, 'Ou un compte CalDAV'), list(ACCOUNTS),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onClick: close }, 'Fermer'))], { cls: 'dialog wide' });
  }
  /** Choix des calendriers d'un compte, ou de Home Assistant. Aucun choisi : tous, même ceux créés plus tard. */
  function calendarPicker(s, c) {
    openDialog((close) => {
      const results = h('div', { class: 'pick-list', style: { minHeight: '140px' } }), note = h('p', { class: 'a-meta' }, 'Recherche…');
      const pick = (name, on, action, bold) => h('button', { class: 'pick', role: 'checkbox', 'aria-checked': String(on), onClick: action }, icon(on ? 'check-on' : 'check-off'), h('span', { style: { fontWeight: bold ? '500' : '400' } }, name));
      (async () => {
        try {
          await app.saveNow();   // le serveur doit connaître le compte
          const found = await api(`/api/calendar/list?section=${encodeURIComponent(s.id)}&id=${encodeURIComponent(c.id)}`);
          const draw = () => refill(results, [pick('Tous les calendriers', !c.only.length, () => { c.only = []; commit(); draw(); }, true),
            ...found.map((x) => pick(raw(x.name), c.only.includes(x.href), () => {
              c.only = c.only.includes(x.href) ? c.only.filter((y) => y !== x.href) : [...c.only.filter((y) => found.some((z) => z.href === y)), x.href];
              if (c.only.length === found.length) c.only = [];
              commit(); draw();
            }))]);
          draw();
          note.textContent = found.length ? '' : t('Aucun calendrier à cette adresse');
        } catch (error) { note.textContent = error.message; }
      })();
      return [h('h3', {}, 'Choisir les calendriers'), note, results, h('div', { class: 'actions' }, h('button', { class: 'btn primary', onClick: close }, 'Terminé'))];
    }, { onClose: () => render() });
  }
  function calendarEditor(s) {
    const o = s.calendar, list = o.calendars, homes = config().sections.filter((x) => x.kind === 'hass');
    const add = (type) => { const c = calendarSource('', '', type); if (type === 'hass') c.home = homes[0].id; list.push(c); commit(); render(); };
    const ready = (c) => (c.type === 'hass' ? homes.some((x) => x.id === c.home) : Boolean(c.url.trim() && c.password));
    // Le compte vient peut-être d'être saisi : on regarde au moment du clic s'il est rempli.
    const which = (c) => h('button', { class: `pill${c.only.length ? ' on' : ''}`, title: 'Choisir les calendriers', onClick: () => (ready(c) ? calendarPicker(s, c) : document.dispatchEvent(new CustomEvent('lookout:notice', { detail: t('Remplissez d’abord la connexion') }))) },
      h('span', {}, c.only.length ? tn(c.only.length, '{0} calendrier choisi', '{0} calendriers choisis') : 'Tous les calendriers'), icon('down'));
    const plain = (c, key, props) => h('input', { class: 'sub', value: c[key], 'aria-label': props.placeholder, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', onInput: (e) => { c[key] = e.target.value.trim(); commit(); }, ...props });
    const FIELDS = {
      // L'adresse donne accès à tout l'agenda. On la voit pendant qu'on la colle, plus une fois enregistrée.
      ics: (c) => secret(c, 'url', { placeholder: 'https://… ou webcal://… (.ics)', label: 'Adresse du calendrier', hidden: false, class: 'sub mono', inputmode: 'url' })[0],
      caldav: (c) => [plain(c, 'url', { class: 'sub mono', placeholder: 'ex. caldav.icloud.com', 'aria-label': 'Serveur CalDAV', inputmode: 'url', onChange: completeOn(c, 'url') }),
        plain(c, 'user', { placeholder: 'Utilisateur (vide avec un jeton d’accès)', 'aria-label': 'Utilisateur' }),
        h('div', { class: 'sub-line' }, secret(c, 'password', { placeholder: 'Mot de passe d’application ou jeton', label: 'Mot de passe' })), h('div', {}, which(c))],
      hass: (c) => [select(c, 'home', [...homes.map((x) => [x.id, x.title]), ...(homes.some((x) => x.id === c.home) ? [] : [[c.home, '—']])], { label: 'Section Home Assistant', rerender: true }), h('div', {}, which(c))],
    };
    return [group('Calendriers', [
      list.map((c) => h('div', { class: c.type === 'ics' ? 'item' : 'item top tall' },
        toggle(c, 'enabled', { label: t('Activer {0}', c.name), rerender: true }),
        h('div', { class: 'fields' }, text(c, 'name', { placeholder: c.type === 'caldav' ? 'Nom du compte (facultatif)' : c.type === 'hass' ? 'Home Assistant' : 'Nom du calendrier' }), FIELDS[c.type](c)),
        h('input', { class: 'cal-color', type: 'color', value: /^#[0-9a-f]{6}$/i.test(c.colorHex) ? c.colorHex : s.colorHex, title: 'Couleur', 'aria-label': 'Couleur',
          onInput: (e) => { c.colorHex = e.target.value.toUpperCase(); commit(); } }),
        statusDot(s, c.id, c.enabled), rowControls(list, c))),
      h('div', { class: 'line wrap' },
        h('button', { class: 'btn', 'aria-haspopup': 'menu', onClick: (e) => openMenu(e.currentTarget, [
          { label: 'Par son adresse (.ics)', action: () => add('ics') },
          { label: 'Compte CalDAV (iCloud, Nextcloud, Stalwart…)', action: () => add('caldav') },
          { label: 'Calendriers de Home Assistant', disabled: !homes.length, action: () => add('hass') }]) }, icon('plus'), 'Ajouter un calendrier'),
        h('button', { class: 'info-btn', title: "Où trouver l'adresse de mon calendrier", 'aria-label': "Où trouver l'adresse de mon calendrier", onClick: calendarHelp }, 'i')),
    ], ["Lookout ne modifie vos calendriers que si vous y ajoutez un rendez-vous vous-même. L'adresse d'un calendrier et le mot de passe d'un compte ne sont plus affichés une fois enregistrés ; ils restent sur le serveur.",
      !homes.length && 'Pour les calendriers de Home Assistant, ajoutez d’abord une section Home Assistant : sa connexion sert aussi ici.'].filter(Boolean).map((x) => t(x)).join(' ')),
    group('Affichage', [
      line('Présentation', seg(o, 'view', [['list', 'Liste'], ['month', 'Mois']], { rerender: false })),
      line('Période', select(o, 'days', [[1, "Aujourd'hui"], [2, '2 jours'], [3, '3 jours'], [7, '7 jours'], [14, '14 jours'], [30, '30 jours']], { label: 'Période' })),
      line('Lieu', toggle(o, 'showLocation', { label: 'Lieu' })),
      line("Événements d'aujourd'hui déjà terminés", toggle(o, 'showEnded', { label: "Événements d'aujourd'hui déjà terminés" })),
      line('Matchs de mes équipes', toggle(o, 'games', { label: 'Matchs de mes équipes' })),
    ], 'Les matchs sont ceux des équipes choisies dans vos sections Pointages sportifs.'),
    group('Ajouter', [
      line('Ajouter un rendez-vous depuis la carte', toggle(o, 'canAdd', { label: 'Ajouter un rendez-vous depuis la carte' })),
    ], 'Avec un compte CalDAV ou Home Assistant. Un calendrier suivi par son adresse (.ics) ne peut pas être modifié.'),
    group('Partez à', [
      line('Adresse de départ', text(o, 'leaveFrom', { placeholder: 'ex. 1 rue Principale, Lévis', label: 'Adresse de départ', max: '200' })),
      o.leaveFrom.trim() && line('Marge', select(o, 'leaveMargin', [0, 5, 10, 15, 20, 30].map((n) => [n, n === 0 ? 'Aucune' : t('{0} min', n)]), { label: 'Marge' })),
    ], 'Pour un rendez-vous qui a un lieu, dans les dix-huit prochaines heures : l’heure de partir, dans la carte et en notification. Votre adresse et celle du rendez-vous sont alors envoyées à OpenStreetMap et au service d’itinéraires (TomTom si vous en avez la clé, sinon OSRM). Vide : rien n’est envoyé.'),
    group('Météo', [
      line('Météo aux rendez-vous', toggle(o, 'weather', { label: 'Météo aux rendez-vous' })),
    ], 'Pour un rendez-vous des trois prochains jours qui a un lieu : le temps prévu à cet endroit, à l’heure du rendez-vous. Le lieu est alors envoyé à Open-Meteo et à OpenStreetMap pour être situé.'),
    group('Rappels', [
      line('Me rappeler les rendez-vous', select(o, 'remind', REMIND_CHOICES.map((n) => [n, n === 0 ? 'Jamais' : n === 60 ? '1 heure avant' : t('{0} minutes avant', n)]), { label: 'Me rappeler les rendez-vous' })),
    ], 'Une notification avant chaque rendez-vous, sauf ceux d’une journée entière. Un rappel passe même pendant les heures calmes (Réglages → Notifications pour abonner un appareil).')];
  }

  // --- Classements et statistiques ---
  function standingsEditor(s) {
    const o = s.standings, list = o.leagues;
    const has = (provider, path) => list.some((l) => l.provider === provider && l.path === path);
    const add = (lg) => { if (full(list, LIMITS.leagues)) return; list.push(lg); commit(); render(); };
    return [
      group('Ligues', [
        list.map((lg) => h('div', { class: 'item league' },
          toggle(lg, 'enabled', { label: t('Activer {0}', lg.name), rerender: true }),
          h('div', { class: 'fields' }, text(lg, 'name', { placeholder: 'Nom de la ligue' }),
            h('div', { class: 'sub-line' }, h('span', {}, PROVIDER_LABELS[lg.provider] ?? 'ESPN'),
              (lg.provider ?? 'espn') === 'espn' && [h('span', {}, '·'), h('input', { class: 'sub mono', value: lg.path, placeholder: 'sport/ligue', 'aria-label': 'Chemin ESPN',
                autocapitalize: 'off', spellcheck: 'false', onInput: (e) => { lg.path = e.target.value; commit(); } })])),
          teamButton(s, lg), statusDot(s, lg.id, lg.enabled), rowControls(list, lg))),
        h('div', { class: 'line wrap' }, h('button', { class: 'btn', disabled: full(list, LIMITS.leagues), onClick: (e) => openMenu(e.currentTarget, [
          { heading: 'ESPN' },
          ...LEAGUES.espn.map(([name, path]) => ({ label: name, disabled: has('espn', path), action: () => add(newLeague(t(name), path)) })),
          { label: 'Autre ligue ESPN…', action: () => add(newLeague('', '')) },
          { heading: 'Ligue canadienne de football' },
          ...LEAGUES.cfl.map(([name, code]) => ({ label: name, disabled: has('cfl', code), action: () => add(newLeague(t(name), code, 'cfl')) })),
          { heading: 'HockeyTech — hockey junior, féminin et LAH' },
          ...LEAGUES.hockeytech.map(([name, code, key]) => ({ label: name, disabled: has('hockeytech', code), action: () => add(newLeague(t(name), code, 'hockeytech', key)) })),
        ]) }, icon('plus'), 'Ajouter une ligue'), fullNote(list, LIMITS.leagues)),
      ], "Pour chaque ligue, choisissez vos équipes : elles sont mises en évidence dans le classement et chez les meneurs. Avec plusieurs ligues, la carte offre un onglet par ligue."),
      group('Classement', [
        line('Afficher le classement', toggle(o, 'showStandings', { label: 'Afficher le classement', rerender: true })),
        o.showStandings && line('Regrouper par', select(o, 'grouping', [['conference', 'Association'], ['division', 'Division']], { label: 'Regrouper par' })),
        o.showStandings && line('Seulement les groupes de mes équipes', toggle(o, 'onlyMine', { label: 'Seulement les groupes de mes équipes' })),
        o.showStandings && line('Marquer la limite des séries', toggle(o, 'playoffLine', { label: 'Marquer la limite des séries' })),
      ], "Le regroupement par division vaut pour les ligues ESPN qui en ont (LNH, NFL, NBA, MLB). Les ligues HockeyTech sont toujours présentées par association. La limite des séries s'affiche dans le classement par association, avec l'écart en points de vos équipes pour le hockey et le soccer ; elle suit le classement de la source et ne tient pas compte de tous les critères de bris d'égalité."),
      group('Mes équipes', [
        line('Afficher la fiche de mes équipes', toggle(o, 'showTeams', { label: 'Afficher la fiche de mes équipes', rerender: true })),
        o.showTeams && line('Prochains matchs', select(o, 'upcoming', [[5, '5'], [10, '10']], { label: 'Prochains matchs' })),
      ], "Pour chaque équipe choisie ci-dessus (six au plus par ligue) : ses prochains matchs, ses cinq derniers résultats et ses meilleurs joueurs. Pour choisir, cliquez le bouton « Toutes les équipes » à droite du nom de la ligue. Si vous n'en choisissez aucune, les équipes de la même ligue dans vos sections Pointages sont reprises."),
      group('Meneurs', [
        line('Afficher les meneurs', toggle(o, 'showLeaders', { label: 'Afficher les meneurs' })),
      ], "Les meilleurs joueurs par catégorie : points, buts, passes et gardiens au hockey ; verges et touchés au football ; points, rebonds et passes au basketball ; moyenne, circuits et lanceurs au baseball. Non offert pour le soccer."),
    ];
  }

  // --- Home Assistant ---
  /** Fenêtre de choix : cherche parmi les entités de Home Assistant et ajoute celles qu'on coche. */
  function hassPicker(s) {
    const list = s.hass.entities;
    openDialog((close) => {
      const results = h('div', { class: 'pick-list', style: { minHeight: '180px' } }), note = h('p', { class: 'a-meta' });
      const query = h('input', { class: 'field', type: 'search', placeholder: 'ex. salon, température, porte', 'aria-label': 'Rechercher une entité', autofocus: true });
      let timer = null, latest = 0;
      const has = (entity) => list.some((e) => e.entity === entity);
      const search = async () => {
        const turn = ++latest;
        note.textContent = t('Recherche…');
        try {
          await app.saveNow();   // le serveur doit connaître l'adresse et le jeton
          const found = await api(`/api/hass/entities?section=${encodeURIComponent(s.id)}&q=${encodeURIComponent(query.value.trim())}`);
          if (turn !== latest) return;
          const draw = () => refill(results, found.map((e) => h('button', { class: 'pick', role: 'checkbox', 'aria-checked': String(has(e.entity)), onClick: () => {
            const at = list.findIndex((x) => x.entity === e.entity);
            if (at < 0 && full(list, LIMITS.entities)) { note.textContent = fullText(LIMITS.entities); return; }
            if (at >= 0) list.splice(at, 1); else list.push(hassEntity(e.entity));
            commit(); draw();
          } }, icon(has(e.entity) ? 'check-on' : 'check-off'),
          h('span', {}, document.createTextNode(e.name), h('small', {}, document.createTextNode(` ${e.entity} · ${e.state}${e.unit ? ` ${e.unit}` : ''}`))))));
          draw();
          note.textContent = found.length ? (found.length >= 80 ? t('Les 80 premières entités. Précisez la recherche pour en voir d’autres.') : '') : t('Aucune entité ne correspond.');
        } catch (error) { if (turn === latest) { results.replaceChildren(); note.textContent = error.message; } }
      };
      query.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 350); });
      search();
      return [h('h3', {}, 'Choisir des entités'), query, note, results, h('div', { class: 'actions' }, h('button', { class: 'btn primary', onClick: () => { close(); render(); } }, 'Terminé'))];
    }, { cls: 'dialog wide', onClose: () => render() });
  }
  function hassEditor(s) {
    const o = s.hass, list = o.entities, ready = Boolean(String(o.url).trim() && String(o.token).trim());
    /** Nom donné par Home Assistant : celui qui est affiché si l'on n'en saisit pas. */
    const known = (e) => { const name = app.state.data.get(s.id)?.entities?.find((x) => x.id === e.id)?.name; return name ? raw(name) : 'Nom affiché (facultatif)'; };
    return [
      group('Connexion', [
        line('Adresse', text(o, 'url', { placeholder: 'http://homeassistant.local:8123', mono: true, url: true, label: 'Adresse de Home Assistant' })),
        line('Jeton', secret(o, 'token', { placeholder: "Jeton d'accès longue durée", label: "Jeton d'accès" })),
      ], "Dans Home Assistant : votre profil (en bas à gauche) → Sécurité → « Jetons d'accès de longue durée » → Créer un jeton. Une fois enregistré, le jeton reste sur le serveur de Lookout et n'est plus affiché."),
      group('Entités', [
        list.map((e) => h('div', { class: 'item' },
          toggle(e, 'enabled', { label: t('Activer {0}', e.name || e.entity), rerender: true }),
          h('div', { class: 'fields' }, text(e, 'name', { placeholder: known(e) }),
            h('input', { class: 'sub mono', value: e.entity, placeholder: 'ex. sensor.temperature_salon', 'aria-label': "Identifiant de l'entité", autocapitalize: 'off', spellcheck: 'false',
              onInput: (ev) => { e.entity = ev.target.value.trim(); commit(); } })),
          statusDot(s, e.id, e.enabled), rowControls(list, e))),
        h('div', { class: 'line wrap' },
          h('button', { class: 'btn', disabled: !ready, title: ready ? null : "Indiquez d'abord l'adresse et le jeton", onClick: () => hassPicker(s) }, icon('search'), 'Choisir des entités…'),
          h('button', { class: 'btn', disabled: full(list, LIMITS.entities), onClick: () => { list.push(hassEntity()); commit(); render(); } }, icon('plus'), 'Ajouter par identifiant'), fullNote(list, LIMITS.entities)),
      ], "Lookout ne lit que les entités listées ici, dans cet ordre. Sans nom affiché, celui de Home Assistant est utilisé."),
      group('Affichage', [
        line('En direct (toutes les 30 secondes)', toggle(o, 'live', { label: 'En direct' })),
        line('Courbe des dernières 24 heures', toggle(o, 'showHistory', { label: 'Courbe des dernières 24 heures' })),
      ], "En direct : les états sont redemandés tant que la page est à l'écran. La courbe accompagne les capteurs qui donnent une valeur avec son unité ; Home Assistant doit en garder l'historique."),
      group('Commandes', [
        line('Actionner les entités depuis la carte', toggle(o, 'allowControl', { label: 'Actionner les entités depuis la carte' })),
      ], "Activé, la carte commande les lumières (et leur intensité), les prises, les ventilateurs, les thermostats, les stores, les aspirateurs, les lecteurs multimédias, les valeurs et les choix, et lance les scènes, les scripts et les automatisations. Les serrures et les alarmes ne peuvent jamais être actionnées d'ici."),
    ];
  }

  // --- Bourse et devises ---
  const STOCK_IDEAS = [['Indices'], ['S&P/TSX', '^GSPTSE'], ['S&P 500', '^GSPC'], ['Dow Jones', '^DJI'], ['Nasdaq', '^IXIC'], ['CAC 40', '^FCHI'],
    ['Devises'], ['USD → CAD', 'USDCAD=X'], ['EUR → CAD', 'EURCAD=X'], ['CAD → USD', 'CADUSD=X'], ['EUR → USD', 'EURUSD=X'],
    ['Autres'], ['Bitcoin (CAD)', 'BTC-CAD'], ['Or', 'GC=F'], ['Pétrole (WTI)', 'CL=F']];
  function stockSearch(s) {
    const list = s.stocks.symbols;
    openDialog((close) => {
      const results = h('div', { class: 'pick-list', style: { minHeight: '140px' } }, h('p', {}, 'Tapez le nom d’une entreprise ou un symbole.')), note = h('p', {});
      const query = h('input', { class: 'field', type: 'search', placeholder: 'ex. Shopify, Apple, BNC', 'aria-label': 'Rechercher un titre', autofocus: true });
      let timer = null, latest = 0;
      const search = async () => {
        const q = query.value.trim(), turn = ++latest;
        if (q.length < 2) return;
        try {
          const found = await api(`/api/stocks/search?q=${encodeURIComponent(q)}`);
          if (turn !== latest) return;
          results.replaceChildren(...(found.length ? found.map((x) => h('button', { class: 'pick', disabled: list.some((y) => y.symbol === x.symbol), onClick: (e) => {
            if (full(list, LIMITS.symbols)) { note.textContent = fullText(LIMITS.symbols); return; }
            list.push(stockSymbol(x.symbol, x.name));
            commit();
            e.currentTarget.disabled = true;
            note.textContent = t('« {0} » ajoutée.', x.name);
          } }, icon('plus'), h('span', {}, document.createTextNode(x.name), h('small', {}, document.createTextNode(` ${x.symbol}${x.where ? ` · ${x.where}` : ''}`))))) : [h('p', {}, 'Aucun titre trouvé.')]));
        } catch (error) { if (turn === latest) results.replaceChildren(h('p', {}, error.message)); }
      };
      query.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 350); });
      return [h('h3', {}, 'Ajouter un titre'), query, results, note, h('div', { class: 'actions' }, h('button', { class: 'btn primary', onClick: close }, 'Terminé'))];
    }, { onClose: () => render() });
  }
  function stocksEditor(s) {
    const o = s.stocks, list = o.symbols;
    return [group('Cours suivis', [
      list.map((x) => h('div', { class: 'item' },
        toggle(x, 'enabled', { label: t('Activer {0}', x.name || x.symbol), rerender: true }),
        h('div', { class: 'fields' }, text(x, 'name', { placeholder: 'Nom affiché' }),
          h('input', { class: 'sub mono', value: x.symbol, placeholder: 'ex. SHOP.TO, AAPL, USDCAD=X', 'aria-label': 'Symbole', autocapitalize: 'characters', spellcheck: 'false',
            onInput: (e) => { x.symbol = e.target.value.trim().toUpperCase(); commit(); } })),
        statusDot(s, x.id, x.enabled), rowControls(list, x))),
      h('div', { class: 'line wrap' },
        h('button', { class: 'btn', disabled: full(list, LIMITS.symbols), onClick: () => stockSearch(s) }, icon('search'), 'Rechercher un titre…'),
        h('button', { class: 'btn', disabled: full(list, LIMITS.symbols), onClick: (e) => openMenu(e.currentTarget, STOCK_IDEAS.map(([name, symbol]) => (symbol
          ? { label: name, disabled: list.some((x) => x.symbol === symbol), action: () => { list.push(stockSymbol(symbol, t(name))); commit(); render(); } } : { heading: name }))) }, 'Suggestions', icon('down')), fullNote(list, LIMITS.symbols)),
    ], "Les symboles sont ceux de Yahoo Finance : « .TO » pour la Bourse de Toronto (SHOP.TO), « =X » pour une paire de devises (USDCAD=X), « ^ » pour un indice (^GSPTSE)."),
    group('Affichage', [
      line('Variation du jour', toggle(o, 'showChange', { label: 'Variation du jour' })),
      line('Courbe', select(o, 'curve', [['1d', 'La séance'], ['1mo', 'Le dernier mois'], ['', 'Aucune']], { label: 'Courbe' })),
    ], "Cours fournis par Yahoo Finance, sans clé, souvent différés d'une quinzaine de minutes. À titre indicatif seulement : ce service n'est pas garanti et peut cesser de répondre.")];
  }

  // --- Liens et services ---
  function linksEditor(s) {
    const o = s.links, list = o.items;
    const iconPick = (item) => {
      const button = h('button', { class: 'icon-btn', title: 'Choisir une icône', 'aria-label': t('Choisir une icône pour {0}', item.name || item.url), onClick: () => openPopover(button, (close) => [
        h('button', { class: 'btn small', onClick: () => { item.icon = ''; commit(); render(); close(); } }, 'Celle du site'),
        h('div', { class: 'icon-grid' }, SF_NAMES.map((name) => h('button', { class: item.icon === name ? 'on' : null, 'aria-label': name, onClick: () => { item.icon = name; commit(); render(); close(); } }, sfIcon(name))))]) }, item.icon ? sfIcon(item.icon) : icon('image'));
      return button;
    };
    return [group('Adresses', [
      list.map((x) => h('div', { class: 'item tall' },
        toggle(x, 'enabled', { label: t('Activer {0}', x.name || x.url), rerender: true }),
        h('div', { class: 'fields' }, text(x, 'name', { placeholder: 'Nom' }),
          h('input', { class: 'sub mono', value: x.url, placeholder: 'https://exemple.com ou 192.168.1.10:8080', 'aria-label': 'Adresse', inputmode: 'url', autocapitalize: 'off', spellcheck: 'false', onChange: completeOn(x, 'url'), onInput: (e) => { x.url = e.target.value; commit(); } }),
          o.check && h('label', { class: 'sub-line check-line' }, h('input', { type: 'checkbox', checked: x.check !== false, onChange: (e) => { x.check = e.target.checked; commit(); render(); } }), h('span', {}, 'Surveiller'),
            x.check !== false && h('input', { class: 'sub mono', value: x.checkURL, placeholder: 'autre adresse : tcp://nas:22', 'aria-label': 'Adresse à vérifier', autocapitalize: 'off', spellcheck: 'false', onInput: (e) => { x.checkURL = e.target.value.trim(); commit(); } }))),
        iconPick(x), rowControls(list, x))),
      h('div', { class: 'line wrap' }, h('button', { class: 'btn', disabled: full(list, LIMITS.links), onClick: () => { list.push(linkItem()); commit(); render(); } }, icon('plus'), 'Ajouter une adresse'), fullNote(list, LIMITS.links)),
    ], 'Un site favori, ou un service de votre maison. L’icône est celle du site, sauf si vous en choisissez une. Pour surveiller autre chose que la page elle-même, donnez une autre adresse : une page de contrôle, ou un port (tcp://nas:22).'),
    group('Affichage', [line('Présentation', select(o, 'layout', [['grid', 'Vignettes'], ['list', 'Liste']], { label: 'Présentation' }))]),
    group('Surveillance', [
      line('Vérifier que les adresses répondent', toggle(o, 'check', { label: 'Vérifier que les adresses répondent', rerender: true })),
      o.check && line('Notifier les pannes', toggle(o, 'notify', { label: 'Notifier les pannes' })),
    ], 'Le serveur de Lookout visite chaque adresse à l’intervalle de la section. Un certificat non reconnu (courant chez soi) n’est pas une panne ; expiré ou bientôt expiré, il est signalé. Une panne est annoncée après deux essais manqués, et son retour aussi (Réglages → Notifications pour abonner un appareil).')];
  }

  // --- Images et caméras ---
  const IMAGE_IDEAS = [['Satellite : est du Canada (NOAA)', 'https://cdn.star.nesdis.noaa.gov/GOES19/ABI/SECTOR/ne/GEOCOLOR/1200x1200.jpg', 'https://www.star.nesdis.noaa.gov/GOES/sector.php?sat=G19&sector=ne', 900],
    ['Aurores boréales (NOAA)', 'https://services.swpc.noaa.gov/images/animations/ovation/north/latest.jpg', 'https://www.swpc.noaa.gov/products/aurora-30-minute-forecast', 900], ['Le Soleil en ce moment (NASA)', 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_512_0193.jpg', 'https://sdo.gsfc.nasa.gov/', 3600]];
  function imageEditor(s) {
    const o = s.image, list = o.items;
    return [group('Images', [
      list.map((x) => h('div', { class: 'item tall' },
        toggle(x, 'enabled', { label: t('Activer {0}', x.name), rerender: true }),
        h('div', { class: 'fields' }, text(x, 'name', { placeholder: 'Nom (facultatif)' }),
          x.proxy ? secret(x, 'url', { placeholder: 'http://192.168.1.20/photo.jpg', label: 'Adresse de l’image', hidden: false, class: 'sub mono', inputmode: 'url' })[0]
            : h('input', { class: 'sub mono', value: x.url, placeholder: 'https://exemple.com/webcam.jpg', 'aria-label': 'Adresse de l’image', inputmode: 'url', autocapitalize: 'off', spellcheck: 'false', onChange: completeOn(x, 'url'), onInput: (e) => { x.url = e.target.value; commit(); } }),
          h('input', { class: 'sub mono', value: x.link, placeholder: 'page à ouvrir d’un clic (facultatif)', 'aria-label': 'Page à ouvrir', inputmode: 'url', autocapitalize: 'off', spellcheck: 'false', onChange: completeOn(x, 'link'), onInput: (e) => { x.link = e.target.value; commit(); } }),
          h('label', { class: 'sub-line check-line' }, h('input', { type: 'checkbox', checked: x.proxy, onChange: (e) => { x.proxy = e.target.checked; commit(); render(); } }), h('span', {}, 'Prise par le serveur de Lookout'))),
        rowControls(list, x))),
      h('div', { class: 'line wrap' }, h('button', { class: 'btn', disabled: full(list, LIMITS.images), onClick: () => { list.push(imageItem()); commit(); render(); } }, icon('plus'), 'Ajouter une image'), fullNote(list, LIMITS.images),
        h('button', { class: 'btn', disabled: full(list, LIMITS.images), onClick: (e) => openMenu(e.currentTarget, IMAGE_IDEAS.map(([name, url, link, seconds]) => ({ label: name, disabled: list.some((x) => x.url === url), action: () => { list.push({ ...imageItem(t(name), url), link }); if (list.length === 1) o.seconds = seconds; commit(); render(); } }))) }, 'Suggestions', icon('down'))),
    ], 'L’adresse d’une image (JPEG, PNG, WebP) : webcam, caméra, carte… « Prise par le serveur » sert à une caméra du réseau local, à une adresse sans HTTPS ou qui contient un mot de passe (http://nom:motdepasse@…) : elle reste alors sur le serveur et n’est plus affichée.'),
    group('Mise à jour', [line('Redemander l’image', select(o, 'seconds', [[10, '10 secondes'], [30, '30 secondes'], [60, '1 minute'], [300, '5 minutes'], [900, '15 minutes'], [3600, '1 heure']], { label: 'Redemander l’image' }))], 'Seulement pendant que la page est à l’écran.')];
  }

  // --- Notes et listes ---
  function notesEditor(s) {
    const o = s.notes;
    return group('Contenu', [line('Forme', seg(o, 'mode', [['list', 'Liste à cocher'], ['note', 'Note libre']]))], 'Le contenu s’écrit directement dans la carte, et suit sur tous vos appareils. Passer d’une forme à l’autre garde les deux. Dans une liste, le menu « … » d’un élément lui donne une échéance, une répétition et un rappel.');
  }

  // --- Courriels non lus ---
  /** « imap.exemple.com:143 » : le port passe dans son champ. */
  const splitPort = (a) => () => {
    const [, host, port] = /^(?:\w+:\/\/)?(\[[^\]]+\]|[^:/]+):(\d{1,5})\/?$/.exec(a.host) ?? [];
    if (Number(port) >= 1 && Number(port) <= 65535) { a.host = host; a.port = Number(port); commit(); render(); }
  };
  function mailEditor(s) {
    const o = s.mail, list = o.accounts;
    return [group('Boîtes', [
      list.map((a) => h('div', { class: 'item top tall' },
        toggle(a, 'enabled', { label: t('Activer {0}', a.name || a.user), rerender: true }),
        h('div', { class: 'fields' }, text(a, 'name', { placeholder: 'Nom de la boîte' }),
          h('div', {}, seg(a, 'protocol', [['imap', 'IMAP'], ['jmap', 'JMAP']])),
          h('input', { class: 'sub mono', value: a.host, placeholder: a.protocol === 'jmap' ? 'https://mail.exemple.com' : 'imap.exemple.com', 'aria-label': 'Serveur', autocapitalize: 'off', spellcheck: 'false', onChange: a.protocol === 'jmap' ? completeOn(a, 'host') : splitPort(a), onInput: (e) => { a.host = e.target.value.trim(); commit(); } }),
          a.protocol === 'imap' && h('div', { class: 'sub-line pair' }, select(a, 'security', [['tls', 'TLS'], ['starttls', 'STARTTLS'], ['none', 'Sans chiffrement']], { label: 'Sécurité' }),
            h('input', { class: 'field port', type: 'number', min: '1', max: '65535', value: String(a.port), 'aria-label': 'Port', onChange: (e) => { a.port = Math.min(65535, Math.max(1, Math.round(Number(e.target.value)) || 993)); e.target.value = String(a.port); commit(); } })),
          h('input', { class: 'sub', value: a.user, placeholder: a.protocol === 'jmap' ? 'Utilisateur (vide avec un jeton d’accès)' : 'Utilisateur (souvent l’adresse)', 'aria-label': 'Utilisateur', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', onInput: (e) => { a.user = e.target.value.trim(); commit(); } }),
          h('div', { class: 'sub-line' }, secret(a, 'password', { placeholder: 'Mot de passe d’application ou jeton', label: 'Mot de passe' })),
          h('input', { class: 'sub', value: a.folder, placeholder: 'Dossier (boîte de réception si vide)', 'aria-label': 'Dossier', autocapitalize: 'off', spellcheck: 'false', onInput: (e) => { a.folder = e.target.value; commit(); } })),
        statusDot(s, a.id, a.enabled), rowControls(list, a))),
      h('div', { class: 'line wrap' }, h('button', { class: 'btn', disabled: full(list, LIMITS.mailboxes), onClick: () => { list.push(mailAccount()); commit(); render(); } }, icon('plus'), 'Ajouter une boîte'), fullNote(list, LIMITS.mailboxes)),
    ], `${t(o.letters ? 'Lookout lit les messages des trente derniers jours de ce dossier, sans rien y changer : un message marqué comme lu ne l’est que dans Lookout.' : 'Lookout lit seulement l’en-tête des messages non lus, sans rien modifier.')} ${t('Avec Gmail ou iCloud, créez un mot de passe d’application ; avec Fastmail ou Stalwart, un jeton. Outlook.com et Microsoft 365 n’acceptent plus de mot de passe en IMAP. Il reste sur le serveur, n’est plus affiché une fois enregistré, et ne sert qu’au serveur qui l’a accepté.')}`),
    // Infolettres : les messages d'un dossier deviennent des articles, lus dans le lecteur.
    group('Infolettres', [
      line('Lire les messages comme des articles', toggle(o, 'letters', { label: 'Lire les messages comme des articles', rerender: true })),
    ], 'Pour un dossier où vos infolettres sont rangées (par un filtre de votre messagerie, par exemple « Infolettres ») : chaque message devient un article, qui s’ouvre dans le lecteur de Lookout, sans pixels espions ni lignes de désabonnement. Ses images viennent de l’expéditeur : coupez « Images » pour ne rien lui demander.'),
    o.letters ? articleDisplay(s, 'letters') : group('Affichage', [
      line('Adresse de votre webmail', text(o, 'webmail', { placeholder: 'https://… (Harfang, Gmail…)', mono: true, url: true, label: 'Adresse de votre webmail' })),
      line('Expéditeur', toggle(o, 'showSender', { label: 'Expéditeur' })),
      line('Début du message (JMAP)', toggle(o, 'showPreview', { label: 'Début du message' })),
    ], 'Un clic sur un message ouvre votre webmail.')];
  }

  function editor(s) {
    return [commonGroup(s),
      s.kind === 'feed' && [s.feed.youtube ? youtubeSources(s) : feedSources(s), articleDisplay(s, 'feed')],
      s.kind === 'top' && [more.topEditor(s), articleDisplay(s, 'top'), more.topNotices(s)],
      s.kind === 'gas' && more.gasEditor(s),
      s.kind === 'watch' && more.watchEditor(s),
      s.kind === 'wiki' && more.wikiEditor(s),
      s.kind === 'transit' && more.transitEditor(s),
      s.kind === 'search' && more.searchEditor(s),
      s.kind === 'media' && more.mediaEditor(s),
      s.kind === 'photos' && more.photosEditor(s),
      s.kind === 'metrics' && more.metricsEditor(s),
      s.kind === 'weather' && weatherEditor(s),
      s.kind === 'hydro' && hydroEditor(s),
      s.kind === 'commute' && commuteEditor(s),
      s.kind === 'sports' && sportsEditor(s),
      s.kind === 'links' && linksEditor(s),
      s.kind === 'image' && imageEditor(s),
      s.kind === 'notes' && notesEditor(s),
      s.kind === 'mail' && mailEditor(s),
      s.kind === 'api' && [apiEditor(s), articleDisplay(s, 'api')],
      s.kind === 'releases' && releasesEditor(s),
      s.kind === 'calendar' && calendarEditor(s),
      s.kind === 'standings' && standingsEditor(s),
      s.kind === 'hass' && hassEditor(s),
      s.kind === 'stocks' && stocksEditor(s),
      null];
  }

  // --- Liste des sections ---
  // La liste est une arborescence : chaque page, puis ses sections dans l'ordre du tableau de bord.
  // On glisse une section pour la changer de place ou de page ; une page repliée reste une cible de dépôt.
  let listEl = null;
  const collapsed = new Set();   // pages repliées (le temps que les réglages restent ouverts)
  const clearMarks = () => { for (const el of listEl?.querySelectorAll('.drop-before, .drop-after, .drop-into') ?? []) el.classList.remove('drop-before', 'drop-after', 'drop-into'); };

  /** Déplace une section : devant ou derrière une autre (`anchorID`), ou à la fin d'une page. Elle prend la page d'arrivée. */
  function moveSection(id, pageID, anchorID = null, after = false) {
    const list = config().sections, from = list.findIndex((x) => x.id === id);
    if (from < 0 || id === anchorID) return;
    const [moved] = list.splice(from, 1);
    if (moved.page !== pageID) { moved.page = pageID; moved.column = -1; }
    let at = anchorID ? list.findIndex((x) => x.id === anchorID) + (after ? 1 : 0) : -1;
    if (at < 0) at = list.findLastIndex((x) => x.page === pageID) + 1 || list.length;   // fin de la page
    list.splice(at, 0, moved);
    collapsed.delete(pageID);
    commit(); render();
  }

  // Glisser une section dans la liste, à la souris comme au doigt. À la souris, on la saisit n'importe où ;
  // au doigt, par sa poignée (à droite), pour que la liste continue de défiler normalement sous le pouce.
  let listDrag = null, skipClick = false;
  /** Où la section atterrirait si on la lâchait à cet endroit : une autre section (avant ou après), ou une page. */
  function listTarget(x, y) {
    const el = document.elementFromPoint(x, y);
    if (!el || !listEl?.contains(el)) return null;
    const item = el.closest('.s-item');
    if (item) {
      const r = item.getBoundingClientRect(), after = y > r.top + r.height / 2;
      return { el: item, mark: after ? 'drop-after' : 'drop-before', page: item.dataset.page, anchor: item.dataset.section, after };
    }
    const group = el.closest('.s-group');
    return group ? { el: group, mark: 'drop-into', page: group.dataset.page } : null;
  }
  function moveListDrag(e) {
    const d = listDrag;
    if (!d || e.pointerId !== d.pointerId) return;
    d.x = e.clientX; d.y = e.clientY;
    if (!d.active) {
      if (Math.hypot(d.x - d.startX, d.y - d.startY) < 6) return;
      d.active = true;
      const r = d.item.getBoundingClientRect();
      d.ghost = d.item.cloneNode(true);
      d.ghost.classList.add('s-ghost');
      d.ghost.style.width = `${r.width}px`;
      d.dx = d.startX - r.left; d.dy = d.startY - r.top;
      document.body.append(d.ghost);
      d.item.classList.add('dragging');
      document.body.classList.add('is-dragging');
      const loop = () => {
        if (listDrag !== d) return;
        // Près du haut ou du bas de la liste : elle défile toute seule.
        const r2 = listEl.getBoundingClientRect(), edge = 36;
        if (d.y < r2.top + edge) listEl.scrollTop -= 8; else if (d.y > r2.bottom - edge) listEl.scrollTop += 8;
        requestAnimationFrame(loop);
      };
      loop();
    }
    e.preventDefault();
    d.ghost.style.transform = `translate(${d.x - d.dx}px, ${d.y - d.dy}px)`;
    clearMarks();
    d.target = listTarget(d.x, d.y);
    if (d.target && d.target.anchor !== d.id) d.target.el.classList.add(d.target.mark); else if (d.target?.anchor === d.id) d.target = null;
  }
  function endListDrag(e) {
    const d = listDrag;
    if (!d || (e && e.pointerId !== d.pointerId)) return;
    listDrag = null;
    window.removeEventListener('pointermove', moveListDrag);
    window.removeEventListener('pointerup', endListDrag);
    window.removeEventListener('pointercancel', endListDrag);
    if (!d.active) return;
    d.ghost.remove();
    d.item.classList.remove('dragging');
    document.body.classList.remove('is-dragging');
    clearMarks();
    skipClick = true;
    setTimeout(() => { skipClick = false; }, 50);
    const target = e?.type === 'pointerup' ? d.target : null;
    if (!target) return;
    let page = target.page;
    if (page === '+') {
      if (pagesFull()) return;
      const created = newPage(t('Nouvelle page'));
      config().pages.push(created);
      page = created.id;
    }
    moveSection(d.id, page, target.anchor, target.after);
  }
  function enableListDrag(item, s, handle) {
    const start = (e) => {
      if (listDrag || (e.pointerType === 'mouse' && e.button !== 0)) return;
      // Au doigt, seule la poignée lance le déplacement.
      if (e.pointerType === 'touch' && !handle.contains(e.target)) return;
      listDrag = { id: s.id, item, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, active: false, target: null };
      window.addEventListener('pointermove', moveListDrag, { passive: false });
      window.addEventListener('pointerup', endListDrag);
      window.addEventListener('pointercancel', endListDrag);
    };
    item.addEventListener('pointerdown', start);
  }

  function sectionItem(s) {
    const handle = h('span', { class: 's-grip', title: 'Glisser pour déplacer', 'aria-hidden': 'true' }, icon('drag'));
    const item = h('button', { class: `s-item${s.enabled ? '' : ' off'}`, 'aria-current': s.id === ui.selected ? 'true' : null,
      onClick: () => { if (skipClick) return; ui.selected = s.id; ui.detail = true; render(); } },
    badge(s, true), h('span', { class: 'names' }, h('span', {}, s.title || 'Sans titre'), h('small', {}, t(KINDS[s.kind].label))),
    !s.enabled && h('span', { title: 'Section masquée' }, icon('hide')), handle);
    item.dataset.section = s.id;
    item.dataset.page = s.page;
    enableListDrag(item, s, handle);
    return h('li', {}, item);
  }
  let renamingPage = null;   // id de la page dont on saisit le nom dans la liste
  /** Menu d'une page : la renommer, changer son ordre, la supprimer (ses sections passent sur une autre page). */
  function pageMenu(anchor, p) {
    const pages = config().pages, sections = config().sections, i = pages.indexOf(p);
    const move = (offset) => () => { movePageIn(config().pages, p.id, offset); commit(); render(); };
    openMenu(anchor, [
      { label: 'Renommer', action: () => { renamingPage = p.id; refreshList(); } },
      { label: 'Monter', icon: icon('up'), disabled: i === 0, action: move(-1) },
      { label: 'Descendre', icon: icon('down'), disabled: i === pages.length - 1, action: move(1) },
      '-',
      { label: 'Supprimer la page', icon: icon('trash'), disabled: pages.length < 2, action: async () => {
        const count = sections.filter((x) => x.page === p.id).length;
        if (count && !await confirmDialog('Supprimer cette page ?', tn(count, 'Sa section sera déplacée vers une autre page, pas supprimée.', 'Ses {0} sections seront déplacées vers une autre page, pas supprimées.'), 'Supprimer')) return;
        app.withUndo('Page supprimée', () => removePageFrom(config(), p.id));
        render();
      } },
    ]);
  }
  /** Champ qui remplace le nom d'une page pendant qu'on la renomme. Entrée ou un clic ailleurs valide, Échap annule. */
  function pageNameField(p) {
    const shown = t(p.name), input = h('input', { class: 'field s-page-name', value: shown, maxlength: '40', placeholder: t('Nom de la page'), 'aria-label': 'Nom de la page' });
    const done = (save) => {
      if (renamingPage !== p.id) return;
      renamingPage = null;
      const name = input.value.trim().slice(0, 40);
      if (save && name && name !== shown) { p.name = name; commit(); }
      refreshList();
    };
    input.addEventListener('blur', () => done(true));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); done(true); } else if (e.key === 'Escape') { e.stopPropagation(); done(false); }
    });
    setTimeout(() => { input.focus(); input.select(); });
    return input;
  }
  function sectionItems() {
    const pages = config().pages, sections = config().sections;
    const groups = pages.map((p) => {
      const mine = sections.filter((s) => s.page === p.id), open = !collapsed.has(p.id), name = t(p.name || 'Sans titre');
      const head = renamingPage === p.id ? h('div', { class: 's-page-row' }, pageNameField(p)) : h('div', { class: 's-page-row' },
        h('button', { class: 's-page', 'aria-expanded': String(open), title: open ? 'Replier la page' : 'Déplier la page',
          onClick: () => { if (open) collapsed.add(p.id); else collapsed.delete(p.id); refreshList(); },
          onDblclick: () => { renamingPage = p.id; refreshList(); } },
        icon(open ? 'down' : 'right'), h('span', { class: 'grow' }, document.createTextNode(name)), h('small', {}, String(mine.length))),
        h('button', { class: 'icon-btn s-page-more', title: 'Options de la page', 'aria-label': t('Options de la page {0}', name), onClick: (e) => pageMenu(e.currentTarget, p) }, icon('more')));
      const group = h('li', { class: 's-group' }, head,
        open && h('ul', { role: 'list', 'aria-label': name }, mine.map(sectionItem),
          !mine.length && h('li', { class: 's-empty' }, 'Glissez une section ici')));
      group.dataset.page = p.id;   // sur l'en-tête, ou dans le vide de la page : la section se range à la fin
      return group;
    });
    const add = h('li', { class: 's-group' }, h('button', { class: 's-page add', title: pagesFull() || 'Ajouter une page', disabled: Boolean(pagesFull()),
      onClick: () => { if (pagesFull()) return; const page = newPage(t('Nouvelle page')); config().pages.push(page); commit(); renamingPage = page.id; refreshList();
        setTimeout(() => listEl?.querySelector('.s-page-name')?.scrollIntoView({ block: 'nearest' })); } }, icon('plus'), h('span', { class: 'grow' }, 'Nouvelle page')));
    add.dataset.page = '+';
    return [...groups, add];
  }
  function refreshList() { listEl?.replaceChildren(...sectionItems()); }

  /** Monte ou descend la section choisie parmi celles de sa page ; au bout, elle passe sur la page voisine. */
  function moveSelected(offset) {
    const list = config().sections, pages = config().pages, s = list.find((x) => x.id === ui.selected);
    if (!s) return;
    const mine = list.filter((x) => x.page === s.page), i = mine.indexOf(s), neighbour = mine[i + offset];
    if (neighbour) return moveSection(s.id, s.page, neighbour.id, offset > 0);
    const page = pages[pages.findIndex((p) => p.id === s.page) + offset];
    if (!page) return;
    const first = list.find((x) => x.page === page.id);
    moveSection(s.id, page.id, offset > 0 ? first?.id ?? null : null, false);
  }

  async function deleteSection(s) {
    const list = config().sections;
    if (!await confirmDialog('Supprimer cette section ?', 'La section et ses sources seront supprimées. Pour la retirer temporairement, désactivez-la plutôt.', 'Supprimer')) return;
    const i = list.findIndex((x) => x.id === s.id);
    if (i < 0) return;
    app.withUndo(t('Section « {0} » supprimée', t(s.title)), () => { list.splice(i, 1); });
    ui.selected = (list.filter((x) => x.page === s.page)[0] ?? list[Math.min(i, list.length - 1)])?.id ?? null;
    ui.detail = false;
    render();
  }
  function duplicateSection(s) {
    if (sectionsFull()) return;
    const list = config().sections, copy = JSON.parse(JSON.stringify(s));
    copy.id = uuid();
    copy.title += t(' (copie)');
    copy.column = -1;
    // Les clés et jetons sont masqués ici : le serveur les reprend de la section d'origine (voir lib/secrets.js).
    copy.copyOf = s.id;
    for (const item of [...copy.calendar.calendars, ...copy.mail?.accounts ?? [], ...copy.image?.items ?? []]) item.copyOf = item.id;
    for (const x of [...copy.feed.sources, ...copy.commute.routes, ...copy.sports.leagues, ...copy.calendar.calendars, ...copy.standings.leagues, ...copy.links?.items ?? [], ...copy.image?.items ?? [], ...copy.notes?.items ?? [], ...copy.mail?.accounts ?? [], ...copy.hass.entities, ...copy.stocks.symbols, ...copy.watch?.pages ?? []]) x.id = uuid();
    list.splice(list.indexOf(s) + 1, 0, copy);
    ui.selected = copy.id;
    commit(); render();
  }
  /** Bas de la fiche d'une section : ce qu'on peut faire de la section entière. */
  const sectionActions = (s) => group('Cette section', [
    line('Dupliquer', h('button', { class: 'btn', disabled: Boolean(sectionsFull()), title: sectionsFull() || null, onClick: () => duplicateSection(s) }, icon('copy'), 'Dupliquer')),
    sectionsFull() && h('div', { class: 'line' }, h('small', {}, sectionsFull())),
    line('Supprimer', h('button', { class: 'btn danger', onClick: () => deleteSection(s) }, icon('trash'), 'Supprimer…')),
  ], "Pour retirer une section du tableau de bord sans perdre ses réglages, désactivez plutôt « Afficher dans le tableau de bord ».");

  function sectionsTab() {
    const list = config().sections, selected = list.find((s) => s.id === ui.selected);
    listEl = h('ul', { class: 's-tree', role: 'list', 'aria-label': 'Sections' }, sectionItems());   // rôle redit : sans puces, VoiceOver n'y voit plus une liste
    const foot = h('div', { class: 's-list-foot' },
      // La nouvelle section rejoint la page de celle qui est sélectionnée, sinon la page affichée.
      h('button', { class: 'btn small', title: sectionsFull() || 'Ajouter une section', disabled: Boolean(sectionsFull()), onClick: (e) => addSectionMenu(e.currentTarget, (s) => {
        if (sectionsFull()) return;
        s.page = selected?.page ?? app.currentPage(); list.push(seedSection(s, config())); ui.selected = s.id; ui.detail = true; commit(); render(); }) }, icon('plus'), 'Section'),
      h('span', { style: { flex: '1' } }),
      h('button', { class: 'icon-btn', title: 'Monter la section', 'aria-label': 'Monter la section', disabled: !selected, onClick: () => moveSelected(-1) }, icon('up')),
      h('button', { class: 'icon-btn', title: 'Descendre la section', 'aria-label': 'Descendre la section', disabled: !selected, onClick: () => moveSelected(1) }, icon('down')));
    const pane = h('div', { class: 's-pane' }, selected ? [editor(selected), sectionActions(selected)]
      : h('div', { class: 'error-state' }, h('strong', {}, 'Aucune section sélectionnée'), h('span', {}, 'Choisissez une section dans la liste, ou ajoutez-en une.')));
    return h('div', { class: `settings-body sections${ui.detail && selected ? ' detail' : ''}` }, h('div', { class: 's-list' }, listEl, foot), pane);
  }

  // --- Rubriques des préférences ---
  /** Une rubrique : une colonne de lecture confortable, précédée d'une phrase qui dit à quoi elle sert. */
  const heading = (intro) => intro && h('p', { class: 's-intro' }, intro);
  const pane = (intro, ...content) => h('div', { class: 'settings-body' }, h('div', { class: 's-pane' }, h('div', { class: 's-col' }, heading(intro), content)));

  const TRANSLATED = [['en', 'En anglais'], ['fr', 'En français'], ['es', 'En espagnol'], ['de', 'En allemand'], ['it', 'En italien'], ['pt', 'En portugais']];
  let translationStatus = null, translationAt = 0;
  function generalPane() {
    const g = config().general, here = getLang(), froms = TRANSLATED.filter(([code]) => code !== here);
    // L'état de la traduction se relit quand on ouvre le volet, pas à chaque dessin.
    if (g.translateTitles && Date.now() - translationAt > 20e3) { translationAt = Date.now(); api('/api/translation').then((status) => { const changed = JSON.stringify(status) !== JSON.stringify(translationStatus); translationStatus = status; if (changed) refreshSettings(); }).catch(() => {}); }
    // Ce qui empêche la traduction de marcher, dit là où on l'a allumée.
    const trouble = g.translateTitles && (translationStatus?.key === false ? t('Clé Anthropic manquante : saisissez-la dans Réglages → Résumé par courriel, ou demandez-la à un administrateur')
      : translationStatus?.error ? t('La traduction a échoué : {0}. Lookout réessaie dans quelques minutes.', translationStatus.error.message) : null);
    return pane("La langue, les unités et le rythme auquel Lookout interroge vos sources.",
      group('Langue', [
        line('Langue', h('span', { onChange: () => { app.renderAll(); render(); } }, select(g, 'language', [['auto', 'Automatique'], ['fr', 'Français'], ['en', 'English']], { label: 'Langue' }))),
        line('Traduire les titres et les résumés', toggle(g, 'translateTitles', { label: 'Traduire les titres et les résumés', rerender: true })),
        trouble && h('p', { class: 'form-note error', role: 'alert' }, icon('warning'), ' ', trouble),
        g.translateTitles && h('div', { class: 'line' }, more.chips(froms, (code) => !g.translateKeep.includes(code), (code, on) => { g.translateKeep = froms.map(([x]) => x).filter((x) => (x === code ? !on : g.translateKeep.includes(x))); commit(); }, 'Langues à traduire')),
        line('Traduire le texte à l’ouverture d’un article', toggle(g, 'translateReader', { label: 'Traduire le texte à l’ouverture d’un article' })),
      ], "Automatique suit la langue de l'appareil. La traduction met dans cette langue le titre et le résumé des articles écrits dans une autre, avec Claude Haiku et la clé Anthropic du résumé par courriel, ou la clé partagée. Comptez de l'ordre de 1 $ US par mois. Les pastilles choisissent les langues à traduire : une langue éteinte reste telle quelle. À l'ouverture d'un article, le lecteur peut aussi traduire son texte, ce qui coûte quelques cents par article. Les titres que vous avez choisis ne sont pas traduits."),
      group('Liseuse', [
        line('Adresse de la liseuse', text(g, 'readerEmail', { placeholder: 'ex. nom@kindle.com', type: 'email', label: 'Adresse de la liseuse', max: 200 })),
      ], "Dans À lire plus tard et dans le lecteur, « Livre EPUB » met des articles dans un livre pour votre liseuse : à télécharger, ou envoyé par courriel à cette adresse. Pour une Kindle, c'est son adresse « Envoyer vers Kindle » (chez Amazon, autorisez aussi l'adresse d'envoi de Lookout). Le serveur doit pouvoir envoyer des courriels."),
      group('Unités', [
        line('Unités', select(g, 'units', [['metric', 'Métrique (°C, km)'], ['imperial', 'Impérial (°F, mi)']], { label: 'Unités' })),
      ]),
      group("Message d'accueil", [
        line("Afficher le message d'accueil", toggle(g, 'showGreeting', { label: "Message d'accueil" })),
        line('Votre prénom', text(g, 'displayName', { placeholder: 'Facultatif', label: 'Votre prénom' })),
        line("Afficher le coup d'œil", toggle(g, 'showGlance', { label: "Coup d'œil", rerender: true })),
        g.showGlance && h('div', { class: 'line' }, more.chips(GLANCE_ITEMS, (id) => g.glance.includes(id), (id, on) => { g.glance = GLANCE_ITEMS.map(([x]) => x).filter((x) => (x === id ? on : g.glance.includes(x))); commit(); }, 'Ce que montre le coup d’œil')),
      ], 'Le coup d’œil prend ce qui compte en ce moment dans toutes vos pages (le trajet, dans la page affichée). Touchez une de ses puces pour aller à sa carte.'),
      copyOffered() && group('Hors connexion', [
        line('Garder une copie sur cet appareil', h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: copyHere(g), 'aria-label': 'Garder une copie sur cet appareil', onChange: (e) => keepCopy(copyHere(g, e.target.checked)) })),
      ], 'Quand le serveur ne répond pas (panne, avion, métro), Lookout s’ouvre quand même et montre les dernières données reçues, avec leur heure. Ce que vous y changez part dès son retour. Ce choix ne vaut que pour cet appareil ; la copie est effacée quand vous vous déconnectez.'),
      group('Clavier', [
        line('Raccourcis à une seule touche', toggle(g, 'singleKeys', { label: 'Raccourcis à une seule touche' })),
      ], "R actualise, E organise, M marque tout comme lu… (touche « ? » pour la liste). Désactivez-les si une touche les déclenche malgré vous, par exemple avec la saisie vocale. ⌘K, ⌘, et Échap restent actifs."),
      more.searchGroup(),
      group('Mise à jour des sources', [
        // Après le changement, on redemande les sections : le serveur applique tout de suite le nouvel intervalle.
        line('Intervalle par défaut', h('span', { onChange: () => app.saveNow().then(() => app.refreshAll()) }, select(g, 'refreshMinutes',
          REFRESH_CHOICES.map((m) => [m, INTERVAL_LABELS[m]]), { label: 'Intervalle par défaut' }))),
      ], "Chaque source est interrogée au plus une fois par intervalle, même si vous ouvrez ou actualisez la page plus souvent. Cela évite qu'un site vous bloque pour avoir demandé trop souvent. Chaque section peut avoir son propre intervalle, dans ses réglages : par défaut, les pointages et les trajets sont interrogés toutes les 5 minutes. L'icône de rechargement d'une carte met cette section à jour tout de suite."));
  }
  function appearancePane() {
    const g = config().general;
    return pane("L'allure du tableau de bord sur tous vos appareils.",
      group('Couleurs', [
        line('Thème', seg(g, 'appearance', [['system', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']])),
        line("Couleur d'accent", swatches(g, 'accentHex')),
        line('Arrière-plan teinté', toggle(g, 'tintedBackdrop', { label: 'Arrière-plan teinté' })),
      ], "Automatique suit le mode clair ou sombre de chaque appareil."),
      group('Disposition', [
        line('Taille du texte', select(g, 'textSize', [['small', 'Petite'], ['normal', 'Normale'], ['large', 'Grande'], ['larger', 'Très grande']], { label: 'Taille du texte' })),
        line('Densité', select(g, 'density', [['compact', 'Compacte'], ['comfortable', 'Confortable'], ['spacious', 'Aérée']], { label: 'Densité' })),
        line('Colonnes', select(g, 'columns', [[0, 'Automatique'], [1, '1'], [2, '2'], [3, '3'], [4, '4']], { label: 'Colonnes' })),
      ], "Sur un écran étroit comme celui d'un iPhone, les cartes passent automatiquement sur une colonne."),
      group('Sur un téléphone', [
        line('Onglets des pages', seg(g, 'phoneTabs', [['bottom', 'En bas'], ['top', 'En haut']])),
        line('Glisser pour changer de page', toggle(g, 'swipePages', { label: 'Glisser pour changer de page' })),
      ], 'En bas, les onglets restent sous le pouce pendant qu’on fait défiler la page. Glissez de côté sur la page pour passer à la suivante ou à la précédente.'));
  }
  function readingPane() {
    const g = config().general;
    return pane("Ce qui s'applique à tous vos fils d'articles. Chaque section a en plus ses propres filtres.",
      group('Lecture', [
        line('Atténuer les articles déjà lus', toggle(g, 'dimReadArticles', { label: 'Atténuer les articles lus' })),
        line("Afficher d'abord les articles nouveaux et non lus", toggle(g, 'unreadFirst', { label: "Afficher d'abord les articles nouveaux et non lus" })),
      ], "L'état « lu » est enregistré sur le serveur : il est partagé entre tous vos appareils. Avec la seconde option, chaque carte montre d'abord les articles arrivés depuis votre dernière visite, puis les autres non lus ; un article déjà lu ne revient que s'il reste de la place. Un article que vous venez d'ouvrir garde sa place jusqu'à la prochaine mise à jour de la section."),
      group('Doublons', [
        line('Afficher chaque nouvelle une seule fois', toggle(g, 'dedupeArticles', { label: 'Afficher chaque nouvelle une seule fois', rerender: true })),
        g.dedupeArticles && line('Regrouper les articles sur le même sujet', toggle(g, 'groupTopics', { label: 'Regrouper les articles sur le même sujet' })),
      ], "Quand plusieurs sections reçoivent la même nouvelle, sur une même page ou sur des pages différentes, une seule l'affiche : celle dont le titre dit la rubrique de l'article d'après son adresse (lapresse.ca/sports/… dans Sports), ou dont le fil qui l'a donnée porte le nom (La Presse – Sports), sinon la première dans l'ordre des pages. Les autres montrent l'article suivant, et la mention « aussi dans… » les nomme. Avec le regroupement, quand plusieurs sources couvrent le même événement avec des titres proches, un seul article est affiché et il nomme les autres sources ; un clic sur un nom ouvre son article. Le rapprochement se fait sur les mots des titres, dans une même langue : il peut à l'occasion manquer un sujet, ou réunir deux nouvelles voisines."),
      group('Historique', [
        line('Garder l’historique de lecture', toggle(g, 'keepHistory', { label: 'Garder l’historique de lecture' })),
      ], 'Les articles que vous ouvrez, pour les retrouver : menu du compte, touche H, ou la recherche. Les mille derniers, quatre mois au plus, sur votre serveur seulement.'),
      more.keepGroup(),
      group('Lecteur intégré', [
        line('Ouvrir les articles dans Lookout', toggle(g, 'readerDefault', { label: 'Ouvrir les articles dans Lookout' })),
      ], "Le lecteur affiche le texte de l'article sans quitter Lookout. Activé, un clic sur un article l'ouvre dans le lecteur ; sinon, utilisez le bouton en forme de livre sur chaque article. Certains sites réservés aux abonnés ne s'y prêtent pas : un bouton ouvre alors l'article sur le site."),
      group('Filtres pour tous les fils', [
        line('Masquer partout', text(g, 'muteKeywords', { placeholder: 'ex. horoscope, célébrités', label: 'Masquer partout' })),
        line('Mots-clés suivis', text(g, 'highlightKeywords', { placeholder: 'ex. Montréal, tempête', label: 'Mots-clés suivis' })),
      ], "Mots ou expressions séparés par des virgules, cherchés dans le titre et le résumé. Ils s'ajoutent aux filtres propres à chaque section. Un article qui contient un mot-clé suivi est mis en évidence dans toutes vos sections ; pour en être aussi averti, voyez Notifications."),
      more.rulesGroup());
  }
  function notificationsPane() {
    return pane("Être averti d’une alerte météo, d’un match, d’un rendez-vous, d’une panne ou d’un nouvel article, même quand Lookout est fermé.", notificationsGroup(config().general));
  }
  // --- Résumé par courriel ---
  // Un résumé quotidien des pages et sections choisies, envoyé à l'heure dite. Il n'a pas de carte.
  let digestStatus = null, digestNote = null, digestBusy = false, digestTimer = null;
  function digestPane() {
    const d = config().digest, pagesList = config().pages, all = config().sections;
    const loadStatus = () => api('/api/digest').then((status) => { digestStatus = status; if (ui.tab === 'digest') refreshSettings(); }).catch(() => {});
    if (!digestStatus) { digestStatus = {}; loadStatus(); }
    // Heure, adresse ou activation changées : l'heure du prochain envoi se recalcule, une fois la saisie terminée.
    const reschedule = () => { clearTimeout(digestTimer); digestTimer = setTimeout(() => app.saveNow().then(loadStatus), 900); };
    const shared = app.sharedKeys?.anthropicKey, chosen = new Set(d.sections);
    const ROLE = { points: 'Points du résumé', videos: 'Nouvelles vidéos, 24 h', glance: "Coup d'œil" };
    const setMany = (ids, on) => { for (const id of ids) on ? chosen.add(id) : chosen.delete(id); d.sections = all.filter((x) => chosen.has(x.id)).map((x) => x.id); commit(); render(); };
    const box = (checked, mixed, label, onChange) => { const el = h('input', { type: 'checkbox', class: 'check', checked, 'aria-label': label, onChange: (e) => onChange(e.target.checked) }); el.indeterminate = mixed; return el; };
    const tree = pagesList.map((p) => {
      const eligible = all.filter((x) => x.page === p.id && digestRole(x));
      if (!eligible.length) return null;
      const picked = eligible.filter((x) => chosen.has(x.id)).length;
      return [
        h('label', { class: 'line dg-page' }, box(picked === eligible.length, picked > 0 && picked < eligible.length, p.name || t('Sans titre'), (on) => setMany(eligible.map((x) => x.id), on)),
          h('span', { class: 'lbl grow' }, p.name || t('Sans titre')), h('small', { class: 'sub-line' }, t('{0} sur {1}', picked, eligible.length))),
        eligible.map((x) => h('label', { class: 'line dg-section' }, box(chosen.has(x.id), false, t(x.title), (on) => setMany([x.id], on)),
          badge(x, true), h('span', { class: 'lbl grow' }, x.title, !x.enabled && h('small', { class: 'sub-line' }, 'Masquée du tableau de bord')),
          h('span', { class: 'dg-role' }, ROLE[digestRole(x)])))];
    }).filter(Boolean);
    const sendNow = async () => {
      if (digestBusy) return;
      digestBusy = true; digestNote = null; render();
      try {
        await app.saveNow();
        const sent = await api('/api/digest/send', { method: 'POST', body: {} });
        digestStatus = { ...digestStatus, lastSentAt: sent.lastSentAt, lastError: null };
        digestNote = { text: t('Résumé envoyé à {0}.', sent.to), ok: true };
      } catch (error) { digestNote = { text: error.message, ok: false }; }
      digestBusy = false;
      if (ui.tab === 'digest') render();
    };
    const note = digestNote; digestNote = null;
    const ready = digestStatus.mailReady !== false, last = digestStatus.lastSentAt;
    const status = digestStatus.lastError && (!last || digestStatus.lastErrorAt > last) ? h('span', { class: 'form-note error' }, icon('warning'), ' ', t('Dernier essai : {0}', digestStatus.lastError))
      : h('span', { class: 'sub-line' }, [last ? t('Dernier envoi : {0}', fmt.ago(last)) : t('Aucun envoi pour le moment'),
        digestStatus.nextAt && d.enabled && t('prochain : {0}', `${new Intl.DateTimeFormat(document.documentElement.lang, { weekday: 'long' }).format(digestStatus.nextAt)} ${fmt.time(digestStatus.nextAt)}`)].filter(Boolean).join(' · '));
    return pane("Un résumé de vos pages et sections, écrit par Claude et envoyé par courriel, les jours et à l'heure de votre choix. Il ne prend aucune place sur le tableau de bord.",
      group('Envoi', [
        line('Recevoir un résumé par courriel', h('span', { onChange: reschedule }, toggle(d, 'enabled', { label: 'Recevoir un résumé par courriel' }))),
        line('Heure', text(d, 'time', { type: 'time', bare: false, label: "Heure d'envoi", onInput: reschedule })),
        line('Jours', h('span', { onClick: reschedule }, daysRow(d, 'days'))),
        line('Adresse', text(d, 'emailTo', { type: 'email', bare: false, placeholder: 'vous@exemple.com', label: 'Adresse de courriel', onInput: reschedule })),
        h('div', { class: 'line' }, h('div', { class: 'grow' }, note ? noteView(note) : status),
          h('button', { class: 'btn', disabled: digestBusy || !ready, onClick: sendNow }, digestBusy ? h('span', { class: 'spinner' }) : sfIcon('bolt.fill'), 'Envoyer maintenant')),
      ], ready ? "L'heure est celle du serveur. Si elle est déjà passée quand vous activez le résumé, le premier envoi a lieu le jour choisi suivant. « Envoyer maintenant » produit un résumé à jour et l'envoie tout de suite, en plus de l'envoi planifié ; chaque envoi est un appel à Claude, facturé quelques cents."
        : "L'envoi de courriels n'est pas encore configuré sur ce serveur : un administrateur doit indiquer le serveur d'envoi dans Réglages → Clés partagées."),
      weeklyGroup(d, 'mail'),
      group('Contenu : pages et sections', [
        tree.length ? tree : h('div', { class: 'line' }, 'Aucune section à résumer pour le moment.'),
      ], "Chaque page cochée a son propre résumé dans le courriel, dans l'ordre de vos onglets. Cocher une page coche toutes ses sections. Les fils d'articles fournissent les points du résumé ; les sections YouTube, la liste des nouvelles vidéos des dernières 24 heures ; la météo, l'agenda, les trajets et les pointages, le coup d'œil en tête du courriel. Une section masquée du tableau de bord peut être cochée. Une section ajoutée plus tard n'est pas cochée d'office."),
      group('Rédaction', [
        line('Modèle', select(d, 'model', SUMMARY_MODELS, { label: 'Modèle' })),
        line('Points par page', stepper(d, 'points', 3, 10)),
        line('Accent particulier', text(d, 'focus', { placeholder: 'ex. le Québec et la techno d’abord', label: 'Accent particulier', max: '300' })),
        line('Clé Anthropic', secret(d, 'anthropicKey', { placeholder: shared ? "Fournie par l'administrateur" : 'sk-ant-…', label: 'Clé Anthropic' })),
        digestStatus.spent?.calls > 0 && line(digestStatus.spent.own ? 'Ce mois-ci, avec votre clé' : 'Ce mois-ci, avec la clé partagée', h('span', {}, raw(t('{0} · environ {1} $ US', tn(digestStatus.spent.calls, '{0} résumé', '{0} résumés'), new Intl.NumberFormat(document.documentElement.lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(digestStatus.spent.cost))))),
        !shared && h('div', { class: 'line' }, h('a', { href: 'https://platform.claude.com/settings/keys', target: '_blank', rel: 'noopener noreferrer', class: 'link' },
          'Créer une clé sur platform.claude.com')),
      ], "Chaque résumé envoie à Anthropic les titres et les chapeaux récents des fils cochés (jamais vos réglages, vos clés, votre agenda ni vos données de maison). Un point que Claude ne peut pas rattacher à un article n'est jamais envoyé. Cette clé sert aussi au bouton « Résumer » du lecteur d'article."));
  }
  // Semaine en revue : le jour choisi, à l'heure du résumé, les grandes nouvelles des sept derniers jours. Comme pour le résumé
  // du jour, le courriel se règle dans « Résumé par courriel » et l'épisode dans « Balado » ; les deux partagent le jour.
  let weeklyNote = null, weeklyBusy = false;
  const WEEKLY_MAIL = ['email', 'both'], WEEKLY_CAST = ['podcast', 'both'];
  function weeklyGroup(d, which) {
    if (!digestStatus) { digestStatus = {}; api('/api/digest').then((status) => { digestStatus = status; if (['digest', 'podcast'].includes(ui.tab)) refreshSettings(); }).catch(() => {}); }
    const weekday = (day) => new Intl.DateTimeFormat(document.documentElement.lang, { weekday: 'long', timeZone: 'UTC' }).format(Date.UTC(2026, 10, 1 + day));   // le 1er novembre 2026 est un dimanche
    const mail = WEEKLY_MAIL.includes(d.weekly), cast = WEEKLY_CAST.includes(d.weekly), on = which === 'mail' ? mail : cast;
    const set = (wanted) => {
      const m = which === 'mail' ? wanted : mail, c = which === 'cast' ? wanted : cast;
      d.weekly = m && c ? 'both' : m ? 'email' : c ? 'podcast' : 'off';
      commit(); render();
    };
    const label = which === 'mail' ? 'Recevoir la semaine en revue par courriel' : 'Créer le balado de la semaine en revue';
    const days = digestStatus?.weekDays ?? 0, last = digestStatus?.lastWeeklyAt;
    const prepare = async () => {
      if (weeklyBusy) return;
      weeklyBusy = true; weeklyNote = null; render();
      try {
        await app.saveNow();
        const done = await api('/api/digest/weekly', { method: 'POST', body: {} });
        weeklyNote = { ok: true, text: [done.to && t('Semaine en revue envoyée à {0}.', done.to), done.podcast && t('Épisode en préparation : il paraîtra dans la fenêtre du balado.')].filter(Boolean).join(' ') };
        digestStatus = { ...digestStatus, weekDays: done.days ?? days, lastWeeklyAt: Date.now() };
      } catch (error) { weeklyNote = { ok: false, text: error.message }; }
      weeklyBusy = false;
      if (['digest', 'podcast'].includes(ui.tab)) render();
    };
    const note = weeklyNote; weeklyNote = null;
    return group(which === 'mail' ? 'Semaine en revue' : 'Balado de la semaine en revue', [
      line(label, h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: on, 'aria-label': t(label), onChange: (e) => set(e.target.checked) })),
      on && line('Jour', select(d, 'weekDay', [1, 2, 3, 4, 5, 6, 0].map((day) => [day, raw(weekday(day))]), { label: 'Jour de la semaine en revue' })),
      on && which === 'cast' && !d.sections.length && h('div', { class: 'line' }, h('span', { class: 'lbl' }, 'Aucune section n’est cochée dans Résumé par courriel : le balado serait vide.')),
      on && which === 'cast' && h('div', { class: 'line' }, h('span', { class: 'lbl' }, raw(t('À {0}, avec les sections du résumé par courriel', d.time))), h('button', { class: 'btn', type: 'button', onClick: () => { ui.tab = 'digest'; render(); } }, 'Résumé par courriel')),
      on && h('div', { class: 'line' }, h('div', { class: 'grow' }, note ? noteView(note)
        : h('span', { class: 'sub-line' }, [days ? tn(days, '{0} jour de nouvelles noté', '{0} jours de nouvelles notés') : t('Aucun jour noté pour le moment'),
          last && t('dernière : {0}', fmt.ago(last))].filter(Boolean).join(' · '))),
        h('button', { class: 'btn', disabled: weeklyBusy, onClick: prepare }, weeklyBusy ? h('span', { class: 'spinner' }) : sfIcon('bolt.fill'), 'Préparer maintenant')),
    ], which === 'mail'
      ? "Le jour choisi, à l'heure du résumé, Claude retient les grandes nouvelles des sept derniers jours dans les sections cochées plus bas : celles dont le plus de médias ont parlé et celles qui ont duré. Lookout note les sujets du moment toutes les trois heures dès l'activation ; la première semaine complète arrive donc sept jours plus tard. Le balado de la semaine se règle dans Balado."
      : "L'épisode raconte les grandes nouvelles des sept derniers jours, avec vos voix, votre format et votre durée. Lookout note les sujets du moment toutes les trois heures dès l'activation ; la première semaine complète arrive donc sept jours plus tard. Si le courriel de la semaine part aussi, l'épisode reprend son contenu au lieu de le payer deux fois.");
  }
  // --- Balado ---
  // Préférences des épisodes (voix, format, durée), conservation, balado du résumé du jour et fil pour les apps de balados.
  let podcastFeed = null, podcastNote = null, sampleAudio = null;
  function yearPane() {
    const y = config().year, d = config().digest, hasKey = Boolean(app.sharedKeys?.anthropicKey || d.anthropicKey);
    const categories = h('input', { class: 'field', type: 'text', value: y.categories.join(', '), maxlength: '300', 'aria-label': 'Catégories', autocomplete: 'off',
      onChange: (e) => {
        const list = [...new Map(e.target.value.split(/[,;\n]/).map((x) => x.trim().slice(0, 30)).filter(Boolean).map((x) => [fold(x), x])).values()].slice(0, LIMITS.categories);
        if (list.length) { y.categories = list; commit(); }
        render();
      } });
    return pane('Les moments marquants de chaque mois, gardés d’année en année et rangés par catégorie. Le bouton « L’année » (calendrier) de la barre du haut les montre.',
      group('Archive', [
        line('Garder les moments marquants', toggle(y, 'enabled', { label: 'Garder les moments marquants', rerender: true })),
      ], 'Plusieurs fois par jour, Lookout note les sujets les plus couverts de vos fils d’articles ; les moments de chaque mois en sont tirés. L’archive commence le jour où vous l’activez.'),
      y.enabled && group('Catégories', [
        h('div', { class: 'line wrap' }, h('span', { class: 'lbl' }, 'Catégories'), h('div', { class: 'ctl' }, categories)),
        line('Moments par mois, dans chaque catégorie', seg(y, 'count', YEAR_COUNTS.map((n) => [n, String(n)]))),
      ], 'Séparées par des virgules, huit au plus. Un changement refait le mois en cours ; les mois finis gardent leurs moments, à moins de les refaire depuis la fenêtre « L’année ».'),
      y.enabled && group('Choix des moments', [
        line('Laisser Claude choisir et résumer', toggle(y, 'claude', { label: 'Laisser Claude choisir et résumer', rerender: true })),
        y.claude && !hasKey && h('div', { class: 'line' }, h('span', { class: 'lbl' }, 'Aucune clé Anthropic : en attendant, les moments sont classés selon la couverture.'), h('button', { class: 'btn', type: 'button', onClick: () => { ui.tab = 'digest'; render(); } }, 'Résumé par courriel')),
      ], 'Claude range les sujets dans vos catégories et résume chaque moment : chaque semaine pour le mois en cours, puis une dernière fois quand le mois finit, avec la clé Anthropic du résumé par courriel. Sans lui, les sujets les plus couverts de chaque page sont gardés tels quels, et la page tient lieu de catégorie.'));
  }
  function podcastPane() {
    const p = config().podcast, d = config().digest;
    if (podcastFeed === null) { podcastFeed = ''; api('/api/podcast').then((x) => { podcastFeed = x.feed; if (ui.tab === 'podcast') render(); }).catch(() => {}); }
    const say = (text, ok = false) => { podcastNote = { text, ok }; render(); };
    // Essai d'une voix : un court extrait, fait une fois par voix puis gardé sur le serveur.
    const tryVoice = async (voice, button) => {
      button.disabled = true;
      try {
        const address = `/api/podcast/sample?${new URLSearchParams({ voice, lang: getLang() })}`, answer = await fetch(address, { headers: { 'X-Requested-With': 'lookout' } });
        if (!answer.ok) throw new Error((await answer.json().catch(() => ({}))).error ?? t('Erreur {0}', answer.status));
        sampleAudio?.pause();
        sampleAudio = new Audio(address);
        await sampleAudio.play();
      } catch (error) { say(error.message); } finally { button.disabled = false; }
    };
    const voiceLine = (i, label) => {
      const play = h('button', { class: 'btn', type: 'button', title: 'Écouter cette voix', 'aria-label': t('Écouter cette voix : {0}', p.voices[i]), onClick: (e) => tryVoice(p.voices[i], e.currentTarget) }, icon('play'), 'Essayer');
      return line(label, select(p.voices, i, PODCAST_VOICES.map(([name, gender]) => [name, `${name} · ${t(gender === 'f' ? 'voix féminine' : 'voix masculine')}`]), { label, rerender: true }), play);
    };
    const feedAction = async (renew) => {
      try {
        if (renew && !await confirmDialog(t('Nouvelle adresse ?'), t('L’adresse actuelle cessera de fonctionner : il faudra ajouter la nouvelle dans votre app de balados.'), t('Changer'))) return;
        podcastFeed = (await api('/api/podcast/feed', { method: 'POST', body: { renew } })).feed;
        await copyText(podcastFeed);
        say(t('Adresse copiée.'), true);
      } catch (error) { say(error.message); }
    };
    const note = noteView(podcastNote);
    podcastNote = null;
    const solo = p.format === 'solo';
    return pane('Vos articles racontés comme une émission : ajoutez-les avec le bouton « Ajouter au balado » (casque d’écoute), puis créez l’épisode depuis le bouton Balado de la barre du haut.',
      group('Voix', [voiceLine(0, solo ? 'Animateur' : 'Première voix'), !solo && voiceLine(1, 'Deuxième voix')],
        'Voix Google en français canadien (en anglais américain si l’interface est en anglais). L’essai fait entendre une phrase ; il n’est facturé qu’une fois par voix.'),
      group('Format', [
        h('div', { class: 'line wrap' }, h('span', { class: 'lbl' }, 'Format'), h('div', { class: 'ctl' }, seg(p, 'format', [['duo', 'Conversation à deux'], ['solo', 'Un seul animateur']]))),
        line('Durée', seg(p, 'minutes', PODCAST_LENGTHS.map((m) => [m, t('{0} min', m)]))),
        line('Garder les épisodes', select(p, 'keepDays', PODCAST_KEEP.map((days) => [days, days === 7 ? t('1 semaine') : days === 30 ? t('1 mois') : days === 90 ? t('3 mois') : t('Toujours')]), { label: 'Garder les épisodes' })),
      ], 'Les épisodes plus anciens sont effacés, avec leur son (soixante au plus, même avec « Toujours »).'),
      group('Balado du résumé du jour', [
        line('Créer le balado du résumé du jour', toggle(p, 'daily', { label: 'Créer le balado du résumé du jour', rerender: true })),
        p.daily && !d.sections.length && h('div', { class: 'line' }, h('span', { class: 'lbl' }, 'Aucune section n’est cochée dans Résumé par courriel : le balado serait vide.')),
        h('div', { class: 'line' }, h('span', { class: 'lbl' }, raw(t('Chaque jour coché, à {0}, avec les sections du résumé par courriel', d.time))), h('button', { class: 'btn', type: 'button', onClick: () => { ui.tab = 'digest'; render(); } }, 'Résumé par courriel')),
      ], 'Le balado raconte les articles derrière les points du résumé du jour, avec vos voix, votre format et votre durée. Il se fait même si le courriel est désactivé ; s’il part à la même heure, le balado reprend son contenu au lieu de le payer deux fois.'),
      weeklyGroup(d, 'cast'),
      group('Dans une app de balados', [
        podcastFeed && h('div', { class: 'line' }, h('input', { class: 'field mono', readonly: true, value: podcastFeed, 'aria-label': 'Adresse du fil', onFocus: (e) => e.target.select() })),
        h('div', { class: 'line' }, h('span', { class: 'lbl' }, podcastFeed ? 'Fil privé' : 'Aucun fil pour l’instant'),
          h('div', { class: 'ctl' }, podcastFeed && h('button', { class: 'btn', type: 'button', onClick: () => feedAction(true) }, 'Nouvelle adresse'),
            h('button', { class: 'btn', type: 'button', onClick: () => feedAction(false) }, icon('copy'), podcastFeed ? 'Copier l’adresse du fil' : 'Créer l’adresse du fil'))),
      ], 'Ajoutez cette adresse dans Apple Podcasts (Bibliothèque → ⋯ → Suivre une émission par URL), Overcast ou une autre app : chaque nouvel épisode y arrive, et s’écoute écran verrouillé. Gardez-la pour vous : elle suffit pour écouter vos épisodes. Votre app doit pouvoir joindre ce serveur Lookout.'),
      note);
  }
  function displayPane() {
    const g = config().general;
    return pane("Pour un écran mural, une tablette sur un comptoir ou une télé.",
      group(null, [
        line('Changer de page', select(g, 'displaySeconds', [[0, 'Jamais'], [15, 'Toutes les 15 secondes'], [30, 'Toutes les 30 secondes'], [60, 'Chaque minute'], [120, 'Toutes les 2 minutes'], [300, 'Toutes les 5 minutes']], { label: 'Changer de page' })),
        line('Écran mural ou télé', h('button', { class: 'btn', onClick: () => { closeCurrent?.(); app.startDisplay(); } }, sfIcon('desktopcomputer'), 'Lancer le mode affichage')),
      ], "Plein écran, sans boutons, avec l'heure. Les pages défilent l'une après l'autre et l'écran reste allumé. Pour en sortir : touche Échap, ou touchez l'écran puis « Quitter »."));
  }
  // --- Serveur (administrateur) ---
  let serverOptions = null, serverNote = null;   // { publicURL, seenURL, showNames, checkUpdates, update }
  function serverPane() {
    if (!serverOptions) {
      serverOptions = {};
      api('/api/server').then((found) => { serverOptions = found; }).catch((error) => { serverNote = { text: error.message, ok: false }; }).then(() => { if (ui.tab === 'server') render(); });
    }
    const save = async (values, done) => {
      try { serverOptions = await api('/api/server', { method: 'PUT', body: values }); serverNote = done ? { text: t(done), ok: true } : null; app.update = serverOptions.update ?? app.update; app.updateAccount?.(); } catch (error) { serverNote = { text: error.message, ok: false }; }
      render();
    };
    const flip = (key, label) => h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: serverOptions[key] !== false, 'aria-label': label, onChange: (e) => save({ [key]: e.target.checked }) });
    const note = noteView(serverNote);
    serverNote = null;
    return pane('Ce qui vaut pour toute l’installation.', note,
      group('Adresse', [line('Adresse de Lookout', h('input', { class: 'field bare mono', value: serverOptions.publicURL ?? '', placeholder: serverOptions.seenURL || 'https://lookout.exemple.com', 'aria-label': 'Adresse de Lookout', inputmode: 'url', autocapitalize: 'off', spellcheck: 'false',
        onChange: (e) => save({ publicURL: e.target.value }, 'Adresse enregistrée.') }))], 'Sert au bouton « Ouvrir Lookout » des courriels. Vide : celle par laquelle vous arrivez en HTTPS.'),
      group('Écran de connexion', [line('Montrer les noms des profils', flip('showNames', 'Montrer les noms des profils'))], 'Désactivé, chacun tape son nom : un visiteur qui trouve l’adresse n’apprend pas qui s’en sert.'),
      group('Nouvelles versions', [line('Me prévenir d’une nouvelle version', flip('checkUpdates', 'Me prévenir d’une nouvelle version'))], 'Une fois par jour, le serveur demande à GitHub la dernière version publiée. Rien d’autre ne lui est envoyé ; l’installation reste à faire par vous.'));
  }
  function keysPane() {
    return pane("Ce que vous fournissez une fois pour toute l'installation. Un profil qui saisit sa propre clé dans une section garde la sienne.", sharedKeysForm());
  }
  function backupPane() {
    return pane("Toute l'installation dans un seul fichier, pour la reconstruire sur ce serveur ou sur un autre.", autoBackups(), fullBackup());
  }
  function aboutPane() {
    const link = (label, href) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', class: 'link' }, label);
    return pane(null,
      h('div', { class: 'about-head' }, h('img', { src: new URL('logo.svg', import.meta.url).href, alt: '', width: '56', height: '56' }),
        h('div', {}, h('strong', {}, 'Lookout'), h('span', {}, t('Version {0}', app.version ?? '?')))),
      group(null, [
        line('Version', h('span', { class: 'mono' }, app.version ?? '?')),
        app.sharedKeys?.update && line('Nouvelle version', h('a', { href: app.sharedKeys.update.url, target: '_blank', rel: 'noopener noreferrer', class: 'link' }, raw(app.sharedKeys.update.version))),
        line("Empreinte de l'interface", h('span', { class: 'mono' }, app.build ?? '?')),
        line('Vos réglages sur le serveur', h('span', { class: 'mono' }, `data/profiles/${app.user.id}/config.json`)),
      ], 'Dans le dossier de données du conteneur.'),
      group(null, [
        line('Notes de version', link('github.com/gharl77/lookout/releases', 'https://github.com/gharl77/lookout/releases')),
        line('Code source et documentation', link('github.com/gharl77/lookout', 'https://github.com/gharl77/lookout')),
        line('Licence', h('span', {}, 'MIT')),
      ], "Lookout est un logiciel libre. Vos réglages et vos données restent sur votre serveur."),
      // Les licences de ces services demandent qu'on les nomme.
      group('Sources de données', [
        line('Prévisions et qualité de l’air', h('span', { class: 'links-line' }, link('Open-Meteo', 'https://open-meteo.com/'), link('MET Norway', 'https://www.met.no/'))),
        line('Alertes et radar', link('Environnement Canada', 'https://meteo.gc.ca/')),
        line('Lieux, itinéraires et cartes', h('span', { class: 'links-line' }, link('© OpenStreetMap', 'https://www.openstreetmap.org/copyright'), link('OSRM', 'https://project-osrm.org/'), link('TomTom', 'https://www.tomtom.com/'), link('GeoNames', 'https://www.geonames.org/'))),
        line('Films et séries', h('span', { class: 'links-line' }, link('TMDB', 'https://www.themoviedb.org/'), link('TVmaze', 'https://www.tvmaze.com/'))),
        line('Sports', h('span', { class: 'links-line' }, link('ESPN', 'https://www.espn.com/'), link('HockeyTech', 'https://www.hockeytech.com/'), link('LCF', 'https://www.cfl.ca/'), link('API-Sports', 'https://api-sports.io/'))),
        line('Cours', link('Yahoo Finance', 'https://finance.yahoo.com/')),
        line('Icônes', link('Phosphor', 'https://phosphoricons.com/')),
      ], 'Données météo d’Open-Meteo et de MET Norway sous licence CC BY 4.0 ; données d’OpenStreetMap sous licence ODbL ; données de TVmaze sous licence CC BY-SA. Lookout utilise l’API de TMDB mais n’est ni approuvé ni certifié par TMDB.'));
  }

  // --- Notifications sur cet appareil ---
  // L'abonnement est propre à l'appareil (et, sur iPhone, à l'app ajoutée à l'écran d'accueil) ; ce qui
  // déclenche une notification est un réglage du profil, commun à tous ses appareils.
  const push = { state: 'unknown', note: null, mute: null };   // unknown | unsupported | insecure | denied | off | on
  const pushRegistration = () => registerWorker();
  /** Abonne cet appareil et l'annonce au serveur. `renew` : remplace l'abonnement en place, s'il est périmé. */
  async function subscribePush(registration, renew = false) {
    let subscription = await registration.pushManager.getSubscription();
    if (subscription && renew) { await subscription.unsubscribe(); subscription = null; }
    if (!subscription) {
      const { key } = await api('/api/push/key');
      subscription = await registration.pushManager.subscribe({ userVisibleOnly: true,
        applicationServerKey: Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)) });
    }
    const answer = await api('/api/push/subscribe', { method: 'POST', body: { subscription: subscription.toJSON(), lang: document.documentElement.lang } });
    // Le serveur sait que cet abonnement est périmé : on en crée un neuf (une seule fois).
    if (answer.expired && !renew) return subscribePush(registration, true);
    push.endpoint = subscription.endpoint;
    push.mute = (await api('/api/push/prefs', { method: 'POST', body: { endpoint: push.endpoint } }).catch(() => null))?.mute ?? null;
    return subscription;
  }
  async function readPushState() {
    if (!window.isSecureContext) push.state = 'insecure';
    else if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) push.state = 'unsupported';
    else if (Notification.permission === 'denied') push.state = 'denied';
    else {
      try {
        const registration = await pushRegistration(), subscription = await registration.pushManager.getSubscription();
        push.state = subscription ? 'on' : 'off';
        push.endpoint = subscription?.endpoint ?? null;
        // Le serveur a pu oublier cet appareil (session renouvelée) ou savoir son abonnement périmé : on se remet d'accord.
        if (subscription) await subscribePush(registration).catch(() => {});
      } catch { push.state = 'unsupported'; }
    }
    if (ui.tab === 'notifications') render();
  }
  async function setPush(on) {
    push.note = null;
    try {
      const registration = await pushRegistration();
      await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      if (on) {
        if (await Notification.requestPermission() !== 'granted') { push.state = Notification.permission === 'denied' ? 'denied' : 'off'; return render(); }
        await subscribePush(registration);
        push.state = 'on';
      } else if (existing) {
        await api('/api/push/unsubscribe', { method: 'POST', body: { endpoint: existing.endpoint } });
        await existing.unsubscribe();
        push.state = 'off';
      }
    } catch (error) { push.note = { text: error.message, ok: false }; }
    render();
  }
  function notificationsGroup(g) {
    if (push.state === 'unknown') readPushState();
    const WHY = {
      insecure: "Les notifications exigent une adresse en HTTPS. Ouvrez Lookout par son adresse sécurisée.",
      unsupported: "Ce navigateur ne propose pas les notifications. Sur iPhone ou iPad : ajoutez d'abord Lookout à l'écran d'accueil (Partager → Sur l'écran d'accueil), puis ouvrez-le depuis son icône. Sur Mac ou PC : utilisez Safari, Chrome, Edge ou Firefox, hors navigation privée.",
      denied: "Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur ou de l'appareil, puis revenez ici.",
    };
    const usable = push.state === 'on' || push.state === 'off';
    const test = async () => {
      try {
        try { await api('/api/push/test', { method: 'POST', body: { endpoint: push.endpoint } }); } catch (error) {
          if (error.status !== 410) throw error;
          // Abonnement périmé côté service de notifications : on en crée un neuf et on réessaie une fois.
          await subscribePush(await pushRegistration(), true);
          await api('/api/push/test', { method: 'POST', body: { endpoint: push.endpoint } });
        }
        push.note = { text: t("Notification d'essai envoyée à cet appareil. Si rien n'apparaît, vérifiez que le système autorise les notifications de ce navigateur."), ok: true };
      } catch (error) { push.note = { text: error.message, ok: false }; }
      render();
    };
    const note = noteView(push.note);
    push.note = null;
    return [group('Cet appareil', [
      line('Recevoir les notifications sur cet appareil', h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: push.state === 'on', disabled: !usable,
        'aria-label': 'Notifications sur cet appareil', onChange: (e) => setPush(e.target.checked) })),
      push.state === 'on' && h('div', { class: 'line' }, h('div', {}, note), h('button', { class: 'btn', onClick: test }, sfIcon('bell.fill'), "Envoyer une notification d'essai")),
      push.state !== 'on' && note && h('div', { class: 'line' }, note),
    ], WHY[push.state] ?? "Chaque appareil s'abonne séparément : iPhone, iPad, Mac ou PC. Sur iPhone, Lookout doit d'abord être ajouté à l'écran d'accueil."),
    push.state === 'on' && push.mute && group('Ce que reçoit cet appareil', [
      h('div', { class: 'line' }, more.chips(NOTICE_KINDS, (kind) => !push.mute.includes(kind), (kind, on) => {
        push.mute = on ? push.mute.filter((x) => x !== kind) : [...push.mute, kind];
        api('/api/push/prefs', { method: 'POST', body: { endpoint: push.endpoint, mute: push.mute } }).catch((error) => { push.note = { text: error.message, ok: false }; render(); });
      }, 'Ce que reçoit cet appareil')),
    ], 'Éteignez ce que cet appareil ne doit pas recevoir : le téléphone peut tout annoncer, l’ordinateur seulement vos rendez-vous. Le journal garde tout.'),
    group('Journal', [
      line('Ce qui a été annoncé ces trente derniers jours', h('button', { class: 'btn', onClick: () => { closeCurrent?.(); app.openNotices(); } }, icon('bell'), 'Ouvrir le journal')),
    ], 'Aussi dans le menu du compte, ou avec la touche N. Ce que les heures calmes ont tu y figure.'),
    group('Me prévenir pour', [
      line('Alertes météo', toggle(g, 'notifyAlerts', { label: 'Alertes météo' })),
      line('Nombre de nouveautés sur l’icône et l’onglet', toggle(g, 'showBadge', { label: 'Nombre de nouveautés sur l’icône et l’onglet' })),
      line("Début d'un match de mes équipes", toggle(g, 'notifyGameStart', { label: "Début d'un match" })),
      line("Résultat final d'un match de mes équipes", toggle(g, 'notifyGameEnd', { label: 'Résultat final' })),
      line('Buts (hockey et soccer)', select(g, 'notifyGoals', [['', 'Aucun'], ['mine', 'Ceux de mes équipes'], ['all', 'Tous ceux de leurs matchs']], { label: 'Buts' })),
      line('Article qui contient un de mes mots-clés suivis', toggle(g, 'notifyKeywords', { label: 'Mots-clés suivis', rerender: true })),
      g.notifyKeywords && line('Mots-clés suivis', text(g, 'highlightKeywords', { placeholder: 'ex. Montréal, tempête', label: 'Mots-clés suivis' })),
    ], "Lookout surveille vos sections même quand la page est fermée. Pour les matchs, seules les ligues où vous avez choisi des équipes comptent. Les mots-clés suivis sont cherchés dans tous vos fils (sauf YouTube). Le reste se choisit dans les réglages de chaque section : tous ses nouveaux articles, les grandes nouvelles, les rappels de l’agenda et l’heure de partir, la pluie qui approche, les trajets, les services, les mesures, les pannes d’Hydro-Québec, le prix de l’essence, les séries suivies. Le rappel d’un élément de liste se choisit dans la carte."),
    group('Heures calmes', [
      line('Ne rien envoyer pendant certaines heures', toggle(g, 'quietHours', { label: 'Heures calmes', rerender: true })),
      g.quietHours && line('De', text(g, 'quietStart', { type: 'time', bare: false, label: 'Début des heures calmes' })),
      g.quietHours && line('À', text(g, 'quietEnd', { type: 'time', bare: false, label: 'Fin des heures calmes' })),
      g.quietHours && line('Laisser passer les alertes météo', toggle(g, 'quietAllowAlerts', { label: 'Laisser passer les alertes météo' })),
    ], "Pendant ces heures, rien n’est envoyé, sauf les rappels (rendez-vous, échéances) et les alertes de trajet. Ce qui est tu reste dans le journal. Ensuite, seul ce qui est encore vrai est annoncé : une alerte, une panne. L’heure est celle du serveur."),
    group('Résumé du matin', [
      line('Recevoir un résumé chaque matin', toggle(g, 'morningBrief', { label: 'Résumé du matin', rerender: true })),
      g.morningBrief && line('Heure', text(g, 'morningTime', { type: 'time', bare: false, label: 'Heure du résumé du matin' })),
    ], "Une notification avec la météo, vos rendez-vous et événements de pointe du jour, et les grands titres de vos premières sections. Elle arrive sur les appareils abonnés, même pendant les heures calmes. L’heure est celle du serveur.")];
  }

  // --- Données ---
  let dataNote = null;   // { text, ok } : l'onglet est redessiné après une importation, le message doit lui survivre
  function dataTab() {
    const note = noteView(dataNote);
    dataNote = null;
    const say = (text, ok = false) => { dataNote = { text, ok }; render(); };
    const fileInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onChange: async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!Array.isArray(parsed?.sections)) throw new Error(t("Ce fichier n'est pas une configuration Lookout valide."));
        if (!await confirmDialog('Importer cette configuration ?', 'La configuration actuelle sera remplacée.', 'Importer', false)) return;
        await app.replaceConfig(await api('/api/config?replace=1', { method: 'PUT', body: parsed }), 'Configuration importée.');
        ui.selected = config().sections[0]?.id ?? null;
        say(t('Configuration importée.'), true);
      } catch (error) { say(error instanceof SyntaxError ? t("Ce fichier n'est pas du JSON valide.") : error.message); }
    } });
    const download = (text, type, name) => {
      const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };
    /** Fils d'un fichier OPML : une section par dossier, ou une seule, sur la page voulue. */
    const importFolders = (folders) => openDialog((close) => {
      const choice = { per: folders.length > 1 ? 'folder' : 'one', page: pagesFull() ? config().pages[0].id : '+' }, total = folders.reduce((n, f) => n + f.feeds.length, 0);
      return [h('h3', {}, 'Importer ces fils ?'), h('p', {}, raw(t('{0} fils, {1} dossiers : {2}', total, folders.length, folders.map((f) => f.name || t('sans dossier')).slice(0, 8).join(', ')))),
        folders.length > 1 && h('label', { class: 'line' }, h('span', { class: 'lbl' }, 'Créer'), h('div', { class: 'ctl' }, select(choice, 'per', [['folder', 'Une section par dossier'], ['one', 'Une seule section']], { label: 'Créer', quiet: true }))),
        h('label', { class: 'line' }, h('span', { class: 'lbl' }, 'Sur la page'), h('div', { class: 'ctl' }, select(choice, 'page', [...(pagesFull() ? [] : [['+', t('Nouvelle page « {0} »', t('Mes fils'))]]), ...config().pages.map((p) => [p.id, p.name || t('Sans titre')])], { label: 'Sur la page', quiet: true }))),
        h('div', { class: 'actions' }, h('button', { class: 'btn', onClick: close }, 'Annuler'), h('button', { class: 'btn primary', onClick: () => {
          // Ce qui dépasse les limites (sections du profil, sources d'une section) n'est pas importé, et on le dit.
          if (sectionsFull()) { close(); return say(sectionsFull()); }
          let page = choice.page;
          if (page === '+') { const created = newPage(t('Mes fils')); config().pages.push(created); page = created.id; }
          const all = choice.per === 'folder' ? folders : [{ name: t('Mes fils'), feeds: folders.flatMap((f) => f.feeds) }];
          const groups = all.slice(0, LIMITS.sections - config().sections.length).map((g) => ({ ...g, feeds: g.feeds.slice(0, LIMITS.feeds) }));
          for (const g of groups) config().sections.push(sectionFromFeeds(g.name || t('Mes fils'), g.feeds, page));
          commit();
          close();
          const imported = groups.reduce((n, g) => n + g.feeds.length, 0);
          say([t('{0} fils importés.', imported), groups.length < all.length ? sectionsFull() : imported < total && fullList()].filter(Boolean).join(' '), true);
        } }, 'Importer'))];
    });
    const opml = pickFile('.opml,.xml,text/xml,text/x-opml', (text) => {
      const folders = parseOPML(text);
      if (folders.length) importFolders(folders); else say(t('Aucun fil dans ce fichier. Il faut un fichier OPML, exporté par un lecteur de fils.'));
    });
    return h('div', { class: 'settings-body' }, h('div', { class: 's-pane' }, h('div', { class: 's-col' }, heading("Vos sections, vos sources et vos préférences dans un fichier, pour les garder ou les reprendre ailleurs."), note,
      group('Exporter et importer', [
        line('Exporter la configuration', h('button', { class: 'btn', onClick: () => {
          download(JSON.stringify(config(), null, 2), 'application/json', 'Lookout-configuration.json');
          say(t('Configuration exportée.'), true);
        } }, icon('download'), 'Exporter…')),
        line('Importer une configuration', h('button', { class: 'btn', onClick: () => fileInput.click() }, icon('upload'), 'Importer…'), fileInput),
      ], 'Le fichier JSON contient toutes vos sections, sources et préférences, mais pas vos clés ni vos jetons.'),
      group('Fils (OPML)', [
        line('Exporter mes fils', h('button', { class: 'btn', onClick: () => { download(buildOPML(config()), 'text/x-opml', 'Lookout-fils.opml'); say(t('Fils exportés.'), true); } }, icon('download'), 'Exporter…')),
        line('Importer les fils d’un autre lecteur', h('button', { class: 'btn', onClick: () => opml.click() }, icon('upload'), 'Importer…'), opml),
      ], 'OPML est le format d’échange des lecteurs de fils (Feedly, Inoreader, NetNewsWire, FreshRSS…). L’exportation fait un dossier de chaque section.'),
      versionsGroup(say),
      group('Repartir de zéro', [
        line('Revenir à la configuration de départ', h('button', { class: 'btn danger', onClick: async () => {
          if (!await confirmDialog('Réinitialiser toute la configuration ?', 'Toutes vos sections et sources seront remplacées par celles de départ. Vos réglages actuels sont mis de côté : vous pourrez y revenir (Versions précédentes).', 'Réinitialiser')) return;
          await app.replaceConfig(await api('/api/config/reset', { method: 'POST' }), 'Configuration réinitialisée.');
          ui.selected = config().sections[0]?.id ?? null;
          say(t('Configuration réinitialisée.'), true);
        } }, icon('reset'), 'Réinitialiser…')),
      ]))));
  }

  // --- Versions précédentes ---
  const VERSIONS = { jour: 'Avant vos changements', importation: 'Avant une importation', reinitialisation: 'Avant une réinitialisation', copie: 'Avant d’être remplacés par ceux d’un autre profil', retour: 'Avant un retour en arrière', sauvegarde: 'Sauvegarde automatique' };
  let versionsShown = 5;
  /** Les réglages d'un autre jour, et de quoi y revenir. */
  function versionsGroup(say) {
    const box = h('div', { class: 'versions' }, h('p', { class: 'line' }, h('small', {}, 'Chargement…')));
    const day = (ms) => { const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 864e5); return `${days === 0 ? t("Aujourd'hui") : days === 1 ? t('Hier') : fmt.longDate(ms)}, ${fmt.time(ms)}`; };
    const back = async (v) => {
      if (!await confirmDialog('Revenir à ces réglages ?', 'Vos réglages actuels sont mis de côté : vous pourrez y revenir de la même façon. Vos articles lus et gardés ne changent pas.', 'Revenir', false)) return;
      try {
        await app.saveNow();
        await app.replaceConfig(await api('/api/config/versions', { method: 'POST', body: { restore: v.id } }), 'Réglages remis comme ils étaient.');
        ui.selected = config().sections[0]?.id ?? null;
        say(t('Réglages remis comme ils étaient.'), true);
      } catch (error) { say(error.message); }
    };
    api('/api/config/versions').then((list) => {
      if (!box.isConnected) return;
      const draw = () => box.replaceChildren(...[...list.slice(0, versionsShown).map((v) => h('div', { class: 'line' }, h('span', { class: 'lbl' }, raw(day(v.at)), h('small', { class: 'sub-line' }, raw(`${t(VERSIONS[v.why] ?? '')} · ${tn(v.sections, '{0} section', '{0} sections')}, ${tn(v.pages, '{0} page', '{0} pages')}`))),
        h('div', { class: 'ctl' }, h('button', { class: 'btn', 'aria-label': t('Revenir aux réglages de : {0}', day(v.at)), onClick: () => back(v) }, icon('history'), 'Revenir…')))),
      list.length > versionsShown && h('div', { class: 'line' }, h('small', { class: 'grow' }, t('{0} versions', list.length)), h('button', { class: 'btn small', onClick: () => { versionsShown += 10; draw(); } }, 'Afficher la suite')),
      !list.length && h('div', { class: 'line' }, h('small', {}, 'Aucune pour le moment : la première sera gardée avant votre prochain changement.'))].filter(Boolean));
      draw();
    }).catch((error) => box.replaceChildren(h('div', { class: 'line' }, h('small', {}, raw(error.message)))));
    return group('Versions précédentes', [box], 'Vos réglages sont mis de côté avant vos changements (une fois l’heure au plus), et avant tout ce qui les remplace d’un coup. Vos clés et vos notes en font partie.');
  }

  // --- Sauvegarde complète (administrateur) ---
  /** Redemande le mot de passe de l'administrateur, puis fait `action(motDePasse)`. Un échec est dit dans la fenêtre, qui reste ouverte. */
  const withPassword = (title, message, actionLabel, action) => openDialog((close) => {
    const input = h('input', { class: 'field', type: 'password', placeholder: t('Votre mot de passe'), 'aria-label': 'Votre mot de passe', autocomplete: 'current-password', autofocus: true });
    const error = h('div', {}), go = h('button', { class: 'btn primary', type: 'submit' }, actionLabel);
    const submit = async (e) => {
      e.preventDefault();
      if (!input.value || go.disabled) return input.focus();
      go.disabled = true;
      try { await action(input.value); close(); } catch (problem) {
        error.replaceChildren(noteView({ text: problem.message, ok: false }));
        input.select();
        input.focus();
      } finally { go.disabled = false; }
    };
    return h('form', { style: { display: 'contents' }, novalidate: true, onSubmit: submit },
      h('h3', {}, title), h('p', {}, message),
      h('input', { type: 'text', name: 'username', autocomplete: 'username', value: app.user.name, hidden: true }), input, error,
      h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onClick: close }, 'Annuler'), go));
  });
  const saveBackup = (backup, name) => {
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' })), download: `Lookout-sauvegarde-${name}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  /** Rangée cachée, qui dit comment une action s'est terminée juste sous le bouton qui l'a lancée. */
  function outcome() {
    const row = h('div', { class: 'line', hidden: true });
    return { row, say: (text, ok = false) => { row.replaceChildren(noteView({ text, ok })); row.hidden = false; } };
  }

  /** Sauvegardes automatiques gardées sur le serveur : la liste se charge d'elle-même. */
  function autoBackups() {
    const box = h('div', {}, h('div', { class: 'line' }, h('span', { class: 'spinner' }))), done = outcome();
    const lang = document.documentElement.lang;
    const size = (bytes) => new Intl.NumberFormat(lang, { style: 'unit', unit: bytes < 1e6 ? 'kilobyte' : 'megabyte', maximumFractionDigits: bytes < 1e6 ? 0 : 1 }).format(Math.max(1, bytes < 1e6 ? bytes / 1000 : bytes / 1e6));
    const download = (file) => withPassword('Télécharger cette sauvegarde', "Le fichier contient tous les profils, leurs réglages, leurs clés d'API et les clés partagées. Gardez-le en lieu sûr.", 'Télécharger',
      async (password) => saveBackup(await api('/api/backup', { method: 'POST', body: { password, name: file.name } }), file.day));
    const restore = (file, day) => withPassword(t('Restaurer la sauvegarde du {0} ?', day),
      "Tous les profils actuels seront remplacés par ceux de cette sauvegarde. Tout le monde devra se reconnecter, avec le mot de passe qu'il avait à ce moment-là. Les données actuelles sont mises de côté sur le serveur.", 'Restaurer',
      async (password) => { await api('/api/restore', { method: 'POST', body: { password, name: file.name } }); location.reload(); });
    const draw = ({ files, keep, error, copy }) => {
      const dayLabel = ({ day }) => fmt.date(Date.parse(`${day}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
      keepFocus(() => box.replaceChildren(group('Sauvegardes automatiques', [
        error && h('div', { class: 'line' }, noteView({ text: t('La sauvegarde automatique a échoué : {0}', error), ok: false })),
        files.map((file) => h('div', { class: 'line' },
          h('span', { class: 'lbl' }, dayLabel(file), h('small', { class: 'sub-line' }, [file.users != null && tn(file.users, '{0} profil', '{0} profils'), size(file.size)].filter(Boolean).join(' · '))),
          h('div', { class: 'ctl' },
            h('button', { class: 'btn', onClick: () => download(file) }, icon('download'), 'Télécharger…'),
            h('button', { class: 'btn danger', onClick: () => restore(file, dayLabel(file)) }, icon('reset'), 'Restaurer…')))),
        !files.length && h('div', { class: 'line' }, 'Aucune sauvegarde pour le moment : la première sera faite cette nuit.'),
        h('div', { class: 'line' }, h('button', { class: 'btn', onClick: async () => {
          try { draw(await api('/api/backups', { method: 'POST', body: {} })); done.say(t('Sauvegarde faite.'), true); } catch (failure) { done.say(failure.message); }
        } }, icon('plus'), 'Sauvegarder maintenant')),
        done.row,
      ], t("Chaque nuit, vers 3 h, Lookout écrit toute l'installation dans le dossier « backups » de ses données, et garde les {0} dernières. Ces fichiers contiennent les clés d'API : le dossier de données ne doit être lisible que par vous.", keep)),
      group('Second dossier', copy ? [
        h('div', { class: 'line' }, h('span', { class: 'lbl' }, h('span', { class: 'mono' }, copy.dir),
          h('small', { class: 'sub-line' }, !copy.day ? t('Aucune copie pour le moment.') : copy.count > 1 ? t('{0} sauvegardes, la dernière du {1}', copy.count, dayLabel(copy)) : t('1 sauvegarde, du {0}', dayLabel(copy))))),
        copy.error && h('div', { class: 'line' }, noteView({ text: t('La copie a échoué : {0}', copy.error), ok: false })),
      ] : [h('div', { class: 'line' }, "Aucun. Une panne de disque emporterait les données et leurs sauvegardes.")],
      copy ? "Chaque sauvegarde y est recopiée. Placez-le sur un autre disque ou sur un partage réseau."
        : "Pour recopier chaque sauvegarde sur un autre disque ou un partage réseau, donnez ce dossier au conteneur et indiquez-le dans la variable LOOKOUT_BACKUP_DIR (voir la documentation).")));
    };
    api('/api/backups').then(draw).catch((error) => box.replaceChildren(h('p', {}, error.message)));
    return box;
  }

  function fullBackup() {
    const done = outcome();
    const download = () => withPassword('Télécharger la sauvegarde complète', "Le fichier contient tous les profils, leurs réglages, leurs clés d'API et les clés partagées. Gardez-le en lieu sûr.", 'Télécharger', async (password) => {
      const backup = await api('/api/backup', { method: 'POST', body: { password } });
      saveBackup(backup, backup.createdAt.slice(0, 10));
      done.say(t('Sauvegarde complète téléchargée ({0}).', tn(backup.users.length, '{0} profil', '{0} profils')), true);
    });
    const fileInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onChange: async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const backup = JSON.parse(await file.text());
        if (backup?.format !== 'lookout-backup' || !Array.isArray(backup.users)) throw new Error(t("Ce fichier n'est pas une sauvegarde Lookout valide"));
        withPassword(t('Restaurer la sauvegarde du {0} ?', new Date(backup.createdAt).toLocaleDateString(document.documentElement.lang)),
          t("Tous les profils actuels seront remplacés par ceux de la sauvegarde ({0}). Tout le monde devra se reconnecter, avec le mot de passe qu'il avait à ce moment-là. Les données actuelles sont mises de côté sur le serveur.",
            backup.users.map((u) => u.name).join(', ')), 'Restaurer',
          async (password) => { await api('/api/restore', { method: 'POST', body: { password, backup } }); location.reload(); });
      } catch (error) { done.say(error instanceof SyntaxError ? t("Ce fichier n'est pas du JSON valide.") : error.message); }
    } });
    return group('Sauvegarde manuelle', [
      line('Télécharger tous les profils', h('button', { class: 'btn', onClick: download }, icon('download'), 'Télécharger…')),
      line('Restaurer une sauvegarde', h('button', { class: 'btn danger', onClick: () => fileInput.click() }, icon('upload'), 'Restaurer…'), fileInput),
      done.row,
    ], "Réservé aux administrateurs. Contrairement à l'export de « Mes données », ce fichier contient tout : les comptes, les réglages de chaque profil et les clés d'API. Il permet de reconstruire l'installation sur un autre serveur.");
  }

  // --- Appareils connectés ---
  const longDay = (ms) => fmt.date(ms, { day: 'numeric', month: 'long' });
  /** Une rangée par appareil. `end(appareil)` le déconnecte ; l'appareil dont on se sert a son propre bouton ailleurs. */
  const deviceRows = (devices, end) => devices.map((d) => h('div', { class: 'pick' },
    h('span', { class: `status-dot${d.online ? ' online' : ''}` }),
    h('span', {}, d.label, h('small', {}, d.current ? t('Cet appareil') : d.online ? t('En ligne') : t('Vu {0}', ago(d.lastSeen)), ' · ', t('connecté depuis le {0}', longDay(d.since)))),
    !d.current && h('button', { class: 'icon-btn', title: 'Déconnecter cet appareil', 'aria-label': t('Déconnecter {0}', d.label), onClick: () => end(d) }, icon('signout'))));

  /** Les appareils connectés à son propre compte. Se charge à part : le reste de l'onglet (mot de passe en cours de saisie) ne bouge pas. */
  function ownDevices() {
    const box = h('div', { class: 'line stack' }, h('span', { class: 'spinner' }));
    const show = async (request) => {
      let devices;
      try { devices = await request; } catch (error) { return box.replaceChildren(noteView({ text: error.message, ok: false })); }
      const end = (body) => show(api('/api/auth/sessions/end', { method: 'POST', body }));
      box.replaceChildren(h('div', { class: 'pick-list' }, deviceRows(devices, (d) => end({ id: d.id }))),
        ...(devices.filter((d) => !d.current).length > 1 ? [h('div', { class: 'line-end' }, h('button', { class: 'btn', onClick: () => end({ others: true }) }, icon('signout'), 'Déconnecter mes autres appareils'))] : []));
    };
    show(api('/api/auth/sessions'));
    return box;
  }

  // --- Compte ---
  const passwordField = (placeholder, autocomplete) => h('input', { class: 'field', type: 'password', placeholder, 'aria-label': placeholder, autocomplete, minlength: String(MIN_PASSWORD) });

  function accountTab() {
    const current = passwordField('Mot de passe actuel', 'current-password'), next = passwordField('Nouveau mot de passe', 'new-password'),
      confirm = passwordField('Confirmer le nouveau mot de passe', 'new-password');
    const note = h('div', {});
    const say = (text, ok = false) => note.replaceChildren(noteView({ text, ok }));
    const change = async (e) => {
      e.preventDefault();
      if (next.value.length < MIN_PASSWORD) return say(t('Le mot de passe doit compter au moins {0} caractères', MIN_PASSWORD));
      if (next.value !== confirm.value) return say(t('Les deux mots de passe ne sont pas identiques'));
      try {
        await api('/api/auth/password', { method: 'POST', body: { current: current.value, next: next.value } });
        for (const input of [current, next, confirm]) input.value = '';
        say(t('Mot de passe modifié. Vos autres appareils devront se reconnecter.'), true);
      } catch (error) { say(error.message); }
    };
    return h('div', { class: 'settings-body' }, h('div', { class: 's-pane' }, h('div', { class: 's-col' }, heading(null),
      group('Mon profil', [
        line('Nom', h('span', {}, app.user.name)),
        line('Rôle', h('span', {}, app.user.role === 'admin' ? 'Administrateur' : 'Utilisateur')),
      ], "Vos sections, vos sources et vos préférences vous sont propres : les autres profils ont les leurs."),
      h('form', { onSubmit: change }, group('Mot de passe', [
        // Champ du nom, invisible : il permet au gestionnaire de mots de passe d'associer le nouveau mot de passe au bon compte.
        h('input', { type: 'text', name: 'username', autocomplete: 'username', value: app.user.name, hidden: true }),
        h('div', { class: 'line stack' }, current, next, confirm),
        h('div', { class: 'line' }, note, h('button', { class: 'btn', type: 'submit' }, icon('key'), 'Changer le mot de passe')),
      ])),
      group('Session', [
        line('Se déconnecter de cet appareil', h('button', { class: 'btn', onClick: signOut }, icon('signout'), 'Se déconnecter')),
      ], "Vous restez connecté sur cet appareil tant que vous ne vous déconnectez pas, même après une mise à jour de Lookout."),
      passkeysGroup(),
      group('Appareils connectés', [ownDevices()], "Un appareil dont vous ne vous servez plus depuis six mois est déconnecté de lui-même."),
      more.mcpGroup(),
      more.widgetGroup())));
  }

  // --- Clés d'accès : Face ID, Touch ID, le code de l'appareil ---
  let passkeys = null, passkeyNote = null;
  function passkeysGroup() {
    if (!passkeys) { passkeys = []; api('/api/auth/passkeys').then((list) => { passkeys = list; if (ui.tab === 'account' && list.length) render(); }).catch(() => {}); }
    const note = noteView(passkeyNote);
    passkeyNote = null;
    const run = async (work, done) => { try { passkeys = await work(); passkeyNote = { text: t(done), ok: true }; } catch (error) { if (!passkeyDismissed(error)) passkeyNote = { text: error.name === 'InvalidStateError' ? t('Cet appareil a déjà une clé d’accès pour ce profil.') : error.message, ok: false }; } render(); };
    const device = /iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) ? 'iPad' : /Mac/.test(navigator.userAgent) ? 'Mac' : /Android/.test(navigator.userAgent) ? 'Android' : /Windows/.test(navigator.userAgent) ? 'Windows' : t('Clé d’accès');
    return group('Clés d’accès', [
      passkeys.map((k) => line(h('span', {}, raw(k.label), h('small', { class: 'sub-line' }, raw([t('ajoutée {0}', fmt.ago(k.createdAt)), k.lastUsedAt ? t('utilisée {0}', fmt.ago(k.lastUsedAt)) : t('jamais utilisée'), k.rpId].join(' · ')))),
        h('button', { class: 'icon-btn', title: 'Retirer', 'aria-label': t('Retirer {0}', k.label), onClick: async () => { if (await confirmDialog('Retirer cette clé d’accès ?', 'Elle ne permettra plus de se connecter. Votre mot de passe reste valable.', 'Retirer')) run(() => api('/api/auth/passkeys/remove', { method: 'POST', body: { id: k.id } }), 'Clé d’accès retirée.'); } }, icon('trash')))),
      h('div', { class: 'line wrap' }, h('div', { class: 'grow' }, note), h('button', { class: 'btn', disabled: !passkeysOffered(), onClick: () => run(() => createPasskey(device), 'Clé d’accès ajoutée.') }, icon('plus'), 'Ajouter une clé d’accès')),
    ], passkeysOffered() ? 'Se connecter avec Face ID, Touch ID ou le code de l’appareil, sans mot de passe. Le serveur ne garde qu’une clé publique ; la clé d’accès ne sert qu’à cette adresse. Le mot de passe reste valable.'
      : 'Les clés d’accès (Face ID, Touch ID) demandent d’ouvrir Lookout par une adresse en HTTPS.');
  }

  // --- Profils (administrateur) ---
  let users = null, usersNote = null;   // { text, ok }
  const noteView = (note) => note && h('p', { class: `form-note ${note.ok ? 'ok' : 'error'}`, role: note.ok ? 'status' : 'alert' }, icon(note.ok ? 'check-on' : 'warning'), ' ', note.text);
  async function loadUsers() {
    try { users = await api('/api/users'); } catch (error) { users = []; usersNote = { text: error.message, ok: false }; }
    if (ui.tab === 'users' || ui.tab === 'keys') render();
  }
  /** Lance une action sur les profils, recharge la liste et affiche le résultat. */
  async function usersAction(action, done) {
    try { await action(); usersNote = done ? { text: t(done), ok: true } : null; } catch (error) { usersNote = { text: error.message, ok: false }; }
    await loadUsers();
  }

  // --- Présence : qui est en ligne ---
  const ago = (ms) => {
    const rtf = new Intl.RelativeTimeFormat(document.documentElement.lang, { numeric: 'auto', style: 'short' });
    const minutes = Math.round((ms - Date.now()) / 60e3);
    if (minutes > -1) return t("à l'instant");
    if (minutes > -60) return rtf.format(minutes, 'minute');
    if (minutes > -48 * 60) return rtf.format(Math.round(minutes / 60), 'hour');
    return rtf.format(Math.round(minutes / 1440), 'day');
  };
  const presenceSummary = () => {
    const online = users.filter((u) => u.online).length;
    return tn(users.length, '{0} profil · {1} en ligne', '{0} profils · {1} en ligne', online);
  };
  /** « ● En ligne · 2 appareils · 8 sections · vous » */
  function presenceLine(u) {
    const status = u.online ? h('span', { class: 'online-text' }, 'En ligne')
      : h('span', {}, u.lastSeen ? t('Vu {0}', ago(u.lastSeen)) : t('Jamais connecté'));
    const parts = [u.devices.length ? tn(u.devices.length, '{0} appareil', '{0} appareils') : null,
      tn(u.sections, '{0} section', '{0} sections'), u.id === app.user.id ? t('vous') : null].filter(Boolean);
    return [status, ` · ${parts.join(' · ')}`];
  }
  /** Met à jour l'état « en ligne » sans redessiner l'onglet (ce qui effacerait un formulaire en cours de saisie). */
  async function refreshPresence() {
    if (ui.tab !== 'users' || !users) return;
    let fresh;
    try { fresh = await api('/api/users'); } catch { return; }
    if (fresh.length !== users.length || fresh.some((u, i) => u.id !== users[i].id)) { users = fresh; return render(); }
    users = fresh;
    for (const u of users) {
      root.querySelector(`[data-presence="${u.id}"]`)?.replaceChildren(...presenceLine(u));
      root.querySelector(`[data-dot="${u.id}"]`)?.classList.toggle('online', u.online);
    }
    const summary = root.querySelector('[data-summary]');
    if (summary) summary.textContent = presenceSummary();
  }
  const presenceTimer = setInterval(refreshPresence, 20e3);

  function devicesDialog(user) {
    openDialog((close) => [
      h('h3', {}, t('Appareils de {0}', user.name)),
      user.devices.length ? h('div', { class: 'pick-list' }, deviceRows(user.devices, async (d) => {
        close();
        await usersAction(() => api(`/api/users/${encodeURIComponent(user.id)}/signout`, { method: 'POST', body: { session: d.id } }), t('Appareil déconnecté : {0}.', d.label));
        const fresh = users.find((u) => u.id === user.id);
        if (fresh?.devices.length) devicesDialog(fresh);
      })) : h('p', {}, "Aucun appareil connecté."),
      h('div', { class: 'actions' },
        user.devices.length > 0 && h('button', { class: 'btn danger', onClick: async () => {
          close();
          await usersAction(() => api(`/api/users/${encodeURIComponent(user.id)}/signout`, { method: 'POST', body: {} }),
            user.id === app.user.id ? 'Vos autres appareils ont été déconnectés.' : 'Appareils déconnectés.');
        } }, icon('signout'), user.id === app.user.id ? 'Déconnecter mes autres appareils' : 'Déconnecter ses appareils'),
        h('button', { class: 'btn primary', onClick: close }, 'Terminé')),
    ]);
  }

  function passwordDialog(user) {
    openDialog((close) => {
      const input = passwordField('Nouveau mot de passe', 'new-password');
      const error = h('div', {});
      return h('form', { style: { display: 'contents' }, novalidate: true, onSubmit: async (e) => {
        e.preventDefault();
        if (input.value.length < MIN_PASSWORD) return error.replaceChildren(noteView({ text: t('Le mot de passe doit compter au moins {0} caractères', MIN_PASSWORD), ok: false }));
        try {
          await api(`/api/users/${encodeURIComponent(user.id)}`, { method: 'PATCH', body: { password: input.value } });
          close();
          usersNote = { text: user.id === app.user.id ? t('Mot de passe modifié. Vos autres appareils devront se reconnecter.')
            : t('Mot de passe provisoire de {0} enregistré. Un nouveau mot de passe sera demandé à la prochaine connexion.', user.name), ok: true };
          render();
        } catch (err) { error.replaceChildren(noteView({ text: err.message, ok: false })); }
      } },
      h('h3', {}, t('Mot de passe de {0}', user.name)), input, error,
      h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onClick: close }, 'Annuler'), h('button', { class: 'btn primary', type: 'submit' }, 'Enregistrer')));
    });
  }

  /** Marche à suivre pour créer l'identifiant client Google qui permet de relier un compte YouTube. */
  async function googleHelp() {
    const { redirectURI } = await api('/api/google/status').catch(() => ({ redirectURI: `${location.origin}/api/google/callback` }));
    const STEPS = [
      "Ouvrez console.cloud.google.com et créez un projet (par exemple « Lookout »).",
      "Dans « API et services » → « Bibliothèque », activez « YouTube Data API v3 ».",
      "Dans « Écran de consentement OAuth », choisissez « Externe », donnez un nom à l'application et votre adresse de contact. Ajoutez la portée « youtube.readonly ».",
      "Passez l'application « En production » (bouton « Publier l'application »). En mode « Test », Google déconnecte chaque compte au bout de 7 jours. Sans validation par Google, un écran d'avertissement s'affiche à la connexion : c'est normal pour un usage personnel.",
      "Dans « Identifiants » → « Créer des identifiants » → « ID client OAuth », choisissez « Application Web ».",
      "Sous « URI de redirection autorisés », ajoutez exactement l'adresse ci-dessous.",
      "Copiez l'identifiant client et le secret client dans les deux champs Google, puis enregistrez.",
    ];
    openDialog((close) => [h('h3', {}, 'Créer un identifiant client Google'),
      h('ol', { class: 'steps' }, STEPS.map((step) => h('li', {}, step))),
      h('p', {}, 'Adresse de redirection à déclarer chez Google :'),
      h('input', { class: 'field mono', readonly: true, value: redirectURI, 'aria-label': 'Adresse de redirection', onFocus: (e) => e.target.select() }),
      h('p', {}, "Elle doit être en HTTPS et correspondre à l'adresse par laquelle vous ouvrez Lookout. Chaque profil relie ensuite son propre compte Google, depuis sa section YouTube."),
      h('div', { class: 'actions' },
        h('a', { class: 'btn', href: 'https://console.cloud.google.com/apis/credentials', target: '_blank', rel: 'noopener noreferrer' }, icon('open'), 'Ouvrir Google Cloud'),
        h('button', { class: 'btn primary', onClick: close }, 'Compris'))], { cls: 'dialog wide' });
  }

  /** Marche à suivre pour la clé des voix du balado (Google Cloud Text-to-Speech), avec les pages où la faire. */
  function ttsHelp() {
    const STEPS = [
      "Ouvrez console.cloud.google.com et choisissez un projet, ou créez-en un (par exemple « Lookout »). La facturation doit y être activée : Google l'exige même pour la part gratuite.",
      "Activez « Cloud Text-to-Speech API » (premier bouton ci-dessous, puis « Activer »).",
      "Dans « Identifiants » → « Créer des identifiants » → « Clé API », créez une clé (deuxième bouton ci-dessous).",
      "Modifiez la clé : sous « Restrictions d'API », choisissez « Restreindre la clé » et cochez seulement « Cloud Text-to-Speech API ». Enregistrez.",
      "Copiez la clé dans le champ « Clé Google Text-to-Speech », puis enregistrez les clés partagées.",
    ];
    const link = (href, label) => h('a', { class: 'btn', href, target: '_blank', rel: 'noopener noreferrer' }, icon('open'), label);
    openDialog((close) => [h('h3', {}, 'Obtenir une clé Google Text-to-Speech'),
      h('ol', { class: 'steps' }, STEPS.map((step) => h('li', {}, step))),
      h('p', {}, "Le balado utilise les voix « Chirp 3 HD », facturées au caractère : un épisode de dix minutes en compte environ 9 000. La grille de Google donne le tarif et la part gratuite du mois."),
      h('div', { class: 'actions' },
        link('https://console.cloud.google.com/apis/library/texttospeech.googleapis.com', 'Activer l’API'),
        link('https://console.cloud.google.com/apis/credentials', 'Créer la clé'),
        link('https://cloud.google.com/text-to-speech/pricing', 'Tarifs'),
        h('button', { class: 'btn primary', onClick: close }, 'Compris'))], { cls: 'dialog wide' });
  }

  // --- Clés d'API partagées (administrateur) ---
  let sharedNote = null;
  /** Ce que la clé Anthropic partagée a coûté ce mois-ci et le mois dernier, par profil. */
  function usageGroup() {
    const report = app.sharedKeys?.usage;
    if (!report) return null;
    const money = (value) => new Intl.NumberFormat(document.documentElement.lang, { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
    const monthName = (month) => new Intl.DateTimeFormat(document.documentElement.lang, { month: 'long', year: 'numeric' }).format(new Date(`${month}-15T12:00:00`));
    const total = (rows) => rows.reduce((sum, row) => sum + row.cost, 0), calls = (rows) => rows.reduce((sum, row) => sum + row.calls, 0);
    const detail = (row) => h('span', { class: 'usage' }, h('span', { class: 'sub-line' }, tn(row.calls, '{0} résumé', '{0} résumés')), h('b', {}, money(row.cost)));
    return group('Dépense de la clé Anthropic partagée', [
      !report.current.length && h('div', { class: 'line' }, h('span', { class: 'lbl sub-line' }, t('Aucun résumé généré en {0}.', monthName(report.month)))),
      report.current.map((row) => line(row.name ?? t('Profil supprimé'), detail(row))),
      report.current.length > 1 && line(t('Total de {0}', monthName(report.month)), detail({ calls: calls(report.current), cost: total(report.current) })),
      report.previous.length > 0 && line(t('Total de {0}', monthName(report.previousMonth)), detail({ calls: calls(report.previous), cost: total(report.previous) })),
    ], "Estimation en dollars américains, d'après les tarifs publics et les jetons réellement consommés par chaque résumé. Seuls les résumés faits avec la clé partagée sont comptés ; la facture d'Anthropic fait foi.");
  }
  /** Ce que les voix Google du balado ont coûté ce mois-ci et le mois dernier, par profil. */
  function speechGroup() {
    const report = app.sharedKeys?.usage;
    if (!report?.speech) return null;
    const money = (value) => new Intl.NumberFormat(document.documentElement.lang, { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
    const monthName = (month) => new Intl.DateTimeFormat(document.documentElement.lang, { month: 'long', year: 'numeric' }).format(new Date(`${month}-15T12:00:00`));
    const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
    const detail = (row) => h('span', { class: 'usage' }, h('span', { class: 'sub-line' }, t('{0} caractères', new Intl.NumberFormat(document.documentElement.lang).format(row.characters))), h('b', {}, money(row.cost)));
    const total = (rows) => ({ characters: sum(rows, 'characters'), cost: sum(rows, 'cost') });
    return group('Dépense des voix Google du balado', [
      !report.speech.length && h('div', { class: 'line' }, h('span', { class: 'lbl sub-line' }, t('Aucun balado enregistré en {0}.', monthName(report.month)))),
      report.speech.map((row) => line(row.name ?? t('Profil supprimé'), detail(row))),
      report.speech.length > 1 && line(t('Total de {0}', monthName(report.month)), detail(total(report.speech))),
      report.previousSpeech?.length > 0 && line(t('Total de {0}', monthName(report.previousMonth)), detail(total(report.previousSpeech))),
    ], 'Estimation en dollars américains au tarif public des voix Chirp 3 HD (30 $ US le million de caractères), essais de voix compris. Google offre le premier million de caractères chaque mois : tant que le total reste en dessous, rien n’est facturé. La facture de Google fait foi.');
  }

  let policyDraft = null, keysFresh = false;   // qui a droit à la clé Anthropic partagée, tant que ce n'est pas enregistré
  let mailSecurity = null;   // choix en cours dans le formulaire, avant enregistrement
  function sharedKeysForm() {
    if (!users) { loadUsers(); return h('span', { class: 'spinner' }); }
    // À l'ouverture de la rubrique : état à jour des clés et de la dépense (une fois par ouverture des réglages).
    if (!keysFresh) { keysFresh = true; api('/api/shared-keys').then((fresh) => { app.sharedKeys = fresh; policyDraft = null; if (ui.tab === 'keys') render(); }).catch(() => {}); }
    const API_KEYS = [['tomtomKey', 'Clé TomTom', 'Trajets avec circulation'], ['apiSportsKey', 'Clé API-Sports', 'Ligues API-Sports'],
      ['tmdbKey', 'Clé TMDB', 'Films de la section Sorties'], ['anthropicKey', 'Clé Anthropic', 'Résumé par courriel — facturé à l’usage'],
      ['googleTtsKey', 'Clé Google Text-to-Speech', 'Voix du balado — facturé à l’usage']];
    const GOOGLE_KEYS = [['googleClientId', 'Identifiant client', 'Fourni par Google Cloud'], ['googleClientSecret', 'Secret client', 'Fourni par Google Cloud']];
    const MAIL_KEYS = [['smtpHost', 'Serveur', 'ex. smtp.fournisseur.com'], ['smtpPort', 'Port', '587 (STARTTLS) ou 465 (TLS)'], ['smtpUser', "Nom d'utilisateur", 'Souvent votre adresse'],
      ['smtpPassword', 'Mot de passe', "Mot de passe d'application"], ['smtpFrom', "Adresse d'expédition", 'ex. lookout@votredomaine.com']];
    const KEYS = [...API_KEYS, ...GOOGLE_KEYS, ...MAIL_KEYS];
    const security = { value: mailSecurity ?? app.sharedKeys?.mailSecurity ?? 'starttls' };
    const testMail = async () => {
      const to = testAddress.value.trim();
      if (!to) return testAddress.focus();
      try { await api('/api/mail/test', { method: 'POST', body: { to } }); sharedNote = { text: t("Courriel d'essai envoyé à {0}.", to), ok: true }; }
      catch (error) { sharedNote = { text: error.message, ok: false }; }
      render();
    };
    const testAddress = h('input', { class: 'field', type: 'email', placeholder: 'vous@exemple.com', 'aria-label': "Adresse pour l'essai", autocomplete: 'email' });
    const OPEN = new Set(['googleClientId', 'smtpHost', 'smtpPort', 'smtpUser', 'smtpFrom']);   // à revoir en les saisissant : ce ne sont pas des secrets
    const inputs = new Map(KEYS.map(([key, label, use]) => [key, secretField({ name: `shared-${key}`, value: app.sharedKeys?.[key] ? SECRET_MASK : '', placeholder: t(use), 'aria-label': label }, { hidden: !OPEN.has(key) })]));
    policyDraft ??= structuredClone(app.sharedKeys?.policy ?? { anthropicUsers: [], anthropicMaxModel: SUMMARY_MODELS[0][0] });
    const others = users.filter((u) => u.role !== 'admin');
    const save = async (e) => {
      e.preventDefault();
      try {
        app.sharedKeys = await api('/api/shared-keys', { method: 'PUT', body: { ...Object.fromEntries(KEYS.map(([key]) => [key, inputs.get(key).input.value])), smtpSecurity: security.value, policy: policyDraft } });
        policyDraft = null;
        mailSecurity = null;
        sharedNote = { text: t('Clés partagées enregistrées.'), ok: true };
      } catch (error) { sharedNote = { text: error.message, ok: false }; }
      render();
    };
    const note = noteView(sharedNote);
    sharedNote = null;   // affiché une seule fois
    const rows = (list) => list.map(([key, label]) => line(label, inputs.get(key).box));
    return h('form', { novalidate: true, onSubmit: save },
      group("Clés d'API", [...rows(API_KEYS),
        h('div', { class: 'line' }, h('span', { class: 'lbl' }, 'Clé Google Text-to-Speech : marche à suivre'),
          h('button', { class: 'info-btn', type: 'button', title: 'Comment obtenir une clé Google Text-to-Speech', 'aria-label': 'Comment obtenir une clé Google Text-to-Speech', onClick: ttsHelp }, 'i'))],
        "Elles servent aux profils qui n'ont pas saisi la leur. Aucune ne donne accès à vos données : TomTom, API-Sports et TMDB puisent seulement dans votre quota gratuit. Une fois enregistrées, elles ne sont plus affichées à personne. Videz un champ pour retirer la clé."),
      group('Qui peut utiliser les clés facturées à l’usage', [
        line('Administrateurs', h('span', { class: 'sub-line' }, 'Toujours')),
        others.map((u) => line(u.name, h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: policyDraft.anthropicUsers.includes(u.id), 'aria-label': u.name,
          onChange: (e) => { policyDraft.anthropicUsers = e.target.checked ? [...policyDraft.anthropicUsers, u.id] : policyDraft.anthropicUsers.filter((id) => id !== u.id); } }))),
        line('Modèle le plus coûteux permis', select(policyDraft, 'anthropicMaxModel', SUMMARY_MODELS, { label: 'Modèle le plus coûteux permis' })),
      ], "Les clés Anthropic et Google Text-to-Speech sont les seules facturées à l'usage : chaque résumé et chaque balado vous sont comptés. Les autres profils n'y ont droit que si vous les cochez ici, et jamais au-delà du modèle choisi. Un profil qui saisit sa propre clé Anthropic n'est pas concerné."),
      usageGroup(),
      speechGroup(),
      group('Connexion Google (application)', [
        ...rows(GOOGLE_KEYS),
        h('div', { class: 'line' }, h('span', { class: 'lbl' }, 'Marche à suivre et adresse de redirection'),
          h('button', { class: 'info-btn', type: 'button', title: 'Comment obtenir un identifiant client Google', 'aria-label': 'Comment obtenir un identifiant client Google', onClick: googleHelp }, 'i')),
      ], "Ces deux valeurs identifient cette installation de Lookout auprès de Google ; elles ne donnent accès au compte de personne. Chaque profil relie ensuite son propre compte Google depuis sa section YouTube, et ne voit que ses propres abonnements."),
      group('Envoi de courriels', [
        ...rows(MAIL_KEYS),
        line('Chiffrement', h('select', { class: 'field', 'aria-label': 'Chiffrement', onChange: (e) => { security.value = e.target.value; mailSecurity = e.target.value; } },
          [['starttls', 'STARTTLS (port 587)'], ['tls', 'TLS (port 465)'], ['none', 'Aucun (serveur local sans mot de passe)']].map(([value, name]) => h('option', { value, selected: security.value === value }, name)))),
        app.sharedKeys?.smtpHost && h('div', { class: 'line' }, testAddress, h('button', { class: 'btn', type: 'button', onClick: testMail }, "Envoyer un courriel d'essai")),
      ], "Le serveur SMTP par lequel Lookout envoie le résumé du jour : celui de votre fournisseur de courriel ou d'un service d'envoi. Avec Gmail ou iCloud, créez un « mot de passe d'application » réservé à Lookout plutôt que d'utiliser le vôtre. Le mot de passe reste sur le serveur et n'est plus affiché. Enregistrez d'abord, puis faites l'essai."),
      h('div', { class: 'form-actions' }, h('div', {}, note), h('button', { class: 'btn primary', type: 'submit' }, icon('key'), 'Enregistrer')));
  }

  function usersTab() {
    if (!users) { loadUsers(); return h('div', { class: 'settings-body' }, h('div', { class: 's-pane' }, h('span', { class: 'spinner' }))); }
    const ROLES = [['user', 'Utilisateur'], ['admin', 'Administrateur']];
    const path = (u) => `/api/users/${encodeURIComponent(u.id)}`;
    const draft = { role: 'user', copyFrom: '' };
    const nameInput = h('input', { class: 'field', name: 'new-profile-name', placeholder: t('Nom'), 'aria-label': 'Nom', maxlength: '32', autocomplete: 'off', required: true });
    const passInput = h('input', { class: 'field', name: 'new-profile-password', type: 'password', placeholder: t('Mot de passe provisoire, {0} caractères min.', MIN_PASSWORD), 'aria-label': 'Mot de passe', autocomplete: 'new-password', required: true });
    const createNote = h('div', {});
    const createFail = (message, input) => {
      // Un échec efface le message de réussite précédent, pour ne pas afficher les deux à la fois.
      usersNote = null;
      root.querySelector('.s-pane .form-note.ok')?.remove();
      createNote.replaceChildren(noteView({ text: message, ok: false }));
      input?.focus();
    };
    const create = async (e) => {
      e.preventDefault();
      const name = nameInput.value.trim(), password = passInput.value;
      // Vérifié ici d'abord, pour répondre tout de suite ; le serveur revérifie de toute façon.
      if (!name) return createFail(t('Entrez un nom pour le profil'), nameInput);
      if (password.length < MIN_PASSWORD) return createFail(t('Le mot de passe doit compter au moins {0} caractères', MIN_PASSWORD), passInput);
      try {
        await api('/api/users', { method: 'POST', body: { name, password, role: draft.role, copyFrom: draft.copyFrom || null } });
      } catch (error) {
        return createFail(error.message, /mot de passe|password/i.test(error.message) ? passInput : nameInput);   // les champs restent remplis
      }
      usersNote = { text: t('Profil « {0} » créé. Ce mot de passe est provisoire : la personne choisira le sien à sa première connexion.', name), ok: true };
      await loadUsers();
    };

    return h('div', { class: 'settings-body' }, h('div', { class: 's-pane' }, h('div', { class: 's-col' }, heading("Chaque personne a son profil, avec ses propres sections et préférences."),
      noteView(usersNote),
      h('p', { class: 'presence-summary', 'data-summary': '' }, presenceSummary()),
      group('Profils', users.map((u) => h('div', { class: 'item profile' },
        h('span', { class: `avatar-dot${u.online ? ' online' : ''}`, 'data-dot': u.id }, u.name.charAt(0).toUpperCase()),
        h('div', { class: 'fields' },
          h('input', { value: u.name, 'aria-label': 'Nom', maxlength: '32', onChange: (e) => usersAction(() => api(path(u), { method: 'PATCH', body: { name: e.target.value } })) }),
          h('div', { class: 'sub-line', 'data-presence': u.id }, presenceLine(u))),
        h('select', { class: 'field', 'aria-label': 'Rôle', onChange: (e) => usersAction(() => api(path(u), { method: 'PATCH', body: { role: ROLES[e.target.selectedIndex][0] } })) },
          ROLES.map(([value, label]) => h('option', { selected: u.role === value }, label))),
        h('button', { class: 'icon-btn', 'aria-label': t('Actions pour {0}', u.name), onClick: (e) => openMenu(e.currentTarget, [
          { label: 'Voir son tableau de bord', icon: icon('open'), disabled: u.id === app.user.id, action: () => { location.href = `${location.pathname}?voir=${encodeURIComponent(u.id)}`; } },
          { label: 'Appareils connectés…', icon: icon('users'), action: () => devicesDialog(u) },
          { label: 'Changer le mot de passe…', icon: icon('key'), action: () => passwordDialog(u) },
          users.length > 1 && { heading: 'Remplacer ses réglages par ceux de' },
          ...users.filter((o) => o.id !== u.id).map((o) => ({ label: o.name, action: async () => {
            if (!await confirmDialog(t('Remplacer les réglages de {0} ?', u.name), t('Toutes ses sections et préférences seront remplacées par une copie de celles de {0}. Son prénom et son résumé par courriel ne changent pas. Cette opération ne peut pas être annulée.', o.name), 'Remplacer')) return;
            await usersAction(() => api(`${path(u)}/copy`, { method: 'POST', body: { from: o.id } }), 'Réglages copiés.');
            if (u.id === app.user.id) location.reload();   // mes propres réglages viennent de changer
          } })),
          '-',
          { label: 'Supprimer…', icon: icon('trash'), disabled: u.id === app.user.id, action: async () => {
            if (!await confirmDialog(t('Supprimer le profil de {0} ?', u.name), "Ses réglages et son accès seront supprimés. Ses appareils seront déconnectés.", 'Supprimer')) return;
            usersAction(() => api(path(u), { method: 'DELETE', body: {} }), 'Profil supprimé.');
          } },
        ]) }, icon('more')))),
      "Chaque profil a ses propres sections, sources et préférences. Un administrateur peut créer, modifier et supprimer des profils."),
      h('form', { novalidate: true, onSubmit: create }, group('Nouveau profil', [
        h('div', { class: 'line stack' }, nameInput, passInput),
        line('Rôle', select(draft, 'role', ROLES, { label: 'Rôle' })),
        line('Réglages de départ', select(draft, 'copyFrom', [['', 'Réglages par défaut'], ...users.map((u) => [u.id, t('Copie de {0}', u.name)])], { label: 'Réglages de départ' })),
        h('div', { class: 'line' }, createNote, h('button', { class: 'btn primary', type: 'submit' }, icon('plus'), 'Créer le profil')),
      ], "Une copie reprend les sections, les sources et les clés d'API de l'autre profil, mais ni son résumé par courriel, ni le contenu de ses notes, ni les mots de passe de ses boîtes de courriel. Chacun évolue ensuite de son côté.")),
      )));
  }

  // --- Santé des sources (administrateur) ---
  let healthData = null;
  function healthTab() {
    if (!healthData) {
      api('/api/health').then((data) => { healthData = data; }).catch((error) => { healthData = { watched: 0, failing: [], error: error.message }; })
        .then(() => { if (ui.tab === 'health') render(); });
      return h('div', { class: 'settings-body' }, h('div', { class: 's-pane' }, h('span', { class: 'spinner' })));
    }
    const { failing, watched } = healthData;
    const days = (since) => Math.floor((Date.now() - since) / 86400e3);
    const duration = (since) => (days(since) >= 1 ? t('en panne depuis {0} j', days(since)) : t("en panne depuis aujourd'hui"));
    const reload = h('button', { class: 'btn', onClick: () => { healthData = null; render(); } }, icon('refresh'), 'Actualiser');
    return h('div', { class: 'settings-body' }, h('div', { class: 's-pane' }, h('div', { class: 's-col' }, heading("Les sources qui ne répondent plus, tous profils confondus."),
      healthData.error && noteView({ text: healthData.error, ok: false }),
      group(failing.length === 1 ? 'Une source en panne' : failing.length ? t('{0} sources en panne', failing.length) : null, [
        !failing.length && h('div', { class: 'line' }, h('span', { class: 'lbl' }, icon('check-on'), ' ', t('Aucune source en panne (sources suivies : {0}).', watched))),
        failing.map((f) => h('div', { class: 'item' },
          h('span', { class: `health-dot${days(f.since) >= 3 ? ' old' : ''}` }),
          h('div', { class: 'fields' },
            h('div', { class: 'health-name' }, f.source ? `${f.source} — ${f.section}` : f.section),
            h('div', { class: 'sub-line' }, [f.profile, duration(f.since), f.lastOK ? t('dernière réponse {0}', fmt.ago(f.lastOK)) : t("n'a jamais répondu")].join(' · ')),
            h('div', { class: 'sub-line' }, f.error)))),
        h('div', { class: 'line' }, h('span', {}), reload),
      ], "Tous profils confondus. Une source n'est connue qu'une fois sa section chargée ; une panne de quelques heures est souvent passagère, une panne de plusieurs jours signale d'ordinaire une adresse qui a changé."))));
  }

  // --- Fenêtre ---
  // Rubriques, regroupées comme on les cherche : ce qu'on voit, comment on le voit, soi, puis l'installation.
  // Les mots-clés servent à la recherche dans les réglages.
  const admin = app.user?.role === 'admin';
  const NAV = [
    { title: 'Tableau de bord', items: [
      ['sections', 'Sections et pages', () => icon('grid'), 'cartes fils rss météo trajets sports youtube sorties résumé agenda calendrier classements statistiques meneurs standings leaders home assistant domotique bourse devises actions stocks currencies hydro-québec pannes électricité caldav icloud nextcloud rendez-vous rappels pluie neige radar liens services surveillance images caméras webcam notes listes épicerie échéances courriels imap jmap balados opml api json onglets ajouter supprimer l’essentiel essence médias sonarr radarr emby jellyfin seerr immich souvenirs photos mesures prometheus pi-hole portainer séries suivies heures d’affichage cards top stories gas media memories metrics followed shows due dates display hours feeds weather calendar reminders outages power rain snow links monitoring cameras lists mail podcasts tabs pages add'],
      ['appearance', 'Apparence', () => icon('sliders'), 'thème sombre clair couleur accent densité colonnes arrière-plan taille du texte téléphone onglets en bas glisser theme dark light color density columns text size phone tabs bottom swipe'],
      ['display', 'Mode affichage', () => sfIcon('desktopcomputer'), 'écran mural télé plein écran wall screen tv kiosk'] ] },
    { title: 'Préférences', items: [
      ['general', 'Général', () => icon('gear'), 'langue unités prénom accueil coup d’œil intervalle mise à jour clavier raccourcis touches copie hors connexion recherche web moteur duckduckgo google searxng bang language units greeting glance refresh keyboard shortcuts keys offline copy web search engine bangs'],
      ['reading', 'Lecture et filtres', () => sfIcon('newspaper.fill'), 'articles lus lecteur mots masquer évidence mots-clés suivis doublons sujets regroupés historique garder page raccourci iphone partage favoris read reader words hide highlight keywords duplicates topics history save page shortcut share bookmarklet'],
      ['digest', 'Résumé par courriel', () => sfIcon('bolt.fill'), 'résumé du jour matin courriel email claude anthropic quotidien digest daily summary morning'],
      ['podcast', 'Balado', () => sfIcon('headphones'), 'balado podcast voix voice écouter listen émission show google text-to-speech fil rss feed apple podcasts overcast'],
      ['year', 'L’année', () => sfIcon('calendar'), 'année calendrier moments marquants archive mois catégories québec canada monde sport rétrospective year calendar highlights archive months categories world sports look back'],
      ['notifications', 'Notifications', () => sfIcon('bell.fill'), 'alertes matchs articles iphone appareil heures calmes ne pas déranger résumé du matin mots-clés rappels pluie pastille icône buts journal alerts games device quiet hours do not disturb morning summary keywords reminders rain badge icon goals log'] ] },
    { title: 'Compte', items: [
      ['account', 'Mon compte', () => icon('user'), 'mot de passe déconnexion session clé d’accès appareils face id touch id assistant claude mcp clé mcp ia password sign out passkey devices ai mcp key'],
      ['data', 'Mes données', () => icon('drive'), 'exporter importer réinitialiser configuration versions précédentes revenir annuler opml export import reset previous versions undo go back'] ] },
    ...(admin ? [{ title: 'Administration', items: [
      ['users', 'Profils', () => icon('users'), 'utilisateurs comptes en ligne appareils users accounts online devices'],
      ['server', 'Serveur', () => sfIcon('antenna.radiowaves.left.and.right'), 'adresse connexion noms profils version mise à jour server address sign-in update'],
      ['keys', 'Clés partagées', () => icon('key'), 'tomtom tmdb anthropic google api-sports courriel smtp email mail api keys'],
      ['health', 'État des sources', () => icon('shield'), 'pannes fils erreurs santé failing health errors'],
      ['backup', 'Sauvegarde', () => icon('download'), 'restaurer télécharger automatique nuit restore download backup automatic nightly'] ] }] : []),
    { title: null, items: [['about', 'À propos', () => sfIcon('tag.fill'), 'version licence github license']] },
  ];
  const PANES = { sections: sectionsTab, general: generalPane, appearance: appearancePane, reading: readingPane, digest: digestPane, podcast: podcastPane, notifications: notificationsPane,
    year: yearPane, display: displayPane, account: accountTab, data: dataTab, users: usersTab, server: serverPane, keys: keysPane, health: healthTab, backup: backupPane, about: aboutPane };
  const labelOf = (id) => NAV.flatMap((g) => g.items).find((item) => item[0] === id)?.[1] ?? '';
  if (!PANES[ui.tab] || (!admin && ['users', 'keys', 'health', 'backup'].includes(ui.tab))) ui.tab = 'sections';

  const go = (id) => { ui.tab = id; ui.nav = false; ui.detail = false; render(); };
  /** Liste des rubriques, filtrée par la recherche (sur le nom affiché et sur les mots-clés). */
  function navItems() {
    const has = searcher(ui.query);
    const match = ([, label, , keywords]) => !has || has(`${t(label)} ${label} ${keywords}`);
    const groups = NAV.map((g) => ({ ...g, items: g.items.filter(match) })).filter((g) => g.items.length);
    if (!groups.length) return [h('p', { class: 's-nav-empty' }, 'Aucun réglage ne correspond.')];
    return groups.map((g) => h('div', { class: 's-nav-group', role: 'group', 'aria-label': g.title },
      g.title && h('h3', {}, g.title),
      g.items.map(([id, label, glyph]) => h('button', { class: 's-nav-item', 'aria-current': ui.tab === id && !ui.nav ? 'page' : null, onClick: () => go(id) },
        h('span', { class: 's-nav-icon' }, glyph()), h('span', { class: 'grow' }, label), h('span', { class: 's-nav-chevron' }, icon('right'))))));
  }

  const render = () => keepFocus(draw);
  function draw() {
    const pane = root.querySelector('.s-pane'), scroll = pane?.scrollTop ?? 0, sameView = root.dataset.view === `${ui.tab}/${ui.selected}`;
    const body = PANES[ui.tab]();
    const detail = ui.tab === 'sections' && ui.detail && config().sections.some((s) => s.id === ui.selected);
    const done = () => h('button', { class: 'btn primary', onClick: () => closeCurrent?.() }, 'Terminé');
    const list = h('div', { class: 's-nav-list' }, navItems());
    // Sur un petit écran : rubriques -> rubrique -> (pour les sections) réglages d'une section. « Retour » remonte d'un cran.
    const back = () => { if (detail) ui.detail = false; else ui.nav = true; render(); };
    const title = detail ? config().sections.find((s) => s.id === ui.selected).title : labelOf(ui.tab);
    root.replaceChildren(h('div', { class: `settings${detail ? ' detail' : ''}${ui.nav ? ' at-nav' : ''}`, tabindex: '-1', 'data-focus': '' },
      h('nav', { class: 's-nav', 'aria-label': 'Réglages' },
        h('div', { class: 's-nav-head' }, h('h2', {}, 'Réglages'), done()),
        h('input', { class: 'field s-nav-search', type: 'search', placeholder: t('Rechercher un réglage'), 'aria-label': 'Rechercher un réglage', value: ui.query,
          autocomplete: 'off', spellcheck: 'false', onInput: (e) => { ui.query = e.target.value; list.replaceChildren(...navItems()); } }),
        list,
        h('p', { class: 's-nav-foot' }, 'Vos changements sont enregistrés automatiquement.')),
      h('div', { class: 's-main' },
        h('div', { class: 'settings-head' },
          h('button', { class: 'icon-btn s-back', 'aria-label': 'Retour', onClick: back }, icon('back')),
          h('h2', {}, title),
          done()),
        body)));
    root.dataset.view = `${ui.tab}/${ui.selected}`;
    if (sameView) root.querySelector('.s-pane').scrollTop = scroll;   // garde la position après un ajout ou un retrait
  }

  const close = openDialog(() => { draw(); return root; }, { cls: 'settings-host', label: 'Réglages', onClose: () => { closeCurrent = renderCurrent = null; clearInterval(presenceTimer); app.saveNow(); app.renderAll(); } });
  closeCurrent = close;
  renderCurrent = () => { if (!root.contains(document.activeElement) || !document.activeElement.matches('input:not([type="checkbox"]):not([type="radio"]), textarea, select')) render(); };
}
