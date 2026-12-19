// core/struct.js — v4.1 · la forma de una canción: estructuras, plan de cadenas y movimiento del filtro.
// ESTE ARCHIVO ES EL MISMO EN LAS DOS HERRAMIENTAS (como theory.js, compose.js y duo.js): `npm test` de cada una lo comprueba.
// Una letra por pista en el orden bajo · melodía · pad · FX · bombo · caja · charles · percusión:
// - silencio · l ligero (en la caja, redoble de tensión) · g groove A · h groove A sin remate · a groove B · f remate y fill ·
// b build · k notas largas del break
import { muHash } from './compose.js';
import { rng } from './theory.js';

// ---------- estructuras ----------
const muSec = (id, bars, mix, energy) => ({ id, bars, mix, energy });
// Cada una cabe en las 16 escenas de Circuit Tracks (secciones de 4 u 8 compases, o varias escenas de 8).
export const MU_STRUCTS = {
  dj: [muSec('intro', 8, '----g-l-', 0.3), muSec('intro2', 8, '----g-gl', 0.42), muSec('bassin', 16, 'gl--g-gg', 0.62), muSec('tension', 4, 'kgll-ll-', 0.6), muSec('build', 4, '-bggbbbb', 0.78), muSec('drop', 24, 'gglggggg', 1),
    muSec('break', 16, 'kkgg--l-', 0.35), muSec('tension', 4, '-ggg-lll', 0.55), muSec('build', 4, '-bggbbbb', 0.8), muSec('drop2', 16, 'aalgggaa', 1), muSec('outro', 8, 'g---g-gl', 0.4)],
  hypnotic: [muSec('intro', 8, '----g---', 0.22), muSec('add', 8, '----g-l-', 0.32), muSec('add', 8, 'g---g-g-', 0.46), muSec('add', 8, 'g---g-gg', 0.56), muSec('add', 16, 'gg--g-gg', 0.7),
    muSec('peak', 16, 'gg-lgggg', 0.88), muSec('break', 8, '-k-g--l-', 0.38), muSec('peak', 16, 'aa-lggga', 1), muSec('sub', 8, 'g---g-gg', 0.58), muSec('sub', 8, '----g-gl', 0.42), muSec('outro', 8, '----g---', 0.25)],
  peak: [muSec('intro', 8, '----g-l-', 0.35), muSec('bassin', 8, 'g---g-gg', 0.6), muSec('build', 4, '-b--bbbb', 0.76), muSec('drop', 24, 'gglggggg', 1), muSec('break', 16, 'kkgg----', 0.32), muSec('tension', 4, '-ggg-ll-', 0.55), muSec('build', 4, '-bggbbbb', 0.85),
    muSec('drop2', 24, 'aalggaaa', 1), muSec('outro', 8, 'g---g-gl', 0.42)],
  melodic: [muSec('intro', 8, '-l--g-l-', 0.28), muSec('groove', 16, 'gl--g-gg', 0.55), muSec('full', 16, 'gg--gggg', 0.75), muSec('break', 16, '-ggg----', 0.3), muSec('break2', 8, 'kggg--l-', 0.42), muSec('tension', 4, 'kggg-lll', 0.58), muSec('build', 4, '-bggbbbb', 0.8),
    muSec('drop', 16, 'gggggggg', 0.96), muSec('drop2', 16, 'aaggggaa', 1), muSec('outro', 8, 'gl--g-gl', 0.42)],
  waves: [muSec('intro', 8, '----g-l-', 0.28), muSec('up', 8, 'g---g-g-', 0.48), muSec('top', 8, 'gg--gggg', 0.72), muSec('down', 8, '-k-gg-l-', 0.4), muSec('up', 8, 'g---g-gg', 0.56), muSec('top', 16, 'gg-lgggg', 0.86), muSec('down', 8, 'kk-g--l-', 0.34), muSec('build', 4, '-b-gbbbb', 0.72),
    muSec('top', 24, 'aa-lggaa', 1), muSec('outro', 8, 'g---g-l-', 0.36)],
  journey: [muSec('intro', 16, '----g-l-', 0.2), muSec('add', 8, '----g-gl', 0.3), muSec('add', 8, 'g---g-g-', 0.42), muSec('add', 8, 'gl--g-gg', 0.52), muSec('add', 16, 'gg--g-gg', 0.66), muSec('full', 8, 'gg-lgggg', 0.78), muSec('break', 8, 'kkgg----', 0.45), muSec('tension', 4, '-ggg-lll', 0.62), muSec('build', 4, '-bggbbbb', 0.84),
    muSec('peak', 24, 'aalgggaa', 1), muSec('outro', 8, '-g--g-l-', 0.35)],
  double: [muSec('intro', 8, '----g-gl', 0.35), muSec('groove', 16, 'gl--gggg', 0.62), muSec('break', 8, 'kkgg--l-', 0.36), muSec('build', 4, '-b-gbbbb', 0.72), muSec('drop', 16, 'gg-lgggg', 0.9), muSec('groove', 8, 'gl--g-gg', 0.62), muSec('break2', 16, '-ggg----', 0.28), muSec('tension', 4, 'kggg-lll', 0.58), muSec('build', 4, '-bggbbbb', 0.82),
    muSec('drop2', 16, 'aalgggaa', 1), muSec('outro', 8, 'g---g-gl', 0.4)],
  verse: [muSec('intro', 8, '-l--g-l-', 0.3), muSec('verse', 16, 'gl--g-gg', 0.58), muSec('pre', 4, '-g-g-lgg', 0.66), muSec('chorus', 16, 'aalggggg', 0.92), muSec('verse', 16, 'gg--g-gg', 0.64), muSec('pre', 4, '-b-gbbbg', 0.74), muSec('chorus', 16, 'aalgggaa', 0.96), muSec('bridge', 8, 'kkgg--l-', 0.35),
    muSec('chorus', 16, 'aalgggaa', 1), muSec('outro', 8, 'g---g-l-', 0.38)],
  calm: [muSec('calm', 16, '-ggg----', 0.2), muSec('calm', 8, 'kggg--l-', 0.34), muSec('groove', 16, 'gl--g-gg', 0.64), muSec('full', 16, 'gg-lgggg', 0.84), muSec('break', 8, '-kgg----', 0.3), muSec('tension', 4, 'kggg-lll', 0.55), muSec('build', 4, '-bggbbbb', 0.8), muSec('drop', 24, 'aalgggaa', 1), muSec('end', 8, '-ggg----', 0.2)],
  tool: [muSec('base', 16, '----g-gg', 0.5), muSec('groove', 16, 'gl--g-gg', 0.68), muSec('fullb', 16, 'al--g-aa', 0.76), muSec('full', 16, 'gg--gggg', 0.86), muSec('fullb', 16, 'aa--ggaa', 0.92), muSec('outro', 16, '----g-gg', 0.5)],
  short: [muSec('intro', 8, '-l--g-l-', 0.3), muSec('groove', 8, 'gl--g-gg', 0.6), muSec('build', 4, '-b-gbbbb', 0.76), muSec('drop', 16, 'gglggggg', 1), muSec('break', 8, 'kkgg--l-', 0.35), muSec('build', 4, '-bggbbbb', 0.8), muSec('drop2', 16, 'aalgggaa', 1), muSec('outro', 4, 'h---h-l-', 0.35)],
  live: [muSec('base', 8, '----g-l-', 0.3), muSec('groove', 8, '----g-gg', 0.48), muSec('bassin', 8, 'gl--g-gg', 0.64), muSec('full', 8, 'gglggggg', 0.9), muSec('fullb', 8, 'aalgggaa', 0.95), muSec('break', 8, 'kkgg--l-', 0.35), muSec('build', 8, '-bggbbbb', 0.75), muSec('drop', 8, 'gglggggg', 1)],
};
export const MU_STRUCT_IDS = Object.keys(MU_STRUCTS);
export const MU_SEC_IDS = ['intro', 'groove', 'bassin', 'add', 'up', 'full', 'drop', 'drop2', 'peak', 'top', 'verse', 'pre', 'chorus', 'bridge', 'break', 'break2', 'calm', 'breath', 'tension', 'build', 'sub', 'down', 'outro', 'end'];
// Energía de una mezcla (para las secciones hechas a mano)
const MU_W = [0.18, 0.14, 0.05, 0.04, 0.24, 0.1, 0.13, 0.12], MU_L = { '-': 0, l: 0.45, k: 0.4, g: 1, h: 1, f: 1, b: 0.85, a: 1.08 };
export const muMixEnergy = (mix) => Math.max(0.08, Math.min(1, [...mix].reduce((a, m, t) => a + MU_W[t] * (MU_L[m] ?? 0), 0) * 1.06));

