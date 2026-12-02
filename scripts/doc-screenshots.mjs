#!/usr/bin/env node
// Produit les captures d'écran de la documentation (docs/images/<langue>/), à partir d'une instance NEUVE de
// Lookout qu'il remplit lui-même de données de démonstration. Aucune dépendance : Chrome est piloté par son
// protocole de débogage.
//
// Usage :
//   DATA_DIR=/tmp/lookout-demo PORT=8090 node server.js &
//   DATA_DIR=/tmp/lookout-demo node scripts/doc-screenshots.mjs http://localhost:8090
// (« localhost », et non son adresse : les clés d'accès y sont offertes ; le même DATA_DIR que le serveur : le journal des
// notifications de la démonstration y est écrit. Sans lui, cette capture est passée.)
//
// Tout ce que montrent les captures est inventé : les médias et leurs nouvelles, la maison, l'agenda, les séries et les films,
// les mesures du serveur, le réseau de transport en commun (voir « Démonstration », « Nouvelles inventées » et « Transport en commun
// inventé »). Les logos d'équipes sont désactivés.
import fs from 'node:fs';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { launchChrome } from './browser.mjs';
import { zip } from '../tests/fixtures/gtfs.mjs';
import { defaultConfig, normalize, newSection, youtubeSection, youtubeFeedURL, feedSource, hassEntity, stockSymbol, calendarSource, linkItem, imageItem, noteItem, mailAccount, league, newPage, categorySection, digestRole, mediaService, metricSource, metricItem, transitStop, FEED_CATALOG } from '../public/shared.js';
import { EN } from '../public/i18n.js';
import { NODE_ALL } from '../public/metric-presets.js';

const base = (process.argv[2] ?? 'http://127.0.0.1:8090').replace(/\/+$/, '');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ADMIN = { name: 'Alex', password: 'demo-lookout-1' };
const DATA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : null;

