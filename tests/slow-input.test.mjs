// Pages et fichiers piégés : leur lecture prend un temps proportionnel à leur taille, jamais quadratique (le serveur n'a
// qu'un fil d'exécution : une lecture lente le bloque pour tout le monde).
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { extract } from '../lib/reader.js';
import { pageLinks } from '../lib/pages.js';
import { discover } from '../lib/discover.js';

const fast = (what, run, ms = 500) => { const start = performance.now(); const result = run(); assert.ok(performance.now() - start < ms, `${what} : ${Math.round(performance.now() - start)} ms`); return result; };

test('srcset : une longue valeur sans espaces se lit vite ; les tailles et les adresses à virgules restent comprises', () => {
  fast('srcset piégé', () => extract(`<article><p>${'mot '.repeat(100)}</p>${`<img srcset="${'a'.repeat(7900)}">`.repeat(40)}</article>`, 'https://site.test/a'));
  const page = extract(`<article><img srcset="https://img.test/w_400,h_300/a.jpg 400w, https://img.test/w_1200,h_900/a.jpg 1200w, https://img.test/w_3000/a.jpg 3000w" src="/petite.jpg"><p>${'mot '.repeat(100)}</p></article>`, 'https://site.test/a');
  assert.equal(page.blocks.find((b) => b.type === 'img').src, 'https://img.test/w_1200,h_900/a.jpg');
});

test('une figure de milliers d’images cherche sa légende une seule fois', () => {
  const page = fast('figure', () => extract(`<article><p>${'mot '.repeat(100)}</p><figure>${'<img src="/i.jpg">'.repeat(20000)}<figcaption>La légende</figcaption></figure></article>`, 'https://site.test/a'), 1500);
  assert.ok(page.blocks.some((b) => b.caption === 'La légende'));
});

test('des figures imbriquées par milliers ne relancent pas chacune la recherche jusqu’à leur fermeture', () => {
  const deep = 60000, text = `<p>${'mot '.repeat(100)}</p>`;
  fast('figures imbriquées', () => extract(`<article>${text}${'<figure><img src="/i.jpg">'.repeat(deep)}${'</figure>'.repeat(deep)}</article>`, 'https://site.test/a'), 1500);
  // La légende d'une figure est la sienne : celle d'une figure qu'elle contient ne lui revient pas.
  const page = extract(`<article>${text}<figure><img src="/dehors.jpg" width="800"><figure><img src="/dedans.jpg" width="800"><figcaption>Dedans</figcaption></figure></figure></article>`, 'https://site.test/a');
  assert.deepEqual(page.blocks.filter((b) => b.type === 'img').map((b) => [b.src, b.caption]), [['https://site.test/dehors.jpg', undefined], ['https://site.test/dedans.jpg', 'Dedans']]);
});

test('des liens imbriqués par milliers ne bloquent pas la lecture des liens d’une page', () => {
  const html = `${'<a href="/section/article-long-titre">'.repeat(20000)}Un titre d’article assez long pour compter${'</a>'.repeat(20000)}`;
  fast('liens imbriqués', () => pageLinks(html, 'https://site.test/'), 1500);
});

test('un robots.txt fait de lignes vides ne bloque pas la recherche d’un fil', async (t) => {
  const server = http.createServer((q, r) => {
    if (q.url === '/robots.txt') { r.writeHead(200, { 'Content-Type': 'text/plain' }); return r.end(`${'\n'.repeat(200000)}Sitemap: http://127.0.0.1:${server.address().port}/news.xml\n`); }
    r.writeHead(q.url === '/' ? 403 : 404); r.end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const start = performance.now();
  await discover(`http://127.0.0.1:${server.address().port}/`).catch(() => null);
  assert.ok(performance.now() - start < 3000, `${Math.round(performance.now() - start)} ms`);
});
