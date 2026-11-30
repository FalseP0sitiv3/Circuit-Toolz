// core/tagsuggest.js — v3.14 · Etiquetas sugeridas.
// Tres fuentes, cada una con su porqué y sin depender de las otras:
//  1. Los ajustes del patch (y lo medido, si lo hay): reglas legibles sobre los rasgos de core/patch.js.
//  2. El nombre: palabras que dicen lo mismo que una etiqueta («slide» → Glide, «303» → Acidic).
//  3. Lo que etiquetas tú: tus etiquetas, también las que te inventes, pasan a los patches que se parecen a los que
//     ya las llevan (los más cercanos por sus ajustes) y a los que comparten una palabra del nombre con ellos.
// Lo que rechazas no vuelve a proponerse para ese sonido.
import { hasFeature } from './patch.js';

// ---------- 1 · reglas sobre los ajustes ----------
// cats: tipos de patch en los que tiene sentido (sin cats, en todos). when(H, v, M): H = rasgo del patch,
// v = parámetros decodificados, M = rasgo medido. why: el porqué, en una frase.
const HARSH = (H) => H('distortion') || H('filter-drive');
const SPREAD = (H) => H('detuned') || H('density');
const LEADISH = ['bass', 'lead', 'arp', 'sequence', 'pluck', 'stab'];
const SUSTAINY = ['pad', 'drone', 'strings', 'chords', 'keys', 'brass'];
export const TAG_RULES = [
  // cómo se toca
  { t: 'Mono', cats: LEADISH, when: (H) => H('mono'), why: 'Modo de voz mono' },
  { t: 'Glide', when: (H) => H('glide'), why: 'Portamento activo' },
  { t: 'Chord-friendly', cats: ['keys', 'chords', 'stab', 'pad', 'strings', 'brass', 'pluck'], when: (H) => H('poly'), why: 'Polifónico: admite acordes' },
  // cuánto dura
  { t: 'Short', cats: ['bass', 'chords', 'stab', 'brass', 'perc', 'arp', 'sequence'], m: ['m-percussive'], when: (H, v, M) => H('short-decay') || H('percussive') || M('m-percussive'), why: (H) => H('short-decay') ? 'Caída breve sin sustain' : 'Envolvente percusiva' },
  { t: 'Tight', cats: ['pluck', 'bell', 'perc'], when: (H) => H('short-decay'), why: 'Caída muy breve' },
  { t: 'Long', cats: ['bass', 'chords', 'brass', 'fx', 'transition'], m: ['m-sustained'], when: (H, v, M) => H('sustained') || H('long-release') || M('m-sustained'), why: (H) => H('long-release') ? 'Release largo' : 'Sostenido' },
  { t: 'Sustained', cats: ['keys', 'lead', 'brass', 'strings'], m: ['m-sustained'], when: (H, v, M) => H('sustained') || M('m-sustained'), why: 'Sostiene la nota' },
  { t: 'Percussive', cats: ['keys', 'sequence', 'pluck', 'bass'], m: ['m-percussive'], when: (H, v, M) => H('percussive') || M('m-percussive'), why: 'Envolvente percusiva' },
  { t: 'Ringing', cats: ['pluck', 'bell', 'perc', 'keys'], when: (H) => H('long-decay'), why: 'Caída larga sin sustain' },
  { t: 'Long tail', cats: ['stab', 'pluck', 'perc', 'fx'], m: ['m-long-release'], when: (H, v, M) => H('long-release') || M('m-long-release'), why: 'Cola larga al soltar' },
  { t: 'Long release', cats: ['pad', 'strings', 'drone', 'chords'], m: ['m-long-release'], when: (H, v, M) => H('long-release') || M('m-long-release'), why: 'Release largo' },
  { t: 'Slow attack', cats: ['pad', 'strings', 'drone', 'brass', 'chords', 'lead'], m: ['m-slow-attack'], when: (H, v, M) => H('slow-attack') || M('m-slow-attack'), why: 'Ataque lento' },
  { t: 'One-shot', cats: ['fx', 'perc'], when: (H) => H('percussive'), why: 'Un golpe: envolvente percusiva' },
  // color
  { t: 'Dark', m: ['m-dark'], when: (H, v, M) => (H('low-cutoff') && !H('high-res')) || M('m-dark'), why: (H, v, M) => M('m-dark') ? 'Medido: oscuro' : 'Filtro LP cerrado' },
  { t: 'Bright', m: ['m-bright'], when: (H, v, M) => (H('open-filter') && !H('pure-waves')) || M('m-bright'), why: (H, v, M) => M('m-bright') ? 'Medido: brillante' : 'Filtro LP abierto con ondas ricas' },
  { t: 'Mellow', cats: ['keys', 'pluck', 'bell', 'pad'], when: (H) => H('low-cutoff') && !HARSH(H), why: 'Filtro cerrado, sin saturación' },
  { t: 'Warm', cats: [...SUSTAINY, 'bass', 'lead', 'stab'], when: (H, v) => v['filter.type'] <= 1 && v['filter.freq'] > 40 && v['filter.freq'] < 105 && !HARSH(H) && (H('chorus') || SPREAD(H)), why: 'LP a medio abrir con chorus o desafinación' },
  { t: 'Round', cats: ['bass'], when: (H) => H('pure-waves') && !HARSH(H) && !H('high-res'), why: 'Ondas simples sin saturación' },
  { t: 'Hollow', when: (H) => H('filter-bp'), why: 'Filtro paso banda' },
  { t: 'Thin', cats: ['lead', 'pluck', 'arp', 'keys'], when: (H) => H('filter-hp') || H('high-register'), why: (H) => H('filter-hp') ? 'Filtro paso alto' : 'Transpuesto al agudo' },
  { t: 'Resonant', cats: [...LEADISH, 'chords', 'keys'], when: (H) => H('high-res'), why: 'Resonancia alta' },
  { t: 'Squelchy', cats: ['bass', 'lead', 'arp', 'sequence'], when: (H) => H('high-res') && H('filter-env'), why: 'Resonancia alta con envolvente al filtro' },
  { t: 'Acidic', when: (H) => H('acid-like'), why: 'Resonancia y envolvente corta al filtro' },
  { t: 'Gritty', cats: ['bass', 'lead', 'stab', 'perc', 'sequence'], when: HARSH, why: 'Distorsión o drive del filtro' },
  { t: 'Dirty', cats: ['keys', 'chords', 'pad', 'drone'], when: HARSH, why: 'Distorsión o drive del filtro' },
  { t: 'Screaming', cats: ['lead'], when: (H) => H('high-res') && H('open-filter') && HARSH(H), why: 'Resonancia, filtro abierto y saturación' },
  { t: 'Metallic', when: (H) => H('ringmod') || H('vsync'), why: (H) => H('ringmod') ? 'Ring mod' : 'Virtual sync' },
  { t: 'Digital', when: (H) => H('wavetable'), why: 'Ondas de tabla' },
  { t: 'Glassy', cats: ['pluck', 'bell', 'keys', 'pad'], when: (H) => (H('wavetable') || H('vsync') || H('high-register')) && !HARSH(H), why: 'Ondas digitales o registro agudo, limpio' },
  { t: 'Noisy', m: ['m-noisy'], when: (H, v, M) => H('noise') || M('m-noisy'), why: (H, v, M) => M('m-noisy') ? 'Medido: ruidoso' : 'Ruido en la mezcla' },
  { t: 'Detuned', cats: ['lead', 'brass', 'stab', 'chords', 'pad', 'strings'], when: SPREAD, why: 'Osciladores desafinados o density' },
  { t: 'Wide', when: (H) => SPREAD(H) || H('chorus'), why: 'Desafinación, density o chorus' },
  { t: 'Lush', cats: ['pad', 'strings', 'chords', 'keys'], when: (H) => SPREAD(H) && (H('chorus') || H('long-release')) && !H('percussive'), why: 'Desafinado con chorus o cola larga' },
  // registro
  { t: 'Rumble', cats: ['bass', 'drone'], when: (H) => H('deep-register') && (H('long-release') || HARSH(H) || H('lfo-mod')), why: 'Muy grave con cola, saturación o LFO' },
  { t: 'Low', cats: ['drone', 'pad', 'fx', 'perc'], m: ['m-low'], when: (H, v, M) => H('deep-register') || H('low-register') || M('m-low'), why: 'Registro grave' },
  { t: 'High', cats: ['drone', 'pad', 'fx', 'perc', 'bell'], when: (H) => H('high-register'), why: 'Transpuesto al agudo' },
  // movimiento
  { t: 'Movement', cats: ['pad', 'drone', 'strings', 'chords'], m: ['m-moving'], when: (H, v, M) => H('lfo-mod') || M('m-moving'), why: (H, v, M) => M('m-moving') ? 'Medido: se mueve' : 'Modulación por LFO' },
  { t: 'Evolving', cats: ['pad', 'drone', 'fx', 'strings'], when: (H) => H('mod-rich') || (H('lfo-mod') && H('slow-attack')), why: 'Matriz densa o LFO con ataque lento' },
  { t: 'Static', cats: ['pad', 'drone'], when: (H) => !H('lfo-mod') && !H('mod-rich') && !H('filter-env'), why: 'Sin LFO ni envolvente al filtro' },
  { t: 'Hypnotic', cats: ['arp', 'sequence', 'lead', 'bass'], when: (H) => H('lfo-mod') && !H('percussive'), why: 'Modulación por LFO sostenida' },
  { t: 'Wobbly', cats: ['bass', 'lead', 'stab'], when: (H) => H('wobble-like'), why: 'LFO rítmico sobre el filtro' },
  { t: 'Filter mod', cats: ['chords', 'stab', 'pad'], m: ['m-filter-sweep'], when: (H, v, M) => H('filter-env') || H('filter-lfo') || M('m-filter-sweep'), why: (H) => H('filter-lfo') ? 'LFO sobre el filtro' : 'Envolvente sobre el filtro' },
  { t: 'Punchy', when: (H) => H('fast-attack') && H('filter-env') && !H('long-release'), why: 'Ataque rápido con envolvente al filtro' },
  { t: 'Plucky', cats: ['bass', 'lead', 'keys', 'arp', 'sequence'], when: (H) => H('percussive') && H('filter-env'), why: 'Golpe corto con envolvente al filtro' },
  { t: 'Soft', when: (H) => H('slow-attack') && !H('high-res'), why: 'Ataque lento' },
  { t: 'Pitch drop', cats: ['perc', 'bass', 'fx'], when: (H) => H('pitch-env') && H('percussive'), why: 'Envolvente de afinación en un golpe' },
  { t: 'Pitch sweep', cats: ['fx', 'transition', 'drone'], when: (H) => H('pitch-env') && !H('percussive'), why: 'Envolvente de afinación' },
  { t: 'Tonal', cats: ['perc', 'drone', 'fx'], when: (H) => !H('noise') && (H('pure-waves') || H('pitch-env')), why: 'Ondas simples sin ruido' },
];

