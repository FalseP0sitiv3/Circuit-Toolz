# v3.20–3.22 · Circuit Tracks + Circuit Rhythm con las DOS Circuits simuladas por USB: la canción troceada por patrones,
# un clic en un trozo lo pone en bucle en las dos, lo siguiente entra al acabar la vuelta (o en el compás), ← → - +,
# silencio y solo, ★ guardar loops y lanzarlos (teclas 1–9), un puerto por Circuit con «Probar», arrancar los dos
# proyectos con el reloj común, proyecto de Circuit Tracks en el pack, .mid, código y la canción y los loops compartidos
# con la herramienta de Circuit Rhythm abierta en el mismo navegador. Datos SINTÉTICOS.
# Uso: python3 tests/duo_ui.py [html de dist/]  (sirve la raíz del repositorio)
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

    # ---------- modo ----------
    view('songs')
    ok('Canciones: «Circuit Tracks» o «Circuit Tracks + Circuit Rhythm»', pg.locator('.duo-mode [data-act="sgMode"]').count() == 2 and pg.locator('.duo-mode').inner_text().count('Circuit Tracks') == 2 and pg.locator('#sgTl').count() == 1)
    pg.click('[data-act="sgMode"][data-v="duo"]'); pg.wait_for_selector('#duoTl')
    ok('13 carriles que suenan (7 de Circuit Tracks y 6 de Circuit Rhythm) en dos grupos, con su puerto', pg.locator('#duoTl .duo-l').count() == 13 and pg.locator('.duo-grp').count() == 2 and 'Circuit Rhythm MIDI' in pg.locator('.duo-grp').nth(0).inner_text(), pg.locator('.duo-grp').all_inner_texts())
    ok('Recuerda el modo', E(f"{L}.settings.songMode") == 'duo')
    pg.click('[data-act="duoStrat"][data-v="dj"]'); pg.wait_for_timeout(200)
    E("(() => { const s = document.querySelector('[data-act=\"duoSet\"][data-k=\"steps\"]'); s.value = '32'; s.dispatchEvent(new Event('change', { bubbles: true })); })()"); pg.wait_for_timeout(200)
    outs = E(f"(() => {{ const o = {D}.outs(); return [o.rhythm?.id, o.tracks?.id, o.same]; }})()")
    ok('Salidas: cada Circuit por su puerto (elegido solo)', outs == ['out2', 'out1', False] and pg.locator('select[data-act="duoPort"]').count() == 2, outs)
    st = E(f"{D}.st()"); plan = E(f"(() => {{ const c = {D}.cur(); return {{ bars: c.plan.bars, scenes: c.plan.scenes.length, secs: c.plan.sections.map(x => [x.id, x.start, x.bars]), blocks: c.blocks.length }}; }})()")
    ok('DJ: múltiplos de 4 compases y 16 escenas como mucho, las mismas en los dos equipos', plan['bars'] % 4 == 0 and plan['bars'] >= 96 and plan['scenes'] <= 16, plan['bars'])
    nb = pg.locator('.duo-b').count()
    ok('La canción troceada: un bloque por patrón y carril', nb > 100 and nb == E(f"{D}.cur().blocks.filter(x => ![5, 6, 11].includes(x.l)).length"), nb)
    tags = set(pg.locator('.duo-b').all_inner_texts())
    ok('Cada bloque dice qué patrón es (L, A, A′, F, B, ↗)', {'A', 'F'} <= tags and tags <= {'L', 'A', 'A′', 'F', 'B', '↗'}, tags)
    pick = E("[...document.querySelectorAll('.snd-sel[data-w=\"duo\"]')].map(x => x.value)")
    ok('El sonido de cada carril de Circuit Tracks, en el propio carril: patch de Synth 1 y 2 y sample de cada Drum por su nombre', len(pick) == 6 and pick[0] != '-1' and pick[1] != '-1' and pick[2:] == ['5', '9', '12', '20'], pick)
    ok('Los carriles de Circuit Rhythm no se cambian aquí', pg.locator('.duo-l .snd').count() == 6)
    ok('MIDI 1 apagado por defecto y percusión extra activada', pg.locator('.duo-l.off').count() == 1 and st['perc'] and st['ext'] == '')
    ok('Lo de guardar en las Circuits va plegado', pg.locator('details.duo-dev:not([open])').count() == 1)
    pg.screenshot(path=f'/tmp/duo_tracks_top_{"en" if EN else "es"}.png', full_page=False)

    # ---------- probar cada Circuit ----------
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    pg.click('[data-act="duoTest"][data-v="rhythm"]'); pg.click('[data-act="duoTest"][data-v="tracks"]'); pg.wait_for_timeout(100)
    rn = [m for m, _ in E("window.__rhSent") if (m[0] & 0xF0) == 0x90]; tn = [m for m, _ in E("window.__trSent") if (m[0] & 0xF0) == 0x90]
    ok('«Probar»: un golpe en Circuit Rhythm (pista 1) y Drum 1 + Synth 1 en Circuit Tracks, cada uno por su puerto', rn == [[0x90, 60, 112]] and [0x99, 60, 112] in tn and any(m[0] == 0x90 for m in tn), (rn, tn))

    # ---------- un trozo en bucle ----------
    drop_i = [i for i, x in enumerate(plan['secs']) if x[0] == 'drop'][0]; drop = plan['secs'][drop_i]
    blk = E(f"(() => {{ const b = {D}.cur().blocks.find(x => x.l === 8 && x.s >= {drop[1] * 16} && x.slot !== 7); return [b.s, b.s + b.len]; }})()")
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    pg.click(f'.duo-b[data-a="{blk[0]}"][data-b="{blk[1]}"] >> nth=0'); pg.wait_for_timeout(1200)
    T0 = E(f"{D}.T.segs.map(x => x.clip)")
    ok('Clic en un bloque: ese trozo en bucle', E(f"{D}.T.sel") == {'from': blk[0], 'to': blk[1]} and T0 == [{'kind': 'song', 'from': blk[0], 'to': blk[1]}] and E(f"{D}.T.playing") == 'notes', (blk, T0))
    rn = [m for m, _ in E("window.__rhSent") if (m[0] & 0xF0) == 0x90]; tn = [m for m, _ in E("window.__trSent") if (m[0] & 0xF0) == 0x90]
    ok('Suenan las dos: Circuit Rhythm la batería (nota 60 en sus canales) y Circuit Tracks bajo, lead y Drum 1–4', rn and all(m[1] == 60 for m in rn) and any(m[0] == 0x99 for m in tn) and any((m[0] & 15) == 0 for m in tn))
    ok('Sin transporte al escuchar: los equipos no arrancan su secuenciador', not any(m[0] in (0xFA, 0xF8) for m, _ in E("window.__rhSent") + E("window.__trSent")))
    ok('Carga antes los patches elegidos en Synth 1 y 2 (solo RAM) y el sample de cada Drum (CC 8, 18, 44 y 50)', sum(1 for m, _ in E("window.__trSent") if m[0] == 0xF0 and m[6] == 0) >= 2 and [m[1] for m, _ in E("window.__trSent") if m[0] == 0xB9 and m[1] in (8, 18, 44, 50)][:4] == [8, 18, 44, 50])
    E("window.__trSent.length = 0")
    pg.click('.snd-b[data-w="duo"][data-kind="drum"][data-k="0"][data-d="1"]'); pg.wait_for_timeout(200)
    d0 = E(f"(() => {{ const b = {L}.banks.find(x => x.id === {S}.bank); return {L}.settings.duoPick[b.id].drums[0]; }})()")
    ok('› en Drum 1: otro sample del pack, y se oye al momento (CC 8)', d0 != 5 and [0xB9, 8, d0] in [m for m, _ in E("window.__trSent")], d0)
    E("window.__trSent.length = 0")
    pg.click('.snd-b[data-w="duo"][data-kind="patch"][data-k="0"][data-d="1"]'); pg.wait_for_timeout(300)
    ok('› en Synth 1: el patch siguiente del pack, a la RAM al momento', sum(1 for m, _ in E("window.__trSent") if m[0] == 0xF0) >= 1 and E("document.querySelector('.snd-sel[data-w=\"duo\"][data-kind=\"patch\"]').value") != pick[0])
    ok('Se ve el trozo y dónde suena', pg.locator('.duo-sel').count() == 1 and not pg.locator('#duoLine').is_hidden() and re.search(T('compás', 'bar'), pg.locator('#duoPos').inner_text()), pg.locator('#duoPos').inner_text())
    n = blk[1] - blk[0]
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(100)
    segs = E(f"{D}.T.segs"); cur = E(f"{D}.T.player.cursor")
    ok('→: el trozo siguiente entra al acabar la vuelta', E(f"{D}.T.sel") == {'from': blk[1], 'to': blk[1] + n} and len(segs) == 2 and segs[1]['clip'] == {'kind': 'song', 'from': blk[1], 'to': blk[1] + n} and segs[1]['at'] >= cur and (segs[1]['at'] - segs[0]['at']) % n == 0, (segs, cur))
    pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(100)
    ok('←: vuelve; sustituye a lo que estaba en cola', E(f"{D}.T.sel") == {'from': blk[0], 'to': blk[1]} and len(E(f"{D}.T.segs")) == 2)
    pg.keyboard.press('+'); pg.wait_for_timeout(100)
    ok('+: el doble de largo', E(f"{D}.T.sel") == {'from': blk[0], 'to': blk[0] + 2 * n})
    pg.keyboard.press('-'); pg.wait_for_timeout(100)
    ok('-: la mitad', E(f"{D}.T.sel") == {'from': blk[0], 'to': blk[0] + n})
    pg.click('[data-act="duoQuant"][data-v="bar"]'); pg.click(f'.duo-bar[data-k="{drop[1] + 1}"]'); pg.wait_for_timeout(100)
    segs = E(f"{D}.T.segs")
    ok('Regla: 2 compases desde el que pulsas; «en el compás» entra en el compás siguiente', E(f"{D}.T.sel") == {'from': (drop[1] + 1) * 16, 'to': (drop[1] + 3) * 16} and (segs[-1]['at'] - segs[-2]['at']) % 16 == 0 and segs[-1]['at'] - E(f"{D}.T.player.cursor") <= 16, segs)
    pg.click('[data-act="duoQuant"][data-v="loop"]')
    pg.click(f'.sg-sec[data-act="duoSec"][data-i="{drop_i}"]'); pg.wait_for_timeout(100)
    ok('Clic en una sección: la sección entera', E(f"{D}.T.sel") == {'from': drop[1] * 16, 'to': (drop[1] + drop[2]) * 16})
    pg.click(f'.duo-b[data-a="{blk[0]}"][data-b="{blk[1]}"] >> nth=0'); pg.wait_for_timeout(100)

    # ---------- cambiar mientras suena ----------
    lead0 = E(f"JSON.stringify({D}.cur().fam.lanes[9])")
    pg.click('[data-act="duoReroll"][data-i="9"]'); pg.wait_for_timeout(200)
    ok('↻ otro patrón solo para Synth 2, sin parar', E(f"JSON.stringify({D}.cur().fam.lanes[9])") != lead0 and E(f"{D}.T.playing") == 'notes' and '1' in E(f"Object.keys({D}.st().lanes)"))
    pg.click('[data-act="duoMute"][data-i="8"]'); E("window.__trSent.length = 0"); pg.wait_for_timeout(700)
    ok('Silenciar Synth 1: deja de recibir notas', not any((m[0] & 0xF0) == 0x90 and (m[0] & 15) == 0 for m, _ in E("window.__trSent")) and pg.locator('.duo-l.muted').count() == 1)
    pg.click('[data-act="duoMute"][data-i="8"]')
    pg.click('[data-act="duoMute"][data-i="0"]', modifiers=['Shift']); E("window.__rhSent.length = 0; window.__trSent.length = 0"); pg.wait_for_timeout(900)
    rn = [m for m, _ in E("window.__rhSent") if (m[0] & 0xF0) == 0x90]; tn = [m for m, _ in E("window.__trSent") if (m[0] & 0xF0) == 0x90]
    ok('Mayús+clic: solo el kick', E(f"{D}.T.solo") == 0 and pg.locator('.duo-l.muted').count() == 12 and not tn and {m[0] & 15 for m in rn} <= {st['rch'][0] - 1}, ({m[0] & 15 for m in rn}, len(tn)))
    pg.click('[data-act="duoMute"][data-i="0"]', modifiers=['Shift'])
    lead1 = E(f"JSON.stringify({D}.cur().fam.lanes[9])"); bass0 = E(f"JSON.stringify({D}.cur().fam.lanes[8])"); pg.click('[data-act="duoLock"][data-i="8"]'); pg.keyboard.press('p'); pg.wait_for_timeout(200)
    ok('Candado en el bajo + otros patrones: el bajo no cambia y sigue sonando el trozo', E(f"JSON.stringify({D}.cur().fam.lanes[8])") == bass0 and E(f"JSON.stringify({D}.cur().fam.lanes[9])") != lead1 and E(f"{D}.T.playing") == 'notes' and E(f"{D}.T.sel") == {'from': blk[0], 'to': blk[1]})
    pos = E(f"(() => {{ const T = {D}.T, p = T.player.pos(), s = T.segs.filter(x => x.at <= p).pop(); return [p, s.at, s.clip.from, s.clip.to]; }})()")
    ok('El bucle se queda en su trozo', pos[3] - pos[2] == n, pos)

    # ---------- guardar loops y lanzarlos ----------
    pg.keyboard.press('g'); pg.wait_for_timeout(200)
    lp = E(f"{D}.loops()")
    ok('★ (G): guarda el trozo como loop, con nombre de su sección y compases', len(lp) == 1 and lp[0]['len'] == n and lp[0]['tempo'] == E(f"{D}.st().tempo") and re.search(r'(c\.|b\.) \d+', lp[0]['name']) and pg.locator('.duo-pad').count() == 1, lp[0]['name'] if lp else lp)
    ok('…guarda las notas de ese trozo (las de la canción, desde el paso 0)', lp and lp[0]['ev'] == E(f"(() => {{ const c = {D}.cur(); return window.__ctpl.duo.snap ? null : null; }})()") or (lp and min(e['s'] for e in lp[0]['ev']) >= 0 and max(e['s'] for e in lp[0]['ev']) < n))
    shared = E("JSON.parse(localStorage.getItem('circuit-tools:duo-loops') || '[]').length")
    ok('…en el almacén común de las dos herramientas', shared == 1)
    pg.click(f'.duo-bar[data-k="{drop[1] + 4}"]'); pg.wait_for_timeout(100); pg.keyboard.press('g'); pg.wait_for_timeout(200)
    ok('Segundo loop', len(E(f"{D}.loops()")) == 2 and pg.locator('.duo-pad').count() == 2)
    # el cursor se lee en el mismo instante de la tecla: después sigue avanzando
    cur1 = E(f"(() => {{ const c = {D}.T.player.cursor; document.body.dispatchEvent(new KeyboardEvent('keydown', {{ key: '1', code: 'Digit1', bubbles: true, cancelable: true }})); return c; }})()"); segs = E(f"{D}.T.segs"); pg.wait_for_timeout(100)
    ok('1 mientras suena: el loop 1 entra en cola', segs[-1]['clip']['kind'] == 'loop' and segs[-1]['clip']['loop']['id'] == lp[0]['id'] and segs[-1]['at'] >= cur1, ([x['clip']['kind'] for x in segs], segs[-1]['at'], cur1))
    pg.wait_for_timeout(120)
    # en cola (borde discontinuo) o, si el punto de cambio ya ha llegado, sonando
    ok('El pad en cola se marca', pg.locator('.duo-pad.queued').count() == 1 or (E(f"{D}.T.segs.at(-1).at <= {D}.T.player.cursor") and pg.locator(f'.duo-pad.on[data-id="{lp[0]["id"]}"]').count() == 1))
    pg.keyboard.press('Space'); pg.wait_for_timeout(150)
    ok('Espacio para; All Notes Off en las dos', E(f"{D}.T.playing") is None and any(m[0] == 0xB0 and m[1] == 123 for m, _ in E("window.__rhSent")) and any(m[0] == 0xB9 and m[1] == 123 for m, _ in E("window.__trSent")))
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    pg.click('.duo-pad >> nth=1 >> .duo-pl'); pg.wait_for_timeout(900)
    rn = [m for m, _ in E("window.__rhSent") if (m[0] & 0xF0) == 0x90]
    ok('Clic en un pad parado: el loop suena en bucle en las dos', E(f"{D}.T.segs[0].clip.kind") == 'loop' and E(f"{D}.T.player.o.to") is None or (E(f"{D}.T.segs[0].clip.kind") == 'loop' and rn), len(rn))
    ok('…se marca el pad que suena y dice qué suena', pg.locator('.duo-pad.on').count() == 1 and 'loop' in pg.locator('#duoPos').inner_text().lower() and pg.locator('#duoLine').is_hidden(), pg.locator('#duoPos').inner_text())
    pg.keyboard.press('Space'); pg.wait_for_timeout(100)
    pg.locator('.duo-pad').first.hover(); pg.click('.duo-pad >> nth=0 >> [data-act="duoLoopRen"]'); pg.fill('#duoLoopName', 'Acid break'); pg.locator('.modal .mfoot .btn.primary').click(); pg.wait_for_timeout(150)
    ok('✎ cambia el nombre', E(f"{D}.loops()[0].name") == 'Acid break' and 'Acid break' in pg.locator('.duo-pad').first.inner_text())

    # ---------- elegir el puerto a mano ----------
    E("(() => { const s = document.querySelector('select[data-act=\"duoPort\"][data-k=\"rhythm\"]'); s.value = 'out1'; s.dispatchEvent(new Event('change', { bubbles: true })); })()"); pg.wait_for_timeout(150)
    ok('Si las dos salen por el mismo puerto, lo avisa y no deja escuchar', E(f"{D}.outs().same") and pg.locator('.duo-miss').count() == 1 and pg.locator('[data-act="duoPlay"][disabled]').count() == 1)
    E("(() => { const s = document.querySelector('select[data-act=\"duoPort\"][data-k=\"rhythm\"]'); s.value = ''; s.dispatchEvent(new Event('change', { bubbles: true })); })()"); pg.wait_for_timeout(150)
    ok('Automático: vuelve a su puerto', E(f"{D}.outs().rhythm.id") == 'out2' and pg.locator('.duo-miss').count() == 0)

    # ---------- guardar en las Circuits ----------
    pg.click('.duo-dev summary'); pg.wait_for_timeout(100)
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    pg.click('[data-act="duoClock"]'); pg.wait_for_timeout(700)
    rs, ts = E("[window.__rhSent.slice(), window.__trSent.slice()]")  # a la vez: sigue sonando
    rc = [(m, round(a, 3)) for m, a in rs if m[0] >= 0xF8 or m[0] in (0xF2, 0xFA, 0xFC)]; tc = [(m, round(a, 3)) for m, a in ts if m[0] >= 0xF8 or m[0] in (0xF2, 0xFA, 0xFC)]
    ok('Arrancar los dos proyectos: Start y reloj a los dos, en el mismo instante y sin notas', rc and rc == tc and any(m == [0xFA] for m, _ in rc) and sum(1 for m, _ in rc if m == [0xF8]) > 20 and not any((m[0] & 0xF0) == 0x90 for m, _ in rs + ts), (len(rc), len(tc)))
    pg.click('[data-act="duoClock"]'); pg.wait_for_timeout(100)
    ok('Parar los dos: Stop a cada uno', any(m == [0xFC] for m, _ in E("window.__rhSent")[-5:]) and any(m == [0xFC] for m, _ in E("window.__trSent")[-5:]))
    E("(() => { const s = document.querySelector('select[data-act=\"duoSet\"][data-k=\"proj\"]'); s.value = '3'; s.dispatchEvent(new Event('change', { bubbles: true })); })()"); pg.wait_for_timeout(150)
    ok('Número de proyecto común (se guarda en la canción)', E(f"{D}.st().proj") == 3 and E("JSON.parse(localStorage.getItem('circuit-tools:duo')).st.proj") == 3)
    pg.click('[data-act="duoToPack"]'); pg.wait_for_timeout(600)
    info = E(f"""(async () => {{ const lib = {L}, b = lib.banks.find(x => x.id === {S}.bank), k = lib.kitById(b.kit.projects), r = await lib.store.getMany('kitdata', [k.id + ':p2']);
      const d = r[0].bytes, sc = d[0x2C1] + 1, c = {D}.cur(); return {{ name: k.projects[2].name, size: d.length, magic: String.fromCharCode(...d.subarray(0, 4)), tempo: d[0x34], scenes: sc, want: c.plan.scenes.length, root: d[0x26cfc + 16], keys: !!k.projects[2].uses, uses: k.projects[2].uses }}; }})()""")
    ok('Guardar en el pack: proyecto 3 de 160 780 bytes (USER) con sus escenas, tempo y tónica', info['size'] == 160780 and info['magic'] == 'USER' and info['scenes'] == info['want'] and info['tempo'] == E(f"{D}.st().tempo") and info['root'] == st['root'] and info['name'].startswith('Duo'), {k: info[k] for k in ('size', 'scenes', 'want', 'tempo', 'name')})
    ok('…con los patches y samples del pack', info['keys'] and d0 in info['uses']['samples'] and 20 in info['uses']['samples'] and len(info['uses']['patches']) == 2, info['uses'])
    ok('El proyecto aparece ocupado en la lista', T('ocupado', 'in use') in pg.locator('select[data-act="duoSet"][data-k="proj"] option[value="3"]').inner_text())
    zipn = E(f"(async () => {{ const lib = {L}, b = lib.banks.find(x => x.id === {S}.bank), o = await lib.ctpBuild(b); const u8 = o.bytes || o; return {{ n: u8.length, lost: o.lost }}; }})()")
    ok('El .circuittrackspack lo lleva', zipn['n'] > 1000 and not zipn['lost'], zipn)
    with pg.expect_download() as dl: pg.click('[data-act="duoMidi"]')
    fmt, ntrk, names = smf(open(dl.value.path(), 'rb').read())
    ok('.mid de las dos partes: SMF tipo 1, una pista por carril que suena', fmt == 1 and ntrk >= 12 and 'Tracks · Synth 1 (' + T('bajo', 'bass') + ')' in names and 'Rhythm · Kick' in names, names[:4])
    pg.click('[data-act="duoCopy"]'); pg.wait_for_timeout(300)
    code = E("document.querySelector('.duo-code')?.value || ''")
    if pg.locator('.modal').count(): pg.locator('.modal .mfoot .btn').last.click()
    if not code: code = E("navigator.clipboard.readText().catch(() => '')")
    ok('Copiar código: DUO2.…', str(code).startswith('DUO2.'), str(code)[:20])
    seed = E(f"{D}.st().seed"); pg.keyboard.press('n'); pg.wait_for_timeout(150)
    pg.click('[data-act="duoPaste"]'); pg.fill('#duoCode', code); pg.locator('.modal .mfoot .btn.primary').click(); pg.wait_for_timeout(200)
    ok('Pegar código: vuelve la misma canción (con el candado del bajo y el proyecto 3)', E(f"{D}.st().seed") == seed and E(f"JSON.stringify({D}.cur().fam.lanes[8])") == bass0 and E(f"{D}.st().proj") == 3)

    # ---------- la otra herramienta en el mismo navegador ----------
    rp = ctx.new_page(); rp.on('pageerror', lambda e: errors.append('Rhythm: ' + str(e)))
    rp.goto(BASE + 'circuit-rhythm/dist/' + RFILE); rp.wait_for_function('window.__crsl && window.__crsl.duo')
    rp.click('.tab[data-view="songs"]'); rp.wait_for_timeout(300)
    if rp.locator('[data-act="song-mode"][data-v="duo"]').count(): rp.click('[data-act="song-mode"][data-v="duo"]'); rp.wait_for_timeout(300)
    rst = rp.evaluate("window.__crsl.duo.st()")
    ok('La herramienta de Circuit Rhythm abre la misma canción (semilla, estructura, candado y proyecto)', rst['seed'] == E(f"{D}.st().seed") and rst['strategy'] == E(f"{D}.st().strategy") and '8' in rst['frozen'] and rst.get('proj') == 3, (rst['seed'], rst.get('proj')))
    ok('…con las mismas escenas y los mismos loops', rp.evaluate("window.__crsl.duo.cur().plan.scenes.map(s => s.bars)") == E(f"{D}.cur().plan.scenes.map(s => s.bars)") and rp.evaluate("window.__crsl.duo.loops().map(x => x.name)") == E(f"{D}.loops().map(x => x.name)"))
    rp.click('[data-act="mu-new"]'); pg.wait_for_timeout(500)
    ok('Lo que cambias en Circuit Rhythm aparece en Circuit Tracks', E(f"{D}.st().seed") != rst['seed'] and E(f"{D}.st().seed") == rp.evaluate("window.__crsl.duo.st().seed") and E(f"JSON.stringify({D}.cur().fam)") == rp.evaluate("JSON.stringify(window.__crsl.duo.cur().fam)"))
    rp.locator('.duo-pad').nth(1).hover(); rp.click('.duo-pad >> nth=1 >> [data-act="duo-loop-del"]'); pg.wait_for_timeout(500)
    ok('…y los loops que quitas allí desaparecen aquí', len(E(f"{D}.loops()")) == 1 and pg.locator('.duo-pad').count() == 1)
    rp.close()

    # ---------- teclas, otra estructura, volver ----------
    ok('Grabación guiada disponible con Circuit Tracks conectada', pg.locator('[data-act="duoRec"]:not([disabled])').count() == 1)
    pg.keyboard.press('e'); pg.wait_for_timeout(150)
    ok('E: otra estructura (mismos patrones)', E(f"{D}.st().reshuffle") >= 1)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
    pg.locator('.duo-pad').first.hover(); pg.click('.duo-pad >> nth=0 >> [data-act="duoLoopDel"]'); pg.wait_for_timeout(150)
    ok('✕ quita el loop; sin loops, explica cómo se hacen', len(E(f"{D}.loops()")) == 0 and pg.locator('.duo-pad').count() == 0 and pg.locator('.duo-loops .note').count() >= 1)
    pg.click(f'.duo-b >> nth=40'); pg.wait_for_timeout(300)
    pg.screenshot(path=f'/tmp/duo_tracks_{"en" if EN else "es"}.png', full_page=False)
    pg.keyboard.press('Space'); pg.wait_for_timeout(100)
    pg.click('[data-act="sgMode"][data-v="solo"]'); pg.wait_for_timeout(200)
    ok('Volver a «Circuit Tracks»: su canción', pg.locator('#duoTl').count() == 0 and pg.locator('#sgTl').count() == 1)
    if EN:
        pg.click('[data-act="sgMode"][data-v="duo"]'); pg.wait_for_selector('#duoTl')
        txt = pg.locator('#view').inner_text() if pg.locator('#view').count() else pg.locator('body').inner_text()
        bad = [w for w in ('Canción', 'Mis loops', 'Salidas', 'Probar', 'compases', 'Guardar', 'Escuchar') if w in txt]
        ok('Inglés: textos traducidos', not bad, bad)
    # ---------- v3.23 · la otra Circuit a la vez: en Patrones y en la canción de Circuit Tracks ----------
    if E("window.__ctpl.solo.T.playing"): pg.keyboard.press('Space'); pg.wait_for_timeout(100)
    view('patterns'); pg.wait_for_timeout(300)
    pub = E("JSON.parse(localStorage.getItem('circuit-tools:pattern:tracks') || 'null')")
    ok('El patrón de Patrones queda para la herramienta de Circuit Rhythm', pub and pub['from'] == 'tracks' and pub['ev'] and pub['steps'] == E(f"{S}.pat.steps") and all(e['s'] < pub['steps'] for e in pub['ev']), pub and len(pub['ev']))
    ok('«Con Circuit Rhythm»: No · Su patrón (reloj) · Patrón de su herramienta', pg.locator('.sendbox .link-ctl [data-act="linkSet"]').count() == 3)
    def firsts():
        rh = E("window.__rhSent"); tr = E("window.__trSent")
        return rh, tr, next((at for m, at in tr if (m[0] & 0xF0) == 0x90), None)
    steps_ms = lambda: int(E(f"60000 / {S}.pat.tempo / 4 * {S}.pat.steps")) + 300
    pg.click('.sendbox [data-act="linkSet"][data-v="clock"]'); pg.wait_for_timeout(150)
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    pg.click('[data-act="patPlay"][data-loop="0"]'); pg.wait_for_timeout(900)
    rh, tr, t0 = firsts(); fa = next((at for m, at in rh if m[0] == 0xFA), None)
    first_step = E(f"Math.min(...{S}.pat.notes.map(n => n.t))") if E(f"{S}.pat.notes?.length") else 0
    ok('Su patrón (reloj): Start y reloj a Circuit Rhythm, a la vez que el patrón en Circuit Tracks', fa is not None and t0 is not None and any(m[0] == 0xF8 for m, _ in rh) and abs((t0 - fa) - first_step * E(f"60000 / {S}.pat.tempo / 4")) < 8, None if fa is None or t0 is None else round(t0 - fa, 1))
    ok('…sin notas: Circuit Rhythm toca lo suyo', not [m for m, _ in rh if (m[0] & 0xF0) == 0x90])
    pg.wait_for_timeout(steps_ms())
    other = {'from': 'rhythm', 'name': 'Groove de prueba', 'steps': 16, 'tempo': 126, 'swing': 50, 'pre': [[0xB0, 8, 3]], 'ev': [{'s': 0, 'ch': 0, 'n': 60, 'v': 110, 'd': 0.5}, {'s': 4, 'ch': 1, 'n': 60, 'v': 100, 'd': 0.5}, {'s': 8, 'ch': 0, 'n': 60, 'v': 110, 'd': 0.5}]}
    E(f"localStorage.setItem('circuit-tools:pattern:rhythm', JSON.stringify({json.dumps(other)})); window.__ctpl.solo.link.data = null")
    pg.click('.sendbox [data-act="linkSet"][data-v="pattern"]'); pg.wait_for_timeout(150)
    ok('Patrón de su herramienta: se ve cuál', 'Groove de prueba' in pg.locator('#linkInfo').inner_text(), pg.locator('#linkInfo').inner_text())
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    pg.click('[data-act="patPlay"][data-loop="0"]'); pg.wait_for_timeout(900)
    rh, tr, t0 = firsts(); rn = [(m, at) for m, at in rh if (m[0] & 0xF0) == 0x90]
    tstart = E("window.__ctpl.solo.link.ref?.start")
    ok('Circuit Rhythm toca, nota a nota y a la vez, el patrón de su herramienta', rn and rn[0][0] == [0x90, 60, 110] and tstart is not None and abs(rn[0][1] - tstart) < 6, None if not rn or tstart is None else (rn[0][0], round(rn[0][1] - tstart, 1)))
    ok('…con el sample de cada pista (CC 8) y sin transporte', [0xB0, 8, 3] in [m for m, _ in rh] and not any(m[0] in (0xFA, 0xF8) for m, _ in rh))
    pg.wait_for_timeout(steps_ms())
    # en bucle, y parar para las dos
    E("window.__rhSent.length = 0")
    pg.click('[data-act="patPlay"][data-loop="1"]'); pg.wait_for_timeout(700)
    ok('En bucle, Circuit Rhythm sigue con él', len([m for m, _ in E("window.__rhSent") if (m[0] & 0xF0) == 0x90]) >= 1 and E("window.__ctpl.solo.link.player.playing"))
    pg.click('[data-act="patPlay"][data-loop="1"]') if pg.locator('[data-act="patStop"]').count() == 0 else pg.click('[data-act="patStop"]')
    pg.wait_for_timeout(200)
    ok('Parar: se paran las dos', not E("window.__ctpl.solo.link.player.playing") and any(m[0] == 0xB0 and m[1] == 123 for m, _ in E("window.__rhSent")))
    # en la canción de Circuit Tracks
    view('songs'); pg.click('[data-act="sgMode"][data-v="solo"]'); pg.wait_for_selector('#sgTl')
    ok('En Canciones, el mismo «Con Circuit Rhythm»', pg.locator('.link-ctl [data-act="linkSet"][data-v="pattern"].on').count() == 1)
    E("window.__rhSent.length = 0; window.__trSent.length = 0")
    pg.click('#sgTl .duo-b >> nth=10'); pg.wait_for_timeout(900)
    rh, tr, t0 = firsts()
    ok('Un trozo de la canción en bucle: Circuit Rhythm suena con él', E("window.__ctpl.solo.T.playing") == 'notes' and t0 is not None and [m for m, _ in rh if (m[0] & 0xF0) == 0x90])
    ok('La canción de Circuit Tracks: el patch de Synth 1 y 2 en su carril, del pack', pg.locator('.snd-sel[data-w="solo"][data-kind="patch"]').count() == 2 and pg.locator('.snd-sel[data-w="solo"][data-kind="drum"]').count() == 4)
    E("window.__trSent.length = 0")
    pg.click('.snd-b[data-w="solo"][data-kind="patch"][data-k="0"][data-d="1"]'); pg.wait_for_timeout(300)
    ok('› en Synth 1: el patch siguiente, a la RAM al momento (SysEx)', E(f"{S}.song.patches[0]") and any(m[0] == 0xF0 for m, _ in E("window.__trSent")), E(f"{S}.song.patches[0]"))
    pg.keyboard.press('Space'); pg.wait_for_timeout(150)
    ok('Espacio: se paran las dos', not E("window.__ctpl.solo.T.playing") and not E("window.__ctpl.solo.link.player.playing"))
    pg.click('.link-ctl [data-act="linkSet"][data-v="off"]'); pg.wait_for_timeout(100)
    ok('Sin errores de JavaScript', not errors, errors[:3])
    br.close()
print(f'\n{sum(res)}/{len(res)} correctas'); sys.exit(0 if all(res) else 1)
