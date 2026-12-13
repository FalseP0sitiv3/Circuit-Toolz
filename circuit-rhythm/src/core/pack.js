// core/pack.js — packs de 128 samples para Circuit Rhythm: distribución, presupuesto de tiempo,
// Beat Match, constructor automático, nombres y archivos (Components y tarjeta SD).

import { keepFraction, validKeep, keepIsIdentity } from './shorten.js';
import { translit } from './classify.js';

export const SLOTS = 128;
export const PAGE = 16;
export const MAX_TOTAL_S = 228;   // tiempo total de samples por pack (Novation)
export const MAX_SAMPLE_S = 30;   // máximo por sample (Novation)
export const PROJECT_SIZE = 169092;
// v2.14: kits de 64 samples para Circuit Tracks (sus 4 pistas Drum). 48 kHz · 16 bit · mono como Circuit Rhythm;
// firmware 1.1.5 o posterior: 196,6 s en total y 98,3 s por sample. Un kit es un pack con device: 'tracks' y 64 slots.
export const TRACKS = { SLOTS: 64, MAX_TOTAL_S: 196.6, MAX_SAMPLE_S: 98.3, PAGES: 4 };
export const isTracksPack = (p) => !!p && p.device === 'tracks';
export const packLimits = (p) => (isTracksPack(p) ? { slots: TRACKS.SLOTS, total: TRACKS.MAX_TOTAL_S, sample: TRACKS.MAX_SAMPLE_S, pages: TRACKS.PAGES } : { slots: SLOTS, total: MAX_TOTAL_S, sample: MAX_SAMPLE_S, pages: SLOTS / PAGE });

// ---------- distribuciones ----------
const R = (id, cats) => ({ id, cats });
const ROLE = {
  kick: R('kick', ['kick']), snare: R('snare', ['snare', 'clap']), hat: R('hat', ['hat']), ohat: R('ohat', ['ohat', 'cymbal']),
  perc: R('perc', ['clap', 'perc', 'tom', 'cymbal', 'fx']), mel: R('mel', ['synth', 'bass', 'atmos', 'vox']),
  bass: R('bass', ['bass']), synth: R('synth', ['synth']), tex: R('tex', ['atmos', 'fx', 'vox']),
  dloop: R('dloop', ['dloop']), mloop: R('mloop', ['mloop']), clap: R('clap', ['clap', 'snare']), ptom: R('ptom', ['perc', 'tom', 'cymbal']),
  any: R('any', null),
};

