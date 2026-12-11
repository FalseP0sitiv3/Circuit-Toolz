// ui/app_layout.js — v2.11: la distribución del pack, a tu medida.
// Una distribución es una lista de bloques: qué va (una categoría, varias o una subcarpeta, como «Drum loop › Perc»)
// y cuántos slots. Se reparten en orden por los 128 pads; lo que no repartes queda libre. Se parte de cualquier
// distribución (las de siempre o las tuyas), se ve al momento en qué páginas cae cada bloque, cuántos candidatos
// tienes en la biblioteca para llenarlo y cuánto tiempo ocuparía, y se guarda con nombre para usarla en otros packs.
// Al aplicarla, los samples que ya hay en el pack pueden ir cada uno a un slot de lo suyo (sin perder ninguno).
import { PICKS, pickOf, roleFor, roleMatches, blocksOf, blocksTotal, packRoles, relayout, blockEstimate, LAYOUT_BLOCKS, LAYOUT_IDS, TRACKS_LAYOUT_IDS, SLOTS, PAGE, MAX_TOTAL_S, moveCuts, isTracksPack, packLimits, packSeconds } from '../core/pack.js';
// v2.14: el pack puede ser un kit de 64 para la Circuit Tracks (4 páginas, 196,6 s)
const lyLim = () => packLimits(S.pack);
const layoutIdsOf = (p) => (isTracksPack(p) ? TRACKS_LAYOUT_IDS : LAYOUT_IDS);
import { proposeSub } from '../core/taxonomy.js';

const PICK_LABEL = () => ({
  kick: 'Kick', snare: 'Snare', clap: 'Clap', snareclap: 'Snare / Clap', hat: 'Closed hat', ohat: 'Open hat', hats: t('Hats (cerrados y abiertos)'), ohatcym: 'Open hat / Cymbal',
  cymbal: 'Cymbal', tom: 'Tom', perc: 'Perc', ptom: 'Perc / Tom / Cymbal', percall: t('Percusión variada (clap, perc, tom, cymbal, FX)'),
  bass: 'Bass', synth: 'Synth', atmos: 'Atmos', fx: 'FX', vox: 'Vox', mel: t('Melódico (synth, bass, atmos, vox)'), tex: 'Atmos / FX / Vox',
  dloop: 'Drum loop', mloop: 'Melodic loop', loops: t('Loops (de batería y melódicos)'), any: t('Libre (cualquiera)'),
});
const PICK_GROUPS = () => [[t('Baterías'), ['kick', 'snare', 'clap', 'snareclap', 'hat', 'ohat', 'hats', 'ohatcym', 'cymbal', 'tom', 'perc', 'ptom', 'percall']],
  [t('Melódicos y texturas'), ['bass', 'synth', 'atmos', 'fx', 'vox', 'mel', 'tex']], [t('Loops'), ['dloop', 'mloop', 'loops']], [t('Otros'), ['any']]];

// Nombre de un papel: los de siempre con su nombre; los tuyos con lo que va y la subcarpeta («Drum loop › Perc»)
function roleLabel(role) {
  if (!role) return '';
  if (!String(role.id).startsWith('c:')) return ROLE_LABEL()[role.id] || role.id;
  const pk = pickOf(role.cats), base = pk ? PICK_LABEL()[pk.id] : role.cats.map(catLabel).join(' / ');
  if (!role.sub) return base;
  const sl = role.cats.length === 1 ? subName(role.cats[0], role.sub) : null;
  return `${role.cats.length === 1 ? catLabel(role.cats[0]) : base} › ${sl || role.sub}`;
}
const blockColor = (b) => (b.cats && b.cats.length ? catVar(b.cats[0]) : 'var(--c-none)');

