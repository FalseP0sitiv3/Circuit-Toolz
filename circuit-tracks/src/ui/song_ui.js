// Circuit Tracks · sección Canciones (v2.7). Se empaqueta después de app.js, en el mismo ámbito.
// De patrones sueltos a una canción entera: estrategia de arreglo, 8 patrones por pista, escucha en el equipo,
// grabación guiada patrón a patrón, hoja de ruta para montar las escenas y .mid de la canción para Ableton.
// v3.23: la canción se ve troceada por patrones y se escucha por trozos en bucle, con loops para lanzar en directo
// (makeDeck, común con «Circuit Tracks + Circuit Rhythm»); el sonido de cada carril se elige en el propio carril, del
// pack; y Circuit Rhythm puede sonar a la vez (su patrón con el reloj, o el de su herramienta) en Patrones y Canciones.
// v4.0: se compone desde una idea común (core/compose.js): tipo de canción, armonía, frase y figuras; «Ideas» enseña varias
// opciones por pista para elegir de oído; la estructura se edita sección a sección; se puede deshacer, guardar varias
// canciones, escuchar en el ordenador sin equipo y guardar la canción como proyecto del pack.
// v4.2: cada sección puede llevar otra figura en cada pista (core/parts.js); la línea de tiempo y su panel, en sections_ui.js.
import { songFamily, arrange, songTimeline, songNotes, slotEvents, usedSlots, songToMidi, songRoadmap, songKeyName, mixEnergy, SONG_TRACKS, SLOT_ROLES, STRATEGY_IDS, SEC_IDS } from '../core/song.js';
import { KINDS, KIND_IDS, FIGS, FIG_IDS, FIG_GROUPS, DRUMS, DRUM_IDS, laneIdeas, nextIdea, muHash, muProgList, muProgText, muChordNames } from '../core/compose.js';
import { SketchOut, sketchKind, SKETCH_KINDS } from '../core/sketch.js';
import { partsAuto, partsCarry, partsCompile, partsFail, partsOf, partsPrune, partsRemake } from '../core/parts.js';
import { muSweep, muLift, muCurve, muMixEnergy } from '../core/struct.js';
import { drumPadName, drumFit } from '../core/drumkit.js';
import { macroDestInfo } from '../core/params.js';
import { STYLES, DRUM_STYLES, SCALES, NOTE_NAMES_ES, DRUM_NOTES } from '../core/patterns.js';
import { writeTracksProject } from '../core/ctproject.js';
import { duoSegEvents, duoQueue, duoSegAt, duoClipLen, duoLoopsClean, DuoPlayer, DUO_SLOT_TAG, DUO_MAX_LOOPS, DUO_SCALE_IDS, LINK_KEY, LINK_MODES, linkClean, linkTile } from '../core/duo.js';

const SG_SEC = () => ({ intro: 'Intro', intro2: 'Intro 2', bassin: 'Entra el bajo', tension: 'Tensión', build: 'Build', drop: 'Drop', break: 'Break', break2: 'Break 2', drop2: 'Drop 2 (groove B)', outro: 'Outro', outro2: 'Outro 2',
  add: 'Suma', peak: 'Cumbre', sub: 'Resta', groove: 'Groove', base: 'Base', full: 'Completo', fullb: 'Completo B', up: 'Subida', top: 'Cresta', down: 'Bajada', verse: 'Estrofa', pre: 'Antesala', chorus: 'Estribillo', bridge: 'Puente', calm: 'Calma', breath: 'Respiro', end: 'Final' });
const SG_STRAT = {
  dj: { name: 'De pista (DJ)', desc: 'Intro y outro solo con ritmo para mezclar, build, drop, break y un segundo drop con el groove B.',
    tips: ['Las intros y outros llevan solo bombo y charles: así se mezcla con otro tema sin choques de bajo.', 'El bajo (Synth 1) entra en la tercera sección: el oído ya está asentado y se nota más.', 'El segundo drop usa el groove B: misma energía, otra figura, el oyente no se cansa.'] },
  hypnotic: { name: 'Hipnótico', desc: 'Suma un elemento cada 8 compases y luego los va quitando. Sin grandes cortes: la tensión sale de la repetición.',
    tips: ['Mueve despacio una macro de filtro de Synth 1 durante toda una sección: es la variación que pide este estilo.', 'El único break es corto: en este estilo un corte largo rompe el trance.', 'Prueba la probabilidad de los pasos de Drum 3 y 4 en Circuit Tracks: repetición sin monotonía.'] },
  peak: { name: 'Peak time', desc: 'Intro corta, drop pronto, break con build y dos drops seguidos. Para el momento álgido de una sesión.',
    tips: ['El build de 4 compases antes del último drop es un golpe de efecto: no lo alargues.', 'En el build, sube el filtro maestro de Circuit Tracks y suéltalo en el primer tiempo del drop.', 'Mete el envío a reverb en el último compás del break: el drop entra más seco y pega más.'] },
  melodic: { name: 'Techno melódico', desc: 'Groove largo, break con la melodía sola, tensión, build y un drop largo que acaba en el groove B.',
    tips: ['En el break, la melodía de Synth 2 se queda sola: elige un patch con cola larga y ábrele el filtro poco a poco.', 'Si tienes un sinte en MIDI 1, que sostenga el pad del break.', 'Un drop pega más cuanto más vacío y largo es el break que lo precede.'] },
  waves: { name: 'Oleadas', desc: 'Tres subidas, cada una más alta que la anterior, con bajadas cortas entre ellas.',
    tips: ['En cada bajada deja una sola cosa sonando: la ola siguiente se nota más.', 'Guarda el groove B para la última ola.'] },
  journey: { name: 'Viaje', desc: 'Crece sin parar durante casi todo el tema y llega a lo más alto al final.',
    tips: ['Todo entra despacio: no tengas prisa por abrir los filtros.', 'La cumbre llega tarde a propósito. Es el único momento con todo sonando.'] },
  double: { name: 'Dos breaks', desc: 'Un primer break corto con su drop y, más tarde, otro largo que prepara el drop final.',
    tips: ['El primer drop suena sin el groove B: así el segundo sorprende.', 'El segundo break es solo melodía: quita también los charles.'] },
  verse: { name: 'Estrofa y estribillo', desc: 'Como una canción: la estrofa lleva el groove A, el estribillo el B, y hay un puente antes del último.',
    tips: ['El estribillo es el groove B: si lo quieres más reconocible, elige para Synth 2 una idea con pocas notas.', 'El puente baja del todo: es lo que da sentido al último estribillo.'] },
  calm: { name: 'Empieza en calma', desc: 'La melodía sola al principio, sin bombo; el ritmo llega después y al final vuelve la calma.',
    tips: ['Los 16 primeros compases son solo melodía: elige un patch que aguante sin nada debajo.', 'El final repite el principio: cierra el círculo.'] },
  tool: { name: 'Para mezclar (sin break)', desc: 'Groove continuo que alterna A y B sin cortes: para mezclar encima o improvisar.',
    tips: ['Aquí no hay drop: la diferencia la haces tú con silencios y filtros.', 'Alterna A y B a tu ritmo lanzando las escenas a mano.'] },
  short: { name: 'Tema corto', desc: 'La forma completa en poco más de dos minutos: para bocetos rápidos y redes.',
    tips: ['Sirve para comprobar si una idea aguanta antes de alargarla.'] },
  live: { name: 'Directo (escenas)', desc: 'Ocho escenas de 8 compases para lanzarlas a mano: base, groove, bajo, completo, B, break, build y drop.',
    tips: ['Lanza las escenas a mano: el orden lo decides tú en directo.', 'Silencia y vuelve a activar pistas en Mixer View para alargar cualquier escena.', 'La escena Build es corta a propósito: úsala solo antes de un Drop.'] },
};
const SG_CUSTOM = { name: 'Tu estructura', desc: 'Hecha por ti, sección a sección. Elige otra de la lista para volver a empezar.', tips: ['Si una sección no funciona, prueba a quitar una pista antes que a añadir otra.'] };
const sgStratOf = (s) => (s.custom ? SG_CUSTOM : SG_STRAT[s.strategy] || SG_STRAT.dj);
const SG_TIPS = ['Empieza por un trozo: pon en bucle el drop, elige en «Ideas» el bajo, luego Synth 2 y deja la batería para el final.',
  'Repetición antes que variedad: la batería repite su groove A y solo remata al final de la sección. El cambio fuerte llega con la sección siguiente.',
  'Contraste antes que volumen: un break sin bombo hace que el drop pegue más que subir el nivel.',
  'Cambia de figura en una o dos pistas, no en todas: un arpegio en la intro y acordes en el estribillo se notan más si lo demás se queda.',
  'Cuando algo te guste, ciérralo con el candado y sigue buscando lo demás.'];
const SG_SYNTH_CATS = [['bass'], ['lead', 'stab', 'arp', 'pluck', 'chords', 'keys', 'sequence'], ['pad', 'strings', 'chords'], ['drone', 'fx', 'transition']];

