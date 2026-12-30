// L'année : les candidats gardés par mois, les moments qu'on en tire (avec ou sans Claude), et le tout sur un vrai serveur.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { YearArchive, plainMoments, chosenMoments, CANDIDATES } from '../lib/year.js';
import { startLookout } from './fixtures/serveur.mjs';

const topic = (title, outlets = ['A'], more = {}) => ({ title, summary: `Résumé : ${title}`, section: 'À la une', sources: outlets.map((name) => ({ name, link: `https://${name.toLowerCase()}.example/${encodeURIComponent(title)}`, title })), date: 1, ...more });
const folder = (t) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-annee-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };

test('les candidats : un sujet revenu compte ses jours, garde son premier jour, et chaque mois a son fichier', (t) => {
  const archive = new YearArchive(folder(t));
  archive.record('u1', '2026-11-30', [{ name: 'Actualités', topics: [topic('Tempête de neige', ['A', 'B'])] }]);
  archive.record('u1', '2026-12-01', [{ name: 'Actualités', topics: [topic('Tempête de neige', ['A', 'C']), topic('Budget déposé')] }, { name: 'Sports', topics: [topic('Finale gagnée', ['A', 'B', 'C'])] }]);
  archive.record('u1', '2026-12-02', [{ name: 'Actualités', topics: [topic('Tempête de neige', ['A'])] }]);
  archive.record('u1', '2026-12-02', [{ name: 'Actualités', topics: [topic('Tempête de neige', ['A'])] }]);   // deux relevés le même jour : un seul jour
  assert.deepEqual(archive.months('u1'), ['2026-11', '2026-12']);
  const { candidates } = archive.candidates('u1', '2026-12'), storm = candidates.find((x) => x.title === 'Tempête de neige');
  assert.deepEqual(storm.days, ['2026-12-01', '2026-12-02']);
  assert.equal(storm.first, '2026-12-01');
  assert.equal(storm.count, 2);
  assert.equal(storm.page, 'Actualités');
  assert.equal(candidates[0].title, 'Tempête de neige', 'deux jours pèsent plus que trois médias un seul jour');
  assert.equal(archive.month('u1', '2026-12').days, 2);
  assert.equal(archive.record('u1', 'pas-un-jour', [{ name: 'x', topics: [topic('x')] }]), 0);
  assert.deepEqual(archive.months('../u1'), ['2026-11', '2026-12'], 'le nom du profil ne sort pas du dossier');
  archive.forget('u1');
  assert.deepEqual(archive.months('u1'), []);
});

test('les candidats d’un mois sont bornés, les plus couverts gardés', (t) => {
  const archive = new YearArchive(folder(t));
  archive.record('u1', '2026-12-01', [{ name: 'P', topics: [topic('Le grand sujet', ['A', 'B', 'C']), ...Array.from({ length: CANDIDATES + 20 }, (_, i) => topic(`Sujet ${i}`))] }]);
  const { candidates } = archive.candidates('u1', '2026-12');
  assert.equal(candidates.length, CANDIDATES);
  assert.equal(candidates[0].title, 'Le grand sujet');
});

test('sans Claude : les plus couverts de chaque page, dans l’ordre des dates, sans ceux qu’on a retirés', (t) => {
  const archive = new YearArchive(folder(t));
  archive.record('u1', '2026-12-03', [{ name: 'Sports', topics: [topic('Finale gagnée', ['A', 'B', 'C']), topic('Match nul'), topic('Blessure', ['A', 'B'])] }]);
  archive.record('u1', '2026-12-01', [{ name: 'Actualités', topics: [topic('Budget déposé', ['A', 'B'])] }]);
  const { candidates } = archive.candidates('u1', '2026-12'), moments = plainMoments(candidates, 2);
  assert.deepEqual(moments.map((m) => [m.date, m.category, m.title]), [['2026-12-01', 'Actualités', 'Budget déposé'], ['2026-12-03', 'Sports', 'Finale gagnée'], ['2026-12-03', 'Sports', 'Blessure']]);
  assert.equal(moments[1].outlets, 3);
  assert.equal(moments[1].sources.length, 3);
  const without = plainMoments(candidates, 2, [moments[1].id]);
  assert.deepEqual(without.map((m) => m.title), ['Budget déposé', 'Blessure', 'Match nul'], 'le suivant prend la place du moment retiré');
});