// v2.11: una distribución es una lista de bloques: qué va (una o varias categorías y, si quieres, una subcarpeta)
// y cuántos slots. Los bloques se reparten en orden por los 128; lo que no repartes queda libre. Las distribuciones
// de siempre también son bloques, así cualquiera sirve de punto de partida para hacer la tuya.
const blk = (role, n) => ({ cats: role.cats ? role.cats.slice() : null, sub: null, n });
export const LAYOUT_BLOCKS = {
  // Una página por instrumento: cómodo para elegir sample por pista (pista 1 = kicks…)
  instrument: [blk(ROLE.kick, 16), blk(ROLE.clap, 16), blk(ROLE.hat, 8), blk(ROLE.ohat, 8), blk(ROLE.ptom, 16), blk(ROLE.bass, 16), blk(ROLE.synth, 16), blk(ROLE.tex, 16), blk(ROLE.dloop, 8), blk(ROLE.mloop, 8)],
  // Como el pack de fábrica (guía de usuario): páginas 1–6 kits, 7 melódicos, 8 loops + breaks.
  novation: [
    ...Array.from({ length: 6 }, () => [blk(ROLE.kick, 2), blk(ROLE.snare, 2), blk(ROLE.hat, 2), blk(ROLE.ohat, 2), blk(ROLE.perc, 4), blk(ROLE.mel, 4)]).flat(),
    blk(ROLE.mel, 16), blk(ROLE.mloop, 12), blk(ROLE.dloop, 4),
  ],
  free: [],
  // v2.14 · Circuit Tracks: una página por pista Drum (Drum 1 kicks, Drum 2 snares y claps, Drum 3 hats, Drum 4 percusión)
  tracks: [blk(ROLE.kick, 16), blk(ROLE.snare, 16), { cats: ['hat', 'ohat', 'cymbal'], sub: null, n: 16 }, { cats: ['perc', 'tom', 'fx'], sub: null, n: 16 }],
};
// Lo que se puede elegir en cada bloque (el orden es el del menú). Las que coinciden con un papel de siempre usan ese papel.
export const PICKS = [
  ['kick', ['kick']], ['snare', ['snare']], ['clap', ['clap']], ['snareclap', ['snare', 'clap']], ['hat', ['hat']], ['ohat', ['ohat']], ['hats', ['hat', 'ohat']],
  ['ohatcym', ['ohat', 'cymbal']], ['cymbal', ['cymbal']], ['tom', ['tom']], ['perc', ['perc']], ['ptom', ['perc', 'tom', 'cymbal']], ['percall', ['clap', 'perc', 'tom', 'cymbal', 'fx']],
  ['bass', ['bass']], ['synth', ['synth']], ['atmos', ['atmos']], ['fx', ['fx']], ['vox', ['vox']], ['mel', ['synth', 'bass', 'atmos', 'vox']], ['tex', ['atmos', 'fx', 'vox']],
  ['dloop', ['dloop']], ['mloop', ['mloop']], ['loops', ['dloop', 'mloop']], ['any', null],
].map(([id, cats]) => ({ id, cats }));
const sameSet = (a, b) => !!a && !!b && a.length === b.length && a.every((x) => b.includes(x));
export function pickOf(cats) { return PICKS.find((p) => (p.cats === null ? !cats : sameSet(p.cats, cats))) || null; }
// El papel de un bloque. Sin subcarpeta y con las mismas categorías que un papel de siempre, es ese papel (mismo id).
export function roleFor(cats, sub = null) {
  if (!cats || !cats.length) return ROLE.any;
  if (!sub) { const r = Object.values(ROLE).find((x) => x.cats && x.cats.length === cats.length && x.cats.every((c, i) => c === cats[i])); if (r) return r; }
  return { id: 'c:' + cats.join('+') + (sub ? '/' + sub : ''), cats: cats.slice(), sub: sub || null };
}
export const blocksTotal = (blocks) => (blocks || []).reduce((t, b) => t + Math.max(0, b.n | 0), 0);
export function blocksToRoles(blocks, slots = SLOTS) {
  const out = [];
  for (const b of blocks || []) {
    const r = roleFor(b.cats, b.sub), n = Math.max(0, Math.min(slots - out.length, b.n | 0));
    for (let i = 0; i < n; i++) out.push(r);
  }
  while (out.length < slots) out.push(ROLE.any);
  return out;
}
export const LAYOUTS = Object.fromEntries(Object.entries(LAYOUT_BLOCKS).map(([k, b]) => [k, blocksToRoles(b, k === 'tracks' ? TRACKS.SLOTS : SLOTS)]));
// Las distribuciones de siempre para cada equipo (la de Circuit Tracks solo para sus kits)
export const LAYOUT_IDS = Object.keys(LAYOUTS).filter((k) => k !== 'tracks');
export const TRACKS_LAYOUT_IDS = ['tracks', 'free'];
// Los bloques de un pack: los suyos si es «a tu medida» o los de su distribución de siempre
export function blocksOf(pack) {
  if (pack && pack.layout === 'custom' && Array.isArray(pack.blocks)) return pack.blocks.map((b) => ({ ...b, cats: b.cats ? b.cats.slice() : null }));
  return (LAYOUT_BLOCKS[pack && pack.layout] || LAYOUT_BLOCKS.free).map((b) => ({ ...b, cats: b.cats ? b.cats.slice() : null }));
}
export function packRoles(pack) {
  const n = packLimits(pack).slots;
  if (pack && pack.layout === 'custom' && Array.isArray(pack.blocks)) return blocksToRoles(pack.blocks, n);
  const L = LAYOUTS[pack && pack.layout] || LAYOUTS.free;
  return L.length === n ? L : blocksToRoles(LAYOUT_BLOCKS[pack && pack.layout] || [], n);
}
// roleOf(pack, slot) o, como antes, roleOf('instrument', slot)
export const roleOf = (layout, slot) => (layout && typeof layout === 'object' ? packRoles(layout) : LAYOUTS[layout] || LAYOUTS.free)[slot];
// ¿Va este sample (categoría y subcarpeta) en un slot de este papel?
export const roleMatches = (role, cat, sub = null) => !role || !role.cats || (role.cats.includes(cat) && (!role.sub || role.sub === sub));
// Cuánto encaja: 3 su subcarpeta, 2 su categoría, 1 un slot libre, 0 no es lo suyo
export function roleFit(role, cat, sub = null) {
  if (!role || !role.cats) return 1;
  if (!cat || !role.cats.includes(cat)) return 0;
  return role.sub ? (role.sub === sub ? 3 : 0) : 2;
}