// Otra estructura: la misma forma con otras decisiones. Cada vez se aplican dos o tres cambios: qué entra antes, dónde va
// el groove B, cómo es el break, cuánto dura cada parte o un respiro en mitad del drop.
// grow (v4.3): las secciones largas se parten en dos, porque ocho compases seguidos sin que pase nada cansan. Las que van
// creciendo empiezan con un elemento menos, que entra a mitad; las que llegan tras una subida golpean con todo y después cambian
// los charles, la percusión o el bajo al groove B. No hacen falta más escenas.
export function muGrow(secs, seed = 1) {
  const R = rng(muHash('crece', seed)), set = (m, t, l) => m.slice(0, t) + l + m.slice(t + 1), still = new Set(['build', 'tension', 'pre', 'outro', 'outro2', 'end']), soft = new Set(['break', 'break2', 'calm', 'bridge', 'down', 'intro', 'intro2', 'base', 'breath']), out = [];
  secs.forEach((s, i) => {
    if (s.bars < 16 || still.has(s.id)) { out.push(s); return; }
    if (soft.has(s.id)) { // una intro o un break largos se van llenando: lo de la segunda mitad aún no está en la primera
      const no = (m) => m !== secs[i - 1]?.mix && m !== secs[i + 1]?.mix, less = [6, 7, 0].filter((t) => s.mix[t] !== '-').map((t) => set(s.mix, t, '-')).filter((m) => /[^-]/.test(m) && no(m)), more = [[0, 'k'], [6, 'l'], [7, 'l']].filter(([t]) => s.mix[t] === '-').map(([t, l]) => set(s.mix, t, l)).filter(no);
      const p = less.length ? [less[Math.floor(R() * Math.min(2, less.length))], s.mix] : more.length ? [s.mix, more[Math.floor(R() * Math.min(2, more.length))]] : null; if (!p) { out.push(s); return; }
      const e = p[0] === s.mix ? 0 : 0.04; out.push({ ...s, bars: 8, mix: p[0], energy: Math.max(0.08, s.energy - e) }, { ...s, bars: s.bars - 8, mix: p[1], energy: s.energy + (e ? 0 : 0.05) }); return;
    }
    const was = secs[i - 1], on = (t) => 'ga'.includes(s.mix[t]), flip = (m, t) => set(m, t, m[t] === 'g' ? 'a' : 'g');
    // llega con todo si viene de una subida o de una bajada, o si lo de antes ya estaba arriba
    const hit = s.energy >= 0.8 && was && (was.energy >= 0.85 || ['build', 'tension', 'pre', 'break', 'break2', 'bridge', 'down', 'calm', 'breath'].includes(was.id)), first = hit && s.bars >= 24 ? 16 : 8;
    let a = s.mix, b = s.mix;
    if (!hit) { const opt = [...[7, 5, 1, 6].filter((t) => on(t) && !'ga'.includes(was?.mix[t] || '-')), ...[7, 5, 6].filter(on)].map((t) => set(s.mix, t, t === 7 || t === 5 ? '-' : 'l')).filter((m) => m !== was?.mix); if (opt.length) a = opt[Math.floor(R() * Math.min(2, opt.length))]; }
    if (a === b) { const ts = [7, 6, 0].filter(on); if (!ts.length) { out.push(s); return; } const two = R() < 0.5; ts.filter((_, k) => k === 0 || k === (two ? 1 : 2)).forEach((t) => { b = flip(b, t); }); }
    out.push({ ...s, bars: first, mix: a, energy: a === s.mix ? s.energy : Math.max(0.1, s.energy - 0.06) }, { ...s, bars: s.bars - first, mix: b });
  });
  return out;
}
export function muArrange(strategyId, seed = 1, { reshuffle = 0, grow = false } = {}) {
  let secs = (MU_STRUCTS[strategyId] || MU_STRUCTS.dj).map((x) => ({ ...x }));
  if (!reshuffle) return grow ? muGrow(secs, muHash(strategyId, seed)) : secs;
  const R = rng(muHash('arr', strategyId, seed, reshuffle)), set = (s, t, l) => { s.mix = s.mix.slice(0, t) + l + s.mix.slice(t + 1); }, special = (s) => ['build', 'tension', 'break', 'break2', 'calm', 'bridge', 'end', 'down'].includes(s.id);
  const peak = secs.findIndex((s) => s.energy >= 0.9), ops = {
    entry: () => { const map = [[0, 1, 6, 7], [1, 0, 6, 7], [6, 1, 0, 7], [0, 7, 6, 1], [7, 1, 6, 0], [1, 6, 0, 7]][1 + Math.floor(R() * 5)], L = [0, 1, 6, 7]; secs.slice(0, Math.max(1, peak)).forEach((s) => { if (special(s)) return; const m = s.mix; L.forEach((t, i) => set(s, t, m[map[i]] === 'k' ? 'l' : m[map[i]])); }); },
    ab: () => secs.forEach((s) => { if (s.energy < 0.85) return; [0, 1, 6, 7].forEach((t) => { const m = s.mix[t]; if (m === 'g') set(s, t, 'a'); else if (m === 'a') set(s, t, 'g'); }); }),
    half: () => secs.forEach((s) => { if (s.energy >= 0.85) set(s, R() < 0.5 ? 0 : 1, R() < 0.5 ? 'a' : 'g'); }),
    lengths: () => { const c = secs.filter((s) => s.bars >= 16); for (let i = 0; i < 2 && c.length; i++) { const s = c[Math.floor(R() * c.length)]; s.bars = Math.max(8, s.bars + (R() < 0.6 ? -8 : 8)); } },
    brk: () => secs.forEach((s) => { if (!['break', 'break2', 'bridge', 'down'].includes(s.id)) return; set(s, 0, R() < 0.5 ? '-' : 'k'); set(s, 1, R() < 0.5 ? 'g' : 'k'); set(s, 6, R() < 0.5 ? 'l' : '-'); if (R() < 0.35) set(s, 7, 'l'); }),
    thin: () => { const c = secs.filter((s) => s.energy > 0.5 && s.energy < 0.9 && !special(s)); if (c.length) set(c[Math.floor(R() * c.length)], R() < 0.5 ? 7 : 5, '-'); },
    breath: () => { const i = secs.findIndex((s) => s.energy >= 0.9 && s.bars >= 24); if (i < 0) return; const s = secs[i]; secs = [...secs.slice(0, i), { ...s, bars: s.bars - 16 }, muSec('breath', 4, '-g-g--ll', 0.5), { ...s, bars: 8 }, ...secs.slice(i + 1)]; },
  };
  const names = Object.keys(ops); for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  const base = JSON.stringify(secs), want = 2 + Math.floor(R() * 2); let done = 0;
  for (const k of names) { const was = JSON.stringify(secs); ops[k](); if (JSON.stringify(secs) !== was) done++; if (done >= want && JSON.stringify(secs) !== base) break; }
  return grow ? muGrow(secs, muHash(strategyId, seed, reshuffle)) : secs;
}

