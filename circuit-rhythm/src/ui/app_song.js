// ui/app_song.js — 06 Canciones (v1.3; rehecha en la v3.0): una canción completa para Circuit Rhythm a partir de una idea común
// (core/rsong.js con el motor de las dos herramientas): patrones de las 8 pistas, escenas por sección, escucha con tus samples,
// proyecto para el pack, .mid, audio y hoja de ruta. Lo de componer (tipo, ideas, estructura, deshacer…) está en app_compose.js.
// v2.18: la canción se ve troceada por patrones y se escucha por trozos en bucle, con loops para lanzar en directo
// (makeDeck, común con «Circuit Rhythm + Circuit Tracks»), en Circuit Rhythm o en este ordenador; el sample de cada pista
// se elige en la propia pista, del pack; y Circuit Tracks puede sonar a la vez (su patrón con el reloj, o el de su herramienta).
// Una canción de antes de la 3.0 (S.song sin eng) se guarda con sus patrones: suena, se exporta y se guarda igual que entonces.
import { timeline, songEvents, writeProject, roadmap, mixEvents } from '../core/song.js';
import { rsState, rsFamily, rsPlan, rsLengths, rsMoves, rsNeutral, rsProjectMoves, rsToMidi, rsTone, rsMasterHz, rsLpfHz, rsFilter, rsPattern, rsLaneFrom, rsStored, RS_LANE, RS_IDS } from '../core/rsong.js';
import { muSweep, muLift } from '../core/struct.js';
import { KINDS } from '../core/compose.js';
import { noteFor } from '../core/patterns.js';
import { encodeWav16, quantize16 } from '../core/wav.js';
import { inflateRaw, zipWrite } from '../core/zip.js';
import { duoSegEvents, duoQueue, duoSegAt, duoClipLen, duoLoopsClean, duoSetting, DuoPlayer, DUO_LANES, DUO_SLOT_TAG, DUO_MAX_LOOPS, LINK_KEY, LINK_MODES, linkClean, linkTile } from '../core/duo.js';

const LANE_NAME = ['Kick', 'Clap', 'Closed hat', 'Open hat', 'Perc', 'Bass', 'Synth', 'FX / Atmos'];
const LANE_CAT = ['kick', 'clap', 'hat', 'ohat', 'perc', 'bass', 'synth', 'atmos'];

const songOld = (s = S.song) => !!(s && s.fam && s.eng !== 2);
const OLD_KIND = { techno: 'hypnotic', rumble: 'dark', house: 'house', minimal: 'minimal', breakbeat: 'breaks', electro: 'electro', industrial: 'industrial', halftime: 'slow', euclid: 'hypnotic' };
const songFresh = (x = {}) => rsState({ seed: 1 + Math.floor(Math.random() * 900), tempo: KINDS.hypnotic.tempo, ...x });
// Lo que hay en pantalla como estado del motor nuevo (si es una canción de antes: de dónde partiría una nueva)
function songSt() {
  const s = S.song;
  if (songOld()) { const k = OLD_KIND[s.style] || 'hypnotic'; return songFresh({ kind: k, root: ((s.root % 12) + 12) % 12, steps: s.steps, density: s.density, seed: s.seed, tempo: KINDS[k].tempo, scale: KINDS[k].scales[0], strategy: KINDS[k].strat[0] }); }
  return s || (S.song = songFresh());
}
function flipSlots() {
  if (!S.pack) return null;
  const pg = 48, out = [];
  for (let i = pg; i < pg + 16 && out.length < 3; i++) if (S.pack.slots[i]) out.push(i);
  return out.length > 1 ? out : null;
}
function saveSong() { saveSoon('song', () => S.song); }
function putSong(st) { S.song = { ...rsState(st), from: st.from ?? null }; saveSong(); }
const songBpm = () => (songOld() ? S.pack?.bpm || S.set.bpm : songSt().tempo);
const songSwing = () => (songOld() ? S.pat?.swing || 50 : songSt().swing);
// Nombre de la estructura y del tipo, para títulos y archivos
function songInfo() {
  const s = S.song, ST = STRAT();
  return songOld() ? { struct: (ST[s.strategy] || ST.dj).name, kind: s.style, tips: (ST[s.strategy] || ST.dj).tips } : { struct: (s.sections ? STRAT_OWN() : ST[s.strategy]).name, kind: t(KINDS[s.kind].label), tips: (s.sections ? STRAT_OWN() : ST[s.strategy]).tips };
}

