// looks.js — what makes a face this face. Pure, runs in Node (scripts/check-faces.mjs).
// A face is ~45 genes (0..1) in groups. A group is inherited together, so a child has "her father's nose" and not a tenth of everything.
// faceOf(genes, age, sex, build) turns genes into the measures that buildHead (characters.js) and drawFace (faces.js) use.

export const GROUPS = {
  shape: ['fw', 'fl', 'jaw', 'chin', 'chinL', 'jut', 'cheek', 'plump', 'fore', 'crown', 'edge', 'cleft'],
  nose: ['nose', 'nlen', 'nout', 'nbulb', 'ntilt', 'nhump', 'nwing', 'nred', 'nlow'],
  eyes: ['eyeSize', 'gap', 'etilt', 'eround', 'lid', 'iris', 'white', 'lashL', 'bags', 'eshade'],
  brows: ['brow', 'barch', 'btilt', 'blen', 'bhigh'],
  mouth: ['mw', 'mlow', 'mup', 'mbow', 'mskew', 'mhigh', 'dimple', 'tooth'],
  ears: ['ear', 'eout', 'elobe', 'etip'],
  skin: ['hue', 'blush', 'marks'],
};
const BLENDED = new Set(['shape', 'skin']);      // the outline and the colour are a mix of both parents; the features come from one of them, with a little of the other
export const FACE = Object.values(GROUPS).flat();
const lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** Away from the middle: an average face is the rare one. */
const wide = u => { const x = 2 * u - 1; return 0.5 + 0.5 * Math.sign(x) * Math.abs(x) ** 0.72; };

export function rawFace(r, g = {}) { for (const k of FACE) g[k] = wide(r()); return g; }
/** A child of a and b. */
export function mixFace(a, b, r, g = {}) {
  for (const [group, keys] of Object.entries(GROUPS)) {
    const side = r() < 0.5 ? r() * 0.2 : 1 - r() * 0.2;
    for (const k of keys) { const own = r(); g[k] = clamp(lerp(a[k], b[k], BLENDED.has(group) ? 0.22 + own * 0.56 : side) + (own - 0.5) * 0.08); }
  }
  return g;
}
/** The other way round: a parent of c. From `half` 0 and 1 together comes everything that c has. */
export function parentFace(c, half, r, g) {
  let i = 0;
  for (const [group, keys] of Object.entries(GROUPS)) { const gave = BLENDED.has(group) ? 0.55 : i++ % 2 === half ? 0.9 : 0.1; for (const k of keys) g[k] = lerp(g[k], c[k], gave + (r() - 0.5) * 0.1); }
  return g;
}

