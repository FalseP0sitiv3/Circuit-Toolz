// core/livemacros.js — v3.13 · Macros en vivo: tomar en el ordenador las posiciones de macro que dejas en el
// Circuit Tracks mientras suena algo, compararlas y guardarlas como posición inicial del patch.
// El equipo manda la posición de cada macro al girarla (CC 80–87 en el canal de su synth, con CC Tx activo; de
// fábrica, sí). La posición inicial de la macro k vive en el byte 204 + 17·k del patch.

export const MACRO_POS = (k) => 204 + 17 * k;
// Las 8 posiciones guardadas en un patch.
export function positionsOf(payload) { return Array.from({ length: 8 }, (_, k) => payload[MACRO_POS(k)]); }
// Copia del patch con estas posiciones (null = se deja la guardada).
export function withPositions(payload, pos) {
  const out = new Uint8Array(payload);
  pos.forEach((v, k) => { if (v !== null && v !== undefined) out[MACRO_POS(k)] = Math.max(0, Math.min(127, v | 0)); });
  return out;
}
// Knobs en los que difieren dos juegos de posiciones (null = desconocido, no cuenta).
export function diffKnobs(a, b) { const out = []; for (let k = 0; k < 8; k++) if (a[k] !== null && a[k] !== undefined && b[k] !== null && b[k] !== undefined && a[k] !== b[k]) out.push(k); return out; }
// Completa lo desconocido con lo guardado.
export const filled = (pos, saved) => pos.map((v, k) => (v === null || v === undefined ? saved[k] : v));
// «M1 0→64 · M3 20→90»
export function describeMove(saved, pos) { return diffKnobs(saved, pos).map((k) => `M${k + 1} ${saved[k]}→${pos[k]}`).join(' · '); }
// Añade una toma: no repite la última ni lo que ya está guardado. Las tomas marcadas (keep) no se pierden al llegar
// al máximo; las automáticas más antiguas, sí. Devuelve { takes, added }.
export function addTake(takes, pos, saved, { auto = false, at = Date.now(), max = 8, id } = {}) {
  const p = filled(pos, saved);
  if (!diffKnobs(saved, p).length) return { takes, added: null };
  const last = takes[takes.length - 1];
  if (last && !diffKnobs(last.pos, p).length) return { takes, added: null };
  const n = takes.reduce((m, t) => Math.max(m, t.n), 0) + 1;
  const take = { id: id || `t${at}-${n}`, n, pos: p, auto, at, keep: false };
  let list = [...takes, take];
  while (list.length > max) { const i = list.findIndex((t) => !t.keep && t !== take); if (i < 0) break; list.splice(i, 1); }
  return { takes: list, added: take };
}
