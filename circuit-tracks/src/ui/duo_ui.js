// Circuit Tracks · canción con Circuit Rhythm (v3.20; rehecha en la v3.22), dentro de Canciones. Se empaqueta después de
// song_ui.js, en el mismo ámbito. El motor (core/duo.js) es el mismo archivo que en la herramienta de Circuit Rhythm: las
// dos ven la misma canción y los mismos loops guardados (localStorage común: lo que cambias en una aparece en la otra).
// v3.22: la canción se ve troceada por patrones; un clic en cualquier trozo (o en la regla, o en una sección) lo pone en
// bucle en las dos Circuits, y lo siguiente que elijas entra al acabar la vuelta (o en el compás). ★ guarda el trozo como
// loop y los loops guardados se lanzan en directo (teclas 1–9). Cada Circuit sale por su puerto (duoPickPort), con
// prueba y elección a mano. Lo de guardar en las Circuits (proyecto, reloj común, grabación guiada, .mid) va plegado.
// v3.23: los trozos y los loops son los de makeDeck (song_ui.js), igual que en la canción de Circuit Tracks; el sonido de
// cada carril de Circuit Tracks se elige en el propio carril y los de Circuit Rhythm muestran los de su herramienta.
import { duoState, duoFamily, duoPlan, duoEvents, duoMidiOf, duoToMidi, duoLock, duoReroll, duoNext, duoEncode, duoDecode, duoShared, duoArrange, duoBassStyle, duoLeadStyle, duoBlocks, duoSegAt, duoClipLen, duoSnapshot, duoPickPort, DuoPlayer, DUO_LANES, DUO_L, DUO_SCALE_IDS, DUO_STYLE_IDS, DUO_STYLES, DUO_STRATEGY_IDS, DUO_BASS_STYLES, DUO_LEAD_STYLES, DUO_EXT_STYLES, DUO_STORE_KEY, DUO_LOOPS_KEY } from '../core/duo.js';
import { writeTracksProject, CTN } from '../core/ctproject.js';
import { inflateRaw } from '../core/zip.js';
import { SCALES, STYLES, DRUM_STYLES, NOTE_NAMES_ES } from '../core/patterns.js';

const DUO_LANE_TXT = { kick: ['Kick', ''], clap: ['Clap', ''], hat: ['Closed hat', ''], ohat: ['Open hat', ''], perc: ['Perc', ''], fx: ['FX / Atmos', ''],
  bass: ['Synth 1', 'bajo'], lead: ['Synth 2', 'lead / stabs'], ext: ['MIDI 1', 'sinte externo'], low: ['Drum 1', 'grave (tom, conga)'], rim: ['Drum 2', 'rim'], shaker: ['Drum 3', 'shaker'], bell: ['Drum 4', 'clave / cencerro'],
  rclock: ['Pista 6', 'reloj de escenas'], rfree: ['Pista 7', 'libre'], tclock: ['MIDI 2', 'reloj de escenas'] };
const DUO_HIDE = new Set([DUO_L.rclock, DUO_L.rfree, DUO_L.tclock]);
// sample de cada pista Drum, si el nombre lo dice (si no, la página de percusión de un kit hecho con la herramienta de Circuit Rhythm)
const DUO_DRUM_HINT = [/tom|conga|bongo|low ?perc|timbal/i, /rim|stick|snap|ghost|snare/i, /shak|ride|tamb|maraca|cabasa|hat/i, /clave|cowbell|bell|block|clap|perc|click/i];

// lo propio de esta vista (lo que suena, el trozo y los loops están en DUO_DECK.T)
const DuoT = { cache: null, saveT: 0, tempoTouched: false, devOpen: false, midMode: null, recorded: null };
function duoS() { if (!S.duo) S.duo = duoState(duoFromStore()?.st || lib.settings.duo || {}); return S.duo; }
function duoCur() {
  const st = duoS(), key = JSON.stringify(duoShared(st));
  if (!DuoT.cache || DuoT.cache.key !== key) { const fam = duoFamily(st), plan = duoPlan(st); DuoT.cache = { key, fam, plan, blocks: duoBlocks(fam, plan) }; }
  return DuoT.cache;
}
function duoFromStore() { try { const x = JSON.parse(localStorage.getItem(DUO_STORE_KEY) || 'null'); return x && x.st ? x : null; } catch { return null; } }
// guarda (en esta herramienta y en el almacén común) y avisa a la otra herramienta, si está abierta en este navegador
function duoSet(st, { share = true } = {}) {
  S.duo = duoState(st);
  clearTimeout(DuoT.saveT); DuoT.saveT = setTimeout(() => { lib.settings.duo = S.duo; lib.store.putMany('settings', [{ id: 'duo', value: S.duo }]); }, 300);
  if (share) try { localStorage.setItem(DUO_STORE_KEY, JSON.stringify({ at: Date.now(), from: 'tracks', st: duoShared(S.duo) })); } catch { /* sin almacén común */ }
}
window.addEventListener('storage', (e) => {
  if (e.key === DUO_LOOPS_KEY) { DUO_DECK.T.loops = null; if (S.view === 'songs' && sgMode() === 'duo') rerender(); return; }
  if (e.key === SND_KEY('rhythm')) { if (S.view === 'songs' && sgMode() === 'duo') rerender(); return; }
  if (e.key !== DUO_STORE_KEY || !e.newValue) return;
  let x; try { x = JSON.parse(e.newValue); } catch { return; }
  if (!x || !x.st || x.from === 'tracks' || !S.duo) { if (x && x.st && x.from !== 'tracks') S.duo = null; return; }
  if (JSON.stringify(duoShared(S.duo)) === JSON.stringify(duoShared(x.st))) return;
  if (['strategy', 'reshuffle', 'steps', 'tempo'].some((k) => S.duo[k] !== duoState(x.st)[k])) { duoStop(); DUO_DECK.T.sel = null; }
  duoSet({ ...S.duo, ...x.st }, { share: false });
  if (S.view === 'songs' && sgMode() === 'duo') { rerender(); toast('Canción actualizada desde la herramienta de Circuit Rhythm.', 2500); }
});
const sgMode = () => (lib.settings.songMode === 'duo' ? 'duo' : 'solo');

