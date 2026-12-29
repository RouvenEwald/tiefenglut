'use strict';
/* Eigene Waffen: Bauplan, Prüfung, Stärke-Rechnung, Zufall und Umwandlung in Spieldaten.
   Wie bei den Welten reist nur der Bauplan aufs andere Gerät. */

/* Regler: Text, min, max, Schritt, Einheit, Vorgabe */
const GSL = {
  n: ['Geschosse pro Schuss', 1, 24, 1, '', 1], spread: ['Streuung', 0, 120, 1, '°', 3], iv: ['Zeit zwischen zwei Schüssen', 0.03, 3, 0.01, ' s', 0.17], ammo: ['Magazin', 1, 60, 1, ' Schuss', 3], rl: ['Nachladen', 1, 20, 0.5, ' s', 6], spd: ['Tempo', 60, 1800, 10, '', 480], kick: ['Rückstoß', 0, 300, 5, '', 0],
  g: ['Schwerkraft', -200, 400, 10, ' %', 10], life: ['Flugzeit', 0.2, 12, 0.1, ' s', 1.2], acc: ['Beschleunigung', 0, 1800, 20, '', 0], bounce: ['Abprallen', 0, 190, 5, ' %', 0], home: ['Zielsuche', 0, 12, 0.2, '', 0], wave: ['Schlängeln', 0, 120, 5, '°', 0], drag: ['Luftwiderstand', 0, 8, 0.2, '', 0], dig: ['Bohren', 0, 28, 1, '', 0], prox: ['Auslöser', 20, 180, 2, ' weit', 46],
  dmg: ['Direkttreffer', 0, 80, 0.5, '', 5], sd: ['Explosionsschaden', 0, 100, 1, '', 0], sr: ['Explosionsradius', 0, 220, 2, '', 0], ex: ['Krater', 0, 120, 1, '', 3], push: ['Druckwelle', -500, 800, 10, '', 0], burst: ['Splitter', 0, 24, 1, '', 0],
  size: ['Größe', 50, 500, 5, ' %', 100], glow: ['Leuchten', 0, 400, 5, ' %', 100], imp: ['Größe des Effekts', 50, 440, 5, ' %', 100], pitch: ['Tonhöhe', 20, 440, 5, ' %', 100],
  pn: ['Anzahl je Treffer', 1, 12, 1, '', 1], pm: ['Höchstens gleichzeitig', 1, 160, 1, '', 3], pl: ['Lebensdauer', 2, 180, 1, ' s', 14], ph: ['Hülle', 2, 240, 2, '', 20], pv: ['Tempo', 20, 520, 10, '', 90], pr: ['Sichtweite', 80, 1200, 10, '', 280], pd: ['Schaden pro Sekunde', 0, 80, 0.5, '', 8], pt: ['Zeit zwischen zwei Kugeln', 0.04, 2, 0.02, ' s', 0.2], pz: ['Größe des Wesens', 50, 440, 5, ' %', 100], pk: ['Zähigkeit', 0, 100, 5, ' %', 50]
};
/* Was am Einschlag zurückbleibt und von selbst weitermacht (Verhalten in wesen.js).
   lim = höchstens je Treffer / gleichzeitig, mul = Teile je Stück, keys = Regler, def = Vorgaben, val = an simulierten Duellen geeicht, für Spezial- und Hauptwaffe */
