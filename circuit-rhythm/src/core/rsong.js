// core/rsong.js — v3.0 · la canción (y el patrón) de Circuit Rhythm con el motor común a las dos herramientas (compose.js,
// struct.js, duo.js): todas las pistas salen de la misma idea. Aquí se pasa a las 8 pistas de Circuit Rhythm.
// El formato de salida es el de core/song.js (familia de 8 × 8 patrones y plan de escenas): escucha, proyecto, audio y hoja
// de ruta sirven para las canciones nuevas y para las de antes.
// La pista 8 (FX) marca cuánto dura cada escena: un golpe al empezar la escena —o nada— en un patrón alargado de 8 o de 4
// compases. Así una sección larga son pocas escenas y las demás cadenas dan vueltas dentro.
import { duoState, duoFamily, duoPlan, duoSections, DUO_L } from './duo.js';
import { muMono } from './compose.js';
import { muSweep, muLift, muCurve } from './struct.js';
import { timerPattern } from './song.js';

export const RS_IDS = ['kick', 'clap', 'hat', 'ohat', 'perc', 'bass', 'lead', 'fx']; // pistas 1–8
export const RS_LANE = RS_IDS.map((id) => DUO_L[id]);
const RS_FX = 7, RS_CLOCK = { light: 0, hit: 2, build: 4, off: 6 }; // patrones de la pista 8: en cada pareja, 8 compases y 4
const RS_FXKEY = { off: 'off', light: 'light', break: 'light', build: 'build' }, RS_FXTAG = { light: 0, hit: 1, build: 6 };
const rsInt = (v, a, b, d) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };

// Una canción o un patrón guardado antes de la 3.1 sigue con su compositor (cv 1): suena nota por nota igual
export const rsStored = (x) => (x && x.eng === 2 && x.cv == null ? { ...x, cv: 1 } : x);
export function rsState(x = {}) {
  const s = duoState({ ...(x && typeof x === 'object' ? rsStored(x) : {}), eng: 2, ext: '', perc: false, octs: {}, snd: {} });
  s.flip = x?.flip !== false; s.oct = rsInt(x?.oct, -2, 2, 0);
  s.mv = { master: x?.mv?.master !== false, tone: x?.mv?.tone !== false };
  return s;
}
export function rsFamily(state, { flip = null } = {}) {
  const s = rsState(state), f = duoFamily(s), N = f.steps, pat = () => Array(N).fill(null), tracks = [], roots = { 5: 36 + s.root };
  RS_LANE.forEach((l, t) => {
    if (t === RS_FX) { const v = f.lanes[l], on = (k, d) => v[k].find((e) => e.t === 0)?.v ?? d; tracks.push([on(0, 100), on(0, 100), on(1, 100), on(1, 100), on(6, 110), on(6, 110), 0, 0].map((x) => { const a = pat(); if (x) a[0] = { v: x }; return a; })); return; }
    const note = t === 5 || t === 6, ev = f.lanes[l].map((sl) => (note ? muMono({ notes: sl }, f.figs[l]) : sl));
    if (t === 6) { const ns = ev.flat().map((e) => e.n), avg = ns.length ? ns.reduce((a, n) => a + n, 0) / ns.length : 60; roots[6] = s.root + 12 * Math.round((avg - s.root) / 12); }
    tracks.push(ev.map((sl, k) => {
      const a = pat(); for (const e of sl) if (e.t >= 0 && e.t < N && Number.isInteger(e.t)) a[e.t] = { v: e.v, ...(note ? { n: e.n - roots[t] + (t === 5 ? 12 * s.oct : 0) } : {}), ...(e.p != null ? { p: e.p } : {}) };
      if (t === 4 && s.flip && flip && flip.length > 1 && k >= 1 && k <= 5) { let i = 0; a.forEach((x) => { if (x) x.sl = flip[i++ % flip.length]; }); } // sample flip: varios sonidos en la percusión
      return a;
    }));
  });
  return { eng: 2, steps: N, root: roots[5], roots, scale: s.scale, style: f.style, seed: s.seed, idea: f.idea, base: f.base, figs: RS_LANE.map((l) => f.figs[l]), tracks, duo: f };
}
export function rsPlan(state) {
  const s = rsState(state), p = duoPlan(s), pb = s.steps / 16;
  const row = (lanes, L) => RS_LANE.map((l, t) => {
    const x = lanes[l];
    if (t === RS_FX) { const k = RS_FXKEY[x.key] || 'hit', i = RS_CLOCK[k] + (L > 4 ? 0 : 1); return { key: x.key, from: i, to: i, slots: [i], bars: L, clock: true, tag: RS_FXTAG[k] ?? null }; }
    return { key: x.key, from: x.from, to: x.to, slots: Array.from({ length: x.to - x.from + 1 }, (_, k) => x.from + k), bars: (x.to - x.from + 1) * pb };
  });
  const sections = p.sections.map((x) => ({ ...x, mix8: x.mix, mix: RS_LANE.map((l) => x.mix16[l]).join(''), tracks: row(x.lanes, x.L) }));
  return { sections, scenes: p.scenes.map((sc) => ({ ...sc, tracks: row(sc.lanes, sc.bars) })), bars: p.bars, steps: s.steps, timers: null, clock: RS_FX, cut: p.cut, changed: p.changed };
}
export const rsSections = (s) => duoSections(rsState(s));
// Largo de los patrones de la pista reloj: [último paso, velocidad]
export const rsLengths = (t, sl) => (t === RS_FX ? timerPattern(sl % 2 ? 4 : 8) : null);

