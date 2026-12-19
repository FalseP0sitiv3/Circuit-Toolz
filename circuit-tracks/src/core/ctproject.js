// core/ctproject.js — v3.20 · proyecto .ncs de Circuit Tracks, escrito sobre un proyecto vacío guardado por el equipo.
// Formato descrito por la comunidad: CircuitGM (hoy en RosettaGM, circuitgm/docs/circuit-tracks-file-formats.md) y
// circuit-tracks-tools (docs/ncs-format.md). La plantilla (third_party/circuitgm/Empty.ncs, MPL-2.0) va incrustada.
// Lo usa la canción a dúo: 8 patrones por pista, hasta 16 escenas y su cadena, tempo, swing, escala, el patch de
// Synth 1 y 2 (su slot del pack y una copia dentro del proyecto, que es la que suena) y el sample de cada pista Drum.
//
// Mapa (little-endian, 160 780 bytes, firma «USER»):
//  0x0C color · 0x10 nombre (32) · 0x34 tempo · 0x35 swing · 0x38 escenas 16 × 40 B (cadena [inicio, fin, 0, 0] por pista
//  en el orden S1 S2 M1 M2 D1–D4 a partir de +8; la cabecera de cada escena, «guardada» y silencios, va justo después,
//  en +40) · 0x2C0 cadena de escenas · 0x2C4 cadenas que suenan sin escena elegida.
//  Synth n: pasos en 0x2E4 + n·0x6540 + p·0xCA8 (32 × 28 B: máscara, probabilidad, 2 reservados y 6 notas
//  {nota + 12 − tónica, gate en sextos de paso (bit 7 = ligada), retardo 0–5, velocidad}); ajustes del patrón 896 B
//  después: [último paso, primer paso, velocidad (3 = 1/16), dirección]. MIDI 1–2: igual desde 0x1A27C.
//  Drum d: planos de 32 B desde 0xCD74 + d·0x3540 + p·0x6A8 (velocidad, probabilidad, sample (0xFF = el de la pista),
//  golpes en la semicorchea (máscara de 6 sextos; 1 = golpe normal)); ajustes 128 B después.
//  0xCD64 / 0xCD6C slot del patch de Synth 1 / 2 · 0x1A278 sample de cada pista Drum · cola 0x26CFC: +16 tónica,
//  +17 escala (orden de Scale View), +24 / +364 copia del patch de Synth 1 / 2 (340 B), +704 + 11·d ajustes de Drum d.
export const CTN = { SIZE: 160780, SC: 0x38, CHAIN: 0x38 + 648, CUR: 0x38 + 652, TAIL: 0x26cfc, SLOTS: 0xcd64, DRUMS: 0x1a278 };
const ctnStepAt = (t, p) => (t < 2 ? 0x2e4 + t * 0x6540 : 0x1a27c + (t - 2) * 0x6540) + p * 0xca8; // t: 0–1 synth, 2–3 MIDI
const ctnDrumAt = (d, p) => 0xcd74 + d * 0x3540 + p * 0x6a8;
// ajustes de un patrón [último paso, primer paso, velocidad, dirección]: track en el orden S1 S2 M1 M2 D1–D4
export const ctnSettingsAt = (track, p) => (track < 4 ? ctnStepAt(track, p) + 896 : ctnDrumAt(track - 4, p) + 128);
export const ctnAutoAt = (t, p, lane) => ctnStepAt(t, p) + 936 + lane * 192; // automatización de un synth
const CTN_RATE = [1 / 3, 1 / 2, 2 / 3, 1, 4 / 3, 2, 8 / 3, 4]; // semicorcheas por paso: 1/32T … 1/4

