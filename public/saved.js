// « À lire plus tard » : la liste des articles gardés, l'ajout d'une page par son adresse, et les étiquettes.
import { h, raw, icon, sfIcon, fmt, t, tn, openMenu, openDialog, confirmDialog, refill, copyText, share } from './ui.js';
import { LIMITS, searcher } from './shared.js';

/** Étiquettes en usage, les plus courantes d'abord : [[étiquette, nombre]]. */
export function labelsIn(list) {
  const counts = new Map();
  for (const a of list) for (const label of a.labels ?? []) counts.set(label, (counts.get(label) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Choix des étiquettes d'un article : celles en usage, ou une nouvelle. `done(étiquettes)` à chaque changement. */
function labelDialog(article, known, done) {
  openDialog((close) => {
    let chosen = [...article.labels ?? []];
    const list = h('div', { class: 'pick-list' }), input = h('input', { class: 'field', maxlength: '30', placeholder: t('Nouvelle étiquette'), 'aria-label': 'Nouvelle étiquette', autocomplete: 'off' });
    const same = (a, b) => a.toLowerCase() === b.toLowerCase();
    const set = (labels) => { chosen = labels.slice(0, LIMITS.labels); done(chosen); draw(); };
    const draw = () => refill(list, [...new Set([...known, ...chosen])].map((label) => {
      const on = chosen.some((x) => same(x, label));
      return h('button', { class: 'pick', role: 'checkbox', 'aria-checked': String(on), onClick: () => set(on ? chosen.filter((x) => !same(x, label)) : [...chosen, label]) }, icon(on ? 'check-on' : 'check-off'), h('span', {}, raw(label)));
    }));
    draw();
    return [h('h3', {}, 'Étiquettes'), h('p', { class: 'one-line' }, raw(article.title)), list,
      h('form', { class: 'field-row', novalidate: true, onSubmit: (e) => { e.preventDefault(); const label = input.value.trim(); if (!label) return; input.value = ''; if (!chosen.some((x) => same(x, label))) set([...chosen, label]); } }, input, h('button', { class: 'btn', type: 'submit' }, icon('plus'), 'Ajouter')),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onClick: close }, 'Terminé'))];
  });
}

/**
 * La liste. `list()` : les articles gardés ; `remove(ids)`, `label(id, étiquettes)` et `add(adresse)` (promesse) les changent ;
 * `link(article, …)` : le lien qui ouvre un article ; `read(article)` : le lecteur, nul si l'article ne s'y lit pas.
 */
