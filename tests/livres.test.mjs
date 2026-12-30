// Deux routes sur le vrai serveur : le livre EPUB (téléchargé ou envoyé par courriel) et le balado d'une seule nouvelle.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { startLookout } from './fixtures/serveur.mjs';
import { dayIn } from '../public/shared.js';

/** Faux serveur de courriel : garde les messages reçus. */
async function mailbox(t) {
  const received = [], sockets = new Set();
  const smtp = net.createServer((socket) => {
    sockets.add(socket);
    let message = null;
    socket.write('220 essai\r\n');
    socket.on('error', () => {});
    socket.on('data', (chunk) => {
      if (message !== null) {
        message += chunk;
        if (!message.endsWith('\r\n.\r\n')) return;
        received.push(message);
        message = null;
        return void socket.write('250 ok\r\n');
      }
      for (const line of String(chunk).split('\r\n').filter(Boolean)) {
        if (/^DATA/i.test(line)) { message = ''; socket.write('354 go\r\n'); } else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n'); else socket.write('250 ok\r\n');
      }
    });
  });
  const port = await new Promise((resolve) => smtp.listen(0, '127.0.0.1', () => resolve(smtp.address().port)));
  t.after(() => { for (const socket of sockets) socket.destroy(); return new Promise((resolve) => smtp.close(resolve)); });
  return { port, received };
}

test('le livre EPUB : téléchargé, envoyé, en série, et ses refus', async (t) => {
  const { ask, post, data } = await startLookout(t), { port, received } = await mailbox(t);
  // Le texte d'un article gardé, là où le serveur le range (il refuse de lire une page du réseau local).
  await ask('/api/config');   // le dossier du profil existe dès sa première lecture
  const texts = path.join(data, 'profiles', fs.readdirSync(path.join(data, 'profiles'))[0], 'texts');
  fs.mkdirSync(texts, { recursive: true });
  fs.writeFileSync(path.join(texts, `${crypto.createHash('sha256').update('a1').digest('hex').slice(0, 24)}.json`), JSON.stringify({ title: 'Neige', blocks: [{ type: 'p', text: 'La neige tombe.' }] }));
  const item = { id: 'a1', url: 'http://127.0.0.1:1/a1', title: 'Neige sur Québec', source: 'Média' }, missing = { id: 'a2', url: 'http://127.0.0.1:1/a2', title: 'Sans texte' };
  const { status, body } = await post('/api/epub', { items: [item, missing] });
  assert.equal(status, 200);
  assert.deepEqual([body.name, body.count, body.skipped], ['neige-sur-quebec.epub', 1, ['Sans texte']]);
  assert.equal(Buffer.from(body.data, 'base64').toString('latin1', 38, 58), 'application/epub+zip');
  assert.match((await post('/api/epub', { items: [item], part: { n: 2, of: 3 } })).body.name, /^lookout-\d{4}-\d\d-\d\d-2\.epub$/);
  assert.equal((await post('/api/epub', { items: [item], part: { n: 9, of: 3 } })).body.name, 'neige-sur-quebec.epub');
  const refusal = async (value) => { const answer = await post('/api/epub', value); assert.equal(answer.status, 400); return answer.body.error; };
  assert.match(await refusal({ items: [] }), /Aucun article/);
  assert.match(await refusal({ items: [missing] }), /Aucun de ces articles/);
  assert.match(await refusal({ items: [item], send: true }), /n'est pas configuré/);
  await ask('/api/shared-keys', { method: 'PUT', body: { smtpHost: '127.0.0.1', smtpPort: String(port), smtpSecurity: 'none', smtpFrom: 'lookout@example.test' } });
  assert.match(await refusal({ items: [item], send: true }), /adresse de votre liseuse/);
  const config = (await ask('/api/config')).body;
  await ask('/api/config?replace=1', { method: 'PUT', body: { ...config, general: { ...config.general, readerEmail: ' liseuse@example.test ' } } });
  assert.deepEqual((await post('/api/epub', { items: [item], send: true })).body, { sent: true, to: 'liseuse@example.test', count: 1, skipped: [] });
  assert.equal(received.length, 1);
  assert.match(received[0], /^To: <liseuse@example\.test>/m);
  assert.match(received[0], /filename="neige-sur-quebec\.epub"/);
});

test('le balado d’une seule nouvelle : ses médias, sa consigne, son titre', async (t) => {
  const prompts = [], frame = Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x00]), Buffer.alloc(413)]);
  const { ask, post, fakePort } = await startLookout(t, { answer(req, text) {
    if (/^\/[ab]$/.test(req.url)) return { type: 'application/rss+xml', body: `<?xml version="1.0"?><rss version="2.0"><channel><title>Média ${req.url[1]}</title><item><title>Tempête de neige paralyse Montréal</title><link>http://media-${req.url[1]}.invalid/neige</link><pubDate>${new Date(Date.now() - 600e3).toUTCString()}</pubDate><description>Une forte tempête paralyse Montréal.</description></item></channel></rss>` };
    if (req.url === '/v1/messages') {
      const { system, model } = JSON.parse(text), said = typeof system === 'string' ? system : JSON.stringify(system);
      prompts.push(said);
      const host = /hosts?, ([A-Za-zÀ-ÿ]+)/.exec(said)?.[1] ?? 'Aoede';
      return { body: { content: [{ type: 'text', text: JSON.stringify({ title: 'Montréal sous la neige', segments: [{ article: 0, lines: [{ host, text: 'Bonjour.' }, { host, text: 'Voici la nouvelle.' }] }] }) }], model, usage: { input_tokens: 1, output_tokens: 1 }, stop_reason: 'end_turn' } };
    }
    if (req.url === '/v1/text:synthesize') return { body: { audioContent: Buffer.concat(Array(20).fill(frame)).toString('base64') } };
    return null;
  } });
  await ask('/api/shared-keys', { method: 'PUT', body: { anthropicKey: 'sk-ant-essai', googleTtsKey: 'essai' } });
  const config = (await ask('/api/config')).body, page = config.pages[0].id;
  const feed = (who) => ({ id: `s${who}`, kind: 'feed', title: `Média ${who}`, page, colorHex: '#336699', feed: { sources: [{ id: `f${who}`, name: `Média ${who}`, url: `http://127.0.0.1:${fakePort}/${who}`, enabled: true }] } });
  await ask('/api/config?replace=1', { method: 'PUT', body: { ...config, sections: [feed('a'), feed('b')] } });
  const [a, b] = [(await ask('/api/section/sa')).body.articles[0], (await ask('/api/section/sb')).body.articles[0]];
  assert.equal((await post('/api/podcast/story', {})).status, 400);
  assert.equal((await post('/api/podcast/story', { id: a.id, members: [{ section: 'sa', id: a.id }] })).status, 400);   // un seul média : pas de quoi comparer
  assert.equal(prompts.length, 0, 'rien n’est payé pour une demande refusée');
  const episode = await post('/api/podcast/story', { id: a.id, members: [{ section: 'sa', id: a.id }, { section: 'sb', id: b.id }] });
  assert.equal(episode.status, 200);
  assert.deepEqual([episode.body.kind, episode.body.articles.length], ['story', 2]);
  let last;
  for (let i = 0; i < 100; i++) { last = (await ask('/api/podcast')).body.episodes[0]; if (last.status !== 'working') break; await new Promise((resolve) => setTimeout(resolve, 100)); }
  assert.deepEqual([last.status, last.title], ['ready', 'Une nouvelle : Montréal sous la neige']);
  assert.match(prompts[0], /same story/);
});

