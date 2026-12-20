// « L'année » : les moments marquants de chaque mois, par catégorie. Une année à la fois, douze mois comme un calendrier.
import { h, raw, icon, fmt, t, tn, openDialog } from './ui.js';

const dayOf = (date) => { const [y, m, d] = String(date).split('-').map(Number); return new Date(y, m - 1, d).getTime(); };

/**
 * `load(année)` : l'année demandée (voir GET /api/year) ; `build(mois)` : refait un mois ; `hide(mois, id, moment à remettre)` :
 * retire un moment ou le remet, et rend les moments du mois ; `settings()` : ouvre les réglages de l'année.
 */
export function openYear({ load, build, hide, settings }) {
  let timer = null, alive = true;   // fenêtre fermée : plus de relance
  openDialog((close) => {
    const view = { data: null, month: null, category: null, error: '', busy: false, tries: 0 };
    const title = h('h3', { class: 'year-title' }), chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Catégories' }), grid = h('div', { class: 'year-months', role: 'group', 'aria-label': 'Mois' });
    const list = h('div', { class: 'saved-list year-list' }), note = h('p', { class: 'a-meta year-note', role: 'status' }), redo = h('button', { class: 'btn', type: 'button', hidden: true }, icon('refresh'), 'Refaire ce mois');
    const monthOf = (key) => view.data?.months.find((m) => m.month === key) ?? { month: key, moments: [], days: 0, builtAt: null, plain: true, final: false, candidates: 0 };
    const shown = (month) => month.moments.filter((m) => view.category === null || m.category === view.category);
    // Un message (retrait, erreur) reste jusqu'au prochain geste ; le reste du temps, la note dit d'où vient le mois.
    const say = (text, undo = null) => { note.dataset.own = text ? '1' : ''; note.replaceChildren(raw(text), ...(undo ? [raw(' '), h('button', { class: 'btn year-undo', type: 'button', onClick: undo }, 'Annuler')] : [])); };
    const fetchYear = async (year) => {
      try {
        view.data = await load(year);
        view.error = '';
        const current = view.data.today.slice(0, 7), months = view.data.months;
        // Le mois montré : celui en cours dans l'année en cours, sinon le dernier qui a quelque chose.
        if (!view.month?.startsWith(view.data.year)) view.month = current.startsWith(view.data.year) ? current : months.findLast((m) => m.moments.length)?.month ?? `${view.data.year}-12`;
        if (view.category !== null && !categories().includes(view.category)) view.category = null;
      } catch (error) { view.error = error.message; }
      if (alive) draw();
    };
    /** Catégories offertes : celles des réglages, puis celles que portent les moments (les pages, quand Claude n'a pas choisi). */
    const categories = () => [...new Set([...(view.data?.claude ? view.data.categories : []), ...(view.data?.months ?? []).flatMap((m) => m.moments.map((x) => x.category))])].filter(Boolean);
    const remove = async (month, moment) => {
      try {
        month.moments = (await hide(month.month, moment.id)).moments;
        draw();
        say(t('Moment retiré.'), async () => { try { month.moments = (await hide(month.month, moment.id, moment)).moments; draw(); } catch (error) { say(error.message); } });
      } catch (error) { say(error.message); }
    };
    const row = (month, m) => h('div', { class: 'year-moment', 'data-moment': m.id },
      h('div', { class: 'year-when' }, raw(fmt.date(dayOf(m.date), { day: 'numeric', month: 'short' })), view.category === null && m.category && h('i', { class: 'label-tag' }, raw(t(m.category)))),
      h('div', { class: 'year-what' },
        h('span', { class: 'a-title' }, raw(m.title)), m.text && m.text !== m.title && h('span', { class: 'a-summary' }, raw(m.text)),
        h('span', { class: 'a-meta' }, m.sources.flatMap((s, i) => [i ? raw(' · ') : null, h('a', { href: s.link, target: '_blank', rel: 'noopener noreferrer', title: s.title || s.name }, raw(s.name))]),
          m.days > 1 && raw(` · ${tn(m.days, '{0} jour dans l’actualité', '{0} jours dans l’actualité')}`))),
      h('button', { class: 'icon-btn', type: 'button', 'data-act': 'remove', title: 'Retirer ce moment', 'aria-label': t('Retirer {0}', m.title), onClick: () => remove(month, m) }, icon('close')));
    const draw = () => {
      clearTimeout(timer);
      const data = view.data;
      if (!data) { title.replaceChildren(raw(t('L’année'))); list.replaceChildren(h('p', {}, view.error ? raw(view.error) : 'Chargement…')); return; }
      const at = data.years.indexOf(data.year), step = (by) => h('button', { class: 'icon-btn', type: 'button', disabled: !data.years[at + by], title: by < 0 ? 'Année précédente' : 'Année suivante', 'aria-label': by < 0 ? 'Année précédente' : 'Année suivante',
        onClick: () => fetchYear(data.years[at + by]) }, icon(by < 0 ? 'left' : 'right'));
      title.replaceChildren(raw(t('L’année')), h('span', { class: 'year-nav' }, step(-1), h('b', { 'aria-live': 'polite' }, raw(data.year)), step(1)));
      const all = categories();
      chips.hidden = all.length < 2;
      const chip = (value, name) => h('button', { class: `pill${view.category === value ? ' on' : ''}`, type: 'button', 'aria-pressed': String(view.category === value), onClick: () => { view.category = value; draw(); } }, raw(name));
      chips.replaceChildren(chip(null, t('Tout')), ...all.map((name) => chip(name, t(name))));
      const current = data.today.slice(0, 7);
      grid.replaceChildren(...Array.from({ length: 12 }, (_, i) => {
        const key = `${data.year}-${String(i + 1).padStart(2, '0')}`, n = shown(monthOf(key)).length, name = fmt.date(new Date(Number(data.year), i, 15).getTime(), { month: 'long' });
        return h('button', { class: `year-month${view.month === key ? ' on' : ''}${key > current ? ' later' : ''}`, type: 'button', 'aria-pressed': String(view.month === key), 'data-month': key,
          'aria-label': n ? t('{0} : {1}', name, tn(n, '{0} moment', '{0} moments')) : name, onClick: () => { view.month = key; say(''); draw(); } },
        h('span', {}, raw(fmt.date(new Date(Number(data.year), i, 15).getTime(), { month: 'short' }).replace('.', ''))), h('b', {}, raw(n ? String(n) : '')));
      }));
      const month = monthOf(view.month), moments = shown(month), running = view.month === current;
      list.replaceChildren(h('div', { class: 'day-label' }, raw(fmt.date(dayOf(`${view.month}-15`), { month: 'long', year: 'numeric' }))),
        ...(moments.length ? moments.map((m) => row(month, m))
          : [h('p', { class: 'year-empty' }, view.busy ? 'Choix des moments en cours…' : view.month > current ? 'Ce mois n’est pas commencé.' : month.moments.length ? 'Rien dans cette catégorie ce mois-ci.'
            : running ? 'Rien encore pour ce mois : le premier relevé se fait dans les minutes qui suivent l’activation.' : 'Rien de noté pour ce mois : l’archive commence le jour où elle est activée.')]));
      redo.hidden = !month.candidates || view.busy;
      if (!note.dataset.own) {
        note.textContent = !month.candidates ? '' : [month.plain ? t('Classés selon la couverture, sans Claude.') : t('Choisis et résumés par Claude.'), running ? t('Mois en cours : revu au fil des jours.') : '', tn(month.days, '{0} jour noté.', '{0} jours notés.')].filter(Boolean).join(' ');
      }
      // Tout juste activée : le premier relevé arrive sous peu.
      if (running && !month.candidates && view.tries < 12) timer = setTimeout(() => { view.tries++; fetchYear(data.year); }, 4000);
    };
    redo.addEventListener('click', async () => {
      const key = view.month;
      view.busy = true;
      say(t('Choix des moments en cours…'));
      draw();
      try {
        const done = await build(key), months = view.data.months, at = months.findIndex((m) => m.month === key);
        if (at < 0) { months.push(done); months.sort((a, b) => a.month.localeCompare(b.month)); } else months[at] = done;
        say('');
      } catch (error) { say(error.message); }
      view.busy = false;
      if (alive) draw();
    });
    draw();
    fetchYear('');
    return [title, chips, grid, list, note,
      h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onClick: () => { close(); settings(); } }, icon('gear'), 'Réglages'), redo, h('button', { class: 'btn primary', type: 'button', onClick: close }, 'Fermer'))];
  }, { cls: 'dialog wide year-dialog', label: 'L’année', onClose: () => { alive = false; clearTimeout(timer); } });
}
