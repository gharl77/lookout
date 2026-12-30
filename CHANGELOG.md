# Notes de version / Release notes

Les versions sont numérotées `année.mois.numéro`. / Releases are numbered `year.month.number`.

## 2026.12.34

### Français

Les derniers constats mineurs des deux revues.

- **Résumé et balado du jour** : cocher le jour d'aujourd'hui après l'heure d'envoi ne fait plus partir (et facturer) l'envoi dans la minute ; il attend demain, comme pour une heure changée.
- **Couverture comparée** : la copie gardée tient compte du texte des articles, plus seulement de leur longueur.
- **Dates en français** : « 1er décembre 2026 » est lu comme une date.
- **Suivre un site ou un sujet** : « Annuler » pendant la recherche n'ajoute plus la section à l'arrivée de la réponse.
- **Accueil** : fermer la fenêtre à l'étape des équipes termine l'accueil avec les choix déjà faits, au lieu de laisser un état à moitié appliqué.
- **Widgets, météo** : les jours de prévision se nomment au fuseau de l'endroit, même si le téléphone est ailleurs. Le script Scriptable est à recopier.
- **Hors ligne** : la page n'est mise en copie qu'une fois tous ses fichiers reçus.

### English

The last minor findings of the two reviews.

- **Daily digest and podcast**: ticking today's day after the sending time no longer sends (and bills) within the minute; it waits for tomorrow, as when the time is changed.
- **Compared coverage**: the cached copy depends on the text of the articles, no longer only on their length.
- **French dates**: "1er décembre 2026" is read as a date.
- **Follow a site or a topic**: "Cancel" during the search no longer adds the section when the answer arrives.
- **Welcome**: closing the window at the teams step finishes the welcome with the choices already made, instead of leaving a half-applied state.
- **Widgets, weather**: forecast days are named in the place's time zone, even when the phone is elsewhere. The Scriptable script must be copied again.
- **Offline**: the page is cached only once all its files have been received.

## 2026.12.33

### Français

- Un test du calendrier (un vol vers Vancouver) dépendait de la base de fuseaux horaires de la machine et faisait échouer la construction de l'image : il prend un fuseau qui ne change pas d'une base à l'autre. Aucun changement dans Lookout lui-même ; c'est la première image qui porte les corrections de 2026.12.32.

### English

- A calendar test (a flight to Vancouver) depended on the machine's time zone database and made the image build fail: it now uses a zone that does not differ between databases. No change in Lookout itself; this is the first image carrying the fixes of 2026.12.32.

## 2026.12.32

### Français

Corrections trouvées par deux revues indépendantes du code entier.

- **L'année, changement de mois** : le premier du mois, un sujet de la veille reste dans le mois de la veille, à sa date, au lieu d'entrer dans le nouveau mois (les nouvelles du 31 décembre ne passent plus en janvier).
- **L'essentiel** : un titre qui contient « deal » au sens d'un accord (de paix, commercial, un contrat) n'est plus écarté comme un rabais.
- **Règles automatiques** : un article qu'une autre copie du même fil (autre profil, autre langue) avait reçu d'abord n'est plus manqué.
- **Sécurité des comptes** : un mot de passe redonné en ligne de commande retire aussi les clés de widget, MCP et de partage, et le fil de balado est renouvelé au mot de passe suivant ; en IPv6, un appareil déjà connecté n'est plus bloqué par les essais ratés d'un tiers ; copier un profil ne copie plus l'adresse de la liseuse.
- **Lecteur** : une page aux figures imbriquées par milliers ne fige plus le serveur ; une page sans image ne reçoit plus sa propre adresse comme image.
- **Balado** : un MP3 interrompu par l'app ne laisse plus de fichier ouvert sur le serveur ; pendant une écoute, la liste des épisodes se met à jour (épisode prêt, ajouté ou supprimé).
- **À lire plus tard** : plus de 300 gestes d'un coup (« Tout retirer », longue période hors ligne) partent en plusieurs lots, sans rien perdre.
- **Calendrier** : un rendez-vous dont le début et la fin sont dans deux fuseaux (un vol) finit à la bonne heure ; le début de la journée est juste les jours de changement d'heure ; le match d'une équipe suivie reste à l'agenda jusqu'à sa fin ; la vue mois suit le jour qui change quand la page reste ouverte ; un nouveau rendez-vous créé tard ne finit plus à l'heure où il commence.
- **Échéances** : une échéance mensuelle au 31 revient au 31 après un mois plus court, au lieu de rester au 28.
- **Dates d'ici plutôt que de Greenwich** : sorties de films et de livres (Radarr, Bookshelf) au bon jour, premières de séries, nom du fichier EPUB, et la date donnée à Claude dans « Demander à Lookout ».
- **Sports (API-Sports)** : un match encore en cours à minuit n'est plus figé « en direct » jusqu'au matin.
- **Widgets hors ligne** : chaque taille a sa copie ; un match commencé depuis plus de quatre heures n'est plus montré « En cours » ; l'écran verrouillé dit « Hors ligne » et l'heure de la copie. Le script Scriptable est à recopier.
- **Divers** : le calendrier Home Assistant de deux profils copiés ne partage plus sa copie ; un rafraîchissement raté ne remet plus des articles lus en non lus ; L'année n'affiche plus une réponse en retard et dit une erreur au changement d'année ; les contours des pannes Hydro-Québec sont redemandés après un échec ; une page suivie très longue ne signale plus de faux changements ; deux textes manquants en anglais.

### English

Fixes found by two independent reviews of the whole code.

- **Yearbook, month change**: on the first of the month, a story from the day before stays in that day's month, at its date, instead of entering the new month (December 31 news no longer moves to January).
- **Top stories**: a headline with "deal" meaning an agreement (peace, trade, a contract) is no longer dropped as a sale.
- **Automatic rules**: an article that another copy of the same feed (another profile, another language) had received first is no longer missed.
- **Account security**: a password reset from the command line also removes the widget, MCP and sharing keys, and the podcast feed is renewed at the next password; over IPv6, a device already signed in is no longer locked out by someone else's failed attempts; copying a profile no longer copies the e-reader address.
- **Reader**: a page with thousands of nested figures no longer freezes the server; a page without an image no longer gets its own address as its image.
- **Podcast**: an MP3 interrupted by the app no longer leaves a file open on the server; while listening, the episode list updates (episode ready, added or deleted).
- **Read later**: more than 300 actions at once ("Remove all", a long time offline) are sent in several batches, losing nothing.
- **Calendar**: an event that starts and ends in two time zones (a flight) ends at the right time; the start of the day is right on clock-change days; a followed team's game stays on the agenda until it ends; the month view follows the day when the page stays open; a new event created late no longer ends when it starts.
- **Due dates**: a monthly due date on the 31st returns to the 31st after a shorter month, instead of staying on the 28th.
- **Local dates rather than Greenwich**: movie and book releases (Radarr, Bookshelf) on the right day, series premieres, the EPUB file name, and the date given to Claude in "Ask Lookout".
- **Sports (API-Sports)**: a game still in progress at midnight is no longer frozen "live" until morning.
- **Widgets offline**: each size has its own copy; a game started more than four hours ago is no longer shown as "Now"; the lock screen says "Offline" and the time of the copy. The Scriptable script must be copied again.
- **Misc.**: the Home Assistant calendar of two copied profiles no longer shares its cached copy; a failed refresh no longer marks read articles as unread; the yearbook no longer shows a late answer and reports an error when changing year; Hydro-Québec outage outlines are requested again after a failure; a very long watched page no longer reports false changes; two missing English texts.

## 2026.12.31

### Français

