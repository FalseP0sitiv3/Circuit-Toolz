// ui/app_padcut.js — v2.13: lo que suena en cada pad. Un pad del pack lleva el sample entero o solo las slices que
// elijas, solo en ese pad (el sample de la biblioteca no cambia). Ver core/pack.js · cutOf.
//  · En 04 Packs, al elegir un pad: «Qué suena en este pad» → Entero / Slices; dividir en 2, 4, 8 o 16; elegir las
//    slices con los números o sobre la onda; orden a mano; al final, golpe (fundidos) o para repetir (bucle).
//  · «Repartir en N pads»: cada slice en su pad, seguidos (un break troceado en una fila de pads).
//  · Lo que suena, el tiempo del pack, el aviso de 30 s, el Beat Match, la exportación (Components, SD, ZIP,
//    WAV + CSV), Patrones y Canciones usan las slices del pad.
import { cutOf, setCut, slotRecipe, slotSample, defaultEnd, validCut, sampleSeconds, rawSeconds, isLoopSample, safeName, shortName, SLOTS, MAX_SAMPLE_S, isTracksPack, packSeconds, packLimits, TRACKS } from '../core/pack.js';
import { parseSel, selText, validKeep, keepIsIdentity } from '../core/shorten.js';
import { encodeWav16, quantize16 } from '../core/wav.js';

// ---------- el audio de un pad ----------
// v2.14: en un kit de Circuit Tracks, cada sample puede durar hasta 98,3 s (en Circuit Rhythm, 30 s)
function slotRecipeOf(p, i) { const s = S.byId[p.slots[i]], r = slotRecipe(recipeOf(s), cutOf(p, i)); return isTracksPack(p) ? { ...r, maxSec: TRACKS.MAX_SAMPLE_S } : r; }
async function slotRenderedOf(p, i) { const s = S.byId[p.slots[i]]; if (!s) throw new Error(t('falta')); return cutOf(p, i) || isTracksPack(p) ? renderWith(s, slotRecipeOf(p, i)) : renderedOf(s); }
async function slotWavOf(p, i) { const r = await slotRenderedOf(p, i); return encodeWav16(quantize16(r.data), 48000); }
const slotSampleOf = (p, i) => slotSample(S.byId[p.slots[i]], cutOf(p, i));
const slotSecondsOf = (p, i) => packSeconds(p, slotSampleOf(p, i));
const slotRawOf = (p, i) => rawSeconds(slotSampleOf(p, i));
// «3/8», «1-2/4»…
const cutLabel = (c) => `${selText(c.sel)}/${c.n}`;

// Escuchar un pad tal cual va al pack
async function playSlot(i) {
  const p = S.pack, s = p && S.byId[p.slots[i]]; if (!s) return;
  if (!cutOf(p, i)) return play(s);
  const key = 'pad|' + p.id + '|' + i;
  if (Player.playing && Player.key === key) { Player.stop(); paintPadPlay(); return; }
  try {
    const r = await slotRenderedOf(p, i);
    Player.play([r.data], 48000, { key, quant16: true, playbackRate: Math.pow(2, (S.tune || 0) / 12), onEnd: paintPadPlay });
    Player.map = null; paintPadPlay();
  } catch (e) { toast(esc(errT(e.message || String(e))), 'bad', 6000); }
}
function paintPadPlay() {
  const b = document.querySelector('[data-act="pc-play"]'); if (!b) return;
  const on = Player.playing && Player.key === 'pad|' + S.pack?.id + '|' + S.packSel;
  b.firstChild.textContent = on ? '■ ' : '▶ ';
}

