// core/tagsuggest.js — v2.10 · Etiquetas sugeridas.
// Cuatro fuentes, cada una con su porqué:
//  1. El nombre (efectos y carácter: verb, dly, lofi, swing…).
//  2. Lo medido, en absoluto: archivo de baja resolución, estéreo ancho, nota clara, mucho sub, swing, densidad…
//  3. Lo medido, frente a tu colección: «más brillante que el 85 % de tus Hats». Se calcula por tipo de sample, así
//     «Brillante» quiere decir lo mismo en un hat que en un bombo: lo es entre los suyos.
//  4. Lo que etiquetas tú: tus etiquetas, también las que te inventes, pasan a los samples que suenan parecido a los
//     que ya las llevan (de su mismo tipo) y a los que comparten una palabra del nombre con ellos.
// Los porqués llevan {marcas} para traducirlos en la interfaz con t(why, wp).
import { detectTags, wordsOf, nameTokens } from './taxonomy.js';

// Etiquetas útiles por tipo de sample: lo que no dicen la categoría ni la subcarpeta. Se pueden cambiar en
// Carpetas y etiquetas (S.set.catTags).
export const CAT_TAGS = {
  kick: ['Con pegada', 'Sub', 'Click', 'Corto', 'Largo', 'Afinado', 'Sucio', 'Suave'],
  snare: ['Seco', 'Gordo', 'Fino', 'Brillante', 'Oscuro', 'Ruidoso', 'Corto', 'Largo'],
  clap: ['Seco', 'Gordo', 'Fino', 'Brillante', 'Oscuro', 'Corto', 'Largo', 'Ancho'],
  hat: ['Corto', 'Largo', 'Brillante', 'Oscuro', 'Metálico', 'Lo-fi', 'Ancho', 'Suave'],
  ohat: ['Corto', 'Largo', 'Brillante', 'Oscuro', 'Metálico', 'Ancho'],
  cymbal: ['Brillante', 'Oscuro', 'Largo', 'Metálico', 'Ancho', 'Lo-fi'],
  tom: ['Afinado', 'Grave', 'Agudo', 'Corto', 'Largo', 'Con pegada'],
  perc: ['Afinado', 'Madera', 'Metálico', 'Corto', 'Largo', 'Seco', 'Ruidoso'],
  bass: ['Sub', 'Afinado', 'Corto', 'Largo', 'Sucio', 'Con pegada', 'Oscuro', 'Brillante'],
  synth: ['Afinado', 'Acorde', 'Corto', 'Largo', 'Brillante', 'Oscuro', 'Ancho', 'Evoluciona'],
  atmos: ['Oscuro', 'Brillante', 'Ancho', 'Evoluciona', 'Estático', 'Ruidoso', 'Grave'],
  fx: ['Sube', 'Baja', 'Corto', 'Largo', 'Ruidoso', 'Metálico', 'Ancho'],
  vox: ['Seco', 'Corto', 'Largo', 'Grave', 'Agudo', 'Afinado'],
  dloop: ['Con swing', 'Recto', 'Denso', 'Minimal', 'Ancho', 'Lo-fi', 'Sucio'],
  mloop: ['Con swing', 'Recto', 'Afinado', 'Denso', 'Minimal', 'Ancho', 'Evoluciona'],
};
export const catTagsOf = (set, cat) => (cat ? (set && Array.isArray(set[cat]) ? set[cat] : CAT_TAGS[cat] || []) : []);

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
  '808': ['808', 'tr808'],
  '909': ['909', 'tr909'],
  '707': ['707', 'tr707'],
  '606': ['606', 'tr606'],
};
const TS_WORD_TAG = new Map(); for (const [t, ws] of Object.entries(TAG_WORDS)) for (const w of ws) if (!TS_WORD_TAG.has(w)) TS_WORD_TAG.set(w, t);

