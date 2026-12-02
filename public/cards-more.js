// Cartes de la maison : médias, souvenirs, mesures. Et les petites courbes, dont d'autres cartes se servent.
import { h, raw, icon, fmt, t, tn } from './ui.js';
import { metricState, metricText, completeURL, MEDIA_SERVICES } from './shared.js';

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
const REQUESTS = { pending: ['À approuver', 'warn'], approved: ['Acceptée', ''], partial: ['En partie disponible', ''], available: ['Disponible', 'ok'], declined: ['Refusée', 'alert'], failed: ['Échouée', 'alert'] };
export function mediaView(section, payload, ctx) {
  const o = section.media, data = payload.media, limit = Math.max(1, section.maxItems);
  const poster = (x) => (x.poster ? x.poster : x.image && !ctx.viewing ? `/api/media/image?${new URLSearchParams({ section: section.id, service: x.service, ref: x.image })}` : null);
  const picture = (x) => { const src = poster(x), blank = () => h('span', { class: 'blank' }); return src ? h('img', { src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onError: (e) => e.target.replaceWith(blank()) }) : blank(); };
  const link = (x, cls, ...content) => h(x.link ? 'a' : 'div', { class: cls, href: x.link, target: '_blank', rel: 'noopener noreferrer' }, ...content);
  const more = (n) => n > 0 && h('div', { class: 'a-meta more' }, tn(n, 'et {0} autre', 'et {0} autres'));
  const has = (type) => o.services.some((x) => x.enabled !== false && type.includes(x.type)), parts = [];

  if (o.showUpcoming && has(['sonarr', 'radarr'])) {
    const list = data.upcoming.slice(0, limit), rows = [];
    let day = null;
    for (const x of list) {
      if (midnight(x.date) !== day) { day = midnight(x.date); rows.push(h('div', { class: 'day-label' }, dayName(x.date))); }
      rows.push(link(x, 'show', picture(x), h('div', {}, h('span', { class: 'a-title' }, raw(x.title)), h('span', { class: 'a-meta' }, raw([x.kind === 'movie' ? t(HOW[x.how] ?? 'Film') : episodesOf(x), x.name].filter(Boolean).join(' · '))),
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
      return h('div', { class: `metric is-${state}` }, head, value, h('div', { class: 'gauge', role: 'meter', 'aria-valuenow': String(m.value), 'aria-valuemin': String(item.min), 'aria-valuemax': String(item.max), 'aria-valuetext': raw(shown), 'aria-label': raw(name) }, h('i', { class: 'fill', style: { width: `${at.toFixed(1)}%` } }), mark(item.warn), mark(item.alert)), m.detail && h('small', {}, raw(m.detail)));
    }
    return h('div', { class: `metric is-${state}` }, head, value, item.display === 'curve' && m.curve && sparkline(m.curve, { tone: `is-${state}`, limits: [item.alert].filter((x) => x !== null && Math.abs(x - m.value) < 4 * (Math.max(...m.curve.map(([, y]) => y)) - Math.min(...m.curve.map(([, y]) => y)) || 1)), label: t('Les vingt-quatre dernières heures') }), m.detail && h('small', { title: raw(m.detail) }, raw(m.detail)));
  });
  return h('div', { class: 'metrics' }, tiles);
}
export const mediaServiceName = (service) => service.name || t(MEDIA_SERVICES.find(([id]) => id === service.type)?.[1] ?? '');