test('avec Claude : un moment tient sa date et ses sources de ses sujets, jamais du modèle', (t) => {
  const archive = new YearArchive(folder(t));
  archive.record('u1', '2026-12-04', [{ name: 'Actualités', topics: [topic('Élection : les résultats', ['A', 'B'])] }]);
  archive.record('u1', '2026-12-05', [{ name: 'Actualités', topics: [topic('Élection : le nouveau gouvernement', ['C']), topic('Fait divers')] }]);
  const { candidates } = archive.candidates('u1', '2026-12'), n = (title) => candidates.findIndex((x) => x.title === title) + 1;
  const picked = [
    { category: 'Québec', title: 'Un nouveau gouvernement élu', text: 'Les électeurs ont choisi.', topics: [n('Élection : le nouveau gouvernement'), n('Élection : les résultats')], date: '1999-01-01' },
    { category: 'Québec', title: 'Encore l’élection', text: 'En double.', topics: [n('Élection : les résultats')] },
    { category: 'Ailleurs', title: 'Hors catégorie', text: '', topics: [n('Fait divers')] },
    { category: 'Monde', title: 'Sans sujet', text: '', topics: [99] },
    { category: 'Monde', title: '', text: 'Sans titre', topics: [n('Fait divers')] },
    { category: 'Monde', title: 'Un fait divers', text: 'x'.repeat(900), topics: [n('Fait divers')] },
  ];
  const moments = chosenMoments(candidates, picked, ['Québec', 'Monde'], 5);
  assert.deepEqual(moments.map((m) => [m.date, m.category, m.title]), [['2026-12-04', 'Québec', 'Un nouveau gouvernement élu'], ['2026-12-05', 'Monde', 'Un fait divers']]);
  assert.deepEqual(moments[0].sources.map((s) => s.name).sort(), ['A', 'B', 'C']);
  assert.equal(moments[0].days, 2);
  assert.equal(moments[1].text.length, 400);
  assert.deepEqual(chosenMoments(candidates, picked, ['Québec', 'Monde'], 5, [moments[0].id]).map((m) => m.title), ['Un fait divers'], 'retiré : le même sujet ne revient pas sous un autre titre');
  assert.deepEqual(chosenMoments(candidates, 'n’importe quoi', ['Québec'], 5), []);
  assert.equal(chosenMoments(candidates, [picked[0], { ...picked[5], category: 'Québec' }], ['Québec'], 1).length, 1, 'le nombre par catégorie est respecté');
});

test('retirer un moment, puis le remettre', (t) => {
  const archive = new YearArchive(folder(t));
  archive.record('u1', '2026-12-01', [{ name: 'P', topics: [topic('Un'), topic('Deux')] }]);
  const moments = plainMoments(archive.candidates('u1', '2026-12').candidates, 5);
  archive.setMoments('u1', '2026-12', moments, { plain: true });
  const [one] = moments;
  assert.equal(archive.hide('u1', '2026-12', one.id).length, 1);
  assert.deepEqual(archive.candidates('u1', '2026-12').hidden, [one.id]);
  assert.equal(archive.hide('u1', '2026-12', 'inconnu').length, 1);
  assert.equal(archive.hide('u1', '2026-12', one.id, one).length, 2);
  assert.deepEqual(archive.candidates('u1', '2026-12').hidden, []);
  assert.equal(archive.month('u1', '2026-12').plain, true);
});

