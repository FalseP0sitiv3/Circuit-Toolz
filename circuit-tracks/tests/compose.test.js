// v4.0 · el motor de composición: que lo que sale tenga sentido musical y variedad, no solo que no falle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../src/core/compose.js';
import { songFamily, arrange, songTimeline, songNotes, STRATEGY_IDS, SONG_TRACKS } from '../src/core/song.js';
import { SCALES, euclid } from '../src/core/patterns.js';
import { writeTracksProject, readTracksProject } from '../src/core/ctproject.js';
import { DUO_SCALE_IDS } from '../src/core/duo.js';
import { SketchOut, sketchKind } from '../src/core/sketch.js';

const pc = (n) => ((n % 12) + 12) % 12, avg = (x) => x.reduce((a, b) => a + b, 0) / x.length;
const onsets = (p, lane = null) => { const a = new Array(p.steps).fill(0); p.notes.forEach((e) => { if (lane == null || e.lane === lane) a[Math.round(e.t)] = 1; }); return a; };
const likeness = (ps) => { const v = []; for (let i = 0; i < ps.length; i++) for (let j = 0; j < i; j++) v.push(C.muSim(ps[i], ps[j])); return avg(v); };
const songs = (f, n = 12) => { for (const kind of C.KIND_IDS) for (let seed = 1; seed <= n; seed++) { const K = C.KINDS[kind], scale = K.scales[seed % K.scales.length], root = seed % 12, steps = seed % 4 === 0 ? 32 : 16; f(songFamily({ kind, seed, scale, root, steps }), { kind, seed, scale, root, steps }); } };

