// Couleurs tirées de l'accent choisi. N'importe quelle couleur peut l'être ; ce qu'on écrit dessus, ou avec elle, doit
// rester lisible : un contraste d'au moins 4,5 pour 1 (règle WCAG AA), dans le thème clair comme dans le thème sombre.
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (color) => `#${color.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}`;
const mix = (color, other, share) => color.map((x, i) => x * (1 - share) + other[i] * share);
function luminance(color) {
  const [r, g, b] = color.map((x) => { const s = x / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}
/** Contraste entre deux couleurs « #rrggbb ». */
export const contrast = (a, b) => ratio(rgb(a), rgb(b));

const WHITE = [255, 255, 255], BLACK = [0, 0, 0], INK = [29, 29, 31];
const WANTED = 4.6;   // un peu plus que 4,5 : les couleurs sont arrondies, et les fonds légèrement teintés
/** Rapproche une couleur du noir ou du blanc, juste assez pour qu'elle ressorte sur chacun de ces fonds. */
function until(color, toward, backgrounds) {
  for (let share = 0; share < 1; share += 0.02) {
    const tried = mix(color, toward, share);
    if (backgrounds.every((background) => ratio(tried, background) >= WANTED)) return tried;
  }
  return toward;
}

/**
 * - `fill` et `on` : fond d'un bouton plein et texte par-dessus. Une couleur claire (jaune, vert pomme) garde son éclat
 *   et reçoit un texte foncé ; les autres sont assombries juste assez pour un texte blanc.
 * - `text` : l'accent employé comme texte, sur le fond de la page, sur une carte ou sur une pastille teintée.
 */
export function accentColors(accent, dark) {
  const base = rgb(/^#[0-9a-f]{6}$/i.test(accent) ? accent : '#3B82F6');
  const pale = ratio(base, WHITE) < 3, surfaces = dark ? [[28, 28, 30], [44, 44, 46]] : [[245, 245, 247], WHITE];
  return { fill: toHex(pale ? base : until(base, BLACK, [WHITE])), on: pale ? toHex(INK) : '#ffffff',
    text: toHex(until(base, dark ? WHITE : BLACK, surfaces.flatMap((surface) => [surface, mix(surface, base, 0.16)]))) };
}
