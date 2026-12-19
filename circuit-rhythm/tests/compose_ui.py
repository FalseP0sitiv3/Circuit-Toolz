"""v3.0: componer en Circuit Rhythm con el motor nuevo (tipos, ideas, estructura, deshacer, mis canciones, movimiento, patrones ↔
canción) y que no se pierda ni se corte nada (recargar justo después de un cambio, otra pestaña, la pestaña oculta, desenchufar,
diálogos con el teclado, números vacíos, la copia entera). Circuits simuladas y datos SINTÉTICOS.
Uso: python3 tests/compose_ui.py dist/Circuit_Rhythm_Sample_Library.html /tmp/crsl_fixture"""
import base64, io, json, os, sys, tempfile, threading, http.server, functools, wave, zipfile
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from browser_test import MOCK, wait_idle  # noqa: E402  (reutiliza los simuladores)
HTML = os.path.abspath(sys.argv[1]); FIX = sys.argv[2]; EN = '_EN' in HTML; T = lambda es, en: en if EN else es
MIDI = r"""(() => {
  const mk = (id, name, log) => ({ id, name, state: 'connected', send(b, at) { if (this.state !== 'connected') throw new DOMException('closed', 'InvalidStateError'); log.push([Array.from(b), at ?? performance.now(), performance.now()]); } });
  window.__rh = []; window.__tr = []; const r = mk('o1', 'Circuit Rhythm MIDI', window.__rh), t = mk('o2', 'Circuit Tracks MIDI', window.__tr);
  const acc = { outputs: new Map([['o1', r], ['o2', t]]), inputs: new Map([['i1', { id: 'i1', name: 'Circuit Rhythm MIDI', state: 'connected', onmidimessage: null, addEventListener() {}, removeEventListener() {} }]]), onstatechange: null };
  window.__acc = acc; navigator.requestMIDIAccess = async () => acc;
  window.__plug = (on) => { r.state = on ? 'connected' : 'disconnected'; if (on) acc.outputs.set('o1', r); else acc.outputs.delete('o1'); acc.onstatechange?.({}); };
  // un navegador que frena los temporizadores de la página como con una pestaña oculta: uno por segundo
  const si = window.setInterval, st = window.setTimeout; window.__slow = false;
  window.setInterval = (f, ms, ...a) => { let last = 0; return si(() => { const n = performance.now(); if (window.__slow && n - last < 1000) return; last = n; f(...a); }, ms); };
  window.setTimeout = (f, ms, ...a) => (window.__slow ? st(f, Math.max(1000, ms || 0), ...a) : st(f, ms, ...a));
})();"""
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8794), functools.partial(Q, directory=os.path.dirname(HTML))); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:8794/' + os.path.basename(HTML)
checks = []; errors = []
def ok(c, m, extra=''): checks.append(bool(c)); print(('  ✓ ' if c else '  ✗ ') + m + (' · ' + str(extra) if extra != '' else ''))
files = {}; root = os.path.join(FIX, 'Samples')
for d, _, fs in os.walk(root):
    for f in fs: p = os.path.join(d, f); files[os.path.relpath(p, root)] = base64.b64encode(open(p, 'rb').read()).decode()
