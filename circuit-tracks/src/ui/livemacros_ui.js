// ui/livemacros_ui.js — v3.13 · Macros en vivo.
// Mientras suena algo (un patrón en bucle, la frase con «repetir», el secuenciador del propio Circuit), giras las
// macros en el equipo y la herramienta lo ve: Circuit Tracks manda la posición de cada macro al girarla (CC 80–87 en el
// canal de su synth, con CC Tx activo; de fábrica, sí).
//  · Panel fijo (encima del pie) que se abre solo al girar una macro: los 8 knobs como están en el equipo, la
//    posición guardada en el patch y qué hace cada uno («Cutoff 40 → 92»).
//  · Qué patch hay en el equipo: el último que mandó la herramienta (core/midi.js · sent). Si eliges otro en el
//    Circuit (Program Change), se dice y se puede leer cuál es.
//  · Tomas: al dejar de girar 1,2 s se guarda una sola (automática). «Tomar» la guarda a mano (esas no se pierden).
//    Un clic en una toma devuelve el equipo a ella (solo CC: el bucle sigue sonando). A/B entre la toma y lo guardado.
//  · Guardar lo que suena: las posiciones pasan a ser las del patch (en su versión; el original se conserva), o un
//    sonido nuevo con ellas.
//  · Con la mesa de macros abierta en el mismo patch, sus knobs y medidores siguen al equipo.
//  · Avisa si el patrón en bucle mueve alguna de esas macros (lo que gires ahí, lo pisa en cada vuelta).

const ML = { open: false, dismissed: false, min: false, takes: {}, sel: null, ab: null, quiet: null, raf: 0, tc: null, reading: false, synth: null };
const mlAutoOpen = () => lib.settings.mlAuto !== false;
// el synth que se sigue: el de la última macro girada en el equipo (la pista que tienes elegida en Circuit Tracks),
// el del patrón en bucle o, si no, el de Equipo
const mlSynth = () => ML.synth ?? (S.dev.synth || 0);

// Qué sonido de la biblioteca tiene el synth del equipo.
//  status: 'off' (sin equipo) · 'none' (la herramienta aún no ha mandado nada) · 'pgm' (se eligió otro patch en el
//  Circuit) · 'foreign' (lo que suena no es de la biblioteca: Laboratorio, una propuesta…) · 'ok'.
function mlTarget() {
  const s = S.dev.session; if (!s) return { status: 'off' };
  const syn = mlSynth(), sent = s.sent[syn];
  if (!sent) return { status: 'none', synth: syn };
  if (sent.pgm !== undefined) return { status: 'pgm', pgm: sent.pgm, synth: syn };
  const key = `${syn}|${sent.at}|${S.version}`;
  if (ML.tc?.key === key) return ML.tc.val;
  const pl = sent.payload; let face = null, isFace = false;
  for (const f of lib.faces()) { if (f.payload === pl) { face = f; isFace = true; break; } const r = lib.rootOf(f); if (r.payload === pl) { face = f; break; } }
  if (!face) for (const f of lib.faces()) { if (lib.sameSound(f.payload, pl)) { face = f; isFace = true; break; } const r = lib.rootOf(f); if (lib.sameSound(r.payload, pl)) { face = f; break; } }
  const val = face ? { status: 'ok', synth: syn, p: face, load: pl, isFace } : { status: 'foreign', synth: syn, load: pl };
  ML.tc = { key, val }; return val;
}
// Posiciones en el equipo (lo desconocido, como en la carga que tiene) y las guardadas en el patch.
function mlState(t = mlTarget()) {
  const s = S.dev.session; if (!s || !t.load) return null;
  const saved = positionsOf(t.p ? t.p.payload : t.load), loadPos = positionsOf(t.load);
  const live = s.macroPos[t.synth].map((v, k) => (v === null || v === undefined ? loadPos[k] : v));
  return { saved, live, moved: diffKnobs(saved, live) };
}
const mlTakesOf = (t) => (t?.p ? (ML.takes[lib.rootOf(t.p).id] ||= []) : []);

