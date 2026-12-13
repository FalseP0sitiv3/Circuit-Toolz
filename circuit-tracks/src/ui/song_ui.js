// Circuit Tracks · sección Canciones (v2.7). Se empaqueta después de app.js, en el mismo ámbito.
// De patrones sueltos a una canción entera: estrategia de arreglo, 8 patrones por pista, escucha en el equipo,
// grabación guiada patrón a patrón, hoja de ruta para montar las escenas y .mid de la canción para Ableton.
// v3.23: la canción se ve troceada por patrones y se escucha por trozos en bucle, con loops para lanzar en directo
// (makeDeck, común con «Circuit Tracks + Circuit Rhythm»); el sonido de cada carril se elige en el propio carril, del
// pack; y Circuit Rhythm puede sonar a la vez (su patrón con el reloj, o el de su herramienta) en Patrones y Canciones.
import { songFamily, arrange, songTimeline, songNotes, slotEvents, usedSlots, songToMidi, songRoadmap, songKeyName, SONG_TRACKS, SLOT_ROLES, SONG_SYNTH_STYLES, STRATEGY_IDS } from '../core/song.js';
import { STYLES, DRUM_STYLES, SCALES, NOTE_NAMES_ES, DRUM_NOTES } from '../core/patterns.js';
import { duoSegEvents, duoQueue, duoSegAt, duoClipLen, duoLoopsClean, DuoPlayer, DUO_SLOT_TAG, DUO_MAX_LOOPS, LINK_KEY, LINK_MODES, linkClean, linkTile } from '../core/duo.js';

const SG_SEC = () => ({ intro: 'Intro', intro2: 'Intro 2', bassin: 'Entra el bajo', build: 'Build', drop: 'Drop', break: 'Break', drop2: 'Drop 2 (groove B)', outro: 'Outro', outro2: 'Outro 2',
  add: 'Suma', peak: 'Cumbre', sub: 'Resta', groove: 'Groove', base: 'Base', full: 'Completo', fullb: 'Completo B' });
const SG_STRAT = {
  dj: { name: 'De pista (DJ)', desc: 'Intro y outro solo con ritmo para mezclar, build, drop, break y un segundo drop con el groove B.',
    tips: ['Las intros y outros llevan solo bombo y charles: así se mezcla con otro tema sin choques de bajo.', 'El bajo (Synth 1) entra en la tercera sección: el oído ya está asentado y se nota más.', 'El segundo drop usa el groove B: misma energía, otra figura, el oyente no se cansa.'] },
  hypnotic: { name: 'Hipnótico', desc: 'Suma un elemento cada 8 compases y luego los va quitando. Sin grandes cortes: la tensión sale de la repetición.',
    tips: ['Mueve despacio una macro de filtro de Synth 1 durante toda una sección: es la variación que pide este estilo.', 'El único break es corto: en este estilo un corte largo rompe el trance.', 'Prueba la probabilidad de los pasos de Drum 3 y 4 en Circuit Tracks: repetición sin monotonía.'] },
  peak: { name: 'Peak time', desc: 'Intro corta, drop pronto, break con build y dos drops seguidos. Para el momento álgido de una sesión.',
    tips: ['El build de 4 compases antes del último drop es un golpe de efecto: no lo alargues.', 'En el build, sube el filtro maestro de Circuit Tracks y suéltalo en el primer tiempo del drop.', 'Mete el envío a reverb en el último compás del break: el drop entra más seco y pega más.'] },
  melodic: { name: 'Techno melódico', desc: 'Groove largo, break de 32 compases con acordes y pad, build de 16 y drop final.',
    tips: ['En el break, Synth 2 toca acordes largos: elige un patch con ataque lento y cola larga.', 'Si tienes un sinte en MIDI 1, que sostenga el pad del break.', 'Un drop pega más cuanto más vacío y largo es el break que lo precede.'] },
  live: { name: 'Directo (escenas)', desc: 'Ocho escenas de 8 compases para lanzarlas a mano: base, groove, bajo, completo, B, break, build y drop.',
    tips: ['Lanza las escenas a mano: el orden lo decides tú en directo.', 'Silencia y vuelve a activar pistas en Mixer View para alargar cualquier escena.', 'La escena Build es corta a propósito: úsala solo antes de un Drop.'] },
};
const SG_TIPS = ['Repetición antes que variedad: cada pista repite su groove A y solo remata al final de la sección (A’ y fill). El cambio fuerte llega con la sección siguiente.',
  'El fill quita el bombo en el último tiempo antes de cambiar de sección: es lo que hace que el cambio se sienta.',
  'Contraste antes que volumen: un break sin bombo hace que el drop pegue más que subir el nivel.',
  'Elige los patches de Synth 1 y 2 aquí mismo: suenan al escuchar y se cargan antes de grabar (solo RAM).'];
const SG_SYNTH_CATS = [['bass'], ['lead', 'stab', 'arp', 'pluck', 'chords', 'keys', 'sequence'], ['pad', 'strings', 'chords'], ['drone', 'fx', 'transition']];

function sgState() {
  if (!S.song) {
    const sv = lib.settings.song;
    S.song = sv && sv.v === 1 ? sv : { v: 1, strategy: 'dj', style: 'techno', seed: 1, steps: 16, density: 0.5, root: 9, scale: 'minor', tempo: 130, styles: [...SONG_SYNTH_STYLES.techno], midi: [false, false], locked: [], reshuffle: 0, patches: ['', ''], recorded: {}, fam: null, sections: null, drumMap: 'circuit' };
  }
  return S.song;
}
const sgOff = () => { const s = sgState(); return new Set([2, 3].filter((t) => !s.midi[t - 2])); };
function sgRegen({ keepFam = false, keepSections = false } = {}) {
  const s = sgState();
  if (!keepFam || !s.fam) {
    s.fam = songFamily({ style: s.style, seed: s.seed, steps: s.steps, density: s.density, root: s.root, scale: s.scale, tempo: s.tempo, styles: s.styles, locked: new Set(s.locked), prev: s.fam && s.fam.steps === s.steps ? s.fam.tracks : null });
    s.recorded = {};
  }
  if (!keepSections || !s.sections) s.sections = arrange(s.strategy, s.seed, { reshuffle: s.reshuffle });
  sgSave();
}
let sgSaveT = 0;
function sgSave() { clearTimeout(sgSaveT); sgSaveT = setTimeout(() => { lib.settings.song = S.song; lib.store.putMany('settings', [{ id: 'song', value: S.song }]); }, 300); }
function sgTl() { const s = sgState(); if (!s.fam || !s.sections) sgRegen(); return songTimeline(s.sections, { off: sgOff(), steps: s.steps }); }
function sgChannels() { const D = S.dev; return [D.channels[0], D.channels[1], D.chMidi?.[0] ?? 2, D.chMidi?.[1] ?? 3]; }
function sgPatchList(t) {
  const want = SG_SYNTH_CATS[t];
  const all = lib.faces();
  const fit = all.filter((p) => want.includes(effCat(p))).sort((a, b) => (b.meta.fav ? 1 : 0) - (a.meta.fav ? 1 : 0) || (b.meta.rating || 0) - (a.meta.rating || 0) || a.name.localeCompare(b.name));
  return fit.slice(0, 250);
}

// Forma de energía de una estructura: tramos planos unidos por rampas cortas (en unidades de compás).
function sgShapePath(sections, w, h, pad = 2) {
  const total = sections.reduce((a, x) => a + x.bars, 0) || 1, k = w / total, ramp = Math.min(1.5, total / 80);
  const y = (e) => (pad + (1 - e) * (h - 2 * pad)).toFixed(2);
  let x = 0, d = '';
  sections.forEach((sc, i) => {
    const x0 = x * k, x1 = (x + sc.bars) * k, r = i ? ramp * k : 0;
    d += (i ? ` L${(x0 + r).toFixed(2)} ${y(sc.energy)}` : `M0 ${y(sc.energy)}`) + ` L${(x1 - (i < sections.length - 1 ? ramp * k : 0)).toFixed(2)} ${y(sc.energy)}`;
    x += sc.bars;
  });
  return { line: d, area: `${d} L${w} ${h} L0 ${h} Z` };
}
const sgMinutes = (sections, tempo) => (sections.reduce((a, x) => a + x.bars, 0) * 4) / tempo;

const sceneRange = (tl, x) => { const sc = tl.scenes.filter((y) => y.sec === x.index); return sc.length ? (sc.length > 1 ? `esc. ${sc[0].n}–${sc.at(-1).n}` : `esc. ${sc[0].n}`) : '—'; };

