// Circuit Tracks · la octava de cada patrón (v4.3). Se empaqueta después de sections_ui.js, en el mismo ámbito.
// Cada patch suma lo suyo a la nota que recibe (osciladores afinados una o dos octavas abajo, por ejemplo), así que la misma
// línea de bajo suena bien en uno y muy grave o muy aguda en otro. La herramienta sabe cuánto suma cada patch (soundOffset) y
// lleva la figura a su registro por octavas enteras: los bajos, alrededor de la1–mi0; lo demás, donde está escrito. Encima
// queda lo que pongas con ▼ ▲, que se recuerda para ese patch. Un patrón tuyo suena como lo escribiste.
import { FIGS, muOctave, muTonic, muShift } from '../core/compose.js';
import { partsOf, partsShift } from '../core/parts.js';
import { noteName } from '../core/theory.js';
import { soundOffset } from '../core/organize.js';
import { readName } from '../core/sysex.js';

// ---------- cuánto suma cada patch ----------
const OCT_ENG = new WeakMap();
const octId = (p) => (p ? lib.rootOf(p).id : '');
// Semitonos que el sonido suma a la nota que le llega por MIDI; null si no se sabe qué sonido es
function octEngine(p) {
  const pl = p ? duoPayload(p) : null; if (!pl) return null;
  const k = kbdMode() + '|' + S.version; let c = OCT_ENG.get(pl);
  if (c?.k !== k) { c = { k, v: Math.round(soundOff(p, pl).engine) || 0 }; OCT_ENG.set(pl, c); }
  return c.v;
}
// Con «El que tenga Circuit Tracks», el patch que hay allí: lo último que mandó la herramienta o, si lo elegiste en el equipo, leído
// por USB (petición del patch activo: solo lee). Se pregunta una vez por cada cambio de patch.
const OCT_DEV = { ses: null, v: [null, null], busy: [false, false], wait: [0, 0], mute: 0 }, OCT_KNOWN = new WeakMap();
function octKnown(pl) {
  const k = kbdMode() + '|' + S.version; let c = OCT_KNOWN.get(pl); if (c?.k === k) return c;
  const p = lib.faces().find((f) => f.payload === pl || lib.sameSound(f.payload, pl) || lib.sameSound(lib.rootOf(f).payload, pl)) || null;
  c = { k, p, id: octId(p), name: (p ? p.name : readName(pl).name || '').trim(), eng: Math.round((p ? soundOff(p) : soundOffset({ payload: pl }, pl, { kbdMidi: kbdMode() })).engine) || 0 }; OCT_KNOWN.set(pl, c); return c;
}
function octDevice(t) {
  const s = S.dev.session; if (!s?.sent || t > 1) return null; if (OCT_DEV.ses !== s) Object.assign(OCT_DEV, { ses: s, v: [null, null], busy: [false, false], mute: 0 });
  const sent = s.sent[t], v = OCT_DEV.v[t], pl = (v?.payload && v.at === (sent?.at ?? 0) ? v.payload : null) || sent?.payload || null; return pl ? octKnown(pl) : null;
}
// again: preguntar aunque ya se sepa (al empezar a sonar, por si el equipo no avisó de que cambiaste de patch). Devuelve si ha cambiado.
async function octAsk(t, wait = 1200, again = false) {
  const s = S.dev.session; if (!s?.sent || t > 1 || S.recording || s.reading) return false; const was = octDevice(t), at = s.sent[t]?.at ?? 0;
  if (OCT_DEV.busy[t] || OCT_DEV.mute > 2 || (!again && (s.sent[t]?.payload || OCT_DEV.v[t]?.at === at))) return false;
  OCT_DEV.busy[t] = true; let payload = null; try { payload = await s.requestCurrent(t, wait); OCT_DEV.mute = 0; } catch { OCT_DEV.mute++; /* no contesta: se queda con lo que sabía */ }
  OCT_DEV.busy[t] = false; if (S.dev.session !== s) return false; if ((s.sent[t]?.at ?? 0) !== at) return octAsk(t, wait, again); // lo cambiaste mientras
  const v = OCT_DEV.v[t]; if (payload && v?.payload && payload.every((b, i) => b === v.payload[i])) payload = v.payload;
  OCT_DEV.v[t] = { at, payload: payload || (v?.at === at ? v.payload : null) }; const now = octDevice(t); return now !== was && (now?.id !== was?.id || now?.eng !== was?.eng || now?.name !== was?.name);
}
const octFresh = () => { if (S.view === 'songs' || S.view === 'patterns') { if (S.view === 'songs' && sgMode() !== 'duo' && S.song?.fam) S.song.recorded = {}; rerender(); } };
// Si acabas de cambiar de patch en el equipo, se espera a que pares de pasar presets
function octSoon(t, ms = 180) { clearTimeout(OCT_DEV.wait[t]); OCT_DEV.wait[t] = setTimeout(() => octAsk(t).then((x) => x && octFresh()), ms); }
// Lo que pusiste a mano con cada patch (o en una pista sin patch elegido)
const octMem = (id) => lib.settings.octFit?.[id] || 0;
function octRemember(id, v) { if (octMem(id) === v) return; const m = { ...(lib.settings.octFit || {}) }; if (v) m[id] = v; else delete m[id]; lib.saveOwn('octFit', m); }
// Octavas que se puede mover algo que va de lo a hi sin salirse de las notas MIDI
const octFitIn = ([lo, hi], k) => { let q = k; while (q > 0 && hi + 12 * q > 127) q--; while (q < 0 && lo + 12 * q < 0) q++; return q; };
const octHz = (n) => { const f = 440 * 2 ** ((n - 69) / 12); return nfx(f < 100 ? Math.round(f * 10) / 10 : Math.round(f)); };
const octTxt = (v) => `${v > 0 ? '+' : '−'}${Math.abs(v)} ${Math.abs(v) === 1 ? 'octava' : 'octavas'}`;
// ▼ nota ▲. hand: octavas puestas a mano (la nota, resaltada; clic en ella: vuelve a la automática)
function octCtl({ act, data = '', name, tone, hand, known, midi = false, can, word = 'La tónica suena en', home = 'la de su registro' }) {
  const b = (d, s, l) => html`<button class="oct-b" data-act="${act}" ${raw(data)} data-d="${d}" ${can(d) ? '' : 'disabled'} title="${l}" aria-label="${name}: ${l}">${s}</button>`;
  return html`<span class="oct" role="group" aria-label="${name}: octava">${b(-1, '▼', 'una octava más abajo')}<button class="oct-n ${hand ? 'on' : ''}" data-act="${act}" ${raw(data)} data-d="0" title="${known ? `${word} ${noteName(tone)} (${octHz(tone)} Hz).` : `Nota que se manda: ${noteName(tone)}.${midi ? '' : ' Sin saber qué patch hay, no se sabe en qué octava suena.'}`} ${hand ? `${octTxt(hand)} a mano: clic, vuelve a ${home}.` : known ? 'Con ▼ ▲ cambias la octava; se recuerda para este patch.' : 'Con ▼ ▲ cambias la octava.'}">${noteName(tone)}</button>${b(1, '▲', 'una octava más arriba')}</span>`;
}

