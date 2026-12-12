// core/timbre.js — v3.16 · Descriptores de timbre (0–1) a partir de los ajustes de un patch, y dónde cae cada
// sonido frente a los de su mismo tipo en la biblioteca.
// Cada descriptor junta varios parámetros en vez de mirar un solo umbral: el brillo depende del filtro, de su
// envolvente, de las ondas, del ruido, de la ecualización y del registro; la duración, de decay, sustain y release…
// Con ellos, una etiqueta como «Dark» se propone cuando el sonido es oscuro de verdad y, además, más oscuro que la
// mayoría de los de su tipo: así no acaba en todos los bajos de una colección que ya es oscura.

// Riqueza armónica de cada forma de onda de la Circuit Tracks (0 = seno, 1 = muy rica)
const RICH = [0.05, 0.15, 0.85, 0.8, 0.8, 0.8, 0.8, 0.75, 0.8, 0.8, 0.8, 0.8, 0.7, 0.65, 0.4, 0.7, 0.9, 0.5, 0.95, 0.95, 0.9, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 0.85, 0.85, 0.85];
const NASTY = new Set([18, 19, 20]), VOCAL = new Set([21, 22, 23, 24, 25, 26]);
const c01 = (x) => Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0));
// Peso de cada destino de la matriz en la sensación de movimiento
const DEST_W = [1, 1, 1, 0.8, 0.8, 0.6, 0.6, 0.7, 0.7, 0.5, 0.6, 0.5, 1, 0.6, 0.4, 0.4, 0.3, 0.3];
const LFO_SRC = (s) => (s === 6 || s === 7 ? 1 : s === 8 || s === 9 ? 2 : 0);

export const DIMS = ['bright', 'length', 'attack', 'grit', 'movement', 'width', 'reso', 'weight'];