// ---------- la canción: estado, deshacer y canciones guardadas ----------
const SG_BLANK = () => ({ v: 2, kind: 'hypnotic', strategy: 'hypnotic', seed: 1 + Math.floor(Math.random() * 900), pseed: null, steps: 16, density: 0.5, root: 9, scale: 'minor', tempo: KINDS.hypnotic.tempo, swing: null, harm: 'auto', phrase: 'auto', style: 'auto', figs: {}, lanes: {}, midi: [false, false], locked: [], reshuffle: 0, custom: false, vary: 1, cut: 'auto', prob: 1, move: { master: true, synth: true, amt: 0.6, knob: ['auto', 'auto'] }, patches: ['', ''], drums: [null, null, null, null], recorded: {}, fam: null, sections: null, drumMap: 'circuit', proj: 1 });
// Una canción hecha antes de la 4.0 se abre tal cual (sus patrones y su estructura) y queda guardada en «Mis canciones»
function sgMigrate(sv) {
  const kind = { techno: 'hypnotic', rumble: 'dark', house: 'house', minimal: 'minimal', breakbeat: 'breaks', electro: 'electro', industrial: 'industrial', halftime: 'slow', euclid: 'hypnotic' }[sv.style] || 'hypnotic';
  const s = { ...SG_BLANK(), strategy: sv.strategy, seed: sv.seed, steps: sv.steps, density: sv.density, root: sv.root, scale: sv.scale, tempo: sv.tempo, kind, midi: sv.midi, locked: sv.locked || [], patches: sv.patches || ['', ''], drums: sv.drums || [null, null, null, null], recorded: sv.recorded || {}, drumMap: sv.drumMap || 'circuit', tempoTouched: true, scaleTouched: true, stratTouched: true, swing: 50 };
  if (sv.fam) s.fam = { ...sv.fam, figs: [...(sv.styles || []), sv.style, sv.style, sv.style, sv.style] };
  s.sections = sv.sections || null;
  return s;
}
function sgState() {
  if (!S.song) {
    const sv = lib.settings.song;
    if (sv && sv.v === 2) S.song = { ...SG_BLANK(), ...sv };
    else if (sv && sv.v === 1) {
      S.song = sgMigrate(sv);
      if (S.song.fam && S.song.sections && !(lib.settings.songs || []).length) { const x = { id: 'C' + Date.now().toString(36), name: 'Canción anterior', at: Date.now(), song: S.song }; lib.settings.songs = [x]; lib.store.putMany('settings', [{ id: 'songs', value: [x] }]); }
    } else S.song = SG_BLANK();
  }
  return S.song;
}
const sgOff = () => { const s = sgState(); return new Set([2, 3].filter((t) => !s.midi[t - 2])); };
const sgOpts = (s) => ({ kind: s.kind, seed: s.seed, pseed: s.pseed, steps: s.steps, density: s.density, root: s.root, scale: s.scale, tempo: s.tempo, harm: s.harm, phrase: s.phrase, style: s.style, figs: s.figs, lanes: s.lanes, locked: new Set(s.locked), prev: s.fam, cv: s.fam && s.fam.cv !== 2 ? 1 : 2 }); // una canción de antes de la 4.3 sigue con su compositor
const sgArr = (s) => arrange(s.strategy, s.seed, { reshuffle: s.reshuffle, grow: s.fam?.cv === 2 });
const sgSwing = (s = sgState()) => s.swing ?? s.fam?.idea?.swing ?? 50;
// Deshacer: se guarda la canción antes de cada cambio (solo en esta sesión)
const SGH = { undo: [], redo: [] };
const sgSnap = () => { const s = sgState(); return { ...s }; };
// v4.1.1: el sonido de cada carril no es parte de la canción: deshacer no lo cambia, salvo al volver de «Abrir» (snd)
function sgPush(snd = false) { SGH.undo.push({ song: sgSnap(), snd }); if (SGH.undo.length > 60) SGH.undo.shift(); SGH.redo = []; }
function sgTravel(from, to) {
  const x = from.pop(); if (!x) return; const { patches, drums } = sgState();
  to.push({ song: sgSnap(), snd: x.snd }); S.song = x.snd ? x.song : { ...x.song, patches, drums }; SGI.cache = null; sgOctBack(S.song); sgSketchSync(); sgSave(); sgFix();
}
// part: qué parte de la idea cambia ('all' para una canción nueva; ver nextIdea en core/compose.js)
function sgRegen({ keepFam = false, keepSections = false, only = null, part = 'all', t = 0, reseed = false } = {}) {
  const s = sgState(), o = sgOpts(s), was = s.fam, old = s.sections, newSecs = (!keepSections && !s.custom) || !old, off = sgOff();
  if ((!keepFam && part === 'all') || !was) { o.cv = 2; sgOctOn(s); } // canción nueva: el compositor de ahora y cada figura en el registro de su patch
  if (!keepFam || !was) { s.fam = songFamily({ ...o, only: only && was ? only : null, idea: part === 'all' ? null : nextIdea(o, was?.idea, part, t) }); s.recorded = {}; }
  if (newSecs) s.sections = sgArr(s);
  // v4.2 · las figuras de cada sección. Canción nueva con su estructura: otras, según «Cambios entre secciones» (las de las
  // pistas con candado se quedan). Si cambia solo la estructura o solo las notas, las mismas figuras.
  if (was && s.fam !== was) {
    const fresh = part === 'all' && !newSecs, keep = part === 'all' && newSecs ? { ...was, parts: Object.fromEntries(Object.entries(was.parts || {}).filter(([k]) => o.locked.has(+k))) } : was;
    s.fam = partsRemake(o, keep, s.fam, { locked: o.locked, only, fresh, reseed, sections: s.sections });
  }
  if (newSecs) {
    const all = part !== 'all' || keepFam, ts = [0, 1, 2, 3, 4, 5, 6, 7].filter((k) => all || o.locked.has(k)); if (old) s.sections = partsCarry(old, s.sections, ts);
    if (!all || !sgHasParts(s)) Object.assign(s, partsAuto(o, s.fam, s.sections, { amount: s.vary, off, locked: o.locked }));
  }
  Object.assign(s, partsPrune(s.fam, s.sections));
  sgSketchSync(); sgSave();
}
// «Cambios entre secciones»: reparte otra vez las figuras, sobre la estructura de la lista o sobre la tuya
function sgRevary() {
  const s = sgState(), o = sgOpts(s), lk = [...o.locked], old = s.sections; s.fam = { ...s.fam, parts: Object.fromEntries(Object.entries(s.fam.parts || {}).filter(([k]) => o.locked.has(+k))) };
  s.sections = partsCarry(old, s.custom ? old.map(({ alt, ...x }) => x) : sgArr(s), lk);
  Object.assign(s, partsAuto(o, s.fam, s.sections, { amount: s.vary, off: sgOff(), locked: o.locked, wake: !s.custom })); Object.assign(s, partsPrune(s.fam, s.sections)); s.recorded = {}; SGI.cache = null; sgSketchSync(); sgSave();
}
// v4.1 · Probabilidad: los golpes suaves de charles y percusión no suenan siempre (1: tres de cada cuatro vueltas; 2: la mitad),
// así la repetición cambia sola. Los golpes con probabilidad puesta a mano en Patrones se respetan.
const SGP = { key: null, fam: null };
function sgFamP(s = sgState(), f = s.fam) {
  if (!s.prob) return f; if (SGP.fam && SGP.key === f && SGP.prob === s.prob) return SGP.fam;
  const p = s.prob === 2 ? 3 : 5, soft = (e) => (e.p == null && e.v < 80 ? { ...e, p } : e);
  Object.assign(SGP, { key: f, prob: s.prob, fam: { ...f, tracks: f.tracks.map((tr, t) => (t < 5 ? tr : tr.map((q, k) => ([1, 2, 3, 5].includes(k) && (t > 5 || k < 4) ? { ...q, notes: q.notes.map(soft) } : q)))) } }); return SGP.fam;
}
// v4.1 · Movimiento. El filtro general (canal 16, CC 74) abre en los breaks y quita graves en las subidas; el filtro de cada
// synth sigue la energía con la macro que lo mueve en su patch, desde la posición en que está guardada.
const sgMoveOf = (s = sgState()) => ({ master: true, synth: true, amt: 0.6, knob: ['auto', 'auto'], ...(s.move || {}) });
function sgFilterKnob(p) { // la primera macro que mueve la frecuencia del filtro: { k, base, dir }
  if (!p) return null; const pl = duoPayload(p); if (!pl) return null;
  for (let k = 0; k < 8; k++) for (let j = 0; j < 4; j++) { const o = 205 + 17 * k + 4 * j, d = macroDestInfo(pl[o]); if (pl[o] && d.off === 64 && pl[o + 3] !== 64) return { k, base: pl[204 + 17 * k], dir: pl[o + 3] > 64 ? 1 : -1 }; }
  return null;
}
function sgKnob(t, s = sgState()) {
  const mv = sgMoveOf(s), v = mv.knob?.[t] ?? 'auto', p = s.patches[t] && lib.byId(s.patches[t]), pl = p ? duoPayload(p) : null; if (v === 'off') return null;
  if (v === 'auto') return sgFilterKnob(p); const a = sgFilterKnob(p); return a && a.k === +v ? a : { k: +v, base: pl ? pl[204 + 17 * +v] : 64, dir: 1 };
}
const sgKnobAt = (kn, lift, amt) => Math.max(0, Math.min(127, Math.round(kn.base + kn.dir * lift * amt * 110)));
function soloMoves(a, b) {
  const s = sgState(), mv = sgMoveOf(s), secs = soloCur().tl.sections, out = []; if (!(mv.amt > 0)) return out;
  if (mv.master) for (const x of muCurve((k) => muSweep(secs, k, mv.amt), a, b)) out.push({ s: x.s, l: -1, dev: 'tracks', msg: [0xBF, 74, x.v] });
  if (mv.synth) for (const t of [0, 1]) {
    if (soloPC()) { for (const x of muCurve((k) => 64 + Math.round(muLift(secs, k) * mv.amt * 60), a, b)) out.push({ s: x.s, l: -1, dev: 'tracks', msg: [0xB0 | t, 74, x.v] }); continue; }
    const kn = sgKnob(t, s); if (kn) for (const x of muCurve((k) => sgKnobAt(kn, muLift(secs, k), mv.amt), a, b)) out.push({ s: x.s, l: -1, dev: 'tracks', msg: [0xB0 | sgChannels()[t], 80 + kn.k, x.v] });
  }
  return out;
}
function soloNeutral() {
  const s = sgState(), mv = sgMoveOf(s), out = []; if (!(mv.amt > 0)) return out;
  if (mv.master) out.push({ l: -1, dev: 'tracks', msg: [0xBF, 74, 64] });
  if (mv.synth) for (const t of [0, 1]) { if (soloPC()) { out.push({ l: -1, dev: 'tracks', msg: [0xB0 | t, 74, 64] }); continue; } const kn = sgKnob(t, s); if (kn) out.push({ l: -1, dev: 'tracks', msg: [0xB0 | sgChannels()[t], 80 + kn.k, kn.base] }); }
  return out;
}
// El recorrido del filtro general, dibujado sobre la energía (en unidades de 1000 × 34)
function sgMoveLine(secs, bars, amt) { if (!(amt > 0)) return ''; let d = ''; for (let k = 0; k <= bars * 4; k++) { const v = muSweep(secs, Math.min(bars * 16 - 1, k * 4), amt); d += `${k ? ' L' : 'M'}${((k * 1000) / (bars * 4)).toFixed(1)} ${(17 - (v - 64) * 0.3).toFixed(1)}`; } return `<path class="mv" d="${d}"/>`; }
function sgMoveBox(s) {
  const mv = sgMoveOf(s), pc = soloPC(), pick = (t) => { const kn = sgFilterKnob(s.patches[t] && lib.byId(s.patches[t])), v = String(mv.knob?.[t] ?? 'auto'); return html`<label class="lab">Synth ${t + 1}<select class="field" data-act="sgSet" data-k="mvk${t}">${[['auto', kn ? `Automática · M${kn.k + 1}` : 'Automática'], ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => [k, 'M' + (k + 1)]), ['off', 'Sin movimiento']].map(([x, l]) => html`<option value="${x}" ${v === String(x) ? 'selected' : ''}>${l}</option>`)}</select></label>`; };
  const none = mv.synth && !pc && ![0, 1].some((t) => sgKnob(t, s));
  return html`<h3 class="sg-h">Movimiento</h3>
      <label class="note"><input type="checkbox" class="chk" data-act="sgSet" data-k="mvmaster" ${mv.master ? 'checked' : ''}> El filtro general abre en los breaks y quita graves en las subidas</label>
      <label class="note"><input type="checkbox" class="chk" data-act="sgSet" data-k="mvsynth" ${mv.synth ? 'checked' : ''}> El filtro de los synths sigue la energía</label>
      ${mv.master || mv.synth ? html`<label class="lab" style="margin-top:6px">Cantidad <b>${Math.round(mv.amt * 100)} %</b><input type="range" min="0" max="1" step="0.05" value="${mv.amt}" data-act="sgSet" data-k="mvamt"></label>` : ''}
      ${mv.synth ? html`<div class="grid2">${pick(0)}${pick(1)}</div>` : ''}
      ${none ? html`<p class="note">Elige en su carril un patch con una macro en el filtro, o di aquí qué macro mover.</p>` : ''}`;
}
// Cambia solo unas pistas (figura o semilla) y deja el resto como está. Si cambia el bombo, el bajo se ajusta a él.
function sgLane(ts, pick) {
  const s = sgState(); sgPush();
  s.lanes = { ...s.lanes }; for (const t of ts) { if (pick) s.lanes[t] = { ...pick }; else delete s.lanes[t]; }
  if (pick?.pat) s.oct = { ...(s.oct || {}), ...Object.fromEntries(ts.filter((t) => t < 4).map((t) => [t, { k: 'own', v: 0, ...(pick.pat.eng != null ? { eng: pick.pat.eng } : {}) }])) };
  s.locked = s.locked.filter((t) => !ts.includes(t));
  const only = new Set(ts); if (ts.includes(4) && !s.locked.includes(0)) only.add(0);
  sgRegen({ keepSections: true, only, part: 'none' }); sgFix();
}
function sgSave() { saveSoon('song', () => S.song); }
function sgTl() { const s = sgState(), c = sgCmp(s); return songTimeline(s.sections, { off: sgOff(), steps: s.steps, ranges: c.ranges, stepsT: c.stepsT, cut: sgCut(s) }); }
// v4.3 · el corte antes del drop: el de la canción o el que elijas
const SG_CUT = { silence: 'Silencio', fill: 'Solo el remate de la caja y la percusión', hook: 'Solo la melodía', bass: 'Solo el bajo' };
const sgCut = (s = sgState()) => (s.cut === 'none' ? null : SG_CUT[s.cut] ? s.cut : s.fam?.idea?.cut || null);
function sgChannels() { const D = S.dev; return [D.channels[0], D.channels[1], D.chMidi?.[0] ?? 2, D.chMidi?.[1] ?? 3]; }
function sgPatchList(t) {
  const want = SG_SYNTH_CATS[t];
  const all = lib.faces();
  const fit = all.filter((p) => want.includes(effCat(p))).sort((a, b) => (b.meta.fav ? 1 : 0) - (a.meta.fav ? 1 : 0) || (b.meta.rating || 0) - (a.meta.rating || 0) || a.name.localeCompare(b.name));
  return fit.slice(0, 250);
}
// La escala sale del tipo de canción si no la has elegido tú ni has cerrado con candado un sintetizador (que cambiaría de notas)
const sgFreeScale = (s) => !s.scaleTouched && !s.locked.some((t) => t < 4);
// Qué toca una pista: tu patrón, por su nombre, o su figura
const sgPlays = (fam, t) => fam.names?.[t] || figLabel(fam.figs?.[t]);
const figLabel = (f) => FIGS[f]?.label || DRUMS[f]?.label || STYLES[f]?.label || DRUM_STYLES[f]?.label || '';
// Nombre de una canción: tipo, acordes y tempo
const sgName = (s = sgState()) => `${KINDS[s.kind]?.label || 'Canción'} · ${s.fam?.idea ? muChordNames(s.scale, s.root, [...new Set(s.fam.idea.H)].slice(0, 4)) : songKeyName(s.root, s.scale)} · ${s.tempo}`;

