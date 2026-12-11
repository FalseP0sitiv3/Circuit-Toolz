// v3.19 · Pack de Components (.circuittrackspack): escribir, leer, abrir como pack, samples y proyectos (SINTÉTICO).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CTP, ctpName, ctpSampleName, wavInfo, ctpWavOk, wav16, ditherTo16, ctpTrim, ncsUses, ctpChanges, ctpTotals, readCtPack, writeCtPack, ctpAssign } from '../src/core/ctpack.js';
import { readZip, writeZip } from '../src/core/zip.js';
import { Library, MemoryStore } from '../src/core/library.js';
import { initPayload, syx } from './fixtures.js';

const tone = (sec, rate = 48000, f = 110) => { const n = Math.round(sec * rate), x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = 0.5 * Math.sin((2 * Math.PI * f * i) / rate); return x; };
const wav48 = (sec, f) => wav16(ditherTo16(tone(sec, 48000, f), 3));
// WAV estéreo a 44,1 kHz y 24 bit: lo que el navegador tendría que convertir
function wav441st(sec) {
  const n = Math.round(sec * 44100), out = new Uint8Array(44 + n * 6), v = new DataView(out.buffer), put = (o, s) => { for (let i = 0; i < 4; i++) out[o + i] = s.charCodeAt(i); };
  put(0, 'RIFF'); v.setUint32(4, 36 + n * 6, true); put(8, 'WAVE'); put(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, 44100, true); v.setUint32(28, 44100 * 6, true); v.setUint16(32, 6, true); v.setUint16(34, 24, true); put(36, 'data'); v.setUint32(40, n * 6, true);
  return out;
}
// Conversor falso (en el navegador lo hace OfflineAudioContext): silencio de la misma duración a 48 kHz mono.
const fakeConvert = async (u8) => { const w = wavInfo(u8); if (!w) throw new Error('no'); return wav16(new Int16Array(Math.round(w.sec * 48000))); };
// Proyecto sintético: patch 5 en Synth 1 y 9 en Synth 2, samples por defecto 0, 2, 4, 8 y el 20 en un paso de Drum 2
function ncs(name, { s1 = 5, s2 = 9, drums = [0, 2, 4, 8], step = 20 } = {}) {
  const d = new Uint8Array(CTP.NCS_SIZE); d.set([0x55, 0x53, 0x45, 0x52], 0); for (let i = 16; i < 48; i++) d[i] = 0x20; d.set(new TextEncoder().encode(name), 16); d[0x34] = 124;
  d[0xCD64] = s1; d[0xCD6C] = s2; d.set(drums, 0x1A278);
  for (let t = 0; t < 4; t++) for (let p = 0; p < 8; p++) d.fill(0xFF, 0xCD74 + t * 0x3540 + p * 0x6A8 + 0x40, 0xCD74 + t * 0x3540 + p * 0x6A8 + 0x60);
  const b = 0xCD74 + 1 * 0x3540 + 2 * 0x6A8; d[b + 3] = 100; d[b + 0x60 + 3] = 1; d[b + 0x40 + 3] = step;
  return d;
}
const pl = (i) => initPayload(`Patch ${String(i).padStart(3, '0')}`, { 64: (i * 7) % 128, 66: (i * 13) % 128 });
function makePack({ n = 128, samples = 3, projects = 1, odd = false } = {}) {
  const patches = Array.from({ length: CTP.PATCHES }, (_, i) => (i < n ? { name: `Patch ${i}`, bytes: syx(pl(i)) } : null));
  const ss = new Array(CTP.SAMPLES).fill(null); for (let i = 0; i < samples; i++) ss[i] = { name: ['Kick', 'Snare', 'Hat'][i % 3] + ' ' + i, bytes: wav48(0.25 + i * 0.1, 60 + i * 40) };
  const ps = new Array(CTP.PROJECTS).fill(null); for (let i = 0; i < projects; i++) ps[i] = { name: `Song ${i + 1}`, bytes: ncs(`Song ${i + 1}`) };
  const out = writeCtPack({ name: 'Dark Pack', patches, samples: ss, projects: ps }, writeZip);
  if (!odd) return out.bytes;
  // un pack con un sample que no está en formato (como los que se arman a mano)
  return out.bytes;
}

