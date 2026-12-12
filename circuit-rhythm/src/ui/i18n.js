// ui/i18n.js — el texto se escribe en español y el inglés sale del diccionario (tools/i18n/en.json).
// v2.16: los dos HTML llevan los dos idiomas. El de cada archivo es el de partida; si se elige otro en la
// cabecera, se recuerda en este navegador y la interfaz cambia sin recargar. ?lang=es|en lo fuerza al abrir.
const LANG_KEY = 'circuit-rhythm:lang';
const LANG_DEFAULT = typeof __LANG__ !== 'undefined' ? __LANG__ : 'es';
const DICT = typeof __DICT__ !== 'undefined' ? __DICT__ : {};
const langOk = (l) => l === 'es' || l === 'en';
function langPick() {
  let l = null;
  try { l = new URLSearchParams(location.search).get('lang'); } catch {}
  if (!langOk(l)) { try { l = localStorage.getItem(LANG_KEY); } catch {} }
  return langOk(l) ? l : LANG_DEFAULT;
}
let LANG = langPick();
let LOCALE = LANG === 'es' ? 'es-ES' : 'en-GB';
function setLang(l) {
  if (!langOk(l)) return false;
  LANG = l; LOCALE = l === 'es' ? 'es-ES' : 'en-GB';
  try { localStorage.setItem(LANG_KEY, l); } catch {}
  document.documentElement.lang = l;
  return true;
}
function t(s, p) {
  let r = LANG === 'es' ? s : (DICT[s] != null ? DICT[s] : s);
  if (p) r = r.replace(/\{(\w+)\}/g, (_, k) => (p[k] != null ? p[k] : ''));
  return r;
}
function nf(n, d = 1) {
  if (n == null || !Number.isFinite(n)) return '—';
  return n.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
}
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// Mensajes de error del núcleo (lectura de audio, ZIP, MIDI)
const ERR_EN = [
  [/^archivo demasiado corto$/, 'file too short'], [/^no es WAV ni AIFF$/, 'not a WAV or AIFF file'], [/^RIFF sin WAVE$/, 'RIFF without WAVE'],
  [/^WAV sin bloque fmt$/, 'WAV without a fmt chunk'], [/^WAV sin datos$/, 'WAV without data'], [/^WAV comprimido \(formato (\d+)\)$/, 'compressed WAV (format $1)'],
  [/^profundidad (\d+)$/, 'unsupported bit depth $1'], [/^FORM sin AIFF$/, 'FORM without AIFF'], [/^AIFF incompleto$/, 'incomplete AIFF'],
  [/^AIFC comprimido \((.*)\)$/, 'compressed AIFC ($1)'], [/^ZIP sin directorio central$/, 'ZIP without a central directory'], [/^ZIP64 no admitido$/, 'ZIP64 not supported'],
  [/^ZIP dañado$/, 'damaged ZIP'], [/^cabecera local dañada$/, 'damaged local header'], [/^ZIP cifrado$/, 'encrypted ZIP'], [/^método ZIP (\d+)$/, 'ZIP method $1'],
  [/^sin salida MIDI$/, 'no MIDI output'], [/^falta la plantilla de proyecto$/, 'project template missing'], [/^código de dúo no válido$/, 'not a valid duo code'],
];
function errT(m) {
  m = String(m == null ? '' : m);
  if (LANG === 'es') return m;
  for (const [rx, en] of ERR_EN) if (rx.test(m)) return m.replace(rx, en);
  return DICT[m] != null ? DICT[m] : m;
}