// ---------- Canciones ----------
// s.octAuto: cada figura, en el registro de su patch (canciones nuevas). Las de antes suenan como sonaban.
// s.oct[t]: { k: de quién es ('own', un patrón tuyo; el patch; '' sin patch), v: octavas a mano, eng: lo que sumaba el patch
// con el que se escribió el patrón }. Si k ya no es lo que hay en la pista, vale lo recordado.
const sgPatchOf = (t, s = sgState()) => (t < 2 && s.patches[t] ? lib.byId(s.patches[t]) : null);
// El sonido de un synth: el del carril o el que tenga el equipo. { id, eng } (eng null: no se sabe)
const sgSound = (t, s = sgState()) => { const p = sgPatchOf(t, s); if (p) return { id: octId(p), eng: octEngine(p) }; const d = t < 2 ? octDevice(t) : null; return d ? { id: d.id, eng: d.eng, dev: true, name: d.name } : { id: '', eng: null }; };
const sgOctMem = (t, s = sgState()) => (t > 1 ? 'midi' + (t - 1) : sgSound(t, s).id || 'synth' + (t + 1)), sgOctKey = (t, s = sgState()) => (s.fam?.names?.[t] ? 'own' : sgOctMem(t, s));
function sgOct(t, s = sgState()) { const k = sgOctKey(t, s), o = s.oct?.[t]; return o && o.k === k ? o : { k, v: k !== 'own' && s.octAuto ? octMem(k) : 0 }; }
const OCT_SPAN = new WeakMap();
function sgSpan(ps) { const was = OCT_SPAN.get(ps); if (was) return was; let lo = 127, hi = 0; for (const p of ps) for (const e of p.notes) { if (e.n < lo) lo = e.n; if (e.n > hi) hi = e.n; } const r = lo > hi ? [60, 60] : [lo, hi]; OCT_SPAN.set(ps, r); return r; }
// La octava que pide el patch, sin contar lo puesto a mano
function sgOctAuto(t, part, s = sgState()) {
  const { eng } = sgSound(t, s); if (!s.octAuto || eng == null) return 0;
  const own = part ? (part.pat ? part.pat : null) : sgOctKey(t, s) === 'own' ? sgOct(t, s) : null, fig = part ? part.fig : s.fam.figs?.[t];
  if (own) return own.eng != null ? Math.round((own.eng - eng) / 12) : 0; // tu patrón, a la altura a la que lo escribiste
  return FIGS[fig] ? muOctave(fig, s.root, eng) : 0;
}
// Octavas que se mueve lo que toca una pista (part: otra figura en alguna sección), ya dentro de lo que cabe
function sgOctOf(t, part = null, s = sgState(), add = 0) {
  const o = sgOct(t, s), hand = part ? (part.oct || 0) + (part.pat ? 0 : o.k !== 'own' ? o.v : s.octAuto ? octMem(sgOctMem(t, s)) : 0) : o.v;
  return octFitIn(sgSpan(part ? part.pats : s.fam.tracks[t]), sgOctAuto(t, part, s) + hand + add);
}
// Todo lo que decide la octava de la canción, para saber si ha cambiado
const sgOctSig = (s = sgState()) => JSON.stringify([0, 1, 2, 3].map((t) => [sgOctOf(t, null, s), ...partsOf(s.fam, t).map((p) => [p.id, sgOctOf(t, p, s)])]));
const sgOctApply = (c, s) => partsShift(c, (t, p) => sgOctOf(t, p, s));
// Dónde suena: la tónica de la figura o, en un patrón tuyo, su nota más grave
function sgOctTone(t, part = null, s = sgState()) {
  const eng = sgSound(t, s).eng || 0, k = 12 * sgOctOf(t, part, s), fig = part ? part.fig : s.fam.figs?.[t], own = part ? !!part.pat : sgOctKey(t, s) === 'own';
  return own || !FIGS[fig] ? sgSpan(part ? part.pats : s.fam.tracks[t])[0] + eng + k : muTonic(fig, s.root, eng) + k;
}
function sgOctCtl(t, part = null, s = sgState()) {
  const own = part ? !!part.pat : sgOctKey(t, s) === 'own' || !FIGS[s.fam.figs?.[t]], now = sgOctOf(t, part, s), hand = part ? part.oct || 0 : sgOct(t, s).v;
  return octCtl({ act: 'sgOct', data: `data-t="${t}"${part ? ` data-p="${part.id}"` : ''}`, name: SONG_TRACKS[t].label, tone: sgOctTone(t, part, s), hand, known: sgSound(t, s).eng != null, midi: t > 1, can: (d) => sgOctOf(t, part, s, d) !== now, word: own ? 'La nota más grave suena en' : 'La tónica suena en', home: part ? 'la de la pista' : own ? 'la que escribiste' : s.octAuto ? 'la de su registro' : 'la de antes' });
}
// d: −1 o +1 octava; 0, la de por sí
function sgOctMove(t, d, pid = null) {
  const s = sgState(), o = sgOct(t, s), part = pid ? partsOf(s.fam, t).find((p) => p.id === pid) : null; if (pid && !part) return;
  if (d && sgOctOf(t, part, s, d) === sgOctOf(t, part, s)) return; if (!d && !(part ? part.oct : o.v)) return;
  s.oct = { ...(s.oct || {}), [t]: { ...o } }; sgPush();
  if (part) s.fam = { ...s.fam, parts: { ...s.fam.parts, [t]: s.fam.parts[t].map((p) => (p.id === pid ? { ...p, oct: d ? (p.oct || 0) + d : 0 } : p)) } };
  else { const v = d ? o.v + d : 0; s.oct = { ...s.oct, [t]: { ...o, v } }; if (s.octAuto && o.k !== 'own') octRemember(o.k, v); }
  s.recorded = {}; if (part) SGI.cache = null; sgSave(); sgFix();
}
// Una canción nueva usa el registro de cada patch. Una pista con candado sigue sonando donde estaba.
function sgOctOn(s) {
  if (s.octAuto) return; const was = {}; if (s.fam) for (const t of s.locked.filter((x) => x < 4)) was[t] = [sgOctKey(t, s), sgOctOf(t, null, s)];
  s.octAuto = 1; const old = s.oct || {}; s.oct = {}; // lo puesto a mano en la de antes era para sus notas, no para el registro del patch
  for (const [t, [k, v]] of Object.entries(was)) if (k === 'own') { if (old[t]) s.oct[t] = old[t]; } else s.oct[t] = { k, v: v - sgOctAuto(+t, null, s) };
}
// Después de deshacer: lo recordado vuelve a ser lo de la canción
function sgOctBack(s) { if (s.octAuto && s.fam) for (const t of [0, 1, 2, 3]) { const o = s.oct?.[t]; if (o && o.k !== 'own' && o.k === sgOctKey(t, s)) octRemember(o.k, o.v); } }
// La canción guardada lleva su octava, aunque luego cambies la de ese patch en otra
const sgOctBake = (s) => (s.fam ? { ...s, oct: Object.fromEntries([0, 1, 2, 3].map((t) => [t, { ...sgOct(t, s) }])) } : s);

