'use strict';
/* Zusammenhängende Massen: Schleim und Schaum.
   Schleim: Teilchen, die sich auf Abstand halten, aber zusammenkleben (Dichteausgleich nach Clavet), zäh aneinander
   reiben und am Fels haften. Gezeichnet wird nur die gemeinsame Haut um alle Teilchen (Höhenlinie eines weichen Feldes).
   Dadurch entstehen Tropfen, Fäden und Pfützen von selbst, ohne dass man sie einzeln programmieren muss.
   Schaum: ruhende Blasen, die sich an freien Stellen vermehren, bis die größte Masse erreicht ist. */

const PAIRS = 40000, PA = new Int16Array(PAIRS), PB = new Int16Array(PAIRS), PQ = new Float32Array(PAIRS), PX = new Float32Array(PAIRS), PY = new Float32Array(PAIRS);

Object.assign(Game.prototype, {
  /* Ein Schritt für allen Schleim einer Waffe */
  ooze(L) {
    L = L.filter(h => !h.dead).sort((a, b) => a.x - b.x); /* nach x sortiert: Nachbarn stehen nah beieinander, auch bei Hunderten schnell */ const N = L.length; if (!N) return;
    const w = this.world, k = L[0].k, r = k.r, H = r * 3, tough = k.thick, g = GRAV * this.lv.g * 1.7, glide = g / k.v, R = Math.random; let n = 0;
    for (const h of L) { h.vy += g * DT * (h.hold2 ? 0.12 : 1); if (this.lv.liquid && h.y > w.liquidY) { h.vx *= 1 - 2 * DT; h.vy = h.vy * (1 - 2 * DT) - g * 0.6 * DT; } h.rho = h.near = h.sq = h.ux = h.uy = 0; }
    for (let i = 0; i < N; i++) { const a = L[i]; for (let j = i + 1; j < N; j++) { const b = L[j], x = b.x - a.x; if (x > H) break; const y = b.y - a.y; if (y > H || y < -H) continue; const l = x * x + y * y; if (l >= H * H || n >= PAIRS) continue; const d = Math.sqrt(l) || 0.01; PA[n] = i; PB[n] = j; PQ[n] = 1 - d / H; PX[n] = l ? x / d : R() - 0.5; PY[n] = l ? y / d : R() - 0.5; n++; } }
    /* Zähigkeit: Nachbarn gleichen ihr Tempo an */
    for (let p = 0; p < n; p++) { const a = L[PA[p]], b = L[PB[p]], q = PQ[p], x = (b.vx - a.vx) * q, y = (b.vy - a.vy) * q; a.ux += x; a.uy += y; b.ux -= x; b.uy -= y; a.sq += q; b.sq += q; }
    const mix = 0.12 + 0.75 * tough; for (const h of L) { const f = mix / Math.max(1.2, h.sq); h.vx += h.ux * f; h.vy += h.uy * f; h.ox = h.x; h.oy = h.y; h.x += h.vx * DT; h.y += h.vy * DT; h.gx = h.x; h.gy = h.y; }
    /* Dichte: zu dicht schiebt auseinander, zu dünn zieht zusammen */
    for (let p = 0; p < n; p++) { const a = L[PA[p]], b = L[PB[p]], q = PQ[p], s = q * q; a.rho += s; b.rho += s; a.near += s * q; b.near += s * q; }
    const K = 0.05 * r, KN = 0.16 * r, pull = -(0.5 + 1.6 * tough); for (const h of L) { h.p = K * Math.max(pull, h.rho - 2.3); h.pn = KN * h.near; }
    for (let p = 0; p < n; p++) { const a = L[PA[p]], b = L[PB[p]], q = PQ[p], D = clamp((a.p + b.p) * q + (a.pn + b.pn) * q * q, -1.2, 1.2) * 0.5; a.x -= PX[p] * D; a.y -= PY[p] * D; b.x += PX[p] * D; b.y += PY[p] * D; }
    /* Fels: nicht hinein, daran entlang, an Decke und Wand haften */
    for (const h of L) {
      let x = h.ox, y = h.oy, dx = h.x - x, dy = h.y - y, hit = false; const d = Math.hypot(dx, dy), m = Math.max(1, Math.ceil(d / 2.5)); if (d > 9) { dx *= 9 / d; dy *= 9 / d; }
      const rx = h.x - h.gx, ry = h.y - h.gy; /* Verschiebung durch die Nachbarn: nur ein kleiner Teil wird zu Schwung, sonst spritzt die Masse auseinander */
      for (let i = 0; i < m; i++) { const X = x + dx / m, Y = y + dy / m; if (!w.solid(X, Y)) { x = X; y = Y; continue; } hit = true; if (!w.solid(X, y)) x = X; else if (!w.solid(x, Y)) y = Y; else break; }
      h.x = x; h.y = y; if (hit) { h.vx = (x - h.ox) / DT * 0.6; h.vy = (y - h.oy) / DT * 0.6; } else { h.vx += rx * 9; h.vy += ry * 9; } const q = this.norm(x, y, r * 1.15); h.stuck = !!q; h.hold2 = false;
      if (q) {
        const [a, b] = q, v = h.vx * a + h.vy * b; if (v < 0) { h.vx -= v * a; h.vy -= v * b; }
        const f = Math.max(0, 1 - glide * DT * (1 + tough)); h.vx *= f; h.vy *= f; if (w.solid(x - a * r * 0.4, y - b * r * 0.4)) { h.x += a * 0.3; h.y += b * 0.3; }
        /* Decke: Der Rand hält sich fest, bis genug Masse zieht. Wand: leichter Zug zum Fels */
        if (b > 0.35) { h.hang = (h.hang || 0) + DT; if (h.hang < 0.5 + 2.6 * tough + (h.id % 7) * 0.25) { h.hold2 = true; const u = h.vx * a + h.vy * b; if (u > -8) { h.vx -= (u + 8) * a * 0.5; h.vy -= (u + 8) * b * 0.5; } } } else { h.hang = 0; h.vx -= a * 14 * DT; h.vy -= b * 14 * DT; }
        if (Math.abs(h.vx) + Math.abs(h.vy) < 1 + 4 * tough && b < -0.5) { h.vx *= 0.6; h.vy *= 0.6; } /* zäher Schleim bleibt liegen */
      } else h.hang = Math.max(0, (h.hang || 0) - DT);
      h.a = Math.atan2(h.vy, h.vx);
    }
  },
  pet_schleim(h, k) {
    for (const s of this.ships) if (s.alive && s.team !== h.team && Math.hypot(s.x - h.x, s.y - h.y) < s.r + k.r + 1) {
      if (s.ooze !== this.t) { s.ooze = this.t; this.bite(h, s); } if (s.inv <= 0) this.goo(s, k); /* viel Schleim auf einmal ätzt nicht mehrfach */
      h.vx += (s.vx - h.vx) * 0.12; h.vy += (s.vy - h.vy) * 0.12; break; /* bleibt am Schiff hängen und zieht Fäden */
    }
  },

  /* Schaum: Keim fällt bis zum Fels, dann vermehrt er sich */
  /* Blasen je Schaumberg, einmal je Schritt gezählt */
  nests(key, L) { const C = this.nestC || (this.nestC = {}), c = C[key]; if (c && c.t === this.t) return c; const n = {}; let big = 0; for (const q of L) if (!q.dead && q.nest) { const m = n[q.nest] = (n[q.nest] || 0) + 1; if (m > (n[big] || 0)) big = q.nest; } return C[key] = { t: this.t, n, big }; },
  pet_schaum(h, k, w, R) {
    if (!h.stuck) { if (h.t < 0.05 && this.norm(h.x, h.y, k.r + 7) || this.toss(h, 0.9)) { h.stuck = true; h.st = h.t; h.vx = h.vy = 0; h.nest = h.id; h.end = this.t + h.life - h.t; h.cd = 0.15; } return; }
    if (w.solid(h.x, h.y)) { this.emit(['R', h.id]); return; }
    for (const s of this.ships) if (s.alive && s.team !== h.team && Math.hypot(s.x - h.x, s.y - h.y) < s.r + k.r * 0.8) { if (s.foam !== this.t) { s.foam = this.t; this.bite(h, s); } if (s.inv <= 0) this.goo(s, k); break; }
    if ((h.cd -= DT) > 0 || this.jam || h.life - h.t < 1.3) return;
    const key = h.kind + '/' + h.o, L = this.kin[key] || [], gap = k.r * 1.42, wait = gap / k.v; const N = this.nests(key, L), own = N.n[h.nest] || 1; const slow = wait * (1 + Math.sqrt(own) * 1.4); h.cd = slow * (0.6 + R() * 0.8); /* der Rand schiebt sich vor, je größer, desto gemächlicher */
    let free = this.num[key] < k.cap && (this.mass[h.o] || 0) < MASSMAX, victim = null;
    if (!free) { /* voll: Ein kleiner Schaum darf noch wachsen, dafür schrumpft der größte */
      const c = N.n, big = N.big; if (big === h.nest || c[h.nest] + 1 >= c[big]) { /* ausgewachsen: Er kriecht auf den Gegner zu, hinten fällt er zusammen */
        h.cd = 0.5 + R() * 0.6; const e = R() < 0.12 && this.prey(h); if (!e) return; const dh = Math.hypot(e.x - h.x, e.y - h.y); let far = dh + gap * 2;
        for (const q of L) if (!q.dead && q !== h && q.nest === h.nest && q.life - q.t > 1.3) { const d = Math.hypot(e.x - q.x, e.y - q.y); if (d < dh - gap * 1.5) return; if (d > far) { far = d; victim = q; } } if (!victim) return;
      } else for (const q of L) if (!q.dead && q.nest === big && q.life - q.t > 1.3 && (!victim || q.id > victim.id)) victim = q; if (!victim) return;
    }
    const o = this.prey(h), to = o && R() < 0.55 ? this.route(h, o) : null;
    for (let i = 0; i < 6; i++) {
      const a = to && i < 4 ? Math.atan2(to[1] - h.y, to[0] - h.x) + (R() - 0.5) * (0.8 + i * 0.6) : R() * 6.283, x = h.x + Math.cos(a) * gap, y = h.y + Math.sin(a) * gap; if (w.solid(x, y) || w.solid((x + h.x) / 2, (y + h.y) / 2) || this.lv.liquid === 'lava' && y > w.liquidY - 4) continue;
      let ok = true; for (const q of L) if (!q.dead && q !== h && Math.abs(q.x - x) < k.r * 1.15 && Math.abs(q.y - y) < k.r * 1.15 && Math.hypot(q.x - x, q.y - y) < k.r * 1.15) { ok = false; break; } if (!ok) continue;
      if (victim) { N.n[victim.nest]--; this.emit(['R', victim.id]); } N.n[h.nest] = own + 1; this.shoot(h.kind, h, x, y, 0, 0, Math.max(0.3, h.end - this.t - R() * 3)); const b = this.shots[this.shots.length - 1]; b.stuck = true; b.st = -9; b.nest = h.nest; b.end = h.end; b.cd = slow * (0.6 + R() * 0.8); L.push(b); return;
    }
    h.cd = 0.4 + R() * 0.8; /* kein Platz: später wieder nachsehen, so wächst weggeschossener Schaum nach */
  }
});