// ---------- salidas: cada Circuit por su puerto ----------
function duoOuts() {
  const acc = S.dev.access, outs = acc ? [...acc.outputs.values()].filter((o) => o.state !== 'disconnected') : [];
  const byId = (id) => (id ? outs.find((o) => o.id === id) || null : null);
  const ses = S.dev.session?.out && !/circuit\s*rhythm/i.test(S.dev.session.out.name || '') ? S.dev.session.out : null;
  const rhythm = byId(lib.settings.duoRhythmOut) || duoPickPort(outs, 'rhythm');
  const tracks = byId(lib.settings.duoTracksOut) || ses || duoPickPort(outs, 'tracks');
  return { tracks, rhythm, list: outs, access: !!acc, same: !!(tracks && rhythm && tracks.id === rhythm.id) };
}
// canales de esta Circuit Tracks (Setup View) y los de Circuit Rhythm por defecto (1–8)
function duoMidiState() { const D = S.dev; return { ...duoS(), tch: [D.channels[0] + 1, D.channels[1] + 1, (D.chMidi?.[0] ?? 2) + 1, (D.chMidi?.[1] ?? 3) + 1, (D.chDrum ?? 9) + 1] }; }
const DUO_MISSING = (o) => (o.same ? 'Las dos Circuits salen por el mismo puerto: elige el de cada una en «Salidas».' : !o.rhythm && !o.tracks ? 'No aparece ni Circuit Tracks ni Circuit Rhythm: conéctalas por USB y pulsa «Conectar las Circuits».'
  : !o.rhythm ? 'No aparece Circuit Rhythm: suena solo Circuit Tracks. Elige su puerto en «Salidas».' : 'No aparece Circuit Tracks: suena solo Circuit Rhythm. Elige su puerto en «Salidas».');

// ---------- patches y samples del pack ----------
const duoBank = () => lib.banks.find((x) => x.id === S.bank) || lib.banks[0] || null;
const DUO_CATS = [['bass'], ['lead', 'stab', 'arp', 'pluck', 'chords', 'keys', 'sequence', 'pad']];
function duoPick(b) {
  const saved = (lib.settings.duoPick || {})[b?.id] || {};
  const slots = b ? b.slots : [], pat = (i) => (slots[i] ? lib.byId(slots[i]) : null);
  const auto = (k) => { const i = slots.findIndex((id, j) => id && DUO_CATS[k].includes(effCat(pat(j)))); return i >= 0 ? i : slots.findIndex(Boolean); };
  const patches = [0, 1].map((k) => (saved.patches?.[k] !== undefined ? saved.patches[k] : auto(k)));
  const samples = b ? lib.ctpSamples(b) : [];
  const drumAuto = (d) => { let i = samples.findIndex((s) => s && DUO_DRUM_HINT[d].test(s.name)); if (i < 0 && samples[48 + d]) i = 48 + d; if (i < 0) i = samples.findIndex(Boolean); return i < 0 ? [0, 2, 4, 8][d] : i; };
  const drums = [0, 1, 2, 3].map((d) => (saved.drums?.[d] != null ? saved.drums[d] : drumAuto(d)));
  return { patches: patches.map((i) => (i != null && i >= 0 && slots[i] ? i : -1)), drums, samples, pat };
}
async function duoSavePick(b, k, i, v) {
  const all = { ...(lib.settings.duoPick || {}) }, cur = { ...(all[b.id] || {}) };
  cur[k] = [...(cur[k] || duoPick(b)[k])]; cur[k][i] = v; all[b.id] = cur;
  lib.settings.duoPick = all; await lib.store.putMany('settings', [{ id: 'duoPick', value: all }]);
}
const duoPayload = (p) => { if (!p) return null; const v = lib.replacementOf?.(p) || lib.currentVersion?.(lib.rootOf(p)) || p; return v.payload || null; };
async function duoLoadPatches() {
  const ss = S.dev.session, b = duoBank(); if (!ss || !b) return;
  const pk = duoPick(b); let wait = 0;
  pk.patches.forEach((i, k) => { const pl = i >= 0 ? duoPayload(pk.pat(i)) : null; if (pl) { ss.sendPatch(pl, k); wait = (S.dev.patchDelay ?? 80) + 60; } });
  if (wait) await waitMs(wait);
}

