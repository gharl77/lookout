// Réglages des sections L'essentiel, Essence, Médias, Souvenirs et Mesures ; séries suivies, affichage conditionnel, pages gardées
// d'ailleurs. `kit` : les contrôles de la fenêtre des réglages (voir settings.js).
import { h, raw, icon, fmt, t, api, openMenu, openDialog, confirmDialog, refill, copyText, behindPassword } from './ui.js';
import { READY, NODE, NODE_ALL, WINDOWS, scoped } from './metric-presets.js';
import { TOP_HOURS, GAS_TYPES, GAS_RADIUS, MEDIA_SERVICES, mediaService, PHOTO_SECONDS, METRIC_SOURCES, METRIC_UNITS, metricSource, metricItem, metricState, metricText, followedShow, articleRule, TELLING_KINDS, LIMITS, uuid, articleSection, watchedPage, WIKI_LANGS, SEARCH_ENGINES, BANGS, searchBang, searchEngine, TRANSIT_AGENCIES, TRANSIT_MINUTES, transitStop, transitSource, transitNeedsKey } from './shared.js';

// Mesures prêtes à l'emploi, par sorte de source.
const KEYS = { sonarr: 'Clé d’API (Sonarr : Settings → General)', radarr: 'Clé d’API (Radarr : Settings → General)', bookshelf: 'Clé d’API (Bookshelf : Settings → General)', emby: 'Clé d’API (Emby : Réglages → Clés d’API)', jellyfin: 'Clé d’API (Jellyfin : Tableau de bord → Clés d’API)', seerr: 'Clé d’API (Seerr : Paramètres → Général)' };
const SOURCE_KEYS = { prometheus: 'Jeton, ou nom:motdepasse (facultatif)', pihole: 'Mot de passe, ou mot de passe d’application', portainer: 'Jeton d’accès (Portainer : My account → Access tokens)', myspeed: 'Mot de passe (s’il y en a un)', json: 'Jeton, ou nom:motdepasse (facultatif)' };

