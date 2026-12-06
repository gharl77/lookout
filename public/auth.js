// Lookout — écrans de connexion et de création du compte administrateur.
import { h, icon, t, api, forgetDevice, confirmDialog, passkeysOffered, passkeySignIn, passkeyDismissed } from './ui.js';
import { MIN_PASSWORD } from './shared.js';

const remembered = () => { try { return localStorage.getItem('lookout.user') ?? ''; } catch { return ''; } };
const remember = (name) => { try { localStorage.setItem('lookout.user', name); } catch { /* stockage indisponible */ } };

/**
 * Affiche l'écran qui convient : création de l'administrateur (première visite) ou connexion.
 * Les champs sont de vrais champs de formulaire, pour que le navigateur ou le gestionnaire de mots de passe
 * puisse proposer d'enregistrer et de remplir le mot de passe.
 */
export function showAuth({ setup, profiles }) {
  document.body.classList.add('signed-out');
  const error = h('p', { class: 'auth-error', role: 'alert', hidden: true });
  const fail = (message) => { error.textContent = message; error.hidden = false; };
  const field = (label, props) => h('label', { class: 'auth-field' }, h('span', {}, label), h('input', { class: 'field', required: true, ...props }));

  let form;
  const restoreInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onChange: async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      await api('/api/restore', { method: 'POST', body: { backup: JSON.parse(await file.text()) } });
      location.reload();
    } catch (err) { fail(err instanceof SyntaxError ? t("Ce fichier n'est pas du JSON valide.") : err.message); }
  } });
  if (setup) {
    const name = field('Votre nom', { name: 'username', autocomplete: 'username', maxlength: '32', autofocus: true });
    const password = field('Mot de passe', { name: 'new-password', type: 'password', autocomplete: 'new-password', minlength: String(MIN_PASSWORD) });
    const confirm = field('Confirmer le mot de passe', { name: 'confirm-password', type: 'password', autocomplete: 'new-password', minlength: String(MIN_PASSWORD) });
    form = h('form', { class: 'auth-card', onSubmit: async (e) => {
      e.preventDefault();
      const [n, p, c] = [name, password, confirm].map((x) => x.querySelector('input').value);
      if (p !== c) return fail(t('Les deux mots de passe ne sont pas identiques'));
      try {
        await api('/api/auth/setup', { method: 'POST', body: { name: n, password: p } });
        remember(n.trim());
        location.reload();
      } catch (err) { fail(err.message); }
    } },
    h('img', { src: new URL('logo.svg', import.meta.url).href, alt: '', width: '64', height: '64' }),
    h('h1', {}, 'Bienvenue dans Lookout'),
    h('p', {}, "Créez le compte administrateur. Il pourra ensuite créer un profil pour chaque personne, avec ses propres réglages."),
    name, password, confirm, error,
    h('button', { class: 'btn primary', type: 'submit' }, 'Créer le compte'),
    // Installation neuve : on peut aussi repartir d'une sauvegarde complète faite ailleurs.
    h('button', { class: 'btn', type: 'button', style: { justifyContent: 'center' }, onClick: () => restoreInput.click() }, 'Restaurer une sauvegarde…'), restoreInput);
  } else {
    const last = remembered();
    // Noms cachés par l'administrateur : celui de la dernière personne connectée sur cet appareil est proposé.
    const start = profiles.find((p) => p.toLowerCase() === last.toLowerCase()) ?? (profiles.length === 1 ? profiles[0] : profiles.length === 0 ? last : '');
    const name = field('Nom', { name: 'username', autocomplete: 'username webauthn', value: start, maxlength: '32', autofocus: !start });
    const password = field('Mot de passe', { name: 'password', type: 'password', autocomplete: 'current-password', autofocus: Boolean(start) });
    const nameInput = name.querySelector('input'), passwordInput = password.querySelector('input');
    const forgotten = h('p', { class: 'auth-note', hidden: true }, 'Mot de passe oublié ? Un administrateur peut vous en donner un nouveau.');
    // Un bouton par profil : on choisit son nom d'un clic, il ne reste que le mot de passe à saisir.
    const chips = profiles.length > 1 && profiles.length <= 12 && h('div', { class: 'auth-profiles', role: 'group', 'aria-label': t('Profils') },
      profiles.map((p) => h('button', { type: 'button', class: 'auth-profile', 'aria-pressed': String(p === start), onClick: (e) => {
        nameInput.value = p;
        for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
        passwordInput.focus();
      } }, h('span', { class: 'avatar-dot' }, p.charAt(0).toUpperCase()), h('span', {}, p))));
    let waiting = null, offeredAt = 0;
    const entered = ({ user }) => { remember(user.name); location.reload(); };
    // Une clé d'accès peut aussi se choisir directement dans le champ du nom, comme un mot de passe enregistré. Cette
    // proposition ne vaut qu'un temps : elle est refaite avant de périmer, et au retour dans la page.
    const offer = async () => {
      waiting?.abort();
      const mine = waiting = new AbortController();
      offeredAt = Date.now();
      try { entered(await passkeySignIn({ conditional: true, signal: mine.signal })); } catch (err) {
        if (mine !== waiting || passkeyDismissed(err) || !err.status) return;
        fail(err.message);
        // Clé refusée : la proposition est refaite. Serveur en panne ou qui redémarre (5xx) : pas de boucle de demandes, la
        // minuterie de dix minutes s'en chargera.
        if (err.status < 500 && err.status !== 429) setTimeout(() => { if (mine === waiting) offer(); }, 2000);
      }
    };
    const again = () => { if (waiting && !document.hidden && form.isConnected && Date.now() - offeredAt > 10 * 60e3) offer(); };
    const passkey = passkeysOffered() && h('button', { class: 'btn', type: 'button', style: { justifyContent: 'center' }, onClick: async () => {
      waiting?.abort();   // la proposition en attente dans le champ laisse la place à la fenêtre
      waiting = null;
      error.hidden = true;
      try { entered(await passkeySignIn()); } catch (err) { if (!passkeyDismissed(err)) fail(err.message); }
    } }, icon('key'), 'Se connecter avec une clé d’accès');
    if (passkey && window.PublicKeyCredential.isConditionalMediationAvailable) {
      window.PublicKeyCredential.isConditionalMediationAvailable().then((can) => {
        if (!can) return;
        offer();
        setInterval(again, 60e3);
        document.addEventListener('visibilitychange', again);
      }).catch(() => {});
    }
    form = h('form', { class: 'auth-card', onSubmit: async (e) => {
      e.preventDefault();
      try {
        const { user } = await api('/api/auth/login', { method: 'POST', body: { name: nameInput.value, password: passwordInput.value } });
        remember(user.name);
        location.reload();
      } catch (err) {
        fail(err.message);
        forgotten.hidden = err.status !== 401;
        passwordInput.select();
      }
    } },
    h('img', { src: new URL('logo.svg', import.meta.url).href, alt: '', width: '64', height: '64' }),
    h('h1', {}, 'Lookout'), chips, name, password, error, forgotten,
    h('button', { class: 'btn primary', type: 'submit' }, 'Se connecter'), passkey,
    h('p', { class: 'auth-note' }, 'Vous resterez connecté sur cet appareil.'));
  }
  document.body.append(h('main', { class: 'auth-screen' }, form));
}