// ---------- el panel ----------
// Cuántas partes se ofrecen al pasar a «Slices»: las de lo acortado, las de la rejilla de Slices o 8 (4 si es corto)
function padN(p, i, s) {
  const c = cutOf(p, i); if (c) return c.n;
  if (S.pcEdit && S.pcEdit.pack === p.id && S.pcEdit.i === i && S.pcEdit.id === s.id) return S.pcEdit.n;
  if (s.recipe?.keep && validKeep(s.recipe.keep) && [2, 4, 8, 16].includes(s.recipe.keep.n)) return s.recipe.keep.n;
  if ([4, 8, 16].includes(S.slices)) return S.slices;
  return sampleSeconds({ ...s, recipe: { ...(s.recipe || {}), keep: null } }) >= 1 ? 8 : 4;
}
const slicesMode = (p, i, s) => !!cutOf(p, i) || (S.pcEdit && S.pcEdit.pack === p.id && S.pcEdit.i === i && S.pcEdit.id === s.id && S.pcEdit.on);
function padCutHTML(p, i, s) {
  if (!s || !s.analysis || s.analysis.error || s.analysis.silent) return '';
  const c = cutOf(p, i), on = slicesMode(p, i, s), n = padN(p, i, s);
  const whole = sampleSeconds({ ...s, recipe: { ...(s.recipe || {}), keep: null } }), own = s.recipe?.keep && validKeep(s.recipe.keep) && !keepIsIdentity(s.recipe.keep) ? s.recipe.keep : null;
  const sel = c ? c.sel : [];
  const chips = Array.from({ length: n }, (_, k) => { const pos = sel.map((v, j) => (v === k ? j + 1 : null)).filter(Boolean); return `<button class="shchip ${pos.length ? 'on' : ''}" data-act="pc-chip" data-k="${k}" title="${t('Slice {i}', { i: k + 1 })}${pos.length > 1 || (pos.length && sel.length > 1) ? ' · ' + t('suena en {p}.º lugar', { p: pos.join(', ') }) : ''}">${k + 1}</button>`; }).join('');
  const sec = slotSecondsOf(p, i);
  return `<div class="padcut"><div class="row" style="gap:8px;margin:10px 0 6px"><b>${t('Qué suena en este pad')}</b><span class="grow"></span>
      <span class="seg"><button class="${on ? '' : 'on'}" data-act="pc-whole" title="${own ? t('El sample como en la biblioteca: acortado, slices {s} de {n}', { s: selText(own.sel), n: own.n }) : t('El sample entero, como en la biblioteca')}">${own ? t('Como en la biblioteca') : t('Entero')}</button><button class="${on ? 'on' : ''}" data-act="pc-slices">✂ ${t('Slices')}</button></span></div>
    <canvas class="wave padwave" id="padwave" style="height:84px;cursor:${on ? 'pointer' : 'default'}" title="${on ? t('Clic en una slice: ponerla o quitarla de este pad') : ''}"></canvas>
    ${on ? `<div class="pcrow"><label class="inl">${t('Dividir en')} <select data-pc="n">${[2, 4, 8, 16].map((k) => `<option value="${k}" ${k === n ? 'selected' : ''} ${whole / k < 0.01 ? 'disabled' : ''}>${k}</option>`).join('')}</select></label><span class="shchips">${chips}</span></div>
      <div class="pcrow"><label class="inl">${t('Orden')} <input type="text" data-pc="txt" value="${esc(c ? selText(c.sel) : '')}" style="width:110px" placeholder="3 · 1-2 · 4 3" spellcheck="false"></label>
        <span class="seg" title="${t('Golpe: entra y sale con un fundido corto, como un sample suelto. Para repetir: el final se funde con lo que va antes de la primera slice, así al repetirse (Beat Match, notas seguidas) no salta.')}"><button class="${c && c.end === 'fade' ? 'on' : ''}" data-act="pc-end" data-v="fade" ${c ? '' : 'disabled'}>◢ ${t('Golpe')}</button><button class="${c && c.end !== 'fade' ? 'on' : ''}" data-act="pc-end" data-v="loop" ${c ? '' : 'disabled'}>⟳ ${t('Para repetir')}</button></span></div>
      <div class="pcrow">${c ? `<button class="btn small" data-act="pc-play">▶ ${t('Escuchar el pad')}</button>` : `<span class="muted">${t('Elige una o varias slices (números o clic en la onda).')}</span>`}<span class="grow"></span><button class="btn small" data-act="pc-spread" title="${t('Cada slice en su pad, seguidos: la 1 en este, la 2 en el siguiente…')}">${t('Repartir en {n} pads', { n })}</button></div>
      <p class="note" style="margin:6px 0 0">${c ? t('Este pad: {d} (el sample entero, {w}). Solo en este pad: el sample de la biblioteca no cambia.', { d: fmtDur(sec), w: fmtDur(whole) }) : t('Las slices se cuentan sobre la zona útil, como la rejilla de Slices de Circuit Rhythm.')}${own ? ' ' + t('En este pad cuentan sus slices, no lo acortado en la biblioteca.') : ''}</p>` : `<p class="note" style="margin:6px 0 0">${own ? t('Acortado en la biblioteca: slices {s} de {n}.', { s: selText(own.sel), n: own.n }) + ' ' : ''}${t('Con «Slices» eliges qué parte suena en este pad, sin tocar el sample: un golpe de un break, un compás de un loop… El mismo sample puede ir en varios pads con slices distintas.')}</p>`}
  </div>`;
}
// La onda del pad: la zona útil, la rejilla y las slices que suenan (con su orden)
function paintPadWave() {
  const p = S.pack, i = S.packSel, cv = document.getElementById('padwave'); if (!p || i == null || !cv) return;
  const s = S.byId[p.slots[i]]; if (!s) return;
  const c = cutOf(p, i), on = slicesMode(p, i, s), n = padN(p, i, s);
  drawWave(cv, s, null, on ? { keep: c ? { n: c.n, sel: c.sel } : null, grid: c ? 0 : n } : { keep: undefined, grid: 0 });
}
// Pasar de la onda a una slice
function sliceAt(cv, s, n, clientX) {
  const rc = cv.getBoundingClientRect(), dur = s.analysis?.dur || 0; if (!dur) return -1;
  const tsec = ((clientX - rc.left) / rc.width) * dur, R = sliceRegion(s);
  const k = Math.floor((tsec - R.st) / (R.len / n));
  return k >= 0 && k < n ? k : -1;
}