// ---------- v2.13 · lo que suena en cada pad ----------
// Un pad lleva el sample entero (con su receta, también lo acortado en la biblioteca) o solo unas slices suyas, que
// solo valen en ese pad: pack.cuts[i] = { id, n, sel, end }. Las slices se cuentan sobre la misma zona que «Acortar»
// y la rejilla de Slices (recortada y ajustada al compás). end: 'loop' (para repetir: fundido cruzado en el punto
// de bucle) o 'fade' (golpe: fundidos en los cortes). Lleva el id del sample: si otro sample acaba en ese pad, no
// se le aplica. El mismo sample puede ir en varios pads con slices distintas.
export const validCut = (c) => !!c && typeof c.id === 'string' && validKeep(c) && !keepIsIdentity(c);
export function cutOf(pack, i) { const c = pack && pack.cuts && pack.cuts[i]; return c && validCut(c) && pack.slots[i] === c.id ? c : null; }
export function setCut(pack, i, c) {
  const n = pack.slots.length; // v2.14: 128 en Circuit Rhythm, 64 en un kit de Circuit Tracks
  if (!pack.cuts || pack.cuts.length !== n) pack.cuts = Array.from({ length: n }, (_, k) => (pack.cuts && pack.cuts[k]) || null);
  pack.cuts[i] = c && validCut(c) ? { id: c.id, n: c.n, sel: c.sel.slice(), end: c.end === 'fade' ? 'fade' : 'loop', ...(c.endSet ? { endSet: true } : {}) } : null;
}
// La receta de un pad: la del sample con las slices del pad en lugar de lo acortado
export function slotRecipe(recipe, cut) { return cut ? { ...(recipe || {}), keep: { n: cut.n, sel: cut.sel.slice() }, keepEnd: cut.end === 'fade' ? 'fade' : 'loop' } : recipe; }
export const slotSample = (s, cut) => (s && cut ? { ...s, recipe: slotRecipe(s.recipe, cut) } : s);
// Golpe o para repetir, si no lo eliges: para repetir si es un loop y te quedas con un cuarto o más; si no, golpe
export const defaultEnd = (isLoop, n, sel) => (isLoop && sel.length / n >= 0.25 ? 'loop' : 'fade');
// Los pads de un pack que van detrás de otro: las slices viajan con su pad (mover, intercambiar, recolocar)
export function moveCuts(pack, from) { const old = pack.cuts || []; pack.cuts = from.map((k) => (k != null ? old[k] || null : null)); }

export function emptyPack(name = 'Pack', layout = 'instrument', blocks = null, device = 'rhythm') {
  const n = device === 'tracks' ? TRACKS.SLOTS : SLOTS;
  const p = { id: 'pk_' + Math.random().toString(36).slice(2, 10), name, layout, color: 'orange', slots: Array(n).fill(null), names: Array(n).fill(''), bpm: 128, created: Date.now(), updated: Date.now() };
  if (device === 'tracks') p.device = 'tracks';
  if (layout === 'custom') p.blocks = (blocks || []).map((b) => ({ cats: b.cats ? b.cats.slice() : null, sub: b.sub || null, n: b.n | 0 }));
  return p;
}

