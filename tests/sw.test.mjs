// Service worker : lecture hors connexion, contre un faux navigateur. Le temps y passe cent fois plus vite.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const SOURCE = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), SCOPE = 'https://lookout.test/', SPEED = 100;
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Le service worker, avec un réseau et un stockage au choix. `refuses` : le navigateur ne veut rien garder. */
function worker({ network, refuses = false }) {
  const shelves = new Map(), listeners = {}, log = [];
  const shelf = () => { const items = new Map(); return { items, match: async (key) => items.get(String(key?.url ?? key))?.clone(), put: async (key, response) => { items.set(String(key?.url ?? key), response); }, delete: async (key) => items.delete(String(key?.url ?? key)), keys: async () => [...items.keys()].map((url) => ({ url })) }; };
  const caches = { open: async (name) => { if (refuses) throw new Error('QuotaExceededError'); if (!shelves.has(name)) shelves.set(name, shelf()); return shelves.get(name); }, delete: async (name) => shelves.delete(name) };
  const self = { location: new URL(`${SCOPE}sw.js?copie=1`), registration: { scope: SCOPE }, addEventListener: (type, run) => { listeners[type] = run; }, navigator: {}, skipWaiting() {}, clients: { claim: async () => {} } };
  const fetch = async (request, { signal } = {}) => {
    const url = new URL(request?.url ?? request);
    log.push(url.pathname);
    const aborted = new Promise((_, reject) => { signal?.addEventListener('abort', () => reject(new DOMException('abandon', 'AbortError'))); });
    return Promise.race([network(url), aborted]);
  };
  vm.runInNewContext(SOURCE, { self, caches, fetch, URL, Response, AbortController, TypeError, Promise, JSON, String, Number, Set, RegExp, Date: { now: () => Date.now() * SPEED },
    setTimeout: (run, ms) => setTimeout(run, ms / SPEED), clearTimeout });
  /** Une requête de la page : la réponse, une fois terminé ce qui se fait en arrière-plan. */
  const ask = async (path, mode = 'cors') => {
    const waits = [];
    let answer;
    listeners.fetch({ request: { url: new URL(path, SCOPE).href, method: 'GET', mode, headers: new Headers() }, respondWith: (x) => { answer = x; }, waitUntil: (x) => waits.push(x) });
    const response = await answer;
    await Promise.all(waits);
    return response;
  };
  return { ask, shelves, log, kept: (name, path) => shelves.get(name)?.items.has(new URL(path, SCOPE).href) ?? false };
}
const json = (data, init = {}) => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json', ...init.headers }, status: init.status ?? 200 });
const html = () => new Response('<script src="v/0123456789ab/app.js"></script>', { headers: { 'Content-Type': 'text/html' } });
const never = () => new Promise(() => {});

test('hors connexion : la copie ne sert que si le serveur ne répond pas', async () => {
  let up = true;
  const w = worker({ network: async (url) => { if (!up) throw new TypeError('fetch failed'); return url.pathname === '/' ? html() : url.pathname.startsWith('/v/') ? new Response('js') : json({ n: 1 }); } });
  await w.ask('/', 'navigate');
  await w.ask('/api/config?tickets=a');
  await w.ask('/api/section/s1');
  assert.ok(w.kept('lookout-interface', '/') && w.kept('lookout-interface', '/v/0123456789ab/app.js') && w.kept('lookout-donnees', '/api/config'));
  up = false;
  assert.match(await (await w.ask('/', 'navigate')).text(), /app\.js/);
  const config = await w.ask('/api/config'), section = await (await w.ask('/api/section/s1')).json();
  assert.ok(Number(config.headers.get('X-Lookout-Offline')) > 0, 'la copie dit son heure');
  assert.deepEqual([(await config.json()).n, section.refreshing], [1, false]);
  await assert.rejects(w.ask('/api/section/jamais-vue'), /fetch failed/);
});

test('hors connexion : une source lente n’est pas une panne', async () => {
  let slow = null, alive = true;
  const w = worker({ network: async (url) => { if (url.pathname === '/healthz') { if (alive) return new Response('ok'); return never(); } if (slow !== null) await sleep(slow / SPEED); return json({ n: slow ?? 0 }); } });
  await w.ask('/api/section/s1');
  slow = 30000;
  const late = await w.ask('/api/section/s1');
  assert.deepEqual([late.headers.get('X-Lookout-Offline'), (await late.json()).n], [null, 30000], 'le serveur est là : on l’attend');
  // Le serveur ne répond plus du tout : la copie, au bout de quelques secondes.
  alive = false;
  slow = 250000;
  const started = Date.now(), copy = await w.ask('/api/section/s1');
  assert.ok(copy.headers.get('X-Lookout-Offline') && (Date.now() - started) * SPEED < 20000, `${(Date.now() - started) * SPEED} ms`);
  // Il se dit vivant, mais ne finit jamais : pas d'attente sans fin.
  alive = true;
  assert.ok((await w.ask('/api/section/s1')).headers.get('X-Lookout-Offline'));
});

test('hors connexion : passerelle en panne, déconnexion, données à ne pas garder', async () => {
  let answer = () => json({ n: 1 });
  const w = worker({ network: async () => answer() });
  await w.ask('/api/section/s1');
  answer = () => new Response('', { status: 502 });
  assert.ok((await w.ask('/api/section/s1')).headers.get('X-Lookout-Offline'));
  answer = () => json({}, { headers: { 'X-Lookout-Copie': 'non' } });
  await w.ask('/api/section/s1');
  assert.equal(w.kept('lookout-donnees', '/api/section/s1'), false);
  answer = () => json({}, { status: 401 });
  await w.ask('/api/config');
  assert.equal(w.shelves.has('lookout-donnees'), false, 'plus connecté : rien ne reste');
});