// ---------- cambios ----------
// keepOpen: sin slices elegidas, el panel sigue en «Slices» para elegir otra
async function applyCut(i, cut, { keepOpen = false } = {}) {
  const p = S.pack, s = S.byId[p.slots[i]]; if (!s) return;
  pushHist();
  const ident = !!cut && validKeep(cut) && keepIsIdentity(cut), ok = !!cut && validKeep(cut) && !ident;
  setCut(p, i, ok ? { id: s.id, ...cut } : null);
  if (!keepOpen) S.pcEdit = null;
  Player.stop(); await savePack(p); renderView();
  if (ident) toast(t('Todas las slices en orden: el pad vuelve a llevar el sample entero.'), 'ok', 2500);
}
function editCut(i, fn) {
  const p = S.pack, s = S.byId[p.slots[i]]; if (!s) return;
  const c = cutOf(p, i), n = padN(p, i, s);
  const base = c ? { n: c.n, sel: c.sel.slice(), end: c.end, endSet: !!c.endSet } : { n, sel: [], end: null };
  const nx = fn(base); if (!nx) return;
  if (!nx.sel.length) { S.pcEdit = { pack: p.id, i, id: s.id, n: nx.n, on: true }; return applyCut(i, null, { keepOpen: true }); }
  if (!nx.endSet) nx.end = defaultEnd(isLoopSample(s), nx.n, nx.sel);
  return applyCut(i, nx);
}
// Cada slice en su pad: desde este si los siguientes están libres; si no, en el primer tramo libre (su página antes)
async function spreadSlices(i) {
  const p = S.pack, s = S.byId[p.slots[i]]; if (!s) return;
  const n = padN(p, i, s), id = s.id;
  const after = () => { for (let k = 1; k < n; k++) if (i + k >= p.slots.length || p.slots[i + k]) return false; return true; };
  const run = (a) => { for (let k = 0; k < n; k++) if (a + k >= p.slots.length || p.slots[a + k]) return false; return true; };
  let st = after() ? i : -1;
  if (st < 0) { const pg = Math.floor(i / 16) * 16; for (let a = pg; a < p.slots.length && st < 0; a++) if (run(a)) st = a; for (let a = 0; a < pg && st < 0; a++) if (run(a)) st = a; }
  if (st < 0) { toast(t('No hay {n} pads libres seguidos en el pack.', { n }), 'warn', 4000); return; }
  pushHist();
  const base = shortName(s.name);
  for (let k = 0; k < n; k++) {
    const j = st + k, suf = ' ' + (k + 1);
    p.slots[j] = id; p.names[j] = safeName(base.slice(0, Math.max(4, 32 - suf.length)).trim() + suf, 32);
    setCut(p, j, { id, n, sel: [k], end: defaultEnd(isLoopSample(s), n, [k]) });
  }
  S.packSel = st; Player.stop();
  await savePack(p); renderView();
  toast(st === i ? t('{n} slices en los pads {a}–{b}.', { n, a: st + 1, b: st + n }) : t('Después de este pad no había sitio: las {n} slices van en los pads {a}–{b}.', { n, a: st + 1, b: st + n }), 'ok', 5000);
}