test('la sauvegarde garde les moments, et la restauration ne remet que les mois absents', (t) => {
  const archive = new YearArchive(folder(t)), other = new YearArchive(folder(t));
  archive.record('u1', '2026-11-10', [{ name: 'P', topics: [topic('Novembre')] }]);
  archive.record('u1', '2026-12-01', [{ name: 'P', topics: [topic('Décembre')] }]);
  for (const month of ['2026-11', '2026-12']) archive.setMoments('u1', month, plainMoments(archive.candidates('u1', month).candidates, 5), { plain: false, model: 'claude-opus-5-5', now: 5 });
  const saved = JSON.parse(JSON.stringify(archive.export('u1')));
  assert.deepEqual(Object.keys(saved), ['2026-11', '2026-12']);
  assert.ok(!('candidates' in saved['2026-11']));
  other.record('u1', '2026-12-05', [{ name: 'P', topics: [topic('Déjà là')] }]);
  // Une sauvegarde trafiquée : un lien qui n'est pas une adresse web, un mois qui n'en est pas un.
  saved['2026-11'].moments.push({ id: 'f'.repeat(16), date: '2026-11-11', title: 'Piège', sources: [{ name: 'x', link: 'javascript:alert(1)' }] });
  saved['../2026-10'] = saved['2026-11'];
  assert.equal(other.restore('u1', saved), 1);
  assert.deepEqual(other.months('u1'), ['2026-11', '2026-12']);
  const back = other.month('u1', '2026-11');
  assert.deepEqual(back.moments.map((m) => m.title), ['Novembre']);
  assert.equal(back.final, true, 'sans candidats, le mois est arrêté');
  assert.equal(back.plain, false);
  assert.equal(other.candidates('u1', '2026-12').candidates[0].title, 'Déjà là', 'le mois présent sur le disque reste tel quel');
  assert.equal(other.restore('u1', 'n’importe quoi'), 0);
});

test('une sauvegarde remise en cours de mois : ce mois continue de se remplir, et garde ses moments', (t) => {
  const archive = new YearArchive(folder(t)), other = new YearArchive(folder(t));
  archive.record('u1', '2026-11-10', [{ name: 'P', topics: [topic('Novembre')] }]);
  archive.record('u1', '2026-12-01', [{ name: 'P', topics: [topic('Début décembre'), topic('À retirer')] }]);
  for (const month of ['2026-11', '2026-12']) archive.setMoments('u1', month, plainMoments(archive.candidates('u1', month).candidates, 5), { plain: false, model: 'claude-opus-5-5', now: 5 });
  assert.equal(other.restore('u1', JSON.parse(JSON.stringify(archive.export('u1'))), '2026-12'), 2);
  assert.equal(other.month('u1', '2026-11').final, true, 'un mois fini est arrêté');
  assert.equal(other.month('u1', '2026-12').final, false, 'le mois en cours ne l’est pas');
  // Le relevé suivant ajoute ses sujets ; le mois refait garde les moments venus de la sauvegarde, sauf celui qu'on retire.
  other.record('u1', '2026-12-20', [{ name: 'P', topics: [topic('Fin décembre', ['A', 'B'])] }]);
  const removed = other.month('u1', '2026-12').moments.find((m) => m.title === 'À retirer');
  other.hide('u1', '2026-12', removed.id);
  const { candidates, hidden } = other.candidates('u1', '2026-12');
  other.setMoments('u1', '2026-12', plainMoments(candidates, 5, hidden), { plain: true });
  assert.deepEqual(other.month('u1', '2026-12').moments.map((m) => m.title), ['Début décembre', 'Fin décembre']);
  // Refait deux fois : rien en double.
  other.setMoments('u1', '2026-12', plainMoments(candidates, 5, hidden), { plain: true });
  assert.equal(other.month('u1', '2026-12').moments.length, 2);
});

test('arrêter un mois tel quel : ses moments restent, et il ne se refait plus seul', (t) => {
  const archive = new YearArchive(folder(t));
  archive.record('u1', '2026-11-10', [{ name: 'P', topics: [topic('Novembre')] }]);
  archive.setMoments('u1', '2026-11', plainMoments(archive.candidates('u1', '2026-11').candidates, 5), { plain: false, model: 'claude-opus-5-5', now: 5 });
  archive.finalize('u1', '2026-11');
  const month = archive.month('u1', '2026-11');
  assert.deepEqual([month.final, month.plain, month.builtAt, month.moments.length], [true, false, 5, 1]);
});