// La subcarpeta con la que cuenta el pack: la tuya o la propuesta (la del nombre manda; si no, lo que suena en el loop)
let _psk = '', _psc = new Map();
function packSubOf(s) {
  const k = S.ver + '|' + S.learnVer + '|' + JSON.stringify(S.set.tax || null);
  if (k !== _psk) { _psk = k; _psc = new Map(); }
  if (_psc.has(s.id)) return _psc.get(s.id);
  const c = clsOf(s), cat = c.cat;
  let sub = null;
  if (cat) {
    if (s.user?.sub) sub = s.user.sub;
    else {
      const p = proposeSub(s, cat, S.set.tax);
      sub = !s.user?.cat && c.placedSub && (!p || p.src !== 'name') && taxOf(cat).some((x) => x.id === c.placedSub) ? c.placedSub : p ? p.id : null;
    }
  }
  _psc.set(s.id, sub);
  return sub;
}
// Lo que tiene en cuenta el constructor: lo que se puede poner en un pack, con su categoría y subcarpeta
function packPool() {
  return S.samples.filter((s) => !s.analysis?.error && !s.missing && !partsOf(s).length)
    .map((s) => ({ ...s, cls: clsOf(s), sub: packSubOf(s), rating: s.user?.rating, fav: s.user?.fav, discard: s.user?.discard }));
}
const packInfoOf = (id) => { const s = S.byId[id]; return s ? { cat: clsOf(s).cat, sub: packSubOf(s) } : null; };

