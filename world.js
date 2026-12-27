'use strict';
/* Höhle: Erzeugung aus einer Startzahl, Kollisionsmaske, Krater, Bild.
   Nur + - * / und Wurzel, damit beide Geräte exakt dieselbe Höhle bauen. */

const BORDER = 12, NAV = 20;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* kachelbares Rauschen, Werte 0..1 */
function noiseTile(r, size, cells, octs) {
  const out = new Float32Array(size * size);
  let amp = 1, sum = 0;
  for (let o = 0; o < octs; o++) {
    const c = cells << o, lat = new Float32Array(c * c), k = c / size;
    for (let i = 0; i < lat.length; i++) lat[i] = r();
    for (let y = 0; y < size; y++) {
      const fy = y * k, y0 = fy | 0, y1 = (y0 + 1) % c; let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < size; x++) {
        const fx = x * k, x0 = fx | 0, x1 = (x0 + 1) % c; let tx = fx - x0; tx = tx * tx * (3 - 2 * tx);
        const a = lat[y0 * c + x0], b = lat[y0 * c + x1], d = lat[y1 * c + x0], e = lat[y1 * c + x1];
        out[y * size + x] += amp * (a + (b - a) * tx + (d - a) * ty + (a - b - d + e) * tx * ty);
      }
    }
    sum += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

class World {
  /* level: Kennung aus data.js oder Bauplan einer eigenen Welt */
  constructor(level, seed, size) {
    const own = typeof level === 'object', z = this.size = sizeOf(own ? level.size : size), W = this.W = z.w, H = this.H = z.h, NW = this.NW = W / NAV, NH = this.NH = H / NAV; this.TS = z.ts;
    this.lv = own ? makeLevel(level) : byId(LEVELS, level);
    this.seed = (own ? level.seed : seed) >>> 0;
    this.mask = new Uint8Array(W * H);
    this.pads = []; this.beams = []; this.rooms = [];
    this.liquidY = this.lv.liquid ? Math.floor(H * this.lv.level) : H + 999;
    this.navDirty = this.navFull = true; this.navT = -9; this.box = [1e9, 1e9, 0, 0];
    this.nav = new Uint8Array(NW * NH);
    this.queue = []; this.tnt = []; this.mat = null;
    if (own) { this.build(); this.linked = this.connected(); return; } /* eigene Welten bleiben, wie sie gebaut sind */
    /* Prüfung: alle Landeplätze müssen erreichbar sein, sonst nächste Startzahl */
    for (let i = 0; i < 12; i++) { this.build(); if (this.connected()) break; this.seed = this.seed + 7919 >>> 0; }
  }

  connected() {
    const { NW, NH } = this;
    this.navDirty = this.navFull = true; this.navT = -9; this.updateNav(0); this.navT = -9;
    const f = new Uint16Array(NW * NH), p = this.pads[0]; this.flow(p.x, p.y - 20, f);
    let all = 0, got = 0;
    for (let i = 0; i < f.length; i++) { all += this.nav[i]; if (f[i] < 65535) got++; }
    return got > all * 0.8 && this.pads.every(q => f[((q.y - 20) / NAV | 0) * NW + (q.x / NAV | 0)] < 65535);
  }

  build() {
    const { W, H } = this;
    this.pads = []; this.beams = []; this.rooms = [];
    const r = this.r = rng(this.seed ^ 0x51f15e), lv = this.lv;
    const span = (a, b) => a + (b - a) * r();
    const open = [], isl = [];
    const room = (x, y, rx, ry, box) => { const o = { x, y, rx, ry, box }; open.push(o); this.rooms.push(o); return o; };
    const tun = (a, b, w) => {
      const n = 3; let px = a.x, py = a.y;
      for (let i = 1; i <= n; i++) {
        const t = i / n, j = i < n ? 34 : 0;
        const x = a.x + (b.x - a.x) * t + span(-j, j), y = a.y + (b.y - a.y) * t + span(-j, j);
        open.push({ seg: 1, x: px, y: py, x2: x, y2: y, w }); px = x; py = y;
      }
    };
    /* Räume auf einem Raster, dann alle verbinden plus ein paar Schleifen */
    const gen = lv.gen || { room: 1, tun: 1, isl: 1 };
    const grid = (cols, rows, y0, y1, rx, ry, w, extra, straight) => {
      w *= gen.tun; if (gen.loops != null) extra = gen.loops;
      const g = [];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const jx = straight ? 14 : 46, jy = straight ? 8 : 34;
        const x = (i + 0.5) * (W - 120) / cols + 60 + span(-jx, jx);
        const y = y0 + (j + 0.5) * (y1 - y0) / rows + span(-jy, jy);
        g.push(room(x, y, span(rx[0], rx[1]) * gen.room, span(ry[0], ry[1]) * gen.room, straight));
      }
      const link = (a, b) => straight ? open.push({ seg: 1, x: g[a].x, y: g[a].y, x2: g[b].x, y2: g[b].y, w }) : tun(g[a], g[b], span(w * 0.9, w * 1.25));
      const edges = [];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        if (i + 1 < cols) edges.push([k, k + 1, r()]);
        if (j + 1 < rows) edges.push([k, k + cols, r()]);
      }
      edges.sort((a, b) => a[2] - b[2] || a[0] - b[0]);
      const p = g.map((_, i) => i), f = i => p[i] === i ? i : (p[i] = f(p[i]));
      for (const [a, b] of edges) {
        if (f(a) !== f(b)) { p[f(a)] = f(b); link(a, b); } else if (r() < extra) link(a, b);
      }
      return g;
    };
    /* Größere Welten bekommen mehr Räume, nicht größere */
    const K = W / 1600, N = v => Math.max(2, Math.round(v * K));
    if (lv.lay === 'grotte') grid(N(5), N(3), 40, H - 40, [95, 160], [75, 125], 42, 0.4);
    else if (lv.lay === 'schacht') grid(N(6), N(3), 30, H - 30, [58, 88], [115, 165], 38, 0.45);
    else if (lv.lay === 'mine') {
      grid(N(5), N(4), 30, H - 40, [62, 105], [46, 66], 37, 0.45, true);
    } else if (lv.lay === 'schlund') {
      const co = N(5), ro = N(2), g = grid(co, ro, 30, H * 0.66, [95, 165], [80, 120], 44, 0.5), ni = N(4);
      const by = H * 0.83;
      open.push({ x: W / 2, y: by, rx: W * 0.47, ry: 120 * K });
      for (let i = co * (ro - 1); i < co * ro; i++) open.push({ seg: 1, x: g[i].x, y: g[i].y, x2: g[i].x + span(-40, 40), y2: by, w: span(40, 60) * gen.tun });
      for (let i = 0; i < ni; i++) isl.push({ x: W * (0.14 + 0.72 / (ni - 1) * i) + span(-40, 40), y: by + span(-25, 25), rx: span(50, 95), ry: span(20, 34) });
    } else if (lv.lay === 'halle') {
      open.push({ x: W / 2, y: H * 0.52, rx: W * 0.46, ry: H * 0.42 });
      open.push({ x: W * 0.25, y: H * 0.42, rx: W * 0.21, ry: H * 0.34 });
      open.push({ x: W * 0.75, y: H * 0.45, rx: W * 0.21, ry: H * 0.34 });
      const ci = N(4), ri = N(3), nr = N(5);
      for (let j = 0; j < ri; j++) for (let i = 0; i < ci; i++) {
        const x = W * (0.17 + 0.66 / (ci - 1) * i + (j % 2) * 0.18 / (ci - 1)) + span(-45, 45), y = H * (0.3 + 0.4 / (ri - 1) * j) + span(-35, 35);
        isl.push({ x, y, rx: span(60, 120), ry: span(26, 52) });
      }
      for (let i = 0; i < nr; i++) this.rooms.push({ x: W * (0.16 + 0.68 / (nr - 1) * i), y: H * (i % 2 ? 0.2 : 0.72), rx: 90, ry: 70 });
    } else if (lv.lay === 'leer') {
      open.push({ x: W / 2, y: H / 2, rx: W / 2 - 34, ry: H / 2 - 34, box: true });
      const nr = N(4); for (let i = 0; i < nr; i++) this.rooms.push({ x: W * (0.14 + 0.72 / (nr - 1) * i), y: H * 0.6, rx: 60, ry: 60 });
    } else if (lv.lay === 'massiv') {
      /* voller Fels: hier wird von Hand gegraben */
    } else {
      const co = N(5), ro = N(2), g = grid(co, ro, 24, H * 0.55, [95, 150], [72, 108], 42, 0.45), ni = N(6);
      open.push({ x: W / 2, y: H * 0.74, rx: W * 0.47, ry: H * 0.2 });
      for (let i = co * (ro - 1); i < co * ro; i++) open.push({ seg: 1, x: g[i].x, y: g[i].y, x2: g[i].x, y2: H * 0.72, w: span(38, 56) * gen.tun });
      for (let i = 0; i < ni; i++) isl.push({ x: W * (0.12 + 0.76 / (ni - 1) * i) + span(-30, 30), y: H * span(0.68, 0.82), rx: span(45, 90), ry: span(24, 50) });
    }

    if (gen.isl !== 1) { for (const o of isl) { o.rx *= gen.isl; o.ry *= gen.isl; } if (gen.isl < 0.1) isl.length = 0; }
    /* grobes Abstandsfeld */
    const G = 4, gw = W / G + 1, gh = H / G + 1, field = new Float32Array(gw * gh);
    const ell = (o, x, y) => {
      if (o.box) {
        const dx = Math.abs(x - o.x) - o.rx, dy = Math.abs(y - o.y) - o.ry;
        const ox = dx > 0 ? dx : 0, oy = dy > 0 ? dy : 0;
        return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(dx, dy), 0);
      }
      const ax = (x - o.x) / o.rx, ay = (y - o.y) / o.ry;
      return (Math.sqrt(ax * ax + ay * ay) - 1) * Math.min(o.rx, o.ry);
    };
    /* jede Form nur in ihrer Umgebung eintragen; weiter weg ist der Fels ohnehin massiv */
    field.fill(999); const FAR = 100;
    const area = (x0, y0, x1, y1, f) => {
      const a = Math.max(0, Math.floor(x0 / G)), b = Math.max(0, Math.floor(y0 / G)), c = Math.min(gw - 1, Math.ceil(x1 / G)), d = Math.min(gh - 1, Math.ceil(y1 / G));
      for (let j = b; j <= d; j++) for (let i = a; i <= c; i++) f(i * G, j * G, j * gw + i);
    };
    const around = (o, f) => { const m = Math.min(o.rx, o.ry), a = o.rx + FAR * (o.box ? 1 : o.rx / m), b = o.ry + FAR * (o.box ? 1 : o.ry / m); area(o.x - a, o.y - b, o.x + a, o.y + b, f); };
    for (const o of open) {
      if (o.seg) {
        const ex = o.x2 - o.x, ey = o.y2 - o.y, l = ex * ex + ey * ey || 1, m = o.w + FAR;
        area(Math.min(o.x, o.x2) - m, Math.min(o.y, o.y2) - m, Math.max(o.x, o.x2) + m, Math.max(o.y, o.y2) + m, (x, y, k) => {
          let t = ((x - o.x) * ex + (y - o.y) * ey) / l; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = x - o.x - ex * t, qy = y - o.y - ey * t, v = Math.sqrt(qx * qx + qy * qy) - o.w; if (v < field[k]) field[k] = v;
        });
      } else around(o, (x, y, k) => { const v = ell(o, x, y); if (v < field[k]) field[k] = v; });
    }
    for (const o of isl) around(o, (x, y, k) => { const v = -ell(o, x, y); if (v > field[k]) field[k] = v; });

    /* feines Feld mit Rauschen: F > 0 ist Fels */
    const n1 = noiseTile(r, 512, 6, 3), n2 = noiseTile(r, 256, 16, 2);
    const F = this.F = new Float32Array(W * H), amp = lv.amp;
    for (let y = 0; y < H; y++) {
      const gy = y / G, j = gy | 0, ty = gy - j;
      for (let x = 0; x < W; x++) {
        const gx = x / G, i = gx | 0, tx = gx - i, k = j * gw + i;
        const a = field[k], b = field[k + 1], c = field[k + gw], d = field[k + gw + 1];
        let v = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
        v += (n1[(y & 511) * 512 + (x & 511)] - 0.5) * amp * 1.7 + (n2[(y & 255) * 256 + (x & 255)] - 0.5) * amp * 0.5;
        const e = BORDER + 3 - Math.min(x, y, W - 1 - x, H - 1 - y);
        if (e > v) v = e;
        F[y * W + x] = v;
      }
    }

    this.n2 = n2; if (lv.own) this.shape(lv.own);
    /* Landeplätze */
    const used = [], pad = (x, y) => {
      this.pads.push({ x, y, w: 36 });
      for (let q = y - 52; q < y; q++) for (let p = x - 50; p <= x + 50; p++) {
        if (p <= BORDER + 2 || p >= W - BORDER - 2 || q <= BORDER + 2) continue;
        const dx = (p - x) / 50, dy = (y - q) / 52, e = (Math.sqrt(dx * dx + dy * dy * dy) - 1) * 36, k = q * W + p;
        if (e < F[k]) F[k] = e;
      }
    };
    let cand = this.rooms.filter(o => o.y < this.liquidY - 60), want = this.size.pads;
    if (lv.own) { /* gesetzte Plätze zuerst; mindestens zwei gibt es immer */
      const P = lv.own.pads; for (let i = 0; i < P.length; i += 2) { pad(P[i], P[i + 1]); used.push({ x: P[i], y: P[i + 1] }); }
      const at = (x, y) => F[Math.round(y) * W + Math.round(x)]; cand = cand.filter(o => at(o.x, o.y) < -8);
      want = P.length > 2 ? 0 : P.length ? 1 : this.size.pads;
      if (cand.length < want) for (let j = 1; j < N(9); j++) for (let i = 1; i < N(12); i++) { const x = i * W / N(12), y = j * H / N(9); if (y < this.liquidY - 60 && at(x, y) < -24) cand.push({ x, y, rx: 40, ry: 40 }); }
    }
    for (let n = 0; n < want && cand.length; n++) {
      let best = 0, bd = -1;
      for (let i = 0; i < cand.length; i++) {
        let d = 1e9;
        for (const u of used) d = Math.min(d, Math.abs(u.x - cand[i].x) + Math.abs(u.y - cand[i].y));
        if (!used.length) d = 5000 - cand[i].x;
        if (d > bd) { bd = d; best = i; }
      }
      const o = cand.splice(best, 1)[0];
      /* Stelle mit dem höchsten Boden, damit kein Schacht zugebaut wird */
      const lim = Math.min(H - BORDER - 24, this.liquidY - 26); let x = 0, y = 1e9;
      for (const q of [0, -0.3, 0.3, -0.55, 0.55]) {
        const px = Math.round(Math.min(W - 80, Math.max(80, o.x + q * o.rx))); let lo = 0;
        for (const dx of [-24, 0, 24]) {
          let py = Math.round(o.y);
          while (py > 60 && F[py * W + px + dx] > 0) py--;
          while (py < lim && F[py * W + px + dx] < 0) py++;
          if (py > lo) lo = py;
        }
        if (lo < y - 4) { y = lo; x = px; }
      }
      y = Math.max(70, y - 5);
      used.push(o); pad(x, y);
    }
    if (lv.own) for (const x of [0.25, 0.75]) if (this.pads.length < 2) pad(Math.round(W * x), Math.round(Math.min(H * 0.5, this.liquidY - 40)));
    /* Stahlträger in der Mine */
    if (lv.lay === 'mine') for (const o of this.rooms) {
      if (r() < 0.6) this.beams.push({ x: Math.round(o.x - 34 + span(-14, 14)), y: Math.round(o.y - o.ry * 0.35), w: 68, h: 7 });
    }
    const mt = this.mat; for (let i = 0; i < F.length; i++) this.mask[i] = F[i] > 0 ? mt && mt[i] || 1 : 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < BORDER || y < BORDER || x >= W - BORDER || y >= H - BORDER) this.mask[y * W + x] = 2;
    const hard = (x, y, w, h) => { for (let q = y; q < y + h; q++) for (let p = x; p < x + w; p++) this.mask[q * W + p] = 2; };
    for (const p of this.pads) hard(p.x - p.w, p.y, p.w * 2, 7);
    for (const b of this.beams) {
      let clear = true;
      for (const p of this.pads) if (Math.abs(p.x - b.x - 34) < 90 && b.y > p.y - 60 && b.y < p.y + 20) clear = false;
      if (clear) hard(b.x, b.y, b.w, b.h); else b.off = true;
    }
    this.beams = this.beams.filter(b => !b.off);
  }

  /* Eigene Welt: Materialadern und Pinselstriche in Feld und Material eintragen */
  shape(o) {
    const { W, H } = this;
    const F = this.F, mat = this.mat = new Uint8Array(W * H), ids = Object.keys(o.mats).map(Number).sort((a, b) => a - b);
    if (ids.length) {
      const n = noiseTile(rng(this.seed ^ 0x7a11), 512, 15 - o.vein, 2), hist = new Uint32Array(1024); for (const v of n) hist[v * 1023 | 0]++;
      const lim = p => { let c = n.length * p / 100, i = 1023; while (i > 0 && (c -= hist[i]) > 0) i--; return i / 1023; };
      for (const id of ids) {
        const l = lim(o.mats[id]), ox = id * 173, oy = id * 97;
        for (let y = 0; y < H; y++) { const row = ((y + oy) & 511) * 512; for (let x = 0; x < W; x++) if (n[row + ((x + ox) & 511)] >= l) mat[y * W + x] = id; }
      }
    }
    for (const s of o.paint) this.stroke(s, 2);
  }

  /* Pinselstrich ab Stelle i: 0 gräbt, 1 ist Fels, sonst Material. Gibt den betroffenen Bereich zurück */
  stroke(s, i) {
    const { W, H } = this;
    const F = this.F, mat = this.mat, n2 = this.n2, m = s[0], r = s[1], M = r + 18; let bx = W, by = H, cx = 0, cy = 0;
    for (; i + 1 < s.length; i += 2) {
      const ax = s[i], ay = s[i + 1], j = i + 3 < s.length ? i + 2 : i; if (j === i && i > 2) break;
      const ex = s[j] - ax, ey = s[j + 1] - ay, l = ex * ex + ey * ey || 1;
      const x0 = Math.max(BORDER + 3, Math.floor(Math.min(ax, s[j]) - M)), x1 = Math.min(W - BORDER - 4, Math.ceil(Math.max(ax, s[j]) + M)), y0 = Math.max(BORDER + 3, Math.floor(Math.min(ay, s[j + 1]) - M)), y1 = Math.min(H - BORDER - 4, Math.ceil(Math.max(ay, s[j + 1]) + M));
      bx = Math.min(bx, x0); by = Math.min(by, y0); cx = Math.max(cx, x1); cy = Math.max(cy, y1);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        let t = ((x - ax) * ex + (y - ay) * ey) / l; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = x - ax - ex * t, qy = y - ay - ey * t, k = y * W + x, d = Math.sqrt(qx * qx + qy * qy) + (m === 8 ? 0 : (n2[(y & 255) * 256 + (x & 255)] - 0.5) * 9);
        if (m) { if (d < r) mat[k] = m === 1 ? 0 : m; if (r - d > F[k]) F[k] = r - d; } else if (d - r < F[k]) F[k] = d - r;
      }
    }
    return [bx, by, cx, cy];
  }

  touch(x, y, r) { const b = this.box; this.navDirty = true; b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], y - r); b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], y + r); }

  solid(x, y) {
    const { W, H } = this;
    x |= 0; y |= 0;
    return x < 0 || y < 0 || x >= W || y >= H ? 2 : this.mask[y * W + x];
  }

  /* freie Sicht zwischen zwei Punkten */
  los(x, y, x2, y2) {
    const dx = x2 - x, dy = y2 - y, n = Math.ceil(Math.hypot(dx, dy) / 5);
    for (let i = 1; i < n; i++) if (this.solid(x + dx * i / n, y + dy * i / n)) return false;
    return true;
  }

  carve(x, y, r) {
    const { W, H } = this;
    if (this.mat) return this.carveMat(x, y, r);
    const m = this.mask, r2 = r * r; let n = 0;
    const x0 = Math.max(0, Math.ceil(x - r)), x1 = Math.min(W - 1, Math.floor(x + r));
    const y0 = Math.max(0, Math.ceil(y - r)), y1 = Math.min(H - 1, Math.floor(y + r));
    for (let q = y0; q <= y1; q++) for (let p = x0; p <= x1; p++) {
      const k = q * W + p;
      if (m[k] === 1 && (p - x) * (p - x) + (q - y) * (q - y) <= r2) { m[k] = 0; n++; }
    }
    if (n) { this.touch(x, y, r); this.queue.push([0, x, y, r]); }
    return n;
  }

  /* Krater in gemischtem Material: jede Zelle nach ihrer Festigkeit, Sprengstoff wird gemeldet */
  carveMat(x, y, r) {
    const { W, H } = this;
    const m = this.mask, R = r * 1.45, runs = []; let n = 0, mixed = false, tn = 0, tx = 0, ty = 0;
    const x0 = Math.max(0, Math.ceil(x - R)), x1 = Math.min(W - 1, Math.floor(x + R)), y0 = Math.max(0, Math.ceil(y - R)), y1 = Math.min(H - 1, Math.floor(y + R));
    for (let q = y0; q <= y1; q++) {
      let a = -1;
      for (let p = x0; p <= x1 + 1; p++) {
        const k = q * W + p, v = p <= x1 ? m[k] : 0, f = v ? r * MAT_F[v] : -1, d = (p - x) * (p - x) + (q - y) * (q - y), out = v && d <= f * f && f > 0;
        if (v > 2 && d <= R * R) mixed = true;
        if (out) { m[k] = 0; n++; if (a < 0) a = p; if (v === 5) { tn++; tx += p; ty += q; } }
        else if (a >= 0) { runs.push(a, q, p - a); a = -1; }
      }
    }
    if (n) { this.touch(x, y, R); this.queue.push(mixed ? [2, x, y, r, runs] : [0, x, y, r]); }
    if (tn > 6 && this.tnt.length < 24) this.tnt.push([Math.round(tx / tn), Math.round(ty / tn)]);
    return n;
  }

  fill(x, y, r) {
    const { W, H } = this;
    const m = this.mask, r2 = r * r; let n = 0;
    for (let q = Math.max(0, Math.ceil(y - r)); q <= Math.min(H - 1, y + r); q++)
      for (let p = Math.max(0, Math.ceil(x - r)); p <= Math.min(W - 1, x + r); p++)
        if (!m[q * W + p] && (p - x) * (p - x) + (q - y) * (q - y) <= r2) { m[q * W + p] = 1; n++; }
    if (n) { this.touch(x, y, r); this.queue.push([1, x, y, r]); } return n;
  }

  /* grobes Wegenetz für die Bots */
  updateNav(t) {
    const { W, H, NW, NH } = this;
    if (!this.navDirty || t - this.navT < 0.7) return;
    this.navDirty = false; this.navT = t;
    /* nur den veränderten Ausschnitt neu prüfen, sonst ruckelt es in großen Welten */
    const B = this.navFull ? [0, 0, W, H] : this.box, i0 = Math.max(0, B[0] / NAV - 1 | 0), j0 = Math.max(0, B[1] / NAV - 1 | 0), i1 = Math.min(NW - 1, B[2] / NAV + 1 | 0), j1 = Math.min(NH - 1, B[3] / NAV + 1 | 0); this.navFull = false; this.box = [1e9, 1e9, 0, 0];
    const lava = this.lv.liquid === 'lava' ? this.liquidY - 18 : H;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i * NAV + 10, y = j * NAV + 10; let ok = y < lava ? 1 : 0;
      for (let b = -9; ok && b <= 9; b += 6) for (let a = -9; a <= 9; a += 6) if (this.solid(x + a, y + b)) { ok = 0; break; }
      this.nav[j * NW + i] = ok;
    }
  }

  /* Abstand jeder Zelle zum Ziel */
  flow(x, y, out) {
    const { NW, NH } = this;
    out.fill(65535);
    const q = World.q, nav = this.nav; let h = 0, t = 0;
    const ci = Math.max(0, Math.min(NW - 1, x / NAV | 0)), cj = Math.max(0, Math.min(NH - 1, y / NAV | 0));
    out[cj * NW + ci] = 0; q[t++] = cj * NW + ci;
    /* Ziel steckt in einer Nische: die nächsten freien Zellen mitnehmen */
    for (let r = 1; r < 5 && t < 2; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const i = ci + a, j = cj + b, k = j * NW + i;
      if (i >= 0 && j >= 0 && i < NW && j < NH && nav[k] && out[k] === 65535) { out[k] = r; q[t++] = k; }
    }
    while (h < t) {
      const k = q[h++], d = out[k] + 1, i = k % NW;
      if (i > 0 && out[k - 1] === 65535 && nav[k - 1]) { out[k - 1] = d; q[t++] = k - 1; }
      if (i < NW - 1 && out[k + 1] === 65535 && nav[k + 1]) { out[k + 1] = d; q[t++] = k + 1; }
      if (k >= NW && out[k - NW] === 65535 && nav[k - NW]) { out[k - NW] = d; q[t++] = k - NW; }
      if (k < NW * (NH - 1) && out[k + NW] === 65535 && nav[k + NW]) { out[k + NW] = d; q[t++] = k + NW; }
    }
  }

  /* freie Stelle im Raum, z. B. für Kisten */
  freeSpot(rand) {
    const { W, H } = this;
    for (let i = 0; i < 80; i++) {
      const x = 60 + rand() * (W - 120), y = 60 + rand() * (H - 120);
      if (y > this.liquidY - 20) continue;
      let ok = true;
      for (let a = -14; ok && a <= 14; a += 7) for (let b = -14; b <= 14; b += 7) if (this.solid(x + a, y + b)) { ok = false; break; }
      if (ok) return [Math.round(x), Math.round(y)];
    }
    return [this.pads[0].x, this.pads[0].y - 20];
  }

  /* ---------- Bild ---------- */
  paint() {
    const { W, H, TS } = this;
    const lv = this.lv, r = rng(this.seed ^ 0x9e3779), F = this.F;
    const S = 512, nA = noiseTile(r, S, 8, 5), nB = noiseTile(r, S, 5, 3);
    const lum = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const k = y * S + x, up = nA[((y + S - 2) & 511) * S + ((x + S - 2) & 511)], dn = nA[((y + 2) & 511) * S + ((x + 2) & 511)];
      let v = 0.42 + (nA[k] - 0.5) * 0.7 + (dn - up) * -2.6;
      lum[k] = v < 0 ? 0 : v > 1 ? 1 : v;
    }
    const c0 = hex(lv.rock[0]), c1 = hex(lv.rock[1]), c2 = hex(lv.rock[2]), deep = hex(lv.deep), cr = hex(lv.crust);
    const lut = new Float32Array(768);
    for (let i = 0; i < 256; i++) {
      const t = i / 255, c = t < 0.5 ? mix(c0, c1, t * 2) : mix(c1, c2, t * 2 - 1);
      lut.set(c, i * 3);
    }
    const mt = this.mat, mlut = MATS.map(m => { if (!m) return null; const l = new Float32Array(768), [a, b, d] = m.col.map(hex); for (let i = 0; i < 256; i++) l.set(i < 128 ? mix(a, b, i / 127) : mix(b, d, (i - 128) / 127), i * 3); return l; });
    const crack = lv.crack && hex(lv.crack), hot = lv.liquid === 'lava', TW = W * TS, TH = H * TS;
    const cv = this.canvas = document.createElement('canvas'); cv.width = TW; cv.height = TH;
    const c = this.ctx = cv.getContext('2d'), rows = 100;
    for (let sy = 0; sy < TH; sy += rows) {
      const hN = Math.min(rows, TH - sy), img = c.createImageData(TW, hN), D = img.data;
      for (let j = 0; j < hN; j++) {
        const ty = sy + j, wy = (ty + 0.5) / TS - 0.5, y0 = Math.max(0, Math.floor(wy)), y1 = Math.min(H - 1, y0 + 1), fy = Math.max(0, wy - y0);
        const ua = Math.max(0, y0 - 5) * W, ub = Math.max(0, y1 - 5) * W, r0 = y0 * W, r1 = y1 * W, tr = (ty & 511) * S;
        for (let tx = 0; tx < TW; tx++) {
          const wx = (tx + 0.5) / TS - 0.5, x0 = wx < 0 ? 0 : wx | 0, x1 = x0 + 1 < W ? x0 + 1 : x0, fx = wx < 0 ? 0 : wx - x0;
          const a = F[r0 + x0], b = F[r0 + x1], e = F[r1 + x0], g = F[r1 + x1];
          const d = a + (b - a) * fx + (e - a) * fy + (a - b - e + g) * fx * fy;
          const o = (j * TW + tx) * 4;
          if (d < -0.4) { /* Schatten vor der Wand */
            if (d > -13) { const q = 1 + d / 13; D[o] = 6; D[o + 1] = 2; D[o + 2] = 8; D[o + 3] = q * q * 165; } continue;
          }
          const L = lum[tr + (tx & 511)];
          let li = (L * 255 | 0) * 3, dk = d < 20 ? 1.22 - d * 0.0135 : d < 85 ? 0.95 - (d - 20) * 0.0102 : 0.287, up = 0;
          if (d < 14) {
            const q = F[ua + x0], v = F[ub + x0]; up = d - (q + (F[ua + x1] - q) * fx) * (1 - fy) - (v + (F[ub + x1] - v) * fx) * fy;
            const s = up > 3 ? 1 : up < -3 ? -1 : up / 3; dk *= 1 + s * 0.2; if (d < 1.7) dk *= 1.35;
          }
          const mv = mt ? mt[(ty / TS | 0) * W + (tx / TS | 0)] : 0;
          if (mv) { /* Material mit eigenem Muster */
            const l = mlut[mv]; let k = L, z = Math.max(dk, 0.62);
            if (mv === 5) { if ((tx + ty) % 44 < 15) { k = 0.05; } else k = 0.42 + L * 0.4; }
            else if (mv === 6) { const u = (tx % 26) - 13, v = (ty % 26) - 13; k = u * u + v * v < 30 ? 0.95 : 0.35 + L * 0.3; }
            else if (mv === 7) { const v = Math.abs(nB[((ty * 3 >> 1) & 511) * S + ((tx * 3 >> 1) & 511)] - 0.5); k = v < 0.035 ? 1 - v * 9 : L * 0.42; if (v < 0.035) z = 1.1; }
            else if (mv === 8) { const u = tx % 52, v = ty % 52; k = u < 2 || v < 2 ? 0.02 : u < 4 || v < 4 ? 0.9 : ((u > 7 && u < 12) || (u > 43 && u < 48)) && ((v > 7 && v < 12) || (v > 43 && v < 48)) ? 0.95 : 0.4 + L * 0.2; }
            else if (mv === 4) k = Math.min(1, L * 0.8 + ((tx * 7 + ty * 13) % 11 < 2 ? 0.32 : 0.05));
            li = (Math.min(1, k) * 255 | 0) * 3; D[o] = l[li] * z; D[o + 1] = l[li + 1] * z; D[o + 2] = l[li + 2] * z; D[o + 3] = d > 0.4 ? 255 : 165 + (d + 0.4) * 112; continue;
          }
          let R = lut[li] * dk + deep[0] * (1 - dk), Gc = lut[li + 1] * dk + deep[1] * (1 - dk), B = lut[li + 2] * dk + deep[2] * (1 - dk);
          if (up > 1.6 && d < lv.cw * (0.5 + L * 1.3) * Math.min(1, (up - 1.6) * 0.8)) {
            const q = 0.72 + L * 0.42; R = cr[0] * q; Gc = cr[1] * q; B = cr[2] * q;
          }
          if (crack) {
            const v = Math.abs(nB[((ty / TS | 0) & 511) * S + ((tx / TS | 0) & 511)] - 0.5);
            if (hot) {
              const lim = 0.004 + 0.016 * (ty / TH);
              if (v < lim * 2.6) { const q = 1 - v / (lim * 2.6); R += (crack[0] - R) * q * 0.9; Gc += (crack[1] - Gc) * q * 0.85; B += (crack[2] - B) * q * 0.7; }
            } else if (v < 0.006 && L > 0.45) { R = crack[0] * (0.6 + L * 0.5); Gc = crack[1] * (0.6 + L * 0.5); B = crack[2] * (0.5 + L * 0.5); }
          }
          D[o] = R; D[o + 1] = Gc; D[o + 2] = B;
          D[o + 3] = d > 0.4 ? 255 : 165 + (d + 0.4) * 112;
        }
      }
      c.putImageData(img, 0, sy);
    }
    /* Musterkachel für aufgeschüttete Erde */
    const tile = document.createElement('canvas'); tile.width = tile.height = 256;
    const tc = tile.getContext('2d'), ti = tc.createImageData(256, 256);
    for (let i = 0; i < 65536; i++) {
      const L = lum[(i >> 8) * 2 * S + (i & 255) * 2], li = (L * 255 | 0) * 3;
      ti.data[i * 4] = lut[li] * 0.85 + 14; ti.data[i * 4 + 1] = lut[li + 1] * 0.85 + 10; ti.data[i * 4 + 2] = lut[li + 2] * 0.85 + 6; ti.data[i * 4 + 3] = 255;
    }
    tc.putImageData(ti, 0, 0);
    this.pattern = c.createPattern(tile, 'repeat');
    this.decorate(r);
    this.paintBack(r, nB);
    this.F = null;
    this.mini = document.createElement('canvas'); this.mini.width = 160; this.mini.height = 110; this.miniT = -9;
  }

  decorate(r) {
    const { W, H, TS } = this;
    const c = this.ctx, kind = this.lv.decor;
    c.save(); c.scale(TS, TS);
    const surf = (x, dir) => {
      const list = [];
      for (let y = 20; y < H - 20; y++) {
        const a = this.solid(x, y - 1), b = this.solid(x, y);
        if (dir > 0 && !a && b === 1) list.push(y);
        if (dir < 0 && a === 1 && !b) list.push(y);
      }
      return list;
    };
    const nearPad = (x, y) => this.pads.some(p => Math.abs(p.x - x) < 58 && Math.abs(p.y - y) < 30) || this.beams.some(b => x > b.x - 8 && x < b.x + b.w + 8 && Math.abs(b.y - y) < 14);
    const poly = (pts, f) => { c.fillStyle = f; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.fill(); };
    for (let x = 26; x < W - 26; x += 7 + r() * 16) {
      const xi = Math.round(x);
      for (const y of surf(xi, 1)) {
        const q = r(); if (nearPad(xi, y)) continue;
        if (kind === 'kristall' && q < 0.42) {
          const hue = r() < 0.6 ? ['#7a4fe0', '#d3b6ff', '#a37bff'] : ['#d2478f', '#ffc4e2', '#ff7fb8'];
          const n = 2 + (r() * 3 | 0);
          for (let i = 0; i < n; i++) {
            const h = 7 + r() * 20, w = 2.4 + r() * 3, l = (i - n / 2 + 0.5) * 6 + r() * 2, tip = l * 0.9;
            poly([[xi + l - w, y + 3], [xi + l - w * 0.8 + tip * 0.7, y - h * 0.75], [xi + l + tip, y - h], [xi + l + tip * 0.7, y - h * 0.72], [xi + l, y + 3]], hue[1]);
            poly([[xi + l, y + 3], [xi + l + tip * 0.7, y - h * 0.72], [xi + l + tip, y - h], [xi + l + w + tip * 0.7, y - h * 0.68], [xi + l + w, y + 3]], hue[0]);
            poly([[xi + l - w * 0.3, y + 2], [xi + l + tip * 0.65 - 0.4, y - h * 0.7], [xi + l + tip * 0.7 + 0.5, y - h * 0.7], [xi + l + w * 0.3, y + 2]], hue[2]);
          }
        } else if (kind === 'pilz' && q < 0.4) {
          const h = 6 + r() * 26, w = 5 + h * 0.42, big = h > 15;
          c.fillStyle = '#d9cfa8'; c.beginPath(); c.moveTo(xi - w * 0.2, y + 2); c.quadraticCurveTo(xi - w * 0.05, y - h * 0.5, xi - w * 0.13, y - h); c.lineTo(xi + w * 0.15, y - h); c.quadraticCurveTo(xi + w * 0.12, y - h * 0.5, xi + w * 0.24, y + 2); c.fill();
          c.fillStyle = big ? '#2fae97' : '#d8703c'; c.beginPath(); c.moveTo(xi - w, y - h + 1); c.bezierCurveTo(xi - w * 0.9, y - h - w * 1.05, xi + w * 0.9, y - h - w * 1.05, xi + w, y - h + 1); c.quadraticCurveTo(xi, y - h + 3.5, xi - w, y - h + 1); c.fill();
          c.fillStyle = big ? '#a7ffe6' : '#ffd9a8';
          for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(xi + (i - 1) * w * 0.5, y - h - w * (i === 1 ? 0.5 : 0.24), w * 0.11 + 0.3, 0, 7); c.fill(); }
        } else if (kind === 'pilz') {
          c.strokeStyle = q < 0.7 ? '#8fce55' : '#5e9437'; c.lineWidth = 0.9; c.beginPath();
          for (let i = -2; i < 3; i++) { c.moveTo(xi + i * 1.6, y + 1); c.lineTo(xi + i * 2.4 + r() * 2 - 1, y - 3 - r() * 5); } c.stroke();
        } else if (kind === 'tang' && q < 0.5) {
          const wet = y > this.liquidY, h = (wet ? 16 : 5) + r() * (wet ? 34 : 6);
          c.strokeStyle = q < 0.25 ? '#4fae7a' : '#8dbf56'; c.lineWidth = wet ? 1.8 : 1;
          for (let i = 0; i < 3; i++) { const l = xi + i * 3 - 3, s = r() * 10 - 5; c.beginPath(); c.moveTo(l, y + 2); c.bezierCurveTo(l + s, y - h * 0.4, l - s, y - h * 0.7, l + s * 0.6, y - h); c.stroke(); }
        } else if (kind === 'fels' && q < 0.3) {
          const h = 5 + r() * 15, w = 3 + r() * 5;
          poly([[xi - w, y + 3], [xi - w * 0.3, y - h], [xi + w, y + 3]], '#5b3f38'); poly([[xi - w * 0.3, y - h], [xi + w, y + 3], [xi, y + 3]], '#33211f');
        } else if (kind === 'eis' && q < 0.22) {
          const h = 4 + r() * 12, w = 3 + r() * 4;
          poly([[xi - w, y + 3], [xi - 1, y - h], [xi + w, y + 3]], '#e9fbff'); poly([[xi - 1, y - h], [xi + w, y + 3], [xi, y + 3]], '#8cc8e4');
        } else if (kind === 'mine' && q < 0.09) {
          c.fillStyle = '#4b3423'; c.fillRect(xi - 5, y - 9, 10, 10); c.fillStyle = '#7d5a39'; c.fillRect(xi - 5, y - 9, 10, 2); c.fillRect(xi - 5, y - 4, 10, 1.4); c.fillStyle = '#2a1c13'; c.fillRect(xi + 3.6, y - 9, 1.4, 10);
        }
      }
      for (const y of surf(xi, -1)) {
        const q = r();
        if ((kind === 'eis' && q < 0.6) || (kind === 'fels' && q < 0.34) || (kind === 'kristall' && q < 0.22) || (kind === 'tang' && q < 0.2)) {
          const h = 5 + r() * (kind === 'eis' ? 26 : 17), w = 2 + h * 0.13;
          const f = { eis: ['#f0fcff', '#94cce6'], fels: ['#5b3f38', '#2c1c1b'], kristall: ['#8d7ccd', '#4a3c86'], tang: ['#5f8f7f', '#2c524c'] }[kind];
          poly([[xi - w, y - 3], [xi, y + h], [xi + w, y - 3]], f[0]); poly([[xi, y + h], [xi + w, y - 3], [xi + w * 0.1, y - 3]], f[1]);
        } else if (kind === 'pilz' && q < 0.4) {
          const h = 6 + r() * 26; c.strokeStyle = '#4f7a34'; c.lineWidth = 1; c.beginPath(); c.moveTo(xi, y - 2); c.quadraticCurveTo(xi + r() * 8 - 4, y + h * 0.6, xi + r() * 5 - 2, y + h); c.stroke();
          if (r() < 0.35) { c.fillStyle = '#9dffdf'; c.beginPath(); c.arc(xi, y + h, 1.7, 0, 7); c.fill(); }
        } else if (kind === 'mine' && q < 0.06) {
          c.strokeStyle = '#2a1c13'; c.lineWidth = 1; c.beginPath(); c.moveTo(xi, y - 2); c.lineTo(xi, y + 9); c.stroke();
          const g = c.createRadialGradient(xi, y + 12, 1, xi, y + 12, 16); g.addColorStop(0, 'rgba(255,205,120,.6)'); g.addColorStop(1, 'rgba(255,190,90,0)');
          c.fillStyle = g; c.fillRect(xi - 16, y - 4, 32, 32); c.fillStyle = '#ffe2a6'; c.fillRect(xi - 2, y + 9, 4, 6); c.fillStyle = '#3a2a1e'; c.fillRect(xi - 3, y + 8, 6, 1.6); c.fillRect(xi - 3, y + 14.6, 6, 1.6);
        }
      }
    }
    c.restore();
  }

  paintBack(r, nB) {
    const lv = this.lv, bw = 640, bh = 440, cv = this.back = document.createElement('canvas'); cv.width = bw; cv.height = bh;
    const c = cv.getContext('2d'), a = hex(lv.bg[0]), b = hex(lv.bg[1]), img = c.createImageData(bw, bh), D = img.data;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const n = nB[(y & 511) * 512 + (x & 511)], n2 = nB[((y * 3) & 511) * 512 + ((x * 3) & 511)];
      const t = Math.max(0, Math.min(1, y / bh * 0.75 + (n - 0.5) * 1.1)), k = (y * bw + x) * 4, m = (0.62 + n2 * 0.42 - Math.max(0, Math.min(0.26, (0.44 - n) * 5))) * 0.8;
      D[k] = (a[0] + (b[0] - a[0]) * t) * m; D[k + 1] = (a[1] + (b[1] - a[1]) * t) * m; D[k + 2] = (a[2] + (b[2] - a[2]) * t) * m; D[k + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    const g = hex(lv.glow);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) {
      const x = r() * bw, y = bh * (0.2 + r() * 0.8), s = 40 + r() * 90, q = c.createRadialGradient(x, y, 0, x, y, s);
      q.addColorStop(0, rgb(g, 0.13)); q.addColorStop(1, rgb(g, 0)); c.fillStyle = q; c.fillRect(x - s, y - s, s * 2, s * 2);
    }
    c.globalCompositeOperation = 'source-over';
  }

  /* ausstehende Krater und Aufschüttungen ins Bild übernehmen */
  flush() {
    const { W, H, TS } = this;
    const c = this.ctx; if (!c || !this.queue.length) return;
    c.save(); c.beginPath(); c.rect(BORDER * TS, BORDER * TS, (W - 2 * BORDER) * TS, (H - 2 * BORDER) * TS); c.clip();
    const many = this.queue.length > 30; /* bei Dauerfeuer ohne Rußrand */
    for (const [add, x, y, r, runs] of this.queue) {
      const X = x * TS, Y = y * TS, R = r * TS;
      const blob = (k, j) => { c.beginPath(); const n = Math.max(9, R / 2.4 | 0); for (let i = 0; i < n; i++) { const w = i / n * 6.283, q = R * k * (1 + (Math.random() - 0.5) * j); c.lineTo(X + Math.cos(w) * q, Y + Math.sin(w) * q); } c.closePath(); };
      if (add === 1) {
        c.globalCompositeOperation = 'destination-over'; c.fillStyle = this.pattern; blob(1, 0.07); c.fill();
      } else {
        if (r > 5 && !many) {
          const g = c.createRadialGradient(X, Y, R * 0.8, X, Y, R * 1.42);
          g.addColorStop(0, 'rgba(12,6,8,.8)'); g.addColorStop(0.35, 'rgba(14,8,10,.5)'); g.addColorStop(1, 'rgba(14,8,10,0)');
          c.globalCompositeOperation = 'source-atop'; c.fillStyle = g; c.fillRect(X - R * 1.45, Y - R * 1.45, R * 2.9, R * 2.9);
        }
        if (add === 2) for (let i = 0; i < runs.length; i += 3) { const a = Math.floor(runs[i] * TS), b = Math.floor(runs[i + 1] * TS); c.clearRect(a, b, Math.ceil((runs[i] + runs[i + 2]) * TS) - a, Math.ceil((runs[i + 1] + 1) * TS) - b); }
        else { c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; blob(1, 0.09); c.fill(); }
      }
    }
    c.restore(); this.queue.length = 0;
  }

  /* kleine Übersichtskarte */
  updateMini(t) {
    const { W, H } = this;
    if (t - this.miniT < 0.8 && t >= this.miniT) return;
    this.miniT = t;
    const c = this.mini.getContext('2d'), img = c.createImageData(160, 110), D = img.data, k = hex(this.lv.rock[2]);
    for (let y = 0; y < 110; y++) for (let x = 0; x < 160; x++) {
      const o = (y * 160 + x) * 4, wy = (y + 0.5) * H / 110 | 0, m = this.mask[wy * W + ((x + 0.5) * W / 160 | 0)];
      if (m) { const q = m > 2 ? hex(MATS[m].col[m === 7 ? 2 : 1]) : k; D[o] = q[0]; D[o + 1] = q[1]; D[o + 2] = q[2]; D[o + 3] = 225; }
      else if (wy > this.liquidY) { const l = this.lv.liquid === 'lava'; D[o] = l ? 255 : 60; D[o + 1] = l ? 90 : 170; D[o + 2] = l ? 30 : 220; D[o + 3] = 225; }
      else { D[o + 3] = 225; D[o] = 8; D[o + 1] = 5; D[o + 2] = 10; }
    }
    c.putImageData(img, 0, 0);
  }
}
World.q = new Uint16Array(200 * 138); /* reicht für die größte Welt */