// ---------- escuchar en el ordenador (boceto) ----------
const sgKind = (t, fig) => sketchKind(fig || '', FIGS[fig]?.group || (t ? 'mel' : 'bass'));
const SK = SketchOut.available ? new SketchOut() : null;
function sgSketchSync() { const s = S.song; if (!SK || !s?.fam) return; SK.kinds = [0, 1, 2, 3].map((t) => sgKind(t, s.fam.figs?.[t])); if (SK.ac) SK.setTempo(s.tempo); }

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
const DK_SLOT_TXT = ['ligero (intro o break)', 'A', 'A', 'A′ (remate)', 'fill', 'B', 'build', '']; // por papel (x.k) o, en el dúo, por número de patrón
function makeDeck(cfg) {
  const T = { player: null, mutes: new Set(), solo: null, segs: [], sel: null, len: 2, quant: 'loop', playing: null, raf: 0, loops: null };
  const a = cfg.acts, dk = { T, cfg };
  dk.mutes = () => (T.solo == null ? T.mutes : new Set(cfg.laneIds().filter((l) => l !== T.solo)));
  // v4.1: además de notas, controles (el movimiento de filtros). Un loop guardado suena sin movimiento.
  const still = () => cfg.neutral?.() || [];
  const ev = (x, y) => [...T.segs.filter((g) => g.clip.kind === 'loop' && g.at >= x && g.at < y).flatMap((g) => still().map((e) => ({ ...e, s: g.at }))), ...duoSegEvents(T.segs, null, null, x, y, dk.mutes(), cfg.songEv).map((e) => (e.msg ? e : cfg.midi(e)))];
  dk.loops = () => (T.loops ||= duoLoopsClean(cfg.loadLoops()));
  dk.saveLoops = (arr) => { T.loops = duoLoopsClean(arr); cfg.saveLoops(T.loops); };
  dk.stop = () => { const was = !!T.playing, outs = T.player?.o?.outs, notes = T.playing === 'notes'; if (T.player) T.player.stop(); if (notes && outs) for (const e of still()) for (const d of [0, 190]) try { outs[e.dev]?.send(e.msg, performance.now() + d); } catch { /* el puerto ya no está */ } T.playing = null; T.segs = []; cancelAnimationFrame(T.raf); if (was) cfg.onStop?.(); };
  dk.start = async (segs, { to = Infinity } = {}) => {
    const o = cfg.outs(); if (o.blocked) { toast(o.blocked, 5000); rerender(); return false; }
    dk.stop(); cfg.stopOthers?.();
    await cfg.prepare?.(o);
    T.segs = segs; T.player ||= newPlayer();
    const r = T.player.play({ outs: o.outs, mode: 'notes', tempo: cfg.tempo(), swing: cfg.swing(), from: 0, to, loop: false, channels: cfg.channels(), events: ev,
      onEnd: () => { for (const e of still()) try { o.outs[e.dev]?.send(e.msg, performance.now() + 30); } catch { /* sin puerto */ } T.playing = null; T.segs = []; cancelAnimationFrame(T.raf); cfg.onStop?.(); if (S.view === 'songs') rerender(); } });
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
      const next = T.segs.find((x) => x.at > p && x !== at?.seg); // en cola hasta que suena, no hasta que se envía
      if (lbl && at) lbl.textContent = (clip.kind === 'song' ? `compás ${Math.floor((clip.from + at.rel) / 16) + 1} de ${total / 16}` : `loop «${clip.loop.name}» · vuelta ${at.round + 1}`) + (next ? ' · después: ' + (next.clip.kind === 'loop' ? '«' + next.clip.loop.name + '»' : dkBars(next.clip.from, next.clip.to)) : '');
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
  dk.move = (dir) => { const s = T.sel; if (!s) return; if (cfg.moveSec?.(dir, s)) return; const n = s.to - s.from, total = cfg.total(); let x = s.from + dir * n; if (x < 0) x = 0; if (x + n > total) x = Math.max(0, total - n); if (x !== s.from) dk.select(x, x + n); };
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
    const total = cfg.total(), bars = total / 16, step = bars > 64 ? 8 : 4, secs = cfg.sections(), shape = sgShapePath(secs, 1000, 34), on = cfg.secOn?.() ?? null;
    return html`<div class="sg-lane sg-head"><span class="sg-lh"></span><div class="duo-cells duo-secs">${secs.map((x) => html`<button class="sg-sec ${on === x.index ? 'on' : ''}" style="left:${pct(x.start * 16)}%;width:${pct(x.bars * 16)}%" data-act="${a.sec}" data-i="${x.index}" title="${cfg.secTitle?.(x, L) || 'Esta sección en bucle'}"><b>${L[x.id] || x.id}</b><small>${cfg.secSmall(x)}</small></button>`)}</div></div>
      <div class="sg-lane duo-ruler"><span class="sg-lh"><small>Compás</small></span><div class="duo-cells">${Array.from({ length: bars }, (_, k) => html`<i class="duo-bar ${k % step === 0 ? 'q' : ''}" style="left:${pct(k * 16)}%;width:${pct(16)}%" data-act="${a.bar}" data-k="${k}" title="${dkBars(k * 16, (k + T.len) * 16)} en bucle">${k % step === 0 ? k + 1 : ''}</i>`)}</div></div>
      <div class="sg-lane sg-energy"><span class="sg-lh"><small>Energía</small></span><svg class="sg-curve" viewBox="0 0 1000 34" preserveAspectRatio="none" aria-hidden="true">${secs.slice(1).map((x) => html`<line x1="${(x.start * 1000) / bars}" x2="${(x.start * 1000) / bars}" y1="0" y2="34"/>`)}<path class="a" d="${shape.area}"/><path class="l" d="${shape.line}"/>${raw(cfg.moveLine ? cfg.moveLine(bars) : '')}</svg></div>`;
  };
  dk.laneCls = (l, off) => ['sg-lane', 'duo-l', dk.mutes().has(l) ? 'muted' : '', T.solo === l ? 'solo' : '', off ? 'off' : ''].join(' ');
  dk.nameBtn = (l, nm) => html`<button class="duo-name" data-act="${a.mute}" data-i="${l}" title="Clic: silenciar · Mayús+clic: solo" aria-pressed="${dk.mutes().has(l)}">${nm}</button>`;
  dk.cells = (list, cls, nm) => html`<div class="duo-cells">${(list || []).map((x) => html`<i class="duo-b s${x.k ?? x.slot} ${cls}" style="left:${pct(x.s)}%;width:${pct(x.len)}%" data-act="${a.block}" data-a="${x.s}" data-b="${x.s + x.len}" title="${nm} · ${DK_SLOT_TXT[x.k ?? x.slot]} · ${dkBars(x.s, x.s + x.len)}">${DUO_SLOT_TAG[x.k ?? x.slot]}</i>`)}</div>`;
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
    <p class="note sg-keys"><kbd>Espacio</kbd> escuchar / parar · <kbd>←</kbd> <kbd>→</kbd> el trozo anterior / siguiente · <kbd>-</kbd> <kbd>+</kbd> más corto / más largo · <kbd>G</kbd> guardar loop · <kbd>1</kbd>–<kbd>9</kbd> lanzar un loop · <kbd>Esc</kbd> quitar el trozo · <kbd>N</kbd> otra canción · <kbd>P</kbd> otros patrones · <kbd>E</kbd> otra estructura${cfg.moreKeys ? cfg.moreKeys() : ''}</p>`;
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
    [a.block]: (el, e) => { let [x, y] = cfg.blockAt?.(el, e) || [+el.dataset.a, +el.dataset.b]; if (e?.shiftKey && T.sel) { x = Math.min(x, T.sel.from); y = Math.max(y, T.sel.to); } dk.select(x, y); },
    [a.bar]: (el, e) => { const k = +el.dataset.k; if (e?.shiftKey && T.sel) dk.select(Math.min(k * 16, T.sel.from), Math.max((k + 1) * 16, T.sel.to)); else dk.select(k * 16, (k + T.len) * 16); },
    [a.sec]: (el) => { const x = cfg.sections().find((y) => y.index === +el.dataset.i); if (x) { cfg.onSec?.(x.index); dk.select(x.start * 16, (x.start + x.bars) * 16); } },
    [a.len]: (el) => { T.len = +el.dataset.v; if (T.sel) dk.select(T.sel.from, T.sel.from + T.len * 16); else rerender(); },
    [a.quant]: (el) => { T.quant = el.dataset.v === 'bar' ? 'bar' : 'loop'; rerender(); },
    [a.clear]: () => dk.clear(),
    [a.save]: () => dk.saveLoop(),
    [a.launch]: (el) => dk.launch(+el.dataset.i),
    [a.del]: (el) => { const i = +el.dataset.i, lp = dk.loops()[i]; if (!lp) return; dk.saveLoops(dk.loops().filter((_, k) => k !== i)); rerender(); toastAct(`Quitado «${lp.name}».`, 'Deshacer', () => { const arr = [...dk.loops()]; arr.splice(Math.min(i, arr.length), 0, lp); dk.saveLoops(arr); rerender(); }); },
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
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (k === 'z' || k === 'y') && dk.cfg.keys.undo) { go(() => (k === 'y' || e.shiftKey ? dk.cfg.keys.redo() : dk.cfg.keys.undo())); return; }
  // - y + (o [ y ], que en un teclado español van con AltGr) acortan y alargan el trozo
  if (T.sel && ['-', '[', '+', '=', ']'].includes(e.key) && !e.metaKey) { go(() => dk.resize(['-', '['].includes(e.key) ? 0.5 : 2)); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Space') go(dk.play);
  else if (e.key === 'ArrowRight' && T.sel) go(() => dk.move(1)); else if (e.key === 'ArrowLeft' && T.sel) go(() => dk.move(-1));
  else if (k === 'g') go(dk.saveLoop);
  else if (e.key === 'Escape' && T.sel) go(dk.clear);
  else if (/^[1-9]$/.test(e.key) && dk.loops()[+e.key - 1]) go(() => dk.launch(+e.key - 1));
  else if ((e.key === '<' || e.key === '>') && dk.cfg.keys.oct) go(() => dk.cfg.keys.oct(e.key === '<' ? -1 : 1));
  else if (k === 'n') go(() => dk.cfg.keys.n()); else if (k === 'p') go(() => dk.cfg.keys.p()); else if (k === 'e') go(() => dk.cfg.keys.e()); else if (k === 'i' && dk.cfg.keys.i) go(() => dk.cfg.keys.i()); else if (k === 'v' && dk.cfg.keys.v) go(() => dk.cfg.keys.v());
}, true);

// ---------- v3.23 · el sonido de cada carril, del pack ----------
// Synth 1 y 2: un patch del pack (se manda a la RAM al momento). Drum 1–4: un sample del kit del pack (CC 8, 18, 44 y 50
// en el canal de las baterías). ‹ › pasan al siguiente del mismo tipo; la lista tiene todos los del pack.
const SND_CC = [8, 18, 44, 50];
const sndBank = () => lib.banks.find((x) => x.id === S.bank) || lib.banks[0] || null;
const sndPadName = (i) => `${i + 1} · ${drumPadName(i)} · página ${Math.floor(i / 16) + 1}`;
const sndNoKit = () => { const b = sndBank(); return !b || !lib.ctpSamples(b).some(Boolean); };
function sndOptions(where, kind, k) {
  const b = sndBank();
  if (kind === 'patch') {
    const want = where === 'duo' ? DUO_CATS[k] : SG_SYNTH_CATS[k];
    if (!b || !b.slots.some((id) => id && lib.byId(id))) return where === 'solo' ? sgPatchList(k).map((p) => ({ v: p.id, name: p.name, fit: true })) : [];
    return b.slots.map((id, i) => [id, i]).filter(([id]) => id && lib.byId(id)).map(([id, i]) => { const p = lib.byId(id); return { v: where === 'duo' ? i : id, name: `${i + 1} · ${p.name}`, fit: want.includes(effCat(p)) }; });
  }
  const samples = b ? lib.ctpSamples(b) : [], have = samples.map((x, i) => [x, i]).filter(([x]) => x);
  if (!have.length) return Array.from({ length: 64 }, (_, i) => ({ v: i, name: sndPadName(i), fit: drumFit(where, k, samples, i) }));
  return have.map(([x, i]) => ({ v: i, name: `${i + 1} · ${x.name}`, fit: drumFit(where, k, samples, i) }));
}
// La lista de Patrones («Sonido de cada Drum»): los mismos nombres, con 1–64
function sndKitList(k, cur) { const l = sndOptions('solo', 'drum', k).map((o) => [o.v + 1, o.name]); return cur && !l.some(([v]) => v === cur) ? [[cur, sndPadName(cur - 1)], ...l] : l; }
function sndCur(where, kind, k) {
  if (where === 'duo') { const b = sndBank(); if (!b) return null; const pk = duoPick(b); return kind === 'patch' ? pk.patches[k] : pk.drums[k]; }
  const s = sgState(); return kind === 'patch' ? s.patches[k] || '' : s.drums?.[k] ?? '';
}
const sndNote = () => html`<p class="note">Cada figura va a la octava que le va a su patch, también si lo eliges en Circuit Tracks; con <b>▼ ▲</b> la cambias y se recuerda para ese patch. El sonido de cada carril se queda al generar otra canción, cambiar de tipo o deshacer. Si prefieres elegirlo en Circuit Tracks, toca allí el pad del sample y ese carril lo respeta.${sndNoKit() ? ' Sin samples en el pack abierto, los nombres son los del reparto de fábrica: en cada página, 1–2 bombos, 3–4 cajas, 5–8 charles, 9–12 percusión.' : ''}</p>`;
function sndPicker(where, kind, k) {
  const opts = sndOptions(where, kind, k), cur = sndCur(where, kind, k);
  if (!opts.length) return '';
  if (where === 'solo' && kind === 'patch' && cur && !opts.some((o) => o.v === cur) && lib.byId(cur)) opts.unshift({ v: cur, name: lib.byId(cur).name, fit: true });
  const none = [[where === 'duo' ? -1 : '', kind === 'patch' && octDevice(k)?.name ? `${octDevice(k).name} · el que tenga Circuit Tracks` : 'El que tenga Circuit Tracks']];
  const fit = opts.filter((o) => o.fit), rest = opts.filter((o) => !o.fit), opt = (o) => html`<option value="${o.v}" ${String(cur) === String(o.v) ? 'selected' : ''}>${o.name}</option>`;
  const data = `data-w="${where}" data-kind="${kind}" data-k="${k}"`;
  return html`<span class="snd"><button class="snd-b" data-act="sndStep" ${raw(data)} data-d="-1" title="El anterior del mismo tipo" aria-label="Anterior">‹</button><select class="snd-sel" data-act="sndSet" ${raw(data)} aria-label="Sonido">${none.map(([v, l]) => html`<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${l}</option>`)}${fit.length && rest.length ? html`<optgroup label="Del mismo tipo">${fit.map(opt)}</optgroup><optgroup label="Resto del pack">${rest.map(opt)}</optgroup>` : opts.map(opt)}</select><button class="snd-b" data-act="sndStep" ${raw(data)} data-d="1" title="El siguiente del mismo tipo" aria-label="Siguiente">›</button></span>`;
}
async function sndSet(where, kind, k, v, tell = true) {
  const b = sndBank(), dch = S.dev.chDrum ?? 9;
  if (where === 'duo') { if (!b) return; await duoSavePick(b, kind === 'patch' ? 'patches' : 'drums', k, +v); if (kind === 'patch' && duoS().cv === 2) { const st = duoS(), id = duoPatchId(8 + k); duoSet({ ...st, octs: { ...st.octs, [8 + k]: id ? octMem(id) : 0 } }); duoOctSync(); } }
  else { const s = sgState(); if (kind === 'patch') { const was = s.fam ? sgOctSig(s) : ''; s.patches = [...s.patches]; s.patches[k] = v; if (s.fam && sgOctSig(s) !== was) s.recorded = {}; } else { s.drums = [...(s.drums || [null, null, null, null])]; s.drums[k] = v === '' ? null : +v; } sgSave(); }
  if (tell) {
    const dk = where === 'duo' ? DUO_DECK : SOLO_DECK;
    if (kind === 'patch') { // si está sonando, el patch va ya a la RAM
      const p = where === 'duo' ? (+v >= 0 && b?.slots[+v] ? lib.byId(b.slots[+v]) : null) : v ? lib.byId(v) : null, pl = p ? duoPayload(p) : null;
      if (dk.T.playing === 'notes' && pl && S.dev.session) S.dev.session.sendPatch(pl, k);
    } else if (v !== '' && v != null && +v >= 0) { const port = where === 'duo' ? duoOuts().tracks : soloPC() ? null : soloPort(); if (port) port.send([0xB0 | dch, SND_CC[k], +v & 63]); } // el sample, al momento
  }
  rerender();
}
// v4.1.1 · Lo que eliges en Circuit Tracks también vale. Si tocas un pad de sample (o cambias de patch) en el equipo, ese carril
// deja de imponer el suyo y se queda con lo que hay allí; si el equipo dice qué sample es (CC 8, 18, 44 o 50), se apunta aquí.
const SND_DEV = { wait: {}, hits: [] };
function sndRelease(where, kind, k) {
  const cur = sndCur(where, kind, k); if (cur == null || cur === '' || cur === -1) return;
  const name = sndOptions(where, kind, k).find((o) => String(o.v) === String(cur))?.name || (kind === 'patch' && lib.byId(cur)?.name) || `Sample ${+cur + 1}`;
  sndSet(where, kind, k, where === 'duo' ? -1 : '', false);
  toastAct(`${kind === 'patch' ? 'Synth' : 'Drum'} ${k + 1}: se queda con lo que elijas en Circuit Tracks.`, `Volver a «${name}»`, () => sndSet(where, kind, k, cur));
}
function sndFromDevice(type, ch, a, v) {
  if (S.view !== 'songs' || S.dev.session?.running) return; // con su secuenciador en marcha no es una elección
  const where = sgMode() === 'duo' ? 'duo' : 'solo';
  if (type === 0xC0) { const t = S.dev.channels.indexOf(ch); if (t === 0 || t === 1) { sndRelease(where, 'patch', t); octSoon(t); } return; } // y la octava va con el que has elegido
  if (ch !== (S.dev.chDrum ?? 9)) return;
  if (type === 0xB0) {
    const k = SND_CC.indexOf(a); if (k < 0) return; clearTimeout(SND_DEV.wait[k]);
    if (String(sndCur(where, 'drum', k)) === String(v & 63)) return;
    sndSet(where, 'drum', k, v & 63, false); toast(`Drum ${k + 1}: ${sndOptions(where, 'drum', k).find((o) => o.v === (v & 63))?.name || `Sample ${(v & 63) + 1}`}, elegido en Circuit Tracks.`); return;
  }
  const k = DRUM_NOTES.indexOf(a), now = performance.now(); if (k < 0 || !v) return;
  SND_DEV.hits = [...SND_DEV.hits.filter((t) => now - t < 900), now]; clearTimeout(SND_DEV.wait[k]);
  // se espera un poco: si después llega el CC, manda él; y una ristra de golpes seguidos es un eco o alguien tocando, no una elección
  SND_DEV.wait[k] = setTimeout(() => { if (SND_DEV.hits.filter((t) => Math.abs(t - now) < 800).length < 5) sndRelease(where, 'drum', k); }, 350);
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
  ['low', 'rim', 'shaker', 'bell'].forEach((id, k) => { const x = pk.samples[pk.drums[k]]; if (pk.drums[k] >= 0) names[id] = x ? x.name : drumPadName(pk.drums[k]); });
  const val = JSON.stringify({ names, drums: pk.drums.map((v) => (v >= 0 ? v : null)) });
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
  LINK.player ||= newPlayer();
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
  const key = JSON.stringify([s.sections, [...sgOff()], s.steps, s.prob, sgCut(s), sgOctSig(s)]), SKN = (t, f) => SKETCH_KINDS.indexOf(sgKind(t, f));
  if (!SOLO.cache || SOLO.cache.fam !== s.fam || SOLO.cache.key !== key) {
    const c = sgCmp(s), tl = sgTl(), kinds = tl.sections.map((x) => [0, 1, 2, 3].map((t) => SKN(t, (sgPartAt(x, t, c) || { fig: s.fam.figs?.[t] }).fig))); let j = 0;
    const ev = songNotes(c, tl).map((e) => { while (j < tl.sections.length - 1 && e.t >= (tl.sections[j].start + tl.sections[j].bars) * 16) j++; return { s: e.t, l: e.track, n: e.n, v: e.v, d: e.d, ...(e.p != null ? { p: e.p } : {}), ...(e.slide ? { slide: true } : {}), ...(e.track < 4 ? { k: kinds[j][e.track] } : {}) }; });
    SOLO.cache = { fam: s.fam, key, tl, ev, runs: sgRuns(s, c, tl) };
  }
  return SOLO.cache;
}
function soloEv(a, b, mutes) {
  const ev = soloCur().ev; let lo = 0, hi = ev.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ev[m].s < a) lo = m + 1; else hi = m; }
  const out = []; for (let i = lo; i < ev.length && ev[i].s < b; i++) if (!(mutes && mutes.has(ev[i].l))) out.push(ev[i]);
  return out;
}
// En el ordenador, el sonido de cada synth va con la figura que toca en ese momento
function soloKinds(ev) { if (!soloPC()) return ev; const was = {}, out = []; for (const e of ev) { if (e.k >= 0 && was[e.l] !== e.k) { was[e.l] = e.k; out.push({ s: e.s, l: -1, dev: 'tracks', msg: [0xC0 | e.l, e.k] }); } out.push(e); } return out; }
const soloPort = () => S.dev.session?.out || duoOuts().tracks;
// Dónde suena: Circuit Tracks si está conectada y no se ha elegido el ordenador
const soloPC = () => !!SK && (lib.settings.songOut === 'pc' || !soloPort());
const soloOut = () => (soloPC() ? SK : soloPort());
function soloMini(lp) {
  const seen = new Set(), rects = [];
  for (const e of lp.ev) { const x = Math.floor((e.s / lp.len) * 64), k = e.l + ':' + x; if (seen.has(k)) continue; seen.add(k); rects.push(`<rect x="${x}" y="${e.l * 2}" width="${SONG_TRACKS[e.l]?.kind === 'drum' ? 1 : Math.max(1, Math.round((e.d / lp.len) * 64))}" height="1.4" class="${SONG_TRACKS[e.l]?.kind === 'drum' ? 'd' : 's'}"/>`); }
  return raw(`<svg class="duo-mini" viewBox="0 0 64 16" preserveAspectRatio="none" aria-hidden="true">${rects.join('')}</svg>`);
}
async function soloPrepare(o) {
  if (o.outs.tracks?.sketch) { SK.ctx(); sgSketchSync(); return; }
  await sgLoadPatches(); for (const t of [0, 1]) if (!sgPatchOf(t) && (await octAsk(t, 400, true))) { sgState().recorded = {}; setTimeout(rerender, 0); } // en la octava del patch que haya allí
  const s = sgState(), dch = S.dev.chDrum ?? 9, port = o.outs.tracks;
  (s.drums || []).forEach((v, k) => { if (v != null && v !== '' && port) port.send([0xB0 | dch, SND_CC[k], +v & 63]); });
}
const SOLO_DECK = makeDeck({
  acts: { play: 'sgdPlay', block: 'sgdBlock', bar: 'sgdBar', sec: 'sgdSec', len: 'sgdLen', quant: 'sgdQuant', clear: 'sgdClear', save: 'sgdSaveLoop', launch: 'sgdLaunch', del: 'sgdLoopDel', ren: 'sgdLoopRen', mute: 'sgdMute' },
  ids: { line: 'sgLine', pos: 'sgPos' },
  total: () => soloCur().tl.bars * 16,
  sections: () => soloCur().tl.sections,
  secSmall: (x) => `${x.bars} c.`,
  secTitle: (x, L) => `${L[x.id] || x.id} · ${sgBarsTxt(x.bars)} · ${sceneRange(soloCur().tl, x)} · clic: en bucle y elegida para cambiarla`,
  secOn: () => sgSecIx(), onSec: (i) => sgPick(i), blockAt: (el, e) => sgBlockAt(el, e),
  // con una sección entera en bucle, ← y → pasan a la sección de al lado
  moveSec: (d, sel) => { const secs = soloCur().tl.sections, k = secs.findIndex((x) => x.start * 16 === sel.from && (x.start + x.bars) * 16 === sel.to), x = secs[k + d]; if (k < 0) return false; if (x) { sgPick(x.index); SOLO_DECK.select(x.start * 16, (x.start + x.bars) * 16); } return true; },
  laneIds: () => SONG_TRACKS.map((_, t) => t),
  songEv: (a, b, mutes) => [...soloMoves(a, b), ...soloKinds(soloEv(a, b, mutes))],
  neutral: soloNeutral,
  moveLine: (bars) => { const mv = sgMoveOf(); return mv.master ? sgMoveLine(soloCur().tl.sections, bars, mv.amt) : ''; },
  midi: (e) => { const tr = SONG_TRACKS[e.l], drum = tr.kind === 'drum'; return { ...e, dev: 'tracks', ch: drum ? (S.dev.chDrum ?? 9) : sgChannels()[e.l], n: drum ? DRUM_NOTES[tr.lane] : soloPC() && e.l < 2 ? Math.max(0, Math.min(127, e.n + (sgSound(e.l).eng || 0))) : e.n }; }, // en el ordenador, a la altura a la que suena con su patch
  outs: () => { const port = soloOut(); return port ? { outs: { tracks: port } } : { outs: {}, blocked: S.dev.access ? 'No aparece Circuit Tracks: elige su puerto en Equipo.' : 'Conecta Circuit Tracks por USB y pulsa «Conectar Circuit Tracks».' }; },
  channels: () => ({ tracks: [...new Set([...sgChannels(), S.dev.chDrum ?? 9])] }),
  tempo: () => sgState().tempo,
  swing: () => sgSwing(),
  prepare: soloPrepare,
  stopOthers: () => { patStopNow(); DUO_DECK.stop(); },
  onStart: (r) => { S.sgPlaying = true; linkStart(r); },
  onStop: () => { S.sgPlaying = false; linkStop(); },
  onExtend: linkExtend,
  loadLoops: () => lib.settings.songLoops || [],
  saveLoops: (arr) => { lib.saveOwn('songLoops', arr); },
  snapshot: (from, to, mutes) => ({ len: to - from, ev: soloEv(from, to, mutes).map(({ k, ...e }) => ({ ...e, s: e.s - from, d: Math.min(e.d, to - e.s) })) }),
  autoName: (sel) => { const tl = soloCur().tl, L = SG_SEC(), sec = tl.sections.find((x) => sel.from >= x.start * 16 && sel.from < (x.start + x.bars) * 16); return `${sec ? L[sec.id] || sec.id : 'Loop'} · ${sel.to - sel.from <= 16 ? 'c. ' + (sel.from / 16 + 1) : 'c. ' + (sel.from / 16 + 1) + '–' + sel.to / 16}`; },
  mini: soloMini,
  get here() { return soloPC() ? 'en el ordenador' : 'en Circuit Tracks'; },
  shared: '',
  keys: { n: () => A.sgNew(), p: () => A.sgPats(), e: () => A.sgStruct(), i: () => A.sgMoreIdeas(), v: () => A.sgVary(), undo: () => A.sgUndo(), redo: () => A.sgRedo(), oct: (d) => sgOctMove(sgOctTrack(), d) },
  moreKeys: () => html` · <kbd>&lt;</kbd> <kbd>&gt;</kbd> octava del synth elegido · <kbd>V</kbd> variar la sección · <kbd>I</kbd> más ideas · <kbd>Ctrl</kbd> <kbd>Z</kbd> deshacer`,
});
function sgStopNow() { SOLO_DECK.stop(); S.sgPlaying = false; }

// ---------- v4.0 · ideas para elegir ----------
// Varias opciones de verdad distintas para una pista (o para toda la canción), escritas sobre lo que ya suena. Un clic la
// pone y se oye en el trozo en bucle. La primera tarjeta es lo que había al abrir, para volver.
// sec (v4.2): la idea entra solo en la sección elegida, como otra figura; si no, en toda la canción.
const SGI = { t: 'song', fig: '', page: 0, sec: false, cache: null };
const sgLanesOf = (t) => (t === 'song' ? [0, 1, 2, 3, 4, 5, 6, 7] : t === 'drums' ? [4, 5, 6, 7] : [+t]);
const sgKeep = (fam, ts) => ({ ts, v: ts.map((t) => ({ tr: fam.tracks[t], rg: fam.ranges?.[t], ro: fam.roles?.[t], fg: fam.figs?.[t], ph: fam.phrase?.[t], nm: fam.names?.[t] })) });
function sgIdeas() {
  const s = sgState(), t = SGI.t, ts = sgLanesOf(t), own = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !ts.includes(+k))), sec = SGI.sec && t !== 'song' ? sgSecIx(s) : null;
  const key = JSON.stringify([t, sec, SGI.fig, SGI.page, s.kind, s.harm, s.phrase, s.style, s.density, s.root, s.steps, s.locked.filter((x) => !ts.includes(x)), ...(t === 'song' ? [sgFreeScale(s) ? '' : s.scale] : [s.seed, s.pseed, s.scale, own(s.figs), own(s.lanes)])]);
  if (SGI.cache?.key === key) return SGI.cache;
  const part = sec == null ? null : sgPartAt(s.sections[sec], ts[0]);
  const orig = { orig: true, from: s.from || null, fam: s.fam, secs: s.sections, part, now: ts.flatMap((k) => ((sec == null ? null : sgPartAt(s.sections[sec], k))?.pats || s.fam.tracks[k]).slice(1, 3)), state: { seed: s.seed, pseed: s.pseed, scale: s.scale, lanes: s.lanes, sections: s.sections, oct: s.oct, octAuto: s.octAuto }, keep: sgKeep(s.fam, t === 'drums' || t === 4 ? [...ts, 0] : ts), fig: t === 'drums' ? s.fam.figs?.[4] : s.fam.figs?.[ts[0]] };
  let cards;
  if (t === 'song') {
    const K = KINDS[s.kind];
    cards = Array.from({ length: 7 }, (_, i) => { const seed = 1 + (muHash('cancion', s.kind, SGI.page, i) % 99998), scale = sgFreeScale(s) ? K.scales[muHash(seed) % K.scales.length] : s.scale; return { seed, scale, fam: songFamily({ ...sgOpts(s), cv: 2, seed, pseed: null, scale, lanes: {} }) }; });
  } else cards = laneIdeas({ ...sgOpts(s), locked: null, prev: null }, s.fam, t, { n: 7, page: SGI.page, fig: SGI.fig || null });
  SGI.cache = { key, t, sec, cards: [orig, ...cards], cur: 0 };
  return SGI.cache;
}
// Pone una idea y, si no suena nada, la deja en bucle donde mejor se oye
function sgUseIdea(i) {
  const c = sgIdeas(), x = c.cards[i], s = sgState(); if (!x) return;
  if (c.t === 'song') {
    sgPush(); if (!x.orig) sgOctOn(s); Object.assign(s, x.orig ? x.state : { seed: x.seed, pseed: null, scale: x.scale, lanes: {} });
    const was = s.fam; s.fam = x.fam; s.from = x.orig ? x.from : null; s.recorded = {}; if (!x.orig) sgIdeaParts(was);
    sgSketchSync(); sgSave(); c.cur = i; sgFix();
  } else if (c.sec != null) { // solo en esta sección: la de antes, o una figura nueva
    const ts = sgLanesOf(c.t).filter((t) => c.t !== 'drums' || s.sections[c.sec].mix[t] !== '-');
    if (x.orig) { sgPush(); s.fam = x.fam; s.sections = x.secs; s.recorded = {}; sgSketchSync(); sgSave(); sgFix(); } else if (!ts.length || !sgAltApply(sgScope(s), ts.map((t) => ({ t, to: 'new', fig: x.fig, seed: x.seed })))) { if (!ts.length) toast('La batería no suena en esta sección: ponla antes en A.'); return; }
    c.cur = i; SGI.cache = c; rerender(); sgHear(c.sec); return;
  } else if (x.orig) {
    sgPush(); const f = { ...s.fam }; for (const k of ['tracks', 'ranges', 'roles', 'figs', 'phrase', 'names']) if (f[k]) f[k] = [...f[k]];
    x.keep.ts.forEach((t, k) => { const v = x.keep.v[k]; f.tracks[t] = v.tr; if (f.ranges) f.ranges[t] = v.rg; if (f.roles) f.roles[t] = v.ro; if (f.figs) f.figs[t] = v.fg; if (f.phrase) f.phrase[t] = v.ph; if (f.names) f.names[t] = v.nm; });
    if (f.parts) { f.parts = { ...f.parts }; for (const t of x.keep.ts) if (x.fam.parts?.[t] && s.sections.some((y) => y.alt?.[t])) f.parts[t] = x.fam.parts[t]; }
    s.lanes = x.state.lanes; s.oct = x.state.oct; s.fam = f; s.recorded = {}; sgSketchSync(); sgSave(); c.cur = i; sgFix();
  } else { sgLane(sgLanesOf(c.t), { fig: x.fig, seed: x.seed }); c.cur = i; SGI.cache = c; rerender(); }
  sgAudition(c.t);
}
// Una canción de «Ideas» conserva la estructura; las figuras de cada sección se reparten otra vez
function sgIdeaParts(was) {
  const s = sgState(), o = sgOpts(s); if (s.custom) s.fam = partsRemake(o, was, s.fam, { locked: o.locked, fresh: true, sections: s.sections });
  else { const keep = (x) => Object.fromEntries(Object.entries(x || {}).filter(([k]) => o.locked.has(+k))); s.fam = partsRemake(o, { ...was, parts: keep(was?.parts) }, s.fam, { locked: o.locked }); s.sections = s.sections.map((x) => ({ ...x, alt: keep(x.alt) })); Object.assign(s, partsAuto(o, s.fam, s.sections, { amount: s.vary, off: sgOff(), locked: o.locked, wake: false })); }
  Object.assign(s, partsPrune(s.fam, s.sections));
}
function sgAudition(t) {
  const dk = SOLO_DECK, T = dk.T; if (dk.cfg.outs().blocked) return;
  if (T.playing === 'notes' && duoSegAt(T.segs, T.player.cursor)?.seg.clip.kind === 'song' && T.sel) return;
  if (T.sel) { dk.select(T.sel.from, T.sel.to); return; }
  const { tl } = soloCur(), s = sgState(), ts = t === 'song' ? [0, 1] : sgLanesOf(t), fit = tl.sections.filter((x) => ts.some((k) => 'gha'.includes(x.mix[k]))), x = (fit.length ? fit : tl.sections).reduce((a, b) => (b.energy > a.energy ? b : a));
  dk.select(x.start * 16, (x.start + Math.min(x.bars, (4 * s.steps) / 16)) * 16);
}
// Dibujo de una idea: notas por altura o golpes por carril
function sgMini(pats, drumRows = 0) {
  const N = pats[0].steps, cols = (pats.length / (drumRows || 1)) * N, W = cols * 2, out = [];
  for (let b = 16; b < cols; b += 16) out.push(`<line x1="${b * 2}" x2="${b * 2}" y1="0" y2="28"/>`);
  if (pats[0].kind === 'drum') { const R = drumRows || 1, h = R > 1 ? 5 : 10; pats.forEach((p, i) => { const row = Math.floor(i / (pats.length / R)), x0 = (i % (pats.length / R)) * N; for (const e of p.notes) out.push(`<rect class="d" x="${(x0 + e.t) * 2}" y="${R > 1 ? row * 7 + 1 : 9}" width="1.5" height="${h}" opacity="${(0.35 + (e.v / 127) * 0.65).toFixed(2)}"/>`); }); }
  else {
    const ns = pats.flatMap((p) => p.notes.map((e) => e.n)), lo = Math.min(...ns), hi = Math.max(...ns), span = Math.max(7, hi - lo), h = Math.max(1.6, Math.min(3.4, 24 / (span + 1)));
    pats.forEach((p, i) => { for (const e of p.notes) out.push(`<rect class="s" x="${(i * N + e.t) * 2}" y="${(25 - h - ((e.n - lo) / span) * (24 - h)).toFixed(1)}" width="${Math.max(1.4, e.d * 2 - 0.4).toFixed(1)}" height="${h.toFixed(1)}" opacity="${(0.4 + (e.v / 127) * 0.6).toFixed(2)}"/>`); });
  }
  return raw(`<svg class="sg-mini" viewBox="0 0 ${W} 28" preserveAspectRatio="none" aria-hidden="true">${out.join('')}</svg>`);
}
function sgMiniSong(fam) {
  const N = fam.steps, W = N * 4, out = [], rows = [[1, 0, 11, 's2'], [0, 12, 9, 's'], [6, 22, 2, 'd'], [5, 24.6, 2, 'd'], [7, 27.2, 2, 'd'], [4, 29.8, 2.2, 'd']];
  for (const [t, y, h, cls] of rows) { const ps = fam.tracks[t].slice(1, 3), ns = ps.flatMap((p) => p.notes.map((e) => e.n)), lo = Math.min(...ns), span = Math.max(7, Math.max(...ns) - lo); ps.forEach((p, i) => { for (const e of p.notes) { const hh = t < 4 ? 1.8 : h, yy = t < 4 ? y + (h - hh) * (1 - (e.n - lo) / span) : y; out.push(`<rect class="${cls}" x="${(i * N + e.t) * 2}" y="${yy.toFixed(1)}" width="${t < 4 ? Math.max(1.4, e.d * 2 - 0.4).toFixed(1) : 1.5}" height="${hh}"/>`); } }); }
  return raw(`<svg class="sg-mini song" viewBox="0 0 ${W} 32" preserveAspectRatio="none" aria-hidden="true">${out.join('')}</svg>`);
}
function sgIdeasBox() {
  const s = sgState(), off = sgOff(), c = sgIdeas(), t = SGI.t, inSec = SGI.sec && t !== 'song', here = SG_SEC()[s.sections[sgSecIx(s)].id], secName = S.sgAll && sgSameSecs(s).length > 1 ? `las ${sgSameSecs(s).length} «${here}»` : `«${here}»`, tab = (v, l) => html`<button class="${String(t) === String(v) ? 'on' : ''}" data-act="sgIdeaTab" data-v="${v}" aria-pressed="${String(t) === String(v)}">${l}</button>`;
  const opts = t === 'song' ? null : t === 'drums' || t > 3 ? DRUM_IDS.map((k) => [k, DRUMS[k].label]) : null;
  const mine = t === 'song' ? [] : (lib.settings.patterns || []).filter((x) => (x.kind === 'drum') === (t === 'drums' || t > 3));
  const opt = ([v, l]) => html`<option value="${v}" ${SGI.fig === v ? 'selected' : ''}>${l}</option>`;
  const what = { song: 'Cada tarjeta es una canción de este tipo: otra armonía, otras figuras y otra batería.', sec: `Suena solo en ${secName}; en las demás secciones, la pista sigue como está.`, drums: 'La batería entera. Si cambia el bombo, el bajo se ajusta a él.' }[inSec ? 'sec' : t] || 'Escritas sobre la armonía y lo que ya suena en las demás pistas, que no cambian.';
  const card = (x, i) => {
    const on = c.cur === i, f = x.fam;
    const body = t === 'song' ? html`<b>${f.idea ? muChordNames(x.scale || s.scale, s.root, f.idea.H) : songKeyName(s.root, s.scale)}</b>${sgMiniSong(f)}<small>${[figLabel(f.figs?.[0]), figLabel(f.figs?.[1]), figLabel(f.figs?.[4])].filter(Boolean).join(' · ')}</small>`
      : html`<b>${(x.orig && (x.part ? sgPartName(x.part) : x.keep.v[0].nm)) || figLabel(x.fig) || 'La de ahora'}</b>${sgMini(x.orig ? x.now : x.pats, t === 'drums' ? 4 : 0)}`;
    return html`<button class="sg-card ${on ? 'on' : ''}" data-act="sgIdea" data-i="${i}" aria-pressed="${on}">${x.orig ? html`<i>la de antes</i>` : ''}${body}</button>`;
  };
  return html`<div class="box sg-ideas"><h3>Ideas<small>clic: entra en la canción y suena</small></h3>
    <div class="sg-itabs"><span class="segb">${tab('song', 'Toda la canción')}${tab(0, 'Synth 1')}${tab(1, 'Synth 2')}${off.has(2) ? '' : tab(2, 'MIDI 1')}${off.has(3) ? '' : tab(3, 'MIDI 2')}</span><span class="segb">${tab('drums', 'Batería')}${[4, 5, 6, 7].map((k) => tab(k, 'Drum ' + (k - 3)))}</span>
      ${t === 'song' ? '' : html`<select class="field small" data-act="sgIdeaFig" aria-label="Figura"><option value="">${opts ? 'Todos los estilos' : 'Todas las figuras'}</option>${opts ? opts.map(opt) : sgFigGroups(opt)}${mine.length ? html`<optgroup label="Tus patrones">${mine.map((x) => html`<option value="pat:${x.id}">${x.name}</option>`)}</optgroup>` : ''}</select><button class="btn" data-act="sgEditLane" data-v="${t}" title="Abre en Patrones lo que toca ahora, para cambiar sus notas, y lo devuelve a la canción">Editar notas</button>`}
      <span class="sp"></span><button class="btn" data-act="sgMoreIdeas" title="I">Más ideas</button></div>
    ${t === 'song' ? '' : html`<div class="sg-isec"><span class="lbl">Dónde entra</span><span class="segb"><button class="${inSec ? '' : 'on'}" data-act="sgIdeaSec" data-v="0" aria-pressed="${!inSec}">En toda la canción</button><button class="${inSec ? 'on' : ''}" data-act="sgIdeaSec" data-v="1" aria-pressed="${inSec}">Solo en ${secName}</button></span></div>`}
    <p class="note">${what}</p>
    <div class="sg-cards ${t === 'song' ? 'song' : ''}">${c.cards.map(card)}</div></div>`;
}
// ---------- v4.0 · de Canciones a Patrones y vuelta ----------
// Lo que toca una pista (su frase A entera) se abre en Patrones; allí, «A la canción» lo pone en la pista que elijas.
function sgEditLane(t) {
  const s = sgState(), i = sgSecIx(s), part = SGI.sec && t !== 'drums' ? sgPartAt(s.sections[i], t) : null, up = t < 4 ? sgOctOf(t, part, s) : 0, snd = t < 2 ? sgPatchOf(t, s) : null, f = part ? { ...s.fam, tracks: s.fam.tracks.map((x, k) => (k === t ? part.pats : x)), figs: Object.assign([...s.fam.figs], { [t]: part.fig }), phrase: Object.assign([...(s.fam.phrase || [])], { [t]: part.phrase }), names: Object.assign([...(s.fam.names || [])], { [t]: part.name }) } : s.fam, drum = t === 'drums' || t > 3, ts = drum ? [4, 5, 6, 7] : [t], pb = f.steps / 16, M = Math.max(...ts.map((k) => f.phrase?.[k] || 1)), bars = M > 2 ? (drum ? 2 : 4) : Math.max(M, pb), notes = [];
  for (const k of ts) for (let i = 0; i < Math.ceil(bars / pb); i++) for (const e of f.tracks[k][1 + i]?.notes || []) notes.push({ ...e, t: e.t + i * f.steps, ...(drum ? {} : { n: e.n + 12 * up }) });
  if ((S.patMode || 'synth') !== (drum ? 'drum' : 'synth')) patSwitch(drum ? 'drum' : 'synth'); else if (S.pat) patRemember();
  const fig = f.figs?.[ts[0]], base = sgPlays(f, ts[0]), name = base.endsWith('a mano') ? base : `${base} · a mano`, steps = Math.min(64, bars * 16);
  S.patOpts = patFresh(drum, { style: drum ? (DRUMS[fig] ? fig : 'techno') : FIGS[fig] ? fig : 'offbeat', steps, tempo: s.tempo, swing: Math.round(sgSwing(s) - 50) / 50, ...(drum ? {} : { root: s.root, scale: s.scale }) });
  S.pat = { v: 1, ...(drum ? { kind: 'drum' } : { root: s.root, scale: s.scale, octave: (FIGS[fig]?.oct ?? 48) + 12 * up }), name, style: S.patOpts.style, steps, tempo: s.tempo, swing: S.patOpts.swing, seed: S.patOpts.seed, notes: notes.sort((a, b) => a.t - b.t || a.n - b.n), cc: [], edited: true };
  S.patAt = { ...S.patOpts }; S.patId = null; S.patFor = t; S.patSec = SGI.sec && t !== 'drums' && !drum ? i : null; S.patSnd = null;
  if (!drum) { S.patDest = ['synth1', 'synth2', 'midi1', 'midi2'][t]; if (snd) S.sel = faceOf(snd).id; if (t < 2) S.recPatch = !!snd; } // se escucha con el patch de esa pista
  patSaveDraft(); SOLO_DECK.stop(); S.view = 'patterns'; rerender();
}
// Pone un patrón (el de la pantalla de Patrones o uno guardado) en una pista de la canción
const sgPatOf = (p) => { const drum = p.kind === 'drum'; return { name: p.name, steps: p.steps, root: p.root, ...(!drum && p.eng != null ? { eng: p.eng } : {}), notes: p.notes.map(({ t: at, n, d, v, lane, slide, p: pr }) => ({ t: at, n, d, v, ...(drum ? { lane, ...(pr != null ? { p: pr } : {}) } : {}), ...(slide ? { slide: true } : {}) })) }; };
function sgPutPattern(p, t, sec = null) {
  const drum = p.kind === 'drum', ts = t === 'drums' ? [4, 5, 6, 7] : [+t], s = sgState(), pat = sgPatOf(p); if (!s.fam) sgRegen();
  if (drum && p.steps > 32) toast('En una canción la batería repite cada 2 compases: se usan los dos primeros de este patrón.', 5000);
  if (sec != null && s.sections[sec]) { sgPick(sec); return sgAltApply(S.sgAll ? sgScope(s) : [sec], ts.filter((k) => t !== 'drums' || s.sections[sec].mix[k] !== '-').map((k) => ({ t: k, to: 'new', fig: drum ? (DRUMS[p.style] ? p.style : s.fam.style) : FIGS[p.style] ? p.style : 'lead', seed: 1, pat }))); }
  sgLane(ts, { fig: drum ? (DRUMS[p.style] ? p.style : s.fam.style) : FIGS[p.style] ? p.style : 'lead', seed: 1, pat });
}
const sgFigGroups = (opt, ids = FIG_IDS) => Object.entries(FIG_GROUPS).map(([g, l]) => html`<optgroup label="${l}">${ids.filter((k) => FIGS[k].group === g).map((k) => opt([k, FIGS[k].label]))}</optgroup>`);

// ---------- v4.0 · editar la estructura ----------
// Una columna por sección y una fila por pista; cada casilla es lo que toca la pista ahí.
const SG_CELL = { '-': ['', 'silencio'], l: ['L', 'ligero'], g: ['A', 'groove A'], h: ['A', 'groove A sin remate'], a: ['B', 'groove B'], f: ['F', 'remate y fill'], b: ['↗', 'build'], k: ['▬', 'notas largas'] };
const SG_CYCLE = (t) => (t < 4 ? ['-', 'l', 'g', 'a', 'k', 'b'] : ['-', 'l', 'g', 'a', 'f', 'b']);
const SG_BARS = [4, 8, 16, 24, 32];
// rows: [[letra, nombre, papel]]; por defecto, las pistas de Circuit Tracks que suenan
function sgEditor(s, tl, L, off, names = null) {
  const secs = s.sections, rows = names || SONG_TRACKS.map((tr, t) => [t, tr.label, tr.role]).filter(([t]) => !off.has(t));
  return html`<div class="sg-ed"><p class="note">Clic en una casilla: cambia lo que toca esa pista (Mayús+clic, al revés). <b>L</b> ligero · <b>A</b> · <b>B</b> · <b>▬</b> notas largas · <b>F</b> remate y fill · <b>↗</b> build. ${tl.scenes.length} de 16 escenas.</p>
    <div class="sg-edw"><table class="sg-edt"><tr><th></th>${secs.map((x, i) => html`<th><select class="sg-edn" data-act="sgSecType" data-i="${i}" aria-label="Sección">${[...new Set([x.id, ...SEC_IDS])].map((id) => html`<option value="${id}" ${id === x.id ? 'selected' : ''}>${L[id] || id}</option>`)}</select>
      <span class="sg-edb"><button data-act="sgSecBars" data-i="${i}" data-d="-1" ${x.bars <= 4 ? 'disabled' : ''} aria-label="Menos compases">−</button><b>${x.bars}</b><button data-act="sgSecBars" data-i="${i}" data-d="1" ${x.bars >= 32 ? 'disabled' : ''} aria-label="Más compases">+</button></span>
      <span class="sg-edb"><button data-act="sgSecMove" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'} title="Mover a la izquierda">‹</button><button data-act="sgSecMove" data-i="${i}" data-d="1" ${i < secs.length - 1 ? '' : 'disabled'} title="Mover a la derecha">›</button><button data-act="sgSecDup" data-i="${i}" title="Duplicar la sección">⧉</button><button data-act="sgSecDel" data-i="${i}" ${secs.length > 1 ? '' : 'disabled'} title="Quitar la sección">✕</button></span></th>`)}</tr>
    ${rows.map(([t, nm, role]) => html`<tr><td>${nm}<small>${role}</small></td>${secs.map((x, i) => { const m = x.mix[t], [tag0, txt0] = SG_CELL[m] || SG_CELL['-'], p = names ? null : sgPartAt(x, t), tag = p ? sgTagOf(m, p.id) : tag0, txt = p ? `${sgPartName(p)} · ${txt0}` : txt0; return html`<td><button class="sg-edc ${t < 4 ? 'synth' : 'drum'} ${p ? sgColCls(t, p.id) : ''} m${m === '-' ? '0' : m}" data-act="sgCell" data-i="${i}" data-t="${t}" title="${nm} · ${L[x.id] || x.id}: ${txt}">${tag}</button></td>`; })}</tr>`)}</table></div></div>`;
}

// ---------- v4.0 · mis canciones ----------
const sgSongs = () => lib.settings.songs || [];
// La lista se lee del navegador antes de cambiarla: si hay otra pestaña abierta, lo que se guardó allí no se pierde
async function sgSongsEdit(f) { let list = sgSongs(); try { list = (await lib.store.getMany('settings', ['songs']))[0]?.value || list; } catch { /* la de aquí */ } await lib.saveOwn('songs', f(list)); }
function sgSongsBox(duo = false) {
  const list = sgSongs().map((x, i) => ({ ...x, i })).filter((x) => !!x.duo === duo);
  return html`<div class="box sg-songs"><h3>Mis canciones<small>${list.length || ''}</small></h3>${list.length ? html`<div class="sg-slist">${list.map((x) => { const y = x.duo || x.song; return html`<div class="sg-srow"><button class="sg-sopen" data-act="sgSongOpen" data-i="${x.i}" title="Abrir"><b>${x.name}</b><small>${KINDS[y.kind]?.label || ''} · ${songKeyName(y.root, y.scale)} · ${y.tempo} BPM</small></button><button class="btn small ghost" data-act="sgSongRen" data-i="${x.i}" title="Cambiar el nombre">✎</button><button class="btn small ghost" data-act="sgSongDel" data-i="${x.i}" title="Quitar">✕</button></div>`; })}</div>` : html`<p class="note">Guarda aquí las que quieras retomar: con sus patrones, su estructura y sus sonidos.</p>`}</div>`;
}

function viewSongs() {
  octLook();
  if (sgMode() === 'duo') return viewDuo(); // v3.20: canción con Circuit Rhythm
  const s = sgState(), { tl, runs } = soloCur(), c = sgCmp(s), L = SG_SEC(), st = sgStratOf(s), dk = SOLO_DECK, port = soloPort(), pc = soloPC(), K = KINDS[s.kind], idea = s.fam.idea;
  const off = sgOff(), used = usedSlots(tl), parts = sgHasParts(s), long = SONG_TRACKS.filter((_, t) => !off.has(t) && c.stepsT[t] === 32).map((x) => x.label), rm = songRoadmap(s.fam, tl, s.tempo), swing = sgSwing(s);
  const sel = (k, opts, v, extra = '') => html`<select class="field" data-act="sgSet" data-k="${k}" ${raw(extra)}>${opts.map(([val, l]) => html`<option value="${val}" ${String(v) === String(val) ? 'selected' : ''}>${l}</option>`)}</select>`;
  const figSel = (t) => { const chosen = s.figs[t] || 'auto', picked = s.lanes[t]?.pat || (s.lanes[t]?.fig && s.lanes[t].fig !== chosen), v = picked ? '' : chosen, opt = ([val, l]) => html`<option value="${val}" ${v === val ? 'selected' : ''}>${l}</option>`, now = sgPlays(s.fam, t); return html`<select class="field" data-act="sgSet" data-k="st${t}">${picked ? html`<option value="" selected>${s.lanes[t].pat ? `Tu patrón · ${now}` : `De «Ideas» · ${now}`}</option>` : ''}${opt(['auto', v === 'auto' && now ? `Según el tipo · ${now}` : 'Según el tipo'])}${sgFigGroups(opt)}</select>`; };
  const dPicked = [4, 5, 6, 7].some((t) => s.lanes[t]?.pat || (s.lanes[t]?.fig && s.lanes[t].fig !== s.style)), dNow = [...new Set([4, 5, 6, 7].map((t) => sgPlays(s.fam, t)))].join(' + ');
  const progs = muProgList(s.scale), harm = progs.includes(s.harm) ? s.harm : 'auto', cutAuto = idea?.cut || null, cutNo = !sgCut(s) || tl.scenes.some((x) => x.gap) ? '' : tl.timer == null ? 'Con MIDI 1 y MIDI 2 en uso no se puede hacer: falta una pista que marque la duración.' : tl.scenes.length > 15 ? 'En esta estructura no queda una escena libre para el corte.' : 'Esta canción no tiene una subida donde ponerlo.';
  const byLane = new Map(); runs.forEach((r, i) => (byLane.get(r.l) || byLane.set(r.l, []).get(r.l)).push({ r, i }));
  const lanes = SONG_TRACKS.map((tr, t) => {
    const isOff = off.has(t), locked = s.locked.includes(t);
    const pick = isOff ? '' : t < 2 ? sndPicker('solo', 'patch', t) : tr.kind === 'drum' ? sndPicker('solo', 'drum', tr.lane) : '';
    return html`<div class="${dk.laneCls(t, isOff)}"><span class="sg-lh duo-lh solo-lh"><button class="sg-lock ${locked ? 'on' : ''}" data-act="sgLock" data-i="${t}" title="Conservar los patrones de esta pista" aria-pressed="${locked}">${raw(locked ? IC.lockOn : IC.lockOff)}</button>${dk.nameBtn(t, tr.label)}${isOff ? html`<small>${t === tl.timer ? 'reloj de escenas' : 'desactivada'}</small><span></span>` : html`<button class="sg-fig ${String(SGI.t) === String(t) ? 'on' : ''}" data-act="sgIdeaTab" data-v="${t}" data-go="1" title="Ver ideas para esta pista">${sgPlays(s.fam, t) || tr.role}</button><button class="duo-dice" data-act="sgReroll" data-i="${t}" title="Otra versión de esta figura (solo esta pista)" ${s.fam.names?.[t] ? 'disabled' : ''}>↻</button>`}${pick}${isOff || t > 3 ? '' : sgOctCtl(t, null, s)}</span>
      ${sgBlocks(byLane.get(t) || [], tr.label, tl.bars * 16, L)}</div>`;
  });
  const strat = (id) => {
    const secs = arrange(id, 1), sh = sgShapePath(secs, 120, 22), on = !s.custom && s.strategy === id;
    return html`<button class="sg-strat ${on ? 'on' : ''}" role="radio" aria-checked="${on}" data-act="sgStrat" data-v="${id}"><span class="sg-sn">${SG_STRAT[id].name}</span><svg class="sg-shape" viewBox="0 0 120 22" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="${sh.area}"/><path class="l" d="${sh.line}"/></svg><span class="sg-sm">${secs.reduce((a, x) => a + x.bars, 0)} compases · ${nfx(sgMinutes(secs, s.tempo))} min</span></button>`;
  };
  const b = sndBank(), projects = b ? lib.kitById(b.kit?.projects)?.projects || [] : [], proj = s.proj || 1, more = S.sgMore;
  const outBtn = (v, l, on, dis) => html`<button class="${on ? 'on' : ''}" data-act="sgOut" data-v="${v}" aria-pressed="${on}" ${dis ? 'disabled' : ''}>${l}</button>`;
  return html`<div class="pad">${sgModeBar()}<div class="ptitle"><h2>Canciones</h2><p>Elige un tipo de canción y la herramienta escribe las pistas a partir de una misma idea: los acordes, el bajo, la melodía y la batería encajan entre sí. Cambia lo que quieras desde «Ideas», escuchando cada opción en bucle, y da forma al tema sección a sección: cada una puede llevar otra figura en cada pista.</p></div>
  <div class="box sg-kindbox"><div class="sg-kinds" role="radiogroup" aria-label="Tipo de canción">${KIND_IDS.map((k) => html`<button class="sg-kind ${s.kind === k ? 'on' : ''}" role="radio" aria-checked="${s.kind === k}" data-act="sgKind" data-v="${k}"><b>${KINDS[k].label}</b><small>${KINDS[k].tempo}</small></button>`)}</div><p class="note">${K.desc}</p></div>
  <div class="sg-grid">
    <div class="box sg-ctl">
      <h3>Material</h3>
      <div class="grid2">
        <label class="lab">Tónica${sel('root', NOTE_NAMES_ES.map((x, i) => [i, x]), s.root)}</label>
        <label class="lab">Escala${sel('scale', Object.entries(SCALES).map(([k, x]) => [k, x.label]), s.scale)}</label>
        <label class="lab">Tempo<input class="field" type="number" min="40" max="240" value="${s.tempo}" data-act="sgSet" data-k="tempo"></label>
        <label class="lab">Swing <b>${swing}</b><input type="range" min="50" max="70" step="1" value="${swing}" data-act="sgSet" data-k="swing"></label>
      </div>
      <label class="lab">Armonía${sel('harm', [['auto', idea && harm === 'auto' ? `Según el tipo · ${muChordNames(s.scale, s.root, idea.prog)}` : 'Según el tipo'], ...progs.map((p) => { const a = p.split('-').map(Number); return [p, `${muChordNames(s.scale, s.root, a)}  (${muProgText(s.scale, a)})`]; })], harm)}</label>
      <label class="lab">Frase${sel('phrase', [['auto', idea && s.phrase === 'auto' ? `Según el tipo · ${idea.M === 1 ? '1 compás' : idea.M + ' compases'}` : 'Según el tipo'], [1, '1 compás: hipnótica'], [2, '2 compases: pregunta y responde'], [4, '4 compases: avanza']], s.phrase)}</label>
      <label class="lab">Cambios entre secciones${sel('vary', [[0, 'Ninguno: solo los grooves A y B'], [1, 'Algunos: Synth 2 cambia de figura en un momento'], [2, 'Muchos: melodía, bajo y percusión']], s.vary ?? 1)}</label>
      <label class="lab">Corte antes del drop${sel('cut', [['auto', `Según la canción · ${cutAuto ? SG_CUT[cutAuto].toLowerCase() : 'sin corte'}`], ...Object.entries(SG_CUT), ['none', 'Sin corte']], s.cut || 'auto')}</label>${cutNo ? html`<p class="note sg-cutn">${cutNo}</p>` : ''}
      <label class="lab">Synth 1${figSel(0)}</label>
      <label class="lab">Synth 2${figSel(1)}</label>
      <label class="lab">Batería${sel('style', [...(dPicked ? [['', [4, 5, 6, 7].some((t) => s.lanes[t]?.pat) ? `Tu patrón · ${dNow}` : `De «Ideas» · ${dNow}`]] : []), ['auto', s.style === 'auto' && !dPicked ? `Según el tipo · ${figLabel(s.fam.style)}` : 'Según el tipo'], ...DRUM_IDS.map((k) => [k, DRUMS[k].label])], dPicked ? '' : s.style)}</label>
      <button class="sg-more" data-act="sgMore" aria-expanded="${!!more}"><span>${more ? '−' : '+'} Más ajustes</span> <small>${s.steps} pasos · ${Math.round(s.density * 100)} %${s.midi[0] || s.midi[1] ? ' · MIDI ' + [0, 1].filter((m) => s.midi[m]).map((m) => m + 1).join('+') : ''}</small></button>
      ${more ? html`<div class="grid2">
        <label class="lab">Pasos por patrón${sel('steps', [[16, '16 (1 compás) · recomendado'], [32, '32 (2 compases) · hay que alargar cada patrón']], s.steps)}</label>
        <label class="lab">Densidad <b>${Math.round(s.density * 100)} %</b><input type="range" min="0" max="1" step="0.05" value="${s.density}" data-act="sgSet" data-k="density"></label>
        <label class="lab">Golpes suaves de la batería${sel('prob', [[0, 'Suenan siempre'], [1, '3 de cada 4 vueltas'], [2, 'La mitad de las vueltas']], s.prob)}</label>
        <label class="lab">Octava de los synths${sel('octAuto', [[1, 'Según el patch de cada uno'], [0, 'Como se escribe, sin ajustar']], s.octAuto ? 1 : 0)}</label></div>
        <div class="sg-midi">${[0, 1].map((m) => html`<label class="note"><input type="checkbox" class="chk" data-act="sgSet" data-k="midi${m}" ${s.midi[m] ? 'checked' : ''}> Usar MIDI ${m + 1} (${m ? 'drone / FX' : 'pad / acordes'}) para otro sinte</label>${s.midi[m] ? figSel(m + 2) : ''}`)}</div>` : ''}
      ${sgMoveBox(s)}
      <h3 class="sg-h">Estructura</h3>
      <div class="sg-strats" role="radiogroup" aria-label="Estructura">${s.custom ? html`<button class="sg-strat on" role="radio" aria-checked="true" data-act="sgEdit"><span class="sg-sn">${SG_CUSTOM.name}</span><svg class="sg-shape" viewBox="0 0 120 22" preserveAspectRatio="none" aria-hidden="true"><path class="l" d="${sgShapePath(s.sections, 120, 22).line}"/></svg><span class="sg-sm">${s.sections.reduce((a, x) => a + x.bars, 0)} compases</span></button>` : ''}${STRATEGY_IDS.map(strat)}</div>
      <p class="note sg-desc">${st.desc}</p>
    </div>
    <div>
      <div class="box sg-arr">
        <div class="sg-bar">
          ${dk.playBtn(!!soloOut())}
          <span class="sg-sep"></span>
          <button class="btn accent" data-act="sgNew" title="N · otra armonía, otras figuras y otra batería del mismo tipo">Otra canción</button><button class="btn" data-act="sgPats" title="P · la misma armonía y las mismas figuras, con otras notas">Otros patrones</button><button class="btn" data-act="sgStruct" title="E">Otra estructura</button>
          <button class="btn sg-un" data-act="sgUndo" ${SGH.undo.length ? '' : 'disabled'} title="Deshacer · Ctrl Z" aria-label="Deshacer">↶</button><button class="btn sg-un" data-act="sgRedo" ${SGH.redo.length ? '' : 'disabled'} title="Rehacer · Ctrl Mayús Z" aria-label="Rehacer">↷</button>
          <span class="sp"></span><button class="btn" data-act="sgSongSave">Guardar canción</button>
        </div>
        <div class="link-ctl sg-outs"><span class="lbl">Salida</span><span class="segb">${outBtn('dev', 'Circuit Tracks', !pc, !port)}${SK ? outBtn('pc', 'Ordenador (boceto)', pc) : ''}</span>${port ? '' : html`<button class="btn small" data-act="duoConnect">Conectar Circuit Tracks</button>`}${pc ? html`<span class="note">Un sonido sencillo para juzgar las notas y el ritmo; los patches y samples suenan en Circuit Tracks.</span>` : ''}</div>
        ${port ? linkBox() : ''}
        <h3>Arreglo · ${st.name}<small>${tl.bars} compases · ${tl.scenes.length} escenas · ${nfx(sgMinutes(tl.sections, s.tempo))} min a ${s.tempo} BPM · ${songKeyName(s.root, s.scale)}</small></h3>
        ${idea ? html`<p class="sg-idea"><b>${muChordNames(s.scale, s.root, idea.H)}</b> <span class="mono">${muProgText(s.scale, idea.H)}</span><span class="sg-dot">groove B</span><b>${muChordNames(s.scale, s.root, idea.HB)}</b></p>` : ''}
        ${tl.changed.length || tl.cut.length ? html`<p class="note warnc" style="margin:-4px 0 8px">Ajustado para que Circuit Tracks lo toque igual que aquí (16 escenas como mucho): ${[...tl.changed.map((c) => `${L[c.id] || c.id} ${c.from}→${c.to} compases`), ...tl.cut.map((c) => `${L[c] || c} fuera`)].join(' · ')}.</p>` : ''}
        ${tl.timer == null ? html`<p class="note warnc" style="margin:-4px 0 8px">Usas MIDI 1 y MIDI 2: no queda pista libre para marcar la duración de las escenas, así que cada escena dura su cadena más larga y hacen falta más escenas.</p>` : ''}
        <div class="sg-tl duo-tl solo-tl" id="sgTl">
          ${dk.heads(L)}
          ${lanes}
          ${dk.overlay()}
        </div>
        ${sgLegend(s)}
        ${sgSecPanel(s, L)}
        <div class="sg-edbar"><button class="btn small ${S.sgEdit ? 'on' : ''}" data-act="sgEdit" aria-expanded="${!!S.sgEdit}">Ver toda la estructura en una tabla</button>${S.sgEdit ? html`<button class="btn small" data-act="sgSecAdd">+ Sección</button>` : ''}</div>
        ${S.sgEdit ? sgEditor(s, tl, L, off) : ''}
        ${dk.loopbar()}
        ${sndNote()}
      </div>
      ${sgIdeasBox()}
      ${dk.loopsBox()}
      ${sgSongsBox()}
      <div class="sg-two">
        <div class="box sg-rec"><h3>Llevarla a Circuit Tracks</h3>
          ${b ? html`<h4 class="mlabel">Como proyecto del pack</h4>
          <p class="note">La canción entera, con sus ${tl.scenes.length} escenas encadenadas, los patches y los samples de cada carril. Viaja en el .circuittrackspack (Packs → ⤓ Para Components).</p>
          <div class="row2" style="gap:8px;flex-wrap:wrap;align-items:center"><select class="field small" data-act="sgSet" data-k="proj" aria-label="Número de proyecto">${[...Array(64).keys()].map((i) => html`<option value="${i + 1}" ${proj === i + 1 ? 'selected' : ''}>Proyecto ${i + 1}${projects[i] ? ' · ocupado' : ''}</option>`)}</select><button class="btn primary" data-act="sgToPack">Guardar en «${b.name}»</button>${projects[proj - 1] ? html`<span class="note warnc">Sustituye a «${projects[proj - 1].name || 'sin nombre'}».</span>` : ''}</div>` : html`<p class="note">Con un pack abierto (Packs) puedes guardar aquí la canción entera como proyecto, sin grabar nada.</p>`}
          <h4 class="mlabel" style="margin-top:14px">Grabándola</h4>
          <p class="note">La herramienta graba los patrones de uno en uno y en todas las pistas a la vez: tú eliges el patrón 1 en cada pista y pulsas REC, la herramienta lo graba; luego el 2, y así. Son ${used.length} pasadas.${long.length && s.steps === 16 ? html` <b>${long.join(' y ')}: patrones de 32 pasos.</b> Antes de grabar cada uno, la herramienta te recuerda alargarlo en esa pista; las demás siguen en 16.` : ''}${s.steps === 32 ? html` <b>Con 32 pasos hay que poner antes cada patrón a 32 pasos en Circuit Tracks</b> (si no, la segunda mitad se graba encima de la primera); con 16 no hace falta preparar nada.` : ''}</p>
          <div class="sg-slots">${used.map((k) => html`<span class="sg-slot ${s.recorded[k] ? 'done' : ''}"><b>${k + 1}</b>${parts ? '' : SLOT_ROLES[k]}</span>`)}${used.includes(7) ? '' : html`<span class="sg-slot sg-empty"><b>8</b>${SLOT_ROLES[7]}</span>`}</div>${parts ? sgSlotTable(c) : ''}
          <div class="row2" style="margin-top:10px;flex-wrap:wrap;gap:6px"><button class="btn rec" data-act="sgRec" ${S.dev.session && !S.recording ? '' : 'disabled'}>● Grabar los patrones en Circuit Tracks</button><span class="sp"></span><button class="btn" data-act="sgSheet">Descargar hoja de ruta</button><button class="btn" data-act="sgMidi">Exportar .mid de la canción</button>${sel('drumMap', [['circuit', 'Batería: notas de Circuit Tracks'], ['gm', 'Batería: Drum Rack (36/38/42/46)']], s.drumMap, 'aria-label="Notas de la batería"')}</div>
          <h4 class="mlabel" style="margin-top:14px">Hoja de ruta: ${tl.scenes.length} escenas</h4>
          <ol class="steps note">
            <li>Para cada escena <b>nueva</b>: en Patterns View pon a cada pista su cadena (mantén el primer patrón y pulsa el último; 8 = patrón vacío). Después, en Mixer View, mantén <b>Shift</b> y pulsa el pad de la escena.</li>
            <li>Las escenas marcadas «= N» son copias: mantén <b>Duplicate</b>, pulsa la escena N y luego la de destino.</li>
            ${tl.timer != null ? html`<li><b>${SONG_TRACKS[tl.timer].label}</b> no suena: su cadena de patrones vacíos (⏱) solo marca cuánto dura la escena. Sin ella, la escena duraría lo que la cadena más corta de la batería.</li>` : ''}
            <li>Encadena las escenas: mantén la <b>1</b> y pulsa la <b>${tl.scenes.length}</b>. Cada escena suena una vez y pasa a la siguiente.</li></ol>
          <div class="sg-rmw"><table class="t sg-rm"><tr><th>Esc.</th><th>Sección</th><th>Comp.</th>${SONG_TRACKS.map((tr, t) => (off.has(t) && t !== tl.timer ? '' : html`<th>${tr.label}</th>`))}</tr>
            ${rm.map((r) => html`<tr class="${r.same ? 'dup' : ''}"><td class="mono">${r.scene}</td><td>${L[r.id] || r.id}${r.of > 1 ? html` <span class="dimc">${r.copy + 1}/${r.of}</span>` : ''}${r.end ? html` <span class="dimc" title="Última escena de la sección: el groove remata con A’ y fill">· remate</span>` : ''}${r.gap ? html` <span class="dimc" title="El último compás antes del drop, casi vacío">· corte</span>` : ''}</td><td class="mono">${r.bars}</td>${r.same ? html`<td class="mono dimc" colspan="${r.chains.filter((c, t) => !off.has(t) || t === tl.timer).length}">= ${r.same} (Duplicate)</td>` : r.chains.map((c, t) => (off.has(t) && t !== tl.timer ? '' : html`<td class="mono ${c ? '' : 'dimc'}">${c || '8'}</td>`))}</tr>`)}</table></div>
        </div>
        <div class="box sg-tips"><h3>Para que impacte</h3><h4 class="mlabel">${st.name}</h4><ul class="hints">${st.tips.map((x) => html`<li>${x}</li>`)}</ul><h4 class="mlabel" style="margin-top:12px">Siempre</h4><ul class="hints">${SG_TIPS.map((x) => html`<li>${x}</li>`)}</ul></div>
      </div>
    </div>
  </div></div>`;
}
// En el proyecto el movimiento va por patrones: el synth suena más cerrado en el patrón de intros y breaks y más abierto en el
// groove B. (Un recorrido más largo que el patrón no cabe en él: el del filtro general se hace con Master Filter.)
function sgProjectMoves(s) {
  const mv = sgMoveOf(s); if (!mv.synth || !(mv.amt > 0)) return [];
  const c = sgCmp(s), lift = { 0: -0.5, 5: 0.14, 6: 0.14 };
  return [0, 1].map((t) => [t, sgKnob(t, s)]).filter(([, kn]) => kn).map(([t, kn]) => ({ t, lane: kn.k, values: Array.from({ length: 8 }, (_, k) => sgKnobAt(kn, lift[c.roles?.[t]?.[k] ?? [0, 1, 1, 1, 1, 5, 5, 7][k]] || 0, mv.amt)) }));
}
// La canción entera como proyecto .ncs de Circuit Tracks
async function sgProject(b) {
  const s = sgState(), tl = sgTl(), N = s.steps, c = sgCmp(s);
  const slotOf = (t) => { const i = s.patches[t] ? b.slots.indexOf(s.patches[t]) : -1; return i >= 0 ? i : null; };
  const patches = [0, 1].map((t) => { const p = s.patches[t] && lib.byId(s.patches[t]); return p ? duoPayload(p) : null; });
  return writeTracksProject(await duoTemplate(), {
    name: sgName(s).replace(/·/g, '-'), tempo: s.tempo, swing: sgSwing(s), root: s.root, scaleType: DUO_SCALE_IDS.indexOf(s.scale), steps: N,
    patterns: c.tracks.map((slots, t) => slots.map((p) => (sgOff().has(t) ? [] : p.notes))), moves: sgProjectMoves(s), lengths: (t, k) => (t === tl.timer ? 16 : c.tracks[t][k].notes.length ? c.stepsT[t] : N),
    scenes: tl.scenes.map((sc) => ({ chains: sc.tracks.map((x) => ({ from: x.from, to: x.to })) })),
    patchSlots: [slotOf(0), slotOf(1)], patches, drumSamples: [0, 1, 2, 3].map((k) => (s.drums?.[k] != null && s.drums[k] !== '' ? +s.drums[k] : null)),
  });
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
  return sgRecordWith({ fam: sgCmp(s), tl: sgTl(), off: sgOff(), steps: s.steps, tempo: s.tempo, keyName: songKeyName(s.root, s.scale), loadPatches: sgLoadPatches, hasPatches: s.patches.some(Boolean), recorded: s.recorded, swing: sgSwing(s), onSave: sgSave });
}
async function sgRecordWith(ctx) {
  const ss = S.dev.session; if (!ss || S.recording) return;
  const { fam, tl, off, steps, tempo } = ctx, same23 = fam.tracks.every((x, t) => off.has(t) || JSON.stringify(x[1].notes) === JSON.stringify(x[2].notes)), slots = usedSlots(tl), on = SONG_TRACKS.filter((_, t) => !off.has(t)).map((x) => x.label);
  // v4.2: una pista con varias figuras puede llevar patrones de 32 pasos aunque las demás sigan en 16
  const parts = !!fam.parts && Object.keys(fam.parts).length > 0, long = steps === 32 || !fam.stepsT ? [] : SONG_TRACKS.map((_, t) => t).filter((t) => !off.has(t) && fam.stepsT[t] === 32), longAt = (k) => long.filter((t) => fam.tracks[t][k].notes.length).map((t) => SONG_TRACKS[t].label);
  const ok = await modal('Grabar la canción en Circuit Tracks', html`<ol class="steps">
    <li>Abre un <b>proyecto vacío</b> en Circuit Tracks: la grabación se suma a lo que haya.</li>
    <li>Pon la escala del proyecto en <b>${ctx.keyName}</b> (Scale View) o en <b>Chromatic</b>, y el tempo en <b>${tempo} BPM</b>${ctx.swing && ctx.swing !== 50 ? html`, con el swing en <b>${ctx.swing}</b> (Tempo View, macro 2)` : ''}.</li>
    ${steps === 32 ? html`<li><b>32 pasos:</b> en cada pasada la herramienta te recordará alargar el patrón a 32 pasos en cada pista antes de grabar. Si no, Circuit Tracks lo toca de 16 y la segunda mitad se graba encima de la primera.</li>` : long.length ? html`<li><b>${long.map((t) => SONG_TRACKS[t].label).join(' y ')}: 32 pasos.</b> En cada pasada la herramienta te dirá qué patrón alargar a 32 pasos antes de grabar. Las demás pistas siguen en 16.</li>` : html`<li>Patrones de <b>16 pasos</b>: no hay que preparar nada (es la longitud del proyecto vacío).</li>`}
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
    const k = slots[i], lg = longAt(k), n = lg.length ? 32 : steps;
    const go = await modal(parts ? `Patrón ${k + 1}` : `Patrón ${k + 1} · ${SLOT_ROLES[k]}`, html`<p class="note">Pasada ${i + 1} de ${slots.length}.</p><ol class="steps">
      <li>En Patterns View, elige el <b>patrón ${k + 1}</b> en cada pista: ${on.join(', ')}.</li>
      ${steps === 32 ? html`<li>En cada una de esas pistas (con su patrón ${k + 1} a la vista), mantén <b>Duplicate</b> y pulsa <b>Step Page</b>: el patrón pasa a 32 pasos (está vacío, no copia nada). Si Step Page ya alterna azul y naranja, ya mide 32.</li>` : ''}
      ${lg.length ? html`<li>Solo en <b>${lg.join(' y ')}</b> (con su patrón ${k + 1} a la vista), mantén <b>Duplicate</b> y pulsa <b>Step Page</b>: el patrón pasa a 32 pasos. Las demás pistas, sin tocar.</li>` : ''}
      <li>Pulsa <b>REC</b> en Circuit Tracks (sin Play).</li>
      <li>Pulsa «Grabar patrón ${k + 1}».</li></ol>
      ${k === 2 && same23 ? html`<p class="note">El patrón 3 es igual que el 2 (así el groove repite A). Puedes grabarlo igual o, más rápido, copiarlo en Circuit Tracks: en Patterns View, mantén <b>Duplicate</b>, pulsa el patrón 2 y después el 3 en cada pista, y salta esta pasada.</p>` : ''}`,
    [{ label: 'Terminar aquí', value: 'stop' }, { label: 'Saltar', value: 'skip' }, { label: `● Grabar patrón ${k + 1}`, primary: true, value: 'rec' }]);
    if (!go || go === 'stop') break;
    if (go === 'skip') continue;
    const events = slotEvents(fam, k, { channels: chans, drumChannel: dch, off });
    const r = ss.recordPattern(events, { tempo, steps: n, swing: 0, lead: 250 });
    S.recording = true; rerender();
    toast(`● Grabando el patrón ${k + 1} (${n} pasos)…`, Math.max(1500, r.end - performance.now()));
    await waitMs(Math.max(0, r.end - performance.now() + 150));
    S.recording = false; ctx.recorded[k] = true; ctx.onSave?.(); rerender();
  }
  const done = slots.filter((k) => ctx.recorded[k]).length;
  if (done) await modal('Patrones grabados', html`<p>${done} de ${slots.length} patrones grabados. Ahora monta las escenas con la hoja de ruta (la tienes en la sección y en «Descargar hoja de ruta») y guarda el proyecto con <b>Save</b>.</p>`);
}

