// v2.8 · Carpetas y subcarpetas: taxonomía editable, subcarpeta propuesta por ajustes y orden en disco.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, taxonomy, subLabelOf, paramSubtypes, paramDescriptors, SUBTYPES } from '../src/core/classify.js';
import { analyze } from '../src/core/patch.js';
import { diskPlan } from '../src/core/organize.js';
import { Library, MemoryStore } from '../src/core/library.js';
import { initPayload, syx, presets } from './fixtures.js';

const sub = (name, set, folder = '') => classify({ payload: initPayload(name, set), fileName: name + '.syx', folderPath: folder });
// Ajustes de referencia (offsets oficiales). Seno, grave, filtro cerrado: un sub de manual.
const SUB = { 32: 0, 35: 62, 36: 0, 64: 30, 70: 0, 72: 110, 73: 30 };
const ROLL = { 32: 0, 35: 62, 36: 2, 64: 40, 66: 30, 68: 100, 70: 0, 71: 30, 72: 0, 73: 10 };
const GROOVY = { 32: 0, 35: 63, 36: 2, 64: 70, 66: 30, 68: 100, 70: 0, 71: 30, 72: 0, 73: 10, 33: 30 };
const REESE = { 32: 0, 35: 62, 36: 2, 45: 2, 55: 127, 43: 58, 52: 70, 70: 0, 72: 120, 73: 30 };
const DRONE = { 32: 0, 35: 62, 36: 2, 70: 70, 72: 120, 73: 100, 64: 60 };

test('Taxonomía: subcarpetas de la herramienta y del usuario, con etiquetas estables', () => {
  const t = taxonomy();
  assert.ok(t.bass.length >= 10 && t.bass[0].id === 'sub' && t.bass.some((x) => x.label === 'Groovy') && t.bass.some((x) => x.label === 'Drones'));
  assert.equal(subLabelOf(t, 'bass', 'sub'), 'Subs');
  const u = taxonomy({ bass: [{ id: 'sub', label: 'Sub graves' }, { id: 'u-techno', label: 'Techno' }] });
  assert.deepEqual(u.bass.map((x) => x.label), ['Sub graves', 'Techno']);
  assert.equal(subLabelOf(u, 'bass', 'acid'), SUBTYPES.bass.acid, 'una subcarpeta quitada sigue teniendo nombre para fichas antiguas');
});

test('Subcarpeta deducida de los ajustes cuando el nombre no dice nada', () => {
  const cases = [['Bass 1', SUB, 'sub'], ['Bass 2', ROLL, 'rolling'], ['Bass 3', GROOVY, 'groovy'], ['Bass 4', REESE, 'reese'], ['Bass 5', DRONE, 'drone']];
  for (const [name, set, want] of cases) {
    const c = sub(name, set);
    assert.equal(c.category, 'bass', name);
    assert.equal(c.subtype, want, `${name}: ${c.subtype} (${JSON.stringify(c.subBasis)})`);
    assert.equal(c.subBasis.from, 'params');
    assert.ok(c.subBasis.why.length > 0);
  }
});

test('El nombre manda sobre los ajustes en la subcarpeta', () => {
  const c = sub('Groovy Bass', SUB);
  assert.equal(c.subtype, 'groovy'); assert.equal(c.subBasis.from, 'text');
  assert.equal(sub('Hoover', { 32: 2, 40: 60, 100: 60 }).subtype, 'rave');
  assert.equal(sub('Acid Lead', {}).subtype, 'acid');
});

test('Carácter por ajustes: separado del declarado en el nombre', () => {
  const c = sub('Bass 9', { ...SUB, 100: 80 });
  const d = c.descriptors.find((x) => x.label === 'Distorted');
  assert.ok(d && !d.declared && d.source === 'Ajustes');
  assert.ok(sub('Dark Bass', SUB).descriptors.find((x) => x.label === 'Dark').declared);
  assert.ok(paramDescriptors(analyze(initPayload('x', { 64: 20 }))).some((x) => x.label === 'Dark'));
  assert.deepEqual(paramSubtypes('other', analyze(initPayload('x'))), []);
});

