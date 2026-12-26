'use strict';
/* Steuerung mit dem linken Daumen, Lage aller Knöpfe, Einstellungen dazu.
   Vier Arten: gyro (Neigen lenkt, Daumen gibt Schub), klassisch (links/rechts dreht, hoch = Schub), ring (Richtung zeigen,
   außen = Schub), zonen (unten aufsetzen = zielen, oben aufsetzen = zielen mit Schub). */

const STEER = [
  { id: 'ring', name: 'Gas-Ring', info: 'Daumen zeigt die Richtung, ganz außen gibt es Schub',
    rev: 'Schnell gegen die Blickrichtung bis zum Rand ziehen: Das Schiff fliegt rückwärts. Langsam ziehen: Es wendet wie bisher. Loslassen beendet den Rückwärtsflug.' },
  { id: 'klassisch', name: 'Klassisch', info: 'Links und rechts dreht, hochschieben gibt Schub',
    rev: 'Daumen nach unten ziehen gibt Rückwärtsschub.' },
  { id: 'zonen', name: 'Zwei Zonen', info: 'Unten aufsetzen: nur zielen. Oben aufsetzen: Schub',
    rev: 'Halte den eigenen Knopf auf der Feuerseite. Du kannst ihn wie alle Knöpfe verschieben.' },
  { id: 'gyro', name: 'Gyro', info: 'Handy neigen lenkt, der linke Daumen gibt Schub',
    rev: 'Obere Hälfte des Schubknopfs fliegt vorwärts, untere Hälfte rückwärts.' }
];
const OPT0 = { mode: 'ring', size: 62, follow: true, dead: 12, alpha: 90, ring: 75, up: 35, zone: 30, turn: 100, curve: 1.6, tilt: 22, gy: 'dreht', flip: false, rev: true, rt: 0.25, v: 2 };
/* Regler: Schlüssel, Text, min, max, Schritt, Einheit, für welche Arten */
const SLIDERS = [
  ['size', 'Ringgröße', 40, 110, 1, ' px'],
  ['ring', 'Schub ab', 40, 95, 1, ' % Ausschlag', 'ring'],
  ['rt', 'Rückwärts, wenn schneller gezogen als', 0.1, 0.6, 0.05, ' s', 'ring'],
  ['up', 'Schub ab', 15, 80, 1, ' % nach oben', 'klassisch'],
  ['zone', 'Höhe der Schubgrenze', -40, 160, 5, ' %', 'zonen'],
  ['tilt', 'Voller Ausschlag bei', 8, 40, 1, '° Neigung', 'gyro'],
  ['turn', 'Drehtempo', 40, 130, 5, ' %'],
  ['curve', 'Feingefühl beim Drehen', 1, 3, 0.1, '', 'klassisch gyro'],
  ['dead', 'Ruhebereich in der Mitte', 4, 35, 1, ' %'],
  ['alpha', 'Deckkraft der Knöpfe', 25, 100, 5, ' %']
];
function fixOpt(o) {
  const r = { ...OPT0 }; if (!o || typeof o !== 'object') return r;
  if (STEER.some(s => s.id === o.mode)) r.mode = o.mode;
  if (typeof o.follow === 'boolean') r.follow = o.follow; if (typeof o.flip === 'boolean') r.flip = o.flip; if (typeof o.rev === 'boolean' && o.v >= 2) r.rev = o.rev; /* vor Version 2 stand hier nur die alte Vorgabe „aus“ */ if (o.gy === 'zeigt') r.gy = 'zeigt';
  for (const [k, , a, b] of SLIDERS) if (Number.isFinite(o[k])) r[k] = clamp(o[k], a, b);
  return r;
}

/* Lagesensor. Aus der Haltung zählt nur, wie weit das Handy gegenüber der Ausgangslage
   geneigt ist: roll = nach links/rechts, pitch = vom Körper weg/zum Körper hin (in Grad). */
