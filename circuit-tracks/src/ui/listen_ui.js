// ui/listen_ui.js — v3.10: lo que se escucha es lo mismo en toda la herramienta, y se ve qué notas suenan.
//  · Una sola regla para la frase de prueba (testPlan): el patrón adjunto al sonido; si no tiene, el patrón generado
//    para él (estilo según su subcarpeta o categoría). La tocan Escucha, la ficha, el patch acoplado, Cambios (A/B),
//    la revisión de octavas, la octava rápida y el Laboratorio. En Escucha se puede elegir otra frase a mano.
//  · Se ve qué se toca («Tónica Do1 · notas Do1–Do2») y cómo suena con la transposición del propio patch
//    (octava de teclado y osciladores): «suena Do0, el patch baja 12 st».
//  · La octava de la frase se cambia ahí mismo (◀ ▶, teclas < y >) sin tocar el patch y se recuerda por
//    categoría / subcarpeta. Con un patrón adjunto, ◀ ▶ mueven el propio patrón (es lo que se exporta como .mid).
// v3.11 colocaba sola la octava de la frase según lo habitual del grupo. Se quitó en 3.12: al subir un patch una
// octava, la frase bajaba otra y el cambio no se oía.
// v3.12 · cada patch suena como al pulsar el primer pad de Circuit Tracks con ese patch cargado (core/organize.js · PAD_NOTE,
// soundOffset). El primer pad es el Do central (MIDI 60, Do3 / C3 en Ableton) más la octava de teclado del patch.
//  · −8va / +8va cambian el patch y se oyen siempre. ▼ ▲ (teclas < y Mayús <) suben o bajan lo que tocas para toda
//    la categoría, como los botones de Circuit Tracks; no cambian el patch.
//  · Si la mayoría de los patches de su grupo suenan en otra octava con el primer pad, se dice; nada se mueve solo.
//  · La octava de teclado mueve los pads de Circuit Tracks. Si mueve también las notas que llegan por MIDI se comprueba de
//    oído (kbdMidi): si sí, se manda el Do central y la octava la pone el equipo; si no o sin comprobar, se manda ya movida.
//  · Los patrones (adjunto o elegido) y las frases capturadas se tocan con sus notas, como el secuenciador.
//  · Repetir: la frase vuelve a empezar hasta Esc o hasta pasar a otro patch (el envío justo a tiempo lo corta).
// v3.15 · La frase es de cada sonido. Antes, lo elegido en Escucha valía para toda la cola, «Otro» solo existía en
// automático y el estilo generado lo fijaba la categoría (un pad, siempre acordes). Ahora:
//  · phraseRec: lo que se toca con un sonido. Por orden: lo que elegiste para él (settings.phraseFor, por sonido: el
//    original y su versión comparten), su patrón adjunto, lo que pusiste para toda su categoría (settings.phraseCat)
//    y, si nada, el estilo de su categoría. Lo elegido se recuerda y no toca a los demás.
//  · Cualquier estilo del generador vale para cualquier patch (un pad con un motivo melódico), y también las frases
//    fijas, las capturadas y tus patrones.
//  · Opciones del generador ahí mismo (genOpts): escala, tónica, pasos, cuántas notas, cuánto duran y swing; «Otra
//    variación» (N en Escucha, G en Biblioteca) siempre que la frase sea generada.

