// core/ctpack.js — v3.19: el pack de Components para Circuit Tracks (.circuittrackspack).
// Formato (descrito y comprobado con packs reales y en el equipo por el proyecto abierto CircuitGM, hoy en RosettaGM):
//   ZIP con projects/, samples/ y patches/; projects/project_N.ncs (160 780 bytes, firma «USER»),
//   samples/sample_N.wav (48 kHz · 16 bit · mono), patches/patch_N.syx (un «Replace Current Patch» de 350 bytes)
//   e index.json al final: { name, color, product: 'circuit-tracks', version: '2.0', projects[64], samples[64],
//   patches[128] }, cada entrada { name, url }; la posición en la lista es el slot. Los huecos siguen en la lista
//   (proyecto «», patch «Initial Patch», sample «») pero sin archivo en el ZIP.
// Límites de Circuit Tracks (firmware 1.1.5 o posterior): 196,6 s de samples en total y 98,3 s por sample.
// Los proyectos apuntan a patches y samples por su número de slot: si cambias lo que hay en un slot, el proyecto
// toca lo nuevo. ncsUses() dice qué slots usa cada proyecto para avisarlo.

export const CTP = { PATCHES: 128, SAMPLES: 64, PROJECTS: 64, MAX_TOTAL_S: 196.6, MAX_SAMPLE_S: 98.3, RATE: 48000, NCS_SIZE: 160780, SYX_SIZE: 350 };
const CTP_TRANSLIT = { 'ß': 'ss', 'æ': 'ae', 'Æ': 'AE', 'ø': 'o', 'Ø': 'O', 'œ': 'oe', 'Œ': 'OE', 'ł': 'l', 'Ł': 'L', 'đ': 'd', 'Đ': 'D' };

// Nombre para index.json: ASCII imprimible, sin extensión de audio, como lo escribe la herramienta de Circuit Rhythm.
export function ctpName(s, max = 32, fallback = '') {
  let t = String(s ?? '').replace(/[ßæÆøØœŒłŁđĐ]/g, (c) => CTP_TRANSLIT[c]).normalize('NFD').replace(/[̀-ͯ]/g, '');
  t = t.replace(/\.(wav|aiff?|mp3|flac|ogg|m4a|syx|ncs)$/i, '').replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim();
  if (t.length > max) t = t.slice(0, max).trim();
  return t || fallback;
}
// Nombre de un sample a partir de su archivo: sin carpeta, sin extensión y sin el número de delante («07 - Kick»).
export function ctpSampleName(file) {
  const base = String(file || '').split('/').pop().replace(/\.[^.]+$/, '');
  return ctpName(base.replace(/^\s*\d{1,2}(?:\s*[-_.)·]+\s*|\s+)(?=\S)/, '') || base, 32, 'Sample');
}

// ---------- WAV ----------
// Lee la cabecera de un WAV (PCM o EXTENSIBLE). null si no es un WAV que se pueda leer.
export function wavInfo(u8) {
  if (!u8 || u8.length < 12) return null;
  const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), tag = (o) => String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
  let p = 12, fmt = null, data = null;
  while (p + 8 <= u8.length) {
    const id = tag(p), size = v.getUint32(p + 4, true), body = p + 8;
    if (id === 'fmt ' && size >= 16 && body + 16 <= u8.length) {
      let format = v.getUint16(body, true);
      if (format === 0xFFFE && size >= 26 && body + 26 <= u8.length) format = v.getUint16(body + 24, true);
      fmt = { format, channels: v.getUint16(body + 2, true), rate: v.getUint32(body + 4, true), bits: v.getUint16(body + 14, true), block: v.getUint16(body + 12, true) };
    } else if (id === 'data') { data = { offset: body, size: Math.min(size, u8.length - body) }; break; }
    p = body + size + (size & 1);
  }
  if (!fmt || !data || !fmt.channels || !fmt.rate || !fmt.block) return null;
  const frames = Math.floor(data.size / fmt.block);
  return { ...fmt, frames, sec: frames / fmt.rate, dataOffset: data.offset, dataSize: data.size, pcm: fmt.format === 1, float: fmt.format === 3 };
}
// ¿Está ya como la guarda Circuit Tracks? (48 kHz · 16 bit · mono, PCM)
export const ctpWavOk = (info) => !!info && info.pcm && info.channels === 1 && info.rate === CTP.RATE && info.bits === 16;

