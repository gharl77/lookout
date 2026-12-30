// Semaine en revue (journal des sujets) et « Demander à Lookout » (choix des articles, réponse avec renvois).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WeekJournal } from '../lib/week.js';
import { relevantArticles, termsOf } from '../lib/ask.js';
import { answerQuestion, fetchEdition } from '../lib/summary.js';

const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; });
const replying = (text, seen = []) => async (url, init) => {
  seen.push(JSON.parse(init.body));
  return new Response(JSON.stringify({ content: [{ type: 'text', text }], model: 'claude-opus-5-5', usage: { input_tokens: 10, output_tokens: 5 }, stop_reason: 'end_turn' }), { status: 200 });
};
const topic = (title, links, extra = {}) => ({ title, summary: `${title}, en bref`, section: 'Actualités', date: Date.parse('2026-12-07T12:00:00Z'),
  sources: links.map((link, i) => ({ name: `Média ${i + 1}`, link, title })), ...extra });
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-semaine-'));

test('le journal réunit un même sujet noté deux fois le même jour, et oublie les jours de plus d’une semaine', () => {
  const where = dir(), journal = new WeekJournal(where);
  try {
    journal.record('moi', '2026-12-01', [{ name: 'Nouvelles', topics: [topic('Tempête de neige', ['https://a.test/1'])] }]);
    journal.record('moi', '2026-12-07', [{ name: 'Nouvelles', topics: [topic('Tempête de neige sur Québec', ['https://a.test/2'])] }]);
    journal.record('moi', '2026-12-07', [{ name: 'Nouvelles', topics: [topic('Tempête de neige sur Québec', ['https://a.test/2', 'https://b.test/2'])] }]);
    const kept = JSON.parse(fs.readFileSync(path.join(where, 'moi.json'), 'utf8'));
    assert.equal(kept['2026-12-07'].length, 1);
    assert.equal(kept['2026-12-07'][0].count, 2);
    for (let d = 8; d <= 15; d++) journal.record('moi', `2026-12-${d}`, [{ name: 'Nouvelles', topics: [topic(`Fait ${d}`, [`https://c.test/${d}`])] }]);
    assert.ok(!journal.days('moi').includes('2026-12-01'));
    assert.equal(journal.days('moi').length, 8);
    journal.forget('moi');
    assert.deepEqual(journal.days('moi'), []);
  } finally { fs.rmSync(where, { recursive: true, force: true }); }
});

test('la semaine réunit un sujet revenu plusieurs jours, le fait monter, et range les pages dans l’ordre des onglets', () => {
  const where = dir(), journal = new WeekJournal(where);
  try {
    journal.record('moi', '2026-12-05', [{ name: 'Sports', topics: [topic('Le Canadien gagne', ['https://s.test/1'])] }]);
    journal.record('moi', '2026-12-05', [{ name: 'Nouvelles', topics: [topic('Budget fédéral déposé', ['https://n.test/1', 'https://n.test/2']), topic('Un fait divers', ['https://n.test/3', 'https://n.test/4'])] }]);
    journal.record('moi', '2026-12-06', [{ name: 'Nouvelles', topics: [topic('Budget fédéral déposé', ['https://n.test/5'])] }]);
    journal.record('moi', '2026-12-07', [{ name: 'Nouvelles', topics: [topic('Budget fédéral déposé', ['https://n.test/6'])] }]);
    journal.record('moi', '2026-11-20', [{ name: 'Nouvelles', topics: [topic('Trop vieux', ['https://n.test/9'])] }]);
    const week = journal.week('moi', '2026-12-07', { pageOrder: ['Nouvelles', 'Sports'] });
    assert.deepEqual(week.map((p) => p.name), ['Nouvelles', 'Sports']);
    const [first, second] = week[0].topics;
    assert.equal(first.title, 'Budget fédéral déposé');
    assert.equal(first.days, 3);
    assert.equal(first.sources.length, 4);
    assert.equal(second.title, 'Un fait divers');
    assert.ok(!week[0].topics.some((x) => x.title === 'Trop vieux'));
  } finally { fs.rmSync(where, { recursive: true, force: true }); }
});

test('le journal ne garde que des adresses web et borne ses textes', () => {
  const where = dir(), journal = new WeekJournal(where);
  try {
    journal.record('moi', '2026-12-07', [{ name: 'X', topics: [topic('Sans lien sûr', ['javascript:alert(1)']), topic('A'.repeat(900), ['https://ok.test/1'], { image: 'data:image/png;base64,AAA' })] }]);
    const [only] = journal.week('moi', '2026-12-07')[0].topics;
    assert.equal(only.title.length, 300);
    assert.equal(only.image, null);
  } finally { fs.rmSync(where, { recursive: true, force: true }); }
});