// Grupo del patch (categoría / subcarpeta, la tuya o la propuesta): elige el estilo de la frase y con qué se compara.
function phraseGroupOf(p) {
  // tu carpeta; si no tienes subcarpeta y la propuesta es de tu misma categoría, su subcarpeta (afina el estilo de la frase)
  const r = lib.rootOf(p), inf = lib.info(r), saved = !!r.meta.category, cat = r.meta.category || inf.cls.category || null;
  const sub = (saved ? r.meta.subtype || (inf.cls.category === cat ? inf.cls.subtype : null) : inf.cls.subtype) || null;
  return { cat, sub, key: cat ? cat + (sub ? '/' + sub : '') : '', label: cat ? catName(cat, sub) : 'los patches sin categoría', catLabel: cat ? catName(cat, null) : 'los patches sin categoría' };
}
// ▼ ▲: octavas que subes o bajas lo que tocas, para toda la categoría (como los botones de Circuit Tracks). v3.12: por
// categoría (antes también por subcarpeta: esas se ignoran, para que todos los bajos se comparen con la misma nota).
function phraseShiftOf(g) { return (lib.settings.padOct || {})[g.cat || '-'] || 0; }
async function setPhraseShift(g, v) { const m = { ...(lib.settings.padOct || {}) }; m[g.cat || '-'] = Math.max(-4, Math.min(4, v)); await lib.setSetting('padOct', m); }
// ---------- v3.15 · la frase de cada sonido ----------
const phraseForMap = () => lib.settings.phraseFor || {};
const phraseCatMap = () => lib.settings.phraseCat || {};
// Lo que se toca con un sonido, sin contar lo elegido para él (lo «automático»): su patrón adjunto, lo de su categoría o su estilo.
function phraseRecAuto(r) {
  if (patternOf(r)) return { src: 'att', scope: 'att' };
  const g = phraseGroupOf(r), c = g.cat && phraseCatMap()[g.cat];
  return c ? { ...c, scope: 'cat' } : { src: 'gen', style: null, scope: 'auto' };
}
function phraseRec(p) { const r = lib.rootOf(p), own = phraseForMap()[r.id]; return own ? { ...own, scope: 'own' } : phraseRecAuto(r); }
// Opciones del generador para un sonido: lo elegido sobre lo de su estilo (null = lo del estilo; style null = el de su categoría)
function genOpts(p, rec = phraseRec(p)) {
  const r = lib.rootOf(p), g = rec && rec.src === 'gen' ? rec : {};
  return { style: g.style || autoStyleFor(r), scale: g.scale || 'minor', root: g.root ?? null, steps: g.steps || 16, density: g.density ?? null, gate: g.gate ?? null, swing: g.swing || 0, var: g.var || 0 };
}
// Base para cambiar algo de la frase de un sonido: lo suyo, lo de su categoría o el estilo de su categoría (style null)
const ownBase = (rec) => { const { scope, ...x } = rec || {}; return x.src === 'gen' ? x : { src: 'gen', style: null }; };
async function setPhraseFor(p, rec) { const r = lib.rootOf(p), m = { ...phraseForMap() }; if (rec) m[r.id] = rec; else delete m[r.id]; await lib.setSetting('phraseFor', m); }
async function setPhraseCat(cat, rec) { const m = { ...phraseCatMap() }; if (rec) m[cat] = rec; else delete m[cat]; await lib.setSetting('phraseCat', m); }
// Nombre de una frase: «Motivo melódico · Dórico», «Nota sola…», el de tu patrón…
function recLabel(r, rec) {
  if (!rec || rec.src === 'att') { const a = patternOf(r); return a ? a.name : '—'; }
  if (rec.src === 'gen') { const o = genOpts(r, rec), sc = o.scale !== 'minor' ? ' · ' + SCALES[o.scale]?.label : ''; return (STYLES[o.style]?.label || o.style) + sc; }
  if (rec.src === 'pat') return findPattern(rec.id)?.name || PHRASES.test.label;
  return (PHRASES[rec.key] || S.customPhrases[rec.key] || PHRASES.test).label;
}
const recOfSel = (sel) => (sel.startsWith('pat:') ? { src: 'pat', id: sel.slice(4) } : sel.startsWith('gen:') ? { src: 'gen', style: sel.slice(4) } : { src: 'fixed', key: sel.replace(/^fixed:/, '') });
// Dónde suena el patch con el primer pad: medido (si la medición es de esa carga) o por sus parámetros.
// load: la carga que se va a tocar (una propuesta, el original de un A/B…); por defecto, la versión del sonido.
function soundOff(p, load = null) {
  const r = lib.rootOf(p), f = faceOf(r), x = load ? [f, r].find((q) => q.payload === load) : f;
  return soundOffset(x || { payload: load }, load || f.payload, { kbdMidi: kbdMode() });
}
// Lo habitual de cada grupo con el primer pad (se recalcula cuando cambia la biblioteca, el plan de octava o la prueba de la octava de teclado).
let _nm = null;
function phraseNorms() {
  const k = S.version + '|' + kbdMode() + '|' + JSON.stringify(lib.settings.regPlan || {});
  if (_nm?.k === k) return _nm.m;
  const items = lib.faces().map((f) => { const g = phraseGroupOf(f); return { cat: g.cat, sub: g.sub, semis: soundOff(f).semis }; });
  _nm = { k, m: offsetNorms(items, { targets: lib.settings.regPlan || {} }) }; return _nm.m;
}
const phraseNormOf = (g) => normFor(phraseNorms(), g.cat, g.sub);
const LETTERS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const letterName = (n) => `${LETTERS[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 2}`;
const noteLbl = (n) => (n === null || n === undefined ? '—' : noteName(n));
// Nota como en Ableton (Do1 = C1 = MIDI 36). En español, también con letra, que es como la muestra Ableton.
const noteHTML = (n) => (n === null || n === undefined ? '—' : html`${noteName(n)}${noteName(n) !== letterName(n) ? html`<span class="lt">${letterName(n)}</span>` : ''}`);

