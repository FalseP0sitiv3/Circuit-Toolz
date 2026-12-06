// ui/sel_ui.js — v3.18: elegir por valoración y más cosas que hacer con una selección.
//  · Valoración, como Favoritos: filtro de la Biblioteca (5, 4 o más… solo 3, sin valorar), cola de Escucha, resaltar
//    en el mapa y Construir pack. Las estrellas se ven en la lista.
//  · Con varios seleccionados: «⤓ Descargar» a la vista; valorar (★1–5) y favoritos en bloque; «Al pack…» (uno nuevo
//    con los seleccionados, añadirlos a uno que ya tienes o construir uno por páginas); y en «Más…», comparar los dos,
//    ordenar en disco solo estos y la hoja de cálculo (.csv).
//  · Teclado en la Biblioteca: 1–5 valoran (0 quita), F favorito; con una selección, a todos. Un solo cambio: Ctrl+Z.

const starTxt = (n) => '★'.repeat(n);
const STAR_OPTS = () => [['5', '★★★★★'], ['4+', '★★★★ o más'], ['3+', '★★★ o más'], ['2+', '★★ o más'], ['1+', 'Con valoración']];
const STAR_ONLY = () => [['4', 'Solo ★★★★'], ['3', 'Solo ★★★'], ['2', 'Solo ★★'], ['1', 'Solo ★']];
const starLabel = (v) => [...STAR_OPTS(), ...STAR_ONLY(), ['0', 'Sin valorar']].find((x) => x[0] === v)?.[1] || '';
// Filtro de la Biblioteca, junto a «★ Favoritos»
function starsFilterHTML(q) {
  const o = ([v, l]) => html`<option value="${v}" ${q.stars === v ? 'selected' : ''}>${l}</option>`;
  return html`<select class="sel chipsel ${q.stars ? 'on' : ''}" data-q="stars" aria-label="Valoración" title="Elegir por valoración"><option value="">★ Valoración…</option>${STAR_OPTS().map(o)}<optgroup label="Exactamente">${STAR_ONLY().map(o)}</optgroup>${o(['0', 'Sin valorar'])}</select>`;
}
// Las estrellas de cada fila de la lista
const rowStarsHTML = (m) => (m.rating ? html`<span class="rstars" title="${m.rating} / 5">${starTxt(m.rating)}</span>` : '');

// ---------- la selección, en el orden de la lista ----------
function selIds() {
  const order = filteredPatches().map((p) => p.id).filter((id) => S.multi.has(id));
  const seen = new Set(order);
  return [...order, ...[...S.multi].filter((id) => !seen.has(id))];
}
const targetIds = () => (S.multi.size ? selIds() : S.sel && lib.byId(S.sel) ? [S.sel] : []);

// ---------- valorar y favoritos en bloque ----------
// Con una selección: todos a n (si ya lo tienen todos, se quita). Sin selección, el patch abierto (como en la ficha).
async function bulkRate(n) {
  const ids = targetIds(); if (!ids.length) return;
  const ps = listOf(ids), all = ps.every((p) => (p.meta.rating || 0) === n), v = n && all ? 0 : n;
  await lib.updateMeta(ids, { rating: v }, v ? `Valoración ${v}: ${ids.length} patches` : `Sin valoración: ${ids.length} patches`);
  if (ids.length > 1) toastAct(v ? `${starTxt(v)} · ${ids.length} patches` : `Sin valoración · ${ids.length} patches`, 'Deshacer · Ctrl Z', undoLast);
  rerender();
}
async function bulkFav() {
  const ids = targetIds(); if (!ids.length) return;
  const on = !listOf(ids).every((p) => p.meta.fav);
  await lib.updateMeta(ids, { fav: on }, on ? `Favoritos: ${ids.length}` : `Quitados de favoritos: ${ids.length}`);
  if (ids.length > 1) toastAct(on ? `♥ ${ids.length} en favoritos` : `${ids.length} quitados de favoritos`, 'Deshacer · Ctrl Z', undoLast);
  rerender();
}
// Fila «Valorar» del pie: las estrellas encendidas si todos tienen la misma valoración
function bulkRateHTML(ps) {
  const r0 = ps.length && ps.every((p) => (p.meta.rating || 0) === (ps[0].meta.rating || 0)) ? ps[0].meta.rating || 0 : -1;
  const allFav = ps.length && ps.every((p) => p.meta.fav), n = ps.length;
  return html`${r0 > 0 ? html`<button class="lk" data-act="bulkRate" data-n="0" title="Tecla 0">quitar</button>` : r0 < 0 ? html`<span class="note" title="Los seleccionados tienen valoraciones distintas">varias</span>` : ''}<span class="bstars" role="group" aria-label="Valorar los seleccionados" title="Valorar los seleccionados · teclas 1–5">${[1, 2, 3, 4, 5].map((k) => html`<button class="${k <= r0 ? 'on' : ''}" data-act="bulkRate" data-n="${k}" title="${starTxt(k)}">★</button>`)}</span>
    <button class="favb ${allFav ? 'on' : ''}" data-act="bulkFav" title="${allFav ? 'Quitar de favoritos' : 'Favoritos'} · F" aria-label="Favoritos">${raw(IC.heart)}</button>`;
}

