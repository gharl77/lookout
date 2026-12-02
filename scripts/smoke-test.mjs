#!/usr/bin/env node
// Test de fumée d'une installation neuve de Lookout. Sans dépendance ni accès à Internet.
// Usage : node scripts/smoke-test.mjs http://127.0.0.1:8080
const base = (process.argv[2] ?? 'http://127.0.0.1:8080').replace(/\/+$/, '');
let failures = 0;

async function check(name, run) {
  try {
    await run();
    console.log(`  ok    ${name}`);
  } catch (error) {
    failures++;
    console.log(`  ÉCHEC ${name} — ${error.message}`);
  }
}
const expect = (condition, message) => { if (!condition) throw new Error(message); };
// Session courante : le témoin déposé à la connexion est renvoyé à chaque requête, comme le ferait un navigateur.
let cookie = '';
const request = (path, options = {}, session = cookie) => fetch(base + path, { signal: AbortSignal.timeout(10000), ...options,
  headers: { 'X-Requested-With': 'lookout', ...(session ? { Cookie: session } : {}), ...(options.headers ?? {}) } });
const sessionFrom = (response) => (response.headers.get('set-cookie') ?? '').split(';')[0];
const json = (body) => ({ headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });

console.log(`Lookout — test de fumée sur ${base}`);

await check('le serveur répond', async () => expect((await request('/healthz')).status === 200, 'healthz ne répond pas 200'));
await check("la page d'accueil et ses fichiers sont servis", async () => {
  for (const path of ['/', '/app.js', '/app.css', '/i18n.js', '/logo.svg', '/lookout-180.png', '/lookout-512.png', '/manifest.webmanifest']) {
    expect((await request(path)).status === 200, `${path} introuvable`);
  }
});
await check("la page pointe vers des fichiers à l'adresse versionnée, conservables indéfiniment", async () => {
  const page = await request('/');
  const html = await page.text(), about = await (await request('/api/about')).json();
  expect(page.headers.get('cache-control') === 'no-store', 'la page HTML ne doit jamais être mise en cache');
  expect(html.includes(`v/${about.build}/app.js`) && html.includes(`v/${about.build}/app.css`) && !html.includes('{{v}}'), 'adresses versionnées absentes de la page');
  for (const file of ['app.js', 'cards.js', 'settings.js', 'ui.js', 'shared.js', 'i18n.js', 'icons.js', 'app.css', 'logo.svg']) {
    const response = await request(`/v/${about.build}/${file}`);
    expect(response.status === 200, `/v/${about.build}/${file} introuvable`);
    expect(/immutable/.test(response.headers.get('cache-control') ?? ''), `${file} : en-tête de cache inattendu`);
  }
  // Une ancienne adresse reste servie (page ouverte avant la mise à jour), mais sans conservation.
  const old = await request('/v/000000000000/app.js');
  expect(old.status === 200 && old.headers.get('cache-control') === 'no-cache', "une ancienne adresse doit être revalidée");
});
await check('la version est annoncée', async () => {
  const about = await (await request('/api/about')).json();
  expect(about.name === 'Lookout' && /^\d+\.\d+\.\d+/.test(about.version), `réponse inattendue : ${JSON.stringify(about)}`);
  expect(/^[0-9a-f]{12}$/.test(about.build ?? ''), "empreinte de l'interface absente");
});
await check('les fichiers sont revalidés par ETag (pas de vieille version en cache)', async () => {
  const first = await request('/app.js');
  const etag = first.headers.get('etag');
  expect(etag && first.headers.get('cache-control') === 'no-cache', 'ETag ou Cache-Control manquant');
  expect((await request('/app.js', { headers: { 'If-None-Match': etag } })).status === 304, 'pas de réponse 304 pour un fichier inchangé');
  expect((await request('/app.js', { headers: { 'If-None-Match': '"autre"' } })).status === 200, 'un fichier modifié doit être renvoyé');
});

// --- Comptes : une installation neuve n'a aucun compte, et rien n'est accessible sans connexion ---
const ADMIN = { name: 'Admin de test', password: 'motdepasse-de-test' };
await check("installation neuve : aucun compte, création de l'administrateur proposée", async () => {
  const state = await (await request('/api/auth/state')).json();
  expect(state.setup === true && state.user === null, `état inattendu : ${JSON.stringify(state)}`);
});
await check('sans connexion, les réglages et les données sont refusés', async () => {
  for (const path of ['/api/config', '/api/read', '/api/users', '/api/section/x']) {
    expect((await request(path)).status === 401, `${path} accessible sans connexion`);
  }
});
await check("une requête venue d'un autre site est refusée", async () => {
  const response = await fetch(`${base}/api/auth/setup`, { method: 'POST', ...json(ADMIN) });   // sans l'en-tête de l'interface
  expect(response.status === 403, `statut ${response.status}`);
});
await check("création de l'administrateur : session durable, témoin invisible pour les scripts", async () => {
  expect((await request('/api/auth/setup', { method: 'POST', ...json({ name: 'x', password: 'court' }) })).status === 400, 'mot de passe trop court accepté');
  const response = await request('/api/auth/setup', { method: 'POST', ...json(ADMIN) });
  const header = response.headers.get('set-cookie') ?? '';
  expect(response.status === 200 && /HttpOnly/i.test(header) && /SameSite=Lax/i.test(header), `témoin de session incorrect : ${header}`);
  expect(Number(/Max-Age=(\d+)/.exec(header)?.[1]) > 300 * 24 * 3600, 'la session ne dure pas assez longtemps');
  cookie = sessionFrom(response);
  const state = await (await request('/api/auth/state')).json();
  expect(state.user?.role === 'admin' && state.setup === false, 'le premier compte doit être administrateur');
  expect((await request('/api/auth/setup', { method: 'POST', ...json({ name: 'autre', password: 'motdepasse2' }) })).status === 403, 'un second administrateur a pu se créer sans connexion');
});

let config;
await check('une configuration de départ valide est créée', async () => {
  config = await (await request('/api/config')).json();
  expect(Array.isArray(config.sections) && config.sections.length > 0, 'aucune section par défaut');
  expect(config.sections.every((s) => s.id && s.kind && s.title), 'section incomplète');
  expect(Array.isArray(config.pages) && config.pages.length === 1 && config.sections.every((s) => s.page === config.pages[0].id), 'pages par défaut incorrectes');
  expect(config.general.refreshMinutes === 30, `intervalle par défaut inattendu : ${config.general.refreshMinutes}`);
  expect(config.sections.every((s) => [0, 5, 10, 15, 30, 60, 120].includes(s.refreshMinutes)), 'intervalle de section invalide');
});
await check('la configuration de départ ne contient ni nom ni clé', async () => {
  expect(config.general.displayName === '', 'un prénom est préenregistré');
  for (const s of config.sections) {
    expect(s.sports.apiSportsKey === '' && s.commute.tomtomKey === '' && s.commute.hassToken === '' && s.commute.hassURL === '',
      `une clé ou une adresse privée est préenregistrée dans « ${s.title} »`);
    expect(s.api.headers === '', `des en-têtes sont préenregistrés dans « ${s.title} »`);
    expect(s.sports.leagues.every((l) => l.teams.length === 0), `des équipes sont présélectionnées dans « ${s.title} »`);
  }
});
await check("la configuration s'enregistre (dossier de données accessible en écriture)", async () => {
  const response = await request('/api/config?replace=1', { method: 'PUT', ...json(config) });
  expect(response.status === 200, `PUT /api/config → ${response.status}`);
  expect((await request('/api/read', { method: 'POST', ...json({ add: ['smoke'], remove: ['smoke'] }) })).status === 200, 'POST /api/read refusé');
});