const PETS = {
  '': { name: 'Nichts' },
  turm: { name: 'Geschützturm', info: 'Setzt sich am Fels fest, auch an der Decke, und schießt auf Gegner in Sicht.', lim: [4, 100], mul: 1, keys: ['pn', 'pm', 'pl', 'ph', 'pr', 'pt', 'pd', 'pz'], lab: { pd: 'Schaden je Kugel' }, def: { pn: 1, pm: 2, pl: 35, ph: 40, pr: 290, pt: 0.2, pd: 3, pz: 100 }, val: [0.64, 0.6] },
  schaum: { name: 'Wucherschaum', info: 'Bläht sich auf und wuchert von allein immer weiter durch die Höhle. Ätzt und bremst. Weggeschossener Schaum wächst nach.', lim: [6, 160], mul: 5, keys: ['pn', 'pm', 'pl', 'pv', 'pr', 'ph', 'pd', 'pz'], lab: { pn: 'Keime je Treffer', pm: 'Größte Masse', pv: 'Wuchstempo', pr: 'Wittert Gegner bis', ph: 'Hülle je Blase', pz: 'Größe der Blasen' }, def: { pn: 1, pm: 48, pl: 45, pv: 50, pr: 240, ph: 6, pd: 12, pz: 100 }, val: [1.18, 2.1] },
  krabbler: { name: 'Krabbler', info: 'Eine Mine auf Beinen: läuft zum Gegner, springt und explodiert.', lim: [8, 100], mul: 1, keys: ['pn', 'pm', 'pl', 'ph', 'pv', 'pr', 'pd', 'pz'], lab: { pd: 'Explosionsschaden' }, def: { pn: 2, pm: 8, pl: 25, ph: 8, pv: 110, pr: 300, pd: 18, pz: 100 }, val: [0.85, 1] },
  schwarm: { name: 'Mückenschwarm', info: 'Fliegt dem Gegner durch die Höhle nach und sticht. Ohne Ziel kreist er um dich.', lim: [6, 100], mul: 1, keys: ['pn', 'pm', 'pl', 'ph', 'pv', 'pr', 'pd', 'pz'], def: { pn: 1, pm: 4, pl: 20, ph: 12, pv: 120, pr: 340, pd: 7, pz: 100 }, val: [1.38, 0.72] },
  wurm: { name: 'Wühlwurm', info: 'Frisst sich quer durch den Fels zum Gegner und hinterlässt Gänge.', lim: [4, 100], mul: 1, keys: ['pn', 'pm', 'pl', 'ph', 'pv', 'pr', 'pd', 'pz'], def: { pn: 1, pm: 2, pl: 20, ph: 30, pv: 110, pr: 420, pd: 14, pz: 100 }, val: [1.01, 1.08] },
  schleim: { name: 'Fließschleim', info: 'Eine zähe Masse: Sie läuft Wände hinunter, tropft in Fäden von der Decke und sammelt sich in Pfützen. Ätzt und bremst.', lim: [8, 100], mul: 8, keys: ['pn', 'pm', 'pl', 'pv', 'pk', 'pd', 'pz'], lab: { pv: 'Fließtempo', pn: 'Menge je Treffer', pm: 'Größte Menge', pz: 'Dicke' }, def: { pn: 3, pm: 36, pl: 45, pv: 70, pk: 50, pd: 12, pz: 100 }, val: [1.15, 1.65] },
  sand: { name: 'Rieselsand', info: 'Rieselt herab, rutscht den Hang hinunter und türmt sich zu neuem Boden auf.', lim: [12, 14], mul: 6, keys: ['pn', 'pd', 'pz'], lab: { pd: 'Schaden je Körnchen', pn: 'Menge je Treffer', pz: 'Größe der Körner' }, def: { pn: 3, pm: 14, pl: 9, pd: 2, pz: 100 }, val: [0.95, 0.47] },
  wucher: { name: 'Wucherwurzel', info: 'Wächst auf den Gegner zu, verzweigt sich und lässt festen Boden stehen.', lim: [6, 100], mul: 1, keys: ['pn', 'pm', 'pl', 'pv', 'pr', 'pd', 'pz'], lab: { pl: 'Wächst', pz: 'Dicke', pv: 'Wuchstempo' }, def: { pn: 1, pm: 8, pl: 7, pv: 90, pr: 360, pd: 10, pz: 100 }, val: [0.72, 0.49] }
};
/* „Höchstens gleichzeitig“ (pm) gilt wörtlich. So viele Schüsse kommen aus einem Magazin oder in 2 s Dauerfeuer: Danach richtet sich der Vorschlag für pm, solange niemand den Regler selbst angefasst hat (pmh) */
const MASSMAX = 1200, petMax = g => g.pet === 'schleim' || g.pet === 'schaum' ? 800 : 240, petShots = g => { const k = Math.ceil(Math.min(2, g.pl) / g.iv); return Math.max(1, g.slot === 'main' ? Math.min(k, g.stick ? 10 : 40) : g.stick ? g.ammo : Math.min(k, g.ammo)); };
const petNeed = g => g.n * g.pn * petShots(g), petCap = g => Math.min(petMax(g), (g.pet === 'sand' ? Math.max(g.pm, petNeed(g)) : g.pm) * PETS[g.pet].mul);
const pmNeed = g => g.pet && PETS[g.pet].keys.includes('pm') ? Math.ceil(petNeed(g) * (g.pet === 'schaum' ? 0.6 : 1)) : 0; /* so viel braucht pm, damit jeder Schuss etwas hinterlässt */
const fitPm = g => { if (!g.pmh && pmNeed(g) > g.pm) g.pm = Math.min(PETS[g.pet].lim[1], pmNeed(g)); return g; };
/* Teile je Treffer. Reicht der Platz nicht, bekommt jedes Geschoss weniger, aber mindestens eins */
const petLitter = g => { const l = g.pet === 'schaum' ? g.pn : g.pn * PETS[g.pet].mul; return g.pet === 'sand' ? l : Math.max(1, Math.min(l, Math.floor(petMax(g) / (g.n * petShots(g))))); };
function setPet(g, id) { g.pet = PETS[id] ? id : ''; g.pmh = 0; if (id) Object.assign(g, PETS[id].def); }
const PATS = [['streu', 'Zufällig'], ['facher', 'Fächer'], ['neben', 'Nebeneinander'], ['rund', 'Rundum']];
const EFFS = [['', 'Ohne'], ['brand', 'Flammen'], ['blitz', 'Lähmung'], ['erde', 'Baut Erde']];
const FORMS = [['kugel', 'Kugel'], ['strahl', 'Strahl'], ['pfeil', 'Pfeil'], ['rakete', 'Rakete'], ['stern', 'Stern'], ['ring', 'Ring'], ['klinge', 'Säge'], ['kristall', 'Kristall'], ['herz', 'Herz']];
const TRAILS = [['', 'Ohne'], ['licht', 'Lichtband'], ['funken', 'Funken'], ['rauch', 'Rauch'], ['blasen', 'Blasen']];
const IMPS = [['feuer', 'Feuer'], ['welle', 'Druckwelle'], ['splitter', 'Splitter'], ['blitz', 'Blitze'], ['farbe', 'Farbklecks']];
const SNDS = [['mg', 'Knattern'], ['laser', 'Zapp'], ['schrot', 'Wumms'], ['plasma', 'Plopp'], ['rakete', 'Zisch'], ['wurf', 'Wurf'], ['blitz', 'Blitz'], ['feuer', 'Fauchen']];
const PALETTE = ['#ff5f45', '#ff9a3a', '#ffd257', '#b6e34a', '#4fd58a', '#35d6c3', '#5ab8ff', '#7a7dff', '#b277ff', '#ff6fc8', '#f6ebdc', '#8d8794'];