// v2.11: al cambiar la distribución, cada sample va a un slot de lo suyo y no se pierde ninguno.
// infoOf(id) → { cat, sub } (o null). Se queda donde está si ese slot es de los que mejor le encajan; si no, al
// primer slot libre de lo suyo (su subcarpeta, su categoría, uno libre) y, si no queda ninguno, al primer hueco.
// Devuelve { slots, from (de qué slot viene cada uno), moved, off (los que acaban fuera de lo suyo) }.
export function relayout(slots, roles, infoOf) {
  const out = Array(slots.length).fill(null), from = Array(slots.length).fill(null);
  const items = [];
  slots.forEach((id, i) => { if (id) items.push({ id, i, inf: infoOf(id) }); });
  const best = (inf) => roles.reduce((m, r) => Math.max(m, roleFit(r, inf && inf.cat, inf && inf.sub)), 0);
  const rest = [];
  for (const x of items) {
    x.best = best(x.inf);
    if (x.best > 0 && roleFit(roles[x.i], x.inf && x.inf.cat, x.inf && x.inf.sub) === x.best) { out[x.i] = x.id; from[x.i] = x.i; } else rest.push(x);
  }
  let moved = 0, off = 0;
  for (const x of rest) {
    let j = -1;
    for (let f = x.best; f >= 1 && j < 0; f--) j = out.findIndex((v, k) => !v && roleFit(roles[k], x.inf && x.inf.cat, x.inf && x.inf.sub) === f);
    if (j < 0) { j = out.findIndex((v) => !v); off++; }
    if (j < 0) continue; // no puede pasar: hay tantos slots como samples
    out[j] = x.id; from[j] = x.i; if (j !== x.i) moved++;
  }
  return { slots: out, from, moved, off };
}

// ---------- tiempo ----------
// Los loops no se recortan por defecto: su silencio final es parte del compás (y del Beat Match).
const LOOP_CATS = new Set(['dloop', 'mloop']);
// v1.7: loop / one-shot es un atributo propio, independiente de la categoría (un bajo o un synth pueden ser loop).
// Lo que marques tú (user.kind) manda; si no, es loop si la categoría es de loops o si el nombre o la
// carpeta dicen «loop» sin decir «one shot». El sonido solo da una pista (`soundLoop`), no decide.
export function kindOf(s) {
  const k = s.user && s.user.kind;
  if (k === 'loop' || k === 'oneshot') return k;
  return autoKindOf(s);
}
export function autoKindOf(s) {
  const c = s.cls || s._cls;
  if (!c) return 'oneshot';
  if (LOOP_CATS.has(c.cat)) return 'loop';
  if (!c.textLoop || c.oneshotHint) return 'oneshot';
  // un golpe de menos de 1 s en una carpeta «loops» es un one-shot (un compás a 240 BPM ya dura 1 s)
  if (tooShortForLoop(s) && !c.soundLoop) return 'oneshot';
  return 'loop';
}
export function tooShortForLoop(s) { const a = s.analysis; return !!(a && !a.error && a.activeDur != null && a.activeDur < 1); }
export function isLoopSample(s) { return kindOf(s) === 'loop'; }
export function autoTrimOf(s) { const r = s.recipe || {}; return r.autoTrim != null ? r.autoTrim : !isLoopSample(s); }

// Segundos que ocupará el sample en Circuit Rhythm según su receta (sin remuestrear).
export function sampleSeconds(sample) {
  const r = sample.recipe || {};
  return Math.min(r.maxSec || MAX_SAMPLE_S, rawSeconds(sample));
}
// Lo mismo sin el tope de 30 s (para avisar de lo que se recortaría)
export function rawSeconds(sample) {
  const a = sample.analysis || {};
  const r = sample.recipe || {};
  const auto = autoTrimOf(sample);
  let d = a.dur || 0;
  if (auto && a.activeDur != null) d = a.activeDur; // el análisis usa el mismo recorte automático
  if (r.trimStart != null || r.trimEnd != null) {
    const s = r.trimStart != null ? r.trimStart : (auto ? (a.leadMs || 0) / 1000 : 0);
    const e = r.trimEnd != null ? r.trimEnd : (auto && a.activeDur != null ? (a.leadMs || 0) / 1000 + a.activeDur : a.dur);
    d = Math.max(0, e - s);
  }
  if (r.fitSec) d = r.fitSec;
  // afinado (v2.3): más agudo = más corto, como en un sampler
  return (Math.max(0, d) * keepFraction(r.keep)) / Math.pow(2, (r.tune || 0) / 12);
}
// Loops: tiempos enteros a un BPM → duración exacta para que el Beat Match no cambie el tono
export function fitToBeats(durSec, bpm) {
  if (!durSec || !bpm) return null;
  const beats = Math.max(1, Math.round((durSec * bpm) / 60));
  return { beats, sec: (beats * 60) / bpm, diff: (beats * 60) / bpm - durSec };
}