// Qué se va a tocar para este patch y en qué notas.
//  sel: 'auto' (la regla de toda la herramienta) o lo elegido en Escucha · load: la carga que se tocará (por defecto,
//  la versión del sonido); cuenta para la octava de teclado, «Suena» y la comparación con su grupo.
//  · pad: la nota del primer pad con este patch (Do central + octava de teclado + ▼ ▲ de su categoría + tónica).
//  · tonic: la primera nota que se manda (sin la octava de teclado si el equipo la aplica a las notas MIDI).
//  · heard: la que suena al mandar la tónica.
// El primer pad con este patch: la nota que toca Circuit Tracks (pad) y la que se manda por MIDI para sonar igual (sent).
function padOf(p, load = null, rec = null) {
  // la tónica: la del proyecto (Equipo), o la elegida para la frase de este sonido (el primer pad de Circuit Tracks es la tónica)
  const r = lib.rootOf(p), g = phraseGroupOf(r), shift = phraseShiftOf(g), so = soundOff(r, load), fr = rec || phraseRec(r), key = (fr.src === 'gen' && fr.root != null ? fr.root : S.dev.root) || 0;
  const pad = PAD_NOTE + 12 * shift + 12 * so.kbd + key;
  return { pad, sent: pad - (kbdMode() === 'yes' ? 12 * so.kbd : 0), key, shift, so, g };
}
function testPlan(p, sel = 'auto', load = null) {
  const r = lib.rootOf(p), rec = !sel || sel === 'auto' ? phraseRec(r) : { ...recOfSel(sel), scope: 'sel' };
  const P = padOf(r, load, rec), g = P.g, shift = P.shift, so = P.so, nm = phraseNormOf(g), key = P.key, pad = P.pad, padSent = P.sent;
  let ph, root = 0, src, label, tonic = null, pat = null;
  if (rec.src === 'att') { const att = patternOf(r); ph = patternToPhrase(att); pat = att; src = 'att'; label = att.name; }
  else if (rec.src === 'gen') { pat = autoPat(r, padSent - key, rec); ph = patternToPhrase(pat); src = 'gen'; label = recLabel(r, rec); tonic = padSent; }
  else if (rec.src === 'pat') { pat = findPattern(rec.id); ph = pat ? patternToPhrase(pat) : PHRASES.test; src = pat ? 'pat' : 'fixed'; label = pat?.name || PHRASES.test.label; }
  else {
    const f = PHRASES[rec.key] || S.customPhrases[rec.key] || PHRASES.test;
    if (f.custom) { ph = f; src = 'cap'; label = f.label; }
    else { ph = { ...f, base: padSent - key }; root = key; src = 'fixed'; label = f.label; tonic = padSent; } // desde el primer pad
  }
  const rg = phraseRange(ph, root);
  if (tonic === null && pat && pat.octave !== undefined && pat.octave !== null) tonic = pat.octave + (pat.root || 0);
  if (tonic === null) tonic = rg.lo;
  const fromPad = src === 'gen' || src === 'fixed';
  return { rec, key, ph, root, src, label, tonic, pad, fromPad, play: fromPad ? pad : tonic, heard: tonic + so.engine, lo: rg.lo, hi: rg.hi, off: so.semis, so, nm, dev: octaveDev(so.semis, nm.norm), shift, group: g, sound: r, pat, steps: ph.steps || Math.max(16, ...ph.notes.map((x) => Math.ceil(x.t + x.d))) };
}
// Envía el patch a la RAM (o la carga que se indique, p. ej. una propuesta o un resultado del Laboratorio) y toca su frase.
//  loop: repetir hasta Esc o el siguiente patch.
function playTest(p, payload, { loop = false } = {}) {
  const s = S.dev.session; if (!s || !p) return null;
  s.stopAll();
  const load = payload || faceOf(p).payload, tp = testPlan(p, undefined, load), t = s.sendPatch(load, S.dev.synth);
  return s.playPhrase(loop ? { ...tp.ph, steps: tp.steps } : tp.ph, S.dev.synth, { tempo: tempoNow(), root: tp.root, start: t + (S.dev.patchDelay ?? 80), loop });
}
// ▼ ▲: lo que tocas una octava abajo o arriba para toda la categoría (sin tocar el patch). Con patrón adjunto, se mueve el patrón.
async function shiftPhrase(p, d) {
  if (!p) return;
  const tp = testPlan(p);
  if (tp.src === 'cap') { toast('Frase capturada del equipo: se toca tal cual la tocaste'); return; }
  if (tp.lo + d < 0 || tp.hi + d > 127) { toast('No cabe más ' + (d < 0 ? 'abajo' : 'arriba')); return; }
  if (tp.src === 'att' || tp.src === 'pat') {
    const moved = transposePattern(tp.pat, d); if (!moved) return;
    await lib.setSetting('patterns', (lib.settings.patterns || []).map((x) => (x.id === tp.pat.id ? { ...moved, opts: { ...(x.opts || {}), octave: moved.octave } } : x)));
    toast(`Patrón «${tp.pat.name}»: ${noteLbl(tp.tonic + d)}${tp.src === 'att' ? ' (también su .mid)' : ''}`);
  } else {
    const n = tp.shift + d / 12; await setPhraseShift(tp.group, n);
    toast(`${tp.group.catLabel}: tocas ${noteLbl(tp.pad + d)}${n ? ` (${fmtSemis(n)} oct, como ${n > 0 ? '▲' : '▼'} en Circuit Tracks)` : ' (el primer pad)'}`, 2600);
  }
  rerender(); if (S.dev.session) audPlay(p);
}
// Dónde suena este patch comparado con la mayoría de su grupo (solo informa).
function phraseVs(tp) {
  const nm = tp.nm, g = tp.group; if (!g.cat || nm.source === 'pocos') return '';
  const ref = PAD_NOTE + (tp.key ?? S.dev.root ?? 0) + nm.norm, grp = g.label, n = Math.abs(tp.dev);
  const who = nm.source === 'objetivo' ? html`Tu objetivo para ${grp} (Octava y tono): <b class="mono">${noteHTML(ref)}</b>.` : html`La mayoría de tus ${grp} suenan en <b class="mono">${noteHTML(ref)}</b>.`;
  if (!tp.dev) return html`<p class="note phvs">${who} Este, igual.</p>`;
  return html`<p class="note phvs phdev">${who} Este suena <b>${n} oct ${tp.dev < 0 ? 'más grave' : 'más agudo'}</b>.</p>`;
}
// Selector de la frase de un sonido (Escucha y ficha): automática, cualquier estilo generado, frases fijas o capturadas
// y tus patrones. Solo cambia la de este sonido.
function phraseSelHTML(p, cls = '') {
  const r = lib.rootOf(p), own = phraseForMap()[r.id], au = phraseRecAuto(r), g = phraseGroupOf(r);
  const val = !own ? 'auto' : own.src === 'gen' ? 'gen:' + genOpts(r, own).style : own.src === 'pat' ? 'pat:' + own.id : 'fixed:' + own.key;
  const autoL = au.src === 'att' ? `patrón adjunto: ${recLabel(r, au)}` : au.scope === 'cat' ? `tus ${g.catLabel}: ${recLabel(r, au)}` : recLabel(r, au);
  const opt = (v, l) => html`<option value="${v}" ${val === v ? 'selected' : ''}>${l}</option>`;
  const pats = (lib.settings.patterns || []).filter((x) => x.kind !== 'drum');
  return html`<select class="sel ${cls}" data-act="phPick" data-id="${p.id}" aria-label="Frase de prueba de este patch" title="Solo para este patch: los demás siguen con la suya">${opt('auto', `Automática (${autoL})`)}
    <optgroup label="Generada para este patch">${Object.entries(STYLES).map(([k, x]) => opt('gen:' + k, x.label))}</optgroup>
    <optgroup label="Frases fijas">${Object.entries({ ...PHRASES, ...S.customPhrases }).map(([k, f]) => opt('fixed:' + k, (f.custom ? '● ' : '') + f.label))}</optgroup>
    ${pats.length ? html`<optgroup label="Tus patrones">${pats.map((x) => opt('pat:' + x.id, '▦ ' + x.name))}</optgroup>` : ''}</select>`;
}
const pctL = (x) => Math.round((x || 0) * 100) + ' %';
// Opciones de la frase generada (escala, tónica, pasos, notas, duración, swing), de quién es y qué hacer con ella.
function phOptsHTML(p, tp, where) {
  const r = lib.rootOf(p), g = tp.group, rec = tp.rec, sc = rec.scope, live = !!S.dev.session;
  const own = sc === 'own', gen = tp.src === 'gen', o = gen ? genOpts(r, rec) : null, st = o && STYLES[o.style];
  const sel = (k, opts, v, label) => html`<label class="lab sm">${label}<select class="field" data-act="phSet" data-k="${k}" data-id="${p.id}">${opts.map(([val, l]) => html`<option value="${val}" ${String(v) === String(val) ? 'selected' : ''}>${l}</option>`)}</select></label>`;
  const opts = gen ? html`<div class="phopts">
    ${sel('scale', Object.entries(SCALES).map(([k, x]) => [k, x.label]), o.scale, 'Escala')}
    ${sel('root', [['', `Del proyecto (${NOTE_NAMES_ES[S.dev.root || 0]})`], ...NOTE_NAMES_ES.map((x, i) => [i, x])], o.root ?? '', 'Tónica')}
    ${sel('steps', [[16, '16 · 1 compás'], [32, '32 · 2 compases']], o.steps, 'Pasos')}
    ${sel('density', [['', `Del estilo · ${pctL(st.density)}`], [0.25, 'Pocas · 25 %'], [0.5, 'Medias · 50 %'], [0.75, 'Muchas · 75 %'], [1, 'Todas · 100 %']], o.density ?? '', 'Notas')}
    ${sel('gate', [['', `Del estilo · ${pctL(st.gate)}`], [0.3, 'Cortas'], [0.6, 'Medias'], [0.95, 'Largas']], o.gate ?? '', 'Duración')}
    ${sel('swing', [[0, '0 %'], [0.1, '10 %'], [0.2, '20 %'], [0.3, '30 %']], o.swing, 'Swing')}</div>
    ${o.scale !== 'minor' || o.root != null ? html`<p class="note">Circuit Tracks lleva a la escala de su proyecto las notas que le llegan: para oír <b>${NOTE_NAMES_ES[o.root ?? (S.dev.root || 0)]} ${SCALES[o.scale].label.toLowerCase()}</b> tal cual, ponla en Scale View (pad ${SCALES[o.scale].pad}).</p>` : ''}` : '';
  const whose = own ? html`<b>Solo para este patch</b> · se recuerda` : sc === 'cat' ? html`La de <b>todos tus ${g.catLabel}</b>` : sc === 'att' ? html`<b>Patrón adjunto</b> · suena siempre con este patch` : sc === 'sel' ? '' : html`Automática: el estilo de ${g.cat ? g.label : 'un patch sin categoría'}`;
  const btn = (act, label, title = '', extra = '') => html`<button class="btn small ${extra}" data-act="${act}" data-id="${p.id}" title="${title}">${label}</button>`;
  return html`${where === 'aud' ? '' : html`<div class="row2 phsel">${phraseSelHTML(p)}</div>`}
    ${opts}
    <div class="row2 phwho"><span class="note">${whose}</span>
      ${gen ? btn('autoNext', '↻ Otra variación', where === 'aud' ? 'N' : 'G') : ''}
      ${own ? btn('phAuto', 'Automática', 'Quitar lo elegido para este patch') : ''}
      ${g.cat && own ? btn('phCatSet', `Para todos tus ${g.catLabel}`, `Los ${g.catLabel} sin frase propia ni patrón adjunto sonarán con esta`) : ''}
      ${sc === 'cat' ? btn('phCatDel', `Quitar para todos tus ${g.catLabel}`) : ''}
      ${sc === 'att' ? html`${lib.rootOf(p).meta.patternId ? btn('autoDetach', 'Quitar') : ''}${btn('patOpenFor', 'Editar')}` : ''}
      ${gen ? html`${btn('autoAttach', 'Adjuntar al patch', where === 'aud' ? '' : 'A', 'accent')}${btn('autoOpen', 'Abrir en Patrones')}` : ''}
      ${where === 'aud' ? '' : html`<button class="btn small" data-act="listenSel" ${live ? '' : 'disabled'} title="${live ? 'Espacio' : 'Conecta el equipo en Equipo'}">${raw(IC.play)}Escuchar</button>`}</div>
    ${gen && where !== 'aud' ? html`<p class="note" style="margin-top:6px">Si te convence cómo suena, adjúntalo: se guarda en tus patrones, sonará siempre con este patch y «Ordenar en disco» pondrá su .mid al lado del .syx.</p>` : ''}`;
}
// Recuadro de la frase de prueba: rejilla, de dónde sale, qué tocas (el primer pad), cómo suena y la octava del patch.
function testBox(p, where = 'aud') {
  const tp = testPlan(p);
  const roll = { steps: tp.steps, notes: tp.ph.notes.map((x) => ({ ...x, n: x.n + (tp.ph.base || 0) + tp.root })) };
  const why = tp.src === 'att' ? (lib.rootOf(p).meta.patternId ? 'patrón adjunto' : 'patrón del original') : tp.src === 'gen' ? (tp.rec.scope === 'own' ? 'generada · elegida para este patch' : tp.rec.scope === 'cat' ? `generada · la de tus ${tp.group.catLabel}` : `generada para ${tp.group.cat ? tp.group.label : 'un patch sin categoría'}`) : tp.src === 'pat' ? 'tu patrón' : tp.src === 'cap' ? 'frase capturada' : 'frase fija';
  const att = tp.src === 'att', kb = tp.so.kbd, o = tp.src === 'gen' ? genOpts(p, tp.rec) : null;
  const playTitle = tp.fromPad ? `El primer pad de Circuit Tracks con este patch (MIDI ${tp.pad})${kb ? `: el patch pone el teclado ${fmtSemis(kb)} oct` : ''}${tp.shift ? ` y ${fmtSemis(tp.shift)} oct con ▼ ▲` : ''}` : `MIDI ${tp.tonic}`;
  return html`<div class="tbox"><div class="mlabel"><span>Frase de prueba</span><span>${why}</span></div>
    <button class="mroll-w ${att ? 'att' : ''}" data-act="${att ? 'patOpenFor' : tp.src === 'gen' ? 'autoOpen' : 'noop'}" data-id="${p.id}" title="${tp.src === 'gen' || att ? 'Abrir en Patrones para editarlo' : ''}">${miniRoll(roll)}</button>
    <p class="note tlabel"><b>${o ? STYLES[o.style]?.label || tp.label : tp.label}</b>${o ? html` · ${NOTE_NAMES_ES[tp.pat.root]} ${(SCALES[o.scale] || SCALES.minor).label.toLowerCase()} · ${tp.pat.steps} pasos${o.var ? ` · variación ${o.var + 1}` : ''}` : ''}</p>
    <div class="tnotes"><span class="tn" title="${playTitle}"><i>${tp.fromPad ? 'Tocas (primer pad)' : 'Empieza en'}</i><b class="mono">${noteHTML(tp.play)}</b>${tp.fromPad && (kb || tp.shift) ? html`<small>${[kb ? `teclado del patch ${fmtSemis(kb)} oct` : '', tp.shift ? `${fmtSemis(tp.shift)} oct ▼▲` : ''].filter(Boolean).join(' · ')}</small>` : ''}</span>
      ${tp.src === 'cap' ? '' : html`<span class="octq" title="${tp.fromPad ? `Como ▼ ▲ en Circuit Tracks: lo que tocas, una octava abajo o arriba, para todos tus ${tp.group.catLabel}. No cambia el patch. (teclas ${LT} y Mayús ${LT})` : `Mueve el patrón una octava (teclas ${LT} y Mayús ${LT})`}"><button class="btn small" data-act="phOct" data-d="-12" data-id="${p.id}" aria-label="Tocar una octava más abajo">▼</button><button class="btn small" data-act="phOct" data-d="12" data-id="${p.id}" aria-label="Tocar una octava más arriba">▲</button></span>`}
      <span class="tn ${tp.dev ? 'moved' : ''}" title="${tp.so.source === 'medido' ? 'Lo que suena, medido con tu equipo' : 'Lo que suena: la nota que tocas más los semitonos de los osciladores del patch'}"><i>Suena</i><b class="mono">${noteHTML(tp.heard)}</b>${tp.so.source === 'medido' ? html`<small>medido</small>` : ''}</span>
      <span class="tn pocta"><i>El patch</i>${octBtnsHTML(p)}</span></div>
    ${phraseVs(tp)}
    ${kb && kbdMode() === 'unknown' && tp.fromPad ? html`<p class="note">¿Suena distinto que el primer pad de Circuit Tracks? <a href="#" data-act="kbdEar">Comprobar de oído la octava de teclado</a></p>` : ''}
    ${phOptsHTML(p, tp, where)}</div>`;
}

