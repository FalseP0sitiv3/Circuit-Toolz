# v3.13 · Macros en vivo: con algo sonando, se giran las macros en el Circuit (CC 80–87 que llegan del equipo) y la
# herramienta las sigue, guarda tomas, devuelve el equipo a una toma o a lo guardado (solo CC), y pasa lo que suena
# al patch (en su versión) o a un sonido nuevo. También: Program Change desde el equipo y «Leer cuál es».
# Equipo SIMULADO (el FAKE_MIDI de browser_test.py, con su patch actual visible).
# Uso: python3 tests/livemacros_ui.py [html de dist/]
import sys, os, re, threading, http.server, functools, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FAKE_MIDI = re.search(r'FAKE_MIDI = """(.*?)"""', open(os.path.join(ROOT, 'tests', 'browser_test.py')).read(), re.S).group(1)
FAKE_MIDI = FAKE_MIDI.replace('const cur = [null, null];', 'const cur = [null, null]; window.__cur = cur;')
assert '__cur' in FAKE_MIDI
FILE = sys.argv[1] if len(sys.argv) > 1 else 'Circuit_Tracks_Patch_Library_Editor.html'
EN = FILE.endswith('_EN.html')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8783), functools.partial(Q, directory=os.path.join(ROOT, 'dist'))); threading.Thread(target=srv.serve_forever, daemon=True).start()
res = []; errors = []
def ok(name, cond, extra=''): res.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name + (' · ' + str(extra) if extra != '' else ''))
POS = lambda k: 204 + 17 * k
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1500, 'height': 950}); ctx.add_init_script(FAKE_MIDI)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    E = pg.evaluate
    pg.goto('http://127.0.0.1:8783/' + FILE); pg.wait_for_selector('.top .brand')
    pg.set_input_files('#dirIn', os.path.join(ROOT, 'tests', 'out')); pg.wait_for_selector('.modal', timeout=60000); pg.click('.modal .btn'); pg.wait_for_timeout(300)
    ok('Sin equipo no hay botón «Macros» en la cabecera', pg.locator('.mlpill').count() == 0)
    pg.click('.tabs-main button[data-v="device"]'); pg.click('button[data-act="midiConnect"]'); pg.wait_for_timeout(300)
    ok('Con equipo, el botón «Macros» está en la cabecera', pg.locator('.mlpill').count() == 1)
    ok('El panel está cerrado al empezar', not pg.locator('#mlive').is_visible())
    ch = E('window.__ctpl.S.dev.session.channels[0]')
    cc = lambda k, v: E(f'window.__midiIn([{0xB0 | ch}, {80 + k}, {v}])')
    sweep = lambda k, a, z, st: [cc(k, v) for v in range(a, z, st)]
    ML = lambda: E('window.__ctpl.ml')
    panel = lambda: pg.locator('#mlive').text_content()
    toasts = lambda: E("[...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | ')")

    # ---------- girar sin que la herramienta haya mandado nada: se abre y ofrece leer el patch ----------
    cc(2, 70); pg.wait_for_timeout(250)
    m = ML()
    ok('Al girar una macro en el Circuit el panel se abre solo', pg.locator('#mlive').is_visible() and m['ML']['open'])
    ok('…sin patch mandado desde aquí: lo dice y ofrece «Leer cuál es»', m['t']['status'] == 'none' and pg.locator('#mlive [data-act="mlRead"]').count() >= 1, m['t'])
    pg.click('#mlive [data-act="mlRead"]'); pg.wait_for_timeout(600)
    ok('Leer: lo que tiene el equipo no está en la biblioteca → aviso, sigue sin patch', ML()['t']['status'] == 'none' and ('not in your library' if EN else 'no está en tu biblioteca') in toasts(), toasts()[:200])

    # ---------- escuchar Acid Line y girar ----------
    acid = E("window.__ctpl.lib.faces().find(p => p.name === 'Acid Line').id")
    orig = E(f"Array.from(window.__ctpl.lib.byId('{acid}').payload)")
    saved = [orig[POS(k)] for k in range(8)]
    E(f"window.__ctpl.S.sel = '{acid}'"); pg.click('.tabs-main button[data-v="library"]'); pg.wait_for_timeout(300)
    pg.locator('body').click(position={'x': 5, 'y': 400}); pg.keyboard.press('Space'); pg.wait_for_timeout(500)
    E('window.__ctpl.A.audStop()')
    m = ML()
    ok('Con Acid Line mandado, el panel sabe que es él', m['t']['status'] == 'ok' and m['t']['name'] == 'Acid Line' and m['t']['isFace'], m['t'])
    ok('Mandar el patch pone las macros del equipo en sus posiciones guardadas', m['st']['live'] == saved and not m['st']['moved'], (m['st'], saved))
    ok('La cabecera del panel dice qué suena', 'Acid Line' in panel() and ('On Circuit Tracks · Synth 1' if EN else 'En Circuit Tracks · Synth 1') in panel())
    v1, v3 = (63 if saved[0] != 63 else 62), (90 if saved[2] != 90 else 91)
    sweep(0, 0, v1 + 1, 7); cc(0, v1); sweep(2, 30, v3 + 1, 6); cc(2, v3); pg.wait_for_timeout(200)
    m = ML()
    ok('Los knobs siguen al equipo', m['st']['live'][0] == v1 and m['st']['live'][2] == v3 and m['st']['moved'] == [0, 2], m['st'])
    ok('Las dos movidas se marcan', pg.locator('#mlive .mlk.moved').count() == 2)
    ok('Lo que cambia se describe (M1 y M3)', f'M1 {saved[0]}→{v1}' in panel() and f'M3 {saved[2]}→{v3}' in panel(), panel()[:600])
    ok('Guardar activo con el nombre del patch', pg.locator('#mlive [data-act="mlSave"]').is_enabled() and ('Save to “Acid Line”' if EN else 'Guardar en «Acid Line»') in panel())
    ok('Aún no hay toma (sigue girando)', len(ML()['takes']) == 0)
    pg.wait_for_timeout(1500)
    tk = ML()['takes']
    ok('Al dejar de girar 1,2 s se guarda una toma automática', len(tk) == 1 and tk[0]['auto'] and tk[0]['pos'][0] == v1 and tk[0]['pos'][2] == v3, tk)
    v4 = 24 if saved[3] != 24 else 25
    sweep(3, 60, v4, -9); cc(3, v4); pg.wait_for_timeout(1500)
    ok('Otro giro, otra toma', len(ML()['takes']) == 2)
    pg.click('#mlive [data-act="mlTakeNow"]'); pg.wait_for_timeout(200)
    ok('«Tomar» sin cambios desde la última: no repite', len(ML()['takes']) == 2 and ('latest take' if EN else 'última toma') in toasts())
    v5 = 50 if saved[4] != 50 else 51
    cc(4, v5); pg.wait_for_timeout(100); pg.click('#mlive [data-act="mlTakeNow"]'); pg.wait_for_timeout(200)
    tk = ML()['takes']
    ok('«Tomar» a mano: guarda una toma que no se pierde y la elige', len(tk) == 3 and tk[-1]['keep'] and not tk[-1]['auto'] and ML()['ML']['sel'] == tk[-1]['id'], tk[-1])
    pg.wait_for_timeout(1500)
    ok('…y no se duplica con la automática', len(ML()['takes']) == 3)

    # ---------- volver a una toma: solo los CC que cambian, sin parar nada ----------
    t1 = ML()['takes'][0]
    E('window.__midiSent.length = 0')
    pg.click(f'#mlive .mltk [data-act="mlTake"][data-id="{t1["id"]}"]'); pg.wait_for_timeout(200)
    out = E('window.__midiSent.slice()')
    ok('Volver a T1 manda solo M4 y M5 (las que difieren)', sorted(out) == sorted([[0xB0 | ch, 83, saved[3]], [0xB0 | ch, 84, saved[4]]]), out)
    ok('…sin SysEx ni notas: el bucle sigue', not [x for x in out if x[0] == 0xF0 or (x[0] & 0xF0) in (0x80, 0x90)])
    ok('…y el panel lo refleja', ML()['st']['live'] == t1['pos'])
    # A/B
    E('window.__midiSent.length = 0'); pg.click('#mlive [data-act="mlAB"]'); pg.wait_for_timeout(200)
    out = E('window.__midiSent.slice()')
    ok('A/B: suena lo guardado (M1 y M3 vuelven)', sorted(out) == sorted([[0xB0 | ch, 80, saved[0]], [0xB0 | ch, 82, saved[2]]]) and not ML()['st']['moved'], out)
    ok('A/B lo dice en el botón', ('saved is playing' if EN else 'suena lo guardado') in pg.locator('#mlive [data-act="mlAB"]').inner_text().lower())
    pg.click('#mlive [data-act="mlAB"]'); pg.wait_for_timeout(200)
    ok('A/B otra vez: vuelve a T1', ML()['st']['live'] == t1['pos'] and ML()['ML']['ab'] == 'take')
    pg.click('#mlive [data-act="mlSaved"]'); pg.wait_for_timeout(200)
    ok('«↺ Lo guardado» deja el equipo como el patch', not ML()['st']['moved'])
    pg.click(f'#mlive .mltk [data-act="mlTake"][data-id="{t1["id"]}"]'); pg.wait_for_timeout(200)

    # ---------- la mesa de macros sigue al equipo ----------
    pg.click('.tabs-main button[data-v="macros"]'); pg.wait_for_timeout(300)
    v7 = 33 if saved[6] != 33 else 34
    cc(6, v7); pg.wait_for_timeout(200)
    ok('La mesa de macros (mismo patch) sigue el giro del equipo', pg.locator('.mk[data-knob="6"] .val').inner_text().strip() == str(v7), pg.locator('.mk[data-knob="6"] .val').inner_text())
    cc(6, saved[6]); pg.wait_for_timeout(1500)
    pg.click('.tabs-main button[data-v="library"]'); pg.wait_for_timeout(300)
    # también la pestaña Macros de la ficha, y también cuando el panel devuelve el equipo a lo guardado
    E(f"(() => {{ const S = window.__ctpl.S; S.sel = '{acid}'; S.ctab = 'macros'; }})()"); pg.click('.tabs-main button[data-v="audition"]'); pg.wait_for_timeout(200); pg.click('.tabs-main button[data-v="library"]'); pg.wait_for_timeout(300)
    cc(6, v7); pg.wait_for_timeout(200)
    ok('…y la pestaña Macros de la ficha', pg.locator('.mk[data-knob="6"] .val').inner_text().strip() == str(v7), pg.locator('.mk[data-knob="6"] .val').inner_text())
    pg.click('#mlive [data-act="mlSaved"]'); pg.wait_for_timeout(200)
    ok('«↺ Lo guardado» también devuelve la mesa', pg.locator('.mk[data-knob="6"] .val').inner_text().strip() == str(saved[6]) and pg.locator('.mk[data-knob="0"] .val').inner_text().strip() == str(saved[0]))
    pg.click(f'#mlive .mltk [data-act="mlTake"][data-id="{t1["id"]}"]'); pg.wait_for_timeout(200)
    E("window.__ctpl.S.ctab = 'anatomy'")

    # ---------- aviso: el patrón en bucle mueve una macro ----------
    E('window.__ctpl.S.patLooping = true; window.__ctpl.S.patMacroLanes = [2]'); cc(7, saved[7]); pg.wait_for_timeout(200)
    ok('Si el patrón en bucle mueve M3, lo avisa', pg.locator('#mlive .mlwarn').count() == 1 and 'M3' in pg.locator('#mlive .mlwarn').inner_text())
    E('window.__ctpl.S.patLooping = false; window.__ctpl.S.patMacroLanes = []'); cc(7, saved[7]); pg.wait_for_timeout(200)
    ok('…y sin patrón, no', pg.locator('#mlive .mlwarn').count() == 0)

    # ---------- guardar en el patch ----------
    m = ML(); live = m['st']['live']
    ok('Antes de guardar suena T1 (M1 y M3 movidas)', m['st']['moved'] == [0, 2], m['st'])
    pg.click('#mlive [data-act="mlSave"]'); pg.wait_for_timeout(500)
    face = E("(() => { const f = window.__ctpl.lib.faces().find(p => p.name === 'Acid Line'); return { id: f.id, pl: Array.from(f.payload), root: Array.from(window.__ctpl.lib.rootOf(f).payload) }; })()")
    ok('Guardar: la versión tiene las posiciones del equipo', [face['pl'][POS(k)] for k in range(8)] == live, ([face['pl'][POS(k)] for k in range(8)], live))
    ok('…solo cambian esos bytes', [i for i in range(340) if face['pl'][i] != orig[i]] == [POS(0), POS(2)])
    ok('…y el original se conserva', face['root'] == orig)
    ok('…el aviso dice qué se guardó', 'M1' in toasts() and 'M3' in toasts() and ('original' in toasts()), toasts()[-300:])
    m = ML()
    ok('Tras guardar, el panel lo da por guardado', m['t']['status'] == 'ok' and not m['st']['moved'] and m['st']['saved'] == live, m['st'])
    ok('…y el Circuit sigue «sonando» la versión', m['t']['id'] == face['id'] and m['t']['isFace'])
    ok('Guardar se desactiva', not pg.locator('#mlive [data-act="mlSave"]').is_enabled())
    hist = E(f"JSON.stringify(window.__ctpl.lib.byId('{face['id']}'))")
    ok('La historia lo cuenta («Macros tomadas del equipo»)', (('Macros taken from the device' if EN else 'Macros tomadas del equipo') in hist), re.findall(r'"originText":"[^"]*"', hist))

    # ---------- como sonido nuevo ----------
    v6 = 77 if live[5] != 77 else 78
    cc(5, v6); pg.wait_for_timeout(200)
    n0 = E('window.__ctpl.lib.faces().length')
    pg.click('#mlive [data-act="mlSaveNew"]'); pg.wait_for_selector('#mlName')
    pg.fill('#mlName', 'Acid M6'); pg.click('.modal .btn.primary'); pg.wait_for_timeout(500)
    nw = E("(() => { const f = window.__ctpl.lib.faces().find(p => p.name === 'Acid M6'); return f && { pl: Array.from(f.payload), id: f.id }; })()")
    ok('Como sonido nuevo: aparece con su nombre', nw and E('window.__ctpl.lib.faces().length') == n0 + 1)
    ok('…con las posiciones del equipo', nw and nw['pl'][POS(5)] == v6 and nw['pl'][POS(0)] == live[0])
    ok('…y Acid Line no cambia', E(f"window.__ctpl.lib.byId('{face['id']}').payload[{POS(5)}]") == live[5])

    # ---------- Program Change desde el equipo ----------
    E(f'window.__midiIn([{0xC0 | ch}, 5])'); pg.wait_for_timeout(250)
    m = ML()
    ok('Elegir otro patch en el Circuit: el panel lo sabe', m['t']['status'] == 'pgm' and m['t']['pgm'] == 5, m['t'])
    ok('…lo dice (patch n.º 6)', ('patch no. 6' if EN else 'el patch n.º 6') in panel(), panel()[:300])
    ok('…sin guardar a ciegas', pg.locator('#mlive [data-act="mlSave"]').count() == 0)
    # el equipo tiene Acid Line (lo último mandado), con M2 movida a mano en el equipo
    E(f"window.__cur[0] = window.__cur[0].slice(); window.__cur[0][{POS(1)}] = 99")
    pg.click('#mlive [data-act="mlRead"]'); pg.wait_for_timeout(700)
    m = ML()
    ok('«Leer cuál es»: reconoce Acid Line aunque las macros estén en otro sitio', m['t']['status'] == 'ok' and m['t']['name'] == 'Acid Line', m['t'])
    ok('…prefiere el sonido con las posiciones más parecidas (no «Acid M6»)', m['t']['name'] != 'Acid M6')
    ok('…y trae las posiciones del volcado', m['st']['live'][1] == 99 and 1 in m['st']['moved'], m['st'])

    # ---------- cerrar, plegar, abrir al girar ----------
    pg.click('#mlive [data-act="mlMin"]'); pg.wait_for_timeout(150)
    ok('Plegar deja solo la cabecera', pg.locator('#mlive.min').count() == 1 and pg.locator('#mlive .mlk').count() == 0)
    pg.click('#mlive [data-act="mlMin"]'); pg.wait_for_timeout(150)
    pg.click('#mlive [data-act="mlClose"]'); pg.wait_for_timeout(150)
    cc(0, 10); pg.wait_for_timeout(200)
    ok('Cerrado a mano no se vuelve a abrir solo', not pg.locator('#mlive').is_visible())
    pg.click('.mlpill'); pg.wait_for_timeout(200)
    ok('El botón de la cabecera lo abre', pg.locator('#mlive').is_visible() and pg.locator('#mlive .mlk').count() == 8)
    pg.uncheck('#mlive [data-act="mlAuto"]'); pg.wait_for_timeout(200)
    ok('«abrir al girar» se guarda como ajuste', E('window.__ctpl.lib.settings.mlAuto') is False)
    ok('Textos en el idioma de la página', ('Live macros' if EN else 'Macros en vivo') in panel())
    pg.screenshot(path=f'/tmp/livemacros_{"en" if EN else "es"}.png')
    ok('Sin errores de JavaScript', not errors, errors[:3])
    b.close()
print(f'{sum(res)}/{len(res)} correctas')
sys.exit(0 if all(res) else 1)
