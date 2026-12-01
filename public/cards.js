// Contenu des cartes : articles, météo, pointages, trajets.
import { h, raw, icon, sfIcon, fmt, t, tn, openMenu, copyText } from './ui.js';
import { keywords, youtubeVideoID, WMO_LABELS, present } from './shared.js';

// --- Articles (RSS et API JSON) ---

/** L'article contient-il un mot à mettre en évidence (réglages de la section ou réglages généraux) ? */
function highlighted(article, section, general) {
  const words = [...keywords(section.feed.highlightKeywords), ...keywords(general.highlightKeywords)];
  if (!words.length) return false;
  const haystack = `${article.title} ${article.summary}`.toLowerCase();
  return words.some((k) => haystack.includes(k));
}

/**
 * Une rangée : le titre est un lien, agrandi à toute la rangée (voir .row-link dans app.css). Les boutons et les autres
 * sources sont à côté de ce lien, jamais dedans : chacun se vise à la souris, au doigt, au clavier ou au lecteur d'écran.
 */
function articleRow(article, style, section, ctx) {
  const o = section.feed;
  const saved = ctx.isSaved(article);
  /** Nom d'un bouton pour un lecteur d'écran : ce qu'il fait, et à quel article. */
  const named = (label) => raw(t('{0} : {1}', t(label), article.title));
  // Bouton « À lire plus tard » : visible au survol à la souris, toujours visible au doigt et une fois l'article gardé.
  const keepLabel = saved ? 'Retirer de « À lire plus tard »' : 'À lire plus tard';
  const keep = ctx.canSave && article.link && h('button', { class: `row-save${saved ? ' on' : ''}`, type: 'button', 'data-act': 'save', 'aria-pressed': String(saved),
    title: keepLabel, 'aria-label': named('À lire plus tard'), onClick: () => ctx.toggleSaved(article, section) }, sfIcon('bookmark.fill'));
  // Bouton « Lire ici » : ouvre le texte de l'article dans le lecteur intégré (pas pour les vidéos).
  const canRead = ctx.readArticle && article.link && !youtubeVideoID(article.link);
  const readHere = () => { ctx.setRead([article.id], true); ctx.readArticle(article, section); };
  const reader = canRead && h('button', { class: 'row-save row-read', type: 'button', 'data-act': 'read', title: 'Lire ici', 'aria-label': named('Lire ici'), onClick: readHere }, icon('reader'));
  const read = ctx.isRead(article), fresh = ctx.isNew(article);
  const pill = fresh && h('span', { class: 'new-pill' }, 'Nouveau');
  const showSource = o.showSource && section.kind === 'feed' && o.sources.filter((s) => s.enabled).length > 1;
  const meta = [showSource && article.source, o.showTime && article.date && fmt.ago(article.date)].filter(Boolean).join(' · ');
  // Nouvelle que d'autres sections de la page auraient affichée aussi (doublons écartés) : on dit lesquelles.
  const also = ctx.alsoIn?.(article, section) ?? [];
  const alsoNote = also.length > 0 && h('span', { class: 'a-also', title: t('Cette nouvelle figure aussi dans : {0}', also.join(', ')) }, `${meta ? ' · ' : ''}${t('aussi dans {0}', also.join(', '))}`);
  // Même sujet couvert par d'autres sources : leurs noms, chacun ouvrant son article.
  const related = ctx.related?.(article, section) ?? [];
  const relatedNote = related.length > 0 && h('span', { class: 'a-also' }, `${meta ? ' · ' : ''}${t('aussi :')} `, related.map((r, i) => [i > 0 && ', ',
    h('a', { class: 'a-related', href: r.link, target: '_blank', rel: 'noopener noreferrer', title: raw(r.title) }, raw(r.source))]));
  // Boutons de la ligne. À la souris, ils apparaissent au survol ; au doigt, ils sont toujours là, à côté de la source, et
  // jamais par-dessus le titre. Avec « Titres seulement », la place manque : un seul bouton ouvre le menu des actions.
  const menu = (anchor) => openMenu(anchor, [
    canRead && { label: 'Lire ici', icon: icon('reader'), action: readHere },
    article.link && { label: 'Ouvrir', icon: icon('open'), action: () => { window.open(article.link, '_blank', 'noopener'); ctx.setRead([article.id], true); } },
    article.link && { label: 'Copier le lien', icon: icon('link'), action: () => copyText(article.link) },
    keep && { label: keepLabel, icon: sfIcon('bookmark.fill'), action: () => ctx.toggleSaved(article, section) },
    '-',
    { label: read ? 'Marquer comme non lu' : 'Marquer comme lu', icon: icon(read ? 'check-off' : 'check-on'), action: () => ctx.setRead([article.id], !read) },
  ]);
  const more = style === 'compact' && (reader || keep) && h('button', { class: `row-save row-more${saved ? ' on' : ''}`, type: 'button', 'data-act': 'more', title: 'Actions', 'aria-label': t('Actions pour {0}', article.title),
    'aria-haspopup': 'menu', onClick: (e) => menu(e.currentTarget) }, icon('more'));
  const actions = (reader || keep) && h('span', { class: 'row-actions' }, reader, keep, more);
  const metaLine = (meta || pill || alsoNote || relatedNote) && h('span', { class: 'a-meta' }, pill, meta && raw(meta), relatedNote || alsoNote);
  const foot = (metaLine || actions) && h('span', { class: 'row-foot' }, metaLine, actions);
  const img = (cls) => o.showImages && article.image
    && h('img', { class: cls, src: article.image, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onError: (e) => e.target.remove() });
  const title = h(article.link ? 'a' : 'button', {
    class: 'a-title row-link', 'data-act': 'open', ...(article.link ? { href: article.link, target: '_blank', rel: 'noopener noreferrer' } : { type: 'button' }), title: raw(article.summary || article.title),
    onClick: (e) => {
      ctx.setRead([article.id], true);
      // Vidéo YouTube : lecture sur place, sauf si l'on demande un nouvel onglet (Cmd/Ctrl-clic, clic du milieu).
      if (o.playInline !== false && !e.metaKey && !e.ctrlKey && !e.shiftKey && youtubeVideoID(article.link) && ctx.playVideo) { e.preventDefault(); ctx.playVideo(article); }
      // Lecteur intégré choisi par défaut : même règle, un nouvel onglet reste possible avec Cmd/Ctrl-clic.
      else if (canRead && ctx.general.readerDefault && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); ctx.readArticle(article, section); }
    },
    // Clic du milieu : l'article s'ouvre dans un nouvel onglet, il est donc lu. (Après coup : la carte est redessinée.)
    onAuxclick: (e) => { if (e.button === 1 && article.link) setTimeout(() => ctx.setRead([article.id], true)); },
  }, raw(article.title));

  // Résumé de l'article. Demandé mais absent du fil : on le dit, plutôt que de laisser un vide inexpliqué.
  const summary = (wanted) => wanted && (article.summary ? h('span', { class: 'a-summary' }, raw(article.summary))
    : section.kind === 'feed' && h('span', { class: 'a-summary none' }, 'Aucun résumé disponible'));

  let inner;
  if (style === 'grid') {
    // Vignette : image au format vidéo (16:9), titre sur deux lignes, source et heure.
    inner = h('div', { class: 'tile row-main' }, h('div', { class: 'tile-img' }, img('')), title, summary(o.showSummary), foot);
  } else if (style === 'headline') {
    inner = h('div', { class: 'headline row-main' }, img(''), title, summary(true), foot);
  } else if (style === 'compact') {
    inner = h('div', { class: 'compact row-main' }, h('i', { class: 'dot' }), title,
      pill, o.showTime && article.date && h('time', {}, fmt.ago(article.date)), actions);
  } else {
    inner = h('div', { class: 'article row-main' }, h('div', { class: 'text' }, title, summary(o.showSummary), foot), img('thumb'));
  }

  const row = h('div', {
    class: `row article-row${read && ctx.general.dimReadArticles ? ' read' : ''}${highlighted(article, section, ctx.general) ? ' hl' : ''}`, 'data-article': article.id,
    onContextmenu: (e) => {
      // Sur ordinateur : menu contextuel. Sur iPhone, l'appui long garde le menu natif du lien.
      if (matchMedia('(pointer: coarse)').matches) return;
      e.preventDefault();
      menu(row);
    },
  }, inner);
  return row;
}

