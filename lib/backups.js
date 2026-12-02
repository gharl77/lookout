// Sauvegardes automatiques : chaque nuit, toute l'installation est écrite dans data/backups/, et les plus anciennes
// sont retirées. Le fichier a le même format que la sauvegarde complète téléchargée depuis les réglages : il contient
// les clés d'API et les empreintes des mots de passe, d'où ses permissions restreintes.
import fs from 'node:fs';
import path from 'node:path';
import { UserError } from './util.js';
import { writeJSON } from './files.js';
import { t } from '../public/i18n.js';

const NAME = /^lookout-(\d{4}-\d{2}-\d{2})\.json$/;
/** Noms des sauvegardes d'un dossier, la plus récente d'abord. */
const namesIn = (dir) => { try { return fs.readdirSync(dir).filter((name) => NAME.test(name)).sort().reverse(); } catch { return []; } };
const dayKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// Causes courantes d'un échec, dites simplement (clés à traduire). Pour les autres, le message du système ; le journal l'a toujours.
const REASONS = { ENOENT: 'dossier introuvable', ENOTDIR: 'un fichier porte le nom de ce dossier', EEXIST: 'un fichier porte le nom de ce dossier',
  EACCES: 'accès refusé à ce dossier', EPERM: 'accès refusé à ce dossier', EROFS: 'dossier en lecture seule', ENOSPC: 'plus de place sur le disque', EDQUOT: 'plus de place sur le disque',
  EIO: 'le disque ne répond pas', ESTALE: 'partage réseau déconnecté', EHOSTDOWN: 'partage réseau déconnecté', ENOTCONN: 'partage réseau déconnecté' };
const reason = (error) => REASONS[error.code] ?? error.message;

/** Contenu de la sauvegarde automatique lisible la plus récente ({ day, users, profiles… }), ou null s'il n'y en a pas. */
export function latestBackup(dataDir) {
  const dir = path.join(dataDir, 'backups');
  for (const name of namesIn(dir)) {
    try {
      const data = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
      if (data?.format === 'lookout-backup' && Array.isArray(data.users) && data.users.length) return { ...data, day: NAME.exec(name)[1] };
    } catch { /* sauvegarde abîmée : on essaie la précédente */ }
  }
  return null;
}

/**
 * `copyDir` : second dossier (autre disque, partage réseau) où chaque sauvegarde est recopiée. Il en garde autant.
 * Un échec, là ou dans le dossier principal, est montré dans les réglages et annoncé aux administrateurs.
 */
export class Backups {
  #dir; #accounts; #keep; #copyDir; #copied = new Set();
  #toCopy = true;   // au démarrage, puis après chaque sauvegarde : le second dossier (un disque réseau qui dort) n'est pas dérangé autrement
  #errors = { main: null, copy: null };

  constructor(dataDir, accounts, keep = 14, copyDir = '') {
    this.#dir = path.join(dataDir, 'backups');
    this.#accounts = accounts;
    this.#keep = keep;
    this.#copyDir = copyDir && path.resolve(copyDir) !== path.resolve(this.#dir) ? path.resolve(copyDir) : '';
  }