test('Biblioteca: crear, renombrar, ordenar y quitar subcarpetas; etiquetas en bloque; disco con tus nombres', async () => {
  const lib = await new Library(new MemoryStore()).load();
  await lib.importInputs([['Bass 1', SUB], ['Bass 2', ROLL], ['Pad X', { 32: 2, 70: 80, 73: 100, 64: 20 }]].map(([n, set]) => ({ name: n + '.syx', path: 'Lib', bytes: syx(initPayload(n, set)) })));
  const [a, b] = lib.patches;
  const id = await lib.addSubfolder('bass', 'Groovys');
  assert.ok(id.startsWith('u-') && lib.tax.bass.at(-1).label === 'Groovys');
  assert.equal(await lib.addSubfolder('bass', 'groovys'), id, 'sin duplicados por mayúsculas');
  await lib.setSubfolder([a.id], 'bass', id);
  assert.equal(a.meta.category, 'bass'); assert.equal(a.meta.subtype, id);
  await lib.renameSubfolder('bass', id, 'Groovy techno');
  await lib.moveSubfolder('bass', id, -1);
  assert.equal(lib.tax.bass.at(-2).id, id);
  let plan = diskPlan(lib, lib.patches);
  assert.deepEqual(plan.entries.find((e) => e.id === a.id).dir, ['Bass', 'Groovy techno']);
  assert.deepEqual(plan.entries.find((e) => e.id === b.id).dir, ['Bass', 'Rolling'], 'la propuesta también ordena');
  await lib.addTags([a.id, b.id], ['Techno', 'Live']);
  await lib.addTags([b.id], ['Live'], true);
  assert.deepEqual(a.meta.tags, ['Techno', 'Live']); assert.deepEqual(b.meta.tags, ['Techno']);
  assert.deepEqual(lib.allTags()[0], ['Techno', 2]);
  assert.equal(await lib.removeSubfolder('bass', id), 1);
  assert.equal(a.meta.subtype, null); assert.ok(!lib.tax.bass.some((x) => x.id === id));
  plan = diskPlan(lib, lib.patches);
  assert.deepEqual(plan.entries.find((e) => e.id === a.id).dir, ['Bass']);
  await lib.resetTax('bass'); assert.equal(lib.tax.bass.length, Object.keys(SUBTYPES.bass).length);
  // persistencia
  const lib2 = await new Library(lib.store).load();
  assert.deepEqual(lib2.byId(a.id).meta.tags, ['Techno', 'Live']);
});

test('v3.0 · Efectos detectados: delay y reverb por el nombre, chorus/phaser/distorsión/EQ por el patch', async () => {
  const { fxTags, nameWords } = await import('../src/core/classify.js');
  const t = (name, set = {}) => fxTags([name], analyze(initPayload(name, set))).map((x) => x.t).sort();
  assert.deepEqual(t('Dub Chord Dly'), ['Delay']);
  assert.deepEqual(t('Big Verb Pad'), ['Reverb']);
  assert.deepEqual(t('Plain', { 102: 80, 118: 1 }), ['Chorus']);
  assert.deepEqual(t('Plain', { 102: 80, 118: 0 }), ['Phaser']);
  assert.deepEqual(t('Plain', { 100: 90 }), ['Distortion']);
  assert.deepEqual(t('Plain', { 106: 110 }), ['EQ']);
  assert.deepEqual(t('Plain'), []);
  assert.deepEqual(nameWords('Dark_AcidBass 03', 'dark acid bass v2.syx').sort(), ['acid', 'bass', 'dark']);
});

test('v3.0 · Filtro por palabras del nombre y por etiquetas', async () => {
  const lib = await new Library(new MemoryStore()).load();
  await lib.importInputs([['Dark Acid 1', {}], ['Dark Pad', { 32: 2 }], ['Bright Lead', {}]].map(([n, set]) => ({ name: n + '.syx', path: 'Lib', bytes: syx(initPayload(n, set)) })));
  assert.deepEqual(lib.wordIndex().slice(0, 1), [['dark', 2]]);
  assert.equal(lib.patches.filter((p) => lib.matches(p, { words: ['dark'] })).length, 2);
  assert.equal(lib.patches.filter((p) => lib.matches(p, { words: ['dark', 'pad'] })).length, 1);
  await lib.addTags([lib.patches[2].id], ['Reverb']);
  assert.equal(lib.patches.filter((p) => lib.matches(p, { tags: ['Reverb'] })).length, 1);
  assert.equal(lib.tagPalette[0].name, 'Efectos');
});

