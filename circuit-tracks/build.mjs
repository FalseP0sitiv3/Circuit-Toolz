// Empaqueta los módulos ES en un único HTML autónomo (sin dependencias externas obligatorias).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { walkLiterals, mapText } from './tools/jswalk.mjs';
const order = ['core/params.js', 'core/sysex.js', 'core/patch.js', 'core/acoustic.js', 'core/classify.js', 'core/compare.js', 'core/families.js', 'core/macros.js', 'core/zip.js', 'core/ctpack.js', 'core/midi.js', 'core/timbre.js', 'core/tagsuggest.js', 'core/library.js', 'core/analysis.js', 'core/packbuilder.js', 'core/anatomy.js', 'core/organize.js', 'core/templates.js', 'core/theory.js', 'core/patterns.js', 'core/compose.js', 'core/struct.js', 'core/sketch.js', 'core/drumkit.js', 'core/parts.js', 'core/song.js', 'core/duo.js', 'core/ctproject.js', 'core/mapsel.js', 'core/lab.js', 'core/livemacros.js', 'ui/app.js', 'ui/keep_ui.js', 'ui/song_ui.js', 'ui/sections_ui.js', 'ui/octave_ui.js', 'ui/duo_ui.js', 'ui/public.js', 'ui/mapsel_ui.js', 'ui/lab_ui.js', 'ui/quick_ui.js', 'ui/listen_ui.js', 'ui/export_ui.js', 'ui/livemacros_ui.js', 'ui/sel_ui.js', 'ui/ctpack_ui.js'];
const names = new Map();
let js = order.map((f) => {
  let src = readFileSync('src/' + f, 'utf8');
  if (src.split('\n').some((l) => l.startsWith('import') && !l.trim().endsWith(';'))) throw new Error('import multilínea en ' + f);
  src = src.replace(/^import\s.*?;\s*$/gm, '').replace(/^export\s+\{[^}]*\}\s*from\s.*?;\s*$/gm, '').replace(/^export\s+(?=(const|let|function|class|async)\b)/gm, '');
  if (/^export\s/m.test(src)) throw new Error('export no soportado en ' + f);
  for (const m of src.matchAll(/^(?:const|let|function|class|async function)\s+([A-Za-z_$][\w$]*)/gm)) { if (names.has(m[1])) throw new Error(`Nombre duplicado ${m[1]} en ${f} y ${names.get(m[1])}`); names.set(m[1], f); }
  return `// ---- ${f} ----\n${src}`;
}).join('\n');
const site = JSON.parse(readFileSync('src/site.json', 'utf8'));
// v3.20: plantilla de proyecto vacío de la Tracks (CircuitGM, MPL-2.0), comprimida, para los proyectos que escribe la herramienta
const NCS_TPL = deflateRawSync(readFileSync('third_party/circuitgm/Empty.ncs'), { level: 9 }).toString('base64');
// v3.7: lo publicado no lleva comentarios de CSS (notas internas de diseño)
const css = (readFileSync('src/ui/fonts.css', 'utf8') + '\n' + readFileSync('src/ui/styles.css', 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n{3,}/g, '\n\n');
// ---------- v3.7: autoría, huella y marca invisible (como en la herramienta de la Rhythm) ----------
// Huella = SHA-256 del código y del CSS (igual en ES y EN). Marca = caracteres de ancho cero (U+200B = 0, U+200C = 1,
// entre U+2060) con «CT1|huella|autor|herramienta»; tools/marca.mjs, en la raíz del repositorio, la lee y la comprueba.
const VERSION = JSON.parse(readFileSync('package.json', 'utf8')).version;
const appV = (readFileSync('src/core/library.js', 'utf8').match(/APP_VERSION = '([^']+)'/) || [])[1];
if (appV !== VERSION) throw new Error(`APP_VERSION (${appV}) no coincide con package.json (${VERSION})`);
const FP = createHash('sha256').update(js).update(css).digest('hex').slice(0, 16);
const ORIGIN = { tool: 'Circuit Tracks · Patch Library / Editor', version: VERSION, author: site.author || '', year: 2026, url: site.kofiUrl || site.siteUrl || '', license: site.license || '', fp: FP };
const zw = (txt) => '\u2060' + [...Buffer.from(txt, 'utf8')].map((b) => b.toString(2).padStart(8, '0')).join('').replace(/0/g, '\u200b').replace(/1/g, '\u200c') + '\u2060';
const WM = zw(`CT1|${FP}|${ORIGIN.author}|${ORIGIN.tool}`);
const HEAD = `<!-- ${ORIGIN.tool} ${VERSION} · © ${ORIGIN.year} ${ORIGIN.author} · ${ORIGIN.license} · ${ORIGIN.url} · fingerprint ${FP} -->`;
js = `(() => {\n'use strict';\nconst __SITE__ = ${JSON.stringify(site)};\nconst __NCS_TPL__ = ${JSON.stringify(NCS_TPL)};\nconst __ORIGIN__ = ${JSON.stringify(ORIGIN)};\nconst __WM__ = ${JSON.stringify(WM)};\n${js}\n})();`;
// ---------- v3.21: los dos idiomas en cada HTML ----------
// El código va en español (sin ejecutar, <script type="text/plain">) con los parches que lo pasan al inglés: cada parche
// cambia el texto de un literal (nunca el código), igual que hacía tools/build_en.mjs. Un arranque mínimo elige el idioma
// (?lang=, el elegido en este navegador o el del archivo), aplica los parches si hace falta y ejecuta el código.
const D = JSON.parse(readFileSync('tools/i18n/en.json', 'utf8'));
const esJs = js.replace(/<\/script/gi, '<\\/script');
if (/[\r\0]/.test(esJs)) throw new Error('El código lleva retornos de carro o NUL: el navegador los cambiaría al leerlo');
const escQ = (x, q) => q === '`' ? x.replace(/\\(?![rn])/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') : x.replace(new RegExp(q, 'g'), '\\' + q);
const miss = new Set(), patches = [];
// Literales de una o dos letras en minúscula entre comillas son código ('a' de createElement, claves de clase…), nunca texto.
// En inglés, las comillas « » del texto pasan a “ ” (también las que van solas en un trozo de plantilla, como «${nombre}»).
const tr = (t, k, q) => (k === 'str' && /^[a-z]{1,2}$/.test(t)) ? t : mapText(t, (core) => { if (core in D) return D[core] === core ? null : escQ(D[core], q); if (/[áéíóúñ¿¡]/i.test(core)) miss.add(core); return null; }).replace(/«/g, '“').replace(/»/g, '”');
const enOld = walkLiterals(esJs, (t, k, q, at) => { const r = tr(t, k, q); if (r !== t) patches.push([at, t.length, r]); return r; }).replace(/mensaje \\d\+/g, 'message \\d+');
for (const m of esJs.matchAll(/mensaje \\d\+/g)) patches.push([m.index, m[0].length, 'message \\d+']);
patches.sort((a, b) => a[0] - b[0]);
const applyP = (src, P) => { const out = []; let pos = 0; for (const [at, len, r] of P) { if (at < pos) throw new Error('parches solapados en ' + at); out.push(src.slice(pos, at), r); pos = at + len; } out.push(src.slice(pos)); return out.join(''); };
if (applyP(esJs, patches) !== enOld) throw new Error('Los parches no reproducen el inglés');
const flat = patches.flat();
const enJson = JSON.stringify(flat).replace(/</g, '\\u003c');
const DESC = {
  es: 'Herramienta gratuita para la Novation Circuit Tracks: biblioteca de patches, escucha y medición en el equipo, editor de macros, packs, patrones y canciones completas.',
  en: 'Free tool for the Novation Circuit Tracks: patch library, listening and measuring on the device, macro editor, packs, patterns and full songs.',
};
const LOADING = { es: 'Cargando biblioteca…', en: 'Loading library…' }, NOJS = { es: 'Esta herramienta necesita JavaScript.', en: 'This tool needs JavaScript.' };
// Arranque: idioma, textos de la carga y código. Va sin traducir (no tiene texto visible).
const boot = (def) => `(function(){var K='circuit-tracks:lang',L=null,ok=function(x){return x==='es'||x==='en'};try{L=new URLSearchParams(location.search).get('lang')}catch(e){}if(!ok(L)){try{L=localStorage.getItem(K)}catch(e){}}if(!ok(L))L=${JSON.stringify(def)};var d=document,src=d.getElementById('ct-js').textContent;if(L==='en'){var P=JSON.parse(d.getElementById('ct-en').textContent),o=[],p=0;for(var i=0;i<P.length;i+=3){o.push(src.slice(p,P[i]),P[i+2]);p=P[i]+P[i+1]}o.push(src.slice(p));src=o.join('')}d.documentElement.lang=L;var w=d.querySelector('#app .empty');if(w)w.textContent=${JSON.stringify(LOADING)}[L];var s=d.createElement('script');s.textContent=src;d.body.appendChild(s)})();`;
const tpl = readFileSync('src/ui/index.template.html', 'utf8');
const OUT = process.env.CT_DIST || 'dist'; // otra carpeta para probar sin tocar dist/
mkdirSync(OUT, { recursive: true });
const emit = (lang, file) => {
  const html = tpl.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n' + HEAD).replace('{{LANG}}', lang).replaceAll('{{DESC}}', DESC[lang]).replace('{{LOADING}}', LOADING[lang]).replace('{{NOJS}}', NOJS[lang])
    
    .replace(/\/\*(CSS|JS|EN|BOOT)\*\//g, (m, k) => ({ CSS: css, JS: esJs, EN: enJson, BOOT: boot(lang) })[k]);
  writeFileSync(OUT + '/' + file, html);
  return html.length;
};
const a = emit('es', 'Circuit_Tracks_Patch_Library_Editor.html'), b = emit('en', 'Circuit_Tracks_Patch_Library_Editor_EN.html');
console.log('dist/Circuit_Tracks_Patch_Library_Editor.html', (a / 1024).toFixed(0) + ' KB', names.size + ' símbolos', 'huella ' + FP);
console.log('dist/Circuit_Tracks_Patch_Library_Editor_EN.html', (b / 1024).toFixed(0) + ' KB · ' + patches.length + ' parches al inglés (' + (enJson.length / 1024).toFixed(0) + ' KB) · sin traducir: ' + miss.size);
if (miss.size) console.log([...miss].slice(0, 40).join('\n'));