// ---------- 2 · palabras del nombre ----------
// Solo palabras enteras (core/classify.js · nameWords). Las de carácter (Dark, Warm…) ya las lee la clasificación.
export const TAG_WORDS = {
  Glide: ['glide', 'slide', 'slides', 'porta', 'portamento', 'legato'],
  Mono: ['mono'],
  'Chord-friendly': ['chord', 'chords', 'chd', 'poly'],
  Acidic: ['acid', '303', 'squelch', 'tb'],
  Squelchy: ['squelchy'],
  Detuned: ['detune', 'detuned', 'supersaw', 'unison'],
  Gritty: ['grit', 'gritty', 'grime', 'grimy', 'growl', 'filthy'],
  Dirty: ['dirty'],
  Rumble: ['rumble', 'rmbl'],
  Wobbly: ['wob', 'wobble', 'wobbly'],
  Hypnotic: ['hypno', 'hypnotic', 'trance', 'trancey'],
  Rolling: ['rolling', 'roller', 'roll'],
  Offbeat: ['offbeat'],
  Groovy: ['groove', 'groovy', 'funky', 'funk'],
  Dub: ['dub', 'dubby', 'dubtechno'],
  Detroit: ['detroit', 'dtw', 'motor', 'motorcity'],
  Rave: ['rave', 'raver', 'hardcore', 'hoover', 'mentasm'],
  Resonant: ['reso', 'resonant', 'resonance'],
  Screaming: ['scream', 'screamer', 'screaming'],
  Lush: ['lush'],
  Glassy: ['glass', 'glassy', 'crystal'],
  Metallic: ['metal', 'metallic', 'clang'],
  Noisy: ['noise', 'noisy', 'hiss'],
  Movement: ['moving', 'motion', 'movement', 'evolve'],
  Evolving: ['evolving', 'evolve', 'morph', 'morphing'],
  Background: ['bg', 'background', 'bed'],
  Short: ['short'],
  Long: ['long'],
  'Slow attack': ['swell', 'swells'],
  'Pitch drop': ['drop', 'zap', 'pew'],
  Melodic: ['melodic', 'melody', 'riff'],
  Hook: ['hook'],
  'Ear candy': ['candy', 'sparkle'],
  Glitch: ['glitch', 'glitchy', 'stutter'],
  Build: ['build', 'buildup', 'riser', 'rise'],
};
const WORD_TAG = new Map(); for (const [t, ws] of Object.entries(TAG_WORDS)) for (const w of ws) if (!WORD_TAG.has(w)) WORD_TAG.set(w, t);