// ---------- escucha: trozos en bucle y loops (makeDeck) ----------
const duoTotal = () => duoCur().plan.bars * 16;
function duoStop() { DUO_DECK.stop(); }
// Al empezar: los patches de Synth 1 y 2 (RAM), el sample de cada Drum (CC) y, si la herramienta de Circuit Rhythm lo
// ha dejado en el almacén común, el kit de cada pista de Circuit Rhythm (CC 8).
async function duoPrepare(o) {
  await duoLoadPatches();
  const b = duoBank(), ms = duoMidiState(), dch = ms.tch[4] - 1;
  if (b && o.outs.tracks) duoPick(b).drums.forEach((v, k) => { if (v != null) o.outs.tracks.send([0xB0 | dch, SND_CC[k], v & 63]); });
  const rk = sndOtherKit();
  if (o.outs.rhythm && rk) DUO_LANES.forEach((ln) => { if (ln.dev === 'rhythm' && ln.t != null && rk[ln.t] != null && ln.t !== 5 && ln.t !== 6) o.outs.rhythm.send([0xB0 | (ms.rch[ln.t] - 1), 8, rk[ln.t] & 127]); });
}
function sndOtherKit() { try { const k = JSON.parse(localStorage.getItem(SND_KEY('rhythm')) || 'null')?.kit; return Array.isArray(k) ? k : null; } catch { return null; } }
function duoMini(lp) {
  const rows = DUO_LANES.map((ln, l) => l).filter((l) => !DUO_HIDE.has(l)), y = Object.fromEntries(rows.map((l, i) => [l, i]));
  const seen = new Set(), rects = [];
  for (const e of lp.ev) { const x = Math.floor((e.s / lp.len) * 64), k = e.l + ':' + x; if (y[e.l] == null || seen.has(k)) continue; seen.add(k); rects.push(`<rect x="${x}" y="${y[e.l] * 2}" width="${e.n != null ? Math.max(1, Math.round((e.d / lp.len) * 64)) : 1}" height="1.4" class="${DUO_LANES[e.l].dev === 'rhythm' ? 'r' : DUO_LANES[e.l].kind === 'hit' ? 'd' : 's'}"/>`); }
  return raw(`<svg class="duo-mini" viewBox="0 0 64 ${rows.length * 2}" preserveAspectRatio="none" aria-hidden="true">${rects.join('')}</svg>`);
}
function duoAutoName(sel) {
  const { plan } = duoCur(), L = SG_SEC(), sec = plan.sections.find((x) => sel.from >= x.start * 16 && sel.from < (x.start + x.bars) * 16);
  return `${sec ? L[sec.id] || sec.id : 'Loop'} · ${sel.to - sel.from <= 16 ? 'c. ' + (sel.from / 16 + 1) : 'c. ' + (sel.from / 16 + 1) + '–' + sel.to / 16}`;
}
const DUO_DECK = makeDeck({
  acts: { play: 'duoPlay', block: 'duoBlock', bar: 'duoBar', sec: 'duoSec', len: 'duoLen', quant: 'duoQuant', clear: 'duoClear', save: 'duoSaveLoop', launch: 'duoLaunch', del: 'duoLoopDel', ren: 'duoLoopRen', mute: 'duoMute' },
  ids: { line: 'duoLine', pos: 'duoPos' },
  total: duoTotal,
  sections: () => duoCur().plan.sections,
  secSmall: (x) => `${sceneRange(duoCur().plan, x)} · ${x.bars}`,
  laneIds: () => DUO_LANES.map((_, l) => l),
  songEv: (a, b, mutes) => { const c = duoCur(); return duoEvents(c.fam, c.plan, { from: a, to: b, mutes }); },
  midi: (e) => ({ ...e, ...duoMidiOf(e, duoMidiState()) }),
  outs: () => { const o = duoOuts(), none = (!o.rhythm && !o.tracks) || o.same; return { outs: { rhythm: o.rhythm, tracks: o.tracks }, blocked: none ? DUO_MISSING(o) : null, warn: !none && (!o.rhythm || !o.tracks) ? DUO_MISSING(o) : null }; },
  channels: () => { const ms = duoMidiState(); return { rhythm: ms.rch.map((c) => c - 1), tracks: [...new Set(ms.tch.map((c) => c - 1))] }; },
  tempo: () => duoS().tempo,
  swing: () => duoS().swing,
  prepare: duoPrepare,
  stopOthers: () => { sgStopNow(); patStopNow(); linkStop(); },
  loadLoops: () => { let x = null; try { x = JSON.parse(localStorage.getItem(DUO_LOOPS_KEY) || 'null'); } catch { /* nada */ } return x || lib.settings.duoLoops || []; },
  saveLoops: (arr) => { lib.settings.duoLoops = arr; lib.store.putMany('settings', [{ id: 'duoLoops', value: arr }]); try { localStorage.setItem(DUO_LOOPS_KEY, JSON.stringify(arr)); } catch { /* sin almacén común */ } },
  snapshot: (from, to, mutes) => { const { fam, plan } = duoCur(); return duoSnapshot(fam, plan, from, to, mutes); },
  autoName: duoAutoName,
  mini: duoMini,
  here: 'en las dos Circuits',
  shared: 'los mismos en la herramienta de Circuit Rhythm',
  keys: { n: () => A.duoNew(), p: () => A.duoPats(), e: () => A.duoStruct() },
});
const duoLoops = () => DUO_DECK.loops();

