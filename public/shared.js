// Modèle de configuration partagé par le serveur et le navigateur.

import { t, getLang } from './i18n.js';
import { tidyDue } from './due.js';

export function uuid() {
  // crypto.randomUUID() n'existe pas hors HTTPS dans le navigateur ; getRandomValues, si.
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const KINDS = {
  feed: { label: 'Fils RSS', detail: 'Articles de un ou plusieurs fils RSS / Atom', icon: 'newspaper.fill', color: '#EF4444', maxItems: 6 },
  top: { label: 'L’essentiel', detail: 'Les nouvelles dont le plus de médias parlent, dans tous vos fils', icon: 'chart.bar.fill', color: '#EF4444', maxItems: 8 },
  wiki: { label: 'Wikipédia du jour', detail: 'L’image du jour, ce qui s’est passé à pareille date, les articles les plus lus', icon: 'book.fill', color: '#64748B', maxItems: 5 },
  weather: { label: 'Météo', detail: 'Conditions et prévisions (API Open-Meteo)', icon: 'cloud.sun.fill', color: '#0EA5E9', maxItems: 1 },
  commute: { label: 'Trajets', detail: 'Temps de parcours (API OSRM, TomTom ou Home Assistant)', icon: 'car.fill', color: '#10B981', maxItems: 4 },
  transit: { label: 'Transport en commun', detail: 'Prochains passages aux arrêts de votre choix (horaire GTFS de la société, en temps réel quand elle le publie)', icon: 'tram.fill', color: '#10B981', maxItems: 4 },
  gas: { label: 'Essence', detail: 'Les prix à la pompe autour de vous (Régie de l’énergie du Québec)', icon: 'fuelpump.fill', color: '#0EA5E9', maxItems: 5 },
  sports: { label: 'Pointages sportifs', detail: 'Résultats et matchs à venir (API ESPN, HockeyTech ou API-Sports)', icon: 'sportscourt.fill', color: '#F59E0B', maxItems: 8 },
  standings: { label: 'Classements et statistiques', detail: 'Classement complet et meneurs de vos ligues (ESPN, HockeyTech)', icon: 'trophy.fill', color: '#F59E0B', maxItems: 5 },
  api: { label: 'API JSON', detail: "Liste tirée de n'importe quelle API JSON", icon: 'curlybraces', color: '#8B5CF6', maxItems: 6 },
  calendar: { label: 'Agenda', detail: 'Prochains événements de vos calendriers (Google, iCloud, Outlook, CalDAV, Home Assistant)', icon: 'calendar', color: '#EC4899', maxItems: 8 },
  hass: { label: 'Home Assistant', detail: 'États de vos entités, avec interrupteurs (jeton d’accès longue durée)', icon: 'house.fill', color: '#14B8A6', maxItems: 12 },
  stocks: { label: 'Bourse et devises', detail: 'Cours de titres, d’indices et de devises (Yahoo Finance)', icon: 'chart.line.uptrend.xyaxis', color: '#22C55E', maxItems: 8 },
  hydro: { label: 'Hydro-Québec', detail: 'Pannes près de chez vous, interruptions planifiées et événements de pointe', icon: 'bolt.fill', color: '#F59E0B', maxItems: 4 },
  releases: { label: 'Sorties', detail: 'Films en salle et nouvelles saisons de séries (TMDB, TVmaze)', icon: 'film.fill', color: '#F97316', maxItems: 12 },
  media: { label: 'Médias', detail: 'Épisodes et films à venir, derniers ajouts, demandes (Sonarr, Radarr, Emby, Jellyfin, Seerr)', icon: 'play.tv.fill', color: '#8B5CF6', maxItems: 8 },
  mail: { label: 'Courriels non lus', detail: 'Derniers messages non lus de vos boîtes (IMAP ou JMAP)', icon: 'envelope.fill', color: '#3B82F6', maxItems: 6 },
  search: { label: 'Recherche web', detail: 'Une boîte pour chercher sur le web, avec des raccourcis comme !yt ou !w (DuckDuckGo, Google, SearXNG…)', icon: 'globe.americas.fill', color: '#3B82F6', maxItems: 1 },
  links: { label: 'Liens et services', detail: 'Vos adresses favorites, avec l’état de vos services', icon: 'square.grid.2x2.fill', color: '#6366F1', maxItems: 24 },
  watch: { label: 'Pages suivies', detail: 'Être prévenu quand une page web change : un prix, une disponibilité, un avis', icon: 'doc.text.fill', color: '#64748B', maxItems: 8 },
  metrics: { label: 'Mesures', detail: 'Chiffres, jauges et courbes (Prometheus, Pi-hole, Portainer, API JSON)', icon: 'gauge', color: '#6366F1', maxItems: 12 },
  image: { label: 'Images et caméras', detail: 'Webcam, caméra ou image qui se met à jour', icon: 'camera.fill', color: '#64748B', maxItems: 4 },
  photos: { label: 'Souvenirs', detail: 'Vos photos prises ce jour-là, les autres années (Immich)', icon: 'photo.fill', color: '#F97316', maxItems: 12 },
  notes: { label: 'Notes et listes', detail: 'Une note libre, ou une liste à cocher', icon: 'checklist', color: '#F59E0B', maxItems: 30 },
};
/** Sections sans source de données : leur contenu est dans les réglages, ou vient directement de son adresse. */
export const LOCAL_KINDS = new Set(['notes', 'image', 'search']);

export const SWATCHES = ['#EF4444', '#F97316', '#F59E0B', '#22C55E', '#10B981', '#14B8A6', '#0EA5E9', '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899', '#64748B'];

/**
 * Catalogue de fils RSS, par catégorie. Chaque fil : [nom, adresse, langue]. Chaque catégorie peut aussi devenir
 * une section prête à l'emploi (icône, couleur, premiers fils dans la langue de l'interface).
 * Tous ces fils ont été vérifiés avec le lecteur de Lookout ; un site peut bien sûr changer d'adresse plus tard.
 */
export const FEED_CATALOG = [
  { name: 'Actualités', icon: 'newspaper.fill', color: '#EF4444', feeds: [
    ['Radio-Canada – À la une', 'https://ici.radio-canada.ca/rss/4159', 'fr'],
    ['Radio-Canada – En continu', 'https://ici.radio-canada.ca/rss/1000524', 'fr'],
    ['Radio-Canada – Grand Montréal', 'https://ici.radio-canada.ca/rss/4201', 'fr'],
    ['La Presse', 'https://www.lapresse.ca/actualites/rss', 'fr'],
    ['Le Devoir', 'https://www.ledevoir.com/rss/manchettes.xml', 'fr'],
    ['Le Journal de Montréal', 'https://www.journaldemontreal.com/rss.xml', 'fr'],
    // Le fil de TVA Nouvelles arrive avec des heures de retard ; sa liste pour Google Actualités est à jour, mais sans résumés.
    // L'une ne va pas sans l'autre : Lookout réunit leurs articles (voir joinSame dans lib/feeds.js).
    ['TVA Nouvelles', 'https://www.tvanouvelles.ca/rss.xml', 'fr', ['TVA Nouvelles – En continu', 'https://www.tvanouvelles.ca/news.xml']],
    ['Le Journal de Québec', 'https://www.journaldequebec.com/rss.xml', 'fr'],
    ['Le Soleil', 'https://www.lesoleil.com/arc/outboundfeeds/sitemap-news?outputType=xml', 'fr'],
    ['Noovo Info', 'https://www.noovo.info/arc/outboundfeeds/rss/?outputType=xml', 'fr'],
    ["L'actualité", 'https://lactualite.com/feed/', 'fr'],
    ['CBC Top Stories', 'https://www.cbc.ca/webfeed/rss/rss-topstories', 'en'],
    ['CBC Montreal', 'https://www.cbc.ca/webfeed/rss/rss-canada-montreal', 'en'],
    ['CTV News', 'https://www.ctvnews.ca/arc/outboundfeeds/rss/?outputType=xml', 'en'],
    ['Montreal Gazette', 'https://montrealgazette.com/news-sitemap.xml', 'en'],
    ['The Globe and Mail', 'https://www.theglobeandmail.com/arc/outboundfeeds/rss/category/canada/', 'en'],
    ['Toronto Star', 'https://www.thestar.com/search/?f=rss&t=article&l=50&s=start_time&sd=desc', 'en'],
    ['National Post', 'https://nationalpost.com/news-sitemap.xml', 'en'],
    ['Global News', 'https://globalnews.ca/feed/', 'en'] ] },
  { name: 'International', icon: 'globe.americas.fill', color: '#14B8A6', feeds: [
    ['Le Monde', 'https://www.lemonde.fr/rss/une.xml', 'fr'],
    ['Radio-Canada – International', 'https://ici.radio-canada.ca/rss/96', 'fr'],
    ['La Presse – International', 'https://www.lapresse.ca/international/rss', 'fr'],
    ['Le Devoir – Monde', 'https://www.ledevoir.com/rss/section/monde.xml', 'fr'],
    ['France 24', 'https://www.france24.com/fr/rss', 'fr'],
    ['RFI', 'https://www.rfi.fr/fr/rss', 'fr'],
    ['Courrier international', 'https://www.courrierinternational.com/feed/all/rss.xml', 'fr'],
    ['BBC World', 'https://feeds.bbci.co.uk/news/world/rss.xml', 'en'],
    ['The Guardian – World', 'https://www.theguardian.com/world/rss', 'en'],
    ['NYT – World', 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml', 'en'],
    ['NPR – World', 'https://feeds.npr.org/1004/rss.xml', 'en'],
    ['Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml', 'en'] ] },
  { name: 'Politique', icon: 'building.columns.fill', color: '#64748B', feeds: [
    ['Radio-Canada – Politique', 'https://ici.radio-canada.ca/rss/4175', 'fr'],
    ['La Presse – Politique', 'https://www.lapresse.ca/actualites/politique/rss', 'fr'],
    ['Le Devoir – Politique', 'https://www.ledevoir.com/rss/section/politique.xml', 'fr'],
    ['CBC – Politics', 'https://www.cbc.ca/webfeed/rss/rss-politics', 'en'],
    ['Politico', 'https://rss.politico.com/politics-news.xml', 'en'] ] },
  { name: 'Économie', icon: 'chart.line.uptrend.xyaxis', color: '#22C55E', feeds: [
    ['Radio-Canada – Économie', 'https://ici.radio-canada.ca/rss/5717', 'fr'],
    ['La Presse – Affaires', 'https://www.lapresse.ca/affaires/rss', 'fr'],
    ['Les Affaires', 'https://www.lesaffaires.com/rss/', 'fr'],
    ['Le Devoir – Économie', 'https://www.ledevoir.com/rss/section/economie.xml', 'fr'],
    ['CBC – Business', 'https://www.cbc.ca/webfeed/rss/rss-business', 'en'],
    ['Bloomberg – Markets', 'https://feeds.bloomberg.com/markets/news.rss', 'en'],
    ['CNBC', 'https://www.cnbc.com/id/100003114/device/rss/rss.html', 'en'] ] },
  { name: 'Techno', icon: 'cpu.fill', color: '#6366F1', feeds: [
    ['Numerama', 'https://www.numerama.com/feed/', 'fr'],
    ['MacGeneration', 'https://www.macg.co/news/feed', 'fr'],
    ['Radio-Canada – Techno', 'https://ici.radio-canada.ca/rss/4169', 'fr'],
    ['Frandroid', 'https://www.frandroid.com/feed', 'fr'],
    ['Le Journal du Geek', 'https://www.journaldugeek.com/feed/', 'fr'],
    ['Next', 'https://next.ink/feed/', 'fr'],
    ['Korben', 'https://korben.info/feed', 'fr'],
    ['The Verge', 'https://www.theverge.com/rss/index.xml', 'en'],
    ['Ars Technica', 'https://feeds.arstechnica.com/arstechnica/index', 'en'],
    ['9to5Mac', 'https://9to5mac.com/feed/', 'en'],
    ['MacRumors', 'https://feeds.macrumors.com/MacRumorsAll', 'en'],
    ['TechCrunch', 'https://techcrunch.com/feed/', 'en'],
    ['Wired', 'https://www.wired.com/feed/rss', 'en'],
    ['Engadget', 'https://www.engadget.com/rss.xml', 'en'],
    ['Hacker News', 'https://hnrss.org/frontpage', 'en'] ] },
  { name: 'Intelligence artificielle', icon: 'bolt.fill', color: '#8B5CF6', feeds: [
    ['The Verge – AI', 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml', 'en'],
    ['Ars Technica – AI', 'https://arstechnica.com/ai/feed/', 'en'],
    ['MIT Technology Review – AI', 'https://www.technologyreview.com/topic/artificial-intelligence/feed', 'en'],
    ['Simon Willison', 'https://simonwillison.net/atom/everything/', 'en'] ] },
  { name: 'Science', icon: 'atom', color: '#0EA5E9', feeds: [
    ['Radio-Canada – Science', 'https://ici.radio-canada.ca/rss/4165', 'fr'],
    ['Futura', 'https://www.futura-sciences.com/rss/actualites.xml', 'fr'],
    ['Sciences et Avenir', 'https://www.sciencesetavenir.fr/rss.xml', 'fr'],
    ['Québec Science', 'https://www.quebecscience.qc.ca/feed/', 'fr'],
    ['Agence Science-Presse', 'https://www.sciencepresse.qc.ca/rss.xml', 'fr'],
    ['Phys.org', 'https://phys.org/rss-feed/', 'en'],
    ['Science Daily', 'https://www.sciencedaily.com/rss/top/science.xml', 'en'],
    ['Nature', 'https://www.nature.com/nature.rss', 'en'] ] },
  { name: 'Espace', icon: 'star.fill', color: '#3B82F6', feeds: [
    ['Ciel & Espace', 'https://www.cieletespace.fr/rss.xml', 'fr'],
    ['NASA', 'https://www.nasa.gov/feed/', 'en'],
    ['Space.com', 'https://www.space.com/feeds/all', 'en'],
    ['Universe Today', 'https://www.universetoday.com/feed/', 'en'],
    ['SpaceNews', 'https://spacenews.com/feed/', 'en'] ] },
  { name: 'Santé', icon: 'cross.case.fill', color: '#EC4899', feeds: [
    ['Radio-Canada – Santé', 'https://ici.radio-canada.ca/rss/4171', 'fr'],
    ['La Presse – Santé', 'https://www.lapresse.ca/actualites/sante/rss', 'fr'],
    ['BBC – Health', 'https://feeds.bbci.co.uk/news/health/rss.xml', 'en'],
    ['NYT – Health', 'https://rss.nytimes.com/services/xml/rss/nyt/Health.xml', 'en'] ] },
  { name: 'Environnement', icon: 'leaf.fill', color: '#10B981', feeds: [
    ['Radio-Canada – Environnement', 'https://ici.radio-canada.ca/rss/92408', 'fr'],
    ['La Presse – Environnement', 'https://www.lapresse.ca/actualites/environnement/rss', 'fr'],
    ['Reporterre', 'https://reporterre.net/spip.php?page=backend', 'fr'],
    ['The Guardian – Environment', 'https://www.theguardian.com/environment/rss', 'en'] ] },
  { name: 'Sports', icon: 'sportscourt.fill', color: '#F59E0B', feeds: [
    ['La Presse – Sports', 'https://www.lapresse.ca/sports/rss', 'fr'],
    ['Radio-Canada – Sports', 'https://ici.radio-canada.ca/rss/771', 'fr'],
    ['Le Devoir – Sports', 'https://www.ledevoir.com/rss/section/sports.xml', 'fr'],
    ['TVA Sports', 'https://www.tvasports.ca/news.xml', 'fr'],
    ['DansLesCoulisses', 'https://www.danslescoulisses.com/feed/', 'fr'],
    ["L'Équipe", 'https://dwh.lequipe.fr/api/edito/rss?path=/', 'fr'],
    ['ESPN', 'https://www.espn.com/espn/rss/news', 'en'],
    ['BBC Sport', 'https://feeds.bbci.co.uk/sport/rss.xml', 'en'],
    ['Habs Eyes on the Prize', 'https://www.habseyesontheprize.com/rss/index.xml', 'en'] ] },
  { name: 'Culture', icon: 'star.fill', color: '#EC4899', feeds: [
    ['Radio-Canada – Arts', 'https://ici.radio-canada.ca/rss/4167', 'fr'],
    ['La Presse – Arts', 'https://www.lapresse.ca/arts/rss', 'fr'],
    ['Le Devoir – Culture', 'https://www.ledevoir.com/rss/section/culture.xml', 'fr'],
    ['Le Monde – Culture', 'https://www.lemonde.fr/culture/rss_full.xml', 'fr'],
    ['CBC – Arts', 'https://www.cbc.ca/webfeed/rss/rss-arts', 'en'],
    ['The Guardian – Culture', 'https://www.theguardian.com/culture/rss', 'en'],
    ['NYT – Arts', 'https://rss.nytimes.com/services/xml/rss/nyt/Arts.xml', 'en'] ] },
  { name: 'Films', icon: 'film.fill', color: '#F97316', feeds: [
    ['La Presse – Cinéma', 'https://www.lapresse.ca/cinema/rss', 'fr'],
    ['Radio-Canada – Cinéma', 'https://ici.radio-canada.ca/rss/1000229', 'fr'],
    ['Le Devoir – Cinéma', 'https://www.ledevoir.com/rss/section/culture/cinema.xml', 'fr'],
    ['AlloCiné – Cinéma', 'https://www.allocine.fr/rss/news-cine.xml', 'fr'],
    ['Écran Large', 'https://www.ecranlarge.com/rss', 'fr'],
    ['Variety – Film', 'https://variety.com/v/film/feed/', 'en'],
    ['Deadline', 'https://deadline.com/feed/', 'en'],
    ['The Hollywood Reporter', 'https://www.hollywoodreporter.com/feed/', 'en'],
    ['IndieWire', 'https://www.indiewire.com/feed/', 'en'],
    ['/Film', 'https://www.slashfilm.com/feed/', 'en'],
    ['Collider', 'https://collider.com/feed/', 'en'] ] },
  { name: 'Séries et télé', icon: 'desktopcomputer', color: '#8B5CF6', feeds: [
    ['La Presse – Télé', 'https://www.lapresse.ca/arts/television/rss', 'fr'],
    ['AlloCiné – Séries', 'https://www.allocine.fr/rss/news-series.xml', 'fr'],
    ['Le Devoir – Écrans', 'https://www.ledevoir.com/rss/section/culture/ecrans.xml', 'fr'],
    ['Numerama – Pop culture', 'https://www.numerama.com/pop-culture/feed/', 'fr'],
    ['HollywoodPQ', 'https://hollywoodpq.com/feed/', 'fr'],
    ['Variety – TV', 'https://variety.com/v/tv/feed/', 'en'],
    ['TVLine', 'https://tvline.com/feed/', 'en'] ] },
  { name: 'Musique', icon: 'music.note', color: '#EC4899', feeds: [
    ['La Presse – Musique', 'https://www.lapresse.ca/arts/musique/rss', 'fr'],
    ['Le Devoir – Musique', 'https://www.ledevoir.com/rss/section/culture/musique.xml', 'fr'],
    ['Pitchfork', 'https://pitchfork.com/feed/feed-news/rss', 'en'],
    ['Rolling Stone – Music', 'https://www.rollingstone.com/music/feed/', 'en'],
    ['Stereogum', 'https://www.stereogum.com/feed/', 'en'],
    ['Consequence', 'https://consequence.net/feed/', 'en'],
    ['NME', 'https://www.nme.com/feed', 'en'] ] },
  { name: 'Livres', icon: 'book.fill', color: '#F59E0B', feeds: [
    ['La Presse – Littérature', 'https://www.lapresse.ca/arts/litterature/rss', 'fr'],
    ['Radio-Canada – Livres', 'https://ici.radio-canada.ca/rss/1000083', 'fr'],
    ['The Guardian – Books', 'https://www.theguardian.com/books/rss', 'en'],
    ['NYT – Books', 'https://rss.nytimes.com/services/xml/rss/nyt/Books.xml', 'en'],
    ['Literary Hub', 'https://lithub.com/feed/', 'en'] ] },
  { name: 'Jeux vidéo', icon: 'gamecontroller.fill', color: '#22C55E', feeds: [
    ['Jeuxvideo.com', 'https://www.jeuxvideo.com/rss/rss.xml', 'fr'],
    ['Gamekult', 'https://www.gamekult.com/feed.xml', 'fr'],
    ['IGN', 'https://feeds.feedburner.com/ign/all', 'en'],
    ['Polygon', 'https://www.polygon.com/rss/index.xml', 'en'],
    ['Eurogamer', 'https://www.eurogamer.net/feed', 'en'],
    ['Kotaku', 'https://kotaku.com/rss', 'en'],
    ['PC Gamer', 'https://www.pcgamer.com/rss/', 'en'],
    ['Nintendo Life', 'https://www.nintendolife.com/feeds/latest', 'en'],
    ['Rock Paper Shotgun', 'https://www.rockpapershotgun.com/feed', 'en'] ] },
  { name: 'Auto', icon: 'car.fill', color: '#64748B', feeds: [
    ['La Presse – Auto', 'https://www.lapresse.ca/auto/rss', 'fr'],
    ['Roulez Électrique', 'https://roulezelectrique.com/feed/', 'fr'],
    ['AutoHebdo', 'https://www.autohebdo.fr/rss', 'fr'],
    ['Electrek', 'https://electrek.co/feed/', 'en'],
    ['Motor1', 'https://www.motor1.com/rss/news/all/', 'en'],
    ['Car and Driver', 'https://www.caranddriver.com/rss/all.xml/', 'en'] ] },
  { name: 'Cuisine', icon: 'fork.knife', color: '#F97316', feeds: [
    ['La Presse – Gourmand', 'https://www.lapresse.ca/gourmand/rss', 'fr'],
    ['Trois fois par jour', 'https://www.troisfoisparjour.com/fr/feed/', 'fr'],
    ['Bon Appétit', 'https://www.bonappetit.com/feed/rss', 'en'],
    ['Smitten Kitchen', 'https://smittenkitchen.com/feed/', 'en'] ] },
  { name: 'Voyage', icon: 'airplane', color: '#0EA5E9', feeds: [
    ['La Presse – Voyage', 'https://www.lapresse.ca/voyage/rss', 'fr'],
    ['The Guardian – Travel', 'https://www.theguardian.com/travel/rss', 'en'],
    ['NYT – Travel', 'https://rss.nytimes.com/services/xml/rss/nyt/Travel.xml', 'en'],
    ['Condé Nast Traveler', 'https://www.cntraveler.com/feed/rss', 'en'] ] },
  { name: 'Maison et art de vivre', icon: 'house.fill', color: '#14B8A6', feeds: [
    ['La Presse – Maison', 'https://www.lapresse.ca/maison/rss', 'fr'],
    ['La Presse – Société', 'https://www.lapresse.ca/societe/rss', 'fr'],
    ['Apartment Therapy', 'https://www.apartmenttherapy.com/main.rss', 'en'],
    ['Dezeen', 'https://www.dezeen.com/feed/', 'en'] ] },
  { name: 'Photo et design', icon: 'bookmark.fill', color: '#6366F1', feeds: [
    ['Phototrend', 'https://phototrend.fr/feed/', 'fr'],
    ['PetaPixel', 'https://petapixel.com/feed/', 'en'],
    ['DPReview', 'https://www.dpreview.com/feeds/news.xml', 'en'],
    ['Colossal', 'https://www.thisiscolossal.com/feed/', 'en'],
    ['Creative Bloq', 'https://www.creativebloq.com/feeds/all', 'en'] ] },
  { name: 'Humour', icon: 'megaphone.fill', color: '#F59E0B', feeds: [
    ['Le Gorafi', 'https://www.legorafi.fr/feed/', 'fr'],
    ['The Beaverton', 'https://www.thebeaverton.com/feed/', 'en'],
    ['The Onion', 'https://theonion.com/feed/', 'en'],
    ['xkcd', 'https://xkcd.com/rss.xml', 'en'] ] },
  { name: 'Balados', icon: 'headphones', color: '#A855F7', feeds: [
    ['Aujourd’hui l’histoire', 'https://feeds.feedburner.com/radio-canada/aujourdhuilhistoire', 'fr'],
    ['Ça s’explique', 'https://feeds.feedburner.com/CaSExplique', 'fr'],
    ['Les années lumière', 'https://feeds.feedburner.com/lesanneeslumiere', 'fr'],
    ['Moteur de recherche', 'https://feeds.feedburner.com/radio-canada/PiQY', 'fr'],
    ['L’Heure du Monde', 'https://feeds.acast.com/public/shows/68db9d2509b1c365e44318ca', 'fr'],
    ['Code source – Le Parisien', 'https://feeds.acast.com/public/shows/9f905938-baf3-4214-bd26-65999b4899d7', 'fr'],
    ['Transfert – Slate', 'https://feeds.audiomeans.fr/feed/f02d124c-01fa-4ddc-a6fe-9363f52c58bc.xml', 'fr'],
    ['Choses à savoir', 'https://feeds.acast.com/public/shows/66057de88268a800162cadf2', 'fr'],
    ['Front Burner – CBC', 'https://www.cbc.ca/podcasting/includes/frontburner.xml', 'en'],
    ['The Current – CBC', 'https://www.cbc.ca/podcasting/includes/current.xml', 'en'],
    ['Quirks & Quarks – CBC', 'https://www.cbc.ca/podcasting/includes/quirksaio.xml', 'en'],
    ['The Daily – NYT', 'https://feeds.simplecast.com/Sl5CSM3S', 'en'],
    ['Global News Podcast – BBC', 'https://podcasts.files.bbci.co.uk/p02nq0gn.rss', 'en'],
    ['99% Invisible', 'https://feeds.simplecast.com/BqbsxVfO', 'en'],
    ['Planet Money – NPR', 'https://feeds.npr.org/510289/podcast.xml', 'en'],
    ['Radiolab', 'https://feeds.simplecast.com/EmVW7VGp', 'en'],
  ] },
];

/** Section de fils prête à l'emploi pour une catégorie : ses trois premiers fils dans la langue donnée (sinon les premiers). */
/** Les sources d'une suggestion du catalogue : la sienne, et celle qui l'accompagne s'il y a lieu (TVA Nouvelles en continu). */
export function catalogSources([name, url, , companion]) {
  return [feedSource(name, url), ...(companion ? [feedSource(companion[0], companion[1])] : [])];
}
export function categorySection(category, lang = 'fr') {
  const own = category.feeds.filter((f) => f[2] === lang), picked = (own.length ? own : category.feeds).slice(0, 3);
  const s = newSection('feed', { title: category.name, icon: category.icon, colorHex: category.color });
  s.feed.sources = picked.flatMap(catalogSources);
  if (category.icon === 'headphones') Object.assign(s.feed, { ordering: 'newest', maxAgeHours: 168 });   // un balado paraît une fois la semaine
  return s;
}

export const LEAGUES = {
  espn: [['LNH', 'hockey/nhl'], ['NFL', 'football/nfl'], ['NBA', 'basketball/nba'], ['MLB', 'baseball/mlb'], ['MLS', 'soccer/usa.1'],
    ['WNBA', 'basketball/wnba'], ['Premier League', 'soccer/eng.1'], ['Ligue 1', 'soccer/fra.1'],
    ['Ligue des champions', 'soccer/uefa.champions']],
  // Ligues HockeyTech : nom, code de la ligue, clé publique de son flux de statistiques.
  hockeytech: [['LHJMQ', 'lhjmq', 'f322673b6bcae299'], ['LPHF', 'pwhl', '446521baf8c38984'], ['OHL', 'ohl', '2976319eb44abe94'],
    ['WHL', 'whl', '41b145a848f4bd67'], ['LAH', 'ahl', '50c2cd9b5e18e390']],
  cfl: [['LCF', 'cfl']],   // Ligue canadienne de football : le fil de son propre site
  apisports: [['Soccer', 'football'], ['Hockey', 'hockey'], ['Basketball', 'basketball'], ['Baseball', 'baseball'],
    ['Football américain', 'american-football'], ['Rugby', 'rugby'], ['Handball', 'handball'], ['Volleyball', 'volleyball']],
};

/** Longueur minimale d'un nouveau mot de passe (ceux déjà choisis restent valables). */
export const MIN_PASSWORD = 8;

/** Ce que le navigateur reçoit à la place d'une clé enregistrée (voir lib/secrets.js). */
export const SECRET_MASK = '••••••••';

/** Intervalles de mise à jour offerts, en minutes. */
export const REFRESH_CHOICES = [5, 10, 15, 30, 60, 120];

/**
 * Intervalle propre à un type de section, en minutes ; 0 = suivre l'intervalle par défaut des réglages.
 * Les pointages et les trajets changent vite : ils sont interrogés plus souvent que les nouvelles.
 */
export const KIND_REFRESH = { search: 0, wiki: 60, watch: 30, feed: 0, weather: 0, api: 0, commute: 5, transit: 5, sports: 5, releases: 120, calendar: 15, hass: 5, stocks: 15, standings: 60, mail: 5, links: 5, image: 0, notes: 0, hydro: 15, top: 10, gas: 15, media: 15, photos: 60, metrics: 5 };

export const PROVIDER_LABELS = { espn: 'ESPN', hockeytech: 'HockeyTech', cfl: 'cfl.ca', apisports: 'API-Sports' };

const GENERAL = { displayName: '', showGreeting: true, showGlance: true, appearance: 'system', accentHex: '#3B82F6',
  tintedBackdrop: true, language: 'auto', columns: 0, density: 'comfortable', textSize: 'normal', refreshMinutes: 30,
  showBadge: true,        // nombre de nouveautés dans le titre de l'onglet et sur l'icône de l'app
  dimReadArticles: true, units: 'metric',
  phoneTabs: 'bottom',    // sur un téléphone, les onglets des pages : en bas de l'écran (« bottom ») ou en haut de la page (« top »)
  swipePages: true,       // au doigt, glisser de côté pour changer de page
  singleKeys: true,       // raccourcis à une seule touche (R, E, M…) ; on les désactive quand ils gênent la saisie vocale
  unreadFirst: true,      // les articles nouveaux, puis non lus, passent devant ceux déjà lus
  dedupeArticles: true,   // une même nouvelle n'apparaît qu'une fois par page
  readerEmail: '',        // adresse de la liseuse (Kindle : …@kindle.com) où partent les livres EPUB
  translateKeep: [],      // langues qu'on laisse telles quelles (codes : en, es…)
  translateReader: false, // le texte d'un article d'une autre langue est traduit dès son ouverture dans le lecteur (payant)
  translateTitles: false, // titres et résumés des articles d'une autre langue traduits dans celle du profil (payant)
  groupTopics: true,      // les articles de sources différentes sur le même sujet sont réunis sous un seul
  offlineCopy: true,      // une copie des dernières données reste sur l'appareil, pour quand le serveur ne répond pas
  keepHistory: true,      // les articles ouverts sont retenus dans l'historique de lecture
  readerDefault: false,   // un clic sur un article l'ouvre dans le lecteur intégré plutôt que dans un nouvel onglet
  muteKeywords: '', highlightKeywords: '',   // filtres appliqués à tous les fils
  rules: [],              // règles automatiques des articles qui arrivent : garder, marquer comme lu, notifier (voir lib/rules.js)
  webSearch: true,        // la fenêtre de recherche cherche aussi sur le web (touche Entrée, raccourcis « !yt »)
  searchEngine: 'duckduckgo', searchURL: '',   // moteur de recherche web ; « custom » : une adresse à soi (SearXNG…)
  bangs: [],              // raccourcis de recherche à soi : [{ id, bang, name, url }] (voir webSearch)
  displaySeconds: 30,     // mode affichage : durée de chaque page (0 = ne pas changer de page)
  glance: ['weather', 'commute', 'event', 'game', 'peak', 'outage', 'service', 'task'],   // ce que montre le coup d'œil
  notifyAlerts: true, notifyGameStart: true, notifyGameEnd: false,   // ce qui déclenche une notification
  notifyGoals: '',         // buts : aucun, ceux de mes équipes (« mine »), ou tous ceux de leurs matchs (« all »)
  notifyKeywords: false,   // notification quand un article contient un mot-clé suivi (highlightKeywords)
  quietHours: false, quietStart: '22:00', quietEnd: '07:00', quietAllowAlerts: true,   // heures calmes : aucune notification, sauf les alertes météo si on le veut
  morningBrief: false, morningTime: '07:00',   // résumé du matin envoyé en notification
  onboarded: true };   // faux pour un profil tout neuf : il est accueilli par quelques questions à sa première visite
/** Tailles de texte offertes : multiplicateur de toutes les tailles de l'interface. */
export const TEXT_SIZES = { small: 0.92, normal: 1, large: 1.12, larger: 1.25 };
const FEED = { sources: [], layout: 'list', ordering: 'balanced', showImages: true, showSummary: false, showSource: true,
  showTime: true, maxAgeHours: 48, includeKeywords: '', excludeKeywords: '', highlightKeywords: '',
  notify: false,     // notification à chaque nouvel article (sur les appareils abonnés)
  youtube: false,    // section YouTube : les sources sont des chaînes
  playInline: true,  // un clic sur une vidéo YouTube l'ouvre dans Lookout plutôt que sur youtube.com
  youtubeSync: false, youtubeSyncedAt: 0 };   // chaînes tenues à jour d'après les abonnements du compte Google relié
/** Ce que le coup d'œil peut montrer, dans l'ordre : [code, nom]. */
export const GLANCE_ITEMS = [['weather', 'Météo'], ['commute', 'Premier trajet'], ['event', 'Prochain rendez-vous'], ['game', 'Match d’une équipe suivie'], ['peak', 'Événement de pointe'], ['outage', 'Panne de courant'], ['service', 'Service qui ne répond pas'], ['task', 'Échéances du jour']];
/** Sortes de notifications : [code, nom]. Chaque appareil peut refuser celles qu'il ne veut pas. */
export const NOTICE_KINDS = [['alert', 'Alertes météo'], ['rain', 'Pluie ou neige qui approche'], ['event', 'Rendez-vous'], ['task', 'Échéances des listes'], ['commute', 'Trajets'], ['hydro', 'Pannes et événements de pointe'], ['service', 'Services surveillés'], ['measure', 'Mesures'],
  ['match', 'Début et fin des matchs'], ['goal', 'Buts'], ['top', 'Grandes nouvelles'], ['article', 'Nouveaux articles'], ['keyword', 'Mots-clés suivis'], ['show', 'Épisodes des séries suivies'], ['gas', 'Prix de l’essence'], ['page', 'Pages qui changent'], ['brief', 'Résumé du matin'], ['podcast', 'Épisodes de balado prêts']];
/** Quand une carte s'affiche : toujours, seulement quand elle a quelque chose à dire, ou certains jours à certaines heures. */
const WHEN = { mode: 'always', start: '06:00', end: '09:30', days: [1, 2, 3, 4, 5] };
/** Types de section qui savent dire s'ils ont quelque chose à signaler. */
export const TELLING_KINDS = new Set(['weather', 'commute', 'sports', 'calendar', 'hass', 'hydro', 'links', 'mail', 'notes', 'metrics', 'media', 'photos', 'top', 'gas', 'watch']);
const WEATHER = { locationName: 'Montréal, Québec', latitude: 45.5019, longitude: -73.5674, showDetails: true,
  showHourly: true, hourlyCount: 12, showDaily: true, dailyCount: 7, showAlerts: true,
  showAmounts: true, showAir: true, showRadar: true, showSoon: true, notifyRain: false,   // quantités de neige et de pluie, qualité de l'air, bouton du radar
  places: [],         // autres lieux, dans la même carte : [{ id, name, latitude, longitude }]
  alertPlaces: true,  // leurs alertes font aussi une notification
  observed: true,     // au Canada, les conditions mesurées à la station la plus proche
  showBulletin: true, showYesterday: true, showCurve: true };   // bulletin d'Environnement Canada, écart avec hier, courbe des heures
const COMMUTE = { routes: [], provider: 'osrm', showAlternates: true, tomtomKey: '', hassURL: '', hassToken: '',
  showRoads: true,   // état des routes, fermetures et chantiers sur le trajet (Québec 511)
  // Notification quand un trajet est plus long que d'habitude d'au moins `alertExtra` minutes, ces jours-là (0 = dimanche), entre ces heures.
  alertOn: false, alertStart: '06:30', alertEnd: '09:00', alertDays: [1, 2, 3, 4, 5], alertExtra: 10 };
const SPORTS = { leagues: [], showYesterday: true, showUpcoming: true, showLogos: true, apiSportsKey: '',
  showStandings: true, liveRefresh: true,
  tv: 'CA',            // chaînes de télé montrées : celles du Canada, des États-Unis, ou aucune
  showGoals: true };   // qui a marqué, sous le match
const API = { url: '', headers: '', itemsPath: '', titlePath: 'title', subtitlePath: '', linkPath: 'url', datePath: '', imagePath: '' };

// Paramètres ajoutés aux liens pour mesurer d'où vient le lecteur : ils ne changent pas la page.
const TRACKING = /^(utm_\w+|at_(medium|campaign|custom\d?|link_\w+|format|ptr_\w+|bbc_team)|fbclid|gclid|dclid|msclkid|igshid|yclid|mc_[ce]id|_hs(enc|mi)|xtor|cmp(id)?|ns_\w+|ito|smid|guccounter|guce_\w+|spm|wt_mc|ref_(src|url)|traffic_source|partner|rss)$/i;
/**
 * Adresse d'un article sous une forme qui permet de le reconnaître d'un fil à l'autre : sans « www », sans paramètres de
 * suivi, sans ancre. Les autres paramètres comptent (« article.php?id=12 »). Null si l'adresse est invalide.
 */
const addresses = new Map();   // adresse -> sa forme simple : les mêmes reviennent à chaque dessin des cartes (tri des doublons)
export function articleAddress(link) {
  const known = addresses.get(link);
  if (known !== undefined) return known;
  const address = simpleAddress(link);
  if (addresses.size >= 5000) addresses.clear();
  addresses.set(link, address);
  return address;
}
function simpleAddress(link) {
  const video = youtubeVideoID(link);
  if (video) return `youtube:${video}`;
  let u;
  try { u = new URL(link); } catch { return null; }
  const kept = [...u.searchParams].filter(([key, value]) => !TRACKING.test(key) && !(/^(source|src|ref|from|feed)$/i.test(key) && /rss|feed|flux/i.test(value)))
    .map(([key, value]) => `${key}=${value}`).sort();
  return `${u.hostname.replace(/^(www|m|amp)\./, '')}${u.pathname.replace(/\/+$/, '')}${kept.length ? `?${kept.join('&')}` : ''}`;
}

/** Ce qui identifie une même nouvelle d'une section à l'autre : son adresse (sans paramètres de suivi), et son titre. */
export function articleKeys(article) {
  const keys = [], title = String(article.title ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const address = article.link && articleAddress(article.link);
  if (address) keys.push(`u:${address}`);
  if (title.length >= 25) keys.push(`t:${title}`);   // un titre court (« Météo », « En direct ») n'identifie rien
  return keys;
}

// --- Comparer des textes ---
/** Texte ramené à l'essentiel pour être comparé : sans accents ni majuscules, apostrophes et espaces uniformes, ligatures défaites. */
export function fold(text) {
  return String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[\u2018\u2019\u02bc\u2032\u00b4`]/g, "'").replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[\u00a0\u202f\u2009]/g, ' ');
}
/** Mots d'un texte, entourés d'espaces : « L’IA à Trois-Rivières » -> « l ia a trois rivieres ». */
const wordsOf = (text) => ` ${fold(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
/** Recherche libre : vrai pour un texte qui contient tous les mots tapés. Null si rien n'est tapé. */
export function searcher(query) {
  const words = fold(query).split(/\s+/).filter(Boolean), folded = (hay) => words.every((w) => hay.includes(w));
  return words.length ? Object.assign((text) => folded(fold(text)), { folded }) : null;   // `folded` : texte déjà ramené à l'essentiel
}

/** Mots-clés d'un réglage : séparés par des virgules. */
export const keywords = (s) => (Array.isArray(s) ? s : String(s ?? '').split(',')).map((k) => String(k).trim()).filter(Boolean);
const finders = new Map();          // réglage -> recherche déjà préparée
const folded = new WeakMap();       // article -> son texte, sous ses deux formes
function textsOf(article) {
  let texts = folded.get(article);
  if (!texts) {
    // Un article traduit se cherche aussi avec ses mots d'origine : les mots-clés restent valables.
    const text = `${article.title ?? ''} ${article.summary ?? ''}${article.original ? ` ${article.original.title} ${article.original.summary}` : ''}`;
    folded.set(article, texts = { plain: fold(text), words: wordsOf(text) });
  }
  return texts;
}
/**
 * Recherche de mots-clés dans un article. Un mot de trois lettres ou moins doit être entier (« IA » n'est pas dans
 * « social »), au pluriel près ; un plus long compte dès le début d'un mot (« tarif » : tarifs, tarifaire) ; entre
 * guillemets, seulement tel quel. Renvoie une fonction (article) -> premier mot-clé trouvé ou null, ou null s'il n'y en a aucun.
 */
export function keywordFinder(...settings) {
  const list = settings.flatMap(keywords), key = list.join('\n');
  if (!list.length) return null;
  if (!finders.has(key)) {
    if (finders.size > 200) finders.clear();
    const tests = list.map((keyword) => {
      const quoted = /^["«“]\s*(.+?)\s*["»”]$/.exec(keyword), bare = quoted ? quoted[1] : keyword, plain = fold(bare), words = wordsOf(bare).trim();
      // Un symbole qui compte (« C++ », « R&D ») ou une écriture sans espaces entre les mots : cherché tel quel.
      if (!words || /[^\p{L}\p{N}\s'\-\u2010-\u2015]/u.test(plain) || /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(plain)) return [bare, (texts) => texts.plain.includes(plain)];
      if (quoted) return [bare, (texts) => texts.words.includes(` ${words} `)];
      if (words.replace(/ /g, '').length <= 3) return [bare, (texts) => ['', 's', 'x'].some((end) => texts.words.includes(` ${words}${end} `))];
      return [bare, (texts) => texts.words.includes(` ${words}`)];
    });
    finders.set(key, (article) => { const texts = textsOf(article); return tests.find(([, test]) => test(texts))?.[0] ?? null; });
  }
  return finders.get(key);
}

/**
 * Filtre des articles d'une section : âge maximal, mots obligatoires, mots exclus (ceux de la section et ceux
 * des réglages généraux). Sert à l'affichage comme aux notifications, pour qu'on ne soit jamais averti d'un
 * article que la carte n'afficherait pas.
 */
export function articleFilter(options, general = {}, now = Date.now()) {
  const include = keywordFinder(options.includeKeywords), exclude = keywordFinder(options.excludeKeywords, general.muteKeywords);
  const cutoff = options.maxAgeHours > 0 ? now - options.maxAgeHours * 3600e3 : null;
  return (a) => !(cutoff && a.date && a.date < cutoff) && (!include || include(a) !== null) && !(exclude && exclude(a) !== null);
}

// --- Adresses ---
const LOCAL_HOST = /^(localhost|[^.]+|.+\.(local|lan|home|internal|localdomain|home\.arpa)|127\.[\d.]+|10\.[\d.]+|192\.168\.[\d.]+|169\.254\.[\d.]+|172\.(1[6-9]|2\d|3[01])\.[\d.]+|\[.+\])$/i;
/**
 * Adresse telle qu'on la tape, complétée : « ledevoir.com » -> « https://ledevoir.com », « 192.168.1.5:8123 » ->
 * « http://192.168.1.5:8123 ». « feed: » et « webcal: » désignent un fichier servi en HTTPS.
 */
export function completeURL(text) {
  let typed = String(text ?? '').trim();
  typed = typed.replace(/^(?:feed|rss|webcals?):(?:\/\/)?(?=https?:\/\/)/i, '').replace(/^(?:feed|rss|webcals?):\/\//i, 'https://');
  if (!typed || /^[a-z][a-z0-9+.-]*:\/\//i.test(typed)) return typed;
  const parts = /^(\[[0-9a-f:.]+\]|[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)*)(?::(\d{1,5}))?(?:[/?#].*)?$/iu.exec(typed);
  if (!parts || !(/[.:]/.test(parts[1]) || parts[2] || /^localhost$/i.test(parts[1]))) return typed;
  const secure = parts[2] ? ['443', '8443'].includes(parts[2]) : !LOCAL_HOST.test(parts[1]);
  return `${secure ? 'https' : 'http'}://${typed}`;
}

/**
 * Filtre, trie et limite les articles selon les réglages d'affichage de la section.
 * `rank` (facultatif) donne le rang d'un article : 0 = nouveau, 1 = non lu, 2 = déjà lu. Les rangs sont servis l'un
 * après l'autre : tant qu'il reste des nouveaux ou des non lus, ils passent devant les articles lus, même plus récents.
 * `coverage` (facultatif) donne le nombre de médias qui parlent de la même chose : les plus couverts d'abord.
 */
export function present(articles, options, sourceOrder, limit, general = {}, skip = null, rank = null, coverage = null) {
  if (rank) {
    const tiers = [[], [], []];
    for (const a of articles) tiers[rank(a)].push(a);
    const out = [];
    // Les doublons de titre sont écartés d'un rang à l'autre aussi.
    const titles = new Set(), fresh = (a) => { const key = a.title.toLowerCase(); return titles.has(key) ? false : (titles.add(key), true); };
    for (const tier of tiers) {
      if (out.length >= limit) break;
      out.push(...present(tier.filter((a) => !titles.has(a.title.toLowerCase())), options, sourceOrder, limit - out.length, general, skip, null, coverage).filter(fresh));
    }
    return out;
  }
  const keep = articleFilter(options, general), seen = new Set();
  const sorted = articles.filter((a) => {
    if (!keep(a) || skip?.(a)) return false;
    const key = a.title.toLowerCase();
    return seen.has(key) ? false : (seen.add(key), true);
  }).sort((a, b) => (b.date ?? 0) - (a.date ?? 0));
  if (coverage) sorted.sort((a, b) => coverage(b) - coverage(a));   // (le tri garde l'ordre des dates à égalité)
  if (options.ordering !== 'balanced') return sorted.slice(0, limit);

  // Alterne entre les sources pour qu'un fil très actif ne monopolise pas la section.
  const queues = new Map();
  for (const a of sorted) queues.set(a.source, [...(queues.get(a.source) ?? []), a]);
  const order = [...sourceOrder.filter((n) => queues.has(n)), ...[...queues.keys()].filter((n) => !sourceOrder.includes(n)).sort()];
  const out = [];
  while (out.length < limit) {
    let added = false;
    for (const name of order) {
      const queue = queues.get(name);
      if (out.length < limit && queue.length) { out.push(queue.shift()); added = true; }
    }
    if (!added) break;
  }
  return out;
}

// --- Une nouvelle, une section ---
// Quand plusieurs sections reçoivent la même nouvelle, même sur des pages différentes, une seule l'affiche : celle où elle est le
// plus chez elle. La rubrique d'un article se lit dans son adresse (lapresse.ca/sports/hockey/…, ledevoir.com/politique/…) ; une
// section la reconnaît par les mots de son titre, et le fil qui a donné l'article par son nom (« La Presse – Sports »).
/** Rubriques qui se disent de plusieurs façons, d'une langue ou d'un média à l'autre. */
const THEME_FAMILIES = [['international', 'monde', 'world'], ['economie', 'economy', 'business', 'affaires', 'finance', 'finances', 'argent', 'money'],
  ['sante', 'health'], ['culture', 'arts'], ['techno', 'technologie', 'technology', 'tech', 'numerique', 'digital'], ['politique', 'politics'],
  ['environnement', 'environment', 'climat', 'climate'], ['opinion', 'opinions', 'idees', 'editorial', 'editoriaux', 'chroniques', 'debats'],
  ['musique', 'music'], ['securite', 'security']];
const FAMILY = new Map(THEME_FAMILIES.flatMap((family, i) => family.map((w) => [w, i])));
/** Des mots qui nomment le contenant, pas le sujet : Radio-Canada met « nouvelle » dans toutes ses adresses. */
const GENERIC = new Set(['nouvelle', 'nouvelles', 'actualite', 'actualites', 'actu', 'actus', 'news', 'article', 'articles', 'story', 'stories', 'info', 'infos']);
/** Les rubriques qu'un nom de fil sans tiret peut dire (« TVA Sports », « BBC World »). */
const USUAL = new Set([...FAMILY.keys(), 'sport', 'sports', 'hockey', 'football', 'soccer', 'baseball', 'tennis', 'golf', 'science', 'sciences', 'cinema', 'auto', 'voyage', 'voyages', 'travel']);
/** Les mots d'un titre ou d'un nom qui peuvent dire une rubrique : quatre lettres au moins, sans accents ni majuscules. */
const themeWords = (text) => fold(text).split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !/^\d+$/.test(w));
/**
 * La rubrique que dit le nom d'un fil. « La Presse – Sports » : ce qui suit le tiret. Sans tiret, seulement une rubrique
 * courante, et jamais dans un nom de média qui commence par un article : « Radio-Canada » ne dit pas *Canada*, ni « Le Monde »
 * *Monde*.
 */
function feedThemes(name) {
  const parts = String(name ?? '').split(/\s+[–—|-]\s+|\s*:\s+/);
  if (parts.length > 1) return themeWords(parts.slice(1).join(' '));
  return /^(le |la |les |l['’]|the )/i.test(parts[0]) ? [] : themeWords(parts[0]).filter((w) => USUAL.has(w));
}
/**
 * Deux mots (de quatre lettres au moins) disent-ils la même rubrique ? Le même ; l'un commence l'autre (sport, sports ; tech,
 * techno, technologie) ; ou la même famille (monde, international ; politique, politics).
 */
export function sameTheme(a, b) {
  if (a === b || a.startsWith(b) || b.startsWith(a)) return true;
  const family = FAMILY.get(a);
  return family !== undefined && family === FAMILY.get(b);
}
/**
 * Les mots de l'adresse d'un article qui disent sa rubrique, du plus général au plus précis : [[mot, profondeur]]. Le dernier
 * segment (le titre en adresse, ou un numéro) et ceux qui contiennent des chiffres (dates, numéros) ne disent rien.
 */
const paths = new Map();   // adresse -> ses mots : les mêmes reviennent à chaque dessin des cartes
export function pathThemes(link) {
  if (!link) return [];
  const known = paths.get(link);
  if (known) return known;
  const out = [];
  try {
    new URL(link).pathname.split('/').filter(Boolean).slice(0, -1).forEach((segment, depth) => {
      let plain = segment;
      try { plain = decodeURIComponent(segment); } catch { /* telle quelle */ }
      if (/\d/.test(plain) || plain.length > 30) return;
      for (const w of themeWords(plain)) out.push([w, depth]);
    });
  } catch { /* adresse invalide : aucun mot */ }
  if (paths.size >= 5000) paths.clear();
  paths.set(link, out);
  return out;
}
/**
 * À quel point une nouvelle est chez elle dans une section : 0 si rien ne le dit ; 2 si le fil qui l'a donnée porte le nom de la
 * section (« La Presse – Sports », ou « TVA Sports », dans *Sports*) ; 3 et plus si la rubrique de son adresse est celle de la
 * section, d'autant plus qu'elle est précise (lapresse.ca/actualites/politique/… : *Politique* l'emporte sur *Actualités*).
 */
export function sectionFit(section, article) {
  const theme = themeWords(section.title).filter((w) => !GENERIC.has(w));
  if (!theme.length) return 0;
  const fits = (w) => theme.some((x) => sameTheme(x, w));
  let depth = -1;
  for (const [w, d] of pathThemes(article.link)) if (d > depth && fits(w)) depth = d;
  if (depth >= 0) return 3 + depth;
  return feedThemes(article.source).some(fits) ? 2 : 0;
}
/**
 * Une nouvelle, une section. Quand plusieurs sections reçoivent la même nouvelle, même sur d'autres pages, une seule l'affiche :
 * celle où elle est le plus chez elle (sectionFit), à égalité la première dans l'ordre des pages. Une section pleine (son nombre
 * d'articles) la laisse à la suivante dans cet ordre ; si aucune n'a de place, elle reste en réserve dans la première.
 * `sections` : les sections d'articles, dans l'ordre des pages ; `articlesOf(s)` : ses articles (ceux qui passent ses filtres) ;
 * `shownOf(s, skip)` : ceux qu'elle affiche quand `skip` écarte les autres ; `keysOf(a, s)` : ce qui identifie la nouvelle.
 * Renvoie `homeOf(article)` : l'identifiant de la section où sa nouvelle est chez elle, ou null pour un article qu'on ne peut pas reconnaître.
 */
export function placeStories(sections, { articlesOf, shownOf, keysOf, fit = sectionFit }) {
  // Les articles d'une même nouvelle, d'une section à l'autre, sont réunis par leurs clés (adresse, titre, sujet).
  const parent = [], byKey = new Map(), items = [];
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (const s of sections) {
    for (const a of articlesOf(s)) {
      const keys = keysOf(a, s);
      if (!keys.length) continue;
      const i = parent.length;
      parent.push(i);
      for (const k of keys) {
        const j = byKey.get(k);
        if (j === undefined) byKey.set(k, i); else { const x = find(j), y = find(i); if (x !== y) parent[y] = x; }
      }
      items.push({ s, a, i });
    }
  }
  // Pour chaque nouvelle, ses sections candidates, la plus logique d'abord.
  const order = new Map(sections.map((s, i) => [s.id, i])), index = new Map(), fits = new Map();   // index : article -> nouvelle ; fits : nouvelle -> Map(section -> fit)
  for (const { s, a, i } of items) {
    const n = find(i), f = fit(s, a);
    index.set(a, n);
    if (!fits.has(n)) fits.set(n, new Map());
    const own = fits.get(n);
    if (!own.has(s.id) || own.get(s.id) < f) own.set(s.id, f);
  }
  const prefs = new Map([...fits].map(([n, own]) => [n, [...own].sort(([a, x], [b, y]) => y - x || order.get(a) - order.get(b)).map(([id]) => id)]));
  // Chaque nouvelle se présente à sa section préférée. Une section n'affiche que ce qui tient : les nouvelles qu'elle refuse se
  // présentent à la suivante, jusqu'à ce que plus aucune ne soit refusée.
  const at = new Map(), proposing = new Map(sections.map((s) => [s.id, new Set()]));
  const propose = (n, k) => { at.set(n, k); const id = prefs.get(n)[k]; if (id !== undefined) proposing.get(id).add(n); };
  for (const n of prefs.keys()) propose(n, 0);
  for (let round = 0, moved = true; moved && round < 100; round++) {
    moved = false;
    for (const s of sections) {
      const mine = proposing.get(s.id);
      if (!mine.size) continue;
      const kept = new Set();
      for (const a of shownOf(s, (a) => { const n = index.get(a); return n !== undefined && !mine.has(n); })) kept.add(index.get(a));
      for (const n of [...mine]) if (!kept.has(n)) { mine.delete(n); propose(n, at.get(n) + 1); moved = true; }
    }
  }
  return (a) => { const n = index.get(a); if (n === undefined) return null; const list = prefs.get(n); return list[at.get(n)] ?? list[0]; };
}

// --- Sujets regroupés : plusieurs sources, un même événement ---
// Mots trop courants pour dire de quoi parle un titre (sans accents, comparés après normalisation).
const STOPWORDS = new Set(('avec pour dans plus sans sous vers chez entre apres avant selon contre cette leur leurs nous vous elle elles sont etre avoir fait faire tout tous toute toutes '
  + 'mais comme aussi encore deja tres bien alors donc dont quand pourquoi comment quel quelle quels quelles votre notre deux trois nouveau nouvelle nouvelles nouveaux premier premiere '
  + 'face annee annees jour jours depuis pendant veut peut doit vont sera serait etait ete voici voila moins autre autres meme '
  + 'the with from that this have will what when where after before about over into than they their were been more says said your here just could would should first year years '
  + 'most some there which while being does make made new news video photos live update '
  // Ce qui se dit de n'importe quel disque, film, jeu ou rabais ; les mois (une date n'est pas un sujet).
  + 'tour tours tournee announce announces announced launch launches reveals revealed trailer teaser season seasons saison saisons episode episodes review reviews critique best '
  + 'deal deals sale sales promo code codes coupon coupons north american americain americaine americains '
  + 'janvier fevrier mars avril juin juillet aout septembre octobre novembre decembre january february march april june july august september october november december').split(' '));
// Mots de l'actualité qui se disent autrement en français et en anglais : chaque groupe devient un seul mot (le premier), pour qu'un
// même événement rapporté dans les deux langues forme un seul sujet. Les noms propres (Carney, Montréal, Gaza) s'écrivent déjà pareil.
// Un mot ambigu (« but », « feu vert », « peine ») n'y figure pas.
const BILINGUAL = ('fire incendie incendies blaze;forest foret forets;wildfire wildfires;shooting shootings fusillade fusillades;murder murders meurtre meurtres homicide homicides;'
  + 'death deaths dead died dies mort morte morts mortes deces decede decedee meurt;killed kill killing kills tue tuee tues tuees;injured injuries wounded blesse blessee blesses blessees blessure blessures;'
  + 'stab stabbed stabbing poignarde poignardee poignardes;arrest arrested arrests arrestation arrestations arrete arretee arretes;charged accuse accusee accuses accusees;trial trials proces;'
  + 'judge judges juge juges;court courts tribunal tribunaux cour;guilty coupable coupables;sentenced condamne condamnee condamnes;police policier policiers policiere policieres;'
  + 'investigation investigations inquiry probe enquete enquetes;victim victims victime victimes;missing disparu disparue disparus disparues disparition;'
  + 'accident accidents collision collisions crash crashes;plane planes aircraft airplane avion avions;storm storms snowstorm tempete tempetes;snow snowfall neige;rain rainfall pluie pluies;'
  + 'flood floods flooding inondation inondations;weather meteo;cold froid;heat heatwave chaleur canicule;outage outages panne pannes;electricity electricite;'
  + 'government governments gouvernement gouvernements;minister ministers ministre ministres;party parti partis;tax taxes taxe impot impots;tariff tariffs tarif tarifs;'
  + 'trade commerce commercial commerciale commerciaux echange echanges traded;agreement agreements accord accords entente ententes;strike strikes striking greve greves;union unions syndicat syndicats;'
  + 'workers worker employees travailleur travailleurs travailleuse travailleuses employe employes;jobs job emploi emplois;layoffs layoff licenciement licenciements;'
  + 'company companies entreprise entreprises compagnie compagnies;price prices prix;housing logement logements;rent rents loyer loyers;school schools ecole ecoles;'
  + 'teacher teachers enseignant enseignants enseignante enseignantes professeur professeurs;student students etudiant etudiants etudiante etudiantes eleve eleves;university universities universite universites;'
  + 'hospital hospitals hopital hopitaux;health sante;doctor doctors medecin medecins;nurse nurses infirmiere infirmieres infirmier infirmiers;emergency emergencies urgence urgences;'
  + 'child children kids enfant enfants;woman women femme femmes;man men homme hommes;girl girls fille filles;boy boys garcon garcons;family families famille familles;'
  + 'mother mothers mere meres;father fathers pere peres;dog dogs chien chiens;bridge bridges pont ponts;road roads highway highways route routes autoroute autoroutes;city cities ville villes;'
  + 'mayor mayors maire mairesse;council conseil;war wars guerre guerres;peace paix;attack attacks attaque attaques attentat attentats;army military armee militaire militaires;'
  + 'soldier soldiers soldat soldats;border borders frontiere frontieres;refugee refugees refugie refugies;asylum asile;leader leaders chef chefs;'
  + 'resign resigns resigned resignation demission demissionne demissionnaire;retire retires retirement retraite;win wins won victory victoire victoires gagne remporte;'
  + 'loss loses lost defeat defaite defaites perd;game games match matchs;goals buts;team teams equipe equipes;coach coaches entraineur entraineurs;player players joueur joueurs;'
  + 'playoff playoffs eliminatoire eliminatoires;championship championnat championnats;cup cups coupe coupes;final finals finale finales;olympic olympics olympique olympiques;'
  + 'world monde mondial mondiale mondiaux;film films movie movies;show shows spectacle spectacles;fraud fraude fraudes;drug drugs drogue drogues;law laws loi lois;rights right droit droits;'
  + 'climate climat;energy energie;oil petrole;gas gaz;bank banks banque banques;rate rates taux;interest interet interets;economy economie;market markets marche marches;'
  + 'car cars vehicle vehicles voiture voitures vehicule vehicules;bus buses autobus;subway metro;truck trucks camion camions;store stores magasin magasins;christmas noel;'
  + 'church churches eglise eglises;pope pape;king roi;queen reine;anniversary anniversaire commemoration;tragedy tragedie tragedies;tribute tributes hommage hommages;'
  + 'earthquake seisme seismes;evacuate evacuated evacuation evacuations evacues;closure closed closes fermeture ferme fermee;report reports rapport rapports;study studies etude etudes;'
  + 'poll polls sondage sondages;alert alerts warning warnings alerte alertes avertissement;cuts compression compressions;billion billions milliard milliards;week weeks semaine semaines;'
  + 'month months mois;night nights nuit nuits;water eau eaux;building buildings immeuble immeubles batiment batiments edifice;apartment apartments appartement appartements;'
  + 'homeless homelessness itinerant itinerants itinerance;food nourriture alimentaire aliment aliments;farmer farmers agriculteur agriculteurs;daycare garderie garderies;seniors aines;'
  + 'language languages langue langues;french francais francaise;english anglais anglaise;quebec quebecois quebecoise quebecer quebecers;montreal montrealais montrealaise montrealer montrealers;'
  + 'russia russie russe russes russian russians;ukraine ukrainien ukrainienne ukrainiens ukrainian ukrainians;israel israelien israelienne israeliens israeli israelis;'
  + 'palestinian palestinians palestinien palestinienne palestiniens;china chine chinois chinoise chinese;mexico mexique mexicain mexicaine mexican;europe europeen europeenne european;'
  + 'britain british britannique;germany allemagne allemand allemande german;japan japon japonais japonaise japanese;syria syrie syrien syrienne syrian;iran iranien iranienne iranian;'
  + 'india inde indian;indigenous autochtone autochtones;haiti haitien haitienne haitian;state states etat etats;united unis;'
  + 'senate senator senators senat senateur senateurs senatrice;democrat democrats democratic democrate democrates democratique;republican republicans republicain republicains republicaine;'
  + 'conservative conservatives conservateur conservateurs conservatrice;parliament parlement;commons communes;candidate candidates candidat candidats candidate candidates;'
  + 'campaign campaigns campagne campagnes;debate debates debat debats;steel acier;aluminum aluminium;lumber bois;dairy laitier laitiere laitiers;deficit deficits;'
  + 'immigrant immigrants immigration;migrant migrants;protest protests protesters manifestation manifestations manifestant manifestants;'
  + 'ceasefire cessez truce treve;hostage hostages otage otages;airstrike airstrikes frappe frappes;'
  + 'measles rougeole;flu grippe;vaccine vaccines vaccin vaccins vaccination;cancer cancers;'
  + 'contract contracts contrat contrats;negotiation negotiations negociation negociations;wage wages salaire salaires;pension pensions;'
  + 'cyberattack cyberattaque cyberattaques hack hacked piratage;data donnees;phone phones telephone telephones cellulaire cellulaires;'
  + 'airport airports aeroport aeroports;flight flights;passenger passengers passager passagers;port ports;ship ships navire navires bateau bateaux;'
  + 'orca orcas orque orques;whale whales baleine baleines;wolf wolves loup loups;deer cerf cerfs chevreuil chevreuils').split(';');
const singular = (w) => (w.length > 4 ? w.replace(/(es|s|x)$/, '') : w);
// Les mots listés seulement : leurs radicaux (« plan » de « planes », « mer » de « meres ») sont souvent d'autres mots courants,
// et ne servent qu'à un mot qui a lui-même perdu une marque de pluriel.
const GROUPS = BILINGUAL.filter((group) => group.includes(' ')).map((group) => group.split(' '));
const LEXICON = new Map(GROUPS.flatMap((words) => words.map((w) => [w, words[0]])));
const STEMS = new Map(GROUPS.flatMap((words) => words.filter((w) => singular(w) !== w).map((w) => [singular(w), words[0]])));
/** Le mot commun d'un mot du lexique, au pluriel comme au singulier (« fires » → « fire » ; « avions » → « avion »). */
const lexicon = (w) => LEXICON.get(w) ?? (w.length > 4 && w.endsWith('s') ? LEXICON.get(w.slice(0, -1)) : undefined) ?? (singular(w) !== w ? STEMS.get(singular(w)) : undefined);

/**
 * Mots significatifs d'un titre : sans accents ni ponctuation, sans mots courants ni années, pluriels ramenés au singulier, et les
 * mots courants de l'actualité ramenés à un seul pour le français et l'anglais (voir BILINGUAL).
 */
export function topicWords(title) {
  const text = fold(title);
  const words = text.split(/[^a-z0-9]+/);
  // Un pointage (« 6-0 ») distingue un match d'un autre : il compte comme un mot.
  const out = new Set(text.match(/\b\d{1,3}-\d{1,3}\b/g) ?? []);
  for (const w of words) {
    const known = lexicon(w);
    if (known) { out.add(known); continue; }
    if (w.length < 4 && !/^\d{2,}$/.test(w)) continue;
    if (STOPWORDS.has(w) || /^(19|20)\d\d$/.test(w)) continue;
    out.add(singular(w));
  }
  return out;
}
const TOPIC_MS = 48 * 3600e3;
/** La première phrase d'un résumé (200 caractères au plus) : ce que l'article dit d'abord. */
const leadOf = (summary) => { const text = String(summary ?? '').slice(0, 400); return (/^.{30,200}?[.!?…](?=\s|$)/.exec(text)?.[0] ?? text.slice(0, 200)); };
const sharedWords = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n; };
/** Les mots qui disent de quoi parle un sujet : ceux d'au moins la moitié de ses titres. */
function coreOf(members) {
  if (members.length === 1) return members[0].words;
  const counts = new Map(), need = Math.max(2, Math.ceil(members.length / 2));
  for (const { words } of members) for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  return new Set([...counts].filter(([, n]) => n >= need).map(([w]) => w));
}
/** Deux sujets de la même période ? */
const sameDays = (a, b) => a.first - b.last < TOPIC_MS && b.first - a.last < TOPIC_MS && Math.max(a.last, b.last) - Math.min(a.first, b.first) < TOPIC_MS * 1.5;
/**
 * Regroupe les articles qui parlent du même événement d'après leurs titres. Prudent par construction : il faut au
 * moins trois mots significatifs en commun et une forte ressemblance, à moins de deux jours d'écart. Deux titres dans
 * des langues différentes ne se rejoignent donc pas. Les sujets qui ont les mêmes mots au cœur sont ensuite réunis, et les
 * articles seuls qui les ont aussi s'y ajoutent. Renvoie Map(id d'article -> numéro de sujet) pour les seuls
 * sujets couverts par au moins deux articles d'adresses différentes.
 */
export function topicClusters(articles) {
  const seeds = [], byWord = new Map(), byMore = new Map(), assigned = new Map();
  const sorted = [...articles].sort((a, b) => (b.date ?? 0) - (a.date ?? 0));
  const add = (index, words, i) => { for (const w of words) { if (!index.has(w)) index.set(w, []); index.get(w).push(i); } };
  for (const article of sorted) {
    const words = topicWords(article.title);
    if (words.size < 3) continue;
    // Le titre et la première phrase du résumé : deux médias qui titrent autrement racontent souvent la même chose en ouvrant.
    const more = new Set([...words, ...topicWords(leadOf(article.summary))]);
    const shared = new Map(), sharedMore = new Map();
    for (const w of words) for (const i of byWord.get(w) ?? []) shared.set(i, (shared.get(i) ?? 0) + 1);
    let best = -1, bestScore = 0;
    for (const [i, common] of shared) {
      const seed = seeds[i];
      if (common < 3 || Math.abs((seed.date ?? 0) - (article.date ?? 0)) > TOPIC_MS) continue;
      const jaccard = common / (words.size + seed.words.size - common), overlap = common / Math.min(words.size, seed.words.size);
      if ((jaccard >= 0.4 || (common >= 4 && overlap >= 0.6)) && jaccard > bestScore) { best = i; bestScore = jaccard; }
    }
    // Sinon, au moins deux mots du titre en commun, et assez d'autres dans les résumés.
    if (best < 0 && more.size > words.size) {
      for (const w of more) for (const i of byMore.get(w) ?? []) sharedMore.set(i, (sharedMore.get(i) ?? 0) + 1);
      for (const [i, common] of sharedMore) {
        const seed = seeds[i];
        if (common < 5 || (shared.get(i) ?? 0) < 2 || seed.more.size <= seed.words.size || Math.abs((seed.date ?? 0) - (article.date ?? 0)) > TOPIC_MS) continue;
        const jaccard = common / (more.size + seed.more.size - common);
        if (jaccard >= 0.3 && jaccard > bestScore) { best = i; bestScore = jaccard; }
      }
    }
    if (best < 0) {
      best = seeds.length;
      seeds.push({ words, more, date: article.date, members: [] });
      add(byWord, words, best);
      add(byMore, more, best);
    }
    seeds[best].members.push({ article, words });
  }
  const made = (members) => { const dates = members.map((m) => m.article.date ?? 0); return { members, core: coreOf(members), first: Math.min(...dates), last: Math.max(...dates) }; };
  const several = (seed) => new Set(seed.members.map((m) => m.article.link ?? m.article.id)).size > 1;
  const groups = seeds.filter(several).map((seed) => made(seed.members)).sort((a, b) => b.members.length - a.members.length);
  // Un même événement raconté de deux façons donne deux sujets : leurs titres n'ont que les mots du cœur en commun.
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i], b = groups[j], small = Math.min(a.core.size, b.core.size);
      if (small < 3) continue;
      const common = sharedWords(a.core, b.core);
      if (common < 3 || common / small < 0.6 || !sameDays(a, b)) continue;
      groups[i] = made([...a.members, ...b.members]);
      groups.splice(j, 1);
      j = i;   // ce sujet a changé : les autres sont revus
    }
  }
  const index = new Map();
  groups.forEach((g, i) => { if (g.core.size >= 4) for (const w of g.core) { if (!index.has(w)) index.set(w, []); index.get(w).push(i); } });
  const joined = groups.map(() => []);
  for (const seed of seeds) {
    if (several(seed)) continue;
    const { article, words } = seed.members[0], shared = new Map(), date = article.date ?? 0;
    for (const w of words) for (const i of index.get(w) ?? []) shared.set(i, (shared.get(i) ?? 0) + 1);
    let best = -1, bestScore = 0;
    for (const [i, common] of shared) {
      const g = groups[i];
      if (common < 3 || common / g.core.size < 0.75 || !sameDays(g, { first: date, last: date })) continue;
      const score = common / (words.size + g.core.size - common);
      if (score > bestScore) { best = i; bestScore = score; }
    }
    if (best >= 0) joined[best].push(...seed.members);
  }
  groups.forEach((g, i) => { for (const { article } of [...g.members, ...joined[i]]) assigned.set(article.id, i); });
  return assigned;
}

/** Nombre de médias qui parlent d'un sujet. Un média, c'est un site ; deux qui publient le même titre n'en font qu'un (texte d'agence, même groupe). */
export function outletsOf(articles) {
  const titles = new Set(), outlets = new Set();
  for (const a of articles) {
    const outlet = outletOf(a), title = fold(a.title).trim();
    if (outlets.has(outlet)) { titles.add(title); continue; }
    if (titles.has(title)) continue;
    titles.add(title);
    outlets.add(outlet);
  }
  return outlets.size;
}
/** Le média d'un article : son site, sinon le nom de sa source (Google Actualités ne donne que sa propre adresse). */
export function outletOf(article) {
  let host = '';
  try { host = new URL(article.link).hostname.toLowerCase(); } catch { /* sans adresse */ }
  if (!host || /(^|\.)(news\.google\.com|bing\.com|feedproxy\.google\.com)$/.test(host)) return `s:${fold(String(article.source ?? '').split(/ [–-] /)[0])}`;
  const parts = host.split('.');
  return parts.slice(parts.length > 2 && /^(co|com|org|net|gov|gc|gouv|qc|on)$/.test(parts.at(-2)) ? -3 : -2).join('.');
}
/** Articles d'une nouvelle, par média : celui du titre d'abord, puis les plus récents. Un même titre ne revient pas deux fois. */
export function coverageGroups(article) {
  const all = article.members?.some((m) => m.link) ? article.members.filter((m) => m.link) : [article, ...(article.others ?? [])].filter((a) => a.link);
  const groups = new Map(), lead = outletOf(article);
  for (const a of [...all].sort((x, y) => Number(y.id === article.id) - Number(x.id === article.id) || (y.date ?? 0) - (x.date ?? 0))) {
    const outlet = outletOf(a);
    if (!groups.has(outlet)) groups.set(outlet, { name: a.source || outlet.replace(/^s:/, ''), articles: [] });
    const group = groups.get(outlet);
    if (!group.articles.some((x) => x.link === a.link || x.title === a.title)) group.articles.push(a);
  }
  return [...groups].sort(([a], [b]) => Number(b === lead) - Number(a === lead)).map(([, group]) => group);
}

const CALENDAR = { calendars: [], days: 7, showLocation: true, showEnded: false, remind: 0, view: 'list',
  canAdd: true,                            // on peut y ajouter un rendez-vous (compte CalDAV, Home Assistant)
  games: false,                            // les matchs des équipes suivies y figurent
  leaveFrom: '', leaveMargin: 10,          // « Partez à… » : adresse de départ, et minutes de marge
  weather: false };                        // le temps prévu au lieu et à l'heure des rendez-vous des trois prochains jours
/** Minutes d'avance offertes pour le rappel d'un rendez-vous (0 : aucun). */
export const REMIND_CHOICES = [0, 5, 10, 15, 30, 60];
/**
 * Source d'un agenda. `type` : 'ics' (une adresse, qui est un secret), 'caldav' (un compte : serveur, nom et mot de passe) ou 'hass' (les
 * calendriers de Home Assistant, par la connexion de la section `home`). `only` : calendriers retenus, tous si la liste est vide.
 */
export const calendarSource = (name = '', url = '', type = 'ics') => ({ id: uuid(), name, url, enabled: true, colorHex: '', type, user: '', password: '', home: '', only: [] });
const STANDINGS = { leagues: [], showStandings: true, showLeaders: true, showTeams: true, upcoming: 5, playoffLine: true, grouping: 'conference', onlyMine: false };
const HASS = { url: '', token: '', entities: [], allowControl: true, live: true, showHistory: true };
export const hassEntity = (entity = '', name = '') => ({ id: uuid(), entity, name, enabled: true });
/** Domaines Home Assistant qu'un toucher peut actionner, et le service appelé. Les serrures et les alarmes n'en font pas partie. */
export const HASS_ACTIONS = { light: 'toggle', switch: 'toggle', input_boolean: 'toggle', fan: 'toggle', cover: 'toggle', scene: 'turn_on', script: 'turn_on',
  button: 'press', input_button: 'press', automation: 'trigger' };
// Liens et services, images, notes et courriels : ces réglages n'existent que dans les sections de leur type.
const LINKS = { items: [], layout: 'grid', check: true, notify: false };
export const linkItem = (name = '', url = '') => ({ id: uuid(), name, url, enabled: true, icon: '', check: true, checkURL: '' });
const IMAGE = { items: [], seconds: 60 };
export const imageItem = (name = '', url = '') => ({ id: uuid(), name, url, enabled: true, link: '', proxy: false });
const NOTES = { mode: 'list', text: '', items: [] };
export const noteItem = (text = '') => ({ id: uuid(), text, done: false, due: '', time: '', repeat: '', remind: '' });
const MAIL = { accounts: [], webmail: '', showSender: true, showPreview: false,
  letters: false };   // infolettres : les derniers messages du dossier, lus ou non, comme des articles qu'on lit dans le lecteur
export const mailAccount = () => ({ id: uuid(), name: '', enabled: true, protocol: 'imap', host: '', port: 993, security: 'tls', user: '', password: '', folder: '' });
/** Offres d'Hydro-Québec qui comptent des événements de pointe (données ouvertes) : [code, nom]. */
export const HYDRO_OFFERS = [['CPC-D', 'Crédit hivernal (tarif D)'], ['TPC-DPC', 'Tarif Flex D'], ['CPC-G', 'Crédit hivernal (tarif G)'], ['TPC-GPC', 'Tarif Flex G'], ['GDP-Affaires', 'Gestion de la demande (affaires)']];
/** Ce qu'une section Hydro-Québec va chercher, pour dire ce qui n'a pas répondu. */
export const HYDRO_PARTS = [['outages', 'Pannes'], ['planned', 'Interruptions planifiées'], ['peaks', 'Événements de pointe']];
export const HYDRO_RADIUS = [1, 2, 5, 10, 25, 50];
const HYDRO = { locationName: '', latitude: null, longitude: null, precise: false, radius: 5, showOutages: true, showPlanned: true, offer: '', notifyOutage: false, notifyPlanned: false, notifyPeak: false };
/** Un point du Québec (ou tout près) : ailleurs, Hydro-Québec n'a rien à dire. */
export const inQuebec = (latitude, longitude) => latitude >= 44.9 && latitude <= 62.7 && longitude >= -79.9 && longitude <= -56.9;
/** L'essentiel : période, nombre de médias qu'il faut, sections de fils mises à part, et à partir de combien de médias prévenir (0 : jamais). */
const TOP = { hours: 24, min: 2, exclude: [], notify: 0 };
export const TOP_HOURS = [6, 12, 24, 48];
/** Essence : carburants suivis par la Régie de l'énergie : [code, nom]. */
export const GAS_TYPES = [['regular', 'Ordinaire'], ['super', 'Super'], ['diesel', 'Diesel']];
export const GAS_RADIUS = [2, 5, 10, 25, 50];
const GAS = { locationName: '', latitude: null, longitude: null, precise: false, radius: 5, type: 'regular', sort: 'price', notifyBelow: 0 };
/** Services de la carte « Médias » : [code, nom, adresse habituelle]. */
export const MEDIA_SERVICES = [['sonarr', 'Sonarr', 'http://192.168.1.10:8989'], ['radarr', 'Radarr', 'http://192.168.1.10:7878'], ['bookshelf', 'Bookshelf (Readarr)', 'http://192.168.1.10:8787'], ['emby', 'Emby', 'http://192.168.1.10:8096'], ['jellyfin', 'Jellyfin', 'http://192.168.1.10:8096'], ['seerr', 'Seerr (Overseerr, Jellyseerr)', 'http://192.168.1.10:5055']];
const MEDIA = { services: [], days: 7, showUpcoming: true, showQueue: true, showAdded: true, showRequests: true };
export const mediaService = (type = 'sonarr') => ({ id: uuid(), type, name: '', url: '', web: '', key: '', enabled: true, insecure: false });   // `web` : adresse à ouvrir dans le navigateur, si ce n'est pas la même
const PHOTOS = { url: '', web: '', key: '', insecure: false, seconds: 30, showDate: true };
export const PHOTO_SECONDS = [0, 10, 30, 60, 300];
/** D'où viennent les mesures : [code, nom, adresse habituelle]. */
export const METRIC_SOURCES = [['prometheus', 'Prometheus', 'http://192.168.1.10:9090'], ['pihole', 'Pi-hole', 'http://192.168.1.10'], ['portainer', 'Portainer', 'https://192.168.1.10:9443'], ['myspeed', 'MySpeed', 'http://192.168.1.10:5216'], ['json', 'API JSON', 'https://exemple.com/api/valeur']];
const METRICS = { sources: [], items: [] };
export const metricSource = (type = 'prometheus') => ({ id: uuid(), type, name: '', url: '', key: '', enabled: true, insecure: false });
export const metricItem = (source = '', values = {}) => ({ id: uuid(), source, name: '', query: '', unit: '', decimals: 1, display: 'number', min: 0, max: 100, warn: null, alert: null, below: false, notify: false, enabled: true, ...values });
/** Où en est une mesure par rapport à ses seuils : « ok », « warn » ou « alert ». */
export function metricState(item, value) {
  if (!Number.isFinite(value)) return 'ok';
  const past = (limit) => limit !== null && Number.isFinite(limit) && (item.below ? value <= limit : value >= limit);
  return past(item.alert) ? 'alert' : past(item.warn) ? 'warn' : 'ok';
}
const SCALES = { octets: [1024, ['o', 'Ko', 'Mo', 'Go', 'To', 'Po'], ''], 'octets/s': [1024, ['o', 'Ko', 'Mo', 'Go', 'To'], '/s'], 'bits/s': [1000, ['bit', 'kbit', 'Mbit', 'Gbit'], '/s'] };
const UNIT_NAMES = { bytes: 'octets', 'bytes/s': 'octets/s', duration: 'durée', duree: 'durée' };   // leurs noms en anglais, ou sans accent
/** Unités offertes dans les réglages ; Lookout met à l'échelle les octets, les bits et les durées. */
export const METRIC_UNITS = ['%', '°C', 'W', 'ms', 'octets', 'octets/s', 'bits/s', 'durée'];
/** Valeur d'une mesure, avec son unité : « 42,5 % », « 3,2 Go », « 12 j 4 h ». `number(n, décimales)` met un nombre en forme. */
export function metricText(item, value, number) {
  if (!Number.isFinite(value)) return '—';
  const unit = item.unit.trim(), code = UNIT_NAMES[unit.toLowerCase()] ?? unit.toLowerCase(), scale = SCALES[code];
  if (scale) {
    const [by, names, suffix] = scale;
    let n = value, i = 0;
    while (Math.abs(n) >= by && i < names.length - 1) { n /= by; i++; }
    return `${number(n, i ? Math.max(item.decimals, Math.abs(n) < 10 ? 1 : 0) : 0)}\u00a0${t(names[i])}${suffix}`;
  }
  if (code === 'durée') {
    const s = Math.max(0, Math.round(value)), days = Math.floor(s / 86400), hours = Math.floor((s % 86400) / 3600), minutes = Math.floor((s % 3600) / 60);
    return days ? t('{0} j {1} h', days, hours) : hours ? t('{0} h {1} min', hours, minutes) : minutes ? t('{0} min', minutes) : t('{0} s', s);
  }
  const shown = number(value, item.decimals);
  return unit === '%' ? t('{0} %', shown) : unit === '°' ? `${shown}°` : unit ? `${shown}\u00a0${unit}` : shown;
}
/** Pages suivies : chacune relue de temps en temps, en entier ou une partie (`part` : « #prix », « .annonces »). `words` : ne compter
 * que les changements qui font paraître ces mots. */
const WATCH = { pages: [] };
export const watchedPage = (name = '', url = '') => ({ id: uuid(), name, url, enabled: true, part: '', words: '', notify: true });
/** Recherche web : la carte n'a qu'un réglage, le moteur et les raccourcis sont ceux du profil (réglages généraux). */
const SEARCH = { focus: false };   // curseur dans la boîte dès l'ouverture de la page (sur un ordinateur)
/** Moteurs de recherche offerts : [code, nom, adresse]. « %s » : les mots cherchés. « custom » : une adresse à soi (SearXNG, Whoogle…). */
export const SEARCH_ENGINES = [['duckduckgo', 'DuckDuckGo', 'https://duckduckgo.com/?q=%s'], ['google', 'Google', 'https://www.google.com/search?q=%s'],
  ['bing', 'Bing', 'https://www.bing.com/search?q=%s'], ['brave', 'Brave Search', 'https://search.brave.com/search?q=%s'], ['startpage', 'Startpage', 'https://www.startpage.com/do/search?q=%s'],
  ['ecosia', 'Ecosia', 'https://www.ecosia.org/search?q=%s'], ['qwant', 'Qwant', 'https://www.qwant.com/?q=%s'], ['kagi', 'Kagi', 'https://kagi.com/search?q=%s'], ['custom', 'Autre adresse (SearXNG, Whoogle…)', '']];
/**
 * Raccourcis de recherche connus : [raccourci, nom, adresse]. « {lang} » : la langue de l'interface. Ceux de la personne passent
 * devant ; un raccourci inconnu part chez DuckDuckGo, qui en connaît des milliers (« !imdb », « !amazon »…).
 */
export const BANGS = [['g', 'Google', 'https://www.google.com/search?q=%s'], ['ddg', 'DuckDuckGo', 'https://duckduckgo.com/?q=%s'], ['b', 'Bing', 'https://www.bing.com/search?q=%s'],
  ['w', 'Wikipédia', 'https://{lang}.wikipedia.org/w/index.php?search=%s'], ['wfr', 'Wikipédia en français', 'https://fr.wikipedia.org/w/index.php?search=%s'], ['wen', 'Wikipédia en anglais', 'https://en.wikipedia.org/w/index.php?search=%s'],
  ['yt', 'YouTube', 'https://www.youtube.com/results?search_query=%s'], ['gm', 'Google Maps', 'https://www.google.com/maps/search/%s'], ['osm', 'OpenStreetMap', 'https://www.openstreetmap.org/search?query=%s'],
  ['gi', 'Google Images', 'https://www.google.com/search?tbm=isch&q=%s'], ['gt', 'Google Traduction', 'https://translate.google.com/?sl=auto&op=translate&text=%s'],
  ['a', 'Amazon', 'https://www.amazon.ca/s?k=%s'], ['gh', 'GitHub', 'https://github.com/search?q=%s'], ['r', 'Reddit', 'https://www.reddit.com/search/?q=%s'],
  ['rc', 'Radio-Canada', 'https://ici.radio-canada.ca/recherche?q=%s']];
/** Raccourci tapé : « !yt » -> « yt ». */
const bangWord = (word) => (/^![\p{L}\p{N}._-]{1,30}$/u.test(word) ? word.slice(1).toLowerCase() : null);
/** Le moteur du profil : { name, url }. Une adresse à soi sans « %s » reçoit « /search?q=%s » (SearXNG, Whoogle). */
export function searchEngine(general = {}) {
  const [id, name, url] = SEARCH_ENGINES.find(([x]) => x === general.searchEngine) ?? SEARCH_ENGINES[0];
  if (id !== 'custom') return { name, url };
  const own = String(general.searchURL ?? '').trim();
  let host;
  try { host = new URL(own.replaceAll('%s', 'x')).hostname; } catch { host = null; }
  if (!host || !/^https?:\/\//i.test(own)) return { name: SEARCH_ENGINES[0][1], url: SEARCH_ENGINES[0][2] };
  return { name: host.replace(/^www\./, ''), url: own.includes('%s') ? own : `${own.replace(/\/+$/, '')}/search?q=%s` };
}
/**
 * Adresse d'une recherche sur le web : { url, name, bang } ou null s'il n'y a rien à chercher. « !yt chats » (ou « chats !yt »)
 * cherche sur YouTube ; « !yt » seul ouvre YouTube ; sans raccourci, c'est le moteur du profil. `lang` : celle de l'interface.
 */
export function webSearch(query, general = {}, lang = 'fr') {
  const words = String(query ?? '').trim().split(/\s+/).filter(Boolean), at = words.findIndex(bangWord);
  if (!words.length) return null;
  const fill = (url, text) => url.replaceAll('{lang}', lang === 'en' ? 'en' : 'fr').replaceAll('%s', encodeURIComponent(text));
  if (at < 0) { const engine = searchEngine(general); return { url: fill(engine.url, words.join(' ')), name: engine.name, bang: null }; }
  const bang = bangWord(words[at]), terms = words.filter((_, i) => i !== at).join(' ');
  const own = (Array.isArray(general.bangs) ? general.bangs : []).find((x) => x.bang === bang && /^https?:\/\//i.test(x.url));
  const [, name, url] = own ? [own.bang, own.name || own.bang, own.url] : BANGS.find(([x]) => x === bang) ?? [];
  if (!url) return { url: fill('https://duckduckgo.com/?q=%s', words.join(' ')), name: 'DuckDuckGo', bang };
  if (!terms) { try { return { url: new URL(fill(url, '')).origin, name, bang }; } catch { return null; } }
  return { url: fill(url, terms), name, bang };
}
/** Un raccourci de recherche à soi : « !mot », un nom, une adresse où « %s » sera remplacé par les mots cherchés. */
export const searchBang = (bang = '', name = '', url = '') => ({ id: uuid(), bang, name, url });
/** Wikipédia du jour : la langue de Wikipédia, et ce que la carte montre. L'article du jour n'existe qu'en anglais et en allemand. */
export const WIKI_LANGS = [['fr', 'Français'], ['en', 'English'], ['es', 'Español'], ['de', 'Deutsch'], ['it', 'Italiano'], ['pt', 'Português']];
const WIKI = { lang: 'fr', showImage: true, showFeatured: true, showEvents: true, showRead: false, showNews: false };
/**
 * Transport en commun : une société de transport (son horaire GTFS et, si elle en publie, son temps réel), les arrêts choisis, et
 * jusqu'où regarder, en minutes. « custom » : une autre société, par les adresses de ses données ouvertes. La clé du temps réel part
 * dans l'en-tête `realtimeHeader`, ou dans l'adresse à la place de « {key} ».
 */
const TRANSIT = { agency: 'stm', gtfsURL: '', realtimeURL: '', realtimeHeader: '', realtimeKey: '', stops: [], minutes: 60 };
/**
 * Un arrêt choisi : son identifiant dans l'horaire, le nom affiché (celui de l'horaire, qu'on peut changer), le numéro affiché à l'arrêt,
 * et les lignes à garder (« 24, 51 » ; vide : toutes).
 */
export const transitStop = (stop = '', name = '', code = '') => ({ id: uuid(), stop, name, code, routes: '', enabled: true });
export const TRANSIT_MINUTES = [30, 60, 90, 120, 180];
/**
 * Sociétés connues : [code, nom, horaire GTFS, temps réel, en-tête de la clé, page où obtenir une clé]. Toutes ces adresses ont été
 * vérifiées ; une société peut bien sûr en changer, et « Autre société » permet alors de donner la nouvelle.
 */
export const TRANSIT_AGENCIES = [
  ['stm', 'STM (Montréal)', 'https://www.stm.info/sites/default/files/gtfs/gtfs_stm.zip', 'https://api.stm.info/pub/od/gtfs-rt/ic/v2/tripUpdates', 'apiKey', 'https://portail.developpeurs.stm.info/'],
  ['exo-trains', 'exo – trains de banlieue', 'https://exo.quebec/uploads/ressources-telechargeables/a-propos/donnees-ouvertes/trains/google_transit.zip', '', '', ''],
  ['stl', 'STL (Laval)', 'https://stlaval.ca/datas/opendata/GTF_STL.zip', '', '', ''],
  ['rtl', 'RTL (Longueuil)', 'https://www.rtl-longueuil.qc.ca/transit/latestfeed/RTL.zip', '', '', ''],
  ['rtc', 'RTC (Québec)', 'https://cdn.rtcquebec.ca/Site_Internet/DonneesOuvertes/googletransit.zip', '', '', ''],
  ['octranspo', 'OC Transpo (Ottawa)', 'https://oct-gtfs-emasagcnfmcgeham.z01.azurefd.net/public-access/GTFSExport.zip', 'https://nextrip-public-api.azure-api.net/octranspo/gtfs-rt-tp/beta/v1/TripUpdates', 'Ocp-Apim-Subscription-Key', 'https://www.octranspo.com/en/plan-your-trip/travel-tools/developers'],
  ['ttc', 'TTC (Toronto)', 'https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/7795b45e-e65a-4465-81fc-c36b9dfff169/resource/cfb6b2b8-6191-41e3-bda1-b175c51148cb/download/opendata_ttc_schedules.zip', '', '', ''],
  ['translink', 'TransLink (Vancouver)', 'https://gtfs-static.translink.ca/gtfs/google_transit.zip', 'https://gtfsapi.translink.ca/v3/gtfsrealtime?apikey={key}', '', 'https://www.translink.ca/about-us/doing-business-with-translink/app-developer-resources/gtfs/gtfs-realtime'],
  ['custom', 'Autre société', '', '', '', ''],
];
/** Les données d'une section : celles de la société choisie, ou les adresses données. { id, name, gtfs, realtime, header, keys } */
export function transitSource(o = {}) {
  const known = TRANSIT_AGENCIES.find(([id]) => id === o.agency && id !== 'custom');
  if (known) { const [id, name, gtfs, realtime, header, keys] = known; return { id, name, gtfs, realtime, header, keys }; }
  return { id: 'custom', name: '', gtfs: String(o.gtfsURL ?? '').trim(), realtime: String(o.realtimeURL ?? '').trim(), header: String(o.realtimeHeader ?? '').trim(), keys: '' };
}
/** Le temps réel de cette section demande-t-il une clé ? */
export const transitNeedsKey = (source) => Boolean(source.realtime) && (Boolean(source.header) || source.realtime.includes('{key}'));
const OWN = { links: LINKS, image: IMAGE, notes: NOTES, mail: MAIL, hydro: HYDRO, top: TOP, gas: GAS, media: MEDIA, photos: PHOTOS, metrics: METRICS, watch: WATCH, wiki: WIKI, search: SEARCH, transit: TRANSIT };
/** Intervalles offerts pour une image, en secondes. */
export const IMAGE_SECONDS = [10, 30, 60, 300, 900, 3600];
/** Ce qu'une section peut contenir au plus. L'interface s'arrête là et le dit : rien ne se perd sans un mot. */
export const LIMITS = { bangs: 30, pages: 20, links: 60, images: 20, notes: 500, noteItem: 300, note: 20000, mailboxes: 8, entities: 60, symbols: 40, places: 6, services: 8, metrics: 40, shows: 60, labels: 8, rules: 30, stops: 8,
  book: 20, books: 5,       // articles d'un livre EPUB, et livres faits d'un coup
  categories: 8,            // catégories de « L'année »
  sections: 200, tabs: 100, feeds: 2000, routes: 30, leagues: 60 };   // sections et onglets : bornes de sûreté, bien au-delà d'un usage réel
/** Sections dont les données sont des articles (L'essentiel à part) : fils, API JSON, et dossiers d'infolettres. */
export const articleSection = (s) => s.kind === 'feed' || s.kind === 'api' || (s.kind === 'mail' && s.mail?.letters === true);
/** Une règle automatique : des mots, une section (ou tous les fils), et ce qu'on fait des articles qui les contiennent. */
export const articleRule = (words = '') => ({ id: uuid(), words, section: '', keep: true, label: '', read: false, notify: false, enabled: true, created: Date.now() });
/** Liste pleine : ce qui est déjà coché cède la place, le plus ancien d'abord. Sans élément coché, ce qui dépasse. */
export function trimNotes(list) {
  const out = [...list];
  while (out.length > LIMITS.notes) { const done = out.findIndex((x) => x.done); out.splice(done >= 0 ? done : LIMITS.notes, 1); }
  return out;
}
const items = (list, make, max) => (Array.isArray(list) ? list : []).filter((x) => x && typeof x === 'object').map((x) => ({ ...make(), ...x, id: typeof x.id === 'string' && x.id ? x.id : uuid() })).slice(0, max);
const texts = (obj, keys, max = 500) => { for (const key of keys) obj[key] = String(obj[key] ?? '').slice(0, max); };
const METRIC = { min: 0, max: 100 };
/** Un lieu a ses deux coordonnées, ou aucune. */
function placed(o) {
  const known = [o.latitude, o.longitude].every((x) => typeof x === 'number' && Number.isFinite(x)) && Math.abs(o.latitude) <= 90 && Math.abs(o.longitude) <= 180;
  if (!known) o.latitude = o.longitude = null;
  return known;
}
/** Réglages propres aux sections de ces types, complétés et ramenés à ce qui est permis. */
function ownOptions(s, raw) {
  for (const kind of Object.keys(OWN)) if (kind !== s.kind) delete s[kind];
  if (!OWN[s.kind]) return;
  const o = s[s.kind] = { ...clone(OWN[s.kind]), ...(raw[s.kind] && typeof raw[s.kind] === 'object' ? raw[s.kind] : {}) };
  if (s.kind === 'links') {
    o.items = items(o.items, linkItem, LIMITS.links);
    for (const x of o.items) { texts(x, ['name', 'icon']); texts(x, ['url', 'checkURL'], 2000); }
    if (!['grid', 'list'].includes(o.layout)) o.layout = 'grid';
  } else if (s.kind === 'image') {
    o.items = items(o.items, imageItem, LIMITS.images);
    for (const x of o.items) { texts(x, ['name']); texts(x, ['url', 'link'], 2000); x.proxy = x.proxy === true; }
    if (!IMAGE_SECONDS.includes(o.seconds)) o.seconds = IMAGE.seconds;
  } else if (s.kind === 'notes') {
    o.items = trimNotes(items(o.items, noteItem, 5000));
    for (const x of o.items) { texts(x, ['text'], LIMITS.noteItem); x.done = x.done === true; tidyDue(x); }
    texts(o, ['text'], LIMITS.note);
    if (!['list', 'note'].includes(o.mode)) o.mode = 'list';
  } else if (s.kind === 'hydro') {
    texts(o, ['locationName'], 120);
    placed(o);
    if (!HYDRO_RADIUS.includes(o.radius)) o.radius = HYDRO.radius;
    if (!HYDRO_OFFERS.some(([id]) => id === o.offer)) o.offer = '';
    for (const key of ['precise', 'showOutages', 'showPlanned', 'notifyOutage', 'notifyPlanned', 'notifyPeak']) o[key] = o[key] === true;
  } else if (s.kind === 'top') {
    if (!TOP_HOURS.includes(o.hours)) o.hours = TOP.hours;
    o.min = Math.min(6, Math.max(2, Math.round(Number(o.min)) || TOP.min));
    o.exclude = (Array.isArray(o.exclude) ? o.exclude : []).filter((x) => typeof x === 'string').slice(0, 200);
    o.notify = [0, 3, 4, 5, 6, 8].includes(o.notify) ? o.notify : 0;
  } else if (s.kind === 'gas') {
    texts(o, ['locationName'], 120);
    placed(o);
    o.precise = o.precise === true;
    if (!GAS_RADIUS.includes(o.radius)) o.radius = GAS.radius;
    if (!GAS_TYPES.some(([id]) => id === o.type)) o.type = GAS.type;
    if (!['price', 'distance'].includes(o.sort)) o.sort = GAS.sort;
    o.notifyBelow = Math.min(400, Math.max(0, Math.round((Number(o.notifyBelow) || 0) * 10) / 10));
  } else if (s.kind === 'media') {
    o.services = items(o.services, mediaService, LIMITS.services);
    for (const x of o.services) { texts(x, ['name']); texts(x, ['url', 'web'], 2000); texts(x, ['key'], 4000); x.insecure = x.insecure === true; if (!MEDIA_SERVICES.some(([id]) => id === x.type)) x.type = 'sonarr'; }
    if (![1, 3, 7, 14, 30].includes(o.days)) o.days = MEDIA.days;
    for (const key of ['showUpcoming', 'showQueue', 'showAdded', 'showRequests']) o[key] = o[key] !== false;
  } else if (s.kind === 'photos') {
    texts(o, ['url', 'web'], 2000);
    texts(o, ['key'], 4000);
    o.insecure = o.insecure === true;
    o.showDate = o.showDate !== false;
    if (!PHOTO_SECONDS.includes(o.seconds)) o.seconds = PHOTOS.seconds;
  } else if (s.kind === 'metrics') {
    o.sources = items(o.sources, metricSource, LIMITS.services);
    for (const x of o.sources) { texts(x, ['name']); texts(x, ['url'], 2000); texts(x, ['key'], 4000); x.insecure = x.insecure === true; if (!METRIC_SOURCES.some(([id]) => id === x.type)) x.type = 'prometheus'; }
    o.items = items(o.items, metricItem, LIMITS.metrics);
    for (const x of o.items) {
      texts(x, ['source', 'name', 'unit'], 80);
      texts(x, ['query'], 1000);
      x.decimals = Math.min(4, Math.max(0, Math.round(Number(x.decimals)) || 0));
      if (!['number', 'gauge', 'curve'].includes(x.display)) x.display = 'number';
      for (const key of ['min', 'max']) x[key] = Number.isFinite(Number(x[key])) ? Number(x[key]) : METRIC[key];
      for (const key of ['warn', 'alert']) x[key] = x[key] === null || x[key] === '' || !Number.isFinite(Number(x[key])) ? null : Number(x[key]);
      for (const key of ['below', 'notify']) x[key] = x[key] === true;
    }
  } else if (s.kind === 'search') {
    o.focus = o.focus === true;
  } else if (s.kind === 'wiki') {
    if (!WIKI_LANGS.some(([id]) => id === o.lang)) o.lang = WIKI.lang;
    for (const key of ['showImage', 'showFeatured', 'showEvents', 'showRead', 'showNews']) o[key] = typeof o[key] === 'boolean' ? o[key] : WIKI[key];
  } else if (s.kind === 'transit') {
    if (!TRANSIT_AGENCIES.some(([id]) => id === o.agency)) o.agency = TRANSIT.agency;
    texts(o, ['gtfsURL', 'realtimeURL'], 2000);
    texts(o, ['realtimeKey'], 500);
    o.realtimeHeader = /^[A-Za-z0-9-]{1,100}$/.test(String(o.realtimeHeader ?? '').trim()) ? String(o.realtimeHeader).trim() : '';
    if (!TRANSIT_MINUTES.includes(o.minutes)) o.minutes = TRANSIT.minutes;
    o.stops = items(o.stops, transitStop, LIMITS.stops);
    for (const x of o.stops) { texts(x, ['stop'], 200); texts(x, ['name', 'routes'], 120); texts(x, ['code'], 40); x.enabled = x.enabled !== false; }
  } else if (s.kind === 'watch') {
    o.pages = items(o.pages, watchedPage, LIMITS.pages);
    for (const x of o.pages) { texts(x, ['name', 'part'], 200); texts(x, ['url'], 2000); texts(x, ['words'], 300); x.enabled = x.enabled !== false; x.notify = x.notify !== false; }
  } else {
    o.accounts = items(o.accounts, mailAccount, LIMITS.mailboxes);
    for (const x of o.accounts) {
      texts(x, ['name', 'host', 'user', 'folder'], 300);
      texts(x, ['password'], 4000);
      if (!['imap', 'jmap'].includes(x.protocol)) x.protocol = 'imap';
      if (!['tls', 'starttls', 'none'].includes(x.security)) x.security = 'tls';
      x.port = Math.min(65535, Math.max(1, Math.round(Number(x.port)) || 993));
    }
    texts(o, ['webmail']);
    o.letters = o.letters === true;
  }
}
const STOCKS = { symbols: [], showChange: true, curve: '1d' };   // courbe : du jour, du mois, ou aucune
export const stockSymbol = (symbol = '', name = '') => ({ id: uuid(), symbol, name, enabled: true });
/** Heure « HH:MM » valide, sinon la valeur de repli. */
const clockTime = (value, fallback) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value)) ? String(value) : fallback);
/** Jours de la semaine choisis (0 = dimanche), dans l'ordre ; ceux par défaut si la liste n'en est pas une. */
export const weekDays = (value, fallback) => (Array.isArray(value) ? [...new Set(value.map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort() : [...fallback]);
/** Libellés des codes météo de l'OMM (clés françaises, traduites à l'affichage). */
export const WMO_LABELS = { 0: 'Dégagé', 1: 'Généralement dégagé', 2: 'Partiellement nuageux', 3: 'Couvert', 45: 'Brouillard', 48: 'Brouillard',
  51: 'Bruine', 53: 'Bruine', 55: 'Bruine', 56: 'Bruine verglaçante', 57: 'Bruine verglaçante', 61: 'Pluie faible', 63: 'Pluie',
  65: 'Pluie forte', 66: 'Pluie verglaçante', 67: 'Pluie verglaçante', 68: 'Pluie et neige', 69: 'Pluie et neige', 71: 'Neige faible', 73: 'Neige', 75: 'Neige forte',
  77: 'Grains de neige', 80: 'Averses', 81: 'Averses', 82: 'Averses fortes', 85: 'Averses de neige', 86: 'Averses de neige',
  95: 'Orage', 96: 'Orage et grêle', 99: 'Orage et grêle' };
/** Couleurs d'alerte d'Environnement Canada, de la plus grave à la moins grave : l'ampleur des conséquences attendues. Un bulletin est gris. */
export const ALERT_COLORS = ['red', 'orange', 'yellow', 'grey'];
const ALERT_LABELS = { red: 'rouge', orange: 'orange', yellow: 'jaune' };
export const alertColor = (alert) => (ALERT_LABELS[alert?.color] ? t(ALERT_LABELS[alert.color]) : '');
/** « Avertissement de neige (jaune) ». */
export const alertName = (alert) => (alertColor(alert) ? `${alert.name} (${alertColor(alert)})` : alert.name);
/** Jour d'un instant, dans un fuseau : « 2026-12-01 ». */
/** Un article s'ouvre-t-il dans Lookout (vidéo, épisode, lecteur choisi par défaut), ou sur son site ? */
export function opensHere(article, section, general) {
  if (article.letter) return true;   // une infolettre n'a pas d'autre page que le lecteur
  if (section?.feed?.playInline !== false && (youtubeVideoID(article.link) || article.audio)) return true;
  return Boolean(general?.readerDefault && article.link && !youtubeVideoID(article.link) && article.link !== article.audio);
}
/** Le fil d'un sujet suivi (Google Actualités). */
export const isTopicFeed = (url) => /^https:\/\/news\.google\.com\/rss\/search\?/.test(String(url));
/** « 1 décembre » -> « 1er décembre » : le seul jour qui ne se dit pas comme un nombre, en français. */
export const firstOfMonth = (text) => text.replace(/(^|[^\d])1 (?=(janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc))/i, '$11er ');
// Formateurs Intl gardés : en créer un coûte bien plus cher que s'en servir, et une page affiche des centaines de dates et d'heures.
const formatters = new Map();
export function formatter(Kind, locale, options = {}) {
  const key = `${Kind.name}|${locale}|${JSON.stringify(options)}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Kind(locale, options);
    if (formatters.size >= 300) formatters.clear();
    formatters.set(key, f);
  }
  return f;
}
const DAY_PARTS = { year: 'numeric', month: '2-digit', day: '2-digit' };
// Sans fuseau donné, celui de la machine, lu à la création : ce formateur-là n'est pas gardé (un essai peut changer TZ en cours de route).
export const dayIn = (ms, timeZone) => (timeZone === undefined ? new Intl.DateTimeFormat('en-CA', DAY_PARTS) : formatter(Intl.DateTimeFormat, 'en-CA', { timeZone, ...DAY_PARTS })).format(ms);
/** Prévisions du jour même et des suivants : celles d'hier, quand le service ne répond plus depuis la veille, ne passent pas pour celles d'aujourd'hui. */
export function daysAhead(weather, now = Date.now()) {
  const today = dayIn(now, weather?.timeZone);
  return (weather?.days ?? []).filter((d) => d.date == null || dayIn(d.date, weather.timeZone) >= today);
}
/** Prévisions d'aujourd'hui, ou null. */
export function todayOf(weather, now = Date.now()) {
  const first = daysAhead(weather, now)[0];
  return first && (first.date == null || dayIn(first.date, weather.timeZone) === dayIn(now, weather.timeZone)) ? first : null;
}
const RELEASES = { country: 'CA', days: 7, showMovies: true, showSeries: true, tmdbKey: '',
  shows: [], notifyShows: false };   // séries suivies (TVmaze) : leurs prochains épisodes
export const followedShow = (show, name, image = '') => ({ id: uuid(), show, name, image });
/** « claude-opus-5-5 » -> « Claude Opus 5.5 ». */
export const modelName = (id) => String(id ?? '').replace(/^claude-([a-z]+)-(\d+)-(\d+).*$/, (m, family, major, minor) => `Claude ${family[0].toUpperCase()}${family.slice(1)} ${major}.${minor}`);
/** Modèles offerts pour le résumé, du plus capable au plus économique. */
export const SUMMARY_MODELS = [['claude-opus-5-5', 'Claude Opus 5.5'], ['claude-sonnet-5-5', 'Claude Sonnet 5.5'], ['claude-haiku-5-5', 'Claude Haiku 5.5']];
/**
 * Résumé par courriel : un résumé quotidien des sections choisies, envoyé à l'heure dite. Il se règle dans les
 * réglages (rubrique « Résumé par courriel ») et n'a pas de carte sur le tableau de bord.
 */
const DIGEST = { enabled: false, time: '05:30', days: [0, 1, 2, 3, 4, 5, 6], emailTo: '', sections: [], model: 'claude-opus-5-5', anthropicKey: '', focus: '', points: 5, weekly: 'off', weekDay: 0 };
/** Semaine en revue : par courriel, en balado, les deux, ou pas du tout ; le jour (0 : dimanche), à l'heure du résumé. */
export const WEEKLY_MODES = ['off', 'email', 'podcast', 'both'];
/** Balado : voix Google Chirp 3 HD offertes ([nom, genre]), durées (minutes), conservation (jours ; 0 : toujours). */
export const PODCAST_VOICES = [['Aoede', 'f'], ['Achernar', 'f'], ['Kore', 'f'], ['Leda', 'f'], ['Charon', 'm'], ['Puck', 'm'], ['Orus', 'm'], ['Fenrir', 'm']];
export const PODCAST_LENGTHS = [5, 10, 20];
export const PODCAST_KEEP = [7, 30, 90, 0];
/** Préférences du balado : deux voix, format (conversation à deux ou un seul animateur), durée, conservation, balado du résumé du jour. */
const PODCAST = { voices: ['Aoede', 'Charon'], format: 'duo', minutes: 10, keepDays: 30, daily: false };
/**
 * L'année : les moments marquants de chaque mois, rangés par catégorie. `count` : moments gardés par mois dans chaque catégorie ;
 * `claude` : Claude les choisit et les résume (avec la clé du résumé par courriel), sinon la couverture seule décide.
 */
export const YEAR_COUNTS = [3, 5, 10];
const YEAR = { enabled: false, categories: ['Québec', 'Canada', 'Monde', 'Sport'], count: 5, claude: true };
/** Comment une section entre dans le résumé : matière des points, liste de vidéos, coup d'œil — ou pas du tout (null). */
export const digestRole = (s) => (s.kind === 'feed' ? (s.feed.youtube ? 'videos' : 'points') : s.kind === 'api' ? 'points'
  : ['weather', 'calendar', 'commute', 'sports'].includes(s.kind) ? 'glance' : null);

const clone = (x) => JSON.parse(JSON.stringify(x));
export const feedSource = (name, url) => ({ id: uuid(), name, url, enabled: true });
const catalogSource = (name) => feedSource(name, FEED_CATALOG.flatMap((c) => c.feeds).find((f) => f[0] === name)[1]);
export const league = (name, path, provider = 'espn', key = '') => ({ id: uuid(), name, path, enabled: true, provider, key, teams: [] });
export const commuteRoute = (name = '', from = '', to = '') => ({ id: uuid(), name, from, to, mode: 'driving', enabled: true, entity: '' });

export function newSection(kind, overrides = {}) {
  const k = KINDS[kind];
  return { id: uuid(), kind, title: k.label, icon: k.icon, colorHex: k.color, enabled: true, span: 1, maxItems: k.maxItems,
    refreshMinutes: KIND_REFRESH[kind],
    when: clone(WHEN),   // quand la carte s'affiche
    page: '',     // page du tableau de bord (vide = première page)
    column: -1,   // colonne dans la grille ; -1 = pas encore placée à la main (colonne la moins remplie)
    feed: clone(FEED), weather: clone(WEATHER), commute: clone(COMMUTE), sports: clone(SPORTS), api: clone(API),
    releases: clone(RELEASES), calendar: clone(CALENDAR), hass: clone(HASS), stocks: clone(STOCKS), standings: clone(STANDINGS),
    ...(OWN[kind] ? { [kind]: clone(OWN[kind]) } : {}), ...overrides };
}

/** Identifiant de la vidéo dans une adresse YouTube (vidéo, Short ou lien court), ou null. */
export const youtubeVideoID = (url) => /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/.exec(String(url ?? ''))?.[1] ?? null;

// --- YouTube : chaque chaîne a un fil de ses dernières vidéos, sans clé ni compte ---
const YT_FEED = 'https://www.youtube.com/feeds/videos.xml';
/** Adresse du fil d'une chaîne. `videosOnly` : la liste « vidéos » de la chaîne, sans les Shorts ni les directs. */
export const youtubeFeedURL = (channelID, videosOnly = false) => (videosOnly ? `${YT_FEED}?playlist_id=UULF${channelID.slice(2)}` : `${YT_FEED}?channel_id=${channelID}`);
/** Identifiant de chaîne contenu dans l'adresse d'un fil YouTube, ou null. */
export const youtubeChannelID = (url) => /channel_id=(UC[\w-]{22})/.exec(url)?.[1] ?? (/playlist_id=UULF([\w-]{22})/.exec(url) ? `UC${/playlist_id=UULF([\w-]{22})/.exec(url)[1]}` : null);

/** Intervalle par défaut d'une section YouTube, en minutes : une chaîne publie rarement plus d'une vidéo par heure. */
export const YOUTUBE_REFRESH = 60;
/** Section YouTube : des vignettes, les plus récentes d'abord, sur deux colonnes. */
export function youtubeSection() {
  const s = newSection('feed', { title: 'YouTube', icon: 'film.fill', colorHex: '#EF4444', span: 2, maxItems: 8 });
  Object.assign(s.feed, { youtube: true, layout: 'grid', ordering: 'newest', maxAgeHours: 168, showSource: true });
  s.refreshMinutes = YOUTUBE_REFRESH;
  return s;
}

/**
 * Chaînes d'un export Google Takeout (« abonnements.csv » / « subscriptions.csv ») : identifiant, adresse, titre.
 * Renvoie [{ id, name }]. Les lignes qui ne ressemblent pas à une chaîne sont ignorées.
 */
export function parseSubscriptions(text) {
  const channels = new Map();
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const id = /(?:^|,|\/channel\/)(UC[\w-]{22})(?=,|$|")/.exec(line)?.[1];
    if (!id || channels.has(id)) continue;
    // Le titre est la dernière colonne ; il peut être entre guillemets s'il contient une virgule.
    const quoted = /,"((?:[^"]|"")*)"\s*$/.exec(line), plainTitle = /,([^,"]*)\s*$/.exec(line);
    const name = (quoted ? quoted[1].replace(/""/g, '"') : plainTitle?.[1] ?? '').trim();
    channels.set(id, { id, name: /^https?:|^UC[\w-]{22}$/.test(name) || !name ? id : name });
  }
  return [...channels.values()];
}

// --- OPML : le format d'échange des lecteurs de fils ---
const xmlText = (text) => String(text ?? '').replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, (m, dec, hex, name) => {
  try { return name ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[name.toLowerCase()] : String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16)); } catch { return m; }
});
/**
 * Fils d'un fichier OPML, par dossier : [{ name, feeds: [{ name, url }] }] (dossier sans nom : les fils à la racine). Un
 * dossier dans un dossier compte comme un dossier à part. Un fichier qui n'est pas de l'OPML donne une liste vide.
 */
export function parseOPML(text) {
  const folders = new Map(), path = [], seen = new Set(), source = String(text).slice(0, 5e6);
  if (!/<opml[\s>]/i.test(source.slice(0, 5000))) return [];
  const open = /<(\/?)outline(?=[\s/>])/gi;
  for (let m = open.exec(source); m; m = open.exec(source)) {
    // Fin de la balise : le premier « > » hors des guillemets, à une distance raisonnable (un fichier mal formé ne fige rien).
    let end = open.lastIndex, quote = '';
    for (const limit = Math.min(source.length, end + 6000); end < limit; end++) {
      const c = source[end];
      if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c; else if (c === '>' || c === '<') break;
    }
    if (source[end] !== '>') continue;
    const inside = source.slice(open.lastIndex, end), selfClosed = inside.endsWith('/');
    open.lastIndex = end + 1;
    if (m[1]) { path.pop(); continue; }
    const attribute = (name) => xmlText((new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(inside) ?? []).slice(1).find((x) => x !== undefined) ?? '').trim();
    const url = completeURL(attribute('xmlUrl')), name = attribute('title') || attribute('text');
    if (/^https?:\/\//i.test(url) && !seen.has(url)) {
      const folder = path.filter(Boolean).at(-1) ?? '';
      if (!folders.has(folder)) folders.set(folder, []);
      folders.get(folder).push({ name: (name || new URL(url).hostname).slice(0, 80), url });
      seen.add(url);
    }
    if (!selfClosed) path.push(url ? '' : name.slice(0, 40));
  }
  return [...folders].map(([name, feeds]) => ({ name, feeds }));
}
/** Fichier OPML de toutes les sections de fils : un dossier par section. */
export function buildOPML(config) {
  const x = (text) => String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const folders = config.sections.filter((s) => s.kind === 'feed').map((s) => [t(s.title), s.feed.sources.filter((f) => String(f.url).trim())]).filter(([, feeds]) => feeds.length);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>Lookout</title></head>\n  <body>\n${folders.map(([name, feeds]) => `    <outline text="${x(name)}" title="${x(name)}">\n${feeds.map((f) => `      <outline type="rss" text="${x(f.name)}" title="${x(f.name)}" xmlUrl="${x(completeURL(f.url))}"/>\n`).join('')}    </outline>\n`).join('')}  </body>\n</opml>\n`;
}
/** Section faite des fils d'un dossier : une section YouTube si ce ne sont que des chaînes. */
export function sectionFromFeeds(name, feeds, page) {
  const s = feeds.every((f) => youtubeChannelID(f.url)) ? youtubeSection() : newSection('feed', { title: name });
  Object.assign(s, { title: name || s.title, page });
  s.feed.sources = feeds.map((f) => ({ ...feedSource(f.name, f.url), ...(f.page ? { page: true } : {}) }));   // `page` : une page sans fil, suivie par ses liens
  return s;
}

/** Nouvelle section prête à l'emploi pour un type donné. */
export function template(kind) {
  const s = newSection(kind);
  if (kind === 'feed') { s.title = 'Nouveau fil'; s.feed.sources = [catalogSource('Radio-Canada – À la une')]; }
  if (kind === 'commute') s.commute.routes = [commuteRoute('Nouveau trajet')];
  if (kind === 'sports') s.sports.leagues = [league('LNH', 'hockey/nhl')];
  if (kind === 'standings') s.standings.leagues = [league('LNH', 'hockey/nhl')];
  if (kind === 'links') s.links.items = [['Radio-Canada', 'https://ici.radio-canada.ca/'], ['Wikipédia', 'https://fr.wikipedia.org/'], ['GitHub', 'https://github.com/']].map(([name, url]) => linkItem(name, url));
  if (kind === 'mail') s.mail.accounts = [mailAccount()];
  if (kind === 'watch') s.watch.pages = [watchedPage()];
  if (kind === 'wiki') s.wiki.lang = getLang();
  if (kind === 'stocks') s.stocks.symbols = [['S&P/TSX', '^GSPTSE'], ['S&P 500', '^GSPC'], ['USD → CAD', 'USDCAD=X'], ['EUR → CAD', 'EURCAD=X']].map(([name, symbol]) => stockSymbol(symbol, name));
  if (kind === 'api') {
    s.title = 'Hacker News';
    s.icon = 'flame.fill';
    Object.assign(s.api, { url: 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=30', itemsPath: 'hits',
      titlePath: 'title', subtitlePath: 'author', linkPath: 'url', datePath: 'created_at' });
  }
  return s;
}

export function defaultConfig() {
  const news = newSection('feed', { title: 'À la une', span: 2, maxItems: 7 });
  Object.assign(news.feed, { layout: 'headline', showSummary: true,
    sources: ['Radio-Canada – À la une', 'La Presse', 'Le Devoir'].map(catalogSource) });
  const commute = newSection('commute');
  commute.commute.routes = [commuteRoute("Vers l'aéroport", 'Place Ville Marie, Montréal', 'Aéroport Montréal-Trudeau'),
    commuteRoute('Montréal → Québec', 'Montréal, QC', 'Québec, QC')];
  const scores = template('sports');
  scores.title = 'Pointages';
  const tech = newSection('feed', { title: 'Techno', icon: 'cpu.fill', colorHex: '#6366F1', maxItems: 7 });
  tech.feed.sources = ['Numerama', 'MacGeneration', 'The Verge', 'Ars Technica'].map(catalogSource);
  const sportsNews = newSection('feed', { title: 'Sports', icon: 'figure.hockey', colorHex: '#F97316' });
  sportsNews.feed.sources = ['La Presse – Sports', 'Radio-Canada – Sports'].map(catalogSource);
  const world = newSection('feed', { title: 'International', icon: 'globe.europe.africa.fill', colorHex: '#14B8A6' });
  world.feed.sources = ['Le Monde', 'BBC World'].map(catalogSource);
  const economy = newSection('feed', { title: 'Économie', icon: 'chart.line.uptrend.xyaxis', colorHex: '#22C55E', maxItems: 5 });
  economy.feed.sources = ['Radio-Canada – Économie', 'La Presse – Affaires'].map(catalogSource);
  economy.feed.layout = 'compact';
  const hn = template('api');
  hn.feed.layout = 'compact';
  return { version: 1, general: { ...clone(GENERAL), onboarded: false }, pages: [newPage('Accueil')],
    sections: [newSection('weather'), news, commute, scores, tech, sportsNews, world, economy, hn] };
}

/** Une section qu'on ajoute commence par ce que les autres savent déjà : Hydro-Québec, le lieu de la météo. */
export function seedSection(s, config) {
  const own = s.kind === 'hydro' ? s.hydro : s.kind === 'gas' ? s.gas : null;
  if (!own || own.latitude !== null) return s;
  // L'adresse donnée à l'une sert à l'autre ; à défaut, le lieu de la météo.
  const known = config.sections.filter((x) => (x.kind === 'hydro' || x.kind === 'gas') && x[x.kind].latitude !== null).map((x) => x[x.kind])[0]
    ?? config.sections.find((x) => x.kind === 'weather' && inQuebec(x.weather.latitude, x.weather.longitude))?.weather;
  if (known) Object.assign(own, { locationName: known.locationName, latitude: known.latitude, longitude: known.longitude, precise: known.precise === true });
  return s;
}

export const newPage = (name) => ({ id: uuid(), name });
/** Change la place d'une page. Retirée entre-temps sur un autre appareil, elle ne déplace rien. */
export function movePageIn(pages, id, offset) {
  const i = pages.findIndex((p) => p.id === id), j = i + offset;
  if (i >= 0 && pages[j]) [pages[i], pages[j]] = [pages[j], pages[i]];
}
/** Retire une page ; ses sections passent sur la première. Il en reste toujours une. */
export function removePageFrom(config, id) {
  const i = config.pages.findIndex((p) => p.id === id);
  if (i < 0 || config.pages.length < 2) return;
  config.pages.splice(i, 1);
  for (const s of config.sections) if (s.page === id) { s.page = config.pages[0].id; s.column = -1; }
}

/** Ligues d'une section, complétées. La LCF passait par ESPN, qui ne la suit plus : elle passe par son propre fil. */
const leagues = (list) => items(list, () => league('', ''), LIMITS.leagues).map((x) => ({ ...x, teams: Array.isArray(x.teams) ? x.teams : [] }))
  .map((x) => ((x.provider ?? 'espn') === 'espn' && /^\/?football\/cfl\/?$/i.test(String(x.path).trim()) ? { ...x, provider: 'cfl', path: 'cfl' } : x));

/** Complète une configuration (importée ou ancienne) avec les valeurs par défaut manquantes. */
export function normalize(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.sections)) throw new Error(t("Ce fichier n'est pas une configuration Lookout valide."));
  const config = { version: 1, general: { ...GENERAL, ...(input.general ?? {}) }, pages: [], sections: [] };
  delete config.general.openLinksInBackground;   // ancien réglage, sans effet
  // Pages : au moins une, chacune avec un identifiant et un nom.
  const pageIDs = new Set();
  for (const p of Array.isArray(input.pages) ? input.pages : []) {
    if (pageIDs.size >= LIMITS.tabs) break;
    const id = p && typeof p.id === 'string' ? p.id.slice(0, 100) : '';
    if (id && !pageIDs.has(id)) { pageIDs.add(id); config.pages.push({ id, name: String(p.name ?? '').slice(0, 40) }); }
  }
  if (!config.pages.length) { config.pages.push(newPage('Accueil')); pageIDs.add(config.pages[0].id); }
  // Intervalle de mise à jour : toujours une valeur offerte dans les réglages (30 minutes sinon).
  if (!REFRESH_CHOICES.includes(config.general.refreshMinutes)) config.general.refreshMinutes = 30;
  if (!TEXT_SIZES[config.general.textSize]) config.general.textSize = 'normal';
  if (!['bottom', 'top'].includes(config.general.phoneTabs)) config.general.phoneTabs = 'bottom';
  config.general.readerEmail = String(config.general.readerEmail ?? '').trim().slice(0, 200);
  config.general.translateTitles = config.general.translateTitles === true;
  config.general.translateReader = config.general.translateReader === true;
  config.general.translateKeep = [...new Set(Array.isArray(config.general.translateKeep) ? config.general.translateKeep : [])].filter((x) => ['fr', 'en', 'es', 'de', 'it', 'pt'].includes(x));
  if (!['', 'mine', 'all'].includes(config.general.notifyGoals)) config.general.notifyGoals = '';
  config.general.glance = (Array.isArray(config.general.glance) ? config.general.glance : GENERAL.glance).filter((x, i, all) => GLANCE_ITEMS.some(([id]) => id === x) && all.indexOf(x) === i);
  for (const [key, fallback] of [['quietStart', GENERAL.quietStart], ['quietEnd', GENERAL.quietEnd], ['morningTime', GENERAL.morningTime]]) config.general[key] = clockTime(config.general[key], fallback);
  // Recherche web : un moteur offert, et des raccourcis faits d'un mot sans espace ni « ! ».
  config.general.webSearch = config.general.webSearch !== false;
  if (!SEARCH_ENGINES.some(([id]) => id === config.general.searchEngine)) config.general.searchEngine = GENERAL.searchEngine;
  config.general.searchURL = String(config.general.searchURL ?? '').trim().slice(0, 2000);
  config.general.bangs = items(config.general.bangs, () => searchBang(), LIMITS.bangs).map((x) => ({ id: x.id, bang: String(x.bang ?? '').replace(/^!+/, '').replace(/\s+/g, '').toLowerCase().slice(0, 30),
    name: String(x.name ?? '').slice(0, 80), url: String(x.url ?? '').trim().slice(0, 2000) }));
  // Un identifiant répété ne donne pas une seconde copie de la section : une requête minuscule ferait sinon une configuration énorme.
  const sectionIDs = new Set();
  for (const raw of input.sections) {
    if (sectionIDs.size >= LIMITS.sections) break;
    if (!raw || !KINDS[raw.kind]) continue;
    const id = raw.id ? String(raw.id).slice(0, 100) : uuid();
    if (sectionIDs.has(id)) continue;
    sectionIDs.add(id);
    const s = newSection(raw.kind, { ...raw });
    s.id = id;
    // Intervalle absent (configuration d'avant cette option) ou invalide : celui du type de section.
    if (s.refreshMinutes !== 0 && !REFRESH_CHOICES.includes(s.refreshMinutes)) s.refreshMinutes = KIND_REFRESH[s.kind];
    if (!Number.isInteger(s.column) || s.column < -1 || s.column > 3) s.column = -1;
    if (![1, 2, 3, 99].includes(s.span)) s.span = 1;   // largeurs offertes : 1, 2 ou 3 colonnes, ou pleine largeur
    s.when = { ...clone(WHEN), ...(raw.when && typeof raw.when === 'object' ? raw.when : {}) };
    if (!['always', 'useful', 'hours'].includes(s.when.mode) || (s.when.mode === 'useful' && !TELLING_KINDS.has(s.kind))) s.when.mode = 'always';
    for (const key of ['start', 'end']) s.when[key] = clockTime(s.when[key], WHEN[key]);
    s.when.days = weekDays(s.when.days, WHEN.days);
    s.feed = { ...FEED, ...(raw.feed ?? {}) };
    if (!['newest', 'balanced', 'covered'].includes(s.feed.ordering)) s.feed.ordering = FEED.ordering;
    s.feed.sources = items(s.feed.sources, () => feedSource('', ''), LIMITS.feeds);
    s.weather = { ...WEATHER, ...(raw.weather ?? {}) };
    s.weather.places = items(s.weather.places, () => ({ id: uuid(), name: '', latitude: null, longitude: null }), LIMITS.places).filter(placed);
    for (const x of s.weather.places) texts(x, ['name'], 120);
    s.commute = { ...COMMUTE, ...(raw.commute ?? {}) };
    // Service inconnu ou retiré : on revient au service sans clé.
    if (!['osrm', 'tomtom', 'hass'].includes(s.commute.provider)) s.commute.provider = 'osrm';
    for (const key of ['alertStart', 'alertEnd']) s.commute[key] = clockTime(s.commute[key], COMMUTE[key]);
    s.commute.alertDays = weekDays(s.commute.alertDays, COMMUTE.alertDays);
    s.commute.alertExtra = Math.min(60, Math.max(5, Math.round(Number(s.commute.alertExtra)) || COMMUTE.alertExtra));
    s.commute.routes = items(s.commute.routes, () => commuteRoute(), LIMITS.routes);
    s.sports = { ...SPORTS, ...(raw.sports ?? {}) };
    s.sports.leagues = leagues(s.sports.leagues);
    s.api = { ...API, ...(raw.api ?? {}) };
    if (!['CA', 'US', ''].includes(s.sports.tv)) s.sports.tv = SPORTS.tv;
    s.releases = { ...RELEASES, ...(raw.releases ?? {}) };
    s.releases.shows = items(s.releases.shows, () => followedShow(0, ''), LIMITS.shows).filter((x) => Number.isInteger(x.show) && x.show > 0);
    for (const x of s.releases.shows) { texts(x, ['name'], 120); texts(x, ['image'], 500); }
    s.calendar = { ...CALENDAR, ...(raw.calendar ?? {}) };
    if (!REMIND_CHOICES.includes(s.calendar.remind)) s.calendar.remind = 0;
    if (!['list', 'month'].includes(s.calendar.view)) s.calendar.view = 'list';
    texts(s.calendar, ['leaveFrom'], 200);
    s.calendar.weather = s.calendar.weather === true;
    s.calendar.leaveMargin = [0, 5, 10, 15, 20, 30].includes(s.calendar.leaveMargin) ? s.calendar.leaveMargin : 10;
    s.calendar.calendars = (Array.isArray(s.calendar.calendars) ? s.calendar.calendars : []).filter((x) => x && typeof x === 'object').map((x) => ({ ...calendarSource(), ...x }));
    for (const c of s.calendar.calendars) {
      if (!['ics', 'caldav', 'hass'].includes(c.type)) c.type = 'ics';
      texts(c, ['name', 'user', 'home'], 300);
      texts(c, ['url', 'password'], 4000);   // un jeton peut être long
      // Nom et mot de passe tapés dans l'adresse d'un compte : ils vont à leur place, où le mot de passe est gardé secret.
      const typed = c.type === 'caldav' && /^(\w+:\/\/)([^/?#@:]*)(?::([^/?#@]*))?@/.exec(c.url.trim());
      if (typed) {
        const word = (x) => { try { return decodeURIComponent(x); } catch { return x; } };
        c.url = typed[1] + c.url.trim().slice(typed[0].length);
        c.user ||= word(typed[2]);
        c.password ||= word(typed[3] ?? '');
      }
      // Chaque sorte de source n'a que ses champs : un mot de passe ne reste pas derrière un calendrier qui n'en a plus.
      if (c.type !== 'caldav') c.user = c.password = '';
      if (c.type !== 'hass') c.home = '';
      c.only = (c.type === 'ics' || !Array.isArray(c.only) ? [] : c.only).filter((x) => typeof x === 'string' && x).map((x) => x.slice(0, 1000)).slice(0, 60);
    }
    s.standings = { ...STANDINGS, ...(raw.standings ?? {}) };
    s.standings.leagues = leagues(s.standings.leagues);
    if (!['conference', 'division'].includes(s.standings.grouping)) s.standings.grouping = 'conference';
    s.hass = { ...HASS, ...(raw.hass ?? {}) };
    s.hass.entities = (Array.isArray(s.hass.entities) ? s.hass.entities : []).filter((x) => x && typeof x === 'object').map((x) => ({ ...hassEntity(), ...x })).slice(0, LIMITS.entities);
    s.stocks = { ...STOCKS, ...(raw.stocks ?? {}) };
    if (!['', '1d', '1mo'].includes(s.stocks.curve)) s.stocks.curve = '1d';
    s.stocks.symbols = (Array.isArray(s.stocks.symbols) ? s.stocks.symbols : []).filter((x) => x && typeof x === 'object').map((x) => ({ ...stockSymbol(), ...x })).slice(0, LIMITS.symbols);
    ownOptions(s, raw);
    if (!pageIDs.has(s.page)) s.page = config.pages[0].id;   // page inconnue ou supprimée
    config.sections.push(s);
  }
  // Règles automatiques. Celle d'une section disparue ne s'étend pas à tous les fils : elle s'arrête.
  config.general.rules = items(config.general.rules, () => articleRule(), LIMITS.rules).map((r) => ({ id: r.id, words: String(r.words ?? '').slice(0, 300),
    section: typeof r.section === 'string' ? r.section.slice(0, 100) : '', keep: r.keep === true, label: String(r.label ?? '').replace(/\s+/g, ' ').trim().slice(0, 30),
    read: r.read === true, notify: r.notify === true, enabled: r.enabled !== false, created: Number(r.created) || 0 }));
  for (const r of config.general.rules) if (r.section && !sectionIDs.has(r.section)) Object.assign(r, { section: '', enabled: false });
  // Résumé par courriel. Une ancienne carte « Résumé du jour » est convertie en ces réglages, puis disparaît.
  const legacy = input.sections.find((raw) => raw?.kind === 'summary');
  const digest = { ...DIGEST, ...(input.digest && typeof input.digest === 'object' ? input.digest : legacy ? digestFromLegacy(legacy, config.sections) : {}) };
  const known = new Set(config.sections.filter(digestRole).map((x) => x.id));
  digest.sections = [...new Set((Array.isArray(digest.sections) ? digest.sections : []).filter((id) => known.has(id)))];
  digest.time = clockTime(digest.time, DIGEST.time);
  digest.days = weekDays(digest.days, DIGEST.days);
  if (!SUMMARY_MODELS.some(([id]) => id === digest.model)) digest.model = DIGEST.model;
  digest.points = Math.min(10, Math.max(3, Math.round(Number(digest.points)) || DIGEST.points));
  for (const key of ['emailTo', 'anthropicKey', 'focus']) digest[key] = String(digest[key] ?? '').slice(0, 300);
  digest.enabled = Boolean(digest.enabled);
  if (!WEEKLY_MODES.includes(digest.weekly)) digest.weekly = DIGEST.weekly;
  digest.weekDay = Number.isInteger(digest.weekDay) && digest.weekDay >= 0 && digest.weekDay <= 6 ? digest.weekDay : DIGEST.weekDay;
  config.digest = digest;
  const podcast = { ...PODCAST, ...(input.podcast && typeof input.podcast === 'object' ? input.podcast : {}) }, voices = PODCAST_VOICES.map(([name]) => name);
  podcast.voices = [0, 1].map((i) => (voices.includes(podcast.voices?.[i]) ? podcast.voices[i] : PODCAST.voices[i]));
  if (!['duo', 'solo'].includes(podcast.format)) podcast.format = PODCAST.format;
  if (!PODCAST_LENGTHS.includes(podcast.minutes)) podcast.minutes = PODCAST.minutes;
  if (!PODCAST_KEEP.includes(podcast.keepDays)) podcast.keepDays = PODCAST.keepDays;
  podcast.daily = Boolean(podcast.daily);
  config.podcast = { voices: podcast.voices, format: podcast.format, minutes: podcast.minutes, keepDays: podcast.keepDays, daily: podcast.daily };
  const year = { ...YEAR, ...(input.year && typeof input.year === 'object' ? input.year : {}) };
  const categories = [...new Map((Array.isArray(year.categories) ? year.categories : []).map((x) => String(x ?? '').trim().slice(0, 30)).filter(Boolean).map((x) => [fold(x), x])).values()].slice(0, LIMITS.categories);
  config.year = { enabled: Boolean(year.enabled), categories: categories.length ? categories : [...YEAR.categories], count: YEAR_COUNTS.includes(year.count) ? year.count : YEAR.count, claude: year.claude !== false };
  return config;
}

/** Réglages du résumé par courriel tirés d'une ancienne carte « Résumé du jour » (clé, modèle, heure, adresse, sections). */
function digestFromLegacy(legacy, sections) {
  const o = legacy.summary ?? {}, picked = new Set(Array.isArray(o.sections) ? o.sections : []);
  // « Toutes mes sections » : celles qui étaient affichées. Sinon, les sections cochées, plus le coup d'œil.
  const chosen = sections.filter((s) => digestRole(s) && (digestRole(s) === 'glance' ? s.enabled : picked.size ? picked.has(s.id) : s.enabled));
  return { enabled: Boolean(o.email && String(o.emailTo ?? '').trim()), time: o.time, emailTo: o.emailTo, sections: chosen.map((s) => s.id), model: o.model,
    anthropicKey: o.anthropicKey, focus: o.focus, points: legacy.maxItems };
}

/** Un calendrier venu de Home Assistant dépend de la section qu'il désigne : son adresse et son jeton comptent (`sections` : celles du profil). */
const homeOf = (c, sections) => { const home = c.type === 'hass' && c.home ? sections?.find((x) => x.kind === 'hass' && x.id === c.home) : null; return home ? [home.hass.url, home.hass.token] : []; };
/** Empreinte des réglages qui exigent de retélécharger les données (pas la présentation). */
export function fetchSignature(s, units, sections = null) {
  const data = s.kind === 'feed' ? s.feed.sources : s.kind === 'weather' ? [s.weather.latitude, s.weather.longitude, s.weather.showAlerts, s.weather.showAir, s.weather.observed, s.weather.places.map((x) => [x.id, x.latitude, x.longitude])]
    : s.kind === 'commute' ? { ...s.commute, alertOn: undefined, alertStart: undefined, alertEnd: undefined, alertDays: undefined, alertExtra: undefined }
    : s.kind === 'sports' ? [s.sports.leagues.map((l) => [l.id, l.path, l.enabled, l.provider, l.key]), s.sports.showYesterday, s.sports.showUpcoming, s.sports.apiSportsKey,
      s.sports.showStandings, s.sports.leagues.map((l) => l.teams.map((x) => x.id)), s.sports.tv, s.sports.showGoals]
    : s.kind === 'releases' ? { ...s.releases, notifyShows: undefined }
    : s.kind === 'calendar' ? [s.calendar.calendars.map((c) => [c.id, c.url, c.enabled, c.name, c.colorHex, ...(c.type === 'ics' ? [] : [c.type, c.user, c.password, c.home, c.only, ...homeOf(c, sections)])]), s.calendar.days, s.calendar.showEnded, s.calendar.games, s.calendar.leaveFrom, s.calendar.leaveMargin, s.calendar.weather, units]
    : s.kind === 'hass' ? [s.hass.url, s.hass.token, s.hass.entities.map((e) => [e.id, e.entity, e.enabled]), s.hass.showHistory]
    : s.kind === 'standings' ? [s.standings.leagues.map((l) => [l.id, l.name, l.path, l.enabled, l.provider, l.key, l.teams.map((x) => x.id)]), s.standings.showStandings, s.standings.showLeaders, s.standings.showTeams, s.standings.upcoming, s.standings.grouping, s.maxItems]
    : s.kind === 'stocks' ? [s.stocks.symbols.map((x) => [x.id, x.symbol, x.enabled]), s.stocks.curve]
    : s.kind === 'top' ? [s.top.hours, s.top.min, s.top.exclude]
    : s.kind === 'gas' ? [s.gas.latitude, s.gas.longitude, s.gas.radius, s.gas.type, s.gas.sort]
    : s.kind === 'media' ? [s.media.services, s.media.days, s.media.showUpcoming, s.media.showQueue, s.media.showAdded, s.media.showRequests]
    : s.kind === 'photos' ? [s.photos.url, s.photos.key, s.photos.insecure]
    : s.kind === 'metrics' ? [s.metrics.sources, s.metrics.items.map((x) => [x.id, x.source, x.query, x.enabled, x.display])]
    : s.kind === 'links' ? [s.links.check, s.links.items.map((x) => [x.id, x.url, x.enabled, x.check, x.checkURL])]
    : s.kind === 'watch' ? s.watch.pages.map((x) => [x.id, x.url, x.part, x.words, x.enabled])
    : s.kind === 'wiki' ? [s.wiki.lang]
    : s.kind === 'transit' ? [transitSource(s.transit), s.transit.realtimeKey, s.transit.stops.map((x) => [x.stop, x.routes, x.enabled]), s.transit.minutes]
    : s.kind === 'mail' ? [s.mail.accounts, s.mail.letters]
    : s.kind === 'hydro' ? [s.hydro.latitude, s.hydro.longitude, s.hydro.radius, s.hydro.showOutages, s.hydro.showPlanned, s.hydro.offer]
    : LOCAL_KINDS.has(s.kind) ? []
    : [s.api, s.title];
  return JSON.stringify([s.kind, units, data]);
}

/** Gestes de la liste « À lire plus tard » envoyés d'un coup, au plus : le serveur n'en applique pas davantage par demande. */
export const MAX_GESTURES = 300;
/**
 * Le prochain lot de gestes en attente à envoyer : un article ouvert part seul ; les autres ensemble, jusqu'au prochain article
 * ouvert, sans dépasser ce que le serveur applique — la suite part au lot suivant, au lieu d'être tenue pour reçue.
 */
export const nextGestures = (waiting) => (waiting[0]?.opened ? [waiting[0]] : waiting.slice(0, Math.min(MAX_GESTURES, waiting.findIndex((g) => g.opened) >>> 0)));