/** Articles affichés par une section. `skip` écarte ceux qu'une section placée avant elle montre déjà ; `limit`
 * remplace le nombre d'articles de la section (pour compter tout ce qu'elle a à montrer, pas seulement ce qui tient). */
export function shownArticles(section, articles, general, skip = null, limit = Math.max(1, section.maxItems)) {
  // Sujets regroupés : dans une même section, un seul article par sujet (le plus récent).
  const topicOf = topicProvider(section);
  if (topicOf) {
    const seen = new Set();
    articles = [...articles].sort((a, b) => (b.date ?? 0) - (a.date ?? 0)).filter((a) => { const topic = topicOf(a); return topic == null || (seen.has(topic) ? false : (seen.add(topic), true)); });
  }
  return present(articles, section.feed, section.feed.sources.map((s) => s.name), limit, general, skip, rankProvider(section));
}
// Rang des articles d'une section (nouveaux et non lus d'abord), fourni par le tableau de bord ; nul si l'option est coupée.
// Sujet d'un article (voir topicClusters), fourni par le tableau de bord ; nul si le regroupement est coupé.
let topicProvider = () => null;
export function setTopicProvider(fn) { topicProvider = fn; }
let rankProvider = () => null;
export function setRankProvider(fn) { rankProvider = fn; }

function articleList(section, articles, ctx) {
  const shown = shownArticles(section, articles, ctx.general, ctx.skipFor?.(section));
  if (!shown.length) return h('div', { class: 'hint' }, 'Aucun article ne correspond aux filtres.');
  const layout = section.feed.layout;
  return h('div', { class: `rows${layout === 'grid' ? ' grid' : ''}` }, shown.map((a, i) => articleRow(a, layout === 'headline' ? (i === 0 ? 'headline' : 'list') : layout, section, ctx)));
}

