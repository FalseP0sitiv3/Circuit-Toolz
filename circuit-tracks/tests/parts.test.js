// v4.2 · otra figura en cada sección: reparto en los 8 patrones, longitudes, armonía y cambios de canción.
import test from 'node:test'; import assert from 'node:assert/strict';
import { composeSong, laneIdeas, KIND_IDS, KINDS, FIGS } from '../src/core/compose.js';
import { muArrange, MU_STRUCT_IDS, muMixEnergy } from '../src/core/struct.js';
import { songTimeline, songNotes, usedSlots, slotEvents, songToMidi, MAX_SCENES } from '../src/core/song.js';
import { partMake, partsCompile, partsFail, partsAuto, partsPrune, partsRemake, partsCarry, partsRoom, partsOf, partAt, partKey, partFigs, partWhen, PART_IDS } from '../src/core/parts.js';
import { rng } from '../src/core/theory.js';
const off = new Set([2, 3]), O = (kind, seed, x = {}) => ({ kind, seed, root: 9, scale: KINDS[kind].scales[0], steps: 16, tempo: 130, density: 0.5, ...x });
const TL = (c, secs, o = off, steps = 16) => songTimeline(secs, { off: o, steps, ranges: c.ranges, stepsT: c.stepsT });
const sec = (id, bars, mix, alt) => ({ id, bars, mix, energy: muMixEnergy(mix), ...(alt ? { alt } : {}) });
const inSec = (ev, x, t) => ev.filter((e) => e.track === t && e.t >= x.start * 16 && e.t < (x.start + x.bars) * 16).map((e) => [e.t - x.start * 16, e.n, e.v]);

test('una canción sin cambios por sección va al equipo exactamente como antes', () => {
  for (const kind of KIND_IDS) for (const sid of ['dj', 'verse', 'tool']) {
    const o = O(kind, 3), fam = composeSong(o), secs = muArrange(sid, 3), c = partsCompile(fam, secs, { off });
    assert.deepEqual(c.tracks, fam.tracks); assert.deepEqual(c.ranges, fam.ranges); assert.deepEqual(c.stepsT, Array(8).fill(16)); assert.equal(partsFail(c), 0);
    assert.deepEqual(songNotes(c, TL(c, secs)), songNotes(fam, songTimeline(secs, { off, steps: 16, ranges: fam.ranges })));
  }
});

test('intro con un arpegio y estribillo con acordes: cada sección toca su figura entera y la principal no cambia', () => {
  const o = O('melodic', 5), fam = composeSong(o), C = partMake(o, fam, 1, { id: 'C', fig: 'poly' }), D = partMake(o, fam, 1, { id: 'D', fig: 'chords' });
  const secs = [sec('intro', 8, '-g--g-g-', { 1: 'C' }), sec('verse', 16, 'gg--gggg'), sec('chorus', 16, 'ga--gggg', { 1: 'D' }), sec('outro', 8, 'g---g-g-')];
  const f2 = { ...fam, parts: { 1: [C, D] } }, c = partsCompile(f2, secs, { off }), tl = TL(c, secs), ev = songNotes(c, tl);
  assert.equal(partsFail(c), 0); assert.ok(c.use[1].n <= 7);
  const want = (p, from, n) => Array.from({ length: n }, (_, i) => p.pats[from + i].notes.map((e) => [i * 16 + e.t, e.n, e.v])).flat().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const first = (x, bars) => inSec(ev, x, 1).filter((e) => e[0] < bars * 16);
  assert.deepEqual(first(tl.sections[0], C.phrase), want(C, 1, C.phrase));
  assert.deepEqual(first(tl.sections[2], 1), want(D, 5, 1)); // con la armonía del groove B
  assert.deepEqual(inSec(ev, tl.sections[1], 1), inSec(songNotes(fam, songTimeline(secs, { off, steps: 16, ranges: fam.ranges })), tl.sections[1], 1));
  assert.equal(inSec(ev, tl.sections[3], 1).length, 0);
});

