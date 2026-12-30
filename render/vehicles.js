// vehicles.js — everything with wheels, seen from outside. See docs/CONTRACT.md.
// A vehicle faces +x, stands with its wheels on y = 0 and is centred on the origin. Cars are lofted from a few
// cross-sections; the same `loft` also makes the cutaway of the `car` set in sets/travel.js.
import { THREE, PAL, mat, box, cyl, ball, beam, prism, group, at, tint } from './kit.js';
import { makeRng } from '../life.js';

const { PI, abs, max, min } = Math, HALF = PI / 2;
const GLASS = 0x35506a, TYRE = 0x2a2b30, TRIM = 0x3a3b40;
const _c = new THREE.Color(), _d = new THREE.Color();
const mix = (a, b, t) => _c.set(a).lerp(_d.set(b), t).getHex();
const spin = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };
const lane = (r, w, color, x, y, z, seg = 12, o) => { const m = cyl(r, r, w, color, x, y, z - w / 2, seg, o); m.rotation.x = HALF; return m; };

/** Triangles → flat-shaded mesh in one kit colour. Points are wound counter-clockwise seen from outside. */
export function facets(tris, color, opts) {
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3)); G.computeVertexNormals();
  const m = new THREE.Mesh(G, mat(color, opts)); m.castShadow = m.receiveShadow = true; return m;
}
/** Solid through cross-sections [x, yBottom, yTop, halfWidth, topFactor], ordered from back to front.
 *  Each section is a hexagon: sill, shoulder (the widest line), deck. */
export function loft(sections, color, { top = 0.92, sill = 0.94, shoulder = 0.62, ...opts } = {}) {
  const ring = ([x, a, b, w, k = top]) => { const m = a + (b - a) * shoulder; return [[x, a, w * sill], [x, m, w], [x, b, w * k], [x, b, -w * k], [x, m, -w], [x, a, -w * sill]]; };
  const R = sections.map(ring), t = [];
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < 6; k++) { const n = (k + 1) % 6, a = R[i][k], b = R[i + 1][k], c = R[i + 1][n], d = R[i][n]; t.push([a, b, c], [a, c, d]); }
  const B = R[0], F = R.at(-1); for (let k = 1; k < 5; k++) t.push([B[0], B[k], B[k + 1]], [F[0], F[k + 1], F[k]]);
  return facets(t, color, opts);
}
/** Glasshouse: base x0..x3 at y0 (half-width wb), roof x1..x2 at y1 (half-width wt). */
export const cabin = ([x0, x1, x2, x3, y0, y1, wb, wt], color, opts) => {
  const p = (x, y, z) => [x, y, z], a = p(x0, y0, wb), b = p(x3, y0, wb), c = p(x2, y1, wt), d = p(x1, y1, wt), n = q => [q[0], q[1], -q[2]], t = [];
  const quad = (i, j, k, l) => t.push([i, j, k], [i, k, l]);
  quad(a, b, c, d); quad(n(b), n(a), n(d), n(c)); quad(b, n(b), n(c), c); quad(n(a), a, d, n(d)); quad(d, c, n(c), n(d));
  return facets(t, color, opts);
};
let _arch = null;
const arch = (r, color, x, y, z) => { if (!_arch) { _arch = new THREE.CircleGeometry(1, 9, 0, PI); _arch.userData.shared = true; } const m = new THREE.Mesh(_arch, mat(color)); m.position.set(x, y, z); m.scale.set(r, r, 1); if (z < 0) m.rotation.y = PI; return m; };
const rings = new Map();
const ring = (r, t, color, x, y, z = 0, seg = 14) => { const k = `${(t / r).toFixed(2)}|${seg}`; if (!rings.has(k)) { const g = new THREE.TorusGeometry(1, t / r, 4, seg); g.userData.shared = true; rings.set(k, g); } const m = new THREE.Mesh(rings.get(k), mat(color)); m.position.set(x, y, z); m.scale.setScalar(r); m.castShadow = true; return m; };

