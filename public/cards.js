// Contenu des cartes : articles, météo, pointages, trajets.
import { h, raw, icon, sfIcon, fmt, t, tn, ago, openMenu, copyText, share, withLinks, webAddresses } from './ui.js';
import { joinable, joinLink, placeName } from './event.js';
import { monthView, canAdd } from './month.js';
import { openDue } from './duedialog.js';
import { sparkline, mediaView, photosView, metricsView, refreshPhotos, wikiView, searchView, transitView } from './cards-more.js';
import { nextDue, moveDue, dueState } from './due.js';
import { dueText } from './useful.js';
import { clock, progressOf, isPlaying } from './player.js';
import { caretAfter } from './merge.js';
import { keywordFinder, youtubeVideoID, WMO_LABELS, present, articleFilter, alertColor, daysAhead, todayOf, completeURL, noteItem, followedShow, trimNotes, LIMITS, HYDRO_OFFERS, GAS_TYPES, formatter } from './shared.js';

/** Mention de la source des données, au bas de la carte : la licence de plusieurs services la demande là où on les montre. */
const credit = (...links) => h('p', { class: 'credit' }, links.filter(Boolean).flatMap(([label, href], i) => [i > 0 && ' · ', h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, raw(t(label)))]));

// --- Articles (RSS et API JSON) ---

/** L'article contient-il un mot à mettre en évidence (réglages de la section ou réglages généraux) ? */
function highlighted(article, section, general) {
  const find = keywordFinder(section.feed.highlightKeywords, general.highlightKeywords);
  return Boolean(find && find(article) !== null);
}

/**
 * Une rangée : le titre est un lien, agrandi à toute la rangée (voir .row-link dans app.css). Les boutons et les autres
 * sources sont à côté de ce lien, jamais dedans : chacun se vise à la souris, au doigt, au clavier ou au lecteur d'écran.
 */
