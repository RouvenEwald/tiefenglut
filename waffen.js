'use strict';
/* Eigene Waffen: Bauplan, Prüfung, Stärke-Rechnung, Zufall und Umwandlung in Spieldaten.
   Wie bei den Welten reist nur der Bauplan aufs andere Gerät. */

/* Regler: Text, min, max, Schritt, Einheit, Vorgabe */
const GSL = {
  n: ['Geschosse pro Schuss', 1, 12, 1, '', 1], spread: ['Streuung', 0, 60, 1, '°', 3], iv: ['Zeit zwischen zwei Schüssen', 0.07, 3, 0.01, ' s', 0.17], ammo: ['Magazin', 1, 30, 1, ' Schuss', 3], rl: ['Nachladen', 2, 20, 0.5, ' s', 6], spd: ['Tempo', 60, 900, 10, '', 480], kick: ['Rückstoß', 0, 150, 5, '', 0],
  g: ['Schwerkraft', -100, 200, 10, ' %', 10], life: ['Flugzeit', 0.2, 6, 0.1, ' s', 1.2], acc: ['Beschleunigung', 0, 900, 20, '', 0], bounce: ['Abprallen', 0, 95, 5, ' %', 0], home: ['Zielsuche', 0, 6, 0.2, '', 0], wave: ['Schlängeln', 0, 60, 5, '°', 0], drag: ['Luftwiderstand', 0, 4, 0.2, '', 0], dig: ['Bohren', 0, 14, 1, '', 0], prox: ['Auslöser', 20, 90, 2, ' weit', 46],
  dmg: ['Direkttreffer', 0, 40, 0.5, '', 5], sd: ['Explosionsschaden', 0, 50, 1, '', 0], sr: ['Explosionsradius', 0, 110, 2, '', 0], ex: ['Krater', 0, 60, 1, '', 3], push: ['Druckwelle', -250, 400, 10, '', 0], burst: ['Splitter', 0, 12, 1, '', 0],
  size: ['Größe', 50, 250, 5, ' %', 100], glow: ['Leuchten', 0, 200, 5, ' %', 100], imp: ['Größe des Effekts', 50, 220, 5, ' %', 100], pitch: ['Tonhöhe', 40, 220, 5, ' %', 100]
};
const PATS = [['streu', 'Zufällig'], ['facher', 'Fächer'], ['neben', 'Nebeneinander'], ['rund', 'Rundum']];
const EFFS = [['', 'Ohne'], ['brand', 'Flammen'], ['blitz', 'Lähmung'], ['erde', 'Baut Erde']];
const FORMS = [['kugel', 'Kugel'], ['strahl', 'Strahl'], ['pfeil', 'Pfeil'], ['rakete', 'Rakete'], ['stern', 'Stern'], ['ring', 'Ring'], ['klinge', 'Säge'], ['kristall', 'Kristall'], ['herz', 'Herz']];
const TRAILS = [['', 'Ohne'], ['licht', 'Lichtband'], ['funken', 'Funken'], ['rauch', 'Rauch'], ['blasen', 'Blasen']];
const IMPS = [['feuer', 'Feuer'], ['welle', 'Druckwelle'], ['splitter', 'Splitter'], ['blitz', 'Blitze'], ['farbe', 'Farbklecks']];
const SNDS = [['mg', 'Knattern'], ['laser', 'Zapp'], ['schrot', 'Wumms'], ['plasma', 'Plopp'], ['rakete', 'Zisch'], ['wurf', 'Wurf'], ['blitz', 'Blitz'], ['feuer', 'Fauchen']];
const PALETTE = ['#ff5f45', '#ff9a3a', '#ffd257', '#b6e34a', '#4fd58a', '#35d6c3', '#5ab8ff', '#7a7dff', '#b277ff', '#ff6fc8', '#f6ebdc', '#8d8794'];