/** A child's bicycle, or a grown-up's with r = 0.34. Faces +x. */
export function pushbike({ color = PAL.coral, r = 0.34, lights = false, basket = false } = {}) {
  const a = [-1.45 * r, r, 0], b = [0, r * 0.85, 0], c = [-0.5 * r, 2.35 * r, 0], d = [1.2 * r, 2.45 * r, 0], e = [1.6 * r, r, 0], t = 0.09 * r + 0.004, g = group();
  for (const [x] of [a, e]) { g.add(ring(r, 0.07 * r, TYRE, x, r), lane(0.13 * r, 0.09, PAL.steel, x, r, 0, 6)); for (let i = 0; i < 4; i++) { const q = i * PI / 4; g.add(beam([x + Math.cos(q) * r, r + Math.sin(q) * r, 0], [x - Math.cos(q) * r, r - Math.sin(q) * r, 0], 0.008, PAL.steel)); } }
  g.add(beam(a, b, t, color), beam(b, d, t * 1.2, color), beam(c, d, t * 1.2, color), beam(b, c, t * 1.2, color), beam(a, c, t * 0.8, color), beam(e, [1.08 * r, 2.95 * r, 0], t * 1.1, color),
    box(0.62 * r, 0.13 * r, 0.36 * r, PAL.walnut, -0.55 * r, 2.5 * r, 0), box(0.1 * r, 0.1 * r, 1.4 * r, PAL.char, 1.02 * r, 2.95 * r, 0), lane(0.24 * r, 0.03, PAL.steel, 0, 0.85 * r, 0.05, 8), beam([0, 0.85 * r, 0.09], [0.3 * r, 0.45 * r, 0.09], 0.02, PAL.char), beam([0, 0.85 * r, -0.09], [-0.3 * r, 1.25 * r, -0.09], 0.02, PAL.char),
    beam([-2.3 * r, 1.75 * r, 0], [-1.45 * r, 2.12 * r, 0], 0.05, tint(color, -0.08)), box(0.04, 0.07, 0.07, PAL.glow, 1.3 * r, 2.5 * r, 0, { glow: lights ? 1.3 : 0.1 }), box(0.03, 0.05, 0.05, PAL.coral, -0.95 * r, 2.2 * r, 0, { glow: lights ? 1 : 0.1 }));
  if (basket) g.add(cyl(0.17, 0.12, 0.2, PAL.honey, 1.75 * r, 2.4 * r, 0, 7), ball(0.08, PAL.leaf, 1.7 * r, 2.4 * r + 0.22, 0.03, 0), cyl(0.03, 0.03, 0.3, PAL.sand, 1.8 * r, 2.4 * r + 0.08, -0.05, 5));
  return g;
}
const ladderOf = (l = 2.6) => group(...[-0.17, 0.17].map(z => box(l, 0.05, 0.05, PAL.mustard, 0, 0, z)), ...Array.from({ length: 8 }, (_, i) => box(0.04, 0.035, 0.34, PAL.fog, -l / 2 + (i + 0.5) * l / 8, 0.01, 0)));