// ---------- hoja de ruta y .mid ----------
function sgSheet() {
  const s = sgState(), tl = sgTl(), L = SG_SEC(), off = sgOff(), st = sgStratOf(s);
  const cols = SONG_TRACKS.map((tr, t) => (off.has(t) ? null : tr.label)), w = 9;
  const keep = (t) => !off.has(t) || t === tl.timer;
  const rows = songRoadmap(s.fam, tl, s.tempo).map((r) => [String(r.scene).padStart(3), ((L[r.id] || r.id) + (r.of > 1 ? ` ${r.copy + 1}/${r.of}` : '') + (r.end ? ' ' + '· remate' : '') + (r.gap ? ' ' + '· corte' : '')).padEnd(18), String(r.bars).padStart(4), ...(r.same ? [`= escena ${r.same} (Duplicate)`] : r.chains.map((c, t) => (keep(t) ? (c || '8').padEnd(w) : null)))].filter((x) => x != null).join('  '));
  const head = ['Esc.', 'Sección'.padEnd(18), 'Comp.', ...SONG_TRACKS.map((tr, t) => (keep(t) ? tr.label.padEnd(w) : null)).filter(Boolean)].join('  ');
  const parts = sgHasParts(s), slots = parts ? sgSlotLines() : usedSlots(tl).map((k) => `  ${k + 1}  ${SLOT_ROLES[k]}`);
  const txt = [`${KINDS[s.kind].label} · ${st.name} · ${songKeyName(s.root, s.scale)} · ${s.tempo} BPM · swing ${sgSwing(s)} · ${tl.bars} compases · semilla ${s.seed}`,
    ...(s.fam.idea ? [`Acordes: ${muChordNames(s.scale, s.root, s.fam.idea.H)} · groove B: ${muChordNames(s.scale, s.root, s.fam.idea.HB)}`] : []), ...SONG_TRACKS.map((tr, t) => (off.has(t) ? null : `${tr.label}: ${sgPlays(s.fam, t)}`)).filter(Boolean), '',
    'Patrones de cada pista (los graba la herramienta):', ...slots, ...(parts ? ['  El patrón que no aparece está vacío.'] : ['  8  Silencio (vacío)']), '',
    'Escenas (cadena de patrones de cada pista; 8 = silencio; ⏱ = patrones vacíos que marcan la duración):', head, ...rows, '',
    `Encadena las escenas 1–${tl.scenes.length}: mantén la 1 y pulsa la ${tl.scenes.length}. Cada escena suena una vez.`, '', 'Consejos', ...st.tips.map((x) => '- ' + x), ...SG_TIPS.map((x) => '- ' + x)].join('\n');
  download(`Hoja de ruta - ${safeFile(st.name + ' ' + s.seed)}.txt`, txt, 'text/plain');
}
// El movimiento, para el .mid: macros en la pista de cada synth y el filtro general en la suya (canal 16)
function soloMidCC() {
  const s = sgState(), mv = sgMoveOf(s), secs = soloCur().tl.sections, end = soloCur().tl.bars * 16, out = []; if (!(mv.amt > 0)) return out;
  if (mv.master) out.push({ t: null, ch: 15, num: 74, pts: muCurve((k) => muSweep(secs, k, mv.amt), 0, end) });
  if (mv.synth) for (const t of [0, 1]) { const kn = sgKnob(t, s); if (kn) out.push({ t, ch: sgChannels()[t], num: 80 + kn.k, pts: muCurve((k) => sgKnobAt(kn, muLift(secs, k), mv.amt), 0, end) }); }
  return out;
}
function sgMidi() {
  const s = sgState(), tl = sgTl(), st = sgStratOf(s);
  const bytes = songToMidi(sgCmp(s), tl, { tempo: s.tempo, swing: sgSwing(s), channels: sgChannels(), drumChannel: S.dev.chDrum ?? 9, drumMap: s.drumMap, name: st.name, off: sgOff(), cc: soloMidCC() });
  download(`${safeFile(KINDS[s.kind].label + ' ' + st.name + ' ' + s.seed)}.mid`, bytes, 'audio/midi');
}

