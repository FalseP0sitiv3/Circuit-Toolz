// El generador de canciones de antes de la 3.0, solo para las pruebas: las canciones guardadas con él llevan sus patrones y sus
// secciones, y tienen que seguir sonando y exportándose igual (core/song.js).
import { rng, SCALES, LANE_ROLES } from '../src/core/patterns.js';
import { RANGES } from '../src/core/song.js';
const TK = 0, TC = 1, TH = 2, TO = 3, TP = 4, TB = 5, TS = 6, TF = 7;
export const STYLES = ['techno', 'rumble', 'minimal', 'house', 'breakbeat', 'electro', 'industrial', 'halftime', 'euclid'];
export function euclid(k, n, rot = 0) {
  const base = Array.from({ length: n }, (_, i) => ((i * k) % n) < k);
  return Array.from({ length: n }, (_, i) => base[((i - rot) % n + n) % n]);
}
const hit = (v = 100) => ({ v });
function lane(n) { return Array(n).fill(null); }

// Genera un patrón de 16 pasos y, si se piden 32, una segunda vuelta con variación y remate.
export function generate({ style = 'techno', seed = 1, steps = 16, density = 0.5, velVar = 0.3, fill = true, root = 45, scale = 'minor', bassStyle = 'auto' } = {}) {
  const R = rng(seed * 7919 + STYLES.indexOf(style) * 104729 + 1);
  const L = LANE_ROLES.map(() => lane(16));
  const acc = (base) => Math.max(1, Math.min(127, Math.round(base * (1 - velVar * 0.5 + R() * velVar * 0.5))));
  const put = (li, i, v) => { L[li][i % 16] = hit(acc(v)); };
  const maybe = (p) => R() < p;
  const [K, C, H, O, P, B, S, F] = [0, 1, 2, 3, 4, 5, 6, 7];
  switch (style) {
    case 'techno':
      for (const i of [0, 4, 8, 12]) put(K, i, 120);
      if (maybe(0.5)) put(K, 14 + (maybe(0.5) ? 1 : 0), 70);
      for (const i of [4, 12]) put(C, i, 105);
      for (let i = 0; i < 16; i++) if (i % 4 === 2) put(O, i, 95); else if (maybe(0.35 + density * 0.6)) put(H, i, i % 2 ? 70 : 90);
      for (let i = 0; i < 16; i++) if (i % 4 && maybe(density * 0.35)) put(P, i, 80);
      break;
    case 'rumble':
      for (const i of [0, 4, 8, 12]) put(K, i, 125);
      for (const i of [4, 12]) if (maybe(0.7)) put(C, i, 95);
      for (let i = 0; i < 16; i++) put(H, i, i % 4 === 2 ? 100 : 60);
      for (let i = 0; i < 16; i++) if (i % 4 === 3 && maybe(density)) put(P, i, 75);
      break;
    case 'minimal':
      for (const i of [0, 4, 8, 12]) put(K, i, 115);
      if (maybe(0.6)) put(C, 12, 90);
      for (let i = 2; i < 16; i += 4) put(H, i, 85);
      for (let i = 0; i < 16; i++) if (maybe(density * 0.3)) put(P, i, 65 + R() * 30);
      if (maybe(0.5)) put(O, 10, 70);
      break;
    case 'house':
      for (const i of [0, 4, 8, 12]) put(K, i, 118);
      for (const i of [4, 12]) put(C, i, 108);
      for (let i = 2; i < 16; i += 4) put(O, i, 92);
      for (let i = 0; i < 16; i += 2) if (i % 4) continue; else if (maybe(0.5 + density * 0.4)) put(H, i + 1, 70);
      for (let i = 0; i < 16; i++) if (maybe(density * 0.25)) put(P, i, 70);
      break;
    case 'breakbeat':
      for (const i of [0, 10]) put(K, i, 120); if (maybe(0.6)) put(K, 7, 90);
      for (const i of [4, 12]) put(C, i, 112); if (maybe(0.5)) put(C, 15, 60);
      for (let i = 0; i < 16; i += 2) put(H, i, i % 4 ? 70 : 90);
      if (maybe(density)) put(O, 14, 80);
      break;
    case 'electro':
      for (const i of [0, 6, 10]) put(K, i, 120); if (maybe(0.5)) put(K, 13, 90);
      for (const i of [4, 12]) put(C, i, 110);
      for (let i = 0; i < 16; i++) if (maybe(0.4 + density * 0.4)) put(H, i, i % 2 ? 65 : 95);
      for (let i = 0; i < 16; i++) if (maybe(density * 0.3)) put(P, i, 80);
      break;
    case 'industrial':
      for (const i of [0, 4, 8, 12]) put(K, i, 127);
      for (let i = 0; i < 16; i++) if (i % 4 && maybe(density * 0.4)) put(K, i, 80);
      for (const i of [4, 12]) put(C, i, 115); if (maybe(0.5)) put(C, 14, 90);
      for (let i = 0; i < 16; i++) put(H, i, i % 2 ? 80 : 110);
      for (let i = 0; i < 16; i++) if (maybe(0.3 + density * 0.4)) put(P, i, 90 + R() * 30);
      break;
    case 'halftime':
      put(K, 0, 125); if (maybe(0.6)) put(K, 3, 90); if (maybe(0.5)) put(K, 11, 85);
      put(C, 8, 115);
      for (let i = 0; i < 16; i += 2) put(H, i, i % 4 ? 70 : 95);
      if (maybe(density)) put(O, 6, 80);
      break;
    case 'euclid': {
      const ks = [4, 2 + Math.floor(R() * 2), 5 + Math.floor(R() * 6 * density), 2 + Math.floor(R() * 3), 3 + Math.floor(R() * 5 * density)];
      [K, C, H, O, P].forEach((li, j) => {
        const e = euclid(ks[j], 16, li === K ? 0 : Math.floor(R() * 16));
        e.forEach((on, i) => { if (on) put(li, i, [120, 105, 85, 90, 80][j]); });
      });
      break;
    }
  }
  // bajo (nota relativa a la tónica, en grados de la escala)
  const sc = SCALES[scale] || SCALES.minor;
  const deg = (d) => sc[((d % sc.length) + sc.length) % sc.length] + 12 * Math.floor(d / sc.length);
  const bs = bassStyle === 'auto' ? (style === 'rumble' ? 'rolling' : style === 'house' || style === 'minimal' ? 'offbeat' : style === 'techno' || style === 'industrial' ? (R() < 0.5 ? 'rolling' : 'offbeat') : 'syncopated') : bassStyle;
  for (let i = 0; i < 16; i++) {
    const kick = !!L[K][i];
    let on = false;
    if (bs === 'offbeat') on = i % 4 === 2;
    else if (bs === 'rolling') on = !kick;
    else on = !kick && R() < 0.3 + density * 0.3;
    if (!on) continue;
    let n = 0;
    if (R() < 0.25 + density * 0.2) n = deg([0, 0, 2, 4, -3, 6, 7][Math.floor(R() * 7)]);
    L[B][i] = { v: acc(i % 4 === 2 ? 105 : 85), n };
  }
  // synth: stabs escasos con grados de acorde
  const stabs = [3, 6, 10, 14].filter(() => R() < 0.25 + density * 0.3);
  for (const i of stabs) L[S][i] = { v: acc(95), n: deg([0, 2, 4][Math.floor(R() * 3)]) };
  // fx: golpe o crash al principio
  if (R() < 0.6) L[F][0] = hit(100);
  // 32 pasos: segunda vuelta con variación y remate final
  let lanes = L;
  if (steps === 32) {
    lanes = L.map((ln, li) => {
      const b = ln.map((x) => (x ? { ...x } : null));
      if (li === H || li === P) for (let i = 0; i < 16; i++) if (R() < 0.15) b[i] = b[i] ? null : hit(acc(70));
      return [...ln, ...b];
    });
  }
  if (fill) {
    const n = lanes[0].length;
    for (let i = n - 4; i < n; i++) if (R() < 0.5 + density * 0.4) lanes[C][i] = hit(acc(60 + (i - n + 4) * 15));
    if (R() < 0.5) lanes[O][n - 2] = hit(acc(90));
  }
  return { style, seed, steps, root, scale, lanes: lanes.map((steps, i) => ({ role: LANE_ROLES[i], track: i, melodic: i === B || i === S, steps })) };
}

