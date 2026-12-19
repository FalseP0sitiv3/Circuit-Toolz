// core/sketch.js — v4.0 · un boceto sonoro en el ordenador, para oír patrones y canciones sin Circuit Tracks conectada.
// Se comporta como una salida MIDI (send(datos, momento en ms de performance.now)): canal 10, las cuatro baterías
// (60, 62, 64, 65); canales 1–4, Synth 1, Synth 2, MIDI 1 y MIDI 2. No imita los patches: sirve para oír la música.
export class SketchOut {
  // make: crea el AudioContext (en las pruebas, uno sin tiempo real con su propio reloj `now`)
  constructor({ make = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)(), now = () => performance.now() } = {}) {
    Object.assign(this, { make, now, id: 'sketch', name: 'Ordenador', state: 'connected', sketch: true, ac: null, live: new Set(), on: new Map(), kinds: ['bass', 'pluck', 'pad', 'drone'], off: null, volume: 0.8, tone: [1, 1, 1, 1] });
  }
  static get available() { return !!(globalThis.AudioContext || globalThis.webkitAudioContext); }
  ctx() {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume?.()?.catch?.(() => {}); return this.ac; }
    const ac = (this.ac = this.make()), g = (v, to) => { const n = ac.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; lim.attack.value = 0.002; lim.release.value = 0.12; lim.connect(g(0.66, ac.destination)); // el compresor del navegador sube el nivel por su cuenta
    // v4.1: el filtro general (como el mando Master Filter): paso bajo y paso alto en serie, abiertos si no se tocan
    this.mlp = ac.createBiquadFilter(); this.mlp.type = 'lowpass'; this.mlp.frequency.value = 20000; this.mlp.connect(lim); this.mhp = ac.createBiquadFilter(); this.mhp.type = 'highpass'; this.mhp.frequency.value = 10; this.mhp.connect(this.mlp);
    this.master = g(this.volume, this.mhp); this.drums = g(0.9, this.master); this.duck = g(1, this.master); // el bombo baja un poco los synths
    const len = Math.floor(ac.sampleRate * 1.8), ir = ac.createBuffer(2, len, ac.sampleRate); let x = 22222; const rnd = () => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return (x / 4294967296) * 2 - 1; };
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = rnd() * Math.pow(1 - i / len, 2.6); }
    this.noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.5), ac.sampleRate); { const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd(); }
    const rev = ac.createConvolver(); rev.buffer = ir; this.rev = g(0.2, rev); rev.connect(this.duck);
    this.delay = ac.createDelay(2); this.delay.delayTime.value = 0.34; const fb = g(0.42, this.delay), lp = ac.createBiquadFilter(); lp.frequency.value = 2400; this.delay.connect(lp); lp.connect(fb); lp.connect(this.duck); this.dly = g(0.25, this.delay);
    return ac;
  }
  setTempo(bpm) { this.ctx(); this.delay.delayTime.setValueAtTime((60 / bpm) * 0.75, this.ac.currentTime); }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ac.currentTime, 0.02); }
  at(t) { // momento MIDI → reloj del audio, sin el temblor de leer dos relojes
    const x = this.ac.currentTime - this.now() / 1000; this.off = this.off == null || Math.abs(x - this.off) > 0.05 ? x : this.off * 0.95 + x * 0.05;
    return Math.max(this.ac.currentTime, (t ?? this.now()) / 1000 + this.off);
  }
  send(m, t) {
    const ac = this.ctx(), st = m[0] & 0xf0, ch = m[0] & 15, at = this.at(t); if (!ac) return;
    if (st === 0xb0 && m[1] === 74) { // filtro: canal 16, el general; canales 1–4, el de ese synth (64 = como es)
      const v = m[2]; if (ch === 15) { this.mlp.frequency.setTargetAtTime(v < 64 ? 140 * Math.pow(20000 / 140, v / 64) : 20000, at, 0.03); this.mhp.frequency.setTargetAtTime(v > 64 ? 20 * Math.pow(5000 / 20, (v - 64) / 63) : 10, at, 0.03); } else if (ch < 4) this.tone[ch] = Math.pow(2, (v - 64) / 16);
      return;
    }
    if (st === 0xc0) { if (ch < 4) this.kinds[ch] = SKETCH_KINDS[m[1]] || this.kinds[ch]; return; } // v4.2: cada figura de la canción, con su sonido
    if (st === 0x90 && m[2] > 0) { if (ch === 9) this.drum(m[1], m[2], at); else if (ch < 4) this.note(ch, m[1], m[2], at); } else if (st === 0x80 || st === 0x90) this.rel(`${ch}:${m[1]}`, at); else if (st === 0xb0 && m[1] === 123) for (const v of [...this.live]) if (v.ch === ch && v.end > at) this.kill(v, at);
  }
  keep(v) { this.live.add(v); const n = v.src[0]; n.onended = () => this.live.delete(v); return v; }
  kill(v, at) { try { v.amp.gain.cancelScheduledValues(at); v.amp.gain.setTargetAtTime(0, at, 0.008); v.src.forEach((s) => s.stop(Math.max(at + 0.05, v.start + 0.001))); } catch { /* ya parada */ } v.end = at; }
  rel(k, at) { const v = this.on.get(k); if (!v || v.released) return; v.released = true; this.on.delete(k); const t = Math.max(at, v.start + 0.02); v.amp.gain.cancelScheduledValues(t); v.amp.gain.setTargetAtTime(0, t, v.r / 3); v.end = t + v.r * 1.6; v.src.forEach((s) => s.stop(v.end)); }
  note(ch, n, vel, at) {
    const ac = this.ac, f = 440 * Math.pow(2, (n - 69) / 12), v = vel / 127, kind = this.kinds[ch] || 'pluck', key = `${ch}:${n}`; this.rel(key, at);
    const P = { // ondas, filtro (base, apertura, caída), envolvente y envíos
      bass: { w: ['sawtooth', 'square'], det: 5, cut: 140, env: 1500, fd: 0.16, q: 3, a: 0.003, s: 0.75, r: 0.07, g: 0.34, rev: 0, dly: 0 },
      sub: { w: ['sine', 'triangle'], det: 0, cut: 260, env: 120, fd: 0.3, q: 0.5, a: 0.008, s: 0.9, r: 0.1, g: 0.27, rev: 0, dly: 0 },
      acid: { w: ['sawtooth'], det: 0, cut: 180, env: 2600, fd: 0.2, q: 13, a: 0.003, s: 0.6, r: 0.06, g: 0.27, rev: 0.1, dly: 0.2 },
      pluck: { w: ['sawtooth', 'square'], det: 8, cut: 520, env: 4600, fd: 0.2, q: 2, a: 0.003, s: 0.35, r: 0.18, g: 0.18, rev: 0.5, dly: 0.7 },
      stab: { w: ['sawtooth', 'sawtooth'], det: 12, cut: 460, env: 3200, fd: 0.24, q: 2, a: 0.004, s: 0.3, r: 0.2, g: 0.12, rev: 0.7, dly: 0.5 },
      dub: { w: ['sawtooth', 'sawtooth'], det: 10, cut: 260, env: 1500, fd: 0.22, q: 4, a: 0.004, s: 0.25, r: 0.3, g: 0.12, rev: 1, dly: 1 },
      bell: { w: ['sine', 'triangle'], det: 3, cut: 4000, env: 2000, fd: 0.3, q: 0.5, a: 0.002, s: 0.4, r: 0.7, g: 0.17, rev: 1, dly: 0.8 },
      pad: { w: ['sawtooth', 'sawtooth'], det: 14, cut: 480, env: 700, fd: 0.9, q: 0.8, a: 0.22, s: 0.85, r: 0.5, g: 0.075, rev: 1, dly: 0.2 },
      drone: { w: ['sawtooth', 'triangle'], det: 9, cut: 240, env: 260, fd: 1.2, q: 2, a: 0.3, s: 0.9, r: 0.6, g: 0.12, rev: 0.9, dly: 0.2 },
    }[kind];
    const amp = ac.createGain(), flt = ac.createBiquadFilter(), g = P.g * (0.35 + 0.65 * v); flt.type = 'lowpass'; flt.Q.value = P.q;
    const tn = this.tone[ch] ?? 1, top = Math.max(60, Math.min(12000, (P.cut + f * 1.5 + P.env * (0.25 + v * 0.75)) * tn)), low = Math.max(50, Math.min(12000, (P.cut + f * (kind === 'bass' || kind === 'acid' ? 0.6 : 1.2)) * tn));
    flt.frequency.setValueAtTime(top, at); flt.frequency.setTargetAtTime(low, at, P.fd);
    amp.gain.setValueAtTime(0, at); amp.gain.linearRampToValueAtTime(g, at + P.a); amp.gain.setTargetAtTime(g * P.s, at + P.a, 0.12);
    const src = P.w.map((w, i) => { const o = ac.createOscillator(); o.type = w; o.frequency.value = f * (kind === 'bass' && i === 1 ? 0.5 : kind === 'bell' && i === 1 ? 3 : 1); o.detune.value = i ? P.det : -P.det; o.connect(flt); o.start(at); return o; });
    flt.connect(amp); amp.connect(this.duck); if (P.rev) { const x = ac.createGain(); x.gain.value = P.rev; amp.connect(x); x.connect(this.rev); } if (P.dly) { const x = ac.createGain(); x.gain.value = P.dly; amp.connect(x); x.connect(this.dly); }
    const vo = this.keep({ ch, src, amp, start: at, r: P.r, end: Infinity }); this.on.set(key, vo);
  }
  drum(n, vel, at) {
    const ac = this.ac, v = vel / 127, lane = [60, 62, 64, 65].indexOf(n); if (lane < 0) return;
    const amp = ac.createGain(); amp.connect(this.drums); const src = [], env = (g, d) => { amp.gain.setValueAtTime(g, at); amp.gain.exponentialRampToValueAtTime(0.0008, at + d); };
    const noise = (type, f, q, d) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(amp); s.start(at, (at * 7.13) % 0.4); s.stop(at + d); src.push(s); };
    const tone = (f0, f1, d, tt) => { const o = ac.createOscillator(); o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + tt); o.connect(amp); o.start(at); o.stop(at + d); src.push(o); };
    let d = 0.3;
    if (lane === 0) { d = v < 0.75 ? 0.16 : 0.34; env(0.95 * v * v, d); tone(v < 0.75 ? 85 : 170, 47, d, 0.06); if (v >= 0.75) { const g = this.duck.gain; g.setValueAtTime(0.42, at); g.linearRampToValueAtTime(1, at + 0.2); } }
    if (lane === 1) { d = 0.19; env(0.5 * v * v, d); noise('bandpass', 1700, 0.9, d); noise('highpass', 5200, 0.5, 0.09); tone(230, 170, 0.07, 0.05); }
    if (lane === 2) { d = v > 0.9 ? 0.09 : 0.045; env(0.5 * v * v, d); noise('highpass', 7600, 0.8, d); }
    if (lane === 3) { d = 0.16; env(0.34 * v * v, d); tone(430, 300, d, 0.05); noise('bandpass', 2600, 3, 0.04); }
    this.keep({ ch: 9, src, amp, start: at, r: 0.02, end: at + d });
  }
}
// Con qué suena cada figura en el boceto (el número, para un cambio de programa)
export const SKETCH_KINDS = ['bass', 'sub', 'acid', 'pluck', 'stab', 'dub', 'bell', 'pad', 'drone'];
export const sketchKind = (fig, group) => ({ sub: 'sub', pedal: 'sub', rumble: 'sub', acid: 'acid', dub: 'dub', bells: 'bell', pad: 'pad', chords: 'pad', drone: 'drone', stab: 'stab', gate: 'stab' }[fig] || (group === 'bass' ? 'bass' : 'pluck'));