// Segundos de un sample en un pack: en Circuit Rhythm, hasta 30 s; en un kit de Circuit Tracks, hasta 98,3 s (v2.14)
export const packSeconds = (pack, s) => (isTracksPack(pack) ? Math.min(TRACKS.MAX_SAMPLE_S, rawSeconds(s)) : sampleSeconds(s));
export function budget(pack, byId) {
  const lim = packLimits(pack), per = Array(pack.slots.length).fill(0), pages = Array(lim.pages).fill(0);
  let total = 0, used = 0, over30 = [];
  pack.slots.forEach((id, i) => {
    if (!id || !byId[id]) return;
    const s = slotSample(byId[id], cutOf(pack, i)); // v2.13: con las slices del pad
    const raw = s.analysis ? rawSeconds(s) : 0;
    const sec = packSeconds(pack, s);
    per[i] = sec; pages[Math.floor(i / PAGE)] += sec; total += sec; used++;
    if (raw > lim.sample) over30.push(i); // over30: los que pasan del máximo por sample (30 s en Circuit Rhythm)
  });
  return { per, pages, total, used, free: lim.total - total, over: total > lim.total + 1e-9, over30, max: lim.total, maxSample: lim.sample, slots: lim.slots };
}

// ---------- Beat Match (guía de usuario, firmware 2.0) ----------
// Circuit Rhythm estira el sample a una duración de N pasos (4–128) entre la mitad y el doble de la original;
// estirar cambia el tono. Devuelve la opción más cercana al tono original.
export const BEAT_STEPS = [4, 8, 16, 32, 64, 128];
export function beatMatch(durSec, bpm) {
  if (!durSec || !bpm) return null;
  const stepSec = 60 / bpm / 4;
  const natural = durSec / stepSec;
  const opts = [];
  for (const n of BEAT_STEPS) {
    const ratio = (n * stepSec) / durSec;          // >1 = más largo = más grave
    if (ratio < 0.5 || ratio > 2) continue;
    opts.push({ steps: n, ratio, semis: -12 * Math.log2(ratio) });
  }
  if (!opts.length) return { natural, steps: null, semis: null, opts };
  opts.sort((a, b) => Math.abs(a.semis) - Math.abs(b.semis));
  return { natural, ...opts[0], opts };
}

// ---------- nombres ----------
export function safeName(s, max = 32) {
  let t = translit(String(s || '')).replace(/\.(wav|aiff?|aif|mp3|flac|ogg)$/i, '');
  t = t.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim();
  if (t.length > max) t = t.slice(0, max).trim();
  return t || 'Sample';
}
export function sdFileName(slot, name, sep = '__') {
  const n = slot < 10 ? '0' + slot : String(slot);
  return `${n}${sep}${safeName(name)}.wav`;
}
// Tarjeta SD: carpeta Rhythm/<n>/…; el número decide la posición del pack (0 = segundo pack del equipo).
export function sdPlan(pack, wavBySlot, { packNumber = 0, sep = '__', suffix = '' } = {}) {
  const base = `Rhythm/${packNumber}${suffix ? ' ' + safeName(suffix, 24) : ''}`;
  const files = [
    { name: `${base}/meta/`, data: null }, { name: `${base}/Sessions/`, data: null }, { name: `${base}/PCM/`, data: null },
  ];
  pack.slots.forEach((id, i) => {
    if (!id || !wavBySlot[i]) return;
    files.push({ name: `${base}/PCM/${sdFileName(i, pack.names[i], sep)}`, data: wavBySlot[i] });
  });
  return { base, files };
}

// ---------- pack de Components (.circuitrhythmpack) ----------
// Estructura inferida de packs guardados por Components (proyecto CircuitGM, docs/circuit-rhythm-format.md).
export function emptyProject() {
  const d = new Uint8Array(PROJECT_SIZE);
  d.set([0x49, 0x4e, 0x49, 0x54], 0); // "INIT"
  for (let i = 16; i < 48; i++) d[i] = 0x20;
  return d;
}
export const GRID_FX_DEFAULT = new Uint8Array([0x7f, 0, 0, 0, 0, 0, 0]);

