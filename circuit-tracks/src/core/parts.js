// core/parts.js — v4.2 · otra figura en cada sección de la canción de Circuit Tracks.
// Cada pista tiene su figura principal (grooves A y B) y, además, partes (C, D, E…): otra figura, escrita sobre la misma
// armonía, que suena solo en las secciones que se elija. La sección lo dice en `alt` ({ pista: 'C' }); su letra (`mix`) sigue
// diciendo cómo: g entera · a con la armonía de B · l suelta.
// Circuit Tracks guarda 8 patrones por pista, así que aquí se reparten: solo se escriben los que usa alguna sección y, si no
// caben de 16 pasos, los de esa pista pasan a 32 (dos compases por patrón, el doble de sitio). El 8 es el silencio.
import { composeSong, songIdea, muHash, muShift, FIGS, KINDS, DRUMS, DRUM_RANGES } from './compose.js';
import { muMixEnergy } from './struct.js';
import { rng } from './theory.js';

export const PART_IDS = ['C', 'D', 'E', 'G', 'H'];
// Qué papel toca cada letra de la estructura
export const MIX_KEY = { '-': 'off', l: 'light', g: 'groove', h: 'groove2', a: 'alt', f: 'fillbuild', b: 'build', k: 'break' };
export const partsOf = (fam, t) => fam?.parts?.[t] || [];
// La parte que toca la pista t en una sección (en la batería, los remates y las subidas son siempre los de la canción)
export function partAt(sec, t) { const m = sec.mix[t], id = sec.alt?.[t]; return id && m !== '-' && !(t > 3 && (m === 'b' || m === 'f')) ? id : null; }
const ptMode = (m) => (m === 'a' ? 'a' : m === 'l' ? 'l' : 'g');
export const partKey = (sec, t) => { const id = partAt(sec, t); return id ? `${id}:${ptMode(sec.mix[t])}` : null; };
const ptIdea = (o, fam) => fam.idea || { ...songIdea(o), prog: [0], H: [0, 0], HB: [0, 0], M: 2 }; // canciones de antes de la 4.0: sobre la tónica