// ---------- movimiento ----------
// El filtro general por secciones: 64 = abierto; por debajo, paso bajo; por encima, paso alto (así lo entienden los dos
// equipos). En las subidas (tensión, build, antesala) va quitando graves; en las bajadas (break, calma…) empieza cerrado y se
// abre. Las secciones seguidas del mismo tipo son un solo recorrido. amt: 0–1.
export const MU_UP = new Set(['build', 'tension', 'pre']), MU_LOW = new Set(['break', 'break2', 'calm', 'breath', 'bridge', 'down', 'end']);
function muRun(secs, i) { const set = MU_UP.has(secs[i].id) ? MU_UP : MU_LOW.has(secs[i].id) ? MU_LOW : null; if (!set) return null; let a = i, b = i; while (a > 0 && set.has(secs[a - 1].id)) a--; while (b < secs.length - 1 && set.has(secs[b + 1].id)) b++; return { up: set === MU_UP, from: secs[a].start * 16, to: (secs[b].start + secs[b].bars) * 16 }; }
const muSecAt = (secs, step) => secs.findIndex((x) => step >= x.start * 16 && step < (x.start + x.bars) * 16);
export function muSweep(secs, step, amt = 0.6) {
  const i = muSecAt(secs, step), r = i < 0 ? null : muRun(secs, i); if (!r) return 64;
  const p = (step - r.from) / Math.max(1, r.to - r.from);
  return Math.round(r.up ? 64 + 44 * amt * Math.pow(p, 1.3) : 64 - 36 * amt * Math.pow(1 - p, 0.8));
}
// El filtro de un synth sigue la energía: −1 (cerrado) … +0,5 (abierto del todo); 0 = como está guardado el sonido
export function muLift(secs, step) {
  const i = muSecAt(secs, step); if (i < 0) return 0;
  const x = secs[i], r = muRun(secs, i), q = (e) => Math.max(-0.8, Math.min(0.12, (e - 0.88) * 1.3));
  if (r) { const p = (step - r.from) / Math.max(1, r.to - r.from); return r.up ? -0.35 + 0.85 * Math.pow(p, 1.2) : -0.85 + 0.75 * p; }
  if (x.energy >= 0.85) return q(x.energy);
  const p = (step - x.start * 16) / (x.bars * 16), was = i ? q(secs[i - 1].energy) : q(x.energy) - 0.15, now = q(x.energy);
  return x.id === 'outro' ? Math.max(-1, now - 0.35 * p) : Math.min(was, now) + (now - Math.min(was, now)) * p;
}
// Cambios de un control entre dos pasos: el valor al empezar (a === desde) y luego solo cuando cambia
export function muCurve(f, a, b) { const out = []; let last = a > 0 ? null : undefined; for (let k = a; k < b; k++) { const v = f(k); if (last === undefined || last === null || v !== last) out.push({ s: k, v }); last = v; } return out; }