// ---------- v2.18 · trozos en bucle y loops: lo común a «Circuit Rhythm» y a «Circuit Rhythm + Circuit Tracks» ----------
// La canción troceada por patrones: un clic en un trozo (bloque, regla o sección) lo pone en bucle; lo siguiente entra al
// acabar la vuelta o en el compás, sin cortar. ★ guarda el trozo como loop y los loops se lanzan con un clic o con 1–9.
// cfg: acts (nombres de las acciones), ids (línea y posición), total(), sections(), secSmall(x), laneIds(),
// songEv(a, b, mutes), midi(e), outs() → { outs, blocked, warn }, channels(), tempo(), swing(), prepare(o), onStart(r),
// onStop(), onExtend(), stopOthers(), loadLoops(), saveLoops(arr), snapshot(from, to, mutes), autoName(sel), mini(lp),
// neutral() (controles en su sitio: al parar y en un loop), moveLine(compases) (el recorrido del filtro sobre la energía),
// here (dónde suena), shared (los loops son los mismos en la otra herramienta), keys (N, P, E).
const dkBars = (a, b) => (b - a <= 16 ? t('compás {n}', { n: a / 16 + 1 }) : t('compases {a}–{b}', { a: a / 16 + 1, b: b / 16 }));
const DK_SLOT_TXT = () => [t('ligero (intro o break)'), 'A', 'A', t('A′ (remate)'), 'fill', 'B', 'build', ''];
function makeDeck(cfg) {
  const T = { player: null, mutes: new Set(), solo: null, segs: [], sel: null, len: 2, quant: 'loop', playing: null, raf: 0, loops: null };
  const a = cfg.acts, dk = { T, cfg };
  dk.mutes = () => (T.solo == null ? T.mutes : new Set(cfg.laneIds().filter((l) => l !== T.solo)));
  // v3.0: además de notas, controles (el movimiento de filtros). Un loop guardado suena sin movimiento.
  const still = () => cfg.neutral?.() || [];
  const ev = (x, y) => [...T.segs.filter((g) => g.clip.kind === 'loop' && g.at >= x && g.at < y).flatMap((g) => still().map((e) => ({ ...e, s: g.at }))), ...duoSegEvents(T.segs, null, null, x, y, dk.mutes(), cfg.songEv).map((e) => (e.msg ? e : cfg.midi(e)))];
  dk.loops = () => (T.loops ||= duoLoopsClean(cfg.loadLoops()));
  dk.saveLoops = (arr) => { T.loops = duoLoopsClean(arr); cfg.saveLoops(T.loops); };
  dk.stop = () => { const was = !!T.playing, outs = T.player?.o?.outs, notes = T.playing === 'notes'; if (T.player) T.player.stop(); if (notes && outs) for (const e of still()) for (const d of [0, 190]) try { outs[e.dev]?.send(e.msg, performance.now() + d); } catch { /* el puerto ya no está */ } T.playing = null; T.segs = []; cancelAnimationFrame(T.raf); if (was) cfg.onStop?.(); };
  dk.start = async (segs, { to = Infinity } = {}) => {
    const o = cfg.outs(); if (o.blocked) { toast(o.blocked, 'warn', 5000); renderView(); return false; }
    dk.stop(); cfg.stopOthers?.();
    await cfg.prepare?.(o);
    T.segs = segs; T.player ||= newPlayer();
    const r = T.player.play({ outs: o.outs, mode: 'notes', tempo: cfg.tempo(), swing: cfg.swing(), from: 0, to, loop: false, channels: cfg.channels(), events: ev,
      onEnd: () => { for (const e of still()) try { o.outs[e.dev]?.send(e.msg, performance.now() + 30); } catch { /* sin puerto */ } T.playing = null; T.segs = []; cancelAnimationFrame(T.raf); cfg.onStop?.(); if (S.view === 'songs') renderView(); } });
    T.playing = 'notes'; if (o.warn) toast(o.warn, 'warn', 5000);
    cfg.onStart?.({ start: r.start, tempo: cfg.tempo(), length: to });
    renderView(); dk.tick();
    return true;
  };
  // Pone un clip a sonar: si ya suena algo, entra en el siguiente punto de cambio
  dk.clip = (clip, { once = false } = {}) => {
    const P = T.player;
    if (T.playing === 'notes' && P?.playing) {
      const cur = duoSegAt(T.segs, P.cursor)?.seg || T.segs[T.segs.length - 1];
      const quant = T.quant === 'bar' || (cur && duoClipLen(cur.clip) > 128) ? 'bar' : 'loop';
      T.segs = duoQueue(T.segs, clip, P.cursor, quant); P.o.to = Infinity; cfg.onExtend?.(); renderView();
      return;
    }
    dk.start([{ clip, at: 0, once }], { to: once ? duoClipLen(clip) : Infinity });
  };
  dk.select = (from, to, { play = true } = {}) => {
    const total = cfg.total();
    from = Math.max(0, Math.min(total - 16, Math.round(from / 16) * 16)); to = Math.max(from + 16, Math.min(total, Math.round(to / 16) * 16));
    T.sel = { from, to };
    if (play && !cfg.outs().blocked) dk.clip({ kind: 'song', from, to }); else renderView();
  };
  dk.tick = () => {
    if (!T.playing || !T.player) return;
    const P = T.player, p = P.pos(), total = cfg.total();
    const line = document.getElementById(cfg.ids.line), pos = document.getElementById(cfg.ids.pos);
    if (p != null && T.playing === 'notes') {
      const at = duoSegAt(T.segs, p), clip = at?.seg.clip;
      if (line) { const song = clip?.kind === 'song' ? clip.from + at.rel : null; line.hidden = song == null; if (song != null) line.style.setProperty('--a', song / total); }
      const next = T.segs.find((x) => x.at > p && x !== at?.seg); // en cola hasta que suena, no hasta que se envía
      if (pos && at) pos.textContent = (clip.kind === 'song' ? t('compás {b} de {n}', { b: Math.floor((clip.from + at.rel) / 16) + 1, n: total / 16 }) : t('loop «{l}» · vuelta {r}', { l: clip.loop.name, r: at.round + 1 }))
        + (next ? ' · ' + t('después: {x}', { x: next.clip.kind === 'loop' ? '«' + next.clip.loop.name + '»' : dkBars(next.clip.from, next.clip.to) }) : '');
      for (const el of document.querySelectorAll('.duo-pad')) {
        const id = el.dataset.id, on = clip?.kind === 'loop' && clip.loop.id === id, q = next?.clip.kind === 'loop' && next.clip.loop.id === id;
        el.classList.toggle('on', on); el.classList.toggle('queued', !!q);
        if (on) el.style.setProperty('--pg', (at.rel / duoClipLen(clip)).toFixed(3));
      }
    } else if (p != null) {
      if (line) { line.hidden = false; line.style.setProperty('--a', Math.max(0, p) / total); }
      if (pos) pos.textContent = t('compás {b} de {n}', { b: Math.max(1, Math.floor(p / 16) + 1), n: total / 16 }) + ' · ' + t('reloj a las dos Circuits');
    }
    T.raf = requestAnimationFrame(dk.tick);
  };
  dk.move = (dir) => { const s = T.sel; if (!s) return; const n = s.to - s.from, total = cfg.total(); let x = s.from + dir * n; if (x < 0) x = 0; if (x + n > total) x = Math.max(0, total - n); if (x !== s.from) dk.select(x, x + n); };
  dk.resize = (k) => { const s = T.sel; if (!s) return; const n = Math.max(16, Math.min(512, k > 1 ? (s.to - s.from) * 2 : (s.to - s.from) / 2)); dk.select(s.from, s.from + n); };
  dk.launch = (i) => { const lp = dk.loops()[i]; if (!lp) return; const o = cfg.outs(); if (o.blocked) { toast(o.blocked, 'warn', 5000); return; } dk.clip({ kind: 'loop', loop: lp }); };
  dk.play = () => {
    if (T.playing === 'notes') { dk.stop(); renderView(); return; }
    if (T.sel) dk.clip({ kind: 'song', from: T.sel.from, to: T.sel.to }); else dk.clip({ kind: 'song', from: 0, to: cfg.total() }, { once: true });
  };
  dk.clear = () => { T.sel = null; renderView(); };
  dk.saveLoop = () => {
    const sel = T.sel; if (!sel) { toast(t('Elige antes un trozo de la canción.'), 'warn'); return; }
    const loops = dk.loops(); if (loops.length >= DUO_MAX_LOOPS) { toast(t('Ya hay {n} loops: quita alguno para guardar más.', { n: DUO_MAX_LOOPS }), 'warn'); return; }
    const snap = cfg.snapshot(sel.from, sel.to, dk.mutes());
    if (!snap.ev.length) { toast(t('En ese trozo no suena nada.'), 'warn'); return; }
    const lp = { id: 'L' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), name: cfg.autoName(sel), len: snap.len, ev: snap.ev, at: Date.now(), tempo: cfg.tempo() };
    dk.saveLoops([...loops, lp]);
    toast(t('Loop guardado: «{n}»', { n: esc(lp.name) }) + (loops.length < 9 ? ' ' + t('(tecla {k})', { k: loops.length + 1 }) : '') + '.', 'ok', 3500);
    renderView();
  };
  dk.mute = (l, ev2) => {
    if (ev2?.altKey || ev2?.shiftKey) T.solo = T.solo === l ? null : l;
    else if (T.solo != null) T.solo = null;
    else if (T.mutes.has(l)) T.mutes.delete(l); else T.mutes.add(l);
    renderView();
  };
  // ---- vista ----
  const pct = (x) => (x * 100) / cfg.total();
  dk.heads = (L) => {
    const total = cfg.total(), bars = total / 16, step = bars > 64 ? 8 : 4, secs = cfg.sections(), eshape = shapePath(secs, 1000, 34);
    return `<div class="arrhead"><span></span><div class="arrsecs">${secs.map((x) => `<button class="arrsec" style="width:${(x.bars * 100) / bars}%" data-act="${a.sec}" data-i="${x.index}" title="${t('Esta sección en bucle')}"><b>${esc(L[x.id] || x.id)}</b><span class="mono">${cfg.secSmall(x)}</span></button>`).join('')}</div></div>
      <div class="arrlane duo-ruler"><span class="muted">${t('Compás')}</span><div class="duo-cells">${Array.from({ length: bars }, (_, k) => `<i class="duo-bar ${k % step === 0 ? 'q' : ''}" style="left:${pct(k * 16)}%;width:${pct(16)}%" data-act="${a.bar}" data-k="${k}" title="${dkBars(k * 16, (k + T.len) * 16)} · ${t('en bucle')}">${k % step === 0 ? k + 1 : ''}</i>`).join('')}</div></div>
      <div class="arrlane energy"><span class="muted">${t('Energía')}</span><svg class="curve" viewBox="0 0 1000 34" preserveAspectRatio="none" aria-hidden="true">${secs.slice(1).map((x) => `<line x1="${(x.start * 1000) / bars}" x2="${(x.start * 1000) / bars}" y1="0" y2="34"/>`).join('')}<path class="a" d="${eshape.area}"/><path class="l" d="${eshape.line}"/>${cfg.moveLine?.(bars) || ''}</svg></div>`;
  };
  dk.laneCls = (l, off) => ['arrlane', 'duo-l', dk.mutes().has(l) ? 'muted' : '', T.solo === l ? 'solo' : '', off ? 'dim' : ''].join(' ');
  dk.nameBtn = (l, nm, color) => `<button class="duo-name" data-act="${a.mute}" data-i="${l}" title="${t('Clic: silenciar · Mayús+clic: solo')}" aria-pressed="${dk.mutes().has(l)}" style="color:${color}">${esc(nm)}</button>`;
  dk.cells = (list, color, nm) => { const STX = DK_SLOT_TXT(); return `<div class="duo-cells">${(list || []).map((x) => ({ ...x, k: x.k ?? x.slot })).map((x) => `<i class="duo-b s${x.k}${/bass/.test(color) ? ' lt' : ''}" style="left:${pct(x.s)}%;width:${pct(x.len)}%;--c:${color}" data-act="${a.block}" data-a="${x.s}" data-b="${x.s + x.len}" title="${esc(nm)} · ${STX[x.k]} · ${dkBars(x.s, x.s + x.len)}">${DUO_SLOT_TAG[x.k]}</i>`).join('')}</div>`; };
  dk.overlay = () => `${T.sel ? `<div class="duo-sel" style="--a:${T.sel.from / cfg.total()};--w:${(T.sel.to - T.sel.from) / cfg.total()}"></div>` : ''}<div class="playline" id="${cfg.ids.line}" hidden></div>`;
  dk.playBtn = (live) => { const playing = T.playing === 'notes'; return `<button class="btn ${playing ? 'on' : ''}" data-act="${a.play}" title="${t('Espacio')}" ${live ? '' : 'disabled'}>${playing ? '■ ' + t('Parar') : '▶ ' + (T.sel ? t('Escuchar en bucle') : t('Escuchar la canción'))}</button>`; };
  dk.loopbar = () => `<div class="duo-loopbar">
      ${T.sel ? `<span class="duo-selinfo"><b>${t('En bucle:')}</b> ${dkBars(T.sel.from, T.sel.to)} <button class="btn small" data-act="${a.clear}" title="Esc">✕</button></span>` : `<span class="note">${t('Clic en un trozo, en la regla o en una sección: suena en bucle. Mayús+clic alarga el trozo.')}</span>`}
      <span class="duo-segc"><span class="lbl" title="${t('Compases que suenan en bucle al pulsar la regla')}">${t('Trozo')}</span><span class="seg">${[1, 2, 4, 8].map((n) => `<button class="${T.len === n ? 'on' : ''}" data-act="${a.len}" data-v="${n}" aria-pressed="${T.len === n}">${n}</button>`).join('')}</span><span class="lbl">${t('compases')}</span></span>
      <span class="duo-segc"><span class="lbl">${t('Cambia')}</span><span class="seg"><button class="${T.quant === 'loop' ? 'on' : ''}" data-act="${a.quant}" data-v="loop">${t('al acabar la vuelta')}</button><button class="${T.quant === 'bar' ? 'on' : ''}" data-act="${a.quant}" data-v="bar">${t('en el compás')}</button></span></span>
      <span class="grow"></span>
      <button class="btn primary" data-act="${a.save}" ${T.sel ? '' : 'disabled'} title="G">★ ${t('Guardar loop')}</button>
    </div>
    <div class="row" style="margin-top:8px"><span class="muted" id="${cfg.ids.pos}"></span></div>
    <p class="note sgkeys"><kbd>${t('Espacio')}</kbd> ${t('escuchar / parar')} · <kbd>←</kbd> <kbd>→</kbd> ${t('el trozo anterior / siguiente')} · <kbd>-</kbd> <kbd>+</kbd> ${t('más corto / más largo')} · <kbd>G</kbd> ${t('guardar loop')} · <kbd>1</kbd>–<kbd>9</kbd> ${t('lanzar un loop')} · <kbd>Esc</kbd> ${t('quitar el trozo')} · <kbd>N</kbd> ${t('otra canción')} · <kbd>P</kbd> ${t('otros patrones')} · <kbd>E</kbd> ${t('otra estructura')} · <kbd>I</kbd> ${t('más ideas')} · <kbd>Ctrl</kbd> <kbd>Z</kbd> ${t('deshacer')}</p>`;
  dk.loopsBox = () => {
    const loops = dk.loops(), playing = T.playing === 'notes';
    return `<section class="panel duo-loops"><h2>${t('Mis loops')}${loops.length ? ` <span class="muted small">${loops.length}${cfg.shared ? ' · ' + cfg.shared : ''}</span>` : ''}</h2>
    ${loops.length ? `<div class="duo-pads">${loops.map((lp, i) => `<div class="duo-pad" data-id="${esc(lp.id)}"><button class="duo-pl" data-act="${a.launch}" data-i="${i}" title="${playing ? t('Entra al acabar la vuelta') : t('Lanzar en bucle')}">${i < 9 ? `<kbd>${i + 1}</kbd>` : ''}<b>${esc(lp.name)}</b><small>${lp.len / 16} ${lp.len === 16 ? t('compás') : t('compases')}</small>${cfg.mini(lp)}</button><span class="duo-pa"><button data-act="${a.ren}" data-i="${i}" title="${t('Cambiar el nombre')}">✎</button><button data-act="${a.del}" data-i="${i}" title="${t('Quitar')}">✕</button></span><i class="pg"></i></div>`).join('')}</div>
      <p class="note">${t('Clic o 1–9: suena en bucle {d}; si ya suena algo, entra {w}. Los loops se guardan con el tempo de ahora y sin los carriles silenciados.', { d: cfg.here, w: T.quant === 'bar' ? t('en el compás siguiente') : t('al acabar la vuelta') })}</p>`
    : `<p class="note">${t('Aún no hay loops. Haz clic en un trozo de la canción, escúchalo en bucle y pulsa ★ Guardar loop (o G). Luego lánzalos aquí en directo, uno tras otro.')}</p>`}
  </section>`;
  };
  // ---- acciones ----
  Object.assign(ACT, {
    [a.play]: () => dk.play(),
    [a.block]: (el, e) => { let x = +el.dataset.a, y = +el.dataset.b; if (e?.shiftKey && T.sel) { x = Math.min(x, T.sel.from); y = Math.max(y, T.sel.to); } dk.select(x, y); },
    [a.bar]: (el, e) => { const k = +el.dataset.k; if (e?.shiftKey && T.sel) dk.select(Math.min(k * 16, T.sel.from), Math.max((k + 1) * 16, T.sel.to)); else dk.select(k * 16, (k + T.len) * 16); },
    [a.sec]: (el) => { const x = cfg.sections().find((y) => y.index === +el.dataset.i); if (x) dk.select(x.start * 16, (x.start + x.bars) * 16); },
    [a.len]: (el) => { T.len = +el.dataset.v; if (T.sel) dk.select(T.sel.from, T.sel.from + T.len * 16); else renderView(); },
    [a.quant]: (el) => { T.quant = el.dataset.v === 'bar' ? 'bar' : 'loop'; renderView(); },
    [a.clear]: () => dk.clear(),
    [a.save]: () => dk.saveLoop(),
    [a.launch]: (el) => dk.launch(+el.dataset.i),
    [a.del]: (el) => { const i = +el.dataset.i, lp = dk.loops()[i]; if (!lp) return; dk.saveLoops(dk.loops().filter((_, k) => k !== i)); renderView(); toastAct(t('Quitado «{n}».', { n: esc(lp.name) }), t('Deshacer'), () => { const arr = [...dk.loops()]; arr.splice(Math.min(i, arr.length), 0, lp); dk.saveLoops(arr); renderView(); }); },
    [a.ren]: (el) => {
      const i = +el.dataset.i, lp = dk.loops()[i]; if (!lp) return;
      modal(`<h2>${t('Nombre del loop')}</h2><input id="duo-loop-name" maxlength="60" value="${esc(lp.name)}" style="width:100%"><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-act="modal-close">${t('Cancelar')}</button><button class="btn primary" data-act="${a.ren}-ok" data-i="${i}">${t('Guardar')}</button></div>`);
      setTimeout(() => document.getElementById('duo-loop-name')?.select(), 30);
    },
    [a.ren + '-ok']: (el) => {
      const i = +el.dataset.i, v = (document.getElementById('duo-loop-name')?.value || '').trim(); closeModal();
      if (!v) return;
      dk.saveLoops(dk.loops().map((x, k) => (k === i ? { ...x, name: v } : x))); renderView();
    },
    [a.mute]: (el, e) => dk.mute(+el.dataset.i, e),
  });
  return dk;
}
// Teclado en 06 Canciones (las dos vistas): el de la vista que está abierta
const songDeck = () => (S.songMode === 'duo' ? DUO_DECK : SOLO_DECK);
document.addEventListener('keydown', (e) => {
  if (S.view !== 'songs' || document.querySelector('#modal.on,.busy')) return;
  const dk = songDeck(), T = dk.T, k = e.key.toLowerCase(), go = (f) => { e.preventDefault(); e.stopImmediatePropagation(); f(); };
  if ((e.ctrlKey || e.metaKey) && !e.altKey && k === 'z' && !isText(e.target)) { go(() => ACT[e.shiftKey ? 'mu-redo' : 'mu-undo']()); return; }
  if (keyOwned(e)) return;
  // - y + (o [ y ], que en un teclado español van con AltGr) acortan y alargan el trozo
  if (T.sel && ['-', '[', '+', '=', ']'].includes(e.key) && !e.metaKey) { go(() => dk.resize(['-', '['].includes(e.key) ? 0.5 : 2)); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Space') go(dk.play);
  else if (e.key === 'ArrowRight' && T.sel) go(() => dk.move(1)); else if (e.key === 'ArrowLeft' && T.sel) go(() => dk.move(-1));
  else if (k === 'g') go(dk.saveLoop);
  else if (e.key === 'Escape' && T.sel) go(dk.clear);
  else if (/^[1-9]$/.test(e.key) && dk.loops()[+e.key - 1]) go(() => dk.launch(+e.key - 1));
  else if (k === 'n') go(() => ACT['mu-new']()); else if (k === 'p') go(() => ACT['mu-pats']()); else if (k === 'e') go(() => ACT['mu-struct']()); else if (k === 'i') go(() => ACT['mu-more']());
}, true);

// ---------- v2.18 · el sample de cada pista, del pack ----------
// El kit del pack (el mismo que en 05 Patrones): ‹ › pasan al siguiente sample del mismo tipo, la lista tiene todos los
// del pack. Si suena en Circuit Rhythm, el cambio se manda al momento (CC 8); si suena aquí, se carga el sample.
const SND_FIT = [['kick'], ['clap', 'snare'], ['hat'], ['ohat', 'cymbal'], ['perc', 'tom'], ['bass'], ['synth', 'mloop'], ['atmos', 'fx', 'vox']];
const SND_KEY = (dev) => 'circuit-tools:sounds:' + dev;
const sndPackOk = () => S.pack && !isTracksPack(S.pack);
function sndOptions(tr) {
  if (!sndPackOk()) return [];
  return S.pack.slots.map((id, i) => [id, i]).filter(([id]) => id && S.byId[id]).map(([id, i]) => ({ v: i, name: `${i + 1} · ${S.pack.names[i] || S.byId[id].name}`, fit: SND_FIT[tr].includes(clsOf(S.byId[id]).cat) }));
}
function sndPicker(tr) {
  const opts = sndOptions(tr); if (!opts.length) return '';
  const cur = packKit()[tr], fit = opts.filter((o) => o.fit), rest = opts.filter((o) => !o.fit), opt = (o) => `<option value="${o.v}" ${cur === o.v ? 'selected' : ''}>${esc(o.name)}</option>`;
  return `<span class="snd"><button class="snd-b" data-act="snd-step" data-k="${tr}" data-d="-1" title="${t('El anterior del mismo tipo')}" aria-label="${t('Anterior')}">‹</button><select class="snd-sel" data-snd="${tr}" aria-label="${t('Sample')}">${cur == null ? `<option value="" selected>${t('sin sample')}</option>` : ''}${fit.length && rest.length ? `<optgroup label="${t('Del mismo tipo')}">${fit.map(opt).join('')}</optgroup><optgroup label="${t('Resto del pack')}">${rest.map(opt).join('')}</optgroup>` : opts.map(opt).join('')}</select><button class="snd-b" data-act="snd-step" data-k="${tr}" data-d="1" title="${t('El siguiente del mismo tipo')}" aria-label="${t('Siguiente')}">›</button></span>`;
}
async function sndSet(tr, slot) {
  if (!sndPackOk()) return;
  packKit()[tr] = slot; await savePack(S.pack);
  // lo que suena lo oye ya: en Circuit Rhythm por CC 8; aquí, el sample nuevo
  for (const dk of [SOLO_DECK, DUO_DECK]) {
    if (dk.T.playing !== 'notes') continue;
    const out = dk.T.player?.o?.outs?.rhythm; if (out) out.send([0xb0 | (S.set.channels[tr] - 1), 8, slot & 127]);
  }
  sndShare(); renderView();
}
function sndStep(tr, d) {
  const opts = sndOptions(tr); if (!opts.length) return;
  const cur = packKit()[tr], fit = opts.filter((o) => o.fit), list = fit.length > 1 ? fit : opts;
  const i = list.findIndex((o) => o.v === cur), j = i < 0 ? (d > 0 ? 0 : list.length - 1) : (i + d + list.length) % list.length;
  sndSet(tr, list[j].v);
}
Object.assign(ACT, { 'snd-step': (el) => sndStep(+el.dataset.k, +el.dataset.d) });
document.addEventListener('change', (e) => { const el = e.target; if (el.dataset?.snd != null && el.value !== '') sndSet(+el.dataset.snd, +el.value); });
// Lo que suena en cada pista, para que la herramienta de Circuit Tracks lo enseñe (y lo mande) en la canción de las dos
function sndShare() {
  if (!sndPackOk()) return;
  const kit = packKit(), name = (sl) => (sl != null && S.pack.slots[sl] && S.byId[S.pack.slots[sl]] ? S.pack.names[sl] || S.byId[S.pack.slots[sl]].name : '');
  const names = Object.fromEntries(DUO_LANES.filter((ln) => ln.dev === 'rhythm' && ln.kind === 'hit').map((ln) => [ln.id, name(kit[ln.t])]));
  const val = JSON.stringify({ names, kit });
  try { if (localStorage.getItem(SND_KEY('rhythm')) !== val) localStorage.setItem(SND_KEY('rhythm'), val); } catch { /* sin almacén común */ }
}
function sndOther() { try { return JSON.parse(localStorage.getItem(SND_KEY('tracks')) || 'null') || {}; } catch { return {}; } }

// ---------- v2.18 · con Circuit Tracks: que suene a la vez mientras escuchas un patrón o una canción ----------
// «Su patrón (reloj)»: Start y el reloj, y Circuit Tracks toca lo que tenga programado, a este tempo.
// «Patrón de su herramienta»: el patrón que tengas en Patrones de la herramienta de Circuit Tracks (en este navegador),
// nota a nota y en bucle. Empiezan a la vez y se paran a la vez.
const LINK = { player: null, data: null, ref: null };
const linkMode = () => (LINK_MODES.includes(S.set.link) ? S.set.link : 'off');
function linkData() {
  if (LINK.data === null) { try { LINK.data = linkClean(JSON.parse(localStorage.getItem(LINK_KEY('tracks')) || 'null')) || undefined; } catch { LINK.data = undefined; } }
  return LINK.data || null;
}
const linkPort = () => { const o = duoOuts(); return o.tracks && !o.same ? o.tracks : null; };
function linkStart({ start, tempo, length = Infinity, from = 0, quiet = false }) {
  linkStop(); LINK.ref = { start: start - from * (60000 / tempo / 4), tempo, length }; // aunque esté en «No»: así puede entrar luego, en fase
  const mode = linkMode(); if (mode === 'off') return;
  const port = linkPort(); if (!port) { if (!quiet) toast(t('No aparece Circuit Tracks: suena solo Circuit Rhythm. Conéctala por USB en 07 Equipo.'), 'warn', 4500); return; }
  LINK.player ||= newPlayer();
  const lead = start - performance.now();
  if (mode === 'clock') { LINK.player.play({ outs: { tracks: port }, mode: 'clock', tempo, from, to: length, lead }); return; }
  const d = linkData(); if (!d || !d.ev.length) { if (!quiet) toast(t('Aún no hay patrón en la herramienta de Circuit Tracks: ábrela en este navegador y genera uno en Patrones.'), 'warn', 4500); return; }
  for (const m of d.pre) port.send(m, Math.max(performance.now(), start - 30));
  LINK.player.play({ outs: { tracks: port }, mode: 'notes', tempo, swing: d.swing, from, to: length, lead, channels: { tracks: [...new Set(d.ev.map((e) => e.ch))] }, events: (x, y) => linkTile(linkData(), x, y, 'tracks') });
}
function linkStop() { if (LINK.player) LINK.player.stop(); LINK.ref = null; }
const linkExtend = () => { if (LINK.player?.playing) LINK.player.o.to = Infinity; if (LINK.ref) LINK.ref.length = Infinity; };
function linkRestart() {
  const r = LINK.ref; if (!r) return;
  const step = 60000 / r.tempo / 4, from = Math.ceil((performance.now() + 150 - r.start) / step / 16) * 16;
  if (from >= r.length) return;
  linkStart({ start: r.start + from * step, tempo: r.tempo, length: r.length, from });
}
function linkInfo() {
  const mode = linkMode(); if (mode === 'off') return '';
  if (!linkPort()) return t('No aparece Circuit Tracks: conéctala por USB.');
  if (mode === 'clock') return t('Circuit Tracks toca lo que tenga programado, a este tempo (con Clock Rx activado).');
  const d = linkData();
  return d ? t('«{n}» · {s} pasos · de la herramienta de Circuit Tracks', { n: esc(d.name || t('Patrón')), s: d.steps }) : t('Aún no hay patrón: abre la herramienta de Circuit Tracks en este navegador y genera uno en Patrones.');
}
function linkBox() {
  if (!S.midiOn) return '';
  const mode = linkMode(), b = (v, l) => `<button class="${mode === v ? 'on' : ''}" data-act="link-set" data-v="${v}" aria-pressed="${mode === v}">${l}</button>`;
  return `<div class="link-ctl"><span class="lbl">${t('Con Circuit Tracks')}</span><span class="seg">${b('off', t('No'))}${b('clock', t('Su patrón (reloj)'))}${b('pattern', t('Patrón de su herramienta'))}</span><span class="note" id="link-info">${linkInfo()}</span></div>`;
}
Object.assign(ACT, {
  'link-set': (el) => {
    const v = LINK_MODES.includes(el.dataset.v) ? el.dataset.v : 'off'; if (v === linkMode()) return;
    S.set.link = v; saveSettings();
    if (LINK.ref) { if (v === 'off') { const r = LINK.ref; linkStop(); LINK.ref = r; } else linkRestart(); }
    renderView();
  },
});
window.addEventListener('storage', (e) => {
  if (e.key !== LINK_KEY('tracks')) return;
  LINK.data = null; const el = document.getElementById('link-info'); if (el) el.innerHTML = linkInfo();
});
// El patrón de 05 Patrones de esta herramienta, para que la de Circuit Tracks lo toque en Circuit Rhythm
let linkLast = '';
function linkPublish() {
  if (!S.pat || (S.pack && isTracksPack(S.pack))) return;
  const p = curPat(), kit = packKit(), n = p.lanes[0].steps.length, ev = [];
  p.lanes.forEach((ln, tr) => {
    if (p.mute.includes(tr)) return;
    ln.steps.forEach((s, k) => { if (s && k < n) ev.push({ s: k, ch: S.set.channels[tr] - 1, n: ln.melodic ? noteFor(s.n || 0, ln.root ?? p.root, sampleMidiOf(kit[tr])) : 60, v: s.v, d: 0.5 }); });
  });
  const pre = S.pack ? kit.map((sl, tr) => (sl != null ? [0xb0 | (S.set.channels[tr] - 1), 8, sl & 127] : null)).filter(Boolean) : [];
  const body = { from: 'rhythm', name: patTitle(p), steps: n, tempo: S.pack?.bpm || S.set.bpm, swing: p.swing || 50, ev, pre };
  const key = JSON.stringify(body); if (key === linkLast) return; linkLast = key;
  try { localStorage.setItem(LINK_KEY('rhythm'), JSON.stringify({ ...body, at: Date.now() })); } catch { /* sin almacén común */ }
}

// ---------- v2.18 · Circuit Rhythm en el navegador: una «salida MIDI» que suena con los samples del pack ----------
// Para escuchar la canción, sus trozos y los loops sin la Circuit: recibe lo mismo que ella (CC 8 y notas por el canal
// de cada pista) y toca el sample preparado del slot de esa pista (48 kHz · mono), con la altura de la nota.
let AUDIO_OUT = null;
function audioOut() {
  if (AUDIO_OUT) return AUDIO_OUT;
  const ctx = Player.ensure(), master = ctx.createGain(), bq = (type, hz) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; return f; };
  const top = Math.min(20000, ctx.sampleRate / 2 - 100), lp = bq('lowpass', top), hp = bq('highpass', 10), tone = {}; master.connect(lp).connect(hp).connect(ctx.destination); // v3.0: el filtro general (CC 79) y el LP Filter de cada pista (CC 27)
  const glide = (f, hz, at) => f.frequency.setTargetAtTime(Math.max(10, Math.min(top, hz)), at, 0.012);
  const bufs = new Map(), last = [], slotOf = [];
  const load = async (slot) => {
    if (slot == null || bufs.has(slot) || !S.pack?.slots[slot]) return; bufs.set(slot, null);
    try { const r = await slotRenderedOf(S.pack, slot); const b = ctx.createBuffer(1, r.data.length, 48000); b.copyToChannel(r.data, 0); bufs.set(slot, b); } catch { bufs.delete(slot); }
  };
  const trackOf = (ch) => S.set.channels.findIndex((c) => c - 1 === ch);
  AUDIO_OUT = {
    id: 'browser', name: t('este ordenador'), state: 'connected', clear() {},
    async preload(slots) { await Promise.all(slots.map(load)); },
    reset() { bufs.clear(); slotOf.length = 0; },
    send(bytes, at = performance.now()) {
      if (bytes[0] >= 0xf0) return; // reloj y transporte: aquí no hacen falta
      const when = Math.max(ctx.currentTime, ctx.currentTime + (at - performance.now()) / 1000);
      if (bytes[0] === 0xbf && bytes[1] === 79) { const x = rsMasterHz(bytes[2]); glide(lp, x.type === 'lp' ? x.hz : top, when); glide(hp, x.type === 'hp' ? x.hz : 10, when); return; }
      const st = bytes[0] & 0xf0, tr = trackOf(bytes[0] & 15); if (tr < 0) return;
      if (st === 0xb0 && bytes[1] === 27) { if (!tone[tr]) { tone[tr] = bq('lowpass', top); tone[tr].connect(master); } glide(tone[tr], rsLpfHz(bytes[2]), when); return; }
      if (st === 0xb0 && bytes[1] === 8) { slotOf[tr] = bytes[2]; load(bytes[2]); return; }
      if (st === 0xb0 && bytes[1] === 123) { if (last[tr]) try { last[tr].stop(when); } catch { /* ya parado */ } last[tr] = null; return; }
      if (st !== 0x90 || !bytes[2]) return;
      const b = bufs.get(slotOf[tr] ?? packKit()[tr]); if (!b) return;
      if (last[tr]) try { last[tr].stop(when); } catch { /* ya parado */ }
      const src = ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = Math.pow(2, (bytes[1] - 60) / 12);
      const g = ctx.createGain(); g.gain.value = 0.75 * Math.pow(bytes[2] / 127, 1.4); src.connect(g).connect(tone[tr] || master); src.start(when); last[tr] = src;
    },
  };
  return AUDIO_OUT;
}

