# v3.16 · Revisado de un toque (Intro en Biblioteca y Escucha, botón en la ficha, ✓ en las listas), Mono / Poly siempre
# a mano (Alt+M / Alt+P, una quita la otra) y etiquetas sugeridas frente a los de su tipo.
# Equipo SIMULADO (el FAKE_MIDI de browser_test.py). Uso: python3 tests/review_voice_ui.py [html de dist/]
import sys, os, re, threading, http.server, functools
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FAKE_MIDI = re.search(r'FAKE_MIDI = """(.*?)"""', open(os.path.join(ROOT, 'tests', 'browser_test.py')).read(), re.S).group(1)
FILE = sys.argv[1] if len(sys.argv) > 1 else 'Circuit_Tracks_Patch_Library_Editor.html'
EN = FILE.endswith('_EN.html')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8786), functools.partial(Q, directory=os.path.join(ROOT, 'dist'))); threading.Thread(target=srv.serve_forever, daemon=True).start()
res = []; errors = []
def ok(name, cond, extra=''): res.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name + (' · ' + str(extra) if extra != '' else ''))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1500, 'height': 950}); ctx.add_init_script(FAKE_MIDI)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    E = pg.evaluate
    pg.goto('http://127.0.0.1:8786/' + FILE); pg.wait_for_selector('.top .brand')
    pg.set_input_files('#dirIn', os.path.join(ROOT, 'tests', 'out')); pg.wait_for_selector('.modal', timeout=60000); pg.click('.modal .btn'); pg.wait_for_timeout(300)
    L = 'window.__ctpl.lib'; S = 'window.__ctpl.S'
    rev = lambda i: E(f"{L}.byId('{i}').meta.review")
    tags = lambda i: E(f"{L}.byId('{i}').meta.tags || []")
    def view(v): pg.click(f'.tabs-main button[data-v="{v}"]'); pg.wait_for_timeout(250)
    def refresh(): view('audition' if E(f'{S}.view') == 'library' else 'library'); view('library')
    bass = E(f"{L}.faces().filter(p => /^Bass B\\d+$/.test(p.name)).sort((a, b) => +a.name.slice(6) - +b.name.slice(6)).map(p => p.id)")
    E(f"{L}.setCategory({bass}, 'bass')"); pg.wait_for_timeout(300)
    ok('Hay bastantes bajos para comparar', len(bass) >= 12, len(bass))

    # ---------- Biblioteca: Intro = revisado y al siguiente ----------
    E(f"{S}.q = {{ ...{S}.q, category: 'bass' }}"); E(f"{S}.sel = '{bass[0]}'"); refresh()
    first = E(f"{S}.sel"); rows = E(f"{S}.rows.filter(r => !r.header && r.p).map(r => r.p.id)")
    nxt = rows[rows.index(first) + 1]
    ok('La ficha lleva el botón de revisado con Intro', pg.locator('.insp .revrow [data-act="revToggle"]').count() == 1 and re.search('INTRO|ENTER', pg.locator('.insp .revrow [data-act="revToggle"]').inner_text().upper()))
    pg.screenshot(path=f'/tmp/review_lib_{"en" if EN else "es"}.png')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(350)
    ok('Intro lo marca revisado', rev(first) in ('reviewed', 'listened'), rev(first))
    ok('…y pasa al siguiente de la lista', E(f"{S}.sel") == nxt, (E(f"{S}.sel"), nxt))
    ok('La fila lleva ✓', pg.locator(f'.row[data-id="{first}"] .revd').count() == 1)
    ok('El botón de la ficha del siguiente sigue pendiente', pg.locator('.insp .rev.done').count() == 0)
    pg.keyboard.press('ArrowUp'); pg.wait_for_timeout(200)
    ok('La ficha del revisado dice «✓ Revisado»', pg.locator('.insp .rev.done').count() == 1, pg.locator('.insp .revrow').inner_text())
    pg.keyboard.press('Shift+Enter'); pg.wait_for_timeout(300)
    ok('Mayús Intro lo devuelve a pendiente (sin moverse)', rev(first) == 'pending' and E(f"{S}.sel") == first, rev(first))
    pg.click('.insp .revrow [data-act="revToggle"]'); pg.wait_for_timeout(300)
    ok('El botón también lo marca revisado', rev(first) in ('reviewed', 'listened'))
    E(f"{S}.sel = '{first}'"); refresh(); pg.click('.insp .revrow [data-act="revToggle"]'); pg.wait_for_timeout(300)
    ok('…y pulsado otra vez, pendiente', rev(first) == 'pending')
    sel3 = bass[3:6]; E(f"{S}.multi = new Set({sel3})"); refresh(); pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    ok('Con una selección, Intro marca revisados todos', all(rev(i) in ('reviewed', 'listened') for i in sel3), [rev(i) for i in sel3])
    E(f"{S}.multi = new Set()"); E(f"{S}.sel = '{first}'"); refresh()

    # ---------- Mono / Poly siempre a mano ----------
    ok('La ficha muestra Voz: Mono y Poly', pg.locator('.insp .vrow .vt').count() == 2)
    mode = 'Poly' if E(f"{L}.byId('{first}').payload[32]") == 2 else 'Mono'
    ok('Con borde discontinuo, la de su modo de voz', pg.locator(f'.insp .vrow .vt.hint[data-t="{mode}"]').count() == 1, mode)
    pg.keyboard.press('Alt+KeyM'); pg.wait_for_timeout(300)
    ok('Alt+M pone Mono', 'Mono' in tags(first), tags(first))
    pg.keyboard.press('Alt+KeyP'); pg.wait_for_timeout(300)
    ok('Alt+P pone Poly y quita Mono', 'Poly' in tags(first) and 'Mono' not in tags(first), tags(first))
    pg.click('.insp .vrow .vt[data-t="Poly"]'); pg.wait_for_timeout(300)
    ok('Pulsar la que tiene la quita', 'Poly' not in tags(first) and 'Mono' not in tags(first), tags(first))
    pal = pg.locator('.insp .tagpal .tq').evaluate_all('els => els.map(e => e.dataset.t)')
    ok('La paleta no repite Mono ni Poly', 'Mono' not in pal and 'Poly' not in pal, pal[:8])

    # ---------- sugeridas frente a los de su tipo ----------
    whys = E(f"{bass}.flatMap(i => {L}.tagSuggestions({L}.byId(i), {{ max: 40 }})).map(x => x.why)")
    rel = [w for w in whys if re.search(r'de cada 10 de tus Bass|in 10 of your Bass', w)]
    ok('Hay sugerencias que se comparan con tus bajos', len(rel) >= 1, rel[:2])
    mono = E(f"{L}.tagSuggestions({L}.byId('{first}'), {{ max: 40 }}).filter(x => x.t === 'Mono' || x.t === 'Poly').map(x => x.t)")
    ok('Mono o Poly se sugiere siempre, solo uno', len(mono) == 1 and mono[0] == mode, mono)
    both = E(f"{bass}.some(i => {{ const t = {L}.tagSuggestions({L}.byId(i), {{ max: 40 }}).map(x => x.t); return (t.includes('Dark') && t.includes('Bright')) || (t.includes('Short') && t.includes('Long')); }})")
    ok('Nunca dos contrarias a la vez (Dark y Bright, Short y Long)', not both)

    # ---------- Escucha ----------
    E(f"{S}.multi = new Set({bass[6:10]})"); E('window.__ctpl.A.queueSel()'); pg.wait_for_timeout(400)
    E(f"{S}.multi = new Set()")
    hb = pg.locator('.hero [data-act="revToggle"]')
    ok('Escucha: el botón de revisado, junto a la carpeta', hb.count() == 1 and re.search('INTRO|ENTER', hb.inner_text().upper()), hb.inner_text() if hb.count() else '')
    q0 = E(f"{S}.queue[{S}.qi]")
    vq = pg.locator('.hero .hvoice .vt'); qt = pg.locator('.qtags [data-act="audTag"]').evaluate_all('els => els.map(e => e.dataset.t)')
    ok('Escucha: Mono / Poly arriba, en «Voz», y no entre las rápidas', vq.count() == 2 and 'Mono' not in qt and 'Poly' not in qt, qt)
    pg.screenshot(path=f'/tmp/review_aud_{"en" if EN else "es"}.png')
    pg.keyboard.press('Alt+KeyM'); pg.wait_for_timeout(300)
    ok('Escucha: Alt+M', 'Mono' in tags(q0), tags(q0))
    pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    ok('Escucha: Intro marca revisado y pasa al siguiente', rev(q0) in ('listened', 'reviewed') and E(f"{S}.queue[{S}.qi]") != q0, rev(q0))
    ok('La cola lleva ✓ en el revisado', pg.locator('.queue .qi').first.locator('.revd').count() == 1)
    pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(300)
    ok('Escucha: «✓» en el botón del revisado', pg.locator('.hero .rev.done').count() == 1)
    pg.keyboard.press('Shift+Enter'); pg.wait_for_timeout(300)
    ok('Escucha: Mayús Intro, pendiente otra vez (sin avanzar)', rev(q0) == 'pending' and E(f"{S}.queue[{S}.qi]") == q0, rev(q0))
    pg.keyboard.press('Shift+Slash'); pg.wait_for_timeout(300)
    hl = pg.locator('.modal').inner_text() if pg.locator('.modal').count() else ''
    ok('La ayuda de atajos explica Intro y Alt M / Alt P', ('etiqueta Mono / Poly' in hl or 'Mono / Poly tag' in hl) and ('volver a pendiente' in hl or 'back to pending' in hl), hl[:80])
    ok('Sin errores de JavaScript', not errors, errors[:3])
    b.close()
srv.shutdown()
print(f'{sum(res)} / {len(res)}')
