// Lookout — widget pour Scriptable (iPhone), en lecture seule : titres, météo et prochain rendez-vous.
// 1. Dans Lookout : Réglages → Mon compte → Clé MCP → créer une clé, puis la copier ici.
// 2. Remplacez ADRESSE (l'adresse de votre Lookout) et CLE.
// 3. Collez ce script dans Scriptable, puis ajoutez un widget Scriptable à l'écran d'accueil et choisissez ce script.
const ADRESSE = 'https://lookout.example.com';
const CLE = 'COLLEZ-LA-CLE-ICI';
const TITRES = config.widgetFamily === 'small' ? 2 : config.widgetFamily === 'large' ? 7 : 3;

const widget = new ListWidget();
widget.backgroundColor = new Color('#111827');
widget.setPadding(12, 14, 12, 14);
const texte = (parent, contenu, taille, couleur = '#F3F4F6', lignes = 1) => {
  const t = parent.addText(String(contenu));
  t.font = Font.systemFont(taille);
  t.textColor = new Color(couleur);
  t.lineLimit = lignes;
  return t;
};

let d = null;
try {
  const r = new Request(`${ADRESSE}/widget?n=${TITRES}`);
  r.headers = { 'X-Lookout-Key': CLE };
  d = await r.loadJSON();
} catch (e) { d = null; }

if (!d || d.error) {
  texte(widget, 'Lookout', 14, '#9CA3AF');
  texte(widget, d?.error ?? 'Lookout ne répond pas.', 12, '#FCA5A5', 3);
} else {
  const ligne = widget.addStack();
  ligne.centerAlignContent();
  if (d.weather) texte(ligne, `${d.weather.temperature}°${d.weather.condition ? ` ${d.weather.condition}` : ''}`, 15, '#93C5FD');
  ligne.addSpacer();
  if (d.weather?.high != null) texte(ligne, `${d.weather.high}° / ${d.weather.low}°`, 12, '#9CA3AF');
  widget.addSpacer(6);
  if (d.next) {
    const quand = d.next.allDay ? 'Aujourd’hui' : new Date(d.next.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    texte(widget, `${quand} · ${d.next.title}`, 12, '#FBBF24');
    widget.addSpacer(4);
  }
  for (const titre of d.headlines) {
    texte(widget, titre.title, 12, '#F3F4F6', 2);
    widget.addSpacer(3);
  }
  widget.url = d.open;
}
widget.refreshAfterDate = new Date(Date.now() + 20 * 60e3);
if (config.runsInWidget) Script.setWidget(widget); else await widget.presentMedium();
Script.complete();