// ax: wheel positions [back, front]; r: wheel radius; w: half-width at the wheels; body: loft sections; cab: glasshouse;
// posts: x of the pillars between the doors (base, roof); roof: colour of the lid, default the body's.
const S = (x, a, b, w, k) => [x, a, b, w, k];
export const SPECS = {
  hatchback: { r: 0.31, w: 0.82, ax: [-1.18, 1.17], posts: [-0.35], body: [S(-1.86, 0.36, 0.74, 0.74), S(-1.76, 0.24, 0.88, 0.8), S(-1.1, 0.21, 0.9, 0.82), S(0.8, 0.21, 0.88, 0.82), S(1.5, 0.21, 0.76, 0.8), S(1.8, 0.27, 0.64, 0.72)], cab: [-1.76, -1.38, 0.3, 0.98, 0.87, 1.44, 0.75, 0.61], tail: 'tall' },
  sedan: { r: 0.32, w: 0.84, ax: [-1.38, 1.4], posts: [-0.38], body: [S(-2.24, 0.38, 0.8, 0.74), S(-2.12, 0.25, 0.92, 0.81), S(-1.3, 0.21, 0.94, 0.84), S(0.8, 0.21, 0.9, 0.84), S(1.85, 0.21, 0.78, 0.81), S(2.18, 0.28, 0.64, 0.72)], cab: [-1.55, -1.02, 0.3, 1.0, 0.9, 1.42, 0.77, 0.61] },
  wagon: { r: 0.32, w: 0.84, ax: [-1.4, 1.42], posts: [-1.1, -0.22], rails: true, body: [S(-2.3, 0.38, 0.8, 0.76), S(-2.2, 0.25, 0.92, 0.82), S(-1.3, 0.21, 0.93, 0.84), S(0.8, 0.21, 0.9, 0.84), S(1.88, 0.21, 0.78, 0.81), S(2.2, 0.28, 0.64, 0.72)], cab: [-2.2, -1.92, 0.34, 1.02, 0.9, 1.46, 0.77, 0.62], tail: 'tall', strip: PAL.walnut },
  suv: { r: 0.4, w: 0.9, ax: [-1.34, 1.36], posts: [-1.08, -0.18], rails: true, clad: true, spare: true, body: [S(-2.06, 0.46, 1.0, 0.84), S(-1.98, 0.36, 1.1, 0.88), S(-1.1, 0.34, 1.12, 0.9), S(0.85, 0.34, 1.1, 0.9), S(1.85, 0.34, 1.0, 0.88), S(2.12, 0.4, 0.82, 0.8)], cab: [-1.98, -1.84, 0.42, 0.98, 1.08, 1.74, 0.82, 0.7], tail: 'tall' },
  pickup: { r: 0.4, w: 0.9, ax: [-1.52, 1.56], posts: [], clad: true, body: [S(-0.62, 0.36, 1.06, 0.88), S(-0.5, 0.34, 1.08, 0.9), S(1.05, 0.34, 1.06, 0.9), S(2.1, 0.34, 0.98, 0.88), S(2.42, 0.42, 0.82, 0.8)], cab: [-0.55, -0.5, 0.62, 1.18, 1.05, 1.7, 0.82, 0.7], bed: [-2.42, -0.62] },
  van: { r: 0.34, w: 0.9, ax: [-1.45, 1.5], posts: [], body: [S(-2.36, 0.34, 1.02, 0.88), S(-2.3, 0.28, 1.06, 0.9), S(1.55, 0.28, 1.06, 0.9), S(2.24, 0.3, 0.9, 0.86), S(2.38, 0.38, 0.74, 0.78)], cab: [-2.32, -2.28, 1.12, 1.8, 1.02, 2.06, 0.87, 0.78], panel: [-2.33, 0.5], tail: 'tall' },
  sports: { r: 0.33, w: 0.88, ax: [-1.3, 1.36], posts: [], body: [S(-2.1, 0.36, 0.72, 0.8), S(-1.98, 0.22, 0.84, 0.87), S(-1.2, 0.17, 0.82, 0.88), S(0.2, 0.17, 0.72, 0.86), S(1.4, 0.17, 0.68, 0.88), S(1.98, 0.19, 0.5, 0.82), S(2.14, 0.26, 0.4, 0.72)], cab: [-1.62, -0.56, 0.06, 0.92, 0.74, 1.13, 0.72, 0.54], spoiler: true, stripe: true, slim: true },
  convertible: { r: 0.32, w: 0.84, ax: [-1.26, 1.3], open: [-0.98, 0.62], body: [S(-2.0, 0.38, 0.74, 0.74), S(-1.88, 0.24, 0.86, 0.81), S(-1.0, 0.2, 0.88, 0.84), S(0.7, 0.2, 0.86, 0.84), S(1.7, 0.2, 0.74, 0.8), S(1.98, 0.28, 0.6, 0.7)], round: true },
  beetle: { r: 0.33, w: 0.8, ax: [-1.18, 1.22], posts: [-0.28], fenders: true, round: true, body: [S(-1.9, 0.42, 0.56, 0.42), S(-1.68, 0.28, 0.86, 0.56), S(-1.1, 0.24, 1.02, 0.66), S(0.55, 0.24, 0.98, 0.66), S(1.25, 0.26, 0.86, 0.56), S(1.7, 0.32, 0.66, 0.42), S(1.84, 0.4, 0.54, 0.3)], cab: [-1.4, -0.72, 0.22, 0.7, 0.95, 1.4, 0.62, 0.46], dome: 0.13 },
  kei: { r: 0.27, w: 0.72, ax: [-1.03, 1.04], posts: [-0.72, 0.02], roof: PAL.cream, body: [S(-1.56, 0.34, 0.86, 0.68), S(-1.5, 0.22, 0.92, 0.71), S(0.85, 0.22, 0.92, 0.72), S(1.36, 0.24, 0.82, 0.7), S(1.54, 0.32, 0.68, 0.64)], cab: [-1.5, -1.44, 0.72, 1.14, 0.9, 1.68, 0.68, 0.62], tail: 'tall', round: true },
  classic: { r: 0.34, w: 0.92, ax: [-1.5, 1.55], posts: [], roof: PAL.cream, fins: true, chrome: true, round: true, white: true, body: [S(-2.52, 0.42, 0.88, 0.82), S(-2.4, 0.28, 0.94, 0.9), S(-1.2, 0.25, 0.92, 0.92), S(0.8, 0.25, 0.9, 0.92), S(2.24, 0.25, 0.86, 0.91), S(2.48, 0.34, 0.76, 0.84)], cab: [-1.42, -0.8, 0.42, 0.86, 0.88, 1.38, 0.8, 0.64] },
  electric: { r: 0.36, w: 0.86, ax: [-1.32, 1.36], posts: [-0.3], sleek: true, slim: true, body: [S(-2.1, 0.38, 0.86, 0.74), S(-1.98, 0.22, 0.98, 0.82), S(-1.1, 0.18, 0.98, 0.86), S(0.9, 0.18, 0.9, 0.86), S(1.75, 0.18, 0.68, 0.8), S(2.08, 0.28, 0.5, 0.66)], cab: [-1.9, -0.98, 0.22, 1.36, 0.92, 1.48, 0.77, 0.56] },
  camper: { r: 0.36, w: 0.9, ax: [-1.62, 1.86], posts: [], body: [S(1.0, 0.34, 1.08, 0.9), S(1.9, 0.34, 1.06, 0.9), S(2.62, 0.36, 0.92, 0.86), S(2.8, 0.44, 0.76, 0.78)], cab: [0.95, 0.98, 1.62, 2.2, 1.04, 1.86, 0.86, 0.76], house: [-2.8, 1.02] },
};
export const VEHICLES = [...Object.keys(SPECS), 'motorbike', 'scooter', 'bicycle'];

/** Paint after some years: greyer and paler. */
export const paint = (color, wear) => mix(color, 0xa39a8c, min(0.42, wear * 0.42));

