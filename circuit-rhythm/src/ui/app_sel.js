// ui/app_sel.js — v2.12: varios samples a la vez, como en la herramienta de Tracks (3.17–3.18), y etiquetas en bloque.
//  · Seleccionar: «☑ Seleccionar los N» o Ctrl+A (la lista con su filtro), Ctrl+clic uno, Mayús+clic un tramo, Esc quita.
//  · Con la selección (pie de la lista): aceptar las propuestas, sugeridas en bloque, regenerar etiquetas, carpeta y
//    etiquetas, eliminar, valorar y favoritos, escuchar, al pack, exportar y «Más…» (categoría, tipo, descartar, volver a medir,
//    añadir los parecidos, acortar loops, .csv). Intro, 1–5, 0, F, Alt+0 y Supr hacen lo mismo con el teclado.
//  · Sugeridas en bloque: las de cada sample agrupadas por etiqueta; marcadas las seguras; cada una solo donde se sugiere
//    y, abriendo «ver», quitando los samples que no quieras. Un solo cambio: Ctrl+Z lo deshace.
//  · Regenerar etiquetas: vuelve a medir (si hace falta) y a calcular, y enseña qué añadiría y qué quitaría antes de
//    tocar nada. Solo quita las automáticas (puestas desde las sugeridas); las tuyas no se tocan nunca.
//  · Deshacer: los cambios en bloque (y los de las sugeridas) se deshacen con Ctrl+Z, junto con la papelera.
import { nearestIds } from '../core/map.js';
import { nameInfo, CATS } from '../core/classify.js';

// ---------- deshacer ----------
// Cada cambio guarda cómo estaban los samples que toca (su ficha de usuario) y, si aprende, las reglas aprendidas.
S.undo = [];
function snap(list, label, { learned = false } = {}) {
  list = list.filter(Boolean); if (!list.length) return;
  S.undo.push({ at: Date.now(), label, recs: list.map((s) => [s.id, JSON.stringify(s.user || {})]), learned: learned ? JSON.stringify(S.learned || {}) : null });
  if (S.undo.length > 30) S.undo.shift();
}
const undoBtn = () => ` <button class="btn small ghost" data-act="undo-last">${t('Deshacer')} · Ctrl Z</button>`;
async function undoMeta() {
  const e = S.undo.pop(); if (!e) return;
  const ch = [];
  for (const [id, u] of e.recs) { const s = S.byId[id]; if (!s) continue; s.user = JSON.parse(u); ch.push(s); }
  if (e.learned != null) { S.learned = JSON.parse(e.learned); await saveLearned(); }
  invalidateAll(); await saveSamples(ch);
  renderAll(); toast(t('Deshecho: {l}', { l: esc(e.label) }), 'ok', 2500);
}
// Lo último que se hizo: un cambio de etiquetas, valoración… o llevar algo a la papelera
async function undoLast() {
  const m = S.undo[S.undo.length - 1], tr = (S.trash || [])[0];
  if (m && (!tr || m.at >= tr.at)) return undoMeta();
  return undoTrash();
}

// ---------- la selección ----------
// En el orden de la lista; los que el filtro esconde, al final
function selIds() {
  const order = filtered().map((s) => s.id).filter((id) => S.multi.has(id)), seen = new Set(order);
  return [...order, ...[...S.multi].filter((id) => !seen.has(id) && S.byId[id])];
}
const selSamples = () => selIds().map((id) => S.byId[id]).filter(Boolean);
const nSmp = (n) => (n === 1 ? t('1 sample') : t('{n} samples', { n: n.toLocaleString(LOCALE) }));
const allIds = () => S.samples.filter((s) => !s.user?.discard).map((s) => s.id);
function selectAll() {
  const l = filtered(); for (const s of l) S.multi.add(s.id);
  renderView(); toast(t('{n} seleccionados · Esc para quitar', { n: S.multi.size }), 'ok', 1600);
}
function clearSel() { S.multi.clear(); if (S.f.flag === 'sel') S.f.flag = 'all'; renderView(); }

