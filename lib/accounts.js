// Comptes, sessions et profils.
//
// Chaque utilisateur a un profil : ses propres réglages et son propre état de lecture, dans
// data/profiles/<id>/. Les comptes sont dans data/users.json (mots de passe hachés avec scrypt, jamais en
// clair) et les sessions ouvertes dans data/sessions.json (seule l'empreinte du jeton y est écrite).
//
// Une session dure : une fois connecté sur un appareil, on le reste, même après un redémarrage du serveur. Elle ne tombe
// que si l'on déconnecte cet appareil, s'il ne sert plus depuis six mois, si le mot de passe change, ou si AUTH_EPOCH est
// augmenté.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { UserError } from './util.js';
import { readJSON, writeJSON, DamagedFile } from './files.js';
import { latestBackup } from './backups.js';
import { ReadState } from './read-state.js';
import { Limiter } from './limiter.js';
import { defaultConfig, normalize, uuid, SECRET_MASK, MIN_PASSWORD, SUMMARY_MODELS, LIMITS, NOTICE_KINDS, completeURL } from '../public/shared.js';

/**
 * Génération des sessions. L'augmenter lors d'un changement majeur de l'application (modèle de comptes,
 * sécurité) déconnecte tout le monde : chacun doit alors ressaisir son mot de passe une fois.
 */
export const AUTH_EPOCH = 1;

export const SESSION_COOKIE = 'lookout_session';
export const SESSION_MAX_AGE = 400 * 24 * 3600;   // secondes ; le maximum que les navigateurs acceptent
const MAX_SAVED = 1000, MAX_SAVED_TEXT = 300e3;   // articles gardés « à lire plus tard », et place qu'un texte peut prendre
const MAX_HISTORY = 1000, HISTORY_MS = 120 * 24 * 3600e3;   // articles ouverts : les mille derniers, sur quatre mois
const IDLE_MS = 180 * 24 * 3600e3;   // un appareil dont on ne se sert plus depuis ce temps doit se reconnecter
const RENEW_MS = 7 * 24 * 3600e3;    // le témoin gardé par le navigateur est prolongé une fois par semaine
/** Demande de mot de passe provisoire faite sur le serveur (voir lib/reset.js), valable une heure. */
export const RESET_FILE = 'password-reset.json';
const RESET_MS = 3600e3;
const ROLES = ['admin', 'user'];
const VERSION_NAME = /^(\d{13})-(jour|importation|reinitialisation|copie|retour)\.json$/, MAX_VERSIONS = 40, VERSIONS_MS = 60 * 24 * 3600e3;
const dayOf = (date = new Date()) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
/** Étiquettes : des mots courts, une fois chacun (la casse ne compte pas). */
function tidyLabels(list) {
  const out = new Map();
  for (const x of Array.isArray(list) ? list : []) { const label = String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, 30); if (label && !out.has(label.toLowerCase())) out.set(label.toLowerCase(), label); }
  return [...out.values()].slice(0, LIMITS.labels);
}
/** Section copiée chez quelqu'un d'autre : boîtes de courriel, comptes CalDAV et photos y restent à ouvrir, avec son propre mot de passe. */
function closeAccounts(section) {
  if (section.mail) section.mail = { ...section.mail, accounts: section.mail.accounts.map((a) => ({ ...a, password: '' })) };
  if (section.photos) section.photos = { ...section.photos, key: '' };
  if (section.calendar) section.calendar = { ...section.calendar, calendars: section.calendar.calendars.map((c) => ({ ...c, password: '' })) };
  return section;
}
/** Pages suivies d'une section copiée : nouveaux identifiants, pour que la copie ait sa propre mémoire de la page (lib/pages.js). */
function ownPages(section) {
  if (section.watch?.pages) section.watch = { ...section.watch, pages: section.watch.pages.map((p) => ({ ...p, id: uuid() })) };
  return section;
}
/** Clés d'API qu'un administrateur peut fournir à tous les profils. */
const SHARED_KEYS = ['tomtomKey', 'apiSportsKey', 'tmdbKey', 'anthropicKey', 'googleTtsKey', 'googleClientId', 'googleClientSecret',
  // Envoi de courriels (serveur SMTP) : réglé une fois par un administrateur, pour tous les profils.
  'smtpHost', 'smtpPort', 'smtpSecurity', 'smtpUser', 'smtpPassword', 'smtpFrom'];
/** Modèles du résumé, du plus coûteux au plus économique : sert à plafonner l'usage de la clé Anthropic partagée. */
const MODEL_RANK = SUMMARY_MODELS.map(([id]) => id);

/** Une session est « en ligne » si la page a parlé au serveur depuis moins de deux minutes et demie. */
const ONLINE_MS = 150e3;

