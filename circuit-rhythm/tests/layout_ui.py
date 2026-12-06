"""v2.11: la distribución del pack a tu medida. Editor (partir de una distribución, cuántos slots, subcarpeta, añadir,
mover y quitar bloques, nunca más de 128, candidatos y tiempo estimado), guardar con nombre, aplicar (con o sin
recolocar), el selector «Distribución», recolocar desde el aviso, deshacer, los packs nuevos y el constructor.
Uso: python3 tests/layout_ui.py dist/Circuit_Rhythm_Sample_Library.html /tmp/crsl_fixture"""
import base64, os, sys, time
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from browser_test import MOCK, wait_idle

HTML = os.path.abspath(sys.argv[1]); FIX = sys.argv[2]
EN = '_EN' in HTML
L = 'en' if EN else 'es'
checks = []
def ok(c, m): checks.append((bool(c), m)); print(('  ✓ ' if c else '  ✗ ') + m)
files = {}
root = os.path.join(FIX, 'Samples')
for d, _, fs in os.walk(root):
    for f in fs:
        p = os.path.join(d, f); files[os.path.relpath(p, root)] = base64.b64encode(open(p, 'rb').read()).decode()
errors = []
os.makedirs('/tmp/crsl_shots', exist_ok=True)
with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
    ctx = br.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True); ctx.add_init_script(MOCK)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
    page.goto('file://' + HTML); page.wait_for_selector('.tab')
    page.evaluate('([f]) => window.__pickQueue.push(window.__mkFS("Samples", f))', [files])
    page.click('[data-act="link"] >> nth=0'); time.sleep(0.5); wait_idle(page, 120)
    J = lambda js, *a: page.evaluate(js, *a)
    pack = lambda: J('() => { const p = window.__crsl.S.pack; return { layout: p.layout, blocks: p.blocks || null, tpl: p.tpl || null, slots: p.slots, names: p.names }; }')
    blocks = lambda: J('() => window.__crsl.S.pack.blocks')
    # un nombre de sample por id
    names = J('() => Object.fromEntries(window.__crsl.S.samples.map((s) => [s.id, s.name]))')
    cat = lambda id: J('(id) => window.__crsl.clsOf(window.__crsl.S.byId[id]).cat', id)

    # 1. un pack nuevo y el editor
    J('() => window.__crsl.S.view = "packs"'); page.click('.tab[data-view="packs"]'); time.sleep(0.3)
    page.click('[data-act="pack-new"]'); time.sleep(0.4)
    ok(pack()['layout'] == 'instrument', 'un pack nuevo empieza con «Una página por instrumento»')
    ok(page.locator('[data-act="pack-layout-edit"]').count() == 1, 'botón «✎ Personalizar» junto a la distribución')
    page.click('[data-act="pack-layout-edit"]'); time.sleep(0.4)
    box = page.locator('#modal .box.wide')
    ok(box.count() == 1 and box.locator('.lyb').count() == 10, f'el editor parte de sus 10 bloques ({box.locator(".lyb").count()})')
    ok(box.locator('.lycells i').count() == 128 and box.locator('.lycells i.free').count() == 0, 'vista de las 8 páginas con los 128 pads, sin libres')
    meta0 = box.locator('.lyb').nth(0).locator('.lymeta').inner_text()
    ok(('Slots 1–16' in meta0) and (('page 1, pads 1–16' if EN else 'página 1, pads 1–16') in meta0), f'cada bloque dice dónde cae ({meta0.strip()})')

    # 2. 8 kicks: los demás bloques suben y quedan 8 libres
    box.locator('.lyb').nth(0).locator('[data-act="ly-q"][data-v="8"]').click(); time.sleep(0.3)
    box = page.locator('#modal .box.wide')
    ok('Slots 1–8' in box.locator('.lyb').nth(0).locator('.lymeta').inner_text() and 'Slots 9–24' in box.locator('.lyb').nth(1).locator('.lymeta').inner_text(), '8 kicks: el siguiente bloque empieza en el 9')
    ok(box.locator('.lycells i.free').count() == 8, '8 pads libres al final')
    ok(('8 free' if EN else '8 libres') in box.locator('.lysum').inner_text(), 'el resumen cuenta los libres')
    # + no pasa de 128
    box.locator('.lyb').nth(0).locator('[data-act="ly-q"][data-v="32"]').click(); time.sleep(0.3)
    box = page.locator('#modal .box.wide')
    tot = J('() => 0')
    v0 = box.locator('.lyb').nth(0).locator('input[data-lyb="n"]').input_value()
    ok(v0 == '16', f'32 kicks no caben con lo demás: se queda en lo que queda libre ({v0})')
    box.locator('.lyb').nth(0).locator('[data-act="ly-q"][data-v="8"]').click(); time.sleep(0.3)

    # 3. un bloque nuevo: Drum loop › Tops (los loops de percusión de esta colección de prueba)
    box = page.locator('#modal .box.wide')
    box.locator('[data-act="ly-add"]').click(); time.sleep(0.3)
    box = page.locator('#modal .box.wide')
    nb = box.locator('.lyb').count(); last = box.locator('.lyb').nth(nb - 1)
    ok(nb == 11, 'añadir bloque')
    last.locator('select[data-lyb="pick"]').select_option('dloop'); time.sleep(0.3)
    last = page.locator('#modal .lyb').nth(nb - 1)
    subs = last.locator('select[data-lyb="sub"] option').evaluate_all('(o) => o.map((x) => x.value)')
    ok('perc' in subs and 'top' in subs, f'con una sola categoría, se puede elegir subcarpeta ({subs})')
    top_id = J('() => window.__crsl.S.samples.find((s) => s.name.startsWith("Top Loop")).id')
    top_sub = J('(id) => window.__crsl.packSubOf(window.__crsl.S.byId[id])', top_id)
    want = top_sub if top_sub in subs else 'top'
    last.locator('select[data-lyb="sub"]').select_option(want); time.sleep(0.3)
    last = page.locator('#modal .lyb').nth(nb - 1)
    meta = last.locator('.lymeta').inner_text()
    ok(('1 candidate' if EN else '1 candidato') in meta and '≈' in meta, f'«Drum loop › {want}»: sus candidatos y su tiempo ({meta.strip()})')
    ok(J('() => document.querySelector("#modal .lyb:last-of-type input[data-lyb=n]").value') == '8', 'el bloque nuevo ocupa lo que quedaba libre (8)')
    ok(page.locator('#modal [data-act="ly-add"]').is_disabled(), 'sin slots libres no se pueden añadir más bloques')
    # mover y quitar
    page.locator('#modal .lyb').nth(nb - 1).locator('[data-act="ly-mv"][data-d="-1"]').click(); time.sleep(0.3)
    ok(page.locator('#modal .lyb').nth(nb - 2).locator('select[data-lyb="sub"]').count() == 1, 'subir un bloque')
    page.locator('#modal .lyb').nth(nb - 2).locator('[data-act="ly-mv"][data-d="1"]').click(); time.sleep(0.3)
    page.screenshot(path=f'/tmp/crsl_shots/layout_editor_{L}.png')

    # 4. guardar con nombre
    page.fill('#ly-name', 'Más loops'); page.click('[data-act="ly-save"]'); time.sleep(0.3)
    lay = J('() => window.__crsl.S.set.layouts')
    ok(len(lay) == 1 and lay[0]['name'] == 'Más loops' and lay[0]['blocks'][0]['n'] == 8 and lay[0]['blocks'][-1]['sub'] == want, 'guardar como distribución')
    ok(page.locator('#modal [data-act="ly-deltpl"]').count() == 1, 'ya guardada: «Guardar cambios» y «Borrar»')

    # 5. aplicar al pack (vacío)
    page.click('[data-act="ly-apply"]'); time.sleep(0.5)
    p = pack()
    ok(p['layout'] == 'custom' and p['tpl'] == lay[0]['id'] and len(p['blocks']) == 11, 'aplicada: el pack la lleva con su nombre')
    ok(page.locator('#modal.on').count() == 0, 'el editor se cierra')
    sel = page.locator('#packlayout')
    ok(sel.locator('option:checked').inner_text() == 'Más loops', 'el selector dice «Más loops»')
    ok(page.locator('#packlayout optgroup').count() == 1, 'en «Tus distribuciones»')
    pn = page.locator('.page').nth(0).locator('.ph').text_content()
    ok('Kick' in pn and ('Snare' in pn or 'Clap' in pn), f'cada página dice qué lleva ({pn.strip()})')
    pad9 = page.locator('.pad[data-i="8"] .pn').inner_text()
    ok('Clap' in pad9, f'el pad 9 vacío es ya de claps ({pad9})')
    ok('›' in page.locator('.pad[data-i="120"] .pn').inner_text(), 'los últimos 8, del bloque con subcarpeta')

    # 6. rellenar el pack: lo hace con esta distribución
    page.click('[data-act="autobuild"]'); time.sleep(0.6)
    p = pack(); s = p['slots']
    kicks = [i for i, x in enumerate(s) if x and cat(x) == 'kick']
    ok(kicks and all(i < 8 for i in kicks), f'los kicks solo en 1–8 ({kicks})')
    ok(s[120] == top_id or top_id in s[120:128], 'el loop va a su bloque (Drum loop › subcarpeta)')
    page.screenshot(path=f'/tmp/crsl_shots/layout_pack_{L}.png')

    # 7. el selector: «Una página por instrumento» avisa y recoloca
    page.select_option('#packlayout', 'instrument'); time.sleep(0.5)
    ok(pack()['layout'] == 'instrument', 'volver a una de siempre')
    off = J('() => window.__crsl.offRole(window.__crsl.S.pack)')
    btn = page.locator('#toast [data-act="pack-relayout"]')
    ok(off > 0 and btn.count() >= 1, f'avisa de los {off} que quedan fuera de lo suyo, con «Recolocar»')
    before = [x for x in pack()['slots'] if x]
    btn.first.click(); time.sleep(0.5)
    p = pack(); after = [x for x in p['slots'] if x]
    ok(sorted(before) == sorted(after), 'recolocar no quita ningún sample')
    ok(J('() => window.__crsl.offRole(window.__crsl.S.pack)') < off, 'y quedan menos fuera de lo suyo')
    ok(all(p['names'][i] for i, x in enumerate(p['slots']) if x), 'cada sample se lleva su nombre')
    # deshacer: vuelve la distribución y los sitios
    page.click('[data-act="pack-undo"] >> nth=0'); time.sleep(0.4)
    ok(pack()['layout'] == 'instrument' and sorted(x for x in pack()['slots'] if x) == sorted(before), 'deshacer el recolocado')
    page.click('[data-act="pack-undo"] >> nth=0'); time.sleep(0.4)
    ok(pack()['layout'] == 'custom' and pack()['tpl'] == lay[0]['id'], 'deshacer el cambio de distribución')

    # 8. aplicar recolocando desde el editor: 4 kicks
    page.click('[data-act="pack-layout-edit"]'); time.sleep(0.4)
    ok(page.locator('#ly-name').input_value() == 'Más loops', 'el editor abre la suya, con su nombre')
    page.locator('#modal .lyb').nth(0).locator('[data-act="ly-q"][data-v="4"]').click(); time.sleep(0.3)
    ok(page.locator('#ly-move').is_checked(), '«Recolocar» marcado (no hay proyectos importados)')
    nk = len(kicks)
    page.click('[data-act="ly-apply"]'); time.sleep(0.5)
    p = pack(); s = p['slots']
    ok(p['layout'] == 'custom' and p['tpl'] is None and p['blocks'][0]['n'] == 4, 'cambiada: ya no es «Más loops» sino a tu medida')
    ok(page.locator('#packlayout option:checked').inner_text() == ('Custom' if EN else 'A tu medida'), 'el selector dice «A tu medida»')
    k2 = [i for i, x in enumerate(s) if x and cat(x) == 'kick']
    ok(len(k2) == nk and sum(1 for i in k2 if i < 4) == min(4, nk), f'los kicks: {min(4, nk)} en sus 4 slots y el resto a los libres ({k2})')

    # 9. packs nuevos con la última distribución; una guardada desde el selector
    page.click('[data-act="pack-new"]'); time.sleep(0.4)
    ok(pack()['layout'] == 'custom' and pack()['blocks'][0]['n'] == 4, 'un pack nuevo usa la última a tu medida')
    page.select_option('#packlayout', lay[0]['id']); time.sleep(0.4)
    ok(pack()['tpl'] == lay[0]['id'] and pack()['blocks'][0]['n'] == 8, 'elegir «Más loops» en el selector')
    page.click('[data-act="pack-new"]'); time.sleep(0.4)
    ok(pack()['tpl'] == lay[0]['id'], 'y el siguiente pack nuevo la usa')

    # 10. borrar la guardada: los packs la conservan
    page.click('[data-act="pack-layout-edit"]'); time.sleep(0.4)
    page.click('[data-act="ly-deltpl"]'); time.sleep(0.3)
    ok(J('() => (window.__crsl.S.set.layouts || []).length') == 0, 'borrar la distribución guardada')
    page.click('[data-act="modal-close"]'); time.sleep(0.3)
    ok(pack()['layout'] == 'custom' and pack()['blocks'][0]['n'] == 8 and pack()['tpl'] is None, 'el pack conserva sus bloques')
    # partir de cero y de una de siempre
    page.click('[data-act="pack-layout-edit"]'); time.sleep(0.4)
    page.select_option('#ly-from', '__empty'); time.sleep(0.3)
    ok(page.locator('#modal .lyb').count() == 0 and page.locator('#modal .lycells i.free').count() == 128, 'vacía: todo libre')
    page.select_option('#ly-from', 'novation'); time.sleep(0.3)
    ok(page.locator('#modal .lyb').count() == 39, 'como el pack de fábrica: sus 39 bloques')
    page.click('[data-act="ly-apply"]'); time.sleep(0.4)
    ok(pack()['layout'] == 'novation' and pack()['blocks'] is None, 'si coincide con una de siempre, se guarda como esa')

    # 11. recargar: todo sigue
    page.reload(); page.wait_for_selector('.tab'); time.sleep(1.0)
    ok(J('() => window.__crsl.S.packs.filter((p) => p.layout === "custom").length') >= 2, 'tras recargar, los packs a tu medida siguen')
    ok(not errors, 'sin errores en la consola' + ('' if not errors else ': ' + ' | '.join(errors[:3])))
    br.close()
bad = [m for c, m in checks if not c]
print(f'\n{len(checks) - len(bad)} correctas, {len(bad)} con fallo'); sys.exit(1 if bad else 0)
