// ui/app_duo.js — v2.15: Canción a dúo (Circuit Rhythm + Circuit Tracks), dentro de 06 Canciones.
// El motor (core/duo.js) es el mismo archivo que en la herramienta de la Tracks: las dos ven y generan la misma canción.
// Abiertas en el mismo navegador comparten el estado (localStorage): lo que cambias en una aparece en la otra.
// Aquí: los 16 carriles, la escucha en los dos equipos a la vez (también en bucle y cambiando mientras suena), el
// proyecto de la Rhythm dentro del pack, el reloj común para arrancar los dos proyectos y el .mid de las dos partes.
import { duoState, duoFamily, duoPlan, duoEvents, duoMidiOf, duoToMidi, duoLock, duoReroll, duoNext, duoEncode, duoDecode, duoShared, duoDeviceScenes, duoArrange, duoBassStyle, duoLeadStyle, DuoPlayer, DUO_LANES, DUO_L, DUO_SCALE_IDS, DUO_STYLE_IDS, DUO_STYLES, DUO_STRATEGY_IDS, DUO_BASS_STYLES, DUO_LEAD_STYLES, DUO_EXT_STYLES, DUO_STORE_KEY } from '../core/duo.js';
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
const DUO_RANGE_LABEL = { light: 'intro', groove: "A … A'·fill", groove2: 'A', alt: 'B', fillbuild: "A'·fill", build: 'build', break: 'break', off: '' };

// ---------- estado ----------
const DuoUI = { player: null, mutes: new Set(), loop: false, loopSec: null, playing: null, raf: 0, cache: null };
function duoS() {
  if (!S.duo) S.duo = duoState(S._duoSaved || {});
  return S.duo;
}
function duoCur() {
  const st = duoS(), key = JSON.stringify(duoShared(st));
  if (!DuoUI.cache || DuoUI.cache.key !== key) DuoUI.cache = { key, fam: duoFamily(st), plan: duoPlan(st) };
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
}
window.addEventListener('storage', (e) => {
  if (e.key !== DUO_STORE_KEY || !e.newValue) return;
  let x; try { x = JSON.parse(e.newValue); } catch { return; }
  if (!x || !x.st || x.from === 'rhythm') return;
  const before = JSON.stringify(duoShared(duoS()));
  if (before === JSON.stringify(duoShared(x.st))) return;
  const structural = ['strategy', 'reshuffle', 'steps', 'tempo'].some((k) => duoS()[k] !== duoState(x.st)[k]);
  if (structural) duoStop();
  duoSet({ ...duoS(), ...x.st }, { share: false });
  if (S.view === 'songs' && S.songMode === 'duo') { renderView(); toast(t('Canción a dúo actualizada desde la herramienta de la Tracks.'), 'ok', 2500); }
});

