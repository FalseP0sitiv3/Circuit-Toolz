// Circuit Tracks · Canción a dúo (v3.20), dentro de Canciones. Se empaqueta después de song_ui.js, en el mismo ámbito.
// El motor (core/duo.js) es el mismo archivo que en la herramienta de la Rhythm: las dos ven y generan la misma canción.
// Abiertas en el mismo navegador comparten el estado (localStorage): lo que cambias en una aparece en la otra.
// Aquí: los 16 carriles, la escucha en los dos equipos a la vez (también en bucle y cambiando mientras suena), el
// proyecto de la Tracks dentro del pack para Components (con los patches y samples del pack), el reloj común para
// arrancar los dos proyectos, la grabación guiada (si prefieres grabarla) y el .mid de las dos partes.
import { duoState, duoFamily, duoPlan, duoEvents, duoMidiOf, duoToMidi, duoLock, duoReroll, duoNext, duoEncode, duoDecode, duoShared, duoArrange, duoBassStyle, duoLeadStyle, DuoPlayer, DUO_LANES, DUO_L, DUO_SCALE_IDS, DUO_STYLE_IDS, DUO_STYLES, DUO_STRATEGY_IDS, DUO_BASS_STYLES, DUO_LEAD_STYLES, DUO_EXT_STYLES, DUO_STORE_KEY } from '../core/duo.js';
import { writeTracksProject, CTN } from '../core/ctproject.js';
import { inflateRaw } from '../core/zip.js';
import { SCALES, STYLES, DRUM_STYLES, NOTE_NAMES_ES } from '../core/patterns.js';

const DUO_LANE_TXT = { kick: ['Kick', ''], clap: ['Clap', ''], hat: ['Closed hat', ''], ohat: ['Open hat', ''], perc: ['Perc', ''], fx: ['FX / Atmos', ''],
  bass: ['Synth 1', 'bajo'], lead: ['Synth 2', 'lead / stabs'], ext: ['MIDI 1', 'sinte externo'], low: ['Drum 1', 'grave (tom, conga)'], rim: ['Drum 2', 'rim'], shaker: ['Drum 3', 'shaker'], bell: ['Drum 4', 'clave / cencerro'],
  rclock: ['Pista 6', 'reloj de escenas'], rfree: ['Pista 7', 'libre'], tclock: ['MIDI 2', 'reloj de escenas'] };
const DUO_HIDE = new Set([DUO_L.rclock, DUO_L.rfree, DUO_L.tclock]);
// sample de cada pista Drum, si el nombre lo dice (si no, la página de percusión de un kit hecho con la herramienta de la Rhythm)
const DUO_DRUM_HINT = [/tom|conga|bongo|low ?perc|timbal/i, /rim|stick|snap|ghost|snare/i, /shak|ride|tamb|maraca|cabasa|hat/i, /clave|cowbell|bell|block|clap|perc|click/i];

const DuoT = { player: null, mutes: new Set(), loop: false, loopSec: null, playing: null, raf: 0, cache: null, saveT: 0, tempoTouched: false };
function duoS() { if (!S.duo) S.duo = duoState(duoFromStore()?.st || lib.settings.duo || {}); return S.duo; }
function duoCur() {
  const st = duoS(), key = JSON.stringify(duoShared(st));
  if (!DuoT.cache || DuoT.cache.key !== key) DuoT.cache = { key, fam: duoFamily(st), plan: duoPlan(st) };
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
  if (e.key !== DUO_STORE_KEY || !e.newValue) return;
  let x; try { x = JSON.parse(e.newValue); } catch { return; }
  if (!x || !x.st || x.from === 'tracks' || !S.duo) { if (x && x.st && x.from !== 'tracks') S.duo = null; return; }
  if (JSON.stringify(duoShared(S.duo)) === JSON.stringify(duoShared(x.st))) return;
  if (['strategy', 'reshuffle', 'steps', 'tempo'].some((k) => S.duo[k] !== duoState(x.st)[k])) duoStop();
  duoSet({ ...S.duo, ...x.st }, { share: false });
  if (S.view === 'songs' && sgMode() === 'duo') { rerender(); toast('Canción a dúo actualizada desde la herramienta de la Rhythm.', 2500); }
});
const sgMode = () => (lib.settings.songMode === 'duo' ? 'duo' : 'solo');