export function articleRow(article, style, section, ctx) {
  const o = section.feed;
  const saved = ctx.isSaved(article);
  /** Nom d'un bouton pour un lecteur d'écran : ce qu'il fait, et à quel article. */
  const named = (label) => raw(t('{0} : {1}', t(label), article.title));
  // Bouton « À lire plus tard » : visible au survol à la souris, toujours visible au doigt et une fois l'article gardé.
  const keepLabel = saved ? 'Retirer de « À lire plus tard »' : 'À lire plus tard';
  const keep = ctx.canSave && article.link && h('button', { class: `row-save${saved ? ' on' : ''}`, type: 'button', 'data-act': 'save', 'aria-pressed': String(saved),
    title: keepLabel, 'aria-label': named('À lire plus tard'), onClick: () => ctx.toggleSaved(article, section) }, sfIcon('bookmark.fill'));
  // Bouton « Ajouter au balado » : l'article ira dans le prochain épisode (une file à part de « À lire plus tard »).
  const queued = Boolean(ctx.inPodcast?.(article)), podLabel = queued ? 'Retirer du balado' : 'Ajouter au balado';
  const pod = ctx.togglePodcast && article.link && h('button', { class: `row-save row-pod${queued ? ' on' : ''}`, type: 'button', 'data-act': 'podcast', 'aria-pressed': String(queued),
    title: podLabel, 'aria-label': named('Ajouter au balado'), onClick: () => ctx.togglePodcast(article, section) }, sfIcon('headphones'));
  // Bouton « Lire ici » : ouvre le texte de l'article dans le lecteur intégré (pas pour les vidéos). Une infolettre ne se lit que là.
  const canRead = ctx.readArticle && (article.letter || (article.link && !youtubeVideoID(article.link) && article.link !== article.audio));
  const readHere = () => ctx.readArticle(article, section);   // le lecteur marque l'article comme lu
  // Épisode de balado : écouté ici, dans la barre du bas.
  const canPlay = article.audio && ctx.playEpisode, playHere = () => ctx.playEpisode(article, section);
  const listen = canPlay && h('button', { class: 'row-save row-play', type: 'button', 'data-act': 'play', title: 'Écouter ici', 'aria-label': named('Écouter ici'), onClick: playHere }, icon(isPlaying(article) ? 'pause' : 'play'));
  const reader = canRead && h('button', { class: 'row-save row-read', type: 'button', 'data-act': 'read', title: 'Lire ici', 'aria-label': named('Lire ici'), onClick: readHere }, icon('reader'));
  const read = ctx.isRead(article), fresh = ctx.isNew(article, section);
  const pill = fresh && h('span', { class: 'new-pill' }, 'Nouveau');
  // Le nom de la source, s'il y en a plusieurs (ou si le fil en réunit lui-même plusieurs, comme Google Actualités).
  // Infolettres : la source est l'expéditeur.
  const active = section.kind === 'feed' ? o.sources.filter((s) => s.enabled) : [], showSource = o.showSource && (section.kind === 'top' || section.kind === 'mail' || active.length > 1 || (active.length === 1 && active[0].name !== article.source));
  // Nouvelle de « L'essentiel », ou sujet que plusieurs médias de la page couvrent : combien de médias en parlent. Le nombre
  // ouvre la couverture complète (tous les articles, par média).
  const story = article.story ?? ctx.coverage?.(article, section);
  const openStory = story && ctx.openStory && (() => ctx.openStory(article, section));
  const outlets = story && h(openStory ? 'button' : 'span', { class: 'a-outlets', title: raw(openStory ? t('Couverture complète : {0}', tn(story.articles, '{0} article', '{0} articles')) : tn(story.articles, '{0} article', '{0} articles')),
    ...(openStory ? { type: 'button', 'data-act': 'story', 'aria-label': named('Couverture complète'), onClick: openStory } : {}) }, raw(tn(story.outlets, '{0} média', '{0} médias')));
  const begun = article.audio ? progressOf(article) : 0;
  // Un article qui est une vidéo le dit, avec sa durée si le fil la donne.
  const length = article.video ? h('span', { class: 'a-video', title: t('Vidéo') }, icon('play'), raw(article.duration ? clock(article.duration) : t('Vidéo')))
    : article.duration && raw(begun ? t('reste {0}', clock(article.duration - begun)) : clock(article.duration));
  // Titre traduit : on le dit, avec l'original au survol.
  const translated = article.original && h('span', { class: 'a-translated', role: 'img', 'aria-label': t('Titre traduit'), title: raw(t('Titre traduit. Original : {0}', article.original.title)) }, icon('translate'));
  const parts = [showSource && article.source && raw(article.source), o.showTime && article.date && ago(article.date), length, translated].filter(Boolean);
  const meta = parts.length > 0 && parts.flatMap((part, i) => (i ? [' · ', part] : [part]));
  // Nouvelle que d'autres sections de la page auraient affichée aussi (doublons écartés) : on dit lesquelles.
  const also = ctx.alsoIn?.(article, section) ?? [];
  const alsoNote = also.length > 0 && h('span', { class: 'a-also', title: t('Cette nouvelle figure aussi dans : {0}', also.join(', ')) }, `${meta ? ' · ' : ''}${t('aussi dans {0}', also.join(', '))}`);
  // Même sujet couvert par d'autres sources : leurs noms, chacun ouvrant son article.
  const related = ctx.related?.(article, section) ?? [];
  const relatedNote = related.length > 0 && h('span', { class: 'a-also' }, `${meta ? ' · ' : ''}${t('aussi :')} `, related.map((r, i) => [i > 0 && ', ',
    h('a', { class: 'a-related', href: r.link, target: '_blank', rel: 'noopener noreferrer', title: raw(r.title), onClick: (e) => ctx.openRelated?.(r, article, e),
      onAuxclick: (e) => { if (e.button === 1) setTimeout(() => ctx.openRelated?.(r, article, e)); } }, raw(r.source))]));
  // Boutons de la ligne. À la souris, ils apparaissent au survol ; au doigt, ils sont toujours là, à côté de la source, et
  // jamais par-dessus le titre. Avec « Titres seulement », la place manque : un seul bouton ouvre le menu des actions.
  const menu = (anchor) => openMenu(anchor, [
    canPlay && { label: 'Écouter ici', icon: icon('play'), action: playHere },
    canRead && { label: 'Lire ici', icon: icon('reader'), action: readHere },
    openStory && { label: 'Couverture complète', icon: icon('list'), action: openStory },
    article.link && { label: 'Ouvrir', icon: icon('open'), action: () => { window.open(article.link, '_blank', 'noopener'); ctx.opened(article, section); } },
    article.link && (navigator.share ? { label: 'Partager…', icon: icon('share'), action: () => share(article.title, article.link) } : { label: 'Copier le lien', icon: icon('link'), action: () => copyText(article.link) }),
    keep && { label: keepLabel, icon: sfIcon('bookmark.fill'), action: () => ctx.toggleSaved(article, section) },
    pod && { label: podLabel, icon: sfIcon('headphones'), action: () => ctx.togglePodcast(article, section) },
    '-',
    { label: read ? 'Marquer comme non lu' : 'Marquer comme lu', icon: icon(read ? 'check-off' : 'check-on'), action: () => ctx.setRead(article.members ? article.members.map((m) => m.id) : [article.id], !read) },
    ...(ctx.muteSource && section.kind === 'feed' ? ['-',
      active.length > 1 && active.some((s) => s.name === article.source) && { label: t('Masquer {0} dans cette section', article.source), icon: icon('hide'), action: () => ctx.muteSource(article, section) },
      { label: 'Masquer un mot partout…', icon: icon('hide'), action: () => ctx.muteWord() }] : []),
  ]);
  const more = style === 'compact' && (reader || keep || listen || pod) && h('button', { class: `row-save row-more${saved || queued ? ' on' : ''}`, type: 'button', 'data-act': 'more', title: 'Actions', 'aria-label': t('Actions pour {0}', article.title),
    'aria-haspopup': 'menu', onClick: (e) => menu(e.currentTarget) }, icon('more'));
  const actions = (reader || keep || listen || pod) && h('span', { class: 'row-actions' }, listen, reader, pod, keep, more);
  const metaLine = (meta || pill || outlets || alsoNote || relatedNote) && h('span', { class: 'a-meta' }, pill, outlets, meta, relatedNote || alsoNote);
  const foot = (metaLine || actions) && h('span', { class: 'row-foot' }, metaLine, actions);
  const img = (cls) => o.showImages && article.image
    && h('img', { class: cls, src: article.image, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onError: (e) => e.target.remove() });
  const title = h(article.link ? 'a' : 'button', {
    class: 'a-title row-link', 'data-act': 'open', ...(article.link ? { href: article.link, target: '_blank', rel: 'noopener noreferrer' } : { type: 'button' }), title: raw(article.summary || article.title),
    onClick: (e) => {
      const here = !e.metaKey && !e.ctrlKey && !e.shiftKey, inline = here && o.playInline !== false;
      // Épisode, vidéo YouTube : sur place, sauf si l'on demande un nouvel onglet (Cmd/Ctrl-clic, clic du milieu).
      if (inline && canPlay) { e.preventDefault(); return playHere(); }
      if (inline && youtubeVideoID(article.link) && ctx.playVideo) { e.preventDefault(); ctx.opened(article, section); return ctx.playVideo(article); }
      // Lecteur intégré choisi par défaut : même règle, un nouvel onglet reste possible avec Cmd/Ctrl-clic. Une infolettre n'a que lui.
      if (canRead && (article.letter || (here && ctx.general.readerDefault))) { e.preventDefault(); return readHere(); }
      ctx.opened(article, section);
    },
    // Clic du milieu : l'article s'ouvre dans un nouvel onglet, il est donc lu. (Après coup : la carte est redessinée.)
    onAuxclick: (e) => { if (e.button === 1 && article.link) setTimeout(() => ctx.opened(article, section)); },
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
      pill, outlets, o.showTime && article.date && ago(article.date, 'time'), actions);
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
  if (section.kind === 'top') return articles.filter(articleFilter({ ...section.feed, maxAgeHours: 0 }, general)).slice(0, limit);   // déjà classés
  // Infolettres : de la plus récente à la plus ancienne. Deux numéros portent souvent le même objet : aucun n'est écarté.
  if (section.kind === 'mail') { const keep = articleFilter(section.feed, general); return articles.filter((a) => keep(a) && !skip?.(a)).sort((a, b) => (b.date ?? 0) - (a.date ?? 0)).slice(0, limit); }
  // Sujets regroupés : dans une même section, un seul article par sujet (le plus récent).
  const topicOf = topicProvider(section);
  if (topicOf) {
    const seen = new Set();
    articles = [...articles].sort((a, b) => (b.date ?? 0) - (a.date ?? 0)).filter((a) => { const topic = topicOf(a); return topic == null || (seen.has(topic) ? false : (seen.add(topic), true)); });
  }
  return present(articles, section.feed, section.feed.sources.map((s) => s.name), limit, general, skip, rankProvider(section), section.feed.ordering === 'covered' ? coverageProvider(section) : null);
}
// Rang des articles d'une section (nouveaux et non lus d'abord), fourni par le tableau de bord ; nul si l'option est coupée.
// Sujet d'un article (voir topicClusters), fourni par le tableau de bord ; nul si le regroupement est coupé.
let topicProvider = () => null;
export function setTopicProvider(fn) { topicProvider = fn; }
// Nombre de médias qui parlent de la même chose (voir outletsOf), fourni par le tableau de bord.
let coverageProvider = () => null;
export function setCoverageProvider(fn) { coverageProvider = fn; }
let rankProvider = () => null;
export function setRankProvider(fn) { rankProvider = fn; }

function articleList(section, articles, ctx) {
  const skip = ctx.skipFor?.(section), all = shownArticles(section, articles, ctx.general, skip, Infinity), shown = all.slice(0, Math.max(1, section.maxItems));
  if (!shown.length) return h('div', { class: 'hint' }, section.kind === 'top' ? (articles.length ? 'Aucun article ne correspond aux filtres.' : t('Aucune nouvelle n’est reprise par au moins {0} médias pour le moment.', section.top.min)) : !articles.length ? 'Aucun article pour le moment.'
    : shownArticles(section, articles, ctx.general).length ? "Ses articles figurent tous dans d'autres sections." : 'Aucun article ne correspond aux filtres.');
  const layout = section.feed.layout, rest = all.length - shown.length;
  return [h('div', { class: `rows${layout === 'grid' ? ' grid' : ''}` }, shown.map((a, i) => articleRow(a, layout === 'headline' ? (i === 0 ? 'headline' : 'list') : layout, section, ctx))),
    rest > 0 && ctx.browse && h('button', { class: 'see-all', 'data-act': 'all', 'aria-label': t('Tout voir dans la section {0}', t(section.title)), onClick: () => ctx.browse(section) }, h('span', {}, 'Tout voir'), h('small', {}, raw(tn(rest, '{0} autre', '{0} autres'))))];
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
const ROSE = { fr: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'], en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] };
/** « Vent NO » : d'où il souffle. */
const windLabel = (degrees) => (degrees == null ? t('Vent') : t('Vent {0}', (ROSE[document.documentElement.lang] ?? ROSE.fr)[Math.round(degrees / 45) % 8]));
const step = (value, limits, labels) => t(labels[limits.filter((x) => value >= x).length]);
const uvLabel = (uv) => step(Math.round(uv), [3, 6, 8, 11], ['UV faible', 'UV modéré', 'UV élevé', 'UV très élevé', 'UV extrême']);
const airLabel = (aqi) => step(aqi, [51, 101, 151, 201, 301], ['Air bon', 'Air acceptable', 'Air médiocre', 'Air mauvais', 'Air très mauvais', 'Air dangereux']);
/** Part d'eau d'une quantité de précipitations qui n'est pas de la neige : sept centimètres de neige donnent un centimètre d'eau. */
const rainOf = (h, metric) => Math.max(0, h.water - (metric ? (h.snow * 10) / 7 : h.snow / 7));
/** Quantité à montrer, ou vide si elle est négligeable : « 12 cm » de neige, sinon « 8 mm » de pluie. */
function amounts({ rain, snow }, w) {
  const metric = w.waterUnit === 'mm', least = metric ? { snow: 0.5, rain: 1 } : { snow: 0.2, rain: 0.04 };
  const said = (value, unit) => `${fmt.number(value, metric ? (value < 10 && unit === 'cm' ? 1 : 0) : value < 1 ? 2 : 1)} ${unit === 'po' && document.documentElement.lang === 'en' ? 'in' : unit}`;
  return { snow: snow >= least.snow ? said(snow, w.snowUnit) : '', rain: rain >= least.rain ? said(rain, w.waterUnit) : '' };
}

function alertView(a, tz) {
  const color = alertColor(a), facts = [a.impact && t('Conséquences : {0}', a.impact), a.confidence && t('Certitude : {0}', a.confidence)].filter(Boolean).join(' · ');
  return h('details', { class: `alert ${a.color ?? 'grey'}` },
    h('summary', {}, icon('warning'), h('span', {}, h('b', {}, raw(a.name), color && h('i', { class: 'alert-color' }, raw(color))), a.until && h('small', {}, t("jusqu'à {0}", fmt.dayTime(a.until, tz)))), icon('down', 'chevron')),
    facts && h('p', { class: 'facts' }, raw(facts)), h('p', {}, raw(a.text || a.summary)));
}

/** Pluie ou neige des deux prochaines heures, par quart d'heure. Rien à montrer par temps sec. */
function soonView(w, metric, now) {
  const steps = (w.soon ?? []).filter((x) => x.time + 15 * 60e3 > now).slice(0, 8).map((x) => ({ time: x.time, mm: x.water * (metric ? 1 : 25.4), cm: x.snow * (metric ? 1 : 2.54) })), wet = (x) => x.mm >= 0.1;
  if (steps.length < 4 || !steps.some(wet)) return null;
  const snowy = steps.reduce((n, x) => n + x.cm, 0) >= 0.2, first = steps.findIndex(wet), dry = steps.findIndex((x, i) => i > first && !wet(x));
  const until = (i) => fmt.duration(Math.max(5, Math.round((steps[i].time - now) / 3e5) * 5) * 60);
  const text = first > 0 ? t(snowy ? 'Neige dans {0}' : 'Pluie dans {0}', until(first)) : dry > 0 ? t(snowy ? 'Neige pendant encore {0}' : 'Pluie pendant encore {0}', until(dry)) : t(snowy ? 'Neige pour les deux prochaines heures' : 'Pluie pour les deux prochaines heures');
  return h('div', { class: `w-soon${snowy ? ' snow' : ''}` }, h('div', { class: 'w-amount' }, icon(snowy ? 'w-snow' : 'w-rain', snowy ? 'wi-snow' : 'wi-rain'), h('span', {}, raw(text))),
    h('div', { class: 'w-bars', 'aria-hidden': 'true' }, steps.map((x) => h('i', { title: raw(`${fmt.time(x.time, w.timeZone)} · ${fmt.number(x.mm)} mm`), style: { '--h': wet(x) ? String(Math.max(0.14, Math.min(1, Math.sqrt(x.mm / 2.5))).toFixed(2)) : '0' } }))),
    h('div', { class: 'w-scale', 'aria-hidden': 'true' }, h('span', {}, 'Maint.'), h('span', {}, raw(`+1 ${t('h')}`)), h('span', {}, raw(`+2 ${t('h')}`))));
}
// Lieu montré dans chaque carte qui en a plusieurs : gardé tant que la page reste ouverte.
const placeChoice = new Map();   // id de section -> id du lieu
/** Ce que montre une carte météo : { name, weather, at } du lieu choisi, et `others`, les autres. */
export function weatherShown(section, payload) {
  const o = section.weather, all = [{ id: '', name: o.locationName, weather: payload.weather, at: o }, ...(payload.places ?? []).map((p) => { const at = o.places.find((x) => x.id === p.id); return at && { id: p.id, name: at.name || p.name, weather: p.weather, at }; }).filter(Boolean)];
  const chosen = all.find((x) => x.id === (placeChoice.get(section.id) ?? '')) ?? all[0];
  return { ...chosen, others: all.filter((x) => x !== chosen) };
}
/** Écart avec hier à la même heure, s'il se sent. */
const sinceYesterday = (diff) => (diff == null ? '' : Math.abs(diff) < 1.5 ? t('comme hier') : diff > 0 ? t('{0}° de plus qu’hier', Math.round(diff)) : t('{0}° de moins qu’hier', Math.round(-diff)));
/** Les prochaines heures, la température en courbe. */
function hoursCurve(strip, tz, quantities, inHour) {
  const temps = strip.map((x) => x.temperature), low = Math.min(...temps), high = Math.max(...temps), span = Math.max(6, high - low), middle = (low + high) / 2, n = strip.length;
  const y = (v) => 0.5 - (v - middle) / span, points = strip.map((x, i) => [((i + 0.5) / n) * 100, y(x.temperature) * 100]);
  const line = h('span', { class: 'w-line' });
  const path = points.map(([a, b]) => `${a.toFixed(2)},${b.toFixed(2)}`).join(' ');   // des nombres seulement
  line.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points="${points[0][0].toFixed(2)},140 ${path} ${points.at(-1)[0].toFixed(2)},140"/><polyline points="${path}"/></svg>`;
  const label = (x, i) => (i === 0 ? t('Maint.') : fmt.hour(x.time, tz));
  return h('div', { class: 'w-hours', tabindex: '0', role: 'group', 'aria-label': 'Prévisions horaires' }, h('ul', { class: 'sr-only' }, strip.map((x, i) => h('li', {}, raw([label(x, i), WMO.label(x.code), deg(x.temperature), x.pop >= 20 && fmt.percent(x.pop), inHour(x)].filter(Boolean).join(', '))))),
    h('div', { class: 'w-grid', style: { '--n': String(n) }, 'aria-hidden': 'true' }, strip.map((x, i) => h('small', {}, raw(label(x, i)))), strip.map((x) => h('span', { class: 'w-icon' }, WMO.icon(x.code, x.isDay))),
      h('div', { class: 'w-curve' }, line, strip.map((x, i) => h('b', { style: { '--x': points[i][0].toFixed(2), '--y': points[i][1].toFixed(2) } }, raw(deg(x.temperature))))),
      strip.some((x) => x.pop >= 20) && strip.map((x) => h('em', {}, raw(x.pop >= 20 ? fmt.percent(x.pop) : ''))), quantities && strip.map((x) => h('i', {}, raw(inHour(x))))));
}
function weatherView(section, payload, ctx) {
  const shownPlace = weatherShown(section, payload), w = shownPlace.weather;
  const o = section.weather, tz = w.timeZone, now = Date.now();
  const parts = [];
  // Alertes en vigueur (Environnement Canada), les plus graves d'abord ; un clic déplie le texte complet.
  if (o.showAlerts !== false && w.alerts?.length) parts.push(h('div', { class: 'alerts' }, w.alerts.map((a) => alertView(a, tz))));
  const days = daysAhead(w, now), today = todayOf(w, now);
  parts.push(h('div', { class: 'w-now' }, WMO.icon(w.code, w.isDay),
    h('div', { class: 'w-state' }, h('div', { class: 'w-temp' }, deg(w.temperature)), h('div', { class: 'w-label' }, w.observed?.condition ? raw(w.observed.condition) : WMO.label(w.code)),
      (() => { const said = [w.observed && t('mesuré à {0}', fmt.time(w.observed.at, tz)), o.showYesterday !== false && sinceYesterday(w.yesterday)].filter(Boolean).join(' · '); return said && h('div', { class: 'w-sub', title: w.observed ? raw(t('Station : {0} ({1} km)', w.observed.station, w.observed.km)) : null }, raw(said.charAt(0).toUpperCase() + said.slice(1))); })()),
    today && h('div', { class: 'w-hilo' }, h('span', {}, icon('arrow-up'), ' ', deg(today.high)), h('span', {}, icon('arrow-down'), ' ', deg(today.low)))));

  // Les autres lieux, en une ligne chacun ; un clic montre le sien en entier.
  if (shownPlace.others.length) parts.push(h('div', { class: 'w-places' }, shownPlace.others.map((p) => {
    const day = todayOf(p.weather, now), alert = o.showAlerts !== false && p.weather.alerts?.[0], content = [h('span', { class: 'w-place' }, raw(p.name.split(',')[0]), alert && h('span', { class: `w-flag ${alert.color ?? 'grey'}`, title: raw(alert.name), role: 'img', 'aria-label': raw(alert.name) }, icon('warning'))),
      WMO.icon(p.weather.code, p.weather.isDay), h('b', {}, raw(deg(p.weather.temperature))), day && h('small', {}, raw(`↓ ${deg(day.low)}  ↑ ${deg(day.high)}`))];
    return ctx?.redraw ? h('button', { class: 'w-other', 'data-act': `lieu-${p.id}`, onClick: () => { placeChoice.set(section.id, p.id); ctx.redraw(section.id); } }, content) : h('div', { class: 'w-other' }, content);
  })));
  const hours = w.hours.filter((x) => x.time > now - 3600e3), metric = w.waterUnit !== 'po';
  const soon = o.showSoon !== false && soonView(w, metric, now);
  if (soon) parts.push(soon);
  if (o.showDetails) {
    const sunrise = today?.sunrise ?? w.sunrise, sunset = today?.sunset ?? w.sunset, sunsetNext = sunset && sunrise && now < sunset && now > sunrise;
    // Le soleil couché, c'est le lever de demain qui compte.
    const nextRise = sunrise && now > sunrise ? days.find((d) => d.sunrise > now)?.sunrise ?? sunrise : sunrise;
    const cell = (ic, value, label) => h('div', {}, ic, h('b', {}, raw(value)), h('small', {}, label));
    const gusty = w.windGusts != null && w.windGusts >= w.windSpeed + 10 && w.windGusts >= 25;
    const uv = today?.uv ?? null, air = o.showAir !== false ? w.air : null;
    const cells = [cell(icon('thermo'), deg(w.apparent), 'Ressenti'),
      cell(icon('wind'), `${Math.round(w.windSpeed)} ${w.windUnit}`, gusty ? t('rafales {0}', Math.round(w.windGusts)) : windLabel(w.windDirection)),
      cell(icon('drop'), fmt.percent(w.humidity), 'Humidité'),
      sunset && sunrise && cell(icon('sunset'), fmt.time(sunsetNext ? sunset : nextRise, tz), sunsetNext ? 'Coucher' : 'Lever'),
      uv != null && cell(icon('w-sun'), String(Math.round(uv)), uvLabel(uv)),
      air != null && cell(sfIcon('leaf.fill'), String(air), airLabel(air))].filter(Boolean);
    parts.push(h('div', { class: `w-details n${cells.length}` }, cells));
  }
  if (o.showAmounts !== false && hours.some((x) => x.water != null)) {
    const ahead = hours.filter((x) => x.time < now + 24 * 3600e3), total = amounts({ snow: ahead.reduce((n, x) => n + (x.snow ?? 0), 0), rain: ahead.reduce((n, x) => n + rainOf(x, metric), 0) }, w);
    const said = [total.snow && t('{0} de neige', total.snow), total.rain && t('{0} de pluie', total.rain)].filter(Boolean);
    if (said.length) {
      const text = t('{0} d’ici 24 heures', said.join(t(' et ')));
      parts.push(h('div', { class: 'w-amount' }, icon(total.snow ? 'w-snow' : 'w-rain', total.snow ? 'wi-snow' : 'wi-rain'), h('span', {}, raw(text))));
    }
  }
  const strip = hours.slice(0, o.hourlyCount);
  if (o.showHourly && strip.length) {
    const inHour = (x) => { const a = amounts({ snow: x.snow ?? 0, rain: x.water == null ? 0 : rainOf(x, metric) }, w); return a.snow || a.rain; };
    const quantities = o.showAmounts !== false && strip.some(inHour);
    // Défile de côté : au clavier aussi, donc avec le focus (Safari ne le donne pas de lui-même à ce qui défile).
    if (o.showCurve !== false && strip.length > 3) parts.push(hoursCurve(strip.map((x, i) => (i || now - x.time > 3600e3 ? x : { ...x, temperature: w.temperature })), tz, quantities, inHour));
    else parts.push(h('div', { class: 'w-hours', tabindex: '0', role: 'group', 'aria-label': 'Prévisions horaires' }, strip.map((x, i) => h('div', {},
      h('small', {}, i === 0 ? 'Maint.' : fmt.hour(x.time, tz)), WMO.icon(x.code, x.isDay), h('b', {}, deg(x.temperature)),
      h('em', {}, x.pop >= 20 ? fmt.percent(x.pop) : ''), quantities && h('i', {}, raw(inHour(x)))))));
  }
  const shown = days.slice(0, o.dailyCount);
  if (o.showDaily && shown.length) {
    const low = Math.min(...shown.map((d) => d.low)), high = Math.max(...shown.map((d) => d.high), low + 1), span = high - low;
    const quantity = (d) => { const a = o.showAmounts === false ? {} : amounts({ snow: d.snow ?? 0, rain: d.rain ?? 0 }, w); return [a.snow, a.rain].filter(Boolean); };
    parts.push(h('div', { class: 'w-days' }, shown.map((d) => {
      const a = (d.low - low) / span, b = (d.high - low) / span, width = Math.max(b - a, 0.06), amount = quantity(d);
      const extra = [...amount, d.gusts >= (metric ? 60 : 37) && t('rafales {0}', `${Math.round(d.gusts)} ${w.windUnit}`)].filter(Boolean);
      return h('div', { class: 'w-day', title: extra.length ? raw(extra.join(' · ')) : null, 'aria-label': [t('{0} : {1}, minimum {2}, maximum {3}', fmt.weekday(d.date, tz, 'long'), WMO.label(d.code), deg(d.low), deg(d.high)), ...extra].join(', ') },
        h('span', {}, d === today ? 'Auj.' : fmt.weekday(d.date, tz)), WMO.icon(d.code), amount.length > 1 ? h('em', { class: 'both' }, amount.map((x) => h('span', {}, raw(x)))) : h('em', {}, raw(amount[0] ?? (d.pop >= 20 ? fmt.percent(d.pop) : ''))),
        h('span', { class: 'lo' }, deg(d.low)),
        h('span', { class: 'range' }, h('i', { style: { left: `${a * 100}%`, width: `${width * 100}%`, '--w': `${100 / width}%`, '--x': `${width >= 1 ? 0 : (a / (1 - width)) * 100}%` } })),
        h('span', { class: 'hi' }, deg(d.high)));
    })));
  }
  const buttons = [w.radar && o.showRadar !== false && ctx?.openRadar && h('button', { class: 'btn small', onClick: () => ctx.openRadar({ ...section, weather: { ...o, locationName: shownPlace.name, latitude: shownPlace.at.latitude, longitude: shownPlace.at.longitude } }, w) }, sfIcon('antenna.radiowaves.left.and.right'), 'Radar'),
    w.bulletin && o.showBulletin !== false && ctx?.openBulletin && h('button', { class: 'btn small', onClick: () => ctx.openBulletin(w.bulletin, tz) }, sfIcon('doc.text.fill'), 'Bulletin')].filter(Boolean);
  parts.push(h('div', { class: 'w-foot' }, buttons.length > 0 && h('span', { class: 'w-buttons' }, buttons),
    credit(w.source === 'metno' ? ['MET Norway (Yr)', 'https://www.yr.no/'] : ['Open-Meteo', 'https://open-meteo.com/'], w.radar && ['Environnement Canada', 'https://meteo.gc.ca/'])));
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
  // Aujourd'hui d'abord, puis hier, puis demain : la limite ne doit jamais cacher les matchs du jour. Un match en cours
  // passe avant tous les autres, et compte pour aujourd'hui même s'il a commencé hier soir.
  const today = dayStart(Date.now());
  const dayOf = (game) => (game.state === 'live' ? today : dayStart(game.date));
  const rank = (game) => { const d = Math.round((dayOf(game) - today) / 864e5); return d === 0 ? 0 : (d === -1 ? 1 : 2); };
  const byDate = (a, b) => rank(a) - rank(b) || a.date - b.date;
  const limited = filtered.sort((a, b) => Number(b.state === 'live') - Number(a.state === 'live') || byDate(a, b)).slice(0, Math.max(1, section.maxItems)).sort(byDate);
  const table = standingsView(section, standings);
  if (!limited.length) return h('div', { class: 'rows' }, h('div', { class: 'hint' }, games.length ? 'Aucun match pour vos équipes ces jours-ci.' : 'Aucun match pour le moment.'), table);

  const showLeague = section.sports.leagues.filter((l) => l.enabled).length > 1;
  const out = [];
  let currentDay = null;
  for (const game of limited) {
    const day = dayOf(game);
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
    // Qui a marqué, par équipe : « Suzuki 2, Caufield ».
    const scorers = (side) => { const counts = new Map(); for (const x of game.goals ?? []) if (x.side === side) counts.set(x.short, (counts.get(x.short) ?? 0) + 1); return [...counts].map(([name, n]) => (n > 1 ? `${name} ${n}` : name)).join(', '); };
    const goals = section.sports.showGoals !== false && game.goals?.length > 0 && h('div', { class: 'g-goals', title: raw(game.goals.map((x) => `${x.period} ${x.time} — ${x.name} (${x.away}-${x.home})`).join('\n')) }, ['away', 'home'].map((side) => scorers(side) && h('span', {}, h('b', {}, raw(game[side].abbreviation)), raw(` ${scorers(side)}`))));
    out.push(h(game.link ? 'a' : 'div', { class: 'row', href: game.link, target: '_blank', rel: 'noopener noreferrer' },
      h('div', { class: 'game' }, h('div', { class: 'teams' }, team(game.away, game.home), team(game.home, game.away)),
        h('div', { class: 'g-status' }, status, showLeague && h('small', {}, raw(game.league)))), game.tv?.length > 0 && h('div', { class: 'g-tv', title: 'À la télé' }, icon('tv'), raw(game.tv.join(', '))), goals));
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
  const provided = { osrm: [['OSRM', 'https://project-osrm.org/'], ['© OpenStreetMap', 'https://www.openstreetmap.org/copyright']], tomtom: [['TomTom', 'https://www.tomtom.com/'], ['© OpenStreetMap', 'https://www.openstreetmap.org/copyright']] }[section.commute.provider];
  return [h('div', { class: 'rows' }, results.slice(0, Math.max(1, section.maxItems)).map((r) => {
    const sub = [r.via && t('via {0}', r.via), r.distance > 0 && fmt.distance(r.distance, units)].filter(Boolean).map((x) => `${x} · `).join('');
    const link = mapsLink(section.commute.routes.find((x) => x.id === r.id));
    return h(link ? 'a' : 'div', { class: 'row', href: link, target: '_blank', rel: 'noopener noreferrer', title: link ? "Ouvrir l'itinéraire dans Plans" : null },
      h('div', { class: 'route' }, icon(MODE_ICON[r.mode] ?? 'car'),
        h('div', { class: 'text' }, h('span', { class: 'name' }, r.name ? raw(r.name) : 'Trajet'),
          r.error ? h('small', { class: 'bad' }, r.error) : [
            h('small', {}, raw(sub), h('span', { 'data-arrival': String(r.duration) }, raw(t('arrivée {0}', fmt.time(Date.now() + r.duration * 1000))))),
            r.notices.map((n) => h('small', { class: 'bad' }, icon('warning'), ' ', raw(n))),
            section.commute.showRoads !== false && (r.roads ?? []).map((n) => h('small', { class: `road l${n.level}` }, icon('road'), raw(n.text))),
            section.commute.showAlternates && r.alternates.map((a) =>
              h('small', { class: 'alt' }, a.name ? t('ou via {0} · {1}', a.name, fmt.duration(a.duration)) : t('ou autre itinéraire · {0}', fmt.duration(a.duration)))),
          ]),
        !r.error && h('span', { class: 'dur' }, fmt.duration(r.duration))));
  })), provided && results.some((r) => !r.error) && credit(...provided, results.some((r) => r.roads?.length) && ['Québec 511', 'https://www.quebec511.info/'])];
}

// --- Sorties : films et nouvelles saisons ---
/** Jour d'un épisode : sa date, ou celle de son heure ici. */
const episodeDay = (x) => (x.at ? new Date(x.at).setHours(0, 0, 0, 0) : new Date(`${x.day}T00:00`).getTime());
/** Les séries suivies qui ont un épisode récent ou annoncé ; les autres tiennent en une ligne. */
function showsView(section, shows, day) {
  const today = new Date().setHours(0, 0, 0, 0), code = (x) => t('S{0} É{1}', x.season, x.number);
  const dated = shows.map((x) => { const recent = x.previous && episodeDay(x.previous) >= today - 2 * 864e5 ? x.previous : null, at = recent ?? x.next; return at && { x, at, recent: Boolean(recent), day: episodeDay(at) }; }).filter(Boolean).sort((a, b) => a.day - b.day || (a.at.at ?? 0) - (b.at.at ?? 0));
  const waiting = shows.filter((x) => !dated.some((d) => d.x === x));
  return h('div', { class: 'shows' }, dated.slice(0, Math.max(1, section.maxItems)).map(({ x, at, recent, day: when }) => h(x.link ? 'a' : 'div', { class: 'show', href: x.link, target: '_blank', rel: 'noopener noreferrer' },
    x.image ? h('img', { src: x.image, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onError: (e) => e.target.replaceWith(h('span', { class: 'blank' })) }) : h('span', { class: 'blank' }),
    h('div', {}, h('span', { class: 'a-title' }, raw(x.name)), h('span', { class: 'a-meta' }, raw([code(at), at.name].filter(Boolean).join(' · '))),
      h('span', { class: `a-meta${!recent && when - today < 2 * 864e5 ? ' soon' : ''}` }, raw([recent && when < today ? t('paru {0}', day(when)) : day(when), at.at && when >= today && fmt.time(at.at), x.where].filter(Boolean).join(' · ')))))),
  waiting.length > 0 && h('p', { class: 'a-meta wrap' }, raw(t('Sans date annoncée : {0}', waiting.map((x) => x.name).join(', ')))));
}
function releasesView(section, payload, ctx) {
  const list = payload.releases.slice(0, Math.max(1, section.maxItems)), shows = payload.shows ?? [];
  const day = (ms) => {
    const days = Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400e3);
    return days === 0 ? t("aujourd'hui") : days === 1 ? t('demain') : days === -1 ? t('hier')
      : fmt.date(ms, { day: 'numeric', month: 'short' });
  };
  /** Suivre la série d'une affiche, ou ne plus la suivre. */
  const follow = (r) => {
    const show = Number(/^tv-(\d+)-/.exec(r.id)?.[1]), options = () => (ctx.sectionOf?.(section.id) ?? section).releases, on = section.releases.shows.some((x) => x.show === show);
    if (!show || !ctx.withUndo) return null;
    return h('button', { class: 'icon-btn follow', type: 'button', 'aria-pressed': String(on), title: on ? 'Ne plus suivre' : 'Suivre cette série', 'aria-label': t(on ? 'Ne plus suivre {0}' : 'Suivre {0}', r.title),
      onClick: () => ctx.withUndo(t(on ? 'Série retirée : {0}' : 'Série suivie : {0}', r.title), () => { const o = options(); o.shows = on ? o.shows.filter((x) => x.show !== show) : [...o.shows, followedShow(show, r.title, r.image ?? '')].slice(0, LIMITS.shows); }) }, icon(on ? 'check' : 'plus'));
  };
  return [
    shows.length > 0 && showsView(section, shows, day),
    !list.length && !shows.length && h('div', { class: 'hint' }, 'Aucune sortie dans la période choisie.'),
    list.length > 0 && h('div', { class: 'rows grid posters' }, list.map((r) => h('div', { class: 'poster' }, follow(r), h(r.link ? 'a' : 'div', { class: 'row', href: r.link, target: '_blank', rel: 'noopener noreferrer', title: raw(r.title) },
      h('div', { class: 'tile' },
        h('div', { class: 'tile-img' }, r.image && h('img', { src: r.image, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onError: (e) => e.target.remove() })),
        h('span', { class: 'a-title' }, raw(r.title)),
        h('span', { class: 'a-meta' }, raw([r.kind === 'movie' ? t('Film') : t('Saison {0}', r.season), r.where, r.date && day(r.date)].filter(Boolean).join(' · ')))))))),
    payload.needsKey && h('div', { class: 'note' }, icon('key'), 'Pour afficher aussi les films, ajoutez une clé TMDB dans les réglages de la section.'),
    (list.length > 0 || shows.length > 0) && credit((section.releases.showSeries !== false || shows.length > 0) && ['TVmaze', 'https://www.tvmaze.com/'], section.releases.showMovies !== false && !payload.needsKey && ['TMDB', 'https://www.themoviedb.org/']),
  ];
}

// --- Agenda ---
function calendarView(section, payload, ctx) {
  const o = section.calendar;
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const now = new Date(), today = ymd(now), tomorrow = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  // Journée entière : une date sans fuseau (minuit UTC côté serveur). Sinon, le jour local du début.
  // Un événement commencé avant aujourd'hui (voyage, congé) se range sous aujourd'hui.
  const dayOf = (e) => { const key = e.allDay ? new Date(e.start).toISOString().slice(0, 10) : ymd(new Date(e.start)); return key < today ? today : key; };
  const dayLabel = (key) => (key === today ? t("Aujourd'hui") : key === tomorrow ? t('Demain')
    : fmt.date(Date.parse(`${key}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }));
  // Jour par jour : une journée entière de demain, qui commence à minuit UTC, ne passe pas devant un rendez-vous de ce soir.
  const list = [...payload.events].sort((a, b) => dayOf(a).localeCompare(dayOf(b)) || Number(b.allDay) - Number(a.allDay) || a.start - b.start).slice(0, Math.max(1, section.maxItems)), days = new Map();
  for (const e of list) { const key = dayOf(e); if (!days.has(key)) days.set(key, []); days.get(key).push(e); }
  const several = new Set(payload.events.map((e) => e.calendar)).size > 1, add = ctx.addEvent && canAdd(section) ? (day) => ctx.addEvent(section, day) : null;
  if (o.view === 'month') return monthView(section, { events: payload.events, add, interactive: Boolean(ctx.openEvent) });
  return [
    !list.length && h('div', { class: 'hint' }, 'Rien de prévu dans la période choisie.'),
    [...days].map(([key, events]) => h('div', { class: 'agenda-day' },
      h('h3', { class: key === today ? 'today' : null }, dayLabel(key)),
      events.map((e) => {
        const sub = [several && e.calendar, o.showLocation && placeName(e.location), e.tv?.length > 0 && e.tv.join(', ')].filter(Boolean).join(' · '), open = ctx.openEvent, leave = e.leave && e.leave.at > Date.now() - 10 * 60e3 && e.start > Date.now();
        const content = [h('time', {}, e.allDay ? t('Journée') : (dayOf(e) === ymd(new Date(e.start)) ? fmt.time(e.start) : t('En cours'))),
          h('span', { class: 'agenda-text' }, h('span', { class: 'a-title' }, e.title ? raw(e.title) : '(sans titre)'), sub && h('span', { class: 'a-meta' }, raw(sub)), e.weather && h('span', { class: 'a-meta wx', title: WMO.label(e.weather.code) }, WMO.icon(e.weather.code, new Date(e.start).getHours() >= 6 && new Date(e.start).getHours() < 20), raw(` ${deg(e.weather.temp)}${e.weather.rain >= 30 ? ` · ${t('{0} % de risque de pluie', e.weather.rain)}` : ''}`)), leave && h('span', { class: `a-meta leave${e.leave.at < Date.now() + 10 * 60e3 ? ' now' : ''}` }, icon('car'), raw(e.leave.at <= Date.now() ? t('Partez maintenant') : t('Partir à {0}', fmt.time(e.leave.at)))))];
        const title = e.allDay ? null : `${fmt.time(e.start)} – ${fmt.time(e.end)}`;
        return h('div', { class: `agenda-row${!e.allDay && e.end < Date.now() ? ' past' : ''}`, style: { '--c': e.colorHex || section.colorHex } },
          open ? h('button', { class: 'agenda-open', title, 'aria-haspopup': 'dialog', onClick: () => open(e) }, content) : h('div', { class: 'agenda-open', title }, content),
          open && joinable(e) && joinLink(e));
      }))),
    payload.events.length > list.length && h('div', { class: 'a-meta more' }, tn(payload.events.length - list.length, 'et {0} autre', 'et {0} autres')),
    (ctx.openMonth || add) && h('div', { class: 'card-buttons' }, ctx.openMonth && h('button', { class: 'btn small', 'data-act': 'mois', onClick: () => ctx.openMonth(section, payload.events, add) }, icon('calendar'), 'Mois'), add && h('button', { class: 'btn small', 'data-act': 'ajouter', onClick: () => add(null) }, icon('plus'), 'Ajouter')),
  ];
}

