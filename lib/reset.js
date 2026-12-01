// Mot de passe oublié. La commande « node server.js reset-password "Nom" » se lance sur le serveur : qui y a accès peut déjà
// tout lire, elle n'ouvre donc rien de plus. Elle n'écrit pas dans la liste des comptes, que le serveur en marche a en
// mémoire : elle laisse une demande, qu'il applique à la connexion suivante (voir Accounts).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { writeJSON } from './files.js';
import { hashPassword, RESET_FILE } from './accounts.js';

// Ni « l » ni « 1 », ni « o » ni « 0 » : le mot de passe est recopié à la main.
const LETTERS = 'abcdefghijkmnpqrstuvwxyz23456789';
const word = () => Array.from({ length: 4 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');

/** Prépare un mot de passe provisoire pour ce profil : { name, password }, ou { names } si aucun profil ne porte ce nom. */
export function prepareReset(dataDir, wanted) {
  const { users } = JSON.parse(fs.readFileSync(path.join(dataDir, 'users.json'), 'utf8'));
  const name = String(wanted ?? '').trim().toLowerCase(), user = users.find((u) => u.name.toLowerCase() === name);
  if (!user) return { names: users.map((u) => u.name) };
  const password = [word(), word(), word()].join('-'), file = path.join(dataDir, RESET_FILE);
  writeJSON(file, { user: user.id, password: hashPassword(password), at: Date.now() });
  // Commande lancée en administrateur : la demande revient à qui possède le dossier, sinon le serveur ne pourrait pas la lire.
  if (process.getuid?.() === 0) { const { uid, gid } = fs.statSync(dataDir); fs.chownSync(file, uid, gid); }
  return { name: user.name, password };
}

/** La commande elle-même : affiche le résultat dans les deux langues, et renvoie son code de sortie. */
export function resetPassword(dataDir, wanted, print = console.log) {
  let result;
  try { result = prepareReset(dataDir, wanted); } catch (error) {
    print(`Impossible : ${error.code === 'ENOENT' ? `aucun compte dans ${dataDir}` : error.message}`);
    print(`Not possible: ${error.code === 'ENOENT' ? `no account in ${dataDir}` : error.message}`);
    return 1;
  }
  if (!result.password) {
    print('Usage : node server.js reset-password "Nom"');
    print(`Profils / Profiles : ${result.names.join(', ')}`);
    return 1;
  }
  print(`Mot de passe provisoire de « ${result.name} » : ${result.password}`);
  print("À utiliser d'ici une heure ; Lookout demandera ensuite d'en choisir un autre. Les appareils connectés seront déconnectés.");
  print('');
  print(`Temporary password for “${result.name}”: ${result.password}`);
  print('Use it within the hour; Lookout will then ask for a new one. Signed-in devices will be signed out.');
  return 0;
}
