// ui/export_ui.js — v3.12: exportar el patch directamente, como en la herramienta de Circuit Rhythm.
//  · «⤓ Exportar…» en la ficha, en Escucha, en la barra de la Biblioteca y con varios seleccionados.
//  · Qué: cómo suena ahora (su versión, la que se toca en el equipo) o el original; con su patrón (.mid) si tiene
//    uno adjunto; nombre del archivo (uno) o cómo nombrarlos (varios).
//  · Un patch: un .syx (o un .zip con el .syx y el .mid). Varios: un .zip.
//  · El .syx es el de «Exportar .syx», Packs y «Ordenar en disco»: Components lo carga y la herramienta lo vuelve a
//    leer. Al equipo se lleva con Components (la herramienta solo escribe en la RAM, nunca en la memoria de Circuit Tracks).

function expState() {
  const x = lib.settings.exp || {};
  return { which: x.which === 'orig' ? 'orig' : 'cur', mid: x.mid !== false, naming: ['{name}', '{cat} - {name}'].includes(x.naming) ? x.naming : '{name}' };
}
const expCat = (p) => { const c = catOfP(p); return c ? CAT_LABEL[c] : 'Sin categoría'; };
function expBase(p, naming) { return safeFile(naming === '{cat} - {name}' ? `${expCat(p)} - ${p.name}` : p.name); }
// Lo que se exporta de un sonido: su carga (versión u original), su nombre y su patrón.
function expItem(p0, which) {
  const r = lib.rootOf(p0), f = faceOf(r), edited = f.id !== r.id, use = which === 'orig' ? r : f;
  return { p: use, payload: use.payload, edited, pat: patternOf(r) };
}
function exportModal(ids) {
  const list = [...new Set(ids.map((id) => faceOf(lib.byId(id))).filter(Boolean))];
  if (!list.length) { toast('Nada que exportar'); return; }
  const x = expState(), one = list.length === 1, p = list[0], it = one && expItem(p, 'cur');
  const anyEdited = list.some((q) => expItem(q, 'cur').edited), anyPat = list.some((q) => expItem(q, 'cur').pat);
  const opt = (name, v, on, title, sub) => html`<label class="exopt"><input type="radio" name="${name}" value="${v}" ${on ? 'checked' : ''}><span><b>${title}</b><span class="note">${sub}</span></span></label>`;
  const body = html`<div class="expo">
    ${anyEdited ? html`<span class="lbl">Qué</span><div>${opt('exwhich', 'cur', x.which === 'cur', 'Como suena ahora', one ? (it.edited ? 'Tu versión (la que suena en el equipo)' : 'Sin cambios: es el original') : 'La versión de cada sonido; los que no has tocado, tal cual')}${opt('exwhich', 'orig', x.which === 'orig', 'El original', 'Como lo importaste, sin tus cambios')}</div>` : ''}
    ${anyPat ? html`<span class="lbl">Patrón</span><div><label class="exopt"><input type="checkbox" class="chk" id="exmid" ${x.mid ? 'checked' : ''}><span><b>Con su patrón (.mid)</b><span class="note">${one ? `«${it.pat.name}», al lado del .syx` : 'el de los que tienen uno adjunto, al lado de su .syx'}</span></span></label></div>` : ''}
    <span class="lbl">${one ? 'Archivo' : 'Nombres'}</span>
    <div>${one ? html`<input class="field" id="exname" value="${expBase(p, x.naming)}" maxlength="60" aria-label="Nombre del archivo"><div class="note mono" style="margin-top:4px">.syx${anyPat ? ' (con el .mid, en un .zip)' : ''}</div>`
      : html`${opt('exnaming', '{name}', x.naming === '{name}', 'Nombre del patch', `${expBase(p, '{name}')}.syx`)}${opt('exnaming', '{cat} - {name}', x.naming === '{cat} - {name}', 'Categoría - nombre', `${expBase(p, '{cat} - {name}')}.syx`)}<div class="note" style="margin-top:4px">${list.length} patches en un .zip</div>`}</div>
  </div>
  <p class="note" style="margin-top:10px">Un .syx por patch, el mismo formato que Packs y «Ordenar en disco»: Components lo carga en cualquier slot y esta herramienta lo vuelve a leer. Para guardarlo en Circuit Tracks, pásalo con Components (aquí solo se envía a la RAM).</p>`;
  return modal(one ? `Exportar «${p.name}»` : `Exportar ${list.length} patches`, body, [{ label: 'Cancelar', value: null }, { label: '⤓ Exportar', primary: true, value: (m) => ({
    which: m.querySelector('input[name="exwhich"]:checked')?.value === 'orig' ? 'orig' : 'cur',
    mid: m.querySelector('#exmid') ? m.querySelector('#exmid').checked : x.mid,
    naming: m.querySelector('input[name="exnaming"]:checked')?.value || x.naming,
    name: m.querySelector('#exname')?.value,
  }) }]).then((r) => (r ? exportRun(list, r) : null));
}
async function exportRun(list, o) {
  await lib.setSetting('exp', { which: o.which, mid: o.mid, naming: o.naming });
  const files = [], used = new Set(), uniq = (n) => { let k = n, i = 2; while (used.has(k.toLowerCase())) k = `${n} (${i++})`; used.add(k.toLowerCase()); return k; };
  let mids = 0;
  for (const p of list) {
    const it = expItem(p, o.which), base = uniq(list.length === 1 && o.name ? safeFile(o.name) : expBase(p, o.naming));
    files.push({ path: base + '.syx', bytes: lib.exportSyx({ payload: it.payload }) });
    if (o.mid && it.pat) { files.push({ path: base + '.mid', bytes: patternToMidi(it.pat, { channel: S.dev.channels?.[S.dev.synth] ?? 0, name: p.name }) }); mids++; }
  }
  if (files.length === 1) download(files[0].path, files[0].bytes);
  else download(list.length === 1 ? files[0].path.replace(/\.syx$/, '.zip') : `Circuit Tracks - ${list.length} patches.zip`, writeZip(files), 'application/zip');
  toast(list.length === 1 ? `Exportado «${files[0].path}»${mids ? ' con su .mid' : ''}` : `${list.length} patches exportados${mids ? ` (${mids} con su .mid)` : ''}`, 3000);
}
Object.assign(A, {
  expOpen: (el) => exportModal(el?.dataset?.id ? [el.dataset.id] : cur() ? [cur().id] : []),
  expSel: () => exportModal([...S.multi]),
});
