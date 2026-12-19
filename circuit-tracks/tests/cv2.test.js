// v4.3 · el compositor 2 (tema, oído crítico, secciones que crecen, corte antes del drop) y la octava de cada patrón.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../src/core/compose.js';
import { muArrange, MU_STRUCT_IDS } from '../src/core/struct.js';
import { songTimeline, songNotes, songRoadmap, usedSlots, MAX_SCENES } from '../src/core/song.js';
import { partMake, partsAuto, partsCompile, partsFail, partsOf, partsRemake, partsShift } from '../src/core/parts.js';
const off = new Set([2, 3]), J = JSON.stringify, O = (kind, seed, x = {}) => ({ kind, seed, root: seed % 12, scale: C.KINDS[kind].scales[seed % C.KINDS[kind].scales.length], steps: 16, tempo: 130, density: 0.5, ...x });
const hash = (x) => { let h = 2166136261; const s = J(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const plan = (f, secs, cut) => { const c = partsCompile(f, secs, { off }); return [c, songTimeline(secs, { off, steps: f.steps, ranges: c.ranges, stepsT: c.stepsT, cut })]; };
const each = (n, fn) => { for (const kind of C.KIND_IDS) for (let seed = 1; seed <= n; seed++) fn(O(kind, seed)); };

test('cv 1: las canciones de antes salen nota por nota igual', () => {
  const x = C.KIND_IDS.map((kind, i) => { const f = C.composeSong({ cv: 1, kind, seed: 100 + i, root: i % 12, scale: C.KINDS[kind].scales[0], steps: i % 4 ? 16 : 32 }); assert.ok(!f.cv && !f.idea.theme); return [f.tracks.map((t) => t.map((p) => p.notes)), f.ranges, f.figs, f.phrase]; });
  assert.equal(hash(x), GOLD);
});
test('tema: la melodía de otra sección comparte ritmo con la principal bastante más que antes', () => {
  const mel = new Set(['lead', 'hook', 'counter', 'stab', 'dub', 'chords', 'bells']), on = (p) => new Set(p.notes.map((e) => Math.floor(e.t) % 16)), jac = (a, b) => { let k = 0; for (const v of a) if (b.has(v)) k++; return k / Math.max(1, a.size + b.size - k); };
  const of = (cv) => { let s = 0, n = 0; each(24, (o) => { const q = { ...o, cv }, f = C.composeSong(q), a = partsAuto(q, f, muArrange(C.KINDS[o.kind].strat[0], o.seed), { amount: 2, off }); for (const p of partsOf(a.fam, 1)) if (mel.has(p.fig) && mel.has(f.figs[1])) { s += jac(on(p.pats[1]), on(f.tracks[1][1])); n++; } }); return s / n; };
  const now = of(2), was = of(1); assert.ok(now > was * 1.5 && now > 0.22, `${now.toFixed(3)} frente a ${was.toFixed(3)}`);
});
test('oído crítico: menos roces y menos notas pegadas al bajo, sin repetir canciones', () => {
  const of = (cv) => { let m = 0; const sig = new Set(); let n = 0; each(24, (o) => { const f = C.composeSong({ ...o, cv }); let bad = 0, ov = 0; n++; sig.add(J(f.tracks[1].map((p) => p.notes))); for (let k = 1; k < 5; k++) for (const a of f.tracks[1][k].notes) for (const b of f.tracks[0][k].notes) { const q = Math.min(a.t + a.d, b.t + b.d) - Math.max(a.t, b.t); if (q < 0.4) continue; ov += q; if ([1, 6, 11].includes((((a.n - b.n) % 12) + 12) % 12)) bad += q; } if (ov) m += bad / ov; }); return [m / n, sig.size / n]; };
  const [now, v] = of(2), [was] = of(1); assert.ok(now < was * 0.7, `${now.toFixed(3)} frente a ${was.toFixed(3)}`); assert.ok(v > 0.97, `distintas: ${v}`);
});
test('las secciones largas se desarrollan: se parten, duran lo mismo y dos seguidas no son iguales', () => {
  let split = 0; for (const id of MU_STRUCT_IDS) for (let seed = 1; seed <= 12; seed++) {
    const a = muArrange(id, seed), b = muArrange(id, seed, { grow: true }), bars = (x) => x.reduce((n, y) => n + y.bars, 0); assert.equal(bars(a), bars(b)); if (b.length > a.length) split++;
    b.forEach((x, i) => { if (i && b[i - 1].id === x.id && a.every((y) => y.id !== x.id || y.bars >= 16)) assert.notEqual(b[i - 1].mix, x.mix, `${id} ${seed}: ${x.id}`); });
    const f = C.composeSong(O('melodic', seed)), [, tl] = plan(f, b); assert.ok(tl.scenes.length <= MAX_SCENES && !tl.cut.length && !tl.changed.length, `${id} ${seed}`);
  }
  assert.ok(split > 80, `${split}`);
});
test('corte antes del drop: un compás aparte, dentro de las 16 escenas y con lo que se pide', () => {
  let n = 0, with1 = 0; each(8, (o) => {
    const f = C.composeSong(o), a = partsAuto(o, f, muArrange(C.KINDS[o.kind].strat[0], o.seed, { grow: true }), { amount: 1, off }); assert.ok(['silence', 'fill', 'hook', 'bass'].includes(f.idea.cut));
    const [c, base] = plan(a.fam, a.sections); assert.equal(partsFail(c), 0); n++;
    for (const cut of ['silence', 'fill', 'hook', 'bass']) {
      const [, tl] = plan(a.fam, a.sections, cut), gaps = tl.scenes.filter((x) => x.gap), ev = songNotes(c, tl), was = songNotes(c, base); if (cut === 'silence' && gaps.length) with1++;
      assert.equal(tl.bars, base.bars); assert.ok(tl.scenes.length <= MAX_SCENES); assert.ok(tl.scenes.every((x, i) => x.start === (i ? tl.scenes[i - 1].start + tl.scenes[i - 1].bars : 0)));
      for (const g of gaps) {
        assert.equal(g.bars, 1); const z = [g.start * 16, g.start * 16 + 16], on = new Set(ev.filter((e) => e.t >= z[0] && e.t < z[1]).map((e) => e.track)), ok = { silence: [], fill: [5, 7], hook: [1], bass: [0] }[cut];
        assert.ok([...on].every((t) => ok.includes(t)), `${cut}: ${[...on]}`); const x = tl.sections.find((y) => y.index === g.sec); assert.equal(g.start + 1, x.start + x.bars, 'al final de la subida');
        for (const tr of g.tracks) if (tr.key === 'gap') assert.ok(usedSlots(tl).includes(tr.from));
      }
      const out = (l) => l.filter((e) => !gaps.some((g) => e.t >= g.start * 16 && e.t < g.start * 16 + 16)).map((e) => [e.t, e.n, e.track]); assert.deepEqual(out(ev), out(was)); // lo demás, igual
      assert.equal(songRoadmap(f, tl, 130).filter((r) => r.gap).length, gaps.length);
    }
  });
  assert.ok(with1 / n > 0.65, `${with1} de ${n}`);
  const f = C.composeSong(O('peak', 2)), secs = muArrange('peak', 2); assert.ok(!plan(f, secs)[1].scenes.some((x) => x.gap), 'sin pedirlo, no hay corte');
  assert.ok(!songTimeline(secs, { off: new Set(), ranges: f.ranges, cut: 'fill' }).scenes.some((x) => x.gap), 'sin pista de reloj no se puede');
});
test('octava: la figura va al registro del patch y nada se sale de las notas MIDI', () => {
  for (let root = 0; root < 12; root++) for (const eng of [0, -12, -24, -36, 12]) { const hz = C.muTonic('offbeat', root, eng) + 12 * C.muOctave('offbeat', root, eng); assert.ok(hz >= 28 && hz <= 39, `${root} ${eng}: ${hz}`); const l = C.muTonic('lead', root, eng) + 12 * C.muOctave('lead', root, eng); assert.ok(Math.abs(l - C.muHome('lead')) <= 6); }
  assert.deepEqual(C.muShift([{ n: 36 }, { n: 48 }], -1).map((e) => e.n), [24, 36]); assert.deepEqual(C.muShift([{ n: 5 }], -1).map((e) => e.n), [5]); assert.deepEqual(C.muShift([{ n: 100 }, { n: 110 }], 3).map((e) => e.n), [112, 122]);
});
test('octava: cada figura se mueve entera, la de una sección también, y sigue al cambiar de notas', () => {
  const o = O('melodic', 5), fam = C.composeSong(o), P = { ...partMake(o, fam, 1, { id: 'C', fig: 'arp' }), oct: 1 }, secs = [{ id: 'intro', bars: 8, mix: '-g--g-g-', energy: 0.3, alt: { 1: 'C' } }, { id: 'drop', bars: 16, mix: 'gg--gggg', energy: 1 }], f2 = { ...fam, parts: { 1: [P] } };
  const c = partsCompile(f2, secs, { off }), x = partsShift(c, (t, p) => (t === 0 ? -1 : p ? p.oct : 0)), d = (t, w) => new Set(c.tracks[t].flatMap((p, k) => (c.who[t][k] === w ? p.notes.map((e, i) => x.tracks[t][k].notes[i].n - e.n) : [])));
  assert.deepEqual([...d(0, 0)], [-12]); assert.deepEqual([...d(1, 1)], [12]); assert.deepEqual([...d(1, 0)], [0]); assert.deepEqual(x.tracks.slice(4), c.tracks.slice(4));
  const o2 = { ...o, root: 2 }, up = C.composeSong({ ...o2, idea: fam.idea, prev: f2 }); assert.equal(partsRemake(o2, f2, up, {}).parts[1][0].oct, 1);
});
const GOLD = 2222233629;
