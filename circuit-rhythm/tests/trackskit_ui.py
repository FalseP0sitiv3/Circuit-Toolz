"""v2.14: kit de 64 samples para Circuit Tracks. Kit nuevo (64 slots, 4 páginas, 196,6 s, una página por pista
Drum, sin BPM ni Beat Match), rellenarlo, un sample de más de 30 s que en Circuit Tracks no se corta, el editor de la
distribución en 64, exportar WAV numerados («01 Kick.wav» + kit.csv) y el .circuittrackspack solo con samples, importar
un .circuittrackspack (sus samples como kit), Patrones y Canciones con un kit abierto, y que los packs de Circuit Rhythm
siguen igual. Uso: python3 tests/trackskit_ui.py dist/Circuit_Rhythm_Sample_Library.html /tmp/crsl_fixture"""
import base64, io, json, os, struct, sys, time, zipfile, math
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from browser_test import MOCK, wait_idle

HTML = os.path.abspath(sys.argv[1]); FIX = sys.argv[2]
EN = '_EN' in HTML
L = lambda es, en: en if EN else es
checks = []
def ok(c, m): checks.append((bool(c), m)); print(('  ✓ ' if c else '  ✗ ') + m)
files = {}
root = os.path.join(FIX, 'Samples')
for d, _, fs in os.walk(root):
    for f in fs:
        p = os.path.join(d, f); files[os.path.relpath(p, root)] = base64.b64encode(open(p, 'rb').read()).decode()
def wav(sec, f=220.0, rate=48000):
    n = int(sec * rate); data = b''.join(struct.pack('<h', int(9000 * math.sin(2 * math.pi * f * i / rate))) for i in range(n))
    return b'RIFF' + struct.pack('<I', 36 + len(data)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, rate, rate * 2, 2, 16) + b'data' + struct.pack('<I', len(data)) + data
def ctpack():
    idx = {'name': 'Tracks Kit', 'color': 'orange', 'product': 'circuit-tracks', 'version': '2.0', 'projects': [{'name': '', 'url': f'projects/project_{i}.ncs'} for i in range(64)], 'samples': [], 'patches': [{'name': 'Initial Patch', 'url': f'patches/patch_{i}.syx'} for i in range(128)]}
    z = io.BytesIO(); zf = zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED)
    S = {0: ('Deep Kick', wav(0.4, 50)), 17: ('Rim Shot', wav(0.15, 900)), 40: ('Metal Hat', wav(0.1, 5000))}
    for i in range(64):
        idx['samples'].append({'name': S[i][0] if i in S else '', 'url': f'samples/sample_{i}.wav'})
        if i in S: zf.writestr(f'samples/sample_{i}.wav', S[i][1])
    zf.writestr('index.json', json.dumps(idx)); zf.close(); return base64.b64encode(z.getvalue()).decode()
