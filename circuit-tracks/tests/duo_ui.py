# v3.20 · Canción a dúo (Tracks + Rhythm) con las DOS Circuits simuladas por USB: modo dúo en Canciones, 16 carriles,
# escuchar en las dos (notas a cada equipo, en bucle, cambiar mientras suena, parar), arrancar los dos proyectos con el
# reloj común, proyecto de la Tracks en el pack y en el .circuittrackspack (escenas iguales que las de la Rhythm),
# .mid de las dos partes, código, teclado y paso automático de la canción a la herramienta de la Rhythm abierta en el
# mismo navegador. Datos SINTÉTICOS. Uso: python3 tests/duo_ui.py [html de dist/]  (sirve la raíz del repositorio)
import sys, os, re, io, json, math, struct, zipfile, tempfile, threading, http.server, functools
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
REPO = os.path.dirname(ROOT)
SRC = open(os.path.join(ROOT, 'tests', 'browser_test.py')).read()
FAKE = re.search(r'FAKE_MIDI = """(.*?)"""', SRC, re.S).group(1)
FAKE = FAKE.replace("navigator.requestMIDIAccess = async () => ({ inputs: new Map([['in1', input]]), outputs: new Map([['out1', output]]), onstatechange: null });",
  "const rsent = []; window.__rhSent = rsent; const rout = { id: 'out2', name: 'Circuit Rhythm MIDI', send(d, at) { rsent.push([Array.from(d), at ?? performance.now()]); } };\n"
  "  window.__trSent = []; const send0 = output.send; output.send = function (d, at) { window.__trSent.push([Array.from(d), at ?? performance.now()]); return send0.call(this, d, at); };\n"
  "  navigator.requestMIDIAccess = async () => ({ inputs: new Map([['in1', input]]), outputs: new Map([['out1', output], ['out2', rout]]), onstatechange: null });")
assert 'Circuit Rhythm MIDI' in FAKE
FILE = sys.argv[1] if len(sys.argv) > 1 else 'Circuit_Tracks_Patch_Library_Editor.html'
EN = FILE.endswith('_EN.html')
RFILE = 'Circuit_Rhythm_Sample_Library' + ('_EN' if EN else '') + '.html'
T = lambda es, en: en if EN else es
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8795), functools.partial(Q, directory=REPO)); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:8795/'
res = []; errors = []
def ok(name, cond, extra=''): res.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name + (' · ' + str(extra) if extra != '' else ''))

# pack sintético: los patches de tests/out/bank64.syx y cuatro samples con nombres de percusión
def wav(sec, f=110.0):
    n = int(sec * 48000); fr = b''.join(struct.pack('<h', int(0.4 * 32767 * math.sin(2 * math.pi * f * i / 48000))) for i in range(n))
    return b'RIFF' + struct.pack('<I', 36 + len(fr)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, 48000, 96000, 2, 16) + b'data' + struct.pack('<I', len(fr)) + fr
bank = open(os.path.join(ROOT, 'tests', 'out', 'bank64.syx'), 'rb').read()
msgs = [bytearray(bank[i:i + 350]) for i in range(0, len(bank), 350) if bank[i] == 0xF0]
for m in msgs: m[6] = 0; m[7] = 0
idx = {'name': 'Duo Pack', 'color': 'orange', 'product': 'circuit-tracks', 'version': '2.0', 'projects': [], 'samples': [], 'patches': []}
z = io.BytesIO(); zf = zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED)
for d in ('projects/', 'samples/', 'patches/'): zf.writestr(d, b'')
SM = {0: 'Kick', 5: 'Conga Low', 9: 'Rim Shot', 12: 'Shaker 1', 20: 'Cowbell'}
for i in range(64):
    idx['projects'].append({'name': '', 'url': f'projects/project_{i}.ncs'})
    idx['samples'].append({'name': SM.get(i, ''), 'url': f'samples/sample_{i}.wav'})
    if i in SM: zf.writestr(f'samples/sample_{i}.wav', wav(0.2, 80 + i * 20))
