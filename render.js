'use strict';
/* Zeichnen: Schiffe, Geschosse, Partikel, Kamera, Anzeigen */

const shade = (col, t) => rgb(mix(hex(col), t < 0 ? [18, 8, 16] : [255, 250, 240], Math.abs(t)));

/* ---------- Schiffe: halbe Umrisse, Nase zeigt nach rechts ---------- */
const HULLS = {
  falke: { wing: [[5, -3], [-2, -11.5], [-10, -13], [-7.5, -3]], body: [[15, 0], [8, -3.8], [-6, -5.2], [-10, -3], [-10, 0]], glass: [5.5, 3.6, 2.1], noz: [-10, 3.2], fin: [[-4, -5], [-9, -8.6], [-9, -4.6]] },
  wespe: { wing: [[1, -2], [-7, -10], [-12, -8.4], [-6, -2]], body: [[16, 0], [6, -2.6], [-4, -3.8], [-9, -2.2], [-9, 0]], glass: [3.4, 3.4, 1.7], noz: [-9, 2.4], fin: [[7, -2.4], [3.4, -6.6], [1.4, -3]] },
  brocken: { wing: [[9, -6], [5, -13], [-9, -13.5], [-12, -8], [-12, -4]], body: [[14, 0], [12.5, -5], [5, -9], [-9, -9.2], [-13, -5], [-13, 0]], glass: [7.4, 3, 2.8], noz: [-13, 5], fin: [[3, -9], [-6, -12], [-8, -9]] },
  rochen: { wing: [[12, -1], [4, -8], [-6, -16], [-8.5, -13], [-6, -5], [-11, -1.4]], body: [[13, 0], [7, -4.6], [-2, -5], [-13, -0.9], [-13, 0]], glass: [6, 3.2, 2], noz: [-7, 2.6], fin: [[1, -5], [-4, -11], [-5, -5]] },
  maulwurf: { wing: [[3, -6], [0, -12], [-10, -12], [-11, -5]], body: [[5, 0], [5, -7], [-8, -7.4], [-11, -4], [-11, 0]], glass: [-1.6, 3, 2.6], noz: [-11, 4], fin: [[0, -7], [-5, -10], [-8, -7]], drill: true },
  falter: { wing: [[7, -1.6], [4, -9], [-3, -14], [-4, -9.5], [-11, -11.5], [-8, -2]], body: [[13, 0], [6, -2.8], [-6, -3.6], [-10, -1.6], [-10, 0]], glass: [4.4, 3.2, 1.8], noz: [-10, 2.2], fin: [[2, -4], [-2, -9], [-5, -5]] }
};

function drawShip(c, id, col, spin = 0) {
  const h = HULLS[id], half = (pts, m) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1] * m) : c.moveTo(p[0], p[1] * m)); c.closePath(); c.fill(); };
  c.fillStyle = '#3a3440'; c.fillRect(h.noz[0] - 2.6, -h.noz[1], 4, h.noz[1] * 2);
  c.fillStyle = '#15101a'; c.fillRect(h.noz[0] - 2.8, -h.noz[1] * 0.7, 1.4, h.noz[1] * 1.4);
  c.fillStyle = shade(col, -0.36); half(h.wing, -1); c.fillStyle = shade(col, -0.58); half(h.wing, 1);
  if (h.drill) {
    c.fillStyle = '#c9ced6'; c.beginPath(); c.moveTo(4, -6.4); c.lineTo(16.5, 0); c.lineTo(4, 6.4); c.fill();
    c.strokeStyle = '#6d7480'; c.lineWidth = 1.2; c.beginPath();
    for (let i = 0; i < 4; i++) { const x = 4.5 + ((i * 3 + spin * 9) % 12), w = 6.4 * (1 - (x - 4) / 12.5); c.moveTo(x, -w); c.lineTo(x + 1.6, w * 0.8); } c.stroke();
  }
  c.fillStyle = shade(col, 0.1); half(h.body, 1); c.fillStyle = shade(col, -0.2); half(h.body, -1);
  c.fillStyle = shade(col, 0.45); half(h.fin, 1); c.fillStyle = shade(col, -0.02); half(h.fin, -1);
  c.strokeStyle = shade(col, 0.62); c.lineWidth = 0.8; c.beginPath(); h.body.slice(0, -1).forEach((p, i) => i ? c.lineTo(p[0], p[1] + 0.4) : c.moveTo(p[0], p[1] + 0.4)); c.stroke();
  c.fillStyle = '#16323c'; c.beginPath(); c.ellipse(h.glass[0], 0, h.glass[1] + 0.7, h.glass[2] + 0.7, 0, 0, 7); c.fill();
  c.fillStyle = '#8fe9f2'; c.beginPath(); c.ellipse(h.glass[0], 0, h.glass[1], h.glass[2], 0, 0, 7); c.fill();
  c.fillStyle = '#eaffff'; c.beginPath(); c.ellipse(h.glass[0] + 0.6, -h.glass[2] * 0.4, h.glass[1] * 0.5, h.glass[2] * 0.32, 0, 0, 7); c.fill();
}
const shipCache = {};
function shipSprite(id, col) {
  const k = id + col; if (shipCache[k]) return shipCache[k];
  const cv = document.createElement('canvas'); cv.width = cv.height = 160; const c = cv.getContext('2d');
  c.translate(80, 80); c.scale(4, 4); drawShip(c, id, col); return shipCache[k] = cv;
}

/* ---------- weiche Lichtflecken ---------- */
const glowCache = {};
function glow(col) {
  if (glowCache[col]) return glowCache[col]; if (Object.keys(glowCache).length > 90) for (const k in glowCache) delete glowCache[k];
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), h = hex(col), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, rgb(mix(h, [255, 255, 255], 0.75))); g.addColorStop(0.22, rgb(h, 0.75)); g.addColorStop(0.55, rgb(h, 0.22)); g.addColorStop(1, rgb(h, 0));
  c.fillStyle = g; c.fillRect(0, 0, 64, 64); return glowCache[col] = cv;
}
const smokeSprite = (() => { let cv; return () => { if (cv) return cv; cv = document.createElement('canvas'); cv.width = cv.height = 48; const c = cv.getContext('2d'), g = c.createRadialGradient(24, 24, 2, 24, 24, 24); g.addColorStop(0, 'rgba(120,108,112,.75)'); g.addColorStop(1, 'rgba(70,60,66,0)'); c.fillStyle = g; c.fillRect(0, 0, 48, 48); return cv; }; })();
const dot = (c, col, x, y, s) => c.drawImage(glow(col), x - s, y - s, s * 2, s * 2);