// ---------- pie de la lista ----------
function libFootHTML(list) {
  const n = S.multi.size, all = list.length;
  const count = `<span>${t('{n} de {m}', { n: all.toLocaleString(LOCALE), m: S.samples.length.toLocaleString(LOCALE) })}</span>`;
  const exp = `<button class="btn small ghost" data-act="lib-export" title="${t('Exportar en lote la selección o la lista filtrada: tal cual, como el original con tus cortes o para Circuit Rhythm (08 Datos)')}">⤓ ${t('Exportar…')}</button>`;
  if (!n) return `<div class="listfoot">${count}${all ? `<button class="btn small" data-act="sel-all" title="${t('Ctrl+A · todos los de la lista, con el filtro que tengas')}">☑ ${t('Seleccionar los {n}', { n: all.toLocaleString(LOCALE) })}</button>` : ''}<span class="dim">${t('Ctrl+clic: varios · Mayús+clic: un tramo')}</span><span class="grow"></span>${exp}<button class="btn small ghost" data-act="lib-csv" title="${t('La lista filtrada en una hoja de cálculo: ruta, categoría, subcarpeta, tipo, etiquetas, valoración, lo medido y en qué packs está')}">CSV</button></div>`;
  const ps = selSamples(), r0 = ps.length && ps.every((s) => (s.user?.rating || 0) === (ps[0].user?.rating || 0)) ? ps[0].user?.rating || 0 : -1;
  const allFav = ps.length && ps.every((s) => s.user?.fav), allDisc = ps.length && ps.every((s) => s.user?.discard);
  const packOpts = `<option value="">${t('Al pack…')}</option>${S.pack ? `<option value="cur">${t('Añadir a «{p}»', { p: esc(S.pack.name) })}</option>` : ''}<option value="new">${t('Pack nuevo con estos {n}', { n: Math.min(n, 128) })}</option>
    ${S.packs.filter((p) => p !== S.pack).length ? `<optgroup label="${t('Añadir a')}">${S.packs.filter((p) => p !== S.pack).map((p) => `<option value="p:${p.id}">${esc(p.name)} · ${t('{n} libres', { n: p.slots.filter((x) => !x).length })}</option>`).join('')}</optgroup>` : ''}`;
  const moreOpts = `<option value="">${t('Más…')}</option><optgroup label="${t('Categoría')}">${CATS.map((c) => `<option value="cat:${c.id}">${catLabel(c.id)}</option>`).join('')}</optgroup><option value="near">${t('Añadir los 25 más parecidos')}</option><option value="measure">${t('Volver a medir el audio')}</option>
    <optgroup label="${t('Tipo')}"><option value="kind:loop">${t('Loop')}</option><option value="kind:oneshot">${t('One-shot')}</option><option value="kind:">${t('Automático')}</option></optgroup>
    <option value="discard">${allDisc ? t('Quitar «Descartado»') : t('Marcar «Descartado»')}</option><option value="short">${t('Acortar loops…')}</option><option value="csv">${t('Hoja de cálculo (.csv)')}</option>`;
  return `<div class="listfoot multi">
    <div class="lrow"><b>${t('{n} seleccionados', { n: n.toLocaleString(LOCALE) })}</b>${n < all ? `<button class="lk" data-act="sel-all" title="Ctrl+A">${t('Todos ({n})', { n: all.toLocaleString(LOCALE) })}</button>` : ''}<button class="lk" data-act="multi-clear" title="Esc">${t('Ninguno')}</button><span class="grow"></span><button class="lk ${S.f.flag === 'sel' ? 'on' : ''}" data-act="sel-only">${S.f.flag === 'sel' ? t('Ver toda la lista') : t('Ver solo estos')}</button></div>
    <div class="lrow"><button class="btn small primary" data-act="sel-accept" title="${t('Intro · la categoría y la subcarpeta propuestas de los que aún no tienen las tuyas (los dudosos no)')}">✓ ${t('Aceptar propuestas')}</button><button class="btn small" data-act="sel-sug" title="${t('Alt+0 · las sugeridas de cada uno, agrupadas por etiqueta, para marcar y aplicar')}">${t('Sugeridas…')}</button><button class="btn small" data-act="sel-regen" title="${t('Volver a medir y a calcular las etiquetas, y quitar las automáticas que ya no se sugieren')}">↻ ${t('Regenerar…')}</button><button class="btn small" data-act="multi-org">${t('Carpeta y etiquetas…')}</button><button class="btn small danger" data-act="sel-del" title="${t('Supr · a la papelera (Ctrl+Z deshace)')}">${t('Eliminar')}</button></div>
    <div class="lrow">${r0 > 0 ? `<button class="lk" data-act="sel-rate" data-n="0" title="0">${t('quitar')}</button>` : r0 < 0 ? `<span class="dim" title="${t('Los seleccionados tienen valoraciones distintas')}">${t('varias')}</span>` : ''}<span class="bstars" role="group" aria-label="${t('Valorar los seleccionados')}" title="${t('Valorar los seleccionados · teclas 1–5')}">${[1, 2, 3, 4, 5].map((k) => `<button class="${k <= r0 ? 'on' : ''}" data-act="sel-rate" data-n="${k}" aria-label="${'★'.repeat(k)}">★</button>`).join('')}</span><button class="btn small ${allFav ? 'on' : ''}" data-act="sel-fav" title="${allFav ? t('Quitar de favoritos') : t('Favoritos')} · F" aria-label="${t('Favoritos')}">♥</button>
      <span class="grow"></span><button class="btn small" data-act="multi-listen">▶ ${t('Escuchar')}</button><select class="selact" data-sel="pack" aria-label="${t('Al pack')}">${packOpts}</select>${exp}<select class="selact" data-sel="more" aria-label="${t('Más acciones')}">${moreOpts}</select></div></div>`;
}
function paintFoot() { const f = document.getElementById('libfoot'); if (f && S.view === 'library') f.innerHTML = libFootHTML(filtered()); }