function newGun(slot) {
  const g = { v: 1, id: 'g' + uid().slice(1), name: 'Neue Waffe', slot: slot || 'main', pat: 'streu', stick: 0, eff: '', pet: '', pmh: 0, form: 'kugel', c1: '#fff1c4', c2: '#ff9a3a', trail: '', look: 'feuer', snd: 'mg' };
  for (const k in GSL) g[k] = GSL[k][5]; return g;
}
function fixGun(o) {
  if (!o || typeof o !== 'object') return null; const g = newGun(o.slot === 'spec' ? 'spec' : 'main'), one = (l, v, d) => l.some(e => e[0] === v) ? v : d;
  g.id = /^g[a-z0-9]{3,24}$/.test(o.id) ? o.id : g.id; g.name = String(o.name || 'Waffe').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) || 'Waffe';
  for (const k in GSL) { const [, a, b, , , d] = GSL[k]; g[k] = Number.isFinite(o[k]) ? clamp(Math.round(o[k] * 100) / 100, a, b) : d; }
  for (const k of ['n', 'ammo', 'burst']) g[k] = Math.round(g[k]);
  g.pat = one(PATS, o.pat, 'streu'); g.eff = one(EFFS, o.eff, ''); g.form = one(FORMS, o.form, 'kugel'); g.trail = one(TRAILS, o.trail, ''); g.look = one(IMPS, o.look, 'feuer'); g.snd = one(SNDS, o.snd, 'mg'); g.stick = o.stick ? 1 : 0;
  if (o.pet === 'glibber') o = { ...o, ...PETS.schaum.def, pet: 'schaum', pz: o.pz ?? 100 }; /* den Glibber gibt es nicht mehr */
  for (const k in GSL) if (k[0] === 'p' && k.length === 2 && Number.isFinite(o[k])) g[k] = clamp(o[k], GSL[k][1], GSL[k][2]);
  g.pet = typeof o.pet === 'string' && Object.hasOwn(PETS, o.pet) ? o.pet : ''; for (const k of ['pn', 'pm', 'pl']) g[k] = Math.round(g[k]); if (g.pet) { const l = PETS[g.pet].lim; g.pn = Math.min(g.pn, l[0]); g.pm = Math.min(g.pm, l[1]); }
  for (const k of ['c1', 'c2']) if (/^#[0-9a-fA-F]{6}$/.test(o[k])) g[k] = o[k].toLowerCase();
  if (!Number.isFinite(o.iv) && o.rate > 0) g.iv = clamp(Math.round(100 / o.rate) / 100, GSL.iv[1], GSL.iv[2]); /* ältere Codes kannten Schüsse pro Sekunde */
  g.iv = Math.max(g.iv, Math.ceil(g.n * 1.25) / 100); /* höchstens 80 Geschosse je Sekunde */
  if (o.pmh !== undefined) g.pmh = o.pmh ? 1 : 0; else if (g.pet) { if (g.pm === 1) g.pmh = 1; else fitPm(g); } /* ältere Waffen: früher hob das Spiel die Zahl heimlich an, jetzt steht sie am Regler. Eine 1 bleibt eine 1 */
  return g;
}

/* Geschätzte Stärke: 100 entspricht einer eingebauten Waffe derselben Art */
function gunPower(g, q = 1) { /* q = Anteil des Schadens, der gelten soll */
  const dmg = g.dmg * q, sd = g.sd * q, brand = g.eff === 'brand' ? 6 * q : 0, rate = 1 / g.iv;
  const rad = g.spread / 57.3, sr = g.sr || (g.push || g.eff === 'blitz' ? 30 : 0);
  /* Die Zahlen sind an simulierten Duellen geeicht: gemessener Schaden pro Minute gegen eingebaute Waffen */
  const lead = Math.min(1, g.home / 3), aim = rad * 1.6 * (1 - lead * 0.8), many = g.n > 1;
  let p = clamp(0.35 + (g.spd + g.acc * 0.35) / 900, 0.4, 1.05) * (many && g.pat === 'rund' ? Math.min(1, 1.1 / g.n + lead * 0.4) : g.pat === 'neben' || g.pat === 'facher' && !many ? 1 : 1 / (1 + aim));
  p = (p + sr / 260) * (1 + g.home * 0.28) * (1 + g.bounce / 700) * (g.dig ? 1.1 : 1) / (1 + g.wave / 23 * (1 - lead * 0.6) * (1 - Math.min(0.75, sr / 90))) / (1 + g.kick * Math.min(rate, 260 / Math.max(1, g.kick)) / 700);
  const reach = Math.pow(clamp(g.spd * g.life / (1 + g.drag * 0.6) / 320, 0.12, 1), 0.7);
  let hit = dmg + sd * Math.min(0.95, 0.45 + sr / 130) + g.burst * (dmg * 0.35 + sd * 0.4 * (0.3 + sr / 340)) * 1.05 + brand + Math.abs(g.push) * 0.004;
  if (g.stick) { hit = (sd * (0.3 + sr / 170) + g.burst * sd * 0.1 + brand) * Math.sqrt(g.prox / 46); p = 0.5; }
  if (g.slot === 'main') p /= 1 + Math.abs(g.push) / 450;
  const main = g.slot === 'main', all = main ? g.n * rate : g.n * g.ammo / (g.ammo / rate + g.rl);
  /* Viele Minen gehen zusammen hoch und treffen oft niemanden: gemessen wächst die Wirkung nur mit der 0,38. Potenz */
  const sec = g.stick ? 0.62 * Math.pow(all / 0.62, 0.38) * (main ? 1.3 : 1) : all;
  let v = hit * p * (g.stick ? 1 : reach) * sec * (g.eff === 'erde' ? 0.4 : 1) + Math.min(60, sec) * g.ex * g.ex * 0.0035 + petPower(g, q, g.stick ? sec * 0.5 : sec); if (g.eff === 'blitz') v += main ? 9 : 3;
  return Math.max(1, Math.round(v / (main ? 43 : 16) * 100));
}