/* Ein Geschoss am Ursprung zeichnen (auch als Symbol in den Menüs) */
function drawShot(c, kind, h, t, col) {
  const box = (x, y, w, q, f) => { c.fillStyle = f; c.fillRect(x, y, w, q); };
  const add = f => { c.globalCompositeOperation = 'lighter'; f(); c.globalCompositeOperation = 'source-over'; };
  const circ = (r, f, x = 0, y = 0) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  switch (kind) {
    case 'kugel': add(() => dot(c, '#ffb347', 0, 0, 6)); box(-6, -0.9, 9, 1.8, '#fff1c4'); break;
    case 'schrot': add(() => dot(c, '#ff8a4a', 0, 0, 6)); circ(1.7, '#ffe3b8'); break;
    case 'turmkugel': add(() => dot(c, '#ff5a5a', 0, 0, 5)); box(-5, -0.8, 7, 1.6, '#ffd0c4'); break;
    case 'laser': add(() => { dot(c, col, -4, 0, 8); dot(c, col, 4, 0, 8); }); box(-10, -1, 19, 2, '#fff'); break;
    case 'plasma': add(() => { dot(c, '#5dffa9', 0, 0, 14 + Math.sin(t * 30) * 2); }); circ(3.4, '#eafff2'); break;
    case 'rakete': add(() => dot(c, '#ff8a3a', -10, 0, 9 + Math.sin(t * 50) * 2)); box(-7, -2.2, 12, 4.4, '#e9e2d6'); box(-7, 0.6, 12, 1.6, '#a59c94'); c.fillStyle = '#e2402f'; c.beginPath(); c.moveTo(5, -2.2); c.lineTo(9.5, 0); c.lineTo(5, 2.2); c.fill(); c.beginPath(); c.moveTo(-3, -2); c.lineTo(-8, -5.6); c.lineTo(-8, 5.6); c.lineTo(-3, 2); c.fill(); break;
    case 'sucher': add(() => dot(c, '#b277ff', -7, 0, 8)); box(-5, -2, 9, 4, '#d9c8ff'); box(-5, 0.5, 9, 1.5, '#8a73c4'); circ(2, '#ff5b8a', 4.5); c.fillStyle = '#7d59d6'; c.beginPath(); c.moveTo(-1, -2); c.lineTo(-7, -5); c.lineTo(-7, 5); c.lineTo(-1, 2); c.fill(); break;
    case 'granate': circ(5, '#4f7f3a'); circ(3.6, '#7fb556', -0.8, -1); box(-1.4, -7, 2.8, 2.6, '#c9ced6'); if ((h.life - h.t) * 6 % 1 > 0.5) add(() => dot(c, '#ff4a3a', 0, 0, 9)); break;
    case 'splitter': for (let i = 0; i < 8; i++) { const a = i * 0.785; circ(1.8, '#ffb347', Math.cos(a) * 5.6, Math.sin(a) * 5.6); } circ(5, '#8d4630'); circ(3, '#c86d47', -1, -1.2); break;
    case 'bombe': add(() => dot(c, '#ffa040', 0, 0, 7)); circ(2.4, '#ffd9a0'); break;
    case 'mine': c.strokeStyle = '#8f8794'; c.lineWidth = 1.6; c.beginPath(); for (let i = 0; i < 6; i++) { const a = i * 1.047; c.moveTo(0, 0); c.lineTo(Math.cos(a) * 7.4, Math.sin(a) * 7.4); } c.stroke(); circ(5, '#4a4352'); circ(3.2, '#6d6478', -0.8, -1); if (t * 1.6 % 1 < 0.35) add(() => dot(c, col, 0, 0, 10)); circ(1.5, col); break;
    case 'turm': box(-7, -6, 6, 12, '#4a4352'); circ(5.4, '#7b7286'); circ(3.4, '#a49bb0', 0.4, -1); c.save(); c.rotate((h.g ?? h.a) - h.a); box(2, -1.7, 11, 3.4, '#d5cddf'); box(2, 0.4, 11, 1.3, '#8b8296'); c.restore(); circ(1.7, col); break;
    case 'bohrer': add(() => dot(c, '#ff9a4a', -9, 0, 8)); box(-8, -3.2, 9, 6.4, '#d99a3a'); box(-8, 0.8, 9, 2.4, '#94611c'); c.fillStyle = '#d3d8df'; c.beginPath(); c.moveTo(1, -4.2); c.lineTo(10, 0); c.lineTo(1, 4.2); c.fill(); c.strokeStyle = '#6d7480'; c.lineWidth = 1; c.beginPath(); for (let i = 0; i < 3; i++) { const x = 1.5 + (i * 3 + t * 24) % 8, w = 4.2 * (1 - (x - 1) / 9); c.moveTo(x, -w); c.lineTo(x + 1, w); } c.stroke(); break;
    case 'loch': {
      const o = h.t > (h.k ? h.k.open : 0);
      if (!o) { add(() => dot(c, '#9a5bff', 0, 0, 12)); circ(5, '#1a0b2c'); break; }
      const s = Math.min(1, (h.t - h.k.open) * 3) * clamp((h.life - h.t) * 4, 0, 1), R = 20 + (h.t - h.k.open) * 4;
      add(() => dot(c, '#8a4bff', 0, 0, R * 3.4 * s)); c.lineWidth = 1.6;
      for (let i = 0; i < 7; i++) { c.strokeStyle = i % 2 ? '#d9b8ff' : '#8f5bff'; c.beginPath(); const a = -t * 6 + i * 0.9, q = R * (0.9 + i * 0.13) * s; c.arc(0, 0, q, a, a + 1.5); c.stroke(); }
      circ(R * 0.75 * s, '#07020f'); break;
    }
    case 'feuer': add(() => { const f = clamp((h.life - h.t) * 1.6, 0, 1), q = Math.sin(t * 17 + (h.ph || 0)) * 1.6; dot(c, '#ff4a1c', 0, 0, (13 + q) * f); dot(c, '#ffb63a', 0, 0, (7 - q * 0.6) * f); }); break;
    case 'erde': circ(6, '#6b4a30'); circ(4, '#93683f', -1.3, -1.4); circ(1.4, '#4b3220', 2.4, 2); break;
    case 'drohne': box(-4.5, -2.6, 9, 5.2, '#5f5870'); box(-4.5, 0.6, 9, 2, '#3f394c'); circ(2, col, 2.6); c.strokeStyle = 'rgba(220,230,255,.75)'; c.lineWidth = 1.2; c.beginPath(); c.ellipse(-3, -5, 5.4 * Math.abs(Math.sin(t * 26)) + 0.8, 1.2, 0, 0, 7); c.moveTo(9, -5); c.ellipse(3.6, -5, 5.4 * Math.abs(Math.cos(t * 26)) + 0.8, 1.2, 0, 0, 7); c.stroke(); break;
    case 'blitz': add(() => dot(c, '#7fd0ff', 0, 0, 12)); c.fillStyle = '#eaf8ff'; c.beginPath(); c.moveTo(3, -9); c.lineTo(-5, 1); c.lineTo(-0.6, 1); c.lineTo(-3, 9); c.lineTo(5.4, -1.8); c.lineTo(0.8, -1.8); c.closePath(); c.fill(); break;
  }
}
const ICONS = { mg: 'kugel', napalm: 'feuer' };
function weaponIcon(c, id, size) {
  if (id && id.own) { /* eigene Waffe */
    const g = { ...id.own, size: clamp(id.own.size, 90, 125), glow: Math.min(55, id.own.glow) }, k = { own: g }; c.save(); c.scale(size / 19, size / 19); if (!['stern', 'klinge', 'herz', 'kugel'].includes(g.form)) c.rotate(-0.45);
    const l = g.n > 3 ? [[-5, 0], [3, -5], [3, 5]] : g.n > 1 ? [[0, -3.8], [0, 3.8]] : [[0, 0]]; for (const [x, y] of l) { c.save(); c.translate(x, y); if (l.length > 1) c.scale(0.7, 0.7); drawGun(c, k, { t: 0.2, a: 0 }, 0.05); c.restore(); } c.restore(); return;
  }
  id = id.id || id;
  const kind = ICONS[id] || id, h = { t: 0.2, life: 1.2, a: 0, g: -0.5, k: SHOTS[kind] };
  c.save(); c.scale(size / 19, size / 19);
  if (id === 'mg') { for (const [x, y] of [[-6, 3], [0, 0], [6, -3]]) { c.save(); c.translate(x, y); c.rotate(-0.45); drawShot(c, 'kugel', h, 0, '#fff'); c.restore(); } }
  else if (id === 'schrot') for (const [x, y] of [[-6, 0], [0, -4], [1, 4], [7, -7], [8, 0], [7, 7]]) { c.save(); c.translate(x, y); drawShot(c, 'schrot', h, 0, '#fff'); c.restore(); }
  else if (id === 'laser') { c.rotate(-0.45); c.translate(0, -3.5); drawShot(c, 'laser', h, 0, '#ff5f45'); c.translate(0, 7); drawShot(c, 'laser', h, 0, '#ff5f45'); }
  else { if (['rakete', 'sucher', 'bohrer'].includes(id)) c.rotate(-0.45); if (id === 'turm') c.rotate(-1.57); if (id === 'loch') c.scale(1.5, 1.5); if (id === 'plasma') c.scale(0.85, 0.85); drawShot(c, kind, h, 0.05, '#ff5f45'); }
  c.restore();
}

