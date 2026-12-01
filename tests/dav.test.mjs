// CalDAV : découverte des calendriers d'un compte et lecture de leurs événements, contre un faux serveur local.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { parseXML, mayFollow, davCalendars, davEvents } from '../lib/dav.js';
import { fetchCalendar } from '../lib/calendar.js';
import { calendarSource, normalize, newSection, SECRET_MASK } from '../public/shared.js';

const DAY = 864e5, stamp = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, '');
const event = (uid, title, at, extra = '') => `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:${uid}\r\nDTSTART:${stamp(at)}\r\nDTEND:${stamp(at + 3600e3)}\r\nSUMMARY:${title}\r\n${extra}END:VEVENT\r\nEND:VCALENDAR`;
const xml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const reply = (list) => `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/">${list.map(([href, props]) => `<d:response><d:href>${href}</d:href><d:propstat><d:prop>${props}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat><d:propstat><d:prop><d:getetag/></d:prop><d:status>HTTP/1.1 404 Not Found</d:status></d:propstat></d:response>`).join('')}</d:multistatus>`;
const KINDS = '<d:resourcetype><d:collection/><c:calendar/></d:resourcetype>';
const log = [];
let broken = '';   // calendrier qui ne répond pas
const server = http.createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  log.push(`${req.method} ${req.url}`);
  const send = (status, text = '', headers = {}) => { res.writeHead(status, { 'Content-Type': 'application/xml', ...headers }); res.end(text); };
  if (req.headers.authorization !== `Basic ${Buffer.from('alex:mot-de-passe-app').toString('base64')}` && req.headers.authorization !== 'Bearer jeton') return send(401, '', { 'WWW-Authenticate': req.url.startsWith('/digest') ? 'Digest realm="x"' : 'Basic realm="x"' });
  if (req.url === '/.well-known/caldav') return send(301, '', { Location: '/dav/' });
  if (req.url === '/dav/ailleurs/') return send(302, '', { Location: 'http://autre.test/dav/' });
  if (req.method === 'PROPFIND' && req.url === '/dav/') return send(207, reply([['/dav/', '<d:resourcetype><d:collection/></d:resourcetype><d:current-user-principal><d:href>/dav/moi/</d:href></d:current-user-principal>']]));
  if (req.method === 'PROPFIND' && req.url === '/dav/moi/') return send(207, reply([['/dav/moi/', '<c:calendar-home-set><d:href>/dav/cal/</d:href></c:calendar-home-set>']]));
  if (req.method === 'PROPFIND' && req.url === '/dav/cal/') return send(207, reply([['/dav/cal/', '<d:resourcetype><d:collection/></d:resourcetype>'],
    ['/dav/cal/perso/', `${KINDS}<d:displayname>Perso &amp; famille</d:displayname><a:calendar-color>#ff2968ff</a:calendar-color><c:supported-calendar-component-set><c:comp name="VEVENT"/><c:comp name="VTODO"/></c:supported-calendar-component-set>`],
    ['/dav/cal/travail/', `${KINDS}<d:displayname></d:displayname>`], ['/dav/cal/taches/', `${KINDS}<d:displayname>Tâches</d:displayname><c:supported-calendar-component-set><c:comp name="VTODO"/></c:supported-calendar-component-set>`],
    ['/dav/cal/inbox/', '<d:resourcetype><d:collection/><c:schedule-inbox/></d:resourcetype>']]));
  if (req.method === 'REPORT') {
    if (req.url === broken) return send(500);
    assert.match(body, /time-range start="\d{8}T\d{6}Z" end="\d{8}T\d{6}Z"/);
    const tomorrow = Date.now() + DAY;
    return send(207, reply(req.url.includes('perso') ? [['/dav/cal/perso/1.ics', `<c:calendar-data>${xml(event('dentiste', 'Dentiste', tomorrow, 'LOCATION:123\\, rue des Érables\r\nDESCRIPTION:Carte & papiers\\nhttps://exemple.test/plan\r\n'))}</c:calendar-data>`]]
      : [['/dav/cal/travail/1.ics', `<c:calendar-data><![CDATA[${event('revue', 'Revue', tomorrow + 3600e3, 'X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij\r\n')}]]></c:calendar-data>`]]));
  }
  send(404);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