errors = []
SHOTS = '/tmp/crsl_shots'; os.makedirs(SHOTS, exist_ok=True); LG = 'en' if EN else 'es'
with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
    ctx = br.new_context(viewport={'width': 1440, 'height': 1100}, accept_downloads=True); ctx.add_init_script(MOCK)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
    page.goto('file://' + HTML); page.wait_for_selector('.tab')
    page.evaluate('([f]) => window.__pickQueue.push(window.__mkFS("Samples", f))', [files])
    page.click('[data-act="link"] >> nth=0'); time.sleep(0.5); wait_idle(page, 120)
    J = lambda js, *a: page.evaluate(js, *a)
    page.click('.tab[data-view="packs"]'); time.sleep(0.3)

    # 1. kit nuevo
    ok(page.locator('[data-act="pack-new-tracks"]').count() == 1 and L('196,6', '196.6') in page.locator('.panel.empty').text_content(), 'sin packs: «Nuevo kit para Circuit Tracks» y sus límites')
    page.click('[data-act="pack-new-tracks"]'); time.sleep(0.4)
    k = J('() => { const p = window.__crsl.S.pack; return { device: p.device, n: p.slots.length, layout: p.layout, name: p.name }; }')
    ok(k['device'] == 'tracks' and k['n'] == 64 and k['layout'] == 'tracks', f'un kit de 64 con una página por pista Drum ({k})')
    ok('Circuit Tracks' in page.locator('#packsel').text_content() and page.locator('.trnote').count() == 1, 'el selector y la nota dicen que es para Circuit Tracks')
    ok(page.locator('.pages .page').count() == 4 and page.locator('.pad').count() == 64, 'cuatro páginas de 16')
    bt = page.locator('.budget .btext').text_content()
    ok(L('196,6', '196.6') in bt and L('0 de 64 slots', '0 of 64 slots') in bt, f'presupuesto de 196,6 s y 64 slots ({bt.strip()[:60]})')
    ok(page.locator('#packbpm').count() == 0, 'sin BPM (Circuit Tracks no tiene Beat Match)')
    opts = page.locator('#packlayout option').evaluate_all('(o) => o.map((x) => x.value)')
    ok('tracks' in opts and 'instrument' not in opts and 'novation' not in opts, f'distribuciones de Circuit Tracks ({opts})')
    ok(L('Drum 1 · Kicks', 'Drum 1 · Kicks') in page.locator('.pages .page').first.text_content(), 'cada página dice su pista')
    ok(page.locator('[data-act="exp-tracks-wav"]').count() == 1 and page.locator('[data-act="exp-tracks-pack"]').count() == 1 and page.locator('[data-act="exp-components"]').count() == 0 and page.locator('[data-act="exp-sd"]').count() == 0, 'exportar: WAV numerados y .circuittrackspack, sin Components ni SD de Circuit Rhythm')

    # 2. rellenar
    page.select_option('#ab-cert', 'any'); page.click('[data-act="autobuild"]'); time.sleep(1.0); wait_idle(page, 60)
    r = J('() => { const { S, budget } = window.__crsl; const p = S.pack, b = budget(p, S.byId); return { n: p.slots.length, used: b.used, total: b.total, cats: p.slots.slice(0, 16).filter(Boolean).map((id) => window.__crsl.clsOf(S.byId[id]).cat) }; }')
    ok(r['n'] == 64 and 0 < r['used'] <= 64 and r['total'] <= 196.6, f'«Rellenar el pack» llena el kit dentro de 196,6 s ({r["used"]} samples, {r["total"]:.1f} s)')
    ok(r['cats'] and all(c == 'kick' for c in r['cats']), f'la página 1, kicks ({r["cats"][:4]})')
    page.screenshot(path=f'{SHOTS}/trackskit_{LG}.png')

    # 3. un sample de más de 30 s: en Circuit Tracks no se corta a 30
    lng = J('() => window.__crsl.S.samples.find((s) => s.name.startsWith("Field Rec")).id')
    J('async (id) => { await window.__crsl.place(63, id); }', lng); time.sleep(0.3)
    sec = J('() => window.__crsl.pad.slotSecondsOf(window.__crsl.S.pack, 63)')
    ok(sec > 34, f'cuenta sus {sec:.1f} s (en Circuit Rhythm, 30)')
    ok('30s' not in page.locator('.pad[data-i="63"]').text_content(), 'sin el aviso de 30 s')
    w = J('async () => { const r = await window.__crsl.pad.slotRenderedOf(window.__crsl.S.pack, 63); return r.data.length / 48000; }')
    ok(w > 34, f'lo que se exporta dura {w:.1f} s')
    page.locator('.pad[data-i="0"]').click(); time.sleep(0.3)
    hd = page.locator('aside.side h2').first.text_content()
    ok('Circuit Tracks' in hd and 'SD' not in hd, 'el slot dice Circuit Tracks, no SD')

    # 4. el editor de la distribución, en 64
    page.click('[data-act="pack-layout-edit"]'); time.sleep(0.4)
    m = page.locator('#modal .box')
    ok(m.locator('.lyp').count() == 4 and L('de 64 samples', 'of 64 samples') in m.text_content() and L('Las 4 páginas del kit', "The kit’s 4 pages") in m.text_content(), 'el editor enseña 4 páginas y 64 samples')
    ok(m.locator('input[data-lyb="n"]').first.get_attribute('max') == '64', 'cada bloque, como mucho 64')
    page.click('#modal [data-act="modal-close"]'); time.sleep(0.2)

    # 5. exportar WAV numerados
    with page.expect_download() as d1: page.click('[data-act="exp-tracks-wav"]')
    wait_idle(page, 120); z = zipfile.ZipFile(io.BytesIO(open(d1.value.path(), 'rb').read())); names = z.namelist()
    wavs = [n for n in names if n.endswith('.wav')]
    used = J('() => window.__crsl.S.pack.slots.filter(Boolean).length')
    ok(d1.value.suggested_filename.endswith('_Circuit_Tracks.zip') and len(wavs) == used, f'un .zip con {len(wavs)} WAV ({d1.value.suggested_filename})')
    base = lambda n: n.split('/')[-1]
    ok(all(base(n)[:2].isdigit() and base(n)[2] == ' ' for n in wavs) and any(base(n).startswith('01 ') for n in wavs) and any(base(n).startswith('64 ') for n in wavs), 'cada WAV con su número de slot delante («01 …», «64 …»)')
    hdr = [struct.unpack('<HHIIHH', z.read(n)[20:36]) for n in wavs]
    ok(all(h[1] == 1 and h[2] == 48000 and h[5] == 16 for h in hdr), 'todos a 48 kHz · mono · 16 bit')
    long_wav = [n for n in wavs if base(n).startswith('64 ')][0]
    ok((len(z.read(long_wav)) - 44) / 96000 > 34, 'el de más de 30 s sale entero')
    ok(any(n.endswith('/kit.csv') for n in names), 'con kit.csv')

    # 6. .circuittrackspack solo con samples
    with page.expect_download() as d2: page.click('[data-act="exp-tracks-pack"]')
    wait_idle(page, 120); z2 = zipfile.ZipFile(io.BytesIO(open(d2.value.path(), 'rb').read())); n2 = z2.namelist(); idx = json.loads(z2.read('index.json'))
    ok(d2.value.suggested_filename.endswith('.circuittrackspack') and n2[-1] == 'index.json' and idx['product'] == 'circuit-tracks', '.circuittrackspack de Circuit Tracks, index.json al final')
    ok(len([n for n in n2 if n.startswith('samples/sample_')]) == used and len(idx['patches']) == 128 and all(p['name'] == 'Initial Patch' for p in idx['patches']) and not any(n.startswith('patches/patch_') or n.startswith('projects/project_') for n in n2), 'solo samples; patches y proyectos vacíos')

    # 7. Patrones y Canciones con el kit abierto
    page.click('.tab[data-view="patterns"]'); time.sleep(0.3)
    ok(L('Esto es de Circuit Rhythm', 'This is for Circuit Rhythm') in page.locator('#view').text_content(), 'Patrones: dice que es de Circuit Rhythm')
    J('async () => { await window.__crsl.newPack(); }'); J('async (id) => { const { S } = window.__crsl; S.pack = S.packs.find((p) => p.device === "tracks"); window.__crsl.renderAll(); }'); time.sleep(0.3)
    page.click('.tab[data-view="song"]') if page.locator('.tab[data-view="song"]').count() else page.click('.tab[data-view="songs"]'); time.sleep(0.3)
    btn = page.locator('[data-act="pt-to-rhythm"]')
    ok(btn.count() == 1, 'Canciones: ofrece los packs de Circuit Rhythm')
    btn.click(); time.sleep(0.4)
    ok(not J('() => !!window.__crsl.S.pack.device') and page.locator('[data-act="pt-to-rhythm"]').count() == 0, '…y al elegir uno, Canciones se abre con él')

    # 8. los packs de Circuit Rhythm siguen igual
    page.click('.tab[data-view="packs"]'); time.sleep(0.3)
    rp = J('() => { const p = window.__crsl.S.pack; return { n: p.slots.length, dev: p.device || null }; }')
    ok(rp['n'] == 128 and rp['dev'] is None and page.locator('.pages .page').count() == 8 and '228' in page.locator('.budget .btext').text_content(), 'un pack de Circuit Rhythm: 128, 8 páginas, 228 s')
    ok(page.locator('[data-act="exp-components"]').count() == 1 and page.locator('#packbpm').count() == 1, '…con Components y BPM')

    # 9. importar un .circuittrackspack: sus samples, como kit
    nlib = J('() => window.__crsl.S.samples.length')
    J('async ([b64]) => { const u = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); await window.__crsl.importComponentsPack(new File([u], "Tracks Kit.circuittrackspack")); window.__crsl.renderAll(); }', [ctpack()]); wait_idle(page, 60); time.sleep(0.4)
    ik = J('() => { const p = window.__crsl.S.pack; return { dev: p.device, n: p.slots.length, filled: p.slots.map((x, i) => x ? i : -1).filter((i) => i >= 0), names: [p.names[0], p.names[17], p.names[40]], name: p.name }; }')
    ok(ik['dev'] == 'tracks' and ik['n'] == 64 and ik['filled'] == [0, 17, 40] and ik['names'] == ['Deep Kick', 'Rim Shot', 'Metal Hat'], f'importar un .circuittrackspack: un kit con sus samples en sus slots ({ik})')
    ok(J('() => window.__crsl.S.samples.length') == nlib + 3, 'y sus samples en la biblioteca')

    # 10. recargar
    page.reload(); page.wait_for_selector('.tab'); time.sleep(1.0)
    ok(J('() => window.__crsl.S.packs.filter((p) => p.device === "tracks").length') == 2, 'al recargar siguen los dos kits')
    errs = [e for e in errors if 'favicon' not in e]
    ok(not errs, 'sin errores: ' + '; '.join(errs[:3]))
    br.close()
bad = [m for c, m in checks if not c]
print(f'\n{len(checks) - len(bad)}/{len(checks)} comprobaciones')
sys.exit(1 if bad else 0)