// ---------- 2 · lo medido, en absoluto ----------
const TS_LOOPS = new Set(['dloop', 'mloop']);
const tsNote = (m) => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][((Math.round(m) % 12) + 12) % 12] + (Math.floor(Math.round(m) / 12) - 2);
// Swing: dentro de cada corchea, dónde caen las semicorcheas de contratiempo (0,5 = recto; 0,6–0,7 = con swing)
export function swingOf(a) {
  const bpm = a && a.loopBpm, ts = a && a.onsetTimes;
  if (!bpm || !ts || ts.length < 8) return null;
  const e8 = 60 / bpm / 2, t0 = ts[0], us = [];
  for (const t of ts) { const u = (((t - t0) / e8) % 1 + 1) % 1; if (u > 0.3 && u < 0.85) us.push(u); }
  if (us.length < 4) return null;
  us.sort((x, y) => x - y);
  return { u: us[us.length >> 1], n: us.length };
}
function tsSoundRules(a, cat, add) {
  const oneShot = !TS_LOOPS.has(cat);
  if (a.sr && a.sr <= 32000) add('Lo-fi', 'archivo a {k} kHz', { k: Math.round(a.sr / 100) / 10 });
  else if (a.bits && a.bits <= 12) add('Lo-fi', 'archivo de {b} bits', { b: a.bits });
  else if (['hat', 'ohat', 'cymbal'].includes(cat) && a.rolloff && a.rolloff < 5000) add('Lo-fi', 'sin agudos por encima de {k} kHz', { k: Math.round(a.rolloff / 100) / 10 });
  if (a.stereo && a.corr != null && a.corr < 0.5) add('Ancho', 'estéreo ancho (correlación {c})', { c: Math.round(a.corr * 100) / 100 });
  const lows = (a.bands.sub || 0);
  if (['kick', 'bass'].includes(cat) && lows >= 0.3) add('Sub', '{p} % de la energía por debajo de 60 Hz', { p: Math.round(lows * 100) });
  if (['kick', 'tom', 'perc', 'bass', 'synth', 'vox', 'mloop'].includes(cat) && a.f0conf >= 0.85 && !a.chordLike && a.midi != null) add('Afinado', 'nota clara: {n}', { n: tsNote(a.midi) });
  if (['synth', 'mloop'].includes(cat) && a.chordLike) add('Acorde', 'suena a acorde, sin una nota clara', {});
  if (cat === 'tom' && a.f0conf >= 0.7 && a.f0) { if (a.f0 < 110) add('Grave', 'tono de {f} Hz', { f: Math.round(a.f0) }); else if (a.f0 > 220) add('Agudo', 'tono de {f} Hz', { f: Math.round(a.f0) }); }
  if (cat === 'vox' && a.f0conf >= 0.7 && a.f0) { if (a.f0 < 160) add('Grave', 'tono de {f} Hz', { f: Math.round(a.f0) }); else if (a.f0 > 260) add('Agudo', 'tono de {f} Hz', { f: Math.round(a.f0) }); }
  if (['fx', 'atmos', 'synth'].includes(cat) && a.brightTrend >= 0.6) add('Sube', 'el brillo sube {o} octavas', { o: Math.round(a.brightTrend * 10) / 10 });
  if (['fx', 'atmos', 'synth'].includes(cat) && a.brightTrend <= -0.6) add('Baja', 'el brillo baja {o} octavas', { o: Math.round(-a.brightTrend * 10) / 10 });
  if (['atmos', 'synth', 'mloop'].includes(cat) && (a.activeDur || 0) >= 1.5) {
    if (Math.abs(a.brightTrend || 0) >= 0.35 || (a.envDepthDb || 0) >= 12) add('Evoluciona', 'cambia de brillo o de nivel a lo largo del sonido', {});
    else if (cat === 'atmos' && (a.envDepthDb || 0) <= 4 && Math.abs(a.brightTrend || 0) < 0.15) add('Estático', 'nivel y brillo constantes', {});
  }
  if (cat === 'atmos' && (a.bands.sub + a.bands.low + a.bands.lowmid) > 0.65) add('Grave', 'la mayor parte de la energía por debajo de 500 Hz', {});
  if (!oneShot && a.loopBpm && a.activeDur) {
    const per = (a.onsets || 0) / (a.activeDur * a.loopBpm / 60);
    if (per >= 3) add('Denso', '{n} golpes por tiempo', { n: Math.round(per * 10) / 10 });
    else if (per > 0 && per <= 1.2) add('Minimal', '{n} golpes por tiempo', { n: Math.round(per * 10) / 10 });
    const sw = swingOf(a);
    if (sw && sw.u >= 0.56) add('Con swing', 'las semicorcheas de contratiempo llegan tarde ({p} %)', { p: Math.round(sw.u * 100) });
    else if (sw && Math.abs(sw.u - 0.5) <= 0.03 && (a.onsetRegularity || 0) >= 0.8) add('Recto', 'semicorcheas en su sitio', {});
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
  const oneShot = !TS_LOOPS.has(cat), pct = (r) => Math.round((r > 0.5 ? r : 1 - r) * 100);
  const br = R('bright');
  if (br != null && br >= 0.85) add('Brillante', 'más brillante que el {p} % de tus {c}', { p: pct(br), c: cat });
  if (br != null && br <= 0.15) add('Oscuro', 'más oscuro que el {p} % de tus {c}', { p: pct(br), c: cat });
  const ln = R('len');
  if (oneShot && ln != null && ln >= 0.85) add('Largo', 'más largo que el {p} % de tus {c}', { p: pct(ln), c: cat });
  if (oneShot && ln != null && ln <= 0.15) add('Corto', 'más corto que el {p} % de tus {c}', { p: pct(ln), c: cat });
  if (['snare', 'clap', 'perc', 'vox'].includes(cat) && ln != null && ln <= 0.2) add('Seco', 'menos cola que el {p} % de tus {c}', { p: pct(ln), c: cat });
  const pu = R('punch');
  if (['kick', 'snare', 'clap', 'tom', 'bass'].includes(cat) && pu != null && pu >= 0.8 && (a.attackMs || 0) <= 10) add('Con pegada', 'más pegada que el {p} % de tus {c}', { p: pct(pu), c: cat });
  const at = R('attack');
  if (['kick', 'hat', 'snare', 'clap'].includes(cat) && at != null && at >= 0.85) add('Suave', 'ataque más lento que el {p} % de tus {c}', { p: pct(at), c: cat });
  const bo = R('body');
  if (['snare', 'clap'].includes(cat) && bo != null && bo >= 0.8) add('Gordo', 'más cuerpo que el {p} % de tus {c}', { p: pct(bo), c: cat });
  if (['snare', 'clap'].includes(cat) && bo != null && bo <= 0.2) add('Fino', 'menos cuerpo que el {p} % de tus {c}', { p: pct(bo), c: cat });
  const tp = R('top');
  if (cat === 'kick' && tp != null && tp >= 0.85) add('Click', 'más ataque agudo que el {p} % de tus {c}', { p: pct(tp), c: cat });
  const no = R('noise');
  if (['snare', 'perc', 'atmos', 'fx', 'hat'].includes(cat) && no != null && no >= 0.85) add('Ruidoso', 'más ruido que el {p} % de tus {c}', { p: pct(no), c: cat });
  const wi = R('width');
  if (wi != null && wi >= 0.85 && a.corr < 0.85) add('Ancho', 'más abierto que el {p} % de tus {c} en estéreo', { p: pct(wi), c: cat });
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
    const add = (tag, why, wp) => { if (TS_ANY.has(tag) || allowed.has(tag)) push(tag, 'sound', why, wp, 0.65); };
    tsSoundRules(a, cat, add);
    const addR = (tag, why, wp) => { if (TS_ANY.has(tag) || allowed.has(tag)) push(tag, 'coll', why, wp, 0.7); };
    tsRelRules(a, cat, N, addR);
  }
  return out;
}
const TS_ANY = new Set(['Lo-fi', 'Ancho', 'Brillante', 'Oscuro']);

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

