// core/compose.js — v4.0 · cómo se compone: todas las pistas salen de la misma idea.
// Antes cada pista sorteaba sus notas por su cuenta (y su propia progresión). Ahora una canción es:
//  1. una idea común: tipo de canción → armonía (progresión para A y para B), batería, figuras, color de los acordes;
//  2. un bombo: el bajo se escribe contra él;
//  3. un bajo escrito con frases de verdad (filas de 16 pasos con grados de la escala), que sigue la armonía;
//  4. melodías con un motivo que se repite, pregunta y responde, y cae en notas del acorde; los acordes cambian moviendo
//     las voces lo mínimo; lo que entra después busca los huecos que dejan el bajo y el bombo;
//  5. el groove B nace del A (mismo motivo o misma figura), y los finales de frase, fills y builds son de varios tipos;
//  6. (compositor 2, v4.3) un tema —un ritmo y un dibujo— que citan todas las figuras de la canción, y un oído crítico: de cada
//     parte se escriben varias versiones y se queda la que mejor encaja con lo que ya suena.
// cv: versión del compositor. Con cv 1 sale nota por nota lo de antes (canciones y códigos guardados que se recalculan).
// ESTE ARCHIVO ES EL MISMO EN LAS DOS HERRAMIENTAS (como theory.js, struct.js y duo.js): `npm test` de cada una lo comprueba.
// Es determinista: misma semilla y mismos ajustes → mismo resultado. Lo usan Canciones y Patrones; la frase de prueba de
// Escucha sigue con generatePattern (patterns.js), para que la que ya eligió cada patch no cambie.
import { SCALES, STYLES, DRUM_STYLES, DRUM_NOTES, NOTE_NAMES_ES, rng, euclid, macroLane } from './theory.js';

// ---------- utilidades ----------
export function muHash(...xs) {
  let h = 2166136261;
  for (const x of xs) { const s = String(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= 124; h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); h ^= h >>> 16;
  return h >>> 0;
}
const muMod = (a, n) => ((a % n) + n) % n;
const muPick = (r, a) => a[Math.min(a.length - 1, Math.floor(r() * a.length))];
const muVel = (v) => Math.max(1, Math.min(127, Math.round(v)));
const muSort = (ns) => ns.sort((a, b) => a.t - b.t || a.n - b.n);
const muShuffle = (r, a) => { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };

// ---------- escala y armonía ----------
const MU_REF = [0, 2, 3, 5, 7, 8, 10]; // grados de referencia para escalas que no tienen 7 notas
export function muTones(scale = 'minor', root = 0) {
  const iv = (SCALES[scale] || SCALES.minor).iv, seven = iv.length === 7;
  const near = (x) => { const o = Math.floor(x / 12), m = muMod(x, 12); let d = 99, v = 0; for (const oc of [-12, 0, 12]) for (const y of iv) { const e = Math.abs(y + oc - m); if (e < d) { d = e; v = y + oc; } } return o * 12 + v; };
  const ref = (k) => MU_REF[muMod(k, 7)] + 12 * Math.floor(k / 7);
  // nota (en semitonos desde la octava de referencia) del grado k contado desde el acorde c (0 = tónica, 5 = VI…)
  const tone = (c, k = 0) => root + (seven ? iv[muMod(c + k, 7)] + 12 * Math.floor((c + k) / 7) : near(ref(c) + ref(k)));
  return { iv, seven, root, scale, tone, has: (semi) => iv.includes(muMod(semi, 12)), ref };
}
// Progresiones por carácter, en grados (0 = i). Cada número es un compás; al final se repiten hasta llenar la frase.
export const MU_PROGS = {
  pedal: [[0]],
  lift: [[0, 0, 0, 6], [0, 0, 0, 5], [0, 0, 0, 2], [0, 0, 0, 3]],
  two: [[0, 5], [0, 3], [0, 6], [0, 2]],
  dark: [[0, 1], [0, 0, 0, 1], [0, 0, 1, 0], [0, 0, 5, 1]],
  epic: [[0, 5, 2, 6], [0, 0, 5, 6], [5, 6, 0, 0], [0, 2, 5, 6], [0, 6, 5, 6], [0, 5, 3, 6], [0, 5, 0, 6]],
  deep: [[0, 4, 5, 3], [0, 3, 5, 4], [0, 2, 3, 5], [0, 6, 3, 5], [0, 5, 3, 4], [0, 3, 0, 4]],
  house: [[0, 3], [0, 0, 3, 4], [0, 3, 6, 2], [0, 3, 0, 5], [3, 4, 0, 0]],
  bright: [[0, 5, 3, 4], [0, 4, 5, 3], [0, 0, 3, 3], [3, 4, 5, 0], [0, 2, 3, 4], [0, 3]],
};
const muFifthOk = (T, c) => (T.seven ? T.tone(c, 4) - T.tone(c, 0) === 7 : T.has(T.ref(c)));
export const muProgOk = (T, p) => p.every((c) => muFifthOk(T, c));
const muMajorish = (T) => T.seven && T.iv[2] === 4;
function muProgPool(T, moods) {
  const out = [];
  for (const m of moods) for (const p of MU_PROGS[m] || []) {
    if (m === 'dark' && T.seven && T.iv[1] !== 1) continue; // el bII solo existe en escalas con la segunda menor
    if (muProgOk(T, p) && (T.seven || p.length < 3 || p.filter((x) => x === 0).length > 2)) out.push(p);
  }
  return out.length ? out : [[0]];
}
// Todas las progresiones que caben en una escala, para elegirlas a mano (sin repetir)
export function muProgList(scale) {
  const T = muTones(scale, 0), seen = new Set(), out = [];
  for (const m of ['pedal', 'lift', 'two', 'dark', 'epic', 'deep', 'house', 'bright']) for (const p of MU_PROGS[m]) { const k = p.join('-'); if (seen.has(k) || !muProgOk(T, p)) continue; seen.add(k); out.push(k); }
  return out;
}
const MU_ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
export function muRoman(scale, c) {
  const T = muTones(scale, 0), th = T.tone(c, 2) - T.tone(c, 0), flat = c === 1 && T.tone(1, 0) === 1 ? '♭' : '';
  return flat + (th === 3 ? MU_ROMAN[c].toLowerCase() : MU_ROMAN[c]);
}
export const muProgText = (scale, p) => (new Set(p).size < 2 ? muRoman(scale, p[0]) : p.map((c) => muRoman(scale, c)).join('–'));
// «Lam ×3 – Sol»: los acordes por su nombre, sin repetir los que siguen iguales
export function muChordNames(scale, root, p) {
  const T = muTones(scale, root), runs = []; for (const c of p) { const l = runs[runs.length - 1]; if (l && l[0] === c) l[1]++; else runs.push([c, 1]); }
  return runs.map(([c, n]) => `${NOTE_NAMES_ES[muMod(T.tone(c, 0), 12)]}${T.tone(c, 2) - T.tone(c, 0) === 3 ? 'm' : ''}${n > 1 && runs.length > 1 ? ' ×' + n : ''}`).join(' – ');
}

// Color de los acordes: grados sobre la fundamental
const MU_SHAPES = { triad: [0, 2, 4], seventh: [0, 2, 4, 6], add9: [0, 2, 4, 8], sus: [0, 3, 4], ninth: [0, 2, 6, 8], open: [0, 4, 7] };
// Conducción de voces: de todas las colocaciones del acorde entre lo y hi, la que menos se mueve desde la anterior
function muVoice(T, c, shape, prev, lo, hi, oct) {
  const opts = [...new Set(shape.map((k) => T.tone(c, k)))].map((x) => { const a = []; for (let n = oct + muMod(x - T.root, 12) + T.root - 12; n <= hi; n += 12) if (n >= lo) a.push(n); return a.length ? a : [oct + x]; });
  const mid = (lo + hi) / 2; let best = null;
  const walk = (i, acc) => {
    if (i === opts.length) {
      const v = [...acc].sort((a, b) => a - b); let cost = (v[v.length - 1] - v[0]) * 0.15;
      for (let k = 1; k < v.length; k++) { const g = v[k] - v[k - 1]; if (g < 1) return; if (g < 3) cost += k === 1 ? 8 : 2; }
      if (prev && prev.length === v.length) v.forEach((x, k) => { cost += Math.abs(x - prev[k]); }); else cost += Math.abs(v.reduce((a, b) => a + b, 0) / v.length - mid);
      if (!best || cost < best.cost) best = { cost, v };
      return;
    }
    for (const n of opts[i]) walk(i + 1, [...acc, n]);
  };
  walk(0, []);
  return best ? best.v : shape.map((k) => oct + T.tone(c, k));
}

// ---------- filas escritas: 16 pasos por compás ----------
// 1–9 y T (10): grado contado desde la fundamental del acorde · s, d, q: 7.ª, 6.ª y 5.ª por debajo · o: octava grave ·
// - alarga la anterior · . silencio
const MU_TOK = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, T: 9, s: -1, d: -2, q: -3, o: -7 };
export function muRow(str) {
  const out = [];
  for (let t = 0; t < str.length; t++) {
    const ch = str[t];
    if (ch === '-') { const p = out[out.length - 1]; if (p && p.t + p.len === t) p.len++; } else if (ch !== '.') out.push({ t, k: MU_TOK[ch] ?? 0, len: 1 });
  }
  return out;
}
const muOn = (str) => { const a = new Array(str.length).fill(0); for (let i = 0; i < str.length; i++) if (!'.-'.includes(str[i])) a[i] = 1; return a; };
export function muSim(a, b) { let i = 0, u = 0; for (let k = 0; k < Math.max(a.length, b.length); k++) { i += a[k] && b[k] ? 1 : 0; u += a[k] || b[k] ? 1 : 0; } return u ? i / u : 1; }
const muCount = (str) => muOn(str).reduce((a, b) => a + b, 0);
// Una fila del grupo según la densidad pedida: con 0,5 salen todas; hacia 0, las más vacías; hacia 1, las más llenas
function muRowPick(r, pool, dens = 0.5) {
  if (Math.abs(dens - 0.5) < 0.03 || pool.length < 3) return muPick(r, pool);
  const ord = [...pool].sort((a, b) => muCount(a) - muCount(b)), w = ord.map((_, i) => Math.exp(-Math.abs(i / (ord.length - 1) - dens) * 5 * Math.abs(dens - 0.5) * 2));
  let x = r() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < ord.length; i++) { x -= w[i]; if (x <= 0) return ord[i]; }
  return ord[ord.length - 1];
}
// La respuesta de una fila: el mismo principio y otro final
function muAnswer(r, a, pool) {
  const cut = muPick(r, [8, 10, 12]);
  for (let i = 0; i < 12; i++) { const x = muPick(r, pool); const b = a.slice(0, cut) + x.slice(cut).replace(/^-+/, (m) => '.'.repeat(m.length)); if (b !== a && muCount(b.slice(cut))) return b; }
  return a;
}
// Frase de M compases con una fila y su respuesta
function muPhrase(r, a, b, M, c = null) { return M === 1 ? [a] : M === 2 ? [a, b] : muPick(r, [[a, a, a, b], [a, b, a, b], [a, b, a, c || b], [a, a, a, c || b]]); }

