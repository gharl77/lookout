// Lookout — service worker : notifications et, si la page le demande (sw.js?copie=1), lecture hors connexion.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Le navigateur peut refuser le stockage (appareil plein, navigation privée) : on se passe alors de copie, pas de Lookout.
const open = (name) => caches.open(name).catch(() => null);
async function lookup(store, key) { try { return await (await store)?.match(key); } catch { return undefined; } }
async function keep(store, key, response) { try { await (await store)?.put(key, response); } catch { /* sans copie */ } }

// --- Notifications ---
// Pastille de l'icône : ce qui a été annoncé depuis la dernière visite. La page la remet à zéro en s'ouvrant.
async function addToBadge(count) {
  if (!self.navigator.setAppBadge) return;
  const store = open('lookout-pastille'), before = Number(await (await lookup(store, '/pastille'))?.text()) || 0, now = before + count;
  await keep(store, '/pastille', new Response(String(now)));
  await self.navigator.setAppBadge(now);
}

self.addEventListener('push', (event) => {
  let message = {};
  try { message = event.data?.json() ?? {}; } catch { /* message illisible : on affiche une notification générique */ }
  // Chaque message reçu doit afficher une notification, sinon le système retire l'autorisation (iPhone).
  const image = (name) => new URL(name, self.location).href, { url = self.registration.scope, article, section, here, podcast } = message;
  const shown = self.registration.showNotification(message.title || 'Lookout', { body: message.body || '', tag: message.tag, icon: image('lookout-180.png'), badge: image('lookout-badge.png'), data: { url, article, section, here, podcast: podcast === true } });
  event.waitUntil(Promise.all([shown, message.badge === false ? null : addToBadge(message.count || 1).catch(() => {})]));
});

/** Lookout, dans sa fenêtre déjà ouverte ou dans une nouvelle. `open` : l'article à y ouvrir. */
async function showLookout(open = null) {
  const scope = self.registration.scope, windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }), known = windows.find((w) => w.url.startsWith(scope));
  // Dans l'ancre de l'adresse, qui ne part jamais vers le serveur.
  if (!known) return self.clients.openWindow(open ? `${scope}#ouvrir=${encodeURIComponent(JSON.stringify(open))}` : scope);
  await known.focus();
  if (open) known.postMessage({ type: 'ouvrir', ...open });
}
/** Un article ouvert sur son site par une notification : il est lu, et entre dans l'historique. */
const noteOpened = (article) => Promise.all([['api/read', { add: [article.id] }], ['api/history', { add: article }]].map(([path, body]) => fetch(new URL(path, self.registration.scope), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'lookout' }, body: JSON.stringify(body) }).catch(() => {})));

// Un toucher sur la notification ouvre l'article annoncé, dans Lookout ou sur son site selon le réglage ; sans article (alerte
// météo, match), il ramène à Lookout, devant la carte dont elle vient.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { url = self.registration.scope, article, section, here, podcast } = event.notification.data ?? {};
  if (podcast) event.waitUntil(showLookout({ podcast: true }));   // un épisode prêt : la fenêtre du balado
  else if (article && here) event.waitUntil(showLookout({ article, section }));
  else if (url.startsWith(self.registration.scope)) event.waitUntil(showLookout(section ? { section } : null));
  else event.waitUntil(Promise.all([self.clients.openWindow(url), article && noteOpened(article)]));
});

// --- Lecture hors connexion ---
// Une copie de l'interface et des dernières données sert quand le serveur ne répond pas, et seulement alors : le réseau passe
// toujours en premier, pour ne jamais resservir une ancienne version. La page ne demande pas cette copie si un mot de passe
// global protège l'installation (le navigateur ne pourrait plus le redemander) ou si la personne n'en veut pas.
const SHELL = 'lookout-interface', KEPT = 'lookout-donnees', WAIT_MS = 6000, PROBE_MS = 4000, LIMIT_MS = 120e3;
const DATA = /^\/api\/(config|read|saved|history|shared-keys|about|auth\/state|section\/[^/]+|saved-text\/[^/]+)$/, UNKEPT = new Set(['hass', 'mail', 'photos']);   // ni la maison ni les courriels ne restent ici

/** Le serveur est-il là ? */
async function alive() {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), PROBE_MS);
  try { return (await fetch(new URL('healthz', self.registration.scope), { cache: 'no-store', signal: controller.signal })).ok; } catch { return false; } finally { clearTimeout(timer); }
}
/**
 * La réponse du serveur. Si elle tarde, on lui demande s'il est là : une source lente n'est pas une panne, et on l'attend ;
 * s'il ne répond pas, la copie prend le relais. Une passerelle qui l'annonce absent (502, 503, 504) compte comme une absence.
 */
async function online(request) {
  const controller = new AbortController(), started = Date.now();
  let done = false, timer = setTimeout(check, WAIT_MS);
  async function check() {
    const up = Date.now() - started < LIMIT_MS && await alive();
    if (done) return;
    if (up) timer = setTimeout(check, WAIT_MS); else controller.abort();
  }
  try {
    const response = await fetch(request, { signal: controller.signal });
    if (response.status >= 502 && response.status <= 504) throw new TypeError('absent');
    return response;
  } finally { done = true; clearTimeout(timer); }
}