// ---------- escribir una parte ----------
// { id, fig, seed (null: la de la canción), pat? (un patrón propio) } → la receta con sus 8 patrones, como los de cualquier pista
export function partMake(o, fam, t, { id, fig, seed = null, pat = null }) {
  const sd = seed ?? muHash('parte', id, t, fig, o.seed, o.pseed ?? '') % 1e9;
  const f = composeSong({ ...o, lanes: { ...(o.lanes || {}), [t]: { fig, seed: sd, ...(seed == null ? { tw: 1 } : {}), ...(pat ? { pat } : {}) } }, locked: null, only: new Set([t]), prev: fam, idea: ptIdea(o, fam) });
  return { id, fig, seed, ...(pat ? { pat } : {}), name: f.names[t] || null, pats: f.tracks[t], ranges: f.ranges[t], roles: f.roles[t], phrase: f.phrase[t] };
}
// Una parte de una pista con candado: las mismas notas, llevadas a la tónica y la escala nuevas
export function partMove(o, was, now, t, p) {
  if (!was || was.steps !== now.steps) return partMake(o, now, t, p);
  const prev = { ...was, tracks: was.tracks.map((x, i) => (i === t ? p.pats : x)) }, f = composeSong({ ...o, lanes: {}, only: null, prev, locked: new Set([0, 1, 2, 3, 4, 5, 6, 7]), idea: ptIdea(o, now) });
  return { ...p, pats: f.tracks[t] };
}
// Las partes de una canción después de componerla otra vez. fresh: canción nueva (la misma figura con otras notas o, si la
// principal pasa a ser esa, otra que contraste); reseed: otros patrones
export function partsRemake(o, was, now, { locked = new Set(), only = null, fresh = false, reseed = false, sections = [] } = {}) {
  if (!was?.parts) return now; const parts = {};
  const figOf = (t, p) => { if (!fresh || p.fig !== now.figs?.[t]) return p.fig; const sec = sections.find((x) => partAt(x, t) === p.id) || { id: 'verse' }; return partFigs(o, t, sec, [now.figs[t], ...was.parts[t].map((x) => x.fig)], rng(muHash('contraste', o.seed, t, p.id)))[0] || p.fig; };
  for (const k of Object.keys(was.parts)) {
    const t = +k; if (!was.parts[k]?.length) continue;
    parts[t] = was.parts[k].map((p) => (only && !only.has(t) ? p : locked.has(t) ? partMove(o, was, now, t, p) : { ...partMake(o, now, t, { id: p.id, fig: figOf(t, p), seed: fresh || reseed ? null : p.seed, pat: fresh ? null : p.pat }), ...(p.oct ? { oct: p.oct } : {}) }));
  }
  return { ...now, parts };
}
// Otra estructura con las mismas partes: cada una pasa a la sección del mismo nombre y, si no hay, a las del mismo momento.
export function partsCarry(was, now, tracks = [0, 1, 2, 3, 4, 5, 6, 7]) {
  const of = (t, f) => { const l = was.filter((x) => f(x) && x.mix[t] !== '-').map((x) => x.alt?.[t] || ''); if (!l.length) return undefined; return l.sort((a, b) => l.filter((x) => x === b).length - l.filter((x) => x === a).length)[0]; };
  return now.map((x) => {
    const alt = { ...(x.alt || {}) };
    for (const t of tracks) { if (x.mix[t] === '-') continue; const id = of(t, (y) => y.id === x.id) ?? (partWhen(x) ? of(t, (y) => partWhen(y) === partWhen(x)) : ''); if (id) alt[t] = id; else delete alt[t]; }
    const { alt: _, ...rest } = x; if (!Object.keys(alt).length) return rest;
    const mix = [...x.mix].map((m, t) => (t < 4 && m === 'l' && alt[t] && tracks.includes(t) ? 'g' : m)).join(''); return { ...rest, alt, ...(mix !== x.mix ? { mix, energy: Math.max(x.energy, muMixEnergy(mix)) } : {}) }; // entera, no suelta
  });
}
// Quita las partes que ya no toca ninguna sección, y las marcas de partes que no existen
export function partsPrune(fam, sections) {
  const secs = sections.map((x) => { if (!x.alt) return x; const alt = Object.fromEntries(Object.entries(x.alt).filter(([t, id]) => x.mix[+t] !== '-' && partsOf(fam, t).some((p) => p.id === id))), { alt: _, ...rest } = x; return Object.keys(alt).length ? { ...rest, alt } : rest; });
  if (!fam.parts) return { fam, sections: secs };
  const parts = {}; for (const t of Object.keys(fam.parts)) { const l = fam.parts[t].filter((p) => secs.some((x) => x.alt?.[t] === p.id)); if (l.length) parts[t] = l; }
  const { parts: _, ...rest } = fam; return { fam: Object.keys(parts).length ? { ...rest, parts } : rest, sections: secs };
}