// ---------- v3.23 · trozos en bucle y loops: lo común a «Circuit Tracks» y a «Circuit Tracks + Circuit Rhythm» ----------
// La canción troceada por patrones: un clic en un trozo (bloque, regla o sección) lo pone en bucle; lo siguiente entra al
// acabar la vuelta o en el compás, sin cortar. ★ guarda el trozo como loop y los loops se lanzan con un clic o con 1–9.
// cfg: acts (nombres de las acciones), ids (línea y posición), total(), sections(), secSmall(x), laneIds(),
// songEv(a, b, mutes), midi(e), outs() → { outs, blocked, warn }, channels(), tempo(), swing(), prepare(o),
// onStart(r), onStop(), onExtend(), stopOthers(), loadLoops(), saveLoops(arr), snapshot(from, to, mutes), autoName(sel),
// mini(lp) (dibujo del loop), here (dónde suena), shared (los loops son los mismos en la otra herramienta).
const dkBars = (a, b) => (b - a <= 16 ? `compás ${a / 16 + 1}` : `compases ${a / 16 + 1}–${b / 16}`);
const DK_SLOT_TXT = ['ligero (intro o break)', 'A', 'A', 'A′ (remate)', 'fill', 'B', 'build', ''];
function makeDeck(cfg) {
  const T = { player: null, mutes: new Set(), solo: null, segs: [], sel: null, len: 2, quant: 'loop', playing: null, raf: 0, loops: null };
  const a = cfg.acts, dk = { T, cfg };
  dk.mutes = () => (T.solo == null ? T.mutes : new Set(cfg.laneIds().filter((l) => l !== T.solo)));
  const ev = (x, y) => duoSegEvents(T.segs, null, null, x, y, dk.mutes(), cfg.songEv).map(cfg.midi);
  dk.loops = () => (T.loops ||= duoLoopsClean(cfg.loadLoops()));
  dk.saveLoops = (arr) => { T.loops = duoLoopsClean(arr); cfg.saveLoops(T.loops); };
  dk.stop = () => { const was = !!T.playing; if (T.player) T.player.stop(); T.playing = null; T.segs = []; cancelAnimationFrame(T.raf); if (was) cfg.onStop?.(); };
  dk.start = async (segs, { to = Infinity } = {}) => {
    const o = cfg.outs(); if (o.blocked) { toast(o.blocked, 5000); rerender(); return false; }
    dk.stop(); cfg.stopOthers?.();
    await cfg.prepare?.(o);
    T.segs = segs; T.player ||= new DuoPlayer();
    const r = T.player.play({ outs: o.outs, mode: 'notes', tempo: cfg.tempo(), swing: cfg.swing(), from: 0, to, loop: false, channels: cfg.channels(), events: ev,
      onEnd: () => { T.playing = null; T.segs = []; cancelAnimationFrame(T.raf); cfg.onStop?.(); if (S.view === 'songs') rerender(); } });
    T.playing = 'notes'; if (o.warn) toast(o.warn, 5000);
    cfg.onStart?.({ start: r.start, tempo: cfg.tempo(), length: to });
    rerender(); dk.tick();
    return true;
  };
  // Pone un clip a sonar: si ya suena algo, entra en el siguiente punto de cambio
  dk.clip = (clip, { once = false } = {}) => {
    const P = T.player;
    if (T.playing === 'notes' && P?.playing) {
      const cur = duoSegAt(T.segs, P.cursor)?.seg || T.segs[T.segs.length - 1];
      const quant = T.quant === 'bar' || (cur && duoClipLen(cur.clip) > 128) ? 'bar' : 'loop';
      T.segs = duoQueue(T.segs, clip, P.cursor, quant); P.o.to = Infinity; cfg.onExtend?.(); rerender();
      return;
    }
    dk.start([{ clip, at: 0, once }], { to: once ? duoClipLen(clip) : Infinity });
  };
  dk.select = (from, to, { play = true } = {}) => {
    const total = cfg.total();
    from = Math.max(0, Math.min(total - 16, Math.round(from / 16) * 16)); to = Math.max(from + 16, Math.min(total, Math.round(to / 16) * 16));
    T.sel = { from, to };
    if (play && !cfg.outs().blocked) dk.clip({ kind: 'song', from, to }); else rerender();
  };
  dk.tick = () => {
    if (!T.playing || !T.player) return;
    const P = T.player, p = P.pos(), total = cfg.total(), ln = $('#' + cfg.ids.line), lbl = $('#' + cfg.ids.pos);
    if (p != null && T.playing === 'notes') {
      const at = duoSegAt(T.segs, p), clip = at?.seg.clip;
      if (ln) { const song = clip?.kind === 'song' ? clip.from + at.rel : null; ln.hidden = song == null; if (song != null) ln.style.setProperty('--a', song / total); }
      const next = T.segs.find((x) => x.at >= P.cursor && x !== at?.seg);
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
    T.raf = requestAnimationFrame(dk.tick);
  };
  dk.move = (dir) => { const s = T.sel; if (!s) return; const n = s.to - s.from, total = cfg.total(); let x = s.from + dir * n; if (x < 0) x = 0; if (x + n > total) x = Math.max(0, total - n); if (x !== s.from) dk.select(x, x + n); };
  dk.resize = (k) => { const s = T.sel; if (!s) return; const n = Math.max(16, Math.min(512, k > 1 ? (s.to - s.from) * 2 : (s.to - s.from) / 2)); dk.select(s.from, s.from + n); };
  dk.launch = (i) => { const lp = dk.loops()[i]; if (!lp) return; const o = cfg.outs(); if (o.blocked) { toast(o.blocked, 5000); return; } dk.clip({ kind: 'loop', loop: lp }); };
  dk.play = () => {
    if (T.playing === 'notes') { dk.stop(); rerender(); return; }
    if (T.sel) dk.clip({ kind: 'song', from: T.sel.from, to: T.sel.to }); else dk.clip({ kind: 'song', from: 0, to: cfg.total() }, { once: true });
  };
  dk.clear = () => { T.sel = null; rerender(); };
  dk.saveLoop = () => {
    const sel = T.sel; if (!sel) { toast('Elige antes un trozo de la canción.'); return; }
    const loops = dk.loops(); if (loops.length >= DUO_MAX_LOOPS) { toast(`Ya hay ${DUO_MAX_LOOPS} loops: quita alguno para guardar más.`); return; }
    const snap = cfg.snapshot(sel.from, sel.to, dk.mutes());
    if (!snap.ev.length) { toast('En ese trozo no suena nada.'); return; }
    const lp = { id: 'L' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), name: cfg.autoName(sel), len: snap.len, ev: snap.ev, at: Date.now(), tempo: cfg.tempo() };
    dk.saveLoops([...loops, lp]);
    toast(`Loop guardado: «${lp.name}»${loops.length < 9 ? ` (tecla ${loops.length + 1})` : ''}.`, 3500);
    rerender();
  };
  dk.mute = (l, e) => {
    if (e?.altKey || e?.shiftKey) T.solo = T.solo === l ? null : l;
    else if (T.solo != null) T.solo = null;
    else if (T.mutes.has(l)) T.mutes.delete(l); else T.mutes.add(l);
    rerender();
  };
  // ---- vista ----
  const pct = (x) => (x * 100) / cfg.total();
  dk.heads = (L) => {
    const total = cfg.total(), bars = total / 16, step = bars > 64 ? 8 : 4, secs = cfg.sections(), shape = sgShapePath(secs, 1000, 34);
    return html`<div class="sg-lane sg-head"><span class="sg-lh"></span><div class="duo-cells duo-secs">${secs.map((x) => html`<button class="sg-sec" style="left:${pct(x.start * 16)}%;width:${pct(x.bars * 16)}%" data-act="${a.sec}" data-i="${x.index}" title="Esta sección en bucle"><b>${L[x.id] || x.id}</b><small>${cfg.secSmall(x)}</small></button>`)}</div></div>
      <div class="sg-lane duo-ruler"><span class="sg-lh"><small>Compás</small></span><div class="duo-cells">${Array.from({ length: bars }, (_, k) => html`<i class="duo-bar ${k % step === 0 ? 'q' : ''}" style="left:${pct(k * 16)}%;width:${pct(16)}%" data-act="${a.bar}" data-k="${k}" title="${dkBars(k * 16, (k + T.len) * 16)} en bucle">${k % step === 0 ? k + 1 : ''}</i>`)}</div></div>
      <div class="sg-lane sg-energy"><span class="sg-lh"><small>Energía</small></span><svg class="sg-curve" viewBox="0 0 1000 34" preserveAspectRatio="none" aria-hidden="true">${secs.slice(1).map((x) => html`<line x1="${(x.start * 1000) / bars}" x2="${(x.start * 1000) / bars}" y1="0" y2="34"/>`)}<path class="a" d="${shape.area}"/><path class="l" d="${shape.line}"/></svg></div>`;
  };
  dk.laneCls = (l, off) => ['sg-lane', 'duo-l', dk.mutes().has(l) ? 'muted' : '', T.solo === l ? 'solo' : '', off ? 'off' : ''].join(' ');
  dk.nameBtn = (l, nm) => html`<button class="duo-name" data-act="${a.mute}" data-i="${l}" title="Clic: silenciar · Mayús+clic: solo" aria-pressed="${dk.mutes().has(l)}">${nm}</button>`;
  dk.cells = (list, cls, nm) => html`<div class="duo-cells">${(list || []).map((x) => html`<i class="duo-b s${x.slot} ${cls}" style="left:${pct(x.s)}%;width:${pct(x.len)}%" data-act="${a.block}" data-a="${x.s}" data-b="${x.s + x.len}" title="${nm} · ${DK_SLOT_TXT[x.slot]} · ${dkBars(x.s, x.s + x.len)}">${DUO_SLOT_TAG[x.slot]}</i>`)}</div>`;
  dk.overlay = () => html`${T.sel ? html`<div class="duo-sel" style="--a:${T.sel.from / cfg.total()};--w:${(T.sel.to - T.sel.from) / cfg.total()}"></div>` : ''}<div class="sg-line" id="${cfg.ids.line}" hidden></div>`;
  dk.playBtn = (live) => { const playing = T.playing === 'notes'; return html`<button class="btn ${playing ? 'on' : ''}" data-act="${a.play}" ${live ? '' : 'disabled'} title="Espacio">${raw(playing ? IC.stop : IC.play)}${playing ? 'Parar' : T.sel ? 'Escuchar en bucle' : 'Escuchar la canción'}</button>`; };
  const lenBtn = (n) => html`<button class="${T.len === n ? 'on' : ''}" data-act="${a.len}" data-v="${n}" aria-pressed="${T.len === n}">${n}</button>`;
  dk.loopbar = () => html`<div class="duo-loopbar">
      ${T.sel ? html`<span class="duo-selinfo"><b>En bucle:</b> ${dkBars(T.sel.from, T.sel.to)} <button class="btn small ghost" data-act="${a.clear}" title="Esc">✕</button></span>` : html`<span class="note">Clic en un trozo, en la regla o en una sección: suena en bucle. Mayús+clic alarga el trozo.</span>`}
      <span class="duo-seg"><span class="lbl" title="Compases que suenan en bucle al pulsar la regla">Trozo</span><span class="segb">${[1, 2, 4, 8].map(lenBtn)}</span><span class="lbl">compases</span></span>
      <span class="duo-seg"><span class="lbl">Cambia</span><span class="segb"><button class="${T.quant === 'loop' ? 'on' : ''}" data-act="${a.quant}" data-v="loop">al acabar la vuelta</button><button class="${T.quant === 'bar' ? 'on' : ''}" data-act="${a.quant}" data-v="bar">en el compás</button></span></span>
      <span class="sp"></span>
      <button class="btn primary" data-act="${a.save}" ${T.sel ? '' : 'disabled'} title="G">★ Guardar loop</button>
    </div>
    <div class="sg-foot"><span class="note" id="${cfg.ids.pos}"></span></div>
    <p class="note sg-keys"><kbd>Espacio</kbd> escuchar / parar · <kbd>←</kbd> <kbd>→</kbd> el trozo anterior / siguiente · <kbd>-</kbd> <kbd>+</kbd> más corto / más largo · <kbd>G</kbd> guardar loop · <kbd>1</kbd>–<kbd>9</kbd> lanzar un loop · <kbd>Esc</kbd> quitar el trozo · <kbd>N</kbd> otra canción · <kbd>P</kbd> otros patrones · <kbd>E</kbd> otra estructura</p>`;
  dk.loopsBox = () => {
    const loops = dk.loops(), playing = T.playing === 'notes';
    return html`<div class="box duo-loops">
      <h3>Mis loops<small>${loops.length ? `${loops.length}${cfg.shared ? ' · ' + cfg.shared : ''}` : ''}</small></h3>
      ${loops.length ? html`<div class="duo-pads">${loops.map((lp, i) => html`<div class="duo-pad" data-id="${lp.id}"><button class="duo-pl" data-act="${a.launch}" data-i="${i}" title="${playing ? 'Entra al acabar la vuelta' : 'Lanzar en bucle'}">${i < 9 ? html`<kbd>${i + 1}</kbd>` : ''}<b>${lp.name}</b><small>${lp.len / 16} ${lp.len === 16 ? 'compás' : 'compases'}</small>${cfg.mini(lp)}</button><span class="duo-pa"><button data-act="${a.ren}" data-i="${i}" title="Cambiar el nombre">✎</button><button data-act="${a.del}" data-i="${i}" title="Quitar">✕</button></span><i class="pg"></i></div>`)}</div>
        <p class="note">Clic o <kbd>1</kbd>–<kbd>9</kbd>: suena en bucle ${cfg.here}; si ya suena algo, entra ${T.quant === 'bar' ? 'en el compás siguiente' : 'al acabar la vuelta'}. Los loops se guardan con el tempo de ahora y sin los carriles silenciados.</p>`
      : html`<p class="note">Aún no hay loops. Haz clic en un trozo de la canción, escúchalo en bucle y pulsa ★ Guardar loop (o <kbd>G</kbd>). Luego lánzalos aquí en directo, uno tras otro.</p>`}
    </div>`;
  };
  // ---- acciones ----
  Object.assign(A, {
    [a.play]: () => dk.play(),
    [a.block]: (el, e) => { let x = +el.dataset.a, y = +el.dataset.b; if (e?.shiftKey && T.sel) { x = Math.min(x, T.sel.from); y = Math.max(y, T.sel.to); } dk.select(x, y); },
    [a.bar]: (el, e) => { const k = +el.dataset.k; if (e?.shiftKey && T.sel) dk.select(Math.min(k * 16, T.sel.from), Math.max((k + 1) * 16, T.sel.to)); else dk.select(k * 16, (k + T.len) * 16); },
    [a.sec]: (el) => { const x = cfg.sections().find((y) => y.index === +el.dataset.i); if (x) dk.select(x.start * 16, (x.start + x.bars) * 16); },
    [a.len]: (el) => { T.len = +el.dataset.v; if (T.sel) dk.select(T.sel.from, T.sel.from + T.len * 16); else rerender(); },
    [a.quant]: (el) => { T.quant = el.dataset.v === 'bar' ? 'bar' : 'loop'; rerender(); },
    [a.clear]: () => dk.clear(),
    [a.save]: () => dk.saveLoop(),
    [a.launch]: (el) => dk.launch(+el.dataset.i),
    [a.del]: (el) => { const i = +el.dataset.i, lp = dk.loops()[i]; if (!lp) return; dk.saveLoops(dk.loops().filter((_, k) => k !== i)); toast(`Quitado «${lp.name}».`); rerender(); },
    [a.ren]: async (el) => {
      const i = +el.dataset.i, lp = dk.loops()[i]; if (!lp) return;
      const v = await modal('Nombre del loop', html`<input class="field" id="duoLoopName" value="${lp.name}" maxlength="60">`, [{ label: 'Cancelar', value: null }, { label: 'Guardar', primary: true, value: (m) => $('#duoLoopName', m).value }]);
      if (v == null || !v.trim()) return;
      dk.saveLoops(dk.loops().map((x, k) => (k === i ? { ...x, name: v.trim() } : x))); rerender();
    },
    [a.mute]: (el, e) => dk.mute(+el.dataset.i, e),
  });
  return dk;
}
// Teclado en Canciones (las dos vistas): el de la vista que está abierta
const sgDeck = () => (sgMode() === 'duo' ? DUO_DECK : SOLO_DECK);
document.addEventListener('keydown', (e) => {
  if (S.view !== 'songs' || e.target.matches?.('input,textarea,select') || document.querySelector('.modal')) return;
  const dk = sgDeck(), T = dk.T, k = e.key.toLowerCase(), go = (f) => { e.preventDefault(); e.stopImmediatePropagation(); f(); };
  // - y + (o [ y ], que en un teclado español van con AltGr) acortan y alargan el trozo
  if (T.sel && ['-', '[', '+', '=', ']'].includes(e.key) && !e.metaKey) { go(() => dk.resize(['-', '['].includes(e.key) ? 0.5 : 2)); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Space') go(dk.play);
  else if (e.key === 'ArrowRight' && T.sel) go(() => dk.move(1)); else if (e.key === 'ArrowLeft' && T.sel) go(() => dk.move(-1));
  else if (k === 'g') go(dk.saveLoop);
  else if (e.key === 'Escape' && T.sel) go(dk.clear);
  else if (/^[1-9]$/.test(e.key) && dk.loops()[+e.key - 1]) go(() => dk.launch(+e.key - 1));
  else if (k === 'n') go(() => dk.cfg.keys.n()); else if (k === 'p') go(() => dk.cfg.keys.p()); else if (k === 'e') go(() => dk.cfg.keys.e());
}, true);

// ---------- v3.23 · el sonido de cada carril, del pack ----------
// Synth 1 y 2: un patch del pack (se manda a la RAM al momento). Drum 1–4: un sample del kit del pack (CC 8, 18, 44 y 50
// en el canal de las baterías). ‹ › pasan al siguiente del mismo tipo; la lista tiene todos los del pack.
const SND_CC = [8, 18, 44, 50];
const SND_HINT = { solo: [/kick|\bbd\b|bass ?drum/i, /snare|clap|\bsd\b|rim/i, /hat|\bhh\b|shak|ride|cym/i, /perc|tom|conga|bongo|clave|bell|block|fx/i] };
const sndBank = () => lib.banks.find((x) => x.id === S.bank) || lib.banks[0] || null;
function sndOptions(where, kind, k) {
  const b = sndBank();
  if (kind === 'patch') {
    const want = where === 'duo' ? DUO_CATS[k] : SG_SYNTH_CATS[k];
    if (!b || !b.slots.some((id) => id && lib.byId(id))) return where === 'solo' ? sgPatchList(k).map((p) => ({ v: p.id, name: p.name, fit: true })) : [];
    return b.slots.map((id, i) => [id, i]).filter(([id]) => id && lib.byId(id)).map(([id, i]) => { const p = lib.byId(id); return { v: where === 'duo' ? i : id, name: `${i + 1} · ${p.name}`, fit: want.includes(effCat(p)) }; });
  }
  const samples = b ? lib.ctpSamples(b) : [], hint = (where === 'duo' ? DUO_DRUM_HINT : SND_HINT.solo)[k];
  const have = samples.map((x, i) => [x, i]).filter(([x]) => x);
  if (!have.length) return Array.from({ length: 64 }, (_, i) => ({ v: i, name: `Sample ${i + 1}`, fit: Math.floor(i / 16) === k }));
  return have.map(([x, i]) => ({ v: i, name: `${i + 1} · ${x.name}`, fit: hint.test(x.name) }));
}
function sndCur(where, kind, k) {
  if (where === 'duo') { const b = sndBank(); if (!b) return null; const pk = duoPick(b); return kind === 'patch' ? pk.patches[k] : pk.drums[k]; }
  const s = sgState(); return kind === 'patch' ? s.patches[k] || '' : s.drums?.[k] ?? '';
}
function sndPicker(where, kind, k) {
  const opts = sndOptions(where, kind, k), cur = sndCur(where, kind, k);
  if (!opts.length) return '';
  if (where === 'solo' && kind === 'patch' && cur && !opts.some((o) => o.v === cur) && lib.byId(cur)) opts.unshift({ v: cur, name: lib.byId(cur).name, fit: true });
  const none = where === 'duo' ? (kind === 'patch' ? [[-1, 'El de la plantilla (patch inicial)']] : []) : [['', 'El que tenga Circuit Tracks']];
  const fit = opts.filter((o) => o.fit), rest = opts.filter((o) => !o.fit), opt = (o) => html`<option value="${o.v}" ${String(cur) === String(o.v) ? 'selected' : ''}>${o.name}</option>`;
  const data = `data-w="${where}" data-kind="${kind}" data-k="${k}"`;
  return html`<span class="snd"><button class="snd-b" data-act="sndStep" ${raw(data)} data-d="-1" title="El anterior del mismo tipo" aria-label="Anterior">‹</button><select class="snd-sel" data-act="sndSet" ${raw(data)} aria-label="Sonido">${none.map(([v, l]) => html`<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${l}</option>`)}${fit.length && rest.length ? html`<optgroup label="Del mismo tipo">${fit.map(opt)}</optgroup><optgroup label="Resto del pack">${rest.map(opt)}</optgroup>` : opts.map(opt)}</select><button class="snd-b" data-act="sndStep" ${raw(data)} data-d="1" title="El siguiente del mismo tipo" aria-label="Siguiente">›</button></span>`;
}
async function sndSet(where, kind, k, v) {
  const b = sndBank(), dch = S.dev.chDrum ?? 9;
  if (where === 'duo') { if (!b) return; await duoSavePick(b, kind === 'patch' ? 'patches' : 'drums', k, +v); }
  else { const s = sgState(); if (kind === 'patch') { s.patches = [...s.patches]; s.patches[k] = v; } else { s.drums = [...(s.drums || [null, null, null, null])]; s.drums[k] = v === '' ? null : +v; } sgSave(); }
  // si está sonando, se oye ya: el patch a la RAM, el sample por CC
  const dk = where === 'duo' ? DUO_DECK : SOLO_DECK;
  if (dk.T.playing === 'notes') {
    if (kind === 'patch') {
      const p = where === 'duo' ? (+v >= 0 && b?.slots[+v] ? lib.byId(b.slots[+v]) : null) : v ? lib.byId(v) : null, pl = p ? duoPayload(p) : null;
      if (pl && S.dev.session) S.dev.session.sendPatch(pl, k);
    } else if (v !== '' && v != null) { const port = where === 'duo' ? duoOuts().tracks : soloPort(); if (port) port.send([0xB0 | dch, SND_CC[k], +v & 63]); }
  }
  rerender();
}
function sndStep(where, kind, k, d) {
  const opts = sndOptions(where, kind, k); if (!opts.length) return;
  const cur = String(sndCur(where, kind, k)), fit = opts.filter((o) => o.fit), list = fit.length > 1 ? fit : opts;
  const i = list.findIndex((o) => String(o.v) === cur), j = i < 0 ? (d > 0 ? 0 : list.length - 1) : (i + d + list.length) % list.length;
  sndSet(where, kind, k, list[j].v);
}
Object.assign(A, { sndStep: (el) => sndStep(el.dataset.w, el.dataset.kind, +el.dataset.k, +el.dataset.d) });
document.addEventListener('change', (e) => { const el = e.target; if (el.dataset?.act === 'sndSet') sndSet(el.dataset.w, el.dataset.kind, +el.dataset.k, el.value); });
// Lo que suena en cada carril, para que la otra herramienta lo enseñe en «Circuit Tracks + Circuit Rhythm»
const SND_KEY = (dev) => 'circuit-tools:sounds:' + dev;
function sndShare() {
  const b = sndBank(); if (!b) return;
  const pk = duoPick(b), names = {};
  [['bass', 0], ['lead', 1]].forEach(([id, k]) => { const p = pk.patches[k] >= 0 && b.slots[pk.patches[k]] ? lib.byId(b.slots[pk.patches[k]]) : null; if (p) names[id] = p.name; });
  ['low', 'rim', 'shaker', 'bell'].forEach((id, k) => { const x = pk.samples[pk.drums[k]]; names[id] = x ? x.name : `Sample ${pk.drums[k] + 1}`; });
  const val = JSON.stringify({ names, drums: pk.drums });
  try { if (localStorage.getItem(SND_KEY('tracks')) !== val) localStorage.setItem(SND_KEY('tracks'), val); } catch { /* sin almacén común */ }
}
function sndOther() { try { return JSON.parse(localStorage.getItem(SND_KEY('rhythm')) || 'null')?.names || {}; } catch { return {}; } }

// ---------- v3.23 · con Circuit Rhythm: que suene a la vez mientras escuchas un patrón o una canción ----------
// «Su patrón (reloj)»: Start y el reloj, y Circuit Rhythm toca lo que tenga programado, a este tempo.
// «Patrón de su herramienta»: el patrón que tengas en 05 Patrones de la herramienta de Circuit Rhythm (en este navegador),
// nota a nota y en bucle. Empiezan a la vez y se paran a la vez.
const LINK = { player: null, data: null, ref: null };
const linkMode = () => (LINK_MODES.includes(lib.settings.link) ? lib.settings.link : 'off');
function linkData() {
  if (LINK.data === null) { try { LINK.data = linkClean(JSON.parse(localStorage.getItem(LINK_KEY('rhythm')) || 'null')) || undefined; } catch { LINK.data = undefined; } }
  return LINK.data || null;
}
const linkPort = () => { const o = duoOuts(); return o.rhythm && !o.same ? o.rhythm : null; };
function linkStart({ start, tempo, length = Infinity, from = 0, quiet = false }) {
  linkStop(); LINK.ref = { start: start - from * (60000 / tempo / 4), tempo, length }; // aunque esté en «No»: así puede entrar luego, en fase
  const mode = linkMode(); if (mode === 'off') return;
  const port = linkPort(); if (!port) { if (!quiet) toast('No aparece Circuit Rhythm: suena solo Circuit Tracks. Elige su puerto en «Salidas» de Canciones → Circuit Tracks + Circuit Rhythm.', 4500); return; }
  LINK.player ||= new DuoPlayer();
  const lead = start - performance.now();
  if (mode === 'clock') { LINK.player.play({ outs: { rhythm: port }, mode: 'clock', tempo, from, to: length, lead }); return; }
  const d = linkData(); if (!d || !d.ev.length) { if (!quiet) toast('Aún no hay patrón en la herramienta de Circuit Rhythm: ábrela en este navegador y genera uno en 05 Patrones.', 4500); return; }
  for (const m of d.pre) port.send(m, Math.max(performance.now(), start - 30));
  LINK.player.play({ outs: { rhythm: port }, mode: 'notes', tempo, swing: d.swing, from, to: length, lead, channels: { rhythm: [...new Set(d.ev.map((e) => e.ch))] }, events: (x, y) => linkTile(linkData(), x, y, 'rhythm') });
}
function linkStop() { if (LINK.player) LINK.player.stop(); LINK.ref = null; }
const linkExtend = () => { if (LINK.player?.playing) LINK.player.o.to = Infinity; if (LINK.ref) LINK.ref.length = Infinity; };
// cambiar de modo mientras suena: entra en el compás siguiente, en fase con lo que suena
function linkRestart() {
  const r = LINK.ref; if (!r) return;
  const step = 60000 / r.tempo / 4, from = Math.ceil((performance.now() + 150 - r.start) / step / 16) * 16;
  if (from >= r.length) return;
  linkStart({ start: r.start + from * step, tempo: r.tempo, length: r.length, from });
}
function linkInfo() {
  const mode = linkMode(); if (mode === 'off') return '';
  if (!linkPort()) return 'No aparece Circuit Rhythm: conéctala por USB.';
  if (mode === 'clock') return 'Circuit Rhythm toca lo que tenga programado, a este tempo (con Clock Rx activado).';
  const d = linkData();
  return d ? `«${d.name || 'Patrón'}» · ${d.steps} pasos · de la herramienta de Circuit Rhythm` : 'Aún no hay patrón: abre la herramienta de Circuit Rhythm en este navegador y genera uno en 05 Patrones.';
}
function linkBox() {
  const mode = linkMode(), b = (v, l) => html`<button class="${mode === v ? 'on' : ''}" data-act="linkSet" data-v="${v}" aria-pressed="${mode === v}">${l}</button>`;
  return html`<div class="link-ctl"><span class="lbl">Con Circuit Rhythm</span><span class="segb">${b('off', 'No')}${b('clock', 'Su patrón (reloj)')}${b('pattern', 'Patrón de su herramienta')}</span><span class="note" id="linkInfo">${linkInfo()}</span></div>`;
}
Object.assign(A, {
  linkSet: async (el) => {
    const v = LINK_MODES.includes(el.dataset.v) ? el.dataset.v : 'off'; if (v === linkMode()) return;
    lib.settings.link = v; await lib.store.putMany('settings', [{ id: 'link', value: v }]);
    if (LINK.ref) { if (v === 'off') { const r = LINK.ref; linkStop(); LINK.ref = r; } else linkRestart(); }
    rerender();
  },
});
window.addEventListener('storage', (e) => {
  if (e.key !== LINK_KEY('rhythm')) return;
  LINK.data = null; const el = $('#linkInfo'); if (el) el.textContent = linkInfo();
});
// El patrón de Patrones de esta herramienta, para que la de Circuit Rhythm lo toque en Circuit Tracks
let linkLast = '';
function linkPublish() {
  const pt = S.pat; if (!pt) return;
  const d = patDest(), r = patternEvents(pt, { channel: destChannel(d), drumChannel: destChannel('drums'), lanes: recLanes() }), dch = destChannel('drums');
  const pre = isDrumMode() ? (S.dev.drumKit || []).map((v, l) => (v ? [0xB0 | dch, SND_CC[l], v - 1] : null)).filter(Boolean) : [];
  const body = { from: 'tracks', name: pt.name, steps: pt.steps, tempo: pt.tempo, swing: 50 + Math.round((pt.swing || 0) * 50), ev: r.events.filter((e) => e.t < pt.steps).map((e) => ({ s: e.t, ch: e.ch, n: e.n, v: e.v, d: e.d })), pre };
  const key = JSON.stringify(body); if (key === linkLast) return; linkLast = key;
  try { localStorage.setItem(LINK_KEY('tracks'), JSON.stringify({ ...body, at: Date.now() })); } catch { /* sin almacén común */ }
}

// ---------- canción de Circuit Tracks: trozos, loops y su salida ----------
const SOLO = { cache: null };
function soloCur() {
  const s = sgState(); if (!s.fam || !s.sections) sgRegen();
  const key = JSON.stringify([s.sections, [...sgOff()], s.steps]);
  if (!SOLO.cache || SOLO.cache.fam !== s.fam || SOLO.cache.key !== key) {
    const tl = sgTl(), ev = songNotes(s.fam, tl).map((e) => ({ s: e.t, l: e.track, n: e.n, v: e.v, d: e.d, ...(e.slide ? { slide: true } : {}) }));
    const blocks = [], N = s.fam.steps;
    for (const sc of tl.scenes) sc.tracks.forEach((tr, l) => {
      if (tr.key === 'off' || tr.key === 'timer') return;
      const st = sc.start * 16, len = sc.bars * 16, n = tr.to - tr.from + 1;
      for (let o = 0, ci = 0; o < len; o += N, ci++) { const slot = tr.from + (ci % n); if (s.fam.tracks[l][slot]?.notes?.length) blocks.push({ l, slot, s: st + o, len: Math.min(N, len - o) }); }
    });
    SOLO.cache = { fam: s.fam, key, tl, ev, blocks };
  }
  return SOLO.cache;
}
function soloEv(a, b, mutes) {
  const ev = soloCur().ev; let lo = 0, hi = ev.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ev[m].s < a) lo = m + 1; else hi = m; }
  const out = []; for (let i = lo; i < ev.length && ev[i].s < b; i++) if (!(mutes && mutes.has(ev[i].l))) out.push(ev[i]);
  return out;
}
const soloPort = () => S.dev.session?.out || duoOuts().tracks;
function soloMini(lp) {
  const seen = new Set(), rects = [];
  for (const e of lp.ev) { const x = Math.floor((e.s / lp.len) * 64), k = e.l + ':' + x; if (seen.has(k)) continue; seen.add(k); rects.push(`<rect x="${x}" y="${e.l * 2}" width="${SONG_TRACKS[e.l]?.kind === 'drum' ? 1 : Math.max(1, Math.round((e.d / lp.len) * 64))}" height="1.4" class="${SONG_TRACKS[e.l]?.kind === 'drum' ? 'd' : 's'}"/>`); }
  return raw(`<svg class="duo-mini" viewBox="0 0 64 16" preserveAspectRatio="none" aria-hidden="true">${rects.join('')}</svg>`);
}
async function soloPrepare(o) {
  await sgLoadPatches();
  const s = sgState(), dch = S.dev.chDrum ?? 9, port = o.outs.tracks;
  (s.drums || []).forEach((v, k) => { if (v != null && v !== '' && port) port.send([0xB0 | dch, SND_CC[k], +v & 63]); });
}
const SOLO_DECK = makeDeck({
  acts: { play: 'sgdPlay', block: 'sgdBlock', bar: 'sgdBar', sec: 'sgdSec', len: 'sgdLen', quant: 'sgdQuant', clear: 'sgdClear', save: 'sgdSaveLoop', launch: 'sgdLaunch', del: 'sgdLoopDel', ren: 'sgdLoopRen', mute: 'sgdMute' },
  ids: { line: 'sgLine', pos: 'sgPos' },
  total: () => soloCur().tl.bars * 16,
  sections: () => soloCur().tl.sections,
  secSmall: (x) => `${sceneRange(soloCur().tl, x)} · ${x.bars}`,
  laneIds: () => SONG_TRACKS.map((_, t) => t),
  songEv: soloEv,
  midi: (e) => { const tr = SONG_TRACKS[e.l], drum = tr.kind === 'drum'; return { ...e, dev: 'tracks', ch: drum ? (S.dev.chDrum ?? 9) : sgChannels()[e.l], n: drum ? DRUM_NOTES[tr.lane] : e.n }; },
  outs: () => { const port = soloPort(); return port ? { outs: { tracks: port } } : { outs: {}, blocked: S.dev.access ? 'No aparece Circuit Tracks: elige su puerto en Equipo.' : 'Conecta Circuit Tracks por USB y pulsa «Conectar Circuit Tracks».' }; },
  channels: () => ({ tracks: [...new Set([...sgChannels(), S.dev.chDrum ?? 9])] }),
  tempo: () => sgState().tempo,
  swing: () => 50,
  prepare: soloPrepare,
  stopOthers: () => { patStopNow(); DUO_DECK.stop(); },
  onStart: (r) => { S.sgPlaying = true; linkStart(r); },
  onStop: () => { S.sgPlaying = false; linkStop(); },
  onExtend: linkExtend,
  loadLoops: () => lib.settings.songLoops || [],
  saveLoops: (arr) => { lib.settings.songLoops = arr; lib.store.putMany('settings', [{ id: 'songLoops', value: arr }]); },
  snapshot: (from, to, mutes) => ({ len: to - from, ev: soloEv(from, to, mutes).map((e) => ({ ...e, s: e.s - from, d: Math.min(e.d, to - e.s) })) }),
  autoName: (sel) => { const tl = soloCur().tl, L = SG_SEC(), sec = tl.sections.find((x) => sel.from >= x.start * 16 && sel.from < (x.start + x.bars) * 16); return `${sec ? L[sec.id] || sec.id : 'Loop'} · ${sel.to - sel.from <= 16 ? 'c. ' + (sel.from / 16 + 1) : 'c. ' + (sel.from / 16 + 1) + '–' + sel.to / 16}`; },
  mini: soloMini,
  here: 'en Circuit Tracks',
  shared: '',
  keys: { n: () => A.sgNew(), p: () => A.sgPats(), e: () => A.sgStruct() },
});
function sgStopNow() { SOLO_DECK.stop(); S.sgPlaying = false; }

