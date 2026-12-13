// Circuit Tracks · canción con Circuit Rhythm (v3.20; rehecha en la v3.22), dentro de Canciones. Se empaqueta después de
// song_ui.js, en el mismo ámbito. El motor (core/duo.js) es el mismo archivo que en la herramienta de Circuit Rhythm: las
// dos ven la misma canción y los mismos loops guardados (localStorage común: lo que cambias en una aparece en la otra).
// v3.22: la canción se ve troceada por patrones; un clic en cualquier trozo (o en la regla, o en una sección) lo pone en
// bucle en las dos Circuits, y lo siguiente que elijas entra al acabar la vuelta (o en el compás). ★ guarda el trozo como
// loop y los loops guardados se lanzan en directo (teclas 1–9). Cada Circuit sale por su puerto (duoPickPort), con
// prueba y elección a mano. Lo de guardar en las Circuits (proyecto, reloj común, grabación guiada, .mid) va plegado.
import { duoState, duoFamily, duoPlan, duoEvents, duoMidiOf, duoToMidi, duoLock, duoReroll, duoNext, duoEncode, duoDecode, duoShared, duoArrange, duoBassStyle, duoLeadStyle, duoBlocks, duoSegEvents, duoQueue, duoSegAt, duoClipLen, duoSnapshot, duoLoopsClean, duoPickPort, DuoPlayer, DUO_LANES, DUO_L, DUO_SCALE_IDS, DUO_STYLE_IDS, DUO_STYLES, DUO_STRATEGY_IDS, DUO_BASS_STYLES, DUO_LEAD_STYLES, DUO_EXT_STYLES, DUO_STORE_KEY, DUO_LOOPS_KEY, DUO_MAX_LOOPS, DUO_SLOT_TAG } from '../core/duo.js';
import { writeTracksProject, CTN } from '../core/ctproject.js';
import { inflateRaw } from '../core/zip.js';
import { SCALES, STYLES, DRUM_STYLES, NOTE_NAMES_ES } from '../core/patterns.js';

const DUO_LANE_TXT = { kick: ['Kick', ''], clap: ['Clap', ''], hat: ['Closed hat', ''], ohat: ['Open hat', ''], perc: ['Perc', ''], fx: ['FX / Atmos', ''],
  bass: ['Synth 1', 'bajo'], lead: ['Synth 2', 'lead / stabs'], ext: ['MIDI 1', 'sinte externo'], low: ['Drum 1', 'grave (tom, conga)'], rim: ['Drum 2', 'rim'], shaker: ['Drum 3', 'shaker'], bell: ['Drum 4', 'clave / cencerro'],
  rclock: ['Pista 6', 'reloj de escenas'], rfree: ['Pista 7', 'libre'], tclock: ['MIDI 2', 'reloj de escenas'] };
const DUO_HIDE = new Set([DUO_L.rclock, DUO_L.rfree, DUO_L.tclock]);
const DUO_SLOT_TXT = ['ligero (intro o break)', 'A', 'A', 'A′ (remate)', 'fill', 'B', 'build', ''];
// sample de cada pista Drum, si el nombre lo dice (si no, la página de percusión de un kit hecho con la herramienta de Circuit Rhythm)
const DUO_DRUM_HINT = [/tom|conga|bongo|low ?perc|timbal/i, /rim|stick|snap|ghost|snare/i, /shak|ride|tamb|maraca|cabasa|hat/i, /clave|cowbell|bell|block|clap|perc|click/i];

