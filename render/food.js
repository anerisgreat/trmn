// food.js — dishes and drinks as low-poly models. See docs/CONTRACT.md.
// makeDish(meal): base at y = 0, about 0.3 m wide. A look is a vessel plus a shape plus 1-4 colours;
// the dish's id only decides details (a fish has a tail, a sandwich has corners).
import { THREE, PAL, box, cyl, cone, ball, prism, beam, group, at, tint } from './kit.js';
import { makeRng } from '../life.js';
import { drinkLook } from '../food.js';

const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const CERAMIC = [0xf7f3ea, 0xf2e3c6, 0xb9d8c2, 0x9cc9dd, 0xe5b8a8, 0xcfd0c8];
const squash = (o, x, y, z) => { o.scale.x *= x; o.scale.y *= y; o.scale.z *= z; return o; };
let ringGeo = null;
/** Flat ring lying on its side: noodles, handles, glass rims. */
function ring(r, t, color, x, y, z, rx = Math.PI / 2, ry = 0) {
  if (!ringGeo) { ringGeo = new THREE.TorusGeometry(1, 0.16, 3, 9); ringGeo.userData.shared = true; }
  const m = new THREE.Mesh(ringGeo, ball(1, color).material); m.scale.set(r, r, t / 0.16); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.castShadow = m.receiveShadow = true; return m;
}

let fatGeo = null;
/** Something round with a hole, lying down: r is the middle of the dough. */
function dough(r, color, x, y, z, flat = 1) {
  if (!fatGeo) { fatGeo = new THREE.TorusGeometry(1, 0.46, 5, 10); fatGeo.userData.shared = true; }
  const m = new THREE.Mesh(fatGeo, ball(1, color).material); m.scale.set(r, r, r * flat); m.position.set(x, y, z); m.rotation.x = Math.PI / 2; m.castShadow = m.receiveShadow = true; return m;
}

const LIE = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)));
/** A flat triangle of thickness t: tip at the origin, base of width w at z = len. Cake and sandwiches. */
function wedge(w, len, t, color, y = 0) { const m = prism(t, len, w, color, 0, y + t / 2, len); m.quaternion.copy(LIE); return group(m); }

// ─── VESSELS: { parts, y, R } — food lies on y, inside radius R ──────────────
const VESSELS = {
  plate: k => ({ parts: [cyl(0.15, 0.1, 0.016, k, 0, 0, 0, 12), cyl(0.112, 0.112, 0.004, tint(k, -0.05), 0, 0.016, 0, 12)], y: 0.02, R: 0.105 }),
  bowl: k => ({ parts: [cyl(0.05, 0.06, 0.012, tint(k, -0.08), 0, 0, 0, 8), cyl(0.13, 0.065, 0.062, k, 0, 0.012, 0, 11)], y: 0.074, R: 0.115 }),
  box: (k, look, id) => {
    if (/popcorn/.test(id)) { const p = []; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; p.push(at(box(0.052, 0.17, 0.012, i % 2 ? PAL.coral : PAL.white), Math.sin(a) * 0.062, 0, Math.cos(a) * 0.062, a)); } return { parts: [...p, cyl(0.06, 0.05, 0.165, PAL.coral, 0, 0, 0, 8)], y: 0.15, R: 0.07 }; }
    const flat = look.shape === 'flat', w = flat ? 0.32 : 0.25, d = flat ? 0.3 : 0.18, h = flat ? 0.025 : 0.055, c = flat || /leftover|^(egg_fried|chow)/.test(id) ? PAL.sand : [PAL.teal, PAL.sand, PAL.denim, PAL.coral][hash(id) % 4], lid = box(w, 0.008, d, tint(c, 0.05), 0, 0, -d / 2); lid.position.set(0, h + (flat ? d : d * 0.9) / 2 * 0.95, -d / 2 - 0.045); lid.rotation.x = 1.25;
    return { parts: [box(w, 0.01, d, c), box(w, h, 0.01, c, 0, 0, d / 2), box(w, h, 0.01, c, 0, 0, -d / 2), box(0.01, h, d, c, w / 2), box(0.01, h, d, c, -w / 2), lid], y: flat ? 0.01 : 0.022, R: Math.min(w, d) / 2 - 0.01, sx: flat ? 1 : 1.25 };
  },
  mug: k => ({ parts: [cyl(0.055, 0.048, 0.1, k, 0, 0, 0, 9), ring(0.028, 0.014, k, 0.062, 0.052, 0, 0)], y: 0.1, R: 0.046 }),
  board: () => ({ parts: [box(0.32, 0.018, 0.21, PAL.oak), box(0.07, 0.018, 0.05, PAL.oak, 0.19, 0, 0)], y: 0.018, R: 0.1, sx: 1.35 }),
  pan: () => ({ parts: [cyl(0.145, 0.12, 0.04, PAL.char, 0, 0, 0, 12), box(0.15, 0.016, 0.028, PAL.char, 0.21, 0.022, 0)], y: 0.041, R: 0.125 }),
  cone: () => ({ parts: [cyl(0.05, 0.062, 0.05, PAL.walnut, 0, 0, 0, 8), cyl(0.05, 0.012, 0.13, PAL.sand, 0, 0.012, 0, 8)], y: 0.142, R: 0.045 }),
  cake: k => ({ parts: [cyl(0.05, 0.08, 0.02, k, 0, 0, 0, 10), cyl(0.02, 0.03, 0.035, k, 0, 0.02, 0, 7), cyl(0.16, 0.14, 0.012, k, 0, 0.055, 0, 14)], y: 0.067, R: 0.12 }),
  glass: () => ({ parts: [cyl(0.045, 0.05, 0.01, PAL.fog, 0, 0, 0, 8), cyl(0.01, 0.01, 0.05, PAL.fog, 0, 0.01, 0, 5), cyl(0.075, 0.03, 0.055, PAL.mint, 0, 0.06, 0, 9)], y: 0.114, R: 0.06 }),
  basket: () => ({ parts: [box(0.3, 0.08, 0.2, PAL.honey), box(0.31, 0.014, 0.21, PAL.walnut, 0, 0.03, 0), box(0.31, 0.016, 0.21, PAL.walnut, 0, 0.072, 0), box(0.26, 0.004, 0.16, PAL.coral, 0, 0.087, 0), beam([-0.145, 0.08, 0], [-0.09, 0.23, 0], 0.014, PAL.walnut), beam([0.145, 0.08, 0], [0.09, 0.23, 0], 0.014, PAL.walnut), beam([-0.095, 0.225, 0], [0.095, 0.225, 0], 0.014, PAL.walnut)], y: 0.091, R: 0.085, sx: 1.3 }),
};

