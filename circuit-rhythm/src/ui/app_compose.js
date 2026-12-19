// ui/app_compose.js — v3.0 · componer: lo común a la canción de Circuit Rhythm y a la de las dos Circuits. Las dos guardan el
// mismo tipo de estado (core/duo.js), así que el tipo de canción, la armonía, las figuras, la estructura, las ideas, deshacer y
// «Mis canciones» son el mismo código. Un compositor (makeComposer) dice de dónde sale su estado y qué pistas tiene.
import { KINDS, KIND_IDS, DRUMS, DRUM_IDS, FIGS, FIG_GROUPS, muProgList, muProgText, muChordNames } from '../core/compose.js';
import { MU_STRUCT_IDS, MU_SEC_IDS, muArrange, muMixEnergy, muSweep } from '../core/struct.js';
import { duoSetting, duoIdeas, duoNext, duoLock, duoReroll, duoSections, duoSegAt, duoClipLen, DUO_BASE, DUO_L, DUO_SCALE_IDS } from '../core/duo.js';

// ---------- textos ----------
const SEC_LABEL = () => ({ intro: 'Intro', intro2: t('Intro 2'), bassin: t('Entra el bajo'), tension: t('Tensión'), build: 'Build', drop: 'Drop', break: 'Break', break2: 'Break 2', drop2: t('Drop 2 (groove B)'),
  outro: 'Outro', outro2: t('Outro 2'), add: t('Suma'), peak: t('Cumbre'), sub: t('Resta'), groove: 'Groove', base: t('Base'), full: t('Completo'), fullb: t('Completo B'), up: t('Subida'), top: t('Cresta'), down: t('Bajada'),
  verse: t('Estrofa'), pre: t('Antesala'), chorus: t('Estribillo'), bridge: t('Puente'), calm: t('Calma'), breath: t('Respiro'), end: t('Final') });
