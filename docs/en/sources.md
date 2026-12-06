# Sources and keys

*[Français](../fr/sources.md) · [Back to contents](../README.md)*

Where each section's data comes from, what needs a key, and how to get it.

## Overview

| Section | Service | Key | Cost |
|---|---|---|---|
| RSS feeds, podcasts | Each feed's own site | None | Free |
| Followed topic | Google News and Bing News (public feeds) | None | Free |
| YouTube | Each channel's public feed | None | Free |
| YouTube, sync | YouTube API (Google) | Google client ID (administrator) | Free |
| Pages without a feed, Google News sitemaps, watched pages | The pages you give | None | Free |
| Wikipedia today | Wikimedia API (Wikipedia's feed of the day) | None | Free |
| Weather, air quality | Open-Meteo; MET Norway as a stand-in | None | Free |
| Measured conditions, forecast text, alerts and radar | Environment Canada; map from Natural Resources Canada | None | Free |
| Place search | Open-Meteo (GeoNames), Zippopotam (postal codes), OpenStreetMap | None | Free |
| Commute | OSRM | None | Free |
| Commute | TomTom | Key | Free tier |
| Commute | Home Assistant | Address and token | Yours |
| Commute, road conditions | Québec 511 (Ministère des Transports) | None | Free |
| Public transit, schedule | The GTFS schedule published by the agency (STM, exo, STL, RTL, RTC, OC Transpo, TTC, TransLink or another) | None | Free |
| Public transit, real time | The agency's GTFS-realtime feed, when it publishes one | Free key for STM, OC Transpo and TransLink | Free |
| Gas prices | Régie de l'énergie du Québec | None | Free |
| Scores | ESPN, HockeyTech, cfl.ca (CFL); the NHL's public API for channels and scorers | None | Free |
| Scores | API-Sports | Key | Free tier: 100 requests per day and per sport |
| Standings and statistics | ESPN, HockeyTech, cfl.ca | None | Free |
| Calendar | Each calendar's iCal address | None | Free |
| Calendar | Your CalDAV server | App password or token | Yours |
| Calendar | Your own Home Assistant | That of a Home Assistant section | Yours |
| Home Assistant | Your own Home Assistant | Address and long-lived access token | Yours |
| Stocks and currencies | Yahoo Finance (no guarantee of service) | None | Free |
| Hydro-Québec | Hydro-Québec open data | None | Free |
| Releases, series and followed series | TVmaze | None | Free |
| Releases, movies | TMDB | Key | Free |
| Podcasts, search by name | Apple's directory (iTunes) | None | Free |
| Media | Your own Sonarr, Radarr, Bookshelf, Emby, Jellyfin, Seerr | Each one's API key | Yours |
| Memories | Your own Immich | API key | Yours |
| Metrics | Your own Prometheus, Pi-hole, Portainer, MySpeed, or a JSON API | Depends on the source | Yours |
| Calendar, *Leave at* | OpenStreetMap, then OSRM or TomTom | None, or TomTom's | Free |
| Links and services | The addresses you give | None | Free |
| Images and cameras | The addresses you give | None | Free |
| Unread mail, newsletters | Your mail server (IMAP or JMAP); a newsletter's images, from its sender | App password or token | Yours |
| Web search | The engine of your choice, opened by your browser | None | Free |
| Email summary, article summary and translation, outlet comparison | Anthropic API (Claude) | Key | **Billed per use** |
| JSON API | The API of your choice | Depends on the API | Depends on the API |

A key is entered in the section's settings. An administrator can also provide it once for every profile (see
the [administration guide](administration.md#shared-keys)). Either way, it is no longer shown once saved.

## Getting each key

### TomTom

1. Create an account at `developer.tomtom.com`.
2. A key is created for you in your dashboard: copy it.
3. In the Commute section, choose the *TomTom* service and paste the key.

### API-Sports

1. Create an account at `dashboard.api-football.com`.
2. Copy the key from your dashboard.
3. In the Scores section, paste it under *API-Sports*, then *Add a league → Search for a league…*.

The free tier allows 100 requests per day and per sport. Lookout caches responses to stay within it, and does
not switch these leagues to once-a-minute updates during a game.

### TMDB

1. Create an account at `themoviedb.org`.
2. Under *Settings → API*, request a key (personal use).
3. Paste the short key (v3) or the long token (v4) into the Releases section.

This product uses the TMDB API but is not endorsed or certified by TMDB.

### Public transit

The schedule needs no key. Real time needs one, free, for three of the agencies in the list:

| Agency | Where to get the key |
|---|---|
| STM | [STM developer portal](https://portail.developpeurs.stm.info/): an account, then a key for its GTFS-realtime API |
| OC Transpo | [OC Transpo developers page](https://www.octranspo.com/en/plan-your-trip/travel-tools/developers): a subscription to its GTFS-realtime API |
| TransLink | [TransLink developer resources](https://www.translink.ca/about-us/doing-business-with-translink/app-developer-resources/gtfs/gtfs-realtime) |

Paste it under *Real-time key*; the section's *Get a key* link leads to the right page. The other agencies in the list do not
publish open real-time data: the card shows their scheduled times.

For an *Other agency*, its open data site usually gives the address of its GTFS schedule (a `.zip`); the
[Mobility Database](https://mobilitydatabase.org/) lists thousands of them, with their real-time feeds. If that real-time feed needs a
key, give the name of the header that carries it (`x-api-key`, for example), or write `{key}` in its place in the address. The key is
only sent to the real-time address, and does not follow a redirect to another server.

### Anthropic

1. Create an account at `platform.claude.com` and add a payment method.
2. Under *Settings → API keys*, create a key.
3. Paste it under *Settings → Email summary*.

| Model | Use |
|---|---|
| Claude Opus 5.5 | Default; the most capable |
| Claude Sonnet 5.5 | About half the price |
| Claude Haiku 5.5 | The cheapest |

A summary with Opus 5.5 costs a few cents. Lookout only asks for a new one when the headlines have changed,
and never more than once an hour per section. The same key is used for an article's summary and translation, and to compare the
outlets of a story in *Biggest stories*.

### Home Assistant

1. In Home Assistant, install a travel-time integration (*Waze Travel Time* or *Google Maps*).
2. In your Home Assistant profile, create a *long-lived access token*.
3. In the Commute section, choose *Home Assistant*, give the address, the token, and for each route the
   entity name (for example `sensor.waze_work`).

### CalDAV calendars

Always use an **app password** (or a token), never the account's main password.

| Provider | Server | Where to create the password |
|---|---|---|
| iCloud | `caldav.icloud.com` | `account.apple.com` → Sign-In and Security → App-Specific Passwords |
| Nextcloud | The address of your Nextcloud | Settings → Security → Devices & sessions |
| Stalwart | The address of your server | An app password, or a token (leave *User* empty) |
| Fastmail | `caldav.fastmail.com` | Settings → Privacy & Security → App passwords |
| Radicale, Baïkal, Synology… | The server's address, with its path if it has one | Depends on the server |

The address of a single calendar works too. The server must accept *Basic* sign-in or a token. Google Calendar and Microsoft 365 do
not accept passwords: add their calendars by their iCal address.

### Unread mail

Always use an **app password** (or a token), never the account's main password: it can be revoked without touching anything
else.

| Provider | Server | Where to create the password |
|---|---|---|
| Gmail | IMAP, `imap.gmail.com` | Google Account → Security → 2-Step Verification → App passwords |
| iCloud | IMAP, `imap.mail.me.com` | `account.apple.com` → Sign-In and Security → App-Specific Passwords |
| Fastmail | JMAP, `https://api.fastmail.com` | Settings → Privacy & Security → API tokens (reading mail) |
| Stalwart, another JMAP server | JMAP, the address of your server | A token, or the user and an app password |
| Another provider | IMAP, the server it gives (port 993, TLS); `imap.example.com:143` also fills in the port | Depends on the provider |

Outlook.com and Microsoft 365 no longer accept a password over IMAP: they cannot be read this way. Leave *User* empty for a JMAP
token.

### Media, memories and metrics

| Service | Usual address | Where to find the key |
|---|---|---|
| Sonarr, Radarr | `http://nas:8989`, `http://nas:7878` | Settings → General → API Key |
| Bookshelf (Readarr) | `http://nas:8787` | Settings → General → API Key |
| Emby | `http://nas:8096` | Settings → API Keys |
| Jellyfin | `http://nas:8096` | Dashboard → API Keys |
| Seerr (Overseerr, Jellyseerr) | `http://nas:5055` | Settings → General |
| Immich | `http://nas:2283` | Account Settings → API Keys; permissions `memory.read`, `asset.read`, `asset.view` |
| Prometheus | `http://nas:9090` | Usually none; otherwise a token, or `name:password` |
| Pi-hole | `http://nas` | The web interface password or, better, an *app password* (Settings → Web interface / API) |
| Portainer | `https://nas:9443` | My account → Access tokens. Its certificate is usually self-signed: tick *Accept an unrecognized certificate* |
| MySpeed | `http://nas:5216` | None; its password, if it has one |

Lookout only reads. A key is only ever sent to the address that accepted it, and does not follow a redirect to another server; if you
change the address, enter it again. In a container,
the address is the one Lookout's server can reach (`http://sonarr:8989` on the same Docker network); the address to open on click is the
one for your browser.

### Google (YouTube subscriptions)

The administrator creates the client ID: see the
[administration guide](administration.md#google-sign-in-for-youtube).

## Exporting your YouTube subscriptions (Google Takeout)

Without Google sign-in, you can still bring in all your subscriptions at once.

1. Open `takeout.google.com`, signed in to the account you use on YouTube.
2. Click *Deselect all*.
3. At the very bottom, tick *YouTube and YouTube Music*.
4. On that line, click *All YouTube data included*, then *Deselect all*, and tick only *subscriptions*.
5. *Next step*, then *Create export*. Google emails you when the archive is ready.
6. In the archive: *Takeout → YouTube and YouTube Music → subscriptions → subscriptions.csv*.
7. In the YouTube section: *Import my subscriptions…*.

The list does not follow your future subscriptions: add a new channel by hand, or import the file again.

## The feed catalogue

*Suggestions*, in a feed section, offers 24 categories:

News · World · Politics · Business · Tech · Artificial intelligence · Science · Space · Health · Environment ·
Sports · Culture · Movies · Series and TV · Music · Books · Video games · Cars · Food · Travel · Home and
lifestyle · Photo and design · Humour · Podcasts

Every feed was checked with Lookout's reader when it was added. A site may change its address afterwards: the
*Source status* pane flags it to the administrator.

Any other RSS, Atom or JSON Feed can be pasted by its address. The address of a site is usually enough: Lookout reads its home
page, finds the feed it announces, and otherwise tries the usual addresses.

## JSON API

To show a list taken from an API that returns JSON.

| Field | Role | Example |
|---|---|---|
| Address | The call to make | `https://hn.algolia.com/api/v1/search?tags=front_page` |
| Headers | One per line, `Name: value`; values are masked once saved | `Authorization: Bearer …` |
| List path | Where the array sits in the response | `hits` |
| Title | Title field in each item | `title` |
| Subtitle | Optional | `author` or `author.name` |
| Link | Optional | `url` |
| Date | Optional | `created_at` |
| Image | Optional | `thumbnail.url` |

A path walks down into objects with dots: `data.items`, `author.name`.

## Request frequency

Lookout goes easy on sources.

- Each section has an interval; a source is not requested again before it elapses, however many reloads or
  profiles look at it.
- *Update now* forces a request, at most once a minute.
- After an error, a new attempt is made two minutes later (fifteen for the summary).
- *Live* Home Assistant is requested every 30 seconds, and only while a page shows it. An image is requested at the chosen pace,
  under the same conditions.
- The status of monitored services is checked at their section's interval; watched pages and pages without a feed are read again at
  theirs.
- A transit agency's schedule is downloaded once, then checked again once a day: it is only downloaded again if it changed, and one
  schedule is prepared at a time. Its real-time feed is requested at most twice a minute, for all profiles, and only while a card
  shows it.
- Wikipedia today is requested again at most once an hour, and shortly after midnight.
- The glance requests, at their interval, the calendar, your teams' scores, Hydro-Québec and the services of the other pages. A card set to
  show *at certain hours* is not requested the rest of the time.
- The Régie de l'énergie's list is downloaded at most once every ten minutes, for all profiles; Québec 511's roadworks, every thirty.
- A refused mail or calendar password, Home Assistant token, or key of a home service, is not presented again for an hour, so as not to get your server banned; *Update
  now* tries it right away. A passing failure of the mail server is not a refusal.
- A mailbox that never finishes answering is given up after 45 seconds, until the next time.
- At most eight outbound requests at a time; the home (Home Assistant, cameras) has its own queue, and does not wait behind your feeds.
- A site that says it limits requests is left alone for as long as it asks, then queried one request at a time (Google News, Bing and
  Reddit are from the start). Its last articles stay on screen.
- With notifications, the server also watches your sections while the page is closed, through the same cache:
  weather at its interval (every ten minutes for rain on its way), scores only when a followed game is near or under way, commutes
  during the hours of their alert.
- Once a day, GitHub is asked for the latest version of Lookout (*Settings → Server* to stop it).
- After a restart, the last data is taken from disk: nothing is requested before it is due.

## Disclaimer

ESPN, HockeyTech, cfl.ca, the NHL's API, Apple's directory and the public feeds of YouTube, Google News and Bing News are undocumented interfaces that can change
without notice; those of Bing are offered for personal use. Open-Meteo, MET Norway and Québec 511 data is licensed under CC BY 4.0, OpenStreetMap
data under the ODbL, TVmaze data under CC BY-SA. Wikipedia's text is licensed under CC BY-SA; its
pictures, under their own. Each transit agency publishes its schedule and real-time data under its own terms. Hydro-Québec's data is
given for information only; peak demand events are licensed
under CC BY-NC 4.0 (non-commercial use).
Respect the terms of use of every service you connect.
