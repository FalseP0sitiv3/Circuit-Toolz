// ui/app_org.js — v1.4: carpetas y subcarpetas, etiquetas, efectos detectados, palabras del nombre y reanálisis
// «por parecido». Vive dentro de 01 Biblioteca (Muestras · Reanalizar · Carpetas y etiquetas) y en la ficha del sample.
import { taxonomy, addSubfolder, renameSubfolder, moveSubfolder, removeSubfolder, resetTax, subLabelOf, proposeSub, contentSubFor, defaultSubLabel, detectTags, wordIndex, wordsOf, neighbourGuess, vecDist, TAG_PALETTE, PALETTE_GROUPS } from '../core/taxonomy.js';
import { featureVec } from '../core/map.js';
import { CAT_TAGS, catTagsOf, collectionNorms, buildTagModel, ruleTags, suggestTags, mergeSuggestions, commonTags, SUGGESTABLE } from '../core/tagsuggest.js';
import { CAT_FOLDER } from '../core/organize.js';
import { CATS } from '../core/classify.js';
import { catFolderName } from '../core/organize.js';
import { LOOP_HOME, LOOP_FAMILIES, whatOf, whatsOf, keepsBothKinds } from '../core/place.js';

const GROUP_LABEL = () => ({ fx: t('Efectos'), char: t('Carácter'), use: t('Uso') });
const taxOf = (cat) => taxonomy(S.set.tax, cat);
const subName = (cat, id) => { const l = subLabelOf(S.set.tax, cat, id); return l == null ? null : t(l); };
const tagName = (tag) => t(tag);
const tagsOf = (s) => (s.user && Array.isArray(s.user.tags) ? s.user.tags : []);
// v2.12 · de quién es cada etiqueta. tagAuto: las que se pusieron desde las sugeridas (en bloque, Alt+0, «Añadir a los
// N», al decidir); «Regenerar etiquetas» las quita si dejan de sugerirse. tagLegacy: las de antes de la 2.12 que pudo
// poner la herramienta (al decidir se añadían todas las sugeridas): Regenerar las ofrece, sin marcar. Las que pones tú
// no se tocan nunca. Las de antes se calculan al vuelo hasta el primer cambio (tagV), así abrir la 2.12 no escribe nada.
const autoOf = (s) => (s.user && Array.isArray(s.user.tagAuto) ? s.user.tagAuto : []);
const legacyOf = (s) => (s.user?.tagV ? s.user.tagLegacy || [] : tagsOf(s).filter((x) => SUGGESTABLE.has(x)));
function tagMeta(s) { const u = s.user ||= {}; if (u.tagV) return; const leg = legacyOf(s); u.tagV = 1; if (leg.length) u.tagLegacy = leg; else delete u.tagLegacy; }
function setList(s, k, l) { const t = new Set(tagsOf(s)), v = [...new Set(l)].filter((x) => t.has(x)); if (v.length) s.user[k] = v; else delete s.user[k]; }
function palette() { const p = S.set.tagPal; return Object.fromEntries(PALETTE_GROUPS.map((g) => [g, p && Array.isArray(p[g]) ? p[g] : TAG_PALETTE[g]])); }
function allTags() {
  const n = new Map();
  for (const s of S.samples) for (const x of tagsOf(s)) n.set(x, (n.get(x) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
// categoría con la que se archiva un sample: la tuya o la propuesta con alguna pista
function catFor(s) { const c = clsOf(s); return s.user?.cat || (['confirmed', 'onehint', 'sound'].includes(c.cert) ? c.cat : null); }
let _pk = '', _pc = new Map();
function propsOf(s) {
  const k = S.ver + '|' + S.learnVer + '|' + JSON.stringify(S.set.tax || null);
  if (k !== _pk) { _pk = k; _pc = new Map(); }
  let p = _pc.get(s.id);
  if (!p) {
    const cat = catFor(s) || clsOf(s).cat, auto = clsOf(s).auto?.cat;
    // v1.7: si cambiaste la categoría, también se ofrece lo detectado con la que proponía la herramienta
    // v2.10: etiquetas sugeridas (nombre, lo medido, frente a tu colección y lo que etiquetas tú)
    const ctx = tagCtx(), have = tagsOf(s), no = s.user?.tagNo || [];
    let det = sugFor(s, cat, { have, no, max: 14 });
    if (auto && auto !== cat) det = mergeSuggestions([det, ruleTags(s, auto, ctx.N)], { have, no, max: 14, common: ctx.common[auto] });
    let sub = proposeSub(s, cat, S.set.tax);
    // v2.9: la propuesta colocada («Closed hat» en un loop) ya dice qué suena: esa es la subcarpeta, salvo que el
    // nombre diga algo más concreto (Shakers)
    const c = clsOf(s);
    if (!s.user?.cat && c.placedSub && cat === c.cat && (!sub || sub.src !== 'name') && taxOf(cat).some((x) => x.id === c.placedSub)) sub = { id: c.placedSub, src: 'what', why: c.placedFrom };
    p = { cat, sub, tags: det }; _pc.set(s.id, p);
  }
  return p;
}
// v2.12 · las sugeridas de un sample con otras etiquetas de partida (have) o sin las descartadas (Regenerar)
function sugFor(s, cat, { have = tagsOf(s), no = s.user?.tagNo || [], max = 14 } = {}) {
  const ctx = tagCtx();
  return suggestTags(s, { cat, N: ctx.N, model: ctx.model, item: ctx.item(s, cat), have, no, max, common: ctx.common[cat] });
}
const whyOf = (x) => (x.src === 'name' ? t('por el nombre {w}', { w: esc(x.why) }) : x.src === 'what' ? t('es lo que suena: {c}', { c: catLabel(x.why) }) : t('por el sonido: {w}', { w: t(x.why) }));
// v2.10 · porqué de una etiqueta sugerida, traducido con sus datos
const tsWhy1 = (x) => (x.src === 'name' ? t('por el nombre {w}', { w: esc(x.why) }) : x.src === 'learn' ? t('aprendido: {w}', { w: esc(t(x.why, x.wp || {})) }) : x.src === 'coll' ? t('frente a tu colección: {w}', { w: esc(t(x.why, { ...(x.wp || {}), c: x.wp?.c ? CAT_FOLDER[x.wp.c] || x.wp.c : '' })) }) : t('por el sonido: {w}', { w: esc(t(x.why, x.wp || {})) }));
const tagWhy = (x) => [x, ...(x.more || [])].map(tsWhy1).join(' · ');
// Normas por tipo (para «más brillante que el 85 % de tus…») y modelo de lo que etiquetas tú: se rehacen al cambiar algo
let _tsK = '', _tsV = null, _cmK = '', _cmV = {};
function tagCtx() {
  const k = S.ver + '|' + S.samples.length;
  if (k === _tsK || (S._frozen && _tsV)) return _tsV;
  const rows = S.samples.filter((s) => !s.user?.discard).map((s) => ({ s, cat: catFor(s) || clsOf(s).cat, a: s.analysis }));
  const N = collectionNorms(rows);
  const vs = rows.map((r) => ({ r, v: featureVec(r.a) })).filter((x) => x.v);
  const d = vs[0]?.v.length || 0, mu = Array(d).fill(0), sd = Array(d).fill(0);
  for (const x of vs) x.v.forEach((y, i) => { mu[i] += y / vs.length; });
  for (const x of vs) x.v.forEach((y, i) => { sd[i] += (y - mu[i]) ** 2 / vs.length; });
  const vec = new Map(vs.map((x) => [x.r.s.id, x.v.map((y, i) => (y - mu[i]) / (Math.sqrt(sd[i]) || 1))]));
  // v2.12: se aprende de las etiquetas tuyas, no de las que se pusieron solas (si no, se propagarían a sí mismas)
  const mine = (s) => { const au = new Set([...autoOf(s), ...legacyOf(s)]); return tagsOf(s).filter((x) => !au.has(x)); };
  const model = buildTagModel(rows.map((r) => ({ id: r.s.id, cat: r.cat, tags: mine(r.s), words: [...wordsOf(r.s)], v: vec.get(r.s.id) || null })));
  // v2.12: lo que lo medido pondría a casi todos los de un tipo no se propone (no distingue nada)
  // (solo depende de la categoría y de lo medido: se rehace al decidir o al medir, no al valorar o etiquetar)
  const ck = S.learnVer + '|' + S.samples.length;
  if (_cmK !== ck) { _cmK = ck; _cmV = commonTags(rows.map((r) => ({ cat: r.cat, list: r.a && r.cat ? ruleTags(r.s, r.cat, null) : [] }))); }
  const common = _cmV;
  _tsK = k; _tsV = { N, model, common, item: (s, cat) => ({ id: s.id, cat, tags: mine(s), words: [...wordsOf(s)], v: vec.get(s.id) || null }) };
  return _tsV;
}
// Las que se añaden de una vez («Añadir las sugeridas», Alt+0): las más seguras
const sugTop = (s) => propsOf(s).tags.filter((x) => x.score >= 0.6).slice(0, 6);
const catTags = (cat) => catTagsOf(S.set.catTags, cat);

// ---------- cambios ----------
async function setSub(list, sub) {
  for (const s of list) { if (sub) s.user.sub = sub; else delete s.user.sub; }
  invalidateAll(); await saveSamples(list);
}
// v2.5: categoría y subcarpeta sin pasar por «decidir» (que en Escucha avanza al siguiente).
// Usado por las pistas clicables y por el portapapeles. Aprende igual que al decidir con una tecla.
function setCatQuiet(s, cat) {
  if (!cat || s.user.cat === cat) return false;
  assignCat(s, cat); s.user.heard = true; saveLearned();
  return true;
}
// la subcarpeta id de fábrica, recreada si tu lista de subcarpetas de esa categoría ya no la tiene
function ensureSub(cat, id) {
  if (taxOf(cat).some((x) => x.id === id)) return false;
  const label = defaultSubLabel(cat, id); if (!label) return false;
  S.set.tax = { ...(S.set.tax || {}), [cat]: [...taxOf(cat).map((x) => ({ ...x })), { id, label }] };
  return true;
}
// Qué haría usar una pista (cat y palabra o rasgo) en este sample: { cat, sub, label, done }
function clueUse(s, clueCat, tok) {
  if (!clueCat) return null;
  const eff = catFor(s) || clsOf(s).cat;
  const loopy = ['dloop', 'mloop'].includes(eff) || kindOf(s) === 'loop';
  let cat = clueCat, sub = null;
  if (loopy && !['dloop', 'mloop'].includes(clueCat)) {
    // v2.9: en la familia de loops del sample o, si aún no la tiene, en la del instrumento (FX y Vox no tienen)
    const lc = ['dloop', 'mloop'].includes(eff) ? eff : LOOP_HOME[clueCat];
    sub = lc ? contentSubFor(lc, clueCat, tok) : null;
    if (sub) cat = lc;
  }
  const label = catLabel(cat) + (sub ? ' › ' + t(subLabelOf(S.set.tax, cat, sub) || defaultSubLabel(cat, sub) || sub) : '');
  return { cat, sub, label, done: s.user?.cat === cat && (!sub || s.user?.sub === sub) };
}
async function applyClue(s, clueCat, tok) {
  const u = clueUse(s, clueCat, tok); if (!s || !u) return;
  setCatQuiet(s, u.cat);
  if (u.sub) { if (ensureSub(u.cat, u.sub)) await saveSettings(); s.user.sub = u.sub; }
  invalidateAll(); await saveSample(s); refresh();
  toast(t('«{n}» → {l}', { n: esc(s.name), l: esc(u.label) }), 'ok', 2500);
}
// auto: vienen de las sugeridas (no son tuyas). Sin auto, las que ya estaban como automáticas pasan a ser tuyas.
function addTagsTo(s, tags, { auto = false } = {}) {
  const cur = tagsOf(s), fresh = [...new Set(tags)].filter((x) => !cur.includes(x));
  const claim = !auto && tags.some((x) => autoOf(s).includes(x) || legacyOf(s).includes(x));
  if (!fresh.length && !claim) return false;
  tagMeta(s);
  s.user.tags = [...cur, ...fresh];
  if (auto) setList(s, 'tagAuto', [...autoOf(s), ...fresh]);
  else { setList(s, 'tagAuto', autoOf(s).filter((x) => !tags.includes(x))); setList(s, 'tagLegacy', legacyOf(s).filter((x) => !tags.includes(x))); }
  return true;
}
function removeTagFrom(s, tag) {
  if (!tagsOf(s).includes(tag)) return false;
  tagMeta(s);
  s.user.tags = tagsOf(s).filter((x) => x !== tag); if (!s.user.tags.length) delete s.user.tags;
  setList(s, 'tagAuto', autoOf(s)); setList(s, 'tagLegacy', legacyOf(s));
  return true;
}
async function addTags(list, tags, opt = {}) {
  const ch = list.filter((s) => addTagsTo(s, tags, opt));
  if (ch.length) { invalidateAll(); await saveSamples(ch); }
  return ch.length;
}
async function removeTag(list, tag) {
  const ch = list.filter((s) => removeTagFrom(s, tag));
  if (ch.length) { invalidateAll(); await saveSamples(ch); }
  return ch.length;
}
async function saveTax(tax) { S.set.tax = tax; await saveSettings(); invalidateAll(); }
let _tagKey = '';
function refresh() { if (S.view === 'library' && (S.libMode || 'list') === 'list' && allTags().map((x) => x[0]).join('|') === _tagKey) { renderHeader(); paintList(); renderDetail(); paintFoot(); } else renderView(); if (typeof paintDock === 'function') paintDock(); }

// ---------- v2.6: dónde acabará el sample ----------
// La misma regla que «Ordenar en disco»: Categoría / (Loops | One-shots) / Subcarpeta / nombre. Cada tramo dice
// qué lo decide, así se ve de un vistazo qué hace cada cosa que marcas. Las etiquetas no crean carpetas.
function subForOrg(s, cat) { const id = s.user?.sub || propsOf(s).sub?.id; return id && cat && taxOf(cat).some((x) => x.id === id) ? id : null; }
// v2.9: los instrumentos que suenan en un sample: el suyo, o el de la subcarpeta de su loop (Closed-Hats → hat)
function whatsFor(s) { const c = clsOf(s); if (!c.cat) return []; if (!LOOP_FAMILIES.has(c.cat)) return [c.cat]; return whatsOf(c.cat, subForOrg(s, c.cat)).filter((x) => x !== c.cat); }
// v2.9: un sample, un sitio. La carpeta es lo que suena; los loops de batería y de bajo, synth y atmos van a
// Drum Loops / Melodic Loops con lo que suena dentro. Loops y One-shots solo se separan en FX y Vox.
function destSegments(s) {
  const cat = catFor(s), segs = [];
  if (!cat) return [{ v: t('_Por revisar'), cap: t('Lo que suena'), warn: true, hint: t('Elige la categoría con su tecla') }];
  const fam = LOOP_FAMILIES.has(cat), sub = S._orgSubs !== false ? subForOrg(s, cat) : null;
  segs.push({ v: catFolderName(cat), cap: fam ? t('Loop') : t('Lo que suena'), prop: !s.user?.cat });
  if (S._orgKinds !== false && keepsBothKinds(cat)) segs.push({ v: kindOf(s) === 'loop' ? t('Loops') : t('One-shots'), cap: t('Tipo'), prop: !s.user?.kind });
  if (sub) segs.push({ v: subName(cat, sub), cap: fam && whatOf(cat, sub) !== cat ? t('Lo que suena') : t('Subcarpeta'), prop: !s.user?.sub });
  return segs;
}
function destHTML(s) {
  const segs = destSegments(s), tags = tagsOf(s);
  const file = esc(String(s.name).replace(/\.[^.]+$/, '')) + (S._orgTags && tags.length ? ` <span class="dim">[${tags.map(tagName).map(esc).join(', ')}]</span>` : '');
  const anyProp = segs.some((x) => x.prop);
  return `<div class="orow dest"><span class="lbl">${t('Se guarda en')}</span><div>
    <div class="dpath">${segs.map((x) => `<span class="dseg ${x.prop ? 'prop' : ''} ${x.warn ? 'warn' : ''}" title="${esc(x.hint || '')}"><b>${esc(x.v)}</b><i>${x.cap}</i></span><span class="dsl">/</span>`).join('')}<span class="dseg file"><b>${file}</b><i>${t('Archivo')}</i></span></div>
    <div class="dnote">${t('Así lo deja «Ordenar en disco» (08 Datos): la carpeta es lo que suena, y los loops van a Drum Loops o Melodic Loops con lo que suena dentro. Las etiquetas no crean carpetas: sirven para buscar y filtrar.')}${anyProp ? ' ' + t('Lo discontinuo es propuesta: se usa tal cual si no lo cambias.') : ''}</div>
  </div></div>`;
}

// ---------- ficha: carpeta y etiquetas ----------
function orgDetailHTML(s, { compact = false } = {}) {
  const cat = catFor(s) || clsOf(s).cat;
  const p = propsOf(s), u = s.user || {}, tags = tagsOf(s), pal = palette(), GL = GROUP_LABEL();
  const subs = cat ? taxOf(cat) : [];
  const subRow = !cat ? `<span class="muted">${t('Elige primero la categoría.')}</span>`
    : `<span class="chips">${subs.map((x) => `<button class="chip2 ${u.sub === x.id ? 'on' : ''} ${!u.sub && p.sub?.id === x.id ? 'prop' : ''}" data-act="o-sub" data-v="${x.id}" data-id="${s.id}">${esc(t(x.label))}</button>`).join('')}<button class="chip2 add" data-act="o-sub-new" data-id="${s.id}" title="${t('Nueva subcarpeta en {c}', { c: catLabel(cat) })}">＋</button></span>`;
  const propLine = cat && !u.sub && p.sub ? `<div class="oprop">${t('Propuesta')}: <b>${esc(subName(cat, p.sub.id))}</b> <span class="muted">${whyOf(p.sub)}</span> <button class="btn small" data-act="o-sub-accept" data-id="${s.id}">${t('Aceptar')} <span class="kbd">G</span></button></div>` : '';
  const top = sugTop(s);
  const det = p.tags.length ? `<div class="oprop osug">${t('Sugeridas')}: ${p.tags.slice(0, 8).map((x) => `<span class="tsug"><button class="chip2 prop ${x.srcs.length > 1 ? 'multi' : ''} src-${x.src}" data-act="o-tag-add" data-v="${esc(x.tag)}" data-id="${s.id}" title="${esc(tagWhy(x).replace(/<[^>]+>/g, ''))}">＋ ${esc(tagName(x.tag))}</button><button class="tno" data-act="o-tag-no" data-v="${esc(x.tag)}" data-id="${s.id}" title="${t('No volver a sugerirla para este sample')}" aria-label="${t('No sugerir')} ${esc(tagName(x.tag))}">✕</button></span>`).join('')}${top.length > 1 ? `<button class="btn small ghost" data-act="o-tag-det" data-id="${s.id}" title="Alt+0 · ${esc(top.map((x) => tagName(x.tag)).join(', '))}">${t('Añadir {n}', { n: top.length })}</button>` : ''}</div>` : '';
  const au = new Set(autoOf(s));
  const mine = tags.length ? tags.map((x) => `<span class="chip2 on ${au.has(x) ? 'auto' : ''}" ${au.has(x) ? `title="${t('Puesta desde las sugeridas: «Regenerar etiquetas» la quita si deja de sugerirse')}"` : ''}>${esc(tagName(x))}<button data-act="o-tag-del" data-v="${esc(x)}" data-id="${s.id}" aria-label="${t('Quitar')}">✕</button></span>`).join('') : `<span class="muted">${t('Sin etiquetas.')}</span>`;
  const qt = quickTags(s), ct = catTags(cat), sugSet = new Set(p.tags.map((x) => x.tag));
  const groups = [...(ct.length ? [['cat', t('Para {c}', { c: catLabel(cat) }), ct]] : []), ...PALETTE_GROUPS.map((g) => [g, GL[g], pal[g]])];
  const palHTML = groups.map(([g, gl, list]) => `<div class="palg"><span class="lbl">${gl}</span>${list.map((x) => { const qn = qt.indexOf(x); return `<button class="chip2 ${tags.includes(x) ? 'on' : ''} ${!tags.includes(x) && sugSet.has(x) ? 'hint' : ''}" data-act="o-tag-tog" data-v="${esc(x)}" data-id="${s.id}" ${qn >= 0 ? `title="Alt+${qn + 1}"` : ''}>${esc(tagName(x))}${qn >= 0 ? `<sup>${qn + 1}</sup>` : ''}</button>`; }).join('')}</div>`).join('');
  const quick = `<div class="quick"><span class="lbl">${t('Etiquetas rápidas')}</span>${qt.map((x, i) => `<button class="chip2 ${tags.includes(x) ? 'on' : ''} ${!tags.includes(x) && sugSet.has(x) ? 'hint' : ''}" data-act="o-tag-tog" data-v="${esc(x)}" data-id="${s.id}" title="Alt+${i + 1}">${esc(tagName(x))}<sup>${i + 1}</sup></button>`).join('')}</div>`;
  return `<div class="orgd ${compact ? 'compact' : ''}">
    ${destHTML(s)}
    ${kindHTML(s)}
    <div class="orow"><span class="lbl">${t('Subcarpeta')}</span><div>${subRow}${propLine}</div></div>
    <div class="orow"><span class="lbl">${t('Etiquetas')}<small>${t('no crean carpetas')}</small></span><div><span class="chips">${mine}</span>${det}
      ${compact ? quick : `<div class="pal">${palHTML}</div>`}
      <input type="text" class="otag" data-id="${s.id}" placeholder="${t('Otra etiqueta y Intro')}" maxlength="24" list="o-taglist"><datalist id="o-taglist">${allTags().slice(0, 60).map(([x]) => `<option value="${esc(x)}">`).join('')}</datalist></div></div>
    ${tagClipHTML(s)}
  </div>`;
}
function orgPanelHTML(s) { return `<div class="panel" style="margin-top:12px"><h2>${t('Carpeta y etiquetas')}</h2>${orgDetailHTML(s)}</div>`; }

// ---------- filtros de la biblioteca ----------
function orgFilterOK(s) {
  const f = S.f;
  if (f.tag && !tagsOf(s).includes(f.tag)) return false;
  if (f.sub) { if (f.sub === 'none' ? s.user?.sub : s.user?.sub !== f.sub) return false; }
  if (f.words && f.words.length) { const w = wordsOf(s); if (!f.words.every((x) => w.has(x))) return false; }
  return true;
}
function orgFiltersHTML(list) {
  const tags = allTags(), cat = CATS.find((c) => c.id === S.f.cat) ? S.f.cat : null;
  _tagKey = tags.map((x) => x[0]).join('|');
  const words = wordIndex(list, 22), on = S.f.words || [];
  const sel = `${tags.length ? `<select id="ftag" title="${t('Etiqueta')}"><option value="">${t('Cualquier etiqueta')}</option>${tags.map(([x, n]) => `<option value="${esc(x)}" ${S.f.tag === x ? 'selected' : ''}>${esc(tagName(x))} (${n})</option>`).join('')}</select>` : ''}
    ${cat ? `<select id="fsub" title="${t('Subcarpeta')}"><option value="">${t('Cualquier subcarpeta')}</option>${taxOf(cat).map((x) => `<option value="${x.id}" ${S.f.sub === x.id ? 'selected' : ''}>${esc(t(x.label))}</option>`).join('')}<option value="none" ${S.f.sub === 'none' ? 'selected' : ''}>${t('Sin subcarpeta')}</option></select>` : ''}`;
  const wbar = words.length || on.length ? `<div class="words" aria-label="${t('Palabras del nombre')}"><span class="lbl">${t('En el nombre')}</span>${on.map((x) => `<button class="chip2 on" data-act="o-word" data-v="${esc(x)}">${esc(x)} ✕</button>`).join('')}${words.filter(([x]) => !on.includes(x)).map(([x, n]) => `<button class="chip2" data-act="o-word" data-v="${esc(x)}">${esc(x)} <span class="n">${n}</span></button>`).join('')}</div>` : '';
  return { sel, wbar };
}
function libModesHTML() {
  const m = S.libMode || 'list';
  return `<div class="libmodes seg" role="tablist">${[['list', t('Samples')], ['rean', t('Reanalizar')], ['short', t('Acortar loops')], ['tax', t('Carpetas y etiquetas')], ['trash', t('Papelera') + (trashCount() ? ` (${trashCount()})` : '')]].map(([k, l]) => `<button role="tab" class="${m === k ? 'on' : ''}" data-act="o-mode" data-v="${k}">${l}</button>`).join('')}</div>`;
}

// ---------- Reanalizar ----------
let _kk = '', _kv = null;
// vectores normalizados (z) de lo medido; se recalculan solo si cambia algo
function knnData() {
  const k = S.ver + '|' + S.samples.length;
  if (k === _kk) return _kv;
  const rows = S.samples.map((s) => ({ s, v: featureVec(s.analysis) })).filter((r) => r.v);
  const d = rows[0]?.v.length || 0, mu = Array(d).fill(0), sd = Array(d).fill(0);
  for (const r of rows) r.v.forEach((x, i) => { mu[i] += x / rows.length; });
  for (const r of rows) r.v.forEach((x, i) => { sd[i] += (x - mu[i]) ** 2 / rows.length; });
  for (const r of rows) r.v = r.v.map((x, i) => (x - mu[i]) / (Math.sqrt(sd[i]) || 1));
  const labeled = rows.filter((r) => r.s.user?.cat && r.s.user.via !== 'similar' && !r.s.user.discard).map((r) => ({ id: r.s.id, cat: r.s.user.cat, sub: r.s.user.sub, v: r.v }));
  const guesses = [];
  if (labeled.length >= 12) for (const r of rows) {
    const s = r.s; if (s.user?.cat || s.user?.discard) continue;
    const g = neighbourGuess({ id: s.id, v: r.v }, labeled, { k: 7, dist: vecDist }); if (!g) continue;
    const c = clsOf(s);
    if (s.user?.knnNo === g.cat) continue;
    const differs = g.cat !== c.cat, weak = ['doubt', 'none', 'sound'].includes(c.cert);
    if ((differs && c.cert !== 'confirmed') || (weak && !differs)) guesses.push({ id: s.id, g, cur: c, differs });
  }
  guesses.sort((a, b) => b.g.conf - a.g.conf || a.g.near - b.g.near);
  _kk = k; _kv = { labeled: labeled.length, guesses };
  return _kv;
}
function subPlan() {
  const by = {};
  for (const s of S.samples) {
    if (s.user?.discard || s.user?.sub) continue;
    const cat = catFor(s); if (!cat) continue;
    const p = propsOf(s); if (!p.sub) continue;
    const o = (by[cat] ||= { n: 0, subs: {} }); o.n++; (o.subs[p.sub.id] ||= []).push(s.id);
  }
  return by;
}
function tagPlan() {
  const by = {};
  for (const s of S.samples) {
    if (s.user?.discard) continue;
    for (const x of propsOf(s).tags) { if (x.score < 0.55) continue; const o = (by[x.tag] ||= { ids: [], src: {}, items: [] }); o.ids.push(s.id); o.items.push({ s, x }); for (const k of x.srcs) o.src[k] = (o.src[k] || 0) + 1; }
  }
  return Object.entries(by).sort((a, b) => b[1].ids.length - a[1].ids.length || a[0].localeCompare(b[0]));
}
const SRC_WORD = () => ({ name: t('nombre'), sound: t('sonido'), coll: t('colección'), learn: t('aprendido') });
function reanHTML() {
  const K = knnData(), th = S._knnTh ?? 0.8;
  const strong = K.guesses.filter((x) => x.g.conf >= th);
  const sp = subPlan(), tp = tagPlan();
  const totalSub = Object.values(sp).reduce((a, x) => a + x.n, 0);
  const row = (x) => { const s = S.byId[x.id]; return `<tr><td><button class="btn small ghost" data-act="o-play" data-id="${s.id}" aria-label="${t('Escuchar')}">▶</button></td><td class="nmc"><button class="lnk" data-act="o-open" data-id="${s.id}">${esc(s.name)}</button></td>
    <td>${x.cur.cat ? `<span style="color:${catVar(x.cur.cat)}">${catLabel(x.cur.cat)}</span>` : '—'} <span class="dim">${CERT_LABEL()[x.cur.cert]}</span></td><td>→</td>
    <td><b style="color:${catVar(x.g.cat)}">${catLabel(x.g.cat)}</b> <span class="mono">${nf(x.g.conf * 100, 0)} %</span> <span class="dim">${t('{n} de 7 vecinos', { n: x.g.n })}</span></td>
    <td class="acts"><button class="btn small" data-act="o-kn-ok" data-id="${s.id}" data-v="${x.g.cat}">✓</button><button class="btn small ghost" data-act="o-kn-no" data-id="${s.id}" data-v="${x.g.cat}" title="${t('No volver a proponerlo')}">✕</button></td></tr>`; };
  return `<div class="rean">
  <section class="panel"><h2>${t('Categoría por parecido')}</h2>
    <p class="note" style="margin-top:0">${t('Compara lo medido de cada sample con los que ya has decidido tú (los 7 más parecidos) y propone su categoría. No hace falta escucharlos ni que el nombre diga nada: sirve también para los que se llaman «sample_07». Cuanto más decidas, mejor acierta.')}</p>
    ${K.labeled < 12 ? `<p class="warnline note">${t('Decide al menos 12 samples en 02 Escucha para tener referencias (llevas {n}).', { n: K.labeled })}</p>` : `
    <div class="row"><span class="muted">${t('{n} propuestas · referencias: {r} decididos por ti', { n: K.guesses.length, r: K.labeled })}</span><span class="grow"></span>
      <label class="inl">${t('Seguridad mínima')} <select id="o-knn-th">${[0.6, 0.7, 0.8, 0.9].map((v) => `<option value="${v}" ${th === v ? 'selected' : ''}>${v * 100} %</option>`).join('')}</select></label>
      <button class="btn primary" data-act="o-kn-all" ${strong.length ? '' : 'disabled'}>${t('Aplicar {n} seguras', { n: strong.length })}</button>
      <button class="btn" data-act="o-kn-listen" ${K.guesses.length ? '' : 'disabled'}>${t('Revisarlas escuchando')}</button></div>
    ${K.guesses.length ? `<table class="t otab">${K.guesses.slice(0, 150).map(row).join('')}</table>${K.guesses.length > 150 ? `<p class="muted">${t('… y {n} más', { n: K.guesses.length - 150 })}</p>` : ''}` : `<p class="muted">${t('Nada que proponer: lo medido coincide con lo que ya hay.')}</p>`}`}
  </section>
  <section class="panel"><h2>${t('Subcarpetas propuestas')}</h2>
    <p class="note" style="margin-top:0">${t('Para cada sample sin subcarpeta: lo que dice su nombre y, si no dice nada, lo medido (cola, ruido, tono, ataque…).')}</p>
    ${totalSub ? `<div class="row"><span class="muted">${t('{n} samples sin subcarpeta con propuesta', { n: totalSub })}</span><span class="grow"></span><button class="btn primary" data-act="o-sub-allcats">${t('Aceptar todas')}</button></div>
    <div class="subplan">${CATS.filter((c) => sp[c.id]).map((c) => `<div class="spc"><div class="row"><b style="color:${catVar(c.id)}">${catLabel(c.id)}</b><span class="muted">${sp[c.id].n}</span><span class="grow"></span><button class="btn small" data-act="o-sub-cat" data-v="${c.id}">${t('Aceptar')}</button></div>
      <div class="chips">${Object.entries(sp[c.id].subs).sort((a, b) => b[1].length - a[1].length).map(([id, ids]) => `<button class="chip2" data-act="o-sub-peek" data-c="${c.id}" data-v="${id}" title="${t('Ver en la lista')}">${esc(subName(c.id, id))} <span class="n">${ids.length}</span></button>`).join('')}</div></div>`).join('')}</div>` : `<p class="muted">${t('Todos los samples con categoría tienen subcarpeta, o no hay propuestas.')}</p>`}
  </section>
  <section class="panel"><h2>${t('Etiquetas sugeridas')}</h2>
    <p class="note" style="margin-top:0">${t('Del nombre (reverb, dly, lofi, swing…), de lo medido (cola, estéreo, nota, sub, swing…), de cómo suena frente a los de su tipo en tu colección («más brillante que el 85 % de tus Closed-Hats») y de cómo etiquetas tú los samples parecidos, también con tus etiquetas inventadas. Abre una para ver por qué sale en cada sample.')}</p>
    <div class="row" style="margin-bottom:10px"><span class="muted">${t('Para toda la biblioteca:')}</span><button class="btn small primary" data-act="sel-sug-all" title="${t('Todas las sugeridas agrupadas por etiqueta, para marcar y aplicar de una vez')}">${t('Aplicar en bloque…')}</button><button class="btn small" data-act="sel-regen-all" title="${t('Volver a medir y a calcular las etiquetas, y quitar las automáticas que ya no se sugieren')}">↻ ${t('Regenerar etiquetas…')}</button><span class="dim">${t('Con una selección, desde el pie de la lista (Samples).')}</span></div>
    ${tp.length ? `<div class="chips">${tp.map(([tag, o]) => `<button class="chip2 ${S._tsOpen === tag ? 'on' : ''}" data-act="o-dt-open" data-v="${esc(tag)}">${esc(tagName(tag))} <span class="n">${o.ids.length}</span> <span class="dim">${Object.entries(o.src).sort((a, b) => b[1] - a[1]).map(([k, n]) => SRC_WORD()[k] + ' ' + n).join(' · ')}</span></button>`).join('')}</div>
      ${(() => { const o = tp.find(([x]) => x === S._tsOpen); if (!o) return `<p class="note">${t('Pulsa una etiqueta para revisarla; desde ahí la añades a todos o descartas la de un sample.')}</p>`; const [tag, g] = o; return `<div class="row" style="margin-top:10px"><b>${esc(tagName(tag))}</b><span class="muted">${t('{n} samples', { n: g.ids.length })}</span><span class="grow"></span><button class="btn primary" data-act="o-dt-add" data-v="${esc(tag)}">${t('Añadir a los {n}', { n: g.ids.length })}</button><button class="btn" data-act="o-dt-listen" data-v="${esc(tag)}">${t('Revisarlas escuchando')}</button></div>
        <table class="t otab">${g.items.slice(0, 200).map(({ s: x, x: y }) => `<tr><td><button class="btn small ghost" data-act="o-play" data-id="${x.id}" aria-label="${t('Escuchar')}">▶</button></td><td class="nmc"><button class="lnk" data-act="o-open" data-id="${x.id}">${esc(x.name)}</button></td><td class="dim">${tagWhy(y)}</td><td class="acts"><button class="btn small ghost" data-act="o-tag-no" data-v="${esc(tag)}" data-id="${x.id}" title="${t('No volver a sugerirla para este sample')}">✕</button></td></tr>`).join('')}</table>${g.items.length > 200 ? `<p class="muted">${t('… y {n} más', { n: g.items.length - 200 })}</p>` : ''}`; })()}` : `<p class="muted">${t('Nada nuevo detectado.')}</p>`}
  </section></div>`;
}

// ---------- Carpetas y etiquetas ----------
function taxHTML() {
  const cnt = {};
  for (const s of S.samples) { const c = catFor(s); if (!c) continue; const k = c + '|' + (s.user?.sub || ''); cnt[k] = (cnt[k] || 0) + 1; }
  const pal = palette(), GL = GROUP_LABEL(), tags = allTags();
  return `<div class="taxw">
  <section class="panel"><h2>${t('Carpetas y subcarpetas')}</h2>
    <p class="note" style="margin-top:0">${t('Cada categoría es una carpeta; dentro, tus subcarpetas. En Drum loop y Melodic loop, la subcarpeta dice qué suena: ahí van los loops de cada instrumento. «Ordenar en disco» (08 Datos) copia la colección con esta estructura.')}</p>
    <div class="taxgrid">${CATS.map((c) => { const subs = taxOf(c.id), custom = Array.isArray(S.set.tax?.[c.id]); return `<div class="taxc"><div class="row"><b style="color:${catVar(c.id)}">${catLabel(c.id)}</b><span class="muted mono">${Object.entries(cnt).filter(([k]) => k.startsWith(c.id + '|')).reduce((a, [, n]) => a + n, 0)}</span><span class="grow"></span>${custom ? `<button class="btn small ghost" data-act="o-tax-reset" data-c="${c.id}" title="${t('Volver a las de fábrica')}">↺</button>` : ''}</div>
      <ul class="taxl">${subs.map((x, i) => `<li><input class="otax" data-c="${c.id}" data-v="${x.id}" value="${esc(t(x.label))}" maxlength="32" aria-label="${t('Nombre de la subcarpeta')}"><span class="mono muted">${cnt[c.id + '|' + x.id] || 0}</span>
        <button class="btn small ghost" data-act="o-tax-up" data-c="${c.id}" data-v="${x.id}" ${i ? '' : 'disabled'} aria-label="${t('Subir')}">↑</button><button class="btn small ghost" data-act="o-tax-down" data-c="${c.id}" data-v="${x.id}" ${i < subs.length - 1 ? '' : 'disabled'} aria-label="${t('Bajar')}">↓</button><button class="btn small ghost" data-act="o-tax-del" data-c="${c.id}" data-v="${x.id}" aria-label="${t('Quitar')}">✕</button></li>`).join('')}
        <li class="muted">${t('sin subcarpeta')} <span class="mono">${cnt[c.id + '|'] || 0}</span></li></ul>
      <input class="otaxnew" data-c="${c.id}" placeholder="${t('Nueva subcarpeta y Intro')}" maxlength="32"></div>`; }).join('')}</div>
  </section>
  <section class="panel"><h2>${t('Paleta de etiquetas')}</h2>
    <p class="note" style="margin-top:0">${t('Las etiquetas que aparecen a mano en cada ficha y en la selección múltiple. Añade las que uses a menudo.')}</p>
    ${PALETTE_GROUPS.map((g) => `<div class="palg"><span class="lbl">${GL[g]}</span>${pal[g].map((x) => `<span class="chip2">${esc(tagName(x))}<button data-act="o-pal-del" data-g="${g}" data-v="${esc(x)}" aria-label="${t('Quitar')}">✕</button></span>`).join('')}<input class="opalnew" data-g="${g}" placeholder="${t('Añadir y Intro')}" maxlength="24"></div>`).join('')}
    ${S.set.tagPal ? `<button class="btn small ghost" data-act="o-pal-reset">${t('Restablecer la paleta')}</button>` : ''}
    <div class="sep"></div>
    <h3>${t('Etiquetas por tipo de sample')}</h3>
    <p class="note" style="margin-top:0">${t('Salen primero en la ficha («Para Kick») y en las etiquetas rápidas (Alt+1…5) de cada tipo. Las que sugiere el sonido llevan borde discontinuo.')}</p>
    ${CATS.map((c) => `<div class="palg"><span class="lbl" style="color:${catVar(c.id)}">${catLabel(c.id)}</span>${catTags(c.id).map((x) => `<span class="chip2">${esc(tagName(x))}<button data-act="o-ct-del" data-c="${c.id}" data-v="${esc(x)}" aria-label="${t('Quitar')}">✕</button></span>`).join('')}<input class="octnew" data-c="${c.id}" placeholder="${t('Añadir y Intro')}" maxlength="24">${Array.isArray(S.set.catTags?.[c.id]) ? `<button class="btn small ghost" data-act="o-ct-reset" data-c="${c.id}" title="${t('Volver a las de fábrica')}">↺</button>` : ''}</div>`).join('')}
    <div class="sep"></div>
    <h3>${t('Tus etiquetas')}</h3>
    ${tags.length ? `<div class="chips">${tags.map(([x, n]) => `<span class="chip2"><button class="lnk" data-act="o-tag-filter" data-v="${esc(x)}">${esc(tagName(x))}</button> <span class="n">${n}</span><button data-act="o-tag-purge" data-v="${esc(x)}" title="${t('Quitarla de todos los samples')}">✕</button></span>`).join('')}</div>` : `<p class="muted">${t('Todavía no has puesto etiquetas.')}</p>`}
  </section></div>`;
}
function renderOrg(v) {
  const m = S.libMode;
  v.innerHTML = `${libModesHTML()}${m === 'rean' ? reanHTML() : m === 'trash' ? trashHTML() : m === 'short' ? shortModeHTML() : taxHTML()}`;
}

// ---------- selección múltiple ----------
function bulkHTML() {
  const list = [...S.multi].map((id) => S.byId[id]).filter(Boolean);
  const cats = [...new Set(list.map(catFor).filter(Boolean))];
  const pal = palette(), GL = GROUP_LABEL();
  const present = [...new Set(list.flatMap(tagsOf))];
  const props = list.filter((s) => !s.user?.sub && propsOf(s).sub).length;
  return `<h2>${t('{n} seleccionados', { n: list.length })}</h2>
    <h3>${t('Subcarpeta')}</h3>
    ${cats.length === 1 ? `<div class="chips">${taxOf(cats[0]).map((x) => `<button class="chip2" data-act="o-bulk-sub" data-v="${x.id}">${esc(t(x.label))}</button>`).join('')}<button class="chip2" data-act="o-bulk-sub" data-v="">${t('Sin subcarpeta')}</button></div>`
      : `<p class="muted">${cats.length ? t('Hay varias categorías ({l}): filtra por una para elegir subcarpeta.', { l: cats.map(catLabel).join(', ') }) : t('Ninguno tiene categoría todavía.')}</p>`}
    ${props ? `<button class="btn small" data-act="o-bulk-prop">${t('Aceptar las {n} subcarpetas propuestas', { n: props })}</button>` : ''}
    <h3>${t('Añadir etiqueta')}</h3>
    ${[...(cats.length === 1 ? [['cat', t('Para {c}', { c: catLabel(cats[0]) }), catTags(cats[0])]] : []), ...PALETTE_GROUPS.map((g) => [g, GL[g], pal[g]])].map(([g, gl, l]) => `<div class="palg"><span class="lbl">${gl}</span>${l.map((x) => `<button class="chip2" data-act="o-bulk-tag" data-v="${esc(x)}">${esc(tagName(x))}</button>`).join('')}</div>`).join('')}
    <input type="text" class="obulknew" placeholder="${t('Otra etiqueta y Intro')}" maxlength="24">
    ${present.length ? `<h3>${t('Quitar etiqueta')}</h3><div class="chips">${present.map((x) => `<button class="chip2 on" data-act="o-bulk-untag" data-v="${esc(x)}">${esc(tagName(x))} ✕</button>`).join('')}</div>` : ''}
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-act="modal-close">${t('Cerrar')}</button></div>`;
}
const selList = () => [...S.multi].map((id) => S.byId[id]).filter(Boolean);
function rebulk(msg) { if (msg) toast(msg, 'ok', 2200); modal(bulkHTML()); paintList(); }

// ---------- acciones ----------
const sOf = (el) => S.byId[el.dataset.id] || current();
async function tagAdd(s, tag) { tag = String(tag || '').trim().slice(0, 24); if (!s || !tag) return; await addTags([s], [tag]); refresh(); }
Object.assign(ACT, {
  'why-use': (el) => applyClue(sOf(el) || current(), el.dataset.cat, el.dataset.tok),
  'o-mode': (el) => { S.libMode = el.dataset.v; Player.stop(); renderView(); },
  'o-sub': async (el) => { const s = sOf(el); await setSub([s], s.user.sub === el.dataset.v ? null : el.dataset.v); refresh(); },
  'o-sub-accept': async (el) => { const s = sOf(el); const p = s && propsOf(s); if (p?.sub) { await setSub([s], p.sub.id); refresh(); } },
  'o-sub-new': (el) => {
    const s = sOf(el); const cat = catFor(s) || clsOf(s).cat; if (!cat) return;
    modal(`<h2>${t('Nueva subcarpeta en {c}', { c: catLabel(cat) })}</h2><input type="text" id="o-newsub" maxlength="32" style="width:100%" placeholder="${t('p. ej. Subs, Groovy, Drones…')}"><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-act="modal-close">${t('Cancelar')}</button><button class="btn primary" data-act="o-sub-new-ok" data-id="${s.id}" data-c="${cat}">${t('Crear y asignar')}</button></div>`);
    setTimeout(() => document.getElementById('o-newsub')?.focus(), 30);
  },
  'o-sub-new-ok': async (el) => {
    const name = document.getElementById('o-newsub')?.value; const r = addSubfolder(S.set.tax, el.dataset.c, name); closeModal();
    if (!r.id) return; await saveTax(r.tax); const s = S.byId[el.dataset.id]; if (s) await setSub([s], r.id); refresh();
  },
  'o-tag-add': (el) => tagAdd(sOf(el), el.dataset.v),
  'o-tag-tog': async (el) => { const s = sOf(el); if (tagsOf(s).includes(el.dataset.v)) await removeTag([s], el.dataset.v); else await addTags([s], [el.dataset.v]); refresh(); },
  'o-tag-del': async (el) => { await removeTag([sOf(el)], el.dataset.v); refresh(); },
  'o-tag-det': async (el) => { const s = sOf(el); const tg = sugTop(s).map((x) => x.tag); if (!tg.length) return toast(t('Nada seguro que añadir'), 'warn', 1600); snap([s], t('Etiquetas sugeridas en «{n}»', { n: s.name })); await addTags([s], tg, { auto: true }); toast(t('Etiquetas: {t}', { t: tg.map(tagName).join(', ') }), 'ok', 1600); refresh(); },
  // v2.10: descartar una sugerencia para ese sample (no vuelve a salir)
  'o-tag-no': async (el) => { const s = sOf(el); if (!s) return; s.user ||= {}; s.user.tagNo = [...new Set([...(s.user.tagNo || []), el.dataset.v])]; invalidateAll(); await saveSample(s); toast(t('«{t}» no se volverá a sugerir para este sample', { t: esc(tagName(el.dataset.v)) }), 'ok', 1600); refresh(); },
  'o-word': (el) => { const w = el.dataset.v, on = S.f.words || []; S.f.words = on.includes(w) ? on.filter((x) => x !== w) : [...on, w]; renderView(); },
  'o-play': (el) => play(S.byId[el.dataset.id]),
  'o-open': (el) => { S.sel = el.dataset.id; S.libMode = 'list'; S.f = { ...S.f, q: '', cat: 'all', cert: 'all', flag: 'all', tag: '', sub: '', words: [] }; renderView(); },
  'o-kn-ok': async (el) => { const s = S.byId[el.dataset.id]; assignCat(s, el.dataset.v, { learn: false, keep: false }); s.user.via = 'similar'; invalidateAll(); await saveSample(s); renderView(); },
  'o-kn-no': async (el) => { const s = S.byId[el.dataset.id]; s.user.knnNo = el.dataset.v; S.ver++; await saveSample(s); renderView(); },
  'o-kn-all': async () => {
    const th = S._knnTh ?? 0.8, list = knnData().guesses.filter((x) => x.g.conf >= th);
    const ch = list.map((x) => { const s = S.byId[x.id]; assignCat(s, x.g.cat, { learn: false, keep: false }); s.user.via = 'similar'; return s; });
    invalidateAll(); await saveSamples(ch);
    toast(t('{n} categorías aplicadas por parecido. Puedes deshacer cada una con «Quitar mi decisión» en su ficha.', { n: ch.length }), 'ok', 6000); renderView();
  },
  'o-kn-listen': () => { S.multi = new Set(knnData().guesses.map((x) => x.id)); S.listen.src = 'sel'; go('listen'); },
  'o-sub-cat': async (el) => { const sp = subPlan()[el.dataset.v]; if (!sp) return; let n = 0; for (const [id, ids] of Object.entries(sp.subs)) { await setSub(ids.map((x) => S.byId[x]), id); n += ids.length; } toast(t('{n} samples en su subcarpeta.', { n })); renderView(); },
  'o-sub-allcats': async () => { const sp = subPlan(); let n = 0; for (const o of Object.values(sp)) for (const [id, ids] of Object.entries(o.subs)) { await setSub(ids.map((x) => S.byId[x]), id); n += ids.length; } toast(t('{n} samples en su subcarpeta.', { n })); renderView(); },
  'o-sub-peek': (el) => { S.libMode = 'list'; S.f = { ...S.f, q: '', cat: el.dataset.c, cert: 'all', flag: 'all', tag: '', sub: 'none', words: [] }; renderView(); },
  'o-dt-open': (el) => { S._tsOpen = S._tsOpen === el.dataset.v ? null : el.dataset.v; renderView(); },
  'o-dt-listen': (el) => { const o = tagPlan().find(([x]) => x === el.dataset.v); if (!o) return; S.multi = new Set(o[1].ids); S.listen.src = 'sel'; go('listen'); },
  'o-dt-add': async (el) => { const o = tagPlan().find(([x]) => x === el.dataset.v); if (!o) return; const l = o[1].ids.map((x) => S.byId[x]); snap(l, t('«{t}» en {n} samples', { t: tagName(el.dataset.v), n: l.length })); const n = await addTags(l, [el.dataset.v], { auto: true }); toast(t('«{t}» en {n} samples.', { t: esc(tagName(el.dataset.v)), n }) + undoBtn(), 'ok', 6000); renderView(); },
  'o-tax-up': async (el) => { await saveTax(moveSubfolder(S.set.tax, el.dataset.c, el.dataset.v, -1)); renderView(); },
  'o-tax-down': async (el) => { await saveTax(moveSubfolder(S.set.tax, el.dataset.c, el.dataset.v, 1)); renderView(); },
  'o-tax-del': async (el) => {
    const c = el.dataset.c, id = el.dataset.v, used = S.samples.filter((s) => s.user?.sub === id && catFor(s) === c);
    await saveTax(removeSubfolder(S.set.tax, c, id)); if (used.length) await setSub(used, null);
    toast(used.length ? t('Subcarpeta quitada; {n} samples quedan sin subcarpeta.', { n: used.length }) : t('Subcarpeta quitada.')); renderView();
  },
  'o-tax-reset': async (el) => { await saveTax(resetTax(S.set.tax, el.dataset.c)); renderView(); },
  'o-pal-del': async (el) => { const p = palette(); p[el.dataset.g] = p[el.dataset.g].filter((x) => x !== el.dataset.v); S.set.tagPal = p; await saveSettings(); renderView(); },
  'o-pal-reset': async () => { delete S.set.tagPal; await saveSettings(); renderView(); },
  'o-ct-del': async (el) => { const c = el.dataset.c; S.set.catTags = { ...(S.set.catTags || {}), [c]: catTags(c).filter((x) => x !== el.dataset.v) }; invalidateAll(); await saveSettings(); renderView(); },
  'o-ct-reset': async (el) => { const ct = { ...(S.set.catTags || {}) }; delete ct[el.dataset.c]; S.set.catTags = ct; invalidateAll(); await saveSettings(); renderView(); },
  'o-tag-filter': (el) => { S.libMode = 'list'; S.f = { ...S.f, tag: el.dataset.v }; renderView(); },
  'o-tag-purge': async (el) => { snap(S.samples.filter((x) => tagsOf(x).includes(el.dataset.v)), t('«{t}» quitada de todos', { t: tagName(el.dataset.v) })); const n = await removeTag(S.samples, el.dataset.v); if (S.f.tag === el.dataset.v) S.f.tag = ''; toast(t('«{t}» quitada de {n} samples.', { t: esc(tagName(el.dataset.v)), n })); renderView(); },
  'multi-org': () => modal(bulkHTML()),
  'o-bulk-sub': async (el) => { const l = selList(); snap(l, t('Subcarpeta en {n} samples', { n: l.length })); await setSub(l, el.dataset.v || null); rebulk(t('{n} samples en su subcarpeta.', { n: l.length })); },
  'o-bulk-prop': async () => { const l = selList().filter((s) => !s.user?.sub && propsOf(s).sub); snap(l, t('Subcarpetas propuestas en {n} samples', { n: l.length })); for (const s of l) s.user.sub = propsOf(s).sub.id; invalidateAll(); await saveSamples(l); rebulk(t('{n} samples en su subcarpeta.', { n: l.length })); },
  'o-bulk-tag': async (el) => { snap(selList(), t('«{t}» en {n} samples', { t: tagName(el.dataset.v), n: S.multi.size })); const n = await addTags(selList(), [el.dataset.v]); rebulk(t('«{t}» en {n} samples.', { t: esc(tagName(el.dataset.v)), n })); },
  'o-bulk-untag': async (el) => { snap(selList(), t('«{t}» quitada de {n} samples', { t: tagName(el.dataset.v), n: S.multi.size })); const n = await removeTag(selList(), el.dataset.v); rebulk(t('«{t}» quitada de {n} samples.', { t: esc(tagName(el.dataset.v)), n })); },
});

// campos de texto: Intro crea; cambiar el nombre de una subcarpeta al salir del campo
document.addEventListener('keydown', async (ev) => {
  const el = ev.target; if (ev.key !== 'Enter' || !el.classList) return;
  const v = String(el.value || '').trim();
  if (el.classList.contains('otag')) { ev.preventDefault(); ev.stopPropagation(); if (v) await tagAdd(S.byId[el.dataset.id], v); }
  else if (el.classList.contains('obulknew')) { ev.preventDefault(); ev.stopPropagation(); if (v) { snap(selList(), t('«{t}» en {n} samples', { t: v, n: S.multi.size })); const n = await addTags(selList(), [v]); rebulk(t('«{t}» en {n} samples.', { t: esc(v), n })); } }
  else if (el.classList.contains('otaxnew')) { ev.preventDefault(); ev.stopPropagation(); if (v) { const r = addSubfolder(S.set.tax, el.dataset.c, v); await saveTax(r.tax); renderView(); } }
  else if (el.classList.contains('octnew')) { ev.preventDefault(); ev.stopPropagation(); if (v) { const c = el.dataset.c, cur = catTags(c); if (!cur.includes(v)) S.set.catTags = { ...(S.set.catTags || {}), [c]: [...cur, v.slice(0, 24)] }; invalidateAll(); await saveSettings(); renderView(); } }
  else if (el.classList.contains('opalnew')) { ev.preventDefault(); ev.stopPropagation(); if (v) { const p = palette(); if (!p[el.dataset.g].includes(v)) p[el.dataset.g] = [...p[el.dataset.g], v.slice(0, 24)]; S.set.tagPal = p; await saveSettings(); renderView(); } }
  else if (el.id === 'o-newsub') { ev.preventDefault(); ev.stopPropagation(); document.querySelector('[data-act="o-sub-new-ok"]')?.click(); }
  else if (el.classList.contains('otax')) { ev.preventDefault(); el.blur(); }
}, true);
document.addEventListener('change', async (ev) => {
  const el = ev.target;
  if (el.classList?.contains('otax')) { const v = el.value.trim(); if (v && v !== t(subLabelOf(S.set.tax, el.dataset.c, el.dataset.v) || '')) { await saveTax(renameSubfolder(S.set.tax, el.dataset.c, el.dataset.v, v)); renderView(); } }
  else if (el.id === 'ftag') { S.f.tag = el.value; renderView(); }
  else if (el.id === 'fsub') { S.f.sub = el.value; renderView(); }
  else if (el.id === 'o-knn-th') { S._knnTh = +el.value; renderView(); }
});
// G: acepta la subcarpeta propuesta del sample actual (biblioteca y escucha)
document.addEventListener('keydown', (ev) => {
  if (ev.key.toLowerCase() !== 'g' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (ev.target.matches?.('input,textarea,select') || document.getElementById('modal').classList.contains('on')) return;
  if (!['library', 'listen'].includes(S.view) || (S.view === 'library' && (S.libMode || 'list') !== 'list')) return;
  const s = current(); if (!s) return;
  ev.preventDefault(); ACT['o-sub-accept']({ dataset: { id: s.id } });
}, true);