// --- Home Assistant ---
const HASS_STATES = { on: 'Allumé', off: 'Éteint', open: 'Ouvert', closed: 'Fermé', opening: 'Ouverture…', closing: 'Fermeture…', locked: 'Verrouillé', unlocked: 'Déverrouillé',
  locking: 'Verrouillage…', unlocking: 'Déverrouillage…', jammed: 'Bloqué', home: 'À la maison', not_home: 'Absent', unavailable: 'Indisponible', unknown: 'Inconnu', cleaning: 'Nettoyage', docked: 'À la base',
  returning: 'Retour à la base', paused: 'En pause', idle: 'Inactif', active: 'Actif', playing: 'Lecture en cours', buffering: 'Chargement', standby: 'En veille', heat: 'Chauffage', cool: 'Climatisation',
  heat_cool: 'Automatique', auto: 'Automatique', dry: 'Déshumidification', fan_only: 'Ventilation', error: 'Erreur', charging: 'En charge', armed_home: 'Armée (présent)', armed_away: 'Armée (absent)',
  armed_night: 'Armée (nuit)', armed_vacation: 'Armée (vacances)', arming: 'Armement…', pending: 'En attente', disarming: 'Désarmement…', disarmed: 'Désarmée', triggered: 'Déclenchée',
  above_horizon: 'Levé', below_horizon: 'Couché', mowing: 'Tonte', sunny: 'Ensoleillé', 'clear-night': 'Nuit claire', partlycloudy: 'Partiellement nuageux', cloudy: 'Couvert', rainy: 'Pluie', pouring: 'Pluie forte',
  snowy: 'Neige', 'snowy-rainy': 'Pluie et neige', fog: 'Brouillard', hail: 'Grêle', lightning: 'Orage', 'lightning-rainy': 'Orage', windy: 'Venteux', 'windy-variant': 'Venteux' };
