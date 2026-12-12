# v3.19 · Pack para Components (.circuittrackspack): abrir un pack como pack (patches en su orden, samples y proyectos
# guardados con él), la ventana «⤓ Para Components» (samples de otro pack, de un .zip o de audio suelto, convertidos a
# 48 kHz · 16 bit · mono; quitar samples; 196,6 s; proyectos que tocarían otra cosa), descargar y leer el .circuittrackspack,
# recargar, borrar el pack y Ctrl K. Datos SINTÉTICOS. Uso: python3 tests/ctpack_ui.py [html de dist/]
import sys, os, re, io, json, math, struct, zipfile, tempfile, threading, http.server, functools
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FAKE_MIDI = re.search(r'FAKE_MIDI = """(.*?)"""', open(os.path.join(ROOT, 'tests', 'browser_test.py')).read(), re.S).group(1)
FILE = sys.argv[1] if len(sys.argv) > 1 else 'Circuit_Tracks_Patch_Library_Editor.html'
EN = FILE.endswith('_EN.html')
T = lambda es, en: en if EN else es
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8791), functools.partial(Q, directory=os.path.join(ROOT, 'dist'))); threading.Thread(target=srv.serve_forever, daemon=True).start()
res = []; errors = []
def ok(name, cond, extra=''): res.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name + (' · ' + str(extra) if extra != '' else ''))

# ---------- datos sintéticos ----------
def wav(sec, rate=48000, ch=1, f=110.0, amp=0.4):
    n = int(sec * rate); frames = bytearray()
    for i in range(n):
        v = int(amp * 32767 * math.sin(2 * math.pi * f * i / rate))
        frames += struct.pack('<h', v) * ch
    hdr = b'RIFF' + struct.pack('<I', 36 + len(frames)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, ch, rate, rate * 2 * ch, 2 * ch, 16) + b'data' + struct.pack('<I', len(frames))
    return hdr + bytes(frames)
def silent(sec):
    n = int(sec * 48000) * 2
    return b'RIFF' + struct.pack('<I', 36 + n) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, 48000, 96000, 2, 16) + b'data' + struct.pack('<I', n) + bytes(n)
def ncs(name, s1=5, s2=9, drums=(0, 2, 4, 8), step=1):
    d = bytearray(160780); d[0:4] = b'USER'; d[16:48] = name.encode().ljust(32, b' '); d[0x34] = 124
    d[0xCD64] = s1; d[0xCD6C] = s2; d[0x1A278:0x1A27C] = bytes(drums)
    for t in range(4):
        for p in range(8):
            b = 0xCD74 + t * 0x3540 + p * 0x6A8; d[b + 0x40:b + 0x60] = b'\xff' * 32
    b = 0xCD74 + 1 * 0x3540; d[b + 3] = 100; d[b + 0x60 + 3] = 1; d[b + 0x40 + 3] = step
    return bytes(d)
bank = open(os.path.join(ROOT, 'tests', 'out', 'bank64.syx'), 'rb').read()
msgs = [bytearray(bank[i:i + 350]) for i in range(0, len(bank), 350) if bank[i] == 0xF0]
for m in msgs: m[6] = 0; m[7] = 0          # Replace Patch → Replace Current Patch, como en los packs
NP = len(msgs)
def pack_bytes():
    idx = {'name': 'Dark Pack', 'color': 'orange', 'product': 'circuit-tracks', 'version': '2.0', 'projects': [], 'samples': [], 'patches': []}
    z = io.BytesIO(); zf = zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED)
    zf.writestr('projects/', b'')
    for i in range(64):
        idx['projects'].append({'name': 'Song 1' if i == 0 else '', 'url': f'projects/project_{i}.ncs'})
        if i == 0: zf.writestr(f'projects/project_{i}.ncs', ncs('Song 1'))
    zf.writestr('samples/', b'')
    S = {0: ('Kick', wav(0.4, f=55)), 1: ('Snare', wav(0.3, f=200)), 2: ('Hat', wav(0.2, f=3000)), 4: ('Clap 44k', wav(0.3, rate=44100, ch=2, f=900))}
    for i in range(64):
        idx['samples'].append({'name': S[i][0] if i in S else '', 'url': f'samples/sample_{i}.wav'})
        if i in S: zf.writestr(f'samples/sample_{i}.wav', S[i][1])
    zf.writestr('patches/', b'')
    for i in range(128):
        idx['patches'].append({'name': f'P{i}' if i < NP else 'Initial Patch', 'url': f'patches/patch_{i}.syx'})
        if i < NP: zf.writestr(f'patches/patch_{i}.syx', bytes(msgs[i]))
    zf.writestr('index.json', json.dumps(idx)); zf.close(); return z.getvalue()