// ---------- en bloque ----------
// Mientras se cambian muchos a la vez, las normas de las sugeridas no se recalculan en cada uno
async function frozen(fn) { S._frozen = true; try { return await fn(); } finally { S._frozen = false; } }
const live = (l) => l.filter((s) => s && !s.user?.discard);

// La categoría y la subcarpeta propuestas, a los que aún no tienen las tuyas. Los dudosos se quedan para escucharlos.
async function bulkAccept(ids) {
  const plan = [], doubt = [];
  for (const s of live(ids.map((id) => S.byId[id]))) {
    const c = clsOf(s), needCat = !s.user?.cat;
    if (needCat && (!c.cat || ['doubt', 'none'].includes(c.cert))) { if (c.cat || c.cert === 'doubt') doubt.push(s); continue; }
    const sub = !s.user?.sub ? propsOf(s).sub?.id || null : null;
    if (needCat || sub) plan.push({ s, cat: needCat ? c.cat : null, sub });
  }
  if (!plan.length) { toast(doubt.length ? t('Nada que aceptar: {n} son dudosos o no tienen pistas (escúchalos para decidir).', { n: doubt.length }) : t('Nada que aceptar: ya tienen tu categoría y su subcarpeta.'), 'warn', 4500); return; }
  snap(plan.map((p) => p.s), t('Aceptar las propuestas de {n} samples', { n: plan.length }), { learned: true });
  await frozen(() => { for (const { s, cat, sub } of plan) {
    if (cat) { assignCat(s, cat); s.user.heard = true; }
    const c2 = catFor(s); if (sub && !s.user.sub && c2 && taxOf(c2).some((x) => x.id === sub)) s.user.sub = sub;
  } });
  saveLearned(); invalidateAll(); await saveSamples(plan.map((p) => p.s));
  renderAll();
  toast(t('Propuesta aceptada en {s}', { s: nSmp(plan.length) }) + (doubt.length ? ' · ' + t('dudosos sin tocar: {n}', { n: doubt.length }) : '') + undoBtn(), 'ok', 7000);
}
async function bulkRate(n) {
  const l = selSamples(); if (!l.length) return;
  const v = n && l.every((s) => (s.user?.rating || 0) === n) ? 0 : n;
  snap(l, v ? t('Valoración {v} en {n} samples', { v, n: l.length }) : t('Sin valoración en {n} samples', { n: l.length }));
  for (const s of l) s.user.rating = v;
  await saveSamples(l); refresh(); paintFoot();
  toast((v ? '★'.repeat(v) + ' · ' + t('{n} samples', { n: l.length }) : t('Sin valoración · {n} samples', { n: l.length })) + undoBtn(), 'ok', 4000);
}
async function bulkFav() {
  const l = selSamples(); if (!l.length) return;
  const on = !l.every((s) => s.user?.fav);
  snap(l, on ? t('Favoritos: {n}', { n: l.length }) : t('Quitados de favoritos: {n}', { n: l.length }));
  for (const s of l) s.user.fav = on;
  await saveSamples(l); refresh(); paintFoot();
  toast((on ? t('♥ {n} en favoritos', { n: l.length }) : t('{n} quitados de favoritos', { n: l.length })) + undoBtn(), 'ok', 4000);
}
async function bulkDiscard() {
  const l = selSamples(); if (!l.length) return;
  const on = !l.every((s) => s.user?.discard);
  snap(l, on ? t('Descartados: {n}', { n: l.length }) : t('Sin descartar: {n}', { n: l.length }));
  for (const s of l) s.user.discard = on;
  invalidateAll(); await saveSamples(l); renderView();
  toast((on ? t('{n} marcados «Descartado»', { n: l.length }) : t('{n} sin «Descartado»', { n: l.length })) + undoBtn(), 'ok', 4000);
}
// La misma categoría para todos (como pulsar su tecla en cada uno, sin pasar al siguiente)
async function bulkCat(cat) {
  const l = selSamples(); if (!l.length || !cat) return;
  snap(l, t('{c} en {s}', { c: catLabel(cat), s: nSmp(l.length) }), { learned: true });
  await frozen(() => { for (const s of l) { assignCat(s, cat); s.user.heard = true; } });
  saveLearned(); invalidateAll(); await saveSamples(l); renderAll();
  toast(t('{c} en {s}', { c: `<b>${catLabel(cat)}</b>`, s: nSmp(l.length) }) + undoBtn(), 'ok', 5000);
}
async function bulkKind(kind) {
  const l = selSamples(); if (!l.length) return;
  snap(l, t('Tipo en {n} samples', { n: l.length }), { learned: true });
  await frozen(() => { for (const s of l) { if (kind) s.user.kind = kind; else delete s.user.kind; invalidateAll(); placeUser(s, null, { keepSub: true }); } });
  invalidateAll(); await saveSamples(l); renderView();
  toast(t('{n} samples: {k}', { n: l.length, k: kind === 'loop' ? t('Loop') : kind === 'oneshot' ? t('One-shot') : t('tipo automático') }) + undoBtn(), 'ok', 4000);
}
function bulkDelete() {
  const n = S.multi.size; if (!n) return;
  if (n <= 50) { trashSamples(selIds()); return; }
  modal(`<h2>${t('¿Llevar {n} samples a la papelera?', { n })}</h2><p class="note">${t('Salen de la biblioteca y de los packs. Se recuperan con Ctrl+Z o desde Papelera.')}</p>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-act="modal-close">${t('Cancelar')}</button><button class="btn danger" data-act="sel-del-ok">${t('Eliminar')}</button></div>`);
}
async function bulkPack(v) {
  const l = live(selSamples()), skipped = S.multi.size - l.length; if (!l.length) return;
  if (v === 'new') { await newPack(); }
  else if (v.startsWith('p:')) { const p = S.packs.find((x) => x.id === v.slice(2)); if (!p) return; S.pack = p; S.packSel = null; S.history = []; await S.lib.kvSet('packId', p.id); }
  else if (v !== 'cur') return;
  await addToPack(l.map((s) => s.id));
  if (skipped) toast(t('{n} descartados no se añaden', { n: skipped }), 'warn', 3000);
}
// Volver a medir el audio (lo nuevo de la 2.12 necesita la medición v6)
async function remeasure(list) {
  const b = startBusy(t('Midiendo de nuevo {n} samples', { n: list.length }), list.length), done = [];
  let bad = 0, n = 0;
  for (let i = 0; i < list.length; i++) {
    if (b.cancel) break;
    const s = list[i]; b.step(i, s.path);
    try {
      const u8 = await bytesOf(s);
      S.decCache.delete(s.id); await analyzeInto(s, u8);
      delete s.rep; delete s._cls; delete s._clsKey; s.info = nameInfo(s.name);
      done.push(s); n++;
    } catch { bad++; }
    if (done.length >= 20) await saveSamples(done.splice(0));
    else if (i % 4 === 3) await yieldUI();
  }
  if (done.length) await saveSamples(done);
  b.done(); invalidateAll();
  return { n, bad, cancelled: b.cancel };
}
async function bulkMeasure(list) {
  const r = await remeasure(list); renderAll();
  toast(t('Medidos de nuevo: {s}.', { s: nSmp(r.n) }) + (r.bad ? ` <span class="warn">${t('No se pudieron leer: {n} (¿carpeta por reconectar o archivo movido?).', { n: r.bad })}</span>` : '') + (r.cancelled ? ' ' + t('Detenido.') : ''), r.bad ? 'warn' : 'ok', 6000);
  return r;
}
async function bulkMore(v) {
  const l = selSamples(); if (!l.length) return;
  if (v === 'near') { const near = nearestIds(mapZ(), new Set(S.multi), 25); near.forEach((x) => S.multi.add(x.id)); renderView(); toast(t('Añadidos {n} parecidos.', { n: near.length }), 'ok', 2500); }
  else if (v === 'measure') await bulkMeasure(l);
  else if (v.startsWith('kind:')) await bulkKind(v.slice(5) || null);
  else if (v.startsWith('cat:')) await bulkCat(v.slice(4));
  else if (v === 'discard') await bulkDiscard();
  else if (v === 'short') { S.shortScope = 'sel'; S.libMode = 'short'; renderView(); }
  else if (v === 'csv') { download(filteredCSV(l), `Circuit Rhythm · ${l.length} samples.csv`, 'text/csv;charset=utf-8'); toast(t('Hoja de cálculo con {n} samples', { n: l.length }), 'ok', 2500); }
}

