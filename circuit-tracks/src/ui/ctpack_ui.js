// ui/ctpack_ui.js — v3.19: el pack para Components (.circuittrackspack), en Packs.
//  · «⤓ Para Components»: un solo archivo con los 128 patches del mapa en su orden (la versión de cada sonido), los
//    64 samples y los 64 proyectos que elijas. En Components: Packs → Upload Pack. Antes había que arrastrar 128 .syx.
//  · «Abrir pack de Components…»: un .circuittrackspack pasa a ser un pack de la herramienta: sus patches entran en la
//    biblioteca, el mapa queda en su orden y sus samples y proyectos se guardan con él para volver a exportarlo.
//  · Samples: los del pack abierto, los de otro pack, un ZIP o archivos de audio (los que no estén a 48 kHz · 16 bit ·
//    mono los convierte el navegador). 196,6 s en total y 98,3 s por sample, como la Circuit Tracks.
//  · Proyectos: los del pack abierto o vacíos. Apuntan a patches y samples por su slot: si cambias lo que hay en un slot
//    que usa un proyecto, se avisa (el proyecto tocaría lo nuevo).

const ctpBank = () => lib.banks.find((x) => x.id === S.bank) || lib.banks[0];
const ctpSec = (s) => (s < 10 ? s.toFixed(2) : s.toFixed(1)).replace('.', ',');
const ctpList = (arr) => arr.join(', ');
// El navegador pasa cualquier audio que sepa leer a 48 kHz · 16 bit · mono (suma de los canales, dither TPDF).
async function ctpConvert(bytes) {
  const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!AC) throw new Error('Sin audio en este navegador');
  const buf = await new AC(1, 1, CTP.RATE).decodeAudioData(bytes.slice().buffer);
  const off = new AC(1, Math.max(1, Math.ceil(buf.duration * CTP.RATE)), CTP.RATE), src = off.createBufferSource();
  src.buffer = buf; src.connect(off.destination); src.start();
  const out = await off.startRendering();
  return wav16(ditherTo16(out.getChannelData(0), 7));
}
// Pide archivos con un <input> fijo (así se puede volver a usar y probar).
function ctpPick(id, accept, multiple, onFiles) {
  let inp = document.getElementById(id);
  if (!inp) { inp = document.createElement('input'); inp.type = 'file'; inp.id = id; inp.hidden = true; document.body.append(inp); }
  inp.accept = accept; inp.multiple = multiple;
  inp.onchange = async () => { const fs = [...inp.files]; inp.value = ''; if (fs.length) await onFiles(fs); };
  inp.click();
}
const ctpRead = async (fs) => Promise.all(fs.map(async (f) => ({ name: f.name, path: (f.webkitRelativePath || '').split('/').slice(0, -1).join('/'), bytes: new Uint8Array(await f.arrayBuffer()) })));

// ---------- abrir un pack de Components ----------
function ctpOpen() {
  ctpPick('ctpIn', '.circuittrackspack', false, async ([f]) => {
    toast(`Abriendo «${f.name}»…`, 1500);
    let r;
    try { r = await lib.openCtPack(new Uint8Array(await f.arrayBuffer()), f.name, { convert: ctpConvert }); }
    catch (e) { toast('No se pudo abrir el pack: ' + e.message, 8000); return; }
    S.bank = r.bank.id; S.page = 0; S.slotSel = -1; S.rowsKey = ''; S.view = 'banks'; rerender();
    const t = ctpTotals(r.kit.samples), np = r.kit.projects.filter(Boolean).length;
    await modal(`Pack «${r.bank.name}»`, html`<div class="statgrid"><div class="stat g"><strong>${r.placed}</strong><span>Patches en su orden</span></div><div class="stat"><strong>${r.rep.patches}</strong><span>Nuevos en la biblioteca</span></div><div class="stat"><strong>${t.n}</strong><span>Samples · ${ctpSec(t.total)} s</span></div><div class="stat"><strong>${np}</strong><span>Proyectos</span></div></div>
      <p class="note" style="margin-top:10px">El mapa de este pack tiene sus patches en el mismo orden que en Components, y sus samples y proyectos quedan guardados con él. Cambia lo que quieras y vuelve a sacarlo con «⤓ Para Components».</p>
      ${r.placed < r.inPack ? html`<p class="note" style="color:var(--warn)">${r.inPack - r.placed} patch(es) del pack no se han podido leer y su posición queda vacía.</p>` : ''}
      ${r.samples.converted ? html`<p class="note">${r.samples.converted} sample(s) no estaban a 48 kHz · 16 bit · mono y se han convertido.</p>` : ''}
      ${r.pack.warnings.length ? html`<p class="note" style="color:var(--warn)">${r.pack.warnings.join(' · ')}</p>` : ''}`, [{ label: 'Cerrar', value: null }]);
  });
}

