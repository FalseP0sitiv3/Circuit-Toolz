"""v2.15–2.17: Circuit Rhythm + Circuit Tracks con las DOS Circuits simuladas por USB: la canción troceada por patrones, un
clic en un trozo lo pone en bucle en las dos, lo siguiente entra al acabar la vuelta (o en el compás), ← → - +, silencio y
solo, ★ guardar loops y lanzarlos (teclas 1–9), un puerto por Circuit con «Probar», arrancar los dos proyectos con el reloj
común, proyecto de Circuit Rhythm en el pack, .mid, código y la canción y los loops compartidos con la herramienta de
Circuit Tracks abierta en el mismo navegador. Datos SINTÉTICOS.
Uso: python3 tests/duo_ui.py dist/Circuit_Rhythm_Sample_Library.html (sirve la raíz del repositorio)"""
import os, re, json, struct, sys, threading, http.server, functools
from playwright.sync_api import sync_playwright

HTML = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'dist/Circuit_Rhythm_Sample_Library.html')
EN = '_EN' in HTML
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); REPO = os.path.dirname(ROOT)
TFILE = 'Circuit_Tracks_Patch_Library_Editor' + ('_EN' if EN else '') + '.html'
HAS_TRACKS = os.path.exists(os.path.join(REPO, 'circuit-tracks', 'dist', TFILE))
T = lambda es, en: en if EN else es
MOCK = r"""
(() => {
  const mk = (id, name, log) => ({ id, name, state: 'connected', send: (b, at) => log.push([Array.from(b), at ?? performance.now()]) });
  window.__rhSent = []; window.__trSent = [];
  const outs = new Map([['o1', mk('o1', 'Circuit Rhythm MIDI', window.__rhSent)], ['o2', mk('o2', 'Circuit Tracks MIDI', window.__trSent)]]);
  const ins = new Map([['i1', { id: 'i1', name: 'Circuit Rhythm MIDI', state: 'connected', onmidimessage: null, addEventListener() {}, removeEventListener() {} }], ['i2', { id: 'i2', name: 'Circuit Tracks MIDI', state: 'connected', onmidimessage: null, addEventListener() {}, removeEventListener() {} }]]);
  navigator.requestMIDIAccess = async () => ({ outputs: outs, inputs: ins, onstatechange: null });
})();"""
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8796), functools.partial(Q, directory=REPO)); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:8796/'
rel = os.path.relpath(HTML, REPO).replace(os.sep, '/')
checks = []; errors = []
def ok(c, m, extra=''): checks.append(bool(c)); print(('  ✓ ' if c else '  ✗ ') + m + (' · ' + str(extra) if extra != '' else ''))
def smf(b):
    fmt, ntrk = struct.unpack('>HH', b[8:12]); i = 14; names = []
    for _ in range(ntrk):
        ln = struct.unpack('>I', b[i + 4:i + 8])[0]; ch = b[i + 8:i + 8 + ln]; m = re.search(rb'\xff\x03(.)', ch)
        names.append(ch[m.end():m.end() + m.group(1)[0]].decode() if m else ''); i += 8 + ln
    return fmt, ntrk, names

