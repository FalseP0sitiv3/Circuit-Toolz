// core/tagsuggest.js — v2.10 · Etiquetas sugeridas (v2.12: más rasgos del sonido, contrarias y sinónimos, y lo que
// llevaría todo el tipo no se propone).
// Cuatro fuentes, cada una con su porqué:
//  1. El nombre (efectos y carácter: verb, dly, lofi, swing…).
//  2. Lo medido, en absoluto: archivo de baja resolución, estéreo ancho, nota clara, mucho sub, swing, densidad…
//     v2.12: gate, reverse, sostenido, caída o subida de tono, rumble, trémolo y bombeo, dónde caen los golpes
//     (a negras, a contratiempo, tresillos, sincopado), fills y variaciones, y cuántos compases dura un loop.
//  3. Lo medido, frente a tu colección: «más brillante que el 85 % de tus Hats». Se calcula por tipo de sample, así
//     «Brillante» quiere decir lo mismo en un hat que en un bombo: lo es entre los suyos.
//     v2.12: cálido, aireado, nasal, hueco, metálico, sucio, limpio, rumble y caída de tono.
//  4. Lo que etiquetas tú: tus etiquetas, también las que te inventes, pasan a los samples que suenan parecido a los
//     que ya las llevan (de su mismo tipo) y a los que comparten una palabra del nombre con ellos.
// Al juntarlas (v2.12): nunca dos contrarias (Oscuro y Brillante) ni dos sinónimas (Seco y Corto); si el nombre o lo
// aprendido dicen lo contrario que lo medido, gana lo primero; y lo que lo medido pondría a casi todos los de un tipo
// (3 de cada 4) no se propone, porque no distingue nada.
// Los porqués llevan {marcas} para traducirlos en la interfaz con t(why, wp).
import { detectTags, wordsOf, nameTokens, DETECT_TAGS } from './taxonomy.js';

// Etiquetas útiles por tipo de sample: lo que no dicen la categoría ni la subcarpeta. Se pueden cambiar en
// Carpetas y etiquetas (S.set.catTags). v2.12: las nuevas van al final (las cinco primeras son Alt+1…5).
export const CAT_TAGS = {
  kick: ['Con pegada', 'Sub', 'Click', 'Corto', 'Largo', 'Afinado', 'Sucio', 'Suave', 'Limpio', 'Rumble', 'Caída de tono'],
  snare: ['Seco', 'Gordo', 'Fino', 'Brillante', 'Oscuro', 'Ruidoso', 'Corto', 'Largo', 'Gated', 'Hueco', 'Aireado'],
  clap: ['Seco', 'Gordo', 'Fino', 'Brillante', 'Oscuro', 'Corto', 'Largo', 'Ancho', 'Gated', 'Hueco', 'Aireado'],
  hat: ['Corto', 'Largo', 'Brillante', 'Oscuro', 'Metálico', 'Lo-fi', 'Ancho', 'Suave', 'Ruidoso', 'Aireado'],
  ohat: ['Corto', 'Largo', 'Brillante', 'Oscuro', 'Metálico', 'Ancho', 'Ruidoso', 'Aireado'],
  cymbal: ['Brillante', 'Oscuro', 'Largo', 'Metálico', 'Ancho', 'Lo-fi', 'Ruidoso', 'Aireado'],
  tom: ['Afinado', 'Grave', 'Agudo', 'Corto', 'Largo', 'Con pegada', 'Caída de tono', 'Seco'],
  perc: ['Afinado', 'Madera', 'Metálico', 'Corto', 'Largo', 'Seco', 'Ruidoso', 'Caída de tono', 'Subida de tono', 'Aireado', 'Nasal', 'Sucio'],
  bass: ['Sub', 'Afinado', 'Corto', 'Largo', 'Sucio', 'Con pegada', 'Oscuro', 'Brillante', 'Limpio', 'Cálido', 'Nasal', 'Sostenido', 'Caída de tono', 'Sidechain'],
  synth: ['Afinado', 'Acorde', 'Corto', 'Largo', 'Brillante', 'Oscuro', 'Ancho', 'Evoluciona', 'Cálido', 'Nasal', 'Sostenido', 'Sucio', 'Limpio', 'Trémolo', 'Sidechain', 'Caída de tono'],
  atmos: ['Oscuro', 'Brillante', 'Ancho', 'Evoluciona', 'Estático', 'Ruidoso', 'Grave', 'Cálido', 'Aireado', 'Sostenido', 'Trémolo', 'Sidechain'],
  fx: ['Sube', 'Baja', 'Corto', 'Largo', 'Ruidoso', 'Metálico', 'Ancho', 'Caída de tono', 'Subida de tono', 'Aireado'],
  vox: ['Seco', 'Corto', 'Largo', 'Grave', 'Agudo', 'Afinado', 'Aireado', 'Nasal', 'Cálido', 'Sostenido'],
  dloop: ['Con swing', 'Recto', 'Denso', 'Minimal', 'Ancho', 'Lo-fi', 'Sucio', 'A negras', 'A contratiempo', 'Sincopado', 'Tresillos', 'Con fill', 'Con variaciones', 'Hueco'],
  mloop: ['Con swing', 'Recto', 'Afinado', 'Denso', 'Minimal', 'Ancho', 'Evoluciona', 'A contratiempo', 'Sincopado', 'Tresillos', 'Con fill', 'Con variaciones', 'Sidechain', 'Cálido', 'Nasal', 'Sucio', 'Limpio'],
};
export const catTagsOf = (set, cat) => (cat ? (set && Array.isArray(set[cat]) ? set[cat] : CAT_TAGS[cat] || []) : []);
// Cuántos compases dura un loop (v2.12)
export const BAR_TAGS = { 4: '1 compás', 8: '2 compases', 16: '4 compases', 32: '8 compases', 64: '16 compases' };

