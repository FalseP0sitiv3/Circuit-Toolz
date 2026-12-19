// ui/app_keep.js — v3.0 · que no se pierda nada y que no se corte nada (como keep_ui.js en la herramienta de Circuit Tracks).
//  · Los guardados que esperan unas décimas (canción, patrón, nombre del pack…) se hacen al momento si la pestaña se oculta o se cierra.
//  · Si la herramienta está abierta en otra pestaña y allí se guarda algo, se avisa: lo que se haga aquí podría pisarlo.
//  · Si el navegador no puede guardar (disco lleno, permisos), se dice.
//  · Un campo de número vacío o fuera de sus límites no llega a usarse.
//  · El navegador frena los temporizadores de una pestaña oculta: con otro programa delante, una canción se cortaría. Los de
//    un worker no se frenan.
//  · Si Circuit Rhythm o Circuit Tracks se desconecta a mitad, se para sin errores y se dice.
//  · Los diálogos se manejan con el teclado: Esc, Intro y el tabulador dentro.

// ---------- guardados que esperan ----------
// Al cerrar o recargar, la base de datos del navegador no llega a terminar: lo que falte se deja también en el almacén
// rápido (que sí es inmediato) y se recoge al volver a abrir.
const SAVES = new Map(), LATE_KEY = 'circuit-tools:rhythm:late'; // id → { h, value: () => valor }
const SAVE_AS = { // cómo se guarda cada cosa (lo demás, en «kv» con su nombre)
  packName: async (v) => { const p = S.packs.find((x) => x.id === v.id) || (await S.lib.get('packs', v.id)); if (p) await savePack(Object.assign(p, { name: v.name, names: v.names })); },
};
const saveNow = (id, v) => (SAVE_AS[id] ? SAVE_AS[id](v) : S.lib.kvSet(id, v));
function saveSoon(id, value, ms = 300) { clearTimeout(SAVES.get(id)?.h); SAVES.set(id, { value, h: setTimeout(() => { SAVES.delete(id); saveNow(id, value()); }, ms) }); }
function flushSaves() {
  const all = [...SAVES].map(([id, x]) => { clearTimeout(x.h); return [id, x.value()]; }); SAVES.clear(); if (!all.length || !S.lib) return;
  try { localStorage.setItem(LATE_KEY, JSON.stringify(Object.fromEntries(all))); } catch { /* sin almacén rápido */ }
  Promise.all(all.map(([id, v]) => saveNow(id, v))).then(() => { try { localStorage.removeItem(LATE_KEY); } catch { /* nada */ } }, () => {});
}
async function takeLateSaves() {
  let x = null; try { x = JSON.parse(localStorage.getItem(LATE_KEY) || 'null'); localStorage.removeItem(LATE_KEY); } catch { /* nada */ }
  for (const id of ['song', 'pat', 'duo', 'learned', 'packName']) if (x?.[id]) try { await saveNow(id, x[id]); } catch { /* se queda lo que había */ }
}
const saveNames = (p) => saveSoon('packName', () => ({ id: p.id, name: p.name, names: p.names }), 400);
function dropSaves() { for (const x of SAVES.values()) clearTimeout(x.h); SAVES.clear(); }
window.addEventListener('pagehide', flushSaves);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushSaves(); });

// ---------- otra pestaña y fallos al guardar ----------
const TAB_KEY = 'circuit-tools:rhythm:saved', TAB_ID = Math.random().toString(36).slice(2);
const TAB_QUIET = new Set(['settings', 'packId', 'songMode', 'compatSeen', 'lastBackup', 'duo', 'duoLoops']); // gustos de pantalla y lo que ya se comparte: no avisan
function watchLibrary(lib) {
  for (const k of ['put', 'putMany', 'del', 'clear']) {
    const f = lib[k].bind(lib);
    lib[k] = async (store, val, key) => {
      let r; try { r = await f(store, val, key); } catch (e) { toast(t('No se ha podido guardar en este navegador ({e}). Descarga una copia en 08 Datos.', { e: e?.name === 'QuotaExceededError' ? t('no queda espacio') : esc(e?.message || 'error') }), 'bad', 9000); throw e; }
      if (store === 'kv' && TAB_QUIET.has(k === 'del' ? val : key)) return r;
      try { localStorage.setItem(TAB_KEY, JSON.stringify({ id: TAB_ID, at: Date.now() })); } catch { /* sin almacén común */ }
      return r;
    };
  }
  return lib;
}
window.addEventListener('storage', (e) => { if (e.key === TAB_KEY && e.newValue && !document.getElementById('tabwarn')) tabWarn(); });
function tabWarn() {
  const d = document.createElement('div'); d.id = 'tabwarn'; d.className = 'tabwarn'; d.setAttribute('role', 'status');
  d.innerHTML = `<span>${t('La herramienta está abierta en otra pestaña y allí se ha guardado algo. Lo que hagas aquí puede pisarlo.')}</span><button class="btn small primary" data-k="load">${t('Actualizar esta pestaña')}</button><button class="btn small ghost" data-k="close" aria-label="${t('Cerrar el aviso')}">✕</button>`;
  d.addEventListener('click', (e) => { const k = e.target.closest('button')?.dataset.k; if (k === 'load') { dropSaves(); location.reload(); } else if (k === 'close') d.remove(); });
  document.body.append(d);
}

