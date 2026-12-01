// Le tout premier script de la page : il demande au serveur de quoi l'ouvrir, sans attendre que le reste soit lu (voir app.js).
(() => {
  let page = '', lang = '', waits = false;
  try {
    page = localStorage.getItem('lookout.page') ?? '';
    lang = localStorage.getItem('lookout.langue') ?? '';
    waits = Object.keys(localStorage).some((key) => key.startsWith('lookout.attente.'));
  } catch { /* stockage refusé */ }
  // Des changements faits hors connexion attendent, ou l'on regarde un autre profil : l'application le demandera elle-même.
  if (waits || new URLSearchParams(location.search).has('voir')) return;
  lang ||= /^en/i.test((navigator.languages ?? [navigator.language]).find((x) => /^(fr|en)/i.test(x)) ?? '') ? 'en' : 'fr';
  globalThis.lookoutStart = { lang, page, answer: fetch(`/api/start?${new URLSearchParams({ page })}`, { headers: { 'X-Lang': lang, 'X-Requested-With': 'lookout' } }) };
  globalThis.lookoutStart.answer.catch(() => {});
})();