// ---------- sugeridas en bloque y regenerar ----------
// Una fila por etiqueta (y por lo que se haría: añadir, quitar una automática, quitar una de antes de la 2.12) con los
// samples a los que afecta. BS es el estado de la ventana.
const SAFE = 0.72;
const BS = { ids: [], groups: [], pick: new Set(), off: new Map(), open: null, regen: null };
const BS_OP = { add: 0, del: 1, old: 2 };
async function sugModal(ids, { regen = null } = {}) {
  ids = [...new Set(ids)].filter((id) => S.byId[id] && !S.byId[id].user?.discard);
  if (!ids.length) { toast(t('No hay samples a los que sugerir etiquetas.'), 'warn', 2500); return; }
  if (ids.length > 300) { toast(t('Calculando las sugeridas de {n} samples…', { n: ids.length }), 'ok', 1800); await yieldUI(); }
  const groups = new Map();
  const add = (op, tag, s, why, sc, srcs) => {
    const k = op + '|' + tag; let g = groups.get(k);
    if (!g) groups.set(k, (g = { k, op, tag, ids: [], why: new Map(), strong: 0, src: {} }));
    g.ids.push(s.id); g.why.set(s.id, why); if (sc >= SAFE) g.strong++; for (const x of srcs) g.src[x] = (g.src[x] || 0) + 1;
  };
  for (let i = 0; i < ids.length; i++) {
    const s = S.byId[ids[i]];
    if (!regen) for (const x of propsOf(s).tags) add('add', x.tag, s, tagWhy(x), x.score, x.srcs);
    else {
      const cat = catFor(s) || clsOf(s).cat, au = autoOf(s), lg = regen.legacy ? legacyOf(s) : [], has = tagsOf(s);
      const own = has.filter((x) => !au.includes(x) && !lg.includes(x));
      const fresh = sugFor(s, cat, { have: own, no: regen.ignoreNo ? [] : s.user?.tagNo || [], max: 40 }), fs = new Set(fresh.map((x) => x.tag));
      for (const x of fresh) if (!has.includes(x.tag)) add('add', x.tag, s, tagWhy(x), x.score, x.srcs);
      if (regen.drop) for (const tg of au) if (!fs.has(tg)) add('del', tg, s, t('puesta desde las sugeridas; ya no se sugiere'), 1, ['auto']);
      for (const tg of lg) if (!au.includes(tg) && !fs.has(tg)) add('old', tg, s, t('de antes de la 2.12; ya no se sugiere'), 0, ['old']);
    }
    if (i % 150 === 149) await yieldUI();
  }
  BS.groups = [...groups.values()].sort((a, b) => BS_OP[a.op] - BS_OP[b.op] || b.ids.length - a.ids.length || a.tag.localeCompare(b.tag));
  BS.ids = ids; BS.regen = regen; BS.off = new Map(); BS.open = null;
  BS.pick = new Set(BS.groups.filter(bsSafe).map((g) => g.k));
  if (!BS.groups.length) { toast(regen ? t('Nada que cambiar: las etiquetas de estos samples están al día.') : t('No hay etiquetas que sugerir para estos samples.'), 'ok', 3500); return; }
  modal(bsHTML(), 'wide');
  bsSum();
}
// Marcadas de entrada: las que son seguras en al menos la mitad de sus samples, y quitar las automáticas
const bsSafe = (g) => (g.op === 'add' ? g.strong * 2 >= g.ids.length : g.op === 'del');
const SRC_OF = () => ({ name: t('nombre'), sound: t('sonido'), coll: t('colección'), learn: t('aprendido'), auto: t('automática'), old: t('antes de la 2.12') });
function bsRowHTML(g) {
  const off = BS.off.get(g.k)?.size || 0, n = g.ids.length - off, SW = SRC_OF();
  const first = g.why.get(g.ids[0]) || '';
  return `<div class="bsrow ${g.op}" data-k="${esc(g.k)}"><label class="bsl"><input type="checkbox" class="bschk" data-k="${esc(g.k)}" ${BS.pick.has(g.k) ? 'checked' : ''}><span class="chip2 ${g.op === 'add' ? 'on' : 'del'}">${g.op === 'add' ? '＋' : '−'} ${esc(tagName(g.tag))}</span></label>
    <span class="mono bsn">${t('{n} de {m}', { n, m: BS.ids.length })}</span><span class="dim bssrc">${Object.entries(g.src).sort((a, b) => b[1] - a[1]).map(([k, c]) => `${SW[k] || k} ${c}`).join(' · ')}</span>
    <span class="dim bswhy" title="${esc(String(first).replace(/<[^>]+>/g, ''))}">${first}</span><button class="lk" data-act="bs-open" data-k="${esc(g.k)}">${BS.open === g.k ? t('cerrar') : t('ver')}</button></div>
    <div class="bsitems" data-k="${esc(g.k)}">${BS.open === g.k ? bsItemsHTML(g) : ''}</div>`;
}
function bsItemsHTML(g) {
  const off = BS.off.get(g.k) || new Set(), lim = 300;
  return g.ids.slice(0, lim).map((id) => { const s = S.byId[id]; return `<div class="bsit"><input type="checkbox" class="bsid" data-k="${esc(g.k)}" value="${id}" ${off.has(id) ? '' : 'checked'} aria-label="${esc(s.name)}"><button class="btn small ghost" data-act="o-play" data-id="${id}" aria-label="${t('Escuchar')}">▶</button><span class="nm">${esc(s.name)}</span><span class="dim">${g.why.get(id) || ''}</span></div>`; }).join('')
    + (g.ids.length > lim ? `<p class="muted">${t('… y {n} más', { n: g.ids.length - lim })}</p>` : '');
}
function bsHTML() {
  const R = BS.regen, sec = (op, title, note) => { const gs = BS.groups.filter((g) => g.op === op); return gs.length ? `<h3>${title} <span class="muted mono">${gs.length}</span></h3>${note ? `<p class="note" style="margin-top:0">${note}</p>` : ''}<div class="bslist">${gs.map(bsRowHTML).join('')}</div>` : ''; };
  return `<h2>${R ? t('Regenerar las etiquetas · {s}', { s: nSmp(BS.ids.length) }) : t('Etiquetas sugeridas · {s}', { s: nSmp(BS.ids.length) })}</h2>
    <p class="note">${t('Cada etiqueta se pone (o se quita) solo en los samples de su fila; con «ver» quitas los que no quieras. Marcadas, las más seguras. Todo es un solo cambio: Ctrl+Z lo deshace.')}</p>
    <div class="row" style="margin:8px 0"><button class="btn small" data-act="bs-mark" data-m="all">${t('Marcar todas')}</button><button class="btn small" data-act="bs-mark" data-m="safe">${t('Solo las seguras')}</button><button class="btn small" data-act="bs-mark" data-m="none">${t('Ninguna')}</button><span class="grow"></span><span id="bs-sum" class="muted"></span></div>
    ${sec('add', t('Añadir'), R ? '' : null)}
    ${sec('del', t('Quitar las automáticas que ya no se sugieren'), t('Se pusieron desde las sugeridas y, con lo medido y lo decidido ahora, ya no salen.'))}
    ${sec('old', t('Revisar las de antes de la 2.12'), t('Al decidir la categoría se añadían todas las sugeridas. Estas pudo ponerlas la herramienta (o tú) y ya no se sugieren: marca las que quieras quitar.'))}
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-act="modal-close">${t('Cancelar')}</button><button class="btn primary" data-act="bs-apply">${t('Aplicar las marcadas')}</button></div>`;
}
function bsCounts() {
  let a = 0, d = 0; const ids = new Set();
  for (const g of BS.groups) { if (!BS.pick.has(g.k)) continue; const off = BS.off.get(g.k); for (const id of g.ids) { if (off?.has(id)) continue; ids.add(id); if (g.op === 'add') a++; else d++; } }
  return { a, d, n: ids.size };
}
function bsSum() {
  const el = document.getElementById('bs-sum'); if (!el) return;
  const c = bsCounts();
  el.textContent = c.n ? [c.a ? t('Añadir: {n}', { n: c.a }) : '', c.d ? t('Quitar: {n}', { n: c.d }) : '', t('en {s}', { s: nSmp(c.n) })].filter(Boolean).join(' · ') : t('Nada marcado');
}
async function bsApply() {
  const plan = new Map();
  for (const g of BS.groups) {
    if (!BS.pick.has(g.k)) continue; const off = BS.off.get(g.k);
    for (const id of g.ids) { if (off?.has(id)) continue; const p = plan.get(id) || plan.set(id, { add: [], del: [] }).get(id); (g.op === 'add' ? p.add : p.del).push(g.tag); }
  }
  const list = [...plan.keys()].map((id) => S.byId[id]).filter(Boolean);
  const clearNo = BS.regen?.ignoreNo ? BS.ids.map((id) => S.byId[id]).filter((s) => s?.user?.tagNo?.length) : [];
  if (!list.length && !clearNo.length) { closeModal(); toast(t('Nada que aplicar'), 'warn', 2000); return; }
  const touched = [...new Set([...list, ...clearNo])], c = bsCounts();
  snap(touched, BS.regen ? t('Regenerar las etiquetas de {n} samples', { n: touched.length }) : t('Etiquetas sugeridas en {n} samples', { n: touched.length }));
  for (const s of list) { const p = plan.get(s.id); for (const tg of p.del) removeTagFrom(s, tg); if (p.add.length) addTagsTo(s, p.add, { auto: true }); }
  for (const s of clearNo) delete s.user.tagNo;
  invalidateAll(); await saveSamples(touched); closeModal(); renderView();
  toast([c.a ? t('Etiquetas añadidas: {n}', { n: c.a }) : '', c.d ? t('quitadas: {n}', { n: c.d }) : '', t('en {s}', { s: nSmp(list.length) })].filter(Boolean).join(' · ') + undoBtn(), 'ok', 8000);
}
// Regenerar: primero las opciones; después, la misma ventana con lo que se añadiría y lo que se quitaría
function regenModal(ids) {
  const l = live(ids.map((id) => S.byId[id])); if (!l.length) return;
  const old = l.filter((s) => s.analysis && !s.analysis.error && (s.analysis.v || 0) < 6).length;
  const withAuto = l.filter((s) => autoOf(s).length).length, withOld = l.filter((s) => legacyOf(s).some((x) => !autoOf(s).includes(x))).length, withNo = l.filter((s) => s.user?.tagNo?.length).length;
  S._rgIds = l.map((s) => s.id);
  const opt = (id, on, title, note) => `<label class="rgopt"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span><b>${title}</b><span class="muted">${note}</span></span></label>`;
  modal(`<h2>${t('Regenerar las etiquetas · {s}', { s: nSmp(l.length) })}</h2>
    <p class="note">${t('Vuelve a calcular las sugeridas con lo medido y con lo que ya has decidido, y te enseña qué añadiría y qué quitaría antes de tocar nada. Las etiquetas que pusiste tú no se quitan nunca.')}</p>
    ${opt('rg-measure', old > 0, t('Volver a medir el audio'), old ? t('Medidos con una versión anterior: {n}. Sin volver a medirlos no tienen las etiquetas nuevas (envolvente, tono, ritmo y compases).', { n: old }) : t('Todos tienen la medición al día; vuelve a medir si han cambiado los archivos.'))}
    ${opt('rg-drop', true, t('Quitar las automáticas que ya no se sugieren'), t('Samples con etiquetas puestas desde las sugeridas: {n}.', { n: withAuto }))}
    ${withOld ? opt('rg-old', true, t('Revisar las de antes de la 2.12'), t('Samples con etiquetas que pudo poner la herramienta (al decidir la categoría se añadían todas las sugeridas): {n}. Las que ya no se sugieren salen sin marcar, para que elijas.', { n: withOld })) : ''}
    ${opt('rg-no', false, t('Volver a sugerir las que descartaste con ✕'), t('Samples con sugeridas descartadas: {n}.', { n: withNo }))}
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-act="modal-close">${t('Cancelar')}</button><button class="btn primary" data-act="rg-go">${t('Calcular')}</button></div>`);
}
async function regenGo() {
  const q = (id) => !!document.getElementById(id)?.checked;
  const measure = q('rg-measure'), regen = { drop: q('rg-drop'), legacy: q('rg-old'), ignoreNo: q('rg-no') }, ids = S._rgIds || [];
  closeModal();
  if (measure) { const r = await bulkMeasure(ids.map((id) => S.byId[id]).filter(Boolean)); if (r.cancelled) return; }
  await sugModal(ids, { regen });
}

