'use strict';
/* Waffen-Editor mit Schießstand: echte Geschossphysik gegen eine Zielscheibe */

/* kleine Felswelt für den Schießstand, spricht dieselbe Sprache wie World */
class RangeWorld {
  constructor(w, h) { this.w = w; this.h = h; this.liquidY = 1e9; this.tnt = []; this.pads = []; this.lv = { g: 1, soft: 1, bounce: 0.4, rock: ['#2b2350', '#4c3d86', '#8a76c9'] }; this.m = new Uint8Array(w * h); this.cv = document.createElement('canvas'); this.cv.width = w; this.cv.height = h; this.reset(); }
  reset() {
    const { w, h, m } = this; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const f = h - 24 + Math.sin(x * 0.05) * 5 + Math.sin(x * 0.13) * 2, r = w - 26 + Math.sin(y * 0.07) * 5, t = 11 + Math.sin(x * 0.06 + 2) * 4, p = Math.hypot((x - w * 0.53) / 1.5, y - 22) - 24; m[y * w + x] = y > f || x > r || y < t || p < 0 ? 1 : 0; }
    this.paint(0, 0, w, h);
  }
  paint(x0, y0, x1, y1) {
    x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(this.w, Math.ceil(x1)); y1 = Math.min(this.h, Math.ceil(y1)); if (x1 <= x0 || y1 <= y0) return; const c = this.cv.getContext('2d'), im = c.createImageData(x1 - x0, y1 - y0), D = im.data, w = this.w;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const o = ((y - y0) * (x1 - x0) + x - x0) * 4; if (!this.m[y * w + x]) continue; const e = !this.solid(x, y - 3) || !this.solid(x - 3, y), n = ((x * 7 + y * 13) % 17) * 0.6; D[o] = (e ? 150 : 70) + n; D[o + 1] = (e ? 132 : 56) + n; D[o + 2] = (e ? 214 : 120) + n; D[o + 3] = 255; }
    c.putImageData(im, x0, y0);
  }
  solid(x, y) { x |= 0; y |= 0; return x < 0 || y < 0 || x >= this.w || y >= this.h ? 1 : this.m[y * this.w + x]; }
  los(x, y, X, Y) { const n = Math.ceil(Math.hypot(X - x, Y - y) / 5); for (let i = 1; i < n; i++) if (this.solid(x + (X - x) * i / n, y + (Y - y) * i / n)) return false; return true; }
  edit(x, y, r, v) { let n = 0; for (let q = Math.max(0, Math.ceil(y - r)); q <= Math.min(this.h - 1, y + r); q++) for (let p = Math.max(0, Math.ceil(x - r)); p <= Math.min(this.w - 1, x + r); p++) if (this.m[q * this.w + p] !== v && (p - x) ** 2 + (q - y) ** 2 <= r * r) { this.m[q * this.w + p] = v; n++; } if (n) this.paint(x - r - 4, y - r - 4, x + r + 5, y + r + 5); return n; }
  carve(x, y, r) { return this.edit(x, y, r, 0); }
  fill(x, y, r) { return this.edit(x, y, r, 1); }
}