/* ---------- Bild ---------- */
let massBuf = new Float32Array(0);
/* Alle Massen im sichtbaren Ausschnitt zeichnen */
function drawMass(v, c, G, t, x0, y0, vw, vh) {
  const S = {}; for (const h of G.shots) if (h.k.mass && h.x > x0 - 40 && h.x < x0 + vw + 40 && h.y > y0 - 40 && h.y < y0 + vh + 40) (S[h.kind + '/' + h.o] || (S[h.kind + '/' + h.o] = [])).push(h);
  for (const i in S) { const L = S[i], o = G.ship(L[0].o), col = o ? COLORS[o.col] : '#ff5a5a'; (L[0].k.pet === 'schleim' ? drawSlime : drawFoam)(c, L, G, t, col); }
}

function drawSlime(c, L, G, t, col) {
  const k = L[0].k, g = k.own, w = G.world, R = k.r * 2.15, s = Math.max(2.4, k.r * 0.5); let a = 1e9, b = 1e9, X = -1e9, Y = -1e9;
  for (const h of L) { a = Math.min(a, h.x); b = Math.min(b, h.y); X = Math.max(X, h.x); Y = Math.max(Y, h.y); } a -= R + s; b -= R + s;
  const nx = Math.ceil((X + R + s - a) / s) + 1, ny = Math.ceil((Y + R + s - b) / s) + 1, n = nx * ny; if (n > 400000) return; if (massBuf.length < n) massBuf = new Float32Array(n * 1.3 | 0); const F = massBuf; F.fill(0, 0, n);
  /* weiches Feld: jedes Teilchen ist ein Hügel, nahe Hügel verschmelzen */
  for (const h of L) {
    const q = R * Math.min(1, 0.45 + h.t * 4) * Math.sqrt(clamp((h.life - h.t) / 1.3, 0.06, 1)), i0 = Math.max(0, Math.ceil((h.x - q - a) / s)), i1 = Math.min(nx - 1, Math.floor((h.x + q - a) / s)), j0 = Math.max(0, Math.ceil((h.y - q - b) / s)), j1 = Math.min(ny - 1, Math.floor((h.y + q - b) / s));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = a + i * s - h.x, y = b + j * s - h.y, f = 1 - (x * x + y * y) / (q * q); if (f > 0) F[j * nx + i] += f * f; }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (F[j * nx + i] > 0.05 && w.solid(a + i * s, b + j * s)) F[j * nx + i] *= 0.4; /* legt sich an den Fels an */
  const top = new Path2D(), low = new Path2D(), li = shade(g.c2, 0.55), dk = shade(g.c2, -0.45);
  const skin = (iso, edge) => {
    const P = new Path2D(), V = [0, 0, 0, 0], CX = [0, 1, 1, 0], CY = [0, 0, 1, 1];
    for (let j = 0; j < ny - 1; j++) {
      let run = -1; const row = j * nx;
      for (let i = 0; i < nx; i++) {
        if (i < nx - 1) { V[0] = F[row + i]; V[1] = F[row + i + 1]; V[2] = F[row + nx + i + 1]; V[3] = F[row + nx + i]; }
        const m = i < nx - 1 ? (V[0] > iso) + (V[1] > iso) + (V[2] > iso) + (V[3] > iso) : 0;
        if (m === 4) { if (run < 0) run = i; continue; } if (run >= 0) { P.rect(a + run * s, b + j * s, (i - run) * s, s); run = -1; } if (!m) continue;
        const cut = []; let first = true; const pt = (x, y) => { if (first) { P.moveTo(x, y); first = false; } else P.lineTo(x, y); };
        for (let e = 0; e < 4; e++) { const f = (e + 1) % 4, A = V[e], B = V[f], x = a + (i + CX[e]) * s, y = b + (j + CY[e]) * s; if (A > iso) pt(x, y); if (A > iso !== B > iso) { const u = (iso - A) / (B - A), p = x + (CX[f] - CX[e]) * s * u, q = y + (CY[f] - CY[e]) * s * u; pt(p, q); cut.push(p, q); } } /* ohne closePath: füllen schließt von selbst, und closePath kostet im Browser bei langen Pfaden viel */
        if (edge) for (let e = 0; e + 3 < cut.length; e += 4) { const T = V[2] + V[3] - V[0] - V[1] > Math.abs(V[1] + V[2] - V[0] - V[3]) * 0.7 ? top : low; T.moveTo(cut[e], cut[e + 1]); T.lineTo(cut[e + 2], cut[e + 3]); }
      }
    }
    return P;
  };
  const body = skin(0.34, true), q = c.globalAlpha; c.save(); c.lineCap = c.lineJoin = 'round';
  if (g.glow) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = q * Math.min(0.3, g.glow * 0.0014); for (const h of L) if (h.id % 4 === 0) dot(c, g.c2, h.x, h.y, k.r * 4.5); c.globalCompositeOperation = 'source-over'; }
  c.globalAlpha = q * 0.94; c.fillStyle = shade(g.c2, -0.12); c.fill(body); c.globalAlpha = q * 0.55; c.fillStyle = g.c2; c.fill(skin(0.8)); c.globalAlpha = q * 0.3; c.fillStyle = li; c.fill(skin(1.5));
  c.globalAlpha = q; c.strokeStyle = dk; c.lineWidth = 1.3; c.stroke(low); c.strokeStyle = li; c.lineWidth = 1.5; c.stroke(top);
  /* Luftblasen und Glanz im Inneren, ein paar in der Farbe des Besitzers */
  for (const h of L) { const e = h.id % 11; if (e > 4 || h.life - h.t < 1) continue; const z = k.r * (0.16 + (h.id % 5) * 0.05), y = Math.sin(t * 1.6 + h.ph) * k.r * 0.35; c.globalAlpha = q * (e ? 0.5 : 0.9); c.fillStyle = e ? li : col; c.beginPath(); c.arc(h.x, h.y + y, z, 0, 7); c.fill(); }
  c.restore();
}

