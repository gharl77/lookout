// Widget de l'iPhone : le rendez-vous choisi (lib/widget.js), le script de Scriptable (public/scriptable.txt), la route /widget et sa clé.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { nextEvent } from '../lib/widget.js';
import { startLookout } from './fixtures/serveur.mjs';

const ZONE = 'America/Toronto', at = (text) => Date.parse(text);
const timed = (title, start, end) => ({ title, start: at(start), end: at(end), allDay: false });
const whole = (title, first, after) => ({ title, start: at(`${first}T00:00:00Z`), end: at(`${after}T00:00:00Z`), allDay: true });

test('le prochain rendez-vous : ni fini, ni un match, et pas caché par une journée entière', () => {
  const day = whole('Congé', '2026-12-16', '2026-12-17'), dentist = timed('Dentiste', '2026-12-16T19:00:00Z', '2026-12-16T20:00:00Z'), tomorrow = timed('Réunion', '2026-12-17T14:00:00Z', '2026-12-17T15:00:00Z');
  const noon = at('2026-12-16T17:00:00Z'), evening = at('2026-12-17T01:30:00Z');   // midi, puis 20 h 30, à Toronto
  assert.equal(nextEvent([day, dentist, tomorrow], ZONE, noon).title, 'Dentiste');
  assert.equal(nextEvent([day, tomorrow], ZONE, noon).title, 'Congé');
  // À 20 h 30, il est déjà le 17 en temps universel : le congé du 16 n'est pas fini pour autant.
  assert.equal(nextEvent([day, dentist, tomorrow], ZONE, evening).title, 'Congé');
  assert.equal(nextEvent([day, tomorrow], ZONE, at('2026-12-17T06:00:00Z')).title, 'Réunion');
  assert.equal(nextEvent([{ ...dentist, game: true }], ZONE, noon), null);
  assert.equal(nextEvent(undefined, undefined, noon), null);
});

const SCRIPT = fs.readFileSync(new URL('../public/scriptable.txt', import.meta.url), 'utf8');
/** Exécute le script avec de faux objets de Scriptable. Renvoie { texts, request, widget }. */
async function runScript(answer, { now, script = SCRIPT, family = 'medium' }) {
  const texts = [], asked = {};
  class Block { addText(text) { texts.push(text); return {}; } addStack() { return new Block(); } addSpacer() {} centerAlignContent() {} setPadding() {} }
  class FakeDate extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
  class Request { constructor(url) { asked.url = url; } async loadJSON() { asked.headers = this.headers; if (answer instanceof Error) throw answer; return answer; } }
  let shown = null;
  const context = { config: { widgetFamily: family, runsInWidget: true }, ListWidget: Block, Color: class {}, Font: { systemFont() {} }, Request, Date: FakeDate,
    Data: { fromString: (text) => ({ toBase64String: () => Buffer.from(text).toString('base64') }) }, Script: { setWidget(w) { shown = w; }, complete() {} } };
  await vm.runInNewContext(`(async () => {${script}\n})()`, context);
  return { texts, asked, shown };
}
const local = (...parts) => new Date(...parts).getTime();   // l'iPhone raisonne à son heure
const reply = (next, lang = 'fr') => ({ lang, open: 'https://lookout.test', headlines: [{ title: 'Une nouvelle' }], weather: { temperature: 3, condition: 'Couvert', high: 5, low: -2 }, next });

test('le script : le jour du rendez-vous est dit quand ce n’est pas aujourd’hui', async () => {
  const now = local(2026, 11, 16, 9, 0), line = async (next, lang) => (await runScript(reply({ title: 'Dentiste', allDay: false, ...next }, lang), { now })).texts.find((x) => x.includes('Dentiste'));
  assert.match(await line({ start: local(2026, 11, 16, 14, 30) }), /^14\D+30.* · Dentiste$/);
  assert.match(await line({ start: local(2026, 11, 17, 14, 30) }), /^Demain 14/);
  assert.match(await line({ start: local(2026, 11, 19, 14, 30) }), /^sam\.? 19 déc\.? 14/);
  assert.match(await line({ start: local(2026, 11, 16, 8, 30) }), /^En cours · /);
  assert.match(await line({ start: local(2026, 11, 17, 14, 30) }, 'en'), /^Tomorrow 2/);
  // Journée entière : une date à minuit UTC, la même dans tous les fuseaux.
  assert.equal(await line({ start: Date.UTC(2026, 11, 16), allDay: true }), 'Aujourd’hui · Dentiste');
  assert.equal(await line({ start: Date.UTC(2026, 11, 17), allDay: true }), 'Demain · Dentiste');
  assert.match(await line({ start: Date.UTC(2026, 11, 19), allDay: true }), /^sam\.? 19 déc\.? · Dentiste$/);
});