// ---------- repartir los 8 patrones ----------
const ptSig = (p) => JSON.stringify(p.notes.map((e) => [e.t, e.n, e.d, e.v, e.lane, e.p ?? 7, !!e.slide])), ptSame = (a, b) => ptSig(a) === ptSig(b);
// Una cadena que repite lo mismo antes de acabar, en su parte que no se repite (suena igual y ocupa menos)
function ptTrim(src, [a, b]) { const k = src.slice(a, b + 1).map(ptSig), n = k.length; for (let p = 1; p < n; p++) if (n % p === 0 && k.every((x, i) => x === k[i % p])) return [a, a + p - 1]; return [a, b]; }
// Tramos seguidos de patrones que hacen falta, con las cadenas que salen de cada uno
function ptBlocks(src, roles, who, need) {
  const out = [];
  for (const [a, b] of need.map(([, r]) => r).sort((x, y) => x[0] - y[0] || x[1] - y[1])) { const l = out.at(-1); if (l && a <= l.b) l.b = Math.max(l.b, b); else out.push({ src, roles, who, a, b, keys: [] }); }
  for (const [key, [a, b]] of need) out.find((x) => a >= x.a && b <= x.b).keys.push([key, a, b]);
  return out;
}
const ptJoin = (p, q) => ({ ...p, steps: p.steps * 2, notes: [...p.notes, ...q.notes.map((e) => ({ ...e, t: e.t + p.steps }))] });
function ptLay(blocks, x2) {
  const pats = [], ranges = { off: [7, 7] }, roles = [], who = [];
  for (const bl of blocks) {
    const at = pats.length, n = bl.b - bl.a + 1, f = x2 ? 2 : 1;
    for (let i = 0; i < n; i += f) {
      const p = bl.src[bl.a + i], j = bl.a + ((i + 1) % n), q = x2 ? bl.src[j] : null, ra = bl.roles?.[bl.a + i] ?? 1, rb = q ? bl.roles?.[j] ?? 1 : ra;
      pats.push(q ? ptJoin(p, q) : p); roles.push(rb === 3 || rb === 4 ? rb : ra); who.push(bl.who);
    }
    for (const [key, a, b] of bl.keys) ranges[key] = [at + Math.floor((a - bl.a) / f), at + Math.floor((b - bl.a) / f)];
  }
  return { pats, ranges, roles, who };
}
// La canción tal como va en el equipo. Las pistas sin partes salen como estaban. En las que las tienen: tracks (8 patrones),
// ranges (la cadena de cada papel y de cada parte), roles, who (de qué es cada patrón: 0 la principal, 1 la primera parte…).
// stepsT: pasos por patrón de cada pista · use[t]: { n, cap, want (los que harían falta; con tightest, los mínimos), steps, fail } (fail: partes que no caben y suenan con la principal)
export function partsCompile(fam, sections, { off = new Set(), prep = (x) => x, tightest = false, quiet = false } = {}) {
  const base = prep(fam), N = fam.steps, has = (t) => !off.has(t) && partsOf(fam, t).length && sections.some((x) => partAt(x, t));
  const out = { ...base, tracks: [...base.tracks], ranges: [...(base.ranges || [])], roles: [...(base.roles || [])], stepsT: Array(8).fill(N), who: Array.from({ length: 8 }, () => Array(8).fill(0)), use: Array(8).fill(null) };
  for (let t = 0; t < 8; t++) {
    if (off.has(t)) continue;
    const rg0 = base.ranges?.[t] || DRUM_RANGES, silent = quiet || sections.some((x) => x.mix[t] === '-'), cap = silent ? 7 : 8;
    const needOf = (skip) => {
      const keys = new Set(), parts = new Map();
      for (const x of sections) { if (x.mix[t] === '-') continue; const id = partAt(x, t); if (id && !skip.has(id) && partsOf(fam, t).some((p) => p.id === id)) (parts.get(id) || parts.set(id, new Set()).get(id)).add(ptMode(x.mix[t])); else keys.add(MIX_KEY[x.mix[t]]); }
      return { keys, parts };
    };
    if (!has(t)) { const { keys } = needOf(new Set()), s = new Set(); for (const k of keys) { const r = rg0[k]; for (let i = r[0]; i <= r[1]; i++) s.add(i); } out.use[t] = { n: s.size, cap, steps: N, fail: [] }; continue; }
    const skip = new Set(), order = partsOf(fam, t); let res = null, want = 99;
    while (!res) {
      const { keys, parts } = needOf(skip);
      const blocks = (tight, exact) => {
        const need = [...keys].map((k) => [k, ptTrim(base.tracks[t], tight && t < 4 && k === 'groove' ? rg0.mid || rg0.groove : rg0[k])]); if (keys.has('groove') && rg0.mid) need.push(['mid', ptTrim(base.tracks[t], rg0.mid)]);
        const put = (n) => (n.length ? ptBlocks(base.tracks[t], base.roles?.[t], 0, n) : []), alone = (x) => exact && t < 4 && x[0] === 'build'; // la subida de un synth repite un compás suelto: con 32 pasos pide su propio patrón
        const l = [...put(need.filter((x) => !alone(x))), ...put(need.filter(alone))];
        for (const [id, ms] of parts) {
          const i = order.findIndex((p) => p.id === id), p = order[i], src = prep({ ...fam, tracks: fam.tracks.map((x, k) => (k === t ? p.pats : x)) }).tracks[t], pb = N / 16, full = ptTrim(src, [1, Math.max(1, Math.ceil(p.phrase / pb))]), nd = [];
          const alt = t > 3 ? [5, 5] : ptTrim(src, p.ranges.alt);
          for (const m of ms) nd.push([`${id}:${m}`, m === 'g' ? full : m === 'a' ? alt : t < 4 ? p.ranges.light : [0, 0]]);
          l.push(...ptBlocks(src, p.roles, i + 1, nd));
        }
        return l;
      };
      for (const [tight, x2, exact] of [[false, false], ...(N === 16 ? [[false, true, true], [false, true], [true, true]] : [[true, false]])]) { const r = ptLay(blocks(tight, exact), x2); if (!skip.size) want = Math.min(want, r.pats.length); if (r.pats.length <= cap) { res ||= { ...r, steps: x2 ? N * 2 : N }; if (!tightest) break; } }
      if (!res) { const last = [...order].reverse().find((p) => parts.has(p.id)); if (!last) break; skip.add(last.id); }
    }
    if (!res) { out.use[t] = { n: cap, cap, want, steps: N, fail: order.map((p) => p.id) }; continue; }
    const empty = { ...base.tracks[t][0], steps: res.steps, notes: [] }, n = res.pats.length;
    while (res.pats.length < 8) { res.pats.push(empty); res.roles.push(7); res.who.push(0); }
    out.tracks[t] = res.pats; out.ranges[t] = n > 7 ? { ...res.ranges, full: true } : res.ranges; out.roles[t] = res.roles; out.who[t] = res.who; out.stepsT[t] = res.steps; out.use[t] = { n, cap, want, steps: res.steps, fail: [...skip] };
  }
  return out;
}
// v4.3 · la octava de cada figura. octOf(t, parte o null) → octavas que se mueve; toda la figura a la vez, para que no se parta
export function partsShift(c, octOf) {
  return { ...c, tracks: c.tracks.map((ps, t) => {
    if (t > 3) return ps; const out = [...ps], who = c.who[t];
    for (const w of new Set(who)) { const k = octOf(t, w ? partsOf(c, t)[w - 1] : null); if (!k) continue; const ix = who.map((x, i) => (x === w ? i : -1)).filter((i) => i >= 0), all = muShift(ix.flatMap((i) => ps[i].notes), k); let j = 0; for (const i of ix) out[i] = { ...ps[i], notes: ps[i].notes.map(() => all[j++]) }; }
    return out;
  }) };
}
// Hacer sitio en una pista para lo que no cabe, tocando lo menos posible fuera de las secciones `keep`: primero, lo suelto
// pasa a entero (y las partes, a los acordes de A); después, la parte que menos suena vuelve a la principal.
// Devuelve { fam, sections, did: [{ i, to: 'g' | 'main' }] } o null si ni así cabe
export function partsRoom(fam, sections, t, { keep = new Set(), off = new Set(), prep = (x) => x } = {}) {
  const look = (q) => partsCompile(q.fam, q.sections, { off, prep }).use[t], did = []; let cur = { fam, sections }, u = look(cur);
  const set = (hit, f) => { if (!hit.length) return false; const next = partsPrune(cur.fam, cur.sections.map((x, i) => (hit.includes(i) ? f({ ...x }) : x))), v = look(next); if (v.fail.length > u.fail.length || (v.fail.length === u.fail.length && (v.want ?? 0) >= (u.want ?? 0))) return false; cur = next; u = v; return true; };
  const where = (f) => cur.sections.map((x, i) => (!keep.has(i) && x.mix[t] !== '-' && f(x) ? i : -1)).filter((i) => i >= 0), full = (x) => ({ ...x, mix: x.mix.slice(0, t) + 'g' + x.mix.slice(t + 1), energy: muMixEnergy(x.mix.slice(0, t) + 'g' + x.mix.slice(t + 1)) });
  const ids = [null, ...partsOf(fam, t).map((p) => p.id)];
  for (const id of ids) for (const m of id ? ['l', 'a'] : ['l']) { if (!u.fail.length) break; const hit = where((x) => partAt(x, t) === id && x.mix[t] === m); if (set(hit, full)) did.push(...hit.map((i) => ({ i, to: 'g' }))); }
  const bars = (id) => cur.sections.reduce((a, x) => a + (partAt(x, t) === id ? x.bars : 0), 0);
  for (const id of ids.slice(1).filter((x) => ![...keep].some((i) => partAt(sections[i], t) === x)).sort((a, b) => bars(a) - bars(b))) { if (!u.fail.length) break; const hit = where((x) => partAt(x, t) === id); if (set(hit, (x) => { const alt = { ...x.alt }; delete alt[t]; return { ...x, alt }; })) did.push(...hit.map((i) => ({ i, to: 'main' }))); }
  return u.fail.length ? null : { ...cur, did };
}
export const partsFail = (c) => c.use.reduce((a, u) => a + (u?.fail.length || 0), 0);

