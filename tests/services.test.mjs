// Liens et services, courriels non lus : contre de faux serveurs locaux.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { fetchLinks, siteIcon, declaredIcons, expiresSoon } from '../lib/links.js';
import { fetchMail } from '../lib/inbox.js';
import { decodeHeader, senderName, mailboxName, mailServer, unreadIMAP } from '../lib/imap.js';
import { diffEvents } from '../lib/notify.js';
import { newSection, linkItem, mailAccount, imageItem, normalize, SECRET_MASK } from '../public/shared.js';
import { redact, restoreSecrets, addressedSecrets } from '../lib/secrets.js';

async function listen(t, server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections?.(); server.close(); });
  return server.address().port;
}
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');

test('liens : en ligne, en erreur, injoignable, port TCP ; ce qui n’est pas à surveiller ne l’est pas', async (t) => {
  const asked = [];
  const port = await listen(t, http.createServer((q, r) => { asked.push(q.url); if (q.url === '/panne') r.writeHead(503); else if (q.url === '/refus') r.writeHead(401); else if (q.url === '/ailleurs') r.writeHead(302, { Location: '/ici' }); r.end('ok'); }));
  const tcp = await listen(t, net.createServer((socket) => socket.end()));
  const base = `127.0.0.1:${port}`, items = [['ok', base], ['refus', `http://${base}/refus`], ['panne', `http://${base}/panne`], ['ailleurs', `http://${base}/ailleurs`], ['mort', 'http://127.0.0.1:1'], ['port', 'x'], ['laissé', base], ['coupé', base]].map(([name, url]) => ({ ...linkItem(name, url), id: name }));
  Object.assign(items[5], { url: 'https://exemple.test', checkURL: `tcp://127.0.0.1:${tcp}` });
  items[6].check = false;
  items[7].enabled = false;
  const { links, sourceErrors } = await fetchLinks({ check: true, items });
  assert.deepEqual(links.map((x) => [x.id, x.state, x.error ?? null]), [['ok', 'up', null], ['refus', 'up', null], ['panne', 'down', 'Erreur HTTP 503'], ['ailleurs', 'up', null], ['mort', 'down', 'Connexion refusée'], ['port', 'up', null]]);
  assert.deepEqual(Object.keys(sourceErrors), ['panne', 'mort']);
  assert.ok(links[0].ms >= 0 && asked.includes('/ici'));
  assert.deepEqual((await fetchLinks({ check: false, items })).links, []);
});