// ---------- 1 · nombre (lo que no cubre detectTags) ----------
export const TAG_WORDS = {
  'Con swing': ['swing', 'swung', 'shuffle', 'shuffled'],
  Recto: ['straight'],
  Madera: ['wood', 'wooden', 'block', 'woodblock', 'clave', 'claves', 'knock'],
  Click: ['click', 'clicky', 'tick'],
  Sub: ['sub', 'subby', 'subbass'],
  Afinado: ['tuned', 'pitched', 'tonal'],
  Corto: ['short', 'tight'],
  Largo: ['long', 'boom', 'boomy'],
  Gordo: ['fat', 'big', 'heavy', 'thick'],
  Fino: ['thin', 'small', 'light'],
  Suave: ['soft', 'smooth', 'gentle'],
  'Con pegada': ['punch', 'punchy', 'hard'],
  Ruidoso: ['noise', 'noisy', 'hiss'],
  Ancho: ['wide', 'stereo'],
  Evoluciona: ['evolving', 'evolve', 'morph', 'moving'],
  Sube: ['rise', 'riser', 'up', 'uplifter'],
  Baja: ['down', 'downlifter', 'fall'],
  Acorde: ['chord', 'chords', 'chd', 'stab'],
  'Orgánico': ['organic', 'acoustic', 'live', 'foley', 'real'],
  // v2.12
  Rumble: ['rumble', 'rmbl', 'rumbly'],
  Gated: ['gated', 'gate'],
  'Trémolo': ['tremolo', 'trem'],
  'Cálido': ['warm', 'warmth'],
  Limpio: ['clean'],
  Aireado: ['airy', 'breathy'],
  Sostenido: ['sustain', 'sustained', 'held', 'hold'],
  'A contratiempo': ['offbeat', 'offbeats'],
  Tresillos: ['triplet', 'triplets'],
  Sincopado: ['syncopated', 'synco'],
  '808': ['808', 'tr808'],
  '909': ['909', 'tr909'],
  '707': ['707', 'tr707'],
  '606': ['606', 'tr606'],
};
const TS_WORD_TAG = new Map(); for (const [t, ws] of Object.entries(TAG_WORDS)) for (const w of ws) if (!TS_WORD_TAG.has(w)) TS_WORD_TAG.set(w, t);