test.after(() => { server.closeAllConnections(); server.close(); });
const base = `http://127.0.0.1:${server.address().port}`;
const account = (extra = {}) => ({ ...calendarSource('', base, 'caldav'), user: 'alex', password: 'mot-de-passe-app', ...extra });

test('XML : les préfixes, les commentaires et les CDATA ne changent rien', () => {
  const tree = parseXML('<?xml version="1.0"?><!-- x --><D:a xmlns:D="DAV:"><b attr="1>2"/><D:c>un &amp; <![CDATA[<deux>]]></D:c></D:a>');
  assert.deepEqual([tree.children[0].name, tree.children[0].children.map((x) => x.name), tree.children[0].children.at(-1).text], ['a', ['b', 'c'], 'un & <deux>']);
  assert.equal(parseXML('<a><b>pas fermé').children[0].children[0].text, 'pas fermé');
  assert.deepEqual(parseXML('').children, []);
});

test('un mot de passe ne suit une redirection que chez le même propriétaire, jamais sans chiffrement', () => {
  const may = (a, b) => mayFollow(new URL(a), new URL(b));
  assert.equal(may('https://caldav.icloud.com/', 'https://p42-caldav.icloud.com:443/1/'), true);
  assert.equal(may('https://nuage.exemple.test/', 'https://nuage.exemple.test:8443/dav'), true);
  assert.equal(may('http://nas.maison/', 'https://nas.maison/'), true);
  assert.equal(may('https://nuage.exemple.test/', 'http://nuage.exemple.test/'), false);
  assert.equal(may('https://nuage.exemple.test/', 'https://exemple.com/'), false);
  assert.equal(may('http://192.168.1.10/', 'http://10.0.1.10/'), false);
  assert.equal(may('https://nuage.exemple.test/', 'ftp://nuage.exemple.test/'), false);
});

test('les calendriers d’événements d’un compte, à partir du seul nom du serveur', async () => {
  const list = await davCalendars(account());
  assert.deepEqual(list.map((c) => [c.href.replace(base, ''), c.name, c.color]), [['/dav/cal/perso/', 'Perso & famille', '#FF2968'], ['/dav/cal/travail/', 'travail', null]]);
  assert.deepEqual((await davCalendars(account({ user: '', password: 'jeton' }))).length, 2, 'un jeton, sans utilisateur');
  assert.deepEqual((await davCalendars(account({ url: `${base}/dav/cal/` }))).length, 2, 'l’adresse de la liste elle-même');
});

test('les événements : le nom et la couleur de chaque calendrier, la réunion et la description', async () => {
  const { events, sourceErrors } = await fetchCalendar({ calendars: [account()], days: 7 }, 'America/Toronto');
  assert.deepEqual(events.map((e) => [e.title, e.calendar, e.colorHex, e.location, e.join, e.description]), [
    ['Dentiste', 'Perso & famille', '#FF2968', '123, rue des Érables', null, 'Carte & papiers\nhttps://exemple.test/plan'], ['Revue', 'travail', null, '', 'https://meet.google.com/abc-defg-hij', '']]);
  assert.deepEqual(sourceErrors, {});
  const only = account({ name: 'Bureau', colorHex: '#123456', only: [`${base}/dav/cal/travail/`] }), one = await fetchCalendar({ calendars: [only], days: 7 }, 'America/Toronto');
  assert.deepEqual(one.events.map((e) => [e.title, e.calendar, e.colorHex]), [['Revue', 'Bureau', '#123456']]);
  await assert.rejects(davEvents(account({ only: [`${base}/dav/cal/efface/`] }), Date.now(), Date.now() + DAY), /n’existent plus/);
});

