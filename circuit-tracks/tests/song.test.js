import { test } from 'node:test';
import assert from 'node:assert/strict';
import { songFamily, arrange, songTimeline, songNotes, slotEvents, usedSlots, songToMidi, songRoadmap, mixEnergy, STRATEGY_IDS, SONG_TRACKS } from '../src/core/song.js';
import { SCALES, DRUM_NOTES, readMidiNotes } from '../src/core/patterns.js';

test('Canción: candado, tipos y pistas sueltas', () => {
  const a = songFamily({ seed: 4, kind: 'dark', root: 2, scale: 'phrygian' });
  assert.equal(a.tracks.length, 8); assert.ok(a.ranges.length === 8 && a.roles.length === 8 && a.figs.length === 8);
  assert.notDeepEqual(songFamily({ seed: 5 }).tracks[0], songFamily({ seed: 6 }).tracks[0]);
  const locked = songFamily({ seed: 9, root: 2, scale: 'phrygian', locked: new Set([0, 4]), prev: a });
  assert.deepEqual(locked.tracks[0], a.tracks[0]); assert.deepEqual(locked.tracks[4], a.tracks[4]); assert.deepEqual(locked.ranges[0], a.ranges[0]); assert.notDeepEqual(locked.tracks[1], a.tracks[1]);
});
test('Plan de escenas: lo que se oye aquí es lo que tocará Circuit Tracks (≤ 16 escenas, cada una suena una vez)', () => {
  const R = [null, songFamily({ kind: 'melodic', seed: 2 }).ranges, songFamily({ kind: 'hypnotic', seed: 2 }).ranges];
  for (const ranges of R) for (const id of STRATEGY_IDS) for (const steps of [16, 32]) for (const rs of [0, 1, 2, 3, 4]) for (const off of [new Set([3]), new Set([2, 3]), new Set()]) {
    const tl = songTimeline(arrange(id, 3, { reshuffle: rs }), { off, steps, ranges });
    assert.ok(tl.scenes.length <= 16 && tl.scenes.length > 0, `${id}/${steps}: ${tl.scenes.length} escenas`);
    let bar = 0;
    for (const sc of tl.scenes) {
      // regla del Circuit: una escena dura su cadena más larga (las pistas apagadas no cuentan salvo la de reloj)
      const chainBars = sc.tracks.filter((t) => t.key !== 'off').map((t) => (t.key === 'timer' ? t.to - t.from + 1 : ((t.to - t.from + 1) * steps) / 16));
      assert.equal(sc.bars, Math.max(...chainBars), `${id}/${steps}: la escena ${sc.n} no dura su cadena más larga`);
      assert.equal(sc.start, bar); bar += sc.bars;
      for (const t of sc.tracks) assert.ok(t.from <= t.to && t.to <= 7);
    }
    assert.equal(bar, tl.bars);
    if (rs === 0 && off.has(3) && steps === 16) assert.deepEqual(tl.changed, [], `${id}: la estrategia de serie cabe sin recortes`);
  }
  const tl = songTimeline(arrange('dj', 1), { off: new Set([2, 3]), steps: 16 });
  assert.equal(tl.timer, 3); assert.ok(tl.scenes.some((x) => x.of > 1), 'las secciones largas son escenas copiadas');
  assert.ok(tl.sections.every((s) => s.tracks[2].key === 'off' && s.tracks[3].key === 'timer'));
});
test('Canción: notas, patrones para grabar, hoja de ruta y .mid de tipo 1', () => {
  const fam = songFamily({ seed: 2, steps: 16 }), tl = songTimeline(arrange('peak', 2), { off: new Set([3]), ranges: fam.ranges });
  const notes = songNotes(fam, tl);
  assert.ok(notes.length > 500 && notes.every((e) => e.t < tl.bars * 16 && e.track !== 3));
  const slots = usedSlots(tl); assert.ok(!slots.includes(7) && slots.includes(1));
  const ev = slotEvents(fam, 1, { channels: [0, 1, 2, 3], drumChannel: 9, off: new Set([2, 3]) });
  assert.ok(ev.some((e) => e.ch === 9 && DRUM_NOTES.includes(e.n)) && ev.some((e) => e.ch === 0) && !ev.some((e) => e.ch === 2));
  const rm = songRoadmap(fam, tl, 128); assert.equal(rm.length, tl.scenes.length); assert.equal(rm[0].chains.length, 8); assert.ok(rm.some((r) => r.same) && rm.every((r) => r.chains[3].endsWith('⏱')));
  const mid = songToMidi(fam, tl, { tempo: 128, off: new Set([3]) });
  assert.equal(String.fromCharCode(...mid.slice(0, 4)), 'MThd'); assert.equal(mid[9], 1); assert.equal(mid[11], 8, 'tempo + 7 pistas');
  // simulación independiente: cada escena una vez, cada pista da vueltas a su cadena desde el principio de la escena
  const ref = []; for (const sc of tl.scenes) sc.tracks.forEach((tr, t) => { if (tr.key === 'off' || tr.key === 'timer') return; const ch = []; for (let k = tr.from; k <= tr.to; k++) ch.push(fam.tracks[t][k]); for (let st = 0; st < sc.bars * 16; st++) { const p = ch[Math.floor(st / 16) % ch.length]; for (const e of p.notes) if (e.t === st % 16) ref.push(`${sc.start * 16 + st}:${t}:${e.n}`); } });
  assert.deepEqual(notes.map((e) => `${e.t}:${e.track}:${e.n}`).sort(), ref.sort());
  const drum = songToMidi(fam, tl, { drumMap: 'gm', off: new Set([0, 1, 2, 3, 5, 6, 7]) });
  const r = readMidiNotes(drum); assert.ok(r.notes.length > 0 && r.notes.every((e) => e.n === 36), 'Drum 1 en la nota 36 del Drum Rack');
});