class GunRange {
  constructor(cv, ship) {
    this.cv = cv; this.c = cv.getContext('2d'); this.ship = ship; this.acc = 0; this.loud = 0; this.aim = null;
    const v = this.v = Object.create(View.prototype); Object.assign(v, { c: this.c, parts: [], arcs: [], feed: [], shake: 0, hurtT: 0, msg: null, t: 0, cx: 0, cy: 0 });
    const at = e => { const r = cv.getBoundingClientRect(), s = r.width / this.W; this.aim = [(e.clientX - r.left) / s, (e.clientY - r.top) / s]; this.loud = 3; };
    cv.addEventListener('pointerdown', e => { e.preventDefault(); Sound.init(); this.dn = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch (_) {} at(e); }); cv.addEventListener('pointermove', e => { if (e.pointerId === this.dn) at(e); }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { this.dn = null; });
    for (const n of ['touchstart', 'touchmove']) cv.addEventListener(n, e => e.preventDefault(), { passive: false });
  }
  load(g, fair) {
    const cw = this.cv.clientWidth || 350, ch = this.cv.clientHeight || 220; this.W = Math.max(400, Math.round(cw * 0.95)); this.H = Math.round(this.W * ch / cw); if (this.H < 170) { this.H = 170; this.W = Math.round(170 * cw / ch); }
    if (!this.world || this.world.w !== this.W || this.world.h !== this.H) this.world = new RangeWorld(this.W, this.H); else this.world.reset();
    const G = this.G = Object.create(Game.prototype); Object.assign(G, { cfg: { mode: 'test', goal: 1e9, players: [] }, me: 1, host: true, world: this.world, lv: this.world.lv, t: 0, wait: 0, over: null, ships: [], shots: [], crates: [], uid: 1, fx: [], out: [], carves: [], fuse: [], blame: 0, kinds: {}, guns: {}, linked: false, diff: DIFFS[0] });
    addGun(G, 'x', g, fair); G.addShip({ id: 1, team: 1, name: '', ship: this.ship(), main: 'x', sp: ['x', 'x'], human: 1, col: 0 }); G.addShip({ id: 2, team: 2, name: '', ship: 'brocken', main: 'mg', sp: ['mine', 'mine'], human: 0, col: 1 });
    const [a, b] = G.ships; this.a = a; this.b = b; Object.assign(a, { x: 46, y: this.H * 0.56, a: 0, alive: true, dd: 0 }); Object.assign(b, { x: this.W * 0.76, y: this.H * 0.56, a: Math.PI, alive: true }); this.hx = b.x; this.hy = b.y; this.log = []; this.main = g.slot === 'main'; this.sum = 0; this.v.parts.length = this.v.arcs.length = 0; this.v.cx = this.W / 2; this.v.cy = this.H / 2;
    this.mine = !!g.stick; this.dir = 1; this.lead = this.solve(G.guns.x, G.kinds.x);
    const real = G.hurt; G.hurt = (s, d, by, src, x, y) => { if (s === b && d > 0) { const v = b.hp; real.call(G, s, d, by, src, x, y); this.log.push([G.t, v - b.hp]); b.hp = b.max; b.alive = true; } };
  }
  /* Zielwinkel für fallende oder steigende Geschosse: Bahnen durchprobieren, die nächste nehmen */
  solve(d, k) {
    const a = this.a, b = this.b; if (k.stick) return 0.35; if (!k.g || k.home || Math.abs(k.g) < 0.05) return null; let best = null, bd = 1e9;
    for (let i = -60; i <= 60; i++) {
      const w = i * 0.02; let x = a.x + Math.cos(w) * 18, y = a.y + Math.sin(w) * 18, vx = Math.cos(w) * d.spd, vy = Math.sin(w) * d.spd, m = 1e9;
      for (let t = 0; t < Math.min(k.life, 4) && m > 3; t += DT) {
        vy += GRAV * k.g * 1.5 * DT; if (k.acc) { const v = Math.hypot(vx, vy) || 1, u = Math.min(k.vmax, v + k.acc * DT) / v; vx *= u; vy *= u; } if (k.drag) { vx *= 1 - k.drag * DT; vy *= 1 - k.drag * DT; }
        x += vx * DT; y += vy * DT; if (this.world.solid(x, y) && !k.dig) break; m = Math.min(m, Math.hypot(x - this.hx, y - this.hy));
      }
      if (m + Math.abs(i) * 0.05 < bd) { bd = m + Math.abs(i) * 0.05; best = w; }
    }
    return best;
  }
  step() {
    const G = this.G, { a, b } = this; G.t += DT; const T = this.aim || [b.x, b.y], q = !this.aim && this.lead != null ? this.lead : Math.atan2(T[1] - a.y, T[0] - a.x);
    if (this.mine) { this.gx = (this.gx || 0) + this.dir * 55 * DT; if (this.gx > 40 || this.gx < -this.W * 0.45) this.dir *= -1; } else this.gx = 0; /* bei Minen fliegt das Ziel tief hin und her */ a.a += clamp(angDiff(q, a.a), -5 * DT, 5 * DT); a.inv = b.inv = 0; a.hp = a.max;
    for (const w of a.w) w.held = false; if (Math.abs(angDiff(q, a.a)) < 0.06) G.fire(a, this.main ? 1 : 2); else G.fire(a, 0);
    for (const [s, x, y] of [[a, 46, this.H * 0.56], [b, this.hx + this.gx, this.mine ? this.H - 62 : this.hy]]) { s.stun = Math.max(0, s.stun - DT); s.vx += (x - s.x) * 30 * DT; s.vy += (y - s.y) * 30 * DT; s.vx *= 0.93; s.vy *= 0.93; s.x += s.vx * DT; s.y += s.vy * DT; }
    G.stepShots(); if (G.t % 9 < DT) this.world.reset(); this.log = this.log.filter(l => l[0] > G.t - 8);
  }
  dps() { return this.log.reduce((s, l) => s + l[1], 0) / clamp(this.G.t, 1, 8); }
  tick(dt) {
    const cv = this.cv, c = this.c, w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!w || !h || !this.G) return;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    this.acc = Math.min(this.acc + dt, 0.1); while (this.acc >= DT) { this.step(); this.acc -= DT; }
    this.loud = Math.max(0, this.loud - dt); const snd = Sound.on, v = this.v, G = this.G; Sound.on = snd && this.loud > 0; v.t += dt; for (const e of G.fx) v.event(e, G); G.fx.length = 0; Sound.on = snd; v.stepParts(dt);
    const s = cv.width / this.W; c.setTransform(s, 0, 0, s, (Math.random() - 0.5) * v.shake * s * 0.5, (Math.random() - 0.5) * v.shake * s * 0.5); const g = c.createLinearGradient(0, 0, 0, this.H); g.addColorStop(0, '#120b18'); g.addColorStop(1, '#2d1a35'); c.fillStyle = g; c.fillRect(-9, -9, this.W + 18, this.H + 18); c.drawImage(this.world.cv, 0, 0);
    const all = () => true; for (const p of G.shots) { c.save(); if (p.k.own) drawOwn(v, c, G, p, v.t, dt); else { c.translate(p.x, p.y); drawShot(c, p.k.as || p.kind, p, v.t, '#ff5a5a'); } c.restore(); } drawMass(v, c, G, v.t, 0, 0, this.W, this.H);
    for (const q of [this.a, this.b]) { c.save(); c.translate(q.x, q.y); c.rotate(q.a); c.drawImage(shipSprite(q.ship, COLORS[q.col]), -20, -20, 40, 40); c.restore(); if (q.stun > 0) { c.globalCompositeOperation = 'lighter'; dot(c, '#9fe0ff', q.x + (Math.random() - 0.5) * 20, q.y + (Math.random() - 0.5) * 20, 9); c.globalCompositeOperation = 'source-over'; } }
    /* Ladekreis um das Schiff, sobald die Waffe spürbar Pause macht */
    const sp = this.a.w[0], m = this.a.m, load = this.main ? (m.cd >= 0.25 ? clamp(this.a.cd / m.cd, 0, 1) : 0) : sp.n <= 0 ? clamp(sp.rl / sp.d.rl, 0, 1) : 0;
    if (load > 0) { c.lineWidth = 3; c.strokeStyle = 'rgba(246,235,220,.16)'; c.beginPath(); c.arc(this.a.x, this.a.y, 25, 0, 7); c.stroke(); c.strokeStyle = '#ffd166'; c.beginPath(); c.arc(this.a.x, this.a.y, 25, -1.57, -1.57 + 6.283 * (1 - load)); c.stroke(); const left = this.main ? this.a.cd : sp.rl; if ((this.main ? m.cd : sp.d.rl) > 1.5) { c.font = '700 11px Saira, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ffd166'; c.fillText(left.toFixed(1).replace('.', ',') + ' s', this.a.x, this.a.y + 40); } }
    v.particles(c, all); c.globalCompositeOperation = 'lighter';
    for (const a of v.arcs) { c.globalAlpha = clamp(a.l / 0.2, 0, 1); for (let q = 0; q < 2; q++) { c.strokeStyle = q ? '#ffffff' : a.c || '#58b8ff'; c.lineWidth = q ? 1.2 : 4; const [x, y, X, Y] = a.p; c.beginPath(); c.moveTo(x, y); for (let j = 1; j < 6; j++) c.lineTo(x + (X - x) * j / 6 + (Math.random() - 0.5) * 9, y + (Y - y) * j / 6 + (Math.random() - 0.5) * 9); c.lineTo(X, Y); c.stroke(); } } c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
}