test('hors connexion : un navigateur qui refuse le stockage n’empêche pas d’ouvrir Lookout', async () => {
  const w = worker({ refuses: true, network: async (url) => (url.pathname === '/' ? html() : url.pathname.startsWith('/v/') ? new Response('js') : json({ n: 1 })) });
  assert.match(await (await w.ask('/', 'navigate')).text(), /app\.js/);
  assert.equal(await (await w.ask('/v/0123456789ab/app.js')).text(), 'js');
  assert.equal((await (await w.ask('/api/config')).json()).n, 1);
  assert.equal((await w.ask('/manifest.webmanifest')).status, 200);
});

// --- Version 2026.12.2 ---
test('ouverture : ce qu’elle demande d’un coup est gardé à sa place, et rendu de même sans connexion', async () => {
  let up = true, user = { id: 'u' };
  const all = () => ({ auth: { user }, config: { pages: [], sections: [{ id: 's1' }, { id: 's2' }] }, about: { version: '1' }, sharedKeys: {}, sections: { s1: { kind: 'feed', articles: [], updatedAt: 5 }, s2: { kind: 'mail', updatedAt: 5 } } });
  const w = worker({ network: async (url) => { if (!up) throw new TypeError('fetch failed'); return url.pathname === '/api/start' ? json(all()) : json({ n: 1 }); } });
  assert.equal((await (await w.ask('/api/start?page=p1')).json()).config.sections.length, 2);
  for (const path of ['/api/auth/state', '/api/config', '/api/about', '/api/section/s1']) assert.ok(w.kept('lookout-donnees', path), path);
  assert.equal(w.kept('lookout-donnees', '/api/section/s2'), false, 'les courriels ne restent pas sur l’appareil');
  up = false;
  const copy = await w.ask('/api/start?page=p1');
  assert.ok(Number(copy.headers.get('X-Lookout-Offline')) > 0);
  assert.equal((await copy.json()).config.sections[0].id, 's1');
  // Déconnecté entre-temps : plus rien ne reste.
  up = true;
  user = null;
  await w.ask('/api/start');
  assert.equal(w.shelves.has('lookout-donnees'), false);
});

/** Le service worker et ses notifications, devant de fausses fenêtres. */
function notified({ windows = [] } = {}) {
  const listeners = {}, shown = [], opened = [], posted = [], sent = [];
  const self = { location: new URL(`${SCOPE}sw.js`), registration: { scope: SCOPE, showNotification: async (title, options) => { shown.push({ title, ...options }); } }, addEventListener: (type, run) => { listeners[type] = run; }, navigator: {}, skipWaiting() {},
    clients: { claim: async () => {}, matchAll: async () => windows, openWindow: async (url) => { opened.push(url); } } };
  for (const win of windows) Object.assign(win, { focus: async () => { win.focused = true; }, postMessage: (m) => posted.push(m) });
  const fetch = async (url, options) => { sent.push([new URL(url).pathname, JSON.parse(options.body)]); return new Response('{}'); };
  vm.runInNewContext(SOURCE, { self, caches: { open: async () => { throw new Error('non'); }, delete: async () => true }, fetch, URL, Response, AbortController, TypeError, Promise, JSON, String, Number, Set, RegExp, Date, encodeURIComponent, setTimeout, clearTimeout });
  const run = async (type, event) => { const waits = []; listeners[type]({ ...event, waitUntil: (x) => waits.push(x) }); await Promise.all(waits); };
  return { shown, opened, posted, sent, push: (message) => run('push', { data: { json: () => message } }), click: () => run('notificationclick', { notification: { data: shown.at(-1).data, close() {} } }) };
}
const ARTICLE = { id: 'a', title: 'Un titre', link: 'https://journal.test/a' };

test('notification d’un article : ouvert dans Lookout ou sur son site, lu et dans l’historique', async () => {
  // Lookout ouvert, « Ouvrir les articles dans Lookout » : la fenêtre passe devant et l'ouvre.
  const here = notified({ windows: [{ url: `${SCOPE}` }] });
  await here.push({ title: 'Fil', url: ARTICLE.link, article: ARTICLE, section: 's1', here: true });
  await here.click();
  assert.deepEqual([JSON.parse(JSON.stringify(here.posted)), here.opened], [[{ type: 'ouvrir', article: ARTICLE, section: 's1' }], []]);
  // Lookout fermé : il s'ouvre sur l'article, donné dans l'ancre (elle ne part pas vers le serveur).
  const closed = notified();
  await closed.push({ title: 'Fil', url: ARTICLE.link, article: ARTICLE, section: 's1', here: true });
  await closed.click();
  assert.deepEqual(JSON.parse(decodeURIComponent(closed.opened[0].split('#ouvrir=')[1])), { article: ARTICLE, section: 's1' });
  // Sur son site : marqué comme lu et ajouté à l'historique.
  const site = notified();
  await site.push({ title: 'Fil', url: ARTICLE.link, article: ARTICLE, section: 's1', here: false });
  await site.click();
  assert.deepEqual([site.opened, site.sent], [[ARTICLE.link], [['/api/read', { add: ['a'] }], ['/api/history', { add: ARTICLE }]]]);
  // Une alerte, sans adresse : Lookout, dans sa fenêtre.
  const alert = notified({ windows: [{ url: `${SCOPE}` }] });
  await alert.push({ title: 'Alerte' });
  await alert.click();
  assert.deepEqual([alert.opened, alert.posted], [[], []]);
  assert.match(alert.shown[0].badge, /lookout-badge\.png$/);
});