/** La page : celle du serveur, dont on garde une copie avec tous ses fichiers ; à défaut, la copie. */
async function page(event) {
  const store = open(SHELL), key = self.registration.scope;
  try {
    const response = await online(event.request);
    if (response.ok && /text\/html/.test(response.headers.get('Content-Type') ?? '')) {
      const copy = response.clone();
      event.waitUntil((async () => {
        const shelf = await store, html = await copy.text(), files = [...new Set(html.match(/v\/[0-9a-f]{12}\/[\w.-]+/g) ?? [])].map((f) => new URL(f, key).href);
        if (!shelf) return;
        // Les fichiers d'abord, la page ensuite : une coupure entre les deux laisse la copie d'avant entière, pas une page sans ses fichiers.
        let whole = true;
        for (const file of files) if (!await shelf.match(file)) { const got = await fetch(file); if (got.ok) await shelf.put(file, got); else whole = false; }
        if (!whole) return;
        await shelf.put(key, new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': copy.headers.get('Content-Security-Policy') ?? '' } }));
        // Les fichiers des versions précédentes ne servent plus.
        for (const old of await shelf.keys()) if (/\/v\/[0-9a-f]{12}\//.test(old.url) && !files.includes(old.url)) await shelf.delete(old);
      })().catch(() => {}));
    }
    return response;
  } catch (error) {
    const kept = await lookup(store, key);
    if (kept) return kept;
    throw error;
  }
}
/** Un fichier de l'interface : son adresse porte sa version, la copie vaut donc l'original. */
async function asset(event) {
  const store = open(SHELL), kept = await lookup(store, event.request.url);
  if (kept) return kept;
  const response = await fetch(event.request);
  if (response.ok) event.waitUntil(keep(store, event.request.url, response.clone()));
  return response;
}
/** Une icône ou le manifeste : le réseau, sinon la copie. */
async function plain(event) {
  const store = open(SHELL);
  try {
    const response = await online(event.request);
    if (response.ok) event.waitUntil(keep(store, event.request.url, response.clone()));
    return response;
  } catch (error) {
    const kept = await lookup(store, event.request.url);
    if (kept) return kept;
    throw error;
  }
}
const json = (value, saved = Date.now()) => new Response(typeof value === 'string' ? value : JSON.stringify(value), { headers: { 'Content-Type': 'application/json', 'X-Lookout-Saved': String(saved) } });
// L'ouverture de la page demande tout à la fois : chaque partie est gardée à sa place, comme si elle avait été demandée seule.
const PARTS = { auth: '/api/auth/state', config: '/api/config', about: '/api/about', sharedKeys: '/api/shared-keys' };
async function start(event, url) {
  const store = open(KEPT), at = (path) => url.origin + path;
  try {
    const response = await online(event.request);
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(copy.json().then(async (all) => {
        if (!all.auth?.user) return caches.delete(KEPT);   // plus connecté : rien ne reste
        for (const [part, path] of Object.entries(PARTS)) if (all[part]) await keep(store, at(path), json(all[part]));
        for (const [id, payload] of Object.entries(all.sections ?? {})) if (!UNKEPT.has(payload.kind)) await keep(store, at(`/api/section/${encodeURIComponent(id)}`), json(payload));
      }).catch(() => {}));
    } else if (response.status === 401) event.waitUntil(caches.delete(KEPT).catch(() => {}));
    return response;
  } catch (error) {
    const out = { sections: {} };
    let saved = Infinity;
    for (const [part, path] of Object.entries(PARTS)) {
      const kept = await lookup(store, at(path));
      if (!kept) { if (part === 'sharedKeys') { out[part] = {}; continue; } throw error; }
      out[part] = await kept.json();
      saved = Math.min(saved, Number(kept.headers.get('X-Lookout-Saved')) || 0);
    }
    return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json', 'X-Lookout-Offline': String(saved) } });
  }
}
/** Des données : celles du serveur, dont on garde copie ; à défaut, la copie, marquée de l'heure où elle a été prise. */
async function data(event, url) {
  const store = open(KEPT), key = url.origin + url.pathname, whole = url.searchParams.has('all');   // toute la liste (« Tout voir ») : la copie garde celle de la carte
  try {
    const response = await online(event.request);
    if (response.headers.get('X-Lookout-Copie') === 'non') event.waitUntil(store.then((shelf) => shelf?.delete(key)).catch(() => {}));   // le serveur ne veut pas que cela reste ici
    else if (response.ok && !whole) {
      const copy = response.clone();
      event.waitUntil(copy.text().then((text) => keep(store, key, json(text))).catch(() => {}));
    } else if (response.status === 401) event.waitUntil(caches.delete(KEPT).catch(() => {}));   // plus connecté : rien ne reste
    return response;
  } catch (error) {
    const kept = await lookup(store, key);
    if (!kept) throw error;
    let text = await kept.text();
    // Rien ne sera mis à jour tout de suite : la page reviendra voir dans une minute.
    if (url.pathname.startsWith('/api/section/')) { try { text = JSON.stringify({ ...JSON.parse(text), refreshing: false, nextUpdateAt: Date.now() + 60e3 }); } catch { /* telle quelle */ } }
    return new Response(text, { headers: { 'Content-Type': 'application/json', 'X-Lookout-Offline': kept.headers.get('X-Lookout-Saved') ?? '0' } });
  }
}

if (new URL(self.location).searchParams.has('copie')) {
  self.addEventListener('fetch', (event) => {
    const { request } = event, url = new URL(request.url), root = new URL(self.registration.scope).pathname;
    if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('X-View-As')) return;
    const path = url.pathname;
    if (request.mode === 'navigate') { if (path === root || path === `${root}index.html`) event.respondWith(page(event)); }
    else if (/^\/v\/[0-9a-f]{12}\//.test(path)) event.respondWith(asset(event));
    else if (/^\/(lookout-[\w-]+\.png|manifest\.webmanifest)$/.test(path)) event.respondWith(plain(event));
    else if (path === `${root}api/start`) event.respondWith(start(event, url));
    else if (DATA.test(path)) event.respondWith(data(event, url));
  });
}