// --- Météo ---

export const WMO = {
  label(code) {
    return WMO_LABELS[code] ? t(WMO_LABELS[code]) : '—';
  },
  icon(code, isDay = true) {
    if (code <= 1) return isDay ? icon('w-sun', 'wi-sun') : icon('w-moon', 'wi-moon');
    if (code === 2) return isDay ? icon('w-cloud-sun', 'wi-mix') : icon('w-cloud-moon', 'wi-moon');
    if (code === 3) return icon('w-cloud', 'wi-cloud');
    if (code === 45 || code === 48) return icon('w-fog', 'wi-cloud');
    if ([71, 73, 75, 77, 85, 86].includes(code)) return icon('w-snow', 'wi-snow');
    if (code >= 95) return icon('w-storm', 'wi-storm');
    return icon('w-rain', 'wi-rain');
  },
};

const deg = (v) => `${Math.round(v)}°`;

function weatherView(section, w) {
  const o = section.weather, tz = w.timeZone;
  const parts = [];
  // Alertes en vigueur (Environnement Canada), les plus graves d'abord ; un clic déplie le texte complet.
  if (o.showAlerts !== false && w.alerts?.length) {
    parts.push(h('div', { class: 'alerts' }, w.alerts.map((a) => h('details', { class: `alert ${a.type}` },
      h('summary', {}, icon('warning'), h('span', {}, h('b', {}, raw(a.name)), a.until && h('small', {}, t("jusqu'à {0}", fmt.dayTime(a.until, tz)))), icon('down', 'chevron')),
      h('p', {}, raw(a.text || a.summary))))));
  }
  const today = w.days[0];
  parts.push(h('div', { class: 'w-now' }, WMO.icon(w.code, w.isDay),
    h('div', {}, h('div', { class: 'w-temp' }, deg(w.temperature)), h('div', { class: 'w-label' }, WMO.label(w.code))),
    today && h('div', { class: 'w-hilo' }, h('span', {}, icon('arrow-up'), ' ', deg(today.high)), h('span', {}, icon('arrow-down'), ' ', deg(today.low)))));

  if (o.showDetails) {
    const now = Date.now(), sunsetNext = w.sunset && w.sunrise && now < w.sunset && now > w.sunrise;
    const cell = (ic, value, label) => h('div', {}, icon(ic), h('b', {}, value), h('small', {}, label));
    parts.push(h('div', { class: 'w-details' },
      cell('thermo', deg(w.apparent), 'Ressenti'), cell('wind', `${Math.round(w.windSpeed)} ${w.windUnit}`, 'Vent'),
      cell('drop', fmt.percent(w.humidity), 'Humidité'),
      w.sunset && w.sunrise && cell('sunset', fmt.time(sunsetNext ? w.sunset : w.sunrise, tz), sunsetNext ? 'Coucher' : 'Lever')));
  }
  const hours = w.hours.filter((x) => x.time > Date.now() - 3600e3).slice(0, o.hourlyCount);
  if (o.showHourly && hours.length) {
    // Défile de côté : au clavier aussi, donc avec le focus (Safari ne le donne pas de lui-même à ce qui défile).
    parts.push(h('div', { class: 'w-hours', tabindex: '0', role: 'group', 'aria-label': 'Prévisions horaires' }, hours.map((x, i) => h('div', {},
      h('small', {}, i === 0 ? 'Maint.' : fmt.hour(x.time, tz)), WMO.icon(x.code, x.isDay), h('b', {}, deg(x.temperature)),
      h('em', {}, x.pop >= 20 ? fmt.percent(x.pop) : '')))));
  }
  const days = w.days.slice(0, o.dailyCount);
  if (o.showDaily && days.length) {
    const low = Math.min(...days.map((d) => d.low)), high = Math.max(...days.map((d) => d.high), low + 1), span = high - low;
    parts.push(h('div', { class: 'w-days' }, days.map((d, i) => {
      const a = (d.low - low) / span, b = (d.high - low) / span, width = Math.max(b - a, 0.06);
      return h('div', { class: 'w-day', 'aria-label': t('{0} : {1}, minimum {2}, maximum {3}', fmt.weekday(d.date, tz, 'long'), WMO.label(d.code), deg(d.low), deg(d.high)) },
        h('span', {}, i === 0 ? 'Auj.' : fmt.weekday(d.date, tz)), WMO.icon(d.code), h('em', {}, d.pop >= 20 ? fmt.percent(d.pop) : ''),
        h('span', { class: 'lo' }, deg(d.low)),
        h('span', { class: 'range' }, h('i', { style: { left: `${a * 100}%`, width: `${width * 100}%`, '--w': `${100 / width}%`, '--x': `${width >= 1 ? 0 : (a / (1 - width)) * 100}%` } })),
        h('span', { class: 'hi' }, deg(d.high)));
    })));
  }
  return h('div', { class: 'weather' }, parts);
}

