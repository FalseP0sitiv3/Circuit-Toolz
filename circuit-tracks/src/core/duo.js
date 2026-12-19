// core/duo.js — «Dúo»: una canción repartida entre Circuit Rhythm y Circuit Tracks, que suenan a la vez.
// ESTE ARCHIVO ES EL MISMO EN LAS DOS HERRAMIENTAS (circuit-rhythm/src/core/duo.js y circuit-tracks/src/core/duo.js):
// las dos generan exactamente la misma canción a partir del mismo estado. La prueba «duo» de cada una lo comprueba.
// Nombres propios (duo…/DUO_…), porque cada herramienta une sus módulos en un solo ámbito. Usa el motor común (compose.js y
// struct.js, también los mismos archivos en las dos).
// v3 (Rhythm 3.0 · Tracks 4.1): `eng: 2` compone desde una idea común, como las canciones de cada herramienta: tipo de canción,
// armonía, frase, figuras y 12 estructuras. Las canciones hechas antes (eng 1, o un código DUO1) se tocan tal cual.
//
// Reparto (16 carriles):
//  · Rhythm: Kick, Clap, Hat, Open hat, Perc y FX. Su pista 6 no suena: encadena patrones vacíos de 1 compás que
//    marcan cuánto dura cada escena (reloj). La pista 7 queda libre.
//  · Tracks: bajo (Synth 1), lead o stabs (Synth 2), un sinte externo opcional (MIDI 1, p. ej. un Model D), reloj
//    (MIDI 2) y percusión extra (Drum 1–4: grave, rim, shaker, clave/cencerro) que rellena los huecos de Circuit Rhythm y
//    entra cuando sube la energía.
// Plan común: las mismas secciones, escenas y compases en los dos equipos, para que sus proyectos suenen juntos con un
// reloj común. Determinista: mismo estado → misma canción. Cada carril tiene su semilla (cambiar uno no toca los
// demás) y un carril con candado guarda sus patrones tal cual.
// v2 (Rhythm 2.17 · Tracks 3.22): la canción se ve troceada por patrones (duoBlocks), cualquier trozo suena en bucle
// y se puede guardar como loop (duoSnapshot); los loops guardados se lanzan en directo en las dos Circuits, cambiando
// al acabar la vuelta o en el compás siguiente (duoSegEvents + duoNextBoundary). duoPickPort elige el puerto de cada
// Circuit sin confundirlas ni coger su segundo puerto. `proj`: el número de proyecto, el mismo en las dos.

import { composeSong, laneIdeas, muHash, muKit, muFxHits, muCarry, muTones, muProgList, muOctave, muTonic, muShift, KINDS, FIGS, DRUMS } from './compose.js';
import { muArrange, muMixEnergy, muSweep, muCurve, MU_STRUCTS } from './struct.js';

export const DUO_V = 1;
export const DUO_LANES = [
  { dev: 'rhythm', t: 0, id: 'kick', kind: 'hit' },
  { dev: 'rhythm', t: 1, id: 'clap', kind: 'hit' },
  { dev: 'rhythm', t: 2, id: 'hat', kind: 'hit' },
  { dev: 'rhythm', t: 3, id: 'ohat', kind: 'hit' },
  { dev: 'rhythm', t: 4, id: 'perc', kind: 'hit' },
  { dev: 'rhythm', t: 5, id: 'rclock', kind: 'timer' },
  { dev: 'rhythm', t: 6, id: 'rfree', kind: 'free' },
  { dev: 'rhythm', t: 7, id: 'fx', kind: 'hit' },
  { dev: 'tracks', t: 0, id: 'bass', kind: 'note' },
  { dev: 'tracks', t: 1, id: 'lead', kind: 'note' },
  { dev: 'tracks', t: 2, id: 'ext', kind: 'note' },
  { dev: 'tracks', t: 3, id: 'tclock', kind: 'timer' },
  { dev: 'tracks', t: 4, id: 'low', kind: 'hit', drum: 0 },
  { dev: 'tracks', t: 5, id: 'rim', kind: 'hit', drum: 1 },
  { dev: 'tracks', t: 6, id: 'shaker', kind: 'hit', drum: 2 },
  { dev: 'tracks', t: 7, id: 'bell', kind: 'hit', drum: 3 },
];
export const DUO_L = Object.fromEntries(DUO_LANES.map((x, i) => [x.id, i]));
// Escalas de Circuit Tracks en el orden de Scale View (tipo 0–15 en su proyecto)
export const DUO_SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10], melodic: [0, 2, 3, 5, 7, 9, 11], harmonic: [0, 2, 3, 5, 7, 8, 11], bebopDorian: [0, 2, 3, 4, 5, 7, 9, 10],
  blues: [0, 3, 5, 6, 7, 10], pentaMinor: [0, 3, 5, 7, 10], hungarian: [0, 2, 3, 6, 7, 8, 11], ukrainian: [0, 2, 3, 6, 7, 9, 10],
  marva: [0, 1, 4, 6, 7, 9, 11], todi: [0, 1, 3, 6, 7, 8, 11], wholeTone: [0, 2, 4, 6, 8, 10], chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};
export const DUO_SCALE_IDS = Object.keys(DUO_SCALES);
export const DUO_STYLES = { techno: 130, rumble: 132, minimal: 126, house: 124, breakbeat: 130, electro: 128, industrial: 128, halftime: 140, euclid: 124 };
export const DUO_STYLE_IDS = Object.keys(DUO_STYLES);
// estilos de los synths (octava, gate, densidad, acentos, ligados) y los que salen con «auto» según la batería
export const DUO_SYNTHS = {
  offbeat: { oct: 36, gate: 0.5, dens: 0.35 }, rolling: { oct: 36, gate: 0.55, dens: 0.85 }, acid: { oct: 36, gate: 0.6, dens: 0.75, acc: 0.3, slide: 0.25 },
  sub: { oct: 36, gate: 0.95, dens: 0.3 }, arp: { oct: 60, gate: 0.6, dens: 1 }, stab: { oct: 48, gate: 0.35, dens: 0.4 }, chords: { oct: 48, gate: 0.9, dens: 1 },
  pad: { oct: 48, gate: 1, dens: 1 }, lead: { oct: 60, gate: 0.7, dens: 0.5 }, perc: { oct: 48, gate: 0.25, dens: 0.4, acc: 0.25 }, drone: { oct: 48, gate: 1, dens: 1 },
};
export const DUO_BASS_STYLES = ['offbeat', 'rolling', 'acid', 'sub'];
export const DUO_LEAD_STYLES = ['stab', 'chords', 'arp', 'lead', 'pad', 'perc'];
export const DUO_EXT_STYLES = ['pad', 'drone', 'sub', 'offbeat', 'rolling', 'acid', 'arp', 'lead'];
export const DUO_AUTO = { techno: ['offbeat', 'stab'], rumble: ['rolling', 'stab'], minimal: ['offbeat', 'perc'], house: ['offbeat', 'chords'], breakbeat: ['acid', 'lead'],
  electro: ['acid', 'arp'], industrial: ['rolling', 'stab'], halftime: ['sub', 'pad'], euclid: ['perc', 'arp'] };
export const DUO_DEFAULTS = { v: DUO_V, strategy: 'hypnotic', reshuffle: 0, seed: 1, style: 'techno', tempo: 132, root: 9, scale: 'minor', steps: 16, density: 0.5, swing: 50,
  bass: 'auto', lead: 'auto', ext: '', perc: true, prob: true, laneSeeds: {}, frozen: {}, rch: [1, 2, 3, 4, 5, 6, 7, 8], tch: [1, 2, 3, 4, 10], proj: 1,
  eng: 2, cv: 2, octs: {}, snd: {}, kind: 'hypnotic', drums: 'auto', harm: 'auto', phrase: 'auto', figs: {}, lanes: {}, pseed: null, sections: null, move: 0.6, fix: {} };
// notas de batería de Circuit Tracks (Drum 1–4) y, para un Drum Rack de Ableton, las de cada carril
export const DUO_TRACKS_DRUM_NOTES = [60, 62, 64, 65];
export const DUO_GM = { kick: 36, clap: 39, hat: 42, ohat: 46, perc: 37, fx: 49, low: 45, rim: 37, shaker: 70, bell: 56 };

