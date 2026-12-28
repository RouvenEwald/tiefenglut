'use strict';
/* Tiefenglut – Spieldaten: Schiffe, Waffen, Level.
   Hier drehst du am Balancing. Einheiten: Weltpunkte und Sekunden. */

const VERSION = 11;
const RUECK = 0.6; /* Kraft des Rückwärtsschubs im Vergleich zum Vorwärtsschub */

const SHIPS = [
  { id: 'falke', name: 'Falke', trait: 'Ausgewogen, verzeiht Fehler', hp: 100, thrust: 235, turn: 6.4, r: 10, crash: 1, grav: 1 },
  { id: 'wespe', name: 'Wespe', trait: 'Sehr schnell, dünne Hülle', hp: 72, thrust: 310, turn: 8.6, r: 8.5, crash: 1.1, grav: 1 },
  { id: 'brocken', name: 'Brocken', trait: 'Schwer gepanzert, träge', hp: 150, thrust: 205, turn: 4.6, r: 12.5, crash: 0.6, grav: 1 },
  { id: 'rochen', name: 'Rochen', trait: 'Gleitet: halbe Schwerkraft', hp: 90, thrust: 215, turn: 6, r: 11, crash: 1, grav: 0.45 },
  { id: 'maulwurf', name: 'Maulwurf', trait: 'Bohrt sich durch Fels', hp: 110, thrust: 220, turn: 5.4, r: 10.5, crash: 0.25, grav: 1, drill: true },
  { id: 'falter', name: 'Nachtfalter', trait: 'Unsichtbar auf dem Radar, lädt schneller nach', hp: 80, thrust: 245, turn: 7.2, r: 9.5, crash: 1, grav: 1, stealth: true, reload: 1.35 }
];

/* Hauptwaffen: unbegrenzt Munition */
const MAINS = [
  { id: 'mg', name: 'Kettengewehr', info: 'Dauerfeuer, leichte Streuung', cd: 0.09, shot: 'kugel', n: 1, spread: 0.055, spd: 520 },
  { id: 'laser', name: 'Zwillingslaser', info: 'Schnell und schnurgerade', cd: 0.21, shot: 'laser', n: 2, side: 5, spread: 0, spd: 780 },
  { id: 'schrot', name: 'Schrotkanone', info: 'Brutal aus der Nähe', cd: 0.64, shot: 'schrot', n: 7, spread: 0.3, spd: 470, vary: 0.18 },
  { id: 'plasma', name: 'Plasmawerfer', info: 'Langsam, reißt Fels weg', cd: 0.42, shot: 'plasma', n: 1, spread: 0.02, spd: 340 }
];

/* Spezialwaffen: Magazin (ammo) und Nachladezeit (rl) für das ganze Magazin */
const SPECIALS = [
  { id: 'rakete', name: 'Rakete', info: 'Beschleunigt, große Explosion', ammo: 3, cd: 0.5, rl: 5.5, spd: 170, ai: [80, 420] },
  { id: 'sucher', name: 'Zielsucher', info: 'Verfolgt den nächsten Gegner', ammo: 2, cd: 0.7, rl: 7.5, spd: 200, ai: [90, 420] },
  { id: 'granate', name: 'Springgranate', info: 'Prallt um Ecken, dann Knall', ammo: 3, cd: 0.45, rl: 5.5, spd: 290, ai: [60, 260] },
  { id: 'splitter', name: 'Splitterbombe', info: 'Zerfällt in neun Sprengsätze', ammo: 1, cd: 0.5, rl: 6.5, spd: 260, ai: [80, 260] },
  { id: 'mine', name: 'Haftmine', info: 'Klebt am Fels und lauert', ammo: 3, cd: 0.45, rl: 8, spd: 90, ai: [0, 200] },
  { id: 'turm', name: 'Geschützturm', info: 'Setzt sich fest und schießt selbst', ammo: 1, cd: 0.5, rl: 16, spd: 160, ai: [60, 300] },
  { id: 'bohrer', name: 'Bohrtorpedo', info: 'Frisst sich durch die Wand', ammo: 2, cd: 0.6, rl: 7, spd: 240, ai: [60, 420], blind: true },
  { id: 'loch', name: 'Schwarzes Loch', info: 'Zieht alles in sich hinein', ammo: 1, cd: 0.5, rl: 13, spd: 230, ai: [80, 240] },
  { id: 'blitz', name: 'Kettenblitz', info: 'Trifft sofort und lähmt kurz', ammo: 4, cd: 0.4, rl: 6, spd: 0, ai: [0, 185] },
  { id: 'napalm', name: 'Napalm', info: 'Flammen, die liegen bleiben', ammo: 26, cd: 0.05, rl: 6.5, spd: 250, ai: [30, 170], hold: true },
  { id: 'erde', name: 'Erdwerfer', info: 'Baut Wände, verschüttet Gegner', ammo: 3, cd: 0.5, rl: 5, spd: 330, ai: [60, 220] },
  { id: 'drohne', name: 'Drohne', info: 'Fliegt mit und feuert mit', ammo: 1, cd: 0.5, rl: 19, spd: 60, ai: [0, 500] }
];