// ---------- familia de patrones de una pista ----------
const sHit = (v, extra = {}) => ({ v: Math.max(1, Math.min(127, Math.round(v))), ...extra });
const empty = (n) => Array(n).fill(null);
const tile = (ln, n) => Array.from({ length: n }, (_, i) => (ln[i % ln.length] ? { ...ln[i % ln.length] } : null));

function light(t, main, n) {
  const out = empty(n);
  main.forEach((s, i) => {
    if (!s) return;
    if (t === TK && i % 4 === 0) out[i] = { ...s };
    if (t === TH && i % 4 === 2) out[i] = sHit(Math.min(s.v, 85));
    if (t === TP && i % 8 === 6) out[i] = { ...s };
  });
  if (t === TH && !out.some(Boolean)) for (let i = 2; i < n; i += 4) out[i] = sHit(80);
  return out;
}
function fill(t, main, n, R) {
  const out = main.map((s) => (s ? { ...s } : null));
  const a = n - 4;
  if (t === TK) { out[n - 2] = null; out[n - 1] = null; }
  if (t === TC) for (let i = a; i < n; i++) out[i] = sHit(55 + (i - a) * 20);
  if (t === TH) for (let i = a; i < n; i++) out[i] = sHit(70 + (i - a) * 12);
  if (t === TP) { out[n - 3] = sHit(95); out[n - 1] = sHit(110); }
  if (t === TS && R() < 0.6) out[n - 2] = sHit(100, { n: 0 });
  return out;
}
// A': A con un remate sutil en el último tiempo (último cuarto de compás). El bombo, el bajo y el synth no cambian.
function turn(t, main, n, R) {
  const out = main.map((s) => (s ? { ...s } : null));
  if (t === TH) { if (!out[n - 3]) out[n - 3] = sHit(68); if (!out[n - 1]) out[n - 1] = sHit(76); }
  if (t === TO && R() < 0.6) out[n - 2] = sHit(88);
  if (t === TP) { out[n - 2] = sHit(86); if (R() < 0.5) out[n - 4] = null; }
  if (t === TC && !out[n - 1]) out[n - 1] = sHit(48);
  return out;
}
function build(t, n, R, sc) {
  const out = empty(n);
  const ramp = (i) => 35 + (92 * i) / (n - 1);
  if (t === TK) for (let i = 0; i < n - 4; i += 4) out[i] = sHit(118);
  if (t === TC) for (let i = 0; i < n; i++) if (i < n / 2 ? i % 2 === 0 : true) out[i] = sHit(ramp(i));
  if (t === TH) for (let i = 0; i < n; i++) out[i] = sHit(50 + (70 * i) / (n - 1));
  if (t === TP) for (let i = 2; i < n - 2; i += 4) out[i] = sHit(80 + (i / n) * 30);
  if (t === TB) for (let i = 0; i < n - 4; i += 4) out[i] = sHit(ramp(i), { n: i >= n / 2 && R() < 0.5 ? sc(4) : 0 });
  if (t === TF) out[0] = sHit(110); // riser o impacto de la pista FX
  return out;
}
function brk(t, n, R, sc) {
  const out = empty(n);
  if (t === TH && R() < 0.5) for (let i = 2; i < n; i += 8) out[i] = sHit(55);
  if (t === TP && R() < 0.4) out[n - 6] = sHit(70);
  if (t === TB) { out[0] = sHit(95, { n: 0 }); out[n / 2] = sHit(85, { n: sc([0, 5, 3, 4][Math.floor(R() * 4)]) }); }
  if (t === TS) [0, 6, 10, n / 2, n / 2 + 6].filter((i) => i < n).forEach((i, k) => { if (k === 0 || R() < 0.55) out[i] = sHit(90 - k * 6, { n: sc([0, 2, 4, 6][k % 4]) }); });
  if (t === TF) out[0] = sHit(100); // atmósfera o pad largo
  return out;
}