// Qué hace un knob en esa posición frente a la guardada (su primera ruta con efecto): el valor del parámetro
// antes y ahora, «40 → 92»; el nombre del parámetro va en el título (la celda ya lo nombra).
function mlEffect(p, kn, from, to) {
  const sl = kn.slots.find((x) => x.state === 'active'); if (!sl) return null;
  const dp = destParam(sl.dest); if (!dp) return null;
  const base = p.payload[dp.off], a = macroReach(sl, from, base, dp.min, dp.max).value, b = macroReach(sl, to, base, dp.min, dp.max).value;
  return a === b ? null : { label: sl.info.label, text: `${dp.show(a)} → ${dp.show(b)}` };
}
const mlBars = (pos) => raw(`<svg class="mlbars" viewBox="0 0 40 14" aria-hidden="true">${pos.map((v, k) => `<rect x="${k * 5 + 0.5}" y="${13 - (v / 127) * 12}" width="4" height="${Math.max(1, (v / 127) * 12)}"/>`).join('')}</svg>`);
const mlTime = (at) => new Date(at).toTimeString().slice(0, 8);

function mlHTML() {
  const s = S.dev.session;
  if (!s || !ML.open) return '<div id="mlive" hidden></div>';
  const t = mlTarget(), st = mlState(t), takes = mlTakesOf(t), syn = t.synth ?? mlSynth();
  const p = t.p, inf = p ? lib.info(p) : null, dec = inf?.an.decoded;
  const head = html`<div class="mlh"><span class="mlt">Macros en vivo</span>
    <span class="mls">${t.status === 'ok' ? html`En Circuit Tracks · Synth ${syn + 1}: <b>${p.name}</b>${t.isFace ? '' : html` <span class="note">(suena su original; se guarda en tu versión)</span>`}` : t.status === 'foreign' ? html`En Circuit Tracks · Synth ${syn + 1}: <b>un sonido que no está en tu biblioteca</b>` : t.status === 'pgm' ? html`En Circuit Tracks · Synth ${syn + 1}: <b>el patch n.º ${t.pgm + 1}</b>, elegido en el equipo` : html`Synth ${syn + 1}: escucha un patch desde aquí para empezar`}</span>
    <span class="sp"></span><label class="note mlauto" title="El panel se abre al girar una macro de Circuit Tracks"><input type="checkbox" class="chk" data-act="mlAuto" ${mlAutoOpen() ? 'checked' : ''}> abrir al girar</label>
    <button class="lk" data-act="mlMin" aria-label="${ML.min ? 'Desplegar' : 'Plegar'}">${ML.min ? '▴' : '▾'}</button><button class="lk" data-act="mlClose" aria-label="Cerrar">×</button></div>`;
  if (ML.min) return html`<div id="mlive" class="mlive min">${head}</div>`.s;
  let body;
  if (t.status === 'none') body = html`<p class="note">Escucha un patch (Espacio), pon un patrón en bucle en Patrones o la frase con «repetir», y gira las macros de Circuit Tracks. Si ya suena un patch en Circuit Tracks: <button class="btn small" data-act="mlRead" ${ML.reading ? 'disabled' : ''}>${ML.reading ? 'Leyendo…' : 'Leer cuál es'}</button></p>`;
  else if (t.status === 'pgm') body = html`<p class="note">Has elegido otro patch en Circuit Tracks. <button class="btn small" data-act="mlRead" ${ML.reading ? 'disabled' : ''}>${ML.reading ? 'Leyendo…' : 'Leer cuál es'}</button> o escucha uno desde aquí.</p>`;
  else {
    const kn = inf ? inf.macros.knobs : null, src = s.macroSrc[syn];
    const cells = st.live.map((v, k) => {
      const sv = st.saved[k], moved = v !== sv, kk = kn?.[k], fx = moved && kk ? mlEffect(p, kk, sv, v) : null;
      return html`<button class="mlk ${moved ? 'moved' : ''} ${kk && !kk.activeCount ? 'off' : ''} ${src[k] === 'device' ? 'dev' : ''}" data-act="mlKnob" data-k="${k}" title="${kk ? knobName(kk, dec) + ' · ' + kk.summary : ''}">
        <span class="no">M${k + 1}</span><span class="kn">${raw(bigKnob(v, sv, kk ? kk.activeCount : 1))}</span><b class="v">${v}</b>
        <span class="was">${moved ? html`guardado ${sv}` : 'como guardado'}</span><span class="fn">${kk ? knobName(kk, dec) : '—'}</span>${fx ? html`<span class="fx" title="${fx.label}: ${fx.text}">${fx.text}</span>` : ''}</button>`;
    });
    const sel = takes.find((x) => x.id === ML.sel), canSave = t.status === 'ok' && st.moved.length > 0;
    const lanes = (S.patLooping && S.patMacroLanes?.length) ? S.patMacroLanes : [];
    const hint = !s.macroCCs ? html`Gira una macro de Circuit Tracks. Si aquí no se mueve, activa <b>CC Tx</b> en Setup View del equipo (pad 28, naranja) y pulsa Play para salir. <a href="#" data-act="mlRead">Leer las posiciones del equipo</a>`
      : t.status === 'foreign' ? 'Lo que suena no es un patch de tu biblioteca (Laboratorio, una propuesta…): guárdalo allí primero.'
      : 'Al dejar de girar se guarda una toma. Un clic en una toma devuelve Circuit Tracks a ella sin cortar lo que suena.';
    body = html`<div class="mlbody"><div class="mlknobs">${cells}</div>
      <div class="mlside">
        <div class="mlacts"><button class="btn small" data-act="mlTakeNow" title="Guardar ahora una toma de cómo están las macros">● Tomar</button>
          <button class="btn small ${ML.ab ? 'on' : ''}" data-act="mlAB" ${(sel || st.moved.length) ? '' : 'disabled'} title="Alterna en el equipo entre ${sel ? 'la toma T' + sel.n : 'cómo están ahora'} y lo guardado en el patch">A/B ${ML.ab === 'saved' ? '· suena lo guardado' : ML.ab === 'take' && sel ? '· suena T' + sel.n : ''}</button>
          <button class="btn small" data-act="mlSaved" ${st.moved.length ? '' : 'disabled'} title="Devuelve las macros del equipo a lo guardado en el patch">↺ Lo guardado</button></div>
        <div class="mltakes">${takes.length ? [...takes].reverse().map((x) => html`<span class="mltk ${x.id === ML.sel ? 'sel' : ''} ${x.auto ? 'auto' : ''}"><button data-act="mlTake" data-id="${x.id}" title="Devolver Circuit Tracks a esta toma: ${describeMove(st.saved, x.pos) || 'como lo guardado'}">${mlBars(x.pos)}<b>T${x.n}</b><small>${x.auto ? 'auto · ' : ''}${mlTime(x.at)}</small></button><button class="lk" data-act="mlTakeDel" data-id="${x.id}" aria-label="Quitar la toma T${x.n}">×</button></span>`) : html`<span class="note">Sin tomas todavía</span>`}</div>
        <div class="mlsave"><button class="btn small primary" data-act="mlSave" ${canSave ? '' : 'disabled'} title="${canSave ? describeMove(st.saved, st.live) : ''}">Guardar en «${p ? p.name : '—'}»</button><button class="btn small" data-act="mlSaveNew" ${canSave ? '' : 'disabled'}>Como sonido nuevo…</button>
          ${canSave ? html`<span class="note mono">${describeMove(st.saved, st.live)}</span>` : st && !st.moved.length && t.status === 'ok' ? html`<span class="note">Están como guardadas en el patch</span>` : ''}</div>
        ${lanes.length ? html`<p class="note mlwarn">El patrón en bucle mueve ${lanes.map((k) => 'M' + (k + 1)).join(', ')}: lo que gires ahí lo pisa en cada vuelta.</p>` : ''}
        <p class="note">${hint}</p></div></div>`;
  }
  return html`<div id="mlive" class="mlive" role="region" aria-label="Macros en vivo">${head}${body}</div>`.s;
}
// Redibuja solo el panel (con el siguiente fotograma: los giros llegan a ráfagas).
function mlPaint() {
  if (ML.raf) return;
  ML.raf = requestAnimationFrame(() => { ML.raf = 0; const el = $('#mlive'); if (el) el.outerHTML = mlHTML(); else rerender(); });
}