// --- Sports ---

const dayStart = (ms) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };

const ordinal = (n) => (document.documentElement.lang === 'en'
  ? `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : Math.min(n % 10, 4) % 4]}` : `${n}${n === 1 ? 'er' : 'e'}`);

/** Classement des équipes suivies, sous les matchs. */
function standingsView(section, standings) {
  if (section.sports.showStandings === false || !standings?.length) return null;
  const showLeague = section.sports.leagues.filter((l) => l.enabled && l.teams.length).length > 1;
  return h('div', { class: 'standings' }, h('div', { class: 'day-label' }, 'Classement'), standings.map((r) => h('div', { class: 'standing' },
    section.sports.showLogos && (r.logo ? h('img', { class: 'logo', src: r.logo, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onError: (e) => { e.target.style.visibility = 'hidden'; } })
      : h('span', { class: 'logo rank-chip' }, String(r.rank ?? '–'))),
    h('div', { class: 'text' }, h('span', { class: 'name' }, raw(r.name)),
      h('small', {}, raw([r.rank && ordinal(r.rank), r.group, showLeague && r.league].filter(Boolean).join(' · ')))),
    h('div', { class: 'figures' }, h('b', {}, raw(r.record)), r.points != null && h('small', {}, tn(r.points, '{0} pt', '{0} pts'))))));
}

function sportsView(section, games, ctx, standings) {
  // Pour chaque ligue : les équipes choisies, ou toutes si aucune n'est choisie.
  const chosen = new Map(section.sports.leagues.map((l) => [l.id, new Set(l.teams.map((t) => t.id))]));
  const filtered = games.filter((g) => {
    const teams = chosen.get(g.leagueID);
    return !teams?.size || teams.has(g.home.id) || teams.has(g.away.id);
  });
  // Aujourd'hui d'abord, puis hier, puis demain : la limite ne doit jamais cacher les matchs du jour.
  const today = dayStart(Date.now());
  const rank = (ms) => { const d = Math.round((dayStart(ms) - today) / 864e5); return d === 0 ? 0 : (d === -1 ? 1 : 2); };
  const limited = filtered.sort((a, b) => rank(a.date) - rank(b.date) || a.date - b.date).slice(0, Math.max(1, section.maxItems));
  const table = standingsView(section, standings);
  if (!limited.length) return h('div', { class: 'rows' }, h('div', { class: 'hint' }, games.length ? 'Aucun match pour vos équipes ces jours-ci.' : 'Aucun match pour le moment.'), table);

  const showLeague = section.sports.leagues.filter((l) => l.enabled).length > 1;
  const out = [];
  let currentDay = null;
  for (const game of limited) {
    const day = dayStart(game.date);
    if (day !== currentDay) {
      currentDay = day;
      const diff = Math.round((day - today) / 864e5);
      out.push(h('div', { class: 'day-label' }, diff === 0 ? "Aujourd'hui" : diff === -1 ? 'Hier' : diff === 1 ? 'Demain' : fmt.longDate(day)));
    }
    const team = (t, other) => h('div', { class: `team${game.state === 'final' && other.isWinner ? ' lost' : ''}${t.isWinner ? ' won' : ''}` },
      section.sports.showLogos && (t.logo
        ? h('img', { class: 'logo', src: t.logo, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onError: (e) => { e.target.style.visibility = 'hidden'; } })
        : h('span', { class: 'logo' })),
      h('span', {}, raw(t.name)), ['live', 'final'].includes(game.state) && h('b', {}, raw(t.score)));
    const status = game.state === 'scheduled' ? h('span', { class: 'time' }, fmt.time(game.date))
      : h('span', { class: game.state === 'live' ? 'live' : (game.state === 'other' ? 'other' : '') }, raw(game.detail));
    out.push(h(game.link ? 'a' : 'div', { class: 'row', href: game.link, target: '_blank', rel: 'noopener noreferrer' },
      h('div', { class: 'game' }, h('div', { class: 'teams' }, team(game.away, game.home), team(game.home, game.away)),
        h('div', { class: 'g-status' }, status, showLeague && h('small', {}, raw(game.league))))));
  }
  return h('div', { class: 'rows' }, out, table);
}

// --- Trajets ---

const MODE_ICON = { driving: 'car', walking: 'walk', transit: 'transit' };

function mapsLink(route) {
  if (!route?.from?.trim() || !route?.to?.trim()) return null;
  const flag = route.mode === 'driving' ? 'd' : (route.mode === 'walking' ? 'w' : 'r');
  return `https://maps.apple.com/?${new URLSearchParams({ saddr: route.from, daddr: route.to, dirflg: flag })}`;
}