// Etiquetas de reglas y nombre para un patch. cat: su tipo (el guardado o el propuesto). measured: rasgos medidos.
export function ruleTags(an, { cat = null, measured = [], words = [] } = {}) {
  const out = [];
  if (an) {
    const H = (id) => hasFeature(an, id), mids = new Set((measured || []).map((f) => f.id)), M = (id) => mids.has(id), v = an.decoded.v;
    for (const r of TAG_RULES) {
      if (r.cats && cat && !r.cats.includes(cat)) continue;
      if (r.cats && !cat) continue; // sin tipo, solo las generales
      let ok = false; try { ok = !!r.when(H, v, M); } catch { ok = false; }
      if (!ok) continue;
      const why = typeof r.why === 'function' ? r.why(H, v, M) : r.why, meas = !!r.m && r.m.some(M);
      out.push({ t: r.t, src: meas ? 'meas' : 'par', why, score: meas ? 0.75 : 0.6 });
    }
  }
  for (const w of words) { const t = WORD_TAG.get(w); if (t) out.push({ t, src: 'name', why: `«${w}» en el nombre`, score: 0.8 }); }
  return out;
}

// ---------- 3 · aprendido de lo que etiquetas tú ----------
// items: [{ id, root, cat, tags: [], words: [], v: Float32Array|number[] }] (todos los sonidos; los que llevan
// etiquetas tuyas son las referencias). Devuelve el modelo; learnedTags lo usa para un sonido concreto.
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
const rate = (pool, t) => pool.reduce((a, x) => a + (x.tags.includes(t) ? 1 : 0), 0) / Math.max(1, pool.length);
export function learnedTags(model, item, { k = 8 } = {}) {
  const out = [];
  if (!model || !model.ok || !item) return out;
  // a) vecinos: entre los de su mismo tipo (un pad no aprende de tus bajos); sin tipo, entre todos
  const pool = item.cat ? model.byCat.get(item.cat) || [] : model.tagged;
  k = Math.min(k, pool.length);
  if (item.v && pool.length >= 5) {
    const best = [];
    for (const r of pool) {
      if (r.id === item.id || (item.root && r.root === item.root) || !r.v) continue;
      let d = 0; for (let i = 0; i < item.v.length; i++) { const z = item.v[i] - r.v[i]; d += z * z; }
      if (best.length < k || d < best[best.length - 1].d) { best.push({ r, d }); best.sort((a, b) => a.d - b.d); if (best.length > k) best.pop(); }
    }
    const w = new Map(), n = new Map(); let tot = 0;
    for (const { r, d } of best) { const x = 1 / (Math.sqrt(d) + 0.25); tot += x; for (const t of r.tags) { w.set(t, (w.get(t) || 0) + x); n.set(t, (n.get(t) || 0) + 1); } }
    for (const [t, wt] of w) {
      const share = wt / tot, cnt = n.get(t), base = rate(pool, t);
      // más que lo habitual en sus referencias (o casi todos sus vecinos): así no se reparte lo que llevan todos
      if (cnt >= 3 && share >= 0.45 && (share >= base * 1.3 || share >= 0.75)) out.push({ t, src: 'learn', why: `${cnt} de tus ${best.length} patches más parecidos la llevan`, score: Math.min(0.9, 0.45 + 0.45 * share) });
    }
  }
  // b) palabras del nombre que comparte con lo que ya etiquetaste
  for (const wd of new Set(item.words || [])) {
    const e = model.words.get(wd); if (!e || e.n < 3 || e.n > model.tagged.length * 0.3) continue;
    for (const [t, c] of e.tags) if (c >= 3 && c / e.n >= 0.75) out.push({ t, src: 'learn', why: `«${wd}» en el nombre: la llevan ${c} de tus ${e.n} patches con esa palabra`, score: 0.5 + 0.35 * (c / e.n) });
  }
  return out;
}

