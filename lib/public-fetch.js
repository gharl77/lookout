// Téléchargement d'une page choisie par un profil (lecteur d'article). Rien ne doit mener au réseau local du serveur :
// l'adresse vérifiée est celle qui sert vraiment à la connexion, et chaque redirection est contrôlée avant d'être suivie.
import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import dns from 'node:dns';
import { isIP } from 'node:net';
import { pipeline } from 'node:stream';
import { UserError, checkURL, connectionError, cookieJar, isPrivateAddress, localNetwork, tooBig, withAgent } from './util.js';

/** Résolution de nom qui refuse toute adresse locale. */
function publicLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error);
    if (addresses.some((a) => isPrivateAddress(a.address))) return callback(localNetwork());
    if (options.all) callback(null, addresses); else callback(null, addresses[0].address, addresses[0].family);
  });
}

const DECODERS = { gzip: zlib.createGunzip, 'x-gzip': zlib.createGunzip, deflate: zlib.createInflate, br: zlib.createBrotliDecompress };

/** Une requête, sans suivre de redirection : { redirect } ou { bytes, type }. */
function get(url, headers, { timeout, maxBytes, allowPrivate }) {
  return new Promise((resolve, reject) => {
    const bare = url.hostname.replace(/^\[|\]$/g, '');
    if (!allowPrivate && isIP(bare) && isPrivateAddress(bare)) return reject(localNetwork());
    const fail = (error) => reject(error instanceof UserError ? error : connectionError(error));
    const request = (url.protocol === 'https:' ? https : http).request(url, { agent: false, signal: AbortSignal.timeout(timeout), ...(allowPrivate ? {} : { lookup: publicLookup }),
      headers: { 'Accept-Encoding': 'gzip, deflate, br', ...headers } }, async (response) => {
      const { statusCode: status, headers: given } = response;
      if ([301, 302, 303, 307, 308].includes(status) && given.location) { response.resume(); return resolve({ redirect: given.location, cookies: given['set-cookie'] ?? [] }); }
      if (status < 200 || status >= 300) {
        response.resume();
        return reject(Object.assign(new UserError('Erreur HTTP {0}', status), { status, transient: status === 429 || status >= 500 }));
      }
      const decoder = DECODERS[String(given['content-encoding'] ?? '').trim().toLowerCase()]?.();
      const stream = decoder ? pipeline(response, decoder, () => {}) : response, chunks = [];
      let size = 0;
      try {
        // La limite porte sur le texte décompressé : une petite réponse peut en contenir une énorme.
        for await (const chunk of stream) {
          size += chunk.length;
          if (size > maxBytes) throw tooBig();
          chunks.push(chunk);
        }
        resolve({ bytes: Buffer.concat(chunks), type: given['content-type'] ?? '' });
      } catch (error) { fail(error); } finally { response.destroy(); }
    });
    request.on('error', fail);
    request.end();
  });
}

/** Page publique à cette adresse : { bytes, type, url } (url : adresse d'arrivée). Une panne passagère est retentée une fois. */
export async function fetchPublic(address, headers = {}, { timeout = 12000, maxBytes = 3e6, allowPrivate = false } = {}) {
  const attempt = async () => {
    let url = checkURL(address);
    const jar = cookieJar();   // les témoins posés en chemin (voir cookieJar)
    for (let hop = 0; hop < 10; hop++) {
      const cookie = jar.header(url), asked = cookie ? { ...headers, Cookie: cookie } : headers;
      const answer = await withAgent(url.host, asked, (all) => get(url, all, { timeout, maxBytes, allowPrivate }));
      if (!answer.redirect) return { ...answer, url: url.href };
      jar.take(url, answer.cookies);
      try { url = checkURL(new URL(answer.redirect, url).href); } catch { throw new UserError('Adresse invalide'); }
    }
    throw new UserError('Trop de redirections');
  };
  try { return await attempt(); } catch (error) {
    if (!error.transient) throw error;
    await new Promise((resolve) => setTimeout(resolve, 700));
    return attempt();
  }
}