export function moreEditors(kit) {
  const { app, config, commit, render, group, line, text, toggle, select, secret, rowControls, statusDot, full, fullNote, completeOn, placeSearch, daysRow, noteView } = kit;
  const typeName = (list, type) => list.find(([id]) => id === type)?.[1] ?? type;
  const address = (obj, key, placeholder, label) => h('input', { class: 'sub mono', value: obj[key], placeholder, 'aria-label': label, inputmode: 'url', autocapitalize: 'off', spellcheck: 'false', onChange: completeOn(obj, key), onInput: (e) => { obj[key] = e.target.value; commit(); } });
  const unsafe = (obj) => h('label', { class: 'sub-line check-line' }, h('input', { type: 'checkbox', checked: obj.insecure, onChange: (e) => { obj.insecure = e.target.checked; commit(); } }), h('span', {}, 'Accepter un certificat non reconnu'));
  /** Des pastilles qu'on allume ou éteint : `list` garde les codes choisis, dans l'ordre offert. */
  function chips(options, has, set, label) {
    return h('div', { class: 'chips pick-chips', role: 'group', 'aria-label': label }, options.map(([id, name]) => h('button', { class: 'pill', type: 'button', 'aria-pressed': String(has(id)), onClick: (e) => { set(id, !has(id)); e.currentTarget.setAttribute('aria-pressed', String(has(id))); } }, h('span', {}, name))));
  }
  /** Nombre facultatif : vide, rien. */
  const optional = (obj, key, label, { placeholder = '', step = 'any' } = {}) => h('input', { class: 'field number', type: 'number', inputmode: 'decimal', step, value: obj[key] === null ? '' : String(obj[key]), placeholder, 'aria-label': label,
    onInput: (e) => { const n = e.target.value.trim() === '' ? null : Number(e.target.value); obj[key] = Number.isFinite(n) ? n : null; commit(); } });

  // --- Quand une carte s'affiche ---
  function whenRows(s) {
    const o = s.when, modes = [['always', 'Toujours'], ...(TELLING_KINDS.has(s.kind) ? [['useful', 'Quand elle a quelque chose à dire']] : []), ['hours', 'À certaines heures']];
    return [line('Quand l’afficher', select(o, 'mode', modes, { rerender: true, label: 'Quand l’afficher' })),
      o.mode === 'hours' && line('De', text(o, 'start', { type: 'time', bare: false, label: 'Début de l’affichage' })),
      o.mode === 'hours' && line('À', text(o, 'end', { type: 'time', bare: false, label: 'Fin de l’affichage' })),
      o.mode === 'hours' && line('Jours', daysRow(o, 'days'))];
  }
  const USEFUL = { weather: 'une alerte, ou de la pluie ou de la neige qui approche', commute: 'un incident, une fermeture, ou un retard', sports: 'un match de vos équipes aujourd’hui', calendar: 'un rendez-vous aujourd’hui ou demain', hass: 'une porte ouverte, une fuite, une alarme', hydro: 'une panne, une interruption planifiée d’ici deux jours ou un événement de pointe', links: 'un service qui ne répond pas, ou un certificat qui expire',
    mail: 'un message non lu', watch: 'une page qui a changé depuis hier', notes: 'un élément à faire', metrics: 'une mesure qui passe un seuil', media: 'une sortie aujourd’hui, ou une demande à approuver', photos: 'une photo à montrer', top: 'une nouvelle non lue', gas: 'un prix sous votre seuil, ou en baisse d’au moins deux cents' };
  const whenNote = (s) => (s.when.mode === 'useful' ? t('Cette carte n’apparaît que s’il y a {0}. Une ligne au bas de la page permet de la voir quand même.', t(USEFUL[s.kind] ?? '')) : s.when.mode === 'hours' ? t('Une plage peut passer minuit. Une ligne au bas de la page permet de voir la carte quand même.') : null);

  // --- L'essentiel ---
  function topEditor(s) {
    const o = s.top, feeds = config().sections.filter((x) => x.kind === 'feed' && !x.feed.youtube);
    return [group('Nouvelles', [
      line('Période', select(o, 'hours', TOP_HOURS.map((n) => [n, t('{0} heures', n)]), { label: 'Période' })),
      line('Médias qu’il faut, au moins', select(o, 'min', [2, 3, 4, 5, 6].map((n) => [n, String(n)]), { label: 'Médias qu’il faut, au moins' })),
    ], 'Les titres de vos fils sont regroupés par événement ; les nouvelles dont le plus de médias parlent passent devant, et vieillissent. Deux fils d’un même média n’en font qu’un. Tout se fait sur votre serveur, sans intelligence artificielle ni service.'),
    group('Fils pris en compte', feeds.length ? feeds.map((x) => line(raw(t(x.title)), h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: !o.exclude.includes(x.id), 'aria-label': t(x.title), onChange: (e) => { o.exclude = e.target.checked ? o.exclude.filter((id) => id !== x.id) : [...o.exclude, x.id]; commit(); } })))
      : [h('div', { class: 'line' }, 'Ajoutez d’abord une section de fils : L’essentiel est tiré des vôtres.')], 'Les filtres de chaque section (mots exclus, par exemple) comptent aussi ici. Les vidéos et les balados n’en font pas partie.')];
  }
  const topNotices = (s) => group('Notifications', [
    line('Me prévenir d’une nouvelle dont parlent', select(s.top, 'notify', [[0, 'Jamais'], ...[3, 4, 5, 6, 8].map((n) => [n, t('{0} médias ou plus', n)])], { label: 'Me prévenir d’une grande nouvelle' })),
  ], 'Une notification par nouvelle, même si d’autres médias s’ajoutent ensuite (Réglages → Notifications pour abonner un appareil).');

  // --- Essence ---
  function gasEditor(s) {
    const o = s.gas;
    return [group('Lieu', [
      line('Lieu actuel', h('span', {}, icon('pin'), ' ', o.locationName ? raw(o.locationName) : 'Aucun')),
      placeSearch((p) => Object.assign(o, { locationName: p.shortLabel, latitude: p.latitude, longitude: p.longitude, precise: p.precise === true }), { address: true, placeholder: 'Adresse, ville ou code postal' }),
      line('Rayon', select(o, 'radius', GAS_RADIUS.map((n) => [n, t('{0} km', n)]), { label: 'Rayon' })),
    ], 'Les prix viennent de la Régie de l’énergie, à qui les stations du Québec les déclarent. La liste de toute la province est téléchargée, et le tri se fait ici : la Régie ne reçoit pas votre adresse.'),
    group('Affichage', [
      line('Carburant', select(o, 'type', GAS_TYPES, { label: 'Carburant' })),
      line('Ordre', select(o, 'sort', [['price', 'Le moins cher d’abord'], ['distance', 'Le plus proche d’abord']], { label: 'Ordre' })),
    ]),
    group('Notifications', [
      line('Me prévenir sous (¢ le litre)', h('input', { class: 'field number', type: 'number', inputmode: 'decimal', min: '0', max: '400', step: '0.1', value: o.notifyBelow ? String(o.notifyBelow) : '', placeholder: t('Jamais'), 'aria-label': 'Me prévenir sous (¢ le litre)', onInput: (e) => { o.notifyBelow = Math.max(0, Number(e.target.value) || 0); commit(); } })),
    ], 'Une notification quand un prix du rayon passe sous ce seuil, puis plus rien jusqu’à ce qu’il remonte (Réglages → Notifications pour abonner un appareil).')];
  }

  // --- Médias ---
  function mediaEditor(s) {
    const o = s.media, list = o.services;
    return [group('Services', [
      list.map((x) => h('div', { class: 'item top tall' },
        toggle(x, 'enabled', { label: t('Activer {0}', x.name || typeName(MEDIA_SERVICES, x.type)), rerender: true }),
        h('div', { class: 'fields' }, text(x, 'name', { placeholder: typeName(MEDIA_SERVICES, x.type) }),
          address(x, 'url', MEDIA_SERVICES.find(([id]) => id === x.type)?.[2] ?? '', 'Adresse du service'),
          h('div', { class: 'sub-line' }, secret(x, 'key', { placeholder: KEYS[x.type], label: 'Clé d’API' })),
          address(x, 'web', 'adresse à ouvrir d’un clic, si elle diffère (facultatif)', 'Adresse à ouvrir'),
          /^https:/i.test(x.url) && unsafe(x)),
        statusDot(s, x.id, x.enabled), rowControls(list, x))),
      h('div', { class: 'line wrap' }, h('button', { class: 'btn', disabled: full(list, LIMITS.services), 'aria-haspopup': 'menu', onClick: (e) => openMenu(e.currentTarget, MEDIA_SERVICES.map(([id, name]) => ({ label: name, action: () => { list.push(mediaService(id)); commit(); render(); } }))) }, icon('plus'), 'Ajouter un service'), fullNote(list, LIMITS.services)),
    ], 'Sonarr, Radarr et Bookshelf donnent ce qui arrive et ce qui se télécharge ; Emby et Jellyfin, ce qui vient d’être ajouté ; Seerr, les demandes. C’est le serveur de Lookout qui les interroge, en lecture seule : une adresse du réseau local convient. Une clé enregistrée reste sur le serveur, n’est plus affichée, et ne sert qu’à cette adresse.'),
    group('Affichage', [
      line('À venir (Sonarr, Radarr, Bookshelf)', toggle(o, 'showUpcoming', { label: 'À venir', rerender: true })),
      o.showUpcoming && line('Période', select(o, 'days', [[1, '1 jour'], [3, '3 jours'], [7, '7 jours'], [14, '14 jours'], [30, '30 jours']], { label: 'Période' })),
      line('Téléchargements en cours (Sonarr, Radarr, Bookshelf)', toggle(o, 'showQueue', { label: 'Téléchargements en cours' })),
      line('Demandes (Seerr)', toggle(o, 'showRequests', { label: 'Demandes' })),
      line('Ajouts récents (Emby, Jellyfin)', toggle(o, 'showAdded', { label: 'Ajouts récents' })),
    ])];
  }

  // --- Souvenirs ---
  function photosEditor(s) {
    const o = s.photos;
    return [group('Immich', [
      line('Adresse', text(o, 'url', { placeholder: 'http://192.168.1.10:2283', mono: true, url: true, label: 'Adresse d’Immich' })),
      line('Clé d’API', secret(o, 'key', { placeholder: 'Immich : Paramètres du compte → Clés d’API', label: 'Clé d’API' })),
      line('Adresse à ouvrir', text(o, 'web', { placeholder: 'si elle diffère (facultatif)', mono: true, url: true, label: 'Adresse à ouvrir' })),
      /^https:/i.test(o.url) && line('Accepter un certificat non reconnu', toggle(o, 'insecure', { label: 'Accepter un certificat non reconnu' })),
    ], 'Les photos prises un jour comme aujourd’hui, les années passées. La clé a besoin des droits « memory.read », « asset.read » et « asset.view ». Elle reste sur le serveur et n’est plus affichée une fois enregistrée ; les photos passent par lui, ne sont pas gardées, et personne d’autre que vous ne les voit ici, pas même un administrateur.'),
    group('Affichage', [
      line('Changer de photo', select(o, 'seconds', PHOTO_SECONDS.map((n) => [n, n === 0 ? 'À la main seulement' : n < 60 ? t('Toutes les {0} secondes', n) : n === 60 ? 'Toutes les minutes' : t('Toutes les {0} minutes', n / 60)]), { label: 'Changer de photo' })),
      line('Année et lieu', toggle(o, 'showDate', { label: 'Année et lieu' })),
    ])];
  }

  // --- Mesures ---
  const machineLists = new Map();   // machines d'un Prometheus, par source et par adresse
  const sourceOf = (s, item) => s.metrics.sources.find((x) => x.id === item.source);
  const sourceName = (x) => (x ? x.name || typeName(METRIC_SOURCES, x.type) : '—');
  const queryName = (source, item) => (['pihole', 'portainer', 'myspeed'].includes(source?.type) ? t(READY[source.type].find(([, v]) => v?.query === item.query)?.[0] ?? '') || item.query.replace(/^container:/i, '') : item.query);
  /** Une mesure, dans une fenêtre : ce qu'elle lit, comment elle se montre, ses seuils. */
  function metricDialog(s, item) {
    openDialog((close) => {
      const body = h('div', { class: 'metric-form' });
      const row = (label, ...control) => h('div', { class: 'form-row' }, h('span', {}, label), h('div', {}, control));
      const plain = (key, props) => h('input', { class: 'field', value: item[key], autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', onInput: (e) => { item[key] = e.target.value; commit(); }, ...props });
      const pick = (key, options, label, after) => h('select', { class: 'field', 'aria-label': label, onChange: (e) => { item[key] = options[e.target.selectedIndex][0]; commit(); after?.(); } }, options.map(([value, name]) => h('option', { value: String(value), selected: item[key] === value }, name)));
      let containers = null;
      const draw = () => {
        const source = sourceOf(s, item), type = source?.type, now = app.state.data.get(s.id)?.metrics?.find((x) => x.id === item.id), error = app.state.data.get(s.id)?.sourceErrors?.[item.id];
        const query = type === 'pihole' || type === 'myspeed' ? pick('query', [...READY[type].map(([name, v]) => [v.query, name]), ...(READY[type].some(([, v]) => v.query === item.query) ? [] : [[item.query, item.query || '—']])], 'Mesure')
          : type === 'portainer' ? h('select', { class: 'field', 'aria-label': 'Mesure', onChange: (e) => { item.query = e.target.value; commit(); } }, [...READY.portainer.map(([name, v]) => [v.query, t(name)]), ...[...new Set([...(containers ?? []), ...(/^container:(.+)/i.exec(item.query)?.slice(1) ?? [])])].map((name) => [`container:${name}`, name])].map(([value, name]) => h('option', { value, selected: item.query === value }, raw(name))))
            : type === 'json' ? plain('query', { class: 'field mono', placeholder: 'ex. data.temperature', 'aria-label': 'Chemin dans le JSON' })
              : h('textarea', { class: 'field mono', rows: '3', spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'Requête PromQL', placeholder: 'ex. node_load5', onInput: (e) => { item.query = e.target.value; commit(); } }, document.createTextNode(item.query));
        const list = h('datalist', { id: 'metric-units' }, METRIC_UNITS.map((x) => h('option', { value: t(x) })));
        body.replaceChildren(...[
          s.metrics.sources.length > 1 && row('Source', pick('source', s.metrics.sources.map((x) => [x.id, raw(sourceName(x))]), 'Source', draw)),
          row('Nom', plain('name', { maxlength: '80', placeholder: 'ex. Processeur', 'aria-label': 'Nom' })), row(type === 'prometheus' ? 'Requête' : type === 'json' ? 'Chemin' : 'Mesure', query),
          (now || error) && h('p', { class: `a-meta wrap${error ? ' problem' : ''}`, role: 'status' }, raw(error ? error : t('Valeur actuelle : {0}', now.text ?? metricText(item, now.value, (n, d) => fmt.number(n, d))))),
          row('Unité', plain('unit', { maxlength: '20', list: 'metric-units', placeholder: 'ex. %, °C, octets, durée', 'aria-label': 'Unité' }), list),
          row('Décimales', pick('decimals', [0, 1, 2, 3, 4].map((n) => [n, String(n)]), 'Décimales')),
          row('Présentation', pick('display', [['number', 'Nombre'], ['gauge', 'Jauge'], ['curve', 'Courbe (24 heures)']], 'Présentation', draw)),
          item.display === 'gauge' && row('De', optional(item, 'min', 'Minimum de la jauge')), item.display === 'gauge' && row('À', optional(item, 'max', 'Maximum de la jauge')),
          row('À surveiller', optional(item, 'warn', 'Seuil à surveiller', { placeholder: t('Aucun seuil') })), row('Alerte', optional(item, 'alert', 'Seuil d’alerte', { placeholder: t('Aucun seuil') })),
          row('Sens', h('label', { class: 'check-line' }, h('input', { type: 'checkbox', checked: item.below, onChange: (e) => { item.below = e.target.checked; commit(); } }), h('span', {}, 'Le problème est d’être en dessous'))),
          row('Prévenir', h('label', { class: 'check-line' }, h('input', { type: 'checkbox', checked: item.notify, onChange: (e) => { item.notify = e.target.checked; commit(); } }), h('span', {}, 'Notifier quand un seuil est passé, et au retour'))),
        ].filter(Boolean));
      };
      draw();
      const source = sourceOf(s, item);
      if (source?.type === 'portainer') app.saveNow().then(() => api('/api/metrics/choices', { method: 'POST', body: { section: s.id, source: source.id } })).then((found) => { containers = found; draw(); }).catch(() => {});
      return [h('h3', {}, 'Mesure'), body, h('div', { class: 'actions' }, h('button', { class: 'btn primary', type: 'button', onClick: close }, 'Terminé'))];
    }, { cls: 'dialog wide', onClose: () => { app.saveNow().then(() => app.loadSection(s.id, true)); render(); } });
  }
  function metricsEditor(s) {
    const o = s.metrics, sources = o.sources, list = o.items, data = app.state.data.get(s.id)?.metrics ?? [];
    const add = (source, name, values = {}) => { const item = metricItem(source.id, { name: t(name), ...values, unit: t(values.unit ?? '') }); list.push(item); commit(); render(); return item; };
    const taken = (source, query) => list.some((x) => x.source === source.id && x.query === query);
    /** Préréglages d'une machine (ou de toutes, sans `machine`) ; avec plusieurs machines, le nom de la mesure dit laquelle. */
    const presets = (source, ready, machine, many) => ready.map(([name, { needs, ...values }]) => {
      const query = scoped(values.query, machine?.matcher), label = many ? t('{0} — {1}', t(name), machine.name) : t(name), none = Boolean(needs && machine?.missing?.includes(needs));
      return { label: raw(label), detail: none ? 'Aucune donnée sur cette machine' : null, disabled: none || taken(source, query), action: () => add(source, label, { ...values, query }) };
    });
    /**
     * Prometheus : d'abord la machine, s'il y en a plusieurs ; une seule, ses mesures tout de suite. Rien de ce qu'il n'a pas (cAdvisor sans mesures
     * de conteneurs). Sans réponse de sa part, tous les préréglages.
     */
    const machinesMenu = (source, found, anchor) => {
      if (!found?.machines) return null;
      const machines = found.machines;
      const group = (heading, kind, ready, all) => {
        const these = machines.filter((m) => m.kind === kind);
        if (!these.length) return [];
        if (these.length === 1) return [{ heading: raw(t('{0} : {1}', t(heading), these[0].name)) }, ...presets(source, ready, these[0], false)];
        return [{ heading }, ...these.map((m) => ({ label: raw(m.name), detail: raw(m.instance), action: () => openMenu(anchor, presets(source, ready, m, true)) })),
          ...(all ? [{ label: 'Toutes, une ligne par machine', action: () => openMenu(anchor, presets(source, all, null, false)) }] : [])];
      };
      const from = (name) => READY.prometheus.findIndex(([heading]) => heading === name);
      const rest = READY.prometheus.slice(from(found.containers ? 'Conteneurs (cAdvisor)' : 'Prometheus'));
      return [...group('Linux (node_exporter)', 'node', NODE, NODE_ALL), ...group('Windows (windows_exporter)', 'windows', WINDOWS, null),
        ...rest.map(([name, values]) => (values ? { label: name, disabled: taken(source, values.query), action: () => add(source, name, values) } : { heading: name }))];
    };
    const ideas = (source, machines = null, anchor = null) => [...(machinesMenu(source, machines, anchor) ?? READY[source.type].map(([name, values]) => (values ? { label: name, disabled: taken(source, values.query), action: () => add(source, name, values) } : { heading: name }))), ...(READY[source.type].length ? ['-'] : []),
      { label: source.type === 'portainer' ? 'Un conteneur…' : source.type === 'json' ? 'Une valeur…' : 'Autre mesure…', icon: icon('edit'), action: () => metricDialog(s, add(source, '', source.type === 'portainer' ? { query: 'running', decimals: 0 } : {})) }];
    /** Les machines d'un Prometheus, demandées une fois par adresse. */
    const machinesOf = async (source) => {
      const key = `${source.id}|${source.url}`;
      if (!machineLists.has(key)) machineLists.set(key, app.saveNow().then(() => api('/api/metrics/choices', { method: 'POST', body: { section: s.id, source: source.id } })).catch(() => { machineLists.delete(key); return null; }));   // un échec se redemande
      return machineLists.get(key);
    };
    return [group('Sources', [
      sources.map((x) => h('div', { class: 'item top tall' },
        toggle(x, 'enabled', { label: t('Activer {0}', sourceName(x)), rerender: true }),
        h('div', { class: 'fields' }, text(x, 'name', { placeholder: typeName(METRIC_SOURCES, x.type) }),
          address(x, 'url', METRIC_SOURCES.find(([id]) => id === x.type)?.[2] ?? '', 'Adresse de la source'),
          h('div', { class: 'sub-line' }, secret(x, 'key', { placeholder: SOURCE_KEYS[x.type], label: 'Clé ou mot de passe' })),
          /^https:/i.test(x.url) && unsafe(x)),
        statusDot(s, x.id, x.enabled), rowControls(sources, x))),
      h('div', { class: 'line wrap' }, h('button', { class: 'btn', disabled: full(sources, LIMITS.services), 'aria-haspopup': 'menu', onClick: (e) => openMenu(e.currentTarget, METRIC_SOURCES.map(([id, name]) => ({ label: name, action: () => { sources.push(metricSource(id)); commit(); render(); } }))) }, icon('plus'), 'Ajouter une source'), fullNote(sources, LIMITS.services)),
    ], 'Le serveur de Lookout interroge ces adresses, en lecture seule ; le réseau local convient. Une clé enregistrée reste sur le serveur, n’est plus affichée, et ne sert qu’à cette adresse.'),
    sources.length > 0 && group('Mesures', [
      list.map((x) => { const now = data.find((m) => m.id === x.id), state = now ? metricState(x, now.value) : 'ok'; return h('div', { class: 'item' },
        toggle(x, 'enabled', { label: t('Activer {0}', x.name || x.query), rerender: true }),
        h('div', { class: 'fields' }, h('button', { class: 'metric-open', type: 'button', 'aria-label': t('Modifier {0}', x.name || x.query), onClick: () => metricDialog(s, x) }, h('span', {}, raw(x.name || t('Sans nom'))), h('small', {}, raw([sourceName(sourceOf(s, x)), queryName(sourceOf(s, x), x)].filter(Boolean).join(' · '))))),
        now && h('span', { class: `metric-now is-${state}` }, raw(now.text ?? metricText(x, now.value, (n, d) => fmt.number(n, d)))), statusDot(s, x.id, x.enabled), rowControls(list, x)); }),
      h('div', { class: 'line wrap' }, sources.map((x) => h('button', { class: 'btn', disabled: full(list, LIMITS.metrics), 'aria-haspopup': 'menu', onClick: async (e) => {
        const button = e.currentTarget, machines = x.type === 'prometheus' && x.url.trim() ? await machinesOf(x) : null;
        if (button.isConnected) openMenu(button, ideas(x, machines, button));
      } }, icon('plus'), raw(sourceName(x)))), fullNote(list, LIMITS.metrics)),
    ], 'Touchez une mesure pour régler sa présentation et ses seuils. Une requête Prometheus qui donne plusieurs séries les montre toutes, avec une barre chacune.')];
  }

  // --- Séries suivies ---
  function showSearch(s) {
    const list = s.releases.shows;
    openDialog((close) => {
      const results = h('div', { class: 'pick-list', style: { minHeight: '160px' } }, h('p', {}, 'Tapez le titre d’une série.')), note = h('p', { class: 'a-meta', role: 'status' });
      const query = h('input', { class: 'field', type: 'search', placeholder: 'ex. STAT, Severance', 'aria-label': 'Titre de la série', autofocus: true, autocomplete: 'off', spellcheck: 'false' });
      let timer = null, latest = 0;
      const search = async () => {
        const q = query.value.trim(), turn = ++latest;
        if (q.length < 2) return;
        try {
          const found = await api(`/api/shows/search?q=${encodeURIComponent(q)}`);
          if (turn !== latest) return;
          const draw = () => refill(results, found.length ? found.map((x) => { const at = list.findIndex((y) => y.show === x.show); return h('button', { class: 'pick', role: 'checkbox', 'aria-checked': String(at >= 0), onClick: () => {
            if (at < 0 && full(list, LIMITS.shows)) { note.textContent = t('C’est le maximum : {0}.', LIMITS.shows); return; }
            if (at >= 0) list.splice(at, 1); else list.push(followedShow(x.show, x.name, x.image));
            commit(); draw();
          } }, icon(at >= 0 ? 'check-on' : 'check-off'), h('span', {}, raw(x.name), h('small', {}, raw(` ${x.detail}`)))); }) : [h('p', {}, 'Aucune série de ce nom.')]);
          draw();
        } catch (error) { if (turn === latest) results.replaceChildren(h('p', {}, error.message)); }
      };
      query.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 350); });
      return [h('h3', {}, 'Suivre une série'), query, results, note, h('div', { class: 'actions' }, h('button', { class: 'btn primary', onClick: close }, 'Terminé'))];
    }, { onClose: () => render() });
  }
  const showsGroup = (s) => group('Séries suivies', [
    s.releases.shows.map((x) => h('div', { class: 'item' }, h('div', { class: 'fields' }, h('span', { class: 'item-name' }, raw(x.name))), statusDot(s, x.id, true), rowControls(s.releases.shows, x))),
    h('div', { class: 'line wrap' }, h('button', { class: 'btn', disabled: full(s.releases.shows, LIMITS.shows), onClick: () => showSearch(s) }, icon('search'), 'Suivre une série…'), fullNote(s.releases.shows, LIMITS.shows)),
    s.releases.shows.length > 0 && line('M’annoncer leurs épisodes', toggle(s.releases, 'notifyShows', { label: 'M’annoncer leurs épisodes' })),
  ], 'Leurs prochains épisodes (TVmaze) sont en tête de la carte. Le bouton « + » d’une affiche fait aussi suivre sa série. L’annonce arrive le jour même, à partir de neuf heures.');

  // --- Météo : autres lieux ---
  const placesGroup = (s) => group('Autres lieux', [
    s.weather.places.map((x) => h('div', { class: 'item' }, h('div', { class: 'fields' }, text(x, 'name', { placeholder: 'Nom du lieu' })), statusDot(s, x.id, true), rowControls(s.weather.places, x))),
    full(s.weather.places, LIMITS.places) ? h('div', { class: 'line' }, fullNote(s.weather.places, LIMITS.places)) : placeSearch((p) => { if (!s.weather.places.some((x) => x.latitude === p.latitude && x.longitude === p.longitude)) s.weather.places.push({ id: uuid(), name: p.shortLabel, latitude: p.latitude, longitude: p.longitude }); }, { placeholder: 'Ajouter une ville ou un code postal' }),
    s.weather.places.length > 0 && line('Notifier aussi leurs alertes', toggle(s.weather, 'alertPlaces', { label: 'Notifier aussi leurs alertes' })),
  ], 'Ils tiennent en une ligne chacun dans la carte ; un toucher montre leurs prévisions.');

  // --- Garder une page d'ailleurs ---
  const keep = { key: undefined, made: null, note: null };
  const keepAddress = () => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}`;
  async function changeKey(body, done) {
    try { const answer = await api('/api/keep/key', { method: 'POST', body }); keep.key = answer.key; keep.made = answer.made ?? null; keep.note = { text: t(done), ok: true }; } catch (error) { keep.note = { text: error.message, ok: false }; }
    render();
  }
  /** Ligne d'une marche à suivre : un texte à copier tel quel, et son bouton. */
  const copyRow = (label, value) => h('div', { class: 'form-row' }, h('span', {}, label), h('div', { class: 'copy-row' }, h('code', {}, raw(value)),
    h('button', { class: 'btn small', type: 'button', onClick: async (e) => { const button = e.currentTarget; await copyText(value); button.replaceChildren(icon('check'), document.createTextNode(` ${t('Copié')}`)); } }, icon('copy'), 'Copier')));
  function iphoneHelp(key) {
    const url = `${keepAddress()}api/keep`, STEPS = ['Ouvrez l’app Raccourcis, touchez « + », puis « Ajouter une action ».', 'Cherchez « Obtenir le contenu de l’URL » et ajoutez cette action.', 'À la place de l’URL, collez l’adresse ci-dessous. Touchez la flèche : Méthode « POST », Corps « JSON ».', 'Ajoutez un champ Texte nommé « key », avec la clé ; puis un champ Texte nommé « url », avec la variable « Entrée du raccourci ».', 'Touchez le nom du raccourci, en haut, puis « Renommer » (« Garder dans Lookout ») ; dans ses détails (i), activez « Afficher dans la feuille de partage » et ne gardez que « URL » et « Pages web Safari » parmi les types.', 'Dans Safari ou une autre app : Partager → Garder dans Lookout. La première fois, iOS demande la permission de joindre votre serveur.'];
    openDialog((close) => [h('h3', {}, 'Un raccourci pour l’iPhone'), h('ol', { class: 'steps' }, STEPS.map((x) => h('li', {}, x))), copyRow('Adresse', url), key ? copyRow('Clé', key) : h('p', {}, 'La clé n’est montrée qu’à sa création : recréez-la si vous ne l’avez plus.'),
      h('p', {}, 'Cette clé ne permet qu’une chose : ajouter une page à votre liste. Retirez-la ici si vous perdez l’appareil.'), h('div', { class: 'actions' }, h('button', { class: 'btn primary', onClick: close }, 'Fermer'))], { cls: 'dialog wide' });
  }
  function keepGroup() {
    if (keep.key === undefined) { keep.key = null; api('/api/keep/key').then((answer) => { keep.key = answer.key; render(); }).catch(() => {}); }
    const note = noteView(keep.note), made = keep.made;
    keep.note = null;
    const bookmark = h('a', { class: 'btn', href: `javascript:location.href='${keepAddress()}?garder='+encodeURIComponent(location.href)+'&titre='+encodeURIComponent(document.title)`, draggable: 'true', title: 'Glissez ce bouton dans la barre de favoris', onClick: (e) => { e.preventDefault(); keep.note = { text: t('Glissez ce bouton dans la barre de favoris de votre navigateur, puis cliquez-le depuis n’importe quelle page.'), ok: true }; render(); } }, icon('bookmark'), 'Garder dans Lookout');
    return group('Garder une page d’ailleurs', [
      line('Ordinateur : bouton à glisser dans les favoris', bookmark),
      line('iPhone et iPad : raccourci de partage', h('button', { class: 'btn', onClick: () => iphoneHelp(made) }, icon('share'), 'Marche à suivre…')),
      line('Clé de partage', keep.key ? h('span', { class: 'sub-line' }, t('créée {0}', fmt.ago(keep.key.createdAt)), keep.key.lastUsedAt ? ` · ${t('utilisée {0}', fmt.ago(keep.key.lastUsedAt))}` : '') : h('span', { class: 'sub-line' }, 'aucune'),
        h('button', { class: 'btn', onClick: async () => { if (keep.key && !await confirmDialog('Remplacer la clé ?', 'Les raccourcis faits avec l’ancienne ne marcheront plus.', 'Remplacer')) return; await changeKey({}, 'Clé créée : elle est dans la marche à suivre, tant que les réglages restent ouverts.'); if (keep.made) iphoneHelp(keep.made); } }, keep.key ? 'Remplacer…' : 'Créer'),
        keep.key && h('button', { class: 'btn', onClick: () => changeKey({ remove: true }, 'Clé retirée.') }, 'Retirer')),
      note && h('div', { class: 'line' }, note),
    ], 'Une page de n’importe quel site entre dans « À lire plus tard », avec son texte quand le site le permet. Vous pouvez aussi coller son adresse dans la liste même. Sur Android, Lookout installé sur l’écran d’accueil figure parmi les apps de partage.');
  }

  // --- Assistant (MCP) : Claude ou un autre assistant lit le tableau de bord (voir lib/mcp.js) ---
  const mcp = { key: undefined, made: null, note: null };
  async function changeMcpKey(body, done) {
    try { const answer = await api('/api/mcp/key', { method: 'POST', body }); mcp.key = answer.key; mcp.made = answer.made ?? null; mcp.note = { text: t(done), ok: true }; } catch (error) { mcp.note = { text: error.message, ok: false }; }
    render();
  }
  function mcpHelp(key) {
    // Derrière le mot de passe global, l'en-tête Authorization lui revient : la clé passe par un autre.
    const url = `${keepAddress()}mcp`, secret = key ?? t('VOTRE-CLÉ'), gate = behindPassword(), header = gate ? `X-Lookout-Key: ${secret}` : `Authorization: Bearer ${secret}`;
    const command = `claude mcp add --transport http lookout ${url} --header "${header}"${gate ? ' --header "Authorization: Basic …"' : ''}`;
    openDialog((close) => [h('h3', {}, 'Brancher un assistant'),
      h('p', {}, 'Claude Code : collez cette commande dans un terminal.'), copyRow('Commande', command),
      h('p', {}, 'Claude Desktop, Cursor, VS Code et les autres : ajoutez un serveur MCP de type HTTP (« Streamable HTTP ») à cette adresse, avec cet en-tête.'),
      copyRow('Adresse', url), copyRow('En-tête', header),
      gate ? h('p', {}, 'Lookout est protégé par un mot de passe global : l’assistant doit aussi l’envoyer, dans l’en-tête « Authorization: Basic ». Un assistant qui ne permet pas d’ajouter des en-têtes ne pourra pas s’y brancher.')
        : [h('p', {}, 'Un assistant qui ne permet pas d’ajouter un en-tête (un connecteur personnalisé de Claude, par exemple) : donnez-lui plutôt l’adresse qui contient la clé. Elle peut alors paraître dans le journal d’un proxy. Un assistant qui se branche depuis Internet a besoin que Lookout y soit joignable, en HTTPS.'),
          copyRow('Adresse avec la clé', `${url}/${secret}`)],
      !key && h('p', {}, 'La clé n’est montrée qu’à sa création : recréez-la si vous ne l’avez plus.'),
      h('p', {}, 'L’assistant lit tout ce que votre tableau de bord montre, y compris les expéditeurs et les sujets de vos courriels non lus, et ce qu’il lit part chez son fournisseur. Il peut ajouter à vos listes, à votre agenda et à « À lire plus tard », rien d’autre : ni vos réglages, ni vos mots de passe, ni vos clés. Retirez la clé pour lui couper l’accès.'),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onClick: close }, 'Fermer'))].flat().filter(Boolean), { cls: 'dialog wide' });
  }
  function mcpGroup() {
    if (mcp.key === undefined) { mcp.key = null; api('/api/mcp/key').then((answer) => { mcp.key = answer.key; render(); }).catch(() => {}); }
    const note = noteView(mcp.note), made = mcp.made;
    mcp.note = null;
    return group('Assistant (MCP)', [
      line('Clé MCP', mcp.key ? h('span', { class: 'sub-line' }, t('créée {0}', fmt.ago(mcp.key.createdAt)), mcp.key.lastUsedAt ? ` · ${t('utilisée {0}', fmt.ago(mcp.key.lastUsedAt))}` : '') : h('span', { class: 'sub-line' }, 'aucune'),
        h('button', { class: 'btn', onClick: async () => { if (mcp.key && !await confirmDialog('Remplacer la clé ?', 'Les assistants branchés avec l’ancienne n’auront plus accès.', 'Remplacer')) return; await changeMcpKey({}, 'Clé créée : elle est dans la marche à suivre, tant que les réglages restent ouverts.'); if (mcp.made) mcpHelp(mcp.made); } }, mcp.key ? 'Remplacer…' : 'Créer'),
        mcp.key && h('button', { class: 'btn', onClick: () => changeMcpKey({ remove: true }, 'Clé retirée.') }, 'Retirer')),
      line('Brancher Claude ou un autre assistant', h('button', { class: 'btn', onClick: () => mcpHelp(made) }, icon('link'), 'Marche à suivre…')),
      note && h('div', { class: 'line' }, note),
    ], 'Par le protocole MCP, Claude ou un autre assistant lit votre tableau de bord (nouvelles, météo, agenda, listes) pour vous répondre, et peut ajouter à vos listes, à votre agenda ou à « À lire plus tard ». Chaque profil a sa propre clé.');
  }

  // --- Widget de l'iPhone : sa clé, qui ne fait que lire /widget, et le script de Scriptable déjà rempli ---
  const gadget = { key: undefined, made: null, note: null };
  async function changeWidgetKey(body, done) {
    try { const answer = await api('/api/widget/key', { method: 'POST', body }); gadget.key = answer.key; gadget.made = answer.made ?? null; gadget.note = { text: t(done), ok: true }; } catch (error) { gadget.note = { text: error.message, ok: false }; }
    render();
  }
  async function widgetHelp(key) {
    const address = keepAddress().replace(/\/$/, '');
    let script;
    try {
      const response = await fetch('scriptable.txt');
      if (!response.ok) throw new Error();
      // Une fonction de remplacement : un « $ » dans une valeur n'y a pas de sens particulier.
      script = (await response.text()).replace(/^const ADRESSE = .*$/m, () => `const ADRESSE = ${JSON.stringify(address)};`);
      if (key) script = script.replace(/^const CLE = .*$/m, () => `const CLE = ${JSON.stringify(key)};`);
    } catch { gadget.note = { text: t('Le script n’a pas pu être chargé. Réessayez.'), ok: false }; return render(); }
    const copy = h('button', { class: 'btn', type: 'button', 'data-act': 'copy-script', onClick: async () => { await copyText(script); copy.replaceChildren(icon('check'), document.createTextNode(` ${t('Copié')}`)); } }, icon('copy'), 'Copier le script');
    openDialog((close) => [h('h3', {}, 'Un widget pour l’iPhone'),
      h('ol', { class: 'steps' }, ['Installez l’app gratuite Scriptable sur l’iPhone.', 'Ouvrez cette page sur l’iPhone et copiez le script : l’adresse et la clé y sont déjà.', 'Dans Scriptable, touchez « + », collez le script et donnez-lui un nom.', 'Sur l’écran d’accueil, ajoutez un widget Scriptable, puis choisissez ce script dans ses réglages.',
        'Pour un autre widget, écrivez l’un de ces mots dans le champ « Parameter » de ses réglages : resume, titres, agenda, meteo, trajets, match, balado, annee.',
        'Les titres viennent de L’essentiel. Pour ceux d’une page ou d’une section, ajoutez son nom : « titres Actualités ».',
        'Le même script sert aussi à l’écran verrouillé : ajoutez-y un widget Scriptable, en rectangle, en ligne ou en rond.'].map((x) => h('li', {}, x))),
      copyRow('Adresse', address), key ? copyRow('Clé', key) : h('p', {}, 'La clé n’est montrée qu’à sa création : recréez-la si vous ne l’avez plus. En attendant, le script copié n’a pas de clé.'),
      behindPassword() && h('p', {}, 'Lookout est protégé par un mot de passe global : écrivez-le aussi dans le script, à la ligne PORTAIL.'),
      h('p', {}, 'L’iPhone doit pouvoir joindre cette adresse. La clé ne permet que de lire quelques titres, la météo et le prochain rendez-vous. Retirez-la ici si vous perdez l’appareil.'),
      h('div', { class: 'actions' }, copy, h('button', { class: 'btn primary', onClick: close }, 'Fermer'))].filter(Boolean), { cls: 'dialog wide' });
  }
  function widgetGroup() {
    if (gadget.key === undefined) { gadget.key = null; api('/api/widget/key').then((answer) => { gadget.key = answer.key; render(); }).catch(() => {}); }
    const note = noteView(gadget.note), made = gadget.made;
    gadget.note = null;
    return group('Widget pour l’iPhone', [
      line('Clé du widget', gadget.key ? h('span', { class: 'sub-line' }, t('créée {0}', fmt.ago(gadget.key.createdAt)), gadget.key.lastUsedAt ? ` · ${t('utilisée {0}', fmt.ago(gadget.key.lastUsedAt))}` : '') : h('span', { class: 'sub-line' }, 'aucune'),
        h('button', { class: 'btn', onClick: async () => { if (gadget.key && !await confirmDialog('Remplacer la clé ?', 'Les widgets faits avec l’ancienne ne marcheront plus.', 'Remplacer')) return; await changeWidgetKey({}, 'Clé créée : elle est dans la marche à suivre, tant que les réglages restent ouverts.'); if (gadget.made) widgetHelp(gadget.made); } }, gadget.key ? 'Remplacer…' : 'Créer'),
        gadget.key && h('button', { class: 'btn', onClick: () => changeWidgetKey({ remove: true }, 'Clé retirée.') }, 'Retirer')),
      line('Script pour l’app Scriptable', h('button', { class: 'btn', onClick: () => widgetHelp(made) }, icon('link'), 'Marche à suivre…')),
      note && h('div', { class: 'line' }, note),
    ], 'Les titres, la météo et le prochain rendez-vous sur l’écran d’accueil de l’iPhone. Cette clé ne fait que lire ; elle est distincte de celle d’un assistant.');
  }

  // --- Règles automatiques (voir lib/rules.js) ---
  function rulesGroup() {
    const list = config().general.rules, feeds = config().sections.filter(articleSection);
    const where = [['', t('Tous mes fils')], ...feeds.map((x) => [x.id, raw(t(x.title))])];
    const check = (r, key, label) => h('label', { class: 'check-line' }, h('input', { type: 'checkbox', checked: r[key], onChange: (e) => { r[key] = e.target.checked; commit(); if (key === 'keep') render(); } }), h('span', {}, label));
    return group('Règles automatiques', [
      list.map((r) => h('div', { class: 'item top tall rule' },
        toggle(r, 'enabled', { label: t('Activer la règle {0}', r.words || '…') }),
        h('div', { class: 'fields' },
          text(r, 'words', { placeholder: 'Mots ou expressions, séparés par des virgules', label: 'Mots de la règle' }),
          h('div', { class: 'sub-line' }, h('span', { class: 'lbl' }, 'Dans'), select(r, 'section', where, { label: 'Fils où la règle s’applique' })),
          h('div', { class: 'sub-line rule-actions' }, check(r, 'keep', 'Garder pour plus tard'), check(r, 'read', 'Marquer comme lu'), check(r, 'notify', 'Me prévenir')),
          r.keep && h('div', { class: 'sub-line' }, text(r, 'label', { placeholder: 'Étiquette dans « À lire plus tard » (facultatif)', label: 'Étiquette', max: 30 }))),
        rowControls(list, r))),
      h('div', { class: 'line wrap' }, h('button', { class: 'btn', disabled: full(list, LIMITS.rules), onClick: () => { list.push(articleRule()); commit(); render(); } }, icon('plus'), 'Ajouter une règle'), fullNote(list, LIMITS.rules)),
    ], 'Quand un article qui arrive dans vos fils contient un des mots, Lookout le garde dans « À lire plus tard » (avec l’étiquette choisie), le marque comme lu, ou vous prévient, même quand Lookout est fermé. Une règle ne prend que les articles reçus après sa création, chacun une seule fois. Pour masquer des articles, utilisez « Masquer partout » ci-dessus ou les filtres d’une section.');
  }

  // --- Pages suivies (voir lib/pages.js) ---
  function watchEditor(s) {
    const list = s.watch.pages;
    return group('Pages', [
      list.map((x) => h('div', { class: 'item top tall' },
        toggle(x, 'enabled', { label: t('Activer {0}', x.name || x.url), rerender: true }),
        h('div', { class: 'fields' },
          text(x, 'name', { placeholder: 'Nom (ex. Billets du concert)', label: 'Nom de la page' }),
          address(x, 'url', 'https://exemple.com/page', 'Adresse de la page'),
          h('input', { class: 'sub mono', value: x.part, placeholder: 'Partie de la page (facultatif) : #prix, .annonces, main', 'aria-label': 'Partie de la page', autocapitalize: 'off', spellcheck: 'false', onInput: (e) => { x.part = e.target.value.trim(); commit(); } }),
          h('input', { class: 'sub', value: x.words, placeholder: 'Seulement si ces mots paraissent (facultatif) : en stock, disponible', 'aria-label': 'Mots qui doivent paraître', autocapitalize: 'off', onInput: (e) => { x.words = e.target.value; commit(); } }),
          h('label', { class: 'sub-line check-line' }, h('input', { type: 'checkbox', checked: x.notify, onChange: (e) => { x.notify = e.target.checked; commit(); } }), h('span', {}, 'Me prévenir quand elle change'))),
        statusDot(s, x.id, x.enabled), rowControls(list, x))),
      h('div', { class: 'line wrap' }, h('button', { class: 'btn', disabled: full(list, LIMITS.pages), onClick: () => { list.push(watchedPage()); commit(); render(); } }, icon('plus'), 'Ajouter une page'), fullNote(list, LIMITS.pages)),
    ], 'Lookout relit chaque page à l’intervalle de la section et compare son texte à celui de la fois précédente : les lignes apparues ou disparues sont montrées sur la carte, et annoncées si vous le voulez. La partie de la page se désigne comme en CSS, par une balise, un identifiant (#) ou une classe (.) : elle évite qu’une heure ou une publicité qui changent à chaque visite passent pour un changement. Pour suivre les nouveaux articles d’une page sans fil, ajoutez plutôt son adresse à une section de fils.');
  }

  // --- Recherche web ---
  /** Moteur et raccourcis du profil : ils servent à la fenêtre de recherche (touche « / ») et aux cartes « Recherche web ». */
  function searchGroup({ withToggle = true } = {}) {
    const g = config().general, list = g.bangs, engine = searchEngine(g);
    const known = BANGS.map(([bang, name]) => `!${bang} ${t(name)}`).join(', ');
    return group('Recherche web', [
      withToggle && line('Chercher aussi sur le web dans la fenêtre de recherche', toggle(g, 'webSearch', { label: 'Recherche web dans la fenêtre de recherche' })),
      line('Moteur de recherche', select(g, 'searchEngine', SEARCH_ENGINES.map(([id, name]) => [id, name]), { rerender: true, label: 'Moteur de recherche' })),
      g.searchEngine === 'custom' && h('div', { class: 'item' }, h('div', { class: 'fields' }, address(g, 'searchURL', 'https://searxng.maison.lan/search?q=%s', 'Adresse du moteur de recherche'),
        h('small', { class: 'sub-line' }, raw(t('En ce moment : {0}', engine.name))))),
      h('div', { class: 'line' }, h('span', { class: 'lbl grow' }, 'Vos raccourcis')),
      list.map((x) => h('div', { class: 'item top' },
        h('div', { class: 'fields' },
          h('input', { class: 'field bare mono', value: x.bang, placeholder: t('Raccourci, sans « ! » (ex. imdb)'), 'aria-label': 'Raccourci', maxlength: '30', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
            onInput: (e) => { x.bang = e.target.value.replace(/^!+/, '').replace(/\s+/g, '').toLowerCase(); commit(); } }),
          h('input', { class: 'sub', value: x.name, placeholder: t('Nom (ex. IMDb)'), 'aria-label': 'Nom du raccourci', maxlength: '80', onInput: (e) => { x.name = e.target.value; commit(); } }),
          address(x, 'url', 'https://www.imdb.com/find/?q=%s', 'Adresse de recherche du raccourci')),
        rowControls(list, x))),
      h('div', { class: 'line wrap' }, h('button', { class: 'btn', disabled: full(list, LIMITS.bangs), onClick: () => { list.push(searchBang()); commit(); render(); } }, icon('plus'), 'Ajouter un raccourci'), fullNote(list, LIMITS.bangs)),
    ], t('Entrée lance la recherche avec le moteur choisi. Un mot précédé de « ! » cherche ailleurs : « !yt chats » sur YouTube, « !w Québec » dans Wikipédia. Raccourcis connus : {0}. Les vôtres passent devant ; dans leur adresse, « %s » est remplacé par les mots cherchés. Un raccourci inconnu part chez DuckDuckGo, qui en connaît des milliers (!imdb, !amazon…). Avec SearXNG, l’adresse de votre instance suffit.', known));
  }
  function searchEditor(s) {
    return [group('Boîte de recherche', [
      line('Placer le curseur dans la boîte à l’ouverture', toggle(s.search, 'focus', { label: 'Placer le curseur dans la boîte à l’ouverture' })),
    ], 'Sur un ordinateur seulement. Les raccourcis à une seule touche restent actifs ailleurs sur la page.'), searchGroup({ withToggle: false })];
  }

  // --- Wikipédia du jour ---
  function wikiEditor(s) {
    const o = s.wiki;
    return group('Wikipédia', [
      line('Langue de Wikipédia', select(o, 'lang', WIKI_LANGS.map(([id, name]) => [id, raw(name)]), { label: 'Langue de Wikipédia' })),
      line('Image du jour', toggle(o, 'showImage', { label: 'Image du jour' })),
      line('Article du jour', toggle(o, 'showFeatured', { label: 'Article du jour' })),
      line('Événements de pareille date', toggle(o, 'showEvents', { label: 'Événements de pareille date' })),
      line('Les plus lus hier', toggle(o, 'showRead', { label: 'Les plus lus hier' })),
      line('Dans l’actualité', toggle(o, 'showNews', { label: 'Dans l’actualité' })),
    ], 'Ce que Wikipédia met en avant sur sa page d’accueil, renouvelé chaque jour peu après minuit. L’article du jour n’existe qu’en anglais et en allemand ; les plus lus sont ceux de la veille, tels quels, sans tri. Les textes et les images restent sur Wikipédia et Wikimedia Commons, sous leurs licences.');
  }

  // --- Transport en commun (voir lib/transit.js) ---
  /** Une ligne et sa direction, aux couleurs de la société. */
  const routeChip = (l) => h('span', { class: 'transit-chip' }, h('span', { class: `transit-route${l.color ? ' colored' : ''}`, style: l.color ? { '--route': `#${l.color}`, '--route-text': `#${l.text || 'FFFFFF'}` } : null }, raw(l.route || l.name)), l.headsign && raw(` ${l.headsign}`));
  /** Fenêtre de choix : cherche un arrêt dans l'horaire de la société, et ajoute ou retire ceux qu'on touche. */
  function stopPicker(s) {
    const list = s.transit.stops;
    openDialog((close) => {
      const results = h('div', { class: 'pick-list', style: { minHeight: '180px' } }), note = h('p', { class: 'a-meta', 'aria-live': 'polite' });
      const query = h('input', { class: 'field', type: 'search', placeholder: 'Nom de l’arrêt, rues, ou numéro affiché à l’arrêt', 'aria-label': 'Chercher un arrêt', autocomplete: 'off', autofocus: true });
      let timer = null, latest = 0;
      const has = (id) => list.some((x) => x.stop === id);
      const search = async () => {
        const turn = ++latest, words = query.value.trim();
        clearTimeout(timer);
        if (!query.isConnected && turn > 1) return;   // fenêtre fermée
        note.textContent = words ? t('Recherche…') : '';
        try {
          await app.saveNow();   // le serveur doit savoir de quelle société il s'agit
          const found = await api(`/api/transit/stops?section=${encodeURIComponent(s.id)}&q=${encodeURIComponent(words)}`);
          if (turn !== latest) return;
          if (found.state === 'preparing') { results.replaceChildren(); note.textContent = t('Lookout télécharge et prépare l’horaire de la société. La première fois, cela peut prendre une minute ou deux…'); timer = setTimeout(search, 4000); return; }
          if (found.state === 'failed') { results.replaceChildren(); note.textContent = found.error; return; }
          if (!words) { results.replaceChildren(); note.textContent = t('Horaire de {0} prêt. Tapez le nom d’une rue, d’une station ou le numéro affiché à l’arrêt.', found.agency || t('la société')); return; }
          const draw = () => refill(results, found.stops.map((x) => h('button', { class: 'pick', type: 'button', role: 'checkbox', 'aria-checked': String(has(x.id)), onClick: () => {
            const at = list.findIndex((y) => y.stop === x.id);
            if (at < 0 && full(list, LIMITS.stops)) { note.textContent = t('C’est le maximum : {0}.', LIMITS.stops); return; }
            if (at >= 0) list.splice(at, 1); else list.push(transitStop(x.id, x.name, x.code));
            commit(); draw();
          } }, icon(has(x.id) ? 'check-on' : 'check-off'),
          h('span', {}, document.createTextNode(x.name), h('small', { class: 'transit-found' }, [x.station ? t('station') : x.code && t('arrêt {0}', x.code), ...x.lines.map(routeChip), x.more > 0 && t('et {0} autres', x.more)].filter(Boolean))))));
          draw();
          note.textContent = found.stops.length ? (found.more ? t('Les 25 premiers arrêts. Précisez la recherche pour en voir d’autres.') : '') : t('Aucun arrêt ne correspond.');
        } catch (error) { if (turn === latest) { results.replaceChildren(); note.textContent = error.message; } }
      };
      query.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 350); });
      search();
      return [h('h3', {}, 'Choisir des arrêts'), query, note, results, h('div', { class: 'actions' }, h('button', { class: 'btn primary', onClick: () => { clearTimeout(timer); close(); render(); } }, 'Terminé'))];
    }, { cls: 'dialog wide', onClose: () => render() });
  }
  function transitEditor(s) {
    const o = s.transit, list = o.stops, source = transitSource(o), needsKey = transitNeedsKey(source);
    const agency = h('select', { class: 'field', 'aria-label': 'Société de transport', onChange: (e) => {
      o.agency = TRANSIT_AGENCIES[e.target.selectedIndex][0];
      o.realtimeKey = '';   // la clé d'une société ne sert pas chez une autre
      commit(); render();
    } }, TRANSIT_AGENCIES.map(([id, name]) => h('option', { selected: o.agency === id }, name)));
    const known = (x) => app.state.data.get(s.id)?.transit?.stops?.find((y) => y.id === x.id);
    return [group('Société de transport', [
      line('Société', agency),
      o.agency === 'custom' && h('div', { class: 'item' }, h('div', { class: 'fields transit-urls' },
        h('label', { class: 'sub-line' }, h('span', { class: 'lbl' }, 'Horaire GTFS'), address(o, 'gtfsURL', 'https://exemple.org/gtfs.zip', 'Adresse de l’horaire GTFS (archive .zip)')),
        h('label', { class: 'sub-line' }, h('span', { class: 'lbl' }, 'Temps réel'), address(o, 'realtimeURL', 'https://exemple.org/gtfs-rt/tripupdates', 'Adresse du temps réel (GTFS-realtime, facultatif)')),
        h('label', { class: 'sub-line' }, h('span', { class: 'lbl' }, 'En-tête de la clé'), h('input', { class: 'sub mono', value: o.realtimeHeader, placeholder: 'x-api-key', 'aria-label': 'En-tête qui porte la clé', autocapitalize: 'off', spellcheck: 'false', maxlength: '100',
          onInput: (e) => { o.realtimeHeader = e.target.value.trim(); commit(); }, onChange: () => render() })),
        h('small', { class: 'sub-line', 'data-presence': '' }, 'Le temps réel et son en-tête sont facultatifs. Si la clé va dans l’adresse plutôt que dans un en-tête, écrivez {key} à sa place dans l’adresse.'))),
      needsKey && line('Clé du temps réel', secret(o, 'realtimeKey', { placeholder: 'Clé d’API (facultatif)', label: 'Clé du temps réel' })),
      h('div', { class: 'line' }, h('small', {}, !source.realtime ? (o.agency === 'custom' ? 'Sans adresse de temps réel, la carte montre l’horaire prévu.' : 'Cette société ne publie pas de temps réel ouvert : la carte montre l’horaire prévu.')
        : !needsKey ? 'Temps réel compris, sans clé.' : [t(source.keys ? 'Sans clé, la carte montre l’horaire prévu ; avec la clé (gratuite), les retards et les annulations en temps réel.' : 'Sans clé, la carte montre l’horaire prévu ; avec la clé, les retards et les annulations en temps réel.'),
          source.keys && [' ', h('a', { href: source.keys, target: '_blank', rel: 'noopener noreferrer' }, 'Obtenir une clé')]])),
      line('Regarder jusqu’à', select(o, 'minutes', TRANSIT_MINUTES.map((m) => [m, t('{0} min', m)]), { label: 'Regarder jusqu’à' })),
    ], 'Lookout télécharge l’horaire que la société publie en données ouvertes (une archive GTFS), le revérifie chaque jour, et calcule lui-même les prochains passages. Quand elle publie aussi ses prédictions (GTFS-realtime), elles corrigent l’horaire : retards, annulations. Pour une autre société, cherchez « GTFS » sur son site de données ouvertes.'),
    group('Arrêts', [
      list.map((x) => h('div', { class: 'item top tall' },
        toggle(x, 'enabled', { label: t('Activer {0}', x.name || x.stop) }),
        h('div', { class: 'fields' },
          text(x, 'name', { placeholder: known(x)?.name || 'Nom affiché', label: 'Nom de l’arrêt' }),
          h('input', { class: 'sub', value: x.routes, placeholder: t('Lignes à garder (facultatif) : 24, 51'), 'aria-label': 'Lignes à garder', autocapitalize: 'off', spellcheck: 'false', maxlength: '120', onInput: (e) => { x.routes = e.target.value; commit(); } }),
          h('small', { class: 'sub-line' }, raw(x.code ? t('Arrêt {0}', x.code) : t('Identifiant {0}', x.stop)))),
        rowControls(list, x))),
      h('div', { class: 'line wrap' }, h('button', { class: 'btn', disabled: full(list, LIMITS.stops), onClick: () => stopPicker(s) }, icon('search'), 'Choisir des arrêts…'), fullNote(list, LIMITS.stops)),
    ], 'Un arrêt d’autobus ne sert souvent qu’une direction : choisissez celui du côté de la rue où vous montez. Une station de métro réunit tous ses quais. « Lignes à garder » vide : toutes les lignes qui y passent.')];
  }

  return { whenRows, whenNote, topEditor, topNotices, gasEditor, mediaEditor, photosEditor, metricsEditor, showsGroup, placesGroup, keepGroup, mcpGroup, widgetGroup, rulesGroup, watchEditor, wikiEditor, searchGroup, searchEditor, transitEditor, chips };
}