// ---------- 2 · lo medido, en absoluto ----------
const TS_LOOPS = new Set(['dloop', 'mloop']);
const tsNote = (m) => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][((Math.round(m) % 12) + 12) % 12] + (Math.floor(Math.round(m) / 12) - 2);
const r1 = (v) => Math.round(v * 10) / 10;
// v2.12 · los golpes de un loop, desde el principio del archivo: ataques por nivel de los graves y de los agudos
// (medición v6) o, en una medición anterior, el flujo espectral (con su medio marco de retraso).
export function hitsOf(a) {
  if (!a) return null;
  const lead = (a.leadMs || 0) / 1000, lo = a.lowOnsetTimes, hi = a.highOnsetTimes;
  if (lo || hi) {
    const cut = Math.min(lo && lo.length >= 64 ? lo[lo.length - 1] : Infinity, hi && hi.length >= 64 ? hi[hi.length - 1] : Infinity);
    const all = [...(lo || []), ...(hi || [])].filter((t) => t <= cut).sort((x, y) => x - y), out = [];
    for (const t of all) if (!out.length || t - out[out.length - 1] > 0.025) out.push(t);
    return { times: out.map((t) => t + lead), level: true };
  }
  return a.onsetTimes ? { times: a.onsetTimes.map((t) => t + lead + (a.sr ? 512 / a.sr : 0.0116)), level: false } : null;
}
// Swing: dentro de cada corchea, dónde caen las semicorcheas de contratiempo (0,5 = recto; 0,6–0,7 = con swing)
export function swingOf(a) {
  const bpm = a && a.loopBpm, ts = hitsOf(a)?.times;
  if (!bpm || !ts || ts.length < 8) return null;
  const e8 = 60 / bpm / 2, t0 = ts[0], us = [];
  for (const t of ts) { const u = (((t - t0) / e8) % 1 + 1) % 1; if (u > 0.3 && u < 0.85) us.push(u); }
  if (us.length < Math.max(4, ts.length * 0.25)) return null; // v2.12: no lo deciden cuatro ataques sueltos
  us.sort((x, y) => x - y);
  return { u: us[us.length >> 1], n: us.length };
}
// v2.12 · dónde caen los golpes dentro del tiempo (desde el principio del archivo): en el tiempo, en la «y»
// (corchea de contratiempo), en las semicorcheas de en medio o en los tresillos. off: segundos que se suman a cada
// ataque (el silencio inicial y, en los ataques por flujo espectral, medio marco de retraso).
export function gridOf(times, bpm, off = 0) {
  if (!bpm || !times || times.length < 4) return null;
  const beat = 60 / bpm, hit = new Set();
  let on = 0, and = 0, s16 = 0, t1 = 0, t2 = 0;
  for (const t0 of times) {
    const p = (t0 + off) / beat, f = p - Math.floor(p);
    if (f <= 0.07 || f >= 0.93) { on++; hit.add(Math.round(p)); }
    else if (Math.abs(f - 0.5) <= 0.07) and++;
    else if (Math.abs(f - 0.25) <= 0.05 || Math.abs(f - 0.75) <= 0.05) s16++;
    else if (Math.abs(f - 1 / 3) <= 0.04) t1++;
    else if (Math.abs(f - 2 / 3) <= 0.04) t2++;
  }
  const n = times.length, span = Math.max(1, Math.floor((times[n - 1] + off) / beat + 0.07) + 1);
  return { n, on: on / n, and: and / n, s16: s16 / n, trip: (t1 + t2) / n, t1, t2, cover: Math.min(1, hit.size / span), perBeat: n / span };
}
const pctOf = (v) => Math.round(Math.max(0, v) * 100);
const median = (xs) => { const c = xs.slice().sort((a, b) => a - b); return c.length ? c[c.length >> 1] : 0; };
function tsSoundRules(a, cat, add) {
  const oneShot = !TS_LOOPS.has(cat), is = (...cs) => cs.includes(cat);
  if (a.sr && a.sr <= 32000) add('Lo-fi', 'archivo a {k} kHz', { k: Math.round(a.sr / 100) / 10 }, 0.85);
  else if (a.bits && a.bits <= 12) add('Lo-fi', 'archivo de {b} bits', { b: a.bits }, 0.85);
  else if (is('hat', 'ohat', 'cymbal') && a.rolloff && a.rolloff < 5000) add('Lo-fi', 'sin agudos por encima de {k} kHz', { k: Math.round(a.rolloff / 100) / 10 });
  if (a.stereo && a.corr != null && a.corr < 0.5) add('Ancho', 'estéreo ancho (correlación {c})', { c: Math.round(a.corr * 100) / 100 }, 0.8);
  const lows = (a.bands.sub || 0);
  if (is('kick', 'bass') && lows >= 0.3) add('Sub', '{p} % de la energía por debajo de 60 Hz', { p: Math.round(lows * 100) }, 0.7);
  if (is('kick', 'tom', 'perc', 'bass', 'synth', 'vox', 'mloop') && a.f0conf >= 0.85 && !a.chordLike && a.midi != null) add('Afinado', 'nota clara: {n}', { n: tsNote(a.midi) }, 0.8);
  if (is('synth', 'mloop') && a.chordLike) add('Acorde', 'suena a acorde, sin una nota clara', {}, 0.7);
  if (cat === 'tom' && a.f0conf >= 0.7 && a.f0) { if (a.f0 < 110) add('Grave', 'tono de {f} Hz', { f: Math.round(a.f0) }, 0.7); else if (a.f0 > 220) add('Agudo', 'tono de {f} Hz', { f: Math.round(a.f0) }, 0.7); }
  if (cat === 'vox' && a.f0conf >= 0.7 && a.f0) { if (a.f0 < 160) add('Grave', 'tono de {f} Hz', { f: Math.round(a.f0) }, 0.7); else if (a.f0 > 260) add('Agudo', 'tono de {f} Hz', { f: Math.round(a.f0) }, 0.7); }
  if (is('fx', 'atmos', 'synth') && a.brightTrend >= 0.6) add('Sube', 'el brillo sube {o} octavas', { o: r1(a.brightTrend) }, 0.75);
  if (is('fx', 'atmos', 'synth') && a.brightTrend <= -0.6) add('Baja', 'el brillo baja {o} octavas', { o: r1(-a.brightTrend) }, 0.75);
  if (is('atmos', 'synth', 'mloop') && (a.activeDur || 0) >= 1.5) {
    if (Math.abs(a.brightTrend || 0) >= 0.35 || (a.envDepthDb || 0) >= 12) add('Evoluciona', 'cambia de brillo o de nivel a lo largo del sonido', {});
    else if (cat === 'atmos' && (a.envDepthDb || 0) <= 4 && Math.abs(a.brightTrend || 0) < 0.15) add('Estático', 'nivel y brillo constantes', {});
  }
  if (cat === 'atmos' && (a.bands.sub + a.bands.low + a.bands.lowmid) > 0.65) add('Grave', 'la mayor parte de la energía por debajo de 500 Hz', {});
  // v2.12 · la envolvente
  if (oneShot && a.holdMs >= 120 && a.gateMs != null && a.gateMs <= 25) add('Gated', 'se mantiene {h} ms y se corta de golpe', { h: Math.round(a.holdMs) }, 0.7);
  if (oneShot && a.activeDur >= 0.15 && a.peakMs != null && a.peakMs >= a.activeDur * 600 && (a.attackMs || 0) >= 150) add('Reverse', 'crece hasta el final (el pico llega al {p} %)', { p: Math.round(a.peakMs / (a.activeDur * 10)) }, 0.75);
  if (is('bass', 'synth', 'atmos', 'vox') && a.activeDur >= 0.6 && a.sustainDb != null && a.sustainDb >= -6) add('Sostenido', 'a mitad del sonido sigue a {d} dB del máximo', { d: r1(a.sustainDb) }, 0.7);
  // v2.12 · el tono: zaps, toms y bajos con caída, risers
  if (a.pitchTrend != null) {
    if (is('tom', 'perc', 'fx', 'bass', 'synth') && a.pitchTrend <= -3) add('Caída de tono', 'el tono cae {s} semitonos', { s: Math.round(-a.pitchTrend) }, 0.7);
    else if (is('fx', 'perc') && a.pitchTrend >= 3) add('Subida de tono', 'el tono sube {s} semitonos', { s: Math.round(a.pitchTrend) }, 0.7);
  }
  // v2.12 · cola grave con ruido o reverb (no la de un 808 limpio)
  if (cat === 'kick' && a.lowTail >= 0.3 && a.activeDur >= 0.45 && !(a.f0conf >= 0.85 && (a.flatness || 0) < 0.03)) add('Rumble', '{p} % de los graves llega después de 250 ms', { p: pctOf(a.lowTail) });
  // v2.12 · el nivel sube y baja: bombeo de sidechain o trémolo (sin huecos de silencio entre notas)
  if (a.amRate && a.amFloorDb != null) {
    const beat = a.loopBpm && [1, 2, 0.5].some((m) => Math.abs((a.amRate * 60) / (a.loopBpm * m) - 1) <= 0.06);
    if (a.amRate >= 0.8 && a.amRate < 4 && a.amStrength >= 0.3 && a.amDepthDb >= 6 && ((is('synth', 'atmos', 'bass') && a.amFloorDb >= -26) || (cat === 'mloop' && beat && a.amFloorDb >= -20)))
      add('Sidechain', beat ? 'el nivel baja y vuelve {r} veces por segundo, al ritmo del loop (bombeo)' : 'el nivel baja y vuelve {r} veces por segundo (bombeo)', { r: r1(a.amRate) }, beat ? 0.75 : 0.65);
    else if (is('synth', 'atmos') && a.amRate >= 3 && a.amRate <= 16 && a.amStrength >= 0.5 && a.amDepthDb >= 3 && a.amFloorDb >= -26) add('Trémolo', 'el nivel oscila {r} veces por segundo', { r: r1(a.amRate) }, 0.7);
  }
  if (!oneShot && a.loopBpm && a.activeDur) {
    const H = hitsOf(a), all = H && gridOf(H.times, a.loopBpm);
    // golpes por tiempo: con los ataques por nivel, los que hay en lo que abarcan; antes, todos los del flujo
    const per = H && H.level ? (all ? all.perBeat : 0) : (a.onsets || 0) / (a.activeDur * a.loopBpm / 60);
    if (per >= 3) add('Denso', '{n} golpes por tiempo', { n: r1(per) }, 0.7);
    else if (per > 0 && per <= 1.2) add('Minimal', '{n} golpes por tiempo', { n: r1(per) }, 0.7);
    // tresillos de verdad (en el primer y el segundo tercio del tiempo): no es swing
    const trip = all && all.n >= 6 && all.trip >= 0.35 && all.t1 >= 2 && all.t2 >= 2;
    const sw = trip ? null : swingOf(a);
    if (sw && sw.u >= 0.56) add('Con swing', 'las semicorcheas de contratiempo llegan tarde ({p} %)', { p: Math.round(sw.u * 100) }, 0.75);
    else if (sw && Math.abs(sw.u - 0.5) <= 0.03 && (a.onsetRegularity || 0) >= 0.8) add('Recto', 'semicorcheas en su sitio', {});
    // v2.12 · cuántos compases (si la duración encaja con el tempo medido)
    const bars = BAR_TAGS[a.loopBeats];
    if (bars) add(bars, '{b} tiempos a {bpm} BPM', { b: a.loopBeats, bpm: r1(a.loopBpm) }, a.loopFit != null && a.loopFit <= 0.03 ? 0.8 : 0.55);
    // v2.12 · dónde caen los golpes: el bombo o el bajo (ataques de los graves) y todos
    const lo = gridOf(a.lowOnsetTimes, a.loopBpm, (a.leadMs || 0) / 1000);
    if (cat === 'dloop' && lo && lo.n >= 4 && lo.on >= 0.85 && lo.cover >= 0.85 && lo.perBeat <= 1.3) add('A negras', 'los graves caen en {p} % de los tiempos', { p: pctOf(lo.cover) }, 0.8);
    const offLo = lo && lo.n >= 4 && lo.and >= 0.6 && lo.on <= 0.25, offAll = all && all.n >= 4 && all.and >= 0.6 && all.on <= 0.25;
    if (cat === 'mloop' && offLo) add('A contratiempo', 'los graves caen entre tiempo y tiempo ({p} %)', { p: pctOf(lo.and) }, 0.75);
    else if (offAll && !(lo && lo.on >= 0.6)) add('A contratiempo', 'los golpes caen entre tiempo y tiempo ({p} %)', { p: pctOf(all.and) }, 0.75);
    const swung = sw && sw.u >= 0.56;
    if (trip) add('Tresillos', '{p} % de los golpes en tresillos', { p: pctOf(all.trip) }, 0.7);
    else if (all && all.n >= 8 && !swung && all.s16 >= 0.3 && all.perBeat < 3.2) add('Sincopado', '{p} % de los golpes en las semicorcheas de en medio', { p: pctOf(all.s16) });
    // v2.12 · ¿se repite igual? (cada compás, o medio compás en loops de 2, frente al típico)
    const ss = a.segSim;
    if (Array.isArray(ss) && ss.length >= 3) {
      const last = ss[ss.length - 1], rest = ss.slice(0, -1), mr = median(rest);
      if (Math.min(...rest) >= 0.75 && mr >= 0.85 && last <= 0.7 && last <= mr - 0.15) add('Con fill', 'la última parte cambia: se parece un {p} % a las demás', { p: pctOf(last) }, 0.7);
      else if (median(ss) < 0.7) add('Con variaciones', 'cada parte cambia: se parecen un {p} % al compás típico', { p: pctOf(median(ss)) }, 0.6);
    }
  }
}