export function componentsFiles(pack, wavBySlot, { projects = null, gridFx = null } = {}) {
  const index = {
    name: safeName(pack.name, 32), color: pack.color || 'orange', product: 'circuit-rhythm', version: '2.0',
    projects: [], samples: [], gridEffects: [],
  };
  const files = [{ name: 'projects/', data: null }];
  const proj = emptyProject();
  for (let i = 0; i < 64; i++) {
    const p = projects && projects[i];
    index.projects.push({ name: p ? p.name : i === 0 ? 'User Session' : '', url: `projects/project_${i}.ncs` });
    files.push({ name: `projects/project_${i}.ncs`, data: p ? p.data : proj });
  }
  files.push({ name: 'samples/', data: null });
  for (let i = 0; i < SLOTS; i++) {
    const has = pack.slots[i] && wavBySlot[i];
    index.samples.push({ name: has ? safeName(pack.names[i]) : '', url: `samples/sample_${i}.wav` });
    if (has) files.push({ name: `samples/sample_${i}.wav`, data: wavBySlot[i] });
  }
  files.push({ name: 'grid_effects/', data: null });
  for (let i = 0; i < 16; i++) {
    const g = gridFx && gridFx[i];
    index.gridEffects.push({ effectType: g ? g.effectType : 127, url: `grid_effects/grid_effect_${i}.grideffect` });
    files.push({ name: `grid_effects/grid_effect_${i}.grideffect`, data: g ? g.data : GRID_FX_DEFAULT });
  }
  files.push({ name: 'index.json', data: JSON.stringify(index) });
  return { files, index };
}

// ---------- v2.14 · kit para Circuit Tracks ----------
// .circuittrackspack (formato comunitario de CircuitGM, hoy en RosettaGM, comprobado con packs de Components): solo los
// samples del kit; los 128 patches como «Initial Patch» y los 64 proyectos vacíos, sin archivo, como en los packs reales.
// La herramienta de Circuit Tracks lo junta con tus patches (Packs → ⤓ Para Components → + Añadir samples).
export function tracksPackFiles(pack, wavBySlot) {
  const index = { name: safeName(pack.name, 32), color: 'orange', product: 'circuit-tracks', version: '2.0', projects: [], samples: [], patches: [] };
  const files = [{ name: 'projects/', data: null }];
  for (let i = 0; i < 64; i++) index.projects.push({ name: '', url: `projects/project_${i}.ncs` });
  files.push({ name: 'samples/', data: null });
  for (let i = 0; i < TRACKS.SLOTS; i++) {
    const has = pack.slots[i] && wavBySlot[i];
    index.samples.push({ name: has ? safeName(pack.names[i]) : '', url: `samples/sample_${i}.wav` });
    if (has) files.push({ name: `samples/sample_${i}.wav`, data: wavBySlot[i] });
  }
  files.push({ name: 'patches/', data: null });
  for (let i = 0; i < 128; i++) index.patches.push({ name: 'Initial Patch', url: `patches/patch_${i}.syx` });
  files.push({ name: 'index.json', data: JSON.stringify(index) });
  return { files, index };
}
// WAV numerados de un kit: «01 Kick.wav»… El número es el slot (la herramienta de Circuit Tracks los coloca solos).
export const tracksWavName = (i, name) => `${String(i + 1).padStart(2, '0')} ${safeName(name)}.wav`;
// Samples de un .circuittrackspack: { name, color, samples: [{ slot, name, url }] } a partir de su index.json
export function tracksPackIndex(index) {
  if (!index || index.product !== 'circuit-tracks' || !Array.isArray(index.samples)) return null;
  return { name: String(index.name || 'Circuit Tracks'), samples: index.samples.slice(0, TRACKS.SLOTS).map((e, i) => ({ slot: i, name: String(e?.name || ''), url: String(e?.url || '') })).filter((e) => e.url) };
}

// Uso de samples en los proyectos de un pack (lectura comunitaria del formato .ncs)
export function projectUsage(ncs) {
  const u8 = ncs instanceof Uint8Array ? ncs : new Uint8Array(ncs);
  const magic = String.fromCharCode(...u8.subarray(0, 4));
  if (magic !== 'RUSE' || u8.length < PROJECT_SIZE) return null;
  const name = String.fromCharCode(...u8.subarray(0x10, 0x30)).trim();
  const used = new Map();
  const tail = 0x28ce4;
  for (let t = 0; t < 8; t++) { const s = u8[tail + 8 + t]; if (s < 128) used.set(s, (used.get(s) || 0) + 1); }
  for (let b = 0; b < 64; b++) {
    for (let j = 0; j < 32; j++) {
      const o = 0x2e4 + b * 2600 + j * 8;
      if (u8[o] !== 0 && u8[o + 5] !== 0xff && u8[o + 5] < 128) used.set(u8[o + 5], (used.get(u8[o + 5]) || 0) + 1);
    }
  }
  return { name, tempo: u8[0x34], slots: [...used.keys()].sort((a, b) => a - b) };
}