test('la semaine en revue demande à Claude les grandes nouvelles des sept jours, en disant combien de jours chacune a duré', async () => {
  const seen = [];
  globalThis.fetch = replying('[{"page": 1, "points": [{"text": "Le budget fédéral a dominé la semaine.", "topics": [1]}]}]', seen);
  const pages = [{ name: 'Nouvelles', topics: [{ ...topic('Budget fédéral déposé', ['https://n.test/1']), days: 3 }] }];
  const result = await fetchEdition({ model: 'claude-opus-5-5', points: 5, week: true }, 'cle', pages);
  assert.equal(result.pages[0][0].text, 'Le budget fédéral a dominé la semaine.');
  assert.match(seen[0].system, /weekly review/);
  assert.match(seen[0].messages[0].content, /in the news 3 days/);
});

test('une question choisit les articles qui en parlent, titre d’abord, sans les mots trop courants', () => {
  assert.deepEqual(termsOf('Qu’est-ce qui se passe avec la Banque du Canada ?'), ['banque', 'canada']);
  const now = Date.parse('2026-12-11T12:00:00Z');
  const articles = [
    { title: 'La Banque du Canada baisse son taux', summary: '', link: 'https://a.test/1', date: now - 3600e3 },
    { title: 'Météo : froid intense', summary: 'Le Canada grelotte', link: 'https://a.test/2', date: now },
    { title: 'Recette de tourtière', summary: '', link: 'https://a.test/3', date: now },
    { title: 'La Banque du Canada baisse son taux', summary: '', link: 'https://a.test/1', date: now },
    { title: 'Les banques canadiennes et leurs profits', summary: '', link: 'https://a.test/4', date: now - 5 * 864e5 },
  ];
  const chosen = relevantArticles('Qu’est-ce qui se passe avec la Banque du Canada ?', articles, { now });
  assert.deepEqual(chosen.map((a) => a.link), ['https://a.test/1', 'https://a.test/4', 'https://a.test/2']);
  assert.deepEqual(relevantArticles('quoi de neuf ?', articles, { now }), []);
});

test('la question : « aujourd’hui » et la date des articles sont celles d’ici, pas celles de Greenwich', async () => {
  const seen = [];
  globalThis.fetch = replying('Rien de neuf.', seen);
  // Le 31 décembre à 21 h : à Greenwich, c'est déjà le 1er janvier.
  const now = new Date(2026, 11, 31, 21).getTime();
  await answerQuestion('Quoi de neuf aujourd’hui ?', [{ title: 'Feux de fin d’année', source: 'Média A', link: 'https://a.test/1', date: now - 30 * 60e3 }], 'claude-opus-5-5', 'cle', null, now);
  assert.match(seen[0].system, /Today is 2026-12-31\./);
  assert.match(seen[0].messages[0].content, /1\. \[Média A · 2026-12-31\] Feux/);
});

test('la réponse ne garde que les renvois vers des articles fournis, renumérotés dans l’ordre de lecture', async () => {
  const seen = [];
  globalThis.fetch = replying('Le taux baisse [3][3]. Les banques suivent [1]. Inventé [9].', seen);
  const articles = [
    { title: 'Les banques suivent', source: 'Média A', link: 'https://a.test/1' },
    { title: 'Autre', source: 'Média B', link: 'https://a.test/2' },
    { title: 'Le taux baisse', source: 'Média C', link: 'https://a.test/3', date: new Date(2026, 11, 10, 12).getTime() },
  ];
  const answer = await answerQuestion('Le taux de la Banque ?', articles, 'claude-opus-5-5', 'cle');
  assert.equal(answer.text, 'Le taux baisse [1]. Les banques suivent [2]. Inventé.');
  assert.deepEqual(answer.sources.map((x) => [x.n, x.link]), [[1, 'https://a.test/3'], [2, 'https://a.test/1']]);
  assert.match(seen[0].messages[0].content, /<question>Le taux de la Banque \?<\/question>/);
  assert.match(seen[0].messages[0].content, /3\. \[Média C · 2026-12-10\] Le taux baisse/);
  await assert.rejects(answerQuestion('x', articles, 'claude-opus-5-5', ''), /Clé Anthropic manquante/);
});