// ---------- repetición dentro de cada parte (v3.4, rehecha en la v4.0) ----------
test('Repetición: la batería hace A A A\' fill y A\' solo toca el último tiempo; los synths repiten su frase', () => {
  for (const steps of [16, 32]) for (let seed = 1; seed <= 12; seed++) {
    const f = songFamily({ seed, kind: 'hypnotic', phrase: 1, harm: '0', style: 'techno', steps }), key = (p) => p.notes.filter((e) => e.t < steps - 4).map((e) => `${e.t}:${e.n}:${e.v}`).sort().join();
    for (let t = 0; t < 2; t++) { assert.deepEqual(f.tracks[t][2].notes, f.tracks[t][1].notes, `${SONG_TRACKS[t].label}: con frase de un compás, los patrones 2 y 3 son iguales`); assert.deepEqual(f.tracks[t][3].notes, f.tracks[t][1].notes); }
    for (let t = 4; t < 8; t++) { if (f.phrase[t] !== 1) continue; assert.deepEqual(f.tracks[t][2], f.tracks[t][1], `${SONG_TRACKS[t].label}: patrones 2 y 3 iguales`); assert.equal(key(f.tracks[t][3]), key(f.tracks[t][1]), `${SONG_TRACKS[t].label}: A' solo cambia el último tiempo`); }
    assert.deepEqual(f.tracks[4][3], f.tracks[4][1], 'el bombo no cambia en A\'');
  }
});
test('Repetición: las escenas del medio no rematan; una frase de 4 compases suena siempre entera', () => {
  for (const steps of [16, 32]) {
    const f = songFamily({ kind: 'melodic', seed: 4, harm: '0-5-2-6', steps }), secs = arrange('peak', 3), tl = songTimeline(secs, { off: new Set([2, 3]), steps, ranges: f.ranges }), drop = tl.scenes.filter((x) => x.id === 'drop');
    assert.ok(drop.length >= 2, `drop en ${drop.length} escenas`); const K = (x, t) => `${x.tracks[t].from}-${x.tracks[t].to}`;
    assert.ok(drop.slice(0, -1).every((x) => K(x, 4) === '1-2') && K(drop[drop.length - 1], 4) === '1-4', drop.map((x) => K(x, 4)).join(' '));
    assert.ok(drop.every((x) => (x.tracks[1].to - x.tracks[1].from + 1) * (steps / 16) >= 4), 'Synth 2 recorre los cuatro acordes');
    assert.ok(drop.slice(1, -1).every((x) => x.same === drop[0].n) && drop[drop.length - 1].same == null && drop[drop.length - 1].end);
    const tl2 = songTimeline(secs, { off: new Set(), steps, ranges: f.ranges }); assert.equal(tl2.timer, null); // sin pista libre no hay reloj
    assert.ok(tl2.scenes.every((x) => x.bars === Math.max(...x.tracks.filter((y) => y.key !== 'off').map((y) => y.bars))));
  }
});
test('Estructuras: 12, con su tensión antes de los drops; «Otra estructura» cambia algo y a mano se puede todo', () => {
  assert.equal(STRATEGY_IDS.length, 12);
  for (const id of STRATEGY_IDS) {
    const a = arrange(id); assert.ok(a.every((x) => x.mix.length === 8 && [4, 8, 16, 24, 32].includes(x.bars) && /^[-lghafbk]{8}$/.test(x.mix)), id);
    const alt = new Set([1, 2, 3, 4, 5, 6].map((r) => JSON.stringify(arrange(id, 1, { reshuffle: r })))); assert.ok(alt.size >= 4 && !alt.has(JSON.stringify(a)), `${id}: ${alt.size} variantes`);
  }
  assert.ok(mixEnergy('gggggggg') > 0.9 && mixEnergy('-g------') < 0.3 && mixEnergy('----g-l-') < mixEnergy('g---g-gg'));
  const tl = songTimeline([{ id: 'groove', bars: 4, mix: 'gg--gggg', energy: 1 }], { off: new Set([2, 3]), steps: 32 }); assert.equal(tl.bars, 4, 'una sección corta no se alarga aunque la cadena sea larga');
});
test('v4.0.1 · Candado: si cambian la tónica o la escala, la pista conservada se va con la canción', () => {
  const pcs = (tr) => new Set(tr.flatMap((p) => p.notes.map((e) => e.n % 12)));
  for (const [root, scale] of [[2, 'minor'], [9, 'phrygian'], [4, 'dorian']]) for (let seed = 1; seed <= 12; seed++) {
    const a = songFamily({ seed, kind: 'dark', root: 9, scale: 'minor' }), b = songFamily({ seed, kind: 'dark', root, scale, locked: new Set([0, 1, 4]), prev: a });
    for (const t of [0, 1]) { for (const n of pcs(b.tracks[t])) assert.ok(SCALES[scale].iv.includes((((n - root) % 12) + 12) % 12), `semilla ${seed}: nota ${n} fuera de ${scale} en ${root}`); assert.equal(b.tracks[t][1].root, root); }
    assert.deepEqual(b.tracks[0].map((p) => p.notes.map((e) => e.t)), a.tracks[0].map((p) => p.notes.map((e) => e.t)), 'el ritmo no cambia');
    assert.deepEqual(b.tracks[4], a.tracks[4], 'la batería no se toca');
  }
});
test('v4.0.1 · .mid con swing: las notas de los pasos que se retrasan no se quedan sin duración ni pisan a la siguiente', () => {
  const fam = songFamily({ kind: 'house', seed: 3 }), tl = songTimeline(arrange('dj', 1), { off: new Set([2, 3]), ranges: fam.ranges }), off = new Set([2, 3, 4, 5, 6, 7]);
  const read = (swing) => readMidiNotes(songToMidi(fam, tl, { swing, off })).notes, flat = read(50), sw = read(66);
  assert.equal(sw.length, flat.length);
  sw.forEach((e, i) => assert.ok(e.len >= flat[i].len * 0.62 - 1, `nota ${i}: ${flat[i].len} → ${e.len}`));
  // en el mismo orden temporal: lo que acababa donde empieza otra nota sigue acabando ahí
  const ends = new Set(sw.map((e) => e.tick)); let joined = 0; flat.forEach((e, i) => { if (flat.some((x) => x.tick === e.tick + e.len)) { joined++; assert.ok(ends.has(sw[i].tick + sw[i].len), `nota ${i}`); } });
  assert.ok(joined > 10, `${joined} notas ligadas`);
});