/* Beitrag der Wesen: wie viele gleichzeitig leben, was sie anrichten können und wie oft sie dazu kommen */
function petPower(g, q, sec) {
  if (!g.pet) return 0; const P = PETS[g.pet], cap = petCap(g), rate = sec * petLitter(g), live = Math.min(cap, rate * g.pl), d = g.pd * q, tough = 0.75 + 0.25 * Math.min(2, g.ph / P.def.ph || 1), run = Math.pow(g.pv / (P.def.pv || g.pv), 0.15) * Math.pow(g.pr / (P.def.pr || g.pr), 0.12), big = Math.pow(g.pz / 100, 0.4);
  /* Im simulierten Duell gemessen: Die Wirkung wächst fast gerade mit der Zahl. Was aus älteren Magazinen übrig ist, steht oft weit weg und zählt nur zum Teil (w) */
  const main = g.slot === 'main', bend = (x, a, e) => x > a ? a * Math.pow(x / a, e) : x, crowd = w => { const b = Math.min(live, Math.max(petNeed(g), 2.2)); return b + (live - b) * (main ? 0.8 : w); };
  const work = g.pet === 'turm' ? crowd(0.2) * d / g.pt * Math.pow(g.pr / 290, 0.3) * tough : g.pet === 'krabbler' ? (main ? bend(Math.min(rate, cap / 4), 3, 0.45) : Math.min(rate, cap / 4)) * d * run * tough : g.pet === 'sand' ? bend(rate, 6, 0.15) * d : g.pet === 'schleim' ? Math.pow(live / 25, 0.1) * d * big : g.pet === 'schaum' ? (1 - Math.exp(-Math.min(cap, rate * g.pl * (1 + Math.pow(g.pl * g.pv / (20 * g.pz / 100), 1.5) / 3)) / 16)) * d * Math.pow(run, 0.8) : (g.pet === 'wucher' ? Math.pow(Math.min(cap, main ? 8 : 3), 0.6) * Math.pow(g.pl / 7, 0.3) : Math.pow(crowd(0.5), g.pet === 'schwarm' && !main ? 0.87 : 1)) * d * run * tough * big;
  return work * P.val[main ? 1 : 0];
}

/* Ausgleich: Anteil von Direkt-, Explosions- und Flammenschaden, mit dem die Waffe auf Stärke 100 kommt.
   Feuerrate, Nachladen, Krater und Druckwelle bleiben, wie sie eingestellt sind. */
function fairShare(g) {
  if (gunPower(g) <= 102) return 1; let a = 0.001, b = 1; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (gunPower(g, m) > 100) b = m; else a = m; } return a;
}

/* Wie viele Geschosse einer Waffe gleichzeitig da sein dürfen. Minen: alles, was in ihren 30 s gelegt wird, mindestens
   ein ganzes Magazin. Sucher und Bohrer: alles, was gerade fliegt. Darüber weicht das älteste. */
const MINES = 240;
function shotCap(g) {
  const rate = g.slot === 'main' ? g.n / g.iv : g.n * g.ammo / (g.ammo * g.iv + g.rl);
  if (g.stick) return clamp(Math.ceil(Math.max(g.slot === 'main' ? 0 : g.n * g.ammo, rate * 30)), 14, MINES);
  return g.home || g.dig ? clamp(Math.ceil(g.n / g.iv * Math.min(g.life, 2.5)), 14, 120) : 160;
}

/* Trägt eine eigene Waffe in die Tabellen eines Spiels ein */
function addGun(G, key, g, fair) {
  const q = fair ? fairShare(g) : 1, z = g.size / 100, sr = g.sr || (g.push || g.eff === 'blitz' ? 30 : 0), look = { own: g, fx: key, name: g.name };
  const dirt = g.eff === 'erde' ? Math.max(12, g.ex) : 0, base = { ...look, g: g.g / 150, r: 2 + 2.2 * z, bounce: g.bounce / 100, eff: g.eff, dirt };
  G.kinds[key] = { ...base, life: g.stick ? 30 : g.life, dmg: g.stick ? 0 : g.dmg * q, ex: dirt ? 0 : g.ex, sr, sd: g.sd * q, push: g.push, burst: g.burst, drag: g.drag, wave: g.wave / 57.3, home: g.home, dig: g.dig ? Math.max(5, g.dig) : 0,
    acc: g.acc || g.home ? Math.max(1, g.acc) : 0, vmax: Math.min(1900, g.spd + g.acc * 1.3) + 1, nest: !!g.pet, sync: g.home > 0 || !!g.stick, cap: shotCap(g) };
  if (g.stick) Object.assign(G.kinds[key], { stick: true, arm: 0.6, prox: g.prox, hp: 8, bounce: 0, dig: 0 });
  if (g.burst) G.kinds[key + '~'] = { ...base, g: 1, life: 1.5, r: 1.6 + 1.3 * z, dmg: g.dmg * 0.35 * q, ex: dirt ? 0 : Math.min(18, g.ex * 0.5), sr: g.sr * 0.5, sd: g.sd * 0.4 * q, push: g.push * 0.3, eff: '', dirt: 0, small: true, cap: 160 };
  if (g.eff === 'brand') G.kinds[key + '^'] = { ...SHOTS.feuer, burn: SHOTS.feuer.burn * q, as: 'feuer', name: g.name, small: true };
  if (g.pet) {
    const P = PETS[g.pet], pz = g.pz / 100, R = { turm: 8, schaum: 7, krabbler: 6, schwarm: 9, wurm: 6, schleim: 5, sand: 4, wucher: 5 }[g.pet], pet = G.kinds[key + '*'] = { ...look, fx: key + '*', quiet: true, small: g.pet !== 'krabbler', pet: g.pet, z: pz, r: R * pz, life: g.pl, hp: P.keys.includes('ph') ? g.ph : 0, v: g.pv, see: g.pr, beat: g.pt, dmg: g.pd * q, litter: petLitter(g), cap: petCap(g), sync: true, slow: P.mul > 1, mass: g.pet === 'schleim' || g.pet === 'schaum', thick: g.pk / 100 };
    if (g.pet === 'turm') G.kinds[key + '!'] = { ...look, small: true, quiet: true, pew: true, g: 0, life: Math.max(0.5, g.pr / 480), r: 3, dmg: g.pd * q, ex: 2, sr: 0, sd: 0, push: 0, burst: 0, eff: '', dirt: 0, bounce: 0, cap: 160 };
  }
  G.guns[key] = { id: key, name: g.name, own: g, shot: key, n: g.n, pat: g.pat, spread: g.spread / 57.3, spd: g.spd, cd: g.iv, ammo: g.ammo, rl: g.rl, kick: Math.min(g.kick, 260 * g.iv), hold: true, share: q, ai: [g.sr ? 60 : 20, clamp(g.spd * g.life * 0.9, 120, 400)] };
}

