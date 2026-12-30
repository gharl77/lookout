// Fichiers de données : jamais de version tronquée à l'écriture, jamais de fichier abîmé écrasé à la lecture.
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';

/** Fichier présent que le serveur ne peut pas lire (droits, disque) : on n'y touche pas, et on le dit. */
export class UnreadableFile extends Error {
  constructor(file, cause) { super(`${file} : ${cause.message}`); this.file = file; this.code = cause.code; }
}
/** Fichier abîmé dont rien ne permet de reprendre le contenu : il est laissé en place, pour qu'on puisse le réparer. */
export class DamagedFile extends Error {
  constructor(file, cause) { super(`${file} : ${cause.message}`); this.file = file; }
}

/**
 * Écrit un fichier JSON d'un seul coup : dans un fichier voisin, renommé une fois complet. Une coupure laisse donc
 * l'ancienne version intacte. Lisible par le serveur seulement. `durable` : attend que le disque ait tout reçu.
 */
export function writeJSON(file, value, { pretty = false, durable = false } = {}) {
  writeText(file, JSON.stringify(value, null, pretty ? 2 : undefined), { durable });
}
/** La même chose pour un texte déjà prêt. */
export function writeText(file, text, { durable = false } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp`, fd = fs.openSync(temp, 'w', 0o600);
  try {
    fs.writeFileSync(fd, text);
    if (durable) fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
  fs.renameSync(temp, file);
}

/** Met un fichier abîmé de côté, sous un nom qui n'en écrase aucun autre. Renvoie son nouveau nom. */
function setAside(file) {
  const { dir, name, ext } = path.parse(file), stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
  let target = path.join(dir, `${name}-illisible-${stamp}${ext}`);
  for (let n = 2; fs.existsSync(target); n++) target = path.join(dir, `${name}-illisible-${stamp}-${n}${ext}`);
  fs.renameSync(file, target);
  return path.basename(target);
}

/**
 * Lit un fichier JSON. Absent : `fallback`. Illisible (droits) : lève UnreadableFile, sans rien modifier.
 * Abîmé : `recover()` peut en rendre le contenu, tiré d'une sauvegarde ; le fichier est alors mis de côté. Sans rien à
 * reprendre, un fichier `required` est laissé tel quel (DamagedFile) ; un autre est mis de côté et `fallback` le remplace.
 * `read` transforme et vérifie le contenu ; s'il échoue, le fichier est considéré comme abîmé.
 * `onDamage({ file, aside, recovered })` est prévenu dans les deux cas.
 */
export function readJSON(file, { fallback = null, read = (x) => x, recover = null, required = false, onDamage = null } = {}) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw new UnreadableFile(file, error);
  }
  let cause;
  try { return read(JSON.parse(text)); } catch (error) { cause = error; }
  let recovered;
  try { const saved = recover?.(); if (saved != null) recovered = read(saved); } catch { /* sauvegarde inutilisable aussi */ }
  if (recovered === undefined && required) throw new DamagedFile(file, cause);
  const aside = setAside(file);
  console.error(`Fichier abîmé, mis de côté sous « ${aside} »${recovered === undefined ? '' : ' ; contenu repris de la dernière sauvegarde'} : ${file} (${cause.message})`);
  onDamage?.({ file, aside, recovered: recovered !== undefined });
  return recovered === undefined ? fallback : recovered;
}

const ROOT_FILES = ['users', 'sessions', 'shared-keys', 'server', 'usage', 'usual', 'health', 'geocode', 'push-keys', 'seen', 'bindings', 'gas', 'pages', 'rules'];
const PROFILE_FILES = ['config', 'read', 'read-state', 'saved', 'history', 'push', 'push-expired', 'google', 'digest', 'notify', 'notices'], PROFILE_FOLDERS = ['versions', 'texts'];
/**
 * Fichiers de Lookout présents mais que le serveur ne peut pas lire, et dossiers où il ne peut pas écrire (propriétaire
 * changé par une restauration…). Les autres fichiers qu'on aurait laissés là ne comptent pas.
 */
export function inaccessible(dir) {
  const out = [], { R_OK, W_OK, X_OK } = fs.constants;
  const check = (target, mode) => { try { fs.accessSync(target, mode); return true; } catch (error) { if (error.code !== 'ENOENT') out.push(target); return false; } };
  for (const name of ROOT_FILES) check(path.join(dir, `${name}.json`), R_OK);
  const profiles = path.join(dir, 'profiles');
  if (!check(profiles, R_OK | W_OK | X_OK)) return out;
  for (const entry of fs.readdirSync(profiles, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('supprime-')) continue;
    const folder = path.join(profiles, entry.name);
    if (!check(folder, R_OK | W_OK | X_OK)) continue;
    for (const name of PROFILE_FILES) check(path.join(folder, `${name}.json`), R_OK);
    for (const name of PROFILE_FOLDERS) check(path.join(folder, name), R_OK | W_OK | X_OK);
  }
  return out;
}

/** Réserve au serveur les fichiers de données qu'une version précédente laissait lisibles par d'autres comptes. */
export function restrict(dir) {
  const folders = [dir, path.join(dir, 'backups')];
  try { for (const entry of fs.readdirSync(path.join(dir, 'profiles'), { withFileTypes: true })) if (entry.isDirectory()) folders.push(path.join(dir, 'profiles', entry.name)); } catch { /* aucun profil */ }
  for (const folder of folders) {
    let names = [];
    try { names = fs.readdirSync(folder); } catch { continue; }
    for (const name of names.filter((n) => n.endsWith('.json'))) {
      const file = path.join(folder, name);
      try { if (fs.statSync(file).mode & 0o077) fs.chmodSync(file, 0o600); } catch { /* fichier d'un autre propriétaire : sans gravité */ }
    }
  }
}

/**
 * Envoie un fichier (ou son morceau `range` = { start, end }) dans une réponse, et rend le flux de lecture. Le fichier est
 * refermé quoi qu'il arrive : `pipe` seul le laisserait ouvert quand le client coupe en cours de route.
 */
export function pipeFile(file, res, range = {}) {
  const stream = fs.createReadStream(file, range);
  pipeline(stream, res, () => {});
  return stream;
}