// ---------- utilidades ----------
export function duoRng(seed) {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const duoMix32 = (a, b) => (Math.imul((a >>> 0) ^ 0x9e3779b9, 2654435761) + Math.imul(b + 0x632be5ab, 40503)) >>> 0;
const duoV = (v) => Math.max(1, Math.min(127, Math.round(v)));
export function duoEuclid(k, n, rot = 0) {
  const out = []; let b = 0;
  for (let i = 0; i < n; i++) { const prev = b; b = Math.floor(((i + 1) * k) / n); out.push(b > prev); }
  return out.map((_, i) => out[(((i - rot) % n) + n) % n]);
}
const duoTile = (arr, n) => Array.from({ length: n }, (_, i) => (arr[i % arr.length] ? { ...arr[i % arr.length] } : null));
const duoCopy = (arr) => arr.map((s) => (s ? { ...s } : null));
const duoHitsOf = (arr) => arr.map((s, t) => (s ? { t, v: s.v, ...(s.p != null ? { p: s.p } : {}) } : null)).filter(Boolean);
const duoSort = (ns) => ns.sort((a, b) => a.t - b.t || (a.n ?? 0) - (b.n ?? 0));

// Estado completo y válido a partir de cualquier cosa (también de un código pegado)
export function duoState(x = {}) {
  const s = { ...DUO_DEFAULTS, ...(x && typeof x === 'object' ? x : {}) };
  s.eng = +s.eng === 1 ? 1 : 2;
  s.cv = +s.cv === 1 ? 1 : 2; // compositor (compose.js): 1, las canciones de antes de la v4.3 de Circuit Tracks y la 3.1 de Circuit Rhythm
  // v4.3 · octs: octavas puestas a mano en Synth 1, Synth 2 y MIDI 1 (carriles 8–10) · snd: semitonos que suma a la nota el sonido elegido
  for (const [k, m] of [['octs', 4], ['snd', 48]]) s[k] = Object.fromEntries(Object.entries(s[k] && typeof s[k] === 'object' ? s[k] : {}).filter(([l, v]) => [8, 9, 10].includes(+l) && Number.isFinite(+v) && v != null).map(([l, v]) => [l, Math.max(-m, Math.min(m, Math.round(+v)))]).filter(([, v]) => v || k === 'snd'));
  if (!(s.eng === 1 ? DUO_STRATEGIES : MU_STRUCTS)[s.strategy]) s.strategy = 'dj';
  if (!DUO_STYLES[s.style]) s.style = 'techno';
  if (!DUO_SCALES[s.scale]) s.scale = 'minor';
  s.steps = +s.steps === 32 ? 32 : 16;
  s.seed = Math.max(1, Math.floor(+s.seed) || 1);
  s.reshuffle = Math.max(0, Math.floor(+s.reshuffle) || 0);
  s.root = ((Math.floor(+s.root) % 12) + 12) % 12 || 0;
  s.tempo = Math.max(40, Math.min(240, Math.round(+s.tempo) || 130));
  s.swing = Math.max(20, Math.min(80, Math.round(+s.swing) || 50));
  s.density = Math.max(0, Math.min(1, +s.density));
  if (!Number.isFinite(s.density)) s.density = 0.5;
  if (s.bass !== 'auto' && !DUO_BASS_STYLES.includes(s.bass)) s.bass = 'auto';
  if (s.lead !== 'auto' && !DUO_LEAD_STYLES.includes(s.lead)) s.lead = 'auto';
  if (s.ext && !DUO_EXT_STYLES.includes(s.ext) && !(s.eng === 2 && (s.ext === 'auto' || FIGS[s.ext]))) s.ext = '';
  if (!KINDS[s.kind]) s.kind = 'hypnotic';
  if (!DRUMS[s.drums]) s.drums = 'auto';
  if (s.harm !== 'auto' && !muProgList(s.scale).includes(s.harm)) s.harm = 'auto';
  s.phrase = [1, 2, 4].includes(+s.phrase) ? +s.phrase : 'auto';
  if (s.harm !== 'auto' && s.phrase !== 'auto' && s.harm.split('-').length > s.phrase) s.phrase = 'auto';
  s.pseed = s.pseed != null && Number.isFinite(+s.pseed) ? Math.floor(+s.pseed) : null;
  s.move = Number.isFinite(+s.move) ? Math.max(0, Math.min(1, +s.move)) : 0.6;
  s.fix = Object.fromEntries(['tempo', 'scale', 'strategy', 'swing'].filter((k) => s.fix?.[k]).map((k) => [k, true]));
  s.figs = Object.fromEntries(Object.entries(s.figs || {}).filter(([k, v]) => [0, 1, 2].includes(+k) && FIGS[v]));
  s.lanes = Object.fromEntries(Object.entries(s.lanes || {}).filter(([k, v]) => +k >= 0 && +k < 8 && v && (FIGS[v.fig] || DRUMS[v.fig])).map(([k, v]) => [k, { fig: v.fig, ...(Number.isFinite(+v.seed) && v.seed != null ? { seed: Math.floor(+v.seed) } : {}) }]));
  s.sections = Array.isArray(s.sections) && s.eng === 2 ? s.sections.filter((x) => x && typeof x.mix === 'string' && x.mix.length === 8).slice(0, 24).map((x) => ({ id: String(x.id || 'groove').slice(0, 12), bars: [4, 8, 16, 24, 32].includes(+x.bars) ? +x.bars : 8, mix: [...x.mix].map((m) => ('-lghafbk'.includes(m) ? m : '-')).join(''), energy: muMixEnergy(x.mix) })) : null;
  if (s.sections && !s.sections.length) s.sections = null;
  s.perc = s.perc !== false; s.prob = s.prob !== false;
  s.laneSeeds = Object.fromEntries(Object.entries(s.laneSeeds || {}).filter(([k, v]) => DUO_LANES[+k] && Number.isFinite(+v)).map(([k, v]) => [k, Math.floor(+v)]));
  s.frozen = Object.fromEntries(Object.entries(s.frozen || {}).filter(([k, v]) => DUO_LANES[+k] && (s.eng === 1 ? Array.isArray(v) && v.length === 8 : v && Array.isArray(v.ev) && v.ev.length === 8)));
  s.rch = Array.from({ length: 8 }, (_, i) => Math.max(1, Math.min(16, Math.round(+(s.rch || [])[i]) || i + 1)));
  s.tch = [1, 2, 3, 4, 10].map((d, i) => Math.max(1, Math.min(16, Math.round(+(s.tch || [])[i]) || d)));
  s.proj = Math.max(1, Math.min(64, Math.round(+s.proj) || 1));
  s.v = DUO_V;
  return s;
}
export const duoBassStyle = (s) => (s.bass === 'auto' ? DUO_AUTO[s.style][0] : s.bass);
export const duoLeadStyle = (s) => (s.lead === 'auto' ? DUO_AUTO[s.style][1] : s.lead);
export const duoExtIsBass = (s) => DUO_BASS_STYLES.includes(s.ext);
export const duoLaneSeed = (s, l) => (s.laneSeeds[l] != null ? s.laneSeeds[l] : s.seed);

// ---------- batería de Circuit Rhythm: base de 16 pasos por carril y estilo ----------
function duoDrumBase(id, style, R, d) {
  const out = Array(16).fill(null), maybe = (p) => R() < p;
  const put = (i, v) => { out[((i % 16) + 16) % 16] = { v: duoV(v * (0.85 + R() * 0.15)) }; };
  const all = (f) => { for (let i = 0; i < 16; i++) f(i); };
  if (id === 'fx') { if (maybe(0.6)) put(0, 100); return out; }
  if (style === 'euclid') {
    const j = ['kick', 'clap', 'hat', 'ohat', 'perc'].indexOf(id);
    const k = [4, 2 + Math.floor(R() * 2), 5 + Math.floor(R() * 6 * d), 2 + Math.floor(R() * 3), 3 + Math.floor(R() * 5 * d)][j];
    duoEuclid(k, 16, id === 'kick' ? 0 : Math.floor(R() * 16)).forEach((on, i) => { if (on) put(i, [120, 105, 85, 90, 80][j]); });
    return out;
  }
  const S = {
    techno: { kick: () => { for (const i of [0, 4, 8, 12]) put(i, 120); if (maybe(0.5)) put(14 + (maybe(0.5) ? 1 : 0), 70); },
      clap: () => { put(4, 105); put(12, 105); }, ohat: () => all((i) => { if (i % 4 === 2) put(i, 95); }),
      hat: () => all((i) => { if (i % 4 !== 2 && maybe(0.35 + d * 0.6)) put(i, i % 2 ? 70 : 90); }), perc: () => all((i) => { if (i % 4 && maybe(d * 0.35)) put(i, 80); }) },
    rumble: { kick: () => { for (const i of [0, 4, 8, 12]) put(i, 125); }, clap: () => { for (const i of [4, 12]) if (maybe(0.7)) put(i, 95); },
      hat: () => all((i) => put(i, i % 4 === 2 ? 100 : 60)), ohat: () => {}, perc: () => all((i) => { if (i % 4 === 3 && maybe(d)) put(i, 75); }) },
    minimal: { kick: () => { for (const i of [0, 4, 8, 12]) put(i, 115); }, clap: () => { if (maybe(0.6)) put(12, 90); },
      hat: () => { for (let i = 2; i < 16; i += 4) put(i, 85); }, ohat: () => { if (maybe(0.5)) put(10, 70); }, perc: () => all((i) => { if (maybe(d * 0.3)) put(i, 65 + R() * 30); }) },
    house: { kick: () => { for (const i of [0, 4, 8, 12]) put(i, 118); }, clap: () => { put(4, 108); put(12, 108); }, ohat: () => { for (let i = 2; i < 16; i += 4) put(i, 92); },
      hat: () => { for (const i of [1, 5, 9, 13]) if (maybe(0.5 + d * 0.4)) put(i, 70); }, perc: () => all((i) => { if (maybe(d * 0.25)) put(i, 70); }) },
    breakbeat: { kick: () => { put(0, 120); put(10, 120); if (maybe(0.6)) put(7, 90); }, clap: () => { put(4, 112); put(12, 112); if (maybe(0.5)) put(15, 60); },
      hat: () => { for (let i = 0; i < 16; i += 2) put(i, i % 4 ? 70 : 90); }, ohat: () => { if (maybe(d)) put(14, 80); }, perc: () => { if (maybe(d * 0.5)) put(3, 70); } },
    electro: { kick: () => { for (const i of [0, 6, 10]) put(i, 120); if (maybe(0.5)) put(13, 90); }, clap: () => { put(4, 110); put(12, 110); },
      hat: () => all((i) => { if (maybe(0.4 + d * 0.4)) put(i, i % 2 ? 65 : 95); }), ohat: () => {}, perc: () => all((i) => { if (maybe(d * 0.3)) put(i, 80); }) },
    industrial: { kick: () => { for (const i of [0, 4, 8, 12]) put(i, 127); all((i) => { if (i % 4 && maybe(d * 0.4)) put(i, 80); }); },
      clap: () => { put(4, 115); put(12, 115); if (maybe(0.5)) put(14, 90); }, hat: () => all((i) => put(i, i % 2 ? 80 : 110)), ohat: () => {},
      perc: () => all((i) => { if (maybe(0.3 + d * 0.4)) put(i, 90 + R() * 30); }) },
    halftime: { kick: () => { put(0, 125); if (maybe(0.6)) put(3, 90); if (maybe(0.5)) put(11, 85); }, clap: () => put(8, 115),
      hat: () => { for (let i = 0; i < 16; i += 2) put(i, i % 4 ? 70 : 95); }, ohat: () => { if (maybe(d)) put(6, 80); }, perc: () => {} },
  };
  (S[style] || S.techno)[id]();
  return out;
}

// ---------- los 8 papeles de un carril de golpes (los mismos que en las canciones de Circuit Rhythm) ----------
//   1 ligero (intro; break en FX) · 2 A · 3 A · 4 A' (remate sutil en el último tiempo) · 5 fill · 6 B · 7 build · 8 silencio
function duoHitSlots(id, main, alt, n, R, prob) {
  const empty = () => Array(n).fill(null), h = (v) => ({ v: duoV(v) });
  let light = empty();
  if (id === 'kick') main.forEach((s, i) => { if (s && i % 4 === 0) light[i] = { ...s }; });
  if (id === 'hat' || id === 'shaker') { main.forEach((s, i) => { if (s && i % 4 === 2) light[i] = h(Math.min(s.v, 85)); }); if (!light.some(Boolean)) for (let i = 2; i < n; i += 4) light[i] = h(78); }
  if (id === 'perc' || id === 'bell') main.forEach((s, i) => { if (s && i % 8 === 6) light[i] = { ...s }; });
  if (id === 'low' || id === 'rim') { let k = 0; main.forEach((s, i) => { if (s && k++ % 2 === 0) light[i] = h(s.v - 15); }); }
  if (id === 'fx') { light = empty(); light[0] = h(100); } // FX: atmósfera o pad largo (break)
  const fill = duoCopy(main), a = n - 4;
  if (id === 'kick') { fill[n - 2] = null; fill[n - 1] = null; }
  if (id === 'clap') for (let i = a; i < n; i++) fill[i] = h(55 + (i - a) * 20);
  if (id === 'hat' || id === 'shaker') for (let i = a; i < n; i++) fill[i] = h(70 + (i - a) * 12);
  if (id === 'perc') { fill[n - 3] = h(95); fill[n - 1] = h(110); }
  if (id === 'low') { for (let i = a; i < n; i++) fill[i] = null; for (let i = n - 3; i < n; i++) fill[i] = h(80 + (i - n + 3) * 18); } // redoble de tom tras el último bombo
  if (id === 'rim' || id === 'bell' || id === 'ohat') for (let i = a; i < n; i++) fill[i] = null;
  const turn = duoCopy(main);
  if (id === 'hat' || id === 'shaker') { if (!turn[n - 3]) turn[n - 3] = h(68); if (!turn[n - 1]) turn[n - 1] = h(76); }
  if (id === 'ohat' && R() < 0.6) turn[n - 2] = h(88);
  if (id === 'perc') { turn[n - 2] = h(86); if (R() < 0.5) turn[n - 4] = null; }
  if (id === 'clap' && !turn[n - 1]) turn[n - 1] = h(48);
  if (id === 'low' && !turn[n - 2]) turn[n - 2] = h(88);
  if (id === 'rim' && !turn[n - 1]) turn[n - 1] = h(58);
  const build = empty(), ramp = (i) => 35 + (92 * i) / (n - 1);
  if (id === 'kick') for (let i = 0; i < n - 4; i += 4) build[i] = h(118);
  if (id === 'clap') for (let i = 0; i < n; i++) if (i < n / 2 ? i % 2 === 0 : true) build[i] = h(ramp(i));
  if (id === 'hat' || id === 'shaker') for (let i = 0; i < n; i++) build[i] = h(id === 'shaker' ? 40 + (70 * i) / (n - 1) : 50 + (70 * i) / (n - 1));
  if (id === 'perc') for (let i = 2; i < n - 2; i += 4) build[i] = h(80 + (i / n) * 30);
  if (id === 'low') for (const i of [n - 7, n - 5, n - 3, n - 2, n - 1]) build[i] = h(70 + ((i - n + 7) / 6) * 50);
  if (id === 'fx') build[0] = h(110); // riser o impacto
  const slots = [light, duoCopy(main), duoCopy(main), turn, fill, alt, build, empty()];
  // probabilidad en golpes suaves de hats y percusión: la repetición cambia sola en cada vuelta
  if (prob && (id === 'hat' || id === 'perc' || id === 'shaker')) for (const sl of [1, 2, 3, 5]) slots[sl].forEach((s) => { if (s && s.v < 80) s.p = 5; });
  return slots;
}

// ---------- percusión extra de Circuit Tracks: rellena los huecos de la batería de Circuit Rhythm ----------
// occ: pasos (de 16) ocupados por el bombo, la palma, los hats y la percusión de Circuit Rhythm en su groove A
function duoPercBase(id, R, d, occ) {
  const out = Array(16).fill(null);
  const put = (i, v) => { out[i] = { v: duoV(v) }; };
  const free = (i) => !occ.kick.has(i) && !occ.clap.has(i);
  if (id === 'low') { // grave (tom / conga): golpes sincopados donde no hay bombo ni palma
    const pref = [3, 6, 11, 14, 7, 10, 15, 2, 13, 9].filter(free);
    const k = Math.min(pref.length, 2 + Math.round(d * 2) + (R() < 0.3 ? 1 : 0)), r0 = Math.floor(R() * 3);
    const pick = [...pref.slice(r0), ...pref.slice(0, r0)].slice(0, k).sort((a, b) => a - b);
    pick.forEach((i, j) => put(i, (j === 0 ? 98 : 76) + R() * 14));
  } else if (id === 'rim') { // golpes fantasma en semicorcheas impares, sin pisar bombo, palma ni percusión
    const c = [1, 3, 5, 7, 9, 11, 13, 15].filter((i) => free(i) && !occ.perc.has(i));
    const k = Math.min(c.length, 1 + Math.round(d * 2)), r0 = Math.floor(R() * c.length);
    for (let j = 0; j < k; j++) put(c[(r0 + j * 3) % c.length], 52 + R() * 26);
  } else if (id === 'shaker') { // shaker: semicorcheas suaves si los hats son escasos; si no, acentos en la «a» de cada tiempo
    if (occ.hats.size >= 8) { for (let i = 3; i < 16; i += 4) if (R() < 0.55 + d * 0.4) put(i, 64 + R() * 18); if (R() < d) put(1 + 4 * Math.floor(R() * 4), 58); }
    else for (let i = 0; i < 16; i++) put(i, [84, 50, 66, 52][i % 4] + R() * 8 - (occ.hats.has(i) ? 14 : 0));
  } else if (id === 'bell') { // clave / cencerro: euclídeo de 3 o 5 golpes, girado para no caer en el bombo ni en la palma
    const k = R() < 0.5 ? 3 : 5, r0 = Math.floor(R() * 16);
    let best = null;
    for (let r = 0; r < 16 && !best; r++) { const e = duoEuclid(k, 16, (r0 + r) % 16); if (e.every((on, i) => !on || free(i))) best = e; }
    (best || duoEuclid(k, 16, r0)).forEach((on, i) => { if (on && free(i)) put(i, 86 + R() * 14); });
  }
  return out;
}

// ---------- synths de Circuit Tracks (mismo generador que «Patrones» en la herramienta de Circuit Tracks) ----------
const DUO_PROGS = [[0], [0, 5], [0, 3], [0, 5, 6, 4], [0, 6, 5, 6], [0, 2, 5, 4], [0, 3, 4, 0], [0, 5, 2, 6], [0, 0, 5, 6]];
function duoArp(tones, mode, r) {
  const up = [...tones].sort((a, b) => a - b), down = [...up].reverse();
  switch (mode) {
    case 'down': return down;
    case 'updown': return up.length > 2 ? [...up, ...down.slice(1, -1)] : up;
    case 'downup': return down.length > 2 ? [...down, ...up.slice(1, -1)] : down;
    case 'random': { const a = [...up]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
    case 'converge': { const out = []; let i = 0, j = up.length - 1; while (i <= j) { out.push(up[i++]); if (i <= j) out.push(up[j--]); } return out; }
    case 'pinky': return up.slice(1).flatMap((x) => [up[0], x]);
    case 'leap': return up.flatMap((x, i) => (i % 2 ? [x + 12] : [x]));
    default: return up;
  }
}
export function duoSynthPattern({ style = 'offbeat', root = 0, scale = 'minor', steps = 16, seed = 1, density = null, octave = null } = {}) {
  const st = DUO_SYNTHS[style] || DUO_SYNTHS.offbeat;
  const dens = density ?? st.dens, acc = st.acc ?? 0.15, sl = st.slide ?? 0, gate = st.gate;
  const base = (octave ?? st.oct) + root, iv = DUO_SCALES[scale] || DUO_SCALES.minor, L = iv.length, N = steps, r = duoRng(seed);
  const deg = (x) => base + iv[((x % L) + L) % L] + 12 * Math.floor(x / L);
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const vel = (a = false) => (a ? 127 : Math.round(88 + r() * 30 * 0.6));
  const notes = [], add = (t, n, d, v, extra = {}) => { if (t < N && n >= 0 && n <= 127) notes.push({ t, n, d: Math.max(0.25, Math.min(d, N - t)), v, ...extra }); };
  const voicing = (x, size, inv) => { const ns = [0, 2, 4, 6].slice(0, size).map((y) => deg(x + y)); for (let i = 0; i < inv % size; i++) ns.push(ns.shift() + 12); return ns; };
  const fifth = Math.max(0, iv.indexOf(7)), seventh = L >= 7 ? 6 : L - 1;
  switch (style) {
    case 'offbeat': for (let t = 0; t < N; t++) { if (t % 4 === 2) add(t, r() < 0.8 ? deg(0) : pick([deg(L), deg(fifth)]), gate, vel(r() < acc)); else if (t % 4 !== 0 && r() < dens * 0.35) add(t, pick([deg(0), deg(0), deg(seventh - L), deg(L)]), gate * 0.8, vel()); } break;
    case 'rolling': for (let t = 0; t < N; t++) { if (t % 4 === 0) continue; if (r() < dens) add(t, r() < 0.75 ? deg(0) : pick([deg(L), deg(fifth), deg(2)]), gate, vel(t % 4 === 2 && r() < acc + 0.2)); } break;
    case 'acid': { let prev = null; for (let t = 0; t < N; t++) { if (r() > dens) { prev = null; continue; } const n = pick([0, 0, 0, 2, fifth, seventh, L].map(deg)) + (r() < 0.22 ? 12 : 0); const slide = prev !== null && r() < sl; if (slide) { prev.d = 1.05; prev.slide = true; } const e = { t, n, d: gate, v: vel(r() < acc) }; notes.push(e); prev = e; } break; }
    case 'sub': { let t = 0; while (t < N) { const len = r() < 0.6 ? 8 : 4; add(t, r() < 0.7 ? deg(0) : pick([deg(seventh - L), deg(fifth - L)]), len * gate, vel()); t += len; } break; }
    case 'arp': {
      const prog = pick(DUO_PROGS), shape = pick([[0, 2, 4], [0, 2, 4, 6], [0, 2, 4, L], [0, 4, L, L + 2], [0, 1, 4], [0, 2, 6]]);
      const mode = pick(['up', 'down', 'updown', 'downup', 'random', 'converge', 'pinky', 'leap']), span = pick([1, 1, 2, 2, 3]);
      const rate = pick([1, 1, 1, 2]), gaps = r() < 0.35 ? duoEuclid(Math.max(3, Math.round((N / rate) * (0.55 + dens * 0.35))), Math.ceil(N / rate), Math.floor(r() * 8)) : null;
      const accEvery = pick([3, 4, 4, 6, 8]);
      let k = 0;
      for (let t = 0; t < N; t += rate) {
        const chord = prog[Math.floor(t / 16) % prog.length], tones = [];
        for (let o = 0; o < span; o++) for (const x of shape) tones.push(deg(chord + x + o * L));
        const seq = duoArp(tones, mode, r), on = gaps ? gaps[(t / rate) % gaps.length] : r() < Math.max(dens, 0.55);
        if (on) add(t, seq[k % seq.length], gate * rate, vel(k % accEvery === 0 && r() < acc + 0.5));
        k++;
      }
      break;
    }
    case 'stab': { const prog = pick(DUO_PROGS), k0 = Math.max(2, Math.round(dens * 8 * (N / 16)) + Math.floor(r() * 3) - 1), hits = duoEuclid(k0, N, Math.floor(r() * N)), size = pick([3, 4]), inv = Math.floor(r() * 3);
      hits.forEach((on, t) => { if (on) voicing(prog[Math.floor(t / 16) % prog.length], size, inv).forEach((n) => add(t, n, gate * 2, vel(r() < acc))); }); break; }
    case 'chords': { const prog = pick(DUO_PROGS), size = pick([3, 4, 4]), inv = Math.floor(r() * 3), rhythm = pick([[[0, 16]], [[0, 8], [8, 8]], [[0, 6], [6, 4], [10, 6]], [[0, 3], [3, 5], [8, 8]], [[0, 12], [12, 4]]]);
      let ci = 0; for (let b = 0; b * 16 < N; b++) for (const [o, len] of rhythm) { const x = prog[ci++ % prog.length]; voicing(x, size, inv).forEach((n) => add(b * 16 + o, n, len * gate, 96)); } break; }
    case 'pad': { const prog = pick(DUO_PROGS), per = pick(N >= 32 ? [16, N / 2, N] : [8, 16]), size = pick([3, 4]), inv = Math.floor(r() * 3);
      for (let t = 0, i = 0; t < N; t += per, i++) voicing(prog[i % prog.length], size, inv).forEach((n) => add(t, n, per * gate, 88 + Math.floor(r() * 10)));
      if (r() < 0.5) add(Math.floor(N / 2), deg(L + pick([4, 6, L])), (N / 2) * gate, 80); break; }
    case 'lead': { const motif = []; let t = 0; while (t < 8) { const len = pick([1, 1, 2, 2, 3]); motif.push({ t, d: pick([0, 2, 4, fifth, seventh, L, L + 2]), len }); t += len; }
      for (let rep = 0; rep * 8 < N; rep++) for (const m of motif) { const x = rep % 2 === 1 && r() < 0.4 ? m.d + pick([-1, 1, 2]) : m.d; if (r() < 0.5 + dens / 2) add(rep * 8 + m.t, deg(x), m.len * gate, vel(m.t === 0)); } break; }
    case 'perc': { const hits = duoEuclid(Math.max(2, Math.round(dens * N * 0.6)), N, Math.floor(r() * N)); hits.forEach((on, t) => { if (on) add(t, r() < 0.8 ? deg(0) : deg(L), gate, vel(r() < acc)); }); break; }
    case 'drone': { const v = pick(['root', 'fifth', 'octave', 'move', 'pulse']);
      if (v === 'pulse') { const every = pick([4, 8, 16]); for (let t = 0; t < N; t += every) add(t, deg(0), every * 0.95, 100); }
      else if (v === 'move') { add(0, deg(0), N / 2, 100); add(N / 2, deg(pick([seventh - L, 5 - L, 2])), N / 2, 100); }
      else { add(0, deg(0), N, 100); if (v === 'fifth') add(0, deg(fifth), N, 90); if (v === 'octave') add(0, deg(L), N, 90); }
      break; }
    default: break;
  }
  return { notes: duoSort(notes), octave: octave ?? st.oct };
}
// Los 8 papeles de un synth (como las canciones de Circuit Tracks). role: 'bass' | 'lead' | 'pad'. avoid: pasos con bombo
function duoSynthSlots(role, style, s, seed, avoid) {
  const N = s.steps, R = duoRng(duoMix32(seed, 77)), dens = s.density === 0.5 ? null : s.density;
  const gen = (stl, sd, extra = {}) => duoSynthPattern({ style: stl, root: s.root, scale: s.scale, steps: N, seed: sd, density: dens, ...extra });
  const m0 = gen(style, duoMix32(seed, 1)), oct = m0.octave, iv = DUO_SCALES[s.scale], L = iv.length;
  const deg = (x) => oct + s.root + iv[((x % L) + L) % L] + 12 * Math.floor(x / L);
  const altStyle = style === 'offbeat' ? 'rolling' : style === 'rolling' ? 'offbeat' : style === 'stab' ? 'chords' : style;
  // el bajo esquiva el bombo de Circuit Rhythm (los subs, notas largas, no: su cola la controla el sidechain)
  const dodge = (ns) => (role === 'bass' && style !== 'sub' && avoid ? ns.filter((e) => !avoid.has(Math.round(e.t) % N)) : ns);
  const main = dodge(m0.notes), alt = dodge(gen(role === 'bass' ? altStyle : style, duoMix32(seed, 101)).notes);
  const cp = (ns) => ns.map((e) => ({ ...e }));
  const sustained = ['pad', 'drone', 'chords', 'sub'].includes(style);
  const light = sustained ? cp(main).map((e) => ({ ...e, v: duoV(e.v - 20) })) : cp(main).filter((e, i) => i % 2 === 0 || e.t % 8 === 0).map((e) => ({ ...e, v: duoV(e.v - 15), slide: false }));
  const fill = cp(main).filter((e) => e.t < N - 4).map((e) => ({ ...e, d: Math.min(e.d, N - 4 - e.t) }));
  if (role === 'bass') { fill.push({ t: N - 3, n: deg(L), d: 0.5, v: 118 }, { t: N - 1, n: deg(0) + 12, d: 0.5, v: 110 }); }
  else if (!sustained) [0, 1, 2, 3].forEach((k) => fill.push({ t: N - 4 + k, n: deg(k * 2), d: 0.6, v: 90 + k * 10 }));
  else fill.push({ t: N - 4, n: deg(4), d: 4, v: 96 });
  const build = [], ramp = (i) => 40 + (85 * i) / Math.max(1, N - 1);
  // bajo en el build: notas repetidas que se aceleran, fuera de los bombos de Circuit Rhythm (en el build su bombo toca A' y el fill: cada negra)
  if (role === 'bass') for (let i = 0; i < N; i += i < N / 2 ? 2 : 1) { if (i % 4 === 0) continue; build.push({ t: i, n: deg(0) + (i >= (3 * N) / 4 && R() < 0.5 ? 12 : 0), d: 0.5, v: duoV(ramp(i)) }); }
  else if (role === 'lead') for (let i = 0; i < N; i += 2) build.push({ t: i, n: deg(Math.floor((i / N) * 7)), d: 0.8, v: duoV(ramp(i)) });
  else build.push({ t: 0, n: deg(0), d: N, v: 100 }, { t: 0, n: deg(4), d: N, v: 90 });
  let brk;
  if (role === 'bass') brk = gen('sub', duoMix32(seed, 55)).notes;
  else if (role === 'lead') brk = gen('pad', duoMix32(seed, 56), { octave: 48 }).notes;
  else brk = gen(style === 'drone' ? 'drone' : 'pad', duoMix32(seed, 57)).notes;
  const sparse = sustained ? light : brk;
  const slots = [sparse, cp(main), cp(main), cp(main), fill, alt, build, []];
  // el bajo no pisa ningún golpe del bombo del groove (tampoco sus fantasmas): las notas largas se retrasan un octavo
  if (role === 'bass' && style !== 'sub' && avoid) return slots.map((ns) => duoSort(ns.flatMap((e) => (!avoid.has(Math.round(e.t) % N) ? [e] : e.d > 3 ? [{ ...e, t: e.t + 2, d: e.d - 2 }] : []))));
  return slots.map(duoSort);
}

// ---------- la canción entera: 16 carriles × 8 patrones ----------
// fam.lanes[l][slot] = eventos: golpes { t, v, p? } · notas { t, n, d, v, slide? } · t en semicorcheas del patrón
function duoFamily1(state) {
  const s = duoState(state), N = s.steps, lanes = Array(16).fill(null);
  const seedOf = (l) => duoMix32(duoLaneSeed(s, l), l * 131 + DUO_STYLE_IDS.indexOf(s.style) * 17 + 3);
  const frozen = (l) => (s.frozen[l] ? s.frozen[l].map((sl) => sl.map((e) => ({ ...e }))) : null);
  const steps = {}; // patrones de golpes en pasos (para la percusión extra y el bajo)
  for (const id of ['kick', 'clap', 'hat', 'ohat', 'perc', 'fx']) {
    const l = DUO_L[id];
    if (frozen(l)) { lanes[l] = frozen(l); const A = Array(N).fill(null); lanes[l][1].forEach((e) => { if (e.t < N) A[e.t] = { v: e.v }; }); steps[id] = A; continue; }
    const sd = seedOf(l), R = duoRng(sd);
    const main = duoTile(duoDrumBase(id, s.style, duoRng(duoMix32(sd, 1)), s.density), N);
    const alt = id === 'kick' ? duoCopy(main) : duoTile(duoDrumBase(id, s.style, duoRng(duoMix32(sd, 101)), Math.min(1, s.density + 0.15)), N);
    steps[id] = main;
    lanes[l] = duoHitSlots(id, main, alt, N, R, s.prob).map(duoHitsOf);
  }
  const set16 = (arr) => new Set(arr.map((x, i) => (x ? i % 16 : -1)).filter((i) => i >= 0));
  const occ = { kick: set16(steps.kick), clap: set16(steps.clap), perc: set16(steps.perc), hats: new Set([...set16(steps.hat), ...set16(steps.ohat)]) };
  for (const id of ['low', 'rim', 'shaker', 'bell']) {
    const l = DUO_L[id];
    if (frozen(l)) { lanes[l] = frozen(l); continue; }
    const sd = seedOf(l), R = duoRng(sd);
    const main = duoTile(duoPercBase(id, duoRng(duoMix32(sd, 1)), s.density, occ), N);
    const alt = duoTile(duoPercBase(id, duoRng(duoMix32(sd, 101)), Math.min(1, s.density + 0.15), occ), N);
    // ni en el build ni en los remates: grave, rim y clave nunca caen donde golpea el bombo del groove (fantasmas incluidos)
    const kickA = new Set(steps.kick.map((x, i) => (x ? i : -1)).filter((i) => i >= 0));
    lanes[l] = duoHitSlots(id, main, alt, N, R, s.prob).map((sl) => (id === 'shaker' ? sl : sl.map((x, i) => (x && kickA.has(i) ? null : x)))).map(duoHitsOf);
  }
  const kickAvoid = new Set(steps.kick.map((x, i) => (x ? i : -1)).filter((i) => i >= 0));
  const synth = (id, role, style) => { const l = DUO_L[id]; lanes[l] = frozen(l) || duoSynthSlots(role, style, s, seedOf(l), kickAvoid); };
  synth('bass', 'bass', duoBassStyle(s));
  synth('lead', 'lead', duoLeadStyle(s));
  if (s.ext) synth('ext', duoExtIsBass(s) ? 'bass' : 'pad', s.ext); else lanes[DUO_L.ext] = Array.from({ length: 8 }, () => []);
  for (const id of ['rclock', 'rfree', 'tclock']) lanes[DUO_L[id]] = Array.from({ length: 8 }, () => []);
  return { steps: N, root: s.root, scale: s.scale, style: s.style, lanes };
}
// ---------- motor 2: todas las pistas salen de la misma idea (compose.js) ----------
// Qué pista del motor toca cada carril (bajo 0 · melodía 1 · pad 2 · bombo 4 · caja 5 · charles 6 · percusión 7)
export const DUO_BASE = { kick: 4, clap: 5, hat: 6, ohat: 6, perc: 7, bass: 0, lead: 1, ext: 2 };
const duoBaseOf = (l) => DUO_BASE[DUO_LANES[l].id];
// Lo que se le pide al motor
export const duoOpts = (s) => ({ kind: s.kind, seed: s.seed, pseed: s.pseed, steps: s.steps, density: s.density, root: s.root, scale: s.scale, tempo: s.tempo, harm: s.harm, phrase: s.phrase, style: s.drums, cv: s.cv,
  figs: { ...s.figs, ...(s.ext && s.ext !== 'auto' ? { 2: s.ext } : {}) }, lanes: s.lanes });
const DUO_R = { light: [0, 0], groove: [1, 4], mid: [1, 2], groove2: [1, 2], alt: [5, 5], fillbuild: [3, 4], build: [6, 6], break: [0, 0], off: [7, 7] };
function duoFamily2(state) {
  const s = duoState(state), N = s.steps, base = composeSong(duoOpts(s)), kit = muKit(base), lanes = Array(16).fill(null), ranges = Array(16).fill(DUO_R), roles = Array(16).fill(null), figs = Array(16).fill('');
  const shift = {}, up = (l, fig, was = 0) => { shift[l] = duoOct(s, l, fig); lanes[l] = duoShiftLane(lanes[l], shift[l] - was); };
  const ice = (l) => { const z = s.frozen[l]; if (!z) return false; const note = DUO_LANES[l].kind === 'note', moved = note && (z.root !== s.root || z.scale !== s.scale), to = moved ? muCarry(z.root, muTones(s.scale, s.root)) : null; lanes[l] = z.ev.map((sl) => { const seen = new Set(); return sl.map((e) => (to && e.n != null ? { ...e, n: to(e.n) } : { ...e })).filter((e) => { const k = e.t + ':' + (e.n ?? ''); if (seen.has(k)) return false; seen.add(k); return true; }); }); if (note) up(l, z.fig, z.k || 0); if (z.rg) ranges[l] = z.rg; roles[l] = z.ro || null; figs[l] = z.fig || ''; return true; };
  const soft = (sl) => sl.map((e) => (s.prob && e.v < 80 ? { ...e, p: 5 } : e));
  for (const id of ['kick', 'clap', 'hat', 'ohat', 'perc']) { const l = DUO_L[id]; if (ice(l)) continue; lanes[l] = kit[id].map((sl, k) => ((id === 'hat' || id === 'perc') && [1, 2, 3, 5].includes(k) ? soft(sl) : sl)); figs[l] = base.figs[DUO_BASE[id]]; }
  if (!ice(DUO_L.fx)) lanes[DUO_L.fx] = muFxHits(duoLaneSeed(s, DUO_L.fx), N);
  [['bass', 0], ['lead', 1], ['ext', 2]].forEach(([id, t]) => {
    const l = DUO_L[id]; if (id === 'ext' && !s.ext) { lanes[l] = Array.from({ length: 8 }, () => []); return; }
    if (ice(l)) return;
    lanes[l] = base.tracks[t].map((p) => p.notes.map(({ t: at, n, d, v, slide }) => ({ t: at, n, d, v, ...(slide ? { slide: true } : {}) }))); ranges[l] = base.ranges[t]; roles[l] = base.roles[t]; figs[l] = base.figs[t]; up(l, figs[l]);
  });
  // percusión extra de Circuit Tracks en los huecos de la batería
  const set16 = (id) => new Set(lanes[DUO_L[id]][1].map((e) => e.t % 16)), occ = { kick: set16('kick'), clap: set16('clap'), perc: set16('perc'), hats: new Set([...set16('hat'), ...set16('ohat')]) };
  const kickA = new Set([1, 2, 3, 4, 5].flatMap((k) => lanes[DUO_L.kick][k].map((e) => e.t)));
  for (const id of ['low', 'rim', 'shaker', 'bell']) {
    const l = DUO_L[id]; if (ice(l)) continue;
    const sd = duoMix32(duoLaneSeed(s, l), muHash(s.kind, base.style, l)), R = duoRng(sd), room = id === 'rim' && ![1, 3, 5, 7, 9, 11, 13, 15].some((i) => !occ.kick.has(i) && !occ.clap.has(i) && !occ.perc.has(i)) ? { ...occ, perc: new Set() } : occ, main = duoTile(duoPercBase(id, duoRng(duoMix32(sd, 1)), s.density, room), N), alt = duoTile(duoPercBase(id, duoRng(duoMix32(sd, 101)), Math.min(1, s.density + 0.15), room), N);
    lanes[l] = duoHitSlots(id, main, alt, N, R, s.prob).map((sl) => (id === 'shaker' ? sl : sl.map((x, i) => (x && kickA.has(i) ? null : x)))).map(duoHitsOf);
  }
  for (const id of ['rclock', 'rfree', 'tclock']) lanes[DUO_L[id]] = Array.from({ length: 8 }, () => []);
  return { steps: N, root: s.root, scale: s.scale, style: base.style, eng: 2, idea: base.idea, base, lanes, ranges, roles, figs, shift };
}
// v4.3 · octavas que se mueve un carril de synth: las que pide el sonido elegido (si se sabe cuánto suma) y las puestas a mano
export const duoOct = (s, l, fig) => (s.snd?.[l] != null && FIGS[fig] ? muOctave(fig, s.root, s.snd[l]) : 0) + (s.octs?.[l] || 0);
// Dónde suena la tónica de un carril, en nota MIDI
export const duoTonic = (s, l, fig) => muTonic(fig, s.root, s.snd?.[l] || 0) + 12 * duoOct(s, l, fig);
// Todo el carril a la vez, para que la frase no se parta si una nota no cabe
function duoShiftLane(sl, k) { if (!k) return sl; const all = muShift(sl.flat(), k); let i = 0; return sl.map((x) => x.map(() => all[i++])); }
let duoMemo = { key: '', fam: null };
export function duoFamily(state) {
  if (duoState(state).eng === 1) return duoFamily1(state);
  const { tempo, swing, move, strategy, reshuffle, sections, proj, rch, tch, fix, ...own } = duoState(state), key = JSON.stringify(own); // lo demás no cambia las notas
  if (duoMemo.key !== key) duoMemo = { key, fam: duoFamily2(state) };
  return duoMemo.fam;
}
// Ideas para un carril (o para la canción entera: 'song'; o la batería: 'drums'): varias de verdad distintas entre sí.
// Cada una trae `set`: lo que cambia en el estado al elegirla.
export function duoIdeas(state, what, { n = 8, page = 0, fig = null } = {}) {
  const s = duoState({ ...state, eng: 2 });
  if (what === 'song') return Array.from({ length: n }, (_, i) => { const K = KINDS[s.kind], seed = 1 + (muHash('cancion', s.kind, page, i) % 99998), set = { seed, cv: 2, pseed: null, lanes: {}, laneSeeds: {}, ...(s.fix.scale ? {} : { scale: K.scales[muHash(seed) % K.scales.length] }) }; return { set, fam: duoFamily2({ ...s, ...set }) }; });
  const t = what === 'drums' ? 'drums' : DUO_BASE[what]; if (t == null) return [];
  return laneIdeas(duoOpts(s), duoFamily(s).base, t, { n, page, fig }).map((x) => ({ fig: x.fig, pats: x.pats, set: { lanes: { ...s.lanes, ...Object.fromEntries((t === 'drums' ? [4, 5, 6, 7] : [t]).map((k) => [k, { fig: x.fig, seed: x.seed }])) } } }));
}
// Cambia un ajuste y lo que depende de él. Al elegir a mano una figura o la batería, lo elegido en «Ideas» deja de mandar.
export function duoSetting(state, k, v) {
  const s = duoState(state), K = KINDS[s.kind], drop = (ts) => Object.fromEntries(Object.entries(s.lanes).filter(([t]) => !ts.includes(+t)));
  if (k === 'kind' && KINDS[v]) { const N = KINDS[v]; return duoState({ ...s, eng: 2, cv: 2, kind: v, drums: 'auto', harm: 'auto', phrase: 'auto', figs: {}, lanes: {}, pseed: null, reshuffle: 0, ...(s.eng === 1 ? { sections: null, steps: 16, frozen: {}, laneSeeds: {} } : {}), ...(s.fix.tempo ? {} : { tempo: N.tempo }), ...(s.fix.scale ? {} : { scale: N.scales[0] }), ...(s.fix.swing ? {} : { swing: 50 }), ...(s.fix.strategy || s.sections ? {} : { strategy: N.strat[0] }) }); }
  if (k === 'tempo' || k === 'scale' || k === 'swing') return duoState({ ...s, [k]: v, fix: { ...s.fix, [k]: true } });
  if (k === 'strategy') return duoState({ ...s, strategy: v, reshuffle: 0, sections: null, fix: { ...s.fix, strategy: true } });
  if (k === 'drums') return duoState({ ...s, drums: v, lanes: drop([4, 5, 6, 7]) });
  if (k === 'harm' || k === 'phrase') { const x = { ...s, [k]: v }; if (x.harm !== 'auto' && +x.phrase && x.harm.split('-').length > +x.phrase) x[k === 'harm' ? 'phrase' : 'harm'] = 'auto'; return duoState(x); }
  if (k === 'bass' || k === 'lead') { const t = k === 'bass' ? 0 : 1; if (s.eng === 1) return duoState({ ...s, [k]: v }); const figs = { ...s.figs }; if (v === 'auto') delete figs[t]; else figs[t] = v; return duoState({ ...s, figs, lanes: drop([t]) }); }
  if (k === 'ext') return duoState({ ...s, ext: v, lanes: drop([2]) });
  return duoState({ ...s, [k]: v });
}
// Candado: guarda los patrones actuales del carril en el estado (así no cambian aunque cambie todo lo demás). En el motor 2,
// si cambian la tónica o la escala, el carril se va con la canción.
export function duoLock(state, fam, l) {
  const s = duoState(state), ev = fam.lanes[l].map((sl) => sl.map((e) => ({ ...e })));
  if (s.frozen[l]) delete s.frozen[l]; else s.frozen[l] = s.eng === 1 ? ev : { ev, root: s.root, scale: s.scale, fig: fam.figs?.[l] || '', ...(fam.shift?.[l] ? { k: fam.shift[l] } : {}), ...(DUO_LANES[l].kind === 'note' ? { rg: fam.ranges[l], ro: fam.roles[l] } : {}) };
  return s;
}
// Otro patrón solo para este carril (los candados mandan: un carril con candado no cambia)
export function duoReroll(state, l) {
  const s = duoState(state);
  if (s.frozen[l]) return s;
  if (s.eng === 2 && duoBaseOf(l) != null) { const t = duoBaseOf(l), was = s.lanes[t]; s.lanes = { ...s.lanes, [t]: { fig: was?.fig || duoFamily(s).base.figs[t], seed: muHash('otra', t, was?.seed ?? s.seed, s.pseed ?? '') % 1e9 } }; return s; }
  s.laneSeeds = { ...s.laneSeeds, [l]: duoLaneSeed(s, l) * 31 + 1009 + l };
  return s;
}
// Otra canción / otros patrones: semilla nueva para todos los carriles sin candado
export function duoNext(state, { keepStructure = false } = {}) {
  const s = duoState(state);
  if (s.eng === 2 && keepStructure) { s.pseed = (s.pseed ?? s.seed) + 1; s.lanes = Object.fromEntries(Object.entries(s.lanes).map(([t, x]) => [t, { fig: x.fig }])); s.laneSeeds = Object.fromEntries([7, 12, 13, 14, 15].map((l) => [l, s.pseed * 31 + l])); return s; }
  s.seed++; s.laneSeeds = {};
  if (!keepStructure) s.reshuffle = 0;
  if (s.eng === 2) { s.cv = 2; s.seed = ((s.seed - 1) % 99998) + 1; s.pseed = null; s.lanes = {}; const K = KINDS[s.kind]; if (!s.fix.scale && ![8, 9, 10].some((l) => s.frozen[l])) s.scale = K.scales[muHash(s.seed) % K.scales.length]; }
  return s;
}

// ---------- arreglo: las mismas estrategias que las canciones de cada herramienta ----------
// mix: una letra por pista de Circuit Rhythm (K C H O P B S F) → papel; '-' = en silencio
const duoSec = (id, bars, mix, energy) => ({ id, bars, mix, energy });
export const DUO_STRATEGIES = {
  dj: [duoSec('intro', 16, 'g-l-----', 0.3), duoSec('intro2', 8, 'g-glh---', 0.45), duoSec('bassin', 16, 'g-ggggh-', 0.6), duoSec('build', 8, 'ffbbbb-b', 0.7), duoSec('drop', 32, 'gggggggl', 1),
    duoSec('break', 16, '--l-lkkk', 0.35), duoSec('build', 8, 'ffbbbb-b', 0.75), duoSec('drop2', 16, 'aaaaaaal', 1), duoSec('outro', 8, 'g-gglh--', 0.4)],
  hypnotic: [duoSec('intro', 8, 'g-------', 0.25), duoSec('add', 8, 'g-g-----', 0.35), duoSec('add', 8, 'g-g-g---', 0.45), duoSec('add', 8, 'g-g-gg--', 0.6), duoSec('add', 16, 'g-gggg--', 0.7),
    duoSec('peak', 16, 'gggggghl', 0.85), duoSec('break', 8, '--l-hk--', 0.4), duoSec('peak', 16, 'gggggggl', 0.95), duoSec('sub', 8, 'g-gggg--', 0.65), duoSec('sub', 8, 'g-g-g---', 0.45), duoSec('outro', 8, 'g-------', 0.3)],
  peak: [duoSec('intro', 8, 'g-l-----', 0.35), duoSec('build', 8, 'ffbbbb-b', 0.65), duoSec('drop', 32, 'gggggggl', 1), duoSec('break', 16, '----lkkk', 0.35), duoSec('build', 4, 'ffbbbb-b', 0.85),
    duoSec('drop2', 32, 'aaaaaaal', 1), duoSec('outro', 16, 'g-ggl---', 0.4)],
  melodic: [duoSec('intro', 16, 'g-l--h--', 0.3), duoSec('groove', 16, 'g-ggghh-', 0.6), duoSec('break', 32, '----lkkk', 0.4), duoSec('build', 16, 'ffbbbbh-', 0.7),
    duoSec('drop', 32, 'gggggggl', 1), duoSec('outro', 16, 'g-gglh--', 0.45)],
  live: [duoSec('base', 8, 'g-l-----', 0.3), duoSec('groove', 8, 'g-ggg---', 0.5), duoSec('bassin', 8, 'g-ggggh-', 0.65), duoSec('full', 8, 'gggggggl', 0.9),
    duoSec('fullb', 8, 'aaaaaaal', 0.95), duoSec('break', 8, '----lkkk', 0.35), duoSec('build', 8, 'ffbbbb-b', 0.75), duoSec('drop', 8, 'gggggggl', 1)],
};
export const DUO_STRATEGY_IDS = Object.keys(DUO_STRATEGIES);
export function duoArrange(strategy, seed = 1, reshuffle = 0) {
  const st = DUO_STRATEGIES[strategy] || DUO_STRATEGIES.dj, R = duoRng(duoMix32(seed * 31 + reshuffle * 7919, 3));
  return st.map((x) => {
    let bars = x.bars;
    if (reshuffle && R() < 0.35 && bars >= 16) bars = R() < 0.5 ? bars / 2 : bars;
    if (reshuffle && R() < 0.25 && bars <= 8 && x.id !== 'build') bars *= 2;
    let mix = x.mix.split('');
    if (reshuffle) mix = mix.map((m, i) => (m === 'g' && i !== 0 && R() < 0.12 ? 'h' : m === 'h' && R() < 0.2 ? 'g' : m));
    return { ...x, bars, mix: mix.join('') };
  });
}
// De las 8 letras de Circuit Rhythm a los 16 carriles del dúo. La percusión extra de Circuit Tracks entra con la energía:
// shaker desde 0,45, grave desde 0,6, rim desde 0,75 y clave/cencerro desde 0,9.
export function duoMix(sec, state) {
  const s = duoState(state); if (s.eng === 2) return duoMix2(sec, s);
  const m = sec.mix, e = sec.energy, g = (x) => 'gha'.includes(x);
  const ext = !s.ext ? '-' : duoExtIsBass(s) ? m[5] : m[7];
  const P = s.perc;
  const low = P && e >= 0.6 && (g(m[4]) || m[4] === 'b') ? m[4] : '-';
  const rim = P && e >= 0.75 && g(m[1]) ? m[1] : '-';
  const shaker = P && (m[2] === 'b' ? 'b' : e >= 0.45 && (g(m[2]) || m[2] === 'l') ? m[2] : '-');
  const bell = P && e >= 0.9 && g(m[4]) ? m[4] : '-';
  // la pista FX de Circuit Rhythm en «ligero» no tiene golpes: calla (como en las canciones de Circuit Rhythm)
  return [m[0], m[1], m[2], m[3], m[4], '-', '-', m[7] === 'l' ? '-' : m[7], m[5], m[6], ext, '-', low, rim, shaker || '-', bell].join('');
}

// Motor 2: de las 8 letras de struct.js (bajo, melodía, pad, FX, bombo, caja, charles, percusión) a los 16 carriles
function duoMix2(sec, s) {
  const [S1, S2, M1, , K, C, H, P] = sec.mix, e = sec.energy, g = (x) => 'gha'.includes(x), up = ['build', 'tension'].includes(sec.id);
  const bassy = s.ext && FIGS[s.ext]?.group === 'bass', ext = !s.ext ? '-' : bassy ? S1 : M1 !== '-' ? M1 : e >= 0.85 ? 'g' : '-';
  const ohat = H === 'f' ? 'f' : g(H) && e >= 0.5 ? H : '-', fx = up ? (sec.id === 'build' ? 'b' : '-') : e >= 0.85 ? (H === 'a' ? 'a' : 'g') : [S1, S2, M1].includes('k') ? 'l' : '-';
  const x = s.perc, low = x && e >= 0.6 && (g(P) || P === 'b') ? P : '-', rim = x && e >= 0.75 && g(C) ? C : '-', shaker = x && (H === 'b' ? 'b' : e >= 0.45 && g(H) ? H : '-'), bell = x && e >= 0.9 && g(P) ? P : '-';
  return [K, C, H, ohat, P, '-', '-', fx, S1, S2, ext, '-', low, rim, shaker || '-', bell].join('');
}
export const duoSections = (s) => s.sections || muArrange(s.strategy, s.seed, { reshuffle: s.reshuffle, grow: s.cv === 2 });

// ---------- plan de escenas común ----------
// En las dos Circuits una escena dura lo que su cadena de patrones más larga y, en la cadena de escenas, suena una vez.
// Las dos pistas reloj (Rhythm 6, Tracks MIDI 2) encadenan L patrones vacíos de 1 compás: así cada escena dura
// exactamente L compases (1–8) en los dos equipos. Una sección larga son varias escenas iguales seguidas (como mucho
// 16 escenas); las escenas del medio de una sección tocan solo A y la última remata con A' y el fill.
export const DUO_RANGES = { light: [0, 0], groove: [1, 4], groove2: [1, 2], alt: [5, 5], fillbuild: [3, 4], build: [6, 6], break: [0, 0], off: [7, 7] };
const DUO_KEY = { '-': 'off', l: 'light', g: 'groove', h: 'groove2', a: 'alt', f: 'fillbuild', b: 'build', k: 'break' };
export const DUO_MAX_SCENES = 16, DUO_MAX_SCENE_BARS = 8;
export function duoPlan(state, sections = null) {
  const s = duoState(state), two = s.eng === 2, secs0 = sections || (two ? duoSections(s) : duoArrange(s.strategy, s.seed, s.reshuffle)), pb = s.steps / 16, rgs = two ? duoFamily(s).ranges : null;
  const secs = secs0.map((s0, i) => {
    const mix = duoMix(s0, s);
    const lanes = DUO_LANES.map((ln, l) => {
      if (ln.kind === 'timer') return { key: 'timer', from: 0, to: 0 };
      const key = ln.kind === 'free' ? 'off' : DUO_KEY[mix[l]] || 'off'; let [a, b] = (rgs && rgs[l][key]) || DUO_RANGES[key];
      // una cadena más larga que la sección no cabe en ella: la del medio o, si tampoco, sus primeros patrones
      if (two && (b - a + 1) * pb > s0.bars) { const m = key === 'groove' ? rgs[l].mid : null; [a, b] = m && (m[1] - m[0] + 1) * pb <= s0.bars ? m : [a, a + Math.max(1, Math.floor(s0.bars / pb)) - 1]; }
      return { key, from: a, to: b };
    });
    const realMax = Math.max(pb, ...lanes.filter((x) => x.key !== 'off' && x.key !== 'timer').map((x) => (x.to - x.from + 1) * pb));
    let L = realMax;
    for (let k = Math.min(DUO_MAX_SCENE_BARS, s0.bars); k >= realMax; k--) if (s0.bars % k === 0 && k % realMax === 0) { L = k; break; }
    return { ...s0, mix16: mix, index: i, L, copies: Math.max(1, Math.round(s0.bars / L)), want: s0.bars, lanes };
  });
  let total = secs.reduce((a, x) => a + x.copies, 0);
  while (total > DUO_MAX_SCENES) { const big = secs.filter((x) => x.copies > 1).sort((a, b) => b.copies - a.copies || b.index - a.index)[0]; if (!big) break; big.copies--; total--; }
  const kept = [], cut = [];
  for (const x of secs) (kept.reduce((a, y) => a + y.copies, 0) + x.copies <= DUO_MAX_SCENES ? kept : cut).push(x);
  let bar = 0; const scenes = [];
  for (const x of kept) {
    x.start = bar; x.bars = x.copies * x.L;
    const first = scenes.length + 1;
    for (let c = 0; c < x.copies; c++) {
      const last = c === x.copies - 1;
      const lanes = x.lanes.map((ln, l) => { if (ln.key === 'timer') return { key: 'timer', from: 0, to: x.L - 1 }; if (ln.key !== 'groove' || last) return { ...ln }; const m = rgs ? rgs[l].mid || [1, 2] : [1, 2]; return (m[1] - m[0] + 1) * pb <= x.L ? { key: 'groove', from: m[0], to: m[1], mid: true } : { ...ln }; });
      const key = JSON.stringify(lanes.map((ln) => [ln.from, ln.to]));
      const same = c > 0 ? scenes.slice(first - 1).find((y) => y.key === key && y.same == null)?.n ?? null : null;
      scenes.push({ n: scenes.length + 1, sec: x.index, id: x.id, copy: c, of: x.copies, start: bar + c * x.L, bars: x.L, lanes, key, same, end: x.copies > 1 && last && x.lanes.some((ln) => ln.key === 'groove') });
    }
    bar += x.bars;
  }
  const changed = kept.filter((x) => x.bars !== x.want).map((x) => ({ id: x.id, index: x.index, from: x.want, to: x.bars }));
  return { sections: kept, scenes, bars: bar, steps: s.steps, cut: cut.map((x) => x.id), changed, wanted: secs0.reduce((a, x) => a + x.bars, 0) };
}
// Las 8 pistas de un equipo, escena a escena: [{ from, to, key }] en el orden de sus pistas
export const duoDeviceScenes = (plan, dev) => plan.scenes.map((sc) => ({ ...sc, tracks: sc.lanes.filter((_, l) => DUO_LANES[l].dev === dev) }));
// Compases que dura cada escena en un equipo, a partir de lo que dura cada patrón (para comprobar que coinciden)
export function duoSceneBars(plan, dev, patBars) {
  return duoDeviceScenes(plan, dev).map((sc) => Math.max(...sc.tracks.map((tr, t) => { let x = 0; for (let k = tr.from; k <= tr.to; k++) x += patBars(t, k, tr.key); return x; })));
}

// ---------- eventos de la canción (para tocarla, para el .mid) ----------
// [{ s (semicorchea absoluta), l (carril), v, n?, d (pasos), p? }] entre los pasos from y to
export function duoEvents(fam, plan, { from = 0, to = Infinity, mutes = null } = {}) {
  const ev = [], N = fam.steps;
  for (const sc of plan.scenes) {
    const a = sc.start * 16, len = sc.bars * 16;
    if (a >= to || a + len <= from) continue;
    sc.lanes.forEach((ln, l) => {
      if (ln.key === 'off' || ln.key === 'timer' || (mutes && mutes.has(l))) return;
      const chain = []; for (let k = ln.from; k <= ln.to; k++) chain.push(fam.lanes[l][k] || []);
      const clen = chain.length * N;
      for (let o = 0; o < len; o += clen) chain.forEach((p, ci) => {
        for (const e of p) {
          const k = o + ci * N + e.t; if (k >= len) continue;
          const at = a + k; if (at < from || at >= to) continue;
          ev.push({ s: at, l, v: e.v, ...(e.n != null ? { n: e.n, d: Math.min(e.d, len - k) } : { d: 0.5 }), ...(e.p != null ? { p: e.p } : {}), ...(e.slide ? { slide: true } : {}) });
        }
      });
    });
  }
  return ev.sort((x, y) => x.s - y.s || x.l - y.l || (x.n ?? 0) - (y.n ?? 0));
}
// Movimiento: el filtro general de las dos Circuits sigue la forma de la canción (cierra y abre en los breaks, quita graves
// en las subidas). Canal 16: CC 74 en Circuit Tracks y CC 79 en Circuit Rhythm; 64 = sin filtro. [{ s, dev, msg }]
export const DUO_MASTER = { tracks: 74, rhythm: 79 };
export function duoMoves(plan, amt, from, to, devs = ['rhythm', 'tracks']) {
  if (!(amt > 0)) return [];
  return muCurve((k) => muSweep(plan.sections, k, amt), from, to).flatMap((x) => devs.map((dev) => ({ s: x.s, dev, msg: [0xbf, DUO_MASTER[dev], x.v] })));
}
export const duoMoveOff = (dev) => [0xbf, DUO_MASTER[dev], 64];
// Mensaje MIDI de un evento: a qué equipo, canal (0–15) y nota. tch = canales 1–16 de Synth 1, Synth 2, MIDI 1, MIDI 2, Drum 1–4
export function duoMidiOf(e, state, { drumRack = false } = {}) {
  const ln = DUO_LANES[e.l];
  if (drumRack && ln.kind === 'hit') return { dev: ln.dev, ch: 9, n: DUO_GM[ln.id] };
  if (ln.dev === 'rhythm') return { dev: 'rhythm', ch: state.rch[ln.t] - 1, n: 60 };
  if (ln.kind === 'hit') return { dev: 'tracks', ch: state.tch[4] - 1, n: DUO_TRACKS_DRUM_NOTES[ln.drum] };
  return { dev: 'tracks', ch: state.tch[ln.t] - 1, n: e.n };
}

// ---------- reproducción en los dos equipos a la vez (Web MIDI) ----------
// mode 'notes': la herramienta toca las notas de los dos equipos (no hace falta guardar nada en ellos).
// mode 'clock': Start, reloj (24 pulsos por negra) y Stop a los dos: cada equipo toca el proyecto que tenga cargado.
// Envío justo a tiempo: solo se programa lo que toca en los próximos `ahead` ms, así lo que cambias mientras suena
// entra en la vuelta siguiente y al parar no queda casi nada en camino.
export class DuoPlayer {
  constructor({ now = () => performance.now(), every = (f, ms) => setInterval(f, ms), cancel = (h) => clearInterval(h), ahead = 160, tick = 25 } = {}) {
    Object.assign(this, { now, every, cancel, ahead, tick, playing: false, h: null, sounding: new Map() });
  }
  // o: { outs: { rhythm, tracks } (MIDIOutput o null), mode, tempo, swing, from, to (pasos), loop, events: (a, b) => [{ s, dev, ch, n, v, d, p }], onEnd, lead }
  play(o) {
    this.stop();
    const stepMs = 60000 / o.tempo / 4, t0 = this.now() + (o.lead ?? 120);
    Object.assign(this, { o, stepMs, t0, cursor: o.from, base: t0, playing: true, pulse: 0, rnd: duoRng(duoMix32(Math.round(t0), 9)) });
    this.outs = Object.entries(o.outs).filter(([, x]) => x);
    if (o.mode === 'clock') for (const [, out] of this.outs) { out.send([0xfc], t0 - 40); out.send([0xf2, 0, 0], t0 - 20); out.send([0xfa], t0); }
    this.pump();
    this.h = this.every(() => this.pump(), this.tick);
    return { start: t0 };
  }
  timeOf(step) { const sw = step % 2 === 1 ? (Math.max(0, (this.o.swing ?? 50) - 50) / 50) * this.stepMs : 0; return this.base + (step - this.o.from) * this.stepMs + sw; }
  pos() { if (!this.playing) return null; const x = this.o.from + (this.now() - this.base) / this.stepMs; return Math.max(this.o.from, Math.min(this.o.to, x)); }
  pump() {
    if (!this.playing) return;
    const o = this.o, lim = this.now() + this.ahead;
    while (this.playing) {
      const stepAtLim = o.from + (lim - this.base) / this.stepMs, b = Math.min(o.to, Math.floor(stepAtLim) + 1);
      if (this.cursor >= b && this.cursor < o.to) break;
      if (this.cursor < b) {
        if (o.mode === 'clock') {
          for (let p = this.cursor * 6; p < b * 6; p++) { const at = this.base + (p / 6 - o.from) * this.stepMs; for (const [, out] of this.outs) out.send([0xf8], at); }
        } else {
          for (const e of o.events(this.cursor, b)) {
            if (e.msg) { o.outs[e.dev]?.send(e.msg, this.timeOf(e.s)); continue; } // un control (filtro, macro)
            if (e.p != null && e.p < 7 && this.rnd() >= (e.p + 1) / 8) continue;
            const out = o.outs[e.dev]; if (!out) continue;
            const on = this.timeOf(e.s), off = Math.max(on + 8, on + e.d * this.stepMs - 3), k = `${e.dev}:${e.ch}:${e.n}`;
            if (e.pre) for (const m of e.pre) out.send(m, on - 2); // p. ej. CC 8: el sample de ese golpe (sample flip)
            out.send([0x90 | e.ch, e.n & 127, duoV(e.v)], on); out.send([0x80 | e.ch, e.n & 127, 0], off);
            this.sounding.set(k, { dev: e.dev, ch: e.ch, n: e.n, until: off });
          }
        }
        this.cursor = b;
      }
      if (this.cursor >= o.to) {
        if (o.loop && o.mode !== 'clock') { this.base += (o.to - o.from) * this.stepMs; this.cursor = o.from; continue; }
        const end = this.base + (o.to - o.from) * this.stepMs;
        if (o.mode === 'clock') for (const [, out] of this.outs) out.send([0xfc], end);
        this.playing = false; this.cancel(this.h); this.h = null;
        const wait = Math.max(0, end - this.now());
        if (o.onEnd) (typeof setTimeout === 'function' ? setTimeout(() => o.onEnd(), wait) : o.onEnd());
      }
      break;
    }
    const t = this.now();
    for (const [k, x] of this.sounding) if (x.until < t) this.sounding.delete(k);
  }
  stop() {
    if (this.h) { this.cancel(this.h); this.h = null; }
    const was = this.playing; this.playing = false;
    if (!this.o || !this.outs) return;
    const t = this.now(), later = t + this.ahead + 20;
    if (this.o.mode === 'clock') { if (was) for (const [, out] of this.outs) out.send([0xfc], t); return; }
    if (!was && !this.sounding.size) return;
    for (const x of this.sounding.values()) { const out = this.o.outs[x.dev]; if (out) { out.send([0x80 | x.ch, x.n & 127, 0], t); out.send([0x80 | x.ch, x.n & 127, 0], later); } }
    this.sounding.clear();
    for (const [dev, out] of this.outs) for (const ch of this.o.channels?.[dev] || []) { out.send([0xb0 | ch, 123, 0], t); out.send([0xb0 | ch, 123, 0], later); }
  }
}

// ---------- .mid de las dos partes (SMF tipo 1, una pista por carril, para Ableton) ----------
const duoVlq = (n) => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; };
const duoStr = (x) => [...new TextEncoder().encode(x)];
const duoU32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
// names: nombre de cada carril (16); drumRack: golpes en el canal 10 con notas de batería GM
export function duoToMidi(fam, plan, state, { names, sectionNames = {}, title = 'Duo', drumRack = false, ppq = 96 } = {}) {
  const s = duoState(state), q = ppq / 4, us = Math.round(60000000 / s.tempo), chunks = [];
  const meta = [...duoVlq(0), 0xff, 0x03, ...duoVlq(duoStr(title).length), ...duoStr(title), ...duoVlq(0), 0xff, 0x51, 0x03, (us >> 16) & 255, (us >> 8) & 255, us & 255, ...duoVlq(0), 0xff, 0x58, 0x04, 4, 2, 24, 8];
  let last = 0;
  for (const x of plan.sections) { const at = x.start * 16 * q, txt = duoStr(sectionNames[x.id] || x.id); meta.push(...duoVlq(at - last), 0xff, 0x06, ...duoVlq(txt.length), ...txt); last = at; }
  meta.push(...duoVlq(plan.bars * 16 * q - last), 0xff, 0x2f, 0); chunks.push(meta);
  // con swing, el primer paso de cada pareja se alarga y el segundo se acorta: el final de cada nota se mueve con su principio
  const sw = Math.max(0, s.swing - 50) / 50, all = duoEvents(fam, plan), tick = (st) => { const u = st % 2; return Math.round((st - u + (u <= 1 ? u * (1 + sw) : 1 + sw + (u - 1) * (1 - sw))) * q); };
  DUO_LANES.forEach((ln, l) => {
    const ev = all.filter((e) => e.l === l); if (!ev.length) return;
    const out = [];
    ev.forEach((e, i) => {
      const m = duoMidiOf(e, s, { drumRack }), on = tick(e.s);
      let off = Math.max(on + 1, tick(e.s + Math.min(e.d, 16)));
      const nx = ev.slice(i + 1).find((x) => (x.n ?? -1) === (e.n ?? -1)); if (nx) off = Math.min(off, tick(nx.s));
      out.push([on, 1, [0x90 | m.ch, m.n, duoV(e.v)]], [Math.max(on + 1, off), 0, [0x80 | m.ch, m.n, 0]]);
    });
    out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const nm = duoStr((names && names[l]) || ln.id), trk = [...duoVlq(0), 0xff, 0x03, ...duoVlq(nm.length), ...nm];
    let lt = 0; for (const [at, , b] of out) { trk.push(...duoVlq(at - lt), ...b); lt = at; }
    trk.push(...duoVlq(Math.max(0, plan.bars * 16 * q - lt)), 0xff, 0x2f, 0); chunks.push(trk);
  });
  if (s.eng === 2 && s.move > 0) for (const [dev, nm] of [['rhythm', 'Circuit Rhythm · filter'], ['tracks', 'Circuit Tracks · filter']]) { // canal 16: el filtro general
    const t = duoStr(nm), trk = [...duoVlq(0), 0xff, 0x03, ...duoVlq(t.length), ...t]; let lt = 0;
    for (const x of duoMoves(plan, s.move, 0, plan.bars * 16, [dev])) { const at = Math.round(x.s * q); trk.push(...duoVlq(at - lt), ...x.msg); lt = at; }
    trk.push(...duoVlq(Math.max(0, plan.bars * 16 * q - lt)), 0xff, 0x2f, 0); chunks.push(trk);
  }
  const bytes = [0x4d, 0x54, 0x68, 0x64, ...duoU32(6), 0, 1, 0, chunks.length, (ppq >> 8) & 255, ppq & 255];
  for (const c of chunks) bytes.push(0x4d, 0x54, 0x72, 0x6b, ...duoU32(c.length), ...c);
  return new Uint8Array(bytes);
}

// ---------- la canción troceada por patrones, bucles y loops guardados (v2) ----------
// Papel de cada uno de los 8 patrones de un carril, para verlo en la línea de tiempo:
// L ligero (intro o break) · A · A · A′ (remate sutil) · F fill · B · ↗ build · silencio
export const DUO_SLOT_TAG = ['L', 'A', 'A', 'A′', 'F', 'B', '↗', ''];
// Cada vez que suena un patrón: { l (carril), slot (0–7), s (paso de la canción), len (pasos), scene }. Sin los vacíos.
export function duoBlocks(fam, plan) {
  const out = [], N = fam.steps;
  for (const sc of plan.scenes) sc.lanes.forEach((ln, l) => {
    if (ln.key === 'off' || ln.key === 'timer') return;
    const a = sc.start * 16, len = sc.bars * 16, n = ln.to - ln.from + 1;
    for (let o = 0, ci = 0; o < len; o += N, ci++) {
      const slot = ln.from + (ci % n);
      if ((fam.lanes[l][slot] || []).length) out.push({ l, slot, ...(fam.roles?.[l] ? { k: fam.roles[l][slot] } : {}), s: a + o, len: Math.min(N, len - o), scene: sc.n });
    }
  });
  return out;
}
// Un clip es lo que suena en bucle: un trozo de la canción { kind: 'song', from, to } (pasos) o un loop guardado
// { kind: 'loop', loop }. duoClipLen: cuántos pasos dura una vuelta.
export const duoClipLen = (c) => (!c ? 0 : c.kind === 'song' ? c.to - c.from : c.loop?.len || 0);
function duoClipRel(c, fam, plan, a, b, mutes, songEv) {
  if (c.kind === 'song') return (songEv ? songEv(c.from + a, c.from + b, mutes) : duoEvents(fam, plan, { from: c.from + a, to: c.from + b, mutes })).map((e) => ({ ...e, s: e.s - c.from }));
  return (c.loop.ev || []).filter((e) => e.s >= a && e.s < b && !(mutes && mutes.has(e.l))).map((e) => ({ ...e }));
}
// segs: [{ clip, at, once? }] en orden: cada uno suena desde `at` (paso absoluto de la escucha) hasta el siguiente,
// repitiendo su vuelta (once: una sola vez). Las notas no pasan del final de su vuelta (así no cortan la siguiente).
// songEv(from, to, mutes) (v2.18 / 3.23): los eventos de otra canción (la de una sola Circuit) en lugar de la de las dos.
export function duoSegEvents(segs, fam, plan, a, b, mutes = null, songEv = null) {
  const ev = [];
  segs.forEach((sg, i) => {
    const len = duoClipLen(sg.clip); if (!(len > 0)) return;
    const end = Math.min(i + 1 < segs.length ? segs[i + 1].at : Infinity, sg.once ? sg.at + len : Infinity);
    const lo = Math.max(a, sg.at), hi = Math.min(b, end); if (lo >= hi) return;
    for (let k = Math.floor((lo - sg.at) / len); sg.at + k * len < hi; k++) {
      const base = sg.at + k * len, ra = Math.max(0, lo - base), rb = Math.min(len, hi - base, end - base);
      for (const e of duoClipRel(sg.clip, fam, plan, ra, rb, mutes, songEv)) ev.push({ ...e, s: e.s + base, ...(e.n != null ? { d: Math.min(e.d, len - e.s, end - base - e.s) } : {}) });
    }
  });
  return ev.sort((x, y) => x.s - y.s || x.l - y.l || (x.n ?? 0) - (y.n ?? 0));
}
// Dónde entra lo siguiente si se pide en el paso `cursor` (el primero que aún no se ha mandado): al acabar la vuelta
// del clip que suena ('loop') o en el compás siguiente ('bar'), contando desde que empezó.
export function duoNextBoundary(seg, cursor, quant = 'loop') {
  const len = quant === 'bar' ? 16 : Math.max(1, duoClipLen(seg.clip));
  return seg.at + Math.max(0, Math.ceil((cursor - seg.at) / len)) * len;
}
// Pone `clip` a sonar en el siguiente punto de cambio (sustituye a lo que estuviera en cola). Devuelve los segmentos.
export function duoQueue(segs, clip, cursor, quant = 'loop') {
  const keep = segs.filter((x) => x.at < cursor);
  const cur = keep[keep.length - 1];
  if (!cur) return [{ clip, at: cursor }];
  const at = duoNextBoundary(cur, cursor, quant);
  return [...keep.map((x, i) => (i === keep.length - 1 ? { ...x, once: false } : x)), { clip, at }];
}
// En qué segmento y en qué paso de su vuelta está el paso absoluto p (para la línea de reproducción)
export function duoSegAt(segs, p) {
  let i = -1; for (let k = 0; k < segs.length; k++) if (segs[k].at <= p) i = k;
  if (i < 0) return null;
  const sg = segs[i], len = duoClipLen(sg.clip);
  return { i, seg: sg, rel: len ? (p - sg.at) % len : 0, round: len ? Math.floor((p - sg.at) / len) : 0 };
}
// Foto de un trozo de la canción para guardarlo como loop: sus eventos (sin los carriles silenciados), desde el paso 0.
export function duoSnapshot(fam, plan, from, to, mutes = null) {
  const ev = duoEvents(fam, plan, { from, to, mutes }).map((e) => ({ ...e, s: e.s - from, ...(e.n != null ? { d: Math.min(e.d, to - e.s) } : {}) }));
  return { len: to - from, ev };
}
// Loops guardados: comunes a las dos herramientas (mismo almacén que la canción)
export const DUO_LOOPS_KEY = 'circuit-tools:duo-loops', DUO_MAX_LOOPS = 24;
export function duoLoopsClean(x) {
  const arr = Array.isArray(x) ? x : [];
  return arr.filter((o) => o && typeof o === 'object' && o.id && Number.isFinite(+o.len) && +o.len > 0 && Array.isArray(o.ev)).slice(0, DUO_MAX_LOOPS).map((o) => ({
    id: String(o.id), name: String(o.name || 'Loop').slice(0, 60), len: Math.min(16 * 64, Math.round(+o.len)), at: +o.at || 0, tempo: Math.max(40, Math.min(240, +o.tempo || 130)),
    ev: o.ev.filter((e) => e && Number.isFinite(+e.s) && DUO_LANES[e.l] && +e.s >= 0 && +e.s < +o.len).map((e) => ({ s: +e.s, l: +e.l, v: duoV(+e.v || 100), ...(e.n != null ? { n: Math.max(0, Math.min(127, Math.round(+e.n))), d: Math.max(0.1, +e.d || 0.5) } : { d: 0.5 }), ...(e.p != null ? { p: Math.max(0, Math.min(7, Math.round(+e.p))) } : {}), ...(e.sl != null ? { sl: Math.max(0, Math.min(127, Math.round(+e.sl))) } : {}), ...(e.slide ? { slide: true } : {}) })),
  }));
}
// ---------- v2.18 / 3.23 · con la otra Circuit: el patrón que tienes en una herramienta, tocado desde la otra ----------
// Cada herramienta deja en el almacén común su patrón de Patrones ya pasado a MIDI para su Circuit (canal, nota,
// velocidad, duración en pasos) y los mensajes previos (CC del sample de cada pista). La otra lo toca en bucle, a su
// tempo y en sincronía, mientras escuchas un patrón o una canción.
export const LINK_KEY = (dev) => 'circuit-tools:pattern:' + (dev === 'rhythm' ? 'rhythm' : 'tracks');
export const LINK_MODES = ['off', 'clock', 'pattern'];
export function linkClean(x) {
  if (!x || typeof x !== 'object' || !Array.isArray(x.ev)) return null;
  const steps = Math.max(1, Math.min(256, Math.round(+x.steps) || 16));
  const ch = (c) => Math.max(0, Math.min(15, Math.round(+c) || 0)), b7 = (v) => Math.max(0, Math.min(127, Math.round(+v) || 0));
  return {
    from: x.from === 'rhythm' ? 'rhythm' : 'tracks', at: +x.at || 0, name: String(x.name || '').slice(0, 60), steps,
    tempo: Math.max(40, Math.min(240, +x.tempo || 120)), swing: Math.max(50, Math.min(75, +x.swing || 50)),
    ev: x.ev.filter((e) => e && Number.isFinite(+e.s) && +e.s >= 0 && +e.s < steps).map((e) => ({ s: +e.s, ch: ch(e.ch), n: b7(e.n), v: duoV(+e.v || 100), d: Math.max(0.1, Math.min(steps, +e.d || 0.5)) })),
    pre: (Array.isArray(x.pre) ? x.pre : []).filter((m) => Array.isArray(m) && m.length === 3 && (m[0] & 0xf0) === 0xb0).map((m) => [0xb0 | (m[0] & 15), b7(m[1]), b7(m[2])]),
  };
}
// Lo que suena del patrón compartido entre los pasos a y b (absolutos, desde que empezó), para el reproductor
export function linkTile(data, a, b, dev) {
  if (!data || !data.ev.length) return [];
  const by = data._by || (data._by = data.ev.reduce((m, e) => { (m[e.s] || (m[e.s] = [])).push(e); return m; }, {}));
  const out = [];
  for (let k = Math.max(0, a); k < b; k++) for (const e of by[k % data.steps] || []) out.push({ s: k, dev, ch: e.ch, n: e.n, v: e.v, d: Math.min(e.d, data.steps) });
  return out;
}

// Puerto de salida de cada Circuit: el que lleva su nombre, nunca el de la otra, y mejor el principal que el segundo
// puerto que algunos sistemas añaden (MIDIOUT2 (…), … 2, DIN, Thru).
export function duoPickPort(ports, dev) {
  const re = dev === 'rhythm' ? /circuit\s*rhythm/i : /circuit\s*tracks/i;
  const second = /midi(out|in)\s*[2-9]|\bport\s*[2-9]\b|\(\s*[2-9]\s*\)|\s[2-9]\s*$|\bdin\b|\bthru\b/i;
  const c = (ports || []).filter((p) => p && re.test(p.name || '') && p.state !== 'disconnected');
  c.sort((a, b) => (second.test(a.name) ? 1 : 0) - (second.test(b.name) ? 1 : 0) || a.name.length - b.name.length);
  return c[0] || null;
}

// ---------- pasar la canción de una herramienta a otra ----------
// Abiertas en el mismo navegador las dos herramientas comparten este almacén: lo que cambias en una aparece en la otra.
// El código (texto) sirve para llevarla a otro navegador u ordenador.
// Lo que guardó una versión anterior (sin `eng`) se toca con su motor
const DUO_OLD = { steps: 32, strategy: 'dj', tempo: 130 };
export const duoStored = (x) => (x && typeof x === 'object' ? (x.eng == null && Object.keys(x).length ? { ...DUO_OLD, ...x, eng: 1 } : x.eng === 2 && x.cv == null ? { ...x, cv: 1 } : x) : x);
export const DUO_STORE_KEY = 'circuit-tools:duo';
const DUO_SHARED = ['strategy', 'reshuffle', 'seed', 'style', 'tempo', 'root', 'scale', 'steps', 'density', 'swing', 'bass', 'lead', 'ext', 'perc', 'prob', 'laneSeeds', 'frozen', 'proj', 'eng', 'kind', 'drums', 'harm', 'phrase', 'figs', 'lanes', 'pseed', 'sections', 'move', 'fix', 'cv', 'octs', 'snd'];
export function duoShared(state) { const s = duoState(state); return Object.fromEntries(DUO_SHARED.map((k) => [k, s[k]])); }
const duoB64 = (str) => { const b = new TextEncoder().encode(str); let bin = ''; for (const x of b) bin += String.fromCharCode(x); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const duoUnB64 = (txt) => { const bin = atob(txt.replace(/-/g, '+').replace(/_/g, '/')); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); };
export function duoEncode(state) {
  const s = duoShared(state), d = duoShared(s.eng === 1 ? { ...DUO_OLD, eng: 1 } : {}), o = {};
  for (const k of DUO_SHARED) if (JSON.stringify(s[k]) !== JSON.stringify(d[k])) o[k] = s[k];
  if (s.eng === 2) o.cv = s.cv; // sin él, es un código de antes
  return (s.eng === 1 ? 'DUO1.' : 'DUO2.') + duoB64(JSON.stringify(o));
}
export function duoDecode(code) {
  const m = String(code || '').trim().match(/DUO([12])\.([A-Za-z0-9_-]+)/);
  if (!m) throw new Error('código de dúo no válido');
  let o; try { o = JSON.parse(duoUnB64(m[2])); } catch { throw new Error('código de dúo no válido'); }
  return duoState(m[1] === '1' ? { ...DUO_OLD, ...o, eng: 1 } : { cv: 1, ...o });
}