// ---------- 3 · lo medido, frente a tu colección ----------
// Medidas que se comparan entre los samples del mismo tipo (necesita al menos 12 con análisis)
const tsTail = (a) => (a.t40 != null ? a.t40 : (a.activeDur || 0) * 1000);
const TS_METRICS = {
  bright: (a) => (a.centroid ? Math.log2(a.centroid) : null),
  len: (a) => tsTail(a),
  punch: (a) => (a.crestDb != null ? a.crestDb : null),
  body: (a) => (a.bands ? (a.bands.low || 0) + (a.bands.lowmid || 0) : null),
  top: (a) => (a.bands ? (a.bands.high || 0) + (a.bands.air || 0) : null),
  noise: (a) => (a.flatness != null ? a.flatness : null),
  width: (a) => (a.stereo && a.corr != null ? 1 - a.corr : null),
  attack: (a) => (a.attackMs != null ? a.attackMs : null),
  // v2.12
  warm: (a) => (a.bands ? (a.bands.lowmid || 0) + 0.5 * (a.bands.low || 0) - (a.bands.high || 0) - (a.bands.air || 0) : null),
  air: (a) => (a.bands ? a.bands.air || 0 : null),
  mid: (a) => (a.bands ? a.bands.mid || 0 : null),
  metal: (a) => (a.flatHi != null ? a.flatHi : null),
  drop: (a) => (a.pitchTrend != null ? -a.pitchTrend : null),
  tail: (a) => (a.lowTail != null ? a.lowTail : null),
};
// rows: [{ cat, a }] → { [cat]: { n, [metric]: sorted values } }
export function collectionNorms(rows, { min = 12 } = {}) {
  const by = {};
  for (const { cat, a } of rows) {
    if (!cat || !a || !a.bands || a.error || a.silent) continue;
    const o = (by[cat] ||= { n: 0, v: {} }); o.n++;
    for (const [k, f] of Object.entries(TS_METRICS)) { const x = f(a); if (x != null && Number.isFinite(x)) (o.v[k] ||= []).push(x); }
  }
  const out = {};
  for (const [cat, o] of Object.entries(by)) { if (o.n < min) continue; out[cat] = { n: o.n }; for (const [k, v] of Object.entries(o.v)) if (v.length >= min) out[cat][k] = v.sort((x, y) => x - y); }
  return out;
}
// Dónde cae un valor entre los suyos (0–1)
const tsRank = (sorted, x) => { let lo = 0, hi = sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < x) lo = m + 1; else hi = m; } return lo / sorted.length; };
function tsRelRules(a, cat, N, add) {
  const n = N && N[cat]; if (!n) return;
  const R = (k) => { const f = TS_METRICS[k], x = f(a); return x != null && n[k] ? tsRank(n[k], x) : null; };
  const oneShot = !TS_LOOPS.has(cat), is = (...cs) => cs.includes(cat), ext = (r) => (r > 0.5 ? r : 1 - r);
  const pct = (r) => Math.round(ext(r) * 100);
  // cuanto más en el extremo, más segura (del 80 % al 100 %: 0,6–0,78)
  const A = (tag, why, r) => add(tag, why, { p: pct(r), c: cat }, Math.round((0.6 + Math.min(0.18, Math.max(0, ext(r) - 0.8) * 0.9)) * 100) / 100);
  const br = R('bright');
  if (br != null && br >= 0.85) A('Brillante', 'más brillante que el {p} % de tus {c}', br);
  if (br != null && br <= 0.15) A('Oscuro', 'más oscuro que el {p} % de tus {c}', br);
  const ln = R('len');
  if (oneShot && ln != null && ln >= 0.85) A('Largo', 'más largo que el {p} % de tus {c}', ln);
  if (oneShot && ln != null && ln <= 0.15) A('Corto', 'más corto que el {p} % de tus {c}', ln);
  if (is('snare', 'clap', 'perc', 'vox', 'tom') && ln != null && ln <= 0.2) A('Seco', 'menos cola que el {p} % de tus {c}', ln);
  const pu = R('punch');
  if (is('kick', 'snare', 'clap', 'tom', 'bass') && pu != null && pu >= 0.8 && (a.attackMs || 0) <= 10) A('Con pegada', 'más pegada que el {p} % de tus {c}', pu);
  const at = R('attack');
  if (is('kick', 'hat', 'snare', 'clap') && at != null && at >= 0.85) A('Suave', 'ataque más lento que el {p} % de tus {c}', at);
  const bo = R('body');
  if (is('snare', 'clap') && bo != null && bo >= 0.8) A('Gordo', 'más cuerpo que el {p} % de tus {c}', bo);
  if (is('snare', 'clap') && bo != null && bo <= 0.2) A('Fino', 'menos cuerpo que el {p} % de tus {c}', bo);
  const tp = R('top');
  if (cat === 'kick' && tp != null && tp >= 0.85) A('Click', 'más ataque agudo que el {p} % de tus {c}', tp);
  const no = R('noise');
  if (is('snare', 'perc', 'atmos', 'fx', 'hat', 'ohat', 'cymbal') && no != null && no >= 0.85) A('Ruidoso', 'más ruido que el {p} % de tus {c}', no);
  const wi = R('width');
  if (wi != null && wi >= 0.85 && a.corr < 0.85) A('Ancho', 'más abierto que el {p} % de tus {c} en estéreo', wi);
  // v2.12 · color del sonido
  const wa = R('warm');
  if (is('synth', 'atmos', 'vox', 'mloop', 'bass') && wa != null && wa >= 0.85 && (a.bands.lowmid || 0) >= 0.2) A('Cálido', 'más medios-graves y menos agudos que el {p} % de tus {c}', wa);
  const ai = R('air');
  if (is('hat', 'ohat', 'cymbal', 'clap', 'snare', 'atmos', 'vox', 'fx', 'perc') && ai != null && ai >= 0.85 && (a.bands.air || 0) >= 0.05) A('Aireado', 'más aire (por encima de 6 kHz) que el {p} % de tus {c}', ai);
  const mi = R('mid');
  if (is('synth', 'bass', 'vox', 'mloop', 'perc') && mi != null && mi >= 0.85 && (a.bands.mid || 0) >= 0.25) A('Nasal', 'más medios (0,5–2 kHz) que el {p} % de tus {c}', mi);
  if (is('snare', 'clap', 'dloop') && mi != null && mi <= 0.15) A('Hueco', 'menos medios que el {p} % de tus {c}', mi);
  const me = R('metal');
  if (is('hat', 'ohat', 'cymbal', 'perc', 'fx') && me != null && me <= 0.15 && ((a.bands.high || 0) + (a.bands.air || 0)) >= 0.3) A('Metálico', 'agudos con tonos sueltos en vez de ruido: más que el {p} % de tus {c}', me);
  // v2.12 · saturado o limpio
  if (is('kick', 'bass', 'synth', 'mloop', 'dloop', 'perc') && no != null && no >= 0.85 && pu != null && pu <= 0.5) A('Sucio', 'más ruido y menos dinámica que el {p} % de tus {c} (saturado)', no);
  if (is('kick', 'bass', 'synth', 'mloop') && no != null && no <= 0.15) A('Limpio', 'menos ruido y armónicos que el {p} % de tus {c}', no);
  // v2.12 · bombos: caída de tono y cola grave frente a los tuyos (casi todos caen; aquí, los que más)
  const dr = R('drop');
  if (cat === 'kick' && dr != null && dr >= 0.85 && a.pitchTrend <= -6) A('Caída de tono', 'más caída de tono que el {p} % de tus {c}', dr);
  const lt = R('tail');
  if (cat === 'kick' && lt != null && lt >= 0.85 && a.lowTail >= 0.2) A('Rumble', 'más cola grave que el {p} % de tus {c}', lt);
}

