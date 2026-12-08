// Balado : les articles mis dans la file (bouton « Ajouter au balado ») deviennent un épisode, raconté par deux animateurs
// ou un seul selon les réglages. Claude écrit, les voix Google parlent. Les épisodes s'écoutent ici, avec leur transcription,
// ou dans une app de balados par le fil privé (Réglages → Balado).
import { h, raw, icon, sfIcon, fmt, t, openDialog, confirmDialog, api } from './ui.js';

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * La fenêtre du balado. `queue()` : la file ; `setQueue(liste)` : la file reçue du serveur ; `link(article, …contenu)` :
 * un lien qui s'ouvre comme ailleurs ; `settings()` : ouvre la rubrique Balado des réglages.
 */
export function openPodcast({ queue, setQueue, link, settings }) {
  let timer = 0, info = null;
  const onQueue = () => { if (info) drawNew(); };
  let drawNew = () => {};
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

    const transcript = async (episode, box, audio) => {
      if (box.childElementCount) { box.hidden = !box.hidden; return; }
      box.hidden = false;
      box.append(h('span', { class: 'spinner' }));
      try {
        const full = await api(`/api/podcast/${encodeURIComponent(episode.id)}`);
        box.replaceChildren(...full.segments.map((s) => {
          const about = s.article === null ? null : full.articles[s.article];
          return h('div', { class: 'podcast-segment' },
            about && h('p', { class: 'a-meta' }, link(about, raw(`${about.title}${about.source ? ` · ${about.source}` : ''}`))),
            s.lines.map((l) => h('p', { class: 'podcast-line' },
              h('button', { class: 'link-btn', type: 'button', title: 'Écouter à partir d’ici', onClick: () => { audio.currentTime = l.at ?? 0; audio.play().catch(() => {}); } }, raw(clock(l.at ?? 0))),
              h('b', {}, raw(`${full.hosts[l.who]?.name ?? '?'} : `)), raw(l.text))));
        }));
      } catch (error) { box.replaceChildren(h('p', { class: 'a-meta' }, raw(error.message))); }
    };

    const episodeRow = (e) => {
      const who = e.hosts?.length === 2 ? t('{0} et {1}', e.hosts[0].name, e.hosts[1].name) : e.hosts?.[0]?.name;
      const meta = [fmt.ago(e.createdAt), e.kind === 'daily' && t('Résumé du jour'), e.status === 'ready' && t('{0} min', Math.max(1, Math.round((e.seconds ?? 0) / 60))), who].filter(Boolean).join(' · ');
      const remove = h('button', { class: 'icon-btn', type: 'button', title: 'Supprimer l’épisode', 'aria-label': t('Supprimer {0}', e.title), hidden: e.status === 'working', onClick: async () => {
        if (!await confirmDialog(t('Supprimer l’épisode ?'), e.title, t('Supprimer'))) return;
        try { info.episodes = await api('/api/podcast/remove', { method: 'POST', body: { id: e.id } }); drawEpisodes(); } catch (error) { say(error.message); }
      } }, icon('trash'));
      const head = h('div', { class: 'podcast-head' }, h('span', {}, h('span', { class: 'a-title' }, raw(e.title)), h('span', { class: 'a-meta' }, raw(meta))), remove);
      const row = (() => {
        if (e.status === 'working') {
          const share = Math.round((e.progress ?? 0) * 100);
          return h('div', { class: 'podcast-episode' }, head, h('progress', { max: 100, value: share, 'aria-label': 'Préparation' }),
            h('span', { class: 'a-meta' }, raw(share < 15 ? t('Claude écrit le texte…') : t('Les voix enregistrent… {0} %', share))));
        }
        if (e.status === 'error') return h('div', { class: 'podcast-episode' }, head, h('p', { class: 'error-text' }, raw(e.error ?? t('La création a échoué'))));
        const audio = h('audio', { controls: true, preload: 'none', src: `/api/podcast/${encodeURIComponent(e.id)}.mp3` }), box = h('div', { class: 'podcast-transcript', hidden: true });
        return h('div', { class: 'podcast-episode' }, head, audio,
          h('div', { class: 'chips' },
            h('button', { class: 'btn small', type: 'button', onClick: () => transcript(e, box, audio) }, icon('list'), 'Transcription'),
            h('a', { class: 'btn small', href: `/api/podcast/${encodeURIComponent(e.id)}.mp3`, download: `${e.title}.mp3` }, icon('download'), 'Télécharger')),
          box);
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
      if ([...episodes.querySelectorAll('audio')].some((a) => !a.paused)) {
        for (const e of info.episodes.filter((x) => x.status === 'working')) episodes.querySelector(`[data-id="${CSS.escape(e.id)}"]`)?.replaceWith(episodeRow(e));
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
  }, { cls: 'dialog wide', onClose: () => { clearTimeout(timer); document.removeEventListener('lookout:podcast', onQueue); } });
  document.addEventListener('lookout:podcast', onQueue);
}
