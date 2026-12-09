// Cartes de la maison : médias, souvenirs, mesures. Et les petites courbes, dont d'autres cartes se servent.
import { h, raw, icon, fmt, t, tn } from './ui.js';
import { getLang } from './i18n.js';
import { metricState, metricText, completeURL, MEDIA_SERVICES, webSearch, searchEngine } from './shared.js';

/**
 * Une petite courbe, sans axes : elle dit le sens et l'allure, les chiffres sont à côté. `points` : [place de 0 à 1, valeur] ;
 * `base` : une ligne de repère ; `tone` : sa couleur.
 */
export function sparkline(points, { base = null, tone = '', label = '', limits = [], zero = false } = {}) {
  const W = 72, H = 26, ys = points.map(([, y]) => y), marks = [...limits, ...(base === null ? [] : [base]), ...(zero ? [0] : [])].filter(Number.isFinite), low = Math.min(...ys, ...marks), high = Math.max(...ys, ...marks), span = high - low || 1;
  const X = (x) => Math.round(x * (W - 2) * 10) / 10 + 1, Y = (y) => Math.round((H - 3 - ((y - low) / span) * (H - 6)) * 10) / 10;
  const line = points.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x)} ${Y(y)}`).join('');
  const el = h('span', { class: `spark ${tone}`, ...(label ? { role: 'img', 'aria-label': raw(label) } : { 'aria-hidden': 'true' }) });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${base === null ? '' : `<path class="base" d="M0 ${Y(base)}H${W}"/>`}${limits.filter(Number.isFinite).map((x) => `<path class="base" d="M0 ${Y(x)}H${W}"/>`).join('')}<path class="area" d="${line}L${X(points.at(-1)[0])} ${H}L${X(points[0][0])} ${H}Z"/><path class="line" d="${line}"/></svg>`;   // des nombres seulement
  return el;
}

const midnight = (ms = Date.now()) => new Date(ms).setHours(0, 0, 0, 0);
const dayName = (ms) => { const days = Math.round((midnight(ms) - midnight()) / 864e5); return days === 0 ? "Aujourd'hui" : days === 1 ? 'Demain' : raw(fmt.date(ms, { weekday: 'long', day: 'numeric', month: 'long' })); };

