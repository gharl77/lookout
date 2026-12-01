// Sujets suivis : Google Actualités pour l'étendue, Bing Actualités pour l'adresse directe des articles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { topicAddress, bingAddress, alike, joinTopic, isGoogleLink } from '../lib/topics.js';
import { isTopicFeed } from '../public/shared.js';

const GOOGLE = 'https://news.google.com/rss/search?q=tramway+de+Qu%C3%A9bec&hl=fr-CA&gl=CA&ceid=CA:fr', HOUR = 3600e3, NOW = Date.UTC(2026, 11, 1);
const google = (id, title, hours, extra = {}) => ({ id, title, link: `https://news.google.com/rss/articles/${id}`, date: NOW - hours * HOUR, summary: '', image: null, ...extra });
const bing = (id, title, hours, extra = {}) => ({ id, title, link: `https://journal.test/${id}`, date: NOW - hours * HOUR, summary: 'Chapeau', image: 'https://journal.test/i.jpg', ...extra });

test('un sujet se demande sur la semaine, sauf si la recherche dit déjà quand', () => {
  assert.equal(new URL(topicAddress(GOOGLE)).searchParams.get('q'), 'tramway de Québec when:7d');
  assert.equal(new URL(topicAddress(GOOGLE.replace('Qu%C3%A9bec', 'Qu%C3%A9bec+when:1d'))).searchParams.get('q'), 'tramway de Québec when:1d');
  const address = new URL(bingAddress(topicAddress(GOOGLE)));
  assert.deepEqual([address.host, address.searchParams.get('q'), address.searchParams.get('setlang'), address.searchParams.get('qft')], ['www.bing.com', 'tramway de Québec', 'fr-CA', 'interval="8"']);
  assert.equal(isTopicFeed(GOOGLE), true);
  assert.equal(isTopicFeed('https://exemple.test/rss'), false);
  assert.equal(isGoogleLink('https://news.google.com/rss/articles/abc'), true);
  assert.equal(isGoogleLink('https://exemple.test/articles/abc'), false);
});

test('deux titres du même article se reconnaissent, deux articles voisins non', () => {
  assert.ok(alike('Tramway de Québec : le chantier débute lundi', 'Tramway de Québec: le chantier débute lundi - Le Soleil') >= 0.9);
  assert.ok(alike('Tramway de Québec : le chantier débute lundi', 'Le chantier du pont de Québec retardé') < 0.9);
  assert.equal(alike('', 'Un titre'), 0);
});

test('un article que les deux donnent garde son identité, et reçoit l’adresse directe', () => {
  const out = joinTopic([google('g1', 'Tramway : le chantier débute lundi', 2), google('g2', 'Résumé du match', 1)], [bing('b1', 'Tramway : le chantier débute lundi', 3), bing('b2', 'Résumé du match', 100), bing('b3', 'Une tout autre nouvelle', 4)]);
  assert.deepEqual(out.map((a) => [a.id, a.link, a.summary]), [['g1', 'https://journal.test/b1', 'Chapeau'], ['g2', 'https://news.google.com/rss/articles/g2', ''], ['b2', 'https://journal.test/b2', 'Chapeau'], ['b3', 'https://journal.test/b3', 'Chapeau']]);
  // Le fil de Bing ne donne pas les mêmes chaque fois : ce qu'il a dit d'un article reste su.
  assert.equal(joinTopic([google('g1', 'Tramway : le chantier débute lundi', 2)], [])[0].link, 'https://journal.test/b1');
  // Les pages de MSN ne se lisent pas : l'adresse de Google reste.
  assert.equal(joinTopic([google('g3', 'Un titre repris par MSN ce matin', 2)], [bing('b4', 'Un titre repris par MSN ce matin', 2, { link: 'https://www.msn.com/fr-ca/x' })])[0].link, 'https://news.google.com/rss/articles/g3');
});
