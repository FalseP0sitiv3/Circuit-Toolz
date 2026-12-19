// Canciones completas para Circuit Tracks.
// La música la escribe core/compose.js (una idea común para todas las pistas, 8 patrones por pista); aquí está la forma:
// qué toca cada pista en cada sección (estructuras), cómo se reparte en escenas de Circuit Tracks y cómo sale: escucha,
// grabación guiada por patrones, .mid de la canción (una pista por pista de Circuit Tracks) y hoja de ruta.
// v4.0: 12 estructuras (antes 5), editables sección a sección; cada pista dice qué cadena toca en cada papel (fam.ranges),
// así una frase de 4 compases suena entera y la batería sigue repitiendo su groove (A A A′ fill, v3.4).
import { SCALES, DRUM_NOTES, GM_DRUM_NOTES, NOTE_NAMES_ES } from './theory.js';
import { MU_STRUCTS, MU_STRUCT_IDS, MU_SEC_IDS, muMixEnergy, muArrange } from './struct.js';
import { composeSong, muHash, DRUM_RANGES } from './compose.js';
import { MIX_KEY, partKey } from './parts.js';

// Orden de Circuit Tracks (Patterns View y Mixer): Synth 1, Synth 2, MIDI 1, MIDI 2, Drum 1–4
export const SONG_TRACKS = [
  { id: 'synth1', label: 'Synth 1', role: 'Bajo', kind: 'synth', dest: 'synth1' },
  { id: 'synth2', label: 'Synth 2', role: 'Lead / stabs', kind: 'synth', dest: 'synth2' },
  { id: 'midi1', label: 'MIDI 1', role: 'Pad / acordes', kind: 'synth', dest: 'midi1' },
  { id: 'midi2', label: 'MIDI 2', role: 'Drone / FX', kind: 'synth', dest: 'midi2' },
  { id: 'drum1', label: 'Drum 1', role: 'Bombo', kind: 'drum', lane: 0 },
  { id: 'drum2', label: 'Drum 2', role: 'Caja / palmas', kind: 'drum', lane: 1 },
  { id: 'drum3', label: 'Drum 3', role: 'Charles', kind: 'drum', lane: 2 },
  { id: 'drum4', label: 'Drum 4', role: 'Percusión', kind: 'drum', lane: 3 },
];
export const SLOT_ROLES = ['Intro / break', 'Groove A', 'Groove A', 'Groove A (remate)', 'Fill / final de frase', 'Groove B', 'Build · B (synths)', 'Silencio'];
const sgVel = (v) => Math.max(1, Math.min(127, Math.round(v)));
export const songFamily = (opts = {}) => composeSong(opts);

// ---------- papeles ----------
// Una letra por pista en el orden S1 S2 M1 M2 D1 D2 D3 D4:
// - silencio · l ligero (en Drum 2, redoble de tensión) · g groove A · h groove A sin remate · a groove B · f remate y fill ·
// b build · k notas largas del break
export const SONG_RANGES = DRUM_RANGES; // cadenas de una pista de batería (y de las canciones guardadas antes de la 4.0)
export const MIX_LETTERS = ['-', 'l', 'g', 'a', 'f', 'b', 'k'];
export const songRangeOf = (sec, t) => MIX_KEY[sec.mix[t]] || 'off'; // y, con otra figura en esa sección, partKey (core/parts.js)

// ---------- estructuras ----------
// Viven en struct.js, común a las dos herramientas; aquí, con los nombres de siempre.
export const STRATEGIES = MU_STRUCTS, STRATEGY_IDS = MU_STRUCT_IDS, SEC_IDS = MU_SEC_IDS, mixEnergy = muMixEnergy, arrange = muArrange;