// ---------- equipos ----------
function duoOuts() {
  const acc = S.dev.access, outs = acc ? [...acc.outputs.values()] : [];
  const rhythm = outs.find((o) => o.id === lib.settings.duoRhythmOut) || outs.find((o) => /circuit\s*rhythm/i.test(o.name)) || null;
  return { tracks: S.dev.session?.out || null, rhythm, list: outs };
}
// canales de esta Tracks (Setup View) y los de la Rhythm por defecto (1–8)
function duoMidiState() { const D = S.dev; return { ...duoS(), tch: [D.channels[0] + 1, D.channels[1] + 1, (D.chMidi?.[0] ?? 2) + 1, (D.chMidi?.[1] ?? 3) + 1, (D.chDrum ?? 9) + 1] }; }
function duoMsgs(fam, plan, a, b) { const st = duoMidiState(); return duoEvents(fam, plan, { from: a, to: b, mutes: DuoT.mutes }).map((e) => ({ ...e, ...duoMidiOf(e, st) })); }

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

// ---------- escucha ----------
async function duoPlay({ fromSection = null, clock = false } = {}) {
  const o = duoOuts();
  if (!o.rhythm && !o.tracks) { toast('Conecta las Circuits por USB en Equipo.'); return; }
  duoStop(); if (S.sgPlaying) sgStopNow();
  const { plan } = duoCur(), st = duoS();
  const sec = fromSection != null ? plan.sections.find((x) => x.index === fromSection) : null;
  const loop = !clock && DuoT.loop && (sec || plan.sections.find((x) => x.index === DuoT.loopSec));
  const from = clock ? 0 : (loop ? loop.start : sec ? sec.start : 0) * 16, to = clock ? plan.bars * 16 : loop ? (loop.start + loop.bars) * 16 : plan.bars * 16;
  if (loop) DuoT.loopSec = loop.index;
  if (!clock) await duoLoadPatches();
  DuoT.player = DuoT.player || new DuoPlayer();
  const ms = duoMidiState();
  DuoT.player.play({ outs: { rhythm: o.rhythm, tracks: o.tracks }, mode: clock ? 'clock' : 'notes', tempo: st.tempo, swing: st.swing, from, to, loop: !!loop,
    channels: { rhythm: ms.rch.map((c) => c - 1), tracks: [...new Set(ms.tch.map((c) => c - 1))] }, events: (a, b) => { const c = duoCur(); return duoMsgs(c.fam, c.plan, a, b); },
    onEnd: () => { DuoT.playing = null; cancelAnimationFrame(DuoT.raf); if (S.view === 'songs') rerender(); } });
  DuoT.playing = clock ? 'clock' : 'notes';
  if (!o.rhythm || !o.tracks) toast(o.tracks ? 'No aparece la Circuit Rhythm: suena solo la Tracks.' : 'No aparece la Circuit Tracks: suena solo la Rhythm.', 3500);
  rerender(); duoTick();
}
function duoStop() { if (DuoT.player) DuoT.player.stop(); DuoT.playing = null; cancelAnimationFrame(DuoT.raf); }
function duoTick() {
  if (!DuoT.playing || !DuoT.player) return;
  const p = DuoT.player.pos(), { plan } = duoCur(), total = plan.bars * 16, ln = $('#duoLine'), lbl = $('#duoPos');
  if (p != null) {
    if (ln) { ln.hidden = false; ln.style.left = `calc(150px + (100% - 150px) * ${Math.max(0, p) / total})`; }
    if (lbl) lbl.textContent = `compás ${Math.max(1, Math.floor(p / 16) + 1)} de ${plan.bars}${DuoT.playing === 'clock' ? ' · reloj a los dos equipos' : ''}`;
  }
  DuoT.raf = requestAnimationFrame(duoTick);
}