// ---------- constructor automático ----------
const CERT_RANK = { user: 4, confirmed: 3, onehint: 2, sound: 2, doubt: 0, none: -1 };
export const MIN_CERT = { user: 4, confirmed: 3, onehint: 2, any: 0 };

export function packVec(a) { return vec(a); }
function vec(a) {
  if (!a || !a.bands) return null;
  return [Math.log2((a.activeDur || 0.01) + 0.01) / 5, Math.log2((a.centroid || 100) / 100) / 8, a.bands.sub + a.bands.low, a.bands.high + a.bands.air, a.flatness || 0, a.f0conf > 0.6 ? (a.midi || 0) / 127 : 0];
}
export const SIMILAR = 0.02;
export function featureDistance(a, b) {
  const x = vec(a), y = vec(b);
  if (!x || !y) return 1;
  let s = 0; for (let i = 0; i < x.length; i++) s += (x[i] - y[i]) ** 2;
  return Math.sqrt(s);
}

// orden de llenado: baterías (baratas) → notas → texturas → loops → libres
function fillPrio(r) { const c = r.cats ? r.cats[0] : 'any'; return ['kick', 'snare', 'clap', 'hat', 'ohat'].includes(c) ? 0 : ['perc', 'tom', 'cymbal', 'bass', 'synth'].includes(c) ? 1 : ['atmos', 'fx', 'vox'].includes(c) ? 2 : c === 'any' ? 4 : 3; }

// samples: [{id, cls:{cat,cert}, sub, rating, fav, discard, analysis, recipe, name, sha, family}]
// v2.11: `layout` es el id de una distribución o la lista de 128 papeles de un pack (packRoles); un papel con
// subcarpeta («Drum loop › Perc») solo acepta los samples de esa subcarpeta y se llena antes que los generales.
export function autoBuild(samples, opts = {}) {
  const o = { layout: 'instrument', minCert: 'onehint', budget: MAX_TOTAL_S, loopMaxSec: 8, bpm: 128, keep: null, fill: true, slots: SLOTS, secOf: null, ...opts };
  const layout = Array.isArray(o.layout) ? o.layout : LAYOUTS[o.layout] || LAYOUTS.instrument;
  const N = o.keep ? o.keep.length : o.slots; // v2.14: 64 en un kit de Circuit Tracks
  const slots = o.keep ? o.keep.slice() : Array(N).fill(null);
  const secOf = o.secOf || sampleSeconds;
  const used = new Set(slots.filter(Boolean));
  const usedSha = new Set();
  const byId = Object.fromEntries(samples.map((s) => [s.id, s]));
  for (const id of used) if (byId[id]?.sha) usedSha.add(byId[id].sha);
  // v2.13: keepSec, los segundos de cada pad que se conserva (con sus slices)
  let total = slots.reduce((t, id, i) => t + (id && byId[id] ? (o.keepSec && o.keepSec[i] != null ? o.keepSec[i] : secOf(byId[id])) : 0), 0);
  const minRank = MIN_CERT[o.minCert] ?? 2;
  const pool = samples.filter((s) => !s.discard && s.cls && s.cls.cat && (CERT_RANK[s.cls.cert] ?? -1) >= minRank);
  const report = { placed: 0, kept: used.size, emptyNoCandidates: {}, emptyBudget: 0, emptySimilar: 0, skippedLong: 0 };
  const score = (s, role) => {
    let v = (s.rating || 0) * 2 + (s.fav ? 3 : 0) + (CERT_RANK[s.cls.cert] || 0);
    const sec = secOf(s);
    const isLoop = role.cats && role.cats.some((c) => c === 'dloop' || c === 'mloop');
    if (isLoop) {
      const bm = beatMatch(sec, o.bpm);
      if (bm && bm.steps) v += Math.max(0, 2 - Math.abs(bm.semis) * 2); else v -= 2;
    } else v -= sec / 2;              // en one-shots, más corto = más barato
    if (role.cats && role.cats[0] === s.cls.cat) v += 1; // categoría principal del papel
    return v;
  };
  // orden de llenado: baterías (baratas) → notas → texturas → loops; a igualdad, los papeles con subcarpeta primero
  const order = [...Array(N).keys()].sort((a, b) => fillPrio(layout[a]) - fillPrio(layout[b]) || (layout[a].sub ? 0 : 1) - (layout[b].sub ? 0 : 1) || a - b);
  const chosenByRole = {};
  for (const i of order) {
    if (slots[i]) continue;
    const role = layout[i];
    if (!o.fill && role.id === 'any') continue;
    const cands = pool.filter((s) => !used.has(s.id) && (!s.sha || !usedSha.has(s.sha)) && roleMatches(role, s.cls.cat, s.sub));
    if (!cands.length) { report.emptyNoCandidates[role.id] = (report.emptyNoCandidates[role.id] || 0) + 1; continue; }
    cands.sort((a, b) => score(b, role) - score(a, role));
    let pick = null, why = null;
    for (const c of cands) {
      const sec = secOf(c);
      const isLoop = c.cls.cat === 'dloop' || c.cls.cat === 'mloop';
      if (isLoop && sec > o.loopMaxSec) { report.skippedLong++; why ||= 'long'; continue; }
      if (total + sec > o.budget) { why = 'budget'; continue; }
      const prev = chosenByRole[role.id] || [];
      if (prev.some((p) => featureDistance(p.analysis, c.analysis) < SIMILAR)) { why ||= 'similar'; continue; } // casi idénticos
      pick = c; break;
    }
    if (!pick) { if (why === 'budget') report.emptyBudget++; else if (why === 'similar') report.emptySimilar++; else report.emptyNoCandidates[role.id] = (report.emptyNoCandidates[role.id] || 0) + 1; continue; }
    slots[i] = pick.id; used.add(pick.id); if (pick.sha) usedSha.add(pick.sha);
    (chosenByRole[role.id] ||= []).push(pick);
    total += secOf(pick); report.placed++;
  }
  report.total = total;
  return { slots, report };
}

