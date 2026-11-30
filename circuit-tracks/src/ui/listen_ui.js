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
// v3.12 · cada patch suena como al pulsar el primer pad del Circuit con ese patch cargado (core/organize.js · PAD_NOTE,
// soundOffset). El primer pad es el Do central (MIDI 60, Do3 / C3 en Ableton) más la octava de teclado del patch.
//  · −8va / +8va cambian el patch y se oyen siempre. ▼ ▲ (teclas < y Mayús <) suben o bajan lo que tocas para toda
//    la categoría, como los botones del Circuit; no cambian el patch.
//  · Si la mayoría de los patches de su grupo suenan en otra octava con el primer pad, se dice; nada se mueve solo.
//  · La octava de teclado mueve los pads del Circuit. Si mueve también las notas que llegan por MIDI se comprueba de
//    oído (kbdMidi): si sí, se manda el Do central y la octava la pone el equipo; si no o sin comprobar, se manda ya movida.
//  · Los patrones (adjunto o elegido) y las frases capturadas se tocan con sus notas, como el secuenciador.
//  · Repetir: la frase vuelve a empezar hasta Esc o hasta pasar a otro patch (el envío justo a tiempo lo corta).

// Grupo del patch (categoría / subcarpeta, la tuya o la propuesta): elige el estilo de la frase y con qué se compara.
function phraseGroupOf(p) {
  // tu carpeta; si no tienes subcarpeta y la propuesta es de tu misma categoría, su subcarpeta (afina el estilo de la frase)
  const r = lib.rootOf(p), inf = lib.info(r), saved = !!r.meta.category, cat = r.meta.category || inf.cls.category || null;
  const sub = (saved ? r.meta.subtype || (inf.cls.category === cat ? inf.cls.subtype : null) : inf.cls.subtype) || null;
  return { cat, sub, key: cat ? cat + (sub ? '/' + sub : '') : '', label: cat ? catName(cat, sub) : 'los patches sin categoría', catLabel: cat ? catName(cat, null) : 'los patches sin categoría' };
}
// ▼ ▲: octavas que subes o bajas lo que tocas, para toda la categoría (como los botones del Circuit). v3.12: por
// categoría (antes también por subcarpeta: esas se ignoran, para que todos los bajos se comparen con la misma nota).
function phraseShiftOf(g) { return (lib.settings.padOct || {})[g.cat || '-'] || 0; }
async function setPhraseShift(g, v) { const m = { ...(lib.settings.padOct || {}) }; m[g.cat || '-'] = Math.max(-4, Math.min(4, v)); await lib.setSetting('padOct', m); }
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
// El primer pad con este patch: la nota que toca el Circuit (pad) y la que se manda por MIDI para sonar igual (sent).
function padOf(p, load = null) {
  const r = lib.rootOf(p), g = phraseGroupOf(r), shift = phraseShiftOf(g), so = soundOff(r, load), key = S.dev.root || 0;
  const pad = PAD_NOTE + 12 * shift + 12 * so.kbd + key;
  return { pad, sent: pad - (kbdMode() === 'yes' ? 12 * so.kbd : 0), key, shift, so, g };
}
function testPlan(p, sel = S.view === 'audition' ? S.phrase : 'auto', load = null) {
  const r = lib.rootOf(p), P = padOf(r, load), g = P.g, shift = P.shift, so = P.so, nm = phraseNormOf(g), key = P.key, pad = P.pad, padSent = P.sent;
  let ph, root = 0, src, label, tonic = null, pat = null;
  if (!sel || sel === 'auto') {
    const att = patternOf(r);
    if (att) { ph = patternToPhrase(att); pat = att; src = 'att'; label = att.name; }
    else { pat = autoPat(r, padSent - key); ph = patternToPhrase(pat); src = 'gen'; label = STYLES[pat.style]?.label || pat.style; tonic = padSent; }
  } else if (sel.startsWith('pat:')) { pat = findPattern(sel.slice(4)); ph = pat ? patternToPhrase(pat) : PHRASES.test; src = pat ? 'pat' : 'fixed'; label = pat?.name || PHRASES.test.label; }
  else {
    const f = PHRASES[sel] || S.customPhrases[sel] || PHRASES.test;
    if (f.custom) { ph = f; src = 'cap'; label = f.label; }
    else { ph = { ...f, base: padSent - key }; root = key; src = 'fixed'; label = f.label; tonic = padSent; } // desde el primer pad
  }
  const rg = phraseRange(ph, root);
  if (tonic === null && pat && pat.octave !== undefined && pat.octave !== null) tonic = pat.octave + (pat.root || 0);
  if (tonic === null) tonic = rg.lo;
  const fromPad = src === 'gen' || src === 'fixed';
  return { ph, root, src, label, tonic, pad, fromPad, play: fromPad ? pad : tonic, heard: tonic + so.engine, lo: rg.lo, hi: rg.hi, off: so.semis, so, nm, dev: octaveDev(so.semis, nm.norm), shift, group: g, sound: r, pat, steps: ph.steps || Math.max(16, ...ph.notes.map((x) => Math.ceil(x.t + x.d))) };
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
    toast(`${tp.group.catLabel}: tocas ${noteLbl(tp.pad + d)}${n ? ` (${fmtSemis(n)} oct, como ${n > 0 ? '▲' : '▼'} en el Circuit)` : ' (el primer pad)'}`, 2600);
  }
  rerender(); if (S.dev.session) audPlay(p);
}
// Dónde suena este patch comparado con la mayoría de su grupo (solo informa).
function phraseVs(tp) {
  const nm = tp.nm, g = tp.group; if (!g.cat || nm.source === 'pocos') return '';
  const ref = PAD_NOTE + (S.dev.root || 0) + nm.norm, grp = g.label, n = Math.abs(tp.dev);
  const who = nm.source === 'objetivo' ? html`Tu objetivo para ${grp} (Octava y tono): <b class="mono">${noteHTML(ref)}</b>.` : html`La mayoría de tus ${grp} suenan en <b class="mono">${noteHTML(ref)}</b>.`;
  if (!tp.dev) return html`<p class="note phvs">${who} Este, igual.</p>`;
  return html`<p class="note phvs phdev">${who} Este suena <b>${n} oct ${tp.dev < 0 ? 'más grave' : 'más agudo'}</b>.</p>`;
}
// Recuadro de la frase de prueba: rejilla, de dónde sale, qué tocas (el primer pad), cómo suena y la octava del patch.
function testBox(p, where = 'aud') {
  const tp = testPlan(p, where === 'aud' ? S.phrase : 'auto'), live = !!S.dev.session, auto = where !== 'aud' || S.phrase === 'auto';
  const roll = { steps: tp.steps, notes: tp.ph.notes.map((x) => ({ ...x, n: x.n + (tp.ph.base || 0) + tp.root })) };
  const why = tp.src === 'att' ? (lib.rootOf(p).meta.patternId ? 'patrón adjunto' : 'patrón del original') : tp.src === 'gen' ? `generado para ${tp.group.cat ? tp.group.label : 'un patch sin categoría'}` : tp.src === 'pat' ? 'tu patrón' : tp.src === 'cap' ? 'frase capturada' : 'frase fija';
  const att = tp.src === 'att', kb = tp.so.kbd;
  const playTitle = tp.fromPad ? `El primer pad del Circuit con este patch (MIDI ${tp.pad})${kb ? `: el patch pone el teclado ${fmtSemis(kb)} oct` : ''}${tp.shift ? ` y ${fmtSemis(tp.shift)} oct con ▼ ▲` : ''}` : `MIDI ${tp.tonic}`;
  return html`<div class="tbox"><div class="mlabel"><span>Frase de prueba</span><span>${why}</span></div>
    <button class="mroll-w ${att ? 'att' : ''}" data-act="${att ? 'patOpenFor' : tp.src === 'gen' ? 'autoOpen' : 'noop'}" data-id="${p.id}" title="${tp.src === 'gen' || att ? 'Abrir en Patrones para editarlo' : ''}">${miniRoll(roll)}</button>
    <p class="note tlabel"><b>${tp.label}</b>${tp.src === 'gen' ? html` · ${NOTE_NAMES_ES[tp.pat.root]} menor · ${tp.pat.steps} pasos` : ''}</p>
    <div class="tnotes"><span class="tn" title="${playTitle}"><i>${tp.fromPad ? 'Tocas (primer pad)' : 'Empieza en'}</i><b class="mono">${noteHTML(tp.play)}</b>${tp.fromPad && (kb || tp.shift) ? html`<small>${[kb ? `teclado del patch ${fmtSemis(kb)} oct` : '', tp.shift ? `${fmtSemis(tp.shift)} oct ▼▲` : ''].filter(Boolean).join(' · ')}</small>` : ''}</span>
      ${tp.src === 'cap' ? '' : html`<span class="octq" title="${tp.fromPad ? `Como ▼ ▲ en el Circuit: lo que tocas, una octava abajo o arriba, para todos tus ${tp.group.catLabel}. No cambia el patch. (teclas ${LT} y Mayús ${LT})` : `Mueve el patrón una octava (teclas ${LT} y Mayús ${LT})`}"><button class="btn small" data-act="phOct" data-d="-12" data-id="${p.id}" aria-label="Tocar una octava más abajo">▼</button><button class="btn small" data-act="phOct" data-d="12" data-id="${p.id}" aria-label="Tocar una octava más arriba">▲</button></span>`}
      <span class="tn ${tp.dev ? 'moved' : ''}" title="${tp.so.source === 'medido' ? 'Lo que suena, medido con tu equipo' : 'Lo que suena: la nota que tocas más los semitonos de los osciladores del patch'}"><i>Suena</i><b class="mono">${noteHTML(tp.heard)}</b>${tp.so.source === 'medido' ? html`<small>medido</small>` : ''}</span>
      <span class="tn pocta"><i>El patch</i>${octBtnsHTML(p)}</span></div>
    ${phraseVs(tp)}
    ${kb && kbdMode() === 'unknown' && tp.fromPad ? html`<p class="note">¿Suena distinto que el primer pad del Circuit? <a href="#" data-act="kbdEar">Comprobar de oído la octava de teclado</a></p>` : ''}
    ${auto ? html`<div class="row2" style="margin-top:6px;flex-wrap:wrap;gap:5px"><button class="btn small" data-act="listenSel" ${live ? '' : 'disabled'} title="${live ? 'Espacio' : 'Conecta el equipo en Equipo'}">${raw(IC.play)}Escuchar</button>
      ${att ? html`${lib.rootOf(p).meta.patternId ? html`<button class="btn small" data-act="autoDetach">Quitar</button>` : ''}<button class="btn small" data-act="patOpenFor" data-id="${p.id}">Editar</button>` : tp.src === 'gen' ? html`<button class="btn small" data-act="autoNext" title="Otra variación${where === 'aud' ? '' : ' (G)'}">Otro</button><button class="btn small accent" data-act="autoAttach" title="${where === 'aud' ? '' : 'A'}">Adjuntar al patch</button>` : ''}</div>
    ${tp.src === 'gen' && where !== 'aud' ? html`<p class="note" style="margin-top:6px">Si te convence cómo suena, adjúntalo: se guarda en tus patrones, sonará siempre con este patch y «Ordenar en disco» pondrá su .mid al lado del .syx.</p>` : ''}` : ''}</div>`;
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
    const r = await modal('Octava de teclado y notas MIDI', html`<p>Suenan dos notas iguales mandadas desde aquí, con «${p.name}»: la primera con la octava de teclado del patch a 0 y la segunda a +1.</p><p class="note">En los pads del Circuit la octava de teclado siempre cuenta. Esto dice si cuenta también para lo que manda la herramienta, para que lo que oyes aquí sea lo mismo que el primer pad.</p>`,
      [{ label: 'Cancelar', value: null }, { label: 'Otra vez', value: 'again' }, { label: 'Sonaron igual', value: 'no' }, { label: 'La segunda, una octava más aguda', value: 'yes', primary: true }]);
    if (r === 'again') continue;
    S.dev.session?.stopAll();
    if (r === 'yes' || r === 'no') {
      await lib.setSetting('kbdMidi', r); if (r === 'no') S.regMethod = 'osc';
      toast(r === 'yes' ? 'Anotado: el Circuit aplica la octava de teclado también a las notas MIDI' : 'Anotado: la octava de teclado solo mueve los pads; la herramienta la suma a lo que manda', 5000);
      rerender();
    }
    return;
  }
}