// Lo que llega del equipo (y de la herramienta) por la sesión.
function mlOnMacro(synth, k, v, src) {
  if (src === 'device' && synth !== mlSynth()) { ML.synth = synth; ML.tc = null; }
  if (synth !== mlSynth()) return;
  if (src === 'patch') { ML.ab = null; ML.tc = null; }
  if (src === 'device') {
    if (!ML.open && !ML.dismissed && mlAutoOpen()) { ML.open = true; ML.min = false; ML.ab = null; rerender(); }
    ML.ab = null;
    clearTimeout(ML.quiet); ML.quiet = setTimeout(mlAutoTake, 1200);
    // la mesa de macros (vista Macros o pestaña Macros de la ficha), si muestra este mismo patch, sigue al equipo
    const t = mlTarget(), p = cur();
    if (t.p && p && p.id === t.p.id && k !== null) knobLive(k, v, false);
  }
  // al devolver el equipo a una toma o a lo guardado desde el panel, la mesa también
  if (src === 'tool' && k === null) { const t = mlTarget(), p = cur(), st = mlState(t); if (t.p && p && st && p.id === t.p.id) st.live.forEach((x, i) => knobLive(i, x, false)); }
  if (ML.open) mlPaint();
}
function mlOnProgram(synth) { if (synth === mlSynth()) { ML.tc = null; if (ML.open) mlPaint(); } }
function mlAutoTake() {
  const t = mlTarget(), st = mlState(t); if (!st || !t.p) return;
  const r = addTake(mlTakesOf(t), st.live, st.saved, { auto: true });
  if (r.added) { ML.takes[lib.rootOf(t.p).id] = r.takes; if (ML.open) mlPaint(); }
}
// Pone el equipo en estas posiciones (solo los knobs que cambian).
function mlSend(pos) {
  const s = S.dev.session, t = mlTarget(), st = mlState(t); if (!s || !st) return;
  s.setMacros(t.synth, pos.map((v, k) => (v === st.live[k] ? null : v)));
}
async function mlSaveTo(asNew) {
  const t = mlTarget(), st = mlState(t); if (!st || t.status !== 'ok' || !st.moved.length) return;
  const p = t.p, move = describeMove(st.saved, st.live), pl = withPositions(p.payload, st.live);
  if (asNew) {
    const def = `${p.name}`.slice(0, 13) + ' M';
    const name = await modal('Como sonido nuevo', html`<p class="note">Un sonido nuevo e independiente con estas posiciones de macro (${move}). «${p.name}» no cambia.</p><input class="field" id="mlName" value="${def}" maxlength="16" style="width:100%" aria-label="Nombre (16 caracteres)">`,
      [{ label: 'Cancelar', value: null }, { label: 'Crear', primary: true, value: (m) => $('#mlName', m).value.trim() || def }]);
    if (!name) return;
    const c = await lib.duplicateSound(p, ' M', { payload: pl, name });
    await lib.noteOp?.(c, `Macros tomadas del equipo: ${move}`);
    S.rowsKey = ''; toast(`Sonido nuevo «${c.name}» con las macros del equipo (${move})`, 4500);
  } else {
    const v = await lib.editSound(p, pl, 'macro-positions', `Macros tomadas del equipo: ${move}`);
    if (t.isFace && S.dev.session) S.dev.session.sent[t.synth] = { payload: v.payload, at: S.dev.session.sent[t.synth]?.at ?? 0 }; // el equipo ya suena así
    if (S.mtest) delete S.mtest[p.id];
    S.rowsKey = ''; toast(`Guardado en «${v.name}»: ${move}. El original sigue guardado (Versión → Volver al original).`, 5000);
  }
  ML.tc = null; ML.ab = null; rerender();
}
// Leer del equipo el patch activo: cuál es (si está en la biblioteca) y, si el volcado las trae, sus macros.
async function mlRead() {
  const s = S.dev.session; if (!s) return;
  ML.reading = true; mlPaint();
  try {
    const syn = mlSynth(), pl = await s.requestCurrent(syn), pos = positionsOf(pl);
    // el mismo sonido aunque las macros estén en otro sitio; si hay varios (un «sonido nuevo» con otras
    // posiciones), el que tenga las posiciones más parecidas a las del equipo
    const same = (a) => { for (let i = 0; i < 340; i++) if (a[i] !== pl[i] && !(i >= 204 && (i - 204) % 17 === 0 && i < 340)) return false; return true; };
    let face = null, hit = null, best = 9;
    for (const f of lib.faces()) for (const a of [f.payload, lib.rootOf(f).payload]) { if (!same(a)) continue; const d = diffKnobs(positionsOf(a), pos).length; if (d < best) { best = d; face = f; hit = a; } }
    if (!face) { toast('El patch del equipo no está en tu biblioteca: impórtalo en Equipo → Leer patch activo', 6000); return; }
    s.sent[syn] = { payload: hit, at: s.clock() }; // el original o la versión: lo que de verdad tiene el equipo
    pos.forEach((v, k) => { s.macroPos[syn][k] = v; s.macroSrc[syn][k] = 'dump'; });
    ML.tc = null; toast(`En el equipo: «${face.name}»`, 3000);
  } catch (e) { toast(e.message, 6000); } finally { ML.reading = false; mlPaint(); }
}
function mlOpen() { ML.open = true; ML.min = false; ML.dismissed = false; rerender(); }