class GunEditor {
  constructor(on) {
    this.on = on; const $ = this.$ = id => document.getElementById(id); this.tab = 0; this.hist = []; this.open_ = false; this.range = new GunRange($('g-cv'), on.ship);
    [...$('g-tabs').children].forEach((b, i) => b.onclick = () => { on.click(); this.setTab(i); });
    $('g-back').onclick = () => { this.open_ = false; on.close(this.s); }; $('g-test').onclick = () => { this.open_ = false; on.test(this.s); };
    $('g-undo').onclick = () => { on.click(); let j = this.hist.pop(); while (j && j === JSON.stringify(this.s)) j = this.hist.pop(); if (j) { this.s = JSON.parse(j); this.$('g-name').value = this.s.name; this.panel(); this.changed(); } };
    $('g-name').oninput = () => { this.named = true; this.s.name = $('g-name').value.replace(/[<>]/g, '').trim().slice(0, 16) || 'Waffe'; };
  }
  open(g, named = true) { this.named = named; this.s = JSON.parse(JSON.stringify(g)); this.hist = []; this.open_ = true; this.$('g-name').value = this.s.name; this.setTab(0); this.changed(); }
  resume() { this.open_ = true; this.panel(); this.changed(); }
  mark() { const j = JSON.stringify(this.s); if (this.hist[this.hist.length - 1] !== j) this.hist.push(j); if (this.hist.length > 60) this.hist.shift(); }
  changed(loud) {
    const f = this.f = fixGun(this.s), p = this.pw = gunPower(f), fair = this.on.fair(); this.q = fair ? fairShare(f) : 1; this.range.load(f, fair); if (loud) this.range.loud = 2.5;
    this.$('g-bar').style.setProperty('--v', Math.min(100, p / 2) + '%'); this.$('g-bar').classList.toggle('w', p > 100); this.say(); for (const f of this.outs || []) f();
  }
  say() {
    const p = this.pw, d = Math.round(this.range.G ? this.range.dps() : 0), t = 'Stärke ' + p + (p <= 102 ? p < 70 ? ': noch Luft nach oben' : ' von 100' : this.q < 1 ? ': im Ausgleich zählen ' + Math.max(1, Math.round(this.q * 100)) + ' % vom Schaden' : ': ohne Ausgleich voller Schaden') + ' · Schaden ' + d + '/s';
    if (this.$('g-state').textContent !== t) this.$('g-state').textContent = t;
  }
  tick(dt) { if (!this.open_) return; this.range.tick(dt); this.n = (this.n || 0) + dt; if (this.n > 0.5) { this.n = 0; this.say(); } }
  setTab(n) { this.tab = n; [...this.$('g-tabs').children].forEach((b, i) => b.setAttribute('aria-selected', i === n)); this.panel(); this.$('g-panel').scrollTop = 0; }

