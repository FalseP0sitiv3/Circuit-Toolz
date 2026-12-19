// core/theory.js — escalas, nombres, estilos y utilidades de azar con semilla. Sin dependencias.
// ESTE ARCHIVO ES EL MISMO EN LAS DOS HERRAMIENTAS (como compose.js, struct.js y duo.js): `npm test` de cada una lo comprueba.
export const NOTE_NAMES_ES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
export const noteName = (n) => `${NOTE_NAMES_ES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 2}`;

export const SCALES = {
  minor: { label: 'Menor natural', ct: 'Natural Minor', pad: 17, iv: [0, 2, 3, 5, 7, 8, 10] },
  major: { label: 'Mayor', ct: 'Major', pad: 18, iv: [0, 2, 4, 5, 7, 9, 11] },
  dorian: { label: 'Dórico', ct: 'Dorian', pad: 19, iv: [0, 2, 3, 5, 7, 9, 10] },
  phrygian: { label: 'Frigio', ct: 'Phrygian', pad: 20, iv: [0, 1, 3, 5, 7, 8, 10] },
  mixolydian: { label: 'Mixolidio', ct: 'Mixolydian', pad: 21, iv: [0, 2, 4, 5, 7, 9, 10] },
  melodic: { label: 'Menor melódica', ct: 'Melodic Minor', pad: 22, iv: [0, 2, 3, 5, 7, 9, 11] },
  harmonic: { label: 'Menor armónica', ct: 'Harmonic Minor', pad: 23, iv: [0, 2, 3, 5, 7, 8, 11] },
  bebopDorian: { label: 'Bebop dórico', ct: 'Bebop Dorian', pad: 24, iv: [0, 2, 3, 4, 5, 7, 9, 10] },
  blues: { label: 'Blues', ct: 'Blues', pad: 25, iv: [0, 3, 5, 6, 7, 10] },
  pentaMinor: { label: 'Pentatónica menor', ct: 'Minor Pentatonic', pad: 26, iv: [0, 3, 5, 7, 10] },
  hungarian: { label: 'Húngara menor', ct: 'Hungarian Minor', pad: 27, iv: [0, 2, 3, 6, 7, 8, 11] },
  ukrainian: { label: 'Dórica ucraniana', ct: 'Ukrainian Dorian', pad: 28, iv: [0, 2, 3, 6, 7, 9, 10] },
  marva: { label: 'Marva', ct: 'Marva', pad: 29, iv: [0, 1, 4, 6, 7, 9, 11] },
  todi: { label: 'Todi', ct: 'Todi', pad: 30, iv: [0, 1, 3, 6, 7, 8, 11] },
  wholeTone: { label: 'Tonos enteros', ct: 'Whole Tone', pad: 31, iv: [0, 2, 4, 6, 8, 10] },
  chromatic: { label: 'Cromática', ct: 'Chromatic', pad: 32, iv: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }
};