test('v3.1 · Parecido con lo ya clasificado y reanálisis de la biblioteca', async () => {
  const lib = await new Library(new MemoryStore()).load();
  const BASS = (i) => ({ 32: 0, 35: 62, 36: 0, 64: 28 + i, 70: 0, 72: 110, 73: 30 + i });
  const PAD = (i) => ({ 32: 2, 36: 2, 45: 2, 55: 100, 70: 80 + i, 72: 120, 73: 100 + i, 102: 60 });
  const list = [];
  for (let i = 0; i < 6; i++) list.push(['Xa' + i, BASS(i)], ['Yb' + i, PAD(i)]);
  list.push(['Mystery One', BASS(3)], ['Mystery Two', PAD(4)], ['Dly Thing', PAD(2)]);
  await lib.importInputs(list.map(([n, set]) => ({ name: n + '.syx', path: 'Lib', bytes: syx(initPayload(n, set)) })));
  const by = (n) => lib.patches.find((p) => p.name === n);
  for (let i = 0; i < 6; i++) { await lib.setCategory([by('Xa' + i).id], 'bass', 'sub'); await lib.setCategory([by('Yb' + i).id], 'pad', 'warm'); }
  const g = lib.neighbourGuess(by('Mystery One'));
  assert.equal(g.cat, 'bass'); assert.equal(g.sub, 'sub'); assert.ok(g.share >= 0.8 && g.n >= 5);
  assert.equal(lib.neighbourGuess(by('Mystery Two')).cat, 'pad');
  const r = await lib.reanalyze();
  const nn = r.nn.map((x) => [lib.byId(x.id).name, x.to]).sort();
  assert.deepEqual(nn.filter(([n]) => n.startsWith('Mystery')), [['Mystery One', 'bass'], ['Mystery Two', 'pad']]);
  assert.ok(r.tags.some((x) => lib.byId(x.id).name === 'Dly Thing' && x.sug.some((y) => y.t === 'Delay' && y.src === 'name')));
  const done = await lib.applyReanalysis(r, { nn: true, sub: true, tags: ['Delay'] });
  assert.ok(done.length >= 2);
  assert.equal(by('Mystery One').meta.category, 'bass'); assert.equal(by('Mystery One').meta.subtype, 'sub');
  assert.ok(by('Dly Thing').meta.tags.includes('Delay'));
  const r2 = await lib.reanalyze(); assert.equal(r2.nn.filter((x) => lib.byId(x.id).name.startsWith('Mystery')).length, 0, 'tras aplicar no se repite');
});

