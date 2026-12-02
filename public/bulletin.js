// Le bulletin d'Environnement Canada : les prévisions telles que les rédige le service météo, période par période.
import { h, raw, icon, fmt, t, openDialog } from './ui.js';

export function openBulletin({ city, at, normals, periods, link }, zone) {
  openDialog((close) => [
    h('h3', {}, raw(t('Bulletin météo : {0}', city))),
    h('div', { class: 'bulletin' }, periods.map((p) => h('section', {}, h('h4', {}, raw(p.title)), h('p', {}, raw(p.text)))),
      normals && h('section', {}, h('h4', {}, 'Normales de saison'), h('p', {}, raw(normals)))),
    h('p', { class: 'credit' }, raw([t('Environnement Canada'), at && t('émis à {0}', fmt.dayTime(at, zone))].filter(Boolean).join(' · '))),
    h('div', { class: 'actions' }, /^https:/.test(link) && h('a', { class: 'btn', href: link, target: '_blank', rel: 'noopener noreferrer' }, icon('open'), 'Ouvrir'),
      h('button', { class: 'btn primary', autofocus: true, onClick: close }, 'Fermer'))], { cls: 'dialog wide' });
}