const Gyro = {
  state: 'aus', last: -9e9, roll: 0, pitch: 0, r0: null, p0: 0,
  get live() { return performance.now() - this.last < 1000; },
  /* muss aus einer Berührung heraus aufgerufen werden: iOS fragt dann um Erlaubnis */
  async start() {
    if (this.state === 'an' || this.state === 'fragt') return;
    const D = window.DeviceOrientationEvent; if (!D) { this.state = 'fehlt'; return; } this.state = 'fragt';
    try { if (D.requestPermission && await D.requestPermission() !== 'granted') { this.state = 'verboten'; return; } } catch (e) { this.state = 'verboten'; return; }
    if (!this.on) { this.on = e => this.read(e); addEventListener('deviceorientation', this.on); } this.state = 'an'; this.zero();
  },
  read(e) {
    if (e.beta == null || e.gamma == null) return; const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180;
    /* Richtung nach unten, erst im Gerät, dann passend zur Drehung des Bildschirms */
    const dx = Math.cos(b) * Math.sin(g), dy = -Math.sin(b), dz = Math.cos(b) * Math.cos(g), q = (typeof window.orientation === 'number' ? window.orientation : (screen.orientation && screen.orientation.angle) || 0) * Math.PI / 180, c = Math.cos(q), s = Math.sin(q);
    const sx = dx * c - dy * s, sy = -(dx * s + dy * c), R = Math.asin(clamp(sx, -1, 1)) * 57.296, P = Math.atan2(sy, dz) * 57.296;
    if (this.q !== q) { this.q = q; this.r0 = null; } /* Bildschirm gedreht: neue Ausgangslage */
    if (this.r0 == null || !this.live) { this.r0 = clamp(R, -25, 25); this.p0 = P; this.roll = this.pitch = 0; }
    let p = P - this.p0; if (p > 180) p -= 360; if (p < -180) p += 360;
    this.roll += (R - this.r0 - this.roll) * 0.45; this.pitch += (p - this.pitch) * 0.45; this.last = performance.now();
  },
  zero() { this.r0 = null; }, /* aktuelle Haltung wird die Mitte */
  hint() { return this.live ? '' : this.state === 'verboten' ? 'Safari darf den Bewegungssensor nicht lesen. Schließ den Tab, öffne das Spiel neu und tippe auf „Erlauben“. Bis dahin gilt der Gas-Ring.' : this.state === 'an' || this.state === 'fehlt' ? 'Hier kommt kein Bewegungssensor an. Gyro geht auf iPhone und iPad in Safari, nicht in der Claude-App. Bis dahin gilt der Gas-Ring.' : ''; }
};

