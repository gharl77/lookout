// Lecteur d'article : le serveur extrait le texte principal de la page et le renvoie en blocs ; rien de la page d'origine
// n'est exécuté ici. On passe d'un article à l'autre de la même liste sans refermer.
import { h, raw, icon, sfIcon, fmt, t, api, openDialog, share } from './ui.js';
import { modelName } from './shared.js';

const picture = (src, alt = '') => h('img', { src, alt: raw(alt), loading: 'lazy', referrerpolicy: 'no-referrer', onError: (e) => e.target.remove() });
const text = (value) => document.createTextNode(value);

/** Blocs de texte d'une page -> éléments. Les éléments de liste qui se suivent forment une seule liste. */
function blocksView(page, images) {
  const blocks = page.blocks.filter((b) => b.type !== 'img' || (images && b.src !== page.image)), out = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'li') {
      const items = [];
      while (blocks[i]?.type === 'li') items.push(h('li', {}, text(blocks[i++].text)));
      i--;
      out.push(h('ul', {}, items));
    } else if (b.type === 'img') out.push(h('figure', {}, picture(b.src, b.alt)));
    else out.push(h(b.type === 'h' ? 'h3' : b.type === 'quote' ? 'blockquote' : b.type === 'pre' ? 'pre' : 'p', {}, text(b.text)));
  }
  const lead = images && page.image && page.blocks[0]?.type !== 'img' && picture(page.image);
  return [lead && h('figure', {}, lead), ...out].filter(Boolean);
}

/**
 * Ouvre un article. `list` : les articles entre lesquels on se déplace ; `images` : montrer les images ; `on` : ce que le
 * tableau de bord sait faire (opened, isSaved, toggleSaved — nul si l'on ne peut pas garder —, summarize : a-t-on une clé).
 */
export function openReader(first, { list = [first], images = true, singleKeys = true, on }) {
  let at = Math.max(0, list.findIndex((a) => a.id === first.id)), turn = 0, closed = false;
  if (!list.some((a) => a.id === first.id)) list = [first, ...list];
  const meta = h('div', { class: 'a-meta' }), title = h('h2', {}), summary = h('aside', { class: 'reader-summary', hidden: true, 'aria-live': 'polite' }), body = h('div', { class: 'reader-body' });
  // Le texte a le focus : les flèches verticales, la barre d'espace et Page suivante le font défiler.
  const scroll = h('div', { class: 'reader-scroll', tabindex: '0', 'data-focus': '' }, h('article', { class: 'reader-text' }, meta, title, summary, body));
  const actions = h('div', { class: 'actions' });
  const skeleton = (n) => h('div', { class: 'skeleton', role: 'status', 'aria-label': 'Chargement' }, Array.from({ length: n }, () => h('i')));
  let shut = () => {};

  function show(i) {
    at = i;
    const article = list[at], mine = ++turn, current = () => !closed && mine === turn;
    on.opened(article);
    meta.textContent = [article.source, article.date && fmt.ago(article.date)].filter(Boolean).join(' · ');
    title.textContent = article.title;
    summary.hidden = true;
    body.replaceChildren(skeleton(12));
    scroll.scrollTop = 0;
    const keep = on.toggleSaved && h('button', { class: 'btn', 'data-act': 'keep', 'aria-pressed': String(on.isSaved(article)), title: 'À lire plus tard', onClick: async (e) => {
      const button = e.currentTarget;
      button.setAttribute('aria-pressed', String(!on.isSaved(article)));
      await on.toggleSaved(article);
      button.setAttribute('aria-pressed', String(on.isSaved(article)));
    } }, sfIcon('bookmark.fill'), h('span', { class: 'wide-only' }, 'À lire plus tard'));
    // Résumé par Claude : offert quand le profil a une clé (la sienne, dans Réglages → Résumé par courriel, ou la clé partagée).
    const summarize = on.summarize && h('button', { class: 'btn', title: 'Résumer', onClick: async (e) => {
      const button = e.currentTarget;
      button.disabled = true;
      summary.hidden = false;
      summary.replaceChildren(skeleton(4));
      try {
        const done = await api('/api/reader/summary', { method: 'POST', body: { url: article.link }, asViewed: false });
        if (!current()) return;
        summary.replaceChildren(h('h3', {}, 'En bref'), h('ul', {}, done.points.map((p) => h('li', {}, text(p)))), h('small', {}, t('Résumé par {0}. À vérifier dans le texte.', modelName(done.model))));
      } catch (error) {
        if (!current()) return;
        summary.replaceChildren(h('span', { class: 'note' }, icon('warning'), text(error.message)));
        button.disabled = false;
      }
    } }, sfIcon('bolt.fill'), h('span', { class: 'wide-only' }, 'Résumer'));
    const step = (delta, label, ic) => h('button', { class: 'btn', disabled: !list[at + delta], title: label, 'aria-label': label, onClick: () => show(at + delta) }, icon(ic));
    const several = list.length > 1 && h('span', { class: 'reader-steps' }, step(-1, 'Article précédent', 'left'), h('small', { class: 'a-meta' }, raw(`${at + 1} / ${list.length}`)), step(1, 'Article suivant', 'right'));
    actions.replaceChildren(...[keep, summarize, h('button', { class: 'btn', title: 'Partager', 'aria-label': 'Partager', onClick: () => share(article.title, article.link) }, icon('share')), several, h('span', { class: 'grow' }),
      h('a', { class: 'btn', href: article.link, target: '_blank', rel: 'noopener noreferrer', title: 'Ouvrir sur le site' }, icon('open'), h('span', { class: 'wide-only' }, 'Ouvrir sur le site')),
      h('button', { class: 'btn primary', onClick: () => shut() }, 'Fermer')].filter(Boolean));
    api('/api/reader', { method: 'POST', body: { url: article.link }, asViewed: false }).then((page) => {
      if (!current()) return;
      meta.textContent = [page.site || article.source, page.byline, article.date && fmt.ago(article.date), t('{0} min de lecture', page.minutes)].filter(Boolean).join(' · ');
      body.replaceChildren(...blocksView(page, images));
    }).catch((error) => {
      if (!current()) return;
      body.replaceChildren(h('div', { class: 'error-state' }, icon('warning'), h('span', {}, text(error.message)),
        h('a', { class: 'btn primary', href: article.link, target: '_blank', rel: 'noopener noreferrer' }, icon('open'), 'Ouvrir sur le site')));
    });
  }

  openDialog((close) => {
    shut = close;
    show(at);
    return [scroll, actions];
  }, { cls: 'dialog reader', label: first.title, onClose: () => { closed = true; } });
  // D'un article à l'autre : les flèches, ou J et K. S garde l'article.
  scroll.closest('.dialog').addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const delta = { ArrowRight: 1, ArrowLeft: -1, ...(singleKeys ? { j: 1, k: -1 } : {}) }[e.key];
    if (delta && list[at + delta]) { e.preventDefault(); show(at + delta); scroll.focus({ preventScroll: true }); } else if (e.key === 's' && singleKeys) actions.querySelector('[data-act=keep]')?.click();
  });
}