/* ---------- Vorlagen und Zufall ---------- */
const PRESETS = [
  ['Schnellfeuer', { slot: 'main', iv: 0.09, dmg: 4, spd: 540, life: 1, spread: 3, ex: 3, form: 'kugel', c1: '#fff1c4', c2: '#ff9a3a', snd: 'mg' }],
  ['Strahler', { slot: 'main', iv: 0.22, n: 2, pat: 'neben', dmg: 5, spd: 800, life: 0.8, g: 0, ex: 2, form: 'strahl', c1: '#ffffff', c2: '#ff5f45', snd: 'laser', glow: 130 }],
  ['Schrot', { slot: 'main', iv: 0.67, n: 7, spread: 17, dmg: 5, spd: 470, life: 0.5, ex: 3, form: 'kugel', c1: '#ffe3b8', c2: '#ff8a4a', snd: 'schrot', kick: 25 }],
  ['Sägeblatt', { slot: 'main', iv: 0.45, dmg: 13, spd: 380, life: 2, g: 0, bounce: 90, spread: 1, ex: 4, form: 'klinge', c1: '#c9ced6', c2: '#5ab8ff', snd: 'wurf', size: 140 }],
  ['Rakete', { slot: 'spec', ammo: 3, iv: 0.5, rl: 5.5, dmg: 18, sd: 26, sr: 58, ex: 27, spd: 180, acc: 600, life: 3, g: 0, spread: 0, form: 'rakete', c1: '#e9e2d6', c2: '#ff8a3a', trail: 'rauch', snd: 'rakete' }],
  ['Granate', { slot: 'spec', ammo: 3, iv: 0.45, rl: 5.5, dmg: 8, sd: 34, sr: 70, ex: 33, spd: 290, life: 1.9, g: 150, bounce: 65, spread: 0, form: 'kugel', c1: '#7fb556', c2: '#b6e34a', snd: 'wurf', size: 130, glow: 50 }],
  ['Schwarm', { slot: 'spec', ammo: 2, n: 5, pat: 'facher', spread: 35, iv: 0.67, rl: 8, dmg: 5, sd: 5, sr: 26, ex: 8, spd: 220, home: 3.4, life: 3.2, g: 0, form: 'pfeil', c1: '#e6d8ff', c2: '#b277ff', trail: 'licht', snd: 'rakete', look: 'welle' }],
  ['Mine', { slot: 'spec', ammo: 3, iv: 0.45, rl: 8, sd: 42, sr: 74, ex: 30, spd: 120, g: 100, stick: 1, prox: 46, form: 'stern', c1: '#8f8794', c2: '#ff5f45', snd: 'wurf', size: 120 }],
  ['Bohrer', { slot: 'spec', ammo: 2, iv: 0.62, rl: 7, dmg: 14, sd: 28, sr: 64, ex: 32, spd: 250, dig: 9, life: 2.4, g: 0, spread: 0, form: 'rakete', c1: '#d99a3a', c2: '#ffd257', trail: 'funken', snd: 'rakete' }],
  ['Feuerwerk', { slot: 'spec', ammo: 1, iv: 1, rl: 7, dmg: 8, sd: 14, sr: 42, ex: 16, spd: 280, life: 0.9, g: 60, burst: 11, form: 'stern', c1: '#ffd257', c2: '#ff6fc8', trail: 'funken', look: 'splitter', snd: 'wurf', size: 130, glow: 160 }],
  ['Schaumspritze', { slot: 'main', iv: 0.5, dmg: 5, spd: 380, life: 1.6, g: 40, spread: 2, ex: 0, pet: 'schaum', pn: 1, pm: 40, pl: 25, pv: 45, pr: 200, ph: 4, pd: 5, pz: 75, form: 'kugel', c1: '#ffffff', c2: '#9fd8ff', trail: 'blasen', look: 'farbe', snd: 'plasma', size: 130 }],
  ['Geschützturm', { slot: 'spec', ammo: 1, iv: 0.5, rl: 14, dmg: 4, spd: 240, life: 2.5, g: 90, spread: 0, ex: 0, pet: 'turm', form: 'kristall', c1: '#a49bb0', c2: '#ff5f45', snd: 'wurf', size: 120, look: 'splitter' }],
  ['Schaumbombe', { slot: 'spec', ammo: 2, iv: 0.5, rl: 9, dmg: 4, spd: 300, life: 2.2, g: 90, spread: 0, ex: 0, pet: 'schaum', form: 'kugel', c1: '#ffffff', c2: '#ff9ed2', trail: 'blasen', look: 'farbe', snd: 'plasma', size: 170, glow: 120 }],
  ['Krabbelminen', { slot: 'spec', ammo: 2, iv: 0.5, rl: 9, dmg: 3, spd: 280, life: 2.2, g: 100, spread: 0, ex: 0, pet: 'krabbler', pn: 3, pm: 12, form: 'stern', c1: '#8f8794', c2: '#ff9a3a', snd: 'wurf', size: 130 }],
  ['Mückennest', { slot: 'spec', ammo: 1, iv: 0.5, rl: 9, dmg: 3, spd: 260, life: 1.6, g: 60, spread: 0, ex: 0, pet: 'schwarm', form: 'kugel', c1: '#3a3040', c2: '#ffd257', trail: 'funken', look: 'splitter', snd: 'wurf', size: 140, glow: 60 }],
  ['Wühlwurm', { slot: 'spec', ammo: 1, iv: 0.5, rl: 9, dmg: 4, spd: 300, life: 2, g: 60, spread: 0, ex: 6, pet: 'wurm', form: 'pfeil', c1: '#ffd9c8', c2: '#ff6fc8', snd: 'wurf', size: 150, look: 'splitter' }],
  ['Schleimbombe', { slot: 'spec', ammo: 2, iv: 0.5, rl: 8, dmg: 4, spd: 300, life: 2, g: 90, spread: 0, ex: 0, pet: 'schleim', form: 'kugel', c1: '#f0ffb0', c2: '#b6e34a', trail: 'blasen', look: 'farbe', snd: 'plasma', size: 180, glow: 130 }],
  ['Sandsack', { slot: 'spec', ammo: 3, iv: 0.45, rl: 6, dmg: 6, spd: 320, life: 2, g: 80, spread: 0, ex: 0, pet: 'sand', form: 'kugel', c1: '#e8cf9a', c2: '#d99a3a', trail: 'rauch', look: 'splitter', snd: 'wurf', size: 160, glow: 20 }],
  ['Wucherbohne', { slot: 'spec', ammo: 1, iv: 0.5, rl: 8, dmg: 4, spd: 300, life: 1.8, g: 80, spread: 0, ex: 0, pet: 'wucher', form: 'herz', c1: '#c8f0a0', c2: '#4fd58a', trail: 'licht', look: 'farbe', snd: 'wurf', size: 130 }]
];
const preset = i => { const g = newGun(); if (PRESETS[i][1].pet) setPet(g, PRESETS[i][1].pet); Object.assign(g, PRESETS[i][1], { name: PRESETS[i][0] }); fitPm(g); level100(g); return fitPm(g); };
const GNAMES = [['Glut', 'Frost', 'Nacht', 'Funken', 'Donner', 'Sternen', 'Rost', 'Gift', 'Blitz', 'Schatten', 'Zucker', 'Kreisch', 'Mond', 'Dampf'], ['speier', 'nadel', 'peitsche', 'hammer', 'schleuder', 'beißer', 'regen', 'kreisel', 'wespe', 'faust', 'lanze', 'krach', 'spucker']];