const audioLat = () => { const c = Player.ensure(); return (c.outputLatency || c.baseLatency || 0) * 1000; };
// ---------- canción de Circuit Rhythm: trozos, loops y dónde suena ----------
const SOLO = { cache: null };
// { fam, tl, ev, blocks }: la familia de patrones, el plan de escenas, los eventos y los trozos que se ven
function soloCur() {
  const old = songOld(), s = old ? S.song : songSt(), kit = packKit(), flip = flipSlots();
  const key = JSON.stringify([old ? [s.strategy, s.seed, s.sections, s.steps, s.root] : { ...s, from: 0, tempo: 0, swing: 0, move: 0, mv: 0 }, kit, flip, S.pack?.id]);
  if (SOLO.cache?.key === key && SOLO.cache.old === (old ? s.fam : null)) return SOLO.cache;
  const fam = old ? s.fam : rsFamily(s, { flip }), tl = old ? timeline(s.fam, s.sections) : rsPlan(s), midi = kit.map(sampleMidiOf), N = fam.steps;
  const ev = songEvents(fam, tl).map((e) => { const root = fam.roots?.[e.t] ?? fam.root, mel = e.t === 5 || e.t === 6; return { s: e.step, l: e.t, v: e.v, d: 0.5, ...(mel ? { n: noteFor(e.n || 0, root, midi[e.t]), abs: root + (e.n || 0) } : {}), ...(e.sl != null ? { sl: e.sl } : {}), ...(e.p != null ? { p: e.p } : {}) }; });
  const blocks = [];
  for (const sc of tl.scenes) sc.tracks.forEach((tr, l) => {
    const st = sc.start * 16, len = sc.bars * 16;
    if (tr.clock) { if (tr.tag != null) blocks.push({ l, slot: tr.tag, s: st, len }); return; }
    if (tr.key === 'off' || !tr.slots?.length) return;
    for (let o = 0, ci = 0; o < len; o += N, ci++) { const slot = tr.slots[ci % tr.slots.length]; if ((fam.tracks[l][slot] || []).some(Boolean)) blocks.push({ l, slot, k: fam.duo?.roles?.[RS_LANE[l]]?.[slot] ?? slot, s: st + o, len: Math.min(N, len - o) }); }
  });
  return (SOLO.cache = { key, old: old ? s.fam : null, fam, tl, ev, blocks });
}
function soloEv(a, b, mutes) {
  const ev = soloCur().ev; let lo = 0, hi = ev.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ev[m].s < a) lo = m + 1; else hi = m; }
  const out = []; for (let i = lo; i < ev.length && ev[i].s < b; i++) if (!(mutes && mutes.has(ev[i].l))) out.push(ev[i]);
  return out;
}
const soloCtl = (m) => ({ s: m.s, l: -1, dev: 'rhythm', msg: m.msg });
const soloMoves = (a, b) => (songOld() ? [] : rsMoves(soloCur().tl, songSt(), a, b, S.set.channels).map(soloCtl));
// Dónde suena: en Circuit Rhythm si está conectada (o si lo eliges), si no en este ordenador con los samples del pack
const soloWhere = () => { const port = duoOuts().rhythm; return S.set.songOut === 'browser' || !port ? 'browser' : 'device'; };
function soloMini(lp) {
  const seen = new Set(), rects = [];
  for (const e of lp.ev) { const x = Math.floor((e.s / lp.len) * 64), k = e.l + ':' + x; if (seen.has(k)) continue; seen.add(k); rects.push(`<rect x="${x}" y="${e.l * 2}" width="1" height="1.4" class="${e.l === 5 || e.l === 6 ? 's' : 'r'}"/>`); }
  return `<svg class="duo-mini" viewBox="0 0 64 16" preserveAspectRatio="none" aria-hidden="true">${rects.join('')}</svg>`;
}
async function soloPrepare(o) {
  const out = o.outs.rhythm, kit = packKit();
  if (out === AUDIO_OUT) { await out.preload([...kit, ...(flipSlots() || [])].filter((x) => x != null)); return; }
  kit.forEach((sl, tr) => { if (sl != null) out.send([0xb0 | (S.set.channels[tr] - 1), 8, sl & 127]); });
}
const songFlip = () => (songOld() ? S.song.flip : songSt().flip) && flipSlots();
const SOLO_DECK = makeDeck({
  acts: { play: 'sg-play', block: 'sg-block', bar: 'sg-bar', sec: 'sg-sec', len: 'sg-len', quant: 'sg-quant', clear: 'sg-clear', save: 'sg-save-loop', launch: 'sg-launch', del: 'sg-loop-del', ren: 'sg-loop-ren', mute: 'sg-mute' },
  ids: { line: 'sg-line', pos: 'sg-pos' },
  total: () => soloCur().tl.bars * 16,
  sections: () => soloCur().tl.sections,
  secSmall: (x) => `${sceneRange(soloCur().tl, x)} · ${x.bars}`,
  laneIds: () => LANE_NAME.map((_, i) => i),
  songEv: (a, b, mutes) => [...soloMoves(a, b), ...soloEv(a, b, mutes)],
  neutral: () => (songOld() ? [] : rsNeutral(songSt(), S.set.channels).map((msg) => soloCtl({ s: 0, msg }))),
  moveLine: (bars) => { if (songOld()) return ''; const s = songSt(); return s.mv.master ? moveLine(soloCur().tl.sections, bars, s.move) : ''; },
  midi: (e) => { const ch = S.set.channels[e.l] - 1, flip = e.l === 4 && songFlip(); return { ...e, dev: 'rhythm', ch, n: e.n ?? 60, d: 0.5, ...(flip ? { pre: [[0xb0 | ch, 8, (e.sl ?? packKit()[4] ?? 0) & 127]] } : {}) }; },
  outs: () => {
    if (soloWhere() === 'device') return { outs: { rhythm: duoOuts().rhythm } };
    if (!packKit().some((x) => x != null)) return { outs: {}, blocked: t('El kit no tiene samples: elige uno por pista en 05 Patrones o crea un pack.') };
    return { outs: { rhythm: audioOut() } };
  },
  channels: () => ({ rhythm: S.set.channels.map((c) => c - 1) }),
  tempo: () => songBpm(),
  swing: () => songSwing(),
  prepare: soloPrepare,
  stopOthers: () => { DUO_DECK.stop(); if (S.patPlaying) patStop(); },
  onStart: (r) => { S.songPlaying = true; linkStart(soloWhere() === 'browser' ? { ...r, start: r.start + audioLat() } : r); }, // lo de aquí suena con el retraso de la tarjeta de sonido
  onStop: () => { S.songPlaying = false; linkStop(); },
  onExtend: linkExtend,
  loadLoops: () => S._songLoops || [],
  saveLoops: (arr) => { S._songLoops = arr; S.lib.kvSet('songLoops', arr); },
  snapshot: (from, to, mutes) => ({ len: to - from, ev: soloEv(from, to, mutes).map(({ abs, ...e }) => ({ ...e, s: e.s - from })) }),
  autoName: (sel) => { const tl = soloCur().tl, L = SEC_LABEL(), sec = tl.sections.find((x) => sel.from >= x.start * 16 && sel.from < (x.start + x.bars) * 16); return `${sec ? L[sec.id] || sec.id : 'Loop'} · ${sel.to - sel.from <= 16 ? t('c. {a}', { a: sel.from / 16 + 1 }) : t('c. {a}–{b}', { a: sel.from / 16 + 1, b: sel.to / 16 })}`; },
  mini: soloMini,
  get here() { return soloWhere() === 'device' ? t('en Circuit Rhythm') : t('en este ordenador'); },
  shared: '',
});
function stopSong() { SOLO_DECK.stop(); S.songPlaying = false; }
// El compositor de esta vista (app_compose.js). from: con qué canción guardada se corresponde
const SOLO_CP = makeComposer({
  id: 'solo', st: songSt, put: putSong, old: songOld, deck: () => SOLO_DECK,
  snap: () => JSON.parse(JSON.stringify(S.song || songSt())), restore: (x) => { S.song = rsStored(JSON.parse(JSON.stringify(x))); SOLO.cache = null; saveSong(); },
  from: (id) => { if (id !== undefined && S.song) { S.song.from = id; saveSong(); } return S.song?.from ?? null; },
  fam: () => (songOld() ? rsFamily(songSt()) : soloCur().fam).duo, plan: () => soloCur().tl, total: () => soloCur().tl.bars * 16,
  rows: () => [[4, 'Kick', t('Pista {n}', { n: 1 }), 'kick'], [5, 'Clap', t('Pista {n}', { n: 2 }), 'clap'], [6, 'Hats', t('Pistas {n}', { n: '3–4' }), 'hat'], [7, 'Perc', t('Pista {n}', { n: 5 }), 'perc'], [0, 'Bass', t('Pista {n}', { n: 6 }), 'bass'], [1, 'Synth', t('Pista {n}', { n: 7 }), 'synth']],
  tabs: () => [[['bass', 'Bass'], ['lead', 'Synth']], [['drums', t('Batería')], ['kick', 'Kick'], ['clap', 'Clap'], ['hat', 'Hats'], ['perc', 'Perc']]],
  name: () => (songOld() ? `${songInfo().struct} · ${S.song.style} ${S.song.seed}` : `${songInfo().kind} · ${chords(songSt(), [...new Set(soloCur().fam.idea.H)].slice(0, 4))} · ${songBpm()}`),
  own: (k, v, s) => (k === 'oct' ? { ...s, oct: +v } : k === 'flip' ? { ...s, flip: !!v } : k === 'mvmaster' || k === 'mvtone' ? { ...s, mv: { ...s.mv, [k.slice(2)]: !!v } } : null),
});

