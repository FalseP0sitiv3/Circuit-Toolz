# v4.0.1 · Que no se pierda ni se corte nada: diálogos con el teclado, otra pestaña abierta, recargar justo después de un
# cambio, guardar encima y deshacer en «Mis canciones», la copia de seguridad entera y el ritmo con la pestaña oculta.
import sys, os, re, glob, json, threading, http.server, functools
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'tests', 'out')
FAKE_MIDI = re.search(r'FAKE_MIDI = """(.*?)"""', open(os.path.join(ROOT, 'tests', 'browser_test.py')).read(), re.S).group(1)
FILE = sys.argv[1] if len(sys.argv) > 1 else 'Circuit_Tracks_Patch_Library_Editor.html'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8798), functools.partial(Q, directory=os.path.join(ROOT, 'dist'))); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:8798/' + FILE
# Un navegador que frena los temporizadores de la página como lo hace con una pestaña oculta: uno por segundo
SLOW = """(() => { const si = window.setInterval, st = window.setTimeout; window.__slow = false;
  window.setInterval = (f, ms, ...a) => { let last = 0; return si(() => { const t = performance.now(); if (window.__slow && t - last < 1000) return; last = t; f(...a); }, ms); };
  window.setTimeout = (f, ms, ...a) => (window.__slow ? st(f, Math.max(1000, ms || 0), ...a) : st(f, ms, ...a)); })();"""
