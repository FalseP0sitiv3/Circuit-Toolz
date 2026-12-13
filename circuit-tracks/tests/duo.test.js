// v3.20 · Canción a dúo (Rhythm + Tracks): motor común (tests/duo_checks.mjs) y proyecto .ncs de Circuit Tracks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as D from '../src/core/duo.js';
import { writeTracksProject, readTracksProject, CTN, ctnSettingsAt } from '../src/core/ctproject.js';
import { ncsUses } from '../src/core/ctpack.js';
import { DUO_CHECKS } from './duo_checks.mjs';

const ok = (c, m) => assert.ok(c, m);
const here = (p) => new URL(p, import.meta.url);

test('dúo · el motor y sus pruebas son el mismo archivo en las dos herramientas', () => {
  for (const [mine, other] of [['../src/core/duo.js', '../../circuit-rhythm/src/core/duo.js'], ['./duo_checks.mjs', '../../circuit-rhythm/tests/duo_checks.mjs']]) {
    if (!existsSync(here(other))) continue; // fuera del repositorio completo
    ok(readFileSync(here(mine), 'utf8') === readFileSync(here(other), 'utf8'), mine + ' distinto en Circuit Rhythm');
  }
});
for (const [name, fn] of DUO_CHECKS) test(name, () => fn(D, ok));

const TPL = new Uint8Array(readFileSync(here('../third_party/circuitgm/Empty.ncs')));
function duoTracksSong(st) {
  const fam = D.duoFamily(st), plan = D.duoPlan(st);
  return { fam, plan, song: { name: 'Dúo · DJ 3', tempo: st.tempo, swing: st.swing, root: st.root, scaleType: D.DUO_SCALE_IDS.indexOf(st.scale), steps: st.steps,
    patterns: Array.from({ length: 8 }, (_, t) => fam.lanes[8 + t]), lengths: (t) => (t === 3 ? 16 : st.steps),
    scenes: plan.scenes.map((sc) => ({ chains: sc.lanes.slice(8).map((x) => ({ from: x.from, to: x.to })) })), patchSlots: [5, 70], drumSamples: [12, 20, 33, 50], patches: [new Uint8Array(340).fill(65), null] } };
}

test('v3.20 · proyecto de Circuit Tracks: escenas, cadena y compases como el plan del dúo', () => {
  for (const steps of [16, 32]) for (const strategy of D.DUO_STRATEGY_IDS) {
    const st = D.duoState({ strategy, steps, root: 2, scale: 'dorian', tempo: 133, swing: 57, ext: 'pad' }), { plan, song } = duoTracksSong(st);
    const r = readTracksProject(writeTracksProject(TPL, song));
    ok(r && r.scenes.length === plan.scenes.length && r.scenes.every((s) => s.stored === 1), 'escenas guardadas');
    assert.deepEqual(r.sceneBars, plan.scenes.map((s) => s.bars), `misma duración que en Circuit Rhythm (${strategy} ${steps})`);
    ok(r.tempo === 133 && r.swing === 57 && r.root === 2 && r.scaleType === 2, 'tempo, swing, escala');
  }
});

test('v3.20 · proyecto de Circuit Tracks: notas, golpes, patches y samples donde los lee el equipo', () => {
  const st = D.duoState({ strategy: 'dj', steps: 32, root: 9, scale: 'minor', ext: 'pad' }), { fam, song } = duoTracksSong(st);
  const bytes = writeTracksProject(TPL, song), r = readTracksProject(bytes);
  ok(bytes.length === CTN.SIZE && String.fromCharCode(...bytes.subarray(0, 4)) === 'USER', '160 780 bytes, firma USER');
  ok(r.name === 'Duo   DJ 3', 'nombre en ASCII, sin tildes: ' + r.name);
  // bajo (Synth 1), patrón 2: notas y posiciones; se guardan como nota + 12 − tónica
  const mine = fam.lanes[D.DUO_L.bass][1].map((e) => [e.t, e.n]), got = r.pattern(0, 1).map((e) => [e.t, e.n]);
  assert.deepEqual(got, mine, 'bajo A');
  const o = 0x2e4 + 1 * 0xca8, first = fam.lanes[D.DUO_L.bass][1][0];
  ok(bytes[o + first.t * 28 + 4] === first.n + 12 - 9, 'nota guardada + 12 − tónica');
  // un pad de 32 pasos con notas de 16 o más: gate ligado y sigue 16 pasos después
  const pad = fam.lanes[D.DUO_L.ext].flat().some((e) => e.d > 16);
  if (pad) ok([0, 1, 2, 3, 4, 5, 6].some((p) => r.pattern(2, p).some((e) => e.tie)), 'notas largas ligadas');
  // percusión extra (Drum 1): golpes, velocidad y probabilidad; sin golpe, velocidad y máscara a 0
  assert.deepEqual(r.pattern(4, 1).map((e) => e.t), fam.lanes[D.DUO_L.low][1].map((e) => e.t), 'grave A');
  ok(r.pattern(4, 1).every((e) => e.mask === 1 && e.v > 0 && e.choice === 0xff), 'golpes con el sample de la pista');
  for (let d = 0; d < 4; d++) for (let p = 0; p < 8; p++) { const b = 0xcd74 + d * 0x3540 + p * 0x6a8; for (let i = 0; i < 32; i++) ok(!bytes[b + i] === !bytes[b + 96 + i], 'velocidad y máscara, las dos o ninguna'); }
  // rangos que valida Components en notas activas
  for (let t = 0; t < 4; t++) for (let p = 0; p < 8; p++) for (const e of r.pattern(t, p)) ok(e.n + 12 - 9 >= 1 && e.n + 12 - 9 <= 139 && e.gate >= 1 && e.gate <= 96 && e.v >= 1, 'rango de nota/gate');
  // MIDI 2 = reloj: 8 patrones vacíos de 16 pasos
  for (let p = 0; p < 8; p++) ok(r.pattern(3, p).length === 0 && r.settings(3, p).end === 15 && r.settings(3, p).rate === 3, 'reloj de 1 compás');
  ok(r.settings(0, 1).end === 31 && bytes[ctnSettingsAt(4, 0)] === 31, '32 pasos');
  // patches y samples: los usa ncsUses (aviso de slots cambiados en el pack)
  assert.deepEqual(r.patchSlots, [5, 70]); assert.deepEqual(r.drumSamples, [12, 20, 33, 50]);
  ok(bytes[CTN.TAIL + 24] === 65 && bytes[CTN.TAIL + 364] === TPL[CTN.TAIL + 364], 'copia del patch de Synth 1; Synth 2, la de la plantilla');
  const u = ncsUses(bytes); ok(u.patches.includes(5) && u.patches.includes(70) && u.samples.includes(12) && u.samples.includes(50), 'slots que usa');
  // lo demás de la plantilla, intacto (efectos, mezclador)
  ok(bytes.subarray(CTN.TAIL + 748, CTN.TAIL + 800).every((x, i) => x === TPL[CTN.TAIL + 748 + i]), 'efectos de la plantilla');
});
