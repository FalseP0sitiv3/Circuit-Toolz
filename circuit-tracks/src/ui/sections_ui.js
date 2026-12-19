// Circuit Tracks · Canciones por secciones (v4.2). Se empaqueta después de song_ui.js, en el mismo ámbito.
// La línea de tiempo de la canción (un bloque por pista y sección, con el color de su figura, el dibujo de sus notas y
// cuánto dura el patrón que se repite) y el panel de la sección elegida: qué figura y qué nivel toca ahí cada pista.
import { PART_IDS, partsOf, partAt, partKey, partMake, partsCompile, partsRoom, partFigs } from '../core/parts.js';
import { DRUM_RANGES, FIGS, DRUMS, DRUM_IDS } from '../core/compose.js';
import { SKETCH_KINDS } from '../core/sketch.js';

// ---------- la canción tal como va en el equipo ----------
const SGC = { fam: null, key: null, c: null };
function sgCmp0(s = sgState()) {
  if (!s.fam || !s.sections) sgRegen();
  const off = sgOff(), key = JSON.stringify([s.sections.map((x) => [x.mix, x.alt || 0]), [...off], s.prob]);
  if (SGC.fam !== s.fam || SGC.key !== key) Object.assign(SGC, { fam: s.fam, key, c: partsCompile(s.fam, s.sections, { off, prep: (f) => sgFamP(s, f) }) });
  return SGC.c;
}
// v4.3 · y con cada synth en su octava (octave_ui.js)
const SGO = { c0: null, key: null, c: null };
function sgCmp(s = sgState()) { const c0 = sgCmp0(s), key = sgOctSig(s); if (SGO.c0 !== c0 || SGO.key !== key) Object.assign(SGO, { c0, key, c: sgOctApply(c0, s) }); return SGO.c; }
const sgPartOf = (t, id, fam = sgState().fam) => (id ? partsOf(fam, t).find((p) => p.id === id) || null : null);
// La parte que de verdad suena: la de la sección, si cabe en los 8 patrones de la pista
const sgPartAt = (sec, t, c = sgCmp()) => { const id = partAt(sec, t); return id && c.ranges[t]?.[partKey(sec, t)] ? sgPartOf(t, id, c) : null; };
const sgPartName = (p) => p.name || figLabel(p.fig);
const sgHasParts = (s = sgState()) => !!s.fam?.parts && Object.keys(s.fam.parts).length > 0;
// Color de cada figura: el de la pista para la principal y uno fijo por parte, el mismo en toda la herramienta
const SG_COL = { synth: ['#ff7a1a', '#ff9d57'], drum: ['#8a3dff', '#b487ff'], C: ['#35b6e6', '#78cff0'], D: ['#ff2e86', '#ff7db3'], E: ['#f2c230', '#f7d876'], G: ['#8b8e91', '#b3b4b3'], H: ['#8b8e91', '#b3b4b3'] };
const sgColOf = (t, id) => SG_COL[id] || SG_COL[t < 4 ? 'synth' : 'drum'];
const sgColCls = (t, id) => (id ? 'f' + id : t < 4 ? 'fs' : 'fd');
const SG_TAG = { '-': '', l: 'L', g: 'A', h: 'A', a: 'B', f: 'F', b: '↗', k: '▬' };
const sgTagOf = (m, id) => (!id ? SG_TAG[m] : m === 'a' ? `${id}·B` : m === 'l' ? `${id}·L` : id);