// ---------- Plan de escenas: lo que Circuit Tracks tocará de verdad ----------
// En Circuit Tracks una escena dura lo que su cadena de patrones más larga y, dentro de una cadena de escenas, cada
// escena suena UNA vez (las pistas con cadenas más cortas dan vueltas dentro de ella). Las cadenas son de patrones
// consecutivos. Por eso:
//  · una sección larga se toca con varias escenas iguales seguidas (copias), como mucho 16 escenas en total;
//  · la duración de cada escena la fija una pista libre (MIDI 2 o MIDI 1 sin sinte) encadenando patrones vacíos de
//    16 pasos (los del proyecto vacío): la «pista reloj». Así una escena puede durar 1–8 compases aunque la batería
//    tenga una cadena más corta.
// Sin pista libre, la escena dura lo que la cadena más larga.
// ranges: las cadenas de cada pista (fam.ranges). Las escenas del medio de una sección tocan la cadena `mid`: la batería,
// solo A; los synths, su frase entera. stepsT (v4.2): pasos por patrón de cada pista, si alguna no lleva los de la canción.
export const MAX_SCENES = 16;
const SG_RISE = new Set(['build', 'tension', 'pre']);
export function scenePlan(sections, { steps = 16, off = new Set(), maxScenes = MAX_SCENES, ranges = null, stepsT = null, cut: gapKind = null } = {}) {
  const pbT = (t) => (stepsT?.[t] || steps) / 16, pbMin = Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map(pbT)), timer = off.has(3) ? 3 : off.has(2) ? 2 : null, rg = (t) => ranges?.[t] || DRUM_RANGES;
  const secs = sections.map((s0, i) => {
    const mk = (t, key, [a, b], extra = {}) => ({ key, from: a, to: b, bars: (b - a + 1) * pbT(t), ...extra }), tracks = [];
    for (let t = 0; t < 8; t++) {
      const own = partKey(s0, t), key = off.has(t) ? 'off' : own && rg(t)[own] ? own : songRangeOf(s0, t), pb = pbT(t); let r = rg(t)[key] || DRUM_RANGES[key];
      // una cadena más larga que la sección no cabe en ella: la del medio o, si tampoco, sus primeros patrones
      if ((r[1] - r[0] + 1) * pb > s0.bars) { const m = key === 'groove' ? rg(t).mid : null; r = m && (m[1] - m[0] + 1) * pb <= s0.bars ? m : [r[0], r[0] + Math.max(1, Math.floor(s0.bars / pb)) - 1]; }
      tracks.push(mk(t, key, r));
    }
    const realMax = Math.max(pbMin, ...tracks.filter((x) => x.key !== 'off').map((x) => x.bars));
    let L = realMax;
    if (timer != null) { // la escena más larga posible (≤ 8 compases) que divida la sección y no corte ninguna cadena
      for (let k = Math.min(8, s0.bars); k >= realMax; k--) if (s0.bars % k === 0 && k % realMax === 0) { L = k; break; }
    }
    const copies = Math.max(1, Math.round(s0.bars / L));
    if (timer != null) tracks[timer] = { key: 'timer', from: 0, to: L - 1, bars: L };
    // escenas del medio: el groove sin remate; vale si la escena sigue durando lo mismo (pista reloj u otra cadena)
    const mid = tracks.map((x, t) => { const m = x.key === 'groove' ? rg(t).mid || [1, 2] : null; return m && (m[0] !== x.from || m[1] !== x.to) ? mk(t, 'groove', m, { mid: true }) : x; });
    const midMax = Math.max(pbMin, ...mid.filter((x) => x.key !== 'off' && x.key !== 'timer').map((x) => x.bars));
    const midOK = mid.some((x) => x.mid) && (timer != null ? midMax <= L : midMax === L);
    return { ...s0, index: i, L, copies, want: s0.bars, tracks, mid: midOK ? mid : null };
  });
  // cabe en 16 escenas: se quitan copias a las secciones más largas, de una en una
  let total = secs.reduce((a, x) => a + x.copies, 0);
  while (total > maxScenes) { const big = secs.filter((x) => x.copies > 1).sort((a, b) => b.copies - a.copies || b.index - a.index)[0]; if (!big) break; big.copies--; total--; }
  const kept = [], cut = [];
  for (const x of secs) (kept.reduce((a, y) => a + y.copies, 0) + x.copies <= maxScenes ? kept : cut).push(x);
  // v4.3 · el corte: si quedan escenas libres, el último compás de una subida es una escena aparte, casi vacía. Primero, en la
  // que prepara el momento más alto. cut: 'silence' nada · 'fill' el remate de Drum 2 y 4 · 'hook' Synth 2 solo · 'bass' el bajo solo
  if (gapKind && timer != null) {
    let room = maxScenes - kept.reduce((a, x) => a + x.copies, 0);
    const c = kept.map((x, i) => [x, kept[i + 1]]).filter(([x, n]) => SG_RISE.has(x.id) && n && !SG_RISE.has(n.id) && n.energy >= 0.7 && x.L >= 3).sort((a, b) => b[1].energy - a[1].energy || b[0].index - a[0].index);
    for (const [x, n] of c) {
      if (room < 1) break; const one = (t, k) => (pbT(t) === 1 && k != null ? { key: 'gap', from: k, to: k, bars: 1 } : null);
      const gap = Array.from({ length: 8 }, (_, t) => {
        if (t === timer) return { key: 'timer', from: 0, to: 0, bars: 1 }; if (off.has(t)) return { ...x.tracks[t] };
        const g = rg(t), next = n.tracks[t].key !== 'off' ? n.tracks[t].from : null, r = gapKind === 'fill' ? (t === 5 || t === 7) && one(t, g.groove?.[1]) : gapKind === 'hook' ? t === 1 && one(t, next) : gapKind === 'bass' ? t === 0 && one(t, next) : null;
        return r || (g.full ? null : { key: 'off', from: 7, to: 7, bars: pbT(t) }); // una pista con sus 8 patrones ocupados no puede callar
      });
      if (gap.every(Boolean)) { x.gap = gap; room--; }
    }
  }
  let bar = 0; const scenes = [];
  for (const x of kept) {
    x.start = bar; x.bars = x.copies * x.L;
    const first = scenes.length + 1;
    for (let c = 0; c < x.copies; c++) {
      if (x.gap && c === x.copies - 1) { // la subida, un compás más corta, y el corte
        const at = bar + c * x.L, B = x.L - 1, body = x.tracks.map((y, t) => (t === timer ? { key: 'timer', from: 0, to: B - 1, bars: B } : y));
        scenes.push({ n: scenes.length + 1, sec: x.index, id: x.id, copy: c, of: x.copies, start: at, bars: B, tracks: body, same: null, end: false });
        scenes.push({ n: scenes.length + 1, sec: x.index, id: x.id, copy: c, of: x.copies, start: at + B, bars: 1, tracks: x.gap, same: null, end: false, gap: true }); continue;
      }
      const tracks = x.mid && c < x.copies - 1 ? x.mid : x.tracks;
      const same = c > 0 && tracks === (x.mid && x.copies > 1 ? x.mid : x.tracks) ? first : null;
      scenes.push({ n: scenes.length + 1, sec: x.index, id: x.id, copy: c, of: x.copies, start: bar + c * x.L, bars: x.L, tracks, same, end: !!x.mid && c === x.copies - 1 });
    }
    bar += x.bars;
  }
  const changed = kept.filter((x) => x.bars !== x.want).map((x) => ({ id: x.id, from: x.want, to: x.bars }));
  return { sections: kept, scenes, bars: bar, steps, stepsT, timer, cut: cut.map((x) => x.id), changed, wanted: sections.reduce((a, x) => a + x.bars, 0) };
}
// Compatibilidad: la línea de tiempo ES el plan de escenas
export function songTimeline(sections, { off = new Set(), steps = 16, ranges = null, stepsT = null, cut = null } = {}) { return scenePlan(sections, { off, steps, ranges, stepsT, cut }); }

