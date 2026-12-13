// ui/app_duo.js — Circuit Rhythm + Circuit Tracks (v2.15; rehecha en la v2.17), dentro de 06 Canciones.
// El motor (core/duo.js) es el mismo archivo que en la herramienta de Circuit Tracks: las dos ven la misma canción y los
// mismos loops guardados (localStorage común: lo que cambias en una aparece en la otra).
// v2.17: la canción se ve troceada por patrones; un clic en cualquier trozo (o en la regla, o en una sección) lo pone en
// bucle en las dos Circuits, y lo siguiente que elijas entra al acabar la vuelta (o en el compás). ★ guarda el trozo como
// loop y los loops guardados se lanzan en directo (teclas 1–9). Cada Circuit sale por su puerto (duoPickPort), con
// prueba y elección a mano. Lo de guardar en las Circuits (proyecto, reloj común, .mid) va plegado.
// v2.18: los trozos y los loops son los de makeDeck (app_song.js), igual que en la canción de Circuit Rhythm; el sample de
// cada pista de Circuit Rhythm se elige en el propio carril y los de Circuit Tracks muestran los de su herramienta.
import { duoState, duoFamily, duoPlan, duoEvents, duoMidiOf, duoToMidi, duoLock, duoReroll, duoNext, duoEncode, duoDecode, duoShared, duoDeviceScenes, duoArrange, duoBassStyle, duoLeadStyle, duoBlocks, duoSegAt, duoClipLen, duoSnapshot, duoPickPort, DuoPlayer, DUO_LANES, DUO_L, DUO_SCALE_IDS, DUO_STYLE_IDS, DUO_STYLES, DUO_STRATEGY_IDS, DUO_BASS_STYLES, DUO_LEAD_STYLES, DUO_EXT_STYLES, DUO_STORE_KEY, DUO_LOOPS_KEY } from '../core/duo.js';
import { writeProject } from '../core/song.js';
import { isTracksPack } from '../core/pack.js';

const DUO_NOTE = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
const DUO_NOTE_EN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const duoNoteName = (k) => (LANG === 'es' ? DUO_NOTE : DUO_NOTE_EN)[k];
const DUO_SCALE_LABEL = () => ({ minor: t('Menor natural'), major: t('Mayor'), dorian: t('Dórico'), phrygian: t('Frigio'), mixolydian: t('Mixolidio'), melodic: t('Menor melódica'),
  harmonic: t('Menor armónica'), bebopDorian: t('Bebop dórico'), blues: 'Blues', pentaMinor: t('Pentatónica menor'), hungarian: t('Húngara menor'), ukrainian: t('Dórica ucraniana'),
  marva: 'Marva', todi: 'Todi', wholeTone: t('Tonos enteros'), chromatic: t('Cromática') });
const DUO_SYNTH_LABEL = () => ({ offbeat: t('Bajo en contratiempo'), rolling: t('Bajo rodante'), acid: 'Acid', sub: t('Sub largo'), arp: t('Arpegio'), stab: t('Stabs de acorde'),
  chords: t('Progresión de acordes'), pad: t('Pad sostenido'), lead: t('Motivo melódico'), perc: t('Golpes'), drone: 'Drone' });
// carriles: nombre, papel y color (categorías de la paleta de la herramienta)
const DUO_LANE_UI = () => ({
  kick: ['Kick', '', 'kick'], clap: ['Clap', '', 'clap'], hat: ['Closed hat', '', 'hat'], ohat: ['Open hat', '', 'ohat'], perc: ['Perc', '', 'perc'],
  rclock: [t('Pista 6'), t('reloj de escenas'), 'perc'], rfree: [t('Pista 7'), t('libre'), 'perc'], fx: ['FX / Atmos', '', 'atmos'],
  bass: ['Synth 1', t('bajo'), 'bass'], lead: ['Synth 2', t('lead / stabs'), 'synth'], ext: ['MIDI 1', t('sinte externo'), 'atmos'], tclock: ['MIDI 2', t('reloj de escenas'), 'perc'],
  low: ['Drum 1', t('grave (tom, conga)'), 'tom'], rim: ['Drum 2', t('rim'), 'clap'], shaker: ['Drum 3', t('shaker'), 'hat'], bell: ['Drum 4', t('clave / cencerro'), 'perc'],
});
const DUO_HIDDEN = new Set([DUO_L.rclock, DUO_L.rfree, DUO_L.tclock]);

