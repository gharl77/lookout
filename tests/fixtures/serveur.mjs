// Un vrai serveur Lookout dans un processus à part, sur un dossier de données neuf, avec de faux services (fils, Claude, voix, courriel).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const listen = (server) => new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', () => resolve(server.address().port)));

/** `t` : le test, à la fin duquel tout s'arrête. `answer(req, texte)` : réponse des faux services, { type, body }, ou rien (404). */
export async function startLookout(t, { answer = () => null, env: extra = {} } = {}) {
  const fake = http.createServer((req, res) => {
    let text = '';
    req.on('data', (chunk) => { text += chunk; });
    req.on('end', async () => {
      const found = await answer(req, text);
      res.writeHead(found ? 200 : 404, { 'content-type': found?.type ?? 'application/json' });
      res.end(found ? (typeof found.body === 'string' ? found.body : JSON.stringify(found.body)) : '');
    });
  });
  const fakePort = await listen(fake), probe = net.createServer(), port = await listen(probe);
  await new Promise((resolve) => probe.close(resolve));
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-routes-'));
  const env = { ...process.env, DATA_DIR: data, PORT: String(port), TZ: 'America/Toronto', ANTHROPIC_BASE_URL: `http://127.0.0.1:${fakePort}`, GOOGLE_TTS_BASE_URL: `http://127.0.0.1:${fakePort}`, ...extra };
  for (const name of ['NODE_TEST_CONTEXT', 'NODE_OPTIONS', 'LOOKOUT_PASSWORD', 'LOOKOUT_USER']) if (!(name in extra)) delete env[name];
  const child = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '', cookie = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { output += chunk; });
  const kill = () => child.kill('SIGKILL');
  process.once('exit', kill);
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) { const gone = new Promise((resolve) => child.once('exit', resolve)); kill(); await gone; }
    process.off('exit', kill);
    fake.closeAllConnections();
    await new Promise((resolve) => fake.close(resolve));
    fs.rmSync(data, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${base}/healthz`)).ok) break; } catch { /* pas encore à l'écoute */ }
    if (i > 300 || child.exitCode !== null) throw new Error(`le serveur ne répond pas :\n${output}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  /** Demande de la page. Renvoie { status, body }. */
  const ask = async (route, { method = 'GET', body, headers = {} } = {}) => {
    const response = await fetch(base + route, { method, headers: { 'x-requested-with': 'lookout', ...(cookie ? { cookie } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    const set = response.headers.getSetCookie();
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    const text = await response.text();
    try { return { status: response.status, body: JSON.parse(text) }; } catch { return { status: response.status, body: text }; }
  };
  const post = (route, body) => ask(route, { method: 'POST', body });
  await post('/api/auth/setup', { name: 'essai', password: 'mot-de-passe-essai-1234' });
  return { base, data, fakePort, ask, post, get output() { return output; } };
}