// ---------- Ctrl K ----------
function selPaletteItems() {
  const n = S.multi.size;
  const lib = (fn) => () => { if (S.view !== 'library' || (S.libMode || 'list') !== 'list') { S.libMode = 'list'; go('library'); } fn(); };
  const sel = n ? [
    { label: t('Etiquetas sugeridas de los {n} seleccionados', { n }), hint: 'Alt 0', run: () => sugModal(selIds()) },
    { label: t('Regenerar las etiquetas de los {n} seleccionados', { n }), run: () => regenModal(selIds()) },
    { label: t('Aceptar las propuestas de los {n} seleccionados', { n }), hint: t('Intro'), run: () => bulkAccept(selIds()) },
    { label: t('Pack nuevo con los {n} seleccionados', { n }), run: () => bulkPack('new') },
    { label: t('Volver a medir el audio de los {n} seleccionados', { n }), run: () => bulkMeasure(selSamples()) },
    { label: t('Quitar la selección ({n})', { n }), hint: 'Esc', run: () => clearSel() },
  ] : [];
  return [...sel, { label: t('Seleccionar todos los de la lista'), hint: 'Ctrl A', run: lib(selectAll) },
    { label: t('Etiquetas sugeridas de toda la biblioteca (en bloque)'), run: () => sugModal(allIds()) },
    { label: t('Regenerar las etiquetas de toda la biblioteca'), run: () => regenModal(allIds()) }];
}

