"""v2.13: lo que suena en cada pad. Slices de un sample solo en un pad (elegirlas con los números, con el orden o
sobre la onda; golpe o para repetir; dividir en otro número), escuchar el pad, repartir en pads seguidos, el mismo
sample en varios pads, mover e intercambiar pads con sus slices, deshacer, recolocar, exportar WAV + CSV con lo que
suena en cada pad y que el sample de la biblioteca no cambia.
Uso: python3 tests/padcut_ui.py dist/Circuit_Rhythm_Sample_Library.html /tmp/crsl_fixture"""
import base64, io, os, sys, time, wave, zipfile, csv
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from browser_test import MOCK, wait_idle

HTML = os.path.abspath(sys.argv[1]); FIX = sys.argv[2]
EN = '_EN' in HTML
L = lambda es, en: en if EN else es
checks = []
def ok(c, m): checks.append((bool(c), m)); print(('  ✓ ' if c else '  ✗ ') + m)
files = {}
root = os.path.join(FIX, 'Samples')
for d, _, fs in os.walk(root):
    for f in fs:
        p = os.path.join(d, f); files[os.path.relpath(p, root)] = base64.b64encode(open(p, 'rb').read()).decode()
errors = []
DL = '/tmp/crsl_dl_padcut'; os.makedirs(DL, exist_ok=True)
SHOTS = '/tmp/crsl_shots'; os.makedirs(SHOTS, exist_ok=True); LG = 'en' if EN else 'es'
with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
    ctx = br.new_context(viewport={'width': 1440, 'height': 1100}, accept_downloads=True); ctx.add_init_script(MOCK)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
    page.goto('file://' + HTML); page.wait_for_selector('.tab')
    page.evaluate('([f]) => window.__pickQueue.push(window.__mkFS("Samples", f))', [files])
    page.click('[data-act="link"] >> nth=0'); time.sleep(0.5); wait_idle(page, 120)
    J = lambda js, *a: page.evaluate(js, *a)
    cut = lambda i: J('(i) => { const c = window.__crsl.pad.cutOf(window.__crsl.S.pack, i); return c ? c.sel.join(" ") + "/" + c.n + " " + c.end : null; }', i)
    secs = lambda i: J('(i) => window.__crsl.pad.slotSecondsOf(window.__crsl.S.pack, i)', i)
    loop = J('() => window.__crsl.S.samples.find((s) => s.name.startsWith("Top Loop")).id')
    whole = J('(id) => window.__crsl.sampleSeconds(window.__crsl.S.byId[id])', loop)
    J('async () => { await window.__crsl.newPack(); }')
    page.click('.tab[data-view="packs"]'); time.sleep(0.3)
    J('async (id) => { await window.__crsl.place(32, id); }', loop); time.sleep(0.3)
    page.locator('.pad[data-i="32"]').click(); time.sleep(0.3)

    # 1. el panel: entero por defecto
    pc = page.locator('.padcut')
    ok(pc.count() == 1 and L('Qué suena en este pad', 'What plays on this pad') in pc.text_content(), 'el pad tiene «Qué suena en este pad»')
    ok(page.locator('.padcut [data-act="pc-whole"].on').count() == 1 and page.locator('#padwave').count() == 1, 'entero, con su onda')

    # 2. slices: elegir con los números
    page.click('[data-act="pc-slices"]'); time.sleep(0.3)
    ok(page.locator('.padcut [data-act="pc-chip"]').count() == 8 and cut(32) is None, 'Slices: 8 para elegir, sin cambiar nada todavía')
    page.click('.padcut [data-act="pc-chip"][data-k="2"]'); time.sleep(0.3)
    ok(cut(32) == '2/8 fade', f'la slice 3 de 8, golpe ({cut(32)})')
    ok(abs(secs(32) - whole / 8) < 0.002 and '3/8' in page.locator('.pad[data-i="32"] .pcut').text_content(), f'el pad dura 1/8 ({secs(32):.3f} s de {whole:.3f}) y lo enseña ✂3/8')
    tot = J('() => window.__crsl.budget(window.__crsl.S.pack, window.__crsl.S.byId).total')
    ok(abs(tot - whole / 8) < 0.002, f'el tiempo del pack cuenta solo esa slice ({tot:.3f} s)')
    page.screenshot(path=f'{SHOTS}/padcut_{LG}.png')

    # 3. orden a mano, para repetir, la onda y dividir en otro número
    page.fill('.padcut input[data-pc="txt"]', '4 3'); page.locator('.padcut input[data-pc="txt"]').press('Tab'); time.sleep(0.3)
    ok(cut(32) == '3 2/8 loop', f'orden a mano «4 3»; con un cuarto del loop, para repetir ({cut(32)})')
    page.click('.padcut [data-act="pc-end"][data-v="fade"]'); time.sleep(0.3)
    ok(cut(32).endswith('fade'), 'golpe, elegido a mano')
    box = page.locator('#padwave').bounding_box()
    rz = J('(id) => { const s = window.__crsl.S.byId[id]; const a = s.analysis; return [a.dur, (a.leadMs || 0) / 1000]; }', loop)
    # clic en la slice 7 (zona = el loop entero, sin recorte)
    page.mouse.click(box['x'] + box['width'] * (6.5 / 8), box['y'] + box['height'] / 2); time.sleep(0.3)
    ok(cut(32) == '2 3 6/8 fade', f'clic en la onda: añade la slice 7 y sigue en golpe, como lo elegiste ({cut(32)})')
    page.select_option('.padcut select[data-pc="n"]', '4'); time.sleep(0.3)
    ok(cut(32) == '1/4 fade', f'dividir en 4: la parte donde estaba ({cut(32)})')
    page.click('.padcut [data-act="pc-play"]'); time.sleep(0.4)
    ok(J('() => window.__crsl.Player.playing && window.__crsl.Player.key.startsWith("pad|")'), 'Escuchar el pad')
    n48 = J('async () => (await window.__crsl.pad.slotRenderedOf(window.__crsl.S.pack, 32)).data.length')
    ok(abs(n48 - whole / 4 * 48000) < 4, f'lo que suena dura 1/4 ({n48} muestras)')
    J('() => window.__crsl.Player.stop()')

    # 4. repartir en pads seguidos; el mismo sample en varios pads
    page.select_option('.padcut select[data-pc="n"]', '4'); time.sleep(0.2)
    page.click('.padcut [data-act="pc-spread"]'); time.sleep(0.4)
    ok([cut(i) for i in range(32, 36)] == ['0/4 loop', '1/4 loop', '2/4 loop', '3/4 loop'], f'repartir en 4 pads: {[cut(i) for i in range(32, 36)]}')
    names = J('() => window.__crsl.S.pack.names.slice(32, 36)')
    ok(all(n.endswith(' ' + str(k + 1)) for k, n in enumerate(names)), f'nombres con su número ({names})')
    J('async (id) => { await window.__crsl.place(50, id); }', loop); time.sleep(0.3)
    ok(J('(id) => window.__crsl.S.pack.slots.filter((x) => x === id).length', loop) == 5 and cut(50) is None and cut(33) == '1/4 loop', 'ponerlo otra vez lo añade entero, sin mover los pads con slices')

    # 5. mover, intercambiar, deshacer, vaciar y recolocar con sus slices
    J('async () => { await window.__crsl.pad.swapSlots(33, 40); }'); time.sleep(0.2)
    ok(cut(40) == '1/4 loop' and cut(33) is None, 'intercambiar: las slices van con su pad')
    J('async () => { await window.__crsl.pad.undoPack(); }'); time.sleep(0.2)
    ok(cut(33) == '1/4 loop' and cut(40) is None, 'Ctrl+Z las devuelve')
    J('async () => { const c = window.__crsl, p = c.S.pack; const r = c.pad.relayoutPack(p); await c.savePack(p); }'); time.sleep(0.2)
    cuts = J('() => window.__crsl.S.pack.slots.map((x, i) => [i, window.__crsl.pad.cutOf(window.__crsl.S.pack, i)]).filter(([, c]) => c).map(([i, c]) => c.sel[0])')
    ok(sorted(cuts) == [0, 1, 2, 3], f'recolocar: cada pad con sus slices ({cuts})')
    i0 = J('() => window.__crsl.S.pack.slots.findIndex((x, i) => window.__crsl.pad.cutOf(window.__crsl.S.pack, i))')
    J('async (i) => { await window.__crsl.pad.clearSlot(i); }', i0); time.sleep(0.2)
    ok(cut(i0) is None and J('(i) => !window.__crsl.S.pack.slots[i]', i0), 'vaciar el pad')
    J('async () => { await window.__crsl.pad.undoPack(); }'); time.sleep(0.2)

    # 6. exportar: cada pad con lo que suena, y el CSV lo dice
    page.click('.tab[data-view="packs"]'); time.sleep(0.3)
    with page.expect_download(timeout=60000) as d:
        page.click('[data-act="exp-wav"]')
    pz = os.path.join(DL, d.value.suggested_filename); d.value.save_as(pz)
    z = zipfile.ZipFile(pz); csvn = [n for n in z.namelist() if n.endswith('pack.csv')][0]
    rows = list(csv.reader(io.StringIO(z.read(csvn).decode())))
    ok(rows[0][-1] == 'slices' and sum(1 for r in rows[1:] if r[-1].endswith('/4')) == 4, 'CSV con la columna «slices»')
    lens = []
    for r in rows[1:]:
        nm = [n for n in z.namelist() if n.endswith('.wav') and n.split('/')[-1].startswith(str(r[0]).zfill(3) + ' ')]
        if not nm: continue
        w = wave.open(io.BytesIO(z.read(nm[0]))); lens.append((r[-1], w.getnframes() / w.getframerate()))
    quarter = [d for s, d in lens if s.endswith('/4')]; full = [d for s, d in lens if not s]
    ok(len(quarter) == 4 and all(abs(d - whole / 4) < 0.003 for d in quarter) and full and abs(full[0] - whole) < 0.003, f'los WAV duran lo de su pad ({[round(d, 3) for _, d in lens]})')

    # 7. el sample de la biblioteca no cambia; «Entero» quita las slices
    ok(not J('(id) => window.__crsl.S.byId[id].recipe?.keep', loop) and abs(J('(id) => window.__crsl.sampleSeconds(window.__crsl.S.byId[id])', loop) - whole) < 1e-9, 'el sample de la biblioteca sigue entero')
    i1 = J('() => window.__crsl.S.pack.slots.findIndex((x, i) => window.__crsl.pad.cutOf(window.__crsl.S.pack, i))')
    page.locator(f'.pad[data-i="{i1}"]').click(); time.sleep(0.3)
    page.click('.padcut [data-act="pc-whole"]'); time.sleep(0.3)
    ok(cut(i1) is None and abs(secs(i1) - whole) < 1e-9, '«Entero» vuelve a poner el sample entero en el pad')
    J('() => window.__crsl.renderAll()'); time.sleep(0.2)
    ok(not errors, 'sin errores en la consola' + ('' if not errors else ': ' + ' | '.join(errors[:3])))
    br.close()
bad = [m for c, m in checks if not c]
print(f'\n{len(checks) - len(bad)} correctas, {len(bad)} con fallo'); sys.exit(1 if bad else 0)