// Reglas (nombre + medido + frente a tu colección) para un sample. cat: su tipo. N: collectionNorms.
export function ruleTags(s, cat, N = null) {
  const out = [], seen = new Set(), allowed = new Set(CAT_TAGS[cat] || []);
  const push = (tag, src, why, wp, score) => { const k = tag + '|' + src; if (seen.has(k)) return; seen.add(k); out.push({ tag, src, why, wp, score }); };
  // detectTags (de antes): efectos y carácter del nombre y de lo medido
  for (const x of detectTags(s, cat)) push(x.tag, x.src, x.why, null, x.src === 'name' ? 0.8 : 0.65);
  for (const w of nameTokens(s)) { const tag = TS_WORD_TAG.get(w); if (tag) push(tag, 'name', `«${w}»`, null, 0.8); }
  const a = s.analysis;
  if (a && a.bands && !a.error && !a.silent) {
    // las reglas de una etiqueta de tipo solo valen en ese tipo; las generales (Lo-fi, Ancho…) en todos
    const add = (tag, why, wp, sc = 0.65) => { if (TS_ANY.has(tag) || allowed.has(tag)) push(tag, 'sound', why, wp, sc); };
    tsSoundRules(a, cat, add);
    const addR = (tag, why, wp, sc = 0.7) => { if (TS_ANY.has(tag) || allowed.has(tag)) push(tag, 'coll', why, wp, sc); };
    tsRelRules(a, cat, N, addR);
  }
  return out;
}
const TS_ANY = new Set(['Lo-fi', 'Ancho', 'Brillante', 'Oscuro', 'Reverse', 'Gated', ...Object.values(BAR_TAGS)]);
// v2.12 · todas las etiquetas que la herramienta puede poner sola (para saber cuáles de antes pudo poner ella)
export const SUGGESTABLE = new Set([...Object.values(CAT_TAGS).flat(), ...Object.keys(TAG_WORDS), ...DETECT_TAGS, ...TS_ANY, 'Sidechain']);

