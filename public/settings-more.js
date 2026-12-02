// Réglages des sections L'essentiel, Essence, Médias, Souvenirs et Mesures ; séries suivies, affichage conditionnel, pages gardées
// d'ailleurs. `kit` : les contrôles de la fenêtre des réglages (voir settings.js).
import { h, raw, icon, fmt, t, api, openMenu, openDialog, confirmDialog, refill, copyText } from './ui.js';
import { TOP_HOURS, GAS_TYPES, GAS_RADIUS, MEDIA_SERVICES, mediaService, PHOTO_SECONDS, METRIC_SOURCES, METRIC_UNITS, metricSource, metricItem, metricState, metricText, followedShow, TELLING_KINDS, LIMITS, uuid } from './shared.js';

// Mesures prêtes à l'emploi, par sorte de source.
const READY = {
  prometheus: [['Serveur (node_exporter)'],
    ['Processeur', { query: '100 - avg(rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100', unit: '%', display: 'curve', warn: 75, alert: 90 }],
    ['Mémoire', { query: '(1 - node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes) * 100', unit: '%', display: 'gauge', decimals: 0, warn: 80, alert: 92 }],
    ['Disque', { query: '100 - node_filesystem_avail_bytes{mountpoint="/"} / node_filesystem_size_bytes{mountpoint="/"} * 100', unit: '%', display: 'gauge', decimals: 0, warn: 80, alert: 90 }],
    ['Charge', { query: 'node_load5', decimals: 2 }],
    ['En marche depuis', { query: 'time() - node_boot_time_seconds', unit: 'durée' }],
    ['Réseau reçu', { query: 'sum(rate(node_network_receive_bytes_total{device!~"lo|veth.*|br-.*|docker.*"}[5m]))', unit: 'octets/s', display: 'curve' }],
    ['Réseau envoyé', { query: 'sum(rate(node_network_transmit_bytes_total{device!~"lo|veth.*|br-.*|docker.*"}[5m]))', unit: 'octets/s', display: 'curve' }],
    ['Température', { query: 'max(node_hwmon_temp_celsius)', unit: '°C', decimals: 0, warn: 75, alert: 90 }],
    ['Conteneurs (cAdvisor)'],
    ['Conteneurs les plus actifs', { query: 'topk(5, sum by (name) (rate(container_cpu_usage_seconds_total{name!=""}[5m])) * 100)', unit: '%' }],
    ['Mémoire des conteneurs', { query: 'topk(5, sum by (name) (container_memory_working_set_bytes{name!=""}))', unit: 'octets' }],
    ['Prometheus'],
    ['Cibles en panne', { query: 'count(up == 0) or vector(0)', decimals: 0, alert: 1 }]],
  pihole: [['Requêtes bloquées', { query: 'percent', unit: '%', display: 'gauge' }], ['Requêtes du jour', { query: 'queries', decimals: 0 }], ['Bloquées du jour', { query: 'blocked', decimals: 0 }], ['Appareils actifs', { query: 'clients', decimals: 0 }], ['Domaines bloqués', { query: 'domains', decimals: 0 }]],
  portainer: [['Conteneurs en marche', { query: 'running', decimals: 0 }], ['Conteneurs arrêtés', { query: 'stopped', decimals: 0 }], ['Conteneurs en difficulté', { query: 'unhealthy', decimals: 0, alert: 1 }]],
  json: [],
};
const KEYS = { sonarr: 'Clé d’API (Sonarr : Settings → General)', radarr: 'Clé d’API (Radarr : Settings → General)', emby: 'Clé d’API (Emby : Réglages → Clés d’API)', jellyfin: 'Clé d’API (Jellyfin : Tableau de bord → Clés d’API)', seerr: 'Clé d’API (Seerr : Paramètres → Général)' };
const SOURCE_KEYS = { prometheus: 'Jeton, ou nom:motdepasse (facultatif)', pihole: 'Mot de passe, ou mot de passe d’application', portainer: 'Jeton d’accès (Portainer : My account → Access tokens)', json: 'Jeton, ou nom:motdepasse (facultatif)' };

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
    mail: 'un message non lu', notes: 'un élément à faire', metrics: 'une mesure qui passe un seuil', media: 'une sortie aujourd’hui, ou une demande à approuver', photos: 'une photo à montrer', top: 'une nouvelle non lue', gas: 'un prix sous votre seuil, ou en baisse d’au moins deux cents' };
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
    ], 'Sonarr et Radarr donnent ce qui arrive ; Emby et Jellyfin, ce qui vient d’être ajouté ; Seerr, les demandes. C’est le serveur de Lookout qui les interroge, en lecture seule : une adresse du réseau local convient. Une clé enregistrée reste sur le serveur, n’est plus affichée, et ne sert qu’à cette adresse.'),
    group('Affichage', [
      line('À venir (Sonarr, Radarr)', toggle(o, 'showUpcoming', { label: 'À venir', rerender: true })),
      o.showUpcoming && line('Période', select(o, 'days', [[1, '1 jour'], [3, '3 jours'], [7, '7 jours'], [14, '14 jours'], [30, '30 jours']], { label: 'Période' })),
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
  const sourceOf = (s, item) => s.metrics.sources.find((x) => x.id === item.source);
  const sourceName = (x) => (x ? x.name || typeName(METRIC_SOURCES, x.type) : '—');
  const queryName = (source, item) => (source?.type === 'pihole' || source?.type === 'portainer' ? t(READY[source.type].find(([, v]) => v?.query === item.query)?.[0] ?? '') || item.query.replace(/^container:/i, '') : item.query);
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
        const query = type === 'pihole' ? pick('query', [...READY.pihole.map(([name, v]) => [v.query, name]), ...(READY.pihole.some(([, v]) => v.query === item.query) ? [] : [[item.query, item.query || '—']])], 'Mesure')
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
    const ideas = (source) => [...READY[source.type].map(([name, values]) => (values ? { label: name, disabled: list.some((x) => x.source === source.id && x.query === values.query), action: () => add(source, name, values) } : { heading: name })), ...(READY[source.type].length ? ['-'] : []),
      { label: source.type === 'portainer' ? 'Un conteneur…' : source.type === 'json' ? 'Une valeur…' : 'Autre mesure…', icon: icon('edit'), action: () => metricDialog(s, add(source, '', source.type === 'portainer' ? { query: 'running', decimals: 0 } : {})) }];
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
      h('div', { class: 'line wrap' }, sources.map((x) => h('button', { class: 'btn', disabled: full(list, LIMITS.metrics), 'aria-haspopup': 'menu', onClick: (e) => openMenu(e.currentTarget, ideas(x)) }, icon('plus'), raw(sourceName(x)))), fullNote(list, LIMITS.metrics)),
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
  function iphoneHelp(key) {
    const url = `${keepAddress()}api/keep`, STEPS = ['Ouvrez l’app Raccourcis, touchez « + », puis « Ajouter une action ».', 'Cherchez « Obtenir le contenu de l’URL » et ajoutez cette action.', 'À la place de l’URL, collez l’adresse ci-dessous. Touchez la flèche : Méthode « POST », Corps « JSON ».', 'Ajoutez un champ Texte nommé « key », avec la clé ; puis un champ Texte nommé « url », avec la variable « Entrée du raccourci ».', 'Touchez le nom du raccourci, en haut, puis « Renommer » (« Garder dans Lookout ») ; dans ses détails (i), activez « Afficher dans la feuille de partage » et ne gardez que « URL » et « Pages web Safari » parmi les types.', 'Dans Safari ou une autre app : Partager → Garder dans Lookout. La première fois, iOS demande la permission de joindre votre serveur.'];
    const row = (label, value) => h('div', { class: 'form-row' }, h('span', {}, label), h('div', { class: 'copy-row' }, h('code', {}, raw(value)), h('button', { class: 'btn small', type: 'button', onClick: async (e) => { const button = e.currentTarget; await copyText(value); button.replaceChildren(icon('check'), document.createTextNode(` ${t('Copié')}`)); } }, icon('copy'), 'Copier')));
    openDialog((close) => [h('h3', {}, 'Un raccourci pour l’iPhone'), h('ol', { class: 'steps' }, STEPS.map((x) => h('li', {}, x))), row('Adresse', url), key ? row('Clé', key) : h('p', {}, 'La clé n’est montrée qu’à sa création : recréez-la si vous ne l’avez plus.'),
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

  return { whenRows, whenNote, topEditor, topNotices, gasEditor, mediaEditor, photosEditor, metricsEditor, showsGroup, placesGroup, keepGroup, chips };
}