test('v3.19 · nombres, WAV, dither y recorte', () => {
  assert.equal(ctpName('Bässe/Ölig: «dark»'), 'Basse Olig dark');
  assert.equal(ctpName('x'.repeat(40)).length, 32);
  assert.equal(ctpSampleName('Kits/07 - Kick Ruido.wav'), 'Kick Ruido');
  assert.equal(ctpSampleName('909 OH.wav'), '909 OH', 'un 909 no es un número de slot'); assert.equal(ctpSampleName('12_Clap.wav'), 'Clap');
  const w = wav48(0.5); const i = wavInfo(w);
  assert.ok(ctpWavOk(i)); assert.equal(i.rate, 48000); assert.equal(i.channels, 1); assert.equal(i.bits, 16); assert.equal(i.frames, 24000);
  assert.ok(!ctpWavOk(wavInfo(wav441st(0.2))), '44,1 kHz estéreo 24 bit no vale tal cual');
  assert.equal(wavInfo(new Uint8Array([1, 2, 3])), null);
  assert.deepEqual([...ditherTo16(tone(0.01), 5)], [...ditherTo16(tone(0.01), 5)], 'el dither da siempre lo mismo');
  const long = wav16(new Int16Array(Math.round(100 * 48000)).fill(1000)), t = ctpTrim(long);
  assert.equal(wavInfo(t).frames, Math.floor(CTP.MAX_SAMPLE_S * 48000)); assert.equal(new DataView(t.buffer).getInt16(t.length - 2, true), 0, 'fundido al final');
  assert.equal(ctpTrim(w), w, 'lo que cabe no se toca');
});

test('v3.19 · qué usa cada proyecto y qué cambia', () => {
  const u = ncsUses(ncs('Dance'));
  assert.equal(u.name, 'Dance'); assert.equal(u.tempo, 124); assert.deepEqual(u.patches, [5, 9]); assert.deepEqual(u.samples, [0, 2, 4, 8, 20]);
  assert.equal(ncsUses(new Uint8Array(100)), null);
  const pr = [{ name: 'A', uses: u }, null, { name: 'B', uses: { patches: [0], samples: [1] } }];
  const before = { patches: Array.from({ length: 128 }, (_, i) => 'p' + i), samples: Array.from({ length: 64 }, (_, i) => 's' + i) };
  const after = { patches: [...before.patches], samples: [...before.samples] }; after.patches[9] = 'otro'; after.samples[20] = null;
  assert.deepEqual(ctpChanges(pr, before, after), [{ slot: 0, name: 'A', patches: [9], samples: [20] }]);
  assert.deepEqual(ctpChanges(pr, before, before), []);
  const tt = ctpTotals([{ sec: 100 }, null, { sec: 99 }]);
  assert.equal(tt.n, 2); assert.ok(tt.over); assert.deepEqual(tt.long, [0, 2]);
  assert.deepEqual(ctpAssign(['Kick.wav', '03 Snare.wav', 'Clap.wav', '01 Sub.wav', '03 Otro.wav', '909 OH.wav']), [5, 2, 4, 0, 1, 3]);
});

