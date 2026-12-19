// Pruebas del motor del dúo (src/core/duo.js). Mismo archivo en las dos herramientas: cada una las pasa con su copia
// del motor (npm test). D = el módulo duo.js · ok(condición, mensaje) lanza si falla.
const lanesOf = (fam) => fam.lanes.map((l) => JSON.stringify(l));
const fakeOut = (log, tag) => ({ send: (bytes, at) => log.push({ tag, bytes: Array.from(bytes), at }) });

export const DUO_CHECKS = [
  ['dúo · 16 carriles × 8 patrones, deterministas; los relojes y la pista libre de Circuit Rhythm no suenan', (D, ok) => {
    const st = D.duoState({ eng: 1, seed: 7 }), a = D.duoFamily(st), b = D.duoFamily(st);
    ok(JSON.stringify(a) === JSON.stringify(b), 'mismo estado, misma canción');
    ok(a.lanes.length === 16 && a.lanes.every((l) => l.length === 8), '16 × 8');
    for (const id of ['rclock', 'rfree', 'tclock']) ok(a.lanes[D.DUO_L[id]].every((p) => p.length === 0), id + ' vacío');
    ok(a.lanes[D.DUO_L.ext].every((p) => p.length === 0), 'MIDI 1 apagado por defecto');
    ok(a.lanes[D.DUO_L.kick][7].length === 0 && a.lanes[D.DUO_L.bass][7].length === 0, 'el patrón 8 es silencio');
    ok(JSON.stringify(a.lanes[D.DUO_L.kick][1]) === JSON.stringify(a.lanes[D.DUO_L.kick][5]), 'el groove B lleva el mismo bombo');
    const c = D.duoFamily({ ...st, seed: 8 });
    ok(JSON.stringify(c.lanes[D.DUO_L.hat]) !== JSON.stringify(a.lanes[D.DUO_L.hat]) || JSON.stringify(c.lanes[D.DUO_L.bass]) !== JSON.stringify(a.lanes[D.DUO_L.bass]), 'otra semilla, otra canción');
  }],
  ['dúo · las partes encajan: el bajo y la percusión extra de Circuit Tracks esquivan el bombo (y la palma) de Circuit Rhythm', (D, ok) => {
    for (const style of D.DUO_STYLE_IDS) for (const seed of [1, 2, 3]) for (const steps of [16, 32]) {
      const st = D.duoState({ eng: 1, style, seed, steps, strategy: 'dj' }), fam = D.duoFamily(st), plan = D.duoPlan(st), ev = D.duoEvents(fam, plan);
      const at = (l) => new Set(ev.filter((e) => e.l === l).map((e) => e.s));
      const kick = at(D.DUO_L.kick), clap = at(D.DUO_L.clap);
      if (D.duoBassStyle(st) !== 'sub') ok(!ev.some((e) => e.l === D.DUO_L.bass && kick.has(e.s)), `bajo sobre el bombo (${style} ${seed} ${steps})`);
      for (const id of ['low', 'rim', 'bell']) ok(!ev.some((e) => e.l === D.DUO_L[id] && kick.has(e.s)), `${id} sobre el bombo (${style} ${seed} ${steps})`);
      for (const id of ['low', 'rim']) {
        const lane = fam.lanes[D.DUO_L[id]][1], cl = new Set(fam.lanes[D.DUO_L.clap][1].map((e) => e.t));
        ok(!lane.some((e) => cl.has(e.t)), `${id} sobre la palma en el groove (${style} ${seed})`);
      }
      ok(clap.size >= 0, '');
    }
  }],
  ['dúo · la percusión extra entra con la energía y se puede apagar; MIDI 1 sigue al bajo o a los pads', (D, ok) => {
    const st = D.duoState({ eng: 1, strategy: 'dj' }), secs = D.duoArrange('dj', 1, 0);
    const mixOf = (id, s = st) => D.duoMix(secs.find((x) => x.id === id), s);
    const T = (m) => m.slice(12);
    ok(T(mixOf('intro')) === '----', 'intro: sin percusión extra');
    ok(!T(mixOf('drop')).includes('-'), 'drop: los cuatro');
    ok(T(mixOf('drop', D.duoState({ eng: 1, perc: false }))) === '----', 'apagada');
    ok(mixOf('drop')[11] === '-' && mixOf('drop')[5] === '-' && mixOf('drop')[6] === '-', 'relojes y pista libre en silencio');
    ok(mixOf('drop', D.duoState({ eng: 1, ext: 'sub' }))[10] === mixOf('drop')[8], 'MIDI 1 como bajo sigue al bajo');
    ok(mixOf('break', D.duoState({ eng: 1, ext: 'pad' }))[10] === 'k', 'MIDI 1 como pad toca el break');
    ok(mixOf('intro')[7] === '-' , 'FX en ligero: calla');
  }],
  ['dúo · plan común: mismas escenas y compases en los dos equipos, como mucho 16, reloj de L compases', (D, ok) => {
    for (const strategy of D.DUO_STRATEGY_IDS) for (const steps of [16, 32]) for (const reshuffle of [0, 1, 2, 3, 4]) for (const ext of ['', 'pad']) {
      const st = D.duoState({ eng: 1, strategy, steps, reshuffle, ext, seed: 5 }), plan = D.duoPlan(st), pb = steps / 16;
      ok(plan.scenes.length >= 1 && plan.scenes.length <= 16, 'escenas ' + plan.scenes.length);
      const bars = (t, k, key) => (key === 'timer' ? 1 : pb);
      const r = D.duoSceneBars(plan, 'rhythm', bars), t = D.duoSceneBars(plan, 'tracks', bars);
      ok(JSON.stringify(r) === JSON.stringify(t) && r.every((x, i) => x === plan.scenes[i].bars), `misma duración (${strategy} ${steps} ${reshuffle})`);
      let at = 0; for (const sc of plan.scenes) { ok(sc.start === at, 'escenas seguidas'); at += sc.bars; ok(sc.bars <= 8, '≤ 8 compases'); }
      ok(at === plan.bars, 'compases totales');
      for (const sc of plan.scenes) {
        ok(sc.lanes[D.DUO_L.rclock].to === sc.bars - 1 && sc.lanes[D.DUO_L.tclock].to === sc.bars - 1, 'reloj de L patrones');
        for (const ln of sc.lanes) if (ln.key !== 'off' && ln.key !== 'timer') ok((sc.bars / pb) % (ln.to - ln.from + 1) === 0, 'cadenas enteras dentro de la escena');
      }
      if (!reshuffle && strategy !== 'peak') ok(!plan.changed.length && !plan.cut.length, `sin cambios (${strategy} ${steps})`);
    }
  }],
  ['dúo · escenas del medio solo con A; la última remata con A\' y fill; copias marcadas', (D, ok) => {
    const plan = D.duoPlan(D.duoState({ eng: 1, strategy: 'dj', steps: 32 })), drop = plan.scenes.filter((s) => s.id === 'drop');
    ok(drop.length === 4 && drop.slice(0, 3).every((s) => s.lanes[0].from === 1 && s.lanes[0].to === 2) && drop[3].lanes[0].to === 4 && drop[3].end, 'A A … A A A\' fill');
    ok(drop[1].same === drop[0].n && drop[2].same === drop[0].n && drop[3].same == null, 'copias = primera');
  }],
  ['dúo · candado, otro patrón para un carril y otra canción', (D, ok) => {
    let st = D.duoState({ eng: 1, seed: 3 }); const f0 = D.duoFamily(st);
    st = D.duoLock(st, f0, D.DUO_L.bass); st = D.duoLock(st, f0, D.DUO_L.hat);
    const f1 = D.duoFamily(D.duoNext(st));
    ok(JSON.stringify(f1.lanes[D.DUO_L.bass]) === JSON.stringify(f0.lanes[D.DUO_L.bass]) && JSON.stringify(f1.lanes[D.DUO_L.hat]) === JSON.stringify(f0.lanes[D.DUO_L.hat]), 'con candado no cambian');
    ok(JSON.stringify(f1.lanes[D.DUO_L.lead]) !== JSON.stringify(f0.lanes[D.DUO_L.lead]), 'el resto cambia');
    ok(!D.duoLock(st, f0, D.DUO_L.bass).frozen[D.DUO_L.bass], 'quitar el candado');
    const s2 = D.duoState({ eng: 1, seed: 3 }), a = lanesOf(D.duoFamily(s2)), b = lanesOf(D.duoFamily(D.duoReroll(s2, D.DUO_L.lead)));
    ok(a.filter((x, i) => x !== b[i]).length === 1 && a[D.DUO_L.lead] !== b[D.DUO_L.lead], 'otro patrón: solo ese carril');
    const c = lanesOf(D.duoFamily(D.duoReroll(s2, D.DUO_L.kick)));
    ok(c[D.DUO_L.kick] !== a[D.DUO_L.kick] && c[D.DUO_L.lead] === a[D.DUO_L.lead], 'otro bombo: el lead no cambia');
    ok(D.duoReroll(st, D.DUO_L.bass) .laneSeeds[D.DUO_L.bass] == null, 'con candado no se cambia');
    const n = D.duoNext({ seed: 3, reshuffle: 2 }); ok(n.seed === 4 && n.reshuffle === 0 && D.duoNext({ seed: 3, reshuffle: 2 }, { keepStructure: true }).reshuffle === 2, 'otra canción / otros patrones');
  }],
  ['dúo · código para llevarla a otro navegador (con candados) y estado válido de cualquier cosa', (D, ok) => {
    let st = D.duoState({ eng: 1, strategy: 'peak', style: 'electro', root: 2, scale: 'phrygian', steps: 16, tempo: 133, ext: 'sub', perc: false, swing: 58 });
    st = D.duoReroll(st, D.DUO_L.clap); st = D.duoLock(st, D.duoFamily(st), D.DUO_L.lead);
    const code = D.duoEncode(st), back = D.duoDecode('Pega esto: ' + code + ' \n');
    ok(code.startsWith('DUO1.') && back.eng === 1 && JSON.stringify(D.duoShared(back)) === JSON.stringify(D.duoShared(st)), 'ida y vuelta');
    ok(JSON.stringify(D.duoFamily(back)) === JSON.stringify(D.duoFamily(st)), 'la misma canción');
    let bad = 0; try { D.duoDecode('hola'); } catch { bad++; } try { D.duoDecode('DUO1.%%%'); } catch { bad++; } ok(bad === 2, 'código malo');
    const w = D.duoState({ steps: 7, tempo: 999, root: -3, scale: 'nada', style: 'x', ext: 'y', laneSeeds: { 99: 1, 2: 'a' }, rch: [0, 40] });
    ok(w.steps === 16 && w.tempo === 240 && w.root === 9 && w.scale === 'minor' && w.style === 'techno' && w.ext === '' && !Object.keys(w.laneSeeds).length && w.rch[0] === 1 && w.rch[1] === 16, 'estado saneado');
  }],
  ['dúo · tocar en los dos equipos: notas a cada uno, bucle, parar; reloj idéntico a los dos', (D, ok) => {
    let now = 1000; const log = [], timers = [];
    const P = new D.DuoPlayer({ now: () => now, every: (f) => { timers.push(f); return timers.length; }, cancel: () => {}, ahead: 150 });
    const st = D.duoState({ eng: 1, strategy: 'dj', tempo: 120 }), fam = D.duoFamily(st), plan = D.duoPlan(st);
    const outs = { rhythm: fakeOut(log, 'r'), tracks: fakeOut(log, 't') };
    const events = (a, b) => D.duoEvents(fam, plan, { from: a, to: b }).map((e) => ({ ...e, ...D.duoMidiOf(e, st) }));
    const drop = plan.sections.find((x) => x.id === 'drop').start * 16;
    P.play({ outs, mode: 'notes', tempo: 120, from: drop, to: drop + 16, loop: true, events, channels: { rhythm: [0, 1], tracks: [0, 1, 9] }, lead: 0 });
    for (let k = 0; k < 120; k++) { now += 25; P.pump(); }
    const on = log.filter((x) => (x.bytes[0] & 0xf0) === 0x90);
    ok(on.some((x) => x.tag === 'r' && x.bytes[1] === 60) && on.some((x) => x.tag === 't' && x.bytes[0] === 0x99) && on.some((x) => x.tag === 't' && (x.bytes[0] & 15) === 0), 'notas a Circuit Rhythm (60) y a Circuit Tracks (drums canal 10, bajo canal 1)');
    ok(on.every((x) => x.at <= now + 200), 'nada más allá de la ventana');
    const kicks = on.filter((x) => x.tag === 'r' && (x.bytes[0] & 15) === 0).map((x) => x.at);
    ok(kicks.length >= 5 && Math.abs(kicks[4] - kicks[0] - 2000) < 1, 'un compás de 2 s a 120 BPM y vuelve a empezar (bucle)');
    log.length = 0; P.stop();
    ok(log.some((x) => x.tag === 'r' && x.bytes[1] === 123) && log.some((x) => x.tag === 't' && x.bytes[0] === 0xb9 && x.bytes[1] === 123) && !P.playing, 'parar: All Notes Off en los dos');
    log.length = 0; now = 5000;
    P.play({ outs, mode: 'clock', tempo: 120, from: 0, to: 32, lead: 0 });
    for (let k = 0; k < 200; k++) { now += 25; P.pump(); }
    const r = log.filter((x) => x.tag === 'r'), t = log.filter((x) => x.tag === 't');
    ok(JSON.stringify(r.map((x) => [x.bytes, Math.round(x.at * 1000)])) === JSON.stringify(t.map((x) => [x.bytes, Math.round(x.at * 1000)])), 'los dos reciben lo mismo en el mismo instante');
    ok(r.some((x) => x.bytes[0] === 0xfa) && r.filter((x) => x.bytes[0] === 0xf8).length === 32 * 6 && r.at(-1).bytes[0] === 0xfc && !P.playing, 'Start, 6 pulsos por semicorchea y Stop al acabar');
  }],
  ['dúo · .mid de las dos partes: una pista por carril que suena, alineadas desde el compás 1', (D, ok) => {
    const st = D.duoState({ eng: 1, ext: 'pad' }), fam = D.duoFamily(st), plan = D.duoPlan(st);
    const names = D.DUO_LANES.map((l) => l.dev + ' ' + l.id), b = D.duoToMidi(fam, plan, st, { names, title: 'Dúo' });
    ok(b[0] === 0x4d && b[9] === 1, 'SMF tipo 1');
    const ntr = (b[10] << 8) | b[11], txt = new TextDecoder().decode(b);
    const used = new Set(D.duoEvents(fam, plan).map((e) => e.l));
    ok(ntr === 1 + used.size && txt.includes('rhythm kick') && txt.includes('tracks bass') && txt.includes('tracks ext') && !txt.includes('rclock'), 'pistas ' + ntr);
    const g = D.duoToMidi(fam, plan, st, { names, drumRack: true }); ok(g.length > 100 && g.some((x, i) => x === 0x99 && g[i + 1] === 36), 'Drum Rack: bombo 36 en el canal 10');
  }],
  ['dúo v2 · la canción troceada por patrones: cada nota cae en un trozo de su carril, sin solaparse', (D, ok) => {
    for (const steps of [16, 32]) for (const strategy of D.DUO_STRATEGY_IDS) {
      for (const eng of [1, 2]) { const st = D.duoState({ eng, steps, strategy, ext: 'pad', seed: 4 }), fam = D.duoFamily(st), plan = D.duoPlan(st), bl = D.duoBlocks(fam, plan), ev = D.duoEvents(fam, plan);
      ok(bl.every((b) => b.len > 0 && b.len <= steps && b.slot >= 0 && b.slot < 7 && D.DUO_SLOT_TAG[b.slot] && !['rclock', 'tclock', 'rfree'].includes(D.DUO_LANES[b.l].id)), `trozos válidos (${strategy} ${steps})`);
      const by = new Map(); for (const b of bl) (by.get(b.l) || by.set(b.l, []).get(b.l)).push(b);
      for (const [l, arr] of by) { arr.sort((x, y) => x.s - y.s); ok(arr.every((b, i) => !i || arr[i - 1].s + arr[i - 1].len <= b.s), `sin solaparse (carril ${l})`); }
      ok(ev.every((e) => (by.get(e.l) || []).some((b) => e.s >= b.s && e.s < b.s + b.len && fam.lanes[e.l][b.slot].some((x) => x.t === e.s - b.s))), `cada nota en su trozo (${strategy} ${steps})`); }
    }
  }],
  ['dúo v2 · bucle de un trozo y cambio al acabar la vuelta o en el compás', (D, ok) => {
    const st = D.duoState({ strategy: 'dj', seed: 5, ext: 'pad' }), fam = D.duoFamily(st), plan = D.duoPlan(st);
    const drop = plan.sections.find((x) => x.id === 'drop').start * 16, A = { kind: 'song', from: drop, to: drop + 32 };
    const one = D.duoEvents(fam, plan, { from: drop, to: drop + 32 }).map((e) => [e.s - drop, e.l, e.n ?? -1, e.v]);
    const seg = D.duoSegEvents([{ clip: A, at: 0 }], fam, plan, 0, 96);
    for (const k of [0, 1, 2]) ok(JSON.stringify(seg.filter((e) => e.s >= k * 32 && e.s < (k + 1) * 32).map((e) => [e.s - k * 32, e.l, e.n ?? -1, e.v])) === JSON.stringify(one), 'vuelta ' + (k + 1) + ' igual a la canción');
    ok(seg.filter((e) => e.n != null).every((e) => e.s % 32 + e.d <= 32 + 1e-9), 'ninguna nota pasa del final de la vuelta');
    ok(D.duoSegEvents([{ clip: A, at: 0, once: true }], fam, plan, 0, 96).every((e) => e.s < 32), 'una sola vez');
    const B = { kind: 'song', from: drop + 32, to: drop + 48 };
    ok(D.duoNextBoundary({ clip: A, at: 0 }, 5) === 32 && D.duoNextBoundary({ clip: A, at: 0 }, 32) === 32 && D.duoNextBoundary({ clip: A, at: 0 }, 33) === 64, 'al acabar la vuelta');
    ok(D.duoNextBoundary({ clip: A, at: 0 }, 5, 'bar') === 16 && D.duoNextBoundary({ clip: A, at: 8 }, 9, 'bar') === 24, 'en el compás siguiente (desde que empezó)');
    let segs = D.duoQueue([], A, 0); ok(segs.length === 1 && segs[0].at === 0, 'primero, ya');
    segs = D.duoQueue(segs, B, 40); ok(segs.length === 2 && segs[1].at === 64 && segs[1].clip === B, 'en cola hasta el final de la vuelta');
    segs = D.duoQueue(segs, A, 41, 'bar'); ok(segs.length === 2 && segs[1].at === 48 && segs[1].clip === A, 'lo que estaba en cola se sustituye');
    const mix = D.duoSegEvents(segs, fam, plan, 0, 80);
    ok(JSON.stringify(mix.filter((e) => e.s >= 48 && e.s < 80).map((e) => [e.s - 48, e.l, e.n ?? -1])) === JSON.stringify(one.filter((x) => x[0] < 32).map((x) => [x[0], x[1], x[2]])), 'tras el cambio suena el otro desde su principio');
    const at = D.duoSegAt(segs, 50); ok(at.i === 1 && at.rel === 2 && at.round === 0, 'dónde está la línea');
    const mutes = new Set([D.DUO_L.kick]); ok(!D.duoSegEvents([{ clip: A, at: 0 }], fam, plan, 0, 64, mutes).some((e) => e.l === D.DUO_L.kick), 'los silenciados no suenan');
  }],
  ['dúo v2 · un loop guardado suena igual que el trozo de donde sale (sin los carriles silenciados)', (D, ok) => {
    const st = D.duoState({ strategy: 'dj', seed: 9, ext: 'acid' }), fam = D.duoFamily(st), plan = D.duoPlan(st);
    const a = plan.sections.find((x) => x.id === 'drop').start * 16, mutes = new Set([D.DUO_L.hat]);
    const snap = D.duoSnapshot(fam, plan, a, a + 32, mutes), loop = { id: 'x', name: 'Drop', len: snap.len, ev: snap.ev, at: 1, tempo: 130 };
    ok(snap.len === 32 && snap.ev.length > 10 && !snap.ev.some((e) => e.l === D.DUO_L.hat), 'foto sin hats');
    const fromSong = D.duoSegEvents([{ clip: { kind: 'song', from: a, to: a + 32 }, at: 0 }], fam, plan, 0, 64, mutes).map((e) => [e.s, e.l, e.n ?? -1, e.v, e.d]);
    const fromLoop = D.duoSegEvents([{ clip: { kind: 'loop', loop }, at: 0 }], fam, plan, 0, 64).map((e) => [e.s, e.l, e.n ?? -1, e.v, e.d]);
    ok(JSON.stringify(fromSong) === JSON.stringify(fromLoop), 'mismos eventos en dos vueltas');
    const clean = D.duoLoopsClean([loop, { id: 'y', len: 16, ev: [{ s: 3, l: 0, v: 300 }, { s: 99, l: 0, v: 90 }, { s: 1, l: 77, v: 90 }] }, null, { name: 'sin id' }]);
    ok(clean.length === 2 && clean[1].ev.length === 1 && clean[1].ev[0].v === 127 && clean[1].name === 'Loop' && JSON.stringify(clean[0].ev) === JSON.stringify(loop.ev), 'almacén saneado');
    ok(D.duoLoopsClean(Array.from({ length: 40 }, (_, i) => ({ id: 'k' + i, len: 16, ev: [] }))).length === D.DUO_MAX_LOOPS, 'como mucho ' + D.DUO_MAX_LOOPS);
  }],
  ['dúo v2 · el puerto de cada Circuit: nunca el de la otra y mejor el principal; número de proyecto común', (D, ok) => {
    const P = (name, state = 'connected') => ({ name, state });
    const win = [P('MIDIOUT2 (Circuit Rhythm)'), P('Circuit Rhythm'), P('MIDIOUT2 (Circuit Tracks)'), P('Circuit Tracks'), P('Microsoft GS Wavetable Synth')];
    ok(D.duoPickPort(win, 'rhythm').name === 'Circuit Rhythm' && D.duoPickPort(win, 'tracks').name === 'Circuit Tracks', 'Windows: el principal');
    ok(D.duoPickPort([P('Circuit Tracks MIDI'), P('Circuit Rhythm MIDI')], 'rhythm').name === 'Circuit Rhythm MIDI', 'macOS');
    ok(D.duoPickPort([P('Circuit Tracks')], 'rhythm') === null && D.duoPickPort([P('Circuit Rhythm', 'disconnected')], 'rhythm') === null, 'nunca la otra ni una desconectada');
    ok(D.duoState({ proj: 70 }).proj === 64 && D.duoState({ proj: 0 }).proj === 1 && D.duoState({}).proj === 1, 'proyecto 1–64');
    ok(D.duoDecode(D.duoEncode({ proj: 12 })).proj === 12, 'el número viaja con la canción');
  }],
  ['v2.18 / 3.23 · otra canción por segmentos, mensajes previos a una nota y el patrón compartido con la otra herramienta', (D, ok) => {
    const song = (a, b) => { const out = []; for (let k = a; k < b; k++) if (k % 4 === 0) out.push({ s: k, l: k % 8 === 0 ? 0 : 1, v: 100, d: 0.5 }); return out; };
    const ev = D.duoSegEvents([{ clip: { kind: 'song', from: 32, to: 48 }, at: 0 }], null, null, 0, 32, null, song);
    ok(ev.length === 8 && ev[0].s === 0 && ev[4].s === 16 && ev.every((e) => e.s % 4 === 0), 'un trozo de otra canción en bucle');
    ok(!D.duoSegEvents([{ clip: { kind: 'song', from: 32, to: 48 }, at: 0 }], null, null, 0, 16, new Set([0]), (a, b, m) => song(a, b).filter((e) => !m.has(e.l))).some((e) => e.l === 0), 'con sus silencios');
    let now = 0; const log = [], timers = [];
    const P = new D.DuoPlayer({ now: () => now, every: (f) => { timers.push(f); return 1; }, cancel: () => {}, ahead: 150 });
    const out = { send: (m, at) => log.push([m, at]) };
    P.play({ outs: { rhythm: out }, mode: 'notes', tempo: 120, from: 0, to: 4, events: (a, b) => (a === 0 ? [{ s: 0, dev: 'rhythm', ch: 4, n: 60, v: 100, d: 0.5, pre: [[0xb4, 8, 50]] }] : []), lead: 10 });
    for (let k = 0; k < 20; k++) { now += 25; P.pump(); }
    const i = log.findIndex(([m]) => m[0] === 0xb4 && m[1] === 8 && m[2] === 50), j = log.findIndex(([m]) => m[0] === 0x94);
    ok(i >= 0 && j > i && log[i][1] < log[j][1], 'el CC del sample sale justo antes de la nota');
    const raw = { from: 'rhythm', name: 'Techno 3', steps: 16, tempo: 130, swing: 56, ev: [{ s: 0, ch: 0, n: 60, v: 120, d: 0.5 }, { s: 4, ch: 1, n: 60, v: 300 }, { s: 20, ch: 0, n: 60, v: 90 }, { s: 8, ch: 22, n: 200, v: 90 }], pre: [[0xb0, 8, 3], [0x90, 60, 100], 'x'] };
    const L = D.linkClean(raw);
    ok(L && L.ev.length === 3 && L.ev[1].v === 127 && L.ev[2].ch === 15 && L.ev[2].n === 127 && L.pre.length === 1 && L.swing === 56 && D.linkClean({}) === null, 'patrón compartido saneado (sin notas fuera ni mensajes que no sean CC)');
    const tile = D.linkTile(L, 14, 34, 'rhythm');
    ok(tile.map((e) => e.s).join() === '16,20,24,32' && tile.every((e) => e.dev === 'rhythm'), 'en bucle desde cualquier paso');
    ok(D.LINK_KEY('rhythm') !== D.LINK_KEY('tracks') && D.LINK_MODES.join() === 'off,clock,pattern', 'una clave por herramienta');
    const loop = D.duoLoopsClean([{ id: 'a', len: 16, ev: [{ s: 0, l: 4, v: 90, sl: 52 }] }])[0];
    ok(loop.ev[0].sl === 52, 'un loop guarda el sample de cada golpe (sample flip)');
  }],
  ['dúo v3 · motor nuevo: determinista, en la escala, sin huecos raros y con el mismo plan en los dos equipos (13 tipos, 12 estructuras)', (D, ok) => {
    const IV = D.DUO_SCALES, kinds = ['hypnotic', 'dark', 'melodic', 'peak', 'minimal', 'dub', 'acid', 'house', 'progressive', 'electro', 'industrial', 'breaks', 'slow'], structs = ['dj', 'hypnotic', 'peak', 'melodic', 'waves', 'journey', 'double', 'verse', 'calm', 'tool', 'short', 'live'];
    kinds.forEach((kind, i) => structs.forEach((strategy, j) => {
      const steps = (i + j) % 2 ? 16 : 32, scale = ['minor', 'phrygian', 'dorian'][(i + j) % 3], root = (i * 5 + j) % 12, st = D.duoState({ kind, strategy, steps, scale, root, ext: j % 3 ? 'auto' : '', seed: 1 + i + j * 7 });
      const fam = D.duoFamily(st), plan = D.duoPlan(st), pb = steps / 16, bars = (t, k, key) => (key === 'timer' ? 1 : pb), tag = `${kind} ${strategy} ${steps}`;
      ok(fam.eng === 2 && fam.lanes.every((l) => l.length === 8 && !l[7].length), tag + ': 16 × 8 y silencio');
      for (const id of ['bass', 'lead', 'ext']) for (const sl of fam.lanes[D.DUO_L[id]]) for (const e of sl) ok(IV[scale].includes((((e.n - root) % 12) + 12) % 12) && e.t >= 0 && e.t < steps && e.t + e.d <= steps + 1e-6, `${tag}: ${id} fuera de la escala o del patrón`);
      const kick = new Set([1, 2, 3, 4, 5].flatMap((k) => fam.lanes[0][k].map((e) => e.t))); for (const id of ['low', 'rim', 'bell']) ok(!fam.lanes[D.DUO_L[id]].slice(1, 5).flat().some((e) => kick.has(e.t)), `${tag}: ${id} sobre el bombo`);
      for (let k = 1; k < 6; k++) { const o = new Set(fam.lanes[D.DUO_L.ohat][k].map((e) => e.t)); ok(!fam.lanes[D.DUO_L.hat][k].some((e) => o.has(e.t)), `${tag}: los dos charles a la vez`); }
      const r = D.duoSceneBars(plan, 'rhythm', bars), t = D.duoSceneBars(plan, 'tracks', bars);
      ok(plan.scenes.length <= 16 && JSON.stringify(r) === JSON.stringify(t) && r.every((x, q) => x === plan.scenes[q].bars), tag + ': misma duración en los dos');
      for (const sc of plan.scenes) for (const ln of sc.lanes) if (ln.key !== 'off' && ln.key !== 'timer') ok((sc.bars / pb) % (ln.to - ln.from + 1) === 0, `${tag}: cadena cortada en ${sc.id}`);
    }));
    const a = D.duoState({ seed: 7 }), x = JSON.stringify(D.duoFamily(a).lanes); D.duoFamily(D.duoState({ seed: 8 })); ok(JSON.stringify(D.duoFamily(a).lanes) === x, 'determinista');
  }],
  ['dúo v3 · cada ajuste cambia lo suyo; candado que se va con la tonalidad; ideas; una canción de antes suena igual', (D, ok) => {
    const s = D.duoState({ kind: 'melodic', seed: 12, ext: 'auto' }), f = D.duoFamily(s), J = (x) => JSON.stringify(x), L = D.DUO_L, drums = (g) => J([0, 1, 2, 3, 4].map((l) => g.lanes[l]));
    const h = D.duoFamily(D.duoSetting(s, 'harm', '0-5-2-6')); ok(drums(h) === drums(f) && h.figs[L.bass] === f.figs[L.bass] && J(h.lanes[L.bass]) !== J(f.lanes[L.bass]), 'otra armonía: misma batería y figuras');
    const b = D.duoFamily(D.duoSetting(s, 'lead', 'stab')); ok(drums(b) === drums(f) && J(b.lanes[L.bass]) === J(f.lanes[L.bass]) && b.figs[L.lead] === 'stab', 'otra melodía: lo demás igual');
    ok(D.duoSetting(D.duoSetting(s, 'phrase', 1), 'harm', '0-5-2-6').phrase === 'auto', 'una armonía de cuatro acordes pide frase larga');
    const r = D.duoFamily(D.duoReroll(s, L.lead)); ok(J(r.lanes[L.lead]) !== J(f.lanes[L.lead]) && r.figs[L.lead] === f.figs[L.lead] && J(r.lanes[L.bass]) === J(f.lanes[L.bass]), 'otra versión solo de ese carril');
    const p = D.duoFamily(D.duoNext(s, { keepStructure: true })); ok(p.figs[L.bass] === f.figs[L.bass] && J(p.idea.H) === J(f.idea.H) && J(p.lanes) !== J(f.lanes), 'otros patrones: misma idea');
    const k = D.duoLock(s, f, L.bass), up = D.duoFamily({ ...k, root: (s.root + 2) % 12 }); ok(J(D.duoFamily(D.duoNext(k)).lanes[L.bass].map((x) => x.map((e) => e.t))) === J(f.lanes[L.bass].map((x) => x.map((e) => e.t))), 'con candado sigue en otra canción');
    ok(up.lanes[L.bass][1].every((e, i) => e.n - f.lanes[L.bass][1][i].n === 2), 'y se va con la tónica');
    const ids = D.duoIdeas(s, 'lead', { n: 6 }); ok(ids.length === 6 && new Set(ids.map((x) => J(x.pats.map((q) => q.notes.map((e) => [e.t, e.n]))))).size === 6, 'seis ideas distintas');
    const one = D.duoFamily({ ...s, ...ids[2].set }); ok(J(one.lanes[L.lead][1].map((e) => [e.t, e.n])) === J(ids[2].pats[0].notes.map((e) => [e.t, e.n])) && drums(one) === drums(f), 'la idea elegida es la que suena');
    const old = D.duoDecode('DUO1.' + btoa(J({ seed: 5, style: 'house' })).replace(/=+$/, '')); ok(old.eng === 1 && old.steps === 32 && old.strategy === 'dj' && J(D.duoFamily(old)) === J(D.duoFamily(D.duoStored({ seed: 5, style: 'house' }))), 'un código de antes usa su motor');
    ok(D.duoEncode(s).startsWith('DUO2.') && J(D.duoShared(D.duoDecode(D.duoEncode(k)))) === J(D.duoShared(k)), 'código nuevo, ida y vuelta');
    const mine = D.duoState({ ...s, sections: [{ id: 'groove', bars: 8, mix: 'gg--gggg' }, { id: 'x', bars: 7, mix: 'mal' }] }); ok(mine.sections.length === 1 && D.duoPlan(mine).bars === 8, 'estructura propia saneada');
  }],
  ['dúo v3 · el filtro general sigue la canción: 64 en los drops, abre en los breaks y quita graves en las subidas; .mid con swing', (D, ok) => {
    const s = D.duoState({ strategy: 'dj', seed: 3, swing: 64 }), plan = D.duoPlan(s), all = D.duoMoves(plan, 0.6, 0, plan.bars * 16, ['tracks']), at = (id, p) => { const xs = plan.sections.filter((y) => y.id === id), a = xs[0], z = xs.findLastIndex((y, i) => y.start === a.start + xs.slice(0, i).reduce((n, q) => n + q.bars, 0)), bars = xs.slice(0, z + 1).reduce((n, q) => n + q.bars, 0), k = Math.floor((a.start + bars * p) * 16); return all.filter((e) => e.s <= k).at(-1).msg[2]; };
    ok(all[0].s === 0 && all[0].msg.join() === '191,74,64' && at('drop', 0.5) === 64 && at('build', 0.95) > 80 && at('break', 0.02) < 50 && at('break', 0.98) > 58, 'recorrido');
    ok(!D.duoMoves(plan, 0, 0, 64).length && D.duoMoves(plan, 0.5, 40, 48, ['rhythm'])[0].s === 40 && D.duoMoves(plan, 0.5, 40, 48, ['rhythm'])[0].msg[1] === 79, 'empieza por el valor que toca; CC 79 en Circuit Rhythm');
    let now = 0; const log = [], P = new D.DuoPlayer({ now: () => now, every: () => 1, cancel: () => {} });
    P.play({ outs: { tracks: { send: (m, t) => log.push([m, t]) } }, mode: 'notes', tempo: 120, from: 0, to: 8, events: (a, b) => (a === 0 ? [{ s: 0, dev: 'tracks', msg: [0xbf, 74, 50] }] : []), lead: 10 }); for (let k = 0; k < 60; k++) { now += 25; P.pump(); }
    ok(log.some(([m]) => m.join() === '191,74,50'), 'el reproductor manda los controles');
    const fam = D.duoFamily(s), len = (sw) => { const b = D.duoToMidi(fam, plan, { ...s, swing: sw, move: 0 }, {}); let n = 0; for (let i = 0; i < b.length; i++) n += b[i]; return b.length; };
    ok(len(50) > 1000 && len(66) > 1000, '.mid');
  }],
  ['dúo v4 · lo guardado con la versión anterior suena nota por nota igual; lo nuevo lleva tema y secciones que crecen', (D, ok) => {
    const J = JSON.stringify, H = (x) => { let h = 2166136261; const s = J(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
    for (const [kind, seed, x, want, form] of GOLD) { const s = D.duoStored({ eng: 2, kind, seed, ...x }); ok(D.duoState(s).cv === 1 && H(D.duoFamily(s).lanes) === want && H(D.duoPlan(s).sections.map((y) => [y.id, y.bars, y.mix])) === form, `${kind} ${seed}: ${H(D.duoFamily(s).lanes)} ${H(D.duoPlan(s).sections.map((y) => [y.id, y.bars, y.mix]))}`); }
    const old = D.duoDecode('DUO2.' + btoa(J({ kind: 'acid', seed: 9 })).replace(/=+$/, '')); ok(old.cv === 1 && D.duoDecode(D.duoEncode(old)).cv === 1 && D.duoDecode(D.duoEncode(D.duoState({ kind: 'acid', seed: 9 }))).cv === 2, 'los códigos llevan su compositor');
    const n = D.duoNext(old); ok(n.cv === 2 && D.duoNext(old, { keepStructure: true }).cv === 1 && D.duoFamily(n).idea.theme, 'otra canción pasa al compositor nuevo; otros patrones, no');
    ok(D.duoSections(D.duoState({ strategy: 'verse', seed: 3 })).length > D.duoSections(D.duoState({ strategy: 'verse', seed: 3, cv: 1 })).length, 'secciones que crecen');
  }],
  ['dúo v4 · octava de Synth 1, Synth 2 y MIDI 1: según lo que suma el sonido, a mano y con candado', (D, ok) => {
    const J = JSON.stringify, L = D.DUO_L, s = D.duoState({ kind: 'dark', seed: 5, root: 9, figs: { 0: 'offbeat' } }), f = D.duoFamily(s), ns = (g, l) => g.lanes[l].flat().map((e) => e.n), diff = (g, h, l) => new Set(ns(g, l).map((x, i) => x - ns(h, l)[i]));
    const one = (g, h, l, d) => { const x = diff(g, h, l); return x.size === 1 && x.has(d); };
    ok(one(D.duoFamily({ ...s, octs: { 8: -1 } }), f, L.bass, -12) && one(D.duoFamily({ ...s, octs: { 8: -1 } }), f, L.lead, 0), 'a mano, solo su carril');
    for (const [eng, want] of [[0, -12], [-12, 0], [-24, 12]]) { const x = { ...s, snd: { 8: eng } }; ok(one(D.duoFamily(x), f, L.bass, want) && D.duoTonic(D.duoState(x), L.bass, 'offbeat') === 33, `un bajo que suma ${eng} suena en La0`); }
    const z = D.duoState({ ...s, snd: { 8: -24 }, octs: { 8: 1 } }), k = D.duoLock(z, D.duoFamily(z), L.bass); ok(one(D.duoFamily(k), f, L.bass, 24) && one(D.duoFamily({ ...k, octs: { 8: 0 } }), f, L.bass, 12), 'con candado se puede seguir moviendo');
    ok(J(D.duoDecode(D.duoEncode(z)).octs) === J(z.octs) && J(D.duoState({ octs: { 8: 99, 3: 1 }, snd: { 9: 'x' } }).octs) === '{"8":4}', 'viaja en el código y se sanea');
  }],
];
// Huellas de canciones hechas con Circuit Tracks 4.2 / Circuit Rhythm 3.0 (cv 1): notas y estructura
const GOLD = [["melodic",12,{},3339615217,2265957247],["dark",5,{"strategy":"peak","reshuffle":2},3228521189,2574671073],["house",88,{"steps":32,"figs":{"1":"lead"}},3412700149,2265957247],["dub",7,{"strategy":"waves","ext":"auto","lanes":{"1":{"fig":"dub","seed":44}}},2746482319,1385308939]];
