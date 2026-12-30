// Balado : les articles mis dans la file (bouton « Ajouter au balado ») deviennent un épisode, raconté par deux animateurs
// ou un seul selon les réglages. Claude écrit, les voix Google parlent. Les épisodes s'écoutent ici, avec leur transcription,
// ou dans une app de balados par le fil privé (Réglages → Balado).
import { h, raw, icon, sfIcon, fmt, t, openDialog, confirmDialog, api } from './ui.js';

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Vitesse d'écoute, commune à tous les épisodes ; libellés à la française (clés i18n), l'anglais met un point.
const SPEED = 'lookout.balado.vitesse', SPEEDS = [[1, '1×'], [1.25, '1,25×'], [1.5, '1,5×'], [2, '2×']];
const speed = () => { try { const v = Number(localStorage.getItem(SPEED)); return SPEEDS.some(([x]) => x === v) ? v : 1; } catch { return 1; } };
const setSpeed = (v) => { try { localStorage.setItem(SPEED, String(v)); } catch { /* stockage indisponible */ } };

// Reprise : la position d'écoute de chaque épisode, les 30 plus récents seulement ({ id: { at, when } }).
const PLACES = 'lookout.balado.positions', KEEP_PLACES = 30;
const places = () => { try { const map = JSON.parse(localStorage.getItem(PLACES)); return map && typeof map === 'object' ? map : {}; } catch { return {}; } };
const writePlaces = (map) => {
  const kept = Object.entries(map).sort((a, b) => (b[1].when ?? 0) - (a[1].when ?? 0)).slice(0, KEEP_PLACES);
  try { if (kept.length) localStorage.setItem(PLACES, JSON.stringify(Object.fromEntries(kept))); else localStorage.removeItem(PLACES); } catch { /* stockage indisponible */ }
};
const keepPlace = (id, at) => writePlaces({ ...places(), [id]: { at: Math.floor(at), when: Date.now() } });
const forgetPlace = (id) => { const map = places(); if (id in map) { delete map[id]; writePlaces(map); } };

/** Un chapitre par segment consacré à un article : il commence à la première réplique. */
const chaptersOf = (full) => full.segments.flatMap((s) => {
  const about = s.article === null ? null : full.articles[s.article];
  return about && s.lines.length ? [{ at: s.lines[0].at ?? 0, title: about.title || about.source || about.link || '' }] : [];
});

const media = typeof navigator !== 'undefined' && 'mediaSession' in navigator ? navigator.mediaSession : null;
const mediaActions = ['nexttrack', 'previoustrack'];
const clearMedia = () => {
  if (!media) return;
  for (const action of mediaActions) { try { media.setActionHandler(action, null); } catch { /* action non prise en charge */ } }
};

/**
 * La fenêtre du balado. `queue()` : la file ; `setQueue(liste)` : la file reçue du serveur ; `link(article, …contenu)` :
 * un lien qui s'ouvre comme ailleurs ; `settings()` : ouvre la rubrique Balado des réglages.
 */
