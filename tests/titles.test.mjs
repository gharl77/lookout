// Titres et résumés des autres langues (lib/titles.js) : ce qui part chez Claude, ce qu'on garde, et ce que la page reçoit.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TitleTranslations, guessTextLang } from '../lib/titles.js';
import { translateHeadlines } from '../lib/summary.js';
import { articleFilter } from '../public/shared.js';

const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; });
const file = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-titres-')), 'titles.json');

const english = { id: '1', source: 'Wire', title: 'The government says it will raise the tariff on steel', summary: 'The minister said the new rate is for all of the imports.' };
const short = { id: '2', source: 'Wire', title: 'Apple unveils iPad', summary: '' };
const french = { id: '3', source: 'La Presse', title: 'Le budget est déposé à Ottawa', summary: 'La ministre a présenté les grandes lignes du plan pour les familles.' };
const fake = (seen) => async (items) => { seen.push(...items.map((x) => x.title)); return items.map((x) => ({ title: `FR ${x.title}`, summary: x.summary && `FR ${x.summary}` })); };

test('la langue se reconnaît à ses mots courants, et reste inconnue quand il y en a trop peu', () => {
  assert.equal(guessTextLang(`${english.title} ${english.summary}`).lang, 'en');
  assert.equal(guessTextLang(`${french.title} ${french.summary}`).lang, 'fr');
  assert.equal(guessTextLang('Die Regierung hat das Budget für 2027 vorgestellt').lang, 'de');
  assert.equal(guessTextLang('Apple unveils iPad').lang, '');
});

test('seuls les articles d’une autre langue sont demandés, une seule fois, et gardent leurs mots d’origine', async () => {
  const where = file(), titles = new TitleTranslations(where), sent = [];
  const first = titles.apply([english, short, french], 'fr');
  // Le titre court, sans mot courant, prend la langue de sa source.
  assert.deepEqual(first.missing.map((x) => x.title), [english.title, short.title]);
  assert.deepEqual(first.articles, [english, short, french]);
  const job = titles.request(first.missing, 'moi', fake(sent));
  assert.ok(titles.request(first.missing, 'moi', fake(sent)), 'la demande en route est attendue, pas refaite');
  await job;
  assert.equal(sent.length, 2);
  const [a, b, c] = titles.apply([english, short, french], 'fr').articles;
  assert.equal(a.title, `FR ${english.title}`);
  assert.equal(a.original.title, english.title);
  assert.equal(b.summary, '');
  assert.equal(c, french);
  // Un mot-clé ou un mot masqué écrit dans la langue d'origine vaut toujours.
  assert.ok(articleFilter({ includeKeywords: 'tariff', maxAgeHours: 0 })(a));
  assert.ok(!articleFilter({ excludeKeywords: 'steel', maxAgeHours: 0 })(a));
  // Gardé sur disque : après un redémarrage, rien n'est repayé.
  titles.flush();
  assert.equal(new TitleTranslations(where).apply([english], 'fr').missing.length, 0);
});

test('les autres médias d’une nouvelle de L’essentiel sont traduits aussi', async () => {
  const titles = new TitleTranslations(file()), story = { ...french, members: [french, english] };
  await titles.request(titles.apply([story], 'fr').missing, 'moi', fake([]));
  assert.equal(titles.apply([story], 'fr').articles[0].members[1].title, `FR ${english.title}`);
});

test('ce qui est déjà dans la langue n’est pas redemandé ; après un échec, on attend', async () => {
  let now = 1_000_000;
  const titles = new TitleTranslations(file(), { now: () => now }), missing = titles.apply([english], 'fr').missing;
  const warn = console.warn;
  console.warn = () => {};
  try { await titles.request(missing, 'moi', async () => { throw new Error('Clé Anthropic refusée'); }); } finally { console.warn = warn; }
  assert.equal(titles.request(missing, 'moi', fake([])), null);
  now += 11 * 60e3;
  await titles.request(missing, 'moi', async (items) => items.map(() => null));
  const after = titles.apply([english], 'fr');
  assert.deepEqual([after.missing.length, after.articles[0]], [0, english]);
});

test('Claude reçoit les titres numérotés, et ce qu’il dit déjà traduit reste tel quel', async () => {
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push(JSON.parse(init.body));
    const answer = [{ n: 1, title: 'Hausse du tarif sur l’acier', summary: 'Le ministre l’a dit.' }, { n: 2, same: true }];
    return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(answer) }], model: 'claude-haiku-5-5', usage: { input_tokens: 10, output_tokens: 5 }, stop_reason: 'end_turn' }), { status: 200 });
  };
  const done = await translateHeadlines([english, french], 'claude-haiku-5-5', 'cle');
  assert.deepEqual(done, [{ title: 'Hausse du tarif sur l’acier', summary: 'Le ministre l’a dit.' }, null]);
  assert.equal(sent[0].model, 'claude-haiku-5-5');
  assert.deepEqual(JSON.parse(sent[0].messages[0].content).map((x) => x.n), [1, 2]);
});