function renderSong(v) {
  if (S.songMode === 'duo') { renderDuo(v); return; } // v2.15: canción con Circuit Tracks
  if (tracksKitGuard(v)) { v.insertAdjacentHTML('afterbegin', duoModeBar()); return; } // v2.14
  const old = songOld(), s = old ? S.song : songSt(), { fam, tl, blocks } = soloCur(), dk = SOLO_DECK, C = SOLO_CP, info = songInfo(), L = SEC_LABEL();
  const songsIn = S.pack?.songs ? Object.keys(S.pack.songs).map(Number) : [];
  const occupied = new Set([...(S.pack?.extra?.projects || []).map((p) => p.i), ...songsIn]);
  const port = duoOuts().rhythm, where = soloWhere(), live = where === 'device' || packKit().some((x) => x != null), packBpm = S.pack?.bpm;
  sndShare();
  const byLane = new Map(); for (const x of blocks) (byLane.get(x.l) || byLane.set(x.l, []).get(x.l)).push(x);
  const lanes = LANE_NAME.map((nm, tr) => {
    const l = RS_LANE[tr], locked = !old && !!s.frozen[l], color = catVar(LANE_CAT[tr]), fx = tr === 7;
    const lock = old || fx ? '<span></span>' : `<button class="lock ${locked ? 'on' : ''}" data-act="mu-lock" data-i="${l}" title="${t('Conservar los patrones de esta pista')}" aria-pressed="${locked}">${locked ? LOCK_ON : LOCK_OFF}</button>`;
    const dice = old || fx ? '<span></span>' : `<button class="duo-dice" data-act="mu-dice" data-i="${l}" title="${t('Otro patrón (solo esta pista)')}" aria-label="${t('Otro patrón (solo esta pista)')}" ${locked ? 'disabled' : ''}>↻</button>`;
    return `<div class="${dk.laneCls(tr, false)}"><span class="lanehd duo-hd solo-hd">${lock}${dk.nameBtn(tr, `${tr + 1} ${nm}`, color)}${old ? '<span></span>' : C.figBtn(RS_IDS[tr], l) || '<span></span>'}${dice}${sndPicker(tr) || `<small>${t('sin sample')}</small>`}</span>${dk.cells(byLane.get(tr), color, nm)}</div>`;
  });
  const ctl = old ? `<section class="panel sg-ctl"><h2>${t('Canción de antes')}</h2><p class="note">${t('Guarda sus patrones y su estructura. Puedes escucharla, sacar loops, exportarla o guardarla en «Mis canciones».')}</p></section>` : `<section class="panel sg-ctl">
    ${C.material({ figs: [['bass', 0, 'Bass'], ['lead', 1, 'Synth']], more: `<label class="lab">${t('Octava del bajo')}<select data-mu="oct">${[2, 1, 0, -1, -2].map((n) => opt(n, n > 0 ? '+' + n : n, s.oct)).join('')}</select></label>` })}
    ${packBpm && packBpm !== s.tempo ? `<p class="note">${t('El pack va a {n} BPM.', { n: packBpm })} <button class="btn small" data-act="sg-packbpm">${t('Usar ese tempo')}</button></p>` : ''}
    <label class="inl chk"><input type="checkbox" data-mu="flip" ${s.flip ? 'checked' : ''}> ${t('Sample flip: varios sonidos en la percusión (página 4)')}</label>
    <h2 class="sg-h">${t('Movimiento')}</h2>
    <label class="inl chk"><input type="checkbox" data-mu="mvmaster" ${s.mv.master ? 'checked' : ''}> ${t('El filtro general abre en los breaks y quita graves en las subidas')}</label>
    <label class="inl chk"><input type="checkbox" data-mu="mvtone" ${s.mv.tone ? 'checked' : ''}> ${t('El LP Filter de Bass y Synth sigue la energía')}</label>
    ${s.mv.master || s.mv.tone ? `<label class="lab">${t('Cantidad')} <b class="mono">${Math.round(s.move * 100)} %</b><input type="range" data-mu="move" min="0" max="1" step="0.05" value="${s.move}"></label>` : ''}
    <h2 class="sg-h">${t('Estructura')}</h2>${C.structs()}
    <h3>${t('Para que funcione')}</h3><ul class="tips">${[...info.tips, ...GENERAL_TIPS()].map((x) => `<li>${x}</li>`).join('')}</ul></section>`;
  v.innerHTML = `${duoModeBar()}${C.kinds()}<div class="songw duo">
  ${ctl}
  <div class="duo-main">
  <section class="panel arr">
    <div class="duo-outs"><span class="lbl">${t('Suena en')}</span><span class="seg"><button class="${where === 'device' ? 'on' : ''}" data-act="sg-out" data-v="device" aria-pressed="${where === 'device'}" ${port ? '' : 'disabled'}>Circuit Rhythm</button><button class="${where === 'browser' ? 'on' : ''}" data-act="sg-out" data-v="browser" aria-pressed="${where === 'browser'}">${t('este ordenador')}</button></span>${port ? '' : S.midiOn ? `<span class="note">${t('No aparece Circuit Rhythm: suena aquí, con los samples del pack.')}</span>` : `<button class="btn small" data-act="midi-connect">${t('Conectar Circuit Rhythm')}</button>`}</div>
    ${linkBox()}
    ${C.bar(live)}
    <div class="row"><h2 class="grow" style="margin:0">${t('Arreglo')} · ${info.struct}</h2><span class="muted">${t('{b} compases · {m} min a {bpm} BPM', { b: tl.bars, m: nf((tl.bars * 4) / songBpm(), 1), bpm: songBpm() })} · ${t('{n} escenas', { n: tl.scenes.length })}</span></div>
    ${old ? '' : C.chordLine()}
    <div class="arrgrid duo-grid solo-grid">
      ${dk.heads(L)}
      ${lanes.join('')}
      ${dk.overlay()}
    </div>
    ${old ? '' : C.editor()}
    ${dk.loopbar()}
    ${planWarn(tl, L)}
    <p class="note duo-legend">${t('<b>L</b> ligero · <b>A</b> groove · <b>A′</b> remate · <b>F</b> fill · <b>B</b> groove B · <b>↗</b> build. Clic en el nombre de una pista: silenciarla (Mayús+clic: solo).')} ${old ? '' : t('La pista 8 toca una vez por escena y marca cuánto dura.')}</p>
  </section>
  ${old ? '' : C.ideasBox(`<button class="btn" data-act="sg-topat" title="${t('Abre el groove en 05 Patrones para cambiar sus notas, y lo devuelve a la canción')}">${t('Editar notas')}</button>`)}
  ${dk.loopsBox()}
  ${songsBox()}
  <section class="panel"><h2>${t('Llevarla al equipo')}</h2>
    <div class="duo-dev3">
    <div><h3>${t('Proyecto dentro del pack')}</h3>
    <p class="note" style="margin-top:0">${t('Escribe la canción como proyecto de Circuit Rhythm: 8 patrones por pista, {n} escenas (las secciones largas son varias escenas iguales seguidas) y la cadena de escenas en orden. Viaja en el .circuitrhythmpack (04 Packs → Para Components).', { n: tl.scenes.length })}</p>
    ${S.pack ? `<div class="row"><label class="inl">${t('Proyecto')} <select id="sg-slot">${[...Array(64).keys()].map((i) => `<option value="${i}" ${(S._songSlot ?? 1) === i ? 'selected' : ''}>${i + 1}${occupied.has(i) ? ' ●' : ''}</option>`).join('')}</select></label><button class="btn" data-act="sg-topack">${t('Guardar en «{p}»', { p: esc(S.pack.name) })}</button></div>
      ${!old && s.move > 0 && s.mv.tone ? `<p class="note">${t('El proyecto lleva el LP Filter de Bass y Synth, más cerrado en intros y breaks. El filtro general no cabe en un proyecto: muévelo tú o escúchala desde aquí.')}</p>` : ''}
      ${songsIn.length ? `<p class="note">${t('Canciones en este pack: proyectos {l}.', { l: songsIn.map((i) => i + 1).join(', ') })} <button class="btn small ghost" data-act="sg-clearpack">${t('Quitarlas')}</button></p>` : ''}` : `<p class="muted">${t('Crea un pack en 04 Packs: el kit de la canción sale de sus slots.')}</p>`}</div>
    <div><h3>${t('Para Ableton u otro DAW')}</h3>
    <div class="row"><select id="sg-midmode"><option value="rhythm">${t('.mid: canales de Circuit Rhythm')}</option><option value="drumrack">${t('.mid: Drum Rack (canal 10)')}</option></select><button class="btn" data-act="sg-mid">${t('Exportar .mid')}</button></div>
    <div class="row" style="margin-top:8px"><button class="btn" data-act="sg-audio">${t('Audio de la canción (WAV)')}</button><label class="inl"><input type="checkbox" id="sg-stems"> ${t('con pistas separadas')}</label></div>
    <p class="note">${t('El audio se calcula con tus samples preparados (sin los efectos ni el mezclador de Circuit Rhythm): sirve de maqueta o de base para producir. Va en un ZIP con el .mid y la hoja de ruta.')}</p></div>
    <div><h3>${t('Hoja de ruta')}</h3>
    <table class="t rm"><tr class="muted"><td>${t('Esc.')}</td><td>${t('Sección')}</td><td>${t('Comp.')}</td><td>${t('Pistas')}</td></tr>${roadmap(fam, tl, L, songBpm()).map((r) => `<tr class="${r.same ? 'dup' : ''}"><td class="mono">${r.scene}</td><td>${r.same ? `<span class="muted">= ${r.same}</span>` : esc(r.label)}${r.of > 1 && !r.same ? ` <span class="muted mono">×${r.of}</span>` : ''}${r.end ? ` <span class="muted" title="${t('Última escena de la sección: el groove remata con A’ y fill')}">· ${t('remate')}</span>` : ''}</td><td class="mono">${r.bars}</td><td class="mono muted">${r.tracks}</td></tr>`).join('')}</table>
    <p class="note">${t('Más repetición, como en la pista: en cada sección el groove repite A y las escenas del medio tocan solo A; la última escena remata con A’ (un cambio sutil en el último tiempo) y el fill.')}</p>
    ${tl.timers ? `<p class="note">${t('Las pistas en silencio tocan el patrón 8, vacío y alargado ({b} compases): marca cuánto dura cada escena aunque las demás cadenas sean más cortas.', { b: [...new Set(tl.timers)].sort((a, b) => a - b).join(' / ') })}</p>` : ''}
    ${tl.clock != null ? `<p class="note">${t('La pista 8 usa patrones alargados de 8 o 4 compases: marcan cuánto dura cada escena y, en drops, breaks y builds, tocan su sample al empezar.')}</p>` : ''}
    <button class="btn small" data-act="sg-sheet" style="margin-top:6px">${t('Descargar hoja de ruta')}</button></div>
    </div>
  </section>
  </div></div>`;
}

