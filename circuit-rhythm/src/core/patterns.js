// core/patterns.js — patrones para las 8 pistas de Circuit Rhythm: kit, variar, altura de los samples, grabación por reloj y .mid
// (los patrones salen del motor común: core/rsong.js). Una pista de Circuit Rhythm es monofónica: un carril por pista.

export const LANE_ROLES = ['kick', 'clap', 'hat', 'ohat', 'perc', 'bass', 'synth', 'fx'];
// slot por defecto de cada pista en la distribución «una página por instrumento» (página = pista)
export const DEFAULT_KIT = [0, 16, 32, 40, 48, 64, 80, 96];
// v2.11: con otra distribución, el slot de cada pista es el primero que tiene lo suyo (catOf(slot) → categoría)
export const LANE_CATS = { kick: ['kick'], clap: ['clap', 'snare'], hat: ['hat'], ohat: ['ohat', 'cymbal'], perc: ['perc', 'tom', 'cymbal'], bass: ['bass'], synth: ['synth'], fx: ['fx', 'atmos', 'vox'] };
export function kitByCats(slots, catOf) {
  const used = new Set();
  return LANE_ROLES.map((lane) => {
    const i = slots.findIndex((id, k) => id && !used.has(k) && LANE_CATS[lane].includes(catOf(k)));
    if (i < 0) return null;
    used.add(i); return i;
  });
}
export const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11], minorpent: [0, 3, 5, 7, 10], major: [0, 2, 4, 5, 7, 9, 11],
};

export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
// Varía un patrón conservando el carácter (bombo intacto)
export function vary(pat, seed) {
  const R = rng(seed * 31 + 5);
  const lanes = pat.lanes.map((ln, li) => {
    if (li === 0) return { ...ln, steps: ln.steps.map((x) => (x ? { ...x } : null)) };
    const st = ln.steps.map((x) => (x ? { ...x } : null));
    for (let i = 0; i < st.length; i++) {
      if (R() < 0.12) st[i] = st[i] ? null : { v: 70 + Math.floor(R() * 40), ...(ln.melodic ? { n: st.slice(0, i).findLast(Boolean)?.n ?? 0 } : {}) };
      else if (st[i] && R() < 0.2) st[i].v = Math.max(30, Math.min(127, st[i].v + Math.round((R() - 0.5) * 40)));
    }
    return { ...ln, steps: st };
  });
  return { ...pat, seed, lanes };
}

// Nota MIDI que hay que enviar a la pista para que el sample suene en la altura deseada.
// Circuit Rhythm toca el sample a su altura original con la nota 60.
export function noteFor(semiFromRoot, root, sampleMidi) {
  if (sampleMidi == null || !Number.isFinite(sampleMidi)) return 60 + semiFromRoot;
  let target = root + semiFromRoot;
  let n = 60 + Math.round(target - sampleMidi);
  // dentro del teclado de Circuit Rhythm (±3 octavas): se mueve por octavas
  while (n > 96) n -= 12;
  while (n < 24) n += 12;
  return n;
}

// Swing de Circuit Rhythm: 50 = recto; los pasos impares se retrasan (swing − 50) / 50 de paso
export function swingOffset(step, swing) { return step % 2 === 1 ? Math.max(0, Math.min(25, swing - 50)) / 50 : 0; }