/* Geschosse. g = Schwerkraft, dmg = Direkttreffer, ex = Kraterradius,
   sr/sd = Splitterradius/-schaden, sync = Position wird laufend übertragen */
const SHOTS = {
  kugel: { g: 0.12, life: 1.1, r: 3, dmg: 4.2, ex: 3, sr: 0, sd: 0, fx: 0 },
  laser: { g: 0, life: 0.9, r: 3, dmg: 5.6, ex: 2.5, sr: 0, sd: 0, fx: 0 },
  schrot: { g: 0.1, life: 0.5, r: 3, dmg: 5, ex: 3, sr: 0, sd: 0, fx: 0 },
  plasma: { g: 0, life: 1.6, r: 5, dmg: 11, ex: 12, sr: 28, sd: 5, fx: 1 },
  turmkugel: { g: 0, life: 0.9, r: 3, dmg: 3, ex: 2, sr: 0, sd: 0, fx: 0 },
  rakete: { g: 0.05, life: 3, r: 5, dmg: 18, ex: 27, sr: 58, sd: 26, fx: 2, acc: 620, vmax: 560 },
  sucher: { g: 0, life: 4.6, r: 5, dmg: 13, ex: 17, sr: 42, sd: 16, fx: 2, home: 3.5, vmax: 270, acc: 260, sync: true },
  granate: { g: 1, life: 1.9, r: 5, dmg: 8, ex: 34, sr: 72, sd: 36, fx: 2, bounce: 0.68 },
  splitter: { g: 0.8, life: 1.05, r: 6, dmg: 8, ex: 18, sr: 40, sd: 12, fx: 2, burst: 9 },
  bombe: { g: 1, life: 2.2, r: 4, dmg: 4, ex: 15, sr: 34, sd: 12, fx: 2 },
  mine: { g: 0.7, life: 45, r: 6, dmg: 0, ex: 31, sr: 76, sd: 44, fx: 2, stick: true, arm: 0.8, prox: 46, hp: 8, sync: true },
  turm: { g: 0.9, life: 26, r: 9, dmg: 0, ex: 16, sr: 34, sd: 10, fx: 2, stick: true, hp: 45, sync: true },
  bohrer: { g: 0, life: 2.6, r: 6, dmg: 14, ex: 33, sr: 66, sd: 30, fx: 2, dig: 9.5 },
  loch: { g: 0, life: 4.4, r: 0, dmg: 0, ex: 52, sr: 80, sd: 16, fx: 3, drag: 3.2, open: 0.8, pull: 190 },
  feuer: { g: 1, life: 3.4, r: 6, dmg: 0, ex: 0, sr: 0, sd: 0, fx: 0, stick: true, burn: 15 },
  erde: { g: 0.7, life: 2.4, r: 6, dmg: 6, ex: 0, sr: 0, sd: 0, fx: 4, dirt: 31 },
  drohne: { g: 0, life: 19, r: 7, dmg: 0, ex: 10, sr: 0, sd: 0, fx: 1, hp: 22, sync: true }
};

const CRATES = [
  { id: 'rep', name: 'Reparatur', col: '#7be38c' },
  { id: 'mun', name: 'Magazine voll', col: '#ffd166' },
  { id: 'schild', name: 'Schild', col: '#6cc7ff' },
  { id: 'dd', name: 'Doppelschaden', col: '#ff5b8a' }
];

