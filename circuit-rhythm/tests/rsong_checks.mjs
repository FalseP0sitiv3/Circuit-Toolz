// v3.0 · La canción de Circuit Rhythm con el motor común: familia, plan, proyecto, movimiento, .mid y patrones
import { readFileSync, existsSync } from 'node:fs';
import * as R from '../src/core/rsong.js';
import { duoLock, duoNext, duoReroll, duoSetting, duoIdeas } from '../src/core/duo.js';
import { KIND_IDS, KINDS, FIGS, DRUMS, FIG_GROUPS } from '../src/core/compose.js';
import { MU_STRUCT_IDS, MU_UP, MU_LOW } from '../src/core/struct.js';
import { writeProject, readProject, songEvents, roadmap, mixEvents } from '../src/core/song.js';
const here = (p) => new URL(p, import.meta.url), TPL = new Uint8Array(readFileSync(here('../third_party/circuitgm/RhythmEmpty.ncs'))), J = JSON.stringify;
const isOff = (row) => row.every((x) => !x);
export const RSONG_CHECKS = [
  ['los archivos comunes son los mismos en las dos herramientas', (ok) => {
    if (!existsSync(here('../../circuit-tracks/'))) return;
    for (const f of ['src/core/theory.js', 'src/core/compose.js', 'src/core/struct.js', 'src/core/duo.js', 'tests/duo_checks.mjs']) ok(readFileSync(here('../' + f)).equals(readFileSync(here('../../circuit-tracks/' + f))), f);
  }],
  ['los textos del motor tienen su traducción', (ok) => {
    const en = JSON.parse(readFileSync(here('../tools/i18n/en.json'), 'utf8'));
    for (const x of [...Object.values(KINDS).flatMap((k) => [k.label, k.desc]), ...Object.values(FIGS).map((f) => f.label), ...Object.values(DRUMS).map((d) => d.label), ...Object.values(FIG_GROUPS)]) ok(x in en, 'sin traducir: ' + x);
  }],
  ['13 tipos × 12 estructuras × 2 largos: 8 pistas con sentido y un plan que cabe', (ok) => {
    let n = 0;
    for (const kind of KIND_IDS) for (const strategy of MU_STRUCT_IDS) for (const steps of [16, 32]) {
      const st = R.rsState({ kind, strategy, steps, seed: 7 + n, scale: KINDS[kind].scales[0], root: n % 12 }), f = R.rsFamily(st), tl = R.rsPlan(st), tag = `${kind} ${strategy} ${steps}`; n++;
      ok(f.tracks.length === 8 && f.tracks.every((t) => t.length === 8 && t.every((p) => p.length === steps)), tag + ': 8 × 8 patrones');
      ok(tl.scenes.length <= 16 && tl.scenes.every((s) => s.bars === 8 || s.bars === 4) && !tl.cut.length, tag + ': escenas de 8 o 4 compases');
      ok(tl.scenes.every((s) => s.tracks.every((x) => x.clock || x.key === 'off' || x.bars <= s.bars)), tag + ': ninguna cadena pasa de su escena');
      ok(!isOff(f.tracks[0][1]) && !isOff(f.tracks[5][1]) && !isOff(f.tracks[6][1]), tag + ': bombo, bajo y synth suenan');
      ok(f.tracks.slice(0, 7).every((t) => isOff(t[7])), tag + ': el patrón 8 es silencio (menos en la pista reloj)');
      const on = new Set(f.tracks[2][1].map((x, i) => (x ? i : -1)).filter((i) => i >= 0)); ok(f.tracks[3][1].every((x, i) => !x || !on.has(i)), tag + ': charles abierto y cerrado no caen juntos');
      for (const t of [5, 6]) for (const p of f.tracks[t]) for (const x of p) if (x) ok(Number.isInteger(x.n) && Math.abs(x.n) <= 48, tag + ': alturas enteras');
      const ev = songEvents(f, tl), fx = ev.filter((e) => e.t === 7); ok(fx.every((e) => tl.scenes.some((s) => s.start * 16 === e.step)) && fx.length >= 1, tag + ': FX, una vez por escena');
      ok(ev.every((e) => e.step < tl.bars * 16), tag);
      ok(roadmap(f, tl, {}, 130).length === tl.scenes.length, tag);
    }
  }],
  ['proyecto: cada escena dura lo que dice, con la pista 8 de reloj', (ok) => {
    for (const strategy of MU_STRUCT_IDS) for (const steps of [16, 32]) {
      const st = R.rsState({ strategy, steps, kind: 'melodic' }), f = R.rsFamily(st), tl = R.rsPlan(st), mv = R.rsProjectMoves(st);
      const d = writeProject(TPL, f, tl, { name: 'X', tempo: 124, kit: [0, 16, 32, 40, 48, 64, 80, 96], sampleMidi: [null, null, null, null, null, 45, 57, null], lengths: R.rsLengths, moves: mv }), r = readProject(d);
      ok(J(r.sceneBars) === J(tl.scenes.map((s) => s.bars)), `${strategy} ${steps}: ${r.sceneBars} / ${tl.scenes.map((s) => s.bars)}`);
      ok(r.pat(7, 0)[0]?.v > 0 && r.pat(7, 6).every((x) => !x) && r.pat(7, 2).slice(1).every((x) => !x), 'FX: un golpe al empezar');
      const A = r.pat(5, 1).map((x) => x && x.note), want = f.tracks[5][1].map((x) => x && 60 + f.root + x.n - 45); ok(A.every((x, i) => (x == null) === (want[i] == null) && (x == null || (x - want[i]) % 12 === 0)), 'el bajo va en su tono con un sample medido');
      const at = (t, sl, lane, s) => d[0x2e4 + (t * 8 + sl) * 2600 + 296 + 192 * lane + s * 6]; ok(at(5, 0, 6, 0) === R.rsTone(-0.6, st.move) && at(5, 1, 6, 3) === 127 && at(6, 4, 6, 15) === 127 && at(0, 0, 6, 0) === 0xff && d[0x2e4 + 40 * 2600 + 296 + 192 * 6 + 1] === 0xff, 'la macro LP Filter de Bass y Synth, en cada paso');
    }
  }],
  ['movimiento: abierto en los drops; a 0 no manda nada; al parar vuelve a su sitio', (ok) => {
    const st = R.rsState({ strategy: 'dj', move: 0.6 }), tl = R.rsPlan(st), end = tl.bars * 16, mv = R.rsMoves(tl, st, 0, end), mas = mv.filter((m) => m.msg[0] === 0xbf);
    ok(mas.length > 10 && mas.every((m) => m.msg[1] === 79), 'CC 79 en el canal 16'); let i = 0, v = 64;
    for (const x of tl.sections) if (!MU_UP.has(x.id) && !MU_LOW.has(x.id)) { const s = x.start * 16; v = 64; for (const m of mas) if (m.s <= s) v = m.msg[2]; ok(v === 64, x.id + ': abierto'); i++; } ok(i > 3, 'secciones');
    ok(!R.rsMoves(tl, { ...st, move: 0 }, 0, end).length && !R.rsNeutral({ ...st, move: 0 }).length, 'a 0');
    ok(J(R.rsNeutral(st)) === J([[0xbf, 79, 64], [0xb5, 27, 127], [0xb6, 27, 127]]), 'neutro');
    ok(mv.filter((m) => m.msg[0] === 0xb5).every((m) => m.msg[2] >= 30 && m.msg[2] <= 127), 'LP Filter en su rango');
  }],
  ['candado, otro patrón, otra canción e ideas valen también aquí', (ok) => {
    const st = R.rsState({ kind: 'acid', seed: 3 }), f = R.rsFamily(st), lk = duoLock(st, f.duo, R.RS_LANE[5]), nx = R.rsFamily(duoNext(lk)), b = J(f.tracks[5]);
    ok(J(nx.tracks[5]) === b && J(nx.tracks[2]) !== J(f.tracks[2]), 'el bajo con candado se queda'); ok(J(R.rsFamily(duoReroll(st, R.RS_LANE[6])).tracks[6]) !== J(f.tracks[6]), 'otro synth');
    ok(J(R.rsFamily(duoSetting(st, 'root', 4)).tracks[5]) === b, 'cambiar la tónica no cambia las figuras');
    const id = duoIdeas(st, 'bass', { n: 4 }); ok(id.length === 4 && new Set(id.map((x) => J(R.rsFamily({ ...st, ...x.set }).tracks[5]))).size === 4, 'cuatro bajos distintos');
    const hi = R.rsFamily({ ...st, oct: 1 }); ok(hi.tracks[5][1].every((x, k) => !x || x.n === f.tracks[5][1][k].n + 12), 'octava del bajo'); ok(J(R.rsState({ oct: 'x', flip: 0 }).oct) === '0', 'valores raros');
  }],
  ['sample flip: varios sonidos en la percusión, también al repetir', (ok) => {
    const st = R.rsState({ kind: 'house' }), f = R.rsFamily(st, { flip: [48, 49, 50] }), sl = new Set(f.tracks[4].slice(1, 6).flat().filter(Boolean).map((x) => x.sl)); ok(sl.size >= 2 && [...sl].every((x) => x >= 48 && x <= 50), [...sl].join());
    ok(R.rsFamily({ ...st, flip: false }, { flip: [48, 49] }).tracks[4].flat().every((x) => !x || x.sl == null), 'apagado');
  }],
  ['05 Patrones: es el groove A de su canción, y una pista hecha a mano entra en ella', (ok) => {
    const st = R.rsState({ kind: 'minimal', seed: 12 }), p = R.rsPattern(st), f = R.rsFamily(st);
    ok(p.lanes.length === 8 && J(p.lanes[0].steps) === J(f.tracks[0][1]) && p.lanes[6].root === f.roots[6] && p.lanes[7].steps[0].v > 0, 'groove A');
    const hand = Array(16).fill(null); hand[0] = { v: 120, n: 0 }; hand[7] = { v: 90, n: 12 }; const ice = R.rsLaneFrom(f, 5, hand, f.root), g = R.rsFamily({ ...st, frozen: { [R.RS_LANE[5]]: ice } });
    ok(J(g.tracks[5][1].map((x) => x && [x.v, x.n])) === J(hand.map((x) => x && [x.v, x.n])) && J(g.tracks[5][5]) === J(g.tracks[5][1]) && J(g.tracks[0]) === J(f.tracks[0]), 'a mano');
    const k = Array(16).fill(null); k[0] = k[5] = k[8] = { v: 110 }; const g2 = R.rsFamily({ ...st, frozen: { [R.RS_LANE[0]]: R.rsLaneFrom(f, 0, k, 0) } }); ok(g2.tracks[0][1].filter(Boolean).length === 3 && g2.tracks[0][0].filter(Boolean).length === 2, 'bombo a mano');
  }],
  ['.mid: una pista por pista, con swing, secciones y el filtro', (ok) => {
    const st = R.rsState({ kind: 'house', swing: 60 }), f = R.rsFamily(st), tl = R.rsPlan(st), ev = songEvents(f, tl).map((e) => ({ s: e.step, l: e.t, v: e.v, n: 60 + (e.n || 0), abs: (f.roots[e.t] || 60) + (e.n || 0) }));
    const mv = R.rsMoves(tl, st, 0, tl.bars * 16), m = R.rsToMidi(ev, tl, { tempo: 125, swing: 60, moves: mv }), trk = []; let i = 14;
    while (i < m.length) { const len = (m[i + 4] << 24) | (m[i + 5] << 16) | (m[i + 6] << 8) | m[i + 7]; trk.push(m.subarray(i + 8, i + 8 + len)); i += 8 + len; }
    ok(i === m.length && m[9] === 1 && m[11] === trk.length && trk.length >= 9, 'SMF tipo 1 bien formado');
    for (const b of trk) { let k = 0, at = 0; const open = new Map(); while (k < b.length) { let d = 0, c; do { c = b[k++]; d = (d << 7) | (c & 127); } while (c & 128); at += d; const s = b[k++]; if (s === 0xff) { k++; const n = b[k++]; k += n; } else { const n = b[k++], v = b[k++]; if ((s & 0xf0) === 0x90) { ok(!open.get(n), 'nota pisada'); open.set(n, true); } else if ((s & 0xf0) === 0x80) open.set(n, false); } } ok(at === tl.bars * 16 * 24, 'todas las pistas duran lo mismo: ' + at); ok([...open.values()].every((x) => !x), 'notas cerradas'); }
    const dr = R.rsToMidi(ev, tl, { drumRack: true, moves: mv }); ok(!dr.some((x, k) => x === 0xbf && dr[k + 1] === 79), 'Drum Rack: sin el filtro');
  }],
  ['el filtro en el ordenador: quita agudos o graves donde toca y no se rompe al moverse', (ok) => {
    const sr = 48000, mk = (hz) => Float32Array.from({ length: sr }, (_, i) => Math.sin((2 * Math.PI * hz * i) / sr)), rms = (x) => Math.sqrt(x.subarray(sr / 2).reduce((a, v) => a + v * v, 0) / (sr / 2));
    const lo = rms(R.rsFilter(mk(100), sr, () => R.rsMasterHz(30))), hi = rms(R.rsFilter(mk(8000), sr, () => R.rsMasterHz(30))); ok(lo > 0.65 && hi < 0.05, `paso bajo ${lo.toFixed(2)} ${hi.toFixed(3)}`);
    const l2 = rms(R.rsFilter(mk(60), sr, () => R.rsMasterHz(100))), h2 = rms(R.rsFilter(mk(8000), sr, () => R.rsMasterHz(100))); ok(l2 < 0.1 && h2 > 0.65, `paso alto ${l2.toFixed(3)} ${h2.toFixed(2)}`);
    const x = mk(440), y = R.rsFilter(x.slice(), sr, () => R.rsMasterHz(64)); ok(x.every((v, i) => v === y[i]), 'abierto: igual'); const sw = R.rsFilter(mk(200), sr, (i) => R.rsMasterHz(Math.round((i / sr) * 127))); ok(sw.every((v) => Number.isFinite(v) && Math.abs(v) < 3), 'barrido');
  }],
  ['audio: el synth se afina desde su propia octava', (ok) => {
    const st = R.rsState({ kind: 'melodic' }), f = R.rsFamily(st), tl = R.rsPlan(st), data = new Float32Array(4800).fill(0.5), o = mixEvents(songEvents(f, tl), () => data, { kit: [0, 1, 2, 3, 4, 5, 6, 7], midi: [], root: f.root, roots: f.roots, stepSec: 0.12, len: 48000 * 20 });
    ok(o.some((v) => v !== 0) && o.every(Number.isFinite), 'mezcla');
  }],
  ['v3.1 · las canciones y los patrones guardados con la 3.0 suenan nota por nota igual; lo nuevo lleva el compositor nuevo', (ok) => {
    const H = (x) => { let h = 2166136261; const s = J(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
    const WAS = [[{ kind: 'melodic', seed: 12, root: 9, oct: -1 }, 3176543436], [{ kind: 'dark', seed: 5, strategy: 'peak', reshuffle: 2 }, 2496210474], [{ kind: 'house', seed: 88, steps: 32, figs: { 1: 'lead' }, frozen: {} }, 1418943942], [{ kind: 'acid', seed: 31 }, 1466570724]];
    for (const [x, want] of WAS) { const st = { eng: 2, ...x }; ok(R.rsState(st).cv === 1 && R.rsState(R.rsState(st)).cv === 1 && H([R.rsFamily(st).tracks, R.rsPlan(st).sections.map((y) => [y.id, y.bars, y.mix]), R.rsPattern(st).lanes.map((l) => l.steps)]) === want, x.kind); }
    ok(R.rsState({ kind: 'acid', seed: 31 }).cv === 2 && duoNext({ ...R.rsState({ eng: 2, kind: 'acid', seed: 31 }) }).cv === 2 && !Object.keys(R.rsState({ octs: { 8: 1 }, snd: { 8: -12 } }).octs).length, 'lo nuevo');
  }],
];
