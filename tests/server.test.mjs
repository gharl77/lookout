// Le vrai serveur, lancé dans un processus à part : le portail du mot de passe global, le frein aux essais répétés,
// le fil de balado inconnu, l'ordre des sections et le port déjà pris.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const USER = 'gardien', PASSWORD = 'mot-de-passe-du-portail';
const children = new Set(), folders = new Set();

// Aucun processus enfant ne survit au test, même après une assertion ratée ou une interruption.
function cleanUp() {
  for (const child of children) if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  for (const folder of folders) fs.rmSync(folder, { recursive: true, force: true });
  folders.clear();
}
after(cleanUp);
process.once('exit', cleanUp);

/** Un port libre : on écoute sur le port 0, on note celui reçu, on le rend. */
async function freePort() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => probe.once('error', reject).listen(0, resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

/** Lance server.js avec un dossier de données neuf. Renvoie { child, port, output, exited }. */
async function launch({ password = '', port } = {}) {
  port ??= await freePort();
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-serveur-'));
  folders.add(data);
  const env = { ...process.env, DATA_DIR: data, PORT: String(port) };
  // Le processus enfant ne doit pas se croire lancé par le gestionnaire de tests, ni hériter d'un mot de passe.
  for (const name of ['NODE_TEST_CONTEXT', 'NODE_OPTIONS', 'LOOKOUT_PASSWORD', 'LOOKOUT_USER']) delete env[name];
  if (password) Object.assign(env, { LOOKOUT_USER: USER, LOOKOUT_PASSWORD: password });
  const child = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.add(child);
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  const exited = new Promise((resolve) => child.once('exit', (code) => resolve(code)));
  return { child, port, exited, get output() { return output; } };
}

/** Attend que le serveur réponde à /healthz (ou échoue tout de suite s'il s'arrête). */
async function ready(server, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (server.child.exitCode !== null) throw new Error(`le serveur s'est arrêté (code ${server.child.exitCode}) :\n${server.output}`);
    try { if ((await ask(server.port, '/healthz')).status === 200) return server; } catch { /* pas encore à l'écoute */ }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`le serveur ne répond pas après ${timeout} ms :\n${server.output}`);
}

async function stop(server) {
  if (server.child.exitCode === null && server.child.signalCode === null) server.child.kill('SIGKILL');
  await server.exited;
}

/** Requête HTTP brute (en-têtes envoyés tels quels). Renvoie { status, headers, body }. */
function ask(port, pathname, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: pathname, method, headers, agent: false, timeout: 10000 }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: text }));
    });
    req.on('timeout', () => req.destroy(new Error(`délai dépassé : ${method} ${pathname}`)));
    req.on('error', reject);
    req.end(body);
  });
}
const basic = (user, password) => 'Basic ' + Buffer.from(`${user}:${password}`).toString('base64');

test('mot de passe global : le portail, son frein et le fil de balado inconnu', async (t) => {
  const server = await ready(await launch({ password: PASSWORD }));
  t.after(() => stop(server));
  const good = { Authorization: basic(USER, PASSWORD) }, bad = { Authorization: basic(USER, 'mauvais') };

  await t.test('sans en-tête : 401 et demande du mot de passe', async () => {
    const response = await ask(server.port, '/');
    assert.equal(response.status, 401);
    assert.match(response.headers['www-authenticate'] ?? '', /^Basic realm="Lookout"/);
  });
  await t.test('/healthz répond sans mot de passe', async () => {
    assert.equal((await ask(server.port, '/healthz')).status, 200);
  });
  await t.test('le bon mot de passe ouvre le portail', async () => {
    assert.notEqual((await ask(server.port, '/', { headers: good })).status, 401);
  });
  await t.test('un en-tête aux octets non ASCII est refusé (401, pas 500)', async () => {
    // Octets UTF-8 envoyés tels quels : chaque octet devient un caractère latin-1 côté serveur.
    const raw = Buffer.from(`Basic ${USER}:mötdepàsse€`, 'utf8').toString('latin1');
    assert.equal((await ask(server.port, '/', { headers: { Authorization: raw } })).status, 401);
  });
  await t.test('un fil de balado au jeton inconnu : 404', async () => {
    const token = crypto.randomBytes(16).toString('hex');
    assert.equal((await ask(server.port, `/balado/${token}/flux.xml`, { headers: good })).status, 404);
  });
  await t.test('vingt mauvais essais, puis le vingt et unième : 429 avec Retry-After', async () => {
    assert.notEqual((await ask(server.port, '/', { headers: good })).status, 401);   // essai réussi : le compte repart de zéro
    for (let i = 1; i <= 20; i++) assert.equal((await ask(server.port, '/', { headers: bad })).status, 401, `essai ${i}`);
    const blocked = await ask(server.port, '/', { headers: bad });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers['retry-after']) > 0, `Retry-After : ${blocked.headers['retry-after']}`);
    // L'adresse est en attente : même le bon mot de passe attend.
    assert.equal((await ask(server.port, '/', { headers: good })).status, 429);
    assert.equal((await ask(server.port, '/healthz')).status, 200);
  });
});

test('mot de passe global : une clé « Bearer » ne compte pas comme un essai', async (t) => {
  const server = await ready(await launch({ password: PASSWORD }));   // nouveau processus, frein neuf
  t.after(() => stop(server));
  for (let i = 1; i <= 30; i++) assert.equal((await ask(server.port, '/', { headers: { Authorization: 'Bearer x' } })).status, 401, `requête ${i}`);
  assert.equal((await ask(server.port, '/', { headers: { Authorization: basic(USER, 'mauvais') } })).status, 401);
  assert.notEqual((await ask(server.port, '/', { headers: { Authorization: basic(USER, PASSWORD) } })).status, 401);
});

test('sans mot de passe global : un identifiant répété dans « order » ne garde la section qu’une fois', async (t) => {
  const server = await ready(await launch());
  t.after(() => stop(server));
  const json = (body) => ({ 'X-Requested-With': 'lookout', 'Content-Type': 'application/json', ...(body ?? {}) });
  const setup = await ask(server.port, '/api/auth/setup', { method: 'POST', headers: json(), body: JSON.stringify({ name: 'Admin de test', password: 'motdepasse-de-test' }) });
  assert.equal(setup.status, 200, setup.body);
  const cookie = String(setup.headers['set-cookie']?.[0] ?? '').split(';')[0];
  assert.ok(cookie, 'aucun témoin de session');
  const headers = json({ Cookie: cookie });

  const config = JSON.parse((await ask(server.port, '/api/config', { headers })).body);
  const id = config.sections[0]?.id;
  assert.ok(id, 'aucune section par défaut');
  const saved = await ask(server.port, '/api/config', { method: 'PUT', headers,
    body: JSON.stringify({ revision: config.revision, sections: [], order: Array(500).fill(id) }) });
  assert.equal(saved.status, 200, saved.body);
  const stored = JSON.parse((await ask(server.port, '/api/config', { headers })).body);
  assert.deepEqual(stored.sections.map((s) => s.id).filter((x) => x === id), [id]);
});

test('un port déjà pris : le second serveur s’arrête avec le code 1', async (t) => {
  const first = await ready(await launch());
  t.after(() => stop(first));
  const second = await launch({ port: first.port });
  t.after(() => stop(second));
  let timer;
  const code = await Promise.race([second.exited, new Promise((resolve) => { timer = setTimeout(resolve, 5000, 'toujours en marche'); })]);
  clearTimeout(timer);
  assert.equal(code, 1, second.output);
  assert.match(second.output, /Écoute impossible/);
});