/* Level. lay = Grundriss, amp = Rauheit der Wände, soft = Kratergröße */
const LEVELS = [
  { id: 'kristall', name: 'Kristallgrotte', info: 'Weite Kammern, wenig Schwerkraft', lay: 'grotte', amp: 24, g: 0.62, soft: 1, bounce: 0.4,
    rock: ['#241c49', '#4a3c86', '#8d7ccd'], deep: '#120c2a', crust: '#bcaeff', cw: 3, bg: ['#100b24', '#3a2466'], decor: 'kristall', glow: '#c08bff' },
  { id: 'magma', name: 'Magmaschlund', info: 'Lava am Boden. Nicht absaufen', lay: 'schlund', amp: 26, g: 1, soft: 1, bounce: 0.35,
    rock: ['#22171a', '#48312f', '#79554a'], deep: '#120a0d', crust: '#a96a50', cw: 2.5, bg: ['#160a10', '#7a1f12'], decor: 'fels', glow: '#ff7a3a', crack: '#ff6a24', liquid: 'lava', level: 0.9 },
  { id: 'eis', name: 'Eisspalte', info: 'Enge Schächte, glatte Wände', lay: 'schacht', amp: 18, g: 0.9, soft: 0.9, bounce: 0.8, icy: true,
    rock: ['#285574', '#5b95ba', '#a8d9ec'], deep: '#143247', crust: '#f4fcff', cw: 6, bg: ['#0c2136', '#3d7898'], decor: 'eis', glow: '#aee9ff' },
  { id: 'pilz', name: 'Pilzhöhle', info: 'Eine große Halle, weicher Boden', lay: 'halle', amp: 30, g: 0.85, soft: 1.3, bounce: 0.4,
    rock: ['#2b2618', '#5a4a2b', '#927b49'], deep: '#16130c', crust: '#79b644', cw: 5, bg: ['#0c1a19', '#24564a'], decor: 'pilz', glow: '#7dffcf' },
  { id: 'mine', name: 'Alte Mine', info: 'Gerade Stollen, Stahlträger', lay: 'mine', amp: 7, g: 1, soft: 0.85, bounce: 0.35,
    rock: ['#35241b', '#6b4932', '#a67c52'], deep: '#1c120d', crust: '#cfa36c', cw: 2, bg: ['#150f0d', '#4a3220'], decor: 'mine', glow: '#ffc470', crack: '#ffd257' },
  { id: 'flut', name: 'Geflutete Höhle', info: 'Unten Wasser: bremst und trägt', lay: 'flut', amp: 24, g: 1, soft: 1, bounce: 0.35,
    rock: ['#1a3636', '#3e6d64', '#86ab92'], deep: '#0b1f22', crust: '#c3d58f', cw: 3.5, bg: ['#06171d', '#14586a'], decor: 'tang', glow: '#79f0ff', liquid: 'wasser', level: 0.58 }
];

/* Weltgrößen. ts = Bildpunkte je Weltpunkt: Safari erlaubt höchstens rund 16 Millionen Punkte je Bild,
   deshalb sind die größten Welten etwas gröber gezeichnet. Maße müssen durch 20 teilbar sein. */
const SIZES = [
  { id: 's', name: 'Klein', w: 1120, h: 780, ts: 2, pads: 3, crates: 3 },
  { id: 'm', name: 'Mittel', w: 1600, h: 1100, ts: 2, pads: 4, crates: 4 },
  { id: 'l', name: 'Groß', w: 2240, h: 1540, ts: 2, pads: 5, crates: 6 },
  { id: 'xl', name: 'Riesig', w: 3200, h: 2200, ts: 1.5, pads: 7, crates: 9 },
  { id: 'xxl', name: 'Gigantisch', w: 4000, h: 2760, ts: 1.2, pads: 9, crates: 12 }
];
const sizeOf = id => SIZES.find(s => s.id === id) || SIZES[1];

const DIFFS = [
  { id: 0, name: 'Leicht', err: 0.24, aim: 0.55, rest: 1.5, fire: 0.5, hp: 0.65, spec: 0.12, wave: 0.38 },
  { id: 1, name: 'Mittel', err: 0.13, aim: 0.8, rest: 0.95, fire: 0.8, hp: 0.9, spec: 0.3, wave: 0.4 },
  { id: 2, name: 'Schwer', err: 0.06, aim: 1.1, rest: 0.55, fire: 1, hp: 1.1, spec: 0.6, wave: 0.55 }
];

const BOTNAMES = ['Grubengas', 'Schlacke', 'Stollenwurm', 'Rostfaust', 'Tiefenruß', 'Klopfgeist', 'Kohlensack', 'Funkenflug', 'Bergkoller'];
const COLORS = ['#ff5f45', '#35d6c3', '#c9a2ff', '#e8d44f', '#8fb6ff', '#ff9ad1'];
const WAVES = 8;

const byId = (list, id) => list.find(e => e.id === id) || list[0];