test('v3.14 · Etiquetas sugeridas: ajustes, nombre, lo que etiquetas tú y lo que rechazas', async () => {
  const { ruleTags, learnedTags, buildTagModel, mergeSuggestions } = await import('../src/core/tagsuggest.js');
  const { analyze } = await import('../src/core/patch.js');
  // 1 · ajustes: un acid mono con portamento, resonancia y envolvente corta al filtro
  const acid = analyze(initPayload('X', { 32: 0, 33: 40, 35: 62, 66: 100, 68: 110, 76: 40, 77: 0, 64: 30, 70: 0, 71: 40, 72: 0 }));
  const r = ruleTags(acid, { cat: 'bass' }).map((x) => x.t);
  for (const t of ['Mono', 'Glide', 'Squelchy', 'Acidic', 'Short', 'Resonant']) assert.ok(r.includes(t), t + ' en ' + r.join(','));
  assert.ok(!r.includes('Chord-friendly') && !r.includes('Lush'), 'nada de pad en un bajo');
  const pad = analyze(initPayload('P', { 32: 2, 70: 80, 73: 100, 72: 110, 102: 60 }));
  const rp = ruleTags(pad, { cat: 'pad' }).map((x) => x.t);
  for (const t of ['Slow attack', 'Long release', 'Poly', 'Soft']) assert.ok(rp.includes(t), t + ' en ' + rp.join(','));
  assert.ok(!rp.includes('Chord-friendly'), 'Chord-friendly ya no sale de los ajustes (lo dice Poly)');
  assert.ok(!rp.includes('Mono') && !rp.includes('Squelchy'));
  assert.deepEqual(ruleTags(pad, {}).filter((x) => ['Slow attack', 'Long release'].includes(x.t)), [], 'sin tipo, solo las generales');
  // lo medido cuenta como fuente propia
  const meas = ruleTags(pad, { cat: 'pad', measured: [{ id: 'm-dark' }] }).find((x) => x.t === 'Dark');
  assert.equal(meas.src, 'meas');
  // 2 · nombre
  const nm = ruleTags(null, { words: ['slide', 'hoover', 'dub'] });
  assert.deepEqual(nm.map((x) => [x.t, x.src]), [['Glide', 'name'], ['Rave', 'name'], ['Dub', 'name']]);
  // 3 · aprendido: «Hypnotic» y una etiqueta inventada pasan a los parecidos y a los que comparten palabra
  const items = [];
  for (let i = 0; i < 12; i++) items.push({ id: 'a' + i, root: 'a' + i, cat: 'bass', tags: i < 6 ? ['Hypnotic', 'Kortex'] : [], words: i < 4 ? ['zorg'] : ['bass'], v: [0, i * 0.01] });
  for (let i = 0; i < 12; i++) items.push({ id: 'b' + i, root: 'b' + i, cat: 'bass', tags: ['Bright'], words: ['other'], v: [5, 5 + i * 0.01] });
  const model = buildTagModel(items);
  const near = learnedTags(model, { id: 'q', root: 'q', cat: 'bass', tags: [], words: [], v: [0, 0.02] }).map((x) => x.t);
  assert.ok(near.includes('Hypnotic') && near.includes('Kortex') && !near.includes('Bright'), near.join(','));
  const far = learnedTags(model, { id: 'q', root: 'q', cat: 'bass', tags: [], words: ['zorg'], v: [5, 5.02] });
  assert.ok(far.some((x) => x.t === 'Kortex' && /zorg/.test(x.why)), 'por la palabra del nombre');
  assert.ok(far.some((x) => x.t === 'Bright' && /parecidos/.test(x.why)));
  // juntar: una por etiqueta, varias fuentes suman, sin las que tiene ni las rechazadas
  const m = mergeSuggestions([[{ t: 'Dark', src: 'par', why: 'a', score: 0.6 }, { t: 'Glide', src: 'name', why: 'b', score: 0.8 }], [{ t: 'dark', src: 'learn', why: 'c', score: 0.7 }, { t: 'Mono', src: 'par', why: 'd', score: 0.6 }]], { have: ['Mono'], no: ['glide'] });
  assert.deepEqual(m.map((x) => x.t), ['Dark']); assert.ok(m[0].score > 0.7 && m[0].srcs.length === 2 && m[0].why === 'a · c');
  // en la biblioteca: sugeridas, rechazar y que no vuelvan
  const lib = await new Library(new MemoryStore()).load();
  await lib.importInputs([['Slide Acid', { 32: 0, 33: 40, 35: 62, 66: 100, 68: 110, 76: 40, 77: 0, 64: 30, 70: 0, 71: 40, 72: 0 }]].map(([n, set]) => ({ name: n + '.syx', path: 'Lib', bytes: syx(initPayload(n, set)) })));
  const p = lib.patches[0]; await lib.setCategory([p.id], 'bass');
  const sg = lib.tagSuggestions(p);
  const glide = sg.find((x) => x.t === 'Glide');
  assert.ok(glide && glide.srcs.includes('name') && glide.srcs.includes('par'), 'Glide por el nombre y por los ajustes');
  await lib.rejectTags([p.id], ['Glide']); assert.ok(!lib.tagSuggestions(p).some((x) => x.t === 'Glide'), 'rechazada no vuelve');
  await lib.addTags([p.id], ['Mono']); assert.ok(!lib.tagSuggestions(p).some((x) => x.t === 'Mono'), 'la que ya tiene no se sugiere');
});