const STRAT = () => ({
  dj: { name: t('De pista (DJ)'), desc: t('Intro y outro solo con ritmo para mezclar, build, drop, break y un segundo drop con el groove B.'),
    tips: [t('Las intros y outros llevan solo bombo y hats: así se mezcla con otro tema sin choques de bajo.'), t('El bajo entra en la tercera sección: el oído ya está asentado y se nota más.'), t('El segundo drop usa el groove B: misma energía, otra figura, el oyente no se cansa.')] },
  hypnotic: { name: t('Hipnótico'), desc: t('Suma un elemento cada 8 compases y luego los va quitando. Sin grandes cortes: la tensión sale de la repetición.'),
    tips: [t('Deja que la probabilidad de los hats y la percusión cambie cada vuelta: repetición sin monotonía.'), t('Mueve despacio el macro de filtro de una pista durante toda una sección.'), t('El único break es corto: en este estilo un corte largo rompe el trance.')] },
  peak: { name: 'Peak time', desc: t('Intro corta, drop pronto, break con build y dos drops seguidos. Para el momento álgido de una sesión.'),
    tips: [t('El build de 4 compases antes del último drop es un golpe de efecto: no lo alargues.'), t('Usa Beat Repeat (Grid FX) en el último compás de cada build.')] },
  melodic: { name: t('Techno melódico'), desc: t('Groove largo, break con la melodía sola, tensión, build y un drop largo que acaba en el groove B.'),
    tips: [t('En el break la melodía se queda sola: elige para Synth un sample con cola larga.'), t('Pon en la pista 8 una atmósfera o un pad largo: es el que sostiene el break.'), t('Un drop pega más cuanto más vacío y largo es el break que lo precede.')] },
  waves: { name: t('Oleadas'), desc: t('Tres subidas, cada una más alta que la anterior, con bajadas cortas entre ellas.'), tips: [t('En cada bajada deja una sola cosa sonando: la ola siguiente se nota más.'), t('Guarda el groove B para la última ola.')] },
  journey: { name: t('Viaje'), desc: t('Crece sin parar durante casi todo el tema y llega a lo más alto al final.'), tips: [t('Todo entra despacio: no tengas prisa por abrir los filtros.'), t('La cumbre llega tarde a propósito. Es el único momento con todo sonando.')] },
  double: { name: t('Dos breaks'), desc: t('Un primer break corto con su drop y, más tarde, otro largo que prepara el drop final.'), tips: [t('El primer drop suena sin el groove B: así el segundo sorprende.')] },
  verse: { name: t('Estrofa y estribillo'), desc: t('Como una canción: la estrofa lleva el groove A, el estribillo el B, y hay un puente antes del último.'), tips: [t('El puente baja del todo: es lo que da sentido al último estribillo.')] },
  calm: { name: t('Empieza en calma'), desc: t('La melodía sola al principio, sin bombo; el ritmo llega después y al final vuelve la calma.'), tips: [t('El final repite el principio: cierra el círculo.')] },
  tool: { name: t('Para mezclar (sin break)'), desc: t('Groove continuo que alterna A y B sin cortes: para mezclar encima o improvisar.'), tips: [t('Aquí no hay drop: la diferencia la haces tú con silencios y filtros.'), t('Alterna A y B a tu ritmo lanzando las escenas a mano.')] },
  short: { name: t('Tema corto'), desc: t('La forma completa en poco más de dos minutos: para bocetos rápidos y redes.'), tips: [t('Sirve para comprobar si una idea aguanta antes de alargarla.')] },
  live: { name: t('Directo (escenas)'), desc: t('Ocho escenas de 8 compases para lanzarlas a mano: base, groove, bajo, completo, B, break, build y drop.'),
    tips: [t('Lanza las escenas con Shift + pads de escena en Circuit Rhythm: el orden lo decides tú en directo.'), t('Silencia y vuelve a activar pistas en Mixer View para alargar cualquier escena.'), t('La escena Build es corta a propósito: úsala solo antes de un Drop.')] },
});
const STRAT_OWN = () => ({ name: t('Tu estructura'), desc: t('Hecha por ti en «Editar estructura». Elige otra de la lista para volver a empezar.'), tips: [t('Si una sección no funciona, prueba a quitar una pista antes que a añadir otra.')] });
const GENERAL_TIPS = () => [
  t('Empieza por un trozo: pon en bucle el drop, elige en «Ideas» el bajo, luego el synth y deja la batería para el final.'),
  t('Repetición antes que variedad: cada pista repite su groove A y solo remata al final de la sección (A’ y fill). El cambio fuerte llega con la sección siguiente.'),
  t('Contraste antes que volumen: un break sin bombo hace que el drop pegue más que subir el nivel.'),
  t('Cuando algo te guste, ciérralo con el candado y sigue buscando lo demás.'),
];
const CHORD_EN = { Do: 'C', Re: 'D', Mi: 'E', Fa: 'F', Sol: 'G', La: 'A', Si: 'B' };
const chordT = (x) => (LANG === 'es' ? x : x.replace(/\b(Do|Re|Mi|Fa|Sol|La|Si)(?=[#m]|\b)/g, (m) => CHORD_EN[m]));
const chords = (s, p) => chordT(muChordNames(s.scale, s.root, p));
const figL = (f) => t(FIGS[f]?.label || DRUMS[f]?.label || '');
const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(l)}</option>`;
const figOpts = (cur) => Object.entries(FIG_GROUPS).map(([g, l]) => `<optgroup label="${t(l)}">${Object.keys(FIGS).filter((k) => FIGS[k].group === g).map((k) => opt(k, t(FIGS[k].label), cur)).join('')}</optgroup>`).join('');

// ---------- compositor ----------
// cfg: { id, st() (estado), put(estado) (guarda), snap() / restore(x) (para deshacer), fam() (familia del dúo), plan() ({ sections,
// scenes, bars }), total(), deck(), rows() (pistas del editor), tabs() (pestañas de Ideas), own(k, v) (ajustes propios), old() }
function makeComposer(cfg) {
  const C = { cfg, undo: [], redo: [], t: 'song', fig: '', page: 0, cache: null };
  C.push = () => { C.undo.push(cfg.snap()); if (C.undo.length > 60) C.undo.shift(); C.redo = []; };
  // después de un cambio: si el trozo elegido ya no cabe en la canción, se quita (y se para)
  C.fix = () => { const dk = cfg.deck(), T = dk.T; if (T.sel && T.sel.to > cfg.total()) { dk.stop(); T.sel = null; } renderView(); };
  C.change = (f, { stop = false } = {}) => { const dk = cfg.deck(); if (stop) { dk.stop(); dk.T.sel = null; } C.push(); cfg.put(f(cfg.st())); C.fix(); };
  C.travel = (from, to) => { const x = from.pop(); if (!x) return; to.push(cfg.snap()); cfg.restore(x); C.cache = null; C.fix(); };
  C.setting = (k, v) => {
    const s = cfg.st(), T = cfg.deck().T, own = cfg.own?.(k, v, s); if (own === false) return;
    if (v === 'ideas') return; // «De Ideas»: ya está puesta
    const stop = k === 'steps' || k === 'strategy'; if (stop) { cfg.deck().stop(); T.sel = null; }
    C.push(); const was = cfg.deck().cfg.neutral?.() || [], next = own || duoSetting(s, k, ['root', 'steps', 'tempo', 'swing', 'density', 'move', 'proj'].includes(k) ? +v : k === 'prob' || k === 'perc' ? !!+v || v === true : v);
    cfg.put(k === 'steps' ? { ...next, frozen: {} } : next);
    if (k === 'harm' && v !== 'auto' && s.phrase !== 'auto' && cfg.st().phrase === 'auto') toast(t('Esa armonía necesita una frase más larga: la frase pasa a «Según el tipo».'));
    if (k === 'phrase' && s.harm !== 'auto' && cfg.st().harm === 'auto') toast(t('La armonía que tenías no cabe en esa frase: pasa a «Según el tipo».'));
    if (/^mv|^move$/.test(k) && T.playing === 'notes') for (const e of was) try { T.player.o.outs[e.dev]?.send(e.msg, performance.now() + 5); } catch { /* sin puerto */ }
    if ((k === 'tempo' || k === 'swing') && T.playing === 'notes') { const cur = T.segs[duoSegAt(T.segs, T.player.cursor)?.i ?? 0]; if (cur) { cfg.deck().start([{ ...cur, at: 0 }], { to: cur.once ? duoClipLen(cur.clip) : Infinity }); return; } }
    C.fix();
  };
  // Cambia las secciones. El trozo en bucle se queda en su sección, aunque se mueva.
  C.sections = (f) => {
    const s = cfg.st(), T = cfg.deck().T, secs0 = cfg.plan().sections, old = T.sel, was = old && secs0.find((x) => old.from >= x.start * 16 && old.from < (x.start + x.bars) * 16);
    const secs = f(duoSections(s).map((x, i) => ({ ...x, at: i }))); if (!secs) return;
    const ix = was ? secs.findIndex((x) => x.at === was.index) : -1; C.push();
    cfg.put({ ...s, sections: secs.map(({ id, bars, mix }) => ({ id, bars, mix, energy: muMixEnergy(mix) })) });
    const plan = cfg.plan(), now = ix >= 0 ? plan.sections.find((x) => x.index === ix) : null;
    if (now) { const d = now.start * 16 - was.start * 16, len = Math.min(old.to - old.from, (plan.bars - now.start) * 16), from = Math.min(old.from + d, plan.bars * 16 - len); T.sel = { from, to: from + len }; T.segs = T.segs.map((g) => (g.clip.kind === 'song' && g.clip.from === old.from && g.clip.to === old.to ? { ...g, clip: { ...g.clip, from, to: from + len } } : g)); }
    C.fix();
  };
  // ---- ideas ----
  const tabs = () => (C.t === 'drums' ? [4, 5, 6, 7] : C.t === 'song' ? [] : [DUO_BASE[C.t]]);
  const key = () => { const s = cfg.st(); return JSON.stringify([C.t, C.fig, C.page, s.kind, s.harm, s.phrase, s.density, s.root, s.steps, C.t === 'song' ? [s.figs, s.drums, s.fix.scale ? s.scale : ''] : [s.seed, s.pseed, s.scale]]); };
  C.ideas = () => {
    const s = cfg.st(), k = key(); if (C.cache?.key === k) return C.cache;
    const fam = cfg.fam(), b = fam.base, ts = tabs(), orig = { orig: true, set: { seed: s.seed, pseed: s.pseed, scale: s.scale, lanes: s.lanes, laneSeeds: s.laneSeeds, frozen: s.frozen }, fig: b.figs[ts[0]], pats: ts.flatMap((x) => b.tracks[x].slice(1, 3)), fam };
    return (C.cache = { key: k, cur: 0, cards: [orig, ...duoIdeas(s, C.t, { n: 7, page: C.page, fig: C.fig || null })] });
  };
  C.use = (i) => {
    const c = C.ideas(), x = c.cards[i]; if (!x) return; C.push(); const s = cfg.st(), ts = tabs(), ls = ts.length ? Object.keys(DUO_BASE).filter((id) => ts.includes(DUO_BASE[id])).map((id) => DUO_L[id]) : null;
    if (C.t === 'song') cfg.from(null);
    cfg.put({ ...s, ...x.set, ...(ls && !x.orig ? { frozen: Object.fromEntries(Object.entries(s.frozen).filter(([l]) => !ls.includes(+l))) } : {}) });
    c.key = key(); c.cur = i; C.cache = c; C.fix(); C.audition();
  };
  // Que se oiga lo elegido: si no suena nada, los primeros compases de la sección con más energía
  C.audition = () => {
    if (cfg.audition) { cfg.audition(); return; }
    const dk = cfg.deck(), T = dk.T; if (dk.cfg.outs().blocked || (T.playing === 'notes' && T.sel)) return; if (T.sel) { dk.select(T.sel.from, T.sel.to); return; }
    const p = cfg.plan(), x = p.sections.reduce((a, b) => (b.energy > a.energy ? b : a)); dk.select(x.start * 16, (x.start + Math.min(x.bars, (4 * cfg.st().steps) / 16)) * 16);
  };
  // ---- vista ----
  C.kinds = () => {
    const s = cfg.st(), on = !cfg.old();
    return `<section class="panel sg-kindbox"><div class="sg-kinds" role="radiogroup" aria-label="${t('Tipo de canción')}">${KIND_IDS.map((k) => `<button class="sg-kind ${on && s.kind === k ? 'on' : ''}" role="radio" aria-checked="${on && s.kind === k}" data-act="mu-kind" data-v="${k}"><b>${t(KINDS[k].label)}</b><small>${KINDS[k].tempo}</small></button>`).join('')}</div><p class="note">${on ? t(KINDS[s.kind].desc) : t('Esta canción es de una versión anterior y suena igual que entonces. Elige un tipo de canción para componer con el motor nuevo; Ctrl Z vuelve a la de antes.')}</p></section>`;
  };
  const sel = (k, list, cur) => `<select data-mu="${k}">${list.map(([v, l]) => opt(v, l, cur)).join('')}</select>`;
  const figSel = (k, i, nm) => {
    const s = cfg.st(), b = cfg.fam().base, chosen = k === 'ext' ? s.ext : s.figs[i] || 'auto', now = figL(b.figs[i]), picked = s.lanes[i]?.fig && s.lanes[i].fig !== (chosen === 'auto' ? null : chosen), cur = picked ? 'ideas' : chosen;
    return `<label class="lab">${nm}<select data-mu="${k}">${k === 'ext' ? opt('', t('Apagada'), cur) : ''}${picked ? opt('ideas', t('De «Ideas» · {f}', { f: now }), cur) : ''}${opt('auto', cur === 'auto' ? t('Según el tipo · {f}', { f: now }) : t('Según el tipo'), cur)}${figOpts(cur)}</select></label>`;
  };
  C.material = ({ figs = [], more = '', pat = false } = {}) => { // pat: en 05 Patrones, donde el tempo y el swing van en su sitio y no hay golpes al azar
    const s = cfg.st(), fam = cfg.fam(), idea = fam.idea, b = fam.base, dPicked = [4, 5, 6, 7].some((k) => s.lanes[k]?.fig && s.lanes[k].fig !== s.drums), SL = DUO_SCALE_LABEL();
    return `<h2>${t('Material')}</h2>${pat ? `<label class="lab">${t('Tipo')}${sel('kind', KIND_IDS.map((k) => [k, t(KINDS[k].label)]), s.kind)}</label>` : ''}<div class="sg-two">
      <label class="lab">${t('Tónica')}${sel('root', DUO_NOTE.map((_, k) => [k, duoNoteName(k)]), s.root)}</label>
      <label class="lab">${t('Escala')}${sel('scale', DUO_SCALE_IDS.map((k) => [k, SL[k]]), s.scale)}</label>
      ${pat ? '' : `<label class="lab">${t('Tempo')}<input type="number" data-mu="tempo" min="40" max="240" value="${s.tempo}"></label>
      <label class="lab">Swing <b class="mono">${s.swing}</b><input type="range" data-mu="swing" min="50" max="75" step="1" value="${s.swing}"></label>`}</div>
      <label class="lab">${t('Armonía')}${sel('harm', [['auto', s.harm === 'auto' ? t('Según el tipo · {f}', { f: chords(s, idea.prog) }) : t('Según el tipo')], ...muProgList(s.scale).map((p) => { const a = p.split('-').map(Number); return [p, `${chords(s, a)}  (${muProgText(s.scale, a)})`]; })], s.harm)}</label>
      <label class="lab">${t('Frase')}${sel('phrase', [['auto', s.phrase === 'auto' ? t('Según el tipo · {f}', { f: idea.M === 1 ? t('1 compás') : t('{n} compases', { n: idea.M }) }) : t('Según el tipo')], [1, t('1 compás: hipnótica')], [2, t('2 compases: pregunta y responde')], [4, t('4 compases: avanza')]], s.phrase)}</label>
      <label class="lab">${t('Batería')}${sel('drums', [...(dPicked ? [['ideas', t('De «Ideas» · {f}', { f: [...new Set([4, 5, 6, 7].map((k) => figL(b.figs[k])))].join(' + ') })]] : []), ['auto', s.drums === 'auto' && !dPicked ? t('Según el tipo · {f}', { f: figL(fam.style) }) : t('Según el tipo')], ...DRUM_IDS.map((k) => [k, t(DRUMS[k].label)])], dPicked ? 'ideas' : s.drums)}</label>
      ${figs.map((x) => figSel(...x)).join('')}
      <div class="sg-two">${more}
      ${pat ? '' : `<label class="lab">${t('Golpes suaves')}${sel('prob', [[1, t('3 de cada 4 vueltas')], [0, t('Suenan siempre')]], s.prob ? 1 : 0)}</label>`}
      <label class="lab">${t('Patrones de')}${sel('steps', [[16, t('1 compás')], [32, t('2 compases')]], s.steps)}</label>
      <label class="lab">${t('Densidad')} <b class="mono">${Math.round(s.density * 100)} %</b><input type="range" data-mu="density" min="0" max="1" step="0.05" value="${s.density}"></label></div>`;
  };
  C.structs = () => {
    const s = cfg.st(), ST = STRAT(), bpm = s.tempo, row = (on, act, v, name, secs) => { const sh = shapePath(secs, 120, 22), n = secs.reduce((a, x) => a + x.bars, 0); return `<button class="strat ${on ? 'on' : ''}" role="radio" aria-checked="${on}" data-act="${act}" data-v="${v}"><span class="sn">${name}</span><svg class="shape" viewBox="0 0 120 22" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="${sh.area}"/><path class="l" d="${sh.line}"/></svg><span class="sm mono">${t('{n} compases', { n })} · ${nf((n * 4) / bpm, 1)} min</span></button>`; };
    return `<div class="strats" role="radiogroup" aria-label="${t('Estructura')}">${s.sections ? row(true, 'mu-edit', '', t('Tu estructura'), s.sections) : ''}${MU_STRUCT_IDS.map((id) => row(!s.sections && s.strategy === id, 'mu-strat', id, ST[id].name, muArrange(id, 1))).join('')}</div><p class="note sdesc">${(s.sections ? STRAT_OWN() : ST[s.strategy]).desc}</p>`;
  };
  C.bar = (live) => `<div class="sgbar">${cfg.deck().playBtn(live)}<span class="vsep"></span><button class="btn primary" data-act="mu-new" title="N">${t('Otra canción')}</button><button class="btn" data-act="mu-pats" title="P">${t('Otros patrones')}</button><button class="btn" data-act="mu-struct" title="E">${t('Otra estructura')}</button><button class="btn sg-un" data-act="mu-undo" ${C.undo.length ? '' : 'disabled'} title="${t('Deshacer')} · Ctrl Z" aria-label="${t('Deshacer')}">↶</button><button class="btn sg-un" data-act="mu-redo" ${C.redo.length ? '' : 'disabled'} title="${t('Rehacer')} · Ctrl ${t('Mayús')} Z" aria-label="${t('Rehacer')}">↷</button><span class="grow"></span><button class="btn" data-act="mu-save">${t('Guardar canción')}</button></div>`;
  C.chordLine = () => { const s = cfg.st(), i = cfg.fam().idea; return `<p class="sg-idea"><b>${chords(s, i.H)}</b> <span class="mono">${muProgText(s.scale, i.H)}</span><span class="sg-dot">groove B</span><b>${chords(s, i.HB)}</b></p>`; };
  C.figBtn = (id, l) => (DUO_BASE[id] == null ? '' : `<button class="sg-fig" data-act="mu-tab" data-v="${id === 'ohat' ? 'hat' : id}" data-go="1" title="${t('Ver ideas para esta pista')}">${figL(cfg.fam().figs[l])}</button>`);
  C.editor = () => {
    const s = cfg.st(), open = !!S.sgEdit, L = SEC_LABEL(), secs = duoSections(s), plan = cfg.plan();
    const CELL = { '-': ['', t('silencio')], l: ['L', t('ligero')], g: ['A', 'groove A'], h: ['A', 'groove A'], a: ['B', 'groove B'], f: ['F', t('remate y fill')], b: ['↗', 'build'], k: ['▬', t('notas largas')] };
    return `<div class="sg-edbar"><button class="btn small ${open ? 'on' : ''}" data-act="mu-edit" aria-expanded="${open}">${t('Editar estructura')}</button>${open ? `<button class="btn small" data-act="mu-sec-add">+ ${t('Sección')}</button>` : ''}</div>${!open ? '' : `<div class="sg-ed"><p class="note">${t('Clic en una casilla: cambia lo que toca esa pista (Mayús+clic, al revés).')} <b>L</b> ${t('ligero')} · <b>A</b> · <b>B</b> · <b>▬</b> ${t('notas largas')} · <b>F</b> ${t('remate y fill')} · <b>↗</b> build. ${t('{n} de 16 escenas.', { n: plan.scenes.length })}</p>
      <div class="sg-edw"><table class="sg-edt"><tr><th></th>${secs.map((x, i) => `<th><select class="sg-edn" data-musec="${i}" aria-label="${t('Sección')}">${[...new Set([x.id, ...MU_SEC_IDS])].map((id) => opt(id, L[id] || id, x.id)).join('')}</select>
        <span class="sg-edb"><button data-act="mu-sec-bars" data-i="${i}" data-d="-1" ${x.bars <= 4 ? 'disabled' : ''} aria-label="${t('Menos compases')}">−</button><b>${x.bars}</b><button data-act="mu-sec-bars" data-i="${i}" data-d="1" ${x.bars >= 32 ? 'disabled' : ''} aria-label="${t('Más compases')}">+</button></span>
        <span class="sg-edb"><button data-act="mu-sec-move" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'} title="${t('Mover a la izquierda')}">‹</button><button data-act="mu-sec-move" data-i="${i}" data-d="1" ${i < secs.length - 1 ? '' : 'disabled'} title="${t('Mover a la derecha')}">›</button><button data-act="mu-sec-dup" data-i="${i}" title="${t('Duplicar la sección')}">⧉</button><button data-act="mu-sec-del" data-i="${i}" ${secs.length > 1 ? '' : 'disabled'} title="${t('Quitar la sección')}">✕</button></span></th>`).join('')}</tr>
      ${cfg.rows().map(([k, nm, role, cat]) => `<tr style="--c:${catVar(cat)}"><td>${nm}<small>${role}</small></td>${secs.map((x, i) => { const m = x.mix[k], [tag, txt] = CELL[m] || CELL['-']; return `<td><button class="sg-edc m${m === '-' ? '0' : m}${cat === 'bass' ? ' lt' : ''}" data-act="mu-cell" data-i="${i}" data-t="${k}" title="${nm} · ${L[x.id] || esc(x.id)}: ${txt}">${tag}</button></td>`; }).join('')}</tr>`).join('')}</table></div></div>`}`;
  };
  C.ideasBox = (extra = '') => {
    const s = cfg.st(), c = C.ideas(), k = C.t, tab = ([v, l]) => `<button class="${k === v ? 'on' : ''}" data-act="mu-tab" data-v="${v}" aria-pressed="${k === v}">${l}</button>`, note = ['bass', 'lead', 'ext'].includes(k), [syn, drm] = cfg.tabs();
    const card = (x, i) => `<button class="sg-card ${c.cur === i ? 'on' : ''}" data-act="mu-idea" data-i="${i}" aria-pressed="${c.cur === i}">${x.orig ? `<i>${t('la de antes')}</i>` : ''}${k === 'song' ? `<b>${chords({ ...s, scale: x.set.scale || s.scale }, x.fam.idea.H)}</b>${muMiniSong(x.fam.base)}<small>${[0, 1, 4].map((j) => figL(x.fam.base.figs[j])).filter(Boolean).join(' · ')}</small>` : `<b>${figL(x.fig) || t('La de ahora')}</b>${muMini(x.pats, k === 'drums' ? 4 : 0)}`}</button>`;
    return `<section class="panel sg-ideas"><h2>${t('Ideas')} <span class="muted small">${cfg.id === 'pat' ? t('clic: entra en el patrón y suena') : t('clic: entra en la canción y suena')}</span></h2>
      <div class="sg-itabs"><span class="seg">${[['song', cfg.id === 'pat' ? t('Todo') : t('Toda la canción')], ...syn].map(tab).join('')}</span><span class="seg">${drm.map(tab).join('')}</span>${k === 'song' ? '' : `<select data-mufig aria-label="${t('Figura')}">${opt('', note ? t('Todas las figuras') : t('Todos los estilos'), C.fig)}${note ? figOpts(C.fig) : DRUM_IDS.map((x) => opt(x, t(DRUMS[x].label), C.fig)).join('')}</select>`}${extra}<span class="grow"></span><button class="btn" data-act="mu-more" title="I">${t('Más ideas')}</button></div>
      <p class="note">${k === 'song' ? (cfg.id === 'pat' ? t('Cada tarjeta es un patrón entero de este tipo: otra armonía, otras figuras y otra batería.') : t('Cada tarjeta es una canción de este tipo: otra armonía, otras figuras y otra batería.')) : k === 'drums' ? t('La batería entera. Si cambia el bombo, el bajo se ajusta a él.') : t('Escritas sobre la armonía y lo que ya suena en las demás pistas, que no cambian.')}</p>
      <div class="sg-cards ${k === 'song' ? 'song' : ''}">${c.cards.map(card).join('')}</div></section>`;
  };
  return C;
}
const CP = () => (S.view === 'patterns' ? PAT_CP : S.songMode === 'duo' ? DUO_CP : SOLO_CP);

// ---------- dibujos ----------
function muMini(pats, rows = 0) {
  if (!pats?.length) return ''; const N = pats[0].steps, per = pats.length / (rows || 1), cols = per * N, W = cols * 2, out = [];
  for (let b = 16; b < cols; b += 16) out.push(`<line x1="${b * 2}" x2="${b * 2}" y1="0" y2="28"/>`);
  if (pats[0].kind === 'drum') pats.forEach((p, i) => { const row = Math.floor(i / per), x0 = (i % per) * N; for (const e of p.notes) out.push(`<rect class="d" x="${(x0 + e.t) * 2}" y="${rows ? row * 7 + 1 : 9}" width="1.5" height="${rows ? 5 : 10}" opacity="${(0.35 + (e.v / 127) * 0.65).toFixed(2)}"/>`); });
  else {
    const ns = pats.flatMap((p) => p.notes.map((e) => e.n)), lo = Math.min(...ns), span = Math.max(7, Math.max(...ns) - lo), h = Math.max(1.6, Math.min(3.4, 24 / (span + 1)));
    pats.forEach((p, i) => { for (const e of p.notes) out.push(`<rect class="s" x="${(i * N + e.t) * 2}" y="${(25 - h - ((e.n - lo) / span) * (24 - h)).toFixed(1)}" width="${Math.max(1.4, e.d * 2 - 0.4).toFixed(1)}" height="${h.toFixed(1)}" opacity="${(0.4 + (e.v / 127) * 0.6).toFixed(2)}"/>`); });
  }
  return `<svg class="sg-mini" viewBox="0 0 ${W} 28" preserveAspectRatio="none" aria-hidden="true">${out.join('')}</svg>`;
}
function muMiniSong(fam) {
  const N = fam.steps, out = [], rows = [[1, 0, 11, 's2'], [0, 12, 9, 's'], [6, 22, 2, 'd'], [5, 24.6, 2, 'd'], [7, 27.2, 2, 'd'], [4, 29.8, 2.2, 'd']];
  for (const [k, y, h, cls] of rows) { const ps = fam.tracks[k].slice(1, 3), ns = ps.flatMap((p) => p.notes.map((e) => e.n)), lo = Math.min(...ns), span = Math.max(7, Math.max(...ns) - lo); ps.forEach((p, i) => { for (const e of p.notes) { const hh = k < 4 ? 1.8 : h, yy = k < 4 ? y + (h - hh) * (1 - (e.n - lo) / span) : y; out.push(`<rect class="${cls}" x="${(i * N + e.t) * 2}" y="${yy.toFixed(1)}" width="${k < 4 ? Math.max(1.4, e.d * 2 - 0.4).toFixed(1) : 1.5}" height="${hh}"/>`); } }); }
  return `<svg class="sg-mini song" viewBox="0 0 ${N * 4} 32" preserveAspectRatio="none" aria-hidden="true">${out.join('')}</svg>`;
}
// El recorrido del filtro general, dibujado sobre la energía (en unidades de 1000 × 34)
function moveLine(secs, bars, amt) { if (!(amt > 0)) return ''; let d = ''; for (let k = 0; k <= bars * 4; k++) { const v = muSweep(secs, Math.min(bars * 16 - 1, k * 4), amt); d += `${k ? ' L' : 'M'}${((k * 1000) / (bars * 4)).toFixed(1)} ${(17 - (v - 64) * 0.3).toFixed(1)}`; } return `<path class="mv" d="${d}"/>`; }

// ---------- mis canciones ----------
// La lista se lee del navegador antes de cambiarla: si hay otra pestaña abierta, lo que se guardó allí no se pierde
async function songsEdit(f) { let list = S.songs || []; try { list = (await S.lib.kvGet('songs')) || list; } catch { /* la de aquí */ } S.songs = f(list); S.changes++; await S.lib.kvSet('songs', S.songs); }
const songsOf = (duo) => (S.songs || []).map((x, i) => ({ ...x, i })).filter((x) => !!x.duo === duo);
function songsBox() {
  const list = songsOf(S.songMode === 'duo');
  const sub = (y) => [KINDS[y.kind] && y.eng !== 1 ? t(KINDS[y.kind].label) : t('de antes'), y.root != null && y.eng === 2 ? `${duoNoteName(y.root)} ${DUO_SCALE_LABEL()[y.scale] || ''}` : '', y.tempo ? y.tempo + ' BPM' : ''].filter(Boolean).join(' · ');
  return `<section class="panel sg-songs"><h2>${t('Mis canciones')}${list.length ? ` <span class="muted small">${list.length}</span>` : ''}</h2>${list.length ? `<div class="sg-slist">${list.map((x) => `<div class="sg-srow"><button class="sg-sopen" data-act="mu-open" data-i="${x.i}" title="${t('Abrir')}"><b>${esc(x.name)}</b><small>${sub(x.duo || x.song)}</small></button><button class="btn small ghost" data-act="mu-ren" data-i="${x.i}" title="${t('Cambiar el nombre')}" aria-label="${t('Cambiar el nombre')}">✎</button><button class="btn small ghost" data-act="mu-del" data-i="${x.i}" title="${t('Quitar')}" aria-label="${t('Quitar')}">✕</button></div>`).join('')}</div>` : `<p class="note">${t('Guarda aquí las que quieras retomar: con sus patrones y su estructura.')}</p>`}</section>`;
}

// ---------- acciones ----------
const MU_BARS = [4, 8, 16, 24, 32], MU_CYCLE = (k) => (k < 4 ? ['-', 'l', 'g', 'a', 'k', 'b'] : ['-', 'l', 'g', 'a', 'f', 'b']);
Object.assign(ACT, {
  'mu-kind': (el) => { const C = CP(), old = C.cfg.old(); C.page = 0; C.cfg.from(null); C.change((s) => C.cfg.kind?.(s, el.dataset.v) || duoSetting(s, 'kind', el.dataset.v), { stop: !C.cfg.deck().T.sel || old }); },
  'mu-strat': (el) => CP().setting('strategy', el.dataset.v),
  'mu-new': () => { const C = CP(); C.cfg.from(null); C.change((s) => duoNext(s), { stop: !C.cfg.deck().T.sel || C.cfg.old() }); },
  'mu-pats': () => CP().change((s) => duoNext(s, { keepStructure: true }), { stop: CP().cfg.old() }),
  'mu-struct': () => CP().change((s) => ({ ...s, sections: null, reshuffle: s.reshuffle + 1 }), { stop: true }),
  'mu-undo': () => { const C = CP(); if (C.undo.length) C.travel(C.undo, C.redo); },
  'mu-redo': () => { const C = CP(); if (C.redo.length) C.travel(C.redo, C.undo); },
  'mu-lock': (el) => { const C = CP(); C.push(); C.cfg.put(duoLock(C.cfg.st(), C.cfg.fam(), +el.dataset.i)); renderView(); },
  'mu-dice': (el) => { const C = CP(); C.push(); C.cfg.put(duoReroll(C.cfg.st(), +el.dataset.i)); renderView(); },
  'mu-tab': (el) => { const C = CP(); C.t = el.dataset.v; C.fig = ''; C.page = 0; C.cache = null; renderView(); if (el.dataset.go) document.querySelector('.sg-ideas')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); },
  'mu-more': () => { const C = CP(); if (C.cfg.old()) return; C.page++; C.cache = null; renderView(); },
  'mu-idea': (el) => CP().use(+el.dataset.i),
  'mu-edit': () => { S.sgEdit = !S.sgEdit; renderView(); },
  'mu-cell': (el, e) => CP().sections((secs) => { const x = secs[+el.dataset.i], k = +el.dataset.t, Y = MU_CYCLE(k), m = x.mix[k] === 'h' ? 'g' : x.mix[k], i = Math.max(0, Y.indexOf(m)); x.mix = x.mix.slice(0, k) + Y[(i + (e?.shiftKey ? -1 : 1) + Y.length) % Y.length] + x.mix.slice(k + 1); return secs; }),
  'mu-sec-bars': (el) => CP().sections((secs) => { const x = secs[+el.dataset.i], n = +el.dataset.d > 0 ? MU_BARS.find((b) => b > x.bars) : [...MU_BARS].reverse().find((b) => b < x.bars); if (!n) return null; x.bars = n; return secs; }),
  'mu-sec-move': (el) => CP().sections((secs) => { const i = +el.dataset.i, j = i + +el.dataset.d; if (j < 0 || j >= secs.length) return null; [secs[i], secs[j]] = [secs[j], secs[i]]; return secs; }),
  'mu-sec-dup': (el) => CP().sections((secs) => { const i = +el.dataset.i; secs.splice(i + 1, 0, { ...secs[i] }); return secs; }),
  'mu-sec-del': (el) => CP().sections((secs) => { if (secs.length < 2) return null; secs.splice(+el.dataset.i, 1); return secs; }),
  'mu-sec-add': () => CP().sections((secs) => [...secs, { id: 'groove', bars: 8, mix: 'gg--gggg' }]),
  'mu-save': () => {
    const C = CP(), was = (S.songs || []).find((x) => x.id === C.cfg.from() && !!x.duo === (C.cfg.id === 'duo'));
    if ((S.songs || []).length >= 60 && !was) { toast(t('Ya hay 60 canciones: quita alguna para guardar más.'), 'warn'); return; }
    modal(`<h2>${t('Guardar canción')}</h2><label class="lab">${t('Nombre')}<input id="mu-name" maxlength="80" value="${esc(was ? was.name : C.cfg.name())}"></label>${was ? `<p class="note">${t('Esta canción ya está en «Mis canciones»: guarda los cambios en ella o guárdala como nueva.')}</p>` : ''}<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-act="modal-close">${t('Cancelar')}</button>${was ? `<button class="btn" data-act="mu-save-ok">${t('Guardar como nueva')}</button>` : ''}<button class="btn primary" data-act="mu-save-ok" ${was ? 'data-over="1"' : ''}>${was ? t('Guardar cambios') : t('Guardar')}</button></div>`);
  },
  'mu-save-ok': async (el) => {
    const C = CP(), name = (document.getElementById('mu-name')?.value || '').trim(), over = !!el.dataset.over; if (!name) return; closeModal();
    const id = over ? C.cfg.from() : 'C' + Date.now().toString(36), x = { id, name, at: Date.now(), [C.cfg.id === 'duo' ? 'duo' : 'song']: C.cfg.snap() }; C.cfg.from(id);
    await songsEdit((l) => (over && l.some((y) => y.id === id) ? l.map((y) => (y.id === id ? x : y)) : [x, ...l])); toast(over ? t('Cambios guardados en «{n}».', { n: esc(name) }) : t('Canción guardada: «{n}».', { n: esc(name) })); renderView();
  },
  'mu-open': (el) => { const x = (S.songs || [])[+el.dataset.i]; if (!x) return; const C = CP(), dk = C.cfg.deck(); C.push(); dk.stop(); dk.T.sel = null; C.cache = null; C.cfg.restore(x.duo || x.song); C.cfg.from(x.id); renderView(); toast(t('«{n}» abierta. Ctrl Z vuelve a la de antes.', { n: esc(x.name) })); },
  'mu-del': async (el) => { const i = +el.dataset.i, x = (S.songs || [])[i]; if (!x) return; await songsEdit((l) => l.filter((y) => y.id !== x.id)); renderView(); toastAct(t('Quitada «{n}».', { n: esc(x.name) }), t('Deshacer'), async () => { await songsEdit((l) => (l.some((y) => y.id === x.id) ? l : [...l.slice(0, i), x, ...l.slice(i)])); renderView(); }); },
  'mu-ren': (el) => { const x = (S.songs || [])[+el.dataset.i]; if (!x) return; modal(`<h2>${t('Nombre de la canción')}</h2><input id="mu-name" maxlength="80" value="${esc(x.name)}" style="width:100%"><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-act="modal-close">${t('Cancelar')}</button><button class="btn primary" data-act="mu-ren-ok" data-id="${esc(x.id)}">${t('Guardar')}</button></div>`); },
  'mu-ren-ok': async (el) => { const v = (document.getElementById('mu-name')?.value || '').trim(); closeModal(); if (!v) return; await songsEdit((l) => l.map((y) => (y.id === el.dataset.id ? { ...y, name: v } : y))); renderView(); },
});
document.addEventListener('change', (e) => {
  const el = e.target, d = el.dataset || {};
  if (d.mu) CP().setting(d.mu, el.type === 'checkbox' ? el.checked : el.value);
  else if (d.musec != null) CP().sections((secs) => { secs[+d.musec].id = el.value; return secs; });
  else if (d.mufig != null) { const C = CP(); C.fig = el.value; C.page = 0; C.cache = null; renderView(); }
});