// ---------- bloques de la línea de tiempo ----------
// Compases de una cadena, uno a uno, para saber cada cuánto se repite de verdad
function sgChainBars(c, t, from, to) {
  const N = c.stepsT[t], out = [];
  for (let k = from; k <= to; k++) for (let b = 0; b < N / 16; b++) out.push(c.tracks[t][k].notes.filter((e) => e.t >= b * 16 && e.t < (b + 1) * 16).map((e) => [e.t - b * 16, e.n, e.d, e.v, e.p ?? 7]));
  return out;
}
function sgPeriod(bars) { const k = bars.map((b) => JSON.stringify(b)), n = k.length; for (let p = 1; p < n; p++) if (n % p === 0 && k.every((x, i) => x === k[i % p])) return p; return n; }
// [{ l, sec, id, m, s, len, segs: [{ s, len, from, to, bars, per }], per (compases), name, tag }]
function sgRuns(s, c, tl) {
  const out = [];
  for (const x of tl.sections) {
    const scs = tl.scenes.filter((y) => y.sec === x.index);
    for (let l = 0; l < 8; l++) {
      const on = scs.filter((y) => y.tracks[l].key !== 'off' && y.tracks[l].key !== 'timer'); if (!on.length) continue; // el corte calla al final de la subida, o deja sola una pista
      const N = c.stepsT[l], segs = [];
      for (const sc of on) {
        const tr = sc.tracks[l], pass = (tr.to - tr.from + 1) * N, q = segs.at(-1);
        if (q && q.s + q.len === sc.start * 16 && !sc.gap && q.from === tr.from && q.to === tr.to && q.len % pass === 0) q.len += sc.bars * 16; else segs.push({ s: sc.start * 16, len: sc.bars * 16, from: tr.from, to: tr.to, ...(sc.gap ? { gap: true } : {}) });
      }
      for (const g of segs) { g.bars = sgChainBars(c, l, g.from, g.to); g.per = sgPeriod(g.bars); }
      if (!segs.some((g) => g.bars.some((b) => b.length))) continue;
      const p = sgPartAt(x, l, c), m = x.mix[l];
      const s0 = segs[0].s, z = segs.at(-1), only = !!segs[0].gap;
      out.push({ l, sec: x.index, id: p?.id || null, fig: p ? p.fig : s.fam.figs?.[l], m, s: s0, len: z.s + z.len - s0, segs, per: segs[0].per, gap: !!z.gap, only, name: p ? sgPartName(p) : sgPlays(s.fam, l), tag: only ? 'A' : sgTagOf(m, p?.id) });
    }
  }
  return out;
}
const sgBarsTxt = (n) => (n === 1 ? '1 compás' : `${n} compases`);
const sgTimes = (r) => Math.max(1, Math.round(r.len / 16 / r.per));
// Cuánto dura lo que se repite: corto, en el bloque; largo, en el panel y al pasar el ratón
const sgEnd = (r) => r.segs.filter((g, k) => k && !g.gap);
const sgDurShort = (r) => (r.only ? '1 c.' : sgTimes(r) < 2 ? `${Math.min(r.per, r.len / 16)} c.` : `${r.per} c. ×${sgTimes(r)}`);
const sgDurLong = (r) => (r.only ? 'solo en el corte: el último compás' : (sgTimes(r) < 2 ? `${sgBarsTxt(Math.min(r.per, r.len / 16))}, una vez` : `${sgBarsTxt(r.per)}, ${sgTimes(r)} veces`) + (sgEnd(r).length ? ` · remate en los últimos ${sgEnd(r).at(-1).len / 16}` : '') + (r.gap ? ' · y en el corte' : ''));
// El dibujo de las notas, como fondo que se repite con el patrón: se ve de un vistazo dónde vuelve a empezar
const SG_URI = new Map();
function sgNotesURI(bars, drum, col) {
  const key = JSON.stringify([bars, drum, col]); let v = SG_URI.get(key); if (v) return v; if (SG_URI.size > 900) SG_URI.clear();
  const ns = bars.flatMap((b) => b.map((e) => e[1])), lo = Math.min(...ns), span = Math.max(9, Math.max(...ns) - lo), W = bars.length * 16, d = ['', ''];
  bars.forEach((b, i) => { for (const [t, n, len, vel] of b) { const x = +(i * 16 + t).toFixed(2); d[vel < 80 ? 1 : 0] += drum ? `M${x + 0.35} ${vel < 80 ? 9 : 3}V15` : `M${x} ${(14 - ((n - lo) / span) * 12).toFixed(1)}h${Math.max(0.6, Math.min(len, W - x) - 0.2).toFixed(1)}`; } });
  const path = (p, o) => (p ? `<path d="${p}" stroke="${col}" stroke-width="${drum ? 0.55 : 2}" opacity="${o}" fill="none"/>` : '');
  v = 'url(data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 16" preserveAspectRatio="none">${path(d[0], 1)}${path(d[1], 0.6)}</svg>`) + ')';
  SG_URI.set(key, v); return v;
}
const sgPic = (r, g, col) => { const n = Math.min(g.per, g.len / 16), bars = g.bars.slice(0, n); return `background-image:${sgNotesURI(bars, r.l > 3, col)};background-size:${((n * 1600) / g.len).toFixed(4)}% 100%`; };
function sgBlocks(list, nm, total, L) {
  const pct = (x, of) => ((x * 100) / of).toFixed(3), s = sgState();
  return html`<div class="duo-cells fb-row">${list.map(({ r, i }, k) => {
    const q = list[k - 1]?.r, same = q && q.s + q.len === r.s && q.id === r.id, x = s.sections[r.sec], solid = r.m === 'a', cur = S.sgSec === r.sec && S.sgLane === r.l, col = solid ? '#141516' : sgColOf(r.l, r.id)[1];
    return html`<i class="duo-b fb ${sgColCls(r.l, r.id)} m${r.m} ${same ? 'same' : ''} ${cur ? 'cur' : ''}" style="left:${pct(r.s, total)}%;width:${pct(r.len, total)}%" data-act="sgdBlock" data-r="${i}" data-a="${r.s}" data-b="${r.s + r.len}" title="${nm} · ${L[x.id] || x.id} · ${r.tag} · ${r.name} · ${sgDurLong(r)}"><span class="fb-h"><b>${r.tag}</b><em>${r.name}</em></span><small>${sgDurShort(r)}</small>${r.segs.map((g, k) => html`<u class="${k ? 'end' : ''}" style="left:${pct(g.s - r.s, r.len)}%;width:${pct(g.len, r.len)}%;${raw(sgPic(r, g, col))}"></u>`)}</i>`;
  })}</div>`;
}
// Clic en un bloque: suena en bucle la vuelta que hay bajo el ratón, y la sección y la pista quedan elegidas en el panel
function sgBlockAt(el, e) {
  const r = soloCur().runs[+el.dataset.r]; if (!r) return null;
  const box = el.getBoundingClientRect(), x = Math.max(0, Math.min(r.len - 1, ((e?.clientX ? e.clientX - box.left : 0) / Math.max(1, box.width)) * r.len)), g = [...r.segs].reverse().find((y) => r.s + x >= y.s) || r.segs[0];
  const pass = Math.max(g.bars.length, g.per) * 16, a = g.s + Math.floor((r.s + x - g.s) / pass) * pass;
  sgPick(r.sec, r.l); return [a, Math.min(a + pass, g.s + g.len)];
}