// an: resultado de core/patch.js · analyze. Devuelve los descriptores y algunos hechos (LFO al tempo, velocity…).
export function descriptors(an) {
  const v = an.decoded.v, routes = an.routes || an.decoded.matrix.filter((m) => m.active);
  const l1 = v['mix.osc1'] / 127, l2 = v['mix.osc2'] / 127, nz = v['mix.noise'] / 127, rg = v['mix.ring'] / 127;
  const lv = l1 + l2 + nz * 0.8 + rg * 0.6 || 1;
  const w1 = v['osc1.wave'], w2 = v['osc2.wave'];
  const rich = c01((l1 * (RICH[w1] ?? 0.8) + l2 * (RICH[w2] ?? 0.8) + nz * 0.8 * 0.95 + rg * 0.6 * 0.9) / lv + Math.max(v['osc1.vsync'], v['osc2.vsync']) / 127 * 0.25);
  // Filtro: cuánto deja pasar por arriba (con su envolvente, la ruta y la ecualización de agudos)
  const ft = v['filter.type'], fq = v['filter.freq'] / 127, routing = v['filter.routing'];
  const s2 = v['env2.s'] / 127, e2 = (v['filter.env2'] - 64) / 64;
  let open = ft <= 1 ? fq : ft <= 3 ? 0.35 + 0.4 * fq : 0.65 + 0.35 * fq;
  open = c01(open + (e2 > 0 ? e2 * (0.12 + 0.3 * s2) : e2 * 0.25 * s2));
  if (routing === 2) open = 1;
  else if (routing === 1 && l1 + l2 > 0) open = open + (1 - open) * (l1 / (l1 + l2));
  const treb = (v['eq.trebl'] - 64) / 64 * 0.12, reg = Math.max(-0.2, Math.min(0.2, (an.transpose || 0) / 12 * 0.08));
  const reso = routing === 2 ? 0 : v['filter.res'] / 127;
  const bright = c01(open * (0.35 + 0.65 * rich) + reso * 0.08 + treb + reg);
  // Duración: lo que aguanta la nota (sustain, o el decay si no hay sustain) y su cola
  const S1 = v['env1.s'] / 127, D1 = v['env1.d'] / 127, R1 = v['env1.r'] / 127;
  const hold = S1 >= 0.15 ? 0.45 + 0.55 * S1 : D1 * 0.65;
  const length = c01(0.7 * hold + 0.3 * R1);
  const attack = c01(Math.pow(v['env1.a'] / 127, 0.9));
  // Saturación: distorsión y drive, más ruido, ring mod, ondas «nasty» y resonancia empujada
  const grit = c01(Math.max(v['fx.dist'] / 127 * 1.1, v['filter.drive'] / 127) + nz * 0.35 + rg * 0.45 + ([w1, w2].some((w, i) => NASTY.has(w) && [l1, l2][i] > 0.08) ? 0.15 : 0) + (v['filter.res'] >= 110 && v['filter.drive'] >= 30 ? 0.1 : 0));
  // Movimiento: rutas de LFO (por profundidad y destino), envolvente 3 y la del filtro en sonidos sostenidos, chorus
  let mv = 0; const synced = new Set();
  for (const m of routes) {
    const lf = LFO_SRC(m.s1) || LFO_SRC(m.s2), amt = Math.abs(m.depth - 64) / 64, dw = DEST_W[m.dest] ?? 0.5;
    if (lf) { mv += amt * dw * 1.2; if (v[`lfo${lf}.ratesync`] > 0) synced.add(lf); }
    else if (m.s1 === 12 || m.s2 === 12) mv += amt * dw * 0.5;
  }
  if (S1 >= 0.5 && Math.abs(e2) >= 0.25 && v['env2.d'] >= 70) mv += Math.abs(e2) * 0.4;
  mv += v['fx.chorus'] / 127 * 0.12;
  const movement = c01(mv);
  // Anchura: density, desafinación entre osciladores y chorus
  const dens = Math.max(v['osc1.density'], v['osc2.density']) / 127, det = Math.max(v['osc1.detune'], v['osc2.detune']) / 127;
  const cents = l1 > 0.08 && l2 > 0.08 && v['osc1.semi'] === v['osc2.semi'] ? Math.abs(v['osc1.cents'] - v['osc2.cents']) : 0;
  const width = c01(dens * 0.6 + (dens > 0.15 ? det * 0.3 : 0) + cents / 24 * 0.5 + v['fx.chorus'] / 127 * 0.5);
  // Peso en graves: registro, ondas suaves, filtro cerrado y ecualización de graves
  const weight = c01(0.5 * c01(-(an.transpose || 0) / 24) + 0.3 * (1 - rich) + 0.2 * (1 - open) + (v['eq.bassl'] - 64) / 64 * 0.2);
  // Hechos: responde a la velocidad, ondas vocales
  const velocity = routes.some((m) => m.s1 === 4 || m.s2 === 4) || Math.abs(v['env1.vel'] - 64) >= 24 || (Math.abs(e2) >= 0.25 && Math.abs(v['env2.vel'] - 64) >= 24);
  const vocal = [w1, w2].some((w, i) => VOCAL.has(w) && [l1, l2][i] > 0.15);
  return { bright, length, attack, grit, movement, width, reso, weight, rich, open, synced: [...synced], velocity, vocal };
}

// ---------- frente a los de su tipo ----------
// items: [{ cat, x: descriptores }]. Por tipo (con al menos minN sonidos), los valores ordenados de cada descriptor.
export function buildTimbreModel(items, { minN = 8 } = {}) {
  const by = new Map();
  for (const it of items) { if (!it.cat || !it.x) continue; if (!by.has(it.cat)) by.set(it.cat, []); by.get(it.cat).push(it.x); }
  const out = new Map();
  for (const [cat, xs] of by) {
    if (xs.length < minN) continue;
    const sorted = {}; for (const d of DIMS) sorted[d] = Float64Array.from(xs.map((x) => x[d])).sort();
    out.set(cat, { n: xs.length, sorted });
  }
  return out;
}
// Qué parte de los de su tipo queda por debajo (0–1; los empates cuentan la mitad). null si no hay bastantes.
export function percentile(model, cat, dim, x) {
  const e = model && cat && model.get(cat); if (!e) return null;
  const a = e.sorted[dim]; let lo = 0, hi = a.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < x) lo = m + 1; else hi = m; }
  let eq = lo; while (eq < a.length && a[eq] === x) eq++;
  return (lo + (eq - lo) / 2) / a.length;
}