/**
 * Mot de passe provisoire (donné par un administrateur) : la personne choisit le sien avant d'entrer.
 * Le champ du nom, invisible, permet au gestionnaire de mots de passe d'enregistrer le nouveau mot de passe.
 */
export function showPasswordChange(user) {
  document.body.classList.add('signed-out');
  const error = h('p', { class: 'auth-error', role: 'alert', hidden: true });
  const fail = (message) => { error.textContent = message; error.hidden = false; };
  const input = (label, name, focus = false) => h('label', { class: 'auth-field' }, h('span', {}, label),
    h('input', { class: 'field', required: true, name, type: 'password', autocomplete: 'new-password', minlength: String(MIN_PASSWORD), autofocus: focus }));
  const next = input('Nouveau mot de passe', 'new-password', true), confirm = input('Confirmer le mot de passe', 'confirm-password');
  document.body.append(h('main', { class: 'auth-screen' }, h('form', { class: 'auth-card', onSubmit: async (e) => {
    e.preventDefault();
    const [p, c] = [next, confirm].map((x) => x.querySelector('input').value);
    if (p !== c) return fail(t('Les deux mots de passe ne sont pas identiques'));
    try {
      await api('/api/auth/password', { method: 'POST', body: { next: p } });
      location.reload();
    } catch (err) { fail(err.message); }
  } },
  h('img', { src: new URL('logo.svg', import.meta.url).href, alt: '', width: '64', height: '64' }),
  h('h1', {}, t('Bonjour {0}', user.name)),
  h('p', {}, "Le mot de passe que vous venez d'utiliser est provisoire. Choisissez le vôtre : vous seul le connaîtrez."),
  h('input', { type: 'text', name: 'username', autocomplete: 'username', value: user.name, hidden: true }),
  next, confirm, error,
  h('button', { class: 'btn primary', type: 'submit' }, 'Enregistrer et continuer'),
  h('button', { class: 'btn', type: 'button', style: { justifyContent: 'center' }, onClick: signOut }, 'Se déconnecter'))));
}

export async function signOut() {
  // L'appareil cesse de recevoir les notifications du profil qu'on quitte : sur le serveur si possible, ici dans tous les cas.
  try {
    const subscription = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
    if (subscription) {
      await api('/api/push/unsubscribe', { method: 'POST', body: { endpoint: subscription.endpoint } }).catch(() => {});
      await subscription.unsubscribe();
    }
  } catch { /* pas de notifications sur cet appareil */ }
  // Le témoin de session ne s'efface que par le serveur (la page ne peut pas le lire) : sans sa réponse, on reste connecté.
  try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch (error) {
    if (error.status === 401) { await forgetDevice(); location.reload(); return; }   // session déjà close
    if (await confirmDialog(t('Déconnexion impossible'), t('Lookout ne répond pas ({0}) : vous êtes toujours connecté sur cet appareil.', error.message), t('Réessayer'), false)) return signOut();
    return;
  }
  await forgetDevice();   // rien de ce profil ne reste sur l'appareil
  location.reload();
}
