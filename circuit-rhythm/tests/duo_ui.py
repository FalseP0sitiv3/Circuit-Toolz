"""v2.15: Canción a dúo (Rhythm + Tracks) con las DOS Circuits simuladas por USB: modo dúo en 06 Canciones, 16 carriles,
escuchar en las dos (notas a cada equipo, kit del pack por CC 8, en bucle, cambiar mientras suena, silenciar, parar),
arrancar los dos proyectos con el reloj común, proyecto de la Rhythm en el pack (escenas iguales que las de la Tracks),
.mid de las dos partes, código, teclado y paso automático de la canción a la herramienta de la Tracks abierta en el mismo
navegador. Datos SINTÉTICOS. Uso: python3 tests/duo_ui.py dist/Circuit_Rhythm_Sample_Library.html (sirve la raíz del repositorio)"""
import os, re, struct, sys, threading, http.server, functools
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
    ok(pg.locator('[data-act="song-mode"]').count() == 2 and pg.locator('.arrgrid').count() == 1, T('06 Canciones: elegir «La Rhythm» o «Rhythm + Tracks (dúo)»', '06 Songs: choose “The Rhythm” or “Rhythm + Tracks (duo)”'))
    pg.click('[data-act="song-mode"][data-v="duo"]'); pg.wait_for_selector('.duo-grid')
    ok(pg.locator('.duo-grid .duo-l').count() == 13 and pg.locator('.duo-grp').count() == 2 and 'Circuit Tracks MIDI' in pg.locator('.duo-grp').nth(1).inner_text(), 'Dúo: 13 carriles que suenan en dos grupos, con el puerto de cada Circuit')
    ok(E("window.__crsl.S.songMode") == 'duo', 'Recuerda el modo')
    st = E(f"{D}.st()"); plan = E(f"(() => {{ const c = {D}.cur(); return {{ bars: c.plan.bars, scenes: c.plan.scenes.length, secs: c.plan.sections.map(x => [x.id, x.start, x.bars]) }}; }})()")
    ok(plan['bars'] == 128 and plan['scenes'] == 16, 'DJ: 128 compases en 16 escenas', plan['bars'])

    # escuchar en las dos
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    di = [i for i, s in enumerate(plan['secs']) if s[0] == 'drop'][0]; drop = plan['secs'][di]
    pg.click(f'.arrsec[data-act="duo-sec"][data-i="{di}"]'); pg.wait_for_timeout(1200)
    rs = E("window.__rhSent"); ts = E("window.__trSent")
    rn = [m for m, _ in rs if (m[0] & 0xF0) == 0x90]; tn = [m for m, _ in ts if (m[0] & 0xF0) == 0x90]
    ok(rn and all(m[1] == 60 for m in rn) and any(m[0] == 0x99 and m[1] in (60, 62, 64, 65) for m in tn) and any(m[0] == 0x90 for m in tn), 'Escuchar desde el drop: batería a la Rhythm (nota 60) y bajo, lead y Drum 1–4 a la Tracks', (len(rn), len(tn)))
    ok(not any(m[0] in (0xFA, 0xF8) for m, _ in rs + ts), 'Sin transporte al escuchar')
    pg.keyboard.press('Space'); pg.wait_for_timeout(150)
    ok(E(f"{D}.UI.playing") is None and any(m[0] == 0xB0 and m[1] == 123 for m, _ in E("window.__rhSent")) and any(m[0] == 0xB9 and m[1] == 123 for m, _ in E("window.__trSent")), 'Espacio para: All Notes Off en los dos')

    # en bucle, cambiando mientras suena
    pg.keyboard.press('l'); pg.click(f'.arrsec[data-act="duo-sec"][data-i="{di}"]'); pg.wait_for_timeout(300)
    ok(pg.locator('.arrsec.loopon').count() == 1 and E(f"{D}.UI.loopSec") == di, 'En bucle: la sección queda marcada')
    k0 = E(f"JSON.stringify({D}.cur().fam.lanes[1])"); pg.click('[data-act="duo-reroll"][data-i="1"]'); pg.wait_for_timeout(200)
    ok(E(f"JSON.stringify({D}.cur().fam.lanes[1])") != k0 and E(f"{D}.UI.playing") == 'notes', '↻ otra palma sin parar')
    pg.click('[data-act="duo-mute"][data-i="0"]'); E("window.__rhSent.length = 0"); pg.wait_for_timeout(700)
    ok(not any((m[0] & 0xF0) == 0x90 and (m[0] & 15) == 0 for m, _ in E("window.__rhSent")) and pg.locator('.duo-l.muted').count() == 1, 'Silenciar el kick en la escucha')
    pg.click('[data-act="duo-mute"][data-i="0"]')
    h0 = E(f"JSON.stringify({D}.cur().fam.lanes[2])"); pg.click('[data-act="duo-lock"][data-i="2"]'); pg.keyboard.press('p'); pg.wait_for_timeout(200)
    ok(E(f"JSON.stringify({D}.cur().fam.lanes[2])") == h0 and E(f"{D}.st().seed") == st['seed'] + 1 and E(f"{D}.UI.playing") == 'notes', 'Candado en los hats + otros patrones: no cambian y sigue sonando')
    pos = E(f"{D}.UI.player.pos()"); ok(drop[1] * 16 <= pos < (drop[1] + drop[2]) * 16, 'El bucle se queda dentro del drop', pos)
    pg.click('[data-act="duo-play"]'); pg.keyboard.press('l')

    # arrancar los dos proyectos
    E("window.__rhSent.length = 0; window.__trSent.length = 0"); pg.click('[data-act="duo-clock"]'); pg.wait_for_timeout(700)
    rc = [(m, round(a, 3)) for m, a in E("window.__rhSent") if m[0] >= 0xF2]; tc = [(m, round(a, 3)) for m, a in E("window.__trSent") if m[0] >= 0xF2]
    ok(rc and rc == tc and any(m == [0xFA] for m, _ in rc) and sum(1 for m, _ in rc if m == [0xF8]) > 20, 'Arrancar los dos proyectos: Start y reloj idénticos a los dos', (len(rc), len(tc)))
    pg.click('[data-act="duo-clock"]'); pg.wait_for_timeout(100)
    ok(any(m == [0xFC] for m, _ in E("window.__rhSent")[-4:]) and any(m == [0xFC] for m, _ in E("window.__trSent")[-4:]), 'Parar los dos: Stop a cada uno')

    # proyecto de la Rhythm en el pack
    E("(() => { const s = document.getElementById('duo-slot'); s.value = '2'; s.dispatchEvent(new Event('change', { bubbles: true })); })()"); pg.wait_for_timeout(150)
    pg.click('[data-act="duo-topack"]'); pg.wait_for_timeout(500)
    r = E(f"""(() => {{ const s = window.__crsl.S.pack.songs[2], r = window.__crsl.readProject(s.data), c = {D}.cur(); return {{ name: s.name, size: s.data.length, bars: r.sceneBars, want: c.plan.scenes.map(x => x.bars), tempo: r.tempo, timer: r.patSteps(5, 0), kick: r.pat(0, 1).map((x, i) => x ? i : -1).filter(i => i >= 0), kickWant: c.fam.lanes[0][1].map(e => e.t) }}; }})()""")
    ok(r['size'] == 169092 and r['bars'] == r['want'] and r['tempo'] == st['tempo'] and r['timer'] == 16 and r['kick'] == r['kickWant'], 'Guardar en el pack: proyecto 3 con las mismas escenas y compases que la Tracks', r['bars'][:4])
    ok('●' in pg.locator('#duo-slot option[value="2"]').inner_text(), 'El proyecto aparece ocupado en la lista')

    # .mid y código
    with pg.expect_download() as dl: pg.click('[data-act="duo-mid"]')
    fmt, ntrk, names = smf(open(dl.value.path(), 'rb').read())
    ok(fmt == 1 and ntrk >= 12 and 'Rhythm · Kick' in names and any(n.startswith('Tracks · Synth 1') for n in names), '.mid de las dos partes: una pista por carril', names[:3])
    pg.click('[data-act="duo-copy"]'); pg.wait_for_timeout(250)
    code = E("document.querySelector('.duo-code')?.value || ''") or E("navigator.clipboard.readText().catch(() => '')")
    if E("document.getElementById('modal').classList.contains('on')"): pg.click('#modal [data-act="modal-close"]')
    ok(str(code).startswith('DUO1.'), 'Copiar código', str(code)[:16])
    seed = E(f"{D}.st().seed"); pg.keyboard.press('n'); pg.wait_for_timeout(150)
    pg.click('[data-act="duo-paste"]'); pg.fill('#duo-code', code); pg.click('[data-act="duo-paste-ok"]'); pg.wait_for_timeout(200)
    ok(E(f"{D}.st().seed") == seed and E(f"JSON.stringify({D}.cur().fam.lanes[2])") == h0, 'Pegar código: vuelve la misma canción (con el candado)')

    # la herramienta de la Tracks en el mismo navegador
    if HAS_TRACKS:
        tp = ctx.new_page(); tp.on('pageerror', lambda e: errors.append('Tracks: ' + str(e)))
        tp.goto(BASE + 'circuit-tracks/dist/' + TFILE); tp.wait_for_function('window.__ctpl && window.__ctpl.duo'); tp.wait_for_selector('.top .brand')
        tst = tp.evaluate("window.__ctpl.duo.st()")
        ok(tst['seed'] == E(f"{D}.st().seed") and '2' in tst['frozen'] and tp.evaluate("JSON.stringify(window.__ctpl.duo.cur().fam)") == E(f"JSON.stringify({D}.cur().fam)"), 'La herramienta de la Tracks abre la misma canción, con los mismos patrones')
        tp.click('.tabs-main button[data-v="songs"]'); tp.click('[data-act="sgMode"][data-v="duo"]'); tp.wait_for_selector('.duo-tl')
        tp.click('[data-act="duoStruct"]'); pg.wait_for_timeout(500)
        ok(E(f"{D}.st().reshuffle") == tp.evaluate("window.__ctpl.duo.st().reshuffle") >= 1 and E(f"{D}.cur().plan.scenes.map(s => s.bars).join()") == tp.evaluate("window.__ctpl.duo.cur().plan.scenes.map(s => s.bars).join()"), 'Lo que cambias en la Tracks aparece aquí')
        tp.close()

    # teclado y volver
    pg.keyboard.press('4'); pg.wait_for_timeout(150); ok(E(f"{D}.st().strategy") == 'melodic', '4: techno melódico')
    pg.select_option('#duo-ext', 'sub'); pg.wait_for_timeout(150)
    ok(E(f"{D}.st().ext") == 'sub' and pg.locator('.duo-l.dim').count() == 0, 'MIDI 1 con un bajo (p. ej. Model D)')
    pg.screenshot(path=f'/tmp/duo_rhythm_{"en" if EN else "es"}.png')
    pg.click('[data-act="song-mode"][data-v="solo"]'); pg.wait_for_timeout(200)
    ok(pg.locator('.duo-grid').count() == 0 and pg.locator('.arrgrid').count() == 1, 'Volver a «La Rhythm»: la canción de siempre')
    if EN: ok('Canción' not in pg.locator('.duo-mode').inner_text(), 'Inglés: textos del dúo traducidos')
    ok(not errors, 'Sin errores de JavaScript', errors[:3])
    br.close()
print(f"\n{sum(checks)}/{len(checks)} correctas"); sys.exit(0 if all(checks) else 1)
