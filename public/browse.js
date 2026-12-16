// « Tout voir » : tous les articles d'une section, ou d'une page, à parcourir d'un trait. Une carte n'en montre que quelques-uns.
import { h, raw, icon, fmt, t, tn, openDialog } from './ui.js';
import { articleRow } from './cards.js';
import { articleFilter, articleAddress, topicClusters, searcher, fold } from './shared.js';

const STEP = 40, CHOICES = 'lookout.toutVoir';
/** Choix propres à cet appareil : seulement les non lus, et marquer comme lu ce qui a défilé. */
function choices() { try { return { unread: true, scroll: false, ...JSON.parse(localStorage.getItem(CHOICES)) }; } catch { return { unread: true, scroll: false }; } }
function keepChoices({ unread, scroll }) { try { localStorage.setItem(CHOICES, JSON.stringify({ unread, scroll })); } catch { /* stockage indisponible */ } }

const idsOf = (article) => (article.members ? article.members.map((m) => m.id) : [article.id]);
/**
 * Articles à parcourir, une fois chacun : [{ article, section, related, ids }]. Les articles de sources différentes sur un même sujet
 * n'en font qu'un, si c'est le réglage. Les plus récents d'abord, sauf L'essentiel, qui garde son classement.
 */
export function gather(sections, articlesOf, general) {
  const known = new Map();
  for (const section of sections) {
    const keep = articleFilter(section.kind === 'top' ? { ...section.feed, maxAgeHours: 0 } : section.feed, general);
    for (const article of articlesOf(section) ?? []) {
      const address = (article.link && articleAddress(article.link)) || article.id;
      if (!known.has(address) && keep(article)) known.set(address, { article, section, related: (article.others ?? []).slice(0, 4), ids: idsOf(article) });
    }
  }
  let entries = [...known.values()];
  const ranked = sections.length === 1 && sections[0].kind === 'top';
  if (ranked) return entries;
  entries.sort((a, b) => (b.article.date ?? 0) - (a.article.date ?? 0));
  if (general.dedupeArticles && general.groupTopics) {
    const topics = topicClusters(entries.filter((e) => !e.article.audio).map((e) => e.article)), first = new Map();
    entries = entries.filter((e) => {
      const topic = topics.get(e.article.id), main = topic === undefined ? null : first.get(topic);
      if (topic === undefined) return true;
      if (!main) { first.set(topic, e); return true; }
      main.ids = [...main.ids, ...e.ids];
      if (e.article.source && e.article.source !== main.article.source && main.related.length < 4 && !main.related.some((x) => x.source === e.article.source)) main.related = [...main.related, { ...e.article, section: e.section }];
      return false;
    });
  }
  return entries;
}

/**
 * Ouvre la fenêtre. `sections` : celles à réunir ; `load(section)` : tous ses articles (promesse) ; `known(section)` : ceux que la page a
 * déjà ; `ctx` : ce que les cartes savent faire ; `read(article, section, liste)` : le lecteur, sur la liste affichée.
 */
