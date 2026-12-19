# v4.2 · la canción por secciones: otra figura en cada sección, los bloques con su color y su duración, el panel de la
# sección, ideas solo para una sección, límites de los 8 patrones, grabación con patrones de 32 pasos y boceto.
import sys, os, re, threading, http.server, functools, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FAKE_MIDI = re.search(r'FAKE_MIDI = """(.*?)"""', open(os.path.join(ROOT, 'tests', 'browser_test.py')).read(), re.S).group(1)
FILE = sys.argv[1] if len(sys.argv) > 1 else 'Circuit_Tracks_Patch_Library_Editor.html'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.join(ROOT, 'dist'))); threading.Thread(target=srv.serve_forever, daemon=True).start()
res = []; errors = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name + (' · ' + str(extra)[:300] if extra != '' else ''))
S, Z = 'window.__ctpl.S', 'window.__ctpl.solo'; SG = S + '.song'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 1500, 'height': 1100}, accept_downloads=True); ctx.add_init_script(FAKE_MIDI); SEED = int(os.environ.get('SEMILLA', '7'))
    ctx.add_init_script("(() => { let s = %d; Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; })()" % (SEED * 7919))
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); E = pg.evaluate
    pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/{FILE}'); pg.wait_for_selector('.top .brand')
    pg.click('.tabs-main button[data-v="songs"]'); pg.wait_for_selector('#sgTl')
    ms = lambda n=120: pg.wait_for_timeout(n)
    sec = lambda i: E(f'{SG}.sections[{i}]')
    part = lambda t, k: E(f'({SG}.fam.parts?.[{t}] || []).find(x => x.id === "{k}") || null')
    heads = pg.locator('#sgTl [data-act="sgdSec"]')
    def put(t, v):  # elige una figura; si no cabe y se ofrece hacer sitio, lo acepta
        pg.select_option(f'.ssp-fig[data-t="{t}"]', v); ms()
        if pg.locator('.toast.act button').count(): pg.click('.toast.act button'); ms(); return True
        return False
    # canción nueva
    pg.click('[data-act="sgKind"][data-v="melodic"]'); ms()
    ok('Una canción nueva ya cambia de figura en algún momento (Synth 2)', E(f'Object.keys({SG}.fam.parts || {{}}).join()') == '1' and E(f'{SG}.sections.some(x => x.alt?.[1])') and E(f'!{SG}.custom'))
    ok('Bloques: uno por pista y sección, con letra, figura y duración', pg.locator('#sgTl .duo-b.fb').count() == len(E(f'{Z}.cur().runs')) and all(re.search(r'\d+ [cb]\.', x) for x in pg.locator('#sgTl .duo-b.fb small').all_inner_texts()))
    ok('La parte lleva su color, distinto del de la principal', E("""(() => { const c = (s) => getComputedStyle(document.querySelector('#sgTl ' + s)).backgroundColor; return new Set([c('.duo-b.fs.mg'), c('.duo-b.fC'), c('.duo-b.fd.mg')]).size })()""") == 3 and pg.locator('.fb-leg .fC').count() == 1)
    ok('Las notas se dibujan y se repiten con el patrón', E("[...document.querySelectorAll('#sgTl .duo-b u')].every(u => u.style.backgroundImage.startsWith('url(') && parseFloat(u.style.backgroundSize) > 0)"))
    durs = E(f"{Z}.cur().runs.every(r => {{ const c = {Z}.cmp(), N = c.stepsT[r.l], g = r.segs[0]; const bars = (g.to - g.from + 1) * N / 16; return g.bars.length === bars && bars % g.per === 0 && r.segs.reduce((a, x) => a + x.len, 0) === r.len; }})"); ok('La duración sale de los patrones que tocan', durs)
    # cambiar una sección
    pg.click('[data-act="sgStrat"][data-v="verse"]'); ms(); names = E(f'{SG}.sections.map(x => x.id)'); ch = [i for i, x in enumerate(names) if x == 'chorus']; intro = names.index('intro')
    heads.nth(intro).click(); ms(300)
    ok('Clic en la sección: en bucle y elegida en el panel', E(f'{Z}.T.playing') == 'notes' and pg.input_value('.ssp-id') == 'intro' and pg.locator('#sgTl .sg-sec.on').get_attribute('data-i') == str(intro))
    main = E(f'JSON.stringify({SG}.fam.tracks)'); others = E(f'JSON.stringify({SG}.sections.slice(1))')
    room = put(1, 'fig:poly')
    s0 = sec(intro); ok('Intro: Synth 2 toca un arpegio polimétrico, solo ahí; la pista deja de estar callada o suelta', s0.get('alt', {}).get('1') and part(1, s0['alt']['1'])['fig'] == 'poly' and s0['mix'][1] == 'g' and E(f'JSON.stringify({SG}.fam.tracks)') == main and (room or E(f'JSON.stringify({SG}.sections.slice(1))') == others) and E(f'{Z}.T.playing') == 'notes', 'haciendo sitio' if room else 'cabe')
    heads.nth(ch[1]).click(); ms(); ok('Con varios estribillos, se puede elegir si el cambio va a todos', pg.locator('[data-act="sgScopeSet"]').count() == 2)
    pg.click('[data-act="sgScopeSet"][data-v="all"]'); ms(60); room = put(1, 'fig:chords')
    nofit = lambda: pg.locator('.toast').count() and re.search(r'No cabe|fit', pg.inner_text('.toast >> nth=-1'))
    ids = {E(f'{SG}.sections[{i}].alt?.[1]') for i in ch}; ok('Los acordes entran en los tres estribillos', len(ids) == 1 and None not in ids and part(1, ids.pop())['fig'] == 'chords')
    ok('Los patrones caben y se ve cuántos usa', E(f'{Z}.cmp().use[1].n') <= 8 and E(f'{Z}.cmp().use[1].fail.length') == 0 and pg.locator('.ssp-r >> nth=1').locator('.ssp-s8 i:not(.no)').count() == E(f"(() => {{ const u = new Set(); for (const x of {Z}.cur().tl.sections) for (const tr of [x.tracks[1], x.mid?.[1]]) if (tr && tr.key !== 'off') for (let k = tr.from; k <= tr.to; k++) u.add(k); return u.size; }})()"))
    evs = E(f"(() => {{ const c = {Z}.cur(), x = c.tl.sections[{intro}], y = c.tl.sections[{ch[0]}], v = {Z}.cur().tl.sections.find(z => z.id === 'verse'); const f = (q) => JSON.stringify(c.ev.filter(e => e.l === 1 && e.s >= q.start * 16 && e.s < q.start * 16 + 64).map(e => [e.s - q.start * 16, e.n])); return new Set([f(x), f(y), f(v)]).size; }})()"); ok('Cada sección suena distinta', evs == 3)
    pg.keyboard.press('Control+z'); ms(); ok('Ctrl Z: un paso, los tres estribillos', all(not (E(f'{SG}.sections[{i}].alt?.[1]') and part(1, E(f'{SG}.sections[{i}].alt[1]')) and part(1, E(f'{SG}.sections[{i}].alt[1]'))['fig'] == 'chords') for i in ch)); pg.keyboard.press('Control+Shift+z'); ms()
    # niveles, variar, copiar, dado
    r1 = pg.locator('.ssp-r >> nth=1'); r1.locator('[data-v="g"]').click(); ms(); ok('Nivel A: la misma figura con los acordes del groove A (o dice que no cabe)', (sec(ch[1])['mix'][1] == 'g' and sec(ch[0])['mix'][1] == 'g' and E(f'{SG}.sections[{ch[1]}].alt[1]')) or nofit())
    pg.click('[data-act="sgScopeSet"][data-v="one"]'); ms(60)
    was = sec(ch[1])['alt']['1'], part(1, sec(ch[1])['alt']['1'])['seed']; pg.keyboard.press('v'); ms(); now = sec(ch[1])['alt']['1'], part(1, sec(ch[1])['alt']['1'])['seed']
    ok('V: varía la sección elegida y no las demás', (now != was or nofit()) and sec(ch[0])['alt']['1'] == was[0], (was, now))
    pg.select_option('[data-act="sgSecCopy"]', str(intro)); ms(); ok('Copiar de otra sección: sus pistas y sus figuras, con el nombre y los compases de aquí', sec(ch[1])['mix'] == sec(intro)['mix'] and sec(ch[1]).get('alt') == sec(intro).get('alt') and sec(ch[1])['id'] == 'chorus'); pg.keyboard.press('Control+z'); ms()
    pg.locator('.ssp-r >> nth=1').locator('[data-act="sgAltDice"]').click(); ms(); ok('↻: otra figura para esa pista en esa sección', sec(ch[1])['alt'].get('1') is not None)
    pg.select_option('.ssp-fig[data-t="0"]', 'off'); ms(); ok('Silencio en una pista', sec(ch[1])['mix'][0] == '-' and pg.locator('.ssp-r.off').count() >= 1)
    pg.select_option('.ssp-fig[data-t="0"]', 'main'); ms(); ok('…y la principal vuelve', sec(ch[1])['mix'][0] == 'g' and not sec(ch[1]).get('alt', {}).get('0'))
    # límite
    full = None
    for i in range(len(names)):
        heads.nth(i).click(); ms(30); snap = E(f'JSON.stringify([{SG}.sections, {SG}.fam.parts])')
        pg.select_option('.ssp-fig[data-t="1"]', ['fig:lead', 'fig:stab', 'fig:pad', 'fig:arp', 'fig:seq', 'fig:hook', 'fig:dub'][i % 7]); ms(50)
        if E(f'JSON.stringify([{SG}.sections, {SG}.fam.parts])') == snap: full = i; break
    ok('Cuando ya no cabe lo dice y no cambia nada', full is not None and pg.locator('.toast').count() >= 1 and E(f'{Z}.cmp().use[1].fail.length') == 0 and E(f'{Z}.cmp().use[1].steps') == 32, full)
    made = pg.locator('.toast.act button').count() > 0
    if made:
        pick = E(f'{SG}.sections.length'); pg.click('.toast.act button'); ms(); ok('Hacer sitio: la figura entra y todo cabe', E(f'JSON.stringify([{SG}.sections, {SG}.fam.parts])') != snap and E(f'{Z}.cmp().use[1].fail.length') == 0 and sec(full).get('alt', {}).get('1')); pg.keyboard.press('Control+z'); ms(); ok('…en un solo paso de deshacer', E(f'JSON.stringify([{SG}.sections, {SG}.fam.parts])') == snap)
    ok('…y la lista vuelve a decir lo que suena', pg.input_value('.ssp-fig[data-t="1"]') == ('off' if sec(full)['mix'][1] == '-' else 'part:' + sec(full)['alt']['1'] if sec(full).get('alt', {}).get('1') else 'main'))
    pat8 = E(f"{Z}.cmp().tracks.map((x, t) => [x.length, x.every(p => p.steps === {Z}.cmp().stepsT[t])])"); ok('Siempre 8 patrones por pista, todos de la misma longitud', all(x == [8, True] for x in pat8))
    for _ in range(40):
        if pg.locator('[data-act="sgUndo"]').is_disabled() or E(f'!{SG}.custom'): break
        pg.keyboard.press('Control+z'); ms(15)
    # ideas solo en una sección
    heads.nth(ch[0]).click(); ms(); pg.click('[data-act="sgLaneSel"][data-t="1"]'); ms()
    ok('Clic en el nombre: ideas para esa pista en esa sección', pg.locator('[data-act="sgIdeaSec"][data-v="1"].on').count() == 1 and pg.locator('.sg-card').count() == 8)
    want = E(f'JSON.stringify({Z}.ideas().cards[2].pats.map(p => p.notes))'); before = E(f'JSON.stringify({SG}.fam.tracks)'); alt0 = sec(ch[0]).get('alt'); pg.click('.sg-card[data-i="2"]'); ms()
    k = sec(ch[0])['alt']['1']; ok('La idea entra solo en esa sección, con las notas de la tarjeta', json.dumps(json.loads(want)) == json.dumps([x['notes'] for x in part(1, k)['pats'][1:3]]) and E(f'JSON.stringify({SG}.fam.tracks)') == before and sec(ch[1]).get('alt', {}).get('1') != k and pg.locator('.sg-card.on[data-i="2"]').count() == 1)
    pg.click('.sg-card[data-i="4"]'); ms(); pg.click('.sg-card[data-i="0"]'); ms(); ok('«La de antes» la devuelve', (sec(ch[0]).get('alt') or {}) == (alt0 or {}), (sec(ch[0]).get('alt'), alt0))
    pg.click('.sg-card[data-i="3"]'); ms(); pg.click('[data-act="sgEditLane"]'); ms(250); ok('Editar notas: abre la figura de esa sección', E(f'{S}.view') == 'patterns' and pg.locator('[data-act="patToSong"][data-sec]').count() == 1)
    pg.locator('.pg-row').nth(2).locator('.pg-c').nth(7).click(); ms(); ns = E(f"JSON.stringify({S}.pat.notes.filter(e => e.t < 16).map(e => [e.t, e.n]))"); tr = E(f'JSON.stringify({SG}.fam.tracks)'); pg.click('[data-act="patToSong"][data-sec]'); ms(250)
    ok('…y vuelve solo a esa sección', E(f'{S}.view') == 'songs' and E(f'JSON.stringify({SG}.fam.tracks)') == tr and E(f"JSON.stringify({SG}.fam.parts[1].find(x => x.id === {SG}.sections[{ch[0]}].alt[1]).pats[1].notes.map(e => [e.t, e.n]))") == ns)
    pg.click('[data-act="sgIdeaSec"][data-v="0"]'); ms(); alts = E(f'JSON.stringify({SG}.sections.map(x => x.alt || 0))'); pg.click('.sg-card[data-i="1"]'); ms(); ok('Una idea para toda la canción cambia la principal y respeta las de cada sección', E(f'JSON.stringify({SG}.sections.map(x => x.alt || 0))') == alts and E(f'JSON.stringify({SG}.fam.tracks)') != tr)
    # la batería entera en una sección
    heads.nth(ch[0]).click(); pg.click('[data-act="sgIdeaTab"][data-v="drums"]'); ms(); pg.click('[data-act="sgIdeaSec"][data-v="1"]'); ms(); pg.click('.sg-card[data-i="1"]'); ms(); d = sec(ch[0]); ok('La tarjeta de la batería dibuja las cuatro pistas', E("new Set([...document.querySelectorAll('.sg-card')[0].querySelectorAll('rect')].map(r => r.getAttribute('y'))).size") >= 3); ok('La batería entera, solo en esa sección', all(d.get('alt', {}).get(str(t)) for t in (4, 5, 6, 7) if d['mix'][t] != '-') or pg.locator('.toast').count(), d)
    # tabla, candado y canción nueva
    pg.click('.sg-edbar [data-act="sgEdit"]'); ms(); ok('La tabla de la estructura enseña las figuras de cada sección', pg.locator('.sg-edc.fC, .sg-edc.fD').count() >= 1); pg.click('.sg-edbar [data-act="sgEdit"]'); ms()
    figs = E(f'JSON.stringify(Object.values({SG}.fam.parts).flat().map(x => x.id))'); n0 = E(f"JSON.stringify({SG}.fam.parts[1][0].pats[1].notes)"); secs = E(f'JSON.stringify({SG}.sections)'); pg.click('[data-act="sgPats"]'); ms()
    ok('Otros patrones: las mismas figuras en las mismas secciones, con otras notas', E(f'JSON.stringify({SG}.sections)') == secs and E(f'JSON.stringify(Object.values({SG}.fam.parts).flat().map(x => x.id))') == figs)
    pg.click('[data-act="sgNew"]'); ms(); ok('Otra canción con tu estructura: las figuras por sección siguen', E(f'{SG}.custom') is True and E(f'JSON.stringify({SG}.sections)') == secs and E(f"JSON.stringify({SG}.fam.parts[1][0].pats[1].notes)") != n0)
    # cambios entre secciones
    pg.click('[data-act="sgStrat"][data-v="dj"]'); ms(); pg.select_option('select[data-k="vary"]', '0'); ms(); ok('Ninguno: solo los grooves A y B', not E(f'!!{SG}.fam.parts') and not E(f'{SG}.sections.some(x => x.alt)') and pg.locator('#sgTl .fC').count() == 0)
    pg.click('[data-act="sgNew"]'); ms(); ok('…también en la canción siguiente', not E(f'!!{SG}.fam.parts'))
    pg.select_option('select[data-k="vary"]', '2'); ms(); ok('Muchos: melodía, y bajo o percusión', len(E(f'Object.keys({SG}.fam.parts)')) >= 2 and len(E(f'{SG}.fam.parts[1]')) >= 1, E(f"Object.entries({SG}.fam.parts).map(([t, l]) => t + ':' + l.map(x => x.fig)).join(' ')"))
    pg.click('.sg-lock[data-i="1"]'); keep = E(f'JSON.stringify({SG}.fam.parts[1].map(x => x.pats))'); pg.click('[data-act="sgNew"]'); ms(); ok('Con candado, la pista conserva también las figuras de sus secciones', E(f'JSON.stringify({SG}.fam.parts?.[1]?.map(x => x.pats) || 0)') == keep or E(f'{SG}.fam.parts?.[1]?.length') < len(json.loads(keep))); pg.click('.sg-lock[data-i="1"]')
    pg.click('.sg-lock[data-i="1"]'); keep = E(f'JSON.stringify([{SG}.fam.parts[1].map(x => x.pats), {SG}.sections.map(x => x.alt?.[1] || 0)])') if E(f'!!{SG}.fam.parts?.[1]') else None
    pg.select_option('select[data-k="vary"]', '1'); ms(); pg.select_option('select[data-k="vary"]', '2'); ms(); ok('Repartir otra vez respeta la pista con candado', keep is None or E(f'JSON.stringify([{SG}.fam.parts[1].map(x => x.pats), {SG}.sections.map(x => x.alt?.[1] || 0)])') == keep); pg.click('.sg-lock[data-i="1"]')
    # ← → por secciones y clic en un bloque
    pg.keyboard.press('Escape'); heads.nth(2).click(); ms(); pg.keyboard.press('ArrowRight'); ms(); s3 = E(f'{Z}.cur().tl.sections[3]'); ok('→ con una sección en bucle: la siguiente', E(f'{Z}.T.sel') == {'from': s3['start'] * 16, 'to': (s3['start'] + s3['bars']) * 16} and E(f'{S}.sgSec') == 3); pg.keyboard.press('ArrowLeft'); ms(); ok('← la anterior', E(f'{S}.sgSec') == 2)
    r = E(f"(() => {{ const i = {Z}.cur().runs.findIndex(x => x.l === 1 && x.len >= 256); return [i, {Z}.cur().runs[i]]; }})()"); box = pg.locator(f'#sgTl .duo-b[data-r="{r[0]}"]').bounding_box(); pg.mouse.click(box['x'] + box['width'] * 0.6, box['y'] + 20); ms(); sel = E(f'{Z}.T.sel'); g = r[1]['segs'][0]; ps = max(g['per'], len(g['bars'])) * 16
    ok('Clic en medio de un bloque: suena esa vuelta de su patrón', sel['to'] - sel['from'] == ps and sel['from'] <= r[1]['s'] + r[1]['len'] * 0.6 < sel['to'] and E(f'{S}.sgLane') == 1 and pg.locator('#sgTl .duo-b.cur').count() == 1, (sel, ps))
    # boceto: cada figura con su sonido
    pg.keyboard.press('Escape'); ok('Boceto: los sonidos cambian con la figura', E(f"new Set({Z}.cur().ev.filter(e => e.l === 1).map(e => e.k)).size") >= 1 and E(f"{Z}.cur().ev.filter(e => e.l > 3).every(e => e.k === undefined)"))
    # hoja, proyecto, guardar y recargar
    with pg.expect_download() as d: pg.click('button[data-act="sgSheet"]')
    txt = open(d.value.path(), encoding='utf-8').read(); ok('Hoja de ruta: qué guarda cada patrón de cada pista', re.search(r'Synth 2\s+(16|32) (pasos|steps)', txt) and ' C ' in txt, re.search(r'Synth 2\s+\d\d.*', txt)[0])
    r = E(f"(async () => {{ const d = await {Z}.project(), c = {Z}.cmp(); return [d.length, c.stepsT]; }})()"); ok('El proyecto se escribe con la longitud de cada pista', r[0] == 160780)
    keep = E(f'JSON.stringify([{SG}.sections, {SG}.fam.parts])'); pg.click('[data-act="sgSongSave"]'); pg.wait_for_selector('#sgSongName'); pg.fill('#sgSongName', 'Por secciones'); pg.click('.modal .btn.primary'); ms(200); pg.click('[data-act="sgNew"]'); ms(); pg.click('[data-act="sgSongOpen"]'); ms(); ok('Guardar y abrir: con sus figuras', E(f'JSON.stringify([{SG}.sections, {SG}.fam.parts])') == keep)
    ms(700); pg.reload(); pg.wait_for_selector('.top .brand'); pg.click('.tabs-main button[data-v="songs"]'); pg.wait_for_selector('#sgTl'); ok('…y al recargar', E(f'JSON.stringify([{SG}.sections, {SG}.fam.parts])') == keep)
    # grabar con una pista de 32 pasos
    pg.click('.tabs-main button[data-v="device"]'); pg.click('button[data-act="midiConnect"]'); ms(300); pg.click('.tabs-main button[data-v="songs"]'); pg.wait_for_selector('#sgTl')
    for _ in range(12):
        if 32 in E(f'{Z}.cmp().stepsT'): break
        pg.click('[data-act="sgNew"]'); ms(60)
    k0 = E(f"(() => {{ const c = {Z}.cmp(); return [0,1,2,3,4,5,6,7].find(k => c.stepsT.some((n, t) => n === 32 && c.tracks[t][k].notes.length)); }})()"); pg.click('button[data-act="sgRec"]'); pg.wait_for_selector('.modal'); head = pg.inner_text('.modal'); pg.click('.modal .btn.primary'); pg.wait_for_selector('.modal h3:has-text("1")'); one = pg.inner_text('.modal')
    ok('Grabar: dice qué pista va a 32 pasos', re.search(r'(Synth|Drum) \d.*: 32 (pasos|steps)', head) and (k0 != 0 or 'Duplicate' in one), k0)
    if k0 == 0:
        E('window.__midiSent.length = 0'); pg.click('.modal .btn.primary'); ms(250); pg.wait_for_function('!window.__ctpl.S.recording', timeout=15000); sent = E('window.__midiSent'); ok('…y esa pasada dura 32 pasos', sum(1 for a in sent if a == [0xF8]) == 192 and sent[-1] == [0xFC])
    pg.wait_for_selector('.modal'); pg.click('.modal .btn >> nth=0'); ms(200)
    if pg.locator('.modal').count(): pg.click('.modal .btn'); ms()
    # con Circuit Tracks no viajan cambios de programa
    E('window.__midiSent.length = 0'); heads.nth(2).click(); ms(700); ok('En Circuit Tracks no se mandan cambios de programa', not any((a[0] & 0xF0) == 0xC0 for a in E('window.__midiSent')) and any((a[0] & 0xF0) == 0x90 for a in E('window.__midiSent'))); pg.keyboard.press('Space'); ms()
    ok('Sin errores de JavaScript', not errors, errors[:3])
    b.close()
print(f'{sum(res)}/{len(res)} comprobaciones superadas'); srv.shutdown(); sys.exit(0 if all(res) else 1)
