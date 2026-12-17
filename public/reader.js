// Lecteur d'article : le serveur extrait le texte principal de la page et le renvoie en blocs ; rien de la page d'origine
// n'est exécuté ici. On passe d'un article à l'autre de la même liste sans refermer.
import { h, raw, icon, sfIcon, fmt, t, api, openDialog, openMenu, share } from './ui.js';
import { modelName } from './shared.js';
import { getLang } from './i18n.js';
import { clock, playAudio } from './player.js';

const picture = (src, alt = '') => h('img', { src, alt: raw(alt), loading: 'lazy', referrerpolicy: 'no-referrer', onError: (e) => e.target.remove() });
const text = (value) => document.createTextNode(value);
const isWeb = (url) => /^https?:\/\//i.test(url ?? '');

/** Texte d'un bloc : ses passages en gras, en italique, et ses liens. */
function words(b) {
  if (!b.runs) return text(b.text);
  return b.runs.map(({ t: said, b: bold, i: italic, h: href }) => {
    let node = text(said);
    if (italic) node = h('em', {}, node);
    if (bold) node = h('strong', {}, node);
    return isWeb(href) ? h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, node) : node;
  });
}
const figure = (src, alt, caption) => { const img = picture(src, alt); return h('figure', {}, img, caption && h('figcaption', {}, text(caption))); };

/** Blocs de texte d'une page -> éléments. Les éléments de liste qui se suivent forment une seule liste. */
function blocksView(page, images) {
  const blocks = page.blocks.filter((b) => b.type !== 'img' || (images && b.src !== page.image)), out = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'li') {
      const items = [];
      while (blocks[i]?.type === 'li') items.push(h('li', { 'data-say': '' }, words(blocks[i++])));
      i--;
      out.push(h('ul', {}, items));
    } else if (b.type === 'img') out.push(figure(b.src, b.alt, b.caption));
    else out.push(h(b.type === 'h' ? 'h3' : b.type === 'quote' ? 'blockquote' : b.type === 'pre' ? 'pre' : 'p', b.type === 'pre' ? {} : { 'data-say': '' }, words(b)));
  }
  const lead = images && page.image && page.blocks[0]?.type !== 'img' && page.blocks.find((b) => b.type === 'img' && b.src === page.image);
  if (images && page.image && page.blocks[0]?.type !== 'img') out.unshift(figure(page.image, '', lead?.caption));
  return out;
}

/** Adresse d'une vidéo que ce navigateur sait lire, sinon rien (un flux HLS, « .m3u8 », ne se lit pas partout). */
function playableVideo(media) {
  if (!isWeb(media?.src)) return null;
  const type = media.mime || (/\.m3u8(\?|$)/i.test(media.src) ? 'application/vnd.apple.mpegurl' : /\.webm(\?|$)/i.test(media.src) ? 'video/webm' : 'video/mp4');
  return document.createElement('video').canPlayType(type) ? media.src : null;
}

/**
 * Ce qu'est la page quand elle n'est pas (seulement) un texte : une vidéo, un extrait audio, une galerie. Dans l'ordre d'une page
 * de média : l'image ou le lecteur, le chapeau (`lead`, le résumé d'une page sans texte), ce qu'elle est, puis le chemin vers le site.
 */