// ---------- bajos ----------
// dodge: se calla donde golpea el bombo · gate: duración de una nota de un paso · pairs: frases de dos compases
const MU_BASS = {
  offbeat: { oct: 36, gate: 0.55, dodge: true, pool: ['..1...1...1...1.', '..1...1...1...8.', '..1...1...1..s1.', '..1...1...8...1.', '..1..11...1..11.', '..11..1...11..1.', '..1...1..s1...1.', '..1...3...1...s.', '..1...1...5...3.', '..1...8...1...s.', '..1.s.1...1.s.1.', '..8...1...8...1.', '..1..s1...1..31.', '..1-..1-..1-..s-'] },
  rolling: { oct: 36, gate: 0.6, dodge: true, pool: ['.111.111.111.111', '.111.111.111.118', '.11s.111.11s.111', '.181.111.181.111', '.111.181.111.11s', '.113.111.113.11s', '.11..111.11..118', '..11.111..11.181', '.1s1.1s1.1s1.131', '.111.115.111.113', '.1.1.1.1.1.1.1.8', '.111.333.111.sss', '..11.11.1.11.11.', '.118.118.118.113'] },
  gallop: { oct: 36, gate: 0.55, dodge: true, pool: ['..11..11..11..18', '..11..1s..11..13', '..11..18..11..1s', '..11..33..11..ss', '..1s..11..1s..13', '..11..55..11..33', '..11..11..88..11', '..81..81..81..31', '..11..11..11..ss', '..13..11..13..1s', '..11.111..11.111', '..11..1...11..1s', '.11..11..11..113', '..1s..13..1s..15'] },
  rumble: { oct: 24, gate: 0.95, dodge: true, rumble: true, pool: ['.111.111.111.111', '..11..11..11..11', '.11..11..11..111', '.111.11..111.11.', '..1-..1-..1-..11', '.111.111.111.1ss', '..11..11..11..ss', '.11-.11-.11-.11-'] },
  pulse: { oct: 36, gate: 1.1, pool: ['1.1.1.1.1.1.1.1.', '1.1.1.1.1.1.1.8.', '1.1.8.1.1.1.8.1.', '1.1.1.1.s.s.1.1.', '1.1.1.8.1.1.1.3.', '1.1.1.1.3.3.s.s.', '1.1.1.1.1.1.s.2.', '1.1.5.1.1.1.5.3.', '1.1.1.3.1.1.1.s.', '..1.1.1...1.1.1.'] },
  octaves: { oct: 36, gate: 0.7, pool: ['1.8.1.8.1.8.1.8.', '1.8.1.8.s.7.1.8.', '1.8.1.81.8.1.8.3', '1..81..81..81..8', '1.18.1181.18.118', '1.8.1.8.3.T.s.7.', '1181118111811181', '1.8...8.1.8...81', '..8.1.8...8.1.8s', '1..8..1.8..1..8.'] },
  synco: { oct: 36, gate: 0.8, pool: ['1..1..1.1..1..1.', '1..1..1...s.1...', '1.....1..1....s.', '1..1....1..1..8.', '1..8..1...1..s..', '..1..1....1..3..', '1..1..s..s..1...', '1......1..1...8.', '1..3..1...s..1..', '1..1..8..1..s...', '1-.1..1-.1..s-..', '..1..1..1..1..3.', '1..1...1..1...s.'] },
  groove: { oct: 36, gate: 0.65, pool: ['1..1.1...31..s..', '..1..18...1.s.1.', '1.....81..3...s.', '..1.8..1..1.3.s.', '1..1..8...1..53.', '..11...8..1...s1', '1...8.1..s..1.3.', '1..8..1.3..1..s.', '..1..3..5..3..1.', '1.1..8...1.s..1.', '1..s1...1..3..8.', '1...1.3..1..s.1.', '..1.1..8..1.1..s', '1..81...s..31...'] },
  riff: { oct: 36, gate: 0.9, pool: ['1...1.3.1...4.3.', '1..1..3-..1...s-', '1.1.3.1.s.1...3.', '..1.3.1...1.5.4.', '1-..1-3-1-..s-2-', '1...3.1...5.4.3.', '1.3.1...s.1.3...', '1--1--3---1--s--', '1...8.7.5...3.2.'],
    pairs: [['1--.1-3.1--.s-1.', '1--.1-5.4--.3-2.'], ['1.1.3.1.s.1...3.', '1.1.3.5.4.3...2.'], ['1...1.3.1...4.3.', '1...1.3.1...s...'], ['1..1..3-..1...s-', '1..1..5-..4...3-'], ['..1.3.1...1.5.4.', '..1.3.1...s.1...'], ['1-..3-..1-..s-..', '1-..3-..5-4-3-2-'], ['1.8.1.7.1.5.1.3.', '1.8.1.7.1.5.4.3.'], ['1--1--1-3--3--2-', '1--1--1-s--s--2-'], ['1...5.4.3...2...', '1...5.4.3...s...'], ['1.1.1.3.1.1.1.4.', '1.1.1.3.5.4.3.s.']] },
  ebm: { oct: 36, gate: 0.5, pool: ['1181118111811181', '11.111.111.111.1', '1.11.11.1.11.11.', '11s111s111s13111', '1.111.111.111.11', '1118111811181113', '1.1.1.1.1.1.1.1.', '11811s1111811311', '1.1131.11.11s1.1', '1811181118113131', '11.811.811.811.3'] },
  sub: { oct: 36, gate: 0.97, pool: ['1-------1-------', '1-----------s---', '1---------1-----', '1-----3-s-------', '..1-----..1-----', '1---1---1---s---', '1-------s---1---', '..1---..1-----3-', '1-----1---------', '1-----------q---'] },
  pedal: { oct: 36, gate: 0.99, pool: ['1---------------', '1-------1-------', '1-----------1---', '..1-------------'] },
};
// ---------- melodías y secuencias ----------
const MU_SEQ = ['1.5.1.8.1.5.1.7.', '1151811518115181', '1.3.1.5.1.3.1.8.', '1518151715181513', '1.1.8.1.1.7.1.5.', '1315131813151317', '8.1.7.1.5.1.3.1.', '1.58.1.5.1.58.17', '5.1.8.1.5.1.9.1.', '1131151171151131', '1.8.1.9.1.8.1.5.', '1..5.1..8.1..7.1', '8181718151813121', '1.3.5.3.1.3.7.5.', '151.181.171.151.', '3.1.5.1.3.1.8.7.'];
const MU_MOTIF_R = ['x--x--x-x---x---', 'x-.x-.x-....x-x-', '..x-x-..x--x--..', 'x---..x-x---..x-', 'x-x-x---..x-x---', 'x..x..x..x..x-x-', '....x-x-x---x---', 'x--x----x--x----', 'x-----x-x-----x-', 'x.xx.x.x...x....', '......x-x-x-x---', 'x---x--x--x-x---', 'x--x--x--x------', '..x--x--x--x--x-', 'x-------x-x-x---', '...x--x--x--x---', 'x.x...x.x...x-x-', 'x----x--x-------', '..x-x-x-....x-x-', 'x--x--x--x--x-x-'];
const MU_HOOK_R = ['x.....x.........', 'x..x............', '..x.....x.......', 'x.....x...x.....', '...x..x.........', 'x..x..x.........', '......x..x......', 'x.......x..x....', '..x..x....x.....', 'x...........x.x.', '.....x..x.......', 'x..x......x.....', '..x...........x.', '...x......x..x..', 'x.x.......x.....'];
const MU_SHAPE_M = [[0, 1, 2, 1, 0], [0, 2, 4, 2, 0], [4, 3, 2, 1, 0], [4, 2, 1, 0], [0, 1, 2, 4], [0, 1, 0, -1, 0], [2, 3, 2, 1, 2], [0, 2, 0, 3, 0, 4], [0, 4, 0, 3, 0, 2], [0, 4, 3, 2, 1, 0], [0, 7, 6, 4, 2], [0, 0, 0, 1, 0], [0, 0, 2, 2, 1], [0, 2, 1, 3, 2, 4], [4, 2, 3, 1, 2, 0], [0, 3, 2, 0, -1], [2, 0, 2, 4, 2]];
const MU_SHAPE_H = [[0], [0, 1], [1, 0], [0, 2], [0, -1], [0, 1, 0], [0, 0, 1], [0, 2, 1], [0, -1, 0], [0, 4], [4, 2], [0, 3, 2], [2, 1, 0], [0, 0, 0]];
const MU_ARP_ORD = [[0, 1, 2, 3], [0, 2, 1, 3], [0, 1, 2, 1], [3, 2, 1, 0], [0, 2, 3, 1], [0, 1, 3, 2], [0, 3, 1, 2], [0, 1, 2, 3, 2, 1], [0, 2, 1], [0, 1, 2], [2, 1, 0], [0, 3, 2, 3, 1, 3], [0, 1, 0, 2, 0, 3], [0, 2, 4, 1, 3], [4, 2, 0, 3, 1], [0, 0, 2, 1, 1, 3]];
const MU_ARP_MASK = ['xxxxxxxxxxxxxxxx', 'xxxxxxxxxxxxxxxx', 'x.x.x.x.x.x.x.x.', 'xx.xx.xx.xx.xx.x', 'x.xxx.xxx.xxx.xx', 'xxx.xxx.xxx.xxx.', '.xxx.xxx.xxx.xxx', 'x..x..x.x..x..x.', 'x.xx.x.xx.xx.x.x', 'xxxx..xxxxxx..xx'];
// Células que no dividen a 16: el dibujo se desplaza sobre el compás y vuelve a empezar con la frase (polimetría)
const MU_POLY = [[0, null, 2], [0, 1, null], [0, 1, 2], [0, null, 1, 2, null], [0, 1, null, 2, null], [0, 2, 1, null, 3], [0, null, 1, null, 2, 1], [0, null, null, 2, null, 1], [0, null, 1, null, 2, null, 3], [0, 1, null, 2, 3, null, 1], [0, null, 3, null, null], [0, 0, null, 2, null, 1, null]];
const MU_STAB_R = ['x..x..x.........', '..x..x....x..x..', '...x..x....x..x.', 'x.....x..x......', '......x.......x.', '..x...x...x...x.', 'x..x......x.....', '....x..x....x..x', '..x.......x..x..', 'x..x..x...x.....', '...x......x.....', '.......x..x.....', 'x.........x..x..', '..x..x..x.......', 'x..x..x..x..x...', '.......x.......x'];
const MU_DUB_R = ['..x.............', '......x.........', '...x......x.....', '..x.......x.....', '..........x.....', '...x............', '......x.......x.', '...x..x.........', '.......x........', '..x..x..........'];
const MU_GATE_R = ['x.xx.xx.x.xx.xx.', 'xxx.xxx.xxx.xxx.', 'x.x.x.x.x.x.x.x.', 'x..x..x.x..x..x.', 'x.xxx.x.x.xxx.x.', '..xx..xx..xx..xx', 'x.xx.x.xx.xx.x.x', 'xx.x.xx.xx.x.xx.', '.x.x.x.x.x.x.x.x', 'x..xx..xx..xx..x'];
const MU_CHORD_R = ['x---------------', 'x-------x-------', 'x-----x---------', 'x--x----x-------', 'x-----------x---', 'x--x--x---------', '..x-------------', 'x-----x---x-----', 'x--x--x--x------', 'x-----------x-x-', '..x---..x---..x-'];
const MU_BELL_R = [['..........x.....', '...x............'], ['x...............', '......x...x.....'], ['......x.........', '.............x..'], ['...x......x.....', '.......x........'], ['..............x.', '......x.........'], ['x.....x.........', '..............x.'], ['.......x........', '..x......x......'], ['...x............', '...x..x.........']];
const MU_PERC_R = ['1..1..1.1..1..1.', '..1..1....1..8..', '1.....8..1......', '...1..1....8..1.', '1..8..1..1..8...', '.1..1..1..1..1..', '......1...8...1.', '1.1..8..1.1..8..', '..1...1..8....1.', '1..1...8..1..1..', '8..1..1.8..1..1.', '.......1..8.....'];

// Figuras que se pueden elegir. Las de antes conservan su id (patrones guardados). group: bass · mel · chord · tex.
export const FIGS = {
  offbeat: { ...STYLES.offbeat, group: 'bass', desc: 'Notas en el «y» de cada tiempo, entre bombo y bombo.' },
  rolling: { ...STYLES.rolling, group: 'bass', desc: 'Semicorcheas que llenan el hueco entre bombos.' },
  gallop: { label: 'Bajo al galope', oct: 36, gate: 0.55, group: 'bass', desc: 'Dos semicorcheas seguidas antes de cada bombo: empuja sin parar.' },
  rumble: { label: 'Rumble', oct: 24, gate: 0.95, group: 'bass', desc: 'Cola grave que respira detrás de cada bombo.' },
  pulse: { label: 'Bajo a corcheas', oct: 36, gate: 1.1, group: 'bass', desc: 'Pulso constante que sigue los acordes, con alguna nota de paso.' },
  octaves: { label: 'Bajo en octavas', oct: 36, gate: 0.7, group: 'bass', desc: 'Salta entre la nota y su octava.' },
  synco: { label: 'Bajo sincopado', oct: 36, gate: 0.8, group: 'bass', desc: 'Grupos de 3 pasos contra el 4/4.' },
  groove: { label: 'Bajo con groove', oct: 36, gate: 0.65, group: 'bass', desc: 'Frase con notas de paso, silencios y octavas, como en house.' },
  riff: { label: 'Riff de bajo', oct: 36, gate: 0.9, group: 'bass', desc: 'Melodía grave de dos o cuatro compases que pregunta y responde.' },
  acid: { ...STYLES.acid, group: 'bass', desc: 'Línea tipo 303: una célula que se repite, acentos cruzados y notas ligadas.' },
  ebm: { label: 'Secuencia EBM', oct: 36, gate: 0.5, group: 'bass', desc: 'Semicorcheas secas con octavas, sin tregua.' },
  sub: { ...STYLES.sub, group: 'bass', desc: 'Notas largas y graves que siguen los acordes.' },
  pedal: { label: 'Nota pedal', oct: 36, gate: 0.99, group: 'bass', desc: 'Una sola nota sostenida bajo todo lo demás.' },
  lead: { ...STYLES.lead, group: 'mel', desc: 'Frase que pregunta y responde, apoyada en las notas del acorde.' },
  hook: { label: 'Gancho corto', oct: 60, gate: 0.6, group: 'mel', desc: 'Dos o tres notas que se quedan: repetición con aire.' },
  seq: { label: 'Secuencia con pedal', oct: 48, gate: 0.55, group: 'mel', desc: 'Una nota fija y otra que se mueve por encima, en semicorcheas.' },
  arp: { ...STYLES.arp, group: 'mel', desc: 'Las notas del acorde en orden, siguiendo la progresión.' },
  poly: { label: 'Arpegio polimétrico', oct: 60, gate: 0.55, group: 'mel', desc: 'Dibujo de 3, 5, 6 o 7 pasos que se desplaza sobre el compás: hipnótico.' },
  counter: { label: 'Contramelodía', oct: 60, gate: 0.7, group: 'mel', desc: 'Contesta en los huecos que dejan el bombo y el bajo.' },
  bells: { label: 'Campanas sueltas', oct: 72, gate: 0.9, group: 'mel', desc: 'Pocas notas, altas y espaciadas.' },
  stab: { ...STYLES.stab, group: 'chord', desc: 'Acordes cortos en un ritmo sincopado.' },
  dub: { label: 'Acordes dub', oct: 48, gate: 1.4, group: 'chord', desc: 'Un acorde suelto y sus ecos, cada vez más suaves.' },
  gate: { label: 'Acordes con puerta', oct: 48, gate: 0.6, group: 'chord', desc: 'La progresión cortada en semicorcheas.' },
  chords: { ...STYLES.chords, group: 'chord', desc: 'La progresión completa; cada acorde se mueve lo mínimo hacia el siguiente.' },
  pad: { ...STYLES.pad, group: 'chord', desc: 'Acordes largos con una voz de arriba que se mueve.' },
  perc: { ...STYLES.perc, group: 'tex', desc: 'Golpes afinados en una o dos notas.' },
  drone: { ...STYLES.drone, group: 'tex' },
  random: { ...STYLES.random, group: 'tex' },
};
export const FIG_IDS = Object.keys(FIGS);
export const FIG_GROUPS = { bass: 'Bajos', mel: 'Melodías y secuencias', chord: 'Acordes', tex: 'Texturas' };
export const MU_LONG = new Set(['pad', 'chords', 'drone', 'sub', 'pedal']); // en intro y break suenan enteras
const MU_MONO = new Set([...Object.keys(MU_BASS), 'acid', 'lead', 'hook', 'seq', 'arp', 'poly', 'counter', 'bells', 'random']);

