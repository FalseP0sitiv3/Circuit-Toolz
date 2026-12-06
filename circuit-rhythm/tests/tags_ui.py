"""v2.10: etiquetas sugeridas. Ficha (sugeridas con su porqué, añadir, descartar, «Añadir N», Alt+0, «Para Kick»),
etiquetas rápidas de su tipo, Reanalizar → Etiquetas sugeridas (abrir, descartar, añadir a todos) y el editor de
etiquetas por tipo en Carpetas y etiquetas.
Uso: python3 tests/tags_ui.py dist/Circuit_Rhythm_Sample_Library.html /tmp/crsl_fixture"""
import base64, os, sys, time
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from browser_test import MOCK, wait_idle

HTML = os.path.abspath(sys.argv[1]); FIX = sys.argv[2]
EN = '_EN' in HTML
checks = []
def ok(c, m): checks.append((bool(c), m)); print(('  ✓ ' if c else '  ✗ ') + m)
files = {}
root = os.path.join(FIX, 'Samples')
for d, _, fs in os.walk(root):
    for f in fs:
        p = os.path.join(d, f); files[os.path.relpath(p, root)] = base64.b64encode(open(p, 'rb').read()).decode()
errors = []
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
    sel = lambda name: J('(n) => { const { S } = window.__crsl; S.sel = S.samples.find((s) => s.name === n).id; S.libMode = "list"; S.view = "library"; window.__crsl.renderAll(); }', name)
    user = lambda: J('() => { const { S } = window.__crsl; const u = S.byId[S.sel].user; return { tags: u.tags || [], no: u.tagNo || [] }; }')

    # 1. ficha: sugeridas con su porqué, «Para Kick», añadir y descartar
    sel('Clap 909.wav'); time.sleep(0.3)
    sug = page.locator('#detail .osug [data-act="o-tag-add"]')
    vals = sug.evaluate_all('(b) => b.map((x) => x.dataset.v)')
    ok('909' in vals, f'«909» sugerida por el nombre ({vals})')
    t0 = page.locator('#detail .osug [data-act="o-tag-add"][data-v="909"]').get_attribute('title')
    ok(('name' if EN else 'nombre') in t0 and '909' in t0, f'con su porqué ({t0})')
    page.click('#detail .osug [data-act="o-tag-add"][data-v="909"]'); time.sleep(0.3)
    ok('909' in user()['tags'], 'pulsarla la añade')
    ok(page.locator('#detail .osug [data-act="o-tag-add"][data-v="909"]').count() == 0, 'y deja de sugerirse')
    sel('Kick Rumble 03.wav'); time.sleep(0.3); os.makedirs('/tmp/crsl_shots', exist_ok=True); page.screenshot(path=f'/tmp/crsl_shots/tags_card_{"en" if EN else "es"}.png')
    ok(page.locator('#detail .palg .lbl', has_text=('For Kick' if EN else 'Para Kick')).count() == 1, 'la paleta empieza por «Para Kick»')
    ok(page.locator('#detail .palg', has_text=('For Kick' if EN else 'Para Kick')).locator('[data-act="o-tag-tog"]').count() == 11, 'con las 11 de los bombos (v2.12: 8 + Limpio, Rumble y Caída de tono)')
    qt = J('() => window.__crsl.quickTags()')
    ok(qt[:5] == ['Con pegada', 'Sub', 'Click', 'Corto', 'Largo'], f'las rápidas empiezan por las de su tipo ({qt[:5]})')
    if page.locator('#detail .osug [data-act="o-tag-no"]').count():
        v = page.locator('#detail .osug [data-act="o-tag-no"]').first.get_attribute('data-v')
        page.locator('#detail .osug [data-act="o-tag-no"]').first.click(); time.sleep(0.3)
        ok(v in user()['no'] and page.locator(f'#detail .osug [data-act="o-tag-add"][data-v="{v}"]').count() == 0, f'✕ la descarta para ese sample ({v})')
    else: ok(False, 'el bombo tiene alguna sugerencia para descartar')

    # 2. Alt+0 añade las más seguras
    sel('Wide Pad.wav'); time.sleep(0.3)
    want = J('() => { const { S } = window.__crsl; return window.__crsl.sugTop(S.byId[S.sel]).map((x) => x.tag); }')
    page.locator('#detail').click(position={'x': 5, 'y': 5}); page.keyboard.press('Alt+Digit0'); time.sleep(0.4)
    got = user()['tags']
    ok(want and all(x in got for x in want), f'Alt+0 añade las más seguras ({want} → {got})')

    # 3. Reanalizar → Etiquetas sugeridas: abrir, descartar una, añadir a todos
    page.click('[data-act="o-mode"][data-v="rean"]'); time.sleep(0.5)
    sec = page.locator('.rean section', has_text=('Suggested tags' if EN else 'Etiquetas sugeridas'))
    ok(sec.count() == 1, 'Reanalizar tiene «Etiquetas sugeridas»')
    chips = sec.locator('[data-act="o-dt-open"]')
    ok(chips.count() >= 2, f'agrupadas por etiqueta ({chips.count()})')
    # la que más samples tiene
    tag = chips.first.get_attribute('data-v'); n0 = J('(t) => window.__crsl.tagPlan().find(([x]) => x === t)[1].ids.length', tag)
    chips.first.click(); time.sleep(0.3)
    rows = sec.locator('.otab tr'); sec.scroll_into_view_if_needed(); page.screenshot(path=f'/tmp/crsl_shots/tags_rean_{"en" if EN else "es"}.png')
    ok(rows.count() == n0, f'abrir «{tag}» lista sus {n0} samples con su porqué')
    if n0 >= 2:
        drop = rows.first.locator('[data-act="o-tag-no"]').get_attribute('data-id')
        rows.first.locator('[data-act="o-tag-no"]').click(); time.sleep(0.4)
        sec = page.locator('.rean section', has_text=('Suggested tags' if EN else 'Etiquetas sugeridas'))
        ok(sec.locator('.otab tr').count() == n0 - 1, 'descartar uno lo quita de la lista')
        sec.locator('[data-act="o-dt-add"]').click(); time.sleep(0.4)
        withtag = J('(t) => window.__crsl.S.samples.filter((s) => (s.user.tags || []).includes(t)).map((s) => s.id)', tag)
        ok(len(withtag) >= n0 - 1 and drop not in withtag, f'«Añadir a los N» la pone en todos menos el descartado ({len(withtag)})')
    else: ok(True, 'una sola: nada que descartar'); ok(True, '')

    # 4. Carpetas y etiquetas: etiquetas por tipo editables
    page.click('[data-act="o-mode"][data-v="tax"]'); time.sleep(0.4)
    box = page.locator('.palg:has(input.octnew[data-c="kick"])')
    ok(box.count() == 1, 'editor «Etiquetas por tipo de sample»')
    page.fill('input.octnew[data-c="kick"]', 'Industrial techno'); page.press('input.octnew[data-c="kick"]', 'Enter'); time.sleep(0.3)
    ok('Industrial techno' in J('() => window.__crsl.S.set.catTags.kick'), 'añadir una etiqueta a los bombos')
    page.click('[data-act="o-ct-del"][data-c="kick"][data-v="Click"]'); time.sleep(0.3)
    ok('Click' not in J('() => window.__crsl.S.set.catTags.kick'), 'quitar una')
    page.click('[data-act="o-ct-reset"][data-c="kick"]'); time.sleep(0.3)
    ok(not J('() => Array.isArray(window.__crsl.S.set.catTags?.kick)'), 'volver a las de fábrica')

    ok(not errors, 'sin errores en la consola' + ('' if not errors else ': ' + ' | '.join(errors[:3])))
    os.makedirs('/tmp/crsl_shots', exist_ok=True); page.screenshot(path=f'/tmp/crsl_shots/tags_{"en" if EN else "es"}.png')
    br.close()
bad = [m for c, m in checks if not c]
print(f'\n{len(checks) - len(bad)} correctas, {len(bad)} con fallo'); sys.exit(1 if bad else 0)