// ---------- campos de número ----------
// Vacío o sin sentido: se queda el valor que había. Fuera de sus límites: el límite. Antes de que nadie lo lea.
document.addEventListener('change', (e) => {
  const el = e.target; if (!el.matches?.('input[type=number]') || el.dataset.free != null) return;
  const n = el.value.trim() === '' ? NaN : +el.value.replace(',', '.'), lo = el.min === '' ? -Infinity : +el.min, hi = el.max === '' ? Infinity : +el.max;
  const v = Number.isFinite(n) ? String(Math.max(lo, Math.min(hi, el.step ? n : Math.round(n)))) : el.defaultValue; if (v !== el.value) el.value = v;
}, true);

// ---------- temporizadores que siguen con la pestaña oculta ----------
const BG = { w: null, n: 0, jobs: new Map() }; // trabajos: id → { f, ms, once, h (si va sin worker) }
const bgPlain = (id, x) => { x.h = x.once ? setTimeout(() => { BG.jobs.delete(id); x.f(); }, x.ms) : setInterval(x.f, x.ms); };
function bgWorker() {
  if (BG.w !== null) return BG.w;
  try {
    const url = URL.createObjectURL(new Blob(['const h={};onmessage=(e)=>{const [i,ms,once]=e.data;if(ms==null){clearInterval(h[i]);delete h[i];return}h[i]=once?setTimeout(()=>{delete h[i];postMessage(i)},ms):setInterval(()=>postMessage(i),ms)}'], { type: 'text/javascript' }));
    const w = new Worker(url);
    w.onmessage = (e) => { const x = BG.jobs.get(e.data); if (!x) return; if (x.once) BG.jobs.delete(e.data); x.f(); };
    w.onerror = () => { BG.w = false; for (const [id, x] of BG.jobs) if (x.h == null) bgPlain(id, x); }; // sin workers: los de siempre
    BG.w = w;
  } catch { BG.w = false; }
  return BG.w;
}
function bgJob(f, ms, once) { const id = ++BG.n, x = { f, ms, once, h: null }, w = bgWorker(); BG.jobs.set(id, x); if (w) w.postMessage([id, ms, once]); else bgPlain(id, x); return id; }
function bgCancel(id) { const x = BG.jobs.get(id); if (!x) return; BG.jobs.delete(id); if (x.h != null) { clearTimeout(x.h); clearInterval(x.h); } else if (BG.w) BG.w.postMessage([id]); }
const bgEvery = (f, ms) => bgJob(f, ms, false);
// Reproductor de patrones y canciones. Si el puerto desaparece a mitad (el USB), se para sin errores en cadena.
function newPlayer() {
  const P = new DuoPlayer({ every: bgEvery, cancel: bgCancel }), pump = P.pump.bind(P), stop = P.stop.bind(P);
  P.stop = () => { try { stop(); } catch { /* el puerto ya no está */ } };
  P.pump = () => { try { pump(); } catch (e) { const end = P.o?.onEnd; P.stop(); end?.(); if (e?.name !== 'InvalidStateError') throw e; } };
  return P;
}

// ---------- se enchufa o se desenchufa una Circuit ----------
const portHere = (p) => !!p && p.state !== 'disconnected' && (p.id === 'browser' || !!S.midi.access?.outputs.get(p.id));
function portsChanged() {
  const had = S.midi.out; S.midi.autoPick();
  let cut = false;
  for (const dk of [SOLO_DECK, DUO_DECK]) { const P = dk.T.player; if (dk.T.playing && P?.o && Object.values(P.o.outs).some((o) => o && !portHere(o))) { dk.stop(); cut = true; } }
  if (LINK.player?.playing && Object.values(LINK.player.o.outs).some((o) => o && !portHere(o))) linkStop();
  renderHeader(); if (['device', 'songs', 'patterns', 'packs'].includes(S.view) && !document.querySelector('#modal.on') && !document.activeElement?.matches?.('input[type=text],input[type=number],textarea')) renderView();
  if (had && !S.midi.out) toast(cut ? t('Circuit Rhythm se ha desconectado y se ha parado lo que sonaba. Al enchufarla otra vez se conecta sola.') : t('Circuit Rhythm se ha desconectado. Al enchufarla otra vez se conecta sola.'), 'warn', 6000);
  else if (!had && S.midi.out) toast(t('Conectado a {n}', { n: esc(S.midi.out.name) }));
  else if (cut) toast(t('Se ha desconectado una de las Circuits y se ha parado lo que sonaba.'), 'warn', 5000);
}