// Escribe la parte de una figura: M compases de 16 pasos. c: { r, T, H (grado del acorde de cada compás), M, kick (Set de
// pasos con bombo fuerte), busy (Set de pasos ocupados por lo que ya suena), dens, color, from (la parte A, para derivar B) }
// Devuelve { bars: [[{ t, n, d, v, slide? }]], mem } (mem: lo necesario para derivar otra parte).
function muFig(fig, c) {
  const F = FIGS[fig] || FIGS.offbeat, { r, T, H, M } = c, oct = c.octave ?? F.oct, gate = F.gate, dens = c.dens ?? 0.5;
  const B = MU_BASS[fig], ch = (i) => H[i % H.length];
  const th = c.theme && (c.from ? c.from.mem.th : r() < (c.tw ?? 1)) ? c.theme : null; // ¿cita el tema de la canción?
  const accMask = c.from?.mem.acc || (th && !B ? th.on : null) || muPick(r, [[2, 6, 10, 14], [0, 3, 6, 9, 12], [3, 7, 11, 15], [0, 6, 12], [2, 5, 10, 13], [7, 15]]);
  const V = (t, base = 92) => base + (accMask.includes(t) ? 20 : 0) + (t % 4 === 2 ? 4 : t % 2 ? -8 : 0) + Math.floor(r() * 7) - 3;
  const mem = { acc: accMask, ...(c.theme ? { th: !!th } : {}) };
  // ---- bajos escritos ----
  if (B) {
    const fr = c.from?.mem.rows; let rows;
    if (fr && r() < 0.45) { // B: la misma frase, con las notas del contratiempo a la octava o el final cambiado
      const up = (s) => [...s].map((x, i) => (x === '1' && i % 4 === (fr[0].charCodeAt(2) % 2 ? 2 : 3) ? '8' : x)).join('');
      rows = Array.from({ length: M }, (_, i) => fr[i % fr.length]); rows = fig === 'sub' || fig === 'pedal' || fig === 'rumble' ? rows.map((x) => muAnswer(r, x, B.pool)) : rows.map(up);
    } else {
      const far = fr ? B.pool.filter((x) => { const s = muSim(muOn(x), muOn(fr[0])); return x !== fr[0] && s < 0.95; }) : B.pool, pool = far.length ? far : B.pool;
      const pr = B.pairs && M > 1 && r() < 0.75 ? muPick(r, B.pairs.filter((p) => !fr || p[0] !== fr[0])) : null;
      const a = pr ? pr[0] : muRowPick(r, pool, dens), b = pr ? pr[1] : muAnswer(r, a, pool);
      rows = muPhrase(r, a, b, M, muAnswer(r, b, pool));
    }
    mem.rows = rows;
    const bars = rows.map((row, i) => {
      const c0 = ch(i) >= 4 ? ch(i) - 7 : ch(i), ns = [];
      for (const e of muRow(row)) {
        if (B.dodge && c.kick?.has(e.t)) continue;
        const d = e.len > 1 ? e.len - 1 + Math.min(1, gate) : gate;
        const v = B.rumble ? [0, 62, 80, 94][e.t % 4] + r() * 6 : V(e.t, fig === 'ebm' ? 98 : 92);
        ns.push({ t: e.t, n: oct + T.tone(c0, e.k), d, v: muVel(v) });
      }
      // nota de paso hacia el acorde siguiente
      const nx = ch((i + 1) % M) >= 4 ? ch((i + 1) % M) - 7 : ch((i + 1) % M), last = ns[ns.length - 1];
      if (last && nx !== c0 && last.t >= 14 && !MU_LONG.has(fig) && r() < 0.4) last.n = oct + T.tone(nx, r() < 0.6 ? -1 : 1);
      return ns;
    });
    return { bars: muDens(r, bars, dens, c.kick, B.dodge, (i) => oct + T.tone(ch(i) >= 4 ? ch(i) - 7 : ch(i), 0), gate), mem };
  }
  if (fig === 'acid') {
    const set = c.from?.mem.set || muPick(r, [[0, 0, 7, 2], [0, 0, -1, 7], [0, 0, 2, 3], [0, 0, 1, 7], [0, 0, 2, 4, 7], [0, 0, 7, 6, 4], [0, 0, -1, 2], [0, 7, 0, 1]]);
    const cyc = muPick(r, [3, 5, 6, 4, 7]), off = Math.floor(r() * 4), p = 0.5 + dens * 0.5;
    const cell = Array.from({ length: 8 }, (_, t) => (t === 0 || r() < p ? { k: t === 0 ? 0 : muPick(r, set), up: r() < 0.12, sl: r() < 0.3 } : null));
    const tweak = (a, n) => { const b = a.map((x) => (x ? { ...x } : null)); for (let i = 0; i < n; i++) { const k = 2 + Math.floor(r() * (b.length - 2)); b[k] = b[k] && r() < 0.35 ? null : { k: muPick(r, set), up: r() < 0.2, sl: r() < 0.4 }; } return b; };
    const a = [...cell, ...tweak(cell, 3)], b = [...a.slice(0, 8), ...tweak(a.slice(8), 4)], rows = muPhrase(r, a, b, M, [...a.slice(0, 8), ...tweak(a.slice(8), 4)]);
    mem.set = set;
    return { mem, bars: rows.map((row, i) => { const c0 = ch(i) >= 4 ? ch(i) - 7 : ch(i), ns = []; row.forEach((x, t) => { if (!x) return; const nx = row[t + 1], sl = x.sl && nx && nx.k !== x.k, ac = (t + off) % cyc === 0; ns.push({ t, n: oct + T.tone(c0, x.k) + (x.up && x.k < 5 ? 12 : 0), d: sl ? 1.05 : gate, v: ac ? 127 : muVel(88 + r() * 14), ...(sl ? { slide: true } : {}), ...(ac ? { acc: true } : {}) }); }); return ns; }) };
  }
  // ---- secuencias y golpes escritos ----
  if (fig === 'seq' || fig === 'perc') {
    const pool = fig === 'seq' ? MU_SEQ : MU_PERC_R, a0 = c.from?.mem.rows?.[0];
    const a = a0 && r() < 0.5 ? a0 : muRowPick(r, pool.filter((x) => x !== a0), dens), b = muAnswer(r, a, pool), rows = muPhrase(r, a, b, M, muAnswer(r, b, pool));
    const lift = c.from && a === a0 ? 7 : 0; mem.rows = rows; // B con la misma fila: la voz que se mueve sube una octava
    return { mem, bars: muDens(r, rows.map((row, i) => muRow(row).map((e) => ({ t: e.t, n: oct + T.tone(ch(i) >= 4 ? ch(i) - 7 : ch(i), e.k + (lift && e.k > 0 && e.k < 7 ? lift : 0)), d: e.len > 1 ? e.len - 1 + gate : gate, v: muVel(V(e.t, e.k ? 96 : 84)) }))), dens, c.kick, false, null, gate) };
  }
  // ---- arpegios ----
  if (fig === 'arp' || fig === 'poly') {
    const m0 = c.from?.mem, shape = m0?.shape || MU_SHAPES[c.color] || MU_SHAPES.triad, span = m0 ? (m0.span === 1 ? 2 : 1) : muPick(r, [1, 1, 2]);
    const cell = fig === 'poly' ? m0?.cell || muPick(r, MU_POLY) : null, ord = m0 && r() < 0.6 ? m0.ord : th && r() < 0.6 ? th.ord : muPick(r, MU_ARP_ORD);
    const mask = m0 && r() < 0.5 ? m0.mask : muRowPick(r, MU_ARP_MASK, dens), accN = muPick(r, [3, 4, 4, 5, 6, 8]);
    Object.assign(mem, { shape, span, cell, ord, mask });
    let prev = null, idx = 0; const bars = [];
    for (let i = 0; i < M; i++) {
      prev = muVoice(T, ch(i), shape, prev, oct - 5, oct + 14, oct);
      const tones = span === 2 ? [...prev, ...prev.map((x) => x + 12)] : [...prev, prev[0] + 12], ns = [];
      for (let t = 0; t < 16; t++) {
        if (cell) { const pos = i * 16 + t, k = cell[pos % cell.length]; if (k == null) continue; ns.push({ t, n: tones[k % tones.length] + (m0 && pos % (cell.length * 2) >= cell.length ? 12 : 0), d: gate, v: muVel(pos % cell.length === 0 ? 112 : 86 + r() * 10) }); continue; }
        if (mask[t] !== 'x') continue;
        ns.push({ t, n: tones[ord[idx % ord.length] % tones.length], d: mask[t + 1] === 'x' || mask.startsWith('xx') ? gate : gate * 1.6, v: muVel((th ? th.on.includes(t) : idx % accN === 0) ? 112 : 84 + r() * 12) }); idx++;
      }
      if (!cell) idx = 0;
      bars.push(ns);
    }
    return { mem, bars: muDens(r, bars, dens, null, false, null, gate) };
  }
  // ---- motivos ----
  if (fig === 'lead' || fig === 'hook' || fig === 'counter') return muMotif(fig, c, { oct, gate, dens, mem, th });
  if (fig === 'bells') {
    const a = muPick(r, MU_BELL_R), b = muPick(r, MU_BELL_R), rows = M === 1 ? [a[0]] : M === 2 ? a : [a[0], a[1], b[0], b[1]], ks = muPick(r, [[4, 8], [6, 4], [8, 7, 4], [2, 6], [4, 7], [8, 4, 6]]); let k = 0;
    if (th) rows.forEach((_, i) => { const on = th.on.filter((t) => (i % 2 ? t >= 8 : t > 0)); if (on.length) rows[i] = muRowOf([muPick(r, on)]); }); // las campanas, en golpes del tema
    if (!rows.some((x) => x.includes('x'))) rows[0] = '......x.........';
    return { mem, bars: rows.map((row, i) => muRow(row.replace(/x/g, '1')).map((e) => ({ t: e.t, n: oct + T.tone(muLow(ch(i)), ks[k++ % ks.length] - (c.from ? 2 : 0)), d: Math.min(16 - e.t, 3 + Math.floor(r() * 4)), v: muVel(74 + r() * 22) }))) };
  }
  // ---- acordes ----
  if (['stab', 'dub', 'gate', 'chords', 'pad'].includes(fig)) {
    const shape = MU_SHAPES[c.color] || MU_SHAPES.triad, pool = { stab: MU_STAB_R, dub: MU_DUB_R, gate: MU_GATE_R, chords: MU_CHORD_R, pad: ['x---------------'] }[fig], m0 = c.from?.mem;
    const a = m0 && fig !== 'pad' && r() < 0.35 ? m0.row : th && pool.length > 1 ? muNearRow(r, th, pool.filter((x) => x !== m0?.row), c) : muBestRow(r, fig === 'stab' || fig === 'dub' ? c : null, pool.filter((x) => x !== m0?.row || pool.length === 1), dens), b = fig === 'stab' || fig === 'chords' || fig === 'dub' ? muAnswer(r, a, pool) : a;
    const rows = fig === 'pad' ? Array(M).fill(a) : muPhrase(r, a, r() < 0.7 ? b : a, M, b); mem.row = a;
    const center = oct + (m0 ? 5 : 0); let prev = m0?.last || null; const bars = [];
    for (let i = 0; i < M; i++) {
      prev = muVoice(T, ch(i), shape, prev, center - 3, center + 18, oct); const ns = [];
      if (fig === 'pad') {
        const top = prev[prev.length - 1], mode = mem.padMode ||= m0 ? muPick(r, ['neigh', 'double', 'hold']) : muPick(r, ['hold', 'neigh', 'neigh', 'double']);
        const near = (n, dir) => { let x = n + dir; while (!T.has(x - T.root)) x += dir; return x; };
        prev.slice(0, mode === 'neigh' ? -1 : undefined).forEach((n, k) => ns.push({ t: 0, n, d: 16, v: muVel(88 - k * 3 + r() * 5) }));
        if (mode === 'neigh') { const cut = th ? th.cut : muPick(r, [8, 10, 12]), alt = near(top, (th ? th.dir : 1) * (i % 2 ? -1 : 1)); ns.push({ t: 0, n: top, d: cut, v: 90 }, { t: cut, n: prev.includes(alt) ? top : alt, d: 16 - cut, v: 84 }); }
        if (mode === 'double' && i % 2 === (M > 1 ? 1 : 0)) ns.push({ t: 8, n: top + 12, d: 8, v: 72 });
      } else for (const e of muRow(rows[i].replace(/x/g, '1'))) {
        const d = fig === 'stab' ? (e.len > 1 ? e.len - 0.2 : 0.35 + (accMask.includes(e.t) ? 0.5 : 0.2)) : fig === 'gate' ? 0.6 : fig === 'dub' ? gate : Math.max(0.8, e.len * 0.95), v = V(e.t, fig === 'gate' ? 84 : 94);
        prev.forEach((n, k) => ns.push({ t: e.t, n, d, v: muVel(v - k * 2) }));
        if (fig === 'dub' && !rows[i].slice(e.t + 1).includes('x')) for (const [dt, f] of [[3, 0.62], [6, 0.42], [9, 0.28]]) { const t = e.t + dt; if (t < 16 && rows[i][t] !== 'x' && !ns.some((x) => x.t === t)) prev.slice(-2).forEach((n) => ns.push({ t, n, d: 0.8, v: muVel(v * f) })); }
      }
      bars.push(ns);
    }
    mem.last = prev;
    return { mem, bars };
  }
  if (fig === 'drone') {
    const mode = muPick(r, ['root', 'fifth', 'octave', 'move', 'pulse', 'tension'].filter((x) => x !== c.from?.mem.mode)); mem.mode = mode;
    return { mem, bars: Array.from({ length: M }, (_, i) => {
      const n = (k) => oct + T.tone(muLow(ch(i)), k), ns = [];
      if (mode === 'pulse') for (let t = 0; t < 16; t += 8) ns.push({ t, n: n(0), d: 7.6, v: t ? 88 : 102 });
      else if (mode === 'move') ns.push({ t: 0, n: n(0), d: 8, v: 100 }, { t: 8, n: n(i % 2 ? -1 : 1), d: 8, v: 92 });
      else { ns.push({ t: 0, n: n(0), d: 16, v: 100 }); if (mode === 'fifth') ns.push({ t: 0, n: n(4), d: 16, v: 88 }); if (mode === 'octave') ns.push({ t: 0, n: n(7), d: 16, v: 86 }); if (mode === 'tension') ns.push({ t: 8, n: n(i % 2 ? 4 : 8), d: 8, v: 76 }); }
      return ns;
    }) };
  }
  // aleatorio en escala
  return { mem, bars: Array.from({ length: M }, () => { const ns = []; for (let t = 0; t < 16; t++) if (r() < dens) ns.push({ t, n: oct + T.tone(0, Math.floor(r() * 12)), d: gate, v: muVel(80 + r() * 36) }); return ns.length ? ns : [{ t: 0, n: oct + T.tone(0, 0), d: gate, v: 96 }]; }) };
}
const muLow = (c) => (c >= 4 ? c - 7 : c);
const muRowOf = (on) => Array.from({ length: 16 }, (_, t) => (on.includes(t) ? 'x' : '.')).join('');
// De las filas escritas, una de las que más se parecen al ritmo del tema (y menos pisan al bajo)
function muNearRow(r, th, pool, c) {
  const tm = muOn(muRowOf(th.on)), s = pool.map((x) => { const on = muOn(x), n = on.reduce((a, b) => a + b, 0) || 1; return [muSim(on, tm) - (c.busy ? (on.filter((v, t) => v && c.busy.has(t)).length / n) * 0.25 : 0) + r() * 0.22, x]; }).sort((a, b) => b[0] - a[0]);
  return s[0][1];
}
// De varias filas, la que más se acomoda a lo que ya suena: huecos de bajo y bombo, y algo en el contratiempo
function muBestRow(r, c, pool, dens) {
  if (!c || !(c.busy || c.kick)) return muRowPick(r, pool, dens);
  let best = null;
  for (let i = 0; i < 4; i++) { const x = muRowPick(r, pool, dens), on = [...muOn(x).keys()].filter((t) => muOn(x)[t]); const hit = on.filter((t) => c.busy?.has(t)).length / on.length, k = on.filter((t) => c.kick?.has(t)).length / on.length, s = -hit - k * 0.6 + r() * 0.5; if (!best || s > best.s) best = { s, x }; }
  return best.x;
}
// Densidad: por debajo de 0,5 quita las notas más débiles; por encima, añade fantasmas en los huecos
function muDens(r, bars, dens, kick, dodge, ghost, gate) {
  if (dens < 0.47) {
    const cut = (0.5 - dens) * 1.5;
    return bars.map((ns) => { const ts = [...new Set(ns.map((e) => e.t))]; const w = (t) => (t % 4 === 0 ? 0.25 : t % 2 === 0 ? 0.55 : 1); const out = new Set(ts.filter((t) => r() < cut * w(t))); if (out.size >= ts.length) out.delete(ts[0]); return ns.filter((e) => !out.has(e.t)); });
  }
  if (dens > 0.53 && ghost) return bars.map((ns, i) => { const on = new Set(); ns.forEach((e) => { for (let k = e.t; k < e.t + Math.ceil(e.d); k++) on.add(k); }); const add = []; for (let t = 1; t < 16; t++) if (!on.has(t) && !(dodge && kick?.has(t)) && r() < (dens - 0.5) * 0.9 * (t % 2 ? 1 : 0.6)) add.push({ t, n: ghost(i), d: gate * 0.8, v: muVel(58 + r() * 16) }); return muSort([...ns, ...add]); });
  return bars;
}
// Motivo: un ritmo y un dibujo que se repiten. Los apoyos (primer y tercer tiempo, notas largas y finales) caen en notas
// del acorde; el primer final queda abierto y el último cierra. De varios intentos se queda el que mejor canta.
function muMotif(fig, c, { oct, gate, dens, mem, th = null }) {
  const { r, T, H, M } = c, ch = (i) => H[i % H.length], m0 = c.from?.mem; let best = null;
  const chordSnap = (x, cd, dir = 0) => { let b = x, bd = 99; for (let k = x - 3; k <= x + 3; k++) { const q = muMod(k - cd, 7); if (![0, 2, 4].includes(q)) continue; const d = Math.abs(k - x) + (dir && Math.sign(k - x) !== dir && k !== x ? 0.5 : 0); if (d < bd) { bd = d; b = k; } } return b; };
  const free = []; if (fig === 'counter') for (let t = 0; t < 16; t++) if (!c.busy?.has(t) && !c.kick?.has(t)) free.push(t);
  const rowFrom = () => {
    if (th && fig !== 'counter') return fig === 'hook' ? th.hook : th.row;
    if (fig === 'hook') return muRowPick(r, MU_HOOK_R, dens);
    if (fig === 'counter' && free.length >= 4) { const n = Math.min(free.length, 3 + Math.round(dens * 3)), st = Math.floor(r() * free.length), p = muPick(r, [1, 2, 3]), on = new Set(); for (let i = 0, k = st; on.size < n && i < 32; i++, k += p) on.add(free[k % free.length]); return Array.from({ length: 16 }, (_, t) => (on.has(t) ? 'x' : '.')).join('').replace(/x\.(?=\.)/g, 'x-'); }
    return muRowPick(r, MU_MOTIF_R, dens);
  };
  for (let tr = 0; tr < 10; tr++) {
    const keep = m0 && r() < 0.65, row = keep ? m0.row : rowFrom(), on = muRow(row.replace(/x/g, '1')), n = on.length;
    let ct = keep ? m0.ct : th ? (fig === 'hook' ? th.hct : fig === 'counter' ? th.ct.map((x) => Math.max(...th.ct) - x) : th.ct) : muPick(r, fig === 'hook' ? MU_SHAPE_H : MU_SHAPE_M);
    if (keep) ct = r() < 0.5 ? ct.map((x) => -x + Math.max(...ct)) : ct.map((x, i) => (i % 2 ? x + 2 : x)); // B: el dibujo invertido o ensanchado
    const start = keep ? m0.start + muPick(r, [0, 2, 4]) : th && r() < 0.7 ? th.start : muPick(r, fig === 'hook' ? [0, 0, 2, 4] : [0, 2, 2, 4, 4]), follow = muPick(r, [true, false]);
    const deg = on.map((_, i) => start + (n <= ct.length ? ct[Math.round((i * (ct.length - 1)) / Math.max(1, n - 1))] : ct[i % ct.length]));
    const bar = (cd, end, alt = 0) => on.map((e, i) => {
      const last = i === n - 1; let x = deg[i] + (follow ? muLow(cd) : 0) + (alt && i >= Math.ceil(n / 2) ? alt : 0);
      if (e.t % 8 === 0 || e.len >= 3 || (last && end)) x = chordSnap(x, cd);
      if (last && end === 'open' && n > 1) x = chordSnap(x + 1, cd, 1); if (last && end === 'close' && n > 1) { const d = muMod(x - cd, 7); x -= d === 4 ? (r() < 0.5 ? 2 : 4) : 0; }
      return { t: e.t, k: x, d: e.len > 1 ? e.len - 1 + gate : gate };
    });
    const form = M === 1 ? ['a'] : M === 2 ? muPick(r, [['a', 'b'], ['a', 'b'], ['a', 'a']]) : muPick(r, [['a', 'b', 'a', 'c'], ['a', 'a', 'a', 'b'], ['a', 'b', 'a', 'b'], ['a', 'a', 'c', 'b']]);
    const alt = muPick(r, [-1, 1, 2, -2]), bars = form.map((f, i) => bar(ch(i), M === 1 ? null : i === M - 1 ? 'close' : f === 'a' ? null : 'open', f === 'b' ? alt : f === 'c' ? alt + 2 : 0));
    // puntuación: cabe la voz, saltos que se compensan, 2–6 alturas, poco encima del bajo
    const all = bars.flat().map((e) => e.k), lo = Math.min(...all), hi = Math.max(...all), dist = new Set(all).size; let s = r() * 0.8;
    s -= Math.max(0, hi - lo - 8) * 0.5; s -= Math.max(0, hi - 11) * 0.6 + Math.max(0, -3 - lo) * 0.8; s -= fig === 'hook' ? 0 : dist < 3 ? 2 : dist > 7 ? 1 : 0;
    for (const b of bars) for (let i = 1; i < b.length; i++) { const j = b[i].k - b[i - 1].k; if (Math.abs(j) > 5) s -= 0.5; if (Math.abs(j) > 3 && b[i + 1] && Math.sign(b[i + 1].k - b[i].k) === Math.sign(j)) s -= 0.5; }
    if (c.busy) s -= (on.filter((e) => c.busy.has(e.t)).length / n) * 1.5;
    if (m0 && row === m0.row && JSON.stringify(deg) === JSON.stringify(m0.deg)) s -= 5;
    if (!best || s > best.s) best = { s, bars, row, ct, start, deg };
  }
  Object.assign(mem, { row: best.row, ct: best.ct, start: best.start, deg: best.deg });
  return { mem, bars: best.bars.map((b) => b.map((e) => ({ t: e.t, n: oct + T.tone(0, e.k), d: Math.min(e.d, 16 - e.t), v: muVel((e.t % 8 === 0 ? 108 : e.d >= 2 ? 98 : 88) + r() * 8) }))) };
}