// Une clé enregistrée ne doit jamais revenir vers le navigateur, ni dans la configuration ni ailleurs.
await check('les clés enregistrées ne sont jamais renvoyées au navigateur', async () => {
  const secret = 'SECRET-DE-TEST-1234567890';
  const withKeys = structuredClone(config);
  const s = withKeys.sections[0];
  Object.assign(s.sports, { apiSportsKey: secret });
  Object.assign(s.commute, { tomtomKey: secret, hassToken: secret });
  Object.assign(s.hass, { url: 'http://127.0.0.1:9', token: secret });
  s.api.headers = `Authorization: Bearer ${secret}\nAccept: application/json`;
  const saved = await request('/api/config?replace=1', { method: 'PUT', ...json(withKeys) });
  expect(!(await saved.text()).includes(secret), 'la réponse à l\'enregistrement contient la clé');
  const body = await (await request('/api/config')).text();
  expect(!body.includes(secret), 'GET /api/config contient la clé');
  const masked = JSON.parse(body).sections[0];
  expect(masked.sports.apiSportsKey && masked.commute.tomtomKey && masked.commute.hassToken && masked.hass.token, 'le masque est absent : la clé semble perdue');
  expect(masked.api.headers.includes('Authorization:') && masked.api.headers.includes('Accept:'), 'les noms des en-têtes ont disparu');
  // Remet la configuration de départ (champs vidés explicitement).
  expect((await request('/api/config?replace=1', { method: 'PUT', ...json(config) })).status === 200, 'remise en état refusée');
  expect(!(await (await request('/api/config')).text()).includes('••'), 'un masque subsiste après avoir vidé les champs');
});

// Deux appareils ouverts en même temps : le second à enregistrer n'efface pas ce que le premier vient de faire.
await check('deux appareils : un enregistrement parti d\'une version périmée est refusé, et la version en place renvoyée', async () => {
  const phone = await (await request('/api/config')).json(), mac = structuredClone(phone);
  expect(typeof phone.revision === 'string' && phone.revision.length > 8, 'empreinte de version absente');
  // Le Mac n'envoie que la section changée, et l'ordre de toutes.
  mac.sections[0].title = 'Changé sur le Mac';
  const part = { general: mac.general, pages: mac.pages, digest: mac.digest, revision: mac.revision, order: mac.sections.map((s) => s.id), sections: [mac.sections[0]] };
  const done = await (await request('/api/config', { method: 'PUT', ...json(part) })).json();
  expect(done.sections.length === phone.sections.length && done.sections[0].title === 'Changé sur le Mac' && done.revision !== phone.revision, 'enregistrement partiel infidèle');
  phone.general.appearance = 'dark';
  const refused = await request('/api/config', { method: 'PUT', ...json(phone) });
  expect(refused.status === 409, `une version périmée a été acceptée (${refused.status})`);
  const { config: current } = await refused.json();
  expect(current.sections[0].title === 'Changé sur le Mac' && current.revision === done.revision, 'la version en place n\'est pas renvoyée');
  expect((await request('/api/config', { method: 'PUT', ...json({ ...phone, revision: undefined }) })).status === 409, 'un enregistrement sans version a été accepté');
  // Une page fermée avant la réponse demande, en se rouvrant, lesquels de ses envois sont arrivés.
  const numbered = await (await request('/api/config', { method: 'PUT', ...json({ ...part, revision: done.revision, ticket: 'envoi-1' }) })).json();
  expect(!('ticket' in numbered) && JSON.stringify((await (await request('/api/config?tickets=envoi-1,envoi-2')).json()).received) === '["envoi-1"]', 'un envoi reçu n\'est pas reconnu');
  expect(!('received' in await (await request('/api/config?tickets=envoi-2')).json()), 'un envoi jamais reçu est reconnu');
  // Synchronisation : rien de neuf, puis les réglages et les articles lus changés ailleurs.
  const idle = await (await request(`/api/sync?config=${numbered.revision}&read=&saved=`)).json();
  expect(!idle.config && idle.changes === null && Array.isArray(idle.saved), `synchronisation inattendue : ${JSON.stringify(idle).slice(0, 200)}`);
  expect((await (await request(`/api/sync?config=ancienne&read=${idle.read}&saved=${idle.savedStamp}`)).json()).config?.revision === numbered.revision, 'les réglages changés ailleurs ne sont pas renvoyés');
  await request('/api/read', { method: 'POST', ...json({ add: ['a', 'b'], remove: ['a'] }) });
  const after = await (await request(`/api/sync?config=${numbered.revision}&read=${idle.read}&saved=${idle.savedStamp}`)).json();
  expect(JSON.stringify(after.changes) === JSON.stringify([['a', 1], ['b', 1], ['a', 0]]) && !after.saved && !after.config, `changements inattendus : ${JSON.stringify(after.changes)}`);
  expect((await request('/api/config?replace=1', { method: 'PUT', ...json(config) })).status === 200, 'remise en état refusée');
});

