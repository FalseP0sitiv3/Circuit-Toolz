# v4.1 · Movimiento del filtro y las macros, probabilidad por paso, la canción a dúo con el motor nuevo (tipos, ideas,
# estructura, deshacer, guardar) y los proyectos de los packs en la copia. Con las DOS Circuits simuladas y datos SINTÉTICOS.
# Uso: python3 tests/move_ui.py [html de dist/]
import os
_src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'duo_ui.py')).read()
exec(_src.split('with sync_playwright() as p:')[0].replace('8795', '8796'))
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    ctx = br.new_context(viewport={'width': 1600, 'height': 1100}, accept_downloads=True); ctx.add_init_script(FAKE)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    E = pg.evaluate; L = 'window.__ctpl.lib'; S = 'window.__ctpl.S'; D = 'window.__ctpl.duo'; Z = 'window.__ctpl.solo'
    pg.goto(BASE + 'circuit-tracks/dist/' + FILE); pg.wait_for_selector('.top .brand')
    def view(v): pg.click(f'.tabs-main button[data-v="{v}"]'); pg.wait_for_timeout(250)
    view('banks')
    with pg.expect_file_chooser() as fc: pg.click('[data-act="ctpOpen"]')
    fc.value.set_files(PACK); pg.wait_for_selector('.modal .statgrid', timeout=30000); pg.locator('.modal .mfoot .btn').last.click(); pg.wait_for_timeout(250)
    view('device'); pg.click('button[data-act="midiConnect"]'); pg.wait_for_timeout(400)
    cc = lambda who, st, num: [m[2] for m, _ in E(f'window.{who}') if m[0] == st and m[1] == num]
    def play_sec(sec_sel, ms=900): pg.click(sec_sel); pg.wait_for_timeout(ms)

    # ---------- movimiento en la canción de Circuit Tracks ----------
    view('songs'); pg.click('[data-act="sgKind"][data-v="melodic"]'); pg.wait_for_timeout(150)
    ok('Movimiento: filtro general y de los synths, con su cantidad y la macro de cada synth', pg.locator('[data-act="sgSet"][data-k^="mv"]').count() == 5)
    ok('El recorrido del filtro se ve sobre la energía', pg.locator('#sgTl .sg-curve .mv').count() == 1)
    secs = E(f"{Z}.cur().tl.sections.map((x) => [x.id, x.start, x.bars])"); at = {x[0]: i for i, x in enumerate(secs)}
    E('window.__trSent.length = 0'); pg.locator('#sgTl [data-act="sgdSec"]').nth(at['break']).click(); pg.wait_for_timeout(1500)
    br_ = cc('__trSent', 0xBF, 74); ok('En el break: el filtro general (canal 16, CC 74) empieza cerrado', br_ and br_[0] < 60, br_[:4])
    E('window.__trSent.length = 0'); pg.keyboard.press('Space'); pg.wait_for_timeout(200)
    ok('Al parar, el filtro general vuelve a abrirse (64)', cc('__trSent', 0xBF, 74)[-1:] == [64])
    pg.select_option('[data-act="sgSet"][data-k="mvk0"]', '2'); pg.wait_for_timeout(100)
    E('window.__trSent.length = 0'); pg.locator('#sgTl [data-act="sgdSec"]').nth(at['build']).click(); pg.wait_for_timeout(1500)
    m3 = cc('__trSent', 0xB0, 82); up = cc('__trSent', 0xBF, 74)
    ok('En la subida: el filtro quita graves (> 64) y la macro 3 de Synth 1 se mueve (CC 82)', up and max(up) > 64 and len(m3) > 1, (up[:4], m3[:4]))
    pg.click('[data-act="sgSet"][data-k="mvmaster"]'); pg.wait_for_timeout(200)
    ok('Quitarlo mientras suena lo deja abierto al momento', cc('__trSent', 0xBF, 74)[-1] == 64 and pg.locator('#sgTl .sg-curve .mv').count() == 0)
    pg.keyboard.press('Space'); pg.keyboard.press('Control+z'); pg.wait_for_timeout(150)
    ok('Ctrl+Z lo vuelve a poner', E(f"{S}.song.move?.master ?? true") is True and pg.locator('#sgTl .sg-curve .mv').count() == 1)
    with pg.expect_download() as d: pg.click('button[data-act="sgMidi"]')
    data = open(d.value.path(), 'rb').read(); ok('El .mid lleva el movimiento (CC 74 en el canal 16 y CC 82)', data.count(bytes([0xBF, 74])) > 5 and data.count(bytes([0xB0, 82])) > 5)

    # ---------- probabilidad por paso ----------
    view('patterns')
    pg.click('[data-act="patMode"][data-v="drum"]'); pg.wait_for_timeout(250)
    hits = pg.locator('.pg-hit').count()
    if hits:
        box = pg.locator('.pg-hit').first.bounding_box(); x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
        seen = []
        for _ in range(4):
            pg.keyboard.down('Control'); pg.mouse.click(x, y); pg.keyboard.up('Control'); pg.wait_for_timeout(120); seen.append(pg.locator('.pg-hit').first.get_attribute('class'))
        ok('Ctrl+clic en un golpe: 75, 50, 25 % y vuelta a siempre', [('pr5' in s, 'pr3' in s, 'pr1' in s) for s in seen] == [(True, False, False), (False, True, False), (False, False, True), (False, False, False)], seen)
    else: ok('Ctrl+clic en un golpe de batería', False, 'no se ve la batería')

    # ---------- las dos Circuits con el motor nuevo ----------
    view('songs'); pg.click('[data-act="sgMode"][data-v="duo"]'); pg.wait_for_selector('#duoTl')
    st = lambda k: E(f"{D}.st().{k}")
    ok('Dúo: 13 tipos, 12 estructuras, ideas y editor', pg.locator('[data-act="duoKind"]').count() == 13 and pg.locator('.sg-strat').count() == 12 and pg.locator('[data-act="duoIdea"]').count() >= 4, (pg.locator('.sg-strat').count(), pg.locator('[data-act="duoIdea"]').count()))
    pg.click('[data-act="duoKind"][data-v="acid"]'); pg.wait_for_timeout(200)
    ok('Tipo Acid: su tempo y su bajo', st('tempo') == 132 and E(f"{D}.cur().fam.figs").__len__() >= 3, st('tempo'))
    code = E(f"JSON.stringify({D}.cur().fam.lanes)"); pg.locator('[data-act="duoIdea"]').nth(2).click(); pg.wait_for_timeout(700)
    ok('Una idea entra en la canción y suena en las dos', E(f"JSON.stringify({D}.cur().fam.lanes)") != code and E(f"{D}.T.playing") == 'notes' and len(E('window.__rhSent')) > 0)
    pg.keyboard.press('Space'); pg.keyboard.press('Control+z'); pg.wait_for_timeout(200)
    ok('Ctrl+Z vuelve a la de antes', E(f"JSON.stringify({D}.cur().fam.lanes)") == code)
    if not pg.locator('.sg-ed').count(): pg.click('[data-act="sgEdit"]'); pg.wait_for_timeout(150)
    n0 = E(f"{D}.cur().plan.sections.length"); pg.locator('[data-act="sgSecDup"]').first.click(); pg.wait_for_timeout(200)
    ok('Editar la estructura: duplicar una sección', E(f"{D}.cur().plan.sections.length") == n0 + 1 and E(f"{D}.cur().plan.scenes.length") <= 16)
    E('window.__trSent.length = 0; window.__rhSent.length = 0'); ids = E(f"{D}.cur().plan.sections.map((x) => x.id)"); k = next(i for i, x in enumerate(ids) if x in ('break', 'break2', 'calm', 'down', 'build', 'tension'))
    pg.locator('#duoTl [data-act="duoSec"]').nth(k).click(); pg.wait_for_timeout(1500)
    a, b = cc('__trSent', 0xBF, 74), cc('__rhSent', 0xBF, 79)
    ok('El filtro general se mueve igual en las dos (CC 74 en Circuit Tracks, CC 79 en Circuit Rhythm)', a and b and a[:5] == b[:5] and any(v != 64 for v in a), (a[:5], b[:5]))
    E('window.__trSent.length = 0; window.__rhSent.length = 0'); pg.keyboard.press('Space'); pg.wait_for_timeout(200)
    ok('Al parar, abiertos los dos', cc('__trSent', 0xBF, 74)[-1:] == [64] and cc('__rhSent', 0xBF, 79)[-1:] == [64])
    pg.click('button[data-act="sgSongSave"]'); pg.wait_for_selector('.modal'); pg.fill('.modal input.field', 'A dúo'); pg.locator('.modal .mfoot .btn.primary').last.click(); pg.wait_for_timeout(300)
    now = E(f"JSON.stringify({D}.cur().plan.sections)"); pg.click('[data-act="duoKind"][data-v="house"]'); pg.wait_for_timeout(200)
    pg.locator('[data-act="sgSongOpen"]').first.click(); pg.wait_for_timeout(300)
    ok('Mis canciones: guardarla y volver a ella', E(f"{L}.settings.songs[0].name") == 'A dúo' and E(f"JSON.stringify({D}.cur().plan.sections)") == now and st('kind') == 'acid')
    pg.click('[data-act="sgMode"][data-v="solo"]'); pg.wait_for_timeout(200)
    ok('Cada vista lista sus canciones', pg.locator('[data-act="sgSongOpen"]').count() == 0)

    # ---------- los proyectos en la copia ----------
    pg.click('[data-act="sgMode"][data-v="solo"]'); pg.wait_for_timeout(200)
    pg.locator('button[data-act="sgToPack"]').click(); pg.wait_for_timeout(600)
    b0 = E(f"(() => {{ const b = {L}.banks.find((x) => x.kit?.projects); const i = {L}.ctpInfo(b); return [b.id, i.projects, !!i.sk]; }})()")
    view('data'); ok('Datos: incluir los samples es opcional', pg.locator('[data-k="bkSamples"]').count() == 1 and not pg.is_checked('[data-k="bkSamples"]'))
    with pg.expect_download() as d: pg.locator('button[data-act="backup"]').last.click()
    path = os.path.join(tmp, 'copia.json'); d.value.save_as(path); js = json.load(open(path))
    ok('La copia lleva el proyecto del pack, sin samples', len(js.get('kits', [])) >= 1 and any('p' in k for x in js['kits'] for k in x['data']) and not any(k[0] == 's' for x in js['kits'] for k in x['data']))
    c2 = br.new_context(viewport={'width': 1500, 'height': 1000}); p2 = c2.new_page(); p2.on('pageerror', lambda e: errors.append(str(e)))
    p2.goto(BASE + 'circuit-tracks/dist/' + FILE); p2.wait_for_selector('.top .brand'); p2.click('.tabs-main button[data-v="data"]')
    with p2.expect_file_chooser() as fc: p2.click('button[data-act="import"]')
    fc.value.set_files(path); p2.wait_for_selector('.modal'); p2.locator('.modal .mfoot .btn.primary').last.click(); p2.wait_for_timeout(1500)
    b1 = p2.evaluate(f"(() => {{ const b = {L}.banks.find((x) => x.id === '{b0[0]}'); const i = {L}.ctpInfo(b); return [b.id, i.projects, i.missing.projects, i.missing.samples]; }})()")
    ok('En otro navegador: el pack vuelve con sus proyectos y avisa de los samples', b1[1] == b0[1] and b1[2] is False and b1[3] is b0[2], (b0, b1))
    ok('Sin errores de JavaScript', not errors, errors[:3])
    br.close()
print(f'\n{sum(res)}/{len(res)} correctas'); sys.exit(0 if all(res) else 1)