  /** Ce qu'en voit un administrateur. */
  report() {
    const copies = this.#copyDir ? namesIn(this.#copyDir) : [];
    const said = (which) => this.#errors[which] && t(this.#errors[which]);
    return { keep: this.#keep, files: this.list(), error: said('main'),
      copy: this.#copyDir ? { dir: this.#copyDir, error: said('copy'), count: copies.length, day: copies[0] ? NAME.exec(copies[0])[1] : null } : null };
  }

  /** Sauvegardes présentes, la plus récente d'abord. */
  list() {
    return namesIn(this.#dir).map((name) => {
      const file = path.join(this.#dir, name);
      let users = null, createdAt = null;
      try { const data = JSON.parse(fs.readFileSync(file, 'utf8')); users = data.users?.length ?? null; createdAt = Date.parse(data.createdAt) || null; } catch { /* fichier abîmé : listé sans détails */ }
      return { name, day: NAME.exec(name)[1], size: fs.statSync(file).size, users, createdAt };
    });
  }

  /** Écrit la sauvegarde du jour (remplace celle déjà faite aujourd'hui) et retire les plus anciennes. */
  create() {
    if (!this.#accounts.hasUsers) return null;
    const name = `lookout-${dayKey()}.json`;
    writeJSON(path.join(this.#dir, name), this.#accounts.exportAll(), { durable: true });
    this.#toCopy = true;
    for (const old of namesIn(this.#dir).slice(this.#keep)) fs.rmSync(path.join(this.#dir, old), { force: true });
    return name;
  }

  /** Recopie dans le second dossier les sauvegardes qui n'y sont pas, ou plus à jour (il a pu être absent quelques nuits). */
  #mirror() {
    fs.mkdirSync(this.#copyDir, { recursive: true });
    for (const name of namesIn(this.#dir).slice(0, this.#keep)) {
      const to = path.join(this.#copyDir, name), fd = fs.openSync(path.join(this.#dir, name), 'r');
      try {
        // Lu par un seul descripteur : ce qu'on compare est bien ce qu'on recopie, même si le fichier est remplacé entre-temps.
        const source = fs.fstatSync(fd), mark = `${name}|${source.mtimeMs}`;
        if (this.#copied.has(mark)) { if (fs.existsSync(to)) continue; }
        else { const there = fs.statSync(to, { throwIfNoEntry: false }); if (there?.size === source.size && there.mtimeMs >= source.mtimeMs) continue; }
        fs.writeFileSync(`${to}.tmp`, fs.readFileSync(fd), { mode: 0o600 });
        fs.renameSync(`${to}.tmp`, to);
        this.#copied.add(mark);
      } finally { fs.closeSync(fd); }
    }
    for (const old of namesIn(this.#copyDir).slice(this.#keep)) fs.rmSync(path.join(this.#copyDir, old), { force: true });
  }

  /** Fait une partie du travail et retient si elle a échoué. Le premier échec est annoncé aux administrateurs. */
  #attempt(which, key, action) {
    try { const result = action(); this.#errors[which] = null; return result; } catch (error) {
      console.error(`${which === 'main' ? 'Sauvegarde' : 'Copie des sauvegardes'} impossible : ${error.message}`);
      if (!this.#errors[which]) this.#accounts.tell?.('admin', key, reason(error));
      this.#errors[which] = reason(error);
      return undefined;
    }
  }
  #copy() {
    if (!this.#copyDir || !this.#toCopy) return;
    this.#attempt('copy', 'La copie des sauvegardes dans le second dossier a échoué : {0}', () => { this.#mirror(); this.#toCopy = false; });
  }

  /** Ce qui est à faire maintenant : la sauvegarde du jour, puis sa copie. */
  run() {
    const name = this.#attempt('main', 'La sauvegarde automatique a échoué : {0}', () => (this.due() ? this.create() : null));
    if (name) console.log(`Sauvegarde automatique écrite : backups/${name}`);
    this.#copy();
  }
  /** Sauvegarde demandée par un administrateur : un échec lui est dit tout de suite. */
  now() {
    try { this.create(); this.#errors.main = null; } catch (error) { throw new UserError('La sauvegarde a échoué : {0}', t(reason(error))); }
    this.#copy();
  }

  /** Les réglages qu'avait un profil dans chaque sauvegarde : [{ day, at, config }]. */
  profiles(userID) {
    return namesIn(this.#dir).map((name) => {
      try { const data = JSON.parse(fs.readFileSync(path.join(this.#dir, name), 'utf8')), config = data.profiles?.[userID]?.config; return Array.isArray(config?.sections) ? { day: NAME.exec(name)[1], at: Date.parse(data.createdAt) || 0, config } : null; } catch { return null; }
    }).filter(Boolean);
  }

  /** Contenu d'une sauvegarde, par son nom de fichier. */
  read(name) {
    if (!NAME.test(String(name))) throw new UserError('Sauvegarde introuvable');
    try { return JSON.parse(fs.readFileSync(path.join(this.#dir, name), 'utf8')); } catch { throw new UserError('Sauvegarde introuvable'); }
  }

  /** La sauvegarde du jour reste-t-elle à faire ? Oui passé 3 h du matin, ou si la dernière date de plus d'un jour. */
  due(now = new Date()) {
    const latest = namesIn(this.#dir)[0];
    if (latest === `lookout-${dayKey(now)}.json`) return false;
    const yesterday = new Date(now.getTime() - 86400e3);
    return now.getHours() >= 3 || latest !== `lookout-${dayKey(yesterday)}.json`;
  }

  /** Lance la surveillance : une vérification peu après le démarrage, puis toutes les vingt minutes. */
  start() {
    setTimeout(() => this.run(), 30e3).unref();
    setInterval(() => this.run(), 20 * 60e3).unref();
  }
}
