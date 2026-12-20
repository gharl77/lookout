# Administration guide

*[Français](../fr/administration.md) · [Back to contents](../README.md)*

For the person who installs Lookout and manages profiles. The quick start is in the
[README](../../README.md); this guide covers the rest.

## Contents

- [Installation and first run](#installation-and-first-run)
- [HTTPS and reverse proxy](#https-and-reverse-proxy)
- [Profiles](#profiles)
- [Server](#server)
- [Shared keys](#shared-keys)
- [Google sign-in for YouTube](#google-sign-in-for-youtube)
- [Source status](#source-status)
- [Email delivery](#email-delivery)
- [Backup and restore](#backup-and-restore)
- [Updating](#updating)
- [What the data folder holds](#what-the-data-folder-holds)
- [Security](#security)
- [Troubleshooting](#troubleshooting)

## Installation and first run

![The sign-in screen](../images/en/connexion.jpg)

1. Start the container as shown in the [README](../../README.md#quick-start).
2. Open the page **right away** and create the administrator account. Until it exists, whoever opens the page
   first can create it.
3. Answer the welcome questions, or skip them.

On a fresh installation, the creation screen also offers **Restore a backup…**, to bring an existing
installation onto a new server.

**Updating from 2026.11.1** (before accounts): the first account created inherits the existing settings, keys
included. The old files are kept in `data/avant-les-comptes/`.

## HTTPS and reverse proxy

Lookout speaks HTTP on port 8080 of the container. Put it behind a reverse proxy that provides HTTPS (Nginx
Proxy Manager, Caddy, Traefik). HTTPS is needed for:

- passwords not to travel in clear text;
- **notifications**;
- **passkeys** (Face ID, Touch ID) and the **offline copy**;
- **Google sign-in**.

The proxy must forward the `X-Forwarded-Proto` and `X-Forwarded-Host` headers, which these tools do by default.
Proxies that cache static files are not a problem: the address of the interface files changes with every version.
The `X-Forwarded-For` header is only used to limit sign-in attempts: the last address of the list, the one the proxy
saw for itself, is what counts.

## Profiles

*Settings → Profiles.*

![The Profiles pane](../images/en/reglages-profils.jpg)

- **Create a profile**: name, temporary password, role, and starting settings (the defaults, or a copy of
  another profile, keys included). The first name, the email summary (address, activation, key), the content of notes and
  the passwords of mailboxes and CalDAV accounts are never copied. The person chooses their own password at first sign-in.
- **Roles**: *User* or *Administrator*. At least one administrator must always remain.
- **A profile's `⋯` menu**:

| Entry | Effect |
|---|---|
| View their dashboard | Opens the profile's dashboard **read-only** |
| Signed-in devices… | Lists devices; sign out one, or all of them |
| Change password… | The new password is temporary; the profile's devices are signed out and its passkeys removed |
| Replace their settings with those of… | Copy of another profile; their first name and email summary do not change |
| Delete… | The profile folder is set aside (`profiles/supprime-<id>`), not destroyed |

- **Presence**: a green dot marks a profile that is online, with the number of devices and the last visit.
- **Read-only**: a banner says so at all times. The server refuses any write on behalf of the other profile,
  and its keys stay masked. Its mail, notes, history, cameras, event details and Home Assistant lists are not shown.
- **Send a section**: from the `⋯` menu of one of your cards, *Send to a profile…* drops an independent copy
  into one or more profiles, tokens included (except a mailbox or CalDAV password). It appears on their page within a minute.

### Forgotten password

An administrator gives someone else a new temporary password (*Change password…*). If it is the **only administrator**
who forgot theirs, it is reset on the server, next to the running Lookout:

```bash
docker exec lookout node server.js reset-password "Profile name"
```

The command prints a temporary password. Sign in with it within the hour: Lookout immediately asks for a new one, and
that profile's devices are signed out and its passkeys removed. Without a name, it lists the profiles. Settings do not change.

## Server

*Settings → Server.* What applies to the whole installation.

![The Server pane](../images/en/reglages-serveur.jpg)

| Setting | Effect |
|---|---|
| Lookout address | Used by the *Open Lookout* button in emails. Empty: the one an administrator comes in through over HTTPS |
| Show profile names | When off, the sign-in screen shows no names: everyone types their own |
| Tell me about a new version | Once a day, the server asks GitHub for the latest published version; nothing else is sent and nothing is installed. Only administrators are told, by a dot on the account badge and in its menu |

## Shared keys

*Settings → Shared keys.* What you provide once for the whole installation. A profile that enters its own key
in a section keeps its own.

![The Shared keys pane](../images/en/reglages-cles.jpg)

| Key | Used for | Who may use it |
|---|---|---|
| TomTom | Commutes with traffic | Every profile |
| API-Sports | API-Sports leagues | Every profile |
| TMDB | Movies in the Releases section | Every profile |
| Anthropic | Email summary, article summary and translation, podcast conversation | Administrators, and the profiles you tick |
| Google Text-to-Speech | [Podcast](guide.md#podcast) voices | Administrators, and the profiles you tick |

Saved keys are no longer shown to anyone, not even an administrator. Clear a field to remove a key.

**The Anthropic and Google Text-to-Speech keys are the only ones billed per use.** That is why:

- other profiles may use them only if you tick them, one by one (the same list for both);
- you set the **most expensive model allowed**: a profile that asks for more gets that model;
- the **Spending on the shared Anthropic key** block shows, per profile, the number of summaries and the
  estimated cost for the current month, and the previous month's total;
- the **Spending on the podcast’s Google voices** block does the same for the characters sent to Google (episodes and
  voice tries), at the public price of US$30 per million; Google gives the first million every month.

The cost is an estimate, in US dollars, from public prices and the tokens actually used. Anthropic's invoice
is authoritative.

**What is sent to Anthropic.** The summary and the weekly review send the titles and leads of the ticked sections. *Ask
Lookout* sends the question and the titles and leads of the chosen articles (60 at most), never the settings or the keys. The
cost of these questions counts in the spending shown above.

**Getting the Google Text-to-Speech key.** The **i** button next to the field opens these steps, with links to the right pages. In the [Google Cloud console](https://console.cloud.google.com/), with a
project that has billing enabled:

1. *APIs & Services → Library*: enable **Cloud Text-to-Speech API**.
2. *APIs & Services → Credentials → Create credentials → API key*.
3. Edit the key: under *API restrictions*, allow only *Cloud Text-to-Speech API*.
4. Paste it under *Shared keys → Google Text-to-Speech key*.

Lookout uses the *Chirp 3 HD* voices, billed per character: a ten-minute episode uses about 9,000. See
[Google's price list](https://cloud.google.com/text-to-speech/pricing) for the rate and the monthly free share.

## Google sign-in for YouTube

Optional. It lets each profile keep its YouTube section in step with its subscriptions. Without it, the
channel list is maintained by hand or by importing a Google Takeout file.

The client ID and secret **identify this installation** to Google. They give access to nobody's account: each
profile then links its own account and only sees its own subscriptions.

1. On `console.cloud.google.com`, create a project.
2. Under *APIs & Services → Library*, enable **YouTube Data API v3**.
3. Under *OAuth consent screen*, choose *External*, name the app, and add the `youtube.readonly` scope.
4. Switch the app to **In production**. In *Testing* mode, Google signs each account out after 7 days. Without
   verification by Google, a warning screen appears at sign-in: that is normal for personal use.
5. Under *Credentials*, create an **OAuth client ID** of type *Web application*.
6. Under *Authorized redirect URIs*, add the address Lookout shows you (the pane's `i` button):
   `https://your-address/api/google/callback`.
7. Copy the ID and secret into *Settings → Shared keys → Google sign-in*.

Lookout keeps only each profile's long-lived token, in a file readable by the server alone. It is not part of
the full backup: after a restore, everyone links their account again.

## Source status

*Settings → Source status.* The list of feeds, leagues, routes, calendars, entities and mailboxes that no longer answer, **across
all profiles**, with how long they have been failing and when they last answered. The status of the services of a *Links and
services* section shows in its card.

![The Source status pane](../images/en/reglages-sources.jpg)

- A source is only known once its section has been loaded at least once.
- An outage of a few hours is often temporary.
- An outage of several days (red dot from three days on) usually means an address has changed.

## Email delivery

The daily summary is sent by email. *Settings → Shared keys → Email delivery*:

| Field | Value |
|---|---|
| Server | The SMTP server of your email provider or of a delivery service |
| Port and encryption | 587 with STARTTLS (the most common), or 465 with TLS |
| User name and password | Those of the sending account. With Gmail or iCloud, create an *app password* just for Lookout; Outlook.com no longer accepts a password |
| From address | The address shown as the sender; providers often require it to be the account's own |

Save, then *Send a test email*. The password stays on the server and is no longer shown; it is part of the full
backup. Without encryption, Lookout refuses to transmit a password. Each profile then chooses, under *Settings → Email summary*, the address that receives its summary.

## Backup and restore

Four ways, from simplest to most complete.

| Means | Content | Keys included |
|---|---|---|
| *My data → Export* | One profile's configuration | No |
| *Backup → Download* | Every account and its passkeys, profile, “read later” list, history, the server settings and the shared keys | Yes |
| Automatic backups (`data/backups/`, and a second folder if you provide one) | The same content, every night, fourteen days kept | Yes |
| Copy of the `/data` folder | Everything, including notification subscriptions and Google tokens | Yes |

![The Backup pane](../images/en/reglages-sauvegarde.jpg)

**Full backup** (*Settings → Backup*)
- Your password is asked again to download as well as to restore.
- The file contains API keys in clear text and password hashes: keep it somewhere safe.
- It also holds each profile's [Yearbook](guide.md#yearbook) moments. On restore, a month missing from the server comes back; a month already there is left alone.
- **Restore** replaces the whole installation. Everyone must sign in again with the password they had when the
  backup was made.
- The data in place is not deleted: it is moved to `data/avant-restauration-<date>/`.
- The file is checked in full before anything is written; an invalid file changes nothing.

**Automatic backups**
- Every night, around 3 a.m. (server time), Lookout writes a full backup to `data/backups/`
  (`lookout-YYYY-MM-DD.json`) and keeps only the fourteen most recent. If the server was stopped at that time,
  it is made at the next start.
- *Settings → Backup* lists them: each can be downloaded or restored, with your password. *Back up now* makes
  one on the spot, for example before an update.
- These files contain the API keys: they are readable only by the container's user.
- **Second folder**: the backups live on the same disk as everything else. To guard against a failure, give the container
  a folder on another disk or on a network share, and name it in `LOOKOUT_BACKUP_DIR`: each backup is copied there,
  fourteen are kept, and those missed while the folder was away are caught up. The container's user (`1000`) must be able
  to write to it, and each installation needs its own.

  ```yaml
      environment:
        LOOKOUT_BACKUP_DIR: /backup
      volumes:
        - ./data:/data
        - /mnt/other-disk/lookout:/backup
  ```

- A failure, of the backup or of its copy, is announced on screen to an administrator and stays visible under
  *Settings → Backup* for as long as it lasts.
- They also act as a safety net: if an accounts, settings or shared-keys file is damaged, Lookout sets it aside
  (`…-illisible-<date>.json`), takes its content from the latest backup and says so on screen. An unreadable or missing
  list of accounts is never mistaken for a new installation: with no backup to restore it from, the server refuses to
  start and says why in its log.

## Updating

```bash
docker compose pull && docker compose up -d
```

Sessions survive an update: nobody has to sign in again. The last data received is shown right away, without waiting for each
source to answer. A page left open detects the new version and reloads by itself, or offers to if you are in the middle of
something.

| Image tag | Content |
|---|---|
| `latest` | Latest official release |
| `2026.12.27` | A specific release |
| `test` | Development branch, to try things before a release |

## What the data folder holds

| File or folder | Content |
|---|---|
| `users.json` | Accounts: name, role, password hash (scrypt), passkeys (public half), hashes of the share key and of the MCP key |
| `sessions.json` | Open sessions (only the token's hash is written) |
| `shared-keys.json` | Shared keys and the access rules for the Anthropic key |
| `server.json` | Server settings (address, names at sign-in, new version notice) |
| `cache.json` | Last data received, shown as soon as the server restarts; without mail or Home Assistant. Can be deleted |
| `usage.json` | Use of the Anthropic keys, per profile and month (13 months) |
| `health.json` | Source status |
| `push-keys.json` | The server's keys for notifications |
| `geocode.json` | Cache of route addresses |
| `gas.json` | Average gas price over the last two weeks, without addresses |
| `usual.json` | Durations of monitored routes, without addresses, to know their usual time |
| `profiles/<id>/config.json` | The profile's settings, keys included |
| `seen.json` | When each article was received (*New* label) |
| `bindings.json` | Servers each token was used with (hashes only) |
| `podcasts/<id>/` | The profile's podcasts: episodes (MP3 and transcript, kept as long as the profile chose), the queue of articles for the next one and the private feed token |
| `week/` | Weekly review: one JSON file per profile, with the topics noted over the last eight days. Deleted with the profile; rebuilds itself if lost |
| `year/<id>/` | Yearbook: one JSON file per month and per profile, with its highlights and the topics they are drawn from (200 at most). Deleted with the profile. The highlights go into the full backup; the topics do not |
| `podcast-samples/` | The voice samples heard in *Settings → Podcast*, made once per voice |
| `pages.json` | Watched pages: the text of each one's last reading (60,000 characters at most) and its last change; forgotten thirty days after its last reading |
| `rules.json` | When each profile's automatic rules last ran |
| `transit/` | Transit agencies' schedules: the downloaded GTFS archive (400 MB at most), its index and the prepared schedules of the chosen stops. What no profile uses any more is removed after a day. Can be deleted: everything is downloaded again |
| `profiles/<id>/read-state.json` | Read articles (`read.json`: previous format, left as is) |
| `profiles/<id>/digest.json`, `notify.json` | Last deliveries of the email summary and the morning summary, reminders already sent |
| `profiles/<id>/saved.json`, `texts/` | Articles saved for later, and their text |
| `profiles/<id>/versions/` | The profile's previous settings, keys included (forty at most; sixty days, except the last ten) |
| `profiles/<id>/history.json` | Opened articles (a thousand at most, four months) |
| `profiles/<id>/push.json` | Devices subscribed to notifications, and what each one turns down |
| `profiles/<id>/notices.json` | Notification log (two hundred at most, thirty days) |
| `profiles/<id>/google.json` | Token of the linked Google account |
| `avant-les-comptes/` | Settings from before the multi-user version |
| `avant-restauration-<date>/` | Data in place before a restore |
| `profiles/supprime-<id>/` | A deleted profile, kept just in case |

The last three are never cleaned up automatically: delete them when you no longer need them.

## Security

- **Passwords**: hashed with scrypt, never stored in clear text. Eight characters at least for a new password; those
  already chosen remain valid.
- **Sessions**: `HttpOnly`, `SameSite=Lax` cookie, renewed every week while the device is in use. They end at sign-out,
  when the password changes, or after six months without a visit. Everyone sees their devices and can sign them out one
  by one (*Settings → My account*).
- **Sign-in attempts**: after five failures in ten minutes from one address, it is held off for five minutes. Each
  profile also has its own limit (thirty failures), whatever the address; it does not apply to addresses the profile is
  already signed in from.
- **Data files**: readable only by the container's user, and written in one go: an interruption never leaves a
  truncated file.
- **Passkeys**: the server only keeps their public half; they always ask for the finger, the face or the device passcode, and only
  work at the address where they were created.
- **Sign-in screen**: profile names can be hidden (*Settings → Server*).
- **Offline copy**: it stays in the device's browser and is erased at sign-out. It is not offered when `LOOKOUT_PASSWORD` is set,
  nor without HTTPS. Changes waiting for the server stay there too, without keys or passwords.
- **Requests from another site**: any request that changes something must carry a header only Lookout adds.
- **Keys and tokens**: write-only. The server never sends them back to the browser; they are absent from
  profile exports. They are hidden while being typed, and the page keeps nothing of them once saved. They are stored in
  clear text on disk: protect `/data`. A token (Home Assistant, a JSON API header, a mailbox, a CalDAV account, a home service)
  is only ever sent to the server that already accepted it; for another address, it must be entered again. A password inside the
  address of a feed or an API (`https://name:password@…`) is masked too.
- **MCP key**: that of an assistant (Claude or another), specific to one profile. It allows reading what its dashboard shows, unread
  mail included, and adding to its lists, its calendar and *Read later*; never deleting anything or touching the settings. The server
  only keeps its hash; twenty failed attempts from one address put that address on hold, and the key ends when an administrator gives
  a new password. The `/mcp` address refuses pages from another site. Behind `LOOKOUT_PASSWORD`, the assistant sends the key in the
  `X-Lookout-Key` header, on top of the global password.
- **Share key**: that of a shortcut that saves pages. It allows only one thing, adding a page to its profile's list; the server only keeps
  its hash, it follows the same attempt limits as a sign-in, and it ends when an administrator gives a new password.
- **Unrecognized certificate**: accepted service by service (media, memories, metrics), only if the person ticks it. The key never follows
  a redirect to another machine, and these services' images are designated by a number, never by a path.
- **What the server visits**: the addresses each profile puts in its sections, including on your local network (monitored services,
  watched pages, cameras, Home Assistant, calendars, media, metrics, APIs, transit schedules). Only create profiles for people you would trust on that network.
- **Article reader**: it never opens an address on the local network, even when reached through a redirect.
- **Notifications**: delivery addresses are limited to the services of Apple, Google, Mozilla and Microsoft.
  A subscription is tied to the device's session and disappears with it.
- **Extra gate**: `LOOKOUT_PASSWORD` adds HTTP Basic authentication in front of everything else. After twenty wrong
  tries, an address (or an IPv6 /64 block) waits five minutes. The podcast's private feed is behind it too: give that
  name and password to the podcast app.

Do not publish Lookout directly on the Internet without HTTPS.

## Troubleshooting

| Symptom | Likely cause | Remedy |
|---|---|---|
| The container stops: “cannot write to /data” | Folder created by Docker as `root` | `sudo chown 1000:1000 /path/data` |
| The container stops: “cannot read or write these files” | Folder restored or copied under another account | `sudo chown -R 1000:1000 /path/data`; nothing was changed |
| The container stops: “The accounts cannot be read” | `users.json` damaged or missing, with no backup | Put a copy of the file back; to start over, empty `profiles/` as well |
| The only administrator's password is forgotten | — | `docker exec lookout node server.js reset-password "Name"` (see [Forgotten password](#forgotten-password)) |
| “Copying the backups to the second folder failed” | Folder missing, full or not writable | Check the mount and `sudo chown 1000:1000 /path/to/folder` |
| “The server address has changed: enter the token again” | Address changed in a Home Assistant or JSON API section, a mailbox or a CalDAV account | Enter the token or password again, or put the previous address back |
| “This site limits requests: next try in …” | The site (often Reddit or Google News) only accepts a few at a time | Wait: Lookout resumes by itself, and keeps the last articles |
| “Unrecognized certificate” in *Media*, *Memories* or *Metrics* | Self-signed certificate (Portainer, for instance) | Tick *Accept an unrecognized certificate* for that service |
| No *Add* button in the calendar | Calendar followed by its address, or a read-only account | Use a CalDAV account where you may write, or a local Home Assistant calendar |
| No *Add a passkey* button | Address without HTTPS, or a numeric address | Open Lookout through a name, over HTTPS |
| A passkey is not offered | Created at another address | Sign in with the password, then add one at this address |
| “Sign-in refused: check the user and the app password” | The account's main password, refused by Gmail and iCloud | Create an app password; Outlook.com accepts none |
| Many sources failing at once | The container's DNS | Check Docker's DNS (`/etc/docker/daemon.json`) |
| The notifications switch is greyed out | No HTTPS, or app not opened from the Home Screen (iPhone) | See the sentence under the switch |
| Test notification “sent”, nothing appears | The browser's notifications are blocked by the system | System settings → Notifications |
| Google rejects the sign-in (`redirect_uri_mismatch`) | Redirect address differs from the one declared | Copy exactly the one from the `i` button |
| The Google account unlinks every week | Google app left in *Testing* mode | Switch it to *In production* |
| “Shared Anthropic key not offered to this profile” | Profile not ticked | *Shared keys → Who may use the Anthropic key* |
| A section does not update any faster | The section's interval | Lower it in the section's settings |
| “Preparing the … schedule” lasts | First preparation of a large schedule (several minutes on a small server) | Wait: the card updates by itself. The container log says if the archive is unreadable or too large |
| *Public transit*: “Real time: HTTP error 401” or 403 | Real-time key missing or refused | Check the key; the card shows the scheduled times meanwhile |
| “Real-time data is out of date” | The agency no longer updates its real-time feed | Nothing to do: the card shows the scheduled times |
| An MCP assistant gets “Unknown MCP key” | Key replaced or removed; or, behind `LOOKOUT_PASSWORD`, key sent in `Authorization` | Create the key again (*My account → Assistant (MCP)*); behind the global password, use the `X-Lookout-Key` header |

The container log (`docker logs lookout`) names each failing source and each rejected notification.
