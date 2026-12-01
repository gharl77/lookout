// Lookout — service worker : notifications et, si la page le demande (sw.js?copie=1), lecture hors connexion.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// --- Notifications ---
// Pastille de l'icône : ce qui a été annoncé depuis la dernière visite. La page la remet à zéro en s'ouvrant.
async function addToBadge(count) {
  if (!self.navigator.setAppBadge) return;
  const store = await caches.open('lookout-pastille'), before = Number(await (await store.match('/pastille'))?.text()) || 0, now = before + count;
  await store.put('/pastille', new Response(String(now)));
  await self.navigator.setAppBadge(now);
}

self.addEventListener('push', (event) => {
  let message = {};
  try { message = event.data?.json() ?? {}; } catch { /* message illisible : on affiche une notification générique */ }
  // Chaque message reçu doit afficher une notification, sinon le système retire l'autorisation (iPhone).
  const shown = self.registration.showNotification(message.title || 'Lookout', {
    body: message.body || '', tag: message.tag, icon: new URL('lookout-180.png', self.location).href,
    badge: new URL('lookout-180.png', self.location).href, data: { url: message.url || self.registration.scope } });
  event.waitUntil(Promise.all([shown, message.badge === false ? null : addToBadge(message.count || 1).catch(() => {})]));
});

// Un toucher sur la notification ouvre l'article annoncé ; sans article (alerte météo, match), il ramène à
// Lookout (fenêtre déjà ouverte, sinon nouvelle).
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const scope = self.registration.scope, url = event.notification.data?.url ?? scope;
  if (!url.startsWith(scope)) return event.waitUntil(self.clients.openWindow(url));
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
    const open = windows.find((w) => w.url.startsWith(scope));
    return open ? open.focus() : self.clients.openWindow(url);
  }));
});

// --- Lecture hors connexion ---
// Une copie de l'interface et des dernières données sert quand le serveur ne répond pas, et seulement alors : le réseau passe
// toujours en premier, pour ne jamais resservir une ancienne version. La page ne demande pas cette copie si un mot de passe
// global protège l'installation (le navigateur ne pourrait plus le redemander) ou si la personne n'en veut pas.
const SHELL = 'lookout-interface', KEPT = 'lookout-donnees', WAIT_MS = 6000;
const DATA = /^\/api\/(config|read|saved|history|shared-keys|about|auth\/state|section\/[^/]+)$/;

/** Le serveur, s'il répond à temps. Une passerelle qui annonce qu'il est absent (502, 503, 504) compte comme une absence. */
async function online(request, wait = WAIT_MS) {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), wait);
  try {
    const response = await fetch(request, { signal: controller.signal });
    if (response.status >= 502 && response.status <= 504) throw new TypeError('absent');
    return response;
  } finally { clearTimeout(timer); }
}

/** La page : celle du serveur, dont on garde une copie avec tous ses fichiers ; à défaut, la copie. */
async function page(event) {
  const store = await caches.open(SHELL), key = self.registration.scope;
  try {
    const response = await online(event.request);
    if (response.ok && /text\/html/.test(response.headers.get('Content-Type') ?? '')) {
      const copy = response.clone();
      event.waitUntil((async () => {
        const html = await copy.text(), files = [...new Set(html.match(/v\/[0-9a-f]{12}\/[\w.-]+/g) ?? [])].map((f) => new URL(f, key).href);
        await store.put(key, new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': copy.headers.get('Content-Security-Policy') ?? '' } }));
        for (const file of files) if (!await store.match(file)) { const got = await fetch(file); if (got.ok) await store.put(file, got); }
        // Les fichiers des versions précédentes ne servent plus.
        for (const old of await store.keys()) if (/\/v\/[0-9a-f]{12}\//.test(old.url) && !files.includes(old.url)) await store.delete(old);
      })().catch(() => {}));
    }
    return response;
  } catch (error) {
    const kept = await store.match(key);
    if (kept) return kept;
    throw error;
  }
}
/** Un fichier de l'interface : son adresse porte sa version, la copie vaut donc l'original. */
async function asset(event) {
  const store = await caches.open(SHELL), kept = await store.match(event.request.url);
  if (kept) return kept;
  const response = await fetch(event.request);
  if (response.ok) event.waitUntil(store.put(event.request.url, response.clone()));
  return response;
}
/** Une icône ou le manifeste : le réseau, sinon la copie. */
async function plain(event) {
  const store = await caches.open(SHELL);
  try {
    const response = await online(event.request);
    if (response.ok) event.waitUntil(store.put(event.request.url, response.clone()));
    return response;
  } catch (error) {
    const kept = await store.match(event.request.url);
    if (kept) return kept;
    throw error;
  }
}
/** Des données : celles du serveur, dont on garde copie ; à défaut, la copie, marquée de l'heure où elle a été prise. */
async function data(event, url) {
  const store = await caches.open(KEPT), key = url.origin + url.pathname;
  try {
    const response = await online(event.request, 20000);
    if (response.headers.get('X-Lookout-Copie') === 'non') event.waitUntil(store.delete(key));   // le serveur ne veut pas que cela reste ici
    else if (response.ok) {
      const copy = response.clone();
      event.waitUntil(copy.text().then((text) => store.put(key, new Response(text, { headers: { 'Content-Type': 'application/json', 'X-Lookout-Saved': String(Date.now()) } }))).catch(() => {}));
    } else if (response.status === 401) event.waitUntil(caches.delete(KEPT));   // plus connecté : rien ne reste
    return response;
  } catch (error) {
    const kept = await store.match(key);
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
    else if (/^\/(lookout-\d+\.png|manifest\.webmanifest)$/.test(path)) event.respondWith(plain(event));
    else if (DATA.test(path)) event.respondWith(data(event, url));
  });
}
