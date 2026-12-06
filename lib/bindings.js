// À quel serveur chaque jeton a-t-il déjà servi ? Le navigateur ne reçoit qu'un masque à la place d'un jeton enregistré,
// mais il peut changer l'adresse à côté. Sans ce contrôle, il suffirait d'y mettre la sienne pour recevoir le jeton : un
// profil à qui l'on a envoyé une copie de section, par exemple. Un jeton accepté par un serveur ne part donc plus vers un
// autre, à moins d'être ressaisi. Seule l'empreinte des jetons est gardée.
import crypto from 'node:crypto';
import { UserError } from './util.js';
import { readJSON, writeJSON } from './files.js';
import { completeURL } from '../public/shared.js';

const keyOf = (secret) => crypto.createHash('sha256').update(`lookout|${secret}`).digest('base64url').slice(0, 24);
const hostOf = (url) => { try { return new URL(completeURL(url)).host.toLowerCase(); } catch { return ''; } };

export class Bindings {
  #file; #entries;
  /** Vrai tant que le fichier n'existe pas encore : les jetons déjà en place sont alors à inscrire (voir `trust`). */
  fresh;
  constructor(file) {
    this.#file = file;
    const saved = readJSON(file);
    this.fresh = saved === null;
    this.#entries = new Map(Object.entries(saved ?? {}));
  }
  /**
   * Ces jetons sont à leur place à ces adresses ([secret, adresse]) : mise à jour, restauration, section transmise. Seul un
   * jeton encore inconnu est inscrit : celui qui a déjà servi garde ses serveurs. Sinon, il suffirait de changer l'adresse à
   * côté d'un jeton masqué, d'enregistrer, puis de restaurer cette version (ou d'envoyer la section) pour que le jeton parte
   * vers la nouvelle adresse. Seuls un usage réussi (`confirm`) et une saisie en toutes lettres (`typed`) l'ouvrent ailleurs.
   */
  trust(pairs) {
    const added = new Set();   // un jeton inscrit ici peut l'être à plusieurs adresses (réseau local et domaine)
    for (const [secret, url] of pairs) {
      const host = hostOf(url), key = secret && keyOf(secret);
      if (!key || !host || (this.#entries.has(key) && !added.has(key))) continue;
      const entry = this.#entries.get(key) ?? { hosts: [] };
      entry.hosts = [...new Set([...entry.hosts, host])].slice(-20);
      this.#entries.set(key, entry);
      added.add(key);
    }
    this.fresh = false;
    this.#save();
  }
  #save() { writeJSON(this.#file, Object.fromEntries(this.#entries)); }

  /** Lève une erreur si ce secret n'a servi, jusqu'ici, qu'à un autre serveur. */
  check(secret, url) {
    const entry = secret && this.#entries.get(keyOf(secret)), host = hostOf(url);
    if (entry && !entry.open && host && !entry.hosts.includes(host)) throw new UserError("L'adresse du serveur a changé : ressaisissez le jeton pour l'utiliser à cette nouvelle adresse");
  }
  /** Ce serveur a accepté le secret : il pourra continuer de le recevoir. */
  confirm(secret, url) {
    const host = hostOf(url);
    if (!secret || !host) return;
    const key = keyOf(secret), entry = this.#entries.get(key) ?? { hosts: [] };
    if (entry.hosts.includes(host) && !entry.open) return;
    entry.hosts = [...new Set([...entry.hosts, host])].slice(-20);
    delete entry.open;
    this.#entries.set(key, entry);
    this.#save();
  }
  /** Le secret vient d'être saisi en toutes lettres : la personne le connaît, elle peut l'envoyer ailleurs. */
  typed(secret) {
    const entry = secret && this.#entries.get(keyOf(secret));
    if (!entry || entry.open) return;
    entry.open = true;
    this.#save();
  }
}