// ---------- movimiento ----------
// El filtro general (canal 16, CC 79: 64 = abierto) y la macro LP Filter de Bass y Synth (CC 27: 127 = abierta)
export const RS_MASTER_CC = 79, RS_LPF_CC = 27, RS_LPF_LANE = 6;
export const rsTone = (lift, amt) => Math.round(127 + Math.min(0, lift) * 95 * amt);
export function rsMoves(tl, s, a, b, ch = [1, 2, 3, 4, 5, 6, 7, 8]) {
  const out = []; if (!(s.move > 0)) return out;
  if (s.mv.master) for (const x of muCurve((k) => muSweep(tl.sections, k, s.move), a, b)) out.push({ s: x.s, msg: [0xbf, RS_MASTER_CC, x.v] });
  if (s.mv.tone) for (const t of [5, 6]) for (const x of muCurve((k) => rsTone(muLift(tl.sections, k), s.move), a, b)) out.push({ s: x.s, msg: [0xb0 | (ch[t] - 1), RS_LPF_CC, x.v] });
  return out.sort((x, y) => x.s - y.s);
}
export const rsNeutral = (s, ch = [1, 2, 3, 4, 5, 6, 7, 8]) => (!(s.move > 0) ? [] : [...(s.mv.master ? [[0xbf, RS_MASTER_CC, 64]] : []), ...(s.mv.tone ? [5, 6].map((t) => [0xb0 | (ch[t] - 1), RS_LPF_CC, 127]) : [])]);
// En el proyecto: la macro LP Filter de Bass y Synth, más cerrada en el patrón de las notas largas (intro y break)
export const rsProjectMoves = (s) => (s.move > 0 && s.mv.tone ? [5, 6].map((t) => ({ t, lane: RS_LPF_LANE, values: Array.from({ length: 8 }, (_, k) => (k === 0 ? rsTone(-0.6, s.move) : 127)) })) : []);

// ---------- el filtro, para oírlo en este ordenador ----------
export const rsMasterHz = (v) => (v < 64 ? { type: 'lp', hz: 20000 * 2 ** (-((64 - v) / 64) * 8.5) } : v > 64 ? { type: 'hp', hz: 20 * 2 ** (((v - 64) / 63) * 8.5) } : { type: null, hz: 0 });
export const rsLpfHz = (v) => 20000 * 2 ** (-((127 - v) / 127) * 8.5);
// Filtro de 12 dB/oct con el corte que se mueve: at(i) → { type: 'lp' | 'hp' | null, hz } en la muestra i. Escribe sobre x.
export function rsFilter(x, sr, at, block = 64) {
  let a = 0, b = 0; const k = Math.SQRT2;
  for (let i = 0; i < x.length; i += block) {
    const { type, hz } = at(i), open = !type || (type === 'lp' && hz >= 19900), g = Math.tan(Math.PI * Math.min(0.49, Math.max(10, open ? 20000 : hz) / sr)), d = 1 / (1 + g * (g + k)), end = Math.min(x.length, i + block);
    for (let j = i; j < end; j++) { const v0 = x[j], v3 = v0 - b, v1 = d * (a + g * v3), v2 = b + g * v1; a = 2 * v1 - a; b = 2 * v2 - b; if (!open) x[j] = type === 'lp' ? v2 : v0 - k * v1 - v2; }
  }
  return x;
}