// ---------- v3.0 · 05 Patrones con el motor común: un patrón es el groove A de una canción ----------
// S.pat = { name, lanes (8 pistas con sus pasos), root, swing, mute, st (el estado del que sale; core/rsong.js) }. Un patrón de
// antes (sin st) se queda como está hasta que pidas otro. Cambiar un ajuste solo cambia las pistas a las que afecta.
const patStored = (p) => (p?.st ? { ...p, st: rsStored(p.st) } : p);
const patSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function patGen(st) { const g = rsPattern({ ...st, prob: false }, {}); return g; }
function patSt() {
  const p = curPat(); if (p.st) return p.st;
  const k = OLD_KIND[p.opts?.style] || 'hypnotic'; return rsState({ kind: k, seed: p.opts?.seed || 1, root: (((p.root ?? 33) % 12) + 12) % 12, scale: KINDS[k].scales[0], tempo: KINDS[k].tempo, steps: p.lanes[0].steps.length === 32 ? 32 : 16 });
}
function curPat() {
  if (!S.pat) { const st = rsState({ seed: 1 + Math.floor(Math.random() * 900), tempo: KINDS.hypnotic.tempo }), g = patGen(st); S.pat = { name: '', st, root: g.root, lanes: g.lanes, swing: 50, mute: [] }; }
  return S.pat;
}
function patPut(st) {
  const p = curPat(), s = rsState(st), was = p.st ? patGen(p.st) : null, g = patGen(s), n = s.steps;
  const lanes = g.lanes.map((ln, i) => { const now = p.lanes[i]; return was && now.steps.length === n && patSame(was.lanes[i].steps, ln.steps) ? { ...now, role: ln.role, melodic: ln.melodic, root: ln.root } : ln; });
  S.pat = { ...p, st: s, opts: undefined, root: g.root, lanes }; savePat();
}
const patTitle = (p = curPat()) => p.name || (p.st ? `${t(KINDS[p.st.kind].label)} ${p.st.seed}` : `${p.opts?.style || ''} ${p.opts?.seed || ''}`.trim());
// Las pistas tocadas a mano (distintas de lo que sale del motor), como pistas fijas de una canción
function patHand() {
  const p = curPat(), st = patSt(), g = patGen(st), out = {};
  for (let i = 0; i < 7; i++) if (!patSame(g.lanes[i].steps, p.lanes[i].steps)) out[RS_LANE[i]] = rsLaneFrom(g.fam, i, p.lanes[i].steps, p.lanes[i].root ?? p.root);
  return out;
}
const PAT_STOP = { T: { sel: null, playing: null }, stop() {}, cfg: { outs: () => ({ blocked: true }) } };
const PAT_CP = makeComposer({
  id: 'pat', st: patSt, put: patPut, old: () => false, deck: () => PAT_STOP, from: () => null,
  snap: () => JSON.parse(JSON.stringify(curPat())), restore: (x) => { S.pat = patStored(JSON.parse(JSON.stringify(x))); savePat(); },
  fam: () => patGen(patSt()).fam.duo, plan: () => ({ sections: [] }), total: () => Infinity, tabs: () => SOLO_CP.cfg.tabs(), name: patTitle,
  own: (k, v, s) => (k === 'oct' ? { ...s, oct: +v } : null),
  audition: () => { if (!S.patPlaying && packKit().some((x) => x != null)) patPreview(); },
});
Object.assign(ACT, {
  'pt-lock': (el) => { const i = +el.dataset.i, l = RS_LANE[i], p = curPat(), st = patSt(); PAT_CP.push(); const fr = { ...st.frozen }; if (fr[l]) delete fr[l]; else fr[l] = rsLaneFrom(patGen(st).fam, i, p.lanes[i].steps, p.lanes[i].root ?? p.root); S.pat = { ...p, st: rsState({ ...st, frozen: fr }) }; savePat(); renderView(); },
  // de aquí a la canción: las pistas hechas a mano van fijas (con su candado)
  'pt-song': () => {
    const hand = patHand(), back = curPat().song && S.song?.eng === 2, st = patSt(); SOLO_CP.push(); stopSong();
    if (back) putSong({ ...S.song, frozen: { ...S.song.frozen, ...hand } }); else { putSong({ ...songFresh(), ...st, tempo: S.pack?.bpm || S.set.bpm, swing: curPat().swing || 50, fix: { tempo: true, swing: true, scale: true }, strategy: KINDS[st.kind].strat[0], sections: null, frozen: { ...st.frozen, ...hand }, from: null }); SOLO_DECK.T.sel = null; }
    const p = curPat(); delete p.song; savePat(); S.songMode = 'solo'; S.lib.kvSet('songMode', 'solo'); go('songs');
    toast(back ? t('Cambios puestos en la canción. Las pistas que has tocado llevan candado; Ctrl Z los quita.') : t('Canción hecha con este patrón. Las pistas hechas a mano llevan candado.'));
  },
  // y al revés: el groove de la canción, para cambiar sus notas
  'sg-topat': () => { const s = songSt(), g = patGen(s); PAT_CP.push(); stopSong(); S.pat = { name: '', st: rsState({ ...s, from: undefined }), root: g.root, lanes: g.lanes, swing: s.swing, mute: [], song: true }; savePat(); go('patterns'); },
});
document.addEventListener('keydown', (e) => {
  if (S.view !== 'patterns' || document.querySelector('#modal.on,.busy')) return;
  const k = e.key.toLowerCase(), go2 = (f) => { e.preventDefault(); e.stopImmediatePropagation(); f(); };
  if ((e.ctrlKey || e.metaKey) && !e.altKey && k === 'z' && !isText(e.target)) { go2(() => ACT[e.shiftKey ? 'mu-redo' : 'mu-undo']()); return; }
  if (keyOwned(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Space') go2(() => patPreview()); else if (k === 'n') go2(() => ACT['mu-new']()); else if (k === 'i') go2(() => ACT['mu-more']());
}, true);

const LOCK_ON = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="1"/><path d="M8 11V7a4 4 0 018 0v4"/></svg>';
const LOCK_OFF = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="1"/><path d="M8 11V7a4 4 0 017.5-2"/></svg>';
// Forma de energía: tramos planos unidos por rampas cortas, en unidades de compás
function shapePath(sections, w, h, pad = 2) {
  const total = sections.reduce((a, x) => a + x.bars, 0) || 1, k = w / total, ramp = Math.min(1.5, total / 80);
  const y = (e) => (pad + (1 - e) * (h - 2 * pad)).toFixed(2);
  let x = 0, d = '';
  sections.forEach((sc, i) => {
    const x0 = x * k, x1 = (x + sc.bars) * k;
    d += (i ? ` L${(x0 + ramp * k).toFixed(2)} ${y(sc.energy)}` : `M0 ${y(sc.energy)}`) + ` L${(x1 - (i < sections.length - 1 ? ramp * k : 0)).toFixed(2)} ${y(sc.energy)}`;
    x += sc.bars;
  });
  return { line: d, area: `${d} L${w} ${h} L0 ${h} Z` };
}

// Escenas que ocupa una sección («esc. 3–6»)
function sceneRange(tl, x) {
  const sc = tl.scenes.filter((y) => y.sec === x.index); if (!sc.length) return '—';
  return sc.length === 1 ? t('esc. {n}', { n: sc[0].n }) : t('esc. {a}–{b}', { a: sc[0].n, b: sc[sc.length - 1].n });
}
// Avisos del plan: secciones que cambian de largo para encajar o que no caben en 16 escenas
function planWarn(tl, L) {
  const out = [];
  if (tl.changed.length) out.push(t('Para que Circuit Rhythm lo toque tal cual: {l}.', { l: tl.changed.map((x) => `${esc(L[x.id] || x.id)} ${x.from} → ${x.to} ${t('comp.')}`).join(', ') }));
  if (tl.cut.length) out.push(t('No caben en 16 escenas y se quedan fuera: {l}. Prueba otra estructura (E).', { l: tl.cut.map((x) => esc(L[x] || x)).join(', ') }));
  return out.length ? `<p class="note warnline">${out.join(' ')}</p>` : '';
}

function songKit() { const kit = packKit(); return { kit, midi: kit.map(sampleMidiOf) }; }
function allSlotsOf(ev, kit) { const set = new Set(kit.filter((x) => x != null)); for (const e of ev) if (e.sl != null) set.add(e.sl); return [...set]; }
async function renderSongAudio(withStems) {
  const old = songOld(), { fam, tl } = soloCur(), { kit, midi } = songKit(), st = old ? null : songSt(), amt = st?.move || 0;
  const stepSec = 60 / songBpm() / 4;
  const len = Math.ceil((tl.bars * 16 * stepSec + 4) * 48000);
  const busy = startBusy(t('Calculando el audio de la canción'), withStems ? 9 : 1);
  const files = [];
  try {
    const evAll = songEvents(fam, tl);
    const data = new Map();
    for (const sl of allSlotsOf(evAll, kit)) {
      const id = S.pack?.slots[sl]; const sm = id && S.byId[id];
      if (sm) try { data.set(sl, (await slotRenderedOf(S.pack, sl)).data); } catch {}
    }
    if (!data.size) { toast(t('El kit no tiene samples: elige uno por pista en 05 Patrones o crea un pack.'), 'warn'); return null; }
    const raw = async (onlyTrack) => { await yieldUI(); return mixEvents(evAll, (sl) => data.get(sl), { kit, midi, root: fam.root, roots: fam.roots, stepSec, swing: songSwing(), len, onlyTrack }); };
    // v3.0: con su movimiento, como al escucharla: el LP Filter de Bass y Synth y el filtro general
    const secs = tl.sections, stepAt = (i) => Math.floor(i / 48000 / stepSec), tone = amt > 0 && st.mv.tone, sweep = amt > 0 && st.mv.master;
    const toned = async (tr) => { const x = await raw(tr); return tone ? rsFilter(x, 48000, (i) => ({ type: 'lp', hz: rsLpfHz(rsTone(muLift(secs, stepAt(i)), amt)) })) : x; };
    const out = (x) => (sweep ? rsFilter(x, 48000, (i) => rsMasterHz(muSweep(secs, stepAt(i), amt))) : x);
    const all = async () => { if (!tone) return raw(null); const x = await raw(new Set([0, 1, 2, 3, 4, 7])); for (const tr of [5, 6]) { const y = await toned(tr); for (let i = 0; i < x.length; i++) x[i] += y[i]; } return x; };
    busy.step(0, t('mezcla'));
    const mix = out(await all());
    let pk = 0; for (let i = 0; i < mix.length; i++) pk = Math.max(pk, Math.abs(mix[i]));
    const gain = pk > 0 ? Math.pow(10, -1 / 20) / pk : 1; // −1 dBFS, la misma ganancia para todo
    const norm = (x) => { const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = x[i] * gain; return y; };
    const name = songTitle();
    files.push({ name: `${name}/${name} (mix).wav`, data: encodeWav16(quantize16(norm(mix)), 48000) });
    if (withStems) for (let tr = 0; tr < 8; tr++) {
      if (busy.cancel) break;
      busy.step(tr + 1, LANE_NAME[tr]);
      const x = out(tr === 5 || tr === 6 ? await toned(tr) : await raw(tr));
      if (!x.some((v) => v !== 0)) continue;
      files.push({ name: `${name}/stems/${tr + 1} ${LANE_NAME[tr].replace('/', '-')}.wav`, data: encodeWav16(quantize16(norm(x)), 48000) });
    }
    files.push({ name: `${name}/${name}.mid`, data: songMidi() });
    files.push({ name: `${name}/${t('hoja de ruta')}.txt`, data: sheetText() });
    return { name, zip: await zipWrite(files, { compress: false }) };
  } finally { busy.done(); }
}

// ---------- .mid de la canción y hoja de ruta ----------
function songMidi(mode = 'rhythm') {
  const { ev, tl } = soloCur();
  return rsToMidi(ev.map((e) => ({ ...e, n: e.n ?? 60 })), tl, { tempo: songBpm(), swing: songSwing(), names: LANE_NAME, sectionNames: SEC_LABEL(), title: songTitle(), channels: S.set.channels, drumRack: mode === 'drumrack', moves: songOld() ? [] : rsMoves(tl, songSt(), 0, tl.bars * 16, S.set.channels) });
}
function sheetText() {
  const { fam, tl } = soloCur(), L = SEC_LABEL(), i = songInfo();
  const rows = roadmap(fam, tl, L, songBpm());
  const head = [`${i.struct} · ${i.kind} · ${t('semilla')} ${S.song.seed} · ${songBpm()} BPM · ${t('{b} compases', { b: tl.bars })} · ${t('{n} escenas', { n: tl.scenes.length })}`, '',
    t('La canción ya va escrita en el proyecto: esto es para entenderla o rehacerla a mano.'),
    t('Escena · sección · compases · segundos · cadena de patrones de cada pista (K C H O P B S F; ⏱ = patrón alargado que marca cuánto dura la escena)'), ''];
  const body = rows.map((r) => `${String(r.scene).padStart(2)} · ${(r.same ? '= ' + r.same + ' (Duplicate)' : r.label).padEnd(20)} · ${String(r.bars).padStart(2)} ${t('comp.')} · ${String(r.sec).padStart(3)} s · ${r.chains.map((c) => (c || '·').padEnd(4)).join(' ')}`);
  const warn = tl.changed.length || tl.cut.length ? ['', ...[tl.changed.length ? t('Para que Circuit Rhythm lo toque tal cual: {l}.', { l: tl.changed.map((x) => `${L[x.id] || x.id} ${x.from} → ${x.to}`).join(', ') }) : '', tl.cut.length ? t('No caben en 16 escenas y se quedan fuera: {l}. Prueba otra estructura (E).', { l: tl.cut.map((x) => L[x] || x).join(', ') }) : ''].filter(Boolean)] : [];
  const how = ['', t('En Circuit Rhythm'), '- ' + t('Cadena de escenas: mantén pulsada la primera escena y pulsa la última (ya viene hecha en el proyecto).'),
    '- ' + t('Copiar una escena: mantén Duplicate, pulsa la escena de origen y luego la de destino.'),
    '- ' + t('Cada escena suena una vez y dura lo que su cadena más larga; las cadenas cortas dan vueltas dentro.')];
  const tips = ['', t('Consejos'), ...i.tips.map((x) => '- ' + x), ...GENERAL_TIPS().map((x) => '- ' + x)];
  return [...head, ...body, ...warn, ...how, ...tips].join('\n');
}


// ---------- acciones ----------
const songTitle = () => { const s = S.song, i = songInfo(); return safeName(`${i.struct} ${i.kind} ${s.seed}`); };
Object.assign(ACT, {
  'sg-packbpm': () => { if (S.pack?.bpm) SOLO_CP.setting('tempo', S.pack.bpm); },
  'sg-out': (el) => { S.set.songOut = el.dataset.v === 'browser' ? 'browser' : 'device'; saveSettings(); stopSong(); renderView(); },
  'sg-mid': () => download(songMidi(document.getElementById('sg-midmode').value), songTitle() + '.mid', 'audio/midi'),
  'sg-sheet': () => download(sheetText(), `${safeName(t('hoja de ruta'))} ${songTitle()}.txt`, 'text/plain'),
  'sg-audio': async () => {
    try { const r = await renderSongAudio(document.getElementById('sg-stems').checked); if (r) { download(r.zip, r.name + '.zip', 'application/zip'); toast(t('Audio listo: mezcla, .mid y hoja de ruta en un ZIP.')); } }
    catch (e) { toast(esc(errT(e.message)), 'bad'); }
  },
  'sg-topack': async () => {
    if (!S.pack) return;
    const old = songOld(), { fam, tl } = soloCur(), { kit, midi } = songKit(), slot = S._songSlot ?? +document.getElementById('sg-slot').value;
    try {
      const tpl = await songTemplate();
      const name = `${songInfo().struct} ${S.song.seed}`.slice(0, 32);
      const data = writeProject(tpl, fam, tl, { name, tempo: songBpm(), swing: songSwing(), kit, sampleMidi: midi, ...(old ? {} : { lengths: rsLengths, moves: rsProjectMoves(songSt()) }) });
      S.pack.songs = { ...(S.pack.songs || {}), [slot]: { name, data } };
      await savePack(S.pack);
      const over = (S.pack.extra?.projects || []).some((p) => p.i === slot);
      toast(t('Canción guardada como proyecto {n} de «{p}». Exporta el pack para Components (04 Packs) y envíalo a Circuit Rhythm.', { n: slot + 1, p: esc(S.pack.name) }) + (over ? `<br><span class="warn">${t('Sustituye al proyecto {n} que traía el pack importado.', { n: slot + 1 })}</span>` : ''), over ? 'warn' : 'ok', 10000);
      renderView();
    } catch (e) { toast(esc(errT(e.message)), 'bad'); }
  },
  'sg-clearpack': async () => {
    const p = S.pack; if (!p?.songs) return; const was = p.songs; delete p.songs; await savePack(p); renderView();
    toastAct(t('Canciones quitadas de «{p}».', { p: esc(p.name) }), t('Deshacer'), async () => { p.songs = { ...was, ...(p.songs || {}) }; await savePack(p); renderView(); });
  },
});
async function songTemplate() {
  if (S._ncsTpl) return S._ncsTpl;
  const b64 = typeof __NCS_TPL__ !== 'undefined' ? __NCS_TPL__ : '';
  if (!b64) throw new Error('falta la plantilla de proyecto');
  const u8 = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  S._ncsTpl = await inflateRaw(u8);
  return S._ncsTpl;
}
document.addEventListener('change', (ev) => { if (ev.target.id === 'sg-slot') S._songSlot = +ev.target.value; });