// ---------- batería: filas escritas por estilo ----------
// X acento · x normal · o medio · - fantasma. Filas de 16 (un compás) o dos de 16 separadas por | (frase de dos compases).
// K bombo · S caja, palmas o rim · H charles · P percusión o charles abierto.
const MU_DRUMS = {
  techno: { K: ['X...X...X...X...', 'X...X...X...X...', 'X...X...X...X..-', 'X...X...X..-X...', 'X...X..-X...X...', 'X...X...X...X.o.'],
    S: ['....x.......x...', '............x...', '....x.......x..-', '....x..-....x...', '.......o....x...', '....x....-..x...', '...-x.......x...', '..........o.....', '.......o........'],
    H: ['..X...X...X...X.', '..X...X...X...Xo', '-.X.-.X.-.X.-.X.', '-oX--oX--oX--oX-', '..Xo..X...Xo..X.', '..X..oX...X..oX.', 'o-X-o-X-o-X-o-X-', '..X.-.Xo..X.-.X-', '-.Xo-.X--.Xo-.X.', 'o.X.o.X.o.X.oXX.', 'ooX.ooX.ooX.ooXo'],
    P: ['...x..x....x..x.', '......x.......x.', '...x......x.....', '.x....x..x....x.', '...o..x..o....x.', 'x..x..x..x..x...', '.......x..x.....', '..o..x....o..x..', '...x..x....x....|...x..x....x.o..', '......x..x......|......x..x..x..x', '..........x..x..|...x......x..x..'] },
  rumble: { K: ['X.o-X.o-X.o-X.o-', 'X-o-X-o-X-o-X-o-', 'X..oX..oX..oX..o', 'X.--X.--X.--X.-o', 'X.o.X.o.X.o.X.oo', 'X..-X.o-X..-X.o-', 'X.-oX.--X.-oX.-o'],
    S: ['................', '............o...', '....o.......o...', '.......-.......-', '..........o.....', '......-.....x...'],
    H: ['..X...X...X...X.', '-.X.-.X.-.X.-.X.', 'ooXoooXoooXoooXo', '--X---X---X---X-', '..X...Xo..X...X-', '-oX--oX--oX--oX-', '..x.......x.....', '-.Xo-.X.-.X.-.Xo'],
    P: ['......x.........', '...o......x....o', '..x.......x.....', '.......x.......o', '...x..o....x..o.', '..............x.|......x.........', '...x............|..........x..x..', '.......x..x.....|.......x......o.'] },
  tribal: { K: ['X...X...X...X...', 'X...X...X...X.o.', 'X..oX...X..oX...', 'X...X..oX...X...'],
    S: ['...x..x....x..x.', '..x..x....x..x..', '.x..x..x.x..x...', '...x.o.x...x.o.x', '......x..x....x.', '...x..x..x..x..x', '..x...x.x...x..x'],
    H: ['..X...X...X...X.', 'xoXoxoXoxoXoxoXo', '-.X--.X--.X--.X-', 'o.Xoo.Xoo.Xoo.Xo', '--Xo--Xo--Xo--Xo', '..Xo..X...Xo..X.'],
    P: ['x..x..x...x..x..', '..x...xo..x...xo', '.xx..x...xx..x..', 'x.o.x..ox.o.x..o', '...x..xx...x....|...x..xx..x.x.x.', 'x..x..x.........|..x..x..x.x.x...', '......x...x..x.x|......x.x....x..', '..xx......x.x...|..xx..x...x.x..x'] },
  minimal: { K: ['X...X...X...X...', 'X...X...X...X..-', 'X...X.-.X...X...', 'X...X...X...X.-.'],
    S: ['............o...', '....o.......o...', '...o......o.....', '......o......o..', '.......o........', '..........o..o..', '...-..o.....-..o', '.......o......o.'],
    H: ['..x...x...x...x.', '..x...x-..x...x-', '..x-..x...x-..x.', '......x...x.....', '..x.....-.x..-..', '-.x.-.x.-.x.-.x.', '..x..-x...x.-.x.', '...-..x....-..x.'],
    P: ['.......o........', '..o....o.....o..', '.o.......o..o...', '...o.....o....o.', '...o............|.......o..o.....', '.....o....o.....|..o..........o.o', '..........o.....|.....o.......o..', '......o..o......|......o..o...o..', '.o..o...........|.o..o....o......'] },
  dub: { K: ['X...X...X...X...', 'x...x...x...x...', 'X...X...X...X.-.'],
    S: ['....o.......o...', '............o...', '................', '.......-....o...', '..........-.....', '....o.....-.o...'],
    H: ['..x...x...x...x.', '..o-..o-..o-..o-', '-.o--.o--.o--.o-', '..x...x...x...x-', '..o...o..-o...o.', '-.x.-.x.-.x.-.x-', '..x..-x...x..-x.'],
    P: ['...o......o.....', '......o.......o.', '.......o........', '..........o..o..', '...o............|..........o.....', '......o....o....|......o.........', '.......o........|.......o..o.....'] },
  house: { K: ['X...X...X...X...', 'X...X...X...X...', 'X...X...X...X..-', 'X...X...X..-X...'],
    S: ['....X.......X...', '....X.......X..-', '....X..-....X...', '....X.......X.-.', '....X....-..X..-', '....X..-.-..X...'],
    H: ['x-o-x-o-x-o-x-o-', 'xoxoxoxoxoxoxoxo', 'o-.-o-.-o-.-o-.-', 'x..ox..ox..ox..o', '.o.o.o.o.o.o.o.o', 'x.oox.oox.oox.oo', 'o..oo..oo..oo.oo', 'x-.ox-.ox-.ox-oo'],
    P: ['..X...X...X...X.', '..X...X...X...Xo', '..X...X...X..oX.', '..X...X..oX...X.', '..X....X..X...X.', '..X..oX...X..oX.'] },
  techhouse: { K: ['X...X...X...X...', 'X...X...X...X.o.', 'X...X..oX...X...', 'X...X...X...X..o'],
    S: ['....X.......X...', '....X..o....X...', '....X.......X.oo', '....X..-.o..X...', '.o..X.......X...', '....X.o.....X..o'],
    H: ['..X...X...X...X.', '-oX--oX--oX--oX-', 'o.X.o.X.o.X.o.X.', '..X-.oX-..X-.oX-', 'o-Xoo-X-o-Xoo-X-', '.oX..oX..oX..oXo'],
    P: ['x..x..x...x..x..', '.x.x..x..x.x..x.', '...x.xx....x.x..', 'x.x..x.x..x..x..', '..xx...x..xx...x', '...x.x.x....x...|...x.x.x..x.x.xx', '.x..x..x.x......|.x..x..x.x..x.x.', '..x..x.o..x.....|..x..x.o..x.x..x', 'x..x...x..x.x...|x..x...x..x..xx.'] },
  trance: { K: ['X...X...X...X...', 'X...X...X...X...', 'X...X...X...X.-.'],
    S: ['....X.......X...', '....x.......x...', '....X.......X..-', '....X.......X.oo'],
    H: ['..X...X...X...X.', 'o.X.o.X.o.X.o.X.', 'ooXoooXoooXoooXo', '--X---X---X---X-', 'o-X-o-X-o-X-o-Xo', '.oX..oX..oX..oX.'],
    P: ['.o.o.o.o.o.o.o.o', 'x.o.x.o.x.o.x.o.', '...o..o....o..o.', '..............x.', 'x-o-x-o-x-o-x-o-', '..o..o..o..o..o.', '......o.......o.'] },
  electro: { K: ['X.....X...X.....', 'X..X..X....X....', 'X......X..X.....', 'X..X......X..X..', 'X.....X.X.....X.', 'X.X....X..X.....', 'X..X...X..X.....', 'X.........X.X...', 'X.....X...X...X.|X.....X..X.X....'],
    S: ['....X.......X...', '....X..-....X...', '....X.......X..o', '....X....-..X.-.', '....X.......X...'],
    H: ['o.x.o.x.o.x.o.x.', 'xoxoxoxoxoxoxoxo', 'x.oxx.oxx.oxx.ox', 'xxoxxxoxxxoxxxox', 'x.xx.xx.x.xx.xx.', 'xooxoxooxooxoxoo', '..X...X...X...X.', 'x.xox.xox.xox.xx'],
    P: ['..x..x....x..x..', '...x..x..x..x...', '......x..x......', 'x..x..x.x..x..x.', '.......x.......x', '..x.x.....x..x..|..x.x..x..x.....', '...............x|......x..x..x...'] },
  breakbeat: { K: ['X.........X.....', 'X.X.......XX....', 'X..X......X.....', 'X......X..X.....', 'X.X....X..X.....', 'X.....X...X..X..', 'X.X.......X.....|X.X....X..X..X..', 'X..X......X.....|X......X..X.X...'],
    S: ['....X.......X...', '....X..-.-..X..-', '....X..o....X...', '....X..-.o..X.-.', '....X....-..X..o', '....X..-.-..X...|....X..-.-....X.', '.-..X..-.o..X...'],
    H: ['x.o.x.o.x.o.x.o.', 'x.x.x.x.x.x.x.x.', 'xoxox.xoxoxox.xo', 'x.oox.oox.oox.oo', '..x...x...x...x.', 'x.x-x.x-x.x-x.x-', 'x.oxx.o.x.oxx.o.'],
    P: ['..............x.', '......x.........', '...o..o.......o.', '................|..........x...x.', '.......o........|......x......o..', '..x......x......|..x......x..x...'] },
  broken: { K: ['X.....X...X...X.', 'X..X..X...X.....', 'X..X......X..X..', 'X.....X..X....X.', 'X...X..X..X.....', 'X..X...X...X..X.', 'X.....X.....X..X', 'X.....X...X.....|X..X..X...X...X.', 'X...X..X...X....|X...X..X..X..X..'],
    S: ['....x.......x...', '............x...', '.......x........', '....x......x....', '..........x.....', '....x..-....x..-', '........x.......', '.......x......x.'],
    H: ['..X...X...X...X.', 'ooXoooXoooXoooXo', '.o.o.o.o.o.o.o.o', 'o..o..o.o..o..o.', '--X--oX---X--oX-', 'x.oox.oox.oox.oo', '-o-X-o-X-o-X-o-X'],
    P: ['...x..x....x..x.', '.x..x..x..x..x..', '..x....x..x.....', '...x......x..x..|......x..x......', '......x....x....|...x..x.......x.', 'x..x......x..x..', '.....x..x....x..'] },
  industrial: { K: ['X...X...X...X...', 'X...X...X...X.X.', 'X.o.X.o.X.o.X.o.', 'X...X...X..xX...', 'X..xX..xX..xX..x', 'X.xxX...X.xxX...', 'X...X..xX...X.xx'],
    S: ['....X.......X...', '....X.......X.x.', '....X..x....X...', '....X...o...X..o', '....X.......X.xx', '............X...'],
    H: ['x.X.x.X.x.X.x.X.', 'ooXoooXoooXoooXo', 'XoxoXoxoXoxoXoxo', '..X...X...X...X.', 'xxX.xxX.xxX.xxX.', 'o.XXo.X.o.XXo.X.'],
    P: ['x..x..x..x..x.x.', '...x...x...x..x.', '.x..x..x..x..x..', 'x..x..x.x.......|x..x..x.x..x.x.x', '..x..xx...x..xx.', '......x......x.x|......x..x..x.x.', '...xx.....x.xx..'] },
  ebm: { K: ['X...X...X...X...', 'X...X...X.X.X...', 'X...X...X...X.X.', 'X...X..xX...X...'],
    S: ['....X.......X...', '....X.......X.x.', '....X..x....X..x', '....X.......XxXx', '....X.......X..x'],
    H: ['x.x.x.x.x.x.x.x.', 'XoxoXoxoXoxoXoxo', '..X...X...X...X.', 'x.X.x.X.x.X.x.X.', 'xoXoxoXoxoXoxoXo'],
    P: ['......x.......x.', '..x..x....x..x..', 'x.....x..x......', '...x.......x....', '..........x.x...|......x...x.x.x.'] },
  halftime: { K: ['X.........o.....', 'X..X......X.....', 'X.....X.........', 'X..........X....', 'X.o.......X..o..', 'X......X..X.....', 'X.........X..X..', 'X..X............|X.....X...X.....'],
    S: ['........X.......', '........X......-', '........X..-..-.', '...-....X.......', '........X.....o.'],
    H: ['x.o.x.o.x.o.x.o.', 'xooxooxoxooxooxo', 'x.x.x.xxx.x.x.x.', 'x..x..x.x..x..x.', '..x...x...x...x.', 'x.oox.o.x.oox.oo', 'x-o-x-oox-o-x-o-'],
    P: ['......o.........', '...o......o.....', '..............o.|......o....o....', '.....o......o..o', '...o..o.........|...........o..o.'] },
  garage: { K: ['X.........X.....', 'X......X..X.....', 'X..X......X.....', 'X.....X...X.....', 'X.........X..X..', 'X......X..X.....|X..X...X..X.....'],
    S: ['....X.......X...', '....X..-....X...', '....X.......X.-.', '....X..-.-..X..-', '....X.......X..o'],
    H: ['..xo..xo..xo..xo', '.ox..ox..ox..ox.', 'o.xo.ox.o.xo.ox.', '..x..ox...x..ox.', 'o.xoo.x.o.xoo.xo', '..xo.ox...xo.ox.'],
    P: ['...x......x..x..', '.......x......x.', '.x.....x...x....', '...x............|.......x..x..x..', '......x..x......|...x......x.....'] },
  euclid: { euclid: true },
};
// Estilos de batería que se pueden elegir (los de antes conservan su id)
export const DRUMS = {
  techno: { ...DRUM_STYLES.techno, desc: 'Bombo a negras, charles en contratiempo y percusión sincopada.' },
  rumble: { ...DRUM_STYLES.rumble, desc: 'Bombo con su cola grave en semicorcheas, charles con acento y mucho espacio.' },
  tribal: { label: 'Tribal', tempo: 130, desc: 'Congas y toms que dialogan sobre el 4/4, en frases de dos compases.' },
  minimal: { ...DRUM_STYLES.minimal, desc: 'Bombo seco, rimshots y clics escasos: el aire hace el groove.' },
  dub: { label: 'Dub techno', tempo: 122, desc: 'Bombo redondo, charles suaves y golpes sueltos para el eco.' },
  house: { ...DRUM_STYLES.house, desc: 'Palmas en 2 y 4, charles en semicorcheas y abierto en contratiempo.' },
  techhouse: { label: 'Tech house', tempo: 126, desc: 'Palmas firmes y bongos con frases que preguntan y responden.' },
  trance: { label: 'Progresivo / trance', tempo: 130, desc: 'Bombo recto, palmas en 2 y 4 y charles que empujan.' },
  electro: { ...DRUM_STYLES.electro, desc: 'Bombo sincopado, caja en 2 y 4 y charles en semicorcheas.' },
  breakbeat: { ...DRUM_STYLES.breakbeat, desc: 'Bombo roto, caja en 2 y 4 con fantasmas y frases de dos compases.' },
  broken: { label: 'Techno roto', tempo: 132, desc: 'Bombos fuera de sitio y mucho contratiempo: techno sin el 4/4.' },
  industrial: { ...DRUM_STYLES.industrial, desc: 'Bombo martilleante, caja pesada y percusión metálica.' },
  ebm: { label: 'EBM', tempo: 122, desc: 'Marcial y seco: bombo, caja y charles a corcheas.' },
  halftime: { ...DRUM_STYLES.halftime, desc: 'Caja en el 3 y bombo disperso: sensación lenta.' },
  garage: { label: 'Garage / 2-step', tempo: 132, desc: 'Bombo que se salta tiempos y charles con balanceo.' },
  euclid: DRUM_STYLES.euclid,
};
export const DRUM_IDS = Object.keys(DRUMS);
const MU_HIT = { X: 120, x: 104, o: 84, '-': 54 };
const MU_LKEY = ['K', 'S', 'H', 'P'];
// Una fila → compases de golpes [{ t, v }]
function muHits(row, r, hum = 0.1) { return row.split('|').map((b) => [...b].map((ch, t) => (MU_HIT[ch] ? { t, v: muVel(MU_HIT[ch] + (r() - 0.5) * 80 * hum) } : null)).filter(Boolean)); }
// Fila de un carril. ctx: filas ya elegidas (bombo, caja), para que la percusión no caiga siempre encima; not: fila que evitar
function muDrumRow(style, lane, r, dens, { over = null, not = null } = {}) {
  const st = MU_DRUMS[style] || MU_DRUMS.techno;
  if (st.euclid) {
    const k = [4, 2 + Math.floor(r() * 2), 5 + Math.floor(r() * 6 * (0.5 + dens)), 3 + Math.floor(r() * 5 * (0.5 + dens))][lane], rot = lane === 0 ? 3 : Math.floor(r() * 16);
    const e = euclid(Math.min(15, k), 16, rot); let a = e.map((x, i) => (x ? (lane === 2 && i % 2 ? 'o' : 'x') : '.')).join(''); if (lane === 0 && a[0] === '.') a = 'X' + a.slice(1);
    return a;
  }
  let pool = st[MU_LKEY[lane]]; if (not && pool.length > 1) pool = pool.filter((x) => x !== not);
  let best = null;
  for (let i = 0; i < (over ? 4 : 1); i++) {
    const x = muRowPick(r, pool, dens), a = muOn(x.split('|')[0]), n = a.reduce((p, q) => p + q, 0) || 1;
    const s = over ? -(a.reduce((p, q, t) => p + (q && over[t] ? 1 : 0), 0) / n) * 0.5 + r() * 0.9 : 0;
    if (!best || s > best.s) best = { s, x };
  }
  return best.x;
}
// Finales de sección: qué hace la batería en los últimos pasos. Se elige uno por canción.
export const MU_FILLS = ['roll', 'stop', 'triplet', 'kicks', 'toms', 'hats', 'half', 'stutter'];
function muDrumFill(kind, lane, bar) {
  const cut = (a) => bar.filter((e) => e.t < a), h = (t, v) => ({ t, v });
  switch (kind) {
    case 'roll': return lane === 1 ? [...cut(12), h(12, 62), h(13, 78), h(14, 96), h(15, 116)] : lane === 0 ? cut(14) : lane === 2 ? cut(12) : bar;
    case 'stop': return lane === 3 ? [...cut(12), h(12, 112)] : cut(12);
    case 'triplet': return lane === 1 ? [...cut(7), h(7, 92), h(10, 104), h(13, 118)] : lane === 0 ? cut(13) : lane === 2 ? cut(14) : bar;
    case 'kicks': return lane === 0 ? [...cut(12), h(12, 118), h(14, 108), h(15, 118)] : lane === 3 ? cut(10) : bar;
    case 'toms': return lane === 3 ? [...cut(8), h(8, 96), h(10, 88), h(11, 102), h(13, 98), h(14, 112), h(15, 120)] : lane === 0 ? cut(12) : bar;
    case 'hats': return lane === 2 ? [...cut(8), ...[8, 9, 10, 11, 12, 13, 14, 15].map((t, i) => h(t, 62 + i * 8))] : lane === 0 ? cut(14) : lane === 1 ? [...cut(14), h(15, 112)] : cut(12);
    case 'half': return lane === 0 ? cut(8) : lane === 1 ? [...cut(8), h(12, 120)] : lane === 2 ? cut(8) : [...cut(8), h(8, 110), h(14, 84)];
    default: return lane === 0 ? [...cut(8), h(8, 120), h(11, 110), h(12, 118), h(14, 112), h(15, 120)] : lane === 1 ? [...cut(8), h(10, 96), h(13, 108)] : cut(12); // stutter
  }
}
export const MU_BUILDS = ['roll', 'cross', 'claps', 'kickout'];
const MU_BUILDS2 = ['roll', 'cross', 'claps', 'kickout', 'cut', 'cut', 'half']; // cut: cada vuelta calla en el último tiempo · half: en los dos últimos pasos
// Subidas: tensión (patrón 1 de la caja) y build (patrón 7). El golpe no baja al empezar cada vuelta: crece por densidad.
function muDrumBuild(kind, lane, N, r) {
  if (kind === 'cut' || kind === 'half') return muDrumBuild(kind === 'cut' ? 'roll' : 'cross', lane, N, r).filter((e) => e.t < N - (kind === 'cut' ? 4 : 2)); // v4.3: el redoble para justo antes de volver
  const out = [], put = (t, v) => out.push({ t, v: muVel(v) });
  if (lane === 0) { if (kind === 'kickout') for (let t = 0; t < N; t += 8) put(t, 112); else if (kind === 'claps') for (let t = 0; t < N; t += 2) put(t, t % 4 ? 96 : 118); else for (let t = 0; t < N; t += 4) if (t < N - 4 || kind === 'roll') put(t, 118); }
  if (lane === 1) for (let t = 0; t < N; t++) { if (kind === 'cross' ? t % 3 === 0 || t >= N - 4 : kind === 'claps' ? t % 2 === 0 : true) put(t, (t % 4 === 0 ? 108 : t % 2 ? 78 : 94) + (t / N) * 14); }
  if (lane === 2) for (let t = 0; t < N; t++) if (kind !== 'kickout' || t % 2 === 0) put(t, (t % 4 === 2 ? 106 : 70) + (t / N) * 16);
  if (lane === 3) for (let t = 0; t < N; t++) if (kind === 'cross' ? t % 5 === 2 : t % 4 === 2) put(t, 92 + (t / N) * 18);
  return out;
}