function sgLegend(s) {
  const c = sgCmp(s), ids = PART_IDS.filter((id) => [0, 1, 2, 3, 4, 5, 6, 7].some((t) => partsOf(c, t).some((p) => p.id === id)));
  return html`<p class="note duo-legend fb-leg"><span><i class="fs"></i><i class="fd"></i>la figura principal de cada pista</span>${ids.length ? html`<span>${ids.map((id) => html`<i class="f${id}"></i><b>${id}</b> `)}otra figura, solo en esas secciones</span>` : ''}<span><b>L</b> ligero · <b>A</b> groove · <b>B</b> groove B · <b>▬</b> notas largas · <b>F</b> remate y fill · <b>↗</b> subida</span><span><b>2 c. ×4</b> un patrón de 2 compases que suena 4 veces</span></p>`;
}

// ---------- la sección elegida ----------
const sgSecIx = (s = sgState()) => Math.max(0, Math.min((s.sections?.length || 1) - 1, S.sgSec ?? 0));
function sgPick(i, t = null) {
  if (t != null) S.sgLane = t; const was = S.sgSec, l = sgState().sections; if (l[was ?? 0]?.id !== l[i]?.id) S.sgAll = false; S.sgSec = i; // al pasar a otra sección, los cambios van solo a ella
  if (SGI.sec && (was !== i || (t != null && SGI.t !== t))) { if (t != null) { SGI.t = t; SGI.fig = ''; SGI.page = 0; } SGI.cache = null; }
}
// Las secciones a las que van los cambios: solo la elegida o todas las que se llaman igual
const sgSameSecs = (s = sgState()) => { const id = s.sections[sgSecIx(s)].id; return s.sections.map((x, i) => (x.id === id ? i : -1)).filter((i) => i >= 0); };
const sgScope = (s = sgState()) => (S.sgAll ? sgSameSecs(s) : [sgSecIx(s)]);
// Cambia qué toca una o varias pistas en esas secciones. list: [{ t, to: 'main' | 'off' | 'part' | 'new', id, fig, seed, pat, m }]
function sgAltApply(ix, list, opts = {}, loose = false) {
  const s = sgState(), o = sgOpts(s);
  return sgSections((secs, fam) => {
    const parts = { ...(fam.parts || {}) };
    for (const x of list) {
      const t = x.t; let id = x.to === 'part' ? x.id : null;
      if (x.to === 'new') {
        const used = new Set(secs.filter((_, i) => !ix.includes(i)).map((y) => y.alt?.[t]).filter(Boolean)), cur = secs[ix[0]].alt?.[t];
        id = cur && !used.has(cur) ? cur : PART_IDS.find((y) => !used.has(y)); if (!id) return 'full';
        parts[t] = [...(parts[t] || []).filter((p) => p.id !== id && used.has(p.id)), partMake(o, fam, t, { id, fig: x.fig, seed: x.seed ?? null, pat: x.pat ?? null })].sort((a, b) => PART_IDS.indexOf(a.id) - PART_IDS.indexOf(b.id));
      }
      for (const i of ix) {
        const y = secs[i]; let m = x.m || y.mix[t]; if (x.to === 'off') m = '-'; else if (x.to && m === '-') m = 'g';
        if (id && t > 3 && (m === 'b' || m === 'f')) m = 'g';
        if (id && t < 4 && m === 'l' && !x.m && !y.alt?.[t] && !loose) m = 'g'; // una figura nueva entra entera; luego se puede dejar suelta
        if (m !== y.mix[t]) { y.mix = y.mix.slice(0, t) + m + y.mix.slice(t + 1); y.energy = mixEnergy(y.mix); }
        if (!x.to) continue; const alt = { ...(y.alt || {}) }; if (id) alt[t] = id; else if (x.to === 'main') delete alt[t]; y.alt = alt;
      }
    }
    return { fam: { ...fam, parts }, sections: secs };
  }, { ...opts, keep: ix });
}
// Oír el cambio: si no suena nada, o suena otro trozo, pone en bucle el principio de la sección
function sgHear(i = sgSecIx()) {
  const dk = SOLO_DECK, T = dk.T, x = soloCur().tl.sections.find((y) => y.index === i); if (!x || dk.cfg.outs().blocked) return;
  const a = x.start * 16, b = a + x.bars * 16; if (T.playing === 'notes' && (!T.sel || (T.sel.from < b && T.sel.to > a))) return;
  dk.select(a, a + Math.min(x.bars, 8) * 16);
}
// Variar (V): otra figura en esta sección para lo que lleva la melodía; si no suena, para el bajo o la percusión
function sgVary() {
  const s = sgState(), i = sgSecIx(s), sec = s.sections[i], off = sgOff(), o = sgOpts(s), can = (t) => !off.has(t) && !s.locked.includes(t) && !'-b'.includes(sec.mix[t]);
  const mel = [1, 2, 3].filter(can), ts = mel.length ? [...mel, ...(can(0) && Math.random() < 0.35 ? [0] : [])] : can(0) ? [0] : [7, 6, 5].filter(can).slice(0, 1);
  if (!ts.length) { toast('En esta sección no suena ninguna pista que se pueda variar: pon una en A o quita su candado.', 4500); return; }
  const figs = (t) => partFigs(o, t, sec, [s.fam.figs?.[t], ...partsOf(s.fam, t).map((p) => p.fig)]), item = (t, k = 0) => { const fig = figs(t)[k]; return fig ? { t, to: 'new', fig, seed: sgSeed() } : null; };
  const list = ts.map((t) => item(t)).filter(Boolean); if (list.length > 1 && sgAltApply(sgScope(s), list, { quiet: true })) { sgHear(i); return; }
  for (let k = 0; k < 6; k++) { const x = item(ts[0], k); if (x && (sgAltApply(sgScope(s), [x], { quiet: true }) || sgAltApply(sgScope(s), [x], { quiet: true }, true))) { sgHear(i); return; } } // otra más corta, o suelta, puede caber
  const t = ts[0], have = partsOf(s.fam, t).filter((p) => p.id !== sec.alt?.[t])[0]; // no cabe una nueva: otra de las que ya tiene la pista
  if (have && sgAltApply(sgScope(s), [{ t, to: 'part', id: have.id }], { quiet: true })) { sgHear(i); return; }
  sgNoFit([t]);
}
// No cabe: se dice con números y, si tocando otras secciones se puede, se ofrece hacer sitio
function sgNoFit(ts, c = null, pr = null, keep = []) {
  const t = ts[0] ?? 1, u = c?.use[t], nm = SONG_TRACKS[t].label, txt = `No cabe en ${nm}${u?.fail.length && u.want < 99 ? `: harían falta ${u.want} patrones de 32 pasos y tiene ${u.cap}${u.cap < 8 ? ' (el otro es su silencio)' : ''}` : ''}.`;
  const s = sgState(), fam = s.fam, secs = s.sections, L = SG_SEC(), room = pr && ts.length === 1 ? partsRoom(pr.fam, pr.sections, t, { keep: new Set(keep), off: sgOff(), prep: (x) => sgFamP(s, x) }) : null;
  if (!room) { toast(`${txt} Repite ahí una figura que ya tenga la pista o quita la de otra sección.`, 7000); return; }
  const of = (to) => [...new Set(room.did.filter((x) => x.to === to).map((x) => `«${L[secs[x.i]?.id] || pr.sections[x.i].id}»`))].join(', '), g = of('g'), m = of('main');
  const what = [g ? `${g}: entera en vez de suelta` : '', m ? `${m}: vuelve a la figura principal` : ''].filter(Boolean).join(' · ');
  toastAct(`${txt} Se puede hacer sitio en ${nm}. ${what}.`, 'Hacer sitio', () => { if (s.fam !== fam || s.sections !== secs) return; if (sgSections(() => ({ fam: room.fam, sections: room.sections }))) sgHear(); }, 12000);
}
const sgSeed = () => Math.floor(Math.random() * 1e9);

