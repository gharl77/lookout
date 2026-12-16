// Surveillance en arrière-plan pour les notifications : alertes météo, matchs des équipes suivies et
// nouveaux articles des sections qui le demandent.
//
// Pour chaque profil qui a au moins un appareil abonné, le serveur regarde périodiquement ses sections météo
// et sports, même si personne n'a la page ouverte, et compare avec ce qu'il a vu la fois précédente.
// Les sources restent ménagées : les données passent par le même cache que la page (intervalle de chaque
// section), et les pointages ne sont redemandés que lorsqu'un match suivi approche ou est en cours.
import { t } from '../public/i18n.js';
import { reminderAt, dueState, dateKey } from '../public/due.js';
import { articleFilter, articleSection, keywordFinder, WMO_LABELS, ALERT_COLORS, alertColor, alertName, todayOf, opensHere, firstOfMonth, metricState, metricText } from '../public/shared.js';

const minutesOf = (clock) => { const [h, m] = String(clock).split(':').map(Number); return h * 60 + m; };
const TICK_MS = 60e3;
const IDLE_SPORTS_MS = 30 * 60e3;   // sans match proche : un coup d'œil aux pointages par demi-heure

/** Équipes suivies par ligue. Une ligue sans équipe choisie n'envoie rien : tous ses matchs, ce serait trop. */
function followed(section) {
  return new Map(section.sports.leagues.filter((l) => l.enabled !== false && l.teams?.length).map((l) => [l.id, new Set(l.teams.map((x) => x.id))]));
}
const involves = (teams, game) => Boolean(teams && (teams.has(game.home?.id) || teams.has(game.away?.id)));
/** Degré d'urgence d'un certificat : bientôt expiré (1), dans trois jours ou moins (2), expiré (3). On ne prévient qu'en passant au suivant. */
const certificateStage = (link) => (link.state !== 'warn' ? 0 : link.expired ? 3 : link.days <= 3 ? 2 : 1);
// Combien de temps une notification attend un appareil éteint, en secondes : au-delà, elle n'apprendrait plus rien.
const HOURS = 3600, WAIT = { article: 12 * HOURS, start: HOURS, end: 8 * HOURS, service: 6 * HOURS, commute: HOURS * 0.75, morning: 5 * HOURS, outage: 3 * HOURS, planned: 24 * HOURS };
/** Un sport où chaque but compte : hockey et soccer. */
const scoring = (section, game) => {
  const l = section.sports.leagues.find((x) => x.id === game.leagueID), sport = String(l?.path ?? '').replace(/^[/\s]+/, '').split('/')[0];
  return l?.provider === 'hockeytech' || sport === 'hockey' || sport === 'soccer' || (l?.provider === 'apisports' && sport === 'football');
};
const scoreOf = (game) => { const [away, home] = [game.away, game.home].map((x) => Number(x?.score)); return Number.isFinite(away) && Number.isFinite(home) ? { away, home } : null; };
/** Buts marqués depuis la dernière fois. Le marqueur est dit quand la ligue le donne. */
function goalEvents(game, before, now, teams, wanted) {
  const events = [], how = { pp: 'avantage numérique', sh: 'infériorité numérique', empty: 'filet désert' };
  for (const side of ['away', 'home']) {
    const more = now[side] - before[side];
    if (more <= 0 || more > 3 || (wanted === 'mine' && !teams.has(game[side].id))) continue;   // un but refusé fait baisser le pointage : rien à dire
    const scored = (game.goals ?? []).filter((x) => x.side === side), last = scored.length >= now[side] ? scored[now[side] - 1] : null;
    events.push({ title: `${t(more > 1 ? '{0} buts' : 'But', more)} — ${game.away.name} ${now.away}, ${game.home.name} ${now.home}`, kind: 'goal',
      body: [last ? `${last.name}${last.count ? ` (${last.count})` : ''}` : game[side].name, last && `${last.period}, ${last.time}`, last && how[last.how] && t(how[last.how]), !last && game.detail, game.league].filter(Boolean).join(' · '), tag: `but-${game.id}`, ttl: 900 });
  }
  return events;
}
const matchup = (game) => `${game.away?.name ?? '?'} – ${game.home?.name ?? '?'}`;

/** Article annoncé : de quoi l'ouvrir dans Lookout s'il s'y lit, et le noter comme lu. */
export const openingOf = (section, a, general) => ({ url: /^https?:\/\//i.test(String(a.link)) ? a.link : undefined, section: section.id, here: opensHere(a, section, general), ttl: WAIT.article,
  article: { id: a.id, title: a.title, link: a.link, source: a.source, date: a.date, ...(a.letter ? { letter: a.letter } : {}), ...(a.audio ? { audio: a.audio, image: a.image, duration: a.duration } : {}) } });

/**
 * Compare les données d'une section à ce qui a été vu la fois précédente et renvoie les notifications à envoyer.
 * `memory` (un objet par section, tenu par l'appelant) est mis à jour. La première observation d'une section
 * sert de point de départ : elle n'envoie rien, pour ne pas tout annoncer à chaque redémarrage du serveur.
 */
