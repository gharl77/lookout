// L'échéance d'un élément de liste : sa date, son heure, sa répétition et son rappel.
import { h, icon, openDialog } from './ui.js';
import { REPEATS, DUE_REMINDERS, dateKey, tidyDue } from './due.js';

/** `done(échéance)` reçoit { due, time, repeat, remind }. */
export function openDue(item, done) {
  openDialog((close) => {
    const draft = { due: item.due, time: item.time, repeat: item.repeat, remind: item.remind }, after = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return dateKey(d); };
    const date = h('input', { class: 'field', type: 'date', value: draft.due, 'aria-label': 'Date', onInput: (e) => { draft.due = e.target.value; sync(); } });
    const time = h('input', { class: 'field', type: 'time', value: draft.time, 'aria-label': 'Heure', onInput: (e) => { draft.time = e.target.value; } });
    const choice = (key, list, label) => h('select', { class: 'field', 'aria-label': label, onChange: (e) => { draft[key] = e.target.value; } }, list.map(([value, name]) => h('option', { value, selected: draft[key] === value }, name)));
    const repeat = choice('repeat', REPEATS, 'Répétition'), remind = choice('remind', DUE_REMINDERS, 'Rappel');
    const sync = () => { for (const el of [time, repeat, remind]) el.disabled = !draft.due; };
    const quick = [['Aujourd’hui', 0], ['Demain', 1], ['Dans une semaine', 7]].map(([name, days]) => h('button', { class: 'btn small', type: 'button', onClick: () => { date.value = draft.due = after(days); sync(); } }, name));
    const row = (label, ...fields) => h('div', { class: 'form-row' }, h('span', {}, label), h('div', {}, fields));
    const save = (values) => { close(); done(tidyDue({ ...values })); };
    sync();
    return h('form', { style: { display: 'contents' }, novalidate: true, onSubmit: (e) => { e.preventDefault(); save(draft); } },
      h('h3', {}, 'Échéance'), h('p', { class: 'one-line' }, document.createTextNode(item.text)), row('Date', date), h('div', { class: 'chips' }, quick), row('Heure', time), row('Répétition', repeat), row('Rappel', remind),
      h('p', { class: 'a-meta wrap' }, 'Un élément qui se répète est reporté à la fois suivante quand on le coche. Le rappel est une notification (Réglages → Notifications pour abonner un appareil) ; il passe même pendant les heures calmes.'),
      h('div', { class: 'actions' }, item.due && h('button', { class: 'btn', type: 'button', onClick: () => save({ due: '', time: '', repeat: '', remind: '' }) }, icon('close'), 'Retirer l’échéance'),
        h('button', { class: 'btn', type: 'button', onClick: close }, 'Annuler'), h('button', { class: 'btn primary', type: 'submit' }, 'Enregistrer')));
  });
}
