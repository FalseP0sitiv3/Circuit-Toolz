# v3.18 · Elegir por valoración y más cosas con una selección: filtro «★ Valoración…» junto a Favoritos, estrellas en la
# lista, 1–5 / 0 / F en la Biblioteca (uno o la selección), el pie con «⤓ Descargar», «Valorar» y ♥, «Al pack…» (nuevo,
# añadir a uno), «Más…» (comparar los dos, .csv, ordenar en disco solo estos), la cola de Escucha, resaltar en el mapa
# y «Construir pack» con valoración. Equipo SIMULADO. Uso: python3 tests/rating_ui.py [html de dist/]
import sys, os, re, io, csv, zipfile, threading, http.server, functools, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FAKE_MIDI = re.search(r'FAKE_MIDI = """(.*?)"""', open(os.path.join(ROOT, 'tests', 'browser_test.py')).read(), re.S).group(1)
FILE = sys.argv[1] if len(sys.argv) > 1 else 'Circuit_Tracks_Patch_Library_Editor.html'
EN = FILE.endswith('_EN.html')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8788), functools.partial(Q, directory=os.path.join(ROOT, 'dist'))); threading.Thread(target=srv.serve_forever, daemon=True).start()
res = []; errors = []
def ok(name, cond, extra=''): res.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name + (' · ' + str(extra) if extra != '' else ''))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1500, 'height': 950}, accept_downloads=True); ctx.add_init_script(FAKE_MIDI)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    E = pg.evaluate
    pg.goto('http://127.0.0.1:8788/' + FILE); pg.wait_for_selector('.top .brand')
    pg.set_input_files('#dirIn', os.path.join(ROOT, 'tests', 'out')); pg.wait_for_selector('.modal', timeout=60000); pg.click('.modal .btn'); pg.wait_for_timeout(300)
    L = 'window.__ctpl.lib'; S = 'window.__ctpl.S'
    def view(v): pg.click(f'.tabs-main button[data-v="{v}"]'); pg.wait_for_timeout(250)
    def blur(): E('document.activeElement && document.activeElement.blur()')
    rating = lambda i: E(f"{L}.byId('{i}').meta.rating || 0")
    fav = lambda i: E(f"!!{L}.byId('{i}').meta.fav")
    nsel = lambda: E(f'{S}.multi.size')
    view('library')
    # valoraciones de partida: 3 con 5, 2 con 4, 1 con 3 (entre los bajos)
    bass = E(f"{L}.faces().filter(p => p.name.startsWith('Bass B')).slice(0, 8).map(p => p.id)")
    E(f"(async () => {{ const l = {L}; await l.updateMeta({json.dumps(bass[:3])}, {{ rating: 5 }}); await l.updateMeta({json.dumps(bass[3:5])}, {{ rating: 4 }}); await l.updateMeta({json.dumps(bass[5:6])}, {{ rating: 3 }}); }})()"); pg.wait_for_timeout(300)
    view('audition'); view('library')

    # ---------- filtro ----------
    fs = pg.locator('.lfilters select[data-q="stars"]')
    ok('Filtro «★ Valoración…» junto a Favoritos', fs.count() == 1 and pg.locator('.lfilters .chip[data-act="toggleFav"] + select[data-q="stars"]').count() == 1)
    fs.select_option('5'); pg.wait_for_timeout(300)
    names = E(f"{S}.rowsAll.map(p => p.id)")
    ok('«★★★★★» deja los de 5 estrellas', sorted(names) == sorted(E(f"{L}.faces().filter(p => p.meta.rating === 5).map(p => p.id)")) and set(bass[:3]) <= set(names), len(names))
    ok('El filtro se ve encendido y aparece «Quitar filtros»', 'on' in (pg.locator('.lfilters select[data-q="stars"]').get_attribute('class') or '') and pg.locator('[data-act="clearFilters"]').count() == 1)
    pg.locator('.lfilters select[data-q="stars"]').select_option('4+'); pg.wait_for_timeout(300)
    want4 = E(f"{L}.faces().filter(p => (p.meta.rating || 0) >= 4).map(p => p.id)")
    ok('«★★★★ o más»', sorted(E(f"{S}.rowsAll.map(p => p.id)")) == sorted(want4) and set(bass[:5]) <= set(want4), len(want4))
    pg.locator('.lfilters select[data-q="stars"]').select_option('3'); pg.wait_for_timeout(300)
    ok('«Solo ★★★»', E(f"{S}.rowsAll.map(p => p.id)") == bass[5:6])
    pg.locator('.lfilters select[data-q="stars"]').select_option('0'); pg.wait_for_timeout(300)
    ok('«Sin valorar»', E(f"{S}.rowsAll.length") == E(f"{L}.faces().filter(p => !p.meta.rating).length"))
    pg.locator('.lfilters select[data-q="stars"]').select_option('4+'); pg.wait_for_timeout(300)
    star_rows = pg.locator('.row .rstars')
    ok('Las estrellas se ven en la lista', star_rows.count() >= 3 and star_rows.first.inner_text() in ('★★★★★', '★★★★'), star_rows.count())
    pg.screenshot(path=f'/tmp/rating_filter_{"en" if EN else "es"}.png')
    pg.click('[data-act="clearFilters"]'); pg.wait_for_timeout(250)
    ok('«Quitar filtros» lo quita', E(f"{S}.q.stars") == '')

    # ---------- teclado, sin selección ----------
    one = bass[6]
    E(f"{S}.sel = '{one}'; window.__ctpl.A.view({{dataset:{{v:'library'}}}})"); pg.wait_for_timeout(250); blur()
    pg.keyboard.press('4'); pg.wait_for_timeout(250)
    ok('4 valora el patch abierto', rating(one) == 4)
    pg.keyboard.press('4'); pg.wait_for_timeout(250)
    ok('4 otra vez la quita (como en la ficha)', rating(one) == 0)
    pg.keyboard.press('f'); pg.wait_for_timeout(250)
    ok('F lo marca favorito', fav(one))
    pg.keyboard.press('f'); pg.wait_for_timeout(250)
    ok('F otra vez lo quita', not fav(one))

    # ---------- con selección ----------
    E(f"{S}.q = {{ ...{S}.q, category: 'bass' }}"); view('audition'); view('library')
    blur(); pg.keyboard.press('Control+KeyA'); pg.wait_for_timeout(250)
    sel = E(f"[...{S}.multi]"); n = len(sel)
    foot = pg.locator('.lfoot.multi')
    ok('El pie tiene «⤓ Descargar» a la vista', foot.locator('[data-act="expSel"]').count() == 1)
    ok('…y «Valorar» con 5 estrellas y ♥', foot.locator('.bstars [data-act="bulkRate"]').count() == 5 and foot.locator('[data-act="bulkFav"]').count() == 1)
    ok('Con valoraciones distintas dice «varias»', foot.locator('.lrate .note').count() == 1)
    pg.screenshot(path=f'/tmp/rating_foot_{"en" if EN else "es"}.png')
    foot.locator('.bstars [data-act="bulkRate"][data-n="5"]').click(); pg.wait_for_timeout(350)
    ok('Pulsar ★5 valora todos los seleccionados', all(rating(i) == 5 for i in sel), n)
    ok('…las 5 estrellas se encienden', pg.locator('.lfoot .bstars button.on').count() == 5)
    ok('…con «Deshacer» en el aviso', pg.locator('.toast').count() >= 1 and re.search('Deshacer|Undo', pg.locator('.toast').last.inner_text()))
    blur(); pg.keyboard.press('Control+KeyZ'); pg.wait_for_timeout(350)
    ok('Ctrl+Z lo deshace entero', [rating(i) for i in bass[:6]] == [5, 5, 5, 4, 4, 3])
    pg.keyboard.press('3'); pg.wait_for_timeout(350)
    ok('Con una selección, 3 valora todos', all(rating(i) == 3 for i in sel))
    pg.keyboard.press('0'); pg.wait_for_timeout(350)
    ok('0 quita la valoración de todos', all(rating(i) == 0 for i in sel))
    pg.click('.lfoot [data-act="bulkFav"]'); pg.wait_for_timeout(300)
    ok('♥ los marca favoritos', all(fav(i) for i in sel) and 'on' in (pg.locator('.lfoot [data-act="bulkFav"]').get_attribute('class') or ''))
    blur(); pg.keyboard.press('f'); pg.wait_for_timeout(300)
    ok('F (todos favoritos) los quita', not any(fav(i) for i in sel))
    blur(); pg.keyboard.press('Control+KeyZ'); pg.wait_for_timeout(300)
    E(f"(async () => {{ const l = {L}; await l.updateMeta({json.dumps(bass[:3])}, {{ rating: 5 }}); await l.updateMeta({json.dumps(bass[3:5])}, {{ rating: 4 }}); }})()"); pg.wait_for_timeout(300)

    # ---------- descargar ----------
    pg.click('.lfoot [data-act="expSel"]'); pg.wait_for_selector('.modal [role=dialog]')
    with pg.expect_download() as dl: pg.click('.modal .mfoot .btn.primary')
    z = zipfile.ZipFile(dl.value.path())
    ok('«⤓ Descargar» baja los seleccionados en un .zip', len([x for x in z.namelist() if x.endswith('.syx')]) == n, (len(z.namelist()), n))

    # ---------- al pack ----------
    nb0 = E(f"{L}.banks.length")
    pg.select_option('.lfoot select[data-act="bulkPack"]', 'new'); pg.wait_for_timeout(400)
    bk = E(f"{L}.banks[{L}.banks.length - 1]")
    order = E(f"{S}.rowsAll.map(p => p.id).filter(id => {S}.multi.has(id))")
    ok('«Pack nuevo con estos» crea un pack con la selección, en el orden de la lista', E(f"{L}.banks.length") == nb0 + 1 and bk['slots'][:n] == order and not any(bk['slots'][n:]), n)
    ok('…y el aviso ofrece «Ver el pack»', re.search('Ver el pack|See the pack', pg.locator('.toast').last.inner_text()) is not None)
    blur(); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    two = bass[6:8]
    others = E(f"{L}.faces().filter(p => !{json.dumps(order)}.includes(p.id) && p.meta.review !== 'discard').slice(0, 2).map(p => p.id)")
    E(f"{S}.multi = new Set({json.dumps(others + bass[:1])}); window.__ctpl.A.view({{dataset:{{v:'library'}}}})"); pg.wait_for_timeout(300)
    pg.select_option('.lfoot select[data-act="bulkPack"]', 'bank:' + bk['id']); pg.wait_for_timeout(400)
    bk2 = E(f"{L}.banks.find(b => b.id === '{bk['id']}')")
    ok('«Añadir a» uno que ya tienes: los que faltan, en los huecos', len(others) == 2 and set(bk2['slots'][n:n + 2]) == set(others) and bk2['slots'][n + 2] is None, bk2['slots'][n:n + 3])
    ok('…y avisa de los que ya estaban', re.search('ya estaban|were already there', pg.locator('.toast').last.inner_text()) is not None)

    # ---------- más: comparar los dos, csv y ordenar en disco ----------
    E(f"{S}.multi = new Set({json.dumps(two)}); window.__ctpl.A.view({{dataset:{{v:'library'}}}})"); pg.wait_for_timeout(300)
    opts = pg.locator('.lfoot select[data-act="bulkMore"] option').evaluate_all('(o) => o.map((x) => x.value)')
    ok('Con dos, «Más…» ofrece compararlos', 'cmp' in opts and 'csv' in opts and 'disk' in opts and 'export' not in opts, opts[:8])
    pg.select_option('.lfoot select[data-act="bulkMore"]', 'cmp'); pg.wait_for_timeout(400)
    ok('«Comparar los dos» abre la comparación A/B', E(f"{S}.sel") == two[0] and E(f"{S}.cmpB") == two[1] and E(f"{S}.tab") == 'compare')
    with pg.expect_download() as dl: pg.select_option('.lfoot select[data-act="bulkMore"]', 'csv')
    rows = list(csv.reader(io.StringIO(open(dl.value.path(), encoding='utf-8-sig').read()), delimiter=';'))
    ok('«Hoja de cálculo (.csv)» con los seleccionados', len(rows) == 3 and dl.value.suggested_filename.endswith('.csv'), len(rows))
    pg.select_option('.lfoot select[data-act="bulkMore"]', 'disk'); pg.wait_for_timeout(400)
    ok('«Ordenar en disco solo estos» abre Ordenar en disco con la selección', E(f"{S}.view") == 'organize' and E(f"{S}.orgTab") == 'disk' and E(f"{S}.plan.scope") == 'sel')

    # ---------- cola de Escucha y mapa ----------
    view('audition')
    srcs = pg.locator('select[data-act="qsrc"] option').evaluate_all('(o) => o.map((x) => x.value)')
    ok('Escucha: colas por valoración y favoritos', all(x in srcs for x in ['fav', 'stars:5', 'stars:4+', 'stars:3+']), srcs)
    pg.select_option('select[data-act="qsrc"]', 'stars:5'); pg.wait_for_timeout(300)
    q = E(f"{S}.queue"); ok('«★★★★★» pone en la cola los de 5 estrellas', len(q) >= 1 and all(E(f"{L}.byId('{i}').meta.rating") == 5 for i in q), len(q))
    view('analyze'); pg.wait_for_timeout(300)
    if pg.locator('#mapHL').count():
        mo = pg.locator('#mapHL option').evaluate_all('(o) => o.map((x) => x.value)')
        ok('Mapa: resaltar por valoración', 'stars:5' in mo and 'stars:4+' in mo and 'favonly:1' in mo)
        pg.select_option('#mapHL', 'stars:4+'); pg.wait_for_timeout(300)
        ok('…y cuenta los que coinciden', E("window.__ctpl.S.mapHL") == 'stars:4+')
    else: ok('Mapa: resaltar por valoración', False, 'sin #mapHL')

    # ---------- construir pack con valoración ----------
    view('library'); E(f"{S}.multi = new Set()"); E(f"{S}.q = {{ ...{S}.q, category: '' }}"); view('audition'); view('library')
    E(f"(async () => {{ await {L}.updateMeta(['{bass[7]}'], {{ fav: true, rating: 0 }}); }})()"); pg.wait_for_timeout(200)
    E("() => { window.__ctpl.A.buildPackModal(); }"); pg.wait_for_selector('.modal #bpR')
    pg.select_option('.modal #bpS', 'all'); pg.select_option('.modal #bpC', 'textual'); pg.select_option('.modal #bpR', '4+')
    ok('«Construir pack» tiene «Valoración» y «Los favoritos entran siempre»', pg.locator('.modal #bpV').is_checked())
    pg.click('.modal .mfoot .btn.primary'); pg.wait_for_timeout(500)
    built = E(f"{L}.banks[{L}.banks.length - 1].slots.filter(Boolean).map(id => {L}.byId(id)).map(p => [p.meta.rating || 0, !!p.meta.fav])")
    ok('…y solo entran los de 4 o más y los favoritos', len(built) >= 1 and all(r >= 4 or f for r, f in built), built[:6])
    rep = pg.locator('.modal').last.inner_text()
    ok('…el informe dice cuántos quedan fuera por valoración', re.search('por valoración|by rating', rep) is not None)
    pg.click('.modal .mfoot .btn'); pg.wait_for_timeout(200)

    # ---------- atajos y paleta ----------
    view('library'); blur(); pg.keyboard.press('?'); pg.wait_for_timeout(300)
    kh = pg.locator('.modal').inner_text()
    ok('Los atajos dicen 1–5, 0 y F en la Biblioteca', re.search('valorar \\(con una selección|rate \\(with a selection', kh) is not None)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    if EN:
        ok('En inglés: «★ Rating…», «Rate», «⤓ Download»', 'Rating' in pg.locator('.lfilters select[data-q="stars"] option').first.inner_text())
    ok('Sin errores de JavaScript', not errors, errors[:3])
    b.close()
srv.shutdown()
print(f'{sum(res)} / {len(res)}'); sys.exit(0 if all(res) else 1)
