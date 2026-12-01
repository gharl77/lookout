#!/usr/bin/env python3
"""Génère public/icons.js à partir du paquet @phosphor-icons/core (licence MIT).
Usage : python3 scripts/build-icons.py <dossier package/assets>
Sans dossier : ne remet en place que les icônes dessinées ici (voir EXTRA)."""
import re, sys, json, os
assets = sys.argv[1] if len(sys.argv) > 1 else None
# Symbole SF (nom enregistré dans la configuration) -> icône Phosphor « fill »
SF = {
 "newspaper.fill":"newspaper","globe.americas.fill":"globe-hemisphere-west","globe.europe.africa.fill":"globe-hemisphere-east",
 "building.columns.fill":"bank","megaphone.fill":"megaphone","cpu.fill":"cpu","desktopcomputer":"desktop","iphone":"device-mobile",
 "gamecontroller.fill":"game-controller","atom":"atom","flame.fill":"flame","bolt.fill":"lightning","cloud.sun.fill":"cloud-sun",
 "sun.max.fill":"sun","snowflake":"snowflake","umbrella.fill":"umbrella","thermometer.medium":"thermometer","leaf.fill":"leaf",
 "car.fill":"car","tram.fill":"tram","bicycle":"bicycle","airplane":"airplane","figure.walk":"person-simple-walk","map.fill":"map-trifold",
 "sportscourt.fill":"court-basketball","figure.hockey":"hockey","hockey.puck.fill":"record","soccerball":"soccer-ball","football.fill":"football",
 "basketball.fill":"basketball","baseball.fill":"baseball","tennis.racket":"tennis-ball","flag.checkered":"flag-checkered","trophy.fill":"trophy",
 "figure.run":"person-simple-run","dumbbell.fill":"barbell","chart.line.uptrend.xyaxis":"chart-line-up","dollarsign.circle.fill":"currency-circle-dollar",
 "briefcase.fill":"briefcase","cart.fill":"shopping-cart","house.fill":"house","heart.fill":"heart","film.fill":"film-strip","music.note":"music-note",
 "book.fill":"book","fork.knife":"fork-knife","cross.case.fill":"first-aid-kit","graduationcap.fill":"graduation-cap","star.fill":"star",
 "calendar":"calendar-dots","doc.text.fill":"article","bookmark.fill":"bookmark","tag.fill":"tag","bell.fill":"bell","curlybraces":"brackets-curly","antenna.radiowaves.left.and.right":"broadcast",
}
# Icônes d'interface : nom -> (style, icône Phosphor)
UI = {
 "refresh":("bold","arrow-clockwise"),"grid":("bold","squares-four"),"sliders":("bold","sliders-horizontal"),"more":("bold","dots-three"),
 "left":("bold","caret-left"),"right":("bold","caret-right"),"up":("bold","caret-up"),"down":("bold","caret-down"),
 "widen":("bold","arrows-out-line-horizontal"),"narrow":("bold","arrows-in-line-horizontal"),"hide":("bold","eye-slash"),"show":("bold","eye"),
 "plus":("bold","plus"),"minus":("bold","minus"),"trash":("regular","trash"),"copy":("regular","copy"),
 "check-on":("fill","check-circle"),"check-off":("regular","circle"),"check":("bold","check"),"warning":("fill","warning"),
 "close":("bold","x"),"search":("bold","magnifying-glass"),"pin":("fill","map-pin"),"arrow-up":("bold","arrow-up"),"arrow-down":("bold","arrow-down"),
 "wind":("regular","wind"),"drop":("fill","drop"),"sunset":("fill","sun-horizon"),"thermo":("regular","thermometer-simple"),
 "user":("bold","user"), "users":("regular","users"), "signout":("bold","sign-out"), "key":("regular","key"),
 "reader":("regular","book-open-text"),"gear":("regular","gear"),"gear-bold":("bold","gear"),"drive":("regular","hard-drives"),"link":("bold","link"),"open":("regular","arrow-square-out"),
 "drag":("fill","hand-grabbing"),"offline":("bold","wifi-slash"),"image":("regular","image"),"shield":("fill","shield"),
 "walk":("fill","person-simple-walk"),"car":("fill","car"),"transit":("fill","tram"),"back":("bold","arrow-left"),
 "w-sun":("fill","sun"),"w-moon":("fill","moon-stars"),"w-cloud-sun":("fill","cloud-sun"),"w-cloud-moon":("fill","cloud-moon"),
 "w-cloud":("fill","cloud"),"w-fog":("fill","cloud-fog"),"w-rain":("fill","cloud-rain"),"w-snow":("fill","cloud-snow"),"w-storm":("fill","cloud-lightning"),
 "download":("regular","download-simple"),"upload":("regular","upload-simple"),"reset":("regular","arrow-counter-clockwise"),
}
# Icônes dessinées pour Lookout, sur la même grille (256 × 256).
def stroke(*paths, width=16):
    return "".join(f'<path d="{d}" fill="none" stroke="currentColor" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>' for d in paths)
