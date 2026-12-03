// Infolettres : un dossier de courriel lu comme un fil, chaque message ouvert dans le lecteur. Lecture d'un message MIME,
// nettoyage (pixels espions, version en ligne, lignes de désabonnement), et dialogue avec de faux serveurs IMAP et JMAP.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { mimeParts, readableHTML, textToHTML, letterHTML, withoutChores } from '../lib/mime.js';
import { fetchMail, readLetter } from '../lib/inbox.js';
import { mailAccount, articleSection, newSection, normalize, opensHere } from '../public/shared.js';
import { usefulNow } from '../public/useful.js';
import { openingOf } from '../lib/notify.js';
import { ruleMatches, ruleActions, ruledSections } from '../lib/rules.js';

async function listen(t, server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections?.(); server.close(); });
  return server.address().port;
}

const qp = (text) => Buffer.from(text, 'utf8').toString('latin1').replace(/[=\u0080-ÿ]/g, (c) => `=${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
const NEWSLETTER_HTML = `<html><body><table><tr><td><a href="https://envoi.exemple.com/web?id=42&amp;u=7">Voir dans le navigateur</a></td></tr>
<tr><td><h1>L’édition du matin</h1></td></tr>
<tr><td>Le conseil municipal a adopté hier soir le budget de l’an prochain, après une longue séance où les élus ont débattu des taxes.</td></tr>
<tr><td>Les travaux du pont commenceront en avril : la circulation sera réduite à une voie dans chaque direction pendant six mois.</td></tr>
<tr><td><img src="https://envoi.exemple.com/o/abc.gif" width="1" height="1" alt=""><img src="https://images.exemple.com/pont.jpg" width="600" alt="Le pont"></td></tr>
<tr><td>Vous recevez ce courriel parce que vous êtes abonné. <a href="https://envoi.exemple.com/d">Se désabonner</a></td></tr>
</table></body></html>`;
// Un message comme en envoient les outils d'infolettres : HTML en quoted-printable, texte en base64 dans un autre jeu de caractères.
const MESSAGE = ['From: "Le Quotidien" <info@exemple.com>', 'Subject: =?UTF-8?Q?L=E2=80=99=C3=A9dition_du_matin?=', 'MIME-Version: 1.0',
  'Content-Type: multipart/alternative; boundary="b1"', '', 'Ceci est un message en plusieurs parties.', '--b1',
  'Content-Type: text/plain; charset=iso-8859-1', 'Content-Transfer-Encoding: base64', '', Buffer.from('Édition texte', 'latin1').toString('base64'), '--b1',
  'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: quoted-printable', '', qp(NEWSLETTER_HTML).replace(/(.{70})/g, '$1=\r\n'), '--b1--', ''].join('\r\n');

test('infolettre : parties MIME décodées, pièces jointes laissées de côté, message transféré lu', () => {
  const parts = mimeParts(Buffer.from(MESSAGE, 'latin1'));
  assert.deepEqual(parts.map((p) => p.type), ['text/plain', 'text/html']);
  assert.equal(parts[0].text, 'Édition texte');
  assert.match(parts[1].text, /L’édition du matin/);
  assert.equal(readableHTML(MESSAGE), parts[1].text, 'le HTML passe avant le texte');
  const attached = ['Content-Type: multipart/mixed; boundary=x', '', '--x', 'Content-Type: text/plain; charset=utf-8', '', 'Bonjour', '--x', 'Content-Type: text/plain', 'Content-Disposition: attachment; filename=a.txt', '', 'pièce', '--x',
    'Content-Type: message/rfc822', '', 'Subject: transféré', 'Content-Type: text/html', '', '<p>Dedans</p>', '--x--'].join('\r\n');
  assert.deepEqual(mimeParts(attached).map((p) => p.text.trim()), ['Bonjour', '<p>Dedans</p>']);
  assert.equal(readableHTML('Content-Type: image/png\r\n\r\nxxx'), null, 'rien à lire');
  assert.equal(textToHTML('Un <b>\n\nhttps://exemple.com/a?b=1'), '<p>Un &lt;b&gt;</p>\n<p><a href="https://exemple.com/a?b=1">https://exemple.com/a?b=1</a></p>');
  // Une adresse entre chevrons, ou suivie d'un point : ni le « > » ni la ponctuation ne font partie du lien ; une parenthèse de l'adresse, si.
  assert.equal(textToHTML('Lire : <https://exemple.com/a?b=1&c=2>. Ou https://exemple.com/b. (Voir https://fr.wikipedia.org/wiki/Pont_(homonymie))'),
    '<p>Lire : &lt;<a href="https://exemple.com/a?b=1&amp;c=2">https://exemple.com/a?b=1&amp;c=2</a>&gt;. Ou <a href="https://exemple.com/b">https://exemple.com/b</a>. (Voir <a href="https://fr.wikipedia.org/wiki/Pont_(homonymie)">https://fr.wikipedia.org/wiki/Pont_(homonymie)</a>)</p>');
  assert.equal(mimeParts('Content-Type: text/plain; charset=inconnu\r\n\r\nété').at(0).text.length > 0, true, 'un jeu de caractères inconnu ne fait pas tomber la lecture');
});

test('infolettre : sans pixel espion, la version en ligne mise à part, des paragraphes là où il y avait des cellules', () => {
  const { html, online } = letterHTML(NEWSLETTER_HTML);
  assert.equal(online, 'https://envoi.exemple.com/web?id=42&u=7');
  assert.doesNotMatch(html, /Voir dans le navigateur|abc\.gif/);
  assert.match(html, /pont\.jpg/, 'une vraie image reste');
  assert.match(letterHTML('<img src="https://x.test/photo.jpg" style="border-width:0px;width:600px" data-width="1" alt="Photo">').html, /photo\.jpg/, 'une bordure de 0 px n’en fait pas un pixel espion');
  assert.equal(letterHTML('<img src="https://x.test/p.gif" style="display:block; width:1px; height:1px">').html, '', 'un pixel de 1 × 1 px, si');
  assert.match(html, /<p>Le conseil municipal/);
  assert.equal(letterHTML('<p>Rien à voir</p>').online, null);
  assert.equal(letterHTML('<a href="javascript:x">View in browser</a>').online, null, 'seulement une adresse web');
  const blocks = [{ type: 'p', text: 'Un vrai paragraphe.' }, { type: 'p', text: 'Pour vous désabonner, cliquez ici.' }, { type: 'p', text: '© 2026 Le Quotidien' }, { type: 'img', src: 'x' }, { type: 'p', text: `${'Un long texte qui parle de désabonnement. '.repeat(10)}` }];
  assert.deepEqual(withoutChores(blocks).map((b) => b.type + (b.text?.slice(0, 8) ?? '')), ['pUn vrai ', 'img', 'pUn long ']);
});

/** Faux serveur IMAP d'un dossier « Infolettres » : trois messages, dont un sans objet ; le message 12 se lit en entier. */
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
        if (/^LOGIN/.test(text)) socket.write(`${tag} OK\r\n`);
        else if (/^EXAMINE "Infolettres"/.test(text)) socket.write(`* 3 EXISTS\r\n${tag} OK [READ-ONLY]\r\n`);
        else if (/^EXAMINE/.test(text)) socket.write(`${tag} NO inconnu\r\n`);
        else if (/^UID SEARCH SINCE \d{1,2}-[A-Z][a-z]{2}-\d{4} UNDELETED$/.test(text)) socket.write(`* SEARCH 3 7 12\r\n${tag} OK\r\n`);
        else if (/^UID FETCH 12 \(UID BODY\.PEEK\[\]\)$/.test(text)) {
          const bytes = Buffer.from(MESSAGE, 'latin1');
          socket.write(Buffer.concat([Buffer.from(`* 3 FETCH (UID 12 BODY[] {${bytes.length}}\r\n`), bytes, Buffer.from(`)\r\n${tag} OK\r\n`)]));
        } else if (/^UID FETCH \d+ \(UID BODY\.PEEK\[\]\)$/.test(text)) socket.write(`${tag} OK\r\n`);
        else if (/^UID FETCH/.test(text)) {
          const one = (uid, date, block) => `* ${uid} FETCH (UID ${uid} INTERNALDATE "${date}" BODY[HEADER.FIELDS (FROM SUBJECT DATE)] {${Buffer.byteLength(block)}}\r\n${block})\r\n`;
          socket.write(one(7, '30-Nov-2026 08:00:00 -0500', head('"Le Quotidien" <info@exemple.com>', 'Hier')) + one(12, ' 1-Dec-2026 07:30:00 -0500', head('"Le Quotidien" <info@exemple.com>', '=?UTF-8?Q?L=E2=80=99=C3=A9dition_du_matin?=')) + one(3, '29-Nov-2026 08:00:00 -0500', head('c@d.ca', '')));
          socket.write(`${tag} OK\r\n`);
        } else socket.write(`${tag} OK\r\n`);
      }
    });
  });
}

test('infolettres par IMAP : les derniers messages du dossier, lus ou non, deviennent des articles ; un message se lit sans être marqué', async (t) => {
  const heard = [], port = await listen(t, fakeIMAP(heard));
  const account = { ...mailAccount(), id: 'm', name: 'Maison', host: '127.0.0.1', port, security: 'none', user: 'alex', password: 'mot', folder: 'Infolettres' };
  const seenBy = [];
  const payload = await fetchMail({ accounts: [account], letters: true }, { section: 's1', received: (address, list) => seenBy.push([address, list.length]) });
  assert.equal(payload.mail, undefined);
  assert.deepEqual(payload.articles.map((a) => [a.id, a.title, a.source, a.letter]), [['m|12', 'L’édition du matin', 'Le Quotidien', 's1'], ['m|7', 'Hier', 'Le Quotidien', 's1'], ['m|3', '—', 'c@d.ca', 's1']]);
  assert.ok(payload.articles.every((a) => !a.link), 'un message n’a pas d’adresse web');
  assert.deepEqual(payload.letters.accounts, [{ id: 'm', name: 'Maison' }]);
  assert.deepEqual(seenBy, [['courriel:m', 3]]);
  assert.ok(heard.some((x) => /^UID SEARCH SINCE .* UNDELETED$/.test(x)) && !heard.some((x) => /UNSEEN/.test(x)), 'lus ou non');

  const page = await readLetter({ accounts: [account] }, 'm|12');
  assert.equal(page.online, true);
  assert.equal(page.url, 'https://envoi.exemple.com/web?id=42&u=7');
  const texts = page.blocks.filter((b) => b.text).map((b) => b.text);
  assert.ok(texts.some((x) => x.startsWith('Le conseil municipal')) && texts.some((x) => x.startsWith('Les travaux du pont')), texts.join(' | '));
  assert.ok(!texts.some((x) => /désabonn|recevez ce courriel/i.test(x)), 'sans lignes de service');
  assert.ok(page.blocks.some((b) => b.type === 'img' && /pont\.jpg/.test(b.src)) && !page.blocks.some((b) => /abc\.gif/.test(b.src ?? '')), 'sans pixel espion');
  assert.equal(page.site, '');
  assert.ok(page.words > 30 && page.minutes >= 1);
  assert.ok(heard.every((x) => !/\bSTORE\b|\bSELECT\b|BODY\[/.test(x)), 'lecture seule : EXAMINE et BODY.PEEK');
  const asked = heard.filter((x) => /^UID FETCH 12 /.test(x)).length;
  assert.equal(await readLetter({ accounts: [account] }, 'm|12'), page, 'relu sans rouvrir la boîte');
  assert.equal(heard.filter((x) => /^UID FETCH 12 /.test(x)).length, asked);
  // La copie de la section envoyée à un autre profil : mêmes boîtes, sans mot de passe. Rien ne se relit sans lui.
  await assert.rejects(readLetter({ accounts: [{ ...account, password: '' }] }, 'm|12'), /Mot de passe manquant/);
  await assert.rejects(readLetter({ accounts: [account] }, 'm|99'), /pas de texte à lire/);
  await assert.rejects(readLetter({ accounts: [account] }, 'm|1 (BODY[])'), /Message introuvable/);
  await assert.rejects(readLetter({ accounts: [account] }, 'autre|12'), /Message introuvable/);
  await assert.rejects(readLetter({ accounts: [{ ...account, enabled: false }] }, 'm|12'), /Message introuvable/);
});

test('infolettres par JMAP : le dossier nommé, sans filtre « non lu » ; le corps HTML demandé à part', async (t) => {
  const calls = [];
  const port = await listen(t, http.createServer((q, r) => {
    let body = '';
    q.on('data', (d) => { body += d; });
    q.on('end', () => {
      const json = (value, status = 200) => { r.writeHead(status, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(value)); };
      if (q.headers.authorization !== 'Bearer jeton') return json({}, 401);
      if (q.url === '/.well-known/jmap') return json({ apiUrl: '/jmap/', primaryAccounts: { 'urn:ietf:params:jmap:mail': 'c1' } });
      const { methodCalls } = JSON.parse(body);
      calls.push(...methodCalls);
      return json({ methodResponses: methodCalls.map(([name, args, id]) => [name,
        name === 'Mailbox/get' ? { list: [{ id: 'b1', name: 'Boîte', role: 'inbox' }, { id: 'b2', name: 'Infolettres' }] }
          : name === 'Email/query' ? { ids: ['e1', 'e2'] }
            : args.properties.includes('htmlBody') ? { list: args.ids[0] === 'e1' ? [{ id: 'e1', htmlBody: [{ partId: '1', type: 'text/html' }], textBody: [{ partId: '2', type: 'text/plain' }], bodyValues: { 1: { value: NEWSLETTER_HTML }, 2: { value: 'texte' } } }] : [] }
              : { list: [{ id: 'e1', subject: 'Matin', from: [{ name: 'Le Quotidien', email: 'info@exemple.com' }], receivedAt: '2026-12-01T12:00:00Z', preview: ' Le conseil\n municipal ' }, { id: 'e2', subject: 'Soir', from: [{ email: 'soir@exemple.com' }], receivedAt: '2026-12-01T22:00:00Z' }] }, id]) });
    });
  }));
  const account = { ...mailAccount(), id: 'j', protocol: 'jmap', host: `127.0.0.1:${port}`, user: '', password: 'jeton', folder: 'infolettres' };
  const { articles } = await fetchMail({ accounts: [account], letters: true }, { section: 's2' });
  assert.deepEqual(articles.map((a) => [a.id, a.title, a.source, a.summary]), [['j|e2', 'Soir', 'soir@exemple.com', ''], ['j|e1', 'Matin', 'Le Quotidien', 'Le conseil municipal']]);
  const query = calls.find(([name]) => name === 'Email/query')[1];
  assert.deepEqual(query.filter, { inMailbox: 'b2' });
  const page = await readLetter({ accounts: [account] }, 'j|e1');
  assert.equal(page.url, 'https://envoi.exemple.com/web?id=42&u=7');
  assert.ok(page.blocks.some((b) => b.text?.startsWith('Les travaux du pont')));
  const get = calls.findLast(([name]) => name === 'Email/get')[1];
  assert.deepEqual([get.ids, get.fetchHTMLBodyValues], [['e1'], true]);
  await assert.rejects(readLetter({ accounts: [account] }, 'j|e2'), /pas de texte à lire/);
});

test('infolettres : une section d’articles comme les autres (règles, notifications, carte utile), qui s’ouvre dans le lecteur', () => {
  const [mail] = normalize({ sections: [{ ...newSection('mail'), id: 'l', mail: { accounts: [], letters: true } }] }).sections;
  assert.equal(mail.mail.letters, true);
  assert.equal(articleSection(mail), true);
  assert.equal(articleSection({ ...mail, mail: { ...mail.mail, letters: false } }), false);
  assert.equal(normalize({ sections: [{ ...newSection('mail'), mail: { letters: 'oui' } }] }).sections[0].mail.letters, false);
  const now = Date.now(), letter = { id: 'm|12', title: 'Budget adopté', source: 'Le Quotidien', date: now - 3600e3, seen: now - 60e3, letter: 'l' };
  assert.equal(opensHere(letter, mail, { readerDefault: false }), true, 'toujours dans le lecteur');
  const opening = openingOf(mail, letter, {});
  assert.deepEqual([opening.url, opening.here, opening.article.letter], [undefined, true, 'l']);
  assert.equal(usefulNow(mail, { letters: { accounts: [] }, articles: [letter] }, { isRead: () => false }), true);
  assert.equal(usefulNow(mail, { letters: { accounts: [] }, articles: [letter] }, { isRead: () => true }), false);
  // Une règle prend une infolettre : la marquer comme lue ou la signaler, oui ; la garder « à lire plus tard », non (pas d'adresse).
  const rule = { id: 'r', words: 'budget', section: '', keep: true, read: true, notify: true, label: '', enabled: true, created: 0 };
  assert.deepEqual(ruledSections({ sections: [mail] }, [rule]).map((s) => s.id), ['l']);
  const taken = ruleMatches([rule], mail, [letter, { ...letter, id: 'x', letter: undefined }], {}, now - 5 * 60e3, now);
  assert.deepEqual(taken.map((x) => x.article.id), ['m|12'], 'sans adresse web, seulement une infolettre');
  const done = ruleActions(taken);
  assert.deepEqual([done.keep.length, done.read.length, done.notify.length], [0, 1, 1]);
});

test('un message mal formé (des « <img », « <a », « <td » jamais refermés) se nettoie vite : le serveur ne reste pas bloqué', () => {
  const started = performance.now();
  for (const input of ['<img '.repeat(200000), '<a '.repeat(200000), '<td '.repeat(200000), '<a href="https://x.test/'.repeat(60000)]) letterHTML(input);
  assert.ok(performance.now() - started < 3000, `trop lent : ${Math.round(performance.now() - started)} ms`);
  // Le nettoyage habituel ne change pas.
  const { html, online } = letterHTML('<div><img src="https://x.test/p.gif" width="1" height="1"><a href="https://x.test/web?a=1&amp;b=2">Voir dans le navigateur</a><img src="https://x.test/photo.jpg" alt="Photo"></div>');
  assert.equal(online, 'https://x.test/web?a=1&b=2');
  assert.ok(!html.includes('p.gif') && html.includes('photo.jpg') && html.startsWith('<p>'), html);
});