with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = br.new_context(viewport={'width': 1700, 'height': 1050}, accept_downloads=True, permissions=['clipboard-read', 'clipboard-write']); ctx.add_init_script(MOCK)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    E = pg.evaluate; D = 'window.__crsl.duo'
    pg.goto(BASE + rel); pg.wait_for_function('window.__crsl && window.__crsl.duo')
    E("localStorage.clear()")
    E("(async () => { await window.__crsl.newPack(); })()"); pg.wait_for_timeout(200)
    pg.click('.tab[data-view="device"]'); pg.click('[data-act="midi-connect"]'); pg.wait_for_timeout(300)
    pg.click('.tab[data-view="songs"]'); pg.wait_for_timeout(200)
    ok(pg.locator('[data-act="song-mode"]').count() == 2 and pg.locator('.duo-mode').inner_text().count('Circuit Rhythm') == 2 and pg.locator('.arrgrid').count() == 1, '06 Canciones: «Circuit Rhythm» o «Circuit Rhythm + Circuit Tracks»')
    pg.click('[data-act="song-mode"][data-v="duo"]'); pg.wait_for_selector('.duo-grid')
    ok(pg.locator('.duo-grid .duo-l').count() == 13 and pg.locator('.duo-grp').count() == 2 and 'Circuit Tracks MIDI' in pg.locator('.duo-grp').nth(1).inner_text(), '13 carriles que suenan en dos grupos, con el puerto de cada Circuit')
    ok(E("window.__crsl.S.songMode") == 'duo', 'Recuerda el modo')
    outs = E(f"(() => {{ const o = {D}.outs(); return [o.rhythm?.id, o.tracks?.id, o.same]; }})()")
    ok(outs == ['o1', 'o2', False] and pg.locator('select.duo-port').count() == 2, 'Salidas: cada Circuit por su puerto (elegido solo)', outs)
    pg.click('button.strat[data-v="dj"]'); pg.wait_for_timeout(150); pg.select_option('[data-mu="steps"]', '32'); pg.wait_for_timeout(200)
    st = E(f"{D}.st()"); plan = E(f"(() => {{ const c = {D}.cur(); return {{ bars: c.plan.bars, scenes: c.plan.scenes.length, secs: c.plan.sections.map(x => [x.id, x.start, x.bars]) }}; }})()")
    ok(plan['bars'] % 4 == 0 and plan['bars'] >= 96 and plan['scenes'] <= 16, 'DJ: múltiplos de 4 compases y 16 escenas como mucho', plan['bars'])
    nb = pg.locator('.duo-b').count()
    ok(nb > 100 and nb == E(f"{D}.cur().blocks.filter(x => ![5, 6, 11].includes(x.l)).length"), 'La canción troceada: un bloque por patrón y carril', nb)
    ok(pg.locator('details.duo-dev:not([open])').count() == 1, 'Lo de guardar en las Circuits va plegado')
    pg.screenshot(path=f'/tmp/duo_rhythm_top_{"en" if EN else "es"}.png')

    # probar cada Circuit
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    pg.click('[data-act="duo-test"][data-v="rhythm"]'); pg.click('[data-act="duo-test"][data-v="tracks"]'); pg.wait_for_timeout(100)
    rn = [m for m, _ in E("window.__rhSent") if (m[0] & 0xF0) == 0x90]; tn = [m for m, _ in E("window.__trSent") if (m[0] & 0xF0) == 0x90]
    ok(rn == [[0x90, 60, 112]] and [0x99, 60, 112] in tn, '«Probar»: un golpe en cada Circuit, por su puerto', (rn, tn))

    # un trozo en bucle
    di = [i for i, s in enumerate(plan['secs']) if s[0] == 'drop'][0]; drop = plan['secs'][di]
    blk = E(f"(() => {{ const b = {D}.cur().blocks.find(x => x.l === 0 && x.s >= {drop[1] * 16} && x.slot !== 7); return [b.s, b.s + b.len]; }})()")
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    pg.click(f'.duo-b[data-a="{blk[0]}"][data-b="{blk[1]}"] >> nth=0'); pg.wait_for_timeout(1200)
    ok(E(f"{D}.T.sel") == {'from': blk[0], 'to': blk[1]} and E(f"{D}.T.segs.map(x => x.clip)") == [{'kind': 'song', 'from': blk[0], 'to': blk[1]}] and E(f"{D}.T.playing") == 'notes', 'Clic en un bloque: ese trozo en bucle', blk)
    rs = E("window.__rhSent"); ts = E("window.__trSent")
    rn = [m for m, _ in rs if (m[0] & 0xF0) == 0x90]; tn = [m for m, _ in ts if (m[0] & 0xF0) == 0x90]
    ok(rn and all(m[1] == 60 for m in rn) and any(m[0] == 0x99 for m in tn) and any(m[0] == 0x90 for m in tn), 'Suenan las dos: batería a Circuit Rhythm (nota 60) y bajo, lead y Drum 1–4 a Circuit Tracks', (len(rn), len(tn)))
    ok(not any(m[0] in (0xFA, 0xF8) for m, _ in rs + ts), 'Sin transporte al escuchar')
    ok(pg.locator('.duo-sel').count() == 1 and not pg.locator('#duo-line').is_hidden() and re.search(T('compás', 'bar'), pg.locator('#duo-pos').inner_text()), 'Se ve el trozo y dónde suena', pg.locator('#duo-pos').inner_text())
    n = blk[1] - blk[0]
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(100)
    segs = E(f"{D}.T.segs"); cur = E(f"{D}.T.player.cursor")
    ok(E(f"{D}.T.sel") == {'from': blk[1], 'to': blk[1] + n} and len(segs) == 2 and segs[1]['at'] >= cur and (segs[1]['at'] - segs[0]['at']) % n == 0, '→: el trozo siguiente entra al acabar la vuelta', (segs, cur))
    pg.keyboard.press('ArrowLeft'); pg.keyboard.press('+'); pg.wait_for_timeout(100)
    ok(E(f"{D}.T.sel") == {'from': blk[0], 'to': blk[0] + 2 * n}, '← y +: vuelve y el doble de largo')
    pg.keyboard.press('-'); pg.wait_for_timeout(100)
    pg.click('[data-act="duo-quant"][data-v="bar"]'); pg.click(f'.duo-bar[data-k="{drop[1] + 1}"]'); pg.wait_for_timeout(100)
    segs = E(f"{D}.T.segs")
    ok(E(f"{D}.T.sel") == {'from': (drop[1] + 1) * 16, 'to': (drop[1] + 3) * 16} and (segs[-1]['at'] - segs[-2]['at']) % 16 == 0 and segs[-1]['at'] - E(f"{D}.T.player.cursor") <= 16, 'Regla: 2 compases; «en el compás» entra en el compás siguiente', segs)
    pg.click('[data-act="duo-quant"][data-v="loop"]')
    pg.click(f'.arrsec[data-act="duo-sec"][data-i="{di}"]'); pg.wait_for_timeout(100)
    ok(E(f"{D}.T.sel") == {'from': drop[1] * 16, 'to': (drop[1] + drop[2]) * 16}, 'Clic en una sección: la sección entera')
    pg.click(f'.duo-b[data-a="{blk[0]}"][data-b="{blk[1]}"] >> nth=0'); pg.wait_for_timeout(100)

    # cambiar mientras suena
    k0 = E(f"JSON.stringify({D}.cur().fam.lanes[1])"); pg.click('[data-act="mu-dice"][data-i="1"]'); pg.wait_for_timeout(200)
    ok(E(f"JSON.stringify({D}.cur().fam.lanes[1])") != k0 and E(f"{D}.T.playing") == 'notes', '↻ otra palma sin parar')
    pg.click('[data-act="duo-mute"][data-i="0"]'); E("window.__rhSent.length = 0"); pg.wait_for_timeout(700)
    ok(not any((m[0] & 0xF0) == 0x90 and (m[0] & 15) == 0 for m, _ in E("window.__rhSent")) and pg.locator('.duo-l.muted').count() == 1, 'Silenciar el kick')
    pg.click('[data-act="duo-mute"][data-i="0"]')
    pg.click('[data-act="duo-mute"][data-i="8"]', modifiers=['Shift']); E("window.__rhSent.length = 0; window.__trSent.length = 0"); pg.wait_for_timeout(900)
    rn = [m for m, _ in E("window.__rhSent") if (m[0] & 0xF0) == 0x90]; tn = [m for m, _ in E("window.__trSent") if (m[0] & 0xF0) == 0x90]
    ok(E(f"{D}.T.solo") == 8 and not rn and {m[0] & 15 for m in tn} <= {st['tch'][0] - 1}, 'Mayús+clic: solo el bajo (Synth 1)', ({m[0] & 15 for m in tn}, len(rn)))
    pg.click('[data-act="duo-mute"][data-i="8"]', modifiers=['Shift'])
    k1 = E(f"JSON.stringify({D}.cur().fam.lanes[1])"); h0 = E(f"JSON.stringify({D}.cur().fam.lanes[2])"); pg.click('[data-act="mu-lock"][data-i="2"]'); pg.keyboard.press('p'); pg.wait_for_timeout(200)
    ok(E(f"JSON.stringify({D}.cur().fam.lanes[2])") == h0 and E(f"JSON.stringify({D}.cur().fam.lanes[1])") != k1 and E(f"{D}.T.playing") == 'notes' and E(f"{D}.T.sel") == {'from': blk[0], 'to': blk[1]}, 'Candado en los hats + otros patrones: no cambian y sigue sonando el trozo')

    # loops
    pg.keyboard.press('g'); pg.wait_for_timeout(200)
    lp = E(f"{D}.loops()")
    ok(len(lp) == 1 and lp[0]['len'] == n and pg.locator('.duo-pad').count() == 1 and min(e['s'] for e in lp[0]['ev']) >= 0 and max(e['s'] for e in lp[0]['ev']) < n, '★ (G): guarda el trozo como loop', lp[0]['name'] if lp else lp)
    ok(E("JSON.parse(localStorage.getItem('circuit-tools:duo-loops') || '[]').length") == 1, '…en el almacén común de las dos herramientas')
    pg.click(f'.duo-bar[data-k="{drop[1] + 4}"]'); pg.wait_for_timeout(100); pg.keyboard.press('g'); pg.wait_for_timeout(200)
    # la marca se busca en cada fotograma: si la vuelta estaba a punto de acabar, dura poco
    E("window.__q = 0; (function f() { window.__q = Math.max(window.__q, document.querySelectorAll('.duo-pad.queued').length); requestAnimationFrame(f); })()")
    pg.keyboard.press('1'); pg.wait_for_timeout(300)
    segs = E(f"{D}.T.segs")
    ok(segs[-1]['clip']['kind'] == 'loop' and E('window.__q') == 1, '1 mientras suena: el loop 1 entra en cola y se marca')
    pg.keyboard.press('Space'); pg.wait_for_timeout(150)
    ok(E(f"{D}.T.playing") is None and any(m[0] == 0xB0 and m[1] == 123 for m, _ in E("window.__rhSent")) and any(m[0] == 0xB9 and m[1] == 123 for m, _ in E("window.__trSent")), 'Espacio para: All Notes Off en las dos')
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    pg.click('.duo-pad >> nth=1 >> .duo-pl'); pg.wait_for_timeout(900)
    ok(E(f"{D}.T.segs[0].clip.kind") == 'loop' and [m for m, _ in E("window.__rhSent") if (m[0] & 0xF0) == 0x90] and pg.locator('.duo-pad.on').count() == 1 and pg.locator('#duo-line').is_hidden(), 'Clic en un pad parado: el loop suena en bucle en las dos', pg.locator('#duo-pos').inner_text())
    pg.keyboard.press('Space'); pg.wait_for_timeout(100)
    pg.locator('.duo-pad').first.hover(); pg.click('.duo-pad >> nth=0 >> [data-act="duo-loop-ren"]'); pg.fill('#duo-loop-name', 'Acid break'); pg.click('[data-act="duo-loop-ren-ok"]'); pg.wait_for_timeout(150)
    ok(E(f"{D}.loops()[0].name") == 'Acid break', '✎ cambia el nombre')

    # puerto a mano
    pg.select_option('select.duo-port[data-dev="rhythm"]', 'o2'); pg.wait_for_timeout(150)
    ok(E(f"{D}.outs().same") and pg.locator('.duo-miss').count() == 1 and pg.locator('[data-act="duo-play"][disabled]').count() == 1, 'Si las dos salen por el mismo puerto, lo avisa y no deja escuchar')
    pg.select_option('select.duo-port[data-dev="rhythm"]', ''); pg.wait_for_timeout(150)
    ok(E(f"{D}.outs().rhythm.id") == 'o1' and pg.locator('.duo-miss').count() == 0, 'Automático: vuelve a su puerto')

    # guardar en las Circuits
    pg.click('.duo-dev summary'); pg.wait_for_timeout(100)
    E("window.__rhSent.length = 0; window.__trSent.length = 0"); pg.click('[data-act="duo-clock"]'); pg.wait_for_timeout(700)
    both = E("[window.__rhSent, window.__trSent]")  # las dos listas en el mismo instante
    rc, tc = [[(m, round(a, 3)) for m, a in x if m[0] >= 0xF2] for x in both]
    ok(rc and rc == tc and any(m == [0xFA] for m, _ in rc) and sum(1 for m, _ in rc if m == [0xF8]) > 20, 'Arrancar los dos proyectos: Start y reloj idénticos a los dos', (len(rc), len(tc)))
    pg.click('[data-act="duo-clock"]'); pg.wait_for_timeout(100)
    ok(any(m == [0xFC] for m, _ in E("window.__rhSent")[-4:]) and any(m == [0xFC] for m, _ in E("window.__trSent")[-4:]), 'Parar los dos: Stop a cada uno')
    pg.select_option('#duo-proj', '3'); pg.wait_for_timeout(150)
    ok(E(f"{D}.st().proj") == 3 and E("JSON.parse(localStorage.getItem('circuit-tools:duo')).st.proj") == 3, 'Número de proyecto común (se guarda en la canción)')
    pg.click('[data-act="duo-topack"]'); pg.wait_for_timeout(500)
    r = E(f"""(() => {{ const s = window.__crsl.S.pack.songs[2], r = window.__crsl.readProject(s.data), c = {D}.cur(); return {{ name: s.name, size: s.data.length, bars: r.sceneBars, want: c.plan.scenes.map(x => x.bars), tempo: r.tempo }}; }})()""")
    ok(r['size'] == 169092 and r['bars'] == r['want'] and r['tempo'] == E(f"{D}.st().tempo"), 'Guardar en el pack: proyecto 3 con las mismas escenas y compases que Circuit Tracks', r['bars'][:4])
    ok(T('ocupado', 'in use') in pg.locator('#duo-proj option[value="3"]').inner_text(), 'El proyecto aparece ocupado en la lista')
    with pg.expect_download() as dl: pg.click('[data-act="duo-mid"]')
    fmt, ntrk, names = smf(open(dl.value.path(), 'rb').read())
    ok(fmt == 1 and ntrk >= 12 and 'Rhythm · Kick' in names and any(n.startswith('Tracks · Synth 1') for n in names), '.mid de las dos partes: una pista por carril', names[:3])
    pg.click('[data-act="duo-copy"]'); pg.wait_for_timeout(250)
    code = E("document.querySelector('.duo-code')?.value || ''") or E("navigator.clipboard.readText().catch(() => '')")
    if E("document.getElementById('modal').classList.contains('on')"): pg.click('#modal [data-act="modal-close"]')
    ok(str(code).startswith('DUO2.'), 'Copiar código', str(code)[:16])
    seed = E(f"{D}.st().seed"); pg.keyboard.press('n'); pg.wait_for_timeout(150)
    pg.click('[data-act="duo-paste"]'); pg.fill('#duo-code', code); pg.click('[data-act="duo-paste-ok"]'); pg.wait_for_timeout(200)
    ok(E(f"{D}.st().seed") == seed and E(f"JSON.stringify({D}.cur().fam.lanes[2])") == h0 and E(f"{D}.st().proj") == 3, 'Pegar código: vuelve la misma canción (con el candado y el proyecto)')

    # la herramienta de Circuit Tracks en el mismo navegador
    if HAS_TRACKS:
        tp = ctx.new_page(); tp.on('pageerror', lambda e: errors.append('Tracks: ' + str(e)))
        tp.goto(BASE + 'circuit-tracks/dist/' + TFILE); tp.wait_for_function('window.__ctpl && window.__ctpl.duo'); tp.wait_for_selector('.top .brand')
        tst = tp.evaluate("window.__ctpl.duo.st()")
        ok(tst['seed'] == E(f"{D}.st().seed") and '2' in tst['frozen'] and tst['proj'] == 3 and tp.evaluate("JSON.stringify(window.__ctpl.duo.cur().fam)") == E(f"JSON.stringify({D}.cur().fam)"), 'La herramienta de Circuit Tracks abre la misma canción, con los mismos patrones y el proyecto')
        ok(tp.evaluate("window.__ctpl.duo.loops().map(x => x.name)") == E(f"{D}.loops().map(x => x.name)"), '…y los mismos loops')
        tp.click('.tabs-main button[data-v="songs"]'); tp.click('[data-act="sgMode"][data-v="duo"]'); tp.wait_for_selector('#duoTl')
        tp.click('[data-act="duoStruct"]'); pg.wait_for_timeout(500)
        ok(E(f"{D}.st().reshuffle") == tp.evaluate("window.__ctpl.duo.st().reshuffle") >= 1 and E(f"{D}.cur().plan.scenes.map(s => s.bars).join()") == tp.evaluate("window.__ctpl.duo.cur().plan.scenes.map(s => s.bars).join()"), 'Lo que cambias en Circuit Tracks aparece aquí')
        tp.locator('.duo-pad').first.hover(); tp.click('.duo-pad >> nth=0 >> [data-act="duoLoopDel"]'); pg.wait_for_timeout(500)
        ok(len(E(f"{D}.loops()")) == 1 and pg.locator('.duo-pad').count() == 1, '…también los loops que quitas allí')
        tp.close()

    # v2.18 · la otra Circuit a la vez: en 05 Patrones y en la canción de Circuit Rhythm
    if E(f"{D}.T.playing"): pg.keyboard.press('Space'); pg.wait_for_timeout(100)
    pg.click('.tab[data-view="patterns"]'); pg.wait_for_selector('.link-ctl')
    pub = E("JSON.parse(localStorage.getItem('circuit-tools:pattern:rhythm') || 'null')")
    pat = E("(() => { const p = window.__crsl.curPat(); return p.lanes.reduce((a, ln, t) => a + (p.mute.includes(t) ? 0 : ln.steps.filter(Boolean).length), 0); })()")
    ok(pub and pub['from'] == 'rhythm' and len(pub['ev']) == pat and pub['steps'] == E("window.__crsl.curPat().lanes[0].steps.length") and all(0 <= e['ch'] < 16 for e in pub['ev']), 'El patrón de 05 Patrones queda para la herramienta de Circuit Tracks', (len(pub['ev']) if pub else None, pat))
    ok(pg.locator('.link-ctl [data-act="link-set"]').count() == 3, '«Con Circuit Tracks»: No · Su patrón (reloj) · Patrón de su herramienta')
    def firsts():
        rh = E("window.__rhSent"); tr = E("window.__trSent")
        return rh, tr, next((at for m, at in rh if (m[0] & 0xF0) == 0x90), None)
    pg.click('[data-act="link-set"][data-v="clock"]'); pg.wait_for_timeout(100)
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    pg.click('[data-act="pt-dev"]'); pg.wait_for_timeout(700)
    rh, tr, r0 = firsts(); fa = next((at for m, at in tr if m[0] == 0xFA), None)
    ok(fa is not None and r0 is not None and abs(fa - r0) < 6 and any(m[0] == 0xF8 for m, _ in tr), 'Su patrón (reloj): Start y reloj a Circuit Tracks, a la vez que el patrón en Circuit Rhythm', None if fa is None or r0 is None else round(fa - r0, 1))
    ok(not [m for m, _ in tr if (m[0] & 0xF0) == 0x90], '…sin notas: Circuit Tracks toca lo suyo')
    pg.wait_for_timeout(int(E("60000 / (window.__crsl.S.pack?.bpm || window.__crsl.S.set.bpm) / 4 * window.__crsl.curPat().lanes[0].steps.length * 2")) + 300)
    other = {'from': 'tracks', 'name': 'Bajo de prueba', 'steps': 16, 'tempo': 124, 'swing': 50, 'pre': [[0xB9, 8, 5]], 'ev': [{'s': 0, 'ch': 0, 'n': 45, 'v': 100, 'd': 0.5}, {'s': 6, 'ch': 0, 'n': 48, 'v': 90, 'd': 0.5}, {'s': 12, 'ch': 9, 'n': 60, 'v': 80, 'd': 0.25}]}
    E(f"localStorage.setItem('circuit-tools:pattern:tracks', JSON.stringify({json.dumps(other)})); window.__crsl.solo.link.data = null")
    pg.click('[data-act="link-set"][data-v="pattern"]'); pg.wait_for_timeout(100)
    ok('Bajo de prueba' in pg.locator('#link-info').inner_text(), 'Patrón de su herramienta: se ve cuál', pg.locator('#link-info').inner_text())
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    pg.click('[data-act="pt-dev"]'); pg.wait_for_timeout(700)
    rh, tr, r0 = firsts(); tn = [(m, at) for m, at in tr if (m[0] & 0xF0) == 0x90]
    ok(tn and tn[0][0] == [0x90, 45, 100] and r0 is not None and abs(tn[0][1] - r0) < 6, 'Circuit Tracks toca, nota a nota y a la vez, el patrón de su herramienta', None if not tn or r0 is None else (tn[0][0], round(tn[0][1] - r0, 1)))
    ok([0xB9, 8, 5] in [m for m, _ in tr] and not any(m[0] in (0xFA, 0xF8) for m, _ in tr), '…con el sample de sus Drums (CC 8) y sin transporte')
    pg.wait_for_timeout(int(E("60000 / (window.__crsl.S.pack?.bpm || window.__crsl.S.set.bpm) / 4 * window.__crsl.curPat().lanes[0].steps.length * 2")) + 300)
    # en la canción de Circuit Rhythm (con un trozo en bucle), y para a la vez
    pg.click('.tab[data-view="songs"]'); pg.click('[data-act="song-mode"][data-v="solo"]'); pg.wait_for_selector('[data-act="sg-play"]')
    ok(pg.locator('.link-ctl [data-act="link-set"][data-v="pattern"].on').count() == 1, 'En Canciones, el mismo «Con Circuit Tracks»')
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    pg.click('.duo-b >> nth=12'); pg.wait_for_timeout(800)
    rh, tr, r0 = firsts()
    ok(E("window.__crsl.solo.T.playing") == 'notes' and r0 is not None and [m for m, _ in tr if (m[0] & 0xF0) == 0x90], 'Un trozo de la canción en bucle: Circuit Tracks suena con él')
    pg.keyboard.press('Space'); pg.wait_for_timeout(150)
    ok(not E("window.__crsl.solo.link.player.playing") and any(m[0] == 0xB0 and m[1] == 123 for m, _ in E("window.__trSent")), 'Parar: se paran las dos')
    pg.click('[data-act="link-set"][data-v="off"]'); pg.wait_for_timeout(100)
    if HAS_TRACKS:
        tp = ctx.new_page(); tp.on('pageerror', lambda e: errors.append('Tracks: ' + str(e)))
        tp.goto(BASE + 'circuit-tracks/dist/' + TFILE); tp.wait_for_function('window.__ctpl && window.__ctpl.solo'); tp.wait_for_selector('.top .brand')
        tp.click('.tabs-main button[data-v="patterns"]'); tp.wait_for_timeout(500)
        got = E("JSON.parse(localStorage.getItem('circuit-tools:pattern:tracks') || 'null')")
        ok(got and got['from'] == 'tracks' and got['name'] != 'Bajo de prueba' and got['ev'], 'La herramienta de Circuit Tracks deja aquí su patrón al abrir Patrones', got and got['name'])
        tp.close()
    pg.click('[data-act="song-mode"][data-v="duo"]'); pg.wait_for_selector('.duo-grp')

    # teclado y volver
    pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
    pg.select_option('[data-mu="ext"]', 'sub'); pg.wait_for_timeout(150)
    ok(E(f"{D}.st().ext") == 'sub' and pg.locator('.duo-l.dim').count() == 0, 'MIDI 1 con un bajo (p. ej. Model D)')
    pg.click('.duo-b >> nth=40'); pg.wait_for_timeout(300)
    pg.screenshot(path=f'/tmp/duo_rhythm_{"en" if EN else "es"}.png')
    pg.keyboard.press('Space'); pg.wait_for_timeout(100)
    # v3.1 · la octava de los synths de Circuit Tracks, y lo que suma el patch que dice la otra herramienta
    ns = lambda l: E(f"{D}.cur().fam.lanes[{l}].flat().map(e => e.n)"); x0, y0 = ns(8), ns(9); oct_ = lambda: pg.locator('.oct-n[data-l="8"]').inner_text(); t0 = oct_()
    pg.click('.oct-b[data-l="8"][data-d="1"]'); pg.wait_for_timeout(120); ok(ns(8) == [n + 12 for n in x0] and ns(9) == y0 and oct_() != t0 and pg.locator('.oct-n[data-l="8"].on').count() == 1, 'Synth 1: ▲ sube su octava, y solo la suya', (t0, oct_()))
    ok(E("JSON.parse(localStorage.getItem('circuit-tools:duo')).st.octs['8']") == 1, 'Llega a la otra herramienta'); pg.click('.oct-n[data-l="8"]'); pg.wait_for_timeout(120); ok(ns(8) == x0 and oct_() == t0, 'Clic en la nota: la de por sí')
    st = E("JSON.parse(localStorage.getItem('circuit-tools:duo')).st"); st['snd'] = {'8': -24}; E("(st) => { const v = JSON.stringify({ at: Date.now(), from: 'tracks', st }); localStorage.setItem('circuit-tools:duo', v); window.dispatchEvent(new StorageEvent('storage', { key: 'circuit-tools:duo', newValue: v })); }", st); pg.wait_for_timeout(200)
    ok(ns(8) != x0 and len({a - c for a, c in zip(ns(8), x0)}) == 1 and ns(9) == y0, 'Con un patch que suma −24, el bajo se escribe más arriba', (sorted({a - c for a, c in zip(ns(8), x0)}), oct_()))
    pg.click('[data-act="song-mode"][data-v="solo"]'); pg.wait_for_timeout(200)
    ok(pg.locator('.duo-grp').count() == 0 and pg.locator('.arrgrid .duo-l').count() == 8 and pg.locator('[data-act="sg-play"]').count() == 1, 'Volver a «Circuit Rhythm»: su canción, también por trozos')
    if EN:
        pg.click('[data-act="song-mode"][data-v="duo"]'); pg.wait_for_selector('.duo-grid')
        txt = pg.locator('#view').inner_text()
        bad = [w for w in ('Canción', 'Mis loops', 'Salidas', 'Probar', 'compases', 'Guardar', 'Escuchar') if w in txt]
        ok(not bad, 'Inglés: textos traducidos', bad)
    ok(not errors, 'Sin errores de JavaScript', errors[:3])
    br.close()
print(f"\n{sum(checks)}/{len(checks)} correctas"); sys.exit(0 if all(checks) else 1)