function natureView(page, article, images, lead = null) {
  const media = page.media, length = media?.seconds ? clock(media.seconds) : '';
  // L'image de partage de la page (en largeur) sied mieux à une colonne de lecture ; celle de la vidéo, à son lecteur.
  const poster = [page.image, media?.poster, article.image].find(isWeb), cover = [media?.poster, page.image, article.image].find(isWeb);
  const note = (key, ...args) => h('p', { class: 'a-meta reader-note' }, icon({ gallery: 'image', video: 'video' }[page.kind] ?? 'play'), text(t(key, ...args)));
  const onSite = (label) => article.link && h('p', {}, h('a', { class: 'btn primary', href: article.link, target: '_blank', rel: 'noopener noreferrer' }, icon('open'), label));
  const still = () => images && poster && figure(poster, '');
  if (page.kind === 'video') {
    const src = playableVideo(media);
    if (!src) return [still(), lead, note(length ? 'Cet article est une vidéo ({0}), qui se regarde sur le site.' : 'Cet article est une vidéo, qui se regarde sur le site.', length), onSite('Voir la vidéo sur le site')];
    // Une vidéo qui refuse de se lire ici (réservée à son lecteur, ou à certains pays) laisse place à son image et au site.
    const box = h('div', { class: 'reader-media' });
    box.append(h('video', { controls: true, preload: 'metadata', playsInline: true, poster: cover ?? null, src,
      onError: () => box.replaceChildren(...[still(), note('Cette vidéo ne se lit pas ici : regardez-la sur le site.')].filter(Boolean)) }));
    return [box, lead, onSite('Voir la vidéo sur le site')];
  }
  if (page.kind === 'audio') {
    const listen = isWeb(media?.src) && h('button', { class: 'btn primary', onClick: () => playAudio({ id: article.id, title: article.title, source: article.source, image: poster ?? null, audio: media.src, duration: media.seconds }) }, icon('play'), 'Écouter ici');
    const site = article.link && h('a', { class: 'btn', href: article.link, target: '_blank', rel: 'noopener noreferrer' }, icon('open'), 'Écouter sur le site');
    return [still(), lead, note(length ? 'Cet article est un extrait audio ({0}).' : 'Cet article est un extrait audio.', length), (listen || site) && h('p', { class: 'reader-buttons' }, listen, site)];
  }
  if (page.kind === 'gallery') return [lead, note(page.count > 1 ? 'Cet article est une galerie de {0} photos.' : 'Cet article est une galerie de photos.', page.count)];
  return [];
}

/** Langue d'un texte, d'après ses mots les plus courants : 'fr', 'en', ou vide. */
export function guessLang(sample) {
  const count = (pattern) => (sample.toLowerCase().match(pattern) ?? []).length;
  const fr = count(/\b(le|la|les|des|une|est|dans|pour|que|qui|sur|avec|du|au|pas)\b/g), en = count(/\b(the|and|of|to|is|in|that|for|with|on|was|are|it)\b/g);
  return fr + en < 8 || Math.abs(fr - en) < 4 ? '' : fr > en ? 'fr' : 'en';
}

