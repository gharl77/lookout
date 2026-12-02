// « Écouter les nouvelles » (de L'essentiel ou d'un fil) : les nouvelles d'une carte lues l'une après l'autre par la voix de l'appareil, dans une barre au bas
// de la page, comme un balado. Rien ne part ailleurs. Pause et reprise recommencent la nouvelle en cours : la pause des voix
// n'est pas fiable d'un navigateur à l'autre.
import { h, icon, t, tn } from './ui.js';
import { voiceFor, sentences } from './reader.js';
import { stop as stopPodcast } from './player.js';
import { getLang } from './i18n.js';
import { fold } from './shared.js';

let bar = null, list = [], at = 0, turn = 0, playing = false, where = null, heading = '', marked = null;
const synth = () => globalThis.speechSynthesis;

/** Ce qui est dit d'une nouvelle : son titre, ce qu'en dit son fil (s'il ne fait pas que le répéter), et combien de médias en parlent. */
export function spokenText(article) {
  const title = String(article.title ?? '').trim(), parts = [/[.!?…]$/.test(title) ? title : `${title}.`];
  const summary = String(article.summary ?? '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
  if (summary.length > 30 && !fold(summary).startsWith(fold(title).slice(0, 40))) parts.push(/[.!?…»”)]$/.test(summary) ? summary : `${summary}.`);
  if (article.story?.outlets > 1) parts.push(tn(article.story.outlets, '{0} média en parle.', '{0} médias en parlent.'));
  return parts.join(' ');
}

/** Langue d'une nouvelle, d'après ses petits mots : un titre et quelques lignes suffisent. À égalité, celle de l'interface. */
export function langOf(text) {
  const words = fold(text).match(/[a-z]+/g) ?? [], count = (list) => words.filter((w) => list.has(w)).length;
  const fr = count(FRENCH), en = count(ENGLISH);
  return fr > en ? 'fr' : en > fr ? 'en' : getLang();
}
const FRENCH = new Set('le la les des une un est dans pour que qui sur avec du au aux pas et son sa ses ce cette apres selon contre sont ont'.split(' '));
const ENGLISH = new Set('the and of to is in that for with was are it an as by from at its his her after over says will has have'.split(' '));

/** La rangée de la nouvelle lue, sur sa carte : marquée, et amenée à l'écran. */
function mark(article) {
  marked?.classList.remove('spoken');
  marked = article && document.querySelector(`.card[data-id="${CSS.escape(where ?? '')}"] .article-row[data-article="${CSS.escape(article.id)}"]`);
  marked?.classList.add('spoken');
  marked?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

function speak() {
  const mine = ++turn, article = list[at];
  synth().cancel();
  if (!article) return close();
  playing = true;
  draw();
  mark(article);
  const said = spokenText(article), lang = langOf(said), voice = voiceFor(lang), lines = sentences(said);
  let i = 0;
  const next = () => {
    if (mine !== turn) return;
    if (i >= lines.length) { at++; return at < list.length ? speak() : close(); }
    const line = new SpeechSynthesisUtterance(lines[i++]);
    line.lang = voice?.lang ?? (lang === 'en' ? 'en-CA' : 'fr-CA');
    if (voice) line.voice = voice;
    line.onend = next;
    // Coupée par une autre voix (le lecteur d'article) : en pause, on reprendra la nouvelle au début.
    line.onerror = (e) => { if (mine !== turn) return; if (e.error === 'canceled' || e.error === 'interrupted') { playing = false; turn++; draw(); } else next(); };
    synth().speak(line);
  };
  setTimeout(next, 80);   // Safari perd parfois ce qu'on lui donne aussitôt après l'avoir fait taire
}
function pause() { turn++; playing = false; synth().cancel(); draw(); }
const go = (delta) => { at = Math.min(Math.max(0, at + delta), list.length - 1); speak(); };

function build() {
  const cover = h('img', { class: 'player-cover', alt: '', referrerpolicy: 'no-referrer', onError: (e) => { e.target.hidden = true; } });
  const name = h('b', {}), detail = h('small', {});
  const play = h('button', { class: 'icon-btn player-play', 'data-act': 'play', onClick: () => (playing ? pause() : speak()) });
  const back = h('button', { class: 'icon-btn', 'data-act': 'previous', title: 'Nouvelle précédente', 'aria-label': 'Nouvelle précédente', onClick: () => go(-1) }, icon('left'));
  const ahead = h('button', { class: 'icon-btn', 'data-act': 'next', title: 'Nouvelle suivante', 'aria-label': 'Nouvelle suivante', onClick: () => go(1) }, icon('right'));
  bar = h('div', { class: 'player briefing', role: 'region', 'aria-label': 'Écoute des nouvelles' }, cover, h('div', { class: 'player-text' }, name, detail), h('div', { class: 'player-keys' }, back, play, ahead),
    h('button', { class: 'icon-btn player-close', title: 'Fermer', 'aria-label': 'Arrêter l’écoute', onClick: close }, icon('close')));
  bar.draw = () => {
    const article = list[at];
    if (!article) return;
    cover.hidden = !article.image;
    if (article.image) cover.src = article.image;
    name.textContent = article.title;
    detail.textContent = [t('Nouvelle {0} sur {1}', at + 1, list.length), article.story?.outlets > 1 && tn(article.story.outlets, '{0} média', '{0} médias'), article.source].filter(Boolean).join(' · ');
    play.replaceChildren(icon(playing ? 'pause' : 'play'));
    const label = t(playing ? 'Pause' : 'Lire');
    play.title = label;
    play.setAttribute('aria-label', label);
    back.disabled = at === 0;
    ahead.disabled = at >= list.length - 1;
    if (navigator.mediaSession) navigator.mediaSession.metadata = new MediaMetadata({ title: article.title, artist: heading, artwork: article.image ? [{ src: article.image }] : [] });
  };
}
const draw = () => bar?.draw();

/** Lit les nouvelles `stories` de la carte `sectionID` (nommée `title`), à partir de la première. */
export function listenTo(stories, sectionID, title = '') {
  if (!('speechSynthesis' in globalThis) || !stories.length) return;
  stopPodcast();   // une seule écoute à la fois
  if (!bar) build();
  list = stories;
  at = 0;
  where = sectionID;
  heading = title;
  if (!bar.isConnected) document.body.append(bar);
  document.body.classList.add('has-player');
  const session = navigator.mediaSession;
  if (session) for (const [action, run] of [['play', () => speak()], ['pause', pause], ['previoustrack', () => go(-1)], ['nexttrack', () => go(1)], ['seekbackward', null], ['seekforward', null], ['seekto', null]]) { try { session.setActionHandler(action, run); } catch { /* action inconnue */ } }
  speak();
}
/** Arrête l'écoute et retire la barre. */
export function close() {
  turn++;
  playing = false;
  if (!bar?.isConnected) return;
  synth().cancel();
  mark(null);
  bar.remove();
  document.body.classList.remove('has-player');
  if (navigator.mediaSession) navigator.mediaSession.metadata = null;
}
// Un balado commence : on se tait.
document.addEventListener('lookout:audio', close);