// ---------- Patrones ----------
// El patch que va a sonar con el patrón: el que tienes abierto, si se carga en el synth de destino
const patSound = () => (!isDrumMode() && S.recPatch !== false && ['synth1', 'synth2'].includes(patDest()) ? cur() || null : null);
function patUp(pt, k) { const q = pt.notes.length ? octFitIn(sgSpan([pt]), k) : k; return q ? { ...pt, notes: muShift(pt.notes, q), octave: (pt.octave ?? 48) + 12 * q } : pt; }
const patOctWant = (fig, root, snd) => (snd && snd.eng != null && FIGS[fig] ? muOctave(fig, root, snd.eng) + snd.adj : 0);
const patDevT = () => (isDrumMode() || patSound() ? -1 : ['synth1', 'synth2'].indexOf(patDest())); // sin cargar ninguno: el que tenga el equipo
const patSndNow = () => { const p = patSound(), d = p ? null : patDevT() >= 0 ? octDevice(patDevT()) : null, id = p ? octId(p) : d?.id || ''; return { id, eng: p ? octEngine(p) : d ? d.eng : null, adj: id ? octMem(id) : 0, name: p ? p.name.trim() : d?.name || '' }; };
// Un patrón recién escrito, en el registro del patch (salvo que hayas elegido tú desde qué nota)
function patFit(pt, o) {
  if (!pt || pt.kind === 'drum' || o.gen !== 2) return pt; const snd = (S.patSnd = patSndNow()); if (o.octave != null) return pt;
  return patUp(pt, patOctWant(pt.style, pt.root, snd) - Math.round(((pt.octave ?? 48) - (FIGS[pt.style]?.oct ?? 48)) / 12));
}
// Si cambias de patch, el patrón cambia de octava con él
function patSync() {
  if (isDrumMode() || !S.pat) return; const now = patSndNow(), was = S.patSnd; S.patSnd = now; if (!was || (was.id === now.id && was.eng === now.eng)) return;
  if (S.patOpts.octave != null || S.patOpts.gen !== 2 || !FIGS[S.pat.style]) return;
  const k = patOctWant(S.pat.style, S.pat.root, now) - patOctWant(S.pat.style, S.pat.root, was); if (k) { S.pat = patUp(S.pat, k); patSaveDraft(); patLive(); }
}
// Con qué patch se escribió: al llevarlo a otra pista o a otro patch, suena a la misma altura
const patMark = (pt) => { const { eng: _, ...p } = pt, e = pt.kind === 'drum' ? null : patSndNow().eng; return e != null ? { ...p, eng: e } : p; };
const patTone = () => (S.pat.octave ?? 48) + (S.pat.root || 0) + (patSndNow().eng || 0);
function patOctCtl() {
  const { id, eng } = patSndNow(), fixed = S.patOpts.octave != null, sp = sgSpan([S.pat]);
  return octCtl({ act: 'patOct', name: 'Patrón', tone: patTone(), hand: fixed ? 0 : id ? octMem(id) : 0, known: eng != null, midi: patDest().startsWith('midi'), can: (d) => octFitIn(sp, d) === d });
}
// La rejilla enseña lo que se manda; si el patch suma algo, se dice dónde suena
function patOctNote() { const { eng: e, name } = patSndNow(); return e ? ` Con «${name}» suena ${e % 12 ? `${Math.abs(e)} semitonos` : `${Math.abs(e / 12)} ${Math.abs(e) === 12 ? 'octava' : 'octavas'}`} ${e > 0 ? 'más arriba' : 'más abajo'}: «Octava» marca la nota que se oye.` : ''; }
function patOctMove(d) {
  if (isDrumMode() || !S.pat) return; const o = S.patOpts, { id } = patSndNow(), had = id ? octMem(id) : 0; if (!d && o.octave == null && !had) return;
  const pt = d ? patUp(S.pat, d) : null; if (d && pt === S.pat) return; patRemember(); if (id) S.patHist.at(-1).adj = { id, v: had };
  if (!d) { const k = o.octave != null ? 0 : -had; S.patOpts = { ...o, octave: null }; if (id) octRemember(id, 0); S.pat = o.octave != null ? patFit(S.pat, S.patOpts) : patUp(S.pat, k); S.patSnd = patSndNow(); } else {
    S.pat = pt; if (o.octave != null) S.patOpts = { ...o, octave: o.octave + 12 * d }; else if (id && o.gen === 2) { octRemember(id, had + d); S.patSnd = patSndNow(); } else S.patOpts = { ...o, octave: pt.octave };
  }
  S.patAt = { ...S.patOpts }; patSaveDraft(); patLive(); rerender();
}