function drawFoam(c, L, G, t, col) {
  const k = L[0].k, g = k.own, q = c.globalAlpha, dk = shade(g.c2, -0.5), li = shade(g.c1, 0.35), out = new Path2D(), a = new Path2D(), b = new Path2D(), rim = new Path2D(), hi = new Path2D(), own = new Path2D();
  for (const h of L) {
    const left = h.life - h.t, z = k.r * (0.86 + (h.id * 7 % 5) * 0.09) * Math.min(1, 0.25 + h.t * 2.2) * clamp(left / 0.5, 0.2, 1) * (1 + Math.sin(t * 2.3 + h.ph) * 0.045), x = h.x, y = h.y;
    out.moveTo(x + z + 1.4, y); out.arc(x, y, z + 1.4, 0, 6.284); const P = h.id % 2 ? a : b; P.moveTo(x + z, y); P.arc(x, y, z, 0, 6.284);
    rim.moveTo(x + z * 0.8, y); rim.arc(x, y, z * 0.8, 0.2, 2.1); const u = x - z * 0.34, w = y - z * 0.36, f = z * 0.24; hi.moveTo(u + f, w); hi.arc(u, w, f, 0, 6.284);
    if (h.id % 9 === 0) { const e = z * 0.3; own.moveTo(x + e, y); own.arc(x, y, e, 0, 6.284); }
  }
  c.save(); c.globalAlpha = q * 0.9; c.fillStyle = dk; c.fill(out); c.globalAlpha = q; c.fillStyle = g.c2; c.fill(a); c.fillStyle = shade(g.c2, 0.22); c.fill(b); c.globalAlpha = q * 0.55; c.strokeStyle = shade(g.c2, -0.25); c.lineWidth = Math.max(0.8, k.r * 0.13); c.stroke(rim); c.globalAlpha = q * 0.85; c.fillStyle = li; c.fill(hi); c.globalAlpha = q; c.fillStyle = col; c.fill(own); c.restore();
}
