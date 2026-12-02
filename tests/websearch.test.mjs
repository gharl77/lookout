// Recherche web : moteur du profil, raccourcis « !mot » connus ou à soi, et la carte « Recherche web » (une section locale).
import test from 'node:test';
import assert from 'node:assert/strict';
import { webSearch, searchEngine, searchBang, normalize, newSection, template, fetchSignature, LOCAL_KINDS, KINDS, BANGS, SEARCH_ENGINES } from '../public/shared.js';

test('sans raccourci, le moteur du profil ; avec un raccourci connu, son site', () => {
  assert.deepEqual(webSearch('chats mignons', {}), { url: 'https://duckduckgo.com/?q=chats%20mignons', name: 'DuckDuckGo', bang: null });
  assert.equal(webSearch('chats', { searchEngine: 'google' }).url, 'https://www.google.com/search?q=chats');
  assert.equal(webSearch('!yt chats & chiens', {}).url, 'https://www.youtube.com/results?search_query=chats%20%26%20chiens');
  assert.equal(webSearch('chats !yt', {}).url, 'https://www.youtube.com/results?search_query=chats', 'le raccourci peut venir après les mots');
  assert.equal(webSearch('!YT chats', {}).bang, 'yt', 'en majuscules aussi');
  assert.equal(webSearch('!yt', {}).url, 'https://www.youtube.com', 'seul : le site');
  assert.equal(webSearch('!w Montréal', {}, 'fr').url, 'https://fr.wikipedia.org/w/index.php?search=Montr%C3%A9al', 'Wikipédia dans la langue de l’interface');
  assert.equal(webSearch('!w Montreal', {}, 'en').url, 'https://en.wikipedia.org/w/index.php?search=Montreal');
  assert.equal(webSearch('!gm 1000 rue De La Gauchetière', {}).url, 'https://www.google.com/maps/search/1000%20rue%20De%20La%20Gaucheti%C3%A8re');
  assert.equal(webSearch('   ', {}), null);
  assert.equal(webSearch('a!b c', {}).bang, null, 'un « ! » au milieu d’un mot n’est pas un raccourci');
});

test('un raccourci inconnu va chez DuckDuckGo tel quel ; ceux de la personne passent devant', () => {
  assert.deepEqual(webSearch('!imdb dune', {}), { url: 'https://duckduckgo.com/?q=!imdb%20dune', name: 'DuckDuckGo', bang: 'imdb' });
  const general = { bangs: [{ bang: 'imdb', name: 'IMDb', url: 'https://www.imdb.com/find/?q=%s' }, { bang: 'yt', name: 'Invidious', url: 'https://invidious.maison.test/search?q=%s' }, { bang: 'x', name: 'Piège', url: 'javascript:alert(1)//%s' }] };
  assert.equal(webSearch('!imdb dune', general).url, 'https://www.imdb.com/find/?q=dune');
  assert.equal(webSearch('!yt chats', general).name, 'Invidious');
  assert.equal(webSearch('!x y', general).url, 'https://duckduckgo.com/?q=!x%20y', 'une adresse qui n’est pas du web est ignorée');
  for (const [bang, , url] of BANGS) assert.match(url, /^https:\/\/[^\s]+%s/, bang);
});

test('moteur à soi : SearXNG à son adresse, ou une adresse avec %s ; sinon DuckDuckGo', () => {
  assert.deepEqual(searchEngine({ searchEngine: 'custom', searchURL: 'https://searx.maison.test/' }), { name: 'searx.maison.test', url: 'https://searx.maison.test/search?q=%s' });
  assert.equal(webSearch('x y', { searchEngine: 'custom', searchURL: 'http://192.0.2.10:8080/search?q=%s&language=fr' }).url, 'http://192.0.2.10:8080/search?q=x%20y&language=fr');
  assert.equal(searchEngine({ searchEngine: 'custom', searchURL: 'javascript:alert(1)' }).name, 'DuckDuckGo');
  assert.equal(searchEngine({ searchEngine: 'custom', searchURL: '' }).name, 'DuckDuckGo');
  assert.equal(searchEngine({ searchEngine: 'altavista' }).name, 'DuckDuckGo');
  for (const [id, , url] of SEARCH_ENGINES) if (id !== 'custom') assert.match(url, /^https:\/\/[^\s]+%s$/, id);
});

test('les réglages de recherche sont ramenés à ce qui est permis', () => {
  const { general } = normalize({ sections: [], general: { webSearch: 'non', searchEngine: 'altavista', searchURL: `  https://x.test/${'a'.repeat(3000)}`, bangs: [{ bang: '!! My Bang ', name: 'Mien', url: ' https://x.test/?q=%s ' }, 'nope', ...Array.from({ length: 40 }, () => searchBang('b', '', 'https://y.test/%s'))] } });
  assert.equal(general.webSearch, true, 'seul « false » l’éteint');
  assert.equal(general.searchEngine, 'duckduckgo');
  assert.equal(general.searchURL.length, 2000);
  assert.equal(general.bangs.length, 30);
  assert.deepEqual({ ...general.bangs[0], id: undefined }, { id: undefined, bang: 'mybang', name: 'Mien', url: 'https://x.test/?q=%s' });
  assert.equal(normalize({ sections: [], general: { webSearch: false } }).general.webSearch, false);
});

test('la carte « Recherche web » est une section locale, sans rien à demander au serveur', () => {
  assert.ok(LOCAL_KINDS.has('search'));
  assert.ok(KINDS.search);
  const s = normalize({ sections: [{ kind: 'search', search: { focus: 'oui' } }] }).sections[0];
  assert.deepEqual(s.search, { focus: false });
  assert.equal(template('search').search.focus, false);
  const a = newSection('search'), b = structuredClone(a);
  b.search.focus = true;
  assert.equal(fetchSignature(a, 'metric'), fetchSignature(b, 'metric'));
});