// ---------- al pack ----------
function packMenuHTML(n) {
  return html`<select class="sel" data-act="bulkPack" aria-label="Al pack"><option value="">Al pack…</option><option value="new">Pack nuevo con estos ${Math.min(n, 128)}</option><option value="build">Construir un pack por páginas…</option>
    ${lib.banks.length ? html`<optgroup label="Añadir a">${lib.banks.map((b) => { const free = b.slots.filter((x) => !x).length; return html`<option value="bank:${b.id}" ${free ? '' : 'disabled'}>${b.name} · ${free} libres</option>`; })}</optgroup>` : ''}</select>`;
}
async function bulkPack(v) {
  const ids = selIds(); if (!ids.length) return;
  if (v === 'build') return A.buildPackModal();
  const usable = ids.filter((id) => lib.byId(id)?.meta.review !== 'discard'), skipped = ids.length - usable.length;
  let b, n = 0, already = 0;
  if (v === 'new') {
    b = await lib.createBank(`Pack ${lib.banks.length + 1}`);
    usable.slice(0, 128).forEach((id, i) => { b.slots[i] = id; n++; });
  } else if (v.startsWith('bank:')) {
    b = lib.banks.find((x) => x.id === v.slice(5)); if (!b) return;
    for (const id of usable) { if (b.slots.includes(id)) { already++; continue; } const i = b.slots.indexOf(null); if (i < 0) break; b.slots[i] = id; n++; }
  } else return;
  await lib.saveBank(b); S.bank = b.id;
  const out = usable.length - n - already;
  toastAct(`${n} añadidos a «${b.name}»${already ? ` · ${already} ya estaban` : ''}${out > 0 ? ` · ${out} no caben` : ''}${skipped ? ` · ${skipped} descartados no se añaden` : ''}`, 'Ver el pack', () => { S.view = 'banks'; S.page = 0; rerender(); });
  rerender();
}

// ---------- más ----------
function selMoreExtraHTML(n) {
  return html`${n === 2 ? html`<option value="cmp">Comparar los dos</option>` : ''}<option value="disk">Ordenar en disco solo estos…</option><option value="csv">Hoja de cálculo (.csv)</option>`;
}
function selMore(v) {
  const ids = selIds();
  if (v === 'cmp' && ids.length === 2) { S.sel = ids[0]; S.cmpB = ids[1]; S.tab = 'compare'; rerender(); return true; }
  if (v === 'disk') { S.plan.scope = 'sel'; S.view = 'organize'; S.orgTab = 'disk'; rerender(); return true; }
  if (v === 'csv') { download(`Circuit Tracks - ${ids.length} patches.csv`, lib.csvReport(ids), 'text/csv;charset=utf-8'); toast(`Hoja de cálculo con ${ids.length} patches`); return true; }
  return false;
}

Object.assign(A, {
  bulkRate: (el) => bulkRate(+el.dataset.n),
  bulkFav: () => bulkFav(),
});
