'use strict';
/* Verbindung zwischen zwei Geräten über WebRTC (PeerJS).
   Der öffentliche PeerJS-Vermittler bringt die Geräte nur zusammen, danach
   fließen die Spieldaten direkt. Zwei Kanäle: ctl (in Reihenfolge) und rt (Spielzustand). */

const PRE = 'tiefenglut-v1-'; /* bleibt gleich, damit verschiedene Versionen sich finden und melden können */

class Net {
  constructor(on) { this.on = on; this.seen = 0; this.ping = 0; this.up = false; this.n = 0; this.dead = false; }

  static code() { const a = 'ABCDEFGHKLMNPRSTUVWXYZ', r = crypto.getRandomValues(new Uint8Array(5)); return [...r].map(v => a[v % a.length]).join(''); }
  static clean(s) { return (s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5); }

  host(code) {
    this.role = 'host'; this.code = code;
    const p = this.peer = new Peer(PRE + code, window.TG_PEER || { debug: 0 });
    p.on('open', () => this.on('raum', code));
    p.on('connection', c => {
      if (c.label === 'ctl') {
        this.on('stufe', 'Gerät gefunden, baue die Direktverbindung auf …'); this.watch(c);
        const open = () => {
          if (c.tgOpen) return; c.tgOpen = true;
          if (this.c && this.up && c.peer !== this.guest && Date.now() - this.seen < 4500) { c.send({ k: 'voll' }); setTimeout(() => c.close(), 600); return; }
          this.c = c; this.guest = c.peer; this.live();
        };
        c.on('open', open);
        c.on('data', m => { open(); if (c === this.c) this.got(m); });
        c.on('close', () => { if (c === this.c) this.lost(); });
      } else { c.on('open', () => { if (!this.guest || c.peer === this.guest || !this.up) this.r = c; }); c.on('data', m => { if (c.peer === this.guest) this.got(m); }); }
    });
    this.common(p);
  }

  join(code) {
    this.role = 'gast'; this.code = code; this.tries = 0;
    const p = this.peer = new Peer(window.TG_PEER || { debug: 0 });
    p.on('open', () => this.dial());
    this.common(p);
  }

  dial() {
    if (this.dead || this.up) return;
    clearTimeout(this.dt); this.tries++;
    for (const o of [this.c, this.r]) try { o && o.close(); } catch (e) {}
    this.c = this.r = null; this.on('stufe', this.tries > 1 ? 'Neuer Versuch (' + this.tries + ') …' : 'Suche das Spiel …');
    const c = this.c = this.peer.connect(PRE + this.code, { label: 'ctl', reliable: true, serialization: 'json' });
    const r = this.r = this.peer.connect(PRE + this.code, { label: 'rt', reliable: false, serialization: 'json' });
    if (!c) { this.retry(); return; }
    this.watch(c);
    c.on('open', () => { if (c === this.c) this.live(); });
    c.on('data', m => { if (c === this.c) { if (!this.up) this.live(); this.got(m); } });
    c.on('close', () => { if (c === this.c) this.lost(); });
    r.on('data', m => { if (r === this.r) this.got(m); });
    this.dt = setTimeout(() => { if (!this.up) this.retry(); }, 12000);
  }

  retry() {
    if (this.dead) return;
    if (this.was ? this.tries > 14 : this.tries >= 3) { const d = this.diag; this.on('fehler', (this.was ? 'Die Verbindung ließ sich nicht wiederherstellen.' : 'Kein Kontakt zum anderen Gerät. Am zuverlässigsten klappt es, wenn beide im selben WLAN sind, ohne VPN und Privat-Relay.') + (d ? ' [Technik: ' + d + ']' : '')); return; }
    this.dt = setTimeout(() => { if (this.peer.disconnected && !this.peer.destroyed) this.peer.reconnect(); setTimeout(() => this.dial(), 500); }, 1500);
  }