function viewSongs() {
  if (sgMode() === 'duo') return viewDuo(); // v3.20: canción con Circuit Rhythm
  const s = sgState(), { tl, blocks } = soloCur(), L = SG_SEC(), st = SG_STRAT[s.strategy], dk = SOLO_DECK, port = soloPort();
  const off = sgOff(), used = usedSlots(tl), rm = songRoadmap(s.fam, tl, s.tempo);
  const sel = (k, opts, v, extra = '') => html`<select class="field" data-act="sgSet" data-k="${k}" ${raw(extra)}>${opts.map(([val, l]) => html`<option value="${val}" ${String(v) === String(val) ? 'selected' : ''}>${l}</option>`)}</select>`;
  const synthOpts = Object.entries(STYLES).map(([k, x]) => [k, x.label]);
  const byLane = new Map(); for (const x of blocks) (byLane.get(x.l) || byLane.set(x.l, []).get(x.l)).push(x);
  const lanes = SONG_TRACKS.map((tr, t) => {
    const isOff = off.has(t), locked = s.locked.includes(t);
    const pick = isOff ? '' : t < 2 ? sndPicker('solo', 'patch', t) : tr.kind === 'drum' ? sndPicker('solo', 'drum', tr.lane) : '';
    return html`<div class="${dk.laneCls(t, isOff)}"><span class="sg-lh duo-lh"><button class="sg-lock ${locked ? 'on' : ''}" data-act="sgLock" data-i="${t}" title="Conservar los patrones de esta pista" aria-pressed="${locked}">${raw(locked ? IC.lockOn : IC.lockOff)}</button>${dk.nameBtn(t, tr.label)}<span></span>${pick || html`<small>${t === tl.timer ? 'reloj de escenas' : isOff ? 'desactivada' : tr.role}</small>`}</span>
      ${dk.cells(byLane.get(t), tr.kind === 'drum' ? 'drum' : 'synth', tr.label)}</div>`;
  });
  const strat = (id) => {
    const secs = arrange(id, 1), sh = sgShapePath(secs, 120, 22), on = s.strategy === id;
    return html`<button class="sg-strat ${on ? 'on' : ''}" role="radio" aria-checked="${on}" data-act="sgStrat" data-v="${id}"><span class="sg-sn">${SG_STRAT[id].name}</span><svg class="sg-shape" viewBox="0 0 120 22" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="${sh.area}"/><path class="l" d="${sh.line}"/></svg><span class="sg-sm">${secs.reduce((a, x) => a + x.bars, 0)} c · ${sgMinutes(secs, s.tempo).toFixed(1)} min</span></button>`;
  };
  const more = S.sgMore;
  return html`<div class="pad">${sgModeBar()}<div class="ptitle"><h2>Canciones</h2><p>De patrones sueltos a un tema entero: elige una estrategia de arreglo y la herramienta escribe 8 patrones por pista (intro, groove A, A’, B, fill, build, break y silencio) y los reparte en escenas. Haz clic en cualquier trozo para oírlo en bucle en Circuit Tracks, guarda con ★ los que te gusten y lánzalos en directo desde «Mis loops».</p></div>
  <div class="sg-grid">
    <div class="box sg-ctl">
      <h3>Estrategia</h3>
      <div class="sg-strats" role="radiogroup" aria-label="Estrategia">${STRATEGY_IDS.map(strat)}</div>
      <p class="note sg-desc">${st.desc}</p>
      <h3 class="sg-h">Material</h3>
      <div class="grid2">
        <label class="lab">Batería${sel('style', Object.entries(DRUM_STYLES).map(([k, x]) => [k, x.label]), s.style)}</label>
        <label class="lab">Tempo<input class="field" type="number" min="40" max="240" value="${s.tempo}" data-act="sgSet" data-k="tempo"></label>
        <label class="lab">Tónica${sel('root', NOTE_NAMES_ES.map((x, i) => [i, x]), s.root)}</label>
        <label class="lab">Escala${sel('scale', Object.entries(SCALES).map(([k, x]) => [k, x.label]), s.scale)}</label>
        <label class="lab">Synth 1${sel('st0', synthOpts, s.styles[0])}</label>
        <label class="lab">Synth 2${sel('st1', synthOpts, s.styles[1])}</label>
      </div>
      <p class="note">El sonido de cada carril se elige en el propio carril (‹ ›): los patches y samples del pack, al momento.</p>
      <button class="sg-more" data-act="sgMore" aria-expanded="${!!more}"><span>${more ? '−' : '+'} Más ajustes</span> <small>${s.steps} pasos · ${Math.round(s.density * 100)} %${s.midi[0] || s.midi[1] ? ' · MIDI ' + [0, 1].filter((m) => s.midi[m]).map((m) => m + 1).join('+') : ''}</small></button>
      ${more ? html`<div class="grid2">
        <label class="lab">Pasos por patrón${sel('steps', [[16, '16 (1 compás) · recomendado'], [32, '32 (2 compases) · hay que alargar cada patrón']], s.steps)}</label>
        <label class="lab">Densidad <b>${Math.round(s.density * 100)} %</b><input type="range" min="0" max="1" step="0.05" value="${s.density}" data-act="sgSet" data-k="density"></label></div>
        <div class="sg-midi">${[0, 1].map((m) => html`<label class="note"><input type="checkbox" class="chk" data-act="sgSet" data-k="midi${m}" ${s.midi[m] ? 'checked' : ''}> Usar MIDI ${m + 1} (${m ? 'drone / FX' : 'pad / acordes'}) para otro sinte</label>${s.midi[m] ? sel('st' + (m + 2), synthOpts, s.styles[m + 2]) : ''}`)}</div>` : ''}
    </div>
    <div>
      <div class="box sg-arr">
        <div class="sg-bar">
          ${dk.playBtn(!!port)}
          <span class="sg-sep"></span>
          <button class="btn accent" data-act="sgNew" title="N">Otra canción</button><button class="btn" data-act="sgPats" title="P">Otros patrones</button><button class="btn" data-act="sgStruct" title="E">Otra estructura</button>
          <span class="sp"></span><span class="note mono">semilla ${s.seed}</span>
        </div>
        ${port ? linkBox() : html`<p class="note"><button class="btn primary small" data-act="duoConnect">Conectar Circuit Tracks</button> Conéctala por USB para escuchar la canción, sus trozos y tus loops. Sin equipo puedes generar y exportar el .mid.</p>`}
        <h3>Arreglo · ${st.name}<small>${tl.bars} compases · ${tl.scenes.length} escenas · ${nfx(sgMinutes(tl.sections, s.tempo))} min a ${s.tempo} BPM · ${songKeyName(s.root, s.scale)}</small></h3>
        ${tl.changed.length || tl.cut.length ? html`<p class="note warnc" style="margin:-4px 0 8px">Ajustado para que Circuit Tracks lo toque igual que aquí (16 escenas como mucho): ${[...tl.changed.map((c) => `${L[c.id] || c.id} ${c.from}→${c.to} c.`), ...tl.cut.map((c) => `${L[c] || c} fuera`)].join(' · ')}.</p>` : ''}
        ${tl.timer == null ? html`<p class="note warnc" style="margin:-4px 0 8px">Usas MIDI 1 y MIDI 2: no queda pista libre para marcar la duración de las escenas, así que cada escena dura su cadena más larga y hacen falta más escenas.</p>` : ''}
        <div class="sg-tl duo-tl" id="sgTl">
          ${dk.heads(L)}
          ${lanes}
          ${dk.overlay()}
        </div>
        ${dk.loopbar()}
        <p class="note duo-legend"><b>L</b> ligero · <b>A</b> groove · <b>A′</b> remate · <b>F</b> fill · <b>B</b> groove B · <b>↗</b> build. Clic en el nombre de una pista: silenciarla (Mayús+clic: solo).</p>
      </div>
      ${dk.loopsBox()}
      <div class="sg-two">
        <div class="box sg-rec"><h3>Llevarla a Circuit Tracks</h3>
          <p class="note">Circuit Tracks no recibe patrones por SysEx, así que la herramienta los graba como en «Patrones», pero de uno en uno y en todas las pistas a la vez: tú eliges el patrón 1 en cada pista y pulsas REC, la herramienta lo graba; luego el 2, y así. Son ${used.length} pasadas de ${s.steps} pasos.${s.steps === 32 ? html` <b>Con 32 pasos hay que poner antes cada patrón a 32 pasos en Circuit Tracks</b> (si no, la segunda mitad se graba encima de la primera); con 16 no hace falta preparar nada.` : ''}</p>
          <div class="sg-slots">${used.map((k) => html`<span class="sg-slot ${s.recorded[k] ? 'done' : ''}"><b>${k + 1}</b>${SLOT_ROLES[k]}</span>`)}<span class="sg-slot sg-empty"><b>8</b>${SLOT_ROLES[7]}</span></div>
          <div class="row2" style="margin-top:10px;flex-wrap:wrap;gap:6px"><button class="btn rec" data-act="sgRec" ${S.dev.session && !S.recording ? '' : 'disabled'}>● Grabar los patrones en Circuit Tracks</button><span class="sp"></span><button class="btn" data-act="sgSheet">Descargar hoja de ruta</button><button class="btn" data-act="sgMidi">Exportar .mid de la canción</button>${sel('drumMap', [['circuit', 'Batería: notas de Circuit Tracks'], ['gm', 'Batería: Drum Rack (36/38/42/46)']], s.drumMap)}</div>
          <h4 class="mlabel" style="margin-top:14px">Hoja de ruta: ${tl.scenes.length} escenas</h4>
          <ol class="steps note">
            <li>Para cada escena <b>nueva</b>: en Patterns View pon a cada pista su cadena (mantén el primer patrón y pulsa el último; 8 = patrón vacío). Después, en Mixer View, mantén <b>Shift</b> y pulsa el pad de la escena.</li>
            <li>Las escenas marcadas «= N» son copias: mantén <b>Duplicate</b>, pulsa la escena N y luego la de destino.</li>
            ${tl.timer != null ? html`<li><b>${SONG_TRACKS[tl.timer].label}</b> no suena: su cadena de patrones vacíos (⏱) solo marca cuánto dura la escena. Sin ella, la escena duraría lo que la cadena más corta de la batería.</li>` : ''}
            <li>Encadena las escenas: mantén la <b>1</b> y pulsa la <b>${tl.scenes.length}</b>. Cada escena suena una vez y pasa a la siguiente.</li></ol>
          <div class="sg-rmw"><table class="t sg-rm"><tr><th>Esc.</th><th>Sección</th><th>Comp.</th>${SONG_TRACKS.map((tr, t) => (off.has(t) && t !== tl.timer ? '' : html`<th>${tr.label}</th>`))}</tr>
            ${rm.map((r) => html`<tr class="${r.same ? 'dup' : ''}"><td class="mono">${r.scene}</td><td>${L[r.id] || r.id}${r.of > 1 ? html` <span class="dimc">${r.copy + 1}/${r.of}</span>` : ''}${r.end ? html` <span class="dimc" title="Última escena de la sección: el groove remata con A’ y fill">· remate</span>` : ''}</td><td class="mono">${r.bars}</td>${r.same ? html`<td class="mono dimc" colspan="${r.chains.filter((c, t) => !off.has(t) || t === tl.timer).length}">= ${r.same} (Duplicate)</td>` : r.chains.map((c, t) => (off.has(t) && t !== tl.timer ? '' : html`<td class="mono ${c ? '' : 'dimc'}">${c || '8'}</td>`))}</tr>`)}</table></div>
        </div>
        <div class="box sg-tips"><h3>Para que impacte</h3><h4 class="mlabel">${st.name}</h4><ul class="hints">${st.tips.map((x) => html`<li>${x}</li>`)}</ul><h4 class="mlabel" style="margin-top:12px">Siempre</h4><ul class="hints">${SG_TIPS.map((x) => html`<li>${x}</li>`)}</ul></div>
      </div>
    </div>
  </div></div>`;
}