results = []; errors = []
def ok(name, cond, extra=''):
    results.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name + (' · ' + str(extra) if extra != '' else ''))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1500, 'height': 1000}, accept_downloads=True); ctx.add_init_script(FAKE_MIDI); ctx.add_init_script(SLOW)
    def tab(c=ctx):
        pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); pg.goto(URL); pg.wait_for_selector('.top .brand'); return pg
    view = lambda pg, v: (pg.click(f'.tabs-main button[data-v="{v}"]'), pg.wait_for_timeout(200))
    S = 'window.__ctpl.S'; LIB = 'window.__ctpl.lib'; songs = f"({LIB}.settings.songs||[]).map(x=>x.name)"
    pg = tab(); E = pg.evaluate
    pg.set_input_files('#fileIn', sorted(glob.glob(OUT + '/*.syx'))); pg.wait_for_selector('.modal')
    ok('El informe se cierra con Esc', (pg.keyboard.press('Escape'), pg.wait_for_timeout(100), pg.locator('.modal').count() == 0)[2])
    # ---- diálogos ----
    view(pg, 'songs'); pg.click('[data-act="sgSongSave"]')
    ok('El cursor empieza en el nombre, seleccionado', E("document.activeElement.id==='sgSongName' && document.activeElement.selectionEnd===document.activeElement.value.length && document.activeElement.selectionStart===0"))
    inside = []
    for k in ['Tab'] * 5 + ['Shift+Tab'] * 5: pg.keyboard.press(k); inside.append(E("!!document.activeElement.closest('.modal')"))
    ok('El tabulador no sale del diálogo', all(inside))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(80); ok('Esc cancela: no se guarda nada', pg.locator('.modal').count() == 0 and E(songs) == [])
    pg.click('[data-act="sgSongSave"]'); pg.keyboard.type('Uno'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200); ok('Intro acepta', pg.locator('.modal').count() == 0 and E(songs) == ['Uno'], E(songs))
    # ---- guardar encima y deshacer ----
    h0 = E(f"JSON.stringify({LIB}.settings.songs[0].song.fam.idea.H)"); pg.select_option('select[data-k="root"]', '2'); pg.click('[data-act="sgSongSave"]')
    ok('Al guardar una canción ya guardada se puede cambiar esa o hacer otra', pg.locator('.mfoot .btn').count() == 3 and pg.input_value('#sgSongName') == 'Uno')
    pg.click('.mfoot .btn.primary'); pg.wait_for_timeout(200); ok('Guardar cambios: la misma, con lo nuevo', E(songs) == ['Uno'] and E(f"{LIB}.settings.songs[0].song.root") == 2)
    pg.click('[data-act="sgSongSave"]'); pg.fill('#sgSongName', 'Dos'); pg.locator('.mfoot .btn').nth(1).click(); pg.wait_for_timeout(200); ok('Guardar como nueva', E(songs) == ['Dos', 'Uno'], E(songs))
    pg.click('[data-act="sgNew"]'); pg.click('[data-act="sgSongSave"]'); ok('«Otra canción» ya no es la guardada', pg.locator('.mfoot .btn').count() == 2); pg.keyboard.press('Escape')
    pg.locator('[data-act="sgSongDel"]').nth(1).click(); pg.wait_for_timeout(150); gone = E(songs); pg.click('.toast.act button'); pg.wait_for_timeout(200); ok('Quitar una canción se puede deshacer', gone == ['Dos'] and E(songs) == ['Dos', 'Uno'], E(songs))
    # ---- un ajuste cambia solo lo suyo ----
    drums = f"JSON.stringify({S}.song.fam.tracks.slice(4))"; figs = f"{S}.song.fam.figs.join()"; same = True
    for i in range(6):
        pg.click('[data-act="sgNew"]'); d0 = E(drums); f0 = E(figs); v = E("[...document.querySelectorAll('select[data-act=sgSet][data-k=harm] option')].map(x=>x.value)"); pg.select_option('select[data-act="sgSet"][data-k="harm"]', v[1 + i % (len(v) - 1)])
        same = same and E(drums) == d0 and E(figs) == f0; pg.select_option('select[data-act="sgSet"][data-k="harm"]', 'auto')
    ok('Elegir otra armonía deja la batería y las figuras como estaban', same)
    v4 = E("[...document.querySelectorAll('select[data-act=sgSet][data-k=harm] option')].map(x=>x.value).find(x=>x.split('-').length===4)")
    pg.select_option('select[data-act="sgSet"][data-k="phrase"]', '1'); pg.select_option('select[data-act="sgSet"][data-k="harm"]', v4); pg.wait_for_timeout(80)
    ok('Una armonía de cuatro acordes con frase de un compás: la frase se ajusta y se ve', pg.input_value('select[data-act="sgSet"][data-k="phrase"]') == 'auto' and pg.input_value('select[data-act="sgSet"][data-k="harm"]') == v4 and E(f'{S}.song.fam.idea.M') == 4)
    ok('Botones de elegir: «false» y no vacío para los lectores de pantalla', E("[...document.querySelectorAll('[aria-checked],[aria-pressed],[aria-expanded]')].every(x=>['aria-checked','aria-pressed','aria-expanded'].every(a=>!x.hasAttribute(a)||['true','false'].includes(x.getAttribute(a))))"))
    # ---- recargar justo después de un cambio ----
    pg.wait_for_timeout(500); pg.click('[data-act="sgNew"]'); sd = E(f'{S}.song.seed'); pg.reload(); pg.wait_for_selector('.top .brand'); view(pg, 'songs'); ok('Recargar al momento no pierde el último cambio', E(f'{S}.song.seed') == sd)
    # ---- dos pestañas ----
    pg2 = tab(); pg2.wait_for_timeout(200); view(pg2, 'songs'); pg2.click('[data-act="sgSongSave"]'); pg2.fill('#sgSongName', 'Desde la otra'); pg2.keyboard.press('Enter'); pg2.wait_for_timeout(250)
    ok('Aviso: se ha guardado algo en otra pestaña', pg.locator('#tabwarn').count() == 1 and pg2.locator('#tabwarn').count() == 0)
    pg.click('[data-act="sgNew"]'); pg.click('[data-act="sgSongSave"]'); pg.fill('#sgSongName', 'Desde aquí'); pg.keyboard.press('Enter'); pg.wait_for_timeout(250)
    ok('Guardar aquí no borra la de la otra pestaña', E(songs) == ['Desde aquí', 'Desde la otra', 'Dos', 'Uno'], E(songs))
    pg.click('#tabwarn [data-k="load"]'); pg.wait_for_timeout(400); pg.wait_for_selector('.top .brand'); ok('«Actualizar esta pestaña» recarga', pg.locator('#tabwarn').count() == 0 and len(E(songs)) == 4); pg2.close()
    # ---- copia de seguridad ----
    view(pg, 'songs'); E(f"(async()=>{{await {LIB}.addSubfolder('bass','Mis graves');await {LIB}.setSetting('phraseFor',{{[{LIB}.patches[0].id]:{{k:'root'}}}})}})()"); view(pg, 'data')
    with pg.expect_download() as d: pg.locator('button[data-act="backup"]').first.click()
    path = d.value.path(); bk = json.load(open(path)); ok('La copia lleva las canciones, las subcarpetas y las frases elegidas', len(bk['settings']['songs']) == 4 and 'subfolders' in bk['settings'] and 'phraseFor' in bk['settings'])
    c2 = b.new_context(viewport={'width': 1500, 'height': 1000}); new = c2.new_page(); new.on('pageerror', lambda e: errors.append(str(e))); new.goto(URL); new.wait_for_selector('.top .brand')
    new.set_input_files('#fileIn', files=[{'name': 'copia.json', 'mimeType': 'application/json', 'buffer': open(path, 'rb').read()}]); new.wait_for_selector('.modal'); new.click('.mfoot .btn.primary'); new.wait_for_timeout(500)
    new.reload(); new.wait_for_selector('.top .brand'); view(new, 'songs')
    ok('Restaurada en otro navegador: patches, canciones y subcarpeta', new.evaluate(f'{LIB}.patches.length') == E(f'{LIB}.patches.length') and new.evaluate(songs) == E(songs) and new.locator('.sg-srow').count() == 4 and new.evaluate(f"{LIB}.tax.bass.some(x=>x.label==='Mis graves')"))
    ok('Y la canción que tenías abierta', new.evaluate(f'{S}.song.seed') == E(f'{LIB}.settings.song.seed')); c2.close()
    # ---- números ----
    view(pg, 'patterns'); tp = 'input[data-act="patSet"][data-k="tempo"]'; t0 = E(f'{S}.pat.tempo'); got = []
    for v in ['', '0', '9999']: pg.fill(tp, v); pg.keyboard.press('Tab'); pg.wait_for_timeout(80); got.append(E(f'{S}.pat.tempo'))
    ok('Un tempo vacío se ignora y uno imposible se queda en su límite', got == [t0, 40, 240], got)
    # ---- con la pestaña oculta ----
    view(pg, 'device'); pg.click('button[data-act="midiConnect"]'); pg.wait_for_timeout(300); view(pg, 'songs')
    E("(() => { const o=window.__ctpl.S.dev.session.out, f=o.send.bind(o); window.__late=[]; o.send=(d,t)=>{ if((d[0]&0xf0)===0x90) window.__late.push(Math.max(0, performance.now()-(t??performance.now()))); return f(d,t); }; })()")
    pg.locator('.sg-sec').nth(3).click(); pg.wait_for_timeout(700); E('window.__slow=true'); E('window.__late.length=0'); pg.wait_for_timeout(4200)
    late = E('window.__late'); ok('Con los temporizadores frenados, la canción sigue a tiempo', len(late) > 30 and max(late) < 60, f'{len(late)} notas, la peor {max(late or [0]):.0f} ms tarde'); E('window.__slow=false')
    # ---- desenchufar a mitad ----
    E('''() => { const a = window.__ctpl.S.dev.access, o = [...a.outputs.values()][0]; window.__back = [o, o.send, new Map(a.outputs), new Map(a.inputs)]; o.state = 'disconnected'; o.send = () => { throw new DOMException('closed', 'InvalidStateError'); }; a.outputs.clear(); a.inputs.clear(); a.onstatechange({}); }'''); pg.wait_for_timeout(700)
    ok('Al desenchufar Circuit Tracks se para, sin errores, y se dice', E(f"!{S}.sgPlaying && !window.__ctpl.solo.T.playing && !{S}.dev.session") and not errors and pg.locator('.toast').count() == 1, errors[:1])
    E('''() => { const a = window.__ctpl.S.dev.access, [o, send, outs, ins] = window.__back; o.state = 'connected'; o.send = send; for (const [k, v] of outs) a.outputs.set(k, v); for (const [k, v] of ins) a.inputs.set(k, v); a.onstatechange({}); }'''); pg.wait_for_timeout(200)
    ok('Al enchufarlo otra vez se conecta solo', E(f'!!{S}.dev.session')); ses = E(f'(window.__ses = {S}.dev.session, 1)'); pg.keyboard.press('Space'); pg.wait_for_timeout(300)
    E(f"{S}.dev.access.onstatechange({{}})"); pg.wait_for_timeout(200); ok('Conectar otro aparato no corta lo que suena', E(f'window.__ses === {S}.dev.session && {S}.sgPlaying')); pg.keyboard.press('Space')
    ok('Sin errores', not errors, errors[:3]); b.close()
print(f"\n{sum(results)}/{len(results)}"); sys.exit(0 if all(results) else 1)
