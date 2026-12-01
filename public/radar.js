// Radar météo du Canada : les images de la dernière heure, par-dessus le fond de carte officiel. Les images viennent
// directement des services fédéraux ; le serveur ne donne que les instants disponibles.
import { h, raw, icon, fmt, t, api, openDialog } from './ui.js';

const BASE = 'https://maps-cartes.services.geo.ca/server2_serveur2/rest/services/BaseMaps';
const RADAR = 'https://geo.weather.gc.ca/geomet';
const EARTH = 20037508.34, SIZE = 640, ZOOMS = [75, 150, 300];   // demi-largeur de la carte, en kilomètres
/** Zone carrée autour d'un point, dans la projection des cartes du Web. */
function box(latitude, longitude, km) {
  const x = (longitude * EARTH) / 180, y = (Math.log(Math.tan(((90 + latitude) * Math.PI) / 360)) / Math.PI) * EARTH, half = (km * 1000) / Math.cos((latitude * Math.PI) / 180);
  return [x - half, y - half, x + half, y + half].map((n) => n.toFixed(0)).join(',');
}
const layerURL = (name, area, transparent) => `${BASE}/${name}/MapServer/export?${new URLSearchParams({ bbox: area, bboxSR: '3857', imageSR: '3857', size: `${SIZE},${SIZE}`, format: 'png', transparent: String(transparent), f: 'image' })}`;
const frameURL = (layer, area, time) => `${RADAR}?${new URLSearchParams({ service: 'WMS', version: '1.3.0', request: 'GetMap', layers: layer, styles: '', crs: 'EPSG:3857', bbox: area, width: SIZE, height: SIZE,
  format: 'image/png', transparent: 'true', time: new Date(time).toISOString().replace(/\.\d+/, '') })}`;

export function openRadar(section, weather) {
  const { latitude, longitude, locationName } = section.weather;
  // Il neige plutôt qu'il ne pleut : le radar a une image pour chacune.
  const cold = weather.temperature <= (weather.temperatureUnit === '°F' ? 34 : 1);
  let zoom = 1, times = [], layer = '', at = 0, timer = null, closed = false, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const image = (src, cls) => h('img', { class: cls, src, alt: '', referrerpolicy: 'no-referrer', draggable: 'false', onError: (e) => { e.target.style.visibility = 'hidden'; } });
  const map = h('div', { class: 'radar-map', role: 'img', 'aria-label': t('Radar météo autour de {0}', locationName) });
  const label = h('b', { class: 'radar-time', 'aria-live': 'off' }), status = h('p', { class: 'a-meta', role: 'status' }, 'Chargement du radar…');
  const slider = h('input', { type: 'range', min: '0', max: '0', value: '0', 'aria-label': 'Instant', disabled: true, onInput: () => { stop(); show(Number(slider.value)); } });
  const play = h('button', { class: 'icon-btn', onClick: () => (playing ? stop() : start()) });
  const label_ = () => { play.replaceChildren(icon(playing ? 'pause' : 'play')); const text = t(playing ? 'Pause' : 'Lire'); play.title = text; play.setAttribute('aria-label', text); };
  let frames = [];
  function show(i) {
    at = i;
    frames.forEach((img, n) => img.classList.toggle('on', n === i));
    slider.value = String(i);
    slider.setAttribute('aria-valuetext', times[i] ? fmt.time(times[i]) : '');
    label.textContent = times[i] ? fmt.time(times[i]) : '';
  }
  function next() {
    if (closed || !playing) return;
    show((at + 1) % times.length);
    timer = setTimeout(next, at === times.length - 1 ? 1500 : 450);
  }
  function start() { playing = true; label_(); clearTimeout(timer); if (times.length) timer = setTimeout(next, 450); }
  function stop() { playing = false; label_(); clearTimeout(timer); }
  function draw() {
    const area = box(latitude, longitude, ZOOMS[zoom]);
    frames = times.map((time) => image(frameURL(layer, area, time), 'frame'));
    map.replaceChildren(image(layerURL('CBMT_CBCT_GEOM_3857', area, false), 'base'), ...frames, image(layerURL(document.documentElement.lang === 'en' ? 'CBMT_TXT_3857' : 'CBCT_TXT_3857', area, true), 'names'), h('i', { class: 'here' }));
    for (const [button, on] of [[closer, zoom > 0], [wider, zoom < ZOOMS.length - 1]]) button.disabled = !on;
    show(Math.min(at, Math.max(0, times.length - 1)));
  }
  const closer = h('button', { class: 'icon-btn', title: 'Rapprocher', 'aria-label': 'Rapprocher', onClick: () => { zoom--; draw(); } }, icon('plus'));
  const wider = h('button', { class: 'icon-btn', title: 'Éloigner', 'aria-label': 'Éloigner', onClick: () => { zoom++; draw(); } }, icon('minus'));
  openDialog((close) => [h('h3', {}, raw(t('Radar — {0}', locationName))), h('div', { class: 'radar' }, map, label), status,
    h('div', { class: 'radar-bar' }, play, slider, closer, wider),
    h('div', { class: 'actions' }, h('p', { class: 'credit grow' }, h('a', { href: 'https://meteo.gc.ca/', target: '_blank', rel: 'noopener noreferrer' }, 'Environnement Canada'), ' · ', h('a', { href: 'https://ressources-naturelles.canada.ca/', target: '_blank', rel: 'noopener noreferrer' }, 'Ressources naturelles Canada')),
      h('button', { class: 'btn primary', onClick: close }, 'Fermer'))], { cls: 'dialog wide radar-dialog', onClose: () => { closed = true; clearTimeout(timer); } });
  label_();
  draw();
  api(`/api/weather/radar?cold=${cold ? 1 : 0}`).then((found) => {
    if (closed) return;
    ({ layer, times } = found);
    status.textContent = t(cold ? 'Neige, dernière heure' : 'Pluie, dernière heure');
    slider.max = String(times.length - 1);
    slider.disabled = false;
    at = times.length - 1;
    draw();
    if (playing) timer = setTimeout(next, 1500);
  }).catch((error) => { if (!closed) { status.textContent = error.message; stop(); } });
}
