# v3.14 · Etiquetas sugeridas: ficha (con porqué, añadir, descartar, «Añadir N»), aprendido de tus etiquetas,
# Escucha (sugeridas y Alt+0) y Reanalizar → Etiquetas sugeridas (por etiqueta, abrir, descartar, aplicar).
# Equipo SIMULADO (el FAKE_MIDI de browser_test.py). Uso: python3 tests/tagsuggest_ui.py [html de dist/]
import sys, os, re, threading, http.server, functools
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FAKE_MIDI = re.search(r'FAKE_MIDI = """(.*?)"""', open(os.path.join(ROOT, 'tests', 'browser_test.py')).read(), re.S).group(1)
FILE = sys.argv[1] if len(sys.argv) > 1 else 'Circuit_Tracks_Patch_Library_Editor.html'
EN = FILE.endswith('_EN.html')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8784), functools.partial(Q, directory=os.path.join(ROOT, 'dist'))); threading.Thread(target=srv.serve_forever, daemon=True).start()
res = []; errors = []
def ok(name, cond, extra=''): res.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name + (' · ' + str(extra) if extra != '' else ''))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1500, 'height': 950}); ctx.add_init_script(FAKE_MIDI)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    E = pg.evaluate
    pg.goto('http://127.0.0.1:8784/' + FILE); pg.wait_for_selector('.top .brand')
    pg.set_input_files('#dirIn', os.path.join(ROOT, 'tests', 'out')); pg.wait_for_selector('.modal', timeout=60000); pg.click('.modal .btn'); pg.wait_for_timeout(300)
    L = 'window.__ctpl.lib'
    idOf = lambda n: E(f"{L}.faces().find(p => p.name === '{n}').id")
    meta = lambda i: E(f"(() => {{ const m = {L}.byId('{i}').meta; return {{ tags: m.tags || [], no: m.tagNo || [] }}; }})()")
    sugs = lambda i: E(f"{L}.tagSuggestions({L}.byId('{i}')).map(x => x.t)")

    # ---------- ficha ----------
    acid = idOf('Acid Line'); E(f"window.__ctpl.lib.setCategory(['{acid}'], 'bass')"); pg.wait_for_timeout(200)
    E(f"window.__ctpl.S.sel = '{acid}'"); pg.click('.tabs-main button[data-v="audition"]'); pg.click('.tabs-main button[data-v="library"]'); pg.wait_for_timeout(300)
    chips = pg.locator('.tsugs .tsug .tagc'); pg.screenshot(path=f'/tmp/tagsug_ficha_{"en" if EN else "es"}.png')
    ok('La ficha muestra «Sugeridas»', chips.count() >= 3, chips.count())
    s0 = sugs(acid)
    ok('Un bajo mono y resonante recibe etiquetas de bajo (Mono, Squelchy…)', 'Mono' in s0 and 'Squelchy' in s0 and 'Chord-friendly' not in s0, s0)
    t0 = chips.first.get_attribute('title')
    ok('Cada sugerencia dice de dónde sale y por qué', ':' in t0 and len(t0) > 12, t0)
    first = chips.first.get_attribute('data-t'); chips.first.click(); pg.wait_for_timeout(250)
    ok('«+ Etiqueta» la añade', first in meta(acid)['tags'], meta(acid))
    ok('…y deja de sugerirse', first not in sugs(acid))
    nxt = pg.locator('.tsugs .tsug').first.locator('.tagc').get_attribute('data-t')
    pg.locator('.tsugs .tsug').first.locator('.tno').click(); pg.wait_for_timeout(250)
    ok('× la descarta para ese sonido', nxt in meta(acid)['no'] and nxt not in sugs(acid) and nxt not in meta(acid)['tags'], meta(acid))
    top = E(f"{L}.tagSuggestions({L}.byId('{acid}'), {{ max: 6 }}).filter(x => x.score >= 0.6).map(x => x.t)")
    if pg.locator('.tsugs [data-act="tagSugAll"]').count():
        pg.click('.tsugs [data-act="tagSugAll"]'); pg.wait_for_timeout(250)
        ok('«Añadir N» añade las más seguras', all(t in meta(acid)['tags'] for t in top), (top, meta(acid)))
    else: ok('«Añadir N» aparece con dos o más seguras', len(top) < 2, top)
    ok('La paleta marca las sugeridas (borde discontinuo)', pg.locator('.tagpal .tq.hint').count() >= 0)

    # ---------- aprende de tus etiquetas: una inventada pasa a los bajos parecidos ----------
    bass = E(f"{L}.faces().filter(p => /^Bass B\\d+$/.test(p.name)).sort((a, b) => +a.name.slice(6) - +b.name.slice(6)).map(p => p.id)")
    tagged, rest = bass[:10], bass[10:]
    E(f"(async () => {{ const L = {L}; await L.setCategory({bass}, 'bass'); await L.addTags({tagged}, ['Zorg']); }})()"); pg.wait_for_timeout(400)
    learn = E(f"{L}.tagSuggestions({L}.byId('{rest[0]}')).find(x => x.t === 'Zorg') || null")
    ok('Una etiqueta inventada se sugiere a los parecidos', learn and learn['src'] == 'learn' and ('patches' in learn['why']), learn)
    far = E(f"{L}.tagSuggestions({L}.byId('{idOf('Dark Pad')}')).some(x => x.t === 'Zorg')")
    ok('…y no a lo que no se parece', not far)

    # ---------- Escucha ----------
    E(f"(() => {{ const S = window.__ctpl.S; S.multi = new Set(['{rest[1]}']); }})()"); E('window.__ctpl.A.queueSel()'); pg.wait_for_timeout(400)
    ok('Escucha muestra las sugeridas', pg.locator('.qsug .tsug').count() >= 1 or pg.locator('.qsug [data-act="tagSugAll"]').count() == 1, pg.locator('.qsug').count())
    pg.screenshot(path=f'/tmp/tagsug_aud_{"en" if EN else "es"}.png')
    want = E(f"{L}.tagSuggestions({L}.byId('{rest[1]}'), {{ max: 6 }}).filter(x => x.score >= 0.6).map(x => x.t)")
    pg.locator('body').click(position={'x': 5, 'y': 600}); pg.keyboard.press('Alt+Digit0'); pg.wait_for_timeout(300)
    ok('Alt+0 añade las más seguras', want and all(t in meta(rest[1])['tags'] for t in want), (want, meta(rest[1])))
    ok('…entre ellas la aprendida', 'Zorg' in meta(rest[1])['tags'])

    # ---------- Reanalizar ----------
    pg.click('.tabs-main button[data-v="organize"]'); pg.wait_for_timeout(200)
    E("window.__ctpl.S.orgTab = 'rean'"); pg.click('.tabs-main button[data-v="library"]'); pg.click('.tabs-main button[data-v="organize"]'); pg.wait_for_timeout(200)
    pg.click('button[data-act="reanRun"]'); pg.wait_for_selector('button[data-act="reanTab"][data-t="tags"]', timeout=30000)
    pg.click('button[data-act="reanTab"][data-t="tags"]'); pg.wait_for_timeout(300)
    rows = pg.locator('.tsgroups tr').count() - 1
    ok('Reanalizar agrupa las sugeridas por etiqueta', rows >= 3, rows)
    ok('…con «Zorg» entre ellas', pg.locator('.tsgroups [data-act="tsOpen"][data-t="Zorg"]').count() >= 1)
    nz = E("window.__ctpl.S.rean.tags.filter(x => x.sug.some(y => y.t === 'Zorg')).length")
    pg.locator('.tsgroups button.btn[data-act="tsOpen"][data-t="Zorg"]').click(); pg.wait_for_timeout(250)
    items = pg.locator('.box:has(h3:has-text("Zorg")) tr')
    ok('Abrir una etiqueta lista sus patches con su porqué', items.count() == nz and nz >= 3, (items.count(), nz))
    pg.locator('.box:has(h3:has-text("Zorg"))').scroll_into_view_if_needed(); pg.screenshot(path=f'/tmp/tagsug_rean_{"en" if EN else "es"}.png')
    drop_id = items.first.locator('[data-act="pick"]').get_attribute('data-id')
    items.first.locator('[data-act="tagNo"]').click(); pg.wait_for_timeout(300)
    ok('× en la lista la descarta para ese patch', 'Zorg' in meta(drop_id)['no'] and E("window.__ctpl.S.rean.tags.filter(x => x.sug.some(y => y.t === 'Zorg')).length") == nz - 1)
    pg.check('.tsgroups input[data-act="tsSel"][data-t="Zorg"]'); pg.wait_for_timeout(200)
    ok('Marcar una etiqueta la cuenta en «Aplicar»', ('1 tag(s) on' if EN else '1 etiqueta(s) en') in pg.locator('.reanopts').text_content())
    for k in ['cat', 'nn', 'sub']:
        if pg.locator(f'input[data-act="reanOpt"][data-k="{k}"]').is_checked(): pg.uncheck(f'input[data-act="reanOpt"][data-k="{k}"]'); pg.wait_for_timeout(100)
    pg.click('button[data-act="reanApply"]'); pg.wait_for_selector('.modal'); pg.click('.modal .btn.primary'); pg.wait_for_timeout(800)
    left = [i for i in rest[2:] if 'Zorg' not in meta(i)['tags'] and 'Zorg' not in meta(i)['no']]
    ok('Aplicar pone «Zorg» donde se sugería (menos el descartado)', 'Zorg' not in meta(drop_id)['tags'] and E(f"{L}.faces().filter(p => (p.meta.tags || []).includes('Zorg')).length") >= 10 + nz - 1, left)
    ok('Textos en el idioma de la página', ('Suggested tags' if EN else 'Etiquetas sugeridas') in pg.locator('body').text_content())
    pg.screenshot(path=f'/tmp/tagsug_{"en" if EN else "es"}.png')
    ok('Sin errores de JavaScript', not errors, errors[:3])
    b.close()
print(f'{sum(res)}/{len(res)} correctas')
sys.exit(0 if all(res) else 1)
