// Comparaison de textes (accents, apostrophes, mots-clés) et adresses tapées sans « https:// ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { fold, searcher, keywordFinder, articleFilter, completeURL } from '../public/shared.js';

const article = (title, summary = '') => ({ title, summary, date: Date.now() });
const found = (keyword, title) => keywordFinder(keyword)?.(article(title)) ?? null;

test('un texte se compare sans accents, sans majuscules, quelle que soit l’apostrophe', () => {
  assert.equal(fold('L’Œuvre À Québec !'), "l'oeuvre a quebec !");
  const has = searcher("l'ia quebec");
  assert.ok(has('Le Québec et L’IA'));
  assert.ok(!has('Le Québec'));
  assert.ok(searcher('trois rivieres')('Trois-Rivières'));
  assert.equal(searcher('   '), null);
});

test('un mot-clé court doit être un mot entier, un long compte dès le début d’un mot', () => {
  for (const title of ['Le secteur social', 'Une journée spéciale', 'Les médias']) assert.equal(found('IA', title), null, title);
  for (const title of ['L’IA générative', 'les IA', 'Intelligence (IA)']) assert.equal(found('IA', title), 'IA', title);
  assert.equal(found('tarif', 'Nouveaux tarifs'), 'tarif');
  assert.equal(found('tarif', 'Une guerre tarifaire'), 'tarif');
  assert.equal(found('rif', 'Nouveaux tarifs'), null);
  assert.equal(found('quebec', 'Le Québec'), 'quebec');
  assert.equal(found("l'assemblée nationale", 'À l’Assemblée nationale'), "l'assemblée nationale");
  assert.equal(found('Trois Rivières', 'À Trois-Rivières'), 'Trois Rivières');
  assert.equal(found('ski', 'Les skis'), 'ski');
});

test('entre guillemets, le mot exact ; un symbole ou une écriture sans espaces, cherchés tels quels', () => {
  assert.equal(found('"port"', 'La porte du port'), 'port');
  assert.equal(found('« port »', 'La porte'), null);
  assert.equal(found('port', 'La porte'), 'port');
  assert.equal(found('C++', 'Le langage C++'), 'C++');
  assert.equal(found('C++', "C'est la vie"), null);
  assert.equal(found('R&D', 'Budget de R&D'), 'R&D');
  assert.equal(found('东京', '在东京举行'), '东京');
});

test('filtres d’une section : mots obligatoires, exclus et masqués partout', () => {
  const titles = ['Le social', 'L’IA au travail', 'Météo : tempête', 'Horoscope'];
  const kept = (options, general = {}) => titles.filter((title) => articleFilter(options, general)(article(title)));
  assert.deepEqual(kept({ includeKeywords: 'IA' }), ['L’IA au travail']);
  assert.deepEqual(kept({ excludeKeywords: 'IA' }), ['Le social', 'Météo : tempête', 'Horoscope']);
  assert.deepEqual(kept({}, { muteKeywords: 'horoscope, meteo' }), ['Le social', 'L’IA au travail']);
  assert.deepEqual(kept({ includeKeywords: ' , ' }), titles);
  assert.equal(keywordFinder('', ' , '), null);
  assert.equal(articleFilter({ maxAgeHours: 1 })({ title: 'x', date: Date.now() - 2 * 3600e3 }), false);
  assert.equal(articleFilter({ excludeKeywords: 'undefined' })({ title: 'Sans résumé' }), true);
});

test('une adresse tapée sans protocole est complétée ; ce qui n’en est pas une reste tel quel', () => {
  for (const [typed, full] of [['ledevoir.com', 'https://ledevoir.com'], [' ici.radio-canada.ca/rss/4159 ', 'https://ici.radio-canada.ca/rss/4159'], ['192.168.1.5:8123', 'http://192.168.1.5:8123'],
    ['10.0.0.4', 'http://10.0.0.4'], ['homeassistant.local:8123', 'http://homeassistant.local:8123'], ['localhost:8080/x', 'http://localhost:8080/x'], ['nas:5000', 'http://nas:5000'], ['a.ca:8443', 'https://a.ca:8443'],
    ['[::1]:8080', 'http://[::1]:8080'], ['exemple.québec', 'https://exemple.québec'], ['http://a.ca', 'http://a.ca'], ['HTTPS://A.CA', 'HTTPS://A.CA'], ['feed:https://a.ca/rss', 'https://a.ca/rss'], ['feed://a.ca/rss', 'https://a.ca/rss'],
    ['webcal://p.icloud.com/x', 'https://p.icloud.com/x'], ['javascript:alert(1)', 'javascript:alert(1)'], ['mailto:a@b.ca', 'mailto:a@b.ca'], ['bonjour le monde', 'bonjour le monde'], ['nas', 'nas'], ['', '']]) assert.equal(completeURL(typed), full, typed);
});