// Notas de toda la canción tal como las tocará Circuit Tracks: escena a escena, cada pista da vueltas a su cadena desde el
// principio de la escena. [{ t, n, d, v, track }]
export function songNotes(fam, tl, { onlyTrack = null, fromBar = 0 } = {}) {
  const ev = [];
  for (const sc of tl.scenes) {
    if (sc.start + sc.bars <= fromBar) continue;
    const total = sc.bars * 16;
    sc.tracks.forEach((tr, t) => {
      if ((onlyTrack != null && t !== onlyTrack) || tr.key === 'off' || tr.key === 'timer') return;
      const N = fam.stepsT?.[t] || fam.steps, chain = []; for (let k = tr.from; k <= tr.to; k++) chain.push(fam.tracks[t][k]);
      const len = chain.length * N;
      for (let o = 0; o < total; o += len) chain.forEach((p, ci) => {
        for (const e of p.notes) {
          const step = o + ci * N + e.t; if (step >= total) continue;
          ev.push({ t: sc.start * 16 + step, n: e.n, d: Math.min(e.d, total - step), v: e.v, slide: e.slide, ...(e.p != null ? { p: e.p } : {}), track: t, lane: e.lane });
        }
      });
    });
  }
  return ev.filter((e) => e.t >= fromBar * 16).sort((a, b) => a.t - b.t || a.track - b.track || a.n - b.n);
}