// Capteurs binaires : ce que « on » et « off » veulent dire selon le type de capteur.
const BINARY = { door: ['Ouverte', 'Fermée'], garage_door: ['Ouverte', 'Fermée'], window: ['Ouverte', 'Fermée'], opening: ['Ouvert', 'Fermé'], lock: ['Déverrouillé', 'Verrouillé'],
  motion: ['Mouvement', 'Rien'], occupancy: ['Occupé', 'Libre'], presence: ['Présent', 'Absent'], moisture: ['Fuite', 'Sec'], smoke: ['Fumée', 'Rien'], gas: ['Gaz', 'Rien'],
  carbon_monoxide: ['Monoxyde de carbone', 'Rien'], safety: ['Danger', 'OK'], tamper: ['Sabotage', 'OK'], heat: ['Trop chaud', 'Normale'], cold: ['Trop froid', 'Normale'], sound: ['Bruit', 'Silence'],
  vibration: ['Vibration', 'Rien'], moving: ['En mouvement', 'Immobile'], light: ['Lumière', 'Sombre'], power: ['Sous tension', 'Hors tension'], update: ['Mise à jour offerte', 'À jour'],
  battery: ['Faible', 'Normale'], battery_charging: ['En charge', 'Pas en charge'], connectivity: ['Connecté', 'Déconnecté'], problem: ['Problème', 'OK'], plug: ['Branché', 'Débranché'], running: ['En marche', 'Arrêté'] };