// ---------- vista ----------
function sgModeBar() {
  const duo = sgMode() === 'duo';
  return html`<div class="duo-mode" role="radiogroup" aria-label="Canción para"><span class="lbl">Canción para</span><span class="segb"><button class="${duo ? '' : 'on'}" role="radio" aria-checked="${!duo}" data-act="sgMode" data-v="solo">La Tracks</button><button class="${duo ? 'on' : ''}" role="radio" aria-checked="${duo}" data-act="sgMode" data-v="duo">Tracks + Rhythm (dúo)</button></span></div>`;
}
const DUO_RL = { light: 'intro', groove: 'groove A … A’ · fill', groove2: 'groove A', alt: 'groove B', fillbuild: 'A’ · fill', build: 'build', break: 'break', off: 'silencio' };
function viewDuo() {
  const st = duoS(), { fam, plan } = duoCur(), L = SG_SEC(), o = duoOuts(), b = duoBank(), pk = b ? duoPick(b) : null, live = !!(o.rhythm || o.tracks);
  const W = 100 / plan.bars, shape = sgShapePath(plan.sections, 1000, 34), stName = SG_STRAT[st.strategy].name;
  const sel = (k, opts, v) => html`<select class="field" data-act="duoSet" data-k="${k}">${opts.map(([val, l]) => html`<option value="${val}" ${String(v) === String(val) ? 'selected' : ''}>${l}</option>`)}</select>`;
  const synthLabel = (k) => STYLES[k]?.label || k;
  const sub = (l) => {
    const id = DUO_LANES[l].id;
    if (id === 'bass') return synthLabel(duoBassStyle(st)) + (pk && pk.patches[0] >= 0 ? ' · ' + pk.pat(pk.patches[0]).name : '');
    if (id === 'lead') return synthLabel(duoLeadStyle(st)) + (pk && pk.patches[1] >= 0 ? ' · ' + pk.pat(pk.patches[1]).name : '');
    if (id === 'ext') return st.ext ? synthLabel(st.ext) : 'apagada';
    if (DUO_LANES[l].dev === 'tracks' && DUO_LANES[l].kind === 'hit') return !st.perc ? 'apagada' : DUO_LANE_TXT[id][1] + (pk && pk.samples[pk.drums[DUO_LANES[l].drum]] ? ' · ' + pk.samples[pk.drums[DUO_LANES[l].drum]].name : '');
    return '';
  };
  const lane = (l) => {
    const ln = DUO_LANES[l], [nm] = DUO_LANE_TXT[ln.id], locked = !!st.frozen[l], muted = DuoT.mutes.has(l), off = (ln.id === 'ext' && !st.ext) || (ln.dev === 'tracks' && ln.kind === 'hit' && !st.perc);
    const cls = ln.dev === 'rhythm' ? 'rh' : ln.kind === 'hit' ? 'drum' : 'synth';
    return html`<div class="sg-lane duo-l ${muted ? 'muted' : ''} ${off ? 'off' : ''}"><span class="sg-lh duo-lh"><button class="sg-lock ${locked ? 'on' : ''}" data-act="duoLock" data-i="${l}" title="Conservar los patrones de este carril" aria-pressed="${locked}">${raw(locked ? IC.lockOn : IC.lockOff)}</button><button class="duo-name" data-act="duoMute" data-i="${l}" title="Silenciar en la escucha" aria-pressed="${muted}">${nm}</button><button class="duo-dice" data-act="duoReroll" data-i="${l}" title="Otro patrón (solo este carril)" ${locked || off ? 'disabled' : ''}>↻</button><small>${sub(l)}</small></span>
      <div class="sg-cells">${plan.sections.map((x) => { const k = x.lanes[l].key; return html`<i class="sg-c k-${k} ${cls}" style="width:${x.bars * W}%" title="${L[x.id] || x.id} · ${DUO_RL[k] || k}"></i>`; })}</div></div>`;
  };
  const grp = (label, port) => html`<div class="sg-lane duo-grp"><span>${label}</span><span class="mono">${port ? '● ' + port.name : 'no conectada'}</span></div>`;
  const kitSamples = pk ? pk.samples.map((s, i) => [i, s]).filter(([, s]) => s) : [];
  const projects = b ? lib.kitById(b.kit?.projects)?.projects || [] : [];
  const slot = DuoT.slot ?? 0, playing = DuoT.playing === 'notes', clocking = DuoT.playing === 'clock';
  const patchSel = (k) => { const opts = b ? b.slots.map((id, i) => [i, id]).filter(([, id]) => id) : []; return html`<label class="lab">${k ? 'Synth 2' : 'Synth 1'}<select class="field" data-act="duoPick" data-k="patches" data-i="${k}"><option value="-1">El de la plantilla (patch inicial)</option>${opts.map(([i, id]) => { const p = lib.byId(id); return html`<option value="${i}" ${pk.patches[k] === i ? 'selected' : ''}>${i + 1} · ${p.name}${effCat(p) ? ' · ' + (CAT_LABEL[effCat(p)] || effCat(p)) : ''}</option>`; })}</select></label>`; };
  const drumSel = (d) => html`<label class="lab">Drum ${d + 1}<select class="field" data-act="duoPick" data-k="drums" data-i="${d}">${kitSamples.length ? '' : html`<option value="${pk.drums[d]}" selected>Sample ${pk.drums[d] + 1}</option>`}${kitSamples.map(([i, s]) => html`<option value="${i}" ${pk.drums[d] === i ? 'selected' : ''}>${i + 1} · ${s.name}</option>`)}</select></label>`;
  return html`<div class="pad">${sgModeBar()}<div class="ptitle"><h2>Canción a dúo</h2><p>Una canción para las dos Circuits a la vez: la Rhythm toca la batería y la Tracks el bajo, el lead y percusión extra que rellena sus huecos. Las dos tienen las mismas escenas y compases. Si abres la herramienta de la Rhythm en este navegador, verá esta misma canción.</p></div>
  <div class="sg-grid">
    <div class="box sg-ctl">
      <h3>Estrategia</h3>
      <div class="sg-strats" role="radiogroup" aria-label="Estrategia">${DUO_STRATEGY_IDS.map((id, i) => { const secs = duoArrange(id, 1, 0), sh = sgShapePath(secs, 120, 22), on = st.strategy === id; return html`<button class="sg-strat ${on ? 'on' : ''}" role="radio" aria-checked="${on}" data-act="duoStrat" data-v="${id}"><span class="sg-sn"><kbd>${i + 1}</kbd>${SG_STRAT[id].name}</span><svg class="sg-shape" viewBox="0 0 120 22" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="${sh.area}"/><path class="l" d="${sh.line}"/></svg><span class="sg-sm">${secs.reduce((a, x) => a + x.bars, 0)} c · ${sgMinutes(secs, st.tempo).toFixed(1)} min</span></button>`; })}</div>
      <p class="note sg-desc">${SG_STRAT[st.strategy].desc}</p>
      <h3 class="sg-h">Material</h3>
      <div class="grid2">
        <label class="lab">Batería${sel('style', DUO_STYLE_IDS.map((k) => [k, DRUM_STYLES[k]?.label || k]), st.style)}</label>
        <label class="lab">Tempo<input class="field" type="number" min="40" max="240" value="${st.tempo}" data-act="duoSet" data-k="tempo"></label>
        <label class="lab">Tónica${sel('root', NOTE_NAMES_ES.map((x, i) => [i, x]), st.root)}</label>
        <label class="lab">Escala${sel('scale', DUO_SCALE_IDS.map((k) => [k, SCALES[k]?.label || k]), st.scale)}</label>
        <label class="lab">Patrones de${sel('steps', [[16, '1 compás'], [32, '2 compases']], st.steps)}</label>
        <label class="lab">Densidad <b>${Math.round(st.density * 100)} %</b><input type="range" min="0" max="1" step="0.05" value="${st.density}" data-act="duoSet" data-k="density"></label>
        <label class="lab">Swing <b>${st.swing}</b><input type="range" min="50" max="75" step="1" value="${st.swing}" data-act="duoSet" data-k="swing"></label>
        <label class="lab">Variación viva${sel('prob', [[1, 'En golpes suaves'], [0, 'Sin probabilidad']], st.prob ? 1 : 0)}</label>
      </div>
      <h3 class="sg-h">Qué toca la Tracks</h3>
      <div class="duo-who">
        <label class="lab">Synth 1 (bajo)${sel('bass', [['auto', 'Según el estilo · ' + synthLabel(duoBassStyle({ ...st, bass: 'auto' }))], ...DUO_BASS_STYLES.map((k) => [k, synthLabel(k)])], st.bass)}</label>
        <label class="lab">Synth 2${sel('lead', [['auto', 'Según el estilo · ' + synthLabel(duoLeadStyle({ ...st, lead: 'auto' }))], ...DUO_LEAD_STYLES.map((k) => [k, synthLabel(k)])], st.lead)}</label>
        <label class="lab">MIDI 1 (sinte externo)${sel('ext', [['', 'Apagada'], ...DUO_EXT_STYLES.map((k) => [k, synthLabel(k)])], st.ext)}</label>
        <label class="lab">Drum 1–4${sel('perc', [[1, 'Percusión extra'], [0, 'En silencio']], st.perc ? 1 : 0)}</label>
      </div>
      <p class="note">La percusión extra rellena los huecos de la batería de la Rhythm y entra cuando sube la energía: shaker, grave, rim y por último clave o cencerro. MIDI 1 manda notas por su canal (3 por defecto): conéctale un sinte, como un Model D.</p>
      ${b ? html`<h3 class="sg-h">Sonidos del pack «${b.name}»</h3><div class="sg-patches">${patchSel(0)}${patchSel(1)}</div><div class="grid2" style="margin-top:8px">${[0, 1, 2, 3].map(drumSel)}</div>
        <p class="note">Suenan al escuchar (solo RAM) y van en el proyecto: el patch por su número en el pack y una copia dentro del proyecto. ${kitSamples.length ? '' : 'Este pack no tiene samples: elige un kit en Packs (por ejemplo, uno hecho con la herramienta de la Rhythm).'}</p>` : ''}
    </div>
    <div>
      <div class="box sg-arr">
        <div class="sg-bar">
          <button class="btn ${playing ? 'on' : ''}" data-act="duoPlay" ${live ? '' : 'disabled'} title="Espacio">${raw(playing ? IC.stop : IC.play)}${playing ? 'Parar' : 'Escuchar en las dos'}</button>
          <button class="btn ${DuoT.loop ? 'on' : ''}" data-act="duoLoop" aria-pressed="${DuoT.loop}" title="L">⟳ En bucle</button>
          <span class="sg-sep"></span>
          <button class="btn accent" data-act="duoNew" title="N">Otra canción</button><button class="btn" data-act="duoPats" title="P">Otros patrones</button><button class="btn" data-act="duoStruct" title="E">Otra estructura</button>
          <span class="sp"></span><span class="note mono">semilla ${st.seed}</span>
        </div>
        ${S.dev.access ? '' : html`<p class="note">Conecta las dos Circuits por USB y pulsa Conectar en <a href="#" data-act="view" data-v="device">Equipo</a> para escucharla en ellas.</p>`}
        <h3>Arreglo · ${stName}<small>${plan.bars} compases · ${plan.scenes.length} escenas · ${nfx(sgMinutes(plan.sections, st.tempo))} min a ${st.tempo} BPM · ${NOTE_NAMES_ES[st.root]} ${SCALES[st.scale]?.ct || st.scale}</small></h3>
        ${plan.changed.length || plan.cut.length ? html`<p class="note warnc" style="margin:-4px 0 8px">Ajustado para que las dos Circuits lo toquen igual que aquí (16 escenas como mucho): ${[...plan.changed.map((c) => `${L[c.id] || c.id} ${c.from}→${c.to} c.`), ...plan.cut.map((c) => `${L[c] || c} fuera`)].join(' · ')}.</p>` : ''}
        <div class="sg-tl duo-tl" id="duoTl">
          <div class="sg-lane sg-head"><span class="sg-lh"></span><div class="sg-cells">${plan.sections.map((x) => html`<button class="sg-sec ${DuoT.loop && DuoT.loopSec === x.index ? 'loopon' : ''}" style="width:${x.bars * W}%" data-act="duoSec" data-i="${x.index}" title="${DuoT.loop ? 'Escuchar esta sección en bucle' : 'Escuchar desde aquí'}"><b>${L[x.id] || x.id}</b><small>${sceneRange(plan, x)} · ${x.bars}</small></button>`)}</div></div>
          <div class="sg-lane sg-energy"><span class="sg-lh"><small>Energía</small></span><svg class="sg-curve" viewBox="0 0 1000 34" preserveAspectRatio="none" aria-hidden="true">${plan.sections.slice(1).map((x) => html`<line x1="${(x.start * 1000) / plan.bars}" x2="${(x.start * 1000) / plan.bars}" y1="0" y2="34"/>`)}<path class="a" d="${shape.area}"/><path class="l" d="${shape.line}"/></svg></div>
          ${grp('Circuit Tracks', o.tracks)}${DUO_LANES.map((x, l) => (x.dev === 'tracks' && !DUO_HIDE.has(l) ? lane(l) : ''))}
          ${grp('Circuit Rhythm', o.rhythm)}${DUO_LANES.map((x, l) => (x.dev === 'rhythm' && !DUO_HIDE.has(l) ? lane(l) : ''))}
          <div class="sg-line" id="duoLine" hidden></div>
        </div>
        <div class="sg-foot"><span class="note" id="duoPos"></span></div>
        <p class="note sg-keys"><kbd>Espacio</kbd> escuchar / parar · <kbd>L</kbd> en bucle · <kbd>N</kbd> otra canción · <kbd>P</kbd> otros patrones · <kbd>E</kbd> otra estructura · <kbd>1</kbd>–<kbd>5</kbd> estrategia · clic en el nombre de un carril: silenciarlo en la escucha; ↻ otro patrón solo para él</p>
        <p class="note">MIDI 2 de la Tracks y la pista 6 de la Rhythm no suenan: encadenan patrones vacíos que marcan cuánto dura cada escena, para que los dos equipos cambien de escena a la vez.</p>
      </div>
      <div class="duo-two">
        <div class="box sg-rec"><h3>Llevarla a los equipos</h3>
          <h4 class="mlabel">1 · En la Tracks</h4>
          ${b ? html`<p class="note">Proyecto con el bajo, el lead, MIDI 1 y la percusión extra, sus ${plan.scenes.length} escenas y su cadena, dentro del pack «${b.name}». Viaja en el .circuittrackspack (Packs → ⤓ Para Components).</p>
            <div class="row2" style="gap:6px;flex-wrap:wrap"><label class="lab" style="display:flex;gap:6px;align-items:center">Proyecto<select class="field" data-act="duoSlot">${[...Array(64).keys()].map((i) => html`<option value="${i}" ${slot === i ? 'selected' : ''}>${i + 1}${projects[i] ? ' ●' : ''}</option>`)}</select></label><button class="btn primary" data-act="duoToPack">Guardar en «${b.name}»</button></div>
            ${projects[slot] ? html`<p class="note warnc">El proyecto ${slot + 1} ya tiene «${projects[slot].name || 'sin nombre'}»: se sustituye.</p>` : ''}` : html`<p class="note">Crea un pack en Packs: el proyecto usa sus patches y sus samples.</p>`}
          <p class="note">¿Prefieres grabarla? <button class="btn small" data-act="duoRec" ${o.tracks && !S.recording ? '' : 'disabled'}>● Grabación guiada en la Tracks</button></p>
          <h4 class="mlabel" style="margin-top:12px">2 · En la Rhythm</h4>
          <p class="note">Abre la herramienta de la Rhythm en este navegador y ve a 06 Canciones → Rhythm + Tracks: tendrá esta misma canción y la guardará como proyecto en su pack, con tu kit. Usa el mismo número de proyecto en las dos.</p>
          <div class="row2" style="gap:6px"><button class="btn small" data-act="duoCopy">Copiar código</button><button class="btn small" data-act="duoPaste">Pegar código…</button><span class="note">para llevarla a otro navegador u ordenador</span></div>
          <h4 class="mlabel" style="margin-top:12px">3 · Que suenen juntas</h4>
          <ol class="steps note"><li>Carga el proyecto ${slot + 1} en las dos Circuits.</li><li>Comprueba que las dos tienen activado Clock Rx (Setup View; viene así de fábrica).</li><li>Pulsa «Arrancar los dos proyectos»: la herramienta les manda Start y el reloj a la vez y cada una toca su parte, escena a escena.</li></ol>
          <button class="btn ${clocking ? 'on' : ''}" data-act="duoClock" ${o.rhythm && o.tracks ? '' : 'disabled'}>${clocking ? '■ Parar los dos' : '▶ Arrancar los dos proyectos'}</button>
          <p class="note">Desde Ableton también: activa Sync en las salidas MIDI de las dos Circuits y Ableton hace de reloj.</p>
          <h4 class="mlabel" style="margin-top:12px">Para Ableton u otro DAW</h4>
          <div class="row2" style="gap:6px;flex-wrap:wrap">${sel('midMode', [['dev', '.mid: canales de cada Circuit'], ['drumrack', '.mid: golpes en Drum Rack (canal 10)']], DuoT.midMode || 'dev')}<button class="btn" data-act="duoMidi">Exportar .mid</button><button class="btn" data-act="duoSheet">Descargar hoja de ruta</button></div>
        </div>
        <div class="box"><h3>Hoja de ruta</h3><p class="note">Las mismas escenas en las dos Circuits. Cadena de cada pista de la Tracks (8 = silencio; ⏱ = patrones vacíos que marcan la duración).</p>
          <div class="sg-rmw"><table class="t sg-rm"><tr><th>Esc.</th><th>Sección</th><th>Comp.</th><th>S1</th><th>S2</th><th>M1</th><th>M2</th><th>D1</th><th>D2</th><th>D3</th><th>D4</th></tr>
          ${plan.scenes.map((sc) => html`<tr class="${sc.same ? 'dup' : ''}"><td class="mono">${sc.n}</td><td>${L[sc.id] || sc.id}${sc.of > 1 ? html` <span class="dimc">${sc.copy + 1}/${sc.of}</span>` : ''}${sc.end ? html` <span class="dimc">· remate</span>` : ''}</td><td class="mono">${sc.bars}</td>${sc.same ? html`<td class="mono dimc" colspan="8">= ${sc.same} (Duplicate)</td>` : sc.lanes.slice(8).map((x) => html`<td class="mono ${x.key === 'off' ? 'dimc' : ''}">${duoChain(x)}</td>`)}</tr>`)}</table></div></div>
      </div>
    </div>
  </div></div>`;
}
const duoChain = (x) => (x.key === 'timer' ? `1–${x.to + 1}⏱` : x.key === 'off' ? '8' : x.from === x.to ? String(x.from + 1) : `${x.from + 1}–${x.to + 1}`);

