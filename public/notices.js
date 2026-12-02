// Journal des notifications : ce qui a été annoncé à ce profil, sur n'importe lequel de ses appareils.
import { h, raw, icon, sfIcon, fmt, t, tn, api, openDialog, confirmDialog } from './ui.js';

const SIGNS = { alert: icon('warning'), rain: icon('drop'), event: icon('calendar'), task: icon('check-on'), commute: icon('car'), hydro: sfIcon('bolt.fill'), service: icon('offline'), measure: sfIcon('gauge'), match: sfIcon('sportscourt.fill'), goal: sfIcon('hockey.puck.fill'),
  top: sfIcon('chart.bar.fill'), article: sfIcon('newspaper.fill'), keyword: icon('tag'), show: icon('tv'), gas: sfIcon('fuelpump.fill'), page: sfIcon('doc.text.fill'), brief: sfIcon('sun.max.fill') };

/** Pourquoi une notification n'a été remise à personne, s'il y a lieu. */
function fate(x) {
  if (x.quiet) return t('Heures calmes');
  if (x.delivered) return '';
  return x.devices ? t('Non remise') : x.muted ? t('Refusée par vos appareils') : '';
}

/**
 * `open(notification)` : ce que fait un toucher, ou nul si elle ne mène nulle part ; `settings()` : les réglages des notifications ;
 * `seen()` : le journal vient d'être vu.
 */
export async function openNotices({ open, settings, seen }) {
  const since = { at: 0 };
  let list = [];
  const body = h('div', { class: 'notices' });
  let shut = () => {};
  const row = (x) => {
    const go = open(x), fresh = x.at > since.at, note = fate(x);
    return h('div', { class: `notice${fresh ? ' fresh' : ''}` },
      h(go ? 'button' : 'div', { class: 'notice-main', ...(go ? { type: 'button', onClick: () => { shut(); go(); } } : {}) },
        h('span', { class: 'notice-sign', 'aria-hidden': 'true' }, (SIGNS[x.kind] ?? icon('bell')).cloneNode(true)),
        h('span', { class: 'notice-text' }, h('b', {}, raw(x.title)), x.body && h('span', {}, raw(x.body)),
          h('small', {}, fresh && h('span', { class: 'sr-only' }, 'Nouvelle : '), raw([fmt.time(x.at), note].filter(Boolean).join(' · '))))),
      h('button', { class: 'icon-btn', 'data-act': 'remove', title: 'Retirer du journal', 'aria-label': t('Retirer {0}', x.title), onClick: async () => { list = list.filter((y) => y.id !== x.id); draw(); try { await api('/api/notices', { method: 'POST', body: { remove: x.id } }); } catch { /* reviendra à la prochaine ouverture */ } } }, icon('close')));
  };
  const clear = h('button', { class: 'btn', type: 'button', onClick: async () => {
    if (!await confirmDialog('Effacer le journal ?', tn(list.length, 'Sa notification sera effacée.', 'Ses {0} notifications seront effacées.'), 'Effacer')) return;
    try { await api('/api/notices', { method: 'POST', body: { clear: true } }); list = []; draw(); } catch (error) { body.prepend(h('div', { class: 'hint' }, raw(error.message))); }
  } }, 'Tout effacer');
  const draw = () => {
    clear.hidden = !list.length;
    if (!list.length) return body.replaceChildren(h('div', { class: 'hint' }, h('p', {}, 'Aucune notification ces trente derniers jours.'), h('p', {}, 'Celles qu’envoie Lookout à vos appareils sont gardées ici, avec celles que les heures calmes ont tues.')));
    const out = [];
    let day = '';
    for (const x of list) {
      const key = new Date(x.at).toDateString();
      if (key !== day) { day = key; out.push(h('div', { class: 'day-label' }, key === new Date().toDateString() ? "Aujourd'hui" : key === new Date(Date.now() - 864e5).toDateString() ? 'Hier' : raw(fmt.longDate(x.at)))); }
      out.push(row(x));
    }
    body.replaceChildren(...out);
  };
  openDialog((close) => {
    shut = close;
    body.replaceChildren(h('div', { class: 'hint', role: 'status' }, 'Chargement'));
    return [h('h3', {}, 'Notifications'), body,
      h('div', { class: 'actions' }, clear, h('button', { class: 'btn', type: 'button', onClick: () => { close(); settings(); } }, icon('gear'), 'Régler…'), h('button', { class: 'btn primary', type: 'button', onClick: close }, 'Fermer'))];
  }, { cls: 'dialog notices-dialog' });
  clear.hidden = true;
  try {
    const answer = await api('/api/notices');
    since.at = answer.seenAt;
    list = answer.list;
    draw();
    await api('/api/notices', { method: 'POST', body: {} });
    seen();
  } catch (error) { body.replaceChildren(h('div', { class: 'hint' }, raw(error.message))); }
}