// ---------- juntar ----------
export function mergeSuggestions(lists, { have = [], no = [], max = 12 } = {}) {
  const skip = new Set([...have, ...no].map((t) => String(t).toLowerCase())), by = new Map();
  for (const x of lists.flat()) {
    if (!x || !x.tag || skip.has(x.tag.toLowerCase())) continue;
    const key = x.tag.toLowerCase(), cur = by.get(key);
    if (!cur) { by.set(key, { tag: x.tag, score: x.score ?? 0.5, srcs: [x.src], src: x.src, why: x.why, wp: x.wp || null, more: [] }); continue; }
    if ((x.score ?? 0.5) > cur.score) { cur.more.push({ src: cur.src, why: cur.why, wp: cur.wp }); Object.assign(cur, { score: x.score, src: x.src, why: x.why, wp: x.wp || null }); }
    else cur.more.push({ src: x.src, why: x.why, wp: x.wp || null });
    if (!cur.srcs.includes(x.src)) { cur.srcs.push(x.src); cur.score = Math.min(0.98, cur.score + 0.12); }
  }
  return [...by.values()].sort((a, b) => b.score - a.score || a.tag.localeCompare(b.tag)).slice(0, max);
}

// Todo junto para un sample: ctx = { cat, N (collectionNorms), model, item (para learnedTags), have, no }
export function suggestTags(s, ctx) {
  const rules = ruleTags(s, ctx.cat, ctx.N);
  const learned = ctx.model && ctx.item ? learnedTags(ctx.model, ctx.item) : [];
  return mergeSuggestions([rules, learned], { have: ctx.have || [], no: ctx.no || [], max: ctx.max || 12 });
}