/** Small things strewn over a disc of radius R; height(d) lifts them onto a mound. */
function strew(r, n, R, y, colors, s, height = () => 0) {
  return Array.from({ length: n }, (_, i) => { const a = r() * 6.283, d = Math.sqrt(r()) * R, o = r() < 0.5 ? ball(s * 0.62, colors[i % colors.length], 0, 0, 0, 0) : box(s, s * 0.7, s * 0.8, colors[i % colors.length]); o.position.set(Math.cos(a) * d, y + height(d / R), Math.sin(a) * d); o.rotation.set(r(), r() * 6, r() * 0.6); return o; });
}
const egg = (x, y, z, s = 1) => [at(squash(cyl(0.042 * s, 0.045 * s, 0.006, PAL.white, 0, 0, 0, 7), 1.1, 1, 1), x, y, z, 0.4), squash(ball(0.018 * s, 0xf0b03a, x + 0.004, y + 0.008, z), 1, 0.7, 1)];
let domeGeo = null;
/** Half a ball with a flat underside, so that a heap never comes out below its plate. */
function dome(r, color, x, y, z, sx = 1, sy = 1, sz = 1) {
  if (!domeGeo) { domeGeo = new THREE.IcosahedronGeometry(1, 1); const p = domeGeo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, 0); domeGeo.computeVertexNormals(); domeGeo.userData.shared = true; }
  const m = new THREE.Mesh(domeGeo, ball(1, color).material); m.scale.set(r * sx, r * sy, r * sz); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
}
const toast = (x, y, z, ry, top, s = 0.085) => at(group(box(s, 0.014, s, PAL.honey), box(s - 0.014, 0.006, s - 0.014, top, 0, 0.013, 0)), x, y, z, ry);