// v2.11: lo que daría de sí cada bloque con tu biblioteca, antes de construir: cuántos candidatos hay, cuántos slots
// se llenarían y cuánto tiempo ocuparían. Es una cuenta rápida (por valoración, sin mirar los casi idénticos) en el
// mismo orden que el constructor; los slots libres se cuentan con lo mejor que sobre.
export function blockEstimate(blocks, samples, opts = {}) {
  const o = { minCert: 'onehint', loopMaxSec: 8, budget: MAX_TOTAL_S, slots: SLOTS, secOf: null, ...opts };
  const secOf = o.secOf || sampleSeconds;
  const minRank = MIN_CERT[o.minCert] ?? 2;
  const pool = samples.filter((s) => !s.discard && s.cls && s.cls.cat && (CERT_RANK[s.cls.cert] ?? -1) >= minRank)
    .map((s) => ({ s, sec: secOf(s), loop: s.cls.cat === 'dloop' || s.cls.cat === 'mloop', v: (s.rating || 0) * 2 + (s.fav ? 3 : 0) + (CERT_RANK[s.cls.cert] || 0) }))
    .filter((x) => !(x.loop && x.sec > o.loopMaxSec))
    .sort((a, b) => b.v - a.v || a.sec - b.sec);
  let left = o.slots;
  const rows = (blocks || []).map((b, k) => { const n = Math.max(0, Math.min(left, b.n | 0)); left -= n; return { k, role: roleFor(b.cats, b.sub), n, cands: 0, fill: 0, sec: 0 }; });
  const used = new Set();
  const take = (r) => {
    for (const x of pool) {
      if (!roleMatches(r.role, x.s.cls.cat, x.s.sub)) continue;
      r.cands++;
      if (r.fill < r.n && !used.has(x)) { used.add(x); r.fill++; r.sec += x.sec; }
    }
  };
  rows.slice().sort((a, b) => fillPrio(a.role) - fillPrio(b.role) || (a.role.sub ? 0 : 1) - (b.role.sub ? 0 : 1) || a.k - b.k).forEach(take);
  const free = { k: -1, role: ROLE.any, n: left, cands: 0, fill: 0, sec: 0 };
  if (left) take(free);
  const total = rows.reduce((t, r) => t + r.sec, 0) + free.sec;
  return { rows, free, total, over: total > o.budget, short: rows.filter((r) => r.fill < r.n).length };
}

// Nombre corto para Circuit Rhythm a partir del nombre de archivo
export function shortName(name) {
  return safeName(String(name || '').replace(/\.(wav|aiff?|mp3|flac|ogg)$/i, '').replace(/[_]+/g, ' '), 32);
}
