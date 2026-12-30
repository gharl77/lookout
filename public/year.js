// « L'année » : une page, pas une fenêtre. Les moments marquants de l'année, mois après mois, avec un repère des mois sur le côté
// (au-dessus, sur un téléphone), des catégories à filtrer et une recherche.
import { h, raw, icon, fmt, t, tn } from './ui.js';
import { searcher } from './shared.js';

// Une couleur par catégorie, dans l'ordre des réglages. La pastille porte aussi le nom : la couleur ne dit jamais rien seule.
const PALETTE = ['#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#14B8A6', '#F97316'];
const dayOf = (date) => { const [y, m, d] = String(date).split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Monte la page dans `root`. `load(année)` : l'année demandée (voir GET /api/year) ; `build(mois)` : refait un mois ;
 * `hide(mois, id, moment à remettre)` : retire un moment ou le remet, et rend les moments du mois ; `settings()` : les réglages de
 * l'année ; `back()` : retour au tableau de bord ; `toast(message, bouton, geste)` : un message passager ; `year` : l'année à ouvrir ;
 * `onYear(année)` : l'année montrée a changé. Renvoie de quoi démonter la page.
 */
export function mountYear(root, { load, build, hide, settings, back, toast, year = '', onYear = () => {} }) {
  const view = { data: null, category: null, query: '', error: '', busy: new Set(), tries: 0, placed: false };
  let timer = null, alive = true, spy = null;
  const title = h('h1', { class: 'yp-title', tabindex: '-1' }, 'L’année'), years = h('div', { class: 'yp-years' }), summary = h('p', { class: 'yp-summary', role: 'status' });
  const chips = h('div', { class: 'yp-chips', role: 'group', 'aria-label': 'Catégories' });
  const search = h('input', { class: 'field search-input yp-search', type: 'search', placeholder: t('Chercher dans l’année'), 'aria-label': 'Chercher dans l’année', autocomplete: 'off', spellcheck: 'false', hidden: true,
    onInput: () => { view.query = search.value; draw(); } });
  const rail = h('nav', { class: 'yp-rail', 'aria-label': 'Mois' }), line = h('div', { class: 'yp-line' });
  root.replaceChildren(
    h('header', { class: 'yp-head' },
      h('button', { class: 'yp-back', type: 'button', onClick: back }, icon('left'), 'Tableau de bord'),
      h('div', { class: 'yp-heading' }, title, years, h('button', { class: 'btn yp-settings', type: 'button', onClick: settings }, icon('gear'), 'Réglages')),
      summary),
    h('div', { class: 'yp-tools' }, chips, search),
    h('div', { class: 'yp-body' }, rail, line));

  const monthOf = (key) => view.data.months.find((m) => m.month === key) ?? { month: key, moments: [], days: 0, builtAt: null, plain: true, final: false, candidates: 0 };
  /** Catégories offertes : celles des réglages quand Claude choisit, puis celles que portent les moments (les pages, sans lui). */
  const categories = () => [...new Set([...(view.data.claude ? view.data.categories : []), ...view.data.months.flatMap((m) => m.moments.map((x) => x.category))])].filter(Boolean);
  const colorOf = (category) => PALETTE[Math.max(0, categories().indexOf(category)) % PALETTE.length];
  const shown = (month) => { const has = searcher(view.query); return month.moments.filter((m) => (view.category === null || m.category === view.category) && (!has || has(`${m.title} ${m.text} ${m.category} ${m.sources.map((s) => s.name).join(' ')}`))); };
  const nameOf = (key, form = 'long') => fmt.date(dayOf(`${key}-15`), { month: form }).replace('.', '');

  // Deux demandes peuvent se croiser (une année choisie pendant le rafraîchissement d'attente, deux clics) : seule la réponse
  // de la dernière s'affiche. `quiet` : le rafraîchissement d'attente, qui ne passe pas devant une demande en cours.
  let asked = 0, waiting = 0;
  const fetchYear = async (wanted, quiet = false) => {
    if (quiet && waiting) return;
    const turn = ++asked;
    waiting++;
    try {
      const data = await load(wanted);
      if (turn === asked) {
        const first = !view.data || view.data.year !== wanted;
        view.data = data;
        view.error = '';
        if (first) view.placed = false;
        if (view.category !== null && !categories().includes(view.category)) view.category = null;
        onYear(view.data.year);
      }
    } catch (error) {
      // Une année déjà affichée reste à l'écran : l'échec se dit quand même, sinon la flèche semble ne rien faire.
      if (turn === asked) { view.error = error.message; if (view.data && !quiet) toast(error.message); }
    } finally { waiting--; }
    if (alive && turn === asked) draw();
  };
  /** Range l'état d'un mois dans l'année affichée — si c'est encore la sienne : on a pu changer d'année pendant l'attente. */
  const place = (key, change) => {
    if (!view.data || view.data.year !== key.slice(0, 4)) return;
    const months = view.data.months, at = months.findIndex((m) => m.month === key);
    if (at >= 0) months[at] = change(months[at]);
    else { months.push(change(monthOf(key))); months.sort((a, b) => a.month.localeCompare(b.month)); }
  };
  // Le mois se retrouve par sa clé : l'objet affiché a pu être remplacé entre-temps (mois refait, page rafraîchie).
  const remove = async (key, moment) => {
    const apply = async (restore) => { const { moments } = await hide(key, moment.id, restore); place(key, (m) => ({ ...m, moments })); if (alive) draw(); };
    try {
      await apply();
      toast(t('Moment retiré.'), t('Annuler'), async () => { try { await apply(moment); } catch (error) { toast(error.message); } });
    } catch (error) { toast(error.message); }
  };
  const redo = async (key) => {
    if (view.busy.has(key)) return;
    view.busy.add(key);
    draw();
    try {
      const done = await build(key);
      place(key, () => done);
    } catch (error) { toast(error.message); }
    view.busy.delete(key);
    if (alive) draw();
  };
  /** Va à un mois. Le repère suit ensuite le défilement de lui-même. */
  const go = (key) => [...line.querySelectorAll('[data-month]')].find((x) => x.dataset.month <= key && key <= (x.dataset.until ?? x.dataset.month))?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
  const mark = (key) => {
    for (const item of rail.querySelectorAll('.yp-month')) {
      const on = item.dataset.month === key;
      if (on) item.setAttribute('aria-current', 'true'); else item.removeAttribute('aria-current');
      // Sur un téléphone, le repère est une bande qui défile : le mois en vue y reste visible.
      if (on && rail.scrollWidth > rail.clientWidth) rail.scrollTo({ left: item.offsetLeft - (rail.clientWidth - item.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' });
    }
  };

  const card = (month, m) => {
    const date = dayOf(m.date);
    return h('li', { class: 'ym', 'data-moment': m.id },
      h('time', { class: 'ym-date', datetime: m.date, title: raw(cap(fmt.date(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))) }, h('b', {}, raw(String(new Date(date).getDate()))), h('span', {}, raw(fmt.date(date, { weekday: 'short' }).replace('.', '')))),
      h('div', { class: 'ym-body' },
        h('div', { class: 'ym-top' }, m.category && h('span', { class: 'ym-cat', style: { '--cat': colorOf(m.category) } }, h('i', { 'aria-hidden': 'true' }), raw(t(m.category))),
          m.days > 1 && h('span', { class: 'ym-days' }, raw(tn(m.days, '{0} jour dans l’actualité', '{0} jours dans l’actualité')))),
        h('h3', { class: 'ym-title' }, raw(m.title)), m.text && m.text !== m.title && h('p', { class: 'ym-text' }, raw(m.text)),
        h('ul', { class: 'ym-sources', 'aria-label': 'Médias' }, m.sources.map((s) => h('li', {}, h('a', { href: s.link, target: '_blank', rel: 'noopener noreferrer', title: raw(s.title || s.name) }, raw(s.name), icon('open')))))),
      h('button', { class: 'icon-btn ym-remove', type: 'button', 'data-act': 'remove', title: 'Retirer ce moment', 'aria-label': t('Retirer {0}', m.title), onClick: () => remove(month.month, m) }, icon('close')));
  };
  const section = (key, current) => {
    const month = monthOf(key), moments = shown(month), running = key === current, busy = view.busy.has(key);
    const meta = [month.candidates || month.moments.length ? t(month.plain ? 'Classés selon la couverture' : 'Choisis par Claude') : '', running ? t('mois en cours') : ''].filter(Boolean).join(' · ');
    return h('section', { class: 'yp-section', 'data-month': key, 'aria-labelledby': `yp-${key}`, 'aria-busy': busy ? 'true' : null },
      h('div', { class: 'yp-section-head' },
        h('h2', { id: `yp-${key}` }, raw(cap(nameOf(key))), moments.length > 0 && h('span', { class: 'yp-count' }, raw(String(moments.length)))),
        meta && h('span', { class: 'yp-meta' }, raw(meta)),
        month.candidates > 0 && h('button', { class: `icon-btn yp-redo${busy ? ' spinning' : ''}`, type: 'button', disabled: busy, title: raw(t('Refaire {0}', nameOf(key))), 'aria-label': raw(t('Refaire {0}', nameOf(key))), onClick: () => redo(key) }, icon('refresh'))),
      moments.length ? h('ol', { class: 'yp-moments' }, moments.map((m) => card(month, m)))
        : h('p', { class: 'yp-empty' }, busy ? 'Choix des moments en cours…' : !running ? 'Rien de noté pour ce mois.'
          // Tout juste activée, ou un mois qui commence : le prochain relevé n'arrive pas au même moment.
          : view.data.months.length || view.data.years.length > 1 ? 'Rien encore pour ce mois : les sujets se notent toutes les trois heures.' : 'Rien encore pour ce mois : le premier relevé se fait dans les minutes qui suivent l’activation.'));
  };
  /** Des mois de suite sans rien : une seule ligne, plutôt qu'une pile de mois vides. */
  const gap = (from, to) => h('p', { class: 'yp-gap', 'data-month': from, 'data-until': to }, raw(from === to ? t('{0} : rien de noté.', cap(nameOf(from))) : t('{0} à {1} : rien de noté.', cap(nameOf(from)), nameOf(to))));

  const draw = () => {
    clearTimeout(timer);
    spy?.disconnect();
    const data = view.data;
    root.setAttribute('aria-busy', data ? 'false' : 'true');
    if (!data) {
      years.replaceChildren();
      summary.textContent = '';
      chips.hidden = true;
      rail.replaceChildren();
      line.replaceChildren(...(view.error ? [h('div', { class: 'yp-state' }, h('p', {}, raw(view.error)), h('button', { class: 'btn primary', type: 'button', onClick: () => fetchYear(year) }, 'Réessayer'))]
        : Array.from({ length: 3 }, () => h('div', { class: 'ym ym-skeleton', 'aria-hidden': 'true' }, h('span', {}), h('span', {}), h('span', {})))));
      return;
    }
    const at = data.years.indexOf(data.year), current = data.today.slice(0, 7), keys = Array.from({ length: 12 }, (_, i) => `${data.year}-${String(i + 1).padStart(2, '0')}`);
    const step = (by) => h('button', { class: 'icon-btn', type: 'button', disabled: !data.years[at + by], title: by < 0 ? 'Année précédente' : 'Année suivante', 'aria-label': by < 0 ? 'Année précédente' : 'Année suivante', onClick: () => fetchYear(data.years[at + by]) }, icon(by < 0 ? 'left' : 'right'));
    years.replaceChildren(...(data.years.length > 1 ? [step(-1)] : []), h('b', { class: 'yp-year', 'aria-live': 'polite' }, raw(data.year)), ...(data.years.length > 1 ? [step(1)] : []));
    const all = categories(), total = data.months.reduce((n, m) => n + m.moments.length, 0), noted = data.months.filter((m) => m.moments.length).length;
    summary.textContent = total ? `${tn(total, '{0} moment', '{0} moments')} · ${tn(noted, '{0} mois noté', '{0} mois notés')}` : '';
    const countOf = (category) => data.months.reduce((n, m) => n + m.moments.filter((x) => category === null || x.category === category).length, 0);
    const chip = (value, name) => h('button', { class: `yp-chip${view.category === value ? ' on' : ''}`, type: 'button', 'aria-pressed': String(view.category === value), style: value === null ? null : { '--cat': colorOf(value) },
      onClick: () => { view.category = value; draw(); } }, value !== null && h('i', { 'aria-hidden': 'true' }), h('span', {}, raw(name)), h('small', {}, raw(String(countOf(value)))));
    chips.hidden = all.length < 2;
    chips.replaceChildren(chip(null, t('Tout')), ...all.map((name) => chip(name, t(name))));
    search.hidden = total < 8 && !view.query;
    // Le repère : les douze mois, avec leur nombre de moments ; ceux qui ne sont pas commencés n'y mènent nulle part.
    rail.replaceChildren(...keys.map((key) => {
      const n = shown(monthOf(key)).length, later = key > current;
      return h('button', { class: 'yp-month', type: 'button', 'data-month': key, disabled: later, 'aria-label': n ? t('{0} : {1}', cap(nameOf(key)), tn(n, '{0} moment', '{0} moments')) : cap(nameOf(key)), onClick: () => go(key) },
        h('span', {}, raw(nameOf(key, 'short'))), h('b', {}, raw(n ? String(n) : '')));
    }));
    // Le fil : chaque mois commencé, les suites de mois vides réunies.
    const parts = [], started = keys.filter((key) => key <= current), filtered = view.category !== null || Boolean(view.query.trim());
    for (let i = 0; i < started.length; i++) {
      const key = started[i], month = monthOf(key);
      // Une catégorie ou une recherche : seuls les mois qui y répondent restent.
      if (filtered) { if (shown(month).length) parts.push(section(key, current)); continue; }
      if (month.moments.length || month.candidates || key === current) { parts.push(section(key, current)); continue; }
      let j = i;
      while (j + 1 < started.length && started[j + 1] !== current && !monthOf(started[j + 1]).moments.length && !monthOf(started[j + 1]).candidates) j++;
      parts.push(gap(key, started[j]));
      i = j;
    }
    if (filtered && !parts.length) parts.push(h('div', { class: 'yp-state' }, h('p', {}, 'Rien ne correspond.'), h('button', { class: 'btn', type: 'button', onClick: () => { view.category = null; view.query = ''; search.value = ''; draw(); } }, 'Tout afficher')));
    if (!started.length) parts.push(h('p', { class: 'yp-gap' }, 'Cette année n’est pas commencée.'));
    if (!data.months.length && !filtered) parts.push(h('p', { class: 'yp-note' }, 'L’archive commence le jour où elle est activée : les mois d’avant restent vides.'));
    line.replaceChildren(...parts);
    // Le mois en vue, pour le repère. Un mois réuni à d'autres dans une ligne vide compte pour le premier.
    const sections = [...line.querySelectorAll('[data-month]')];
    if ('IntersectionObserver' in window && sections.length) {
      const seen = new Set();
      spy = new IntersectionObserver((entries) => {
        for (const entry of entries) (entry.isIntersecting ? seen.add(entry.target) : seen.delete(entry.target));
        // Un mois qui a des moments passe avant une ligne de mois vides.
        const top = sections.find((x) => seen.has(x) && x.classList.contains('yp-section')) ?? sections.find((x) => seen.has(x));
        if (top) mark(top.dataset.month);
      }, { rootMargin: '-25% 0px -55% 0px' });
      for (const el of sections) spy.observe(el);
    }
    // À l'ouverture, l'année en cours se place sur son mois en cours, comme un agenda s'ouvre sur aujourd'hui.
    if (!view.placed) {
      view.placed = true;
      const target = data.year === current.slice(0, 4) ? current : data.months.findLast((m) => m.moments.length)?.month;
      const el = target && line.querySelector(`.yp-section[data-month="${target}"]`);
      // Seulement s'il est loin : un saut à l'ouverture cacherait l'en-tête pour rien.
      if (el && el.getBoundingClientRect().top > window.innerHeight * 0.6) el.scrollIntoView({ block: 'start' });
      mark(target ?? sections[0]?.dataset.month);
    }
    // Tout juste activée : le premier relevé arrive sous peu.
    if (data.year === current.slice(0, 4) && !monthOf(current).candidates && view.tries < 12) timer = setTimeout(() => { view.tries++; fetchYear(data.year, true); }, 4000);
  };
  draw();
  fetchYear(year);
  return { focus: () => title.focus({ preventScroll: true }), show: (wanted) => { if (view.data && wanted && wanted !== view.data.year) fetchYear(wanted); }, close: () => { alive = false; clearTimeout(timer); spy?.disconnect(); root.replaceChildren(); } };
}