// ---------- acciones ----------
Object.assign(ACT, {
  'undo-last': () => undoLast(),
  'multi-clear': () => clearSel(),
  'sel-all': () => selectAll(),
  'sel-only': () => { S.f.flag = S.f.flag === 'sel' ? 'all' : 'sel'; renderView(); },
  'sel-accept': () => bulkAccept(selIds()),
  'sel-sug': () => sugModal(selIds()),
  'sel-regen': () => regenModal(selIds()),
  'sel-sug-all': () => sugModal(allIds()),
  'sel-regen-all': () => regenModal(allIds()),
  'sel-del': () => bulkDelete(),
  'sel-del-ok': () => { closeModal(); trashSamples(selIds()); },
  'sel-rate': (el) => bulkRate(+el.dataset.n),
  'sel-fav': () => bulkFav(),
  'rg-go': () => regenGo(),
  'bs-apply': () => bsApply(),
  'bs-open': (el) => {
    const k = el.dataset.k, g = BS.groups.find((x) => x.k === k); if (!g) return;
    const prev = BS.open; BS.open = prev === k ? null : k;
    document.querySelectorAll('#modal .bsitems').forEach((d) => { d.innerHTML = d.dataset.k === BS.open ? bsItemsHTML(g) : ''; });
    document.querySelectorAll('#modal [data-act="bs-open"]').forEach((b) => { b.textContent = b.dataset.k === BS.open ? t('cerrar') : t('ver'); });
  },
  'bs-mark': (el) => {
    const m = el.dataset.m;
    BS.pick = new Set(BS.groups.filter((g) => (m === 'all' ? true : m === 'safe' ? bsSafe(g) : false)).map((g) => g.k));
    document.querySelectorAll('#modal .bschk').forEach((c) => { c.checked = BS.pick.has(c.dataset.k); });
    bsSum();
  },
});
// las casillas y los desplegables no pasan por ACT (un clic en ellos no es una acción)
document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.classList?.contains('bschk')) { if (el.checked) BS.pick.add(el.dataset.k); else BS.pick.delete(el.dataset.k); bsSum(); }
  else if (el.classList?.contains('bsid')) {
    const k = el.dataset.k, off = BS.off.get(k) || BS.off.set(k, new Set()).get(k);
    if (el.checked) off.delete(el.value); else off.add(el.value);
    const g = BS.groups.find((x) => x.k === k), row = document.querySelector(`#modal .bsrow[data-k="${CSS.escape(k)}"] .bsn`);
    if (row && g) row.textContent = t('{n} de {m}', { n: g.ids.length - off.size, m: BS.ids.length });
    bsSum();
  } else if (el.classList?.contains('selact')) {
    const v = el.value; el.value = ''; if (!v) return;
    if (el.dataset.sel === 'pack') bulkPack(v); else bulkMore(v);
  }
});

