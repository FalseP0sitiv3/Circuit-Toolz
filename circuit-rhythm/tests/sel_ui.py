"""v2.12: varios samples a la vez y etiquetas en bloque. Seleccionar (pie, Ctrl+A, Ctrl+clic, Mayús+clic, Esc),
valorar y favoritos en bloque, sugeridas en bloque (marcar, quitar un sample, aplicar, deshacer), regenerar (quitar
las automáticas que ya no se sugieren, revisar las de antes de la 2.12, volver a medir), aceptar las propuestas, al
pack, tipo, eliminar y deshacer, Reanalizar → Aplicar en bloque, Ctrl K y la ayuda de atajos.
Uso: python3 tests/sel_ui.py dist/Circuit_Rhythm_Sample_Library.html /tmp/crsl_fixture"""
import base64, os, sys, time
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
SHOTS = '/tmp/crsl_shots'; os.makedirs(SHOTS, exist_ok=True); LG = 'en' if EN else 'es'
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
    clear_toasts = lambda: J("() => document.querySelectorAll('.toast').forEach((t) => t.remove())")
    n_sel = lambda: J('() => window.__crsl.S.multi.size')
    users = lambda: J('() => Object.fromEntries(window.__crsl.S.samples.map((s) => [s.name, s.user]))')
    total = J('() => window.__crsl.S.samples.length')
    focus_list = lambda: J("() => document.activeElement && document.activeElement.blur()")  # el teclado, a la página

    # 1. seleccionar: pie, Esc, Ctrl+A, Ctrl+clic con el abierto y Mayús+clic
    btn = page.locator('#libfoot [data-act="sel-all"]')
    ok(btn.count() == 1 and str(total) in btn.inner_text(), f'pie: «Seleccionar los {total}» ({btn.inner_text() if btn.count() else ""})')
    btn.click(); time.sleep(0.3)
    ok(n_sel() == total, f'los selecciona todos ({n_sel()})')
    clear_toasts(); page.locator('#libfoot').screenshot(path=f'{SHOTS}/sel_foot_{LG}.png')
    ok(page.locator('#libfoot .listfoot.multi [data-act="sel-accept"]').count() == 1 and page.locator('#libfoot [data-act="sel-sug"]').count() == 1 and page.locator('#libfoot [data-act="sel-regen"]').count() == 1, 'el pie con la selección: aceptar, sugeridas, regenerar…')
    page.keyboard.press('Escape'); time.sleep(0.3)
    ok(n_sel() == 0, 'Esc quita la selección')
    focus_list(); page.keyboard.press('Control+a'); time.sleep(0.3)
    ok(n_sel() == total, 'Ctrl+A selecciona la lista')
    page.keyboard.press('Escape'); time.sleep(0.2)
    rows = page.locator('#list .li')
    rows.nth(0).click(); time.sleep(0.2)
    rows.nth(2).click(modifiers=['Control']); time.sleep(0.3)
    ok(n_sel() == 2, f'Ctrl+clic: el abierto y el pulsado ({n_sel()})')
    page.locator('#list .li').nth(5).click(modifiers=['Shift']); time.sleep(0.3)
    ok(n_sel() == 5, f'Mayús+clic: el tramo desde el último pulsado ({n_sel()})')

    # 2. valorar y favoritos en bloque, con deshacer
    focus_list(); page.keyboard.press('4'); time.sleep(0.4)
    sel_ids = J('() => [...window.__crsl.S.multi]')
    rates = J('(ids) => ids.map((id) => window.__crsl.S.byId[id].user.rating || 0)', sel_ids)
    ok(all(r == 4 for r in rates), f'4 valora a todos ({rates})')
    ok(page.locator('#libfoot .bstars button.on').count() == 4, 'las estrellas del pie lo enseñan')
    page.keyboard.press('Control+z'); time.sleep(0.4)
    ok(all(r == 0 for r in J('(ids) => ids.map((id) => window.__crsl.S.byId[id].user.rating || 0)', sel_ids)), 'Ctrl+Z lo deshace')
    page.keyboard.press('f'); time.sleep(0.3)
    ok(all(J('(ids) => ids.map((id) => !!window.__crsl.S.byId[id].user.fav)', sel_ids)), 'F: favoritos')
    page.keyboard.press('f'); time.sleep(0.3)
    ok(not any(J('(ids) => ids.map((id) => !!window.__crsl.S.byId[id].user.fav)', sel_ids)), 'F otra vez: los quita')

    # 3. sugeridas en bloque (todo): marcar, quitar un sample, aplicar y deshacer
    page.keyboard.press('Escape'); focus_list(); page.keyboard.press('Control+a'); time.sleep(0.3); clear_toasts()
    page.keyboard.press('Alt+Digit0'); page.wait_for_selector('#modal.on .bsrow'); time.sleep(0.3)
    groups = page.locator('#modal .bsrow.add')
    ok(groups.count() >= 5, f'Alt+0: las sugeridas agrupadas por etiqueta ({groups.count()})')
    page.screenshot(path=f'{SHOTS}/sel_sug_{LG}.png')
    page.click('#modal [data-act="bs-mark"][data-m="none"]'); time.sleep(0.2)
    ok(page.locator('#modal .bschk:checked').count() == 0, '«Ninguna» las desmarca')
    page.click('#modal [data-act="bs-mark"][data-m="safe"]'); time.sleep(0.2)
    safe = page.locator('#modal .bschk:checked').count()
    ok(safe >= 1, f'«Solo las seguras» ({safe})')
    # la etiqueta con más samples: abrir y quitar uno
    k = groups.first.get_attribute('data-k'); tag = k.split('|', 1)[1]
    page.locator(f'#modal .bschk[data-k="{k}"]').check()
    page.locator(f'#modal .bsrow[data-k="{k}"] [data-act="bs-open"]').click(); time.sleep(0.3)
    items = page.locator(f'#modal .bsitems[data-k="{k}"] .bsid')
    n_items = items.count(); drop = items.first.get_attribute('value')
    items.first.uncheck(); time.sleep(0.2)
    ok(n_items >= 2 and (f'{n_items - 1} ' in page.locator(f'#modal .bsrow[data-k="{k}"] .bsn').inner_text()), f'«ver» lista los {n_items} y quitar uno lo descuenta')
    page.screenshot(path=f'{SHOTS}/sel_sug_open_{LG}.png')
    before = J('() => window.__crsl.S.samples.reduce((a, s) => a + (s.user.tags || []).length, 0)')
    page.click('#modal [data-act="bs-apply"]'); time.sleep(0.5)
    withtag = J('(t) => window.__crsl.S.samples.filter((s) => (s.user.tags || []).includes(t)).map((s) => s.id)', tag)
    ok(len(withtag) == n_items - 1 and drop not in withtag, f'«{tag}» en {len(withtag)}, no en el que quitaste')
    ok(J('(t) => window.__crsl.S.samples.filter((s) => (s.user.tags || []).includes(t)).every((s) => (s.user.tagAuto || []).includes(t))', tag), 'quedan marcadas como automáticas')
    after = J('() => window.__crsl.S.samples.reduce((a, s) => a + (s.user.tags || []).length, 0)')
    ok(after > before + 1, f'y las demás marcadas también ({before} → {after})')
    page.keyboard.press('Control+z'); time.sleep(0.5)
    ok(J('() => window.__crsl.S.samples.reduce((a, s) => a + (s.user.tags || []).length, 0)') == before, 'Ctrl+Z deshace todo de una vez')

    # 4. regenerar: quitar una automática que ya no se sugiere; las tuyas y las inventadas no se tocan; las de antes
    J('''() => { const { S } = window.__crsl; const k = S.samples.find((s) => s.name === 'Kick Rumble 03.wav'), h = S.samples.find((s) => s.name === 'HH Closed 01.wav');
      k.user.tags = ['Zorg', 'Acorde', 'Metálico']; k.user.tagAuto = ['Acorde']; k.user.tagV = 1; delete k.user.tagLegacy;
      h.user.tags = ['Metálico', 'Zorg', 'Gordo']; delete h.user.tagAuto; delete h.user.tagV; delete h.user.tagLegacy;
      window.__crsl.invalidateAll(); S.multi = new Set([k.id, h.id]); window.__crsl.renderAll(); }''')
    time.sleep(0.3); clear_toasts()
    page.click('#libfoot [data-act="sel-regen"]'); page.wait_for_selector('#modal.on #rg-drop'); time.sleep(0.2)
    ok(page.locator('#modal #rg-old').count() == 1, 'ofrece revisar las de antes de la 2.12')
    page.screenshot(path=f'{SHOTS}/sel_regen_{LG}.png')
    page.click('#modal [data-act="rg-go"]'); page.wait_for_selector('#modal.on .bsrow'); time.sleep(0.3)
    page.screenshot(path=f'{SHOTS}/sel_regen_plan_{LG}.png')
    dele = page.locator('#modal .bsrow.del .bschk')
    ok(page.locator('#modal .bsrow.del[data-k="del|Acorde"]').count() == 1 and page.locator('#modal .bschk[data-k="del|Acorde"]:checked').count() == 1, 'quitar «Acorde» (automática que un bombo ya no lleva), marcada')
    ok(page.locator('#modal .bsrow[data-k$="|Zorg"]').count() == 0 and page.locator('#modal .bsrow[data-k="del|Metálico"]').count() == 0, 'la inventada y la tuya no salen')
    old_gordo = page.locator('#modal .bschk[data-k="old|Gordo"]')
    ok(old_gordo.count() == 1 and not old_gordo.is_checked(), 'la de antes de la 2.12 («Gordo» en un hat) sale sin marcar')
    old_gordo.check(); page.click('#modal [data-act="bs-apply"]'); time.sleep(0.5)
    u = users()
    ok('Acorde' not in u['Kick Rumble 03.wav'].get('tags', []) and set(['Zorg', 'Metálico']) <= set(u['Kick Rumble 03.wav'].get('tags', [])), f'bombo: sin «Acorde», con las suyas ({u["Kick Rumble 03.wav"].get("tags")})')
    ok('Gordo' not in u['HH Closed 01.wav'].get('tags', []) and 'Zorg' in u['HH Closed 01.wav'].get('tags', []), f'hat: sin «Gordo», con «Zorg» ({u["HH Closed 01.wav"].get("tags")})')
    page.keyboard.press('Control+z'); time.sleep(0.4)
    ok('Acorde' in users()['Kick Rumble 03.wav'].get('tags', []), 'Ctrl+Z lo devuelve')

    # 5. regenerar volviendo a medir (medición de antes de la 2.12)
    J('() => { const { S } = window.__crsl; for (const id of S.multi) S.byId[id].analysis.v = 5; window.__crsl.invalidateAll(); }')
    page.click('#libfoot [data-act="sel-regen"]'); page.wait_for_selector('#modal.on #rg-measure'); time.sleep(0.2)
    ok(page.locator('#modal #rg-measure').is_checked(), '«Volver a medir» marcado si la medición es anterior')
    page.click('#modal [data-act="rg-go"]'); time.sleep(1.5); wait_idle(page, 60); time.sleep(0.5)
    ok(J('() => [...window.__crsl.S.multi].every((id) => window.__crsl.S.byId[id].analysis.v === 6)'), 'medidos de nuevo (v6)')
    if page.locator('#modal.on').count(): page.click('#modal [data-act="modal-close"]')

    # 6. aceptar las propuestas (Intro): los dudosos no; Ctrl+Z
    page.keyboard.press('Escape'); focus_list(); page.keyboard.press('Control+a'); time.sleep(0.3); clear_toasts()
    pre = J('() => window.__crsl.S.samples.filter((s) => s.user.cat).length')
    doubt = J('() => window.__crsl.S.samples.filter((s) => !s.user.cat && !s.user.discard && ["doubt", "none"].includes(window.__crsl.clsOf(s).cert)).length')
    page.keyboard.press('Enter'); time.sleep(0.6)
    post = J('() => window.__crsl.S.samples.filter((s) => s.user.cat).length')
    ok(post > pre and post <= total - doubt, f'Intro acepta las propuestas ({pre} → {post}; {doubt} dudosos sin tocar)')
    ok(J('() => window.__crsl.S.samples.filter((s) => !s.user.cat && !s.user.discard).every((s) => ["doubt", "none"].includes(window.__crsl.clsOf(s).cert))'), 'solo quedan sin decidir los dudosos')
    page.keyboard.press('Control+z'); time.sleep(0.5)
    ok(J('() => window.__crsl.S.samples.filter((s) => s.user.cat).length') == pre, 'Ctrl+Z lo deshace')

    # 7. al pack, tipo y eliminar con deshacer
    page.select_option('#libfoot select[data-sel="pack"]', 'new'); time.sleep(0.6)
    ok(J('() => window.__crsl.S.pack.slots.filter(Boolean).length') == J('() => window.__crsl.S.samples.filter((s) => !s.user.discard).length'), 'Al pack… → pack nuevo con todos')
    two = J('() => { const { S } = window.__crsl; const l = window.__crsl.filtered().slice(0, 2).map((s) => s.id); S.multi = new Set(l); window.__crsl.renderAll(); return l; }')
    time.sleep(0.2)
    page.select_option('#libfoot select[data-sel="more"]', 'kind:loop'); time.sleep(0.5)
    ok(all(J('(ids) => ids.map((id) => window.__crsl.S.byId[id].user.kind === "loop")', two)), 'Más… → Tipo: Loop')
    page.keyboard.press('Control+z'); time.sleep(0.4)
    ok(not any(J('(ids) => ids.map((id) => window.__crsl.S.byId[id].user.kind === "loop")', two)), 'y Ctrl+Z')
    page.select_option('#libfoot select[data-sel="more"]', 'cat:perc'); time.sleep(0.5)
    ok(all(J('(ids) => ids.map((id) => ["perc", "dloop"].includes(window.__crsl.S.byId[id].user.cat))', two)), 'Más… → Categoría: Perc para los dos')
    page.keyboard.press('Control+z'); time.sleep(0.4)
    focus_list(); page.keyboard.press('Delete'); time.sleep(0.6)
    ok(J('(ids) => ids.every((id) => !window.__crsl.S.byId[id])', two), 'Supr: a la papelera')
    page.keyboard.press('Control+z'); time.sleep(0.6)
    ok(J('(ids) => ids.every((id) => !!window.__crsl.S.byId[id])', two), 'Ctrl+Z los devuelve (lo último fue eliminar)')

    # 8. Reanalizar → Aplicar en bloque; Ctrl K; atajos
    page.keyboard.press('Escape'); page.click('[data-act="o-mode"][data-v="rean"]'); time.sleep(0.5)
    page.click('[data-act="sel-sug-all"]'); page.wait_for_selector('#modal.on .bsrow'); time.sleep(0.2)
    ok(str(J('() => window.__crsl.S.samples.filter((s) => !s.user.discard).length')) in page.locator('#modal h2').inner_text(), 'Reanalizar → «Aplicar en bloque…» con toda la biblioteca')
    page.click('#modal [data-act="modal-close"]'); time.sleep(0.2)
    page.click('[data-act="o-mode"][data-v="list"]'); time.sleep(0.3)
    J('() => { const { S } = window.__crsl; S.multi = new Set(S.samples.slice(0, 3).map((s) => s.id)); window.__crsl.renderAll(); }')
    page.keyboard.press('Control+k'); time.sleep(0.3)
    first = page.locator('#cpal-l .citem').first.inner_text()
    ok((L('3 seleccionados', '3 selected')) in first, f'Ctrl K: lo de la selección, lo primero ({first.splitlines()[0]})')
    page.keyboard.press('Escape'); time.sleep(0.2)
    page.keyboard.press('?'); time.sleep(0.3)
    ok(L('Varios a la vez', 'Several at once') in page.locator('#modal').text_content() and page.locator('#modal .keyshelp h4').count() == 5, 'la ayuda de atajos tiene «Varios a la vez»')
    page.keyboard.press('Escape')

    ok(not errors, 'sin errores en la consola' + ('' if not errors else ': ' + ' | '.join(errors[:3])))
    br.close()
bad = [m for c, m in checks if not c]
print(f'\n{len(checks) - len(bad)} correctas, {len(bad)} con fallo'); sys.exit(1 if bad else 0)