// --- Profils : chacun ses réglages, seul l'administrateur les gère ---
await check('profils : copie des réglages, indépendance, droits et mots de passe', async () => {
  const me = (await (await request('/api/auth/state')).json()).user;
  const marked = structuredClone(config);
  marked.sections[0].title = 'Marque du profil admin';
  await request('/api/config?replace=1', { method: 'PUT', ...json(marked) });

  const created = await request('/api/users', { method: 'POST', ...json({ name: 'Invitée', password: 'invitee-123', copyFrom: me.id }) });
  expect(created.status === 200, `création refusée (${created.status})`);
  const guest = await created.json();
  expect(guest.role === 'user', 'un nouveau profil doit être un simple utilisateur');
  expect((await request('/api/users', { method: 'POST', ...json({ name: 'invitée', password: 'autre-12345' }) })).status === 400, 'deux profils portent le même nom');

  expect((await request('/api/auth/login', { method: 'POST', ...json({ name: 'Invitée', password: 'mauvais' }) }, '')).status === 401, 'mauvais mot de passe accepté');
  const login = await request('/api/auth/login', { method: 'POST', ...json({ name: 'Invitée', password: 'invitee-123' }) }, '');
  expect(login.status === 200, 'connexion du nouveau profil refusée');
  const guestCookie = sessionFrom(login);

  // Mot de passe provisoire : le profil doit choisir le sien avant d'accéder à quoi que ce soit.
  expect((await login.json()).user.mustChangePassword === true, 'le mot de passe donné par un administrateur doit être provisoire');
  expect((await request('/api/config', {}, guestCookie)).status === 403, 'accès accordé avant le choix du mot de passe');
  expect((await request('/api/auth/password', { method: 'POST', ...json({ next: 'invitee-123' }) }, guestCookie)).status === 400, 'le mot de passe provisoire a été repris tel quel');
  expect((await request('/api/auth/password', { method: 'POST', ...json({ next: 'invitee-456' }) }, guestCookie)).status === 200, 'choix du mot de passe refusé');
  expect((await (await request('/api/auth/state', {}, guestCookie)).json()).user.mustChangePassword === false, 'le mot de passe est encore marqué provisoire');
  expect((await request('/api/auth/password', { method: 'POST', ...json({ next: 'invitee-789' }) }, guestCookie)).status === 400, 'mot de passe changé sans donner le mot de passe actuel');

  // Clés d'API partagées : seul un administrateur les définit, et personne ne peut les relire.
  expect((await request('/api/shared-keys', { method: 'PUT', ...json({ tomtomKey: 'cle-partagee-secrete' }) }, guestCookie)).status === 403, 'un simple utilisateur a défini une clé partagée');
  const sharedSet = await request('/api/shared-keys', { method: 'PUT', ...json({ tomtomKey: 'cle-partagee-secrete' }) });
  expect(sharedSet.status === 200 && !(await sharedSet.text()).includes('cle-partagee-secrete'), 'la clé partagée est renvoyée en clair');
  const sharedSeen = await (await request('/api/shared-keys', {}, guestCookie)).text();
  expect(sharedSeen.includes('"tomtomKey":true') && sharedSeen.includes('"apiSportsKey":false') && !sharedSeen.includes('secrete'), `clés partagées inattendues : ${sharedSeen}`);
  expect((await (await request('/api/shared-keys', { method: 'PUT', ...json({ tomtomKey: '••••••••' }) })).json()).tomtomKey === true, 'le masque a effacé la clé partagée');
  expect((await (await request('/api/shared-keys', { method: 'PUT', ...json({ tomtomKey: '' }) })).json()).tomtomKey === false, 'la clé partagée ne se retire pas');
  // La clé Anthropic, facturée à l'usage, n'est offerte qu'aux profils que l'administrateur autorise.
  await request('/api/shared-keys', { method: 'PUT', ...json({ anthropicKey: 'cle-anthropic-de-test' }) });
  expect((await (await request('/api/shared-keys', {}, guestCookie)).json()).anthropicKey === false, 'la clé Anthropic partagée est offerte à un profil non autorisé');
  expect((await (await request('/api/shared-keys')).json()).anthropicKey === true, "l'administrateur n'a pas droit à sa propre clé partagée");
  const allowed = await (await request('/api/shared-keys', { method: 'PUT', ...json({ policy: { anthropicUsers: [guest.id, 'inconnu'], anthropicMaxModel: 'claude-haiku-5-5' } }) })).json();
  expect(allowed.policy.anthropicUsers.length === 1 && allowed.policy.anthropicMaxModel === 'claude-haiku-5-5', `politique inattendue : ${JSON.stringify(allowed.policy)}`);
  const guestKeys = await (await request('/api/shared-keys', {}, guestCookie)).json();
  expect(guestKeys.anthropicKey === true && guestKeys.policy === undefined, 'le profil autorisé ne voit pas la clé, ou voit la politique');
  await request('/api/shared-keys', { method: 'PUT', ...json({ anthropicKey: '', policy: { anthropicUsers: [] } }) });

  const copy = await (await request('/api/config', {}, guestCookie)).json();
  expect(copy.sections[0].title === 'Marque du profil admin', 'les réglages ne sont pas une copie du profil choisi');
  copy.sections[0].title = 'Modifié par le profil invité';
  await request('/api/config?replace=1', { method: 'PUT', ...json(copy) }, guestCookie);
  expect((await (await request('/api/config')).json()).sections[0].title === 'Marque du profil admin', "un profil a modifié les réglages d'un autre");

  // Consultation en lecture seule : un administrateur lit le tableau de bord d'un autre profil, sans rien pouvoir y changer.
  const as = (id) => ({ headers: { 'X-View-As': id } });
  const viewed = await request('/api/config', as(guest.id));
  expect(viewed.status === 200 && (await viewed.json()).sections[0].title === 'Modifié par le profil invité', "l'administrateur ne lit pas les réglages du profil consulté");
  expect((await request('/api/read', as(guest.id))).status === 200, "l'état de lecture du profil consulté est refusé");
  const forbidden = { headers: { 'Content-Type': 'application/json', 'X-View-As': guest.id } };
  expect((await request('/api/config', { method: 'PUT', ...forbidden, body: JSON.stringify(copy) })).status === 403, "des réglages ont été enregistrés au nom d'un autre profil");
  expect((await request('/api/read', { method: 'POST', ...forbidden, body: '{"add":["x"]}' })).status === 403, "un article a été marqué lu au nom d'un autre profil");
  expect((await request('/api/config/reset', { method: 'POST', ...forbidden, body: '{}' })).status === 403, "les réglages d'un autre profil ont été réinitialisés");
  expect((await request('/api/users', as(guest.id))).status === 403, 'la consultation ouvre autre chose que la lecture du tableau de bord');
  expect((await request('/api/config', as(me.id), guestCookie)).status === 403, "un simple utilisateur consulte le profil d'un autre");
  expect((await request('/api/config', as('inconnu'))).status === 400, 'un profil inexistant est consultable');
  expect((await (await request('/api/config', {}, guestCookie)).json()).sections[0].title === 'Modifié par le profil invité', 'la consultation a modifié le profil consulté');

  // Envoi d'une section : la copie arrive chez l'autre profil, et une page ouverte avant l'envoi ne l'efface pas.
  const stale = await (await request('/api/config', {}, guestCookie)).json();   // ce que connaît la page de l'invitée
  const firstID = (await (await request('/api/config')).json()).sections[0].id;
  expect((await request(`/api/section/${firstID}/send`, { method: 'POST', ...json({ to: [me.id] }) }, guestCookie)).status === 403, 'un simple utilisateur a envoyé une section');
  expect((await request(`/api/section/${firstID}/send`, { method: 'POST', ...json({ to: [] }) })).status === 400, 'envoi sans destinataire accepté');
  expect((await request(`/api/section/${firstID}/send`, { method: 'POST', ...json({ to: [guest.id] }) })).status === 200, 'envoi de section refusé');
  const refused = await request('/api/config', { method: 'PUT', ...json(stale) }, guestCookie);
  expect(refused.status === 409 && (await refused.json()).config.sections.length === stale.sections.length + 1, "la section reçue a été effacée par une page ouverte avant l'envoi");
  const received = await (await request('/api/config', {}, guestCookie)).json();
  expect(received.sections.at(-1).title === 'Marque du profil admin' && received.sections.at(-1).id !== firstID, 'la section reçue est inattendue');
  received.sections.pop();   // une fois la page rechargée, l'invitée peut la supprimer pour de bon
  expect((await (await request('/api/config', { method: 'PUT', ...json(received) }, guestCookie)).json()).sections.length === stale.sections.length, 'la section reçue ne se supprime pas');

  // L'adresse que portent les courriels de tous vient d'un administrateur, pas de ce qu'annonce un autre profil.
  const announced = (host, who) => request('/api/config', { headers: { 'X-Forwarded-Proto': 'https', 'X-Forwarded-Host': host } }, who);
  await announced('lookout.exemple.test', cookie);
  await announced('piege.exemple.test', guestCookie);
  expect((await (await request('/api/server')).json()).seenURL === 'https://lookout.exemple.test', 'un simple utilisateur a changé l\'adresse des courriels');

  // Présence : l'administrateur voit qui est en ligne et depuis quels appareils.
  const seen = (await (await request('/api/users')).json()).find((u) => u.id === guest.id);
  expect(seen.online === true && seen.devices.length === 1 && typeof seen.devices[0].label === 'string', `présence inattendue : ${JSON.stringify(seen)}`);
  expect((await request(`/api/users/${guest.id}/signout`, { method: 'POST', ...json({}) }, guestCookie)).status === 403, 'un simple utilisateur peut déconnecter des appareils');

  expect((await request('/api/users', {}, guestCookie)).status === 403, 'un simple utilisateur voit la liste des profils');
  expect((await request(`/api/users/${me.id}`, { method: 'DELETE' }, guestCookie)).status === 403, 'un simple utilisateur peut supprimer un profil');
  expect((await request(`/api/users/${me.id}`, { method: 'DELETE' })).status === 400, 'un administrateur a pu supprimer son propre profil');
  expect((await request(`/api/users/${me.id}`, { method: 'PATCH', ...json({ role: 'user' }) })).status === 400, 'le dernier administrateur a pu être rétrogradé');

  // Mot de passe réinitialisé par l'administrateur : les appareils du profil sont déconnectés.
  expect((await request(`/api/users/${guest.id}`, { method: 'PATCH', ...json({ password: 'nouveau-12345' }) })).status === 200, 'réinitialisation refusée');
  expect((await request('/api/config', {}, guestCookie)).status === 401, "l'ancienne session survit au changement de mot de passe");
  const again = await request('/api/auth/login', { method: 'POST', ...json({ name: 'Invitée', password: 'nouveau-12345' }) }, '');
  expect((await again.json()).user.mustChangePassword === true, 'un mot de passe réinitialisé doit être provisoire');
  expect((await request(`/api/users/${guest.id}`, { method: 'DELETE' })).status === 200, 'suppression du profil refusée');
  expect((await request('/api/auth/login', { method: 'POST', ...json({ name: 'Invitée', password: 'nouveau-12345' }) }, '')).status === 401, 'un profil supprimé peut encore se connecter');

  await request('/api/config?replace=1', { method: 'PUT', ...json(config) });   // remise en état
});