// ---------- patches de la canción ----------
async function sgLoadPatches() {
  const s = sgState(), ss = S.dev.session; let wait = 0;
  for (const t of [0, 1]) { const p = s.patches[t] && lib.byId(s.patches[t]); if (p && ss) { const v = lib.replacementOf?.(p) || p; ss.sendPatch(v.payload, t); wait = (S.dev.patchDelay ?? 80) + 60; } }
  if (wait) await waitMs(wait);
}

// ---------- grabación guiada ----------
// v3.20: la misma grabación sirve para las canciones de Circuit Tracks y para su parte de una canción a dúo.
// ctx: { fam, tl, off (pistas que no se graban), steps, tempo, keyName, loadPatches, hasPatches, recorded (patrón → true), onSave }
async function sgRecord() {
  const s = sgState();
  return sgRecordWith({ fam: s.fam, tl: sgTl(), off: sgOff(), steps: s.steps, tempo: s.tempo, keyName: songKeyName(s.root, s.scale), loadPatches: sgLoadPatches, hasPatches: s.patches.some(Boolean), recorded: s.recorded, onSave: sgSave });
}
async function sgRecordWith(ctx) {
  const ss = S.dev.session; if (!ss || S.recording) return;
  const { fam, tl, off, steps, tempo } = ctx, slots = usedSlots(tl), on = SONG_TRACKS.filter((_, t) => !off.has(t)).map((x) => x.label);
  const ok = await modal('Grabar la canción en Circuit Tracks', html`<ol class="steps">
    <li>Abre un <b>proyecto vacío</b> en Circuit Tracks: la grabación se suma a lo que haya.</li>
    <li>Pon la escala del proyecto en <b>${ctx.keyName}</b> (Scale View) o en <b>Chromatic</b>, y el tempo en <b>${tempo} BPM</b>.</li>
    ${steps === 32 ? html`<li><b>32 pasos:</b> en cada pasada la herramienta te recordará alargar el patrón a 32 pasos en cada pista antes de grabar. Si no, Circuit Tracks lo toca de 16 y la segunda mitad se graba encima de la primera.</li>` : html`<li>Patrones de <b>16 pasos</b>: no hay que preparar nada (es la longitud del proyecto vacío).</li>`}
    <li>Deja las pistas sin cadenas (un solo patrón elegido en cada una) mientras grabas.</li>
    <li>Comprueba que <b>Clock Rx</b> está activado (Setup View; viene activado de fábrica).</li>
    <li>Después, para cada patrón, la herramienta te pedirá que lo elijas en todas las pistas (${on.join(', ')}) en Patterns View y que pulses <b>REC</b> (sin Play).</li>
    ${ctx.hasPatches ? html`<li>Antes de empezar se cargan los patches elegidos en Synth 1 y 2 (solo RAM: guarda el proyecto con Save al acabar).</li>` : ''}</ol>`,
  [{ label: 'Cancelar', value: false }, { label: 'Empezar', primary: true, value: true }]);
  if (!ok) return;
  sgStopNow(); patStopNow();
  await ctx.loadPatches?.();
  const chans = sgChannels(), dch = S.dev.chDrum ?? 9;
  for (let i = 0; i < slots.length; i++) {
    const k = slots[i];
    const go = await modal(`Patrón ${k + 1} · ${SLOT_ROLES[k]}`, html`<p class="note">Pasada ${i + 1} de ${slots.length}.</p><ol class="steps">
      <li>En Patterns View, elige el <b>patrón ${k + 1}</b> en cada pista: ${on.join(', ')}.</li>
      ${steps === 32 ? html`<li>En cada una de esas pistas (con su patrón ${k + 1} a la vista), mantén <b>Duplicate</b> y pulsa <b>Step Page</b>: el patrón pasa a 32 pasos (está vacío, no copia nada). Si Step Page ya alterna azul y naranja, ya mide 32.</li>` : ''}
      <li>Pulsa <b>REC</b> en Circuit Tracks (sin Play).</li>
      <li>Pulsa «Grabar patrón ${k + 1}».</li></ol>
      ${k === 2 ? html`<p class="note">El patrón 3 es igual que el 2 (así el groove repite A). Puedes grabarlo igual o, más rápido, copiarlo en Circuit Tracks: en Patterns View, mantén <b>Duplicate</b>, pulsa el patrón 2 y después el 3 en cada pista, y salta esta pasada.</p>` : ''}`,
    [{ label: 'Terminar aquí', value: 'stop' }, { label: 'Saltar', value: 'skip' }, { label: `● Grabar patrón ${k + 1}`, primary: true, value: 'rec' }]);
    if (!go || go === 'stop') break;
    if (go === 'skip') continue;
    const events = slotEvents(fam, k, { channels: chans, drumChannel: dch, off });
    const r = ss.recordPattern(events, { tempo, steps, swing: 0, lead: 250 });
    S.recording = true; rerender();
    toast(`● Grabando el patrón ${k + 1} (${steps} pasos)…`, Math.max(1500, r.end - performance.now()));
    await waitMs(Math.max(0, r.end - performance.now() + 150));
    S.recording = false; ctx.recorded[k] = true; ctx.onSave?.(); rerender();
  }
  const done = slots.filter((k) => ctx.recorded[k]).length;
  if (done) await modal('Patrones grabados', html`<p>${done} de ${slots.length} patrones grabados. Ahora monta las escenas con la hoja de ruta (la tienes en la sección y en «Descargar hoja de ruta») y guarda el proyecto con <b>Save</b>.</p>`);
}