// ---------- equipos ----------
function duoOuts() {
  const access = S.midiOn ? S.midi.access : null;
  const outs = access ? [...access.outputs.values()] : [];
  const tracks = outs.find((o) => o.id === S.set.duoTracksOut) || outs.find((o) => /circuit\s*tracks/i.test(o.name)) || null;
  return { rhythm: S.midiOn ? S.midi.out : null, tracks, list: outs };
}
function duoChannels() { const st = duoS(); return { rhythm: S.set.channels.map((c) => c - 1), tracks: [...new Set([...st.tch.map((c) => c - 1)])] }; }
function duoMsgs(fam, plan, a, b) {
  const st = { ...duoS(), rch: S.set.channels };
  return duoEvents(fam, plan, { from: a, to: b, mutes: DuoUI.mutes }).map((e) => ({ ...e, ...duoMidiOf(e, st) }));
}
// lo que suena: siempre la canción actual (lo que cambias mientras suena entra en la vuelta siguiente)
function duoPlay({ fromSection = null, clock = false } = {}) {
  const o = duoOuts();
  if (!o.rhythm && !o.tracks) { toast(t('Conecta las Circuits por USB en 07 Equipo (o con el botón Conectar de esta sección).'), 'warn'); return; }
  duoStop();
  const { plan } = duoCur(), st = duoS();
  const sec = fromSection != null ? plan.sections.find((x) => x.index === fromSection) : null;
  const loop = !clock && DuoUI.loop && (sec || plan.sections.find((x) => x.index === DuoUI.loopSec));
  const from = clock ? 0 : (loop ? loop.start : sec ? sec.start : 0) * 16;
  const to = clock ? plan.bars * 16 : loop ? (loop.start + loop.bars) * 16 : plan.bars * 16;
  if (loop) DuoUI.loopSec = loop.index;
  // el kit del pack en cada pista de la Rhythm (CC 8), si tienes el mismo pack cargado en ella
  if (!clock && o.rhythm && S.pack && !isTracksPack(S.pack)) try { packKit().forEach((sl, i) => { if (sl != null && i !== 5 && i !== 6) S.midi.selectSlot(i, sl); }); } catch { /* sin kit */ }
  DuoUI.player = DuoUI.player || new DuoPlayer();
  DuoUI.player.play({ outs: { rhythm: o.rhythm, tracks: o.tracks }, mode: clock ? 'clock' : 'notes', tempo: st.tempo, swing: st.swing, from, to, loop: !!loop,
    channels: duoChannels(), events: (a, b) => { const c = duoCur(); return duoMsgs(c.fam, c.plan, a, b); }, onEnd: () => { DuoUI.playing = null; cancelAnimationFrame(DuoUI.raf); if (S.view === 'songs') renderView(); } });
  DuoUI.playing = clock ? 'clock' : 'notes';
  if (!o.rhythm || !o.tracks) toast(o.rhythm ? t('No aparece la Circuit Tracks: suena solo la Rhythm.') : t('No aparece la Circuit Rhythm: suena solo la Tracks.'), 'warn', 3500);
  renderView(); duoTick();
}
function duoStop() {
  if (DuoUI.player) DuoUI.player.stop();
  DuoUI.playing = null; cancelAnimationFrame(DuoUI.raf);
}
function duoTick() {
  if (!DuoUI.playing || !DuoUI.player) return;
  const p = DuoUI.player.pos(), { plan } = duoCur(), total = plan.bars * 16;
  const line = document.getElementById('duo-line'), pos = document.getElementById('duo-pos');
  if (p != null) {
    if (line) line.style.left = `calc(170px + (100% - 170px) * ${Math.max(0, p) / total})`;
    if (pos) pos.textContent = t('compás {b} de {n}', { b: Math.max(1, Math.floor(p / 16) + 1), n: plan.bars }) + (DuoUI.playing === 'clock' ? ' · ' + t('reloj a los dos equipos') : '');
  }
  DuoUI.raf = requestAnimationFrame(duoTick);
}

