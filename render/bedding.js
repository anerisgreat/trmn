// bedding.js — a duvet that lies over whoever is in the bed: one soft sheet of facets, high over the hips, two hills for the
// feet, hanging over the edges, with the sheet folded back at the top. The director lays it; the plain blanket of the set is for empty beds.
import * as THREE from 'three';
import { makeRng } from '../life.js';
import { mat, tint } from './kit.js';

const { min, max, abs, sin, cos, exp, floor } = Math, smooth = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
let paint = null; const cloth = () => paint ||= Object.assign(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), { userData: { shared: true } });

/** Height of somebody under the cover, at a distance x from their middle and u down their body (0 = shoulders, 1 = heels). */
function hill(b, x, u) {
  const { depth, half, foot } = b, bell = (c, r) => exp(-(((u - c) / r) ** 2)), legs = smooth(0.46, 0.7, u), lap = min(1, abs(x) / (half * (1.12 - 0.3 * legs)));
  const trunk = (depth * 1.16 + 0.05 + 0.05 * bell(0.36, 0.13)) * (1 - 0.3 * smooth(0.5, 0.9, u)), round = 1 - smooth(0.62, 1.0, lap) * 0.95, gap = 1 - 0.2 * legs * exp(-((x / (half * 0.22)) ** 2));
  const toes = (foot * 1.0 + 0.05) * smooth(0.84, 0.95, u) * exp(-(((abs(x) - half * 0.36) / (half * 0.42)) ** 4));
  return max(trunk * round * gap, toes) * (1 - smooth(1.04, 1.1, u));
}
/**
 * In the bed's own space: head at −z, y = 0 on the mattress.
 * w: width of the mattress; top, foot: z where the cover begins and where it goes over the end of the bed; drop: how far it hangs down (0: tucked in);
 * tuck: there is a footboard, so the cover goes straight down in front of it, this far; inset: its sides end this much earlier, before the bedposts;
 * bodies: [{ x, z (their middle), H (height), depth (chest), half (shoulder to middle), foot }]; look: { color, second, kind: plain | stripes | quilt | dots | checks | border }
 */
export function duvet({ w, top, foot, drop = 0.26, tuck = 0, inset = 0, bodies = [], look = {}, seed = 1 }) {
  const rng = makeRng(seed, 1720000), { color = 0x4d6d92, second = 0xf2e3c6, kind = 'plain' } = look, side = drop ? 3 : 1, nx = max(8, floor(w / 0.085)), nz = max(9, floor((foot - top) / 0.1)), P = [], C = new THREE.Color(), pos = [], col = [];
  const B = bodies.map(b => ({ ...b, depth: b.depth ?? b.H * 0.12, half: b.half ?? b.H * 0.16, foot: b.foot ?? b.H * 0.13, s0: b.z - b.H / 2 + max(b.H * 0.17, (b.chin || 0) * 0.92), len: b.H - max(b.H * 0.17, (b.chin || 0) * 0.92) })), ph = [rng() * 6, rng() * 6, rng() * 6], cols = nx + side * 2, rows = nz + (drop ? 2 : 1);
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const a = i - side, over = a < 0 ? -a / side : a > nx ? (a - nx) / side : 0, sx = a < 0 ? -1 : 1, fall = j > nz ? (j - nz) / (rows - nz) : 0;
    let x = over ? sx * w / 2 : (a / nx - 0.5) * w, z = j > nz ? foot : top + (foot - top) * j / nz, y = 0;
    for (const b of B) y = max(y, hill(b, x - b.x, (z - b.s0) / b.len)) + min(y, hill(b, x - b.x, (z - b.s0) / b.len)) * 0.35;
    // two people share a cover: it hangs like a hammock between them
    const edge = min(1, (w / 2 - abs(x)) / 0.12), crease = 0.011 * sin(x * 13 + z * 5 + ph[0]) + 0.009 * sin(z * 17 - x * 6 + ph[1]) + 0.006 * sin(x * 31 + ph[2]);
    y = 0.045 + y * (0.55 + 0.45 * edge) + crease; if (j === 0) y -= 0.075;      // the fold has a thickness
    if (over) { y = y * (1 - over) - drop * over * (1 + 0.1 * sin(z * 7 + ph[1])); x += sx * (0.03 + 0.05 * sin(min(1, over * 1.4) * 1.57) + 0.012 * sin(z * 15 + ph[2]) * over); }
    if (fall && tuck) { if (!over) y = y * (1 - fall) - tuck * fall; }
    else if (fall) { y = y * (1 - fall) - (drop || 0.06) * fall; z += 0.05 * sin(fall * 1.57); }
    if (a <= 0 || a >= nx) z = inset ? min(z, foot - inset) : z;
    P.push(x, y, z);
  }
  for (let k = 0; k < 2; k++) { const q = P.slice(); for (let j = 1; j < nz; j++) for (let i = side + 1; i < side + nx; i++) { const o = (j * (cols + 1) + i) * 3 + 1, w3 = (cols + 1) * 3; P[o] = max(q[o], (q[o - 3] + q[o + 3] + q[o - w3] + q[o + w3]) / 4); } }      // cloth fills the valleys
  const at = (i, j) => (j * (cols + 1) + i) * 3, put = (q, c) => { C.setHex(c); pos.push(P[q], P[q + 1], P[q + 2]); col.push(C.r, C.g, C.b); }, dark = tint(color, -0.05), pale = tint(color, 0.06), patch = [color, second, pale, dark, tint(second, -0.05)];
  const shade = (i, j) => {
    if (j < 2) return 0xf7f3ea;                                        // the sheet, folded back over the edge
    switch (kind) {
      case 'stripes': return j % 4 < 2 ? color : second;
      case 'checks': return (floor(i / 2) + floor(j / 2)) % 2 ? color : pale;
      case 'quilt': return patch[(floor(i / 3) * 7 + floor(j / 3) * 3 + floor(i / 3) * floor(j / 3)) % 5];
      case 'dots': return i % 4 === 1 && j % 4 === 3 ? second : color;
      case 'border': return i < side + 1 || i >= cols - side - 1 || j > nz - 2 || j === 2 ? second : color;
      default: return j === 2 ? pale : color;
    }
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1), s = shade(i, j); if ((i + j) % 2) for (const q of [a, c, b, b, c, d]) put(q, s); else for (const q of [a, c, d, a, d, b]) put(q, s); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, cloth()); m.castShadow = m.receiveShadow = true; m.name = 'DUVET'; m.userData.live = true; return m;
}
/** Where the cover of a bed ends. `end` is what stands at its foot (bedFor, wardBed); without it the cover hangs over the edge, clear of the mattress. */
export const footOf = ({ l, drop = 0.26, end = {} }) => ({ foot: l / 2 - (end.back ?? 0.015), drop, tuck: end.tuck ?? 0, inset: end.inset ?? 0 });
export const COVERS = ['plain', 'stripes', 'checks', 'dots', 'border', 'quilt'];