// ---------- hoja de ruta y .mid ----------
function sgSheet() {
  const s = sgState(), tl = sgTl(), L = SG_SEC(), off = sgOff(), st = SG_STRAT[s.strategy];
  const cols = SONG_TRACKS.map((tr, t) => (off.has(t) ? null : tr.label)), w = 9;
  const keep = (t) => !off.has(t) || t === tl.timer;
  const rows = songRoadmap(s.fam, tl, s.tempo).map((r) => [String(r.scene).padStart(3), ((L[r.id] || r.id) + (r.of > 1 ? ` ${r.copy + 1}/${r.of}` : '') + (r.end ? ' ' + '· remate' : '')).padEnd(18), String(r.bars).padStart(4), ...(r.same ? [`= escena ${r.same} (Duplicate)`] : r.chains.map((c, t) => (keep(t) ? (c || '8').padEnd(w) : null)))].filter((x) => x != null).join('  '));
  const head = ['Esc.', 'Sección'.padEnd(18), 'Comp.', ...SONG_TRACKS.map((tr, t) => (keep(t) ? tr.label.padEnd(w) : null)).filter(Boolean)].join('  ');
  const slots = usedSlots(tl).map((k) => `  ${k + 1}  ${SLOT_ROLES[k]}`);
  const txt = [`${st.name} · ${DRUM_STYLES[s.style]?.label || s.style} · ${songKeyName(s.root, s.scale)} · ${s.tempo} BPM · ${tl.bars} compases · semilla ${s.seed}`, '',
    'Patrones de cada pista (los graba la herramienta):', ...slots, '  8  Silencio (vacío)', '',
    'Escenas (cadena de patrones de cada pista; 8 = silencio; ⏱ = patrones vacíos que marcan la duración):', head, ...rows, '',
    `Encadena las escenas 1–${tl.scenes.length}: mantén la 1 y pulsa la ${tl.scenes.length}. Cada escena suena una vez.`, '', 'Consejos', ...st.tips.map((x) => '- ' + x), ...SG_TIPS.map((x) => '- ' + x)].join('\n');
  download(`Hoja de ruta - ${safeFile(st.name + ' ' + s.seed)}.txt`, txt, 'text/plain');
}
function sgMidi() {
  const s = sgState(), tl = sgTl(), st = SG_STRAT[s.strategy];
  const bytes = songToMidi(s.fam, tl, { tempo: s.tempo, channels: sgChannels(), drumChannel: S.dev.chDrum ?? 9, drumMap: s.drumMap, name: st.name, off: sgOff() });
  download(`${safeFile(st.name + ' ' + (DRUM_STYLES[s.style]?.label || s.style) + ' ' + s.seed)}.mid`, bytes, 'audio/midi');
}

