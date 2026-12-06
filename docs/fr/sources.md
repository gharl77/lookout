# Sources et clés

*[English](../en/sources.md) · [Retour au sommaire](../README.md)*

D'où viennent les données de chaque section, ce qui demande une clé, et comment l'obtenir.

## Vue d'ensemble

| Section | Service | Clé | Coût |
|---|---|---|---|
| Fils RSS, balados | Le site de chaque fil | Aucune | Gratuit |
| Sujet suivi | Google Actualités et Bing Actualités (fils publics) | Aucune | Gratuit |
| YouTube | Fils publics de chaque chaîne | Aucune | Gratuit |
| YouTube, synchronisation | API YouTube (Google) | Identifiant client Google (administrateur) | Gratuit |
| Pages sans fil, plans de site pour Google Actualités, pages suivies | Les pages que vous donnez | Aucune | Gratuit |
| Wikipédia du jour | API de Wikimedia (le fil du jour de Wikipédia) | Aucune | Gratuit |
| Météo, qualité de l'air | Open-Meteo ; MET Norway en relève | Aucune | Gratuit |
| Conditions mesurées, bulletin, alertes et radar | Environnement Canada ; carte de Ressources naturelles Canada | Aucune | Gratuit |
| Recherche de lieux | Open-Meteo (GeoNames), Zippopotam (codes postaux), OpenStreetMap | Aucune | Gratuit |
| Trajets | OSRM | Aucune | Gratuit |
| Trajets | TomTom | Clé | Forfait gratuit |
| Trajets | Home Assistant | Adresse et jeton | Le vôtre |
| Trajets, état des routes | Québec 511 (ministère des Transports) | Aucune | Gratuit |
| Transport en commun, horaire | L'horaire GTFS publié par la société (STM, exo, STL, RTL, RTC, OC Transpo, TTC, TransLink ou une autre) | Aucune | Gratuit |
| Transport en commun, temps réel | Le temps réel GTFS-realtime de la société, quand elle en publie un | Clé gratuite pour la STM, OC Transpo et TransLink | Gratuit |
| Essence | Régie de l'énergie du Québec | Aucune | Gratuit |
| Pointages | ESPN, HockeyTech, cfl.ca (LCF) ; l'API publique de la LNH pour les chaînes et les marqueurs | Aucune | Gratuit |
| Pointages | API-Sports | Clé | Forfait gratuit : 100 requêtes par jour et par sport |
| Classements et statistiques | ESPN, HockeyTech, cfl.ca | Aucune | Gratuit |
| Agenda | L'adresse iCal de chaque calendrier | Aucune | Gratuit |
| Agenda | Votre serveur CalDAV | Mot de passe d'application ou jeton | Le vôtre |
| Agenda | Votre propre Home Assistant | Celle d'une section Home Assistant | Le vôtre |
| Home Assistant | Votre propre Home Assistant | Adresse et jeton d'accès longue durée | Le vôtre |
| Bourse et devises | Yahoo Finance (service sans garantie) | Aucune | Gratuit |
| Hydro-Québec | Données ouvertes d'Hydro-Québec | Aucune | Gratuit |
| Sorties, séries et séries suivies | TVmaze | Aucune | Gratuit |
| Sorties, films | TMDB | Clé | Gratuit |
| Balados, recherche par nom | Annuaire d'Apple (iTunes) | Aucune | Gratuit |
| Médias | Vos propres Sonarr, Radarr, Bookshelf, Emby, Jellyfin, Seerr | Clé d'API de chacun | Le vôtre |
| Souvenirs | Votre propre Immich | Clé d'API | Le vôtre |
| Mesures | Vos propres Prometheus, Pi-hole, Portainer, MySpeed, ou une API JSON | Selon la source | Le vôtre |
| Agenda, *Partez à* | OpenStreetMap, puis OSRM ou TomTom | Aucune, ou celle de TomTom | Gratuit |
| Liens et services | Les adresses que vous donnez | Aucune | Gratuit |
| Images et caméras | Les adresses que vous donnez | Aucune | Gratuit |
| Courriels non lus, infolettres | Votre serveur de courriel (IMAP ou JMAP) ; les images d'une infolettre, chez son expéditeur | Mot de passe d'application ou jeton | Le vôtre |
| Recherche web | Le moteur de votre choix, ouvert par votre navigateur | Aucune | Gratuit |
| Résumé par courriel, résumé et traduction d'article, comparaison des médias | API d'Anthropic (Claude) | Clé | **Payant à l'usage** |
| API JSON | L'API de votre choix | Selon l'API | Selon l'API |

