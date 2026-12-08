// Balado : quelques articles gardés deviennent une conversation entre deux animateurs (Claude écrit, les voix Google
// fr-CA ou en-US parlent). On choisit les articles, la durée et les voix ; les épisodes s'écoutent ici, avec leur
// transcription, ou dans une app de balados par un fil privé.
import { h, raw, icon, sfIcon, fmt, t, openDialog, confirmDialog, copyText, api } from './ui.js';

const CHOICE = 'lookout.balado';   // durée et voix choisies la dernière fois, sur cet appareil
const stored = () => { try { return JSON.parse(localStorage.getItem(CHOICE) ?? '{}') ?? {}; } catch { return {}; } };
const store = (value) => { try { localStorage.setItem(CHOICE, JSON.stringify(value)); } catch { /* stockage indisponible */ } };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** La fenêtre du balado. `saved()` : les articles gardés ; `link(article, …contenu)` : un lien qui s'ouvre comme ailleurs. */
export function openPodcast({ saved, link }) {
  let timer = 0, info = null;
  const picked = new Set(), choice = { minutes: 10, voices: [], ...stored() };
  openDialog((close) => {
    const note = h('p', { class: 'a-meta', role: 'status', hidden: true }), make = h('div', { class: 'podcast-new' }), episodes = h('div', { class: 'podcast-episodes' });
    const feed = h('div', { class: 'podcast-feed' });
    const say = (text) => { note.hidden = !text; note.textContent = text ?? ''; };

    const drawNew = () => {
      const list = saved(), max = info.maxArticles;
      for (const id of picked) if (!list.some((a) => a.id === id)) picked.delete(id);
      const missing = [!info.ready.claude && t('Il faut une clé Anthropic (Réglages → Résumé par courriel) pour écrire le dialogue.'),
        !info.ready.voices && t('Il faut une clé Google Text-to-Speech, qu’un administrateur saisit dans Réglages → Clés partagées.')].filter(Boolean);
      const rows = list.map((a) => {
        const on = picked.has(a.id);
        return h('button', { class: 'pick', type: 'button', role: 'checkbox', 'aria-checked': String(on), disabled: !on && picked.size >= max,
          onClick: () => { if (on) picked.delete(a.id); else picked.add(a.id); drawNew(); } },
        icon(on ? 'check-on' : 'check-off'), h('span', {}, raw(a.title || a.link), h('small', {}, raw(a.source ?? ''))));
      });
      const lengths = h('div', { class: 'chips', role: 'group', 'aria-label': 'Durée' }, info.lengths.map((m) =>
        h('button', { class: `pill${choice.minutes === m ? ' on' : ''}`, type: 'button', 'aria-pressed': String(choice.minutes === m), onClick: () => { choice.minutes = m; store(choice); drawNew(); } }, raw(t('{0} min', m)))));
      const voice = (i) => h('select', { class: 'field', 'aria-label': i ? 'Deuxième voix' : 'Première voix', onChange: (e) => { choice.voices[i] = e.target.value; store(choice); } },
        info.voices.map(([name, gender]) => h('option', { value: name, selected: (choice.voices[i] ?? ['Aoede', 'Charon'][i]) === name }, raw(`${name} · ${t(gender === 'f' ? 'voix féminine' : 'voix masculine')}`))));
      const busy = info.episodes.some((e) => e.status === 'working');
      const go = h('button', { class: 'btn primary', type: 'button', disabled: !picked.size || busy || missing.length > 0, onClick: async () => {
        go.disabled = true;
        try {
          const episode = await api('/api/podcast', { method: 'POST', body: { ids: list.filter((a) => picked.has(a.id)).map((a) => a.id), minutes: choice.minutes, voices: [0, 1].map((i) => choice.voices[i] ?? ['Aoede', 'Charon'][i]) } });
          info.episodes = [episode, ...info.episodes];
          picked.clear();
          say('');
          drawAll();
        } catch (error) { say(error.message); go.disabled = false; }
      } }, sfIcon('headphones'), 'Créer l’épisode');
      make.replaceChildren(
        h('h4', {}, 'Nouvel épisode'),
        ...missing.map((text) => h('p', {}, raw(text))),
        list.length
          ? h('p', {}, raw(t('Choisissez jusqu’à {0} articles dans « À lire plus tard » ({1} choisis).', max, picked.size)))
          : h('p', {}, 'Gardez d’abord des articles dans « À lire plus tard » : le balado en parlera.'),
        list.length > 0 && h('div', { class: 'pick-list' }, rows),
        h('div', { class: 'line' }, h('span', { class: 'lbl' }, 'Durée'), lengths),
        h('div', { class: 'line' }, h('span', { class: 'lbl' }, 'Voix'), h('span', { class: 'podcast-voices' }, voice(0), voice(1))),
        h('div', { class: 'actions' }, busy && h('span', { class: 'a-meta' }, 'Un épisode est en préparation.'), go));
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
      const meta = [fmt.ago(e.createdAt), e.status === 'ready' && t('{0} min', Math.max(1, Math.round((e.seconds ?? 0) / 60))), e.hosts?.length === 2 && t('{0} et {1}', e.hosts[0].name, e.hosts[1].name)].filter(Boolean).join(' · ');
      const remove = h('button', { class: 'icon-btn', type: 'button', title: 'Supprimer l’épisode', 'aria-label': t('Supprimer {0}', e.title), hidden: e.status === 'working', onClick: async () => {
        if (!await confirmDialog(t('Supprimer l’épisode ?'), e.title, t('Supprimer'))) return;
        try { info.episodes = await api('/api/podcast/remove', { method: 'POST', body: { id: e.id } }); drawAll(); } catch (error) { say(error.message); }
      } }, icon('trash'));
      const head = h('div', { class: 'podcast-head' }, h('span', {}, h('span', { class: 'a-title' }, raw(e.title)), h('span', { class: 'a-meta' }, raw(meta))), remove);
      if (e.status === 'working') {
        const share = Math.round((e.progress ?? 0) * 100);
        return h('div', { class: 'podcast-episode' }, head, h('progress', { max: 100, value: share, 'aria-label': 'Préparation' }),
          h('span', { class: 'a-meta' }, raw(share < 15 ? t('Claude écrit le dialogue…') : t('Les voix enregistrent… {0} %', share))));
      }
      if (e.status === 'error') return h('div', { class: 'podcast-episode' }, head, h('p', { class: 'error-text' }, raw(e.error ?? t('La création a échoué'))));
      const audio = h('audio', { controls: true, preload: 'none', src: `/api/podcast/${encodeURIComponent(e.id)}.mp3` }), box = h('div', { class: 'podcast-transcript', hidden: true });
      return h('div', { class: 'podcast-episode' }, head, audio,
        h('div', { class: 'chips' },
          h('button', { class: 'btn small', type: 'button', onClick: () => transcript(e, box, audio) }, icon('list'), 'Transcription'),
          h('a', { class: 'btn small', href: `/api/podcast/${encodeURIComponent(e.id)}.mp3`, download: `${e.title}.mp3` }, icon('download'), 'Télécharger')),
        box);
    };

    const drawFeed = () => {
      const copy = async (renew) => {
        try {
          if (renew && !await confirmDialog(t('Nouvelle adresse ?'), t('L’adresse actuelle cessera de fonctionner : il faudra ajouter la nouvelle dans votre app de balados.'), t('Changer'))) return;
          info.feed = (await api('/api/podcast/feed', { method: 'POST', body: { renew } })).feed;
          await copyText(info.feed);
          drawFeed();
        } catch (error) { say(error.message); }
      };
      feed.replaceChildren(h('h4', {}, 'Dans une app de balados'),
        h('p', {}, 'Ajoutez l’adresse de votre fil privé dans Apple Podcasts, Overcast ou une autre app (« Ajouter par adresse ») : chaque nouvel épisode y arrive, et s’écoute écran verrouillé. Gardez cette adresse pour vous : elle suffit pour écouter vos épisodes.'),
        h('div', { class: 'actions' },
          info.feed && h('button', { class: 'btn', type: 'button', onClick: () => copy(true) }, 'Nouvelle adresse'),
          h('button', { class: 'btn', type: 'button', onClick: () => copy(false) }, icon('copy'), info.feed ? 'Copier l’adresse du fil' : 'Créer l’adresse du fil')));
    };

    // Pendant la préparation, on suit l'avancement ; le reste ne change pas.
    const follow = () => {
      clearTimeout(timer);
      if (!info.episodes.some((e) => e.status === 'working')) return;
      timer = setTimeout(async () => {
        try { const fresh = await api('/api/podcast'); const done = !fresh.episodes.some((e) => e.status === 'working'); info = fresh; if (done) drawAll(); else { drawEpisodes(); follow(); } } catch { follow(); }
      }, 3000);
    };
    const drawEpisodes = () => {
      // Un épisode en cours d'écoute ne doit pas s'interrompre : seules les lignes en préparation sont refaites.
      if (episodes.querySelector('audio') && [...episodes.querySelectorAll('audio')].some((a) => !a.paused)) {
        for (const e of info.episodes.filter((x) => x.status === 'working')) { const row = episodeRow(e); row.dataset.id = e.id; episodes.querySelector(`[data-id="${CSS.escape(e.id)}"]`)?.replaceWith(row); }
        return;
      }
      episodes.replaceChildren(h('h4', {}, 'Épisodes'), ...(info.episodes.length ? info.episodes.map((e) => { const row = episodeRow(e); row.dataset.id = e.id; return row; }) : [h('p', {}, 'Aucun épisode pour l’instant.')]));
    };
    const drawAll = () => { drawNew(); drawEpisodes(); drawFeed(); follow(); };

    api('/api/podcast').then((answer) => { info = answer; drawAll(); }).catch((error) => say(error.message));
    make.append(h('span', { class: 'spinner' }));
    return [h('h3', {}, 'Balado'),
      h('p', {}, 'Deux animateurs vous racontent les articles choisis, comme une émission. Le dialogue s’en tient à ce que disent les articles.'),
      note, make, episodes, feed, h('div', { class: 'actions' }, h('button', { class: 'btn primary', type: 'button', onClick: close }, 'Terminé'))];
  }, { cls: 'dialog wide', onClose: () => clearTimeout(timer) });
}