function commuteView(section, results, ctx) {
  const units = ctx.general.units;
  return h('div', { class: 'rows' }, results.slice(0, Math.max(1, section.maxItems)).map((r) => {
    const sub = [r.via && t('via {0}', r.via), r.distance > 0 && fmt.distance(r.distance, units), t('arrivée {0}', fmt.time(Date.now() + r.duration * 1000))]
      .filter(Boolean).join(' · ');
    const link = mapsLink(section.commute.routes.find((x) => x.id === r.id));
    return h(link ? 'a' : 'div', { class: 'row', href: link, target: '_blank', rel: 'noopener noreferrer', title: link ? "Ouvrir l'itinéraire dans Plans" : null },
      h('div', { class: 'route' }, icon(MODE_ICON[r.mode] ?? 'car'),
        h('div', { class: 'text' }, h('span', { class: 'name' }, r.name ? raw(r.name) : 'Trajet'),
          r.error ? h('small', { class: 'bad' }, r.error) : [
            h('small', {}, raw(sub)),
            r.notices.map((n) => h('small', { class: 'bad' }, icon('warning'), ' ', raw(n))),
            section.commute.showAlternates && r.alternates.map((a) =>
              h('small', { class: 'alt' }, a.name ? t('ou via {0} · {1}', a.name, fmt.duration(a.duration)) : t('ou autre itinéraire · {0}', fmt.duration(a.duration)))),
          ]),
        !r.error && h('span', { class: 'dur' }, fmt.duration(r.duration))));
  }));
}

// --- Sorties : films et nouvelles saisons ---
function releasesView(section, payload) {
  const list = payload.releases.slice(0, Math.max(1, section.maxItems));
  const day = (ms) => {
    const days = Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400e3);
    return days === 0 ? t("aujourd'hui") : days === 1 ? t('demain') : days === -1 ? t('hier')
      : new Intl.DateTimeFormat(document.documentElement.lang, { day: 'numeric', month: 'short' }).format(ms);
  };
  return [
    !list.length && h('div', { class: 'hint' }, 'Aucune sortie dans la période choisie.'),
    list.length > 0 && h('div', { class: 'rows grid posters' }, list.map((r) => h(r.link ? 'a' : 'div', { class: 'row', href: r.link, target: '_blank', rel: 'noopener noreferrer', title: raw(r.title) },
      h('div', { class: 'tile' },
        h('div', { class: 'tile-img' }, r.image && h('img', { src: r.image, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onError: (e) => e.target.remove() })),
        h('span', { class: 'a-title' }, raw(r.title)),
        h('span', { class: 'a-meta' }, raw([r.kind === 'movie' ? t('Film') : t('Saison {0}', r.season), r.where, r.date && day(r.date)].filter(Boolean).join(' · '))))))),
    payload.needsKey && h('div', { class: 'note' }, icon('key'), 'Pour afficher aussi les films, ajoutez une clé TMDB dans les réglages de la section.'),
  ];
}