// Float (−1…1) → 16 bit con dither TPDF determinista (el mismo resultado cada vez que se exporta).
export function ditherTo16(f32, seed = 1) {
  const out = new Int16Array(f32.length); let s = seed >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  for (let i = 0; i < f32.length; i++) {
    const x = Math.max(-1, Math.min(1, f32[i] || 0)) * 32767 + (rnd() - rnd());
    out[i] = Math.max(-32768, Math.min(32767, Math.round(x)));
  }
  return out;
}
// WAV 48 kHz · 16 bit · mono a partir de muestras de 16 bit.
export function wav16(i16, rate = CTP.RATE) {
  const n = i16.length * 2, out = new Uint8Array(44 + n), v = new DataView(out.buffer);
  const put = (o, s) => { for (let i = 0; i < 4; i++) out[o + i] = s.charCodeAt(i); };
  put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVE'); put(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  put(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < i16.length; i++) v.setInt16(44 + i * 2, i16[i], true);
  return out;
}
// Un WAV de 16 bit ya en formato, recortado a «max» segundos si hace falta (con 5 ms de fundido al final).
export function ctpTrim(u8, maxSec = CTP.MAX_SAMPLE_S) {
  const w = wavInfo(u8); if (!ctpWavOk(w) || w.sec <= maxSec) return u8;
  const n = Math.floor(maxSec * CTP.RATE), v = new DataView(u8.buffer, u8.byteOffset + w.dataOffset, n * 2), s = new Int16Array(n), fade = Math.min(n, 240);
  for (let i = 0; i < n; i++) s[i] = v.getInt16(i * 2, true);
  for (let i = 0; i < fade; i++) s[n - 1 - i] = Math.round(s[n - 1 - i] * (i / fade));
  return wav16(s);
}

// ---------- proyectos (.ncs) ----------
// Qué slots usa un proyecto (lectura comunitaria del formato): el patch de Synth 1 y de Synth 2, el sample por defecto
// de cada Drum y los samples elegidos paso a paso (choice ≠ 0xFF en pasos con nota).
export function ncsUses(u8) {
  if (!u8 || u8.length !== CTP.NCS_SIZE || String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'USER') return null;
  const patches = new Set(), samples = new Set();
  for (const o of [0xCD64, 0xCD6C]) if (u8[o] < CTP.PATCHES) patches.add(u8[o]);
  for (let t = 0; t < 4; t++) if (u8[0x1A278 + t] < CTP.SAMPLES) samples.add(u8[0x1A278 + t]);
  for (let t = 0; t < 4; t++) for (let p = 0; p < 8; p++) {
    const b = 0xCD74 + t * 0x3540 + p * 0x6A8;
    for (let s = 0; s < 32; s++) { const ch = u8[b + 0x40 + s]; if ((u8[b + s] || u8[b + 0x60 + s]) && ch !== 0xFF && ch < CTP.SAMPLES) samples.add(ch); }
  }
  const name = String.fromCharCode(...u8.subarray(16, 48)).replace(/[\s\0]+$/, '');
  return { name, tempo: u8[0x34], patches: [...patches].sort((a, b) => a - b), samples: [...samples].sort((a, b) => a - b) };
}
// Proyectos que tocarían otra cosa: para cada proyecto que se conserva, los slots de patch y de sample que usa y cuyo
// contenido ya no es el del pack del que vienen. before/after: { patches:[clave|null ×128], samples:[clave|null ×64] }.
export function ctpChanges(projects, before, after) {
  const out = [];
  (projects || []).forEach((pr, i) => {
    if (!pr || !pr.uses) return;
    const bp = pr.keys?.patches || before.patches, bs = pr.keys?.samples || before.samples; // v3.20: claves propias del proyecto
    const p = pr.uses.patches.filter((s) => (bp?.[s] ?? null) !== (after.patches?.[s] ?? null));
    const sm = pr.uses.samples.filter((s) => (bs?.[s] ?? null) !== (after.samples?.[s] ?? null));
    if (p.length || sm.length) out.push({ slot: i, name: pr.name || '', patches: p, samples: sm });
  });
  return out;
}

// ---------- samples sueltos: qué slot le toca a cada uno ----------
// El número de delante del nombre manda («07 Kick.wav» → slot 7; los WAV numerados de la herramienta de Circuit Rhythm
// salen así); los demás ocupan, por orden de nombre, los slots que quedan libres. −1: ya no cabe (más de 64).
export function ctpAssign(names) {
  const out = new Array(names.length).fill(-1), used = new Set();
  names.forEach((n, i) => { const m = String(n).split('/').pop().match(/^\s*(\d{1,3})(?!\d)/); const k = m ? +m[1] - 1 : -1; if (k >= 0 && k < CTP.SAMPLES && !used.has(k)) { out[i] = k; used.add(k); } });
  const rest = names.map((n, i) => i).filter((i) => out[i] < 0).sort((a, b) => String(names[a]).localeCompare(String(names[b]), undefined, { numeric: true }));
  let k = 0;
  for (const i of rest) { while (used.has(k)) k++; if (k >= CTP.SAMPLES) break; out[i] = k; used.add(k); }
  return out;
}