export function openBrowse({ title, sections, general, ctx, load, known, read }) {
  const view = { ...choices(), source: '', query: '' }, rows = new Map();   // id d'article -> { entry, row, stamp }
  let entries = [], list = [], drawn = 0, day = null, flushTimer = null, loading = true, closed = false, cleanup = () => {};
  const passed = new Set();   // ce qui a défilé, à marquer comme lu
  const isRead = (e) => ctx.isRead(e.article), stampOf = (e) => `${isRead(e)}|${ctx.isNew(e.article, e.section)}|${ctx.isSaved(e.article)}`;
  const ranked = sections.length === 1 && sections[0].kind === 'top';

  openDialog((close) => {
    const body = h('div', { class: 'browse-list', role: 'group', 'aria-label': raw(title) }), status = h('p', { class: 'a-meta', role: 'status' });
    const more = h('div', { class: 'browse-more' });
    const query = h('input', { class: 'field search-input', type: 'search', placeholder: t('Chercher dans cette liste'), 'aria-label': 'Chercher dans cette liste', autocomplete: 'off', spellcheck: 'false', onInput: (e) => { view.query = e.target.value; reset(); } });
    const sources = h('select', { class: 'field', 'aria-label': 'Source', onChange: (e) => { view.source = e.target.value; reset(); } });
    const modes = h('div', { class: 'seg', role: 'group' });
    const scroll = h('label', { class: 'check-line' }, h('input', { type: 'checkbox', checked: view.scroll, onChange: (e) => { view.scroll = e.target.checked; keepChoices(view); } }), h('span', {}, 'Marquer comme lu en défilant'));
    const all = h('button', { class: 'btn', onClick: () => { const ids = list.filter((e) => !isRead(e)).flatMap((e) => e.ids); if (ids.length) ctx.setRead(ids, true); } }, icon('check-on'), 'Tout marquer comme lu');

    const rowCtx = Object.create(ctx, {
      alsoIn: { value: null }, browse: { value: null },
      related: { value: (article) => rows.get(article.id)?.entry.related ?? list.find((e) => e.article.id === article.id)?.related ?? [] },
      readArticle: { get: () => (ctx.readArticle ? (article) => read(article, rows.get(article.id)?.entry.section ?? null, list.map((e) => e.article)) : null) },
    });
    const build = (entry) => articleRow(entry.article, 'list', { ...entry.section, feed: { ...entry.section.feed, showImages: entry.section.feed.showImages !== false, showSource: true, showTime: true } }, rowCtx);
    const draw = (entry) => { const row = build(entry); row.setAttribute('role', 'article'); rows.set(entry.article.id, { entry, row, stamp: stampOf(entry) }); watcher.observe(row); return row; };
    const dayLabel = (ms) => { const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 864e5); return days <= 0 ? t("Aujourd'hui") : days === 1 ? t('Hier') : fmt.longDate(ms); };

    /** Ajoute les articles suivants. */
    const extend = () => {
      const out = [];
      for (const entry of list.slice(drawn, drawn + STEP)) {
        const label = !ranked && entry.article.date ? dayLabel(entry.article.date) : null;
        if (label && label !== day) out.push(h('h4', { class: 'day-label' }, raw(day = label)));
        out.push(draw(entry));
      }
      drawn = Math.min(list.length, drawn + STEP);
      body.insertBefore(h('div', { class: 'rows' }, out), more);
      more.hidden = drawn >= list.length;
    };
    const counts = () => {
      const unread = entries.filter((e) => !isRead(e)).length;
      modes.replaceChildren(...[[true, t('Non lus'), unread], [false, t('Tous'), entries.length]].map(([value, name, count]) => h('button', { 'aria-pressed': String(view.unread === value), onClick: () => { view.unread = value; keepChoices(view); reset(); } }, raw(`${name} (${count})`))));
      all.disabled = !list.some((e) => !isRead(e));
    };
    /** Refait la liste. Ce qui vient d'être lu n'en sort pas tant qu'on n'y touche pas. */
    const reset = () => {
      const has = searcher(view.query), match = (e) => !has || has.folded(e.hay ??= fold(`${e.article.title} ${e.article.summary ?? ''} ${e.article.original?.title ?? ''} ${e.article.original?.summary ?? ''} ${e.article.source ?? ''}`));
      list = entries.filter((e) => (!view.unread || !isRead(e)) && (!view.source || e.article.source === view.source) && match(e));
      for (const { row } of rows.values()) watcher.unobserve(row);
      rows.clear();
      passed.clear();
      drawn = 0;
      day = null;
      body.replaceChildren(more);
      body.scrollTop = 0;
      if (list.length) extend(); else more.hidden = true;
      counts();
      status.replaceChildren(...(loading ? [h('span', { class: 'spinner' }), raw(` ${t('Chargement…')}`)] : [raw(list.length ? tn(list.length, '{0} article', '{0} articles') : view.query || view.source ? t('Aucun article ne correspond.') : view.unread && entries.length ? t('Tout est lu.') : t('Aucun article pour le moment.'))]));
    };
    const take = (articlesOf) => {
      entries = gather(sections, articlesOf, general);
      const names = [...new Set(entries.map((e) => e.article.source).filter(Boolean))].sort((a, b) => a.localeCompare(b));
      sources.hidden = names.length < 2;
      sources.replaceChildren(h('option', { value: '' }, t('Toutes les sources')), ...names.map((name) => h('option', { value: name, selected: name === view.source }, raw(name))));
      reset();
    };

    // Au bas de la liste, la suite arrive d'elle-même. Un article passé au-dessus du haut a défilé.
    const seen = new WeakSet();
    const watcher = new IntersectionObserver((changes) => {
      for (const c of changes) {
        if (c.target === more) { if (c.isIntersecting && drawn < list.length) extend(); continue; }
        if (c.isIntersecting) seen.add(c.target);
        else if (view.scroll && seen.has(c.target) && c.rootBounds && c.boundingClientRect.bottom <= c.rootBounds.top + 1) passed.add(c.target.dataset.article);
      }
      if (passed.size) { clearTimeout(flushTimer); flushTimer = setTimeout(flush, 700); }
    }, { root: body, rootMargin: '0px 0px 240px 0px' });
    const flush = () => {
      const ids = [...passed].map((id) => rows.get(id)?.entry).filter((e) => e && !isRead(e)).flatMap((e) => e.ids);
      passed.clear();
      if (ids.length) ctx.setRead(ids, true);
    };
    watcher.observe(more);
    /** Ce qui vient d'être lu, gardé ou marqué (ici, dans le lecteur, sur un autre appareil) : sa rangée suit. */
    const refresh = () => {
      for (const [id, known] of rows) {
        const stamp = stampOf(known.entry);
        if (stamp === known.stamp) continue;
        const { row } = known, act = row.contains(document.activeElement) ? document.activeElement.dataset.act : null;
        watcher.unobserve(row);
        const next = draw(known.entry);
        if (seen.has(row)) seen.add(next);
        row.replaceWith(next);
        if (act) (next.querySelector(`[data-act="${act}"]`) ?? next.querySelector('.row-link'))?.focus({ preventScroll: true });
        rows.set(id, { entry: known.entry, row: next, stamp });
      }
      counts();
    };
    document.addEventListener('lookout:articles', refresh);
    body.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || general.singleKeys === false) return;
      const links = [...body.querySelectorAll('.row-link')], at = links.findIndex((x) => x.closest('.article-row').contains(document.activeElement)), here = links[at] && rows.get(links[at].closest('.article-row').dataset.article)?.entry;
      const go = (next) => { if (next) { next.focus({ preventScroll: true }); next.closest('.article-row').scrollIntoView({ block: 'nearest' }); } };
      if (e.key === 'j') go(links[at + 1]); else if (e.key === 'k') go(links[Math.max(0, at - 1)]);
      else if (!here) return;
      else if (e.key === 'o') links[at].click();
      else if (e.key === 'v') rowCtx.readArticle?.(here.article);
      else if (e.key === 's' && ctx.canSave) ctx.toggleSaved(here.article, here.section);
      else if (e.key === 'u') ctx.setRead(here.ids, !isRead(here));
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    cleanup = () => { closed = true; document.removeEventListener('lookout:articles', refresh); watcher.disconnect(); clearTimeout(flushTimer); flush(); };

    take(known);
    Promise.all(sections.map(async (s) => [s.id, await load(s).catch(() => known(s))])).then((loaded) => {
      const lists = new Map(loaded);
      loading = false;
      if (!closed) take((s) => lists.get(s.id));
    });
    setTimeout(() => body.querySelector('.row-link')?.focus({ preventScroll: true }));
    return [h('div', { class: 'browse-head' }, h('h3', {}, raw(title)), h('button', { class: 'icon-btn', 'aria-label': 'Fermer', title: 'Fermer', onClick: close }, icon('close'))),
      h('div', { class: 'browse-tools' }, modes, sources, query), body,
      h('div', { class: 'actions' }, status, scroll, all)];
  }, { cls: 'dialog browse', label: title, onClose: () => cleanup() });
}