// --- Agenda ---
function calendarView(section, payload) {
  const o = section.calendar, lang = document.documentElement.lang;
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = ymd(new Date()), tomorrow = ymd(new Date(Date.now() + 86400e3));
  // Journée entière : une date sans fuseau (minuit UTC côté serveur). Sinon, le jour local du début.
  // Un événement commencé avant aujourd'hui (voyage, congé) se range sous aujourd'hui.
  const dayOf = (e) => { const key = e.allDay ? new Date(e.start).toISOString().slice(0, 10) : ymd(new Date(e.start)); return key < today ? today : key; };
  const dayLabel = (key) => (key === today ? t("Aujourd'hui") : key === tomorrow ? t('Demain')
    : new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${key}T12:00:00Z`)));
  const list = payload.events.slice(0, Math.max(1, section.maxItems)), days = new Map();
  for (const e of list) { const key = dayOf(e); if (!days.has(key)) days.set(key, []); days.get(key).push(e); }
  const several = new Set(payload.events.map((e) => e.calendar)).size > 1;
  return [
    !list.length && h('div', { class: 'hint' }, 'Rien de prévu dans la période choisie.'),
    [...days].map(([key, events]) => h('div', { class: 'agenda-day' },
      h('h3', { class: key === today ? 'today' : null }, dayLabel(key)),
      events.map((e) => {
        const sub = [several && e.calendar, o.showLocation && e.location].filter(Boolean).join(' · ');
        return h(e.link ? 'a' : 'div', { class: `agenda-row${!e.allDay && e.end < Date.now() ? ' past' : ''}`, href: e.link, target: '_blank', rel: 'noopener noreferrer',
          style: { '--c': e.colorHex || section.colorHex }, title: e.allDay ? null : `${fmt.time(e.start)} – ${fmt.time(e.end)}` },
        h('time', {}, e.allDay ? t('Journée') : (dayOf(e) === ymd(new Date(e.start)) ? fmt.time(e.start) : t('En cours'))),
        h('span', { class: 'agenda-text' }, h('span', { class: 'a-title' }, e.title ? raw(e.title) : '(sans titre)'), sub && h('span', { class: 'a-meta' }, raw(sub))));
      }))),
    payload.events.length > list.length && h('div', { class: 'a-meta more' }, tn(payload.events.length - list.length, 'et {0} autre', 'et {0} autres')),
  ];
}

// --- Home Assistant ---
const HASS_STATES = { on: 'Allumé', off: 'Éteint', open: 'Ouvert', closed: 'Fermé', opening: 'Ouverture…', closing: 'Fermeture…', locked: 'Verrouillé', unlocked: 'Déverrouillé',
  home: 'À la maison', not_home: 'Absent', unavailable: 'Indisponible', unknown: 'Inconnu', cleaning: 'Nettoyage', docked: 'À la base', returning: 'Retour à la base',
  paused: 'En pause', idle: 'Inactif', playing: 'Lecture en cours', standby: 'En veille', heat: 'Chauffage', cool: 'Climatisation', heat_cool: 'Automatique', auto: 'Automatique',
  dry: 'Déshumidification', fan_only: 'Ventilation', error: 'Erreur', charging: 'En charge', armed_home: 'Armée (présent)', armed_away: 'Armée (absent)', disarmed: 'Désarmée',
  triggered: 'Déclenchée', above_horizon: 'Levé', below_horizon: 'Couché', mowing: 'Tonte' };
// Capteurs binaires : ce que « on » et « off » veulent dire selon le type de capteur.
const BINARY = { door: ['Ouverte', 'Fermée'], garage_door: ['Ouverte', 'Fermée'], window: ['Ouverte', 'Fermée'], opening: ['Ouvert', 'Fermé'], lock: ['Déverrouillé', 'Verrouillé'],
  motion: ['Mouvement', 'Rien'], occupancy: ['Occupé', 'Libre'], presence: ['Présent', 'Absent'], moisture: ['Fuite', 'Sec'], smoke: ['Fumée', 'Rien'], gas: ['Gaz', 'Rien'],
  battery: ['Faible', 'Normale'], connectivity: ['Connecté', 'Déconnecté'], problem: ['Problème', 'OK'], plug: ['Branché', 'Débranché'], running: ['En marche', 'Arrêté'] };
const ALERTING = new Set(['door', 'garage_door', 'window', 'opening', 'lock', 'motion', 'moisture', 'smoke', 'gas', 'battery', 'problem']);

function hassValue(e) {
  const lang = document.documentElement.lang;
  if (e.domain === 'binary_sensor' && BINARY[e.deviceClass] && (e.state === 'on' || e.state === 'off')) return t(BINARY[e.deviceClass][e.state === 'on' ? 0 : 1]);
  if (e.domain === 'climate') {
    const temps = [e.current != null && `${fmt.number(e.current, 1)}°`, e.target != null && `→ ${fmt.number(e.target, 1)}°`].filter(Boolean).join(' ');
    return [temps, HASS_STATES[e.state] ? t(HASS_STATES[e.state]) : e.state].filter(Boolean).join(' · ');
  }
  if (e.deviceClass === 'timestamp' && Date.parse(e.state)) return `${new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(Date.parse(e.state))}, ${fmt.time(Date.parse(e.state))}`;
  // Valeur numérique : arrondie, avec son unité. Sinon l'état, traduit quand il est connu.
  if (e.state !== '' && Number.isFinite(Number(e.state)) && !['scene', 'button', 'input_button'].includes(e.domain)) {
    const value = fmt.number(Number(e.state), 1);
    return e.unit === '%' ? fmt.percent(value) : `${value}${e.unit ? ` ${e.unit}` : ''}`;
  }
  const label = HASS_STATES[e.state] ? t(HASS_STATES[e.state]) : e.state;
  return e.battery != null && ['vacuum', 'lawn_mower'].includes(e.domain) ? `${label} · ${fmt.percent(Math.round(e.battery))}` : label;
}

function hassView(section, payload, ctx) {
  const names = new Map(section.hass.entities.map((x) => [x.id, x.name]));
  const canAct = section.hass.allowControl !== false && ctx.callEntity;
  const list = payload.entities.slice(0, Math.max(1, section.maxItems));
  return h('div', { class: 'ha-rows' }, list.map((e) => {
    // Une scène ou un bouton qui n'a jamais servi est « unknown » : il peut l'être quand même.
    const passive = ['scene', 'script', 'button', 'input_button'].includes(e.domain);
    const name = names.get(e.id)?.trim() || e.name, off = e.state === 'unavailable' || (e.state === 'unknown' && !passive);
    const act = (event) => { event.currentTarget.disabled = true; ctx.callEntity(section, e.entity); };
    let control = null;
    if (canAct && e.action && !off) {
      control = e.action === 'toggle' && e.domain !== 'cover'
        ? h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: e.state === 'on', 'aria-label': raw(name), onChange: act })
        : h('button', { class: 'btn small', onClick: act, 'aria-label': t('{0} : {1}', name, t(e.domain === 'cover' ? (e.state === 'open' ? 'Fermer' : 'Ouvrir') : 'Lancer')) },
          e.domain === 'cover' ? (e.state === 'open' ? 'Fermer' : 'Ouvrir') : 'Lancer');
    }
    const warn = e.domain === 'binary_sensor' && e.state === 'on' && ALERTING.has(e.deviceClass);
    return h('div', { class: `ha-row${off ? ' off' : ''}` }, h('span', { class: 'ha-name' }, raw(name)),
      !(passive && control) && h('span', { class: `ha-value${warn ? ' warn' : ''}${e.state === 'on' && !warn ? ' on' : ''}` }, raw(passive ? '' : hassValue(e))), control);
  }));
}

// --- Bourse et devises ---
function stocksView(section, payload) {
  const lang = document.documentElement.lang;
  const price = (q) => new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: q.price < 10 ? 4 : 2 }).format(q.price);
  return h('div', { class: 'rows' }, payload.quotes.slice(0, Math.max(1, section.maxItems)).map((q) => {
    const up = q.change > 0, flat = !q.change;
    const pct = q.changePct == null ? '' : `${up ? '+' : flat ? '' : '−'}${fmt.percent(new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(q.changePct)))}`;
    return h('a', { class: 'row', href: `https://finance.yahoo.com/quote/${encodeURIComponent(q.symbol)}`, target: '_blank', rel: 'noopener noreferrer',
      title: q.time ? t('Cours de {0}', fmt.ago(q.time)) : null },
    h('div', { class: 'quote' }, h('div', { class: 'text' }, h('span', { class: 'name' }, raw(q.name)), h('small', {}, raw([q.symbol, q.currency].filter(Boolean).join(' · ')))),
      h('b', {}, price(q)),
      section.stocks.showChange !== false && pct && h('span', { class: `delta ${flat ? 'flat' : up ? 'up' : 'down'}`, 'aria-label': t(up ? 'en hausse de {0}' : flat ? 'inchangé' : 'en baisse de {0}', pct.replace(/^[+−]/, '')) }, pct)));
  }));
}

