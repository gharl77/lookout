# Guide d'utilisation

*[English](../en/guide.md) · [Retour au sommaire](../README.md)*

Ce guide décrit tout ce qu'on peut faire dans Lookout une fois connecté. Pour l'installation, les comptes et
la sauvegarde, voir le [guide d'administration](administration.md) ; pour les services externes et leurs clés,
voir [Sources et clés](sources.md).

## Sommaire

- [Première connexion](#première-connexion)
- [Le tableau de bord](#le-tableau-de-bord)
- [Organiser les cartes](#organiser-les-cartes)
- [Les types de section](#les-types-de-section)
- [Lire les articles](#lire-les-articles)
- [Recherche](#recherche)
- [À lire plus tard](#à-lire-plus-tard)
- [Balado](#balado)
- [Historique de lecture](#historique-de-lecture)
- [Règles automatiques](#règles-automatiques)
- [Résumé par courriel](#résumé-par-courriel)
- [Notifications](#notifications)
- [L'année](#lannée)
- [Widget pour l'iPhone](#widget-pour-liphone)
- [Assistant (MCP)](#assistant-mcp)
- [Mode affichage](#mode-affichage)
- [Les réglages](#les-réglages)
- [Raccourcis clavier](#raccourcis-clavier)
- [Sans connexion](#sans-connexion)
- [Sur iPhone et iPad](#sur-iphone-et-ipad)

## Première connexion

Un administrateur vous crée un profil et vous donne un nom et un mot de passe **provisoire**. À votre première
connexion, Lookout vous demande de choisir votre propre mot de passe : l'administrateur ne le connaît pas.

![Choix du mot de passe à la première connexion](../images/fr/mot-de-passe-provisoire.jpg)

Si votre profil est tout neuf, quelques questions préparent ensuite votre tableau de bord :

![Questions d'accueil : prénom et ville](../images/fr/accueil-1.jpg)

1. votre prénom et la ville de votre météo ;
2. les sujets qui vous intéressent (chacun devient une section de fils) ;
3. les ligues sportives que vous suivez ;
4. vos équipes dans ces ligues.

![Questions d'accueil : le choix des sujets](../images/fr/accueil-2.jpg)

Vous pouvez passer ces questions à tout moment. Tout ce qu'elles règlent reste modifiable dans les réglages.

Une fois connecté sur un appareil, vous le restez, même après un redémarrage ou une mise à jour du serveur,
jusqu'à ce que vous le déconnectiez ou que votre mot de passe change. Un appareil dont vous ne vous servez plus depuis
six mois est déconnecté de lui-même.

*Réglages → Mon compte* montre vos appareils connectés : déconnectez-en un (téléphone perdu, ordinateur prêté), ou tous
les autres d'un coup. Mot de passe oublié : un administrateur peut vous en donner un nouveau.

**Clé d'accès.** *Réglages → Mon compte → Ajouter une clé d'accès* permet ensuite de se connecter avec Face ID, Touch ID ou
le code de l'appareil, sans mot de passe. Le mot de passe reste valable. Il faut ouvrir Lookout par une adresse en HTTPS, et
une clé d'accès ne sert qu'à l'adresse où elle a été créée. Le serveur n'en garde que la partie publique. Un nouveau mot de
passe donné par un administrateur retire les clés d'accès du profil.

![La rubrique Mon compte](../images/fr/reglages-compte.jpg)

## Le tableau de bord

![Le tableau de bord](../images/fr/tableau-de-bord.jpg)

- **En haut à gauche** : le logo, puis l'heure de la dernière mise à jour et celle de la prochaine.
- **En haut à droite**, dans l'ordre : *À lire plus tard* (visible dès qu'un article est gardé), *Tout marquer comme lu*, *Tout
  voir*, *Rechercher*, *Actualiser*, *Organiser*, *Réglages*, et la pastille de votre compte. Sur un téléphone, la barre ne garde
  que l'essentiel : le reste se trouve dans le menu de la pastille.
- **Message d'accueil** : la date, « Bonjour » avec votre prénom, et un *coup d'œil*.
- **Coup d'œil** : des puces qui disent ce qui compte en ce moment, tirées de toutes vos pages : la météo, le premier trajet de la page
  affichée, le prochain rendez-vous (ou l'heure de partir), le match d'une équipe suivie, un événement de pointe, une panne de
  courant, un service qui ne répond pas, les échéances du jour. Un clic mène à la carte. *Réglages → Général* choisit lesquelles.
- **Onglets de pages**, s'il y a plus d'une page. Sur un téléphone, ils restent au bas de l'écran, sous le pouce, et un glissement
  de côté passe d'une page à l'autre (*Réglages → Apparence → Sur un téléphone* pour les remettre en haut ou arrêter le glissement).
- **Les cartes** : une par section.

Les heures relatives (« il y a 5 min »), les heures d'arrivée et « Auj. » avancent d'eux-mêmes, entre deux mises à jour. Le
nombre d'articles nouveaux s'affiche dans le titre de l'onglet. Ajoutée à l'écran d'accueil ou au Dock, l'icône de Lookout porte
celui des notifications reçues depuis la dernière ouverture (*Réglages → Notifications*).

À l'ouverture, Lookout montre aussitôt ce que l'appareil a gardé de la fois précédente, puis le met à jour.

Chaque carte a deux boutons dans son en-tête : la flèche circulaire met à jour cette seule section, et `⋯`
ouvre son menu :

| Entrée du menu | Effet |
|---|---|
| Replier, Déplier | Ne garde que l'en-tête de la carte, sur cet appareil |
| Mettre à jour maintenant | Redemande les données de la section (au plus une fois par minute) |
| Tout voir | Pour les sections d'articles : tous leurs articles, dans une fenêtre |
| Tout marquer comme lu | Pour les sections d'articles |
| Largeur | 1, 2 ou 3 colonnes, ou pleine largeur |
| Configurer… | Ouvre les réglages de cette section |
| Déplacer vers la page | S'il y a plusieurs pages |
| Envoyer à un profil… | Administrateurs seulement : dépose une copie chez un autre profil |
| Masquer | Retire la carte sans supprimer la section |

![Le menu d'une carte](../images/fr/menu-carte.jpg)

La pastille du compte donne accès aux *Notifications* (un point rouge en signale de nouvelles), à l'*Historique*, à *Mon compte*, au
*Mode affichage*, aux *Profils* (administrateurs) et à la déconnexion.

## Organiser les cartes

- **À la souris** : glissez une carte par son en-tête, à tout moment. Une ligne indique où elle se posera.
- **Au doigt** : touchez d'abord *Organiser*, puis glissez.
- Chaque carte garde la colonne où vous la déposez : les autres ne bougent pas.
- Après un déplacement, un masquage ou un changement de largeur, un bandeau propose d'**annuler** pendant
  quelques secondes.

![Le mode Organiser](../images/fr/organiser.jpg)

### Le mode Organiser

Le bouton *Organiser* de la barre du haut ouvre tout ce qu'il faut pour composer le tableau de bord sans
passer par les réglages.

**Ajouter une section**

- Une palette montre les types de section, YouTube, *Site ou sujet…* (voir [Suivre un site ou un
  sujet](#suivre-un-site-ou-un-sujet)), et sous *Fils par catégorie* les 24 catégories de fils prêtes à l'emploi.
- **Un clic** ajoute la section à la page affichée.
- **À la souris**, glissez plutôt la tuile sur la page : un trait montre où la carte se posera.
- Un bandeau propose ensuite *Configurer…* et *Annuler*. L'engrenage de la carte ouvre aussi ses réglages.

**Créer et gérer les pages**

- Les onglets des pages sont toujours visibles dans ce mode, même s'il n'y en a qu'une.
- *+ Page* crée une page vide, que vous nommez aussitôt, ou une **page déjà garnie** : Matin, Actualités,
  Sports, Maison, Serveur, Cinéma et séries, Techno, Culture, Vidéos.
- **Double-cliquez** un onglet pour le renommer ; **glissez-le** pour changer l'ordre des pages.
- Le bouton `⋯` à côté de l'onglet actif offre *Renommer*, *Déplacer à gauche ou à droite* et *Supprimer la
  page*. Les sections d'une page supprimée passent sur une autre page.

**Changer une carte de page**

- Glissez la carte par son en-tête et **déposez-la sur l'onglet** de la page voulue.
- Déposée sur *+ Page*, elle part sur une nouvelle page.
- Le menu de la carte offre la même chose sous *Déplacer vers la page*.

*Réorganiser automatiquement* replace les cartes de la page dans les colonnes les moins remplies. Chaque
action s'annule depuis le bandeau du bas pendant quelques secondes.

Le nombre de colonnes suit la largeur de l'écran, ou se fixe dans *Réglages → Apparence*. Sur un écran étroit,
tout passe sur une colonne.

### Des cartes au bon moment

Chaque section a un réglage *Quand l'afficher* :

- **Toujours** ;
- **Quand elle a quelque chose à dire** : une alerte ou de la pluie qui approche (météo), un incident ou un retard (trajets), un match
  de vos équipes aujourd'hui (pointages), un rendez-vous d'ici demain (agenda), une panne (Hydro-Québec, services), une fuite ou une
  porte ouverte (Home Assistant), un message non lu, un élément à faire, une mesure qui passe un seuil… ;
- **À certaines heures**, les jours choisis : les trajets le matin en semaine, par exemple.

Une ligne au bas de la page (« 2 cartes en attente ») permet de les voir quand même. En mode *Organiser*, tout est affiché, avec la
condition de chaque carte. Une carte dont vous vous servez ne disparaît pas sous vos doigts.

## Les types de section

*Ajouter une section* propose vingt-quatre types, plus trois raccourcis : *YouTube*, *Suivre un site ou un sujet…* et *Fils par
catégorie…*.

Partout où l'on donne une adresse, `https://` peut être omis. Les recherches et les mots-clés ne tiennent compte ni des
accents, ni de la forme des apostrophes : « quebec » trouve « Québec ».

### Fils RSS

Des articles tirés d'un ou plusieurs fils RSS, Atom ou JSON Feed.

- **Sources** : collez l'adresse d'un site, Lookout trouve son fil ; ou choisissez dans *Suggestions* (24 catégories, plus de
  170 fils vérifiés, dont Noovo Info, Le Soleil, Le Journal de Québec, CTV News, la Gazette, le Toronto Star et le National
  Post dans *Actualités*). L'ordre des sources sert à alterner les articles. Un fil qui donne ses heures avec le mauvais
  fuseau (quelques heures d'avance) est remis à l'heure, et un article daté de plus de deux jours plus tard perd sa date.
- **Présentation** : *Liste*, *À la une* (premier article en grand), *Vignettes* ou *Titres seulement*.
- **Ordre** : les plus récents d'abord ; en alternant entre les sources, pour qu'un fil très actif ne prenne pas toute la place ; ou
  *les plus couvertes d'abord*, les nouvelles dont le plus de médias de la page parlent.
- **Affichage** : images, résumé, nom de la source, heure de publication.
- **Filtres** : âge maximal, mots obligatoires, mots exclus, mots mis en évidence. Les mots se séparent par des
  virgules et sont cherchés dans le titre et le résumé, sans tenir compte des accents. Un mot de trois lettres ou moins doit
  être entier (« IA » ne trouve pas « social ») ; un plus long compte dès le début d'un mot (« tarif » trouve « tarifs » et
  « tarifaire »). Entre guillemets, le mot exact.
- **Notifications** : *Notifier les nouveaux articles* (voir [Notifications](#notifications)).
- **Importer un OPML…** : reprend les fils d'un autre lecteur dans cette section. Pour en faire plusieurs sections, une par
  dossier, passez plutôt par *Réglages → Mes données*.

![Réglages d'une section de fils](../images/fr/reglages-fils.jpg)

*Fils par catégorie…* crée d'un coup une section prête à l'emploi pour un sujet (Films, Séries et télé,
Culture, Science, Jeux vidéo, etc.), avec trois sources dans la langue de l'interface.

### L'essentiel

Les nouvelles dont le plus de médias parlent, tirées de toutes vos sections de fils. Les titres sont regroupés par événement ; une
nouvelle compte selon le nombre de médias qui la reprennent, et vieillit avec le temps. Tout se fait sur votre serveur, sans
intelligence artificielle ni service.

![La carte L'essentiel](../images/fr/l-essentiel.jpg)

- Chaque nouvelle dit combien de médias en parlent, et en nomme quelques-uns : un clic sur un nom ouvre son article.
- **Couverture complète** : le nombre de médias (ou *Couverture complète*, dans le menu `⋯` de la nouvelle) montre tous les
  articles qui en parlent, rangés par média, chacun avec l'heure de son premier article. *Tout lire ici* les ouvre dans le lecteur,
  d'un média à l'autre. Avec une clé Anthropic, *Comparer les médias* lit en entier un article par média (huit au plus) et demande à
  Claude ce que tous rapportent, ce que chacun ajoute et où ils divergent. La réponse dit combien d'articles ont pu être lus en
  entier, et se vérifie dans les articles. Chaque comparaison est facturée à l'usage, quelques cents au plus ; elle n'est pas refaite
  tant que les articles ne changent pas.
- **Écouter les nouvelles** (menu `⋯` de la carte) : la voix de l'appareil lit les nouvelles l'une après l'autre — le titre, ce
  qu'en dit le fil et combien de médias en parlent — dans une barre au bas de la page : précédente, pause, suivante, arrêt. La
  nouvelle lue est marquée sur la carte. Tout se fait dans le navigateur. Une carte de fils s'écoute de la même façon.
- **Période** : de 6 à 48 heures. **Médias qu'il faut** : de deux à six. Deux fils d'un même média n'en font qu'un.
- **Fils pris en compte** : tous, sauf ceux que vous décochez. Les filtres de chaque section comptent aussi ; les vidéos et les
  balados n'en font pas partie.
- **Notification**, au choix : quand trois médias ou plus parlent d'une même nouvelle.
- Lire une nouvelle ici la marque comme lue dans tous les fils d'où elle vient.

### Suivre un site ou un sujet

![Plusieurs fils trouvés à une adresse](../images/fr/site-ou-sujet.jpg)

*Suivre un site ou un sujet…* crée une section à partir de ce que vous tapez :

| Ce que vous donnez | Ce que Lookout suit |
|---|---|
| L'adresse d'un site (`ledevoir.com`) | Son fil, ou ses fils s'il en a plusieurs : cochez ceux que vous voulez |
| L'adresse d'un fil | Ce fil (RSS, Atom ou JSON Feed) |
| Un site sans fil qui publie la liste de ses articles pour Google Actualités (`tvasports.ca`) | Cette liste, lue comme un fil |
| Une page sans fil (la rubrique d'un site qui n'en publie pas) | Ses liens d'articles, si vous choisissez *Suivre ses liens* |
| Un compte Mastodon ou Bluesky, un sous-forum Reddit | Ses publications |
| Un dépôt GitHub | Ses versions |
| Une chaîne, une vidéo ou une liste de lecture YouTube | Les vidéos de la chaîne ou de la liste |
| Un balado (adresse de son site, de son fil ou d'Apple Podcasts) | Ses épisodes |
| Le nom d'un balado (« Moteur de recherche », « balado science ») | Le balado, trouvé dans l'annuaire d'Apple |
| Quelques mots (« Canadiens de Montréal ») | Les nouvelles de la semaine sur ce sujet, par Google Actualités et Bing Actualités |

Beaucoup de journaux sans fil publient quand même, pour Google Actualités, la liste de leurs articles récents (un « plan de site »,
souvent annoncé dans leur `robots.txt`). Lookout la cherche quand un site n'a pas de fil : elle donne le vrai titre et l'heure de
parution de chaque article. Une page sans fil est relue à l'intervalle de la section, comme un fil : chacun de ses liens vers un
article en devient un, daté du moment où Lookout l'a vu paraître. Ces deux sources ne donnent ni image ni résumé : Lookout prend
ceux de la page de l'article, quelques articles à la fois, et ils paraissent à la lecture suivante.

Le fil de certains sites est servi avec des heures de retard (TVA Nouvelles) : quand leur liste pour Google Actualités a des articles
nettement plus récents, Lookout la propose aussi, sous le nom « (en continu) ». Cochez les deux : un même article donné par deux
sources d'une section n'en fait qu'un, qui paraît à temps grâce à la liste et reçoit son résumé du fil. Dans *Suggestions*, TVA Nouvelles
amène sa liste en continu d'elle-même. Le même champ sert à ajouter une source à une section de fils. Les fils de commentaires et les fils vides ne sont proposés que
faute de mieux, et un nom qui ressemble à une adresse (« Node.js ») donne les nouvelles sur ce sujet. Certains sites n'ont pas
de fil, ou refusent d'être lus par un serveur ; Reddit limite souvent les demandes. Lookout le dit, et le fil peut être ajouté
quand même : il sera lu dès que le site l'acceptera. Un site qui ne répond plus garde ses derniers articles dans la carte pendant
une journée.

Google Actualités ne donne pas l'adresse des articles, mais celle d'une redirection : Lookout la retrouve par le titre quand il le
peut, et *Lire ici* fonctionne alors comme ailleurs.

### Balados

Un épisode s'écoute dans Lookout : le bouton ▶ de l'article ouvre un lecteur au bas de la page, qui continue d'un onglet à
l'autre. Il recule de 15 secondes, avance de 30, change de vitesse, et reprend où vous en étiez sur cet appareil. Le casque,
l'écran verrouillé et les touches du clavier le commandent aussi. Un balado reste une source de fil comme une autre : la
catégorie *Balados* en propose, et le nom ou l'adresse de n'importe quel autre convient.

### YouTube

Les dernières vidéos de vos chaînes, en vignettes. Aucune clé n'est nécessaire.

![Une section YouTube](../images/fr/youtube.jpg)

- **Ajouter une chaîne** : collez son adresse (`youtube.com/@nom`), son `@nom`, ou le lien d'une de ses vidéos. Une liste de
  lecture publique convient aussi.
- **Importer mes abonnements…** : reprend toutes vos chaînes d'un coup à partir d'un fichier de Google Takeout.
  Le bouton `i` donne la marche à suivre.
- **Compte Google** : si l'administrateur l'a configuré, *Relier mon compte Google* tient la liste à jour
  d'après vos abonnements, une fois par jour. Lookout ne demande que la lecture de vos abonnements. Dans ce
  mode, les chaînes ajoutées à la main qui ne font pas partie de vos abonnements sont retirées à chaque
  synchronisation.
- **Lire les vidéos dans Lookout** : un clic ouvre la vidéo par-dessus le tableau de bord. `Cmd`-clic ou
  `Ctrl`-clic l'ouvre sur youtube.com.
- **Masquer les Shorts et les directs**.

### Wikipédia du jour

Ce que Wikipédia met en avant sur sa page d'accueil, dans la langue choisie (français, anglais, espagnol, allemand, italien ou
portugais) : l'image du jour, l'article du jour, les événements de pareille date et, au choix, les articles les plus lus la veille
et ce qui est dans l'actualité. Un clic ouvre la page sur Wikipédia.

- La carte se renouvelle chaque jour peu après minuit, heure du serveur. Chaque rubrique se coche à part ; *Lignes par rubrique*
  règle combien d'événements ou d'articles chacune montre.
- L'article du jour n'existe qu'en anglais et en allemand. Les plus lus sont ceux de la veille, tels quels, sans tri.
- Les textes et les images restent sur Wikipédia et Wikimedia Commons, sous leurs licences ; aucune clé n'est nécessaire.

### Météo

![Une section météo](../images/fr/meteo.jpg)

Conditions actuelles, prévisions horaires et quotidiennes pour un lieu, par Open-Meteo. S'il ne répond pas, celles de MET
Norway prennent la relève ; la carte le dit. Au Canada, les températures prévues sont la moyenne de son modèle et du modèle canadien :
elles se trompent moins à deux.

- **Conditions mesurées** (au Canada) : la température est celle que mesure la station d'Environnement Canada la plus proche, avec
  l'heure de la mesure et l'écart avec hier à la même heure. Sans mesure récente à moins de 45 km, c'est celle du modèle.
- **Autres lieux** : jusqu'à six, en une ligne chacun dans la même carte. Un toucher montre leurs prévisions.
- **Bulletin** (au Canada) : le texte des prévisions d'Environnement Canada, et les normales de saison.
- **Lieu** : une ville, un village, un code postal ou des coordonnées (`46.81, -71.21`). « Ste-Adèle » et
  « Sainte-Adèle » trouvent la même ville.
- **Alertes** : au Canada, celles d'Environnement Canada s'affichent en tête de carte, avec leur couleur (jaune, orange,
  rouge), leurs conséquences et la certitude de la prévision. Si leur service tarde ou ne répond pas, les prévisions ne
  l'attendent pas et les dernières alertes connues restent affichées jusqu'à leur fin.
- **Détails** : ressenti, vent et rafales, humidité, soleil, indice UV, qualité de l'air.
- **Quantités** : neige et pluie attendues, par jour et dans les 24 prochaines heures ; les deux, une journée qui les mêle.
- **Courbe** des températures, dans la bande des heures.
- **Deux prochaines heures** : quand la pluie ou la neige tombe ou approche, un petit graphique dit quand et combien, par quart
  d'heure. *La pluie ou la neige approche* envoie aussi une notification, de dix à cinquante minutes d'avance.
- **Radar** (au Canada) : les précipitations de la dernière heure autour du lieu, animées, sur une carte. Elles viennent
  d'Environnement Canada, la carte de Ressources naturelles Canada.
- **Options** : conditions mesurées, écart avec hier, alertes, détails, qualité de l'air, quantités, deux prochaines heures, radar,
  bulletin, courbe, nombre d'heures et de jours ; notifier aussi les alertes des autres lieux.

### Trajets

Temps de parcours pour un ou plusieurs trajets (départ, destination, mode de déplacement).

| Service | Circulation en direct | Clé |
|---|---|---|
| OSRM | Non | Aucune |
| TomTom | Oui | Clé gratuite |
| Home Assistant | Selon votre capteur (Waze, Google Maps) | Adresse et jeton de votre Home Assistant |

**État des routes** (au Québec) : ce que Québec 511 signale sur le trajet — chaussée enneigée ou glacée, fermeture, entrave majeure d'un
chantier. Ce qui croise le trajet sans en faire partie n'y est pas.

**Alerte.** Avec TomTom ou Home Assistant, *Me prévenir d'un trajet anormalement long* surveille vos trajets les jours et aux
heures choisis, et envoie une notification s'ils dépassent leur durée habituelle d'au moins 5 à 30 minutes ; au plus une par
trajet et par jour. TomTom donne la durée habituelle de ce jour et de cette heure ; avec Home Assistant, Lookout l'apprend en
quelques jours.

### Transport en commun

Les prochains passages aux arrêts de votre choix : pour chaque ligne et chaque direction, les trois prochains départs, en minutes.
Au survol, chaque départ donne son heure.

![La carte Transport en commun](../images/fr/transport.jpg)

- **Société** : STM (Montréal), exo (trains de banlieue), STL (Laval), RTL (Longueuil), RTC (Québec), OC Transpo (Ottawa), TTC
  (Toronto), TransLink (Vancouver), ou *Autre société* : l'adresse de son horaire GTFS (une archive `.zip`, souvent dans ses données
  ouvertes) et, si elle en publie un, de son temps réel (GTFS-realtime).
- **Horaire** : Lookout télécharge l'horaire que la société publie, le revérifie chaque jour et calcule lui-même les prochains
  passages, sans service intermédiaire. La première fois, sa préparation peut prendre une minute ou deux : la carte le dit. Si la
  société laisse son horaire prendre fin sans en publier un nouveau, la carte le dit aussi.
- **Temps réel** : quand la société publie ses prédictions, elles corrigent l'horaire. Un départ en vert est donné en temps réel
  (retard ou avance compris) ; un départ barré est annulé. La STM, OC Transpo et TransLink demandent une clé gratuite (voir
  [Sources et clés](sources.md#transport-en-commun)) ; sans clé, la carte montre l'horaire prévu. Avec le temps réel, elle se met à jour
  chaque minute.
- **Arrêts** : *Choisir des arrêts…* cherche par nom, par rue ou par le numéro affiché à l'arrêt ; huit arrêts au plus. Un arrêt
  d'autobus ne sert souvent qu'une direction : choisissez celui du côté de la rue où vous montez. Une station de métro réunit tous
  ses quais. *Lignes à garder* (« 24, 51 ») n'en montre que certaines ; chaque arrêt peut porter le nom de votre choix.
- **Regarder jusqu'à** : de 30 minutes à 3 heures. *Lignes par arrêt* règle combien de lignes chaque arrêt montre.

### Essence

Les prix à la pompe autour d'un lieu, tels que les stations du Québec les déclarent à la Régie de l'énergie. Aucune clé n'est
nécessaire.

- **Lieu** et **rayon** (de 2 à 50 km), **carburant** (ordinaire, super, diesel), **ordre** (le moins cher ou le plus proche d'abord).
- La moyenne du rayon, et son écart avec la veille.
- **Notification**, au choix : quand un prix passe sous le seuil que vous donnez.
- La liste de toute la province est téléchargée, et le tri se fait sur votre serveur : la Régie ne reçoit pas votre adresse.

### Pointages sportifs

Résultats, matchs en cours et à venir, classement.

- **Ligues** : ESPN (LNH, NFL, NBA, MLB, MLS, etc., ou toute autre ligue par son chemin), HockeyTech
  (LHJMQ, LPHF, OHL, WHL, LAH), cfl.ca (LCF), API-Sports (avec clé).
- **Équipes** : pour chaque ligue, *Toutes les équipes* ou seulement celles que vous suivez.
- **Chaîne de télé** : celle du Canada ou des États-Unis, sous chaque match. Celles de la LNH viennent de la ligue ; pour les autres,
  ce sont celles que donne la source.
- **Marqueurs** (LNH) : qui a compté, sous les matchs de vos équipes.
- **Buts** : une notification à chaque but de vos équipes, ou de leurs matchs (*Réglages → Notifications*).
- Les matchs en cours passent d'abord. Un match commencé la veille reste affiché jusqu'à sa fin, même après minuit, et les
  résultats de la soirée jusqu'à 6 h.
- Pendant un match d'une équipe suivie, la section se met à jour chaque minute. Les résultats d'hier, les matchs de
  demain et les classements sont redemandés moins souvent, sauf avec *Mettre à jour maintenant*.

### API JSON

Une liste tirée de n'importe quelle API qui renvoie du JSON. Vous indiquez l'adresse, les en-têtes éventuels
et le chemin des champs (liste, titre, sous-titre, lien, date, image). Voir [Sources et clés](sources.md#api-json).

### Agenda

![Les détails d'un rendez-vous](../images/fr/rendez-vous.jpg)

Les prochains événements d'un ou plusieurs calendriers, regroupés par jour.

- **Par son adresse** : collez l'adresse iCal d'un calendrier (Google Agenda, iCloud, Outlook, ou tout fichier `.ics`). Le bouton
  `i` indique où la trouver. Elle donne accès à tout le calendrier : elle est gardée sur le serveur et n'est plus affichée une fois
  enregistrée.
- **Compte CalDAV** (iCloud, Nextcloud, Stalwart, Fastmail, Radicale, Synology…) : le serveur, votre nom et un *mot de passe
  d'application* ou un jeton (voir [Sources et clés](sources.md#calendriers-caldav)). Les calendriers restent privés, avec leur nom
  et leur couleur ; prenez-les tous ou choisissez-les. Le mot de passe reste sur le serveur et ne sert qu'à celui qui l'a accepté.
- **Home Assistant** : ses calendriers, par la connexion d'une de vos sections Home Assistant.
- **Ajouter** un rendez-vous, par le bouton de la carte : avec un compte CalDAV (où vous avez le droit d'écrire) ou un calendrier local
  de Home Assistant. Tapez « Dentiste mardi 14 h » : la date et l'heure sont reconnues. Un bandeau permet de l'enlever. Lookout ne
  modifie jamais un calendrier autrement, et l'option se désactive.
- **Mois** : la vue du mois, dans une fenêtre, ou dans la carte si vous le choisissez.
- **Matchs de mes équipes** : ceux des équipes choisies dans vos sections *Pointages*, avec la chaîne de télé.
- **Partez à** : donnez votre adresse de départ, et l'heure de partir s'affiche pour les rendez-vous qui ont un lieu, avec une
  notification à cette heure-là. Ces adresses sont alors envoyées à OpenStreetMap et au service d'itinéraires (TomTom si vous en avez la
  clé, sinon OSRM). Sans adresse de départ, rien n'est envoyé.
- **Météo aux rendez-vous** : pour un rendez-vous des trois prochains jours qui a un lieu, le temps prévu à cet endroit et à l'heure du
  rendez-vous (« 12° · 70 % de risque de pluie »). Éteinte au départ : le lieu des rendez-vous est alors envoyé à Open-Meteo et à OpenStreetMap
  pour être situé. Un lieu introuvable, une salle virtuelle ou une adresse web n'a pas de météo.
- **Détails** : un clic sur un événement montre l'heure, le calendrier, le lieu (sur une carte), la description et ses liens.
- **Rejoindre** : une réunion en ligne (Meet, Zoom, Teams, Webex, FaceTime, Jitsi…) se rejoint d'un bouton, de dix minutes avant le
  début jusqu'à la fin.
- **Rappels** : une notification de 5 à 60 minutes avant chaque rendez-vous, sauf ceux d'une journée entière.
- **Affichage** : période (d'aujourd'hui à 30 jours), lieu, événements d'aujourd'hui déjà terminés.
- Les événements répétés (y compris « le deuxième lundi d'octobre » ou « le dernier jour ouvrable du mois »), les
  exceptions, les dates ajoutées, les journées entières et les fuseaux d'Outlook sont pris en compte.
- *Mettre à jour maintenant* redemande le calendrier à son service.

### Home Assistant

![Classements, Home Assistant et agenda](../images/fr/maison.jpg)

L'état des entités de votre choix : températures, portes, lumières, aspirateur, consommation…

- **Connexion** : l'adresse de Home Assistant et un **jeton d'accès longue durée** (dans Home Assistant : votre
  profil → *Sécurité* → *Jetons d'accès de longue durée*). Le jeton reste sur le serveur de Lookout et n'est
  plus affiché une fois enregistré. Il ne sert qu'au serveur qui l'a accepté : si vous changez l'adresse,
  ressaisissez-le.
- **Entités** : *Choisir des entités…* cherche parmi celles de Home Assistant ; Lookout ne lit que celles que
  vous cochez, dans l'ordre que vous leur donnez. Chacune peut recevoir un nom d'affichage.
- **En direct** : les états se mettent à jour toutes les 30 secondes tant que la page est à l'écran.
- **Courbe** : celle des dernières 24 heures, pour les capteurs qui donnent une valeur avec son unité.
- **Caméras** : leur image s'affiche dans la carte, et en grand d'un clic. Elle passe par le serveur de Lookout.
- **Commandes** : un interrupteur pour les lumières (avec leur intensité), les prises, les ventilateurs (avec leur vitesse) et
  les interrupteurs virtuels ; la consigne et le mode des thermostats ; ouvrir, arrêter et fermer les stores ; démarrer, mettre
  en pause et renvoyer à sa base un aspirateur ; lecture, pause et volume d'un lecteur multimédia ; les valeurs et les choix ;
  un bouton pour les scènes, les scripts et les automatisations. L'option se désactive ; les serrures et les alarmes ne peuvent
  jamais être actionnées depuis Lookout.
- **Listes de tâches** (`todo.…`) : leurs éléments, à cocher, à ajouter et à retirer dans la carte si la liste le permet.
- **À surveiller** : une fuite, de la fumée, du monoxyde de carbone, un sabotage ou un danger signalé par un détecteur
  s'affiche en rouge.
- Le serveur de Lookout doit pouvoir joindre Home Assistant (même réseau, ou adresse publique).

### Classements et statistiques

Le classement complet de vos ligues et leurs meneurs, dans une carte à onglets.

- **Ligues** : les mêmes que pour les pointages, côté ESPN (LNH, NFL, NBA, MLB, MLS, soccer européen),
  HockeyTech (LHJMQ, LPHF, OHL, WHL, LAH) et cfl.ca (LCF, sans les meneurs). Avec plusieurs ligues, la carte offre un onglet
  par ligue.
- **Mes équipes** : choisissez-les pour chaque ligue, par le bouton *Toutes les équipes* à droite de son nom ;
  elles sont mises en évidence dans le classement et chez les meneurs. Si vous n'en choisissez aucune, celles
  de la même ligue dans vos sections *Pointages* sont reprises.
- **Classement** : par association ou par division (ligues ESPN qui en ont), avec la fiche, les points, le
  différentiel, les dix derniers matchs et la séquence. *Seulement les groupes de mes équipes* raccourcit la
  carte. Sur une carte étroite, les colonnes secondaires sont masquées.
- **Course aux séries** : dans le classement par association, un trait marque la limite des séries, et une
  ligne donne l'écart en points de vos équipes (hockey et soccer). Elle suit le classement de la source, sans
  tous les critères de bris d'égalité.
- **Mes équipes** : un onglet avec, pour chaque équipe suivie (six au plus par ligue), ses 5 ou 10 prochains
  matchs, ses cinq derniers résultats et ses meilleurs joueurs.
- **Meneurs** : les meilleurs joueurs par catégorie (points, buts, passes et gardiens au hockey ; verges et
  touchés au football ; points, rebonds et passes au basketball ; moyenne, circuits et lanceurs au baseball).
  Le nombre par catégorie se règle de 1 à 10. Non offert pour le soccer.
- Les ligues API-Sports ne sont pas offertes ici.

### Bourse et devises

Le cours de titres, d'indices et de paires de devises, avec la variation du jour et une courbe : celle de la séance, ou du dernier mois.

- *Rechercher un titre…* trouve un symbole par le nom de l'entreprise ; *Suggestions* propose les grands
  indices et les devises courantes.
- Les symboles sont ceux de Yahoo Finance : `SHOP.TO` (Bourse de Toronto), `USDCAD=X` (devises), `^GSPTSE`
  (indice).
- Les cours sont souvent différés d'une quinzaine de minutes et donnés à titre indicatif.

### Hydro-Québec

Les pannes autour d'un lieu, les interruptions planifiées et les événements de pointe, d'après les données ouvertes
d'Hydro-Québec. Aucune clé n'est nécessaire.

- **Lieu** : une adresse complète, une ville ou un code postal, et un rayon d'un à cinquante kilomètres. Avec une adresse complète,
  Lookout dit aussi si elle se trouve dans la zone touchée (approximative). L'adresse est cherchée une fois dans OpenStreetMap, puis
  reste sur votre serveur : Hydro-Québec n'en reçoit rien.
- **Pannes** : nombre de clients, cause, début, rétablissement prévu, et où en est l'équipe.
- **Interruptions planifiées** : date et heures, et la date de remise prévue.
- **Événements de pointe** : ceux de l'offre à laquelle vous êtes inscrit (crédit hivernal, tarif Flex D…), de décembre à mars.
  L'avis officiel envoyé par Hydro-Québec a toujours priorité.
- **Notifications**, au choix : une panne près de chez vous et le retour du courant, une nouvelle interruption planifiée, un
  événement de pointe annoncé.

### Sorties

Les premières de saisons de séries (TVmaze, sans clé) et les films en salle ou à venir (TMDB, clé gratuite),
pour un pays et une période.

**Séries suivies.** Le bouton `+` d'une affiche, ou *Suivre une série…* dans les réglages, met ses prochains épisodes en tête de la carte :
saison, épisode, titre, jour et chaîne. *M'annoncer leurs épisodes* envoie une notification le jour même.

### Médias

Ce qui arrive chez vous, par vos propres services :

![Une page Serveur : les mesures et les médias](../images/fr/serveur.jpg)

| Service | Ce qu'il donne |
|---|---|
| Sonarr, Radarr | Les épisodes et les films à venir, et s'ils sont déjà là ; ce qui se télécharge |
| Bookshelf (Readarr) | Les livres à paraître ; ce qui se télécharge |
| Emby, Jellyfin | Les derniers ajouts |
| Seerr (Overseerr, Jellyseerr) | Les demandes, celles à approuver d'abord |

Pour chacun : son adresse, sa clé d'API et, si elle diffère, l'adresse à ouvrir d'un clic. Le serveur de Lookout les interroge, en
lecture seule ; une adresse du réseau local convient. Les affiches passent par lui, et la clé ne sert qu'à l'adresse qui l'a acceptée.

**Téléchargements.** Ce que Sonarr, Radarr et Bookshelf téléchargent, avec sa progression et l'heure de fin prévue ; une saison entière
tient sur une ligne, et ce qui coince (importation bloquée, client injoignable) passe en premier, en rouge. La partie n'apparaît que s'il y a
quelque chose en cours ; elle s'éteint dans les réglages de la section. Pendant un téléchargement, la carte se met à jour toutes les deux
minutes.

### Souvenirs

Vos photos prises un jour comme aujourd'hui, les années passées, avec Immich. La photo change d'elle-même, ou à la main ; un clic la
montre en grand. La clé d'API a besoin des droits `memory.read`, `asset.read` et `asset.view`. Les photos passent par le serveur de
Lookout, ne sont gardées nulle part, et personne d'autre que vous ne les voit ici, pas même un administrateur.

### Mesures

Des chiffres, des jauges et des courbes :

| Source | Mesures |
|---|---|
| Prometheus | N'importe quelle requête PromQL ; des modèles pour *node_exporter* (Linux), *windows_exporter* et *cAdvisor* |
| Pi-hole (5 ou 6) | Requêtes, part bloquée, appareils, domaines |
| Portainer | Conteneurs en marche, arrêtés, en difficulté, ou l'état d'un conteneur précis |
| MySpeed | Débit reçu, débit envoyé et latence du dernier test de vitesse, avec la courbe de la journée |
| API JSON | Une valeur, par son chemin (`data.temperature`) |

**Plusieurs machines.** Quand un Prometheus en suit plusieurs, Lookout les trouve et demande d'abord laquelle : chaque mesure ajoutée porte
alors son nom (*Processeur — NAS*). *Toutes, une ligne par machine* donne une seule tuile, une ligne par machine, nommée comme dans
Prometheus ; ses seuils jugent la pire. Ce qu'une machine ne fournit pas (pas de capteur de température) est grisé, et ce que Prometheus
n'a pas (les modèles *cAdvisor*, sans mesures de conteneurs) n'est pas proposé.

**Disques.** *Disque* donne le disque le plus plein de la machine, et dit lequel : sur un NAS, c'est le volume des données (`/volume1`) qui
compte, pas la petite partition du système. *Disques* en donne une ligne par disque. Les disques en mémoire, les images du système et les
montages de Docker sont laissés de côté, et un même disque monté à plusieurs endroits (les partages d'un NAS) ne fait qu'une ligne.

**Onduleur.** Passez par Home Assistant : son intégration NUT donne la charge de la batterie et l'autonomie, qu'une carte Home Assistant
montre comme n'importe quel capteur.

- **Présentation** : un nombre, une jauge, ou une courbe des dernières 24 heures. Une requête qui donne plusieurs séries les montre
  toutes, avec une barre chacune.
- **Unité** : libre ; `octets`, `octets/s`, `bits/s` et `durée` sont mis à l'échelle (3,2 Go, 12 j 4 h).
- **Seuils** : *à surveiller* et *alerte*, au-dessus ou en dessous. Une notification, au choix, à la deuxième lecture de suite, et une autre
  au retour à la normale.
- Le serveur de Lookout doit pouvoir joindre ces adresses. Un certificat fait maison s'accepte service par service.

### Recherche web

Une boîte pour chercher sur le web : `Entrée` ouvre le moteur choisi dans un nouvel onglet. Un mot précédé de « ! » cherche
ailleurs : « !yt chats » sur YouTube, « !w Québec » dans Wikipédia, « !gm » dans Google Maps, « !gt » dans Google Traduction… Un
raccourci que Lookout ne connaît pas part chez DuckDuckGo, qui en connaît des milliers (« !imdb », « !amazon »).

- **Moteur** : *Réglages → Général → Recherche web* : DuckDuckGo, Google, Bing, Brave Search, Startpage, Ecosia, Qwant, Kagi, ou
  l'adresse de votre instance SearXNG ou Whoogle.
- **Vos raccourcis** : au même endroit, un mot (« imdb »), un nom et une adresse où `%s` est remplacé par les mots cherchés. Ils
  passent devant ceux de Lookout.
- **Dans la fenêtre de recherche** : *Chercher aussi sur le web dans la fenêtre de recherche* ajoute aux résultats de la loupe une
  ligne qui cherche les mêmes mots sur le web, raccourcis compris ; pas besoin de carte pour cela.
- Sur un ordinateur, la boîte peut prendre le curseur à l'ouverture de la page. Rien ne passe par le serveur de Lookout : c'est le
  navigateur qui ouvre le moteur.

### Liens et services

![Liens et services, images, notes, Hydro-Québec et courriels](../images/fr/cartes.jpg)

Vos adresses favorites, en tuiles ou en liste, et l'état de vos services.

- **Adresses** : un nom, une adresse, et l'icône du site ou une icône de votre choix.
- **Surveillance** : à l'intervalle de la section (5 minutes par défaut), le serveur de Lookout visite chaque adresse. Une
  pastille dit si elle répond, en combien de temps, et depuis quand elle ne répond plus. Pour surveiller autre chose que la
  page elle-même, donnez une autre adresse : une page de contrôle, ou un port (`tcp://nas:22`).
- **Certificat** : non reconnu (courant chez soi), ce n'est pas une panne ; expiré, ou à moins de dix jours de l'être, il est
  signalé. Un certificat de courte durée (six jours) ne l'est que s'il tarde à être renouvelé.
- **Notifier les pannes** : une panne est annoncée après deux contrôles manqués, et son retour aussi. Un certificat l'est quand
  il va expirer, à trois jours de la fin, puis une fois expiré.
- Deux services d'une même machine, à des chemins différents (`nas/photos`, `nas/musique`), ont chacun leur icône. Celle d'un
  service éteint est redemandée quelques minutes plus tard.

### Pages suivies

Être prévenu quand une page web change : un prix, une disponibilité, un avis, une liste d'annonces. À l'intervalle de la section
(30 minutes par défaut), le serveur de Lookout relit chaque page et compare son texte à celui de la fois précédente ; la carte
montre les lignes apparues et disparues, et depuis quand la page n'a pas changé.

- **Page** : un nom, son adresse et, au besoin, la **partie de la page** à suivre, désignée comme en CSS : une balise (`main`), un
  identifiant (`#prix`) ou une classe (`.annonces`). Elle évite qu'une heure ou une publicité qui changent à chaque visite passent
  pour un changement.
- **Seulement si ces mots paraissent** (« en stock, disponible ») : un changement qui ne les fait pas paraître est noté sans être
  signalé.
- **Me prévenir quand elle change** : une notification, si vous l'avez permise (voir [Notifications](#notifications)).
- Pour suivre les nouveaux articles d'une page sans fil, ajoutez plutôt son adresse à une section de fils (voir
  [Suivre un site ou un sujet](#suivre-un-site-ou-un-sujet)).

### Images et caméras

Une ou plusieurs images qui se mettent à jour : webcam, caméra, carte, graphique. Donnez l'adresse de l'image (JPEG, PNG ou
WebP) ; *Suggestions* en propose.

- **Mise à jour** : de dix secondes à une heure, seulement pendant que la page est à l'écran. Un clic montre l'image en grand,
  ou ouvre la page que vous indiquez.
- **Prise par le serveur de Lookout** : pour une caméra du réseau local, une adresse sans HTTPS, ou une adresse qui contient un
  mot de passe (`http://nom:motdepasse@…`). L'adresse reste alors sur le serveur et n'est plus affichée une fois enregistrée.

### Notes et listes

Une note libre ou une liste à cocher (épicerie, choses à faire). Tout s'écrit dans la carte, s'enregistre seul et vous suit sur
vos appareils, même [sans connexion](#sans-connexion). Le menu `⋯` d'un élément permet de le modifier, de le monter, de le descendre
ou de le retirer ; il se glisse aussi par sa poignée (au clavier : `F2` pour modifier, `Alt` et les flèches pour déplacer). Une
adresse web devient un lien. **Échéance** : le même menu donne à un élément une date, une heure, une répétition (chaque jour, semaine,
mois…) et un rappel. Un élément qui se répète est reporté à la fois suivante quand on le coche. Les éléments cochés se retirent d'un coup. Passer d'une forme à l'autre garde le contenu des deux. Une liste compte cinq cents éléments au plus (les plus anciens éléments cochés cèdent alors la place),
une note 20 000 caractères ; la carte le dit quand on y arrive.

### Courriels non lus

Le nombre de messages non lus de vos boîtes et les derniers d'entre eux. Un clic ouvre votre webmail, à l'adresse que vous
donnez.

- **Boîtes** : IMAP (Gmail, iCloud, votre fournisseur… ; pas Outlook.com) ou JMAP (Fastmail, Stalwart…). Utilisez un *mot de passe
  d'application* ou un jeton, jamais le mot de passe principal du compte. Il reste sur le serveur, n'est plus affiché une fois
  enregistré, et ne sert qu'au serveur qui l'a accepté.
- Lookout lit seulement l'en-tête des messages non lus ; il ne marque rien comme lu et ne modifie rien. En JMAP, le début du
  message peut aussi s'afficher.
- Les messages ne sont jamais gardés sur le disque du serveur, et un administrateur qui regarde votre tableau de bord ne les voit
  pas (ni vos notes). Envoyée à un autre profil, une section de courriels part sans son mot de passe.

**Infolettres.** Pour un dossier où vos infolettres sont rangées (par un filtre de votre messagerie, par exemple « Infolettres »),
activez *Lire les messages comme des articles* : les messages des trente derniers jours, lus ou non, deviennent des articles, qui
s'ouvrent dans le lecteur de Lookout, sans pixels espions ni lignes de désabonnement ; *Version en ligne* ouvre celle de
l'expéditeur, s'il en a une. La carte se présente alors comme une carte de fils (présentation, filtres, notifications), et ses
infolettres entrent dans la recherche, *L'essentiel* exclu. Lookout ne change rien dans la boîte : un message lu ici ne l'est que
dans Lookout. Les images viennent de l'expéditeur, qui peut voir qu'elles ont été demandées : coupez *Images* pour ne rien lui
demander. Une infolettre n'a pas d'autre adresse que le lecteur : *À lire plus tard* ne la garde pas.

## Lire les articles

- Un clic ouvre l'article dans un nouvel onglet et le marque comme lu.
- **Lire ici** : le bouton en forme de livre, sur chaque article, ouvre son texte dans un lecteur intégré, sans
  quitter Lookout. Pour en faire le comportement du clic, partout (cartes, recherche, *À lire plus tard*, historique) :
  *Réglages → Lecture et filtres → Ouvrir les articles dans Lookout*. Cmd-clic ou Ctrl-clic ouvre toujours un nouvel onglet.
  Dans le lecteur, les flèches passent à l'article précédent ou suivant de la carte.
- Le lecteur garde les liens, l'italique et le gras, les images avec leur légende, et la première image de l'article. *Écouter* le
  fait lire par la voix de l'appareil ; *Traduire* et *Résumer* demandent une clé Anthropic (voir plus bas).
- Quand le texte ne peut pas s'afficher, le lecteur dit pourquoi, montre ce que le fil donne de l'article, et un bouton l'ouvre sur
  le site : un site qui refuse les lecteurs automatiques, un article réservé aux abonnés, retiré (erreur 404) ou qui est un
  document PDF, un site qui ne répond pas, ou qui n'affiche son texte qu'avec JavaScript. Les journaux de Québecor (*Le Journal
  de Montréal*, *Le Journal de Québec*, *TVA Nouvelles*, *24 heures*) sont du premier cas : leurs fils donnent le titre, l'image et
  un résumé, mais leurs pages refusent tout lecteur qui n'est pas un navigateur, et Lookout ne se fait pas passer pour un
  navigateur. Un site qui a refusé deux articles en une heure n'est pas redemandé avant une heure : le lecteur répond aussitôt.
- Un article qui est une vidéo le dit, avec sa durée et son résumé. Si elle est en accès libre et que le navigateur sait la lire,
  elle se regarde dans le lecteur ; sinon, *Voir la vidéo sur le site*. Un extrait audio s'écoute dans la barre du bas, et une
  galerie de photos montre ses images. Dans les cartes, un ▶ et la durée signalent les articles que le fil annonce comme des vidéos.
- Un texte très court (une brève) s'affiche quand même, avec une mention : c'est peut-être tout l'article, ou seulement ce que
  Lookout a pu en lire.
- Les articles lus sont atténués (réglable). L'état « lu » est enregistré sur le serveur : il vous suit sur
  tous vos appareils, y compris ceux où Lookout est déjà ouvert. Un même article reçu par deux sections, sur la
  même page ou non, est lu partout à la fois. Il reste lu tant qu'il figure dans un fil.
- **Compteur de nouveaux articles** : une pastille chiffrée, sur chaque onglet de page et à côté du titre de
  chaque section d'articles, donne le nombre d'articles **Nouveau** (« 99+ » au-delà de 99) : ceux arrivés depuis
  votre visite précédente de la page et pas encore lus. Le chiffre d'une section est celui des étiquettes *Nouveau*
  de sa carte ; celui d'un onglet, le total de sa page, qu'elle soit affichée ou non : ce que vous y verrez en
  l'ouvrant. La pastille disparaît à zéro. Les pages non affichées sont comptées en arrière-plan, un instant après
  l'ouverture.
- La pastille **Nouveau** signale les articles arrivés depuis votre visite précédente de la page, sur cet appareil.
  C'est le moment où Lookout les a reçus qui compte, pas leur date de publication : un article paru juste avant
  votre départ mais arrivé après est nouveau pour vous. Chaque page a son repère, qui n'avance que si vous avez
  quitté la page (pour une autre page, une autre application, ou en fermant Lookout) au moins dix minutes. Une page
  que vous n'avez pas ouverte garde donc ses nouveaux articles, même si vous êtes revenu dans Lookout entre-temps.
- **Nouveaux et non lus d'abord** : chaque carte montre d'abord les articles arrivés depuis votre dernière
  visite de la page, puis les autres non lus ; un article déjà lu ne revient que s'il reste de la place. Un article que
  vous venez d'ouvrir garde sa place jusqu'à la prochaine mise à jour. Se désactive dans
  *Réglages → Lecture et filtres*.
- **Tout marquer comme lu** : le bouton ✓ dans l'en-tête d'une carte marque tous ses articles non lus, y
  compris ceux qui ne tiennent pas dans la carte. Le même bouton dans la barre du
  haut (ou la touche `M`) le fait pour toute la page. Un bandeau permet d'annuler. Le bouton n'apparaît que
  s'il reste des articles non lus.
- **Tout voir** : le lien au bas d'une carte, le bouton de la barre du haut ou la touche `T` ouvrent tous les articles de la section, ou
  de la page, dans une fenêtre : non lus ou tous, par source, avec une recherche. *Marquer comme lu en défilant* le fait au passage.
- **Doublons** : quand plusieurs sections reçoivent la même nouvelle (à la une, international, politique…), sur une
  même page ou sur des pages différentes, une seule l'affiche : celle dont le titre dit la rubrique de l'article d'après
  son adresse (*lapresse.ca/sports/…* dans *Sports*, *ledevoir.com/monde/…* dans *International* ; la rubrique la plus
  précise l'emporte, *Politique* sur *Actualités*), ou dont le fil qui l'a donnée dit la rubrique (*La Presse – Sports*,
  *TVA Sports* ; le nom d'un média, comme *Radio-Canada*, ne compte pas, ni les mots comme *Nouvelles*) ; sinon la première dans l'ordre des pages. Une section pleine laisse la nouvelle à la suivante. Les
  autres sections montrent l'article suivant ; sous l'article, la mention *aussi dans…* les nomme, avec leur page si
  c'est une autre. Une même nouvelle se reconnaît à son adresse ou à son titre. Se désactive dans *Réglages → Lecture
  et filtres*.
- **Sujets regroupés** : quand plusieurs sources de la page couvrent le même événement, un seul article est
  affiché, suivi de *aussi : La Presse, CBC* ; un clic sur un nom ouvre son article. Quand au moins deux médias
  en parlent, le nombre (*3 médias*) ouvre la **couverture complète**, comme dans *L'essentiel* : tous les
  articles par média, avec leur résumé, à lire ici ou sur le site, et *Comparer les médias* si Claude est
  configuré. Le rapprochement se fait sur les mots des titres et du début des résumés, en français comme en
  anglais (*Sénat* et *Senate*, *incendie* et *fire*) : il peut manquer un sujet ou réunir deux nouvelles
  voisines. Un même titre repris tel quel par deux sites d'un même groupe (TVA Nouvelles et Le Journal de
  Montréal) compte pour un seul média. Se désactive dans *Réglages → Lecture et filtres*.
- **Mots-clés suivis** (*Réglages → Lecture et filtres*) : un article qui en contient un est mis en évidence
  dans toutes vos sections, et peut déclencher une notification.
- Clic droit sur un article (ordinateur) : ouvrir, copier le lien, partager, garder pour plus tard, marquer lu ou non lu,
  **masquer la source** dans cette section, **masquer un mot** dans toutes vos sections. Un bandeau permet d'annuler.
  Au doigt, avec la présentation *Titres seulement*, le bouton `⋯` de chaque ligne ouvre ce même menu.
- Le clic du milieu ouvre l'article dans un nouvel onglet et le marque comme lu.

![La rubrique Lecture et filtres](../images/fr/reglages-lecture.jpg)

**Au clavier.** `J` et `K` passent d'un article à l'autre ; `O` l'ouvre, `V` l'ouvre dans le lecteur, `S` le garde, `U` le
marque lu ou non lu.

**Résumé et traduction d'un article.** Dans le lecteur intégré, *Résumer* demande à Claude trois à cinq points sur l'article ;
*Traduire*, son texte dans la langue de Lookout, si l'article est dans une autre. Les boutons n'apparaissent que si vous avez une clé
Anthropic (dans *Réglages → Résumé par courriel*, ou partagée par un administrateur). Chaque demande est facturée à l'usage, quelques
cents au plus ; le même article n'est ni résumé ni traduit deux fois.

**Titres et résumés dans votre langue.** *Réglages → Général → Traduire les titres et les résumés* met dans la langue de Lookout
ceux des articles écrits dans une autre, sur les cartes, dans *L'essentiel* et dans les notifications. Claude Haiku les traduit, avec
la même clé Anthropic. La langue est reconnue sans frais : seuls les articles d'une autre langue partent chez Claude, et chacun
n'est payé qu'une fois, de l'ordre de 1 $ US par mois. Une petite icône marque un titre traduit, et montre l'original au survol. La
recherche et les mots-clés cherchent dans les deux. Un article apparaît d'abord dans sa langue, puis traduit quelques secondes
après. Le réglage est éteint au départ, et vaut pour votre profil.

Des pastilles choisissent les langues à traduire : une langue éteinte (l'anglais, si vous le lisez bien) reste telle quelle. Si la
traduction ne marche pas (clé manquante ou refusée, limite atteinte), le réglage le dit, et Lookout réessaie quelques minutes
plus tard ; un titre que Claude refuse de traduire reste tel quel, sans retarder les autres. *Traduire le texte à l'ouverture d'un
article* fait traduire aussi le texte dans le lecteur, comme le bouton *Traduire*, à quelques cents par article. Les mots masqués,
les règles automatiques, les notifications et *Demander à Lookout* comprennent le titre traduit autant que l'original.

## Recherche

La loupe, ou la touche `/`, cherche dans les articles de **toutes** vos sections, toutes pages confondues, dans
les événements de vos agendas, dans *À lire plus tard* et dans l'historique de lecture. Plusieurs mots doivent tous être
présents ; les accents ne comptent pas.

Si vous l'activez (*Réglages → Général → Recherche web*), une ligne en tête des résultats cherche aussi les mêmes mots sur le web,
avec votre moteur ; un raccourci comme « !yt » y fonctionne (voir [Recherche web](#recherche-web)).

![La recherche](../images/fr/recherche.jpg)

### Demander à Lookout

Quand vous tapez au moins deux mots et qu'une clé Anthropic est disponible (la vôtre, ou celle que partage un administrateur),
une ligne **Demander à Lookout : « … »** apparaît en tête des résultats. Cliquez-la pour poser votre question. Une question qui
se termine par « ? » se pose aussi avec `Entrée` ; sinon `Entrée` cherche sur le web, comme avant.

- **D'où vient la réponse** : seulement de vos articles : vos fils (toutes pages), les sujets notés de la
  [semaine en revue](#semaine-en-revue) et *À lire plus tard*. Lookout choisit d'abord les 60 articles les plus proches de la
  question (d'après les mots du titre et du chapeau) ; seuls ceux-là partent chez Anthropic. Si aucun article ne touche la
  question, Lookout le dit sans appeler Claude.
- **La réponse** : 150 mots au plus, avec des renvois numérotés [1], [2]… sur lesquels on clique, et la liste des sources en
  dessous. Quand les articles ne répondent pas, Claude le dit franchement, sans deviner.
- **Limites** : une question à la fois, 30 par heure et par profil. Chaque question est un appel facturé ; son coût compte dans
  la dépense Claude affichée dans *Réglages → Résumé par courriel*.

## À lire plus tard

Le signet sur un article le garde dans une liste personnelle. Il apparaît au survol à la souris et reste
toujours visible au doigt, à côté de la source. La liste (mille articles au plus) est enregistrée sur le serveur et commune à
vos appareils. Elle s'ouvre par le bouton à signet de la barre du haut. Quand elle est pleine, Lookout le dit au lieu de
retirer le plus ancien. Le texte des articles gardés l'est aussi, quand leur site le permet : ils se lisent ensuite
[sans connexion](#sans-connexion), même si le site les a retirés.

**Étiquettes.** Le menu `⋯` d'un article gardé lui donne des étiquettes ; elles filtrent la liste.

**Sur une liseuse.** Le bouton *Livre EPUB* de la liste met en livre les articles montrés (choisissez une étiquette ou
cherchez pour en restreindre le choix). Un livre prend vingt articles ; au-delà, il y en a plusieurs, jusqu'à cinq (cent articles). Le bouton à livre du lecteur fait un livre de l'article ouvert. Le livre se télécharge, ou
s'envoie par courriel à l'adresse de votre liseuse, donnée dans *Réglages → Général → Liseuse* (pour une Kindle, son adresse « Envoyer
vers Kindle », où Amazon doit aussi autoriser l'adresse d'envoi de Lookout ; le serveur doit pouvoir [envoyer des courriels](#résumé-par-courriel)).
Le livre garde les titres, intertitres, listes, citations et liens, sans les images ; un article sans texte est laissé de côté.

**Garder une page d'ailleurs.** Une page de n'importe quel site entre dans la liste, avec son texte quand le site le permet
(*Réglages → Lecture et filtres → Garder une page d'ailleurs*) :

- collez son adresse dans la liste ;
- **ordinateur** : glissez le bouton *Garder dans Lookout* dans la barre de favoris, puis cliquez-le depuis n'importe quelle page ;
- **iPhone et iPad** : la marche à suivre fait un raccourci, qu'on retrouve ensuite dans le menu *Partager*. Il utilise une *clé de
  partage*, qui ne permet qu'une chose : ajouter une page à votre liste. Retirez-la si vous perdez l'appareil ;
- **Android** : Lookout, installé sur l'écran d'accueil, figure parmi les apps de partage.

![La liste « À lire plus tard »](../images/fr/a-lire-plus-tard.jpg)

## Balado

Vos articles racontés comme une émission, par deux animateurs ou un seul. Le balado a sa propre file, distincte de
[À lire plus tard](#à-lire-plus-tard).

1. Ajoutez des articles avec le bouton **casque d'écoute** (*Ajouter au balado*) d'un article ou du lecteur, ou la
   touche `B`. Le bouton *Balado* de la barre du haut montre combien d'articles attendent (dix au plus).
2. Ouvrez *Balado* et cliquez *Créer l'épisode* : Claude écrit le texte, puis les voix de Google l'enregistrent. Comptez
   une à deux minutes ; la fenêtre peut être fermée entre-temps. Une fois l'épisode prêt, ses articles quittent la file.

Le texte est vivant, mais il s'en tient à ce que disent les articles et nomme leur média. Un article en anglais est
raconté en français (et l'inverse, si l'interface est en anglais).

Chaque épisode s'écoute dans la fenêtre, se télécharge, et montre sa **transcription** : un clic sur l'heure d'une
réplique y fait sauter l'écoute. Il a aussi des **chapitres**, un par article : le bouton *Chapitres* les liste, et les
touches piste suivante et précédente (casque, écran verrouillé) passent de l'un à l'autre. Les apps de balados les
montrent aussi. La **vitesse** (1× à 2×) est gardée d'un épisode à l'autre, et l'écoute **reprend** là où vous l'aviez
laissée. Une notification annonce chaque épisode prêt (*Réglages → Notifications*, « Épisodes de balado prêts »).

**Réglages → Balado** regroupe le reste :

- **Voix** : la première et la deuxième voix (Google, en français canadien ; en anglais américain si l'interface est en
  anglais), chacune avec un bouton *Essayer* qui fait entendre une phrase.
- **Format** : *Conversation à deux* ou *Un seul animateur* ; la durée (5, 10 ou 20 minutes) ; combien de temps garder
  les épisodes (une semaine, un mois, trois mois ou toujours, soixante au plus).
- **Balado du résumé du jour** : chaque jour coché du [résumé par courriel](#résumé-par-courriel), à son heure, un épisode
  raconte les articles derrière les points du jour, avec les sections du résumé et vos préférences de balado. Il se fait
  même si le courriel est désactivé ; si le courriel part aussi, le balado reprend son contenu au lieu de le payer deux
  fois. L'émission s'ouvre sur la météo du jour, vos rendez-vous, vos choses à faire et un éventuel événement de pointe,
  pris dans vos sections. Son titre commence par « Résumé du jour : ».
- **Dans une app de balados** : *Créer l'adresse du fil* copie l'adresse d'un fil privé ; ajoutez-la dans Apple Podcasts
  (*Bibliothèque → ⋯ → Suivre une émission par URL*), Overcast ou une autre app. Chaque nouvel épisode y arrive, et
  s'écoute écran verrouillé ou en auto. Cette adresse suffit pour écouter vos épisodes : gardez-la pour vous, ou
  remplacez-la par *Nouvelle adresse*, qui rend l'ancienne inutilisable. Votre app de balados doit pouvoir joindre votre
  serveur Lookout (par son adresse publique ou votre réseau).

La [semaine en revue](#semaine-en-revue) peut aussi devenir un épisode : groupe *Balado de la semaine en revue*, sous *Balado du résumé du jour*, avec les mêmes voix et le même format.

Il faut une clé Anthropic (la vôtre, ou celle partagée par un administrateur) et la clé **Google Text-to-Speech**
qu'un administrateur saisit dans *Réglages → Clés partagées*. Les deux sont facturées à l'usage.

## Historique de lecture

Les articles que vous avez ouverts, du plus récent au plus ancien, avec une recherche : menu de la pastille du compte, ou touche
`H`. Ceux ouverts depuis la recherche ou *À lire plus tard* en font partie. Les mille derniers sont gardés, quatre mois au plus,
sur votre serveur seulement ; la liste en montre deux cents, puis la suite à la demande. Retirez un article, videz la liste, ou
désactivez l'historique dans *Réglages → Lecture et filtres* ; les articles restent marqués comme lus.

![L'historique de lecture](../images/fr/historique.jpg)

## Règles automatiques

*Réglages → Lecture et filtres → Règles automatiques.* Quand un article qui arrive dans vos fils contient un des mots d'une règle,
Lookout fait ce qu'elle demande, même quand aucune page n'est ouverte :

- **Garder pour plus tard** : l'article entre dans *À lire plus tard*, avec l'étiquette choisie, et son texte est gardé ;
- **Marquer comme lu** : l'article est atténué partout, comme si vous l'aviez lu ;
- **Me prévenir** : une notification, dans la sorte *Mots-clés suivis*. Plus de trois articles d'un coup n'en font qu'une.

Les mots se séparent par des virgules et se cherchent comme les filtres d'une section (titre et résumé, sans les accents). Une
règle vaut pour tous vos fils ou pour une seule section, infolettres comprises (une infolettre n'est cependant jamais gardée pour
plus tard : elle n'a pas d'adresse). Elle ne prend que les articles reçus après sa création, chacun une seule fois ; trente règles
au plus. Pour masquer des articles, utilisez plutôt *Masquer partout* ou les filtres d'une section.

## Résumé par courriel

*Réglages → Résumé par courriel.* Un résumé de vos pages et sections, écrit par Claude et envoyé chaque jour
par courriel. Il n'a pas de carte : il ne prend aucune place sur le tableau de bord.

![La rubrique Résumé par courriel](../images/fr/reglages-resume.jpg)

- **Envoi** : l'heure (5 h 30 par défaut, heure du serveur), les jours de la semaine et l'adresse. Si l'heure est déjà passée
  quand vous activez le résumé, le premier envoi a lieu le jour choisi suivant. *Envoyer maintenant* produit un résumé à jour
  et l'envoie tout de suite, en plus de l'envoi planifié ; au plus un par minute. Le courriel porte un bouton *Ouvrir Lookout*.
- **Un résumé par page** : le courriel a un bloc pour chaque page cochée, dans l'ordre de vos onglets, avec ses
  propres points puis ses nouvelles vidéos. Chaque point et chaque vidéo porte sa vignette ; le logo de Lookout
  est en tête. Une nouvelle couverte par deux pages reste dans la première. Les jours chargés, les sujets proposés
  à Claude sont répartis entre toutes les pages.
- **Contenu** : l'arborescence de vos pages et de leurs sections. Cocher une page coche toutes ses sections.
  Les fils d'articles fournissent les points du résumé ; les sections YouTube, la liste des nouvelles vidéos des
  dernières 24 heures ; la météo, l'agenda, les trajets et les pointages, le coup d'œil en tête du courriel.
  Une section masquée du tableau de bord peut être cochée ; une section ajoutée plus tard ne l'est pas d'office.
- **Rédaction** : le modèle (Claude Opus 5.5 par défaut), le nombre de points par page (3 à 10), un accent particulier,
  et la clé Anthropic — la vôtre, ou celle que partage un administrateur.
- **Fiabilité** : chaque point nomme ses sources, avec un lien vers chaque article. Un point que Claude ne peut
  pas rattacher à un article n'est jamais envoyé. Le coup d'œil et les vidéos sont mis en forme sans passer
  par Claude.
- **Coût** : chaque résumé est un appel facturé, quelques cents avec Opus, moins avec Sonnet ou Haiku. La rubrique montre ce
  que vous avez dépensé ce mois-ci, avec votre clé comme avec celle qui est partagée. Seuls les titres et les chapeaux des fils
  cochés sont envoyés à Anthropic.
- Un administrateur doit d'abord indiquer le serveur d'envoi (voir le guide d'administration). Un envoi manqué
  est réessayé deux fois, puis signalé dans cette rubrique. Un résumé déjà produit, donc payé, est remis tel quel
  plutôt que refait ; une réponse de Claude inutilisable n'est pas redemandée.


### Semaine en revue

Chaque semaine, les grandes nouvelles des sept derniers jours. Comme pour le résumé du jour, le courriel et le balado se
règlent chacun à leur place :

- **Par courriel** : groupe **Semaine en revue** de *Réglages → Résumé par courriel*, après *Envoi* : *Recevoir la semaine en
  revue par courriel* et *Jour* (dimanche par défaut).
- **En balado** : groupe **Balado de la semaine en revue** de *Réglages → Balado*, après *Balado du résumé du jour* :
  *Créer le balado de la semaine en revue* et le même *Jour*.
- **Contenu** : le jour choisi, à l'heure du résumé quotidien, Claude retient les grandes nouvelles des sept derniers jours
  dans les sections cochées du résumé : celles dont le plus de médias ont parlé et celles qui ont duré plusieurs jours. Il y a
  un point par nouvelle, au plus le nombre de *Points par page*, par page.
- **Le journal des sujets** : les fils ne gardent qu'environ une journée d'articles. Dès l'activation, Lookout note donc toutes
  les trois heures les sujets du moment, sans appel à Claude (donc sans frais), dans un journal par profil gardé huit jours.
  La première semaine complète arrive sept jours après l'activation. Le groupe affiche combien de jours sont notés.
- **Courriel** : il s'intitule « La semaine en revue » et part à l'adresse du résumé ; le résumé quotidien n'a pas besoin d'être
  activé.
- **Balado** : l'épisode se fait comme celui du résumé du jour (voix et format de *Réglages → Balado*). Il paraît dans la
  fenêtre du balado et dans le fil privé, avec un titre qui commence par « Semaine en revue : ».
- **Préparer maintenant** produit la semaine tout de suite ; au plus un par minute.
- **Coût** : un appel à Claude par semaine, plus l'épisode (Claude et voix Google, comme tout épisode).

Une ancienne carte *Résumé du jour* est convertie d'elle-même en ces réglages, puis retirée du tableau de bord.

## Notifications

*Réglages → Notifications.* Lookout peut vous prévenir même quand la page est fermée.

![Réglages des notifications](../images/fr/reglages-notifications.jpg)

**Conditions**
- L'adresse doit être en **HTTPS**.
- Sur **iPhone ou iPad**, ajoutez d'abord Lookout à l'écran d'accueil (*Partager → Sur l'écran d'accueil*) et
  ouvrez-le depuis son icône.
- Sur **Mac ou PC**, utilisez Safari, Chrome, Edge ou Firefox, et autorisez les notifications de ce navigateur
  dans les réglages du système.

**Ce qui déclenche une notification**
- une nouvelle **alerte météo** pour une de vos sections météo (et ses autres lieux, si vous le voulez), ou une alerte qui s'aggrave (du
  jaune à l'orange, par exemple) ;
- un **trajet** anormalement long, dans une section de trajets où vous avez activé l'alerte ;
- la **pluie ou la neige** qui approche, dans une section météo où vous l'avez activé ;
- un **rendez-vous** qui commence bientôt, dans un agenda où vous avez choisi un rappel ; l'**heure de partir**, si vous avez donné une
  adresse de départ ;
- le **rappel** d'un élément de liste, au moment choisi ;
- une **panne de courant** près de chez vous, une interruption planifiée ou un événement de pointe, dans une section
  *Hydro-Québec* ;
- un **service** qui ne répond plus, et son retour, dans une section *Liens et services* où vous avez activé *Notifier les
  pannes* ;
- une **mesure** qui passe un seuil, et son retour à la normale, si vous l'avez demandé pour elle ;
- le **début d'un match** d'une équipe suivie, son **résultat final** et ses **buts** (hockey, soccer) si vous les activez ;
- une **grande nouvelle**, dans une section *L'essentiel* où vous avez choisi à partir de combien de médias ;
- un **épisode** d'une série suivie ; un **prix de l'essence** sous votre seuil ;
- une **page suivie** qui change, si vous l'avez demandé pour elle ;
- un **nouvel article** dans une section où vous avez activé *Notifier les nouveaux articles* (*Notifier les nouvelles infolettres*,
  pour un dossier d'infolettres). Un toucher sur
  la notification ouvre l'article (dans Lookout, si c'est votre choix), le marque comme lu et l'ajoute à l'historique. Au-delà de
  trois nouveautés d'un coup, une seule notification les annonce ;
- un article qui contient un de vos **mots-clés suivis**, dans n'importe lequel de vos fils (sauf YouTube), ou qu'une
  [règle automatique](#règles-automatiques) doit vous signaler.

**Heures calmes.** Pendant la plage choisie (22 h à 7 h par défaut), rien n'est envoyé, et rien n'est rattrapé ensuite, sauf ce qui
est encore vrai : une alerte météo, un service ou un certificat à surveiller, une mesure, une panne de courant. Les rappels (rendez-vous,
échéances) et les alertes de trajet, que vous avez demandés à une heure précise, passent quand même ; les alertes météo aussi, si vous le
permettez. Ce qui est tu reste dans le journal.

**Journal.** Les notifications des trente derniers jours, deux cents au plus : menu du compte, ou touche `N`. Un clic ouvre l'article ou la
carte. Celles que les heures calmes ont tues y figurent aussi.

![Le journal des notifications](../images/fr/journal.jpg)

**Résumé du matin.** À l'heure choisie, une notification réunit la météo, vos rendez-vous, vos échéances et événements de pointe du jour,
et les grands titres de vos premières sections.

Les heures calmes et le résumé du matin suivent l'heure du serveur.

Chaque appareil s'abonne séparément, et choisit ce qu'il reçoit : le téléphone peut tout annoncer, l'ordinateur seulement vos rendez-vous.
Un toucher sur une notification mène à l'article ou à la carte. Le bouton *Envoyer une notification d'essai* vérifie le chemin complet
pour cet appareil. Le délai d'une notification d'article dépend de l'intervalle de la section.

**Nombre de nouveautés.** Le même endroit règle le nombre affiché dans le titre de l'onglet (les articles nouveaux) et sur l'icône de
Lookout, une fois ajouté à l'écran d'accueil ou au Dock (les notifications reçues depuis la dernière ouverture). Sur iPhone, l'icône
n'affiche un nombre que si les notifications sont permises.

**Un épisode sur une seule nouvelle.** Dans la couverture d'une nouvelle (celle de *L'essentiel*, ou d'un sujet que plusieurs
médias de vos fils racontent), *Raconter en balado* prépare un épisode sur cette seule nouvelle : ce qui s'est passé, puis média par média ce
que chacun ajoute, et où ils se contredisent. Il apparaît dans *Balado* sous « Une nouvelle : … », comme les autres épisodes ; il demande les
mêmes clés (Claude et voix Google).

## L'année

*Réglages → L'année.* Les moments marquants de chaque mois, gardés d'année en année et rangés par catégorie. Le bouton **L'année**
(calendrier) de la barre du haut, ou le menu du compte sur un téléphone, ouvre une page : les moments de l'année, mois après mois,
avec leur date, une phrase et les médias qui en ont parlé. Le repère des mois (sur le côté, ou en bande sur un téléphone) mène à
un mois ; les pastilles filtrent par catégorie, la recherche trouve un moment, et les flèches changent d'année. La page a sa propre
adresse (`#annee/2026`) : elle se garde en signet, et le bouton Retour du navigateur ramène au tableau de bord.

- **D'où ça vient.** Plusieurs fois par jour, Lookout note les sujets les plus couverts de tous vos fils d'articles (deux cents par
  mois au plus). L'archive ne contient donc que ce que vos médias couvrent, et elle commence le jour où vous l'activez ; si la semaine
  en revue tournait déjà, ses huit derniers jours y entrent d'emblée.
- **Avec Claude.** Il range les sujets dans vos catégories (Québec, Canada, Monde et Sport au départ ; huit au plus) et résume chaque
  moment : chaque semaine pour le mois en cours, puis une dernière fois quand le mois finit. Il se sert de la clé Anthropic du
  [résumé par courriel](#résumé-par-courriel), à raison d'un appel par semaine. La date et les sources d'un moment viennent toujours
  de vos fils, jamais du modèle.
- **Sans Claude**, ou sans clé : les sujets les plus couverts de chaque page sont gardés tels quels, et la page tient lieu de catégorie.
- **Retirer un moment** (×) : il ne reviendra pas, même si le mois est refait. **Refaire** (flèche en rond, à côté du nom du mois) choisit de nouveau ses moments,
  par exemple après avoir changé les catégories ; un mois fini ne se refait que tant que ses sujets sont sur le serveur.

Les moments font partie de la sauvegarde complète.

## Widget pour l'iPhone

*Réglages → Mon compte → Widget pour l'iPhone.* Les titres de *L'essentiel* (ou de votre première section de fils), la météo de votre
première section Météo et le prochain rendez-vous, sur l'écran d'accueil, par l'application gratuite **Scriptable** :

1. installez Scriptable sur l'iPhone, puis ouvrez Lookout sur l'iPhone ;
2. *Clé du widget → Créer* ouvre la marche à suivre ; *Copier le script* donne le script avec l'adresse et la clé déjà remplies ;
3. collez-le dans un nouveau script de Scriptable, ajoutez un widget Scriptable à l'écran d'accueil et choisissez ce script.

Le même script fait huit widgets. Touchez longuement un widget, *Modifier le widget*, puis écrivez l'un de ces mots dans le champ
*Parameter* :

| Mot | Ce que le widget montre |
| --- | --- |
| `resume` (ou rien) | La météo, le prochain rendez-vous et les titres |
| `titres` | Les titres, avec leur média, leur âge et leur photo ; en moyen ou en grand, chaque titre ouvre son article |
| `agenda` | Les prochains rendez-vous, avec la température |
| `meteo` | Le temps qu'il fait et les cinq prochains jours |
| `trajets` | Vos trajets, en minutes |
| `match` | Le match en cours de vos équipes, sinon le prochain ou le dernier |
| `balado` | Le dernier épisode prêt |
| `annee` | Les derniers moments de [L'année](#lannée) ; un toucher ouvre sa page |

Les titres viennent de *L'essentiel*, qui classe tous vos fils ensemble : un soir de matchs, le sport peut y prendre toute la place.
Pour les titres d'une seule page ou d'une seule section, ajoutez son nom après le mot : `titres Actualités`, `resume Actualités`. Pour
une page, le widget montre les nouvelles dont le plus de médias parlent parmi ses fils, puis ses articles les plus récents.

Les photos sont demandées par l'iPhone aux sites des médias, comme quand vous ouvrez un article ; un petit widget n'en montre pas.

Chacun existe en petit, en moyen et en grand, et sur l'écran verrouillé (rectangle, ligne ou rond) : ajoutez-y un widget Scriptable
et choisissez le même script. Sans réseau, un widget montre les dernières données reçues, avec leur heure. Lancé dans Scriptable, le
script offre un aperçu de chaque widget.

L'iPhone doit pouvoir joindre l'adresse de Lookout. Si un mot de passe global protège Lookout, écrivez-le dans le script, à la ligne
`PORTAIL`. Un rendez-vous qui n'est pas aujourd'hui est montré avec son jour. iOS décide du moment où un widget se met à jour, souvent
aux quinze minutes ou plus : un pointage ou un trajet peut donc avoir quelques minutes de retard.

La clé ne sert qu'à lire ce widget : elle est distincte de celle d'un [assistant](#assistant-mcp) et ne permet rien d'autre. Elle n'est
montrée qu'à sa création ; retirez-la si vous perdez l'appareil. Pour Widgy ou une autre application : `GET /widget?n=5`, avec la clé dans
l'en-tête `X-Lookout-Key` (ou `Authorization: Bearer`), jamais dans l'adresse, rend un petit JSON ; `show=` choisit ce qu'il contient
(`news`, `weather`, `next`, `events`, `forecast`, `commutes`, `games`, `podcast`, `moments`, séparés par des virgules) et `from=` nomme la
page ou la section des titres. Le script est
[public/scriptable.txt](../../public/scriptable.txt).

## Assistant (MCP)

*Réglages → Mon compte → Assistant (MCP).* Par le protocole MCP, Claude ou un autre assistant (Claude Desktop, Claude Code,
Cursor, VS Code…) lit votre tableau de bord pour vous répondre : « Qu'est-ce qui se passe ce matin ? », « Ai-je un rendez-vous
jeudi ? », « Ajoute du lait à l'épicerie ».

- **Clé MCP** : *Créer* fait une clé et ouvre la marche à suivre, qui la montre. Elle n'est montrée qu'à ce moment : recréez-la si
  vous ne l'avez plus. *Remplacer…* ou *Retirer* coupe l'accès aux assistants qui s'en servaient. Chaque profil a sa clé ; la
  rubrique dit quand elle a servi pour la dernière fois.
- **Marche à suivre…** donne la commande pour Claude Code, ou l'adresse (`https://…/mcp`) et l'en-tête à donner aux autres
  assistants. Un assistant qui ne permet pas d'ajouter un en-tête peut recevoir une adresse qui contient la clé ; elle peut alors
  paraître dans le journal d'un proxy.
- **Ce que l'assistant lit** : le coup d'œil et les nouvelles du moment, chaque section, la recherche dans vos articles, l'agenda,
  vos listes et notes, *À lire plus tard*. Cela comprend l'expéditeur et le sujet de vos courriels non lus. Ce qu'il lit part chez
  son fournisseur.
- **Ce qu'il peut faire** : ajouter un élément à une liste ou le cocher, garder une page pour plus tard, ajouter un rendez-vous à
  un calendrier qui le permet. Il ne supprime rien et ne change pas vos réglages.

Le serveur doit être joignable par l'assistant : à la maison, l'adresse du réseau local suffit pour une application sur
l'ordinateur ; un assistant dans le nuage (un connecteur personnalisé de claude.ai, par exemple) demande une adresse publique en
HTTPS.

## Mode affichage

Pour un écran mural, une tablette ou une télé : plein écran, sans boutons, avec l'heure. Les pages défilent
(durée réglable dans *Réglages → Mode affichage*) et l'écran reste allumé.

![Le mode affichage](../images/fr/mode-affichage.jpg)

- **Entrer** : pastille du compte → *Mode affichage*, ou les réglages.
- **Sortir** : touche `Échap`, ou touchez l'écran puis *Quitter*.
- L'adresse garde `?affichage=1` : enregistrez-la en signet pour y revenir directement.

![La rubrique Mode affichage](../images/fr/reglages-affichage.jpg)

## Les réglages

L'engrenage, ou `Cmd`+`,`. Les changements sont enregistrés automatiquement. Un champ de recherche en haut de
la navigation retrouve un réglage par mot-clé.

Vos appareils se tiennent à jour : un réglage changé sur l'un arrive sur les autres en une minute, ou dès que vous
y revenez. Si vous changez deux choses en même temps sur deux appareils, les deux sont gardées. Si le serveur ne
répond pas, l'en-tête le signale et l'enregistrement est retenté.

![Les réglages](../images/fr/reglages-sections.jpg)

| Groupe | Rubrique | Ce qu'on y trouve |
|---|---|---|
| Tableau de bord | Sections et pages | L'arborescence des pages et de leurs sections : ajouter, glisser d'une page à l'autre, renommer ou supprimer une page (menu `⋯`), configurer, dupliquer ou supprimer chaque section |
| | Apparence | Thème, couleur d'accent, arrière-plan, densité, taille du texte, nombre de colonnes, onglets sur un téléphone |
| | Mode affichage | Durée de chaque page ; lancer le mode |
| Préférences | Général | Langue, unités, message d'accueil et coup d'œil, copie hors connexion, raccourcis à une touche, recherche web (moteur et raccourcis « ! »), intervalle de mise à jour par défaut |
| | Lecture et filtres | Atténuer les articles lus ; doublons ; historique ; garder une page d'ailleurs ; lecteur intégré ; mots masqués et mots-clés suivis dans tous les fils ; règles automatiques |
| | Résumé par courriel | Heure, jours, adresse, pages et sections couvertes, modèle, dépense du mois ; envoi immédiat |
| | L'année | Garder les moments marquants, catégories, nombre de moments par mois, choix par Claude |
| | Notifications | Abonner cet appareil et choisir ce qu'il reçoit ; journal ; choisir ce qui déclenche une notification ; nombre de nouveautés ; heures calmes ; résumé du matin |
| Compte | Mon compte | Mot de passe, clés d'accès, déconnexion, appareils connectés, clé MCP d'un assistant, clé du widget de l'iPhone |
| | Mes données | Exporter, importer ou réinitialiser sa propre configuration ; revenir à une version précédente ; exporter ou importer ses fils (OPML) |
| — | À propos | Version, emplacement des réglages, sources de données, liens |

Les administrateurs voient en plus le groupe *Administration* : voir le [guide d'administration](administration.md).

![La rubrique Apparence](../images/fr/reglages-apparence.jpg)

**Couleur d'accent.** Quelle que soit la couleur choisie, ce qui s'écrit dessus ou avec elle est ajusté pour rester
lisible, en clair comme en sombre.

**Clés et jetons.** Ils sont cachés pendant que vous les saisissez ; l'œil, à droite du champ, les montre. Une fois
enregistrés, ils restent sur le serveur et la page n'affiche plus qu'un masque.

**Mise à jour des sources.** Chaque source est interrogée au plus une fois par intervalle, même si vous
rechargez la page plus souvent : cela évite qu'un site vous bloque. L'intervalle par défaut est de 30 minutes ;
les pointages, les trajets, le transport en commun, Home Assistant, les courriels, les services et les mesures ont 5 minutes, L'essentiel 10,
l'agenda, la Bourse, l'essence, les médias et Hydro-Québec 15, les pages suivies 30, YouTube, les classements, les souvenirs et Wikipédia une
heure, les sorties 2 heures. Chaque section peut avoir le sien. Une source en panne est réessayée deux
fois à deux minutes d'intervalle, puis au rythme normal. Quand des données sont à renouveler, la carte affiche
d'abord celles qu'elle a, puis se met à jour quelques secondes plus tard. Après un redémarrage du serveur, les dernières données
reçues s'affichent aussitôt.

**Revenir en arrière.** Une suppression (section, page, source, calendrier, boîte…) et une importation s'annulent pendant quelques
secondes. Plus tard, *Réglages → Mes données → Versions précédentes* remet vos réglages tels qu'ils étaient : ils sont mis de côté
avant vos changements (une fois l'heure au plus) et avant tout ce qui les remplace d'un coup, et les sauvegardes de chaque nuit y
figurent aussi. Vos articles lus et gardés ne changent pas, et les réglages du moment sont eux-mêmes mis de côté.

![La rubrique Mes données](../images/fr/reglages-donnees.jpg)

**Export et import.** Le fichier exporté contient vos sections, vos sources et vos préférences, mais ni vos
clés ni vos jetons. *Fils (OPML)* exporte vos fils dans le format des autres lecteurs, ou reprend ceux d'un autre lecteur, en une
section par dossier ou en une seule.

## Raccourcis clavier

| Touche | Action |
|---|---|
| `/` ou `Cmd`/`Ctrl`+`K` | Rechercher dans les articles et les agendas |
| `R` | Actualiser toutes les sections |
| `E` | Organiser le tableau de bord |
| `T` | Tout voir sur la page |
| `M` | Tout marquer comme lu sur la page |
| `L` | Ouvrir *À lire plus tard* |
| `H` | Ouvrir l'historique de lecture |
| `N` | Ouvrir le journal des notifications |
| `J` `K` | Article suivant ou précédent |
| `O` `V` | Ouvrir l'article ; le lire ici |
| `S` `U` | Garder l'article, ou le retirer ; le marquer lu ou non lu |
| `B` | Ajouter l'article au [balado](#balado), ou l'en retirer |
| `1` à `9` | Aller à la page de ce rang |
| `←` `→` | Page précédente ou suivante (sauf quand on se déplace au clavier dans un article ou une carte) |
| `?` | Afficher la liste des raccourcis |
| `Cmd`/`Ctrl`+`,` | Ouvrir les réglages |
| `Échap` | Fermer une fenêtre, annuler un glissement, quitter le mode affichage |

Les raccourcis à une seule touche se désactivent dans *Réglages → Général*, par exemple s'ils gênent la saisie vocale ;
`Cmd`/`Ctrl`+`K`, `Cmd`/`Ctrl`+`,` et `Échap` restent actifs.

**Au clavier.** `Tab` passe d'une commande à l'autre, dans l'ordre de la page. Un menu s'ouvre avec `Entrée` et se parcourt
avec les flèches, `Début`, `Fin` ou la première lettre d'un choix. Une fenêtre ou un menu ouvert garde le focus ; à la
fermeture, il revient où il était. Il reste aussi en place quand une carte se met à jour.

## Sans connexion

Quand le serveur ne répond pas (panne, avion, métro), Lookout s'ouvre quand même et montre les dernières données reçues sur cet
appareil, avec leur heure ; il se remet à jour dès que le serveur répond. Il faut l'avoir ouvert une fois par une adresse en
HTTPS. Les courriels, Home Assistant, les souvenirs et les images prises par le serveur n'en font pas partie. Une source lente n'est pas une
panne : tant que le serveur est là, la page l'attend.

Les articles de *À lire plus tard* se lisent aussi : leur texte est gardé sur l'appareil.

**Ce que vous faites sans connexion** — cocher un élément, écrire une note, marquer un article comme lu, garder un article ou le
retirer, changer un réglage — est gardé sur l'appareil, même si vous fermez Lookout, et part quand le serveur répond, réuni à ce qui
a changé ailleurs entre-temps.
Seuls les clés et les mots de passe tapés à ce moment-là sont à ressaisir.

La copie reste sur l'appareil et s'efface à la déconnexion. *Réglages → Général → Garder une copie sur cet appareil* la désactive,
sur cet appareil seulement.

## Sur iPhone et iPad

Dans Safari : *Partager → Sur l'écran d'accueil*. Lookout s'ouvre alors comme une app, en plein écran, et peut
recevoir des notifications. Tirez la page vers le bas pour l'actualiser. Les cartes passent sur une colonne, les onglets des pages se placent au bas de l'écran, et les réglages
s'affichent une rubrique à la fois, avec un bouton *Retour*.

<p><img src="../images/fr/telephone-tableau-de-bord.jpg" alt="Lookout sur téléphone" width="270"> <img src="../images/fr/telephone-reglages.jpg" alt="Lookout sur téléphone" width="270"> <img src="../images/fr/telephone-reglages-rubrique.jpg" alt="Lookout sur téléphone" width="270"></p>