// sel: trozo elegido (pasos de la canción) · len: compases al pulsar la regla · segs: lo que suena y lo que está en cola
const DuoT = { player: null, mutes: new Set(), solo: null, segs: [], sel: null, len: 2, quant: 'loop', playing: null, raf: 0, cache: null, saveT: 0, tempoTouched: false, loops: null };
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
// loops guardados: comunes a las dos herramientas
function duoLoops() {
  if (!DuoT.loops) { let x = null; try { x = JSON.parse(localStorage.getItem(DUO_LOOPS_KEY) || 'null'); } catch { /* nada */ } DuoT.loops = duoLoopsClean(x || lib.settings.duoLoops || []); }
  return DuoT.loops;
}
function duoLoopsSave(arr) {
  DuoT.loops = duoLoopsClean(arr); lib.settings.duoLoops = DuoT.loops;
  lib.store.putMany('settings', [{ id: 'duoLoops', value: DuoT.loops }]);
  try { localStorage.setItem(DUO_LOOPS_KEY, JSON.stringify(DuoT.loops)); } catch { /* sin almacén común */ }
}
window.addEventListener('storage', (e) => {
  if (e.key === DUO_LOOPS_KEY) { DuoT.loops = null; if (S.view === 'songs' && sgMode() === 'duo') rerender(); return; }
  if (e.key !== DUO_STORE_KEY || !e.newValue) return;
  let x; try { x = JSON.parse(e.newValue); } catch { return; }
  if (!x || !x.st || x.from === 'tracks' || !S.duo) { if (x && x.st && x.from !== 'tracks') S.duo = null; return; }
  if (JSON.stringify(duoShared(S.duo)) === JSON.stringify(duoShared(x.st))) return;
  if (['strategy', 'reshuffle', 'steps', 'tempo'].some((k) => S.duo[k] !== duoState(x.st)[k])) { duoStop(); DuoT.sel = null; }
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
function duoMutes() { if (DuoT.solo == null) return DuoT.mutes; return new Set(DUO_LANES.map((_, l) => l).filter((l) => l !== DuoT.solo)); }
function duoEv(a, b) { const c = duoCur(), st = duoMidiState(); return duoSegEvents(DuoT.segs, c.fam, c.plan, a, b, duoMutes()).map((e) => ({ ...e, ...duoMidiOf(e, st) })); }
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

// ---------- escucha: lo que suena en bucle y lo que entra después ----------
const duoTotal = () => duoCur().plan.bars * 16;
async function duoStart(segs, { to = Infinity } = {}) {
  const o = duoOuts();
  if ((!o.rhythm && !o.tracks) || o.same) { toast(DUO_MISSING(o), 5000); rerender(); return false; }
  duoStop(); if (S.sgPlaying) sgStopNow();
  await duoLoadPatches();
  const st = duoS(), ms = duoMidiState();
  DuoT.segs = segs; DuoT.player = DuoT.player || new DuoPlayer();
  DuoT.player.play({ outs: { rhythm: o.rhythm, tracks: o.tracks }, mode: 'notes', tempo: st.tempo, swing: st.swing, from: 0, to, loop: false,
    channels: { rhythm: ms.rch.map((c) => c - 1), tracks: [...new Set(ms.tch.map((c) => c - 1))] }, events: duoEv,
    onEnd: () => { DuoT.playing = null; DuoT.segs = []; cancelAnimationFrame(DuoT.raf); if (S.view === 'songs') rerender(); } });
  DuoT.playing = 'notes';
  if (!o.rhythm || !o.tracks) toast(DUO_MISSING(o), 5000);
  rerender(); duoTick();
  return true;
}
// Pone un clip a sonar: si ya suena algo, entra en el siguiente punto de cambio (al acabar la vuelta o en el compás)
function duoClip(clip, { once = false } = {}) {
  const P = DuoT.player;
  if (DuoT.playing === 'notes' && P?.playing) {
    const cur = duoSegAt(DuoT.segs, P.cursor)?.seg || DuoT.segs[DuoT.segs.length - 1];
    const quant = DuoT.quant === 'bar' || (cur && duoClipLen(cur.clip) > 128) ? 'bar' : 'loop';
    DuoT.segs = duoQueue(DuoT.segs, clip, P.cursor, quant); P.o.to = Infinity; rerender();
    return;
  }
  duoStart([{ clip, at: 0, once }], { to: once ? duoClipLen(clip) : Infinity });
}
function duoStop() { if (DuoT.player) DuoT.player.stop(); DuoT.playing = null; DuoT.segs = []; cancelAnimationFrame(DuoT.raf); }
function duoSelect(from, to, { play = true } = {}) {
  const total = duoTotal();
  from = Math.max(0, Math.min(total - 16, Math.round(from / 16) * 16)); to = Math.max(from + 16, Math.min(total, Math.round(to / 16) * 16));
  DuoT.sel = { from, to };
  const o = duoOuts();
  if (play && (o.rhythm || o.tracks) && !o.same) duoClip({ kind: 'song', from, to }); else rerender();
}
function duoTick() {
  if (!DuoT.playing || !DuoT.player) return;
  const P = DuoT.player, p = P.pos(), total = duoTotal(), ln = $('#duoLine'), lbl = $('#duoPos');
  if (p != null && DuoT.playing === 'notes') {
    const at = duoSegAt(DuoT.segs, p), clip = at?.seg.clip;
    if (ln) { const song = clip?.kind === 'song' ? clip.from + at.rel : null; ln.hidden = song == null; if (song != null) ln.style.setProperty('--a', song / total); }
    const next = DuoT.segs.find((x) => x.at >= P.cursor && x !== at?.seg);
    if (lbl && at) lbl.textContent = (clip.kind === 'song' ? `compás ${Math.floor((clip.from + at.rel) / 16) + 1} de ${total / 16}` : `loop «${clip.loop.name}» · vuelta ${at.round + 1}`) + (next ? ' · después: ' + (next.clip.kind === 'loop' ? '«' + next.clip.loop.name + '»' : `compases ${next.clip.from / 16 + 1}–${next.clip.to / 16}`) : '');
    for (const el of document.querySelectorAll('.duo-pad')) {
      const id = el.dataset.id, on = clip?.kind === 'loop' && clip.loop.id === id, q = next?.clip.kind === 'loop' && next.clip.loop.id === id;
      el.classList.toggle('on', on); el.classList.toggle('queued', !!q);
      if (on) el.style.setProperty('--pg', (at.rel / duoClipLen(clip)).toFixed(3));
    }
  } else if (p != null && lbl) {
    if (ln) { ln.hidden = false; ln.style.setProperty('--a', Math.max(0, p) / total); }
    lbl.textContent = `compás ${Math.max(1, Math.floor(p / 16) + 1)} de ${total / 16} · reloj a las dos Circuits`;
  }
  DuoT.raf = requestAnimationFrame(duoTick);
}

// ---------- vista ----------
function sgModeBar() {
  const duo = sgMode() === 'duo';
  return html`<div class="duo-mode" role="radiogroup" aria-label="Canción para"><span class="lbl">Canción para</span><span class="segb"><button class="${duo ? '' : 'on'}" role="radio" aria-checked="${!duo}" data-act="sgMode" data-v="solo">Circuit Tracks</button><button class="${duo ? 'on' : ''}" role="radio" aria-checked="${duo}" data-act="sgMode" data-v="duo">Circuit Tracks + Circuit Rhythm</button></span></div>`;
}
const duoBars = (a, b) => (b - a <= 16 ? `compás ${a / 16 + 1}` : `compases ${a / 16 + 1}–${b / 16}`);
function duoMini(lp) {
  const rows = DUO_LANES.map((ln, l) => l).filter((l) => !DUO_HIDE.has(l)), y = Object.fromEntries(rows.map((l, i) => [l, i]));
  const seen = new Set(), rects = [];
  for (const e of lp.ev) { const x = Math.floor((e.s / lp.len) * 64), k = e.l + ':' + x; if (y[e.l] == null || seen.has(k)) continue; seen.add(k); rects.push(`<rect x="${x}" y="${y[e.l] * 2}" width="${e.n != null ? Math.max(1, Math.round((e.d / lp.len) * 64)) : 1}" height="1.4" class="${DUO_LANES[e.l].dev === 'rhythm' ? 'r' : DUO_LANES[e.l].kind === 'hit' ? 'd' : 's'}"/>`); }
  return raw(`<svg class="duo-mini" viewBox="0 0 64 ${rows.length * 2}" preserveAspectRatio="none" aria-hidden="true">${rects.join('')}</svg>`);
}
function viewDuo() {
  const st = duoS(), { fam, plan, blocks } = duoCur(), L = SG_SEC(), o = duoOuts(), b = duoBank(), pk = b ? duoPick(b) : null, live = !!(o.rhythm || o.tracks) && !o.same;
  const total = plan.bars * 16, P = (x) => (x * 100) / total, shape = sgShapePath(plan.sections, 1000, 34), stName = SG_STRAT[st.strategy].name, loops = duoLoops(), sel = DuoT.sel;
  const selCtl = (k, opts, v) => html`<select class="field" data-act="duoSet" data-k="${k}">${opts.map(([val, l]) => html`<option value="${val}" ${String(v) === String(val) ? 'selected' : ''}>${l}</option>`)}</select>`;
  const synthLabel = (k) => STYLES[k]?.label || k;
  const sub = (l) => {
    const id = DUO_LANES[l].id;
    if (id === 'bass') return synthLabel(duoBassStyle(st)) + (pk && pk.patches[0] >= 0 ? ' · ' + pk.pat(pk.patches[0]).name : '');
    if (id === 'lead') return synthLabel(duoLeadStyle(st)) + (pk && pk.patches[1] >= 0 ? ' · ' + pk.pat(pk.patches[1]).name : '');
    if (id === 'ext') return st.ext ? synthLabel(st.ext) : 'apagada';
    if (DUO_LANES[l].dev === 'tracks' && DUO_LANES[l].kind === 'hit') return !st.perc ? 'apagada' : DUO_LANE_TXT[id][1] + (pk && pk.samples[pk.drums[DUO_LANES[l].drum]] ? ' · ' + pk.samples[pk.drums[DUO_LANES[l].drum]].name : '');
    return '';
  };
  const byLane = new Map(); for (const x of blocks) (byLane.get(x.l) || byLane.set(x.l, []).get(x.l)).push(x);
  const lane = (l) => {
    const ln = DUO_LANES[l], [nm] = DUO_LANE_TXT[ln.id], locked = !!st.frozen[l], muted = duoMutes().has(l), solo = DuoT.solo === l, off = (ln.id === 'ext' && !st.ext) || (ln.dev === 'tracks' && ln.kind === 'hit' && !st.perc);
    const cls = ln.dev === 'rhythm' ? 'rh' : ln.kind === 'hit' ? 'drum' : 'synth';
    return html`<div class="sg-lane duo-l ${muted ? 'muted' : ''} ${solo ? 'solo' : ''} ${off ? 'off' : ''}"><span class="sg-lh duo-lh"><button class="sg-lock ${locked ? 'on' : ''}" data-act="duoLock" data-i="${l}" title="Conservar los patrones de este carril" aria-pressed="${locked}">${raw(locked ? IC.lockOn : IC.lockOff)}</button><button class="duo-name" data-act="duoMute" data-i="${l}" title="Clic: silenciar · Mayús+clic: solo" aria-pressed="${muted}">${nm}</button><button class="duo-dice" data-act="duoReroll" data-i="${l}" title="Otro patrón (solo este carril)" ${locked || off ? 'disabled' : ''}>↻</button><small>${sub(l)}</small></span>
      <div class="duo-cells">${(byLane.get(l) || []).map((x) => html`<i class="duo-b s${x.slot} ${cls}" style="left:${P(x.s)}%;width:${P(x.len)}%" data-act="duoBlock" data-a="${x.s}" data-b="${x.s + x.len}" title="${nm} · ${DUO_SLOT_TXT[x.slot]} · ${duoBars(x.s, x.s + x.len)}">${DUO_SLOT_TAG[x.slot]}</i>`)}</div></div>`;
  };
  const grp = (label, port) => html`<div class="sg-lane duo-grp"><span>${label}</span><span class="mono">${port ? '● ' + port.name : 'sin conectar'}</span></div>`;
  const kitSamples = pk ? pk.samples.map((s, i) => [i, s]).filter(([, s]) => s) : [];
  const projects = b ? lib.kitById(b.kit?.projects)?.projects || [] : [];
  const proj = st.proj, playing = DuoT.playing === 'notes', clocking = DuoT.playing === 'clock';
  const patchSel = (k) => { const opts = b ? b.slots.map((id, i) => [i, id]).filter(([, id]) => id) : []; return html`<label class="lab">${k ? 'Synth 2' : 'Synth 1'}<select class="field" data-act="duoPick" data-k="patches" data-i="${k}"><option value="-1">El de la plantilla (patch inicial)</option>${opts.map(([i, id]) => { const p = lib.byId(id); return html`<option value="${i}" ${pk.patches[k] === i ? 'selected' : ''}>${i + 1} · ${p.name}${effCat(p) ? ' · ' + (CAT_LABEL[effCat(p)] || effCat(p)) : ''}</option>`; })}</select></label>`; };
  const drumSel = (d) => html`<label class="lab">Drum ${d + 1}<select class="field" data-act="duoPick" data-k="drums" data-i="${d}">${kitSamples.length ? '' : html`<option value="${pk.drums[d]}" selected>Sample ${pk.drums[d] + 1}</option>`}${kitSamples.map(([i, s]) => html`<option value="${i}" ${pk.drums[d] === i ? 'selected' : ''}>${i + 1} · ${s.name}</option>`)}</select></label>`;
  const portSel = (dev, cur) => html`<select class="field small" data-act="duoPort" data-k="${dev}" aria-label="${dev === 'rhythm' ? 'Puerto de Circuit Rhythm' : 'Puerto de Circuit Tracks'}"><option value="">${o.list.length ? 'Automático' : 'Sin puertos'}</option>${o.list.map((x) => html`<option value="${x.id}" ${cur && cur.id === x.id ? 'selected' : ''}>${x.name}</option>`)}</select>`;
  const outRow = (dev, port, label) => html`<span class="duo-out ${port ? 'ok' : ''}"><b>${port ? '●' : '○'} ${label}</b>${portSel(dev, port)}<button class="btn small" data-act="duoTest" data-v="${dev}" ${port ? '' : 'disabled'} title="Manda un golpe corto para comprobar que suena">Probar</button></span>`;
  const lenBtn = (n) => html`<button class="${DuoT.len === n ? 'on' : ''}" data-act="duoLen" data-v="${n}" aria-pressed="${DuoT.len === n}">${n}</button>`;
  const step = plan.bars > 64 ? 8 : 4;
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
      ${b ? html`<h3 class="sg-h">Sonidos del pack «${b.name}»</h3><div class="sg-patches">${patchSel(0)}${patchSel(1)}</div><div class="grid2" style="margin-top:8px">${[0, 1, 2, 3].map(drumSel)}</div>
        <p class="note">Los patches se cargan en Circuit Tracks al escuchar (solo en la RAM). ${kitSamples.length ? '' : 'Este pack no tiene samples: elige un kit en Packs (por ejemplo, uno hecho con la herramienta de Circuit Rhythm).'}</p>` : ''}
    </div>
    <div>
      <div class="box sg-arr">
        <div class="duo-outs"><span class="lbl">Salidas</span>${o.access ? html`${outRow('rhythm', o.rhythm, 'Circuit Rhythm')}${outRow('tracks', o.tracks, 'Circuit Tracks')}` : html`<button class="btn primary small" data-act="duoConnect">Conectar las Circuits</button><span class="note">Conéctalas por USB y pulsa aquí.</span>`}</div>
        ${o.access && (!o.rhythm || !o.tracks || o.same) ? html`<p class="note warnc duo-miss">${DUO_MISSING(o)} En Windows, cierra Components o Ableton si tienen abierto el puerto de Circuit Tracks o de Circuit Rhythm.</p>` : ''}
        <div class="sg-bar">
          <button class="btn ${playing ? 'on' : ''}" data-act="duoPlay" ${live ? '' : 'disabled'} title="Espacio">${raw(playing ? IC.stop : IC.play)}${playing ? 'Parar' : sel ? 'Escuchar en bucle' : 'Escuchar la canción'}</button>
          <span class="sg-sep"></span>
          <button class="btn accent" data-act="duoNew" title="N">Otra canción</button><button class="btn" data-act="duoPats" title="P">Otros patrones</button><button class="btn" data-act="duoStruct" title="E">Otra estructura</button>
          <span class="sp"></span><span class="note mono">semilla ${st.seed}</span>
        </div>
        <h3>Arreglo · ${stName}<small>${plan.bars} compases · ${nfx(sgMinutes(plan.sections, st.tempo))} min a ${st.tempo} BPM · ${NOTE_NAMES_ES[st.root]} ${SCALES[st.scale]?.ct || st.scale}</small></h3>
        <div class="sg-tl duo-tl" id="duoTl">
          <div class="sg-lane sg-head"><span class="sg-lh"></span><div class="duo-cells duo-secs">${plan.sections.map((x) => html`<button class="sg-sec" style="left:${P(x.start * 16)}%;width:${P(x.bars * 16)}%" data-act="duoSec" data-i="${x.index}" title="Esta sección en bucle"><b>${L[x.id] || x.id}</b><small>${sceneRange(plan, x)} · ${x.bars}</small></button>`)}</div></div>
          <div class="sg-lane duo-ruler"><span class="sg-lh"><small>Compás</small></span><div class="duo-cells">${Array.from({ length: plan.bars }, (_, k) => html`<i class="duo-bar ${k % step === 0 ? 'q' : ''}" style="left:${P(k * 16)}%;width:${P(16)}%" data-act="duoBar" data-k="${k}" title="${duoBars(k * 16, (k + DuoT.len) * 16)} en bucle">${k % step === 0 ? k + 1 : ''}</i>`)}</div></div>
          <div class="sg-lane sg-energy"><span class="sg-lh"><small>Energía</small></span><svg class="sg-curve" viewBox="0 0 1000 34" preserveAspectRatio="none" aria-hidden="true">${plan.sections.slice(1).map((x) => html`<line x1="${(x.start * 1000) / plan.bars}" x2="${(x.start * 1000) / plan.bars}" y1="0" y2="34"/>`)}<path class="a" d="${shape.area}"/><path class="l" d="${shape.line}"/></svg></div>
          ${grp('Circuit Rhythm', o.rhythm)}${DUO_LANES.map((x, l) => (x.dev === 'rhythm' && !DUO_HIDE.has(l) ? lane(l) : ''))}
          ${grp('Circuit Tracks', o.tracks)}${DUO_LANES.map((x, l) => (x.dev === 'tracks' && !DUO_HIDE.has(l) ? lane(l) : ''))}
          ${sel ? html`<div class="duo-sel" style="--a:${sel.from / total};--w:${(sel.to - sel.from) / total}"></div>` : ''}
          <div class="sg-line" id="duoLine" hidden></div>
        </div>
        <div class="duo-loopbar">
          ${sel ? html`<span class="duo-selinfo"><b>En bucle:</b> ${duoBars(sel.from, sel.to)} <button class="btn small ghost" data-act="duoClear" title="Esc">✕</button></span>` : html`<span class="note">Clic en un trozo, en la regla o en una sección: suena en bucle. Mayús+clic alarga el trozo.</span>`}
          <span class="duo-seg"><span class="lbl" title="Compases que suenan en bucle al pulsar la regla">Trozo</span><span class="segb">${[1, 2, 4, 8].map(lenBtn)}</span><span class="lbl">compases</span></span>
          <span class="duo-seg"><span class="lbl">Cambia</span><span class="segb"><button class="${DuoT.quant === 'loop' ? 'on' : ''}" data-act="duoQuant" data-v="loop">al acabar la vuelta</button><button class="${DuoT.quant === 'bar' ? 'on' : ''}" data-act="duoQuant" data-v="bar">en el compás</button></span></span>
          <span class="sp"></span>
          <button class="btn primary" data-act="duoSaveLoop" ${sel ? '' : 'disabled'} title="G">★ Guardar loop</button>
        </div>
        <div class="sg-foot"><span class="note" id="duoPos"></span></div>
        <p class="note sg-keys"><kbd>Espacio</kbd> escuchar / parar · <kbd>←</kbd> <kbd>→</kbd> el trozo anterior / siguiente · <kbd>-</kbd> <kbd>+</kbd> más corto / más largo · <kbd>G</kbd> guardar loop · <kbd>1</kbd>–<kbd>9</kbd> lanzar un loop · <kbd>Esc</kbd> quitar el trozo · <kbd>N</kbd> otra canción · <kbd>P</kbd> otros patrones · <kbd>E</kbd> otra estructura</p>
        <p class="note duo-legend"><b>L</b> ligero · <b>A</b> groove · <b>A′</b> remate · <b>F</b> fill · <b>B</b> groove B · <b>↗</b> build. Clic en el nombre de un carril: silenciarlo (Mayús+clic: solo); ↻ otro patrón solo para él.</p>
      </div>
      <div class="box duo-loops">
        <h3>Mis loops<small>${loops.length ? `${loops.length} · los mismos en la herramienta de Circuit Rhythm` : ''}</small></h3>
        ${loops.length ? html`<div class="duo-pads">${loops.map((lp, i) => html`<div class="duo-pad" data-id="${lp.id}"><button class="duo-pl" data-act="duoLaunch" data-i="${i}" title="${playing ? 'Entra al acabar la vuelta' : 'Lanzar en bucle'}">${i < 9 ? html`<kbd>${i + 1}</kbd>` : ''}<b>${lp.name}</b><small>${lp.len / 16} ${lp.len === 16 ? 'compás' : 'compases'}</small>${duoMini(lp)}</button><span class="duo-pa"><button data-act="duoLoopRen" data-i="${i}" title="Cambiar el nombre">✎</button><button data-act="duoLoopDel" data-i="${i}" title="Quitar">✕</button></span><i class="pg"></i></div>`)}</div>
          <p class="note">Clic o <kbd>1</kbd>–<kbd>9</kbd>: suena en bucle en las dos Circuits; si ya suena algo, entra ${DuoT.quant === 'bar' ? 'en el compás siguiente' : 'al acabar la vuelta'}. Los loops se guardan con el tempo de ahora y sin los carriles silenciados.</p>`
        : html`<p class="note">Aún no hay loops. Haz clic en un trozo de la canción, escúchalo en bucle y pulsa ★ Guardar loop (o <kbd>G</kbd>). Luego lánzalos aquí en directo, uno tras otro.</p>`}
      </div>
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
function duoAutoName(sel) {
  const { plan } = duoCur(), L = SG_SEC(), sec = plan.sections.find((x) => sel.from >= x.start * 16 && sel.from < (x.start + x.bars) * 16);
  return `${sec ? L[sec.id] || sec.id : 'Loop'} · ${sel.to - sel.from <= 16 ? 'c. ' + (sel.from / 16 + 1) : 'c. ' + (sel.from / 16 + 1) + '–' + sel.to / 16}`;
}

// ---------- acciones ----------
function duoChange(f, { stop = false } = {}) {
  if (stop) { duoStop(); DuoT.sel = null; }
  duoSet(f(duoS()));
  if (DuoT.sel && DuoT.sel.to > duoTotal()) { duoStop(); DuoT.sel = null; }
  rerender();
}
const duoMove = (dir) => { const s = DuoT.sel; if (!s) return; const n = s.to - s.from, total = duoTotal(); let a = s.from + dir * n; if (a < 0) a = 0; if (a + n > total) a = Math.max(0, total - n); if (a !== s.from) duoSelect(a, a + n); };
const duoResize = (k) => { const s = DuoT.sel; if (!s) return; const n = Math.max(16, Math.min(512, k > 1 ? (s.to - s.from) * 2 : (s.to - s.from) / 2)); duoSelect(s.from, s.from + n); };
const duoLaunch = (i) => { const lp = duoLoops()[i]; if (!lp) return; const o = duoOuts(); if ((!o.rhythm && !o.tracks) || o.same) { toast(DUO_MISSING(o), 5000); return; } duoClip({ kind: 'loop', loop: lp }); };
Object.assign(A, {
  sgMode: async (el) => { const m = el.dataset.v === 'duo' ? 'duo' : 'solo'; if (m === sgMode()) return; sgStopNow(); duoStop(); lib.settings.songMode = m; await lib.store.putMany('settings', [{ id: 'songMode', value: m }]); rerender(); },
  duoStrat: (el) => duoChange((s) => ({ ...s, strategy: el.dataset.v, reshuffle: 0 }), { stop: true }),
  duoNew: () => duoChange((s) => duoNext(s), { stop: !DuoT.sel }),
  duoPats: () => duoChange((s) => duoNext(s, { keepStructure: true })),
  duoStruct: () => duoChange((s) => ({ ...s, reshuffle: s.reshuffle + 1 }), { stop: true }),
  duoLock: (el) => { duoSet(duoLock(duoS(), duoCur().fam, +el.dataset.i)); rerender(); },
  duoReroll: (el) => { duoSet(duoReroll(duoS(), +el.dataset.i)); rerender(); },
  duoMute: (el, e) => {
    const l = +el.dataset.i;
    if (e?.altKey || e?.shiftKey) DuoT.solo = DuoT.solo === l ? null : l;
    else if (DuoT.solo != null) DuoT.solo = null;
    else if (DuoT.mutes.has(l)) DuoT.mutes.delete(l); else DuoT.mutes.add(l);
    rerender();
  },
  duoPlay: () => {
    if (DuoT.playing === 'notes') { duoStop(); rerender(); return; }
    if (DuoT.sel) duoClip({ kind: 'song', from: DuoT.sel.from, to: DuoT.sel.to }); else duoClip({ kind: 'song', from: 0, to: duoTotal() }, { once: true });
  },
  duoBlock: (el, e) => {
    let a = +el.dataset.a, b = +el.dataset.b;
    if (e?.shiftKey && DuoT.sel) { a = Math.min(a, DuoT.sel.from); b = Math.max(b, DuoT.sel.to); }
    duoSelect(a, b);
  },
  duoBar: (el, e) => { const k = +el.dataset.k; if (e?.shiftKey && DuoT.sel) duoSelect(Math.min(k * 16, DuoT.sel.from), Math.max((k + 1) * 16, DuoT.sel.to)); else duoSelect(k * 16, (k + DuoT.len) * 16); },
  duoSec: (el) => { const x = duoCur().plan.sections.find((y) => y.index === +el.dataset.i); if (x) duoSelect(x.start * 16, (x.start + x.bars) * 16); },
  duoLen: (el) => { DuoT.len = +el.dataset.v; if (DuoT.sel) duoSelect(DuoT.sel.from, DuoT.sel.from + DuoT.len * 16); else rerender(); },
  duoQuant: (el) => { DuoT.quant = el.dataset.v === 'bar' ? 'bar' : 'loop'; rerender(); },
  duoClear: () => { DuoT.sel = null; rerender(); },
  duoSaveLoop: async () => {
    const sel = DuoT.sel; if (!sel) { toast('Elige antes un trozo de la canción.'); return; }
    const loops = duoLoops(); if (loops.length >= DUO_MAX_LOOPS) { toast(`Ya hay ${DUO_MAX_LOOPS} loops: quita alguno para guardar más.`); return; }
    const { fam, plan } = duoCur(), snap = duoSnapshot(fam, plan, sel.from, sel.to, duoMutes());
    if (!snap.ev.length) { toast('En ese trozo no suena nada.'); return; }
    const lp = { id: 'L' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), name: duoAutoName(sel), len: snap.len, ev: snap.ev, at: Date.now(), tempo: duoS().tempo };
    duoLoopsSave([...loops, lp]);
    toast(`Loop guardado: «${lp.name}»${loops.length < 9 ? ` (tecla ${loops.length + 1})` : ''}.`, 3500);
    rerender();
  },
  duoLaunch: (el) => duoLaunch(+el.dataset.i),
  duoLoopDel: (el) => { const i = +el.dataset.i, lp = duoLoops()[i]; if (!lp) return; duoLoopsSave(duoLoops().filter((_, k) => k !== i)); toast(`Quitado «${lp.name}».`); rerender(); },
  duoLoopRen: async (el) => {
    const i = +el.dataset.i, lp = duoLoops()[i]; if (!lp) return;
    const v = await modal('Nombre del loop', html`<input class="field" id="duoLoopName" value="${lp.name}" maxlength="60">`, [{ label: 'Cancelar', value: null }, { label: 'Guardar', primary: true, value: (m) => $('#duoLoopName', m).value }]);
    if (v == null || !v.trim()) return;
    duoLoopsSave(duoLoops().map((x, k) => (k === i ? { ...x, name: v.trim() } : x))); rerender();
  },
  duoConnect: async () => { await connectMidi(); rerender(); },
  duoTest: (el) => {
    const o = duoOuts(), dev = el.dataset.v, st = duoMidiState(), now = performance.now();
    const out = dev === 'rhythm' ? o.rhythm : o.tracks; if (!out) return;
    if (dev === 'rhythm') { const ch = st.rch[0] - 1; out.send([0x90 | ch, 60, 112], now); out.send([0x80 | ch, 60, 0], now + 180); toast('Debería sonar el bombo (pista 1) de Circuit Rhythm.', 3000); }
    else { const c1 = st.tch[0] - 1, cd = st.tch[4] - 1; out.send([0x90 | cd, 60, 112], now); out.send([0x80 | cd, 60, 0], now + 150); out.send([0x90 | c1, 48, 100], now + 250); out.send([0x80 | c1, 48, 0], now + 650); toast('Deberían sonar Drum 1 y una nota de Synth 1 de Circuit Tracks.', 3000); }
  },
  duoClock: () => {
    if (DuoT.playing === 'clock') { duoStop(); rerender(); return; }
    const o = duoOuts(); if (!o.rhythm || !o.tracks || o.same) { toast(DUO_MISSING(o), 5000); return; }
    duoStop(); if (S.sgPlaying) sgStopNow();
    const st = duoS(); DuoT.player = DuoT.player || new DuoPlayer();
    DuoT.player.play({ outs: { rhythm: o.rhythm, tracks: o.tracks }, mode: 'clock', tempo: st.tempo, swing: st.swing, from: 0, to: duoTotal(), onEnd: () => { DuoT.playing = null; cancelAnimationFrame(DuoT.raf); if (S.view === 'songs') rerender(); } });
    DuoT.playing = 'clock'; rerender(); duoTick();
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
    try { const s = duoDecode(v); duoStop(); DuoT.sel = null; duoSet(s); rerender(); toast('Canción cargada.'); } catch { toast('El código no es de una canción para las dos Circuits.'); }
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
  const el = e.target;
  if (el.dataset.act === 'duoPort') { lib.settings[el.dataset.k === 'rhythm' ? 'duoRhythmOut' : 'duoTracksOut'] = el.value; lib.store.putMany('settings', [{ id: el.dataset.k === 'rhythm' ? 'duoRhythmOut' : 'duoTracksOut', value: el.value }]); if (DuoT.playing) duoStop(); rerender(); return; }
  if (el.dataset.act === 'duoPick') { const b = duoBank(); if (b) duoSavePick(b, el.dataset.k, +el.dataset.i, +el.value).then(() => rerender()); return; }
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
  const restart = (k === 'tempo' || k === 'swing') && DuoT.playing === 'notes', stop = k === 'steps';
  if (stop) { duoStop(); DuoT.sel = null; }
  duoSet(n);
  if (restart) { const segs = DuoT.segs.length ? [{ ...DuoT.segs[duoSegAt(DuoT.segs, DuoT.player.cursor)?.i ?? 0], at: 0 }] : null; if (segs) duoStart(segs, { to: segs[0].once ? duoClipLen(segs[0].clip) : Infinity }); } else rerender();
});
// el apartado plegado sigue abierto al redibujar
document.addEventListener('toggle', (e) => { if (e.target.classList?.contains('duo-dev')) DuoT.devOpen = e.target.open; }, true);
// Teclado en Canciones con las dos Circuits (antes que el de las canciones de Circuit Tracks)
document.addEventListener('keydown', (e) => {
  if (S.view !== 'songs' || sgMode() !== 'duo' || e.target.matches?.('input,textarea,select') || document.querySelector('.modal')) return;
  const k = e.key.toLowerCase(), go = (f) => { e.preventDefault(); e.stopImmediatePropagation(); f(); };
  // - y + (o [ y ], que en un teclado español van con AltGr) acortan y alargan el trozo
  if (DuoT.sel && ['-', '[', '+', '=', ']'].includes(e.key) && !e.metaKey) { go(() => duoResize(['-', '['].includes(e.key) ? 0.5 : 2)); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Space') go(A.duoPlay);
  else if (e.key === 'ArrowRight' && DuoT.sel) go(() => duoMove(1)); else if (e.key === 'ArrowLeft' && DuoT.sel) go(() => duoMove(-1));
  else if (k === 'g') go(A.duoSaveLoop);
  else if (e.key === 'Escape' && DuoT.sel) go(A.duoClear);
  else if (/^[1-9]$/.test(e.key) && duoLoops()[+e.key - 1]) go(() => duoLaunch(+e.key - 1));
  else if (k === 'n') go(A.duoNew); else if (k === 'p') go(A.duoPats); else if (k === 'e') go(A.duoStruct);
}, true);

// para las pruebas de navegador
if (window.__ctpl) window.__ctpl.duo = { st: () => duoS(), cur: () => duoCur(), T: DuoT, loops: () => duoLoops(), outs: () => duoOuts(), project: async () => duoTracksProject(duoBank()) };
