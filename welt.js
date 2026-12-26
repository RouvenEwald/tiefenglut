'use strict';
/* Eigene Welten: Materialien, Bauplan (spec), Prüfung und Umwandlung in ein Level.
   Der Bauplan ist klein genug, um ihn aufs andere Gerät zu schicken; die Höhle
   entsteht dort aus denselben Zahlen noch einmal. */

/* f = Kratergröße im Vergleich zu Fels (0 = unzerstörbar) */
const MATS = [
  null, null, null,
  { id: 3, name: 'Erde', info: 'Weich, große Krater', f: 1.45, col: ['#3b2615', '#7a5230', '#b98a55'], max: 45 },
  { id: 4, name: 'Granit', info: 'Zäh, kleine Krater', f: 0.5, col: ['#33363f', '#6d727e', '#b3b8c2'], max: 45 },
  { id: 5, name: 'Sprengstoff', info: 'Explodiert bei Beschuss', f: 1, col: ['#6d1512', '#d23a22', '#ffb04a'], max: 25 },
  { id: 6, name: 'Gummi', info: 'Wirft Schiffe zurück', f: 0.75, col: ['#5a1650', '#c23fa4', '#ff9be4'], max: 35 },
  { id: 7, name: 'Glut', info: 'Verbrennt bei Berührung', f: 0.9, col: ['#1c0d0c', '#5a1d10', '#ff7a24'], max: 35 },
  { id: 8, name: 'Stahl', info: 'Unzerstörbar', f: 0, col: ['#2b3440', '#5d6b7d', '#a9b8ca'], max: 25 }
];
const MAT_F = MATS.map((m, i) => m ? m.f : i === 1 ? 1 : 0);
const isHard = m => m === 2 || m === 8;

const LAYS = [
  { id: 'grotte', name: 'Grotte', s: ['room', 'tun', 'loops', 'amp'] }, { id: 'schacht', name: 'Schächte', s: ['room', 'tun', 'loops', 'amp'] },
  { id: 'mine', name: 'Stollen', s: ['room', 'tun', 'loops', 'amp'] }, { id: 'halle', name: 'Halle', s: ['isl', 'amp'] },
  { id: 'schlund', name: 'Schlund', s: ['room', 'tun', 'loops', 'isl', 'amp'] }, { id: 'flut', name: 'See', s: ['room', 'tun', 'loops', 'isl', 'amp'] },
  { id: 'leer', name: 'Leer', s: ['amp'] }, { id: 'massiv', name: 'Massiv', s: [] }
];
const DECORS = [['', 'Ohne'], ['kristall', 'Kristalle'], ['fels', 'Zacken'], ['eis', 'Eiszapfen'], ['pilz', 'Pilze'], ['mine', 'Laternen'], ['tang', 'Pflanzen']];
/* Regler: Schlüssel, Text, min, max, Schritt, Einheit, Vorgabe */
const WSL = {
  room: ['Raumgröße', 55, 160, 5, ' %', 100], tun: ['Gangbreite', 60, 220, 5, ' %', 100], loops: ['Verbindungen', 0, 100, 5, ' %', 40], amp: ['Rauheit der Wände', 0, 60, 1, '', 24], isl: ['Inseln', 0, 180, 5, ' %', 100],
  vein: ['Größe der Adern', 1, 10, 1, '', 5],
  hue: ['Farbton verschieben', 0, 355, 5, '°', 0], g: ['Schwerkraft', 0, 180, 5, ' %', 100], bounce: ['Abprall an Wänden', 10, 100, 5, ' %', 40], soft: ['Kratergröße', 50, 180, 5, ' %', 100], lvl: ['Füllhöhe', 5, 70, 1, ' %', 20]
};
const MAXPTS = 2600; /* Zahlen in allen Pinselstrichen zusammen */

const uid = () => 'w' + Math.floor(Math.random() * 1e9).toString(36) + Date.now().toString(36).slice(-4);
function newWorld(name) {
  const w = { v: 1, id: uid(), name: name || 'Meine Welt', seed: Math.random() * 4294967295 >>> 0, size: 'm', lay: 'grotte', pal: 'kristall', decor: 'kristall', liq: '', mats: {}, pads: [], paint: [] };
  for (const k in WSL) w[k] = WSL[k][5]; return w;
}

/* Alles prüfen und begrenzen: Der Bauplan kann vom anderen Gerät oder aus einem Code stammen */
function fixWorld(o) {
  if (!o || typeof o !== 'object') return null;
  const w = newWorld(), num = (v, a, b, d) => Number.isFinite(v) ? clamp(v, a, b) : d;
  w.id = /^w[a-z0-9]{3,24}$/.test(o.id) ? o.id : uid(); w.name = String(o.name || 'Welt').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 18) || 'Welt';
  w.seed = num(o.seed, 0, 4294967295, 1) >>> 0;
  if (SIZES.some(s => s.id === o.size)) w.size = o.size; const { w: W, h: H } = sizeOf(w.size);
  if (LAYS.some(l => l.id === o.lay)) w.lay = o.lay; if (LEVELS.some(l => l.id === o.pal)) w.pal = o.pal;
  if (DECORS.some(d => d[0] === o.decor)) w.decor = o.decor; w.liq = ['lava', 'wasser'].includes(o.liq) ? o.liq : '';
  for (const k in WSL) w[k] = num(o[k], WSL[k][1], WSL[k][2], WSL[k][5]);
  for (const m of MATS) if (m && o.mats && Number.isFinite(o.mats[m.id]) && o.mats[m.id] > 0) w.mats[m.id] = clamp(Math.round(o.mats[m.id]), 1, m.max);
  if (Array.isArray(o.pads)) for (let i = 0; i + 1 < o.pads.length && i < 16; i += 2) w.pads.push(Math.round(num(o.pads[i], 80, W - 80, 400)), Math.round(num(o.pads[i + 1], 70, H - 40, 400)));
  let left = MAXPTS + 60;
  if (Array.isArray(o.paint)) for (const s of o.paint.slice(0, 900)) {
    if (!Array.isArray(s) || s.length < 4 || s.length > left) continue; const m = s[0] | 0; if (m < 0 || m > 8 || m === 2) continue;
    const t = [m, Math.round(num(s[1], 6, 400, 30))]; for (let i = 2; i + 1 < s.length; i += 2) t.push(Math.round(num(s[i], 0, W, 0)), Math.round(num(s[i + 1], 0, H, 0))); left -= t.length; w.paint.push(t);
  }
  return w;
}