// ─── SHAPES: (r, colours, y, R, id, vessel) → parts ──────────────────────────
const SHAPES = {
  mound(r, c, y, R, id, v) {
    if (v === 'cake') return [...KIDS(id, c, y, R)];
    if (/popcorn/.test(id)) return [dome(R, c[0], 0, y, 0, 1, 0.5, 1), ...strew(r, 16, R, y + 0.012, [c[0], c[1] ?? c[0], PAL.white], 0.034, d => 0.03 * (1 - d * d))];
    if (v === 'cone') return [ball(0.06, c[0], 0, y + 0.045, 0, 1), ball(0.045, tint(c[0], 0.04), 0.03, y + 0.075, 0.01, 1), ball(0.042, c[0], -0.03, y + 0.08, 0, 1)];
    if (/in_a_tub/.test(id)) return SHAPES.pieces(r, c, y, R, id, v);
    if (/jelly/.test(id)) return [cyl(0.05, 0.075, 0.03, c[0], 0, y, 0, 8), cyl(0.03, 0.05, 0.028, tint(c[0], 0.06), 0, y + 0.03, 0, 8), ball(0.012, PAL.cream, 0, y + 0.062, 0, 0)];
    const split = v === 'plate' && c.length > 1, n = 7 + (r() * 4 | 0), peak = 0.45;
    if (!split) return [dome(R * 0.92, c[0], 0, y - 0.004, 0, 1, peak, 1), ...strew(r, n + 5, R * 0.75, y, c.slice(1).length ? c.slice(1) : [tint(c[0], 0.08)], 0.024, d => R * 0.92 * peak * Math.sqrt(1 - d * d * 0.7) - 0.006), ...(/egg|oyakodon|bibimbap|pyttipanna/.test(id) ? egg(0.01, y + R * 0.4, 0.01) : [])];
    const out = [dome(R * 0.6, c[0], -R * 0.42, y, -R * 0.12, 1, 0.6, 1.1)];                     // rice or mash on one side …
    if (/meatball|sausage|bangers|gravy/.test(id)) for (let i = 0; i < 4; i++) out.push(/meatball/.test(id) || !c[1] ? ball(0.022, c[1] ?? c[0], R * (0.2 + 0.4 * (i % 2)), y + 0.02, R * (-0.4 + i * 0.26), 1) : at(squash(ball(0.02, c[1], 0, 0.018, 0), 2.4, 1, 1), R * 0.4, y, R * (-0.5 + i * 0.34), 0.3));
    else out.push(dome(R * 0.52, c[1], R * 0.42, y, -R * 0.1, 1, 0.48, 1.25), ...strew(r, 4, R * 0.35, y + 0.024, [tint(c[1], 0.07), tint(c[1], -0.06)], 0.026).map(o => { o.position.x += R * 0.42; return o; }));
    if (c[2]) out.push(...strew(r, 9, R * 0.3, y + 0.008, c.slice(2), 0.02).map(o => { o.position.z += R * 0.68; return o; }));
    if (/egg/.test(id)) out.push(...egg(-R * 0.4, y + R * 0.34, 0));
    return out;
  },
  flat(r, c, y, R, id, v) {
    if (/toast|bread_crusts|rye|crispbread|crusts/.test(id)) return [toast(-0.05, y, 0.005, 0.2, c[1] ?? c[0]), toast(0.05, y, -0.01, -0.25, c[1] ?? c[0]), ...(c[2] || /beans/.test(id) ? strew(r, 10, 0.07, y + 0.022, c.slice(1), 0.018) : [])];
    const round = v === 'board' || v === 'box', E = round ? 0.125 : R * 0.95;
    if (round || /pizza|lahmacun|naan|injera/.test(id)) {
      const g = [cyl(E, E * 0.97, 0.014, PAL.honey, 0, y, 0, 13), cyl(E * 0.86, E * 0.86, 0.006, c[0], 0, y + 0.012, 0, 13), ...strew(r, 13, E * 0.74, y + 0.019, c.slice(1), 0.027)];
      for (let i = 0; i < 3; i++) g.push(at(box(E * 1.7, 0.002, 0.004, tint(PAL.honey, -0.15), 0, 0, 0), 0, y + 0.0185, 0, i * Math.PI / 3)); return g;
    }
    if (/egg|huevos|breakfast|hangover/.test(id)) return [cyl(R * 0.95, R * 0.95, 0.01, c[0] === 0xf7f3ea ? PAL.char : c[0], 0, y, 0, 11), ...egg(-0.04, y + 0.01, 0.02), ...egg(0.045, y + 0.01, -0.02), ...strew(r, 7, R * 0.8, y + 0.012, c.slice(1), 0.02), ...(/bacon/.test(id) ? [box(0.1, 0.008, 0.025, PAL.brick, 0, y + 0.012, 0.07), box(0.1, 0.008, 0.022, PAL.rust, 0.01, y + 0.012, -0.075)] : [])];
    if (/salmon|fish|sole|carp|chicken|schnitzel|liver|steak|ham/.test(id)) return [at(squash(ball(0.06, c[0], 0, 0.016, 0), 1.25, 0.34, 0.8), -0.02, y, -0.02, 0.4), at(box(0.07, 0.004, 0.008, tint(c[0], -0.12)), -0.02, y + 0.034, -0.02, 0.9), ...strew(r, 8, 0.036, y + 0.006, [c[1] ?? PAL.white, tint(c[1] ?? PAL.white, 0.05)], 0.026).map(o => { o.position.x += 0.055; o.position.z += 0.045; return o; }), ...strew(r, 6, 0.03, y + 0.006, [c[2] ?? PAL.leaf], 0.022).map(o => { o.position.x -= 0.05; o.position.z += 0.065; return o; }), ...(/schnitzel|fish|sole/.test(id) ? [prism(0.03, 0.02, 0.012, PAL.butter, 0.05, y, -0.06)] : [])];
    return [cyl(R * 0.94, R * 0.97, 0.014, c[0], 0, y, 0, 12), at(prism(R * 1.7, 0.03, R * 0.9, tint(c[0], -0.05)), 0, y + 0.012, 0.01, 0.35), ...strew(r, 10, R * 0.7, y + 0.026, c.slice(1).length ? c.slice(1) : [tint(c[0], 0.08)], 0.022)];      // folded: omelette, crêpe, dosa
  },
  stack(r, c, y, R, id, v) {
    if (v === 'cone') return [ball(0.052, c[0], 0, y + 0.024, 0, 1), ball(0.045, c[1] ?? c[0], 0.012, y + 0.085, 0, 1), ball(0.012, PAL.wine, 0.012, y + 0.133, 0, 0)];
    if (v === 'cake') { const n = Math.max(3, c.length), tall = /wedding|rocket|rainbow|spaceship/.test(id), g = []; let h = y; for (let i = 0; i < n; i++) { const w = R * (tall ? 1 - i * (/rainbow/.test(id) ? 0.05 : 0.26) : 1), t = tall ? 0.052 : 0.034; g.push(cyl(w, w, t, c[i % c.length], 0, h, 0, 12)); h += t; } if (/rocket/.test(id)) g.push(cone(0.05, 0.09, PAL.coral, 0, h, 0, 8)); else for (let i = 0; i < 7; i++) g.push(ball(0.012, c[(i % 2) + 1] ?? PAL.coral, Math.sin(i * 0.9) * R * (tall ? 0.35 : 0.8), h + 0.004, Math.cos(i * 0.9) * R * (tall ? 0.35 : 0.8), 0)); return g; }
    if (/burger|sloppy|pulled/.test(id)) { const g = [cyl(0.055, 0.05, 0.022, PAL.honey, -0.02, y, 0, 10)]; let h = y + 0.022; for (const k of c.slice(1)) { g.push(at(cyl(0.061, 0.061, 0.011, k, 0, 0, 0, 7), -0.02, h, 0, r() * 3)); h += 0.011; } g.push(squash(ball(0.056, PAL.honey, -0.02, h + 0.002, 0), 1, 0.62, 1)); if (v === 'plate') for (let i = 0; i < 8; i++) g.push(beam([0.055 + r() * 0.03, y + 0.004 + r() * 0.012, -0.05 + i * 0.013], [0.06 + r() * 0.04, y + 0.008 + r() * 0.02, -0.02 + r() * 0.07], 0.009, PAL.butter)); return g; }
    if (/pancake|waffle/.test(id)) { const g = []; for (let i = 0; i < 4; i++) g.push(/waffle/.test(id) ? at(box(0.13, 0.017, 0.13, i % 2 ? c[0] : tint(c[0], -0.05)), (r() - 0.5) * 0.012, y + i * 0.017, 0, r() * 0.3) : cyl(0.078, 0.078, 0.015, i % 2 ? c[0] : tint(c[0], 0.05), (r() - 0.5) * 0.014, y + i * 0.017, (r() - 0.5) * 0.014, 11)); const h = y + 0.07; g.push(cyl(0.05, 0.056, 0.004, c[2] ?? PAL.rust, 0.006, h - 0.002, 0.004, 8), box(0.024, 0.012, 0.024, c[1] ?? PAL.butter, 0, h + 0.002, 0), ...strew(r, 5, 0.09, y, [c[1] ?? PAL.wine], 0.018)); return g; }
    if (/bagel/.test(id)) return [dough(0.046, PAL.honey, 0, y + 0.012, 0, 0.6), dough(0.044, c[1], 0, y + 0.026, 0, 0.45), dough(0.046, PAL.honey, 0.006, y + 0.04, 0, 0.6)];
    const half = (x, z, ry) => { const g = group(); let h = 0; const lay = (k, t, s) => { g.add(at(wedge(0.125 * s, 0.085 * s, t, k, h), 0, 0, -0.045)); h += t; }; lay(PAL.honey, 0.013, 1); for (const k of c.slice(1)) lay(k, 0.012, 1.05); lay(PAL.honey, 0.013, 1); return at(g, x, y, z, ry); };      // two triangles
    return [half(-0.045, 0.02, 0.25), half(0.05, 0.025, -0.5), ...strew(r, 4, 0.03, y, /toast/.test(id) ? [PAL.wine, PAL.butter] : [PAL.leaf, tint(PAL.leaf, 0.07)], 0.02).map(o => { o.position.z += 0.082; return o; })];
  },
  slices(r, c, y, R, id, v) {
    if (v === 'cake') { const h = /tart|pie|cheesecake/.test(id) ? 0.038 : 0.075, g = [], cut = 2; for (let i = 0; i < 10; i++) if (i >= cut) { const a = (i + 0.5) * Math.PI / 5, layers = /cake$|cheesecake/.test(id) && c[1] != null, q = layers ? group(wedge(R * 0.655, R, h * 0.45, c[0]), wedge(R * 0.655, R, h * 0.12, c[1], h * 0.45), wedge(R * 0.655, R, h * 0.43, c[0], h * 0.57)) : group(wedge(R * 0.655, R, h, c[0]), at(box(R * 0.655, h * 1.15, 0.01, tint(c[0], -0.08)), 0, 0, R)); g.push(at(q, 0, y, 0, a)); }
      const lid = c[1] ?? tint(c[0], 0.1); g.push(...strew(r, 12, R * 0.75, y + h, [lid, c[2] ?? lid], 0.02).filter(o => { const a = (Math.atan2(o.position.x, o.position.z) + 6.283) % 6.283; return a < 5.0 && a > 1.5 || a > 3; })); return g; }
    if (/watermelon/.test(id)) return [-1, 0, 1].map(i => at(group(prism(0.1, 0.07, 0.018, PAL.leaf), at(prism(0.086, 0.062, 0.02, c[0]), 0, 0.007, 0)), i * 0.05, y, i * 0.02, 0.5));
    const n = 5, L = /lasagne|moussaka|parmigiana|pastitsio|bobotie|quiche|tortilla|pasta_bake|pie|spanakopita/.test(id);
    if (L) { const g = []; let h = y; for (let i = 0; i < Math.max(4, c.length + 1); i++) { g.push(box(0.12 - i * 0.002, 0.015, 0.095, c[(i + 1) % c.length], -0.01, h, 0)); h += 0.015; } g.push(box(0.115, 0.007, 0.09, c[0], -0.01, h, 0), ...strew(r, 5, 0.035, h + 0.006, [tint(c[0], -0.12), c.at(-1)], 0.016), ...strew(r, 6, 0.02, y, [PAL.leaf, tint(PAL.leaf, 0.06)], 0.024).map(o => { o.position.x += 0.085; o.position.z += 0.03; return o; })); return g; }
    return [...Array.from({ length: n }, (_, i) => { const s = at(group(cyl(0.034, 0.034, 0.016, c[0], 0, 0, 0, 8), cyl(0.026, 0.026, 0.018, c[1] ?? tint(c[0], 0.1), 0, 0, 0, 8)), -0.075 + i * 0.034, y + 0.026, -0.01, 0); s.rotation.z = -1.05; return s; }), ...strew(r, 10, 0.05, y + 0.004, c.slice(2).length ? c.slice(2) : [PAL.leaf], 0.022).map(o => { o.position.z = Math.abs(o.position.z) * 0.6 + 0.045; return o; })];
  },
  soup(r, c, y, R, id, v) {
    if (v === 'mug' || v === 'glass') return [cyl(R, R, 0.006, c[0], 0, y - 0.003, 0, 9)];
    const g = [cyl(R, R, 0.006, c[0], 0, y - 0.001, 0, 11)], top = y + 0.004;
    if (/porridge|muesli|yoghurt|pudding|custard|semolina|puree|sauce/.test(id)) g.push(dome(R * 0.8, tint(c[0], 0.03), 0, y, 0, 1, 0.17, 1));
    if (/onion_soup/.test(id)) g.push(cyl(0.055, 0.055, 0.016, PAL.honey, 0, y, 0, 8), squash(ball(0.06, PAL.butter, 0, y + 0.018, 0), 1, 0.25, 1));
    else if (/pumpkin_soup_in/.test(id)) g.push(...Array.from({ length: 8 }, (_, i) => squash(ball(0.045, i % 2 ? PAL.honey : 0xe08a3c, Math.sin(i * 0.785) * 0.115, y - 0.04, Math.cos(i * 0.785) * 0.115), 0.9, 0.74, 0.9)));
    else if (/dal|curry|chicken|masala|gosht|paneer|josh|tikka/.test(id) && c[1]) g.push(...strew(r, 7, R * 0.65, top + 0.004, [c[1], tint(c[0], 0.08)], 0.034));
    else g.push(at(squash(ball(0.026, c[1] ?? tint(c[0], 0.15), 0, 0, 0), 1.6, 0.16, 0.9), 0.012, top, 0.01, 0.6), ...strew(r, 7 + c.length, R * 0.75, top, c.slice(1).concat(tint(c[0], 0.07)), 0.019));
    if (c.length > 2) g.push(...strew(r, 5, R * 0.6, top + 0.006, c.slice(2), 0.015));
    if (v === 'bowl') g.push(beam([0.05, y + 0.004, -0.03], [0.165, y + 0.05, -0.075], 0.01, PAL.steel));
    return g;
  },
  whole(r, c, y, R, id, v) {
    if (/fish|trout|sole|salmon/.test(id)) return [at(group(squash(ball(0.055, c[0], 0, 0.022, 0), 1.75, 0.42, 0.75), at(cone(0.036, 0.05, tint(c[0], -0.08), 0, 0, 0, 4), 0.115, 0.02, 0), ball(0.007, PAL.ink, -0.075, 0.034, 0.014, 0), ...[-0.03, 0, 0.03].map(x => box(0.006, 0.005, 0.05, tint(c[0], -0.12), x, 0.042, 0))), 0, y, 0, 0.3), prism(0.034, 0.02, 0.013, PAL.butter, 0.05, y, 0.065), ...strew(r, 6, 0.03, y, [c[1] ?? PAL.leaf, PAL.leaf], 0.018).map(o => { o.position.x -= 0.05; o.position.z += 0.07; return o; })].map(o => { if (o.isGroup && o.children[1]) o.children[1].rotation.z = Math.PI / 2; return o; });
    if (/chicken|turkey|goose|duck/.test(id)) { const big = /turkey|goose/.test(id) ? 1.25 : 1; return [squash(ball(0.062 * big, c[0], 0, y + 0.036 * big, 0), 1.15, 0.8, 0.95), ...[-1, 1].flatMap(s => [at(squash(ball(0.03 * big, tint(c[0], -0.05), 0, 0, 0), 1.5, 0.9, 0.9), 0.045 * big, y + 0.034 * big, s * 0.048 * big, s * -0.5), beam([0.08 * big, y + 0.036 * big, s * 0.06 * big], [0.115 * big, y + 0.05 * big, s * 0.072 * big], 0.012, PAL.cream)]), ...strew(r, 14, 1, y, c.slice(1), 0.03).map((o, i) => { const a = i * 0.45 + 1; o.position.set(Math.cos(a) * 0.098, y + 0.004, Math.sin(a) * 0.09); return o; })]; }
    if (/potato|jacket/.test(id)) return [squash(ball(0.055, PAL.honey, 0, y + 0.03, 0), 1.35, 0.75, 1), at(prism(0.075, 0.03, 0.05, c[1] ?? PAL.butter), 0, y + 0.052, 0, 0), ...strew(r, 7, 0.03, y + 0.07, c.slice(1), 0.014)];
    if (/corn_on|dinosaur/.test(id) && !/dino/.test(id)) return [at(squash(ball(0.026, c[0], 0, 0.024, 0), 2.7, 1, 1), 0, y, -0.03, 0.2), at(squash(ball(0.026, c[0], 0, 0.024, 0), 2.7, 1, 1), 0, y, 0.035, 0.1), box(0.02, 0.008, 0.02, PAL.butter, 0, y + 0.047, -0.03)];
    if (/dino/.test(id)) return [squash(ball(0.07, c[0], 0, y + 0.05, 0), 1.25, 0.8, 0.8), ball(0.034, c[0], -0.1, y + 0.1, 0, 1), beam([-0.06, y + 0.06, 0], [-0.1, y + 0.1, 0], 0.03, c[0]), beam([0.07, y + 0.04, 0], [0.15, y + 0.02, 0.02], 0.026, c[0]), ...[-1, 0, 1, 2].map(i => cone(0.016, 0.035, c[1], i * 0.03, y + 0.1 - Math.abs(i - 0.5) * 0.007, 0, 4)), ball(0.006, PAL.ink, -0.122, y + 0.108, 0.02, 0)];
    if (/croissant|cinnamon|muffin|doughnut|egg_wrapped/.test(id)) return /doughnut/.test(id) ? [dough(0.046, c[0], 0, y + 0.018, 0, 0.9), dough(0.045, c[1] ?? PAL.rose, 0, y + 0.025, 0, 0.8), ...Array.from({ length: 9 }, (_, i) => box(0.012, 0.005, 0.005, [PAL.sky, PAL.butter, PAL.white][i % 3], Math.cos(i * 0.7) * 0.045, y + 0.04, Math.sin(i * 0.7) * 0.045))] : /muffin|egg/.test(id) ? [cyl(0.042, 0.03, 0.045, c[1] ?? PAL.cream, 0, y, 0, 9), squash(ball(0.048, c[0], 0, y + 0.05, 0), 1, 0.7, 1)] : /cinnamon/.test(id) ? [cyl(0.058, 0.06, 0.035, c[0], 0, y, 0, 10), ring(0.04, 0.03, c[1], 0, y + 0.036, 0), ring(0.018, 0.03, c[1], 0, y + 0.037, 0)] : [-2, -1, 0, 1, 2].map(i => at(squash(ball(0.036 - Math.abs(i) * 0.007, i % 2 ? c[0] : tint(c[0], -0.05), 0, 0.022, 0), 0.8, 0.85, 1.1), i * 0.031, y, Math.abs(i) * 0.014, i * -0.4));
    if (/pretzel/.test(id)) return [dough(0.03, 0x8c5a30, -0.034, y + 0.012, 0, 0.8), dough(0.03, 0x8c5a30, 0.034, y + 0.012, 0, 0.8), dough(0.03, 0x9c6a3a, 0, y + 0.013, 0.036, 0.8), box(0.03, 0.015, 0.02, PAL.butter, 0.085, y, 0.04)];
    if (/peppers|squash|cabbage|fondant/.test(id)) return [-0.045, 0.045].map((x, i) => group(cyl(0.036, 0.03, 0.05, c[0], x, y, i * 0.02, 7), squash(ball(0.034, c[1], x, y + 0.052, i * 0.02, 0), 1, 0.5, 1), ball(0.01, c[2] ?? PAL.leaf, x, y + 0.072, i * 0.02, 0)));
    if (/ribs/.test(id)) return [...Array.from({ length: 6 }, (_, i) => box(0.026, 0.03, 0.11, i % 2 ? c[0] : tint(c[0], -0.04), -0.075 + i * 0.029, y, 0)), ...[0, 2, 4].map(i => box(0.009, 0.01, 0.02, PAL.cream, -0.06 + i * 0.029, y + 0.01, 0.064))];
    if (/ham|lamb|osso/.test(id)) return [squash(ball(0.07, c[0], -0.01, y + 0.042, 0), 1.2, 0.8, 0.95), beam([0.06, y + 0.045, 0], [0.13, y + 0.06, 0], 0.02, PAL.cream), ball(0.016, PAL.cream, 0.13, y + 0.064, 0, 0), ...strew(r, 12, 1, y, c.slice(1), 0.022).map((o, i) => { const a = i * 0.52; o.position.set(Math.cos(a) * 0.1, y + 0.004, Math.sin(a) * 0.08); return o; })];
    // a roll, a wrap, a loaf, a pasty: long, crusty, something looking out of it
    const loaf = /loaf|bread|pie|pasty|bunny/.test(id), k = squash(ball(0.05, c[0], 0, y + 0.026, 0), loaf ? 1.8 : 2, loaf ? 0.95 : 0.65, loaf ? 1.2 : 0.85);
    return [k, ...(loaf ? [-0.04, 0, 0.04].map(x => at(box(0.008, 0.006, 0.06, tint(c[0], 0.12)), x, y + 0.068 - Math.abs(x) * 0.18, 0, 0.5)) : [squash(ball(0.046, c[1] ?? PAL.leaf, 0, y + 0.038, 0.008), 1.9, 0.4, 0.55), ...strew(r, 6, 0.03, y + 0.05, c.slice(1), 0.018).map(o => { o.position.x *= 2.2; return o; })])];
  },
  skewer(r, c, y, R, id) {
    if (/toffee|corn_dog|sausage_on/.test(id)) return [beam([0, y + 0.02, 0.02], [0.12, y + 0.014, 0.08], 0.008, PAL.sand), squash(ball(0.036, c[0], -0.02, y + 0.03, 0), /toffee/.test(id) ? 1 : 1.9, 0.85, 0.85)];
    if (/cubes/.test(id)) return Array.from({ length: 12 }, (_, i) => at(group(box(0.024, 0.02, 0.024, c[0]), ball(0.01, i % 2 ? c[1] : PAL.coral, 0, 0.028, 0, 0), beam([0, 0.02, 0], [0.003, 0.055, 0], 0.003, PAL.sand)), -0.09 + (i % 4) * 0.06, y, -0.05 + (i / 4 | 0) * 0.05, r()));
    return [-1, 0, 1].map(i => at(group(beam([-0.125, 0.018, 0], [0.125, 0.018, 0], 0.005, PAL.sand), ...Array.from({ length: 6 }, (_, j) => box(0.026, 0.028, 0.026, c[(j + i + 3) % c.length], -0.08 + j * 0.031, 0.005, 0))), 0, y, i * 0.042, 0.12 * i));
  },
  noodles(r, c, y, R, id, v) {
    const g = [cyl(R * 0.97, R * 0.97, 0.006, v === 'plate' || v === 'box' ? tint(c[0], -0.08) : c[1] ?? c[0], 0, y - 0.002, 0, 11)], h = v === 'plate' || v === 'box' ? 0.012 : 0.006;
    for (let i = 0; i < 8; i++) { const a = i * 2.4, d = R * 0.42 * (i ? 1 : 0); g.push(ring(R * (0.36 + r() * 0.16), 0.02, i % 2 ? c[0] : tint(c[0], 0.06), Math.cos(a) * d, y + h + i * 0.0035, Math.sin(a) * d, Math.PI / 2 + (r() - 0.5) * 0.35, 0)); }
    const top = y + h + 0.026;
    if (/ramen|pho|udon|bun|soba|wonton|soup/.test(id)) g.push(...(/ramen/.test(id) ? egg(-0.045, top - 0.004, 0.03, 0.75) : []), ...[0, 1, 2].map(i => at(box(0.036, 0.007, 0.028, c[2] ?? PAL.leaf), 0.035 + i * 0.012, top + i * 0.004, -0.03 + i * 0.02, 0.4)), ...strew(r, 6, R * 0.6, top - 0.004, [PAL.leaf, tint(PAL.leaf, 0.08)], 0.013), beam([-0.05, top + 0.004, -0.09], [0.14, top + 0.016, -0.055], 0.006, PAL.walnut), beam([-0.05, top + 0.004, -0.075], [0.14, top + 0.016, -0.04], 0.006, PAL.walnut));
    else g.push(squash(ball(R * 0.45, c[1] ?? tint(c[0], 0.1), 0, top - 0.004, 0), 1, 0.42, 1), ...strew(r, 9, R * 0.5, top + 0.004, c.slice(1).concat(PAL.leaf), 0.016));
    return g;
  },
  pieces(r, c, y, R, id, v) {
    const n = v === 'cone' ? 9 : 8, g = [];
    if (/sushi|sashimi/.test(id)) { for (let i = 0; i < 10; i++) { const x = -0.11 + (i % 5) * 0.052, z = i < 5 ? -0.045 : 0.045; g.push(i % 5 < 3 ? group(box(0.034, 0.022, 0.06, PAL.white, x, y, z), box(0.036, 0.011, 0.064, c[(i % 3) ? 0 : 2], x, y + 0.021, z)) : group(cyl(0.022, 0.022, 0.032, PAL.ink, x, y, z, 8), cyl(0.017, 0.017, 0.034, PAL.white, x, y, z, 8), cyl(0.008, 0.008, 0.036, c[0], x, y, z, 5))); } return g; }
    if (/scoops|in_a_tub/.test(id)) return [ball(0.05, c[0], -0.045, y + 0.012, 0.01, 1), ball(0.05, c[1] ?? PAL.cream, 0.045, y + 0.012, 0.015, 1), ball(0.045, c[2] ?? PAL.rose, 0, y + 0.02, -0.045, 1), box(0.05, 0.004, 0.03, PAL.honey, 0.02, y + 0.06, -0.05)];
    if (/tapas/.test(id)) return Array.from({ length: 8 }, (_, i) => { const x = -0.09 + (i % 4) * 0.06, z = i < 4 ? -0.045 : 0.045; return group(cyl(0.028, 0.02, 0.02, i % 3 ? PAL.white : PAL.clay, x, y, z, 8), cyl(0.023, 0.023, 0.005, c[i % c.length], x, y + 0.018, z, 7), ball(0.009, c[(i + 1) % c.length], x + 0.006, y + 0.025, z, 0)); });
    if (/onigiri/.test(id)) return [0, 1, 2].map(i => at(group(prism(0.036, 0.072, 0.08, PAL.white), box(0.039, 0.03, 0.028, PAL.ink)), -0.05 + i * 0.05, y, -0.02 + (i % 2) * 0.055, 1.85 - i * 0.25));
    if (/taco/.test(id)) return [-1, 0, 1].map(i => at(group(at(squash(cyl(0.055, 0.055, 0.006, PAL.butter, 0, -0.003, 0, 10), 1, 1, 1), 0, 0.03, 0.014), at(squash(cyl(0.055, 0.055, 0.006, PAL.butter, 0, -0.003, 0, 10), 1, 1, 1), 0, 0.03, -0.014), ...strew(r, 8, 0.035, 0.055, c, 0.02).map(o => { o.position.z *= 0.3; return o; })), i * 0.02, y, i * 0.06, 0)).map(t => { t.children[0].rotation.x = 1.25; t.children[1].rotation.x = 1.89; return t; });
    if (/cornflakes|cereal|trail|crisps|muesli|masala|kung|sweet_and|tagine|coq|fruit|fish_stew|raisins|gums|sweets|almonds|chestnut|nachos|olives|gnocchi|tteok|salted_nuts|strawberries|radishes/.test(id) || v === 'bowl' || v === 'cone' || v === 'glass' || v === 'basket') {
      if (v === 'bowl') g.push(cyl(R, R, 0.006, /cornflakes|cereal/.test(id) ? PAL.white : tint(c[0], -0.06), 0, y - 0.001, 0, 11));
      if (/fries/.test(id)) { for (let i = 0; i < 12; i++) g.push(beam([(r() - 0.5) * 0.05, y - 0.02, (r() - 0.5) * 0.05], [(r() - 0.5) * 0.12, y + 0.05 + r() * 0.03, (r() - 0.5) * 0.1], 0.011, i % 3 ? PAL.butter : c[0])); return g; }
      return [...g, ...strew(r, v === 'cone' ? 12 : 20, R * 0.85, y + 0.005, c, v === 'cone' ? 0.026 : 0.03, d => 0.022 * (1 - d))];
    }
    const chunk = /dumpling|gyoza|pierogi|samosa|empanada|ravioli|croquet|falafel|pasties|vol_au|quiche|arepa|snails|tamales|cheese_bread|scone|summer|vine/.test(id), stick = /fingers|carrot|asparagus|soldiers|tempura|chips|bratwurst|courgette|banana/.test(id);
    const kick = /prawn|mussel|octopus|oyster|seafood/.test(id), N = v === 'board' ? 10 : n;
    for (let i = 0; i < N; i++) {
      const a = i * 2.4, d = Math.sqrt((i + 0.4) / N) * R * 0.86, x = Math.cos(a) * d, z = Math.sin(a) * d, k = c[i % 5 === 4 ? 1 % c.length : 0], ry = r() * 3;
      g.push(stick ? at(box(0.066, 0.017, 0.02, i % 2 ? k : tint(k, 0.05)), x * 0.7, y + (i > 4 ? 0.016 : 0), z * 0.9, 0.4 + (r() - 0.5) * 0.5) : chunk ? at(group(squash(ball(0.027, i % 2 ? c[0] : tint(c[0], 0.05), 0, 0.012, 0), 1.3, 0.8, 0.85), box(0.05, 0.006, 0.006, tint(c[0], -0.1), 0, 0.03, 0)), x, y, z, ry)
        : kick ? at(group(ring(0.02, 0.03, k, 0, 0.012, 0), ball(0.013, tint(k, 0.08), 0.02, 0.012, 0, 0)), x, y, z, ry) : at(box(0.036, 0.022, 0.032, i % 2 ? k : tint(k, 0.05)), x, y, z, ry));
    }
    if (c.length > 1) g.push(...strew(r, 8, R * 0.9, y + 0.012, c.slice(1), 0.016));
    if (v === 'plate' && c[2]) g.push(cyl(0.028, 0.022, 0.018, PAL.white, 0.03, y + 0.012, -0.06, 8), cyl(0.023, 0.023, 0.004, c[2], 0.03, y + 0.029, -0.06, 8));
    return g;
  },
};
/** Cakes with a face or a theme. */
function KIDS(id, c, y, R) {
  if (/hedgehog/.test(id)) return [dome(R * 0.85, c[0], 0, y, 0, 1.1, 1.05, 0.9), ball(0.04, PAL.sand, -0.1, y + 0.035, 0, 1), ball(0.01, PAL.ink, -0.138, y + 0.04, 0, 0), ...Array.from({ length: 16 }, (_, i) => { const a = i * 2.4, d = 0.075 * Math.sqrt(i / 16); return cone(0.01, 0.035, c[1], 0.02 + Math.cos(a) * d, y + 0.105 - d * 0.42, Math.sin(a) * d, 4); })];
  if (/football/.test(id)) return [cyl(R * 1.05, R * 1.05, 0.03, c[0], 0, y, 0, 14), ball(0.055, PAL.white, 0, y + 0.075, 0, 1), ...[[0, 0.055, 0], [0.045, 0.02, 0.028], [-0.04, 0.02, 0.034], [0, -0.012, -0.05]].map(p => ball(0.014, PAL.ink, p[0], y + 0.075 + p[1], p[2], 0))];
  if (/princess/.test(id)) return [cyl(0.035, R, 0.12, c[0], 0, y, 0, 12), cyl(0.024, 0.03, 0.05, c[1], 0, y + 0.12, 0, 8), ball(0.024, PAL.peach, 0, y + 0.19, 0, 1), cone(0.018, 0.03, c[2], 0, y + 0.208, 0, 5)];
  if (/train/.test(id)) return trainCake(c, y);
  return [cyl(R, R, 0.075, c[0], 0, y, 0, 13), cyl(R * 1.02, R * 1.02, 0.014, c[1] ?? c[0], 0, y + 0.068, 0, 13)];
}
const trainCake = (c, y) => [0, 1, 2].flatMap(i => [box(0.062, 0.045, 0.06, c[i], -0.075 + i * 0.075, y + 0.012, 0), ball(0.014, PAL.char, -0.09 + i * 0.075, y + 0.01, 0.032, 0), ball(0.014, PAL.char, -0.06 + i * 0.075, y + 0.01, 0.032, 0)]).concat(box(0.03, 0.035, 0.06, c[0], -0.055, y + 0.055, 0), cyl(0.012, 0.009, 0.04, PAL.char, -0.092, y + 0.055, 0, 7));