// --- Classements et statistiques ---
// Vue choisie dans chaque carte (ligue, puis classement ou meneurs) : gardée tant que la page reste ouverte.
const standingsChoice = new Map();   // id de section -> { league, view }

function leagueView(section, payload, ctx) {
  const o = section.standings, host = h('div', { class: 'st' });
  const draw = () => {
    const choice = standingsChoice.get(section.id) ?? {};
    const table = payload.tables.find((x) => x.leagueID === choice.league) ?? payload.tables[0];
    const mine = new Set(table.mine);
    const hasTable = o.showStandings !== false && table.groups.length > 0, hasLeaders = o.showLeaders !== false && table.leaders.length > 0;
    // Sans équipe choisie, l'onglet reste offert : il explique comment en choisir, plutôt que de disparaître sans un mot.
    const noTeams = o.showTeams !== false && !table.mine.length;
    const hasTeams = o.showTeams !== false && ((table.teams?.length ?? 0) > 0 || noTeams);
    const view = choice.view === 'leaders' && hasLeaders ? 'leaders' : choice.view === 'teams' && hasTeams ? 'teams'
      : hasTable ? 'table' : hasTeams ? 'teams' : hasLeaders ? 'leaders' : 'none';
    // Course aux séries : la limite après la dernière équipe qualifiée, et l'écart de mes équipes par rapport à elle.
    const cut = o.playoffLine !== false ? table.cut ?? 0 : 0;
    const race = (g) => {
      if (!cut || g.rows.length <= cut) return null;
      const last = g.rows[cut - 1], first = g.rows[cut];
      const notes = g.rows.filter((r) => mine.has(r.teamID) && r.points != null && last.points != null).map((r) => (r.rank <= cut
        ? t('{0} : {1} pts d’avance sur la {2}e place', r.name, r.points - first.points, cut + 1) : t('{0} : à {1} pts de la {2}e place', r.name, last.points - r.points, cut)));
      return notes.length ? h('p', { class: 'st-race' }, notes.map((n) => h('span', {}, raw(n)))) : null;
    };
    const english = document.documentElement.lang === 'en';
    const day = (ms) => new Intl.DateTimeFormat(document.documentElement.lang, { weekday: 'short', day: 'numeric', month: 'short' }).format(ms);
    const game = (g, played) => h(g.link ? 'a' : 'div', { class: 'st-game', href: g.link, target: '_blank', rel: 'noopener noreferrer' },
      h('time', {}, day(g.date)), h('span', { class: 'st-opp' }, raw(`${g.home ? (english ? 'vs' : 'c.') : '@'} ${g.opponent}`)),
      played ? h('b', { class: g.won === true ? 'won' : g.won === false ? 'lost' : '' }, raw(`${g.won === true ? (english ? 'W' : 'V') : g.won === false ? (english ? 'L' : 'D') : (english ? 'T' : 'N')} ${g.mine}-${g.theirs}${g.extra ? ` ${g.extra}` : ''}`))
        : h('span', { class: 'st-time' }, fmt.time(g.date)));
    const pick = (next) => { standingsChoice.set(section.id, { league: table.leagueID, view, ...next }); draw(); };
    const tabs = (items, current, key) => h('div', { class: 'seg st-tabs', role: 'group' },
      items.map(([value, label]) => h('button', { 'aria-pressed': String(value === current), onClick: () => pick({ [key]: value }) }, label)));
    // Avec « seulement mes groupes » : les associations ou divisions où joue une équipe suivie (toutes si aucune n'est choisie).
    const groups = o.onlyMine && mine.size ? table.groups.filter((g) => g.rows.some((r) => mine.has(r.teamID))) : table.groups;
    const body = view === 'table' ? groups.map((g) => h('table', { class: 'st-table' },
      h('thead', {}, h('tr', {}, h('th', { class: 'st-team', colspan: '2', scope: 'col' }, raw(g.name || table.league)),
        table.columns.map((c) => h('th', { class: c.minor ? 'minor' : null, scope: 'col' }, raw(c.label))))),
      h('tbody', {}, g.rows.map((r) => h('tr', { class: `${mine.has(r.teamID) ? 'mine' : ''}${cut && r.rank === cut && g.rows.length > cut ? ' cut' : ''}` || null },
        h('td', { class: 'st-rank' }, String(r.rank)),
        h('th', { class: 'st-team', scope: 'row' }, h('div', { class: 'st-name' },
          r.logo && h('img', { class: 'logo', src: r.logo, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onError: (e) => e.target.remove() }),
          h('span', {}, raw(r.name)))),
        r.values.map((v, i) => h('td', { class: table.columns[i]?.minor ? 'minor' : null }, raw(v))))))))
      : view === 'teams' && noTeams ? h('div', { class: 'error-state' }, h('span', {}, t('Choisissez vos équipes de la ligue {0} pour voir leurs prochains matchs, leurs derniers résultats et leurs meilleurs joueurs.', table.league)),
        ctx.configure && h('button', { class: 'btn primary', onClick: () => ctx.configure(section) }, 'Choisir mes équipes…'))
      : view === 'teams' ? h('div', { class: 'st-teams' }, table.teams.map((x) => h('section', { class: 'st-sheet' },
        h('header', {}, x.logo && h('img', { class: 'logo', src: x.logo, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onError: (e) => e.target.remove() }),
          h('div', {}, h('h3', {}, raw(x.name)), (x.record || x.standing) && h('small', {}, raw([x.record, x.standing].filter(Boolean).join(' · '))))),
        h('div', { class: 'st-cols' },
          x.upcoming.length > 0 && h('div', {}, h('h4', {}, 'Prochains matchs'), x.upcoming.map((g) => game(g, false))),
          x.recent.length > 0 && h('div', {}, h('h4', {}, 'Derniers matchs'), x.recent.map((g) => game(g, true))),
          x.leaders.map((c) => h('div', {}, h('h4', {}, raw(c.name)), c.players.map((p) => h('div', { class: 'st-game' },
            h('span', { class: 'st-opp' }, raw(p.name), p.detail && h('small', {}, raw(` ${p.detail}`))), h('b', {}, raw(p.value)))))),
          !x.upcoming.length && !x.recent.length && h('div', { class: 'hint' }, 'Aucun match au calendrier pour le moment.')))))
      : view === 'leaders' ? h('div', { class: 'st-leaders' }, table.leaders.map((c) => h('section', {},
        h('h3', {}, raw(c.name)),
        h('ol', {}, c.players.map((p) => h('li', { class: mine.has(p.teamID) ? 'mine' : null },
          h(p.link ? 'a' : 'span', { class: 'st-player', href: p.link, target: '_blank', rel: 'noopener noreferrer' }, raw(p.name),
            h('small', {}, raw([p.team, p.detail].filter(Boolean).join(' · ')))),
          h('b', {}, raw(p.value))))))))
        : h('div', { class: 'hint' }, 'Rien à afficher pour cette ligue pour le moment.');
    host.replaceChildren(...[
      payload.tables.length > 1 && tabs(payload.tables.map((x) => [x.leagueID, x.league]), table.leagueID, 'league'),
      [hasTable, hasLeaders, hasTeams].filter(Boolean).length > 1 && tabs([hasTable && ['table', t('Classement')], hasTeams && ['teams', t('Mes équipes')], hasLeaders && ['leaders', t('Meneurs')]].filter(Boolean), view, 'view'),
      h('div', { class: 'st-body' }, body, view === 'table' && groups.map(race))].filter(Boolean));
  };
  draw();
  return host;
}

export function cardBody(section, payload, ctx) {
  if (payload.releases) return releasesView(section, payload);
  if (payload.events) return calendarView(section, payload);
  if (payload.entities) return hassView(section, payload, ctx);
  if (payload.quotes) return stocksView(section, payload);
  if (payload.tables) return leagueView(section, payload, ctx);
  if (payload.articles) return articleList(section, payload.articles, ctx);
  if (payload.weather) return weatherView(section, payload.weather);
  if (payload.games) return sportsView(section, payload.games, ctx, payload.standings);
  if (payload.routes) return commuteView(section, payload.routes, ctx);
  return null;
}
