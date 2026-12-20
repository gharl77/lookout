# User guide

*[Français](../fr/guide.md) · [Back to contents](../README.md)*

This guide covers everything you can do in Lookout once signed in. For installation, accounts and backups, see
the [administration guide](administration.md); for external services and their keys, see
[Sources and keys](sources.md).

## Contents

- [First sign-in](#first-sign-in)
- [The dashboard](#the-dashboard)
- [Arranging cards](#arranging-cards)
- [Section types](#section-types)
- [Reading articles](#reading-articles)
- [Search](#search)
- [Read later](#read-later)
- [Podcast](#podcast)
- [Reading history](#reading-history)
- [Automatic rules](#automatic-rules)
- [Email summary](#email-summary)
- [Notifications](#notifications)
- [Yearbook](#yearbook)
- [iPhone widget](#iphone-widget)
- [Assistant (MCP)](#assistant-mcp)
- [Display mode](#display-mode)
- [Settings](#settings)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Offline](#offline)
- [On iPhone and iPad](#on-iphone-and-ipad)

## First sign-in

An administrator creates your profile and gives you a name and a **temporary** password. The first time you
sign in, Lookout asks you to choose your own password: the administrator does not know it.

![Choosing your password at first sign-in](../images/en/mot-de-passe-provisoire.jpg)

If your profile is brand new, a few questions then set up your dashboard:

![Welcome questions: first name and city](../images/en/accueil-1.jpg)

1. your first name and the city for your weather;
2. the topics you care about (each becomes a feed section);
3. the sports leagues you follow;
4. your teams in those leagues.

![Welcome questions: choosing topics](../images/en/accueil-2.jpg)

You can skip these questions at any point. Everything they set can be changed later in the settings.

Once signed in on a device you stay signed in, across server restarts and updates, until you sign that device out or
your password changes. A device you have not used for six months is signed out on its own.

*Settings → My account* shows your signed-in devices: sign one out (lost phone, borrowed computer), or all the others at
once. Forgotten password: an administrator can give you a new one.

**Passkey.** *Settings → My account → Add a passkey* lets you sign in from then on with Face ID, Touch ID or the device
passcode, without a password. The password stays valid. Lookout must be opened through an HTTPS address, and a passkey only
works at the address where it was created. The server only keeps the public half. A new password given by an administrator
removes the profile's passkeys.

![The My account pane](../images/en/reglages-compte.jpg)

## The dashboard

![The dashboard](../images/en/tableau-de-bord.jpg)

- **Top left**: the logo, then the time of the last update and of the next one.
- **Top right**, in order: *Read later* (shown once an article is saved), *Mark all as read*, *See all*, *Search*, *Refresh*,
  *Arrange*, *Settings*, and your account badge. On a phone, the bar only keeps the essentials: the rest is in the badge's menu.
- **Greeting**: the date, a greeting with your first name, and a *glance*.
- **Glance**: chips that say what matters right now, taken from all your pages: the weather, the first commute of the page shown, the
  next event (or when to leave), the game of a team you follow, a peak demand event, a power outage, a service that is down, what is due
  today. A click leads to the card. *Settings → General* chooses which ones.
- **Page tabs**, when there is more than one page. On a phone they stay at the bottom of the screen, under your thumb, and a sideways
  swipe goes from one page to the next (*Settings → Appearance → On a phone* to put them back at the top or stop the swipe).
- **Cards**: one per section.

Relative times (“5 min ago”), arrival times and “Today” move forward on their own, between two updates. The number of new
articles is shown in the tab title. Added to the Home Screen or the Dock, the Lookout icon shows the number of notifications received
since it was last opened (*Settings → Notifications*).

When it opens, Lookout shows at once what the device kept from last time, then updates it.

Each card has two buttons in its header: the circular arrow updates that section only, and `⋯` opens its menu:

| Menu entry | Effect |
|---|---|
| Collapse, Expand | Keeps only the card's header, on this device |
| Update now | Requests the section's data again (at most once a minute) |
| See all | For article sections: all their articles, in a window |
| Mark all as read | For article sections |
| Width | 1, 2 or 3 columns, or full width |
| Configure… | Opens that section's settings |
| Move to page | When there are several pages |
| Send to a profile… | Administrators only: drops a copy into another profile |
| Hide | Removes the card without deleting the section |

![A card's menu](../images/en/menu-carte.jpg)

The account badge leads to *Notifications* (a red dot marks new ones), *History*, *My account*, *Display mode*, *Profiles*
(administrators) and sign-out.

## Arranging cards

- **With a mouse**: drag a card by its header, at any time. A line shows where it will land.
- **By touch**: tap *Arrange* first, then drag.
- Each card keeps the column you drop it in: the others do not move.
- After a move, a hide or a width change, a banner offers to **undo** for a few seconds.

![Arrange mode](../images/en/organiser.jpg)

### Arrange mode

The *Arrange* button in the top bar opens everything needed to build the dashboard without going through
Settings.

**Adding a section**

- A palette shows the section types, YouTube, *Site or topic…* (see [Following a site or a
  topic](#following-a-site-or-a-topic)), and under *Feeds by category* the 24 ready-made feed categories.
- **A click** adds the section to the page on screen.
- **With a mouse**, drag the tile onto the page instead: a line shows where the card will land.
- A banner then offers *Configure…* and *Undo*. The gear on the card also opens its settings.

**Creating and managing pages**

- Page tabs are always visible in this mode, even with a single page.
- *+ Page* creates an empty page, which you name right away, or a **ready-made page**: Morning, News, Sports,
  Home, Server, Movies and series, Tech, Culture, Videos.
- **Double-click** a tab to rename it; **drag it** to reorder the pages.
- The `⋯` button next to the active tab offers *Rename*, *Move left or right* and *Delete page*. The sections
  of a deleted page move to another page.

**Moving a card to another page**

- Drag the card by its header and **drop it on the tab** of the page you want.
- Dropped on *+ Page*, it goes to a new page.
- The card menu offers the same under *Move to page*.

*Auto-arrange* puts the cards of the page back into the least-filled columns. Every action can be undone from
the bottom banner for a few seconds.

The number of columns follows the screen width, or can be fixed in *Settings → Appearance*. On a narrow screen
everything moves to a single column.

### Cards at the right time

Every section has a *When to show it* setting:

- **Always**;
- **When it has something to say**: an alert or rain on its way (weather), an incident or a delay (commute), a game of your teams today
  (scores), an event by tomorrow (calendar), an outage (Hydro-Québec, services), a leak or an open door (Home Assistant), an unread
  message, something to do, a metric past a threshold…;
- **At certain hours**, on the days you choose: commutes on weekday mornings, for instance.

A line at the bottom of the page (“2 waiting cards”) lets you see them anyway. In *Arrange* mode everything is shown, with each card's
condition. A card you are using does not vanish under your fingers.

## Section types

*Add a section* offers twenty-four types, plus three shortcuts: *YouTube*, *Follow a site or a topic…* and *Feeds by category…*.

Wherever an address is expected, `https://` can be left out. Searches and keywords ignore accents and the shape of
apostrophes: “quebec” finds “Québec”.

### RSS feeds

Articles from one or more RSS, Atom or JSON Feed feeds.

- **Sources**: paste a site address, Lookout finds its feed; or pick from *Suggestions* (24 categories, over 170 verified
  feeds, including Noovo Info, Le Soleil, Le Journal de Québec, CTV News, the Gazette, the Toronto Star and the National Post
  under *Actualités*). The order of sources is used to alternate articles. A feed that gives its times in the wrong time zone
  (a few hours ahead) is put right, and an article dated more than two days ahead loses its date.
- **Layout**: *List*, *Top stories* (first article large), *Thumbnails* or *Headlines only*.
- **Order**: newest first; alternating between sources, so a very active feed does not take over; or *most covered first*, the stories
  the most outlets on the page are covering.
- **Display**: images, summary, source name, publication time.
- **Filters**: maximum age, required words, excluded words, highlighted words. Words are separated by commas
  and searched in the title and summary, ignoring accents. A word of three letters or fewer must match a whole word (“AI” does
  not find “air”); a longer one matches from the start of a word (“elect” finds “elected” and “election”). In quotes, the
  exact word.
- **Notifications**: *Notify about new articles* (see [Notifications](#notifications)).
- **Import OPML…**: brings the feeds of another reader into this section. To turn them into several sections, one per folder,
  use *Settings → My data* instead.

![Settings of a feed section](../images/en/reglages-fils.jpg)

*Feeds by category…* creates a ready-made section for a topic in one step (Movies, Series and TV, Culture,
Science, Video games and so on), with three sources in the interface language.

### Biggest stories

The stories the most outlets are covering, across all your feed sections. Headlines are grouped by event; a story counts by how many
outlets pick it up, and fades with time. Everything happens on your server, with no artificial intelligence and no service.

![The Biggest stories card](../images/en/l-essentiel.jpg)

- Each story says how many outlets cover it, and names a few: a click on a name opens its article.
- **Full coverage**: the number of outlets (or *Full coverage*, in the story's `⋯` menu) shows every article about it, grouped by
  outlet, each with the time of its first article. *Read them all here* opens them in the reader, from one outlet to the next. With
  an Anthropic key, *Compare the outlets* reads one article per outlet in full (eight at most) and asks Claude what they all report,
  what each one adds and where they differ. The answer says how many articles could be read in full, and is to be checked against
  the articles. Each comparison is billed by use, a few cents at most; it is not redone as long as the articles stay the same.
- **Listen to the stories** (the card's `⋯` menu): the device's voice reads the stories one after another — the headline, what the
  feed says about it and how many outlets cover it — in a bar at the bottom of the page: previous, pause, next, stop. The story being
  read is marked on the card. Everything happens in the browser. A feed card can be listened to the same way.
- **Period**: 6 to 48 hours. **Outlets needed**: two to six. Two feeds from the same outlet count as one.
- **Feeds considered**: all, except those you untick. Each section's filters also apply; videos and podcasts are left out.
- **Notification**, if you like: when three outlets or more cover the same story.
- Reading a story here marks it as read in every feed it comes from.

### Following a site or a topic

![Several feeds found at one address](../images/en/site-ou-sujet.jpg)

*Follow a site or a topic…* creates a section from what you type:

| What you give | What Lookout follows |
|---|---|
| A site address (`theverge.com`) | Its feed, or its feeds if it has several: tick the ones you want |
| A feed address | That feed (RSS, Atom or JSON Feed) |
| A site without a feed that lists its articles for Google News (`tvasports.ca`) | That list, read like a feed |
| A page without a feed (a site's section that publishes none) | Its article links, if you choose *Follow its links* |
| A Mastodon or Bluesky account, a subreddit | Its posts |
| A GitHub repository | Its releases |
| A YouTube channel, video or playlist | The videos of the channel or playlist |
| A podcast (address of its site, its feed or Apple Podcasts) | Its episodes |
| The name of a podcast (“Front Burner”, “podcast science”) | The podcast, found in Apple's directory |
| A few words (“Montreal Canadiens”) | The week's news on that topic, through Google News and Bing News |

Many news sites without a feed still publish a list of their recent articles for Google News (a “sitemap”, often announced in their
`robots.txt`). Lookout looks for it when a site has no feed: it gives each article's real title and publication time. A page
without a feed is read again at the section's interval, like a feed: each of its links to an article becomes one, dated from
when Lookout saw it appear. Neither gives pictures or summaries: Lookout takes those of the article's page, a few
articles at a time, and they show on the next read.

Some sites serve their feed hours late (TVA Nouvelles): when their Google News list has clearly newer articles, Lookout offers it
too, named “(live)”. Tick both: the same article given by two sources of a section becomes one, which shows on time thanks to the
list and gets its summary from the feed. In *Suggestions*, TVA Nouvelles brings its live list
along by itself. The same field adds a source to a feed section. Comment feeds and empty feeds are only offered for want of anything better, and a
name that looks like an address (“Node.js”) gives the news on that topic. Some sites have no feed, or refuse to be read by a
server; Reddit often limits requests. Lookout says so, and the feed can be added anyway: it will be read as soon as the site
allows it. A site that stops answering keeps its last articles in the card for a day.

Google News does not give the articles' addresses, only a redirect: Lookout finds them again by their title when it can, and *Read
here* then works as it does elsewhere.

### Podcasts

An episode plays inside Lookout: the ▶ button on the article opens a player at the bottom of the page, which keeps going from
one tab to the next. It skips back 15 seconds and forward 30, changes speed, and picks up where you left off on that device.
Headphones, the lock screen and media keys control it too. A podcast is a feed source like any other: the *Podcasts* category
suggests some, and the name or address of any other one works.

### YouTube

The latest videos from your channels, as thumbnails. No key is needed.

![A YouTube section](../images/en/youtube.jpg)

- **Add a channel**: paste its address (`youtube.com/@name`), its `@name`, or the link of one of its videos. A public playlist
  works too.
- **Import my subscriptions…**: brings in all your channels at once from a Google Takeout file. The `i` button
  lists the steps.
- **Google account**: if the administrator has set it up, *Link my Google account* keeps the list in step with
  your subscriptions, once a day. Lookout only asks to read your subscriptions. In this mode, channels added by
  hand that are not among your subscriptions are removed at each sync.
- **Play videos inside Lookout**: a click opens the video over the dashboard. `Cmd`-click or `Ctrl`-click opens
  it on youtube.com.
- **Hide Shorts and live streams**.

### Wikipedia today

What Wikipedia features on its main page, in the language you choose (French, English, Spanish, German, Italian or Portuguese): the
picture of the day, today's featured article, events on this date and, if you like, yesterday's most-read articles and what is in
the news. A click opens the page on Wikipedia.

- The card is renewed every day shortly after midnight, server time. Each part can be turned on or off; *Rows per heading* sets how
  many events or articles each one shows.
- The featured article only exists in English and German. The most read are yesterday's, as they are, unsorted.
- The text and pictures stay on Wikipedia and Wikimedia Commons, under their licenses; no key is needed.

### Weather

![A weather section](../images/en/meteo.jpg)

Current conditions, hourly and daily forecast for a place, from Open-Meteo. If it does not answer, MET Norway's forecast takes
over; the card says so. In Canada, forecast temperatures are the average of its model and the Canadian one: together, they are wrong
less often.

- **Measured conditions** (in Canada): the temperature is the one measured by the closest Environment Canada station, with the time of
  the reading and the difference from yesterday at the same time. Without a recent reading within 45 km, it is the model's.
- **Other places**: up to six, one line each in the same card. A tap shows their forecast.
- **Forecast text** (in Canada): Environment Canada's written forecast, and seasonal normals.
- **Place**: a city, a village, a postal code or coordinates (`46.81, -71.21`). “Ste-Adèle” and “Sainte-Adèle” find the same
  town.
- **Alerts**: in Canada, Environment Canada alerts are shown at the top of the card, with their colour (yellow, orange, red),
  their impact and the confidence of the forecast. If their service is slow or does not answer, the forecast does not wait for
  it and the last known alerts stay on screen until they end.
- **Details**: feels like, wind and gusts, humidity, sun, UV index, air quality.
- **Amounts**: expected snow and rain, per day and over the next 24 hours; both, on a day that mixes them.
- **Temperature curve**, in the hourly strip.
- **Next two hours**: when rain or snow is falling or on its way, a small chart says when and how much, by quarter hour. *Rain or
  snow is coming* also sends a notification, ten to fifty minutes ahead.
- **Radar** (in Canada): the last hour of precipitation around the place, animated, on a map. It comes from Environment
  Canada, the map from Natural Resources Canada.
- **Options**: measured conditions, difference from yesterday, alerts, details, air quality, amounts, next two hours, radar, forecast
  text, curve, number of hours and days; also notify the alerts of the other places.

### Commute

Travel time for one or more routes (origin, destination, travel mode).

| Service | Live traffic | Key |
|---|---|---|
| OSRM | No | None |
| TomTom | Yes | Free key |
| Home Assistant | Depends on your sensor (Waze, Google Maps) | Your Home Assistant address and token |

**Road conditions** (in Québec): what Québec 511 reports along the route — a snowy or icy road, a closure, a major obstruction from
roadworks. What merely crosses the route is left out.

**Alert.** With TomTom or Home Assistant, *Tell me about an unusually long commute* watches your routes on the days and at the
hours you choose, and sends a notification when one takes at least 5 to 30 minutes longer than usual; at most one per route
and per day. TomTom knows the usual time for that day and hour; with Home Assistant, Lookout learns it within a few days.

### Public transit

The next departures at the stops you choose: for each line and each direction, the next three departures, in minutes. Hovering
over a departure shows its time.

![The Public transit card](../images/en/transport.jpg)

- **Agency**: STM (Montréal), exo (commuter trains), STL (Laval), RTL (Longueuil), RTC (Quebec City), OC Transpo (Ottawa), TTC
  (Toronto), TransLink (Vancouver), or *Other agency*: the address of its GTFS schedule (a `.zip` archive, often in its open data)
  and, if it publishes one, of its real-time feed (GTFS-realtime).
- **Schedule**: Lookout downloads the schedule the agency publishes, checks it again every day and works out the next departures
  itself, with no service in between. The first time, preparing it can take a minute or two: the card says so. If the agency lets
  its schedule end without publishing a new one, the card says that too.
- **Real time**: when the agency publishes its predictions, they correct the schedule. A departure in green is given in real time
  (delay or early running included); a struck-through departure is cancelled. STM, OC Transpo and TransLink ask for a free key (see
  [Sources and keys](sources.md#public-transit)); without a key, the card shows the scheduled times. With real time, it updates every
  minute.
- **Stops**: *Choose stops…* searches by name, by street or by the number shown at the stop; eight stops at most. A bus stop often
  serves a single direction: choose the one on the side of the street where you get on. A metro station gathers all its platforms.
  *Lines to keep* (“24, 51”) shows only those; each stop can have the name of your choice.
- **Look ahead**: from 30 minutes to 3 hours. *Lines per stop* sets how many lines each stop shows.

### Gas prices

Pump prices around a place, as Québec stations report them to the Régie de l'énergie. No key is needed.

- **Place** and **radius** (2 to 50 km), **fuel** (regular, premium, diesel), **order** (cheapest or closest first).
- The average within the radius, and how it compares with the day before.
- **Notification**, if you like: when a price drops under the threshold you give.
- The list for the whole province is downloaded and sorted on your server: the Régie does not receive your address.

### Sports scores

Results, live and upcoming games, standings.

- **Leagues**: ESPN (NHL, NFL, NBA, MLB, MLS and others, or any league by its path), HockeyTech (QMJHL,
  PWHL, OHL, WHL, AHL), cfl.ca (CFL), API-Sports (with a key).
- **Teams**: for each league, *All teams* or only the ones you follow.
- **TV channel**: Canadian or American, under each game. The NHL's come from the league; for the others, they are those the source gives.
- **Scorers** (NHL): who scored, under your teams' games.
- **Goals**: a notification for each goal by your teams, or in their games (*Settings → Notifications*).
- Live games come first. A game that started the day before stays on screen until it ends, even after midnight, and the
  evening's results until 6 a.m.
- During a game of a team you follow, the section updates every minute. Yesterday's results, tomorrow's games and the
  standings are requested less often, except with *Update now*.

### JSON API

A list taken from any API that returns JSON. You give the address, any headers and the path of the fields
(list, title, subtitle, link, date, image). See [Sources and keys](sources.md#json-api).

### Calendar

![The details of an event](../images/en/rendez-vous.jpg)

The upcoming events of one or more calendars, grouped by day.

- **By its address**: paste a calendar's iCal address (Google Calendar, iCloud, Outlook, or any `.ics` file). The `i` button says where
  to find it. It gives access to the whole calendar: it is kept on the server and no longer shown once saved.
- **CalDAV account** (iCloud, Nextcloud, Stalwart, Fastmail, Radicale, Synology…): the server, your name and an *app password* or a
  token (see [Sources and keys](sources.md#caldav-calendars)). Calendars stay private, with their name and colour; take them all or
  choose among them. The password stays on the server and is only ever sent to the one that accepted it.
- **Home Assistant**: its calendars, through the connection of one of your Home Assistant sections.
- **Add** an event with the card's button: with a CalDAV account (where you may write) or a local Home Assistant calendar. Type “Dentist
  Tuesday 2 pm”: the date and time are understood. A banner lets you take it back. Lookout never changes a calendar otherwise, and the
  option can be turned off.
- **Month**: the month view, in a window, or in the card if you choose so.
- **My teams' games**: those of the teams chosen in your *Scores* sections, with the TV channel.
- **Leave at**: give your starting address, and the time to leave is shown for events that have a place, with a notification at that
  time. These addresses are then sent to OpenStreetMap and to the routing service (TomTom if you have its key, otherwise OSRM). Without
  a starting address, nothing is sent.
- **Weather at appointments**: for an event in the next three days that has a place, the forecast there at the time of the event ("12° ·
  70% chance of rain"). Off at first: the place of your events is then sent to Open-Meteo and OpenStreetMap to be located. A place that
  cannot be found, a virtual room or a web address gets no weather.
- **Details**: a click on an event shows its time, calendar, place (on a map), description and links.
- **Join**: an online meeting (Meet, Zoom, Teams, Webex, FaceTime, Jitsi…) is one button away, from ten minutes before it starts until
  it ends.
- **Reminders**: a notification 5 to 60 minutes before each event, except all-day ones.
- **Display**: period (today up to 30 days), location, today's events that have already ended.
- Recurring events (including “the second Monday of October” or “the last working day of the month”), exceptions,
  added dates, all-day events and Outlook time zones are handled.
- *Update now* asks the calendar service again.

### Home Assistant

![Standings, Home Assistant and calendar](../images/en/maison.jpg)

The state of the entities you choose: temperatures, doors, lights, vacuum, power use…

- **Connection**: the Home Assistant address and a **long-lived access token** (in Home Assistant: your
  profile → *Security* → *Long-lived access tokens*). The token stays on the Lookout server and is no longer
  shown once saved. It is only ever sent to the server that accepted it: if you change the address, enter it again.
- **Entities**: *Choose entities…* searches those of Home Assistant; Lookout only reads the ones you tick, in
  the order you give them. Each can have a display name.
- **Live**: states update every 30 seconds while the page is on screen.
- **Curve**: the last 24 hours, for sensors that give a value with a unit.
- **Cameras**: their picture shows in the card, and larger with a click. It goes through the Lookout server.
- **Controls**: a switch for lights (with their brightness), plugs, fans (with their speed) and helper toggles; the target and
  mode of thermostats; open, stop and close for covers; start, pause and return to base for a vacuum; play, pause and volume
  for a media player; values and choices; a button for scenes, scripts and automations. The option can be turned off; locks
  and alarms can never be operated from Lookout.
- **To-do lists** (`todo.…`): their items, to tick, add and remove in the card if the list allows it.
- **Warnings**: a leak, smoke, carbon monoxide, tampering or danger reported by a detector shows in red.
- The Lookout server must be able to reach Home Assistant (same network, or a public address).

### Standings and statistics

The full standings of your leagues and their leaders, in a card with tabs.

- **Leagues**: the same as for scores, from ESPN (NHL, NFL, NBA, MLB, MLS, European soccer), HockeyTech
  (QMJHL, PWHL, OHL, WHL, AHL) and cfl.ca (CFL, without leaders). With several leagues, the card offers one tab per league.
- **My teams**: pick them for each league, with the *All teams* button to the right of its name; they are
  highlighted in the standings and among the leaders. If you pick none, those of the same league in your
  *Scores* sections are used.
- **Standings**: by conference or by division (ESPN leagues that have them), with the record, points,
  differential, last ten games and streak. *Only the groups of my teams* shortens the card. On a narrow card,
  secondary columns are hidden.
- **Playoff race**: in the conference standings, a line marks the playoff cut, and a note gives your teams'
  gap in points (hockey and soccer). It follows the source's ranking, without every tie-breaker.
- **My teams**: a tab with, for each followed team (six at most per league), its next 5 or 10 games, its last
  five results and its best players.
- **Leaders**: the best players per category (points, goals, assists and goalies in hockey; yards and
  touchdowns in football; points, rebounds and assists in basketball; average, home runs and pitchers in
  baseball). The number per category is adjustable from 1 to 10. Not offered for soccer.
- API-Sports leagues are not offered here.

### Stocks and currencies

Quotes for stocks, indexes and currency pairs, with the change for the day and a curve: the session's, or the last month's.

- *Search for a stock…* finds a symbol by company name; *Suggestions* offers the main indexes and common
  currencies.
- Symbols are those of Yahoo Finance: `SHOP.TO` (Toronto Stock Exchange), `USDCAD=X` (currencies), `^GSPTSE`
  (index).
- Quotes are often delayed by about fifteen minutes and are given for information only.

### Hydro-Québec

Power outages around a place, planned interruptions and peak demand events, from Hydro-Québec's open data. No key is needed.

- **Place**: a full address, a city or a postal code, and a radius of one to fifty kilometres. With a full address, Lookout also tells
  you whether it is in the affected area (approximate). The address is looked up once in OpenStreetMap, then stays on your server:
  Hydro-Québec receives none of it.
- **Outages**: number of customers, cause, start, expected return, and where the crew is at.
- **Planned interruptions**: date and hours, and the alternate date.
- **Peak demand events**: those of the offer you are enrolled in (winter credit, Rate Flex D…), from December to March. The official
  notice sent by Hydro-Québec always takes precedence.
- **Notifications**, as you choose: an outage near you and power restored, a new planned interruption, a peak demand event announced.

### Releases

Season premieres of series (TVmaze, no key) and movies in theatres or upcoming (TMDB, free key), for a country
and a period.

**Followed series.** The `+` button on a poster, or *Follow a series…* in the settings, puts its next episodes at the top of the card:
season, episode, title, day and channel. *Announce their episodes* sends a notification that day.

### Media

What is coming to your home, from your own services:

![A Server page: metrics and media](../images/en/serveur.jpg)

| Service | What it gives |
|---|---|
| Sonarr, Radarr | Upcoming episodes and movies, and whether they are already there; what is downloading |
| Bookshelf (Readarr) | Upcoming books; what is downloading |
| Emby, Jellyfin | The latest additions |
| Seerr (Overseerr, Jellyseerr) | Requests, those to approve first |

For each: its address, its API key and, if different, the address to open on click. Lookout's server queries them, read-only; an address
on your local network is fine. Posters go through it, and the key is only used at the address that accepted it.

**Downloads.** What Sonarr, Radarr and Bookshelf are downloading, with its progress and expected finish time; a whole season fits on one
line, and what is stuck (blocked import, unreachable client) comes first, in red. The part only appears when something is in progress; it
can be turned off in the section's settings. While something is downloading, the card refreshes every two minutes.

### Memories

Your photos taken on this day in past years, with Immich. The photo changes by itself, or by hand; a click shows it full size. The API key
needs the `memory.read`, `asset.read` and `asset.view` permissions. Photos go through Lookout's server, are kept nowhere, and nobody but
you sees them here, not even an administrator.

### Metrics

Numbers, gauges and curves:

| Source | Metrics |
|---|---|
| Prometheus | Any PromQL query; ready-made ones for *node_exporter* (Linux), *windows_exporter* and *cAdvisor* |
| Pi-hole (5 or 6) | Queries, share blocked, devices, domains |
| Portainer | Running, stopped and unhealthy containers, or the state of a given one |
| MySpeed | Download, upload and latency of the latest speed test, with the day's curve |
| JSON API | A value, by its path (`data.temperature`) |

**Several machines.** When a Prometheus server watches several, Lookout finds them and asks which one first: each metric added then bears
its name (*CPU — NAS*). *All of them, one line per machine* gives a single tile, one line per machine, named as in Prometheus; its
thresholds judge the worst one. What a machine does not provide (no temperature sensor) is greyed out, and what Prometheus does not have
(the *cAdvisor* ready-made metrics, without container metrics) is not offered.

**Disks.** *Disk* gives the machine's fullest disk, and says which one: on a NAS, the data volume (`/volume1`) is what matters, not the
small system partition. *Disks* gives one line per disk. Memory-backed disks, system images and Docker mounts are left out, and a disk
mounted in several places (a NAS's shares) makes a single line.

**UPS.** Go through Home Assistant: its NUT integration gives the battery charge and runtime, which a Home Assistant card shows like any
other sensor.

- **Display**: a number, a gauge, or a curve of the last 24 hours. A query that returns several series shows them all, with a bar each.
- **Unit**: free; `bytes`, `bytes/s`, `bits/s` and `duration` are scaled (3.2 GB, 12 d 4 h).
- **Thresholds**: *warning* and *alert*, above or below. A notification, if you like, on the second reading in a row, and another when it
  is back to normal.
- Lookout's server must be able to reach these addresses. A self-signed certificate is accepted service by service.

### Web search

A box to search the web: `Enter` opens the chosen engine in a new tab. A word starting with “!” searches elsewhere: “!yt cats” on
YouTube, “!w Quebec” in Wikipedia, “!gm” in Google Maps, “!gt” in Google Translate… A shortcut Lookout does not know goes to
DuckDuckGo, which knows thousands of them (“!imdb”, “!amazon”).

- **Engine**: *Settings → General → Web search*: DuckDuckGo, Google, Bing, Brave Search, Startpage, Ecosia, Qwant, Kagi, or the
  address of your SearXNG or Whoogle instance.
- **Your shortcuts**: in the same place, a word (“imdb”), a name and an address where `%s` is replaced by the words searched. They
  come before Lookout's own.
- **In the search window**: *Also search the web from the search window* adds a row to the magnifying glass's results that searches
  the web for the same words, shortcuts included; no card is needed for that.
- On a computer, the box can take the cursor when the page opens. Nothing goes through Lookout's server: the browser opens the
  engine.

### Links and services

![Links and services, images, notes, Hydro-Québec and mail](../images/en/cartes.jpg)

Your favourite addresses, as tiles or as a list, and the status of your services.

- **Addresses**: a name, an address, and the site's icon or one of your choice.
- **Monitoring**: at the section's interval (5 minutes by default), the Lookout server visits each address. A dot says whether
  it answers, how fast, and since when it no longer does. To monitor something other than the page itself, give another
  address: a health page, or a port (`tcp://nas:22`).
- **Certificate**: unrecognized (common at home), it is not an outage; expired, or within ten days of it, it is reported. A
  short-lived certificate (six days) is only reported if its renewal is late.
- **Notify outages**: an outage is announced after two missed checks, and its end too. A certificate is announced when it is about
  to expire, three days before the end, then once expired.
- Two services on the same machine, at different paths (`nas/photos`, `nas/music`), each have their own icon. The icon of a
  service that is off is requested again a few minutes later.

### Watched pages

Be told when a web page changes: a price, availability, a notice, a list of listings. At the section's interval (30 minutes by
default), Lookout's server reads each page again and compares its text with the previous time; the card shows the lines that
appeared and disappeared, and how long the page has gone unchanged.

- **Page**: a name, its address and, if needed, the **part of the page** to watch, written as in CSS: a tag (`main`), an id
  (`#price`) or a class (`.listings`). It keeps a time or an ad that changes on every visit from passing for a change.
- **Only if these words appear** (“in stock, available”): a change that does not make them appear is noted without being reported.
- **Tell me when it changes**: a notification, if you allowed them (see [Notifications](#notifications)).
- To follow the new articles of a page without a feed, add its address to a feed section instead (see
  [Following a site or a topic](#following-a-site-or-a-topic)).

### Images and cameras

One or more images that update on their own: webcam, camera, map, chart. Give the address of the image (JPEG, PNG or WebP);
*Suggestions* offers a few.

- **Update**: every ten seconds to every hour, only while the page is on screen. A click shows the image larger, or opens the
  page you give.
- **Fetched by the Lookout server**: for a camera on the local network, an address without HTTPS, or one that contains a
  password (`http://name:password@…`). The address then stays on the server and is no longer shown once saved.

### Notes and lists

A free note or a checklist (groceries, things to do). Everything is written in the card, saved on its own and follows you on
your devices, even [offline](#offline). An item's `⋯` menu edits it, moves it up or down, or removes it; it can also be dragged by its
handle (with the keyboard: `F2` to edit, `Alt` and the arrows to move). A web address becomes a link. **Due date**: the same menu gives an
item a date, a time, a repeat (every day, week, month…) and a reminder. A repeating item moves to its next date when you check it. Checked items can be removed in
one go. Switching from one form to the other keeps the content of both. A list holds five hundred items at most (the oldest checked items then make room), a note 20,000 characters; the
card says so when you get there.

### Unread mail

The number of unread messages in your mailboxes and the latest of them. A click opens your webmail, at the address you give.

- **Mailboxes**: IMAP (Gmail, iCloud, your provider…; not Outlook.com) or JMAP (Fastmail, Stalwart…). Use an *app password* or a
  token, never the account's main password. It stays on the server, is no longer shown once saved, and is only ever sent to
  the server that accepted it.
- Lookout only reads the headers of unread messages; it marks nothing as read and changes nothing. With JMAP, the beginning of
  the message can be shown too.
- Messages are never kept on the server's disk, and an administrator who looks at your dashboard does not see them (nor your
  notes). Sent to another profile, a mail section leaves without its password.

**Newsletters.** For a folder where your newsletters are filed (by a rule in your mail, for example “Newsletters”), turn on *Read
messages as articles*: the messages of the last thirty days, read or not, become articles that open in Lookout's reader, without
tracking pixels or unsubscribe lines; *Online version* opens the sender's, if there is one. The card then works like a feed card
(layout, filters, notifications), and its newsletters show up in search, though not in *Biggest stories*. Lookout changes nothing in
the mailbox: a message read here is read only in Lookout. Images come from the sender, who can see they were requested: turn off
*Images* to ask nothing of them. A newsletter has no address other than the reader: *Read later* does not keep it.

## Reading articles

- A click opens the article in a new tab and marks it as read.
- **Read here**: the book-shaped button on each article opens its text in a built-in reader, without leaving
  Lookout. To make it the click behaviour everywhere (cards, search, *Read later*, history): *Settings → Reading and filters →
  Open articles in Lookout*. Cmd-click or Ctrl-click still opens a new tab. In the reader, the arrows go to the previous or next
  article of the card.
- The reader keeps links, italics and bold, images with their captions, and the article's main picture. *Listen* has it read aloud by
  the device's voice; *Translate* and *Summarize* need an Anthropic key (see below).
- When the text can't be shown, the reader says why, shows what the feed gives of the article, and a button opens it on the site:
  a site that refuses automated readers, an article for subscribers only, removed (error 404) or a PDF document, a site that
  doesn't answer, or one that only displays its text with JavaScript. Québecor's newspapers (*Le Journal de Montréal*, *Le Journal
  de Québec*, *TVA Nouvelles*, *24 heures*) are the first case: their feeds give the title, picture and a summary, but their pages
  refuse any reader that isn't a browser, and Lookout doesn't pose as one. A site that refused two articles within an hour isn't
  asked again for an hour: the reader answers at once.
- An article that is a video says so, with its length and summary. If it is freely available and the browser can play it, it
  plays in the reader; otherwise, *Watch the video on the site*. An audio clip plays in the bottom bar, and a photo gallery shows
  its pictures. In cards, a ▶ and the length mark the articles the feed announces as videos.
- A very short text (a brief) still shows, with a note: it may be the whole article, or only what Lookout could read of it.
- Read articles are dimmed (adjustable). The read state is stored on the server: it follows you across devices,
  including those where Lookout is already open. An article received by two sections, on the same page or not, is
  read everywhere at once. It stays read for as long as it appears in a feed.
- **New article counter**: a numbered badge, on each page tab and next to the title of each article section,
  gives the number of **New** articles ("99+" beyond 99): those received since your previous visit to the page
  and not read yet. A section's number is the number of *New* labels in its card; a tab's number is the total for
  its page, displayed or not: what you will see when you open it. The badge disappears at zero. Pages that are not
  displayed are counted in the background, a moment after opening.
- The **New** badge marks articles received since your previous visit to the page, on this device. What counts is
  when Lookout received them, not their publication date: an article published just before you left but received
  afterwards is new to you. Each page has its own marker, which only moves forward if you left the page (for another
  page, another app, or by closing Lookout) for at least ten minutes. A page you have not opened therefore keeps its
  new articles, even if you came back to Lookout in the meantime.
- **New and unread first**: each card first shows the articles received since your last visit to the page, then the
  other unread ones; an article already read only comes back if there is room left. An article you just
  opened keeps its place until the next update. Turn it off under *Settings → Reading and filters*.
- **Mark all as read**: the ✓ button in a card's header marks all its unread articles, including
  those that do not fit in the card. The same button in the top bar (or the `M`
  key) does it for the whole page. A banner lets you undo. The button only appears while unread articles
  remain.
- **See all**: the link at the bottom of a card, the button in the top bar or the `T` key open every article of the section, or of the
  page, in a window: unread or all, by source, with a search. *Mark as read while scrolling* does so along the way.
- **Duplicates**: when several sections receive the same story (top stories, world, politics…), on one page or on
  different pages, only one shows it: the one whose title names the article's topic as read from its address
  (*lapresse.ca/sports/…* in *Sports*, *ledevoir.com/monde/…* in *World*; the most specific topic wins, *Politics*
  over *News*), or whose feed that carried it names the topic (*La Presse – Sports*, *TVA Sports*; an outlet's name, like
  *Radio-Canada*, does not count, nor do words like *News*); otherwise the first
  one in page order. A full section leaves the story to the next one. The other sections show their next article;
  under the article, *also in…* names them, with their page when it is another one. A story is recognized by its
  address or its title. Turn it off under *Settings → Reading and filters*.
- **Grouped topics**: when several sources on the page cover the same event, a single article is shown,
  followed by *also: La Presse, CBC*; clicking a name opens its article. When at least two outlets cover it,
  the number (*3 outlets*) opens **full coverage**, as in *Biggest stories*: every article by outlet, with its
  summary, to read here or on the site, and *Compare the outlets* if Claude is set up. Matching works on the words
  of headlines and the start of summaries, in French as well as English (*Sénat* and *Senate*, *incendie* and
  *fire*): it may miss a topic or bring together two neighbouring stories. The same headline republished
  word for word by two sites of one group (TVA Nouvelles and Le Journal de Montréal) counts as one outlet.
  Turn it off under *Settings → Reading and filters*.
- **Followed keywords** (*Settings → Reading and filters*): an article containing one is highlighted in all
  your sections, and can trigger a notification.
- Right-click an article (desktop): open, copy link, share, save for later, mark read or unread, **hide the source** in that
  section, **hide a word** in all your sections. A banner lets you undo. On a touch screen, with the *Headlines only* layout, the
  `⋯` button on each row opens the same menu.
- A middle click opens the article in a new tab and marks it as read.

![The Reading and filters pane](../images/en/reglages-lecture.jpg)

**With the keyboard.** `J` and `K` go from one article to the next; `O` opens it, `V` opens it in the reader, `S` saves it,
`U` marks it read or unread.

**Summarizing and translating an article.** In the built-in reader, *Summarize* asks Claude for three to five points about the
article; *Translate*, for its text in Lookout's language, if the article is in another. The buttons only appear if you have an
Anthropic key (under *Settings → Email summary*, or shared by an administrator). Each request is billed per use, a few cents at most;
the same article is neither summarized nor translated twice.

**Titles and summaries in your language.** *Settings → General → Translate titles and summaries* puts into Lookout's language those
of articles written in another, on cards, in *Biggest stories* and in notifications. Claude Haiku translates them, with the same
Anthropic key. The language is recognized at no cost: only articles in another language are sent to Claude, and each is paid for
once, around US$1 a month. A small icon marks a translated title and shows the original on hover. Search and keywords look in both.
An article shows in its own language first, then translated a few seconds later. The setting is off at first and applies to your
profile.

Chips choose the languages to translate: a language turned off (English, if you read it well) stays as it is. If translation does
not work (key missing or refused, limit reached), the setting says so and Lookout tries again a few minutes later; a title Claude
refuses to translate stays as it is, without holding up the others. *Translate the text when an article is opened* also has the
reader translate the text, like the *Translate* button, at a few cents per article. Muted words, automatic rules, notifications and
*Ask Lookout* understand the translated title as well as the original.

## Search

The magnifying glass, or the `/` key, searches the articles of **all** your sections, across every page, the
events of your calendars, *Read later* and the reading history. With several words, all must be present; accents do not
matter.

If you turn it on (*Settings → General → Web search*), a row at the top of the results also searches the web for the same words,
with your engine; a shortcut like “!yt” works there too (see [Web search](#web-search)).

![Search](../images/en/recherche.jpg)

### Ask Lookout

When you type at least two words and an Anthropic key is available (yours, or one shared by an administrator), an **Ask
Lookout: “…”** row appears at the top of the results. Click it to ask your question. A question ending in “?” can also be
asked with `Enter`; otherwise `Enter` searches the web, as before.

- **Where the answer comes from**: only your own articles: your feeds (all pages), the topics noted for the
  [weekly review](#weekly-review) and *Read later*. Lookout first picks the 60 articles closest to the question (by the
  words of the title and the lead); only those are sent to Anthropic. If no article touches the question, Lookout says so
  without calling Claude.
- **The answer**: 150 words at most, with numbered references [1], [2]… you can click, and the list of sources below. When
  the articles do not answer, Claude says so plainly, without guessing.
- **Limits**: one question at a time, 30 per hour per profile. Each question is a billed call; its cost counts in the Claude
  spending shown in *Settings → Email summary*.

## Read later

The bookmark on an article keeps it in a personal list. It appears on hover with a mouse and is always visible
on touch screens, next to the source. The list (a thousand articles at most) is stored on the server and shared across your
devices. Open it with the bookmark button in the top bar. When it is full, Lookout says so instead of dropping the oldest. The text of
saved articles is kept too, when their site allows it: they can then be read [offline](#offline), even if the site has removed them.

**Labels.** A saved article's `⋯` menu gives it labels; they filter the list.

**On an e-reader.** The list's *EPUB book* button puts the articles shown into a book (pick a label or search to narrow
the choice). A book takes twenty articles; beyond that there are several, up to five (a hundred articles). The book button of the reader makes a book of the open article. The book is downloaded, or emailed to your e-reader's
address, given in *Settings → General → E-reader* (for a Kindle, its “Send to Kindle” address, where Amazon must also approve Lookout's
sending address; the server must be able to [send emails](#email-summary)). The book keeps titles, subheadings, lists, quotes and links,
without images; an article with no text is left out.

**Saving a page from elsewhere.** A page from any site goes into the list, with its text when the site allows it (*Settings → Reading and
filters → Save a page from elsewhere*):

- paste its address in the list;
- **computer**: drag the *Save to Lookout* button to the bookmarks bar, then click it from any page;
- **iPhone and iPad**: the how-to makes a shortcut, which then appears in the *Share* menu. It uses a *share key*, which allows only one
  thing: adding a page to your list. Remove it if you lose the device;
- **Android**: Lookout, installed on the home screen, is among the share apps.

![The “Read later” list](../images/en/a-lire-plus-tard.jpg)

## Podcast

Your articles told like a show, by two hosts or one. The podcast has its own queue, separate from
[Read later](#read-later).

1. Add articles with the **headphones** button (*Add to podcast*) on an article or in the reader, or the `B` key. The
   *Podcast* button in the top bar shows how many articles are waiting (ten at most).
2. Open *Podcast* and click *Create the episode*: Claude writes the script, then Google's voices record it. Allow a
   minute or two; you can close the window meanwhile. Once the episode is ready, its articles leave the queue.

The script is lively, but it sticks to what the articles say and names their outlet. An article in French is told in
English when the interface is in English (and the other way round).

Each episode plays in the window, can be downloaded, and shows its **transcript**: clicking a line's time jumps playback
there. It also has **chapters**, one per article: the *Chapters* button lists them, and the next and previous track
keys (headphones, lock screen) move between them. Podcast apps show them too. The **speed** (1× to 2×) is kept from one
episode to the next, and playback **resumes** where you left off. A notification announces each ready episode
(*Settings → Notifications*, “Podcast episodes ready”).

**Settings → Podcast** holds the rest:

- **Voices**: the first and second voice (Google's, in American English; Canadian French when the interface is in
  French), each with a *Try* button that plays one sentence.
- **Format**: *Two-host conversation* or *Single host*; the length (5, 10 or 20 minutes); how long to keep episodes
  (a week, a month, three months or always, sixty at most).
- **Daily summary podcast**: on each day ticked in the [email summary](#email-summary), at its time, an episode tells
  the articles behind the day's points, with the summary's sections and your podcast preferences. It is made even when
  the email is off; when the email goes out too, the podcast reuses its content instead of paying for it twice. The show
  opens with today's weather, your appointments, your to-dos and any peak event, taken from your sections. Its title starts with “Daily summary:”.
- **In a podcast app**: *Create the feed address* copies the address of a private feed; add it to Apple Podcasts
  (*Library → ⋯ → Follow a Show by URL*), Overcast or another app. Each new episode shows up there and plays with the
  screen locked or in the car. This address is enough to listen to your episodes: keep it to yourself, or replace it
  with *New address*, which makes the old one useless. Your podcast app must be able to reach your Lookout server
  (through its public address or your network).

The [weekly review](#weekly-review) can also become an episode: the *Week in review podcast* group, under *Daily summary podcast*, with the same voices and format.

It needs an Anthropic key (your own, or the one an administrator shares) and the **Google Text-to-Speech** key an
administrator enters under *Settings → Shared keys*. Both are billed per use.

## Reading history

The articles you opened, newest first, with a search: account badge menu, or the `H` key. Those opened from the search or *Read
later* are included. The last thousand are kept, four months at most, on your server only; the list shows two hundred, then more
on demand. Remove an article, clear the list, or turn the history off under *Settings → Reading and filters*; articles stay marked
as read.

![The reading history](../images/en/historique.jpg)

## Automatic rules

*Settings → Reading and filters → Automatic rules.* When an article arriving in your feeds contains one of a rule's words, Lookout
does what the rule asks, even when no page is open:

- **Keep for later**: the article goes into *Read later*, with the chosen label, and its text is kept;
- **Mark as read**: the article is dimmed everywhere, as if you had read it;
- **Notify me**: a notification, of the *Followed keywords* kind. More than three articles at once make a single one.

Words are separated by commas and are searched like a section's filters (headline and summary, ignoring accents). A rule applies to
all your feeds or to a single section, newsletters included (a newsletter is never kept for later, though: it has no address). It
only takes articles received after it was created, each one once; thirty rules at most. To hide articles, use *Hide everywhere* or a
section's filters instead.

## Email summary

*Settings → Email summary.* A summary of your pages and sections, written by Claude and emailed every day. It
has no card: it takes no room on the dashboard.

![The Email summary pane](../images/en/reglages-resume.jpg)

- **Delivery**: the time (5:30 a.m. by default, server time), the days of the week and the address. If the time has already
  passed when you turn the summary on, the first one is sent on the next chosen day. *Send now* produces an up-to-date summary
  and sends it right away, on top of the scheduled delivery; one per minute at most. The email has an *Open Lookout* button.
- **One summary per page**: the email has a block for each ticked page, in the order of your tabs, with its
  own points then its new videos. Each point and each video carries its thumbnail; the Lookout logo is at the
  top. A story covered by two pages stays in the first. On busy days, the topics offered to Claude are shared out
  between all the pages.
- **Content**: the tree of your pages and their sections. Ticking a page ticks all its sections. Article feeds
  supply the summary points; YouTube sections, the list of new videos from the last 24 hours; weather,
  calendar, commutes and scores, the at-a-glance strip at the top of the email. A section hidden from the
  dashboard can be ticked; a section added later is not ticked automatically.
- **Writing**: the model (Claude Opus 5.5 by default), the number of points per page (3 to 10), a particular emphasis,
  and the Anthropic key — yours, or one shared by an administrator.
- **Reliability**: each point names its sources, with a link to each article. A point Claude cannot tie to an
  article is never sent. The at-a-glance strip and the videos are laid out without going through Claude.
- **Cost**: each summary is a billed call, a few cents with Opus, less with Sonnet or Haiku. The pane shows what you spent this
  month, with your key as well as with the shared one. Only the headlines and standfirsts of the ticked feeds are sent to
  Anthropic.
- An administrator must first enter the mail server (see the administration guide). A failed delivery is
  retried twice, then reported in this pane. A summary already produced, and therefore paid for, is delivered as is
  rather than written again; an unusable answer from Claude is not requested again.


### Weekly review

Every week, the big stories of the past seven days. As with the daily summary, the email and the podcast are each set in
their own place:

- **By email**: the **Week in review** group in *Settings → Email summary*, after *Delivery*: *Receive the week in review by
  email* and *Day* (Sunday by default).
- **As a podcast**: the **Week in review podcast** group in *Settings → Podcast*, after *Daily summary podcast*: *Create the
  week in review podcast* and the same *Day*.
- **Content**: on the chosen day, at the daily summary's time, Claude picks out the big stories of the last seven days in the
  summary's ticked sections: the ones the most outlets covered and the ones that lasted several days. There is one point per
  story, at most the number of *Points per page*, per page.
- **The topic journal**: feeds only keep about a day of articles. As soon as you turn it on, Lookout therefore notes the topics
  of the moment every three hours, with no call to Claude (so no cost), in a per-profile journal kept for eight days. The
  first full week arrives seven days after you turn it on. The group shows how many days are noted.
- **Email**: it is titled “The weekly review” and goes to the summary's address; the daily summary need not be on.
- **Podcast**: the episode is made like the daily summary's (voices and format from *Settings → Podcast*). It shows up in the
  podcast window and in the private feed, with a title that starts with “Week in review:”.
- **Prepare now** produces the week right away; one per minute at most.
- **Cost**: one call to Claude per week, plus the episode (Claude and Google voices, like any episode).

## Notifications

*Settings → Notifications.* Lookout can alert you even when the page is closed.

![Notification settings](../images/en/reglages-notifications.jpg)

**Requirements**
- The address must be **HTTPS**.
- On **iPhone or iPad**, first add Lookout to the Home Screen (*Share → Add to Home Screen*) and open it from
  its icon.
- On **Mac or PC**, use Safari, Chrome, Edge or Firefox, and allow that browser's notifications in the system
  settings.

**What triggers a notification**
- a new **weather alert** for one of your weather sections (and its other places, if you like), or an alert getting worse (from yellow to
  orange, for example);
- an unusually long **commute**, in a commute section where you turned the alert on;
- **rain or snow** on its way, in a weather section where you turned it on;
- an **event** about to start, in a calendar where you chose a reminder; the **time to leave**, if you gave a starting address;
- a list item's **reminder**, at the time you chose;
- a **power outage** near you, a planned interruption or a peak demand event, in a *Hydro-Québec* section;
- a **service** that stops answering, and its return, in a *Links and services* section where you turned on *Notify outages*;
- a **metric** past a threshold, and its return to normal, if you asked for it;
- the **start of a game** of a team you follow, its **final score** and its **goals** (hockey, soccer) if you turn them on;
- a **big story**, in a *Biggest stories* section where you chose how many outlets it takes;
- an **episode** of a series you follow; a **gas price** under your threshold;
- a **watched page** that changes, if you asked for it;
- a **new article** in a section where you turned on *Notify about new articles* (*Notify new newsletters*, for a newsletter
  folder). Tapping the notification opens the article (inside
  Lookout, if that is your choice), marks it as read and adds it to the history. Beyond three new items at once, a single notification
  announces them;
- an article containing one of your **followed keywords**, in any of your feeds (except YouTube), or that an
  [automatic rule](#automatic-rules) is to report.

**Quiet hours.** During the chosen range (10 p.m. to 7 a.m. by default) nothing is sent, and nothing is sent later to catch up, except
what is still true: a weather alert, a service or a certificate to look at, a metric, a power outage. Reminders (events, due dates) and
commute alerts, which you asked for at a given time, still get through; so do weather alerts, if you allow them. What is held back stays
in the log.

**Log.** The notifications of the last thirty days, two hundred at most: account menu, or the `N` key. A click opens the article or the card.
Those held back by quiet hours are there too.

![The notification log](../images/en/journal.jpg)

**Morning summary.** At the chosen time, one notification brings together the weather, today's events, due dates and peak demand events,
and the top headlines of your first sections.

Quiet hours and the morning summary follow the server's clock.

Each device subscribes separately, and chooses what it receives: your phone can announce everything, your computer only your events.
Tapping a notification leads to the article or the card. The *Send a test notification* button checks the full path for this device.
How quickly an article notification arrives depends on the section's interval.

**Number of new items.** The same pane sets the number shown in the tab title (new articles) and on the Lookout icon, once added to the
Home Screen or the Dock (notifications received since it was last opened). On iPhone, the icon only shows a number if notifications are
allowed.

**An episode on a single story.** In the coverage of a story (one from *Biggest stories*, or a subject several outlets of your feeds
tell), *Tell it as a podcast* prepares an episode on that one story: what happened, then outlet by outlet what each adds and where they
disagree. It shows in *Podcast* as "One story: …", like other episodes; it needs the same keys (Claude and Google voices).

## Yearbook

*Settings → Yearbook.* The highlights of each month, kept year after year and sorted by category. The **Yearbook** button (calendar)
in the top bar, or the account menu on a phone, opens a page: the year's moments, month after month, with their date, one sentence
and the outlets that covered them. The month index (on the side, or as a strip on a phone) jumps to a month; the pills filter by
category, the search finds a moment, and the arrows change the year. The page has its own address (`#annee/2026`): it can be
bookmarked, and the browser's Back button returns to the dashboard.

- **Where it comes from.** Several times a day, Lookout records the most covered topics of all your article feeds (two hundred a
  month at most). The archive therefore only holds what your outlets cover, and it starts the day you turn it on; if the weekly review
  was already running, its last eight days go in straight away.
- **With Claude.** It sorts the topics into your categories (Québec, Canada, World and Sports to start with; eight at most) and
  summarizes each moment: every week for the current month, then one last time when the month ends. It uses the Anthropic key of the
  [email summary](#email-summary), one call a week. A moment's date and sources always come from your feeds, never from the model.
- **Without Claude**, or without a key: the most covered topics of each page are kept as they are, and the page stands in for the
  category.
- **Removing a moment** (×): it will not come back, even if the month is redone. **Redo** (circular arrow, next to the month's name) picks its moments again, for
  instance after changing the categories; a finished month can only be redone while its topics are on the server.

The moments are part of the full backup.

## iPhone widget

*Settings → My account → iPhone widget.* The headlines of *Biggest stories* (or of your first feed section), the weather of your first
Weather section and the next appointment, on the Home Screen, through the free **Scriptable** app:

1. install Scriptable on the iPhone, then open Lookout on the iPhone;
2. *Widget key → Create* opens the how-to; *Copy the script* gives the script with the address and key already filled in;
3. paste it into a new Scriptable script, add a Scriptable widget to the Home Screen and choose that script.

The same script makes eight widgets. Long-press a widget, *Edit Widget*, then type one of these words in the *Parameter* field:

| Word | What the widget shows |
| --- | --- |
| `summary` (or nothing) | The weather, the next appointment and the headlines |
| `headlines` | The headlines, with their outlet, age and photo; in medium or large, each headline opens its article |
| `agenda` | The next appointments, with the temperature |
| `weather` | Current conditions and the next five days |
| `commute` | Your commutes, in minutes |
| `game` | Your teams' game in progress, otherwise the next or the last one |
| `podcast` | The latest ready episode |
| `year` | The latest [Yearbook](#yearbook) moments; a tap opens its page |

Headlines come from *Biggest stories*, which ranks all your feeds together: on a game night, sports can take all the room. For the
headlines of a single page or section, add its name after the word: `headlines News`, `summary News`. For a page, the widget shows the
stories most outlets cover among its feeds, then its latest articles.

Photos are requested by the iPhone from the outlets' sites, as when you open an article; a small widget shows none.

Each comes in small, medium and large, and on the Lock Screen (rectangle, line or circle): add a Scriptable widget there and choose the
same script. Without a network, a widget shows the last data it received, with its time. Run inside Scriptable, the script offers a
preview of each widget. The French words (`resume`, `titres`, `meteo`, `trajets`, `match`, `balado`, `annee`) work too.

The iPhone must be able to reach Lookout's address. If a global password protects Lookout, write it in the script, on the `PORTAIL` line.
An appointment that is not today is shown with its day. iOS decides when a widget refreshes, often every fifteen minutes or more: a
score or a commute can therefore be a few minutes late.

The key only reads this widget: it is separate from an [assistant](#assistant-mcp)'s and allows nothing else. It is only shown when it is
created; remove it if you lose the device. For Widgy or another app: `GET /widget?n=5`, with the key in the `X-Lookout-Key` header (or
`Authorization: Bearer`), never in the address, returns a small JSON; `show=` chooses what it holds (`news`, `weather`, `next`, `events`,
`forecast`, `commutes`, `games`, `podcast`, `moments`, comma-separated) and `from=` names the page or section of the headlines. The script is
[public/scriptable.txt](../../public/scriptable.txt).

## Assistant (MCP)

*Settings → My account → Assistant (MCP).* Through the MCP protocol, Claude or another assistant (Claude Desktop, Claude Code,
Cursor, VS Code…) reads your dashboard to answer you: “What's going on this morning?”, “Do I have an appointment on Thursday?”, “Add
milk to the grocery list”.

- **MCP key**: *Create* makes a key and opens the how-to, which shows it. It is only shown at that moment: create it again if you no
  longer have it. *Replace…* or *Remove* cuts off the assistants that used it. Each profile has its own key; the pane says when it
  was last used.
- **How to…** gives the command for Claude Code, or the address (`https://…/mcp`) and the header to give other assistants. An
  assistant that cannot add a header can be given an address that contains the key; it may then show up in a proxy's log.
- **What the assistant reads**: the glance and the current news, each section, a search of your articles, the calendar, your lists
  and notes, *Read later*. This includes the sender and subject of your unread mail. What it reads goes to its provider.
- **What it can do**: add an item to a list or check it off, keep a page for later, add an appointment to a calendar that allows it.
  It deletes nothing and does not change your settings.

The server must be reachable by the assistant: at home, the local network address is enough for an app on the computer; an
assistant in the cloud (a custom connector on claude.ai, for example) needs a public HTTPS address.

## Display mode

For a wall screen, a tablet or a TV: full screen, no buttons, with the time. Pages rotate (duration set in
*Settings → Display mode*) and the screen stays on.

![Display mode](../images/en/mode-affichage.jpg)

- **Enter**: account badge → *Display mode*, or the settings.
- **Leave**: `Escape`, or touch the screen then *Leave*.
- The address keeps `?affichage=1`: bookmark it to come straight back.

![The Display mode pane](../images/en/reglages-affichage.jpg)

## Settings

The gear, or `Cmd`+`,`. Changes are saved automatically. A search field at the top of the navigation finds a
setting by keyword.

Your devices keep each other up to date: a setting changed on one reaches the others within a minute, or as soon as you
come back to them. If you change two things at the same time on two devices, both are kept. If the server does not
answer, the header says so and saving is tried again.

![Settings](../images/en/reglages-sections.jpg)

| Group | Pane | What it holds |
|---|---|---|
| Dashboard | Sections and pages | The tree of pages and their sections: add, drag from one page to another, rename or delete a page (`⋯` menu), configure, duplicate or delete each section |
| | Appearance | Theme, accent colour, backdrop, density, text size, number of columns, tabs on a phone |
| | Display mode | Duration of each page; start the mode |
| Preferences | General | Language, units, greeting and glance, offline copy, single-key shortcuts, web search (engine and “!” shortcuts), default update interval |
| | Reading and filters | Dim read articles; duplicates; history; saving a page from elsewhere; built-in reader; hidden words and followed keywords in every feed; automatic rules |
| | Email summary | Time, days, address, pages and sections covered, model, spending this month; send now |
| | Yearbook | Keep the highlights, categories, number of moments per month, choice by Claude |
| | Notifications | Subscribe this device and choose what it receives; log; choose what triggers a notification; number of new items; quiet hours; morning summary |
| Account | My account | Password, passkeys, sign-out, signed-in devices, an assistant's MCP key, iPhone widget key |
| | My data | Export, import or reset your own configuration; go back to a previous version; export or import your feeds (OPML) |
| — | About | Version, location of your settings, data sources, links |

Administrators also see the *Administration* group: see the [administration guide](administration.md).

![The Appearance pane](../images/en/reglages-apparence.jpg)

**Accent colour.** Whatever colour you choose, anything written on it or with it is adjusted to stay readable, in light
and dark alike.

**Keys and tokens.** They are hidden while you type them; the eye, to the right of the field, shows them. Once saved,
they stay on the server and the page only shows a mask.

**Updating sources.** Each source is queried at most once per interval, even if you reload the page more
often: this keeps sites from blocking you. The default interval is 30 minutes; scores, commutes, public transit, Home Assistant, mail,
services and metrics use 5 minutes, Biggest stories 10; the calendar, stocks, gas prices, media and Hydro-Québec use 15 minutes, watched
pages 30, YouTube, standings, memories and Wikipedia one hour, releases 2 hours. Each section
can have its own. A failing source is retried twice, two minutes apart, then at the normal pace. When data is due for renewal,
the card first shows what it has, then updates a few seconds later. After a server restart, the last data received is shown
right away.

**Going back.** A deletion (section, page, source, calendar, mailbox…) and an import can be undone for a few seconds. Later, *Settings →
My data → Previous versions* puts your settings back the way they were: they are set aside before your changes (once an hour at most)
and before anything that replaces them all at once, and each night's backups are listed too. Your read and saved articles do not
change, and the settings of the moment are themselves set aside.

![The My data pane](../images/en/reglages-donnees.jpg)

**Export and import.** The exported file contains your sections, sources and preferences, but neither your
keys nor your tokens. *Feeds (OPML)* exports your feeds in the format other readers use, or brings in those of another reader,
as one section per folder or a single one.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `/` or `Cmd`/`Ctrl`+`K` | Search articles and calendars |
| `R` | Refresh all sections |
| `E` | Arrange the dashboard |
| `T` | See everything on the page |
| `M` | Mark everything on the page as read |
| `L` | Open *Read later* |
| `H` | Open the reading history |
| `N` | Open the notification log |
| `J` `K` | Next or previous article |
| `O` `V` | Open the article; read it here |
| `S` `U` | Save the article, or remove it; mark it read or unread |
| `B` | Add the article to the [podcast](#podcast), or remove it |
| `1` to `9` | Go to the page at that position |
| `←` `→` | Previous or next page (except while moving with the keyboard inside an article or a card) |
| `?` | Show the list of shortcuts |
| `Cmd`/`Ctrl`+`,` | Open settings |
| `Escape` | Close a window, cancel a drag, leave display mode |

Single-key shortcuts can be turned off under *Settings → General*, for example if they get in the way of voice input;
`Cmd`/`Ctrl`+`K`, `Cmd`/`Ctrl`+`,` and `Escape` keep working.

**With the keyboard.** `Tab` moves from one control to the next, in page order. A menu opens with `Enter` and is browsed
with the arrows, `Home`, `End` or the first letter of a choice. An open window or menu keeps the focus; when it closes, it
goes back where it was. It also stays put when a card updates.

## Offline

When the server does not answer (outage, plane, subway), Lookout still opens and shows the last data received on that device,
with its time; it updates again as soon as the server answers. It must have been opened once through an HTTPS address. Mail, Home
Assistant, memories and images fetched by the server are not part of it. A slow source is not an outage: as long as the server is there, the
page waits for it.

The articles of *Read later* can be read too: their text is kept on the device.

**What you do offline** — ticking an item, writing a note, marking an article as read, saving an article or removing it, changing a
setting — is kept on the device, even if you close Lookout, and is sent once the server answers, merged with whatever changed
elsewhere in the meantime. Only keys
and passwords typed at that moment have to be entered again.

The copy stays on the device and is erased when you sign out. *Settings → General → Keep a copy on this device* turns it off, on
that device only.

## On iPhone and iPad

In Safari: *Share → Add to Home Screen*. Lookout then opens like an app, full screen, and can receive
notifications. Pull the page down to refresh it. Cards move to a single column, page tabs sit at the bottom of the screen, and settings show one pane at a time, with a
*Back* button.

<p><img src="../images/en/telephone-tableau-de-bord.jpg" alt="Lookout on a phone" width="270"> <img src="../images/en/telephone-reglages.jpg" alt="Lookout on a phone" width="270"> <img src="../images/en/telephone-reglages-rubrique.jpg" alt="Lookout on a phone" width="270"></p>