// Eventos con tiempo absoluto (ms) para grabar en Circuit Rhythm haciendo de reloj maestro.
// opts: { bpm, channels[8], kit[8]|null, sampleMidi[8], tracks:Set, gate (fracción de paso), loops, delay }
export function recordEvents(pat, opts = {}) {
  const o = { bpm: 128, channels: [1, 2, 3, 4, 5, 6, 7, 8], kit: null, sampleMidi: [], tracks: null, gate: 0.5, loops: 1, delay: 2, transport: true, swing: 50, lead: 60, ...opts };
  const ev = [];
  const stepMs = 60000 / o.bpm / 4, clockMs = stepMs / 6;
  const ch = (t) => (o.channels[t] || t + 1) - 1;
  let t0 = 0;
  if (o.kit) {
    o.kit.forEach((slot, t) => { if (slot != null && (!o.tracks || o.tracks.has(t))) ev.push({ t: 0, bytes: [0xb0 | ch(t), 8, slot & 127] }); });
    t0 = o.lead;
  }
  const n = pat.lanes[0].steps.length * o.loops;
  if (o.transport) {
    ev.push({ t: t0, bytes: [0xfc] }, { t: t0, bytes: [0xf2, 0, 0] }, { t: t0 + 1, bytes: [0xfa] });
    for (let c = 0; c < n * 6; c++) ev.push({ t: t0 + 1 + c * clockMs, bytes: [0xf8] });
  }
  const start = t0 + 1;
  pat.lanes.forEach((ln, t) => {
    if (o.tracks && !o.tracks.has(t)) return;
    const L = ln.steps.length;
    for (let k = 0; k < n; k++) {
      const s = ln.steps[k % L];
      if (!s) continue;
      const sw = o.transport ? 0 : swingOffset(k, o.swing) * stepMs; // grabando: recto (el swing se pone en Circuit Rhythm)
      const at = start + k * stepMs + o.delay + sw;
      const note = ln.melodic ? noteFor(s.n || 0, ln.root ?? pat.root, o.sampleMidi[t]) : 60;
      ev.push({ t: at, bytes: [0x90 | ch(t), note, Math.max(1, Math.min(127, s.v))] });
      ev.push({ t: at + Math.max(5, stepMs * o.gate) - o.delay, bytes: [0x80 | ch(t), note, 0] });
    }
  });
  if (o.transport) ev.push({ t: start + n * stepMs - 0.5, bytes: [0xfc] });
  ev.forEach((e, i) => (e.i = i));
  ev.sort((a, b) => a.t - b.t || a.i - b.i);
  ev.forEach((e) => delete e.i);
  return ev;
}

// ---------- MIDI estándar (SMF tipo 0) ----------
const GM = [36, 39, 42, 46, 37, null, null, 49]; // Drum Rack: kick, clap, CH, OH, rim/perc, —, —, crash
function vlq(n) { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; }
export function toMidi(pat, { bpm = 128, mode = 'rhythm', sampleMidi = [], channels = [1, 2, 3, 4, 5, 6, 7, 8], swing = 50, ppq = 96 } = {}) {
  const evs = [];
  const step = ppq / 4;
  pat.lanes.forEach((ln, t) => {
    ln.steps.forEach((s, k) => {
      if (!s) return;
      const at = Math.round(k * step + swingOffset(k, swing) * step);
      let chn = (channels[t] || t + 1) - 1, note;
      if (ln.melodic) note = noteFor(s.n || 0, ln.root ?? pat.root, sampleMidi[t]);
      else if (mode === 'drumrack' && GM[t] != null) { chn = 9; note = GM[t]; }
      else note = 60;
      if (mode === 'drumrack' && ln.melodic) note = (ln.root ?? pat.root) + (s.n || 0); // en Ableton: altura real
      evs.push({ at, b: [0x90 | chn, note, s.v] }, { at: at + Math.round(step / 2), b: [0x80 | chn, note, 0] });
    });
  });
  evs.sort((a, b) => a.at - b.at || (a.b[0] & 0xf0) - (b.b[0] & 0xf0));
  const tr = [];
  const us = Math.round(60000000 / bpm);
  tr.push(0, 0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255);
  tr.push(0, 0xff, 0x58, 4, 4, 2, 24, 8);
  let last = 0;
  for (const e of evs) { tr.push(...vlq(e.at - last), ...e.b); last = e.at; }
  const end = pat.lanes[0].steps.length * step;
  tr.push(...vlq(Math.max(0, end - last)), 0xff, 0x2f, 0);
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (ppq >> 8) & 255, ppq & 255];
  const len = tr.length;
  return new Uint8Array([...head, 0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 255, (len >> 16) & 255, (len >> 8) & 255, len & 255, ...tr]);
}