// ---------- tipos de canción ----------
// Cada tipo reúne lo que va bien junto: tempo, escalas, baterías, figuras, armonía, color, frase y estructuras.
// Las listas con algo repetido lo hacen más probable.
export const KINDS = {
  hypnotic: { label: 'Hipnótico', tempo: 132, swing: [50, 52], scales: ['minor', 'phrygian', 'dorian'], drums: ['techno', 'techno', 'tribal', 'minimal', 'rumble'], bass: ['rolling', 'offbeat', 'synco', 'pulse', 'pedal'], lead: ['poly', 'poly', 'hook', 'seq', 'perc', 'bells'], pad: ['drone', 'pad'], fx: ['drone'], harm: ['pedal', 'pedal', 'pedal', 'lift'], color: ['open', 'sus', 'triad'], phrase: [1, 2, 2], strat: ['hypnotic', 'waves', 'tool'],
    desc: 'Una célula que da vueltas sobre sí misma. Pocas notas, polimetría y cambios lentos.' },
  dark: { label: 'Oscuro', tempo: 134, swing: [50], scales: ['phrygian', 'minor', 'phrygian', 'harmonic'], drums: ['rumble', 'rumble', 'techno', 'broken', 'industrial'], bass: ['rumble', 'rolling', 'gallop', 'pedal', 'synco'], lead: ['hook', 'hook', 'stab', 'seq', 'perc'], pad: ['drone', 'pad'], fx: ['drone'], harm: ['pedal', 'dark', 'dark', 'lift'], color: ['open', 'triad', 'sus'], phrase: [2, 2, 1], strat: ['dj', 'hypnotic', 'journey'],
    desc: 'Grave, espacioso y tenso: rumble, ganchos de dos notas y la segunda menor.' },
  melodic: { label: 'Melódico', tempo: 124, swing: [50, 51], scales: ['minor', 'minor', 'dorian'], drums: ['trance', 'techno', 'minimal', 'techhouse'], bass: ['riff', 'riff', 'pulse', 'offbeat', 'octaves'], lead: ['arp', 'seq', 'lead', 'lead', 'poly'], pad: ['pad', 'chords'], fx: ['bells', 'drone'], harm: ['epic', 'epic', 'deep', 'two'], color: ['triad', 'add9', 'seventh'], phrase: [4], strat: ['melodic', 'journey', 'calm', 'double'],
    desc: 'Cuatro acordes que avanzan, riff de bajo y un arpegio o un motivo que los sigue.' },
  peak: { label: 'Peak time', tempo: 134, swing: [50], scales: ['minor', 'phrygian', 'harmonic'], drums: ['techno', 'industrial', 'trance', 'rumble'], bass: ['gallop', 'rolling', 'offbeat', 'ebm'], lead: ['stab', 'gate', 'hook', 'seq', 'arp'], pad: ['pad'], fx: ['drone'], harm: ['lift', 'pedal', 'two', 'epic'], color: ['triad', 'open'], phrase: [2, 4], strat: ['peak', 'dj', 'double'],
    desc: 'Directo y con empuje: bajo al galope, stabs y drops pronto.' },
  minimal: { label: 'Minimal', tempo: 126, swing: [53, 56, 58], scales: ['minor', 'dorian', 'pentaMinor'], drums: ['minimal', 'minimal', 'techhouse', 'dub'], bass: ['groove', 'synco', 'offbeat', 'groove'], lead: ['hook', 'bells', 'counter', 'perc', 'dub'], pad: ['pad', 'drone'], fx: ['bells', 'drone'], harm: ['pedal', 'pedal', 'lift'], color: ['seventh', 'sus'], phrase: [2, 2, 4], strat: ['waves', 'tool', 'hypnotic'],
    desc: 'Aire y balanceo: bajo con notas de paso y golpes pequeños que se contestan.' },
  dub: { label: 'Dub techno', tempo: 122, swing: [50, 53], scales: ['minor', 'dorian'], drums: ['dub', 'dub', 'minimal', 'techno'], bass: ['sub', 'synco', 'offbeat', 'sub'], lead: ['dub', 'dub', 'dub', 'pad'], pad: ['pad', 'drone'], fx: ['drone', 'bells'], harm: ['pedal', 'two', 'lift'], color: ['ninth', 'seventh', 'add9'], phrase: [2, 4], strat: ['waves', 'calm', 'hypnotic'],
    desc: 'Un acorde, su eco y un grave redondo. Todo flota.' },
  acid: { label: 'Acid', tempo: 132, swing: [50, 52], scales: ['minor', 'phrygian', 'blues'], drums: ['techno', 'house', 'techno', 'broken'], bass: ['acid'], lead: ['stab', 'hook', 'perc', 'acid'], pad: ['drone', 'pad'], fx: ['drone'], harm: ['pedal', 'pedal', 'lift'], color: ['triad', 'seventh'], phrase: [1, 2], strat: ['hypnotic', 'journey', 'peak'],
    desc: 'La línea de bajo manda: acentos cruzados, ligados y el resto a su servicio.' },
  house: { label: 'House', tempo: 125, swing: [54, 56, 58], scales: ['dorian', 'minor', 'minor'], drums: ['house', 'techhouse', 'techhouse', 'garage'], bass: ['groove', 'groove', 'offbeat', 'octaves', 'synco'], lead: ['stab', 'stab', 'chords', 'counter', 'hook'], pad: ['pad', 'chords'], fx: ['bells'], harm: ['house', 'two', 'pedal', 'deep'], color: ['seventh', 'seventh', 'ninth'], phrase: [2, 4], strat: ['verse', 'dj', 'tool'],
    desc: 'Bajo que camina, acordes con séptima a contratiempo y bongos.' },
  progressive: { label: 'Progresivo', tempo: 130, swing: [50], scales: ['minor', 'minor', 'harmonic'], drums: ['trance', 'trance', 'techno'], bass: ['rolling', 'gallop', 'offbeat', 'pulse'], lead: ['gate', 'arp', 'arp', 'lead'], pad: ['pad', 'chords'], fx: ['bells', 'drone'], harm: ['epic', 'deep', 'epic'], color: ['triad', 'add9', 'sus'], phrase: [4], strat: ['melodic', 'calm', 'journey'],
    desc: 'Armonía que sube, acordes con puerta y una melodía para el break.' },
  electro: { label: 'Electro', tempo: 128, swing: [50, 53], scales: ['minor', 'phrygian', 'harmonic'], drums: ['electro', 'electro', 'broken'], bass: ['synco', 'acid', 'octaves', 'riff'], lead: ['arp', 'hook', 'lead', 'seq'], pad: ['pad', 'drone'], fx: ['bells', 'drone'], harm: ['pedal', 'two', 'dark', 'lift'], color: ['triad', 'open', 'seventh'], phrase: [2, 4], strat: ['verse', 'dj', 'double'],
    desc: 'Bombo roto, caja en su sitio y secuencias frías.' },
  industrial: { label: 'Industrial / EBM', tempo: 126, swing: [50], scales: ['phrygian', 'minor', 'harmonic'], drums: ['industrial', 'ebm', 'ebm', 'techno'], bass: ['ebm', 'ebm', 'gallop', 'pulse'], lead: ['hook', 'stab', 'perc', 'seq'], pad: ['drone', 'pad'], fx: ['drone'], harm: ['pedal', 'dark', 'two'], color: ['open', 'triad'], phrase: [1, 2], strat: ['peak', 'verse', 'dj'],
    desc: 'Secuencia de bajo en octavas, golpes metálicos y pulso marcial.' },
  breaks: { label: 'Breakbeat', tempo: 132, swing: [50, 54], scales: ['minor', 'dorian'], drums: ['breakbeat', 'breakbeat', 'broken', 'garage'], bass: ['synco', 'sub', 'acid', 'riff'], lead: ['chords', 'stab', 'lead', 'arp'], pad: ['pad', 'chords'], fx: ['bells'], harm: ['deep', 'epic', 'two', 'house'], color: ['seventh', 'add9', 'triad'], phrase: [2, 4], strat: ['verse', 'calm', 'double'],
    desc: 'Batería de dos compases, graves largos y acordes emotivos.' },
  slow: { label: 'Lento', tempo: 104, swing: [50, 54, 57], scales: ['minor', 'dorian', 'phrygian'], drums: ['halftime', 'dub', 'tribal', 'house'], bass: ['sub', 'riff', 'synco', 'pulse'], lead: ['lead', 'arp', 'seq', 'bells', 'pad'], pad: ['pad'], fx: ['bells', 'drone'], harm: ['epic', 'deep', 'two', 'dark'], color: ['add9', 'seventh', 'sus'], phrase: [4, 2], strat: ['calm', 'journey', 'verse'],
    desc: 'A medio tiempo: espacio para la melodía y las texturas.' },
};
export const KIND_IDS = Object.keys(KINDS);