/* Der Daumen selbst. Wird im Spiel und im Probierfeld benutzt. */
class Stick {
  constructor(opt) { this.opt = opt; this.id = null; this.ox = this.oy = this.x = this.y = 0; this.th = this.rv = this.was = false; this.t0 = this.la = 0; this.R = 60; this.div = 0; this.home = { x: 0, y: 0 }; }
  get mode() { return this.opt.mode === 'gyro' && !Gyro.live ? 'ring' : this.opt.mode; } /* ohne Sensor weiter spielbar */
  get m() { return this.id == null ? 0 : Math.hypot(this.x - this.ox, this.y - this.oy) / this.R; }
  get a() { return Math.atan2(this.y - this.oy, this.x - this.ox); }
  set(home, R) { this.home = home; this.R = R; this.div = home.y - R * this.opt.zone / 100; }
  down(id, x, y) {
    if (this.id != null) return; this.id = id; this.x = x; this.y = y; this.rv = this.was = false; this.t0 = performance.now();
    const fix = !this.opt.follow && this.opt.mode !== 'zonen';
    this.ox = fix ? this.home.x : x; this.oy = fix ? this.home.y : y;
    this.th = this.opt.mode === 'zonen' && y < this.div; this.update(); /* bei Gyro gibt schon das Auflegen Schub */
  }
  move(x, y) { this.x = x; this.y = y; this.update(); }
  up() { this.id = null; this.th = this.rv = this.was = false; }
  update() {
    const o = this.opt, R = this.R, mode = this.mode;
    if (mode === 'gyro') { this.th = true; const d = this.y - this.home.y; this.rv = o.rev && d > (this.rv ? -5 : 5); return; }
    if (mode === 'klassisch') {
      const lim = o.up / 100;
      if (o.follow) { /* Mitte wandert mit, damit Schub und Gegendrehen immer nah sind */
        this.ox = clamp(this.ox, this.x - R * 1.1, this.x + R * 1.1);
        this.oy = clamp(this.oy, this.y - R * (o.rev ? lim + 0.35 : 0.45), this.y + R * (lim + 0.35));
      }
      const up = (this.oy - this.y) / R; this.rv = o.rev && -up > (this.rv ? lim - 0.12 : lim); this.th = this.rv || up > (this.th ? lim - 0.12 : lim); return;
    }
    if (o.follow || o.mode === 'zonen') {
      const dx = this.x - this.ox, dy = this.y - this.oy, d = Math.hypot(dx, dy), l = R * 1.12;
      if (d > l) { this.ox += dx * (d - l) / d; this.oy += dy * (d - l) / d; }
    }
    if (mode === 'ring') { const l = o.ring / 100; this.th = this.m > (this.th ? l - 0.1 : l); }
  }
  /* Drehung -1..1 in der klassischen Art; beim Hochschieben wird leichtes Abdriften ignoriert */
  get turn() {
    const nx = (this.x - this.ox) / this.R, up = Math.max(0, (this.oy - this.y) / this.R * (this.rv ? -1 : 1)), dz = this.opt.dead / 100 + up * 0.24, v = Math.abs(nx);
    return v <= dz ? 0 : Math.sign(nx) * Math.pow(Math.min(1, (v - dz) / (1 - this.opt.dead / 100)), this.opt.curve);
  }
  /* Neigung als Ausschlag -1..1 */
  get lean() {
    const o = this.opt, f = o.flip ? -1 : 1, x = clamp(Gyro.roll * f / o.tilt, -1, 1), y = clamp(Gyro.pitch * f / o.tilt, -1, 1), d = o.dead / 100, v = Math.abs(x);
    return { x, y, m: Math.hypot(x, y), a: Math.atan2(y, x), turn: v <= d ? 0 : Math.sign(x) * Math.pow((v - d) / (1 - d), o.curve) };
  }
  /* Gas-Ring rückwärts: Wer schnell gegen die Blickrichtung (a) bis zum Rand zieht, fliegt mit dem Heck voran.
     Wer im Innenkreis verweilt, wendet. Rückgabe: soll das Schiff noch abwarten, statt schon zu drehen? */
  back(a) {
    const now = performance.now(), jump = this.was && this.th && Math.abs(angDiff(this.a, this.la)) > 1.5, opp = Math.abs(angDiff(this.a, a)) > 2;
    if (this.m <= this.opt.dead / 100) { this.rv = false; this.t0 = now; } else if (this.was && !this.th) this.t0 = now;
    const fast = now - this.t0 <= this.opt.rt * 1000;
    if (this.th && (jump || !this.was && fast)) this.rv = opp;
    this.was = this.th; this.la = this.a; return !this.th && !this.rv && fast && opp;
  }
  /* a = Blickrichtung des Schiffs */
  read(a = 0) {
    const i = { aim: null, turn: 0, th: false, rv: false, f: 0, rate: Math.min(1, this.opt.turn / 100) };
    if (this.mode === 'gyro') { const g = this.lean; i.th = this.id != null; i.rv = i.th && this.rv; if (this.opt.gy === 'zeigt') { if (g.m > this.opt.dead / 100) i.aim = g.a; } else i.turn = g.turn * this.opt.turn / 100; return i; }
    if (this.id == null) return i;
    if (this.mode === 'ring' && this.opt.rev) { const wait = this.back(a); i.th = this.th; i.rv = this.rv && this.th; if (!wait && this.m > this.opt.dead / 100) i.aim = this.a + (this.rv ? Math.PI : 0); return i; }
    i.th = this.th; i.rv = this.rv;
    if (this.opt.mode === 'klassisch') i.turn = this.turn * this.opt.turn / 100;
    else if (this.m > this.opt.dead / 100) i.aim = this.a;
    return i;
  }
}