  /* Merkt sich, wie weit der Verbindungsaufbau kam: Wege dieses und des anderen Geräts */
  watch(c) {
    const iv = setInterval(async () => {
      const pc = c.peerConnection; if (this.dead || this.up || !pc || pc.signalingState === 'closed') { clearInterval(iv); return; }
      try {
        const l = new Set(), r = new Set(); (await pc.getStats()).forEach(s => { if (s.type === 'local-candidate') l.add(s.candidateType); if (s.type === 'remote-candidate') r.add(s.candidateType); });
        if (this.dead || this.up) return; this.diag = pc.iceConnectionState + ', hier ' + ([...l].join('/') || 'nichts') + ', dort ' + ([...r].join('/') || (pc.remoteDescription ? 'nichts' : 'keine Antwort')); this.on('technik', this.diag);
      } catch (e) {}
    }, 1000);
  }

  common(p) {
    clearInterval(this.iv);
    p.on('error', e => {
      if (this.dead) return;
      if (e.type === 'unavailable-id') { p.destroy(); this.host(Net.code()); }
      else if (e.type === 'peer-unavailable') { if (this.was) { clearTimeout(this.dt); this.retry(); } else this.on('fehler', 'Zu diesem Code gibt es kein offenes Spiel. Stimmt er, und ist das Spiel auf dem anderen Gerät noch offen?'); }
      else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { if (!this.up && !this.was) this.on('fehler', 'Der Vermittlungsdienst ist gerade nicht erreichbar. Prüfe die Internetverbindung und versuch es noch einmal.'); }
      else if (e.type === 'browser-incompatible') this.on('fehler', 'Dieser Browser kann keine Direktverbindung aufbauen. Öffne den Link in Safari.');
    });
    p.on('disconnected', () => { if (!this.dead) setTimeout(() => { if (!this.dead && p.disconnected && !p.destroyed) p.reconnect(); }, 1200); });
    this.iv = setInterval(() => {
      if (!this.up) return;
      if (Date.now() - this.seen > 6000) { this.lost(); return; }
      this.ctl({ k: 'p', t: Date.now() });
    }, 1000);
  }

  live() { clearTimeout(this.dt); this.up = true; this.was = true; this.tries = 0; this.seen = Date.now(); this.on('da'); }
  lost() {
    if (!this.up || this.dead) return; this.up = false; const c = this.c, r = this.r; this.c = this.r = null;
    try { c && c.close(); r && r.close(); } catch (e) {}
    this.on('weg'); if (this.role === 'gast') this.retry();
  }
  got(m) {
    if (!m || typeof m !== 'object') return; this.seen = Date.now();
    if (m.k === 'teil') {
      if (m.i === 0) this.buf = []; if (!this.buf || m.i !== this.buf.length || m.n > 60 || typeof m.s !== 'string') { this.buf = null; return; }
      this.buf.push(m.s); if (this.buf.length < m.n) return; try { m = JSON.parse(this.buf.join('')); } catch (e) { return; } this.buf = null;
    }
    if (m.k === 'p') this.ctl({ k: 'q', t: m.t }); else if (m.k === 'q') this.ping = Date.now() - m.t; else this.on('msg', m);
  }
  /* Große Nachrichten (eigene Welten) in Stücken, der Kanal hält die Reihenfolge ein */
  ctl(m) {
    if (!this.c || !this.c.open) return; const s = JSON.stringify(m); if (s.length < 5000) { this.c.send(m); return; }
    const n = Math.ceil(s.length / 4000); for (let i = 0; i < n; i++) this.c.send({ k: 'teil', i, n, s: s.slice(i * 4000, i * 4000 + 4000) });
  }
  rt(m) {
    m.n = ++this.n; const c = this.r && this.r.open ? this.r : this.c; if (!c || !c.open) return;
    if (c.dataChannel && c.dataChannel.bufferedAmount > 60000) return; c.send(m);
  }
  wake() { if (this.peer && this.peer.disconnected && !this.peer.destroyed && !this.dead) this.peer.reconnect(); }
  end() { this.dead = true; clearInterval(this.iv); clearTimeout(this.dt); this.ctl({ k: 'tschuess' }); const p = this.peer; setTimeout(() => { try { p.destroy(); } catch (e) {} }, 250); }
}