const ctnByte = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
// Notas de un patrón de synth/MIDI → 32 pasos de 28 bytes. notes: [{ t, n (MIDI), d (pasos), v, slide? }]
function ctnSynthSteps(notes, root) {
  const slots = Array.from({ length: 32 }, () => []);
  for (const e of notes) {
    const t = Math.round(e.t); if (t < 0 || t >= 32) continue;
    let ticks = Math.max(1, Math.round(e.d * 6)); if (e.slide) ticks = Math.max(ticks, 7); // ligado: se solapa con la siguiente
    slots[t].push({ n: e.n, v: e.v, ticks });
  }
  // notas de más de 16 pasos: gate 96 ligado y siguen 16 pasos después (como guarda el equipo)
  for (let i = 0; i < 32; i++) for (const x of [...slots[i]]) {
    if (x.ticks <= 96 || x.cont) continue;
    let rest = x.ticks - 96, at = i, prev = x; x.ticks = 96;
    while (rest > 0 && at + 16 < 32 && slots[at + 16].length < 6) { at += 16; prev.tie = true; const c = { n: x.n, v: x.v, ticks: Math.min(rest, 96), cont: true }; slots[at].push(c); prev = c; rest -= 96; }
  }
  return slots.map((list) => {
    const l = list.slice(0, 6), b = new Uint8Array(28);
    b[0] = l.length ? (1 << l.length) - 1 : 0; b[1] = 7;
    for (let k = 0; k < 6; k++) {
      const x = l[k], o = 4 + k * 4;
      if (!x) { b[o + 3] = 96; continue; }
      b[o] = ctnByte(x.n + 12 - root, 1, 139); b[o + 1] = Math.min(96, x.ticks) | (x.tie ? 0x80 : 0); b[o + 2] = 0; b[o + 3] = ctnByte(x.v ?? 100, 1, 127);
    }
    return b;
  });
}

// Escribe el proyecto. song: {
//   name, color (0–13), tempo, swing (20–80), root (0–11), scaleType (0–15),
//   steps (16|32) · patterns[t][p] (t en el orden S1 S2 M1 M2 D1–D4): notas [{ t, n, d, v, slide? }] o golpes [{ t, v, p? }];
//   lengths?: (t, p) → pasos del patrón (por defecto steps) · scenes: [{ chains: [{ from, to } ×8] }] (≤ 16, en orden),
//   moves?: [{ t (0–1), lane (0–7, la macro), values: [8] }]: posición de una macro en cada patrón de un synth
//   patchSlots: [s1, s2] (0–127 | null) · patches: [Uint8Array(340) | null ×2] · drumSamples: [0–63 ×4] }
export function writeTracksProject(template, song) {
  const d = new Uint8Array(CTN.SIZE); d.set(new Uint8Array(template).subarray(0, CTN.SIZE));
  if (template.length !== CTN.SIZE || String.fromCharCode(d[0], d[1], d[2], d[3]) !== 'USER') throw new Error('plantilla de proyecto no válida');
  const name = String(song.name || 'Duo').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, ' ').slice(0, 32).padEnd(32, ' ');
  for (let i = 0; i < 32; i++) d[0x10 + i] = name.charCodeAt(i);
  new DataView(d.buffer).setUint32(0x0c, (song.color ?? 8) % 14, true);
  d[0x34] = ctnByte(song.tempo ?? 120, 40, 240); d[0x35] = ctnByte(song.swing ?? 50, 20, 80);
  const root = ((song.root ?? 0) % 12 + 12) % 12, N = song.steps === 16 ? 16 : 32;
  const lenOf = (t, p) => Math.max(1, Math.min(32, song.lengths?.(t, p) ?? N));
  // patrones
  for (let t = 0; t < 8; t++) for (let p = 0; p < 8; p++) {
    const ev = song.patterns?.[t]?.[p] || [], len = lenOf(t, p);
    if (t < 4) {
      const steps = ctnSynthSteps(ev.filter((e) => e.t < len), root), o = ctnStepAt(t, p);
      steps.forEach((b, i) => d.set(b, o + i * 28));
    } else {
      const o = ctnDrumAt(t - 4, p);
      for (let i = 0; i < 32; i++) { d[o + i] = 0; d[o + 32 + i] = 7; d[o + 64 + i] = 0xff; d[o + 96 + i] = 0; }
      for (const e of ev) { const i = Math.round(e.t); if (i < 0 || i >= len) continue; d[o + i] = ctnByte(e.v ?? 100, 1, 127); d[o + 32 + i] = e.p != null ? ctnByte(e.p, 0, 7) : 7; d[o + 96 + i] = 1; }
    }
    const so = ctnSettingsAt(t, p); d[so] = len - 1; d[so + 1] = 0; d[so + 2] = 3; d[so + 3] = 0;
  }
  // movimiento: automatización de 12 carriles × 192 posiciones (paso × 6) después de los ajustes del patrón; 0xFF = sin dato.
  // Carriles 0–7, las macros (RosettaGM, novation/circuit/docs, comprobado en el equipo en diciembre de 2026)
  for (const m of song.moves || []) if (m.t < 2 && m.lane >= 0 && m.lane < 8) for (let p = 0; p < 8; p++) { const o = ctnAutoAt(m.t, p, m.lane), len = lenOf(m.t, p); for (let i = 0; i < len; i++) d[o + i * 6] = ctnByte(m.values[p], 0, 127); }
  // escenas, en orden, y la cadena de escenas de la primera a la última
  const scenes = (song.scenes || []).slice(0, 16);
  d.fill(0, CTN.SC + 1, CTN.SC + 652);
  scenes.forEach((sc, i) => {
    const base = CTN.SC + i * 40;
    sc.chains.forEach((c, t) => { d[base + 8 + t * 4] = c.from; d[base + 9 + t * 4] = c.to; });
    d[base + 40] = 1; d[base + 41] = 0;
  });
  d[CTN.CHAIN] = 0; d[CTN.CHAIN + 1] = Math.max(0, scenes.length - 1);
  (scenes[0]?.chains || []).forEach((c, t) => { d[CTN.CUR + t * 4] = c.from; d[CTN.CUR + 1 + t * 4] = c.to; d[CTN.CUR + 2 + t * 4] = 0; d[CTN.CUR + 3 + t * 4] = 0; });
  // escala, patches y samples
  d[CTN.TAIL + 16] = root; d[CTN.TAIL + 17] = ctnByte(song.scaleType ?? 0, 0, 15);
  (song.patchSlots || []).forEach((s, k) => { if (s != null && k < 2) d[CTN.SLOTS + 8 * k] = ctnByte(s, 0, 127); });
  (song.patches || []).forEach((p, k) => { if (p && p.length === 340 && k < 2) d.set(p, CTN.TAIL + (k ? 364 : 24)); });
  (song.drumSamples || []).forEach((s, k) => { if (s != null && k < 4) { d[CTN.DRUMS + k] = ctnByte(s, 0, 63); d[CTN.TAIL + 704 + 11 * k] = ctnByte(s, 0, 63); } });
  return d;
}