// ---------- 4 · aprendido de lo que etiquetas tú ----------
// items: [{ id, cat, tags: [], words: [], v: number[] (ya normalizado) }]
export function buildTagModel(items, { minTagged = 10 } = {}) {
  const tagged = items.filter((x) => x.tags && x.tags.length);
  const byCat = new Map(); for (const x of tagged) { if (!x.cat) continue; if (!byCat.has(x.cat)) byCat.set(x.cat, []); byCat.get(x.cat).push(x); }
  const words = new Map();
  for (const x of tagged) for (const w of new Set(x.words || [])) {
    let e = words.get(w); if (!e) words.set(w, (e = { n: 0, tags: new Map() }));
    e.n++; for (const t of x.tags) e.tags.set(t, (e.tags.get(t) || 0) + 1);
  }
  return { tagged, byCat, words, ok: tagged.length >= minTagged };
}
const tsRate = (pool, t) => pool.reduce((s, x) => s + (x.tags.includes(t) ? 1 : 0), 0) / Math.max(1, pool.length);
export function learnedTags(model, item, { k = 8 } = {}) {
  const out = [];
  if (!model || !model.ok || !item) return out;
  // a) los más parecidos de su mismo tipo (un hat no aprende de tus bombos); sin tipo, entre todos
  const pool = item.cat ? model.byCat.get(item.cat) || [] : model.tagged;
  k = Math.min(k, pool.length);
  if (item.v && pool.length >= 5) {
    const best = [];
    for (const r of pool) {
      if (r.id === item.id || !r.v) continue;
      let d = 0; for (let i = 0; i < item.v.length; i++) { const z = item.v[i] - r.v[i]; d += z * z; }
      if (best.length < k || d < best[best.length - 1].d) { best.push({ r, d }); best.sort((x, y) => x.d - y.d); if (best.length > k) best.pop(); }
    }
    const w = new Map(), n = new Map(); let tot = 0;
    for (const { r, d } of best) { const x = 1 / (Math.sqrt(d) + 0.25); tot += x; for (const t of r.tags) { w.set(t, (w.get(t) || 0) + x); n.set(t, (n.get(t) || 0) + 1); } }
    for (const [t, wt] of w) {
      const share = wt / tot, cnt = n.get(t), base = tsRate(pool, t);
      if (cnt >= 3 && share >= 0.45 && (share >= base * 1.3 || share >= 0.75)) out.push({ tag: t, src: 'learn', why: '{n} de tus {k} samples más parecidos la llevan', wp: { n: cnt, k: best.length }, score: Math.min(0.9, 0.45 + 0.45 * share) });
    }
  }
  // b) palabras del nombre que comparte con lo que ya etiquetaste
  for (const wd of new Set(item.words || [])) {
    const e = model.words.get(wd); if (!e || e.n < 3 || e.n > model.tagged.length * 0.3) continue;
    for (const [t, c] of e.tags) if (c >= 3 && c / e.n >= 0.75) out.push({ tag: t, src: 'learn', why: '«{w}» en el nombre: la llevan {n} de tus {k} samples con esa palabra', wp: { w: wd, n: c, k: e.n }, score: 0.5 + 0.35 * (c / e.n) });
  }
  return out;
}