// ---------- la idea de la canción ----------
// o: { kind, seed, root, scale, steps, harm ('auto' | '0-5-2-6'), phrase ('auto' | 1 | 2 | 4), style ('auto' | batería), figs: {0: fig…} }
export function songIdea(o) {
  // cada decisión tiene su propio azar: elegir otra armonía no cambia las figuras ni la batería, y al revés
  const K = KINDS[o.kind] || KINDS.hypnotic, own = (k) => rng(muHash('idea-' + k, o.kind, o.seed)), r = own('arm'), T = muTones(o.scale, o.root), pb = (o.steps || 16) / 16;
  let phrase = [1, 2, 4].includes(+o.phrase) ? +o.phrase : muPick(r, K.phrase), P = null;
  const moods = muMajorish(T) ? ['bright', 'bright', 'pedal'] : K.harm, mood = muPick(r, moods), auto = muPick(r, muProgPool(T, [mood]));
  if (o.harm && o.harm !== 'auto') { const x = String(o.harm).split('-').map(Number); if (x.every((c) => c >= 0 && c < 7) && muProgOk(T, x)) P = x; }
  if (!P) P = auto;
  // la frase tiene que caber: una progresión de cuatro acordes pide cuatro compases
  if (P.length > phrase) { if (+o.phrase && !(o.harm && o.harm !== 'auto')) P = muShorten(P, phrase); else phrase = P.length; }
  const H = P.length === 1 ? Array(phrase).fill(P[0]) : P.length === 2 && phrase === 4 ? (r() < 0.6 ? [P[0], P[0], P[1], P[1]] : [P[0], P[1], P[0], P[1]]) : [...P];
  // armonía de B: si A no se mueve, B sí; si A se mueve, B empieza en otro acorde
  const alts = muProgPool(T, muMajorish(T) ? ['bright', 'two'] : K.harm.includes('dark') ? ['dark', 'two', 'lift'] : ['two', 'epic', 'deep', 'lift']).filter((p) => p.join() !== P.join());
  const nb = 2 * pb, pB = alts.length ? muPick(r, alts) : P, HB = P.length === 1 && (K.harm.filter((x) => x === 'pedal').length > 1 || r() < 0.4) && r() < 0.6 ? Array(nb).fill(P[0]) : (pB.length > nb ? [pB[0], pB.find((x) => x !== pB[0]) ?? pB[0]] : pB);
  const figs = [K.bass, K.lead, K.pad, K.fx].map((list, i) => muPick(own('fig' + i), list));
  if (figs[0] === 'acid' && figs[1] === 'acid') figs[1] = 'hook';
  const style = o.style && o.style !== 'auto' && DRUMS[o.style] ? o.style : muPick(own('bat'), K.drums);
  const two = o.cv === 1 ? {} : { cv: 2, theme: muTheme(o), cut: muPick(own('corte'), ['silence', 'silence', 'fill', 'hook', 'bass']) };
  return { kind: o.kind, prog: P, H, HB, M: phrase, figs: figs.map((f, i) => (o.figs?.[i] && FIGS[o.figs[i]] ? o.figs[i] : f)), style, color: muPick(own('col'), K.color), swing: muPick(own('sw'), K.swing), pedalBass: P.length > 1 && own('ped')() < 0.18, fill: muPick(own('fill'), MU_FILLS), build: muPick(own('bld'), o.cv === 1 ? MU_BUILDS : MU_BUILDS2), ...two };
}
// ---------- el tema (compositor 2) ----------
// Un ritmo y un dibujo propios de cada canción. El motivo lo toca entero, el gancho sus primeros golpes, los stabs y los acordes
// caen donde él, el arpegio sigue su dibujo y lo acentúa, y la voz de arriba del pad cambia en su nota larga. Así la intro, el
// break y el drop suenan a la misma canción aunque la figura sea otra.
export function muTheme(o) {
  const K = KINDS[o.kind] || KINDS.hypnotic, r = rng(muHash('idea-tema', o.kind, o.seed)), few = K.phrase[0] < 4; let best = null;
  for (let i = 0; i < 8; i++) { // sincopado, con un punto de apoyo y sin llenar el compás
    const row = muPick(r, MU_MOTIF_R), on = [...muOn(row).entries()].filter((x) => x[1]).map((x) => x[0]), off = on.filter((t) => t % 4).length / on.length;
    const s = -Math.abs(on.length - (few ? 4 : 5)) * 0.35 - Math.abs(off - 0.6) + (on.some((t) => t % 8 === 0) ? 0.3 : 0) + r() * 0.5; if (!best || s > best.s) best = { s, row, on };
  }
  const { row, on } = best, ct = muPick(r, MU_SHAPE_M), hk = [on[0], on[1], ...(on.length > 3 ? [on[r() < 0.5 ? 2 : on.length - 1]] : [])], hi = Math.max(...ct), lo = Math.min(...ct);
  const ord = ct.map((x) => Math.round(((x - lo) / Math.max(1, hi - lo)) * 3)), hct = [ct[0], ct[1], ct[ct.length - 1]].map((x) => Math.max(-1, Math.min(4, x - ct[0])));
  return { row, on, hook: muRowOf(hk), ct, hct: new Set(hct).size > 1 ? hct : [0, 1, 0], ord, start: muPick(r, [0, 2, 2, 4, 4]), cut: on.find((t) => t >= 6 && t % 2 === 0) ?? 8, dir: ct[1] >= ct[0] ? 1 : -1 };
}
// La idea después de tocar un ajuste: lo que no se ha pedido cambiar se queda como estaba.
// part: 'none' (densidad, tónica, otros patrones) · 'harm' (armonía, frase, escala, pasos) · 'style' · 'fig' (la pista t)
export function nextIdea(o, was, part, t = 0) {
  if (!was || was.kind !== o.kind) return songIdea(o);
  if (part === 'none') return was;
  const now = songIdea(o);
  if (part === 'style') return { ...was, style: now.style };
  if (part === 'fig') return { ...was, figs: was.figs.map((f, i) => (i === t ? now.figs[i] : f)) };
  return { ...now, figs: was.figs, style: was.style, color: was.color, swing: was.swing, fill: was.fill, build: was.build };
}

// Una progresión en menos compases de los que pide: en uno, la tónica; en dos, la tónica y el primer acorde distinto
const muShorten = (P, M) => { const a = P.includes(0) ? 0 : P[0]; return M === 1 ? [a] : [a, P.find((x) => x !== a) ?? a]; };

// ---------- los 8 patrones de cada pista ----------
// Batería: 1 ligero (caja: tensión) · 2–5 groove (A A A′ fill) · 6 B · 7 build · 8 silencio
// Synths:  1 versión suelta o notas largas · 2–5 frase A (1, 2 o 4 compases) · 6–7 frase B · 8 silencio
// ranges: qué cadena toca cada papel en esta pista; mid: la del groove en las escenas del medio de una sección.
export const DRUM_RANGES = { light: [0, 0], groove: [1, 4], mid: [1, 2], groove2: [1, 2], alt: [5, 5], fillbuild: [3, 4], build: [6, 6], break: [0, 0], off: [7, 7] };
export const SYNTH_RANGES = { light: [0, 0], groove: [1, 4], mid: [1, 2], groove2: [1, 2], alt: [5, 6], fillbuild: [3, 4], build: [4, 4], break: [0, 0], off: [7, 7] };
// papel de cada patrón para dibujarlo (0 ligero · 1 A · 3 A′ · 4 fill · 5 B · 6 subida · 7 silencio)
const MU_ROLES_D = [0, 1, 1, 3, 4, 5, 6, 7], MU_ROLES_S = [0, 1, 1, 1, 3, 5, 5, 7];

const muPat = (base, notes) => ({ ...base, notes: muSort(notes), cc: [] });
function muJoin(bars, from, pb) { const out = []; for (let j = 0; j < pb; j++) for (const e of bars[(from + j) % bars.length]) out.push({ ...e, t: e.t + 16 * j }); return out; }
// Remate de una frase de synth: los últimos 4 pasos
function muTurn(r, ns, end, fig, T, cd, oct) {
  if (MU_LONG.has(fig) || fig === 'dub' || fig === 'bells') return ns;
  const a = end - 4, keep = ns.filter((e) => e.t < a).map((e) => ({ ...e, d: Math.min(e.d, a - e.t) })), tail = ns.filter((e) => e.t >= a), c0 = muLow(cd);
  const mode = muPick(r, ['stop', 'run', 'double', 'keep', 'octave']);
  if (mode === 'keep' || !keep.length) return ns;
  if (mode === 'stop') return keep;
  if (mode === 'octave') return [...keep, ...tail.map((e) => ({ ...e, n: e.n + 12 <= 108 ? e.n + 12 : e.n }))];
  if (mode === 'double') { const src = keep.filter((e) => e.t >= a - 4); return src.length ? [...keep, ...src.map((e) => ({ ...e, t: e.t + 4, d: Math.min(e.d, 1), v: muVel(e.v + 6) }))] : ns; }
  const ks = muPick(r, [[0, 2, 4, 7], [7, 4, 2, 0], [0, 1, 2, 4], [4, 3, 2, 1]]); return [...keep, ...ks.map((k, i) => ({ t: a + i, n: oct + T.tone(c0, k), d: 0.6, v: muVel(88 + i * 9) }))];
}
// Un patrón propio (de Patrones) dentro de la canción: se lleva a su tónica por el camino más corto y a su escala, como
// haría Circuit Tracks con las notas que no encajan. B sale de él con algunos cambios.
export const muCarry = (from, T) => { const up = muMod(T.root - (from ?? T.root) + 6, 12) - 6; return (n) => { for (const d of [0, -1, 1, -2, 2]) if (T.has(n + up + d - T.root)) return n + up + d; return n + up; }; };
export function muOwnBars(p, T) {
  const M = Math.max(1, Math.min(4, Math.round(p.steps / 16))), to = muCarry(p.root, T);
  return Array.from({ length: M }, (_, b) => p.notes.filter((e) => Math.floor(e.t / 16) === b).map((e) => ({ t: Math.round(e.t) % 16, n: to(e.n), d: e.d, v: e.v, ...(e.slide ? { slide: true } : {}) })));
}
// Los patrones de una pista que se conserva, llevados a la tónica y la escala nuevas (dos notas que caen en la misma se quedan en una)
const muMoved = (pats, fam, T, o) => { const to = muCarry(fam.root, T); return pats.map((p) => { const seen = new Set(); return { ...p, root: o.root, scale: o.scale, notes: p.notes.map((e) => ({ ...e, n: to(e.n) })).filter((e) => { const k = e.t + ':' + e.n; if (seen.has(k)) return false; seen.add(k); return true; }) }; }); };
function muVaryBars(r, bars, T) {
  const step = (n, d) => { let x = n + d; while (!T.has(x - T.root)) x += d; return x; };
  return bars.map((ns) => { const out = ns.filter((e) => ns.length < 4 || e.t === 0 || r() > 0.15).map((e) => { const x = r(); return { ...e, n: x < 0.25 ? step(e.n, r() < 0.5 ? 1 : -1) : x < 0.4 && e.t % 4 !== 0 && e.n < 96 ? e.n + 12 : e.n }; }); return out; });
}
const muOnsets = (bars) => { const s = new Set(); bars.flat().forEach((e) => { for (let k = 0; k < Math.min(4, Math.ceil(e.d)); k++) s.add(e.t + k); }); return s; };

// ---------- registro (v4.3) ----------
// Las figuras se escriben en una octava fija más la tónica, pero lo que se oye depende del sonido: un patch puede sonar una o dos
// octavas por debajo de la nota que recibe. muHome: dónde conviene que suene la tónica (nota MIDI que se oye): los bajos, de mi a
// re# de la octava de 41–78 Hz; lo demás, en la octava de su figura. engine: semitonos que suma el sonido a la nota.
export const muHome = (fig) => (fig === 'acid' ? 38.5 : FIGS[fig]?.group === 'bass' ? 33.5 : (FIGS[fig]?.oct ?? 48) + 5.5);
export const muTonic = (fig, root, engine = 0) => (FIGS[fig]?.oct ?? 48) + root + engine;
export const muOctave = (fig, root, engine = 0) => Math.max(-4, Math.min(4, Math.round((muHome(fig) - muTonic(fig, root, engine)) / 12))) || 0;
// Mueve unas notas k octavas (las que quepan sin salirse del teclado MIDI)
export function muShift(notes, k) { let q = k; if (!q || !notes.length) return notes; const lo = Math.min(...notes.map((e) => e.n)), hi = Math.max(...notes.map((e) => e.n)); while (q > 0 && hi + 12 * q > 127) q--; while (q < 0 && lo + 12 * q < 0) q++; return q ? notes.map((e) => ({ ...e, n: e.n + 12 * q })) : notes; }