test('v3.19 · escribir el pack como los de Components y leerlo de vuelta', async () => {
  const bytes = makePack({ n: 100, samples: 3, projects: 2 });
  const z = await readZip(bytes, () => true, { maxEntrySize: 32 << 20 });
  const paths = z.entries.map((e) => e.path);
  assert.equal(paths.at(-1), 'index.json', 'index.json al final');
  const idx = JSON.parse(new TextDecoder().decode(z.entries.at(-1).bytes));
  assert.deepEqual(Object.keys(idx), ['name', 'color', 'product', 'version', 'projects', 'samples', 'patches']);
  assert.equal(idx.product, 'circuit-tracks'); assert.equal(idx.version, '2.0'); assert.equal(idx.name, 'Dark Pack');
  assert.equal(idx.patches.length, 128); assert.equal(idx.samples.length, 64); assert.equal(idx.projects.length, 64);
  assert.equal(idx.patches[100].name, 'Initial Patch'); assert.ok(!paths.includes('patches/patch_100.syx'), 'los huecos no llevan archivo');
  assert.equal(idx.samples[3].name, ''); assert.ok(!paths.includes('samples/sample_3.wav'));
  assert.equal(idx.projects[1].name, 'Song 2'); assert.ok(paths.includes('projects/project_1.ncs')); assert.ok(!paths.includes('projects/project_2.ncs'));
  assert.equal(z.entries.find((e) => e.path === 'patches/patch_0.syx').bytes.length, 350);
  // las carpetas van como entradas del ZIP, como en los packs reales
  const raw = new TextDecoder('latin1').decode(bytes); for (const d of ['projects/', 'samples/', 'patches/']) assert.ok(raw.includes(d), d);
  const pk = readCtPack(z.entries, 'Dark Pack.circuittrackspack');
  assert.equal(pk.patches.filter(Boolean).length, 100); assert.equal(pk.samples.filter(Boolean).length, 3); assert.ok(pk.samples[0].info.rate === 48000);
  assert.deepEqual(pk.projects[0].uses.patches, [5, 9]);
  // sin index.json, por el número de cada archivo
  const pk2 = readCtPack(z.entries.filter((e) => e.path !== 'index.json'));
  assert.equal(pk2.patches.filter(Boolean).length, 100); assert.equal(pk2.samples.filter(Boolean).length, 3);
  // un pack de otro equipo
  const r = writeCtPack({ name: 'X' }, writeZip); const ents = (await readZip(r.bytes)).entries; const i2 = JSON.parse(new TextDecoder().decode(ents.at(-1).bytes)); i2.product = 'circuit-rhythm';
  ents[ents.length - 1] = { path: 'index.json', bytes: new TextEncoder().encode(JSON.stringify(i2)) };
  assert.match(readCtPack(ents).warnings.join(' '), /circuit-rhythm/);
});

test('v3.19 · abrir un .circuittrackspack como pack, cambiarlo y volver a exportarlo', async () => {
  const lib = new Library(new MemoryStore()); await lib.load();
  const bytes = makePack({ n: 128, samples: 3, projects: 1 });
  const r = await lib.openCtPack(bytes, 'Dark Pack.circuittrackspack');
  assert.equal(r.placed, 128); assert.equal(r.bank.name, 'Dark Pack'); assert.equal(lib.faces().length, 128, 'los patches entran en la biblioteca');
  assert.equal(r.bank.slots.filter(Boolean).length, 128);
  assert.equal(lib.byId(r.bank.slots[7]).name.trim(), 'Patch 007', 'en el orden del pack');
  assert.equal(r.kit.samples.filter(Boolean).length, 3); assert.equal(r.kit.projects.filter(Boolean).length, 1);
  let info = lib.ctpInfo(r.bank);
  assert.equal(info.totals.n, 3); assert.equal(info.changes.length, 0, 'sin cambios, ningún proyecto toca otra cosa');
  // el pack exportado tal cual es el mismo pack
  let out = await lib.ctpBuild(r.bank);
  const a = readCtPack((await readZip(bytes, () => true, { maxEntrySize: 32 << 20 })).entries), b = readCtPack((await readZip(out.bytes, () => true, { maxEntrySize: 32 << 20 })).entries);
  assert.deepEqual(b.patches.map((x) => x && [...x.bytes].join()), a.patches.map((x) => x && [...x.bytes].join()));
  assert.deepEqual(b.samples.map((x) => x && x.bytes.length), a.samples.map((x) => x && x.bytes.length));
  assert.deepEqual([...b.projects[0].bytes.subarray(0, 64)], [...a.projects[0].bytes.subarray(0, 64)]);
  assert.equal(out.index.samples[1].name, 'Snare 1');
  // cambiar el patch del slot 10 (Synth 2 del proyecto) → aviso
  [r.bank.slots[9], r.bank.slots[20]] = [r.bank.slots[20], r.bank.slots[9]]; await lib.saveBank(r.bank);
  info = lib.ctpInfo(r.bank);
  assert.deepEqual(info.changes, [{ slot: 0, name: 'Song 1', patches: [9], samples: [] }]);
  // quitar un sample que usa el proyecto → aviso; el tiempo baja
  const before = info.totals.total; r.bank.kit.drop = [2]; await lib.saveBank(r.bank); info = lib.ctpInfo(r.bank);
  assert.deepEqual(info.changes[0].samples, [2]); assert.ok(info.totals.total < before); assert.equal(info.totals.n, 2);
  out = await lib.ctpBuild(r.bank, 'Otro nombre');
  assert.equal(out.index.name, 'Otro nombre'); assert.equal(out.index.samples[2].name, '');
  // la copia de seguridad no lleva audio; el pack recuerda su kit
  const bk = lib.backupObject(); assert.ok(!('kits' in bk)); assert.equal(bk.banks.find((x) => x.id === r.bank.id).kit.samples, r.kit.id);
  // otro pack que usa el mismo kit, y borrar el primero: el kit sigue
  const d = await lib.createBank('Copia'); d.slots = [...r.bank.slots]; d.kit = { ...r.bank.kit }; await lib.saveBank(d);
  await lib.deleteBank(r.bank.id); assert.ok(lib.kitById(r.kit.id), 'lo usa otro pack');
  await lib.deleteBank(d.id); assert.equal(lib.kitById(r.kit.id), null, 'nadie lo usa: se borra');
  assert.equal((await lib.store.getAll('kitdata')).length, 0, 'con sus bytes');
});