// ---------- La canción para las dos Circuits ----------
const DUO_OCT = [8, 9, 10];
// Lo que suma el patch de cada synth, para que las dos herramientas escriban las mismas notas. Las canciones de antes, sin él.
function duoOctSync() {
  const st = duoS(); if (st.eng !== 2 || st.cv !== 2) return; const b = duoBank(), pk = b ? duoPick(b) : null, snd = {};
  for (const k of [0, 1]) { const p = pk && pk.patches[k] >= 0 ? pk.pat(pk.patches[k]) : null, e = p ? octEngine(p) : octDevice(k)?.eng; if (e != null) snd[8 + k] = e; }
  if (JSON.stringify(snd) !== JSON.stringify(st.snd || {})) { duoSet({ ...st, snd }); DUOI.cache = null; }
}
const duoPatchId = (l) => { const b = duoBank(), pk = b && l < 10 ? duoPick(b) : null; return pk && pk.patches[l - 8] >= 0 ? octId(pk.pat(pk.patches[l - 8])) : (l < 10 && octDevice(l - 8)?.id) || ''; };
function duoOctCtl(l, name) {
  const st = duoS(), { fam } = duoCur(), fig = fam.figs?.[l]; if (st.eng !== 2 || !FIGS[fig]) return '';
  return octCtl({ act: 'duoOct', data: `data-l="${l}"`, name, tone: duoTonic(st, l, fig), hand: st.octs[l] || 0, known: st.snd[l] != null, can: (d) => Math.abs((st.octs[l] || 0) + d) <= 4 && octFitIn(sgSpan(fam.lanes[l].map((notes) => ({ notes }))), d) === d, home: st.cv === 2 ? 'la de su registro' : 'la de antes' });
}
function duoOctMove(l, d) {
  const st = duoS(), v = d ? (st.octs[l] || 0) + d : 0; if (st.eng !== 2 || Math.abs(v) > 4 || v === (st.octs[l] || 0)) return;
  duoPush(); duoSet({ ...st, octs: { ...st.octs, [l]: v } }); if (st.cv === 2 && duoPatchId(l)) octRemember(duoPatchId(l), v); duoFix();
}

Object.assign(A, {
  sgOct: (el) => { S.sgLane = +el.dataset.t; sgOctMove(+el.dataset.t, +el.dataset.d, el.dataset.p || null); },
  patOct: (el) => patOctMove(+el.dataset.d),
  duoOct: (el) => duoOctMove(+el.dataset.l, +el.dataset.d),
});
// < y > en Canciones: la octava del synth elegido (si no hay ninguno, el bajo)
const sgOctTrack = () => (S.sgLane != null && S.sgLane < 4 && !sgOff().has(S.sgLane) ? S.sgLane : 0);
// Al entrar en Canciones o en Patrones con el equipo conectado: qué patch hay en cada synth que no impone el suyo
function octLook() {
  if (!S.dev.session) return; const ts = S.view === 'patterns' ? [patDevT()] : sgMode() === 'duo' ? [0, 1].filter((k) => { const b = duoBank(); return !b || duoPick(b).patches[k] < 0; }) : [0, 1].filter((t) => !sgPatchOf(t));
  for (const t of ts) if (t >= 0 && !octDevice(t)) octAsk(t).then((x) => x && octFresh());
}