// --- Médias ---
/** « S2 É4 », « S2 É1 à 8 ». */
function episodesOf({ season, episodes }) {
  if (season === null || season === undefined) return '';
  if (!episodes) return t('Saison {0}', season);
  return episodes.from !== undefined ? t('S{0} É{1} à {2}', season, episodes.from, episodes.to) : episodes.list.length ? t('S{0} É{1}', season, episodes.list.slice(0, 4).join(', ')) : t('Saison {0}', season);
}
const HOW = { cinema: 'Au cinéma', digital: 'En numérique', physical: 'Sur disque' };
const DOWNLOAD_STATES = { paused: 'En pause', queued: 'En attente', importing: 'Importation' };
const REQUESTS = { pending: ['À approuver', 'warn'], approved: ['Acceptée', ''], partial: ['En partie disponible', ''], available: ['Disponible', 'ok'], declined: ['Refusée', 'alert'], failed: ['Échouée', 'alert'] };
export function mediaView(section, payload, ctx) {
  const o = section.media, data = payload.media, limit = Math.max(1, section.maxItems);
  const poster = (x) => (x.poster ? x.poster : x.image && !ctx.viewing ? `/api/media/image?${new URLSearchParams({ section: section.id, service: x.service, ref: x.image })}` : null);
  const picture = (x) => { const src = poster(x), blank = () => h('span', { class: 'blank' }); return src ? h('img', { src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onError: (e) => e.target.replaceWith(blank()) }) : blank(); };
  const link = (x, cls, ...content) => h(x.link ? 'a' : 'div', { class: cls, href: x.link, target: '_blank', rel: 'noopener noreferrer' }, ...content);
  const more = (n) => n > 0 && h('div', { class: 'a-meta more' }, tn(n, 'et {0} autre', 'et {0} autres'));
  const has = (type) => o.services.some((x) => x.enabled !== false && type.includes(x.type)), parts = [];

  // Ce qui se télécharge : seulement s'il y a quelque chose. La barre dit où en était le téléchargement à la dernière lecture.
  if (o.showQueue !== false && has(['sonarr', 'radarr', 'bookshelf']) && data.downloads?.length) {
    const list = data.downloads.slice(0, limit);
    const where = (x) => (x.state === 'downloading' ? [x.progress !== null && t('{0} %', fmt.number(Math.floor(x.progress * 100), 0)), x.eta && x.eta > Date.now() && t('fin vers {0}', fmt.time(x.eta))].filter(Boolean).join(' · ')
      : x.state === 'problem' ? x.note || t('À vérifier') : t(DOWNLOAD_STATES[x.state] ?? 'En attente'));
    parts.push(h('section', { class: 'media-part' }, h('h3', {}, 'Téléchargements'), h('div', { class: 'shows' }, list.map((x) => link(x, `show download is-${x.state}`, picture(x),
      h('div', {}, h('span', { class: 'a-title' }, raw(x.title)), h('span', { class: 'a-meta' }, raw([x.kind === 'movie' ? x.year : x.kind === 'book' ? x.author : episodesOf(x), x.name].filter(Boolean).join(' · '))),
        h('span', { class: 'a-meta dl-state' }, raw(where(x))),
        x.progress !== null && x.state !== 'queued' && h('span', { class: 'bar', role: 'progressbar', 'aria-label': raw(t('{0} %', fmt.number(Math.floor(x.progress * 100), 0))), 'aria-valuenow': String(Math.floor(x.progress * 100)), 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('span', { style: { width: `${Math.round(x.progress * 1000) / 10}%` } }))))),
      more(data.downloads.length - list.length))));
  }
  if (o.showUpcoming && has(['sonarr', 'radarr', 'bookshelf'])) {
    const list = data.upcoming.slice(0, limit), rows = [];
    let day = null;
    for (const x of list) {
      if (midnight(x.date) !== day) { day = midnight(x.date); rows.push(h('div', { class: 'day-label' }, dayName(x.date))); }
      rows.push(link(x, 'show', picture(x), h('div', {}, h('span', { class: 'a-title' }, raw(x.title)), h('span', { class: 'a-meta' }, raw([x.kind === 'movie' ? t(HOW[x.how] ?? 'Film') : x.kind === 'book' ? x.author : episodesOf(x), x.name].filter(Boolean).join(' · '))),
        h('span', { class: 'a-meta' }, raw([!x.dateOnly && fmt.time(x.date), x.where].filter(Boolean).join(' · ')))), x.have && h('span', { class: 'have', title: 'Déjà là', role: 'img', 'aria-label': 'Déjà là' }, icon('check-on'))));
    }
    parts.push(h('section', { class: 'media-part' }, h('h3', {}, 'À venir'), list.length ? h('div', { class: 'shows' }, rows, more(data.upcoming.length - list.length)) : h('div', { class: 'a-meta' }, 'Rien d’annoncé pour cette période.')));
  }
  if (o.showRequests && has(['seerr']) && data.requests.length) {
    const list = data.requests.slice(0, Math.min(limit, 6));
    parts.push(h('section', { class: 'media-part' }, h('h3', {}, 'Demandes'), h('div', { class: 'shows' }, list.map((x) => { const [label, tone] = REQUESTS[x.status] ?? REQUESTS.approved; return link(x, 'show', picture(x), h('div', {}, h('span', { class: 'a-title' }, raw(x.title)), h('span', { class: 'a-meta' }, raw([x.year, x.seasons.length > 0 && x.seasons.length < 4 && x.seasons.map((n) => t('Saison {0}', n)).join(', '), x.by].filter(Boolean).join(' · ')))), h('span', { class: `state${tone ? ` is-${tone}` : ''}` }, label)); }), more(data.requests.length - list.length))));
  }
  if (o.showAdded && has(['emby', 'jellyfin'])) {
    const list = data.added.slice(0, limit);
    parts.push(h('section', { class: 'media-part' }, h('h3', {}, 'Ajouts récents'), list.length ? h('div', { class: 'rows grid posters' }, list.map((x) => link(x, 'row', h('div', { class: 'tile' }, h('div', { class: 'tile-img' }, poster(x) && h('img', { src: poster(x), alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onError: (e) => e.target.remove() })),
      // Sous une affiche étroite, la ligne ne se coupe qu'entre ses morceaux : « 2025 · » puis « il y a 2 h ».
      h('span', { class: 'a-title' }, raw(x.title)), h('span', { class: 'a-meta' }, raw([x.kind === 'movie' ? x.year : episodesOf(x), x.date && fmt.ago(x.date)].filter(Boolean).map((part) => String(part).replace(/ /g, ' ')).join(' · '))))))) : h('div', { class: 'a-meta' }, 'Rien de récent.')));
  }
  if (!parts.length) return h('div', { class: 'hint' }, 'Rien à montrer : choisissez quoi afficher dans les réglages de la section.');
  return h('div', { class: 'media' }, h('div', { class: 'media-parts' }, parts));   // côte à côte dans une carte large
}

// --- Souvenirs ---
const turns = new Map();   // id de section -> décalage choisi à la main
const photoURL = (section, x) => `/api/photos/image?${new URLSearchParams({ section: section.id, id: x.id })}`;
function photoAt(section, list, now = Date.now()) {
  const auto = section.photos.seconds ? Math.floor(now / (section.photos.seconds * 1000)) : 0, at = (((auto + (turns.get(section.id) ?? 0)) % list.length) + list.length) % list.length;
  return { photo: list[at], at };
}
const photoText = (x) => { const years = x.year ? new Date().getFullYear() - x.year : 0; return [years > 0 && tn(years, 'Il y a un an', 'Il y a {0} ans'), x.place].filter(Boolean).join(' · '); };
const lists = new Map();   // id de section -> photos de la carte
export function photosView(section, payload, ctx) {
  const list = payload.photos;
  if (!list.length) return h('div', { class: 'hint' }, 'Aucune photo prise un jour comme aujourd’hui, les années passées.');
  lists.set(section.id, list);
  const web = completeURL(section.photos.web || section.photos.url).replace(/\/+$/, ''), open = (x) => (/^https?:\/\//i.test(web) ? `${web}/photos/${x.id}` : null);
  const { photo, at } = photoAt(section, list);
  const img = h('img', { src: photoURL(section, photo), alt: raw(photoText(photo) || t('Photo')), 'data-photo': section.id, onError: (e) => e.target.closest('figure').classList.add('broken'), onLoad: (e) => e.target.closest('figure').classList.remove('broken') });
  const step = (by) => { turns.set(section.id, (turns.get(section.id) ?? 0) + by); refreshPhotos((id) => (id === section.id ? section : null)); };
  const picture = ctx.openPicture ? h('button', { class: 'picture', type: 'button', 'aria-label': 'Voir la photo en grand', onClick: () => { const now = photoAt(section, list).photo; ctx.openPicture(photoText(now) || t('Photo'), photoURL(section, now), () => null, 60); } }, img) : img;
  return h('figure', { class: 'memory' }, picture, h('span', { class: 'broken-note' }, icon('image'), h('span', {}, 'Image indisponible')),
    h('figcaption', {}, h('span', { class: 'memory-text' }, raw(section.photos.showDate !== false ? photoText(photo) : '')), list.length > 1 && h('span', { class: 'memory-turn' }, h('button', { class: 'icon-btn', type: 'button', title: 'Photo précédente', 'aria-label': 'Photo précédente', onClick: () => step(-1) }, icon('left')), h('span', { class: 'memory-at' }, `${at + 1} / ${list.length}`), h('button', { class: 'icon-btn', type: 'button', title: 'Photo suivante', 'aria-label': 'Photo suivante', onClick: () => step(1) }, icon('right'))),
      open(photo) && h('a', { class: 'icon-btn memory-open', href: open(photo), target: '_blank', rel: 'noopener noreferrer', title: 'Ouvrir dans Immich', 'aria-label': 'Ouvrir dans Immich' }, icon('open'))));
}
/** Passe à la photo du moment. La nouvelle n'apparaît qu'une fois reçue : rien ne clignote. */
export function refreshPhotos(sectionOf) {
  for (const img of document.querySelectorAll('img[data-photo]')) {
    const section = sectionOf(img.dataset.photo), list = lists.get(img.dataset.photo), box = img.closest('figure')?.getBoundingClientRect();
    if (!section?.photos || !list?.length || !box || box.bottom < -600 || box.top > innerHeight + 600) continue;
    const { photo, at } = photoAt(section, list), src = photoURL(section, photo);
    if (img.dataset.asked === src || img.getAttribute('src') === src) continue;
    img.dataset.asked = src;
    const next = new Image(), show = () => {
      if (img.dataset.asked !== src || !img.isConnected) return;
      const figure = img.closest('figure'), link = figure.querySelector('.memory-open');
      img.src = src;
      img.alt = photoText(photo) || t('Photo');
      if (section.photos.showDate !== false) figure.querySelector('.memory-text').textContent = photoText(photo);
      const place = figure.querySelector('.memory-at');
      if (place) place.textContent = `${at + 1} / ${list.length}`;
      if (link) link.href = link.href.replace(/[^/]+$/, photo.id);
    };
    next.onload = show;
    next.src = src;
  }
}

// --- Mesures ---
const number = (n, decimals) => fmt.number(n, decimals);
export function metricsView(section, payload) {
  const items = new Map(section.metrics.items.map((x) => [x.id, x]));
  const tiles = payload.metrics.filter((m) => items.has(m.id)).slice(0, Math.max(1, section.maxItems)).map((m) => {
    const item = items.get(m.id), state = metricState(item, m.value), shown = m.text ?? metricText(item, m.value, number), name = item.name || item.query;
    const said = state === 'ok' ? null : h('span', { class: 'sr-only' }, state === 'alert' ? 'Alerte : ' : 'À surveiller : ');
    const head = h('div', { class: 'metric-name', title: raw(name) }, raw(name));
    // Plusieurs séries : une barre chacune, de la plus grande à la plus petite.
    if (m.rows?.length > 1) {
      const rows = [...m.rows].sort((a, b) => b.value - a.value), most = Math.max(...rows.map((x) => Math.abs(x.value)), item.display === 'gauge' ? item.max : 0) || 1;
      return h('div', { class: 'metric wide' }, head, h('ul', { class: 'metric-rows' }, rows.map((x) => h('li', { class: `is-${metricState(item, x.value)}` }, h('span', { class: 'metric-label', title: raw(x.label) }, raw(x.label || '—')), h('span', { class: 'metric-bar' }, h('i', { style: { width: `${Math.max(1, Math.min(100, (Math.abs(x.value) / most) * 100)).toFixed(1)}%` } })), h('b', {}, raw(metricText(item, x.value, number)))))));
    }
    const value = h('div', { class: 'metric-value' }, said, raw(shown));
    if (item.display === 'gauge' && Number.isFinite(m.value)) {
      const span = item.max - item.min || 1, at = Math.max(0, Math.min(100, ((m.value - item.min) / span) * 100)), mark = (limit) => limit !== null && limit > item.min && limit < item.max && h('i', { class: 'mark', style: { left: `${(((limit - item.min) / span) * 100).toFixed(1)}%` } });
      return h('div', { class: `metric is-${state}` }, head, value, h('div', { class: 'gauge', role: 'meter', 'aria-valuenow': String(m.value), 'aria-valuemin': String(item.min), 'aria-valuemax': String(item.max), 'aria-valuetext': String(shown), 'aria-label': raw(name) }, h('i', { class: 'fill', style: { width: `${at.toFixed(1)}%` } }), mark(item.warn), mark(item.alert)), m.detail && h('small', {}, raw(m.detail)));
    }
    return h('div', { class: `metric is-${state}` }, head, value, item.display === 'curve' && m.curve && sparkline(m.curve, { tone: `is-${state}`, limits: [item.alert].filter((x) => x !== null && Math.abs(x - m.value) < 4 * (Math.max(...m.curve.map(([, y]) => y)) - Math.min(...m.curve.map(([, y]) => y)) || 1)), label: t('Les vingt-quatre dernières heures') }), m.detail && h('small', { title: raw(m.detail) }, raw(m.detail)));
  });
  return h('div', { class: 'metrics' }, tiles);
}
export const mediaServiceName = (service) => service.name || t(MEDIA_SERVICES.find(([id]) => id === service.type)?.[1] ?? '');

// --- Wikipédia du jour ---
/** L'image et l'article du jour, ce qui s'est passé à pareille date, les plus lus de la veille et l'actualité : ce que la section demande. */
export function wikiView(section, payload) {
  const o = section.wiki, w = payload.wiki, limit = Math.max(1, section.maxItems), out = (href, attrs, ...kids) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', ...attrs }, ...kids);
  const part = (title, list) => list.length > 0 && h('div', { class: 'wiki-part' }, h('h3', {}, raw(title)), list);
  const [year, month, day] = String(w.date ?? '').split('-').map(Number), date = new Date(year, month - 1, day).getTime();
  const image = o.showImage && w.image && h('figure', { class: 'wiki-image' },
    out(w.image.page, { title: raw(w.image.caption || w.image.title) }, h('img', { src: w.image.url, alt: raw(w.image.caption || w.image.title), loading: 'lazy', decoding: 'async', ...(w.image.width && w.image.height ? { width: w.image.width, height: w.image.height } : {}) })),
    h('figcaption', {}, w.image.caption && h('span', { class: 'wiki-caption', lang: w.lang }, raw(w.image.caption)),
      h('span', { class: 'credit' }, raw(w.image.artist || 'Wikimedia Commons'), w.image.license && [' · ', w.image.licenseURL ? out(w.image.licenseURL, {}, raw(w.image.license)) : raw(w.image.license)])));
  const featured = o.showFeatured && w.featured && part(t('Article du jour'), [out(w.featured.url, { class: 'wiki-featured' },
    w.featured.image && h('img', { src: w.featured.image, alt: '', loading: 'lazy', decoding: 'async' }),
    h('span', { class: 'wiki-text', lang: w.lang }, h('span', { class: 'a-title' }, raw(w.featured.title)), w.featured.description && h('span', { class: 'a-meta' }, raw(w.featured.description)), h('span', { class: 'wiki-extract' }, raw(w.featured.extract))))]);
  const events = o.showEvents && Number.isFinite(date) && part(t('Un {0}', fmt.date(date, { day: 'numeric', month: 'long' })), w.events.slice(0, limit).map((e) => {
    const when = e.year < 0 ? t('{0} av. J.-C.', -e.year) : String(e.year), kids = [h('span', { class: 'wiki-year' }, raw(when)), h('span', { class: 'wiki-line', lang: w.lang }, raw(e.text))];
    return e.url ? out(e.url, { class: 'wiki-row', title: e.page ? raw(e.page) : null }, ...kids) : h('div', { class: 'wiki-row' }, ...kids);
  }));
  const read = o.showRead && part(t('Les plus lus hier'), w.read.slice(0, limit).map((p, i) => out(p.url, { class: 'wiki-row' }, h('span', { class: 'wiki-year' }, raw(String(i + 1))),
    h('span', { class: 'wiki-line' }, h('span', { class: 'a-title', lang: w.lang }, raw(p.title)), h('span', { class: 'a-meta' }, p.description && h('span', { lang: w.lang }, raw(p.description)), p.description && p.views > 0 && ' · ', p.views > 0 && raw(t('{0} vues', fmt.compact(p.views))))))));
  const news = o.showNews && part(t('Dans l’actualité'), w.news.slice(0, limit).map((n) => (n.url ? out(n.url, { class: 'wiki-row', title: n.page ? raw(n.page) : null }, h('span', { class: 'wiki-line', lang: w.lang }, raw(n.text))) : h('div', { class: 'wiki-row' }, h('span', { class: 'wiki-line', lang: w.lang }, raw(n.text))))));
  const shown = [image, featured, events, read, news].filter(Boolean);
  if (!shown.length) return h('div', { class: 'hint' }, o.showFeatured && !w.featured && !o.showImage && !o.showEvents && !o.showRead && !o.showNews ? 'Wikipédia n’a pas d’article du jour dans cette langue.' : 'Rien à montrer : choisissez quoi afficher dans les réglages de la section.');
  const site = `https://${w.lang}.wikipedia.org/`;
  return h('div', { class: 'wiki' }, shown, h('p', { class: 'credit' }, out(site, {}, 'Wikipédia'), ' · ', 'textes sous licence CC BY-SA'));
}

// --- Transport en commun ---
/** Dans combien de temps : « maintenant », « 4 min », puis l'heure, au-delà d'une heure. */
const soon = (ms, now) => { const minutes = Math.floor((ms - now) / 60e3); return minutes < 1 ? t('maintenant') : minutes < 60 ? t('{0} min', minutes) : fmt.time(ms); };
/** Ce qu'on sait d'un passage, au survol : l'heure prévue, et l'écart que donne le temps réel. */
function departureTitle(d) {
  if (d.cancelled) return t('Annulé (prévu à {0})', fmt.time(d.at));
  if (!d.live) return t('Horaire prévu : {0}', fmt.time(d.at));
  const minutes = Math.round((d.delay ?? 0) / 60);
  return minutes > 0 ? t('Temps réel : {0}, {1} min de retard (prévu à {2})', fmt.time(d.at), minutes, fmt.time(d.scheduled))
    : minutes < 0 ? t('Temps réel : {0}, {1} min d’avance (prévu à {2})', fmt.time(d.at), -minutes, fmt.time(d.scheduled)) : t('Temps réel : {0}, à l’heure', fmt.time(d.at));
}
/** Les prochains passages, arrêt par arrêt : une ligne par ligne d'autobus ou de métro et par direction, avec ses trois prochains départs. */
export function transitView(section, payload) {
  const x = payload.transit, now = Date.now(), per = Math.max(1, section.maxItems);
  if (x.preparing) return h('div', { class: 'hint' }, raw(t('Préparation de l’horaire de {0}… La première fois, cela peut prendre une minute ou deux.', x.agency || t('la société de transport'))));
  if (!x.stops?.length) return h('div', { class: 'hint' }, 'Choisissez vos arrêts dans les réglages de la section.');
  const stop = (s) => {
    const lines = s.lines.map((l) => ({ ...l, times: l.times.filter((d) => d.at >= now - 30e3) })).filter((l) => l.times.length).slice(0, per);
    return h('div', { class: 'transit-stop' },
      h('h3', {}, h('span', {}, raw(s.name || s.stop)), s.code && [raw(' '), h('small', {}, raw(t('arrêt {0}', s.code)))]),   // l'espace : « … Saint-Denis arrêt 52310 » pour un lecteur d'écran
      s.missing ? h('p', { class: 'a-meta bad' }, 'Cet arrêt n’est plus dans l’horaire de la société : choisissez-le de nouveau dans les réglages.')
        : !lines.length ? h('p', { class: 'a-meta' }, raw(t('Aucun passage dans les {0} prochaines minutes', x.minutes)))
        : h('ul', { class: 'transit-lines' }, lines.map((l) => h('li', {},
          h('span', { class: `transit-route${l.color ? ' colored' : ''}`, style: l.color ? { '--route': `#${l.color}`, '--route-text': `#${l.text || 'FFFFFF'}` } : null, title: raw(l.name || l.route) }, raw(l.route || l.name)),
          h('span', { class: 'transit-sign' }, raw(l.headsign)),
          h('span', { class: 'transit-times' }, l.times.slice(0, 3).map((d) => h('span', { class: d.cancelled ? 'cancelled' : d.live ? 'live' : null, title: raw(departureTitle(d)) },
            raw(d.cancelled ? t('annulé') : soon(d.at, now)))))))));
  };
  const [year, month, day] = /^(\d{4})(\d{2})(\d{2})$/.exec(x.expired ?? '')?.slice(1).map(Number) ?? [];
  return h('div', { class: 'transit' }, x.stops.map(stop),
    year && h('p', { class: 'a-meta bad' }, raw(t('L’horaire publié par {0} se terminait le {1} : il n’y en a pas de plus récent à son adresse.', x.agency, fmt.date(new Date(year, month - 1, day).getTime(), { day: 'numeric', month: 'long', year: 'numeric' })))),
    h('p', { class: 'credit' }, raw([x.agency, x.live ? t('en vert : temps réel') : t('horaire prévu')].filter(Boolean).join(' · '))));
}

// --- Recherche web ---
/** Une boîte de recherche : Entrée ouvre le moteur du profil, ou le site d'un raccourci (« !yt chats »), dans un nouvel onglet. */
export function searchView(section, ctx) {
  const general = ctx.general ?? {}, engine = searchEngine(general);
  const input = h('input', { class: 'field search-box', type: 'search', name: 'q', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    placeholder: raw(t('Rechercher avec {0}', engine.name)), 'aria-label': raw(t('Rechercher sur le web avec {0}', engine.name)) });
  const hint = h('p', { class: 'a-meta search-hint', 'aria-live': 'polite' });
  const update = () => { const found = webSearch(input.value, general, getLang()); hint.textContent = found?.bang ? t('Entrée : {0}', t(found.name)) : ''; };
  input.addEventListener('input', update);
  const form = h('form', { class: 'search-card', role: 'search', onSubmit: (e) => {
    e.preventDefault();
    const found = webSearch(input.value, general, getLang());
    if (!found) return input.focus();
    window.open(found.url, '_blank', 'noopener');
    input.value = '';
    update();
  } }, input, h('button', { class: 'icon-btn', type: 'submit', title: 'Rechercher', 'aria-label': 'Rechercher' }, icon('search')));
  // Sur un ordinateur, si on l'a demandé, et sans enlever le focus à ce qui l'a déjà.
  if (section.search?.focus && !ctx.viewing && matchMedia('(hover: hover) and (pointer: fine)').matches) setTimeout(() => { if (input.isConnected && (!document.activeElement || document.activeElement === document.body)) input.focus({ preventScroll: true }); }, 0);
  return [form, hint];
}