// Prueba de oído (v3.12): ¿la octava de teclado del patch mueve también las notas que llegan por MIDI? Se manda el
// patch con la octava de teclado a 0 y a +1 y se toca la misma nota. Sin entrada de audio: decide quien escucha.
function kbdEarPlay(p) {
  const s = S.dev.session; if (!s || !p) return;
  s.stopAll();
  const a = new Uint8Array(faceOf(p).payload), b = new Uint8Array(a), d = S.dev.patchDelay ?? 80, n = PAD_NOTE - 12 + (S.dev.root || 0);
  a[35] = 64; b[35] = 65;
  const t1 = s.sendPatch(a, S.dev.synth); s.note(S.dev.synth, n, 100, t1 + d, 700);
  const t2 = s.sendPatch(b, S.dev.synth, t1 + d + 1000); s.note(S.dev.synth, n, 100, t2 + d, 700);
  s.sendPatch(faceOf(p).payload, S.dev.synth, t2 + d + 1000); // y vuelve a dejar el patch como está
}
async function kbdEarModal() {
  const p = cur(); if (!S.dev.session) { toast('Conecta el equipo en Equipo'); return; }
  if (!p) { toast('Elige un patch con un tono claro'); return; }
  for (;;) {
    kbdEarPlay(p);
    const r = await modal('Octava de teclado y notas MIDI', html`<p>Suenan dos notas iguales mandadas desde aquí, con «${p.name}»: la primera con la octava de teclado del patch a 0 y la segunda a +1.</p><p class="note">En los pads de Circuit Tracks la octava de teclado siempre cuenta. Esto dice si cuenta también para lo que manda la herramienta, para que lo que oyes aquí sea lo mismo que el primer pad.</p>`,
      [{ label: 'Cancelar', value: null }, { label: 'Otra vez', value: 'again' }, { label: 'Sonaron igual', value: 'no' }, { label: 'La segunda, una octava más aguda', value: 'yes', primary: true }]);
    if (r === 'again') continue;
    S.dev.session?.stopAll();
    if (r === 'yes' || r === 'no') {
      await lib.setSetting('kbdMidi', r); if (r === 'no') S.regMethod = 'osc';
      toast(r === 'yes' ? 'Anotado: Circuit Tracks aplica la octava de teclado también a las notas MIDI' : 'Anotado: la octava de teclado solo mueve los pads; la herramienta la suma a lo que manda', 5000);
      rerender();
    }
    return;
  }
}