export function openPodcast({ queue, setQueue, link, settings }) {
  let timer = 0, info = null;
  const onQueue = () => { if (info) drawNew(); };
  let drawNew = () => {};
  let mediaOwner = null;   // le lecteur qui pilote les touches « piste suivante / précédente »
  openDialog((close) => {
    const note = h('p', { class: 'a-meta', role: 'status', hidden: true }), make = h('div', { class: 'podcast-new' }), episodes = h('div', { class: 'podcast-episodes' });
    const say = (text) => { note.hidden = !text; note.textContent = text ?? ''; };
    const removeQueued = async (ids) => { try { setQueue(await api('/api/podcast/queue', { method: 'POST', body: ids ? { remove: ids } : { clear: true } })); } catch (error) { say(error.message); } };

    drawNew = () => {
      const list = queue();
      const missing = [!info.ready.claude && t('Il faut une clé Anthropic (Réglages → Résumé par courriel) pour écrire le dialogue.'),
        !info.ready.voices && t('Il faut une clé Google Text-to-Speech, qu’un administrateur saisit dans Réglages → Clés partagées.')].filter(Boolean);
      const busy = info.episodes.some((e) => e.status === 'working');
      const go = h('button', { class: 'btn primary', type: 'button', disabled: !list.length || busy || missing.length > 0, onClick: async () => {
        go.disabled = true;
        try { const episode = await api('/api/podcast', { method: 'POST', body: {} }); info.episodes = [episode, ...info.episodes]; say(''); drawAll(); }
        catch (error) { say(error.message); go.disabled = false; }
      } }, sfIcon('headphones'), 'Créer l’épisode');
      const rows = list.map((a) => h('div', { class: 'saved-item' },
        link(a, h('span', { class: 'a-title' }, raw(a.title || a.link)), h('span', { class: 'a-meta' }, raw([a.source, a.date && fmt.ago(a.date)].filter(Boolean).join(' · ')))),
        h('button', { class: 'icon-btn', type: 'button', title: 'Retirer du balado', 'aria-label': t('Retirer {0}', a.title), onClick: () => removeQueued([a.id]) }, icon('close'))));
      make.replaceChildren(
        h('h4', {}, 'Prochain épisode'),
        ...missing.map((text) => h('p', {}, raw(text))),
        list.length
          ? h('p', {}, raw(t('{0} sur {1} articles. Une fois l’épisode prêt, ils quittent la file.', list.length, info.maxArticles)))
          : h('p', {}, 'La file est vide. Ajoutez des articles avec le bouton « Ajouter au balado » (casque d’écoute) d’un article ou du lecteur, ou la touche B.'),
        list.length > 0 && h('div', { class: 'saved-list' }, rows),
        h('div', { class: 'actions' },
          busy && h('span', { class: 'a-meta' }, 'Un épisode est en préparation.'),
          list.length > 0 && h('button', { class: 'btn', type: 'button', onClick: () => removeQueued(null) }, 'Vider la file'),
          h('button', { class: 'btn', type: 'button', onClick: () => { close(); settings(); } }, icon('gear'), 'Voix et format'),
          go));
    };

    // L'épisode complet (dialogue, articles) n'est demandé qu'une fois : transcription et chapitres le partagent.
    const fulls = new Map();
    const load = (episode) => {
      if (!fulls.has(episode.id)) fulls.set(episode.id, api(`/api/podcast/${encodeURIComponent(episode.id)}`).catch((error) => { fulls.delete(episode.id); throw error; }));
      return fulls.get(episode.id);
    };
    const seekPlay = (audio, at) => { audio.dataset.moved = '1'; audio.currentTime = at; audio.play().catch(() => {}); };

    const transcript = async (episode, box, audio) => {
      if (box.childElementCount) { box.hidden = !box.hidden; return; }
      box.hidden = false;
      box.append(h('span', { class: 'spinner' }));
      try {
        const full = await load(episode);
        box.replaceChildren(...full.segments.map((s) => {
          const about = s.article === null ? null : full.articles[s.article];
          return h('div', { class: 'podcast-segment' },
            about && h('p', { class: 'a-meta' }, link(about, raw(`${about.title}${about.source ? ` · ${about.source}` : ''}`))),
            s.lines.map((l) => h('p', { class: 'podcast-line' },
              h('button', { class: 'link-btn', type: 'button', title: 'Écouter à partir d’ici', onClick: () => seekPlay(audio, l.at ?? 0) }, raw(clock(l.at ?? 0))),
              h('b', {}, raw(`${full.hosts[l.who]?.name ?? '?'} : `)), raw(l.text))));
        }));
      } catch (error) { box.replaceChildren(h('p', { class: 'a-meta' }, raw(error.message))); }
    };

    const chapters = async (episode, box, audio, chip) => {
      if (box.childElementCount) { box.hidden = !box.hidden; chip.setAttribute('aria-expanded', String(!box.hidden)); return; }
      box.hidden = false;
      chip.setAttribute('aria-expanded', 'true');
      box.append(h('span', { class: 'spinner' }));
      try {
        const list = chaptersOf(await load(episode));
        box.replaceChildren(...(list.length
          ? list.map((c) => h('button', { class: 'podcast-chapter', type: 'button', onClick: () => seekPlay(audio, c.at) },
            h('span', { class: 'podcast-time' }, raw(clock(c.at))), h('span', {}, raw(c.title))))
          : [h('p', { class: 'a-meta' }, 'Aucun chapitre.')]));
      } catch (error) { box.replaceChildren(h('p', { class: 'a-meta' }, raw(error.message))); }
    };

    // Touches « piste suivante / précédente » (casque, écran verrouillé) : d'un chapitre à l'autre de l'épisode qui joue.
    const ownMedia = (episode, audio) => {
      if (!media) return;
      mediaOwner = audio;
      try { if (typeof MediaMetadata === 'function') media.metadata = new MediaMetadata({ title: episode.title, artist: 'Lookout' }); } catch { /* métadonnées refusées */ }
      load(episode).then((full) => {
        if (mediaOwner !== audio) return;
        const starts = chaptersOf(full).map((c) => c.at);
        if (!starts.length) { clearMedia(); return; }
        const handlers = {
          nexttrack: () => { const next = starts.find((at) => at > audio.currentTime + 1); if (next !== undefined) seekPlay(audio, next); },
          // Plus de 3 s dans un chapitre : on revient à son début ; sinon au chapitre d'avant.
          previoustrack: () => { const before = starts.filter((at) => at <= audio.currentTime - 3); seekPlay(audio, before.length ? before[before.length - 1] : 0); },
        };
        for (const action of mediaActions) { try { media.setActionHandler(action, handlers[action]); } catch { /* action non prise en charge */ } }
      }).catch(() => {});
    };

    const speedControl = (audio) => {
      const group = h('div', { class: 'seg podcast-speed', role: 'group', 'aria-label': 'Vitesse de lecture' },
        SPEEDS.map(([value, label]) => h('button', { type: 'button', 'data-speed': String(value), 'aria-pressed': String(value === speed()), onClick: () => {
          setSpeed(value);
          for (const a of episodes.querySelectorAll('audio')) { a.defaultPlaybackRate = value; a.playbackRate = value; }
          for (const b of episodes.querySelectorAll('.podcast-speed button')) b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === value));
        } }, label)));
      audio.defaultPlaybackRate = speed();
      audio.playbackRate = speed();
      return group;
    };

    const player = (e) => {
      const saved = places()[e.id];
      const audio = h('audio', { controls: true, preload: saved ? 'metadata' : 'none', src: `/api/podcast/${encodeURIComponent(e.id)}.mp3` });
      const hint = h('span', { class: 'a-meta podcast-resume', role: 'status', hidden: true });
      let resumed = false, savedAt = 0;
      audio.addEventListener('loadedmetadata', () => {
        audio.playbackRate = speed();
        if (resumed) return;
        resumed = true;
        const at = places()[e.id]?.at;
        if (!at || audio.dataset.moved) return;
        if (Number.isFinite(audio.duration) && at >= audio.duration - 10) { forgetPlace(e.id); return; }
        audio.currentTime = at;
        hint.textContent = t('Reprise à {0}', clock(at));
        hint.hidden = false;
      });
      const save = () => { if (audio.currentTime >= 1 && !audio.ended) keepPlace(e.id, audio.currentTime); };
      audio.addEventListener('timeupdate', () => { if (Date.now() - savedAt >= 5000) { savedAt = Date.now(); save(); } });
      audio.addEventListener('pause', save);
      audio.addEventListener('ended', () => { forgetPlace(e.id); hint.hidden = true; });
      audio.addEventListener('play', () => ownMedia(e, audio));
      return { audio, hint };
    };

    const episodeRow = (e) => {
      const who = e.hosts?.length === 2 ? t('{0} et {1}', e.hosts[0].name, e.hosts[1].name) : e.hosts?.[0]?.name;
      const meta = [fmt.ago(e.createdAt), e.status === 'ready' && t('{0} min', Math.max(1, Math.round((e.seconds ?? 0) / 60))), who].filter(Boolean).join(' · ');
      const remove = h('button', { class: 'icon-btn', type: 'button', title: 'Supprimer l’épisode', 'aria-label': t('Supprimer {0}', e.title), hidden: e.status === 'working', onClick: async () => {
        if (!await confirmDialog(t('Supprimer l’épisode ?'), e.title, t('Supprimer'))) return;
        try { info.episodes = await api('/api/podcast/remove', { method: 'POST', body: { id: e.id } }); forgetPlace(e.id); fulls.delete(e.id); drawEpisodes(); } catch (error) { say(error.message); }
      } }, icon('trash'));
      const head = h('div', { class: 'podcast-head' }, h('span', {}, h('span', { class: 'a-title' }, raw(e.title)), h('span', { class: 'a-meta' }, raw(meta))), remove);
      const row = (() => {
        if (e.status === 'working') {
          const share = Math.round((e.progress ?? 0) * 100);
          return h('div', { class: 'podcast-episode' }, head, h('progress', { max: 100, value: share, 'aria-label': 'Préparation' }),
            h('span', { class: 'a-meta' }, raw(share < 15 ? t('Claude écrit le texte…') : t('Les voix enregistrent… {0} %', share))));
        }
        if (e.status === 'error') return h('div', { class: 'podcast-episode' }, head, h('p', { class: 'error-text' }, raw(e.error ?? t('La création a échoué'))));
        const { audio, hint } = player(e), box = h('div', { class: 'podcast-transcript', hidden: true }), marks = h('div', { class: 'podcast-chapters', hidden: true });
        const chip = h('button', { class: 'btn small', type: 'button', 'aria-expanded': 'false', onClick: () => chapters(e, marks, audio, chip) }, icon('bookmark'), 'Chapitres');
        return h('div', { class: 'podcast-episode' }, head, audio, hint,
          h('div', { class: 'chips' },
            h('button', { class: 'btn small', type: 'button', onClick: () => transcript(e, box, audio) }, icon('list'), 'Transcription'),
            chip,
            h('a', { class: 'btn small', href: `/api/podcast/${encodeURIComponent(e.id)}.mp3`, download: `${e.title}.mp3` }, icon('download'), 'Télécharger'),
            speedControl(audio)),
          marks, box);
      })();
      row.dataset.id = e.id;
      return row;
    };

    // Pendant la préparation, on suit l'avancement ; un épisode en cours d'écoute n'est jamais interrompu.
    const follow = () => {
      clearTimeout(timer);
      if (!info.episodes.some((e) => e.status === 'working')) return;
      timer = setTimeout(async () => {
        try {
          const fresh = await api('/api/podcast'), done = !fresh.episodes.some((e) => e.status === 'working');
          info = fresh;
          setQueue(fresh.queue);   // un épisode prêt a vidé sa part de la file
          if (done) drawAll(); else { drawEpisodes(); follow(); }
        } catch { follow(); }
      }, 3000);
    };
    const drawEpisodes = () => {
      const playing = [...episodes.querySelectorAll('audio')].find((a) => !a.paused)?.closest('[data-id]');
      if (playing) {
        // Une écoute en cours : sa rangée ne bouge pas. Les autres suivent — l'épisode qui vient de finir quitte sa barre
        // d'avancement, un nouveau paraît, un supprimé s'en va ; une rangée déjà prête garde son lecteur et sa position.
        const rows = new Map([...episodes.querySelectorAll('[data-id]')].map((row) => [row.dataset.id, row]));
        let after = episodes.querySelector('h4');
        for (const e of info.episodes) {
          const row = rows.get(e.id);
          rows.delete(e.id);
          const next = row && (row === playing || (e.status !== 'working' && !row.querySelector('progress'))) ? row : episodeRow(e);
          if (row && next !== row) row.replaceWith(next); else if (!row) after.after(next);
          after = next;
        }
        for (const row of rows.values()) if (row !== playing) row.remove();
        return;
      }
      episodes.replaceChildren(h('h4', {}, 'Épisodes'), ...(info.episodes.length ? info.episodes.map(episodeRow) : [h('p', {}, 'Aucun épisode pour l’instant.')]));
    };
    const drawAll = () => { drawNew(); drawEpisodes(); follow(); };

    api('/api/podcast').then((answer) => { info = answer; setQueue(answer.queue); drawAll(); }).catch((error) => say(error.message));
    make.append(h('span', { class: 'spinner' }));
    return [h('h3', {}, 'Balado'),
      h('p', {}, 'Vos articles racontés comme une émission. Le texte s’en tient à ce que disent les articles. Voix, format, durée, conservation, balado du résumé du jour et fil pour les apps de balados : Réglages → Balado.'),
      note, make, episodes, h('div', { class: 'actions' }, h('button', { class: 'btn primary', type: 'button', onClick: close }, 'Terminé'))];
  }, { cls: 'dialog wide', onClose: () => { clearTimeout(timer); document.removeEventListener('lookout:podcast', onQueue); mediaOwner = null; clearMedia(); } });
  document.addEventListener('lookout:podcast', onQueue);
}
