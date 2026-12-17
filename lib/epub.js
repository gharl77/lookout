// Un livre EPUB (pour une liseuse) fait d'articles : l'EPUB est un fichier ZIP de pages XHTML. Rien à installer : le ZIP s'écrit ici.
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(data) { let c = 0xffffffff; for (const byte of data) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

/** Fichier ZIP : `files` = [{ name, data (texte ou Buffer), store }]. `store` : sans compression (le « mimetype » d'un EPUB). */
export function zip(files, now = new Date()) {
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const date = (Math.max(0, now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [], central = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8'), raw = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data, 'utf8');
    const packed = file.store ? raw : zlib.deflateRawSync(raw, { level: 9 }), method = file.store ? 0 : 8, crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(method, 8);
    local.writeUInt16LE(time, 10); local.writeUInt16LE(date, 12); local.writeUInt32LE(crc, 14); local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(0x0800, 8); entry.writeUInt16LE(method, 10);
    entry.writeUInt16LE(time, 12); entry.writeUInt16LE(date, 14); entry.writeUInt32LE(crc, 16); entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(raw.length, 24); entry.writeUInt16LE(name.length, 28); entry.writeUInt32LE(offset, 42);
    central.push(entry, name);
    parts.push(local, name, packed);
    offset += local.length + name.length + packed.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}

/** Texte sûr dans du XML : sans caractère de contrôle, avec les cinq échappements. */
export const xml = (value) => String(value ?? '').replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const web = (href) => /^https?:\/\//i.test(String(href ?? ''));

/** Passages d'un bloc (gras, italique, lien) en XHTML. */
function words(block) {
  if (!Array.isArray(block.runs)) return xml(block.text);
  return block.runs.map(({ t, b, i, h }) => {
    let out = xml(t);
    if (i) out = `<em>${out}</em>`;
    if (b) out = `<strong>${out}</strong>`;
    return web(h) ? `<a href="${xml(h)}">${out}</a>` : out;
  }).join('');
}

/** Les blocs d'un article lu en XHTML ; les images ne sont pas reprises (le livre reste léger). */
export function bodyOf(blocks) {
  const list = (blocks ?? []).filter((b) => b && b.type !== 'img' && String(b.text ?? '').trim()), out = [];
  for (let n = 0; n < list.length; n++) {
    const b = list[n];
    if (b.type === 'li') {
      const items = [];
      while (list[n]?.type === 'li') items.push(`<li>${words(list[n++])}</li>`);
      n--;
      out.push(`<ul>${items.join('')}</ul>`);
    } else if (b.type === 'h') out.push(`<h2>${words(b)}</h2>`);
    else if (b.type === 'quote') out.push(`<blockquote><p>${words(b)}</p></blockquote>`);
    else if (b.type === 'pre') out.push(`<pre>${xml(b.text)}</pre>`);
    else out.push(`<p>${words(b)}</p>`);
  }
  return out.join('\n');
}

const STYLE = `body { font-family: serif; line-height: 1.45; margin: 0 4%; }
h1 { font-size: 1.5em; line-height: 1.2; margin: 1em 0 0.3em; }
h2 { font-size: 1.15em; margin: 1.2em 0 0.4em; }
p { margin: 0 0 0.8em; text-align: left; }
p.meta { color: #555; font-size: 0.85em; margin-bottom: 1.2em; }
blockquote { margin: 0.8em 1.2em; font-style: italic; }
pre { white-space: pre-wrap; font-size: 0.85em; }
a { color: inherit; }
`;
const page = (lang, title, body) => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${xml(lang)}" xml:lang="${xml(lang)}"><head><meta charset="utf-8"/><title>${xml(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>
${body}
</body></html>`;

/**
 * Le livre. `articles` : [{ title, source, date, link, blocks }] (au moins un). `lang` : 'fr' ou 'en'. `labels` : { by, open }
 * — « Source », « Lire sur le site » dans la langue du lecteur. Renvoie le fichier (Buffer).
 */
export function buildEpub({ title, lang = 'fr', articles, labels = {}, now = new Date() }) {
  if (!articles?.length) throw new Error('Aucun article');
  const id = `urn:uuid:${crypto.randomUUID()}`, when = (ms) => { const d = new Date(ms); return Number.isFinite(d.getTime()) ? d.toLocaleDateString(lang === 'en' ? 'en-CA' : 'fr-CA', { dateStyle: 'long' }) : ''; };
  const chapters = articles.map((a, n) => {
    const meta = [a.source, a.date ? when(a.date) : ''].filter(Boolean).join(' · ');
    const text = bodyOf(a.blocks) || `<p>${xml(labels.empty ?? '')}</p>`;
    const link = web(a.link) ? `<p class="meta"><a href="${xml(a.link)}">${xml(labels.open ?? 'Open')}</a></p>` : '';
    return { name: `a${String(n + 1).padStart(3, '0')}.xhtml`, title: String(a.title || a.link || '—'), xhtml: page(lang, a.title, `<h1>${xml(a.title)}</h1>${meta ? `\n<p class="meta">${xml(meta)}</p>` : ''}\n${text}\n${link}`) };
  });
  const stamp = now.toISOString().replace(/\.\d+Z$/, 'Z');
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="${xml(lang)}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">${id}</dc:identifier><dc:title>${xml(title)}</dc:title><dc:language>${xml(lang)}</dc:language><dc:creator>Lookout</dc:creator><meta property="dcterms:modified">${stamp}</meta></metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="style.css" media-type="text/css"/>
${chapters.map((c, n) => `<item id="c${n + 1}" href="${c.name}" media-type="application/xhtml+xml"/>`).join('\n')}</manifest>
<spine toc="ncx">${chapters.map((_, n) => `<itemref idref="c${n + 1}"/>`).join('')}</spine>
</package>`;
  const nav = page(lang, title, `<nav epub:type="toc" id="toc"><h1>${xml(title)}</h1><ol>${chapters.map((c) => `<li><a href="${c.name}">${xml(c.title)}</a></li>`).join('')}</ol></nav>`);
  const ncx = `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${id}"/></head><docTitle><text>${xml(title)}</text></docTitle>
<navMap>${chapters.map((c, n) => `<navPoint id="n${n + 1}" playOrder="${n + 1}"><navLabel><text>${xml(c.title)}</text></navLabel><content src="${c.name}"/></navPoint>`).join('')}</navMap></ncx>`;
  return zip([
    { name: 'mimetype', data: 'application/epub+zip', store: true },
    { name: 'META-INF/container.xml', data: `<?xml version="1.0" encoding="utf-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>` },
    { name: 'OEBPS/content.opf', data: opf }, { name: 'OEBPS/nav.xhtml', data: nav }, { name: 'OEBPS/toc.ncx', data: ncx }, { name: 'OEBPS/style.css', data: STYLE },
    ...chapters.map((c) => ({ name: `OEBPS/${c.name}`, data: c.xhtml })),
  ], now);
}