export function diffEvents(section, payload, memory, prefs) {
  const events = [];
  if (!payload || payload.error) return events;   // source en panne : on garde ce qu'on savait

  const opening = (a) => openingOf(section, a, prefs.general);

  // Heures calmes où les alertes se taisent : rien n'est noté, celles qui dureront encore à la fin seront annoncées.
  if (section.kind === 'weather' && !(prefs.quiet && !prefs.quietAlerts && memory.alerts)) {
    // Une alerte déjà connue est annoncée de nouveau si sa couleur s'aggrave (du jaune à l'orange, de l'orange au rouge). Celle qui
    // vise plusieurs des lieux de la carte n'est dite qu'une fois.
    const gravity = (a) => { const at = ALERT_COLORS.indexOf(a.color); return at < 0 ? ALERT_COLORS.length : at; }, known = memory.alerts, spots = memory.spots ?? new Set(), fresh = new Map();
    const places = [{ id: '', name: section.weather.locationName, weather: payload.weather }, ...(section.weather.alertPlaces === false ? [] : payload.places ?? [])].filter((x) => x.weather);
    memory.alerts = new Map([...known ?? []].filter(([key]) => !places.some((x) => key.startsWith(`${x.id}|`))));   // un lieu qui n'a pas répondu garde ce qu'on en savait
    for (const { id, name, weather } of places) {
      for (const alert of weather.alerts ?? []) {
        const key = `${id}|${alert.type}|${alert.name}`, before = known?.get(key);
        memory.alerts.set(key, gravity(alert));
        if (!known || !spots.has(id) || !prefs.alerts || (before !== undefined && before <= gravity(alert))) continue;   // première observation de ce lieu : elle sert de point de départ
        const same = `${alert.type}|${alert.name}|${alert.color}`;
        if (fresh.has(same)) fresh.get(same).names.push(name); else fresh.set(same, { alert, worse: before !== undefined, names: [name] });
      }
    }
    memory.spots = new Set([...spots, ...places.map((x) => x.id)]);
    for (const { alert, worse, names } of fresh.values()) {
      events.push({ title: `${alertName(alert)} — ${names.join(', ')}`, kind: 'alert', body: worse ? [t('L’alerte passe au niveau {0}.', alertColor(alert)), alert.summary].filter(Boolean).join(' ') : alert.summary || '',
        tag: `alerte-${section.id}-${alert.name}`, ttl: alert.until ? Math.min(24 * HOURS, Math.max(HOURS, (alert.until - Date.now()) / 1000)) : 6 * HOURS });
    }
  }

  // Nouveaux articles d'une section (fils RSS ou API JSON) : seulement ceux que la carte afficherait.
  // Section qui notifie tout : chaque nouvel article. Sinon, seulement ceux qui contiennent un mot-clé suivi.
  const followedWord = prefs.keywords ? keywordFinder(prefs.keywords) : null;
  if (payload.articles && (section.feed?.notify || followedWord)) {
    const fresh = payload.articles.filter(articleFilter(section.feed, prefs.general));
    if (memory.articles) {
      const word = (a) => followedWord?.(a) ?? null;
      const added = fresh.filter((a) => !memory.articles.has(a.id) && (section.feed.notify || word(a))).sort((a, b) => (b.date ?? 0) - (a.date ?? 0));
      if (!section.feed.notify) {
        // Mot-clé suivi : le mot est annoncé avec la section, et chaque article garde sa notification.
        for (const a of added.slice(0, 5)) {
          events.push({ title: `${word(a)} · ${t(section.title)}`, kind: 'keyword', body: a.title, headline: a.title, tag: `article-${a.link ?? a.id}`.slice(0, 200), ...opening(a) });
        }
      } else if (added.length > 3) {
        // Rafale (fil resté muet un moment, nouvelle source) : une seule notification, qui ouvre Lookout.
        events.push({ title: t(section.title), kind: 'article', body: `${t('{0} nouveaux articles', added.length)} — ${added[0].title}`, headline: added[0].title, tag: `articles-${section.id}`, count: added.length, ttl: WAIT.article });
      } else {
        for (const a of added) {
          const single = section.feed.sources.filter((s) => s.enabled).length < 2 || !a.source;
          events.push({ title: single ? t(section.title) : `${t(section.title)} · ${a.source}`, kind: 'article', body: a.title, headline: a.title, tag: `article-${a.id}`.slice(0, 200), ...opening(a) });
        }
      }
    }
    // On retient aussi les articles écartés par les filtres : un filtre qu'on assouplit n'annonce pas tout le passé.
    // Ceux du fil sont remis en dernier : quelle que soit leur quantité (200 chaînes YouTube en donnent 3 000), aucun
    // n'est oublié tant qu'il est publié. Au-delà, on garde encore un peu d'historique.
    const current = payload.articles.map((a) => a.id), known = new Set(memory.articles ?? []);
    for (const id of current) { known.delete(id); known.add(id); }
    const limit = Math.max(3000, current.length * 2);
    memory.articles = known.size > limit ? new Set([...known].slice(-limit)) : known;
  }

  // Pages suivies : un changement noté depuis la fois précédente (voir lib/pages.js). La première lecture, et celle d'une page
  // qu'on vient d'ajouter, ne font que retenir où l'on en est.
  if (section.kind === 'watch' && payload.pages) {
    const first = !memory.pages, known = memory.pages ?? new Map(), items = new Map(section.watch.pages.map((x) => [x.id, x]));
    memory.pages = new Map(payload.pages.map((p) => [p.id, p.changedAt ?? 0]));
    for (const page of payload.pages) {
      if (first || !known.has(page.id) || !items.get(page.id)?.notify || !page.changedAt || page.changedAt <= known.get(page.id)) continue;
      events.push({ title: t('{0} a changé', page.name), kind: 'page', body: page.added[0] ?? t('Du texte a disparu de la page.'), url: /^https?:\/\//i.test(page.url) ? page.url : undefined, tag: `page-${page.id}`.slice(0, 200), ttl: 12 * HOURS });
    }
  }

  // Services surveillés : une panne est annoncée au deuxième contrôle manqué, son retour aussi. Les mêmes données, relues
  // à chaque tour, ne sont pas un nouveau contrôle.
  if (section.kind === 'links' && section.links?.notify && payload.links && !(payload.updatedAt && payload.updatedAt === memory.checkedAt)) {
    const names = new Map(section.links.items.map((x) => [x.id, x.name || x.url])), first = !memory.links, known = memory.links ?? new Map(), now = Date.now();
    memory.links = new Map();
    memory.checkedAt = payload.updatedAt ?? null;
    for (const link of payload.links) {
      const before = known.get(link.id) ?? { fails: 0, at: null, told: false, stage: 0 }, name = names.get(link.id) ?? '?', tag = `service-${link.id}`, minutes = (since, until) => Math.max(1, Math.round((until - since) / 60e3));
      if (link.state === 'down') {
        const next = { fails: before.fails + 1, at: before.at ?? now, told: before.told, stage: before.stage };
        // Déjà en panne quand la surveillance commence : on ne l'annonce pas, seulement son retour. Pendant les heures calmes, on
        // attend leur fin : ce qui est encore en panne est annoncé à ce moment-là.
        if (first) next.told = true;
        else if (next.fails >= 2 && !next.told && !prefs.quiet) { next.told = true; events.push({ title: t('{0} ne répond plus', name), kind: 'service', body: [link.error, now - next.at > 20 * 60e3 && t('Depuis {0} min.', minutes(next.at, now))].filter(Boolean).join(' · '), tag, ttl: WAIT.service }); }
        memory.links.set(link.id, next);
        continue;
      }
      const stage = certificateStage(link);
      if (before.told && prefs.quiet) { memory.links.set(link.id, { ...before, fails: 0, back: before.back ?? now }); continue; }   // son retour sera dit ensuite
      if (before.told) events.push({ title: t('{0} répond de nouveau', name), kind: 'service', body: before.at ? t('Panne de {0} min.', minutes(before.at, before.back ?? now)) : '', tag, ttl: WAIT.service });
      else if (stage > before.stage && !first && !prefs.quiet) events.push({ title: name, kind: 'service', body: link.note, tag, ttl: 12 * HOURS });
      memory.links.set(link.id, { fails: 0, at: null, told: false, stage: stage > before.stage && prefs.quiet ? before.stage : stage });
    }
  }

  if (section.kind === 'sports') {
    const teams = followed(section), first = !memory.games, previous = memory.games ?? new Map(), current = new Map();
    // Une ligue qui n'a pas répondu cette fois-ci : on garde ce qu'on savait de ses matchs, pour ne pas manquer leur début.
    const silent = Object.keys(payload.sourceErrors ?? {});
    for (const [id, known] of previous) if (silent.some((league) => id.startsWith(league))) current.set(id, known);
    for (const game of payload.games ?? []) {
      if (!involves(teams.get(game.leagueID), game)) continue;
      const known = previous.get(game.id), before = known?.state, score = scoreOf(game);
      current.set(game.id, { state: game.state, score });
      if (prefs.goals && game.state === 'live' && before === 'live' && known.score && score && scoring(section, game)) events.push(...goalEvents(game, known.score, score, teams.get(game.leagueID), prefs.goals));
      if (first || before === game.state) continue;
      // Un match jamais vu et déjà commencé (ou fini) n'est pas annoncé : on ne sait pas depuis quand.
      if (game.state === 'live' && before === 'scheduled' && prefs.gameStart) {
        events.push({ title: t('Début du match'), kind: 'match', body: `${matchup(game)} · ${game.league}`, tag: `match-${game.id}`, ttl: WAIT.start });
      }
      if (game.state === 'final' && (before === 'live' || before === 'scheduled') && prefs.gameEnd) {
        events.push({ title: t('Résultat final'), kind: 'match', body: `${game.away?.name} ${game.away?.score ?? ''} – ${game.home?.name} ${game.home?.score ?? ''} · ${game.league}`,
          tag: `match-${game.id}`, ttl: WAIT.end });
      }
    }
    memory.games = current;
  }
  return events;
}

/** La surveillance des trajets d'une section est-elle ouverte (jour et heures choisis) ? */
export function commuteOpen(o, now = new Date()) {
  if (!o.alertOn || o.provider === 'osrm' || !o.alertDays.includes(now.getDay())) return false;
  const at = now.getHours() * 60 + now.getMinutes();
  return at >= minutesOf(o.alertStart) && at < minutesOf(o.alertEnd);
}
/**
 * Trajets plus longs que d'habitude. `usual` : durées apprises (voir lib/usual.js) ; un trajet n'est annoncé qu'une fois par
 * jour. La durée habituelle est celle du service s'il la donne, sinon celle des jours précédents à la même heure.
 */
export function commuteEvents(section, payload, memory, usual, now = new Date()) {
  const events = [], today = now.toDateString(), min = (seconds) => t('{0} min', Math.max(1, Math.round(seconds / 60)));
  if (memory.day !== today) { memory.day = today; memory.told = new Set(); }
  // La surveillance passe chaque minute, les données changent moins souvent : on n'apprend qu'une fois de chacune.
  const fresh = !payload?.updatedAt || payload.updatedAt !== memory.learnedAt;
  memory.learnedAt = payload?.updatedAt ?? null;
  for (const route of payload?.routes ?? []) {
    if (route.error || !route.duration) continue;
    const key = `${section.id}|${route.id}`, normal = route.usual ?? usual.of(key, now.getTime());
    if (fresh) usual.note(key, route.duration, now.getTime());
    if (!normal || memory.told.has(route.id) || route.duration - normal < section.commute.alertExtra * 60) continue;
    memory.told.add(route.id);
    events.push({ title: `${route.name || t('Trajet')} : ${min(route.duration)} (+${min(route.duration - normal)})`, kind: 'commute', body: [t('D’habitude, à cette heure : {0}.', min(normal)), ...(route.notices ?? []), ...(route.roads ?? []).filter((x) => x.level > 1).slice(0, 2).map((x) => `${x.text}.`)].join(' '), tag: `trajet-${section.id}-${route.id}`, ttl: WAIT.commute });
  }
  return events;
}

/**
 * Rappels des rendez-vous d'une section, le nombre de minutes choisi avant. `told` : ceux déjà faits (identifiant -> début), gardés
 * par l'appelant d'un redémarrage à l'autre ; il y est ajouté.
 */
export function reminders(section, payload, told, now = Date.now()) {
  const lead = Number(section.calendar.remind) * 60e3, events = [];
  for (const [key, start] of told) if (start < now - 3600e3) told.delete(key);
  if (!(lead > 0)) return events;
  const hour = (ms) => new Intl.DateTimeFormat(t('fr-CA'), { hour: 'numeric', minute: '2-digit' }).format(ms);
  for (const e of payload?.events ?? []) {
    if (e.allDay || e.game || e.start <= now || e.start - lead > now || told.has(e.id)) continue;   // le début d'un match s'annonce autrement
    told.set(e.id, e.start);
    events.push({ title: e.title || t('(sans titre)'), kind: 'event', body: [t('Dans {0} min', Math.max(1, Math.round((e.start - now) / 60e3))), hour(e.start), e.location].filter(Boolean).join(' · '),
      tag: `rdv-${e.id}`.slice(0, 200), url: e.join || undefined, ttl: Math.max(60, (e.start - now) / 1000) });
  }
  return events;
}

/** Rappels des éléments d'une liste, au moment choisi pour chacun. */
export function taskEvents(section, told, now = Date.now()) {
  const events = [], clock = (item) => (item.time ? new Intl.DateTimeFormat(t('fr-CA'), { hour: 'numeric', minute: '2-digit' }).format(new Date(`${item.due}T${item.time}`)) : '');
  for (const item of section.notes?.mode === 'list' ? section.notes.items : []) {
    const at = item.done ? null : reminderAt(item), key = `tache|${item.id}|${item.due}|${item.time}|${item.remind}`;
    if (at === null || now < at || now - at > 3 * 3600e3 || told.has(key)) continue;
    told.set(key, at + 12 * 3600e3);
    const state = dueState(item, now), day = state === 'today' ? t('aujourd’hui') : state === 'tomorrow' ? t('demain') : new Intl.DateTimeFormat(t('fr-CA'), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${item.due}T12:00`));
    events.push({ title: item.text, kind: 'task', body: [t(section.title), [day, clock(item)].filter(Boolean).join(', ')].filter(Boolean).join(' · '), tag: `tache-${item.id}`, ttl: 8 * HOURS });
  }
  return events;
}

/** L'heure de partir pour un rendez-vous, dite une fois, à cette heure-là. */
export function leaveEvents(section, payload, told, now = Date.now()) {
  const events = [];
  for (const e of payload?.events ?? []) {
    const key = `partir|${e.id}`;
    if (!e.leave || told.has(key) || now < e.leave.at - 30e3 || now > e.start) continue;
    told.set(key, e.start);
    events.push({ title: t('Partez pour : {0}', e.title || t('(sans titre)')), kind: 'event', body: [t('{0} min de route', Math.max(1, Math.round(e.leave.duration / 60))), new Intl.DateTimeFormat(t('fr-CA'), { hour: 'numeric', minute: '2-digit' }).format(e.start), e.location].filter(Boolean).join(' · '),
      tag: `partir-${e.id}`.slice(0, 200), ttl: Math.max(60, (e.start - now) / 1000) });
  }
  return events;
}

/**
 * Hydro-Québec : pannes autour d'une adresse (et retour du courant chez soi), interruptions planifiées, événements de pointe.
 * `told` : ce qui a déjà été annoncé (identifiant -> début), gardé d'un redémarrage à l'autre. Pendant les heures calmes, rien n'est
 * retenu : ce qui est encore vrai ensuite est annoncé à ce moment-là.
 */
export function hydroEvents(section, payload, memory, told, { quiet = false, now = Date.now() } = {}) {
  const o = section.hydro, data = payload?.hydro, events = [], km = (n) => new Intl.NumberFormat(t('fr-CA'), { maximumFractionDigits: 1 }).format(n);
  if (!data || payload.error) return events;
  const hour = (ms) => new Intl.DateTimeFormat(t('fr-CA'), { hour: 'numeric', minute: '2-digit' }).format(ms), day = (ms) => firstOfMonth(new Intl.DateTimeFormat(t('fr-CA'), { weekday: 'long', day: 'numeric', month: 'long' }).format(ms));
  const where = (x) => (x.inside && o.precise ? t('à votre adresse') : t('à {0} km', km(x.km)));
  if (o.notifyOutage && data.outages) {
    const current = new Map(data.outages.filter((x) => !x.planned).map((x) => [x.id, x])), first = !memory.outages;
    memory.outages ??= new Map([...current.keys()].map((id) => [id, { told: false }]));   // déjà là quand on commence à regarder
    if (!quiet) {
      const fresh = [...current.values()].filter((x) => !memory.outages.has(x.id));
      for (const x of fresh) memory.outages.set(x.id, { told: true, inside: x.inside && o.precise });
      const x = fresh[0], clients = fresh.reduce((n, y) => n + y.clients, 0);
      if (x && !first) events.push({ title: fresh.length > 1 ? t('{0} pannes près de chez vous', fresh.length) : x.inside && o.precise ? t('Panne à votre adresse') : t('Panne à {0} km', km(x.km)), kind: 'hydro',
        body: [clients > 0 && t(clients > 1 ? '{0} clients touchés' : '{0} client touché', new Intl.NumberFormat(t('fr-CA')).format(clients)), x.end && x.end > now && t('rétablissement prévu : {0}', hour(x.end))].filter(Boolean).join(' · ') || section.hydro.locationName, tag: `panne-${section.id}`, ttl: WAIT.outage });
      for (const [id, seen] of memory.outages) {
        if (current.has(id)) continue;
        memory.outages.delete(id);
        // La liste est refaite souvent : la même panne peut y changer de numéro. Le courant n'est revenu que si plus aucune zone ne couvre l'adresse.
        if (seen.told && seen.inside && !data.outages.some((y) => y.inside)) events.push({ title: t('Courant rétabli'), kind: 'hydro', body: section.hydro.locationName, tag: `panne-${section.id}`, ttl: WAIT.outage });
      }
    }
  }
  if (quiet) return events;
  if (o.notifyPlanned && data.planned) {
    const fresh = data.planned.filter((x) => x.start > now && !told.has(`travaux|${section.id}|${x.id}`));
    for (const x of fresh) told.set(`travaux|${section.id}|${x.id}`, x.start);
    const x = fresh.find((y) => y.inside && o.precise) ?? fresh[0];
    if (x) events.push({ title: fresh.length > 1 ? t('{0} interruptions planifiées près de chez vous', fresh.length) : t('Interruption planifiée {0}', where(x)), kind: 'hydro', body: t('{0}, de {1} à {2}', day(x.start), hour(x.start), hour(x.end)), tag: `travaux-${section.id}`, ttl: WAIT.planned });
  }
  if (o.notifyPeak && data.peaks) {
    for (const x of data.peaks.filter((y) => y.start > now)) {
      const key = `pointe|${section.id}|${x.start}`;
      if (told.has(key)) continue;
      told.set(key, x.start);
      events.push({ title: t('Événement de pointe'), kind: 'hydro', body: t('{0}, de {1} à {2}', day(x.start), hour(x.start), hour(x.end)), tag: `pointe-${section.id}-${x.start}`, ttl: Math.max(600, (x.start - now) / 1000) });
    }
  }
  return events;
}

const DRY = 0.1;   // millimètres d'eau en un quart d'heure : en dessous, il ne pleut pas vraiment
/**
 * La pluie ou la neige qui approche, d'après les prochains quarts d'heure ({ time, water, snow } ; eau en mm). Annoncée une fois, de dix
 * à cinquante minutes d'avance, si le temps est sec en ce moment et qu'il tombera quelque chose.
 */
export function rainEvents(section, steps, memory, now = Date.now()) {
  const ahead = (steps ?? []).filter((x) => x.time + 15 * 60e3 > now);
  if (ahead.length < 4) return [];
  if (ahead[0].water >= DRY) { memory.wet = now; return []; }
  const at = ahead.findIndex((x) => x.water >= DRY), wait = at < 0 ? Infinity : ahead[at].time - now;
  if (wait > 50 * 60e3 || wait < 5 * 60e3 || now - (memory.wet ?? 0) < 3600e3 || now - (memory.rainTold ?? 0) < 3 * 3600e3) return [];
  const coming = ahead.slice(at), water = coming.reduce((n, x) => n + x.water, 0), snow = coming.reduce((n, x) => n + x.snow, 0);
  if (water < 0.3) return [];
  memory.rainTold = now;
  const minutes = Math.round(wait / 5 / 60e3) * 5, number = (v) => new Intl.NumberFormat(t('fr-CA'), { maximumFractionDigits: 1 }).format(v);
  return [{ title: t(snow >= 0.2 ? 'Neige dans {0} min' : 'Pluie dans {0} min', minutes), kind: 'rain', body: `${section.weather.locationName.split(',')[0]} · ${snow >= 0.2 ? t('{0} cm d’ici deux heures', number(snow)) : t('{0} mm d’ici deux heures', number(water))}`,
    tag: `pluie-${section.id}`, ttl: Math.max(600, wait / 1000) }];
}

/**
 * Les grandes nouvelles d'une section « L'essentiel » : dès qu'assez de médias en parlent. `told` : articles des nouvelles déjà
 * annoncées, gardés d'un redémarrage à l'autre ; une nouvelle qui gagne des articles reste la même.
 */
export function storyEvents(section, payload, memory, told, general, now = Date.now()) {
  const need = section.top.notify, events = [];
  if (!need || !payload?.articles || payload.error) return events;
  const first = memory.need === undefined ? ![...told.keys()].some((key) => key.startsWith('nouvelle|')) : memory.need !== need;   // on commence à regarder, ou le nombre a changé
  memory.need = need;
  for (const a of payload.articles) {
    if ((a.story?.outlets ?? 0) < need) continue;
    const keys = (a.members ?? [a]).slice(0, 40).map((m) => `nouvelle|${m.id}`), known = keys.some((key) => told.has(key));
    for (const key of keys) if (!told.has(key)) told.set(key, now + 36 * 3600e3);
    if (!known && !first && events.length < 3) events.push({ title: t('{0} médias en parlent', a.story.outlets), kind: 'top', body: a.title, headline: a.title, tag: `nouvelle-${a.id}`.slice(0, 200), ...openingOf(section, a, general) });
  }
  return events;
}

/** Un épisode d'une série suivie paraît aujourd'hui : dit une fois, à partir de neuf heures. */
export function showEvents(section, payload, told, { quiet = false, now = Date.now() } = {}) {
  const events = [], today = dateKey(new Date(now)), hour = (ms) => new Intl.DateTimeFormat(t('fr-CA'), { hour: 'numeric', minute: '2-digit' }).format(ms);
  if (quiet || new Date(now).getHours() < 9) return events;
  for (const show of payload?.shows ?? []) {
    for (const x of [show.previous, show.next]) {
      const key = x && `episode|${show.show}|${x.season}x${x.number}`;
      if (!x || (x.at ? dateKey(new Date(x.at)) : x.day) !== today || told.has(key)) continue;
      told.set(key, now + 48 * 3600e3);
      events.push({ title: show.name, kind: 'show', body: [t('Saison {0}, épisode {1}', x.season, x.number), x.name, x.at && hour(x.at), show.where].filter(Boolean).join(' · '), tag: `episode-${show.show}`, url: show.link ?? undefined, ttl: 12 * HOURS });
    }
  }
  return events;
}

/**
 * Mesures qui passent un seuil : annoncé à la deuxième lecture de suite, et une fois de plus quand tout revient à la normale. Les mêmes
 * données, relues à chaque tour, ne sont pas une nouvelle lecture.
 */
export function measureEvents(section, payload, memory, { quiet = false, now = Date.now() } = {}) {
  if (!payload?.metrics || payload.error || (payload.updatedAt && payload.updatedAt === memory.readAt)) return [];
  const events = [], known = memory.measures ?? new Map(), first = !memory.measures, number = (n, decimals) => new Intl.NumberFormat(t('fr-CA'), { minimumFractionDigits: 0, maximumFractionDigits: decimals }).format(n), weight = { ok: 0, warn: 1, alert: 2 };
  memory.readAt = payload.updatedAt ?? null;
  memory.measures = new Map();
  for (const item of section.metrics.items) {
    const m = payload.metrics.find((x) => x.id === item.id), before = known.get(item.id) ?? { state: 'ok', told: 'ok', count: 0, since: null };
    if (!m) { memory.measures.set(item.id, before); continue; }   // pas de valeur cette fois-ci : on garde ce qu'on savait
    const state = metricState(item, m.value), count = state === before.state ? before.count + 1 : 1, next = { state, told: before.told, count, since: state === before.state ? before.since : now };
    memory.measures.set(item.id, next);
    if (!item.notify || first) { next.told = state; continue; }   // déjà passée quand on commence à regarder : seul son retour sera dit
    if (state === next.told || count < 2 || quiet) continue;
    const name = item.name || item.query, value = m.text ?? metricText(item, m.value, number), worse = weight[state] > weight[next.told];
    next.told = state;
    events.push({ title: state === 'ok' ? t('{0} : retour à la normale', name) : t(state === 'alert' ? '{0} : seuil d’alerte passé' : worse ? '{0} : à surveiller' : '{0} : sous le seuil d’alerte', name), kind: 'measure', body: [value, m.worst, m.detail, t(section.title)].filter(Boolean).join(' · '), tag: `mesure-${item.id}`, ttl: WAIT.service });
  }
  return events;
}

/** Le prix de l'essence passe sous le seuil choisi. Dit une fois, jusqu'à ce qu'il remonte. */
export function gasEvents(section, payload, memory, { quiet = false } = {}) {
  const limit = section.gas.notifyBelow, gas = payload?.gas;
  if (!(limit > 0) || !gas?.stations?.length || payload.error) return [];
  const below = gas.lowest <= limit, first = memory.limit !== limit;
  memory.limit = limit;
  if (first) { memory.told = below; return []; }
  if (gas.lowest > limit + 0.5) memory.told = false;
  if (!below || memory.told || quiet) return [];
  memory.told = true;
  const number = (n) => new Intl.NumberFormat(t('fr-CA'), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n), at = gas.stations.filter((x) => x.price === gas.lowest), best = at.sort((a, b) => a.km - b.km)[0];
  return [{ title: t('Essence à {0} ¢', number(gas.lowest)), kind: 'gas', body: [best && [best.brand || best.name, best.address].filter(Boolean).join(', '), best && t('à {0} km', number(best.km)), at.length > 1 && t('et {0} autres au même prix', at.length - 1)].filter(Boolean).join(' · '), tag: `essence-${section.id}`, ttl: 6 * HOURS }];
}

/** Faut-il redemander les pointages maintenant ? Oui si un match suivi est en cours ou commence bientôt. */
function sportsDue(section, last, now = Date.now()) {
  if (!last || now - last.time > IDLE_SPORTS_MS) return true;
  const teams = followed(section);
  return (last.payload.games ?? []).some((game) => involves(teams.get(game.leagueID), game)
    && (game.state === 'live' || (game.state === 'scheduled' && game.date && game.date - now < 10 * 60e3 && now - game.date < 4 * 3600e3)));
}

/** Sommes-nous dans les heures calmes du profil ? La plage peut enjamber minuit (22 h → 7 h). Heure du serveur. */
export function isQuiet(general, now = new Date()) {
  if (!general.quietHours) return false;
  const start = minutesOf(general.quietStart), end = minutesOf(general.quietEnd), at = now.getHours() * 60 + now.getMinutes();
  if (start === end) return false;
  return start < end ? at >= start && at < end : at >= start || at < end;
}

/**
 * Résumé du matin : la météo, les rendez-vous du jour et quelques grands titres, en une notification.
 * `load(section)` fournit les données d'une section (par le cache habituel). Renvoie null s'il n'y a rien à dire.
 */
export async function morningBrief(config, load, now = new Date()) {
  const sections = config.sections.filter((s) => s.enabled), lines = await dayLines(config, load, now);
  const safe = async (section) => { try { const payload = await load(section); return payload?.error && !payload.updatedAt ? null : payload; } catch { return null; } };
  // Grands titres : le plus récent de chacune des premières sections d'articles (hors YouTube).
  const headlines = [];
  for (const section of sections.filter((s) => (s.kind === 'feed' && !s.feed.youtube) || s.kind === 'api').slice(0, 3)) {
    const payload = await safe(section);
    const top = (payload?.articles ?? []).filter(articleFilter({ ...section.feed, maxAgeHours: 24 }, config.general, now.getTime())).sort((a, b) => (b.date ?? 0) - (a.date ?? 0))[0];
    if (top && !headlines.includes(top.title)) headlines.push(top.title);
  }
  for (const title of headlines) lines.push(`• ${title}`);
  if (!lines.length) return null;
  const name = String(config.general.displayName ?? '').trim();
  return { title: name ? `${t('Bonjour')}, ${name}` : t('Bonjour'), kind: 'brief', body: lines.join('\n').slice(0, 600), tag: 'matin', ttl: WAIT.morning };
}

/**
 * La journée en quelques lignes : météo, rendez-vous, choses à faire, événement de pointe. Sert au résumé du matin et à
 * l'ouverture du balado du jour. `load(section)` fournit les données d'une section (par le cache habituel).
 */
export async function dayLines(config, load, now = new Date()) {
  const sections = config.sections.filter((s) => s.enabled), lines = [];
  const safe = async (section) => { try { const payload = await load(section); return payload?.error && !payload.updatedAt ? null : payload; } catch { return null; } };
  const weatherSection = sections.find((s) => s.kind === 'weather');
  const w = weatherSection && (await safe(weatherSection))?.weather;
  if (w) {
    const today = todayOf(w, now.getTime()), label = WMO_LABELS[w.code] ? t(WMO_LABELS[w.code]).toLowerCase() : '';
    lines.push([`${weatherSection.weather.locationName.split(',')[0]} : ${Math.round(w.temperature)}°`, label,
      today && t('max. {0}°', Math.round(today.high)), w.alerts?.[0] && alertName(w.alerts[0])].filter(Boolean).join(', '));
  }
  // Un jour de changement d'heure dure 23 ou 25 heures : sa fin est le début du lendemain.
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(), dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const utcDay = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const events = [];
  for (const section of sections.filter((s) => s.kind === 'calendar')) {
    for (const e of (await safe(section))?.events ?? []) {
      // Journée entière : date sans fuseau (minuit UTC). Sinon, l'heure locale du début.
      if (e.allDay ? e.start <= utcDay && e.end > utcDay : e.start >= dayStart && e.start < dayEnd) events.push(e);
    }
  }
  if (events.length) {
    events.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start);
    const hour = (ms) => new Intl.DateTimeFormat(t('fr-CA'), { hour: 'numeric', minute: '2-digit' }).format(ms);
    const shown = events.slice(0, 3).map((e) => (e.allDay ? e.title : `${hour(e.start)} ${e.title}`)).join(' · ');
    lines.push(`${events.length > 1 ? t('{0} rendez-vous', events.length) : t('1 rendez-vous')} : ${shown}${events.length > 3 ? '…' : ''}`);
  }
  // Ce qui est à faire aujourd'hui, ou en retard, dans les listes.
  const tasks = sections.filter((s) => s.kind === 'notes' && s.notes?.mode === 'list').flatMap((s) => s.notes.items.filter((x) => !x.done && ['late', 'today'].includes(dueState(x, now.getTime()))));
  if (tasks.length) lines.push(t('À faire : {0}', `${tasks.slice(0, 4).map((x) => x.text).join(' · ')}${tasks.length > 4 ? '…' : ''}`));
  // Événements de pointe d'Hydro-Québec, aujourd'hui.
  for (const section of sections.filter((s) => s.kind === 'hydro' && s.hydro.offer).slice(0, 1)) {
    const hour = (ms) => new Intl.DateTimeFormat(t('fr-CA'), { hour: 'numeric', minute: '2-digit' }).format(ms);
    const today = ((await safe(section))?.hydro?.peaks ?? []).filter((x) => x.end > now.getTime() && x.start < dayEnd);
    if (today.length) lines.push(t('Événement de pointe : {0}', today.map((x) => `${hour(x.start)} – ${hour(x.end)}`).join(', ')));
  }
  return lines;
}

/**
 * Lance la surveillance. `subscribers()` : profils à surveiller ({ id, config, lang }) ; `load(section, config)` :
 * données d'une section (avec cache) ; `deliver(id, message)` : envoi aux appareils du profil ;
 * `withLang(lang, fn)` : exécute dans la langue du profil (noms des alertes, états des matchs) ;
 * `briefed` : mémoire durable du dernier résumé du matin et des rappels faits ({ day(id), note(id, jour), told(id), noteTold(id, rappels) }) ;
 * `usual` : durées habituelles des trajets ; `nowcast(section)` : les prochains quarts d'heure de la météo d'un endroit.
 */
export function startWatcher({ subscribers, load, deliver, withLang, briefed, usual, nowcast }) {
  const memory = new Map();   // « profil|section » -> ce qui a été vu
  const last = new Map();     // « profil|section » -> { time, payload } (pointages seulement)
  let running = false;
  /** Ce qui a déjà été annoncé à un profil, oublié une fois passé, et gardé sur le disque s'il a changé. */
  const remembering = (id, find) => {
    const told = briefed.told(id), before = JSON.stringify([...told]);
    for (const [key, start] of told) if (start < Date.now() - 3600e3) told.delete(key);
    const events = find(told);
    if (JSON.stringify([...told]) !== before) briefed.noteTold(id, told);
    return events;
  };

  const tick = async () => {
    if (running) return;   // le tour précédent n'est pas fini (source lente)
    running = true;
    try {
      const alive = new Set();
      for (const { id, config, lang } of subscribers()) {
        const g = config.general;
        // Heures calmes : rien n'est envoyé, mais tout est quand même observé, pour ne pas tout annoncer d'un coup au réveil.
        const quiet = isQuiet(g), quietAlerts = g.quietAllowAlerts !== false;
        const prefs = { alerts: g.notifyAlerts !== false, gameStart: g.notifyGameStart !== false, gameEnd: g.notifyGameEnd === true, goals: g.notifyGoals, general: g, quiet, quietAlerts,
          keywords: g.notifyKeywords ? g.highlightKeywords : '' };
        // Ce que les heures calmes taisent reste dans le journal. Une notification mène à sa carte.
        const out = (event, section, hushed = false) => deliver(id, { section: section.id, ...event }, { quiet: hushed });
        const send = (event, section) => out(event, section, quiet && !(section.kind === 'weather' && quietAlerts));

        // Résumé du matin : une fois par jour, dans l'heure qui suit le moment choisi.
        const now = new Date(), today = now.toDateString();
        const sinceBrief = now.getHours() * 60 + now.getMinutes() - minutesOf(g.morningTime);
        if (g.morningBrief && sinceBrief >= 0 && sinceBrief < 60 && briefed.day(id) !== today) {
          briefed.note(id, today);
          try {
            await withLang(lang, async () => { const brief = await morningBrief(config, (section) => load(section, config), now); if (brief) await deliver(id, brief); });
          } catch (error) { console.warn('Notifications — résumé du matin :', error.message); }
        }

        for (const section of config.sections) {
          const rain = section.kind === 'weather' && section.weather.notifyRain && !quiet;
          const watched = section.enabled && ((section.kind === 'commute' && commuteOpen(section.commute, now)) || (section.kind === 'links' && section.links?.notify && section.links.check) || (section.kind === 'weather' && prefs.alerts && section.weather.showAlerts !== false) || rain
            || (section.kind === 'calendar' && (section.calendar.remind > 0 || section.calendar.leaveFrom.trim()))
            || (section.kind === 'notes' && section.notes.mode === 'list' && section.notes.items.some((x) => x.remind && !x.done))
            || (section.kind === 'metrics' && section.metrics.items.some((x) => x.notify && x.enabled !== false))
            || (section.kind === 'releases' && section.releases.notifyShows && section.releases.shows.length > 0)
            || (section.kind === 'top' && section.top.notify > 0) || (section.kind === 'gas' && section.gas.notifyBelow > 0)
            || (section.kind === 'watch' && section.watch.pages.some((x) => x.notify && x.enabled !== false))
            || (section.kind === 'hydro' && (section.hydro.notifyOutage || section.hydro.notifyPlanned || section.hydro.notifyPeak))
            || (section.kind === 'sports' && (prefs.gameStart || prefs.gameEnd || prefs.goals) && followed(section).size)
            || (articleSection(section) && (section.feed.notify || (keywordFinder(prefs.keywords) && !section.feed.youtube))));
          if (!watched) continue;
          const key = `${id}|${section.id}`;
          alive.add(key);
          if (section.kind === 'sports' && !sportsDue(section, last.get(key))) continue;
          try {
            await withLang(lang, async () => {
              // Une liste n'a pas de source : ses rappels ont été choisis un à un, ils passent même pendant les heures calmes.
              if (section.kind === 'notes') { for (const event of remembering(id, (told) => taskEvents(section, told))) await out(event, section); return; }
              const payload = await load(section, config);
              if (section.kind === 'sports' && !payload.error) last.set(key, { time: Date.now(), payload });
              if (!memory.has(key)) memory.set(key, {});
              // Alerte de trajet : on a choisi ses heures, elle passe même pendant les heures calmes.
              if (section.kind === 'commute') { for (const event of commuteEvents(section, payload, memory.get(key), usual, now)) await out(event, section); return; }
              // Rappel d'un rendez-vous : demandé lui aussi, il passe même pendant les heures calmes.
              if (section.kind === 'calendar') {
                for (const event of remembering(id, (told) => [...reminders(section, payload, told), ...leaveEvents(section, payload, told)])) await out(event, section);
                return;
              }
              if (section.kind === 'hydro') {
                for (const event of remembering(id, (told) => hydroEvents(section, payload, memory.get(key), told, { quiet }))) await out(event, section);
                return;
              }
              if (section.kind === 'releases') { for (const event of remembering(id, (told) => showEvents(section, payload, told, { quiet }))) await out(event, section); return; }
              if (section.kind === 'metrics') { for (const event of measureEvents(section, payload, memory.get(key), { quiet })) await out(event, section); return; }
              if (section.kind === 'gas') { for (const event of gasEvents(section, payload, memory.get(key), { quiet })) await out(event, section); return; }
              if (section.kind === 'top') { for (const event of remembering(id, (told) => storyEvents(section, payload, memory.get(key), told, g))) await send(event, section); return; }
              if (rain) for (const event of rainEvents(section, await nowcast(section).catch(() => null), memory.get(key))) await out(event, section);
              for (const event of diffEvents(section, payload, memory.get(key), prefs)) await send(event, section);
            });
          } catch (error) { console.warn(`Notifications — section « ${section.title} » :`, error.message); }
        }
      }
      // Sections supprimées, profils désabonnés : leur mémoire est oubliée.
      for (const key of memory.keys()) if (!alive.has(key)) { memory.delete(key); last.delete(key); }
    } finally { running = false; }
  };
  setInterval(tick, TICK_MS).unref();
  setTimeout(tick, 15e3).unref();
}