// Les requêtes malformées doivent être refusées proprement (4xx), jamais faire tomber le serveur.
const malformed = [
  ['JSON invalide', '/api/config', { method: 'PUT', ...json('pas du json') }],
  ['configuration sans sections', '/api/config', { method: 'PUT', ...json({ sections: 5 }) }],
  ['configuration nulle', '/api/config', { method: 'PUT', ...json('null') }],
  ['état de lecture invalide', '/api/read', { method: 'POST', ...json('[1,2]') }],
  ['section inconnue', '/api/section/inconnue', {}],
  ['encodage invalide', '/api/section/%E0%A4%A', {}],
  ['ligue inconnue', '/api/teams?section=x&league=y', {}],
  ['route inconnue', '/api/nimporte', {}],
  ['fichier hors du dossier public', '/..%2f..%2fetc%2fpasswd', {}],
  ['méthode non permise', '/', { method: 'DELETE' }],
];
for (const [name, path, options] of malformed) {
  await check(`requête refusée proprement : ${name}`, async () => {
    const status = (await request(path, options)).status;
    expect(status >= 400 && status < 500, `statut ${status}`);
  });
}
await check('déconnexion : la session ne donne plus accès à rien', async () => {
  const before = cookie;
  expect((await request('/api/auth/logout', { method: 'POST', ...json({}) })).status === 200, 'déconnexion refusée');
  expect((await request('/api/config', {}, before)).status === 401, 'la session reste valide après la déconnexion');
  const login = await request('/api/auth/login', { method: 'POST', ...json(ADMIN) }, '');
  expect(login.status === 200, 'reconnexion refusée');
  cookie = sessionFrom(login);
});
await check('appareils connectés : listés sans leur jeton, déconnectés un à un', async () => {
  const other = sessionFrom(await request('/api/auth/login', { method: 'POST', ...json(ADMIN) }, ''));
  const devices = await (await request('/api/auth/sessions')).json(), mine = devices.filter((d) => d.current);
  expect(mine.length === 1 && devices.length >= 2, 'appareils mal listés');
  expect(!JSON.stringify(devices).includes(cookie.split('=')[1]) && !JSON.stringify(devices).includes(other.split('=')[1]), 'un jeton de session est visible');
  const target = devices.find((d) => !d.current);
  const left = await (await request('/api/auth/sessions/end', { method: 'POST', ...json({ id: target.id }) })).json();
  expect(left.length === devices.length - 1 && !left.some((d) => d.id === target.id), 'appareil non déconnecté');
  await request('/api/auth/sessions/end', { method: 'POST', ...json({ others: true }) });
  expect((await request('/api/config', {}, other)).status === 401, 'les autres appareils restent connectés');
  expect((await request('/api/config')).status === 200, 'cet appareil a été déconnecté aussi');
});
await check('à lire plus tard : la liste est propre au profil, bornée aux liens web', async () => {
  const article = { id: 'article-1', title: 'Un article', link: 'https://exemple.test/a', source: 'Source', date: 1 };
  expect((await request('/api/saved', { method: 'POST', ...json({ add: { ...article, link: 'javascript:alert(1)' } }) })).status === 400, 'lien non web accepté');
  expect((await (await request('/api/saved', { method: 'POST', ...json({ add: article }) })).json()).length === 1, 'article non gardé');
  expect((await (await request('/api/saved', { method: 'POST', ...json({ add: article }) })).json()).length === 1, 'article gardé en double');
  expect((await (await request('/api/saved')).json())[0].title === 'Un article', 'liste inattendue');
  expect((await (await request('/api/saved', { method: 'POST', ...json({ remove: ['article-1'] }) })).json()).length === 0, 'article non retiré');
});
await check('historique de lecture : propre au profil, borné aux liens web, effaçable, désactivable', async () => {
  const note = (article) => request('/api/history', { method: 'POST', ...json({ add: article }) }), list = async () => (await request('/api/history')).json();
  expect((await note({ id: 'lu-1', title: 'Un article', link: 'https://exemple.test/a', source: 'Source', date: 1 })).status === 200, 'article refusé');
  expect((await note({ id: 'lu-2', title: 'Piège', link: 'javascript:alert(1)' })).status === 400, 'lien non web accepté');
  await note({ id: 'lu-1', title: 'Un article', link: 'https://exemple.test/a' });
  expect((await list()).length === 1 && (await list())[0].title === 'Un article', 'historique inattendu');
  expect((await request('/api/history', {}, '')).status === 401, 'historique lisible sans connexion');
  await request('/api/history', { method: 'POST', ...json({ clear: true }) });
  expect((await list()).length === 0, 'historique non effacé');
  const off = structuredClone(config);
  off.general.keepHistory = false;
  await request('/api/config?replace=1', { method: 'PUT', ...json(off) });
  await note({ id: 'lu-3', title: 'Discret', link: 'https://exemple.test/b' });
  expect((await list()).length === 0, 'un article est retenu alors que l’historique est désactivé');
  expect((await request('/api/config?replace=1', { method: 'PUT', ...json(config) })).status === 200, 'remise en état refusée');
});
await check('nouvelles cartes : mots de passe jamais renvoyés, et contenu privé caché à un administrateur', async () => {
  const own = structuredClone(config), page = own.pages[0].id, blank = () => ({ ...structuredClone(own.sections[0]), id: crypto.randomUUID(), page, enabled: true });
  const mail = { ...blank(), kind: 'mail', title: 'Courriels', mail: { accounts: [{ id: 'b1', name: 'Maison', enabled: true, protocol: 'imap', host: '127.0.0.1', port: 1, security: 'none', user: 'moi', password: 'SECRET-COURRIEL-1', folder: '' }] } };
  const image = { ...blank(), kind: 'image', title: 'Caméra', image: { items: [{ id: 'i1', name: 'Cour', enabled: true, url: 'http://nom:SECRET-CAMERA-1@127.0.0.1:1/photo.jpg', link: '', proxy: true }] } };
  const notes = { ...blank(), kind: 'notes', title: 'Notes', notes: { mode: 'note', text: 'SECRET-NOTE-1', items: [] } };
  const links = { ...blank(), kind: 'links', title: 'Liens', links: { check: true, items: [{ id: 'l1', name: 'Rien ici', url: 'http://127.0.0.1:1/', enabled: true, icon: '', check: true, checkURL: '' }] } };
  own.sections.push(mail, image, notes, links);
  const saved = await (await request('/api/config?replace=1', { method: 'PUT', ...json(own) })).text(), read = await (await request('/api/config')).text();
  for (const text of [saved, read]) expect(!text.includes('SECRET-COURRIEL-1') && !text.includes('SECRET-CAMERA-1') && text.includes('SECRET-NOTE-1'), 'un mot de passe est renvoyé, ou une note perdue');
  // Les données : un service muet, une boîte injoignable, une image qui n'en est pas une.
  const states = await (await request(`/api/section/${links.id}`)).json();
  expect(states.links?.length === 1 && states.links[0].state === 'down' && states.links[0].error, 'service muet mal signalé');
  const box = await request(`/api/section/${mail.id}`), answer = await box.text();
  expect(box.headers.get('x-lookout-copie') === 'non' && JSON.parse(answer).error && !answer.includes('SECRET-COURRIEL-1'), 'boîte injoignable mal signalée, ou gardée hors connexion');
  expect((await request(`/api/image?section=${image.id}&id=i1`)).status >= 400 && (await request(`/api/image?section=${image.id}&id=inconnue`)).status >= 400, 'image inaccessible servie');
  expect((await request(`/api/image?section=${links.id}&id=l1`)).status >= 400, 'image d’une autre section servie');
  // Un autre administrateur : ni courriels, ni notes ; une copie n'emporte ni l'un ni l'autre.
  const me = (await (await request('/api/auth/state')).json()).user;
  const other = await (await request('/api/users', { method: 'POST', ...json({ name: 'Seconde', password: 'seconde-123', role: 'admin', copyFrom: me.id }) })).json();
  let there = sessionFrom(await request('/api/auth/login', { method: 'POST', ...json({ name: 'Seconde', password: 'seconde-123' }) }, ''));
  const changed = await request('/api/auth/password', { method: 'POST', ...json({ next: 'seconde-456' }) }, there);
  there = sessionFrom(changed) || there;
  const copy = await (await request('/api/config', {}, there)).json(), view = { headers: { 'X-View-As': me.id } };
  expect(copy.sections.find((s) => s.kind === 'notes').notes.text === '' && copy.sections.find((s) => s.kind === 'mail').mail.accounts[0].password === '', 'la copie d’un profil emporte ses notes ou ses mots de passe');
  expect(!(await (await request('/api/config', view, there)).text()).includes('SECRET-NOTE-1'), 'un administrateur lit les notes d’un autre profil');
  expect((await (await request(`/api/section/${mail.id}`, view, there)).json()).private === true, 'un administrateur lit les courriels d’un autre profil');
  expect((await request('/api/history', view, there)).status === 403, 'un administrateur lit l’historique d’un autre profil');
  expect((await request(`/api/users/${other.id}`, { method: 'DELETE' })).status === 200, 'suppression refusée');
  expect((await request('/api/config?replace=1', { method: 'PUT', ...json(config) })).status === 200, 'remise en état refusée');
});
await check('maison : clés jamais renvoyées, photos cachées à un administrateur, images sans détour', async () => {
  const own = structuredClone(config), page = own.pages[0].id, blank = () => ({ ...structuredClone(own.sections[0]), id: crypto.randomUUID(), page, enabled: true });
  const media = { ...blank(), kind: 'media', title: 'Médias', media: { services: [{ id: 's1', type: 'sonarr', name: '', url: 'http://127.0.0.1:1', key: 'SECRET-SONARR-1', enabled: true }] } };
  const photos = { ...blank(), kind: 'photos', title: 'Souvenirs', photos: { url: 'http://127.0.0.1:1', key: 'SECRET-IMMICH-1' } };
  const metrics = { ...blank(), kind: 'metrics', title: 'Mesures', metrics: { sources: [{ id: 'p1', type: 'pihole', name: '', url: 'http://127.0.0.1:1', key: 'SECRET-PIHOLE-1', enabled: true }], items: [{ id: 'm1', source: 'p1', name: 'x', query: 'percent', enabled: true }] } };
  own.sections.push(media, photos, metrics);
  const saved = await (await request('/api/config?replace=1', { method: 'PUT', ...json(own) })).text(), read = await (await request('/api/config')).text();
  for (const text of [saved, read]) expect(!/SECRET-(SONARR|IMMICH|PIHOLE)-1/.test(text), 'une clé est renvoyée');
  for (const s of [media, photos, metrics]) {
    const answer = await request(`/api/section/${s.id}`), text = await answer.text();
    expect(answer.status === 200 && JSON.parse(text).error && !/SECRET-/.test(text), `${s.kind} : service injoignable mal signalé, ou clé renvoyée`);
    if (s.kind === 'photos') expect(answer.headers.get('x-lookout-copie') === 'non', 'les photos restent sur l’appareil');
  }
  // Une image est désignée par un numéro, jamais par un chemin.
  for (const query of [`section=${media.id}&service=s1&ref=..%2Fconfig%2Fhost`, `section=${media.id}&service=inconnu&ref=1`, `section=${photos.id}&service=s1&ref=1`]) expect((await request(`/api/media/image?${query}`)).status === 404, `image servie : ${query}`);
  for (const query of [`section=${photos.id}&id=..%2Fusers%2Fme`, `section=${media.id}&id=00000000-0000-4000-8000-000000000001`]) expect((await request(`/api/photos/image?${query}`)).status === 404, `photo servie : ${query}`);
  expect((await request('/api/metrics/choices', { method: 'POST', ...json({ section: media.id, source: 's1' }) })).status === 404, 'choix d’une autre section servis');
  const me = (await (await request('/api/auth/state')).json()).user;
  const other = await (await request('/api/users', { method: 'POST', ...json({ name: 'Troisième', password: 'troisieme-123', role: 'admin', copyFrom: me.id }) })).json();
  let there = sessionFrom(await request('/api/auth/login', { method: 'POST', ...json({ name: 'Troisième', password: 'troisieme-123' }) }, ''));
  there = sessionFrom(await request('/api/auth/password', { method: 'POST', ...json({ next: 'troisieme-456' }) }, there)) || there;
  const view = { headers: { 'X-View-As': me.id } };
  expect((await (await request(`/api/section/${photos.id}`, view, there)).json()).private === true, 'un administrateur voit les souvenirs d’un autre profil');
  expect((await request(`/api/photos/image?section=${photos.id}&id=00000000-0000-4000-8000-000000000001`, view, there)).status >= 400, 'et ses photos');
  // Ses affiches se voient (la carte Médias n'a rien de privé) : la demande passe ; ici, seul le service injoignable répond une erreur.
  expect((await request(`/api/media/image?section=${media.id}&service=s1&ref=1`, view, there)).status !== 403, 'les affiches d’un profil consulté sont refusées');
  expect((await (await request('/api/config', {}, there)).json()).sections.find((s) => s.kind === 'photos').photos.key === '', 'la copie d’un profil emporte la clé de ses photos');
  expect((await request(`/api/users/${other.id}`, { method: 'DELETE' })).status === 200, 'suppression refusée');
  expect((await request('/api/config?replace=1', { method: 'PUT', ...json(config) })).status === 200, 'remise en état refusée');
});
await check('garder une page d’ailleurs : avec sa clé seulement ; le journal et les choix d’un appareil sont à soi', async () => {
  expect((await (await request('/api/keep/key')).json()).key === null, 'une clé existe déjà');
  const { made, key } = await (await request('/api/keep/key', { method: 'POST', ...json({}) })).json(), away = (body, headers = {}) => fetch(`${base}/api/keep`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  expect(/^lookout_/.test(made) && key.createdAt && !JSON.stringify(await (await request('/api/keep/key')).json()).includes(made), 'clé montrée plus d’une fois');
  expect((await away({ url: 'https://exemple.test/a' })).status === 401 && (await away({ url: 'https://exemple.test/a', key: 'lookout_fausse' })).status === 401, 'page gardée sans clé');
  expect((await away({ url: 'javascript:alert(1)', key: made })).status === 400, 'adresse dangereuse acceptée');
  const kept = await (await away({ text: 'À voir : https://exemple.test/une-longue-page-a-lire', title: 'Une page' }, { Authorization: `Bearer ${made}` })).json();
  expect(kept.ok === true && (await (await request('/api/saved')).json()).some((a) => a.link === 'https://exemple.test/une-longue-page-a-lire' && a.title === 'Une page'), 'page non gardée');
  expect((await fetch(`${base}/api/config`, { headers: { Authorization: `Bearer ${made}` } })).status === 401, 'la clé de partage ouvre autre chose');
  expect((await (await request('/api/keep/key', { method: 'POST', ...json({ remove: true }) })).json()).key === null && (await away({ url: 'https://exemple.test/b', key: made })).status === 401, 'clé retirée encore bonne');
  await request('/api/saved', { method: 'POST', ...json({ clear: true }) });
  const journal = await (await request('/api/notices')).json();
  expect(Array.isArray(journal.list) && (await request('/api/notices', {}, '')).status === 401, 'journal mal protégé');
  expect((await (await request('/api/notices', { method: 'POST', ...json({ clear: true }) })).json()).unseen === 0, 'journal non effacé');
  expect((await (await request('/api/push/prefs', { method: 'POST', ...json({ endpoint: 'https://web.push.apple.com/inconnu', mute: ['goal'] }) })).json()).mute === null, 'choix gardés pour un appareil inconnu');
});
await check('assistant (MCP) : avec sa clé seulement ; il lit le tableau de bord et ajoute à une liste, rien d’autre', async () => {
  expect((await (await request('/api/mcp/key')).json()).key === null, 'une clé MCP existe déjà');
  const { made, key } = await (await request('/api/mcp/key', { method: 'POST', ...json({}) })).json();
  expect(/^lookout_mcp_/.test(made) && key.createdAt && !JSON.stringify(await (await request('/api/mcp/key')).json()).includes(made), 'clé MCP montrée plus d’une fois');
  const rpc = (body, headers = {}, path = '/mcp') => fetch(base + path, { method: 'POST', signal: AbortSignal.timeout(20000), body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers } });
  const bearer = { Authorization: `Bearer ${made}` }, hello = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'fumée', version: '1' } } };
  const anonymous = await rpc(hello);
  expect(anonymous.status === 401 && /Bearer/.test(anonymous.headers.get('www-authenticate') ?? ''), `MCP sans clé → ${anonymous.status}`);
  expect((await rpc(hello, { Authorization: 'Bearer lookout_mcp_fausse' })).status === 401, 'MCP avec une fausse clé');
  expect((await fetch(`${base}/mcp`, { headers: bearer })).status === 405, 'GET devrait être refusé (pas de flux)');
  expect((await rpc(hello, { ...bearer, Origin: 'https://ailleurs.exemple' })).status === 403, 'une page d’un autre site parle au serveur MCP');
  expect((await rpc(hello, { ...bearer, 'MCP-Protocol-Version': '1999-01-01' })).status === 400, 'version du protocole inconnue acceptée');
  const started = await rpc(hello, bearer), greeting = await started.json();
  expect(started.status === 200 && greeting.result?.protocolVersion === '2025-06-18' && greeting.result.serverInfo?.name === 'lookout' && greeting.result.capabilities?.tools, `initialize : ${JSON.stringify(greeting).slice(0, 200)}`);
  expect(!greeting.result.instructions.includes(ADMIN.name), 'le nom du profil part chez l’assistant');
  expect((await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' }, bearer)).status === 202, 'une notification attend 202, sans corps');
  expect((await rpc('{ pas du json', bearer)).status === 400, 'corps illisible accepté');
  const tools = (await (await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, bearer)).json()).result?.tools ?? [];
  expect(tools.some((x) => x.name === 'get_briefing') && tools.some((x) => x.name === 'add_list_item'), 'outils absents');
  const call = async (name, args = {}, headers = bearer, path = '/mcp') => {
    const answer = await (await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name, arguments: args } }, headers, path)).json();
    return { error: answer.result?.isError, value: answer.result?.isError ? answer.result.content[0].text : JSON.parse(answer.result?.content?.[0]?.text ?? 'null') };
  };
  expect((await call('list_sections')).value?.pages?.length > 0, 'sections illisibles');
  expect((await call('add_list_item', { text: 'Lait' })).error, 'ajout sans liste accepté');
  // Une liste à cocher, ajoutée comme la page le ferait, puis remplie et cochée par l'assistant.
  const own = await (await request('/api/config')).json(), list = { ...structuredClone(own.sections[0]), id: crypto.randomUUID(), kind: 'notes', title: 'Épicerie', enabled: true, notes: { mode: 'list', text: '', items: [] } };
  own.sections.push(list);
  expect((await request('/api/config', { method: 'PUT', ...json(own) })).status === 200, 'liste non enregistrée');
  const added = await call('add_list_item', { text: 'Lait 2 %' });
  expect(!added.error && added.value.list === 'Épicerie', `ajout refusé : ${JSON.stringify(added)}`);
  expect((await (await request('/api/config')).json()).sections.find((x) => x.id === list.id)?.notes.items.some((x) => x.text === 'Lait 2 %'), 'ajout absent des réglages du profil');
  expect((await call('check_list_item', { item: 'lait' })).value?.item?.done === true, 'élément non coché');
  expect((await call('get_lists')).value?.lists?.some((x) => x.title === 'Épicerie' && x.items[0].done), 'liste illisible');
  expect((await call('save_for_later', { url: 'javascript:alert(1)' })).error, 'adresse dangereuse gardée');
  const batch = await (await rpc([{ jsonrpc: '2.0', id: 7, method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }], bearer)).json();
  expect(Array.isArray(batch) && batch.length === 1 && batch[0].id === 7, 'lot de messages');
  expect((await call('get_lists', {}, {}, `/mcp/${made}`)).value?.lists, 'clé dans l’adresse refusée');
  expect((await fetch(`${base}/api/config`, { headers: bearer })).status === 401, 'la clé MCP ouvre autre chose');
  expect((await (await request('/api/mcp/key', { method: 'POST', ...json({ remove: true }) })).json()).key === null && (await rpc(hello, bearer)).status === 401, 'clé MCP retirée encore bonne');
  const after = await (await request('/api/config')).json();
  after.sections = after.sections.filter((x) => x.id !== list.id);
  expect((await request('/api/config', { method: 'PUT', ...json(after) })).status === 200, 'liste non retirée');
});
await check('transport en commun : horaire préparé en arrière-plan, arrêts cherchés, clé du temps réel jamais renvoyée', async () => {
  // Un horaire fabriqué, servi ici même : rien ne part sur Internet.
  const { createServer } = await import('node:http'), { zip, FEED } = await import('../tests/fixtures/gtfs.mjs'), archive = zip(FEED);
  const asked = [], local = createServer((q, r) => {
    asked.push({ url: q.url, key: q.headers['x-cle'] });
    if (q.url === '/gtfs.zip') { r.writeHead(200, { 'Content-Type': 'application/zip' }); r.end(archive); } else { r.writeHead(q.url === '/rt' ? 401 : 404); r.end(); }
  });
  await new Promise((resolve) => local.listen(0, '127.0.0.1', resolve));
  try {
    const at = `http://127.0.0.1:${local.address().port}`, own = await (await request('/api/config')).json();
    const section = { ...structuredClone(own.sections[0]), id: crypto.randomUUID(), kind: 'transit', title: 'Autobus', enabled: true,
      transit: { agency: 'custom', gtfsURL: `${at}/gtfs.zip`, realtimeURL: `${at}/rt`, realtimeHeader: 'X-Cle', realtimeKey: 'SECRET-TRANSIT-1', stops: [], minutes: 180 } };
    own.sections.push(section);
    const saved = await (await request('/api/config', { method: 'PUT', ...json(own) })).text();
    expect(!saved.includes('SECRET-TRANSIT-1') && !(await (await request('/api/config')).text()).includes('SECRET-TRANSIT-1'), 'la clé du temps réel est renvoyée');
    expect((await request('/api/transit/stops?section=inconnue&q=x')).status >= 400, 'recherche dans une section inconnue');
    // Jusqu'à 30 s : la préparation se fait en arrière-plan, et le serveur ne revient voir une carte « en préparation » qu'au bout de 10 s.
    let found = null;
    for (let i = 0; i < 300 && found?.state !== 'ready'; i++) {
      found = await (await request(`/api/transit/stops?section=${section.id}&q=sherbrooke`)).json();
      if (found.state !== 'ready') await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(found.state === 'ready' && found.stops.some((x) => x.name === 'Sherbrooke / Saint-Denis' && x.code === '51001'), `recherche d’arrêts : ${JSON.stringify(found).slice(0, 200)}`);
    const next = await (await request('/api/config')).json();
    next.sections.find((x) => x.id === section.id).transit.stops = [{ stop: 'S1', name: '', code: '51001' }];
    expect((await request('/api/config', { method: 'PUT', ...json(next) })).status === 200, 'arrêt non enregistré');
    let answer = null, text = '';
    for (let i = 0; i < 300 && !(answer?.transit?.stops); i++) {
      text = await (await request(`/api/section/${section.id}`)).text();
      answer = JSON.parse(text);
      if (!answer.transit?.stops) await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(answer.transit?.stops?.[0]?.name === 'Sherbrooke / Saint-Denis' && Array.isArray(answer.transit.stops[0].lines), `passages : ${text.slice(0, 200)}`);
    expect(!text.includes('SECRET-TRANSIT-1') && /401/.test(answer.sourceErrors?.realtime ?? ''), 'temps réel refusé mal signalé, ou clé renvoyée');
    expect(asked.some((x) => x.url === '/rt' && x.key === 'SECRET-TRANSIT-1'), 'la clé n’est pas partie dans son en-tête');
  } finally {
    // Retirée même après un échec : les vérifications suivantes attendent les réglages d'avant.
    const after = await (await request('/api/config')).json();
    after.sections = after.sections.filter((x) => x.kind !== 'transit' || x.title !== 'Autobus');
    const removed = (await request('/api/config', { method: 'PUT', ...json(after) })).status === 200;
    local.closeAllConnections(); local.close();
    expect(removed, 'section non retirée');
  }
});
await check('ouverture : tout ce qu’il faut d’un coup, rien sans connexion', async () => {
  const closed = await (await request('/api/start', {}, '')).json();
  expect(closed.auth && !closed.auth.user && !closed.config && !closed.sections, 'des réglages sont donnés sans connexion');
  const all = await (await request(`/api/start?page=${config.pages[0].id}`)).json();
  expect(all.auth.user && all.config.sections.length === config.sections.length && all.about.version && all.sections && typeof all.sections === 'object', 'réponse incomplète');
});
await check('agenda : mot de passe d’un compte CalDAV jamais renvoyé, et jamais envoyé ailleurs', async () => {
  const own = structuredClone(config), section = { ...structuredClone(own.sections[0]), id: crypto.randomUUID(), kind: 'calendar', title: 'Agenda', enabled: true,
    calendar: { calendars: [{ id: 'c1', name: 'Compte', type: 'caldav', url: 'http://127.0.0.1:1/dav/', user: 'moi', password: 'SECRET-AGENDA-1', enabled: true }, { id: 'c2', name: 'Lien', url: 'http://127.0.0.1:1/SECRET-AGENDA-2.ics', enabled: true }], days: 7 } };
  own.sections.push(section);
  const texts = [await (await request('/api/config?replace=1', { method: 'PUT', ...json(own) })).text(), await (await request('/api/config')).text(), await (await request(`/api/section/${section.id}`)).text(),
    await (await request(`/api/calendar/list?section=${section.id}&id=c1`)).text()];
  expect(texts.every((x) => !x.includes('SECRET-AGENDA')), 'un secret est renvoyé');
  expect(JSON.parse(texts[1]).sections.find((s) => s.id === section.id).calendar.calendars[0].user === 'moi', 'compte perdu');
  expect((await request(`/api/calendar/list?section=${section.id}&id=c2`)).status === 404 && (await request(`/api/calendar/list?section=${section.id}&id=x`)).status === 404, 'calendrier inattendu');
  expect((await request('/api/calendar/list?section=x&id=x', {}, '')).status === 401, 'liste donnée sans connexion');
  expect((await request('/api/config?replace=1', { method: 'PUT', ...json(config) })).status === 200, 'remise en état refusée');
});
await check('versions des réglages : propres au profil, on y revient, et le texte gardé aussi lui est propre', async () => {
  const own = await (await request('/api/config')).json(), title = own.sections[0].title;
  own.sections[0].title = 'Titre essayé';
  await request('/api/config', { method: 'PUT', ...json(own) });
  await request('/api/config/reset', { method: 'POST', ...json({}) });
  const list = await (await request('/api/config/versions')).json();
  expect(Array.isArray(list) && list.length > 0 && list.every((v) => v.id && v.at && !v.config), `liste inattendue : ${JSON.stringify(list).slice(0, 200)}`);
  expect((await request('/api/config/versions', {}, '')).status === 401, 'versions lisibles sans connexion');
  expect((await request('/api/config/versions', { method: 'POST', ...json({ restore: '../../users' }) })).status === 404, 'version inconnue acceptée');
  const back = await request('/api/config/versions', { method: 'POST', ...json({ restore: list[0].id }) });
  expect(back.status === 200 && (await (await request('/api/config')).json()).sections[0].title === 'Titre essayé', 'retour en arrière sans effet');
  own.sections[0].title = title;
  expect((await request('/api/config?replace=1', { method: 'PUT', ...json(config) })).status === 200, 'remise en état refusée');
  expect((await request('/api/saved-text/inconnu')).status === 404 && (await request('/api/saved-text/inconnu', {}, '')).status === 401, 'texte inconnu servi');
});
await check('serveur : réglages réservés aux administrateurs, noms cachés à l’écran de connexion', async () => {
  expect((await request('/api/server', {}, '')).status === 401, 'réglages du serveur lisibles sans connexion');
  expect((await request('/api/server', { method: 'PUT', ...json({ publicURL: 'javascript:alert(1)' }) })).status === 400, 'adresse invalide acceptée');
  const set = await (await request('/api/server', { method: 'PUT', ...json({ showNames: false, checkUpdates: false, publicURL: 'lookout.exemple.test/' }) })).json();
  expect(set.showNames === false && set.publicURL === 'https://lookout.exemple.test', 'réglages du serveur inattendus');
  expect(!(await (await request('/api/auth/state', {}, '')).text()).includes(ADMIN.name), 'un nom de profil est montré à un visiteur');
  expect((await request('/api/auth/login', { method: 'POST', ...json(ADMIN) }, '')).status === 200, 'connexion refusée quand les noms sont cachés');
  await request('/api/server', { method: 'PUT', ...json({ showNames: true, publicURL: '' }) });
  expect((await (await request('/api/auth/state', {}, '')).text()).includes(ADMIN.name), 'noms des profils toujours cachés');
});
await check('clés d’accès : une fausse réponse ne connecte personne, et l’ajout demande d’être connecté', async () => {
  const { challenge } = await (await request('/api/auth/passkey/challenge', { method: 'POST', ...json({}) }, '')).json();
  expect(Buffer.from(challenge, 'base64url').length >= 16, 'défi trop court');
  const data = (extra) => Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge, origin: base, ...extra })).toString('base64url');
  for (const body of [{}, { id: 'inconnue', response: {} }, { id: 'inconnue', response: { clientDataJSON: data({}), authenticatorData: '', signature: '' } }]) {
    const answer = await request('/api/auth/passkey/login', { method: 'POST', ...json(body) }, '');
    expect([400, 401, 429].includes(answer.status) && !answer.headers.get('set-cookie'), `fausse clé d'accès acceptée (${answer.status})`);
  }
  for (const path of ['/api/auth/passkeys', '/api/auth/passkeys/options']) expect((await request(path, { method: path.endsWith('options') ? 'POST' : 'GET', ...(path.endsWith('options') ? json({}) : {}) }, '')).status === 401, `${path} ouvert à tous`);
  expect((await request('/api/auth/passkeys', { method: 'POST', ...json({ response: {} }) })).status === 400, 'clé d’accès vide enregistrée');
  expect((await (await request('/api/auth/passkeys')).json()).length === 0, 'liste des clés d’accès inattendue');
});
await check('hors connexion et adresses malformées : fichiers servis, refus propres', async () => {
  const html = await (await request('/')).text(), worker = await request('/sw.js?copie=1');
  expect(html.includes('rel="modulepreload"') && !html.includes('{{'), 'la page garde une marque non remplacée');
  expect(worker.status === 200 && /javascript/.test(worker.headers.get('content-type') ?? ''), 'service worker introuvable');
  for (const path of ['/api/section/%E0%A4%A', '/api/section/%', '/api/feeds/discover?q=', '/api/feeds/discover?q=javascript:alert(1)', '/api/image', '/api/hass/camera', '/api/links/icon']) {
    const { status } = await request(path);
    expect(status >= 400 && status < 500, `${path} : réponse ${status}`);
  }
});
await check("notifications : clé du serveur, abonnement limité aux services connus", async () => {
  const { key } = await (await request('/api/push/key')).json();
  expect(Buffer.from(key, 'base64url').length === 65, 'clé publique du serveur inattendue');
  const keys = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
  for (const endpoint of ['http://127.0.0.1:8080/api/config', 'https://exemple.test/push', 'https://web.push.apple.com.exemple.test/x', 'pas une adresse']) {
    expect((await request('/api/push/subscribe', { method: 'POST', ...json({ subscription: { endpoint, keys } }) })).status === 400, `adresse d'envoi acceptée : ${endpoint}`);
  }
  expect((await request('/api/push/subscribe', { method: 'POST', ...json({ subscription: { endpoint: 'https://web.push.apple.com/abc', keys: { ...keys, auth: 'court' } } }) })).status === 400, 'clés invalides acceptées');
  expect((await request('/api/push/test', { method: 'POST', ...json({}) })).status === 400, "essai accepté sans appareil abonné");
  expect((await request('/api/push/subscribe', { method: 'POST', ...json({ subscription: { endpoint: 'https://web.push.apple.com/abc', keys } }) })).status === 200, 'abonnement valide refusé');
  expect((await request('/api/push/unsubscribe', { method: 'POST', ...json({ endpoint: 'https://web.push.apple.com/abc' }) })).status === 200, 'désabonnement refusé');
  expect((await request('/api/push/test', { method: 'POST', ...json({}) })).status === 400, "l'appareil désabonné reçoit encore");
});
await check('sauvegardes automatiques : listées, faites à la demande, protégées par le mot de passe', async () => {
  const made = await (await request('/api/backups', { method: 'POST', ...json({}) })).json();
  expect(made.keep >= 7 && made.files.length === 1 && /^lookout-\d{4}-\d{2}-\d{2}\.json$/.test(made.files[0].name) && made.files[0].users === 1, 'sauvegarde à la demande absente de la liste');
  const name = made.files[0].name;
  expect((await request('/api/backup', { method: 'POST', ...json({ password: 'mauvais-mot-de-passe', name }) })).status === 400, 'sauvegarde automatique remise sans le bon mot de passe');
  const file = await (await request('/api/backup', { method: 'POST', ...json({ password: ADMIN.password, name }) })).json();
  expect(file.format === 'lookout-backup' && file.users.length === 1, 'sauvegarde automatique illisible');
  for (const bad of ['../users.json', 'lookout-1999-01-01.json', 'users.json']) {
    expect((await request('/api/backup', { method: 'POST', ...json({ password: ADMIN.password, name: bad }) })).status === 400, `nom de sauvegarde accepté : ${bad}`);
    expect((await request('/api/restore', { method: 'POST', ...json({ password: ADMIN.password, name: bad }) })).status === 400, `restauration acceptée : ${bad}`);
  }
});
await check('courriel : essai refusé tant que le serveur d\'envoi n\'est pas configuré, adresses contrôlées', async () => {
  expect((await request('/api/mail/test', { method: 'POST', ...json({ to: 'lecteur@exemple.test' }) })).status === 400, 'essai accepté sans serveur d\'envoi');
  const keys = await (await request('/api/shared-keys', { method: 'PUT', ...json({ smtpHost: '127.0.0.1', smtpPort: '1', smtpSecurity: 'none', smtpFrom: 'lookout@exemple.test', smtpPassword: 'SECRET-SMTP-123' }) })).text();
  expect(!keys.includes('SECRET-SMTP-123') && JSON.parse(keys).smtpPassword === true, 'le mot de passe du serveur d\'envoi est renvoyé');
  expect((await request('/api/mail/test', { method: 'POST', ...json({ to: 'pas-une-adresse' }) })).status === 400, 'adresse invalide acceptée');
  const failed = await request('/api/mail/test', { method: 'POST', ...json({ to: 'lecteur@exemple.test' }) });
  expect(failed.status === 400 && !(await failed.text()).includes('SECRET-SMTP-123'), 'serveur injoignable mal signalé');
  await request('/api/shared-keys', { method: 'PUT', ...json({ smtpHost: '', smtpPort: '', smtpSecurity: '', smtpFrom: '', smtpPassword: '' }) });
});
await check('résumé par courriel : clé jamais renvoyée, envoi refusé proprement tant que rien n\'est configuré', async () => {
  const withDigest = structuredClone(config);
  Object.assign(withDigest.digest, { anthropicKey: 'SECRET-RESUME-123', emailTo: 'lecteur@exemple.test', sections: withDigest.sections.map((s) => s.id) });
  const saved = await (await request('/api/config?replace=1', { method: 'PUT', ...json(withDigest) })).text();
  expect(!saved.includes('SECRET-RESUME-123') && JSON.parse(saved).digest.anthropicKey, 'la clé du résumé est renvoyée ou perdue');
  const status = await (await request('/api/digest')).json();
  expect(status.keyReady === true && status.mailReady === false && status.lastSentAt === null, 'état du résumé inattendu');
  const refused = await request('/api/digest/send', { method: 'POST', ...json({}) });
  expect(refused.status === 400 && !(await refused.text()).includes('SECRET-RESUME-123'), 'envoi accepté sans serveur de courriel');
  expect((await request('/api/config?replace=1', { method: 'PUT', ...json(config) })).status === 200, 'remise en état refusée');
});
await check('Home Assistant : seules les entités de la section peuvent être actionnées', async () => {
  expect((await request('/api/hass/call', { method: 'POST', ...json({ section: 'inconnue', entity: 'light.x' }) })).status === 400, 'section inconnue acceptée');
  expect((await request('/api/hass/call', { method: 'POST', ...json({ section: config.sections[0].id, entity: 'light.x' }) })).status === 403, 'entité hors de la section actionnée');
  expect((await request('/api/stocks/search?q=a')).status === 200, 'recherche de symbole trop courte refusée');
});
await check('sauvegarde complète : téléchargement protégé, restauration fidèle, données précédentes mises de côté', async () => {
  expect((await request('/api/backup', { method: 'POST', ...json({ password: 'mauvais-mot-de-passe' }) })).status === 400, 'sauvegarde remise sans le bon mot de passe');
  const backup = await (await request('/api/backup', { method: 'POST', ...json({ password: ADMIN.password }) })).json();
  expect(backup.format === 'lookout-backup' && backup.users.length === 1 && backup.profiles[backup.users[0].id].config.sections.length === config.sections.length, 'sauvegarde incomplète');
  expect(!JSON.stringify(backup).includes(ADMIN.password), 'la sauvegarde contient un mot de passe en clair');
  expect(backup.server?.checkUpdates === false && Array.isArray(backup.profiles[backup.users[0].id].history), 'la sauvegarde oublie les réglages du serveur ou l’historique');

  // On abîme l'installation, puis on restaure.
  const extra = await request('/api/users', { method: 'POST', ...json({ name: 'De passage', password: 'depassage-1' }) });
  expect(extra.status === 200, 'création refusée');
  for (const bad of [{}, { format: 'lookout-backup', users: [] }, { ...backup, users: [{ ...backup.users[0], id: '../ailleurs' }] }, { ...backup, users: [{ ...backup.users[0], role: 'user' }] }]) {
    expect((await request('/api/restore', { method: 'POST', ...json({ password: ADMIN.password, backup: bad }) })).status === 400, 'sauvegarde invalide acceptée');
  }
  expect((await request('/api/users')).status === 200, 'une sauvegarde invalide a touché aux comptes');
  expect((await request('/api/restore', { method: 'POST', ...json({ password: 'mauvais-mot-de-passe', backup }) })).status === 400, 'restauration sans le bon mot de passe');
  const before = cookie;
  expect((await request('/api/restore', { method: 'POST', ...json({ password: ADMIN.password, backup }) })).status === 200, 'restauration refusée');
  expect((await request('/api/config', {}, before)).status === 401, 'les sessions survivent à une restauration');
  const login = await request('/api/auth/login', { method: 'POST', ...json(ADMIN) }, '');
  expect(login.status === 200, 'reconnexion refusée après la restauration');
  cookie = sessionFrom(login);
  const users = await (await request('/api/users')).json();
  expect(users.length === 1 && users[0].id === backup.users[0].id, 'les profils ne sont pas ceux de la sauvegarde');
});
await check('le serveur est toujours en vie après les requêtes malformées', async () => {
  expect((await request('/healthz')).status === 200, 'le serveur ne répond plus');
  const after = await (await request('/api/config')).json();
  expect(after.sections.length === config.sections.length, 'la configuration a été altérée');
});

console.log(failures ? `\n${failures} échec(s)` : '\nTout est bon.');
process.exit(failures ? 1 : 0);
