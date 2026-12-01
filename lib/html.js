// Lecture d'une page HTML en une seule passe. Le temps de calcul suit la taille de la page, même mal formée ou piégée :
// une balise jamais fermée ne fait pas relire toute la suite.

const RAW = new Set(['script', 'style', 'textarea', 'title', 'noscript']);   // contenu qui n'est pas du HTML

/** Balises d'une page, dans l'ordre : [{ name, close, at, end }] (`at` et `end` : début et fin dans la page). Un commentaire compte comme une balise « ! ». */
export function tokenize(html) {
  const tokens = [], name = /\/?([a-z][a-z0-9:-]*)/iy, gone = new Set();   // `gone` : fermetures qui ne viendront plus
  let comments = true;
  for (let at = html.indexOf('<'); at >= 0; at = html.indexOf('<', at)) {
    if (html.startsWith('<!--', at)) {
      const end = comments ? html.indexOf('-->', at + 4) : -1;
      if (end < 0) { comments = false; at += 4; continue; }   // jamais fermé : on n'en tient pas compte
      tokens.push({ name: '!', close: false, at, end: end + 3 });
      at = end + 3;
      continue;
    }
    name.lastIndex = at + 1;
    const m = name.exec(html);
    if (!m) { at += 1; continue; }
    const end = html.indexOf('>', name.lastIndex);
    if (end < 0) break;
    const tag = m[1].toLowerCase(), close = html[at + 1] === '/';
    tokens.push({ name: tag, close, at, end: end + 1 });
    at = end + 1;
    if (!close && RAW.has(tag) && !gone.has(tag)) {
      const stop = new RegExp(`</${tag}[\\s>]`, 'ig');
      stop.lastIndex = at;
      const found = stop.exec(html);
      if (found) at = found.index; else gone.add(tag);
    }
  }
  return tokens;
}

/** Pour chaque balise ouvrante de ces noms, le rang de sa fermeture (en tenant compte des imbrications). */
export function pairs(tokens, names) {
  const open = new Map(), out = new Map();
  tokens.forEach((token, i) => {
    if (!names.has(token.name)) return;
    if (!open.has(token.name)) open.set(token.name, []);
    const stack = open.get(token.name);
    if (!token.close) stack.push(i); else if (stack.length) out.set(stack.pop(), i);
  });
  return out;
}

/** Attribut d'une balise, ou chaîne vide. */
export function attribute(tag, name) {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag);
  return m?.[1] ?? m?.[2] ?? m?.[3] ?? '';
}