// ---------- estado ----------
// lo propio de esta vista (lo que suena, el trozo y los loops están en DUO_DECK.T)
const DuoUI = { cache: null, devOpen: false };
function duoS() {
  if (!S.duo) S.duo = duoState(S._duoSaved || {});
  return S.duo;
}
function duoCur() {
  const st = duoS(), key = JSON.stringify(duoShared(st));
  if (!DuoUI.cache || DuoUI.cache.key !== key) { const fam = duoFamily(st), plan = duoPlan(st); DuoUI.cache = { key, fam, plan, blocks: duoBlocks(fam, plan) }; }
  return DuoUI.cache;
}
let duoSaveT = 0;
// guarda (en esta herramienta y en el almacén común) y avisa a la otra herramienta, si está abierta en este navegador
function duoSet(st, { share = true } = {}) {
  S.duo = duoState(st);
  clearTimeout(duoSaveT); duoSaveT = setTimeout(() => S.lib.kvSet('duo', S.duo), 300);
  if (share) try { localStorage.setItem(DUO_STORE_KEY, JSON.stringify({ at: Date.now(), from: 'rhythm', st: duoShared(S.duo) })); } catch { /* sin almacén común */ }
}
function duoFromStore() {
  try { const x = JSON.parse(localStorage.getItem(DUO_STORE_KEY) || 'null'); return x && x.st ? x : null; } catch { return null; }
}
async function duoLoad() {
  const saved = await S.lib.kvGet('duo'), mode = await S.lib.kvGet('songMode'), shared = duoFromStore();
  S._duoSaved = shared ? shared.st : saved || {};
  S.duo = null; S.songMode = mode === 'duo' ? 'duo' : 'solo';
  S._duoLoopsSaved = (await S.lib.kvGet('duoLoops')) || [];
  S._songLoops = (await S.lib.kvGet('songLoops')) || []; // v2.18: los loops de la canción de Circuit Rhythm
  DUO_DECK.T.loops = null; SOLO_DECK.T.loops = null;
}
window.addEventListener('storage', (e) => {
  if (e.key === DUO_LOOPS_KEY) { DUO_DECK.T.loops = null; if (S.view === 'songs' && S.songMode === 'duo') renderView(); return; }
  if (e.key === SND_KEY('tracks')) { if (S.view === 'songs' && S.songMode === 'duo') renderView(); return; }
  if (e.key !== DUO_STORE_KEY || !e.newValue) return;
  let x; try { x = JSON.parse(e.newValue); } catch { return; }
  if (!x || !x.st || x.from === 'rhythm') return;
  const before = JSON.stringify(duoShared(duoS()));
  if (before === JSON.stringify(duoShared(x.st))) return;
  const structural = ['strategy', 'reshuffle', 'steps', 'tempo'].some((k) => duoS()[k] !== duoState(x.st)[k]);
  if (structural) { duoStop(); DUO_DECK.T.sel = null; }
  duoSet({ ...duoS(), ...x.st }, { share: false });
  if (S.view === 'songs' && S.songMode === 'duo') { renderView(); toast(t('Canción actualizada desde la herramienta de Circuit Tracks.'), 'ok', 2500); }
});

// ---------- salidas: cada Circuit por su puerto ----------
function duoOuts() {
  const access = S.midiOn ? S.midi.access : null;
  const outs = access ? [...access.outputs.values()].filter((o) => o.state !== 'disconnected') : [];
  const byId = (id) => (id ? outs.find((o) => o.id === id) || null : null);
  const mine = S.midi?.out && !/circuit\s*tracks/i.test(S.midi.out.name || '') ? S.midi.out : null;
  const rhythm = byId(S.set.duoRhythmOut) || duoPickPort(outs, 'rhythm') || mine;
  const tracks = byId(S.set.duoTracksOut) || duoPickPort(outs, 'tracks');
  return { rhythm, tracks, list: outs, access: !!access, same: !!(rhythm && tracks && rhythm.id === tracks.id) };
}
function duoChannels() { const st = duoS(); return { rhythm: S.set.channels.map((c) => c - 1), tracks: [...new Set([...st.tch.map((c) => c - 1)])] }; }
const duoMissing = (o) => (o.same ? t('Las dos Circuits salen por el mismo puerto: elige el de cada una en «Salidas».') : !o.rhythm && !o.tracks ? t('No aparece ni Circuit Rhythm ni Circuit Tracks: conéctalas por USB y pulsa «Conectar las Circuits».')
  : !o.rhythm ? t('No aparece Circuit Rhythm: suena solo Circuit Tracks. Elige su puerto en «Salidas».') : t('No aparece Circuit Tracks: suena solo Circuit Rhythm. Elige su puerto en «Salidas».'));

// ---------- escucha: lo que suena en bucle y lo que entra después ----------