/* Zufällige Werte rund um eine Vorlage, danach auf Stärke 100 gebracht */
function rollGun(g, slot) {
  const R = Math.random, l = PRESETS.map((p, i) => i).filter(i => !slot || PRESETS[i][1].slot === slot), p = preset(l[R() * l.length | 0]);
  for (const k in GSL) if (!['size', 'glow', 'imp', 'pitch'].includes(k)) g[k] = p[k]; for (const k of ['slot', 'pat', 'stick', 'eff', 'pet']) g[k] = p[k];
  const j = (k, a, b) => { const s = GSL[k]; g[k] = clamp(Math.round(g[k] * (a + R() * (b - a)) / s[3]) * s[3], s[1], s[2]); }, add = (k, c, a, b) => { if (R() < c) g[k] = Math.round((a + R() * (b - a)) / GSL[k][3]) * GSL[k][3]; };
  for (const k of ['iv', 'dmg', 'sd', 'spd', 'life', 'ex', 'sr', 'acc']) j(k, 0.6, 1.5);
  g.iv = Math.max(g.iv, 0.08);
  if (R() < 0.3) { g.n = 1 + (R() * 6 | 0); g.pat = PATS[R() * 4 | 0][0]; g.spread = 8 + (R() * 38 | 0); }
  add('bounce', 0.22, 50, 95); add('home', 0.18, 1, 4); add('wave', 0.2, 15, 55); add('burst', 0.16, 3, 9); add('push', 0.2, -200, 320); add('kick', 0.15, 10, 80); add('dig', 0.1, 5, 12); add('g', 0.25, -60, 150); if (R() < 0.24) g.eff = EFFS[1 + (R() * 3 | 0)][0];
  if (!g.pet && R() < (g.slot === 'spec' ? 0.22 : 0.1)) { const l = Object.keys(PETS); setPet(g, l[1 + (R() * (l.length - 1) | 0)]); if (g.slot === 'main') { g.pm = Math.min(g.pm, 4); g.pn = 1; g.pl = Math.min(g.pl, 8); } }
  if (g.pet) { for (const k of ['pl', 'ph', 'pv', 'pr', 'pd', 'pt', 'pz']) j(k, 0.65, 1.5); const l = PETS[g.pet].lim; g.pn = clamp(g.pn + (R() * 3 | 0) - 1, 1, l[0]); g.pm = clamp(Math.max(g.pn, g.pm + (R() * 3 | 0) - 1), 1, l[1]); g.n = Math.min(g.n, 3); }
  if (g.g > 60 && !g.stick) g.spd = Math.max(g.spd, 340); g.wave = Math.min(g.wave, Math.round(1900 / g.spd) * 5); /* sonst pendelt es am Gegner vorbei */
  if (!g.stick) g.life = Math.max(g.life, Math.min(3, Math.ceil(3400 / g.spd) / 10)); /* soll den Gegner auch erreichen */
  if (g.pat === 'facher' && g.n % 2 === 0) g.n++; /* sonst geht die Mitte des Fächers leer aus */
  g.pmh = 0; Object.assign(g, fixGun(g)); fitPm(g); level100(g); fitPm(g); rollLook(g); g.name = rollName();
}
const rollName = () => { const R = Math.random; return GNAMES[0][R() * GNAMES[0].length | 0] + GNAMES[1][R() * GNAMES[1].length | 0]; };
function rollLook(g) {
  const R = Math.random, pick = l => l[R() * l.length | 0]; g.form = pick(FORMS)[0]; g.c2 = pick(PALETTE.slice(0, 10)); g.c1 = R() < 0.5 ? '#ffffff' : pick(PALETTE); g.trail = pick(TRAILS)[0]; g.look = pick(IMPS)[0]; g.snd = pick(SNDS)[0];
  g.size = 80 + (R() * 17 | 0) * 5; g.glow = 40 + (R() * 30 | 0) * 5; g.imp = 80 + (R() * 17 | 0) * 5; g.pitch = 70 + (R() * 19 | 0) * 5;
}
/* Auf Stärke 100 bringen: zuerst über den Schaden, Takt und Nachladen nur, wenn das nicht reicht */
function level100(g) {
  const half = v => Math.round(v * 2) / 2;
  for (let i = 0; i < 30; i++) {
    const p = gunPower(g); if (p > 95 && p < 105) return; const q = clamp(100 / p, 0.6, 1.6), d = g.dmg, s = g.sd, e = g.pd; if (g.pet) g.pd = clamp(half(e * q), 0.5, 40);
    g.dmg = clamp(half(g.dmg * q), g.sd || g.pet ? 0 : 1, 40); g.sd = clamp(Math.round(g.sd * q), 0, 50);
    if (g.dmg === d && g.sd === s && g.pd === e) { if (i < 24 && (q > 1 ? d < 40 : d > 1) && Math.abs(p - 100) < 14) { g.dmg = d + (q > 1 ? 0.5 : -0.5); if (Math.abs(gunPower(g) - 100) > Math.abs(p - 100)) { g.dmg = d; return; } } else if (g.slot === 'main') g.iv = clamp(Math.round(g.iv / q * 100) / 100, Math.max(0.07, g.n / 40), 3); else g.rl = clamp(half(g.rl / q), 2, 20); }
  }
}