/* ---------- Ansicht ---------- */
class View {
  constructor(cv) {
    this.cv = cv; this.c = cv.getContext('2d', { alpha: false });
    this.parts = []; this.arcs = []; this.feed = []; this.shake = 0; this.cx = 800; this.cy = 550; this.t = 0; this.msg = null; this.flash = 0; this.hurtT = 0;
    this.resize();
  }
  resize() {
    const p = getComputedStyle(document.getElementById('probe'));
    this.sa = { t: parseFloat(p.paddingTop) || 0, r: parseFloat(p.paddingRight) || 0, b: parseFloat(p.paddingBottom) || 0, l: parseFloat(p.paddingLeft) || 0 };
    this.w = innerWidth; this.h = innerHeight; this.d = Math.min(2, devicePixelRatio || 1);
    this.cv.width = Math.round(this.w * this.d); this.cv.height = Math.round(this.h * this.d);
    const m = Math.min(this.w, this.h); this.big = m > 600;
    this.port = this.h > this.w; this.z = m / (this.big ? 470 : this.port ? 375 : 350);
    /* Vignette */
    const v = this.vig = document.createElement('canvas'); v.width = v.height = 128; const c = v.getContext('2d'), g = c.createRadialGradient(64, 64, 38, 64, 64, 92);
    g.addColorStop(0, 'rgba(8,3,10,0)'); g.addColorStop(1, 'rgba(8,3,10,.72)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  }

  add(ty, x, y, vx, vy, l, s, col, g = 0) { if (this.parts.length < 380) this.parts.push({ ty, x, y, vx, vy, l, m: l, s, col, g }); }
  say(txt, sub, col, l = 2.4) { this.msg = { txt, sub, col, l, m: l }; }

  /* Ereignis des Spiels in Bild und Ton umsetzen */
  event(e, G) {
    const R = Math.random, near = (x, y) => Math.max(0, 1 - Math.hypot(x - this.cx, y - this.cy) / 620);
    switch (e[0]) {
      case 'X': {
        const [, x, y, r, st] = e, n = near(x, y); if (!n) break;
        if (typeof st === 'string') { const k = G.kinds[st]; if (k) gunImpact(this, G, k, x, y, r, n); break; }
        const rock = G.lv.rock;
        if (st === 0) { for (let i = 0; i < 3; i++) this.add(0, x, y, (R() - 0.5) * 120, (R() - 0.5) * 120 - 20, 0.22, 4, '#ffb347'); this.add(2, x, y, (R() - 0.5) * 90, -R() * 90, 0.5, 1.6, rock[2], 260); Sound.play('tick', n * 0.35); break; }
        const s = Math.max(12, r), big = st === 3 ? 1.6 : 1;
        this.add(0, x, y, 0, 0, 0.32, s * 2.6 * big, st === 3 ? '#a05bff' : st === 1 ? '#5dffa9' : '#ff8a3a');
        this.add(3, x, y, 0, 0, 0.38, s * 1.9 * big, st === 3 ? '#d9b8ff' : '#ffd9a0');
        for (let i = 0; i < Math.min(20, 5 + s * 0.45); i++) { const a = R() * 6.28, v = (40 + R() * 190) * (0.5 + s / 45); this.add(0, x, y, Math.cos(a) * v, Math.sin(a) * v, 0.3 + R() * 0.5, 3 + R() * 6, R() < 0.5 ? '#ff6a2b' : '#ffc04a', 90); }
        for (let i = 0; i < Math.min(12, r * 0.4); i++) { const a = R() * 6.28, v = 40 + R() * 170; this.add(2, x, y, Math.cos(a) * v, Math.sin(a) * v - 50, 0.7 + R() * 0.7, 1.4 + R() * 2.6, rock[R() * 3 | 0], 330); }
        for (let i = 0; i < Math.min(6, s * 0.16); i++) this.add(1, x + (R() - 0.5) * s, y + (R() - 0.5) * s, (R() - 0.5) * 26, -14 - R() * 26, 0.9 + R() * 0.9, s * 0.8, '');
        this.shake = Math.min(16, this.shake + s * 0.16 * n * big); Sound.play(s > 24 ? 'boom' : 'pop', n * Math.min(1, 0.35 + s / 45)); break;
      }
      case 'S': {
        const n = near(e[5], e[6]), k = e[2]; if (!n) break;
        const u = G.kinds[k]; if (u) { if (u.quiet) { if (u.pew) Sound.play('mg', n * 0.4, u.own.pitch / 100); break; } if (!u.small) { this.add(0, e[5], e[6], 0, 0, 0.08, 6 + u.own.size * 0.06 + u.own.glow * 0.05, u.own.c2); Sound.play(u.own.snd, n * 0.6, u.own.pitch / 100); } break; }
        if (k !== 'bombe') this.add(0, e[5], e[6], 0, 0, 0.07, k === 'feuer' ? 6 : 12, '#ffd08a');
        Sound.play({ kugel: 'mg', laser: 'laser', schrot: 'schrot', plasma: 'plasma', turmkugel: 'mg', rakete: 'rakete', sucher: 'rakete', feuer: 'feuer', bohrer: 'rakete', loch: 'loch', bombe: '' }[k] ?? 'wurf', n * (k === 'schrot' ? 0.4 : 0.7)); break;
      }
      case 'H': {
        const s = G.ship(e[1]); for (let i = 0; i < 4; i++) this.add(0, e[3], e[4], (R() - 0.5) * 190, (R() - 0.5) * 190, 0.25, 4, '#ffd98a');
        if (s) s.bar = 2.2;
        if (e[1] === G.me) { this.hurtT = Math.min(1, this.hurtT + e[2] / 28); Sound.play('hit', 0.8); }
        else if (e[5] === G.me) { this.add(4, e[3], e[4] - 12, (R() - 0.5) * 14, -34, 0.75, 0, String(e[2])); Sound.play('treffer', 0.5); }
        break;
      }
      case 'K': {
        const v = G.ship(e[1]), a = G.ship(e[2]); if (!v) break;
        this.feed.unshift({ a: a ? a.name : '', ac: a ? COLORS[a.col] : '#fff', v: v.name, vc: COLORS[v.col], w: e[3], l: 4.5 }); this.feed.length = Math.min(3, this.feed.length);
        if (e[1] === G.me) this.say('Abgeschossen', a ? 'von ' + a.name + ' · ' + e[3] : e[3], '#ff5f45', 2.6);
        else if (e[2] === G.me) this.say('Treffer!', v.name + ' ist raus', '#35d6c3', 1.5);
        break;
      }
      case 'B': this.arcs.push({ p: e[1], l: 0.28 }); Sound.play('blitz', near(e[1][0], e[1][1])); for (let i = 2; i < e[1].length; i += 2) this.add(0, e[1][i], e[1][i + 1], 0, 0, 0.25, 34, '#7fd0ff'); break;
      case 'D': Sound.play('erde', near(e[1], e[2])); for (let i = 0; i < 12; i++) this.add(2, e[1], e[2], (R() - 0.5) * 200, (R() - 0.5) * 200 - 40, 0.6, 2.5, G.lv.rock[1], 300); break;
      case 'P': this.add(3, e[2], e[3], 0, 0, 0.6, 44, '#bff6ff'); this.add(0, e[2], e[3], 0, 0, 0.5, 60, '#7fe9ff'); if (e[1] === G.me) { this.cx = e[2]; this.cy = e[3]; Sound.play('start', 0.6); } break;
      case 'g': { const s = G.ship(e[2]), k = CRATES[e[3]]; if (s) { for (let i = 0; i < 10; i++) this.add(0, s.x, s.y, (R() - 0.5) * 150, (R() - 0.5) * 150, 0.5, 6, k.col); if (s.id === G.me) { this.add(4, s.x, s.y - 18, 0, -26, 1.2, 0, k.name); Sound.play('kiste', 0.8); } } break; }
      case 'b': for (let i = 0; i < (e[3] ? 7 : 2); i++) this.add(e[3] ? 0 : 2, e[1], e[2], (R() - 0.5) * 130, (R() - 0.5) * 130, 0.3, e[3] ? 5 : 1.5, e[3] ? '#ffc98a' : G.lv.rock[2], 120); if (e[3]) { Sound.play('rums', near(e[1], e[2]) * 0.7); this.shake = Math.min(12, this.shake + 2.5); } break;
      case 'p': Sound.play('tick', near(e[1], e[2]) * 0.6); break;
      case 'c': Sound.play(e[1] ? 'piep' : 'los', 0.7); break;
      case 'W': this.say(e[1] % 4 ? 'Welle ' + e[1] : 'Welle ' + e[1] + ': Grubenkönig', e[1] === WAVES ? 'Die letzte' : 'von ' + WAVES, '#ffd166', 2.6); Sound.play('horn', 0.7); break;
    }
  }

  stepParts(dt) {
    const p = this.parts; let j = 0;
    for (let i = 0; i < p.length; i++) { const q = p[i]; q.l -= dt; if (q.l <= 0) continue; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.ty !== 2) { q.vx *= 1 - 1.8 * dt; q.vy *= 1 - 1.8 * dt; } p[j++] = q; }
    p.length = j;
    this.arcs = this.arcs.filter(a => (a.l -= dt) > 0);
    this.shake *= Math.exp(-dt * 7); this.hurtT = Math.max(0, this.hurtT - dt * 1.7);
    if (this.msg && (this.msg.l -= dt) <= 0) this.msg = null;
    this.feed = this.feed.filter(f => (f.l -= dt) > 0);
  }

  frame(G, dt, ctl, attract) {
    const c = this.c, w = G.world, { W, H, TS } = w, Z = this.z * this.d; this.t += dt; const t = this.t;
    for (const e of G.fx) this.event(e, G); G.fx.length = 0;
    w.flush(); this.stepParts(dt);
    /* Kamera */
    let f = G.my; if (attract || !f) { f = this.star && this.star.alive && G.ships.includes(this.star) ? this.star : (this.star = G.ships.find(s => s.alive)); }
    const vw = this.w / this.z, vh = this.h / this.z, pad = this.port && !attract ? 190 / this.z : 0;
    if (f && f.alive) {
      const q = 1 - Math.exp(-dt * (attract ? 1.6 : 6)); this.cx += (f.x + f.ex + f.vx * 0.22 - this.cx) * q; this.cy += (f.y + f.ey + f.vy * 0.16 + pad * 0.42 - this.cy) * q;
    }
    const lx = vw < W ? clamp(this.cx, vw / 2, W - vw / 2) : W / 2, ly = vh < H + pad ? clamp(this.cy, vh / 2, H + pad - vh / 2) : (H + pad) / 2;
    if (vw < W) this.cx = lx; this.cy = clamp(this.cy, ly - 1, ly + 1);
    const sk = this.shake, x0 = lx - vw / 2 + (Math.random() - 0.5) * sk, y0 = ly - vh / 2 + (Math.random() - 0.5) * sk;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = G.lv.deep; c.fillRect(0, 0, this.cv.width, this.cv.height);
    c.setTransform(Z, 0, 0, Z, -x0 * Z, -y0 * Z);
    /* Hintergrund mit halber Geschwindigkeit */
    const bw = vw + Math.max(0, W - vw) * 0.5 + 30, bh = vh + Math.max(0, H - vh) * 0.5 + 30; c.imageSmoothingEnabled = true;
    c.save(); c.beginPath(); c.rect(BORDER - 2, BORDER - 2, W - 2 * BORDER + 4, H - 2 * BORDER + 4); c.clip();
    c.drawImage(w.back, x0 * 0.5 - 15, y0 * 0.5 - 15, bw, bh); c.restore();
    if (G.lv.liquid) this.liquid(G, x0, vw, t, false);
    /* Fels */
    const sx = Math.max(0, x0), sy = Math.max(0, y0), ex = Math.min(W, x0 + vw), ey = Math.min(H, y0 + vh);
    if (ex > sx && ey > sy) c.drawImage(w.canvas, sx * TS, sy * TS, (ex - sx) * TS, (ey - sy) * TS, sx, sy, ex - sx, ey - sy);
    const vis = (x, y, m = 40) => x > x0 - m && x < x0 + vw + m && y > y0 - m && y < y0 + vh + m;
    for (const b of w.beams) if (vis(b.x, b.y, 90)) {
      c.fillStyle = '#5c6470'; c.fillRect(b.x, b.y, b.w, b.h); c.fillStyle = '#98a2b0'; c.fillRect(b.x, b.y, b.w, 1.6); c.fillStyle = '#343a44'; c.fillRect(b.x, b.y + 5.2, b.w, 1.8);
      for (let i = 5; i < b.w; i += 12) { c.fillStyle = '#c9d0da'; c.fillRect(b.x + i, b.y + 2.8, 1.6, 1.6); }
    }
    for (const p of w.pads) if (vis(p.x, p.y, 60)) this.pad(p, t);
    for (const k of G.crates) if (vis(k.x, k.y)) this.crate(k, t);
    for (const h of G.shots) if (vis(h.x, h.y, 90) && !(h.hold > 0.05)) {
      if (h.k.own) { drawOwn(this, c, G, h, t, dt); continue; }
      const o = G.ship(h.o), kd = h.k.as || h.kind; c.save(); c.translate(h.x, h.y); if (!['granate', 'splitter', 'erde', 'drohne', 'feuer', 'loch'].includes(kd)) c.rotate(h.a); else if (kd === 'granate' || kd === 'splitter' || kd === 'erde') c.rotate(h.t * 7);
      drawShot(c, kd, h, t, o ? COLORS[o.col] : '#ff5a5a'); c.restore();
      if (Math.random() < dt * 40) { if (h.kind === 'rakete' || h.kind === 'bohrer') this.add(1, h.x - Math.cos(h.a) * 9, h.y - Math.sin(h.a) * 9, 0, -8, 0.7, 7, ''); else if (h.kind === 'sucher') this.add(0, h.x, h.y, 0, 0, 0.35, 5, '#9a5bff'); }
      if (h.kind === 'loch' && h.t > h.k.open && Math.random() < dt * 50) { const a = Math.random() * 6.28, d = 60 + Math.random() * 90; this.add(0, h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, -Math.cos(a) * d * 2.6 - Math.sin(a) * 90, -Math.sin(a) * d * 2.6 + Math.cos(a) * 90, 0.42, 4, '#b98aff'); }
    }
    drawMass(this, c, G, t, x0, y0, vw, vh);
    for (const s of G.ships) if (s.alive && vis(s.x + s.ex, s.y + s.ey, 60)) this.shipDraw(G, s, t, dt, attract);
    this.particles(c, vis);
    c.globalCompositeOperation = 'lighter';
    for (const a of this.arcs) for (let q = 0; q < 2; q++) {
      c.strokeStyle = q ? '#fff' : a.c || '#58b8ff'; c.lineWidth = q ? 1.3 : 4.5; c.globalAlpha = a.l / 0.28; c.beginPath();
      for (let i = 0; i + 3 < a.p.length; i += 2) { const [ax, ay, bx, by] = a.p.slice(i, i + 4), n = 9; c.moveTo(ax, ay); for (let j = 1; j < n; j++) { const u = j / n; c.lineTo(ax + (bx - ax) * u + (Math.random() - 0.5) * 17, ay + (by - ay) * u + (Math.random() - 0.5) * 17); } c.lineTo(bx, by); } c.stroke();
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    if (G.lv.liquid) this.liquid(G, x0, vw, t, true);
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.vig, 0, 0, this.cv.width, this.cv.height);
    if (this.hurtT > 0) { c.fillStyle = `rgba(255,50,30,${this.hurtT * 0.3})`; c.fillRect(0, 0, this.cv.width, this.cv.height); }
    c.setTransform(this.d, 0, 0, this.d, 0, 0);
    if (!attract) { this.markers(G, x0, y0); this.hud(G, t); if (ctl) this.controls(G, ctl, t); }
  }

  liquid(G, x0, vw, t, over) {
    const { W, H } = G.world, c = this.c, y = G.world.liquidY, lava = G.lv.liquid === 'lava', a = Math.max(BORDER, x0 - 4), b = Math.min(W - BORDER, x0 + vw + 4);
    c.beginPath(); c.moveTo(a, H - BORDER); for (let x = a; x <= b + 8; x += 9) c.lineTo(Math.min(x, b), y + Math.sin(x * 0.035 + t * (lava ? 0.9 : 1.7)) * 2.4 + Math.sin(x * 0.081 - t * 1.3) * 1.4); c.lineTo(b, H - BORDER); c.closePath();
    if (!over) { const g = c.createLinearGradient(0, y, 0, H); if (lava) { g.addColorStop(0, '#ffd257'); g.addColorStop(0.12, '#ff7a24'); g.addColorStop(1, '#a51f0c'); } else { g.addColorStop(0, 'rgba(70,190,215,.62)'); g.addColorStop(0.3, 'rgba(24,110,150,.7)'); g.addColorStop(1, 'rgba(6,42,74,.92)'); } c.fillStyle = g; c.fill(); }
    else {
      c.fillStyle = lava ? 'rgba(255,96,20,.42)' : 'rgba(30,130,170,.26)'; c.fill();
      c.beginPath(); for (let x = a; x <= b; x += 9) c.lineTo(x, y + Math.sin(x * 0.035 + t * (lava ? 0.9 : 1.7)) * 2.4 + Math.sin(x * 0.081 - t * 1.3) * 1.4); c.strokeStyle = lava ? '#fff0a8' : 'rgba(200,250,255,.75)'; c.lineWidth = 1.6; c.stroke();
      if (Math.random() < 0.3) { const x = a + Math.random() * (b - a); if (!G.world.solid(x, y)) lava ? this.add(0, x, y, (Math.random() - 0.5) * 20, -30 - Math.random() * 50, 1.2, 3.4, '#ff8a3a') : this.add(0, x, y + 30 + Math.random() * 90, 0, -30, 0.9, 1.8, '#8fe9ff'); }
      if (lava) { c.globalCompositeOperation = 'lighter'; const g = c.createLinearGradient(0, y - 90, 0, y); g.addColorStop(0, 'rgba(255,90,20,0)'); g.addColorStop(1, 'rgba(255,90,20,.3)'); c.fillStyle = g; c.fillRect(a, y - 90, b - a, 90); c.globalCompositeOperation = 'source-over'; }
    }
  }

  pad(p, t) {
    const c = this.c, x = p.x - p.w, w = p.w * 2, y = p.y;
    c.fillStyle = '#3b3f49'; for (const q of [x + 8, x + w - 12]) { c.fillRect(q, y + 6, 4, 13); }
    c.fillStyle = '#6d7583'; c.fillRect(x, y, w, 7); c.fillStyle = '#b7c0cd'; c.fillRect(x, y, w, 1.8); c.fillStyle = '#3f4550'; c.fillRect(x, y + 5.4, w, 1.6);
    c.fillStyle = '#ffd166'; for (let i = 4; i < w - 6; i += 12) { c.beginPath(); c.moveTo(x + i, y + 5.2); c.lineTo(x + i + 4, y + 2); c.lineTo(x + i + 8, y + 2); c.lineTo(x + i + 4, y + 5.2); c.fill(); }
    const on = (t * 1.2 % 1) < 0.5; c.globalCompositeOperation = 'lighter'; dot(c, on ? '#7be38c' : '#2c6e46', x + 2, y - 1, on ? 9 : 5); dot(c, on ? '#7be38c' : '#2c6e46', x + w - 2, y - 1, on ? 9 : 5); c.globalCompositeOperation = 'source-over';
  }

  crate(k, t) {
    const c = this.c, d = CRATES[k.ty], y = k.y + Math.sin(t * 2.2 + k.id) * 2.5;
    c.globalCompositeOperation = 'lighter'; dot(c, d.col, k.x, y, 24 + Math.sin(t * 4) * 3); c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#2b2230'; c.fillRect(k.x - 9, y - 8, 18, 16); c.fillStyle = d.col; c.fillRect(k.x - 9, y - 8, 18, 3); c.fillStyle = shade(d.col, -0.45); c.fillRect(k.x - 9, y + 5, 18, 3);
    c.fillStyle = '#fff'; c.save(); c.translate(k.x, y);
    if (d.id === 'rep') { c.fillRect(-1.3, -3.6, 2.6, 7.4); c.fillRect(-3.7, -1.2, 7.4, 2.6); }
    else if (d.id === 'mun') for (const q of [-3.6, 0, 3.6]) { c.beginPath(); c.moveTo(q - 1.2, 3.6); c.lineTo(q - 1.2, -1.6); c.lineTo(q, -3.8); c.lineTo(q + 1.2, -1.6); c.lineTo(q + 1.2, 3.6); c.fill(); }
    else if (d.id === 'schild') { c.beginPath(); c.moveTo(0, -4); c.lineTo(3.8, -2.4); c.quadraticCurveTo(3.6, 2.6, 0, 4.4); c.quadraticCurveTo(-3.6, 2.6, -3.8, -2.4); c.fill(); }
    else { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * 0.628 - 1.57, r = i % 2 ? 1.9 : 4.5; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); }
    c.restore();
  }