function newGun(slot) {
  const g = { v: 1, id: 'g' + uid().slice(1), name: 'Neue Waffe', slot: slot || 'main', pat: 'streu', stick: 0, eff: '', form: 'kugel', c1: '#fff1c4', c2: '#ff9a3a', trail: '', look: 'feuer', snd: 'mg' };
  for (const k in GSL) g[k] = GSL[k][5]; return g;
}
function fixGun(o) {
  if (!o || typeof o !== 'object') return null; const g = newGun(o.slot === 'spec' ? 'spec' : 'main'), one = (l, v, d) => l.some(e => e[0] === v) ? v : d;
  g.id = /^g[a-z0-9]{3,24}$/.test(o.id) ? o.id : g.id; g.name = String(o.name || 'Waffe').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) || 'Waffe';
  for (const k in GSL) { const [, a, b, , , d] = GSL[k]; g[k] = Number.isFinite(o[k]) ? clamp(Math.round(o[k] * 100) / 100, a, b) : d; }
  for (const k of ['n', 'ammo', 'burst']) g[k] = Math.round(g[k]);
  g.pat = one(PATS, o.pat, 'streu'); g.eff = one(EFFS, o.eff, ''); g.form = one(FORMS, o.form, 'kugel'); g.trail = one(TRAILS, o.trail, ''); g.look = one(IMPS, o.look, 'feuer'); g.snd = one(SNDS, o.snd, 'mg'); g.stick = o.stick ? 1 : 0;
  for (const k of ['c1', 'c2']) if (/^#[0-9a-fA-F]{6}$/.test(o[k])) g[k] = o[k].toLowerCase();
  if (!Number.isFinite(o.iv) && o.rate > 0) g.iv = clamp(Math.round(100 / o.rate) / 100, 0.07, 3); /* ältere Codes kannten Schüsse pro Sekunde */
  g.iv = Math.max(g.iv, Math.ceil(g.n * 2.5) / 100); /* höchstens 40 Geschosse je Sekunde */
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
  const main = g.slot === 'main', sec = main ? g.n * rate : g.n * g.ammo / (g.ammo / rate + g.rl);
  let v = hit * p * (g.stick ? 1 : reach) * sec * (g.eff === 'erde' ? 0.4 : 1) + Math.min(60, sec) * g.ex * g.ex * 0.0035; if (g.eff === 'blitz') v += main ? 9 : 3;
  return Math.max(1, Math.round(v / (main ? 43 : 16) * 100));
}

/* Ausgleich: Anteil von Direkt-, Explosions- und Flammenschaden, mit dem die Waffe auf Stärke 100 kommt.
   Feuerrate, Nachladen, Krater und Druckwelle bleiben, wie sie eingestellt sind. */
function fairShare(g) {
  if (gunPower(g) <= 102) return 1; let a = 0.03, b = 1; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (gunPower(g, m) > 100) b = m; else a = m; } return a;
}