test('v3.16 · Etiquetas: descriptores frente a los de su tipo, hechos que lleva todo el tipo, contrarios y sinónimos', async () => {
  const { ruleTags, mergeSuggestions, tidySuggestions } = await import('../src/core/tagsuggest.js');
  const { descriptors, buildTimbreModel, percentile } = await import('../src/core/timbre.js');
  const { analyze } = await import('../src/core/patch.js');
  // descriptores: un seno cerrado es oscuro y una sierra abierta, brillante; un pad largo, un golpe corto
  const D = (set) => descriptors(analyze(initPayload('X', set)));
  assert.ok(D({ 36: 0, 64: 20 }).bright < 0.2 && D({ 36: 2, 64: 127 }).bright > 0.8);
  assert.ok(D({ 70: 80, 72: 110, 73: 100 }).length > 0.8 && D({ 70: 0, 71: 30, 72: 0, 73: 5 }).length < 0.2);
  assert.ok(D({ 100: 90 }).grit > 0.7 && D({}).grit < 0.05);
  assert.ok(D({ 40: 90, 41: 60 }).width > 0.4, 'density');
  // matriz: LFO 1 al filtro con rate sync → movimiento y «al tempo»
  const lfo = initPayload('L', { 90: 4 }); lfo.set([6, 0, 110, 12], 124);
  const xl = descriptors(analyze(lfo)); assert.ok(xl.movement > 0.5 && xl.synced.includes(1), JSON.stringify(xl));
  // percentiles por tipo
  const model = buildTimbreModel([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8].map((b) => ({ cat: 'bass', x: { bright: b, length: b, attack: 0, grit: 0, movement: 0, width: 0, reso: 0, weight: 0 } })));
  assert.equal(percentile(model, 'bass', 'bright', 0.1), 1 / 16); assert.equal(percentile(model, 'pad', 'bright', 0.1), null, 'sin bastantes de ese tipo');
  // relativo: «Dark» solo para los más oscuros de su tipo, con el porqué
  const an = analyze(initPayload('B', { 32: 0, 64: 30 })), X = descriptors(an);
  const dark = (pc) => ruleTags(an, { cat: 'bass', X, pct: () => pc, catLabel: 'Bass' }).find((x) => x.t === 'Dark');
  assert.ok(dark(null), 'sin modelo, por el umbral absoluto');
  assert.ok(dark(0.1) && /más oscuro que 9 de cada 10 de tus Bass/.test(dark(0.1).why) && dark(0.1).score > dark(null).score, dark(0.1)?.why);
  assert.ok(!dark(0.6), 'oscuro, pero no más que la mayoría de tus Bass');
  // Mono y Poly siempre; los hechos que llevaría casi todo su tipo, no
  const g = ruleTags(analyze(initPayload('G', { 32: 0, 33: 50 })), { cat: 'bass', common: (t) => (t === 'Glide' || t === 'Mono' ? 0.9 : 0) }).map((x) => x.t);
  assert.ok(g.includes('Mono') && !g.includes('Glide'), g.join(','));
  assert.equal(ruleTags(analyze(initPayload('M', { 32: 1 })), { cat: 'lead' }).find((x) => x.t === 'Mono').why, 'Modo de voz Mono auto-glide');
  // contrarios y sinónimos
  const mk = (t, score = 0.6) => ({ t, src: 'par', why: t, score });
  assert.deepEqual(tidySuggestions([mk('Dark', 0.8), mk('Bright', 0.7), mk('Wide')]).map((x) => x.t), ['Dark', 'Wide']);
  assert.deepEqual(tidySuggestions([mk('Poly', 0.95)], { have: ['Mono'] }), [], 'ya lleva Mono');
  assert.deepEqual(tidySuggestions([mk('Bright', 0.86), { t: 'Dark', src: 'name', why: '«dark»', score: 0.8 }]).map((x) => x.t), ['Dark'], 'el nombre gana a los ajustes');
  assert.deepEqual(tidySuggestions([mk('Short', 0.7), mk('Tight', 0.6)], { prefer: ['Tight', 'Ringing'] }).map((x) => x.t), ['Tight'], 'el de su tipo');
  assert.deepEqual(tidySuggestions([mk('Short', 0.7), mk('One-shot')], { have: ['Tight'] }), [], 'sinónimo de una que ya tiene');
  assert.deepEqual(mergeSuggestions([[mk('Soft', 0.6), mk('Slow attack', 0.6)]], { prefer: ['Slow attack'] }).map((x) => x.t), ['Slow attack']);
  // palabras nuevas del nombre
  assert.deepEqual(ruleTags(null, { words: ['reese', 'ebm', 'vox', 'poly'] }).map((x) => x.t), ['Reese', 'Industrial', 'Vocal', 'Poly']);

  // en la biblioteca: 12 bajos, del más oscuro al más abierto
  const lib = await new Library(new MemoryStore()).load();
  const cuts = [10, 14, 16, 20, 24, 28, 30, 32, 34, 36, 38, 40];
  await lib.importInputs(cuts.map((f, i) => ({ name: `Low ${i}.syx`, path: 'Lib', bytes: syx(initPayload(`Low ${i}`, { 32: 0, 33: 40, 64: f, 17: i < 4 ? 8 : 0 })) })));
  const ps = [...lib.patches].sort((a, b) => a.payload[64] - b.payload[64]);
  await lib.setCategory(ps.map((p) => p.id), 'bass');
  const sug = (p) => lib.tagSuggestions(p, { max: 40 });
  const d0 = sug(ps[0]).find((x) => x.t === 'Dark'), d9 = sug(ps[11]).find((x) => x.t === 'Dark');
  assert.ok(d0 && /de tus Bass/.test(d0.why), 'el más oscuro de tus bajos: ' + JSON.stringify(d0));
  assert.ok(!d9, 'el más abierto de tus bajos no es «Dark» aunque el filtro esté bajo');
  assert.ok(!sug(ps[0]).some((x) => x.t === 'Glide'), 'todos tienen portamento: Glide no distingue');
  assert.ok(sug(ps[0]).some((x) => x.t === 'Mono' && x.score >= 0.9), 'Mono, siempre');
  // Mono o Poly: una quita la otra; la misma otra vez, la quita
  await lib.setVoiceTag([ps[0].id], 'Mono'); assert.deepEqual(lib.byId(ps[0].id).meta.tags, ['Mono']);
  await lib.setVoiceTag([ps[0].id], 'Poly'); assert.deepEqual(lib.byId(ps[0].id).meta.tags, ['Poly']);
  await lib.setVoiceTag([ps[0].id], 'Poly'); assert.deepEqual(lib.byId(ps[0].id).meta.tags, []);
  // lo aprendido usa el código de género de Novation como una palabra más
  await lib.addTags(ps.slice(0, 3).map((p) => p.id), ['Kortex']); await lib.addTags(ps.slice(4).map((p) => p.id), ['Zeta']);
  const kx = sug(ps[3]).find((x) => x.t === 'Kortex');
  assert.ok(kx && /género 8 de Novation/.test(kx.why), JSON.stringify(sug(ps[3]).map((x) => x.t + ': ' + x.why)));
  // revisado de un toque: acepta la propuesta, marca revisado (escuchado si sonó) y vuelve a pendiente
  const lib2 = await new Library(new MemoryStore()).load();
  await lib2.importInputs([{ name: 'Rolling Bass 2.syx', path: 'Bass', bytes: syx(presets.monoBass()) }, { name: 'Other.syx', path: 'Lib', bytes: syx(presets.pluck()) }]);
  const [a, b] = lib2.patches; assert.ok(!a.meta.category && lib2.info(a).cls.category);
  const hh = lib2.history.length;
  await lib2.markReviewed([a.id]); assert.equal(a.meta.review, 'reviewed'); assert.ok(a.meta.category, 'propuesta aceptada'); assert.ok(lib2.isReviewed(a));
  assert.equal(lib2.history.length, hh + 1, 'aceptar y revisar: un solo cambio');
  await lib2.undo(lib2.history.at(-1).id); assert.ok(!a.meta.category && a.meta.review === 'pending', 'Ctrl+Z deshace las dos cosas');
  assert.ok(lib2.decisions().some((d) => d.id === a.id && d.action === 'accept' && d.predicted) === false, 'deshecho no cuenta');
  await lib2.markReviewed([a.id]); assert.ok(lib2.decisions().some((d) => d.id === a.id && d.action === 'accept' && d.predicted), 'cuenta como aceptada para la calibración');
  await lib2.logAudition(b.id); await lib2.markReviewed([b.id]); assert.equal(lib2.byId(b.id).meta.review, 'listened');
  await lib2.markReviewed([a.id], false); assert.equal(a.meta.review, 'pending'); assert.ok(!lib2.isReviewed(a));
});