// ---------- escucha: trozos en bucle y loops (makeDeck) ----------
const duoTotal = () => duoCur().plan.bars * 16;
function duoStop() { DUO_DECK.stop(); }
// Al empezar: el kit del pack en cada pista de Circuit Rhythm (CC 8) y, si la herramienta de Circuit Tracks lo ha dejado
// en el almacén común, el sample de cada Drum de Circuit Tracks (CC 8, 18, 44 y 50).
function duoPrepare(o) {
  if (o.outs.rhythm && S.pack && !isTracksPack(S.pack)) try { packKit().forEach((sl, i) => { if (sl != null && i !== 5 && i !== 6) o.outs.rhythm.send([0xb0 | (S.set.channels[i] - 1), 8, sl & 127]); }); } catch { /* sin kit */ }
  const drums = sndOther().drums, dch = duoS().tch[4] - 1;
  if (o.outs.tracks && Array.isArray(drums)) drums.forEach((v, k) => { if (v != null) o.outs.tracks.send([0xb0 | dch, [8, 18, 44, 50][k], v & 63]); });
}
const DUO_DECK = makeDeck({
  acts: { play: 'duo-play', block: 'duo-block', bar: 'duo-bar', sec: 'duo-sec', len: 'duo-len', quant: 'duo-quant', clear: 'duo-clear', save: 'duo-save-loop', launch: 'duo-launch', del: 'duo-loop-del', ren: 'duo-loop-ren', mute: 'duo-mute' },
  ids: { line: 'duo-line', pos: 'duo-pos' },
  total: duoTotal,
  sections: () => duoCur().plan.sections,
  secSmall: (x) => `${duoSceneRange(duoCur().plan, x)} · ${x.bars}`,
  laneIds: () => DUO_LANES.map((_, l) => l),
  songEv: (a, b, mutes) => { const c = duoCur(); return duoEvents(c.fam, c.plan, { from: a, to: b, mutes }); },
  midi: (e) => ({ ...e, ...duoMidiOf(e, { ...duoS(), rch: S.set.channels }) }),
  outs: () => { const o = duoOuts(), none = (!o.rhythm && !o.tracks) || o.same; return { outs: { rhythm: o.rhythm, tracks: o.tracks }, blocked: none ? duoMissing(o) : null, warn: !none && (!o.rhythm || !o.tracks) ? duoMissing(o) : null }; },
  channels: duoChannels,
  tempo: () => duoS().tempo,
  swing: () => duoS().swing,
  prepare: duoPrepare,
  stopOthers: () => { stopSong(); if (S.patPlaying) patStop(); linkStop(); },
  loadLoops: () => { let x = null; try { x = JSON.parse(localStorage.getItem(DUO_LOOPS_KEY) || 'null'); } catch { /* nada */ } return x || S._duoLoopsSaved || []; },
  saveLoops: (arr) => { S._duoLoopsSaved = arr; S.lib.kvSet('duoLoops', arr); try { localStorage.setItem(DUO_LOOPS_KEY, JSON.stringify(arr)); } catch { /* sin almacén común */ } },
  snapshot: (from, to, mutes) => { const { fam, plan } = duoCur(); return duoSnapshot(fam, plan, from, to, mutes); },
  autoName: duoAutoName,
  mini: duoMini,
  get here() { return t('en las dos Circuits'); },
  get shared() { return t('los mismos en la herramienta de Circuit Tracks'); },
  keys: { n: () => ACT['duo-new'](), p: () => ACT['duo-pats'](), e: () => ACT['duo-struct']() },
});
const duoLoops = () => DUO_DECK.loops();