/** Everything in parts of the head (w, h, d) or, for what is drawn, in the 128 units of the face picture. */
export function faceOf(g, age, sex, build = 0.45) {
  const baby = clamp(1 - age / 4), grown = clamp((age - 3) / 14) * 0.62 + 0.38 - baby * 0.16, man = sex && age > 14 ? clamp((age - 14) / 5) : 0, lady = !sex && age > 14 ? clamp((age - 14) / 5) : 0, old = clamp((age - 50) / 40), fat = (build - 0.45) * (1 - baby);
  const v = (k, a, b) => lerp((a + b) / 2, lerp(a, b, g[k]), grown), w = clamp(v('fw', 0.865, 1.115) + fat * 0.1 + baby * 0.03, 0.86, 1.15);      // children are softer versions of who they will be
  const jaw = clamp(v('jaw', 0.72, 0.99) + man * 0.035 - lady * 0.025 + baby * 0.1 + fat * 0.1 + old * 0.03, 0.7, 1.02), low = clamp(v('plump', 0.87, 1.05) + fat * 0.14 + baby * 0.08, Math.max(0.86, jaw), 1.09);
  return {
    w, h: v('fl', 0.94, 1.05), jaw, low, chin: clamp(v('chin', 0.34, 0.86) + man * 0.07 + baby * 0.05, 0.3, jaw * 0.94), chinL: v('chinL', -0.015, 0.075) * (1 - baby), jut: v('jut', 0.36, 0.535) + man * 0.012,
    cheek: v('cheek', 0.965, 1.065) + baby * 0.03, fore: v('fore', 0.885, 1.005) + baby * 0.03, crown: v('crown', 0.66, 0.9), edge: v('edge', 0.11, 0.245) + baby * 0.02,
    nose: { w: v('nose', 0.085, 0.235) * (1 - baby * 0.25) * (1 + man * 0.06 + old * 0.12), y: v('nlow', 0.338, 0.292) + baby * 0.02, l: v('nlen', 0.1, 0.25) * (1 - baby * 0.5) * (1 + old * 0.12), p: v('nout', 0.075, 0.235) * (1 - baby * 0.45) * (1 + man * 0.08 + old * 0.1), bulb: v('nbulb', 0, 1), tilt: v('ntilt', -1, 1) - old * 0.25, hump: g.nhump > 0.66 ? (g.nhump - 0.66) * 3 * grown * (1 - baby) : 0, wing: g.nwing > 0.55 ? (g.nwing - 0.55) * 2.2 * grown : 0, red: 0.07 + g.nred * 0.2, button: g.nlen < 0.26 && g.nbulb > 0.42 },
    ear: { s: v('ear', 0.135, 0.265) * (1 + old * 0.3), out: v('eout', 0.02, 0.85), lobe: g.elobe, tip: g.etip, y: v('nlen', 0.35, 0.3) },
    eye: { s: (age < 4 ? 1.1 : age < 13 ? 1.05 : 0.96) * v('eyeSize', 0.86, 1.27), gap: (25.6 + baby * 1.5 + v('gap', -2.8, 4.2)) * lerp(1, w, 0.75), tilt: v('etilt', -0.3, 0.34), round: v('eround', 0.74, 1.1), lid: g.lid > 0.5 ? (g.lid - 0.5) * 0.8 * grown * (1 - baby) + old * 0.1 : old * 0.14, iris: v('iris', 0.55, 0.98), white: g.white > 0.35 ? (g.white - 0.35) * 5.2 * grown : 0, lash: v('lashL', 0.3, 1.35), bags: age > 24 ? clamp(g.bags - 0.55) * 1.6 * clamp((age - 20) / 25) : 0 },
    brow: { w: (v('brow', 1.9, 6.4) + man * 1 - lady * 0.5) * (1 + (sex ? old * 0.35 : -old * 0.25)), arch: v('barch', 0.5, 8.5), tilt: v('btilt', -4, 4), len: v('blen', 7, 12.5), high: v('bhigh', -2.5, 4.5), one: g.brow > 0.82 && g.blen > 0.6 && age > 13 && sex ? 1 : 0 },
    mouth: { w: v('mw', 0.68, 1.34), low: v('mlow', 0, 5.6) * (1 - old * 0.5) + lady * 0.7, up: v('mup', 0, 3.8) * (1 - old * 0.6) + lady * 0.5, bow: g.mbow, skew: Math.abs(g.mskew - 0.5) > 0.3 ? (g.mskew - 0.5) * 7 * grown : 0, y: v('mhigh', -3, 3.5), dimple: g.dimple > 0.7, gap: g.tooth > 0.8 || age > 5.8 && age < 7.6, big: g.tooth < 0.16 && age > 7 },
    cleft: g.cleft > 0.76 && age > 12, blush: 0.08 + g.blush * 0.3, marks: g.marks, hue: g.hue - 0.5,
  };
}
/** How different two faces look: 0 the same; two strangers are about 1 apart. */
export function faceDistance(a, b) { let s = 0; for (const [, keys] of Object.entries(GROUPS)) s += keys.reduce((n, k) => n + Math.abs(a[k] - b[k]), 0) / keys.length; return s / 7 / 0.39; }
