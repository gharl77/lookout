// Lecteur audio des balados : une barre au bas de la page, qui reste pendant qu'on lit autre chose. L'endroit où l'on en est
// de chaque épisode est retenu sur cet appareil. L'écran verrouillé de l'iPhone montre l'épisode et ses commandes.
import { h, raw, icon, fmt, t } from './ui.js';

const KEPT = 'lookout.ecoute', SPEED = 'lookout.vitesse', SPEEDS = [1, 1.25, 1.5, 1.75, 2, 0.75];
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* stockage indisponible */ } };
/** Où l'on en est de chaque épisode, par adresse : une Map, qu'une adresse comme « __proto__ » ne peut pas détourner. */
const positions = () => { const kept = read(KEPT, {}); return new Map(kept && typeof kept === 'object' ? Object.entries(kept) : []); };
const keep = (kept) => write(KEPT, Object.fromEntries([...kept].sort((a, b) => (b[1]?.when ?? 0) - (a[1]?.when ?? 0)).slice(0, 60)));
/** Une adresse web (http ou https), sinon rien : une notification ou un fil ne fait pas charger autre chose. */
const web = (url) => (typeof url === 'string' && /^https?:\/\//i.test(url) ? url : '');
/** « 1:02:03 », « 45:10 ». */
export const clock = (seconds) => {
  const s = Math.max(0, Math.round(seconds || 0)), hours = Math.floor(s / 3600), two = (n) => String(n).padStart(2, '0');
  return hours ? `${hours}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
};
/** Où l'on en est d'un épisode, en secondes (0 s'il n'a pas été commencé). */
export const progressOf = (article) => positions().get(article.audio)?.at ?? 0;

let bar = null, audio = null, episode = null, finished = () => {}, savedAt = 0, resumeAt = 0;

function remember(force = false) {
  if (!episode || !audio.currentTime || (!force && Date.now() - savedAt < 5000)) return;
  savedAt = Date.now();
  const kept = positions(), left = (audio.duration || Infinity) - audio.currentTime;
  if (left < 20) kept.delete(episode.audio); else kept.set(episode.audio, { at: Math.floor(audio.currentTime), when: Date.now() });
  keep(kept);
}
const jump = (seconds) => { audio.currentTime = Math.min(Math.max(0, audio.currentTime + seconds), audio.duration || Infinity); };

function build() {
  audio = new Audio();
  audio.preload = 'metadata';
  const cover = h('img', { class: 'player-cover', alt: '', referrerpolicy: 'no-referrer', onError: (e) => { e.target.hidden = true; } });
  const name = h('b', {}), source = h('small', {}), status = h('small', { class: 'player-status', role: 'status' });
  const play = h('button', { class: 'icon-btn player-play', onClick: () => (audio.paused ? audio.play().catch(() => {}) : audio.pause()) });
  const back = h('button', { class: 'icon-btn', title: 'Reculer de 15 secondes', 'aria-label': 'Reculer de 15 secondes', onClick: () => jump(-15) }, raw('−15'));
  const ahead = h('button', { class: 'icon-btn', title: 'Avancer de 30 secondes', 'aria-label': 'Avancer de 30 secondes', onClick: () => jump(30) }, raw('+30'));
  const speed = h('button', { class: 'icon-btn player-speed', title: 'Vitesse', 'aria-label': 'Vitesse', onClick: () => { audio.playbackRate = SPEEDS[(SPEEDS.indexOf(audio.playbackRate) + 1) % SPEEDS.length]; write(SPEED, audio.playbackRate); draw(); } });
  const now = h('span', { class: 'player-time' }), total = h('span', { class: 'player-time' });
  const slider = h('input', { type: 'range', min: '0', max: '0', value: '0', step: '1', 'aria-label': 'Position', onInput: () => { audio.currentTime = Number(slider.value); } });
  bar = h('div', { class: 'player', role: 'region', 'aria-label': 'Lecture audio' }, cover, h('div', { class: 'player-text' }, name, source, status), h('div', { class: 'player-keys' }, back, play, ahead, speed),
    h('div', { class: 'player-line' }, now, slider, total), h('button', { class: 'icon-btn player-close', title: 'Fermer', 'aria-label': 'Fermer le lecteur audio', onClick: stop }, icon('close')));
  function draw() {
    play.replaceChildren(icon(audio.paused ? 'play' : 'pause'));
    const label = t(audio.paused ? 'Lire' : 'Pause');
    play.title = label;
    play.setAttribute('aria-label', label);
    speed.textContent = `${String(audio.playbackRate).replace('.', document.documentElement.lang === 'en' ? '.' : ',')}×`;
    const length = Number.isFinite(audio.duration) && audio.duration ? audio.duration : episode?.duration ?? 0;
    slider.max = String(Math.round(length));
    slider.value = String(Math.round(audio.currentTime));
    slider.setAttribute('aria-valuetext', t('{0} sur {1}', clock(audio.currentTime), clock(length)));
    now.textContent = clock(audio.currentTime);
    total.textContent = length ? clock(length) : '';
  }
  bar.refresh = () => {
    if (!episode) return;   // fermé pendant le chargement
    const image = web(episode.image);
    cover.hidden = !image;
    if (image) cover.src = image;
    name.textContent = episode.title;
    source.textContent = [episode.source, episode.date && fmt.ago(episode.date)].filter(Boolean).join(' · ');
    status.textContent = '';
    draw();
  };
  for (const event of ['play', 'pause', 'timeupdate', 'durationchange', 'ratechange', 'seeked']) audio.addEventListener(event, draw);
  audio.addEventListener('loadedmetadata', () => { if (resumeAt) audio.currentTime = resumeAt; resumeAt = 0; });
  audio.addEventListener('timeupdate', () => remember());
  audio.addEventListener('pause', () => { remember(true); status.textContent = ''; });
  audio.addEventListener('waiting', () => { status.textContent = t('Chargement…'); });
  audio.addEventListener('playing', () => { status.textContent = ''; });
  audio.addEventListener('error', () => { if (episode) status.textContent = t('Cet épisode ne peut pas être lu ici.'); });
  audio.addEventListener('ended', () => { const kept = positions(); kept.delete(episode.audio); keep(kept); finished(episode); });
  window.addEventListener('pagehide', () => remember(true));
}
/** Les commandes de l'écran verrouillé : reprises à chaque épisode, car l'écoute de L'essentiel (voir briefing.js) a les siennes. */
function bindSession() {
  const session = navigator.mediaSession;
  if (session) for (const [action, run] of [['play', () => audio.play()], ['pause', () => audio.pause()], ['seekbackward', () => jump(-15)], ['seekforward', () => jump(30)], ['seekto', (d) => { audio.currentTime = d.seekTime; }], ['previoustrack', null], ['nexttrack', null]]) { try { session.setActionHandler(action, run); } catch { /* action inconnue de ce navigateur */ } }
}

/** Lit un épisode ({ title, audio, image, source, duration }), là où on l'avait laissé. `onEnd` : appelé une fois fini. */
export function playAudio(article, onEnd = () => {}) {
  if (!web(article?.audio)) return;
  if (!bar) build();
  // Une seule écoute à la fois : la lecture de L'essentiel s'arrête.
  document.dispatchEvent(new CustomEvent('lookout:audio', { detail: 'balado' }));
  bindSession();
  finished = onEnd;
  if (episode?.audio === article.audio) { if (audio.paused) audio.play().catch(() => {}); else audio.pause(); return; }
  remember(true);
  episode = article;
  // Une page en HTTPS ne peut pas lire une adresse en HTTP : la plupart des serveurs répondent aussi en HTTPS.
  audio.src = location.protocol === 'https:' ? article.audio.replace(/^http:/, 'https:') : article.audio;
  resumeAt = progressOf(article);
  audio.defaultPlaybackRate = audio.playbackRate = SPEEDS.includes(read(SPEED, 1)) ? read(SPEED, 1) : 1;
  if (!bar.isConnected) document.body.append(bar);
  document.body.classList.add('has-player');
  bar.refresh();
  audio.play().catch(() => bar.refresh());
  if (navigator.mediaSession) navigator.mediaSession.metadata = new MediaMetadata({ title: article.title, artist: article.source ?? '', artwork: web(article.image) ? [{ src: web(article.image) }] : [] });
}
export function stop() {
  if (!bar) return;
  remember(true);
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  episode = null;
  if (navigator.mediaSession) navigator.mediaSession.metadata = null;
  bar.remove();
  document.body.classList.remove('has-player');
}
/** L'épisode est-il en train d'être lu ? */
export const isPlaying = (article) => Boolean(episode && audio && !audio.paused && episode.audio === article.audio);