// después de un cambio: si el trozo elegido ya no cabe en la canción, se quita (y se para)
function sgFix({ stop = false } = {}) {
  const T = SOLO_DECK.T;
  if (stop || (T.sel && T.sel.to > soloCur().tl.bars * 16)) { SOLO_DECK.stop(); T.sel = null; }
  rerender();
}
// Cambios en la estructura o en lo que toca cada pista en una sección: pasa a ser «Tu estructura». f recibe las secciones y el
// material y devuelve las secciones, o { fam, sections }. Si las figuras no caben en los 8 patrones de una pista, no se hace.
function sgSections(f, { quiet = false, keep = [] } = {}) {
  if (sgMode() === 'duo') { duoSections2(f); return true; }
  const s = sgState(), T = SOLO_DECK.T, was = T.sel && soloCur().tl.sections.find((x) => T.sel.from >= x.start * 16 && T.sel.from < (x.start + x.bars) * 16), old = T.sel, c0 = sgCmp0(s), at0 = sgSecIx(s);
  const r = f(s.sections.map((x, i) => ({ ...x, at: i })), s.fam); if (!r) return false;
  const full = r === 'full', pr = full ? null : partsPrune(r.fam || s.fam, r.sections || r), c = full ? null : partsCompile(pr.fam, pr.sections, { off: sgOff(), prep: (x) => sgFamP(s, x) });
  if (full || partsFail(c) > partsFail(c0)) { if (!quiet) { const ts = full ? [S.sgLane ?? 1] : c.use.map((u, t) => ((u?.fail.length || 0) > (c0.use[t]?.fail.length || 0) ? t : -1)).filter((t) => t >= 0); rerender(); sgNoFit(ts, c, pr, keep); } return false; }
  const secs = pr.sections, ix = was ? secs.findIndex((x) => x.at === was.index) : -1, sx = secs.findIndex((x) => x.at === at0);
  sgPush(); if (JSON.stringify(c.tracks) !== JSON.stringify(c0.tracks)) s.recorded = {};
  s.fam = pr.fam; s.sections = secs.map(({ at, ...x }) => x); s.custom = true; S.sgSec = sx >= 0 ? sx : Math.min(at0, secs.length - 1); SGI.cache = null; sgSave();
  // el trozo en bucle sigue en su sección aunque la sección se mueva, también mientras suena
  const now = ix >= 0 ? soloCur().tl.sections.find((x) => x.index === ix) : null;
  if (now) { const d = now.start * 16 - was.start * 16, len = Math.min(old.to - old.from, (soloCur().tl.bars - now.start) * 16), from = Math.min(old.from + d, soloCur().tl.bars * 16 - len); T.sel = { from, to: from + len }; T.segs = T.segs.map((g) => (g.clip.kind === 'song' && g.clip.from === old.from && g.clip.to === old.to ? { ...g, clip: { ...g.clip, from, to: from + len } } : g)); }
  sgFix(); return true;
}
Object.assign(A, {
  sgKind: (el) => {
    const s = sgState(), k = el.dataset.v, K = KINDS[k]; if (!K) return;
    sgPush(); Object.assign(s, { kind: k, from: null, figs: {}, lanes: {}, style: 'auto', harm: 'auto', phrase: 'auto', swing: null, pseed: null, reshuffle: 0 });
    if (!s.tempoTouched) s.tempo = K.tempo; if (sgFreeScale(s)) s.scale = K.scales[0];
    if (!s.stratTouched && !s.custom) s.strategy = K.strat[0];
    SGI.page = 0; sgRegen(); sgFix({ stop: !SOLO_DECK.T.sel });
  },
  sgStrat: (el) => { const s = sgState(); sgPush(); s.strategy = el.dataset.v; s.reshuffle = 0; s.custom = false; s.stratTouched = true; sgRegen({ keepFam: true }); sgFix({ stop: true }); },
  sgNew: () => {
    const s = sgState(), K = KINDS[s.kind]; sgPush(); s.seed = (s.seed % 99998) + 1; s.from = null; s.pseed = null; s.lanes = {}; s.reshuffle = 0;
    if (sgFreeScale(s)) s.scale = K.scales[muHash(s.seed) % K.scales.length];
    sgRegen(); sgFix({ stop: !SOLO_DECK.T.sel });
  },
  sgPats: () => { const s = sgState(); sgPush(); s.pseed = (s.pseed ?? s.seed) + 1; s.lanes = Object.fromEntries(Object.entries(s.lanes).map(([t, x]) => [t, x.pat ? x : { fig: x.fig }])); sgRegen({ keepSections: true, part: 'none', reseed: true }); sgFix(); },
  sgStruct: () => { const s = sgState(); sgPush(); s.reshuffle++; s.custom = false; sgRegen({ keepFam: true }); sgFix({ stop: true }); },
  sgUndo: () => { if (SGH.undo.length) sgTravel(SGH.undo, SGH.redo); }, sgRedo: () => { if (SGH.redo.length) sgTravel(SGH.redo, SGH.undo); },
  sgReroll: (el) => { const s = sgState(), t = +el.dataset.i; sgLane([t], { fig: s.fam.figs?.[t] || s.figs[t], seed: muHash('otra', t, s.lanes[t]?.seed ?? s.seed, Date.now()) % 1e9 }); },
  sgLock: (el) => { const s = sgState(), i = +el.dataset.i; s.locked = s.locked.includes(i) ? s.locked.filter((x) => x !== i) : [...s.locked, i]; sgSave(); rerender(); },
  sgStop: () => { sgStopNow(); rerender(); },
  sgOut: (el) => { const v = el.dataset.v === 'pc' ? 'pc' : 'dev'; if ((v === 'pc') === soloPC()) return; SOLO_DECK.stop(); lib.settings.songOut = v; lib.store.putMany('settings', [{ id: 'songOut', value: v }]); rerender(); },
  // ideas
  sgIdeaTab: (el) => { const v = el.dataset.v; SGI.t = v === 'song' || v === 'drums' ? v : +v; SGI.fig = ''; SGI.page = 0; SGI.cache = null; rerender(); if (el.dataset.go) document.querySelector('.sg-ideas')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); },
  sgIdeaSec: (el) => { SGI.sec = el.dataset.v === '1'; SGI.page = 0; SGI.cache = null; rerender(); },
  sgIdea: (el) => sgUseIdea(+el.dataset.i),
  sgEditLane: (el) => sgEditLane(el.dataset.v === 'drums' ? 'drums' : +el.dataset.v),
  sgMoreIdeas: () => { SGI.page++; SGI.cache = null; rerender(); },
  // estructura
  sgEdit: () => { S.sgEdit = !S.sgEdit; rerender(); },
  sgCell: (el, e) => sgSections((secs) => { const x = secs[+el.dataset.i], t = +el.dataset.t, C = SG_CYCLE(t), m = x.mix[t] === 'h' ? 'g' : x.mix[t], i = Math.max(0, C.indexOf(m)), n = C[(i + (e?.shiftKey ? -1 : 1) + C.length) % C.length]; x.mix = x.mix.slice(0, t) + n + x.mix.slice(t + 1); x.energy = mixEnergy(x.mix); return secs; }),
  sgSecBars: (el) => sgSections((secs) => { const x = secs[+el.dataset.i], d = +el.dataset.d, n = d > 0 ? SG_BARS.find((b) => b > x.bars) : [...SG_BARS].reverse().find((b) => b < x.bars); if (!n) return null; x.bars = n; return secs; }),
  sgSecMove: (el) => sgSections((secs) => { const i = +el.dataset.i, j = i + +el.dataset.d; if (j < 0 || j >= secs.length) return null; [secs[i], secs[j]] = [secs[j], secs[i]]; return secs; }),
  sgSecDup: (el) => sgSections((secs) => { const i = +el.dataset.i; secs.splice(i + 1, 0, { ...secs[i] }); return secs; }),
  sgSecDel: (el) => sgSections((secs) => { if (secs.length < 2) return null; secs.splice(+el.dataset.i, 1); return secs; }),
  sgSecAdd: () => sgSections((secs) => [...secs, { id: 'groove', bars: 8, mix: 'gg--gggg', energy: mixEnergy('gg--gggg') }]),
  // mis canciones
  sgSongSave: async () => {
    const duo = sgMode() === 'duo', list = sgSongs(), was = list.find((x) => x.id === (duo ? DuoT.from : sgState().from) && !!x.duo === duo), full = list.length >= 60; if (full && !was) { toast('Ya hay 60 canciones: quita alguna para guardar más.'); return; }
    const name = (m) => $('#sgSongName', m).value.trim();
    const v = await modal('Guardar canción', html`<label class="lab">Nombre<input class="field" id="sgSongName" value="${was ? was.name : duo ? duoName() : sgName()}" maxlength="80"></label>${was ? html`<p class="note">Esta canción ya está en «Mis canciones»: guarda los cambios en ella o déjala como está y haz otra.</p>` : ''}`,
      [{ label: 'Cancelar', value: null }, ...(was ? [{ label: 'Guardar como nueva', value: (m) => (full ? null : { name: name(m) }) }] : []), { label: was ? 'Guardar cambios' : 'Guardar', primary: true, value: (m) => ({ name: name(m), over: !!was }) }]);
    if (!v || !v.name) return;
    const id = v.over ? was.id : 'C' + Date.now().toString(36); if (duo) DuoT.from = id; else sgState().from = id; const x = { id, name: v.name, at: Date.now(), ...(duo ? { duo: duoShared(duoS()) } : { song: sgOctBake(sgSnap()) }) };
    await sgSongsEdit((l) => (v.over && l.some((y) => y.id === id) ? l.map((y) => (y.id === id ? x : y)) : [x, ...l])); if (!duo) sgSave(); toast(v.over ? `Cambios guardados en «${v.name}».` : `Canción guardada: «${v.name}».`); rerender();
  },
  sgSongOpen: (el) => { const x = sgSongs()[+el.dataset.i]; if (!x) return; if (x.duo) { duoOpen(x); return; } sgPush(true); const was = sgState(), sv = x.song; // lo que la canción no tenga elegido se queda como está
    S.song = { ...SG_BLANK(), ...sv, patches: [0, 1].map((t) => sv.patches?.[t] || was.patches[t] || ''), drums: [0, 1, 2, 3].map((k) => sv.drums?.[k] ?? was.drums?.[k] ?? null), from: x.id }; SGI.cache = null; sgSketchSync(); sgSave(); sgFix({ stop: true }); toast(`«${x.name}» abierta. Ctrl Z vuelve a la de antes.`); },
  sgSongDel: async (el) => {
    const i = +el.dataset.i, x = sgSongs()[i]; if (!x) return; await sgSongsEdit((l) => l.filter((y) => y.id !== x.id)); rerender();
    toastAct(`Quitada «${x.name}».`, 'Deshacer', async () => { await sgSongsEdit((l) => (l.some((y) => y.id === x.id) ? l : [...l.slice(0, i), x, ...l.slice(i)])); rerender(); });
  },
  sgSongRen: async (el) => {
    const i = +el.dataset.i, x = sgSongs()[i]; if (!x) return;
    const v = await modal('Nombre de la canción', html`<input class="field" id="sgSongName" value="${x.name}" maxlength="80">`, [{ label: 'Cancelar', value: null }, { label: 'Guardar', primary: true, value: (m) => $('#sgSongName', m).value }]);
    if (v == null || !v.trim()) return; await sgSongsEdit((l) => l.map((y) => (y.id === x.id ? { ...y, name: v.trim() } : y))); rerender();
  },
  sgToPack: async () => {
    const b = sndBank(); if (!b) return; const s = sgState(), n = s.proj || 1;
    try { const bytes = await sgProject(b); await lib.ctpPutProject(b, n - 1, { name: sgName(s), bytes }); toast(`Canción guardada como proyecto ${n} de «${b.name}». Exporta el pack (Packs → ⤓ Para Components) y envíalo a Circuit Tracks.`, 7000); rerender(); } catch (e) { toast('No se pudo guardar el proyecto: ' + e.message, 6000); }
  },
  sgRec: () => sgRecord(),
  sgSheet: () => sgSheet(),
  sgMidi: () => sgMidi(),
  sgMore: () => { S.sgMore = !S.sgMore; rerender(); },
});
document.addEventListener('change', (e) => {
  const el = e.target, act = el.dataset?.act;
  if (act === 'sgIdeaFig' && el.value.startsWith('pat:')) { const p = (lib.settings.patterns || []).find((x) => x.id === el.value.slice(4)), t = SGI.t; if (p) { SGI.fig = ''; const i = SGI.sec ? sgSecIx() : null; sgPutPattern(p, t, i); SGI.cache = null; rerender(); if (i != null) sgHear(i); else sgAudition(t); } return; }
  if (act === 'sgIdeaFig') { SGI.fig = el.value; SGI.page = 0; SGI.cache = null; rerender(); return; }
  if (act === 'sgSecType') { const i = +el.dataset.i; sgSections((secs) => { secs[i].id = el.value; return secs; }); return; }
  if (act !== 'sgSet') return;
  const s = sgState(), k = el.dataset.k, v = el.value, T = SOLO_DECK.T;
  if (/^mv/.test(k)) { // movimiento: entra en lo que suena
    sgPush(); const mv = { ...sgMoveOf(s), knob: [...sgMoveOf(s).knob] }; if (k === 'mvmaster') mv.master = el.checked; else if (k === 'mvsynth') mv.synth = el.checked; else if (k === 'mvamt') mv.amt = +v; else mv.knob[+k[3]] = v === 'auto' || v === 'off' ? v : +v;
    const was = soloNeutral(), outs = T.playing === 'notes' ? T.player?.o?.outs : null; s.move = mv; sgSave(); if (outs) for (const e of was) try { outs[e.dev]?.send(e.msg, performance.now() + 5); } catch { /* sin puerto */ } rerender(); return;
  }
  if (k === 'vary') { const had = s.custom && sgHasParts(s); sgPush(); s.vary = +v; sgRevary(); if (had) toast('Las figuras que habías puesto por secciones se han repartido otra vez. Ctrl Z las devuelve.', 5000); sgFix(); return; }
  if (k === 'cut') { sgPush(); s.cut = v; s.recorded = {}; sgSave(); sgFix(); return; }
  if (k === 'octAuto') { sgPush(); s.octAuto = +v; s.oct = {}; s.recorded = {}; sgSave(); sgFix(); return; }
  if (k === 'prob') { sgPush(); s.prob = +v; sgSave(); rerender(); return; }
  if (k === 'drumMap' || k === 'proj') { s[k] = k === 'proj' ? +v : v; sgSave(); if (k === 'proj') rerender(); return; }
  if (v === '' && (k === 'style' || /^st\d$/.test(k))) return; // «De Ideas»: ya está puesta
  sgPush();
  if (k === 'tempo' || k === 'swing') { // sigue sonando, al tempo nuevo
    if (k === 'tempo') { s.tempo = Math.max(40, Math.min(240, +v || 128)); s.tempoTouched = true; if (s.fam) s.fam = { ...s.fam, tempo: s.tempo }; } else s.swing = Math.max(50, Math.min(70, +v || 50));
    sgSketchSync(); sgSave();
    if (T.playing === 'notes') { const cur = T.segs[duoSegAt(T.segs, T.player.cursor)?.i ?? 0]; if (cur) { SOLO_DECK.start([{ ...cur, at: 0 }], { to: cur.once ? duoClipLen(cur.clip) : Infinity }); return; } }
    rerender(); return;
  }
  let stop = false;
  if (k === 'root' || k === 'scale') { s[k] = k === 'root' ? +v : v; if (k === 'scale') { s.scaleTouched = true; if (!muProgList(v).includes(s.harm)) s.harm = 'auto'; } sgRegen({ keepSections: true, part: k === 'root' ? 'none' : 'harm' }); }
  else if (k === 'steps') { s.steps = +v; s.locked = []; sgRegen({ part: 'harm', keepSections: s.custom }); stop = true; }
  else if (k === 'density') { s.density = +v; sgRegen({ keepSections: true, part: 'none' }); }
  else if (k === 'harm' || k === 'phrase') { // una armonía de cuatro acordes no cabe en una frase más corta: manda lo último que se elige
    s[k] = v; if (s.harm !== 'auto' && +s.phrase && s.harm.split('-').length > +s.phrase) { if (k === 'harm') { s.phrase = 'auto'; toast('Esa armonía necesita una frase más larga: la frase pasa a «Según el tipo».'); } else { s.harm = 'auto'; toast('La armonía que tenías no cabe en esa frase: pasa a «Según el tipo».'); } }
    sgRegen({ keepSections: true, part: 'harm' });
  }
  else if (k === 'style') { s.style = v; s.lanes = Object.fromEntries(Object.entries(s.lanes).filter(([t]) => +t < 4)); s.locked = s.locked.filter((t) => t < 4); sgRegen({ keepSections: true, only: new Set([4, 5, 6, 7, ...(s.locked.includes(0) ? [] : [0])]), part: 'style' }); }
  else if (/^st\d$/.test(k)) { const t = +k[2]; s.figs = { ...s.figs }; if (v === 'auto') delete s.figs[t]; else s.figs[t] = v; s.lanes = { ...s.lanes }; delete s.lanes[t]; s.locked = s.locked.filter((x) => x !== t); sgRegen({ keepSections: true, only: new Set([t]), part: 'fig', t }); }
  else if (/^midi\d$/.test(k)) { s.midi = [...s.midi]; s.midi[+k[4]] = el.checked; s.recorded = {}; sgSave(); stop = true; }
  else return;
  sgFix({ stop });
});