/* Trägt eine eigene Waffe in die Tabellen eines Spiels ein */
function addGun(G, key, g, fair) {
  const q = fair ? fairShare(g) : 1, z = g.size / 100, sr = g.sr || (g.push || g.eff === 'blitz' ? 30 : 0), look = { own: g, fx: key, name: g.name };
  const dirt = g.eff === 'erde' ? Math.max(12, g.ex) : 0, base = { ...look, g: g.g / 150, r: 2 + 2.2 * z, bounce: g.bounce / 100, eff: g.eff, dirt };
  G.kinds[key] = { ...base, life: g.stick ? 30 : g.life, dmg: g.stick ? 0 : g.dmg * q, ex: dirt ? 0 : g.ex, sr, sd: g.sd * q, push: g.push, burst: g.burst, drag: g.drag, wave: g.wave / 57.3, home: g.home, dig: g.dig ? Math.max(5, g.dig) : 0,
    acc: g.acc || g.home ? Math.max(1, g.acc) : 0, vmax: Math.min(950, g.spd + g.acc * 1.3) + 1, sync: g.home > 0 || !!g.stick, cap: g.home || g.dig || g.stick ? 14 : 80 };
  if (g.stick) Object.assign(G.kinds[key], { stick: true, arm: 0.6, prox: g.prox, hp: 8, bounce: 0, dig: 0 });
  if (g.burst) G.kinds[key + '~'] = { ...base, g: 1, life: 1.5, r: 1.6 + 1.3 * z, dmg: g.dmg * 0.35 * q, ex: dirt ? 0 : Math.min(18, g.ex * 0.5), sr: g.sr * 0.5, sd: g.sd * 0.4 * q, push: g.push * 0.3, eff: '', dirt: 0, small: true, cap: 80 };
  if (g.eff === 'brand') G.kinds[key + '^'] = { ...SHOTS.feuer, burn: SHOTS.feuer.burn * q, as: 'feuer', name: g.name, small: true };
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
  ['Feuerwerk', { slot: 'spec', ammo: 1, iv: 1, rl: 7, dmg: 8, sd: 14, sr: 42, ex: 16, spd: 280, life: 0.9, g: 60, burst: 11, form: 'stern', c1: '#ffd257', c2: '#ff6fc8', trail: 'funken', look: 'splitter', snd: 'wurf', size: 130, glow: 160 }]
];
const preset = i => { const g = newGun(); Object.assign(g, PRESETS[i][1], { name: PRESETS[i][0] }); level100(g); return g; };
const GNAMES = [['Glut', 'Frost', 'Nacht', 'Funken', 'Donner', 'Sternen', 'Rost', 'Gift', 'Blitz', 'Schatten', 'Zucker', 'Kreisch', 'Mond', 'Dampf'], ['speier', 'nadel', 'peitsche', 'hammer', 'schleuder', 'beißer', 'regen', 'kreisel', 'wespe', 'faust', 'lanze', 'krach', 'spucker']];

/* Zufällige Werte rund um eine Vorlage, danach auf Stärke 100 gebracht */
function rollGun(g, slot) {
  const R = Math.random, l = PRESETS.map((p, i) => i).filter(i => !slot || PRESETS[i][1].slot === slot), p = preset(l[R() * l.length | 0]);
  for (const k in GSL) if (!['size', 'glow', 'imp', 'pitch'].includes(k)) g[k] = p[k]; for (const k of ['slot', 'pat', 'stick', 'eff']) g[k] = p[k];
  const j = (k, a, b) => { const s = GSL[k]; g[k] = clamp(Math.round(g[k] * (a + R() * (b - a)) / s[3]) * s[3], s[1], s[2]); }, add = (k, c, a, b) => { if (R() < c) g[k] = Math.round((a + R() * (b - a)) / GSL[k][3]) * GSL[k][3]; };
  for (const k of ['iv', 'dmg', 'sd', 'spd', 'life', 'ex', 'sr', 'acc']) j(k, 0.6, 1.5);
  g.iv = Math.max(g.iv, 0.08);
  if (R() < 0.3) { g.n = 1 + (R() * 6 | 0); g.pat = PATS[R() * 4 | 0][0]; g.spread = 8 + (R() * 38 | 0); }
  add('bounce', 0.22, 50, 95); add('home', 0.18, 1, 4); add('wave', 0.2, 15, 55); add('burst', 0.16, 3, 9); add('push', 0.2, -200, 320); add('kick', 0.15, 10, 80); add('dig', 0.1, 5, 12); add('g', 0.25, -60, 150); if (R() < 0.24) g.eff = EFFS[1 + (R() * 3 | 0)][0];
  if (g.g > 60 && !g.stick) g.spd = Math.max(g.spd, 340); g.wave = Math.min(g.wave, Math.round(1900 / g.spd) * 5); /* sonst pendelt es am Gegner vorbei */
  if (!g.stick) g.life = Math.max(g.life, Math.min(3, Math.ceil(3400 / g.spd) / 10)); /* soll den Gegner auch erreichen */
  if (g.pat === 'facher' && g.n % 2 === 0) g.n++; /* sonst geht die Mitte des Fächers leer aus */
  Object.assign(g, fixGun(g)); level100(g); rollLook(g); g.name = rollName();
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
    const p = gunPower(g); if (p > 95 && p < 105) return; const q = clamp(100 / p, 0.6, 1.6), d = g.dmg, s = g.sd;
    g.dmg = clamp(half(g.dmg * q), g.sd ? 0 : 1, 40); g.sd = clamp(Math.round(g.sd * q), 0, 50);
    if (g.dmg === d && g.sd === s) { if (i < 24 && (q > 1 ? d < 40 : d > 1) && Math.abs(p - 100) < 14) { g.dmg = d + (q > 1 ? 0.5 : -0.5); if (Math.abs(gunPower(g) - 100) > Math.abs(p - 100)) { g.dmg = d; return; } } else if (g.slot === 'main') g.iv = clamp(Math.round(g.iv / q * 100) / 100, Math.max(0.07, g.n / 40), 3); else g.rl = clamp(half(g.rl / q), 2, 20); }
  }
}

