import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { buildEpub, bodyOf, xml, zip } from '../lib/epub.js';
import { buildMessage } from '../lib/mail.js';

/** Lit les entrées d'un ZIP (répertoire central) : { nom: { method, data } }. */
function entries(buffer) {
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])), count = buffer.readUInt16LE(end + 10);
  let at = buffer.readUInt32LE(end + 16);
  const out = {};
  for (let n = 0; n < count; n++) {
    const method = buffer.readUInt16LE(at + 10), size = buffer.readUInt32LE(at + 20), name = buffer.toString('utf8', at + 46, at + 46 + buffer.readUInt16LE(at + 28)), local = buffer.readUInt32LE(at + 42);
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28), raw = buffer.subarray(start, start + size);
    out[name] = { method, data: method === 8 ? zlib.inflateRawSync(raw) : raw, crc: buffer.readUInt32LE(at + 16) };
    at += 46 + buffer.readUInt16LE(at + 28);
  }
  return out;
}

const article = { title: 'Tempête <forte> & froid', source: 'Média', date: Date.UTC(2026, 11, 16, 17), link: 'https://exemple.test/a', blocks: [
  { type: 'h', text: 'Le point' }, { type: 'p', text: 'Bonjour', runs: [{ t: 'Bon', b: 1 }, { t: 'jour', h: 'https://x.test/?a=1&b=2' }, { t: ' !', i: 1 }] },
  { type: 'li', text: 'un' }, { type: 'li', text: 'deux' }, { type: 'img', src: 'https://x.test/i.jpg', alt: 'photo' }, { type: 'quote', text: 'Citation' }, { type: 'pre', text: 'a < b' }] };

test('le ZIP : mimetype en premier et sans compression, le reste relisible', () => {
  const book = zip([{ name: 'mimetype', data: 'application/epub+zip', store: true }, { name: 'a/b.txt', data: 'é'.repeat(500) }]);
  assert.equal(book.toString('latin1', 30, 38), 'mimetype');
  assert.equal(book.toString('latin1', 38, 58), 'application/epub+zip');
  const found = entries(book);
  assert.equal(found.mimetype.method, 0);
  assert.equal(found['a/b.txt'].method, 8);
  assert.equal(found['a/b.txt'].data.toString(), 'é'.repeat(500));
  assert.equal(found['a/b.txt'].crc, zlib.crc32 ? zlib.crc32(Buffer.from('é'.repeat(500))) : found['a/b.txt'].crc);
});

test('les blocs : gras, italique, lien, listes, citation ; pas d\'image ; tout est échappé', () => {
  const html = bodyOf(article.blocks);
  assert.match(html, /<h2>Le point<\/h2>/);
  assert.match(html, /<p><strong>Bon<\/strong><a href="https:\/\/x\.test\/\?a=1&amp;b=2">jour<\/a><em> !<\/em><\/p>/);
  assert.match(html, /<ul><li>un<\/li><li>deux<\/li><\/ul>/);
  assert.match(html, /<blockquote><p>Citation<\/p><\/blockquote>/);
  assert.match(html, /<pre>a &lt; b<\/pre>/);
  assert.ok(!html.includes('<img') && !html.includes('photo'));
  assert.equal(xml('a\u0001b<\ud800c "é"'), 'ab&lt;c &quot;é&quot;');
  assert.ok(!bodyOf([{ type: 'p', text: '<script>x</script>' }]).includes('<script>'));
});

test('le livre : structure EPUB, un chapitre par article, table des matières', () => {
  const book = buildEpub({ title: 'Lookout : lectures', lang: 'fr', articles: [article, { ...article, title: 'Deuxième', blocks: [] }], labels: { open: 'Lire sur le site', empty: 'Vide' } });
  const found = entries(book);
  assert.deepEqual(Object.keys(found).slice(0, 2), ['mimetype', 'META-INF/container.xml']);
  assert.equal(found.mimetype.data.toString(), 'application/epub+zip');
  const opf = found['OEBPS/content.opf'].data.toString();
  assert.match(opf, /<dc:title>Lookout : lectures<\/dc:title>/);
  assert.match(opf, /<dc:language>fr<\/dc:language>/);
  assert.equal((opf.match(/<itemref /g) ?? []).length, 2);
  const chapter = found['OEBPS/a001.xhtml'].data.toString();
  assert.match(chapter, /<h1>Tempête &lt;forte&gt; &amp; froid<\/h1>/);
  assert.ok(chapter.includes(`Média · ${new Date(article.date).toLocaleDateString('fr-CA', { dateStyle: 'long' })}`));
  assert.match(chapter, /<a href="https:\/\/exemple\.test\/a">Lire sur le site<\/a>/);
  assert.match(found['OEBPS/a002.xhtml'].data.toString(), /<p>Vide<\/p>/);
  assert.match(found['OEBPS/nav.xhtml'].data.toString(), /a002\.xhtml">Deuxième/);
  assert.match(found['OEBPS/toc.ncx'].data.toString(), /playOrder="2"/);
  assert.throws(() => buildEpub({ title: 'x', articles: [] }));
});

test('le courriel avec pièce jointe : multipart/mixed, le texte d\'abord, le livre en base64', () => {
  const data = Buffer.from('PK-contenu-du-livre');
  const raw = buildMessage({ from: 'lookout@exemple.test', to: 'liseuse@kindle.com', subject: 'Un livre', text: 'Voici', html: '<p>Voici</p>', attachments: [{ name: 'Mon livre é.epub', type: 'application/epub+zip', data }, { name: 'x', type: 'pas un type', data }] });
  assert.match(raw, /Content-Type: multipart\/mixed; boundary="(lookout-mix-[0-9a-f]+)"/);
  const boundary = /multipart\/mixed; boundary="([^"]+)"/.exec(raw)[1];
  assert.equal(raw.split(`--${boundary}\r\n`).length - 1, 2);   // le message, puis un seul fichier (l'autre type est refusé)
  assert.ok(raw.indexOf('multipart/alternative') < raw.indexOf('application/epub+zip'));
  assert.match(raw, /Content-Disposition: attachment; filename="Mon_livre_\.epub"/);
  assert.ok(raw.includes(data.toString('base64')));
  assert.ok(raw.trimEnd().endsWith(`--${boundary}--`));
  // Sans pièce jointe, le message reste celui d'avant.
  const plain = buildMessage({ from: 'a@exemple.test', to: 'b@exemple.test', subject: 's', text: 't', html: '<p>h</p>' });
  assert.ok(!plain.includes('multipart/mixed') && plain.includes('multipart/alternative'));
});