// ---------- teclado con una selección (biblioteca) ----------
// Va antes que los atajos de un sample: con varios seleccionados, Intro, 1–5, 0, F, Alt+0 y Supr son para todos.
document.addEventListener('keydown', (ev) => {
  if (ev.target.matches?.('input,textarea,select') && !['checkbox', 'radio', 'range'].includes(ev.target.type)) return;
  if (document.getElementById('modal').classList.contains('on') || document.getElementById('cpal')?.classList.contains('on')) return;
  if (S.view !== 'library' || (S.libMode || 'list') !== 'list') return;
  const stop = () => { ev.preventDefault(); ev.stopImmediatePropagation(); };
  if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === 'a') { stop(); selectAll(); return; }
  if (!S.multi.size) return;
  if (ev.key === 'Escape') { clearSel(); return; } // sigue: Esc también para lo que suena
  if (ev.ctrlKey || ev.metaKey) return;
  if (ev.altKey) { if (ev.code === 'Digit0') { stop(); sugModal(selIds()); } return; }
  if (ev.key === 'Enter' && !ev.shiftKey) { stop(); bulkAccept(selIds()); return; }
  if (/^Digit[0-5]$/.test(ev.code) && !ev.shiftKey) { stop(); bulkRate(+ev.code.slice(5)); return; }
  if (ev.key.toLowerCase() === 'f' && !ev.shiftKey) { stop(); bulkFav(); return; }
  if (ev.key === 'Delete' || ev.key === 'Backspace') { stop(); if (ev.shiftKey) bulkDiscard(); else bulkDelete(); }
}, true);