export const STYLES = {
  offbeat: { label: 'Bajo en contratiempo', oct: 36, gate: 0.5, density: 0.35, desc: 'Notas en el «y» de cada tiempo, algún adorno.' },
  rolling: { label: 'Bajo rodante', oct: 36, gate: 0.55, density: 0.85, desc: 'Semicorcheas que esquivan el bombo (2, 3 y 4 de cada tiempo).' },
  acid: { label: 'Acid (ligados y acentos)', oct: 36, gate: 0.6, density: 0.75, accent: 0.3, slide: 0.25, desc: 'Línea tipo 303: saltos de octava, acentos y notas ligadas.' },
  sub: { label: 'Sub largo', oct: 36, gate: 0.95, density: 0.3, desc: 'Notas largas para medir graves y cola.' },
  arp: { label: 'Arpegio', oct: 60, gate: 0.6, density: 1, desc: 'Notas del acorde; cada variación cambia modo (sube, baja, aleatorio, convergente…), acorde, progresión, rango y ritmo.' },
  stab: { label: 'Stabs de acorde', oct: 48, gate: 0.35, density: 0.4, desc: 'Acordes cortos sincopados; cambian ritmo, progresión e inversión.' },
  chords: { label: 'Progresión de acordes', oct: 48, gate: 0.9, density: 1, desc: 'Progresión en menor con ritmo e inversión que cambian en cada variación.' },
  pad: { label: 'Pad sostenido', oct: 48, gate: 1, density: 1, desc: 'Acordes largos para oír ataque, cola y movimiento; a veces con una nota de color arriba.' },
  lead: { label: 'Motivo melódico', oct: 60, gate: 0.7, density: 0.5, desc: 'Frase corta que se repite con variación.' },
  perc: { label: 'Golpes', oct: 48, gate: 0.25, density: 0.4, accent: 0.25, desc: 'Ritmo euclidiano sobre una nota.' },
  drone: { label: 'Drone / FX', oct: 48, gate: 1, density: 1, desc: 'Nota sostenida (sola, con quinta u octava, que se mueve o que repite): para FX, texturas y macros.' },
  random: { label: 'Aleatorio en escala', oct: 48, gate: 0.6, density: 0.5, desc: 'Notas al azar dentro de la escala.' }
};

export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function euclid(k, n, rot = 0) {
  const out = []; let b = 0;
  for (let i = 0; i < n; i++) { const prev = b; b = Math.floor(((i + 1) * k) / n); out.push(b > prev); }
  return out.map((_, i) => out[(i + rot + n) % n]);
}

export function macroLane(m, N, r = Math.random) {
  if (!m || m.knob < 0 || m.shape === 'none') return [];
  const out = [], lo = Math.min(m.lo, m.hi), hi = Math.max(m.lo, m.hi), span = hi - lo;
  let hold = lo;
  for (let t = 0; t < N; t++) {
    const x = N > 1 ? t / (N - 1) : 0;
    let v = m.shape === 'rise' ? lo + span * x : m.shape === 'fall' ? hi - span * x : m.shape === 'triangle' ? lo + span * (1 - Math.abs(2 * x - 1)) : m.shape === 'sine' ? lo + span * (0.5 - 0.5 * Math.cos(2 * Math.PI * (t / 16))) : (t % 4 === 0 ? (hold = lo + span * r()) : hold);
    out.push({ t, num: 80 + m.knob, v: Math.round(v) });
  }
  return out;
}

export const DRUM_NOTES = [60, 62, 64, 65];
export const GM_DRUM_NOTES = [36, 38, 42, 46]; // para un Drum Rack / batería GM en Ableton

export const DRUM_STYLES = {
  techno: { label: 'Techno 4/4', tempo: 130, desc: 'Bombo a negras, charles en contratiempo, palmas opcionales y percusión euclidiana.' },
  rumble: { label: 'Techno oscuro (rumble)', tempo: 132, desc: 'Bombo a negras con golpes fantasma rodantes, charles en semicorcheas con acento.' },
  house: { label: 'House', tempo: 124, desc: 'Bombo a negras, palmas en 2 y 4, charles en semicorcheas y abierto en contratiempo.' },
  minimal: { label: 'Minimal', tempo: 126, desc: 'Bombo a negras seco, rimshots y percusión euclidiana escasos: mucho aire.' },
  breakbeat: { label: 'Breakbeat', tempo: 130, desc: 'Bombo sincopado, caja en 2 y 4 con fantasmas, charles a corcheas.' },
  electro: { label: 'Electro', tempo: 128, desc: 'Bombo sincopado tipo 808, caja en 2 y 4, charles en semicorcheas acentuadas.' },
  industrial: { label: 'Industrial / EBM', tempo: 128, desc: 'Bombo martilleante con empujes, caja pesada y percusión metálica 7/16.' },
  halftime: { label: 'Medio tiempo', tempo: 140, desc: 'Caja en el 3, bombo disperso: sensación lenta a tempo alto.' },
  euclid: { label: 'Euclidiano', tempo: 124, desc: 'Cada carril reparte sus golpes de forma euclidiana con rotación al azar.' }
};