C = 'window.__crsl'; S = C + '.S'; Z = C + '.solo'
with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    ctx = br.new_context(viewport={'width': 1500, 'height': 1100}, accept_downloads=True); ctx.add_init_script(MOCK); ctx.add_init_script(MIDI)
    def tab(c=ctx):
        pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); pg.goto(URL); pg.wait_for_function('window.__crsl'); return pg
    pg = tab(); E = pg.evaluate
    def view(v, p=None): (p or pg).click(f'.tab[data-view="{v}"]'); (p or pg).wait_for_timeout(200)
    # una canción de antes de la 3.0 (con sus patrones) ya guardada en el navegador, antes de abrir la nueva
    OLD = """async () => { const L = window.__crsl.S.lib, e = () => Array(16).fill(null), hit = (a, n) => { const x = e(); for (const i of a) x[i] = { v: 100, ...(n != null ? { n } : {}) }; return x; };
      const tr = (a, n) => [hit(a.slice(0, 1), n), hit(a, n), hit(a, n), hit(a, n), hit(a, n), hit(a, n), hit(a, n), e()];
      const fam = { steps: 16, root: 33, scale: 'minor', style: 'techno', seed: 4, tracks: [tr([0, 4, 8, 12]), tr([4, 12]), tr([2, 6, 10, 14]), tr([10]), tr([3, 11]), tr([2, 6], 0), tr([0, 7], 3), tr([0])] };
      const sections = [['intro', 8, 'g-l-----', .3], ['drop', 16, 'gggggggl', 1], ['outro', 8, 'g-g-----', .3]].map(([id, bars, mix, energy]) => ({ id, bars, mix: mix.replace(/l$/, '-'), energy }));
      await L.kvSet('song', { strategy: 'dj', style: 'techno', seed: 4, steps: 16, density: .5, root: 33, scale: 'minor', prob: true, flip: false, reshuffle: 0, locked: [], fam, sections });
      await L.kvSet('patterns', [{ name: 'De antes', lanes: ['kick', 'clap', 'hat', 'ohat', 'perc', 'bass', 'synth', 'fx'].map((role, track) => ({ role, track, melodic: track === 5 || track === 6, steps: fam.tracks[track][1] })), root: 33, opts: { style: 'house', seed: 2, steps: 16, scale: 'minor' }, swing: 54, mute: [] }]); }"""
    E(OLD); pg.reload(); pg.wait_for_function('window.__crsl')
    E('([f]) => window.__pickQueue.push(window.__mkFS("Samples", f))', [files]); pg.click('[data-act="link"] >> nth=0'); pg.wait_for_timeout(500); wait_idle(pg, 120)
    view('packs'); pg.click('[data-act="pack-new"]'); pg.select_option('#ab-cert', 'any'); pg.click('[data-act="autobuild"]'); pg.wait_for_timeout(400)
    view('device'); pg.click('[data-act="midi-connect"]'); pg.wait_for_timeout(300)

    # ---------- una canción de antes ----------
    view('songs'); ok(E(f'{S}.song.eng') is None and pg.locator('.duo-b').count() > 20 and pg.locator('.sg-kind.on').count() == 0 and pg.locator('.sg-ideas').count() == 0, 'Una canción de antes se abre tal cual, con su aviso')
    bars0 = E(f'{Z}.cur().tl.bars'); pg.click('.arrsec >> nth=1'); pg.wait_for_timeout(600)
    ok([m for m, *_ in E('window.__rh') if m[0] == 0x90] and not [m for m, *_ in E('window.__rh') if m[0] == 0xBF], 'Suena, y sin movimiento'); pg.keyboard.press('Space')
    pg.click('[data-act="mu-save"]'); pg.fill('#mu-name', 'La vieja'); pg.keyboard.press('Enter'); pg.wait_for_timeout(250)
    pg.click('[data-act="mu-kind"][data-v="melodic"]'); pg.wait_for_timeout(250)
    ok(E(f'{S}.song.eng') == 2 and E(f'{S}.song.kind') == 'melodic' and pg.locator('[data-act="mu-idea"]').count() == 8, 'Elegir un tipo empieza con el motor nuevo')
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(200); ok(E(f'{S}.song.eng') is None and E(f'{Z}.cur().tl.bars') == bars0, 'Ctrl+Z vuelve a la de antes'); pg.keyboard.press('Control+Shift+z'); pg.wait_for_timeout(200)

    # ---------- componer ----------
    tr = lambda t: E(f'JSON.stringify({Z}.cur().fam.tracks[{t}])'); allt = f'JSON.stringify({Z}.cur().fam.tracks)'
    d0 = [tr(t) for t in range(5)]; b0 = tr(5); pg.select_option('[data-mu="bass"]', 'acid'); pg.wait_for_timeout(150)
    ok([tr(t) for t in range(5)] == d0 and tr(5) != b0, 'Cambiar la figura del bajo deja la batería como estaba')
    h = E("[...document.querySelectorAll('[data-mu=harm] option')].map((o) => o.value)"); pg.select_option('[data-mu="harm"]', h[2]); pg.wait_for_timeout(150); ok([tr(t) for t in range(5)] == d0, 'Otra armonía tampoco la toca')
    pg.click('[data-act="mu-tab"][data-v="lead"]'); s0 = tr(6); rest = [tr(t) for t in (0, 1, 2, 3, 4, 5)]; pg.locator('[data-act="mu-idea"]').nth(3).click(); pg.wait_for_timeout(700)
    ok(tr(6) != s0 and [tr(t) for t in (0, 1, 2, 3, 4, 5)] == rest and E(f'{Z}.T.playing') == 'notes', 'Una idea para el synth cambia solo el synth, y suena')
    s1 = tr(6); pg.keyboard.press('Space'); pg.click(f'[data-act="mu-lock"][data-i="9"]'); pg.click('[data-act="mu-new"]'); pg.wait_for_timeout(150); ok(tr(6) == s1 and tr(2) != rest[2], 'El candado guarda esa pista al pedir otra canción')
    pg.click('[data-act="mu-edit"]') if not pg.locator('.sg-ed').count() else None; n0 = E(f'{Z}.cur().tl.sections.length'); fam0 = E(allt)
    pg.locator('[data-act="mu-sec-dup"]').first.click(); pg.wait_for_timeout(120); pg.locator('[data-act="mu-cell"]').nth(2).click(); pg.wait_for_timeout(120)
    ok(E(f'{Z}.cur().tl.sections.length') == n0 + 1 and E(allt) == fam0 and E(f'{Z}.cur().tl.scenes.length') <= 16 and pg.locator('.strat.on').inner_text().upper().startswith(T('TU ESTRUCTURA', 'YOUR STRUCTURE')), 'Editar la estructura no toca los patrones')
    pg.select_option('[data-mu="swing"]', '60') if pg.locator('select[data-mu="swing"]').count() else E("(() => { const s = document.querySelector('[data-mu=swing]'); s.value = 60; s.dispatchEvent(new Event('change', { bubbles: true })); })()")
    ok(E(f'{S}.song.swing') == 60 and E("document.querySelectorAll('[aria-pressed],[aria-checked],[aria-expanded]').length > 20 && [...document.querySelectorAll('[aria-pressed],[aria-checked],[aria-expanded]')].every((x) => ['aria-pressed','aria-checked','aria-expanded'].every((a) => !x.hasAttribute(a) || ['true','false'].includes(x.getAttribute(a))))"), 'Swing propio de la canción; botones con su estado')

    # ---------- movimiento ----------
    pg.click('button.strat[data-v="dj"]'); pg.wait_for_timeout(150); ids = E(f'{Z}.cur().tl.sections.map((x) => x.id)'); cc = lambda st, num: [m[2] for m, *_ in E('window.__rh') if m[0] == st and m[1] == num]
    E('window.__rh.length = 0'); pg.locator('.arrsec').nth(ids.index('build')).click(); pg.wait_for_timeout(1300); up = cc(0xBF, 79); ok(up and max(up) > 64, 'En la subida el filtro general (CC 79, canal 16) quita graves', up[:5])
    pg.keyboard.press('Space'); pg.wait_for_timeout(300); E('window.__rh.length = 0'); pg.locator('.arrsec').nth(ids.index('break')).click(); pg.wait_for_timeout(1600); dn = cc(0xBF, 79); lp = cc(0xB5, 27); ok(dn and min(dn) < 60 and lp and min(lp) < 127, 'En el break empieza cerrado y el LP Filter de Bass (CC 27) también', (dn[:3], lp[:3]))
    E('window.__rh.length = 0'); pg.keyboard.press('Space'); pg.wait_for_timeout(250); ok(cc(0xBF, 79)[-1:] == [64] and cc(0xB5, 27)[-1:] == [127] and cc(0xB6, 27)[-1:] == [127], 'Al parar, todo vuelve a su sitio')
    pg.uncheck('[data-mu="mvmaster"]'); pg.wait_for_timeout(100); ok(pg.locator('.curve .mv').count() == 0, 'Sin filtro general no se dibuja su recorrido'); pg.keyboard.press('Control+z'); pg.wait_for_timeout(100); ok(pg.locator('.curve .mv').count() == 1, 'Ctrl+Z también aquí')

    # ---------- proyecto y audio ----------
    pg.select_option('#sg-slot', index=4); pg.click('[data-act="sg-topack"]'); pg.wait_for_timeout(600)
    pr = E(f"(() => {{ const r = {C}.readProject({S}.pack.songs[4].data), tl = {Z}.cur().tl; return [r.sceneBars, tl.scenes.map((x) => x.bars), r.swing, r.tempo === {S}.song.tempo]; }})()"); ok(pr[0] == pr[1] and pr[2] == 60 and pr[3], 'El proyecto dura lo mismo que la canción, escena a escena, con su tempo y su swing', pr[0])
    with pg.expect_download() as d: pg.click('[data-act="sg-mid"]')
    mid = open(d.value.path(), 'rb').read(); ok(mid[8:10] == b'\x00\x01' and mid.count(b'\xbf\x4f') > 10 and b'Kick' in mid and b'Drop' in mid, '.mid con una pista por pista, secciones y el filtro')
    with pg.expect_download(timeout=120000) as d: pg.click('[data-act="sg-audio"]')
    z = zipfile.ZipFile(d.value.path()); w = wave.open(io.BytesIO(z.read([n for n in z.namelist() if n.endswith('(mix).wav')][0]))); raw = w.readframes(w.getnframes()); ok(max(abs(int.from_bytes(raw[i:i + 2], 'little', signed=True)) for i in range(0, len(raw), 202)) > 3000, 'Audio de la canción con su filtro')

    # ---------- mis canciones y diálogos ----------
    names = f'({S}.songs || []).map((x) => x.name)'
    pg.click('[data-act="mu-save"]'); ok(E("document.activeElement.id === 'mu-name' && document.activeElement.selectionStart === 0 && document.activeElement.selectionEnd === document.activeElement.value.length"), 'El cursor empieza en el nombre, seleccionado')
    inside = []
    for k in ['Tab'] * 4 + ['Shift+Tab'] * 4: pg.keyboard.press(k); inside.append(E("!!document.activeElement.closest('#modal')"))
    ok(all(inside), 'El tabulador no sale del diálogo'); pg.keyboard.press('Escape'); pg.wait_for_timeout(80); ok(pg.locator('#modal.on').count() == 0 and E(names) == ['La vieja'] and E("document.activeElement.dataset.act") == 'mu-save', 'Esc cancela y el foco vuelve a donde estaba')
    pg.click('[data-act="mu-save"]'); pg.keyboard.type('Uno'); pg.keyboard.press('Enter'); pg.wait_for_timeout(250); ok(E(names) == ['Uno', 'La vieja'], 'Intro guarda', E(names))
    pg.select_option('[data-mu="root"]', '2'); pg.click('[data-act="mu-save"]'); ok(pg.locator('#modal .btn').count() == 3 and pg.input_value('#mu-name') == 'Uno', 'Ya guardada: cambiarla o guardarla como nueva'); pg.click('#modal .btn.primary'); pg.wait_for_timeout(250); ok(E(names) == ['Uno', 'La vieja'] and E(f'{S}.songs[0].song.root') == 2, 'Guardar cambios')
    pg.locator('[data-act="mu-open"]').nth(1).click(); pg.wait_for_timeout(250); ok(E(f'{S}.song.eng') is None and E(f'{Z}.cur().tl.bars') == bars0, 'Abrir la de antes'); pg.keyboard.press('Control+z'); pg.wait_for_timeout(200); ok(E(f'{S}.song.root') == 2, 'y volver')
    pg.locator('[data-act="mu-del"]').nth(1).click(); pg.wait_for_timeout(200); gone = E(names); pg.locator('.toast button').last.click(); pg.wait_for_timeout(250); ok(gone == ['Uno'] and E(names) == ['Uno', 'La vieja'], 'Quitar una canción se puede deshacer')

    # ---------- patrones ↔ canción ----------
    pg.click('[data-act="sg-topat"]'); pg.wait_for_timeout(300); ok(E(f'{S}.view') == 'patterns' and E(f'JSON.stringify({C}.curPat().lanes[0].steps)') == E(f'JSON.stringify({Z}.cur().fam.tracks[0][1])'), 'Editar notas: el groove de la canción en 05 Patrones')
    pg.locator('.prow').nth(5).locator('.pc').nth(9).click(); pg.wait_for_timeout(120); hand = E(f'JSON.stringify({C}.curPat().lanes[5].steps.map((x) => x && [x.v, x.n]))'); pg.click('[data-act="pt-song"]'); pg.wait_for_timeout(300)
    ok(E(f'{S}.view') == 'songs' and E(f'JSON.stringify({Z}.cur().fam.tracks[5][1].map((x) => x && [x.v, x.n]))') == hand and E(f'{S}.song.root') == 2 and pg.locator('.lock.on').count() == 2, 'y vuelve a la canción con el bajo cambiado, con su candado')
    view('patterns'); pg.locator('[data-act="pt-load"]').first.click(); pg.wait_for_timeout(200); ok(pg.locator('.pc.on').count() >= 12 and E(f'{C}.curPat().st') is None, 'Un patrón guardado antes se abre igual')
    k0 = E(f'JSON.stringify({C}.curPat().lanes)'); pg.locator('[data-act="mu-idea"]').nth(2).click(); pg.wait_for_timeout(900); ok(E(f'JSON.stringify({C}.curPat().lanes)') != k0 and E(f'{S}.patPlaying'), 'Una idea entra en el patrón y suena'); pg.keyboard.press('Space'); pg.wait_for_timeout(100); ok(not E(f'{S}.patPlaying'), 'Espacio para el patrón')
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(150); ok(E(f'JSON.stringify({C}.curPat().lanes)') == k0, 'Ctrl+Z en Patrones')
    pg.locator('[data-act="mu-idea"]').nth(1).click(); pg.wait_for_timeout(300); pg.keyboard.press('Space'); pg.locator('.prow').nth(2).locator('.pc').nth(1).click(); hats = E(f'JSON.stringify({C}.curPat().lanes[2].steps)'); pg.select_option('[data-mu="bass"]', 'ebm'); pg.wait_for_timeout(150)
    ok(E(f'JSON.stringify({C}.curPat().lanes[2].steps)') == hats, 'Cambiar el bajo no borra lo que has tocado en los hats'); pg.click('[data-act="pt-song"]'); pg.wait_for_timeout(300); ok(E(f'{S}.view') == 'songs' and E(f'JSON.stringify({Z}.cur().fam.tracks[2][1].map((x) => !!x))') == E(f'JSON.stringify({C}.curPat().lanes[2].steps.map((x) => !!x))'), 'Una canción con este patrón')
    bpm = []; view('patterns')
    for x in ['', '0', '9999']: pg.fill('#pt-bpm', x); pg.keyboard.press('Tab'); pg.wait_for_timeout(120); bpm.append(E(f'{S}.pack.bpm'))
    ok(bpm == [128, 40, 240], 'Un tempo vacío se ignora y uno imposible se queda en su límite', bpm); pg.fill('#pt-bpm', '128'); pg.keyboard.press('Tab')

    # ---------- que no se pierda nada ----------
    view('songs'); pg.wait_for_timeout(500); pg.click('[data-act="mu-new"]'); sd = E(f'{S}.song.seed'); pg.reload(); pg.wait_for_function('window.__crsl'); ok(E(f'{S}.song.seed') == sd, 'Recargar al momento no pierde el último cambio')
    view('packs'); pg.fill('#packname', 'Pack con nombre'); pg.reload(); pg.wait_for_function('window.__crsl'); ok(E(f'{S}.pack.name') == 'Pack con nombre', 'ni el nombre del pack')
    p2 = tab(); p2.wait_for_timeout(200); view('songs', p2); p2.click('[data-act="mu-save"]'); p2.fill('#mu-name', 'Desde la otra'); p2.keyboard.press('Enter'); p2.wait_for_timeout(300)
    ok(pg.locator('#tabwarn').count() == 1 and p2.locator('#tabwarn').count() == 0, 'Aviso: se ha guardado algo en otra pestaña')
    view('songs'); pg.click('[data-act="mu-new"]'); pg.click('[data-act="mu-save"]'); pg.fill('#mu-name', 'Desde aquí'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300); ok(E(names) == ['Desde aquí', 'Desde la otra', 'Uno', 'La vieja'], 'Guardar aquí no borra la de la otra pestaña', E(names))
    pg.click('#tabwarn [data-k="load"]'); pg.wait_for_timeout(500); pg.wait_for_function('window.__crsl'); ok(pg.locator('#tabwarn').count() == 0 and len(E(names)) == 4, '«Actualizar esta pestaña» recarga'); p2.close()

    # ---------- con la pestaña oculta y al desenchufar ----------
    view('device'); pg.click('[data-act="midi-connect"]'); pg.wait_for_timeout(300); view('songs')
    pg.locator('.arrsec').nth(3).click(); pg.wait_for_timeout(700); E('window.__slow = true; window.__rh.length = 0'); pg.wait_for_timeout(4200)
    late = [max(0, now - at) for m, at, now in E('window.__rh') if (m[0] & 0xF0) == 0x90]; ok(len(late) > 30 and max(late) < 60, 'Con los temporizadores frenados, la canción sigue a tiempo', f'{len(late)} notas, la peor {max(late or [0]):.0f} ms tarde'); E('window.__slow = false')
    E('window.__plug(false)'); pg.wait_for_timeout(300); ok(not E(f'{Z}.T.playing') and not errors and pg.locator('.toast.warn').count() >= 1, 'Al desenchufar Circuit Rhythm se para, sin errores, y se dice', errors[:1])
    E('window.__plug(true)'); pg.wait_for_timeout(300); ok(E(f'!!{S}.midi.out'), 'Al enchufarla otra vez se conecta sola')

    # ---------- la copia entera ----------
    view('data')
    with pg.expect_download() as d: pg.click('[data-act="backup"] >> nth=-1')
    path = os.path.join(tempfile.mkdtemp(), 'copia.json'); d.value.save_as(path)
    c2 = br.new_context(viewport={'width': 1500, 'height': 1000}); c2.add_init_script(MOCK); q = tab(c2); view('data', q)
    with q.expect_file_chooser() as fc: q.click('[data-act="restore"]')
    fc.value.set_files(path); q.wait_for_timeout(900); q.reload(); q.wait_for_function('window.__crsl')
    got = q.evaluate(f"(() => {{ const s = {S}, p = s.packs.find((x) => x.songs); return [{names}, s.song?.seed, s.patterns.length, p && Object.keys(p.songs), p && {C}.readProject(p.songs[4].data).sceneBars]; }})()")
    ok(got[0] == E(names) and got[1] == E(f'{S}.song.seed') and got[2] == 1 and got[3] == ['4'] and got[4] == pr[0], 'En otro navegador: canciones, la canción abierta, patrones y los proyectos del pack', got[:4])
    ok(not errors, 'Sin errores de JavaScript', errors[:3]); br.close()
print(f'\n{sum(checks)}/{len(checks)} correctas'); sys.exit(0 if all(checks) else 1)