// ---------- variar por secciones ----------
// Qué momento de la canción es cada sección. Las subidas (tensión, build) no cambian de figura: preparan lo que viene.
const PT_WHEN = { intro: 'early', intro2: 'early', base: 'early', add: 'early', up: 'early', sub: 'early', outro: 'early', outro2: 'early', bassin: 'verse', groove: 'verse', verse: 'verse', pre: 'verse', full: 'verse', break: 'low', break2: 'low', calm: 'low', bridge: 'low', down: 'low', breath: 'low', end: 'low', drop: 'peak', drop2: 'peak', peak: 'peak', top: 'peak', chorus: 'peak', fullb: 'peak' };
export const partWhen = (sec) => PT_WHEN[sec.id] || null;
const PT_FIGS = {
  mel: { early: ['poly', 'poly', 'perc', 'seq', 'bells', 'hook', 'arp', 'dub'], verse: ['hook', 'seq', 'stab', 'counter', 'arp', 'dub', 'poly'], low: ['pad', 'chords', 'lead', 'arp', 'bells', 'dub'], peak: ['lead', 'stab', 'gate', 'arp', 'hook', 'seq', 'chords'] },
  bass: { early: ['pulse', 'offbeat', 'synco', 'pedal'], verse: ['groove', 'synco', 'offbeat', 'pulse', 'riff'], low: ['sub', 'pedal', 'riff'], peak: ['rolling', 'gallop', 'octaves', 'offbeat', 'acid', 'riff'] },
};
// Figuras que van bien en esa sección para esa pista, de más a menos: las del tipo de canción primero y las que contrastan con `not`
export function partFigs(o, t, sec, not = [], r = Math.random) {
  const K = KINDS[o.kind] || KINDS.hypnotic, when = partWhen(sec) || 'verse', skip = new Set(not);
  if (t > 3) { const all = Object.keys(DRUMS), w = (f) => (K.drums.includes(f) ? 1 : 0) + r(); return all.filter((f) => !skip.has(f)).map((f) => [w(f), f]).sort((a, b) => b[0] - a[0]).map((x) => x[1]); }
  const own = t === 0 ? K.bass : [...K.lead, ...K.pad, ...K.fx], pool = PT_FIGS[t === 0 ? 'bass' : 'mel'][when], g0 = FIGS[not[0]]?.group;
  return [...new Set(pool)].filter((f) => !skip.has(f)).map((f) => [(own.includes(f) ? 0.9 : 0) + (t > 0 && g0 && FIGS[f].group !== g0 ? 0.5 : 0) + r(), f]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
}
// Cambios por secciones de una canción nueva. amount: 0 ninguno · 1 algunos (Synth 2 cambia en un momento de la canción) ·
// 2 muchos (en dos momentos, el bajo en los breaks y la percusión en otro). Devuelve { fam, sections }.
export function partsAuto(o, fam, sections, { amount = 1, off = new Set(), locked = new Set(), wake: mayWake = true } = {}) {
  let res = { fam, sections }; if (!amount) return res; const quiet = !!fam.idea?.cut; // para el corte, todas tienen que poder callar
  const r = rng(muHash('variar', o.seed, o.pseed ?? '', o.reshuffle ?? 0, amount)), plays = (x, t) => !'-b'.includes(x.mix[t]);
  const put = (t, when, { wake = false } = {}) => {
    if (off.has(t) || locked.has(t)) return false;
    let secs = res.sections.map((x) => ({ ...x })), hit = secs.filter((x) => partWhen(x) === when && plays(x, t));
    if (!hit.length && wake && mayWake) { const c = secs.filter((x) => partWhen(x) === when && x.energy > 0.25 && x.id !== 'outro').slice(-2); for (const x of c) { x.mix = x.mix.slice(0, t) + 'g' + x.mix.slice(t + 1); x.energy = Math.max(x.energy, muMixEnergy(x.mix)); } hit = c; }
    if (!hit.length || !secs.some((x) => !hit.includes(x) && plays(x, t) && !x.alt?.[t])) return false; // la principal tiene que seguir sonando en algún sitio
    const main = fam.figs[t], have = partsOf(res.fam, t), id = PART_IDS.find((i) => !have.some((p) => p.id === i)), fig = partFigs(o, t, hit[0], [main, ...have.map((p) => p.fig)], r)[0]; if (!id || !fig) return false;
    for (const x of hit) x.alt = { ...(x.alt || {}), [t]: id };
    if (mayWake && t < 4) secs.forEach((x, i) => { // la figura nueva, entera; salvo que así dos secciones seguidas quedaran iguales
      if (!hit.includes(x) || x.mix[t] !== 'l') return; const m = x.mix.slice(0, t) + 'g' + x.mix.slice(t + 1), same = (y) => y && y.id === x.id && y.mix === m; if (same(secs[i - 1]) || same(secs[i + 1])) return;
      x.mix = m; x.energy = Math.max(x.energy, muMixEnergy(m));
    });
    const f2 = { ...res.fam, parts: { ...(res.fam.parts || {}), [t]: [...have, partMake(o, fam, t, { id, fig })] } }; if (partsFail(partsCompile(f2, secs, { off, quiet }))) return false;
    res = { fam: f2, sections: secs }; return true;
  };
  const pick = (l) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const when = pick(['low', 'early', 'verse']); let n = 0;
  if (amount > 1) when.sort((a, b) => (a === 'verse' ? 1 : 0) - (b === 'verse' ? 1 : 0)); // primero donde más contraste hay
  if (amount === 1) { // un solo cambio: de los tres momentos, mejor uno que deje patrones libres para lo que se quiera añadir después
    const was = res, l = when.map((w) => { res = was; return put(1, w) ? { res, n: partsCompile(res.fam, res.sections, { off, quiet, tightest: true }).use[1].want + r() * 1.4 } : null; }).filter(Boolean).sort((a, b) => a.n - b.n); res = l[0]?.res || was; return res;
  }
  for (const w of when) if (n < amount && put(1, w, { wake: w === 'early' })) n++;
  if (amount > 1) { put(0, 'low') || put(0, 'verse'); put(7, 'verse') || put(6, 'early'); }
  return res;
}