// ---------- tiempo de samples ----------
export function ctpTotals(samples) {
  let total = 0, n = 0; const long = [];
  (samples || []).forEach((s, i) => { if (!s) return; n++; total += s.sec || 0; if ((s.sec || 0) > CTP.MAX_SAMPLE_S + 1e-6) long.push(i); });
  return { n, total, free: CTP.MAX_TOTAL_S - total, over: total > CTP.MAX_TOTAL_S + 1e-6, long };
}

// ---------- leer un pack ----------
// entries: [{ path, bytes }] del ZIP. Devuelve name, color, product y las tres listas por slot ({ name, bytes } o null).
export function readCtPack(entries, fileName = '') {
  const by = new Map(entries.map((e) => [e.path.replace(/^\/+/, ''), e.bytes])), warnings = [];
  let idx = null;
  if (by.has('index.json')) { try { idx = JSON.parse(new TextDecoder().decode(by.get('index.json'))); } catch { warnings.push('index.json ilegible: se leen los archivos por su número'); } }
  const pick = (list, n, dir, stem, ext) => {
    const out = new Array(n).fill(null);
    if (Array.isArray(list)) list.slice(0, n).forEach((e, i) => { const b = e && by.get(String(e.url || '')); if (b) out[i] = { name: String(e.name || ''), bytes: b }; });
    else for (const [p, b] of by) { const m = p.match(new RegExp(`^${dir}/${stem}_(\\d+)\\.${ext}$`, 'i')); if (m && +m[1] < n) out[+m[1]] = { name: '', bytes: b }; }
    return out;
  };
  const patches = pick(idx?.patches, CTP.PATCHES, 'patches', 'patch', 'syx');
  const samples = pick(idx?.samples, CTP.SAMPLES, 'samples', 'sample', 'wav').map((s) => (s ? { ...s, info: wavInfo(s.bytes) } : null));
  const projects = pick(idx?.projects, CTP.PROJECTS, 'projects', 'project', 'ncs').map((p) => { if (!p) return null; const u = ncsUses(p.bytes); return { ...p, name: p.name || u?.name || '', uses: u }; });
  if (idx && idx.product && idx.product !== 'circuit-tracks') warnings.push(`Es un pack de ${idx.product}, no de Circuit Tracks`);
  return { name: String(idx?.name || fileName.replace(/\.[^.]+$/, '') || 'Pack'), color: idx?.color || 'orange', product: idx?.product || null, version: idx?.version || null, patches, samples, projects, warnings };
}

// ---------- escribir un pack ----------
// patches: [{ name, bytes(350) } | null ×128]; samples: [{ name, bytes(WAV 48 kHz · 16 bit · mono) } | null ×64];
// projects: [{ name, bytes(160 780) } | null ×64]. zipWriter: writeZip de core/zip.js (entradas { path | unsafeRawPath, bytes }).
export function writeCtPack({ name, color = 'orange', patches = [], samples = [], projects = [] }, zipWriter) {
  const index = { name: ctpName(name, 32, 'Pack'), color: color || 'orange', product: 'circuit-tracks', version: '2.0', projects: [], samples: [], patches: [] };
  const files = [], dir = (d) => files.push({ unsafeRawPath: d, bytes: new Uint8Array(0) });
  dir('projects/');
  for (let i = 0; i < CTP.PROJECTS; i++) {
    const p = projects[i], url = `projects/project_${i}.ncs`;
    if (p && p.bytes?.length === CTP.NCS_SIZE) { index.projects.push({ name: ctpName(p.name, 32), url }); files.push({ path: url, bytes: p.bytes }); } else index.projects.push({ name: '', url });
  }
  dir('samples/');
  for (let i = 0; i < CTP.SAMPLES; i++) {
    const s = samples[i], url = `samples/sample_${i}.wav`;
    if (s && ctpWavOk(wavInfo(s.bytes))) { index.samples.push({ name: ctpName(s.name, 32, 'Sample'), url }); files.push({ path: url, bytes: s.bytes }); } else index.samples.push({ name: '', url });
  }
  dir('patches/');
  for (let i = 0; i < CTP.PATCHES; i++) {
    const p = patches[i], url = `patches/patch_${i}.syx`;
    if (p && p.bytes?.length === CTP.SYX_SIZE && p.bytes[0] === 0xF0 && p.bytes[CTP.SYX_SIZE - 1] === 0xF7) { index.patches.push({ name: ctpName(p.name, 16, 'Patch'), url }); files.push({ path: url, bytes: p.bytes }); } else index.patches.push({ name: 'Initial Patch', url });
  }
  files.push({ path: 'index.json', bytes: new TextEncoder().encode(JSON.stringify(index)) });
  return { bytes: zipWriter(files), index };
}
