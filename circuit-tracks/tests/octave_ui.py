# v4.3 · la octava de cada patrón: según el patch, a mano (▼ ▲, teclado), por secciones, en Patrones y en la canción para las
# dos Circuits; canciones de antes; y el corte antes del drop.
import sys, os, re, threading, http.server, functools, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FAKE_MIDI = re.search(r'FAKE_MIDI = """(.*?)"""', open(os.path.join(ROOT, 'tests', 'browser_test.py')).read(), re.S).group(1)
FILE = sys.argv[1] if len(sys.argv) > 1 else 'Circuit_Tracks_Patch_Library_Editor.html'; EN = '_EN' in FILE
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.join(ROOT, 'dist'))); threading.Thread(target=srv.serve_forever, daemon=True).start()
res = []; errors = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name + (' · ' + str(extra)[:300] if extra != '' else ''))
S, Z = 'window.__ctpl.S', 'window.__ctpl.solo'; SG = S + '.song'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 1500, 'height': 1100}, accept_downloads=True); ctx.add_init_script(FAKE_MIDI)
    ctx.add_init_script("(() => { let s = 55433; Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; })()")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); E = pg.evaluate; ms = lambda n=140: pg.wait_for_timeout(n)
    URL = f'http://127.0.0.1:{srv.server_address[1]}/{FILE}'; view = lambda v: (E(f"window.__ctpl.A.view({{dataset:{{v:'{v}'}}}})"), ms())
    pg.goto(URL); pg.wait_for_selector('.top .brand'); view('library')
    pg.set_input_files('#dirIn', os.path.join(ROOT, 'tests', 'out')); pg.wait_for_selector('.modal', timeout=60000); pg.click('.modal .btn'); ms(300)
    # tres bajos que suman 0, −12 y −24 semitonos a la nota, y un lead que suma −12
    ids = E("""(() => { const f = window.__ctpl.lib.faces(), b = f.filter((x) => /^Bass B/.test(x.name)), l = f.filter((x) => /^Arp B/.test(x.name)), put = (x, n) => { x.payload[35] = 64; x.payload[42] = x.payload[51] = 64 + n; x.payload[54] = 100; x.payload[55] = 0; return x.id; }; return { A: put(b[0], 0), B: put(b[1], -12), C: put(b[2], -24), L: put(l[0], -12) }; })()""")
    ok('La herramienta sabe cuánto suma cada patch', [E(f"{Z}.oct.eng('{ids[k]}')") for k in 'ABCL'] == [0, -12, -24, -12])
    view('songs'); pg.wait_for_selector('#sgTl')
    lab = lambda t=0: pg.locator(f'#sgTl .oct-n[data-t="{t}"]').inner_text()
    notes = lambda t=0: E(f"{Z}.cmp().tracks[{t}].flatMap(q => q.notes.map(e => e.n))"); raw = lambda t=0: E(f"{SG}.fam.tracks[{t}].flatMap(q => q.notes.map(e => e.n))")
    snd = lambda k, v: (pg.select_option(f'.snd-sel[data-kind="patch"][data-k="{k}"]', v), ms()); up = lambda t, d: (pg.click(f'#sgTl .oct-b[data-t="{t}"][data-d="{d}"]'), ms())
    mem = lambda k: E(f"window.__ctpl.lib.settings.octFit?.[window.__ctpl.lib.rootOf(window.__ctpl.lib.byId('{ids[k]}')).id] || 0"); delta = lambda t=0: {a - c for a, c in zip(notes(t), raw(t))}
    pg.click('[data-act="sgKind"][data-v="dark"]'); ms(250); pg.select_option('[data-k="st0"]', 'offbeat'); ms()
    ok('Sin patch elegido, las notas como se escriben', delta() == {0} and lab() != '', lab())
    heard = []
    for k in 'ABC': snd(0, ids[k]); heard.append((lab(), delta()))
    ok('El mismo bajo suena en la misma nota con los tres patches', len({x for x, _ in heard}) == 1 and [list(d)[0] for _, d in heard] == [-12, 0, 12] and heard[0][0].endswith('0'), heard)
    snd(0, ids['A']); base = lab()
    up(0, 1); ok('▲ sube una octava todo el bajo, y se ve', delta() == {0} and lab() != base and pg.locator('#sgTl .oct-n[data-t="0"].on').count() == 1 and mem('A') == 1, (base, lab()))
    pg.click('[data-act="sgNew"]'); ms(250); pg.click('[data-act="sgNew"]'); ms(250); ok('Se recuerda para ese patch en las canciones nuevas', pg.locator('#sgTl .oct-n[data-t="0"].on').count() == 1 and E(f'{Z}.oct.of(0)') - 1 == -1, lab())
    snd(0, ids['B']); ok('Otro patch no lo hereda', pg.locator('#sgTl .oct-n[data-t="0"].on').count() == 0); snd(0, ids['A']); ok('Y al volver, sigue', pg.locator('#sgTl .oct-n[data-t="0"].on').count() == 1)
    up(0, 1); two = mem('A'); pg.keyboard.press('Control+z'); ms(); ok('Deshacer devuelve la octava, y lo recordado', two == 2 and mem('A') == 1); pg.keyboard.press('Control+Shift+z'); ms(); ok('Rehacer también', mem('A') == 2)
    pg.click('#sgTl .oct-n[data-t="0"]'); ms(); ok('Clic en la nota: la automática', mem('A') == 0 and pg.locator('#sgTl .oct-n[data-t="0"].on').count() == 0)
    pg.locator('#sgTl .sg-lane .duo-b.fs').first.click(); ms(300); E(f'{S}.sgLane = 0'); n0 = notes(); pg.keyboard.press('>'); ms(); n1 = notes(); pg.keyboard.press('<'); ms(); pg.keyboard.press('<'); ms(); n2 = notes()
    ok('Teclado: > y < suben y bajan el synth elegido', {a - c for a, c in zip(n1, n0)} == {12} and {a - c for a, c in zip(n2, n0)} == {-12}); pg.keyboard.press('>'); ms(); pg.keyboard.press('Space'); ms(); pg.keyboard.press('Escape'); ms()
    # lo que sale por MIDI es lo que se ve
    pg.evaluate("(async () => { window.__ctpl.A.devConnect && 0; })()"); E(f'{S}.sgLane = null')
    # en el ordenador suena a la altura del patch
    snd(0, ids['C']); E(f"(() => {{ window.__sk = []; const k = {Z}.sketch, f = k.send.bind(k); k.send = (m, t) => {{ if ((m[0] & 0xF0) === 0x90 && m[2]) window.__sk.push([m[0] & 15, m[1]]); return f(m, t); }}; }})()")
    i = E(f'{SG}.sections.findIndex(x => "gha".includes(x.mix[0]))'); pg.locator('#sgTl [data-act="sgdSec"]').nth(i).click(); ms(900); sk = [n for c, n in E('window.__sk') if c == 0]; pg.keyboard.press('Space'); ms(); pg.keyboard.press('Escape'); ms()
    ok('Boceto en el ordenador: el bajo, donde suena con su patch y no en la nota que se manda', sk and set(sk) <= {n - 24 for n in notes()} and min(sk) >= 24, (sorted(set(sk)), sorted(set(notes()))))
    # por secciones
    snd(1, ids['L']); pg.click('[data-act="sgStrat"][data-v="verse"]'); ms(250); ch = E(f'{SG}.sections.findIndex(x => x.id === "verse")'); pg.locator('#sgTl [data-act="sgdSec"]').nth(ch).click(); ms(250); pg.keyboard.press('Space'); ms()
    pg.select_option('.ssp-fig[data-t="1"]', 'fig:bells'); ms(250)
    if pg.locator('.toast.act button').count(): pg.click('.toast.act button'); ms(250)
    pid = E(f'{SG}.sections[{ch}].alt?.[1]'); who = lambda w: E(f"(() => {{ const c = {Z}.cmp(), r = {Z}.oct.raw(), o = [null, ...(c.parts?.[1] || []).map((x) => x.id)]; return [...new Set(c.tracks[1].flatMap((q, k) => ((o[c.who[1][k]] === '{pid}') === {str(w).lower()} ? q.notes.map((e, i) => e.n - r.tracks[1][k].notes[i].n) : [])))]; }})()")
    m0, p0 = who(False), who(True); pg.click(f'.ssp .oct-b[data-t="1"][data-p="{pid}"][data-d="1"]'); ms(); m1, p1 = who(False), who(True)
    ok('Panel de sección: ▲ mueve solo la figura de esa sección', pid and len(p1) == 1 and p1[0] == p0[0] + 12 and m1 == m0, (pid, m0, p0, p1)); pg.keyboard.press('Control+z'); ms(); ok('Y se deshace', who(True) == p0)
    # a Patrones y vuelta
    up(0, -1); sung = E(f"{Z}.cmp().tracks[0][1].notes.map(e => e.n)"); tone = lab(); pg.click('.sg-fig[data-v="0"]'); ms(); pg.click('[data-act="sgIdeaSec"][data-v="0"]'); ms(); pg.click('[data-act="sgEditLane"]'); ms(250)
    got = E(f'{S}.pat.notes.map(e => e.n)'); ok('Editar notas: se abre a la altura a la que suena y con el patch de esa pista', got[:len(sung)] == sung and E(f'{S}.sel') == ids['C'] and pg.locator('.pat-oct .oct-n').inner_text() == tone, (got[:6], sung[:6], tone))
    pg.click('[data-act="patToSong"][data-t="0"]'); ms(300); back = E(f"{Z}.cmp().tracks[0][1].notes.map(e => e.n)"); ok('De vuelta en la canción, las mismas notas', back == sung, (back[:6], sung[:6]))
    snd(0, ids['A']); ok('Tu patrón también sigue al patch: con otro que suma 24 menos, suena igual de alto', E(f"{Z}.cmp().tracks[0][1].notes.map(e => e.n)") == [n - 24 for n in sung]); up(0, 1); ok('Y se puede mover a mano', E(f"{Z}.cmp().tracks[0][1].notes.map(e => e.n)") == [n - 12 for n in sung] and mem('A') == 0)
    # guardar y abrir: cada canción con su octava
    pg.click('[data-act="sgSongSave"]'); pg.wait_for_selector('#sgSongName'); pg.fill('#sgSongName', 'Con octava'); pg.click('.modal .btn.primary'); ms(250); was = notes(0) + notes(1); up(1, 1); pg.click('[data-act="sgNew"]'); ms(250); pg.click('[data-act="sgSongOpen"]'); ms(300)
    ok('Una canción guardada se abre con su octava, aunque hayas cambiado la del patch', notes(0) + notes(1) == was); pg.click('#sgTl .oct-n[data-t="1"]'); ms()
    # Patrones
    E(f"{S}.sel = '{ids['A']}'"); view('patterns'); E(f"{S}.patOpts = {{ ...{S}.patOpts, gen: 2, octave: null }}"); pg.select_option('[data-act="patSet"][data-k="style"]', 'rolling'); ms(); pat = lambda: E(f'{S}.pat.notes.map(e => e.n)'); po = lambda: pg.locator('.pat-oct .oct-n').inner_text()
    a0, t0 = pat(), po(); pg.click('.pat-oct .oct-b[data-d="1"]'); ms(); ok('Patrones: ▲ sube el patrón', pat() == [n + 12 for n in a0] and po() != t0, (t0, po())); t1 = po()
    pg.select_option('[data-act="patSet"][data-k="style"]', 'offbeat'); ms(); pg.click('[data-act="patSeed"]'); ms(); ok('Otra figura y otra semilla siguen en esa octava', po() == t1, po()); pg.locator('[data-act="patIdea"]').nth(3).click(); ms(); ok('Una idea, también', po() == t1, po())
    for _ in range(4): pg.keyboard.press('Control+z'); ms(60)
    ok('Deshacer vuelve a la de antes', pat() == a0 and po() == t0 and mem('A') == 0); n = pat(); E(f"{S}.sel = '{ids['B']}'"); view('patterns'); ok('Si cambias de patch, el patrón cambia de octava con él', pat() == [x + 12 for x in n] and po() == t0, (po(), t0)); pg.keyboard.press('<'); ms(); ok('Con el teclado', pat() == n); pg.click('.pat-oct .oct-n'); ms(); ok('Clic en la nota: la automática', pat() == [x + 12 for x in n])
    pg.select_option('[data-act="patSet"][data-k="octave"]', '48'); ms(); pg.click('.pat-oct .oct-b[data-d="1"]'); ms(); ok('Con un registro fijo, ▲ lo cambia', E(f'{S}.patOpts.octave') == 60 and pg.input_value('[data-act="patSet"][data-k="octave"]') == '60')
    # el patch elegido en el equipo: se lee por USB y el bajo va a su registro
    view('songs'); snd(0, ''); snd(1, ''); E("window.__ctpl.A.duoConnect ? window.__ctpl.A.duoConnect() : 0"); ms(500)
    if not E(f'!!{S}.dev.session'): view('device'); pg.click('[data-act="connect"]'); ms(500); view('songs')
    reads = lambda: E("window.__midiSent.filter(a => a[0] === 0xF0 && a[6] === 0x40).length")
    put = lambda nm, n, syn=0: E("([nm, n, syn]) => { const pl = new Uint8Array(window.__ctpl.lib.faces()[0].payload); for (let i = 0; i < 16; i++) pl[i] = (nm.padEnd(16)).charCodeAt(i); pl[35] = 64; pl[42] = pl[51] = 64 + n; pl[54] = 100; pl[55] = 0; pl[60] = 100 + Math.abs(n); window.__ctpl.S.dev.session.out.send([0xF0, 0, 0x20, 0x29, 1, 0x64, 0, syn, 0, ...pl, 0xF7]); window.__midiIn([0xC0 | window.__ctpl.S.dev.channels[syn], 7]); }", [nm, n, syn])
    put('Bajo del equipo', -24); ms(700); a = delta(); n = reads(); opt = pg.locator('.snd-sel[data-kind="patch"][data-k="0"] option').first.inner_text()
    ok('Si eliges el patch en Circuit Tracks, el bajo va a su registro', a == {12} and 'Bajo del equipo' in opt and n >= 1, (a, opt, lab()))
    put('Otro del equipo', 0); ms(700); ok('Y al pasar a otro, también', delta() == {-12} and 'Otro del equipo' in pg.locator('.snd-sel[data-kind="patch"][data-k="0"] option').first.inner_text(), delta())
    n = reads(); pg.click('[data-act="sgPats"]'); ms(300); view('patterns'); view('songs'); ok('Solo se pregunta una vez por patch', reads() - n <= 1, reads() - n)
    ok('Leerlo no escribe nada en el equipo', E("!window.__midiSent.some(a => a[0] === 0xF0 && a[6] === 1)"))
    # corte antes del drop
    view('songs'); pg.click('[data-act="sgKind"][data-v="peak"]'); ms(250); pg.click('[data-act="sgStrat"][data-v="peak"]'); ms(250); gaps = lambda: E("window.__ctpl.songTl.scenes.filter(x => x.gap).map(x => [x.start, x.tracks.map((t, i) => (t.key === 'gap' ? i : -1)).filter(i => i >= 0)])"); bars = E('window.__ctpl.songTl.bars')
    pg.select_option('[data-k="cut"]', 'bass'); ms(); g = gaps(); ok('Corte: un compás solo con el bajo antes del drop', g and all(x[1] == [0] for x in g) and E('window.__ctpl.songTl.bars') == bars and E('window.__ctpl.songTl.scenes.length') <= 16, g)
    ok('En la línea de tiempo se ve el hueco y en la hoja de ruta se nombra', pg.locator('.sg-rm td:has-text("%s")' % ('· cut' if EN else '· corte')).count() == len(g) and E(f"{Z}.cur().runs.some(r => r.l === 4 && {SG}.sections[r.sec].id === 'build' && r.s + r.len < {Z}.cur().tl.sections[r.sec].start * 16 + {Z}.cur().tl.sections[r.sec].bars * 16)"))
    ev = E(f"(() => {{ const t = window.__ctpl.songTl.scenes.find(x => x.gap).start * 16; return {Z}.cur().ev.filter(e => e.s >= t && e.s < t + 16).map(e => e.l); }})()"); ok('Y suena solo eso', set(ev) == {0}, set(ev))
    pg.select_option('[data-k="cut"]', 'none'); ms(); ok('Sin corte', gaps() == []); pg.keyboard.press('Control+z'); ms(); ok('Se deshace', gaps() == g); pg.select_option('[data-k="cut"]', 'auto'); ms()
    d = pg.evaluate("(async () => { const b = window.__ctpl.lib.banks[0]; if (!b) return null; const x = await window.__ctpl.solo.project(); return x.length; })()"); ok('La canción con corte se guarda como proyecto', d == 160780, d)
    # una canción de antes de la 4.3 suena como sonaba
    E(f"(() => {{ const s = {SG}; s.fam = {{ ...s.fam, cv: undefined }}; delete s.octAuto; delete s.oct; s.fam = {{ ...s.fam }}; }})()"); snd(0, ids['A']); ok('Canción de antes: sus notas no cambian al elegir patch', delta() == {0} and pg.locator('#sgTl .oct-n[data-t="0"].on').count() == 0); up(0, -1); ok('Pero ▼ ▲ funcionan, solo para ella', delta() == {-12} and mem('A') == 0)
    pg.click('[data-act="sgMore"]'); ms(); ok('En «Más ajustes» está dicho', pg.input_value('[data-k="octAuto"]') == '0'); pg.click('[data-act="sgNew"]'); ms(250); ok('Una nueva ya va al registro del patch', E(f'{SG}.octAuto') == 1 and delta() == {12 * E(f'{Z}.oct.of(0)')})
    # recargar
    sg = notes(0); ms(700); pg.reload(); pg.wait_for_selector('.top .brand'); view('songs'); pg.wait_for_selector('#sgTl'); ok('Al recargar, igual', notes(0) == sg, (E(f"{Z}.oct.eng('{ids['A']}')"), notes(0)[:4], sg[:4]))
    # las dos Circuits
    pg.click('[data-act="sgMode"][data-v="duo"]'); ms(300); pg.click('[data-act="duoKind"][data-v="dark"]'); ms(250); D = 'window.__ctpl.duo'; dn = lambda l: E(f'{D}.cur().fam.lanes[{l}].flat().map(e => e.n)')
    x0, y0 = dn(8), dn(9); pg.click('#duoTl .oct-b[data-l="8"][data-d="1"]'); ms(); ok('Canción para las dos: ▲ sube solo Synth 1', dn(8) == [n + 12 for n in x0] and dn(9) == y0 and E(f'{D}.st().octs[8]') == 1); pg.keyboard.press('Control+z'); ms(); ok('Y se deshace', dn(8) == x0)
    E(f"(() => {{ const b = window.__ctpl.lib.banks.find((x) => x.id === {S}.bank) || window.__ctpl.lib.banks[0], p = window.__ctpl.lib.byId('{ids['A']}'); p.payload[42] = p.payload[51] = 40; b.slots[0] = p.id; window.__ctpl.lib.emit?.(); }})()"); view('songs')
    if True:
        pg.select_option('.snd-sel[data-w="duo"][data-kind="patch"][data-k="0"]', '0'); ms(300); have = E(f'{D}.st().snd[8]'); ok('Sabe qué patch suena y lo pasa a la otra herramienta', have is not None and json.loads(E("localStorage.getItem('circuit-tools:duo')"))['st']['snd'].get('8') == have, have)
    if EN:
        view('songs'); pg.click('[data-act="sgMode"][data-v="solo"]'); ms(250); t = ' '.join(E("[...document.querySelectorAll('.oct [title]')].map(x => x.title)")) + pg.locator('.sg-ctl').inner_text(); bad = [w for w in ('octava', 'suena', 'Corte', 'tónica', 'Octava') if w in t]; ok('Inglés: textos traducidos', not bad, bad or t[:120])
    for w in (760, 390):
        pg.set_viewport_size({'width': w, 'height': 900}); view('songs'); ok(f'{w} px: sin desbordar', E('document.documentElement.scrollWidth') <= w + 1, E('document.documentElement.scrollWidth'))
    ok('Sin errores de JavaScript', not errors, errors[:3]); b.close()
print(f'\n{sum(res)}/{len(res)} comprobaciones superadas'); sys.exit(0 if all(res) else 1)