/* ---------- Zeichnen ---------- */
function drawGun(c, k, h, t, lite) { /* lite = ohne Leuchten, wenn sehr viel unterwegs ist */
  const g = k.own, z = g.size / 100 * (k.small ? 0.6 : 1), P = (pts, f) => { c.fillStyle = f; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); }, C = (x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  if (g.glow && !lite) { c.globalCompositeOperation = 'lighter'; const q = c.globalAlpha; c.globalAlpha = q * Math.min(1, g.glow / 100); const s = (6 + 7 * z) * (0.7 + g.glow / 200) * (1 + Math.sin(t * 24 + (h.ph || 0)) * 0.08); dot(c, g.c2, 0, 0, s); if (g.glow > 100) dot(c, g.c2, 0, 0, s * 0.8); c.globalAlpha = q; c.globalCompositeOperation = 'source-over'; }
  c.save(); c.scale(z, z); const dk = shade(g.c1, -0.4), li = shade(g.c1, 0.5);
  switch (g.form) {
    case 'strahl': c.fillStyle = g.c2; c.fillRect(-13, -1.9, 24, 3.8); c.fillStyle = g.c1; c.fillRect(-12, -0.9, 23, 1.8); break;
    case 'pfeil': P([[8, 0], [-6, -4.4], [-3, 0]], g.c1); P([[8, 0], [-6, 4.4], [-3, 0]], dk); break;
    case 'rakete': P([[-3, -2], [-8, -5.4], [-8, 5.4], [-3, 2]], g.c2); c.fillStyle = g.c1; c.fillRect(-7, -2.4, 12, 4.8); c.fillStyle = dk; c.fillRect(-7, 0.6, 12, 1.8); P([[5, -2.4], [9.6, 0], [5, 2.4]], g.c2); break;
    case 'stern': c.rotate(t * 5); { const p = []; for (let i = 0; i < 10; i++) { const a = i * 0.6283, r = i % 2 ? 2.9 : 7; p.push([Math.cos(a) * r, Math.sin(a) * r]); } P(p, g.c1); } C(0, 0, 1.9, g.c2); break;
    case 'ring': c.lineWidth = 2.4; c.strokeStyle = g.c1; c.beginPath(); c.ellipse(0, 0, 4, 6.6, 0, 0, 7); c.stroke(); c.lineWidth = 1; c.strokeStyle = g.c2; c.beginPath(); c.ellipse(0, 0, 5.6, 8.4, 0, 0, 7); c.stroke(); break;
    case 'klinge': c.rotate(t * 22); { const p = []; for (let i = 0; i < 8; i++) { const a = i * 0.7854; p.push([Math.cos(a) * 7.4, Math.sin(a) * 7.4], [Math.cos(a + 0.55) * 4.6, Math.sin(a + 0.55) * 4.6]); } P(p, g.c1); } C(0, 0, 3.4, dk); C(0, 0, 1.6, g.c2); break;
    case 'kristall': P([[9, 0], [0, -4], [-7, 0]], li); P([[9, 0], [0, 4], [-7, 0]], g.c1); P([[0, -4], [1.6, 0], [0, 4], [-2.4, 0]], dk); break;
    case 'herz': c.rotate(-(h.a || 0) + Math.sin(t * 6) * 0.2); c.fillStyle = g.c1; c.beginPath(); c.moveTo(0, 6.4); c.bezierCurveTo(-10, -0.6, -5.6, -7.6, 0, -2.6); c.bezierCurveTo(5.6, -7.6, 10, -0.6, 0, 6.4); c.fill(); C(-2.6, -2.2, 1.3, li); break;
    default: C(0, 0, 4, g.c1); C(-1.1, -1.2, 1.7, li);
  }
  if (k.arm && h.stuck && t * 1.6 % 1 < 0.35) C(0, 0, 2.2, g.c2);
  c.restore();
}