Une clé se saisit dans les réglages de la section. Un administrateur peut aussi la fournir une fois pour tous
les profils (voir le [guide d'administration](administration.md#clés-partagées)). Dans tous les cas, elle
n'est plus affichée une fois enregistrée.

## Obtenir chaque clé

### TomTom

1. Créez un compte sur `developer.tomtom.com`.
2. Une clé est créée d'office dans votre tableau de bord : copiez-la.
3. Dans la section Trajets, choisissez le service *TomTom* et collez la clé.

### API-Sports

1. Créez un compte sur `dashboard.api-football.com`.
2. Copiez la clé de votre tableau de bord.
3. Dans la section Pointages, collez-la sous *API-Sports*, puis *Ajouter une ligue → Rechercher une ligue…*.

Le forfait gratuit permet 100 requêtes par jour et par sport. Lookout met les réponses en cache pour le
respecter, et ne passe pas ces ligues à la mise à jour chaque minute pendant un match.

### TMDB

1. Créez un compte sur `themoviedb.org`.
2. Dans *Paramètres → API*, demandez une clé (usage personnel).
3. Collez la clé courte (v3) ou le jeton long (v4) dans la section Sorties.

Ce produit utilise l'API de TMDB mais n'est ni approuvé ni certifié par TMDB.

### Transport en commun

L'horaire ne demande aucune clé. Le temps réel de trois sociétés de la liste en demande une, gratuite :

| Société | Où obtenir la clé |
|---|---|
| STM | [Portail des développeurs de la STM](https://portail.developpeurs.stm.info/) : un compte, puis une clé pour son API GTFS-realtime |
| OC Transpo | [Page des développeurs d'OC Transpo](https://www.octranspo.com/en/plan-your-trip/travel-tools/developers) : un abonnement à son API GTFS-realtime |
| TransLink | [Ressources pour les développeurs de TransLink](https://www.translink.ca/about-us/doing-business-with-translink/app-developer-resources/gtfs/gtfs-realtime) |

Collez-la dans *Clé du temps réel* ; le lien *Obtenir une clé* de la section mène à la bonne page. Les autres sociétés de la liste ne
publient pas de temps réel ouvert : la carte montre leur horaire prévu.

Pour une *Autre société*, son site de données ouvertes donne d'ordinaire l'adresse de son horaire GTFS (un `.zip`) ; la
[Mobility Database](https://mobilitydatabase.org/) en recense des milliers, avec leur temps réel. Si ce temps réel demande une clé,
donnez le nom de l'en-tête qui la porte (`x-api-key`, par exemple), ou écrivez `{key}` à sa place dans l'adresse. La clé ne part que
vers l'adresse du temps réel, et ne suit pas une redirection vers un autre serveur.

### Anthropic

1. Créez un compte sur `platform.claude.com` et ajoutez un moyen de paiement.
2. Dans *Settings → API keys*, créez une clé.
3. Collez-la dans *Réglages → Résumé par courriel*.

| Modèle | Usage |
|---|---|
| Claude Opus 5.5 | Par défaut ; le plus capable |
| Claude Sonnet 5.5 | Environ deux fois moins cher |
| Claude Haiku 5.5 | Le plus économique |

Un résumé avec Opus 5.5 coûte quelques cents. Lookout n'en demande un nouveau que si les titres ont changé,
et jamais plus d'une fois par heure et par section. La même clé sert au résumé et à la traduction d'un article, et à la comparaison des
médias d'une nouvelle de *L'essentiel*.

### Home Assistant

1. Dans Home Assistant, installez une intégration de temps de trajet (*Waze Travel Time* ou *Google Maps*).
2. Dans votre profil Home Assistant, créez un *jeton d'accès longue durée*.
3. Dans la section Trajets, choisissez *Home Assistant*, donnez l'adresse, le jeton, et pour chaque trajet le
   nom de l'entité (par exemple `sensor.waze_travail`).

### Calendriers CalDAV

Utilisez toujours un **mot de passe d'application** (ou un jeton), jamais le mot de passe principal du compte.

| Fournisseur | Serveur | Où créer le mot de passe |
|---|---|---|
| iCloud | `caldav.icloud.com` | `account.apple.com` → Connexion et sécurité → Mots de passe pour application |
| Nextcloud | L'adresse de votre Nextcloud | Paramètres → Sécurité → Appareils et sessions |
| Stalwart | L'adresse de votre serveur | Un mot de passe d'application, ou un jeton (laissez *Utilisateur* vide) |
| Fastmail | `caldav.fastmail.com` | Réglages → Confidentialité et sécurité → Mots de passe d'application |
| Radicale, Baïkal, Synology… | L'adresse du serveur, avec son chemin s'il en a un | Selon le serveur |

L'adresse d'un seul calendrier convient aussi. Le serveur doit accepter la connexion *Basic* ou par jeton. Google Agenda et
Microsoft 365 n'acceptent pas de mot de passe : ajoutez leurs calendriers par leur adresse iCal.

### Courriels non lus

Utilisez toujours un **mot de passe d'application** (ou un jeton), jamais le mot de passe principal du compte : il se révoque
sans toucher au reste.

| Fournisseur | Serveur | Où créer le mot de passe |
|---|---|---|
| Gmail | IMAP, `imap.gmail.com` | Compte Google → Sécurité → Validation en deux étapes → Mots de passe des applications |
| iCloud | IMAP, `imap.mail.me.com` | `account.apple.com` → Connexion et sécurité → Mots de passe pour application |
| Fastmail | JMAP, `https://api.fastmail.com` | Réglages → Confidentialité et sécurité → Jetons d'API (lecture du courriel) |
| Stalwart, autre serveur JMAP | JMAP, l'adresse de votre serveur | Un jeton, ou l'utilisateur et un mot de passe d'application |
| Autre fournisseur | IMAP, le serveur qu'il indique (port 993, TLS) ; `imap.exemple.com:143` remplit aussi le port | Selon le fournisseur |

Outlook.com et Microsoft 365 n'acceptent plus de mot de passe en IMAP : ils ne peuvent pas être lus ainsi. Laissez
*Utilisateur* vide pour un jeton JMAP.

### Médias, souvenirs et mesures

| Service | Adresse habituelle | Où trouver la clé |
|---|---|---|
| Sonarr, Radarr | `http://nas:8989`, `http://nas:7878` | Settings → General → API Key |
| Bookshelf (Readarr) | `http://nas:8787` | Settings → General → API Key |
| Emby | `http://nas:8096` | Réglages → Clés d'API |
| Jellyfin | `http://nas:8096` | Tableau de bord → Clés d'API |
| Seerr (Overseerr, Jellyseerr) | `http://nas:5055` | Paramètres → Général |
| Immich | `http://nas:2283` | Paramètres du compte → Clés d'API ; droits `memory.read`, `asset.read`, `asset.view` |
| Prometheus | `http://nas:9090` | Aucune, d'ordinaire ; sinon un jeton, ou `nom:motdepasse` |
| Pi-hole | `http://nas` | Le mot de passe de l'interface, ou mieux, un *mot de passe d'application* (Settings → Web interface / API) |
| Portainer | `https://nas:9443` | My account → Access tokens. Le certificat est d'ordinaire fait maison : cochez *Accepter un certificat non reconnu* |
| MySpeed | `http://nas:5216` | Aucune ; son mot de passe, s'il en a un |

Lookout ne fait que lire. Une clé ne part que vers l'adresse qui l'a acceptée, et ne suit pas une redirection vers un autre serveur ; si
vous changez l'adresse, ressaisissez-la. Dans un
conteneur, l'adresse est celle que le serveur de Lookout peut joindre (`http://sonarr:8989` sur le même réseau Docker) ; l'adresse à
ouvrir d'un clic, celle de votre navigateur.

### Google (abonnements YouTube)

C'est l'administrateur qui crée l'identifiant client : voir le
[guide d'administration](administration.md#connexion-google-pour-youtube).

## Exporter ses abonnements YouTube (Google Takeout)

Sans connexion Google, vous pouvez reprendre tous vos abonnements d'un coup.

1. Ouvrez `takeout.google.com`, connecté au compte que vous utilisez sur YouTube.
2. Cliquez *Tout désélectionner*.
3. Tout en bas, cochez *YouTube et YouTube Music*.
4. Sur cette ligne, cliquez *Toutes les données YouTube incluses*, puis *Tout désélectionner*, et cochez
   seulement *abonnements*.
5. *Étape suivante*, puis *Créer une exportation*. Google envoie un courriel quand l'archive est prête.
6. Dans l'archive : *Takeout → YouTube et YouTube Music → abonnements → abonnements.csv*.
7. Dans la section YouTube : *Importer mes abonnements…*.

La liste ne suit pas vos futurs abonnements : ajoutez une nouvelle chaîne à la main, ou réimportez le fichier.

## Le catalogue de fils

*Suggestions*, dans une section de fils, propose 24 catégories :

Actualités · International · Politique · Économie · Techno · Intelligence artificielle · Science · Espace ·
Santé · Environnement · Sports · Culture · Films · Séries et télé · Musique · Livres · Jeux vidéo · Auto ·
Cuisine · Voyage · Maison et art de vivre · Photo et design · Humour · Balados

Chaque fil a été vérifié avec le lecteur de Lookout au moment de son ajout. Un site peut changer d'adresse
ensuite : la rubrique *État des sources* le signale à l'administrateur.

N'importe quel autre fil RSS, Atom ou JSON Feed se colle par son adresse. Celle d'un site suffit le plus souvent : Lookout
lit sa page d'accueil, y trouve le fil annoncé, et essaie à défaut les adresses habituelles.

## API JSON

Pour afficher une liste tirée d'une API qui renvoie du JSON.

| Champ | Rôle | Exemple |
|---|---|---|
| Adresse | L'appel à faire | `https://hn.algolia.com/api/v1/search?tags=front_page` |
| En-têtes | Un par ligne, `Nom: valeur` ; les valeurs sont masquées une fois enregistrées | `Authorization: Bearer …` |
| Chemin de la liste | Où se trouve le tableau dans la réponse | `hits` |
| Titre | Champ du titre dans chaque élément | `title` |
| Sous-titre | Facultatif | `author` ou `author.name` |
| Lien | Facultatif | `url` |
| Date | Facultatif | `created_at` |
| Image | Facultatif | `thumbnail.url` |

Un chemin descend dans les objets avec des points : `data.items`, `author.name`.

## Fréquence des requêtes

Lookout ménage les sources.

- Chaque section a un intervalle ; une source n'est pas redemandée avant, quel que soit le nombre de
  rechargements ou de profils qui la regardent.
- *Mettre à jour maintenant* force une demande, au plus une fois par minute.
- Après une erreur, un nouvel essai a lieu deux minutes plus tard (quinze pour le résumé).
- Home Assistant *en direct* est redemandé toutes les 30 secondes, et seulement tant qu'une page l'affiche. Une image l'est au
  rythme choisi, dans les mêmes conditions.
- L'état des services surveillés est vérifié à l'intervalle de leur section ; les pages suivies et les pages sans fil sont relues au
  leur.
- L'horaire d'une société de transport est téléchargé une fois, puis revérifié une fois par jour : il n'est téléchargé de nouveau que
  s'il a changé, et un seul horaire se prépare à la fois. Son temps réel est demandé au plus deux fois par minute, pour tous les
  profils, et seulement quand une carte l'affiche.
- Wikipédia du jour est redemandé au plus une fois l'heure, et peu après minuit.
- Le coup d'œil demande, à leur intervalle, l'agenda, les pointages de vos équipes, Hydro-Québec et les services des autres pages.
  Une carte réglée *à certaines heures* n'est pas demandée le reste du temps.
- La liste de la Régie de l'énergie est téléchargée au plus une fois toutes les dix minutes, pour tous les profils ; les chantiers de
  Québec 511, aux trente minutes.
- Un mot de passe de courriel ou de calendrier, un jeton Home Assistant ou la clé d'un service de la maison, refusé n'est pas présenté de nouveau avant une heure, pour ne pas faire
  bannir votre serveur ; *Mettre à jour maintenant* l'essaie tout de suite. Une panne passagère du serveur de courriel n'est pas un
  refus.
- Une boîte qui ne finit pas de répondre est abandonnée après 45 secondes, jusqu'à la fois suivante.
- Au plus huit requêtes sortantes à la fois ; la maison (Home Assistant, caméras) a sa propre file, et n'attend pas derrière vos fils.
- Un site qui dit limiter ses demandes est laissé en paix le temps qu'il demande, puis interrogé une demande à la fois (Google
  Actualités, Bing et Reddit le sont d'emblée). Ses derniers articles restent affichés.
- Avec les notifications, le serveur surveille aussi vos sections quand la page est fermée, par le même cache :
  la météo à son intervalle (aux dix minutes pour la pluie qui approche), les pointages seulement quand un match suivi approche ou
  est en cours, les trajets pendant les heures de leur alerte.
- Une fois par jour, GitHub est interrogé sur la dernière version de Lookout (*Réglages → Serveur* pour l'arrêter).
- Après un redémarrage, les dernières données sont reprises du disque : rien n'est redemandé avant l'heure.

## Avertissement

ESPN, HockeyTech, cfl.ca, l'API de la LNH, l'annuaire d'Apple et les fils publics de YouTube, de Google Actualités et de Bing Actualités sont des interfaces non
documentées, qui peuvent changer sans préavis ; ceux de Bing sont offerts pour un usage personnel. Les données d'Open-Meteo et de MET
Norway sont sous licence CC BY 4.0, celles de Québec 511 aussi, celles d'OpenStreetMap sous licence ODbL, celles de TVmaze sous licence CC BY-SA. Les textes de Wikipédia sont
sous licence CC BY-SA ; ses images, sous la leur. Chaque société de transport publie son horaire et son temps réel sous ses propres
conditions. Celles
d'Hydro-Québec sont données à titre indicatif ; les événements de pointe sont sous licence CC BY-NC 4.0 (usage non commercial). Respectez les conditions d'utilisation de chaque service que vous branchez.