test('v3.19 · samples para un pack desde WAV sueltos, un ZIP o otro pack', async () => {
  const lib = new Library(new MemoryStore()); await lib.load();
  const files = [{ name: 'Kick.wav', bytes: wav48(0.3) }, { name: '03 Snare.wav', bytes: wav48(0.2) }, { name: 'Clap 44k.wav', bytes: wav441st(0.4) }, { name: 'notas.txt', bytes: new Uint8Array(3) }];
  // sin conversor, el de 44,1 kHz se queda fuera
  let r = await lib.ctpKitFromFiles(files, { name: 'Mis samples' });
  assert.equal(r.kit.samples.filter(Boolean).length, 2); assert.equal(r.report.skipped.length, 2);
  r = await lib.ctpKitFromFiles(files, { name: 'Mis samples', convert: fakeConvert });
  assert.equal(r.report.converted, 1); assert.equal(r.kit.samples[2].name, 'Snare'); assert.equal(r.kit.samples[0].name, 'Clap 44k'); assert.equal(r.kit.samples[1].name, 'Kick');
  assert.ok(r.kit.samples[0].conv); assert.ok(Math.abs(r.kit.samples[0].sec - 0.4) < 0.01);
  // de un ZIP
  const zip = writeZip([{ path: 'Kit/01 Sub.wav', bytes: wav48(0.5) }, { path: 'Kit/02 Hat.wav', bytes: wav48(0.1) }]);
  r = await lib.ctpKitFromFiles([{ name: 'Kit Techno.zip', bytes: zip }]);
  assert.equal(r.kit.name, 'Kit Techno'); assert.deepEqual(r.kit.samples.slice(0, 2).map((s) => s.name), ['Sub', 'Hat']);
  // de otro pack: sus samples en sus slots
  r = await lib.ctpKitFromFiles([{ name: 'Dark Pack.circuittrackspack', bytes: makePack({ samples: 3, projects: 0 }) }]);
  assert.equal(r.kit.samples.filter(Boolean).length, 3); assert.equal(r.kit.projects.filter(Boolean).length, 0);
  // un sample de más de 98,3 s se recorta
  r = await lib.ctpKitFromFiles([{ name: 'Larguísimo.wav', bytes: wav16(new Int16Array(100 * 48000)) }]);
  assert.equal(r.report.trimmed, 1); assert.ok(Math.abs(r.kit.samples[0].sec - CTP.MAX_SAMPLE_S) < 0.001);
  // nada que valga
  r = await lib.ctpKitFromFiles([{ name: 'x.txt', bytes: new Uint8Array(2) }]); assert.equal(r.kit, null);
  // los kits sin pack se borran
  await lib.gcKits(); assert.equal(lib.kits.length, 0);
});
