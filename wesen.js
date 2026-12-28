'use strict';
/* Was eigene Waffen zurücklassen und was danach von selbst weitermacht: Turm, Glibber, Krabbler,
   Schwarm, Wurm, Schleim, Sand, Wurzel. Alles läuft als Eintrag in Game.shots (k.pet = Art).
   Der Gastgeber rechnet, der Gast bekommt Ort und Tempo und führt die Bewegung dazwischen fort. */

Object.assign(Game.prototype, {
  /* Aussetzen am Einschlag. Jedes Geschoss setzt aus. Ist die Höchstzahl erreicht, weicht das älteste (eine Wurzel bleibt dann als Fels stehen) */
  hatch(h, x, y) {
    const kind = h.kind + '*', k = this.kinds[kind], R = Math.random; if (!k || this.jam) return; const have = this.num && this.num[kind + '/' + h.o] || 0; let free = Math.min(k.cap - have, LIVEPETS - (this.pets && this.pets[h.o] || 0)); const own = free < k.litter ? this.shots.filter(q => q.k.pet && q.o === h.o) : [], mine = own.filter(q => q.kind === kind); if (!mine.length) mine.push(...own);
    for (let i = 0; i < k.litter; i++) {
      if (free > 0) free--; else { const q = k.pet === 'sand' ? null : mine.shift();
        /* zu viele Körner unterwegs: Der Rest liegt sofort als Haufen da, damit jeder Treffer Sand hinterlässt */
        if (k.pet === 'sand') { this.emit(['D', rnd(x), rnd(y), rnd(Math.min(40, 4.4 * k.z * Math.sqrt(k.litter - i) + 1))]); return; }
        if (!q) return; this.emit(['R', q.id]); }
      const drop = k.pet === 'schleim' || k.pet === 'sand', still = k.pet === 'turm' && !i, a = R() * 6.283, v = still ? 0 : (drop ? 30 + R() * 110 : 40 + R() * 80);
      this.shoot(kind, h, x + (drop ? (R() - 0.5) * 10 : 0), y + (drop ? (R() - 0.5) * 10 : 0), Math.cos(a) * v, Math.sin(a) * v - (drop ? 30 : 20), k.life * (drop ? 0.75 + R() * 0.5 : 1));
    }
  },

  /* Ende eines Wesens: Krabbler knallen, große Glibber teilen sich */
  petEnd(h, shot) {
    const k = h.k, R = Math.random; if (h.dead) return;
    if (k.pet === 'krabbler') { this.boom(h.x, h.y, { ex: 9 + 7 * k.z, sr: 34 + 22 * k.z, sd: k.dmg, push: 0, fx: h.kind }, h.o, h.team, h.id, k.name); return; }
    this.emit(['X', rnd(h.x), rnd(h.y), 0, h.kind, h.id]);
    if (shot && k.pet === 'glibber' && !k.kid) for (let i = 0; i < 2; i++) this.shoot(h.kind + '+', h, h.x + (h.nx || 0) * 3, h.y + (h.ny || 0) * 3, (i ? 1 : -1) * (50 + R() * 50) + (h.nx || 0) * 60, -60 * R() + (h.ny || 0) * 60, Math.max(3, h.life - h.t));
  },

  /* nächster Gegner in Sichtweite, viermal je Sekunde neu gesucht */
  prey(h) {
    if (this.t > (h.look || 0)) { h.look = this.t + 0.22 + Math.random() * 0.1; const s = this.target(h.x, h.y, h.team, h.k.see, false); h.tg = s ? s.id : 0; }
    const s = h.tg && this.ship(h.tg); return s && s.alive && s.inv <= 0 ? s : null;
  },

  /* Weg durch die Höhle: gerade, wenn frei, sonst über das Wegenetz der Bots */
  route(h, s) {
    const w = this.world; if (!w.flow || w.los(h.x, h.y, s.x, s.y)) return [s.x, s.y];
    const R = this.routes || (this.routes = {}), r = R[s.id] || (R[s.id] = { t: -9, f: new Uint16Array(w.NW * w.NH) });
    if (this.t - r.t > 0.6) { r.t = this.t; w.updateNav(this.t); w.flow(s.x, s.y, r.f); }
    const f = r.f, NW = w.NW, i = h.x / NAV | 0, j = h.y / NAV | 0; let k = j * NW + i;
    if (!(f[k] < 65535)) { let b = 65535; for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { const z = (j + q) * NW + i + p; if (z >= 0 && z < f.length && f[z] < b) { b = f[z]; k = z; } } if (b === 65535) return [s.x, s.y]; }
    let to = k; for (let n = 0; n < 4; n++) { let b = to; for (const z of [to - 1, to + 1, to - NW, to + NW]) if (z >= 0 && z < f.length && f[z] < f[b]) b = z; if (b === to || n && !w.los(h.x, h.y, (b % NW) * NAV + 10, (b / NW | 0) * NAV + 10)) break; to = b; }
    return [(to % NW) * NAV + 10, (to / NW | 0) * NAV + 10];
  },

  /* Richtung weg vom Fels rund um einen Punkt */
  norm(x, y, R) {
    const w = this.world; let nx = 0, ny = 0, n = 0; for (let i = 0; i < 14; i++) if (w.solid(x + Game.cos[i] * R, y + Game.sin[i] * R)) { nx -= Game.cos[i]; ny -= Game.sin[i]; n++; }
    if (!n) return null; const l = Math.hypot(nx, ny); return l < 0.2 ? [0, -1] : [nx / l, ny / l];
  },

  /* Flug bis zum Aufprall. true = Fels getroffen */
  toss(h, g) {
    const w = this.world, wet = this.lv.liquid && h.y > w.liquidY; h.vy += GRAV * this.lv.g * g * 1.5 * DT; if (wet) { h.vx *= 1 - 2 * DT; h.vy *= 1 - 2 * DT; }
    const v = Math.hypot(h.vx, h.vy); if (v > 900) { h.vx *= 900 / v; h.vy *= 900 / v; } h.a = Math.atan2(h.vy, h.vx);
    for (let i = 0, n = Math.max(1, Math.ceil(v * DT / 4)); i < n; i++) { const x = h.x, y = h.y; h.x += h.vx * DT / n; h.y += h.vy * DT / n; if (w.solid(h.x, h.y)) { h.x = x; h.y = y; return true; } }
    return false;
  },
  cling(h) {
    const q = this.norm(h.x, h.y, h.k.r + 3) || this.norm(h.x, h.y, h.k.r + 9); if (!q) { h.vx *= -0.3; h.vy *= -0.3; return; }
    [h.nx, h.ny] = q; h.stuck = true; h.vx = h.vy = 0; h.a = Math.atan2(h.ny, h.nx); for (let i = 0; i < 1 + h.k.r / 1.5; i++) this.settle(h); /* große Wesen ganz herausheben */
  },
  /* Abstand zum Fels halten, damit nichts schwebt oder versinkt */
  settle(h) {
    const w = this.world, r = h.k.r; let d = 0; while (d < r + 7 && !w.solid(h.x - h.nx * d, h.y - h.ny * d)) d++; const e = clamp(d - r * 0.85, -1.6, 1.6), x = h.x - h.nx * e, y = h.y - h.ny * e;
    if (!w.solid(x, y)) { h.x = x; h.y = y; }
  },

  /* Auf jeder Oberfläche laufen, auch an Wand und Decke. v mit Vorzeichen: Laufrichtung */
  crawl(h, v) {
    const x = h.x, y = h.y, n = Math.max(1, Math.ceil(Math.abs(v) * DT / 2.6)); for (let i = 0; i < n && (h.stuck || !i); i++) this.creep(h, v, Math.abs(v) * DT / n);
    if (h.stuck) { h.vx = (h.x - x) / DT; h.vy = (h.y - y) / DT; }
  },
  creep(h, v, l) {
    const w = this.world, r = h.k.r, s = v < 0 ? -1 : 1, tx = -h.ny * s, ty = h.nx * s, ox = h.x, oy = h.y; let nx = h.nx, ny = h.ny;
    if (w.solid(h.x + tx * r, h.y + ty * r)) { nx -= tx * 0.22; ny -= ty * 0.22; } /* Wand voraus: hinaufdrehen */
    else { h.x += tx * l; h.y += ty * l; }
    const q = this.norm(h.x, h.y, r + 3) || this.norm(h.x - h.nx * 4, h.y - h.ny * 4, r + 5);
    if (!q) { h.stuck = false; h.vx = tx * Math.abs(v); h.vy = ty * Math.abs(v); return; }
    nx = nx * 0.72 + q[0] * 0.28; ny = ny * 0.72 + q[1] * 0.28; const m = Math.hypot(nx, ny) || 1; h.nx = nx / m; h.ny = ny / m; h.a = Math.atan2(h.ny, h.nx);
    if (w.solid(h.x, h.y)) { h.x = ox + h.nx * 0.8; h.y = oy + h.ny * 0.8; } this.settle(h);
  },

  /* Klebriges Zeug bremst das Schiff. Als Ereignis, weil der Gast sein Schiff selbst fliegt */
  goo(s, k) { if (this.t - (s.gooT ?? -9) > 0.25) { s.gooT = this.t; this.emit(['J', s.id, 0.45, k.own.c2]); } },
  bite(h, s, share = 1) { this.hurt(s, h.k.dmg * DT * share, h.o, h.k.name, h.x, h.y); },

  petStep(h) {
    const k = h.k, w = this.world, R = Math.random;
    if (!this.host) { /* Gast: Bewegung fortführen, bis neue Daten kommen */
      if (h.t > h.life + 2) { this.drop(h.id); return; }
      const s = k.pet === 'glibber' && h.g ? this.ship(h.g) : null; if (s && s.alive) { h.x = s.x + s.ex + (h.id % 2 ? 5 : -5); h.y = s.y + s.ey + 4; } else { h.x += h.vx * DT; h.y += h.vy * DT; }
      return;
    }
    if (h.t > h.life) { if (k.pet === 'krabbler' || k.pet === 'turm') this.petEnd(h); else this.emit(['R', h.id]); return; }
    if (this.lv.liquid === 'lava' && h.y > w.liquidY) { this.emit(['X', rnd(h.x), rnd(h.y), 0, h.kind, h.id]); return; }
    /* verschüttet */
    if (k.pet !== 'wurm' && k.pet !== 'wucher' && w.solid(h.x, h.y)) { h.bury = (h.bury || 0) + DT; h.y -= 40 * DT; if (h.bury > 1.2) this.emit(['X', rnd(h.x), rnd(h.y), 0, h.kind, h.id]); return; } h.bury = 0;
    this['pet_' + k.pet](h, k, w, R);
  },

  pet_turm(h, k, w, R) {
    if (!h.stuck) { if (h.t < 0.05 && this.norm(h.x, h.y, k.r + 6) || this.toss(h, 0.9)) { this.cling(h); h.g = h.a; } return; }
    if (!this.norm(h.x, h.y, k.r + 5)) { h.stuck = false; return; }
    h.cd -= DT; const o = this.target(h.x, h.y, h.team, k.see, true); if (!o) return;
    const x = h.x + h.nx * 3, y = h.y + h.ny * 3, d = Math.hypot(o.x - x, o.y - y), g = Math.atan2(o.y + o.vy * d / 560 - y, o.x + o.vx * d / 560 - x); h.g += clamp(angDiff(g, h.g), -5 * DT, 5 * DT);
    if (h.cd <= 0 && h.t > 0.6 && !this.jam && this.live[h.o] >= LIVE) h.cd = 0.1; else if (h.cd <= 0 && h.t > 0.6 && !this.jam && Math.abs(angDiff(g, h.g)) < 0.15) { h.cd = k.beat + (h.cd > -DT ? h.cd : 0); const a = h.g + (R() - 0.5) * 0.12; this.shoot(h.kind.slice(0, -1) + '!', h, x + Math.cos(a) * 11 * k.z, y + Math.sin(a) * 11 * k.z, Math.cos(a) * 560, Math.sin(a) * 560); }
  },

  /* Laufrichtung zum Ziel wählen, ab und zu zufällig, damit nichts in einer Mulde hängen bleibt */
  way(h, o, R) {
    h.turn = (h.turn || 0) - DT; if (h.turn > 0 && h.dir) return h.dir; h.turn = 0.35 + R() * 0.5; if (!h.dir) h.dir = R() < 0.5 ? -1 : 1;
    if (!o) { if (R() < 0.12) h.dir *= -1; return h.dir; } const [x, y] = this.route(h, o), q = (x - h.x) * -h.ny + (y - h.y) * h.nx;
    if (R() < 0.08) h.turn = 1.2; else if (Math.abs(q) > 6) h.dir = q > 0 ? 1 : -1; return h.dir;
  },
  /* Sprung auf das Ziel, mit Vorhalt für Schwerkraft und Flug */
  leap(h, o, v, g) { const d = Math.hypot(o.x - h.x, o.y - h.y), t = d / v; h.stuck = false; h.x += h.nx * 2; h.y += h.ny * 2; h.vx = (o.x + o.vx * t * 0.8 - h.x) / t; h.vy = (o.y + o.vy * t * 0.8 - h.y) / t - GRAV * this.lv.g * g * 0.75 * t; h.cd = 1; },

  pet_glibber(h, k, w, R) {
    h.cd -= DT; const o = this.prey(h);
    if (h.g) { /* klebt am Schiff */
      const s = this.ship(h.g); h.bt = (h.bt || 0) + DT;
      if (!s || !s.alive || s.inv > 0 || h.bt > 2.4) { h.g = 0; h.bt = 0; h.cd = 1.6; const a = R() * 6.283; h.vx = Math.cos(a) * 90; h.vy = Math.sin(a) * 90 - 40; return; }
      h.x = s.x + s.ex + (h.id % 2 ? 5 : -5); h.y = s.y + s.ey + 4; h.vx = s.vx; h.vy = s.vy; this.bite(h, s); this.goo(s, k); return;
    }
    if (h.cd <= 0.8) for (const s of this.ships) if (s.alive && s.team !== h.team && s.inv <= 0 && Math.hypot(s.x - h.x, s.y - h.y) < s.r + k.r + 2) { h.g = s.id; h.bt = 0; h.stuck = false; return; }
    if (!h.stuck) { if (this.toss(h, 0.55)) this.cling(h); return; }
    if (o && h.cd <= 0 && h.t > 0.4 && Math.hypot(o.x - h.x, o.y - h.y) < Math.min(k.see, 95 + k.v * 0.75) && w.los(h.x + h.nx * 3, h.y + h.ny * 3, o.x, o.y)) { this.leap(h, o, 150 + k.v * 1.1, 0.55); return; }
    /* ruckweise: strecken, zusammenziehen */
    this.crawl(h, this.way(h, o, R) * k.v * (o ? 1 : 0.45) * (0.55 + 0.9 * Math.max(0, Math.sin(h.t * 7 + h.ph))));
  },

  pet_krabbler(h, k, w, R) {
    h.cd -= DT; const o = this.prey(h), d = o ? Math.hypot(o.x - h.x, o.y - h.y) : 1e9;
    if (h.t > 0.5 && o && d < o.r + 15 + 8 * k.z && w.los(h.x + (h.nx || 0) * 3, h.y + (h.ny || 0) * 3, o.x, o.y)) { this.petEnd(h); return; }
    if (!h.stuck) { if (this.toss(h, 0.8)) this.cling(h); return; }
    if (o && h.cd <= 0 && h.t > 0.6 && d < 60 + k.v * 0.45 && w.los(h.x + h.nx * 3, h.y + h.ny * 3, o.x, o.y)) { this.leap(h, o, 170 + k.v * 0.8, 0.8); h.cd = 1.4; return; }
    this.crawl(h, this.way(h, o, R) * k.v * (o ? 1 : 0.4));
  },

  pet_schwarm(h, k, w, R) {
    const o = this.prey(h), me = this.ship(h.o); let x, y, v = k.v;
    if (o) [x, y] = this.route(h, o); else if (me && me.alive) { const a = h.t * 1.7 + h.ph; [x, y] = this.route(h, me); if (Math.hypot(me.x - h.x, me.y - h.y) < 130) { x = me.x + Math.cos(a) * 46; y = me.y + Math.sin(a) * 34; } v = Math.max(v, 110); } else { x = h.x; y = h.y; }
    const dx = x - h.x, dy = y - h.y, d = Math.hypot(dx, dy) || 1, m = Math.min(v, d * 4); let ax = (dx / d * m - h.vx) * 3.6 + Math.sin(h.t * 5 + h.ph) * 70, ay = (dy / d * m - h.vy) * 3.6 + Math.cos(h.t * 4.1 + h.ph) * 70;
    for (let i = 0; i < 14; i += 2) if (w.solid(h.x + Game.cos[i] * 13, h.y + Game.sin[i] * 13)) { ax -= Game.cos[i] * 150; ay -= Game.sin[i] * 150; }
    for (const q of this.kin[h.kind + '/' + h.o] || []) if (q !== h) { const a = h.x - q.x, b = h.y - q.y, l = a * a + b * b; if (l < 260) { ax += a * 9; ay += b * 9; } }
    h.vx += ax * DT; h.vy += ay * DT; for (let i = 0, n = Math.ceil(Math.hypot(h.vx, h.vy) * DT / 4) || 1; i < n; i++) { const nx = h.x + h.vx * DT / n, ny = h.y + h.vy * DT / n; if (!w.solid(nx, h.y)) h.x = nx; else h.vx *= -0.6; if (!w.solid(h.x, ny)) h.y = ny; else h.vy *= -0.6; } h.a = Math.atan2(h.vy, h.vx);
    for (const s of this.ships) if (s.alive && s.team !== h.team && Math.hypot(s.x - h.x, s.y - h.y) < s.r + 9 * k.z) { this.bite(h, s); break; }
  },

  pet_wurm(h, k, w, R) {
    const o = this.prey(h), inn = w.solid(h.x, h.y), hard = isHard(w.solid(h.x + Math.cos(h.a) * (k.r + 6), h.y + Math.sin(h.a) * (k.r + 6)));
    if (h.t < 0.1) h.a = o ? Math.atan2(o.y - h.y, o.x - h.x) : h.a;
    if (hard) { if (!h.dir) h.dir = R() < 0.5 ? -1 : 1; h.a += h.dir * 5 * DT; } else { h.dir = 0; if (o) { const m = (Math.hypot(o.x - h.x, o.y - h.y) < 90 ? 8 : 4) * Math.max(1, k.v / 130); h.a += clamp(angDiff(Math.atan2(o.y - h.y, o.x - h.x), h.a), -m * DT, m * DT); } else h.a += (Math.sin(h.t * 1.3 + h.ph) * 1.2 + (inn ? 0 : angDiff(Math.PI / 2, h.a) * 0.8)) * DT; h.a += Math.sin(h.t * 9 + h.ph) * 1.6 * DT; }
    /* hat er zugebissen, bleibt er kurz dran */
    h.cd -= DT; const at = o && h.cd <= 0 && Math.hypot(o.x - h.x, o.y - h.y) < o.r + k.r + 3; if (at && (h.bt = (h.bt || 0) + DT) > 1.6) { h.bt = 0; h.cd = 0.9; }
    const v = at ? Math.max(20, Math.hypot(o.vx, o.vy) * 0.96) : k.v * (inn ? 1 : 1.25), x = h.x + Math.cos(h.a) * v * DT, y = h.y + Math.sin(h.a) * v * DT; h.vx = h.vy = 0; if (!isHard(w.solid(x, y))) { h.vx = Math.cos(h.a) * v; h.vy = Math.sin(h.a) * v; h.x = x; h.y = y; }
    if (h.t - (h.dg ?? -1) > 5 / Math.max(40, v) && this.norm(h.x, h.y, k.r)) { h.dg = h.t; this.emit(['C', rnd(h.x), rnd(h.y), rnd(k.r + 2)]); }
    for (const s of this.ships) if (s.alive && s.team !== h.team && Math.hypot(s.x - h.x, s.y - h.y) < s.r + k.r + 2) { this.bite(h, s); break; }
  },

  pet_schleim(h, k, w, R) {
    for (const s of this.ships) if (s.alive && s.team !== h.team && Math.hypot(s.x - h.x, s.y - h.y) < s.r + k.r + 2) { if (s.ooze !== this.t) { s.ooze = this.t; this.bite(h, s); } if (s.inv <= 0) this.goo(s, k); break; } /* viele Tropfen ätzen nicht mehrfach */
    if (!h.stuck) { if (this.toss(h, 0.8)) { this.cling(h); h.hang = 0; } return; }
    if (h.ny > 0.45) { h.hang = (h.hang || 0) + DT; if (h.hang > 0.7 + h.ph % 1.4) { h.stuck = false; h.x += h.nx * 2; h.y += h.ny * 2; h.vx = 0; h.vy = 12; return; } } /* tropft von der Decke */
    /* fließt bergab, auf ebenem Grund breiten sich die Tropfen aus */
    let v = Math.abs(h.nx) > 0.12 ? h.nx * k.v : 0; if (h.ny > 0) v = -v;
    if (h.ny < -0.6) { let p = 0; for (const q of this.kin[h.kind + '/' + h.o] || []) if (q !== h && q.stuck) { const a = h.x - q.x, b = h.y - q.y, l = a * a + b * b, m = k.r * 1.5; if (l < m * m) p += (a || (h.id > q.id ? 1 : -1)) > 0 ? 1 : -1; } v += clamp(p, -2, 2) * k.v * 0.35; }
    if (Math.abs(v) > 1.5) this.crawl(h, v); else { h.vx = h.vy = 0; if (!this.norm(h.x, h.y, k.r + 4)) h.stuck = false; }
  },

  pet_sand(h, k, w, R) {
    if (!h.hit) for (const s of this.ships) if (s.alive && s.team !== h.team && Math.hypot(s.x - h.x, s.y - h.y) < s.r + k.r) { h.hit = 1; this.hurt(s, k.dmg, h.o, k.name, h.x, h.y); if (s.inv <= 0) this.emit(['I', s.id, rnd(h.vx * 0.08), 7]); break; }
    if (!h.stuck) { if (this.toss(h, 1)) { this.cling(h); h.rest = 0; } return; }
    if (h.ny > -0.25) { h.stuck = false; h.x += h.nx * 2; h.y += h.ny * 2; h.vx = h.nx * 25; h.vy = 10; return; } /* rutscht von Wand und Decke ab */
    const s = Math.abs(h.nx); h.slide = (h.slide || 0) + DT;
    if (s > 0.3 && h.slide < 4) { this.crawl(h, h.nx * 190); return; }
    h.vx = h.vy = 0; if ((h.rest += DT) > 0.12) { this.emit(['R', h.id]); this.emit(['D', rnd(h.x), rnd(h.y + 1), rnd(4.6 * k.z + 1)]); }
  },

  pet_wucher(h, k, w, R) {
    const o = this.prey(h); let want = h.a;
    /* erst aus dem Fels heraus, dann zum Gegner. Jede Wurzel nimmt einen etwas anderen Weg, sonst sehen mehrere wie eine aus */
    if (h.off == null) { const q = this.norm(h.x, h.y, 12); h.off = (R() - 0.5) * 2.2; h.a = (q ? Math.atan2(q[1], q[0]) : o ? Math.atan2(o.y - h.y, o.x - h.x) : -1.57) + h.off; }
    else if (o && h.t > 0.25) { const [x, y] = this.route(h, o); want = Math.atan2(y - h.y, x - h.x) + h.off * clamp((Math.hypot(o.x - h.x, o.y - h.y) - 50) / 130, 0, 1); }
    const hard = isHard(w.solid(h.x + Math.cos(h.a) * 12, h.y + Math.sin(h.a) * 12)); h.a += (hard ? 5 : clamp(angDiff(want, h.a) * 3, -4.5, 4.5) * Math.max(1, k.v / 110) + Math.sin(h.t * 6 + h.ph) * 2.2) * DT;
    const at = o && Math.hypot(o.x - h.x, o.y - h.y) < o.r + k.r + 2, v = at ? Math.max(15, Math.hypot(o.vx, o.vy) * 0.9) : k.v, x = h.x + Math.cos(h.a) * v * DT, y = h.y + Math.sin(h.a) * v * DT; h.vx = h.vy = 0; if (!isHard(w.solid(x, y))) { h.vx = Math.cos(h.a) * v; h.vy = Math.sin(h.a) * v; h.x = x; h.y = y; } /* am Schiff schlingt sie sich fest */
    const far = (h.x - (h.lx ?? 1e9)) ** 2 + (h.y - (h.ly ?? 1e9)) ** 2, r = (4.5 + 2.5 * (1 - h.t / h.life)) * k.z;
    /* baut hinter der Spitze, nie auf ein Schiff */
    if (far > r * r * 0.8) { const bx = h.x - Math.cos(h.a) * (r + 3), by = h.y - Math.sin(h.a) * (r + 3); h.lx = h.x; h.ly = h.y; if (!w.solid(bx, by) && !this.ships.some(s => s.alive && Math.hypot(s.x - bx, s.y - by) < s.r + r)) this.emit(['D', rnd(bx), rnd(by), rnd(r)]); }
    h.cd -= DT; if (h.t > 0.6 && h.cd <= 0) { h.cd = 0.8 + R(); const n = this.num[h.kind + '/' + h.o]; if (n < k.cap && this.pets[h.o] < LIVEPETS && !this.jam && h.life - h.t > 1 && R() < 0.55) { const a = h.a + (R() < 0.5 ? -1 : 1) * (0.7 + R() * 0.5); this.shoot(h.kind, h, h.x, h.y, Math.cos(a) * k.v, Math.sin(a) * k.v, (h.life - h.t) * 0.7); } }
    for (const s of this.ships) if (s.alive && s.team !== h.team && Math.hypot(s.x - h.x, s.y - h.y) < s.r + k.r + 3) { this.bite(h, s); if (s.inv <= 0) this.goo(s, k); break; }
  }
});