  panel() {
    const P = this.$('g-panel'), s = this.s, top = P.scrollTop; P.textContent = ''; this.outs = [];
    const el = (tag, cls, txt, par = P) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; par.append(e); return e; };
    const btn = (txt, fn, cls = 'btn', par) => { const b = el('button', cls, txt, par); b.onclick = () => { this.on.click(); fn(); }; return b; };
    const change = f => { this.mark(); f(); fitPm(s); this.panel(); this.changed(true); };
    const key = (k, lab, top) => {
      const [N, a, B, st, u] = GSL[k], n = typeof lab === 'string' ? lab : N, b = typeof lab === 'string' && top || B, l = el('label', 'sl'); el('span', '', n, l); const o = el('output', '', '', l), i = el('input', '', null, l); i.type = 'range'; i.min = a; i.max = b; if (k === 'iv') i.min = Math.max(a, Math.ceil(s.n * 1.25) / 100); i.step = st; i.value = s[k]; let held = false, w = 0;
      const say = () => { const v = +i.value; o.textContent = (['bounce', 'home', 'wave', 'drag', 'dig', 'sd', 'sr', 'ex', 'push', 'burst', 'kick', 'acc'].includes(k) && !v ? 'aus' : (k === 'iv' || k === 'pt' ? v.toFixed(2) : String(v)).replace('.', ',') + u) + ((k === 'dmg' || k === 'sd' || k === 'pd') && v && this.q < 1 ? ' → ' + String(Math.round(v * this.q * 10) / 10).replace('.', ',') : ''); }; i.setAttribute('aria-label', n); const tip = hilfe(l.firstChild, l, 'gun', k, n, s, () => this.q); say(); this.outs.push(() => { if (!held && +i.value !== s[k]) i.value = s[k]; say(); tip(); }); let pm0 = 0;
      i.oninput = () => { if (!held) { this.mark(); held = true; pm0 = s.pm; } s[k] = +i.value; if (k === 'pm') s.pmh = 1; else if (!s.pmh) { s.pm = pm0; fitPm(s); } /* wächst mit, solange der Regler nicht selbst gestellt wurde */ say(); tip(); if (!w) w = setTimeout(() => { w = 0; this.changed(k === 'pitch'); }, 90); }; i.onchange = () => { held = false; if (k === 'n') this.panel(); };
    };
    const lab = (name, k, d) => { const h = el('div', 'lab', name, d); if (HILFE.gun[k]) hilfe(h, h, 'gun', k, name, s); };
    const seg = (name, list, k) => { const d = el('div'); lab(name, k, d); const g = el('div', 'seg', null, d); for (const [v, t] of list) btn(t, () => change(() => { s[k] = v; }), '', g).setAttribute('aria-pressed', s[k] === v); };
    const color = (name, k) => {
      const d = el('div'); el('div', 'lab', name, d); const g = el('div', 'pal', null, d); for (const c of [...PALETTE, '#ffffff']) { const b = btn('', () => change(() => { s[k] = c; }), '', g); b.style.background = c; b.setAttribute('aria-label', c); b.setAttribute('aria-pressed', s[k] === c); }
      const i = el('input', '', null, g); i.type = 'color'; i.value = s[k]; i.setAttribute('aria-label', name + ' frei wählen'); let held = false; i.oninput = () => { if (!held) { this.mark(); held = true; } s[k] = i.value; this.changed(); }; i.onchange = () => { held = false; this.panel(); };
    };
    if (this.tab === 0) {
      const two = el('div', 'two'); btn('Alles zufällig', () => change(() => { const n = s.name; rollGun(s, s.slot); if (this.named) s.name = n; this.$('g-name').value = s.name; }), 'btn hot', two); btn('Auf Stärke 100', () => change(() => { Object.assign(s, fixGun(s)); level100(s); }), 'btn', two);
      seg('Platz', [['main', 'Hauptwaffe'], ['spec', 'Spezialwaffe']], 'slot');
      const d = el('div'); el('div', 'lab', 'Vorlage laden', d); const g = el('div', 'seg', null, d); PRESETS.forEach((p, i) => { if (p[1].slot === s.slot) btn(p[0], () => change(() => { const { id, name } = s; Object.assign(s, preset(i), { id, name }); }), '', g); });
      ['iv', ...(s.slot === 'spec' ? ['ammo', 'rl'] : []), 'n'].forEach(k => key(k)); if (s.n > 1) seg('Anordnung', PATS, 'pat'); if (!(s.n > 1 && s.pat === 'neben') && !(s.n < 2 && s.pat === 'facher')) key('spread'); key('spd'); key('kick');
    } else if (this.tab === 1) {
      seg('Verhalten', [[0, 'Fliegt'], [1, 'Klebt und lauert (Mine)']], 'stick'); if (s.stick) { key('prox'); const all = s.slot === 'main' ? 0 : s.n * s.ammo; el('p', 'dim', all > MINES ? `Es bleiben höchstens ${MINES} Minen liegen, das sind die letzten ${Math.floor(MINES / s.n)} Schuss. Danach weicht die älteste.` : 'Jede Mine bleibt 30 Sekunden liegen, höchstens ' + shotCap(s) + ' gleichzeitig.'); } for (const k of ['g', ...(s.stick ? [] : ['life']), 'acc', ...(s.stick ? [] : ['bounce']), 'home', 'wave', 'drag', ...(s.stick ? [] : ['dig'])]) key(k);
    } else if (this.tab === 2) {
      const m = el('div'); lab('Zu starke Waffen', 'fair', m); const mg = el('div', 'seg', null, m); for (const [v, t] of [[1, 'Ausgeglichen'], [0, 'Ohne Grenzen']]) btn(t, () => { this.on.setFair(v); this.changed(true); this.panel(); }, '', mg).setAttribute('aria-pressed', this.on.fair() === v);
      if (!s.stick) key('dmg'); ['sd', 'sr', 'ex', 'push'].forEach(k => key(k)); if (this.q < 1) el('p', 'dim', 'Nach dem Pfeil steht der Schaden, der im Ausgleich gilt.'); key('burst'); seg('Effekt beim Treffer', EFFS, 'eff'); }
    else if (this.tab === 3) {
      const d = el('div'); el('div', 'lab', 'Das bleibt nach dem Treffer zurück', d); const g = el('div', 'seg', null, d); for (const id in PETS) btn(PETS[id].name, () => change(() => setPet(s, id)), '', g).setAttribute('aria-pressed', s.pet === id);
      const P = PETS[s.pet]; el('p', 'dim', P.info || 'Such dir etwas aus: Es lebt nach dem Einschlag weiter, läuft, fließt, wächst oder schießt.');
      if (s.pet) { for (const k of P.keys) key(k, (P.lab || {})[k] || GSL[k][0], k === 'pn' ? P.lim[0] : k === 'pm' ? P.lim[1] : 0);
        if (P.keys.includes('pm')) { const p = el('p', 'dim'), say = () => { const f = fixGun(s), n = pmNeed(f); p.hidden = n <= f.pm; const when = f.slot === 'main' ? '2 Sekunden Dauerfeuer' : 'Ein volles Magazin'; p.textContent = P.mul > 1 ? `${when} ${f.slot === 'main' ? 'bringen' : 'bringt'} mehr, als hier erlaubt ist. Neues verdrängt dann das älteste. Ab ${n} passt alles.` : `${when} ${f.slot === 'main' ? 'bringen' : 'bringt'} ${n}, ` + (f.pm < 2 ? 'es bleibt aber nur das neueste.' : `es bleiben aber nur die neuesten ${f.pm}.`) + ' Jeder weitere Treffer ersetzt das älteste.'; }; say(); this.outs.push(say); }
        el('p', 'dim', 'Die Farben kommen aus dem Reiter „Aussehen“.' + (P.keys.includes('ph') ? ' Gegner können es abschießen.' : '')); }
    } else {
      btn('Zufälliges Aussehen', () => change(() => rollLook(s)), 'btn hot'); seg('Form', FORMS, 'form'); color('Farbe', 'c1'); color('Leuchtfarbe', 'c2'); key('size'); key('glow'); seg('Spur', TRAILS, 'trail'); seg('Einschlag', IMPS, 'look'); key('imp'); seg('Klang', SNDS, 'snd'); key('pitch');
    }
    P.scrollTop = top;
  }
}
