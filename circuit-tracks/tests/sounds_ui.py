# v4.1.1 · El sonido de cada carril se queda: al generar otra canción, cambiar de tipo, usar una idea, deshacer, abrir una canción
# guardada o recargar; y lo que se elige con los pads de Circuit Tracks (SIMULADA) se respeta. Datos SINTÉTICOS.
# Uso: python3 tests/sounds_ui.py [html de dist/]
import os
_src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'song_ui.py')).read()
exec(_src.split('with sync_playwright() as p:')[0].replace('8772', '8773'))
EN = '_EN' in FILE
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 1500, 'height': 1100}, accept_downloads=True); ctx.add_init_script(FAKE_MIDI)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); E = pg.evaluate; SG = 'window.__ctpl.S.song'
    def start():
        pg.wait_for_selector('.top .brand'); pg.click('.tabs-main button[data-v="device"]'); pg.wait_for_timeout(300)
        if pg.locator('button[data-act="midiConnect"]').count(): pg.click('button[data-act="midiConnect"]'); pg.wait_for_timeout(300)
        pg.click('.tabs-main button[data-v="songs"]'); pg.wait_for_selector('.sg-tl')
    pg.goto('http://127.0.0.1:8773/' + FILE); pg.wait_for_selector('.top .brand')
    pg.set_input_files('#dirIn', os.path.join(ROOT, 'tests', 'out')); pg.wait_for_selector('.modal', timeout=60000); pg.click('.modal .btn'); pg.wait_for_timeout(300); start()
    SEL = lambda k, w='solo': f'select.snd-sel[data-w="{w}"][data-kind="drum"][data-k="{k}"]'
    lane = lambda k, w='solo': pg.input_value(SEL(k, w))
    label = lambda k, w='solo': E(f"document.querySelector('{SEL(k, w)}').selectedOptions[0].textContent")
    def ccs(): return [m for m in E('window.__midiSent.map((x) => Array.from(x))') if m[0] == 0xB9 and m[1] in (8, 18, 44, 50)]
    def clear(): E('window.__midiSent.length = 0')
    def listen():  # desde parado: lo que se manda al empezar
        if E('window.__ctpl.solo.T.playing'): pg.keyboard.press('Space'); pg.wait_for_timeout(80)
        clear(); pg.keyboard.press('Space'); pg.wait_for_timeout(350); r = ccs(); pg.keyboard.press('Space'); pg.wait_for_timeout(80); return r
    dev = lambda *m: E(f'window.__midiIn({list(m)})')

    # ---------- las propuestas ----------
    fit = E(f"[...document.querySelectorAll('{SEL(1)} optgroup')][0].children.length") ; first = E(f"[...document.querySelectorAll('{SEL(1)} optgroup')][0].firstElementChild.value")
    ok('Drum 2 propone las cajas de cada página (8), y la primera es el sample 3, no el 17 (un bombo)', fit == 8 and first == '2', (fit, first))
    ok('Cada sample dice qué es de fábrica', E(f"document.querySelector('{SEL(1)} option[value=\"16\"]').textContent") == ('17 · Kick 1 · page 2' if EN else '17 · Bombo 1 · página 2'))
    ok('Con «El que tenga Circuit Tracks» no se manda ningún sample', listen() == [])
    clear(); pg.click('.snd-b[data-w="solo"][data-kind="drum"][data-k="1"][data-d="1"]'); pg.wait_for_timeout(120)
    ok('› en Drum 2: la caja, y se manda al momento aunque no suene nada', lane(1) == '2' and ccs() == [[0xB9, 18, 2]], (label(1), ccs()))

    # ---------- se queda ----------
    want = [[0xB9, 18, 2]]
    pg.click('button[data-act="sgNew"]'); pg.wait_for_timeout(150); ok('Otra canción: la caja sigue en el carril y es lo que se manda', lane(1) == '2' and listen() == want)
    for _ in range(3): pg.keyboard.press('n'); pg.wait_for_timeout(60)
    ok('Tres canciones más con N', lane(1) == '2' and listen() == want)
    pg.click('[data-act="sgKind"][data-v="dark"]'); pg.wait_for_timeout(150); ok('Otro tipo de canción', lane(1) == '2' and listen() == want)
    pg.click('button[data-act="sgPats"]'); pg.wait_for_timeout(80); pg.click('button[data-act="sgStruct"]'); pg.wait_for_timeout(120); ok('Otros patrones y otra estructura', lane(1) == '2' and listen() == want)
    pg.click('.sg-card[data-i="3"]'); pg.wait_for_timeout(500); pg.click('[data-act="sgIdeaTab"][data-v="drums"]'); pg.wait_for_timeout(150); pg.click('.sg-card[data-i="2"]'); pg.wait_for_timeout(300)
    ok('Ideas: otra canción y otra batería', lane(1) == '2' and listen() == want); pg.keyboard.press('Escape')
    clear(); pg.keyboard.press('Space'); pg.wait_for_timeout(300); pg.locator('#sgTl [data-act="sgdSec"]').nth(2).click(); pg.wait_for_timeout(200); clear(); pg.keyboard.press('n'); pg.wait_for_timeout(400)
    ok('Con un trozo en bucle, la canción nueva entra sin tocar los samples', E('window.__ctpl.solo.T.playing') == 'notes' and ccs() == [] and lane(1) == '2'); pg.keyboard.press('Space'); pg.keyboard.press('Escape')
    pg.select_option(SEL(1), '18'); pg.wait_for_timeout(100)
    for _ in range(4): pg.keyboard.press('Control+z'); pg.wait_for_timeout(70)
    ok('Deshacer cambia la canción, no la caja que acabas de elegir', lane(1) == '18' and listen() == [[0xB9, 18, 18]], label(1))
    for _ in range(4): pg.keyboard.press('Control+Shift+z'); pg.wait_for_timeout(70)
    ok('Rehacer, tampoco', lane(1) == '18')

    # ---------- canciones guardadas ----------
    pg.select_option(SEL(0), ''); pg.click('[data-act="sgSongSave"]'); pg.wait_for_selector('#sgSongName'); pg.fill('#sgSongName', 'Con caja 19'); pg.click('.modal .btn.primary'); pg.wait_for_timeout(250)
    pg.select_option(SEL(1), '34'); pg.select_option(SEL(0), '16'); pg.click('button[data-act="sgNew"]'); pg.wait_for_timeout(120); pg.click('[data-act="sgSongOpen"]'); pg.wait_for_timeout(250)
    ok('Abrir una canción trae los sonidos que tenía, y lo que no tenía elegido se queda como está', lane(1) == '18' and lane(0) == '16', (label(0), label(1)))
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(150); ok('Volver de abrirla recupera los de antes', lane(1) == '34' and lane(0) == '16', (label(0), label(1)))
    pg.select_option(SEL(0), ''); pg.select_option(SEL(1), '2'); pg.wait_for_timeout(500); pg.reload(); start()
    ok('Al recargar, también', lane(1) == '2' and listen() == want)

    # ---------- lo que eliges con los pads de Circuit Tracks ----------
    clear(); dev(0x99, 62, 100); dev(0x89, 62, 0); pg.wait_for_timeout(600)
    ok('Tocas un pad de Drum 2 en el equipo: el carril deja de imponer su sample, sin mandar nada', lane(1) == '' and ccs() == [] and pg.locator('.toast.act').count() == 1, label(1))
    pg.keyboard.press('n'); pg.wait_for_timeout(120); ok('Y otra canción ya no lo cambia', listen() == [] and lane(1) == '')
    pg.select_option(SEL(1), '2'); pg.wait_for_timeout(80); dev(0x99, 62, 100); pg.wait_for_timeout(600); clear(); pg.locator('.toast.act button').last.click(); pg.wait_for_timeout(150)
    ok('«Volver a…» en el aviso lo repone', lane(1) == '2' and ccs() == want)
    dev(0x99, 62, 100); dev(0xB9, 18, 50); pg.wait_for_timeout(600); ok('Si el equipo dice qué sample es (CC 18), se apunta en el carril', lane(1) == '50' and pg.locator('.toast.act').count() == 0, label(1))
    pg.keyboard.press('n'); pg.wait_for_timeout(120); ok('…y se queda en la canción siguiente', listen() == [[0xB9, 18, 50]])
    for k in range(8): dev(0x99, [60, 62, 64, 65][k % 4], 90); pg.wait_for_timeout(60)
    pg.wait_for_timeout(500); ok('Una ristra de golpes (o un eco) no es una elección', lane(1) == '50')
    dev(0xFA); dev(0x99, 62, 100); pg.wait_for_timeout(500); dev(0xFC); ok('Con el secuenciador del equipo en marcha, tampoco', lane(1) == '50')
    pid = E("[...document.querySelectorAll('select.snd-sel[data-w=\"solo\"][data-kind=\"patch\"][data-k=\"0\"] option')].map(o => o.value).find(Boolean)"); P = 'select.snd-sel[data-w="solo"][data-kind="patch"][data-k="0"]'
    pg.select_option(P, pid); pg.wait_for_timeout(80); pg.keyboard.press('n'); pg.wait_for_timeout(100); ok('El patch de Synth 1 también se queda', pg.input_value(P) == pid)
    dev(0xC0, 7); pg.wait_for_timeout(150); ok('Cambiar de patch en el equipo: el carril de Synth 1 lo respeta', pg.input_value(P) == '')
    ok('La nota lo explica', pg.locator('.duo-legend + .note').count() == 1)

    # ---------- la canción con Circuit Rhythm ----------
    E('window.__ctpl.A.sgMode({ dataset: { v: "duo" } })'); pg.wait_for_timeout(400); share = lambda: E("JSON.parse(localStorage.getItem('circuit-tools:sounds:tracks')).drums")
    ok('A dúo: percusión, caja, charles y percusión de fábrica, sin bombos', [lane(k, 'duo') for k in range(4)] == ['8', '3', '5', '10'], [label(k, 'duo') for k in range(4)])
    pg.select_option(SEL(0, 'duo'), '9'); pg.wait_for_timeout(150); pg.click('[data-act="duoNew"]'); pg.wait_for_timeout(200); pg.click('[data-act="duoKind"][data-v="acid"]'); pg.wait_for_timeout(200)
    ok('A dúo también se queda', lane(0, 'duo') == '9')
    dev(0x99, 62, 100); pg.wait_for_timeout(650); ok('Y se respeta lo que tocas en el equipo, también para la otra herramienta', lane(1, 'duo') == '-1' and share() == [9, None, 5, 10], share())
    clear(); pg.keyboard.press('Space'); pg.wait_for_timeout(500); r = ccs(); pg.keyboard.press('Space'); ok('Al escuchar, solo se mandan los elegidos aquí', [m[1:] for m in r] == [[8, 9], [44, 5], [50, 10]], r)
    E('window.__ctpl.A.sgMode({ dataset: { v: "solo" } })'); pg.wait_for_timeout(200)

    # ---------- Patrones ----------
    pg.click('.tabs-main button[data-v="patterns"]'); pg.click('[data-act="patMode"][data-v="drum"]'); pg.wait_for_timeout(150)
    ok('En Patrones, los mismos nombres', E("document.querySelector('[data-act=\"drumKit\"][data-lane=\"1\"] option[value=\"3\"]').textContent") == ('3 · Snare 1 · page 1' if EN else '3 · Caja 1 · página 1'))
    ok('Sin errores de JavaScript', not errors, errors[:3]); b.close()
print(f'{sum(results)}/{len(results)} comprobaciones superadas'); sys.exit(0 if all(results) else 1)