test('Composición: las filas escritas miden un compás', () => {
  const src = readFileSync(new URL('../src/core/compose.js', import.meta.url), 'utf8'); let n = 0;
  for (const m of src.matchAll(/'([XxoTsdq1-9.\-|]{12,})'/g)) for (const b of m[1].split('|')) { n++; assert.equal(b.length, 16, m[1]); }
  assert.ok(n > 450, `${n} filas`);
});
test('Composición: determinista, en la escala, dentro del patrón y con la polifonía de Circuit Tracks', () => {
  assert.deepEqual(songFamily({ kind: 'melodic', seed: 7 }), songFamily({ kind: 'melodic', seed: 7 }));
  songs((f, o) => f.tracks.forEach((slots, t) => {
    assert.equal(slots.length, 8); assert.equal(slots[7].notes.length, 0, 'el patrón 8 es silencio');
    slots.forEach((p, k) => {
      const at = {}; for (const e of p.notes) {
        assert.ok(e.t >= 0 && e.t < o.steps && e.t + e.d <= o.steps + 1e-6 && e.v >= 1 && e.v <= 127, `${o.kind} ${o.seed} ${SONG_TRACKS[t].label} ${k + 1}: ${JSON.stringify(e)}`);
        if (t < 4) { assert.ok(SCALES[o.scale].iv.includes(pc(e.n - o.root)), `${o.kind} ${o.seed}: nota fuera de ${o.scale}`); at[e.t] = (at[e.t] || 0) + 1; } else assert.equal(e.lane, t - 4);
      }
      assert.ok(Object.values(at).every((x) => x <= 6), 'como mucho 6 voces');
      if (k > 0 && k < 7 && t < 5) assert.ok(p.notes.length, `${o.kind} ${o.seed}: ${SONG_TRACKS[t].label}, patrón ${k + 1} vacío`);
    });
  }));
});
test('Composición: las pistas comparten la armonía y no chocan', () => {
  let strong = 0, inChord = 0, both = 0, clash = 0;
  songs((f, o) => {
    if (o.scale !== 'minor' || o.steps !== 16) return; const T = C.muTones(o.scale, o.root);
    for (let b = 0; b < 4; b++) {
      const cd = f.idea.H[b % f.idea.H.length], chord = [0, 2, 4, 6, 8].map((k) => pc(T.tone(cd, k))), lead = f.tracks[1][1 + b].notes, bass = f.tracks[0][1 + b].notes;
      if (b < 3) for (const e of lead) if (e.t % 8 === 0) { strong++; if (chord.includes(pc(e.n))) inChord++; }
      for (const x of bass) for (const y of lead) if (y.t < x.t + x.d && y.t + y.d > x.t) { both++; if ([1, 6, 11].includes(pc(y.n - x.n))) clash++; }
    }
  }, 24);
  assert.ok(strong > 100 && inChord / strong > 0.93, `apoyos en el acorde: ${((100 * inChord) / strong).toFixed(0)} %`);
  assert.ok(clash / both < 0.06, `choques de bajo y Synth 2: ${((100 * clash) / both).toFixed(1)} %`);
});
test('Composición: los bajos que esquivan el bombo lo esquivan (también el que se elija después)', () => {
  let n = 0;
  songs((f) => { if (!['offbeat', 'rolling', 'gallop', 'rumble'].includes(f.figs[0])) return; n++; const kick = new Set(f.tracks[4][1].notes.filter((e) => e.v >= 92).map((e) => e.t)); for (const e of f.tracks[0][1].notes) assert.ok(!kick.has(e.t), `${f.kind}: bajo sobre el bombo en ${e.t}`); });
  assert.ok(n > 20);
  const o = { kind: 'peak', seed: 3, figs: { 0: 'rolling' } }, f = songFamily(o), g = songFamily({ ...o, lanes: { 4: { fig: 'broken', seed: 5 } }, prev: f, only: new Set([4, 0]) }), kick = new Set(g.tracks[4][1].notes.filter((e) => e.v >= 92).map((e) => e.t));
  assert.ok(g.tracks[0][1].notes.every((e) => !kick.has(e.t)), 'el bajo se ajusta al bombo nuevo'); assert.deepEqual(g.tracks[1], f.tracks[1], 'lo demás no cambia');
});
test('Composición: variedad de verdad en figuras y baterías', () => {
  for (const s of C.DRUM_IDS) for (const lane of [1, 2, 3]) { const l = likeness(Array.from({ length: 30 }, (_, i) => onsets(C.makeDrums({ style: s, seed: i * 13 + 1, steps: 32, fill: false }), lane))); assert.ok(l < 0.85, `${s}, Drum ${lane + 1}: parecido ${l.toFixed(2)}`); }
  for (const f of C.FIG_IDS) { const n = new Set(Array.from({ length: 40 }, (_, i) => JSON.stringify(C.makePattern({ style: f, seed: i * 7 + 1, steps: 32 }).notes.map((e) => [e.t, e.n])))).size; assert.ok(n >= (['drone', 'pedal'].includes(f) ? 10 : 25), `${f}: ${n} distintos de 40`); }
  for (const kind of C.KIND_IDS) { const sig = new Set(Array.from({ length: 30 }, (_, i) => { const f = songFamily({ kind, seed: i + 1 }); return [...f.figs, f.idea.prog.join(), f.style].join('|'); })); assert.ok(sig.size >= 12, `${kind}: ${sig.size} combinaciones en 30 canciones`); }
});
test('Composición: la melodía tiene forma (A y B emparentados, frase que vuelve)', () => {
  let same = 0, n = 0, rel = 0;
  for (let seed = 1; seed <= 60; seed++) { const f = songFamily({ kind: 'melodic', seed, figs: { 1: 'lead' } }), a = f.tracks[1]; n++; const R = (k) => onsets(a[k]); if (C.muSim(R(1), R(3)) > 0.95 || C.muSim(R(1), R(2)) > 0.95) same++; if (Math.max(C.muSim(R(1), R(5)), C.muSim(R(2), R(5))) > 0.95) rel++; }
  assert.ok(same / n > 0.95, 'el ritmo del motivo vuelve dentro de la frase'); assert.ok(rel / n > 0.4, `B usa el ritmo de A en ${rel} de ${n}`);
  // conducción de voces: los acordes seguidos se mueven poco
  const mv = []; for (let seed = 1; seed <= 40; seed++) { const p = C.makePattern({ style: 'pad', seed, steps: 64, harm: '0-5-2-6' }), bars = [0, 16, 32, 48].map((t) => p.notes.filter((e) => e.t === t).map((e) => e.n).sort((a, b) => a - b)); for (let i = 1; i < 4; i++) if (bars[i].length === bars[i - 1].length) mv.push(avg(bars[i].map((x, k) => Math.abs(x - bars[i - 1][k])))); }
  assert.ok(avg(mv) < 4, `cada voz se mueve ${avg(mv).toFixed(1)} semitonos de media`);
});
test('Armonía: progresiones que caben en la escala, nombres y frase', () => {
  assert.equal(C.muChordNames('minor', 9, [0, 5, 2, 6]), 'Lam – Fa – Do – Sol'); assert.equal(C.muProgText('minor', [0, 5, 2, 6]), 'i–VI–III–VII'); assert.equal(C.muProgText('phrygian', [0, 1]), 'i–♭II');
  assert.equal(C.muChordNames('minor', 9, [0, 0, 0, 6]), 'Lam ×3 – Sol'); assert.equal(C.muChordNames('minor', 9, [0, 0]), 'Lam');
  for (const sc of Object.keys(SCALES)) { const l = C.muProgList(sc); assert.ok(l.includes('0'), sc); for (const x of l) assert.ok(C.muProgOk(C.muTones(sc, 0), x.split('-').map(Number)), `${sc} ${x}`); }
  const f = songFamily({ kind: 'hypnotic', seed: 3, harm: '0-5-2-6' }); assert.deepEqual(f.idea.H, [0, 5, 2, 6]); assert.equal(f.idea.M, 4, 'cuatro acordes piden cuatro compases');
  assert.equal(songFamily({ kind: 'melodic', seed: 3, phrase: 1 }).idea.M, 1); assert.equal(songFamily({ kind: 'melodic', seed: 3, phrase: 2 }).idea.H.length, 2);
});
test('Ideas: distintas entre sí, escritas sobre lo que suena, y elegir una da justo la que se enseñó', () => {
  const o = { kind: 'melodic', seed: 3, scale: 'minor', root: 9 }, f = songFamily(o);
  for (const t of [0, 1, 4, 7, 'drums']) {
    const L = C.laneIdeas(o, f, t), ts = t === 'drums' ? [4, 5, 6, 7] : [t]; assert.equal(L.length, 8); assert.ok(new Set(L.map((x) => JSON.stringify(x.pats))).size === 8);
    const x = L[3], g = songFamily({ ...o, lanes: Object.fromEntries(ts.map((k) => [k, { fig: x.fig, seed: x.seed }])), prev: f, only: new Set(ts) });
    assert.deepEqual(ts.flatMap((k) => g.tracks[k].slice(1, 3)), x.pats); [0, 1, 2, 3, 4, 5, 6, 7].filter((k) => !ts.includes(k)).forEach((k) => assert.deepEqual(g.tracks[k], f.tracks[k]));
  }
  const A = C.laneIdeas(o, f, 1, { fig: 'arp' }); assert.ok(A.every((x) => x.fig === 'arp'));
  const P = C.patternIdeas({ ...C.PAT_DEFAULTS, style: 'lead', steps: 32 }, null, { n: 8 }); for (const x of P) assert.deepEqual(C.makePattern({ ...C.PAT_DEFAULTS, style: x.fig, steps: 32, seed: x.seed }).notes, x.pat.notes);
  assert.ok(likeness(P.map((x) => onsets(x.pat))) < 0.5, 'las ideas no se parecen');
});
test('Patrones: densidad, acentos, ligados, duración y pasos', () => {
  const n = (d) => avg(Array.from({ length: 30 }, (_, i) => C.makePattern({ style: 'rolling', seed: i + 1, density: d }).notes.length)); assert.ok(n(0.1) < n(0.5) && n(0.5) <= n(1), `${n(0.1)} ${n(0.5)} ${n(1)}`);
  assert.ok(C.makePattern({ style: 'pulse', seed: 2, accent: 1 }).notes.every((e) => e.v === 127)); assert.ok(C.makePattern({ style: 'rolling', seed: 2, slide: 1 }).notes.some((e) => e.slide));
  assert.ok(C.makePattern({ style: 'offbeat', seed: 2, gate: 0.2 }).notes.some((e) => e.d === 0.2)); for (const s of [16, 32, 64]) assert.equal(C.makePattern({ style: 'riff', steps: s }).steps, s);
  assert.equal(C.makeDrums({ style: 'techno', seed: 1 }).tempo, 130); assert.ok(C.makeDrums({ style: 'house', lanes: [true, false, true, true] }).notes.every((e) => e.lane !== 1));
  const a = C.makeDrums({ style: 'tribal', seed: 4 }), b = C.makeDrums({ style: 'tribal', seed: 4, laneSeeds: { 2: 99 } }); assert.deepEqual(a.notes.filter((e) => e.lane < 2), b.notes.filter((e) => e.lane < 2));
});
test('Proyecto de Circuit Tracks: la canción entera en el .ncs, escena a escena', () => {
  const tpl = readFileSync(new URL('../third_party/circuitgm/Empty.ncs', import.meta.url));
  for (const id of STRATEGY_IDS) for (const [kind, steps] of [['melodic', 16], ['house', 32]]) {
    const f = songFamily({ kind, seed: 5, steps }), off = new Set([2, 3]), tl = songTimeline(arrange(id), { off, steps, ranges: f.ranges });
    const bytes = writeTracksProject(tpl, { name: 'x', tempo: 124, swing: 54, root: 9, scaleType: DUO_SCALE_IDS.indexOf('minor'), steps, patterns: f.tracks.map((s, t) => s.map((p) => (off.has(t) ? [] : p.notes))), lengths: (t) => (t === tl.timer ? 16 : steps), scenes: tl.scenes.map((sc) => ({ chains: sc.tracks.map((x) => ({ from: x.from, to: x.to })) })), patchSlots: [null, null], patches: [null, null], drumSamples: [null, null, null, null] });
    const r = readTracksProject(bytes); assert.equal(r.tempo, 124); assert.equal(r.swing, 54); assert.equal(r.scenes.length, tl.scenes.length);
    assert.deepEqual(r.sceneBars, tl.scenes.map((x) => x.bars), `${id}/${steps}: cada escena dura en el equipo lo que aquí`);
    for (const t of [0, 1]) assert.deepEqual(r.pattern(t, 1).map((e) => `${e.t}:${e.n}`).sort(), f.tracks[t][1].notes.map((e) => `${e.t}:${e.n}`).sort());
    assert.equal(songNotes(f, tl).some((e) => e.track === 2 || e.track === 3), false);
  }
});
test('Boceto: se comporta como una salida MIDI (también al parar)', () => {
  const log = []; const P = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const N = (k) => ({ k, gain: P(), frequency: P(), detune: P(), Q: P(), threshold: P(), ratio: P(), attack: P(), release: P(), delayTime: P(), connect() {}, start(t) { log.push([k, 'on', t]); }, stop(t) { log.push([k, 'off', t]); } });
  const ac = { currentTime: 1, sampleRate: 8000, state: 'running', destination: {}, createGain: () => N('g'), createDynamicsCompressor: () => N('c'), createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }), createConvolver: () => N('r'), createDelay: () => N('d'), createBiquadFilter: () => N('f'), createOscillator: () => N('osc'), createBufferSource: () => N('buf') };
  const sk = new SketchOut({ make: () => ac, now: () => 0 });
  sk.send([0x90, 45, 100], 100); sk.send([0x80, 45, 0], 300); sk.send([0x99, 60, 120], 200); sk.send([0x99, 99, 120], 200);
  const on = log.filter((x) => x[1] === 'on').map((x) => +x[2].toFixed(3)); assert.ok(on.includes(1.1) && on.includes(1.2), on.join()); assert.ok(sk.live.size === 2);
  sk.send([0x90, 50, 100], 900); sk.send([0xb0, 123, 0], 500); assert.ok([...sk.live].filter((v) => v.ch === 0 && v.start > 1.5).every((v) => v.end <= 1.51), 'al parar se corta lo que estaba en camino');
  assert.equal(sketchKind('sub', 'bass'), 'sub'); assert.equal(sketchKind('riff', 'bass'), 'bass'); assert.equal(sketchKind('arp', 'mel'), 'pluck');
  assert.equal(euclid(4, 16).filter(Boolean).length, 4);
});
test('v4.0.1 · Cada ajuste cambia solo lo suyo: otra armonía no toca las figuras ni la batería', () => {
  songs((f, o) => {
    const i = f.idea, pick = C.muProgList(o.scale)[o.seed % C.muProgList(o.scale).length];
    for (const x of [{ harm: pick }, { phrase: 2 }, { phrase: 4 }]) { const j = C.songIdea({ ...o, ...x }); for (const k of ['figs', 'style', 'swing', 'fill', 'build', 'color']) assert.deepEqual(j[k], i[k], `${o.kind} ${o.seed} ${JSON.stringify(x)}: cambia ${k}`); }
    const b = C.songIdea({ ...o, style: 'house' }); assert.deepEqual({ ...b, style: 0 }, { ...i, style: 0 });
    const d = songFamily({ ...o, harm: pick }); for (let t = 4; t < 8; t++) assert.deepEqual(d.tracks[t], f.tracks[t], `${o.kind} ${o.seed}: la batería cambia al elegir armonía`);
  }, 6);
});
test('v4.0.1 · Una canción hecha con otra versión conserva su idea al tocar un ajuste', () => {
  const o = { kind: 'melodic', seed: 3, root: 9, scale: 'minor' }, was = { ...C.songIdea(o), figs: ['acid', 'bells', 'pad', 'drone'], style: 'dub', swing: 57, H: [0, 0, 0, 0], prog: [0] };
  assert.equal(C.nextIdea(o, was, 'none'), was);
  const h = C.nextIdea({ ...o, harm: '0-5-2-6' }, was, 'harm'); assert.deepEqual(h.H, [0, 5, 2, 6]); assert.deepEqual(h.figs, was.figs); assert.equal(h.style, 'dub'); assert.equal(h.swing, 57);
  const s = C.nextIdea({ ...o, style: 'house' }, was, 'style'); assert.equal(s.style, 'house'); assert.deepEqual(s.H, was.H); assert.deepEqual(s.figs, was.figs);
  const f = C.nextIdea({ ...o, figs: { 1: 'stab' } }, was, 'fig', 1); assert.deepEqual(f.figs, ['acid', 'stab', 'pad', 'drone']); assert.equal(f.style, 'dub');
  assert.notEqual(C.nextIdea({ ...o, kind: 'dark' }, was, 'harm').style, undefined);
});
test('v4.0.1 · Con uno o dos compases, la armonía pasa por la tónica', () => {
  for (const kind of C.KIND_IDS) for (let seed = 1; seed <= 40; seed++) for (const phrase of [1, 2]) assert.ok(C.songIdea({ kind, seed, scale: C.KINDS[kind].scales[0], root: 9, phrase }).H.includes(0), `${kind} ${seed} ${phrase}`);
  for (const style of ['chords', 'gate', 'arp']) for (let seed = 1; seed <= 60; seed++) assert.equal(C.makePattern({ style, seed, steps: 16 }).harm, '0');
  assert.ok(C.makePattern({ style: 'arp', seed: 4, steps: 32, harm: '0-5-2-6' }).harm.split('-').length <= 2, 'una de cuatro acordes no cabe en dos compases');
  assert.equal(C.makePattern({ style: 'arp', seed: 4, steps: 64, harm: '0-5-2-6' }).harm, '0-5-2-6');
});

