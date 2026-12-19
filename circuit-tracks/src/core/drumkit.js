// v4.1.1 · Qué hay en cada uno de los 64 samples de Circuit Tracks, para proponer el sonido de cada carril de batería.
// De fábrica cada página de 16 es un kit entero (guía de usuario): 1–2 bombos, 3–4 cajas, 5–6 charles cerrados, 7–8 charles
// abiertos, 9–12 percusión y 13–16 melódicos. Un pack propio dice lo que lleva con los nombres de sus samples.
const DK_PAD = ['kick', 'kick', 'snare', 'snare', 'hat', 'hat', 'ohat', 'ohat', 'perc', 'perc', 'perc', 'perc', 'mel', 'mel', 'mel', 'mel'];
const DK_NAME = { kick: 'Bombo', snare: 'Caja', hat: 'Charles cerrado', ohat: 'Charles abierto', perc: 'Percusión', mel: 'Melódico' };
export const drumPadKind = (i) => DK_PAD[i % 16];
// «Caja 1», y el número de pad dentro de los de su clase
export const drumPadName = (i) => { const p = i % 16, k = DK_PAD[p]; return `${DK_NAME[k]} ${p - DK_PAD.indexOf(k) + 1}`; };
// Lo que pide cada carril: en la canción de Circuit Tracks, la batería; con Circuit Rhythm, la percusión extra.
export const DRUM_WANT = {
  solo: [
    { re: /kick|\bbd\b|bass ?drum|bombo/i, kinds: ['kick'], pad: 0 },
    { re: /snare|clap|\bsd\b|rim|\bcaja/i, kinds: ['snare'], pad: 2 },
    { re: /hat|\bhh\b|shak|ride|cym|charles|plato/i, kinds: ['hat', 'ohat'], pad: 4 },
    { re: /perc|tom|conga|bongo|clave|bell|block|fx/i, kinds: ['perc'], pad: 8 }],
  duo: [
    { re: /tom|conga|bongo|low ?perc|timbal/i, kinds: ['perc'], pad: 8 },
    { re: /rim|stick|snap|ghost|snare/i, kinds: ['snare'], pad: 3 },
    { re: /shak|ride|tamb|maraca|cabasa|hat/i, kinds: ['hat', 'ohat'], pad: 5 },
    { re: /clave|cowbell|bell|block|clap|perc|click/i, kinds: ['perc'], pad: 10 }],
};
const dkKick = DRUM_WANT.solo[0].re;
// ¿Los nombres dicen qué es cada sample? Con «01.wav», «Sample 3»… no, y se usa el reparto de fábrica
export function drumNamed(samples) { const has = samples.filter(Boolean); return has.length > 0 && has.filter((x) => DRUM_WANT.solo.some((w) => w.re.test(x.name))).length >= Math.max(1, has.length / 8); }
// ¿Va bien el sample i en el carril k?
export function drumFit(where, k, samples, i) {
  const w = DRUM_WANT[where][k], s = samples[i];
  return s && drumNamed(samples) ? w.re.test(s.name) : w.kinds.includes(drumPadKind(i));
}
// Un sample para cada carril cuando no se ha elegido ninguno: por nombre; si no, por su sitio; nunca el mismo dos veces
export function drumAutoPicks(where, samples) {
  const used = new Set(), any = samples.some(Boolean), named = drumNamed(samples);
  const take = (f) => { const i = samples.findIndex((s, j) => s && !used.has(j) && f(s, j)); return i; };
  return DRUM_WANT[where].map((w, d) => {
    if (!any) return w.pad;
    let i = take((s, j) => drumFit(where, d, samples, j));
    if (i < 0 && named && samples[48 + d] && !dkKick.test(samples[48 + d].name) && !used.has(48 + d)) i = 48 + d; // un kit con una página por pista: la cuarta es percusión
    if (i < 0) i = take((s, j) => (named ? !dkKick.test(s.name) : drumPadKind(j) !== 'kick'));
    if (i < 0) i = take(() => true);
    if (i < 0) i = samples.findIndex(Boolean);
    used.add(i); return i;
  });
}
