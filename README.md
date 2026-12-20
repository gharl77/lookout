# Lookout

[![Docker image](https://github.com/gharl77/lookout/actions/workflows/docker.yml/badge.svg)](https://github.com/gharl77/lookout/actions/workflows/docker.yml)
![Version](https://img.shields.io/badge/version-2026.12.29-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Platforms](https://img.shields.io/badge/platforms-linux%2Famd64%20%7C%20linux%2Farm64-lightgrey)

*[Français](README.fr.md)*

Lookout is a self-hosted personal dashboard: news, weather, commute times, sports scores, videos, podcasts, home, media,
mail and services on a single page. Everything is configured from the web UI — sections, their order, size and sources —
without editing a single file.

![The Lookout dashboard](docs/images/en/tableau-de-bord.jpg)

**Full documentation:** [user guide](docs/en/guide.md) ·
[administration guide](docs/en/administration.md) · [sources and keys](docs/en/sources.md)

- One small container, no database, no external dependency
- Multi-user: each person has a profile with their own sections, sources and preferences
- Works in any browser; on iPhone it can be added to the Home Screen like an app, with tabs under your thumb and a swipe from one page to the next
- Light and dark themes, accent colour, adjustable density and column count
- Several pages (tabs), drag-and-drop layout with undo, and a badge on articles received since your last visit to each page
- Follow a site or a topic by pasting its address or a few words; import and export your feeds (OPML); listen to your podcasts
- Biggest stories: the ones the most outlets are covering, drawn from your own feeds, with no artificial intelligence; the full coverage of each, outlet by outlet (and, with an Anthropic key, what each one adds); to listen to one after another, in the device's voice
- Newsletters read as articles, without tracking pixels; watched pages, to be told when a price or availability changes; sites without a feed followed through the article list they publish for Google News, or through their links; automatic rules that keep, mark as read or announce the articles containing your words
- Built-in article reader (text, images, listening, translation and summary), search across every article and calendar, “Ask Lookout” (one question, a short answer drawn from your own articles, with its sources), a “Read later” list that can be read offline (a page from any site can be saved to it, even from an iPhone), a reading history, filters and followed keywords
- Podcast: articles added to its queue are told by two hosts or one (Claude writes the script, Google voices), also every morning from the daily summary if you wish, to play in Lookout or in a podcast app through a private feed; the weekly review (the big stories of the past seven days) can also arrive by email or as a podcast
- Calendar (iCal, CalDAV, Home Assistant) with a month view, reminders, online meetings, adding events and when to leave; live Home Assistant (states, controls, lists, cameras, curves), stocks and currencies, standings and leaders of your leagues, Hydro-Québec outages and peak demand events
- Public transit: the next departures at your stops, in real time when the agency publishes it (STM, OC Transpo, TransLink…); Wikipedia today; web search with shortcuts like “!yt” or “!w”
- Links and the status of your services, metrics (Prometheus, Pi-hole, Portainer, MySpeed), media (Sonarr, Radarr, Bookshelf, Emby, Jellyfin, Seerr), memories (Immich), images and cameras, notes and lists with due dates, unread mail
- Cards that only appear when they have something to say, or at certain hours; a glance that takes what matters from every page
- Notifications on iPhone, iPad, Mac and PC: weather alerts, your teams' games, new articles, unusually long commutes, rain on its way, events, power outages, outages of your services, goals, big stories, due dates, pages that change, morning summary, quiet hours; each device chooses its own, and a log keeps them
- Opens at once, even offline, with the last data received; what you do offline is sent when the network is back
- Previous versions of your settings, and undo for every deletion
- Sign in with a password or a passkey (Face ID, Touch ID)
- MCP server: Claude or another assistant reads your dashboard to answer you, and adds to your lists, your calendar or “Read later”
- Display mode for a wall screen or a TV
- A new profile is welcomed by a few questions that set up its dashboard
- Bilingual interface (English / French)
- Polite to its sources: each one is queried at most once per interval, however often you reload (30 minutes by default, 5 for scores and commute, adjustable per section)

## Sections

| Section | Source | Key required |
|---|---|---|
| RSS feeds and podcasts | Any RSS, Atom or JSON Feed, found from the address of the site; topics followed through Google News and Bing; keyword filters and four layouts; a catalogue of 24 categories and over 170 feeds | No |
| YouTube | Latest videos from your channels, played inside Lookout; list maintained by hand, imported from Google Takeout or synced with a Google account | No (Google client ID for syncing) |
| Biggest stories | Your own feeds: the stories the most outlets are covering, their full coverage, to read or to listen to | No (Anthropic key to compare the outlets) |
| Wikipedia today | The picture of the day, today's featured article, events on this date, the most read, in six languages | No |
| Weather | [Open-Meteo](https://open-meteo.com) and the Canadian model (stand-in: MET Norway), conditions measured and forecast text from Environment Canada, several places, with amounts, the next two hours, air quality, and Environment Canada alerts and radar | No |
| Commute | OSRM, TomTom (live traffic) or a Home Assistant sensor, with road conditions (Québec 511) and an alert when a route takes unusually long | TomTom only |
| Public transit | The next departures at your stops, from the agency's GTFS schedule (STM, exo, STL, RTL, RTC, OC Transpo, TTC, TransLink or another), corrected by its real-time feed when it publishes one | Free key for STM, OC Transpo and TransLink real time |
| Gas prices | Pump prices around a place (Régie de l'énergie du Québec) | No |
| Sports scores | ESPN, HockeyTech (QMJHL, PWHL, OHL, WHL, AHL), cfl.ca (CFL), API-Sports — pick teams per league, standings, live games refreshed every minute, NHL channels and scorers | API-Sports only |
| Standings and statistics | ESPN, HockeyTech, cfl.ca — standings, playoff race, leaders, your teams' sheets | No |
| Calendar | The iCal address of your calendars (Google, iCloud, Outlook, `.ics` files), a CalDAV account (iCloud, Nextcloud, Stalwart…) or Home Assistant calendars; your teams' games | App password for CalDAV |
| Home Assistant | Live states, controls, to-do lists, cameras and curves of the entities you choose | Your Home Assistant token |
| Stocks and currencies | Yahoo Finance, with the curve of the session or month | No |
| Hydro-Québec | Power outages around an address, planned interruptions, peak demand events (open data) | No |
| JSON API | Any API returning a list, mapped by field path | Depends on the API |
| Releases | Followed series and new seasons (TVmaze), movies in theatres or upcoming (TMDB) | TMDB only |
| Media | Sonarr, Radarr, Bookshelf, Emby, Jellyfin, Seerr: what is coming, what is downloading, what was just added, what is requested | Each one's API key |
| Memories | Immich: your photos taken on this day in past years | API key |
| Metrics | Prometheus (one or several machines), Pi-hole, Portainer, MySpeed or a JSON API: numbers, gauges, curves, thresholds | Depends on the source |
| Web search | A box to the engine of your choice (DuckDuckGo, Google, SearXNG…), with shortcuts like “!yt” or “!w”, and your own | No |
| Links and services | Your favourite addresses, with the status of each service and its certificate | No |
| Watched pages | What appears on or disappears from a web page, or part of a page (a price, availability), with notifications | No |
| Images and cameras | Any self-updating image: webcam, camera on the local network, map | No |
| Notes and lists | A free note or a checklist you can reorder, with due dates and reminders, on all your devices | No |
| Unread mail | Your IMAP or JMAP mailboxes, read-only; a newsletter folder is read like a feed, in the reader | App password |
| Yearbook | The highlights of each month, kept year after year and sorted by category (Québec, Canada, World, Sports or your own); chosen by Claude, or by coverage without a key | Optional |
| Email summary | The essentials of your pages and sections every morning, plus a weekly review each week, by Claude (Anthropic API); set up in Settings, no card | Yes, billed per use |

## Quick start

### Docker Compose (recommended)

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
      # LOOKOUT_PASSWORD: change-me   # optional: require a password (user "lookout")
    volumes:
      - ./data:/data
```

```bash
mkdir -p data && sudo chown 1000:1000 data
docker compose up -d
```

### Docker CLI

```bash
docker run -d \
  --name lookout \
  --restart unless-stopped \
  -p 8765:8080 \
  -e TZ=America/Toronto \
  -v /path/to/lookout/data:/data \
  ghcr.io/gharl77/lookout:latest
```

Then open `http://<server-ip>:8765`, create the administrator account, and either answer the few welcome
questions or click the gear icon to set up your sections.

## Parameters

### Ports

| Container | Description |
|---|---|
| `8080` | Web interface and API |

### Volumes

| Container path | Description |
|---|---|
| `/data` | Accounts, sessions, shared keys and one folder per profile (settings, read and saved articles, history, notification subscriptions). Details in the [administration guide](docs/en/administration.md#what-the-data-folder-holds) |

### Environment variables

| Variable | Default | Description |
|---|---|---|
| `TZ` | `Etc/UTC` | Time zone, used to decide what "today" means for scores (e.g. `America/Toronto`) |
| `LOOKOUT_PASSWORD` | *(none)* | Optional extra gate in front of everything (HTTP Basic authentication), on top of accounts |
| `LOOKOUT_USER` | `lookout` | User name that goes with `LOOKOUT_PASSWORD` |
| `LOOKOUT_CONTACT` | project URL | Contact (`mailto:` or `https:` address) announced to push services when sending notifications |
| `LOOKOUT_BACKUP_DIR` | *(none)* | Second folder each nightly backup is copied to (another disk, a network share); mount it as a volume |
| `PORT` | `8080` | Port the server listens on inside the container |

## Accounts and profiles

Lookout is multi-user. The first time it is opened, it asks you to create the **administrator** account (name
and password). From then on, only administrators can create accounts.

- **Profiles**: the administrator creates one per person (Settings → Profiles), either from the default
  settings or as a copy of another profile, and can reset passwords, replace a profile's settings with a copy
  of another's, or delete it. Everyone edits their own sections, sources and preferences.
- **Staying signed in**: once signed in on a device you stay signed in — across restarts and updates — until that
  device is signed out, has not been used for six months, or your password changes. Everyone sees their devices and can
  sign them out one by one. Sign-in forms are standard, so browsers and password managers can save the password. Over
  HTTPS, a passkey (Face ID, Touch ID) replaces it.
- **Passwords** are stored hashed (scrypt), never in plain text. Sessions use an `HttpOnly` cookie. A password set
  by an administrator is temporary: the person chooses their own at their next sign-in.
- **Administrators** can also see who is online, open another profile's dashboard read-only, send a copy of one
  of their sections to other profiles (card ⋯ menu), and provide **shared API keys** (TomTom, API-Sports, TMDB, Anthropic) used by
  profiles that have none of their own. The Anthropic key, the only one billed per use, is offered only to the
  profiles they choose, with a model ceiling and per-profile spending. A pane lists the failing sources of every profile;
  another hides names on the sign-in screen and tells about a new version.
- **Full backup** (Settings → Backup): one file with every account, each profile's settings and the API keys, which
  can be restored on the same server or on a fresh installation. Keep it somewhere safe: it contains the keys.
  An automatic backup is also written every night to `data/backups/` (fourteen days kept), and copied to a second folder
  if you provide one (`LOOKOUT_BACKUP_DIR`).
- **Create the administrator right after installing.** Until it exists, whoever opens the page first can create it.

## User and permissions

The container runs as UID/GID `1000:1000` and must be able to write to `/data`.

- **Bind mount** (as above): create the host folder first and make it writable by that user — `sudo chown 1000:1000 /path/to/lookout/data`. If the folder does not exist, Docker creates it as `root` and the container stops with a "cannot write to /data" message.
- **Another user**: add `user: "UID:GID"` to the compose file (or `--user UID:GID`) and give that user the folder.
- **Named volume**: works without any change.

## Image tags

| Tag | Description |
|---|---|
| `latest` | Latest build of the `main` branch |
| `2026.12.29` | A specific release |
| `test` | Development branch, to try things before a release |

Images are built for `linux/amd64` and `linux/arm64`.

Releases are numbered `year.month.number`: `2026.11.1` is the first release of November 2026. See the
[release notes](CHANGELOG.md).

## Updating

```bash
docker compose pull && docker compose up -d
```

In Portainer: open the stack and choose **Re-pull image and redeploy**.

## Backup

Everything lives in the `/data` volume: copy that folder to back up everything. An administrator can also
download the whole installation as a single file (**Settings → Backup**), and each person can export their own
configuration, without keys (**Settings → My data → Export**). See the
[administration guide](docs/en/administration.md#backup-and-restore).

## Security

Lookout is meant for a home network. Every profile is protected by its own password, but use HTTPS (through a
reverse proxy) if the network is not fully trusted: without it, passwords travel in clear text. HTTPS is also
required for notifications, passkeys, offline reading and Google sign-in.

API keys and tokens you enter are write-only: the server never sends them back to the browser (the interface
shows a mask instead) and they are left out of exported files. They are stored in plain text in
`config.json`, so protect the `/data` folder like any file holding secrets.

- Do not expose it directly to the Internet; use a VPN or a reverse proxy with HTTPS.
- Reverse proxies that cache static files (such as the "Cache Assets" option of Nginx Proxy Manager) are safe to use: interface files are served from an address that changes with every version.

## Hardened example

The container needs no extra privileges and can run with a read-only root filesystem:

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

## Building from source

Node.js 22 or later, no dependencies to install.

```bash
git clone https://github.com/gharl77/lookout.git
cd lookout
PORT=8080 node server.js        # run locally, data in ./data
docker build -t lookout .       # or build the image
```

Interface strings are written in French in the code; `public/i18n.js` holds their English translation.

Every build is tested before the image is published: unit tests (`npm test`), the interface in a real browser
(`node scripts/ui-test.mjs`, with Chrome), a fresh install with default settings, a hardened read-only install, and an
unwritable data folder. Run the installation checks against any fresh instance with
`node scripts/smoke-test.mjs http://localhost:8080`. The `latest` image is rebuilt every week on an up-to-date base.

## License

[MIT](LICENSE). The icons in `public/icons.js` come from [Phosphor Icons](https://phosphoricons.com), also MIT.

## Disclaimer

Personal project. ESPN, HockeyTech, cfl.ca and the public feeds of YouTube and Google News are undocumented interfaces that may
change without notice. The data and its licences are named in [Sources and keys](docs/en/sources.md#disclaimer) and in the app
(*Settings → About*). The email summary sends your feeds' headlines to Anthropic. Respect the terms of use of each service you connect.