/** Nom lisible d'un appareil d'après ce que le navigateur annonce : « Chrome · Mac », « Safari · iPhone »… */
function deviceLabel(agent) {
  const a = String(agent ?? '');
  const device = /iPhone/.test(a) ? 'iPhone' : /iPad/.test(a) ? 'iPad' : /Android/.test(a) ? 'Android' : /Macintosh|Mac OS X/.test(a) ? 'Mac'
    : /Windows/.test(a) ? 'Windows' : /Linux/.test(a) ? 'Linux' : '';
  const browser = /OPR\//.test(a) ? 'Opera' : /Edg\//.test(a) ? 'Edge' : /Firefox\//.test(a) ? 'Firefox' : /CriOS|Chrome\//.test(a) ? 'Chrome'
    : /Safari\//.test(a) ? 'Safari' : '';
  return [browser, device].filter(Boolean).join(' · ') || 'Appareil inconnu';
}

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');
const DEVICE_ID = 16;   // un appareil est désigné par le début de l'empreinte de sa session, qui ne permet pas de s'en servir
const idle = (session) => Date.now() - (session.lastSeen ?? session.createdAt ?? 0) > IDLE_MS;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  return `scrypt:${salt.toString('hex')}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}

// Une empreinte demande quelques dizaines de millisecondes de calcul. Elle est faite en arrière-plan, quelques-unes à
// la fois : une rafale d'essais ne peut pas figer le serveur pour tout le monde.
const scrypt = promisify(crypto.scrypt);
const tooMany = () => Object.assign(new UserError('Trop de tentatives. Réessayez dans quelques minutes.'), { status: 429 });
const MAX_HASHING = 3, MAX_WAITING = 60;
let hashing = 0;
const queue = [];
async function checkPassword(password, stored) {
  const [scheme, salt, hash] = String(stored ?? '').split(':');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  if (hashing >= MAX_HASHING) {
    if (queue.length >= MAX_WAITING) throw tooMany();
    await new Promise((resolve) => queue.push(resolve));
  }
  const expected = Buffer.from(hash, 'hex');
  hashing++;
  try { return crypto.timingSafeEqual(await scrypt(String(password), Buffer.from(salt, 'hex'), expected.length), expected); } finally { hashing--; queue.shift()?.(); }
}

export class Accounts {
  #dir; #users; #sessions; #shared; #profiles = new Map(); #sessionsDirty = false; #readTimer = null; #notices = [];
  #logins = new Limiter();
  // Compteurs par nom de profil, à part : le trafic bon marché par adresse (MCP, partage, clés d'accès) ne peut pas les faire oublier.
  #names = new Limiter();

  constructor(dataDir) {
    this.#dir = dataDir;
    this.#users = this.#loadUsers();
    this.#shared = readJSON(this.#file('shared-keys.json'), { fallback: {}, read: (x) => { if (!x || typeof x !== 'object') throw new Error('contenu inattendu'); return x; },
      recover: () => this.#backup()?.sharedKeys, onDamage: (d) => { if (d.recovered) writeJSON(this.#file('shared-keys.json'), this.#backup().sharedKeys, { pretty: true, durable: true }); this.#tellDamage('admin', d, 'Les clés partagées étaient illisibles'); } });
    // Les sessions d'une autre génération sont écartées dès le chargement.
    const saved = readJSON(this.#file('sessions.json'), { fallback: {} }) ?? {};
    this.#sessions = new Map(saved.epoch === AUTH_EPOCH ? Object.entries(saved.sessions ?? {}) : []);
    this.#dropIdle();
    this.#applyReset();
    setInterval(() => this.#flushSessions(), 60e3).unref();
    setInterval(() => this.#dropIdle(), 3600e3).unref();
  }

  #file(...parts) { return path.join(this.#dir, ...parts); }
  #backup() { return latestBackup(this.#dir); }
  #saveUsers() { writeJSON(this.#file('users.json'), { users: this.#users }, { pretty: true, durable: true }); }
  #flushSessions(force = false) {
    if (!this.#sessionsDirty && !force) return;
    if (this.#sessionsDirty) this.#saveUsers();   // dernière visite de chaque compte
    this.#sessionsDirty = false;
    writeJSON(this.#file('sessions.json'), { epoch: AUTH_EPOCH, sessions: Object.fromEntries(this.#sessions) }, { pretty: true });
  }
  /** Écrit tout ce qui attendait de l'être (arrêt du serveur). */
  flush() {
    this.#flushReads();
    this.#flushSessions();
  }

  /**
   * Comptes de l'installation. Un fichier abîmé, ou disparu alors que des profils existent, n'est jamais pris pour une
   * installation neuve : sans cela, le premier visiteur venu deviendrait administrateur. Les comptes sont repris de la
   * dernière sauvegarde ; s'il n'y en a pas, le serveur refuse de démarrer (DamagedFile).
   */
  #loadUsers() {
    const file = this.#file('users.json');
    let recovered = false;
    const accounts = (data) => { if (!Array.isArray(data?.users)) throw new Error('liste des comptes absente'); return data.users; };
    let users = readJSON(file, { read: accounts, recover: () => this.#backup(), required: true, onDamage: (d) => { recovered = true; this.#tellDamage('admin', d, 'La liste des comptes était illisible'); } });
    if (!users?.length && this.#hasProfiles()) {
      const backup = this.#backup();
      if (!backup) throw new DamagedFile(file, new Error('fichier absent alors que des profils existent'));
      users = accounts(backup);
      recovered = true;
      console.error(`Liste des comptes absente : reprise de la sauvegarde du ${backup.day}.`);
      this.#tellDamage('admin', { recovered: true }, 'La liste des comptes avait disparu');
    }
    if (recovered) writeJSON(file, { users }, { pretty: true, durable: true });
    return users ?? [];
  }
  #hasProfiles() {
    try { return fs.readdirSync(this.#file('profiles')).some((name) => !name.startsWith('supprime-') && fs.existsSync(this.#file('profiles', name, 'config.json'))); } catch { return false; }
  }

  // --- Messages à montrer une fois ---
  #tellDamage(to, { recovered, aside = '' }, what) {
    const day = recovered ? this.#backup()?.day ?? '?' : null;
    this.#notices.push(recovered ? { to, key: '{0} : le contenu a été repris de la sauvegarde du {1}.', args: [what, day] }
      : { to, key: "{0}, et aucune sauvegarde n'a pu être reprise. Le fichier d'origine est gardé sur le serveur sous le nom {1}.", args: [what, aside] });
  }
  /** Message à montrer une fois à un compte, ou au premier administrateur qui se présente (`to` : 'admin'). */
  tell(to, key, ...args) { this.#notices.push({ to, key, args }); }
  /** Messages en attente pour ce compte (fichier repris d'une sauvegarde…), retirés de la liste une fois lus. */
  takeNotices(user) {
    const mine = this.#notices.filter((n) => n.to === user.id || (n.to === 'admin' && user.role === 'admin'));
    if (mine.length) this.#notices = this.#notices.filter((n) => !mine.includes(n));
    return mine;
  }

  /** Langue de l'interface d'un compte, pour ce qui lui est envoyé sans qu'il soit là (résumé par courriel). */
  noteLanguage(user, lang) {
    if (user.lang === lang || !['fr', 'en'].includes(lang)) return;
    user.lang = lang;
    this.#sessionsDirty = true;
  }
  languageOf(user, config) { return ['fr', 'en'].includes(config.general.language) ? config.general.language : user.lang ?? 'fr'; }

  // --- Comptes ---

  get hasUsers() { return this.#users.length > 0; }
  user(id) { return this.#users.find((u) => u.id === id) ?? null; }
  /** Ce qu'on peut montrer d'un compte : jamais le mot de passe. */
  describe(user) { return { id: user.id, name: user.name, role: user.role, mustChangePassword: Boolean(user.mustChangePassword) }; }
  /** Les profils tels que les voit un administrateur : activité, appareils connectés, taille des réglages. `token` : sa propre session. */
  list(token = null) {
    return this.#users.map((u) => {
      const devices = this.devices(u.id, token);
      const config = this.profile(u.id).config;
      return { ...this.describe(u), createdAt: u.createdAt, lastSeen: Math.max(devices[0]?.lastSeen ?? 0, u.lastSeen ?? 0) || null, online: devices.some((d) => d.online),
        devices, sections: config.sections.length, pages: config.pages.length };
    });
  }
  /** Noms des profils, pour l'écran de connexion. */
  names() { return this.#users.map((u) => u.name); }
  /** Identifiants des profils (tâches de fond). */
  ids() { return this.#users.map((u) => u.id); }

  #validName(name, exceptID = null) {
    const clean = String(name ?? '').trim();
    if (clean.length < 1 || clean.length > 32) throw new UserError('Le nom doit compter de 1 à 32 caractères');
    if (this.#users.some((u) => u.id !== exceptID && u.name.toLowerCase() === clean.toLowerCase())) throw new UserError('Ce nom est déjà utilisé');
    return clean;
  }
  #validPassword(password) {
    if (typeof password !== 'string' || password.length < MIN_PASSWORD) throw new UserError('Le mot de passe doit compter au moins {0} caractères', MIN_PASSWORD);
    if (password.length > 200) throw new UserError('Mot de passe trop long');
    return password;
  }

  /** Crée un compte. `copyFrom` : identifiant du profil dont on reprend les réglages (sinon ceux de départ). */
  create({ name, password, role = 'user', copyFrom = null }) {
    const first = !this.hasUsers;
    const user = { id: uuid(), name: this.#validName(name), role: first || role === 'admin' ? 'admin' : 'user',
      password: hashPassword(this.#validPassword(password)), createdAt: Date.now() };
    // Mot de passe choisi par un administrateur pour quelqu'un d'autre : il est provisoire, la personne
    // devra choisir le sien à sa première connexion. (Le tout premier compte choisit lui-même le sien.)
    if (!first) user.mustChangePassword = true;
    if (copyFrom && !this.user(copyFrom)) throw new UserError('Profil introuvable');
    this.#users.push(user);
    this.#saveUsers();
    if (first) this.#adoptLegacyData(user.id);            // installation d'avant les comptes : le premier compte en hérite
    else if (copyFrom) this.copyProfile(copyFrom, user.id, true);
    return user;
  }

  /**
   * Modifie un compte. `keepToken` : session à conserver si le mot de passe change (l'appareil qui fait le changement).
   * `temporary` : le mot de passe est donné par un administrateur ; la personne devra le remplacer à sa prochaine connexion.
   */
  async update(id, { name, role, password }, keepToken = null, temporary = false) {
    const user = this.user(id);
    if (!user) throw new UserError('Profil introuvable');
    // Tout est vérifié avant de rien changer.
    const newName = name === undefined ? user.name : this.#validName(name, id);
    if (role !== undefined) {
      if (!ROLES.includes(role)) throw new UserError('Rôle invalide');
      if (user.role === 'admin' && role !== 'admin' && this.#users.filter((u) => u.role === 'admin').length < 2) {
        throw new UserError('Il doit rester au moins un administrateur');
      }
    }
    if (password !== undefined && await checkPassword(this.#validPassword(password), user.password)) throw new UserError("Le nouveau mot de passe doit être différent de l'ancien");
    user.name = newName;
    if (role !== undefined) user.role = role;
    if (password !== undefined) {
      user.password = hashPassword(password);
      if (temporary) user.mustChangePassword = true; else delete user.mustChangePassword;
      // Mot de passe redonné par un administrateur (téléphone perdu, compte compromis) : les clés d'accès d'avant ne servent plus.
      if (temporary) { delete user.passkeys; delete user.keepKey; delete user.mcpKey; delete user.widgetKey; }
      // Nouveau mot de passe : les autres appareils de ce compte doivent se reconnecter.
      this.endSessions(id, keepToken);
    }
    this.#saveUsers();
    return user;
  }

  remove(id, actingID) {
    const user = this.user(id);
    if (!user) throw new UserError('Profil introuvable');
    if (id === actingID) throw new UserError('Vous ne pouvez pas supprimer votre propre profil');
    if (user.role === 'admin' && this.#users.filter((u) => u.role === 'admin').length < 2) throw new UserError('Il doit rester au moins un administrateur');
    this.#users = this.#users.filter((u) => u.id !== id);
    this.#saveUsers();
    this.endSessions(id, null);
    this.#profiles.delete(id);
    // Le dossier du profil est mis de côté plutôt que détruit, au cas où la suppression serait une erreur.
    const dir = this.#file('profiles', id);
    if (fs.existsSync(dir)) fs.renameSync(dir, this.#file('profiles', `supprime-${id}`));
  }

  // --- Réglages du serveur ---
  // `publicURL` : adresse donnée par un administrateur ; `seenURL` : celle que les navigateurs emploient (en HTTPS).
  #server = null;
  get server() {
    this.#server ??= { publicURL: '', seenURL: '', showNames: true, checkUpdates: true, ...readJSON(this.#file('server.json'), { fallback: {}, recover: () => this.#backup()?.server }) };
    return this.#server;
  }
  setServer(values) {
    const next = { ...this.server };
    for (const key of ['showNames', 'checkUpdates']) if (typeof values?.[key] === 'boolean') next[key] = values[key];
    if (typeof values?.publicURL === 'string') {
      const url = completeURL(values.publicURL).replace(/\/+$/, '').slice(0, 200);
      if (url && !/^https?:\/\/[^\s<>"]+$/i.test(url)) throw new UserError('Adresse invalide');
      next.publicURL = url;
    }
    this.#server = next;
    writeJSON(this.#file('server.json'), next, { pretty: true });
    return next;
  }
  /** Adresse par laquelle une personne connectée est arrivée : retenue si c'est un nom en HTTPS, pour les liens des courriels. */
  noteAddress(origin) {
    if (origin === this.server.seenURL || !/^https:\/\/(?!\d+(\.\d+){3}(:|$)|\[)[a-z0-9.-]+\.[a-z]{2,}(:\d+)?$/i.test(origin)) return;
    this.#server = { ...this.server, seenURL: origin };
    writeJSON(this.#file('server.json'), this.#server, { pretty: true });
  }
  /** Adresse de Lookout pour un lien envoyé ailleurs, ou une chaîne vide si on ne la connaît pas. */
  get address() { return this.server.publicURL || this.server.seenURL; }

  // --- Clés d'API partagées ---
  // Un administrateur peut fournir des clés (TomTom, API-Sports) à tous les profils. Elles servent quand un
  // profil n'a pas saisi la sienne ; personne ne peut les relire, pas même un administrateur.

  /** Quelles clés partagées existent (jamais leur valeur). */
  get sharedKeysSet() { return Object.fromEntries(SHARED_KEYS.map((k) => [k, Boolean(this.#shared[k])])); }

  // La clé Anthropic est la seule facturée à l'usage : la partager, c'est laisser d'autres profils dépenser.
  // L'administrateur choisit donc qui y a droit (personne d'autre que les administrateurs, au départ) et jusqu'à quel modèle.
  get sharedPolicy() {
    const saved = this.#shared.policy ?? {};
    return { anthropicUsers: (Array.isArray(saved.anthropicUsers) ? saved.anthropicUsers : []).filter((id) => this.user(id)),
      anthropicMaxModel: MODEL_RANK.includes(saved.anthropicMaxModel) ? saved.anthropicMaxModel : MODEL_RANK[0] };
  }
  setSharedPolicy(policy) {
    this.#shared.policy = { anthropicUsers: (Array.isArray(policy?.anthropicUsers) ? policy.anthropicUsers : []).map(String).filter((id) => this.user(id)),
      anthropicMaxModel: MODEL_RANK.includes(policy?.anthropicMaxModel) ? policy.anthropicMaxModel : MODEL_RANK[0] };
    writeJSON(this.#file('shared-keys.json'), this.#shared, { pretty: true, durable: true });
  }
  /** Ce profil a-t-il droit à cette clé partagée ? Toutes sont ouvertes à tous, sauf celles facturées à l'usage (Anthropic, voix Google). */
  sharedAllowed(userID, name) {
    if (!this.#shared[name]) return false;
    if (name !== 'anthropicKey' && name !== 'googleTtsKey') return true;
    return this.user(userID)?.role === 'admin' || this.sharedPolicy.anthropicUsers.includes(userID);
  }
  /** Modèle réellement utilisé avec la clé Anthropic partagée : celui demandé, sans dépasser le plafond fixé. */
  sharedModel(wanted) {
    const cap = MODEL_RANK.indexOf(this.sharedPolicy.anthropicMaxModel), asked = MODEL_RANK.indexOf(wanted);
    return MODEL_RANK[Math.max(cap, asked < 0 ? 0 : asked)];
  }
  /** Clés partagées dont ce profil peut se servir (jamais leur valeur). */
  sharedKeysFor(userID) { return Object.fromEntries(SHARED_KEYS.map((k) => [k, this.sharedAllowed(userID, k)])); }
  sharedKey(name) { return SHARED_KEYS.includes(name) ? this.#shared[name] ?? '' : ''; }
  /** Enregistre les clés reçues. Le masque laisse la clé telle quelle ; une valeur vide la retire. */
  setSharedKeys(values) {
    for (const k of SHARED_KEYS) {
      const value = values?.[k];
      if (typeof value !== 'string' || value === SECRET_MASK) continue;
      if (value.length > 300) throw new UserError('Clé trop longue');
      if (value.trim()) this.#shared[k] = value.trim(); else delete this.#shared[k];
    }
    writeJSON(this.#file('shared-keys.json'), this.#shared, { pretty: true, durable: true });
    return this.sharedKeysSet;
  }

  // --- Connexion ---

  /**
   * Vérifie un nom et un mot de passe. Après 5 échecs en 10 minutes depuis une même adresse, elle est mise en attente
   * 5 minutes. Le profil visé a sa propre limite, plus haute, qui ne dépend d'aucune adresse : changer d'adresse (ou
   * prétendre en changer) ne permet donc pas d'essayer sans fin. Une adresse d'où ce profil est déjà connecté n'y est
   * pas soumise : les essais d'un autre ne doivent pas l'empêcher d'entrer.
   */
  // --- Clés d'accès (Face ID, Touch ID…) ---
  /** Clés d'un profil, sans rien de secret : { id, label, rpId, createdAt, lastUsedAt }. */
  passkeys(id) { return (this.user(id)?.passkeys ?? []).map((k) => ({ id: k.id, label: k.label, rpId: k.rpId, createdAt: k.createdAt, lastUsedAt: k.lastUsedAt })); }
  addPasskey(id, key, label) {
    const user = this.user(id);
    if ((user.passkeys ?? []).length >= 20) throw new UserError('Vingt clés d’accès au plus : retirez-en une');
    if (this.#users.some((u) => u.passkeys?.some((k) => k.id === key.id))) throw new UserError('Cette clé d’accès est déjà enregistrée');
    user.passkeys = [...user.passkeys ?? [], { ...key, label: String(label ?? '').trim().slice(0, 40) || 'Clé d’accès', createdAt: Date.now(), lastUsedAt: null }];
    this.#saveUsers();
    return this.passkeys(id);
  }
  removePasskey(id, keyID) {
    const user = this.user(id);
    user.passkeys = (user.passkeys ?? []).filter((k) => k.id !== keyID);
    if (!user.passkeys.length) delete user.passkeys;
    this.#saveUsers();
    return this.passkeys(id);
  }
  /** Connexion par clé d'accès : `verify(clé)` contrôle la réponse et renvoie le nouveau compteur. Mêmes limites d'essais qu'un mot de passe. */
  loginWithPasskey(keyID, verify, source) {
    const keys = [[`${source}|clé`, 20]], user = this.#users.find((u) => u.passkeys?.some((k) => k.id === keyID));
    if (!this.#logins.take(keys)) throw tooMany();
    if (!user) throw Object.assign(new UserError('Cette clé d’accès n’est plus connue de Lookout'), { status: 401 });
    const key = user.passkeys.find((k) => k.id === keyID);
    key.counter = verify(key);
    key.lastUsedAt = Date.now();
    this.#logins.clear(keys);
    this.#saveUsers();
    return user;
  }

  // --- Clé de partage ---
  // Elle permet à un raccourci (iPhone, autre app) de garder une page « à lire plus tard », et rien d'autre. Elle n'est montrée qu'à sa
  // création : seule son empreinte est gardée.
  /** { createdAt, lastUsedAt }, ou null si le profil n'en a pas. */
  keepKey(id) { const key = this.user(id)?.keepKey; return key ? { createdAt: key.createdAt, lastUsedAt: key.lastUsedAt ?? null } : null; }
  /** Crée la clé de partage d'un profil ; celle d'avant ne sert plus. */
  createKeepKey(id) {
    const key = `lookout_${crypto.randomBytes(24).toString('base64url')}`;
    this.user(id).keepKey = { hash: sha256(key), createdAt: Date.now(), lastUsedAt: null };
    this.#saveUsers();
    return key;
  }
  removeKeepKey(id) { delete this.user(id).keepKey; this.#saveUsers(); }
  /** Profil à qui appartient une clé de partage. Mêmes limites d'essais qu'une connexion. */
  keepKeyOwner(key, source) {
    const keys = [[`${source}|partage`, 20]];
    if (!this.#logins.take(keys)) throw tooMany();
    const hash = sha256(String(key ?? '')), user = this.#users.find((u) => u.keepKey?.hash === hash);
    if (!user || user.mustChangePassword) throw Object.assign(new UserError('Clé de partage inconnue'), { status: 401 });
    this.#logins.clear(keys);
    if (Date.now() - (user.keepKey.lastUsedAt ?? 0) > 60e3) { user.keepKey.lastUsedAt = Date.now(); this.#saveUsers(); }
    return user;
  }

  // --- Clé du widget ---
  // Elle permet à un widget de l'iPhone de lire quelques titres, la météo et le prochain rendez-vous (/widget), et rien d'autre : elle n'ouvre
  // ni le serveur MCP, ni la liste « à lire plus tard ». Comme les autres, elle n'est montrée qu'à sa création.
  widgetKey(id) { const key = this.user(id)?.widgetKey; return key ? { createdAt: key.createdAt, lastUsedAt: key.lastUsedAt ?? null } : null; }
  createWidgetKey(id) {
    const key = `lookout_widget_${crypto.randomBytes(24).toString('base64url')}`;
    this.user(id).widgetKey = { hash: sha256(key), createdAt: Date.now(), lastUsedAt: null };
    this.#saveUsers();
    return key;
  }
  removeWidgetKey(id) { delete this.user(id).widgetKey; this.#saveUsers(); }
  /** Profil à qui appartient une clé de widget. Mêmes limites d'essais qu'une connexion. */
  widgetKeyOwner(key, source) {
    const keys = [[`${source}|widget`, 20]];
    if (!this.#logins.take(keys)) throw tooMany();
    const hash = sha256(String(key ?? '')), user = key ? this.#users.find((u) => u.widgetKey?.hash === hash) : null;
    if (!user || user.mustChangePassword) throw Object.assign(new UserError('Clé de widget inconnue'), { status: 401 });
    this.#logins.clear(keys);
    if (Date.now() - (user.widgetKey.lastUsedAt ?? 0) > 60e3) { user.widgetKey.lastUsedAt = Date.now(); this.#saveUsers(); }
    return user;
  }

  // --- Clé MCP ---
  // Elle permet à un assistant (Claude, par le protocole MCP) de lire le tableau de bord du profil et d'ajouter à ses listes, à son
  // agenda ou à « À lire plus tard » ; rien d'autre (ni réglages, ni mots de passe, ni clés). Comme la clé de partage, elle n'est
  // montrée qu'à sa création : seule son empreinte est gardée.
  mcpKey(id) { const key = this.user(id)?.mcpKey; return key ? { createdAt: key.createdAt, lastUsedAt: key.lastUsedAt ?? null } : null; }
  createMcpKey(id) {
    const key = `lookout_mcp_${crypto.randomBytes(24).toString('base64url')}`;
    this.user(id).mcpKey = { hash: sha256(key), createdAt: Date.now(), lastUsedAt: null };
    this.#saveUsers();
    return key;
  }
  removeMcpKey(id) { delete this.user(id).mcpKey; this.#saveUsers(); }
  /** Profil à qui appartient une clé MCP. Mêmes limites d'essais qu'une connexion. */
  mcpKeyOwner(key, source) {
    const keys = [[`${source}|mcp`, 20]];
    if (!this.#logins.take(keys)) throw tooMany();
    const hash = sha256(String(key ?? '')), user = key ? this.#users.find((u) => u.mcpKey?.hash === hash) : null;
    if (!user || user.mustChangePassword) throw Object.assign(new UserError('Clé MCP inconnue'), { status: 401 });
    this.#logins.clear(keys);
    if (Date.now() - (user.mcpKey.lastUsedAt ?? 0) > 60e3) { user.mcpKey.lastUsedAt = Date.now(); this.#saveUsers(); }
    return user;
  }

  async login(name, password, source) {
    this.#applyReset();
    const wanted = String(name ?? '').trim().toLowerCase().slice(0, 64);
    const user = this.#users.find((u) => u.name.toLowerCase() === wanted), from = sha256(`adresse|${source}`).slice(0, 16);
    const known = user && [...this.#sessions.values()].some((s) => s.userId === user.id && s.from === from);
    const keys = [[`${source}|${wanted}`, 5], [`${source}|*`, 40]], names = known ? [] : [[`*|${wanted}`, 30]];
    // Les deux limiteurs sont vérifiés avant de compter l'essai dans l'un ou l'autre.
    if (this.#logins.locked(keys) || this.#names.locked(names) || !this.#logins.take(keys) || !this.#names.take(names)) throw tooMany();
    // Même temps de calcul que le nom existe ou non, pour ne pas révéler quels profils existent.
    if (!(await checkPassword(password, user?.password ?? 'scrypt:00:00')) || !user) throw Object.assign(new UserError('Nom ou mot de passe incorrect'), { status: 401 });
    this.#logins.clear(keys.slice(0, 1));
    this.#names.clear(names);
    return user;
  }

  /**
   * Mot de passe oublié : quelqu'un qui a accès au serveur a préparé un mot de passe provisoire (voir lib/reset.js). Il
   * remplace l'ancien, les appareils sont déconnectés, et la personne choisira le sien en entrant.
   */
  #applyReset() {
    const file = this.#file(RESET_FILE);
    if (!fs.existsSync(file)) return;
    let request = null;
    try { request = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (error) { console.error(`Demande de mot de passe provisoire illisible : ${error.message}`); }
    fs.rmSync(file, { force: true });
    const user = this.user(request?.user), age = Date.now() - Number(request?.at);
    if (!user || !/^scrypt:[0-9a-f]+:[0-9a-f]+$/.test(String(request.password)) || !(age < RESET_MS)) return;
    user.password = request.password;
    user.mustChangePassword = true;
    // Comme pour un mot de passe redonné par un administrateur : les clés d'avant ne servent plus (téléphone perdu, compte compromis).
    delete user.passkeys; delete user.keepKey; delete user.mcpKey; delete user.widgetKey;
    this.#saveUsers();
    this.endSessions(user.id, null);
    this.#logins = new Limiter(); this.#names = new Limiter();   // les essais d'avant, avec le mot de passe oublié, ne bloquent pas celui-ci
    console.log(`Mot de passe de « ${user.name} » remplacé par celui demandé sur le serveur.`);
  }

  /** Le mot de passe redemandé avant une opération sensible est-il le bon ? Dix essais en dix minutes. */
  async checkOwnPassword(id, password) {
    const keys = [[`soi|${id}`, 10]];
    if (!this.#names.take(keys)) throw tooMany();
    const ok = await checkPassword(password, this.user(id)?.password);
    if (ok) this.#names.clear(keys);
    return ok;
  }

  // --- Sessions ---

  startSession(user, agent = '', address = '') {
    const token = crypto.randomBytes(32).toString('base64url');
    user.lastSeen = Date.now();
    this.#sessionsDirty = true;
    this.#sessions.set(sha256(token), { userId: user.id, createdAt: Date.now(), lastSeen: Date.now(), agent: String(agent).slice(0, 160),
      ...(address ? { from: sha256(`adresse|${address}`).slice(0, 16) } : {}) });   // empreinte seulement : l'adresse elle-même n'est pas gardée
    this.#flushSessions(true);
    return token;
  }

  /** Compte associé à un jeton de session, ou null. Note l'activité, qui sert à savoir qui est en ligne (écrite sur disque au plus une fois par minute). */
  sessionUser(token) {
    if (!token) return null;
    const session = this.#sessions.get(sha256(token));
    const user = session && this.user(session.userId);
    if (!user || idle(session)) return null;
    if (Date.now() - session.lastSeen > 20e3) {
      // Gardé aussi sur le compte : la dernière visite reste connue une fois les appareils déconnectés.
      session.lastSeen = user.lastSeen = Date.now();
      this.#sessionsDirty = true;
    }
    return user;
  }

  /** Faut-il redéposer le témoin de session, pour qu'un appareil dont on se sert ne soit jamais déconnecté par le navigateur ? */
  renew(token) {
    const session = token && this.#sessions.get(sha256(token)), now = Date.now();
    if (!session || now - (session.renewedAt ?? session.createdAt ?? 0) < RENEW_MS) return false;
    session.renewedAt = now;
    this.#sessionsDirty = true;
    return true;
  }
  #dropIdle() {
    for (const [hash, session] of this.#sessions) if (idle(session)) { this.#sessions.delete(hash); this.#sessionsDirty = true; }
  }

  /** Appareils connectés d'un compte, le plus récemment vu d'abord. `token` : la session de l'appareil qui le demande. */
  devices(userId, token = null) {
    const now = Date.now(), mine = token ? sha256(token) : null;
    return [...this.#sessions].filter(([, s]) => s.userId === userId && !idle(s)).sort(([, x], [, y]) => y.lastSeen - x.lastSeen)
      .map(([hash, s]) => ({ id: hash.slice(0, DEVICE_ID), label: deviceLabel(s.agent), since: s.createdAt, lastSeen: s.lastSeen, online: now - s.lastSeen < ONLINE_MS, current: hash === mine }));
  }
  /** Déconnecte un appareil d'un compte (identifiant donné par `devices`). */
  endDevice(userId, id) {
    for (const [hash, session] of this.#sessions) {
      if (session.userId !== userId || hash.slice(0, DEVICE_ID) !== id) continue;
      this.#sessions.delete(hash);
      this.#flushSessions(true);
    }
  }

  endSession(token) {
    if (token && this.#sessions.delete(sha256(token))) this.#flushSessions(true);
  }

  /** Ferme les sessions d'un compte ; `keepToken` : celle à conserver (l'appareil qui fait le changement). */
  endSessions(userId, keepToken) {
    const keep = keepToken ? sha256(keepToken) : null;
    for (const [hash, session] of this.#sessions) if (session.userId === userId && hash !== keep) this.#sessions.delete(hash);
    this.#flushSessions(true);
  }

  // --- Profils : réglages et état de lecture de chaque compte ---

  profile(id) {
    let profile = this.#profiles.get(id);
    if (profile) return profile;
    const file = (name) => this.#file('profiles', id, name), backup = () => this.#backup()?.profiles?.[id];
    // Un fichier abîmé est mis de côté et repris de la dernière sauvegarde ; un fichier que le serveur n'a pas le droit
    // de lire n'est jamais remplacé (UnreadableFile) : les réglages sont toujours là, il suffit d'en rétablir les droits.
    let config = readJSON(file('config.json'), { read: normalize, recover: () => backup()?.config, onDamage: (d) => this.#tellDamage(id, d, 'Vos réglages étaient illisibles') });
    if (!config && !fs.existsSync(file('config.json'))) {
      // Absent : un profil tout neuf, ou un fichier perdu (restauration partielle) que la dernière sauvegarde connaît.
      try { const saved = backup()?.config; if (saved) { config = normalize(saved); this.#tellDamage(id, { recovered: true }, 'Vos réglages avaient disparu'); } } catch { /* sauvegarde inutilisable */ }
    }
    config ??= normalize(defaultConfig());
    if (!fs.existsSync(file('config.json'))) writeJSON(file('config.json'), config, { pretty: true, durable: true });
    const list = (x) => { if (!Array.isArray(x)) throw new Error('liste attendue'); return x; };
    profile = { config,
      // Articles lus. « read.json » est le fichier de l'ancien format : il est lu une fois et laissé en place.
      read: new ReadState(readJSON(file('read-state.json'), { recover: () => backup()?.read }) ?? readJSON(file('read.json'), { fallback: [], read: list })),
      saved: readJSON(file('saved.json'), { fallback: [], read: list, recover: () => backup()?.saved }),   // articles gardés « à lire plus tard »
      history: readJSON(file('history.json'), { fallback: [], read: list, recover: () => backup()?.history }) };   // articles ouverts
    this.#profiles.set(id, profile);
    return profile;
  }

  saveConfig(id, config) {
    const profile = this.profile(id);
    if (Date.now() - this.#lastVersion(id) > 3600e3) this.keepVersion(id, 'jour');
    writeJSON(this.#file('profiles', id, 'config.json'), config, { pretty: true, durable: true });
    profile.config = config;
    return config;
  }

  // --- Versions précédentes des réglages ---
  // Les réglages d'un profil sont mis de côté, clés comprises, avant un changement (une fois l'heure au plus ; des jours passés, il reste
  // la première version), et avant tout ce qui les remplace d'un coup (importation, réinitialisation, copie d'un autre profil, retour en
  // arrière). On peut y revenir.
  #versionAt = new Map();   // profil -> moment de la dernière version gardée
  #lastVersion(id) {
    if (!this.#versionAt.has(id)) this.#versionAt.set(id, Number(VERSION_NAME.exec(this.#versionNames(id)[0] ?? '')?.[1]) || 0);
    return this.#versionAt.get(id);
  }
  #versionNames(id) { try { return fs.readdirSync(this.#file('profiles', id, 'versions')).filter((name) => VERSION_NAME.test(name)).sort().reverse(); } catch { return []; } }
  /** Met de côté les réglages présents. Renvoie le nom de cette version, ou null si c'est impossible (disque plein) : le changement se fait quand même. */
  keepVersion(id, why) {
    try {
      const now = Date.now(), name = `${now}-${why}.json`;
      writeJSON(this.#file('profiles', id, 'versions', name), this.profile(id).config);
      this.#versionAt.set(id, now);
      const names = this.#versionNames(id), days = new Set();
      // Des jours passés, la première version de chaque jour suffit (celles d'avant un remplacement restent).
      for (const old of [...names].reverse()) {
        const [, at, kind] = VERSION_NAME.exec(old), day = dayOf(new Date(Number(at)));
        if (kind === 'jour' && day !== dayOf() && days.has(day)) fs.rmSync(this.#file('profiles', id, 'versions', old), { force: true });
        if (kind === 'jour') days.add(day);
      }
      names.forEach((old, i) => { if (i >= MAX_VERSIONS || (i >= 10 && now - Number(VERSION_NAME.exec(old)[1]) > VERSIONS_MS)) fs.rmSync(this.#file('profiles', id, 'versions', old), { force: true }); });
      return name.slice(0, -5);
    } catch (error) { console.error(`Version des réglages non gardée : ${error.message}`); return null; }
  }
  /** Versions gardées, la plus récente d'abord : { id, at, why, sections, pages, config }. */
  versions(id) {
    return this.#versionNames(id).map((name) => {
      const [, at, why] = VERSION_NAME.exec(name);
      try { const config = JSON.parse(fs.readFileSync(this.#file('profiles', id, 'versions', name), 'utf8')); return Array.isArray(config?.sections) ? { id: name.slice(0, -5), at: Number(at), why, sections: config.sections.length, pages: config.pages?.length ?? 1, config } : null; } catch { return null; }
    }).filter(Boolean);
  }

  /** L'état de lecture d'un profil a changé : il sera écrit d'ici une seconde, en une fois. */
  touchRead(id) {
    if (!this.profile(id).read.dirty || this.#readTimer) return;
    this.#readTimer = setTimeout(() => { this.#readTimer = null; this.#flushReads(); }, 1000);
    this.#readTimer.unref();
  }
  #flushReads() {
    for (const [id, profile] of this.#profiles) {
      if (!profile.read.dirty) continue;
      profile.read.prune();
      try { writeJSON(this.#file('profiles', id, 'read-state.json'), profile.read); profile.read.dirty = false; }
      catch (error) { console.error(`État de lecture non enregistré : ${error.message}`); }
    }
  }

  /** Garde un article « à lire plus tard » (en tête de liste), ou le retire. La liste est bornée à mille articles. */
  keepArticle(id, article) {
    const text = (value, max) => String(value ?? '').slice(0, max);
    if (!article || typeof article.id !== 'string' || !/^https?:\/\//i.test(String(article.link))) throw new UserError('Article invalide');
    const entry = { id: text(article.id, 1000), title: text(article.title, 300), link: text(article.link, 2000), source: text(article.source, 100),
      image: /^https?:\/\//i.test(String(article.image)) ? text(article.image, 2000) : '', date: Number(article.date) || null, savedAt: Date.now() };
    const before = this.profile(id).saved.find((a) => a.id === entry.id), labels = tidyLabels(article.labels ?? before?.labels);
    if (labels.length) entry.labels = labels;
    const profile = this.profile(id), others = profile.saved.filter((a) => a.id !== entry.id && !(a.link === entry.link && a.title === entry.title));
    // Pleine, la liste le dit : le plus ancien article n'en sort pas à l'insu de la personne.
    if (others.length >= MAX_SAVED) throw new UserError('La liste « À lire plus tard » est pleine ({0} articles) : retirez-en avant d’en garder d’autres', MAX_SAVED);
    profile.saved = [entry, ...others];
    this.#writeSaved(id);
    return profile.saved;
  }
  /** Étiquettes d'un article gardé. */
  labelArticle(id, articleID, labels) {
    const profile = this.profile(id), list = tidyLabels(labels);
    profile.saved = profile.saved.map((a) => { if (a.id !== articleID) return a; const { labels: gone, ...rest } = a; return list.length ? { ...rest, labels: list } : rest; });
    this.#writeSaved(id);
    return profile.saved;
  }
  dropArticles(id, articleIDs) {
    const profile = this.profile(id), drop = new Set(articleIDs), gone = articleIDs === null ? profile.saved : profile.saved.filter((a) => drop.has(a.id));
    profile.saved = articleIDs === null ? [] : profile.saved.filter((a) => !drop.has(a.id));
    this.#writeSaved(id);
    for (const a of gone) fs.rmSync(this.#textFile(id, a.id), { force: true });
    return profile.saved;
  }
  // Le texte des articles gardés : ils se lisent encore une fois retirés du site, et sans connexion. Hors de la sauvegarde complète
  // (il se redemande).
  #textFile(id, articleID) { return this.#file('profiles', id, 'texts', `${sha256(articleID).slice(0, 24)}.json`); }
  savedText(id, articleID) { try { return readJSON(this.#textFile(id, articleID)); } catch { return null; } }
  keepText(id, articleID, page) {
    if (!this.profile(id).saved.some((a) => a.id === articleID)) return;   // retiré entre-temps
    let blocks = page.blocks, size = JSON.stringify(blocks).length;
    while (size > MAX_SAVED_TEXT && blocks.length > 1) { blocks = blocks.slice(0, Math.floor(blocks.length * 0.8)); size = JSON.stringify(blocks).length; }
    writeJSON(this.#textFile(id, articleID), { ...page, blocks, keptAt: Date.now() });
  }
  // --- Historique de lecture : les articles ouverts, les plus récents d'abord ---
  noteHistory(id, article, now = Date.now()) {
    const text = (value, max) => String(value ?? '').slice(0, max);
    if (!article || typeof article.id !== 'string' || !/^https?:\/\//i.test(String(article.link))) throw new UserError('Article invalide');
    const profile = this.profile(id), entry = { id: text(article.id, 200), title: text(article.title, 300), link: text(article.link, 2000), source: text(article.source, 100), date: Number(article.date) || null, at: now };
    return this.#keepHistory(id, [entry, ...profile.history.filter((a) => a.id !== entry.id && a.link !== entry.link && now - a.at < HISTORY_MS)].sort((a, b) => b.at - a.at).slice(0, MAX_HISTORY));
  }
  /** Retire des articles de l'historique (tous si `ids` est nul). */
  dropHistory(id, ids) {
    const drop = new Set(ids);
    return this.#keepHistory(id, ids === null ? [] : this.profile(id).history.filter((a) => !drop.has(a.id)));
  }
  #keepHistory(id, list) {
    this.profile(id).history = list;
    writeJSON(this.#file('profiles', id, 'history.json'), list);
    return list;
  }
  #writeSaved(id) { writeJSON(this.#file('profiles', id, 'saved.json'), this.profile(id).saved); }

  // --- Compte Google relié (abonnements YouTube) ---
  // Seul le jeton durable est gardé, dans un fichier lisible par le serveur uniquement. Il ne quitte jamais
  // le serveur et n'entre pas dans la sauvegarde complète : après une restauration, on reconnecte son compte.
  #googleFile(id) { return this.#file('profiles', id, 'google.json'); }
  googleToken(id) { return readJSON(this.#googleFile(id))?.refreshToken ?? null; }
  setGoogleToken(id, refreshToken) {
    if (refreshToken) writeJSON(this.#googleFile(id), { refreshToken, connectedAt: Date.now() });
    else fs.rmSync(this.#googleFile(id), { force: true });
  }

  // --- Notifications : appareils abonnés ---
  // Chaque abonnement est lié à la session de l'appareil : une fois celle-ci fermée (déconnexion, mot de passe
  // changé), l'appareil ne reçoit plus rien et son abonnement est oublié.

  #pushFile(id) { return this.#file('profiles', id, 'push.json'); }
  /** Abonnements encore valides d'un profil. */
  pushSubscriptions(id) {
    const all = readJSON(this.#pushFile(id), { fallback: [] });
    const alive = all.filter((s) => this.#sessions.has(s.session));
    if (alive.length !== all.length) writeJSON(this.#pushFile(id), alive);
    return alive;
  }
  addPush(id, token, subscription, lang) {
    const all = this.pushSubscriptions(id), list = all.filter((s) => s.endpoint !== subscription.endpoint), mute = all.find((s) => s.endpoint === subscription.endpoint)?.mute;
    list.push({ ...subscription, session: sha256(token), lang: lang === 'en' ? 'en' : 'fr', createdAt: Date.now(), ...(mute?.length ? { mute } : {}) });
    writeJSON(this.#pushFile(id), list.slice(-20));
  }
  /** Sortes de notifications qu'un appareil refuse ; `mute` les change. Null si cet appareil n'est pas abonné. */
  mutePush(id, endpoint, mute) {
    const list = this.pushSubscriptions(id), mine = list.find((s) => s.endpoint === endpoint);
    if (!mine) return null;
    if (Array.isArray(mute)) {
      mine.mute = NOTICE_KINDS.map(([kind]) => kind).filter((kind) => mute.includes(kind));
      if (!mine.mute.length) delete mine.mute;
      writeJSON(this.#pushFile(id), list);
    }
    return mine.mute ?? [];
  }
  /** Oublie un abonnement. `expired` : le service de notifications l'a déclaré périmé ; on s'en souvient pour ne pas le reprendre. */
  removePush(id, endpoint, expired = false) {
    writeJSON(this.#pushFile(id), this.pushSubscriptions(id).filter((s) => s.endpoint !== endpoint));
    if (expired) writeJSON(this.#file('profiles', id, 'push-expired.json'), [...new Set([...this.#expiredPush(id), sha256(endpoint)])].slice(-50));
  }
  #expiredPush(id) { return readJSON(this.#file('profiles', id, 'push-expired.json'), { fallback: [] }); }
  /** Cet abonnement a-t-il été déclaré périmé ? Le navigateur doit alors en créer un nouveau. */
  pushExpired(id, endpoint) { return this.#expiredPush(id).includes(sha256(endpoint)); }
  /** Profils qui ont au moins un appareil abonné, avec la langue de leurs notifications. */
  pushProfiles() {
    return this.#users.filter((u) => fs.existsSync(this.#pushFile(u.id))).map((u) => {
      const subscriptions = this.pushSubscriptions(u.id), config = this.profile(u.id).config;
      const lang = ['fr', 'en'].includes(config.general.language) ? config.general.language : subscriptions.at(-1)?.lang ?? 'fr';
      return { id: u.id, config, lang, subscriptions };
    }).filter((p) => p.subscriptions.length);
  }

  /**
   * Remplace les réglages d'un profil par une copie de ceux d'un autre (clés comprises ; l'état de lecture n'est pas
   * copié). Reste propre à chacun : le prénom, l'adresse de la liseuse, et le résumé par courriel avec son adresse et sa clé — une copie ne doit
   * ni écrire à quelqu'un d'autre, ni dépenser à sa place. `fresh` : le profil vient d'être créé.
   */
  copyProfile(fromID, toID, fresh = false) {
    if (!this.user(fromID) || !this.user(toID)) throw new UserError('Profil introuvable');
    if (fromID === toID) throw new UserError('Choisissez un autre profil à copier');
    const copy = structuredClone(this.profile(fromID).config), own = fresh ? null : this.profile(toID).config;
    copy.digest = { ...copy.digest, enabled: false, emailTo: '', anthropicKey: '',
      ...(own ? { enabled: own.digest.enabled, emailTo: own.digest.emailTo, anthropicKey: own.digest.anthropicKey, time: own.digest.time } : {}) };
    copy.general.displayName = own ? own.general.displayName : this.user(toID).name;
    // L'adresse de la liseuse aussi : les livres d'une personne ne partent pas vers la liseuse d'une autre.
    copy.general.readerEmail = own ? own.general.readerEmail ?? '' : '';
    // Les chaînes synchronisées suivent un compte Google, que la copie n'a pas : elle garde la liste, tenue à la main.
    if (!this.googleToken(toID)) for (const s of copy.sections) s.feed.youtubeSync = false;
    // Ce qu'une personne a écrit dans ses notes est à elle : la copie reprend la carte, vide.
    for (const s of copy.sections) { ownPages(closeAccounts(s)); if (s.notes) s.notes = { ...s.notes, text: '', items: [] }; }
    if (!fresh) this.keepVersion(toID, 'copie');
    return this.saveConfig(toID, normalize(copy));
  }

  /** Dépose une copie d'une section (clés comprises, sauf celles d'une boîte de courriel ou d'un compte CalDAV) dans le profil d'un autre, à la suite de ses sections. */
  addSection(toID, section) {
    if (!this.user(toID)) throw new UserError('Profil introuvable');
    const config = structuredClone(this.profile(toID).config);
    // Nouvel identifiant, placement automatique : la copie vit ensuite sa vie dans le profil qui la reçoit.
    const copy = ownPages(closeAccounts({ ...structuredClone(section), id: uuid(), enabled: true, column: -1, page: config.pages[0]?.id ?? '' }));
    config.sections.push(copy);
    this.saveConfig(toID, normalize(config));
    return copy.id;
  }

  // --- Sauvegarde complète ---

  /** Tout ce qu'il faut pour reconstruire l'installation : comptes, réglages de chaque profil (clés comprises), clés partagées. */
  exportAll() {
    return { format: 'lookout-backup', formatVersion: 1, createdAt: new Date().toISOString(),
      users: structuredClone(this.#users), sharedKeys: { ...this.#shared }, server: { ...this.server },
      profiles: Object.fromEntries(this.#users.map((u) => { const p = this.profile(u.id); return [u.id, { config: p.config, read: p.read.toJSON(), saved: p.saved, history: p.history }]; })) };
  }

  /**
   * Remplace toute l'installation par le contenu d'une sauvegarde. Tout est vérifié avant de toucher au disque,
   * et les données en place sont mises de côté (data/avant-restauration-<date>/) plutôt que supprimées.
   * Toutes les sessions sont fermées : chacun se reconnecte avec le mot de passe qu'il avait dans la sauvegarde.
   */
  restoreAll(backup) {
    const invalid = () => new UserError("Ce fichier n'est pas une sauvegarde Lookout valide");
    if (backup?.format !== 'lookout-backup' || !Array.isArray(backup.users) || !backup.users.length) throw invalid();
    const users = [], profiles = new Map(), names = new Set();
    for (const u of backup.users) {
      // L'identifiant sert de nom de dossier : rien d'autre que des lettres, des chiffres et des tirets.
      if (typeof u?.id !== 'string' || !/^[A-Za-z0-9-]{1,64}$/.test(u.id) || profiles.has(u.id)) throw invalid();
      const name = String(u.name ?? '').trim();
      if (!name || name.length > 32 || names.has(name.toLowerCase()) || !ROLES.includes(u.role) || !/^scrypt:[0-9a-f]+:[0-9a-f]+$/.test(String(u.password))) throw invalid();
      names.add(name.toLowerCase());
      const user = { id: u.id, name, role: u.role, password: u.password, createdAt: Number(u.createdAt) || Date.now() };
      if (u.mustChangePassword) user.mustChangePassword = true;
      const passkeys = (Array.isArray(u.passkeys) ? u.passkeys : []).filter((k) => typeof k?.id === 'string' && typeof k.rpId === 'string' && k.publicKey && typeof k.publicKey === 'object' && Number.isFinite(k.counter)).slice(0, 20);
      if (passkeys.length) user.passkeys = passkeys;
      if (/^[0-9a-f]{64}$/.test(u.keepKey?.hash ?? '')) user.keepKey = { hash: u.keepKey.hash, createdAt: Number(u.keepKey.createdAt) || Date.now(), lastUsedAt: Number(u.keepKey.lastUsedAt) || null };
      if (/^[0-9a-f]{64}$/.test(u.mcpKey?.hash ?? '')) user.mcpKey = { hash: u.mcpKey.hash, createdAt: Number(u.mcpKey.createdAt) || Date.now(), lastUsedAt: Number(u.mcpKey.lastUsedAt) || null };
      if (/^[0-9a-f]{64}$/.test(u.widgetKey?.hash ?? '')) user.widgetKey = { hash: u.widgetKey.hash, createdAt: Number(u.widgetKey.createdAt) || Date.now(), lastUsedAt: Number(u.widgetKey.lastUsedAt) || null };
      users.push(user);
      const saved = backup.profiles?.[u.id];
      let config;
      try { config = normalize(saved?.config ?? defaultConfig()); } catch { throw invalid(); }
      profiles.set(u.id, { config, read: new ReadState(saved?.read ?? []).toJSON(),   // liste d'identifiants (anciennes sauvegardes) ou état complet
        saved: (Array.isArray(saved?.saved) ? saved.saved : []).filter((a) => a && typeof a.id === 'string' && /^https?:\/\//i.test(String(a.link))).slice(0, MAX_SAVED),
        history: (Array.isArray(saved?.history) ? saved.history : []).filter((a) => a && typeof a.id === 'string' && Number.isFinite(a.at) && /^https?:\/\//i.test(String(a.link))).slice(0, MAX_HISTORY) });
    }
    if (!users.some((u) => u.role === 'admin')) throw invalid();
    const shared = Object.fromEntries(SHARED_KEYS.map((k) => [k, backup.sharedKeys?.[k]]).filter(([, v]) => typeof v === 'string' && v.trim() && v.length <= 300));
    const policy = backup.sharedKeys?.policy;

    this.flush();
    this.#flushSessions(true);
    const aside = this.#file(`avant-restauration-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    for (const name of ['users.json', 'sessions.json', 'shared-keys.json', 'server.json', 'profiles']) {
      if (!fs.existsSync(this.#file(name))) continue;
      fs.mkdirSync(aside, { recursive: true });
      fs.renameSync(this.#file(name), path.join(aside, name));
    }
    this.#users = users;
    this.#shared = shared;
    this.#server = null;
    if (backup.server && typeof backup.server === 'object') { try { this.setServer(backup.server); } catch { /* adresse invalide : les réglages de départ */ } }
    if (policy && typeof policy === 'object') this.setSharedPolicy(policy);   // ne garde que les profils qui existent
    this.#sessions.clear();
    this.#profiles.clear();
    for (const [id, p] of profiles) {
      writeJSON(this.#file('profiles', id, 'config.json'), p.config, { pretty: true, durable: true });
      writeJSON(this.#file('profiles', id, 'read-state.json'), p.read);
      writeJSON(this.#file('profiles', id, 'saved.json'), p.saved, { pretty: true });
      writeJSON(this.#file('profiles', id, 'history.json'), p.history);
    }
    writeJSON(this.#file('shared-keys.json'), shared, { pretty: true, durable: true });
    this.#saveUsers();
    this.#flushSessions(true);
    return { users: users.length };
  }

  /**
   * Installation d'avant les comptes : ses fichiers (data/config.json, data/read.json) deviennent ceux du
   * premier compte. Ils sont copiés tels quels, clés comprises, puis mis de côté dans data/avant-les-comptes/
   * plutôt que supprimés : rien n'est perdu, même si la création du compte tournait mal.
   */
  #adoptLegacyData(id) {
    for (const name of ['config.json', 'read.json']) {
      const legacy = this.#file(name);
      if (!fs.existsSync(legacy)) continue;
      fs.mkdirSync(this.#file('profiles', id), { recursive: true });
      fs.copyFileSync(legacy, this.#file('profiles', id, name));
      fs.mkdirSync(this.#file('avant-les-comptes'), { recursive: true });
      fs.renameSync(legacy, this.#file('avant-les-comptes', name));
    }
  }
}
