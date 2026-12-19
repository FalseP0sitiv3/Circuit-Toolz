// v4.1 · La copia de seguridad lleva los proyectos de los packs (y sus samples, si se piden)
import test from 'node:test'; import assert from 'node:assert/strict';
import { Library, MemoryStore, unb64 } from '../src/core/library.js'; import { CTP } from '../src/core/ctpack.js';
const wav = (sec) => { const n = Math.round(sec * 48000), b = new Uint8Array(44 + n * 2), d = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => (b[o + i] = c.charCodeAt(0)));
  w(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 48000, true); d.setUint32(28, 96000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) d.setInt16(44 + i * 2, (i * 37) % 9000, true); return b; };
const proj = (k) => { const b = new Uint8Array(CTP.NCS_SIZE); for (let i = 0; i < b.length; i += 97) b[i] = (i * k) & 255; return b; };
async function withPack() {
  const lib = new Library(new MemoryStore()); await lib.load();
  const b = lib.banks[0] || (await lib.createBank('Pack'));
  const kit = await lib.saveKit({ name: 'Kit', samples: [{ name: 'Kick', bytes: wav(0.2) }, null, { name: 'Hat', bytes: wav(0.1) }], projects: [{ name: 'Uno', bytes: proj(3) }, null, { name: 'Tres', bytes: proj(7) }], patchKeys: [] });
  b.kit = { samples: kit.id, projects: kit.id, drop: [] }; await lib.saveBank(b);
  await lib.saveKit({ name: 'Suelto', projects: [{ name: 'X', bytes: proj(1) }] }); // no lo usa ningún pack: no va
  return { lib, b, kit };
}
const fresh = async () => { const l = new Library(new MemoryStore()); await l.load(); return l; };

test('v4.1 · copia: los proyectos van y vuelven idénticos; los samples se echan en falta', async () => {
  const { lib, b, kit } = await withPack(), bk = JSON.parse(JSON.stringify(await lib.backupFull()));
  assert.equal(bk.kits.length, 1); assert.equal(bk.kits[0].noSamples, true); assert.deepEqual(Object.keys(bk.kits[0].data), ['p0', 'p2']);
  const l2 = await fresh(), rep = await l2.restore(bk, 'replace'); assert.equal(rep.projects, 2); assert.equal(rep.kitSamples, 0);
  const b2 = l2.banks.find((x) => x.id === b.id), info = l2.ctpInfo(b2);
  assert.equal(info.projects, 2); assert.equal(info.sk, null); assert.equal(info.missing.samples, true); assert.equal(info.missing.projects, false);
  const [p0] = await l2.store.getMany('kitdata', [`${kit.id}:p0`]); assert.deepEqual([...p0.bytes], [...proj(3)]);
  const out = await l2.ctpBuild(b2); assert.equal(out.lost, 0, 'el pack se puede exportar con sus proyectos');
  // un segundo paso con samples completa el mismo kit
  const full = JSON.parse(JSON.stringify(await lib.backupFull({ samples: true }))); const r2 = await l2.restore(full, 'merge'); assert.equal(r2.kitSamples, 2);
  assert.equal(l2.ctpInfo(b2).sk?.id, kit.id); assert.equal(l2.kits.filter((k) => k.id === kit.id).length, 1);
});

test('v4.1 · copia con samples, kits dañados y copias de antes', async () => {
  const { lib, b, kit } = await withPack(), bk = JSON.parse(JSON.stringify(await lib.backupFull({ samples: true })));
  assert.ok(lib.kitSampleBytes() > 0); assert.deepEqual(unb64(bk.kits[0].data.s0.b).length, wav(0.2).length);
  const l2 = await fresh(); await l2.restore(bk, 'replace'); const i2 = l2.ctpInfo(l2.banks.find((x) => x.id === b.id)); assert.equal(i2.totals.n, 2); assert.equal(i2.projects, 2);
  bk.kits[0].data.p0.z = 'AAAA'; bk.kits[0].data.s0.b = 'AAAA'; delete bk.kits[0].data.p2; bk.kits.push(null, { id: 'otro' }, { id: kit.id, samples: 'x', projects: 3 });
  const l3 = await fresh(), r3 = await l3.restore(bk, 'replace'); assert.equal(r3.projects, 0); assert.equal(r3.kitSamples, 1, 'lo dañado no entra y lo demás sí');
  const old = lib.backupObject(); assert.ok(!('kits' in old)); const l4 = await fresh(); await l4.restore(JSON.parse(JSON.stringify(old)), 'replace');
  assert.equal(l4.ctpInfo(l4.banks.find((x) => x.id === b.id)).missing.projects, true, 'con una copia de antes faltan, y se dice');
});