// ---------- el oído crítico (compositor 2) ----------
// Puntúa una parte de synth con lo que ya suena (others: compases de las demás pistas de synth). Resta: roces de semitono o
// tritono que duran, notas pegadas al bajo, golpes que tapan a los de otra pista, saltos sueltos, y frases en las que cada
// compás va por su lado o en las que no se mueve nada.
const MU_MEL = new Set(['lead', 'hook', 'counter', 'bells', 'arp', 'poly', 'seq', 'acid']);
export function muJudge(fig, bars, { others = [], th = null } = {}) {
  const M = bars.length, L = Math.max(M, ...others.map((x) => x.length), 1), on = bars.map((b) => [...new Set(b.map((e) => e.t))]), G = FIGS[fig]?.group; let s = 0, ov = 0, bad = 0, mud = 0, hit = 0, n = 0;
  if (!on.flat().length) return -99;
  for (let i = 0; i < L; i++) for (const o of others) {
    const a = bars[i % M], b = o[i % o.length], bo = new Set(b.map((e) => e.t));
    for (const e of a) for (const x of b) { const q = Math.min(e.t + e.d, x.t + x.d) - Math.max(e.t, x.t); if (q < 0.3) continue; const w = Math.min(4, q), gap = Math.abs(e.n - x.n), iv = gap % 12; ov += w; if (iv === 1 || iv === 11) bad += w * (gap < 14 ? 1.5 : 1); else if (iv === 6) bad += w * 0.6; if (gap > 0 && gap < 5) mud += w; }
    if (G !== 'chord' || fig === 'stab') for (const t of on[i % M]) { n++; if (bo.has(t)) hit++; }
  }
  if (ov) s -= (bad / ov) * 7 + (mud / ov) * 3; if (n) s -= (hit / n) * (G === 'bass' ? 0.5 : 1);
  if (G === 'bass' && th) { const all = on.flat(); s -= (all.filter((t) => th.on.includes(t)).length / Math.max(1, all.length)) * 0.8; } // el bajo deja sitio al tema
  if (MU_MEL.has(fig) && fig !== 'arp' && fig !== 'poly') for (const b of bars) { const top = [...b].sort((x, y) => x.t - y.t); for (let i = 1; i < top.length; i++) if (Math.abs(top[i].n - top[i - 1].n) > 12) s -= 0.35; }
  if (M > 1) { const v = on.map((x) => Array.from({ length: 16 }, (_, t) => (x.includes(t) ? 1 : 0))); let q = 0, k = 0; for (let i = 0; i < M; i++) for (let j = 0; j < i; j++) { q += muSim(v[i], v[j]); k++; } q /= k; s -= q < 0.4 ? (0.4 - q) * 2.5 : 0; if (M === 4 && MU_MEL.has(fig) && new Set(bars.map((b) => JSON.stringify(b.map((e) => [e.t, e.n])))).size === 1) s -= 0.8; }
  return s;
}
// Compases de 16 pasos de una pista ya escrita (patrones a..b)
const muBarsOf = (pats, a, b, pb) => { const out = []; for (let k = a; k <= b; k++) for (let j = 0; j < pb; j++) out.push(pats[k].notes.filter((e) => Math.floor(e.t / 16) === j).map((e) => ({ ...e, t: e.t - 16 * j }))); return out; };

// Compone la canción. o: lo de songIdea + { pseed, density, tempo, lanes: { t: { fig, seed } }, locked: Set, prev (fam), idea? }
export function composeSong(opts = {}) {
  const o = { kind: 'hypnotic', seed: 1, pseed: null, steps: 16, density: 0.5, root: 9, scale: 'minor', tempo: 130, lanes: {}, figs: {}, harm: 'auto', phrase: 'auto', style: 'auto', locked: null, prev: null, ...opts };
  const ps = o.pseed ?? o.seed, v2 = o.cv !== 1, idea = opts.idea || songIdea(o), T = muTones(o.scale, o.root), N = o.steps === 32 ? 32 : 16, pb = N / 16, ln = (t) => o.lanes?.[t] || {};
  const tracks = Array(8), ranges = Array(8), roles = Array(8), figs = Array(8), phrase = Array(8), names = Array(8).fill(null);
  const keep = (t) => (o.locked?.has(t) || (o.only && !o.only.has(t))) && o.prev?.tracks?.[t] && o.prev.steps === N; // only: cambiar solo esas pistas
  const moved = o.prev && (o.prev.root !== o.root || o.prev.scale !== o.scale);
  const take = (t) => { tracks[t] = moved && t < 4 ? muMoved(o.prev.tracks[t], o.prev, T, o) : o.prev.tracks[t]; ranges[t] = o.prev.ranges?.[t] || DRUM_RANGES; roles[t] = o.prev.roles?.[t] || MU_ROLES_D; figs[t] = o.prev.figs?.[t] || ''; phrase[t] = o.prev.phrase?.[t] || 1; names[t] = o.prev.names?.[t] || null; };
  // ---- batería ----
  const occ = new Array(16).fill(0);
  for (let l = 0; l < 4; l++) {
    const t = 4 + l;
    if (keep(t)) { take(t); if (l < 2) tracks[t][1].notes.forEach((e) => { if (e.v >= 80) occ[e.t % 16] = 1; }); continue; }
    const style = DRUMS[ln(t).fig] ? ln(t).fig : idea.style, r = rng(muHash('drum', l, style, ln(t).seed ?? ps, ln(t).seed != null ? 'l' : o.seed));
    const own = ln(t).pat, row = own ? null : muDrumRow(style, l, r, o.density, { over: l === 3 || (v2 && l === 2) ? occ : null });
    const A = own ? Array.from({ length: Math.max(1, Math.min(2, Math.round(own.steps / 16))) }, (_, b) => own.notes.filter((e) => e.lane === l && Math.floor(e.t / 16) === b).map((e) => ({ t: Math.round(e.t) % 16, v: e.v, ...(e.p != null ? { p: e.p } : {}) }))) : muHits(row, r), M = A.length;
    if (l < 2) A[0].forEach((e) => { if (e.v >= 80) occ[e.t] = 1; }); else if (v2 && l === 2) A[0].forEach((e) => { if (e.v >= 108 && !own) occ[e.t] = 1; });
    const Bb = own ? A.map((b) => { const on = new Set(b.map((e) => e.t)), k = b.filter((e) => l === 0 || e.v > 110 || r() > 0.2); if (l > 1 && b.length) for (const t of [3, 7, 11, 15, 5, 13]) if (!on.has(t) && r() < 0.25) k.push({ t, v: 70 }); return k; }) : muHits(l === 0 ? row : muDrumRow(style, l, r, Math.min(1, o.density + 0.2), { not: row }), r);
    const mk = (hits) => muPat({ v: 1, kind: 'drum', steps: N, tempo: o.tempo, swing: 0, style }, hits.map((e) => ({ t: e.t, lane: l, n: DRUM_NOTES[l], d: 0.5, v: muVel(e.v), ...(e.p != null ? { p: e.p } : {}) })));
    const J = (bars, k) => muJoin(bars.map((b) => b.map((e) => ({ ...e, n: 0, d: 0.5 }))), k, pb);
    const quarter = A[0].filter((e) => e.t % 4 === 0 && e.v >= 80);
    let light;
    if (l === 0) light = J([quarter.length ? quarter : A[0].slice(0, 1)], 0);
    else if (l === 1) { light = []; for (let x = 0; x < N; x += idea.build === 'claps' ? 4 : 2) light.push({ t: x, v: (x % 4 ? 58 : 76) + (x / N) * 14 }); }
    else if (l === 2) { const off = A[0].filter((e) => e.t % 4 === 2); light = J([(off.length > 1 ? off : [2, 6, 10, 14].map((x) => ({ t: x, v: 78 }))).map((e) => ({ ...e, v: Math.min(e.v, 84) }))], 0); }
    else light = J([A[0].filter((_, i) => i % 2 === 0).map((e) => ({ ...e, v: e.v - 14 }))], 0);
    // A′: un toque en el último tiempo; con frases de dos compases ya hay movimiento y se queda igual
    const turnBar = A[M - 1].map((e) => ({ ...e })), put = (x, v) => { if (!turnBar.some((e) => e.t === x)) turnBar.push({ t: x, v }); };
    if (M === 1) { if (l === 1 && A[0].length) put(15, 50); if (l === 2) put(muPick(r, [13, 15]), 72); if (l === 3) { if (r() < 0.5) put(14, 88); else { const i = turnBar.findIndex((e) => e.t >= 12); if (i >= 0 && turnBar.length > 2) turnBar.splice(i, 1); else put(13, 80); } } }
    const g = (k) => { // compases de los patrones 2–5 (k = 0–3)
      const bars = Array.from({ length: pb }, (_, j) => A[(k * pb + j) % M]);
      if (k === 2 && M === 1) bars[pb - 1] = turnBar;
      if (k === 3) bars[pb - 1] = muDrumFill(idea.fill, l, A[(k * pb + pb - 1) % M]);
      return bars.flatMap((b, j) => b.map((e) => ({ ...e, t: e.t + 16 * j })));
    };
    tracks[t] = [light, g(0), g(1), g(2), g(3), J(Bb, 0), muDrumBuild(idea.build, l, N, r), []].map(mk);
    ranges[t] = DRUM_RANGES; roles[t] = l === 1 ? [6, ...MU_ROLES_D.slice(1)] : MU_ROLES_D; figs[t] = style; phrase[t] = M; names[t] = own ? own.name : null;
  }
  const kick = new Set(tracks[4][1].notes.filter((e) => e.t < 16 && e.v >= 92).map((e) => e.t));
  // ---- synths ----
  let busy = null;
  const heard = {}, theme = v2 ? idea.theme || muTheme(o) : null; // heard: lo que ya está escrito en las otras pistas de synth (compases de A y de B)
  if (v2) for (let t = 0; t < 4; t++) if (keep(t)) { const pr = o.prev, ps1 = moved ? muMoved(pr.tracks[t], pr, T, o) : pr.tracks[t], M = Math.max(1, Math.ceil((pr.phrase?.[t] || 1) / pb)); heard[t] = { a: muBarsOf(ps1, 1, Math.min(4, M), pb), b: muBarsOf(ps1, 5, 6, pb) }; }
  for (let t = 0; t < 4; t++) {
    if (keep(t)) { take(t); if (t < 2) busy = new Set([...(busy || []), ...muOnsets([tracks[t][1].notes.filter((e) => e.t < 16)])]); continue; }
    const fig = FIGS[ln(t).fig] ? ln(t).fig : idea.figs[t], oct = FIGS[fig].oct, r = rng(muHash('synth', t, fig, ln(t).seed ?? ps, ln(t).seed != null ? 'l' : o.seed));
    const still = t === 0 && idea.pedalBass, H = still ? [idea.H[0]] : idea.H, moves = new Set(H).size > 1;
    const own = ln(t).pat ? muOwnBars(ln(t).pat, T) : null;
    const M = own ? own.length : moves ? idea.M : fig === 'drone' || fig === 'pedal' ? Math.min(2, idea.M) : fig === 'pad' ? Math.min(2, idea.M) : idea.M;
    const ctx = { r, T, H, M, kick, busy: t > 0 ? busy : null, dens: o.density, color: idea.color };
    // compositor 2: varias versiones y se queda la que mejor encaja (menos con una semilla propia: las «Ideas» tienen que ser distintas)
    const best = (k, side, f) => { if (!v2) return f(r, null); const oth = [0, 1].filter((x) => x !== t && heard[x]).map((x) => heard[x][side]); let w = null; for (let i = 0; i < k; i++) { const q = rng(muHash('synth2', side, i, t, fig, ln(t).seed ?? ps, ln(t).seed != null ? 'l' : o.seed)), x = f(q, i), s = muJudge(fig, x.bars, { others: oth, th: theme }) + q() * 0.35; if (!w || s > w.s) w = { s, x }; } return w.x; };
    const many = ln(t).seed != null ? 3 : 6, a = own ? { bars: own } : best(many, 'a', (q) => muFig(fig, { ...ctx, r: q, ...(v2 ? { theme, tw: ln(t).tw ?? (ln(t).seed != null ? 0.6 : 0.85) } : {}) }));
    const HB = still ? [idea.HB[0]] : idea.HB, b = own ? { bars: muVaryBars(r, own, T) } : best(Math.ceil(many / 2), 'b', (q) => muFig(fig, { ...ctx, r: q, H: HB, M: 2 * pb, from: a, ...(v2 ? { theme } : {}) }));
    if (v2) heard[t] = { a: a.bars, b: b.bars };
    const base = { v: 1, kind: undefined, root: o.root, scale: o.scale, steps: N, tempo: o.tempo, swing: 0, style: fig };
    // patrón 1: en el bajo, la fundamental larga; en el resto, una versión suelta de la frase (o el acorde entero)
    let loose;
    if (t === 0) loose = MU_LONG.has(fig) ? muJoin(a.bars, 0, pb).map((e) => ({ ...e, v: e.v - 14 })) : Array.from({ length: pb }, (_, j) => ({ t: 16 * j, n: oct + (fig === 'rumble' ? 12 : 0) + T.tone(muLow(H[j % H.length]), 0), d: 16, v: 92 }));
    else if (MU_LONG.has(fig)) loose = muJoin(a.bars, 0, pb).map((e) => ({ ...e, v: e.v - 18 }));
    else { const on = [...new Set(muJoin(a.bars, 0, pb).map((e) => e.t))], cite = theme ? on.filter((x) => theme.on.includes(x % 16)).slice(0, 4 * pb) : [], strong = cite.length >= 2 * pb ? cite : on.filter((x, i) => i % 3 === 0); loose = muJoin(a.bars, 0, pb).filter((e) => strong.includes(e.t)).map((e) => ({ ...e, v: e.v - 12, d: Math.min(e.d * 1.5, N - e.t), slide: undefined })); }
    const g = (k) => { let ns = muJoin(a.bars, k * pb, pb); if (k === 3 && M < 4 && v2 && (idea.build === 'cut' || idea.build === 'half')) { const end = N - (idea.build === 'cut' ? 4 : 2); if (ns.some((e) => e.t < end)) ns = ns.filter((e) => e.t < end).map((e) => ({ ...e, d: Math.min(e.d, end - e.t) })); } else if (k === 3 && M < 4) ns = muTurn(r, ns, N, fig, T, H[(k * pb + pb - 1) % H.length], oct); return ns; };
    const clean = (ns) => ns.map(({ slide, ...e }) => ({ ...e, v: muVel(e.v), d: Math.max(0.2, Math.min(e.d, N - e.t)), ...(slide ? { slide: true } : {}) }));
    tracks[t] = [loose, g(0), g(1), g(2), g(3), muJoin(b.bars, 0, pb), muJoin(b.bars, pb, pb), []].map((ns) => muPat(base, clean(ns)));
    const need = Math.ceil(M / pb), full = [1, Math.max(1, need)], rg = { ...SYNTH_RANGES, mid: [1, Math.max(2, need)], groove2: [1, Math.max(2, need)] };
    if (t > 0 && need > 1) { rg.break = full; if (MU_LONG.has(fig)) rg.light = full; }
    ranges[t] = rg; roles[t] = M >= 4 || MU_LONG.has(fig) ? [0, 1, 1, 1, 1, 5, 5, 7] : MU_ROLES_S; figs[t] = fig; phrase[t] = M; names[t] = own ? ln(t).pat.name : null;
    if (t === 0) busy = muOnsets([a.bars[0]]); else if (t === 1 && busy) busy = new Set([...busy, ...muOnsets([a.bars[0]])]);
  }
  return { v: 2, ...(v2 ? { cv: 2 } : {}), steps: N, root: o.root, scale: o.scale, kind: o.kind, style: idea.style, seed: o.seed, tempo: o.tempo, idea, tracks, ranges, roles, figs, phrase, names };
}