const RAY = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0);
/** n candles standing on whatever the cake looks like: each finds its own ground. */
function candles(n, food, R) {
  food.updateMatrixWorld(true);
  return Array.from({ length: n }, (_, i) => {
    const a = i * 6.283 / n + 0.4;
    for (const k of [n < 3 ? 0.25 * n : 0.66, 0.4, 0.2, 0]) {
      const x = Math.cos(a) * R * k, z = Math.sin(a) * R * k; RAY.set(new THREE.Vector3(x, 1, z), DOWN); const hit = RAY.intersectObject(food, true)[0]; if (!hit) continue;
      return [cyl(0.005, 0.005, 0.05, [PAL.coral, PAL.sky, PAL.mustard, PAL.mint][i % 4], x, hit.point.y - 0.006, z, 5), cone(0.007, 0.018, PAL.glow, x, hit.point.y + 0.044, z, 5, { glow: 1.4 })];
    }
    return [];
  });
}

/** The dish itself. Unknown looks fall back to something on a plate. */
export function makeDish(meal) {
  const look = meal?.look ?? { vessel: 'plate', shape: 'mound', colors: [PAL.honey] }, id = meal?.id ?? 'dish', sip = meal?.meal === 'drink' || (look.vessel === 'glass' && look.shape === 'soup');
  if (sip) return makeDrink(meal);
  const vessel = VESSELS[look.vessel] ? look.vessel : 'plate', r = makeRng(hash(id), 1), k = CERAMIC[hash('c' + id) % CERAMIC.length], c = look.colors?.length ? look.colors : [PAL.honey];
  const v = VESSELS[vessel](k, look, id), kid = vessel === 'cake' && /train/.test(id), parts = kid ? trainCake(c, v.y) : vessel === 'cake' && !['slices', 'stack', 'mound', 'whole'].includes(look.shape) ? SHAPES.mound(r, c, v.y, v.R, id, vessel) : (SHAPES[look.shape] ?? SHAPES.mound)(r, c, v.y, v.R, id, vessel);
  const food = group(...parts.filter(Boolean)); if (v.sx && !/pizza|sushi/.test(id)) food.scale.x = v.sx;
  const g = group(...v.parts, food);
  if (look.candles) g.add(...candles(Math.min(12, look.candles), food, v.R).flat());
  return g;
}

