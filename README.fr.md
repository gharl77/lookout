# Lookout

[![Image Docker](https://github.com/gharl77/lookout/actions/workflows/docker.yml/badge.svg)](https://github.com/gharl77/lookout/actions/workflows/docker.yml)
![Version](https://img.shields.io/badge/version-2026.12.29-blue)
![Licence](https://img.shields.io/badge/licence-MIT-green)
![Plateformes](https://img.shields.io/badge/plateformes-linux%2Famd64%20%7C%20linux%2Farm64-lightgrey)

*[English](README.md)*

Lookout est un tableau de bord personnel auto-hébergé : actualités, météo, trajets, pointages sportifs, vidéos,
balados, maison, médias, courriels et services sur une seule page. Tout se configure dans l'interface web — les sections, leur
ordre, leur taille, leurs sources — sans rien écrire dans un fichier.

![Le tableau de bord de Lookout](docs/images/fr/tableau-de-bord.jpg)

**Documentation complète :** [guide d'utilisation](docs/fr/guide.md) ·
[guide d'administration](docs/fr/administration.md) · [sources et clés](docs/fr/sources.md)

- Un seul petit conteneur, sans base de données ni dépendance externe
- Multiutilisateur : chaque personne a un profil avec ses propres sections, sources et préférences
- Fonctionne dans n'importe quel navigateur ; sur iPhone, s'ajoute à l'écran d'accueil comme une app, avec les onglets sous le pouce et le glissement d'une page à l'autre
- Thèmes clair et sombre, couleur d'accent, densité et nombre de colonnes réglables
- Plusieurs pages (onglets), disposition par glisser-déposer avec annulation, et pastille sur les articles arrivés depuis votre dernière visite de chaque page
- Suivre un site ou un sujet en collant son adresse ou quelques mots ; importer et exporter ses fils (OPML) ; écouter ses balados
- L'essentiel : les nouvelles dont le plus de médias parlent, tirées de vos propres fils, sans intelligence artificielle ; la couverture complète de chacune, média par média (et, avec une clé Anthropic, ce que chacun ajoute) ; à écouter l'une après l'autre, par la voix de l'appareil
- Infolettres lues comme des articles, sans pixels espions ; pages suivies, pour être prévenu quand un prix ou une disponibilité change ; sites sans fil suivis par la liste d’articles qu’ils publient pour Google Actualités, ou par leurs liens ; règles automatiques qui gardent, marquent comme lu ou annoncent les articles qui contiennent vos mots
- Lecteur d'article intégré (texte, images, écoute, traduction et résumé), recherche dans tous les articles et les agendas, « Demander à Lookout » (une question, une réponse courte tirée de vos propres articles, avec ses sources), liste « À lire plus tard » lisible sans connexion (une page de n'importe quel site s'y garde, même depuis un iPhone), historique de lecture, filtres et mots-clés suivis
- Balado : les articles mis dans sa file sont racontés par deux animateurs ou un seul (Claude écrit le texte, voix Google fr-CA), aussi chaque jour à partir du résumé du jour si on le veut, à écouter dans Lookout ou dans une app de balados par un fil privé ; la semaine en revue (les grandes nouvelles des sept derniers jours) peut aussi arriver par courriel ou en balado
- Agenda (iCal, CalDAV, Home Assistant) au mois, avec rappels, réunions en ligne, ajout de rendez-vous et heure de partir ; Home Assistant en direct (états, commandes, listes, caméras, courbes), Bourse et devises, classements et meneurs de vos ligues, pannes et événements de pointe d'Hydro-Québec
- Transport en commun : les prochains passages à vos arrêts, en temps réel quand la société le publie (STM, OC Transpo, TransLink…) ; Wikipédia du jour ; recherche web avec des raccourcis comme « !yt » ou « !w »
- Liens et état de vos services, mesures (Prometheus, Pi-hole, Portainer, MySpeed), médias (Sonarr, Radarr, Bookshelf, Emby, Jellyfin, Seerr), souvenirs (Immich), images et caméras, notes et listes avec échéances, courriels non lus
- Des cartes qui n'apparaissent que si elles ont quelque chose à dire, ou à certaines heures ; un coup d'œil qui prend ce qui compte dans toutes les pages
- Notifications sur iPhone, iPad, Mac et PC : alertes météo, matchs de vos équipes, nouveaux articles, trajets anormalement longs, pluie qui approche, rendez-vous, buts, grandes nouvelles, échéances, pannes de courant ou de vos services, pages qui changent, résumé du matin, heures calmes ; chaque appareil choisit les siennes, et un journal les garde
- S'ouvre aussitôt, même sans connexion, avec les dernières données reçues ; ce qu'on y fait hors ligne part au retour du réseau
- Versions précédentes de ses réglages, et annulation de chaque suppression
- Connexion par mot de passe ou par clé d'accès (Face ID, Touch ID)
- Serveur MCP : Claude ou un autre assistant lit votre tableau de bord pour vous répondre, et ajoute à vos listes, à votre agenda ou à « À lire plus tard »
- Mode affichage pour un écran mural ou une télé
- Un nouveau profil est accueilli par quelques questions qui préparent son tableau de bord
- Interface bilingue (français / anglais)
- Respectueux des sources : chacune est interrogée au plus une fois par intervalle, peu importe le nombre de rechargements (30 minutes par défaut, 5 pour les pointages et les trajets, réglable par section)

## Sections

| Section | Source | Clé requise |
|---|---|---|
| Fils RSS et balados | N'importe quel fil RSS, Atom ou JSON Feed, trouvé à partir de l'adresse du site ; sujets suivis par Google Actualités et Bing ; filtres par mots-clés et quatre présentations ; catalogue de 24 catégories et plus de 170 fils | Non |
| YouTube | Dernières vidéos de vos chaînes, lues dans Lookout ; liste tenue à la main, importée de Google Takeout ou synchronisée avec un compte Google | Non (identifiant client Google pour la synchronisation) |
| L'essentiel | Vos propres fils : les nouvelles dont le plus de médias parlent, leur couverture complète, à lire ou à écouter | Non (clé Anthropic pour comparer les médias) |
| Wikipédia du jour | L'image du jour, l'article du jour, les événements de pareille date, les plus lus, en six langues | Non |
| Météo | [Open-Meteo](https://open-meteo.com) et le modèle canadien (relève : MET Norway), conditions mesurées et bulletin d'Environnement Canada, plusieurs lieux, avec les quantités, les deux prochaines heures, la qualité de l'air, les alertes et le radar d'Environnement Canada | Non |
| Trajets | OSRM, TomTom (circulation en direct) ou capteur Home Assistant, avec l'état des routes (Québec 511) et une alerte quand un trajet est anormalement long | TomTom seulement |
| Transport en commun | Les prochains passages à vos arrêts, d'après l'horaire GTFS de la société (STM, exo, STL, RTL, RTC, OC Transpo, TTC, TransLink ou une autre), corrigé par son temps réel quand elle le publie | Clé gratuite pour le temps réel de la STM, d'OC Transpo et de TransLink |
| Essence | Les prix à la pompe autour d'un lieu (Régie de l'énergie du Québec) | Non |
| Pointages | ESPN, HockeyTech (LHJMQ, LPHF, OHL, WHL, LAH), cfl.ca (LCF), API-Sports — choix des équipes par ligue, classement, matchs en direct mis à jour chaque minute, chaîne de télé et marqueurs de la LNH | API-Sports seulement |
| Classements et statistiques | ESPN, HockeyTech, cfl.ca — classements, course aux séries, meneurs, fiche de vos équipes | Non |
| Agenda | L'adresse iCal de vos calendriers (Google, iCloud, Outlook, fichiers `.ics`), un compte CalDAV (iCloud, Nextcloud, Stalwart…) ou les calendriers de Home Assistant ; les matchs de vos équipes | Mot de passe d'application pour CalDAV |
| Home Assistant | États en direct, commandes, listes de tâches, caméras et courbes des entités de votre choix | Jeton de votre Home Assistant |
| Bourse et devises | Yahoo Finance, avec la courbe de la séance ou du mois | Non |
| Hydro-Québec | Pannes autour d'une adresse, interruptions planifiées, événements de pointe (données ouvertes) | Non |
| API JSON | N'importe quelle API qui renvoie une liste, par chemin de champs | Selon l'API |
| Sorties | Séries suivies et nouvelles saisons (TVmaze), films en salle ou à venir (TMDB) | TMDB seulement |
| Médias | Sonarr, Radarr, Bookshelf, Emby, Jellyfin, Seerr : ce qui arrive, ce qui se télécharge, ce qui vient d'être ajouté, ce qui est demandé | Clé d'API de chacun |
| Souvenirs | Immich : vos photos prises un jour comme aujourd'hui, les années passées | Clé d'API |
| Mesures | Prometheus (une ou plusieurs machines), Pi-hole, Portainer, MySpeed ou une API JSON : chiffres, jauges, courbes, seuils | Selon la source |
| Recherche web | Une boîte vers le moteur de votre choix (DuckDuckGo, Google, SearXNG…), avec des raccourcis comme « !yt » ou « !w », et les vôtres | Non |
| Liens et services | Vos adresses favorites, avec l'état de chaque service et de son certificat | Non |
| Pages suivies | Ce qui apparaît ou disparaît d'une page web, ou d'une partie de la page (un prix, une disponibilité), avec notification | Non |
| Images et caméras | Toute image qui se met à jour : webcam, caméra du réseau local, carte | Non |
| Notes et listes | Une note libre ou une liste à cocher, à réordonner, avec échéances et rappels, sur tous vos appareils | Non |
| Courriels non lus | Vos boîtes IMAP ou JMAP, en lecture seule ; un dossier d'infolettres se lit comme un fil, dans le lecteur | Mot de passe d'application |
| L'année | Les moments marquants de chaque mois, gardés d'année en année et rangés par catégorie (Québec, Canada, Monde, Sport ou les vôtres) ; choisis par Claude, ou selon la couverture sans clé | Facultative |
| Résumé par courriel | L'essentiel de vos pages et sections chaque matin, plus une semaine en revue chaque semaine, par Claude (API d'Anthropic) ; se règle dans les réglages, sans carte | Oui, payante à l'usage |

## Démarrage rapide

### Docker Compose (recommandé)

```yaml
services:
  lookout:
    image: ghcr.io/gharl77/lookout:latest
    container_name: lookout
    restart: unless-stopped
    ports:
      - "8765:8080"
    environment:
      TZ: America/Toronto
      # LOOKOUT_PASSWORD: changez-moi   # facultatif : exiger un mot de passe (utilisateur « lookout »)
    volumes:
      - ./data:/data
```

```bash
mkdir -p data && sudo chown 1000:1000 data
docker compose up -d
```

### Ligne de commande Docker

```bash
docker run -d \
  --name lookout \
  --restart unless-stopped \
  -p 8765:8080 \
  -e TZ=America/Toronto \
  -v /chemin/vers/lookout/data:/data \
  ghcr.io/gharl77/lookout:latest
```

Ouvrez ensuite `http://<ip-du-serveur>:8765`, créez le compte administrateur, puis répondez aux quelques
questions d'accueil ou cliquez sur l'engrenage pour configurer vos sections.

## Paramètres

### Ports

| Conteneur | Description |
|---|---|
| `8080` | Interface web et API |

### Volumes

| Chemin dans le conteneur | Description |
|---|---|
| `/data` | Comptes, sessions, clés partagées et un dossier par profil (réglages, articles lus et gardés, historique, abonnements aux notifications). Détail dans le [guide d'administration](docs/fr/administration.md#ce-que-contient-le-dossier-de-données) |

### Variables d'environnement

| Variable | Défaut | Description |
|---|---|---|
| `TZ` | `Etc/UTC` | Fuseau horaire, qui détermine ce qu'est « aujourd'hui » pour les pointages (ex. `America/Toronto`) |
| `LOOKOUT_PASSWORD` | *(aucun)* | Barrière supplémentaire facultative devant tout le reste (authentification HTTP Basic), en plus des comptes |
| `LOOKOUT_USER` | `lookout` | Nom d'utilisateur associé à `LOOKOUT_PASSWORD` |
| `LOOKOUT_CONTACT` | adresse du projet | Contact (adresse `mailto:` ou `https:`) annoncé aux services de notifications lors d'un envoi |
| `LOOKOUT_BACKUP_DIR` | *(aucun)* | Second dossier où chaque sauvegarde de la nuit est recopiée (autre disque, partage réseau) ; à monter comme volume |
| `PORT` | `8080` | Port d'écoute du serveur dans le conteneur |

## Comptes et profils

Lookout est multiutilisateur. À la première ouverture, il demande de créer le compte **administrateur** (nom et
mot de passe). Par la suite, seuls les administrateurs peuvent créer des comptes.

- **Profils** : l'administrateur en crée un par personne (Réglages → Profils), à partir des réglages de départ
  ou en copie d'un autre profil. Il peut aussi réinitialiser un mot de passe, remplacer les réglages d'un profil
  par une copie de ceux d'un autre, ou le supprimer. Chacun modifie ses propres sections, sources et préférences.
- **Rester connecté** : une fois connecté sur un appareil, on le reste — malgré les redémarrages et les mises à
  jour — jusqu'à ce qu'on déconnecte cet appareil, qu'il ne serve plus depuis six mois, ou que le mot de passe change.
  Chacun voit ses appareils et peut les déconnecter un à un. Les formulaires sont standards : le
  navigateur ou le gestionnaire de mots de passe peut enregistrer le mot de passe. En HTTPS, une clé d'accès (Face ID,
  Touch ID) le remplace.
- **Les mots de passe** sont enregistrés hachés (scrypt), jamais en clair. Les sessions utilisent un témoin `HttpOnly`.
  Un mot de passe donné par un administrateur est provisoire : la personne choisit le sien à sa connexion suivante.
- **Les administrateurs** peuvent aussi voir qui est en ligne, ouvrir le tableau de bord d'un autre profil en
  lecture seule, envoyer une copie d'une de leurs sections à d'autres profils (menu ⋯ de la carte) et fournir des
  **clés d'API partagées** (TomTom, API-Sports, TMDB, Anthropic), utilisées par les profils qui n'ont pas la leur.
  La clé Anthropic, seule facturée à l'usage, n'est offerte qu'aux profils qu'ils choisissent, avec un modèle
  plafond et un suivi de la dépense par profil. Un onglet liste les sources en panne de tous les profils ; un autre cache les
  noms à l'écran de connexion et prévient d'une nouvelle version.
- **Sauvegarde complète** (Réglages → Sauvegarde) : un seul fichier avec tous les comptes, les réglages de chaque
  profil et les clés d'API, à restaurer sur le même serveur ou sur une installation neuve. Gardez-le en lieu sûr :
  il contient les clés. Une sauvegarde automatique est aussi écrite chaque nuit dans `data/backups/` (quatorze
  jours gardés), et recopiée dans un second dossier si vous en donnez un (`LOOKOUT_BACKUP_DIR`).
- **Créez l'administrateur dès l'installation.** Tant qu'il n'existe pas, la première personne qui ouvre la page
  peut le créer.

## Utilisateur et permissions

Le conteneur tourne avec l'UID/GID `1000:1000` et doit pouvoir écrire dans `/data`.

- **Dossier de l'hôte** (comme ci-dessus) : créez-le d'abord et rendez-le accessible à cet utilisateur — `sudo chown 1000:1000 /chemin/vers/lookout/data`. Si le dossier n'existe pas, Docker le crée au nom de `root` et le conteneur s'arrête avec un message « ne peut pas écrire dans /data ».
- **Autre utilisateur** : ajoutez `user: "UID:GID"` au fichier compose (ou `--user UID:GID`) et donnez-lui le dossier.
- **Volume nommé** : fonctionne sans réglage.

## Étiquettes d'image

| Étiquette | Description |
|---|---|
| `latest` | Dernière construction de la branche `main` |
| `2026.12.29` | Une version précise |
| `test` | Branche de développement, pour essayer avant une version |

Les images sont construites pour `linux/amd64` et `linux/arm64`.

Les versions sont numérotées `année.mois.numéro` : `2026.11.1` est la première version de novembre 2026.
Voir les [notes de version](CHANGELOG.md).

## Mise à jour

```bash
docker compose pull && docker compose up -d
```

Dans Portainer : ouvrez le stack et choisissez **Re-pull image and redeploy**.

## Sauvegarde

Tout se trouve dans le volume `/data` : copiez ce dossier pour tout sauvegarder. Un administrateur peut aussi
télécharger toute l'installation dans un seul fichier (**Réglages → Sauvegarde**), et chacun peut exporter sa
propre configuration, sans les clés (**Réglages → Mes données → Exporter**). Voir le
[guide d'administration](docs/fr/administration.md#sauvegarde-et-restauration).

## Sécurité

Lookout est prévu pour un réseau domestique. Chaque profil est protégé par son mot de passe, mais utilisez
HTTPS (par un proxy inverse) si le réseau n'est pas entièrement de confiance : sans lui, les mots de passe
circulent en clair. Le HTTPS est aussi nécessaire aux notifications, aux clés d'accès, à la lecture hors connexion et à la
connexion Google.

Les clés d'API et les jetons que vous entrez sont en écriture seule : le serveur ne les renvoie jamais au
navigateur (l'interface affiche un masque à la place) et ils sont absents des fichiers exportés. Ils sont
enregistrés en clair dans `config.json` : protégez le dossier `/data` comme tout fichier contenant des secrets.

- Ne l'exposez pas directement sur Internet ; passez par un VPN ou un proxy inverse avec HTTPS.
- Les proxys qui mettent les fichiers statiques en cache (comme l'option « Cache Assets » de Nginx Proxy Manager) ne posent pas de problème : les fichiers de l'interface sont servis à une adresse qui change à chaque version.

## Exemple renforcé

Le conteneur n'a besoin d'aucun privilège et peut tourner avec un système de fichiers en lecture seule :

```yaml
services:
  lookout:
    image: ghcr.io/gharl77/lookout:latest
    container_name: lookout
    restart: unless-stopped
    user: "1000:1000"
    ports:
      - "8765:8080"
    environment:
      TZ: America/Toronto
    volumes:
      - ./data:/data
    read_only: true
    security_opt:
      - no-new-privileges:true
    cap_drop:
      - ALL
```

## Construire à partir des sources

Node.js 22 ou plus récent, aucune dépendance à installer.

```bash
git clone https://github.com/gharl77/lookout.git
cd lookout
PORT=8080 node server.js        # exécution locale, données dans ./data
docker build -t lookout .       # ou construire l'image
```

Les textes de l'interface sont en français dans le code ; `public/i18n.js` contient leur traduction anglaise.

Chaque construction est testée avant la publication de l'image : tests unitaires (`npm test`), interface dans un vrai
navigateur (`node scripts/ui-test.mjs`, avec Chrome), installation neuve avec les réglages par défaut, installation
renforcée en lecture seule, et dossier de données inaccessible. Les vérifications d'une installation se lancent sur
n'importe quelle instance neuve avec `node scripts/smoke-test.mjs http://localhost:8080`. L'image `latest` est
reconstruite chaque semaine sur une base à jour.

## Licence

[MIT](LICENSE). Les icônes de `public/icons.js` viennent de [Phosphor Icons](https://phosphoricons.com), aussi sous licence MIT.

## Avertissement

Projet personnel. ESPN, HockeyTech, cfl.ca et les fils publics de YouTube et de Google Actualités sont des interfaces non
documentées, qui peuvent changer sans préavis. Les données et leurs licences sont nommées dans
[Sources et clés](docs/fr/sources.md#avertissement) et dans l'application (*Réglages → À propos*). Le résumé par courriel envoie les titres de vos fils à Anthropic. Respectez les conditions d'utilisation de chaque service que vous branchez.