// ---------- panel ----------
const SG_LEV = (t, part) => (part ? ['-', 'l', 'g', 'a'] : t < 4 ? ['-', 'l', 'g', 'a', 'k', 'b'] : ['-', 'l', 'g', 'a', 'f', 'b']);
const SG_LEV_TXT = { '-': 'Silencio', l: 'Ligero: pocas notas', g: 'Groove A', a: 'Con los acordes del groove B', f: 'Remate y fill', b: 'Subida', k: 'Notas largas' };
function sgFigMenu(t, sec, p) {
  const s = sgState(), drum = t > 3, v = sec.mix[t] === '-' ? 'off' : p ? 'part:' + p.id : 'main', opt = ([x, l]) => html`<option value="${x}" ${v === x ? 'selected' : ''}>${l}</option>`;
  const mine = (lib.settings.patterns || []).filter((x) => (x.kind === 'drum') === drum);
  return html`<select class="field small ssp-fig" data-act="sgAlt" data-t="${t}" aria-label="Figura de ${SONG_TRACKS[t].label} en esta sección">${opt(['off', 'Silencio'])}<optgroup label="Las de esta pista">${opt(['main', `A · ${sgPlays(s.fam, t)}`])}${partsOf(s.fam, t).map((x) => opt(['part:' + x.id, `${x.id} · ${sgPartName(x)}`]))}</optgroup>${drum ? html`<optgroup label="Otra figura aquí">${DRUM_IDS.map((k) => opt(['fig:' + k, DRUMS[k].label]))}</optgroup>` : sgFigGroups(([k, l]) => opt(['fig:' + k, l]))}${mine.length ? html`<optgroup label="Tus patrones">${mine.map((x) => opt(['pat:' + x.id, x.name]))}</optgroup>` : ''}</select>`;
}
// Los 8 patrones de una pista, cada uno con el color y la letra de lo que guarda
function sgSlots8(t, c = sgCmp()) {
  const u = c.use[t], used = new Set(); if (!u) return '';
  for (const sec of soloCur().tl.sections) for (const tr of [sec.tracks[t], sec.mid?.[t]]) if (tr && tr.key !== 'off' && tr.key !== 'timer') for (let k = tr.from; k <= tr.to; k++) used.add(k);
  const order = partsOf(c, t), RO = { 0: 'L', 1: 'A', 3: 'A′', 4: 'F', 5: 'B', 6: '↗' };
  return html`<span class="ssp-s8" role="img" aria-label="${used.size} de 8 patrones${c.stepsT[t] === 32 ? ', de 32 pasos' : ''}" title="${used.size} de 8 patrones${c.stepsT[t] === 32 ? ', de 32 pasos' : ''}">${Array.from({ length: 8 }, (_, k) => { const p = c.who[t][k] ? order[c.who[t][k] - 1] : null, ro = c.roles?.[t]?.[k] ?? DRUM_RANGES.off[0], on = used.has(k); return html`<i class="${on ? sgColCls(t, p?.id) + ' r' + ro : 'no'}">${on ? (p ? p.id : RO[ro] || 'A') : ''}</i>`; })}</span>`;
}
function sgSecPanel(s, L) {
  const i = sgSecIx(s), c = sgCmp(s), cur = soloCur(), x = s.sections[i], tx = cur.tl.sections.find((y) => y.index === i), off = sgOff(), same = sgSameSecs(s), nm = L[x.id] || x.id;
  const btn = (v, on, l) => html`<button class="${on ? 'on' : ''}" data-act="sgScopeSet" data-v="${v}" aria-pressed="${on}">${l}</button>`;
  const rows = SONG_TRACKS.map((tr, t) => {
    if (off.has(t)) return '';
    const m = x.mix[t] === 'h' ? 'g' : x.mix[t], p = sgPartAt(x, t, c), r = cur.runs.find((y) => y.sec === i && y.l === t && !y.only), lev = SG_LEV(t, !!p), mm = p && !lev.includes(m) ? 'g' : m, solid = m === 'a';
    return html`<div class="ssp-r ${S.sgLane === t ? 'cur' : ''} ${m === '-' ? 'off' : ''}"><button class="ssp-n" data-act="sgLaneSel" data-t="${t}" aria-pressed="${S.sgLane === t}" title="Ver ideas para esta pista en esta sección"><i class="ssp-c ${m === '-' ? '' : sgColCls(t, p?.id)}"></i>${tr.label}</button>
      ${sgFigMenu(t, x, p)}
      <span class="segb ssp-l" role="group" aria-label="Nivel">${lev.map((v) => html`<button class="${v === mm ? 'on' : ''}" data-act="sgLev" data-t="${t}" data-v="${v}" aria-pressed="${v === mm}" title="${SG_LEV_TXT[v]}" aria-label="${SG_LEV_TXT[v]}">${v === '-' ? '–' : SG_TAG[v]}</button>`)}</span>
      <span class="ssp-p">${r ? html`<i class="${sgColCls(t, p?.id)} ${solid ? 'ma' : ''}" style="${raw(sgPic(r, { ...r.segs[0], len: r.segs[0].per * 16 }, solid ? '#141516' : sgColOf(t, p?.id)[1]))}"></i><small>${sgDurLong(r)}</small>` : html`<small>${m === '-' ? 'Aquí no suena' : 'Sin notas en este nivel'}</small>`}</span>
      ${t < 4 && m !== '-' ? sgOctCtl(t, p ? sgPartOf(t, p.id) : null, s) : html`<span class="oct none"></span>`}
      ${sgSlots8(t, c)}
      <button class="duo-dice" data-act="sgAltDice" data-t="${t}" title="Otra figura para esta pista, solo en esta sección" aria-label="Otra figura" ${m === '-' ? 'disabled' : ''}>↻</button></div>`;
  });
  return html`<section class="ssp" id="sgSecBox" aria-label="Sección elegida"><div class="ssp-h">
      <button class="btn small" data-act="sgSecGo" data-d="-1" ${i ? '' : 'disabled'} title="Sección anterior" aria-label="Sección anterior">‹</button>
      <select class="field small ssp-id" data-act="sgSecType" data-i="${i}" aria-label="Nombre de la sección">${[...new Set([x.id, ...SEC_IDS])].map((id) => html`<option value="${id}" ${id === x.id ? 'selected' : ''}>${L[id] || id}</option>`)}</select>
      <button class="btn small" data-act="sgSecGo" data-d="1" ${i < s.sections.length - 1 ? '' : 'disabled'} title="Sección siguiente" aria-label="Sección siguiente">›</button>
      <span class="ssp-b"><button class="btn small" data-act="sgSecBars" data-i="${i}" data-d="-1" ${x.bars <= 4 ? 'disabled' : ''} aria-label="Menos compases">−</button><b>${sgBarsTxt(x.bars)}</b><button class="btn small" data-act="sgSecBars" data-i="${i}" data-d="1" ${x.bars >= 32 ? 'disabled' : ''} aria-label="Más compases">+</button></span>
      <span class="note ssp-w">${tx ? `${dkBars(tx.start * 16, (tx.start + tx.bars) * 16)} · ${sceneRange(cur.tl, tx)}${cur.tl.scenes.some((y) => y.sec === i && y.gap) ? ' · con corte' : ''}` : 'No cabe en las 16 escenas'}</span><span class="sp"></span>
      <button class="btn" data-act="sgVary" title="V · otra figura en esta sección para lo que lleva la melodía">Variar esta sección</button>
      <select class="field small" data-act="sgSecCopy" aria-label="Copiar de otra sección"><option value="">Copiar de…</option>${s.sections.map((y, k) => (k === i ? '' : html`<option value="${k}">${k + 1} · ${L[y.id] || y.id}</option>`))}</select>
      <button class="btn small" data-act="sgSecDup" data-i="${i}" title="Duplicar la sección" aria-label="Duplicar la sección">⧉</button><button class="btn small" data-act="sgSecDel" data-i="${i}" ${s.sections.length > 1 ? '' : 'disabled'} title="Quitar la sección" aria-label="Quitar la sección">✕</button></div>
    ${same.length > 1 ? html`<div class="ssp-sc"><span class="note">Los cambios van</span><span class="segb">${btn('one', !S.sgAll, 'solo a esta')}${btn('all', !!S.sgAll, `a las ${same.length} «${nm}»`)}</span></div>` : ''}
    <div class="ssp-t">${rows}</div>
    <p class="note">Cada pista tiene 8 patrones para toda la canción: ahí se ve qué guarda cada uno. Si hace falta sitio, los de esa pista pasan solos a 32 pasos. En Circuit Tracks todas las figuras de un synth suenan con su mismo patch.</p></section>`;
}
// Qué guarda cada patrón de cada pista, para montar la canción a mano
function sgSlotTable(c = sgCmp()) {
  const off = sgOff();
  return html`<div class="ssp-tb">${SONG_TRACKS.map((tr, t) => (off.has(t) ? '' : html`<div><b>${tr.label}</b>${sgSlots8(t, c)}<small>${c.stepsT[t] === 32 ? '32 pasos' : '16 pasos'}${partsOf(c, t).map((p) => html` · ${p.id} ${sgPartName(p)}`)}</small></div>`))}</div>`;
}
const sgSlotLines = (c = sgCmp()) => SONG_TRACKS.map((tr, t) => { if (sgOff().has(t)) return null; const o = partsOf(c, t), n = c.use[t]?.n || 0, RO = { 0: 'L', 1: 'A', 3: "A'", 4: 'fill', 5: 'B', 6: 'build' }; return `  ${tr.label.padEnd(8)} ${String(c.stepsT[t]).padStart(2)} pasos   ${c.tracks[t].slice(0, 7).map((p, k) => (p.notes.length ? `${k + 1} ${c.who[t][k] ? `${o[c.who[t][k] - 1].id} ${sgPartName(o[c.who[t][k] - 1])}` : RO[c.roles[t][k]] || 'A'}` : null)).filter(Boolean).join(' · ')}${n > 7 ? ` · 8 ${c.who[t][7] ? o[c.who[t][7] - 1].id : 'A'}` : ''}`; }).filter(Boolean);