// ---------- la ventana del pack ----------
function ctpBodyHTML(b) {
  const x = lib.ctpInfo(b), iss = lib.bankIssues(b), drop = new Set(b.kit?.drop || []);
  const sKits = lib.kits.filter((k) => k.samples.some(Boolean)), pKits = lib.kits.filter((k) => k.projects.some(Boolean));
  const kitLine = (k) => { const t = ctpTotals(k.samples); return `${t.n} samples · ${ctpSec(t.total)} s`; };
  const sid = x.sk?.id || '', pid = x.pk?.id || '';
  const pct = Math.min(100, (x.totals.total / CTP.MAX_TOTAL_S) * 100);
  const kitS = x.sk ? x.sk.samples.map((s, i) => [s, i]).filter(([s]) => s) : [];
  return html`<div class="ctp" data-bank="${b.id}">
    <div class="expo">
      <span class="lbl">Nombre</span><div><input class="field" id="ctpName" maxlength="32" value="${b.ctpName || b.name}" aria-label="Nombre del pack"></div>
      <span class="lbl">Patches</span><div><b>${x.patches} de 128</b> <span class="note">en el orden del mapa, con la versión de cada sonido${x.patches < 128 ? '; los huecos van como «Initial Patch»' : ''}</span>${iss.dups.length ? html`<div class="note" style="color:var(--warn)">${iss.dups.length} sonido(s) repetido(s) en el mapa.</div>` : ''}</div>
      <span class="lbl">Samples</span><div>
        ${sKits.map((k) => html`<label class="exopt"><input type="radio" name="ctps" class="ctp-s" value="${k.id}" ${k.id === sid ? 'checked' : ''}><span><b>«${k.name}»</b><span class="note">${kitLine(k)}${k.from === 'pack' ? ' · de un pack de Components' : ' · de tus archivos'}</span></span></label>`)}
        <label class="exopt"><input type="radio" name="ctps" class="ctp-s" value="" ${sid ? '' : 'checked'}><span><b>Ninguno</b><span class="note">las pistas Drum se quedan sin samples en este pack</span></span></label>
        <div class="row2" style="margin-top:4px"><button class="btn small" data-act="ctpAddKit">+ Añadir samples…</button><span class="note">otro pack, un .zip o archivos de audio; el número de delante del nombre elige el slot</span></div>
        ${x.missing.samples ? html`<p class="note" style="color:var(--warn)">Los samples que elegiste para este pack no están en este navegador (la copia de seguridad no lleva audio): vuelve a añadirlos.</p>` : ''}
        ${x.sk ? html`<div class="ctpbud ${x.totals.over ? 'over' : ''}"><div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div><span class="mono">${ctpSec(x.totals.total)} s de ${ctpSec(CTP.MAX_TOTAL_S)} s · ${x.totals.n} de 64</span></div>
          ${x.totals.over ? html`<p class="note" style="color:var(--err)">Pasa de ${ctpSec(CTP.MAX_TOTAL_S)} s: la Circuit Tracks no lo cargaría entero. Quita samples (✕) hasta que quepa.</p>` : ''}
          <details class="ctpsl" ${x.totals.over ? 'open' : ''}><summary class="note">Ver los samples</summary><table class="t">${kitS.map(([s, i]) => html`<tr class="${drop.has(i) ? 'off' : ''}"><td class="num mono">${i + 1}</td><td>${s.name}${s.conv ? html` <span class="note">convertido</span>` : ''}${s.trimmed ? html` <span class="note">recortado a ${ctpSec(CTP.MAX_SAMPLE_S)} s</span>` : ''}</td><td class="num mono">${ctpSec(s.sec)} s</td><td class="num"><button class="btn small ghost" data-act="ctpPlay" data-k="${i}" aria-label="Escuchar ${s.name}">▶</button><button class="btn small ghost" data-act="ctpDrop" data-k="${i}" title="${drop.has(i) ? 'Volver a ponerlo en este pack' : 'Quitarlo de este pack'}" aria-label="${drop.has(i) ? 'Volver a poner' : 'Quitar'} ${s.name}">${drop.has(i) ? '↺' : '✕'}</button></td></tr>`)}</table></details>` : ''}
      </div>
      <span class="lbl">Proyectos</span><div>
        ${pKits.map((k) => html`<label class="exopt"><input type="radio" name="ctpp" class="ctp-p" value="${k.id}" ${k.id === pid ? 'checked' : ''}><span><b>Los de «${k.name}»</b><span class="note">${k.projects.filter(Boolean).length} proyecto(s)</span></span></label>`)}
        <label class="exopt"><input type="radio" name="ctpp" class="ctp-p" value="" ${pid ? '' : 'checked'}><span><b>Vacíos</b><span class="note">64 proyectos sin nada grabado</span></span></label>
        ${x.missing.projects ? html`<p class="note" style="color:var(--warn)">Los proyectos de este pack no están en este navegador: vuelve a abrir el pack.</p>` : ''}
        ${x.changes.length ? html`<div class="ctpwarn"><p class="note" style="color:var(--warn)">Estos proyectos tocarían otra cosa: usan slots cuyo contenido ya no es el del pack del que vienen.</p><ul class="note">${x.changes.slice(0, 8).map((c) => html`<li>Proyecto ${c.slot + 1}${c.name ? ` «${c.name}»` : ''}: ${c.patches.length ? `patch ${ctpList(c.patches.map((s) => s + 1))}` : ''}${c.patches.length && c.samples.length ? ' · ' : ''}${c.samples.length ? `sample ${ctpList(c.samples.map((s) => s + 1))}` : ''}</li>`)}${x.changes.length > 8 ? html`<li>y ${x.changes.length - 8} más</li>` : ''}</ul></div>` : ''}
      </div>
    </div>
    <p class="note" style="margin-top:12px">En Components: Packs → Upload Pack, y desde allí envíalo a la Circuit Tracks. Al enviarlo, el pack del equipo pasa a tener estos patches, samples y proyectos.</p>
    <div class="row2" style="justify-content:flex-end;margin-top:6px"><button class="btn primary" data-act="ctpGo" ${x.totals.over ? 'disabled' : ''}>⤓ Descargar .circuittrackspack</button></div>
  </div>`;
}
const ctpRefresh = () => { const el = document.querySelector('.modal .ctp'); if (!el) return; const b = lib.banks.find((x) => x.id === el.dataset.bank); if (b) el.outerHTML = ctpBodyHTML(b).s; };
function ctpModal() {
  const b = ctpBank(); if (!b) return;
  b.kit = b.kit || { samples: null, projects: null, drop: [] };
  return modal(`Pack para Components · «${b.name}»`, ctpBodyHTML(b), [{ label: 'Cerrar', value: null }]).then(() => rerender());
}
async function ctpSave(b) { await lib.saveBank(b); await lib.gcKits(); ctpRefresh(); }
document.addEventListener('change', async (e) => {
  const el = e.target, box = el.closest?.('.modal .ctp'); if (!box) return;
  const b = lib.banks.find((x) => x.id === box.dataset.bank); if (!b) return;
  b.kit = b.kit || { samples: null, projects: null, drop: [] };
  if (el.id === 'ctpName') { b.ctpName = ctpName(el.value, 32) || null; await lib.saveBank(b); return; }
  if (el.classList.contains('ctp-s')) { b.kit.samples = el.value || null; b.kit.drop = []; await ctpSave(b); }
  if (el.classList.contains('ctp-p')) { b.kit.projects = el.value || null; await ctpSave(b); }
});
let ctpAudio = null, ctpAC = null;
Object.assign(A, {
  ctpOpenModal: () => ctpModal(),
  ctpOpen: () => ctpOpen(),
  ctpAddKit: () => {
    const box = document.querySelector('.modal .ctp'), b = box && lib.banks.find((x) => x.id === box.dataset.bank); if (!b) return;
    ctpPick('ctpKitIn', '.circuittrackspack,.zip,.wav,.wave,.aif,.aiff,.mp3,.flac,.ogg,.m4a,audio/*', true, async (fs) => {
      toast('Preparando los samples…', 1500);
      const loose = fs.filter((f) => !/\.(zip|circuittrackspack)$/i.test(f.name)), nm = loose.length === fs.length ? ctpSampleName(fs[0].name) + (fs.length > 1 ? ` + ${fs.length - 1}` : '') : '';
      let r; try { r = await lib.ctpKitFromFiles(await ctpRead(fs), { convert: ctpConvert, name: nm }); } catch (e) { toast('No se pudieron leer: ' + e.message, 8000); return; }
      if (!r.kit) { toast('Ninguno de esos archivos es un sample que se pueda usar', 6000); return; }
      b.kit = { ...(b.kit || {}), samples: r.kit.id, drop: [] }; await ctpSave(b);
      const n = r.kit.samples.filter(Boolean).length, rp = r.report;
      toast(`${n} sample(s) en el pack${rp.converted ? ` · ${rp.converted} convertido(s) a 48 kHz · 16 bit · mono` : ''}${rp.trimmed ? ` · ${rp.trimmed} recortado(s)` : ''}${rp.extra ? ` · ${rp.extra} no caben (64 como mucho)` : ''}${rp.skipped.length ? ` · ${rp.skipped.length} sin usar` : ''}`, 6000);
    });
  },
  ctpDrop: async (el) => {
    const box = el.closest('.ctp'), b = box && lib.banks.find((x) => x.id === box.dataset.bank); if (!b) return;
    const i = +el.dataset.k, d = new Set(b.kit?.drop || []); d.has(i) ? d.delete(i) : d.add(i);
    b.kit.drop = [...d].sort((x, y) => x - y); await lib.saveBank(b); ctpRefresh();
    const det = document.querySelector('.modal .ctpsl'); if (det) det.open = true;
  },
  ctpPlay: async (el) => {
    const box = el.closest('.ctp'), b = box && lib.banks.find((x) => x.id === box.dataset.bank), k = b && lib.kitById(b.kit?.samples); if (!k) return;
    const [r] = await lib.store.getMany('kitdata', [`${k.id}:s${+el.dataset.k}`]); if (!r) return;
    try {
      ctpAudio?.stop?.(); const ac = (ctpAC = ctpAC || new AudioContext()), buf = await ac.decodeAudioData(r.bytes.slice().buffer);
      const src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination); src.start(); ctpAudio = src;
    } catch { toast('No se puede escuchar aquí'); }
  },
  ctpGo: async () => {
    const box = document.querySelector('.modal .ctp'), b = box && lib.banks.find((x) => x.id === box.dataset.bank); if (!b) return;
    const name = $('#ctpName', box)?.value; if (name != null) b.ctpName = ctpName(name, 32) || null;
    const out = await lib.ctpBuild(b, b.ctpName || b.name);
    if (out.info.totals.over) { toast(`Pasa de ${ctpSec(CTP.MAX_TOTAL_S)} s de samples: quita alguno`); return; }
    await lib.saveBank(b);
    download(`${safeFile(out.index.name)}.circuittrackspack`, out.bytes, 'application/zip');
    const ns = out.index.samples.filter((s) => s.name).length;
    toast(`«${out.index.name}.circuittrackspack»: ${out.info.patches} patches, ${ns} samples${out.info.pk ? `, los proyectos de «${out.info.pk.name}»` : ''}. En Components: Packs → Upload Pack.${out.lost ? ` Faltaban ${out.lost} archivo(s) del kit.` : ''}`, 7000);
    box.closest('.modal')?.querySelector('.mfoot [data-i="0"]')?.click();
  },
});
// Línea del mapa: qué samples y proyectos lleva el pack para Components.
function ctpLineHTML(b) {
  const x = lib.ctpInfo(b);
  const s = x.sk ? `«${x.sk.name}» · ${x.totals.n} · ${ctpSec(x.totals.total)} s de ${ctpSec(CTP.MAX_TOTAL_S)} s` : 'ninguno';
  const p = x.pk ? `«${x.pk.name}» · ${x.projects}` : 'vacíos';
  return html`<div class="ctpline note"><span><b>Para Components</b> · samples: <span class="${x.totals.over ? 'warn' : ''}">${s}</span> · proyectos: ${p}${x.changes.length ? html` · <span class="warn">${x.changes.length} proyecto(s) tocarían otra cosa</span>` : ''}</span><button class="btn small ghost" data-act="ctpOpenModal">Samples y proyectos…</button></div>`;
}
