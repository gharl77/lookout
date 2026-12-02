// Tirer la page vers le bas pour l'actualiser, comme dans une app. Seulement au doigt, et quand Lookout est ouvert depuis l'écran
// d'accueil : dans un navigateur, ce geste est déjà le sien.
import { h, icon } from './ui.js';

const READY = 64, MOST = 96, RESIST = 0.45;

/** `allowed(cible)` : le geste peut-il commencer ici ? `refresh()` : actualise ; `busy()` : la page attend-elle encore des données ? */
export function enablePull({ allowed, refresh, busy }) {
  const installed = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
  if (!installed() || !matchMedia('(pointer: coarse)').matches) return;
  // Le rebond du système, en haut de page, ferait bouger deux choses à la fois.
  document.documentElement.style.overscrollBehaviorY = 'contain';
  const sign = h('div', { id: 'pull', 'aria-hidden': 'true' }, icon('refresh'));
  document.body.append(sign);
  let pull = null, waiting = null;   // { x, y, dy, on }
  const place = (dy) => { const reach = Math.min(MOST, dy * RESIST); sign.style.transform = `translateY(${reach - 44}px) rotate(${Math.round(reach * 3)}deg)`; sign.classList.add('on'); sign.classList.toggle('ready', reach >= READY * RESIST * 1.6); };
  const settle = () => { sign.classList.add('settling'); sign.classList.remove('on', 'ready', 'busy'); sign.style.transform = ''; };
  const reached = (dy) => dy * RESIST >= READY * RESIST * 1.6;
  document.addEventListener('touchstart', (e) => {
    pull = null;
    if (waiting || e.touches.length !== 1 || scrollY > 0 || !allowed(e.target)) return;
    pull = { x: e.touches[0].clientX, y: e.touches[0].clientY, dy: 0, on: false };
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!pull) return;
    if (e.touches.length !== 1 || scrollY > 0) { pull = null; return settle(); }
    const dx = e.touches[0].clientX - pull.x, dy = e.touches[0].clientY - pull.y;
    if (!pull.on) {
      if (dy < -6 || Math.abs(dx) > Math.max(12, dy)) { pull = null; return; }   // on fait défiler, ou l'on change de page
      if (dy < 14) return;
      pull.on = true;
      sign.classList.remove('settling');
    }
    pull.dy = Math.max(0, dy);
    place(pull.dy);
  }, { passive: true });
  const end = (cancelled) => {
    if (!pull?.on) { pull = null; return; }
    const go = !cancelled && reached(pull.dy);
    pull = null;
    if (!go) return settle();
    sign.classList.add('settling', 'busy');
    sign.style.transform = 'translateY(6px)';
    refresh();
    const started = Date.now();
    waiting = setInterval(() => { if ((Date.now() - started > 700 && !busy()) || Date.now() - started > 12e3) { clearInterval(waiting); waiting = null; settle(); } }, 150);
  };
  document.addEventListener('touchend', () => end(false));
  document.addEventListener('touchcancel', () => end(true));
}