test('v3.17 · Etiquetas en bloque: cada patch las suyas, Mono / Poly sin choque, un solo cambio que se deshace', async () => {
  const lib = await new Library(new MemoryStore()).load();
  await lib.importInputs(['A', 'B', 'C'].map((n) => ({ name: n + '.syx', path: 'Lib', bytes: syx(initPayload(n, { 32: n === 'C' ? 2 : 0 })) })));
  const [a, b, c] = ['A', 'B', 'C'].map((n) => lib.patches.find((p) => p.name === n));
  await lib.addTags([b.id], ['Poly', 'Warm']);
  const h0 = lib.history.length;
  const h = await lib.applyTagMap(new Map([[a.id, ['Mono', 'Dark']], [b.id, ['Mono']], [c.id, []]]));
  assert.ok(h && lib.history.length === h0 + 1, 'un solo cambio');
  assert.deepEqual(lib.byId(a.id).meta.tags, ['Mono', 'Dark']);
  assert.deepEqual(lib.byId(b.id).meta.tags, ['Warm', 'Mono'], 'Mono sustituye a Poly');
  assert.deepEqual(lib.byId(c.id).meta.tags, [], 'sin nada que poner, no se toca');
  await lib.undo(h.id);
  assert.deepEqual(lib.byId(a.id).meta.tags, []); assert.deepEqual(lib.byId(b.id).meta.tags, ['Poly', 'Warm']);
  assert.equal(await lib.applyTagMap(new Map()), null);
});