// --- Petit client HTTP avec témoin de session, pour préparer les données ---
let cookie = '';
async function call(pathname, { method = 'GET', body } = {}) {
  // Cette session compte comme un téléphone dans la liste des appareils connectés.
  const response = await fetch(base + pathname, { method, headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Version/19.0 Mobile/15E148 Safari/604.1', 'X-Requested-With': 'lookout', Cookie: cookie, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const set = response.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${method} ${pathname} : ${data.error ?? response.status}`);
  return data;
}

// --- Démonstration ---
// Textes propres à la démonstration ; les autres viennent du dictionnaire de l'interface.
const DEMO = { 'Techno en bref': 'Tech briefs', Loisirs: 'Leisure', Maison: 'House', "Vers l'aéroport": 'To the airport', 'Ancien fil': 'Old feed', 'Température du salon': 'Living room', 'Humidité de la chambre': 'Bedroom humidity', "Porte d'entrée": 'Front door', 'Lumières de la cuisine': 'Kitchen lights',
  'Thermostat': 'Thermostat', 'Aspirateur': 'Vacuum', 'Scène du soir': 'Evening scene', 'Dollar canadien': 'Canadian dollar', 'Dentiste': 'Dentist', "Réunion d'équipe": 'Team meeting', 'Souper chez Camille': 'Dinner at Camille’s', 'Cours de natation': 'Swimming lesson', 'Vacances': 'Holidays', 'Famille': 'Family',
  'À la maison': 'Around the house', 'Changer le filtre': 'Change the filter', 'Arroser les plantes': 'Water the plants', 'Sortir le bac bleu': 'Put out the recycling', 'Ordre du jour : budget, calendrier, varia.': 'Agenda: budget, schedule, other business.', 'Au quotidien': 'Every day', 'Mes services': 'My services', 'Routeur': 'Router', 'Sauvegardes': 'Backups', 'Imprimante': 'Printer', 'Photos': 'Photos', 'Musique': 'Music', 'Épicerie': 'Groceries', 'Lait': 'Milk', 'Pain de blé entier': 'Whole wheat bread', 'Pommes': 'Apples', 'Café': 'Coffee', 'Piles AA': 'AA batteries',
  'Vue du lac': 'Lake view', 'Courriels': 'Mail', 'Personnel': 'Personal', 'Rendez-vous confirmé pour jeudi': 'Appointment confirmed for Thursday', 'Votre colis arrive demain': 'Your parcel arrives tomorrow', 'Photos de la fin de semaine': 'Photos from the weekend', 'Clinique dentaire': 'Dental clinic', 'Livraison': 'Delivery',
  // Séries et films inventés de la carte « Médias »
  'Les Bâtisseurs': 'The Builders', 'Cuisine de rue': 'Street Kitchen', 'Nord': 'North', 'Fondations': 'Foundations', 'Le retour': 'The Return', 'La tempête': 'The Storm', 'La Grande Marée': 'The Great Tide', 'Orbite': 'Orbit',
  'Le Phare': 'The Lighthouse', 'Le Grand Nord': 'The Far North', 'Petits matins': 'Early Mornings', 'Les Saisons': 'The Seasons', 'Ciel ouvert': 'Open Sky',
  // Le réseau de transport en commun inventé (« Nord » est plus haut)
  'Transport du Lac': 'Lake Transit', 'Rue Principale / Avenue du Lac': 'Main Street / Lake Avenue', 'Station Place du Marché': 'Market Square station', 'Principale': 'Main Street', 'Avenue du Lac': 'Lake Avenue',
  'Verte': 'Green', 'Est': 'East', 'Parc-du-Lac': 'Lakeside Park', 'Gare Centrale': 'Central Station', 'Terminus': 'Terminal' };
const translator = (lang) => (text) => (lang === 'en' ? DEMO[text] ?? EN[text] ?? text : text);

// --- Nouvelles inventées ---
// Aucun vrai titre de presse ne figure dans les captures : les fils de la démonstration sont ceux de médias inventés, servis par le
// faux serveur. Un même événement y est repris par plusieurs médias, que L'essentiel regroupe ; les liens mènent à des adresses
// réservées (.example), jamais ouvertes.
/** Médias : code -> [nom, adresse] en français, puis en anglais. */
const OUTLETS = {
  courrier: [['Le Courrier du Lac', 'courrier-du-lac'], ['Lakeside Courier', 'lakeside-courier']],
  boreale: [['Radio Boréale', 'radio-boreale'], ['Northern Radio', 'northern-radio']],
  gazette: [['La Gazette de Rivière-Claire', 'gazette-riviere-claire'], ['Clearwater Gazette', 'clearwater-gazette']],
  eco: [['Le Quotidien économique', 'quotidien-economique'], ['The Business Daily', 'business-daily']],
  monde: [['L’Observateur international', 'observateur-international'], ['World Observer', 'world-observer']],
  planete: [['Planète Info', 'planete-info'], ['Planet News', 'planet-news']],
  puces: [['Puces et Pixels', 'puces-et-pixels'], ['Chips & Pixels', 'chips-and-pixels']],
  labo: [['Le Labo numérique', 'labo-numerique'], ['The Digital Lab', 'digital-lab']],
  ecran: [['L’Écran', 'l-ecran'], ['The Screen', 'the-screen']],
  cine: [['Ciné-Lac', 'cine-lac'], ['Lake Cinema', 'lake-cinema']],
  science: [['Science Express', 'science-express'], ['Science Express', 'science-express']],
  cosmos: [['Le Cosmos', 'le-cosmos'], ['The Cosmos', 'the-cosmos']],
};
const DESK_NAMES = { sports: ['Sports', 'Sports'], economie: ['Économie', 'Business'] };
/** Sections (titre en français) -> leurs fils : [média, rubrique]. */
const DESKS = { 'À la une': [['courrier'], ['boreale'], ['gazette']], International: [['monde'], ['planete']], 'Économie': [['eco'], ['boreale', 'economie']],
  Techno: [['puces'], ['labo']], Sports: [['boreale', 'sports'], ['courrier', 'sports']], Films: [['ecran'], ['cine']], Science: [['science'], ['cosmos']] };
/** Articles : [fil, il y a combien de minutes, titre, titre anglais, résumé, résumé anglais]. */
const NEWS = [
  ['courrier', 25, 'Tempête de neige : jusqu’à 40 cm attendus dans la région de Québec', 'Snowstorm: up to 40 cm expected in the Quebec City region', 'Environnement Canada prévoit les plus fortes accumulations jeudi soir.', 'Environment Canada expects the heaviest snowfall on Thursday evening.'],
  ['courrier', 95, 'Le pont de l’Île-aux-Hérons rouvre après huit mois de travaux', 'Heron Island bridge reopens after eight months of work', 'Les automobilistes retrouvent leurs deux voies dès vendredi matin.', 'Drivers get both lanes back on Friday morning.'],
  ['courrier', 180, 'Baisse du taux directeur de la Banque centrale : ce qui change pour les emprunteurs', 'Central bank key rate cut: what changes for borrowers', 'Les paiements hypothécaires variables baisseront dès le mois prochain.', 'Variable mortgage payments will drop as of next month.'],
  ['courrier', 260, 'La bibliothèque centrale prolonge ses heures d’ouverture', 'The central library extends its opening hours', 'Elle sera ouverte jusqu’à 22 h en semaine dès janvier.', 'It will stay open until 10 p.m. on weekdays starting in January.'],
  ['boreale', 48, 'La région de Québec se prépare à une tempête de neige de 40 cm', 'Quebec City region braces for a 40 cm snowstorm', 'Les déneigeurs seront sur les routes dès mercredi soir.', 'Snow crews will be on the roads from Wednesday evening.'],
  ['boreale', 130, 'Une comète visible à l’œil nu en janvier', 'A comet visible to the naked eye in January', 'Les astronomes amateurs devront regarder vers l’ouest après le coucher du soleil.', 'Amateur astronomers should look west after sunset.'],
  ['boreale', 300, 'Transport en commun : trois nouvelles lignes d’autobus en mars', 'Public transit: three new bus routes in March', 'Les quartiers du nord seront mieux desservis.', 'Northern neighbourhoods will get better service.'],
  ['gazette', 70, 'Tempête de neige : Rivière-Claire et la région de Québec sous 40 cm dès jeudi', 'Snowstorm: Clearwater and the Quebec City region under 40 cm by Thursday', 'La municipalité ouvre ses stationnements de déneigement.', 'The town opens its snow-clearing parking lots.'],
  ['gazette', 150, 'Fin des travaux : le pont de l’Île-aux-Hérons rouvre à la circulation', 'Work ends: Heron Island bridge reopens to traffic', 'Un chantier de huit mois prend fin avec deux semaines d’avance.', 'An eight-month project ends two weeks early.'],
  ['gazette', 400, 'Le festival du film de Rivière-Claire dévoile sa programmation', 'Clearwater Film Festival unveils its lineup', 'Soixante films seront présentés en février.', 'Sixty films will be screened in February.'],
  ['monde', 55, 'Sommet sur le climat : 120 pays réunis à Genève', 'Climate summit: 120 countries meet in Geneva', 'Les négociations portent sur le financement de l’adaptation.', 'Talks focus on funding for adaptation.'],
  ['monde', 210, 'Élections au Portugal : la participation en hausse', 'Election in Portugal: turnout rises', 'Les bureaux de vote ferment à 20 h.', 'Polls close at 8 p.m.'],
  ['monde', 330, 'Le canal de Panama retrouve son niveau d’eau habituel', 'Panama Canal water level back to normal', 'Le trafic des navires reprend son rythme.', 'Shipping traffic returns to its usual pace.'],
  ['planete', 90, 'Climat : ouverture du sommet de Genève avec 120 pays', 'Climate: Geneva summit opens with 120 countries', 'Une déclaration commune est attendue vendredi.', 'A joint statement is expected on Friday.'],
  ['planete', 240, 'Japon : un train à grande vitesse relie deux nouvelles villes', 'Japan: a high-speed train links two more cities', 'Le trajet prendra moins de deux heures.', 'The trip will take under two hours.'],
  ['eco', 35, 'La Banque centrale abaisse son taux directeur à 2,25 %', 'Central bank cuts its key rate to 2.25%', 'C’est la troisième baisse de l’année.', 'It is the third cut this year.'],
  ['eco', 160, 'Les ventes au détail progressent de 1,2 % en octobre', 'Retail sales rise 1.2% in October', 'Les magasins d’articles de sport mènent la hausse.', 'Sporting goods stores led the increase.'],
  ['eco', 280, 'Une usine de batteries créera 400 emplois à Rivière-Claire', 'A battery plant will create 400 jobs in Clearwater', 'La production doit commencer en 2028.', 'Production is due to start in 2028.'],
  ['boreale/economie', 65, 'Taux directeur : la Banque centrale annonce une baisse à 2,25 %', 'Key rate: the central bank announces a cut to 2.25%', 'Les économistes s’attendaient à cette décision.', 'Economists expected the decision.'],
  ['boreale/economie', 350, 'Le prix du lait augmentera de 3 cents le litre', 'Milk prices will rise by 3 cents a litre', 'La hausse s’appliquera le 1er février.', 'The increase takes effect on February 1.'],
  ['puces', 40, 'Un téléphone pliable à moins de 800 $', 'A foldable phone for under $800', 'Le modèle arrive en magasin la semaine prochaine.', 'The model reaches stores next week.'],
  ['puces', 200, 'Les mots de passe cèdent la place aux clés d’accès', 'Passwords make way for passkeys', 'Trois grandes banques les offrent désormais.', 'Three major banks now offer them.'],
  ['labo', 110, 'Le premier téléphone pliable à moins de 800 $ arrive au Canada', 'The first foldable phone under $800 arrives in Canada', 'Il sera offert chez quatre fournisseurs.', 'It will be available from four carriers.'],
  ['labo', 310, 'Une nouvelle puce promet deux jours d’autonomie aux portables', 'A new chip promises two days of laptop battery life', 'Les premiers modèles sont attendus au printemps.', 'The first models are expected in the spring.'],
  ['boreale/sports', 30, 'Les Faucons remportent la finale en prolongation', 'The Falcons win the final in overtime', 'Un but en prolongation donne le titre à l’équipe locale.', 'An overtime goal gives the home team the title.'],
  ['boreale/sports', 190, 'Ski alpin : deux médailles pour l’équipe régionale', 'Alpine skiing: two medals for the regional team', 'Les skieuses ont brillé en slalom géant.', 'The skiers shone in the giant slalom.'],
  ['courrier/sports', 75, 'Finale : les Faucons l’emportent en prolongation devant 18 000 spectateurs', 'Final: the Falcons prevail in overtime before 18,000 fans', 'La fête s’est poursuivie tard au centre-ville.', 'Celebrations went on late downtown.'],
  ['courrier/sports', 270, 'Marathon de Rivière-Claire : un record de participation', 'Clearwater marathon: a record turnout', 'Plus de 6 000 coureurs ont pris le départ.', 'More than 6,000 runners took part.'],
  ['ecran', 85, 'Festival du film de Rivière-Claire : 60 films à l’affiche', 'Clearwater Film Festival: 60 films on the bill', 'Le film d’ouverture sera présenté en première mondiale.', 'The opening film will have its world premiere.'],
  ['ecran', 230, 'Cinq films à voir pendant les fêtes', 'Five films to watch over the holidays', 'Des comédies, un drame et deux films d’animation.', 'Comedies, a drama and two animated films.'],
  ['cine', 140, 'Rivière-Claire : le festival du film présente sa programmation', 'Clearwater: the film festival presents its lineup', 'Les billets seront en vente dès lundi.', 'Tickets go on sale on Monday.'],
  ['cine', 380, 'Un documentaire sur les phares du fleuve primé à Paris', 'A documentary about river lighthouses wins an award in Paris', 'Le film a été tourné sur trois saisons.', 'The film was shot over three seasons.'],
  ['science', 60, 'La comète Leclerc sera visible à l’œil nu dès janvier', 'Comet Leclerc will be visible to the naked eye from January', 'Elle atteindra son plus grand éclat vers le 15.', 'It will be brightest around the 15th.'],
  ['science', 250, 'Des ours polaires observés plus au sud que jamais', 'Polar bears seen further south than ever', 'Les chercheurs suivent une vingtaine d’individus.', 'Researchers are tracking about twenty animals.'],
  ['cosmos', 120, 'Comète Leclerc : comment l’observer à l’œil nu', 'Comet Leclerc: how to see it with the naked eye', 'Un ciel sombre et dégagé suffit.', 'A dark, clear sky is all you need.'],
  ['cosmos', 420, 'Une sonde transmet ses premières images de Jupiter', 'A probe sends its first images of Jupiter', 'On y voit la Grande Tache rouge de près.', 'They show the Great Red Spot up close.'],
];
/** Brèves de la section « API JSON » : [il y a combien de minutes, auteur, titre, titre anglais]. */
const BRIEFS = [[20, 'marie', 'Nouvelle version d’un éditeur de texte libre', 'A new version of a free text editor'], [75, 'jlt', 'Un langage de programmation fête ses 30 ans', 'A programming language turns 30'],
  [140, 'sophie', 'Comment fonctionne une base de données vectorielle', 'How a vector database works'], [210, 'pat', 'Un microcontrôleur à 2 $ fait tourner un serveur web', 'A $2 microcontroller runs a web server'],
  [290, 'nadia', 'Les claviers mécaniques reviennent à la mode', 'Mechanical keyboards are back in fashion'], [360, 'olivier', 'Vingt ans de logiciels libres au Québec', 'Twenty years of open source in Quebec']];
const xml = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slugOf = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const outlet = (code, lang) => OUTLETS[code][lang === 'en' ? 1 : 0];
/** Nom et adresse d'un fil (`feed` : « boreale » ou « boreale/sports ») ; `home` : adresse du faux serveur. */
function feedOf(feed, lang, home) {
  const [code, desk] = feed.split('/'), [name, host] = outlet(code, lang), port = new URL(home).port;
  return { name: desk ? `${name} – ${DESK_NAMES[desk][lang === 'en' ? 1 : 0]}` : name, url: `http://${host}.localhost:${port}/fil/${lang}/${code}${desk ? `-${desk}` : ''}.xml` };
}
/** Fils d'une section de la démonstration, d'après son titre en français. */
const demoSources = (title, lang, home) => (DESKS[title] ?? []).map(([code, desk]) => { const { name, url } = feedOf(desk ? `${code}/${desk}` : code, lang, home); return feedSource(name, url); });
/** Le fil RSS d'un média (`file` : « boreale » ou « boreale-sports »). */
function rssOf(lang, file) {
  const [code, desk] = file.split('-'), feed = desk ? `${code}/${desk}` : code, en = lang === 'en', [name, host] = outlet(code, lang);
  if (!OUTLETS[code] || (desk && !DESK_NAMES[desk])) return null;
  const items = NEWS.filter(([where]) => where === feed).map(([, minutes, fr, english, summary, summaryEn]) => {
    const title = en ? english : fr, at = new Date(Date.now() - minutes * 60e3), link = `https://www.${host}.example/${at.toISOString().slice(0, 10).replaceAll('-', '/')}/${slugOf(title)}`;
    return `<item><title>${xml(title)}</title><link>${link}</link><guid isPermaLink="true">${link}</guid><pubDate>${at.toUTCString()}</pubDate><description>${xml(en ? summaryEn : summary)}</description></item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${xml(desk ? `${name} – ${DESK_NAMES[desk][en ? 1 : 0]}` : name)}</title><link>https://www.${host}.example/</link><language>${en ? 'en-CA' : 'fr-CA'}</language>${items.join('')}</channel></rss>`;
}

/** Image PNG dessinée point par point : `pixel(x, y)` en donne la couleur [rouge, vert, bleu]. */
function png(width, height, pixel) {
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rows.set(pixel(x, y).map((v) => Math.max(0, Math.min(255, Math.round(v)))), y * (width * 3 + 1) + 1 + x * 3);
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(zlib.crc32(body), body.length + 4); return out; };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

/** Un paysage (ciel, soleil, collines, lac) : l'image de la fausse webcam. */
function landscape(width = 640, height = 360) {
  const hill = (x, base, amp, f, shift) => base + amp * (Math.sin(x / f + shift) + 0.5 * Math.sin(x / (f * 0.43) + shift * 2));
  return png(width, height, (x, y) => {
    let color = mix([64, 124, 190], [248, 206, 150], Math.min(1, y / (height * 0.62)));
    const sun = Math.hypot(x - width * 0.7, y - height * 0.36);
    if (sun < 90) color = mix([255, 240, 200], color, Math.min(1, Math.max(0, (sun - 22) / 68)));
    if (y > hill(x, height * 0.55, 14, 70, 1)) color = [112, 132, 160];
    if (y > hill(x, height * 0.62, 12, 48, 3)) color = [74, 102, 118];
    if (y > height * 0.72) color = mix([210, 178, 148], [70, 112, 152], Math.min(1, (y - height * 0.72) / (height * 0.2) + 0.06 * Math.sin(y * 1.7 + x / 23)));
    if (y > hill(x, height * 0.93, 8, 60, 5)) color = [38, 62, 52];
    return color;
  });
}

/** Une affiche inventée : un dégradé, un astre et un horizon, différents pour chaque titre (`seed`, de 0 à 6). */
const SKIES = [[46, 64, 120], [120, 44, 70], [24, 96, 104], [150, 92, 40], [70, 50, 130], [30, 110, 70], [104, 40, 40]];
function poster(seed, width = 200, height = 300) {
  const top = SKIES[seed % SKIES.length], bottom = mix(SKIES[(seed * 3 + 2) % SKIES.length], [250, 210, 160], 0.45), cx = width * (0.25 + ((seed * 7) % 10) / 20);
  return png(width, height, (x, y) => {
    let color = mix(top, bottom, y / height);
    const glow = Math.hypot(x - cx, y - height * 0.36);
    if (glow < width * 0.24) color = mix([252, 238, 212], color, Math.min(1, Math.max(0, (glow - width * 0.15) / (width * 0.09))));
    if (y > height * (0.7 + 0.03 * Math.sin(x / 17 + seed))) color = mix(color, [16, 20, 34], 0.6);
    return color;
  });
}

// --- Transport en commun inventé ---
// Un petit réseau qui roule jour et nuit, à l'heure de Montréal : deux lignes d'autobus à un même arrêt, et une ligne de métro « à
// fréquence » (un passage aux 4 et aux 5 minutes). Son temps réel met un autobus en retard et en annule un autre, toujours parmi les
// prochains : la capture montre les deux, à toute heure.
const TRANSIT_ZONE = 'America/Toronto';
/** Autobus : [trajet, ligne, direction, minutes entre deux passages, premier passage (minutes après minuit)]. */
const BUSES = [['24E', 'R24', 'Est', 9, 6], ['30N', 'R30', 'Nord', 15, 8]];
/** Heure de chaque passage à l'arrêt, en secondes depuis le début du jour de service : la même dans les deux langues. */
const BUS_TIMES = Object.fromEntries(BUSES.flatMap(([code, , , every, first]) => Array.from({ length: Math.ceil((24 * 60 - first) / every) }, (_, n) => [`${code}-${n}`, (first + n * every) * 60])));
/** Ce que le temps réel dit des prochains passages de chaque autobus : un retard en secondes, ou null (annulé). */
const BUS_LIVE = { '24E': [240, 60, 0], '30N': [null, 120] };

/** Les fichiers de l'horaire GTFS, dans la langue de `tell`. */
function transitFeed(tell) {
  const year = new Date().getFullYear(), clock = (sec) => [sec / 3600, (sec / 60) % 60, sec % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');
  const trips = [], times = [], station = tell('Station Place du Marché');
  for (const [id, at] of Object.entries(BUS_TIMES)) {
    const [, route, sign] = BUSES.find(([code]) => id.startsWith(`${code}-`));
    trips.push(`${route},TOUS,${id},${tell(sign)},0`);
    times.push(`${id},${clock(at - 300)},${clock(at - 300)},T,1`, `${id},${clock(at)},${clock(at)},A,5`, `${id},${clock(at + 900)},${clock(at + 900)},T,9`);
  }
  trips.push(`R1,TOUS,M1,${tell('Parc-du-Lac')},0`, `R1,TOUS,M2,${tell('Gare Centrale')},1`);
  times.push('M1,00:00:00,00:00:00,Q1,3', 'M1,00:10:00,00:10:00,T,9', 'M2,00:01:00,00:01:00,Q2,3', 'M2,00:11:00,00:11:00,T,9');
  return [
    ['agency.txt', `agency_id,agency_name,agency_url,agency_timezone\nL,${tell('Transport du Lac')},https://transport-du-lac.example,${TRANSIT_ZONE}\n`],
    ['routes.txt', `route_id,agency_id,route_short_name,route_long_name,route_type,route_color,route_text_color\nR24,L,24,${tell('Principale')},3,009EE0,FFFFFF\nR30,L,30,${tell('Avenue du Lac')},3,009EE0,FFFFFF\nR1,L,1,${tell('Verte')},1,00A650,FFFFFF\n`],
    ['stops.txt', `stop_id,stop_code,stop_name,stop_lat,stop_lon,location_type,parent_station\nA,52310,${tell('Rue Principale / Avenue du Lac')},0,0,0,\nT,59999,${tell('Terminus')},0,0,0,\n`
      + `ST,,${station},0,0,1,\nQ1,,${station} – ${tell('Parc-du-Lac')},0,0,0,ST\nQ2,,${station} – ${tell('Gare Centrale')},0,0,0,ST\n`],
    ['trips.txt', `route_id,service_id,trip_id,trip_headsign,direction_id\n${trips.join('\n')}\n`],
    ['stop_times.txt', `trip_id,arrival_time,departure_time,stop_id,stop_sequence\n${times.join('\n')}\n`],
    ['frequencies.txt', 'trip_id,start_time,end_time,headway_secs\nM1,00:00:00,24:00:00,240\nM2,00:01:00,24:01:00,300\n'],
    ['calendar.txt', `service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nTOUS,1,1,1,1,1,1,1,${year - 1}0101,${year + 1}1231\n`],
  ];
}

// Temps réel (GTFS-realtime) : un message protobuf, écrit à la main.
const varint = (n) => { const out = []; let v = BigInt.asUintN(64, BigInt(n)); do { let b = Number(v & 0x7fn); v >>= 7n; if (v) b |= 0x80; out.push(b); } while (v); return Buffer.from(out); };
const field = (number, value) => (typeof value === 'number' ? Buffer.concat([varint(number * 8), varint(value)])
  : Buffer.concat([varint(number * 8 + 2), varint(Buffer.byteLength(value)), Buffer.from(value)]));
const TRANSIT_CLOCK = new Intl.DateTimeFormat('en-CA', { timeZone: TRANSIT_ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
/** Ce que le temps réel du réseau dit maintenant : les prochains autobus, en retard ou annulés (BUS_LIVE). */
function transitLive() {
  const now = Date.now(), parts = Object.fromEntries(TRANSIT_CLOCK.formatToParts(now).map((x) => [x.type, x.value]));
  const date = `${parts.year}${parts.month}${parts.day}`, since = Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second);
  const trip = (id, ...more) => field(1, Buffer.concat([field(1, id), field(3, date), ...more]));
  const entity = (id, update) => field(2, Buffer.concat([field(1, `e-${id}`), field(3, update)]));
  const entities = Object.entries(BUS_LIVE).flatMap(([code, delays]) => Object.entries(BUS_TIMES).filter(([id, at]) => id.startsWith(`${code}-`) && at >= since - 60)
    .sort((a, b) => a[1] - b[1]).slice(0, delays.length)
    .map(([id], i) => (delays[i] === null ? entity(id, trip(id, field(4, 3)))   // trajet annulé
      : entity(id, Buffer.concat([trip(id), field(2, Buffer.concat([field(1, 5), field(3, field(1, delays[i]))]))])))));   // retard au 5e arrêt du trajet
  return Buffer.concat([field(1, Buffer.concat([field(1, '2.0'), field(3, Math.round(now / 1000))])), ...entities]);
}
const archives = {};
/** L'archive de l'horaire dans cette langue, faite une fois. */
const transitArchive = (lang) => (archives[lang] ??= zip(transitFeed(translator(lang))));

/** Faux Home Assistant, faux agenda, fausse boîte de courriel, faux services et faux réseau de transport, servis par ce script : aucune vraie maison ne figure dans les captures. */
async function demoServer() {
  const states = { 'sensor.salon': ['21.4', { unit_of_measurement: '°C', device_class: 'temperature' }], 'sensor.chambre': ['43', { unit_of_measurement: '%', device_class: 'humidity' }], 'binary_sensor.entree': ['off', { device_class: 'door' }],
    'light.cuisine': ['on', { supported_color_modes: ['brightness'], brightness: 166 }], 'climate.thermostat': ['heat', { current_temperature: 21, temperature: 22, hvac_modes: ['off', 'heat', 'auto'], min_temp: 7, max_temp: 30, target_temp_step: 0.5 }], 'vacuum.robot': ['docked', { battery_level: 98, supported_features: 8220 }], 'scene.soir': ['unknown', {}], 'todo.maison': ['2', { supported_features: 7 }] };
  const picture = landscape();
  // Page « Serveur » : Sonarr, Radarr, Jellyfin, Seerr, Prometheus et Pi-hole, avec des séries et des films inventés.
  const DAY = 864e5, HOUR = 3600e3, at = (ms) => new Date(Date.now() + ms).toISOString();
  const COVERS = { 1: 0, 2: 1, 3: 2, s3: 2, 5: 3, 6: 4, 7: 1, a1: 5, a2: 6 }, covers = {};
  /** Ce que Prometheus répond : [motif de la requête, valeur] ou [motif, null, séries]. */
  const machine = (job) => ({ job, instance: `${job}:9100`, nodename: job });
  const PROMETHEUS = [[/group_left/, null, [[machine('nas'), 71], [machine('raspberry-pi'), 38], [machine('mini-pc'), 24]]], [/node_cpu_seconds/, 23.4], [/MemAvailable/, 61.2], [/node_filesystem_avail/, 82.4], [/node_hwmon_temp/, 48], [/node_boot_time/, 12 * 86400 + 4 * 3600 + 600],
    [/container_cpu/, null, [['plex', 41.2], ['immich', 18.9], ['lookout', 3.1], ['pihole', 1.4]]]];
  const prometheus = (query) => { const [, value, rows] = PROMETHEUS.find(([pattern]) => pattern.test(query)) ?? [null, 1]; return rows ? rows.map(([name, v]) => [typeof name === 'string' ? { name } : name, v]) : [[{}, value]]; };
  const FAKES = {
    '/sonarr/api/v3/calendar': (q, tell) => {
      const builders = { id: 1, title: tell('Les Bâtisseurs'), titleSlug: 'les-batisseurs', network: 'Canal 9' }, kitchen = { id: 2, title: tell('Cuisine de rue'), titleSlug: 'cuisine-de-rue', network: 'Studio Est' }, north = { id: 3, title: tell('Nord'), titleSlug: 'nord', network: 'Canal 9' };
      const episode = (id, series, season, number, title, ms) => ({ id, seriesId: series.id, seasonNumber: season, episodeNumber: number, title: tell(title), airDateUtc: at(ms), hasFile: false, monitored: true, series });
      return [episode(11, builders, 2, 1, 'Fondations', 3 * HOUR), ...[1, 2, 3, 4].map((n) => episode(20 + n, kitchen, 1, n, '', 2 * DAY)), episode(31, north, 2, 6, 'La tempête', 4 * DAY), episode(12, builders, 2, 2, 'Le retour', 7 * DAY)];
    },
    // Ce qui se télécharge : une fin de saison, et un film en attente.
    '/sonarr/api/v3/queue': (q, tell) => ({ records: [7, 8].map((n) => ({ id: 70 + n, downloadId: 'nord-s2', seriesId: 3, series: { title: tell('Nord') }, episode: { seasonNumber: 2, episodeNumber: n, title: '' }, size: 4e9, sizeleft: 1.5e9, status: 'downloading', trackedDownloadState: 'downloading', trackedDownloadStatus: 'ok', estimatedCompletionTime: at(25 * 60e3) })) }),
    '/radarr/api/v3/queue': (q, tell) => ({ records: [{ id: 90, downloadId: 'grand-nord', movieId: 7, movie: { title: tell('Le Grand Nord'), year: 2026 }, size: 8e9, sizeleft: 8e9, status: 'queued', trackedDownloadState: 'downloading' }] }),
    '/radarr/api/v3/calendar': (q, tell) => [{ id: 5, title: tell('La Grande Marée'), titleSlug: 'la-grande-maree', inCinemas: at(3 * DAY), hasFile: false }, { id: 6, title: tell('Orbite'), titleSlug: 'orbite', digitalRelease: at(5 * DAY), hasFile: false }],
    '/jellyfin/Items': (q, tell) => ({ Items: [{ Id: 'a1', Name: tell('Le Phare'), Type: 'Movie', ProductionYear: 2025, DateCreated: at(-2 * HOUR), ServerId: 'demo' },
      ...[4, 3].map((n) => ({ Id: `e${n}`, Name: '', Type: 'Episode', SeriesId: 's3', SeriesName: tell('Nord'), ParentIndexNumber: 2, IndexNumber: n, DateCreated: at(-DAY - n * 60e3), ServerId: 'demo' })),
      { Id: 'a2', Name: tell('Petits matins'), Type: 'Movie', ProductionYear: 2024, DateCreated: at(-3 * DAY), ServerId: 'demo' }] }),
    '/seerr/api/v1/request': () => ({ results: [{ id: 1, status: 1, type: 'movie', media: { tmdbId: 100, status: 2 }, createdAt: at(-HOUR), requestedBy: { displayName: 'Camille' } },
      { id: 2, status: 2, type: 'tv', media: { tmdbId: 200, status: 3, mediaType: 'tv' }, seasons: [{ seasonNumber: 1 }], createdAt: at(-2 * DAY), requestedBy: { displayName: 'Alex' } }] }),
    // Seerr donne ses titres dans la langue demandée.
    '/seerr/api/v1/movie/100': (q) => ({ title: translator(q.get('language'))('Les Saisons'), releaseDate: '2026-02-13' }),
    '/seerr/api/v1/tv/200': (q) => ({ name: translator(q.get('language'))('Ciel ouvert'), firstAirDate: '2025-09-07' }),
    '/prometheus/api/v1/query': (q) => ({ status: 'success', data: { resultType: 'vector', result: prometheus(q.get('query')).map(([metric, v]) => ({ metric, value: [Date.now() / 1000, String(v)] })) } }),
    '/prometheus/api/v1/query_range': (q) => {
      const [[, value]] = prometheus(q.get('query')), start = Number(q.get('start')), step = Number(q.get('step'));
      return { status: 'success', data: { resultType: 'matrix', result: [{ metric: {}, values: Array.from({ length: 48 }, (_, i) => [start + i * step, String(value * (1 + 0.3 * Math.sin(i / 4) + 0.12 * Math.sin(i * 1.9)))]) }] } };
    },
    '/pihole/api/stats/summary': () => ({ queries: { total: 48210, blocked: 11873, percent_blocked: 24.63 }, clients: { active: 31, total: 44 }, gravity: { domains_being_blocked: 162450 } }),
  };
  let lang = 'fr';
  const server = http.createServer((q, r) => {
    const entity = /^\/api\/states\/(.+)$/.exec(q.url)?.[1], state = (id) => ({ entity_id: id, state: states[id][0], attributes: { friendly_name: id, ...states[id][1] } });
    if (entity && states[entity]) return r.end(JSON.stringify(state(entity)));
    if (q.url.startsWith('/api/services/todo/get_items')) { q.resume(); return r.end(JSON.stringify({ service_response: { 'todo.maison': { items: [['Changer le filtre', 'needs_action'], ['Arroser les plantes', 'needs_action'], ['Sortir le bac bleu', 'completed']].map(([summary, status], i) => ({ uid: String(i), summary: translator(lang)(summary), status })) } } })); }
    if (q.url === '/api/states') return r.end(JSON.stringify(Object.keys(states).map(state)));
    const u = new URL(q.url, 'http://demo'), tell = translator(lang), hour = 3600e3;
    if (u.pathname.startsWith('/api/history/')) return r.end(JSON.stringify(u.searchParams.get('filter_entity_id').split(',').map((id) => Array.from({ length: 96 }, (_, i) => ({ ...(i ? {} : { entity_id: id }),
      state: String(Number(states[id]?.[0]) * (1 + 0.05 * Math.sin(i / 11) + 0.02 * Math.sin(i / 3))), last_changed: new Date(Date.now() - (96 - i) * hour / 4).toISOString() })))));
    if (u.pathname === '/webcam.png') { r.writeHead(200, { 'Content-Type': 'image/png' }); return r.end(picture); }
    if (u.pathname.startsWith('/service/')) { r.writeHead(u.pathname.endsWith('panne') ? 503 : 200); return r.end('ok'); }
    const cover = /^\/(?:sonarr|radarr)\/api\/v3\/mediacover\/(\d+)\/|^\/jellyfin\/Items\/(\w+)\/Images\//.exec(u.pathname)?.slice(1).find(Boolean);
    if (cover) { r.writeHead(200, { 'Content-Type': 'image/png' }); return r.end(covers[cover] ??= poster(COVERS[cover] ?? 0)); }
    if (FAKES[u.pathname]) return r.end(JSON.stringify(FAKES[u.pathname](u.searchParams, tell)));
    const feed = /^\/fil\/(fr|en)\/([a-z-]+)\.xml$/.exec(u.pathname), rss = feed && rssOf(feed[1], feed[2]);
    if (rss) { r.writeHead(200, { 'Content-Type': 'application/rss+xml; charset=utf-8' }); return r.end(rss); }
    const briefs = /^\/breves\/(fr|en)\.json$/.exec(u.pathname);
    if (briefs) return r.end(JSON.stringify({ hits: BRIEFS.map(([minutes, author, fr, en]) => ({ title: briefs[1] === 'en' ? en : fr, author, url: `https://www.breves-techno.example/${slugOf(fr)}`, created_at: new Date(Date.now() - minutes * 60e3).toISOString() })) }));
    // La page d'accueil d'un média : ses fils, comme un site les annonce.
    if (u.pathname === '/') {
      const code = Object.keys(OUTLETS).find((x) => OUTLETS[x].some(([, host]) => q.headers.host?.startsWith(`${host}.localhost`))) ?? 'courrier', home = `http://${q.headers.host}`;
      const links = [code, ...Object.keys(DESK_NAMES).filter((desk) => NEWS.some(([where]) => where === `${code}/${desk}`)).map((desk) => `${code}/${desk}`)].map((x) => feedOf(x, lang, home));
      r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return r.end(`<!doctype html><html><head><meta charset="utf-8"><title>${xml(outlet(code, lang)[0])}</title>${links.map((x) => `<link rel="alternate" type="application/rss+xml" title="${xml(x.name)}" href="${x.url}">`).join('')}</head><body></body></html>`);
    }
    if (u.pathname === '/.well-known/jmap') return r.end(JSON.stringify({ apiUrl: '/jmap/', primaryAccounts: { 'urn:ietf:params:jmap:mail': 'demo' } }));
    if (u.pathname === '/jmap/') {
      const letters = [['Clinique dentaire', 'Rendez-vous confirmé pour jeudi', 0.4], ['Livraison', 'Votre colis arrive demain', 2], ['Camille', 'Photos de la fin de semaine', 5]].map(([from, subject, ago], i) => ({ id: String(i), from: [{ name: tell(from) }], subject: tell(subject), receivedAt: new Date(Date.now() - ago * hour).toISOString(), preview: '' }));
      let text = '';
      q.on('data', (part) => { text += part; });
      return q.on('end', () => r.end(JSON.stringify({ methodResponses: JSON.parse(text).methodCalls.map(([name, , id]) => [name, name === 'Mailbox/get' ? { list: [{ id: 'in', name: 'Inbox', role: 'inbox', unreadEmails: letters.length }] } : name === 'Email/get' ? { list: letters } : { ids: letters.map((l) => l.id) }, id]) })));
    }
    if (q.url.startsWith('/agenda')) {
      const tr = translator(lang), at = (day, hour) => { const d = new Date(); d.setDate(d.getDate() + day); d.setHours(hour, hour === 9 ? 30 : 0, 0, 0); return d.toISOString().replace(/[-:]|\.\d+/g, ''); };
      const event = (title, day, hour, ...more) => `BEGIN:VEVENT\r\nUID:${title}\r\nDTSTART:${at(day, hour)}\r\nDTEND:${at(day, hour + 1)}\r\nSUMMARY:${tr(title)}\r\n${more.map((x) => `${x}\r\n`).join('')}END:VEVENT\r\n`;
      return r.end(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${event("Réunion d'équipe", 1, 9, 'X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij', `DESCRIPTION:${tr('Ordre du jour : budget, calendrier, varia.')}\\nhttps://exemple.test/documents`)}${event('Dentiste', 1, 14)}${event('Cours de natation', 2, 17)}${event('Souper chez Camille', 4, 18)}END:VCALENDAR\r\n`);
    }
    // Transport en commun : l'horaire GTFS dans la langue de la capture, et son temps réel (sans clé).
    const gtfs = /^\/gtfs-(fr|en)\.zip$/.exec(u.pathname)?.[1];
    if (gtfs) { r.writeHead(200, { 'Content-Type': 'application/zip', ETag: `"demo-${gtfs}"` }); return r.end(transitArchive(gtfs)); }
    if (u.pathname === '/gtfs-rt') { r.writeHead(200, { 'Content-Type': 'application/x-protobuf' }); return r.end(transitLive()); }
    r.writeHead(404); return r.end('{}');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, speak: (next) => { lang = next; }, close: () => server.close() };
}

/** Tableau de bord de démonstration, dans la langue demandée. `home` : adresse du faux serveur. */
function demoConfig(lang, home) {
  const tr = translator(lang);
  const config = normalize(defaultConfig());
  Object.assign(config.general, { onboarded: true, displayName: 'Alex', appearance: 'light', language: lang });
  const second = newPage(tr('Loisirs')), third = newPage(tr('Maison')), fourth = newPage(tr('Au quotidien')), fifth = newPage(tr('Serveur'));
  config.pages.push(second, third, fourth, fifth);
  for (const s of config.sections) {
    // Les fils de médias inventés, dans la langue de la capture ; les brèves de l'API JSON aussi.
    if (s.kind === 'feed' && DESKS[s.title]) s.feed.sources = demoSources(s.title, lang, home);
    if (s.kind === 'api') Object.assign(s, { title: 'Techno en bref', api: { ...s.api, url: `${home}/breves/${lang}.json` } });
    s.title = tr(s.title);
    s.feed.showImages = false;
    s.sports.showLogos = false;
    for (const lg of s.sports.leagues) { lg.name = tr(lg.name); lg.teams = [{ id: 'MTL', name: 'Montreal Canadiens', logo: null }]; }
    for (const route of s.commute.routes) route.name = tr(route.name);
  }
  const youtube = youtubeSection();
  youtube.page = second.id;
  youtube.feed.sources = [feedSource('NASA', youtubeFeedURL('UCLA_DiR1FfKNvjuUpBHmylQ')), feedSource('NASA Jet Propulsion Laboratory', youtubeFeedURL('UCryGec9PdUCLjpJW2mgCuLw'))];
  const extras = ['Films', 'Science'].map((name) => {
    const s = categorySection(FEED_CATALOG.find((c) => c.name === name), lang);
    s.feed.sources = demoSources(name, lang, home);
    Object.assign(s, { title: tr(s.title), page: second.id });
    s.feed.showImages = false;
    return s;
  });
  // Une source volontairement morte, pour la rubrique « État des sources ».
  extras[1].feed.sources.push(feedSource(tr('Ancien fil'), 'https://fil-disparu.invalid/rss'));
  // Troisième page : la maison, l'agenda, la bourse et un classement.
  const card = (kind, extra = {}) => { const s = newSection(kind, { page: third.id, ...extra }); s.title = tr(s.title); return s; };
  const hass = card('hass'), calendar = card('calendar'), stocks = card('stocks'), standings = card('standings', { span: 2 });
  Object.assign(hass.hass, { url: home, token: 'demonstration', entities: [['sensor.salon', 'Température du salon'], ['sensor.chambre', 'Humidité de la chambre'], ['binary_sensor.entree', "Porte d'entrée"], ['light.cuisine', 'Lumières de la cuisine'],
    ['climate.thermostat', 'Thermostat'], ['vacuum.robot', 'Aspirateur'], ['scene.soir', 'Scène du soir'], ['todo.maison', 'À la maison']].map(([entity, name]) => hassEntity(entity, tr(name))) });
  calendar.calendar.calendars = [{ ...calendarSource(tr('Famille'), `${home}/agenda-${lang}.ics`) }];
  stocks.stocks.symbols = [stockSymbol('^GSPTSE', 'TSX'), stockSymbol('^GSPC', 'S&P 500'), stockSymbol('CADUSD=X', tr('Dollar canadien')), stockSymbol('GC=F', lang === 'en' ? 'Gold' : 'Or')];
  standings.standings.leagues = [{ ...league(tr('LNH'), 'hockey/nhl'), teams: [{ id: 'MTL', name: 'Montreal Canadiens' }] }];
  // Quatrième page : les services de la maison, une liste, une webcam et les courriels.
  const daily = (kind, title, options, extra = {}) => { const s = newSection(kind, { page: fourth.id, ...extra }); s.title = tr(title); Object.assign(s[kind], options); return s; };
  const service = (name, icon, where = 'ok') => ({ ...linkItem(tr(name), `${home}/service/${where}`), icon });
  const links = daily('links', 'Mes services', { items: [service('Home Assistant', 'house.fill'), service('Routeur', 'antenna.radiowaves.left.and.right'), service('NAS', 'square.grid.2x2.fill'), service('Photos', 'camera.fill'), service('Musique', 'music.note'), service('Sauvegardes', 'bookmark.fill'), service('Imprimante', 'doc.text.fill', 'panne')] });
  const notes = daily('notes', 'Épicerie', { mode: 'list', items: ['Lait', 'Pain de blé entier', 'Pommes', 'Café', 'Piles AA'].map((x, i) => ({ ...noteItem(tr(x)), done: i > 2 })) });
  const webcam = daily('image', 'Vue du lac', { items: [imageItem('', `${home}/webcam.png`)] });
  const mail = daily('mail', 'Courriels', { webmail: 'https://mail.example.com', accounts: [{ ...mailAccount(), name: tr('Personnel'), protocol: 'jmap', host: home, password: 'demonstration' }] });
  const hydro = daily('hydro', 'Hydro-Québec', { locationName: 'Québec, Québec', latitude: 46.8139, longitude: -71.208, radius: 10, offer: 'CPC-D' }, { maxItems: 2 });
  // Le transport en commun : un arrêt d'autobus et une station de métro du réseau inventé, avec son temps réel, qui ne demande pas de clé.
  const transit = daily('transit', 'Transport en commun', { agency: 'custom', gtfsURL: `${home}/gtfs-${lang}.zip`, realtimeURL: `${home}/gtfs-rt`,
    stops: [transitStop('A', tr('Rue Principale / Avenue du Lac'), '52310'), transitStop('ST', tr('Station Place du Marché'))] });
  // Première page : L'essentiel, les nouvelles que plusieurs médias de ces fils reprennent.
  const top = newSection('top');
  top.title = tr(top.title);
  top.feed.showImages = false;
  // Cinquième page : les mesures du serveur et les médias de la maison (services inventés, servis par le faux serveur).
  const rack = (kind, title, options, extra = {}) => { const s = newSection(kind, { page: fifth.id, ...extra }); s.title = tr(title); Object.assign(s[kind], options); return s; };
  const prom = { ...metricSource('prometheus'), name: 'Prometheus', url: `${home}/prometheus` }, hole = { ...metricSource('pihole'), name: 'Pi-hole', url: `${home}/pihole` };
  const measure = (source, name, values) => metricItem(source.id, { name: tr(name), ...values });
  const metrics = rack('metrics', 'Mesures', { sources: [prom, hole], items: [
    measure(prom, 'Processeur', { query: '100 - avg(rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100', unit: '%', display: 'curve', warn: 75, alert: 90 }),
    measure(prom, 'Mémoire', { query: '(1 - node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes) * 100', unit: '%', display: 'gauge', decimals: 0, warn: 80, alert: 92 }),
    measure(prom, 'Disque', { query: '100 - node_filesystem_avail_bytes{mountpoint="/"} / node_filesystem_size_bytes{mountpoint="/"} * 100', unit: '%', display: 'gauge', decimals: 0, warn: 80, alert: 90 }),
    measure(hole, 'Requêtes bloquées', { query: 'percent', unit: '%', display: 'gauge' }),
    measure(prom, 'Température', { query: 'max(node_hwmon_temp_celsius)', unit: '°C', decimals: 0, warn: 75, alert: 90 }),
    measure(prom, 'En marche depuis', { query: 'time() - node_boot_time_seconds', unit: 'durée' }),
    measure(prom, 'Disque des machines', { ...NODE_ALL.find(([name]) => name === 'Disque des machines')[1] })] });
  const media = rack('media', 'Médias', { services: [['sonarr', 'Sonarr'], ['radarr', 'Radarr'], ['jellyfin', 'Jellyfin'], ['seerr', 'Seerr']].map(([type, name]) => ({ ...mediaService(type), name, url: `${home}/${type}`, key: `demo-${type}` })) }, { span: 2 });
  config.sections.push(youtube, ...extras, hass, calendar, stocks, standings, links, webcam, notes, hydro, mail, transit, top, metrics, media);
  Object.assign(config.digest, { enabled: true, time: '06:30', emailTo: 'alex@example.com', sections: config.sections.filter((s) => digestRole(s) && s.page !== second.id).map((s) => s.id) });
  return normalize(config);
}

/** Ce que le journal des notifications de la démonstration contient, dans la langue de la capture : [sorte, titre, résumé] en français et en anglais. */
const NOTICES = [
  [35, 'alert', ['Avertissement de neige — Montréal', 'Snow warning — Montréal'], ['Accumulations de 15 à 25 cm prévues jeudi.', '15 to 25 cm expected on Thursday.'], {}],
  [95, 'goal', ['But — Faucons 2, Grizzlis 1', 'Goal — Falcons 2, Grizzlies 1'], ['M. Tremblay (12) · 2e, 14:03 · Ligue du Lac', 'M. Tremblay (12) · 2nd, 14:03 · Lake League'], {}],
  [150, 'event', ['Dentiste', 'Dentist'], ['Dans 15 min · {0} · Clinique du Lac', 'In 15 min · {0} · Lake Clinic'], { muted: 1 }],
  [210, 'top', ['3 médias en parlent', '3 outlets are covering it'], [NEWS[0][2], NEWS[0][3]], {}],
  [13 * 60, 'service', ['Imprimante ne répond plus', 'Printer is down'], ['Connexion refusée', 'Connection refused'], { quiet: true }],
  [16 * 60, 'task', ['Sortir le bac bleu', 'Put out the recycling'], ['Épicerie · demain, 19 h', 'Groceries · tomorrow, 7:00 p.m.'], {}],
  [26 * 60, 'gas', ['Essence à 147,9 ¢', 'Gas at 147.9¢'], ['Station du Lac, 1200 boul. du Lac · à 1,2 km', 'Lake Station, 1200 Lake Blvd. · 1.2 km away'], {}],
];
/** Écrit le journal du profil de démonstration (le serveur relit un journal dont le fichier change). Faux sans DATA_DIR. */
function seedNotices(lang) {
  if (!DATA || !adminID) return false;
  const now = Date.now(), en = lang === 'en' ? 1 : 0;
  // Le rappel d'un rendez-vous dit l'heure de celui-ci : quinze minutes après la notification.
  const clock = (ms) => new Intl.DateTimeFormat(en ? 'en-CA' : 'fr-CA', { hour: 'numeric', minute: '2-digit' }).format(ms);
  const list = NOTICES.map(([minutes, kind, title, body, more]) => { const at = now - minutes * 60e3;
    return { id: crypto.randomUUID(), at, kind, title: title[en], body: kind === 'event' ? body[en].replace('{0}', clock(at + 15 * 60e3)) : body[en], devices: more.quiet ? 0 : 2, delivered: more.quiet ? 0 : 2 - (more.muted ?? 0), ...more }; });
  fs.writeFileSync(path.join(DATA, 'profiles', adminID, 'notices.json'), JSON.stringify({ seenAt: now - 120 * 60e3, list }));
  return true;
}

// Morceaux de script exécutés dans la page.
const CLICK = (selector, text) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => ${text ? `el.textContent.trim() === ${JSON.stringify(text)}` : 'true'})?.click();`;
const WAIT = (ms) => `await new Promise((resolve) => setTimeout(resolve, ${ms}));`;
const LOGIN = (name, password) => `await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'lookout' }, body: JSON.stringify({ name: ${JSON.stringify(name)}, password: ${JSON.stringify(password)} }) });`;
const LOGOUT = `await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'lookout' }, body: '{}' });`;
const CLOSE = `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); [...document.querySelectorAll('.dialog .btn.primary, .settings-head .btn.primary')].pop()?.click();`;

async function capture(lang, browser, newcomer, home) {
  const out = path.join(ROOT, 'docs', 'images', lang);
  fs.mkdirSync(out, { recursive: true });
  const tr = translator(lang);
  home.speak(lang);
  const file = (name) => path.join(out, `${name}.jpg`);
  /** Attend que les sections aient fini de charger (une source lente ne retient pas la capture indéfiniment). */
  const settled = () => browser.until(`!document.querySelector('.tool.spinning, .card .skeleton')`, 'cartes chargées', 30000).catch(() => {});
  const shot = async (name) => console.log('  ', path.relative(ROOT, file(name)), `${Math.round(await browser.shot(file(name)) / 1024)} Ko`);
  console.log(`\nCaptures — ${lang}`);

  await call('/api/config?replace=1', { method: 'PUT', body: demoConfig(lang, home.url) });
  await call('/api/saved', { method: 'POST', body: { clear: true } });
  // Le transport en commun prépare son horaire en arrière-plan : qu'il soit prêt avant que sa carte paraisse.
  const transitID = (await call('/api/config')).sections.find((s) => s.kind === 'transit')?.id;
  for (let i = 0; transitID && i < 40; i++) {
    const payload = await call(`/api/section/${transitID}`).catch((error) => ({ error: error.message }));
    if (payload.error) { console.log('   transport en commun :', payload.error); break; }
    if (!payload.transit?.preparing) break;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  await browser.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
    acceptLanguage: lang === 'en' ? 'en-CA,en' : 'fr-CA,fr' });
  await browser.send('Emulation.setLocaleOverride', { locale: lang === 'en' ? 'en-CA' : 'fr-CA' }).catch(() => {});
  await browser.viewport(1280, 820);

  // Écran de connexion
  await browser.open('/', 1500);
  await browser.run(LOGOUT);
  await browser.open('/', 1500);
  await shot('connexion');

  // Tableau de bord
  await browser.run(LOGIN(ADMIN.name, ADMIN.password));
  await browser.open('/', 3000);
  await settled();
  await shot('tableau-de-bord');

  // L'essentiel : les nouvelles que le plus de médias reprennent (une marge sous la page laisse monter la carte jusqu'en haut)
  await browser.run(`const config = await (await fetch('/api/config')).json(), id = config.sections.find((s) => s.kind === 'top')?.id; document.body.style.paddingBottom = '900px';
    document.querySelector('.card[data-id="' + id + '"]')?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -100); ${WAIT(600)}`);
  await shot('l-essentiel');
  await browser.run(`document.body.style.paddingBottom = ''; window.scrollTo(0, 0); ${WAIT(300)}`);

  // Météo : la carte et son radar (au Canada)
  await browser.run(`const card = [...document.querySelectorAll('.card')].find((c) => c.querySelector('.w-foot')); card.scrollIntoView({ block: 'center' }); ${WAIT(300)} card.querySelector('.w-foot .btn')?.click(); ${WAIT(9000)}`);
  await shot('meteo');
  await browser.run(`${CLOSE} ${WAIT(400)} window.scrollTo(0, 0); ${WAIT(300)}`);

  // Menu d'une carte
  await browser.run(`const card = [...document.querySelectorAll('.card')].find((c) => c.querySelector('.article-row')); card.scrollIntoView({ block: 'start' }); window.scrollBy(0, -80); ${WAIT(300)} [...card.querySelectorAll('.card-head button')].pop().click(); ${WAIT(400)}`);
  await shot('menu-carte');
  await browser.run(`document.body.click(); ${CLOSE} window.scrollTo(0, 0); ${WAIT(300)}`);

  // Mode Organiser
  await browser.run(`document.getElementById('btn-edit').click(); ${WAIT(500)}`);
  await shot('organiser');
  // Suivre un site : plusieurs fils trouvés à son adresse
  await browser.run(`document.querySelector('.palette .pal').click(); ${WAIT(500)} const field = document.querySelector('.dialog input.field'); field.value = ${JSON.stringify(`http://${outlet('courrier', lang)[1]}.localhost:${new URL(home.url).port}`)}; field.dispatchEvent(new Event('input', { bubbles: true })); field.closest('form').requestSubmit(); ${WAIT(6000)}`);
  await shot('site-ou-sujet');
  await browser.run(`${CLOSE} ${WAIT(400)}`);
  await browser.open('/', 2500);
  await settled();

  // À lire plus tard : on garde trois articles, puis on ouvre la liste
  await browser.run(`for (const i of [0, 1, 2]) { document.querySelectorAll('[data-act=save]')[i].click(); ${WAIT(600)} } document.getElementById('btn-saved').click(); ${WAIT(500)}`);
  await shot('a-lire-plus-tard');
  await browser.run(CLOSE + WAIT(300));

  // Historique : une douzaine d'articles ouverts, sans quitter la page
  await browser.run(`const config = await (await fetch('/api/config')).json(); for (const s of config.sections.filter((x) => x.kind === 'feed').slice(0, 4)) { const p = await (await fetch('/api/section/' + s.id)).json(); for (const a of (p.articles ?? []).slice(0, 3)) await fetch('/api/history', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'lookout' }, body: JSON.stringify({ add: { id: a.id, title: a.title, link: a.link, source: a.source, date: a.date } }) }); } document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true })); ${WAIT(900)}`);
  await shot('historique');
  await browser.run(CLOSE + WAIT(300));

  // Recherche
  await browser.run(`document.getElementById('btn-search').click(); ${WAIT(500)} const input = document.querySelector('.search-input'); input.value = ${JSON.stringify(lang === 'en' ? 'quebec' : 'québec')}; input.dispatchEvent(new Event('input', { bubbles: true })); ${WAIT(5000)}`);
  await shot('recherche');
  await browser.run(CLOSE + WAIT(300));

  // Deuxième page : YouTube et fils par catégorie
  await browser.run(`${CLICK('.page-tab', tr('Loisirs'))} ${WAIT(3000)}`);
  await settled();
  await shot('youtube');

  // Troisième page : classement, maison, agenda, bourse (les logos d'équipes sont retirés de l'image)
  await browser.run(`${CLICK('.page-tab', tr('Maison'))} ${WAIT(2000)}`);
  await settled();
  await browser.run(`const style = document.createElement('style'); style.textContent = '.st .logo { display: none; }'; document.head.append(style); window.scrollTo(0, 0); ${WAIT(500)}`);
  await shot('maison');
  await browser.run(`document.querySelector('.agenda-open').click(); ${WAIT(600)}`);
  await shot('rendez-vous');
  await browser.run(CLOSE + WAIT(300));

  // Quatrième page : liens et services, image, liste, courriels
  await browser.run(`${CLICK('.page-tab', tr('Au quotidien'))} ${WAIT(2500)}`);
  await settled();
  await browser.run(`window.scrollTo(0, 0); ${WAIT(800)}`);
  await shot('cartes');
  // Transport en commun : les prochains passages, en vert ceux que donne le temps réel
  await browser.until(`document.querySelector('.transit-lines')`, 'transport en commun', 20000).catch(() => {});
  // (les onglets des pages juste sous la barre du haut : la salutation passe dessous en entier, pas à moitié)
  await browser.run(`document.body.style.paddingBottom = '300px';
    window.scrollTo(0, document.getElementById('pages').getBoundingClientRect().top + scrollY - document.getElementById('topbar').offsetHeight - 12); ${WAIT(600)}`);
  await shot('transport');
  await browser.run(`document.body.style.paddingBottom = ''; window.scrollTo(0, 0); ${WAIT(300)}`);

  // Cinquième page : les mesures du serveur et les médias (les affiches arrivent après les cartes)
  await browser.run(`${CLICK('.page-tab', tr('Serveur'))} ${WAIT(2500)}`);
  await settled();
  await browser.run(`window.scrollTo(0, 0); ${WAIT(1500)}`);
  await shot('serveur');

  // Journal des notifications : écrit dans le dossier du profil, que le serveur relit
  if (seedNotices(lang)) {
    await browser.run(`window.scrollTo(0, 0); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true })); ${WAIT(900)}`);
    await shot('journal');
    await browser.run(CLOSE + WAIT(300));
  } else console.log('   (journal des notifications passé : DATA_DIR n’est pas donné)');

  // Réglages
  const pane = async (label, name, wait = 700, extra = '') => {
    await browser.run(`${CLICK('.s-nav-item', tr(label))} ${WAIT(wait)} ${extra}`);
    await shot(name);
  };
  await browser.run(`${CLICK('.page-tab', tr('Accueil'))} ${WAIT(1500)} document.getElementById('btn-settings').click(); ${WAIT(800)}`);
  await shot('reglages-sections');
  await browser.run(`document.querySelectorAll('.s-item')[1].click(); ${WAIT(500)}`);
  await shot('reglages-fils');
  await pane('Apparence', 'reglages-apparence');
  await pane('Lecture et filtres', 'reglages-lecture');
  await pane('Résumé par courriel', 'reglages-resume', 1500);
  await pane('Notifications', 'reglages-notifications', 1500);
  await pane('Mon compte', 'reglages-compte', 1200, `const pane = document.querySelector('.s-pane'); pane.scrollTop = pane.scrollHeight; ${WAIT(300)}`);
  await pane('Mode affichage', 'reglages-affichage');
  await pane('Profils', 'reglages-profils', 1800);
  await pane('Serveur', 'reglages-serveur', 1200);
  await pane('Clés partagées', 'reglages-cles', 1800);
  await pane('Mes données', 'reglages-donnees', 1500, `const list = document.querySelector('.s-pane'); list.scrollTop = list.scrollHeight; ${WAIT(300)}`);
  await pane('État des sources', 'reglages-sources', 1800);
  await pane('Sauvegarde', 'reglages-sauvegarde');
  await browser.run(CLOSE + WAIT(400));

  // Mode affichage
  await browser.open('/?affichage=1', 3000);
  await settled();
  await shot('mode-affichage');

  // Téléphone
  await browser.send('Emulation.setTouchEmulationEnabled', { enabled: true });   // au doigt : les onglets sont au bas de l'écran
  await browser.viewport(390, 844, 2, true);
  await browser.open('/', 3000);
  await settled();
  await shot('telephone-tableau-de-bord');
  // Sur un téléphone, les réglages s'ouvrent depuis le menu du compte.
  await browser.run(`document.getElementById('btn-user').click(); ${WAIT(400)} ${CLICK('.menu button', tr('Réglages'))} ${WAIT(800)}`);
  await shot('telephone-reglages');
  await browser.run(`${CLICK('.s-nav-item', tr('Apparence'))} ${WAIT(600)}`);
  await shot('telephone-reglages-rubrique');
  await browser.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await browser.viewport(1280, 820);

  // Nouveau profil : mot de passe provisoire, puis questions d'accueil
  await browser.run(LOGOUT + LOGIN(newcomer.name, newcomer.password));
  await browser.open('/', 2000);
  await shot('mot-de-passe-provisoire');
  await browser.run(`await fetch('/api/auth/password', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'lookout' }, body: JSON.stringify({ next: 'demo-accueil-2' }) });`);
  // Même présentation que le reste : thème clair, sans photos de presse derrière la fenêtre d'accueil.
  await browser.run(`const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'lookout' }; const config = await (await fetch('/api/config')).json();
    const demo = ${JSON.stringify(Object.fromEntries(Object.keys(DESKS).map((title) => [title, demoSources(title, lang, home.url)])))};
    config.general.appearance = 'light'; config.general.language = ${JSON.stringify(lang)};
    for (const s of config.sections) { s.feed.showImages = false; s.sports.showLogos = false; if (s.kind === 'feed' && demo[s.title]) s.feed.sources = demo[s.title]; if (s.kind === 'api') { s.title = 'Techno en bref'; s.api.url = ${JSON.stringify(`${home.url}/breves/${lang}.json`)}; } }
    await fetch('/api/config', { method: 'PUT', headers, body: JSON.stringify(config) });`);
  await browser.open('/', 7000);
  await shot('accueil-1');
  await browser.run(`${CLICK('.onboarding .btn.primary')} ${WAIT(500)}`);
  await shot('accueil-2');
  await browser.run(LOGOUT);
}

// --- Déroulement ---
const state = await call('/api/auth/state');
if (!state.setup) throw new Error(`${base} a déjà un compte : lancez ce script sur une instance neuve (dossier de données vide).`);
await call('/api/auth/setup', { method: 'POST', body: ADMIN });
const adminID = (await call('/api/auth/state')).user?.id;
const newcomers = { fr: { name: 'Camille', password: 'bienvenue-1' }, en: { name: 'Sam', password: 'welcome-12' } };
for (const person of Object.values(newcomers)) await call('/api/users', { method: 'POST', body: person });
await call('/api/shared-keys', { method: 'PUT', body: { tomtomKey: 'demonstration', tmdbKey: 'demonstration', anthropicKey: 'demonstration', smtpHost: 'smtp.example.com', smtpFrom: 'lookout@example.com' } });

const home = await demoServer(), browser = await launchChrome({ base });
try {
  for (const lang of ['fr', 'en']) await capture(lang, browser, newcomers[lang], home);
} finally { await browser.close(); home.close(); }
console.log('\nTerminé.');
