'use strict';
/* Welten-Editor: Regler, Zufall und Malen mit dem Finger */

/* Vereinfachtes Bild einer Höhle, auch für die kleinen Vorschauen */
function drawWorld(w, im, x0 = 0, y0 = 0, x1 = im.width, y1 = im.height) {
  const { W, H } = w, D = im.data, iw = im.width, sx = W / iw, sy = H / im.height, lv = w.lv, M = w.mask, F = w.F, c = hex, r1 = c(lv.rock[1]), r2 = c(lv.crust), A = c(lv.bg[0]), B = c(lv.bg[1]), dp = c(lv.deep), lava = lv.liquid === 'lava', mc = MATS.map(m => m && m.col.map(c));
  for (let y = y0; y < y1; y++) { const wy = (y + 0.5) * sy | 0; for (let x = x0; x < x1; x++) {
    const wx = (x + 0.5) * sx | 0, k = wy * W + wx, m = M[k], o = (y * iw + x) * 4; let q, z = 1;
    if (m) {
      const d = F ? F[k] : 20, top = wy > 8 && !M[k - 7 * W]; z = m === 2 ? 0.8 : Math.max(0.5, 1.12 - d / 110);
      if (m < 3) q = m === 2 ? dp : top ? r2 : r1;
      else { const l = mc[m]; q = top ? l[2] : l[1]; z = Math.max(z, 0.72); if (m === 5 && (wx + wy) % 34 < 12 || m === 8 && (wx % 40 < 5 || wy % 40 < 5) || m === 7 && (wx * 3 + wy * 2) % 37 > 9) q = l[0]; if (m === 6 && wx % 26 < 8 && wy % 26 < 8) q = l[2]; }
    } else if (wy > w.liquidY) q = lava ? [255, 110, 30] : [40, 140, 180];
    else { const t = 0.25 + wy / H * 0.6; q = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]; }
    D[o] = q[0] * z; D[o + 1] = q[1] * z; D[o + 2] = q[2] * z; D[o + 3] = 255;
  } }
}

const TOOLS = [{ id: 0, name: 'Graben', col: '#0d0710' }, { id: 1, name: 'Fels', col: '#7b6a8c' }, ...MATS.filter(Boolean).map(m => ({ id: m.id, name: m.name, col: m.col[m.id === 7 ? 2 : 1] })), { id: 'pad', name: 'Landeplatz', col: '#7be38c' }];

class Editor {
  /* on: {test(spec), close(spec), click()} */
  constructor(on) {
    this.on = on; this.$ = id => document.getElementById(id); const $ = this.$;
    this.cv = $('w-cv'); this.c = this.cv.getContext('2d'); this.buf = document.createElement('canvas'); this.buf.width = 800; this.buf.height = 550; this.bc = this.buf.getContext('2d');
    this.tab = 0; this.tool = 0; this.brush = 40; this.hist = []; this.pts = new Map(); this.z = 1; this.px = this.py = 0; this.open_ = false;
    [...$('w-tabs').children].forEach((b, i) => b.onclick = () => { on.click(); this.setTab(i); });
    $('w-back').onclick = () => { this.flush(); this.open_ = false; on.close(this.s); };
    $('w-test').onclick = () => { this.flush(); this.open_ = false; on.test(this.s); };
    $('w-undo').onclick = () => { on.click(); this.undo(); };
    $('w-name').oninput = () => { this.s.name = $('w-name').value.replace(/[<>]/g, '').trim().slice(0, 18) || 'Meine Welt'; };
    this.bindCanvas(); addEventListener('resize', () => this.open_ && this.kick());
  }

  get W() { return sizeOf(this.s.size).w; }
  get H() { return sizeOf(this.s.size).h; }
  get k() { return this.W / 1600; }
  open(spec) { this.s = JSON.parse(JSON.stringify(spec)); this.hist = []; this.open_ = true; this.$('w-name').value = this.s.name; this.fit(); this.setTab(0); this.build(); }
  resume() { this.open_ = true; this.build(); this.panel(); }