Object.assign(A, {
  sgSecGo: (el) => { const i = sgSecIx() + +el.dataset.d; if (i < 0 || i >= sgState().sections.length) return; sgPick(i); const x = soloCur().tl.sections.find((y) => y.index === i), T = SOLO_DECK.T; if (x && T.playing === 'notes' && T.sel) SOLO_DECK.select(x.start * 16, (x.start + x.bars) * 16); else rerender(); },
  sgLaneSel: (el) => { const t = +el.dataset.t; S.sgLane = t; SGI.sec = true; SGI.t = t; SGI.fig = ''; SGI.page = 0; SGI.cache = null; rerender(); document.querySelector('.sg-ideas')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); },
  sgScopeSet: (el) => { S.sgAll = el.dataset.v === 'all'; SGI.cache = null; rerender(); },
  sgVary: () => sgVary(),
  sgLev: (el) => { const t = +el.dataset.t, v = el.dataset.v; S.sgLane = t; if (sgAltApply(sgScope(), [{ t, m: v }])) sgHear(); },
  sgAltDice: (el) => {
    const s = sgState(), t = +el.dataset.t, sec = s.sections[sgSecIx(s)], p = sgPartOf(t, partAt(sec, t)); S.sgLane = t;
    const figs = partFigs(sgOpts(s), t, sec, [s.fam.figs?.[t], ...(p ? [p.fig] : []), ...partsOf(s.fam, t).map((x) => x.fig)]).slice(0, 6);
    if (figs.some((fig, k) => sgAltApply(sgScope(s), [{ t, to: 'new', fig, seed: sgSeed() }], { quiet: k < figs.length - 1 }))) sgHear();
  },
});
document.addEventListener('change', (e) => {
  const el = e.target, act = el.dataset?.act;
  if (act === 'sgSecCopy') { const k = +el.value, s = sgState(), src = s.sections[k], ix = sgScope(s); if (el.value === '' || !src) return; if (sgSections((secs) => { for (const i of ix) { secs[i].mix = src.mix; secs[i].energy = src.energy; secs[i].alt = { ...(src.alt || {}) }; } return secs; })) sgHear(); return; }
  if (act !== 'sgAlt') return;
  const t = +el.dataset.t, v = el.value, [k, id] = v.split(':'), drum = t > 3; S.sgLane = t; let x;
  if (k === 'off' || k === 'main') x = { t, to: k };
  else if (k === 'part') x = { t, to: 'part', id };
  else if (k === 'fig') x = { t, to: 'new', fig: id, seed: sgSeed() };
  else { const p = (lib.settings.patterns || []).find((y) => y.id === v.slice(4)); if (!p) return; x = { t, to: 'new', fig: drum ? (DRUMS[p.style] ? p.style : sgState().fam.style) : FIGS[p.style] ? p.style : 'lead', seed: 1, pat: sgPatOf(p) }; }
  if (sgAltApply(sgScope(), [x])) sgHear();
});