const feed = (items) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Fil</title>${items.map(([title, link]) => `<item><title>${title}</title><link>${link}</link><description>${title}, en détail.</description><pubDate>${new Date(Date.now() - 3600e3).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;

test('sur le serveur : activer l’année note les sujets, Claude choisit les moments, on en retire un et on refait le mois', async (t) => {
  const asked = [];
  const { ask, post, fakePort } = await startLookout(t, { answer: (req, text) => {
    if (req.url === '/a.xml') return { type: 'application/rss+xml', body: feed([['Le nouveau pont du port ouvrira ses voies au printemps', 'https://media-a.invalid/pont'], ['Les Aigles remportent la finale', 'https://media-a.invalid/finale']]) };
    if (req.url === '/b.xml') return { type: 'application/rss+xml', body: feed([['Le nouveau pont du port ouvrira au printemps', 'https://media-b.invalid/pont']]) };
    if (req.url !== '/v1/messages') return null;
    const body = JSON.parse(text), lines = body.messages[0].content.split('\n'), n = (word) => Number(/^(\d+)\./.exec(lines.find((line) => line.includes(word)))?.[1]);
    asked.push(body);
    return { body: { model: body.model, stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 10 }, content: [{ type: 'text', text: JSON.stringify({ moments: [
      { category: 'Québec', title: 'Le pont du port ouvrira au printemps', text: 'Le nouveau pont ouvrira ses voies au printemps.', topics: [n('pont')] },
      { category: 'Sport', title: 'Les Aigles champions', text: 'Les Aigles remportent la finale.', topics: [n('Aigles')] }] }) }] } };
  } });
  const config = (await ask('/api/config')).body, page = config.pages[0].id;
  const source = (name, file) => ({ id: name, name, url: `http://127.0.0.1:${fakePort}/${file}`, enabled: true });
  const sections = [{ id: 'fil-a', kind: 'feed', title: 'À la une', page, colorHex: '#336699', feed: { sources: [source('Média A', 'a.xml')] } }, { id: 'fil-b', kind: 'feed', title: 'Régions', page, colorHex: '#336699', feed: { sources: [source('Média B', 'b.xml')] } }];
  assert.equal((await ask('/api/shared-keys', { method: 'PUT', body: { anthropicKey: 'sk-ant-essai' } })).status, 200);
  assert.equal((await post('/api/year/build', { month: new Date().toISOString().slice(0, 7) })).status, 400, 'pas activée : rien à refaire');
  const saved = await ask('/api/config?replace=1', { method: 'PUT', body: { ...config, sections, year: { enabled: true, categories: ['Québec', 'Sport'], count: 5, claude: true } } });
  assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 300));
  let year;
  for (let i = 0; i < 100; i++) { year = (await ask('/api/year')).body; if (year.months?.[0]?.moments.length) break; await new Promise((resolve) => setTimeout(resolve, 100)); }
  assert.equal(year.enabled, true);
  assert.equal(year.claude, true);
  assert.deepEqual(year.categories, ['Québec', 'Sport']);
  const [month] = year.months, bridge = month.moments.find((m) => m.category === 'Québec');
  assert.equal(month.month, year.today.slice(0, 7));
  assert.equal(month.plain, false);
  // Le widget « annee » de l'iPhone reçoit ces moments, les plus récents d'abord, avec sa propre clé.
  const widgetKey = (await post('/api/widget/key', {})).body.made;
  const seen = (await ask('/widget?show=moments', { headers: { cookie: '', 'x-lookout-key': widgetKey } })).body;
  assert.deepEqual(Object.keys(seen).sort(), ['lang', 'moments', 'open', 'updatedAt']);
  assert.deepEqual(seen.moments.map((m) => m.title).sort(), month.moments.map((m) => m.title).sort());
  assert.ok(seen.moments.every((m, i, all) => /^\d{4}-\d{2}-\d{2}$/.test(m.date) && (!i || all[i - 1].date >= m.date)) && seen.moments.some((m) => m.category === 'Québec'));
  assert.equal(month.moments.length, 2, JSON.stringify(month));
  assert.equal(bridge.title, 'Le pont du port ouvrira au printemps');
  assert.equal(bridge.date, year.today);
  assert.deepEqual(bridge.sources.map((s) => s.name).sort(), ['Média A', 'Média B'], 'les deux médias du même sujet');
  assert.equal(asked.length, 1);
  assert.match(asked[0].system, /"Québec", "Sport"/);
  assert.match(asked[0].messages[0].content, /2 outlets: Média [AB], Média [AB]/);
  assert.equal(typeof month.candidates, 'number', 'les candidats ne sont pas envoyés à la page, seulement leur nombre');
  // Retiré : il ne revient pas quand le mois est refait, même si Claude le choisit encore.
  assert.equal((await post('/api/year/moment', { month: month.month, id: bridge.id })).body.moments.length, 1);
  const redone = await post('/api/year/build', { month: month.month });
  assert.equal(redone.status, 200, JSON.stringify(redone.body));
  assert.deepEqual(redone.body.moments.map((m) => m.category), ['Sport']);
  assert.equal(asked.length, 2);
  assert.equal((await post('/api/year/moment', { month: month.month, id: bridge.id, restore: bridge })).body.moments.length, 2);
  assert.equal((await post('/api/year/moment', { month: '2020-01', id: bridge.id })).status, 400);
  // La sauvegarde complète porte les moments du profil.
  const backup = (await post('/api/backup', { password: 'mot-de-passe-essai-1234' })).body, mine = Object.values(backup.year ?? {})[0];
  assert.deepEqual(mine?.[month.month]?.moments.map((m) => m.category).sort(), ['Québec', 'Sport'], JSON.stringify(backup.year).slice(0, 300));
  assert.equal((await post('/api/year/build', { month: '2999-01' })).status, 400);
  // Sans Claude : la page tient lieu de catégorie, et rien n'est demandé au modèle.
  const now = (await ask('/api/config')).body;
  assert.equal((await ask('/api/config', { method: 'PUT', body: { ...now, year: { ...now.year, claude: false } } })).status, 200);
  const plain = await post('/api/year/build', { month: month.month });
  assert.equal(plain.body.plain, true);
  assert.equal(asked.length, 2);
  assert.ok(plain.body.moments.length >= 1 && plain.body.moments.every((m) => m.category === now.pages[0].name), JSON.stringify(plain.body.moments.map((m) => m.category)));
});