  /* ---------- Änderungen ---------- */
  mark() { const j = JSON.stringify(this.s); if (this.hist[this.hist.length - 1] !== j) this.hist.push(j); if (this.hist.length > 40) this.hist.shift(); }
  undo() { let j = this.hist.pop(); while (j && j === JSON.stringify(this.s)) j = this.hist.pop(); if (!j) return; const n = this.s.name; this.s = JSON.parse(j); this.s.name = n; this.panel(); this.build(); }
  build() { clearTimeout(this.bt); this.bt = 0; this.world = null; this.world = new World(this.s); this.im = this.bc.createImageData(800, 550); drawWorld(this.world, this.im); this.bc.putImageData(this.im, 0, 0); this.state(); this.kick(); }
  /* Regler: nur so oft neu bauen, wie das Gerät nachkommt */
  later(ms = 0) { if (!ms && this.k > 1.2) ms = 280; /* große Welten erst bauen, wenn der Finger ruht */ if (this.bt && !ms) return; clearTimeout(this.bt); this.bt = setTimeout(() => this.build(), ms || 16); }
  flush() { if (this.bt) this.build(); }
  used() { return this.s.paint.reduce((a, s) => a + s.length, 0); }
  state(t) {
    const el = this.$('w-state'), ok = this.world && this.world.linked; el.classList.toggle('w', !!t || !ok);
    el.textContent = t || (ok ? 'Alle Bereiche sind erreichbar.' : 'Manche Bereiche sind abgeschnitten und nur durch Graben erreichbar.');
  }