/* Zeichnet den Daumenbereich passend zur Art */
function drawStick(c, st, al, hint, left, right) {
  const o = st.opt, mode = st.mode, on = st.id != null, R = st.R, x = on ? st.ox : st.home.x, y = on ? st.oy : st.home.y, th = on && st.th, rv = on && st.rv, K = rv ? '108,199,255' : '255,95,69';
  const txt = (s, X, Y, col) => { c.font = '700 12px Saira, sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(12,5,12,.7)'; c.fillText(s, X + 1, Y + 1); c.fillStyle = col; c.fillText(s, X, Y); };
  c.save();
  if (mode === 'gyro') { /* Schubknopf mit Anzeige der Neigung */
    const g = st.lean, X = st.home.x, Y = st.home.y; c.globalAlpha = al * (on ? 1 : 0.65); c.fillStyle = 'rgba(20,10,20,.45)'; c.beginPath(); c.arc(X, Y, R, 0, 7); c.fill(); if (on) { c.fillStyle = `rgba(${K},.55)`; c.beginPath(); if (o.rev) c.arc(X, Y, R, rv ? 0 : Math.PI, rv ? Math.PI : 2 * Math.PI); else c.arc(X, Y, R, 0, 7); c.fill(); } c.lineWidth = 2; c.strokeStyle = `rgb(${K})`; c.beginPath(); c.arc(X, Y, R, 0, 7); c.stroke();
    if (o.rev) { c.strokeStyle = 'rgba(246,235,220,.5)'; c.beginPath(); c.moveTo(X - R, Y); c.lineTo(X + R, Y); c.stroke(); c.fillStyle = 'rgba(246,235,220,.9)'; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(X, Y + d * R * 0.62); c.lineTo(X - R * 0.2, Y + d * R * 0.34); c.lineTo(X + R * 0.2, Y + d * R * 0.34); c.fill(); } if (hint) { txt('vor', X, Y - 7, '#f6ebdc'); txt('zurück', X, Y + 17, '#f6ebdc'); } } else {
    c.fillStyle = on ? '#fff1c4' : '#ff9a80'; const f = R / 62; c.beginPath(); c.moveTo(X, Y - 24 * f); c.bezierCurveTo(X + 20 * f, Y - 4 * f, X + 16 * f, Y + 18 * f, X, Y + 20 * f); c.bezierCurveTo(X - 16 * f, Y + 18 * f, X - 20 * f, Y - 4 * f, X, Y - 24 * f); c.fill(); }
    if (o.gy === 'zeigt') { c.strokeStyle = 'rgba(246,235,220,.45)'; c.lineWidth = 3; c.beginPath(); c.arc(X, Y, R + 9, 0, 7); c.stroke(); if (g.m > o.dead / 100) { c.strokeStyle = '#ffd166'; c.lineWidth = 6; c.beginPath(); c.arc(X, Y, R + 9, g.a - 0.28, g.a + 0.28); c.stroke(); } }
    else { c.strokeStyle = 'rgba(246,235,220,.45)'; c.lineWidth = 3; c.beginPath(); c.arc(X, Y, R + 9, -Math.PI * 0.85, -Math.PI * 0.15); c.stroke(); const w = -Math.PI / 2 + g.x * Math.PI * 0.35; c.fillStyle = g.turn ? '#ffd166' : 'rgba(246,235,220,.9)'; c.beginPath(); c.arc(X + Math.cos(w) * (R + 9), Y + Math.sin(w) * (R + 9), 6, 0, 7); c.fill(); }
    if (hint && !o.rev) txt('Schub', X, Y + R - 9, '#f6ebdc'); c.restore(); return;
  }
  if (mode === 'zonen') {
    c.globalAlpha = al * (on ? 0.35 : 0.7); c.strokeStyle = '#ff5f45'; c.lineWidth = 2; c.setLineDash([6, 7]); c.beginPath(); c.moveTo(left, st.div); c.lineTo(right, st.div); c.stroke(); c.setLineDash([]);
    if (hint) { txt('Schub', st.home.x, st.div - 9, '#ff9a80'); txt('nur zielen', st.home.x, st.div + 19, '#f6ebdc'); }
    if (!on) { c.restore(); return; }
  }
  c.globalAlpha = al * (on ? 1 : 0.6); c.fillStyle = 'rgba(20,10,20,.4)'; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill();
  if (mode === 'klassisch') {
    const l = o.up / 100, q = Math.asin(clamp(l, 0, 1)); c.fillStyle = th && !rv ? 'rgba(255,95,69,.6)' : 'rgba(255,95,69,.24)'; c.beginPath(); c.arc(x, y, R, -Math.PI + q, -q); c.closePath(); c.fill(); if (o.rev) { c.fillStyle = rv ? 'rgba(108,199,255,.6)' : 'rgba(108,199,255,.2)'; c.beginPath(); c.arc(x, y, R, q, Math.PI - q); c.closePath(); c.fill(); }
    c.fillStyle = 'rgba(246,235,220,.75)'; const s = R * 0.13, t = on ? st.turn : 0;
    for (const d of [-1, 1]) { c.globalAlpha = al * (t * d > 0 ? 1 : on ? 0.45 : 0.4); c.beginPath(); c.moveTo(x + d * (R - 5), y + s); c.lineTo(x + d * (R - 5 - s * 1.5), y); c.lineTo(x + d * (R - 5 - s * 1.5), y + s * 2); c.fill(); }
    c.globalAlpha = al * (on ? 1 : 0.6);
  } else if (mode === 'ring') {
    const l = R * o.ring / 100; c.fillStyle = `rgba(${K},${th ? 0.5 : 0.2})`; c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.moveTo(x + l, y); c.arc(x, y, l, 0, Math.PI * 2, true); c.fill();
  } else if (th) { c.fillStyle = 'rgba(255,95,69,.3)'; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill(); }
  c.lineWidth = 2; c.strokeStyle = th ? `rgb(${K})` : 'rgba(246,235,220,.65)'; c.beginPath(); c.arc(x, y, R, 0, 7); c.stroke();
  let kx = x, ky = y; if (on) { const m = Math.min(1, st.m); kx += Math.cos(st.a) * m * R; ky += Math.sin(st.a) * m * R; }
  c.fillStyle = th ? `rgb(${K})` : 'rgba(246,235,220,.9)'; c.beginPath(); c.arc(kx, ky, Math.min(24, R * 0.32), 0, 7); c.fill();
  if (hint && !on) { if (mode === 'ring') txt('Rand: Schub', x, y - R - 8, '#ff9a80'); else { txt('hoch: Schub', x, y - R - 8, '#ff9a80'); if (o.rev && mode === 'klassisch') txt('runter: zurück', x, y + R - 9, '#9fdcff'); } }
  c.restore();
}