test('le livre de plusieurs articles porte la date d’ici, pas celle de Greenwich', async (t) => {
  // Un fuseau où, à cette heure-ci, la date n'est pas celle de Greenwich.
  const zone = new Date().getUTCHours() >= 12 ? 'Pacific/Kiritimati' : 'Etc/GMT+12';
  const { ask, post, data } = await startLookout(t, { env: { TZ: zone } });
  await ask('/api/config');
  const texts = path.join(data, 'profiles', fs.readdirSync(path.join(data, 'profiles'))[0], 'texts');
  fs.mkdirSync(texts, { recursive: true });
  for (const id of ['a1', 'a2']) fs.writeFileSync(path.join(texts, `${crypto.createHash('sha256').update(id).digest('hex').slice(0, 24)}.json`), JSON.stringify({ title: id, blocks: [{ type: 'p', text: 'Texte.' }] }));
  const items = ['a1', 'a2'].map((id) => ({ id, url: `http://127.0.0.1:1/${id}`, title: `Article ${id}`, source: 'Média' }));
  const before = dayIn(Date.now(), zone), { body } = await post('/api/epub', { items }), after = dayIn(Date.now(), zone);
  assert.ok([`lookout-${before}.epub`, `lookout-${after}.epub`].includes(body.name), body.name);
  assert.ok([`lookout-${before}-2.epub`, `lookout-${after}-2.epub`].includes((await post('/api/epub', { items, part: { n: 2, of: 3 } })).body.name));
});
