// Règles automatiques : quels articles une règle prend, une seule fois, et ce qu'on en fait.
import test from 'node:test';
import assert from 'node:assert/strict';
import { activeRules, ruledSections, ruleMatches, ruleActions, rememberArticles, RULE_MEMORY_MS } from '../lib/rules.js';
import { normalize, newSection, articleRule } from '../public/shared.js';

const T = 1_800_000_000_000, M = 60e3;
const article = (id, title, seen, more = {}) => ({ id, key: `k-${id}`, title, link: `https://exemple.test/${id}`, source: 'Exemple', date: seen - M, seen, summary: '', ...more });

test('une règle ne prend que les articles reçus depuis le passage précédent, après sa création, et que la carte montrerait', () => {
  const sports = newSection('feed', { title: 'Sports' }), news = newSection('feed', { title: 'Nouvelles' }), videos = newSection('feed', { title: 'Vidéos', enabled: false });
  const config = normalize({ sections: [sports, news, videos], general: { muteKeywords: 'pub', rules: [
    { ...articleRule('Canadiens'), created: T - 60 * M, label: 'Hockey' },
    { ...articleRule('Hydro-Québec, « panne »'), section: news.id, keep: false, read: true, notify: true, created: T - 10 * M },
    { ...articleRule(''), created: 0 },                                   // sans mots : ne fait rien
    { ...articleRule('météo'), keep: false, created: 0 },                // aucune action
    { ...articleRule('neige'), enabled: false, created: 0 },
  ] } });
  const rules = activeRules(config.general);
  assert.deepEqual(rules.map((r) => r.words), ['Canadiens', 'Hydro-Québec, « panne »']);
  assert.deepEqual(ruledSections(config, rules).map((s) => s.title), ['Sports', 'Nouvelles']);   // une section éteinte n'est pas regardée
  const [s, n] = config.sections;
  const list = [
    article('a', 'Les Canadiens gagnent en prolongation', T - 2 * M),
    article('b', 'Les Canadiens échangent un défenseur', T - 30 * M),         // avant le passage précédent : déjà vu
    article('c', 'Pub : les Canadiens en solde', T - 2 * M),                    // masqué partout
    article('d', 'Hydro-Québec annonce une panne majeure', T - 2 * M),
    article('e', 'Une panne chez Hydro-Québec', T + M),                         // reçu pendant ce passage : au prochain
    article('f', 'Les Canadiens à Boston', T - 2 * M, { link: 'javascript:alert(1)' }),
  ];
  const since = T - 5 * M;
  assert.deepEqual(ruleMatches(rules, s, list, config.general, since, T).map((x) => x.article.id), ['a']);   // la règle de Nouvelles ne regarde pas Sports
  const inNews = ruleMatches(rules, n, list, config.general, since, T);
  assert.deepEqual(inNews.map((x) => [x.rule.words, x.article.id, x.word]), [['Canadiens', 'a', 'Canadiens'], ['Hydro-Québec, « panne »', 'd', 'Hydro-Québec']]);
  // Le passage suivant prend ce qui est arrivé entre-temps, et seulement ça.
  assert.deepEqual(ruleMatches(rules, n, list, config.general, T, T + 5 * M).map((x) => x.article.id), ['e']);
  // Une règle toute neuve ne reprend pas ce qui est arrivé avant elle.
  const fresh = [{ ...rules[0], created: T }];
  assert.deepEqual(ruleMatches(fresh, s, list, config.general, since, T), []);
});

test('un article pris par deux règles est gardé une fois, avec les deux étiquettes, et annoncé une fois', () => {
  const a = article('a', 'Les Canadiens et Hydro-Québec', T), b = article('b', 'Hydro-Québec', T);
  const one = { ...articleRule('Canadiens'), label: 'Hockey', notify: true }, two = { ...articleRule('Hydro'), label: 'Énergie', read: true, notify: true }, three = { ...articleRule('Hydro'), label: 'Hockey' };
  const done = ruleActions([{ rule: one, article: a, word: 'Canadiens' }, { rule: two, article: a, word: 'Hydro' }, { rule: three, article: a, word: 'Hydro' }, { rule: two, article: b, word: 'Hydro' }]);
  assert.deepEqual(done.keep.map((x) => [x.article.id, x.labels]), [['a', ['Hockey', 'Énergie']], ['b', ['Énergie']]]);
  assert.deepEqual(done.read.map((x) => x.id), ['a', 'b']);
  assert.deepEqual(done.notify.map((x) => [x.article.id, x.word]), [['a', 'Canadiens'], ['b', 'Hydro']]);
});

test('une règle d’une section disparue s’arrête au lieu de s’étendre à tous les fils', () => {
  const config = normalize({ sections: [], general: { rules: [{ ...articleRule('Canadiens'), section: 'disparue' }] } });
  assert.deepEqual([config.general.rules[0].section, config.general.rules[0].enabled], ['', false]);
  assert.equal(activeRules(config.general).length, 0);
});

test('un article reçu d’abord ailleurs, arrivé en retard dans la section, est pris une fois grâce à la mémoire des passages', () => {
  const sports = newSection('feed', { title: 'Sports' });
  const config = normalize({ sections: [sports], general: { rules: [{ ...articleRule('Canadiens'), created: T - 600 * M }] } });
  const rules = activeRules(config.general), [s] = config.sections, since = T - 5 * M;
  // Une autre copie du même fil (autre profil, autre langue) l'a reçu il y a 18 minutes ; cette section ne le montre que maintenant.
  const late = article('a', 'Les Canadiens gagnent en prolongation', T - 18 * M);
  assert.deepEqual(ruleMatches(rules, s, [late], config.general, since, T), [], 'sans mémoire, seul le moment de réception compte');
  let known = new Map([['z', T - 5 * M]]);
  assert.deepEqual(ruleMatches(rules, s, [late], config.general, since, T, known).map((x) => x.article.id), ['a']);
  known = rememberArticles(known, [late], T);
  assert.deepEqual(ruleMatches(rules, s, [late], config.general, T, T + 5 * M, known), [], 'une seule fois');
  // Reçu pendant le passage : pris tout de suite, puisque la mémoire empêche de le reprendre.
  assert.deepEqual(ruleMatches(rules, s, [article('e', 'Les Canadiens à Boston', T + M)], config.general, since, T, known).map((x) => x.article.id), ['e']);
  // Ni un article d'avant la règle, ni un vieil article qui reparaît dans le fil.
  assert.deepEqual(ruleMatches([{ ...rules[0], created: T - 10 * M }], s, [late], config.general, since, T, new Map()), []);
  assert.deepEqual(ruleMatches(rules, s, [article('v', 'Les Canadiens en 1993', T - RULE_MEMORY_MS - M)], config.general, since, T, new Map()), []);
});

test('la mémoire des passages oublie après un jour, et garde le premier moment', () => {
  const known = rememberArticles(new Map([['vieux', T - RULE_MEMORY_MS - M], ['a', T - 10 * M]]), [article('a', 'x', T), article('b', 'y', T)], T);
  assert.deepEqual([...known], [['a', T - 10 * M], ['b', T]]);
});