/* Rückwärts-Knopf */
function drawRev(c, b, al, hint) {
  const dn = b.id != null, r = b.r; c.save(); c.globalAlpha = al; c.fillStyle = dn ? 'rgba(108,199,255,.6)' : 'rgba(20,10,20,.5)'; c.beginPath(); c.arc(b.x, b.y, r, 0, 7); c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#6cc7ff'; c.stroke();
  c.strokeStyle = '#f6ebdc'; c.lineWidth = r * 0.14; c.lineCap = c.lineJoin = 'round'; for (const q of [-0.3, 0.14]) { c.beginPath(); c.moveTo(b.x - r * 0.38, b.y + r * q); c.lineTo(b.x, b.y + r * (q + 0.34)); c.lineTo(b.x + r * 0.38, b.y + r * q); c.stroke(); }
  if (hint) { c.font = '700 11px Saira, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#f6ebdc'; c.fillText('Rückwärts', b.x, b.y - r - 6); } c.restore();
}

/* Lage der Bedienelemente. Gespeichert wird je Hoch-/Querformat die Mitte als Anteil
   der Bildschirmgröße plus ein Größenfaktor; ohne Eintrag gilt die Vorgabe. */
const ITEMS = [
  { id: 'stick', name: 'Daumenring' }, { id: 'fire', name: 'Feuer' }, { id: 's1', name: 'Spezial 1' }, { id: 's2', name: 'Spezial 2' }, { id: 'rev', name: 'Rückwärts' },
  { id: 'pause', name: 'Pause' }, { id: 'map', name: 'Karte' }, { id: 'info', name: 'Hülle und Punkte' }
];
function fixLay(l) {
  const r = { port: {}, land: {} };
  for (const o of ['port', 'land']) for (const { id } of ITEMS) { const q = l && l[o] && l[o][id]; if (q && [q.x, q.y, q.k].every(Number.isFinite)) r[o][id] = { x: clamp(q.x, 0, 1), y: clamp(q.y, 0, 1), k: clamp(q.k, 0.6, 1.8) }; }
  return r;
}