test('icône d’un site : celle qu’il annonce, sinon « favicon.ico » ; jamais autre chose qu’une image', async (t) => {
  assert.deepEqual(declaredIcons('<link rel="icon" href="/p.png" sizes="32x32"><link rel="apple-touch-icon" href="a.png"><link rel="icon" href="data:x"><link rel="mask-icon" href="m.svg"><link rel="stylesheet" href="s.css">', 'https://s.test/x/'), ['https://s.test/x/a.png', 'https://s.test/p.png']);
  const serve = (routes) => listen(t, http.createServer((q, r) => { const [type, body] = routes[q.url] ?? [null]; if (!type) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': type }); return r.end(body); }));
  const site = await serve({ '/': ['text/html', '<link rel="icon" href="/i.png">'], '/i.png': ['image/png', PNG] });
  assert.equal((await siteIcon(`127.0.0.1:${site}/page`)).type, 'image/png');
  const ico = await serve({ '/': ['text/html', '<p>'], '/favicon.ico': ['application/octet-stream', Buffer.from([0, 0, 1, 0, 1, 0])] });
  assert.equal((await siteIcon(`http://127.0.0.1:${ico}`)).type, 'image/x-icon');
  const none = await serve({ '/': ['text/html', '<link rel="icon" href="/x">'], '/x': ['text/html', '<script>'] });
  await assert.rejects(siteIcon(`http://127.0.0.1:${none}`));
});

test('icône d’un site : deux services d’une même machine ont chacun la leur ; un service éteint n’est pas oublié pour une semaine', async (t) => {
  const svg = (id) => ['image/svg+xml', `<svg id="${id}"/>`], home = (icon) => ['text/html', `<link rel="icon" href="${icon}">`];
  const serve = (routes) => listen(t, http.createServer((q, r) => { const [type, body] = routes[q.url] ?? [null]; if (!type) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': type }); return r.end(body); }));
  const port = await serve({ '/': home('/racine.svg'), '/racine.svg': svg('racine'), '/un/': home('un.svg'), '/un/un.svg': svg('un'), '/deux/': home('deux.svg'), '/deux/deux.svg': svg('deux'), '/trois/': ['text/html', '<p>'] });
  const icon = async (path) => /id="(\w+)"/.exec((await siteIcon(`http://127.0.0.1:${port}${path}`)).bytes.toString())[1];
  assert.deepEqual([await icon('/un/'), await icon('/deux/'), await icon('/trois/'), await icon('/')], ['un', 'deux', 'racine', 'racine']);
  // Éteint quand on l'ajoute, rallumé un peu plus tard.
  const gone = http.createServer(() => {}).listen(0, '127.0.0.1');
  await new Promise((resolve) => gone.once('listening', resolve));
  const free = gone.address().port, real = Date.now;
  t.after(() => { Date.now = real; });
  await new Promise((resolve) => gone.close(resolve));
  await assert.rejects(siteIcon(`http://127.0.0.1:${free}`), /Introuvable/);
  const back = http.createServer((q, r) => { const [type, body] = q.url === '/' ? home('/i.svg') : svg('revenu'); r.writeHead(200, { 'Content-Type': type }); r.end(body); }).listen(free, '127.0.0.1');
  await new Promise((resolve) => back.once('listening', resolve));
  t.after(() => { back.closeAllConnections(); back.close(); });
  await assert.rejects(siteIcon(`http://127.0.0.1:${free}`), /Introuvable/, 'pas redemandée à chaque affichage');
  Date.now = () => real() + 6 * 60e3;
  assert.match((await siteIcon(`http://127.0.0.1:${free}`)).bytes.toString(), /revenu/);
});

test('services : une panne est annoncée au deuxième contrôle manqué, son retour aussi', () => {
  const section = newSection('links'), memory = {}, prefs = { general: {} };
  Object.assign(section.links, { notify: true, items: [{ ...linkItem('NAS', 'nas:5000'), id: 'n' }, { ...linkItem('', 'https://a.test'), id: 'a' }] });
  const see = (n, a = 'up', extra = {}) => diffEvents(section, { links: [{ id: 'n', state: n, error: 'Connexion refusée', ...extra }, { id: 'a', state: a }] }, memory, prefs).map((e) => [e.title, e.body]);
  assert.deepEqual(see('up', 'down'), [], 'déjà en panne au départ');
  assert.deepEqual(see('down', 'down'), []);
  assert.deepEqual(see('down', 'down'), [['NAS ne répond plus', 'Connexion refusée']]);
  assert.deepEqual(see('down', 'down'), []);
  assert.deepEqual(see('up', 'up').map(([title]) => title), ['NAS répond de nouveau', 'https://a.test répond de nouveau']);
  assert.deepEqual(see('down'), []);
  assert.deepEqual(see('up'), [], 'un seul faux pas');
  // Un certificat : annoncé quand il va expirer, à trois jours de la fin, puis une fois expiré. Pas chaque jour.
  const told = [];
  for (let days = 10; days >= 1; days--) told.push(...see('warn', 'up', { days, note: `Certificat : expire dans ${days} j` }).map(([, body]) => body));
  assert.deepEqual(told, ['Certificat : expire dans 10 j', 'Certificat : expire dans 3 j']);
  assert.deepEqual(see('down'), []);
  assert.deepEqual(see('warn', 'up', { days: 1, note: 'Certificat : expire dans 1 j' }), [], 'un faux pas ne le fait pas redire');
  assert.deepEqual(see('warn', 'up', { expired: true, note: 'Certificat expiré' }), [['NAS', 'Certificat expiré']]);
  assert.deepEqual(see('up'), [], 'renouvelé');
  assert.equal(see('warn', 'up', { days: 9, note: 'Certificat : expire dans 9 j' }).length, 1, 'la fois suivante');
  // Les mêmes données, relues chaque minute par la surveillance, ne font pas un second contrôle manqué.
  const once = { links: [{ id: 'n', state: 'down', error: 'Connexion refusée' }], updatedAt: 1000 }, mind = {};
  diffEvents(section, { links: [{ id: 'n', state: 'up' }], updatedAt: 500 }, mind, prefs);
  for (let minute = 0; minute < 10; minute++) assert.deepEqual(diffEvents(section, once, mind, prefs), []);
  assert.deepEqual(diffEvents(section, { ...once, error: 'Panne de Lookout' }, mind, prefs), [], 'les données d’avant, reprises');
  assert.equal(diffEvents(section, { ...once, updatedAt: 2000 }, mind, prefs)[0].title, 'NAS ne répond plus');
  assert.deepEqual(diffEvents(section, { error: 'Panne', updatedAt: null }, mind, prefs), []);
  assert.equal(diffEvents(section, { links: [{ id: 'n', state: 'up' }], updatedAt: 3000 }, mind, prefs)[0].title, 'NAS répond de nouveau');
  section.links.notify = false;
  assert.deepEqual(see('down'), []);
});

test('services : un certificat de courte durée n’est signalé que s’il tarde à être renouvelé', () => {
  assert.deepEqual([[30, 90], [10.9, 90], [11, 90], [5, 6.7], [2.2, 6.7], [1.5, 6.7], [0, 6.7], [9, Infinity]].map(([days, span]) => expiresSoon({ days, span })), [false, true, false, false, false, true, true, true]);
});

test('en-têtes de courriel : mots encodés, suites, noms, dossiers accentués', () => {
  assert.equal(decodeHeader('=?UTF-8?B?w4l0w6k=?= =?UTF-8?Q?_=C3=A0_la_mer?='), 'Été à la mer');
  assert.equal(decodeHeader('=?iso-8859-1?Q?Caf=E9?= du\r\n coin'), 'Café du coin');
  assert.equal(decodeHeader('=?inconnu?Q?abc?='), 'abc');
  // Un caractère coupé entre deux mots encodés, et deux encodages qui se suivent.
  const bytes = Buffer.from('Réunion annulée');
  for (let cut = 1; cut < bytes.length; cut++) assert.equal(decodeHeader([bytes.subarray(0, cut), bytes.subarray(cut)].map((b) => `=?utf-8?B?${b.toString('base64')}?=`).join('\r\n ')), 'Réunion annulée');
  assert.equal(decodeHeader('Re: =?UTF-8?Q?caf=C3?= =?utf-8?Q?=A9?= =?iso-8859-1?Q?_=E9t=E9?= =?UTF-8?B?IMOg?= la mer'), 'Re: café été à la mer');
  assert.equal(senderName('"Tremblay, Alex" <a@b.ca>'), 'Tremblay, Alex');
  assert.equal(senderName('=?UTF-8?Q?Andr=C3=A9?= <a@b.ca>'), 'André');
  assert.equal(senderName('<a@b.ca>'), 'a@b.ca');
  assert.equal(mailboxName('Éléments & co'), '&AMk-l&AOk-ments &- co');
});

/** Faux serveur IMAP : répond à l'essentiel, note ce qu'on lui demande. */
function fakeIMAP(heard) {
  return net.createServer((socket) => {
    socket.write('* OK prêt\r\n');
    let rest = '';
    socket.on('error', () => {});
    socket.on('data', (d) => {
      rest += d;
      for (let i = rest.indexOf('\r\n'); i >= 0; i = rest.indexOf('\r\n')) {
        const [, tag, text] = /^(\S+) (.*)$/.exec(rest.slice(0, i)) ?? [];
        rest = rest.slice(i + 2);
        heard.push(text);
        const head = (from, subject) => `From: ${from}\r\nSubject: ${subject}\r\n\r\n`;
        if (/^LOGIN/.test(text)) socket.write(/"bon \\"mot\\""/.test(text) ? `${tag} OK\r\n` : `${tag} NO [AUTHENTICATIONFAILED] non\r\n`);
        else if (/^EXAMINE "INBOX"/.test(text)) socket.write(`* 9 EXISTS\r\n${tag} OK [READ-ONLY]\r\n`);
        else if (/^EXAMINE/.test(text)) socket.write(`${tag} NO inconnu\r\n`);
        else if (/^UID SEARCH/.test(text)) socket.write(`* SEARCH 3 7 12\r\n${tag} OK\r\n`);
        else if (/^UID FETCH/.test(text)) {
          const one = (uid, date, block) => `* ${uid} FETCH (UID ${uid} INTERNALDATE "${date}" BODY[HEADER.FIELDS (FROM SUBJECT DATE)] {${Buffer.byteLength(block)}}\r\n${block})\r\n`;
          const all = one(7, '30-Nov-2026 08:00:00 -0500', head('"Alex" <a@b.ca>', '=?UTF-8?B?w4l0w6k=?=')) + one(12, ' 1-Dec-2026 07:30:00 -0500', head('Caisse (x) {3}', 'Un objet\r\n replié')) + one(3, '29-Nov-2026 08:00:00 -0500', head('c@d.ca', ''));
          // En morceaux, pour que les passages littéraux soient coupés n'importe où.
          const bytes = Buffer.from(all);
          for (let k = 0; k < bytes.length; k += 37) socket.write(bytes.subarray(k, k + 37));
          socket.write(`${tag} OK\r\n`);
        } else socket.write(`${tag} OK\r\n`);
      }
    });
  });
}

test('courriels non lus par IMAP : comptés et lus sans rien modifier ; refus et dossier inconnu dits clairement', async (t) => {
  const heard = [], port = await listen(t, fakeIMAP(heard));
  const account = { ...mailAccount(), id: 'm', name: 'Maison', host: '127.0.0.1', port, security: 'none', user: 'alex', password: 'bon "mot"' };
  const { mail } = await fetchMail({ accounts: [account] });
  assert.equal(mail.unread, 3);
  assert.deepEqual(mail.messages.map((m) => [m.from, m.subject, m.account]), [['Caisse (x) {3}', 'Un objet replié', 'Maison'], ['Alex', 'Été', 'Maison'], ['c@d.ca', '', 'Maison']]);
  assert.equal(mail.messages[0].date, Date.parse('2026-12-01T07:30:00-05:00'));
  assert.ok(heard.every((x) => !/\bSTORE\b|\bSELECT\b|BODY\[/.test(x)), 'lecture seule');
  assert.ok(heard.includes('UID SEARCH UNSEEN UNDELETED'), 'un message effacé n’est pas à lire');
  const tries = () => heard.filter((x) => /^LOGIN .*mauvais/.test(x)).length;
  for (let i = 0; i < 3; i++) await assert.rejects(fetchMail({ accounts: [{ ...account, password: 'mauvais' }] }), /Connexion refusée/);
  assert.equal(tries(), 1, 'un mot de passe refusé n’est pas présenté de nouveau toutes les cinq minutes');
  await assert.rejects(fetchMail({ accounts: [{ ...account, password: 'mauvais' }] }, { fresh: true }), /Connexion refusée/);
  assert.equal(tries(), 2, 'sauf si la personne le demande');
  await assert.rejects(fetchMail({ accounts: [{ ...account, folder: 'Ailleurs' }] }), /Dossier introuvable : Ailleurs/);
  await assert.rejects(fetchMail({ accounts: [{ ...account, password: 'x"\r\nL2 DELETE INBOX' }] }), /manquant/);
  await assert.rejects(fetchMail({ accounts: [{ ...account, port: 1 }] }), /Connexion refusée par le serveur/);
  await assert.rejects(fetchMail({ accounts: [{ ...account, password: '' }] }), /Mot de passe manquant/);
  await assert.rejects(fetchMail({ accounts: [] }), /Ajoutez une boîte/);
  const two = await fetchMail({ accounts: [account, { ...account, id: 'z', port: 1 }] });
  assert.deepEqual([two.mail.accounts.length, Object.keys(two.sourceErrors)], [1, ['z']], 'une boîte en panne ne cache pas l’autre');
});

test('courriels non lus par IMAP : serveur tel qu’on le tape, refus passager, serveur qui se tait ou traîne', async (t) => {
  assert.deepEqual([['imap.test', 993], ['imap.test:143', 993], [' imaps://imap.test:994/ ', 993], ['192.168.1.5:143', 993], ['[::1]:143', 993], ['::1', 993]].map((x) => Object.values(mailServer(...x)).join(' ')),
    ['imap.test 993', 'imap.test 143', 'imap.test 994', '192.168.1.5 143', '::1 143', '::1 993']);
  // Un refus qui ne dit rien du mot de passe n'empêche pas d'essayer de nouveau.
  let logins = 0;
  const answering = (reply) => listen(t, net.createServer((c) => { c.on('error', () => {}); c.write('* OK\r\n'); c.on('data', (d) => { const [tag, word] = String(d).split(' '); const said = reply(tag, word.trim(), c); if (said) c.write(said); }); }));
  const busy = await answering((tag, word) => { if (word === 'LOGIN') logins++; return word === 'LOGIN' ? `${tag} NO [UNAVAILABLE] Panne passagère\r\n` : `${tag} OK\r\n`; });
  const account = { ...mailAccount(), id: 'm', host: `127.0.0.1:${busy}`, port: 1, security: 'none', user: 'a', password: 'b' };
  for (let i = 0; i < 2; i++) await assert.rejects(fetchMail({ accounts: [account] }), /Le serveur a refusé : Panne passagère/);
  assert.equal(logins, 2);
  // Au compte-gouttes, ou muet après STARTTLS : la section n'attend pas sans fin. Par adresse IP, TLS n'a pas de nom de serveur.
  const drip = await answering((tag, word, c) => { if (word === 'LOGIN') setInterval(() => c.writable && c.write('*'), 40).unref(); return ''; });
  await assert.rejects(unreadIMAP({ host: '127.0.0.1', port: drip, security: 'none', user: 'a', password: 'b' }, 5, 300), { code: 'ETIMEDOUT' });
  const mute = await answering((tag, word) => (word === 'STARTTLS' ? `${tag} OK\r\n` : ''));
  for (const host of ['127.0.0.1', 'localhost']) await assert.rejects(unreadIMAP({ host, port: mute, security: 'starttls', user: 'a', password: 'b' }, 5, 300), { code: 'ETIMEDOUT' });
});

test('courriels non lus par JMAP : boîte de réception, aperçu, jeton ou mot de passe', async (t) => {
  const seen = [];
  const port = await listen(t, http.createServer((q, r) => {
    let body = '';
    q.on('data', (d) => { body += d; });
    q.on('end', () => {
      const json = (value, status = 200) => { r.writeHead(status, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(value)); };
      if (!['Bearer jeton', `Basic ${Buffer.from('alex:mot').toString('base64')}`].includes(q.headers.authorization)) return json({}, 401);
      if (q.url === '/.well-known/jmap') return json({ apiUrl: '/jmap/', primaryAccounts: { 'urn:ietf:params:jmap:mail': 'c1' } });
      const { methodCalls } = JSON.parse(body);
      seen.push(...methodCalls.map(([name]) => name));
      return json({ methodResponses: methodCalls.map(([name, args, id]) => [name, name === 'Mailbox/get' ? { list: [{ id: 'b1', name: 'Boîte', role: 'inbox', unreadEmails: 42 }, { id: 'b2', name: 'Travail', unreadEmails: 1 }] } : name === 'Email/query' ? { ids: ['e1'], filter: args.filter } : { list: [{ id: 'e1', subject: 'Objet', from: [{ name: 'Alex', email: 'a@b.ca' }], receivedAt: '2026-12-01T12:00:00Z', preview: ' Bonjour\n à tous ' }] }, id]) });
    });
  }));
  const account = { ...mailAccount(), id: 'j', protocol: 'jmap', host: `127.0.0.1:${port}`, user: '', password: 'jeton' };
  const { mail } = await fetchMail({ accounts: [account] });
  assert.deepEqual([mail.unread, mail.messages.map((m) => [m.from, m.subject, m.preview])], [42, [['Alex', 'Objet', 'Bonjour à tous']]]);
  assert.deepEqual([...new Set(seen)], ['Mailbox/get', 'Email/query', 'Email/get']);
  assert.equal((await fetchMail({ accounts: [{ ...account, user: 'alex', password: 'mot', folder: 'travail' }] })).mail.unread, 1);
  await assert.rejects(fetchMail({ accounts: [{ ...account, password: 'faux' }] }), /Connexion refusée/);
  await assert.rejects(fetchMail({ accounts: [{ ...account, folder: 'Rien' }] }), /Dossier introuvable/);
});

test('secrets : le mot de passe d’une boîte et l’adresse d’une image prise par le serveur ne quittent pas le serveur', () => {
  const mail = newSection('mail'), image = newSection('image');
  mail.mail.accounts = [{ ...mailAccount(), id: 'm', host: 'imap.test', password: 'secret-1' }];
  image.image.items = [{ ...imageItem('a', 'http://u:p@cam/1.jpg'), id: 'i', proxy: true }, { ...imageItem('b', 'https://site.test/2.jpg'), id: 'k' }];
  const stored = normalize({ sections: [mail, image] }), shown = redact(stored);
  assert.deepEqual([shown.sections[0].mail.accounts[0].password, shown.sections[1].image.items.map((x) => x.url)], [SECRET_MASK, [SECRET_MASK, 'https://site.test/2.jpg']]);
  assert.deepEqual(addressedSecrets(stored.sections[0]), [['secret-1', 'https://imap.test', 'm']]);
  const back = restoreSecrets(normalize(structuredClone(shown)), stored);
  assert.deepEqual([back.sections[0].mail.accounts[0].password, back.sections[1].image.items[0].url], ['secret-1', 'http://u:p@cam/1.jpg']);
  // Une image qui ne passe plus par le serveur : son adresse cachée n'est pas rendue au navigateur.
  const opened = structuredClone(shown);
  opened.sections[1].image.items[0].proxy = false;
  assert.equal(restoreSecrets(normalize(opened), stored).sections[1].image.items[0].url, '');
  const typed = [];
  const again = structuredClone(shown);
  again.sections[0].mail.accounts[0].password = 'nouveau';
  restoreSecrets(normalize(again), stored, { typed: (x) => typed.push(x) });
  assert.deepEqual(typed, ['nouveau']);
});