  /* ---------- Bedienfeld ---------- */
  setTab(n) { this.tab = n; [...this.$('w-tabs').children].forEach((b, i) => b.setAttribute('aria-selected', i === n)); this.$('welt').classList.toggle('paint', n === 3); if (n !== 3) this.fit(); this.panel(); this.$('w-panel').scrollTop = 0; this.kick(); }
  panel() {
    const P = this.$('w-panel'), s = this.s; P.textContent = '';
    const el = (tag, cls, txt, par = P) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; par.append(e); return e; };
    const btn = (txt, fn, cls = 'btn', par) => { const b = el('button', cls, txt, par); b.onclick = () => { this.on.click(); fn(); }; return b; };
    const slider = (name, get, set, a, b, st, unit, live = true, k = '') => {
      const l = el('label', 'sl'); el('span', '', name, l); const o = el('output', '', '', l), i = el('input', '', null, l); i.type = 'range'; i.min = a; i.max = b; i.step = st; i.value = get(); const say = () => { o.textContent = i.value + unit; }; say(); let held = false;
      i.oninput = () => { if (!held && live) { this.mark(); held = true; } set(+i.value); say(); if (live) this.later(); }; i.onchange = () => { held = false; }; i.setAttribute('aria-label', name); if (k) hilfe(l.firstChild, l, 'world', k, name); return i;
    };
    const seg = (name, list, get, set) => { const d = el('div'); el('div', 'lab', name, d); const g = el('div', 'seg', null, d); for (const [v, t] of list) { const b = btn(t, () => { this.mark(); set(v); this.panel(); this.build(); }, '', g); b.setAttribute('aria-pressed', get() === v); } };
    const key = k => { const [n, a, b, st, u] = WSL[k]; slider(n, () => s[k], v => { s[k] = v; }, a, b, st, u, true, k); };
    const change = f => { this.mark(); f(); this.panel(); this.build(); };
    if (this.tab === 0) {
      const two = el('div', 'two'); btn('Neu würfeln', () => change(() => { s.seed = Math.random() * 4294967295 >>> 0; }), 'btn', two); btn('Alles zufällig', () => this.random(), 'btn hot', two);
      { const d = el('div'); el('div', 'lab', 'Größe', d); const g = el('div', 'seg', null, d); for (const z of SIZES) btn(z.name, () => { change(() => resizeWorld(s, z.id)); this.fit(); }, '', g).setAttribute('aria-pressed', s.size === z.id); if (this.k > 1.9) el('p', 'dim', 'Braucht ein neueres iPhone und lädt ein paar Sekunden länger.', d).style.marginTop = '6px'; }
      seg('Grundriss', LAYS.map(l => [l.id, l.name]), () => s.lay, v => { s.lay = v; }); LAYS.find(l => l.id === s.lay).s.forEach(key);
      if (s.lay === 'massiv') el('p', 'dim', 'Voller Fels. Grab deine Gänge unter „Malen“ selbst.');
    } else if (this.tab === 1) {
      const two = el('div', 'two'); btn('Zufällig mischen', () => change(() => rollMats(s)), 'btn hot', two); btn('Nur Fels', () => change(() => { s.mats = {}; }), 'btn', two);
      for (const m of MATS) if (m) { const i = slider(m.name, () => s.mats[m.id] || 0, v => { if (v) s.mats[m.id] = v; else delete s.mats[m.id]; }, 0, m.max, 1, ' %'), t = i.parentNode.firstChild; t.textContent = ''; const w = el('i', 'sw', null, t); w.style.background = m.col[m.id === 7 ? 2 : 1]; t.append(m.name); el('small', '', m.info, t); hilfe(t, i.parentNode, 'world', 'm' + m.id, m.name); }
      key('vein');
    } else if (this.tab === 2) {
      btn('Zufälliger Stil', () => change(() => rollStyle(s)), 'btn hot');
      seg('Farbwelt', LEVELS.map(l => [l.id, l.name.replace('Geflutete Höhle', 'Türkis').replace('Magmaschlund', 'Magma').replace('Kristallgrotte', 'Kristall').replace('Eisspalte', 'Eis').replace('Pilzhöhle', 'Moos').replace('Alte Mine', 'Lehm')]), () => s.pal, v => { s.pal = v; }); key('hue');
      seg('Schmuck', DECORS, () => s.decor, v => { s.decor = v; }); seg('Am Boden', [['', 'Trocken'], ['wasser', 'Wasser'], ['lava', 'Lava']], () => s.liq, v => { s.liq = v; }); if (s.liq) key('lvl'); key('g'); key('bounce'); key('soft');
      el('p', 'dim', 'Schmuck siehst du erst im Testflug.');
    } else {
      const g = el('div', 'tools'); for (const t of TOOLS) { const b = btn('', () => { this.tool = t.id; this.panel(); }, '', g); b.setAttribute('aria-pressed', this.tool === t.id); const w = el('i', 'sw', null, b); w.style.background = t.col; b.append(t.name); }
      if (this.tool !== 'pad') slider('Pinsel', () => this.brush, v => { this.brush = v; this.kick(); }, 8, Math.round(75 * this.k) * 2, 2, '', false, 'brush'); else el('p', 'dim', 'Antippen setzt einen Platz, nochmal antippen entfernt ihn. Ohne eigene Plätze sucht das Spiel selbst welche.');
      const r = el('div', 'two three'); btn('Ganze Karte', () => { this.fit(); this.kick(); }, 'btn', r); btn('Gemaltes weg', () => change(() => { s.paint = []; s.pads = []; }), 'btn', r);
    }
  }
  random() { this.mark(); for (let i = 0; i < (this.k > 1.2 ? 2 : 6); i++) { rollWorld(this.s); this.build(); let a = 0; const m = this.world.mask; for (let k = 0; k < m.length; k += 37) if (!m[k]) a++; a /= m.length / 37; if (this.world.linked && a > 0.25 && a < 0.8) break; } this.panel(); }

  /* ---------- Karte: ein Finger malt, zwei Finger schieben und zoomen ---------- */
  fit() { this.z = 1; this.px = this.W / 2; this.py = this.H / 2; }
  scale() { return Math.min(this.cv.clientWidth / this.W, this.cv.clientHeight / this.H) * this.z; }
  at(x, y) { const s = this.scale(); return [(x - this.cv.clientWidth / 2) / s + this.px, (y - this.cv.clientHeight / 2) / s + this.py]; }
  bindCanvas() {
    const cv = this.cv, pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    for (const n of ['touchstart', 'touchmove']) cv.addEventListener(n, e => e.preventDefault(), { passive: false });
    cv.addEventListener('pointerdown', e => {
      e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) {} this.pts.set(e.pointerId, pos(e));
      if (this.pts.size === 1) { this.tap = pos(e); if (this.tab === 3 && this.tool !== 'pad') this.begin(...this.at(...pos(e))); }
      else if (this.pts.size === 2) { if (this.line) { if (this.line.length < 14) { this.line = null; this.build(); } else this.finish(); } this.tap = null; }
    });
    cv.addEventListener('pointermove', e => {
      if (!this.pts.has(e.pointerId)) return; const old = this.pts.get(e.pointerId), p = pos(e);
      if (this.pts.size >= 2) {
        const o = [...this.pts].filter(q => q[0] !== e.pointerId)[0][1], a = Math.hypot(old[0] - o[0], old[1] - o[1]) || 1, b = Math.hypot(p[0] - o[0], p[1] - o[1]) || 1, m0 = [(old[0] + o[0]) / 2, (old[1] + o[1]) / 2], m1 = [(p[0] + o[0]) / 2, (p[1] + o[1]) / 2], w = this.at(...m0);
        this.z = clamp(this.z * b / a, 1, 7); const s = this.scale(); this.px = w[0] - (m1[0] - cv.clientWidth / 2) / s; this.py = w[1] - (m1[1] - cv.clientHeight / 2) / s;
      } else if (this.line) this.extend(...this.at(...p));
      else if (this.tab !== 3 || this.tool === 'pad') { const s = this.scale(); this.px -= (p[0] - old[0]) / s; this.py -= (p[1] - old[1]) / s; if (this.tap && Math.hypot(p[0] - this.tap[0], p[1] - this.tap[1]) > 9) this.tap = null; }
      this.pts.set(e.pointerId, p); this.px = clamp(this.px, 0, this.W); this.py = clamp(this.py, 0, this.H); this.kick();
    });
    for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (!this.pts.delete(e.pointerId)) return; if (this.line) this.finish(); else if (n === 'pointerup' && this.tab === 3 && this.tool === 'pad' && this.tap) this.togglePad(...this.at(...this.tap)); this.tap = null; this.kick(); });
  }
  begin(x, y) {
    if (!this.world) return; if (this.used() > MAXPTS - 40) { this.state('Farbspeicher voll. Nimm Striche zurück oder nutze größere Pinsel.'); return; }
    if (x < -20 || y < -20 || x > this.W + 20 || y > this.H + 20) return; if (this.bt) clearTimeout(this.bt); this.bt = 0; this.mark(); this.line = [this.tool, this.brush, Math.round(clamp(x, 0, this.W)), Math.round(clamp(y, 0, this.H))]; this.apply(2);
  }
  extend(x, y) {
    const l = this.line, n = l.length; x = Math.round(clamp(x, 0, this.W)); y = Math.round(clamp(y, 0, this.H)); this.cur = [x, y];
    if (Math.hypot(x - l[n - 2], y - l[n - 1]) < Math.max(5, this.brush * 0.28) || this.used() + n > MAXPTS) return; l.push(x, y); this.apply(n - 2);
  }
  finish() { this.s.paint.push(this.line); this.line = null; this.cur = null; this.later(700); }
  apply(i) {
    const w = this.world, [x0, y0, x1, y1] = w.stroke(this.line, i), M = w.mask; if (x1 <= x0) return;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * this.W + x; if (M[k] !== 2) M[k] = w.F[k] > 0 ? w.mat[k] || 1 : 0; }
    const u = 800 / this.W, v = 550 / this.H, a = Math.max(0, x0 * u - 2 | 0), b = Math.max(0, y0 * v - 2 | 0), c = Math.min(800, x1 * u + 4 | 0), d = Math.min(550, y1 * v + 8 | 0); drawWorld(w, this.im, a, b, c, d); this.bc.putImageData(this.im, 0, 0, a, b, c - a, d - b);
  }
  togglePad(x, y) {
    if (x < 0 || y < 0 || x > this.W || y > this.H) return; const p = this.s.pads; this.mark();
    for (let i = 0; i < p.length; i += 2) if (Math.abs(p[i] - x) < 55 && Math.abs(p[i + 1] - y) < 50) { p.splice(i, 2); this.build(); return; }
    if (p.length >= 16) { this.state('Mehr als acht Landeplätze gehen nicht.'); return; }
    x = Math.round(clamp(x, 80, this.W - 80)); y = Math.round(clamp(y, 70, this.H - 40)); let q = y; while (q < y + 130 && q < this.H - 40 && !this.world.solid(x, q)) q++; if (q < y + 130) y = Math.max(70, q - 4); /* auf den Boden darunter */
    p.push(x, y); this.build();
  }

  kick() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; if (this.open_) this.draw(); }); }
  draw() {
    const cv = this.cv, c = this.c, d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    c.setTransform(d, 0, 0, d, 0, 0); c.fillStyle = '#120b14'; c.fillRect(0, 0, w, h); const s = this.scale(); c.translate(w / 2, h / 2); c.scale(s, s); c.translate(-this.px, -this.py);
    c.imageSmoothingEnabled = this.z < 3; c.drawImage(this.buf, 0, 0, this.W, this.H); const own = this.s.pads.length;
    if (this.world) for (const [i, p] of this.world.pads.entries()) { c.fillStyle = i * 2 < own ? '#7be38c' : '#b7c0cd'; c.fillRect(p.x - p.w * Math.max(1, this.k * 0.8), p.y - 3, p.w * 2 * Math.max(1, this.k * 0.8), 11 * Math.max(1, this.k * 0.8)); }
    if (this.line || (this.tab === 3 && this.tool !== 'pad')) { const q = this.line ? this.cur || [this.line[2], this.line[3]] : [this.px, this.py]; c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.6 / s; c.setLineDash(this.line ? [] : [6 / s, 6 / s]); c.beginPath(); c.arc(q[0], q[1], this.brush, 0, 7); c.stroke(); c.setLineDash([]); }
  }
}
