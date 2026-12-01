# v3.15 · La frase de prueba es de cada patch: elegir otra (cualquier estilo generado, fija o tu patrón) solo cambia
# la de ese patch y se recuerda; opciones del generador en Escucha y en la ficha; «Otra variación» (botón y N) con
# cualquier frase generada; «Para todos tus Pad»; un pad puede sonar con un motivo melódico.
# Equipo SIMULADO (el FAKE_MIDI de browser_test.py). Uso: python3 tests/phrasepick_ui.py [html de dist/]
import sys, os, re, threading, http.server, functools
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FAKE_MIDI = re.search(r'FAKE_MIDI = """(.*?)"""', open(os.path.join(ROOT, 'tests', 'browser_test.py')).read(), re.S).group(1)
FILE = sys.argv[1] if len(sys.argv) > 1 else 'Circuit_Tracks_Patch_Library_Editor.html'
EN = FILE.endswith('_EN.html')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8785), functools.partial(Q, directory=os.path.join(ROOT, 'dist'))); threading.Thread(target=srv.serve_forever, daemon=True).start()
res = []; errors = []
def ok(name, cond, extra=''): res.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name + (' · ' + str(extra) if extra != '' else ''))
DORIAN = {0, 2, 3, 5, 7, 9, 10}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1500, 'height': 1000}); ctx.add_init_script(FAKE_MIDI)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    E = pg.evaluate
    pg.goto('http://127.0.0.1:8785/' + FILE); pg.wait_for_selector('.top .brand')
    pg.set_input_files('#dirIn', os.path.join(ROOT, 'tests', 'out')); pg.wait_for_selector('.modal', timeout=60000); pg.click('.modal .btn'); pg.wait_for_timeout(300)
    pg.click('.tabs-main button[data-v="device"]'); pg.click('button[data-act="midiConnect"]'); pg.wait_for_timeout(300)
    L = 'window.__ctpl.lib'
    idOf = lambda n: E(f"{L}.faces().find(p => p.name === '{n}').id")
    pad, bass, lead, pad2 = idOf('Dark Pad'), idOf('Lead Bass'), idOf('Neon Lead'), idOf('Pad B1')
    E(f"(async () => {{ const L = {L}; await L.setCategory(['{pad}', '{pad2}'], 'pad'); await L.setCategory(['{bass}'], 'bass'); await L.setCategory(['{lead}'], 'lead'); }})()"); pg.wait_for_timeout(300)
    plan = lambda i: E(f"(() => {{ const t = window.__ctpl.testPlan('{i}'); return {{ src: t.src, scope: t.rec.scope, style: t.pat && t.pat.style, scale: t.pat && t.pat.scale, steps: t.steps, notes: (t.pat ? t.pat.notes : t.ph.notes).map(x => [x.t, x.n, x.d]), root: t.pat ? t.pat.root : null }}; }})()")
    own = lambda i: E(f"(() => {{ const r = {L}.rootOf({L}.byId('{i}')); return ({L}.settings.phraseFor || {{}})[r.id] || null; }})()")
    cur = lambda: E("window.__ctpl.S.queue[window.__ctpl.S.qi]")
    E("window.__ctpl.S.autoPlay = false")
    E(f"(() => {{ const S = window.__ctpl.S; S.multi = new Set(['{pad}', '{bass}', '{lead}']); }})()"); E('window.__ctpl.A.queueSel()'); pg.wait_for_timeout(400)
    while cur() != pad: E('window.__ctpl.A.qstep({ dataset: { d: 1 } })'); pg.wait_for_timeout(150)

    # ---------- un pad, con un motivo melódico, solo él ----------
    ok('Un pad suena de entrada con su estilo (Pad sostenido)', plan(pad)['style'] == 'pad' and plan(pad)['scope'] == 'auto', plan(pad)['style'])
    tool = pg.locator('select.phtool[data-act="phPick"]')
    ok('El selector de Escucha es el de este patch', tool.count() == 1 and tool.input_value() == 'auto')
    ok('Ofrece todos los estilos, no solo los de su categoría', tool.locator('option[value^="gen:"]').count() >= 12)
    tool.select_option('gen:lead'); pg.wait_for_timeout(300)
    ok('Elegir «Motivo melódico» para el pad lo cambia', plan(pad)['style'] == 'lead' and plan(pad)['scope'] == 'own', plan(pad))
    ok('…se recuerda para ese sonido', (own(pad) or {}).get('style') == 'lead')
    ok('…y lo dice («Solo para este patch»)', ('This patch only' if EN else 'Solo para este patch') in pg.locator('.tbox').text_content())
    E('window.__ctpl.A.qstep({ dataset: { d: 1 } })'); pg.wait_for_timeout(300)
    ok('El siguiente de la cola sigue con su frase (el bajo con la suya)', cur() == bass and plan(bass)['scope'] == 'auto' and plan(bass)['style'] != 'lead', plan(bass)['style'])
    ok('…y su selector está en «Automática»', pg.locator('select.phtool').input_value() == 'auto')
    E('window.__ctpl.A.qstep({ dataset: { d: -1 } })'); pg.wait_for_timeout(300)
    ok('Al volver al pad, su motivo sigue ahí', cur() == pad and pg.locator('select.phtool').input_value() == 'gen:lead')

    # ---------- opciones del generador ahí mismo ----------
    ok('Opciones de la frase en Escucha (escala, tónica, pasos, notas, duración, swing)', pg.locator('.tbox .phopts select[data-act="phSet"]').count() == 6)
    pg.select_option('.tbox select[data-act="phSet"][data-k="scale"]', 'dorian'); pg.wait_for_timeout(300)
    pl = plan(pad)
    ok('Escala dórica: las notas caen en la escala', pl['scale'] == 'dorian' and all(((n - pl['root']) % 12) in DORIAN for _, n, _ in pl['notes']), pl['notes'][:6])
    ok('…sin perder el estilo elegido', pl['style'] == 'lead')
    n0 = plan(pad)['notes']
    pg.click('.tbox [data-act="autoNext"]'); pg.wait_for_timeout(300)
    ok('«Otra variación» también con una frase elegida', plan(pad)['notes'] != n0 and own(pad)['var'] == 1 and plan(pad)['scale'] == 'dorian')
    pg.locator('body').click(position={'x': 5, 'y': 700}); pg.keyboard.press('n'); pg.wait_for_timeout(300)
    ok('N: otra variación (solo de este patch)', own(pad)['var'] == 2 and own(bass) is None)
    pg.select_option('.tbox select[data-act="phSet"][data-k="steps"]', '32'); pg.wait_for_timeout(300)
    ok('Pasos: 32', plan(pad)['steps'] == 32)
    pg.select_option('.tbox select[data-act="phSet"][data-k="gate"]', '0.95'); pg.wait_for_timeout(300)
    ok('Duración larga: notas más largas', own(pad)['gate'] == 0.95 and max(d for _, _, d in plan(pad)['notes']) >= 1)
    pg.select_option('.tbox select[data-act="phSet"][data-k="root"]', '2'); pg.wait_for_timeout(300)
    t = E(f"(() => {{ const t = window.__ctpl.testPlan('{pad}'); return {{ pad: t.pad, root: t.pat.root }}; }})()")
    ok('Tónica Re: el patrón y el primer pad pasan a Re', t['root'] == 2 and t['pad'] % 12 == 2, t)
    E('window.__midiSent.length = 0'); pg.keyboard.press('Space'); pg.wait_for_timeout(700)
    first = E("(() => { const on = window.__midiSent.find(a => (a[0] & 0xF0) === 0x90 && a[2] > 0); return on ? on[1] : null; })()")
    want = E(f"(() => {{ const t = window.__ctpl.testPlan('{pad}'); const n = t.ph.notes.slice().sort((a, b) => a.t - b.t)[0]; return n.n + (t.ph.base || 0) + t.root; }})()")
    ok('Escuchar toca la frase elegida', first is not None and first == want, (first, want))
    E('window.__ctpl.A.audStop()'); pg.screenshot(path=f'/tmp/phrasepick_aud_{"en" if EN else "es"}.png')

    # ---------- frase fija y volver a la automática ----------
    E('window.__ctpl.A.qstep({ dataset: { d: 1 } })'); pg.wait_for_timeout(300)
    pg.locator('select.phtool').select_option('fixed:test'); pg.wait_for_timeout(300)
    ok('Una frase fija para el bajo (Nota sola)', plan(bass)['src'] == 'fixed' and own(bass) == {'src': 'fixed', 'key': 'test'})
    ok('…sin opciones del generador', pg.locator('.tbox .phopts').count() == 0)
    pg.click('.tbox [data-act="phAuto"]'); pg.wait_for_timeout(300)
    ok('«Automática» la devuelve a su estilo', own(bass) is None and plan(bass)['src'] == 'gen' and plan(bass)['scope'] == 'auto')
    ok('…y el pad sigue con lo suyo', plan(pad)['style'] == 'lead')

    # ---------- para todos tus Pad ----------
    E('window.__ctpl.A.qstep({ dataset: { d: -1 } })'); pg.wait_for_timeout(300)
    ok('Antes, otro pad suena con el estilo de pad', plan(pad2)['style'] == 'pad')
    pg.click('.tbox [data-act="phCatSet"]'); pg.wait_for_timeout(300)
    cat = E(f"({L}.settings.phraseCat || {{}}).pad || null")
    ok('«Para todos tus Pad» guarda la frase para la categoría', cat and cat['style'] == 'lead' and cat['scale'] == 'dorian' and 'var' not in cat, cat)
    ok('…el otro pad suena con ella', plan(pad2)['style'] == 'lead' and plan(pad2)['scope'] == 'cat')
    ok('…y este pasa a seguirla', own(pad) is None and plan(pad)['scope'] == 'cat')
    ok('…el bajo, no', plan(bass)['style'] != 'lead')
    pg.click('.tbox [data-act="phCatDel"]'); pg.wait_for_timeout(300)
    ok('«Quitar para todos» devuelve los pads a su estilo', plan(pad2)['style'] == 'pad' and plan(pad)['style'] == 'pad')

    # ---------- en la ficha, lo mismo ----------
    E(f"window.__ctpl.S.sel = '{lead}'; window.__ctpl.S.ctab = 'anatomy'"); pg.click('.tabs-main button[data-v="library"]'); pg.wait_for_timeout(300)
    fsel = pg.locator('.isec .tbox select[data-act="phPick"]')
    ok('La ficha tiene el selector de la frase de ese patch', fsel.count() == 1)
    fsel.select_option('gen:pad'); pg.wait_for_timeout(300)
    ok('Un lead con «Pad sostenido» desde la ficha', plan(lead)['style'] == 'pad' and own(lead)['style'] == 'pad' and plan(bass)['style'] != 'pad')
    ok('…con sus opciones', pg.locator('.isec .tbox .phopts select').count() == 6)
    pg.click('.isec .tbox [data-act="autoAttach"]'); pg.wait_for_timeout(400)
    ok('Adjuntarla: el patrón adjunto pasa a mandar', plan(lead)['src'] == 'att' and own(lead) is None)
    ok('Textos en el idioma de la página', ('Attached pattern' if EN else 'Patrón adjunto') in pg.locator('.isec .tbox').text_content())
    pg.screenshot(path=f'/tmp/phrasepick_{"en" if EN else "es"}.png')
    ok('Sin errores de JavaScript', not errors, errors[:3])
    b.close()
print(f'{sum(res)}/{len(res)} correctas')
sys.exit(0 if all(res) else 1)