// ---------- vista ----------
function duoModeBar() {
  const duo = S.songMode === 'duo';
  return `<div class="duo-mode" role="radiogroup" aria-label="${t('Canción para')}"><span class="lbl">${t('Canción para')}</span><span class="seg"><button class="${duo ? '' : 'on'}" role="radio" aria-checked="${!duo}" data-act="song-mode" data-v="solo">${t('La Rhythm')}</button><button class="${duo ? 'on' : ''}" role="radio" aria-checked="${duo}" data-act="song-mode" data-v="duo">${t('Rhythm + Tracks (dúo)')}</button></span></div>`;
}
function renderDuo(v) {
  const st = duoS(), { fam, plan } = duoCur(), ST = STRAT(), L = SEC_LABEL(), LU = DUO_LANE_UI(), SL = DUO_SYNTH_LABEL();
  const o = duoOuts(), W = 100 / plan.bars, eshape = shapePath(plan.sections, 1000, 34), minutes = (plan.bars * 4) / st.tempo;
  const lanes = DUO_LANES.map((ln, l) => ({ ln, l })).filter(({ l }) => !DUO_HIDDEN.has(l));
  const sub = (l) => {
    const id = DUO_LANES[l].id;
    if (id === 'bass') return SL[duoBassStyle(st)];
    if (id === 'lead') return SL[duoLeadStyle(st)];
    if (id === 'ext') return st.ext ? SL[st.ext] : t('apagada');
    if (DUO_LANES[l].dev === 'tracks' && DUO_LANES[l].kind === 'hit') return st.perc ? LU[id][1] : t('apagada');
    const kit = S.pack && !isTracksPack(S.pack) ? packKit() : [], sl = kit[DUO_LANES[l].t], sid = sl != null ? S.pack.slots[sl] : null;
    return sid && S.byId[sid] ? esc(S.pack.names[sl] || S.byId[sid].name) : t('sin sample');
  };
  const laneRow = ({ ln, l }) => {
    const [nm, , cat] = LU[ln.id], locked = !!st.frozen[l], muted = DuoUI.mutes.has(l), off = (ln.id === 'ext' && !st.ext) || (ln.dev === 'tracks' && ln.kind === 'hit' && !st.perc);
    return `<div class="arrlane duo-l ${muted ? 'muted' : ''} ${off ? 'dim' : ''}"><span class="lanehd duo-hd"><button class="lock ${locked ? 'on' : ''}" data-act="duo-lock" data-i="${l}" title="${t('Conservar los patrones de este carril')}" aria-pressed="${locked}">${locked ? LOCK_ON : LOCK_OFF}</button><button class="duo-name" data-act="duo-mute" data-i="${l}" title="${t('Silenciar en la escucha')}" aria-pressed="${muted}" style="color:${catVar(cat)}">${esc(nm)}</button><button class="duo-dice" data-act="duo-reroll" data-i="${l}" title="${t('Otro patrón (solo este carril)')}" ${locked || off ? 'disabled' : ''}>↻</button><small>${sub(l)}</small></span><div class="arrsecs">${plan.sections.map((x) => { const k = x.lanes[l].key; return `<div class="acell r-${k}" style="width:${x.bars * W}%;--c:${catVar(cat)}">${DUO_RANGE_LABEL[k] || ''}</div>`; }).join('')}</div></div>`;
  };
  const grp = (dev, label, port) => `<div class="arrlane duo-grp"><span>${label}</span><span class="muted">${port ? '● ' + esc(port.name) : t('no conectada')}</span></div>`;
  const selO = (id, opts, val) => `<select id="${id}">${opts.map(([k, l]) => `<option value="${k}" ${String(val) === String(k) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const songsIn = S.pack?.songs ? Object.keys(S.pack.songs).map(Number) : [];
  const occupied = new Set([...(S.pack?.extra?.projects || []).map((p) => p.i), ...songsIn]);
  const rhythmPack = S.pack && !isTracksPack(S.pack);
  const playing = DuoUI.playing === 'notes', clocking = DuoUI.playing === 'clock';
  v.innerHTML = `${duoModeBar()}<div class="songw">
  <section class="panel"><h2>${t('Canción a dúo')}</h2>
    <p class="note" style="margin-top:0">${t('Una canción para las dos Circuits a la vez: la Rhythm toca la batería y la Tracks el bajo, el lead y percusión extra. Mismas escenas y compases en las dos. Si abres la herramienta de la Tracks en este navegador, verá esta misma canción.')}</p>
    <div class="strats" role="radiogroup" aria-label="${t('Estrategia')}">${DUO_STRATEGY_IDS.map((id, i) => { const secs = duoArrange(id, 1, 0), sh = shapePath(secs, 120, 22), on = st.strategy === id; return `<button class="strat ${on ? 'on' : ''}" role="radio" aria-checked="${on}" data-act="duo-strat" data-v="${id}"><span class="sn"><kbd>${i + 1}</kbd>${ST[id].name}</span><svg class="shape" viewBox="0 0 120 22" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="${sh.area}"/><path class="l" d="${sh.line}"/></svg><span class="sm mono">${secs.reduce((a, x) => a + x.bars, 0)} c · ${nf((secs.reduce((a, x) => a + x.bars, 0) * 4) / st.tempo, 1)} min</span></button>`; }).join('')}</div>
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
    <h3>${t('Qué toca la Tracks')}</h3>
    <div class="prep">
      <span class="lbl">Synth 1</span>${selO('duo-bass', [['auto', t('Según el estilo') + ' · ' + SL[duoBassStyle({ ...st, bass: 'auto' })]], ...DUO_BASS_STYLES.map((k) => [k, SL[k]])], st.bass)}
      <span class="lbl">Synth 2</span>${selO('duo-lead', [['auto', t('Según el estilo') + ' · ' + SL[duoLeadStyle({ ...st, lead: 'auto' })]], ...DUO_LEAD_STYLES.map((k) => [k, SL[k]])], st.lead)}
      <span class="lbl">MIDI 1</span>${selO('duo-ext', [['', t('Apagada')], ...DUO_EXT_STYLES.map((k) => [k, SL[k]])], st.ext)}
      <span class="lbl">Drum 1–4</span><label class="inl"><input type="checkbox" id="duo-perc" ${st.perc ? 'checked' : ''}> ${t('percusión extra en los huecos de la Rhythm')}</label>
      <span class="lbl">${t('Variación viva')}</span><label class="inl"><input type="checkbox" id="duo-prob" ${st.prob ? 'checked' : ''}> ${t('probabilidad en golpes suaves')}</label>
    </div>
    <p class="note">${t('MIDI 1 manda notas por el canal 3 de la Tracks: conéctale un sinte (p. ej. un Model D) por MIDI o USB host. La percusión extra entra cuando sube la energía: shaker, grave, rim y por último clave o cencerro.')}</p>
  </section>
  <section class="panel arr"><div class="sgbar">
      <button class="btn ${playing ? 'on' : ''}" data-act="duo-play" title="${t('Espacio')}" ${o.rhythm || o.tracks ? '' : 'disabled'}>${playing ? '■ ' + t('Parar') : '▶ ' + t('Escuchar en las dos')}</button>
      <button class="btn ${DuoUI.loop ? 'on' : ''}" data-act="duo-loop" aria-pressed="${DuoUI.loop}" title="L">⟳ ${t('En bucle')}</button>
      <span class="vsep"></span>
      <button class="btn primary" data-act="duo-new" title="N">${t('Otra canción')}</button><button class="btn" data-act="duo-pats" title="P">${t('Otros patrones')}</button><button class="btn" data-act="duo-struct" title="E">${t('Otra estructura')}</button>
      <span class="grow"></span><span class="mono muted">${t('semilla')} ${st.seed}</span></div>
    ${S.midiOn ? '' : `<p class="note duo-conn"><button class="btn small" data-act="midi-connect">${t('Conectar las Circuits')}</button> ${t('Conecta las dos por USB para escucharla en ellas.')}</p>`}
    <div class="row"><h2 class="grow" style="margin:0">${t('Arreglo')} · ${ST[st.strategy].name}</h2><span class="muted">${t('{b} compases · {m} min a {bpm} BPM', { b: plan.bars, m: nf(minutes, 1), bpm: st.tempo })} · ${t('{n} escenas', { n: plan.scenes.length })}</span></div>
    <div class="arrgrid duo-grid">
      <div class="arrhead"><span></span><div class="arrsecs">${plan.sections.map((x) => `<button class="arrsec ${DuoUI.loop && DuoUI.loopSec === x.index ? 'loopon' : ''}" style="width:${x.bars * W}%" data-act="duo-sec" data-i="${x.index}" title="${DuoUI.loop ? t('Escuchar esta sección en bucle') : t('Escuchar desde aquí')}"><b>${esc(L[x.id] || x.id)}</b><span class="mono">${duoSceneRange(plan, x)} · ${x.bars}</span></button>`).join('')}</div></div>
      <div class="arrlane energy"><span class="muted">${t('Energía')}</span><svg class="curve" viewBox="0 0 1000 34" preserveAspectRatio="none" aria-hidden="true">${plan.sections.slice(1).map((x) => `<line x1="${(x.start * 1000) / plan.bars}" x2="${(x.start * 1000) / plan.bars}" y1="0" y2="34"/>`).join('')}<path class="a" d="${eshape.area}"/><path class="l" d="${eshape.line}"/></svg></div>
      ${grp('rhythm', 'Circuit Rhythm', o.rhythm)}
      ${lanes.filter(({ ln }) => ln.dev === 'rhythm').map(laneRow).join('')}
      ${grp('tracks', 'Circuit Tracks', o.tracks)}
      ${lanes.filter(({ ln }) => ln.dev === 'tracks').map(laneRow).join('')}
      <div class="playline" id="duo-line" ${DuoUI.playing ? '' : 'hidden'}></div>
    </div>
    <div class="row" style="margin-top:8px"><span class="muted" id="duo-pos"></span></div>
    ${duoPlanWarn(plan, L)}
    <p class="note sgkeys"><kbd>${t('Espacio')}</kbd> ${t('escuchar / parar')} · <kbd>L</kbd> ${t('en bucle')} · <kbd>N</kbd> ${t('otra canción')} · <kbd>P</kbd> ${t('otros patrones')} · <kbd>E</kbd> ${t('otra estructura')} · <kbd>1</kbd>–<kbd>5</kbd> ${t('estrategia')} · ${t('clic en el nombre de un carril: silenciarlo en la escucha; ↻ otro patrón solo para él')}</p>
    <p class="note">${t('La pista 6 de la Rhythm y MIDI 2 de la Tracks no suenan: encadenan patrones vacíos que marcan cuánto dura cada escena, para que los dos equipos cambien de escena a la vez.')}</p>
  </section>
  <aside class="panel"><h2>${t('Llevarla a los equipos')}</h2>
    <h3>1 · ${t('En la Rhythm')}</h3>
    ${rhythmPack ? `<p class="note" style="margin-top:0">${t('Proyecto con la batería de la canción, sus escenas y su cadena, dentro de «{p}». Viaja en el .circuitrhythmpack (04 Packs → Para Components).', { p: esc(S.pack.name) })}</p>
      <div class="row"><label class="inl">${t('Proyecto')} <select id="duo-slot">${[...Array(64).keys()].map((i) => `<option value="${i}" ${(S._duoSlot ?? 0) === i ? 'selected' : ''}>${i + 1}${occupied.has(i) ? ' ●' : ''}</option>`).join('')}</select></label><button class="btn" data-act="duo-topack">${t('Guardar en «{p}»', { p: esc(S.pack.name) })}</button></div>` : `<p class="muted">${t('Abre o crea un pack de la Rhythm en 04 Packs: el kit de la batería sale de sus slots.')}</p>`}
    <h3>2 · ${t('En la Tracks')}</h3>
    <p class="note" style="margin-top:0">${t('Abre la herramienta de la Tracks en este navegador y ve a Canciones → Tracks + Rhythm: tendrá esta misma canción y la guardará como proyecto en su pack para Components, con tus patches. Usa el mismo número de proyecto en las dos.')}</p>
    <div class="row"><button class="btn small" data-act="duo-copy">${t('Copiar código')}</button><button class="btn small" data-act="duo-paste">${t('Pegar código…')}</button><span class="muted small">${t('para llevarla a otro navegador u ordenador')}</span></div>
    <h3>3 · ${t('Que suenen juntas')}</h3>
    <ol class="note duo-steps"><li>${t('Carga el proyecto {n} en las dos Circuits.', { n: (S._duoSlot ?? 0) + 1 })}</li><li>${t('Comprueba que las dos tienen activado Clock Rx (Setup View; viene así de fábrica).')}</li><li>${t('Pulsa «Arrancar los dos proyectos»: la herramienta les manda Start y el reloj a la vez y cada una toca su parte, escena a escena.')}</li></ol>
    <button class="btn ${clocking ? 'on' : ''}" data-act="duo-clock" ${o.rhythm && o.tracks ? '' : 'disabled'}>${clocking ? '■ ' + t('Parar los dos') : '▶ ' + t('Arrancar los dos proyectos')}</button>
    <p class="note">${t('Desde Ableton también: activa Sync en las salidas MIDI de las dos Circuits y Ableton hace de reloj.')}</p>
    <div class="sep"></div>
    <h3>${t('Para Ableton u otro DAW')}</h3>
    <div class="row"><select id="duo-midmode"><option value="dev">${t('.mid: canales de cada Circuit')}</option><option value="drumrack">${t('.mid: golpes en Drum Rack (canal 10)')}</option></select><button class="btn" data-act="duo-mid">${t('Exportar .mid')}</button></div>
    <p class="note">${t('Una pista por carril (las dos Circuits), alineadas desde el compás 1, con las secciones marcadas.')}</p>
    <div class="sep"></div>
    <h3>${t('Hoja de ruta')}</h3>
    <table class="t rm"><tr class="muted"><td>${t('Esc.')}</td><td>${t('Sección')}</td><td>${t('Comp.')}</td><td>Rhythm</td><td>Tracks</td></tr>${plan.scenes.map((sc) => `<tr class="${sc.same ? 'dup' : ''}"><td class="mono">${sc.n}</td><td>${sc.same ? `<span class="muted">= ${sc.same}</span>` : esc(L[sc.id] || sc.id)}${sc.of > 1 && !sc.same ? ` <span class="muted mono">×${sc.of}</span>` : ''}${sc.end ? ` <span class="muted">· ${t('remate')}</span>` : ''}</td><td class="mono">${sc.bars}</td><td class="mono muted">${duoWho(sc, 'rhythm')}</td><td class="mono muted">${duoWho(sc, 'tracks')}</td></tr>`).join('')}</table>
    <button class="btn small" data-act="duo-sheet" style="margin-top:6px">${t('Descargar hoja de ruta')}</button>
  </aside></div>`;
  if (DuoUI.playing) duoTick();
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
  const head = [`${t('Canción a dúo')} · ${ST[st.strategy].name} · ${st.style} · ${duoNoteName(st.root)} ${DUO_SCALE_LABEL()[st.scale]} · ${st.tempo} BPM · ${t('semilla')} ${st.seed}`, '',
    t('Las dos Circuits tienen las mismas escenas, con la misma duración: cada una toca su parte. Rhythm: K C H O P F. Tracks: 1 2 (Synth 1 y 2), M (MIDI 1), a b c d (Drum 1–4).'), ''];
  const rows = plan.scenes.map((sc) => `${String(sc.n).padStart(2)} · ${(sc.same ? '= ' + sc.same : L[sc.id] || sc.id).padEnd(20)} · ${String(sc.bars).padStart(2)} ${t('comp.')} · Rhythm ${duoWho(sc, 'rhythm')} · Tracks ${duoWho(sc, 'tracks')}`);
  const how = ['', t('Para que suenen juntas'), '- ' + t('Carga el proyecto en las dos Circuits.'), '- ' + t('Clock Rx activado en las dos (Setup View).'), '- ' + t('Arranca las dos con el mismo reloj: la herramienta («Arrancar los dos proyectos») o Ableton (Sync en las dos salidas MIDI).')];
  return [...head, ...rows, ...how].join('\n');
}

// ---------- acciones ----------
function duoChange(f, { stop = false } = {}) { if (stop) duoStop(); duoSet(f(duoS())); renderView(); }
Object.assign(ACT, {
  'song-mode': (el) => { const m = el.dataset.v === 'duo' ? 'duo' : 'solo'; if (m === S.songMode) return; if (S.songPlaying) stopSong(); duoStop(); S.songMode = m; S.lib.kvSet('songMode', m); renderView(); },
  'duo-strat': (el) => duoChange((s) => ({ ...s, strategy: el.dataset.v, reshuffle: 0 }), { stop: true }),
  'duo-new': () => duoChange((s) => duoNext(s), { stop: !DuoUI.loop }),
  'duo-pats': () => duoChange((s) => duoNext(s, { keepStructure: true })),
  'duo-struct': () => duoChange((s) => ({ ...s, reshuffle: s.reshuffle + 1 }), { stop: true }),
  'duo-steps': (el) => duoChange((s) => ({ ...s, steps: +el.dataset.v, frozen: {} }), { stop: true }),
  'duo-lock': (el) => { const l = +el.dataset.i; duoSet(duoLock(duoS(), duoCur().fam, l)); renderView(); },
  'duo-reroll': (el) => { duoSet(duoReroll(duoS(), +el.dataset.i)); renderView(); },
  'duo-mute': (el) => { const l = +el.dataset.i; if (DuoUI.mutes.has(l)) DuoUI.mutes.delete(l); else DuoUI.mutes.add(l); renderView(); },
  'duo-loop': () => { DuoUI.loop = !DuoUI.loop; if (DuoUI.playing === 'notes') { const p = DuoUI.player.pos(), sec = duoCur().plan.sections.find((x) => p >= x.start * 16 && p < (x.start + x.bars) * 16); duoPlay({ fromSection: sec ? sec.index : null }); } else renderView(); },
  'duo-play': () => { if (DuoUI.playing === 'notes') { duoStop(); renderView(); } else duoPlay({ fromSection: DuoUI.loop ? DuoUI.loopSec : null }); },
  'duo-sec': (el) => duoPlay({ fromSection: +el.dataset.i }),
  'duo-clock': () => { if (DuoUI.playing === 'clock') { duoStop(); renderView(); } else duoPlay({ clock: true }); },
  'duo-mid': () => {
    const st = duoS(), { fam, plan } = duoCur(), LU = DUO_LANE_UI(), L = SEC_LABEL(), drumRack = document.getElementById('duo-midmode').value === 'drumrack';
    const names = DUO_LANES.map((ln) => `${ln.dev === 'rhythm' ? 'Rhythm' : 'Tracks'} · ${LU[ln.id][0]}${LU[ln.id][1] ? ' (' + LU[ln.id][1] + ')' : ''}`);
    download(duoToMidi(fam, plan, { ...st, rch: S.set.channels }, { names, sectionNames: L, title: `Duo ${st.strategy} ${st.seed}`, drumRack }), `${safeName(t('Dúo') + ' ' + STRAT()[st.strategy].name + ' ' + st.style + ' ' + st.seed)}.mid`, 'audio/midi');
  },
  'duo-sheet': () => { const st = duoS(); download(duoSheet(), `${safeName(t('hoja de ruta') + ' ' + t('Dúo') + ' ' + st.style + ' ' + st.seed)}.txt`, 'text/plain'); },
  'duo-copy': async () => { const code = duoEncode(duoS()); try { await navigator.clipboard.writeText(code); toast(t('Código copiado: pégalo en «Pegar código…» de la otra herramienta.')); } catch { modal(`<h2>${t('Código de la canción')}</h2><textarea class="duo-code" readonly>${esc(code)}</textarea><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-act="modal-close">${t('Cerrar')}</button></div>`); } },
  'duo-paste': () => modal(`<h2>${t('Pegar el código de una canción a dúo')}</h2><textarea class="duo-code" id="duo-code" placeholder="DUO1.…"></textarea><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-act="modal-close">${t('Cancelar')}</button><button class="btn primary" data-act="duo-paste-ok">${t('Usar esta canción')}</button></div>`),
  'duo-paste-ok': () => {
    try { const s = duoDecode(document.getElementById('duo-code').value); duoStop(); duoSet(s); closeModal(); renderView(); toast(t('Canción a dúo cargada.')); }
    catch (e) { toast(esc(errT(e.message)), 'bad'); }
  },
  'duo-topack': async () => {
    if (!S.pack || isTracksPack(S.pack)) return;
    const st = duoS(), { fam, plan } = duoCur(), slot = S._duoSlot ?? +document.getElementById('duo-slot').value;
    try {
      const tpl = await songTemplate(), name = `Duo ${st.strategy} ${st.seed}`.slice(0, 32);
      const rf = { steps: fam.steps, root: 33, scale: 'minor', tracks: fam.lanes.slice(0, 8).map((slots, tr) => slots.map((ev) => { const a = Array(tr === 5 ? 16 : fam.steps).fill(null); for (const e of ev) if (e.t < a.length) a[e.t] = { v: e.v, ...(e.p != null ? { p: e.p } : {}) }; return a; })) };
      const kit = packKit().map((x, i) => (i === 5 || i === 6 ? null : x));
      const data = writeProject(tpl, rf, { scenes: duoDeviceScenes(plan, 'rhythm'), timers: null }, { name, tempo: st.tempo, swing: st.swing, kit, lengths: (tr) => (tr === 5 ? 16 : null) });
      S.pack.songs = { ...(S.pack.songs || {}), [slot]: { name, data, duo: true } };
      await savePack(S.pack);
      const over = (S.pack.extra?.projects || []).some((p) => p.i === slot);
      toast(t('Parte de la Rhythm guardada como proyecto {n} de «{p}». Exporta el pack para Components (04 Packs) y envíalo a la Rhythm.', { n: slot + 1, p: esc(S.pack.name) }) + (over ? `<br><span class="warn">${t('Sustituye al proyecto {n} que traía el pack importado.', { n: slot + 1 })}</span>` : ''), over ? 'warn' : 'ok', 9000);
      renderView();
    } catch (e) { toast(esc(errT(e.message)), 'bad'); }
  },
});
document.addEventListener('change', (ev) => {
  const el = ev.target; if (!(el.id || '').startsWith('duo-')) return;
  const s = duoS(), v = el.value;
  if (el.id === 'duo-slot') { S._duoSlot = +v; renderView(); return; }
  if (el.id === 'duo-midmode') return;
  const next = { ...s };
  if (el.id === 'duo-style') { next.style = v; if (!S._duoTempoTouched) next.tempo = DUO_STYLES[v] || s.tempo; }
  else if (el.id === 'duo-tempo') { next.tempo = Math.max(40, Math.min(240, +v || 130)); S._duoTempoTouched = true; }
  else if (el.id === 'duo-root') next.root = +v;
  else if (el.id === 'duo-scale') next.scale = v;
  else if (el.id === 'duo-density') next.density = +v;
  else if (el.id === 'duo-swing') next.swing = +v;
  else if (el.id === 'duo-bass') { next.bass = v; delete (next.frozen = { ...s.frozen })[DUO_L.bass]; }
  else if (el.id === 'duo-lead') { next.lead = v; delete (next.frozen = { ...s.frozen })[DUO_L.lead]; }
  else if (el.id === 'duo-ext') { next.ext = v; delete (next.frozen = { ...s.frozen })[DUO_L.ext]; }
  else if (el.id === 'duo-perc') next.perc = el.checked;
  else if (el.id === 'duo-prob') next.prob = el.checked;
  else return;
  const restart = el.id === 'duo-tempo' || el.id === 'duo-style';
  const wasPlaying = DuoUI.playing === 'notes';
  duoSet(next);
  if (restart && wasPlaying) duoPlay({ fromSection: DuoUI.loop ? DuoUI.loopSec : null }); else renderView();
});
// Teclado en 06 Canciones con el dúo
document.addEventListener('keydown', (e) => {
  if (S.view !== 'songs' || S.songMode !== 'duo' || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input,textarea,select') || document.querySelector('#modal.on,.busy')) return;
  const k = e.key.toLowerCase(), go = (f) => { e.preventDefault(); e.stopImmediatePropagation(); f(); };
  if (e.code === 'Space') go(ACT['duo-play']);
  else if (k === 'l') go(ACT['duo-loop']);
  else if (k === 'n') go(ACT['duo-new']); else if (k === 'p') go(ACT['duo-pats']); else if (k === 'e') go(ACT['duo-struct']);
  else if (/^[1-5]$/.test(k) && DUO_STRATEGY_IDS[+k - 1]) go(() => ACT['duo-strat']({ dataset: { v: DUO_STRATEGY_IDS[+k - 1] } }));
}, true);