// ---------- vista ----------
function sgModeBar() {
  const duo = sgMode() === 'duo';
  return html`<div class="duo-mode" role="radiogroup" aria-label="Canción para"><span class="lbl">Canción para</span><span class="segb"><button class="${duo ? '' : 'on'}" role="radio" aria-checked="${!duo}" data-act="sgMode" data-v="solo">Circuit Tracks</button><button class="${duo ? 'on' : ''}" role="radio" aria-checked="${duo}" data-act="sgMode" data-v="duo">Circuit Tracks + Circuit Rhythm</button></span></div>`;
}
function viewDuo() {
  const st = duoS(), { plan, blocks } = duoCur(), L = SG_SEC(), o = duoOuts(), b = duoBank(), pk = b ? duoPick(b) : null, live = !!(o.rhythm || o.tracks) && !o.same, dk = DUO_DECK;
  const stName = SG_STRAT[st.strategy].name, other = sndOther();
  sndShare();
  const selCtl = (k, opts, v) => html`<select class="field" data-act="duoSet" data-k="${k}">${opts.map(([val, l]) => html`<option value="${val}" ${String(v) === String(val) ? 'selected' : ''}>${l}</option>`)}</select>`;
  const synthLabel = (k) => STYLES[k]?.label || k;
  const byLane = new Map(); for (const x of blocks) (byLane.get(x.l) || byLane.set(x.l, []).get(x.l)).push(x);
  const lane = (l) => {
    const ln = DUO_LANES[l], [nm] = DUO_LANE_TXT[ln.id], locked = !!st.frozen[l], off = (ln.id === 'ext' && !st.ext) || (ln.dev === 'tracks' && ln.kind === 'hit' && !st.perc);
    const cls = ln.dev === 'rhythm' ? 'rh' : ln.kind === 'hit' ? 'drum' : 'synth';
    let sub;
    if (off) sub = html`<small>apagada</small>`;
    else if (ln.id === 'bass' || ln.id === 'lead') sub = sndPicker('duo', 'patch', ln.id === 'bass' ? 0 : 1) || html`<small>${synthLabel(ln.id === 'bass' ? duoBassStyle(st) : duoLeadStyle(st))}</small>`;
    else if (ln.id === 'ext') sub = html`<small>${synthLabel(st.ext)}</small>`;
    else if (ln.dev === 'tracks') sub = sndPicker('duo', 'drum', ln.drum) || html`<small>${DUO_LANE_TXT[ln.id][1]}</small>`;
    else sub = html`<small title="Se cambia en la herramienta de Circuit Rhythm">${other[ln.id] || ''}</small>`;
    return html`<div class="${dk.laneCls(l, off)}"><span class="sg-lh duo-lh"><button class="sg-lock ${locked ? 'on' : ''}" data-act="duoLock" data-i="${l}" title="Conservar los patrones de este carril" aria-pressed="${locked}">${raw(locked ? IC.lockOn : IC.lockOff)}</button>${dk.nameBtn(l, nm)}<button class="duo-dice" data-act="duoReroll" data-i="${l}" title="Otro patrón (solo este carril)" ${locked || off ? 'disabled' : ''}>↻</button>${sub}</span>
      ${dk.cells(byLane.get(l), cls, nm)}</div>`;
  };
  const grp = (label, port) => html`<div class="sg-lane duo-grp"><span>${label}</span><span class="mono">${port ? '● ' + port.name : 'sin conectar'}</span></div>`;
  const projects = b ? lib.kitById(b.kit?.projects)?.projects || [] : [];
  const proj = st.proj, clocking = dk.T.playing === 'clock';
  const portSel = (dev, cur) => html`<select class="field small" data-act="duoPort" data-k="${dev}" aria-label="${dev === 'rhythm' ? 'Puerto de Circuit Rhythm' : 'Puerto de Circuit Tracks'}"><option value="">${o.list.length ? 'Automático' : 'Sin puertos'}</option>${o.list.map((x) => html`<option value="${x.id}" ${cur && cur.id === x.id ? 'selected' : ''}>${x.name}</option>`)}</select>`;
  const outRow = (dev, port, label) => html`<span class="duo-out ${port ? 'ok' : ''}"><b>${port ? '●' : '○'} ${label}</b>${portSel(dev, port)}<button class="btn small" data-act="duoTest" data-v="${dev}" ${port ? '' : 'disabled'} title="Manda un golpe corto para comprobar que suena">Probar</button></span>`;
  const kitSamples = pk ? pk.samples.filter(Boolean).length : 0;
  return html`<div class="pad">${sgModeBar()}<div class="ptitle"><h2>Circuit Tracks + Circuit Rhythm</h2><p>Una canción para las dos Circuits: Circuit Rhythm toca la batería y Circuit Tracks el bajo, el lead y percusión extra. Haz clic en cualquier trozo para oírlo en bucle en las dos, guarda con ★ los que te gusten y lánzalos en directo desde «Mis loops».</p></div>
  <div class="sg-grid">
    <div class="box sg-ctl">
      <h3>Estrategia</h3>
      <div class="sg-strats" role="radiogroup" aria-label="Estrategia">${DUO_STRATEGY_IDS.map((id) => { const secs = duoArrange(id, 1, 0), sh = sgShapePath(secs, 120, 22), on = st.strategy === id; return html`<button class="sg-strat ${on ? 'on' : ''}" role="radio" aria-checked="${on}" data-act="duoStrat" data-v="${id}"><span class="sg-sn">${SG_STRAT[id].name}</span><svg class="sg-shape" viewBox="0 0 120 22" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="${sh.area}"/><path class="l" d="${sh.line}"/></svg><span class="sg-sm">${secs.reduce((a, x) => a + x.bars, 0)} c · ${nfx(sgMinutes(secs, st.tempo))} min</span></button>`; })}</div>
      <p class="note sg-desc">${SG_STRAT[st.strategy].desc}</p>
      <h3 class="sg-h">Material</h3>
      <div class="grid2">
        <label class="lab">Batería${selCtl('style', DUO_STYLE_IDS.map((k) => [k, DRUM_STYLES[k]?.label || k]), st.style)}</label>
        <label class="lab">Tempo<input class="field" type="number" min="40" max="240" value="${st.tempo}" data-act="duoSet" data-k="tempo"></label>
        <label class="lab">Tónica${selCtl('root', NOTE_NAMES_ES.map((x, i) => [i, x]), st.root)}</label>
        <label class="lab">Escala${selCtl('scale', DUO_SCALE_IDS.map((k) => [k, SCALES[k]?.label || k]), st.scale)}</label>
        <label class="lab">Patrones de${selCtl('steps', [[16, '1 compás'], [32, '2 compases']], st.steps)}</label>
        <label class="lab">Densidad <b>${Math.round(st.density * 100)} %</b><input type="range" min="0" max="1" step="0.05" value="${st.density}" data-act="duoSet" data-k="density"></label>
        <label class="lab">Swing <b>${st.swing}</b><input type="range" min="50" max="75" step="1" value="${st.swing}" data-act="duoSet" data-k="swing"></label>
        <label class="lab">Variación viva${selCtl('prob', [[1, 'En golpes suaves'], [0, 'Sin probabilidad']], st.prob ? 1 : 0)}</label>
      </div>
      <h3 class="sg-h">Qué toca Circuit Tracks</h3>
      <div class="duo-who">
        <label class="lab">Synth 1 (bajo)${selCtl('bass', [['auto', 'Según el estilo · ' + synthLabel(duoBassStyle({ ...st, bass: 'auto' }))], ...DUO_BASS_STYLES.map((k) => [k, synthLabel(k)])], st.bass)}</label>
        <label class="lab">Synth 2${selCtl('lead', [['auto', 'Según el estilo · ' + synthLabel(duoLeadStyle({ ...st, lead: 'auto' }))], ...DUO_LEAD_STYLES.map((k) => [k, synthLabel(k)])], st.lead)}</label>
        <label class="lab">MIDI 1 (sinte externo)${selCtl('ext', [['', 'Apagada'], ...DUO_EXT_STYLES.map((k) => [k, synthLabel(k)])], st.ext)}</label>
        <label class="lab">Drum 1–4${selCtl('perc', [[1, 'Percusión extra'], [0, 'En silencio']], st.perc ? 1 : 0)}</label>
      </div>
      <p class="note">La percusión extra rellena los huecos de la batería de Circuit Rhythm y entra cuando sube la energía. MIDI 1 manda notas por su canal (3 por defecto): conéctale un sinte, como un Model D.</p>
      <p class="note">${b ? html`El sonido de cada carril de Circuit Tracks se elige en el propio carril (‹ ›), del pack «${b.name}»: se oye al momento. ${kitSamples ? '' : 'Este pack no tiene samples: elige un kit en Packs (por ejemplo, uno hecho con la herramienta de Circuit Rhythm).'}` : 'Crea un pack en Packs para elegir el sonido de cada carril.'} Los de Circuit Rhythm se eligen en su herramienta.</p>
    </div>
    <div>
      <div class="box sg-arr">
        <div class="duo-outs"><span class="lbl">Salidas</span>${o.access ? html`${outRow('rhythm', o.rhythm, 'Circuit Rhythm')}${outRow('tracks', o.tracks, 'Circuit Tracks')}` : html`<button class="btn primary small" data-act="duoConnect">Conectar las Circuits</button><span class="note">Conéctalas por USB y pulsa aquí.</span>`}</div>
        ${o.access && (!o.rhythm || !o.tracks || o.same) ? html`<p class="note warnc duo-miss">${DUO_MISSING(o)} En Windows, cierra Components o Ableton si tienen abierto el puerto de Circuit Tracks o de Circuit Rhythm.</p>` : ''}
        <div class="sg-bar">
          ${dk.playBtn(live)}
          <span class="sg-sep"></span>
          <button class="btn accent" data-act="duoNew" title="N">Otra canción</button><button class="btn" data-act="duoPats" title="P">Otros patrones</button><button class="btn" data-act="duoStruct" title="E">Otra estructura</button>
          <span class="sp"></span><span class="note mono">semilla ${st.seed}</span>
        </div>
        <h3>Arreglo · ${stName}<small>${plan.bars} compases · ${nfx(sgMinutes(plan.sections, st.tempo))} min a ${st.tempo} BPM · ${NOTE_NAMES_ES[st.root]} ${SCALES[st.scale]?.ct || st.scale}</small></h3>
        <div class="sg-tl duo-tl" id="duoTl">
          ${dk.heads(L)}
          ${grp('Circuit Rhythm', o.rhythm)}${DUO_LANES.map((x, l) => (x.dev === 'rhythm' && !DUO_HIDE.has(l) ? lane(l) : ''))}
          ${grp('Circuit Tracks', o.tracks)}${DUO_LANES.map((x, l) => (x.dev === 'tracks' && !DUO_HIDE.has(l) ? lane(l) : ''))}
          ${dk.overlay()}
        </div>
        ${dk.loopbar()}
        <p class="note duo-legend"><b>L</b> ligero · <b>A</b> groove · <b>A′</b> remate · <b>F</b> fill · <b>B</b> groove B · <b>↗</b> build. Clic en el nombre de un carril: silenciarlo (Mayús+clic: solo); ↻ otro patrón solo para él.</p>
      </div>
      ${dk.loopsBox()}
      <details class="box duo-dev" ${DuoT.devOpen ? 'open' : ''}>
        <summary><h3>Guardar la canción en las Circuits</h3><small>para tocarla sin el ordenador</small></summary>
        <p class="note">Para escuchar no hace falta: lo que oyes lo toca la herramienta por USB. Esto guarda la canción entera en el pack de cada Circuit, como un proyecto.</p>
        <div class="row2" style="gap:8px;flex-wrap:wrap;align-items:center"><label class="lab" style="display:flex;gap:6px;align-items:center">Número de proyecto<select class="field" data-act="duoSet" data-k="proj">${[...Array(64).keys()].map((i) => html`<option value="${i + 1}" ${proj === i + 1 ? 'selected' : ''}>${i + 1}${projects[i] ? ' · ocupado' : ''}</option>`)}</select></label><span class="note">Es el hueco del pack (Projects) en Circuit Tracks y en Circuit Rhythm, y el mismo en las dos herramientas.</span></div>
        <h4 class="mlabel">1 · Circuit Tracks</h4>
        ${b ? html`<p class="note">El bajo, el lead, MIDI 1 y la percusión extra, sus ${plan.scenes.length} escenas y su cadena, con los patches y samples de «${b.name}». Viaja en el .circuittrackspack (Packs → ⤓ Para Components).</p>
          <div class="row2" style="gap:6px;flex-wrap:wrap"><button class="btn primary" data-act="duoToPack">Guardar como proyecto ${proj} de «${b.name}»</button></div>
          ${projects[proj - 1] ? html`<p class="note warnc">El proyecto ${proj} ya tiene «${projects[proj - 1].name || 'sin nombre'}»: se sustituye.</p>` : ''}` : html`<p class="note">Crea un pack en Packs: el proyecto usa sus patches y sus samples.</p>`}
        <p class="note">¿Prefieres grabarla? <button class="btn small" data-act="duoRec" ${o.tracks && !S.recording ? '' : 'disabled'}>● Grabación guiada en Circuit Tracks</button></p>
        <h4 class="mlabel" style="margin-top:12px">2 · Circuit Rhythm</h4>
        <p class="note">Abre la herramienta de Circuit Rhythm en este navegador y ve a 06 Canciones → Circuit Rhythm + Circuit Tracks: tendrá esta canción y el mismo número de proyecto, y la guardará en su pack con tu kit.</p>
        <div class="row2" style="gap:6px"><button class="btn small" data-act="duoCopy">Copiar código</button><button class="btn small" data-act="duoPaste">Pegar código…</button><span class="note">para llevarla a otro navegador u ordenador</span></div>
        <h4 class="mlabel" style="margin-top:12px">3 · Que suenen juntas</h4>
        <ol class="steps note"><li>Carga el proyecto ${proj} en las dos Circuits.</li><li>Comprueba que las dos tienen activado Clock Rx (Setup View; viene así de fábrica).</li><li>Pulsa «Arrancar los dos proyectos»: la herramienta les manda Start y el reloj a la vez y cada una toca su parte, escena a escena.</li></ol>
        <button class="btn ${clocking ? 'on' : ''}" data-act="duoClock" ${o.rhythm && o.tracks && !o.same ? '' : 'disabled'}>${clocking ? '■ Parar las dos' : '▶ Arrancar los dos proyectos'}</button>
        <p class="note">Desde Ableton también: activa Sync en las salidas MIDI de las dos Circuits y Ableton hace de reloj.</p>
        <h4 class="mlabel" style="margin-top:12px">Para Ableton u otro DAW</h4>
        <div class="row2" style="gap:6px;flex-wrap:wrap">${selCtl('midMode', [['dev', '.mid: canales de cada Circuit'], ['drumrack', '.mid: golpes en Drum Rack (canal 10)']], DuoT.midMode || 'dev')}<button class="btn" data-act="duoMidi">Exportar .mid</button><button class="btn" data-act="duoSheet">Descargar hoja de ruta</button></div>
        <h4 class="mlabel" style="margin-top:12px">Hoja de ruta</h4>
        <p class="note">Las mismas escenas en las dos Circuits. Cadena de cada pista de Circuit Tracks (8 = silencio; ⏱ = patrones vacíos que marcan cuánto dura la escena: MIDI 2 de Circuit Tracks y la pista 6 de Circuit Rhythm no suenan).</p>
        <div class="sg-rmw"><table class="t sg-rm"><tr><th>Esc.</th><th>Sección</th><th>Comp.</th><th>S1</th><th>S2</th><th>M1</th><th>M2</th><th>D1</th><th>D2</th><th>D3</th><th>D4</th></tr>
        ${plan.scenes.map((sc) => html`<tr class="${sc.same ? 'dup' : ''}"><td class="mono">${sc.n}</td><td>${L[sc.id] || sc.id}${sc.of > 1 ? html` <span class="dimc">${sc.copy + 1}/${sc.of}</span>` : ''}${sc.end ? html` <span class="dimc">· remate</span>` : ''}</td><td class="mono">${sc.bars}</td>${sc.same ? html`<td class="mono dimc" colspan="8">= ${sc.same} (Duplicate)</td>` : sc.lanes.slice(8).map((x) => html`<td class="mono ${x.key === 'off' ? 'dimc' : ''}">${duoChain(x)}</td>`)}</tr>`)}</table></div>
        ${plan.changed.length || plan.cut.length ? html`<p class="note warnc">Ajustado para que las dos Circuits lo toquen igual que aquí (16 escenas como mucho): ${[...plan.changed.map((c) => `${L[c.id] || c.id} ${c.from}→${c.to} c.`), ...plan.cut.map((c) => `${L[c] || c} fuera`)].join(' · ')}.</p>` : ''}
      </details>
    </div>
  </div></div>`;
}
const duoChain = (x) => (x.key === 'timer' ? `1–${x.to + 1}⏱` : x.key === 'off' ? '8' : x.from === x.to ? String(x.from + 1) : `${x.from + 1}–${x.to + 1}`);