function car(type, color, wear, { night, ladder, rack, bike }, rng) {
  const q = SPECS[type], { r, w, ax } = q, body = paint(color, wear), hi = tint(body, 0.045), lo = tint(body, -0.09), chrome = wear > 0.75 ? PAL.stone : PAL.fog, g = group(), F = q.body.at(-1), B = q.house ? [q.house[0], 0.5, 1.2, 0.9] : q.bed ? [q.bed[0], 0.42, 1.06, 0.88] : q.body[0], lid = q.roof ? paint(q.roof, wear) : hi;
  g.add(loft(q.body, body), loft(q.body.map(([x, a, , k]) => [x * 0.995, a - 0.03, a + 0.09, k + 0.015, 1]), q.clad ? TRIM : lo));
  // glass, pillars, roof
  if (q.cab) {
    const [x0, x1, x2, x3, y0, y1, wb, wt] = q.cab, t = q.slim ? 0.05 : 0.075;
    g.add(cabin(q.cab, GLASS));
    for (const s of [-1, 1]) { g.add(beam([x0 + 0.03, y0, s * (wb - 0.01)], [x1, y1, s * (wt - 0.01)], t * 1.4, lid), beam([x3 - 0.03, y0, s * (wb - 0.01)], [x2, y1, s * (wt - 0.01)], t, lid)); for (const p of q.posts || []) g.add(beam([p, y0, s * wb], [p, y1, s * wt], t, lid)); }
    g.add(loft([[x1 - 0.05, y1 - 0.03, y1 + 0.035, wt - 0.02], [x1 + 0.12, y1 - 0.03, y1 + 0.06 + (q.dome || 0), wt + 0.03, q.dome ? 0.6 : 0.9], [x2 - 0.12, y1 - 0.03, y1 + 0.06 + (q.dome || 0), wt + 0.03, q.dome ? 0.6 : 0.9], [x2 + 0.05, y1 - 0.03, y1 + 0.03, wt - 0.02]], lid));
    if (q.panel) { const [a, b] = q.panel; g.add(loft([[a, y0, y1 + 0.02, wb + 0.025, wt / wb], [b, y0, y1 + 0.02, wb + 0.025, wt / wb]], body, { sill: 1, shoulder: 0.02 }), box(0.04, 0.95, 0.02, lo, -0.55, y0 - 0.05, wb + 0.02)); for (const s of [-1, 1]) g.add(box(0.03, 0.5, 0.55, GLASS, a - 0.012, y0 + 0.4, s * 0.38)); }
    // mirrors, wipers
    for (const s of [-1, 1]) g.add(box(0.1, 0.12, 0.13, lo, x3 - 0.34, y0 + 0.05, s * (wb + 0.13)), box(0.05, 0.04, 0.12, lo, x3 - 0.34, y0 + 0.06, s * (wb + 0.05)));
    if (!q.sleek) for (const z of [-0.3, 0.16]) g.add(beam([x3 - 0.02, y0 + 0.04, z], [x3 - 0.16, y0 + 0.17, z + 0.32], 0.018, PAL.ink));
  }
  if (q.open) {                                  // a tub with two seats, a windscreen and the folded top
    const [a, b] = q.open, y = 0.88;
    g.add(box(b - a, 0.02, 1.3, PAL.ink, (a + b) / 2, y - 0.005, 0), box(b - a + 0.1, 0.05, 0.1, hi, (a + b) / 2, y - 0.02, 0.7), box(b - a + 0.1, 0.05, 0.1, hi, (a + b) / 2, y - 0.02, -0.7), box(0.3, 0.12, 1.36, PAL.cream, a - 0.06, y - 0.02, 0), box(0.2, 0.09, 1.3, tint(PAL.cream, -0.05), a - 0.2, y + 0.02, 0));
    for (const z of [-0.33, 0.33]) g.add(spin(box(0.13, 0.42, 0.44, PAL.clay), 0, 0, 0.12).translateX(a + 0.5).translateY(y - 0.1).translateZ(z), box(0.08, 0.12, 0.24, PAL.clay, a + 0.41, y + 0.33, z)); for (const s of [-1, 1]) g.add(beam([b + 0.24, y - 0.04, s * 0.7], [b - 0.02, 1.32, s * 0.58], 0.05, chrome));
    g.add(box(0.05, 0.05, 1.2, chrome, b - 0.02, 1.3, 0), facets([[[b + 0.22, y, 0.68], [b + 0.22, y, -0.68], [b - 0.01, 1.31, -0.56]], [[b + 0.22, y, 0.68], [b - 0.01, 1.31, -0.56], [b - 0.01, 1.31, 0.56]]], 0xb7d3da, { opacity: 0.4, double: true }), box(0.12, 0.14, 1.3, TRIM, b - 0.02, y - 0.05, 0), spin(ring(0.17, 0.022, PAL.ink, 0, 0), 0, HALF, 0).translateZ(b - 0.2).translateY(y + 0.12).translateX(-0.33));
    for (const s of [-1, 1]) g.add(box(0.1, 0.1, 0.13, lo, b + 0.1, y + 0.04, s * 0.87));
  }
  if (q.bed) {                                   // open load bed with what the week left in it
    const [a, b] = q.bed, l = b - a, m = (a + b) / 2;
    g.add(box(l, 0.1, 1.6, TRIM, m, 0.52, 0), box(0.09, 0.55, 1.74, body, a + 0.05, 0.5, 0), box(0.02, 0.12, 0.5, hi, a - 0.002, 0.8, 0)); for (const s of [-1, 1]) g.add(loft([[a, 0.36, 1.04, 0.07, 1], [b, 0.36, 1.06, 0.07, 1]], body).translateZ(s * 0.83), box(l, 0.05, 0.14, hi, m, 1.04, s * 0.83));
    const k = rng(); if (k < 0.4) g.add(at(box(0.6, 0.4, 0.5, PAL.oak), m - 0.4, 0.62, 0.2, 0.2), at(box(0.42, 0.3, 0.42, PAL.sage), m + 0.3, 0.62, -0.3, 0.4)); else if (k < 0.7) for (let i = 0; i < 3; i++) g.add(at(prism(0.9, 0.35, 0.5, [PAL.honey, PAL.sand, PAL.honey][i]), m - 0.3 + i * 0.3, 0.6, -0.4 + i * 0.4, HALF)); else g.add(spin(cyl(0.36, 0.36, 0.2, TYRE, 0, 0, 0, 12), 0).translateX(m).translateY(0.62), spin(cyl(0.2, 0.2, 0.21, PAL.steel, 0, 0, 0, 8), 0).translateX(m).translateY(0.62));
  }
  if (q.house) {                                 // coachbuilt camper: box, bed over the cab, stripe, windows, awning
    const [a, b] = q.house, cream = paint(PAL.cream, wear), l = b - a, m = (a + b) / 2, W = 1.0;
    g.add(loft([[a, 0.5, 2.62, W - 0.04, 0.97], [a + 0.12, 0.46, 2.72, W, 0.95], [b, 0.46, 2.72, W, 0.95]], cream, { shoulder: 0.9, sill: 1 }), loft([[b - 0.05, 1.92, 2.72, W, 0.95], [b + 0.7, 1.94, 2.7, W - 0.02, 0.94], [b + 1.0, 2.1, 2.5, W - 0.1, 0.92]], cream));
    for (const s of [-1, 1]) { g.add(box(l - 0.1, 0.16, 0.02, body, m, 1.0, s * W), box(l - 0.1, 0.06, 0.02, hi, m, 1.22, s * W), box(0.95, 0.55, 0.03, PAL.white, a + 0.85, 1.45, s * W), box(0.85, 0.45, 0.04, night ? PAL.glow : GLASS, a + 0.85, 1.5, s * W, { glow: night ? 0.8 : 0 }), box(0.5, 0.35, 0.03, GLASS, b + 0.3, 2.18, s * (W - 0.02))); }
    g.add(box(0.62, 1.65, 0.03, tint(cream, -0.05), b - 0.55, 0.52, W), box(0.34, 0.4, 0.04, GLASS, b - 0.55, 1.55, W + 0.004), box(0.05, 0.12, 0.03, PAL.char, b - 0.3, 1.2, W + 0.02), box(2.4, 0.14, 0.14, body, a + 1.4, 2.42, W + 0.05), box(0.55, 0.12, 0.55, PAL.white, m - 0.4, 2.7, 0), box(0.02, 0.6, 1.1, GLASS, a - 0.012, 1.4, 0));
    if (!bike && rng() < 0.6) bike = 'back';
  }
  // wheels under their arches
  for (const x of ax) for (const s of [-1, 1]) {
    const odd = wear > 0.7 && x > 0 && s > 0, z = s * (w - 0.085);
    g.add(arch(r * 1.22, TRIM, x, r, s * ((x < 0 && q.house ? 1.0 : w) + 0.006)), lane(r, 0.21, TYRE, x, r, z, 14), lane(r * (q.sleek ? 0.74 : 0.58), 0.225, odd ? PAL.rust : q.sleek ? PAL.steel : chrome, x, r, z, q.sleek ? 10 : 7), lane(r * 0.2, 0.245, odd ? PAL.bark : q.round ? body : TRIM, x, r, z, 6));
    if (q.white) g.add(ring(r * 0.7, 0.035, PAL.white, x, r, s * (w + 0.015), 12));
    if (q.fenders) { const f = ball(1, tint(body, -0.03), x + (x > 0 ? 0.04 : -0.04), r + 0.1, s * 0.62, 1); f.scale.set(0.6, 0.42, 0.22); g.add(f); }
  }
  if (q.fenders) for (const s of [-1, 1]) g.add(box(1.5, 0.06, 0.2, TRIM, 0, 0.26, s * 0.72));
  // faces: lamps, grille, bumpers, plates
  const on = night ? 1.3 : 0.12, fy = F[1] + (F[2] - F[1]) * 0.62, fx = F[0], fw = F[3], by = B[1] + (B[2] - B[1]) * 0.55, bx = B[0], bw = B[3];
  if (q.sleek) g.add(box(0.05, 0.05, fw * 1.9, 0xe8f4f6, fx - 0.03, fy + 0.02, 0, { glow: night ? 1.3 : 0.35 }), box(0.04, 0.05, bw * 1.85, PAL.coral, bx - 0.005, by + 0.12, 0, { glow: night ? 1.1 : 0.2 }), box(0.18, 0.12, 0.012, PAL.mint, -1.72, 0.74, 0.79));
  else for (const s of [-1, 1]) {
    if (q.fenders) g.add(at(spin(cyl(0.13, 0.13, 0.14, PAL.white, 0, 0, 0, 9, { glow: on }), 0, 0, -HALF + 0.35), 1.62, 0.62, s * 0.62)); else if (q.round) g.add(spin(cyl(0.125, 0.125, 0.07, PAL.white, 0, 0, 0, 9, { glow: on }), 0, 0, -HALF).translateY(fx - 0.03).translateX(-fy - 0.02).translateZ(s * fw * 0.72), spin(cyl(0.155, 0.155, 0.045, chrome, 0, 0, 0, 9), 0, 0, -HALF).translateY(fx - 0.03).translateX(-fy - 0.02).translateZ(s * fw * 0.72));
    else g.add(box(0.08, q.slim ? 0.07 : 0.15, 0.3, PAL.white, fx - 0.015, fy - 0.05, s * fw * 0.7, { glow: on }));
    g.add(box(0.05, 0.08, 0.1, PAL.mustard, fx - 0.03, fy - 0.2, s * fw * 0.8), q.tail === 'tall' ? box(0.05, 0.34, 0.12, PAL.coral, bx + 0.02, by, s * bw * 0.88, { glow: night ? 1 : 0.1 }) : q.fins ? spin(cyl(0, 0.08, 0.2, PAL.coral, 0, 0, 0, 7, { glow: night ? 1 : 0.1 }), 0, 0, HALF).translateY(-bx - 0.02).translateX(by + 0.06).translateZ(s * 0.74) : q.fenders ? box(0.06, 0.12, 0.09, PAL.coral, -1.72, 0.52, s * 0.62, { glow: night ? 1 : 0.1 }) : box(0.04, 0.13, 0.3, PAL.coral, bx - 0.002, by, s * bw * 0.7, { glow: night ? 1 : 0.1 }));
  }
  if (!q.sleek && !q.fenders) { g.add(box(0.04, (F[2] - F[1]) * 0.42, fw * (q.chrome ? 1.05 : 0.8), q.chrome ? chrome : TRIM, fx - 0.005, fy - 0.12, 0)); if (q.chrome) for (let i = 0; i < 7; i++) g.add(box(0.05, 0.13, 0.03, TRIM, fx, fy - 0.1, (i - 3) * 0.13)); }
  const bump = q.clad ? TRIM : chrome, lost = wear > 0.88; if (!q.sleek) g.add(box(0.13, 0.12, fw * 2.12, bump, fx + 0.02, F[1] - 0.06, 0), ...(lost ? [] : [box(0.13, 0.12, bw * 2.08, bump, bx - 0.02, B[1] - 0.05, 0)]));
  g.add(box(0.03, 0.11, 0.42, PAL.butter, fx + (q.sleek ? -0.01 : 0.09), F[1] - 0.05, 0), box(0.03, 0.11, 0.42, PAL.butter, bx - (lost ? 0.03 : 0.09), B[1] - 0.04, 0));
  // doors: seams and handles; one door may come from another car
  const y0 = q.body[2][1] + 0.12, y1 = (q.cab?.[4] ?? 0.86) - 0.03, doors = q.house ? [[1.12, 1.98]] : q.bed ? [[-0.42, 0.98]] : q.panel ? [[0.62, 1.5]] : q.posts?.length ? [[q.posts.at(-1), (q.cab[3] + q.cab[2]) / 2], [max(q.posts.at(-1) - 0.95, q.cab[0] + 0.3), q.posts.at(-1)]] : [[q.fins || q.stripe ? -0.72 : -0.6, 0.62]];
  doors.forEach(([a, b], i) => { for (const s of [-1, 1]) { const z = s * (q.fenders ? 0.655 : w - 0.005); g.add(box(0.018, y1 - y0, 0.02, lo, a + 0.01, y0, z), box(0.018, y1 - y0, 0.02, lo, b, y0, z), box(0.17, 0.035, 0.04, chrome, a + 0.2, y1 - 0.12, z)); if (i === 0 && s > 0 && wear > 0.62 && !q.fenders) g.add(box(b - a - 0.03, (y1 - y0) * 0.94, 0.03, paint(pick(rng, [PAL.fog, PAL.sage, PAL.denim, PAL.butter, PAL.clay], color), 0.6), (a + b) / 2, y0, z + 0.004)); } });
  if (q.strip) for (const s of [-1, 1]) g.add(box(3.1, 0.14, 0.02, q.strip, -0.35, 0.56, s * (w + 0.002)));
  if (q.chrome) for (const s of [-1, 1]) g.add(box(4.3, 0.045, 0.02, chrome, -0.1, 0.68, s * (w + 0.004)), box(1.7, 0.16, 0.015, lid, -1.45, 0.72, s * (w - 0.012)));
  if (q.fins) for (const s of [-1, 1]) g.add(facets([[[-2.5, 0.86, s * 0.8 + 0.05], [-1.1, 0.9, s * 0.8 + 0.05], [-2.66, 1.2, s * 0.8]], [[-1.1, 0.9, s * 0.8 - 0.05], [-2.5, 0.86, s * 0.8 - 0.05], [-2.66, 1.2, s * 0.8]], [[-2.5, 0.86, s * 0.8 - 0.05], [-2.5, 0.86, s * 0.8 + 0.05], [-2.66, 1.2, s * 0.8]]], hi));
  if (q.spoiler) g.add(box(0.26, 0.05, 1.56, lo, -1.95, 1.0, 0), ...[-0.55, 0.55].map(z => box(0.1, 0.2, 0.06, lo, -1.9, 0.82, z)));
  if (q.stripe) for (const z of [-0.17, 0.17]) g.add(at(spin(box(1.5, 0.014, 0.17, PAL.cream), 0, 0, -0.045), 1.15, 0.715, z, 0)); if (q.stripe) for (const c of g.children.slice(-2)) c.rotation.z = -0.045;
  if (q.spare) g.add(at(spin(group(cyl(0.34, 0.34, 0.2, TYRE, 0, 0, 0, 12), cyl(0.2, 0.2, 0.22, lo, 0, 0, 0, 7)), 0, 0, HALF), -2.0, 0.95, 0.1)); if (q.spare) g.children.at(-1).rotation.z = HALF;
  // age: a dent, rust at the arches, tape on the lamp
  if (wear > 0.35) g.add(at(ball(1, tint(body, -0.13), 0, 0, 0, 0), ax[1] + r * 1.55, F[1] + 0.26, w * 0.9)), g.children.at(-1).scale.set(0.15, 0.09, 0.05);
  if (wear > 0.5) for (const [x, s] of [[ax[0] - r * 1.35, 1], [ax[1] - r * 1.4, -1], [ax[1] - r * 1.4, 1]]) g.add(box(0.2, 0.13, 0.02, PAL.rust, x, 0.3, s * (q.fenders ? 0.66 : w - 0.002)), box(0.11, 0.09, 0.022, tint(PAL.rust, -0.05), x + 0.1, 0.4, s * (q.fenders ? 0.66 : w - 0.002)));
  // on the roof
  const roofY = q.cab ? q.cab[5] + 0.06 + (q.dome || 0) : 0, mx = q.cab ? (q.panel ? -0.6 : (q.cab[1] + q.cab[2]) / 2) : 0, rl = q.cab ? min(2.4, q.panel ? 2.4 : q.cab[2] - q.cab[1]) : 0;
  if (q.cab && !q.house && !q.bed) {
    if (q.rails) for (const s of [-1, 1]) g.add(box(rl * 0.95, 0.04, 0.05, TRIM, mx, roofY + 0.03, s * (q.cab[7] - 0.05)));
    const load = ladder || bike || rack; if (load) for (const x of [-0.32, 0.32]) g.add(box(0.05, 0.05, q.cab[7] * 2.05, PAL.steel, mx + x * rl, roofY + 0.03, 0));
    if (ladder) g.add(at(ladderOf(max(2.2, rl)), mx, roofY + 0.09, 0.3)); if (bike) g.add(at(pushbike({ color: PAL.coral, r: 0.23 }), mx, roofY + 0.08, -0.28));
    if (rack) { const l = rl * 0.62; if (rng() < 0.5) g.add(loft([[mx - l * 0.75, roofY + 0.1, roofY + 0.3, 0.3], [mx + l * 0.5, roofY + 0.08, roofY + 0.42, 0.36], [mx + l * 0.9, roofY + 0.1, roofY + 0.2, 0.24]], TRIM).translateZ(ladder || bike ? 0.2 : 0)); else g.add(box(l * 0.7, 0.26, 0.42, PAL.teal, mx - 0.15 * rl, roofY + 0.08, 0.2), box(l * 0.55, 0.2, 0.4, PAL.honey, mx + 0.05, roofY + 0.08, -0.25), box(0.05, 0.29, 0.45, PAL.cream, mx - 0.15 * rl, roofY + 0.075, 0.2)); }
  } else if (q.bed && ladder) g.add(at(spin(ladderOf(2.4), 0, 0, 0.3), -1.25, 1.35, 0.5)), g.children.at(-1).rotation.z = 0.3;
  else if (bike && q.house) g.add(at(pushbike({ color: PAL.coral, r: 0.3 }), -3.02, 0.72, 0, HALF)); else if (bike && !q.cab) g.add(at(pushbike({ color: PAL.coral, r: 0.24 }), -2.2, 0.55, 0, HALF));
  return g;
}
const pick = (rng, a, not) => { const l = a.filter(c => c !== not); return l[(rng() * l.length) | 0]; };