Object.assign(ACT, {
  'pc-whole': () => { const i = S.packSel; if (i == null) return; S.pcEdit = null; if (cutOf(S.pack, i)) applyCut(i, null); else renderView(); },
  'pc-slices': () => {
    const p = S.pack, i = S.packSel, s = p && S.byId[p.slots[i]]; if (!s || cutOf(p, i)) return;
    S.pcEdit = { pack: p.id, i, id: s.id, n: padN(p, i, s), on: true }; renderView();
  },
  'pc-chip': (el) => { const k = +el.dataset.k; editCut(S.packSel, (c) => ({ ...c, sel: c.sel.includes(k) ? c.sel.filter((v) => v !== k) : [...c.sel, k].sort((a, b) => a - b) })); },
  'pc-end': (el) => editCut(S.packSel, (c) => (c.sel.length ? { ...c, end: el.dataset.v, endSet: true } : null)),
  'pc-play': () => playSlot(S.packSel),
  'pc-spread': () => spreadSlices(S.packSel),
});
document.addEventListener('change', (ev) => {
  const el = ev.target, k = el.dataset?.pc; if (!k || S.packSel == null || !S.pack) return;
  const i = S.packSel, s = S.byId[S.pack.slots[i]]; if (!s) return;
  if (k === 'n') {
    const n = +el.value;
    S.pcEdit = { pack: S.pack.id, i, id: s.id, n, on: true };
    if (cutOf(S.pack, i)) editCut(i, (c) => ({ n, sel: [Math.min(n - 1, Math.floor((c.sel[0] * n) / c.n))], end: c.end, endSet: c.endSet }));
    else renderView();
  } else if (k === 'txt') {
    const n = padN(S.pack, i, s), sel = parseSel(el.value, n);
    if (!sel) { toast(t('Escribe números de slice del 1 al {n}, p. ej. «3», «1-2» o «4 3»', { n }), 'warn'); return; }
    editCut(i, (c) => ({ ...c, n, sel }));
  }
});
document.addEventListener('click', (ev) => {
  const cv = ev.target.closest?.('#padwave'); if (!cv || !S.pack || S.packSel == null) return;
  const p = S.pack, i = S.packSel, s = S.byId[p.slots[i]]; if (!s || !slicesMode(p, i, s)) return;
  const n = padN(p, i, s), k = sliceAt(cv, s, n, ev.clientX); if (k < 0) return;
  editCut(i, (c) => ({ ...c, n, sel: c.sel.includes(k) ? c.sel.filter((v) => v !== k) : [...c.sel, k].sort((a, b) => a - b) }));
});