const ALERTING = new Set(['door', 'garage_door', 'window', 'opening', 'lock', 'motion', 'heat', 'cold', 'battery', 'problem']);
/** Ce qui demande d'agir tout de suite : en rouge. */
const DANGEROUS = new Set(['moisture', 'smoke', 'gas', 'carbon_monoxide', 'safety', 'tamper']);

/** Valeur d'un capteur : une décimale pour une température ou un pourcentage ; ailleurs, d'autant plus que le nombre est petit (0,0657 $/kWh). */
function hassNumber(value, unit) {
  const size = Math.abs(value), usual = /^(°[CF]|%|K)$/.test(unit);
  return fmt.number(value, usual ? 1 : size >= 1000 ? 0 : size >= 10 || size === 0 ? 1 : size >= 1 ? 2 : size >= 0.1 ? 3 : 4);
}
const hassState = (state) => (HASS_STATES[state] ? t(HASS_STATES[state]) : state);
function hassValue(e) {
  if (e.domain === 'binary_sensor' && BINARY[e.deviceClass] && (e.state === 'on' || e.state === 'off')) return t(BINARY[e.deviceClass][e.state === 'on' ? 0 : 1]);
  if (e.domain === 'update' && (e.state === 'on' || e.state === 'off')) return t(BINARY.update[e.state === 'on' ? 0 : 1]);
  if (e.domain === 'climate') return [e.current != null && `${fmt.number(e.current, 1)}°`, hassState(e.state)].filter(Boolean).join(' · ');

  if (e.domain === 'todo') return tn(Number(e.state) || 0, '{0} à faire', '{0} à faire');
  if (e.domain === 'media_player') return e.media || hassState(e.state);
  if (e.domain === 'camera') return '';
  if (e.deviceClass === 'timestamp' && Date.parse(e.state)) return `${fmt.date(Date.parse(e.state), { day: 'numeric', month: 'short' })}, ${fmt.time(Date.parse(e.state))}`;
  // Valeur numérique : arrondie, avec son unité. Sinon l'état, traduit quand il est connu.
  if (e.state !== '' && Number.isFinite(Number(e.state)) && !['scene', 'button', 'input_button'].includes(e.domain)) {
    const value = hassNumber(Number(e.state), e.unit);
    return e.unit === '%' ? fmt.percent(value) : `${value}${e.unit ? ` ${e.unit}` : ''}`;
  }
  const label = hassState(e.state);
  if (e.domain === 'cover' && e.level != null && e.level > 0 && e.level < 100) return `${label} · ${fmt.percent(e.level)}`;
  return e.battery != null && ['vacuum', 'lawn_mower'].includes(e.domain) ? `${label} · ${fmt.percent(Math.round(e.battery))}` : label;
}

/** Courbe des dernières 24 heures d'un capteur. */
function curveView(values, name) {
  const low = Math.min(...values), span = Math.max(...values) - low || 1, text = t('{0}, dernières 24 heures : de {1} à {2}', name, fmt.number(low, 1), fmt.number(low + span, 1));
  const points = values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(1)},${(22 - ((v - low) / span) * 20).toFixed(1)}`).join(' ');
  const el = h('span', { class: 'ha-curve', role: 'img', 'aria-label': raw(text), title: raw(text) });
  el.innerHTML = `<svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><polyline points="${points}"/></svg>`;   // des nombres seulement
  return el;
}

/** Commandes d'une entité : { control (à droite de la valeur), extra (ligne du dessous) }. `send(command, value)` les envoie. */
function hassControls(e, name, send) {
  const button = (ic, label, command, value) => h('button', { class: 'icon-btn ha-btn', title: label, 'aria-label': raw(t('{0} : {1}', name, t(label))), onClick: (ev) => { ev.currentTarget.disabled = true; send(command, value); } }, icon(ic));
  const slider = (value, label, command, { min = 0, max = 100, step = 1, unit = '%' } = {}) => {
    const shown = (v) => (unit === '%' ? fmt.percent(Math.round(v)) : `${hassNumber(Number(v), unit)}${unit ? ` ${unit}` : ''}`), out = h('output', {}, raw(shown(value)));
    const held = (on) => (ev) => ev.currentTarget.toggleAttribute('data-held', on);   // la carte n'est pas redessinée sous le doigt
    return h('div', { class: 'ha-extra' }, h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(value), 'aria-label': raw(t('{0} : {1}', name, t(label))),
      onPointerdown: held(true), onPointerup: held(false), onPointercancel: held(false), onInput: (ev) => { out.textContent = shown(ev.target.value); }, onChange: (ev) => send(command, Number(ev.target.value)) }), out);
  };
  const choose = (options, current, label, command, say = (x) => x) => h('div', { class: 'ha-extra' }, h('select', { class: 'field', 'aria-label': raw(t('{0} : {1}', name, t(label))), onChange: (ev) => send(command, ev.target.value) },
    options.map((x) => h('option', { value: x, selected: x === current }, raw(say(x))))));
  const main = (ev) => { ev.currentTarget.disabled = true; send(); };
  const flip = () => h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: e.state === 'on', 'aria-label': raw(name), onChange: main });
  const group = (...items) => h('span', { class: 'ha-group' }, items.filter(Boolean));
  if (e.domain === 'light') return { control: flip(), extra: e.dims && e.state === 'on' && e.level != null && slider(e.level, 'Intensité', 'level', { min: 1 }) };
  if (e.domain === 'fan') return { control: flip(), extra: e.dims && e.state === 'on' && slider(e.level ?? 0, 'Vitesse', 'level') };
  if (e.domain === 'cover') return { control: group(button('up', 'Ouvrir', 'open'), e.stops && button('stop', 'Arrêter', 'stop'), button('down', 'Fermer', 'close')) };
  if (e.domain === 'climate') {
    const step = e.step || 0.5, set = (delta) => send('target', Math.min(e.max ?? 100, Math.max(e.min ?? -50, Number((Math.round((e.target + delta) / step) * step).toFixed(3)))));
    const bump = (ic, label, delta) => h('button', { class: 'icon-btn ha-btn', title: label, 'aria-label': raw(t('{0} : {1}', name, t(label))), onClick: (ev) => { ev.currentTarget.disabled = true; set(delta); } }, icon(ic));
    return { control: e.target != null && group(bump('minus', 'Baisser la consigne', -step), h('b', { class: 'ha-target', title: 'Consigne' }, raw(`${fmt.number(e.target, 1)}°`)), bump('plus', 'Monter la consigne', step)),
      extra: e.modes?.length > 1 && choose(e.modes, e.state, 'Mode', 'mode', hassState) };
  }
  if (e.domain === 'vacuum' || e.domain === 'lawn_mower') {
    const busy = ['cleaning', 'mowing'].includes(e.state);
    return { control: group(busy ? e.pauses && button('pause', 'Pause', 'pause') : e.starts && button('play', 'Démarrer', 'start'), e.docks && !['docked', 'returning'].includes(e.state) && button('base', 'Retour à la base', 'dock')) };
  }
  if (e.domain === 'media_player') return { control: group(e.plays && button(e.state === 'playing' ? 'pause' : 'play', e.state === 'playing' ? 'Pause' : 'Lire', 'play'), e.skips && button('right', 'Suivant', 'next')),
    extra: e.level != null && !['off', 'standby'].includes(e.state) && slider(e.level, 'Volume', 'level') };
  if ((e.domain === 'number' || e.domain === 'input_number') && e.min != null && e.max > e.min) return { extra: slider(Number(e.state), 'Valeur', 'value', { min: e.min, max: e.max, step: e.step || 1, unit: e.unit }) };
  if ((e.domain === 'select' || e.domain === 'input_select') && e.options?.length) return { extra: choose(e.options, e.state, 'Choix', 'option', hassState) };
  if (!e.action) return {};
  return { control: e.action === 'toggle' ? flip() : h('button', { class: 'btn small', onClick: main, 'aria-label': raw(t('{0} : {1}', name, t('Lancer'))) }, 'Lancer') };
}

function hassView(section, payload, ctx) {
  const names = new Map(section.hass.entities.map((x) => [x.id, x.name]));
  const canAct = section.hass.allowControl !== false && ctx.callEntity;
  const list = payload.entities.slice(0, Math.max(1, section.maxItems));
  return h('div', { class: 'ha-rows' }, list.map((e) => {
    // Une scène ou un bouton qui n'a jamais servi est « unknown » : il peut l'être quand même.
    const passive = ['scene', 'script', 'button', 'input_button'].includes(e.domain);
    const name = names.get(e.id)?.trim() || e.name, off = e.state === 'unavailable' || (e.state === 'unknown' && !passive);
    const { control, extra } = canAct && !off ? hassControls(e, name, (command, value) => ctx.callEntity(section, e.entity, command, value)) : {};
    const on = e.domain === 'binary_sensor' && e.state === 'on', danger = on && DANGEROUS.has(e.deviceClass), warn = on && !danger && ALERTING.has(e.deviceClass);
    if (e.domain === 'todo' && e.items && !off) return todoView(section, e, name, ctx);
    // Une valeur déjà montrée par son réglage, sur la ligne du dessous, n'est pas répétée.
    const value = (passive && control) || (extra && ['number', 'input_number', 'select', 'input_select'].includes(e.domain)) ? ''
      : extra && e.domain === 'climate' && e.current != null ? `${fmt.number(e.current, 1)}°` : hassValue(e);
    return h('div', { class: `ha-row${off ? ' off' : ''}` }, h('span', { class: 'ha-name' }, raw(name)), e.curve && section.hass.showHistory !== false && curveView(e.curve, name),
      value && h('span', { class: `ha-value${danger ? ' danger' : warn ? ' warn' : e.state === 'on' ? ' on' : ''}` }, raw(value)), control, extra,
      e.domain === 'camera' && !off && ctx.cameraURL && cameraView(section, e, name, payload.updatedAt, ctx));
  }));
}
/** À l'écran, ou presque. Une image que personne ne regarde n'est pas redemandée : quatre caméras au bas de la page coûteraient cher en données. */
const near = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > -300 && r.top < innerHeight + 300; };
/** Liste de tâches de Home Assistant : ses éléments, à cocher, à ajouter et à retirer si elle le permet. */
function todoView(section, e, name, ctx) {
  const send = ctx.callEntity && section.hass.allowControl !== false ? (command, value) => ctx.callEntity(section, e.entity, command, value) : null;
  const todo = e.items.filter((x) => !x.done), done = e.items.filter((x) => x.done), today = new Date().setHours(0, 0, 0, 0);
  const due = (x) => {
    const at = x.due ? Date.parse(x.due.length === 10 ? `${x.due}T23:59:59` : x.due) : NaN;
    return Number.isFinite(at) && h('small', { class: !x.done && at < (x.due.length === 10 ? today : Date.now()) ? 'bad' : null }, raw(fmt.date(at, { day: 'numeric', month: 'short' })));
  };
  const row = (x) => h('div', { class: `note-row${x.done ? ' done' : ''}` },
    h('label', {}, h('input', { type: 'checkbox', checked: x.done, disabled: !send || !e.edits, 'aria-label': raw(x.text), onChange: (ev) => { ev.currentTarget.disabled = true; send('check', { uid: x.uid, done: ev.currentTarget.checked }); } }), h('span', {}, withLinks(x.text)), due(x)),
    send && e.removes && h('button', { class: 'icon-btn note-remove', title: 'Retirer', 'aria-label': t('Retirer {0}', x.text), onClick: (ev) => { ev.currentTarget.disabled = true; send('remove', { uid: x.uid }); } }, icon('close')));
  return h('div', { class: 'ha-todo notes' }, h('div', { class: 'ha-todo-head' }, h('span', { class: 'ha-name' }, raw(name)), h('small', {}, raw(String(todo.length)))), todo.slice(0, 60).map(row),
    send && e.adds && addForm((text, input) => { input.value = ''; send('add', text); }, 255, t('Ajouter à {0}', name), { 'data-act': `ajouter-${e.entity}` }),
    done.length > 0 && h('div', { class: 'note-done' }, done.slice(0, 10).map(row), send && e.removes && h('button', { class: 'btn small', onClick: (ev) => { ev.currentTarget.disabled = true; send('clear', null); } }, tn(done.length, 'Retirer l’élément coché', 'Retirer les {0} éléments cochés'))));
}
const cameras = new Map();   // « section|entité » -> { img, url } : l'image affichée ; { wanted, make } : la suivante, prise quand on la verra
/** Image d'une caméra. L'ancienne reste en place jusqu'à ce que la nouvelle soit arrivée : la carte ne se replie pas. */
function cameraView(section, e, name, at, ctx) {
  const key = `${section.id}|${e.entity}`, url = ctx.cameraURL(section, e.entity, at), view = cameras.get(key) ?? { img: null, url: '', wanted: '', make: null };
  const make = (lazy) => {
    const next = h('img', { class: 'ha-camera', src: url, alt: raw(name), loading: lazy ? 'lazy' : null,
      onLoad: () => { if (view.url === url && view.img !== next) { view.img.replaceWith(next); view.img = next; } },
      onError: () => { if (view.url === url) { cameras.delete(key); (view.img.closest('.picture') ?? view.img).remove(); } } });
    return next;
  };
  if (view.url !== url && view.wanted !== url) {
    if (view.img?.complete && view.img.naturalWidth > 0) { Object.assign(view, { wanted: url, make }); requestAnimationFrame(refreshCameras); }
    else Object.assign(view, { url, wanted: '', img: make(true) });
    cameras.set(key, view);
  }
  // En grand, l'image est redemandée toutes les dix secondes.
  return ctx.openPicture ? h('button', { class: 'picture', 'aria-label': raw(t('Voir en grand : {0}', name)), onClick: () => ctx.openPicture(name, view.img.src, (now) => ctx.cameraURL(section, e.entity, Math.floor(now / 10e3)), 10) }, view.img) : view.img;
}
function refreshCameras() {
  for (const view of cameras.values()) {
    if (!view.wanted || !view.img.isConnected || !near(view.img)) continue;
    Object.assign(view, { url: view.wanted, wanted: '' });
    view.make(false);
  }
}

// --- Bourse et devises ---
function stocksView(section, payload) {
  const lang = document.documentElement.lang, curves = Boolean(section.stocks.curve);
  const price = (q) => formatter(Intl.NumberFormat, lang, { minimumFractionDigits: 2, maximumFractionDigits: q.price < 10 ? 4 : 2 }).format(q.price);
  return h('div', { class: 'rows' }, payload.quotes.slice(0, Math.max(1, section.maxItems)).map((q) => {
    const up = q.change > 0, flat = !q.change;
    const pct = q.changePct == null ? '' : `${up ? '+' : flat ? '' : '−'}${fmt.percent(formatter(Intl.NumberFormat, lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(q.changePct)))}`;
    return h('a', { class: 'row', href: `https://finance.yahoo.com/quote/${encodeURIComponent(q.symbol)}`, target: '_blank', rel: 'noopener noreferrer',
      title: q.time ? t('Cours de {0}', fmt.ago(q.time)) : null },
    h('div', { class: `quote${curves ? ' drawn' : ''}` }, h('div', { class: 'text' }, h('span', { class: 'name' }, raw(q.name)), h('small', {}, raw([q.symbol, q.currency].filter(Boolean).join(' · ')))),
      curves && (q.curve ? sparkline(q.curve.points, { base: q.curve.base, tone: q.curve.points.at(-1)[1] >= (q.curve.base ?? q.curve.points[0][1]) ? 'up' : 'down', label: section.stocks.curve === '1mo' ? t('Le dernier mois') : t('La séance') }) : h('span', { class: 'spark' })),
      h('b', {}, price(q)),
      section.stocks.showChange !== false && pct && h('span', { class: `delta ${flat ? 'flat' : up ? 'up' : 'down'}`, 'aria-label': t(up ? 'en hausse de {0}' : flat ? 'inchangé' : 'en baisse de {0}', pct.replace(/^[+−]/, '')) }, pct)));
  }));
}