  shipDraw(G, s, t, dt, attract) {
    const c = this.c, x = s.x + s.ex, y = s.y + s.ey, col = COLORS[s.col], k = s.scale || 1, ca = Math.cos(s.a), sa = Math.sin(s.a), hl = HULLS[s.ship];
    if (s.rv) { /* zwei kleine Bremsdüsen vorn */
      const fx = hl.body[0][0] - 5; c.save(); c.translate(x, y); c.rotate(s.a); c.scale(k, k); c.globalCompositeOperation = 'lighter'; const l = 7 + Math.random() * 5;
      for (const q of [-1, 1]) { c.fillStyle = 'rgba(255,130,40,.8)'; c.beginPath(); c.moveTo(fx, q * 3); c.lineTo(fx + l + 3, q * 8); c.lineTo(fx - 1, q * 7); c.fill(); c.fillStyle = 'rgba(255,240,180,.9)'; c.beginPath(); c.moveTo(fx, q * 4); c.lineTo(fx + l * 0.6 + 2, q * 7); c.lineTo(fx - 1, q * 6); c.fill(); dot(c, '#ff8a3a', fx + 3, q * 6, 9); }
      c.restore(); if (Math.random() < dt * 40) { const q = Math.random() < 0.5 ? -6 : 6, v = 90 + Math.random() * 50; this.add(0, x + (ca * fx - sa * q) * k, y + (sa * fx + ca * q) * k, ca * v - sa * q * 5 + s.vx * 0.4, sa * v + ca * q * 5 + s.vy * 0.4, 0.26, 4 * k, Math.random() < 0.5 ? '#ff7a2b' : '#ffc04a'); }
    } else if (s.th) {
      const nx = x + ca * (hl.noz[0] - 3) * k, ny = y + sa * (hl.noz[0] - 3) * k;
      if (Math.random() < dt * 55) this.add(0, nx, ny, -ca * (110 + Math.random() * 60) + s.vx * 0.4 + (Math.random() - 0.5) * 30, -sa * (110 + Math.random() * 60) + s.vy * 0.4 + (Math.random() - 0.5) * 30, 0.32, 5 * k, Math.random() < 0.5 ? '#ff7a2b' : '#ffc04a');
      c.save(); c.translate(x, y); c.rotate(s.a); c.scale(k, k); c.globalCompositeOperation = 'lighter'; const l = 10 + Math.random() * 7;
      c.fillStyle = 'rgba(255,130,40,.8)'; c.beginPath(); c.moveTo(hl.noz[0] - 2, -hl.noz[1] * 0.9); c.lineTo(hl.noz[0] - 3 - l, 0); c.lineTo(hl.noz[0] - 2, hl.noz[1] * 0.9); c.fill();
      c.fillStyle = 'rgba(255,240,180,.9)'; c.beginPath(); c.moveTo(hl.noz[0] - 2, -hl.noz[1] * 0.45); c.lineTo(hl.noz[0] - 3 - l * 0.55, 0); c.lineTo(hl.noz[0] - 2, hl.noz[1] * 0.45); c.fill();
      dot(c, '#ff8a3a', hl.noz[0] - 5, 0, 17); c.restore();
    }
    c.save(); c.translate(x, y); c.rotate(s.a); if (s.inv > 0) c.globalAlpha = 0.55 + 0.35 * Math.sin(t * 22);
    if (s.t.drill) { c.scale(k, k); drawShip(c, s.ship, col, s.th && !s.rv ? t : 0); } else c.drawImage(shipSprite(s.ship, col), -20 * k, -20 * k, 40 * k, 40 * k);
    c.restore();
    c.globalCompositeOperation = 'lighter';
    if (s.shield > 0) { c.strokeStyle = 'rgba(108,199,255,.8)'; c.lineWidth = 1.6; c.beginPath(); c.arc(x, y, s.r + 8 + Math.sin(t * 9), 0, 7); c.stroke(); dot(c, '#3f8fd0', x, y, s.r + 14); }
    if (s.dd > 0) dot(c, '#ff5b8a', x, y, 26 + Math.sin(t * 12) * 4);
    if (s.stun > 0) for (let i = 0; i < 2; i++) dot(c, '#9fe0ff', x + (Math.random() - 0.5) * 24, y + (Math.random() - 0.5) * 24, 7);
    if (s.goo > 0) { c.globalCompositeOperation = 'source-over'; c.fillStyle = s.gooC || '#7be04a'; c.globalAlpha = 0.75; for (let i = 0; i < 5; i++) { const a = i * 1.9 + s.id, d = s.r * (0.3 + i % 3 * 0.28); c.beginPath(); c.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7 + 1, 3.4, 3 + 1.5 * Math.sin(t * 5 + i), 0, 0, 7); c.fill(); } c.globalAlpha = 1; c.globalCompositeOperation = 'lighter'; if (Math.random() < dt * 9) this.add(2, x + (Math.random() - 0.5) * 14, y + 8, 0, 20, 0.7, 2.4, s.gooC || '#7be04a', 160); }
    if (s.heal && Math.random() < dt * 14) this.add(0, x + (Math.random() - 0.5) * 24, y + 8, 0, -40, 0.6, 4, '#7be38c');
    c.globalCompositeOperation = 'source-over';
    const hf = s.hp / s.max;
    if (hf < 0.45 && Math.random() < dt * (hf < 0.22 ? 26 : 11)) { this.add(1, x, y, (Math.random() - 0.5) * 14, -22, 0.9, 9, ''); if (hf < 0.25) this.add(0, x + (Math.random() - 0.5) * 9, y + (Math.random() - 0.5) * 9, 0, -30, 0.3, 7, '#ff6a2b'); }
    s.bar = Math.max(0, (s.bar || 0) - dt);
    if (!attract && s.id !== G.me) {
      const bw = 26 * k; if (s.bar > 0 || s.boss) { c.fillStyle = 'rgba(10,4,12,.7)'; c.fillRect(x - bw / 2 - 1, y - s.r - 13, bw + 2, 4.4); c.fillStyle = hf > 0.35 ? col : '#ff4a3a'; c.fillRect(x - bw / 2, y - s.r - 12, bw * clamp(hf, 0, 1), 2.4); }
      c.font = '700 8.5px Saira, sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(10,4,12,.6)'; c.fillText(s.name, x + 0.6, y - s.r - 15.4); c.fillStyle = col; c.fillText(s.name, x, y - s.r - 16);
    }
  }

  particles(c, vis) {
    const sm = smokeSprite();
    for (const p of this.parts) { if (!vis(p.x, p.y)) continue; const f = p.l / p.m;
      if (p.ty === 1) { c.globalAlpha = f * 0.6; const s = p.s * (1.7 - f); c.drawImage(sm, p.x - s, p.y - s, s * 2, s * 2); }
      else if (p.ty === 2) { c.globalAlpha = Math.min(1, f * 2); c.fillStyle = p.col; c.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); }
    }
    c.globalCompositeOperation = 'lighter';
    for (const p of this.parts) { if (!vis(p.x, p.y, 90)) continue; const f = p.l / p.m;
      if (p.ty === 0) { c.globalAlpha = Math.min(1, f * 1.5); const s = p.s * (0.4 + f * 0.6); c.drawImage(glow(p.col), p.x - s, p.y - s, s * 2, s * 2); }
      else if (p.ty === 3) { c.globalAlpha = f * 0.8; c.strokeStyle = p.col; c.lineWidth = 3.5 * f; c.beginPath(); c.arc(p.x, p.y, p.s * (1 - f * f), 0, 7); c.stroke(); }
    }
    c.globalCompositeOperation = 'source-over'; c.textAlign = 'center'; c.font = '800 11px Saira, sans-serif';
    for (const p of this.parts) if (p.ty === 4) { c.globalAlpha = Math.min(1, p.l * 3); c.fillStyle = '#1a0e14'; c.fillText(p.col, p.x + 0.8, p.y + 0.8); c.fillStyle = '#ffe9b8'; c.fillText(p.col, p.x, p.y); }
    c.globalAlpha = 1;
  }

  /* Pfeile am Rand zu Gegnern außerhalb des Bilds */
  markers(G, x0, y0) {
    const c = this.c, me = G.my; if (!me) return; const m = 24, bot = this.port ? 215 : 24;
    for (const s of G.ships) {
      if (s === me || !s.alive || (s.t.stealth && s.team !== me.team && s.reveal <= 0)) continue;
      const x = (s.x - x0) * this.z, y = (s.y - y0) * this.z; if (x > 0 && x < this.w && y > 0 && y < this.h) continue;
      const cx = this.w / 2, cy = (this.h - bot) / 2 + 10, a = Math.atan2(y - cy, x - cx), l = this.sa.l + m, r = this.w - this.sa.r - m, tp = this.sa.t + 52, bt = this.h - bot;
      const k = Math.min(Math.cos(a) > 0 ? (r - cx) / Math.cos(a) : Math.cos(a) < 0 ? (l - cx) / Math.cos(a) : 1e9, Math.sin(a) > 0 ? (bt - cy) / Math.sin(a) : Math.sin(a) < 0 ? (tp - cy) / Math.sin(a) : 1e9);
      c.save(); c.translate(cx + Math.cos(a) * k, cy + Math.sin(a) * k); c.rotate(a); c.globalAlpha = 0.85; c.fillStyle = COLORS[s.col]; c.beginPath(); c.moveTo(11, 0); c.lineTo(-5, -7); c.lineTo(-2, 0); c.lineTo(-5, 7); c.fill(); c.restore();
    }
  }

  text(s, x, y, font, col, al = 'left') { const c = this.c; c.font = font; c.textAlign = al; c.fillStyle = 'rgba(12,5,12,.65)'; c.fillText(s, x + 1, y + 1.4); c.fillStyle = col; c.fillText(s, x, y); }

  hud(G, t) {
    const { W, H } = G.world, c = this.c, me = G.my, pl = this.place, L = 0;
    if (me) { /* Hülle */
      const T = 0; c.save(); c.translate(pl.info.x, pl.info.y); c.scale(pl.info.k, pl.info.k);
      const bw = this.big ? 190 : 138, f = clamp(me.hp / me.max, 0, 1);
      c.fillStyle = 'rgba(20,10,20,.72)'; c.fillRect(L, T, bw, 15); c.fillStyle = f > 0.5 ? '#7be38c' : f > 0.25 ? '#ffd166' : '#ff4a3a'; c.fillRect(L + 2, T + 2, (bw - 4) * f, 11);
      c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(L + 2, T + 2, (bw - 4) * f, 3.5);
      if (me.shield > 0) { c.fillStyle = '#6cc7ff'; c.fillRect(L + 2, T + 16.5, (bw - 4) * Math.min(1, me.shield / 45), 3); }
      c.font = '700 11px Saira, sans-serif'; c.textAlign = 'left'; c.fillStyle = f > 0.3 ? '#1d1420' : '#fff'; c.fillText('Hülle ' + Math.max(0, Math.ceil(me.hp)), L + 7, T + 11.5);
      let y = T + 36;
      if (G.cfg.mode === 'wellen') {
        this.text('Welle ' + G.wave + '/' + WAVES, L, y, '700 15px Saira, sans-serif', '#ffd166'); this.text('Leben ' + Math.max(0, G.lives), L + 86, y, '700 15px Saira, sans-serif', '#f6ebdc');
      } else for (const s of [...G.ships].sort((a, b) => b.kills - a.kills)) { this.text(String(s.kills), L + 9, y, '800 16px Saira, sans-serif', COLORS[s.col], 'center'); this.text(s.name, L + 24, y, (s === me ? '700' : '500') + ' 13px Saira, sans-serif', s === me ? '#fff' : '#d9cbd3'); y += 18; }
      c.restore();
    }
    /* Karte */
    G.world.updateMini(G.t); const { x: X, y: T, w: mw, h: mh } = pl.map;
    c.globalAlpha = 0.9; c.drawImage(G.world.mini, X, T, mw, mh); c.globalAlpha = 1; c.strokeStyle = 'rgba(246,235,220,.35)'; c.lineWidth = 1; c.strokeRect(X - 0.5, T - 0.5, mw + 1, mh + 1);
    const pt = (x, y, col, r) => { c.fillStyle = col; c.beginPath(); c.arc(X + x / W * mw, T + y / H * mh, r, 0, 7); c.fill(); };
    for (const p of G.world.pads) { c.fillStyle = '#7be38c'; c.fillRect(X + p.x / W * mw - 3, T + p.y / H * mh, 6, 1.5); }
    for (const k of G.crates) if (t * 2 % 1 < 0.7) pt(k.x, k.y, CRATES[k.ty].col, 1.6);
    for (const s of G.ships) if (s.alive && (s === me || !me || s.team === me.team || !(s.t.stealth && s.reveal <= 0))) { if (s === me) pt(s.x, s.y, '#fff', 3.6); pt(s.x, s.y, COLORS[s.col], 2.6); }
    const low = T + mh > this.h * 0.7, Rr = clamp(X + mw, Math.min(260, this.w - 14), this.w - 14); let fy = low ? T - 8 : T + mh + 17; for (const f of this.feed) { c.globalAlpha = Math.min(1, f.l); this.text(f.v, Rr, fy, '700 12px Saira, sans-serif', f.vc, 'right'); const wv = c.measureText(f.v).width; this.text((f.a ? '› ' : '') + f.w + (f.a ? ' ›' : ''), Rr - wv - 5, fy, '500 11px Saira, sans-serif', '#d9cbd3', 'right'); const ww = c.measureText((f.a ? '› ' : '') + f.w + (f.a ? ' ›' : '')).width; if (f.a) this.text(f.a, Rr - wv - ww - 10, fy, '700 12px Saira, sans-serif', f.ac, 'right'); c.globalAlpha = 1; fy += low ? -17 : 17; }
    /* Mitte */
    const mx = this.w / 2, my = this.h * (this.port ? 0.27 : 0.3);
    if (G.wait > 0 && !this.hold) { const n = Math.ceil(G.wait), k = 1 + (G.wait % 1) * 0.35; c.save(); c.translate(mx, my); c.scale(k, k); this.text(n > 3 ? '3' : String(n), 0, 22, '400 64px SairaStencil, sans-serif', '#ff5f45', 'center'); c.restore(); }
    else if (me && !me.alive && !G.over && (G.cfg.mode === 'duell' || G.lives >= 0)) this.text('Zurück in ' + Math.max(1, Math.ceil(me.wait)), mx, my + 52, '700 15px Saira, sans-serif', '#f6ebdc', 'center');
    if (this.msg && G.wait <= 0) { const m = this.msg, a = Math.min(1, m.l * 3, (m.m - m.l) * 8 + 0.1); c.globalAlpha = a; this.text(m.txt, mx, my, `400 ${Math.min(34, this.w * 0.075)}px SairaStencil, sans-serif`, m.col, 'center'); if (m.sub) this.text(m.sub, mx, my + 22, '500 14px Saira, sans-serif', '#f6ebdc', 'center'); c.globalAlpha = 1; }
  }

  /* Steuerung unter den Daumen */
  controls(G, k, t) {
    const c = this.c, me = G.my; if (!me) return; const al = k.opt.alpha / 100;
    drawStick(c, k.stick, al, G.t < 14, k.left ? this.sa.l : this.w * 0.55, k.left ? this.w * 0.45 : this.w - this.sa.r);
    k.btn.forEach((b, i) => {
      const dn = b.id != null, w = i ? me.w[i - 1] : null, ok = !w || w.n > 0;
      c.globalAlpha = al * (ok ? 1 : 0.6); c.fillStyle = dn ? 'rgba(255,95,69,.6)' : 'rgba(20,10,20,.5)'; c.beginPath(); c.arc(b.x, b.y, b.r, 0, 7); c.fill();
      c.lineWidth = 2.5; c.strokeStyle = i ? 'rgba(246,235,220,.55)' : '#ff5f45'; c.stroke();
      /* Ladekreis der Hauptwaffe. Schnelle Waffen (über 4 Schuss je Sekunde) sind praktisch immer bereit */
      const cool = !i && me.m.cd >= 0.25 ? clamp(me.cd / me.m.cd, 0, 1) : 0, slow = cool > 0 && me.m.cd >= 0.8;
      if (cool > 0) { c.strokeStyle = 'rgba(20,10,20,.75)'; c.lineWidth = 5; c.beginPath(); c.arc(b.x, b.y, b.r, 0, 7); c.stroke(); c.strokeStyle = '#ffd166'; c.lineWidth = 4; c.beginPath(); c.arc(b.x, b.y, b.r, -1.57, -1.57 + 6.283 * (1 - cool)); c.stroke(); }
      if (!ok) { c.strokeStyle = '#ffd166'; c.lineWidth = 4; c.beginPath(); c.arc(b.x, b.y, b.r, -1.57, -1.57 + 6.283 * clamp(1 - w.rl / w.d.rl, 0, 1)); c.stroke(); }
      c.save(); c.translate(b.x, b.y - (i ? 2 : 0)); c.globalAlpha = al * (ok && !slow ? 1 : 0.4); weaponIcon(c, i ? w.d : me.m, b.r * (i ? 0.95 : 0.85)); c.restore();
      if (w && ok) { if (w.d.ammo > 6) { c.fillStyle = '#ffd166'; c.fillRect(b.x - 14, b.y + b.r * 0.62, 28 * w.n / w.d.ammo, 3); } else for (let j = 0; j < w.d.ammo; j++) { c.fillStyle = j < w.n ? '#ffd166' : 'rgba(255,255,255,.22)'; c.beginPath(); c.arc(b.x + (j - (w.d.ammo - 1) / 2) * 8, b.y + b.r * 0.68, 2.5, 0, 7); c.fill(); } }
      if (w && G.t < 8 && G.wait <= 0 || w && G.wait > 0) { c.globalAlpha = 0.95; this.text(w.d.name, b.x + (i === 1 ? 6 : 0), b.y - b.r - 6, '700 11px Saira, sans-serif', '#f6ebdc', 'center'); }
      c.globalAlpha = 1;
    });
    if (k.hasRb) drawRev(c, k.rb, al, G.t < 8);
  }
}