test('si no cabe en 8 patrones de 16 pasos, esa pista pasa a 32 y suena igual; las demás no cambian', () => {
  const o = O('melodic', 2, { phrase: 4 }), fam = composeSong(o), secs = [sec('intro', 8, '-g--g-g-', { 1: 'C' }), sec('verse', 16, 'gg--gggg'), sec('drop2', 16, 'aa--ggaa')];
  const f2 = { ...fam, parts: { 1: [partMake(o, fam, 1, { id: 'C', fig: 'arp' })] } }, c = partsCompile(f2, secs, { off });
  assert.equal(c.stepsT[1], 32); assert.deepEqual(c.stepsT.filter((_, t) => t !== 1), Array(7).fill(16)); assert.ok(c.tracks[1].every((p) => p.steps === 32));
  const tl = TL(c, secs), a = songNotes(c, tl), b = songNotes(fam, songTimeline(secs, { off, steps: 16, ranges: fam.ranges }));
  for (const x of tl.sections.slice(1)) assert.deepEqual(inSec(a, x, 1), inSec(b, x, 1));
  const ev = slotEvents(c, 0, { channels: [0, 1, 2, 3], off }); assert.ok(ev.some((e) => e.ch === 1 && e.t >= 16) && ev.filter((e) => e.ch !== 1).every((e) => e.t < 16));
  assert.ok(songToMidi(c, tl, { off }).length > 1000);
});

test('lo que no cabe se sabe y suena con la figura principal', () => {
  const o = O('melodic', 2, { phrase: 4 }), fam = composeSong(o), figs = ['arp', 'chords', 'lead', 'poly', 'stab'], parts = figs.map((fig, i) => partMake(o, fam, 1, { id: PART_IDS[i], fig }));
  const secs = [sec('verse', 16, 'gg--gggg'), ...figs.map((_, i) => sec('groove', 8, 'gg--gggg', { 1: PART_IDS[i] })), sec('outro', 8, 'g---g-g-')], c = partsCompile({ ...fam, parts: { 1: parts } }, secs, { off });
  assert.ok(partsFail(c) > 0 && c.use[1].fail.length < figs.length); const bad = secs.findIndex((x) => c.use[1].fail.includes(x.alt?.[1])), tl = TL(c, secs);
  assert.deepEqual(inSec(songNotes(c, tl), tl.sections[bad], 1).slice(0, 8), inSec(songNotes(c, tl), tl.sections[0], 1).slice(0, 8));
});

test('hacer sitio: cabe sin tocar la sección elegida, y solo se cambia lo necesario', () => {
  const o = O('melodic', 2, { phrase: 4 }), fam = composeSong(o), mk = (id, fig) => partMake(o, fam, 1, { id, fig });
  const secs = [sec('intro', 8, '-g--g-g-', { 1: 'D' }), sec('verse', 16, 'gl--gggg'), sec('drop', 16, 'ga--gggg'), sec('break', 8, '-g------', { 1: 'C' }), sec('groove', 16, 'gg--gggg'), sec('outro', 8, 'g---g-g-')], f2 = { ...fam, parts: { 1: [mk('C', 'arp'), mk('D', 'lead')] } };
  const c = partsCompile(f2, secs, { off }); assert.equal(partsFail(c), 1); assert.ok(c.use[1].want > 7);
  const r = partsRoom(f2, secs, 1, { keep: new Set([0]), off }); assert.ok(r && r.did.length); assert.equal(partsFail(partsCompile(r.fam, r.sections, { off })), 0); assert.deepEqual(r.sections[0], secs[0]); assert.ok(r.did.every((x) => x.i !== 0)); assert.deepEqual(r.did, [{ i: 1, to: 'g' }]);
  assert.equal(partsRoom(f2, secs, 1, { keep: new Set([0, 1, 2, 3, 4, 5]), off }), null);
});

