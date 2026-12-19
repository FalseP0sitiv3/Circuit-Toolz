# Patrones (v4.0): figuras e ideas, bucle en el ordenador y en un Circuit Tracks SIMULADO, deshacer, otra fila por pista,
# a la canción y tus patrones en la canción. Y abrir una canción y un patrón guardados con la versión anterior.
import sys, os, re, threading, http.server, functools, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SHOTS = os.path.join(ROOT, 'tests', 'shots'); os.makedirs(SHOTS, exist_ok=True)
FAKE_MIDI = re.search(r'FAKE_MIDI = """(.*?)"""', open(os.path.join(ROOT, 'tests', 'browser_test.py')).read(), re.S).group(1)
FILE = sys.argv[1] if len(sys.argv) > 1 else 'Circuit_Tracks_Patch_Library_Editor.html'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8797), functools.partial(Q, directory=os.path.join(ROOT, 'dist'))); threading.Thread(target=srv.serve_forever, daemon=True).start()
results = []; errors = []
def ok(name, cond, extra=''):
    results.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name + (' · ' + str(extra) if extra != '' else ''))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1500, 'height': 1000}, accept_downloads=True); ctx.add_init_script(FAKE_MIDI)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); E = pg.evaluate; S = 'window.__ctpl.S'
    pg.goto('http://127.0.0.1:8797/' + FILE); pg.wait_for_selector('.top .brand')
    view = lambda v: (pg.click(f'.tabs-main button[data-v="{v}"]'), pg.wait_for_timeout(200))
    view('patterns')
    ok('Figuras por familias: 28 para elegir', pg.locator('select[data-act="patSet"][data-k="style"] option').count() == 28 and pg.locator('select[data-act="patSet"][data-k="style"] optgroup').count() == 4)
    pg.select_option('select[data-act="patSet"][data-k="style"]', 'riff'); pg.select_option('select[data-act="patSet"][data-k="steps"]', '32'); pg.wait_for_timeout(120)
    ok('Riff de dos compases, con su armonía para elegir', E(f'{S}.pat.style') == 'riff' and E(f'{S}.pat.steps') == 32 and pg.locator('select[data-k="harm"]').count() == 1)
    sigs = E(f"new Set({S}.patIdeas.cards.map(c=>JSON.stringify(c.pat.notes.map(e=>[e.t,e.n])))).size"); ok('Ocho ideas distintas', pg.locator('.sg-card').count() == 8 and sigs == 8, sigs)
    pg.keyboard.press('Space'); pg.wait_for_timeout(500); ok('Espacio: bucle en el ordenador sin equipo', E(f'{S}.patLooping') and E(f'{S}.patSk') and E('window.__ctpl.solo.sketch.ac.state') == 'running')
    a0 = E(f'JSON.stringify({S}.pat.notes)'); want = E(f'JSON.stringify({S}.patIdeas.cards[4].pat.notes)'); pg.click('.sg-card[data-i="4"]'); pg.wait_for_timeout(150)
    ok('Clic en una idea: pasa a la rejilla y el bucle sigue', E(f'JSON.stringify({S}.pat.notes)') == want and E(f'{S}.patLooping') and E('window.__ctpl.solo.pat().playing'))
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(100); ok('Ctrl Z: el patrón de antes', E(f'JSON.stringify({S}.pat.notes)') == a0)
    pg.locator('.pg-row').nth(2).locator('.pg-c').nth(3).click(); pg.locator('.pg-row').nth(2).locator('.pg-c').nth(7).click(); pg.wait_for_timeout(60); n2 = E(f'{S}.pat.notes.length'); pg.keyboard.press('Control+z'); pg.keyboard.press('Control+z'); pg.wait_for_timeout(60)
    ok('Deshacer varios pasos', E(f'JSON.stringify({S}.pat.notes)') == a0 and n2 == len(json.loads(a0)) + 2, n2)
    pg.keyboard.press('Space'); pg.wait_for_timeout(80); ok('Espacio para', not E(f'{S}.patLooping') and not E('window.__ctpl.solo.pat().playing'))
    pg.click('[data-act="patIdeaAll"][data-v="1"]'); pg.wait_for_timeout(150); ok('Ideas de todos los bajos', E(f"new Set({S}.patIdeas.cards.map(c=>c.fig)).size") >= 5, E(f"{S}.patIdeas.cards.map(c=>c.fig).join(' ')"))
    c0 = E(f'{S}.patIdeas.cards[0].seed'); pg.click('[data-act="patIdeaMore"]'); pg.wait_for_timeout(120); ok('Más ideas', E(f'{S}.patIdeas.cards[0].seed') != c0)
    pg.screenshot(path=SHOTS + '/40_patterns_v4.png')
    # guardar y usarlo en la canción
    pg.click('[data-act="patSave"]'); pg.wait_for_selector('#patNm'); pg.fill('#patNm', 'Mi riff'); pg.click('.modal .btn.primary'); pg.wait_for_timeout(200); mine = E(f'JSON.stringify({S}.pat.notes.filter(e=>e.t<16).map(e=>e.t))')
    view('songs'); pg.click('.sg-fig[data-v="0"]'); pg.wait_for_timeout(150); pg.select_option('select[data-act="sgIdeaFig"]', label='Mi riff'); pg.wait_for_timeout(250)
    ok('Tu patrón en la canción: su ritmo en el patrón 2, con groove B y en la escala', E(f'{S}.song.fam.names[0]') == 'Mi riff' and E(f'JSON.stringify({S}.song.fam.tracks[0][1].notes.map(e=>e.t))') == mine and E(f'{S}.song.fam.tracks[0][5].notes.length') > 0, E(f'{S}.song.fam.names[0]'))
    pg.keyboard.press('p'); pg.wait_for_timeout(100); ok('P conserva tu patrón y cambia lo demás', E(f'{S}.song.fam.names[0]') == 'Mi riff' and E(f'JSON.stringify({S}.song.fam.tracks[0][1].notes.map(e=>e.t))') == mine)
    if E('window.__ctpl.solo.T.playing'): pg.keyboard.press('Space')
    # batería
    view('patterns'); pg.click('[data-act="patMode"][data-v="drum"]'); pg.wait_for_timeout(150); ok('Batería: 16 estilos', pg.locator('select[data-act="patSet"][data-k="style"] option').count() == 16)
    pg.select_option('select[data-act="patSet"][data-k="style"]', 'tribal'); pg.wait_for_timeout(100); L = lambda l: E(f"JSON.stringify({S}.pat.notes.filter(e=>e.lane==={l}))"); z = [L(i) for i in range(4)]
    for _ in range(4): pg.click('[data-act="patLaneNew"][data-lane="3"]')
    pg.wait_for_timeout(80); ok('↻ en Drum 4 cambia solo esa pista', [L(i) for i in range(3)] == z[:3] and L(3) != z[3])
    pg.click('[data-act="patToSong"][data-t="drums"]'); pg.wait_for_timeout(250); ok('Batería a la canción', E(f'{S}.view') == 'songs' and E(f'{S}.song.fam.figs.slice(4).every(x=>x==="tribal")'))
    # en el equipo: lo que cambias entra en la vuelta siguiente
    pg.click('.tabs-main button[data-v="device"]'); pg.click('button[data-act="midiConnect"]'); pg.wait_for_timeout(300); view('patterns'); pg.click('[data-act="patMode"][data-v="synth"]'); pg.select_option('select[data-act="patSet"][data-k="steps"]', '16'); pg.wait_for_timeout(100)
    pg.evaluate('window.__midiSent.length=0'); pg.keyboard.press('Space'); pg.wait_for_timeout(700); ok('Con equipo el bucle suena en Circuit Tracks', not E(f'{S}.patSk') and any((x[0] & 0xF0) == 0x90 for x in E('window.__midiSent')))
    pg.select_option('select[data-act="patSet"][data-k="style"]', 'pedal'); pg.wait_for_timeout(2600); pg.evaluate('window.__midiSent.length=0'); pg.wait_for_timeout(2300)
    ns = {x[1] for x in E('window.__midiSent') if (x[0] & 0xF0) == 0x90}; cur = set(E(f'{S}.pat.notes.map(e=>e.n)')); ok('Cambiar la figura se oye en la vuelta siguiente', ns and ns <= cur, (ns, cur)); pg.keyboard.press('Space')
    # lo guardado con la 3.23: la canción se abre tal cual y queda en Mis canciones; el patrón, con su generador
    old = E("""(async () => { const W = window.__ctpl, L = W.lib, mk = (n) => ({ notes: n, steps: 16, tempo: 130, v: 1, cc: [] }), tr = [0,1,2,3].map((t) => Array.from({length: 8}, (_, k) => mk(k === 7 ? [] : [{ t: k, n: 45 + t, d: 1, v: 100 }]))), dr = [0,1,2,3].map((l) => Array.from({length: 8}, (_, k) => mk(k === 7 ? [] : [{ t: k, lane: l, n: 60, d: 0.5, v: 100 }])));
      const song = { v: 1, strategy: 'peak', style: 'rumble', seed: 12, steps: 16, density: 0.5, root: 2, scale: 'phrygian', tempo: 133, styles: ['rolling', 'stab', 'pad', 'drone'], midi: [false, false], locked: [1], reshuffle: 0, patches: ['', ''], recorded: {}, drumMap: 'circuit', fam: { steps: 16, root: 2, scale: 'phrygian', style: 'rumble', styles: [], seed: 12, tempo: 133, tracks: [...tr, ...dr] }, sections: [{ id: 'intro', bars: 8, mix: '----g-l-', energy: 0.3 }, { id: 'drop2', bars: 16, mix: 'aal-aaaa', energy: 1 }] };
      await L.store.putMany('settings', [{ id: 'song', value: song }, { id: 'songs', value: [] }, { id: 'patternDraft', value: { mode: 'synth', id: null, opts: { style: 'acid', root: 0, scale: 'minor', octave: null, steps: 16, tempo: 124, swing: 0, density: null, accent: null, slide: null, gate: null, seed: 5, macro: { knob: -1, shape: 'none', lo: 0, hi: 127 } }, pat: { v: 1, name: 'Viejo', style: 'acid', root: 0, scale: 'minor', octave: 36, steps: 16, tempo: 124, swing: 0, seed: 5, density: 0.75, accent: 0.3, slide: 0.25, gate: 0.6, notes: [{ t: 0, n: 36, d: 1, v: 100 }], cc: [] } } }]); return JSON.stringify(song.fam.tracks); })()""")
    pg.reload(); pg.wait_for_selector('.top .brand'); view('songs')
    ok('Una canción de la 3.23 se abre con sus patrones, su estructura y su tempo', E(f'JSON.stringify({S}.song.fam.tracks)') == old and E(f'{S}.song.tempo') == 133 and len(E(f'{S}.song.sections')) == 2 and E(f'{S}.song.v') == 2)
    tl = E('window.__ctpl.songTl'); dr2 = [x for x in tl['scenes'] if x['id'] == 'drop2'][0]; ok('…y suena igual: su groove B es el patrón 6', all(t['from'] == 5 and t['to'] == 5 for t in dr2['tracks'] if t['key'] == 'alt'))
    ok('…y queda en «Mis canciones»', pg.locator('.sg-srow').count() == 1); pg.keyboard.press('n'); pg.wait_for_timeout(100); ok('«Otra canción» desde una antigua', E(f'{S}.song.fam.v') == 2 and E(f'JSON.stringify({S}.song.fam.tracks[1])') == json.dumps(json.loads(old)[1], separators=(',', ':')))
    view('patterns'); ok('El borrador de antes sigue ahí', E(f'{S}.pat.name') == 'Viejo'); pg.click('[data-act="patSeed"]'); pg.wait_for_timeout(80); ok('🎲 pasa al motor nuevo con su figura', E(f'{S}.patOpts.gen') == 2 and E(f'{S}.pat.style') == 'acid' and E(f'{S}.pat.notes.length') > 5)
    ok('Sin errores JavaScript', not errors, errors[:3])
    b.close()
print(f'{sum(results)}/{len(results)} comprobaciones superadas'); srv.shutdown(); sys.exit(0 if all(results) else 1)