// opts: { style, seed, steps (16|32), density, root, scale, flip:{4:[slots]}, prob:true, locked:Set, prev }
export function songFamily(opts = {}) {
  const o = { style: 'techno', seed: 1, steps: 32, density: 0.5, root: 33, scale: 'minor', prob: true, flip: null, locked: null, prev: null, ...opts };
  const n = o.steps;
  const R = rng(o.seed * 97 + 13);
  const scl = SCALES[o.scale] || SCALES.minor;
  const sc = (d) => scl[((d % scl.length) + scl.length) % scl.length] + 12 * Math.floor(d / scl.length);
  const g = generate({ style: o.style, seed: o.seed, steps: 16, density: o.density, root: o.root, scale: o.scale, fill: false });
  const gAlt = generate({ style: o.style, seed: o.seed + 101, steps: 16, density: Math.min(1, o.density + 0.15), root: o.root, scale: o.scale, fill: false,
    bassStyle: ['offbeat', 'rolling', 'syncopated'][(o.seed + 1) % 3] });
  const main = g.lanes.map((l) => tile(l.steps, n));
  const alt = gAlt.lanes.map((l, t) => (t === TK ? main[TK].map((s) => (s ? { ...s } : null)) : tile(l.steps, n)));
  const tracks = [];
  for (let t = 0; t < 8; t++) {
    if (o.locked && o.locked.has(t) && o.prev) { tracks.push(o.prev[t]); continue; }
    // 1: la batería, ligera (intro); bajo, synth y FX, las notas largas del break
    const sparse = t === TB || t === TS || t === TF ? brk(t, n, R, sc) : light(t, main[t], n);
    const copyA = () => main[t].map((s) => (s ? { ...s } : null));
    const slots = [sparse, copyA(), copyA(), turn(t, main[t], n, R), fill(t, main[t], n, R), alt[t], build(t, n, R, sc), empty(n)];
    // probabilidad en golpes suaves (hats y perc): la repetición cambia sola en cada vuelta
    if (o.prob && (t === TH || t === TP)) for (const sl of [1, 2, 3, 5]) slots[sl].forEach((s) => { if (s && s.v < 80) s.p = 5; });
    // sample flip en la percusión: varios sonidos en una pista
    const fl = o.flip && o.flip[t];
    if (fl && fl.length > 1) for (const sl of [1, 2, 3, 4, 5]) { let k = 0; slots[sl].forEach((s) => { if (s) s.sl = fl[k++ % fl.length]; }); }
    tracks.push(slots);
  }
  return { steps: n, root: o.root, scale: o.scale, style: o.style, seed: o.seed, tracks };
}