tmp = tempfile.mkdtemp()
PACK = os.path.join(tmp, 'Dark Pack.circuittrackspack'); open(PACK, 'wb').write(pack_bytes())
K1 = os.path.join(tmp, '01 Sub Kick.wav'); open(K1, 'wb').write(wav(0.5, f=45))
K2 = os.path.join(tmp, 'Rim 44k.wav'); open(K2, 'wb').write(wav(0.2, rate=44100, ch=2, f=1200))
LONG = []
for i in range(3):
    pth = os.path.join(tmp, f'{i + 1:02d} Drone {i + 1}.wav'); open(pth, 'wb').write(silent(70)); LONG.append(pth)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 1500, 'height': 950}, accept_downloads=True); ctx.add_init_script(FAKE_MIDI)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    E = pg.evaluate
    pg.goto('http://127.0.0.1:8791/' + FILE); pg.wait_for_selector('.top .brand')
    L = 'window.__ctpl.lib'; S = 'window.__ctpl.S'
    def view(v): pg.click(f'.tabs-main button[data-v="{v}"]'); pg.wait_for_timeout(300)
    def close_modal(): pg.locator('.modal .mfoot .btn').last.click(); pg.wait_for_timeout(250)
    def open_win():
        pg.click('.row2 [data-act="ctpOpenModal"].primary'); pg.wait_for_selector('.modal .ctp'); pg.wait_for_timeout(200)
    def chooser(click_sel, files):
        with pg.expect_file_chooser() as fc: pg.click(click_sel)
        fc.value.set_files(files)
    view('banks')
    ok('Packs tiene «⤓ Para Components», «128 .syx (.zip)» y «Abrir pack de Components…»', pg.locator('[data-act="ctpOpenModal"].primary').count() == 1 and pg.locator('[data-act="bankExport"]').count() == 1 and pg.locator('[data-act="ctpOpen"]').count() == 1)
    ok('El aviso ya no dice que hay que montar el pack en Components', not re.search('lo crea Components|Components creates', pg.locator('.status').first.inner_text()))

    # ---------- abrir un pack ----------
    nb0 = E(f'{L}.banks.length')
    chooser('[data-act="ctpOpen"]', PACK)
    pg.wait_for_selector('.modal .statgrid', timeout=30000); pg.wait_for_timeout(200)
    txt = pg.locator('.modal').last.inner_text()
    stats = [x.inner_text() for x in pg.locator('.modal .stat strong').all()]
    ok('Abrir: un resumen con patches en su orden, nuevos, samples y proyectos', stats[:1] == [str(NP)] and stats[2] == '4' and stats[3] == '1', stats)
    ok('…y avisa del sample convertido', re.search(T('1 sample\\(s\\) no estaban', '1 sample\\(s\\) weren'), txt))
    pg.screenshot(path=f'/tmp/ctpack_open_{"en" if EN else "es"}.png'); close_modal()
    bk = E(f'{S}.bank'); info = E(f"(() => {{ const b = {L}.banks.find(x => x.id === '{bk}'); return {{ n: {L}.banks.length, name: b.name, filled: b.slots.filter(Boolean).length, first: {L}.byId(b.slots[0]).name, kit: b.kit, faces: {L}.faces().length }}; }})()")
    ok('Crea un pack con su nombre y lo abre', info['n'] == nb0 + 1 and info['name'] == 'Dark Pack' and E(f'{S}.view') == 'banks')
    ok('Los patches en el mismo orden que en el pack', info['filled'] == NP and info['first'].strip() == msgs[0][9:25].decode().strip(), info['first'])
    ok('Los patches entran en la biblioteca', info['faces'] >= NP)
    ok('Samples y proyectos guardados con el pack', info['kit']['samples'] and info['kit']['projects'] and info['kit']['samples'] == info['kit']['projects'])
    line = pg.locator('.ctpline').inner_text()
    ok('La línea del mapa dice qué samples y proyectos lleva', 'Dark Pack' in line and re.search(T('4 · .* s de 196,6 s', '4 · .* s of 196.6 s'), line), line)
    kit = E(f"{L}.kitById('{info['kit']['samples']}')")
    ok('El sample a 44,1 kHz estéreo queda a 48 kHz mono', kit['samples'][4]['conv'] and abs(kit['samples'][4]['sec'] - 0.3) < 0.01)

    # ---------- la ventana ----------
    open_win()
    win = pg.locator('.modal .ctp')
    ok('Ventana: nombre, patches, samples y proyectos', win.locator('#ctpName').input_value() == 'Dark Pack' and re.search(f'{NP} {T("de", "of")} 128', win.inner_text()))
    ok('…los samples del pack, marcados', win.locator(f'input.ctp-s[value="{kit["id"]}"]').is_checked())
    ok('…los proyectos del pack, marcados', win.locator(f'input.ctp-p[value="{kit["id"]}"]').is_checked())
    ok('…el tiempo frente a 196,6 s', re.search(T('s de 196,6 s · 4 de 64', 's of 196.6 s · 4 of 64'), win.inner_text()))
    ok('…sin avisos de proyectos', win.locator('.ctpwarn').count() == 0)
    pg.screenshot(path=f'/tmp/ctpack_win_{"en" if EN else "es"}.png'); close_modal()
    # cambiar el patch del slot 10 (Synth 2 del proyecto)
    E(f"(async () => {{ const b = {L}.banks.find(x => x.id === '{bk}'); [b.slots[9], b.slots[30]] = [b.slots[30], b.slots[9]]; await {L}.saveBank(b); }})()"); pg.wait_for_timeout(200)
    view('library'); view('banks')
    ok('La línea avisa de un proyecto que tocaría otra cosa', re.search(T('1 proyecto\\(s\\) tocarían', '1 project\\(s\\) would'), pg.locator('.ctpline').inner_text()))
    open_win(); win = pg.locator('.modal .ctp')
    ok('La ventana dice qué proyecto y qué slot', re.search(T('Proyecto 1 «Song 1»: patch 10', 'Project 1 “Song 1”: patch 10'), win.inner_text()), win.locator('.ctpwarn').inner_text() if win.locator('.ctpwarn').count() else '')
    # quitar el sample 3 (lo usa el proyecto)
    win.locator('summary').first.click(); tot0 = E(f"{L}.ctpInfo({L}.banks.find(x => x.id === '{bk}')).totals.total")
    win.locator('[data-act="ctpDrop"][data-k="2"]').click(); pg.wait_for_timeout(300); win = pg.locator('.modal .ctp')
    info2 = E(f"(() => {{ const x = {L}.ctpInfo({L}.banks.find(b => b.id === '{bk}')); return {{ n: x.totals.n, t: x.totals.total, ch: x.changes }}; }})()")
    ok('✕ quita el sample de este pack: baja el tiempo', info2['n'] == 3 and info2['t'] < tot0)
    ok('…y el aviso suma el sample 3', info2['ch'][0]['samples'] == [2] and re.search('sample 3', win.inner_text()))
    ok('…la fila queda tachada con ↺ para volver a ponerlo', win.locator('tr.off').count() == 1 and win.locator('[data-act="ctpDrop"][data-k="2"]').inner_text() == '↺')
    win.locator('[data-act="ctpDrop"][data-k="2"]').click(); pg.wait_for_timeout(300)
    ok('↺ lo vuelve a poner', E(f"{L}.ctpInfo({L}.banks.find(b => b.id === '{bk}')).totals.n") == 4)
    win = pg.locator('.modal .ctp')
    win.locator('[data-act="ctpPlay"][data-k="0"]').click(); pg.wait_for_timeout(300)
    ok('▶ escucha un sample sin errores', not errors, errors[:1])

    # ---------- añadir samples sueltos ----------
    chooser('.modal [data-act="ctpAddKit"]', [K1, K2]); pg.wait_for_function(f"{L}.banks.find(b => b.id === '{bk}').kit.samples !== '{kit['id']}'", timeout=20000); pg.wait_for_timeout(300)
    b2 = E(f"{L}.banks.find(b => b.id === '{bk}').kit"); k2 = E(f"{L}.kitById('{b2['samples']}')")
    ok('Añadir audio suelto: un kit nuevo, elegido para el pack', k2 and k2['from'] == 'files' and pg.locator(f'.modal input.ctp-s[value="{k2["id"]}"]').is_checked())
    ok('…el número de delante elige el slot y el nombre queda limpio', k2['samples'][0]['name'] == 'Sub Kick' and k2['samples'][1]['name'] == 'Rim 44k', [s and s['name'] for s in k2['samples'][:3]])
    ok('…el de 44,1 kHz estéreo, convertido', k2['samples'][1]['conv'] and not k2['samples'][0]['conv'])
    ok('…los proyectos siguen siendo los del pack, con aviso de los samples que cambian', b2['projects'] == kit['id'] and re.search('sample 1', pg.locator('.modal .ctpwarn').inner_text()))
    ok('…un aviso dice cuántos y cuántos convertidos', re.search(T('2 sample\\(s\\) en el pack · 1 convertido', '2 sample\\(s\\) in the pack · 1 converted'), pg.locator('.toast').last.inner_text()))
    # volver a los del pack y probar «Vacíos»
    pg.locator(f'.modal input.ctp-s[value="{kit["id"]}"]').check(); pg.wait_for_timeout(300)
    pg.locator('.modal input.ctp-p[value=""]').check(); pg.wait_for_timeout(300)
    b3 = E(f"{L}.banks.find(b => b.id === '{bk}').kit")
    ok('Elegir los samples del pack y proyectos vacíos se guarda', b3['samples'] == kit['id'] and b3['projects'] is None and pg.locator('.modal .ctpwarn').count() == 0)
    ok('El kit de audio suelto que ya no usa nadie se borra', E(f"!{L}.kitById('{k2['id']}')"))
    pg.locator(f'.modal input.ctp-p[value="{kit["id"]}"]').check(); pg.wait_for_timeout(300)

    # ---------- descargar ----------
    pg.fill('.modal #ctpName', 'Dark Pack v2'); pg.locator('.modal #ctpName').dispatch_event('change'); pg.wait_for_timeout(200)
    with pg.expect_download() as dl: pg.click('.modal [data-act="ctpGo"]')
    d = dl.value; data = open(d.path(), 'rb').read(); pg.wait_for_timeout(300)
    ok('Descarga un .circuittrackspack con el nombre del pack', d.suggested_filename == 'Dark Pack v2.circuittrackspack', d.suggested_filename)
    ok('…y la ventana se cierra con un aviso', pg.locator('.modal .ctp').count() == 0 and re.search('Upload Pack', pg.locator('.toast').last.inner_text()))
    z = zipfile.ZipFile(io.BytesIO(data)); names = z.namelist(); idx = json.loads(z.read('index.json'))
    ok('ZIP como los de Components: carpetas, index.json al final', names[-1] == 'index.json' and {'projects/', 'samples/', 'patches/'} <= set(names))
    ok('index.json: circuit-tracks 2.0, 64 + 64 + 128', idx['product'] == 'circuit-tracks' and idx['version'] == '2.0' and idx['name'] == 'Dark Pack v2' and len(idx['projects']) == 64 and len(idx['samples']) == 64 and len(idx['patches']) == 128)
    pat = [n for n in names if n.startswith('patches/patch_')]
    ok('Los patches del mapa, con el cambio de orden', len(pat) == NP and z.read('patches/patch_9.syx') == bytes(msgs[30]) and z.read('patches/patch_30.syx') == bytes(msgs[9]))
    ok('…los huecos como «Initial Patch», sin archivo', idx['patches'][NP]['name'] == 'Initial Patch' and f'patches/patch_{NP}.syx' not in names)
    wavs = [n for n in names if n.startswith('samples/sample_')]
    hdr = lambda n: struct.unpack('<HHIIHH', z.read(n)[20:36])
    ok('Los 4 samples, a 48 kHz · 16 bit · mono', len(wavs) == 4 and all(hdr(n)[1] == 1 and hdr(n)[2] == 48000 and hdr(n)[5] == 16 for n in wavs), [hdr(n) for n in wavs])
    ok('…con su nombre', [idx['samples'][i]['name'] for i in (0, 1, 2, 4)] == ['Kick', 'Snare', 'Hat', 'Clap 44k'])
    ok('El proyecto del pack, intacto', z.read('projects/project_0.ncs') == ncs('Song 1') and idx['projects'][0]['name'] == 'Song 1')

    # ---------- pasarse de 196,6 s ----------
    open_win(); chooser('.modal [data-act="ctpAddKit"]', LONG); pg.wait_for_function(f"{L}.banks.find(b => b.id === '{bk}').kit.samples !== '{kit['id']}'", timeout=30000); pg.wait_for_timeout(400)
    win = pg.locator('.modal .ctp')
    ok('Con 210 s: el aviso en rojo, la lista abierta y la descarga apagada', win.locator('.ctpbud.over').count() == 1 and win.locator('details.ctpsl[open]').count() == 1 and pg.locator('.modal [data-act="ctpGo"]').is_disabled())
    pg.screenshot(path=f'/tmp/ctpack_over_{"en" if EN else "es"}.png')
    win.locator('[data-act="ctpDrop"][data-k="2"]').click(); pg.wait_for_timeout(300)
    ok('Quitando uno cabe y se puede descargar', not pg.locator('.modal [data-act="ctpGo"]').is_disabled() and pg.locator('.modal .ctpbud.over').count() == 0)
    pg.locator(f'.modal input.ctp-s[value="{kit["id"]}"]').check(); pg.wait_for_timeout(300); close_modal()

    # ---------- recargar, Ctrl K, borrar ----------
    pg.reload(); pg.wait_for_selector('.top .brand'); pg.wait_for_timeout(300); view('banks')
    pg.select_option('select[data-act="bankSel"]', bk); pg.wait_for_timeout(300)
    ok('Al recargar, el pack conserva sus samples y proyectos', 'Dark Pack' in pg.locator('.ctpline').inner_text() and E(f"!!{L}.kitById('{kit['id']}')"))
    pg.keyboard.press('Control+KeyK'); pg.wait_for_timeout(200); pg.keyboard.type(T('para components', 'for components')); pg.wait_for_timeout(250)
    ok('Ctrl K: «Pack para Components…»', re.search(T('Pack para Components', 'Pack for Components'), pg.locator('.pal, .palette, [role="dialog"]').first.inner_text()))
    pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    ok('…abre la ventana', pg.locator('.modal .ctp').count() == 1); close_modal()
    E(f"(async () => {{ const l = {L}; await l.deleteBank('{bk}'); }})()"); pg.wait_for_timeout(300)
    ok('Borrar el pack borra sus samples y proyectos guardados', E(f"{L}.kits.length") == 0)
    # importar el pack de la forma de siempre: el informe explica dónde abrirlo como pack
    pg.set_input_files('#fileIn', PACK); pg.wait_for_selector('.modal', timeout=30000)
    ok('Importarlo como siempre: el informe dice cómo tenerlo como pack', re.search(T('Abrir pack de Components', 'Open Components pack'), pg.locator('.modal').last.inner_text()))
    close_modal()
    ok('Sin errores en la página', not errors, errors[:3])
    b.close()
print(f'{sum(res)}/{len(res)}')
sys.exit(0 if all(res) else 1)
