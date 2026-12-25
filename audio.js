'use strict';
/* Alle Klänge werden live erzeugt, es gibt keine Tondateien. */
const Sound = {
  on: true, last: {},
  init() { /* erst nach einer Berührung erlaubt */
    if (this.ac) { if (this.ac.state !== 'running') this.ac.resume().catch(() => {}); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    try {
      const ac = this.ac = new A(); this.out = ac.createGain(); this.out.gain.value = 0.55;
      const cp = ac.createDynamicsCompressor(); this.out.connect(cp); cp.connect(ac.destination);
      const n = this.noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource(); s.buffer = n; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 330; this.jet = ac.createGain(); this.jet.gain.value = 0; s.connect(f); f.connect(this.jet); this.jet.connect(this.out); s.start();
      ac.resume().catch(() => {});
    } catch (e) { this.ac = null; }
  },
  thrust(v) { if (this.ac) this.jet.gain.setTargetAtTime(this.on ? v * 0.42 : 0, this.ac.currentTime, 0.06); },
  hush(l, v, t, f0, f1, q = 0.8, type = 'lowpass') {
    const a = this.ac, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + l); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + l);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random() * 0.8); s.stop(t + l);
  },
  tone(l, v, t, f0, f1, type = 'square') {
    const a = this.ac, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + l);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + l); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + l);
  },
  play(n, v = 1, p = 1) {
    if (!n || !this.on || !this.ac || this.ac.state !== 'running' || v < 0.04) return;
    const t = this.ac.currentTime, gap = { mg: 0.05, tick: 0.05, feuer: 0.09, schrot: 0.09, laser: 0.06, pop: 0.05, boom: 0.06, hit: 0.08 }[n] || 0.03;
    if (t - (this.last[n] || -1) < gap) return; this.last[n] = t;
    const h = (...a) => this.hush(a[0], a[1] * v, t + (a[5] || 0), a[2] * p, a[3] * p, a[4]), o = (l, g, f0, f1, ty, d = 0) => this.tone(l, g * v, t + d, f0 * p, f1 * p, ty);
    switch (n) {
      case 'mg': h(0.07, 0.3, 3200, 500); o(0.05, 0.1, 320, 90); break;
      case 'laser': o(0.13, 0.13, 1500, 260, 'sawtooth'); break;
      case 'schrot': h(0.22, 0.75, 2600, 200); o(0.12, 0.2, 180, 50); break;
      case 'plasma': o(0.2, 0.16, 520, 130, 'triangle'); h(0.12, 0.12, 1800, 500); break;
      case 'rakete': h(0.5, 0.42, 500, 2400); break;
      case 'wurf': o(0.13, 0.18, 260, 520, 'triangle'); h(0.08, 0.16, 1500, 700); break;
      case 'feuer': h(0.2, 0.22, 900, 300); break;
      case 'loch': o(0.9, 0.3, 240, 42, 'sawtooth'); break;
      case 'blitz': h(0.24, 0.42, 6500, 1600, 3); o(0.2, 0.13, 2100, 120, 'sawtooth'); break;
      case 'tick': h(0.035, 0.14, 2600, 900); break;
      case 'pop': h(0.28, 0.5, 1500, 90); o(0.16, 0.22, 150, 40, 'sine'); break;
      case 'boom': h(0.75, 0.85, 1300, 50); o(0.45, 0.55, 110, 26, 'sine'); break;
      case 'rums': o(0.14, 0.32, 130, 42, 'triangle'); h(0.1, 0.24, 800, 150); break;
      case 'hit': o(0.1, 0.24, 210, 70); h(0.08, 0.24, 1800, 400); break;
      case 'treffer': o(0.05, 0.1, 1250, 900, 'triangle'); break;
      case 'erde': h(0.35, 0.45, 520, 90); break;
      case 'kiste': [523, 659, 784].forEach((f, i) => o(0.13, 0.15, f, f, 'triangle', i * 0.07)); break;
      case 'start': o(0.35, 0.13, 180, 720, 'triangle'); break;
      case 'piep': o(0.12, 0.18, 440, 440, 'triangle'); break;
      case 'los': o(0.35, 0.2, 880, 880, 'triangle'); break;
      case 'horn': o(0.7, 0.13, 147, 147, 'sawtooth'); o(0.7, 0.1, 220, 220, 'sawtooth', 0.12); break;
      case 'sieg': [392, 523, 659, 784].forEach((f, i) => o(0.3, 0.17, f, f, 'triangle', i * 0.13)); break;
      case 'aus': [392, 330, 262, 196].forEach((f, i) => o(0.32, 0.16, f, f * 0.97, 'triangle', i * 0.16)); break;
      case 'klick': o(0.05, 0.1, 620, 420, 'triangle'); break;
    }
  }
};