// ---------- vista ----------
function duoModeBar() {
  const duo = S.songMode === 'duo';
  return `<div class="duo-mode" role="radiogroup" aria-label="${t('Canción para')}"><span class="lbl">${t('Canción para')}</span><span class="seg"><button class="${duo ? '' : 'on'}" role="radio" aria-checked="${!duo}" data-act="song-mode" data-v="solo">Circuit Rhythm</button><button class="${duo ? 'on' : ''}" role="radio" aria-checked="${duo}" data-act="song-mode" data-v="duo">Circuit Rhythm + Circuit Tracks</button></span></div>`;
}
function duoMini(lp) {
  const rows = DUO_LANES.map((ln, l) => l).filter((l) => !DUO_HIDDEN.has(l)), y = Object.fromEntries(rows.map((l, i) => [l, i]));
  const seen = new Set(), rects = [];
  for (const e of lp.ev) { const x = Math.floor((e.s / lp.len) * 64), k = e.l + ':' + x; if (y[e.l] == null || seen.has(k)) continue; seen.add(k); rects.push(`<rect x="${x}" y="${y[e.l] * 2}" width="${e.n != null ? Math.max(1, Math.round((e.d / lp.len) * 64)) : 1}" height="1.4" class="${DUO_LANES[e.l].dev === 'rhythm' ? 'r' : DUO_LANES[e.l].kind === 'hit' ? 'd' : 's'}"/>`); }
  return `<svg class="duo-mini" viewBox="0 0 64 ${rows.length * 2}" preserveAspectRatio="none" aria-hidden="true">${rects.join('')}</svg>`;
}
function renderDuo(v) {
  const st = duoS(), { plan, blocks } = duoCur(), ST = STRAT(), L = SEC_LABEL(), LU = DUO_LANE_UI(), SL = DUO_SYNTH_LABEL(), dk = DUO_DECK;
  const o = duoOuts(), minutes = (plan.bars * 4) / st.tempo, other = sndOther().names || {};
  const lanes = DUO_LANES.map((ln, l) => ({ ln, l })).filter(({ l }) => !DUO_HIDDEN.has(l)), live = !!(o.rhythm || o.tracks) && !o.same;
  sndShare();
  const sub = (l) => {
    const ln = DUO_LANES[l], id = ln.id;
    if (ln.dev === 'rhythm') return sndPicker(ln.t) || `<small>${t('sin sample')}</small>`;
    const tip = ` title="${t('Se cambia en la herramienta de Circuit Tracks')}"`;
    if (id === 'bass') return `<small${tip}>${esc(other.bass || SL[duoBassStyle(st)])}</small>`;
    if (id === 'lead') return `<small${tip}>${esc(other.lead || SL[duoLeadStyle(st)])}</small>`;
    if (id === 'ext') return `<small>${st.ext ? SL[st.ext] : t('apagada')}</small>`;
    return `<small${tip}>${st.perc ? esc(other[id] || LU[id][1]) : t('apagada')}</small>`;
  };
  const byLane = new Map(); for (const x of blocks) (byLane.get(x.l) || byLane.set(x.l, []).get(x.l)).push(x);
  const laneRow = ({ ln, l }) => {
    const [nm, , cat] = LU[ln.id], locked = !!st.frozen[l], off = (ln.id === 'ext' && !st.ext) || (ln.dev === 'tracks' && ln.kind === 'hit' && !st.perc), color = catVar(cat);
    return `<div class="${dk.laneCls(l, off)}"><span class="lanehd duo-hd"><button class="lock ${locked ? 'on' : ''}" data-act="duo-lock" data-i="${l}" title="${t('Conservar los patrones de este carril')}" aria-pressed="${locked}">${locked ? LOCK_ON : LOCK_OFF}</button>${dk.nameBtn(l, nm, color)}<button class="duo-dice" data-act="duo-reroll" data-i="${l}" title="${t('Otro patrón (solo este carril)')}" ${locked || off ? 'disabled' : ''}>↻</button>${sub(l)}</span>${dk.cells(byLane.get(l), color, nm)}</div>`;
  };
  const grp = (label, port) => `<div class="arrlane duo-grp"><span>${label}</span><span class="muted">${port ? '● ' + esc(port.name) : t('sin conectar')}</span></div>`;
  const selO = (id, opts, val) => `<select id="${id}">${opts.map(([k, l]) => `<option value="${k}" ${String(val) === String(k) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const songsIn = S.pack?.songs ? Object.keys(S.pack.songs).map(Number) : [];
  const occupied = new Set([...(S.pack?.extra?.projects || []).map((p) => p.i), ...songsIn]);
  const rhythmPack = S.pack && !isTracksPack(S.pack), proj = st.proj;
  const clocking = dk.T.playing === 'clock';
  const portSel = (dev, cur) => `<select class="duo-port" data-dev="${dev}" aria-label="${dev === 'rhythm' ? t('Puerto de Circuit Rhythm') : t('Puerto de Circuit Tracks')}"><option value="">${o.list.length ? t('Automático') : t('Sin puertos')}</option>${o.list.map((x) => `<option value="${esc(x.id)}" ${cur && cur.id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`;
  const outRow = (dev, port, label) => `<span class="duo-out ${port ? 'ok' : ''}"><b>${port ? '●' : '○'} ${label}</b>${portSel(dev, port)}<button class="btn small" data-act="duo-test" data-v="${dev}" ${port ? '' : 'disabled'} title="${t('Manda un golpe corto para comprobar que suena')}">${t('Probar')}</button></span>`;
  v.innerHTML = `${duoModeBar()}<div class="songw duo">
  <section class="panel"><h2>Circuit Rhythm + Circuit Tracks</h2>
    <p class="note" style="margin-top:0">${t('Una canción para las dos Circuits: Circuit Rhythm toca la batería y Circuit Tracks el bajo, el lead y percusión extra. Haz clic en cualquier trozo para oírlo en bucle en las dos, guarda con ★ los que te gusten y lánzalos en directo desde «Mis loops».')}</p>
    <div class="strats" role="radiogroup" aria-label="${t('Estrategia')}">${DUO_STRATEGY_IDS.map((id) => { const secs = duoArrange(id, 1, 0), sh = shapePath(secs, 120, 22), on = st.strategy === id; return `<button class="strat ${on ? 'on' : ''}" role="radio" aria-checked="${on}" data-act="duo-strat" data-v="${id}"><span class="sn">${ST[id].name}</span><svg class="shape" viewBox="0 0 120 22" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="${sh.area}"/><path class="l" d="${sh.line}"/></svg><span class="sm mono">${secs.reduce((a, x) => a + x.bars, 0)} c · ${nf((secs.reduce((a, x) => a + x.bars, 0) * 4) / st.tempo, 1)} min</span></button>`; }).join('')}</div>
    <p class="note sdesc">${ST[st.strategy].desc}</p>
    <div class="sep"></div>
    <div class="prep">
      <span class="lbl">${t('Estilo')}</span>${selO('duo-style', DUO_STYLE_IDS.map((x) => [x, x]), st.style)}
      <span class="lbl">${t('Tempo')}</span><input type="number" id="duo-tempo" min="40" max="240" value="${st.tempo}">
      <span class="lbl">${t('Tónica')}</span>${selO('duo-root', DUO_NOTE.map((_, k) => [k, duoNoteName(k)]), st.root)}
      <span class="lbl">${t('Escala')}</span>${selO('duo-scale', DUO_SCALE_IDS.map((k) => [k, DUO_SCALE_LABEL()[k]]), st.scale)}
      <span class="lbl">${t('Patrones de')}</span><span class="seg"><button class="${st.steps === 16 ? 'on' : ''}" data-act="duo-steps" data-v="16">1 ${t('compás')}</button><button class="${st.steps === 32 ? 'on' : ''}" data-act="duo-steps" data-v="32">2 ${t('compases')}</button></span>
      <span class="lbl">${t('Densidad')}</span><input type="range" id="duo-density" min="0" max="1" step="0.05" value="${st.density}">
      <span class="lbl">Swing <b class="mono">${st.swing}</b></span><input type="range" id="duo-swing" min="50" max="75" step="1" value="${st.swing}">
    </div>
    <div class="sep"></div>
    <h3>${t('Qué toca Circuit Tracks')}</h3>
    <div class="prep">
      <span class="lbl">Synth 1</span>${selO('duo-bass', [['auto', t('Según el estilo') + ' · ' + SL[duoBassStyle({ ...st, bass: 'auto' })]], ...DUO_BASS_STYLES.map((k) => [k, SL[k]])], st.bass)}
      <span class="lbl">Synth 2</span>${selO('duo-lead', [['auto', t('Según el estilo') + ' · ' + SL[duoLeadStyle({ ...st, lead: 'auto' })]], ...DUO_LEAD_STYLES.map((k) => [k, SL[k]])], st.lead)}
      <span class="lbl">MIDI 1</span>${selO('duo-ext', [['', t('Apagada')], ...DUO_EXT_STYLES.map((k) => [k, SL[k]])], st.ext)}
      <span class="lbl">Drum 1–4</span><label class="inl"><input type="checkbox" id="duo-perc" ${st.perc ? 'checked' : ''}> ${t('percusión extra en los huecos de Circuit Rhythm')}</label>
      <span class="lbl">${t('Variación viva')}</span><label class="inl"><input type="checkbox" id="duo-prob" ${st.prob ? 'checked' : ''}> ${t('probabilidad en golpes suaves')}</label>
    </div>
    <p class="note">${t('MIDI 1 manda notas por el canal 3 de Circuit Tracks: conéctale un sinte (p. ej. un Model D) por MIDI o USB host. La percusión extra entra cuando sube la energía: shaker, grave, rim y por último clave o cencerro.')}</p>
  </section>
  <div class="duo-main">
  <section class="panel arr">
    <div class="duo-outs"><span class="lbl">${t('Salidas')}</span>${o.access ? outRow('rhythm', o.rhythm, 'Circuit Rhythm') + outRow('tracks', o.tracks, 'Circuit Tracks') : `<button class="btn primary small" data-act="midi-connect">${t('Conectar las Circuits')}</button><span class="note">${t('Conéctalas por USB y pulsa aquí.')}</span>`}</div>
    ${o.access && (!o.rhythm || !o.tracks || o.same) ? `<p class="note warnline duo-miss">${duoMissing(o)} ${t('En Windows, cierra Components o Ableton si tienen abierto el puerto de Circuit Rhythm o de Circuit Tracks.')}</p>` : ''}
    <div class="sgbar">
      ${dk.playBtn(live)}
      <span class="vsep"></span>
      <button class="btn primary" data-act="duo-new" title="N">${t('Otra canción')}</button><button class="btn" data-act="duo-pats" title="P">${t('Otros patrones')}</button><button class="btn" data-act="duo-struct" title="E">${t('Otra estructura')}</button>
      <span class="grow"></span><span class="mono muted">${t('semilla')} ${st.seed}</span></div>
    <div class="row"><h2 class="grow" style="margin:0">${t('Arreglo')} · ${ST[st.strategy].name}</h2><span class="muted">${t('{b} compases · {m} min a {bpm} BPM', { b: plan.bars, m: nf(minutes, 1), bpm: st.tempo })} · ${t('{n} escenas', { n: plan.scenes.length })}</span></div>
    <div class="arrgrid duo-grid">
      ${dk.heads(L)}
      ${grp('Circuit Rhythm', o.rhythm)}
      ${lanes.filter(({ ln }) => ln.dev === 'rhythm').map(laneRow).join('')}
      ${grp('Circuit Tracks', o.tracks)}
      ${lanes.filter(({ ln }) => ln.dev === 'tracks').map(laneRow).join('')}
      ${dk.overlay()}
    </div>
    ${dk.loopbar()}
    ${duoPlanWarn(plan, L)}
    <p class="note duo-legend">${t('<b>L</b> ligero · <b>A</b> groove · <b>A′</b> remate · <b>F</b> fill · <b>B</b> groove B · <b>↗</b> build. Clic en el nombre de un carril: silenciarlo (Mayús+clic: solo); ↻ otro patrón solo para él.')}</p>
    <p class="note">${t('El sample de cada pista de Circuit Rhythm se elige en el propio carril (‹ ›), del pack; los sonidos de Circuit Tracks, en su herramienta.')}</p>
  </section>
  ${dk.loopsBox()}
  <details class="panel duo-dev" ${DuoUI.devOpen ? 'open' : ''}><summary><h2>${t('Guardar la canción en las Circuits')}</h2><span class="muted small">${t('para tocarla sin el ordenador')}</span></summary>
    <p class="note" style="margin-top:0">${t('Para escuchar no hace falta: lo que oyes lo toca la herramienta por USB. Esto guarda la canción entera en el pack de cada Circuit, como un proyecto.')}</p>
    <div class="row"><label class="inl">${t('Número de proyecto')} <select id="duo-proj">${[...Array(64).keys()].map((i) => `<option value="${i + 1}" ${proj === i + 1 ? 'selected' : ''}>${i + 1}${occupied.has(i) ? ' · ' + t('ocupado') : ''}</option>`).join('')}</select></label><span class="note">${t('Es el hueco del pack (Projects) en Circuit Rhythm y en Circuit Tracks, y el mismo en las dos herramientas.')}</span></div>
    <div class="duo-dev3">
      <div><h3>1 · Circuit Rhythm</h3>
      ${rhythmPack ? `<p class="note" style="margin-top:0">${t('La batería de la canción, sus escenas y su cadena, dentro de «{p}». Viaja en el .circuitrhythmpack (04 Packs → Para Components).', { p: esc(S.pack.name) })}</p>
        <button class="btn primary" data-act="duo-topack">${t('Guardar como proyecto {n} de «{p}»', { n: proj, p: esc(S.pack.name) })}</button>
        ${occupied.has(proj - 1) ? `<p class="note warnline">${t('El proyecto {n} ya está ocupado: se sustituye.', { n: proj })}</p>` : ''}` : `<p class="muted">${t('Abre o crea un pack de Circuit Rhythm en 04 Packs: el kit de la batería sale de sus slots.')}</p>`}</div>
      <div><h3>2 · Circuit Tracks</h3>
      <p class="note" style="margin-top:0">${t('Abre la herramienta de Circuit Tracks en este navegador y ve a Canciones → Circuit Tracks + Circuit Rhythm: tendrá esta canción y el mismo número de proyecto, y la guardará en su pack con tus patches.')}</p>
      <div class="row"><button class="btn small" data-act="duo-copy">${t('Copiar código')}</button><button class="btn small" data-act="duo-paste">${t('Pegar código…')}</button><span class="muted small">${t('para llevarla a otro navegador u ordenador')}</span></div></div>
      <div><h3>3 · ${t('Que suenen juntas')}</h3>
      <ol class="note duo-steps"><li>${t('Carga el proyecto {n} en las dos Circuits.', { n: proj })}</li><li>${t('Comprueba que las dos tienen activado Clock Rx (Setup View; viene así de fábrica).')}</li><li>${t('Pulsa «Arrancar los dos proyectos»: la herramienta les manda Start y el reloj a la vez y cada una toca su parte, escena a escena.')}</li></ol>
      <button class="btn ${clocking ? 'on' : ''}" data-act="duo-clock" ${o.rhythm && o.tracks && !o.same ? '' : 'disabled'}>${clocking ? '■ ' + t('Parar las dos') : '▶ ' + t('Arrancar los dos proyectos')}</button>
      <p class="note">${t('Desde Ableton también: activa Sync en las salidas MIDI de las dos Circuits y Ableton hace de reloj.')}</p></div>
    </div>
    <div class="sep"></div>
    <h3>${t('Para Ableton u otro DAW')}</h3>
    <div class="row"><select id="duo-midmode"><option value="dev">${t('.mid: canales de cada Circuit')}</option><option value="drumrack">${t('.mid: golpes en Drum Rack (canal 10)')}</option></select><button class="btn" data-act="duo-mid">${t('Exportar .mid')}</button><button class="btn" data-act="duo-sheet">${t('Descargar hoja de ruta')}</button></div>
    <p class="note">${t('Una pista por carril (las dos Circuits), alineadas desde el compás 1, con las secciones marcadas.')}</p>
    <div class="sep"></div>
    <h3>${t('Hoja de ruta')}</h3>
    <p class="note" style="margin-top:0">${t('La pista 6 de Circuit Rhythm y MIDI 2 de Circuit Tracks no suenan: encadenan patrones vacíos que marcan cuánto dura cada escena, para que las dos Circuits cambien de escena a la vez.')}</p>
    <table class="t rm"><tr class="muted"><td>${t('Esc.')}</td><td>${t('Sección')}</td><td>${t('Comp.')}</td><td>Rhythm</td><td>Tracks</td></tr>${plan.scenes.map((sc) => `<tr class="${sc.same ? 'dup' : ''}"><td class="mono">${sc.n}</td><td>${sc.same ? `<span class="muted">= ${sc.same}</span>` : esc(L[sc.id] || sc.id)}${sc.of > 1 && !sc.same ? ` <span class="muted mono">×${sc.of}</span>` : ''}${sc.end ? ` <span class="muted">· ${t('remate')}</span>` : ''}</td><td class="mono">${sc.bars}</td><td class="mono muted">${duoWho(sc, 'rhythm')}</td><td class="mono muted">${duoWho(sc, 'tracks')}</td></tr>`).join('')}</table>
  </details>
  </div></div>`;

}
const DUO_WHO = { kick: 'K', clap: 'C', hat: 'H', ohat: 'O', perc: 'P', fx: 'F', bass: '1', lead: '2', ext: 'M', low: 'a', rim: 'b', shaker: 'c', bell: 'd' };
function duoWho(sc, dev) { return DUO_LANES.map((ln, l) => (ln.dev === dev && DUO_WHO[ln.id] ? (sc.lanes[l].key === 'off' ? '·' : DUO_WHO[ln.id]) : '')).join(''); }
function duoSceneRange(plan, x) { const sc = plan.scenes.filter((y) => y.sec === x.index); return !sc.length ? '—' : sc.length === 1 ? t('esc. {n}', { n: sc[0].n }) : t('esc. {a}–{b}', { a: sc[0].n, b: sc[sc.length - 1].n }); }
function duoPlanWarn(plan, L) {
  const out = [];
  if (plan.changed.length) out.push(t('Para que las dos Circuits lo toquen tal cual: {l}.', { l: plan.changed.map((x) => `${esc(L[x.id] || x.id)} ${x.from} → ${x.to} ${t('comp.')}`).join(', ') }));
  if (plan.cut.length) out.push(t('No caben en 16 escenas y se quedan fuera: {l}. Prueba otra estructura (E).', { l: plan.cut.map((x) => esc(L[x] || x)).join(', ') }));
  return out.length ? `<p class="note warnline">${out.join(' ')}</p>` : '';
}
function duoSheet() {
  const st = duoS(), { plan } = duoCur(), L = SEC_LABEL(), ST = STRAT();
  const head = [`Circuit Rhythm + Circuit Tracks · ${ST[st.strategy].name} · ${st.style} · ${duoNoteName(st.root)} ${DUO_SCALE_LABEL()[st.scale]} · ${st.tempo} BPM · ${t('semilla')} ${st.seed} · ${t('proyecto')} ${st.proj}`, '',
    t('Las dos Circuits tienen las mismas escenas, con la misma duración: cada una toca su parte. Rhythm: K C H O P F. Tracks: 1 2 (Synth 1 y 2), M (MIDI 1), a b c d (Drum 1–4).'), ''];
  const rows = plan.scenes.map((sc) => `${String(sc.n).padStart(2)} · ${(sc.same ? '= ' + sc.same : L[sc.id] || sc.id).padEnd(20)} · ${String(sc.bars).padStart(2)} ${t('comp.')} · Rhythm ${duoWho(sc, 'rhythm')} · Tracks ${duoWho(sc, 'tracks')}`);
  const how = ['', t('Para que suenen juntas'), '- ' + t('Carga el proyecto {n} en las dos Circuits.', { n: st.proj }), '- ' + t('Clock Rx activado en las dos (Setup View).'), '- ' + t('Arranca las dos con el mismo reloj: la herramienta («Arrancar los dos proyectos») o Ableton (Sync en las dos salidas MIDI).')];
  return [...head, ...rows, ...how].join('\n');
}
function duoAutoName(sel) {
  const { plan } = duoCur(), L = SEC_LABEL(), sec = plan.sections.find((x) => sel.from >= x.start * 16 && sel.from < (x.start + x.bars) * 16);
  return `${sec ? L[sec.id] || sec.id : 'Loop'} · ${sel.to - sel.from <= 16 ? t('c. {a}', { a: sel.from / 16 + 1 }) : t('c. {a}–{b}', { a: sel.from / 16 + 1, b: sel.to / 16 })}`;
}

// ---------- acciones ----------

// ---------- acciones ----------
function duoChange(f, { stop = false } = {}) {
  const T = DUO_DECK.T;
  if (stop) { duoStop(); T.sel = null; }
  duoSet(f(duoS()));
  if (T.sel && T.sel.to > duoTotal()) { duoStop(); T.sel = null; }
  renderView();
}
Object.assign(ACT, {
  'song-mode': (el) => { const m = el.dataset.v === 'duo' ? 'duo' : 'solo'; if (m === S.songMode) return; stopSong(); duoStop(); S.songMode = m; S.lib.kvSet('songMode', m); renderView(); },
  'duo-strat': (el) => duoChange((s) => ({ ...s, strategy: el.dataset.v, reshuffle: 0 }), { stop: true }),
  'duo-new': () => duoChange((s) => duoNext(s), { stop: !DUO_DECK.T.sel }),
  'duo-pats': () => duoChange((s) => duoNext(s, { keepStructure: true })),
  'duo-struct': () => duoChange((s) => ({ ...s, reshuffle: s.reshuffle + 1 }), { stop: true }),
  'duo-steps': (el) => duoChange((s) => ({ ...s, steps: +el.dataset.v, frozen: {} }), { stop: true }),
  'duo-lock': (el) => { const l = +el.dataset.i; duoSet(duoLock(duoS(), duoCur().fam, l)); renderView(); },
  'duo-reroll': (el) => { duoSet(duoReroll(duoS(), +el.dataset.i)); renderView(); },
  'duo-test': (el) => {
    const o = duoOuts(), dev = el.dataset.v, st = duoS(), now = performance.now(), out = dev === 'rhythm' ? o.rhythm : o.tracks; if (!out) return;
    if (dev === 'rhythm') { const ch = S.set.channels[0] - 1; out.send([0x90 | ch, 60, 112], now); out.send([0x80 | ch, 60, 0], now + 180); toast(t('Debería sonar el bombo (pista 1) de Circuit Rhythm.')); }
    else { const c1 = st.tch[0] - 1, cd = st.tch[4] - 1; out.send([0x90 | cd, 60, 112], now); out.send([0x80 | cd, 60, 0], now + 150); out.send([0x90 | c1, 48, 100], now + 250); out.send([0x80 | c1, 48, 0], now + 650); toast(t('Deberían sonar Drum 1 y una nota de Synth 1 de Circuit Tracks.')); }
  },
  'duo-clock': () => {
    const T = DUO_DECK.T;
    if (T.playing === 'clock') { duoStop(); renderView(); return; }
    const o = duoOuts(); if (!o.rhythm || !o.tracks || o.same) { toast(duoMissing(o), 'warn', 5000); return; }
    duoStop(); stopSong(); if (S.patPlaying) patStop(); linkStop();
    const st = duoS(); T.player ||= new DuoPlayer();
    T.player.play({ outs: { rhythm: o.rhythm, tracks: o.tracks }, mode: 'clock', tempo: st.tempo, swing: st.swing, from: 0, to: duoTotal(), onEnd: () => { T.playing = null; cancelAnimationFrame(T.raf); if (S.view === 'songs') renderView(); } });
    T.playing = 'clock'; renderView(); DUO_DECK.tick();
  },
  'duo-mid': () => {
    const st = duoS(), { fam, plan } = duoCur(), LU = DUO_LANE_UI(), L = SEC_LABEL(), drumRack = document.getElementById('duo-midmode').value === 'drumrack';
    const names = DUO_LANES.map((ln) => `${ln.dev === 'rhythm' ? 'Rhythm' : 'Tracks'} · ${LU[ln.id][0]}${LU[ln.id][1] ? ' (' + LU[ln.id][1] + ')' : ''}`);
    download(duoToMidi(fam, plan, { ...st, rch: S.set.channels }, { names, sectionNames: L, title: `Duo ${st.strategy} ${st.seed}`, drumRack }), `${safeName('Duo ' + STRAT()[st.strategy].name + ' ' + st.style + ' ' + st.seed)}.mid`, 'audio/midi');
  },
  'duo-sheet': () => { const st = duoS(); download(duoSheet(), `${safeName(t('hoja de ruta') + ' Duo ' + st.style + ' ' + st.seed)}.txt`, 'text/plain'); },
  'duo-copy': async () => { const code = duoEncode(duoS()); try { await navigator.clipboard.writeText(code); toast(t('Código copiado: pégalo en «Pegar código…» de la otra herramienta.')); } catch { modal(`<h2>${t('Código de la canción')}</h2><textarea class="duo-code" readonly>${esc(code)}</textarea><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-act="modal-close">${t('Cerrar')}</button></div>`); } },
  'duo-paste': () => modal(`<h2>${t('Pegar el código de una canción')}</h2><textarea class="duo-code" id="duo-code" placeholder="DUO1.…"></textarea><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-act="modal-close">${t('Cancelar')}</button><button class="btn primary" data-act="duo-paste-ok">${t('Usar esta canción')}</button></div>`),
  'duo-paste-ok': () => {
    try { const s = duoDecode(document.getElementById('duo-code').value); duoStop(); DUO_DECK.T.sel = null; duoSet(s); closeModal(); renderView(); toast(t('Canción cargada.')); }
    catch (e) { toast(esc(errT(e.message)), 'bad'); }
  },
  'duo-topack': async () => {
    if (!S.pack || isTracksPack(S.pack)) return;
    const st = duoS(), { fam, plan } = duoCur(), slot = st.proj - 1;
    try {
      const tpl = await songTemplate(), name = `Duo ${st.strategy} ${st.seed}`.slice(0, 32);
      const rf = { steps: fam.steps, root: 33, scale: 'minor', tracks: fam.lanes.slice(0, 8).map((slots, tr) => slots.map((ev) => { const a = Array(tr === 5 ? 16 : fam.steps).fill(null); for (const e of ev) if (e.t < a.length) a[e.t] = { v: e.v, ...(e.p != null ? { p: e.p } : {}) }; return a; })) };
      const kit = packKit().map((x, i) => (i === 5 || i === 6 ? null : x));
      const data = writeProject(tpl, rf, { scenes: duoDeviceScenes(plan, 'rhythm'), timers: null }, { name, tempo: st.tempo, swing: st.swing, kit, lengths: (tr) => (tr === 5 ? 16 : null) });
      S.pack.songs = { ...(S.pack.songs || {}), [slot]: { name, data, duo: true } };
      await savePack(S.pack);
      const over = (S.pack.extra?.projects || []).some((p) => p.i === slot);
      toast(t('Parte de Circuit Rhythm guardada como proyecto {n} de «{p}». Exporta el pack para Components (04 Packs) y envíalo a Circuit Rhythm.', { n: slot + 1, p: esc(S.pack.name) }) + (over ? `<br><span class="warn">${t('Sustituye al proyecto {n} que traía el pack importado.', { n: slot + 1 })}</span>` : ''), over ? 'warn' : 'ok', 9000);
      renderView();
    } catch (e) { toast(esc(errT(e.message)), 'bad'); }
  },
});
document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.classList?.contains('duo-port')) { S.set[el.dataset.dev === 'rhythm' ? 'duoRhythmOut' : 'duoTracksOut'] = el.value; saveSettings(); if (DUO_DECK.T.playing) duoStop(); renderView(); return; }
  if (!(el.id || '').startsWith('duo-')) return;
  const s = duoS(), v = el.value;
  if (el.id === 'duo-midmode' || el.id === 'duo-loop-name') return;
  const next = { ...s };
  if (el.id === 'duo-style') { next.style = v; if (!S._duoTempoTouched) next.tempo = DUO_STYLES[v] || s.tempo; }
  else if (el.id === 'duo-tempo') { next.tempo = Math.max(40, Math.min(240, +v || 130)); S._duoTempoTouched = true; }
  else if (el.id === 'duo-root') next.root = +v;
  else if (el.id === 'duo-scale') next.scale = v;
  else if (el.id === 'duo-density') next.density = +v;
  else if (el.id === 'duo-swing') next.swing = +v;
  else if (el.id === 'duo-proj') next.proj = +v;
  else if (el.id === 'duo-bass') { next.bass = v; delete (next.frozen = { ...s.frozen })[DUO_L.bass]; }
  else if (el.id === 'duo-lead') { next.lead = v; delete (next.frozen = { ...s.frozen })[DUO_L.lead]; }
  else if (el.id === 'duo-ext') { next.ext = v; delete (next.frozen = { ...s.frozen })[DUO_L.ext]; }
  else if (el.id === 'duo-perc') next.perc = el.checked;
  else if (el.id === 'duo-prob') next.prob = el.checked;
  else return;
  const T = DUO_DECK.T, restart = (el.id === 'duo-tempo' || el.id === 'duo-style' || el.id === 'duo-swing') && T.playing === 'notes';
  duoSet(next);
  if (restart) { const cur = T.segs[duoSegAt(T.segs, T.player.cursor)?.i ?? 0]; if (cur) DUO_DECK.start([{ ...cur, at: 0 }], { to: cur.once ? duoClipLen(cur.clip) : Infinity }); } else renderView();
});
// el apartado plegado sigue abierto al redibujar
// el apartado plegado sigue abierto al redibujar
document.addEventListener('toggle', (e) => { if (e.target.classList?.contains('duo-dev')) DuoUI.devOpen = e.target.open; }, true);
