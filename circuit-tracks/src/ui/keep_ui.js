// Circuit Tracks · que no se pierda nada y que no se corte nada (v4.0.1). Se empaqueta después de app.js, en el mismo ámbito.
//  · Los guardados que esperan unas décimas (canción, patrón en pantalla, canción a dúo) se hacen al momento si la pestaña
//    se oculta o se cierra.
//  · Si la herramienta está abierta en otra pestaña y allí se guarda algo, se avisa: lo que se haga aquí podría pisarlo.
//  · Si el navegador no puede guardar (disco lleno, permisos), se dice.
//  · Un campo de número vacío o fuera de sus límites no llega a usarse (un tempo de 0 dejaba mudo el patrón).
//  · El navegador frena los temporizadores de una pestaña oculta (uno por segundo y, a los cinco minutos, uno por minuto):
//    con otro programa delante, una canción se cortaría. Los de un worker no se frenan.

// ---------- guardados que esperan ----------
// Al cerrar o recargar, la base de datos del navegador no llega a terminar: lo que falte se deja también en el almacén
// rápido (que sí es inmediato) y se recoge al volver a abrir.
const SAVES = new Map(), LATE_KEY = 'circuit-tools:tracks:late'; // ajuste → { t, value: () => valor }
const saveNow = (id, value) => { lib.settings[id] = value; return lib.store.putMany('settings', [{ id, value }]); };
function saveSoon(id, value, ms = 300) { clearTimeout(SAVES.get(id)?.t); SAVES.set(id, { value, t: setTimeout(() => { SAVES.delete(id); saveNow(id, value()); }, ms) }); }
function flushSaves() {
  const all = [...SAVES].map(([id, x]) => { clearTimeout(x.t); return [id, x.value()]; }); SAVES.clear(); if (!all.length) return;
  try { localStorage.setItem(LATE_KEY, JSON.stringify(Object.fromEntries(all))); } catch { /* sin almacén rápido */ }
  Promise.all(all.map(([id, v]) => saveNow(id, v))).then(() => { try { localStorage.removeItem(LATE_KEY); } catch { /* nada */ } }, () => {});
}
async function takeLateSaves() {
  let x = null; try { x = JSON.parse(localStorage.getItem(LATE_KEY) || 'null'); localStorage.removeItem(LATE_KEY); } catch { /* nada */ }
  for (const id of ['song', 'patternDraft', 'duo']) if (x?.[id]) await saveNow(id, x[id]);
}
function dropSaves() { for (const x of SAVES.values()) clearTimeout(x.t); SAVES.clear(); }
window.addEventListener('pagehide', flushSaves);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushSaves(); });

// ---------- otra pestaña y fallos al guardar ----------
const TAB_KEY = 'circuit-tools:tracks:saved', TAB_ID = Math.random().toString(36).slice(2);
const TAB_QUIET = new Set(['device', 'audition', 'seeded', 'lastBackup', 'ownAt']); // gustos de pantalla: no avisan
function watchStore(store) {
  for (const k of ['putMany', 'delete', 'clear']) {
    const f = store[k].bind(store);
    store[k] = async (name, items) => {
      try { await f(name, items); } catch (e) { toast(`No se ha podido guardar en este navegador (${e?.name === 'QuotaExceededError' ? 'no queda espacio' : e?.message || 'error'}). Descarga una copia en Datos.`, 9000); throw e; }
      if (name === 'settings' && k === 'putMany' && items.every((x) => TAB_QUIET.has(x.id))) return;
      try { localStorage.setItem(TAB_KEY, JSON.stringify({ id: TAB_ID, at: Date.now() })); } catch { /* sin almacén común */ }
    };
  }
  return store;
}
window.addEventListener('storage', (e) => { if (e.key === TAB_KEY && e.newValue && !$('#tabwarn')) tabWarn(); });
function tabWarn() {
  const d = document.createElement('div'); d.id = 'tabwarn'; d.className = 'tabwarn'; d.setAttribute('role', 'status');
  d.innerHTML = html`<span>La herramienta está abierta en otra pestaña y allí se ha guardado algo. Lo que hagas aquí puede pisarlo.</span><button class="btn small primary" data-k="load">Actualizar esta pestaña</button><button class="btn small ghost" data-k="close" aria-label="Cerrar el aviso">✕</button>`.s;
  d.addEventListener('click', (e) => { const k = e.target.closest('button')?.dataset.k; if (k === 'load') { dropSaves(); location.reload(); } else if (k === 'close') d.remove(); });
  document.body.append(d);
}

// ---------- campos de número ----------
// Vacío o sin sentido: se queda el valor que había. Fuera de sus límites: el límite. Antes de que nadie lo lea.
document.addEventListener('change', (e) => {
  const el = e.target; if (!el.matches?.('input[type=number]')) return;
  const n = el.value.trim() === '' ? NaN : +el.value, lo = el.min === '' ? -Infinity : +el.min, hi = el.max === '' ? Infinity : +el.max;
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
const bgEvery = (f, ms) => bgJob(f, ms, false), bgAfter = (f, ms) => bgJob(f, ms, true);
// Reproductor de patrones y canciones. Si el puerto desaparece a mitad (el USB), se para sin errores en cadena.
function newPlayer() {
  const P = new DuoPlayer({ every: bgEvery, cancel: bgCancel }), pump = P.pump.bind(P), stop = P.stop.bind(P);
  P.stop = () => { try { stop(); } catch { /* el puerto ya no está */ } };
  P.pump = () => { try { pump(); } catch (e) { const end = P.o?.onEnd; P.stop(); end?.(); if (e?.name !== 'InvalidStateError') throw e; } };
  return P;
}
