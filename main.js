'use strict';
/* Menüs, Eingabe, Spielschleife, Ablauf zu zweit */
{
  const $ = id => document.getElementById(id);
  const inClaude = !!window.claude || /claude/.test(location.hostname);
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('tg-' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('tg-' + k, JSON.stringify(v)); } catch (e) {} } };
  const seed = () => Math.random() * 4294967295 >>> 0;
  /* Pilot prüfen. Eigene Waffen reisen als Bauplan mit, aber nur die gewählten */
  const fix = m => {
    const l = (Array.isArray(m.guns) ? m.guns : []).slice(0, 60).map(fixGun).filter(Boolean), one = (list, id, slot) => l.some(g => g.id === id && g.slot === slot) ? id : byId(list, id).id, sp = m.sp || [];
    const r = { name: String(m.name || 'Pilot').slice(0, 12), ship: byId(SHIPS, m.ship).id, main: one(MAINS, m.main, 'main'), sp: [one(SPECIALS, sp[0], 'spec'), one(SPECIALS, sp[1], 'spec')] };
    if (r.sp[0] === r.sp[1]) r.sp[1] = SPECIALS.find(s => s.id !== r.sp[0]).id; r.guns = l.filter((g, i) => (g.id === r.main || r.sp.includes(g.id)) && l.findIndex(q => q.id === g.id) === i); return r;
  };
  let kept = store.get('guns', []); if (!Array.isArray(kept)) kept = [];
  /* Einmalig: gespeicherte Schleim- und Schaumwaffen auf die größeren Mengen heben */
  if (!store.get('viel', 0)) { kept = kept.map(o => o && (o.pet === 'schleim' || o.pet === 'schaum') ? { ...o, pm: Math.min(PETS[o.pet].lim[1], (o.pm || 12) * 3), pl: Math.min(180, Math.round((o.pl || 14) * 2.5)) } : o); if (kept.length) store.set('guns', kept); store.set('viel', 1); }
  const guns = kept.map(fixGun).filter(Boolean).slice(0, 60);

  const my = fix({ ...store.get('me', { name: 'Pilot ' + (1 + Math.random() * 89 | 0), ship: 'falke', main: 'mg', sp: ['rakete', 'granate'] }), guns });
  const fresh = () => Object.assign(my, fix({ ...my, guns })); /* Auswahl an die gespeicherten Waffen angleichen */
  const set = Object.assign({ mode: 'duell', level: 'kristall', diff: 0, goal: 5, bots: 1, fair: 1, size: 'm' }, store.get('set', {})); set.seed = seed();
  let mate = null, mateReady = false, ready = false, net = null, role = null; /* null | host | gast */
  let G = null, state = 'title', paused = false, waiting = false, gen = 0, ack = 0, sent = 0, cfgNow = null, attract = true, ended = false, acc = 0, lastT = 0;
  const view = new View($('cv'));
  window.TG = { get G() { return G; }, get net() { return net; }, view, set, my }; /* für Tests und zum Basteln */

  /* ---------- Bildschirme ---------- */
  const screens = ['title', 'duo', 'setup', 'help', 'welten', 'welt', 'waffen', 'waffe'];
  function show(s) {
    state = s; for (const k of screens) $(k).hidden = k !== s;
    $('pause-b').hidden = s !== 'play'; $('pause').hidden = true; $('end').hidden = true; paused = false; Sound.thrust(0);
    if (s === 'setup') drawSetup(); if (s === 'welten') drawWorlds(); if (s === 'waffen') drawGuns(); if (s === 'title' && attract && !G) toAttract();
  }
  const wait = t => { $('wait').hidden = !t; $('wait-t').textContent = t || ''; };
  const note = t => { $('note').textContent = t || ''; };

  /* ---------- Einrichtung ---------- */
  const pressed = (b, on) => b.setAttribute('aria-pressed', on);
  const boxes = (el, list, html, click) => { el.innerHTML = list.map(e => `<button class="pickbox" data-id="${e.id}">${html(e)}</button>`).join(''); for (const b of el.children) b.onclick = () => { Sound.init(); Sound.play('klick'); click(b.dataset.id); }; };
  const MODES = [{ id: 'duell', name: 'Duell', info: 'Jeder gegen jeden, Bots möglich' }, { id: 'wellen', name: 'Gemeinsam', info: WAVES + ' Wellen Bots überleben' }];

  boxes($('modes'), MODES, m => `${m.name}<small>${m.info}</small>`, id => { set.mode = id; changed(); });
  boxes($('levels'), LEVELS, l => `<canvas width="160" height="110"></canvas><b>${l.name}</b><small>${l.info}</small>`, id => { set.level = id; changed(); });
  boxes($('ships'), SHIPS, s => `<canvas width="300" height="150"></canvas>${s.name}<small>${s.trait}</small><span class="bars">Hülle<i style="--v:${s.hp / 1.5}%"></i>Schub<i style="--v:${(s.thrust - 150) / 1.6}%"></i>Wende<i style="--v:${s.turn / 0.086}%"></i></span>`, id => { my.ship = id; picked(); });
  const gun = w => `<canvas width="114" height="114"></canvas><span>${w.name}<small>${w.info}</small></span>`;
  boxes($('mains'), MAINS, gun, id => { my.main = id; picked(); });
  boxes($('specs'), SPECIALS, gun, id => { if (my.sp.includes(id)) return; my.sp = [my.sp[1], id]; picked(); });
  for (const b of [...$('mains').children, ...$('specs').children]) { const c = b.querySelector('canvas').getContext('2d'); c.translate(57, 57); weaponIcon(c, b.dataset.id, 96); }
  $('name').value = my.name; $('name').oninput = () => { my.name = $('name').value.trim().slice(0, 12) || 'Pilot'; picked(true); };

  function opts() {
    const seg = (lab, key, list) => `<div class="lab" style="margin-top:14px">${lab}</div><div class="seg">${list.map(([v, t]) => `<button data-k="${key}" data-v="${v}" aria-pressed="${set[key] === v}">${t}</button>`).join('')}</div>`;
    const solo = !role;
    $('opts').innerHTML = (set.mode === 'duell' ? seg(solo ? 'Gegner' : 'Bots als Mitspieler', 'bots', solo ? [[1, 'Ein Bot'], [2, 'Zwei'], [3, 'Drei']] : [[0, 'Keine'], [1, 'Einer'], [2, 'Zwei'], [3, 'Drei']]) + seg('Gewonnen hat, wer zuerst so oft trifft', 'goal', [[3, '3'], [5, '5'], [10, '10'], [15, '15']]) : '') + (set.mode === 'wellen' || set.bots ? seg('Stärke der Bots', 'diff', DIFFS.map(d => [d.id, d.name])) : '') + seg('Eigene Waffen', 'fair', [[1, 'Ausgeglichen'], [0, 'Ohne Grenzen']]);
    for (const b of $('opts').querySelectorAll('button')) b.onclick = () => { set[b.dataset.k] = +b.dataset.v; Sound.play('klick'); changed(); };
  }
  function drawSetup() {
    if (!role && !set.bots) set.bots = 1;
    /* eigene Welten: der Gast sieht die, die der Gastgeber gewählt hat */
    if (role !== 'gast') { set.own = worlds.find(w => w.id === set.level) || null; if (!set.own && !LEVELS.some(l => l.id === set.level)) set.level = 'kristall'; }
    const ow = role === 'gast' ? (set.own ? [set.own] : []) : worlds; $('own').textContent = ''; $('own-l').hidden = role === 'gast' && !ow.length; $('own-e').hidden = !!role;
    for (const w of ow) { const b = card(w); b.onclick = () => { Sound.play('klick'); set.level = w.id; changed(); }; $('own').append(b); }
    if (!ow.length) { const p = document.createElement('p'); p.className = 'dim'; p.textContent = 'Noch keine. Im Editor baust du deine erste.'; $('own').append(p); }
    $('setup').classList.toggle('guest', role === 'gast');
    for (const b of $('modes').children) pressed(b, b.dataset.id === set.mode);
    for (const b of [...$('levels').children, ...$('own').querySelectorAll('button')]) pressed(b, b.dataset.id === set.level);
    for (const b of $('ships').children) pressed(b, b.dataset.id === my.ship);
    fresh(); $('gun-e').hidden = !!role;
    for (const [box, slot] of [['mains', 'main'], ['specs', 'spec']]) {
      for (const b of $(box).querySelectorAll('.own')) b.remove();
      for (const g of guns) if (g.slot === slot) { const b = gunCard(g); b.classList.add('own'); b.onclick = () => { Sound.play('klick'); if (slot === 'main') my.main = g.id; else if (!my.sp.includes(g.id)) my.sp = [my.sp[1], g.id]; picked(); }; $(box).append(b); }
    }
    for (const b of $('mains').children) pressed(b, b.dataset.id === my.main);
    for (const b of $('specs').children) pressed(b, my.sp.includes(b.dataset.id));
    const col = COLORS[role === 'gast' ? 1 : 0];
    for (const b of $('ships').children) { const c = b.querySelector('canvas').getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 300, 150); c.drawImage(glow(col), 45, -30, 210, 210); c.translate(150, 75); c.rotate(-0.35); c.scale(4.3, 4.3); drawShip(c, b.dataset.id, col); }
    { const z = $('sizes'); z.textContent = ''; for (const q of SIZES.slice(0, 3)) { const b = document.createElement('button'); b.textContent = q.name; pressed(b, set.size === q.id); b.onclick = () => { Sound.play('klick'); set.size = q.id; changed(); }; z.append(b); } }
    opts(); $('reroll').hidden = role === 'gast';
    const g = $('go'), mt = $('mate');
    if (!role) { g.textContent = 'Los'; g.disabled = false; mt.textContent = ''; }
    else if (role === 'gast') { g.textContent = ready ? 'Doch nicht bereit' : 'Bereit'; g.disabled = false; mt.textContent = ready ? 'Warte auf den Start' : (mate ? mate.name + ' stellt ein' : ''); }
    else { g.textContent = mateReady ? 'Los' : 'Warte auf Bereit'; g.disabled = !mateReady; mt.textContent = mate ? mate.name + (mateReady ? ' ist bereit' : ' wählt noch') : ''; }
    thumbs();
  }
  /* echte Vorschau der Höhlen, eine nach der anderen */
  const thumbMap = new Map(); let thumbJob = 0;
  function thumbs() {
    const job = ++thumbJob, here = state, list = here === 'setup' ? [...$('levels').children, ...$('own').querySelectorAll('button')] : [...$('w-list').querySelectorAll('.pickbox')], todo = [];
    const paint = (b, im) => { b.querySelector('canvas').getContext('2d').putImageData(im, 0, 0); };
    for (const b of list) {
      const own = worlds.find(w => w.id === b.dataset.id) || (set.own && set.own.id === b.dataset.id ? set.own : null), key = own ? JSON.stringify(own) : b.dataset.id + set.size + set.seed;
      if (thumbMap.has(key)) paint(b, thumbMap.get(key)); else todo.push([b, key, own]);
    }
    const next = () => {
      if (job !== thumbJob || state !== here || !todo.length) return; const [b, key, own] = todo.shift(), w = new World(own || b.dataset.id, set.seed, set.size), im = new ImageData(160, 110); drawWorld(w, im);
      const ux = 160 / w.W, uy = 110 / w.H; for (const p of w.pads) for (let x = Math.max(0, p.x * ux - 4 | 0); x < Math.min(160, p.x * ux + 4); x++) for (let y = p.y * uy | 0; y < p.y * uy + 2; y++) { const o = (y * 160 + x) * 4; im.data[o] = 123; im.data[o + 1] = 227; im.data[o + 2] = 140; }
      if (thumbMap.size > 60) thumbMap.delete(thumbMap.keys().next().value); thumbMap.set(key, im); paint(b, im); setTimeout(next, 30);
    }; setTimeout(next, 60);
  }
  function changed() { set.own = worlds.find(w => w.id === set.level) || null; store.set('set', { mode: set.mode, level: set.level, diff: set.diff, goal: set.goal, bots: set.bots, fair: set.fair, size: set.size }); if (role === 'host') sendLobby(); drawSetup(); }
  function picked(q) { fresh(); store.set('me', { ...my, guns: [] }); if (net) net.ctl({ k: 'wahl', me: my, ready }); if (!q) drawSetup(); }
  const sendLobby = () => { if (!net) return; set.own = worlds.find(w => w.id === set.level) || null; net.ctl({ k: 'lobby', set, me: my }); };
  $('reroll').onclick = () => { set.seed = seed(); changed(); };
  const tab = n => { [...$('tabs').children].forEach((b, i) => b.setAttribute('aria-selected', i === n)); for (let i = 0; i < 3; i++) $('p' + i).hidden = i !== n; $('panes').scrollTop = 0; };
  [...$('tabs').children].forEach((b, i) => b.onclick = () => tab(i)); tab(0);
  $('go').onclick = () => {
    Sound.init(); document.activeElement && document.activeElement.blur();
    if (role === 'gast') { ready = !ready; picked(); } else start();
  };

  /* ---------- Eigene Welten ---------- */
  const worlds = (Array.isArray(store.get('worlds', [])) ? store.get('worlds', []) : []).map(fixWorld).filter(Boolean).slice(0, 40); TG.worlds = worlds;
  const wnote = t => { $('w-note').textContent = t || ''; };
  function saveWorlds() { store.set('worlds', worlds); const ok = store.get('worlds', []).length === worlds.length; if (!ok) wnote('Der Speicher dieses Browsers ist voll oder gesperrt. Sichere die Welt über „Code teilen“.'); return ok; }
  function card(w) { const b = document.createElement('button'), c = document.createElement('canvas'), n = document.createElement('b'), i = document.createElement('small'); b.className = 'pickbox'; b.dataset.id = w.id; c.width = 160; c.height = 110; n.textContent = w.name; const m = Object.keys(w.mats).map(k => MATS[k].name); i.textContent = (w.size === 'm' ? '' : sizeOf(w.size).name + ', ') + LAYS.find(l => l.id === w.lay).name + (m.length ? ' mit ' + m.slice(0, 2).join(', ') + (m.length > 2 ? ' …' : '') : ''); b.append(c, n, i); return b; }
  function drawWorlds() {
    const L = $('w-list'); L.textContent = '';
    for (const w of worlds) {
      const d = document.createElement('div'), b = card(w), r = document.createElement('div'); d.className = 'wcard'; r.className = 'wact'; b.onclick = () => { Sound.play('klick'); show('welt'); editor.open(w); };
      const act = (t, f) => { const a = document.createElement('button'); a.textContent = t; a.onclick = () => { Sound.play('klick'); f(a); }; r.append(a); };
      act('Code teilen', async () => { const code = await worldToCode(w); try { if (navigator.share) { await navigator.share({ title: w.name, text: code }); return; } } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(code); wnote('Code von „' + w.name + '“ kopiert.'); } catch (e) { $('w-code').value = code; wnote('Der Code steht unten im Feld. Markier und kopier ihn dort.'); } });
      act('Kopie', () => { const k = fixWorld(w); k.id = uid(); k.name = (w.name + ' 2').slice(0, 18); worlds.unshift(k); saveWorlds(); drawWorlds(); });
      act('Löschen', a => { if (a.dataset.s) { worlds.splice(worlds.indexOf(w), 1); saveWorlds(); drawWorlds(); } else { a.dataset.s = 1; a.textContent = 'Wirklich?'; setTimeout(() => { delete a.dataset.s; a.textContent = 'Löschen'; }, 2600); } });
      d.append(b, r); L.append(d);
    }
    thumbs();
  }
  $('w-new').onclick = () => { Sound.init(); Sound.play('klick'); if (worlds.length >= 40) { wnote('40 Welten sind das Maximum. Lösch erst eine.'); return; } const w = newWorld('Meine Welt ' + (worlds.length + 1)); rollWorld(w); wnote(''); show('welt'); editor.open(w); };
  $('w-load').onclick = async () => { const w = await codeToWorld($('w-code').value); if (!w) { wnote('Das ist kein gültiger Welten-Code.'); return; } if (worlds.some(x => x.id === w.id)) w.id = uid(); worlds.unshift(w); worlds.length = Math.min(40, worlds.length); saveWorlds(); $('w-code').value = ''; wnote('„' + w.name + '“ ist geladen.'); drawWorlds(); };
  const keepWorld = s => { const w = fixWorld(s), i = worlds.findIndex(x => x.id === w.id); if (i < 0) worlds.unshift(w); else worlds[i] = w; saveWorlds(); set.level = w.id; changedQuiet(); };
  const changedQuiet = () => { set.own = worlds.find(w => w.id === set.level) || null; store.set('set', { mode: set.mode, level: set.level, diff: set.diff, goal: set.goal, bots: set.bots, fair: set.fair, size: set.size }); };
  function testWorld(s) { keepWorld(s); testing = 'welt'; begin({ level: s.id, own: s, seed: s.seed, mode: 'duell', goal: 5, bots: 1, diff: 0, players: [{ ...my }] }); }
  const editor = new Editor({ click: () => { Sound.init(); Sound.play('klick'); }, close: s => { keepWorld(s); show('welten'); }, test: testWorld }); TG.editor = editor;

  /* ---------- Eigene Waffen ---------- */
  const gnote = t => { $('g-note').textContent = t || ''; };
  const what = g => g.stick ? 'Mine' : [g.n > 1 ? g.n + ' Geschosse' : '', g.home ? 'Zielsuche' : '', g.bounce ? 'prallt ab' : '', g.dig ? 'bohrt' : '', g.burst ? 'Splitter' : '', g.eff ? EFFS.find(e => e[0] === g.eff)[1] : ''].filter(Boolean).slice(0, 2).join(', ') || (g.sd ? 'Explosiv' : 'Direkttreffer');
  function gunCard(g) { const b = document.createElement('button'), c = document.createElement('canvas'), s = document.createElement('span'), i = document.createElement('small'), x = c.getContext('2d'); b.className = 'pickbox'; b.dataset.id = g.id; c.width = c.height = 114; x.translate(57, 57); weaponIcon(x, { own: g }, 96); s.textContent = g.name; i.textContent = what(g) + ' · Stärke ' + gunPower(g); s.append(i); b.append(c, s); return b; }
  function saveGuns() { store.set('guns', guns); fresh(); store.set('me', { ...my, guns: [] }); const ok = store.get('guns', []).length === guns.length; if (!ok) gnote('Der Speicher dieses Browsers ist voll oder gesperrt. Sichere die Waffe über „Code teilen“.'); return ok; }
  function drawGuns() {
    const L = $('g-list'); L.textContent = '';
    for (const g of guns) {
      const d = document.createElement('div'), b = gunCard(g), r = document.createElement('div'); d.className = 'wcard'; r.className = 'wact'; b.onclick = () => { Sound.play('klick'); show('waffe'); gunEd.open(g); };
      const act = (t, f) => { const a = document.createElement('button'); a.textContent = t; a.onclick = () => { Sound.play('klick'); f(a); }; r.append(a); };
      act('Code teilen', async () => { const code = await gunToCode(g); try { if (navigator.share) { await navigator.share({ title: g.name, text: code }); return; } } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(code); gnote('Code von „' + g.name + '“ kopiert.'); } catch (e) { $('g-code').value = code; gnote('Der Code steht unten im Feld. Markier und kopier ihn dort.'); } });
      act('Kopie', () => { const k = fixGun(g); k.id = 'g' + uid().slice(1); k.name = (g.name + ' 2').slice(0, 16); guns.unshift(k); guns.length = Math.min(60, guns.length); saveGuns(); drawGuns(); });
      act('Löschen', a => { if (a.dataset.s) { guns.splice(guns.indexOf(g), 1); saveGuns(); drawGuns(); } else { a.dataset.s = 1; a.textContent = 'Wirklich?'; setTimeout(() => { delete a.dataset.s; a.textContent = 'Löschen'; }, 2600); } });
      d.append(b, r); L.append(d);
    }
  }
  const keepGun = s => { const g = fixGun(s), i = guns.findIndex(x => x.id === g.id); if (i < 0) guns.unshift(g); else guns[i] = g; saveGuns(); return g; };
  function testGun(s) { const g = keepGun(s), p = { ...my, guns: [g, ...my.guns] }; if (g.slot === 'main') p.main = g.id; else p.sp = [g.id, my.sp.find(i => i !== g.id)]; testing = 'waffe'; begin({ level: 'pilz', seed: seed(), mode: 'duell', goal: 5, bots: 1, diff: 0, fair: set.fair, players: [p] }); }
  const gunEd = new GunEditor({ ship: () => my.ship, fair: () => set.fair === 0 ? 0 : 1, setFair: v => { set.fair = v; changedQuiet(); }, click: () => { Sound.init(); Sound.play('klick'); }, close: s => { keepGun(s); show('waffen'); }, test: testGun }); TG.gunEd = gunEd; TG.guns = guns;
  const newG = slot => { Sound.init(); Sound.play('klick'); if (guns.length >= 60) { gnote('60 Waffen sind das Maximum. Lösch erst eine.'); return; } const g = newGun(slot); rollGun(g, slot); gnote(''); show('waffe'); gunEd.open(g, false); };
  $('g-new').onclick = () => newG('main'); $('g-new2').onclick = () => newG('spec'); $('gun-e').onclick = () => { Sound.init(); show('waffen'); }; $('waffen-back').onclick = () => show('title');
  $('g-load').onclick = async () => { const g = await codeToGun($('g-code').value); if (!g) { gnote('Das ist kein gültiger Waffen-Code.'); return; } if (guns.some(x => x.id === g.id)) g.id = 'g' + uid().slice(1); guns.unshift(g); guns.length = Math.min(60, guns.length); saveGuns(); $('g-code').value = ''; gnote('„' + g.name + '“ ist geladen.'); drawGuns(); };
  for (const b of document.querySelectorAll('.edtabs button')) b.onclick = () => { Sound.play('klick'); show(b.dataset.s); };

  /* ---------- Titel, Verbindung ---------- */
  $('b-solo').onclick = () => { Sound.init(); show('setup'); };
  $('b-edit').onclick = $('own-e').onclick = () => { Sound.init(); show('welten'); }; $('welten-back').onclick = () => show('title');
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
      case 'lobby': if (role !== 'gast') return; { const s = m.set || {}; set.mode = s.mode === 'wellen' ? 'wellen' : 'duell'; set.own = fixWorld(s.own); set.level = set.own ? set.own.id : byId(LEVELS, s.level).id; for (const k of ['diff', 'goal', 'bots', 'seed', 'fair']) set[k] = Number(s[k]) || 0; set.size = ['s', 'm', 'l'].includes(s.size) ? s.size : 'm'; mate = fix(m.me || {}); if (state !== 'setup') { ready = false; if (state === 'play') toAttract(); show('setup'); } else drawSetup(); } break;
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
    const cfg = { level: set.level, own: set.own || null, size: set.size, seed: set.seed, mode: set.mode, goal: set.goal, bots: set.bots, diff: set.diff, fair: set.fair, players };
    if (role === 'host') net.ctl({ k: 'start', cfg });
    begin(cfg);
  }
  function drop() { if (!G) return; const w = G.world; for (const c of [w.canvas, w.back, w.mini]) if (c) c.width = c.height = 0; G = null; }
  function begin(cfg) {
    const own = cfg.own ? fixWorld(cfg.own) : null;
    cfg = { level: own ? own.id : byId(LEVELS, cfg.level).id, own, size: ['s', 'm', 'l'].includes(cfg.size) ? cfg.size : 'm', seed: cfg.seed >>> 0, mode: cfg.mode === 'wellen' ? 'wellen' : 'duell', goal: clamp(cfg.goal | 0, 1, 50), bots: clamp(cfg.bots | 0, 0, 3), diff: clamp(cfg.diff | 0, 0, 2), fair: cfg.fair === 0 ? 0 : 1, players: cfg.players.slice(0, 2).map(fix) };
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
  let attractT = 0, testing = '';
  function toAttract() {
    attract = true; drop(); clearTimeout(attractT); if (testing) return;
    attractT = setTimeout(() => { if (!attract || G) return; const l = LEVELS[Math.random() * LEVELS.length | 0].id; G = new Game({ level: l, seed: seed(), mode: 'duell', goal: 999, bots: 3, diff: 1, players: [] }, 0, true); G.wait = 0; G.world.paint(); view.star = null; Object.assign(view, { parts: [], arcs: [], feed: [], msg: null }); }, 50);
  }
  function finish() {
    ended = true; const win = G.over.team, me = G.my, won = me && win === me.team, wv = G.cfg.mode === 'wellen';
    const best = G.ships.find(s => s.team === win);
    $('end-h').textContent = wv ? (won ? 'Höhle gesichert' : 'Höhle verloren') : won ? 'Gewonnen' : (best ? best.name + ' gewinnt' : 'Verloren'); $('end-h').style.color = won ? 'var(--mint)' : 'var(--glut)';
    $('end-t').textContent = wv ? (won ? 'Alle ' + WAVES + ' Wellen überstanden.' : 'Bis Welle ' + G.wave + ' von ' + WAVES + ' gekommen.') : '';
    const r = $('res'); r.textContent = ''; const row = (a, b, c, cls, col) => { const d = document.createElement('div'); if (cls) d.className = cls; for (const t of [a, b, c]) { const s = document.createElement('span'); s.textContent = t; if (col && t === a) s.style.color = col; d.append(s); } r.append(d); };
    row('', 'Abschüsse', 'Verluste', 'h'); for (const s of [...G.ships].filter(s => !wv || s.human).sort((a, b) => b.kills - a.kills)) row(s.name, s.kills, s.deaths, '', COLORS[s.col]);
    $('e-menu').textContent = testing ? 'Zurück zum Editor' : 'Andere Einstellungen'; $('e-again').hidden = role === 'gast'; $('e-menu').hidden = role === 'gast'; if (role === 'gast') $('end-t').textContent += ' ' + (mate ? mate.name : 'Der Gastgeber') + ' entscheidet, wie es weitergeht.';
    Sound.play(won ? 'sieg' : 'aus', 1); $('pause').hidden = true; $('end').hidden = false;
  }
  $('e-again').onclick = () => { if (testing) { testing === 'welt' ? testWorld(editor.s) : testGun(gunEd.s); return; } set.seed = seed(); start(); };
  $('e-menu').onclick = () => { if (testing) { backToEditor(); return; } if (role === 'host') { mateReady = false; sendLobby(); } toAttract(); show('setup'); };
  $('pause-b').onclick = () => { if (ended) return; paused = !role; $('pause-t').textContent = role ? 'Das Spiel läuft auf beiden Geräten weiter.' : ''; $('p-end').textContent = testing ? 'Zurück zum Editor' : 'Spiel verlassen'; $('p-zero').hidden = opt.mode !== 'gyro'; $('pause').hidden = false; ctl.reset(); Sound.thrust(0); };
  $('p-go').onclick = () => { paused = false; $('pause').hidden = true; lastT = performance.now(); };
  $('p-snd').onclick = () => { Sound.on = !Sound.on; $('p-snd').textContent = Sound.on ? 'Ton aus' : 'Ton an'; Sound.thrust(0); };
  const backToEditor = () => { const t = testing; toAttract(); testing = ''; show(t); (t === 'welt' ? editor : gunEd).resume(); };
  $('p-end').onclick = $('wait-x').onclick = () => { if (testing) { backToEditor(); return; } const duo = !!role; leave(); if (!attract) toAttract(); show(duo ? 'title' : 'setup'); };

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
  const tryout = new Tryout($('try'), opt, () => my.ship), saveOpt = () => { store.set('opt', opt); TG.tryout = tryout; store.set('lay', lay); };
  boxes($('steer'), STEER, m => m.name, id => { opt.mode = id; tryout.st.up(); if (id === 'gyro') Gyro.start().then(() => setTimeout(gyroNote, 1200)); drawOpt(); });
  const gyroNote = () => { $('o-gynote').textContent = opt.mode === 'gyro' ? Gyro.hint() : ''; };
  /* Safari vergisst die Erlaubnis beim Neuladen, deshalb bei der nächsten Berührung erneut fragen */
  addEventListener('click', () => { if (opt.mode === 'gyro' && Gyro.state === 'aus') Gyro.start(); }, true);
  function drawOpt() {
    for (const b of $('steer').children) pressed(b, b.dataset.id === opt.mode);
    $('steer-info').textContent = byId(STEER, opt.mode).info + '.';
    const f = $('sliders'); f.innerHTML = '';
    for (const [k, name, a, b, st, unit, only] of SLIDERS) {
      const spin = opt.mode === 'klassisch' || opt.mode === 'gyro' && opt.gy === 'dreht'; if (only && !only.split(' ').includes(opt.mode) || k === 'curve' && !spin || k === 'rt' && !opt.rev) continue; const max = k === 'turn' && !spin ? 100 : b;
      const l = document.createElement('label'); l.className = 'sl'; l.innerHTML = `<span>${name}</span><output></output><input type="range" id="o-${k}" min="${a}" max="${max}" step="${st}">`;
      const i = l.lastChild, out = l.children[1], say = () => { out.textContent = String(+(+i.value).toFixed(2)).replace('.', ',') + unit; }; i.value = opt[k]; say();
      i.oninput = () => { opt[k] = +i.value; say(); ctl.layout(); saveOpt(); }; f.append(l); i.setAttribute('aria-label', name); hilfe(l.firstChild, l, 'steer', k, name);
    }
    for (const b of $('o-rev').querySelectorAll('button')) pressed(b, (b.dataset.v === '1') === opt.rev); $('o-revt').textContent = opt.rev ? byId(STEER, opt.mode).rev : '';
    $('o-gyro').hidden = opt.mode !== 'gyro'; for (const b of $('o-gy').children) pressed(b, b.dataset.v === opt.gy); pressed($('o-flip'), opt.flip);
    $('o-follow').hidden = opt.mode === 'zonen' || opt.mode === 'gyro'; for (const b of $('o-follow').querySelectorAll('button')) pressed(b, (b.dataset.v === '1') === opt.follow);
    ctl.layout(); saveOpt();
  }
  for (const b of $('o-follow').querySelectorAll('button')) b.onclick = () => { opt.follow = b.dataset.v === '1'; Sound.play('klick'); drawOpt(); };
  for (const b of $('o-rev').querySelectorAll('button')) b.onclick = () => { opt.rev = b.dataset.v === '1'; tryout.st.up(); tryout.rb.id = null; Sound.play('klick'); drawOpt(); };
  for (const b of $('o-gy').children) b.onclick = () => { opt.gy = b.dataset.v; Gyro.zero(); Sound.play('klick'); drawOpt(); };
  $('o-flip').onclick = () => { opt.flip = !opt.flip; Sound.play('klick'); drawOpt(); }; $('o-zero').onclick = $('p-zero').onclick = () => { Gyro.zero(); Sound.play('klick'); };
  const openOpt = () => { setTimeout(gyroNote, 1200); Sound.init(); ctl.reset(); $('einst').hidden = false; $('o-form').scrollTop = 0; drawOpt(); };
  $('b-opt').onclick = $('p-opt').onclick = openOpt;
  $('einst-back').onclick = () => { $('einst').hidden = true; tryout.st.up(); };
  $('o-std').onclick = () => { const { mode, rev } = opt; Object.assign(opt, OPT0, { mode, rev }); drawOpt(); };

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
    hand.rev.hidden = !ctl.hasRb; if (sel === 'rev' && !ctl.hasRb) sel = 'fire';
    for (const { id } of ITEMS) {
      const b = ctl.box[id], d = hand[id]; Object.assign(d.style, { left: b.x - b.w / 2 + 'px', top: b.y - b.h / 2 + 'px', width: b.w + 'px', height: b.h + 'px' }); d.classList.toggle('on', id === sel);
      const w = { fire: my.main, s1: my.sp[0], s2: my.sp[1] }[id], cv = d.firstChild; cv.hidden = !w;
      const own = w && guns.find(g => g.id === w);
      if (w) { const n = Math.round(b.w * 2); if (cv.width !== n || cv.dataset.w !== w) { cv.width = cv.height = n; cv.dataset.w = w; const c = cv.getContext('2d'); c.translate(n / 2, n / 2); weaponIcon(c, own ? { own } : w, n * 0.46); } }
    }
    /* Überschneidungen melden, denn dann trifft der Daumen das Falsche */
    const T = ['stick', 'fire', 's1', 's2', 'pause', ...(ctl.hasRb ? ['rev'] : [])], bad = []; for (const { id } of ITEMS) hand[id].classList.remove('bad');
    T.forEach((p, i) => T.slice(i + 1).forEach(q => { const a = ctl.box[p], b = ctl.box[q]; if (Math.hypot(a.x - b.x, a.y - b.y) < (a.w + b.w) / 2 - 3) { bad.push([p, q]); hand[p].classList.add('bad'); hand[q].classList.add('bad'); } }));
    const nm = id => ITEMS.find(i => i.id === id).name, sl = $('e-size'), st = sel === 'stick';
    $('e-name').textContent = nm(sel); $('e-warn').textContent = bad.length ? nm(bad[0][0]) + ' und ' + nm(bad[0][1]) + ' überlappen sich' : 'Ziehen zum Verschieben, antippen für die Größe';
    $('e-warn').classList.toggle('w', !!bad.length); sl.min = st ? 40 : 60; sl.max = st ? 110 : 180; sl.value = st ? opt.size : ctl.box[sel].k * 100;
    $('e-div').hidden = opt.mode !== 'zonen'; Object.assign($('e-div').style, { top: ctl.stick.div + 'px', left: ctl.left ? '0' : '55%' });
  }
  $('e-size').oninput = () => { const v = +$('e-size').value; if (sel === 'stick') { opt.size = v; ctl.layout(); } else ctl.put(sel, null, null, v / 100); drawEdit(); saveOpt(); };
  $('e-flip').onclick = () => { const xs = ITEMS.map(({ id }) => [id, ctl.box[id].x, ctl.box[id].y]); for (const [id, x, y] of xs) if (['stick', 'fire', 's1', 's2', 'rev'].includes(id)) ctl.put(id, view.w - x, y); drawEdit(); saveOpt(); };
  $('e-std').onclick = () => { lay[ctl.side] = {}; ctl.layout(); drawEdit(); saveOpt(); };
  $('o-edit').onclick = () => { $('edit').hidden = false; ctl.layout(); drawEdit(); };
  $('e-ok').onclick = () => { $('edit').hidden = true; saveOpt(); drawOpt(); };

  /* ---------- Schleife ---------- */
  function loop(now) {
    requestAnimationFrame(loop); const dt = clamp((now - lastT) / 1000 || 0, 0, 0.1); lastT = now;
    if (!$('einst').hidden) { if ($('edit').hidden) tryout.tick(dt, view.big); if (attract || paused) return; }
    if (state === 'waffe') { gunEd.tick(dt); return; } /* Schießstand läuft auch ohne Spiel im Hintergrund */
    if (!G || !G.world.canvas) { if (state !== 'play') { view.c.setTransform(1, 0, 0, 1, 0, 0); view.c.fillStyle = '#1d1420'; view.c.fillRect(0, 0, view.cv.width, view.cv.height); } return; }
    if (state === 'setup' || state === 'welten' || state === 'welt' || state === 'waffen') return; /* Menü deckt alles ab */
    const run = attract || (!paused && !waiting);
    if (run) {
      if (!attract && G.wait > 0) Gyro.zero(); /* so wie du es beim Start hältst, ist geradeaus */
      if (!attract) { G.input = $('pause').hidden ? ctl.read(G.my ? G.my.a : 0) : { aim: null, turn: 0, th: false, f: 0 }; const me = G.my; Sound.thrust(me && me.alive && me.th ? me.rv ? 0.65 : 1 : 0); }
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