test('un sujet d’hier relevé le 1er reste dans le mois d’hier, daté d’hier', (t) => {
  const archive = new YearArchive(folder(t));
  const late = new Date(2026, 11, 31, 15).getTime(), fresh = new Date(2027, 0, 1, 6).getTime();
  // Le relevé couvre les dernières 24 h : celui du 1er janvier au matin ramène encore les nouvelles du 31 décembre.
  const count = archive.record('u1', '2027-01-01', [{ name: 'Actualités', topics: [topic('Feux du 31 décembre', ['A', 'B'], { date: late }), topic('Défilé du jour de l’An', ['A'], { date: fresh }), topic('Sujet sans date', ['C'], { date: null })] }]);
  assert.equal(count, 2, 'le nombre rendu est celui du mois du relevé');
  assert.deepEqual(archive.candidates('u1', '2027-01').candidates.map((x) => x.title).sort(), ['Défilé du jour de l’An', 'Sujet sans date']);
  const [fire] = archive.candidates('u1', '2026-12').candidates;
  assert.equal(fire.title, 'Feux du 31 décembre');
  assert.equal(fire.first, '2026-12-31');
  assert.deepEqual(fire.days, ['2026-12-31']);
  assert.deepEqual(archive.months('u1'), ['2026-12', '2027-01']);
  // En cours de mois, rien ne change : le sujet d'hier est noté au jour du relevé.
  archive.record('u1', '2027-01-15', [{ name: 'Actualités', topics: [topic('Verglas', ['A'], { date: new Date(2027, 0, 14, 20).getTime() })] }]);
  assert.equal(archive.candidates('u1', '2027-01').candidates.find((x) => x.title === 'Verglas').first, '2027-01-15');
});
