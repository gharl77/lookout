// Sujets regroupés : plusieurs sources, un même événement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { topicClusters, topicWords } from '../public/shared.js';

const now = Date.now();
const article = (id, title, source, hoursAgo = 0) => ({ id, title, source, link: `https://exemple.test/${id}`, date: now - hoursAgo * 3600e3 });

test('les mots courants, les accents et les pluriels ne comptent pas', () => {
  assert.deepEqual([...topicWords('Les dépenses de défense du Canada, selon le Pentagone')].sort(), ['canada', 'defense', 'depens', 'pentagone']);
  assert.ok(topicWords('Le Canadien s’incline 6-0').has('6-0'));
});

test('deux sources sur le même événement forment un sujet ; les autres nouvelles restent seules', () => {
  const list = [
    article('a', 'Le Pentagone critique les dépenses de défense du Canada', 'Radio-Canada'),
    article('b', 'Dépenses de défense : le Pentagone critique le Canada', 'La Presse', 2),
    article('c', 'Le Canadien s’incline 6-0 face à l’Avalanche', 'RDS'),
    article('d', 'L’Avalanche écrase le Canadien 6-0 au Colorado', 'La Presse', 1),
    article('e', 'Budget du Québec : hausse des taxes sur le tabac', 'Le Devoir'),
    article('f', 'Toronto council approves new transit budget', 'CBC'),
  ];
  const topics = topicClusters(list);
  assert.equal(topics.get('a'), topics.get('b'));
  assert.equal(topics.get('c'), topics.get('d'));
  assert.notEqual(topics.get('a'), topics.get('c'));
  assert.equal(topics.has('e'), false);
  assert.equal(topics.has('f'), false);
});

test('un même titre à plus de deux jours d’écart n’est pas le même événement', () => {
  const topics = topicClusters([article('a', 'Le Pentagone critique les dépenses de défense du Canada', 'A'), article('b', 'Le Pentagone critique les dépenses de défense du Canada', 'B', 60)]);
  assert.equal(topics.size, 0);
});

test('le même article repris deux fois par une source ne fait pas un sujet', () => {
  const twice = { ...article('a', 'Le Pentagone critique les dépenses de défense du Canada', 'A'), id: 'a2' };
  assert.equal(topicClusters([article('a', 'Le Pentagone critique les dépenses de défense du Canada', 'A'), { ...twice, link: 'https://exemple.test/a' }]).size, 0);
});

test('le même événement en français et en anglais forme un sujet (TVA Nouvelles, Noovo, CBC, CTV)', () => {
  const topics = topicClusters([
    article('a', 'Le chef des démocrates au Sénat, Chuck Schumer, prendra sa retraite en 2028', 'TVA Nouvelles'),
    article('b', 'Senate Democratic leader Chuck Schumer won’t run in 2028, ending a career that’s shaped his party', 'CBC', 1),
    article('c', 'U.S. Senate Democratic leader Chuck Schumer won’t run in 2028', 'CTV', 2),
    article('d', 'Un incendie dans un tunnel fait 26 morts en Chine', 'Noovo'),
    article('e', 'Fire breaks out in Chinese traffic tunnel, killing 26', 'CTV', 1),
    article('f', 'Les Alouettes embauchent un nouvel entraîneur', 'TVA Sports'),
  ]);
  assert.equal(topics.get('a'), topics.get('b'));
  assert.equal(topics.get('a'), topics.get('c'));
  assert.equal(topics.get('d'), topics.get('e'));
  assert.notEqual(topics.get('a'), topics.get('d'));
  assert.equal(topics.has('f'), false);
});

test('deux titres différents sur le même match se rejoignent par leurs résumés', () => {
  const list = [
    { ...article('a', 'Les Capitals signent une victoire écrasante face aux Flames', 'Radio-Canada'), summary: 'Les Capitals de Washington ont pulvérisé les Flames 10-3, samedi, à Calgary.' },
    { ...article('b', 'Samedi dans la LNH | Les Capitals éteignent les Flames 10-3', 'La Presse', 1), summary: 'Boone Jenner et Dylan Strome ont signé des doublés, Cole Hutson a obtenu quatre passes et les Capitals de Washington ont pulvérisé les Flames de Calgary 10-3, samedi.' },
  ];
  assert.equal(topicClusters(list.map((a) => ({ ...a, summary: '' }))).size, 0, 'les titres seuls ne suffisent pas');
  const topics = topicClusters(list);
  assert.equal(topics.get('a'), topics.get('b'));
});

test('le lexique bilingue ne traduit que ses mots : « plan » n’est pas « avion », « fires » est bien « fire »', () => {
  assert.ok(!topicWords('Un nouveau plan pour Montréal').has('plane'));
  assert.ok(topicWords('Les avions cloués au sol').has('plane'));
  assert.deepEqual([...topicWords('Fires rage in Quebec')].includes('fire'), [...topicWords('Un incendie ravage le Québec')].includes('fire'));
});
