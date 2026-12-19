// v4.1 · Movimiento del filtro y las macros por secciones, probabilidad por paso, y los archivos comunes a las dos herramientas
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { inflateRawSync } from 'node:zlib';
import { MU_STRUCTS, MU_UP, MU_LOW, muArrange, muSweep, muLift, muCurve } from '../src/core/struct.js';
import { songFamily, songTimeline, songToMidi, songNotes } from '../src/core/song.js';
import { toggleDrum, PROBS, probText, generateDrums } from '../src/core/patterns.js';
import { CTN, ctnAutoAt, writeTracksProject, readTracksProject } from '../src/core/ctproject.js';
const tlOf = (id) => songTimeline(muArrange(id, 1), { steps: 16 });

test('v4.1 · los archivos comunes son los mismos en las dos herramientas', () => {
  for (const f of ['src/core/theory.js', 'src/core/compose.js', 'src/core/struct.js', 'src/core/duo.js', 'tests/duo_checks.mjs']) {
    const a = fs.readFileSync(new URL('../' + f, import.meta.url)), b = new URL('../../circuit-rhythm/' + f, import.meta.url);
    if (fs.existsSync(new URL('../../circuit-rhythm/', import.meta.url))) assert.ok(a.equals(fs.readFileSync(b)), f);
  }
});

test('v4.1 · el filtro general solo se mueve en subidas y breaks, y vuelve a abrirse en el drop', () => {
  for (const id of Object.keys(MU_STRUCTS)) {
    const { sections: S } = tlOf(id), end = (S.at(-1).start + S.at(-1).bars) * 16;
    for (let k = 0; k < end; k++) {
      const v = muSweep(S, k, 1), sec = S.find((x) => k >= x.start * 16 && k < (x.start + x.bars) * 16);
      assert.ok(Number.isInteger(v) && v >= 28 && v <= 108, `${id} ${k}: ${v}`);
      if (!MU_UP.has(sec.id) && !MU_LOW.has(sec.id)) assert.equal(v, 64, `${id}: en «${sec.id}» está abierto`);
      else if (MU_UP.has(sec.id)) assert.ok(v >= 64); else assert.ok(v <= 64);
      const l = muLift(S, k); assert.ok(l >= -1 && l <= 0.5001, `${id} ${k}: ${l}`);
    }
    assert.equal(muSweep(S, 40, 0), 64, 'a 0 no se mueve');
  }
  const { sections: S } = tlOf('dj'), b = S.findIndex((x) => x.id === 'build'), d = S[b + 1];
  assert.ok(muSweep(S, d.start * 16 - 1, 0.6) > 80, 'al final de la subida faltan graves'); assert.equal(muSweep(S, d.start * 16, 0.6), 64, 'y el drop entra entero');
});

test('v4.1 · una curva da su valor al empezar un trozo y después solo los cambios', () => {
  const f = (k) => (k < 10 ? 64 : 70); assert.deepEqual(muCurve(f, 4, 20), [{ s: 4, v: 64 }, { s: 10, v: 70 }]); assert.deepEqual(muCurve(f, 12, 20), [{ s: 12, v: 70 }]);
});

test('v4.1 · .mid con el movimiento: los CC van en su pista y el general en la suya', () => {
  const fam = songFamily({ seed: 3 }), tl = tlOf('dj'), S = tl.sections, end = tl.bars * 16;
  const pts = muCurve((k) => muSweep(S, k, 0.6), 0, end), mid = songToMidi(fam, tl, { cc: [{ t: null, ch: 15, num: 74, pts }, { t: 0, ch: 0, num: 82, pts: [{ s: 0, v: 30 }, { s: 64, v: 90 }] }] });
  let n = 0, m = 0; for (let i = 0; i + 2 < mid.length; i++) { if (mid[i] === 0xbf && mid[i + 1] === 74) n++; if (mid[i] === 0xb0 && mid[i + 1] === 82) m++; }
  assert.equal(n, pts.length); assert.equal(m, 2);
  const plain = songToMidi(fam, tl); assert.ok(plain.length < mid.length);
});

test('v4.1 · proyecto: cada patrón lleva la posición de la macro en todos sus pasos, y nada más', () => {
  const tpl = new Uint8Array(CTN.SIZE), src = fs.readFileSync(new URL('../build.mjs', import.meta.url), 'utf8'), path = (src.match(/third_party\/[^'"]+\.ncs/) || [])[0];
  const base = path ? new Uint8Array(fs.readFileSync(new URL('../' + path, import.meta.url))) : tpl, pats = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => [{ t: 0, n: 48, d: 1, v: 100, p: 3 }]));
  const song = { name: 'X', tempo: 128, swing: 50, root: 0, scale: 'minor', patterns: pats, scenes: [{ chains: Array.from({ length: 8 }, () => ({ from: 0, to: 1 })) }], patchSlots: [0, 1], patches: [null, null], drumSamples: [0, 1, 2, 3], lengths: () => 16 };
  const a = writeTracksProject(base, song), b = writeTracksProject(base, { ...song, moves: [{ t: 1, lane: 4, values: [10, 20, 30, 40, 50, 60, 70, 80] }] });
  const diff = []; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff.push(i); assert.equal(diff.length, 8 * 16, 'un dato por paso');
  for (let p = 0; p < 8; p++) for (let s = 0; s < 16; s++) assert.equal(b[ctnAutoAt(1, p, 4) + s * 6], (p + 1) * 10);
  const r = readTracksProject(b); assert.equal(r.auto(1, 2, 4)[0], 30); assert.equal(r.auto(1, 2, 4)[1], 0xff); assert.equal(r.auto(0, 2, 4)[0], 0xff);
});

test('v4.1 · probabilidad por paso: Ctrl+clic da la vuelta a 100 / 75 / 50 / 25 % y llega a la canción', () => {
  let pat = generateDrums({ seed: 1, steps: 16 }); const lane = 0, hit = { t: 0 };
  assert.deepEqual(PROBS.map(probText), ['', '75 %', '50 %', '25 %']);
  const t = hit.t, at = (q) => JSON.stringify(q).match(/"p":(\d)/g) || []; const n0 = at(pat).length;
  pat = toggleDrum(pat, lane, t, { prob: true }) || pat; assert.equal(at(pat).length, n0 + 1);
  const fam = songFamily({ seed: 3 }); fam.tracks[4][1].notes[0].p = 3; fam.tracks[4][2].notes[0].p = 3;
  const tl = tlOf('dj'), ns = songNotes(fam, tl); assert.ok(ns.some((x) => x.p === 3), 'las notas de la canción llevan su probabilidad');
});