test('un calendrier qui ne répond pas n’emporte pas les autres', async (t) => {
  broken = '/dav/cal/perso/';
  t.after(() => { broken = ''; });
  const source = account(), { events, sourceErrors } = await fetchCalendar({ calendars: [source], days: 7 }, 'America/Toronto', { fresh: true });
  assert.deepEqual(events.map((e) => e.title), ['Revue']);
  assert.match(sourceErrors[source.id], /Perso & famille : Erreur HTTP 500/);
});

test('un mot de passe refusé n’est pas présenté de nouveau, sauf à la demande', async () => {
  const wrong = account({ password: 'faux' }), read = (fresh) => fetchCalendar({ calendars: [wrong], days: 7 }, 'America/Toronto', { fresh });
  log.length = 0;
  await assert.rejects(read(false), /Connexion refusée/);
  await assert.rejects(read(false), /Connexion refusée/);
  assert.equal(log.length, 1);
  await assert.rejects(read(true), /Connexion refusée/);
  assert.equal(log.length, 2);
  await assert.rejects(davCalendars(account({ url: `${base}/digest/`, password: 'faux' })), /forme de connexion/);
  await assert.rejects(davCalendars(account({ password: '' })), /Mot de passe manquant/);
});

test('une adresse qui n’est pas un compte, ou qui mène chez un autre, est refusée clairement', async () => {
  await assert.rejects(davCalendars(account({ url: `${base}/dav/cal/efface/` })), /ne répond pas en CalDAV/);
  assert.equal((await davCalendars(account({ url: `${base}/apps/agenda` }))).length, 2, 'l’adresse de l’interface web du même serveur mène au compte');
  await assert.rejects(davCalendars(account({ url: `${base}/dav/ailleurs/` })), /autre adresse : autre\.test/);
});

test('réglages : chaque sorte de calendrier n’a que ses champs, et un mot de passe tapé dans l’adresse va à sa place', () => {
  const section = newSection('calendar'), clean = (c) => normalize({ sections: [{ ...section, calendar: { calendars: [c], remind: 7 } }] }).sections[0].calendar;
  assert.deepEqual((({ url, user, password }) => [url, user, password])(clean({ type: 'caldav', url: 'https://al%40ex:p%3Ass@dav.exemple.test/x' }).calendars[0]), ['https://dav.exemple.test/x', 'al@ex', 'p:ss']);
  assert.deepEqual((({ type, user, password, only }) => [type, user, password, only])(clean({ type: 'inconnu', url: 'https://x.test/a.ics', user: 'u', password: 'p', only: ['a'] }).calendars[0]), ['ics', '', '', []]);
  assert.equal(clean({ type: 'caldav', url: 'x', password: SECRET_MASK }).calendars[0].password, SECRET_MASK);
  assert.equal(clean({}).remind, 0);
});

test('une redirection vers « http » de la même machine est suivie en HTTPS seulement, et les chemins habituels sont essayés', async (t) => {
  const real = globalThis.fetch, asked = [];
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (url) => {
    const address = new URL(url);
    asked.push(address.href);
    if (address.pathname === '/.well-known/caldav') return new Response(null, { status: 301, headers: { Location: 'http://nuage.exemple.test/remote.php/dav' } });
    if (address.pathname === '/remote.php/dav') return new Response('', { status: 404 });
    if (address.pathname === '/dav/') return new Response(reply([['/dav/agenda/', `${KINDS}<d:displayname>Seul</d:displayname>`]]), { status: 207 });
    return new Response('<html>', { status: 405 });
  };
  const list = await davCalendars(account({ url: 'https://nuage.exemple.test' }));
  assert.deepEqual(list.map((c) => c.name), ['Seul']);
  assert.ok(asked.every((x) => x.startsWith('https://nuage.exemple.test/')), asked.join(' '));
  assert.ok(asked.includes('https://nuage.exemple.test/remote.php/dav'));
});
