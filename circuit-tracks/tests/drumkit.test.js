// v4.1.1 · El sonido de cada carril de batería: reparto de fábrica, nombres del pack y elección automática.
import test from 'node:test'; import assert from 'node:assert/strict';
import { drumPadKind, drumPadName, drumFit, drumAutoPicks, drumNamed } from '../src/core/drumkit.js';
import { CircuitSession } from '../src/core/midi.js';
const none = new Array(64).fill(null), kit = (f) => Array.from({ length: 64 }, (_, i) => { const n = f(i); return n ? { name: n } : null; });
test('De fábrica cada página es un kit: 1–2 bombos, 3–4 cajas, 5–8 charles, 9–12 percusión', () => {
  for (const p of [0, 16, 32, 48]) assert.deepEqual([0, 2, 4, 6, 8, 12].map((i) => drumPadKind(p + i)), ['kick', 'snare', 'hat', 'ohat', 'perc', 'mel']);
  assert.equal(drumPadName(16), 'Bombo 1'); assert.equal(drumPadName(19), 'Caja 2'); assert.equal(drumPadName(11), 'Percusión 4');
});
test('Sin samples en el pack, Drum 2 propone cajas y nunca bombos (antes, del 17 al 32)', () => {
  const fit = none.map((_, i) => i).filter((i) => drumFit('solo', 1, none, i));
  assert.deepEqual(fit, [2, 3, 18, 19, 34, 35, 50, 51]);
});
test('Con nombres manda el nombre; con «01», «02»…, el reparto de fábrica', () => {
  const pages = kit((i) => ['Kick', 'Snare', 'HH Closed', 'Perc'][Math.floor(i / 16)] + ' ' + (i % 16 + 1)), nums = kit((i) => String(i + 1).padStart(2, '0'));
  assert.ok(drumNamed(pages) && !drumNamed(nums));
  assert.ok(drumFit('solo', 1, pages, 16) && !drumFit('solo', 1, pages, 2)); assert.ok(drumFit('solo', 1, nums, 2) && !drumFit('solo', 1, nums, 16));
});
test('Con Circuit Rhythm: la percusión extra no cae en el bombo ni repite sample, con cualquier pack', () => {
  const packs = [none, kit((i) => String(i + 1)), kit((i) => ['Kick', 'Snare', 'HH Closed', 'Perc'][Math.floor(i / 16)] + ' ' + (i % 16 + 1)), kit((i) => (i % 16 < 2 ? 'Kick' : i % 16 < 4 ? 'Clap' : i % 16 < 8 ? 'Noise' : 'Stab') + ' ' + i), kit((i) => (i < 6 ? 'x' + i : null))];
  for (const s of packs) { const d = drumAutoPicks('duo', s), any = s.some(Boolean); assert.equal(new Set(d).size, 4); for (const i of d) { if (any) assert.ok(s[i]); assert.ok(!(drumNamed(s) ? /kick/i.test(s[i].name) : drumPadKind(i) === 'kick'), `${i} ${s[i]?.name}`); } }
});
test('La sesión avisa de lo que se elige en el equipo: sample (CC), pad (nota) y patch (Program Change)', () => {
  const got = [], s = new CircuitSession({ send() {} }, null); s.onDevice = (...a) => got.push(a);
  for (const m of [[0xB9, 18, 2], [0x99, 62, 100], [0x99, 62, 0], [0x89, 62, 0], [0xC0, 5]]) s.onMessage(m, 0);
  assert.deepEqual(got.map((a) => a.slice(0, 3)), [[0xB0, 9, 18], [0x90, 9, 62], [0xC0, 0, 5]]);
});
