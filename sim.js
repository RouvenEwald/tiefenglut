'use strict';
/* Spielregeln und Physik.
   Der Gastgeber rechnet alles. Der Gast steuert nur sein eigenes Schiff selbst
   (damit es sich ohne Verzögerung anfühlt) und bekommt den Rest als Ereignisse. */

const DT = 1 / 60, GRAV = 62;
const angDiff = (a, b) => { let d = (a - b) % 6.283185; return d > Math.PI ? d - 6.283185 : d < -Math.PI ? d + 6.283185 : d; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (v, f = 10) => Math.round(v * f) / f;

/* So viele fliegende Geschosse und Wesen darf ein Spieler höchstens gleichzeitig haben */
/* Felder, die erst später gefüllt werden. Von Anfang an angelegt rechnet der Browser bei vielen Objekten deutlich schneller */
const LATER = { bt: undefined, bury: undefined, dead: undefined, dg: undefined, dir: undefined, end: undefined, g: undefined, gx: undefined, gy: undefined, hang: undefined, hit: undefined, hold: undefined, hold2: undefined, look: undefined, lx: undefined, ly: undefined, near: undefined, nest: undefined, nx: undefined, ny: undefined, off: undefined, old: undefined, ox: undefined, oy: undefined, p: undefined, pn: undefined, rest: undefined, rho: undefined, sent: undefined, slide: undefined, sq: undefined, st: undefined, still: undefined, tg: undefined, tr: undefined, turn: undefined, ux: undefined, uy: undefined, wv: undefined, born: undefined, far: undefined };
const LIVE = 360, LIVEPETS = 320;

class Game {
  /* cfg: {level, seed, mode:'duell'|'wellen', goal, bots, diff, players:[{id,name,ship,main,sp:[a,b]}]} */
  constructor(cfg, me, host) {
    this.cfg = cfg; this.me = me; this.host = host;
    this.diff = DIFFS[cfg.diff];
    this.world = new World(cfg.own || cfg.level, cfg.seed, cfg.size); this.lv = this.world.lv; this.fuse = []; this.blame = 0; this.kinds = {}; this.guns = {};
    cfg.players.forEach((p, i) => (p.guns || []).forEach(g => addGun(this, i + 1 + '.' + g.id, g, cfg.fair !== 0)));
    const key = (p, i, id) => (p.guns || []).some(g => g.id === id) ? i + 1 + '.' + id : id;
    this.t = 0; this.wait = 3.2; this.over = null;
    this.ships = []; this.shots = []; this.crates = [];
    this.uid = 1; this.nextCrate = 7;
    this.linked = cfg.players.length > 1;
    this.out = []; this.outBase = 0;      /* Ereignisse für den Gast */
    this.fx = [];                          /* Ereignisse für Bild und Ton */
    this.carves = [];                      /* alle Krater, falls der Gast neu verbindet */
    this.wave = 0; this.waveT = 0; this.lives = cfg.mode === 'wellen' ? 4 + cfg.players.length * 2 : 0;
    this.input = { aim: null, turn: 0, th: false, f: 0 };
    this.pending = new Set();
    if (host) {
      cfg.players.forEach((p, i) => this.addShip({ id: i + 1, team: cfg.mode === 'wellen' ? 1 : i + 1, name: p.name, ship: p.ship, main: key(p, i, p.main), sp: p.sp.map(id => key(p, i, id)), human: 1, col: i }));
      if (cfg.mode === 'duell') for (let i = 0; i < cfg.bots; i++) this.addBot(10 + i, 20 + i, 1, 1);
      this.ships.forEach(s => this.spawn(s, true));
    }
  }

  ship(id) { return this.ships.find(s => s.id === id); }
  get my() { return this.ship(this.me); }

  /* ---------- Ereignisse: beim Gastgeber erzeugt, auf beiden Geräten angewandt ---------- */
  emit(e) {
    this.apply(e);
    /* Getroffener Sprengstoff zündet kurz darauf, so läuft die Kette durch die Ader */
    const T = this.world.tnt; while (T.length) { const [x, y] = T.pop(); if (this.fuse.length < 40) this.fuse.push({ x, y, t: 0.05 + Math.random() * 0.06, o: this.blame }); }
    if (!this.linked) return;
    this.out.push(e);
    if ((e[0] === 'X' && e[3] > 0 || e[0] === 'C' || e[0] === 'D') && this.cut) /* nur was den Fels wirklich verändert hat */ this.carves.push(e[0] === 'X' ? ['C', e[1], e[2], e[3]] : e);
    if (this.carves.length > (this.carveMax || 5000)) { this.squeeze(); this.carveMax = Math.max(5000, this.carves.length * 1.5); }
  }

  /* Liste der Fels-Änderungen kürzen: Von hinten gelesen zählt nur, was nicht später ganz überdeckt wurde */
  squeeze() {
    if (this.world.mat) return; /* verschieden harte Stoffe: Krater sind dort nicht rund */
    const Z = 6, w = Math.ceil(this.world.W / Z) + 1, done = new Uint8Array(w * (Math.ceil(this.world.H / Z) + 1)), keep = [];
    for (let i = this.carves.length - 1; i >= 0; i--) {
      const e = this.carves[i], [, x, y, r] = e, a = Math.max(0, (x - r) / Z | 0), b = Math.min(w - 1, (x + r) / Z | 0), c = Math.max(0, (y - r) / Z | 0), d = Math.min(done.length / w - 1, (y + r) / Z | 0); let need = false;
      for (let q = c; q <= d; q++) for (let p = a; p <= b; p++) {
        if (done[q * w + p]) continue; const X = Math.max(p * Z - x, x - p * Z - Z + 1, 0), Y = Math.max(q * Z - y, y - q * Z - Z + 1, 0); if (X * X + Y * Y > r * r) continue;
        need = true; const f = Math.max(Math.abs(p * Z - x), Math.abs(p * Z + Z - 1 - x)), g = Math.max(Math.abs(q * Z - y), Math.abs(q * Z + Z - 1 - y)); if (f * f + g * g <= r * r) done[q * w + p] = 1;
      }
      if (need) keep.push(e);
    }
    this.carves = keep.reverse();
  }

  apply(e) {
    switch (e[0]) {
      case 'N': { /* neues Schiff */
        const d = e[1], t = byId(SHIPS, d.ship);
        if (this.ship(d.id)) break;
        const gun = (l, i) => this.guns[i] || byId(l, i);
        this.ships.push({ ...d, t, m: gun(MAINS, d.main), w: d.sp.map(i => ({ d: gun(SPECIALS, i), n: gun(SPECIALS, i).ammo, rl: 0, cd: 0 })),
          x: 0, y: 0, vx: 0, vy: 0, a: -1.57, ex: 0, ey: 0, r: t.r * (d.scale || 1), hp: d.max, alive: false, life: 0, cd: 0, kills: 0, deaths: 0,
          inv: 0, shield: 0, dd: 0, stun: 0, wait: 0, th: false, rv: false, f: 0, last: 0, lastT: -99, crash: 0, crashSeen: 0, reveal: 0, heal: false, remote: this.host && d.human && d.id !== this.me });
        break;
      }
      case 'n': this.ships = this.ships.filter(s => s.id !== e[1]); break;
      case 'P': { /* Einstieg */
        const s = this.ship(e[1]); if (!s) break;
        Object.assign(s, { x: e[2], y: e[3], vx: 0, vy: 0, a: -1.57, ex: 0, ey: 0, alive: true, life: e[4], hp: s.max, inv: 2.2, stun: 0, shield: 0, dd: 0, cd: 0 });
        for (const w of s.w) { w.n = w.d.ammo; w.rl = 0; w.cd = 0; }
        break;
      }
      case 'S': { /* Schuss */
        const k = this.kinds[e[2]] || SHOTS[e[2]]; if (!k) break;
        this.shots.push({ id: e[1], k, kind: e[2], o: e[3], team: e[4], x: e[5], y: e[6], vx: e[7], vy: e[8], a: Math.atan2(e[8], e[7]), t: e[10] || 0, life: e[9] || k.life, stuck: false, hp: k.hp || 0, cd: 0, ph: e[1] * 1.7, ...LATER });
        this.count(this.shots[this.shots.length - 1], 1); break;
      }
      case 'M': { /* Ein ganzer Klecks auf einmal, einzeln gemeldet würde das andere Gerät nicht hinterherkommen */
        const p = e[5]; for (let i = 0, id = e[1]; i + 4 < p.length; i += 5) this.apply(['S', id++, e[2], e[3], e[4], p[i] / 10, p[i + 1] / 10, p[i + 2], p[i + 3], p[i + 4] / 10]); break;
      }
      case 'X': { /* Explosion: x, y, Krater, Stil, Schuss */
        if (e[3] > 0) this.cut = this.world.carve(e[1], e[2], e[3]);
        this.drop(e[5]); break;
      }
      case 'R': this.drop(e[1]); break;
      case 'V': for (const id of e[1]) { const h = this.shots[this.seek(id)]; if (h) h.life = Math.min(h.life, h.t + 1.2); } break; /* vergeht sanft */
      case 'C': this.cut = this.world.carve(e[1], e[2], e[3]); break;
      case 'D': this.cut = this.world.fill(e[1], e[2], e[3]); break;
      case 'I': { const s = this.ship(e[1]); if (s && (this.host ? !s.remote : s.id === this.me)) { s.vx += e[2]; s.vy += e[3]; } break; }
      case 'Z': { const s = this.ship(e[1]); if (s) s.stun = e[2]; break; }
      case 'J': { const s = this.ship(e[1]); if (s) { s.goo = e[2]; s.gooC = e[3]; } break; } /* Schleim bremst */
      case 'K': { const s = this.ship(e[1]); if (s) { s.alive = false; s.wait = e[4]; s.th = s.rv = false; } break; }
      case 'G': this.crates.push({ id: e[1], ty: e[2], x: e[3], y: e[4], t: 0 }); break;
      case 'g': this.crates = this.crates.filter(c => c.id !== e[1]); break;
      case 'W': this.wave = e[1]; break;
      case 'E': this.over = { team: e[1], t: this.t }; break;
    }
    this.fx.push(e);
  }

  /* Platz in der Liste. Die Nummern steigen, also durch Halbieren suchen */
  seek(id) { const L = this.shots; let a = 0, b = L.length - 1; while (a <= b) { const m = a + b >> 1, v = L[m].id; if (v === id) return m; if (v < id) a = m + 1; else b = m - 1; } return L.findIndex(s => s.id === id); }
  drop(id) { if (!id) return; const i = this.seek(id); if (i >= 0) { const h = this.shots[i]; h.dead = true; this.shots.splice(i, 1); this.count(h, -1); } }

  /* ---------- Buchführung, damit auch übertriebene Waffen spielbar bleiben ----------
     num = je Art und Besitzer, live = fliegende Geschosse je Besitzer, pets = Wesen je Besitzer.
     grid = alles Abschießbare in Kacheln von 64, kin = Schwarm und Schleim nach Art */
  count(h, n) { if (!this.num) return; const k = h.kind + '/' + h.o, l = h.k.mass ? this.mass : h.k.pet ? this.pets : h.stuck ? null : this.live; this.num[k] = (this.num[k] || 0) + n; if (l) l[h.o] = (l[h.o] || 0) + n; }
  tally() {
    this.num = {}; this.live = {}; this.pets = {}; this.mass = {}; const G = this.grid = new Map(), K = this.kin = {};
    for (const h of this.shots) {
      this.count(h, 1); if (h.k.pet === 'schwarm' || h.k.mass) (K[h.kind + '/' + h.o] || (K[h.kind + '/' + h.o] = [])).push(h);
      if (h.hp > 0) { const r = Math.max(9, h.k.r + 3) + 12; for (let j = h.y - r >> 6; j <= h.y + r >> 6; j++) for (let i = h.x - r >> 6; i <= h.x + r >> 6; i++) { const q = j * 4096 + i, l = G.get(q); if (l) l.push(h); else G.set(q, [h]); } }
    }
  }
  /* Kommt das andere Gerät nicht hinterher? 1 = Beiwerk weglassen, 2 = auch weniger Geschosse */
  get jam() { const n = this.linked ? this.out.length : 0; return n > 600 ? 2 : n > 300 ? 1 : 0; }

  /* ---------- Schiffe ---------- */
  addShip(d) {
    d.max = Math.round(byId(SHIPS, d.ship).hp * (d.hpf || 1)); delete d.hpf;
    this.emit(['N', d]);
    return this.ship(d.id);
  }

  addBot(id, team, hpf, scale, boss) {
    const R = Math.random, pick = l => l[R() * l.length | 0];
    const used = this.ships.map(s => s.name), names = BOTNAMES.filter(n => !used.includes(n));
    const specs = SPECIALS.filter(s => !['napalm', 'erde'].includes(s.id) || R() < 0.5);
    const a = pick(specs); let b = pick(specs); while (b === a) b = pick(specs);
    const s = this.addShip({ id, team, name: boss ? 'Grubenkönig' : pick(names.length ? names : BOTNAMES), ship: boss ? 'brocken' : pick(SHIPS.filter(x => !x.drill)).id, main: boss ? 'schrot' : pick(MAINS).id, sp: boss ? ['rakete', 'sucher'] : [a.id, b.id], bot: 1, col: team === 2 ? 2 + id % 4 : 2 + (id - 10) % 4, hpf: hpf * this.diff.hp, scale, boss: boss ? 1 : 0 });
    s.ai = { flow: new Uint16Array(this.world.NW * this.world.NH), ft: -9, mode: 'fly', mt: 0, err: 0, strafe: 1, stuck: 0, lx: 0, ly: 0 };
    return s;
  }

  spawn(s, first) {
    let best = null, bd = -1;
    this.world.pads.forEach((p, i) => {
      let d = 900;
      for (const o of this.ships) if (o !== s && o.alive) { const q = Math.hypot(o.x - p.x, o.y - p.y); if (o.team !== s.team) d = Math.min(d, q); else if (q < 50) d = -0.5; }
      d += Math.random() * 120;
      if (first && s.human) d = 2000 - Math.abs(i - (s.id - 1) * 1) * 300;
      if (d > bd) { bd = d; best = p; }
    });
    let x = best.x, y = best.y - s.r - 3;
    for (const o of this.ships) if (o !== s && o.alive && Math.hypot(o.x - x, o.y - y) < 26) { x += 30 * (x > this.world.W / 2 ? -1 : 1); y -= 24; }
    this.emit(['P', s.id, x, y, s.life + 1]);
    if (this.world.solid(x, y)) this.emit(['C', x, y, s.r + 6]);
  }

  /* Steuern, Schub, Schwerkraft, Wände */
  move(s, inp) {
    const t = s.t, lv = this.lv, w = this.world;
    s.stun = Math.max(0, s.stun - DT);
    if (inp.aim != null) { const d = angDiff(inp.aim, s.a), m = t.turn * DT * (inp.rate || 1) * (s.stun ? 0.35 : 1); s.a += clamp(d, -m, m); }
    else if (inp.turn) s.a += inp.turn * t.turn * 0.72 * DT * (s.stun ? 0.35 : 1);
    s.th = !!inp.th && !s.stun; s.rv = s.th && !!inp.rv;
    const wet = lv.liquid === 'wasser' && s.y > w.liquidY;
    let ax = 0, ay = GRAV * lv.g * t.grav * (wet ? -0.25 : 1);
    if (s.th) { const f = (s.rv ? -t.thrust * RUECK : t.thrust) * (s.goo > 0 ? 0.6 : 1); ax += Math.cos(s.a) * f; ay += Math.sin(s.a) * f; }
    for (const h of this.shots) if (h.kind === 'loch' && h.t > h.k.open && !(h.team === s.team)) {
      const dx = h.x - s.x, dy = h.y - s.y, d = Math.hypot(dx, dy) || 1;
      if (d < h.k.pull) { const f = 340 * (1 - d / h.k.pull) + 60; ax += dx / d * f; ay += dy / d * f; }
    }
    s.vx += ax * DT; s.vy += ay * DT;
    const dr = 1 - (wet ? 2.1 : s.goo > 0 ? 1.7 : 0.62) * DT; s.vx *= dr; s.vy *= dr;
    const v = Math.hypot(s.vx, s.vy), vm = 330; if (v > vm) { s.vx *= vm / v; s.vy *= vm / v; }
    if (lv.liquid === 'lava' && s.y > w.liquidY - 4) s.vy -= 420 * DT;
    const n = v > 150 ? 2 : 1;
    for (let i = 0; i < n; i++) { s.x += s.vx * DT / n; s.y += s.vy * DT / n; this.collide(s); }
  }

  collide(s) {
    const w = this.world; let nx = 0, ny = 0, hit = 0, hard = 0, gum = 0, hot = 0;
    for (let i = 0; i < 14; i++) {
      const c = Game.cos[i], q = Game.sin[i], m = w.solid(s.x + c * s.r, s.y + q * s.r);
      if (m) { nx -= c; ny -= q; hit++; if (isHard(m)) hard++; else if (m === 6) gum++; else if (m === 7) hot++; }
    }
    if (!hit) return;
    if (hot) { if (this.host) this.hurt(s, 30 * DT, 0, 'Glut'); else s.crash += 30 * DT; if (Math.random() < 0.3) this.fx.push(['b', s.x + nx * -2, s.y + ny * -2, 0]); }
    const l = Math.hypot(nx, ny);
    if (s.t.drill && s.th && !s.rv && hit > hard) { /* Maulwurf, bohrt nur mit der Nase voran */
      const cx = s.x + Math.cos(s.a) * 5, cy = s.y + Math.sin(s.a) * 5;
      if (this.host) this.emit(['C', rnd(cx), rnd(cy), s.r + 3]); else this.digOwn(cx, cy, s.r + 3);
      s.vx *= 0.965; s.vy *= 0.965;
      if (!hard) return;
    }
    if (l < 0.3) { /* verschüttet */
      if (this.host) { if (hit > 9) this.emit(['C', rnd(s.x), rnd(s.y), s.r + 3]); } else if (hit > 9) this.digOwn(s.x, s.y, s.r + 3);
      s.vx *= 0.9; s.vy *= 0.9; return;
    }
    nx /= l; ny /= l;
    const vn = s.vx * nx + s.vy * ny;
    for (let k = 0; k < 5; k++) {
      s.x += nx * 0.8; s.y += ny * 0.8; let c = 0;
      for (let i = 0; i < 14; i++) if (w.solid(s.x + Game.cos[i] * (s.r - 0.6), s.y + Game.sin[i] * (s.r - 0.6))) c++;
      if (!c) break;
    }
    if (vn < 0) {
      const b = gum ? 1.05 : hard ? 0.2 : this.lv.bounce;
      s.vx -= (1 + b) * vn * nx; s.vy -= (1 + b) * vn * ny;
      const fr = this.lv.icy ? 0.998 : 0.985; s.vx *= fr; s.vy *= fr;
      const pw = -vn - (this.lv.icy ? 230 : 165);
      if (pw > 0 && !gum) { const d = pw * 0.11 * s.t.crash; if (this.host) this.hurt(s, d, 0, 'Felswand'); else s.crash += d; this.fx.push(['b', s.x - nx * s.r, s.y - ny * s.r, 1]); }
      else if (vn < -45) this.fx.push(['b', s.x - nx * s.r, s.y - ny * s.r, 0]);
    }
  }

  /* ---------- Schaden ---------- */
  hurt(s, d, by, src, x, y) {
    if (!this.host || !s.alive || s.inv > 0 || this.over) return;
    const a = by && this.ship(by);
    if (a && a.dd > 0) d *= 2;
    if (a === s) d *= 0.5;
    else if (a && a.bot && this.cfg.mode === 'wellen') d *= this.diff.wave;
    if (s.shield > 0) { const q = Math.min(s.shield, d); s.shield -= q; d -= q; }
    s.hp -= d;
    if (a && a !== s) { s.last = by; s.lastT = this.t; s.lastSrc = src; }
    s.pain = (s.pain || 0) + d; if (s.pain > 2.5) { if (this.t - (s.painT || -1) > 0.08) { this.emit(['H', s.id, Math.round(s.pain), rnd(x ?? s.x), rnd(y ?? s.y), by || 0]); s.pain = 0; s.painT = this.t; } }
    if (s.hp <= 0) this.kill(s, by, src);
  }

  kill(s, by, src) {
    let a = by && by !== s.id ? this.ship(by) : null;
    if (!a && this.t - s.lastT < 5) a = this.ship(s.last);
    s.deaths++;
    if (a && a.team !== s.team) a.kills++;
    else if (this.cfg.mode === 'duell') s.kills = Math.max(0, s.kills - 1);
    this.emit(['X', rnd(s.x), rnd(s.y), 30 * (s.scale || 1), s.boss ? 3 : 2, 0]);
    this.emit(['K', s.id, a ? a.id : 0, src, this.cfg.mode === 'wellen' ? 4 : 3]);
    for (const o of this.ships) if (o !== s && o.alive) { const d = Math.hypot(o.x - s.x, o.y - s.y); if (d < 60) this.hurt(o, 14 * (1 - d / 60), s.id, 'Trümmer'); }
    if (this.cfg.mode === 'duell') { if (a && a.kills >= this.cfg.goal) this.emit(['E', a.team]); }
    else if (s.human) { this.lives--; if (this.lives < 0 && !this.ships.some(o => o.human && o.alive)) this.emit(['E', 2]); }
  }

  boom(x, y, k, owner, team, id, src) {
    if (k.sr) for (const h of this.shots) if (h.k.pet === 'schleim' && Math.abs(h.x - x) < k.sr && Math.abs(h.y - y) < k.sr) { const d = Math.hypot(h.x - x, h.y - y); if (d < k.sr) { const f = (1 - d / k.sr) * 260 / (d || 1); h.vx += (h.x - x) * f; h.vy += (h.y - y) * f; } } /* Explosionen spritzen Schleim weg */
    this.blame = owner; this.emit(['X', rnd(x), rnd(y), rnd(k.ex * this.lv.soft), k.fx, id]); this.blame = 0;
    if (!k.sr) return;
    for (const s of this.ships) {
      if (!s.alive) continue;
      if (s.team === team && s.id !== owner) continue;
      const dx = s.x - x, dy = s.y - y, d = Math.hypot(dx, dy) - s.r * 0.6;
      if (d >= k.sr) continue;
      const f = 1 - Math.max(0, d) / k.sr, l = Math.hypot(dx, dy) || 1;
      this.hurt(s, k.sd * f, owner, src);
      if (s.alive && s.inv <= 0) this.emit(['I', s.id, rnd(dx / l * f * (k.push || k.sd * 5)), rnd(dy / l * f * (k.push || k.sd * 5))]);
    }
    for (const h of this.shots.filter(h => h.hp > 0 && h.id !== id && h.team !== team && Math.abs(h.x - x) < k.sr && Math.abs(h.y - y) < k.sr)) {
      const d = Math.hypot(h.x - x, h.y - y); if (d < k.sr) this.hitThing(h, k.sd * (1 - d / k.sr) * 1.4, owner);
    }
  }

  nm(h) { return h.k.name || NAMES[h.kind]; }
  pop(h, x = h.x, y = h.y) { if (h.k.pet) this.petEnd(h, true); else if (h.k.own) this.impact(h, x, y); else this.boom(h.x, h.y, h.k, h.o, h.team, h.id, NAMES[h.kind]); }

  /* Einschlag einer eigenen Waffe: Explosion, dann Erde, Lähmung, Flammen, Splitter */
  impact(h, x, y) {
    const k = h.k, R = Math.random; this.boom(h.x, h.y, k, h.o, h.team, h.id, k.name);
    if (k.dirt) this.emit(['D', rnd(x), rnd(y), k.dirt]);
    if (k.nest) this.hatch(h, x, y);
    if (k.eff === 'blitz') for (const s of this.ships) if (s.alive && s.team !== h.team && s.inv <= 0 && this.t > (s.stunOk || 0) && Math.hypot(s.x - h.x, s.y - h.y) < k.sr + s.r) { s.stunOk = this.t + 2.2; this.emit(['Z', s.id, 0.5]); }
    if (this.jam) return; const room = kind => Math.min(160 - (this.num && this.num[kind + '/' + h.o] || 0), LIVE - (this.live && this.live[h.o] || 0));
    if (k.eff === 'brand') for (let i = Math.min(3, Math.min(36, room(h.kind + '^') - 124)); i > 0; i--) this.shoot(h.kind + '^', h, x, y, (R() - 0.5) * 150, -R() * 110, 1.4 + R());
    if (k.burst) { const kind = h.kind + '~', n = Math.min(k.burst, room(kind)), a0 = R() * 6.28; for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283, v = 110 + R() * 110; this.shoot(kind, h, x - h.vx * 0.015, y - h.vy * 0.015, Math.cos(a) * v, Math.sin(a) * v - 50, 0.8 + R() * 0.8); } }
  }

  /* Schuss einer eigenen Waffe */
  volley(s, d, a) {
    const R = Math.random, k = this.kinds[d.shot], mine = this.shots.filter(h => h.o === s.id && h.kind === d.shot), z = d.own.size / 100;
    const m = this.jam > 1 ? Math.ceil(d.n / 4) : d.n; for (let i = 0; i < mine.length + m - k.cap; i++) if (mine[i]) this.emit(['R', mine[i].id]); /* älteste Geschosse weichen */
    let over = (this.live && this.live[s.id] || 0) + m - LIVE; if (over > 0) for (const q of [...this.shots]) if (over > 0 && q.o === s.id && !q.stuck && !q.k.pet && (q.k.small || q.kind === d.shot)) { this.emit(['R', q.id]); over--; }
    const c = Math.cos(a), q = Math.sin(a), mx = s.r + 4 + z * 2;
    for (let i = 0; i < d.n; i++) {
      if (m < d.n && i % 4) continue;
      const u = d.n > 1 ? i / (d.n - 1) - 0.5 : 0; let b = a, off = 0, v = d.spd;
      if (d.pat === 'facher') b += u * 2 * d.spread; else if (d.pat === 'neben') off = u * Math.min(34, 9 * z * (d.n - 1) + 1); else if (d.pat === 'rund') b += i / d.n * 6.283 + (R() - 0.5) * d.spread; else { b += (R() - 0.5) * 2 * d.spread; if (d.n > 1) v *= 0.88 + R() * 0.24; }
      this.shoot(d.shot, s, s.x + Math.cos(d.pat === 'rund' ? b : a) * mx - q * off, s.y + Math.sin(d.pat === 'rund' ? b : a) * mx + c * off, Math.cos(b) * v + s.vx * 0.35, Math.sin(b) * v + s.vy * 0.35);
    }
    if (d.kick) this.emit(['I', s.id, rnd(-c * d.kick), rnd(-q * d.kick)]);
  }

  hitThing(h, d, by) { h.hp -= d; if (h.hp <= 0 && !h.dead) this.pop(h); }

  /* ---------- Waffen ---------- */
  shoot(kind, s, x, y, vx, vy, life) { this.emit(['S', this.uid++, kind, s.kind ? s.o : s.id, s.team, rnd(x), rnd(y), rnd(vx), rnd(vy), life ? rnd(life, 100) : 0]); }

  target(x, y, team, max, los) {
    let b = null, bd = max;
    for (const s of this.ships) if (s.alive && s.team !== team && s.inv <= 0) {
      const d = Math.hypot(s.x - x, s.y - y); if (d < bd && (!los || this.world.los(x, y, s.x, s.y))) { bd = d; b = s; }
    }
    return b;
  }

  fire(s, f) {
    const R = Math.random;
    s.cd -= DT;
    const rlf = s.t.reload || 1;
    for (const w of s.w) { w.cd -= DT; if (w.n <= 0) { w.rl -= DT * rlf; if (w.rl <= 1e-6) { w.n = w.d.ammo; w.rl = 0; } } else if (w.n < w.d.ammo && w.idle > 2.5) { w.n++; w.idle = 1; } w.idle = (w.idle || 0) + DT; }
    if (s.stun) return;
    const mx = s.r + 4;
    if (f & 1 && s.cd <= 1e-6) {
      const m = s.m; s.cd = m.cd + (s.cd > -DT ? s.cd : 0); /* Rest mitnehmen, sonst kommt je Schuss ein Bild dazu */ s.reveal = 1.2; if (s.inv > 0) s.inv = Math.min(s.inv, 0.25);
      let a = s.a;
      if (s.human) { /* kleine Zielhilfe für die Daumen */
        let bd = 0.2;
        for (const o of this.ships) if (o.alive && o.team !== s.team) {
          const d = Math.hypot(o.x - s.x, o.y - s.y); if (d > 430) continue;
          const tt = d / m.spd, q = Math.atan2(o.y + o.vy * tt - s.y, o.x + o.vx * tt - s.x), df = angDiff(q, s.a);
          if (Math.abs(df) < bd && this.world.los(s.x, s.y, o.x, o.y)) { bd = Math.abs(df); a = s.a + df * 0.85; }
        }
        if (bd === 0.2) for (const o of this.shots) if (o.k.pet && o.hp > 0 && o.team !== s.team) { /* sonst auf Wesen und Türme */
          const d = Math.hypot(o.x - s.x, o.y - s.y), df = d < 300 ? angDiff(Math.atan2(o.y - s.y, o.x - s.x), s.a) : 9; if (Math.abs(df) < bd && this.world.los(s.x, s.y, o.x + (o.nx || 0) * 4, o.y + (o.ny || 0) * 4)) { bd = Math.abs(df); a = s.a + df * 0.9; }
        }
      }
      if (m.own) this.volley(s, m, a); else for (let i = 0; i < m.n; i++) {
        const off = m.side ? (i ? 1 : -1) * m.side : 0, b = a + (R() - 0.5) * m.spread * 2, v = m.spd * (1 + (R() - 0.5) * 2 * (m.vary || 0));
        this.shoot(m.shot, s, s.x + Math.cos(s.a) * mx - Math.sin(s.a) * off, s.y + Math.sin(s.a) * mx + Math.cos(s.a) * off, Math.cos(b) * v + s.vx * 0.35, Math.sin(b) * v + s.vy * 0.35);
      }
    }
    for (let i = 0; i < 2; i++) {
      const w = s.w[i], bit = 2 << i, on = f & bit;
      if (!on) { w.held = false; continue; }
      if (w.n <= 0 || w.cd > 1e-6 || (w.held && !w.d.hold && !s.bot && w.d.id !== 'blitz')) continue;
      w.held = true; w.cd = w.d.cd + (w.cd > -DT ? w.cd : 0); w.idle = 0; s.reveal = 1.2; s.inv = 0;
      if (--w.n <= 0) w.rl = w.d.rl;
      this.special(s, w.d);
    }
  }

  special(s, d) {
    if (d.own) { this.volley(s, d, s.a); return; }
    const c = Math.cos(s.a), q = Math.sin(s.a), mx = s.r + 6, x = s.x + c * mx, y = s.y + q * mx, R = Math.random;
    const go = (kind, spd, a = s.a, inh = 0.5) => this.shoot(kind, s, x, y, Math.cos(a) * spd + s.vx * inh, Math.sin(a) * spd + s.vy * inh);
    if (d.id === 'mine') this.shoot('mine', s, s.x - c * mx, s.y - q * mx, -c * d.spd + s.vx * 0.3, -q * d.spd + s.vy * 0.3);
    else if (d.id === 'napalm') this.shoot('feuer', s, x, y, Math.cos(s.a + (R() - 0.5) * 0.3) * d.spd * (0.8 + R() * 0.4) + s.vx * 0.6, Math.sin(s.a + (R() - 0.5) * 0.3) * d.spd * (0.8 + R() * 0.4) + s.vy * 0.6, 2.4 + R() * 1.2);
    else if (d.id === 'blitz') {
      const pts = [rnd(x), rnd(y)]; let px = x, py = y, seen = [], dmg = 13;
      for (let j = 0; j < 2; j++) {
        let b = null, bd = j ? 130 : 195;
        for (const o of this.ships) if (o.alive && o.team !== s.team && !seen.includes(o)) {
          const l = Math.hypot(o.x - px, o.y - py);
          if (l < bd && (j || Math.abs(angDiff(Math.atan2(o.y - s.y, o.x - s.x), s.a)) < 1.15) && this.world.los(px, py, o.x, o.y)) { bd = l; b = o; }
        }
        if (!b) break;
        seen.push(b); pts.push(rnd(b.x), rnd(b.y)); px = b.x; py = b.y;
        if (b.inv <= 0) { this.emit(['Z', b.id, 0.35]); this.hurt(b, dmg, s.id, d.name); } dmg *= 0.6;
      }
      if (!seen.length) {
        let l = 20; while (l < 120 && !this.world.solid(x + c * l, y + q * l)) l += 6;
        pts.push(rnd(x + c * l), rnd(y + q * l)); if (l < 120) this.emit(['C', rnd(x + c * l), rnd(y + q * l), 8]);
      }
      this.emit(['B', pts]);
    } else if (d.id === 'turm' || d.id === 'drohne') {
      for (const h of [...this.shots]) if (h.kind === d.id && h.o === s.id) this.emit(['X', rnd(h.x), rnd(h.y), 0, 1, h.id]);
      go(d.id, d.spd);
    } else go(d.id, d.spd);
    if (['rakete', 'granate', 'splitter', 'loch'].includes(d.id)) this.emit(['I', s.id, rnd(-c * 26), rnd(-q * 26)]);
  }

  stepShots() {
    const w = this.world, auth = this.host; this.tally();
    for (const h of [...this.shots]) {
      if (h.dead) continue;
      const k = h.k; h.t += DT; if (k.pet) { this.petStep(h); continue; }
      if (h.hold) { h.hold += DT; if (h.hold > 1.5) this.drop(h.id); continue; }
      if (h.t > h.life) {
        if (!auth) { h.hold = 0.01; continue; }
        if (h.kind === 'splitter') this.split(h);
        else if (k.ex || k.own) this.pop(h); else this.emit(['R', h.id]);
        continue;
      }
      if (k.arm || k.burn || h.kind === 'turm' || h.kind === 'drohne' || h.kind === 'loch') if (this.think(h)) continue;
      if (h.stuck) { if (!w.solid(h.x + h.nx * -8, h.y + h.ny * -8) && !w.solid(h.x, h.y + 8)) h.stuck = false; else continue; }
      const wet = this.lv.liquid && h.y > w.liquidY;
      if (wet && this.lv.liquid === 'lava' && auth && h.kind !== 'drohne') { if (k.sr || k.own) this.pop(h); else this.emit(['R', h.id]); continue; }
      h.vy += GRAV * this.lv.g * k.g * 1.5 * DT;
      if (k.wave) { /* Pendeln um die Schusslinie, abwechselnd links und rechts beginnend */
        const q = ((h.wv ? 0 : k.wave) - Math.sin(h.t * 12) * k.wave * 12 * DT) * (h.id % 2 ? 1 : -1); h.wv = true; const c = Math.cos(q), u = Math.sin(q), x = h.vx; h.vx = x * c - h.vy * u; h.vy = x * u + h.vy * c; h.a += q; }
      if (k.own && !k.home) h.a = Math.atan2(h.vy, h.vx);
      if (k.acc) {
        if (k.home) { const o = this.target(h.x, h.y, h.team, 460, false); if (o) { const d = angDiff(Math.atan2(o.y - h.y, o.x - h.x), h.a); h.a += clamp(d, -k.home * DT, k.home * DT); } }
        const v = Math.min(k.vmax, Math.hypot(h.vx, h.vy) + k.acc * DT); h.vx = Math.cos(h.a) * v; h.vy = Math.sin(h.a) * v;
      } else if (Math.abs(h.vx) + Math.abs(h.vy) > 6) h.a = Math.atan2(h.vy, h.vx);
      const dr = (k.drag || 0) + (wet ? 1.6 : 0); if (dr) { h.vx *= 1 - dr * DT; h.vy *= 1 - dr * DT; }
      const sp = Math.hypot(h.vx, h.vy), n = Math.max(1, Math.ceil(sp * DT / 5));
      let gone = false;
      for (let i = 0; i < n && !gone; i++) {
        const ox = h.x, oy = h.y; h.x += h.vx * DT / n; h.y += h.vy * DT / n;
        const m = h.kind === 'drohne' ? 0 : w.solid(h.x, h.y);
        if (m) {
          if (k.dig && !isHard(m)) { if (h.t - (h.dg || -1) > (k.own ? 0.05 : 0.03)) { h.dg = h.t; if (auth) this.emit(['C', rnd(h.x), rnd(h.y), k.dig]); } h.x = ox + (h.x - ox) * 0.75; h.y = oy + (h.y - oy) * 0.75; continue; }
          if (k.bounce || k.stick) {
            const hx = w.solid(h.x, oy), hy = w.solid(ox, h.y); h.x = ox; h.y = oy;
            if (k.stick) {
              let nx = 0, ny = 0; for (let j = 0; j < 14; j++) if (w.solid(ox + Game.cos[j] * 7, oy + Game.sin[j] * 7)) { nx -= Game.cos[j]; ny -= Game.sin[j]; }
              const l = Math.hypot(nx, ny) || 1; h.nx = nx / l; h.ny = ny / l || -1; h.stuck = true; h.st = h.t; h.vx = h.vy = 0; h.a = Math.atan2(h.ny, h.nx); gone = true; break;
            }
            if (hx) h.vx *= -k.bounce; if (hy) h.vy *= -k.bounce; if (!hx && !hy) { h.vx *= -k.bounce; h.vy *= -k.bounce; }
            if (k.bounce > 1) { const v = Math.hypot(h.vx, h.vy); if (v > 1800) { h.vx *= 1800 / v; h.vy *= 1800 / v; } } /* über 100 % wird es mit jedem Abprallen schneller */
            h.vx *= 0.96; h.vy *= 0.96; h.a = Math.atan2(h.vy, h.vx); if (sp > 60) this.fx.push(['p', h.x, h.y]); break;
          }
          gone = true;
          if (!auth) { h.hold = 0.01; break; }
          if (k.own) this.pop(h, ox, oy);
          else if (k.dirt) { this.emit(['R', h.id]); this.emit(['D', rnd(ox), rnd(oy), k.dirt]); }
          else if (h.kind === 'splitter') this.split(h);
          else this.pop(h);
          break;
        }
        if (!auth || !k.r || k.arm || h.kind === 'turm' || h.kind === 'drohne') continue;
        for (const s of this.ships) {
          if (!s.alive || (s.team === h.team && (s.id !== h.o || h.t < 0.4 || !k.sr))) continue;
          const dx = s.x - h.x, dy = s.y - h.y, rr = s.r + k.r;
          if (dx * dx + dy * dy > rr * rr) continue;
          if (k.burn) continue;
          gone = true;
          if (k.dmg) this.hurt(s, k.dmg, h.o, this.nm(h), h.x, h.y);
          if (k.own) { if (k.dmg && !k.push && s.alive && s.inv <= 0) this.emit(['I', s.id, rnd(h.vx * k.dmg * 0.006), rnd(h.vy * k.dmg * 0.006)]); this.pop(h); }
          else if (k.dirt) { this.emit(['R', h.id]); this.emit(['D', rnd(h.x), rnd(h.y), k.dirt]); }
          else if (h.kind === 'splitter') this.split(h);
          else { if (k.dmg && s.alive && s.inv <= 0) this.emit(['I', s.id, rnd(h.vx * k.dmg * 0.006), rnd(h.vy * k.dmg * 0.006)]); this.pop(h); }
          break;
        }
        const near = !gone && !k.burn && this.grid.get((h.y >> 6) * 4096 + (h.x >> 6)); if (near) for (const o of near) if (!o.dead && o.hp > 0 && o.team !== h.team && Math.abs(o.x - h.x) < Math.max(9, o.k.r + 3) && Math.abs(o.y - h.y) < Math.max(9, o.k.r + 3)) {
          this.hitThing(o, k.dmg, h.o); this.pop(h); gone = true; break;
        }
      }
    }
    if (auth) for (const q in this.kin) if (this.kin[q][0].k.pet === 'schleim') this.ooze(this.kin[q]);
  }

  split(h) {
    this.boom(h.x, h.y, h.k, h.o, h.team, h.id, NAMES.splitter);
    for (let i = 0; i < h.k.burst; i++) {
      const a = i / h.k.burst * 6.283 + Math.random() * 0.5, v = 110 + Math.random() * 110;
      this.shoot('bombe', h, h.x - h.vx * 0.02, h.y - h.vy * 0.02, Math.cos(a) * v, Math.sin(a) * v - 50, 1.2 + Math.random() * 1.1);
    }
  }

  /* Minen, Türme, Drohnen, Feuer, Schwarze Löcher. true = Schuss ist weg */
  think(h) {
    const k = h.k, auth = this.host;
    if (k.arm) {
      if (auth && h.stuck && h.t > k.arm) for (const s of this.ships) if (s.alive && s.team !== h.team && Math.hypot(s.x - h.x, s.y - h.y) < k.prox) { this.pop(h); return true; }
    } else if (k.burn) {
      if (auth) for (const s of this.ships) if (s.alive && s.team !== h.team && Math.hypot(s.x - h.x, s.y - h.y) < s.r + 7) this.hurt(s, k.burn * DT, h.o, NAMES.feuer);
    } else if (h.kind === 'loch') {
      if (auth && h.t > k.open) for (const s of this.ships) if (s.alive && s.team !== h.team) { const d = Math.hypot(s.x - h.x, s.y - h.y); if (d < 48) this.hurt(s, 17 * DT, h.o, NAMES.loch); }
      if (h.t > k.open) { h.vx = h.vy = 0; if (auth && h.t - (h.dg || 0) > 0.4) { h.dg = h.t; this.emit(['C', rnd(h.x), rnd(h.y), rnd(14 + (h.t - k.open) * 9)]); } }
    } else if (h.kind === 'turm') {
      if (!h.stuck) return false;
      h.cd -= DT;
      const o = this.target(h.x, h.y, h.team, 290, true);
      if (o) {
        const d = Math.hypot(o.x - h.x, o.y - h.y), g = Math.atan2(o.y + o.vy * d / 560 - h.y, o.x + o.vx * d / 560 - h.x); h.g = (h.g ?? h.a) + clamp(angDiff(g, h.g ?? h.a), -5 * DT, 5 * DT);
        if (auth && h.cd <= 0 && h.t > 0.6 && Math.abs(angDiff(g, h.g)) < 0.15) { h.cd = 0.2; const a = h.g + (Math.random() - 0.5) * 0.12; this.shoot('turmkugel', h, h.x + Math.cos(a) * 12, h.y + Math.sin(a) * 12, Math.cos(a) * 560, Math.sin(a) * 560); }
      }
    } else if (h.kind === 'drohne') {
      const s = this.ship(h.o);
      if (auth && (!s || !s.alive)) { this.emit(['X', rnd(h.x), rnd(h.y), 0, 1, h.id]); return true; }
      if (!s) return false;
      const w = h.t * 2.1 + h.ph, tx = s.x + Math.cos(w) * 30, ty = s.y - 8 + Math.sin(w) * 22;
      h.vx += ((tx - h.x) * 9 - h.vx * 4.5) * DT + 0; h.vy += ((ty - h.y) * 9 - h.vy * 4.5) * DT;
      h.cd -= DT;
      const o = this.target(h.x, h.y, h.team, 260, true);
      if (o && auth && h.cd <= 0) { h.cd = 0.3; const d = Math.hypot(o.x - h.x, o.y - h.y), a = Math.atan2(o.y + o.vy * d / 560 - h.y, o.x + o.vx * d / 560 - h.x) + (Math.random() - 0.5) * 0.1; this.shoot('turmkugel', h, h.x + Math.cos(a) * 9, h.y + Math.sin(a) * 9, Math.cos(a) * 560, Math.sin(a) * 560); }
    }
    return false;
  }

  /* ---------- Bots ---------- */
  think2(s) {
    const { W, H, NW } = this.world, ai = s.ai, w = this.world, D = this.diff, inp = { aim: s.a, turn: 0, th: false, f: 0 };
    let o = null, bd = 1e9;
    for (const q of this.ships) if (q.alive && q.team !== s.team) { const d = Math.hypot(q.x - s.x, q.y - s.y) * (q.t.stealth && q.reveal <= 0 ? 1.5 : 1); if (d < bd) { bd = d; o = q; } }
    const dist = o ? Math.hypot(o.x - s.x, o.y - s.y) : 1e9;
    const see = o && dist < 430 && w.los(s.x, s.y, o.x, o.y);
    const weak = s.hp < s.max * 0.35 && !see && this.cfg.diff > 0 && !s.boss;
    /* Ziel: Gegner, Kiste in der Nähe oder Reparaturplatz */
    let gx = o ? o.x : W / 2, gy = o ? o.y : H / 2;
    if (weak) { let b = 1e9; for (const p of w.pads) { const d = Math.hypot(p.x - s.x, p.y - s.y); if (d < b) { b = d; gx = p.x; gy = p.y - s.r - 2; } } }
    else for (const c of this.crates) if (Math.hypot(c.x - s.x, c.y - s.y) < 170 && !see) { gx = c.x; gy = c.y; }
    if (this.t - ai.ft > 0.45) { ai.ft = this.t + Math.random() * 0.1; w.updateNav(this.t); w.flow(gx, gy, ai.flow); if (Math.hypot(s.x - ai.lx, s.y - ai.ly) < 6) ai.stuck++; else ai.stuck = 0; ai.lx = s.x; ai.ly = s.y; }
    ai.mt -= DT;
    if (ai.mt <= 0) {
      if (ai.mode === 'fly' && see && dist < 340 && s.inv <= 0) { ai.mode = 'aim'; ai.mt = D.aim * (0.7 + Math.random() * 0.6); ai.err = (Math.random() - 0.5) * 2 * D.err; }
      else { ai.mode = 'fly'; ai.mt = D.rest * (0.6 + Math.random() * 0.7); ai.strafe = Math.random() < 0.5 ? -1 : 1; }
    }
    let floor = 999; for (let i = 8; i < 90; i += 8) if (w.solid(s.x, s.y + s.r + i) || s.y + i > w.liquidY - 30 && this.lv.liquid === 'lava') { floor = i; break; }
    if (ai.mode === 'aim' && (!see || (s.vy > 70 && floor < 60) || s.vy > 135)) { ai.mode = 'fly'; ai.mt = 0.35; }
    if (ai.mode === 'aim') {
      const tt = dist / s.m.spd, a = Math.atan2(o.y + o.vy * tt * 0.8 - s.y, o.x + o.vx * tt * 0.8 - s.x) + ai.err;
      inp.aim = a; const df = Math.abs(angDiff(a, s.a));
      if (df < 0.14 && dist < (s.m.id === 'schrot' ? 210 : 390) && Math.random() < D.fire) inp.f |= 1;
      if (df < 0.25) s.w.forEach((q, i) => {
        if (q.n > 0 && q.cd <= 0 && dist > q.d.ai[0] && dist < q.d.ai[1] && (q.d.hold ? (q.burst = q.burst > 0 ? q.burst - 1 : Math.random() < D.spec * DT * 3 ? 40 : 0) : Math.random() < D.spec * DT * 2.4)) inp.f |= 2 << i;
      });
      if (dist > 170 && s.vy > 20) inp.th = df < 0.5;
      return inp;
    }
    /* Flug entlang des Wegenetzes */
    let i = s.x / NAV | 0, j = s.y / NAV | 0, tx = gx, ty = gy, fl = ai.flow, k = j * NW + i;
    if (fl[k] === 65535) { let b = 65535; for (let q = -3; q <= 3; q++) for (let p = -3; p <= 3; p++) { const z = (j + q) * NW + i + p; if (z >= 0 && z < fl.length && fl[z] < b) { b = fl[z]; k = z; } } }
    if (see && !weak && dist < 230) { const a = Math.atan2(s.y - o.y, s.x - o.x) + ai.strafe * 0.7; tx = o.x + Math.cos(a) * 170; ty = o.y + Math.sin(a) * 130 - 20; }
    else if (fl[k] !== 65535 && fl[k] > 1) {
      for (let n = 0; n < 7; n++) {
        let b = k; for (const z of [k - 1, k + 1, k - NW, k + NW]) if (z >= 0 && z < fl.length && fl[z] < fl[b]) b = z;
        const x = (b % NW) * NAV + 10, y = (b / NW | 0) * NAV + 10;
        if (b === k || (n > 1 && !(w.los(s.x, s.y, x, y) && w.los(s.x, s.y + s.r, x, y + 6) && w.los(s.x, s.y - s.r, x, y - 6)))) break;
        k = b; tx = x; ty = y;
      }
    }
    const dx = tx - s.x, dy = ty - s.y, d = Math.hypot(dx, dy) || 1, vm = Math.min(weak && d < 60 ? 40 : 170, 40 + d * 1.7);
    let ax = (dx / d * vm - s.vx) * 2.6, ay = (dy / d * vm - s.vy) * 2.6 - GRAV * this.lv.g * s.t.grav;
    /* Wände wegdrücken */
    for (let q = 0; q < 14; q += 2) if (w.solid(s.x + Game.cos[q] * (s.r + 13), s.y + Game.sin[q] * (s.r + 13))) { ax -= Game.cos[q] * 70; ay -= Game.sin[q] * 70; }
    if (ai.stuck > 3) { ax += Math.cos(this.t * 3 + s.id) * 260; ay += Math.sin(this.t * 2.3 + s.id) * 260 - 80; if (this.world.solid(s.x + Math.cos(s.a) * 20, s.y + Math.sin(s.a) * 20)) inp.f |= 1; }
    const m = Math.hypot(ax, ay); inp.aim = Math.atan2(ay, ax);
    if (weak && d < 24) { inp.th = s.vy > 30; return inp; }
    inp.th = m > 45 && Math.abs(angDiff(inp.aim, s.a)) < 0.65;
    s.w.forEach((q, z) => { if (q.n > 0 && q.cd <= 0 && o && (q.d.id === 'mine' || q.d.id === 'drohne' || q.d.blind) && dist < q.d.ai[1] && Math.abs(angDiff(Math.atan2(o.y - s.y, o.x - s.x), s.a)) < (q.d.blind ? 0.15 : 4) && Math.random() < D.spec * DT * 0.5) inp.f |= 2 << z; });
    return inp;
  }

  /* ---------- ein Zeitschritt ---------- */
  step() {
    if (this.wait > 0) { const a = Math.ceil(this.wait); this.wait -= DT; if (Math.ceil(this.wait) !== a) this.fx.push(['c', Math.ceil(this.wait)]); return; }
    this.t += DT;
    const w = this.world, lv = this.lv;
    for (const s of this.ships) {
      if (!s.alive) { s.wait = Math.max(0, s.wait - DT); continue; }
      s.inv = Math.max(0, s.inv - DT); s.reveal = Math.max(0, s.reveal - DT); s.dd = Math.max(0, s.dd - DT); s.goo = Math.max(0, (s.goo || 0) - DT);
      const mine = s.id === this.me && !s.bot;
      let f = 0;
      if (mine) { if (this.over) this.input = { aim: null, turn: 0, th: false, f: 0 }; this.move(s, this.input); f = this.input.f; }
      else if (this.host && s.bot) { const inp = this.over ? { aim: s.a, th: false, f: 0, turn: 0 } : this.think2(s); this.move(s, inp); f = inp.f; }
      else { /* anderes Gerät: weiterrechnen, bis neue Daten kommen */
        s.stun = Math.max(0, s.stun - DT);
        const nx = s.x + s.vx * DT, ny = s.y + s.vy * DT; if (!w.solid(nx, ny)) { s.x = nx; s.y = ny; }
        const q = Math.exp(-DT * 11); s.ex *= q; s.ey *= q;
        if (s.ta != null) s.a += angDiff(s.ta, s.a) * 0.35;
        f = s.f;
      }
      if (!this.host && mine) { s.cd -= DT; if (f & 1 && s.cd <= 1e-6 && !s.stun && !this.over) s.cd = s.m.cd + (s.cd > -DT ? s.cd : 0); } /* Ladekreis beim Gast */
      if (!this.host) { if (mine) for (const q of s.w) if (q.n <= 0) q.rl -= DT * (s.t.reload || 1); continue; }
      if (!this.over) this.fire(s, f);
      if (lv.liquid === 'lava' && s.y > w.liquidY - s.r * 0.5) this.hurt(s, 34 * DT, 0, 'Lava');
      s.heal = false;
      for (const p of w.pads) if (Math.abs(s.x - p.x) < p.w + 4 && s.y < p.y && s.y > p.y - s.r - 9 && Math.hypot(s.vx, s.vy) < 45) {
        if (s.hp < s.max) { s.hp = Math.min(s.max, s.hp + 17 * DT * (s.boss ? 0.2 : 1)); s.heal = true; }
      }
      for (const c of this.crates) if (Math.hypot(c.x - s.x, c.y - s.y) < s.r + 13) { this.take(s, c); break; }
    }
    this.stepShots();
    if (this.host) for (const f of this.fuse.splice(0)) { if ((f.t -= DT) > 0) this.fuse.push(f); else this.boom(f.x, f.y, K_TNT, f.o, -1, 0, 'Sprengstoff'); } else this.world.tnt.length = 0;
    for (const c of this.crates) c.t += DT;
    if (this.host && !this.over) this.rules();
  }

  take(s, c) {
    const ty = CRATES[c.ty].id;
    if (ty === 'rep') s.hp = Math.min(s.max, s.hp + 50);
    else if (ty === 'mun') for (const w of s.w) { w.n = w.d.ammo; w.rl = 0; }
    else if (ty === 'schild') s.shield = 45; else s.dd = 11;
    this.emit(['g', c.id, s.id, c.ty]);
  }

  rules() {
    if (this.t > this.nextCrate) {
      this.nextCrate = this.t + (8 + Math.random() * 5) * 4 / this.world.size.pads;
      if (this.crates.length < this.world.size.crates) { const p = this.world.freeSpot(Math.random); this.emit(['G', this.uid++, Math.random() * CRATES.length | 0, p[0], p[1]]); }
    }
    const wv = this.cfg.mode === 'wellen';
    /* Bot, der lange niemanden findet, taucht an einem anderen Landeplatz auf */
    for (const s of this.ships) if (s.bot && s.alive) {
      const seen = s.ai.stuck < 14 && (this.t - s.lastT < 8 || s.reveal > 0); s.lost = seen ? 0 : (s.lost || 0) + DT;
      if (s.lost > 30 * Math.max(1, this.world.W / 1600) || (s.lost > 8 && s.ai.stuck > 30)) { s.lost = 0; s.ai.stuck = 0; const h = s.hp; this.spawn(s); s.hp = h; }
    }
    for (const s of this.ships) if (!s.alive && s.wait <= 0 && (s.human ? (!wv || this.lives >= 0) : !wv)) this.spawn(s);
    if (!wv) return;
    for (const s of [...this.ships]) if (s.bot && !s.alive && s.wait <= 2) this.emit(['n', s.id]);
    if (this.ships.some(s => s.bot && s.alive)) { this.waveT = 0; return; }
    if (this.wave >= WAVES) { this.emit(['E', 1]); return; }
    this.waveT += DT;
    if (this.waveT > (this.wave ? 4 : 1)) {
      this.waveT = 0; const n = this.wave + 1, hum = this.cfg.players.length, boss = n % 4 === 0;
      this.emit(['W', n]);
      const cnt = boss ? Math.max(1, n / 4 + hum - 2) : Math.min(3 + hum, Math.ceil(n * (this.cfg.diff > 1 ? 0.5 : 0.4)) + hum - 1);
      if (boss) this.spawn(this.addBot(this.botId(), 2, 1.7 + n * 0.12 + hum * 0.3, 1.45, true));
      for (let i = 0; i < cnt; i++) this.spawn(this.addBot(this.botId(), 2, 0.45 + n * 0.05, 1));
      if (n > 1) { const p = this.world.freeSpot(Math.random); this.emit(['G', this.uid++, 0, p[0], p[1]]); }
    }
  }
  botId() { this.bid = (this.bid || 100) + 1; return this.bid; }

  /* ---------- Übertragung ---------- */
  /* Der Funkkanal verwirft Meldungen über 16 kB. Deshalb bekommt jeder Teil sein Maß, der Rest kommt mit der nächsten Meldung */
  snapshot(ack) {
    const S = this.snaps = (this.snaps || 0) + 1, many = this.shots.length > 220; let o = [], q = [];
    if (ack > this.outBase) { this.out.splice(0, Math.min(this.out.length, ack - this.outBase)); this.outBase = ack; }
    for (const h of this.shots) {
      const k = h.k; if (!k.sync) continue;
      if (k.pet === 'schleim') { const still = h.stuck && Math.abs(h.vx) + Math.abs(h.vy) < 6; if (S - (h.sent || 0) >= (still && h.rest ? 50 : 3)) { h.still = still; q.push(h); } continue; } /* ruhender Schleim nur ab und zu */
      if (k.pet) { if (k.pet === 'schaum' && h.stuck && !(h.t - h.st < 0.5) || (h.id + S) % (k.slow ? 3 : 2)) continue; } /* Schaum ruht, Wesen in jeder zweiten oder dritten Meldung */
      else if (many && (h.id + S) % 2 || k.stick && h.stuck && h.t - h.st > 0.4 && (h.id + S) % 24) continue; /* liegende Minen nur ab und zu */
      o.push(h);
    }
    if (o.length > 110) { const a = S * 110 % o.length; o = o.concat(o).slice(a, a + 110); }
    if (q.length > 170) q = q.sort((a, b) => (a.sent || 0) - (b.sent || 0)).slice(0, 170);
    const f = []; for (const h of q) { h.sent = S; h.rest = h.still; f.push(h.id, Math.round(h.x * 2), Math.round(h.y * 2), Math.round(h.vx), Math.round(h.vy), h.stuck ? 1 : 0); }
    const m = {
      k: 's', t: rnd(this.t, 100), w: rnd(Math.max(0, this.wait), 100), b: this.outBase, e: [], l: this.lives, wt: rnd(this.waveT),
      s: this.ships.map(s => [s.id, rnd(s.x), rnd(s.y), rnd(s.vx), rnd(s.vy), rnd(s.a, 100), rnd(s.hp), (s.alive ? 1 : 0) | (s.th ? 2 : 0) | (s.heal ? 4 : 0) | (s.reveal > 0 ? 8 : 0) | (s.rv ? 16 : 0), rnd(s.shield), rnd(s.dd), s.kills, s.deaths, s.w[0].n, rnd(s.w[0].rl), s.w[1].n, rnd(s.w[1].rl), rnd(s.wait), rnd(s.inv), s.life]),
      o: o.map(h => [h.id, rnd(h.x), rnd(h.y), rnd(h.vx), rnd(h.vy), rnd(h.a, 100), h.stuck ? 1 : 0, rnd(h.g ?? 0, 100), rnd(h.t)]), q: f
    };
    let room = 14500 - JSON.stringify(m).length; for (let i = 0; i < this.out.length && i < 220; i++) { room -= JSON.stringify(this.out[i]).length + 1; if (room < 0 && i) break; m.e.push(this.out[i]); }
    return m;
  }

  /* Gast: Daten des Gastgebers übernehmen */
  receive(m) {
    if (m.n <= (this.lastN || 0)) return; this.lastN = m.n;
    for (let i = Math.max(0, (this.got || 0) - m.b); i < m.e.length; i++) this.apply(m.e[i]);
    this.got = Math.max(this.got || 0, m.b + m.e.length);
    this.lives = m.l; this.wait = m.w; this.waveT = m.wt;
    if (Math.abs(this.t - m.t) > 0.25) this.t = m.t;
    for (const q of m.s) {
      const s = this.ship(q[0]); if (!s) continue;
      const me = s.id === this.me, al = !!(q[7] & 1);
      if (!me && s.life === q[18]) {
        const dx = s.x + s.ex - q[1], dy = s.y + s.ey - q[2];
        if (Math.hypot(dx, dy) < 90) { s.ex = dx; s.ey = dy; } else s.ex = s.ey = 0;
        s.x = q[1]; s.y = q[2]; s.vx = q[3]; s.vy = q[4]; s.ta = q[5]; s.th = !!(q[7] & 2); s.rv = !!(q[7] & 16);
      }
      if (s.life === q[18]) { s.hp = q[6]; if (al === s.alive) { s.inv = q[17]; s.wait = q[16]; } }
      s.heal = !!(q[7] & 4); s.reveal = q[7] & 8 ? 0.3 : 0; s.shield = q[8]; s.dd = q[9]; s.kills = q[10]; s.deaths = q[11];
      s.w[0].n = q[12]; s.w[0].rl = q[13]; s.w[1].n = q[14]; s.w[1].rl = q[15];
    }
    const at = new Map(); for (const h of this.shots) at.set(h.id, h);
    const f = m.q || []; for (let i = 0; i + 5 < f.length; i += 6) { const h = at.get(f[i]); if (!h) continue; const x = f[i + 1] / 2, y = f[i + 2] / 2, g = Math.hypot(h.x - x, h.y - y) > 40 ? 1 : 0.6; h.x += (x - h.x) * g; h.y += (y - h.y) * g; h.vx = f[i + 3]; h.vy = f[i + 4]; h.stuck = !!f[i + 5]; h.old = 0; }
    for (const q of m.o) {
      const h = at.get(q[0]); if (!h) continue;
      if (h.k.pet) { /* Wesen sanft nachführen */
        const far = Math.hypot(h.x - q[1], h.y - q[2]) > 40 ? 1 : 0.6; h.x += (q[1] - h.x) * far; h.y += (q[2] - h.y) * far; h.vx = q[3]; h.vy = q[4]; h.a = q[5]; h.stuck = !!q[6]; h.g = q[7]; h.t = q[8]; if (h.stuck) { h.nx = Math.cos(q[5]); h.ny = Math.sin(q[5]); } continue;
      }
      h.x = q[1]; h.y = q[2]; h.vx = q[3]; h.vy = q[4]; if (!h.k.stick) h.a = q[5]; else if (q[6]) h.a = q[5]; h.t = q[8];
      if (q[6]) { h.stuck = true; h.nx = Math.cos(q[5]); h.ny = Math.sin(q[5]); } h.g = q[7]; h.hold = 0;
    }
  }

  /* Gast gräbt mit dem eigenen Schiff: sofort bei sich und als Meldung an den Gastgeber, sonst laufen die Höhlen auseinander */
  digOwn(x, y, r) { x = rnd(x); y = rnd(y); if (!this.world.carve(x, y, r)) return; this.dugN = (this.dugN || 0) + 1; (this.dug || (this.dug = [])).push([this.dugN, x, y, r]); if (this.dug.length > 14) this.dug.shift(); }
  report() { /* Gast -> Gastgeber */
    const s = this.my; if (!s) return { k: 'i', a: this.got || 0, l: -1 };
    return { k: 'i', a: this.got || 0, l: s.alive ? s.life : -1, x: rnd(s.x), y: rnd(s.y), vx: rnd(s.vx), vy: rnd(s.vy), r: rnd(s.a, 100), th: s.rv ? 2 : s.th ? 1 : 0, f: this.input.f, c: rnd(s.crash), d: this.dug && this.dug.length ? this.dug : undefined };
  }

  remote(id, m) { /* Gastgeber: Meldung des Gasts */
    const s = this.ship(id); if (s && Array.isArray(m.d)) for (const q of m.d.slice(0, 14)) if (Array.isArray(q) && q[0] > (s.dugSeen || 0) && q.every(Number.isFinite)) { s.dugSeen = q[0]; if (Math.hypot(q[1] - s.x, q[2] - s.y) < 150) this.emit(['C', q[1], q[2], clamp(q[3], 1, s.r + 3)]); }
    if (!s || m.l !== s.life || !s.alive || this.wait > 0) return;
    const dx = s.x + s.ex - m.x, dy = s.y + s.ey - m.y; if (Math.hypot(dx, dy) < 90) { s.ex = dx; s.ey = dy; } else s.ex = s.ey = 0;
    s.x = m.x; s.y = m.y; s.vx = m.vx; s.vy = m.vy; s.ta = m.r; s.a = m.r; s.th = !!m.th; s.rv = m.th === 2; s.f = m.f;
    if (m.c > s.crashSeen) { const d = m.c - s.crashSeen; s.crashSeen = m.c; this.hurt(s, d, 0, 'Felswand'); }
  }

  /* Gast ist zurück: alles neu schicken */
  resync() {
    this.outBase = 0; this.out = [];
    for (const s of this.ships) {
      if (s.remote) s.crashSeen = s.dugSeen = 0;
      const d = { id: s.id, team: s.team, name: s.name, ship: s.ship, main: s.main, sp: s.sp, human: s.human, bot: s.bot, col: s.col, scale: s.scale, boss: s.boss, max: s.max };
      this.out.push(['N', d]); if (s.alive) this.out.push(['P', s.id, s.x, s.y, s.life]);
    }
    if (this.wave) this.out.push(['W', this.wave]);
    this.out.push(...this.carves);
    for (const h of this.shots) this.out.push(['S', h.id, h.kind, h.o, h.team, rnd(h.x), rnd(h.y), rnd(h.vx), rnd(h.vy), h.life, rnd(h.t, 100)]);
    for (const c of this.crates) this.out.push(['G', c.id, c.ty, c.x, c.y]);
    if (this.over) this.out.push(['E', this.over.team]);
  }
}
Game.cos = []; Game.sin = [];
for (let i = 0; i < 14; i++) { Game.cos.push(Math.cos(i / 14 * 6.283185)); Game.sin.push(Math.sin(i / 14 * 6.283185)); }
const K_TNT = { ex: 30, fx: 2, sr: 62, sd: 24 };
const NAMES = { kugel: 'Kettengewehr', laser: 'Zwillingslaser', schrot: 'Schrotkanone', plasma: 'Plasmawerfer', turmkugel: 'Geschütz', bombe: 'Splitterbombe', feuer: 'Napalm' };
for (const s of SPECIALS) NAMES[s.id] = NAMES[s.id] || s.name;
