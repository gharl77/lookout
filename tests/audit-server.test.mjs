// Ce qu'un profil demande au lecteur ne change pas ce que voient les autres.
import test from 'node:test';
import assert from 'node:assert/strict';
import { directAddress, joinTopic } from '../lib/topics.js';

const NOW = Date.now();
/** Bing répond, pour chaque recherche, les articles dont le titre contient les mots cherchés. */
function bing(t, articles) {
  const real = globalThis.fetch, asked = [];
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (input) => { const url = new URL(String(input)); asked.push(url.searchParams.get('q')); return new Response(url.searchParams.get('q'), { headers: { 'Content-Type': 'text/plain' } }); };
  const parse = (words) => ({ articles: articles.filter((a) => a.title.toLowerCase().includes(words.toLowerCase())) });
  return { asked, parse };
}

test('un titre inventé ne choisit pas l’adresse d’un article Google pour les autres profils', async (t) => {
  const link = 'https://news.google.com/rss/articles/abc-poison';
  const { parse } = bing(t, [
    { title: 'Le maire annonce un nouveau parc au centre-ville', link: 'https://journal.example/parc', date: NOW },
    { title: 'Une publicité déguisée en nouvelle importante', link: 'https://piege.example/pub', date: NOW },
  ]);
  // Un profil demande le lien de Google avec le titre d'un autre article.
  assert.equal(await directAddress({ link, title: 'Une publicité déguisée en nouvelle importante', source: '', date: NOW }, parse), 'https://piege.example/pub');
  // Un autre profil, avec le vrai titre, reçoit le vrai article ; et son fil n'est pas touché.
  assert.equal(await directAddress({ link, title: 'Le maire annonce un nouveau parc au centre-ville', source: '', date: NOW }, parse), 'https://journal.example/parc');
  const [card] = joinTopic([{ link, title: 'Le maire annonce un nouveau parc au centre-ville', date: NOW }], []);
  assert.equal(card.link, link);
});

test('un titre sans réponse ne rend pas l’article introuvable pour les autres', async (t) => {
  const link = 'https://news.google.com/rss/articles/abc-introuvable';
  const { parse, asked } = bing(t, [{ title: 'La ville déneige les rues du quartier ce soir', link: 'https://journal.example/neige', date: NOW }]);
  assert.equal(await directAddress({ link, title: 'zzz rien du tout zzz', source: '', date: NOW }, parse), null);
  assert.equal(await directAddress({ link, title: 'La ville déneige les rues du quartier ce soir', source: '', date: NOW }, parse), 'https://journal.example/neige');
  // La même demande est gardée : pas de nouvelle recherche.
  assert.equal(await directAddress({ link, title: 'La ville déneige les rues du quartier ce soir', source: '', date: NOW }, parse), 'https://journal.example/neige');
  assert.equal(await directAddress({ link, title: 'zzz rien du tout zzz', source: '', date: NOW }, parse), null);
  assert.equal(asked.length, 2);
});

test('ce que donne le fil du sujet (Google et Bing réunis) sert toujours au lecteur', async (t) => {
  const link = 'https://news.google.com/rss/articles/abc-fil';
  const { parse, asked } = bing(t, []);
  joinTopic([{ link, title: 'Tempête de neige attendue sur la région demain', date: NOW }], [{ link: 'https://meteo.example/tempete', title: 'Tempête de neige attendue sur la région demain', date: NOW }]);
  assert.equal(await directAddress({ link, title: 'autre chose', source: '', date: NOW }, parse), 'https://meteo.example/tempete');
  assert.equal(asked.length, 0);
});