// Lectura de vuelta (para comprobar lo escrito y para la escucha de un proyecto)
export function readTracksProject(d) {
  if (!d || d.length !== CTN.SIZE || String.fromCharCode(d[0], d[1], d[2], d[3]) !== 'USER') return null;
  const root = d[CTN.TAIL + 16];
  const settings = (t, p) => { const o = ctnSettingsAt(t, p); return { end: d[o], start: d[o + 1], rate: d[o + 2], dir: d[o + 3] }; };
  const patBars = (t, p) => { const s = settings(t, p); return ((s.end - s.start + 1) * (CTN_RATE[s.rate] || 1)) / 16; };
  const pattern = (t, p) => {
    const s = settings(t, p), out = [];
    for (let i = s.start; i <= s.end && i < 32; i++) {
      if (t < 4) {
        const o = ctnStepAt(t, p) + i * 28, mask = d[o];
        for (let k = 0; k < 6; k++) if (mask & (1 << k)) { const q = o + 4 + k * 4; out.push({ t: i, n: d[q] - 12 + root, gate: d[q + 1] & 0x7f, tie: !!(d[q + 1] & 0x80), v: d[q + 3], prob: d[o + 1] }); }
      } else { const o = ctnDrumAt(t - 4, p); if (d[o + 96 + i]) out.push({ t: i, v: d[o + i], p: d[o + 32 + i], choice: d[o + 64 + i], mask: d[o + 96 + i] }); }
    }
    return out;
  };
  const auto = (t, p, lane) => Array.from(d.subarray(ctnAutoAt(t, p, lane), ctnAutoAt(t, p, lane) + 192));
  const last = d[CTN.CHAIN + 1], first = d[CTN.CHAIN], scenes = [];
  for (let i = first; i <= last; i++) { const base = CTN.SC + i * 40; scenes.push({ stored: d[base + 40], chains: Array.from({ length: 8 }, (_, t) => ({ from: d[base + 8 + t * 4], to: d[base + 9 + t * 4] })) }); }
  const sceneBars = scenes.map((sc) => Math.max(...sc.chains.map((c, t) => { let x = 0; for (let k = c.from; k <= c.to; k++) x += patBars(t, k); return x; })));
  return { name: String.fromCharCode(...d.subarray(0x10, 0x30)).trim(), tempo: d[0x34], swing: d[0x35], root, scaleType: d[CTN.TAIL + 17],
    patchSlots: [d[CTN.SLOTS], d[CTN.SLOTS + 8]], drumSamples: Array.from(d.subarray(CTN.DRUMS, CTN.DRUMS + 4)), scenes, sceneBars, settings, pattern, patBars, auto };
}