function hueShift(col, deg) {
  if (!deg) return col; let [r, g, b] = hex(col).map(v => v / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; if (!d) return col;
  const s = d / (1 - Math.abs(2 * l - 1)); let h = mx === r ? (g - b) / d + 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + deg) % 360;
  const f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return '#' + f(0) + f(8) + f(4);
}

/* Bauplan -> Level im Format von data.js */
function makeLevel(w) {
  const p = byId(LEVELS, w.pal), q = c => hueShift(c, w.hue);
  return {
    id: w.id, name: w.name, lay: w.lay, amp: w.amp, g: w.g / 100, soft: w.soft / 100, bounce: w.bounce / 100, icy: w.bounce >= 75,
    rock: p.rock.map(q), deep: q(p.deep), crust: q(p.crust), cw: p.cw, bg: p.bg.map(q), decor: w.decor, glow: q(p.glow), crack: p.crack && q(p.crack),
    liquid: w.liq || undefined, level: 1 - w.lvl / 100, own: w, gen: { room: w.room / 100, tun: w.tun / 100, loops: w.loops / 100, isl: w.isl / 100 }
  };
}

/* Andere Größe: Gemaltes und Landeplätze wandern mit */
function resizeWorld(w, id) {
  const a = sizeOf(w.size), b = sizeOf(id), kx = b.w / a.w, ky = b.h / a.h; w.size = b.id;
  w.pads = w.pads.map((v, i) => Math.round(i % 2 ? clamp(v * ky, 70, b.h - 40) : clamp(v * kx, 80, b.w - 80)));
  w.paint = w.paint.map(s => s.map((v, i) => i === 0 ? v : i === 1 ? clamp(Math.round(v * kx), 6, 400) : Math.round(i % 2 ? v * ky : v * kx)));
}

/* Alles auf einmal würfeln. Gemaltes und Landeplätze bleiben */
function rollWorld(w) {
  const R = Math.random, pick = l => l[R() * l.length | 0], step = (k, a, b) => { const s = WSL[k]; return clamp(Math.round((a + R() * (b - a)) / s[3]) * s[3], s[1], s[2]); };
  w.seed = R() * 4294967295 >>> 0; w.lay = pick(LAYS.slice(0, 6)).id;
  Object.assign(w, { room: step('room', 75, 140), tun: step('tun', 85, 170), loops: step('loops', 15, 90), amp: w.lay === 'mine' ? step('amp', 3, 14) : step('amp', 12, 44), isl: step('isl', 60, 150) });
  rollMats(w); rollStyle(w);
}
function rollMats(w) {
  const R = Math.random; w.mats = {}; w.vein = 2 + (R() * 7 | 0); const l = MATS.filter(Boolean).sort(() => R() - 0.5).slice(0, 1 + (R() * 4 | 0));
  for (const m of l) w.mats[m.id] = Math.max(3, Math.round((0.12 + R() * 0.55) * m.max));
}
function rollStyle(w) {
  const R = Math.random, pick = l => l[R() * l.length | 0]; w.pal = pick(LEVELS).id; w.hue = R() < 0.35 ? 0 : (R() * 72 | 0) * 5; w.decor = R() < 0.6 ? byId(LEVELS, w.pal).decor : pick(DECORS)[0];
  w.g = 50 + (R() * 15 | 0) * 5; w.bounce = R() < 0.7 ? 35 : 20 + (R() * 15 | 0) * 5; w.soft = 80 + (R() * 9 | 0) * 5; w.liq = R() < 0.45 ? pick(['lava', 'wasser']) : ''; w.lvl = 8 + (R() * 26 | 0);
}

/* Weitergeben und sichern als Textcode */
async function packCode(pre, w) {
  const raw = new TextEncoder().encode(JSON.stringify(w)); let b = raw, z = '0';
  if (window.CompressionStream) { b = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); z = '1'; }
  let s = ''; for (const v of b) s += String.fromCharCode(v); return pre + z + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function unpackCode(pre, t, fix) {
  const m = String(t).match(new RegExp(pre.replace('.', '\\.') + '([01])([A-Za-z0-9_-]+)')); if (!m || m[2].length > 60000) return null;
  try {
    const s = atob(m[2].replace(/-/g, '+').replace(/_/g, '/')); let b = Uint8Array.from(s, c => c.charCodeAt(0));
    if (m[1] === '1') { /* höchstens 200 KB auspacken */
      const rd = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let n = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > 200000) return null; parts.push(value); }
      b = new Uint8Array(n); let o = 0; for (const p of parts) { b.set(p, o); o += p.length; }
    }
    return fix(JSON.parse(new TextDecoder().decode(b)));
  } catch (e) { return null; }
}
const worldToCode = w => packCode('TGW1.', w), codeToWorld = t => unpackCode('TGW1.', t, fixWorld), gunToCode = g => packCode('TGG1.', g), codeToGun = t => unpackCode('TGG1.', t, fixGun);