// Eventos de un patrón (1–8) de todas las pistas activas, para grabarlo en Circuit Tracks de una pasada
export function slotEvents(fam, slot, { channels, drumChannel = 9, off = new Set(), drumNotes = DRUM_NOTES } = {}) {
  const ev = [];
  fam.tracks.forEach((slots, t) => {
    if (off.has(t)) return;
    const tr = SONG_TRACKS[t], p = slots[slot];
    for (const e of p.notes) ev.push(tr.kind === 'drum' ? { ...e, n: drumNotes[tr.lane], ch: drumChannel } : { ...e, ch: channels[t] });
  });
  return ev;
}
// Patrones que hay que grabar: los que usa alguna escena (el 8 es el silencio, salvo en una pista que no calla nunca)
export function usedSlots(tl) {
  const s = new Set();
  for (const sec of [...tl.sections, ...tl.scenes.filter((x) => x.gap)]) for (const tr of sec.tracks) if (tr.key !== 'off' && tr.key !== 'timer') for (let k = tr.from; k <= tr.to; k++) s.add(k);
  return [...s].sort((a, b) => a - b);
}

// ---------- .mid de la canción: SMF tipo 1, una pista por pista de Circuit Tracks ----------
const sgVlq = (n) => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; };
const sgStr = (s) => [...new TextEncoder().encode(s)];
const sgU32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
// Dónde cae un momento de la canción con swing: el primer paso de cada pareja se alarga y el segundo se acorta. Así el final
// de una nota se mueve con su principio (si no, las de los pasos pares de la rejilla salen más cortas cuanto más swing)
const sgWarp = (x, sw, q) => { const u = ((x % 2) + 2) % 2; return Math.round((x - u + (u <= 1 ? u * (1 + sw) : 1 + sw + (u - 1) * (1 - sw))) * q); };
export function songToMidi(fam, tl, { tempo = 128, channels = [0, 1, 2, 3], drumChannel = 9, drumMap = 'circuit', name = 'Song', off = new Set(), ppq = 96, swing = 50, cc = [] } = {}) {
  const q = ppq / 4, sw = Math.max(0, swing - 50) / 50, tk = (x) => Math.round((x + (Math.round(x) % 2 === 1 ? sw : 0)) * q), chunks = [];
  const us = Math.round(60000000 / tempo);
  const meta = [...sgVlq(0), 0xff, 0x03, ...sgVlq(sgStr(name).length), ...sgStr(name), ...sgVlq(0), 0xff, 0x51, 0x03, (us >> 16) & 255, (us >> 8) & 255, us & 255, ...sgVlq(0), 0xff, 0x58, 0x04, 4, 2, 24, 8];
  // marcadores de sección
  let last = 0;
  for (const s of tl.sections) { const at = s.start * 16 * q; const txt = sgStr(s.id); meta.push(...sgVlq(at - last), 0xff, 0x06, ...sgVlq(txt.length), ...txt); last = at; }
  meta.push(...sgVlq(tl.bars * 16 * q - last), 0xff, 0x2f, 0);
  chunks.push(meta);
  const dn = drumMap === 'gm' ? GM_DRUM_NOTES : DRUM_NOTES;
  for (let t = 0; t < 8; t++) {
    if (off.has(t)) continue;
    const tr = SONG_TRACKS[t], ch = tr.kind === 'drum' ? drumChannel : channels[t];
    const notes = songNotes(fam, tl, { onlyTrack: t }), ev = [];
    notes.forEach((e, i) => {
      const n = tr.kind === 'drum' ? dn[tr.lane] : e.n, on = tk(e.t);
      let offT = Math.max(on + 1, sgWarp(e.t + Math.min(e.d, 16), sw, q));
      const nx = notes.slice(i + 1).find((x) => x.n === e.n); if (nx && tr.kind !== 'drum') offT = Math.min(offT, tk(nx.t));
      ev.push([on, 1, [0x90 | ch, n, sgVel(e.v)]], [Math.max(on + 1, offT), 0, [0x80 | ch, n, 0]]);
    });
    for (const c of cc) if (c.t === t) for (const x of c.pts) ev.push([Math.round(x.s * q), -1, [0xb0 | c.ch, c.num, x.v]]);
    ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const lbl = sgStr(tr.label), trk = [...sgVlq(0), 0xff, 0x03, ...sgVlq(lbl.length), ...lbl];
    let lt = 0; for (const [at, , b] of ev) { trk.push(...sgVlq(at - lt), ...b); lt = at; }
    trk.push(...sgVlq(Math.max(0, tl.bars * 16 * q - lt)), 0xff, 0x2f, 0);
    chunks.push(trk);
  }
  for (const c of cc) if (c.t == null) { // un control que no es de una pista (el filtro general, canal 16)
    const lbl = sgStr('Master filter'), trk = [...sgVlq(0), 0xff, 0x03, ...sgVlq(lbl.length), ...lbl]; let lt = 0;
    for (const x of c.pts) { const at = Math.round(x.s * q); trk.push(...sgVlq(at - lt), 0xb0 | c.ch, c.num, x.v); lt = at; }
    trk.push(...sgVlq(Math.max(0, tl.bars * 16 * q - lt)), 0xff, 0x2f, 0); chunks.push(trk);
  }
  const out = [0x4d, 0x54, 0x68, 0x64, ...sgU32(6), 0, 1, 0, chunks.length, (ppq >> 8) & 255, ppq & 255];
  for (const c of chunks) out.push(0x4d, 0x54, 0x72, 0x6b, ...sgU32(c.length), ...c);
  return new Uint8Array(out);
}

// ---------- hoja de ruta para montar las escenas en Circuit Tracks ----------
export function songRoadmap(fam, tl, bpm) {
  return tl.scenes.map((sc) => ({ scene: sc.n, id: sc.id, copy: sc.copy, of: sc.of, bars: sc.bars, sec: Math.round((sc.bars * 4 * 60) / bpm), same: sc.same ?? null, end: !!sc.end, gap: !!sc.gap,
    chains: sc.tracks.map((x) => (x.key === 'off' ? '' : x.key === 'timer' ? `1–${x.to + 1}⏱` : x.from === x.to ? String(x.from + 1) : `${x.from + 1}–${x.to + 1}`)) }));
}
export const songKeyName = (root, scale) => `${NOTE_NAMES_ES[root]} ${(SCALES[scale] || SCALES.minor).ct}`;