/* ---------- Zeichnen ---------- */
function drawGun(c, k, h, t) {
  const g = k.own, z = g.size / 100 * (k.small ? 0.6 : 1), P = (pts, f) => { c.fillStyle = f; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); }, C = (x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  if (g.glow) { c.globalCompositeOperation = 'lighter'; const q = c.globalAlpha; c.globalAlpha = q * Math.min(1, g.glow / 100); const s = (6 + 7 * z) * (0.7 + g.glow / 200) * (1 + Math.sin(t * 24 + (h.ph || 0)) * 0.08); dot(c, g.c2, 0, 0, s); if (g.glow > 100) dot(c, g.c2, 0, 0, s * 0.8); c.globalAlpha = q; c.globalCompositeOperation = 'source-over'; }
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
  const g = k.own, R = Math.random, q = g.imp / 100 * (k.small ? 0.6 : 1), s = Math.max(7, r, (k.sr || 0) * 0.42) * q, gl = 0.4 + g.glow / 160, m = Math.min(22, 4 + s * 0.4) | 0, P = (ty, sp, l, z, col, gr) => { const a = R() * 6.28, u = sp * (0.35 + R() * 0.65); v.add(ty, x, y, Math.cos(a) * u, Math.sin(a) * u, l * (0.6 + R() * 0.6), z, col, gr); };
  v.add(0, x, y, 0, 0, 0.3, s * 2.4 * gl, g.c2);
  if (g.look === 'feuer') { for (let i = 0; i < m; i++) P(0, 90 + s * 3.4, 0.6, 3 + R() * 6, R() < 0.5 ? g.c1 : g.c2, 90); if (s > 12) for (let i = 0; i < 4; i++) v.add(1, x + (R() - 0.5) * s, y + (R() - 0.5) * s, 0, -20, 1.1, s * 0.75, ''); }
  else if (g.look === 'welle') { for (let i = 0; i < 3; i++) v.add(3, x, y, 0, 0, 0.3 + i * 0.13, s * (1.3 + i * 0.6), i % 2 ? g.c1 : g.c2); }
  else if (g.look === 'splitter') { for (let i = 0; i < m * 1.4; i++) P(2, 110 + s * 4, 1, 2 + R() * 3, R() < 0.5 ? g.c1 : g.c2, 260); }
  else if (g.look === 'blitz') { for (let i = 0; i < Math.min(6, 2 + s / 12); i++) { const a = R() * 6.28, d = s * (1 + R()); if (v.arcs.length < 40) v.arcs.push({ p: [x, y, x + Math.cos(a) * d, y + Math.sin(a) * d], l: 0.2, c: g.c2 }); } }
  else { for (let i = 0; i < m; i++) { const a = R() * 6.28, d = R() * s * 1.1; v.add(2, x + Math.cos(a) * d, y + Math.sin(a) * d, Math.cos(a) * 20, 14, 1 + R() * 0.8, 3 + R() * 6 * q, R() < 0.65 ? g.c2 : g.c1, 40); } }
  if (r > 3) for (let i = 0; i < Math.min(10, r * 0.35); i++) P(2, 180, 0.9, 1.4 + R() * 2.4, G.lv.rock[R() * 3 | 0], 330);
  v.shake = Math.min(16, v.shake + (s > 10 ? s * 0.13 * n : 0)); Sound.play(s > 24 ? 'boom' : s > 10 ? 'pop' : 'tick', n * Math.min(1, 0.3 + s / 45), clamp(g.pitch / 100, 0.6, 1.6));
}