// ---------- v2.12 · lo que tendrían casi todos los de un tipo ----------
// rows: [{ cat, list: ruleTags(…) }] → { [cat]: Set } con las etiquetas que lo medido (en absoluto) pondría a más de
// 3 de cada 4 samples de ese tipo (con al menos 8): no distinguen nada, así que no se proponen por lo medido.
export function commonTags(rows, { min = 8, share = 0.75 } = {}) {
  const by = {};
  for (const { cat, list } of rows) {
    if (!cat) continue;
    const o = (by[cat] ||= { n: 0, c: new Map() }); o.n++;
    for (const t of new Set((list || []).filter((x) => x.src === 'sound').map((x) => x.tag))) o.c.set(t, (o.c.get(t) || 0) + 1);
  }
  const out = {};
  for (const [cat, o] of Object.entries(by)) if (o.n >= min) out[cat] = new Set([...o.c].filter(([, c]) => c / o.n > share).map(([t]) => t));
  return out;
}

// ---------- v2.12 · contrarias y sinónimas ----------
// Contrarias: no se propone una si tiene (o ya se propone) la otra; si el nombre o lo aprendido dicen lo contrario que
// lo medido, gana lo primero. Sinónimas: una por grupo (la de más puntuación).
export const OPPOSITE = [['Oscuro', 'Brillante'], ['Oscuro', 'Aireado'], ['Corto', 'Largo'], ['Corto', 'Sostenido'], ['Seco', 'Largo'], ['Seco', 'Reverb'], ['Suave', 'Con pegada'], ['Gordo', 'Fino'], ['Sub', 'Fino'], ['Cálido', 'Fino'],
  ['Estático', 'Evoluciona'], ['Estático', 'Sube'], ['Estático', 'Baja'], ['Estático', 'Trémolo'], ['Estático', 'Sidechain'], ['Sube', 'Baja'], ['Grave', 'Agudo'], ['Denso', 'Minimal'], ['Con swing', 'Recto'], ['Tresillos', 'Recto'],
  ['Limpio', 'Sucio'], ['Limpio', 'Distorsión'], ['Limpio', 'Lo-fi'], ['Caída de tono', 'Subida de tono'], ['Metálico', 'Ruidoso'], ['Hueco', 'Nasal'], ['Con fill', 'Con variaciones'], ['A negras', 'A contratiempo'], ['Reverse', 'Con pegada'],
  ...Object.values(BAR_TAGS).flatMap((a, i, l) => l.slice(i + 1).map((b) => [a, b]))];