// La pista FX en «intro» (patrón 1) no tiene golpes: se escribe en silencio para que marque el tiempo de la escena
const sec = (id, bars, mix, energy) => ({ id, bars, mix: mix[7] === 'l' ? mix.slice(0, 7) + '-' : mix, energy });
export const STRATEGIES = {
  dj: { sections: [
    sec('intro', 16, 'g-l-----', 0.3), sec('intro2', 8, 'g-glh---', 0.45), sec('bassin', 16, 'g-ggggh-', 0.6), sec('build', 8, 'ffbbbb-b', 0.7),
    sec('drop', 32, 'gggggggl', 1), sec('break', 16, '--l-lkkk', 0.35), sec('build', 8, 'ffbbbb-b', 0.75), sec('drop2', 16, 'aaaaaaal', 1), sec('outro', 8, 'g-gglh--', 0.4),
  ] },
  hypnotic: { sections: [
    sec('intro', 8, 'g-------', 0.25), sec('add', 8, 'g-g-----', 0.35), sec('add', 8, 'g-g-g---', 0.45), sec('add', 8, 'g-g-gg--', 0.6), sec('add', 16, 'g-gggg--', 0.7),
    sec('peak', 16, 'gggggghl', 0.85), sec('break', 8, '--l-hk--', 0.4), sec('peak', 16, 'gggggggl', 0.95), sec('sub', 8, 'g-gggg--', 0.65), sec('sub', 8, 'g-g-g---', 0.45), sec('outro', 8, 'g-------', 0.3),
  ] },
  peak: { sections: [
    sec('intro', 8, 'g-l-----', 0.35), sec('build', 8, 'ffbbbb-b', 0.65), sec('drop', 32, 'gggggggl', 1), sec('break', 16, '----lkkk', 0.35), sec('build', 4, 'ffbbbb-b', 0.85),
    sec('drop2', 32, 'aaaaaaal', 1), sec('outro', 16, 'g-ggl---', 0.4),
  ] },
  melodic: { sections: [
    sec('intro', 16, 'g-l--h--', 0.3), sec('groove', 16, 'g-ggghh-', 0.6), sec('break', 32, '----lkkk', 0.4), sec('build', 16, 'ffbbbbh-', 0.7),
    sec('drop', 32, 'gggggggl', 1), sec('outro', 16, 'g-gglh--', 0.45),
  ] },
  live: { sections: [
    sec('base', 8, 'g-l-----', 0.3), sec('groove', 8, 'g-ggg---', 0.5), sec('bassin', 8, 'g-ggggh-', 0.65), sec('full', 8, 'gggggggl', 0.9),
    sec('fullb', 8, 'aaaaaaal', 0.95), sec('break', 8, '----lkkk', 0.35), sec('build', 8, 'ffbbbb-b', 0.75), sec('drop', 8, 'gggggggl', 1),
  ] },
};
export const STRATEGY_IDS = Object.keys(STRATEGIES);

// variación de estructura: alarga o acorta secciones y cambia qué entra en cada una, sin romper la forma
export function arrange(strategyId, seed = 1, { reshuffle = 0 } = {}) {
  const st = STRATEGIES[strategyId] || STRATEGIES.dj;
  const R = rng(seed * 31 + reshuffle * 7919 + 3);
  return st.sections.map((s) => {
    let bars = s.bars;
    if (reshuffle && R() < 0.35 && bars >= 16) bars = R() < 0.5 ? bars / 2 : bars;
    if (reshuffle && R() < 0.25 && bars <= 8 && s.id !== 'build') bars *= 2;
    let mix = s.mix.split('');
    if (reshuffle) mix = mix.map((m, i) => (m === 'g' && i !== TK && R() < 0.12 ? 'h' : m === 'h' && R() < 0.2 ? 'g' : m));
    return { ...s, bars, mix: mix.join('') };
  });
}

