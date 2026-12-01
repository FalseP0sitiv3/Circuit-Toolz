// core/tagsuggest.js — v3.14 · Etiquetas sugeridas (v3.16: descriptores frente a los de su tipo, contrarios y sinónimos).
// Tres fuentes, cada una con su porqué y sin depender de las otras:
//  1. Los ajustes del patch (y lo medido, si lo hay): reglas legibles sobre los rasgos de core/patch.js.
//  2. El nombre: palabras que dicen lo mismo que una etiqueta («slide» → Glide, «303» → Acidic).
//  3. Lo que etiquetas tú: tus etiquetas, también las que te inventes, pasan a los patches que se parecen a los que
//     ya las llevan (los más cercanos por sus ajustes) y a los que comparten una palabra del nombre con ellos.
// Lo que rechazas no vuelve a proponerse para ese sonido.
import { hasFeature } from './patch.js';
import { descriptors } from './timbre.js';

// ---------- 1 · reglas sobre los ajustes ----------
// Dos clases de regla (v3.16):
//  · hechos (TAG_RULES): lo que el patch tiene sí o sí (modo de voz, portamento, ring mod, LFO al tempo…).
//    cats: tipos de patch en los que tiene sentido (sin cats, en todos). when(H, v, M, X): H = rasgo del patch,
//    v = parámetros decodificados, M = rasgo medido, X = descriptores de core/timbre.js. why: el porqué.
//  · descriptores (DESC_RULES): brillo, duración, ataque, saturación, movimiento, anchura, resonancia y peso en
//    graves (core/timbre.js). Cuentan si el valor pasa un umbral absoluto y, cuando hay al menos 8 de su tipo, si
//    además está en el extremo de los de su tipo (q = percentil): «más oscuro que 8 de cada 10 de tus Bass».
// Un hecho que llevarían casi todos los de su tipo (más de 3 de cada 4) no distingue nada y no se propone, salvo
// Mono y Poly, que se pueden poner siempre.
const HARSH = (H) => H('distortion') || H('filter-drive');
const SPREAD = (H) => H('detuned') || H('density');
const LEADISH = ['bass', 'lead', 'arp', 'sequence', 'pluck', 'stab'];
const SUSTAINY = ['pad', 'drone', 'strings', 'chords', 'keys', 'brass'];
export const VOICE_TAGS = ['Mono', 'Poly'];
export const TAG_RULES = [
  // cómo se toca
  { t: 'Mono', keep: true, score: 0.95, when: (H) => H('mono'), why: (H, v) => (v['voice.poly'] === 1 ? 'Modo de voz Mono auto-glide' : 'Modo de voz Mono') },
  { t: 'Poly', keep: true, score: 0.95, when: (H) => H('poly'), why: 'Modo de voz Poly: admite acordes' },
  { t: 'Glide', when: (H) => H('glide'), why: 'Portamento activo' },
  { t: 'Dynamic', when: (H, v, M, X) => X.velocity, why: 'Responde a la fuerza con que tocas los pads (velocity)' },
  // cuánto dura (lo relativo, en DESC_RULES)
  { t: 'Tight', cats: ['pluck', 'bell', 'perc'], when: (H) => H('short-decay'), why: 'Caída muy breve' },
  { t: 'Sustained', cats: ['keys', 'lead', 'brass', 'strings'], m: ['m-sustained'], when: (H, v, M) => H('sustained') || M('m-sustained'), why: 'Sostiene la nota' },
  { t: 'Percussive', cats: ['keys', 'sequence', 'pluck', 'bass'], m: ['m-percussive'], when: (H, v, M) => H('percussive') || M('m-percussive'), why: 'Envolvente percusiva' },
  { t: 'Ringing', cats: ['pluck', 'bell', 'perc', 'keys'], when: (H) => H('long-decay'), why: 'Caída larga sin sustain' },
  { t: 'Long tail', cats: ['stab', 'pluck', 'perc', 'fx'], m: ['m-long-release'], when: (H, v, M) => H('long-release') || M('m-long-release'), why: 'Cola larga al soltar' },
  { t: 'Long release', cats: ['pad', 'strings', 'drone', 'chords'], m: ['m-long-release'], when: (H, v, M) => H('long-release') || M('m-long-release'), why: 'Release largo' },
  { t: 'Slow attack', cats: ['pad', 'strings', 'drone', 'brass', 'chords', 'lead'], m: ['m-slow-attack'], when: (H, v, M) => H('slow-attack') || M('m-slow-attack'), why: 'Ataque lento' },
  { t: 'One-shot', cats: ['fx', 'perc'], when: (H) => H('percussive'), why: 'Un golpe: envolvente percusiva' },
  // color
  { t: 'Mellow', cats: ['keys', 'pluck', 'bell', 'pad'], when: (H) => H('low-cutoff') && !HARSH(H), why: 'Filtro cerrado, sin saturación' },
  { t: 'Warm', cats: [...SUSTAINY, 'bass', 'lead', 'stab'], when: (H, v) => v['filter.type'] <= 1 && v['filter.freq'] > 40 && v['filter.freq'] < 105 && !HARSH(H) && (H('chorus') || SPREAD(H)), why: 'LP a medio abrir con chorus o desafinación' },
  { t: 'Round', cats: ['bass'], when: (H) => H('pure-waves') && !HARSH(H) && !H('high-res'), why: 'Ondas simples sin saturación' },
  { t: 'Reese', cats: ['bass'], when: (H, v, M, X) => SPREAD(H) && X.rich >= 0.7 && X.length >= 0.45 && H('low-register'), why: 'Ondas ricas desafinadas, sostenido y grave' },
  { t: 'Hollow', when: (H) => H('filter-bp'), why: 'Filtro paso banda' },
  { t: 'Thin', cats: ['lead', 'pluck', 'arp', 'keys'], when: (H) => H('filter-hp') || H('high-register'), why: (H) => H('filter-hp') ? 'Filtro paso alto' : 'Transpuesto al agudo' },
  { t: 'Squelchy', cats: ['bass', 'lead', 'arp', 'sequence'], when: (H) => H('high-res') && H('filter-env'), why: 'Resonancia alta con envolvente al filtro' },
  { t: 'Acidic', when: (H) => H('acid-like'), why: 'Resonancia y envolvente corta al filtro' },
  { t: 'Screaming', cats: ['lead'], when: (H) => H('high-res') && H('open-filter') && HARSH(H), why: 'Resonancia, filtro abierto y saturación' },
  { t: 'Industrial', score: 0.5, cats: ['bass', 'lead', 'stab', 'perc', 'fx', 'drone', 'sequence', 'arp'], when: (H, v, M, X) => X.grit >= 0.5 && (H('noise') || H('ringmod') || H('vsync') || [v['osc1.wave'], v['osc2.wave']].some((w) => w >= 18 && w <= 20)), why: 'Muy saturado, con ruido, ring mod u ondas digitales' },
  { t: 'Metallic', when: (H) => H('ringmod') || H('vsync'), why: (H) => H('ringmod') ? 'Ring mod' : 'Virtual sync' },
  { t: 'Digital', when: (H) => H('wavetable'), why: 'Ondas de tabla' },
  { t: 'Vocal', when: (H, v, M, X) => X.vocal, why: 'Ondas «Digital vocal»' },
  { t: 'Glassy', cats: ['pluck', 'bell', 'keys', 'pad'], when: (H) => (H('wavetable') || H('vsync') || H('high-register')) && !HARSH(H), why: 'Ondas digitales o registro agudo, limpio' },
  { t: 'Noisy', m: ['m-noisy'], when: (H, v, M) => H('noise') || M('m-noisy'), why: (H, v, M) => M('m-noisy') ? 'Medido: ruidoso' : 'Ruido en la mezcla' },
  { t: 'Detuned', cats: ['lead', 'brass', 'stab', 'chords', 'pad', 'strings'], when: SPREAD, why: 'Osciladores desafinados o density' },
  { t: 'Lush', cats: ['pad', 'strings', 'chords', 'keys'], when: (H) => SPREAD(H) && (H('chorus') || H('long-release')) && !H('percussive'), why: 'Desafinado con chorus o cola larga' },
  // registro
  { t: 'Rumble', cats: ['bass', 'drone'], when: (H) => H('deep-register') && (H('long-release') || HARSH(H) || H('lfo-mod')), why: 'Muy grave con cola, saturación o LFO' },
  { t: 'Low', cats: ['drone', 'pad', 'fx', 'perc'], m: ['m-low'], when: (H, v, M) => H('deep-register') || H('low-register') || M('m-low'), why: 'Registro grave' },
  { t: 'High', cats: ['drone', 'pad', 'fx', 'perc', 'bell'], when: (H) => H('high-register'), why: 'Transpuesto al agudo' },
  // movimiento
  { t: 'Synced', when: (H, v, M, X) => X.synced.length > 0, why: (H, v, M, X) => `LFO ${X.synced.join(' y ')} al tempo: se mueve a ritmo` },
  { t: 'Evolving', cats: ['pad', 'drone', 'fx', 'strings'], when: (H) => H('mod-rich') || (H('lfo-mod') && H('slow-attack')), why: 'Matriz densa o LFO con ataque lento' },
  { t: 'Hypnotic', cats: ['arp', 'sequence', 'lead', 'bass'], when: (H) => H('lfo-mod') && !H('percussive'), why: 'Modulación por LFO sostenida' },
  { t: 'Wobbly', cats: ['bass', 'lead', 'stab'], when: (H) => H('wobble-like'), why: 'LFO rítmico sobre el filtro' },
  { t: 'Filter mod', cats: ['chords', 'stab', 'pad'], m: ['m-filter-sweep'], when: (H, v, M) => H('filter-env') || H('filter-lfo') || M('m-filter-sweep'), why: (H) => H('filter-lfo') ? 'LFO sobre el filtro' : 'Envolvente sobre el filtro' },
  { t: 'Punchy', when: (H) => H('fast-attack') && H('filter-env') && !H('long-release'), why: 'Ataque rápido con envolvente al filtro' },
  { t: 'Plucky', cats: ['bass', 'lead', 'keys', 'arp', 'sequence'], when: (H) => H('percussive') && H('filter-env'), why: 'Golpe corto con envolvente al filtro' },
  { t: 'Pitch drop', cats: ['perc', 'bass', 'fx'], when: (H) => H('pitch-env') && H('percussive'), why: 'Envolvente de afinación en un golpe' },
  { t: 'Pitch sweep', cats: ['fx', 'transition', 'drone'], when: (H) => H('pitch-env') && !H('percussive'), why: 'Envolvente de afinación' },
  { t: 'Tonal', cats: ['perc', 'drone', 'fx'], when: (H) => !H('noise') && (H('pure-waves') || H('pitch-env')), why: 'Ondas simples sin ruido' },
];
// d: descriptor; lo / hi: umbral absoluto; q: percentil dentro de su tipo; rel: cómo se dice la comparación.
const NOT_LONG = ['pad', 'drone', 'strings', 'transition'];
export const DESC_RULES = [
  { t: 'Dark', d: 'bright', lo: 0.36, q: 0.3, m: ['m-dark'], why: 'Filtro cerrado y ondas suaves', rel: 'más oscuro que', mwhy: 'Medido: oscuro' },
  { t: 'Bright', d: 'bright', hi: 0.6, q: 0.7, m: ['m-bright'], why: 'Filtro abierto y ondas ricas', rel: 'más brillante que', mwhy: 'Medido: brillante' },
  { t: 'Short', d: 'length', lo: 0.3, q: 0.3, not: NOT_LONG, m: ['m-percussive'], why: 'Envolvente corta', rel: 'más corto que', mwhy: 'Medido: corto' },
  { t: 'Long', d: 'length', hi: 0.62, q: 0.7, cats: ['bass', 'chords', 'brass', 'fx', 'transition', 'stab', 'lead', 'arp', 'sequence', 'keys'], m: ['m-sustained'], why: 'Sostiene o tiene cola larga', rel: 'más largo que', mwhy: 'Medido: sostenido' },
  { t: 'Soft', d: 'attack', hi: 0.3, q: 0.75, also: (X) => X.reso < 0.6, why: 'Ataque lento', rel: 'entra más despacio que' },
  { t: 'Gritty', d: 'grit', hi: 0.35, q: 0.7, cats: ['bass', 'lead', 'stab', 'perc', 'sequence', 'arp', 'fx', 'brass'], why: 'Distorsión, drive, ruido o ring mod', rel: 'más saturado que' },
  { t: 'Dirty', d: 'grit', hi: 0.35, q: 0.7, cats: ['keys', 'chords', 'pad', 'drone', 'strings', 'pluck', 'bell'], why: 'Distorsión, drive, ruido o ring mod', rel: 'más saturado que' },
  { t: 'Wide', d: 'width', hi: 0.35, q: 0.7, why: 'Density, desafinación o chorus', rel: 'más ancho que' },
  { t: 'Movement', d: 'movement', hi: 0.3, q: 0.7, cats: ['pad', 'drone', 'strings', 'chords'], m: ['m-moving'], why: 'Modulación por LFO o envolventes', rel: 'se mueve más que', mwhy: 'Medido: se mueve' },
  { t: 'Static', d: 'movement', lo: 0.05, q: 0.3, cats: ['pad', 'drone'], why: 'Sin LFO ni envolventes que lo muevan', rel: 'más quieto que' },
  { t: 'Resonant', d: 'reso', hi: 0.6, q: 0.75, cats: [...LEADISH, 'chords', 'keys'], why: 'Resonancia alta', rel: 'más resonante que' },
  { t: 'Sub', d: 'weight', hi: 0.55, q: 0.7, cats: ['bass', 'drone'], also: (X, H) => X.grit < 0.25 && X.bright < 0.42 && X.reso < 0.45 && !H('filter-env') && H('low-register'), why: 'Grave, ondas suaves y sin saturación', rel: 'con más peso en graves que' },
];
const fit = (r, cat) => (r.cats ? !!cat && r.cats.includes(cat) : r.not ? !cat || !r.not.includes(cat) : true);
const tens = (x) => Math.max(6, Math.min(9, Math.round(x * 10))); // el propio sonido cuenta: nunca «10 de cada 10»
// ---------- 2 · palabras del nombre ----------
// Solo palabras enteras (core/classify.js · nameWords). Las de carácter (Dark, Warm…) ya las lee la clasificación.
export const TAG_WORDS = {
  Glide: ['glide', 'slide', 'slides', 'porta', 'portamento', 'legato'],
  Mono: ['mono', 'monophonic'],
  Poly: ['poly', 'polyphonic'],
  'Chord-friendly': ['chord', 'chords', 'chd'],
  Sub: ['sub', 'subby', 'subbass'],
  Reese: ['reese'],
  Industrial: ['industrial', 'ebm', 'factory', 'warehouse', 'steel'],
  Raw: ['raw'],
  Minimal: ['minimal', 'minimalist'],
  Deep: ['deep'],
  Vocal: ['vox', 'vocal', 'voice', 'choir', 'formant'],
  Gated: ['gate', 'gated'],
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
// X: descriptores (core/timbre.js). pct(d, x): percentil frente a los de su tipo (o null). catLabel: «Bass».
// common(t): parte de los de su tipo que lo llevarían (los hechos que llevan casi todos no se proponen).
export function ruleTags(an, { cat = null, measured = [], words = [], X = null, pct = null, catLabel = '', common = null } = {}) {
  const out = [];
  if (an) {
    const H = (id) => hasFeature(an, id), mids = new Set((measured || []).map((f) => f.id)), M = (id) => mids.has(id), v = an.decoded.v;
    const x = X || descriptors(an);
    for (const r of TAG_RULES) {
      if (r.cats && cat && !r.cats.includes(cat)) continue;
      if (r.cats && !cat) continue; // sin tipo, solo las generales
      let ok = false; try { ok = !!r.when(H, v, M, x); } catch { ok = false; }
      if (!ok) continue;
      if (!r.keep && common && cat && common(r.t) > 0.75) continue;
      const why = typeof r.why === 'function' ? r.why(H, v, M, x) : r.why, meas = !!r.m && r.m.some(M);
      out.push({ t: r.t, src: meas ? 'meas' : 'par', why, score: r.score ?? (meas ? 0.75 : 0.6) });
    }
    for (const r of DESC_RULES) {
      if (!fit(r, cat)) continue;
      const meas = !!r.m && r.m.some(M), val = x[r.d];
      if (meas) { out.push({ t: r.t, src: 'meas', why: r.mwhy || r.why, score: 0.75 }); continue; }
      const absOk = r.lo != null ? val <= r.lo : val >= r.hi;
      if (!absOk || (r.also && !r.also(x, H))) continue;
      const pc = pct && cat ? pct(r.d, val) : null;
      if (pc != null && (r.lo != null ? pc > r.q : pc < r.q)) continue;
      const ext = pc == null ? 0 : r.lo != null ? 1 - pc : pc;
      const why = pc == null ? r.why : `${r.why} · ${r.rel} ${tens(ext)} de cada 10 de tus ${catLabel || 'patches de su tipo'}`;
      out.push({ t: r.t, src: 'par', why, score: pc == null ? 0.6 : Math.min(0.88, 0.6 + 0.3 * ext) });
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
    const gen = wd.startsWith('#g') ? wd.slice(2) : null;
    for (const [t, c] of e.tags) if (c >= 3 && c / e.n >= 0.75) out.push({ t, src: 'learn', why: gen ? `Código de género ${gen} de Novation: la llevan ${c} de tus ${e.n} patches con ese código` : `«${wd}» en el nombre: la llevan ${c} de tus ${e.n} patches con esa palabra`, score: 0.5 + 0.35 * (c / e.n) });
  }
  return out;
}

// ---------- juntar ----------
// Una sugerencia por etiqueta: la puntuación más alta, un poco más si la apoyan varias fuentes, y todos los porqués.
export const SRC_LABEL = { name: 'nombre', par: 'ajustes', meas: 'medido', learn: 'aprendido' };
// Contrarios: no se propone uno si tiene (o ya se propone, con más puntuación) el otro. Sinónimos: uno por grupo, el
// de su tipo de patch si está entre sus etiquetas (prefer) y, si no, el de más puntuación.
export const OPPOSITE = [['Dark', 'Bright'], ['Mellow', 'Bright'], ['Dark', 'Glassy'], ['Short', 'Long'], ['Short', 'Sustained'], ['Short', 'Long tail'], ['Tight', 'Long'], ['Tight', 'Ringing'], ['Static', 'Movement'], ['Static', 'Evolving'], ['Static', 'Wobbly'], ['Static', 'Hypnotic'], ['Static', 'Synced'], ['Soft', 'Punchy'], ['Soft', 'Plucky'], ['Slow attack', 'Punchy'], ['Mono', 'Poly'], ['Low', 'High'], ['Sub', 'Thin'], ['Round', 'Gritty']];
export const SYNONYM = [['Short', 'Tight', 'One-shot'], ['Long', 'Long tail', 'Long release', 'Sustained'], ['Gritty', 'Dirty', 'Distorted'], ['Soft', 'Slow attack']];
const lc = (t) => String(t).toLowerCase();
// Si el nombre, lo medido o lo aprendido de ti dicen lo contrario que los ajustes, gana lo primero («Dark Pad» con el
// filtro abierto no se propone «Bright»).
const strong = (x) => (x.srcs || [x.src]).some((s) => s === 'name' || s === 'meas' || s === 'learn');
export function tidySuggestions(list, { have = [], prefer = [] } = {}) {
  const hv = new Set(have.map(lc)), pf = prefer.map(lc), rank = (t) => { const i = pf.indexOf(lc(t)); return i < 0 ? 99 : i; };
  let out = [];
  for (const x of list) {
    const k = lc(x.t), opp = OPPOSITE.filter(([a, b]) => lc(a) === k || lc(b) === k).map(([a, b]) => lc(lc(a) === k ? b : a));
    if (opp.some((o) => hv.has(o))) continue;
    const clash = out.filter((o) => opp.includes(lc(o.t)));
    if (clash.length) { if (strong(x) && !clash.some(strong)) out = out.filter((o) => !clash.includes(o)); else continue; }
    const g = SYNONYM.find((gr) => gr.some((t) => lc(t) === k));
    if (g) {
      if (g.some((t) => lc(t) !== k && hv.has(lc(t)))) continue;
      const i = out.findIndex((o) => g.some((t) => lc(t) === lc(o.t)));
      if (i >= 0) { if (rank(x.t) < rank(out[i].t)) out[i] = { ...x, score: Math.max(x.score, out[i].score), why: [x.why, out[i].why].filter(Boolean).join(' · ') }; continue; }
    }
    out.push(x);
  }
  return out;
}
export function mergeSuggestions(lists, { have = [], no = [], max = 12, prefer = [] } = {}) {
  const skip = new Set([...have, ...no].map((t) => String(t).toLowerCase())), by = new Map();
  for (const x of lists.flat()) {
    if (!x || !x.t || skip.has(x.t.toLowerCase())) continue;
    const key = x.t.toLowerCase(), cur = by.get(key);
    if (!cur) { by.set(key, { t: x.t, score: x.score ?? 0.5, srcs: [x.src], whys: [x.why].filter(Boolean) }); continue; }
    cur.score = Math.max(cur.score, x.score ?? 0.5);
    if (!cur.srcs.includes(x.src)) { cur.srcs.push(x.src); cur.score = Math.min(0.98, cur.score + 0.12); }
    if (x.why && !cur.whys.includes(x.why)) cur.whys.push(x.why);
  }
  const all = [...by.values()].map((x) => ({ ...x, src: x.srcs[0], why: x.whys.join(' · ') })).sort((a, b) => b.score - a.score || a.t.localeCompare(b.t));
  return tidySuggestions(all, { have, prefer }).slice(0, max);
}