// ---------- ideas para elegir ----------
// Se generan muchas y se enseñan las que menos se parecen entre sí (y a lo que ya suena).
export function muSignature(pats) {
  const on = [], pcs = new Array(12).fill(0); let hi = 0, n = 0;
  for (const p of pats) { const a = new Array(p.steps).fill(0); for (const e of p.notes) { a[Math.round(e.t)] = 1; if (p.kind !== 'drum') { pcs[muMod(e.n, 12)]++; hi += e.n; n++; } } on.push(...a); }
  return { on, pcs, mean: n ? hi / n : 0, n: n || on.reduce((a, b) => a + b, 0) };
}
export function muDistance(a, b) {
  const rh = 1 - muSim(a.on, b.on), sa = a.pcs.reduce((x, y) => x + y, 0) || 1, sb = b.pcs.reduce((x, y) => x + y, 0) || 1;
  const pc = a.pcs.reduce((x, y, i) => x + Math.abs(y / sa - b.pcs[i] / sb), 0) / 2;
  return rh + pc * 0.6 + Math.min(1, Math.abs(a.mean - b.mean) / 12) * 0.3;
}
export function muDiverse(cands, n, seen = []) {
  const out = [], pool = cands.map((x) => ({ ...x }));
  while (out.length < n && pool.length) {
    let best = -1, bi = 0;
    pool.forEach((x, i) => { let d = 9; for (const y of [...seen, ...out.map((z) => z.sig)]) d = Math.min(d, muDistance(x.sig, y)); d += (x.bonus || 0) - out.filter((z) => z.fig === x.fig).length * 0.35; if (d > best) { best = d; bi = i; } });
    out.push(pool.splice(bi, 1)[0]);
  }
  return out;
}
// Ideas para una pista dentro de la canción (con su armonía, su bombo y lo demás tal cual). t: 0–7, o 'drums' (las cuatro).
export function laneIdeas(o, fam, t, { n = 8, page = 0, fig = null } = {}) {
  const K = KINDS[o.kind] || KINDS.hypnotic, drums = t === 'drums' || t > 3, r = rng(muHash('ideas', t, page, fig || '', o.seed, o.pseed ?? ''));
  const own = drums ? [...new Set([fam.style, ...K.drums])] : [...new Set([K.bass, K.lead, K.pad, K.fx][t])], rest = muShuffle(r, (drums ? DRUM_IDS : FIG_IDS.filter((f) => (t === 0 ? FIGS[f].group === 'bass' : t === 1 ? ['mel', 'chord'].includes(FIGS[f].group) : true) && f !== 'random')).filter((x) => !own.includes(x)));
  const list = fig ? [fig] : [...own, ...rest], cands = [], per = fig ? 36 : 3;
  list.forEach((f, i) => { for (let k = 0; k < per; k++) {
    const seed = muHash(page, k, f, t, o.seed, o.pseed ?? '') % 1e9, lanes = { ...(o.lanes || {}) };
    for (const x of t === 'drums' ? [4, 5, 6, 7] : [t]) lanes[x] = { fig: f, seed };
    const locked = new Set([0, 1, 2, 3, 4, 5, 6, 7].filter((x) => (t === 'drums' ? x < 4 : x !== t)));
    const fm = composeSong({ ...o, lanes, locked, prev: fam, idea: fam.idea }), pats = (t === 'drums' ? [4, 5, 6, 7] : [t]).flatMap((x) => fm.tracks[x].slice(1, 3));
    if (pats.some((p) => p.notes.length)) cands.push({ fig: f, seed, pats, sig: muSignature(pats), bonus: i < own.length ? 0.12 : 0 });
  } });
  const now = muSignature((t === 'drums' ? [4, 5, 6, 7] : [t]).flatMap((x) => fam.tracks[x].slice(1, 3)));
  return muDiverse(cands, n, [now]);
}

// ---------- un patrón suelto (Patrones) ----------
export const PAT_DEFAULTS = { style: 'offbeat', root: 0, scale: 'minor', octave: null, steps: 16, tempo: 124, swing: 0, density: 0.5, accent: 0, slide: 0, gate: null, seed: 1, harm: 'auto', macro: { knob: -1, shape: 'none', lo: 0, hi: 127 } };
export function makePattern(opts = {}) {
  const o = { ...PAT_DEFAULTS, ...opts, macro: { ...PAT_DEFAULTS.macro, ...(opts.macro || {}) } }, F = FIGS[o.style] || FIGS.offbeat, r = rng(muHash('pat', o.style, o.seed)), T = muTones(o.scale, o.root), M = Math.max(1, Math.min(4, o.steps / 16));
  const chordal = F.group === 'chord' || ['arp', 'riff', 'pulse', 'lead', 'seq'].includes(o.style), moods = muMajorish(T) ? ['bright', 'pedal'] : chordal ? ['epic', 'deep', 'two', 'house', 'dark'] : ['pedal', 'pedal', 'pedal', 'lift', 'two'];
  let P = null; if (o.harm && o.harm !== 'auto') { const x = String(o.harm).split('-').map(Number); if (x.length <= M && x.every((c) => c >= 0 && c < 7) && muProgOk(T, x)) P = x; } // la que no cabe en el patrón, como si fuera automática
  if (!P) P = M === 1 && !['chords', 'gate', 'arp'].includes(o.style) ? [0] : muPick(r, muProgPool(T, [muPick(r, moods)]));
  let H = P.length === 2 && M === 4 ? [P[0], P[0], P[1], P[1]] : P; if (M < H.length) H = muShorten(H, M);
  const color = muPick(r, ['triad', 'triad', 'seventh', 'add9', 'sus', 'ninth', 'open']);
  const part = muFig(F === FIGS.offbeat && !FIGS[o.style] ? 'offbeat' : o.style, { r, T, H, M, kick: new Set([0, 4, 8, 12]), busy: null, dens: o.density ?? 0.5, color, octave: o.octave ?? undefined });
  let notes = muSort(part.bars.flatMap((b, i) => b.map((e) => ({ ...e, t: e.t + 16 * i }))));
  const q = rng(muHash('post', o.seed)), mono = MU_MONO.has(o.style);
  if (o.accent > 0) notes = notes.map((e) => (q() < o.accent ? { ...e, v: 127, acc: true } : e)); else if (o.accent < 0) notes = notes.map(({ acc, ...e }) => ({ ...e, v: Math.min(e.v, 100) }));
  if (o.gate != null) notes = notes.map((e) => (e.slide ? e : { ...e, d: e.d <= 1.6 ? o.gate : Math.max(0.2, (Math.ceil(e.d) - 1) + o.gate) }));
  if (o.slide > 0 && mono) notes = notes.map((e, i) => (notes[i + 1] && notes[i + 1].t - e.t <= 2 && notes[i + 1].n !== e.n && q() < o.slide ? { ...e, d: notes[i + 1].t - e.t + 0.05, slide: true } : e));
  if (mono) notes = notes.map((e, i) => (notes[i + 1] && !e.slide ? { ...e, d: Math.min(e.d, notes[i + 1].t - e.t) } : e));
  notes = notes.filter((e) => e.n >= 0 && e.n <= 127).map((e) => ({ ...e, d: Math.max(0.2, Math.min(e.d, o.steps - e.t)) }));
  return { v: 1, name: o.name || `${F.label} · ${NOTE_NAMES_ES[o.root]} ${(SCALES[o.scale] || SCALES.minor).label.toLowerCase()}`, style: o.style, root: o.root, scale: o.scale, octave: o.octave ?? F.oct, steps: o.steps, tempo: o.tempo, swing: o.swing, seed: o.seed, density: o.density, accent: o.accent, slide: o.slide, gate: o.gate ?? F.gate, harm: H.join('-'), macro: o.macro, notes, cc: macroLane(o.macro, o.steps, q) };
}
export const PAT_DRUM_DEFAULTS = { style: 'techno', steps: 16, tempo: null, swing: 0, density: 0.5, fill: true, humanize: 0.1, seed: 1, laneSeeds: {}, lanes: [true, true, true, true] };
export function makeDrums(opts = {}) {
  const o = { ...PAT_DRUM_DEFAULTS, ...opts }, st = DRUMS[o.style] || DRUMS.techno, M = Math.max(1, o.steps / 16), occ = new Array(16).fill(0), notes = [], fk = muPick(rng(muHash('fill', o.seed)), MU_FILLS);
  for (let l = 0; l < 4; l++) {
    const r = rng(muHash('dp', l, o.style, o.laneSeeds?.[l] ?? o.seed)), bars = muHits(muDrumRow(o.style, l, r, o.density, { over: l === 3 ? occ : null }), r, o.humanize);
    if (l < 2) bars[0].forEach((e) => { if (e.v >= 80) occ[e.t] = 1; });
    if (o.lanes[l] === false) continue;
    for (let i = 0; i < M; i++) { const b = o.fill && M > 1 && i === M - 1 ? muDrumFill(fk, l, bars[i % bars.length]) : bars[i % bars.length]; b.forEach((e) => notes.push({ t: e.t + 16 * i, lane: l, n: DRUM_NOTES[l], d: 0.5, v: muVel(e.v) })); }
  }
  notes.sort((a, b) => a.t - b.t || a.lane - b.lane);
  return { v: 1, kind: 'drum', name: o.name || `${st.label} · ${o.steps} pasos`, style: o.style, steps: o.steps, tempo: o.tempo ?? st.tempo, swing: o.swing, seed: o.seed, density: o.density, notes, cc: [] };
}
// Ideas para Patrones: del estilo elegido o de toda su familia, distintas entre sí y de la que hay en pantalla
export function patternIdeas(o, cur, { drum = false, n = 8, page = 0, all = false } = {}) {
  const ids = drum ? (all ? DRUM_IDS : [o.style]) : all ? FIG_IDS.filter((f) => FIGS[f].group === (FIGS[o.style]?.group || 'bass') && f !== 'random') : [o.style], cands = [], per = Math.max(3, Math.ceil(40 / ids.length));
  for (const f of ids) for (let k = 0; k < per; k++) { const seed = 1 + (muHash('pi', page, k, f, o.seed) % 99998), p = drum ? makeDrums({ ...o, style: f, seed, laneSeeds: {}, tempo: o.tempo }) : makePattern({ ...o, style: f, seed, octave: all && f !== o.style ? null : o.octave }); if (p.notes.length) cands.push({ fig: f, seed, pat: p, sig: muSignature([p]) }); }
  return muDiverse(cands, n, cur ? [muSignature([cur])] : []);
}

// ---------- para una caja de ritmos de ocho pistas (Circuit Rhythm) ----------
export const MU_SCALES = SCALES, MU_NOTES = NOTE_NAMES_ES, MU_DRUM_IDS = DRUM_IDS;
// La batería de cuatro pistas repartida en cinco: bombo, caja, charles cerrado, charles abierto y percusión. Los acentos del
// contratiempo van al abierto y el resto al cerrado; si el cerrado se queda casi vacío, toma otra fila del mismo estilo que no
// pise al abierto. Si la cuarta pista ya era un charles abierto (house), pasa a serlo y la percusión toma la suya.
// Devuelve los 8 patrones de cada una: [{ t, v }]
export function muKit(fam) {
  const N = fam.steps, style = (t) => (DRUMS[fam.figs?.[t]] ? fam.figs[t] : fam.style), cp = (ns) => ns.map((e) => ({ t: e.t, v: e.v })), H = fam.tracks[6], P = fam.tracks[7], groove = [1, 2, 3, 4, 5];
  const r = rng(muHash('kit5', style(6), H[1].notes.map((e) => e.t + ':' + e.v).join())), off = (e) => e.t % 4 === 2 && e.v >= 108;
  const isOpen = P[1].notes.length >= 3 && P[1].notes.filter(off).length >= P[1].notes.length * 0.7 && !fam.names?.[7];
  const open = isOpen ? P.map((p, k) => (groove.includes(k) ? cp(p.notes) : [])) : H.map((p, k) => (groove.includes(k) ? cp(p.notes.filter(off)) : []));
  const closed = H.map((p, k) => cp(p.notes.filter((e) => !open[k].some((x) => x.t === e.t))));
  if (!open[1].length && H[1].notes.length) for (const k of groove) { if (k === 4) continue; closed[k] = closed[k].filter((x) => x.t !== N - 2); open[k].push({ t: N - 2, v: 84 }); }
  if (closed[1].length < (3 * N) / 16 && !fam.names?.[6]) {
    let best = null; for (let i = 0; i < 6; i++) { const h = muHits(muDrumRow(style(6), 2, r, 0.75), r)[0].filter((e) => e.t % 4 !== 2); if (!best || h.length > best.length) best = h; }
    if (best.length < 3) best = [0, 4, 8, 12].map((t) => ({ t: t + (r() < 0.5 ? 1 : 3), v: 66 })).concat([{ t: 8, v: 72 }]);
    for (const k of groove) { const end = k === 4 ? N - 4 : N; for (let b = 0; b < N / 16; b++) for (const e of best) { const t = e.t + 16 * b; if (t < end && !open[k].some((x) => x.t === t) && !closed[k].some((x) => x.t === t)) closed[k].push({ t, v: muVel(Math.min(82, e.v * 0.8)) }); } closed[k].sort((x, y) => x.t - y.t); }
  }
  let perc = P.map((p) => cp(p.notes));
  if (isOpen) { const a = muHits(muDrumRow('techhouse', 3, r, 0.35), r)[0], lay = (end) => { const out = []; for (let b = 0; b < N / 16; b++) for (const e of a) { const t = e.t + 16 * b; if (t < end) out.push({ t, v: muVel(e.v * 0.85) }); } return out; }; perc = P.map((p, k) => (k === 0 ? lay(N).filter((_, i) => i % 2 === 0) : k === 4 ? lay(N - 4) : groove.includes(k) ? lay(N) : cp(p.notes))); }
  return { kick: fam.tracks[4].map((p) => cp(p.notes)), clap: fam.tracks[5].map((p) => cp(p.notes)), hat: closed, ohat: open, perc };
}
// FX: un golpe al empezar la vuelta del groove, una subida en el build y algo largo en el break
export function muFxHits(seed, N) {
  const r = rng(muHash('fx', seed)), hit = [{ t: 0, v: 100 }], end = r() < 0.5 ? [{ t: N - 4, v: 92 }] : [];
  return [[{ t: 0, v: 100 }], hit, [], [], end, [{ t: 0, v: 104 }], [{ t: 0, v: 110 }], []];
}
// Una voz: de un acorde, la nota de arriba en las melodías y la fundamental en los acordes (para un sample que se transpone)
export function muMono(p, fig) {
  const by = new Map(); for (const e of p.notes) { const x = by.get(e.t); if (!x || (FIGS[fig]?.group === 'chord' ? e.n < x.n : e.n > x.n)) by.set(e.t, e); }
  return [...by.values()].sort((a, b) => a.t - b.t);
}