Object.assign(A, {
  mlToggle: () => { if (ML.open) { ML.open = false; ML.dismissed = true; } else mlOpen(); rerender(); },
  mlOpen: () => mlOpen(),
  mlClose: () => { ML.open = false; ML.dismissed = true; rerender(); },
  mlMin: () => { ML.min = !ML.min; rerender(); },
  mlTakeNow: () => {
    const t = mlTarget(), st = mlState(t); if (!st || !t.p) return;
    const r = addTake(mlTakesOf(t), st.live, st.saved, { auto: false });
    if (!r.added) { toast(st.moved.length ? 'Ya es la última toma' : 'Están como guardadas en el patch: gira alguna macro'); return; }
    r.added.keep = true; ML.takes[lib.rootOf(t.p).id] = r.takes; ML.sel = r.added.id; toast(`Toma T${r.added.n}: ${describeMove(st.saved, r.added.pos)}`, 2500); mlPaint();
  },
  mlTake: (el) => { const t = mlTarget(), x = mlTakesOf(t).find((q) => q.id === el.dataset.id); if (!x) return; mlSend(x.pos); ML.sel = x.id; ML.ab = 'take'; mlPaint(); },
  mlTakeDel: (el) => { const t = mlTarget(), list = mlTakesOf(t), i = list.findIndex((q) => q.id === el.dataset.id); if (i >= 0) list.splice(i, 1); if (ML.sel === el.dataset.id) ML.sel = null; mlPaint(); },
  mlAB: () => {
    const t = mlTarget(), st = mlState(t); if (!st || !t.p) return;
    let x = mlTakesOf(t).find((q) => q.id === ML.sel);
    if (!x) { const r = addTake(mlTakesOf(t), st.live, st.saved, { auto: false }); x = r.added || mlTakesOf(t).at(-1); if (!x) return; if (r.added) { r.added.keep = true; ML.takes[lib.rootOf(t.p).id] = r.takes; } ML.sel = x.id; }
    if (ML.ab === 'saved') { mlSend(x.pos); ML.ab = 'take'; } else { mlSend(st.saved); ML.ab = 'saved'; }
    mlPaint();
  },
  mlSaved: () => { const st = mlState(); if (!st) return; mlSend(st.saved); ML.ab = 'saved'; mlPaint(); },
  mlSave: () => mlSaveTo(false),
  mlSaveNew: () => mlSaveTo(true),
  mlRead: () => mlRead(),
  mlKnob: (el) => { const t = mlTarget(); if (!t.p) return; S.sel = t.p.id; S.view = 'macros'; S.knob = +el.dataset.k; rerender(); },
});