// --- Liens et services ---
/** « depuis 12 min » : durée écoulée, en clair. */
const lasting = (since) => { const min = Math.round((Date.now() - since) / 60e3); return min < 60 ? t('{0} min', Math.max(1, min)) : min < 2880 ? `${Math.round(min / 60)} h` : t('{0} jours', Math.round(min / 1440)); };
function linksView(section, payload, ctx) {
  const o = section.links, states = new Map((payload.links ?? []).map((x) => [x.id, x]));
  const list = o.items.filter((x) => x.enabled !== false && x.url.trim()).slice(0, Math.max(1, section.maxItems));
  if (!list.length) return h('div', { class: 'hint' }, 'Ajoutez vos adresses dans les réglages de la section.');
  const said = (x) => (!x ? '' : x.state === 'down' ? [x.error, x.since && t('depuis {0}', lasting(x.since))].filter(Boolean).join(' · ') : [x.note, x.ms != null && `${x.ms} ms`].filter(Boolean).join(' · '));
  const label = { up: 'En ligne', warn: 'À surveiller', down: 'Ne répond pas' };
  return h('div', { class: `links ${o.layout}` }, list.map((item) => {
    const url = completeURL(item.url), name = item.name.trim() || url.replace(/^https?:\/\/(www\.)?|\/.*$/g, ''), at = states.get(item.id), detail = said(at);
    const letter = () => h('span', { class: 'link-letter', style: { '--c': section.colorHex } }, raw([...name][0]?.toUpperCase() ?? '?'));
    const picture = item.icon ? h('span', { class: 'link-letter', style: { '--c': section.colorHex } }, sfIcon(item.icon))
      : h('img', { class: 'link-icon', src: ctx.iconURL(section, item), alt: '', loading: 'lazy', onError: (e) => e.target.replaceWith(letter()) });
    return h('a', { class: `link-tile${at?.state === 'down' ? ' down' : ''}`, href: /^https?:\/\//i.test(url) ? url : null, target: '_blank', rel: 'noopener noreferrer', title: raw([name, at && t(label[at.state]), detail].filter(Boolean).join(' · ')) },
      picture, h('span', { class: 'link-name' }, raw(name)), o.layout === 'list' && detail && h('small', {}, raw(detail)),
      at && h('i', { class: `status-dot ${at.state}`, role: 'img', 'aria-label': raw([t(label[at.state]), detail].filter(Boolean).join(' : ')) }));
  }));
}

// --- Pages suivies (voir lib/pages.js) ---
/** Chaque page : depuis quand elle n'a pas changé, ou son dernier changement, avec les lignes apparues et disparues. */
function watchView(section, payload) {
  const list = payload.pages.slice(0, Math.max(1, section.maxItems));
  if (!list.length) return h('div', { class: 'hint' }, 'Ajoutez une page dans les réglages de la section.');
  return h('div', { class: 'rows watch' }, list.map((p) => {
    const url = /^https?:\/\//i.test(p.url) ? p.url : null, fresh = p.changedAt && Date.now() - p.changedAt < 864e5;
    const status = p.changedAt ? t('Changée {0}', fmt.ago(p.changedAt)) : p.since ? t('Inchangée depuis {0}', lasting(p.since)) : t('Première lecture à venir');
    const shown = p.changedAt ? [...p.added.slice(0, 3).map((x) => ['add', x]), ...p.removed.slice(0, 2).map((x) => ['del', x])] : [];
    const rest = p.added.length + (p.more ?? 0) + p.removed.length - shown.length;
    return h('div', { class: 'row watch-page' },
      h(url ? 'a' : 'span', { class: 'a-title', href: url, target: '_blank', rel: 'noopener noreferrer' }, raw(p.name)),
      h('span', { class: 'a-meta' }, fresh && h('span', { class: 'new-pill' }, 'Nouveau'), raw(status), p.error && [' · ', h('span', { class: 'watch-error' }, icon('warning'), ' ', raw(p.error))]),
      shown.map(([kind, text]) => h('span', { class: `watch-line ${kind}`, title: raw(text) }, h('span', { class: 'sr-only' }, kind === 'add' ? 'Ajouté : ' : 'Retiré : '), raw(text))),
      p.changedAt && rest > 0 && h('span', { class: 'watch-line more' }, raw(tn(rest, '… et {0} autre ligne', '… et {0} autres lignes'))));
  }));
}

// --- Hydro-Québec ---
const HYDRO_CAUSES = { equipment: 'Bris d’équipement', weather: 'Conditions météorologiques', accident: 'Accident ou incident', trees: 'Dommages dus à la végétation', animal: 'Dommages dus à un animal' };
const HYDRO_STATES = { A: 'Travaux assignés', R: 'Équipe en route', L: 'Équipe au travail' };
function hydroView(section, payload, ctx) {
  const o = section.hydro, { outages, planned, peaks } = payload.hydro, limit = Math.max(1, section.maxItems), now = Date.now();
  const midnight = new Date().setHours(0, 0, 0, 0), far = (ms) => Math.round((new Date(ms).setHours(0, 0, 0, 0) - midnight) / 864e5);
  const day = (ms) => (far(ms) === 0 ? t("Aujourd'hui") : far(ms) === 1 ? t('Demain') : fmt.date(ms, { weekday: 'short', day: 'numeric', month: 'short' }));
  const moment = (ms) => (far(ms) === 0 ? fmt.time(ms) : `${fmt.date(ms, { weekday: 'short', day: 'numeric', month: 'short' })}, ${fmt.time(ms)}`);
  const span = (a, b) => (far(a) === far(b) ? `${day(a)}, ${fmt.time(a)} – ${fmt.time(b)}` : `${day(a)}, ${fmt.time(a)} – ${moment(b)}`);
  const here = (x) => x.inside && o.precise, where = (x) => (here(x) ? t('à votre adresse') : t('à {0} km', fmt.number(x.km))), clients = (n) => n > 0 && t(n > 1 ? '{0} clients' : '{0} client', fmt.number(n, 0));
  const row = (color, title, details) => h('div', { class: 'agenda-row', style: { '--c': color } }, h('div', { class: 'agenda-open' }, h('span', { class: 'agenda-text' }, h('span', { class: 'a-title' }, raw(title)), h('span', { class: 'a-meta wrap' }, raw(details.filter(Boolean).join(' · ').replace(/(\d+) h (\d\d)/g, '$1\u00a0h\u00a0$2').replace(/(\d) (km|clients?|customers?)\b/g, '$1\u00a0$2'))))));
  const part = (title, list, make, none) => [h('div', { class: 'agenda-day' }, h('h3', {}, title), list.length ? list.slice(0, limit).map(make) : h('div', { class: 'hydro-none' }, icon('check-on'), h('span', {}, raw(none))),
    list.length > limit && h('div', { class: 'a-meta more' }, tn(list.length - limit, 'et {0} autre', 'et {0} autres')))];
  const unplaced = o.latitude === null;
  return [
    unplaced && h('div', { class: 'hint' }, h('p', {}, 'Indiquez votre adresse pour voir les pannes autour de chez vous.'), ctx.configure && h('button', { class: 'btn small', onClick: () => ctx.configure(section) }, icon('pin'), 'Indiquer une adresse')),
    outages && part('Pannes', outages, (x) => row(here(x) ? 'var(--danger)' : x.planned ? 'var(--text3)' : '#F59E0B',
      x.planned ? (here(x) ? t('Interruption planifiée à votre adresse') : t('Interruption planifiée à {0} km', fmt.number(x.km))) : here(x) ? t('Panne à votre adresse') : t('Panne à {0} km', fmt.number(x.km)),
      [clients(x.clients), x.cause && t(HYDRO_CAUSES[x.cause]), x.start && t('depuis\u00a0{0}', moment(x.start)), x.end && x.end > now && t('rétablissement prévu : {0}', moment(x.end)), x.state && t(HYDRO_STATES[x.state])]), t('Aucune panne à moins de {0} km', o.radius)),
    peaks && part('Événements de pointe', peaks, (x) => row(x.start <= now && x.end > now ? 'var(--danger)' : 'var(--accent)', span(x.start, x.end), [x.end <= now ? t('Terminé') : x.start <= now ? t('En cours') : '', t(HYDRO_OFFERS.find(([id]) => id === o.offer)?.[1] ?? '')]), t('Aucun événement annoncé')),
    planned && part('Interruptions planifiées', planned, (x) => row(here(x) ? 'var(--danger)' : 'var(--text3)', span(x.start, x.end), [clients(x.clients), where(x), x.postponed && t('reportée'), x.later && t('remise possible : {0}', moment(x.later))]), t('Aucune à moins de {0} km', o.radius)),
    credit(['Hydro-Québec', 'https://infopannes.hydroquebec.com/']),
  ];
}

// --- Essence ---
function gasView(section, payload, ctx) {
  const o = section.gas, { stations, average, trend, count } = payload.gas;
  if (!stations) return h('div', { class: 'hint' }, h('p', {}, 'Indiquez un lieu pour voir les prix autour de lui.'), ctx.configure && h('button', { class: 'btn small', onClick: () => ctx.configure(section) }, icon('pin'), 'Indiquer un lieu'));
  if (!stations.length) return [h('div', { class: 'hint' }, t('Aucune station à moins de {0} km.', o.radius)), credit(['Régie de l’énergie du Québec', 'https://regieessencequebec.ca/'])];
  const price = (c) => `${fmt.number(c, 1)} ¢`, list = [...stations].sort((a, b) => (o.sort === 'distance' ? a.km - b.km : a.price - b.price || a.km - b.km)).slice(0, Math.max(1, section.maxItems)), lowest = Math.min(...stations.map((s) => s.price));
  const moved = trend && Math.abs(trend.change) >= 0.1 && t(trend.change > 0 ? '{0} de plus que la veille' : '{0} de moins que la veille', price(Math.abs(trend.change)));
  return [h('p', { class: 'gas-head' }, h('b', {}, GAS_TYPES.find(([id]) => id === o.type)?.[1] ?? ''), h('span', {}, raw([t('moyenne {0}', price(average)), moved].filter(Boolean).join(' · ')))),
    h('div', { class: 'rows' }, list.map((s) => h('a', { class: 'row', href: `https://maps.apple.com/?${new URLSearchParams({ q: s.brand || s.name, ll: `${s.latitude},${s.longitude}` })}`, target: '_blank', rel: 'noopener noreferrer', title: raw([s.name, s.address].filter(Boolean).join(' · ')) },
      h('div', { class: 'gas' }, h('div', { class: 'text' }, h('span', { class: 'name' }, raw(s.brand || s.name)), h('small', {}, raw([fmt.distance(s.km * 1000, ctx.general.units), s.address.split(',')[0]].filter(Boolean).join(' · ')))), h('b', { class: s.price === lowest ? 'low' : null }, raw(price(s.price))))))),
    count > list.length && h('div', { class: 'a-meta more' }, tn(count - list.length, 'et {0} autre', 'et {0} autres')),
    credit(['Régie de l’énergie du Québec', 'https://regieessencequebec.ca/'])];
}

// --- Images et caméras ---
const imageSource = (section, item, moment) => {
  if (item.proxy) return `/api/image?${new URLSearchParams({ section: section.id, id: item.id, at: String(moment) })}`;
  const url = completeURL(item.url);
  return /^https?:\/\//i.test(url) ? `${url}${url.includes('?') ? '&' : '?'}_=${moment}` : null;
};
function imageView(section, ctx) {
  const o = section.image, list = o.items.filter((x) => x.enabled !== false && x.url.trim()).slice(0, Math.max(1, section.maxItems));
  if (!list.length) return h('div', { class: 'hint' }, 'Ajoutez une adresse d’image dans les réglages de la section.');
  const moment = Math.floor(Date.now() / (o.seconds * 1000));
  return h('div', { class: 'images' }, list.map((item) => {
    const src = imageSource(section, item, moment), link = completeURL(item.link), name = item.name.trim();
    const img = h('img', { src, alt: name ? raw(name) : 'Image', loading: 'lazy', referrerpolicy: 'no-referrer', 'data-image': `${section.id}|${item.id}`, onError: (e) => e.target.closest('figure').classList.add('broken'), onLoad: (e) => e.target.closest('figure').classList.remove('broken') });
    const broken = h('span', { class: 'broken-note' }, icon('image'), h('span', {}, 'Image indisponible'));
    return h('figure', {}, /^https?:\/\//i.test(link) ? h('a', { href: link, target: '_blank', rel: 'noopener noreferrer' }, img, broken)
      : [ctx.openPicture ? h('button', { class: 'picture', 'aria-label': raw(t('Voir en grand : {0}', name || t('Image'))), onClick: () => ctx.openPicture(name || t(section.title), img.getAttribute('src'), (now) => imageSource(section, item, Math.floor(now / (section.image.seconds * 1000))), section.image.seconds) }, img) : img, broken],
      name && h('figcaption', {}, raw(name)));
  }));
}
/** Remplace chaque image dont le moment est passé. La nouvelle n'apparaît qu'une fois reçue : rien ne clignote. */
export function refreshImages(sectionOf) {
  refreshCameras();
  refreshPhotos(sectionOf);
  for (const img of document.querySelectorAll('img[data-image]')) {
    if (!near(img.closest('figure') ?? img)) continue;
    const [id, itemID] = img.dataset.image.split('|'), section = sectionOf(id), item = section?.image?.items.find((x) => x.id === itemID);
    const src = item && imageSource(section, item, Math.floor(Date.now() / (section.image.seconds * 1000)));
    if (!src || img.dataset.asked === src || img.getAttribute('src') === src) continue;
    img.dataset.asked = src;
    const next = new Image();
    next.referrerPolicy = 'no-referrer';
    next.onload = () => { if (img.dataset.asked === src) img.src = src; };
    next.src = src;
  }
}

// --- Notes et listes ---
/** Note ouverte au clavier pendant que son texte change sur un autre appareil : il y entre, et le curseur garde sa place. */
export function refreshNotes(sectionOf) {
  for (const area of document.querySelectorAll('textarea[data-note]')) {
    const text = sectionOf(area.dataset.note)?.notes?.text, old = area.value;
    if (text === undefined || text === old) continue;
    const [start, end] = [area.selectionStart, area.selectionEnd].map((at) => caretAfter(old, text, at));
    area.value = text;
    area.setSelectionRange(start, end);
  }
}
function notesView(section, ctx) {
  // Les réglages peuvent avoir été repris d'un autre appareil depuis : on écrit toujours dans la section du moment.
  const options = () => (ctx.sectionOf?.(section.id) ?? section).notes, canEdit = Boolean(ctx.edit);
  if (section.notes.mode === 'note') {
    const grow = (area) => { area.style.height = 'auto'; area.style.height = `${area.scrollHeight + 2}px`; };
    const full = h('div', { class: 'hint', role: 'status', hidden: true });
    const tell = (length) => { full.hidden = length < LIMITS.note - 500; full.textContent = full.hidden ? '' : length >= LIMITS.note ? t('Cette note est pleine ({0} caractères).', fmt.number(LIMITS.note, 0)) : tn(LIMITS.note - length, 'Il reste {0} caractère.', 'Il reste {0} caractères.'); };
    const area = h('textarea', { class: 'note-text', 'data-note': section.id, 'aria-label': raw(t(section.title)), placeholder: t('Écrivez ici…'), readonly: !canEdit, spellcheck: 'true', rows: '4', maxlength: String(LIMITS.note),
      onInput: (e) => { options().text = e.target.value.slice(0, LIMITS.note); grow(e.target); tell(e.target.value.length); ctx.edit(); } }, document.createTextNode(section.notes.text));
    requestAnimationFrame(() => { if (area.isConnected) grow(area); });
    tell(section.notes.text.length);
    const found = webAddresses(section.notes.text).slice(0, 6);
    return [area, full, found.length > 0 && h('div', { class: 'note-links' }, found.map((url) => withLinks(url)))];
  }
  const host = h('div', { class: 'notes' });
  const change = (edit, focus = null) => { edit(options()); ctx.edit(); draw(); if (focus) host.querySelector(focus)?.focus(); };
  let editing = null;   // id de l'élément dont on corrige le texte
  /** Monte ou descend un élément parmi ceux à faire. */
  const shift = (item, offset) => change((o) => {
    const todo = o.items.filter((x) => !x.done), other = todo[todo.findIndex((x) => x.id === item.id) + offset];
    if (!other) return;
    const a = o.items.findIndex((x) => x.id === item.id), b = o.items.findIndex((x) => x.id === other.id);
    [o.items[a], o.items[b]] = [o.items[b], o.items[a]];
  });
  /** Ce qui retire s'annule, quelques secondes. */
  const takeAway = (message, edit) => { if (ctx.withUndo) { ctx.withUndo(message, () => edit(options())); draw(); } else change(edit); };
  const remove = (item) => takeAway(t('Retiré : {0}', item.text.slice(0, 40)), (o) => { o.items = o.items.filter((y) => y.id !== item.id); });
  const correct = (item) => { editing = item.id; draw(); const field = host.querySelector('.note-edit'); field?.focus(); field?.select(); };
  const menu = (anchor, item) => {
    const todo = options().items.filter((x) => !x.done), at = todo.findIndex((x) => x.id === item.id);
    openMenu(anchor, [{ label: 'Modifier', icon: icon('edit'), action: () => correct(item) },
      { label: item.due ? 'Changer l’échéance…' : 'Échéance…', icon: icon('clock'), action: () => openDue(item, (due) => change((o) => { const x = o.items.find((y) => y.id === item.id); if (x) Object.assign(x, due); })) },
      at >= 0 && { label: 'Monter', icon: icon('up'), disabled: at === 0, action: () => shift(item, -1) }, at >= 0 && { label: 'Descendre', icon: icon('down'), disabled: at === todo.length - 1, action: () => shift(item, 1) },
      '-', { label: 'Retirer', icon: icon('close'), action: () => remove(item) }]);
  };
  /** Champ qui remplace le texte d'un élément pendant qu'on le corrige. Entrée ou un clic ailleurs valide, Échap annule ; vide, rien ne change. */
  const field = (item) => {
    const input = h('input', { class: 'note-edit', type: 'text', maxlength: String(LIMITS.noteItem), value: item.text, 'aria-label': t('Modifier {0}', item.text), autocomplete: 'off', enterkeyhint: 'done' });
    const done = (keep) => {
      if (editing !== item.id) return;
      editing = null;
      const text = input.value.trim().slice(0, LIMITS.noteItem);
      if (keep && text && text !== item.text) change((o) => { const x = o.items.find((y) => y.id === item.id); if (x) x.text = text; }); else draw();
    };
    input.addEventListener('blur', () => done(true));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); done(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } });
    return input;
  };
  /** Coche un élément. S'il se répète, il est reporté à la fois suivante ; un bandeau permet de revenir en arrière. */
  const tick = (item, done) => {
    const next = done && nextDue(item);
    if (!next) return change((o) => { const x = o.items.find((y) => y.id === item.id); if (x) x.done = done; });
    const put = (o) => { const x = o.items.find((y) => y.id === item.id); if (x) moveDue(x, next); };
    takeAway(t('Fait : {0}. Prochaine fois : {1}', item.text.slice(0, 40), dueText({ ...item, due: next }, fmt)), put);
  };
  const draw = () => {
    const items = options().items, todo = items.filter((x) => !x.done), done = items.filter((x) => x.done);
    const keys = (item) => (e) => {
      if (e.key === 'F2') { e.preventDefault(); correct(item); }
      if (e.altKey && !item.done && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); shift(item, e.key === 'ArrowUp' ? -1 : 1); host.querySelector(`[data-item="${item.id}"] input`)?.focus(); }
    };
    const row = (item) => h('div', { class: `note-row${item.done ? ' done' : ''}`, 'data-item': item.id, onKeydown: canEdit && editing !== item.id ? keys(item) : null },
      canEdit && !item.done && todo.length > 1 && h('span', { class: 'note-grip', title: 'Glisser pour déplacer', 'aria-hidden': 'true', onPointerdown: (e) => dragItem(e, host, (order) => change((o) => {
        const moved = order.map((id) => o.items.find((x) => x.id === id)).filter(Boolean), ids = new Set(order);
        o.items = o.items.map((x) => (ids.has(x.id) ? moved.shift() ?? x : x));
      })) }, icon('grip')),
      editing === item.id ? field(item) : h('div', { class: `note-main${item.due && !item.done ? ' dated' : ''}` },
        h('label', {}, h('input', { type: 'checkbox', checked: item.done, disabled: !canEdit, 'aria-label': raw(item.text), onChange: (e) => tick(item, e.target.checked) }), h('span', {}, withLinks(item.text))),
        item.due && !item.done && h(canEdit ? 'button' : 'div', { class: `due ${dueState(item)}`, ...(canEdit ? { type: 'button', title: 'Changer l’échéance…', onClick: () => openDue(item, (due) => change((o) => { const x = o.items.find((y) => y.id === item.id); if (x) Object.assign(x, due); })) } : {}) }, dueState(item) === 'late' && h('span', { class: 'sr-only' }, 'En retard : '), raw(dueText(item, fmt)), item.repeat && icon('repeat'), item.remind && icon('bell'))),
      canEdit && h('button', { class: 'icon-btn note-more', title: 'Options', 'aria-label': t('Options de {0}', item.text), 'aria-haspopup': 'menu', onClick: (e) => menu(e.currentTarget, item) }, icon('more')),
      canEdit && h('button', { class: 'icon-btn note-remove', title: 'Retirer', 'aria-label': t('Retirer {0}', item.text), onClick: () => remove(item) }, icon('close')));
    const limit = Math.max(1, section.maxItems);
    host.replaceChildren(...[...todo.slice(0, limit).map(row), todo.length > limit && h('div', { class: 'a-meta more' }, tn(todo.length - limit, 'et {0} autre', 'et {0} autres')), !items.length && !canEdit && h('div', { class: 'hint' }, 'Cette liste est vide.'),
      canEdit && addForm((text) => {
        // Liste pleine : les éléments cochés cèdent la place. S'il n'y en a pas, on le dit, sans perdre ce qui est tapé.
        if (options().items.length >= LIMITS.notes && !options().items.some((x) => x.done)) return document.dispatchEvent(new CustomEvent('lookout:notice', { detail: t('Cette liste est pleine : {0} éléments.', LIMITS.notes) }));
        change((o) => { o.items = trimNotes([...o.items, noteItem(text)]); }, '.note-add');
      }, LIMITS.noteItem),
      done.length > 0 && h('div', { class: 'note-done' }, done.slice(0, 30).map(row), canEdit && h('button', { class: 'btn small', onClick: () => takeAway(tn(done.length, '{0} élément retiré', '{0} éléments retirés'), (o) => { o.items = o.items.filter((x) => !x.done); }) }, tn(done.length, 'Retirer l’élément coché', 'Retirer les {0} éléments cochés')))].filter(Boolean));
  };
  draw();
  return host;
}
/** Ligne d'ajout au bas d'une liste. */
const addForm = (add, max = 255, label = 'Ajouter à la liste', extra = {}) => h('form', { class: 'note-form', novalidate: true, onSubmit: (e) => {
  e.preventDefault();
  const text = e.target.querySelector('input').value.trim().slice(0, max);
  if (text) add(text, e.target.querySelector('input'));
} }, icon('plus'), h('input', { class: 'note-add', type: 'text', maxlength: String(max), placeholder: t('Ajouter…'), 'aria-label': label, autocomplete: 'off', enterkeyhint: 'done', ...extra }));
/** Glisse un élément d'une liste par sa poignée, à la souris comme au doigt. `done(ordre)` : les identifiants, dans leur nouvel ordre. */
function dragItem(e, host, done) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  e.preventDefault();
  const row = e.currentTarget.closest('.note-row'), rows = () => [...host.querySelectorAll('.note-row:not(.done)')], order = () => rows().map((x) => x.dataset.item), before = order().join();
  row.setAttribute('data-held', '');   // la carte n'est pas redessinée pendant le geste
  row.classList.add('moving');
  let y = e.clientY, over = false;
  const place = () => {
    const target = rows().find((x) => { const r = x.getBoundingClientRect(); return y < r.top + r.height / 2; }), last = rows().at(-1);
    if (target === row || (target && target.previousElementSibling === row)) return;
    if (target) host.insertBefore(row, target); else if (last !== row) last.after(row);
  };
  // Près du haut ou du bas de l'écran, la page défile toute seule.
  const loop = () => {
    if (over) return;
    const speed = y < 80 ? -9 : y > innerHeight - 90 ? 9 : 0;
    if (speed) { window.scrollBy(0, speed); place(); }
    requestAnimationFrame(loop);
  };
  const move = (ev) => { if (ev.pointerId !== e.pointerId) return; y = ev.clientY; place(); };
  const end = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    over = true;
    for (const [type, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) window.removeEventListener(type, f);
    row.removeAttribute('data-held');
    row.classList.remove('moving');
    if (order().join() === before) return;
    if (ev.type === 'pointerup') done(order()); else done(before.split(','));
  };
  for (const [type, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) window.addEventListener(type, f);
  loop();
}