// ---------- distribuciones guardadas ----------
const userLayouts = () => (Array.isArray(S.set.layouts) ? S.set.layouts : []);
const userLayout = (id) => userLayouts().find((x) => x.id === id) || null;
const cleanBlocks = (blocks, slots = SLOTS) => {
  let left = slots;
  return (blocks || []).map((b) => { const n = Math.max(0, Math.min(left, b.n | 0)); left -= n; return { cats: b.cats ? b.cats.slice() : null, sub: b.sub || null, n }; }).filter((b) => b.n > 0);
};
const sameBlocks = (a, b) => JSON.stringify(cleanBlocks(a)) === JSON.stringify(cleanBlocks(b));
const BUILTIN_LABEL = () => ({ instrument: t('Una página por instrumento'), novation: t('Como el pack de fábrica'), free: t('Libre'), tracks: t('Una página por pista Drum') });
// El nombre de la distribución de un pack, para el selector y la cabecera
function layoutName(p) {
  if (p.layout !== 'custom') return BUILTIN_LABEL()[p.layout] || p.layout;
  const u = p.tpl && userLayout(p.tpl);
  return u && sameBlocks(u.blocks, p.blocks) ? u.name : t('A tu medida');
}
function layoutSelectHTML(p) {
  const us = userLayouts(), cur = p.layout === 'custom' ? (p.tpl && userLayout(p.tpl) && sameBlocks(userLayout(p.tpl).blocks, p.blocks) ? p.tpl : 'custom') : p.layout;
  return `<select id="packlayout">${layoutIdsOf(p).map((k) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${BUILTIN_LABEL()[k]}</option>`).join('')}
    ${us.length ? `<optgroup label="${t('Tus distribuciones')}">${us.map((u) => `<option value="${esc(u.id)}" ${cur === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</optgroup>` : ''}
    ${cur === 'custom' ? `<option value="custom" selected>${t('A tu medida')}</option>` : ''}
    <option value="__edit">✎ ${t('Personalizar…')}</option></select>`;
}
// Nombre de cada página según lo que cae en ella (para las distribuciones tuyas)
function pageNamesOf(p) {
  const fixed = { instrument: ['Kicks', 'Snares · Claps', 'Hats', 'Perc · Toms · Cymbals', 'Bass', 'Synth', 'Atmos · FX · Vox', 'Loops'], novation: ['Kit 1', 'Kit 2', 'Kit 3', 'Kit 4', 'Kit 5', 'Kit 6', t('Melódicos'), t('Loops + breaks')], tracks: ['Drum 1 · Kicks', 'Drum 2 · Snares · Claps', 'Drum 3 · Hats', 'Drum 4 · Perc'] }[p.layout];
  if (fixed) return fixed;
  if (p.layout !== 'custom') return [];
  const roles = packRoles(p);
  return [...Array(packLimits(p).pages).keys()].map((pg) => {
    const ids = [], seen = new Set();
    for (let k = pg * PAGE; k < pg * PAGE + PAGE; k++) { const r = roles[k]; if (!r.cats || seen.has(r.id)) continue; seen.add(r.id); ids.push(r); }
    return ids.length > 3 ? ids.slice(0, 2).map(roleLabel).join(' · ') + ' …' : ids.map(roleLabel).join(' · ');
  });
}

// Pack nuevo con la distribución que usaste la última vez (la de siempre, una tuya o la última a tu medida)
function newPackLayout() {
  const l = S.set.layout;
  if (l && userLayout(l)) return { layout: 'custom', blocks: userLayout(l).blocks, tpl: l };
  if (l === 'custom' && Array.isArray(S.set.customBlocks)) return { layout: 'custom', blocks: S.set.customBlocks };
  return { layout: LAYOUT_IDS.includes(l) ? l : 'instrument' };
}

// ---------- recolocar ----------
// Cada sample a un slot de lo suyo; los nombres y el kit de Patrones van con él.
function relayoutPack(p) {
  const r = relayout(p.slots, packRoles(p), packInfoOf);
  const names = Array(p.slots.length).fill('');
  r.from.forEach((k, j) => { if (k != null) names[j] = p.names[k] || ''; });
  if (p.kit) p.kit = p.kit.map((k) => { if (k == null) return k; const j = r.from.indexOf(k); return j >= 0 ? j : k; });
  p.slots = r.slots; p.names = names;
  moveCuts(p, r.from); // v2.13: las slices de cada pad van con él
  return r;
}
// Cuántos samples están en un slot que no es de lo suyo
function offRole(p) {
  const roles = packRoles(p); let n = 0;
  p.slots.forEach((id, i) => { const inf = id && packInfoOf(id); if (inf && !roleMatches(roles[i], inf.cat, inf.sub)) n++; });
  return n;
}
async function setPackLayout(v) {
  const p = S.pack; if (!p) return;
  if (v === '__edit') { renderView(); lyOpen(); return; }
  if (v === 'custom') return;
  pushHist();
  const u = userLayout(v);
  if (u) { p.layout = 'custom'; p.blocks = cleanBlocks(u.blocks, packLimits(p).slots); p.tpl = u.id; } else { p.layout = v; delete p.blocks; delete p.tpl; }
  if (!isTracksPack(p)) S.set.layout = v; // la de la Rhythm para los packs nuevos
  await saveSettings(); await savePack(p); renderView();
  const off = offRole(p);
  if (off) toast(t('Distribución cambiada. {n} samples quedan en slots que ya no son de lo suyo.', { n: off }) + ` <button class="btn small" data-act="pack-relayout">${t('Recolocar')}</button>`, 'warn', 9000);
}

// ---------- editor ----------
let LY = null;
function lyOpen() {
  const p = S.pack; if (!p) return;
  const u = p.layout === 'custom' && p.tpl && userLayout(p.tpl);
  const hasProjects = !!(p.usage && Object.keys(p.usage).length);
  LY = { blocks: blocksOf(p), tpl: u ? u.id : null, name: u ? u.name : '', move: !hasProjects, pool: packPool(), from: '' };
  if (!LY.blocks.length) LY.blocks = [{ cats: ['kick'], sub: null, n: 8 }];
  lyRender(true);
}
function lySubs(b) { return b.cats && b.cats.length === 1 ? taxOf(b.cats[0]) : []; }
function lyPickOptions(b) {
  const pk = pickOf(b.cats), L = PICK_LABEL();
  return PICK_GROUPS().map(([g, ids]) => `<optgroup label="${g}">${ids.map((id) => `<option value="${id}" ${pk && pk.id === id ? 'selected' : ''}>${esc(L[id])}</option>`).join('')}</optgroup>`).join('');
}
function lyWhere(from, to) {
  const pa = Math.floor((from - 1) / PAGE) + 1, pb = Math.floor((to - 1) / PAGE) + 1;
  return pa === pb ? t('página {p}, pads {a}–{b}', { p: pa, a: ((from - 1) % PAGE) + 1, b: ((to - 1) % PAGE) + 1 }) : t('páginas {a}–{b}', { a: pa, b: pb });
}
function lyRender(first = false) {
  const p = S.pack, box = document.querySelector('#modal .box'), top = !first && box ? box.scrollTop : 0;
  const lim = lyLim(), tr = isTracksPack(p);
  const est = blockEstimate(LY.blocks, LY.pool, { minCert: S.set.minCert, loopMaxSec: S.set.loopMax, slots: lim.slots, budget: lim.total, secOf: (s) => packSeconds(p, s) });
  const total = Math.min(lim.slots, blocksTotal(LY.blocks)), left = lim.slots - total;
  let at = 0;
  const rows = LY.blocks.map((b, i) => {
    const r = est.rows[i], from = at + 1, to = at + r.n; at += r.n;
    const subs = lySubs(b);
    const cand = r.cands === 1 ? t('1 candidato') : t('{c} candidatos', { c: r.cands });
    const fillTxt = !r.n ? `<span class="warn">${t('no cabe: ya no quedan slots')}</span>`
      : r.fill < r.n ? `<span class="warn">${t('se llenan {f} de {n}', { f: r.fill, n: r.n })}</span> · ${cand}` : cand;
    return `<div class="lyb" style="--c:${blockColor(b)}"><span class="sw"></span>
      <div class="ly1"><select data-lyb="pick" data-i="${i}" aria-label="${t('Qué va')}">${lyPickOptions(b)}</select>
        ${subs.length ? `<select data-lyb="sub" data-i="${i}" aria-label="${t('Subcarpeta')}"><option value="">${t('Todas sus subcarpetas')}</option>${subs.map((x) => `<option value="${esc(x.id)}" ${b.sub === x.id ? 'selected' : ''}>${esc(t(x.label))}</option>`).join('')}</select>` : ''}
        <span class="grow"></span>
        <span class="lyn"><button class="ib" data-act="ly-n" data-i="${i}" data-d="-1" aria-label="${t('Uno menos')}">−</button><input type="number" data-lyb="n" data-i="${i}" value="${b.n}" min="1" max="${lim.slots}" aria-label="${t('Slots')}"><button class="ib" data-act="ly-n" data-i="${i}" data-d="1" aria-label="${t('Uno más')}">+</button></span>
        <span class="lymv"><button class="ib" data-act="ly-mv" data-i="${i}" data-d="-1" title="${t('Subir')}" ${i ? '' : 'disabled'}>↑</button><button class="ib" data-act="ly-mv" data-i="${i}" data-d="1" title="${t('Bajar')}" ${i < LY.blocks.length - 1 ? '' : 'disabled'}>↓</button><button class="ib del" data-act="ly-del" data-i="${i}" title="${t('Quitar el bloque')}">✕</button></span></div>
      <div class="ly2"><span class="chips">${[4, 8, 16, 32].map((q) => `<button class="chip2 ${b.n === q ? 'on' : ''}" data-act="ly-q" data-i="${i}" data-v="${q}">${q}</button>`).join('')}</span>
        <span class="lymeta">${r.n ? `${t('Slots {a}–{b}', { a: from, b: to })} · ${lyWhere(from, to)} · ` : ''}${fillTxt}${r.sec ? ` · ≈ ${nf(r.sec)} s` : ''}</span></div></div>`;
  }).join('');
  // vista de las 8 páginas: cada pad con el color de su bloque
  const roles = []; LY.blocks.forEach((b) => { for (let k = 0; k < Math.max(0, b.n | 0) && roles.length < lim.slots; k++) roles.push(b); });
  const prev = [...Array(lim.pages).keys()].map((pg) => `<div class="lyp"><span class="mono dim">${pg + 1}</span><div class="lycells">${[...Array(PAGE).keys()].map((k) => {
    const i = pg * PAGE + k, b = roles[i];
    return b ? `<i style="--c:${blockColor(b)}" title="${i + 1} · ${esc(roleLabel(roleFor(b.cats, b.sub)))}"></i>` : `<i class="free" title="${i + 1} · ${t('Libre')}"></i>`;
  }).join('')}</div></div>`).join('');
  const segs = LY.blocks.map((b, i) => est.rows[i].sec ? `<i style="width:${(est.rows[i].sec / Math.max(lim.total, est.total)) * 100}%;background:${blockColor(b)}"></i>` : '').join('') + (est.free.sec ? `<i style="width:${(est.free.sec / Math.max(lim.total, est.total)) * 100}%;background:var(--c-none)"></i>` : '');
  const us = userLayouts(), hasSamples = p.slots.some(Boolean), hasProjects = !!(p.usage && Object.keys(p.usage).length);
  modal(`<h2>${t('Distribución del pack')} <span class="muted" style="font-weight:400">· ${esc(p.name)}</span></h2>
    <p class="note" style="margin-top:0">${tr ? t('Decide cuántos samples lleva cada cosa: 16 kicks y 8 claps, por ejemplo. Los bloques se reparten en orden por las 4 páginas del kit; lo que no repartas queda libre.') : t('Decide cuántos slots lleva cada cosa: 8 kicks y 24 loops de percusión, por ejemplo. Los bloques se reparten en orden por las 8 páginas; lo que no repartas queda libre.')}</p>
    <div class="row" style="margin-bottom:8px"><label class="inl">${t('Partir de')} <select id="ly-from"><option value="">—</option>${layoutIdsOf(p).map((k) => `<option value="${k}">${BUILTIN_LABEL()[k]}</option>`).join('')}${us.length ? `<optgroup label="${t('Tus distribuciones')}">${us.map((u) => `<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('')}</optgroup>` : ''}<option value="__empty">${t('Vacía (empezar de cero)')}</option></select></label></div>
    <div class="lyx"><div class="lyblocks">${rows || `<p class="muted">${t('Sin bloques: todo el pack queda libre.')}</p>`}
      <button class="btn small" data-act="ly-add" ${left ? '' : 'disabled'}>+ ${t('Añadir bloque')}</button></div>
      <div class="lyprev"><div class="lyph">${tr ? t('Las 4 páginas del kit') : t('Las 8 páginas')}</div>${prev}
        <div class="lysum"><b class="${total > lim.slots ? 'bad' : ''}">${total}</b> ${tr ? t('de 64 samples') : t('de 128 slots')}${left ? ' · ' + t('{n} libres', { n: left }) : ''}</div>
        <div class="budget"><div class="bbar">${segs}${est.total > lim.total ? `<span class="lim" style="left:${(lim.total / est.total) * 100}%"></span>` : ''}</div>
          <div class="note" style="margin-top:4px">${t('Con tu biblioteca, ≈ {s} s de {m} s', { s: nf(est.total), m: nf(lim.total) })}</div></div>
        ${est.over ? `<p class="warn" style="margin:6px 0 0">${t('No cabría todo: el constructor llena antes las baterías y dejaría loops sin poner. Quita slots de loops, acórtalos o baja «Loops de hasta».')}</p>` : ''}</div></div>
    <p class="note">${left ? t('Los {n} slots libres los llena «Rellenar el pack» con lo mejor valorado de cualquier tipo, y en ellos puedes poner lo que quieras.', { n: left }) + ' ' : ''}${t('La estimación cuenta lo que pondría el constructor con la certeza mínima y «Loops de hasta» del pack.')}</p>
    <div class="sep"></div>
    <div class="row"><input type="text" id="ly-name" value="${esc(LY.name)}" maxlength="32" placeholder="${t('Nombre, p. ej. Más loops')}" style="width:220px">
      <button class="btn small" data-act="ly-save">${LY.tpl ? t('Guardar cambios') : t('Guardar como distribución')}</button>${LY.tpl ? `<button class="btn small ghost danger" data-act="ly-deltpl">${t('Borrar «{n}»', { n: esc(LY.name) })}</button>` : ''}
      <span class="note">${t('Las guardadas aparecen en «Distribución» para cualquier pack.')}</span></div>
    ${hasSamples ? `<label class="inl" style="margin-top:10px"><input type="checkbox" id="ly-move" ${LY.move ? 'checked' : ''}> ${t('Recolocar los samples que ya hay: cada uno a un slot de lo suyo (no se quita ninguno)')}</label>${hasProjects ? `<p class="note warn" style="margin:4px 0 0">${t('Los proyectos de este pack usan los números de slot: si recolocas, sonarán con otros samples.')}</p>` : ''}` : ''}
    <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-act="modal-close">${t('Cancelar')}</button><button class="btn primary" data-act="ly-apply">${t('Aplicar al pack')}</button></div>`, 'wide');
  const nb = document.querySelector('#modal .box'); if (nb) nb.scrollTop = top;
}
function lyBlock(i) { return LY && LY.blocks[+i]; }
// Lo que se puede poner en un bloque: como mucho lo que dejan libre los demás
function lySetN(i, n) { const b = lyBlock(i); if (!b) return; const others = blocksTotal(LY.blocks) - b.n; b.n = Math.max(1, Math.min(lyLim().slots - others, n | 0)); }
async function lyApply() {
  const p = S.pack; if (!p || !LY) return;
  const blocks = cleanBlocks(LY.blocks, packLimits(p).slots), move = document.getElementById('ly-move')?.checked, tr = isTracksPack(p);
  pushHist();
  const builtin = layoutIdsOf(p).find((k) => sameBlocks(LAYOUT_BLOCKS[k], blocks));
  if (builtin) { p.layout = builtin; delete p.blocks; delete p.tpl; if (!tr) S.set.layout = builtin; }
  else {
    p.layout = 'custom'; p.blocks = blocks;
    const u = LY.tpl && userLayout(LY.tpl);
    if (u && sameBlocks(u.blocks, blocks)) { p.tpl = u.id; if (!tr) S.set.layout = u.id; } else { delete p.tpl; if (!tr) { S.set.layout = 'custom'; S.set.customBlocks = blocks; } }
  }
  let msg = t('Distribución aplicada a «{p}».', { p: esc(p.name) });
  if (move && p.slots.some(Boolean)) {
    const r = relayoutPack(p);
    msg += ' ' + (r.moved ? t('{n} samples recolocados.', { n: r.moved }) : t('Todos los samples ya estaban en un slot de lo suyo.')) + (r.off ? ' ' + t('{n} no tienen sitio de lo suyo y van a un hueco libre (≠).', { n: r.off }) : '');
  } else { const off = offRole(p); if (off) msg += ' ' + t('{n} samples quedan en slots que ya no son de lo suyo.', { n: off }) + ` <button class="btn small" data-act="pack-relayout">${t('Recolocar')}</button>`; }
  await saveSettings(); await savePack(p);
  LY = null; closeModal(); renderAll();
  toast(msg + ` <button class="btn small" data-act="pack-undo">${t('Deshacer')}</button>`, 'ok', 9000);
}
async function lySave() {
  const name = (document.getElementById('ly-name')?.value || '').trim().slice(0, 32);
  if (!name) { toast(t('Ponle un nombre a la distribución.'), 'warn'); document.getElementById('ly-name')?.focus(); return; }
  const blocks = cleanBlocks(LY.blocks);
  const list = userLayouts().slice();
  let u = (LY.tpl && list.find((x) => x.id === LY.tpl)) || list.find((x) => x.name.toLowerCase() === name.toLowerCase());
  if (u) { u.name = name; u.blocks = blocks; } else { if (list.length >= 30) { toast(t('Tienes 30 distribuciones guardadas: borra alguna antes.'), 'warn'); return; } u = { id: 'u_' + Math.random().toString(36).slice(2, 9), name, blocks }; list.push(u); }
  S.set.layouts = list; LY.tpl = u.id; LY.name = name; await saveSettings();
  toast(t('Distribución «{n}» guardada.', { n: esc(name) }));
  lyRender();
}
async function lyDelTpl() {
  const u = LY && LY.tpl && userLayout(LY.tpl); if (!u) return;
  S.set.layouts = userLayouts().filter((x) => x.id !== u.id);
  for (const q of S.packs) if (q.tpl === u.id) { delete q.tpl; await savePack(q); }
  if (S.set.layout === u.id) { S.set.layout = 'custom'; S.set.customBlocks = cleanBlocks(u.blocks); }
  await saveSettings(); LY.tpl = null; LY.name = '';
  toast(t('Distribución «{n}» borrada. Los packs que la usaban la conservan.', { n: esc(u.name) }));
  lyRender();
}

Object.assign(ACT, {
  'pack-layout-edit': () => lyOpen(),
  'pack-relayout': async () => {
    const p = S.pack; if (!p) return; pushHist();
    const r = relayoutPack(p); await savePack(p); renderAll();
    toast((r.moved ? t('{n} samples recolocados.', { n: r.moved }) : t('Todos los samples ya estaban en un slot de lo suyo.')) + (r.off ? ' ' + t('{n} no tienen sitio de lo suyo y van a un hueco libre (≠).', { n: r.off }) : '') + ` <button class="btn small" data-act="pack-undo">${t('Deshacer')}</button>`, r.off ? 'warn' : 'ok', 8000);
  },
  'ly-add': () => {
    if (!LY) return; const left = lyLim().slots - blocksTotal(LY.blocks); if (left <= 0) return;
    // el primero que todavía no tiene bloque
    const have = new Set(LY.blocks.map((b) => pickOf(b.cats)?.id)), pk = PICKS.find((x) => x.cats && !have.has(x.id)) || PICKS[0];
    LY.blocks.push({ cats: pk.cats.slice(), sub: null, n: Math.min(8, left) }); lyRender();
  },
  'ly-del': (el) => { if (!LY) return; LY.blocks.splice(+el.dataset.i, 1); lyRender(); },
  'ly-mv': (el) => { if (!LY) return; const i = +el.dataset.i, j = i + +el.dataset.d; if (j < 0 || j >= LY.blocks.length) return; [LY.blocks[i], LY.blocks[j]] = [LY.blocks[j], LY.blocks[i]]; lyRender(); },
  'ly-n': (el) => { const b = lyBlock(el.dataset.i); if (!b) return; lySetN(el.dataset.i, b.n + +el.dataset.d); lyRender(); },
  'ly-q': (el) => { if (!lyBlock(el.dataset.i)) return; lySetN(el.dataset.i, +el.dataset.v); lyRender(); },
  'ly-apply': () => lyApply(),
  'ly-save': () => lySave(),
  'ly-deltpl': () => lyDelTpl(),
});
document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (!LY) return;
  if (el.dataset.lyb) {
    const b = lyBlock(el.dataset.i); if (!b) return;
    if (el.dataset.lyb === 'pick') { const pk = PICKS.find((x) => x.id === el.value); b.cats = pk && pk.cats ? pk.cats.slice() : null; b.sub = null; }
    else if (el.dataset.lyb === 'sub') b.sub = el.value || null;
    else if (el.dataset.lyb === 'n') lySetN(el.dataset.i, +el.value || 1);
    lyRender();
  } else if (el.id === 'ly-from' && el.value) {
    const v = el.value, u = userLayout(v);
    LY.blocks = v === '__empty' ? [] : u ? cleanBlocks(u.blocks) : (LAYOUT_BLOCKS[v] || []).map((b) => ({ ...b, cats: b.cats ? b.cats.slice() : null }));
    LY.tpl = u ? u.id : null; LY.name = u ? u.name : '';
    lyRender();
  } else if (el.id === 'ly-move') LY.move = el.checked;
});
document.addEventListener('input', (ev) => { if (LY && ev.target.id === 'ly-name') LY.name = ev.target.value; });