// ---------- proyecto de Circuit Tracks ----------
let duoTplP = null;
function duoTemplate() { if (!duoTplP) duoTplP = inflateRaw(Uint8Array.from(atob(__NCS_TPL__), (c) => c.charCodeAt(0)), CTN.SIZE); return duoTplP; }
async function duoTracksProject(b) {
  const st = duoS(), { fam, plan } = duoCur(), pk = duoPick(b);
  const patches = pk.patches.map((i) => (i >= 0 ? duoPayload(pk.pat(i)) : null));
  return writeTracksProject(await duoTemplate(), {
    name: `Duo ${st.strategy} ${st.seed}`, tempo: st.tempo, swing: st.swing, root: st.root, scaleType: DUO_SCALE_IDS.indexOf(st.scale), steps: st.steps,
    patterns: Array.from({ length: 8 }, (_, t) => fam.lanes[8 + t]), lengths: (t) => (t === 3 ? 16 : st.steps),
    scenes: plan.scenes.map((sc) => ({ chains: sc.lanes.slice(8).map((x) => ({ from: x.from, to: x.to })) })),
    patchSlots: pk.patches.map((i) => (i >= 0 ? i : null)), patches, drumSamples: pk.drums,
  });
}
// La parte de Circuit Tracks en el formato de sus canciones (para la grabación guiada)
function duoTracksFam() {
  const { fam, plan } = duoCur();
  const tracks = Array.from({ length: 8 }, (_, t) => fam.lanes[8 + t].map((ev) => ({ notes: ev.map((e) => ({ t: e.t, n: e.n ?? 60, d: e.d ?? 0.5, v: e.v })) })));
  const tl = { sections: plan.sections.map((x) => ({ ...x, tracks: x.lanes.slice(8) })), scenes: plan.scenes.map((sc) => ({ ...sc, tracks: sc.lanes.slice(8) })) };
  return { fam: { steps: fam.steps, tracks }, tl };
}