export function openSaved({ list, remove, label, add, link, read, book = null }) {
  let redraw = () => {};
  openDialog((close) => {
    const view = { query: '', label: null };   // null : toutes ; '' : sans étiquette
    const body = h('div', { class: 'saved-list' }), chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Étiquettes' }), note = h('p', { class: 'a-meta', role: 'status', hidden: true });
    const query = h('input', { class: 'field search-input', type: 'search', placeholder: t('Chercher dans la liste'), 'aria-label': 'Chercher dans la liste', autocomplete: 'off', spellcheck: 'false', onInput: () => { view.query = query.value; draw(); } });
    const say = (text) => { note.hidden = !text; note.textContent = text; };
    /** Fait les livres l'un après l'autre ; ce qui est déjà fait reste dit si un autre échoue. `parts` : [[articles, { n, of } ou null]]. */
    const make = async (parts, send) => {
      const said = [];
      for (const [items, part] of parts) {
        say([...said, part ? t('Livre {0} de {1} en préparation…', part.n, part.of) : t('Livre en préparation…')].join(' '));
        try { said.push(await book(items, send, part)); } catch (error) { said.push(error.message); break; }
      }
      say(said.join(' '));
    };
    const input = h('input', { class: 'field', type: 'text', inputmode: 'url', placeholder: t('Garder une page : collez son adresse'), 'aria-label': 'Adresse d’une page à garder', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    const button = h('button', { class: 'btn', type: 'submit' }, icon('plus'), 'Garder');
    const form = h('form', { class: 'field-row', novalidate: true, onSubmit: async (e) => {
      e.preventDefault();
      const url = input.value.trim();
      if (!url) return input.focus();
      button.disabled = true;
      say(t('Lecture de la page…'));
      try { const kept = await add(url); input.value = ''; say(t('Gardé : {0}', kept.title)); draw(); } catch (error) { say(error.message); } finally { button.disabled = false; }
    } }, input, button);
    const menu = (anchor, a) => openMenu(anchor, [
      { label: 'Étiquettes…', icon: icon('tag'), action: () => labelDialog(a, labelsIn(list()).map(([name]) => name), (labels) => { label(a.id, labels); draw(); }) },
      navigator.share ? { label: 'Partager…', icon: icon('share'), action: () => share(a.title, a.link) } : { label: 'Copier le lien', icon: icon('link'), action: () => copyText(a.link) },
      '-', { label: 'Retirer de la liste', icon: icon('close'), action: () => { remove([a.id]); draw(); } }]);
    const row = (a) => h('div', { class: 'saved-item' },
      link(a, h('span', { class: 'a-title' }, raw(a.title || a.link)), h('span', { class: 'a-meta' }, raw([a.source, a.date && fmt.ago(a.date)].filter(Boolean).join(' · ')), (a.labels ?? []).map((x) => h('i', { class: 'label-tag' }, raw(x))))),
      read(a) && h('button', { class: 'icon-btn', 'data-act': 'read', title: 'Lire ici', 'aria-label': t('{0} : {1}', t('Lire ici'), a.title), onClick: () => read(a)() }, icon('reader')),
      h('button', { class: 'icon-btn', 'data-act': 'more', title: 'Actions', 'aria-label': t('Actions pour {0}', a.title), 'aria-haspopup': 'menu', onClick: (e) => menu(e.currentTarget, a) }, icon('more')),
      h('button', { class: 'icon-btn', 'data-act': 'remove', title: 'Retirer de la liste', 'aria-label': t('Retirer {0}', a.title), onClick: () => { remove([a.id]); draw(); } }, icon('close')));
    let shownNow = [];
    const draw = () => {
      const all = list(), labels = labelsIn(all), has = searcher(view.query);
      if (view.label && !labels.some(([name]) => name === view.label)) view.label = null;
      const shown = all.filter((a) => (view.label === null || (view.label === '' ? !a.labels?.length : a.labels?.includes(view.label))) && (!has || has(`${a.title} ${a.source} ${(a.labels ?? []).join(' ')}`)));
      shownNow = shown;
      epub.hidden = !book || !shown.length;
      query.hidden = all.length < 8 && !view.query;
      chips.hidden = !labels.length;
      const chip = (value, name, count) => h('button', { class: `pill${view.label === value ? ' on' : ''}`, 'aria-pressed': String(view.label === value), onClick: () => { view.label = value; draw(); } }, raw(`${name} · ${count}`));
      chips.replaceChildren(chip(null, t('Tout'), all.length), ...labels.map(([name, count]) => chip(name, name, count)), ...(all.some((a) => !a.labels?.length) ? [chip('', t('Sans étiquette'), all.filter((a) => !a.labels?.length).length)] : []));
      // Au clavier, on reste au même rang.
      const rows = () => [...body.querySelectorAll('.saved-item')], focused = body.contains(document.activeElement) ? document.activeElement : null, at = focused ? rows().indexOf(focused.closest('.saved-item')) : -1, kind = focused?.dataset.act ? `[data-act="${focused.dataset.act}"]` : 'a';
      body.replaceChildren(...(shown.length ? shown.map(row) : [h('p', {}, all.length ? 'Rien ne correspond.' : 'Les articles que vous gardez apparaîtront ici.')]));
      if (focused) (rows()[Math.min(Math.max(0, at), rows().length - 1)]?.querySelector(kind) ?? input).focus({ preventScroll: true });
      empty.hidden = !all.length;
    };
    const empty = h('button', { class: 'btn', onClick: async () => {
      if (await confirmDialog('Vider la liste ?', 'Tous les articles gardés seront retirés de la liste.', 'Vider')) { remove(list().map((a) => a.id)); draw(); }
    } }, 'Tout retirer');
    // Les articles montrés (ceux de l'étiquette ou de la recherche en cours) en livre EPUB pour une liseuse : vingt par livre, cinq livres au plus.
    const epub = h('button', { class: 'btn', hidden: true, 'aria-haspopup': 'menu', onClick: (e) => {
      const taken = shownNow.slice(0, LIMITS.book * LIMITS.books).map((a) => ({ id: a.id, url: a.link, title: a.title, source: a.source, date: a.date }));
      const of = Math.ceil(taken.length / LIMITS.book);
      const parts = Array.from({ length: of }, (_, i) => [taken.slice(i * LIMITS.book, (i + 1) * LIMITS.book), of > 1 ? { n: i + 1, of } : null]);
      if (of > 1) say([t('Un livre prend {0} articles : voici {1} livres.', LIMITS.book, of), shownNow.length > taken.length && t('Seuls les {0} premiers articles y entrent ; choisissez une étiquette ou cherchez pour prendre les autres.', taken.length)].filter(Boolean).join(' '));
      openMenu(e.currentTarget, [
        // Un téléchargement par clic : les navigateurs en bloquent plusieurs d'affilée.
        ...parts.map((x) => ({ label: x[1] ? t('Télécharger le livre {0} ({1})', x[1].n, tn(x[0].length, '{0} article', '{0} articles')) : t('Télécharger le livre ({0})', tn(x[0].length, '{0} article', '{0} articles')), icon: icon('arrow-down'), action: () => make([x], false) })),
        book.reader() && { label: of > 1 ? t('Envoyer les {0} livres à ma liseuse', of) : 'Envoyer à ma liseuse', icon: icon('share'), action: () => make(parts, true) }]);
    } }, sfIcon('book.fill'), 'Livre EPUB');
    redraw = draw;
    draw();
    setTimeout(() => (body.querySelector('a') ?? input).focus({ preventScroll: true }));
    return [h('h3', {}, 'À lire plus tard'), form, note, chips, query, body, h('div', { class: 'actions' }, empty, epub, h('button', { class: 'btn primary', onClick: close }, 'Terminé'))];
  }, { cls: 'dialog wide', onClose: () => { redraw = () => {}; document.removeEventListener('lookout:articles', refresh); } });
  const refresh = () => redraw();
  document.addEventListener('lookout:articles', refresh);
}

/** Une page envoyée d'ailleurs (signet, menu Partager) : on demande avant de la garder. */
export function askKeep({ url, title }, add) {
  let host = url;
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { /* telle quelle */ }
  openDialog((close) => {
    const note = h('p', { class: 'a-meta', role: 'status' }), button = h('button', { class: 'btn primary', autofocus: true }, icon('bookmark'), 'Garder');
    button.addEventListener('click', async () => {
      button.disabled = true;
      note.textContent = t('Lecture de la page…');
      try { const kept = await add(url, title); close(); document.dispatchEvent(new CustomEvent('lookout:notice', { detail: t('Gardé : {0}', kept.title) })); } catch (error) { note.textContent = error.message; button.disabled = false; }
    });
    return [h('h3', {}, 'Garder cette page à lire plus tard ?'), h('p', {}, raw(title || host), title && h('small', { class: 'one-line' }, raw(host))), note,
      h('div', { class: 'actions' }, h('button', { class: 'btn', onClick: close }, 'Annuler'), button)];
  });
}
