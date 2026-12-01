// Réunion des réglages modifiés sur deux appareils à la fois. Module sans interface, partagé avec les tests.
// `base` : la version que les deux connaissaient ; `mine` : ce qu'on a changé ici ; `theirs` : ce qui a été enregistré ailleurs.

const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** Liste d'éléments qui ont chacun un identifiant (sections, sources, pages, équipes…). */
const identified = (list) => Array.isArray(list) && list.every((x) => isObject(x) && x.id !== undefined);
const simple = (list) => Array.isArray(list) && list.every((x) => typeof x === 'string' || typeof x === 'number');

/** Ordre de deux listes : celle qui a été réordonnée l'emporte ; les éléments propres à l'autre gardent leur place relative. */
function ordered(base, mine, theirs, kept) {
  const common = (list, other) => { const ids = new Set(other); return list.filter((id) => ids.has(id)); };
  const moved = !same(common(mine, base), common(base, mine));
  const [first, second] = moved ? [mine, theirs] : [theirs, mine];
  const out = first.filter((id) => kept.has(id)), placed = new Set(out);
  second.forEach((id, i) => {
    if (!kept.has(id) || placed.has(id)) return;
    // Après son voisin précédent le plus proche qui a déjà sa place, sinon au début.
    const before = second.slice(0, i).reverse().find((x) => placed.has(x));
    out.splice(before === undefined ? 0 : out.indexOf(before) + 1, 0, id);
    placed.add(id);
  });
  return out;
}

function mergeLists(base, mine, theirs) {
  const index = (list) => new Map((identified(list) ? list : []).map((x) => [x.id, x]));
  const b = index(base), m = index(mine), t = index(theirs), kept = new Map();
  for (const id of new Set([...t.keys(), ...m.keys()])) {
    if (m.has(id) && t.has(id)) kept.set(id, merge(b.get(id), m.get(id), t.get(id)));
    // Retiré d'un côté et intact de l'autre : retiré. Retiré d'un côté mais modifié de l'autre : gardé, rien n'est perdu.
    else if (m.has(id)) { if (!b.has(id) || !same(m.get(id), b.get(id))) kept.set(id, m.get(id)); }
    else if (!b.has(id) || !same(t.get(id), b.get(id))) kept.set(id, t.get(id));
  }
  return ordered([...b.keys()], [...m.keys()], [...t.keys()], kept).map((id) => kept.get(id));
}

/** Liste de valeurs simples : ajouts et retraits des deux côtés. */
function mergeValues(base, mine, theirs) {
  const b = new Set(Array.isArray(base) ? base : []), m = new Set(mine), t = new Set(theirs);
  const kept = new Set([...t, ...m].filter((x) => (m.has(x) && t.has(x)) || !b.has(x)));
  return ordered([...b], [...m], [...t], kept);
}

/** Réunit deux versions. Quand les deux ont changé la même valeur, le geste fait ici l'emporte. */
export function merge(base, mine, theirs) {
  if (same(mine, theirs) || same(theirs, base)) return mine;
  if (same(mine, base)) return theirs;
  if (isObject(mine) && isObject(theirs)) {
    const b = isObject(base) ? base : {}, out = {};
    for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      if (!(key in mine)) { if (!(key in b) || !same(theirs[key], b[key])) out[key] = theirs[key]; }
      else if (!(key in theirs)) { if (!(key in b) || !same(mine[key], b[key])) out[key] = mine[key]; }
      else out[key] = merge(b[key], mine[key], theirs[key]);
    }
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    if (identified(mine) && identified(theirs) && (mine.length || theirs.length)) return mergeLists(base, mine, theirs);
    if (simple(mine) && simple(theirs)) return mergeValues(base, mine, theirs);
  }
  return mine;
}

/**
 * Donne à `target` le contenu de `source` sans changer d'objets : ceux qu'un formulaire ouvert modifie restent les mêmes,
 * si bien que ce qu'on y tape ensuite n'est pas perdu.
 */
export function adopt(target, source) {
  if (Array.isArray(target)) {
    const known = new Map(target.filter((x) => isObject(x) && x.id !== undefined).map((x) => [x.id, x]));
    const next = source.map((x) => { const old = isObject(x) && known.get(x.id); if (!old) return x; adopt(old, x); return old; });
    target.splice(0, target.length, ...next);
    return target;
  }
  for (const key of Object.keys(target)) if (!(key in source)) delete target[key];
  for (const [key, value] of Object.entries(source)) {
    const old = target[key];
    if ((Array.isArray(value) && Array.isArray(old)) || (isObject(value) && isObject(old))) adopt(old, value); else target[key] = value;
  }
  return target;
}