// ---------- juntar ----------
// Una sugerencia por etiqueta: la puntuación más alta, un poco más si la apoyan varias fuentes, y todos los porqués.
export const SRC_LABEL = { name: 'nombre', par: 'ajustes', meas: 'medido', learn: 'aprendido' };
export function mergeSuggestions(lists, { have = [], no = [], max = 12 } = {}) {
  const skip = new Set([...have, ...no].map((t) => String(t).toLowerCase())), by = new Map();
  for (const x of lists.flat()) {
    if (!x || !x.t || skip.has(x.t.toLowerCase())) continue;
    const key = x.t.toLowerCase(), cur = by.get(key);
    if (!cur) { by.set(key, { t: x.t, score: x.score ?? 0.5, srcs: [x.src], whys: [x.why].filter(Boolean) }); continue; }
    cur.score = Math.max(cur.score, x.score ?? 0.5);
    if (!cur.srcs.includes(x.src)) { cur.srcs.push(x.src); cur.score = Math.min(0.98, cur.score + 0.12); }
    if (x.why && !cur.whys.includes(x.why)) cur.whys.push(x.why);
  }
  return [...by.values()].map((x) => ({ ...x, src: x.srcs[0], why: x.whys.join(' · ') })).sort((a, b) => b.score - a.score || a.t.localeCompare(b.t)).slice(0, max);
}