// --- Écouter l'article, par la voix de l'appareil ---
/** Phrases d'un texte, assez courtes pour que toutes les voix les disent jusqu'au bout. */
export const sentences = (value) => (value.match(/[^.!?…]+[.!?…]+["»”)]*\s*|[^.!?…]+$/g) ?? [value]).flatMap((s) => s.match(/.{1,220}(?:\s|$)|.{1,220}/g) ?? []).map((s) => s.trim()).filter(Boolean);
export function voiceFor(lang) {
  const all = globalThis.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
  return all.find((v) => /[-_]ca/i.test(v.lang) && v.localService) ?? all.find((v) => v.default) ?? all.find((v) => v.localService) ?? all[0] ?? null;
}
/** Lit les éléments à voix haute, l'un après l'autre. `onState(état)` : 'lit', 'pause' ou 'fini'. */
function speaker(elements, lang, onState) {
  const synth = globalThis.speechSynthesis, list = elements.flatMap((el) => sentences(el.textContent).map((said) => ({ el, said })));
  let at = 0, turn = 0, marked = null;
  const mark = (el) => { if (marked === el) return; marked?.classList.remove('spoken'); marked = el; el?.classList.add('spoken'); el?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  const say = () => {
    if (at >= list.length) { mark(null); at = 0; return onState('fini'); }
    const mine = ++turn, { el, said } = list[at], line = new SpeechSynthesisUtterance(said), voice = voiceFor(lang);
    line.lang = voice?.lang ?? (lang === 'en' ? 'en-CA' : 'fr-CA');
    if (voice) line.voice = voice;
    line.onend = () => { if (mine === turn) { at++; say(); } };
    line.onerror = (e) => { if (mine === turn && e.error !== 'canceled' && e.error !== 'interrupted') { at++; say(); } };
    mark(el);
    synth.speak(line);
  };
  return { start() { synth.cancel(); onState('lit'); say(); }, pause() { turn++; synth.cancel(); onState('pause'); }, stop() { turn++; synth.cancel(); mark(null); } };
}

/**
 * Ouvre un article. `list` : les articles entre lesquels on se déplace ; `images` : montrer les images ; `on` : ce que le
 * tableau de bord sait faire (opened, isSaved, toggleSaved — nul si l'on ne peut pas garder —, summarize : a-t-on une clé,
 * load(article) : le texte d'un article).
 */
export function openReader(first, { list = [first], images = true, singleKeys = true, on }) {
  let at = Math.max(0, list.findIndex((a) => a.id === first.id)), turn = 0, closed = false, voice = null;
  if (!list.some((a) => a.id === first.id)) list = [first, ...list];
  const meta = h('div', { class: 'a-meta' }), title = h('h2', { 'data-say': '' }), tools = h('div', { class: 'reader-tools' }), summary = h('aside', { class: 'reader-summary', hidden: true, 'aria-live': 'polite' }), body = h('div', { class: 'reader-body' });
  // Le texte a le focus : les flèches verticales, la barre d'espace et Page suivante le font défiler.
  const scroll = h('div', { class: 'reader-scroll', tabindex: '0', 'data-focus': '' }, h('article', { class: 'reader-text' }, meta, title, tools, summary, body));
  const actions = h('div', { class: 'actions' });
  const skeleton = (n) => h('div', { class: 'skeleton', role: 'status', 'aria-label': 'Chargement' }, Array.from({ length: n }, () => h('i')));
  const hush = () => { voice?.stop(); voice = null; };
  let shut = () => {};

  function show(i) {
    at = i;
    hush();
    const article = list[at], mine = ++turn, current = () => !closed && mine === turn;
    // Une infolettre (`letter` : sa section) n'a pas d'adresse : le serveur la reprend dans la boîte, par son identifiant.
    const asked = { url: article.link, id: article.id, title: article.title, source: article.source, date: article.date, ...(article.letter ? { letter: article.letter } : {}) };
    on.opened(article);
    meta.textContent = [article.source, article.date && fmt.ago(article.date)].filter(Boolean).join(' · ');
    title.textContent = article.title;
    summary.hidden = true;
    tools.replaceChildren();
    body.replaceChildren(skeleton(12));
    scroll.scrollTop = 0;
    const keep = on.toggleSaved && article.link && h('button', { class: 'btn', 'data-act': 'keep', 'aria-pressed': String(on.isSaved(article)), title: 'À lire plus tard', 'aria-label': 'À lire plus tard', onClick: async (e) => {
      const button = e.currentTarget;
      button.setAttribute('aria-pressed', String(!on.isSaved(article)));
      await on.toggleSaved(article);
      button.setAttribute('aria-pressed', String(on.isSaved(article)));
    } }, sfIcon('bookmark.fill'), h('span', { class: 'wide-only' }, 'À lire plus tard'));
    // Ajouter au balado : l'article ira dans le prochain épisode.
    const pod = on.togglePodcast && article.link && h('button', { class: 'btn', 'data-act': 'podcast', 'aria-pressed': String(Boolean(on.inPodcast?.(article))), title: 'Ajouter au balado', 'aria-label': 'Ajouter au balado', onClick: async (e) => {
      const button = e.currentTarget;
      await on.togglePodcast(article);
      button.setAttribute('aria-pressed', String(Boolean(on.inPodcast?.(article))));
    } }, sfIcon('headphones'), h('span', { class: 'wide-only' }, 'Balado'));
    // Cet article en livre EPUB pour une liseuse : à télécharger, ou envoyé à son adresse.
    const say = (detail) => document.dispatchEvent(new CustomEvent('lookout:notice', { detail }));
    const make = async (send) => { try { say(await on.book({ id: article.id, url: article.link, title: article.title, source: article.source, date: article.date, letter: article.letter }, send)); } catch (error) { say(error.message); } };
    const epub = on.book && article.link && h('button', { class: 'btn', 'aria-haspopup': 'menu', title: 'Livre EPUB', 'aria-label': 'Livre EPUB', onClick: (e) => openMenu(e.currentTarget, [
      { label: 'Télécharger le livre', icon: icon('arrow-down'), action: () => make(false) },
      on.book.reader() && { label: 'Envoyer à ma liseuse', icon: icon('share'), action: () => make(true) }]) }, sfIcon('book.fill'));
    const step = (delta, label, ic) => h('button', { class: 'btn', disabled: !list[at + delta], title: label, 'aria-label': label, onClick: () => show(at + delta) }, icon(ic));
    const several = list.length > 1 && h('span', { class: 'reader-steps' }, step(-1, 'Article précédent', 'left'), h('small', { class: 'a-meta' }, raw(`${at + 1} / ${list.length}`)), step(1, 'Article suivant', 'right'));
    // Une infolettre n'a pas de page à partager ; sa version en ligne, si elle en donne une, s'ajoute une fois le message lu.
    const site = article.link && h('a', { class: 'btn', href: article.link, target: '_blank', rel: 'noopener noreferrer', title: 'Ouvrir sur le site', 'aria-label': 'Ouvrir sur le site' }, icon('open'), h('span', { class: 'wide-only' }, 'Ouvrir sur le site'));
    const online = h('span', { class: 'reader-online', hidden: true });
    actions.replaceChildren(...[keep, pod, epub, article.link && h('button', { class: 'btn', title: 'Partager', 'aria-label': 'Partager', onClick: () => share(article.title, article.link) }, icon('share')), several, h('span', { class: 'grow' }),
      site || online, h('button', { class: 'btn primary', onClick: () => shut() }, 'Fermer')].filter(Boolean));

    /** Ce qu'on peut faire du texte une fois qu'il est là. */
    const offer = (page) => {
      const sample = page.blocks.filter((b) => b.text).map((b) => b.text).join(' ').slice(0, 4000), lang = guessLang(sample) || page.lang || getLang();
      // Résumé et traduction par Claude : offerts quand le profil a une clé (la sienne, dans Réglages → Résumé par courriel, ou la clé partagée).
      const summarize = on.summarize && h('button', { class: 'btn small', onClick: async (e) => {
        const button = e.currentTarget;
        button.disabled = true;
        summary.hidden = false;
        summary.replaceChildren(skeleton(4));
        try {
          const done = await api('/api/reader/summary', { method: 'POST', body: asked, asViewed: false });
          if (!current()) return;
          summary.replaceChildren(h('h3', {}, 'En bref'), h('ul', {}, done.points.map((p) => h('li', {}, text(p)))), h('small', {}, t('Résumé par {0}. À vérifier dans le texte.', modelName(done.model))));
        } catch (error) {
          if (!current()) return;
          summary.replaceChildren(h('span', { class: 'note' }, icon('warning'), text(error.message)));
          button.disabled = false;
        }
      } }, sfIcon('bolt.fill'), 'Résumer');
      const translate = on.summarize && lang !== getLang() && h('button', { class: 'btn small', 'aria-pressed': 'false', onClick: async (e) => {
        const button = e.currentTarget;
        hush();
        listenState('fini');
        if (button.getAttribute('aria-pressed') === 'true') { button.setAttribute('aria-pressed', 'false'); return fill(page); }
        button.disabled = true;
        try {
          const done = await api('/api/reader/translate', { method: 'POST', body: asked, asViewed: false });
          if (!current()) return;
          button.setAttribute('aria-pressed', 'true');
          fill({ ...page, ...done, lang: getLang() }, h('p', { class: 'a-meta reader-note' }, t(done.partial ? 'Début de l’article, traduit par {0}. À vérifier dans le texte.' : 'Traduit par {0}. À vérifier dans le texte.', modelName(done.model))), done.title);
        } catch (error) { if (current()) document.dispatchEvent(new CustomEvent('lookout:notice', { detail: error.message })); } finally { button.disabled = false; }
      } }, icon('translate'), 'Traduire');
      // Lu à voix haute par l'appareil : rien ne part ailleurs.
      const listen = 'speechSynthesis' in globalThis && h('button', { class: 'btn small', onClick: () => {
        if (listen.dataset.state === 'lit') return voice.pause();
        voice ??= speaker([title, ...body.querySelectorAll('[data-say]')], body.lang.slice(0, 2) || lang, listenState);
        voice.start();
      } });
      const listenState = (state) => { if (!listen || !current()) return; listen.dataset.state = state; listen.replaceChildren(icon(state === 'lit' ? 'pause' : 'play'), text(t(state === 'lit' ? 'Pause' : state === 'pause' ? 'Reprendre' : 'Écouter'))); if (state === 'fini') voice = null; };
      listenState('fini');
      // Une vidéo sans texte n'a rien à écouter, traduire ou résumer.
      tools.replaceChildren(...(page.blocks.some((b) => b.text) ? [listen, translate, summarize] : []).filter(Boolean));
      // Réglage « Traduire le texte à l'ouverture » : comme si l'on touchait Traduire, dès que le lecteur est prêt.
      if (translate && page.blocks.some((b) => b.text) && on.autoTranslate?.(lang)) setTimeout(() => { if (current() && !translate.disabled) translate.click(); }, 0);
      const fill = (shown, note = null, heading = null) => {
        title.textContent = heading || article.title;
        body.lang = shown.lang || lang;
        title.lang = heading ? getLang() : '';
        // Une vidéo ou un extrait audio montre lui-même son image ; une page sans texte, au moins ce qu'elle dit d'elle-même.
        // Une page sans texte se présente par son résumé, juste sous son image : le chapeau.
        const played = shown.kind === 'video' || shown.kind === 'audio', worded = shown.blocks.some((b) => b.text), about = !worded && (shown.description || article.summary);
        const lead = about && h('p', { class: 'reader-lead', 'data-say': '' }, text(about));
        // Les images d'une vidéo ou d'un extrait audio avant son texte sont la sienne, sous un autre cadrage : une seule suffit.
        const blocks = played ? shown.blocks.filter((b, i) => b.type !== 'img' || shown.blocks.slice(0, i).some((x) => x.text)) : shown.blocks;
        const nature = natureView(shown, article, images, lead);
        body.replaceChildren(...[note, ...nature, !nature.includes(lead) && lead, ...blocksView(played ? { ...shown, image: null, blocks } : shown, images),
          shown.locked && shown.words < 400 && h('p', { class: 'a-meta reader-note' }, icon('key'), 'Ce site réserve la suite de cet article à ses abonnés.'),
          shown.short && h('p', { class: 'a-meta reader-note' }, icon('note'), 'Texte court : c’est peut-être tout l’article, ou seulement ce que Lookout a pu en lire.')].filter(Boolean));
        scroll.scrollTop = 0;
      };
      fill(page, page.fromFeed ? h('p', { class: 'a-meta reader-note' }, 'La page de l’article ne se laisse pas lire ici : voici le texte que son fil en donne.') : null);
    };
    on.load(asked).then((page) => {
      if (!current()) return;
      const played = page.kind === 'video' || page.kind === 'audio';
      const length = played ? [t(page.kind === 'video' ? 'Vidéo' : 'Audio'), page.media?.seconds && clock(page.media.seconds)].filter(Boolean).join(' ') : page.blocks.some((b) => b.text) && t('{0} min de lecture', page.minutes);
      meta.textContent = [page.site || article.source, page.byline, article.date && fmt.ago(article.date), length].filter(Boolean).join(' · ');
      if (!article.link && page.online && /^https?:\/\//i.test(page.url)) {
        online.hidden = false;
        online.replaceChildren(h('a', { class: 'btn', href: page.url, target: '_blank', rel: 'noopener noreferrer', title: 'Version en ligne', 'aria-label': 'Version en ligne' }, icon('open'), h('span', { class: 'wide-only' }, 'Version en ligne')));
      }
      offer(page);
    }).catch((error) => {
      if (!current()) return;
      // Au moins ce que le fil en dit.
      body.replaceChildren(...[images && isWeb(article.image) && figure(article.image, ''), article.summary && h('p', {}, text(article.summary)),
        h('div', { class: 'error-state' }, icon('warning'), h('span', {}, text(error.message)),
          article.link && h('a', { class: 'btn primary', href: article.link, target: '_blank', rel: 'noopener noreferrer' }, icon('open'), 'Ouvrir sur le site'))].filter(Boolean));
    });
  }

  openDialog((close) => {
    shut = close;
    show(at);
    return [scroll, actions];
  }, { cls: 'dialog reader', label: first.title, onClose: () => { closed = true; hush(); } });
  // D'un article à l'autre : les flèches, ou J et K. S garde l'article.
  scroll.closest('.dialog').addEventListener('keydown', (e) => {
    // Les flèches d'un lecteur vidéo ou audio (avancer, reculer) et d'un champ restent à eux.
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('video, audio, input, textarea, select, [contenteditable]')) return;
    const delta = { ArrowRight: 1, ArrowLeft: -1, ...(singleKeys ? { j: 1, k: -1 } : {}) }[e.key];
    if (delta && list[at + delta]) { e.preventDefault(); show(at + delta); scroll.focus({ preventScroll: true }); } else if (e.key === 's' && singleKeys) actions.querySelector('[data-act=keep]')?.click();
  });
}