// ---------- .mid de la canción: una pista por pista de Circuit Rhythm, secciones marcadas, swing y movimiento ----------
const rsVlq = (n) => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; };
const rsU32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255], rsTxt = (x) => [...new TextEncoder().encode(x)], rsName = (x) => [0, 0xff, 0x03, ...rsVlq(rsTxt(x).length), ...rsTxt(x)];
const RS_GM = [36, 39, 42, 46, 37, null, null, 49];
// ev: [{ s, l, v, n (nota que se toca), abs (altura real) }]
export function rsToMidi(ev, tl, { tempo = 128, swing = 50, names = [], sectionNames = {}, title = 'Song', channels = [1, 2, 3, 4, 5, 6, 7, 8], drumRack = false, moves = [], ppq = 96 } = {}) {
  const q = ppq / 4, us = Math.round(60000000 / tempo), sw = Math.max(0, Math.min(25, swing - 50)) / 50, end = tl.bars * 16 * q, tick = (s) => Math.round((s + (s % 2 ? sw : 0)) * q), chunks = [];
  const meta = [...rsName(title), 0, 0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255, 0, 0xff, 0x58, 4, 4, 2, 24, 8]; let last = 0;
  for (const x of tl.sections) { const at = x.start * 16 * q, b = rsTxt(sectionNames[x.id] || x.id); meta.push(...rsVlq(at - last), 0xff, 0x06, ...rsVlq(b.length), ...b); last = at; }
  meta.push(...rsVlq(end - last), 0xff, 0x2f, 0); chunks.push(meta);
  const put = (nm, rows) => { const trk = rsName(nm); let lt = 0; rows.sort((a, b) => a[0] - b[0] || a[1] - b[1]); for (const [at, , b] of rows) { trk.push(...rsVlq(at - lt), ...b); lt = at; } trk.push(...rsVlq(Math.max(0, end - lt)), 0xff, 0x2f, 0); chunks.push(trk); };
  for (let t = 0; t < 8; t++) {
    const own = ev.filter((e) => e.l === t), cc = drumRack ? [] : moves.filter((m) => m.msg[0] === (0xb0 | (channels[t] - 1))); if (!own.length) continue;
    const rows = cc.map((m) => [m.s * q, 0, m.msg]), ch = drumRack && RS_GM[t] != null ? 9 : channels[t] - 1;
    own.forEach((e) => { const n = (drumRack ? RS_GM[t] ?? e.abs : e.n) & 127, on = tick(e.s); rows.push([on, 2, [0x90 | ch, n, Math.max(1, Math.min(127, e.v))]], [Math.max(on + 1, Math.min(tick(e.s + 1), on + q / 2)), 1, [0x80 | ch, n, 0]]); });
    put(names[t] || RS_IDS[t], rows);
  }
  const mas = drumRack ? [] : moves.filter((m) => m.msg[0] === 0xbf); if (mas.length) put('Circuit Rhythm · filter', mas.map((m) => [m.s * q, 0, m.msg]));
  const out = [0x4d, 0x54, 0x68, 0x64, ...rsU32(6), 0, 1, 0, chunks.length, (ppq >> 8) & 255, ppq & 255]; for (const c of chunks) { out.push(0x4d, 0x54, 0x72, 0x6b, ...rsU32(c.length)); for (const b of c) out.push(b); }
  return new Uint8Array(out);
}

// ---------- patrones (05) ----------
// El groove A de la canción que saldría de ese estado, en el formato de 05 Patrones
export function rsPattern(state, opts) {
  const f = rsFamily(state, opts), role = ['kick', 'clap', 'hat', 'ohat', 'perc', 'bass', 'synth', 'fx'];
  return { fam: f, root: f.root, lanes: role.map((r, t) => ({ role: r, track: t, melodic: t === 5 || t === 6, ...(t === 6 ? { root: f.roots[6] } : {}), steps: f.tracks[t][t === RS_FX ? 2 : 1].map((x) => (x ? { ...x } : null)) })) };
}
// Al revés: una pista del patrón tocada a mano, como los 8 patrones de su pista en la canción. fam: la familia que saldría sin tocarla
export function rsLaneFrom(fam, t, steps, root) {
  const N = fam.steps, d = fam.duo, l = RS_LANE[t], note = t === 5 || t === 6, cp = (a) => a.map((e) => ({ ...e }));
  const A = Array.from({ length: N }, (_, k) => [k, steps[k % steps.length]]).filter(([, x]) => x).map(([k, x]) => ({ t: k, v: x.v, ...(note ? { n: root + (x.n || 0), d: 0.5 } : {}), ...(x.p != null ? { p: x.p } : {}) }));
  const was = d.lanes[l], soft = A.filter((e, i) => (t === 0 ? e.t % 4 === 0 : note ? e.t % 8 === 0 || i % 2 === 0 : i % 2 === 0)).map((e) => ({ ...e, v: Math.max(1, e.v - 12) })), endFill = was[4].filter((e) => e.t >= N - 4);
  return { ev: [soft, cp(A), cp(A), cp(A), [...A.filter((e) => e.t < N - 4), ...cp(endFill)], cp(A), cp(was[6]), []], root: fam.duo.root, scale: fam.scale, fig: d.figs[l] || '', ...(note ? { rg: { light: [0, 0], groove: [1, 4], mid: [1, 2], groove2: [1, 2], alt: [5, 5], fillbuild: [3, 4], build: [4, 4], break: [0, 0], off: [7, 7] }, ro: d.roles[l] } : {}) };
}