// ---------- proyecto de la Tracks ----------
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
// La parte de la Tracks en el formato de sus canciones (para la grabación guiada)
function duoTracksFam() {
  const { fam, plan } = duoCur();
  const tracks = Array.from({ length: 8 }, (_, t) => fam.lanes[8 + t].map((ev) => ({ notes: ev.map((e) => ({ t: e.t, n: e.n ?? 60, d: e.d ?? 0.5, v: e.v })) })));
  const tl = { sections: plan.sections.map((x) => ({ ...x, tracks: x.lanes.slice(8) })), scenes: plan.scenes.map((sc) => ({ ...sc, tracks: sc.lanes.slice(8) })) };
  return { fam: { steps: fam.steps, tracks }, tl };
}

// ---------- acciones ----------
function duoChange(f, { stop = false } = {}) { if (stop) duoStop(); duoSet(f(duoS())); rerender(); }
Object.assign(A, {
  sgMode: async (el) => { const m = el.dataset.v === 'duo' ? 'duo' : 'solo'; if (m === sgMode()) return; sgStopNow(); duoStop(); lib.settings.songMode = m; await lib.store.putMany('settings', [{ id: 'songMode', value: m }]); rerender(); },
  duoStrat: (el) => duoChange((s) => ({ ...s, strategy: el.dataset.v, reshuffle: 0 }), { stop: true }),
  duoNew: () => duoChange((s) => duoNext(s), { stop: !DuoT.loop }),
  duoPats: () => duoChange((s) => duoNext(s, { keepStructure: true })),
  duoStruct: () => duoChange((s) => ({ ...s, reshuffle: s.reshuffle + 1 }), { stop: true }),
  duoLock: (el) => { duoSet(duoLock(duoS(), duoCur().fam, +el.dataset.i)); rerender(); },
  duoReroll: (el) => { duoSet(duoReroll(duoS(), +el.dataset.i)); rerender(); },
  duoMute: (el) => { const l = +el.dataset.i; if (DuoT.mutes.has(l)) DuoT.mutes.delete(l); else DuoT.mutes.add(l); rerender(); },
  duoLoop: () => { DuoT.loop = !DuoT.loop; if (DuoT.playing === 'notes') { const p = DuoT.player.pos(), sec = duoCur().plan.sections.find((x) => p >= x.start * 16 && p < (x.start + x.bars) * 16); duoPlay({ fromSection: sec ? sec.index : null }); } else rerender(); },
  duoPlay: () => { if (DuoT.playing === 'notes') { duoStop(); rerender(); } else duoPlay({ fromSection: DuoT.loop ? DuoT.loopSec : null }); },
  duoSec: (el) => duoPlay({ fromSection: +el.dataset.i }),
  duoClock: () => { if (DuoT.playing === 'clock') { duoStop(); rerender(); } else duoPlay({ clock: true }); },
  duoMidi: () => {
    const st = duoS(), { fam, plan } = duoCur(), L = SG_SEC();
    const names = DUO_LANES.map((ln) => `${ln.dev === 'rhythm' ? 'Rhythm' : 'Tracks'} · ${DUO_LANE_TXT[ln.id][0]}${DUO_LANE_TXT[ln.id][1] ? ' (' + DUO_LANE_TXT[ln.id][1] + ')' : ''}`);
    download(`${safeFile('Duo ' + SG_STRAT[st.strategy].name + ' ' + st.style + ' ' + st.seed)}.mid`, duoToMidi(fam, plan, duoMidiState(), { names, sectionNames: L, title: `Duo ${st.strategy} ${st.seed}`, drumRack: (DuoT.midMode || 'dev') === 'drumrack' }), 'audio/midi');
  },
  duoSheet: () => {
    const st = duoS(), { plan } = duoCur(), L = SG_SEC();
    const rows = plan.scenes.map((sc) => [String(sc.n).padStart(3), ((L[sc.id] || sc.id) + (sc.of > 1 ? ` ${sc.copy + 1}/${sc.of}` : '') + (sc.end ? ' · remate' : '')).padEnd(18), String(sc.bars).padStart(4), ...(sc.same ? [`= escena ${sc.same} (Duplicate)`] : sc.lanes.slice(8).map((x) => duoChain(x).padEnd(6)))].join('  '));
    const txt = [`Canción a dúo · ${SG_STRAT[st.strategy].name} · ${DRUM_STYLES[st.style]?.label || st.style} · ${NOTE_NAMES_ES[st.root]} ${SCALES[st.scale]?.ct || st.scale} · ${st.tempo} BPM · ${plan.bars} compases · semilla ${st.seed}`, '',
      'Las dos Circuits tienen las mismas escenas, con la misma duración: cada una toca su parte.', '',
      'Escenas de la Tracks (cadena de patrones de cada pista; 8 = silencio; ⏱ = patrones vacíos que marcan la duración):',
      ['Esc.', 'Sección'.padEnd(18), 'Comp.', 'S1    ', 'S2    ', 'M1    ', 'M2    ', 'D1    ', 'D2    ', 'D3    ', 'D4'].join('  '), ...rows, '',
      'Para que suenen juntas:', '- Carga el proyecto en las dos Circuits.', '- Clock Rx activado en las dos (Setup View).', '- Arranca las dos con el mismo reloj: la herramienta («Arrancar los dos proyectos») o Ableton (Sync en las dos salidas MIDI).'].join('\n');
    download(`Hoja de ruta - ${safeFile('Duo ' + st.style + ' ' + st.seed)}.txt`, txt, 'text/plain');
  },
  duoCopy: async () => { const code = duoEncode(duoS()); try { await navigator.clipboard.writeText(code); toast('Código copiado: pégalo en «Pegar código…» de la otra herramienta.'); } catch { await modal('Código de la canción', html`<textarea class="field duo-code" readonly>${code}</textarea>`); } },
  duoPaste: async () => {
    const v = await modal('Pegar el código de una canción a dúo', html`<textarea class="field duo-code" id="duoCode" placeholder="DUO1.…"></textarea>`, [{ label: 'Cancelar', value: null }, { label: 'Usar esta canción', primary: true, value: (m) => $('#duoCode', m).value }]);
    if (!v) return;
    try { const s = duoDecode(v); duoStop(); duoSet(s); rerender(); toast('Canción a dúo cargada.'); } catch { toast('El código no es de una canción a dúo.'); }
  },
  duoToPack: async () => {
    const b = duoBank(); if (!b) return;
    const slot = DuoT.slot ?? 0;
    try {
      const st = duoS(), bytes = await duoTracksProject(b);
      await lib.ctpPutProject(b, slot, { name: `Duo ${st.strategy} ${st.seed}`, bytes });
      toast(`Parte de la Tracks guardada como proyecto ${slot + 1} de «${b.name}». Exporta el pack (Packs → ⤓ Para Components) y envíalo a la Tracks.`, 7000);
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
  if (el.dataset.act === 'duoSlot') { DuoT.slot = +el.value; rerender(); return; }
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
  else if (k === 'bass' || k === 'lead' || k === 'ext') { n[k] = v; n.frozen = { ...s.frozen }; delete n.frozen[DUO_L[k]]; }
  else return;
  const restart = (k === 'tempo' || k === 'style') && DuoT.playing === 'notes', stop = k === 'steps';
  if (stop) duoStop();
  duoSet(n);
  if (restart) duoPlay({ fromSection: DuoT.loop ? DuoT.loopSec : null }); else rerender();
});
// Teclado en Canciones con el dúo (antes que el de las canciones de la Tracks)
document.addEventListener('keydown', (e) => {
  if (S.view !== 'songs' || sgMode() !== 'duo' || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input,textarea,select') || document.querySelector('.modal')) return;
  const k = e.key.toLowerCase(), go = (f) => { e.preventDefault(); e.stopImmediatePropagation(); f(); };
  if (e.code === 'Space') go(A.duoPlay);
  else if (k === 'l') go(A.duoLoop);
  else if (k === 'n') go(A.duoNew); else if (k === 'p') go(A.duoPats); else if (k === 'e') go(A.duoStruct);
  else if (/^[1-5]$/.test(k) && DUO_STRATEGY_IDS[+k - 1]) go(() => A.duoStrat({ dataset: { v: DUO_STRATEGY_IDS[+k - 1] } }));
}, true);

// para las pruebas de navegador
if (window.__ctpl) window.__ctpl.duo = { st: () => duoS(), cur: () => duoCur(), T: DuoT, project: async () => duoTracksProject(duoBank()) };