class Controls {
  constructor(view, opt, lay) {
    this.view = view; this.opt = opt; this.lay = lay; this.keys = {};
    this.stick = new Stick(opt); this.btn = [{ id: null }, { id: null }, { id: null }]; this.rb = { id: null }; this.box = {};
  }
  /* eigener Rückwärts-Knopf, nur bei „Zwei Zonen“ */
  get hasRb() { return this.opt.rev && this.opt.mode === 'zonen'; }
  get all() { return this.hasRb ? [...this.btn, this.rb] : this.btn; }
  get side() { return this.view.port ? 'port' : 'land'; }
  /* Vorgabe: Mitte und Maße */
  base() {
    const v = this.view, k = v.big ? 1.3 : 1, l = Math.max(16, v.sa.l), r = v.w - Math.max(16, v.sa.r), b = v.h - Math.max(v.port ? 26 : 14, v.sa.b), t = Math.max(12, v.sa.t + 6);
    const R = this.opt.size * k, mw = v.big ? 160 : 112, mh = mw * 1100 / 1600, iw = v.big ? 190 : 138, L = Math.max(14, v.sa.l + 6), E = v.w - Math.max(14, v.sa.r + 6), d = n => ({ w: n * k * 2, h: n * k * 2 });
    return {
      stick: { x: l + Math.max(66 * k, R + 4), y: b - Math.max(72 * k, R + 8), w: R * 2, h: R * 2 },
      fire: { x: r - 52 * k, y: b - 56 * k, ...d(45) }, s1: { x: r - 140 * k, y: b - 34 * k, ...d(32) }, s2: { x: r - 112 * k, y: b - 116 * k, ...d(32) }, rev: { x: r - 38 * k, y: b - 146 * k, ...d(28) },
      pause: { x: v.w / 2, y: Math.max(10, v.sa.t + 4) + 18, w: 44, h: 36 },
      map: { x: E - mw / 2, y: t + mh / 2, w: mw, h: mh }, info: { x: L + iw / 2, y: t + 30, w: iw, h: 60 }
    };
  }
  layout() {
    const v = this.view, q = this.lay[this.side], base = this.base();
    for (const { id } of ITEMS) {
      const b = { ...base[id], k: 1 }, s = q[id];
      if (s) { if (id !== 'stick') { b.k = s.k; b.w *= s.k; b.h *= s.k; } b.x = s.x * v.w; b.y = s.y * v.h; }
      b.x = clamp(b.x, Math.min(b.w / 2, v.w / 2), Math.max(v.w - b.w / 2, v.w / 2)); b.y = clamp(b.y, Math.min(b.h / 2, v.h / 2), Math.max(v.h - b.h / 2, v.h / 2));
      this.box[id] = b;
    }
    const B = this.box; ['fire', 's1', 's2'].forEach((id, i) => Object.assign(this.btn[i], { x: B[id].x, y: B[id].y, r: B[id].w / 2 })); Object.assign(this.rb, { x: B.rev.x, y: B.rev.y, r: B.rev.w / 2 });
    this.stick.set({ x: B.stick.x, y: B.stick.y }, B.stick.w / 2); this.left = B.stick.x < v.w / 2;
    v.place = { map: { x: B.map.x - B.map.w / 2, y: B.map.y - B.map.h / 2, w: B.map.w, h: B.map.h }, info: { x: B.info.x - B.info.w / 2, y: B.info.y - B.info.h / 2, k: B.info.k } };
    const p = document.getElementById('pause-b').style; p.left = B.pause.x - B.pause.w / 2 + 'px'; p.top = B.pause.y - B.pause.h / 2 + 'px'; p.width = B.pause.w + 'px'; p.height = B.pause.h + 'px';
  }
  put(id, x, y, k) { const v = this.view, b = this.box[id]; this.lay[this.side][id] = { x: clamp((x ?? b.x) / v.w, 0, 1), y: clamp((y ?? b.y) / v.h, 0, 1), k: clamp(k ?? b.k, 0.6, 1.8) }; this.layout(); }
  reset() { this.stick.up(); this.rb.id = null; for (const b of this.btn) b.id = null; for (const k in this.keys) this.keys[k] = false; }
  zone(x) { return this.left ? x < this.view.w * 0.55 : x > this.view.w * 0.45; }
  near(x, y, max) { let b = null, d = max; for (const q of this.all) { const l = Math.hypot(q.x - x, q.y - y) - q.r; if (l < d) { d = l; b = q; } } return b; }
  /* Knopf direkt getroffen, sonst Daumenseite, sonst nächster Knopf mit Spielraum */
  down(id, x, y) {
    const b = this.near(x, y, 6) || (this.zone(x) ? null : this.near(x, y, 34));
    if (b) { if (b.id == null) b.id = id; } else if (this.zone(x)) this.stick.down(id, x, y);
  }
  move(id, x, y) {
    if (id === this.stick.id) { this.stick.move(x, y); return; }
    const o = this.all.find(b => b.id === id); if (!o) return; const b = this.near(x, y, 20); if (b && b !== o && b.id == null) { o.id = null; b.id = id; }
  }
  up(id) { if (this.stick.id === id) this.stick.up(); for (const b of [...this.btn, this.rb]) if (b.id === id) b.id = null; }
  read(a) {
    const i = this.stick.read(a), k = this.keys; if (this.hasRb && this.rb.id != null) i.th = i.rv = true; this.btn.forEach((b, n) => { if (b.id != null) i.f |= 1 << n; });
    if (k.ArrowLeft || k.KeyA) i.turn = -1; if (k.ArrowRight || k.KeyD) i.turn = 1; if (k.ArrowUp || k.KeyW) { i.th = true; i.rv = false; } else if (this.opt.rev && (k.ArrowDown || k.KeyS)) i.th = i.rv = true;
    if (k.Space) i.f |= 1; if (k.KeyQ || k.Digit1) i.f |= 2; if (k.KeyE || k.Digit2) i.f |= 4; return i;
  }
}