// ---------- diálogos ----------
let modalBack = null; // a dónde vuelve el foco al cerrar
function modalReady(m) {
  const box = m.querySelector('.box'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  const h = box.querySelector('h2,h3'); if (h) { h.id ||= 'modal-title'; box.setAttribute('aria-labelledby', h.id); }
  if (!modalBack) modalBack = focusMark();
  box.tabIndex = -1; const first = box.querySelector('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]),textarea:not([readonly])') || box.querySelector('.btn.primary:not([disabled])') || box; first.focus(); first.select?.();
}
function modalGone() { const b = modalBack; modalBack = null; focusBack(b); }
document.addEventListener('keydown', (e) => {
  const m = document.getElementById('modal'); if (!m?.classList.contains('on')) return;
  if (e.key === 'Enter' && e.target.matches?.('#modal input') && !e.defaultPrevented) { const b = m.querySelector('.btn.primary:not([disabled])'); if (b) { e.preventDefault(); b.click(); } return; }
  if (e.key !== 'Tab') return;
  const l = [...m.querySelectorAll('button,input,select,textarea,a[href],summary')].filter((x) => !x.disabled && x.offsetParent); if (!l.length) return;
  const i = l.indexOf(document.activeElement), j = e.shiftKey ? (i <= 0 ? l.length - 1 : i - 1) : i < 0 || i === l.length - 1 ? 0 : i + 1; e.preventDefault(); l[j].focus();
});

// ---------- el foco y el desplazamiento se quedan donde estaban al redibujar ----------
function focusMark() {
  const a = document.activeElement; if (!a || a === document.body) return null;
  if (a.id) return { id: a.id, a: a.selectionStart, b: a.selectionEnd };
  const d = Object.entries(a.dataset || {}); if (!d.length) return null;
  const sel = a.tagName.toLowerCase() + d.map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`).join('');
  return { sel, n: [...document.querySelectorAll(sel)].indexOf(a) };
}
function focusBack(x) {
  if (!x) return; const a = document.activeElement; if (a && a !== document.body && a.isConnected) return;
  const el = x.id ? document.getElementById(x.id) : document.querySelectorAll(x.sel)[Math.max(0, x.n)]; if (!el || el.disabled) return;
  el.focus({ preventScroll: true }); if (x.a != null && el.setSelectionRange) try { el.setSelectionRange(x.a, x.b); } catch { /* campo sin selección */ }
}
// Solo si se va con el teclado (o es un campo de texto): con el ratón, un desplegable que se quedara con el foco se comería las teclas
let keyNav = false;
document.addEventListener('keydown', (e) => { if (e.key === 'Tab') keyNav = true; }, true);
document.addEventListener('pointerdown', () => { keyNav = false; }, true);
const isText = (el) => !!el?.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=number]),textarea');
// ¿Esta tecla es para el control que tiene el foco? (escribir, mover un deslizador, marcar una casilla, abrir un desplegable)
const keyOwned = (e) => { const el = e.target; return !!el?.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=range]),textarea,select') || (el?.type === 'range' && /^Arrow|^Home$|^End$|^Page/.test(e.key)) || (['checkbox', 'radio'].includes(el?.type) && e.key === ' '); };
const SCROLLS = '.sg-edw,.pgridw,.tablew';
function keepView(f) {
  const mark = document.querySelector('#modal.on') || !(keyNav || isText(document.activeElement)) ? null : focusMark(), pos = [...document.querySelectorAll(SCROLLS)].map((x) => [x.className, x.scrollLeft, x.scrollTop]);
  f(); labelControls(document.getElementById('view')); focusBack(mark);
  for (const [c, l, tp] of pos) if (l || tp) { const el = [...document.querySelectorAll(SCROLLS)].find((x) => x.className === c); if (el) { el.scrollLeft = l; el.scrollTop = tp; } }
}
// Para los lectores de pantalla: el control que no está dentro de su etiqueta toma la que tiene al lado
function labelControls(root) {
  for (const el of root?.querySelectorAll('select:not([aria-label]),input:not([aria-label]):not([type=hidden]):not([type=file])') || []) {
    if (el.labels?.length || el.title) continue; let x = el, txt = '';
    for (let i = 0; i < 4 && x && x !== root && !txt; i++, x = x.parentElement) { let p = x.previousElementSibling; if (!p && i === 0 && x.previousSibling?.textContent.trim()) txt = x.previousSibling.textContent; while (p && !txt) { if (p.matches('.lbl,label,td,th,h3,b') || p.querySelector('.lbl')) txt = p.textContent; p = p.previousElementSibling; } }
    txt = (txt || el.placeholder || el.options?.[0]?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80); if (txt) el.setAttribute('aria-label', txt);
  }
}
// Un aviso con un botón (p. ej. «Deshacer»)
function toastAct(msg, label, fn, ms = 7000) {
  toast(`<span>${msg}</span> <button class="btn small">${label}</button>`, 'ok', ms);
  const el = document.getElementById('toast').lastElementChild; el.querySelector('button').addEventListener('click', () => { el.remove(); fn(); });
}