for i in range(128):
    idx['patches'].append({'name': f'P{i}' if i < len(msgs) else 'Initial Patch', 'url': f'patches/patch_{i}.syx'})
    if i < len(msgs): zf.writestr(f'patches/patch_{i}.syx', bytes(msgs[i]))
zf.writestr('index.json', json.dumps(idx)); zf.close()
tmp = tempfile.mkdtemp(); PACK = os.path.join(tmp, 'Duo Pack.circuittrackspack'); open(PACK, 'wb').write(z.getvalue())

def smf(b):
    assert b[:4] == b'MThd'; fmt, ntrk = struct.unpack('>HH', b[8:12]); i = 14; names = []
    for _ in range(ntrk):
        ln = struct.unpack('>I', b[i + 4:i + 8])[0]; ch = b[i + 8:i + 8 + ln]; m = re.search(rb'\xff\x03(.)', ch)
        names.append(ch[m.end():m.end() + m.group(1)[0]].decode() if m else ''); i += 8 + ln
    return fmt, ntrk, names

with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = br.new_context(viewport={'width': 1600, 'height': 1000}, accept_downloads=True, permissions=['clipboard-read', 'clipboard-write']); ctx.add_init_script(FAKE)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
    E = pg.evaluate; L = 'window.__ctpl.lib'; S = 'window.__ctpl.S'; D = 'window.__ctpl.duo'
    pg.goto(BASE + 'circuit-tracks/dist/' + FILE); pg.wait_for_selector('.top .brand')
    E("localStorage.clear()")
    def view(v): pg.click(f'.tabs-main button[data-v="{v}"]'); pg.wait_for_timeout(250)
    view('banks')
    with pg.expect_file_chooser() as fc: pg.click('[data-act="ctpOpen"]')
    fc.value.set_files(PACK); pg.wait_for_selector('.modal .statgrid', timeout=30000); pg.locator('.modal .mfoot .btn').last.click(); pg.wait_for_timeout(250)
    view('device'); pg.click('button[data-act="midiConnect"]'); pg.wait_for_timeout(400)

    # ---------- modo dúo ----------
    view('songs')
    ok('Canciones: elegir «La Tracks» o «Tracks + Rhythm (dúo)»', pg.locator('.duo-mode [data-act="sgMode"]').count() == 2 and pg.locator('.sg-tl').count() == 1)
    pg.click('[data-act="sgMode"][data-v="duo"]'); pg.wait_for_selector('.duo-tl')
    ok('Dúo: 13 carriles que suenan (7 de la Tracks y 6 de la Rhythm) en dos grupos, con su puerto', pg.locator('.duo-tl .duo-l').count() == 13 and pg.locator('.duo-grp').count() == 2 and 'Circuit Rhythm MIDI' in pg.locator('.duo-grp').nth(1).inner_text(), pg.locator('.duo-tl .duo-l').count())
    ok('Recuerda el modo', E(f"{L}.settings.songMode") == 'duo')
    E("document.querySelector('#full') && (document.querySelector('#full').scrollTop = 0)"); pg.screenshot(path=f'/tmp/duo_tracks_top_{"en" if EN else "es"}.png', full_page=True)
    st = E(f"{D}.st()"); plan = E(f"(() => {{ const c = {D}.cur(); return {{ bars: c.plan.bars, scenes: c.plan.scenes.length, secs: c.plan.sections.map(x => [x.id, x.start, x.bars]) }}; }})()")
    ok('DJ por defecto: 128 compases en 16 escenas, mismas en los dos equipos', plan['bars'] == 128 and plan['scenes'] == 16, plan)
    pick = E(f"(() => {{ const b = {L}.banks.find(x => x.id === {S}.bank); const sel = [...document.querySelectorAll('[data-act=\"duoPick\"]')].map(x => x.value); return {{ sel, name: b.name }}; }})()")
    ok('Sonidos del pack: patch de Synth 1 y 2 y sample de cada Drum por su nombre (conga, rim, shaker, cencerro)', pick['sel'][0] != '-1' and pick['sel'][1] != '-1' and pick['sel'][2:] == ['5', '9', '12', '20'], pick)
    ok('MIDI 1 apagado por defecto y percusión extra activada', pg.locator('.duo-l.off').count() == 1 and st['perc'] and st['ext'] == '')

    # ---------- escuchar en las dos ----------
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    drop = [s for s in plan['secs'] if s[0] == 'drop'][0]
    idx_drop = [i for i, s in enumerate(plan['secs']) if s[0] == 'drop'][0]
    pg.click(f'.sg-sec[data-act="duoSec"][data-i="{idx_drop}"]'); pg.wait_for_timeout(1200)
    rs = E("window.__rhSent"); ts = E("window.__trSent")
    rn = [m for m, _ in rs if (m[0] & 0xF0) == 0x90]; tn = [m for m, _ in ts if (m[0] & 0xF0) == 0x90]
    ok('Escuchar desde el drop: la Rhythm recibe la batería (nota 60 en sus canales) y la Tracks bajo, lead y Drum 1–4', rn and all(m[1] == 60 for m in rn) and {m[0] & 15 for m in rn} <= {0, 1, 2, 3, 4, 7} and any(m[0] == 0x99 for m in tn) and any((m[0] & 15) == 0 for m in tn), (len(rn), len(tn)))
    ok('Sin transporte al escuchar: los equipos no arrancan su secuenciador', not any(m[0] in (0xFA, 0xF8) for m, _ in rs + ts))
    ok('Carga antes los patches elegidos en Synth 1 y 2 (solo RAM)', sum(1 for m, _ in ts if m[0] == 0xF0 and m[6] == 0) >= 2)
    ok('La línea de reproducción avanza', E(f"{D}.T.playing") == 'notes' and re.search(T('compás', 'bar'), pg.locator('#duoPos').inner_text()))
    pg.keyboard.press('Space'); pg.wait_for_timeout(150)
    ok('Espacio para; All Notes Off en los dos', E(f"{D}.T.playing") is None and any(m[0] == 0xB0 and m[1] == 123 for m, _ in E("window.__rhSent")) and any(m[0] == 0xB9 and m[1] == 123 for m, _ in E("window.__trSent")))

    # ---------- en bucle y cambiando mientras suena ----------
    pg.keyboard.press('l'); pg.click(f'.sg-sec[data-act="duoSec"][data-i="{idx_drop}"]'); pg.wait_for_timeout(300)
    ok('En bucle: la sección queda marcada', pg.locator('.sg-sec.loopon').count() == 1 and E(f"{D}.T.loopSec") == idx_drop)
    lead0 = E(f"JSON.stringify({D}.cur().fam.lanes[9])")
    pg.click('[data-act="duoReroll"][data-i="9"]'); pg.wait_for_timeout(200)
    ok('↻ otro patrón solo para Synth 2, sin parar', E(f"JSON.stringify({D}.cur().fam.lanes[9])") != lead0 and E(f"{D}.T.playing") == 'notes' and str(9) in E(f"Object.keys({D}.st().laneSeeds)"))
    pg.click('[data-act="duoMute"][data-i="8"]'); E("window.__trSent.length = 0"); pg.wait_for_timeout(700)
    ok('Silenciar Synth 1 en la escucha: deja de recibir notas', not any((m[0] & 0xF0) == 0x90 and (m[0] & 15) == 0 for m, _ in E("window.__trSent")) and pg.locator('.duo-l.muted').count() == 1)
    pg.click('[data-act="duoMute"][data-i="8"]')
    bass0 = E(f"JSON.stringify({D}.cur().fam.lanes[8])"); pg.click('[data-act="duoLock"][data-i="8"]'); pg.keyboard.press('p'); pg.wait_for_timeout(200)
    ok('Candado en el bajo + otros patrones: el bajo no cambia y sigue sonando', E(f"JSON.stringify({D}.cur().fam.lanes[8])") == bass0 and E(f"{D}.st().seed") == st['seed'] + 1 and E(f"{D}.T.playing") == 'notes')
    pos = E(f"{D}.T.player.pos()")
    ok('El bucle se queda dentro del drop', drop[1] * 16 <= pos < (drop[1] + drop[2]) * 16, (pos, drop))
    pg.click('[data-act="duoPlay"]'); pg.keyboard.press('l')

    # ---------- arrancar los dos proyectos ----------
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    pg.click('[data-act="duoClock"]'); pg.wait_for_timeout(700)
    rs = E("window.__rhSent"); ts = E("window.__trSent")
    rc = [(m, round(a, 3)) for m, a in rs if m[0] >= 0xF8 or m[0] in (0xF2, 0xFA, 0xFC)]; tc = [(m, round(a, 3)) for m, a in ts if m[0] >= 0xF8 or m[0] in (0xF2, 0xFA, 0xFC)]
    ok('Arrancar los dos proyectos: Start y reloj a los dos, en el mismo instante y sin notas', rc and rc == tc and any(m == [0xFA] for m, _ in rc) and sum(1 for m, _ in rc if m == [0xF8]) > 20 and not any((m[0] & 0xF0) == 0x90 for m, _ in rs + ts), (len(rc), len(tc)))
    pg.click('[data-act="duoClock"]'); pg.wait_for_timeout(100)
    ok('Parar los dos: Stop a cada uno', any(m == [0xFC] for m, _ in E("window.__rhSent")[-5:]) and any(m == [0xFC] for m, _ in E("window.__trSent")[-5:]))

    # ---------- proyecto de la Tracks en el pack ----------
    E("(() => { const s = document.querySelector('select[data-act=\"duoSlot\"]'); s.value = '2'; s.dispatchEvent(new Event('change', { bubbles: true })); })()"); pg.wait_for_timeout(150); pg.click('[data-act="duoToPack"]'); pg.wait_for_timeout(600)
    info = E(f"""(async () => {{ const lib = {L}, b = lib.banks.find(x => x.id === {S}.bank), k = lib.kitById(b.kit.projects), r = await lib.store.getMany('kitdata', [k.id + ':p2']);
      const d = r[0].bytes, sc = d[0x2C1] + 1, c = {D}.cur(); return {{ name: k.projects[2].name, size: d.length, magic: String.fromCharCode(...d.subarray(0, 4)), tempo: d[0x34], scenes: sc, want: c.plan.scenes.length, root: d[0x26cfc + 16], keys: !!k.projects[2].keys, uses: k.projects[2].uses }}; }})()""")
    ok('Guardar en el pack: proyecto 3 de 160 780 bytes (USER) con sus escenas, tempo y tónica', info['size'] == 160780 and info['magic'] == 'USER' and info['scenes'] == info['want'] and info['tempo'] == st['tempo'] and info['root'] == st['root'] and info['name'].startswith('Duo'), info)
    ok('…con los patches y samples del pack (para avisar si cambian)', info['keys'] and 5 in info['uses']['samples'] and 20 in info['uses']['samples'] and len(info['uses']['patches']) == 2, info['uses'])
    ok('El proyecto aparece ocupado en la lista', '●' in pg.locator('select[data-act="duoSlot"] option[value="2"]').inner_text())
    zipn = E(f"(async () => {{ const lib = {L}, b = lib.banks.find(x => x.id === {S}.bank), o = await lib.ctpBuild(b); const u8 = o.bytes || o; return {{ n: u8.length, lost: o.lost }}; }})()")
    ok('El .circuittrackspack lo lleva', zipn['n'] > 1000 and not zipn['lost'], zipn)

    # ---------- .mid y código ----------
    with pg.expect_download() as dl: pg.click('[data-act="duoMidi"]')
    fmt, ntrk, names = smf(open(dl.value.path(), 'rb').read())
    ok('.mid de las dos partes: SMF tipo 1, una pista por carril que suena', fmt == 1 and ntrk >= 12 and 'Tracks · Synth 1 (' + T('bajo', 'bass') + ')' in names and 'Rhythm · Kick' in names, names[:4])
    pg.click('[data-act="duoCopy"]'); pg.wait_for_timeout(300)
    code = E("document.querySelector('.duo-code')?.value || ''")
    if pg.locator('.modal').count(): pg.locator('.modal .mfoot .btn').last.click()
    if not code: code = E("navigator.clipboard.readText().catch(() => '')")
    ok('Copiar código: DUO1.…', str(code).startswith('DUO1.'), str(code)[:20])
    seed = E(f"{D}.st().seed"); pg.keyboard.press('n'); pg.wait_for_timeout(150)
    pg.click('[data-act="duoPaste"]'); pg.fill('#duoCode', code); pg.locator('.modal .mfoot .btn.primary').click(); pg.wait_for_timeout(200)
    ok('Pegar código: vuelve la misma canción (con el candado del bajo)', E(f"{D}.st().seed") == seed and E(f"JSON.stringify({D}.cur().fam.lanes[8])") == bass0)

    # ---------- la otra herramienta en el mismo navegador ----------
    rp = ctx.new_page(); rp.on('pageerror', lambda e: errors.append('Rhythm: ' + str(e)))
    rp.goto(BASE + 'circuit-rhythm/dist/' + RFILE); rp.wait_for_function('window.__crsl && window.__crsl.duo')
    rp.click('.tabs button[data-v="songs"]') if rp.locator('.tabs button[data-v="songs"]').count() else rp.evaluate("window.__crsl.S.view = 'songs'; window.__crsl.ACT && 0")
    rp.wait_for_timeout(300)
    if rp.locator('[data-act="song-mode"][data-v="duo"]').count(): rp.click('[data-act="song-mode"][data-v="duo"]'); rp.wait_for_timeout(300)
    rst = rp.evaluate("window.__crsl.duo.st()")
    ok('La herramienta de la Rhythm abre la misma canción (semilla, estructura y candado)', rst['seed'] == E(f"{D}.st().seed") and rst['strategy'] == E(f"{D}.st().strategy") and '8' in rst['frozen'], (rst['seed'], E(f'{D}.st().seed')))
    rsc = rp.evaluate("window.__crsl.duo.cur().plan.scenes.map(s => s.bars)"); tsc = E(f"{D}.cur().plan.scenes.map(s => s.bars)")
    ok('…con las mismas escenas', rsc == tsc)
    if rp.locator('[data-act="duo-new"]').count(): rp.click('[data-act="duo-new"]')
    else: rp.evaluate("window.__crsl.ACT['duo-new']()")
    pg.wait_for_timeout(500)
    ok('Lo que cambias en la Rhythm aparece en la Tracks', E(f"{D}.st().seed") == rst['seed'] + 1 and E(f"JSON.stringify({D}.cur().fam)") == rp.evaluate("JSON.stringify(window.__crsl.duo.cur().fam)"))
    rp.close()

    # ---------- grabación guiada, otra estructura, volver ----------
    ok('Grabación guiada disponible con la Tracks conectada', pg.locator('[data-act="duoRec"]:not([disabled])').count() == 1)
    secs0 = E(f"JSON.stringify({D}.cur().plan.sections.map(x => x.bars))"); pg.keyboard.press('e'); pg.wait_for_timeout(150)
    ok('E: otra estructura (mismos patrones)', E(f"{D}.st().reshuffle") >= 1)
    pg.keyboard.press('3'); pg.wait_for_timeout(150)
    ok('3: estrategia Peak time', E(f"{D}.st().strategy") == 'peak')
    pg.screenshot(path=f'/tmp/duo_tracks_{"en" if EN else "es"}.png', full_page=False)
    pg.click('[data-act="sgMode"][data-v="solo"]'); pg.wait_for_timeout(200)
    ok('Volver a «La Tracks»: la canción de siempre', pg.locator('.duo-tl').count() == 0 and pg.locator('.sg-tl').count() == 1)
    if EN: ok('Inglés: textos del dúo traducidos', 'Canción' not in pg.locator('.duo-mode').inner_text())
    ok('Sin errores de JavaScript', not errors, errors[:3])
    br.close()
print(f'\n{sum(res)}/{len(res)} correctas'); sys.exit(0 if all(res) else 1)
