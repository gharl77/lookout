// Trouver un fil : on tape l'adresse d'un site, d'un fil, d'une chaîne ou d'un balado, ou quelques mots ; le serveur
// cherche (voir lib/discover.js), et l'on choisit parmi ce qu'il a trouvé.
import { h, raw, icon, fmt, t, tn, api, openDialog, refill } from './ui.js';
import { sectionFromFeeds, isTopicFeed } from './shared.js';

const feedFacts = (f) => [f.audio && t('Balado'), isTopicFeed(f.url) && t('Actualité du sujet'), f.audio ? tn(f.count, '{0} épisode', '{0} épisodes') : tn(f.count, '{0} article', '{0} articles'), f.latest && t('le dernier {0}', fmt.ago(f.latest))].filter(Boolean).join(' · ');
/** Plusieurs fils trouvés : on choisit lesquels. Renvoie ceux qui sont cochés (aucun si la fenêtre est fermée). */
const chooseFeeds = (feeds) => new Promise((resolve) => {
  const picked = new Set(feeds.slice(0, 1));
  let answer = [];
  openDialog((close) => {
    const list = h('div', { class: 'pick-list' }), add = h('button', { class: 'btn primary', onClick: () => { answer = feeds.filter((f) => picked.has(f)); close(); } }, 'Ajouter');
    const draw = () => {
      refill(list, feeds.map((f) => h('button', { class: 'pick', role: 'checkbox', 'aria-checked': String(picked.has(f)), onClick: () => { if (!picked.delete(f)) picked.add(f); draw(); } },
        icon(picked.has(f) ? 'check-on' : 'check-off'), h('span', {}, raw(f.title), h('small', {}, raw(` ${feedFacts(f)}`)), f.samples[0] && h('small', { class: 'sample' }, raw(f.samples[0]))))));
      add.disabled = !picked.size;
    };
    draw();
    return [h('h3', {}, 'Plusieurs fils trouvés'), h('p', {}, 'Cochez ceux que vous voulez suivre.'), list, h('div', { class: 'actions' }, h('button', { class: 'btn', onClick: close }, 'Annuler'), add)];
  }, { cls: 'dialog wide', onClose: () => resolve(answer) });
});
/** Cherche ce qu'on a tapé et renvoie les fils à ajouter : le seul trouvé, ou ceux qu'on choisit. Une erreur peut porter le fil qu'on peut ajouter quand même (`suggestion`), ou la page sans fil qu'on peut suivre (`page`). */
export async function searchFeeds(typed) {
  const { feeds, failure, suggestion, page } = await api(`/api/feeds/discover?q=${encodeURIComponent(typed)}`);
  // `page` : une page sans fil, dont les liens d'articles peuvent se suivre.
  if (!feeds.length) throw Object.assign(new Error(failure ?? t('Aucun fil trouvé sur cette page. Essayez l’adresse d’une de ses rubriques, ou celle du fil lui-même.')), { suggestion, page: page ? { ...page, page: true } : null });
  return feeds.length === 1 ? feeds : chooseFeeds(feeds);
}

/** Suivre un site ou un sujet : la recherche d'un fil, puis une section faite de ce qu'on a trouvé. */
export function followDialog(onAdd) {
  openDialog((close) => {
    const status = h('p', { class: 'a-meta', role: 'status' }), input = h('input', { class: 'field', placeholder: t('ex. ledevoir.com, github.com/home-assistant/core, Canadiens de Montréal'), 'aria-label': 'Adresse d’un site ou d’un fil, ou un sujet', autofocus: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    const button = h('button', { class: 'btn primary', type: 'submit' }, 'Chercher');
    const add = (typed, feeds) => {
      close();
      const s = sectionFromFeeds(feeds.length > 1 ? typed.replace(/^https?:\/\/(www\.)?|\/.*$/g, '') : feeds[0].title, feeds.map((f) => ({ name: f.title, url: f.url, page: f.page === true })), '');
      if (feeds.every((f) => f.audio)) { s.icon = 'headphones'; Object.assign(s.feed, { ordering: 'newest', maxAgeHours: 0 }); }
      if (feeds.every((f) => isTopicFeed(f.url))) Object.assign(s.feed, { ordering: 'newest', maxAgeHours: 168 });   // toute la semaine : on écrit peu sur bien des sujets
      onAdd(s);
    };
    return h('form', { style: { display: 'contents' }, novalidate: true, onSubmit: async (e) => {
      e.preventDefault();
      const typed = input.value.trim();
      if (!typed) return input.focus();
      button.disabled = true;
      status.textContent = t('Recherche…');
      try {
        const feeds = await searchFeeds(typed);
        if (!input.isConnected) return;   // fenêtre fermée pendant la recherche (« Annuler », Échap) : rien n'est ajouté
        if (feeds.length) add(typed, feeds); else status.textContent = '';
      } catch (error) {
        if (!input.isConnected) return;
        status.replaceChildren(document.createTextNode(`${error.message} `), ...(error.page ? [h('button', { class: 'btn small', type: 'button', onClick: () => add(typed, [error.page]) }, 'Suivre ses liens')]
          : error.suggestion ? [h('button', { class: 'btn small', type: 'button', onClick: () => add(typed, [error.suggestion]) }, 'Ajouter quand même')] : []));
      } finally { button.disabled = false; }
    } }, h('h3', {}, 'Suivre un site ou un sujet'), h('p', {}, 'L’adresse d’un site, d’un fil, d’une chaîne ou d’un balado, le nom d’un balado, ou quelques mots.'), input, status,
    h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onClick: close }, 'Annuler'), button));
  });
}
