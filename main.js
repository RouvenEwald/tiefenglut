'use strict';
/* Menüs, Eingabe, Spielschleife, Ablauf zu zweit */
{
  const $ = id => document.getElementById(id);
  const inClaude = !!window.claude || /claude/.test(location.hostname);
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('tg-' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('tg-' + k, JSON.stringify(v)); } catch (e) {} } };
  const seed = () => Math.random() * 4294967295 >>> 0;
  const fix = m => ({ name: String(m.name || 'Pilot').slice(0, 12), ship: byId(SHIPS, m.ship).id, main: byId(MAINS, m.main).id, sp: [byId(SPECIALS, (m.sp || [])[0]).id, byId(SPECIALS, (m.sp || [])[1]).id] });

  const my = fix(store.get('me', { name: 'Pilot ' + (1 + Math.random() * 89 | 0), ship: 'falke', main: 'mg', sp: ['rakete', 'granate'] }));
  const set = Object.assign({ mode: 'duell', level: 'kristall', diff: 0, goal: 5, bots: 1 }, store.get('set', {})); set.seed = seed();
  let mate = null, mateReady = false, ready = false, net = null, role = null; /* null | host | gast */
  let G = null, state = 'title', paused = false, waiting = false, gen = 0, ack = 0, sent = 0, cfgNow = null, attract = true, ended = false, acc = 0, lastT = 0;
  const view = new View($('cv'));
  window.TG = { get G() { return G; }, get net() { return net; }, view, set, my }; /* für Tests und zum Basteln */

  /* ---------- Bildschirme ---------- */
  const screens = ['title', 'duo', 'setup', 'help'];
  function show(s) {
    state = s; for (const k of screens) $(k).hidden = k !== s;
    $('pause-b').hidden = s !== 'play'; $('pause').hidden = true; $('end').hidden = true; paused = false; Sound.thrust(0);
    if (s === 'setup') drawSetup();
  }
  const wait = t => { $('wait').hidden = !t; $('wait-t').textContent = t || ''; };
  const note = t => { $('note').textContent = t || ''; };

  /* ---------- Einrichtung ---------- */
  const pressed = (b, on) => b.setAttribute('aria-pressed', on);
  const boxes = (el, list, html, click) => { el.innerHTML = list.map(e => `<button class="pickbox" data-id="${e.id}">${html(e)}</button>`).join(''); for (const b of el.children) b.onclick = () => { Sound.init(); Sound.play('klick'); click(b.dataset.id); }; };
  const MODES = [{ id: 'duell', name: 'Duell', info: 'Jeder gegen jeden, Bots möglich' }, { id: 'wellen', name: 'Gemeinsam', info: WAVES + ' Wellen Bots überleben' }];

  boxes($('modes'), MODES, m => `${m.name}<small>${m.info}</small>`, id => { set.mode = id; changed(); });
  boxes($('levels'), LEVELS, l => `<canvas width="160" height="84"></canvas><b>${l.name}</b><small>${l.info}</small>`, id => { set.level = id; changed(); });
  boxes($('ships'), SHIPS, s => `<canvas width="300" height="150"></canvas>${s.name}<small>${s.trait}</small><span class="bars">Hülle<i style="--v:${s.hp / 1.5}%"></i>Schub<i style="--v:${(s.thrust - 150) / 1.6}%"></i>Wende<i style="--v:${s.turn / 0.086}%"></i></span>`, id => { my.ship = id; picked(); });
  const gun = w => `<canvas width="114" height="114"></canvas><span>${w.name}<small>${w.info}</small></span>`;
  boxes($('mains'), MAINS, gun, id => { my.main = id; picked(); });
  boxes($('specs'), SPECIALS, gun, id => { if (my.sp.includes(id)) return; my.sp = [my.sp[1], id]; picked(); });
  for (const b of [...$('mains').children, ...$('specs').children]) { const c = b.querySelector('canvas').getContext('2d'); c.translate(57, 57); weaponIcon(c, b.dataset.id, 96); }
  $('name').value = my.name; $('name').oninput = () => { my.name = $('name').value.trim().slice(0, 12) || 'Pilot'; picked(true); };

  function opts() {
    const seg = (lab, key, list) => `<div class="lab" style="margin-top:14px">${lab}</div><div class="seg">${list.map(([v, t]) => `<button data-k="${key}" data-v="${v}" aria-pressed="${set[key] === v}">${t}</button>`).join('')}</div>`;
    const solo = !role;
    $('opts').innerHTML = (set.mode === 'duell' ? seg(solo ? 'Gegner' : 'Bots als Mitspieler', 'bots', solo ? [[1, 'Ein Bot'], [2, 'Zwei'], [3, 'Drei']] : [[0, 'Keine'], [1, 'Einer'], [2, 'Zwei'], [3, 'Drei']]) + seg('Gewonnen hat, wer zuerst so oft trifft', 'goal', [[3, '3'], [5, '5'], [10, '10'], [15, '15']]) : '') + (set.mode === 'wellen' || set.bots ? seg('Stärke der Bots', 'diff', DIFFS.map(d => [d.id, d.name])) : '');
    for (const b of $('opts').querySelectorAll('button')) b.onclick = () => { set[b.dataset.k] = +b.dataset.v; Sound.play('klick'); changed(); };
  }
  function drawSetup() {
    if (!role && !set.bots) set.bots = 1;
    $('setup').classList.toggle('guest', role === 'gast');
    for (const b of $('modes').children) pressed(b, b.dataset.id === set.mode);
    for (const b of $('levels').children) pressed(b, b.dataset.id === set.level);
    for (const b of $('ships').children) pressed(b, b.dataset.id === my.ship);
    for (const b of $('mains').children) pressed(b, b.dataset.id === my.main);
    for (const b of $('specs').children) pressed(b, my.sp.includes(b.dataset.id));
    const col = COLORS[role === 'gast' ? 1 : 0];
    for (const b of $('ships').children) { const c = b.querySelector('canvas').getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 300, 150); c.drawImage(glow(col), 45, -30, 210, 210); c.translate(150, 75); c.rotate(-0.35); c.scale(4.3, 4.3); drawShip(c, b.dataset.id, col); }
    opts(); $('reroll').hidden = role === 'gast';
    const g = $('go'), mt = $('mate');
    if (!role) { g.textContent = 'Los'; g.disabled = false; mt.textContent = ''; }
    else if (role === 'gast') { g.textContent = ready ? 'Doch nicht bereit' : 'Bereit'; g.disabled = false; mt.textContent = ready ? 'Warte auf den Start' : (mate ? mate.name + ' stellt ein' : ''); }
    else { g.textContent = mateReady ? 'Los' : 'Warte auf Bereit'; g.disabled = !mateReady; mt.textContent = mate ? mate.name + (mateReady ? ' ist bereit' : ' wählt noch') : ''; }
    thumbs();
  }
  /* echte Vorschau der Höhlen, eine nach der anderen */
  let thumbKey = '', thumbJob = 0;
  function thumbs() {
    if (thumbKey === String(set.seed)) return; thumbKey = String(set.seed); const job = ++thumbJob, list = [...$('levels').children]; let i = 0;
    const next = () => {
      if (job !== thumbJob || i >= list.length) return; if (state !== 'setup') { thumbKey = ''; return; }
      const b = list[i++], w = new World(b.dataset.id, set.seed), c = b.querySelector('canvas').getContext('2d'), im = c.createImageData(160, 84), D = im.data, A = hex(w.lv.bg[0]), B = hex(w.lv.bg[1]), r1 = hex(w.lv.rock[1]), r2 = hex(w.lv.crust), lava = w.lv.liquid === 'lava';
      for (let y = 0; y < 84; y++) for (let x = 0; x < 160; x++) {
        const wx = x * 10 + 5, wy = y * 13 + 6, o = (y * 160 + x) * 4, m = w.solid(wx, wy); let q = m ? (w.solid(wx, wy - 13) ? r1 : r2) : mix(A, B, 0.35 + y / 84 * 0.65);
        if (!m && wy > w.liquidY) q = lava ? [255, 110, 30] : [40, 140, 180];
        D[o] = q[0]; D[o + 1] = q[1]; D[o + 2] = q[2]; D[o + 3] = 255;
      }
      c.putImageData(im, 0, 0); c.fillStyle = '#7be38c'; for (const p of w.pads) c.fillRect(p.x / 10 - 4, p.y / 13, 8, 2);
      setTimeout(next, 30);
    }; setTimeout(next, 60);
  }
  function changed() { store.set('set', { mode: set.mode, level: set.level, diff: set.diff, goal: set.goal, bots: set.bots }); if (role === 'host') sendLobby(); drawSetup(); }
  function picked(q) { store.set('me', my); if (net) net.ctl({ k: 'wahl', me: my, ready }); if (!q) drawSetup(); }
  const sendLobby = () => net && net.ctl({ k: 'lobby', set, me: my });
  $('reroll').onclick = () => { set.seed = seed(); changed(); };
  const tab = n => { [...$('tabs').children].forEach((b, i) => b.setAttribute('aria-selected', i === n)); for (let i = 0; i < 3; i++) $('p' + i).hidden = i !== n; $('panes').scrollTop = 0; };
  [...$('tabs').children].forEach((b, i) => b.onclick = () => tab(i)); tab(0);
  $('go').onclick = () => {
    Sound.init(); document.activeElement && document.activeElement.blur();
    if (role === 'gast') { ready = !ready; picked(); } else start();
  };

  /* ---------- Titel, Verbindung ---------- */
  $('b-solo').onclick = () => { Sound.init(); show('setup'); };
  $('b-help').onclick = () => show('help'); $('help-back').onclick = () => show('title');
  $('b-duo').onclick = () => { Sound.init(); show('duo'); $('pick').hidden = false; $('room').hidden = true; note(inClaude ? 'Zu zweit geht es erst in der Version auf GitHub Pages. Hier in Claude sind Direktverbindungen gesperrt.' : ''); $('b-host').disabled = $('b-join').disabled = inClaude; };
  $('duo-back').onclick = () => { leave(); show('title'); };
  $('setup-back').onclick = () => { leave(); show('title'); };
  $('b-host').onclick = () => { note('Verbinde …'); connect('host', Net.code()); };
  $('b-join').onclick = () => { const c = Net.clean($('code-in').value); if (c.length < 5) { note('Der Code hat fünf Buchstaben.'); return; } note('Suche das Spiel …'); connect('gast', c); };
  $('code-in').onkeydown = e => { if (e.key === 'Enter') $('b-join').click(); };
  const link = () => location.href.split('#')[0] + '#' + net.code;
  $('b-share').onclick = async () => {
    try { if (navigator.share) { await navigator.share({ title: 'Tiefenglut', text: 'Komm in meine Höhle. Code: ' + net.code, url: link() }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(link()); note('Link kopiert.'); } catch (e) { note(link()); }
  };

  function connect(r, code) {
    if (net) net.end(); role = r; mate = null; mateReady = ready = false;
    $('b-host').disabled = $('b-join').disabled = true;
    net = new Net(onNet); r === 'host' ? net.host(code) : net.join(code);
  }
  function leave() {
    if (net) net.end(); net = null; role = null; mate = null; ready = mateReady = false; waiting = false; view.hold = false; wait('');
    $('b-host').disabled = $('b-join').disabled = inClaude; note('');
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    if (state === 'play') toAttract();
  }
  /* Begrüßung wiederholen, bis der Gastgeber antwortet */
  let stufe = '', greeted = false;
  function hallo(n) {
    greeted = false; let i = 0;
    const go = () => { if (greeted || net !== n || !n.up || i++ > 6) return; n.ctl({ k: 'hallo', v: VERSION, me: my }); setTimeout(go, 2500); }; go();
  }
  function onNet(ev, m) {
    if (ev === 'raum') {
      note('Warte auf das andere Gerät …'); $('pick').hidden = true; $('room').hidden = false; $('code').textContent = m;
      const q = qrcode(0, 'M'); q.addData(link()); q.make(); $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    } else if (ev === 'stufe') { if (state === 'duo') { stufe = m; note(m); } }
    else if (ev === 'technik') { if (state === 'duo') note(stufe + ' [' + m + ']'); }
    else if (ev === 'da') { if (state === 'duo') note('Verbunden, gleich geht es weiter …'); if (role === 'gast') hallo(net); }
    else if (ev === 'weg') { if (state === 'play') { waiting = true; wait('Verbindung unterbrochen. Ich verbinde neu …'); } else if (role === 'host') { mate = null; mateReady = false; show('duo'); $('pick').hidden = true; $('room').hidden = false; note('Das andere Gerät ist weg. Der Code gilt weiter.'); } else note('Verbinde neu …'); }
    else if (ev === 'fehler') { const was = state; leave(); show('duo'); $('pick').hidden = false; $('room').hidden = true; if (was === 'play') toAttract(); note(m); }
    else if (ev === 'msg') message(m);
  }
  function message(m) {
    if (role === 'gast') greeted = true;
    switch (m.k) {
      case 'hallo':
        if (role !== 'host') return;
        if (m.v !== VERSION) { net.ctl({ k: 'alt' }); return; }
        mate = fix(m.me); mateReady = false;
        if (state === 'play' && cfgNow) net.ctl({ k: 'start', cfg: cfgNow }); else { sendLobby(); show('setup'); }
        break;
      case 'lobby': if (role !== 'gast') return; { const s = m.set || {}; set.mode = s.mode === 'wellen' ? 'wellen' : 'duell'; set.level = byId(LEVELS, s.level).id; for (const k of ['diff', 'goal', 'bots', 'seed']) set[k] = Number(s[k]) || 0; mate = fix(m.me || {}); if (state !== 'setup') { ready = false; if (state === 'play') toAttract(); show('setup'); } else drawSetup(); } break;
      case 'wahl': if (role === 'host') { mate = fix(m.me || {}); mateReady = !!m.ready; if (state === 'setup') drawSetup(); } break;
      case 'start': if (role === 'gast') { mate = fix(m.cfg.players[0] || {}); begin(m.cfg); } break;
      case 'geladen': if (role === 'host' && G && state === 'play') { gen++; ack = 0; G.resync(); net.ctl({ k: 'los', g: gen }); waiting = false; view.hold = false; wait(''); } break;
      case 'los': if (role === 'gast') { gen = m.g; waiting = false; view.hold = false; wait(''); } break;
      case 's': if (role === 'gast' && G && state === 'play' && m.g === gen) G.receive(m); break;
      case 'i': if (role === 'host' && G && state === 'play' && m.g === gen) { if (m.a > ack) ack = m.a; G.remote(2, m); } break;
      case 'voll': leave(); show('duo'); note('In diesem Spiel sind schon zwei.'); break;
      case 'alt': leave(); show('duo'); note('Die beiden Geräte haben verschiedene Versionen. Lade die Seite auf beiden neu.'); break;
      case 'tschuess': { const nm = mate ? mate.name : 'Das andere Gerät'; if (role === 'host') { mate = null; mateReady = false; net.up = false; net.c = net.r = null; if (state === 'play') toAttract(); wait(''); waiting = false; show('duo'); $('pick').hidden = true; $('room').hidden = false; note(nm + ' hat das Spiel verlassen. Der Code gilt weiter.'); } else { leave(); show('duo'); $('pick').hidden = false; $('room').hidden = true; note(nm + ' hat das Spiel beendet.'); } break; }
    }
  }

  /* ---------- Spielablauf ---------- */
  function start() {
    const players = [{ ...my }]; if (role === 'host') players.push({ ...mate });
    const cfg = { level: set.level, seed: set.seed, mode: set.mode, goal: set.goal, bots: set.bots, diff: set.diff, players };
    if (role === 'host') net.ctl({ k: 'start', cfg });
    begin(cfg);
  }
  function drop() { if (!G) return; const w = G.world; for (const c of [w.canvas, w.back, w.mini]) if (c) c.width = c.height = 0; G = null; }
  function begin(cfg) {
    cfg = { level: byId(LEVELS, cfg.level).id, seed: cfg.seed >>> 0, mode: cfg.mode === 'wellen' ? 'wellen' : 'duell', goal: clamp(cfg.goal | 0, 1, 50), bots: clamp(cfg.bots | 0, 0, 3), diff: clamp(cfg.diff | 0, 0, 2), players: cfg.players.slice(0, 2).map(fix) };
    cfgNow = cfg; show('play'); attract = false; ended = false; wait('Grabe die Höhle …'); $('wait-x').hidden = true; waiting = true; view.hold = true; drop();
    setTimeout(() => {
      G = new Game(cfg, role === 'gast' ? 2 : 1, role !== 'gast'); G.world.paint();
      Object.assign(view, { parts: [], arcs: [], feed: [], msg: null, shake: 0, hurtT: 0 }); const me = G.my; if (me) { view.cx = me.x; view.cy = me.y; }
      ctl.reset(); acc = 0; lastT = performance.now(); $('wait-x').hidden = false; awake();
      if (role === 'gast') { gen = -1; net.ctl({ k: 'geladen' }); wait('Gleich geht es los …'); }
      else if (role === 'host') wait('Warte auf ' + (mate ? mate.name : 'das andere Gerät') + ' …');
      else { waiting = false; view.hold = false; wait(''); }
    }, 60);
  }
  function toAttract() {
    attract = true; drop();
    setTimeout(() => { if (!attract || G) return; const l = LEVELS[Math.random() * LEVELS.length | 0].id; G = new Game({ level: l, seed: seed(), mode: 'duell', goal: 999, bots: 3, diff: 1, players: [] }, 0, true); G.wait = 0; G.world.paint(); view.star = null; Object.assign(view, { parts: [], arcs: [], feed: [], msg: null }); }, 50);
  }
  function finish() {
    ended = true; const win = G.over.team, me = G.my, won = me && win === me.team, wv = G.cfg.mode === 'wellen';
    const best = G.ships.find(s => s.team === win);
    $('end-h').textContent = wv ? (won ? 'Höhle gesichert' : 'Höhle verloren') : won ? 'Gewonnen' : (best ? best.name + ' gewinnt' : 'Verloren'); $('end-h').style.color = won ? 'var(--mint)' : 'var(--glut)';
    $('end-t').textContent = wv ? (won ? 'Alle ' + WAVES + ' Wellen überstanden.' : 'Bis Welle ' + G.wave + ' von ' + WAVES + ' gekommen.') : '';
    const r = $('res'); r.textContent = ''; const row = (a, b, c, cls, col) => { const d = document.createElement('div'); if (cls) d.className = cls; for (const t of [a, b, c]) { const s = document.createElement('span'); s.textContent = t; if (col && t === a) s.style.color = col; d.append(s); } r.append(d); };
    row('', 'Abschüsse', 'Verluste', 'h'); for (const s of [...G.ships].filter(s => !wv || s.human).sort((a, b) => b.kills - a.kills)) row(s.name, s.kills, s.deaths, '', COLORS[s.col]);
    $('e-again').hidden = role === 'gast'; $('e-menu').hidden = role === 'gast'; if (role === 'gast') $('end-t').textContent += ' ' + (mate ? mate.name : 'Der Gastgeber') + ' entscheidet, wie es weitergeht.';
    Sound.play(won ? 'sieg' : 'aus', 1); $('pause').hidden = true; $('end').hidden = false;
  }
  $('e-again').onclick = () => { set.seed = seed(); start(); };
  $('e-menu').onclick = () => { if (role === 'host') { mateReady = false; sendLobby(); } toAttract(); show('setup'); };
  $('pause-b').onclick = () => { if (ended) return; paused = !role; $('pause-t').textContent = role ? 'Das Spiel läuft auf beiden Geräten weiter.' : ''; $('pause').hidden = false; ctl.reset(); Sound.thrust(0); };
  $('p-go').onclick = () => { paused = false; $('pause').hidden = true; lastT = performance.now(); };
  $('p-snd').onclick = () => { Sound.on = !Sound.on; $('p-snd').textContent = Sound.on ? 'Ton aus' : 'Ton an'; Sound.thrust(0); };
  $('p-end').onclick = $('wait-x').onclick = () => { const duo = !!role; leave(); if (!attract) toAttract(); show(duo ? 'title' : 'setup'); };

  let lock = null; async function awake() { try { if (navigator.wakeLock && (!lock || lock.released)) lock = await navigator.wakeLock.request('screen'); } catch (e) {} }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { Sound.thrust(0); if (state === 'play' && !role && !ended && !paused) $('pause-b').click(); }
    else { lastT = performance.now(); if (state === 'play') awake(); if (Sound.ac) Sound.init(); if (net) net.wake(); }
  });

  /* ---------- Daumen und Tasten ---------- */
  const opt = fixOpt(store.get('opt')), lay = fixLay(store.get('lay')), ctl = new Controls(view, opt, lay), keys = ctl.keys; TG.ctl = ctl; TG.opt = opt;
  const cv = $('cv');
  cv.addEventListener('pointerdown', e => { Sound.init(); if (state !== 'play') return; e.preventDefault(); ctl.down(e.pointerId, e.clientX, e.clientY); });
  addEventListener('pointermove', e => ctl.move(e.pointerId, e.clientX, e.clientY));
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => ctl.up(e.pointerId));
  for (const n of ['touchstart', 'touchmove']) cv.addEventListener(n, e => e.preventDefault(), { passive: false });
  for (const n of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(n, e => e.preventDefault());
  addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (state === 'play') { keys[e.code] = true; if (/Arrow|Space/.test(e.code)) e.preventDefault(); if (e.code === 'Escape') $('pause-b').click(); } });
  addEventListener('keyup', e => { keys[e.code] = false; });
  const size = () => { view.resize(); ctl.layout(); if (!$('edit').hidden) drawEdit(); }; addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 250));

  /* ---------- Einstellungen ---------- */
  const tryout = new Tryout($('try'), opt, () => my.ship), saveOpt = () => { store.set('opt', opt); store.set('lay', lay); };
  boxes($('steer'), STEER, m => m.name, id => { opt.mode = id; tryout.st.up(); drawOpt(); });
  function drawOpt() {
    for (const b of $('steer').children) pressed(b, b.dataset.id === opt.mode);
    $('steer-info').textContent = byId(STEER, opt.mode).info + '.';
    const f = $('sliders'); f.innerHTML = '';
    for (const [k, name, a, b, st, unit, only] of SLIDERS) {
      if (only && only !== opt.mode) continue; const max = k === 'turn' && opt.mode !== 'klassisch' ? 100 : b;
      const l = document.createElement('label'); l.className = 'sl'; l.innerHTML = `<span>${name}</span><output></output><input type="range" id="o-${k}" min="${a}" max="${max}" step="${st}">`;
      const i = l.lastChild, out = l.children[1], say = () => { out.textContent = String(+(+i.value).toFixed(1)).replace('.', ',') + unit; }; i.value = opt[k]; say();
      i.oninput = () => { opt[k] = +i.value; say(); ctl.layout(); saveOpt(); }; f.append(l);
    }
    $('o-follow').hidden = opt.mode === 'zonen'; for (const b of $('o-follow').querySelectorAll('button')) pressed(b, (b.dataset.v === '1') === opt.follow);
    ctl.layout(); saveOpt();
  }
  for (const b of $('o-follow').querySelectorAll('button')) b.onclick = () => { opt.follow = b.dataset.v === '1'; Sound.play('klick'); drawOpt(); };
  const openOpt = () => { Sound.init(); ctl.reset(); $('einst').hidden = false; $('o-form').scrollTop = 0; drawOpt(); };
  $('b-opt').onclick = $('p-opt').onclick = openOpt;
  $('einst-back').onclick = () => { $('einst').hidden = true; tryout.st.up(); };
  $('o-std').onclick = () => { const m = opt.mode; Object.assign(opt, OPT0, { mode: m }); drawOpt(); };

  /* Knöpfe verschieben: ziehen, antippen für die Größe */
  let sel = 'fire';
  const hand = {}; for (const it of ITEMS) {
    const d = hand[it.id] = document.createElement('div'); d.className = 'hd ' + (['map', 'info', 'pause'].includes(it.id) ? 'bx' : 'ci'); d.dataset.id = it.id; d.innerHTML = '<canvas></canvas><b></b>'; d.lastChild.textContent = it.name; $('edit').append(d);
    let g = null;
    d.addEventListener('pointerdown', e => { e.preventDefault(); try { d.setPointerCapture(e.pointerId); } catch (_) {} const b = ctl.box[it.id]; g = { id: e.pointerId, x: b.x - e.clientX, y: b.y - e.clientY, sx: e.clientX, sy: e.clientY, on: false }; sel = it.id; drawEdit(); });
    d.addEventListener('pointermove', e => { if (!g || e.pointerId !== g.id) return; if (!g.on && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 5) return; g.on = true; ctl.put(it.id, clamp(e.clientX + g.x, 0, view.w), clamp(e.clientY + g.y, 0, view.h)); const b = ctl.box[it.id]; ctl.put(it.id, b.x, b.y); drawEdit(); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) d.addEventListener(n, () => { if (g) { g = null; saveOpt(); } });
  }
  function drawEdit() {
    for (const { id } of ITEMS) {
      const b = ctl.box[id], d = hand[id]; Object.assign(d.style, { left: b.x - b.w / 2 + 'px', top: b.y - b.h / 2 + 'px', width: b.w + 'px', height: b.h + 'px' }); d.classList.toggle('on', id === sel);
      const w = { fire: my.main, s1: my.sp[0], s2: my.sp[1] }[id], cv = d.firstChild; cv.hidden = !w;
      if (w) { const n = Math.round(b.w * 2); if (cv.width !== n || cv.dataset.w !== w) { cv.width = cv.height = n; cv.dataset.w = w; const c = cv.getContext('2d'); c.translate(n / 2, n / 2); weaponIcon(c, w, n * 0.46); } }
    }
    /* Überschneidungen melden, denn dann trifft der Daumen das Falsche */
    const T = ['stick', 'fire', 's1', 's2', 'pause'], bad = []; for (const { id } of ITEMS) hand[id].classList.remove('bad');
    T.forEach((p, i) => T.slice(i + 1).forEach(q => { const a = ctl.box[p], b = ctl.box[q]; if (Math.hypot(a.x - b.x, a.y - b.y) < (a.w + b.w) / 2 - 3) { bad.push([p, q]); hand[p].classList.add('bad'); hand[q].classList.add('bad'); } }));
    const nm = id => ITEMS.find(i => i.id === id).name, sl = $('e-size'), st = sel === 'stick';
    $('e-name').textContent = nm(sel); $('e-warn').textContent = bad.length ? nm(bad[0][0]) + ' und ' + nm(bad[0][1]) + ' überlappen sich' : 'Ziehen zum Verschieben, antippen für die Größe';
    $('e-warn').classList.toggle('w', !!bad.length); sl.min = st ? 40 : 60; sl.max = st ? 110 : 180; sl.value = st ? opt.size : ctl.box[sel].k * 100;
    $('e-div').hidden = opt.mode !== 'zonen'; Object.assign($('e-div').style, { top: ctl.stick.div + 'px', left: ctl.left ? '0' : '55%' });
  }
  $('e-size').oninput = () => { const v = +$('e-size').value; if (sel === 'stick') { opt.size = v; ctl.layout(); } else ctl.put(sel, null, null, v / 100); drawEdit(); saveOpt(); };
  $('e-flip').onclick = () => { const xs = ITEMS.map(({ id }) => [id, ctl.box[id].x, ctl.box[id].y]); for (const [id, x, y] of xs) if (['stick', 'fire', 's1', 's2'].includes(id)) ctl.put(id, view.w - x, y); drawEdit(); saveOpt(); };
  $('e-std').onclick = () => { lay[ctl.side] = {}; ctl.layout(); drawEdit(); saveOpt(); };
  $('o-edit').onclick = () => { $('edit').hidden = false; ctl.layout(); drawEdit(); };
  $('e-ok').onclick = () => { $('edit').hidden = true; saveOpt(); drawOpt(); };

  /* ---------- Schleife ---------- */
  function loop(now) {
    requestAnimationFrame(loop); const dt = clamp((now - lastT) / 1000 || 0, 0, 0.1); lastT = now;
    if (!$('einst').hidden) { if ($('edit').hidden) tryout.tick(dt, view.big); if (attract || paused) return; }
    if (!G || !G.world.canvas) { if (state !== 'play') { view.c.setTransform(1, 0, 0, 1, 0, 0); view.c.fillStyle = '#1d1420'; view.c.fillRect(0, 0, view.cv.width, view.cv.height); } return; }
    if (state === 'setup') return; /* Menü deckt alles ab */
    const run = attract || (!paused && !waiting);
    if (run) {
      if (!attract) { G.input = $('pause').hidden ? ctl.read() : { aim: null, turn: 0, th: false, f: 0 }; const me = G.my; Sound.thrust(me && me.alive && me.th ? 1 : 0); }
      acc = Math.min(acc + dt, 0.12); while (acc >= DT) { G.step(); acc -= DT; }
      if (!attract && G.over && !ended && G.t - G.over.t > 1.6) finish();
    }
    if (attract && state === 'title') G.fx = G.fx.filter(e => e[0] !== 'K' && e[0] !== 'c');
    const snd = Sound.on; if (attract) Sound.on = false; view.frame(G, paused ? 0 : dt, ctl, attract); Sound.on = snd;
    if (net && net.up && !attract && !waiting && now - sent > 32) { sent = now; if (role === 'host') { const m = G.snapshot(ack); m.g = gen; net.rt(m); } else { const m = G.report(); m.g = gen; net.rt(m); } }
  }
  size();
  requestAnimationFrame(t => { lastT = t; loop(t); });
  if (document.fonts) { document.fonts.load('400 40px SairaStencil'); document.fonts.load('700 14px Saira'); document.fonts.load('500 14px Saira'); }
  toAttract();

  /* Einladungslink */
  const inv = Net.clean(location.hash.slice(1)); if (inv.length === 5 && !inClaude) { show('duo'); $('code-in').value = inv; $('b-join').click(); }
}