// --- Courriels non lus ---
function mailView(section, payload) {
  const o = section.mail, { mail } = payload, web = completeURL(o.webmail), href = /^https?:\/\//i.test(web) ? web : null;
  const several = mail.accounts.length > 1, list = mail.messages.slice(0, Math.max(1, section.maxItems));
  return [h('div', { class: 'mail-head' }, h('b', {}, raw(String(mail.unread))), h('span', {}, tn(mail.unread, 'message non lu', 'messages non lus')),
    several && h('small', {}, raw(mail.accounts.map((a) => `${a.name} : ${a.unread}`).join(' · '))), href && h('a', { class: 'btn small', href, target: '_blank', rel: 'noopener noreferrer' }, icon('open'), 'Ouvrir')),
  list.length > 0 && h('div', { class: 'rows' }, list.map((m) => h(href ? 'a' : 'div', { class: 'row', href, target: '_blank', rel: 'noopener noreferrer' }, h('div', { class: 'mail-row' },
    o.showSender !== false && h('span', { class: 'mail-from' }, raw(m.from || '?')), m.date && ago(m.date, 'time'), h('span', { class: 'a-title' }, m.subject ? raw(m.subject) : '(sans objet)'),
    o.showPreview && m.preview && h('span', { class: 'a-summary' }, raw(m.preview)), several && h('span', { class: 'a-meta' }, raw(m.account))))))];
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
      const points = (n) => tn(n, '{0} pt', '{0} pts');
      const notes = g.rows.filter((r) => mine.has(r.teamID) && r.points != null && last.points != null).map((r) => (r.rank <= cut
        ? t('{0} : {1} d’avance sur la {2}e place', r.name, points(r.points - first.points), cut + 1) : t('{0} : à {1} de la {2}e place', r.name, points(last.points - r.points), cut)));
      return notes.length ? h('p', { class: 'st-race' }, notes.map((n) => h('span', {}, raw(n)))) : null;
    };
    const english = document.documentElement.lang === 'en';
    const day = (ms) => fmt.date(ms, { weekday: 'short', day: 'numeric', month: 'short' });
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
  if (payload.private || (ctx.viewing && section.kind === 'notes')) return h('div', { class: 'hint' }, 'Contenu privé : seule cette personne le voit.');
  if (section.kind === 'notes') return notesView(section, ctx);
  if (section.kind === 'image') return imageView(section, ctx);
  if (section.kind === 'search') return searchView(section, ctx);
  if (payload.links) return linksView(section, payload, ctx);
  if (payload.pages) return watchView(section, payload);
  if (payload.wiki) return wikiView(section, payload);
  if (payload.transit) return transitView(section, payload);
  if (payload.mail) return mailView(section, payload);
  if (payload.hydro) return hydroView(section, payload, ctx);
  if (payload.gas) return gasView(section, payload, ctx);
  if (payload.releases) return releasesView(section, payload, ctx);
  if (payload.events) return calendarView(section, payload, ctx);
  if (payload.entities) return hassView(section, payload, ctx);
  if (payload.quotes) return stocksView(section, payload);
  if (payload.tables) return leagueView(section, payload, ctx);
  if (payload.articles) return articleList(section, payload.articles, ctx);
  if (payload.weather) return weatherView(section, payload, ctx);
  if (payload.media) return mediaView(section, payload, ctx);
  if (payload.photos) return photosView(section, payload, ctx);
  if (payload.metrics) return metricsView(section, payload);
  if (payload.games) return sportsView(section, payload.games, ctx, payload.standings);
  if (payload.routes) return commuteView(section, payload.routes, ctx);
  return null;
}