// después de un cambio: si el trozo elegido ya no cabe en la canción, se quita (y se para)
function sgFix({ stop = false } = {}) {
  const T = SOLO_DECK.T;
  if (stop || (T.sel && T.sel.to > soloCur().tl.bars * 16)) { SOLO_DECK.stop(); T.sel = null; }
  rerender();
}
Object.assign(A, {
  sgStrat: (el) => { const s = sgState(); s.strategy = el.dataset.v; s.reshuffle = 0; sgRegen({ keepFam: true }); sgFix({ stop: true }); },
  sgNew: () => { const s = sgState(); s.seed++; s.reshuffle = 0; sgRegen(); sgFix({ stop: !SOLO_DECK.T.sel }); },
  sgPats: () => { const s = sgState(); s.seed++; sgRegen({ keepSections: true }); sgFix(); },
  sgStruct: () => { const s = sgState(); s.reshuffle++; sgRegen({ keepFam: true }); sgFix({ stop: true }); },
  sgLock: (el) => { const s = sgState(), i = +el.dataset.i; s.locked = s.locked.includes(i) ? s.locked.filter((x) => x !== i) : [...s.locked, i]; sgSave(); rerender(); },
  sgStop: () => { sgStopNow(); rerender(); },
  sgRec: () => sgRecord(),
  sgSheet: () => sgSheet(),
  sgMidi: () => sgMidi(),
  sgMore: () => { S.sgMore = !S.sgMore; rerender(); },
});
document.addEventListener('change', (e) => {
  const el = e.target; if (el.dataset.act !== 'sgSet') return;
  const s = sgState(), k = el.dataset.k, v = el.value;
  let stop = true;
  if (k === 'style') { s.style = v; s.styles = [...(SONG_SYNTH_STYLES[v] || s.styles)]; if (!s.tempoTouched) s.tempo = DRUM_STYLES[v]?.tempo || s.tempo; sgRegen(); }
  else if (k === 'tempo') { s.tempo = Math.max(40, Math.min(240, +v || 128)); s.tempoTouched = true; if (s.fam) s.fam.tempo = s.tempo; sgSave(); }
  else if (k === 'root' || k === 'scale') { s[k] = k === 'root' ? +v : v; sgRegen(); }
  else if (k === 'steps') { s.steps = +v; s.locked = []; sgRegen(); }
  else if (k === 'density') { s.density = +v; sgRegen(); }
  else if (/^st\d$/.test(k)) { s.styles = [...s.styles]; s.styles[+k[2]] = v; s.locked = s.locked.filter((x) => x !== +k[2]); sgRegen({ keepSections: true }); stop = false; }
  else if (/^midi\d$/.test(k)) { s.midi = [...s.midi]; s.midi[+k[4]] = el.checked; s.recorded = {}; sgSave(); }
  else if (k === 'drumMap') { s.drumMap = v; sgSave(); return; }
  else return;
  sgFix({ stop });
});