EXTRA = {
 "sf": {
  "envelope.fill": '<path d="M224,48H32a8,8,0,0,0-8,8V192a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A8,8,0,0,0,224,48Zm-8,144H40V74.19l82.59,75.71a8,8,0,0,0,10.82,0L216,74.19Z"/>',
  "camera.fill": '<path fill-rule="evenodd" d="M208,56H180.28L166.65,35.56A8,8,0,0,0,160,32H96a8,8,0,0,0-6.65,3.56L75.71,56H48A24,24,0,0,0,24,80V192a24,24,0,0,0,24,24H208a24,24,0,0,0,24-24V80A24,24,0,0,0,208,56ZM128,176a44,44,0,1,1,44-44A44,44,0,0,1,128,176Z"/>',
  "note.text": '<path fill-rule="evenodd" d="M208,32H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H152a8,8,0,0,0,5.66-2.34l64-64A8,8,0,0,0,224,152V48A16,16,0,0,0,208,32ZM88,88h80a8,8,0,0,1,0,16H88a8,8,0,0,1,0-16Zm0,40h80a8,8,0,0,1,0,16H88a8,8,0,0,1,0-16Zm32,56H88a8,8,0,0,1,0-16h32a8,8,0,0,1,0,16Z"/>',
  "checklist": stroke("M128,64h88", "M128,128h88", "M128,192h88", "M40,64l16,16,32-32", "M40,128l16,16,32-32", "M40,192l16,16,32-32", width=20),
  "headphones": '<path d="M232,136v56a24,24,0,0,1-24,24H192a24,24,0,0,1-24-24V152a24,24,0,0,1,24-24h23.6a88,88,0,0,0-175.2,0H64a24,24,0,0,1,24,24v40a24,24,0,0,1-24,24H48a24,24,0,0,1-24-24V136a104,104,0,0,1,208,0Z"/>',
  "square.grid.2x2.fill": '<path d="M104,40H56A16,16,0,0,0,40,56v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V56A16,16,0,0,0,104,40Zm96,0H152a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V56A16,16,0,0,0,200,40Zm-96,96H56a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V152A16,16,0,0,0,104,136Zm96,0H152a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V152A16,16,0,0,0,200,136Z"/>',
 },
 "ui": {
  "play": '<path d="M84,48V208a8,8,0,0,0,12.2,6.8l128-80a8,8,0,0,0,0-13.6l-128-80A8,8,0,0,0,84,48Z"/>',
  "pause": '<path d="M72,40h32a12,12,0,0,1,12,12V204a12,12,0,0,1-12,12H72a12,12,0,0,1-12-12V52A12,12,0,0,1,72,40Zm80,0h32a12,12,0,0,1,12,12V204a12,12,0,0,1-12,12H152a12,12,0,0,1-12-12V52A12,12,0,0,1,152,40Z"/>',
  "stop": '<path d="M64,48H192a16,16,0,0,1,16,16V192a16,16,0,0,1-16,16H64a16,16,0,0,1-16-16V64A16,16,0,0,1,64,48Z"/>',
  "share": stroke("M88,104H56a8,8,0,0,0-8,8v96a8,8,0,0,0,8,8H200a8,8,0,0,0,8-8V112a8,8,0,0,0-8-8H168", "M128,152V28", "M88,68l40-40,40,40"),
  "history": stroke("M128,80v48l40,24", "M72,104H32V64", "M67.6,192A88,88,0,1,0,65.8,65.8C54,77.500,43,90,32,104"),
  "mail": stroke("M32,56H224V192a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8Z", "M224,56,128,144,32,56"),
  "base": stroke("M40,216H216", "M56,216V120L128,56l72,64v96", "M104,216V160h48v56"),
  "translate": stroke("M32,64H140", "M86,40V64", "M116,64c0,48-40,88-84,92", "M56,64c2,36,40,76,76,92", "M136,216l44-96,44,96", "M152,184h56"),
  "grip": "".join(f'<circle cx="{x}" cy="{y}" r="15"/>' for x in (92, 164) for y in (60, 128, 196)),
  "edit": stroke("M92,216H48a8,8,0,0,1-8-8V164L164,40a11,11,0,0,1,16,0l36,36a11,11,0,0,1,0,16Z", "M132,72l52,52"),
  "video": '<path d="M40,56H152a16,16,0,0,1,16,16V184a16,16,0,0,1-16,16H40a16,16,0,0,1-16-16V72A16,16,0,0,1,40,56ZM236,83.500v89a8,8,0,0,1-12.400,6.700L184,152.800V103.200l39.600-26.400A8,8,0,0,1,236,83.500Z"/>',
  "clock": stroke("M128,32a96,96,0,1,0,96,96A96,96,0,0,0,128,32Z", "M128,76v52l36,24"),
  "calendar": stroke("M48,52H208a8,8,0,0,1,8,8V208a8,8,0,0,1-8,8H48a8,8,0,0,1-8-8V60A8,8,0,0,1,48,52Z", "M40,96H216", "M84,28V64", "M172,28V64"),
  "note": stroke("M96,96h64", "M96,128h64", "M96,160h32", "M156,216H48a8,8,0,0,1-8-8V48a8,8,0,0,1,8-8H208a8,8,0,0,1,8,8V156Z", "M216,156H156v60"),
 },
}
def inner(style, name):
    f = os.path.join(assets, style, name + ("" if style == "regular" else "-" + style) + ".svg")
    svg = open(f).read()
    return re.sub(r"^<svg[^>]*>|</svg>\s*$", "", svg.strip())
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "icons.js")
if assets: out = {"sf": {k: inner("fill", v) for k, v in SF.items()}, "ui": {k: inner(*v) for k, v in UI.items()}}
else: out = json.loads(re.search(r"export const ICONS = (.*);\s*$", open(dst).read(), re.S).group(1))
for group, icons in EXTRA.items(): out[group].update(icons)
open(dst, "w").write("// Généré par scripts/build-icons.py — icônes Phosphor (MIT, phosphoricons.com)\nexport const ICONS = " + json.dumps(out, ensure_ascii=False) + ";\n")
print("ok", len(out["sf"]), len(out["ui"]), os.path.getsize(dst))