/* ---------- Bild ---------- */
/* Eintrag einer eigenen Waffe zeichnen: Geschoss oder Wesen. col = Farbe des Besitzers */
function drawOwn(v, c, G, h, t, dt) {
  const k = h.k; if (!k.pet) { const lite = G.shots.length > 150; if (!lite) drawTrail(v, c, k, h, dt); c.save(); c.translate(h.x, h.y); c.rotate(h.a); drawGun(c, k, h, t, lite); c.restore(); return; }
  const o = G.ship(h.o), old = h.life - h.t, q = c.globalAlpha; if (old < 1) c.globalAlpha = q * clamp(old, 0.15, 1); drawPet(c, k, h, t, o ? COLORS[o.col] : '#ff5a5a', G); c.globalAlpha = q;
  if (k.pet === 'wucher' && Math.random() < dt * 14) v.add(2, h.x, h.y, (Math.random() - 0.5) * 50, -20, 0.6, 2.4, k.own.c2, 90);
  if (k.pet === 'wurm' && Math.random() < dt * 22 && G.world.solid(h.x + Math.cos(h.a) * 9, h.y + Math.sin(h.a) * 9)) v.add(2, h.x, h.y, (Math.random() - 0.5) * 110, -40 - Math.random() * 60, 0.6, 2.2, G.lv.rock[1], 300);
}