Corrections trouvées en relisant les derniers jours (L'année et les widgets).

- **Widgets, titres d'une section** : les articles les plus récents d'abord, toutes sources confondues, et sans ceux que la section écarte (mots écartés, âge maximal). Avant, c'étaient les premiers articles de la première source. Un même article repris par deux sections d'une page n'apparaît qu'une fois.
- **Widgets, page sans fils** : une page qui ne contient que L'essentiel montre L'essentiel, plutôt que « Aucun titre ».
- **Widgets hors ligne** : un rendez-vous fini ne s'affiche plus « En cours », ni une journée entière passée « Aujourd'hui », ni la prévision de la veille « Auj. ».
- **Widgets, météo** : le maximum et le minimum du jour se lisent à la date, au fuseau de l'endroit — plus ceux de la veille juste après minuit, ni un jour perdu au changement d'heure.
- **Widgets, écran verrouillé** : le rond de l'agenda dit le jour quand le rendez-vous n'est pas aujourd'hui ; le widget se pose aussi quand Scriptable ne signale que l'écran verrouillé. Les photos se chargent l'une après l'autre, pour ménager la mémoire du widget.
- **L'année, fin de mois** : si Claude ne répond pas au moment d'arrêter un mois fini, le mois garde les moments que Claude avait déjà choisis, au lieu de les remplacer par un classement selon la couverture.
- **L'année, sauvegarde** : une sauvegarde restaurée en cours de mois n'arrête plus ce mois ; il continue de se remplir et garde les moments de la sauvegarde.
- **L'année, page** : un moment retiré ou remis pendant qu'un mois se refait reste retiré ou remis ; « Annuler » se voit tout de suite, même après un mois refait ; changer d'année pendant qu'un mois se refait ne mélange plus les années. Le message d'un mois encore vide ne parle d'activation que si l'année vient d'être activée.
- Un changement de réglages de l'année pendant un relevé est pris en compte par ce relevé.

### English

Fixes found while reviewing the last few days (the yearbook and the widgets).

- **Widgets, a section's headlines**: the most recent articles first, across all sources, and without those the section filters out (muted words, maximum age). Before, they were the first articles of the first source. An article carried by two sections of a page appears once.
- **Widgets, a page without feeds**: a page holding only Top stories shows Top stories, rather than "No headlines".
- **Widgets offline**: a finished event no longer shows as "Now", nor a past all-day event as "Today", nor yesterday's forecast as "Today".
- **Widgets, weather**: today's high and low are read by date, in the place's time zone — no longer yesterday's just after midnight, and no day lost on a clock change.
- **Widgets, lock screen**: the agenda circle tells the day when the event is not today; the widget also shows when Scriptable only reports the lock screen. Photos load one after the other, to spare the widget's memory.
- **Yearbook, end of month**: if Claude does not answer when a finished month is closed, the month keeps the moments Claude had already chosen, instead of replacing them with a coverage ranking.
- **Yearbook, backup**: a backup restored in the middle of a month no longer closes that month; it keeps filling up and keeps the backup's moments.
- **Yearbook, page**: a moment removed or restored while a month is being redone stays removed or restored; "Undo" shows at once, even after a month was redone; switching year while a month is being redone no longer mixes years. The message of a month still empty only mentions activation when the yearbook has just been turned on.
- A change of yearbook settings during a reading is taken into account by that reading.

## 2026.12.30

### Français

- **Widgets pour l'iPhone, nouveau visuel** : chaque nouvelle montre son titre sur deux lignes, son média et son âge dessous, et sa photo à droite ; le logo de Lookout est en tête des titres. Un moyen montre deux nouvelles, un grand quatre.
- Le résumé affiche la température avec son symbole plutôt qu'un mot coupé, et le petit widget utilise toute sa hauteur.
- Les autres widgets (agenda, année…) reprennent la même présentation : le titre d'abord, le détail en gris dessous.

### English

- **iPhone widgets, new look**: each story shows its title on two lines, its outlet and age below, and its photo on the right; Lookout's logo heads the headlines. A medium widget shows two stories, a large one four.
- The summary shows the temperature with its symbol rather than a truncated word, and the small widget uses its full height.
- The other widgets (agenda, yearbook…) follow the same layout: the title first, the detail in grey below.

## 2026.12.29

### Français

- **Widgets pour l'iPhone** : les titres peuvent venir d'une seule page ou d'une seule section. Ajoutez son nom après le mot du widget : `titres Actualités`, `resume Actualités`. Sans nom, ils viennent toujours de *L'essentiel*, qui classe tous vos fils ensemble.
- Sans nom, la section de titres est maintenant la première dans l'ordre de vos pages.

### English

- **iPhone widgets**: headlines can come from a single page or section. Add its name after the widget's word: `headlines News`, `summary News`. Without a name, they still come from *Biggest stories*, which ranks all your feeds together.
- Without a name, the headlines section is now the first one in the order of your pages.

## 2026.12.28

### Français

- **Widgets pour l'iPhone** : le script de Scriptable fait maintenant huit widgets, choisis par un mot dans le champ « Parameter » : `resume`, `titres`, `agenda`, `meteo`, `trajets`, `match`, `balado`, `annee`.
- Chacun existe en petit, moyen et grand, et sur l'écran verrouillé (rectangle, ligne, rond). Les couleurs suivent le mode clair ou sombre de l'iPhone.
- Dans un widget de titres moyen ou grand, chaque titre ouvre son article. Sans réseau, un widget montre les dernières données reçues.
- `/widget` accepte `show=` pour ne rendre que ce qu'un widget montre ; sans lui, la réponse est celle d'avant, et un script déjà installé continue de fonctionner.

### English

- **iPhone widgets**: the Scriptable script now makes eight widgets, chosen by a word in the Parameter field: `summary`, `headlines`, `agenda`, `weather`, `commute`, `game`, `podcast`, `year`.
- Each comes in small, medium and large, and on the Lock Screen (rectangle, line, circle). Colours follow the iPhone's light or dark mode.
- In a medium or large headlines widget, each headline opens its article. Without a network, a widget shows the last data it received.
- `/widget` accepts `show=` to return only what a widget shows; without it, the answer is the same as before, and a script already installed keeps working.

## 2026.12.27

### Français

- **L'année** est maintenant une page, et non une fenêtre : les moments de l'année défilent mois après mois, avec un repère des mois sur le côté (en bande sur un téléphone), des catégories en couleur avec leur nombre, et une recherche.
- La page a son adresse (`#annee/2026`) : le bouton Retour du navigateur ramène au tableau de bord, et elle se garde en signet.
- Un moment retiré s'annule depuis le message qui s'affiche ; les mois vides de suite tiennent en une ligne.

### English

- **Yearbook** is now a page, not a window: the year's moments scroll month after month, with a month index on the side (a strip on a phone), coloured categories with their count, and a search.
- The page has its own address (`#annee/2026`): the browser's Back button returns to the dashboard, and it can be bookmarked.
- Removing a moment can be undone from the message that appears; consecutive empty months fit on one line.

## 2026.12.26

### Français

- **L'année** : un calendrier des moments marquants de chaque mois, gardés d'année en année et rangés par catégorie (Québec, Canada, Monde, Sport, ou les vôtres). Il s'active dans *Réglages → L'année* ; le bouton au calendrier de la barre du haut l'ouvre.
- Claude choisit et résume les moments, chaque semaine puis une dernière fois quand le mois finit, avec la clé du résumé par courriel. Sans clé, les sujets les plus couverts de chaque page sont gardés tels quels.
- La date et les sources d'un moment viennent de vos fils. L'archive commence le jour où elle est activée.
- Un moment se retire ; un mois se refait. Les moments entrent dans la sauvegarde complète.

### English

- **Yearbook**: a calendar of each month's highlights, kept year after year and sorted by category (Québec, Canada, World, Sports, or your own). Turn it on in *Settings → Yearbook*; the calendar button in the top bar opens it.
- Claude chooses and summarizes the moments, every week then one last time when the month ends, with the email summary's key. Without a key, the most covered topics of each page are kept as they are.
- A moment's date and sources come from your feeds. The archive starts the day it is turned on.
- A moment can be removed; a month can be redone. The moments are part of the full backup.

## 2026.12.25

### Français

- Widget iPhone : il a maintenant sa propre clé, qui ne fait que lire (*Réglages → Mon compte → Widget pour l'iPhone*). **La clé MCP n'ouvre plus `/widget`** : un widget déjà fait avec elle demande une clé de widget.
- Widget iPhone : *Copier le script* donne le script Scriptable avec l'adresse et la clé déjà remplies.
- Widget iPhone : un rendez-vous qui n'est pas aujourd'hui est montré avec son jour, et un événement d'une journée entière ne cache plus un rendez-vous à heure fixe.
- Météo aux rendez-vous : des services lents ne retiennent plus l'agenda ; la météo s'ajoute dès qu'elle arrive.
- Livre EPUB : au-delà de vingt articles, Lookout le dit et fait plusieurs livres (cinq au plus).

### English

- iPhone widget: it now has its own key, which only reads (*Settings → My account → iPhone widget*). **The MCP key no longer opens `/widget`**: a widget already made with it needs a widget key.
- iPhone widget: *Copy the script* gives the Scriptable script with the address and key already filled in.
- iPhone widget: an appointment that is not today is shown with its day, and an all-day event no longer hides a timed appointment.
- Weather at appointments: slow services no longer hold up the calendar; the weather is added as soon as it arrives. The English text now reads "70% chance of rain".
- EPUB book: beyond twenty articles, Lookout says so and makes several books (five at most).

## 2026.12.24

### Français

- Livre EPUB pour une liseuse : le bouton *Livre EPUB* de À lire plus tard (les articles montrés, vingt au plus) et le bouton à livre du lecteur (l'article ouvert) font un livre à télécharger ou à envoyer par courriel à la liseuse (nouveau réglage *Liseuse*, dans Général). Les titres, listes, citations et liens sont gardés, sans les images.
- Le courriel peut maintenant porter une pièce jointe.

### English

- EPUB book for an e-reader: the *EPUB book* button of Read later (the articles shown, twenty at most) and the book button of the reader (the open article) make a book to download or to email to the e-reader (new *E-reader* setting, in General). Titles, lists, quotes and links are kept, without images.
- Emails can now carry an attachment.

## 2026.12.23

### Français

- Balado d'une seule nouvelle : *Raconter en balado*, dans la couverture d'une nouvelle de *L'essentiel* ou d'un sujet des fils, prépare un épisode qui la raconte média par média.
- Météo aux rendez-vous : un réglage de la section Agenda (éteint au départ) montre, pour un rendez-vous des trois prochains jours qui a un lieu, le temps prévu à cet endroit et à cette heure.
- Widget iPhone : le point d'accès `/widget` (clé MCP, lecture seule) rend les titres, la météo et le prochain rendez-vous, et le script `docs/scriptable-lookout.js` en fait un widget Scriptable.

### English

- One-story podcast: *Tell it as a podcast*, in the coverage of a *Biggest stories* story or a subject from the feeds, prepares an episode that tells it outlet by outlet.
- Weather at appointments: a setting of the Calendar section (off at first) shows, for an event in the next three days that has a place, the forecast there at that time.
- iPhone widget: the `/widget` endpoint (MCP key, read-only) returns headlines, weather and the next appointment, and the `docs/scriptable-lookout.js` script makes a Scriptable widget of it.

## 2026.12.22

### Français

- Traduction des titres plus fiable : Claude doit répondre dans une forme imposée, et un paquet refusé ou illisible est coupé en deux au lieu d'être perdu et repayé. Si la traduction échoue, le réglage dit pourquoi.
- Réglages → Général : des pastilles choisissent les langues à traduire, et *Traduire le texte à l'ouverture d'un article* traduit aussi le texte dans le lecteur.
- Un article de Google Actualités traduit s'ouvre de nouveau dans le lecteur, se garde et se met au balado : l'adresse est retrouvée avec le titre d'origine.
- Les mots masqués, les règles automatiques, les notifications et *Demander à Lookout* comprennent aussi le titre traduit.
- *Demander à Lookout* : les sources citées se gardent pour plus tard et entrent dans l'historique.
- Semaine en revue : un courriel en échec n'annule plus le balado de la semaine ; restaurer une sauvegarde le jour même ne renvoie plus rien ; *Préparer maintenant* ne paie plus Claude quand un épisode est déjà en préparation.

### English

- More reliable title translation: Claude must answer in a fixed shape, and a refused or unreadable batch is split in two instead of being lost and paid again. If translation fails, the setting says why.
- Settings → General: chips choose the languages to translate, and *Translate the text when an article is opened* also translates the text in the reader.
- A translated Google News article opens in the reader again, can be saved and added to the podcast: the address is found with the original title.
- Muted words, automatic rules, notifications and *Ask Lookout* understand the translated title as well.
- *Ask Lookout*: cited sources can be saved for later and enter the history.
- Weekly review: a failing email no longer cancels the week's podcast; restoring a backup the same day sends nothing again; *Prepare now* no longer pays Claude when an episode is already being made.

## 2026.12.21

### Français

- Traduction des titres : les clés du cache des traductions passent à SHA-256, à la demande de l'analyse de sécurité. Rien ne
  change à l'usage.

### English

- Translated titles: the keys of the translation cache now use SHA-256, as asked by the security scan. Nothing changes in use.

## 2026.12.20

### Français

- Traduction des titres et des résumés : *Réglages → Général → Traduire les titres et les résumés* met dans la langue de Lookout
  ceux des articles écrits dans une autre, sur les cartes, dans *L'essentiel* et dans les notifications. Claude Haiku s'en charge
  avec votre clé Anthropic, seulement pour ces articles, et une seule fois par article. Une icône marque un titre traduit. La
  recherche et les mots-clés valent toujours dans la langue d'origine. Le réglage est éteint au départ.

### English

- Translated titles and summaries: *Settings → General → Translate titles and summaries* puts into Lookout's language those of
  articles written in another, on cards, in *Biggest stories* and in notifications. Claude Haiku does it with your Anthropic key, only
  for those articles, once per article. An icon marks a translated title. Search and keywords still work in the original language.
  The setting is off at first.

## 2026.12.19

### Français

- Semaine en revue : elle ne part plus deux fois. Le courriel du résumé du jour, envoyé à la même heure, effaçait la note
  « semaine déjà faite » ; le courriel et l'épisode de la semaine repartaient alors une minute plus tard.
- Balado : le titre d'un épisode planifié commence par « Résumé du jour : » ou « Semaine en revue : », dans la fenêtre du
  balado, les notifications et le fil privé. Les épisodes déjà créés le montrent aussi.

### English

- Week in review: it no longer goes out twice. The daily summary email, sent at the same time, erased the "week already done"
  note, so the weekly email and episode were sent again a minute later.
- Podcast: the title of a scheduled episode starts with "Daily summary:" or "Week in review:", in the podcast window, in
  notifications and in the private feed. Episodes already made show it too.

## 2026.12.18

### Français

- Doublons : des mots passe-partout ne passent plus pour une rubrique. Une section *Nouvelles* ou *Actualités* n'attire plus les
  articles de Radio-Canada à cause du « nouvelle » de leurs adresses, et le nom d'un média ne compte plus : *Radio-Canada* ne dit
  pas *Canada*, *Le Monde* ne dit pas *Monde*. Dans le nom d'un fil, c'est la rubrique après le tiret qui parle, ou une rubrique
  courante (*TVA Sports*, *BBC World*).

### English

- Duplicates: filler words no longer count as a topic. A *News* section no longer attracts Radio-Canada articles because their
  addresses contain “nouvelle”, and an outlet's name no longer counts: *Radio-Canada* does not say *Canada*, *Le Monde* does not
  say *Monde*. In a feed name, the topic after the dash counts, or a usual one (*TVA Sports*, *BBC World*).

## 2026.12.17

### Français

- Doublons : une même nouvelle reçue par plusieurs sections n'est plus affichée qu'une fois, même quand elles sont sur des pages
  différentes (jusqu'ici, par page seulement). Et ce n'est plus la première section dans l'ordre qui la garde, mais la plus
  logique : celle dont le titre dit la rubrique de l'article d'après son adresse (*lapresse.ca/sports/…* dans *Sports*,
  *ledevoir.com/monde/…* dans *International* ; la rubrique la plus précise l'emporte), ou dont le fil qui l'a donnée porte le nom
  (*La Presse – Sports*, *TVA Sports* dans *Sports*) ; sinon la première dans l'ordre des pages, comme avant. Une section pleine
  laisse la nouvelle à la suivante. La mention *aussi dans…* nomme les autres sections, avec leur page si c'est une autre. Le
  réglage s'appelle maintenant *Afficher chaque nouvelle une seule fois* (*Réglages → Lecture et filtres*).

### English

- Duplicates: a story received by several sections is now shown only once even when they sit on different pages (until now, per
  page only). And the section that keeps it is no longer the first in order but the most logical one: the one whose title names
  the article's topic as read from its address (*lapresse.ca/sports/…* in *Sports*, *ledevoir.com/monde/…* in *World*; the most
  specific topic wins), or whose feed that carried it bears its name (*La Presse – Sports*, *TVA Sports* in *Sports*); otherwise
  the first one in page order, as before. A full section leaves the story to the next one. The *also in…* note names the other
  sections, with their page when it is another one. The setting is now called *Show each story only once* (*Settings → Reading
  and filters*).

## 2026.12.16

### Français

- Lecteur : un site qui refuse ses pages d'article aux lecteurs automatisés (erreur 403 sur deux articles en une heure, comme les
  journaux de Québecor : *Le Journal de Montréal*, *Le Journal de Québec*, *TVA Nouvelles*, *24 heures*) n'est pas redemandé
  pendant une heure. Le lecteur montre tout de suite ce que le fil donne de l'article (titre, image, résumé) et le bouton *Ouvrir
  sur le site* ; le remplissage des images et résumés manquants évite aussi ces sites. Lookout ne se fait pas passer pour un
  navigateur pour contourner un tel refus.

### English

- Reader: a site that refuses its article pages to automated readers (error 403 on two articles within an hour, like Québecor's
  newspapers: *Le Journal de Montréal*, *Le Journal de Québec*, *TVA Nouvelles*, *24 heures*) isn't asked again for an hour. The
  reader shows at once what the feed gives of the article (title, picture, summary) and the *Open on the site* button; the
  lookup of missing pictures and summaries also skips such sites. Lookout does not pose as a browser to get around such a refusal.

## 2026.12.15

### Français

- Semaine en revue : comme pour le résumé du jour, le courriel se règle dans *Réglages → Résumé par courriel* (*Recevoir la
  semaine en revue par courriel*) et l'épisode dans *Réglages → Balado*, nouveau groupe *Balado de la semaine en revue* sous
  *Balado du résumé du jour*. Les deux partagent le même jour. Les réglages déjà faits sont gardés.

### English

- Week in review: as with the daily summary, the email is set in *Settings → Email summary* (*Receive the week in review by
  email*) and the episode in *Settings → Podcast*, in a new *Week in review podcast* group under *Daily summary podcast*. Both
  share the same day. Existing settings are kept.

## 2026.12.14

### Français

**Semaine en revue**

- Nouveau groupe *Semaine en revue* dans *Réglages → Résumé par courriel*, après *Envoi* : *Recevoir* (Non, Par courriel, En balado,
  Par courriel et en balado) et *Jour* (dimanche par défaut).
- Le jour choisi, à l'heure du résumé quotidien, Claude retient les grandes nouvelles des sept derniers jours dans les sections
  cochées : celles dont le plus de médias ont parlé et celles qui ont duré plusieurs jours. Un point par nouvelle, au plus le
  nombre de *Points par page*, par page.
- Les fils ne gardent qu'environ une journée d'articles : dès l'activation, Lookout note toutes les trois heures les sujets du
  moment, sans appel à Claude (donc sans frais), dans un journal par profil gardé huit jours. La première semaine complète arrive
  sept jours après l'activation ; le groupe affiche combien de jours sont notés.
- Le courriel s'intitule « La semaine en revue » et part à l'adresse du résumé (le résumé quotidien n'a pas besoin d'être
  activé). L'épisode de balado se fait comme celui du résumé du jour, paraît dans la fenêtre du balado avec l'étiquette
  « La semaine en revue » et dans le fil privé.
- Bouton *Préparer maintenant* (au plus un par minute). Coût : un appel à Claude par semaine, plus l'épisode.
- Nouveau dossier `/data/week/` : un fichier par profil, supprimé avec le profil et refait de lui-même s'il est perdu.

**Demander à Lookout**

- Dans la fenêtre de recherche (touche `/`), avec au moins deux mots et une clé Anthropic (la sienne ou celle partagée), une ligne
  « Demander à Lookout » apparaît en tête des résultats. Une question finie par « ? » se pose aussi avec Entrée ; sinon Entrée
  cherche sur le web, comme avant.
- Claude répond en 150 mots au plus, seulement à partir de vos articles : fils (toutes pages), sujets notés de la semaine en revue
  et *À lire plus tard*. Les 60 articles les plus proches de la question (mots du titre et du chapeau) sont choisis d'abord ; seuls
  ceux-là partent chez Anthropic. Si aucun ne touche la question, Lookout le dit sans appeler Claude.
- Renvois numérotés [1], [2]… cliquables et liste des sources ; Claude dit franchement quand les articles ne répondent pas.
- Une question à la fois, 30 par heure et par profil. Le coût compte dans la dépense Claude de *Réglages → Résumé par courriel*.

### English

**Weekly review**

- New *Weekly review* group in *Settings → Email summary*, after *Delivery*: *Receive* (No, By email, As a podcast, By email and
  as a podcast) and *Day* (Sunday by default).
- On the chosen day, at the daily summary's time, Claude picks out the big stories of the last seven days in the ticked sections:
  the ones the most outlets covered and the ones that lasted several days. One point per story, at most the number of *Points per
  page*, per page.
- Feeds only keep about a day of articles: as soon as it is turned on, Lookout notes the topics of the moment every three hours,
  with no call to Claude (so no cost), in a per-profile journal kept for eight days. The first full week arrives seven days after
  it is turned on; the group shows how many days are noted.
- The email is titled “The weekly review” and goes to the summary's address (the daily summary need not be on). The podcast
  episode is made like the daily summary's, shows up in the podcast window with the “The weekly review” label and in the private
  feed.
- *Prepare now* button (one per minute at most). Cost: one call to Claude per week, plus the episode.
- New `/data/week/` folder: one file per profile, deleted with the profile and rebuilt by itself if lost.

**Ask Lookout**

- In the search window (`/` key), with at least two words and an Anthropic key (your own or the shared one), an “Ask Lookout” row
  appears at the top of the results. A question ending in “?” can also be asked with Enter; otherwise Enter searches the web, as
  before.
- Claude answers in 150 words at most, only from your articles: feeds (all pages), the weekly review's noted topics and *Read
  later*. The 60 articles closest to the question (words of the title and lead) are picked first; only those are sent to
  Anthropic. If none touches the question, Lookout says so without calling Claude.
- Clickable numbered references [1], [2]… and a list of sources; Claude says plainly when the articles do not answer.
- One question at a time, 30 per hour per profile. The cost counts in the Claude spending of *Settings → Email summary*.

## 2026.12.13

### Français

**Sécurité et fiabilité (audit complet)**

- Les réglages ne peuvent plus être gonflés à l'extrême : chaque section ne compte qu'une fois, et un profil compte au plus 200
  sections et 100 pages (des limites aussi sur les fils, les trajets et les ligues). L'interface le dit quand une limite est atteinte.
- Mot de passe global (`LOOKOUT_PASSWORD`) : vingt essais par adresse, puis cinq minutes d'attente ; un en-tête mal formé ne fait
  plus d'erreur 500. En IPv6, les limites d'essais comptent par bloc /64.
- Le blocage d'un nom après trop d'essais ne peut plus être effacé en noyant le compteur ; un calendrier piégé ne peut plus remplir
  la mémoire ; le nettoyage des pages en double ne bloque plus le serveur.
- Le mot de passe d'un fil ne fuit plus dans les liens de ses articles ; les mots de passe des pages surveillées, liens, Home
  Assistant, médias et mesures sont masqués comme ceux des fils.
- Un mot de passe redonné par un administrateur renouvelle aussi l'adresse du fil privé du balado. Le téléchargement GTFS vérifie
  chaque redirection. Un profil ne peut plus fausser les liens directs Google Actualités des autres.
- Bogues corrigés : un profil supprimé ne revient plus par une tâche en attente ; le serveur s'arrête en erreur si son port est pris ;
  une synchronisation YouTube ne fait plus perdre les réglages en cours ; Échap, O et H se comportent comme prévu ; heures des
  chantiers Québec 511 à l'heure du Québec ; adresses introuvables plus géocodées sans cesse ; liens vérifiés sans connexions
  laissées ouvertes ; copie d'une section surveillée avec sa propre mémoire ; valeur des jauges lue correctement.
- Actions GitHub épinglées par empreinte, mises à jour chaque semaine par Dependabot ; un test démarre maintenant le vrai serveur.

**Balado**

- Chapitres, un par article, dans le fichier MP3 (Apple Podcasts, Overcast…) et dans Lookout, avec les touches piste suivante et
  précédente.
- Vitesse de lecture (1× à 2×) gardée, et reprise de l'écoute là où on l'avait laissée.
- Notification quand un épisode est prêt ; un toucher ouvre la fenêtre du balado.
- Le balado du jour s'ouvre sur la météo, les rendez-vous, les choses à faire et l'éventuel événement de pointe.
- Dépense des voix Google par profil dans *Réglages → Clés partagées*, à côté de celle de Claude.
- Messages clairs quand Google refuse la clé (API non activée, facturation, clé restreinte ou invalide, quota) ; un épisode
  qui échoue cesse aussitôt d'appeler Google, et le balado du jour ne repaie plus Claude lors d'un nouvel essai.

### English

**Security and reliability (full audit)**

- Settings can no longer be blown up: each section counts once, and a profile holds at most 200 sections and 100 pages (with
  limits on feeds, routes and leagues too). The interface says so when a limit is reached.
- Global password (`LOOKOUT_PASSWORD`): twenty tries per address, then a five-minute wait; a malformed header no longer gives a
  500 error. Over IPv6, attempt limits count per /64 block.
- A name's lockout after too many tries can no longer be cleared by flooding the counter; a hostile calendar can no longer fill
  memory; cleaning up duplicate pages no longer blocks the server.
- A feed's password no longer leaks into its article links; passwords of watched pages, links, Home Assistant, media and metrics
  are masked like those of feeds.
- A password reset by an administrator also renews the podcast's private feed address. The GTFS download checks every redirect.
  One profile can no longer skew the direct Google News links of others.
- Bugs fixed: a deleted profile no longer comes back through a pending task; the server exits with an error when its port is
  taken; a YouTube sync no longer loses settings being edited; Escape, O and H behave as intended; Québec 511 roadwork times in
  Québec time; unknown addresses no longer geocoded over and over; link checks no longer leave connections open; a copied
  watch section gets its own memory; gauge values read correctly.
- GitHub actions pinned by hash, updated weekly by Dependabot; a test now boots the real server.

**Podcast**

- Chapters, one per article, in the MP3 file (Apple Podcasts, Overcast…) and in Lookout, with the next and previous track keys.
- Playback speed (1× to 2×) remembered, and playback resumes where you left off.
- A notification when an episode is ready; tapping it opens the podcast window.
- The daily podcast opens with the weather, appointments, to-dos and any peak event.
- Google voice spending per profile in *Settings → Shared keys*, next to Claude's.
- Clear messages when Google refuses the key (API not enabled, billing, restricted or invalid key, quota); a failing episode
  stops calling Google right away, and the daily podcast no longer pays Claude again on a retry.

## 2026.12.12

### Français

**Balado**

- Le balado a sa propre file, distincte de *À lire plus tard* : bouton casque d'écoute (*Ajouter au balado*) sur chaque article et
  dans le lecteur, ou touche `B`. Le bouton *Balado* de la barre du haut montre combien d'articles attendent. Une fois l'épisode
  prêt, ses articles quittent la file.
- Nouvelle rubrique *Réglages → Balado* : les deux voix, chacune avec un bouton *Essayer* ; le format (conversation à deux ou un
  seul animateur) ; la durée ; combien de temps garder les épisodes (une semaine, un mois, trois mois ou toujours).
- Balado du résumé du jour, au choix : aux jours et à l'heure du résumé par courriel, un épisode raconte les articles derrière les
  points du jour, avec vos préférences de balado. Il se fait même sans le courriel, et reprend son contenu quand le courriel part.
- Le fil privé pour les apps de balados se crée et se renouvelle maintenant dans *Réglages → Balado*.

### English

**Podcast**

- The podcast has its own queue, separate from *Read later*: a headphones button (*Add to podcast*) on every article and in the
  reader, or the `B` key. The *Podcast* button in the top bar shows how many articles are waiting. Once the episode is ready, its
  articles leave the queue.
- New *Settings → Podcast* pane: the two voices, each with a *Try* button; the format (two-host conversation or single host); the
  length; how long to keep episodes (a week, a month, three months or always).
- Optional daily summary podcast: on the email summary's days and at its time, an episode tells the articles behind the day's
  points, with your podcast preferences. It is made even without the email, and reuses its content when the email goes out.
- The private feed for podcast apps is now created and renewed in *Settings → Podcast*.

## 2026.12.11

### Français

**Balado**

- Deux animateurs vous racontent des articles gardés, comme une émission : bouton *Balado* de *À lire plus tard*, ou menu du
  compte. On coche jusqu'à dix articles, on choisit la durée (5, 10 ou 20 minutes) et deux voix ; Claude écrit le dialogue, qui
  s'en tient aux articles, et les voix Google en français canadien (anglais américain si l'interface est en anglais) l'enregistrent.
- Chaque épisode s'écoute dans Lookout, se télécharge et montre sa transcription : un clic sur l'heure d'une réplique y fait sauter
  l'écoute. Les quinze derniers sont gardés.
- Un fil privé (adresse secrète, remplaçable) les apporte dans Apple Podcasts, Overcast ou une autre app de balados.
- Nouvelle clé partagée *Google Text-to-Speech*, réservée aux mêmes profils que la clé Anthropic, avec sa marche à suivre (bouton **i**).

### English

**Podcast**

- Two hosts talk you through kept articles, like a show: the *Podcast* button in *Read later*, or the account menu. Tick up to ten
  articles, choose the length (5, 10 or 20 minutes) and two voices; Claude writes the conversation, which sticks to the articles,
  and Google's American English voices (Canadian French when the interface is in French) record it.
- Each episode plays in Lookout, can be downloaded and shows its transcript: clicking a line's time jumps playback there. The last
  fifteen are kept.
- A private feed (secret, replaceable address) brings them to Apple Podcasts, Overcast or another podcast app.
- New *Google Text-to-Speech* shared key, for the same profiles as the Anthropic key, with its how-to (**i** button).

## 2026.12.10

### Français

**Sources**

- Nouvelles suggestions dans *Actualités* : Noovo Info, Le Journal de Québec, Le Soleil, CTV News, Montreal Gazette, Toronto Star
  et National Post.
- Choisir TVA Nouvelles dans les suggestions ajoute aussi sa liste en continu : les articles paraissent à temps, avec leur résumé.
- Un fil qui donne ses heures dans le mauvais fuseau (Noovo, CTV : quelques heures d'avance) est remis à l'heure ; un article daté
  de plus de deux jours plus tard perd sa date au lieu de passer devant les autres.

**Sécurité**

- Restaurer une version des réglages, copier un profil ou envoyer une section ne permet plus d'envoyer un jeton déjà utilisé vers
  une nouvelle adresse ; seul le jeton ressaisi le peut.
- Le texte qu'un fil donne d'un article ne sert qu'aux profils qui suivent ce fil, et un résumé ou une traduction par Claude n'est
  réutilisé que pour le même texte.
- Une page, un courriel, un calendrier, un horaire GTFS ou un `robots.txt` piégé ne peut plus bloquer le serveur.
- À l'installation, une demande commencée avant la création de l'administrateur ne peut plus restaurer une sauvegarde ensuite.
- Vérifications de liens, Home Assistant et JMAP : jamais d'adresse de métadonnées infonuagique, même après une redirection.
- Les demandes de connexion par clé d'accès sont limitées par adresse ; un mot de passe contenant « @ » est masqué en entier ;
  une clé « __proto__ » dans des réglages importés est ignorée.

**Corrections**

- Se déconnecter quand le serveur ne répond pas le dit, au lieu de laisser la session ouverte en silence.
- Les gestes faits hors connexion ne se perdent plus au démarrage, ni d'un onglet à l'autre.
- La copie hors connexion est effacée quand le mot de passe général l'interdit.
- Dans le lecteur, les flèches d'une vidéo la font avancer au lieu de changer d'article.
- La connexion par clé d'accès ne relance plus ses demandes en boucle quand le serveur redémarre.
- Regroupement des sujets plus juste (« plan » n'est plus pris pour « avion »).

### English

**Sources**

- New suggestions under *Actualités*: Noovo Info, Le Journal de Québec, Le Soleil, CTV News, Montreal Gazette, Toronto Star and
  National Post.
- Picking TVA Nouvelles in suggestions also adds its live list: articles show on time, with their summary.
- A feed that gives its times in the wrong time zone (Noovo, CTV: a few hours ahead) is put right; an article dated more than two
  days ahead loses its date instead of jumping ahead of the others.

**Security**

- Restoring a settings version, copying a profile or sending a section can no longer send an already-used token to a new
  address; only re-typing the token can.
- The text a feed gives for an article only serves profiles that follow that feed, and a Claude summary or translation is only
  reused for the same text.
- A booby-trapped page, email, calendar, GTFS schedule or `robots.txt` can no longer block the server.
- On a fresh install, a request started before the administrator was created can no longer restore a backup afterwards.
- Link checks, Home Assistant and JMAP never reach a cloud metadata address, even after a redirect.
- Passkey sign-in requests are limited per address; a password containing "@" is fully masked; a "__proto__" key in imported
  settings is ignored.

**Fixes**

- Signing out while the server isn't answering now says so, instead of silently leaving the session open.
- Actions taken offline are no longer lost at startup, or between tabs.
- The offline copy is deleted when the global password forbids it.
- In the reader, arrow keys on a video seek instead of changing article.
- Passkey sign-in no longer loops on requests while the server restarts.
- More accurate topic grouping ("plan" is no longer taken for "plane").

## 2026.12.9

### Français

**Sujets regroupés, en français comme en anglais**

- Les articles qui parlent du même événement sont réunis à travers les sections d'actualités de la page, en français comme en
  anglais : « Chuck Schumer prendra sa retraite » (TVA Nouvelles) et « Schumer won't run in 2028 » (CBC, CTV) forment un seul
  sujet. Le rapprochement tient compte du début des résumés, pas seulement des titres.
- Quand au moins deux médias couvrent un sujet, son nombre (« 3 médias ») s'affiche dans toutes les sections d'actualités, pas
  seulement dans L'essentiel. Il ouvre la couverture complète : tous les articles par média, avec leur résumé, à lire ici ou sur
  le site, et « Comparer les médias » si Claude est configuré.

**Corrections**

- Un site qui refuse sa page d'accueil aux serveurs (Le Journal de Québec) se trouve maintenant par son fil, à l'adresse
  habituelle.
- Une vérification du type de média dans le lecteur est plus stricte (alerte CodeQL).

### English

**Grouped topics, in French and English**

- Articles about the same event are brought together across the page's news sections, in French and in English: "Chuck Schumer
  prendra sa retraite" (TVA Nouvelles) and "Schumer won't run in 2028" (CBC, CTV) make one topic. Matching also uses the start of
  summaries, not only headlines.
- When at least two outlets cover a topic, its count ("3 outlets") now shows in every news section, not only in Biggest stories.
  It opens full coverage: every article by outlet, with its summary, to read here or on the site, and "Compare the outlets" if
  Claude is set up.

**Fixes**

- A site that refuses its home page to servers (Le Journal de Québec) is now found through its feed at the usual address.
- A media-type check in the reader is stricter (CodeQL alert).

## 2026.12.8

### Français

**Sites sans fil RSS**

- Les articles suivis par la liste qu'un site publie pour Google Actualités (TVA Sports), ou par les liens d'une page, reçoivent
  maintenant un résumé en plus de leur image : le chapeau de l'article, pris sur sa page.
- Le fil de certains sites est servi avec des heures de retard (TVA Nouvelles). Quand leur liste pour Google Actualités est
  nettement plus à jour, Lookout la propose aussi, sous le nom « (en continu) ».
- Un même article donné par deux sources d'une section n'en fait plus qu'un, complété de ce que l'autre en dit : avec le fil et la
  liste de TVA Nouvelles, les articles paraissent à temps et reçoivent leur résumé.

**Corrections**

- Dans le lecteur, une page vidéo montrait son image deux fois et son résumé tout en bas. Elle montre maintenant l'image, le
  résumé juste dessous, puis ce qu'elle est et le bouton vers le site.

### English

**Sites without an RSS feed**

- Articles followed through the list a site publishes for Google News (TVA Sports), or through a page's links, now get a summary
  as well as their picture: the article's standfirst, taken from its page.
- Some sites serve their feed hours late (TVA Nouvelles). When their Google News list is clearly more up to date, Lookout offers it
  too, named "(live)".
- The same article given by two sources of a section is now one, completed with what the other says: with TVA Nouvelles' feed and
  list, articles show on time and get their summary.

**Fixes**

- In the reader, a video page showed its picture twice and its summary at the very bottom. It now shows the picture, the summary
  right below, then what the page is and the button to the site.

## 2026.12.7

### Français

**Sites sans fil RSS**

- Beaucoup de journaux sans fil publient quand même, pour Google Actualités, la liste de leurs articles récents. Quand un site n'a
  pas de fil, Lookout la cherche maintenant et la suit comme un fil, avec le vrai titre et l'heure de parution de chaque article.
  Taper `tvasports.ca` suffit ; TVA Sports est aussi au catalogue, dans Sports.
- Ces listes, comme les pages suivies par leurs liens, ne donnent pas d'image : Lookout prend celle de la page de l'article,
  quelques articles à la fois, et elle paraît à la lecture suivante.
- Les sites qui font passer chaque visiteur par une adresse qui pose un témoin (cookie) avant de montrer la page, comme TVA Sports,
  se lisent maintenant. Le témoin ne sert que le temps de cette lecture.

**Quand le texte d'un article ne peut pas s'afficher**

- Le lecteur dit pourquoi, avec le nom du site : il refuse les lecteurs automatiques, l'article est réservé aux abonnés, a été
  retiré ou est un document PDF, le site ne répond pas ou n'affiche son texte qu'avec JavaScript. Le bouton *Ouvrir sur le site*
  reste là.
- Un article qui est une vidéo le dit, avec sa durée, son résumé et son image. Une vidéo en accès libre que le navigateur sait lire
  se regarde dans le lecteur ; sinon, *Voir la vidéo sur le site*. Un extrait audio s'écoute dans la barre du bas, et une galerie
  de photos montre ses images.
- Une brève s'affiche au lieu d'une erreur, avec une mention : c'est peut-être tout l'article, ou seulement ce que Lookout a pu
  en lire.
- Dans les cartes, un ▶ et la durée signalent les articles que leur fil annonce comme des vidéos.

### English

**Sites without an RSS feed**

- Many news sites without a feed still publish a list of their recent articles for Google News. When a site has no feed, Lookout
  now looks for it and follows it like a feed, with each article's real title and publication time. Typing `tvasports.ca` is
  enough; TVA Sports is also in the catalog, under Sports.
- These lists, like pages followed through their links, give no pictures: Lookout takes the one from the article's page, a few
  articles at a time, and it shows on the next read.
- Sites that send every visitor through an address that sets a cookie before showing the page, like TVA Sports, can now be read.
  The cookie is only used for that one read.

**When an article's text can't be shown**

- The reader says why, naming the site: it refuses automated readers, the article is for subscribers, was removed or is a PDF
  document, the site doesn't answer or only displays its text with JavaScript. The *Open on the site* button is still there.
- An article that is a video says so, with its length, summary and picture. A freely available video the browser can play plays
  in the reader; otherwise, *Watch the video on the site*. An audio clip plays in the bottom bar, and a photo gallery shows its
  pictures.
- A brief now shows instead of an error, with a note: it may be the whole article, or only what Lookout could read of it.
- In cards, a ▶ and the length mark the articles their feed announces as videos.

## 2026.12.6

### Français

**Nouveaux articles**

- Chaque page a maintenant son propre repère « depuis votre dernière visite ». Une page que vous n'avez pas ouverte garde ses
  nouveaux articles, même si vous êtes revenu dans Lookout entre-temps : auparavant, une absence de dix minutes remettait à zéro les
  chiffres de toutes les pages. Le repère d'une page avance quand vous l'avez quittée au moins dix minutes, et le chiffre d'un onglet
  est toujours le nombre d'étiquettes *Nouveau* que vous verrez en ouvrant la page. À la mise à jour, le repère actuel de l'appareil
  sert de point de départ à chaque page.

**Corrections**

- Au retour dans Lookout, le chiffre des onglets des autres pages pouvait attendre jusqu'à 30 secondes avant d'apparaître, le temps
  que le serveur finisse d'aller chercher les nouveautés. Il arrive maintenant dès qu'elles sont là.

### English

**New articles**

- Each page now has its own "since your last visit" marker. A page you have not opened keeps its new articles, even if you came back
  to Lookout in the meantime: before, an absence of ten minutes reset the numbers of every page. A page's marker moves forward once
  you have left it for at least ten minutes, and a tab's number is always the number of *New* labels you will see when you open the
  page. On updating, the device's current marker becomes each page's starting point.

**Fixes**

- Back in Lookout, the number on other pages' tabs could take up to 30 seconds to show up, while the server finished fetching what
  was new. It now arrives as soon as the new articles are in.

## 2026.12.5

### Français

**Plus rapide**

- À l'ouverture, la page affiche son contenu à jour environ deux fois plus vite : quand le serveur répond avant que la copie gardée sur
  l'appareil soit lue, la page n'est dessinée qu'une fois ; les cartes sont mesurées toutes ensemble plutôt qu'une à une ; une carte qui
  n'a pas changé n'est pas redessinée.
- *Actualiser toutes les sections* prend environ 40 % moins de temps : les formats de dates et de nombres, et les icônes, sont préparés
  une fois puis réutilisés.
- Les agendas se calculent environ sept fois plus vite sur le serveur (5 000 rendez-vous : 50 ms au lieu de 350).

**Corrections**

- **Pages suivies** : un paragraphe de plus de 300 caractères faisait croire à un changement à chaque vérification.
- **Infolettres** : une photo dont la bordure était de 0 px était retirée comme un pixel espion. Dans une infolettre en texte brut, un
  lien entre chevrons (« <https://…> ») ou suivi d'un point gardait ce caractère dans son adresse.
- **Assistant (MCP)** : un rendez-vous d'une journée entière qui finissait la veille de son début était accepté.

**Sécurité**

- **Assistant (MCP)** : la lecture d'une section *Images et caméras* donnait à l'assistant l'adresse d'une caméra que le serveur va
  chercher lui-même, avec le jeton qu'elle porte souvent. Elle est maintenant masquée, comme pour la page.
- **Infolettres** : la copie d'une section envoyée à un autre profil, sans le mot de passe de la boîte, pouvait relire pendant 30 minutes
  les messages déjà ouverts par le profil d'origine.

### English

**Faster**

- On opening, the page shows its up-to-date content about twice as fast: when the server answers before the copy kept on the device is
  read, the page is drawn only once; cards are measured all together rather than one by one; a card that has not changed is not
  redrawn.
- *Refresh all sections* takes about 40% less time: date and number formats, and icons, are prepared once and then reused.
- Calendars are worked out about seven times faster on the server (5,000 events: 50 ms instead of 350).

**Fixes**

- **Watched pages**: a paragraph over 300 characters looked changed at every check.
- **Newsletters**: a picture with a 0 px border was removed as a tracking pixel. In a plain-text newsletter, a link between angle
  brackets (“<https://…>”) or followed by a period kept that character in its address.
- **Assistant (MCP)**: an all-day event ending the day before it starts was accepted.

**Security**

- **Assistant (MCP)**: reading an *Images and cameras* section gave the assistant the address of a camera the server fetches itself,
  with the token it often carries. It is now masked, as it is for the page.
- **Newsletters**: the copy of a section sent to another profile, without the mailbox password, could re-read for 30 minutes the
  messages already opened by the original profile.

## 2026.12.4

### Français

**Nouveautés**

- **Transport en commun** (nouvelle section) : les prochains passages aux arrêts de votre choix, d'après l'horaire GTFS de la société
  (STM, exo, STL, RTL, RTC, OC Transpo, TTC, TransLink ou une autre), calculés sur votre serveur et corrigés par son temps réel quand elle
  le publie : retards, avances, annulations. Les arrêts se cherchent par nom, par rue ou par le numéro affiché ; une station de métro
  réunit tous ses quais.
- **L'essentiel** : la couverture complète d'une nouvelle, tous ses articles rangés par média, et, avec une clé Anthropic, ce que tous
  rapportent, ce que chacun ajoute et où ils divergent. *Écouter les nouvelles* lit celles d'une carte l'une après l'autre, par la voix
  de l'appareil.
- **Infolettres** : un dossier de courriel se lit comme un fil, sans que rien n'y change ; chaque message s'ouvre dans le lecteur, sans
  pixels espions ni lignes de désabonnement.
- **Pages suivies** (nouvelle section) : ce qui apparaît ou disparaît d'une page web, ou d'une partie de la page, avec notification, au
  besoin seulement quand certains mots paraissent. Une page sans fil se suit aussi par ses liens d'articles.
- **Règles automatiques** : selon des mots, garder un article pour plus tard (avec une étiquette), le marquer comme lu ou être prévenu,
  même quand Lookout est fermé.
- **Wikipédia du jour** (nouvelle section) : l'image et l'article du jour, les événements de pareille date, les plus lus, en six langues.
- **Recherche web** (nouvelle section) : une boîte vers le moteur de votre choix (DuckDuckGo, Google, SearXNG…), avec des raccourcis
  comme « !yt » ou « !w », et les vôtres ; au choix, aussi dans la fenêtre de recherche.
- **Assistant (MCP)** : Claude ou un autre assistant lit votre tableau de bord pour vous répondre, et ajoute à vos listes, à votre
  agenda ou à « À lire plus tard », avec une clé propre à chaque profil.
- **Mesures** : un Prometheus qui suit plusieurs machines les trouve et demande laquelle ; chaque mesure porte le nom de sa machine, et
  une seule tuile peut les montrer toutes, une ligne chacune, ses seuils jugeant la pire. Modèles pour Windows (*windows_exporter*). Ce
  qu'une machine ne fournit pas est grisé.
- **MySpeed** (nouvelle source de mesures) : débit reçu, débit envoyé et latence du dernier test de vitesse, avec la courbe de la journée.
- **Médias** : ce qui se télécharge (Sonarr, Radarr, Bookshelf), avec sa progression et l'heure de fin prévue, mis à jour toutes les deux
  minutes pendant un téléchargement ; les livres à paraître (Bookshelf, Readarr).
- **Code** : une analyse de sécurité (CodeQL) à chaque envoi sur GitHub.

**Corrections**

- **Mesures** : avec plusieurs machines, les modèles *node_exporter* faisaient la moyenne de toutes, ou nommaient les lignes par leur
  adresse. *Disque* lisait la partition « / », souvent la petite partition du système d'un NAS : il donne maintenant le disque le plus plein, et
  dit lequel ; *Disques* en montre une ligne par disque. Les modèles *cAdvisor* ne sont plus proposés sans mesures de conteneurs.
- **Seerr** : une demande terminée s'affiche « Disponible ».
- **Consultation d'un profil** : un administrateur voit aussi ses affiches et les icônes de ses liens.
- **Journal des notifications** : après la restauration d'une sauvegarde, c'est celui de la sauvegarde qui s'affiche.
- **Image Docker** : la vérification de santé suit la variable `PORT`, si on la change.

**Sécurité**

- Une clé ou un jeton envoyé en en-tête (section *API JSON*, Home Assistant, courriels) ne suit plus une redirection vers un autre
  serveur : la demande s'arrête et dit où le service renvoie.
- Une image d'une section garde son type exact.
- Les infolettres, les pages suivies et les pages sans fil se lisent vite même mal formées (des milliers de balises jamais refermées) : un
  message piégé ne peut pas bloquer le serveur.
- Un horaire de transport en commun démesuré ou piégé (une petite archive qui ferait des centaines de Go une fois décompressée) s'arrête à
  une borne claire, sans remplir la mémoire.
- Un agenda dont une ligne serait piégée (des milliers de paramètres à la suite) se lit d'un trait : il ne peut plus bloquer le serveur.
- L'empreinte de version des réglages, envoyée au navigateur, ne permet plus d'essayer des mots de passe hors ligne : elle est salée d'un
  tirage fait au démarrage du serveur.
- Un lien vers Lookout fabriqué ailleurs (« #ouvrir=… ») n'ouvre plus rien : seul s'ouvre l'article d'une vraie notification, qui nomme
  une de vos sections. Le lecteur de balados ne charge que des adresses web.

**Documentation** : les captures ne montrent plus que des médias et des nouvelles inventés ; une capture du journal des notifications
et une du transport en commun ; les nouveautés dans les trois guides.

### English

**New**

- **Public transit** (new section): the next departures at the stops you choose, from the agency's GTFS schedule (STM, exo, STL, RTL,
  RTC, OC Transpo, TTC, TransLink or another), worked out on your server and corrected by its real-time feed when it publishes one:
  delays, early running, cancellations. Stops are searched by name, by street or by the number shown; a metro station gathers all its
  platforms.
- **Biggest stories**: the full coverage of a story, all its articles grouped by outlet, and, with an Anthropic key, what they all
  report, what each one adds and where they differ. *Listen to the stories* reads a card's stories one after another, in the device's
  voice.
- **Newsletters**: a mail folder is read like a feed, leaving it unchanged; each message opens in the reader, without tracking pixels or
  unsubscribe lines.
- **Watched pages** (new section): what appears on or disappears from a web page, or part of a page, with notifications, if you like
  only when certain words appear. A page without a feed can also be followed through its article links.
- **Automatic rules**: based on words, keep an article for later (with a label), mark it as read or be notified, even when Lookout is
  closed.
- **Wikipedia today** (new section): the picture and featured article of the day, events on this date, the most read, in six languages.
- **Web search** (new section): a box to the engine of your choice (DuckDuckGo, Google, SearXNG…), with shortcuts like “!yt” or “!w”,
  and your own; if you like, in the search window too.
- **Assistant (MCP)**: Claude or another assistant reads your dashboard to answer you, and adds to your lists, your calendar or *Read
  later*, with a key specific to each profile.
- **Metrics**: a Prometheus server that watches several machines has them found and asks which one; each metric bears its machine's
  name, and a single tile can show them all, one line each, its thresholds judging the worst. Ready-made ones for Windows
  (*windows_exporter*). What a machine does not provide is greyed out.
- **MySpeed** (new metrics source): download, upload and latency of the latest speed test, with the day's curve.
- **Media**: what is downloading (Sonarr, Radarr, Bookshelf), with its progress and expected finish time, refreshed every two minutes
  while something downloads; upcoming books (Bookshelf, Readarr).
- **Code**: a security analysis (CodeQL) on every push to GitHub.

**Fixes**

- **Metrics**: with several machines, the *node_exporter* ready-made metrics averaged them all, or named lines by their address. *Disk* read
  the "/" partition, often a NAS's small system partition: it now gives the fullest disk, and says which one; *Disks* shows one line per
  disk. The *cAdvisor* ready-made metrics are no longer offered without container metrics.
- **Seerr**: a completed request shows as “Available”.
- **Viewing a profile**: an administrator also sees its posters and the icons of its links.
- **Notification log**: after a backup is restored, the backup's log is the one shown.
- **Docker image**: the health check follows the `PORT` variable, if you change it.

**Security**

- A key or token sent in a header (*JSON API* section, Home Assistant, mail) no longer follows a redirect to another server: the request
  stops and says where the service redirects.
- An image from a section keeps its exact type.
- Newsletters, watched pages and pages without a feed are read quickly even when malformed (thousands of never-closed tags): a
  booby-trapped message cannot stall the server.
- An oversized or booby-trapped transit schedule (a small archive that would unpack to hundreds of GB) stops at a clear limit, without
  filling the memory.
- A calendar with a booby-trapped line (thousands of parameters in a row) is read in one pass: it can no longer stall the server.
- The settings version fingerprint sent to the browser no longer allows guessing passwords offline: it is salted with a value drawn when
  the server starts.
- A link to Lookout crafted elsewhere (“#ouvrir=…”) no longer opens anything: only the article of a real notification, which names one
  of your sections, opens. The podcast player only loads web addresses.

**Documentation**: screenshots now only show invented outlets and news; a screenshot of the notification log and one of public
transit; the new features in all three guides.

## 2026.12.3

### Français

**Nouveautés**

- **L'essentiel** (nouvelle section) : les nouvelles dont le plus de médias parlent, tirées de vos fils, sans intelligence artificielle.
  Une notification, au choix, quand plusieurs médias parlent de la même. Les sections de fils peuvent aussi montrer *les plus couvertes
  d'abord*.
- **Tout voir** : tous les articles d'une section ou de la page, dans une fenêtre (lien au bas des cartes, barre du haut, touche `T`) : non
  lus ou tous, par source, avec une recherche et *Marquer comme lu en défilant*.
- **À lire plus tard** : une page de n'importe quel site s'y garde (adresse collée, bouton de favoris, raccourci d'iPhone, partage
  d'Android), et des étiquettes rangent la liste.
- **Météo** : au Canada, conditions mesurées à la station la plus proche, écart avec hier, bulletin d'Environnement Canada, et prévisions
  qui tiennent compte du modèle canadien ; plusieurs lieux dans une carte ; courbe des heures.
- **Pointages** : chaîne de télé et marqueurs ; une notification à chaque but de vos équipes. Leurs matchs peuvent figurer dans l'agenda.
- **Trajets** : état des routes, fermetures et chantiers de Québec 511 sur le parcours. **Essence** (nouvelle section) : les prix autour
  d'un lieu, et une notification sous votre seuil.
- **Agenda** : vue du mois, ajout d'un rendez-vous (« Dentiste mardi 14 h »), heure de partir.
- **Listes** : échéances, répétitions et rappels.
- **Cartes** : elles se replient, et peuvent n'apparaître que si elles ont quelque chose à dire, ou à certaines heures. Le coup d'œil prend
  ce qui compte dans toutes les pages, et ses puces mènent aux cartes.
- **Notifications** : un journal de ce qui a été annoncé ou tu ; chaque appareil choisit ce qu'il reçoit ; un toucher mène à la carte.
- **Médias** (Sonarr, Radarr, Emby, Jellyfin, Seerr), **Souvenirs** (Immich) et **Mesures** (Prometheus, Pi-hole, Portainer, API JSON, avec
  jauges, courbes et seuils) : trois nouvelles sections.
- **Aussi** : tirer la page pour l'actualiser (iPhone), courbes de la Bourse, balados trouvés par leur nom, séries suivies.

**Corrections**

- **Météo** : une journée de pluie et de neige montre les deux ; trois gouttes n'en font plus une journée de pluie.
- **Agenda** : le soir, une journée entière du lendemain ne passe plus devant les rendez-vous de ce soir.
- **Sujets regroupés** : deux morceaux d'un même événement n'en font plus deux sujets.
- **Clavier** : la lettre d'un raccourci ne s'écrit plus dans le champ de la fenêtre qu'il ouvre.

**Sécurité**

- Le serveur ne s'adresse jamais au service de métadonnées d'un nuage (AWS, Google, Azure…), ni directement, ni après une
  redirection, ni par un nom qui y mène : une section *API JSON* ne peut pas y lire les clés de la machine.
- La clé d'un service de la maison ne suit pas une redirection vers un autre port de la même machine, ni en clair après HTTPS.
- Un lien venu d'une ligue ou d'un annuaire (ESPN, TVmaze) n'est gardé que s'il est une adresse web.
- Le texte d'un rendez-vous ajouté ne peut pas ajouter de ligne au calendrier ; une image de la maison garde son type exact.

### English

**New**

- **Biggest stories** (new section): the stories the most outlets are covering, drawn from your feeds, with no artificial intelligence. A
  notification, if you like, when several outlets cover the same one. Feed sections can also show *most covered first*.
- **See all**: every article of a section or of the page, in a window (link at the bottom of cards, top bar, `T` key): unread or all, by
  source, with a search and *Mark as read while scrolling*.
- **Read later**: a page from any site can be saved to it (pasted address, bookmarks button, iPhone shortcut, Android share), and labels
  sort the list.
- **Weather**: in Canada, conditions measured at the closest station, the difference from yesterday, Environment Canada's written forecast,
  and forecasts that take the Canadian model into account; several places in one card; an hourly curve.
- **Scores**: TV channel and scorers; a notification for each goal by your teams. Their games can appear in the calendar.
- **Commute**: road conditions, closures and works from Québec 511 along the route. **Gas prices** (new section): prices around a place,
  and a notification under your threshold.
- **Calendar**: month view, adding an event (“Dentist Tuesday 2 pm”), when to leave.
- **Lists**: due dates, repeats and reminders.
- **Cards**: they can be collapsed, and can appear only when they have something to say, or at certain hours. The glance takes what matters
  from every page, and its chips lead to the cards.
- **Notifications**: a log of what was announced or held back; each device chooses what it receives; a tap leads to the card.
- **Media** (Sonarr, Radarr, Emby, Jellyfin, Seerr), **Memories** (Immich) and **Metrics** (Prometheus, Pi-hole, Portainer, JSON API, with
  gauges, curves and thresholds): three new sections.
- **Also**: pull the page to refresh it (iPhone), stock curves, podcasts found by name, followed series.

**Fixes**

- **Weather**: a day of rain and snow shows both; a few drops no longer make it a rainy day.
- **Calendar**: in the evening, an all-day event of the next day no longer comes before tonight's events.
- **Grouped topics**: two pieces of the same event no longer make two topics.
- **Keyboard**: a shortcut's letter is no longer typed into the field of the window it opens.

**Security**

- The server never contacts a cloud metadata service (AWS, Google, Azure…), directly, after a redirect, or through a name that leads
  there: a *JSON API* section cannot read the machine's keys from it.
- A home service's key does not follow a redirect to another port of the same machine, nor in clear text after HTTPS.
- A link from a league or a directory (ESPN, TVmaze) is kept only if it is a web address.
- The text of an added event cannot add a line to the calendar; a home image keeps its exact type.

## 2026.12.2

### Français

**Nouveautés**

- **Téléphone** : les onglets des pages restent au bas de l'écran, sous le pouce, et un glissement de côté change de page
  (réglable). Lookout s'ouvre aussitôt avec ce que l'appareil a gardé, puis se met à jour.
- **Lecteur** : liens, gras, italique, légendes et première image de l'article ; *Écouter*, par la voix de l'appareil ;
  *Traduire*, avec une clé Anthropic. Il dit quand un site réserve la suite à ses abonnés, et montre alors ce que le fil donne.
- **À lire plus tard, sans connexion** : le texte des articles gardés se lit sans réseau, même si leur site les retire. Garder un
  article ou le retirer sans connexion est envoyé ensuite.
- **Versions précédentes** (*Réglages → Mes données*) : revenir aux réglages d'avant, ou d'une nuit précédente. Supprimer une
  section, une page ou une source, importer et réinitialiser s'annulent.
- **Listes** : un élément se modifie et se déplace, son retrait s'annule, une adresse web devient un lien. Les listes de tâches de
  Home Assistant se cochent dans sa carte.
- **Agenda** : comptes CalDAV (iCloud, Nextcloud, Stalwart…) et calendriers de Home Assistant, en plus des adresses iCal ; détails
  d'un événement ; *Rejoindre* une réunion en ligne ; rappels.
- **Hydro-Québec** (nouvelle section) : pannes autour d'une adresse, interruptions planifiées, événements de pointe.
- **Météo** : pluie et neige des deux prochaines heures, par quart d'heure.
- **Notifications** : rendez-vous, pluie ou neige qui approche, panne de courant et événement de pointe. Un article annoncé
  s'ouvre dans Lookout si c'est votre choix, est marqué comme lu et entre dans l'historique. Après les heures calmes, ce qui est
  encore vrai (alerte, panne) est annoncé.

**Corrections**

- **Sujet suivi** : les nouvelles de toute la semaine, avec Bing en complément de Google (les deux tiers manquaient), et *Lire
  ici* fonctionne.
- **Lecteur** : le texte des articles a sa taille et sa couleur (il s'affichait petit et gris), le titre n'est plus répété, les
  restes de page (« Partager l'article », « À lire aussi »…) sont retirés, les mots ne sont plus séparés par des espaces en trop,
  les messages de Mastodon et de Bluesky se lisent.
- **Annuler** ne défait plus ce qui a été fait entre-temps (note écrite, élément coché). *Masquer un mot partout* ne faisait rien.
  Dans les réglages, *Supprimer* retire bien la ligne visée, même si un autre appareil vient de changer la liste.
- **Home Assistant** : un geste fait pendant une lecture ne montre plus l'état d'avant, et n'attend plus derrière les fils. Pour
  les trajets, un jeton refusé n'est présenté qu'une fois l'heure, et un serveur muet n'est attendu qu'une fois.
- **Images et caméras** : hors de l'écran, elles ne sont plus téléchargées.
- **Adresse qui contient un nom et un mot de passe** (calendrier, fil privé, API) : elle fonctionne, et le mot de passe est
  masqué.
- **Sites qui limitent les demandes** (Reddit, Google Actualités) : ils sont laissés en paix le temps qu'ils demandent, et leurs
  derniers articles restent affichés.
- **Courriel** : le serveur d'envoi peut être donné par son adresse IP, et le résumé ne déborde plus d'un téléphone.
- **Affichage** : interrupteurs et choix visibles en contraste élevé, impression d'une colonne entière, « 1er » du mois, « 1 pt »,
  raison d'une carte vide, icône des notifications sur Android, icônes de certains sites, liens *aussi : …* marqués comme lus. La
  recherche de réglages connaît les notes, les images, les courriels et les services.
- **Sans connexion** : ce que vous faites sans réseau (élément coché, note, article lu, réglage) est gardé même si vous fermez
  Lookout, et part au retour du serveur, réuni à ce qui a changé ailleurs. La copie suit vos changements pendant que la page est
  ouverte. Une source lente n'est plus prise pour une panne du serveur, et Lookout s'ouvre même si le navigateur refuse de garder
  une copie. *Garder une copie sur cet appareil* ne vaut plus que pour l'appareil.
- **Trajets** : l'alerte par Home Assistant, qui ne partait jamais, apprend la durée habituelle en quelques jours.
- **Services** : une panne n'est annoncée qu'après deux contrôles manqués. Un certificat qui expire est annoncé à dix jours, à
  trois jours, puis une fois expiré, et non plus chaque jour. Deux services d'une même machine ont chacun leur icône, et celle
  d'un service éteint revient avec lui.
- **Sécurité** : l'adresse que portent les courriels (*Ouvrir Lookout*) est celle d'un administrateur ; un autre profil ne peut
  plus la changer.
- **Courriels non lus** : un serveur qui se tait ou traîne ne bloque plus la section, STARTTLS fonctionne avec une adresse IP, une
  panne passagère n'est plus prise pour un mot de passe refusé, `serveur:port` est accepté, un objet coupé au milieu d'un
  caractère se lit, et les messages effacés ne comptent plus.
- **Pages** : une page retirée sur un autre appareil pendant que son menu est ouvert ici n'en emporte plus une autre.
- **Home Assistant** : l'image d'une caméra se remplace sans que la carte se replie ; un Home Assistant qui ne répond pas fait
  attendre deux fois moins ; la consigne d'un thermostat est arrondie.
- **Clés d'accès** : celle que propose le champ du nom reste utilisable, aussi longtemps que l'écran de connexion est ouvert.
- **Suivre un site ou un sujet** : ni fils de commentaires ni fils vides s'il y a mieux, « Node.js » est un sujet, les fils de la
  BBC sont trouvés, et un refus (Google Actualités, Reddit) est dit clairement, avec de quoi ajouter le fil quand même.
- **Limites** : une liste ou une note pleine le dit au lieu de perdre ce qui dépasse. Une liste compte cinq cents éléments au lieu
  de deux cents, et les éléments cochés cèdent la place.
- **Historique** : les articles ouverts depuis *À lire plus tard* en font partie, et la liste se parcourt au-delà de deux cents.
- **Détails** : menus sans trait en trop, pas de bouton `⋯` sans effet en consultant un autre profil, détail des matchs de la LCF
  dans la langue de chacun.

### English

**New**

- **Phone**: page tabs stay at the bottom of the screen, under your thumb, and a sideways swipe changes pages (adjustable).
  Lookout opens at once with what the device kept, then updates.
- **Reader**: links, bold, italics, captions and the article's main picture; *Listen*, with the device's voice; *Translate*, with
  an Anthropic key. It says when a site keeps the rest for its subscribers, and then shows what the feed gives.
- **Read later, offline**: the text of saved articles can be read without a network, even if their site removes them. Saving an
  article or removing it offline is sent afterwards.
- **Previous versions** (*Settings → My data*): go back to earlier settings, or to those of a previous night. Deleting a section,
  a page or a source, importing and resetting can be undone.
- **Lists**: an item can be edited and moved, removing one can be undone, a web address becomes a link. Home Assistant to-do lists
  can be ticked in its card.
- **Calendar**: CalDAV accounts (iCloud, Nextcloud, Stalwart…) and Home Assistant calendars, in addition to iCal addresses; event
  details; *Join* an online meeting; reminders.
- **Hydro-Québec** (new section): power outages around an address, planned interruptions, peak demand events.
- **Weather**: rain and snow in the next two hours, by quarter hour.
- **Notifications**: events, rain or snow on its way, power outages and peak demand events. An announced article opens inside
  Lookout if that is your choice, is marked as read and enters the history. After quiet hours, what is still true (alert, outage)
  is announced.

**Fixes**

- **Followed topic**: the whole week's news, with Bing in addition to Google (two thirds were missing), and *Read here* works.
- **Reader**: the text of articles has its size and colour back (it was small and grey), the title is no longer repeated, page
  leftovers (“Share this article”, “Read also”…) are removed, words are no longer split by stray spaces, Mastodon and Bluesky
  posts can be read.
- **Undo** no longer undoes what was done in the meantime (note written, item ticked). *Hide a word everywhere* did nothing. In
  the settings, *Delete* removes the row you meant, even if another device just changed the list.
- **Home Assistant**: a gesture made during a read no longer shows the previous state, and no longer waits behind feeds. For
  commutes, a refused token is only presented once an hour, and a silent server is only waited for once.
- **Images and cameras**: off screen, they are no longer downloaded.
- **An address that contains a name and a password** (calendar, private feed, API): it works, and the password is masked.
- **Sites that limit requests** (Reddit, Google News): they are left alone for as long as they ask, and their last articles stay
  on screen.
- **Email**: the outgoing server can be given by its IP address, and the summary no longer overflows a phone.
- **Display**: switches and choices visible in high contrast, a whole column when printing, the reason for an empty card, the
  notification icon on Android, the icons of some sites, *also: …* links marked as read. Searching the settings finds notes,
  images, mail and services.
- **Offline**: what you do without a network (ticked item, note, read article, setting) is kept even if you close Lookout, and is
  sent when the server is back, merged with whatever changed elsewhere. The copy follows your changes while the page is open. A
  slow source is no longer taken for a server outage, and Lookout opens even if the browser refuses to keep a copy. *Keep a copy
  on this device* now only applies to the device.
- **Commute**: the alert through Home Assistant, which never fired, learns the usual duration in a few days.
- **Services**: an outage is only announced after two missed checks. An expiring certificate is announced ten days before, three
  days before, then once expired, instead of every day. Two services on the same machine each have their own icon, and the icon of
  a service that was off comes back with it.
- **Security**: the address used in emails (*Open Lookout*) is an administrator's; another profile can no longer change it.
- **Unread mail**: a server that goes silent or drags on no longer blocks the section, STARTTLS works with an IP address, a
  passing failure is no longer taken for a refused password, `server:port` is accepted, a subject cut in the middle of a character
  reads correctly, and deleted messages no longer count.
- **Pages**: a page removed on another device while its menu is open here no longer takes another one with it.
- **Home Assistant**: a camera picture is replaced without the card collapsing; a Home Assistant that does not answer makes you
  wait half as long; a thermostat's target is rounded.
- **Passkeys**: the one offered in the name field stays usable for as long as the sign-in screen is open.
- **Following a site or a topic**: neither comment feeds nor empty feeds when there is better, “Node.js” is a topic, the BBC's
  feeds are found, and a refusal (Google News, Reddit) is stated clearly, with a way to add the feed anyway.
- **Limits**: a full list or note says so instead of losing what does not fit. A list holds five hundred items instead of two
  hundred, and ticked items make room.
- **History**: articles opened from *Read later* are included, and the list goes past two hundred.
- **Details**: menus without a stray line, no `⋯` button without effect while viewing another profile, CFL game details in each
  person's language.

## 2026.12.1

### Français

**Nouvelles cartes**

- **Liens et services** : vos adresses favorites, en tuiles ou en liste, avec l'état de chaque service, son temps de réponse et
  son certificat. Une panne et son retour peuvent être annoncés.
- **Images et caméras** : webcam, caméra du réseau local, carte satellite… qui se met à jour pendant qu'on la regarde.
- **Notes et listes** : une note libre ou une liste à cocher, écrite dans la carte et commune à vos appareils. Écrite sur deux
  appareils à la fois, elle garde ce que chacun a ajouté.
- **Courriels non lus** : vos boîtes IMAP ou JMAP, en lecture seule, avec un lien vers votre webmail.

**Suivre et écouter**

- **Suivre un site ou un sujet** : collez l'adresse d'un site, Lookout trouve son fil ; quelques mots donnent les nouvelles
  sur ce sujet. Comptes Mastodon et Bluesky, dépôts GitHub, sous-forums Reddit, listes de lecture YouTube et balados aussi.
- **OPML** : importez les fils d'un autre lecteur, en une section par dossier, ou exportez les vôtres (*Réglages → Mes données*).
- **Balados** : un épisode s'écoute dans Lookout et reprend où vous en étiez. Une catégorie *Balados* s'ajoute aux suggestions.
- **JSON Feed** : lu comme les autres fils ; les fils sans titres (Mastodon, par exemple) aussi.

**Lecture**

- **Historique** : les articles ouverts se retrouvent par le menu du compte, la touche `H` ou la recherche. Il se désactive.
- **Clavier** : `J` et `K` d'un article à l'autre, `O` ouvrir, `V` lire ici, `S` garder, `U` lu ou non lu.
- **Menu d'un article** : partager, masquer sa source dans la section, masquer un mot partout ; chaque geste s'annule.
- **Lecteur** : article précédent et suivant. *Ouvrir les articles dans Lookout* vaut aussi pour la recherche, *À lire plus
  tard* et l'historique.
- **À lire plus tard** : mille articles au lieu de deux cents ; une fois pleine, la liste le dit au lieu de perdre le plus ancien.
- **Recherche et mots-clés** : sans égard aux accents ni aux apostrophes, partout (« quebec » trouve « Québec »). Un mot-clé ne
  se déclenche plus au milieu d'un autre mot (« IA » dans « social ») ; un mot entre guillemets est pris tel quel.
- **Taille du texte** : quatre choix, dans *Réglages → Apparence*.

**Météo, trajets et maison**

- **Alertes** : leur couleur est celle d'Environnement Canada (jaune, orange, rouge), avec leurs conséquences et leur certitude ;
  une alerte qui s'aggrave est annoncée.
- **Prévisions** : neige et pluie attendues, rafales, indice UV, qualité de l'air. Si Open-Meteo ne répond pas, MET Norway prend
  la relève.
- **Radar** : les précipitations de la dernière heure, animées, sur une carte (au Canada).
- **Lieux** : codes postaux, coordonnées, « Ste-Adèle », villages et quartiers sont trouvés.
- **Trajets** : une notification quand un trajet dépasse sa durée habituelle (TomTom ou Home Assistant).
- **Home Assistant** : états en direct, toutes les trente secondes ; intensité, vitesse, thermostats, stores, aspirateurs, lecteurs,
  valeurs et choix ; courbe des 24 dernières heures ; caméras. Les valeurs gardent leur précision, tous les détecteurs sont
  nommés, et un danger s'affiche en rouge. Un jeton refusé n'est plus présenté sans cesse.

**Sports**

- **LCF** : pointages, classements et fiche des équipes, par cfl.ca (ESPN ne la suit plus).
- **Soirée** : un match commencé la veille reste affiché après minuit, et son résultat est annoncé. Les matchs en cours passent
  d'abord. Un match de séries devenu inutile n'est plus affiché comme annulé.

**Notifications et courriel**

- **Nombre de nouveautés** : dans le titre de l'onglet et sur l'icône de Lookout, une fois ajouté à l'écran d'accueil ou au Dock.
- **Résumé par courriel** : jours de la semaine au choix, bouton *Ouvrir Lookout*, dépense du mois avec votre propre clé.

**Connexion et serveur**

- **Clés d'accès** : connexion par Face ID, Touch ID ou le code de l'appareil (*Réglages → Mon compte*, en HTTPS).
- **Serveur** (administrateurs) : cacher les noms à l'écran de connexion, adresse de Lookout pour les courriels, avis de nouvelle
  version.
- **Sans connexion** : Lookout s'ouvre avec les dernières données reçues quand le serveur ne répond pas.
- **Redémarrage** : les dernières données s'affichent aussitôt, sans rien redemander avant l'heure.
- **Vie privée** : un administrateur qui regarde le tableau de bord d'un profil n'y voit ni ses courriels ni ses notes, et une
  copie de profil ne les reprend pas.

**Corrections**

- **Heures** : « il y a 5 min », les heures d'arrivée et « Auj. » avancent d'eux-mêmes entre deux mises à jour, y compris en mode
  affichage.
- **Ouverture** : près de trois fois moins de travail pour le navigateur.
- **Adresses** : `https://` peut être omis partout ; `youtube.com/@nom` et le lien d'une vidéo sont acceptés.
- **Changement d'heure** : le résumé du matin et le résumé par courriel couvrent la journée exacte.
- **Adresses malformées** : le serveur répond clairement au lieu d'une erreur interne.
- **Clavier** : cocher une équipe ou une entité ne fait plus perdre sa place dans la liste.
- **Sources de données** : nommées, avec leur licence, dans *Réglages → À propos*.

### English

**New cards**

- **Links and services**: your favourite addresses, as tiles or as a list, with the status of each service, its response time and
  its certificate. An outage and its end can be announced.
- **Images and cameras**: webcam, camera on the local network, satellite map… updating while you look at it.
- **Notes and lists**: a free note or a checklist, written in the card and shared by your devices. Written on two devices at once,
  it keeps what each one added.
- **Unread mail**: your IMAP or JMAP mailboxes, read-only, with a link to your webmail.

**Following and listening**

- **Follow a site or a topic**: paste the address of a site, Lookout finds its feed; a few words give the news on that topic.
  Mastodon and Bluesky accounts, GitHub repositories, subreddits, YouTube playlists and podcasts too.
- **OPML**: import the feeds of another reader, as one section per folder, or export yours (*Settings → My data*).
- **Podcasts**: an episode plays inside Lookout and picks up where you left off. A *Podcasts* category joins the suggestions.
- **JSON Feed**: read like any other feed; so are feeds without titles (Mastodon, for example).

**Reading**

- **History**: the articles you opened can be found from the account menu, the `H` key or the search. It can be turned off.
- **Keyboard**: `J` and `K` from one article to the next, `O` open, `V` read here, `S` save, `U` read or unread.
- **Article menu**: share, hide its source in the section, hide a word everywhere; each can be undone.
- **Reader**: previous and next article. *Open articles in Lookout* also applies to the search, *Read later* and the history.
- **Read later**: a thousand articles instead of two hundred; once full, the list says so instead of losing the oldest.
- **Search and keywords**: accents and apostrophes no longer matter, anywhere (“quebec” finds “Québec”). A keyword no longer
  matches in the middle of another word (“AI” in “air”); a word in quotes is taken as is.
- **Text size**: four choices, under *Settings → Appearance*.

**Weather, commute and home**

- **Alerts**: their colour is Environment Canada's (yellow, orange, red), with their impact and confidence; an alert getting
  worse is announced.
- **Forecast**: expected snow and rain, gusts, UV index, air quality. If Open-Meteo does not answer, MET Norway takes over.
- **Radar**: the last hour of precipitation, animated, on a map (in Canada).
- **Places**: postal codes, coordinates, “Ste-Adèle”, villages and neighbourhoods are found.
- **Commute**: a notification when a route takes longer than usual (TomTom or Home Assistant).
- **Home Assistant**: live states, every thirty seconds; brightness, speed, thermostats, covers, vacuums, players, values and
  choices; last 24 hours curve; cameras. Values keep their precision, every detector is named, and a danger shows in red. A
  refused token is no longer presented over and over.

**Sports**

- **CFL**: scores, standings and team sheets, from cfl.ca (ESPN no longer follows it).
- **Evening**: a game that started the day before stays on screen after midnight, and its result is announced. Live games come
  first. A playoff game that became unnecessary no longer shows as cancelled.

**Notifications and email**

- **Number of new items**: in the tab title and on the Lookout icon, once added to the Home Screen or the Dock.
- **Email summary**: choice of days of the week, *Open Lookout* button, spending this month with your own key.

**Sign-in and server**

- **Passkeys**: sign in with Face ID, Touch ID or the device passcode (*Settings → My account*, over HTTPS).
- **Server** (administrators): hide names on the sign-in screen, Lookout address for emails, new version notice.
- **Offline**: Lookout opens with the last data received when the server does not answer.
- **Restart**: the last data shows right away, and nothing is requested before it is due.
- **Privacy**: an administrator looking at a profile's dashboard sees neither its mail nor its notes, and a profile copy does not
  take them.

**Fixes**

- **Times**: “5 min ago”, arrival times and “Today” move forward on their own between two updates, in display mode too.
- **Opening**: nearly three times less work for the browser.
- **Addresses**: `https://` can be left out everywhere; `youtube.com/@name` and the link of a video are accepted.
- **Daylight saving time**: the morning summary and the email summary cover the exact day.
- **Malformed addresses**: the server answers clearly instead of an internal error.
- **Keyboard**: ticking a team or an entity no longer loses your place in the list.
- **Data sources**: named, with their licence, under *Settings → About*.

## 2026.11.16

### Français

**Vos données**

- **Plusieurs appareils** : un réglage changé sur un appareil n'est plus effacé par un autre resté ouvert. Les deux
  versions sont réunies, et chaque appareil reçoit en une minute (ou dès qu'on y revient) les réglages, les articles
  lus et la liste « à lire plus tard » changés ailleurs.
- **Enregistrement** : si le serveur ne répond pas, l'en-tête le signale et l'enregistrement est retenté. Un changement
  fait juste avant de fermer la page n'est plus perdu.
- **Fichier abîmé** : il est mis de côté et repris de la dernière sauvegarde, avec un message à l'écran. Une liste de
  comptes illisible ou disparue n'ouvre plus l'écran de création de l'administrateur.
- **Fichiers sans droit de lecture** (après une restauration, par exemple) : le serveur refuse de démarrer en disant
  lesquels, au lieu de repartir avec des réglages neufs.
- **Articles lus** : un article reste lu tant qu'il figure dans un fil ; la limite de 4 000 disparaît. Le même article
  reçu par deux sections est lu partout à la fois. L'état de lecture existant est repris.
- **Copie de profil** : elle ne reprend plus le résumé par courriel (adresse, activation, clé) ni le prénom.
- **Section dupliquée** : elle garde ses clés et jetons.

**Sécurité**

- **Connexion** : chaque profil a sa propre limite d'essais, quelle que soit l'adresse annoncée, et le calcul des mots
  de passe ne fige plus le serveur. Un nouveau mot de passe compte au moins huit caractères.
- **Jetons** : un jeton déjà accepté par un serveur ne part plus vers une autre adresse sans être ressaisi.
- **Lecteur d'article** : le réseau local reste hors d'atteinte, quelle que soit l'écriture de l'adresse, et chaque
  redirection est vérifiée avant d'être suivie.
- **Fichiers de données** : tous lisibles par le seul serveur, et jamais tronqués par une coupure.

**Lecture**

- **Nouveau** : c'est le moment où Lookout reçoit un article qui compte, pas sa date de publication. Un article paru
  juste avant votre départ mais arrivé après, ou sans date, est maintenant signalé.
- **Téléphone** : les boutons *Lire ici* et *À lire plus tard* ne recouvrent plus le titre ; la barre du haut laisse sa
  place au nom et à l'heure de mise à jour (*Organiser*, *Réglages* et *À lire plus tard* sont dans le menu du compte) ;
  avec *Titres seulement*, le titre tient sur deux lignes.
- **Clic du milieu** : il marque l'article comme lu.
- **Sujets regroupés** : recalculés dès qu'un article arrive, dans n'importe quel fil.
- **À lire plus tard** : un article est reconnu à son adresse, même quand son identifiant est très long.
- **Fils** : liens relatifs ou avec apostrophe, entités HTML (ö, ü, í, ñ…), dates en CET, BST ou en français, et noms de
  balises dans les titres. Deux articles dont l'adresse ne diffère que par un paramètre ne sont plus confondus.
- **Sites lents** : « Délai d'attente dépassé » au lieu d'un message sans rapport. Une réponse démesurée est refusée.

**Agenda, courriel et notifications**

- **Agenda** : « le deuxième lundi d'octobre », « le dernier jour ouvrable du mois », les répétitions limitées à
  certains mois, les dates ajoutées et les fuseaux d'Outlook sont justes. *Mettre à jour maintenant* redemande vraiment
  le calendrier.
- **Résumé par courriel** : les sujets sont répartis entre toutes les pages ; activé après son heure, il attend le
  lendemain ; une réponse inutilisable n'est payée qu'une fois et compte dans la dépense ; un résumé déjà payé est remis
  tel quel si l'envoi avait échoué ; la langue suit celle de votre interface ; la rubrique indique le prochain envoi.
- **Notifications** : une section de plusieurs milliers d'articles n'est plus annoncée chaque minute ; le résumé du
  matin n'est plus envoyé deux fois après un redémarrage.

**Compte et sauvegardes**

- **Appareils connectés** : *Mon compte* les montre ; chacun se déconnecte, un à un ou tous les autres d'un coup. Les
  administrateurs font de même pour un profil. Un appareil inutilisé depuis six mois est déconnecté de lui-même ; un
  appareil qui sert ne l'est plus jamais par le navigateur.
- **Mot de passe oublié** : une commande sur le serveur donne un mot de passe provisoire au seul administrateur
  (`node server.js reset-password "Nom"`).
- **Second dossier de sauvegarde** : `LOOKOUT_BACKUP_DIR` recopie chaque sauvegarde sur un autre disque ou un partage
  réseau. Un échec est annoncé à l'écran et affiché, avec sa cause, dans *Réglages → Sauvegarde*.
- **Messages** : « Sauvegarde faite », « Configuration importée » ou un mot de passe refusé s'affichent à côté du bouton, et
  non plus au bas de la page ou nulle part. Un message long passe à la ligne ; un message qui attend une réponse n'est
  plus effacé par le suivant.
- **Clés et jetons** : cachés pendant la saisie, avec un bouton pour les voir ; la page n'en garde rien une fois
  enregistrés.

**Écrans étroits et thème sombre**

- **Réglages** : sur un téléphone ou une tablette, une commande ne recouvre plus son libellé, aucun bouton ne déborde et le
  nom d'une ligue ou d'un profil se lit en entier. Sur une tablette tenue à la verticale, une chose à la fois.
- **Thème sombre** : le bandeau « Annuler » et le choix actif d'un groupe de boutons se distinguent du fond.
- **Pointages** : une équipe sans logo ne laisse plus un grand vide (un rectangle blanc dans le thème sombre).
- **Champs vides** : leur texte d'aide est lisible dans tous les navigateurs.

**Clavier et lisibilité**

- **Fenêtres et menus** : ils prennent le focus, se parcourent avec les flèches et le rendent en se fermant ; ce qui est
  derrière ne répond plus. Le focus reste en place quand une carte se met à jour.
- **Articles** : le titre est un lien qui couvre toute la rangée ; les boutons et les autres sources sont à côté, plus
  dedans. Chaque bouton dit à un lecteur d'écran à quel article il se rapporte.
- **Contraste** : les textes colorés, les boutons et les étiquettes se lisent quelle que soit la couleur d'accent choisie.
  Un article lu a un titre gris et plus mince au lieu d'être estompé en entier.
- **Compteur** : un lecteur d'écran dit « Actualités, 12 nouveaux » et non « Actualités12 ».
- **Recherche** : les résultats sont alignés à gauche, et leur nombre reste visible.
- **Organiser** : au clavier, on va d'une carte à l'autre sans traverser tout son contenu.
- **Prévisions horaires** : elles défilent aussi au clavier, dans tous les navigateurs.
- **Lecteur d'écran** : la liste des sections, les titres des réglages et les étapes de la première visite sont décrits
  correctement.
- **Raccourcis à une touche** : ils se désactivent dans *Réglages → Général*. Les flèches ne changent plus de page pendant
  qu'on se déplace au clavier dans un article ou une carte.

**Sources et données**

- **Pages** : changer de page, ou y revenir, ne redemande plus ce qui est à jour.
- **Alertes météo** : les prévisions ne les attendent plus que cinq secondes ; pendant une panne de leur service, les
  dernières connues restent affichées. Hors du Canada, il n'est plus interrogé.
- **Pointages** : pendant un match, seules les données du jour sont redemandées chaque minute. L'état d'un match est dit en
  français (« 7:53 - 1re », « Mi-temps », « Remis »).
- **Classements** : un tableau indisponible n'efface plus les meneurs ni les équipes suivies.
- **Fils** : The Guardian répond de nouveau ; un site qui refuse Lookout sous un nom est essayé sous un autre. Un article
  daté de quelques heures dans le futur ne reste plus en tête. Une page ou un fil piégé ne fige plus le serveur.
- **Lecteur** : plus de pages se lisent en entier (listes de points, paragraphes coupés par un encadré, balises jamais
  refermées).
- **Heures** : « 19 h 26 » dans tous les navigateurs, au lieu de « 19:26 » dans Safari.
- **Home Assistant** : une scène ou un bouton qui n'a jamais servi peut être lancé.
- **Anglais** : erreurs du serveur de courriel, recherche de lieux, tailles de fichiers, pourcentages, noms de pages dans
  les réglages ; le bandeau « Annuler » dit *Undo* et non *Cancel* ; un titre d'article, un nom d'équipe ou d'appareil n'est plus traduit par mégarde. Les pluriels
  (« 1 profils ») sont justes dans les deux langues.

**Installation**

- **Image** : Node 26 ; `latest` est reconstruite chaque semaine sur une base à jour.
- **Essais** : toutes les sources de données et l'interface (dans un vrai navigateur) sont vérifiées avant chaque
  publication.

### English

**Your data**

- **Several devices**: a setting changed on one device is no longer wiped out by another left open. Both versions are
  merged, and each device receives within a minute (or as soon as you come back to it) the settings, read articles and
  "read later" list changed elsewhere.
- **Saving**: if the server does not answer, the header says so and saving is tried again. A change made just before
  closing the page is no longer lost.
- **Damaged file**: it is set aside and restored from the latest backup, with a message on screen. An unreadable or
  missing list of accounts no longer opens the administrator creation screen.
- **Files without read permission** (after a restore, for example): the server refuses to start and names them, instead
  of starting over with fresh settings.
- **Read articles**: an article stays read for as long as it appears in a feed; the limit of 4,000 is gone. An article
  received by two sections is read everywhere at once. The existing read state is carried over.
- **Profile copy**: it no longer takes the email summary (address, activation, key) or the first name.
- **Duplicated section**: it keeps its keys and tokens.

**Security**

- **Sign-in**: each profile has its own limit on attempts, whatever address is claimed, and checking passwords no longer
  freezes the server. A new password has at least eight characters.
- **Tokens**: a token already accepted by a server is no longer sent to another address without being entered again.
- **Article reader**: the local network stays out of reach however the address is written, and each redirect is checked
  before it is followed.
- **Data files**: all readable only by the server, and never truncated by an interruption.

**Reading**

- **New**: what counts is when Lookout receives an article, not its publication date. An article published just before
  you left but received afterwards, or with no date, is now flagged.
- **Phone**: the *Read here* and *Read later* buttons no longer cover the title; the top bar leaves room for the name and
  the update time (*Arrange*, *Settings* and *Read later* are in the account menu); with *Titles only*, the title fits on
  two lines.
- **Middle click**: it marks the article as read.
- **Grouped topics**: worked out again as soon as an article arrives, in any feed.
- **Read later**: an article is recognized by its address, even when its identifier is very long.
- **Feeds**: relative links or links with an apostrophe, HTML entities (ö, ü, í, ñ…), dates in CET, BST or French, and
  tag names in titles. Two articles whose addresses differ only by a parameter are no longer mistaken for one another.
- **Slow sites**: "Request timed out" instead of an unrelated message. An oversized response is refused.

**Calendar, email and notifications**

- **Calendar**: "the second Monday of October", "the last working day of the month", repetitions limited to certain
  months, added dates and Outlook time zones are right. *Update now* really asks the calendar service again.
- **Email summary**: topics are shared out between all the pages; turned on after its time, it waits for the next day; an
  unusable answer is paid for only once and counted in the spending; a summary already paid for is delivered as is if
  sending had failed; the language follows your interface; the pane shows the next delivery.
- **Notifications**: a section with several thousand articles is no longer announced every minute; the morning summary is
  no longer sent twice after a restart.

**Account and backups**

- **Signed-in devices**: *My account* shows them; each can be signed out, one by one or all the others at once.
  Administrators can do the same for a profile. A device unused for six months is signed out on its own; one in use is no
  longer ever signed out by the browser.
- **Forgotten password**: a command on the server gives the only administrator a temporary password
  (`node server.js reset-password "Name"`).
- **Second backup folder**: `LOOKOUT_BACKUP_DIR` copies each backup to another disk or a network share. A failure is
  announced on screen and shown, with its cause, under *Settings → Backup*.
- **Messages**: "Backup done", "Configuration imported" or a refused password appear next to the button, and no longer at
  the bottom of the page or nowhere. A long message wraps; a message waiting for an answer is no longer wiped out by the
  next one.
- **Keys and tokens**: hidden while being typed, with a button to see them; the page keeps nothing of them once saved.

**Narrow screens and dark theme**

- **Settings**: on a phone or a tablet, a control no longer covers its label, no button overflows and the name of a league or
  a profile can be read in full. On a tablet held upright, one thing at a time.
- **Dark theme**: the "Undo" message and the active choice of a group of buttons stand out from the background.
- **Scores**: a team without a logo no longer leaves a large blank (a white rectangle in the dark theme).
- **Empty fields**: their hint can be read in every browser.

**Keyboard and readability**

- **Windows and menus**: they take the focus, are browsed with the arrows and give it back when they close; what is behind
  no longer responds. The focus stays put when a card updates.
- **Articles**: the title is a link that covers the whole row; the buttons and the other sources are next to it, no longer
  inside. Each button tells a screen reader which article it belongs to.
- **Contrast**: coloured text, buttons and labels can be read whatever accent colour is chosen. A read article has a grey,
  lighter title instead of being faded as a whole.
- **Counter**: a screen reader says "News, 12 new" and not "News12".
- **Search**: results are aligned to the left, and their number stays visible.
- **Arrange**: with the keyboard, you go from one card to the next without crossing all of its content.
- **Hourly forecast**: it also scrolls with the keyboard, in every browser.
- **Screen reader**: the list of sections, the headings of the settings and the steps of the first visit are described
  properly.
- **Single-key shortcuts**: they can be turned off under *Settings → General*. The arrows no longer change page while you
  move with the keyboard inside an article or a card.

**Sources and data**

- **Pages**: changing page, or coming back to one, no longer asks again for what is up to date.
- **Weather alerts**: the forecast waits for them for five seconds at most; while their service is down, the last known
  ones stay on screen. Outside Canada, it is no longer queried.
- **Scores**: during a game, only the day's data is requested every minute. In French, the state of a game is now in French.
- **Standings**: an unavailable table no longer wipes out the leaders or the teams you follow.
- **Feeds**: The Guardian answers again; a site that refuses Lookout under one name is tried under another. An article dated
  a few hours in the future no longer stays on top. A booby-trapped page or feed no longer freezes the server.
- **Reader**: more pages can be read in full (bullet lists, paragraphs cut by a box, tags that are never closed).
- **Times**: in French, "19 h 26" in every browser instead of "19:26" in Safari.
- **Home Assistant**: a scene or button that was never used can be run.
- **English**: mail server errors, place search, file sizes, percentages, page names in the settings; the undo message says
  *Undo* instead of *Cancel*; an article title, a team or device name is no longer translated by mistake. Plurals ("1 profiles") are right in both languages.

**Installation**

- **Image**: Node 26; `latest` is rebuilt every week on an up-to-date base.
- **Tests**: every data source and the interface (in a real browser) are checked before each release.

## 2026.11.15

### Français

- **Compteur** : le chiffre d'un onglet concorde maintenant avec sa page. Les sujets regroupés et les doublons
  n'étaient pris en compte que sur la page affichée, si bien qu'un onglet pouvait annoncer un nouvel article que
  la page ne montrait pas. Le chiffre d'une section est celui des étiquettes *Nouveau* visibles dans sa carte.

### English

- **Counter**: a tab's number now matches its page. Grouped topics and duplicates were only taken into account
  on the displayed page, so a tab could announce a new article the page did not show. A section's number is the
  number of *New* labels visible in its card.

## 2026.11.14

### Français

- **Compteur** : la pastille des onglets et des sections compte maintenant les articles étiquetés *Nouveau*
  (parus depuis votre dernière visite et non lus), au lieu de tous les articles non lus.

### English

- **Counter**: the badge on tabs and sections now counts the articles labelled *New* (published since your
  last visit and unread), instead of all unread articles.

## 2026.11.13

### Français

- **Compteur de non-lus** : une pastille chiffrée sur chaque onglet de page et dans l'en-tête de chaque section
  d'articles indique le nombre d'articles non lus. Elle remplace la pastille « nouveaux depuis votre dernière
  visite » des en-têtes ; l'étiquette *Nouveau* reste sur les articles.
- **Tout marquer comme lu** marque maintenant tous les articles non lus de la section (ou de la page), pas
  seulement ceux affichés : le compteur tombe à zéro.

### English

- **Unread counter**: a numbered badge on each page tab and in the header of each article section shows the
  number of unread articles. It replaces the "new since your last visit" badge in headers; the *New* label
  stays on articles.
- **Mark all as read** now marks every unread article of the section (or page), not only the displayed ones:
  the counter drops to zero.

## 2026.11.12

### Français

- **Résumé par courriel, nouvelle mise en page** : un résumé par page (dans l'ordre de vos onglets) au lieu d'un
  seul pour tout ; une vignette pour chaque point et chaque vidéo, à côté de son titre ; le logo de Lookout en
  tête ; mode sombre, aperçu dans la boîte de réception, mise en page adaptée au téléphone.

### English

- **Email summary, new layout**: one summary per page (in the order of your tabs) instead of a single one for
  everything; a thumbnail for each point and each video, next to its title; the Lookout logo at the top; dark
  mode, inbox preview text, phone-friendly layout.

## 2026.11.11

### Français

- **Résumé par courriel** : le résumé quotidien n'est plus une carte. Il se règle dans *Réglages → Résumé par
  courriel* : heure, adresse, arborescence des pages et des sections à couvrir (articles, YouTube, météo,
  agenda, trajets, pointages), modèle et nombre de points. Bouton *Envoyer maintenant*. Une carte *Résumé du
  jour* existante est convertie d'elle-même, clé comprise.

### English

- **Email summary**: the daily summary is no longer a card. It is set up under *Settings → Email summary*:
  time, address, the tree of pages and sections to cover (articles, YouTube, weather, calendar, commutes,
  scores), model and number of points. *Send now* button. An existing *Daily summary* card is converted by
  itself, key included.

## 2026.11.10

### Français

- **Résumé du jour** : la carte et le courriel se règlent séparément (l'un, l'autre ou les deux ; contenu propre
  à chacun), et une carte masquée continue d'envoyer son courriel. Les sections couvertes se cochent dans une
  liste toujours visible. Nouveau bouton *Envoyer l'édition actuelle maintenant*.

### English

- **Daily summary**: the card and the email are set separately (one, the other or both; each with its own
  content), and a hidden card keeps sending its email. Covered sections are ticked in a list that is always
  visible. New *Send the current edition now* button.

## 2026.11.9

Édition du matin par Claude, envoyée par courriel. / Morning edition by Claude, sent by email.

### Français

- **Résumé du jour, édition du matin** : produit une fois par jour à l'heure choisie (5 h 30 par défaut), gardé
  toute la journée. La journée en un coup d'œil, puis cinq points numérotés, chacun avec ses sources ; les
  nouvelles vidéos de vos abonnements YouTube des dernières 24 heures à la suite. Sections au choix.
- **Courriel** : l'édition peut être envoyée par courriel. Un administrateur indique le serveur SMTP dans
  *Clés partagées*, avec un courriel d'essai.
- **Classements** : sans équipe choisie dans la section, celles de la même ligue dans vos sections *Pointages*
  sont reprises ; s'il n'y en a aucune, l'onglet *Mes équipes* explique comment en choisir au lieu de
  disparaître.

### English

- **Daily summary, morning edition**: produced once a day at the chosen time (5:30 a.m. by default), kept all
  day. The day at a glance, then five numbered points, each with its sources; new videos from your YouTube
  subscriptions over the last 24 hours follow. Sections of your choice.
- **Email**: the edition can be sent by email. An administrator enters the SMTP server under *Shared keys*,
  with a test email.
- **Standings**: with no team picked in the section, those of the same league in your *Scores* sections are
  used; if there are none, the *My teams* tab explains how to pick some instead of disappearing.

## 2026.11.8

Fiches d'équipe, sujets regroupés, résumé d'article, chargement plus rapide. / Team sheets, grouped topics, article summaries, faster loading.

### Français

- **Classements** : onglet *Mes équipes* (prochains matchs, derniers résultats, meilleurs joueurs de chaque
  équipe suivie) ; limite des séries marquée dans le classement, avec l'écart en points de vos équipes.
- **Sujets regroupés** : plusieurs sources sur le même événement sont réunies sous un seul article, qui nomme
  les autres (*aussi : La Presse, Le Devoir*).
- **Résumé d'un article par Claude** dans le lecteur intégré (clé Anthropic requise, facturé à l'usage).
- **Tout marquer comme lu pour la page** : un bouton ✓ dans la barre du haut (touche `M`), avec annulation ;
  les cartes passent aussitôt aux articles non lus suivants.
- **Nouveaux et non lus d'abord** : chaque carte montre d'abord les articles parus depuis votre dernière
  visite, puis les autres non lus ; un article déjà lu ne revient que s'il reste de la place. Réglable dans
  *Lecture et filtres*.
- **Sections d'articles allégées** : le serveur n'envoie plus que les articles utiles à la carte et à la
  recherche (250 au plus) au lieu de tout ce que les sources renvoient — une section YouTube de 200 chaînes
  passait par 3 000 vidéos à chaque chargement.
- **Réponses compressées** (gzip) : pages, scripts et données pèsent de trois à dix fois moins.
- **Affichage immédiat** : quand les données d'une section sont à renouveler, la carte montre tout de suite
  celles qu'elle a et se met à jour quelques secondes plus tard, au lieu d'attendre toutes les sources.

### English

- **Standings**: a *My teams* tab (upcoming games, recent results, best players of each followed team); the
  playoff line marked in the standings, with your teams' gap in points.
- **Grouped topics**: several sources on the same event are brought together under one article, which names
  the others (*also: La Presse, Le Devoir*).
- **Article summary by Claude** in the built-in reader (Anthropic key required, billed per use).
- **Mark the whole page as read**: a ✓ button in the top bar (`M` key), with undo; cards move on at once to
  the next unread articles.
- **New and unread first**: each card first shows the articles published since your last visit, then the
  other unread ones; an article already read only comes back if there is room left. Adjustable under
  *Reading and filters*.
- **Lighter article sections**: the server now sends only the articles the card and search can use (250 at
  most) instead of everything the sources return — a YouTube section with 200 channels went through 3,000
  videos on every load.
- **Compressed responses** (gzip): pages, scripts and data weigh three to ten times less.
- **Instant display**: when a section's data is due for renewal, the card shows what it has right away and
  updates a few seconds later, instead of waiting for every source.

## 2026.11.7

Classements complets et meneurs de vos ligues. / Full standings and leaders of your leagues.

### Français

- **Section Classements et statistiques** : le classement complet de vos ligues (par association ou par
  division, vos équipes en évidence) et les meneurs par catégorie, avec un onglet par ligue. Ligues ESPN et
  HockeyTech, sans clé. Les meneurs ne sont pas offerts pour le soccer.

### English

- **Standings and statistics section**: the full standings of your leagues (by conference or by division, your
  teams highlighted) and the leaders per category, with one tab per league. ESPN and HockeyTech leagues, no
  key. Leaders are not offered for soccer.

## 2026.11.6

Home Assistant, Bourse, sauvegardes automatiques, heures calmes et résumé du matin. / Home Assistant, stocks, automatic backups, quiet hours and morning summary.

### Français

- **Section Home Assistant** : l'état des entités de votre choix, lues avec un jeton d'accès longue durée ;
  interrupteurs et boutons pour les lumières, prises, stores, scènes et scripts (jamais les serrures ni les
  alarmes).
- **Section Bourse et devises** : cours de titres, d'indices et de devises, avec la variation du jour.
- **Sauvegardes automatiques** : chaque nuit dans `data/backups/`, quatorze jours gardés ; à télécharger ou à
  restaurer depuis *Réglages → Sauvegarde*.
- **Notifications** : heures calmes, résumé du matin (météo, rendez-vous, grands titres) et alerte quand un
  article contient un de vos mots-clés suivis.
- **Doublons** : sous un article, *aussi dans…* nomme les autres sections qui ont reçu la même nouvelle.
- **Recherche** : couvre aussi les événements des agendas.
- **Raccourcis clavier** : `?` en affiche la liste ; nouveaux raccourcis `E`, `L`, `1`–`9`, `←` `→`.
- **YouTube** : interrogé une fois l'heure par défaut ; une chaîne sans vidéo longue n'est plus signalée en
  erreur. Correction : une source durablement en panne faisait redemander toute sa section toutes les deux
  minutes ; elle est maintenant réessayée deux fois, puis au rythme normal.

### English

- **Home Assistant section**: the state of the entities you choose, read with a long-lived access token;
  switches and buttons for lights, plugs, covers, scenes and scripts (never locks or alarms).
- **Stocks and currencies section**: quotes for stocks, indexes and currencies, with the change for the day.
- **Automatic backups**: every night in `data/backups/`, fourteen days kept; download or restore them from
  *Settings → Backup*.
- **Notifications**: quiet hours, a morning summary (weather, events, top headlines) and an alert when an
  article contains one of your followed keywords.
- **Duplicates**: under an article, *also in…* names the other sections that received the same story.
- **Search**: also covers calendar events.
- **Keyboard shortcuts**: `?` lists them; new shortcuts `E`, `L`, `1`–`9`, `←` `→`.
- **YouTube**: queried once an hour by default; a channel with no long video is no longer flagged as failing.
  Fix: a source that stayed down made its whole section get requested every two minutes; it is now retried
  twice, then at the normal pace.

## 2026.11.5

Doublons écartés et « Tout marquer comme lu » en un clic. / Duplicates removed and one-click “Mark all as read”.

### Français

- **Doublons** : une même nouvelle reprise par plusieurs sections d'une page n'apparaît plus qu'une fois, dans
  la première section ; les autres montrent l'article suivant. Réglable dans *Lecture et filtres*.
- **Tout marquer comme lu** : un bouton dans l'en-tête de chaque carte d'articles, avec annulation.

### English

- **Duplicates**: a story carried by several sections of a page now shows only once, in the first section; the
  others show their next article. Adjustable under *Reading and filters*.
- **Mark all as read**: a button in the header of each article card, with undo.

## 2026.11.4

Agenda, lecteur d'article, mode Organiser repensé, sécurité renforcée. / Calendar, article reader, redesigned Arrange mode, hardened security.

### Français

- **Réglages** : *Sections* et *Pages* réunies dans une seule arborescence (menu `⋯` et renommage sur place pour
  chaque page) ; *Dupliquer* et *Supprimer* au bas de la fiche d'une section ; navigation regroupée.
- **Sécurité** : politique de sécurité du contenu (CSP) et en-têtes associés ; le lecteur d'article refuse les
  adresses du réseau local.
- **Robustesse** : arrêt propre du conteneur, caches en mémoire bornés, tests unitaires exécutés à chaque
  construction. Correction : une répétition d'agenda pouvait afficher une occurrence après sa date de fin.
- **Section Agenda** : les prochains événements de vos calendriers par leur adresse iCal (Google, iCloud,
  Outlook), sans clé ni connexion.
- **Lecteur d'article intégré** : le bouton *Lire ici* ouvre le texte d'un article sans quitter Lookout ;
  une option en fait le comportement du clic.
- **Pages déjà garnies** : *+ Page* propose Matin, Actualités, Sports, Cinéma et séries, Techno, Culture, Vidéos.
- **Glisser au doigt** dans la liste des sections des réglages, par une poignée.
- **Mode Organiser repensé** : une palette de sections à cliquer ou à glisser sur la page, à l'endroit voulu.
- **Pages modifiables sur place** : *+ Page* pour en créer une, double-clic pour renommer, glisser un onglet
  pour changer l'ordre, menu `⋯` pour supprimer.
- **Glisser une carte sur un onglet** l'envoie sur cette page ; sur *+ Page*, sur une nouvelle page.
- Une page vide propose d'y ajouter une section directement.
- **Résumé des articles** : l'option existe maintenant pour les présentations *Liste*, *À la une* et *Vignettes* ;
  sans résumé dans le fil, la carte indique « Aucun résumé disponible ».
- **Réglages → Sections** : la liste est une arborescence par page ; on glisse une section sous une autre page,
  ou sur *Nouvelle page*.

### English

- **Settings**: *Sections* and *Pages* merged into one tree (`⋯` menu and in-place renaming for each page);
  *Duplicate* and *Delete* at the bottom of a section's sheet; regrouped navigation.
- **Security**: Content Security Policy and related headers; the article reader refuses local network addresses.
- **Robustness**: clean container shutdown, bounded in-memory caches, unit tests run on every build. Fix: a
  recurring calendar event could show an occurrence after its end date.
- **Calendar section**: upcoming events from your calendars by their iCal address (Google, iCloud, Outlook),
  with no key or sign-in.
- **Built-in article reader**: the *Read here* button opens an article's text without leaving Lookout; an
  option makes it the click behaviour.
- **Ready-made pages**: *+ Page* offers Morning, News, Sports, Movies and series, Tech, Culture, Videos.
- **Touch dragging** in the Settings section list, by a handle.
- **Redesigned Arrange mode**: a palette of sections to click or drag onto the page, right where you want them.
- **Pages edited in place**: *+ Page* to create one, double-click to rename, drag a tab to reorder, `⋯` menu
  to delete.
- **Dragging a card onto a tab** sends it to that page; onto *+ Page*, to a new page.
- An empty page offers to add a section right there.
- **Article summaries**: the option now exists for the *List*, *Headline* and *Thumbnails* layouts; when the
  feed has none, the card says “No summary available”.
- **Settings → Sections**: the list is a tree grouped by page; drag a section under another page, or onto
  *New page*.

## 2026.11.3

Notifications, YouTube, nouvelles sections et réglages repensés. / Notifications, YouTube, new sections and redesigned settings.

Documentation complète dans [`docs/`](docs/README.md). / Full documentation in [`docs/`](docs/README.md).

### Français

**Tableau de bord**
- Recherche dans les articles de toutes les sections et dans « À lire plus tard » (touche `/`).
- « À lire plus tard » : gardez un article d'un clic ; la liste suit votre profil sur tous vos appareils.
- Filtres : mots masqués ou mis en évidence dans tous les fils, mise en évidence par section.
- Mode affichage : plein écran pour un écran mural ou une télé, avec l'heure et la rotation des pages.
- Accueil d'un nouveau profil : quelques questions (ville, sujets, ligues, équipes) préparent son tableau de bord.

**Sections et sources**
- Catalogue de fils : 23 catégories et plus de 150 fils vérifiés, offerts aussi en sections prêtes à l'emploi.
- YouTube : dernières vidéos de vos chaînes en vignettes, lues dans Lookout ; ajout par adresse ou @nom, import depuis Google Takeout, ou synchronisation avec un compte Google.
- Sorties : nouvelles saisons de séries (TVmaze) et films en salle ou à venir (TMDB).
- Résumé du jour : l'essentiel de vos fils en quelques points, par Claude (clé Anthropic).
- Nouvelle présentation « Vignettes » pour les fils.

**Notifications** (iPhone, iPad, Mac, PC)
- Alertes météo, début et résultat des matchs de vos équipes, nouveaux articles des sections de votre choix.
- Un toucher sur la notification d'un article l'ouvre. Exige HTTPS ; sur iPhone, Lookout doit être ajouté à l'écran d'accueil.

**Réglages**
- Navigation latérale en quatre groupes, une rubrique par sujet, recherche dans les réglages ; sur téléphone, une rubrique à la fois.
- Créer une page directement depuis le choix de la page d'une section.

**Administration**
- Clés partagées : TMDB, Anthropic et connexion Google s'ajoutent à TomTom et API-Sports.
- La clé Anthropic partagée est réservée aux profils choisis, avec un modèle plafond et le suivi de la dépense par profil.
- État des sources : les sources en panne de tous les profils, et depuis quand.

### English

**Dashboard**
- Search across the articles of every section and “Read later” (`/` key).
- “Read later”: keep an article in one click; the list follows your profile on all your devices.
- Filters: words hidden or highlighted in every feed, highlighting per section.
- Display mode: full screen for a wall screen or TV, with the time and page rotation.
- Welcome for a new profile: a few questions (city, topics, leagues, teams) set up its dashboard.

**Sections and sources**
- Feed catalogue: 23 categories and over 150 verified feeds, also offered as ready-made sections.
- YouTube: latest videos from your channels as thumbnails, played inside Lookout; add by address or @name, import from Google Takeout, or sync with a Google account.
- Releases: new series seasons (TVmaze) and movies in theatres or upcoming (TMDB).
- Daily summary: the essentials of your feeds in a few points, by Claude (Anthropic key).
- New “Thumbnails” layout for feeds.

**Notifications** (iPhone, iPad, Mac, PC)
- Weather alerts, start and final score of your teams' games, new articles from the sections you choose.
- Tapping an article notification opens it. Requires HTTPS; on iPhone, Lookout must be added to the Home Screen.

**Settings**
- Side navigation in four groups, one pane per topic, search within settings; on a phone, one pane at a time.
- Create a page straight from a section's page choice.

**Administration**
- Shared keys: TMDB, Anthropic and Google sign-in join TomTom and API-Sports.
- The shared Anthropic key is reserved for chosen profiles, with a model ceiling and per-profile spending.
- Source status: the failing sources of every profile, and since when.

## 2026.11.2

Lookout devient multiutilisateur. / Lookout becomes multi-user.

### Français

**Comptes et profils**
- Chaque personne a son profil : ses sections, ses sources et ses préférences. Le compte administrateur se crée à la première ouverture ; seuls les administrateurs créent ensuite des profils, à partir des réglages de départ ou en copie d'un autre.
- Une fois connecté sur un appareil, on le reste, malgré les redémarrages et les mises à jour.
- Le mot de passe donné par un administrateur (nouveau profil ou réinitialisation) est provisoire : la personne choisit le sien à sa connexion suivante.
- Mise à jour depuis 2026.11.1 : le premier compte créé hérite des réglages existants, clés comprises. Les anciens fichiers sont conservés dans `data/avant-les-comptes/`.

**Administration**
- Liste des profils, avec qui est en ligne et depuis quels appareils ; déconnexion des appareils d'un profil.
- Consultation en lecture seule du tableau de bord d'un autre profil.
- Envoi d'une copie d'une section à un ou plusieurs profils.
- Clés d'API partagées (TomTom, API-Sports) pour les profils qui n'ont pas la leur ; elles ne sont jamais réaffichées.
- Sauvegarde complète de l'installation (comptes, profils, clés) et restauration, y compris sur une installation neuve.

### English

**Accounts and profiles**
- Each person has a profile: their own sections, sources and preferences. The administrator account is created the first time the app is opened; after that only administrators create profiles, from the default settings or as a copy of another.
- Once signed in on a device you stay signed in, across restarts and updates.
- A password set by an administrator (new profile or reset) is temporary: the person chooses their own at their next sign-in.
- Updating from 2026.11.1: the first account created inherits the existing settings, keys included. The old files are kept in `data/avant-les-comptes/`.

**Administration**
- Profile list showing who is online and from which devices; sign a profile's devices out.
- Read-only view of another profile's dashboard.
- Send a copy of a section to one or more profiles.
- Shared API keys (TomTom, API-Sports) for profiles that have none of their own; they are never displayed again.
- Full backup of the installation (accounts, profiles, keys) and restore, including on a fresh installation.

## 2026.11.1

Première version officielle. / First official release.

### Français

**Tableau de bord**
- Sections configurables : fils RSS, météo, trajets, pointages sportifs, API JSON.
- Plusieurs pages (onglets), cartes sur 1, 2 ou 3 colonnes ou en pleine largeur.
- Disposition par glisser-déposer, à la souris comme au doigt : chaque carte garde la colonne où elle est déposée. Annulation et réorganisation automatique.
- Pastille « Nouveau » sur les articles parus depuis la dernière visite.
- Thèmes clair et sombre, couleur d'accent, densité, interface en français et en anglais.

**Sources**
- Météo : Open-Meteo, avec les alertes d'Environnement Canada.
- Trajets : OSRM, TomTom (circulation en direct) ou capteur Home Assistant.
- Pointages : ESPN, HockeyTech et API-Sports ; choix des équipes par ligue, classement, mise à jour chaque minute pendant un match.
- Chaque source est interrogée au plus une fois par intervalle, réglable par section ; une icône met une section à jour sur demande.

**Fiabilité et sécurité**
- Les clés et jetons ne sont jamais renvoyés au navigateur ni inclus dans les exports.
- Cache DNS, nouvelles tentatives sur les pannes passagères, requêtes sortantes limitées.
- La page se recharge seule après une mise à jour ; les fichiers sont servis à une adresse versionnée, compatible avec les proxys qui mettent les fichiers en cache.
- Chaque image est testée avant publication (installation neuve, installation renforcée, dossier de données inaccessible).

### English

**Dashboard**
- Configurable sections: RSS feeds, weather, commute, sports scores, JSON API.
- Several pages (tabs); cards 1, 2 or 3 columns wide, or full width.
- Drag-and-drop layout with mouse or touch: each card keeps the column it is dropped in. Undo and auto-arrange.
- "New" badge on articles published since your last visit.
- Light and dark themes, accent colour, density, French and English interface.

**Sources**
- Weather: Open-Meteo, with Environment Canada alerts.
- Commute: OSRM, TomTom (live traffic) or a Home Assistant sensor.
- Scores: ESPN, HockeyTech and API-Sports; pick teams per league, standings, refreshed every minute during a game.
- Each source is queried at most once per interval, adjustable per section; an icon updates one section on demand.

**Reliability and security**
- Keys and tokens are never sent back to the browser or included in exports.
- DNS cache, retries on transient failures, capped outbound requests.
- The page reloads itself after an update; files are served from a versioned address, safe behind proxies that cache static files.
- Every image is tested before publishing (fresh install, hardened install, unwritable data folder).
