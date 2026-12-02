// Chrome sans fenêtre, piloté par son protocole de débogage : pour les captures de la documentation et les essais de
// l'interface. Aucune dépendance ; `CHROME` donne le chemin du navigateur s'il n'est pas à un endroit habituel.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const PLACES = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ...['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].flatMap((name) => String(process.env.PATH ?? '').split(path.delimiter).map((dir) => path.join(dir, name)))];
export const chromePath = () => process.env.CHROME ?? PLACES.find((file) => fs.existsSync(file)) ?? null;

// Touches utiles : code et texte que Chrome attend pour chacune.
const KEYS = { Tab: ['Tab', 9], Enter: ['Enter', 13, '\r'], Escape: ['Escape', 27], ' ': ['Space', 32, ' '], ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40], Home: ['Home', 36], End: ['End', 35] };

/** Ouvre un Chrome neuf (profil temporaire). `base` : adresse dont les chemins donnés à `open` partent. */
export async function launchChrome({ base = '', port = 9333 } = {}) {
  const file = chromePath();
  if (!file) throw new Error('Chrome introuvable : indiquez son chemin dans la variable CHROME');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-chrome-'));
  const chrome = spawn(file, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run',
    '--disable-extensions', '--mute-audio', ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore' });
  const address = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 80 && !ready; i++) {
    try { await (await fetch(`${address}/json/version`)).json(); ready = true; } catch { await sleep(250); }
  }
  if (!ready) { chrome.kill(); throw new Error('Chrome ne répond pas'); }
  const target = await (await fetch(`${address}/json/new?about:blank`, { method: 'PUT' })).json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let next = 0;
  const waiting = new Map(), problems = [];
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') problems.push(message.params.args.map((x) => x.value ?? x.description ?? '').join(' '));
    if (!message.id || !waiting.has(message.id)) return;
    const { resolve, reject, timer } = waiting.get(message.id);
    clearTimeout(timer);
    waiting.delete(message.id);
    if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
  };
  // Une commande sans réponse au bout d'une minute et demie échoue, plutôt que de laisser l'essai attendre indéfiniment.
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++next, timer = setTimeout(() => { waiting.delete(id); reject(new Error(`Le navigateur ne répond pas : ${method}`)); }, 90e3);
    waiting.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
  await send('Page.enable');
  await send('Runtime.enable');

  const page = {
    send, problems,
    // Chrome finit d'écrire dans son profil temporaire en se fermant : le ménage attend un instant, sans insister.
    close: async () => { socket.close(); chrome.kill(); await sleep(1500); try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch { /* le système videra son dossier temporaire */ } },
    viewport: (width, height, scale = 1.5, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile }),
    async open(url, wait = 6000) { await send('Page.navigate', { url: base + url }); await sleep(wait); },
    /** Exécute du JavaScript dans la page et attend son résultat. */
    async run(expression) {
      const result = await send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    },
    /** Attend qu'une expression soit vraie dans la page. */
    async until(expression, what = expression, timeout = 10000) {
      for (const end = Date.now() + timeout; Date.now() < end; await sleep(80)) if (await page.run(`return ${expression}`).catch(() => false)) return;
      throw new Error(`Attendu en vain : ${what}`);
    },
    /** Frappe réelle d'une touche, comme au clavier. `modifiers` : 1 Alt, 2 Ctrl, 4 Cmd, 8 Maj. */
    async press(key, modifiers = 0) {
      const [code, number, text] = KEYS[key] ?? [/^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : '', key.toUpperCase().charCodeAt(0), key];
      const event = { key, code, windowsVirtualKeyCode: number, modifiers, ...(text && !(modifiers & 6) ? { text } : {}) };
      await send('Input.dispatchKeyEvent', { type: text && !(modifiers & 6) ? 'keyDown' : 'rawKeyDown', ...event });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
      await sleep(60);
    },
    async type(text) { await send('Input.insertText', { text }); await sleep(60); },
    /** Clic réel au milieu d'un élément, ou en un point donné ([x, y], en fraction de sa taille). */
    async click(selector, { at = [0.5, 0.5], button = 'left' } = {}) {
      const spot = await page.run(`const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); return [r.left + r.width * ${at[0]}, r.top + r.height * ${at[1]}];`);
      if (!spot) throw new Error(`Élément absent : ${selector}`);
      const event = { x: spot[0], y: spot[1], button, clickCount: 1 };
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...event, ...(type === 'mouseMoved' ? { button: 'none', clickCount: 0 } : {}) });
      await sleep(80);
    },
    async shot(file, { format = 'jpeg', quality = 84 } = {}) {
      const { data } = await send('Page.captureScreenshot', format === 'jpeg' ? { format, quality } : { format });
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
      return fs.statSync(file).size;
    },
  };
  return page;
}