export const SYNONYM = [['Seco', 'Corto'], ['Distorsión', 'Sucio'], ['Largo', 'Sostenido'], ['Oscuro', 'Cálido'], ['Brillante', 'Aireado']];
const lc = (t) => String(t).toLowerCase();
const SRC_RANK = { name: 3, learn: 2 };
const srcRank = (x) => Math.max(...(x.srcs || [x.src]).map((s) => SRC_RANK[s] || 1));
const oppOf = (k) => OPPOSITE.filter(([a, b]) => lc(a) === k || lc(b) === k).map(([a, b]) => lc(lc(a) === k ? b : a));
// list: ordenada de más a menos puntuación
export function tidySuggestions(list, { have = [] } = {}) {
  const hv = new Set(have.map(lc));
  let out = [];
  for (const x of list) {
    const k = lc(x.tag), opp = oppOf(k);
    if (opp.some((o) => hv.has(o))) continue;
    const clash = out.filter((o) => opp.includes(lc(o.tag)));
    if (clash.length) { if (clash.every((o) => srcRank(x) > srcRank(o))) out = out.filter((o) => !clash.includes(o)); else continue; }
    const g = SYNONYM.find((gr) => gr.some((t) => lc(t) === k));
    if (g && (g.some((t) => lc(t) !== k && hv.has(lc(t))) || out.some((o) => lc(o.tag) !== k && g.some((t) => lc(t) === lc(o.tag))))) continue;
    out.push(x);
  }
  return out;
}

// ---------- juntar ----------
// common: Set de etiquetas que lo medido pondría a casi todos los de su tipo (commonTags[cat])
export function mergeSuggestions(lists, { have = [], no = [], max = 12, common = null } = {}) {
  const skip = new Set([...have, ...no].map((t) => String(t).toLowerCase())), by = new Map();
  for (const x of lists.flat()) {
    if (!x || !x.tag || skip.has(x.tag.toLowerCase())) continue;
    const key = x.tag.toLowerCase(), cur = by.get(key);
    if (!cur) { by.set(key, { tag: x.tag, score: x.score ?? 0.5, srcs: [x.src], src: x.src, why: x.why, wp: x.wp || null, more: [...(x.more || [])] }); if (x.srcs) for (const s of x.srcs) if (!by.get(key).srcs.includes(s)) by.get(key).srcs.push(s); continue; }
    if ((x.score ?? 0.5) > cur.score) { cur.more.push({ src: cur.src, why: cur.why, wp: cur.wp }); Object.assign(cur, { score: x.score, src: x.src, why: x.why, wp: x.wp || null }); }
    else cur.more.push({ src: x.src, why: x.why, wp: x.wp || null });
    if (!cur.srcs.includes(x.src)) { cur.srcs.push(x.src); cur.score = Math.min(0.98, cur.score + 0.12); }
  }
  let all = [...by.values()];
  if (common && common.size) all = all.filter((x) => !(x.srcs.every((s) => s === 'sound') && common.has(x.tag)));
  all.sort((a, b) => b.score - a.score || a.tag.localeCompare(b.tag));
  return tidySuggestions(all, { have }).slice(0, max);
}

// Todo junto para un sample: ctx = { cat, N (collectionNorms), model, item (para learnedTags), have, no, common }
export function suggestTags(s, ctx) {
  const rules = ruleTags(s, ctx.cat, ctx.N);
  const learned = ctx.model && ctx.item ? learnedTags(ctx.model, ctx.item) : [];
  return mergeSuggestions([rules, learned], { have: ctx.have || [], no: ctx.no || [], max: ctx.max || 12, common: ctx.common || null });
}