/** The drink next to it: mug, tumbler, wine glass, flute, pint, bottle. */
export function makeDrink(meal) {
  const d = drinkLook(meal) ?? (meal?.look?.vessel === 'glass' ? { vessel: 'glass', color: meal.look.colors[0] } : null), name = (meal?.meal === 'drink' ? meal.name : meal?.drink ?? meal?.id ?? '').toLowerCase().replace(/_/g, ' ');
  if (/milk|bottle/.test(meal?.id ?? '') && meal?.look?.vessel === 'glass' && meal.meal !== 'drink') return group(cyl(0.034, 0.036, 0.1, PAL.white, 0, 0, 0, 9), cyl(0.036, 0.036, 0.018, PAL.sky, 0, 0.1, 0, 9), cyl(0.008, 0.018, 0.03, PAL.sand, 0, 0.118, 0, 7));       // baby bottle
  const color = d?.color ?? PAL.water, k = CERAMIC[hash('m' + (meal?.id ?? '')) % CERAMIC.length], see = { opacity: 0.35 };
  if (!d || d.vessel === 'mug') {
    if (/espresso/.test(name)) return group(cyl(0.05, 0.035, 0.008, k, 0, 0, 0, 10), cyl(0.028, 0.02, 0.04, k, 0, 0.008, 0, 8), cyl(0.023, 0.023, 0.003, color, 0, 0.047, 0, 8));
    const g = group(cyl(0.045, 0.04, 0.09, k, 0, 0, 0, 9), ring(0.024, 0.012, k, 0.052, 0.046, 0, 0), cyl(0.038, 0.038, 0.004, color, 0, 0.088, 0, 9));
    if (/cappuccino|hot chocolate/.test(name)) g.add(squash(ball(0.034, PAL.white, 0, 0.092, 0), 1, 0.35, 1)); if (/tea/.test(name)) g.add(box(0.014, 0.018, 0.002, PAL.coral, -0.02, 0.05, 0.047), beam([-0.02, 0.068, 0.047], [-0.015, 0.094, 0.034], 0.002, PAL.white));
    return g;
  }
  const stem = (r, h, y0, fill) => group(cyl(0.034, 0.036, 0.005, PAL.fog, 0, 0, 0, 9), cyl(0.004, 0.005, y0, PAL.fog, 0, 0.004, 0, 5), cyl(r * 0.88, r * 0.45, h * fill, color, 0, y0 + 0.002, 0, 9), cyl(r, r * 0.5, h, PAL.white, 0, y0, 0, 9, see));
  if (/wine/.test(name)) return stem(0.037, 0.075, 0.075, 0.55);
  if (/champagne/.test(name)) return stem(0.02, 0.11, 0.07, 0.85);
  if (/cocktail/.test(name)) return group(stem(0.05, 0.05, 0.07, 0.85), ball(0.011, PAL.wine, 0.03, 0.124, 0, 0), beam([0.02, 0.1, 0], [0.05, 0.16, 0], 0.004, PAL.mint));
  if (/beer|cider/.test(name)) return group(cyl(0.041, 0.034, 0.12, color, 0, 0.004, 0, 9), cyl(0.043, 0.041, 0.022, PAL.white, 0, 0.122, 0, 9), cyl(0.045, 0.037, 0.15, PAL.white, 0, 0, 0, 9, see));
  if (/whisky/.test(name)) return group(cyl(0.034, 0.034, 0.03, color, 0, 0.006, 0, 8), box(0.022, 0.02, 0.022, PAL.fog, 0.004, 0.024, 0), cyl(0.039, 0.037, 0.075, PAL.white, 0, 0, 0, 8, see));
  const tall = group(cyl(0.032, 0.029, 0.085, color, 0, 0.005, 0, 8), cyl(0.036, 0.032, 0.115, PAL.white, 0, 0, 0, 8, see));
  if (/cola|iced|lemonade|smoothie|gin|coconut|slush/.test(name) || /slush/.test(meal?.id ?? '')) tall.add(beam([0.005, 0.03, 0], [0.03, 0.16, -0.01], 0.006, PAL.coral)); if (/lemonade|gin|iced tea/.test(name)) tall.add(at(cyl(0.017, 0.017, 0.005, PAL.butter, 0, 0, 0, 8), -0.03, 0.115, 0)); if (/cola|iced|gin/.test(name)) tall.add(box(0.018, 0.018, 0.018, PAL.fog, -0.008, 0.084, 0.006));
  return tall;
}