function motorbike(color, wear, { night }) {
  const c = paint(color, wear), g = group(), r = 0.32;
  for (const x of [-0.72, 0.74]) g.add(ring(r - 0.05, 0.075, TYRE, x, r), lane(r * 0.42, 0.12, PAL.steel, x, r, 0, 8), beam([x - 0.2, r - 0.12, 0], [x + 0.2, r + 0.12, 0], 0.03, PAL.steel), beam([x - 0.2, r + 0.12, 0], [x + 0.2, r - 0.12, 0], 0.03, PAL.steel));
  g.add(loft([[-0.12, 0.74, 0.86, 0.08], [0.08, 0.72, 1.0, 0.15], [0.36, 0.76, 1.0, 0.14], [0.5, 0.84, 0.92, 0.07]], c), loft([[-0.95, 0.82, 0.9, 0.07], [-0.7, 0.72, 0.86, 0.13], [-0.1, 0.7, 0.8, 0.11]], PAL.walnut), box(0.42, 0.32, 0.26, PAL.steel, 0.06, 0.34, 0), box(0.2, 0.24, 0.3, PAL.char, 0.1, 0.48, 0), lane(0.12, 0.32, PAL.fog, -0.12, 0.42, 0, 8));
  for (const s of [-1, 1]) g.add(beam([0.74, r, s * 0.11], [0.45, 1.02, s * 0.09], 0.05, PAL.fog), beam([-0.72, r, s * 0.11], [-0.1, 0.42, s * 0.11], 0.05, TRIM), beam([-0.72, r + 0.05, s * 0.12], [-0.6, 0.76, s * 0.11], 0.04, PAL.fog), beam([0.44, 1.05, s * 0.05], [0.28, 1.12, s * 0.36], 0.035, PAL.char), box(0.02, 0.09, 0.12, PAL.fog, 0.36, 1.18, s * 0.36));
  g.add(beam([0.2, 0.36, 0.17], [-0.9, 0.3, 0.19], 0.07, wear > 0.6 ? PAL.rust : PAL.fog), box(0.3, 0.05, 0.16, c, -0.74, 0.68, 0), box(0.34, 0.04, 0.15, c, 0.74, 0.68, 0), spin(cyl(0.12, 0.09, 0.14, PAL.char, 0, 0, 0, 9), 0, 0, -HALF).translateY(0.52).translateX(-0.94), spin(cyl(0.1, 0.1, 0.03, PAL.white, 0, 0, 0, 9, { glow: night ? 1.4 : 0.15 }), 0, 0, -HALF).translateY(0.66).translateX(-0.94), box(0.05, 0.07, 0.12, PAL.coral, -0.98, 0.8, 0, { glow: night ? 1 : 0.1 }), beam([-0.02, 0.32, -0.12], [-0.12, 0.0, -0.3], 0.03, PAL.char));
  if (wear > 0.4) g.add(box(0.3, 0.26, 0.14, PAL.bark, -0.62, 0.44, -0.2));
  return g;
}
function scooter(color, wear, { night }) {
  const c = paint(color, wear), hi = tint(c, 0.05), g = group(), r = 0.23;
  for (const x of [-0.56, 0.58]) g.add(lane(r, 0.12, TYRE, x, r, 0, 12), lane(r * 0.55, 0.135, PAL.fog, x, r, 0, 7));
  g.add(loft([[-0.86, 0.36, 0.52, 0.09], [-0.68, 0.24, 0.72, 0.2], [-0.3, 0.22, 0.74, 0.2], [-0.12, 0.24, 0.5, 0.15]], c), box(0.5, 0.07, 0.34, tint(c, -0.08), 0.1, 0.2, 0), loft([[0.3, 0.22, 0.95, 0.19, 0.7], [0.38, 0.24, 0.98, 0.16, 0.7]], hi, { shoulder: 0.4 }), loft([[-0.8, 0.72, 0.8, 0.09], [-0.5, 0.72, 0.84, 0.13], [-0.18, 0.72, 0.8, 0.11]], PAL.walnut), loft([[0.36, 0.38, 0.46, 0.07], [0.6, 0.42, 0.52, 0.1], [0.82, 0.28, 0.36, 0.06]], c));
  g.add(beam([0.58, r, 0], [0.36, 1.02, 0], 0.06, PAL.fog), box(0.05, 0.05, 0.62, PAL.char, 0.34, 1.02, 0), ball(0.1, hi, 0.4, 1.02, 0, 1), spin(cyl(0.075, 0.075, 0.03, PAL.white, 0, 0, 0, 8, { glow: night ? 1.4 : 0.15 }), 0, 0, -HALF).translateY(0.49).translateX(-1.02), box(0.04, 0.07, 0.12, PAL.coral, -0.86, 0.46, 0, { glow: night ? 1 : 0.1 }), box(0.26, 0.24, 0.3, wear > 0.5 ? PAL.sage : PAL.cream, -0.84, 0.78, 0), box(0.28, 0.05, 0.32, TRIM, -0.84, 0.97, 0), beam([-0.1, 0.24, -0.1], [-0.16, 0, -0.26], 0.03, PAL.char));
  for (const s of [-1, 1]) g.add(box(0.02, 0.08, 0.1, PAL.fog, 0.36, 1.14, s * 0.28), beam([0.34, 1.03, s * 0.26], [0.36, 1.16, s * 0.28], 0.015, PAL.char)); if (wear > 0.6) g.add(box(0.2, 0.1, 0.01, PAL.rust, -0.5, 0.32, 0.205));
  return g;
}

/** Any vehicle type of belongings.js. night = its lamps are on. ladder: a tradesman's roof. rack, bike: force the roof load. */
export function makeVehicle({ type = 'hatchback', color = 0xd9695a, wear = 0 } = {}, { night = false, ladder = false, rack, bike } = {}) {
  color = _c.set(color ?? 0xd9695a).getHex(); wear = min(1, max(0, wear ?? 0));
  if (type === 'bicycle') return pushbike({ color: paint(color, wear), lights: night, basket: (color & 3) === 1 });
  if (type === 'motorbike') return motorbike(color, wear, { night });
  if (type === 'scooter') return scooter(color, wear, { night });
  if (!SPECS[type]) type = 'hatchback';
  let h = 17; for (const k of type + color) h = (Math.imul(h, 31) + k.charCodeAt(0)) | 0;
  const rng = makeRng(abs(h), 71), a = rng(), b = rng(), family = ['hatchback', 'wagon', 'suv', 'sedan'].includes(type);
  return car(type, color, wear, { night, ladder, rack: rack ?? (family && !ladder && a < 0.2), bike: bike ?? (family && !ladder && a > 0.88) }, rng);
}
