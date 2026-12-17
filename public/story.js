// Couverture complète d'une nouvelle de « L'essentiel », ou d'un sujet que plusieurs médias des fils couvrent : tous les articles qui en parlent, rangés par média, et, sur
// demande, ce que Claude retient de leur comparaison (ce que tous rapportent, ce que chacun ajoute, où ils divergent).
import { h, raw, icon, sfIcon, fmt, t, tn, openDialog } from './ui.js';
import { coverageGroups, modelName } from './shared.js';

/**
 * Ouvre la couverture d'une nouvelle. `on` : link(article, ...contenu) — un lien qui s'ouvre comme ailleurs dans Lookout —,
 * read(article, liste) — le lecteur, ou nul —, compare() — la comparaison par Claude, nulle sans clé Anthropic —, podcast() — un épisode de balado sur la nouvelle, nul sans clé.
 */
export function openStory(article, on) {
  const groups = coverageGroups(article), all = groups.flatMap((g) => g.articles), story = article.story ?? {};
  // Dans le lecteur, on passe d'un média à l'autre : le premier article de chacun, puis les autres.
  const reading = [...groups.map((g) => g.articles[0]), ...groups.flatMap((g) => g.articles.slice(1))];
  openDialog((close) => {
    const result = h('section', { class: 'reader-summary story-compare', hidden: true, 'aria-live': 'polite' });
    // Un épisode de balado sur cette nouvelle : il se prépare en arrière-plan et apparaît dans Balado.
    const cast = on.podcast && groups.length > 1 && h('button', { class: 'btn small', 'data-act': 'cast', onClick: async (e) => {
      const button = e.currentTarget;
      button.disabled = true;
      try {
        await on.podcast();
        document.dispatchEvent(new CustomEvent('lookout:notice', { detail: t('Épisode en préparation : il apparaîtra dans Balado.') }));
      } catch (error) { document.dispatchEvent(new CustomEvent('lookout:notice', { detail: error.message })); button.disabled = false; }
    } }, sfIcon('headphones'), 'Raconter en balado');
    const compare = on.compare && groups.length > 1 && h('button', { class: 'btn small', 'data-act': 'compare', onClick: async (e) => {
      const button = e.currentTarget;
      button.disabled = true;
      result.hidden = false;
      result.replaceChildren(h('p', { class: 'a-meta wrap' }, 'Lecture des articles, puis comparaison…'), h('div', { class: 'skeleton', role: 'status', 'aria-label': 'Chargement' }, h('i'), h('i'), h('i'), h('i')));
      try {
        const done = await on.compare();
        const adds = done.outlets.filter((o) => o.adds);
        result.replaceChildren(...[
          h('h3', {}, 'Ce que tous rapportent'), h('ul', {}, done.summary.map((p) => h('li', {}, raw(p)))),
          h('h3', {}, 'Ce que chacun ajoute'), adds.length ? h('ul', {}, adds.map((o) => h('li', {}, h('strong', {}, raw(o.source)), raw(` — ${o.adds}`))))
            : h('p', {}, 'Aucun média n’ajoute rien d’important aux autres.'),
          done.differences.length > 0 && h('h3', {}, 'Où ils divergent'), done.differences.length > 0 && h('ul', {}, done.differences.map((p) => h('li', {}, raw(p)))),
          h('small', {}, t('Comparaison par {0}, d’après {1} articles lus en entier sur {2}. À vérifier dans les articles.', modelName(done.model), done.read, done.outlets.length)),
        ].filter(Boolean));
      } catch (error) {
        result.replaceChildren(h('span', { class: 'note' }, icon('warning'), raw(error.message)));
        button.disabled = false;
      }
    } }, sfIcon('bolt.fill'), 'Comparer les médias');
    const list = h('div', { class: 'saved-list story-list' }, groups.flatMap((g) => [
      h('h4', { class: 'day-label' }, raw(g.name), g.articles.length > 1 && raw(` · ${tn(g.articles.length, '{0} article', '{0} articles')}`)),
      ...g.articles.map((a) => h('div', { class: 'saved-item story-item' },
        on.link(a, h('span', { class: 'a-title' }, raw(a.title)), a.summary && h('span', { class: 'a-summary' }, raw(a.summary)), a.date && h('span', { class: 'a-meta' }, raw(fmt.ago(a.date)))),
        on.read && h('button', { class: 'icon-btn', 'data-act': 'read', title: 'Lire ici', 'aria-label': t('{0} : {1}', t('Lire ici'), a.title), onClick: () => on.read(a, reading) }, icon('reader')))),
    ]));
    const facts = [tn(groups.length, '{0} média', '{0} médias'), tn(all.length, '{0} article', '{0} articles'), story.first && t('premier article {0}', fmt.ago(story.first))].filter(Boolean).join(' · ');
    return [
      h('h3', {}, raw(article.title)), h('p', { class: 'a-meta wrap' }, raw(facts)),
      result, list,
      h('div', { class: 'actions' }, compare, cast, on.read && h('button', { class: 'btn', 'data-act': 'read-all', onClick: () => on.read(reading[0], reading) }, icon('reader'), 'Tout lire ici'), h('span', { class: 'grow' }),
        h('button', { class: 'btn primary', onClick: close }, 'Fermer')),
    ];
  }, { cls: 'dialog wide story', label: article.title });
}