test('cambios automáticos: caben siempre, no cambian los compases y dejan la principal en algún sitio', () => {
  let shared = 0, total = 0;
  for (const kind of KIND_IDS) for (const sid of MU_STRUCT_IDS) for (const amount of [0, 1, 2]) {
    const o = O(kind, 7), fam = composeSong(o), secs = muArrange(sid, 7), a = partsAuto(o, fam, secs, { amount, off }), c = partsCompile(a.fam, a.sections, { off }), tl = TL(c, a.sections);
    if (!amount) { assert.equal(a.fam, fam); assert.equal(a.sections, secs); continue; }
    assert.equal(partsFail(c), 0, `${kind} ${sid}`); assert.ok(partsOf(a.fam, 1).length >= 1, `${kind} ${sid}: sin cambios`);
    assert.equal(tl.bars, TL({ ranges: fam.ranges }, secs).bars); assert.ok(tl.scenes.length <= MAX_SCENES);
    for (const t of Object.keys(a.fam.parts)) { assert.ok(a.sections.some((x) => '-b'.includes(x.mix[t]) === false && !partAt(x, +t)), 'la principal suena'); for (const p of a.fam.parts[t]) { assert.notEqual(p.fig, fam.figs[t]); assert.ok(a.sections.some((x) => x.alt?.[t] === p.id)); total++; if (+t === 1 && FIGS[p.fig].group === FIGS[fam.figs[1]].group) shared++; } }
    for (const sc of tl.scenes) sc.tracks.forEach((x) => assert.ok(x.from >= 0 && x.to <= 7 && x.from <= x.to));
    for (const k of usedSlots(tl)) assert.ok(k <= 7);
    for (let t = 0; t < 8; t++) if (!off.has(t) && a.sections.some((x) => x.mix[t] === '-')) assert.equal(c.tracks[t][7].notes.length, 0, 'el patrón 8 es el silencio');
  }
  assert.ok(shared < total * 0.45, 'las partes contrastan con la principal');
});

test('las figuras de cada momento: arpegios y percusión al principio, acordes y pads en los breaks, melodías en lo alto', () => {
  const o = O('melodic', 1), seen = { intro: new Set(), break: new Set(), drop: new Set() };
  for (let i = 0; i < 60; i++) for (const id of Object.keys(seen)) seen[id].add(partFigs(o, 1, sec(id, 8, 'gg--gggg'), ['hook'], rng(i))[0]);
  assert.ok(seen.intro.has('poly') && !seen.intro.has('chords')); assert.ok(seen.break.has('pad') && seen.break.has('chords') && !seen.break.has('gate')); assert.ok(seen.drop.has('lead') && !seen.drop.has('pad'));
  assert.equal(partWhen({ id: 'chorus' }), 'peak'); assert.equal(partWhen({ id: 'build' }), null); assert.ok(!partFigs(o, 0, sec('drop', 8, 'gg--gggg')).some((f) => FIGS[f].group !== 'bass'));
});