test('le script : clé dans l’en-tête, portail facultatif, panne dite', async () => {
  const now = local(2026, 11, 16, 9, 0), filled = SCRIPT.replace(/^const CLE = .*$/m, "const CLE = 'ma-cle';").replace(/^const PORTAIL = .*$/m, "const PORTAIL = 'a:b';");
  const { asked, texts, shown } = await runScript(reply(null), { now, script: filled, family: 'large' });
  assert.equal(asked.url, 'https://lookout.example.com/widget?n=7');
  assert.deepEqual({ ...asked.headers }, { 'X-Lookout-Key': 'ma-cle', Authorization: `Basic ${Buffer.from('a:b').toString('base64')}` });
  assert.ok(texts.includes('Une nouvelle') && shown);
  assert.ok((await runScript(new Error('réseau'), { now })).texts.some((x) => /ne répond pas/.test(x)));
  assert.ok((await runScript({ error: 'Clé inconnue / Unknown key' }, { now })).texts.includes('Clé inconnue / Unknown key'));
});

test('la route /widget : sa propre clé, qui n’ouvre rien d’autre', async (t) => {
  const rss = `<?xml version="1.0"?><rss version="2.0"><channel><title>Média</title>${[1, 2, 3].map((n) => `<item><title>Nouvelle numéro ${n}</title><link>http://127.0.0.1:1/${n}</link><pubDate>${new Date(Date.now() - n * 600e3).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;
  const { ask, post, fakePort } = await startLookout(t, { answer: (req) => (req.url === '/rss' ? { type: 'application/rss+xml', body: rss } : null) });
  const config = (await ask('/api/config')).body, page = config.pages[0].id;
  await ask('/api/config?replace=1', { method: 'PUT', body: { ...config, sections: [{ id: 'fil', kind: 'feed', title: 'Média', page, colorHex: '#336699', feed: { sources: [{ id: 's', name: 'Média', url: `http://127.0.0.1:${fakePort}/rss`, enabled: true }] } }] } });
  const widget = (headers, options = {}) => ask('/widget?n=2', { headers: { cookie: '', ...headers }, ...options });
  assert.equal((await widget({})).status, 401);
  assert.equal((await ask('/api/widget/key')).body.key, null);
  const mcp = (await post('/api/mcp/key', {})).body.made, key = (await post('/api/widget/key', {})).body.made;
  assert.match(key, /^lookout_widget_/);
  const { status, body } = await widget({ 'x-lookout-key': key });
  assert.equal(status, 200);
  assert.deepEqual(body.headlines.map((x) => x.title), ['Nouvelle numéro 1', 'Nouvelle numéro 2']);
  assert.deepEqual([body.weather, body.next], [null, null]);
  assert.equal((await widget({ authorization: `Bearer ${key}` })).status, 200);
  assert.equal((await widget({ 'x-lookout-key': key }, { method: 'POST' })).status, 405);
  // Chaque clé a son usage, et créer celle du widget n'a pas retiré celle de l'assistant.
  const rpc = (secret) => ask('/mcp', { method: 'POST', headers: { cookie: '', accept: 'application/json, text/event-stream', authorization: `Bearer ${secret}` }, body: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} } });
  assert.equal((await rpc(mcp)).status, 200);
  assert.equal((await rpc(key)).status, 401);
  assert.equal((await widget({ 'x-lookout-key': mcp })).status, 401);
  assert.equal((await ask('/api/config', { headers: { cookie: '', authorization: `Bearer ${key}` } })).status, 401);
  await post('/api/widget/key', { remove: true });
  assert.equal((await widget({ 'x-lookout-key': key })).status, 401);
  assert.equal((await rpc(mcp)).status, 200);
});