// ---------- acciones ----------
function duoChange(f, { stop = false } = {}) {
  const T = DUO_DECK.T;
  if (stop) { duoStop(); T.sel = null; }
  duoSet(f(duoS()));
  if (T.sel && T.sel.to > duoTotal()) { duoStop(); T.sel = null; }
  rerender();
}
Object.assign(A, {
  sgMode: async (el) => { const m = el.dataset.v === 'duo' ? 'duo' : 'solo'; if (m === sgMode()) return; sgStopNow(); duoStop(); lib.settings.songMode = m; await lib.store.putMany('settings', [{ id: 'songMode', value: m }]); rerender(); },
  duoStrat: (el) => duoChange((s) => ({ ...s, strategy: el.dataset.v, reshuffle: 0 }), { stop: true }),
  duoNew: () => duoChange((s) => duoNext(s), { stop: !DUO_DECK.T.sel }),
  duoPats: () => duoChange((s) => duoNext(s, { keepStructure: true })),
  duoStruct: () => duoChange((s) => ({ ...s, reshuffle: s.reshuffle + 1 }), { stop: true }),
  duoLock: (el) => { duoSet(duoLock(duoS(), duoCur().fam, +el.dataset.i)); rerender(); },
  duoReroll: (el) => { duoSet(duoReroll(duoS(), +el.dataset.i)); rerender(); },
  duoConnect: async () => { await connectMidi(); rerender(); },
  duoTest: (el) => {
    const o = duoOuts(), dev = el.dataset.v, st = duoMidiState(), now = performance.now();
    const out = dev === 'rhythm' ? o.rhythm : o.tracks; if (!out) return;
    if (dev === 'rhythm') { const ch = st.rch[0] - 1; out.send([0x90 | ch, 60, 112], now); out.send([0x80 | ch, 60, 0], now + 180); toast('Debería sonar el bombo (pista 1) de Circuit Rhythm.', 3000); }
    else { const c1 = st.tch[0] - 1, cd = st.tch[4] - 1; out.send([0x90 | cd, 60, 112], now); out.send([0x80 | cd, 60, 0], now + 150); out.send([0x90 | c1, 48, 100], now + 250); out.send([0x80 | c1, 48, 0], now + 650); toast('Deberían sonar Drum 1 y una nota de Synth 1 de Circuit Tracks.', 3000); }
  },
  duoClock: () => {
    const T = DUO_DECK.T;
    if (T.playing === 'clock') { duoStop(); rerender(); return; }
    const o = duoOuts(); if (!o.rhythm || !o.tracks || o.same) { toast(DUO_MISSING(o), 5000); return; }
    duoStop(); sgStopNow(); patStopNow(); linkStop();
    const st = duoS(); T.player ||= new DuoPlayer();
    T.player.play({ outs: { rhythm: o.rhythm, tracks: o.tracks }, mode: 'clock', tempo: st.tempo, swing: st.swing, from: 0, to: duoTotal(), onEnd: () => { T.playing = null; cancelAnimationFrame(T.raf); if (S.view === 'songs') rerender(); } });
    T.playing = 'clock'; rerender(); DUO_DECK.tick();
  },
  duoMidi: () => {
    const st = duoS(), { fam, plan } = duoCur(), L = SG_SEC();
    const names = DUO_LANES.map((ln) => `${ln.dev === 'rhythm' ? 'Rhythm' : 'Tracks'} · ${DUO_LANE_TXT[ln.id][0]}${DUO_LANE_TXT[ln.id][1] ? ' (' + DUO_LANE_TXT[ln.id][1] + ')' : ''}`);
    download(`${safeFile('Duo ' + SG_STRAT[st.strategy].name + ' ' + st.style + ' ' + st.seed)}.mid`, duoToMidi(fam, plan, duoMidiState(), { names, sectionNames: L, title: `Duo ${st.strategy} ${st.seed}`, drumRack: (DuoT.midMode || 'dev') === 'drumrack' }), 'audio/midi');
  },
  duoSheet: () => {
    const st = duoS(), { plan } = duoCur(), L = SG_SEC();
    const rows = plan.scenes.map((sc) => [String(sc.n).padStart(3), ((L[sc.id] || sc.id) + (sc.of > 1 ? ` ${sc.copy + 1}/${sc.of}` : '') + (sc.end ? ' · remate' : '')).padEnd(18), String(sc.bars).padStart(4), ...(sc.same ? [`= escena ${sc.same} (Duplicate)`] : sc.lanes.slice(8).map((x) => duoChain(x).padEnd(6)))].join('  '));
    const txt = [`Circuit Tracks + Circuit Rhythm · ${SG_STRAT[st.strategy].name} · ${DRUM_STYLES[st.style]?.label || st.style} · ${NOTE_NAMES_ES[st.root]} ${SCALES[st.scale]?.ct || st.scale} · ${st.tempo} BPM · ${plan.bars} compases · semilla ${st.seed} · proyecto ${st.proj}`, '',
      'Las dos Circuits tienen las mismas escenas, con la misma duración: cada una toca su parte.', '',
      'Escenas de Circuit Tracks (cadena de patrones de cada pista; 8 = silencio; ⏱ = patrones vacíos que marcan la duración):',
      ['Esc.', 'Sección'.padEnd(18), 'Comp.', 'S1    ', 'S2    ', 'M1    ', 'M2    ', 'D1    ', 'D2    ', 'D3    ', 'D4'].join('  '), ...rows, '',
      'Para que suenen juntas:', `- Carga el proyecto ${st.proj} en las dos Circuits.`, '- Clock Rx activado en las dos (Setup View).', '- Arranca las dos con el mismo reloj: la herramienta («Arrancar los dos proyectos») o Ableton (Sync en las dos salidas MIDI).'].join('\n');
    download(`Hoja de ruta - ${safeFile('Duo ' + st.style + ' ' + st.seed)}.txt`, txt, 'text/plain');
  },
  duoCopy: async () => { const code = duoEncode(duoS()); try { await navigator.clipboard.writeText(code); toast('Código copiado: pégalo en «Pegar código…» de la otra herramienta.'); } catch { await modal('Código de la canción', html`<textarea class="field duo-code" readonly>${code}</textarea>`); } },
  duoPaste: async () => {
    const v = await modal('Pegar el código de una canción', html`<textarea class="field duo-code" id="duoCode" placeholder="DUO1.…"></textarea>`, [{ label: 'Cancelar', value: null }, { label: 'Usar esta canción', primary: true, value: (m) => $('#duoCode', m).value }]);
    if (!v) return;
    try { const s = duoDecode(v); duoStop(); DUO_DECK.T.sel = null; duoSet(s); rerender(); toast('Canción cargada.'); } catch { toast('El código no es de una canción para las dos Circuits.'); }
  },
  duoToPack: async () => {
    const b = duoBank(); if (!b) return;
    const st = duoS(), slot = st.proj - 1;
    try {
      const bytes = await duoTracksProject(b);
      await lib.ctpPutProject(b, slot, { name: `Duo ${st.strategy} ${st.seed}`, bytes });
      toast(`Parte de Circuit Tracks guardada como proyecto ${st.proj} de «${b.name}». Exporta el pack (Packs → ⤓ Para Components) y envíalo a Circuit Tracks.`, 7000);
      rerender();
    } catch (e) { toast('No se pudo guardar el proyecto: ' + e.message, 6000); }
  },
  duoRec: async () => {
    const st = duoS(), { fam, tl } = duoTracksFam();
    const off = new Set([3, ...(st.ext ? [] : [2]), ...(st.perc ? [] : [4, 5, 6, 7])]);
    duoStop();
    await sgRecordWith({ fam, tl, off, steps: st.steps, tempo: st.tempo, keyName: songKeyName(st.root, st.scale), loadPatches: duoLoadPatches, hasPatches: true, recorded: (DuoT.recorded ||= {}) });
  },
});
document.addEventListener('change', (e) => {
  const el = e.target, T = DUO_DECK.T;
  if (el.dataset.act === 'duoPort') { lib.settings[el.dataset.k === 'rhythm' ? 'duoRhythmOut' : 'duoTracksOut'] = el.value; lib.store.putMany('settings', [{ id: el.dataset.k === 'rhythm' ? 'duoRhythmOut' : 'duoTracksOut', value: el.value }]); if (T.playing) duoStop(); rerender(); return; }
  if (el.dataset.act !== 'duoSet') return;
  const s = duoS(), k = el.dataset.k, v = el.value, n = { ...s };
  if (k === 'midMode') { DuoT.midMode = v; return; }
  if (k === 'style') { n.style = v; if (!DuoT.tempoTouched) n.tempo = DUO_STYLES[v] || s.tempo; }
  else if (k === 'tempo') { n.tempo = Math.max(40, Math.min(240, +v || 130)); DuoT.tempoTouched = true; }
  else if (k === 'root') n.root = +v;
  else if (k === 'scale') n.scale = v;
  else if (k === 'steps') { n.steps = +v; n.frozen = {}; }
  else if (k === 'density') n.density = +v;
  else if (k === 'swing') n.swing = +v;
  else if (k === 'prob') n.prob = v === '1';
  else if (k === 'perc') n.perc = v === '1';
  else if (k === 'proj') n.proj = +v;
  else if (k === 'bass' || k === 'lead' || k === 'ext') { n[k] = v; n.frozen = { ...s.frozen }; delete n.frozen[DUO_L[k]]; }
  else return;
  const restart = (k === 'tempo' || k === 'swing') && T.playing === 'notes', stop = k === 'steps';
  if (stop) { duoStop(); T.sel = null; }
  duoSet(n);
  if (restart) { const cur = T.segs[duoSegAt(T.segs, T.player.cursor)?.i ?? 0]; if (cur) DUO_DECK.start([{ ...cur, at: 0 }], { to: cur.once ? duoClipLen(cur.clip) : Infinity }); } else rerender();
});
// el apartado plegado sigue abierto al redibujar
document.addEventListener('toggle', (e) => { if (e.target.classList?.contains('duo-dev')) DuoT.devOpen = e.target.open; }, true);

// para las pruebas de navegador
if (window.__ctpl) window.__ctpl.duo = { st: () => duoS(), cur: () => duoCur(), T: DUO_DECK.T, loops: () => duoLoops(), outs: () => duoOuts(), project: async () => duoTracksProject(duoBank()) };
if (window.__ctpl) window.__ctpl.solo = { T: SOLO_DECK.T, cur: () => soloCur(), loops: () => SOLO_DECK.loops(), link: LINK };