/* Probierfeld in den Einstellungen: echtes Schiff, echte Flugphysik, keine Wände */
class Tryout {
  constructor(cv, opt, ship) {
    this.cv = cv; this.c = cv.getContext('2d'); this.opt = opt; this.ship = ship; this.st = new Stick(opt); this.rb = { id: null, x: 0, y: 0, r: 28 }; this.acc = 0; this.tail = [];
    this.g = { world: { solid: () => 0, liquidY: 1e9 }, lv: { g: 1, bounce: 0 }, shots: [], collide() {} };
    this.s = { x: 120, y: 60, vx: 0, vy: 0, a: -1.57, r: 10, stun: 0, id: 1, team: 1 };
    const at = f => e => { const r = cv.getBoundingClientRect(); f(e, e.clientX - r.left, e.clientY - r.top); };
    cv.addEventListener('pointerdown', at((e, x, y) => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) {} if (this.hasRb && Math.hypot(x - this.rb.x, y - this.rb.y) < this.rb.r + 8) this.rb.id = e.pointerId; else this.st.down(e.pointerId, x, y); }));
    cv.addEventListener('pointermove', at((e, x, y) => { if (e.pointerId === this.st.id) this.st.move(x, y); }));
    for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (e.pointerId === this.st.id) this.st.up(); if (e.pointerId === this.rb.id) this.rb.id = null; });
    for (const n of ['touchstart', 'touchmove']) cv.addEventListener(n, e => e.preventDefault(), { passive: false });
  }
  get hasRb() { return this.opt.rev && this.opt.mode === 'zonen'; }
  tick(dt, big) {
    const cv = this.cv, c = this.c, w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!w || !h) return;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const R = this.opt.size * (big ? 1.3 : 1), s = this.s, id = this.ship(); 
    /* Schiff und Steuerkreis bekommen getrennte Flächen: übereinander, bei wenig Höhe nebeneinander */
    const beside = h - 2 * R - 44 < 110, bx = 2 * R + 28, F = this.sky = beside ? { x: Math.min(bx, w - 90), y: 0, w: Math.max(90, w - bx), h } : { x: 0, y: 0, w, h: h - 2 * R - 44 };
    this.st.set({ x: beside ? R + 14 : Math.max(R + 14, Math.min(w * 0.3, 150)), y: h - R - 14 }, R); s.t = byId(SHIPS, id); this.rb.x = beside ? 2 * R + 28 + this.rb.r : w - 52; this.rb.y = h - 56;
    this.acc = Math.min(this.acc + dt, 0.1);
    while (this.acc >= DT) { this.acc -= DT; const inp = this.st.read(s.a); if (this.hasRb && this.rb.id != null) inp.th = inp.rv = true; Game.prototype.move.call(this.g, s, inp); s.x = (s.x % F.w + F.w) % F.w; s.y = (s.y % F.h + F.h) % F.h; if (s.th) { const q = s.rv ? -13 : 13; this.tail.push([s.x - Math.cos(s.a) * q, s.y - Math.sin(s.a) * q, 1]); } }
    c.setTransform(d, 0, 0, d, 0, 0); const g = c.createLinearGradient(0, 0, 0, F.h); g.addColorStop(0, '#150c18'); g.addColorStop(1, '#43222c'); c.fillStyle = '#2c1e30'; c.fillRect(0, 0, w, h); c.save(); c.beginPath(); c.rect(F.x, F.y, F.w, F.h); c.clip(); c.fillStyle = g; c.fillRect(F.x, F.y, F.w, F.h); c.translate(F.x, F.y);
    c.globalCompositeOperation = 'lighter'; for (const p of this.tail) { c.globalAlpha = p[2]; dot(c, '#ff7a2b', p[0], p[1], 7 * p[2] + 2); p[2] -= dt * 2.6; } this.tail = this.tail.filter(p => p[2] > 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.save(); c.translate(s.x, s.y); c.rotate(s.a); c.drawImage(shipSprite(id, COLORS[0]), -26, -26, 52, 52); c.restore(); c.restore();
    drawStick(c, this.st, this.opt.alpha / 100, true, 0, this.hasRb ? this.rb.x - 56 : w); if (this.hasRb) drawRev(c, this.rb, this.opt.alpha / 100, true);
  }
}