/* Spur hinter dem Geschoss, in Weltkoordinaten */
function drawTrail(v, c, k, h, dt) {
  const g = k.own, z = g.size / 100 * (k.small ? 0.6 : 1), R = Math.random; if (!g.trail || h.stuck) return;
  if (g.trail === 'licht') {
    const q = h.tr || (h.tr = []); q.push(h.x, h.y); if (q.length > 26) q.splice(0, 2); if (q.length < 6) return; c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = g.c2; c.lineCap = 'round'; const n = q.length / 2;
    for (let i = 1; i < n; i++) { c.globalAlpha = i / n * 0.75; c.lineWidth = i / n * 5 * z; c.beginPath(); c.moveTo(q[i * 2 - 2], q[i * 2 - 1]); c.lineTo(q[i * 2], q[i * 2 + 1]); c.stroke(); } c.restore();
  } else if (R() < dt * 34) {
    if (g.trail === 'funken') v.add(0, h.x, h.y, (R() - 0.5) * 60, (R() - 0.5) * 60, 0.4, 4 * z, R() < 0.5 ? g.c1 : g.c2, 60); else if (g.trail === 'rauch') v.add(1, h.x, h.y, 0, -8, 0.7, 7 * z, ''); else v.add(3, h.x, h.y, 0, -20, 0.6, 7 * z, g.c2);
  }
}

/* Einschlag im gewählten Stil */
function gunImpact(v, G, k, x, y, r, n) {
  const g = k.own, R = Math.random, q = g.imp / 100 * (k.small ? 0.6 : 1), s = Math.min(150, Math.max(7, r, (k.sr || 0) * 0.42) * q), gl = 0.4 + g.glow / 160, m = Math.min(22, 4 + s * 0.4) | 0, P = (ty, sp, l, z, col, gr) => { const a = R() * 6.28, u = sp * (0.35 + R() * 0.65); v.add(ty, x, y, Math.cos(a) * u, Math.sin(a) * u, l * (0.6 + R() * 0.6), z, col, gr); };
  v.add(0, x, y, 0, 0, 0.3, Math.min(400, s * 2.4 * gl), g.c2);
  if (g.look === 'feuer') { for (let i = 0; i < m; i++) P(0, 90 + s * 3.4, 0.6, 3 + R() * 6, R() < 0.5 ? g.c1 : g.c2, 90); if (s > 12) for (let i = 0; i < 4; i++) v.add(1, x + (R() - 0.5) * s, y + (R() - 0.5) * s, 0, -20, 1.1, s * 0.75, ''); }
  else if (g.look === 'welle') { for (let i = 0; i < 3; i++) v.add(3, x, y, 0, 0, 0.3 + i * 0.13, s * (1.3 + i * 0.6), i % 2 ? g.c1 : g.c2); }
  else if (g.look === 'splitter') { for (let i = 0; i < m * 1.4; i++) P(2, 110 + s * 4, 1, 2 + R() * 3, R() < 0.5 ? g.c1 : g.c2, 260); }
  else if (g.look === 'blitz') { for (let i = 0; i < Math.min(6, 2 + s / 12); i++) { const a = R() * 6.28, d = s * (1 + R()); if (v.arcs.length < 40) v.arcs.push({ p: [x, y, x + Math.cos(a) * d, y + Math.sin(a) * d], l: 0.2, c: g.c2 }); } }
  else { for (let i = 0; i < m; i++) { const a = R() * 6.28, d = R() * s * 1.1; v.add(2, x + Math.cos(a) * d, y + Math.sin(a) * d, Math.cos(a) * 20, 14, 1 + R() * 0.8, 3 + R() * 6 * q, R() < 0.65 ? g.c2 : g.c1, 40); } }
  if (r > 3) for (let i = 0; i < Math.min(10, r * 0.35); i++) P(2, 180, 0.9, 1.4 + R() * 2.4, G.lv.rock[R() * 3 | 0], 330);
  v.shake = Math.min(16, v.shake + (s > 10 ? s * 0.13 * n : 0)); Sound.play(s > 24 ? 'boom' : s > 10 ? 'pop' : 'tick', n * Math.min(1, 0.3 + s / 45), clamp(g.pitch / 100, 0.6, 1.6));
}