test('quitar, conservar y volver a componer', () => {
  const o = O('melodic', 5), fam = composeSong(o), parts = { 1: [partMake(o, fam, 1, { id: 'C', fig: 'poly' }), partMake(o, fam, 1, { id: 'D', fig: 'pad' })] }, secs = [sec('intro', 8, '-g--g-g-', { 1: 'C' }), sec('break', 8, '-g------', { 1: 'C' }), sec('drop', 16, 'gg--gggg')];
  const p = partsPrune({ ...fam, parts }, [...secs, sec('outro', 8, 'g---g---', { 1: 'C', 6: 'Z' })]); assert.deepEqual(p.fam.parts[1].map((x) => x.id), ['C']); assert.equal(p.sections[3].alt, undefined);
  assert.equal(partsPrune({ ...fam, parts }, secs.map(({ alt, ...x }) => x)).fam.parts, undefined);
  const f1 = p.fam, o2 = { ...o, root: 2 }, up = composeSong({ ...o2, idea: fam.idea, prev: f1 }), m = partsRemake(o2, f1, up, {}); assert.equal(m.parts[1][0].fig, 'poly'); assert.notDeepEqual(m.parts[1][0].pats, f1.parts[1][0].pats);
  const lock = partsRemake(o2, f1, up, { locked: new Set([1]) }).parts[1][0], d = new Set(lock.pats[1].notes.map((e, i) => ((e.n - f1.parts[1][0].pats[1].notes[i].n) % 12 + 12) % 12)); assert.deepEqual([...d], [5]); assert.deepEqual(lock.pats[1].notes.map((e) => e.t), f1.parts[1][0].pats[1].notes.map((e) => e.t));
  const other = composeSong(O('melodic', 5, { figs: { 1: 'poly' } })), fresh = partsRemake(O('melodic', 5, { figs: { 1: 'poly' } }), f1, other, { fresh: true, sections: secs }); assert.notEqual(fresh.parts[1][0].fig, 'poly');
  assert.equal(partsRemake(o, f1, fam, { only: new Set([0]) }).parts[1][0], f1.parts[1][0]);
  const now = partsCarry(secs, [sec('intro2', 8, 'gg--g-g-'), sec('break', 16, '-g------'), sec('drop', 16, 'gg--gggg'), sec('build', 4, '-b--bbbb'), sec('bridge', 8, '--------')]); assert.deepEqual(now.map((x) => x.alt?.[1] || ''), ['C', 'C', '', '', '']);
});

test('batería: los remates y las subidas son los de la canción; una pista que no calla nunca usa los 8', () => {
  const o = O('house', 4), fam = composeSong(o), C = partMake(o, fam, 7, { id: 'C', fig: 'minimal' }), secs = [sec('groove', 16, 'gg--gggg', { 7: 'C' }), sec('build', 4, '-b--bbbb', { 7: 'C' }), sec('drop', 16, 'gg--gggf', { 7: 'C' }), sec('drop', 16, 'gg--ggga')];
  assert.equal(partKey(secs[0], 7), 'C:g'); assert.equal(partKey(secs[1], 7), null); assert.equal(partKey(secs[2], 7), null);
  const c = partsCompile({ ...fam, parts: { 7: [C] } }, secs, { off }); assert.equal(c.use[7].cap, 8); assert.equal(partsFail(c), 0);
});

test('una idea puesta en una sección suena como en su tarjeta, y las canciones de antes también admiten figuras', () => {
  const o = O('melodic', 5), fam = composeSong(o);
  for (const t of [0, 1, 6]) for (const x of laneIdeas({ ...o, locked: null, prev: null }, fam, t, { n: 4 })) assert.deepEqual(partMake(o, fam, t, { id: 'C', fig: x.fig, seed: x.seed }).pats.slice(1, 3).map((p) => p.notes), x.pats.map((p) => p.notes));
  const { ranges, roles, phrase, names, idea, ...bare } = fam, secs = [sec('intro', 8, '-g--g-g-', { 1: 'C' }), sec('drop', 16, 'gg--gggg')], c = partsCompile({ ...bare, parts: { 1: [partMake(o, bare, 1, { id: 'C', fig: 'arp' })] } }, secs, { off });
  assert.equal(partsFail(c), 0); const tl = TL(c, secs), ev = songNotes(c, tl); assert.ok(inSec(ev, tl.sections[0], 1).length && inSec(ev, tl.sections[1], 1).length);
});

test('canciones de 32 pasos: también caben, sin salir de 8', () => {
  for (const seed of [1, 2, 3]) { const o = O('melodic', seed, { steps: 32 }), fam = composeSong(o), a = partsAuto(o, fam, muArrange('dj', seed), { amount: 2, off }), c = partsCompile(a.fam, a.sections, { off }); assert.equal(partsFail(c), 0); assert.ok(c.stepsT.every((n) => n === 32)); assert.ok(songNotes(c, TL(c, a.sections, off, 32)).length > 500); }
});
