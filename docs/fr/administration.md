# Guide d'administration

*[English](../en/administration.md) · [Retour au sommaire](../README.md)*

Pour la personne qui installe Lookout et qui gère les profils. L'installation rapide est dans le
[README](../../README.fr.md) ; ce guide couvre le reste.

## Sommaire

- [Installation et première ouverture](#installation-et-première-ouverture)
- [HTTPS et proxy inverse](#https-et-proxy-inverse)
- [Profils](#profils)
- [Serveur](#serveur)
- [Clés partagées](#clés-partagées)
- [Connexion Google pour YouTube](#connexion-google-pour-youtube)
- [État des sources](#état-des-sources)
- [Envoi de courriels](#envoi-de-courriels)
- [Sauvegarde et restauration](#sauvegarde-et-restauration)
- [Mise à jour](#mise-à-jour)
- [Ce que contient le dossier de données](#ce-que-contient-le-dossier-de-données)
- [Sécurité](#sécurité)
- [Dépannage](#dépannage)

## Installation et première ouverture

![L'écran de connexion](../images/fr/connexion.jpg)

1. Lancez le conteneur comme indiqué dans le [README](../../README.fr.md#démarrage-rapide).
2. Ouvrez la page **tout de suite** et créez le compte administrateur. Tant qu'il n'existe pas, la première
   personne qui ouvre la page peut le créer.
3. Répondez aux questions d'accueil, ou passez-les.

Sur une installation neuve, l'écran de création propose aussi **Restaurer une sauvegarde…**, pour reprendre
une installation existante sur un nouveau serveur.

**Mise à jour depuis 2026.11.1** (avant les comptes) : le premier compte créé hérite des réglages existants,
clés comprises. Les anciens fichiers sont conservés dans `data/avant-les-comptes/`.

## HTTPS et proxy inverse

Lookout parle HTTP sur le port 8080 du conteneur. Placez-le derrière un proxy inverse qui fournit le HTTPS
(Nginx Proxy Manager, Caddy, Traefik). Le HTTPS est nécessaire pour :

- que les mots de passe ne circulent pas en clair ;
- les **notifications** ;
- les **clés d'accès** (Face ID, Touch ID) et la **copie hors connexion** ;
- la **connexion Google**.

Le proxy doit transmettre les en-têtes `X-Forwarded-Proto` et `X-Forwarded-Host`, ce que font ces outils par
défaut. Les proxys qui mettent les fichiers statiques en cache ne posent pas de problème : l'adresse des
fichiers de l'interface change à chaque version. L'en-tête `X-Forwarded-For` sert seulement à limiter les essais de
connexion : c'est la dernière adresse de la liste, celle que le proxy a constatée, qui compte.

## Profils

*Réglages → Profils.*

![La rubrique Profils](../images/fr/reglages-profils.jpg)

- **Créer un profil** : nom, mot de passe provisoire, rôle, et réglages de départ (ceux par défaut, ou une
  copie d'un autre profil, clés comprises). Le prénom, le résumé par courriel (adresse, activation, clé), le contenu des
  notes et les mots de passe des boîtes de courriel et des comptes CalDAV ne sont jamais copiés. La personne choisit son propre mot de passe à sa
  première connexion.
- **Rôles** : *Utilisateur* ou *Administrateur*. Il doit toujours rester au moins un administrateur.
- **Menu `⋯` d'un profil** :

| Entrée | Effet |
|---|---|
| Voir son tableau de bord | Ouvre le tableau de bord du profil en **lecture seule** |
| Appareils connectés… | Liste des appareils ; en déconnecter un, ou tous |
| Changer le mot de passe… | Le nouveau mot de passe est provisoire ; les appareils du profil sont déconnectés et ses clés d'accès retirées |
| Remplacer ses réglages par ceux de… | Copie d'un autre profil ; son prénom et son résumé par courriel ne changent pas |
| Supprimer… | Le dossier du profil est mis de côté (`profiles/supprime-<id>`), pas détruit |

- **Présence** : une pastille verte signale un profil en ligne, avec le nombre d'appareils et la dernière visite.
- **Lecture seule** : un bandeau le rappelle en permanence. Le serveur refuse toute écriture au nom de l'autre
  profil, et ses clés restent masquées. Ses courriels, ses notes, son historique, ses caméras, le détail de ses rendez-vous et ses
  listes de Home Assistant ne sont pas montrés.
- **Envoyer une section** : depuis le menu `⋯` d'une de vos cartes, *Envoyer à un profil…* dépose une copie
  indépendante chez un ou plusieurs profils, jetons compris (sauf le mot de passe d'une boîte de courriel ou d'un compte CalDAV). Elle apparaît dans
  leur page d'ici une minute.

### Mot de passe oublié

Un administrateur donne un nouveau mot de passe provisoire à une autre personne (*Changer le mot de passe…*). Si c'est
le **seul administrateur** qui a oublié le sien, il se refait sur le serveur, à côté de Lookout en marche :

```bash
docker exec lookout node server.js reset-password "Nom du profil"
```

La commande affiche un mot de passe provisoire. Connectez-vous avec lui d'ici une heure : Lookout demande aussitôt d'en
choisir un autre, les appareils de ce profil sont déconnectés et ses clés d'accès retirées. Sans nom, elle donne la liste des
profils. Les réglages ne changent pas.

## Serveur

*Réglages → Serveur.* Ce qui vaut pour toute l'installation.

![La rubrique Serveur](../images/fr/reglages-serveur.jpg)

| Réglage | Effet |
|---|---|
| Adresse de Lookout | Sert au bouton *Ouvrir Lookout* des courriels. Vide : celle par laquelle un administrateur arrive en HTTPS |
| Montrer les noms des profils | Désactivé, l'écran de connexion n'affiche plus aucun nom : chacun tape le sien |
| Me prévenir d'une nouvelle version | Une fois par jour, le serveur demande à GitHub la dernière version publiée ; rien d'autre ne lui est envoyé et rien n'est installé. Seuls les administrateurs sont prévenus, par un point sur la pastille du compte et dans son menu |

## Clés partagées

*Réglages → Clés partagées.* Ce que vous fournissez une fois pour toute l'installation. Un profil qui saisit sa
propre clé dans une section garde la sienne.

![La rubrique Clés partagées](../images/fr/reglages-cles.jpg)

| Clé | Sert à | Qui peut l'utiliser |
|---|---|---|
| TomTom | Trajets avec circulation | Tous les profils |
| API-Sports | Ligues API-Sports | Tous les profils |
| TMDB | Films de la section Sorties | Tous les profils |
| Anthropic | Résumé par courriel, résumé et traduction d'article, dialogue du balado | Les administrateurs, et les profils que vous cochez |
| Google Text-to-Speech | Voix du [balado](guide.md#balado) | Les administrateurs, et les profils que vous cochez |

Les clés enregistrées ne sont plus affichées à personne, pas même à un administrateur. Videz un champ pour
retirer une clé.

**Les clés Anthropic et Google Text-to-Speech sont les seules facturées à l'usage.** C'est pourquoi :

- les autres profils n'y ont droit que si vous les cochez, un par un (la même liste pour les deux) ;
- vous fixez le **modèle le plus coûteux permis** : un profil qui demande plus reçoit ce modèle ;
- le bloc **Dépense de la clé Anthropic partagée** montre, par profil, le nombre de résumés et le coût estimé
  du mois en cours, ainsi que le total du mois précédent ;
- le bloc **Dépense des voix Google du balado** fait de même pour les caractères envoyés à Google (épisodes et essais de
  voix), au tarif public de 30 $ US le million ; Google offre le premier million chaque mois.

Le coût est une estimation, en dollars américains, d'après les tarifs publics et les jetons réellement
consommés. La facture d'Anthropic fait foi.

**Ce qui part chez Anthropic.** Le résumé et la semaine en revue envoient les titres et les chapeaux des sections cochées.
*Demander à Lookout* envoie la question et les titres et chapeaux des articles choisis (60 au plus), jamais les réglages ni
les clés. Le coût de ces questions compte dans la dépense affichée ci-dessus.

**Obtenir la clé Google Text-to-Speech.** Le bouton **i** à côté du champ ouvre cette marche à suivre, avec les liens vers les bonnes pages. Dans la [console Google Cloud](https://console.cloud.google.com/), avec un
projet dont la facturation est activée :

1. *API et services → Bibliothèque* : activez **Cloud Text-to-Speech API**.
2. *API et services → Identifiants → Créer des identifiants → Clé API*.
3. Modifiez la clé : sous *Restrictions d'API*, ne permettez que *Cloud Text-to-Speech API*.
4. Collez-la dans *Clés partagées → Clé Google Text-to-Speech*.

Lookout utilise les voix *Chirp 3 HD*, facturées au caractère : un épisode de dix minutes en compte environ 9 000.
Consultez la [grille de Google](https://cloud.google.com/text-to-speech/pricing) pour le tarif et la part gratuite du
mois.

## Connexion Google pour YouTube

Facultatif. Elle permet à chaque profil de tenir sa section YouTube à jour d'après ses abonnements. Sans elle,
la liste des chaînes se tient à la main ou par import d'un fichier Google Takeout.

L'identifiant et le secret client **identifient cette installation** auprès de Google. Ils ne donnent accès au
compte de personne : chaque profil relie ensuite son propre compte et ne voit que ses propres abonnements.

1. Sur `console.cloud.google.com`, créez un projet.
2. Dans *API et services → Bibliothèque*, activez **YouTube Data API v3**.
3. Dans *Écran de consentement OAuth*, choisissez *Externe*, nommez l'application, et ajoutez la portée
   `youtube.readonly`.
4. Passez l'application **En production**. En mode *Test*, Google déconnecte chaque compte au bout de 7 jours.
   Sans validation par Google, un écran d'avertissement s'affiche à la connexion : c'est normal pour un usage
   personnel.
5. Dans *Identifiants*, créez un **ID client OAuth** de type *Application Web*.
6. Sous *URI de redirection autorisés*, ajoutez l'adresse que Lookout vous indique (bouton `i` de la rubrique) :
   `https://votre-adresse/api/google/callback`.
7. Copiez l'identifiant et le secret dans *Réglages → Clés partagées → Connexion Google*.

Lookout ne garde que le jeton durable de chaque profil, dans un fichier lisible par le serveur seulement. Il
n'entre pas dans la sauvegarde complète : après une restauration, chacun relie de nouveau son compte.

## État des sources

*Réglages → État des sources.* La liste des fils, ligues, trajets, calendriers, entités et boîtes de courriel qui ne répondent
plus, **tous profils confondus**, avec la durée de la panne et la dernière réponse reçue. L'état des services d'une section *Liens et
services* se voit dans sa carte.

![La rubrique État des sources](../images/fr/reglages-sources.jpg)

- Une source n'est connue qu'une fois sa section chargée au moins une fois.
- Une panne de quelques heures est souvent passagère.
- Une panne de plusieurs jours (pastille rouge à partir de trois jours) signale d'ordinaire une adresse qui a
  changé.

## Envoi de courriels

Le résumé quotidien est envoyé par courriel. *Réglages → Clés partagées → Envoi de courriels* :

| Champ | Valeur |
|---|---|
| Serveur | Le serveur SMTP de votre fournisseur de courriel ou d'un service d'envoi |
| Port et chiffrement | 587 avec STARTTLS (le plus courant), ou 465 avec TLS |
| Nom d'utilisateur et mot de passe | Ceux du compte d'envoi. Avec Gmail ou iCloud, créez un *mot de passe d'application* réservé à Lookout ; Outlook.com n'accepte plus de mot de passe |
| Adresse d'expédition | L'adresse qui figure comme expéditeur ; le fournisseur exige souvent que ce soit celle du compte |

Enregistrez, puis *Envoyer un courriel d'essai*. Le mot de passe reste sur le serveur et n'est plus affiché ; il
fait partie de la sauvegarde complète. Sans chiffrement, Lookout refuse de transmettre un mot de passe. Chaque
profil choisit ensuite, dans *Réglages → Résumé par courriel*, l'adresse qui reçoit son résumé.

## Sauvegarde et restauration

Quatre moyens, du plus simple au plus complet.

| Moyen | Contenu | Clés comprises |
|---|---|---|
| *Mes données → Exporter* | La configuration d'un seul profil | Non |
| *Sauvegarde → Télécharger* | Tous les comptes et leurs clés d'accès, profils, listes « à lire plus tard », historiques, réglages du serveur et clés partagées | Oui |
| Sauvegardes automatiques (`data/backups/`, et un second dossier si vous en donnez un) | Le même contenu, chaque nuit, quatorze jours gardés | Oui |
| Copie du dossier `/data` | Tout, y compris les abonnements aux notifications et les jetons Google | Oui |

![La rubrique Sauvegarde](../images/fr/reglages-sauvegarde.jpg)

**Sauvegarde complète** (*Réglages → Sauvegarde*)
- Votre mot de passe est redemandé pour télécharger comme pour restaurer.
- Le fichier contient les clés d'API en clair et les empreintes des mots de passe : gardez-le en lieu sûr.
- Il contient aussi les moments de [L'année](guide.md#lannée) de chaque profil. À la restauration, un mois absent du serveur revient ; un mois déjà là n'est pas touché.
- **Restaurer** remplace toute l'installation. Tout le monde doit se reconnecter avec le mot de passe qu'il
  avait au moment de la sauvegarde.
- Les données en place ne sont pas supprimées : elles sont déplacées dans `data/avant-restauration-<date>/`.
- Le fichier est vérifié en entier avant toute écriture ; un fichier invalide ne touche à rien.

**Sauvegardes automatiques**
- Chaque nuit, vers 3 h (heure du serveur), Lookout écrit une sauvegarde complète dans `data/backups/`
  (`lookout-AAAA-MM-JJ.json`) et ne garde que les quatorze plus récentes. Si le serveur était arrêté à ce
  moment, elle est faite à son prochain démarrage.
- *Réglages → Sauvegarde* les liste : chacune peut être téléchargée ou restaurée, mot de passe à l'appui.
  *Sauvegarder maintenant* en fait une sur-le-champ, par exemple avant une mise à jour.
- Ces fichiers contiennent les clés d'API : ils ne sont lisibles que par l'utilisateur du conteneur.
- **Second dossier** : les sauvegardes se trouvent sur le même disque que le reste. Pour vous protéger d'une panne,
  donnez au conteneur un dossier d'un autre disque ou d'un partage réseau, et nommez-le dans `LOOKOUT_BACKUP_DIR` :
  chaque sauvegarde y est recopiée, quatorze y sont gardées, et celles manquées pendant une absence du dossier sont
  rattrapées. L'utilisateur du conteneur (`1000`) doit pouvoir y écrire, et chaque installation doit avoir le sien.

  ```yaml
      environment:
        LOOKOUT_BACKUP_DIR: /backup
      volumes:
        - ./data:/data
        - /mnt/autre-disque/lookout:/backup
  ```

- Un échec, de la sauvegarde ou de sa copie, est annoncé à l'écran à un administrateur et reste affiché dans
  *Réglages → Sauvegarde* tant qu'il dure.
- Elles servent aussi de filet : si un fichier de comptes, de réglages ou de clés partagées est abîmé, Lookout le met
  de côté (`…-illisible-<date>.json`), reprend son contenu de la dernière sauvegarde et le signale à l'écran. Une liste
  de comptes illisible ou disparue n'est jamais prise pour une installation neuve : sans sauvegarde où la reprendre,
  le serveur refuse de démarrer et dit pourquoi dans son journal.

## Mise à jour

```bash
docker compose pull && docker compose up -d
```

Les sessions survivent à une mise à jour : personne n'a à se reconnecter. Les dernières données reçues s'affichent aussitôt, sans
attendre que chaque source réponde. Une page restée ouverte détecte la nouvelle version et se recharge d'elle-même, ou le propose
si vous êtes en train de faire quelque chose.

| Étiquette d'image | Contenu |
|---|---|
| `latest` | Dernière version officielle |
| `2026.12.29` | Une version précise |
| `test` | Branche de développement, pour essayer avant une version |

## Ce que contient le dossier de données

| Fichier ou dossier | Contenu |
|---|---|
| `users.json` | Comptes : nom, rôle, empreinte du mot de passe (scrypt), clés d'accès (partie publique), empreintes de la clé de partage et de la clé MCP |
| `sessions.json` | Sessions ouvertes (seule l'empreinte du jeton y est écrite) |
| `shared-keys.json` | Clés partagées et règles d'accès à la clé Anthropic |
| `server.json` | Réglages du serveur (adresse, noms à la connexion, avis de nouvelle version) |
| `cache.json` | Dernières données reçues, pour s'afficher dès un redémarrage ; sans les courriels ni Home Assistant. Peut être supprimé |
| `usage.json` | Usage des clés Anthropic, par profil et par mois (13 mois) |
| `health.json` | État des sources |
| `push-keys.json` | Clés du serveur pour les notifications |
| `geocode.json` | Cache des adresses des trajets |
| `gas.json` | Prix moyen de l'essence des deux dernières semaines, sans adresse |
| `usual.json` | Durées des trajets surveillés, sans adresse, pour connaître leur durée habituelle |
| `profiles/<id>/config.json` | Réglages du profil, clés comprises |
| `seen.json` | Moment où chaque article a été reçu (étiquette *Nouveau*) |
| `bindings.json` | Serveurs à qui chaque jeton a servi (empreintes seulement) |
| `podcasts/<id>/` | Balados du profil : épisodes (MP3 et transcription, gardés aussi longtemps que le profil l'a choisi), file d'articles du prochain épisode et jeton du fil privé |
| `week/` | Semaine en revue : un fichier JSON par profil, avec les sujets notés des huit derniers jours. Supprimé avec le profil ; se refait de lui-même s'il est perdu |
| `year/<id>/` | L'année : un fichier JSON par mois et par profil, avec ses moments marquants et les sujets dont ils sont tirés (200 au plus). Supprimé avec le profil. Les moments entrent dans la sauvegarde complète ; les sujets, non |
| `podcast-samples/` | Extraits de voix entendus dans *Réglages → Balado*, faits une fois par voix |
| `pages.json` | Pages suivies : le texte de la dernière lecture de chacune (60 000 caractères au plus) et son dernier changement ; oubliée trente jours après sa dernière lecture |
| `rules.json` | Moment du dernier passage des règles automatiques de chaque profil |
| `transit/` | Horaires des sociétés de transport : l'archive GTFS téléchargée (400 Mo au plus), son index et les horaires préparés des arrêts choisis. Ce qu'aucun profil n'utilise plus est retiré après un jour. Peut être supprimé : tout se retélécharge |
| `profiles/<id>/read-state.json` | Articles lus (`read.json` : ancien format, gardé tel quel) |
| `profiles/<id>/digest.json`, `notify.json` | Derniers envois du résumé par courriel et du résumé du matin, rappels déjà faits |
| `profiles/<id>/saved.json`, `texts/` | Articles gardés « à lire plus tard », et leur texte |
| `profiles/<id>/versions/` | Réglages précédents du profil, clés comprises (quarante au plus ; soixante jours, sauf les dix derniers) |
| `profiles/<id>/history.json` | Articles ouverts (mille au plus, quatre mois) |
| `profiles/<id>/push.json` | Appareils abonnés aux notifications, et ce que chacun refuse |
| `profiles/<id>/notices.json` | Journal des notifications (deux cents au plus, trente jours) |
| `profiles/<id>/google.json` | Jeton du compte Google relié |
| `avant-les-comptes/` | Réglages d'avant la version multiutilisateur |
| `avant-restauration-<date>/` | Données en place avant une restauration |
| `profiles/supprime-<id>/` | Profil supprimé, gardé au cas où |

Les trois derniers ne sont jamais nettoyés automatiquement : supprimez-les quand vous n'en avez plus besoin.

## Sécurité

- **Mots de passe** : hachés avec scrypt, jamais enregistrés en clair. Huit caractères au moins pour un nouveau mot de
  passe ; ceux déjà choisis restent valables.
- **Sessions** : témoin `HttpOnly`, `SameSite=Lax`, prolongé chaque semaine tant que l'appareil sert. Elles tombent à la
  déconnexion, au changement de mot de passe, ou après six mois sans visite. Chacun voit ses appareils et peut les
  déconnecter un à un (*Réglages → Mon compte*).
- **Tentatives de connexion** : après cinq échecs en dix minutes depuis une adresse, elle est mise en attente cinq
  minutes. Chaque profil a aussi sa propre limite (trente échecs), quelle que soit l'adresse ; elle ne touche pas les
  adresses d'où il est déjà connecté.
- **Fichiers de données** : lisibles par le seul utilisateur du conteneur, et écrits d'un seul coup : une coupure ne
  laisse jamais de fichier tronqué.
- **Clés d'accès** : le serveur ne garde que leur partie publique ; elles demandent toujours le doigt, le visage ou le code de
  l'appareil, et ne servent qu'à l'adresse où elles ont été créées.
- **Écran de connexion** : les noms des profils peuvent y être cachés (*Réglages → Serveur*).
- **Copie hors connexion** : elle reste dans le navigateur de l'appareil et s'efface à la déconnexion. Elle n'est pas offerte quand
  `LOOKOUT_PASSWORD` est défini, ni sans HTTPS. Les changements qui attendent le serveur y restent aussi, sans les clés ni les mots
  de passe.
- **Requêtes venues d'un autre site** : toute requête qui modifie quelque chose doit porter un en-tête que seul
  Lookout ajoute.
- **Clés et jetons** : en écriture seule. Le serveur ne les renvoie jamais au navigateur ; ils sont absents des
  exports de profil. Ils sont cachés pendant la saisie, et la page n'en garde rien une fois enregistrés. Ils sont
  enregistrés en clair sur le disque : protégez `/data`. Un jeton (Home Assistant, en-tête
  d'une API JSON, boîte de courriel, compte CalDAV, service de la maison) ne part que vers le serveur qui l'a déjà accepté ; pour une autre adresse, il faut
  le ressaisir. Le mot de passe que contient l'adresse d'un fil ou d'une API (`https://nom:motdepasse@…`) est masqué aussi.
- **Clé MCP** : celle d'un assistant (Claude ou un autre), propre à un profil. Elle permet de lire ce que son tableau de bord montre,
  courriels non lus compris, et d'ajouter à ses listes, à son agenda et à « À lire plus tard » ; jamais de supprimer ni de toucher aux
  réglages. Le serveur n'en garde que l'empreinte ; vingt essais manqués depuis une adresse la mettent en attente, et elle tombe quand
  un administrateur donne un nouveau mot de passe. L'adresse `/mcp` refuse les pages d'un autre site. Derrière `LOOKOUT_PASSWORD`,
  l'assistant envoie la clé dans l'en-tête `X-Lookout-Key`, en plus du mot de passe global.
- **Clé de partage** : celle d'un raccourci qui garde des pages. Elle ne permet qu'une chose, ajouter une page à la liste de son profil ; le
  serveur n'en garde que l'empreinte, elle suit les mêmes limites d'essais qu'une connexion, et tombe quand un administrateur donne
  un nouveau mot de passe.
- **Certificat non reconnu** : accepté service par service (médias, souvenirs, mesures), seulement si la personne le coche. La clé ne suit
  jamais une redirection vers une autre machine, et les images de ces services sont désignées par un numéro, jamais par un chemin.
- **Ce que le serveur visite** : les adresses que chaque profil met dans ses sections, y compris sur votre réseau local (services
  surveillés, pages suivies, caméras, Home Assistant, calendriers, médias, mesures, API, horaires de transport). Ne créez de profil qu'aux personnes à qui vous feriez confiance sur ce réseau.
- **Lecteur d'article** : il n'ouvre jamais une adresse du réseau local, même atteinte par une redirection.
- **Notifications** : les adresses d'envoi sont limitées aux services d'Apple, Google, Mozilla et Microsoft.
  Un abonnement est lié à la session de l'appareil et disparaît avec elle.
- **Barrière supplémentaire** : `LOOKOUT_PASSWORD` ajoute une authentification HTTP Basic devant tout le reste. Après
  vingt mauvais essais, une adresse (ou un bloc IPv6 /64) attend cinq minutes. Le fil privé du balado est derrière elle
  aussi : donnez ce nom et ce mot de passe à l'app de balados.

Ne publiez pas Lookout directement sur Internet sans HTTPS.

## Dépannage

| Symptôme | Cause probable | Remède |
|---|---|---|
| Le conteneur s'arrête : « ne peut pas écrire dans /data » | Dossier créé par Docker au nom de `root` | `sudo chown 1000:1000 /chemin/data` |
| Le conteneur s'arrête : « ne peut pas lire ou réécrire ces fichiers » | Dossier restauré ou copié sous un autre compte | `sudo chown -R 1000:1000 /chemin/data` ; rien n'a été modifié |
| Le conteneur s'arrête : « Les comptes ne peuvent pas être lus » | `users.json` abîmé ou absent, sans sauvegarde | Remettre une copie du fichier ; pour repartir à neuf, vider aussi `profiles/` |
| Mot de passe du seul administrateur oublié | — | `docker exec lookout node server.js reset-password "Nom"` (voir [Mot de passe oublié](#mot-de-passe-oublié)) |
| « La copie des sauvegardes dans le second dossier a échoué » | Dossier absent, plein ou non accessible en écriture | Vérifier le montage et `sudo chown 1000:1000 /chemin/du/dossier` |
| « L'adresse du serveur a changé : ressaisissez le jeton » | Adresse modifiée dans une section Home Assistant ou API JSON, une boîte de courriel ou un compte CalDAV | Ressaisir le jeton ou le mot de passe, ou remettre l'ancienne adresse |
| « Ce site limite les demandes : nouvel essai dans … » | Le site (souvent Reddit ou Google Actualités) n'en accepte que quelques-unes à la fois | Attendre : Lookout reprend de lui-même, et garde les derniers articles |
| « Certificat non reconnu » dans *Médias*, *Souvenirs* ou *Mesures* | Certificat fait maison (Portainer, par exemple) | Cocher *Accepter un certificat non reconnu* pour ce service |
| Pas de bouton *Ajouter* dans l'agenda | Calendrier suivi par son adresse, ou compte en lecture seule | Utiliser un compte CalDAV où vous pouvez écrire, ou un calendrier local de Home Assistant |
| Pas de bouton *Ajouter une clé d'accès* | Adresse sans HTTPS, ou adresse numérique | Ouvrir Lookout par un nom, en HTTPS |
| Une clé d'accès n'est pas proposée | Créée à une autre adresse | Se connecter par le mot de passe, puis en ajouter une à cette adresse |
| « Connexion refusée : vérifiez l'utilisateur et le mot de passe d'application » | Mot de passe principal du compte, refusé par Gmail et iCloud | Créer un mot de passe d'application ; Outlook.com n'en accepte aucun |
| Beaucoup de sources en erreur en même temps | DNS du conteneur | Vérifier le DNS de Docker (`/etc/docker/daemon.json`) |
| L'interrupteur des notifications est grisé | Pas de HTTPS, ou app non ouverte depuis l'écran d'accueil (iPhone) | Voir la phrase sous l'interrupteur |
| Notification d'essai « envoyée », rien n'apparaît | Notifications du navigateur bloquées par le système | Réglages du système → Notifications |
| Google refuse la connexion (`redirect_uri_mismatch`) | Adresse de redirection différente de celle déclarée | Copier exactement celle du bouton `i` |
| Le compte Google se délie chaque semaine | Application Google restée en mode *Test* | La passer *En production* |
| « Clé Anthropic partagée non offerte à ce profil » | Profil non coché | *Clés partagées → Qui peut utiliser la clé Anthropic* |
| Une section ne se met pas à jour plus vite | Intervalle de la section | Le réduire dans les réglages de la section |
| « Préparation de l'horaire de … » dure | Première préparation d'un gros horaire (plusieurs minutes sur un petit serveur) | Attendre : la carte se met à jour d'elle-même. Le journal du conteneur dit si l'archive est illisible ou trop grosse |
| *Transport en commun* : « Temps réel : Erreur HTTP 401 » ou 403 | Clé du temps réel absente ou refusée | Vérifier la clé ; la carte montre l'horaire prévu en attendant |
| « Le temps réel n'est pas à jour » | La société ne met plus son temps réel à jour | Rien à faire : la carte montre l'horaire prévu |
| Un assistant MCP reçoit « Clé MCP inconnue » | Clé remplacée ou retirée ; ou, derrière `LOOKOUT_PASSWORD`, clé envoyée dans `Authorization` | Recréer la clé (*Mon compte → Assistant (MCP)*) ; derrière le mot de passe global, utiliser l'en-tête `X-Lookout-Key` |

Le journal du conteneur (`docker logs lookout`) nomme chaque source en échec et chaque notification refusée.