function drawPet(c, k, h, t, col, G) {
  const g = k.own, z = k.z, c1 = g.c1, c2 = g.c2, dk = shade(c2, -0.45), li = shade(c2, 0.45), C = (x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }, ph = h.ph || 0;
  const lamp = (x, y, r) => { c.globalCompositeOperation = 'lighter'; dot(c, col, x, y, r); c.globalCompositeOperation = 'source-over'; };
  const eyes = (x, y, r, a) => { for (const s of [-1, 1]) { C(x + s * r * 1.25, y, r, '#fff'); C(x + s * r * 1.25 + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, r * 0.52, '#1d1420'); } };
  c.save(); c.translate(h.x, h.y);
  switch (k.pet) {
    case 'turm': {
      c.rotate(h.a); c.scale(z, z); c.fillStyle = dk; c.beginPath(); c.moveTo(-9, -9); c.lineTo(-2, -6); c.lineTo(-2, 6); c.lineTo(-9, 9); c.fill(); C(0, 0, 6.2, shade(c1, -0.35)); C(-0.6, -0.8, 5, c1);
      c.save(); c.rotate((h.stuck ? h.g ?? h.a : h.a) - h.a); c.fillStyle = shade(c1, -0.5); c.fillRect(2, -2.4, 12, 4.8); c.fillStyle = c1; c.fillRect(2, -2.4, 12, 1.7); c.fillStyle = c2; c.fillRect(12, -2.9, 2.6, 5.8); c.restore(); C(0, 0, 2.6, col); lamp(0, 0, 7); break;
    }
    case 'glibber': {
      const on = !!h.g && !h.stuck, up = h.stuck ? h.a + Math.PI / 2 : on ? 0 : h.a + Math.PI / 2, sq = Math.sin(t * 9 + ph), w = k.r * (h.stuck ? 1.35 + sq * 0.18 : on ? 1.3 + sq * 0.12 : 0.85), q = k.r * (h.stuck ? 1.5 - sq * 0.22 : on ? 1.2 : 1.7);
      c.rotate(up); const b = h.stuck ? k.r * 0.9 : k.r * 0.7; c.globalCompositeOperation = 'lighter'; dot(c, c2, 0, 0, k.r * 2.3); c.globalCompositeOperation = 'source-over';
      const a = c.globalAlpha; c.globalAlpha = a * 0.88; c.fillStyle = c2; c.strokeStyle = dk; c.lineWidth = 1; c.beginPath(); c.moveTo(-w, b); c.bezierCurveTo(-w * 1.15, b - q * 0.9, -w * 0.55, b - q * 1.35, 0, b - q * 1.35); c.bezierCurveTo(w * 0.55, b - q * 1.35, w * 1.15, b - q * 0.9, w, b); c.quadraticCurveTo(w * 0.5, b + (h.stuck ? 1.4 : 4), 0, b + (h.stuck ? 0.4 : 1)); c.quadraticCurveTo(-w * 0.5, b + (h.stuck ? 1.4 : 4), -w, b); c.fill(); c.stroke(); c.globalAlpha = a;
      c.fillStyle = li; c.beginPath(); c.ellipse(-w * 0.35, b - q * 0.98, w * 0.26, q * 0.12, -0.5, 0, 7); c.fill(); C(w * 0.3, b - q * 0.3, k.r * 0.16, li); C(-w * 0.1, b - q * 0.18, k.r * 0.1, li);
      eyes(0, b - q * 0.66, k.r * 0.27, Math.atan2(h.vy, h.vx) - up); lamp(0, b - q * 1.3, k.r * 0.6); break;
    }
    case 'krabbler': {
      const up = h.a + Math.PI / 2, s = -Math.sin(h.a) * h.vx + Math.cos(h.a) * h.vy < 0 ? -1 : 1, run = h.stuck ? Math.min(1, Math.hypot(h.vx, h.vy) / 25) : 1; c.rotate(up); c.scale(z * s, z); c.strokeStyle = dk; c.lineWidth = 1.7; c.lineCap = 'round';
      for (let i = 0; i < 6; i++) { const q = i < 3 ? -1 : 1, n = i % 3, f = Math.sin(t * 26 + ph + i * 2.1) * 2.4 * run; c.beginPath(); c.moveTo(q * (1.5 + n), 1.5); c.lineTo(q * (4 + n * 2.4) + f * 0.4, -2.6 + n * 0.6); c.lineTo(q * (4.4 + n * 3) + f, 5.4); c.stroke(); }
      C(0, 0, 5.4, shade(c1, -0.3)); c.fillStyle = c1; c.beginPath(); c.arc(0, 0, 5.4, Math.PI, 0); c.fill(); c.fillStyle = c2; c.fillRect(-5.4, -0.8, 10.8, 1.8); C(5, -1.4, 1.7, '#fff'); C(5.5, -1.4, 0.9, '#1d1420'); C(0, -5.6, 1.6, col); if (t * 3 % 1 < 0.5) lamp(0, -5.6, 7); break;
    }
    case 'schwarm': {
      const n = 11; for (let i = 0; i < n; i++) { const a = t * (3.1 + i % 4 * 0.9) * (i % 2 ? 1 : -1) + i * 2.4 + ph, d = (3 + i * 1.05 + Math.sin(t * 7 + i) * 2.5) * z, x = Math.cos(a) * d, y = Math.sin(a * 1.27 + i) * d * 0.8, f = Math.sin(t * 90 + i) > 0 ? 1.9 : 0.8; c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(x - f, y - 1.9, f * 2, 1.1); C(x, y, 1.45 * Math.sqrt(z), i % 3 ? c2 : c1); }
      c.globalCompositeOperation = 'lighter'; const a = c.globalAlpha; c.globalAlpha = a * 0.35; dot(c, c2, 0, 0, 19 * z); c.globalAlpha = a; c.globalCompositeOperation = 'source-over'; lamp(0, 0, 4); break;
    }
    case 'wurm': {
      const q = h.tr || (h.tr = []), n = q.length; if (!n || Math.hypot(q[n - 1][0] - h.x, q[n - 1][1] - h.y) > k.r * 0.5) q.push([h.x, h.y]); if (q.length > 14) q.shift(); c.translate(-h.x, -h.y);
      for (let i = 0; i < q.length; i++) { const f = 0.35 + 0.65 * i / 14; C(q[i][0], q[i][1], k.r * f + 0.8, dk); C(q[i][0], q[i][1], k.r * f, i % 2 ? c2 : li); }
      c.translate(h.x, h.y); c.rotate(h.a); C(0, 0, k.r + 1.4, dk); C(0, 0, k.r + 0.6, c1); const m = 0.5 + Math.sin(t * 14 + ph) * 0.35; c.fillStyle = '#1d1420'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, k.r + 1, -m, m); c.fill(); c.fillStyle = '#fff'; for (const s of [-1, 1]) { c.save(); c.rotate(m * s); c.beginPath(); c.moveTo(k.r * 0.4, 0); c.lineTo(k.r + 1, 0); c.lineTo(k.r * 0.8, -s * k.r * 0.4); c.fill(); c.restore(); } C(-k.r * 0.2, -k.r * 0.55, 1.3 * z, col); break;
    }
    case 'schleim': {
      const st = h.stuck, w = k.r * (st ? 1.55 : 0.85), q = k.r * (st ? 0.8 : 1.15), s = 1 + Math.sin(t * 4 + ph) * 0.07; c.globalCompositeOperation = 'lighter'; const a = c.globalAlpha; c.globalAlpha = a * 0.6; dot(c, c2, 0, 0, k.r * 2.2); c.globalAlpha = a * 0.92; c.globalCompositeOperation = 'source-over';
      c.rotate(st ? h.a + Math.PI / 2 : h.a - Math.PI / 2); if (st) c.translate(0, k.r * 0.5); c.fillStyle = c2; c.beginPath(); if (st) c.ellipse(0, 0, w * s, q / s, 0, 0, 7); else { c.moveTo(0, -q * 1.9); c.quadraticCurveTo(w * 1.3, 0, 0, q); c.quadraticCurveTo(-w * 1.3, 0, 0, -q * 1.9); } c.fill();
      c.globalAlpha = a * 0.8; c.fillStyle = li; c.beginPath(); c.ellipse(-w * 0.3, -q * 0.35, w * 0.3, q * 0.2, -0.3, 0, 7); c.fill(); if (h.id % 3 === 0) C(w * 0.4, 0, k.r * 0.18 * (1 + Math.sin(t * 3 + ph) * 0.5), li); c.globalAlpha = a; if (h.id % 4 === 0) lamp(0, -q * 0.4, k.r * 0.8); break;
    }
    case 'sand': { c.rotate(h.id + h.t * (h.stuck ? 0 : 6)); const r = k.r * 0.95, R = G.lv.rock; for (let i = 0; i < 5; i++) { const a = i * 1.257 + ph; C(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * (0.45 + (i * 7 + h.id) % 3 * 0.1), R[1 + (i + h.id) % 2]); } C(0, 0, r * 0.5, i3(R, h.id)); break; }
    case 'wucher': {
      const q = h.tr || (h.tr = []), n = q.length; if (!n || Math.hypot(q[n - 1][0] - h.x, q[n - 1][1] - h.y) > 4) q.push([h.x, h.y]); if (q.length > 26) q.shift(); c.translate(-h.x, -h.y); c.lineCap = 'round';
      if (q.length > 1) for (const [f, l] of [[dk, 5], [c2, 2.6]]) { c.strokeStyle = f; c.lineWidth = l * z; c.beginPath(); c.moveTo(q[0][0], q[0][1]); for (const p of q) c.lineTo(p[0], p[1]); c.lineTo(h.x, h.y); c.stroke(); }
      for (let i = 2; i < q.length; i += 5) { const a = (i % 2 ? 1 : -1) * 1.1 + Math.atan2(q[i][1] - q[i - 1][1], q[i][0] - q[i - 1][0]); c.fillStyle = i % 3 ? c2 : li; c.beginPath(); c.ellipse(q[i][0] + Math.cos(a) * 5 * z, q[i][1] + Math.sin(a) * 5 * z, 4.4 * z, 1.9 * z, a, 0, 7); c.fill(); }
      c.translate(h.x, h.y); c.rotate(h.a); C(0, 0, 4.4 * z, dk); c.fillStyle = c1; c.beginPath(); c.moveTo(9 * z, 0); c.quadraticCurveTo(1, -6 * z, -2 * z, 0); c.quadraticCurveTo(1, 6 * z, 9 * z, 0); c.fill(); lamp(2, 0, 9 * z); break;
    }
  }
  c.restore();
}
const i3 = (l, i) => l[i % 3];
