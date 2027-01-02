// civic.js — schools, university, hospitals, institutions. Also exports the small parts kit used by work.js.
// See docs/CONTRACT.md. Main usually faces +x/+z because the default camera stands front right.
import { THREE, PAL, mat, box, cyl, cone, ball, prism, slab, disc, beam, group, at, live, pick, range, tint, bake } from '../kit.js';
import * as P from '../props.js';
import { makeDish, makeDrink } from '../food.js';

const PI = Math.PI;
export const CAM = { pos: [2.8, 3.05, 9.7], look: [0, 1.38, -0.4], fov: 26 };
/** Mark: x, z, facing, furniture pose, height. */
export const mk = (x, z, ry = 0, pose, y = 0) => ({ x, y, z, ry, ...(pose && { pose }) });
export const rot = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };
export const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i));

/** Merge glowing / transparent static meshes that share a material (bake() skips them): one draw call per material. */
export function fuse(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), by = new Map(), M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3();
  (function walk(o) {
    if (o.userData.live || !o.visible) return;
    const m = o.material;
    if (o.isMesh && m.userData.shared && !o.children.length && (m.transparent || m.emissiveIntensity || m.side !== THREE.FrontSide || m.isMeshBasicMaterial)) {
      if (!by.has(m)) by.set(m, []); by.get(m).push(o);
    }
    o.children.forEach(walk);
  })(root);
  const flat = [...by].filter(([m]) => m.isMeshBasicMaterial && !m.transparent && m.side === THREE.FrontSide);   // unlit colours share one mesh
  if (flat.length > 1) {
    const pos = [], col = [];
    for (const [m, list] of flat) { by.delete(m); for (const o of list) { const G = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = G.attributes.position; M.multiplyMatrices(inv, o.matrixWorld); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); pos.push(v.x, v.y, v.z); col.push(m.color.r, m.color.g, m.color.b); } o.removeFromParent(); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); root.add(live(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }))));
  }
  for (const [m, list] of by) {
    const pos = [], nor = [];
    for (const o of list) {
      const G = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = G.attributes.position, q = G.attributes.normal;
      M.multiplyMatrices(inv, o.matrixWorld); N.getNormalMatrix(M);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(q, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z); }
      o.removeFromParent();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    root.add(new THREE.Mesh(g, m));
  }
  return root;
}

export const put = (g, ...o) => { g.add(...o.flat(9).filter(Boolean)); return g; };
/** Collects parts and animations for one set. */
/** Picture shapes that a camera's name suggests, where the director would not guess them. */
const LENS = [['wide', /SMOKE DETECTOR|MIRROR BALL|COASTER|HELMET|AERIAL|LIGHTING|SCOREBOARD/], ['round', /FISH|SHARK|EYEPIECE|COMET|DRYER|LINT|BUCKET|METRONOME|HEADSET/], ['cctv', /SHOPLIFTER|EYE IN THE SKY|FOREMAN|QUEUE|RACK CAM|LATE FEE|PROMPTER/], ['binocular', /BALCONY|CROW|TREE HOUSE|WINDOW WASHER|CRANE/], ['peephole', /HATCH|HENHOUSE|CHANGING|CELL/], ['mirror', /RAZOR|POMADE/], ['keyhole', /VAULT|DRAWER/]];
export const lensed = cams => cams?.map(k => { const l = k.lens || LENS.find(q => q[1].test(k.name))?.[0]; return l ? { ...k, lens: l } : k; });
export function stage(ctx, ...base) {
  const g = group(...base), A = [];
  const s = { g, add: (...o) => { for (const k of o.flat(9)) if (k) g.add(k); return o[0]; }, anim: f => { A.push(f); }, end: o => (fuse(g), { group: g, indoor: true, camera: CAM, animate: (t, dt) => { for (const f of A) f(t, dt); for (const f of ctx.anims || []) f(t, dt); }, ...o, cameras: lensed(o.cameras) }) };
  return s;
}

const FONT = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101',
  I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '111101101101111', P: '110101110100100',
  Q: '111101101111001', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110', 4: '101101111001001', 5: '111100110001110',
  6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110', '+': '000010111010000', '-': '000000111000000', '=': '000111000111000', '!': '010010010000010', '?': '110001010000010',
  ':': '000010000010000', '.': '000000000000010', '/': '001001010100100', '%': '101001010100101',
};
/** Pixel lettering, centred on x, y = baseline, facing +z. h = letter height. */
export function text(str, h, color, opts) {
  const p = h / 5, pos = [], nor = [], w = (str.length * 4 - 1) * p;
  [...str].forEach((ch, i) => {
    const f = FONT[ch]; if (!f) return;
    for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) {
      if (f[r * 3 + c] !== '1') continue;
      let e = c; while (e < 2 && f[r * 3 + e + 1] === '1') e++;
      const x0 = -w / 2 + (i * 4 + c) * p, x1 = -w / 2 + (i * 4 + e + 1) * p, y0 = (4 - r) * p, y1 = y0 + p;
      pos.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y0, 0, x1, y1, 0, x0, y1, 0); for (let k = 0; k < 6; k++) nor.push(0, 0, 1); c = e;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return new THREE.Mesh(g, mat(color, opts));
}
/** Lettering on a board; y = bottom of the board. */
export function sign(str, h, color, bg, { glow = 0, frame = null, pad = 0.6 } = {}) {
  const w = (str.length * 4 - 1) * h / 5 + h * pad * 1.6, H = h * (1 + pad);
  return group(frame != null && box(w + 0.1, H + 0.1, 0.05, frame, 0, -0.05, 0), box(w, H, 0.07, bg, 0, 0, 0.01), at(text(str, h, color, { glow }), 0, h * pad / 2, 0.052));
}

/** Room with skirting, two-tone walls, wall caps and a floor pattern. */
export function shell({ w = 10.6, d = 6, h = 3.3, wall = PAL.cream, floor = PAL.oak, low = null, lowH = 1.05, cap = PAL.white, pat = 'planks', alt = null, s = 0.8, left = true, right = true } = {}) {
  const g = group(P.room({ w, d, h, wall, floor, left, right, trim: cap, planks: pat === 'planks' })), z = -d / 2;
  if (low != null) {
    g.add(box(w, lowH, 0.05, low, 0, 0, z + 0.025), box(w, 0.06, 0.09, cap, 0, lowH, z + 0.045));
    for (const k of [left && -1, right && 1]) if (k) g.add(box(0.05, lowH, d, tint(low, -0.03), k * (w / 2 - 0.025), 0, 0), box(0.09, 0.06, d, cap, k * (w / 2 - 0.045), lowH, 0));
  }
  g.add(box(w + 7, 0.1, 3.2, floor, 0, -0.1, d / 2 + 1.6));   // floor in front of the room, for cameras that look sideways
  g.add(box(w + 0.42, 0.1, 0.26, cap, 0, h, z - 0.08));
  for (const k of [left && -1, right && 1]) if (k) g.add(box(0.26, 0.1, d, cap, k * (w / 2 + 0.08), h, 0));
  if (pat === 'check') { const c = alt ?? tint(floor, -0.09); for (let i = 0; i < Math.floor(w / s + 0.01); i++) for (let j = 0; j < Math.floor(d / s + 0.01); j++) if ((i + j) % 2) g.add(slab(s, s, c, -w / 2 + (i + 0.5) * s, 0.006, z + (j + 0.5) * s)); }
  if (pat === 'tile') { const c = alt ?? tint(floor, -0.06); for (let i = 1; i < w / s; i++) g.add(slab(0.03, d, c, -w / 2 + i * s, 0.006, 0)); for (let j = 1; j < d / s; j++) g.add(slab(w, 0.03, c, 0, 0.006, z + j * s)); }
  return g;
}
/** Light from a window lying on the floor. */
export const sunPatch = (ctx, x, z, w = 1.4, d = 1.6, skew = 0.35) => rep(2, i => rot(at(slab(w * 0.46, d, ctx.night ? 0x9fb4e8 : PAL.butter, 0, 0.034, 0, { opacity: ctx.night ? 0.1 : 0.28 }), x + (i - 0.5) * w * 0.54, 0, z), 0, skew, 0));
export function clock(st, ctx, r = 0.22) {
  const dial = rot(cyl(r, r, 0.05, PAL.white, 0, 0, 0, 14), PI / 2), rim = rot(cyl(r * 1.15, r * 1.15, 0.04, PAL.ink, 0, 0, 0, 14), PI / 2);
  const hand = (len, w, a, c, z) => rot(at(group(box(w, len, 0.012, c, 0, -0.02, 0)), 0, 0, z), 0, 0, -a);
  const h = ctx.hour ?? 10, sec = live(hand(r * 0.85, 0.012, 0, PAL.coral, 0.085));
  st.anim(t => { sec.rotation.z = -Math.floor(t) * PI / 30; });
  return group(rim, dial, hand(r * 0.5, 0.035, h / 12 * PI * 2, PAL.ink, 0.06), hand(r * 0.78, 0.025, (h % 1) * PI * 2, PAL.ink, 0.07), sec);
}
/** Hanging lamp: place at y = wall height. */
export const pendant = (color = PAL.teal, drop = 0.7, r = 0.26, on = true) => group(box(0.02, drop, 0.02, PAL.char, 0, -drop, 0), cyl(r * 0.3, r, r * 0.8, color, 0, -drop - r * 0.8, 0, 9), cyl(r * 0.8, r * 0.8, 0.03, PAL.glow, 0, -drop - r * 0.8 - 0.01, 0, 9, { glow: on ? 1.1 : 0.2 }));
export const tube = (w = 1.6, on = true) => group(box(w, 0.07, 0.24, PAL.white, 0, -0.35, 0), box(w - 0.1, 0.03, 0.16, 0xfff3d6, 0, -0.38, 0, { glow: on ? 1 : 0.1 }), box(0.02, 0.35, 0.02, PAL.steel, -w * 0.35, -0.3, 0), box(0.02, 0.35, 0.02, PAL.steel, w * 0.35, -0.3, 0));
/** Beam across the room to hang lamps from. */
export const rail = (w = 10.6, z = 0, h = 3.3, color = PAL.walnut) => box(w, 0.12, 0.12, color, 0, h - 0.06, z);
export const desk = (w = 1.4, d = 0.7, color = PAL.oak, side = 1) => group(box(w, 0.06, d, color, 0, 0.7, 0), box(0.42, 0.62, d - 0.1, tint(color, -0.07), side * (w / 2 - 0.24), 0.08, 0), ...rep(3, i => box(0.36, 0.17, 0.02, tint(color, 0.02), side * (w / 2 - 0.24), 0.1 + i * 0.2, d / 2 - 0.045)), box(0.05, 0.7, d - 0.1, tint(color, -0.1), -side * (w / 2 - 0.04), 0, 0));
export const officeChair = (color = PAL.denim) => group(box(0.5, 0.08, 0.48, color, 0, 0.38, 0), box(0.46, 0.55, 0.07, color, 0, 0.52, -0.25), box(0.06, 0.2, 0.05, PAL.char, 0, 0.4, -0.25), cyl(0.03, 0.03, 0.3, PAL.steel, 0, 0.08, 0, 5), box(0.56, 0.05, 0.08, PAL.char, 0, 0.04, 0), box(0.08, 0.05, 0.56, PAL.char, 0, 0.04, 0));
export const stool = (color = PAL.oak, h = 0.46) => group(cyl(0.19, 0.19, 0.06, color, 0, h - 0.06, 0, 8), ...rep(3, i => beam([Math.cos(i * 2.1) * 0.1, h - 0.05, Math.sin(i * 2.1) * 0.1], [Math.cos(i * 2.1) * 0.19, 0, Math.sin(i * 2.1) * 0.19], 0.035, PAL.char)));
export const monitor = (c = PAL.screen, w = 0.58) => group(box(0.22, 0.02, 0.16, PAL.char), box(0.05, 0.16, 0.04, PAL.char), box(w, w * 0.62, 0.05, PAL.ink, 0, 0.13, 0), box(w - 0.06, w * 0.62 - 0.06, 0.02, c, 0, 0.16, 0.022, { glow: 0.7 }));
export const laptop = (c = PAL.screen) => group(box(0.36, 0.02, 0.25, PAL.steel), rot(at(group(box(0.36, 0.25, 0.02, PAL.steel), box(0.32, 0.2, 0.01, c, 0, 0.025, 0.01, { glow: 0.7 })), 0, 0.02, -0.12), -0.25));
export const keyboard = () => box(0.42, 0.025, 0.15, PAL.fog);
export const papers = (rng, n = 3) => group(...rep(n, i => at(box(0.21, 0.008, 0.29, i % 3 === 2 ? PAL.butter : PAL.white), range(rng, -0.1, 0.1), i * 0.008, range(rng, -0.07, 0.07), range(rng, -0.6, 0.6))));
export const cabinet = (w = 1, h = 0.9, d = 0.45, color = PAL.sage, nx = 2, ny = 1, top = null) => group(box(w, h, d, color), top != null && box(w + 0.06, 0.05, d + 0.06, top, 0, h, 0), ...rep(nx * ny, i => { const cw = w / nx, ch = (h - 0.08) / ny, x = -w / 2 + (i % nx + 0.5) * cw, y = 0.06 + (i / nx | 0) * ch; return [box(cw - 0.05, ch - 0.05, 0.02, tint(color, 0.05), x, y, d / 2 + 0.005), box(0.1, 0.025, 0.03, PAL.char, x, y + ch * 0.72, d / 2 + 0.02)]; }));
export const board = (w = 3.6, h = 1.3, color = 0x3d6152, frame = PAL.oak) => group(box(w + 0.16, h + 0.16, 0.06, frame, 0, -0.08, 0.02), box(w, h, 0.03, color, 0, 0, 0.045), box(w, 0.05, 0.12, frame, 0, -0.1, 0.09), box(0.12, 0.03, 0.04, PAL.white, w * 0.2, -0.05, 0.1), box(0.16, 0.06, 0.06, PAL.wine, w * 0.32, -0.05, 0.1));
export function poster(rng, w = 0.6, h = 0.8) {
  const c = [PAL.coral, PAL.teal, PAL.mustard, PAL.navy, PAL.sage, PAL.rose, PAL.sky, PAL.butter], a = pick(rng, c), g = group(box(w, h, 0.02, a, 0, 0, 0.02));
  const b = () => { let k; do k = pick(rng, c); while (k === a); return k; }, k = rng() * 3 | 0;
  if (k === 0) g.add(box(w * 0.7, h * 0.3, 0.02, b(), 0, h * 0.1, 0.026), rot(cyl(w * 0.22, w * 0.22, 0.02, b(), 0, h * 0.66, 0.02, 10), PI / 2));
  if (k === 1) g.add(...rep(4, i => box(w * range(rng, 0.4, 0.8), h * 0.07, 0.02, i ? PAL.cream : b(), 0, h * (0.75 - i * 0.16), 0.026)));
  if (k === 2) g.add(rot(cyl(0, w * 0.4, h * 0.5, b(), 0, h * 0.12, 0.024, 3), 0, 0, 0), box(w * 0.8, h * 0.06, 0.02, PAL.cream, 0, h * 0.82, 0.026));
  g.children.forEach(o => { if (o.geometry.type === 'CylinderGeometry' && !o.rotation.x) o.scale.z = 0.02; });
  return g;
}
export const cork = (rng, w = 1.4, h = 0.9) => group(box(w + 0.1, h + 0.1, 0.04, PAL.walnut, 0, -0.05, 0.02), box(w, h, 0.03, PAL.sand, 0, 0, 0.035), ...rep(7, i => rot(box(range(rng, 0.16, 0.26), range(rng, 0.18, 0.3), 0.012, pick(rng, [PAL.white, PAL.butter, PAL.rose, PAL.mint, PAL.sky]), -w * 0.38 + (i % 4) * w * 0.25, i > 3 ? 0.08 : h * 0.52, 0.055), 0, 0, range(rng, -0.12, 0.12))));
export const drape = (w, h, color, n = Math.max(3, Math.round(w / 0.22))) => group(...rep(n, i => box(w / n + 0.01, h, i % 2 ? 0.1 : 0.16, i % 2 ? tint(color, -0.04) : color, -w / 2 + (i + 0.5) * w / n, 0, 0)));
/** Oscilloscope trace, animated. f(phase 0..1) → -1..1 */
export function trace(st, w, h, color, f, speed = 0.5, n = 40) {
  const g = new THREE.BufferGeometry(), a = new Float32Array(n * 18), th = h * 0.06, nr = new Float32Array(n * 18); for (let i = 2; i < nr.length; i += 3) nr[i] = 1;
  const pa = new THREE.BufferAttribute(a, 3); g.setAttribute('position', pa); g.setAttribute('normal', new THREE.BufferAttribute(nr, 3));
  const m = live(new THREE.Mesh(g, mat(color, { glow: 1.2 }))); m.frustumCulled = false;
  const up = t => {
    const head = (t * speed) % 1;
    for (let i = 0, k = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n, gap = ((u0 - head + 1) % 1) < 0.08, y0 = f(u0) * h / 2, y1 = f(u1) * h / 2, q = gap ? 0 : th, x0 = (u0 - 0.5) * w, x1 = (u1 - 0.5) * w;
      for (const [x, y] of [[x0, y0 - q], [x1, y1 - q], [x1, y1 + q], [x0, y0 - q], [x1, y1 + q], [x0, y0 + q]]) { a[k++] = x; a[k++] = y; a[k++] = 0; }
    }
    pa.needsUpdate = true;
  };
  up(0); st.anim(up); return m;
}
export const ecg = u => { const p = (u * 3) % 1; return p > 0.4 && p < 0.45 ? -0.25 : p >= 0.45 && p < 0.52 ? 0.95 : p >= 0.52 && p < 0.58 ? -0.6 : p > 0.7 && p < 0.8 ? 0.2 : 0; };
/** Rising puffs. */
export function steam(st, x, y, z, { n = 3, h = 0.6, r = 0.07, color = PAL.white, opacity = 0.35 } = {}) {
  const b = rep(n, () => live(ball(r, color, x, y, z, 0, { opacity }))); st.add(b);
  st.anim(t => b.forEach((o, i) => { const u = (t * 0.35 + i / n) % 1; o.position.set(x + Math.sin(u * 5 + i * 2) * 0.05, y + u * h, z); o.scale.setScalar(r * (0.4 + Math.sin(u * PI) * 1.1)); }));
}
export const dish = (rng, tray = PAL.coral) => group(box(0.42, 0.02, 0.3, tray), cyl(0.1, 0.08, 0.03, PAL.white, -0.06, 0.02, 0, 8), ball(0.05, pick(rng, [PAL.mustard, PAL.leaf, PAL.clay]), -0.06, 0.06, 0, 0), cyl(0.035, 0.03, 0.09, pick(rng, [PAL.sky, PAL.butter, PAL.white]), 0.14, 0.02, -0.05, 6), box(0.09, 0.03, 0.09, PAL.leaf, 0.13, 0.02, 0.07));
export const benchSeat = (w, color = PAL.oak) => group(box(w, 0.06, 0.34, color, 0, 0.4, 0), ...[-1, 1].map(s => box(0.07, 0.4, 0.28, PAL.steel, s * (w / 2 - 0.25), 0, 0)));
export function vending(rng, color = PAL.coral) {
  const c = [PAL.mustard, PAL.teal, PAL.rose, PAL.leaf, PAL.cream];
  return group(box(0.95, 1.9, 0.7, color), box(0.6, 1.2, 0.03, 0xfff0d0, -0.1, 0.55, 0.35, { glow: 0.6 }), ...rep(16, i => box(0.1, 0.17, 0.05, pick(rng, c), -0.32 + (i % 4) * 0.145, 0.6 + (i / 4 | 0) * 0.29, 0.38)), box(0.14, 0.3, 0.03, PAL.ink, 0.34, 1.1, 0.36), box(0.6, 0.16, 0.03, PAL.ink, -0.1, 0.2, 0.36));
}
export const ropePost = () => group(cyl(0.14, 0.16, 0.04, PAL.mustard, 0, 0, 0, 8), cyl(0.025, 0.025, 0.9, PAL.mustard, 0, 0, 0, 6), ball(0.05, PAL.mustard, 0, 0.92, 0, 0));
export const rope = (a, b, color = PAL.wine) => { const m = [(a[0] + b[0]) / 2, 0.6, (a[1] + b[1]) / 2]; return group(beam([a[0], 0.82, a[1]], m, 0.04, color), beam(m, [b[0], 0.82, b[1]], 0.04, color)); };
export const flag = (st, color, w = 0.9, h = 0.5) => { const n = 4, k = rep(n, i => live(box(w / n, h, 0.02, i % 2 ? tint(color, 0.04) : color, 0, 0, 0))); st.anim(t => k.forEach((o, i) => { o.position.set((i + 0.5) * w / n, Math.sin(t * 3 - i) * 0.025 * i, Math.sin(t * 3 - i * 0.9) * 0.05 * (i + 0.5)); })); return group(...k); };
export const bouquet = (rng, n = 7) => group(cone(0.08, 0.2, PAL.leaf, 0, 0, 0, 5), ...rep(n, i => ball(0.05, pick(rng, [PAL.rose, PAL.coral, PAL.butter, PAL.white, PAL.lilac]), Math.cos(i * 2.4) * 0.09, 0.2 + (i % 3) * 0.035, Math.sin(i * 2.4) * 0.09, 0)));
export const vase = rng => group(cyl(0.05, 0.07, 0.16, PAL.teal, 0, 0, 0, 7), at(bouquet(rng), 0, 0.1, 0));
export function balloons(st, rng, n = 5) {
  const g = live(group(...rep(n, i => { const x = Math.cos(i * 2.4) * 0.2, z = Math.sin(i * 2.4) * 0.15, y = 1.6 + (i % 3) * 0.24; return group(ball(0.15, pick(rng, [PAL.coral, PAL.butter, PAL.mint, PAL.rose, PAL.sky]), x, y, z), beam([0, 0, 0], [x, y - 0.14, z], 0.01, PAL.white)); })));
  st.anim(t => { g.rotation.z = Math.sin(t * 0.8) * 0.04; }); return g;
}
/** Books filling a wall: chunky blocks rather than single volumes. */
export function bookWall(rng, w, h, rows, color = PAL.walnut, d = 0.34) {
  const g = group(box(w, h, 0.04, tint(color, -0.1), 0, 0, -d / 2)), bays = Math.max(1, Math.round(w / 1.4)), rh = h / rows, c = [PAL.coral, PAL.teal, PAL.mustard, PAL.navy, PAL.moss, PAL.cream, PAL.wine, PAL.rust, PAL.denim];
  for (let r = 0; r <= rows; r++) g.add(box(w + 0.06, 0.05, d, color, 0, r * rh - (r ? 0.05 : 0), 0));
  for (let b = 0; b <= bays; b++) g.add(box(0.07, h, d + 0.02, color, -w / 2 + b * w / bays, 0, 0));
  for (let r = 0; r < rows; r++) for (let b = 0; b < bays; b++) for (let x = 0.06; x < w / bays - 0.2;) { const t = range(rng, 0.09, 0.24); if (rng() < 0.88) g.add(box(t - 0.012, rh * range(rng, 0.58, 0.82), d * 0.7, pick(rng, c), -w / 2 + b * w / bays + x + t / 2, r * rh + (r ? 0 : 0.05), 0)); x += t; }
  return g;
}

// ── outdoors ──────────────────────────────────────────────────────────────
const _ca = new THREE.Color(), _cb = new THREE.Color();
export const mixc = (a, b, t) => _ca.set(a).lerp(_cb.set(b), Math.min(1, Math.max(0, t))).getHex();
const climeId = ctx => ctx.climate?.id ?? ctx.climate;
export const hot = ctx => ['tropical', 'desert'].includes(climeId(ctx));
/** Snow on the ground: the real depth when known, else a guess from the season. */
export const snowy = ctx => ctx.weather === 'snow' || (ctx.snowDepth != null ? ctx.snowDepth > 1 : ctx.season === 0 && ctx.weather !== 'rain' && !hot(ctx) && climeId(ctx) !== 'mediterranean');
export const phaseOr = ctx => ctx.phase?.leaves != null ? ctx.phase : { blossom: +(ctx.season === 1) * 0.35, autumn: +(ctx.season === 3), bare: +(ctx.season === 0), heat: +(ctx.season === 2) };
export function grassOf(ctx) {
  if (snowy(ctx)) return 0xe3e9ea; const p = phaseOr(ctx), id = climeId(ctx);
  if (id === 'desert') return 0xd6bd8b; if (id === 'tropical') return 0x79a850;
  return mixc(mixc(mixc(ctx.season === 1 ? 0x8bb064 : 0x93a95a, 0xbdae6c, id === 'mediterranean' ? p.heat * 0.8 : 0), 0xa8985a, p.autumn), 0x9aa070, p.bare);
}
export function leafOf(ctx, rng) {
  const p = phaseOr(ctx), u = rng(), v = rng(); if (climeId(ctx) === 'tropical') return u < 0.5 ? 0x5f9a50 : 0x74a84e;
  return u < (p.blossom || 0) ? pick(() => v, [0xe9b3b8, 0xf2cdd0]) : u < p.autumn ? pick(() => v, [PAL.mustard, PAL.coral, PAL.rust, PAL.honey]) : pick(() => v, ctx.season === 1 ? [0x86b368, 0x9cc07a] : [PAL.leaf, PAL.moss, 0x6fa05c]);
}
/** Tree for the season; bare with a snow cap in winter. */
export function sTree(ctx, rng, h = 3.4) {
  if (hot(ctx)) return palm(rng, h * 1.05);
  if (phaseOr(ctx).bare < 0.6) return P.tree({ h, rng, leaf: leafOf(ctx, rng) });
  const g = group(cyl(0.05, 0.15, h * 0.6, PAL.bark, 0, 0, 0, 6));
  for (let i = 0; i < 6; i++) { const a = i * 2.4 + rng(), y = h * (0.35 + i * 0.05), l = h * range(rng, 0.25, 0.36), p = [Math.cos(a) * l * 0.7, y + l * 0.8, Math.sin(a) * l * 0.7]; g.add(beam([0, y, 0], p, 0.05, PAL.bark), beam([p[0] * 0.5, y + l * 0.4, p[2] * 0.5], [p[0] * 0.8, y + l * 0.95, p[2] * 0.2], 0.03, PAL.bark)); }
  return g;
}
export function outdoors(ctx, { ground = grassOf(ctx), hills = true, w = 64, z0 = 12, z1 = -30, clouds = true } = {}) {
  const { rng } = ctx, g = group(box(w, 0.3, z0 - z1, ground, 0, -0.3, (z0 + z1) / 2));
  if (hills) for (let i = 0; i < 7; i++) { const b = ball(1, tint(snowy(ctx) ? 0xcfdadd : PAL.sage, range(rng, -0.06, 0.04)), -24 + i * 8 + range(rng, -2, 2), -0.8, -24 + range(rng, -2, 2), 1); b.scale.set(range(rng, 6, 9), range(rng, 2.8, 5), 4); g.add(b); }
  g.add(wetGround(ctx));
  if (clouds && ctx.weather !== 'fog') for (let i = 0; i < 3; i++) g.add(at(P.cloud({ s: range(rng, 1.2, 2), color: ctx.night ? 0x4a567c : PAL.white }), -11 + i * 9 + range(rng, -2, 2), range(rng, 6.5, 8.5), -20));
  return g;
}
export const tufts = (ctx, n, x0, x1, z0, z1) => rep(n, () => { const x = range(ctx.rng, x0, x1), z = range(ctx.rng, z0, z1), k = ctx.season === 1 && ctx.rng() < 0.5; return k ? ball(0.07, pick(ctx.rng, [PAL.butter, PAL.rose, PAL.white]), x, 0.08, z, 0) : cone(0.09, 0.2, tint(grassOf(ctx), -0.06), x, 0, z, 4); });
export const fence = (n, color = PAL.white, step = 0.42) => group(box(n * step, 0.07, 0.04, color, 0, 0.3, 0), box(n * step, 0.07, 0.04, color, 0, 0.7, 0), ...rep(n, i => box(0.12, 0.95, 0.05, color, (i - (n - 1) / 2) * step, 0, 0.03)));
/** City silhouettes seen through a window or behind a lot. */
export function skyline(ctx, { w = 12, n = 9, h = [2, 5], color = PAL.lilac, z = 0 } = {}) {
  const { rng } = ctx, base = ctx.night ? 0x35406a : ctx.dusk ? 0xc98f86 : color, g = group();
  for (let i = 0; i < n; i++) {
    const bw = w / n * range(rng, 0.75, 1.15), bh = range(rng, ...h), x = -w / 2 + (i + 0.5) * w / n; g.add(box(bw, bh, 0.5, tint(base, range(rng, -0.05, 0.05)), x, 0, z + (i % 2) * -0.6));
    for (let k = 0; k < bh * 2.2; k++) g.add(box(0.12, 0.17, 0.02, ctx.night ? PAL.glow : tint(base, 0.09), x + (rng() - 0.5) * bw * 0.7, range(rng, 0.2, bh - 0.3), z + (i % 2) * -0.6 + 0.26, ctx.night ? { glow: 1 } : undefined));
  }
  return g;
}

// ── places, climate and meals (shared by all town sets) ───────────────────
/** Which floor plan this venue has. Call it FIRST: ctx.rng is seeded per venue, so a place keeps its plan. */
export const layout = (ctx, n) => ctx.rng() * n | 0;
/** 0 shabby … 1 fancy. */
export const styleOf = ctx => ctx.place?.style ?? (ctx.state?.wealthLevel ?? 50) / 100;
/** The venue's own name in letters the pixel font has. */
export function nameOf(ctx, fallback, max = 16) {
  const s = (ctx.place?.name || fallback).normalize('NFD').replace(/&/g, '+').toUpperCase().replace(/[^A-Z0-9+ .!-]/g, '').trim();
  if (s.length <= max) return s; const w = s.split(' '); while (w.length > 1 && w.join(' ').length > max) w.pop(); return w.join(' ').slice(0, max);
}
/** Name board, never wider than maxW. */
export function nameSign(ctx, fallback, maxW, h, color, bg, opts) { const s = nameOf(ctx, fallback), H = Math.min(h, maxW / ((s.length * 4 - 1) / 5 + 1)); return sign(s, H, color, bg, opts); }
/** Unlit colour for the time of day, faded into the sky by f. */
export const air = (ctx, c, f = 0) => mixc(ctx.night ? mixc(c, 0x0e1630, 0.74) : ctx.dusk ? mixc(c, 0xa8505a, 0.32) : c, ctx.skyColor ?? PAL.sky, f);
/** Falling rain or snow behind glass: one mesh that repeats every p metres. */
export function precip(ctx, w, h) {
  const rain = ctx.weather === 'rain', p = 0.36; if (!rain && ctx.weather !== 'snow') return null;
  const g = group(), n = Math.round(w / (rain ? 0.09 : 0.13)), c = air(ctx, rain ? 0xdcebf2 : 0xffffff, rain ? 0.35 : 0.05);
  for (let i = 0; i < n; i++) { const x = -w / 2 + 0.05 + (i + 0.5) * (w - 0.1) / n, y0 = (i * 0.618 % 1) * p; for (let y = y0; y < h - p - 0.17; y += p) g.add(rain ? box(0.008, 0.16, 0.004, c, x, y, 0) : box(0.028, 0.028, 0.004, c, x, y, 0)); }
  const m = live(oneMesh(g, c, { basic: true })), v = rain ? 2.6 : 0.32;
  (ctx.anims ||= []).push(t => { m.position.y = p - (t * v) % p; }); return m;
}
/** What is outside: a flat town or green view, seasonal, with weather. y = bottom of the glass. */
export function outlook(ctx, w, h, view = 'town') {
  const { rng } = ctx, g = group(), B = { basic: true }, snow = snowy(ctx), lit = ctx.night || ctx.dusk, fog = ctx.weather === 'fog' ? 0.45 : 0, a = (c, f = 0) => air(ctx, c, Math.min(0.92, f + fog)), put = (bw, bh, c, x, y, z) => { const l = Math.max(-w / 2, x - bw / 2), r = Math.min(w / 2, x + bw / 2); if (r - l > 0.03) g.add(box(r - l, Math.min(bh, h - y), 0.004, c, (l + r) / 2, y, z, B)); };
  const n = Math.max(3, Math.round(w / 0.42)), wall = [0xc9a58a, 0xb8927e, 0xd8c3a0, 0x9fa7ad];
  for (let i = 0; i < n; i++) put(w / n * 1.05, h * range(rng, 0.3, 0.55), a(view === 'town' ? 0x93a7b5 : 0x9db4a6, 0.55), -w / 2 + (i + 0.5) * w / n, 0, 0.001);
  if (view === 'town') for (let i = 0, m = Math.max(2, Math.round(w / 0.75)); i < m; i++) {
    const bw = w / m, bh = h * range(rng, 0.24, 0.46), x = -w / 2 + (i + 0.5) * bw, c = a(pick(rng, wall), 0.18); put(bw * 0.96, bh, c, x, 0, 0.005); put(bw * 1.0, h * 0.035, a(snow ? PAL.snow : PAL.brick, 0.15), x, bh, 0.006);
    for (const s of [-0.26, 0.2]) for (let y = h * 0.14; y < bh - h * 0.07; y += h * 0.13) put(bw * 0.17, h * 0.07, lit && rng() < 0.6 ? 0xffd591 : a(0x53687a, 0.2), x + s * bw, y, 0.009);
  }
  put(w, h * 0.09, a(snow ? PAL.snow : view === 'town' ? 0x8d8b86 : grassOf(ctx), 0.1), 0, 0, 0.012);
  const ph = phaseOr(ctx), crown = leafOf(ctx, rng), tx = w * range(rng, -0.36, 0.36), th = h * range(rng, 0.44, 0.62), r = Math.min(0.32, w * 0.16);
  put(0.05, th, a(PAL.bark, 0.1), tx, 0, 0.014);
  if (ph.bare > 0.6 && !hot(ctx)) for (const s of [-1, 1]) for (const k of [0.55, 0.78]) put(r * 0.9 * (1.3 - k), 0.025, a(PAL.bark, 0.1), tx + s * r * 0.3, th * k, 0.015);
  else for (const [dx, dy, k] of [[0, 0, 1], [-0.55, -0.35, 0.75], [0.5, -0.25, 0.8]]) put(r * 1.5 * k, r * 1.1 * k, a(tint(crown, dx * 0.05), 0.05), tx + dx * r, th * 0.75 + dy * r, 0.016 + k * 0.001);
  if (snow) put(w, 0.05, a(0xffffff), 0, 0, 0.02);
  const fall = precip(ctx, w, h); if (fall) g.add(at(group(fall), 0, 0, 0.022));
  return g;
}
/** Window with the season and the weather behind it. Same options as P.windowPane, plus view: town | green. */
export function pane(ctx, { view = 'town', ...o } = {}) { const { w = 1.5, h = 1.3 } = o; return group(P.windowPane({ sky: ctx.skyColor, night: ctx.night, ...o }), at(outlook(ctx, w, h, view), 0, 0, 0.071)); }
/** Shop front: a wide window with mullions, standing on y. */
export function shopWindow(ctx, w, h, { frame = PAL.walnut, bars = Math.max(2, Math.round(w / 1.2)), view = 'town' } = {}) {
  return group(box(w, h, 0.05, ctx.skyColor ?? PAL.sky, 0, 0, 0.03, { basic: true }), at(outlook(ctx, w, h, view), 0, 0, 0.056), rep(bars + 1, i => box(0.08, h + 0.08, 0.1, frame, (i / bars - 0.5) * w, 0, 0.07)), box(w + 0.1, 0.1, 0.12, frame, 0, h, 0.07), box(w + 0.1, 0.05, 0.08, frame, 0, h * 0.74, 0.07), box(w + 0.24, 0.08, 0.24, frame, 0, -0.08, 0.12));
}
/** The meal in front of somebody: base at (x, y, z), the eater on the -z side when ry = 0. alt = what lies there on other days. */
export function serve(ctx, x, y, z, ry = 0, alt = null) {
  const m = ctx.meal; if (!m) return alt && at(group(alt), x, y, z, ry);
  const sip = m.meal === 'drink' || ['mug', 'glass'].includes(m.look?.vessel);
  return at(group(!sip && makeDish(m), (sip || m.drink) && at(makeDrink(m), sip ? 0 : -0.24, 0, sip ? 0 : 0.08)), x, y, z, ry);
}
export const group2 = o => o || group();
/** The same, measured from the eater's mark. */
export const serveAt = (ctx, m, y = 0.75, d = 0.56, alt = null) => serve(ctx, m.x + Math.sin(m.ry) * d, y, m.z + Math.cos(m.ry) * d, m.ry, alt);

export const counter = (w, { c = PAL.teal, top = PAL.oak, h = 1, d = 0.65 } = {}) => { const n = Math.max(2, Math.round(w / 0.65)); return group(box(w, h - 0.07, d, c), box(w + 0.12, 0.07, d + 0.14, top, 0, h - 0.07, 0), box(w + 0.02, 0.1, d + 0.03, PAL.char), rep(n, i => box(w / n - 0.09, h - 0.34, 0.025, tint(c, 0.05), -w / 2 + (i + 0.5) * w / n, 0.16, d / 2 + 0.008))); };
/** Cash register; the screen looks at -z, where the clerk stands. */
export const till = () => group(box(0.42, 0.13, 0.38, PAL.char), rot(at(group(box(0.36, 0.25, 0.04, PAL.ink), box(0.31, 0.2, 0.01, PAL.screen, 0, 0.025, -0.025, { glow: 0.7 })), 0, 0.14, 0.04), 0.25), box(0.12, 0.16, 0.02, PAL.fog, 0.1, 0.13, 0.17));
const WARES = [[PAL.coral, PAL.butter, PAL.wine], [PAL.teal, PAL.sky, PAL.white], [PAL.mustard, PAL.clay, PAL.cream], [PAL.leaf, PAL.mint, PAL.butter], [PAL.lilac, PAL.rose, PAL.white], [PAL.denim, PAL.cream, PAL.coral]];
/** Shelf full of goods. */
export function wares(rng, w, h, rows, { d = 0.38, color = PAL.walnut, cols = WARES, fill = 0.88, base = 0.1, lo = 0.12, hi = 0.24, back = true } = {}) {
  const g = group(back && box(w, h, 0.04, tint(color, -0.08), 0, 0, -d / 2), [-1, 1].map(s => box(0.06, h, d, color, s * w / 2, 0, 0))), H = (h - base) / rows;
  for (let r = 0; r < rows; r++) { const y = base + r * H, p = pick(rng, cols); g.add(box(w, 0.045, d, color, 0, y, 0)); for (let x = -w / 2 + 0.07; x < w / 2 - lo;) { const t = Math.min(range(rng, lo, hi), w / 2 - 0.05 - x), c = pick(rng, p), bh = (H - 0.1) * range(rng, 0.5, 0.92); if (rng() < fill) g.add(rng() < 0.3 && t < 0.2 ? cyl(t * 0.42, t * 0.45, bh, c, x + t / 2, y + 0.045, 0.03, 6) : box(t - 0.02, bh, d * 0.62, c, x + t / 2, y + 0.045, 0.03)); x += t; } }
  return g;
}
/** Striped awning, hanging out towards +z from y. */
export const awning = (w, a, b, d = 0.8) => { const n = Math.max(3, Math.round(w / 0.4) | 1); return group(rep(n, i => [rot(box(w / n, 0.05, d, i % 2 ? b : a, -w / 2 + (i + 0.5) * w / n, -0.18, d / 2 - 0.02), 0.42), box(w / n, 0.16, 0.03, i % 2 ? b : a, -w / 2 + (i + 0.5) * w / n, -0.47, d * 0.94)])); };
/** Glass display case, 1.15 high, goods made by item(i, shelf). */
export const showcase = (w, item, { c = PAL.oak, h = 1.15, d = 0.7, n = Math.round(w / 0.24) } = {}) => group(box(w, 0.42, d, c), box(w + 0.04, 0.05, d + 0.04, tint(c, -0.1), 0, 0.42, 0), [0.47, 0.8].map((y, r) => [r > 0 && box(w - 0.06, 0.02, d * 0.7, PAL.white, 0, y - 0.02, -0.06), rep(n, i => { const o = item(i, r); return o && at(group(o), -w / 2 + (i + 0.5) * w / n, y, r ? -0.05 : 0.08); })]), box(w, h - 0.47, 0.02, 0xe4f2f2, 0, 0.47, d / 2 - 0.02, { opacity: 0.18 }), box(w + 0.04, 0.04, d + 0.02, tint(c, 0.06), 0, h, 0), [-1, 1].map(s => box(0.03, h - 0.45, d, PAL.steel, s * w / 2, 0.45, 0)));
/** Row of houses with shops, for squares and markets. Fronts at z, facing +z. */
export function facades(ctx, { x0 = -13, x1 = 13, z = -7, shops = true, h = [3.6, 5.6] } = {}) {
  const { rng } = ctx, g = group(), snow = snowy(ctx), lit = ctx.night || ctx.dusk, cs = hot(ctx) ? [0xf0e3cc, 0xe8cfa8, 0xf2ddc0, 0xd9a987] : [0xd9b48f, 0xc98f74, 0xe3cfa8, 0xa9b3a0, 0xb9c4cc, 0xd8a79a];
  for (let x = x0; x < x1 - 1;) {
    const w = range(rng, 2.6, 3.8), H = range(rng, ...h), c = pick(rng, cs), cx = x + w / 2, a = pick(rng, [PAL.coral, PAL.teal, PAL.mustard, PAL.pine, PAL.wine]);
    g.add(box(w, H, 2.4, c, cx, 0, z - 1.2)); if (hot(ctx)) g.add(box(w + 0.1, 0.25, 2.5, tint(c, -0.06), cx, H, z - 1.2)); else g.add(prism(w + 0.2, 1.3, 2.9, snow ? 0xe6ecee : pick(rng, [PAL.brick, PAL.navy, PAL.rust]), cx, H, z - 1.2), box(0.35, 0.9, 0.35, tint(c, -0.12), cx + w * 0.28, H + 0.6, z - 1.3));
    for (let y = shops ? 2.5 : 0.8; y < H - 0.9; y += 1.35) for (const k of [-0.27, 0.27]) { const on = lit && rng() < 0.55; g.add(box(0.72, 0.95, 0.05, PAL.white, cx + k * w, y, z + 0.01), box(0.58, 0.8, 0.05, on ? PAL.glow : 0x5b7486, cx + k * w, y + 0.07, z + 0.03, on ? { glow: 0.9 } : undefined)); if (snow) g.add(box(0.8, 0.06, 0.14, PAL.snow, cx + k * w, y - 0.03, z + 0.08)); }
    if (shops) g.add(box(w * 0.56, 1.35, 0.06, lit ? PAL.glow : 0x86a5ad, cx - w * 0.16, 0.45, z + 0.02, lit ? { glow: 0.35 } : undefined), box(0.75, 1.9, 0.06, a, cx + w * 0.31, 0, z + 0.02), at(awning(w * 0.62, a, PAL.cream, 0.7), cx - w * 0.16, 2.3, z));
    x += w;
  }
  return g;
}
export const palm = (rng, h = 4) => { const k = range(rng, -0.3, 0.3), g = group(rep(4, i => beam([k * i * i * 0.06, i * h / 4, 0], [k * (i + 1) ** 2 * 0.06, (i + 1) * h / 4 + 0.03, 0], 0.17 - i * 0.02, i % 2 ? 0x9a7b56 : 0x8a6c4a))), tx = k * 16 * 0.06; rep(8, i => { const a = i * 0.785, q = [tx + Math.cos(a) * 0.75, h + 0.28, Math.sin(a) * 0.75]; g.add(beam([tx, h, 0], q, 0.11, 0x6f9a4e), beam(q, [tx + Math.cos(a) * 1.4, h - 0.25, Math.sin(a) * 1.4], 0.09, 0x5f8a46)); }); return g; };
/** Puddles after rain, drifts after snow. */
function wetGround(ctx) {
  const wet = ctx.wet ?? +(ctx.weather === 'rain'), g = group();
  if (wet > 0.35 && !snowy(ctx)) for (let i = 0; i < 7; i++) { const d = disc(range(ctx.rng, 0.35, 0.9), air(ctx, 0xb4ccd6, 0.3), range(ctx.rng, -7, 7), 0.046, range(ctx.rng, 1.6, 5), 9, { opacity: 0.5 }); d.scale.z *= 0.45; g.add(d); }
  if ((ctx.snowDepth ?? 0) > 12) for (let i = 0; i < 9; i++) { const b = ball(1, PAL.snow, -9 + i * 2.3 + ctx.rng(), -0.1, range(ctx.rng, -6, -4.6), 0); b.scale.set(range(ctx.rng, 0.8, 1.5), range(ctx.rng, 0.3, 0.6), 0.6); g.add(b); }
  return g;
}

// ── hospital ──────────────────────────────────────────────────────────────
/** Mattress top y = 0.72. Head at -z. */
export function wardBed({ blanket = PAL.mint, l = 2.1 } = {}) {
  const g = group(box(0.98, 0.1, l, PAL.fog, 0, 0.42, 0), box(0.94, 0.2, l - 0.08, PAL.white, 0, 0.52, 0), box(1, 0.5, 0.06, PAL.steel, 0, 0.5, -l / 2), box(1, 0.36, 0.06, PAL.steel, 0, 0.5, l / 2), box(0.62, 0.13, 0.38, PAL.white, 0, 0.72, -l / 2 + 0.28));
  const made = live(group(box(1, 0.09, 0.62, blanket, 0, 0.66, l / 2 - 0.42))); g.add(made, box(0.5, 0.3, 1.2, PAL.steel, 0, 0.12, 0));
  for (const x of [-1, 1]) { g.add(box(0.03, 0.03, 0.9, PAL.steel, x * 0.52, 0.95, -0.25), ...[-0.65, -0.25, 0.15].map(z => box(0.03, 0.4, 0.03, PAL.steel, x * 0.52, 0.56, z))); for (const z of [-0.8, 0.8]) g.add(rot(cyl(0.08, 0.08, 0.06, PAL.ink, x * 0.42 + 0.03, 0.08, z, 8), 0, 0, PI / 2)); }
  g.userData.bed = { w: 0.84, l, y: 0.725, drop: 0.13, end: { back: 0.037, tuck: 0.1 }, color: blanket, second: PAL.white, ward: true, made };
  return g;
}
export const LIE = 0.74;
const ivStand = () => group(cyl(0.02, 0.02, 1.9, PAL.steel, 0, 0, 0, 5), box(0.5, 0.04, 0.05, PAL.steel), box(0.05, 0.04, 0.5, PAL.steel), box(0.34, 0.02, 0.02, PAL.steel, 0, 1.88, 0), box(0.16, 0.28, 0.06, 0xd8eef2, 0.14, 1.56, 0, { opacity: 0.75 }), box(0.14, 0.13, 0.05, PAL.sky, 0.14, 1.57, 0), beam([0.14, 1.56, 0], [0.05, 0.9, 0.05], 0.012, PAL.white));
function heartMonitor(st, w = 0.8) {
  const h = w * 0.68;
  return group(cyl(0.025, 0.025, 1.3, PAL.steel, 0, 0, 0, 5), box(0.5, 0.05, 0.06, PAL.steel), box(0.06, 0.05, 0.5, PAL.steel), box(w, h, 0.22, PAL.fog, 0, 1.25, 0), box(w - 0.1, h - 0.1, 0.02, 0x14262b, 0, 1.3, 0.11),
    at(trace(st, w - 0.16, h * 0.34, 0x7dffa8, ecg, 0.4), 0, 1.25 + h * 0.7, 0.125), at(trace(st, w - 0.16, h * 0.16, PAL.butter, u => Math.sin(u * 19), 0.4, 26), 0, 1.25 + h * 0.36, 0.125), at(text('72', h * 0.13, 0x7dffa8, { glow: 1 }), w * 0.33, 1.25 + h * 0.13, 0.125));
}
const redCross = (s = 0.5, c = PAL.coral, glow = 0) => group(box(s, s / 3, 0.04, c, 0, s / 3, 0, { glow }), box(s / 3, s, 0.041, c, 0, 0, 0, { glow }));
const swingDoors = (c = PAL.mint) => group(box(2.1, 2.35, 0.06, PAL.white, 0, 0, 0.02), ...[-1, 1].map(s => [box(0.92, 2.2, 0.05, c, s * 0.48, 0, 0.05), box(0.34, 0.5, 0.03, PAL.screen, s * 0.42, 1.3, 0.07, { glow: 0.4 }), box(0.92, 0.3, 0.02, PAL.steel, s * 0.48, 0.05, 0.08)]));

const schoolDesk = (rng, c = PAL.oak) => group(box(0.95, 0.05, 0.55, c, 0, 0.68, 0), box(0.85, 0.12, 0.45, tint(c, -0.1), 0, 0.57, 0), ...[-1, 1].map(s => [box(0.05, 0.6, 0.05, PAL.steel, s * 0.4, 0, -0.2), box(0.05, 0.6, 0.05, PAL.steel, s * 0.4, 0, 0.2)]), at(box(0.24, 0.02, 0.3, pick(rng, [PAL.white, PAL.coral, PAL.sky, PAL.butter])), range(rng, -0.2, 0.2), 0.73, 0.02, range(rng, -0.3, 0.3)), rng() < 0.6 && at(box(0.16, 0.03, 0.03, PAL.mustard), 0.32, 0.73, 0.05, 0.6), rng() < 0.3 && ball(0.05, PAL.coral, -0.34, 0.78, -0.1, 0));
const globe = () => group(cyl(0.1, 0.12, 0.03, PAL.walnut, 0, 0, 0, 8), cyl(0.015, 0.015, 0.12, PAL.mustard, 0, 0.02, 0, 5), ball(0.17, PAL.sky, 0, 0.3, 0, 1), ball(0.1, PAL.leaf, 0.08, 0.34, 0.07, 0), ball(0.09, PAL.leaf, -0.07, 0.25, 0.09, 0));
const backpack = c => group(box(0.3, 0.4, 0.18, c), box(0.22, 0.18, 0.08, tint(c, -0.07), 0, 0.05, 0.12), box(0.24, 0.05, 0.14, tint(c, 0.06), 0, 0.38, 0));
const arc = (r, t, color, seg = 10, a = PI) => new THREE.Mesh(new THREE.TorusGeometry(r, t, 4, seg, a), mat(color));
const rainbow = (r = 1) => group(...[PAL.coral, PAL.butter, PAL.sage, PAL.sky, PAL.lilac].map((c, i) => { const o = arc(r - i * r * 0.13, r * 0.065, c, 12); o.scale.z = 0.3; return o; }));
/** Triangle standing upright, facing +z. */
export const tri = (w, h, d, c, x = 0, y = 0, z = 0) => rot(prism(d, h, w, c, x, y, z), 0, PI / 2);
export const bunting = (rng, a, b, n = 9, sag = 0.3) => { const q = i => { const u = i / n; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - Math.sin(u * PI) * sag, a[2] + (b[2] - a[2]) * u]; }; return group(...rep(n, i => { const p = q(i), r = q(i + 1), c = pick(rng, [PAL.coral, PAL.butter, PAL.teal, PAL.rose, PAL.mint]), f = tri(0.2, 0.24, 0.02, c), o = group(f); f.rotation.z = PI; o.position.set((p[0] + r[0]) / 2, (p[1] + r[1]) / 2, (p[2] + r[2]) / 2); return [beam(p, r, 0.015, PAL.white), o]; })); };
const blocks = (rng, n = 6) => group(...rep(n, i => at(box(0.2, 0.2, 0.2, pick(rng, [PAL.coral, PAL.butter, PAL.teal, PAL.sage, PAL.rose])), i < 3 ? (i - 1) * 0.23 : i < 5 ? (i - 3.5) * 0.23 : 0, i < 3 ? 0 : i < 5 ? 0.2 : 0.4, 0, range(rng, -0.2, 0.2))));

function classroom(ctx) {
  const { rng, night, skyColor } = ctx, age = ctx.state?.age ?? 9, tiny = age < 6.5, big = age >= 12;
  const wall = pick(rng, big ? [0xd9dccb, 0xdcd3c0, 0xcdd6d6] : [0xf4dfb8, 0xf0d3bd, 0xd5e4cf]), low = pick(rng, big ? [PAL.teal, PAL.sage, PAL.plum] : [PAL.coral, PAL.sage, PAL.teal]);
  const st = stage(ctx, shell({ wall, low, floor: tiny ? 0xc99c6b : PAL.honey, cap: PAL.white })), z = -2.98;
  st.add(at(board(4.2, 1.35), 1.7, 1.28, z), sunPatch(ctx, -3.6, -1.2));
  if (tiny) st.add(at(text('ABC', 0.42, PAL.white), 0.7, 1.95, z + 0.07), at(text('1 2 3', 0.3, PAL.butter), 2.7, 2.1, z + 0.07), rot(at(rainbow(0.42), 2.6, 1.42, z + 0.07)));
  else if (!big) st.add(at(text(pick(rng, ['7+5=12', '3+4=7', '9-6=3', '8+8=16']), 0.36, PAL.white), 1.1, 2.0, z + 0.07), at(text(pick(rng, ['CAT DOG', 'SUN MOON', 'HELLO']), 0.22, PAL.butter), 1, 1.5, z + 0.07), tri(0.6, 0.5, 0.02, PAL.rose, 3, 1.55, z + 0.07));
  else st.add(at(text(pick(rng, ['E=MC2', 'A2+B2=C2', 'H2O+CO2']), 0.34, PAL.white), 1.1, 2.08, z + 0.07), at(text(pick(rng, [(ctx.weekday === 4 ? 'TEST TODAY' : 'TEST FRIDAY'), 'ESSAY: 1984', 'CHAPTER 12']), 0.19, PAL.butter), 1.1, 1.55, z + 0.07), beam([2.7, 1.45, z + 0.07], [3.5, 1.45, z + 0.07], 0.025, PAL.white), beam([2.7, 1.45, z + 0.07], [2.7, 2.3, z + 0.07], 0.025, PAL.white), beam([2.7, 1.5, z + 0.07], [3.4, 2.2, z + 0.07], 0.025, PAL.rose));
  if (!big) st.add(...[...'ABCDEFGHIJKLM'].map((c, i) => group(at(box(0.3, 0.3, 0.02, [PAL.coral, PAL.butter, PAL.teal, PAL.rose, PAL.sage][i % 5]), -0.35 + i * 0.34, 2.86, z + 0.02), at(text(c, 0.18, PAL.white), -0.35 + i * 0.34, 2.92, z + 0.035))));
  else st.add(at(sign('SILENCE', 0.15, PAL.white, PAL.plum), 4.4, 2.86, z), at(P.painting({ w: 1, h: 0.6, a: PAL.sky, b: PAL.leaf }), -1.05, 1.6, z));
  st.add(at(pane(ctx, { sky: skyColor, night, w: 1.6, h: 1.35 }), -3.5, 1.3, z), at(pane(ctx, { sky: skyColor, night, w: 1.6, h: 1.35 }), -5.28, 1.3, -0.6, PI / 2), at(pane(ctx, { sky: skyColor, night, w: 1.6, h: 1.35 }), -5.28, 1.3, 1.6, PI / 2), at(clock(st, ctx), -1.2, 2.8, z));
  // teacher's corner
  st.add(at(desk(1.5, 0.75, PAL.walnut), 4.1, 0, -0.5, -PI / 2), at(globe(), 4.15, 0.76, -1), at(P.bookStack(rng, 4), 4.1, 0.76, 0), ball(0.06, PAL.coral, 3.9, 0.82, -0.4, 0), at(P.chair({ color: PAL.wine }), 4.85, 0, -0.5, -PI / 2), at(P.plant({ h: 1.1 }), 4.8, 0, -2.5));
  st.add(at(P.shelf({ rng, w: 1.5, h: 0.95, rows: 2, color: tiny ? PAL.cream : PAL.oak }), -1.45, 0, -2.75), at(tiny ? blocks(rng) : backpack(PAL.coral), -1.5, 0.95, -2.75));
  st.add(rail(10.6, 0.2), at(pendant(low, 0.35), -2.4, 3.3, 0.2), at(pendant(low, 0.35), 1.6, 3.3, 0.2));
  let main, others = [mk(2.35, -1.75, -0.75)];
  if (tiny) {
    st.add(at(P.rug({ w: 3, d: 2.2, color: PAL.sage }), 2, 0, 1.4), at(blocks(rng), 1.5, 0.03, 1.9, 0.4), at(blocks(rng, 4), 2.6, 0.03, 2.2, -0.6), rot(at(ball(0.2, PAL.coral), 3.1, 0.23, 1.2)));
    for (const [x, zz, c] of [[-1.5, 0.95, PAL.butter], [-3.6, -0.55, PAL.rose]]) {
      st.add(cyl(0.72, 0.72, 0.06, c, x, 0.64, zz, 10), cyl(0.09, 0.2, 0.64, PAL.white, x, 0, zz, 6), at(papers(rng, 4), x - 0.1, 0.7, zz + 0.1), rep(4, i => cyl(0.02, 0.02, 0.14, [PAL.coral, PAL.teal, PAL.leaf, PAL.plum][i], x + 0.25 + i * 0.05, 0.7, zz - 0.25, 5)));
      for (const a of [0.25, 1.75, 3.05, 4.5]) { const s = mk(x - Math.sin(a) * 1.02, zz - Math.cos(a) * 1.02, a, 'sit'); st.add(at(P.chair({ color: pick(rng, [PAL.coral, PAL.teal, PAL.mustard]) }), s.x, 0, s.z, a)); if (!main) main = s; else if (a < 4) others.push(s); }
    }
    others.push(mk(0.5, -0.9, 0.7));
  } else {
    const wood = pick(rng, [PAL.oak, 0xc79a68, 0xb98c62]), seat = pick(rng, [PAL.teal, PAL.coral, PAL.denim]);
    for (const x of [-0.95, -2.55, -4.1]) for (const zz of [1.75, 0.2, -1.35]) {
      const s = mk(x, zz, PI / 2, 'sit'); st.add(at(P.chair({ color: seat }), x, 0, zz, PI / 2), at(schoolDesk(rng, wood), x + 0.62, 0, zz, PI / 2));
      if (rng() < 0.45) st.add(at(backpack(pick(rng, [PAL.coral, PAL.navy, PAL.moss, PAL.rose, PAL.mustard])), x - 0.05, 0, zz + 0.5, 1.2));
      if (x === -0.95 && zz === 1.75) main = { ...s, ry: 1.25 }; else others.push(s);
    }
  }
  return st.end({ marks: { main, others }, lights: [{ x: -2.4, y: 2.6, z: 0.4, color: PAL.glow, intensity: 8 }, { x: 1.8, y: 2.6, z: 0, color: PAL.glow, intensity: 8 }],
    cameras: [{ name: 'CHALKBOARD CAM', pos: [1.5, 2.8, -2.4], look: [-2.3, 0.75, 0.7], fov: 38 }, { name: 'CLOCK CAM', pos: [4.4, 3.1, 4.6], look: [-1.2, 0.9, 0], fov: 32 }] });
}

function napRoom(ctx) {
  const { rng, night } = ctx, wall = pick(rng, [0x8f9fbd, 0xa79fc2, 0x93b0ad]), st = stage(ctx, shell({ wall, floor: 0xb58a64, low: tint(wall, 0.1) })), z = -2.97;
  for (let i = 0; i < 7; i++) { const b = rot(cyl(1, 1, 0.02, tint(PAL.sage, (i % 3) * -0.04), -5 + i * 1.65, 1.0, z + 0.05 + (i % 2) * 0.02, 12), PI / 2); b.scale.set(1.15, 0.02, 0.55 + (i % 3) * 0.16); if (Math.abs(b.position.x) < 4.2) st.add(b); }
  st.add(at(rainbow(1.15), -1.6, 1.25, z + 0.04), box(10.5, 1.04, 0.09, tint(wall, 0.1), 0, 0, z), box(10.5, 0.06, 0.12, PAL.white, 0, 1.05, z));
  st.add(rep(16, i => rot(box(0.09, 0.09, 0.01, PAL.butter, range(rng, -5, 5), range(rng, 2.5, 3.1), z + 0.03, { glow: 0.8 }), 0, 0, 0.78)), rot(cyl(0.34, 0.34, 0.03, PAL.butter, 1.0, 2.6, z + 0.02, 14, { glow: 0.7 }), PI / 2), rot(cyl(0.3, 0.3, 0.03, wall, 1.16, 2.68, z + 0.04, 14), PI / 2));
  st.add(at(pane(ctx, { sky: ctx.skyColor, night: true, w: 1.5, h: 1.35 }), 3.4, 1.25, z), at(drape(0.75, 1.85, PAL.plum), 2.75, 0.95, z + 0.2), at(drape(0.75, 1.85, PAL.plum), 4.05, 0.95, z + 0.2), box(2.5, 0.05, 0.05, PAL.mustard, 3.4, 2.8, z + 0.22));
  st.add(at(cabinet(2.2, 0.85, 0.42, PAL.cream, 4, 2, PAL.white), -3.9, 0, -2.72), at(blocks(rng), -4.4, 0.9, -2.7), at(teddy(PAL.honey), -3.5, 0.9, -2.7), at(P.lamp({ h: 0.5, shade: PAL.butter }), -2.95, 0.9, -2.72));
  const spots = [[-0.4, 0.95, 1.0], [-2.7, 1.5, 0.85], [-2.9, -0.7, 0.95], [-0.7, -1.2, 1.1], [1.7, -0.9, 0.9], [2.2, 1.5, 1.15]], cols = [PAL.coral, PAL.teal, PAL.mustard, PAL.sage, PAL.rose, PAL.denim];
  const lie = spots.map(([x, zz, a], i) => { st.add(at(group(box(0.95, 0.12, 1.95, cols[i]), box(0.95, 0.125, 0.5, tint(cols[i], 0.1), 0, 0, 0), box(0.5, 0.1, 0.32, PAL.white, 0, 0.12, -0.78)), x, 0, zz, a), at(teddy(pick(rng, [PAL.honey, PAL.rose, PAL.fog])), x + 0.72 * Math.cos(a) - 0.3 * Math.sin(a), 0, zz - 0.72 * Math.sin(a) - 0.3 * Math.cos(a), a - 0.4, 0.8)); return mk(x, zz, a, 'lie', 0.14); });
  st.add(at(P.rug({ w: 1.7, d: 1.4, color: PAL.lilac }), 4.1, 0, -0.5), at(armchair(PAL.wine), 4.1, 0, -0.6, -0.75), at(stool(PAL.oak, 0.5), 3.2, 0, -1.2), at(P.mug(PAL.coral), 3.2, 0.5, -1.2));
  const mob = live(group(box(1.1, 0.03, 0.03, PAL.oak), box(0.03, 0.03, 1.1, PAL.oak), ...rep(4, i => { const x = [0.5, -0.5, 0, 0][i], q = [0, 0, 0.5, -0.5][i]; return [box(0.01, 0.3, 0.01, PAL.white, x, -0.3, q), i % 2 ? ball(0.1, PAL.butter, x, -0.4, q, 0) : group(ball(0.09, PAL.white, x, -0.4, q, 0), ball(0.07, PAL.white, x + 0.1, -0.41, q, 0))]; })));
  st.add(rail(10.6, 0), box(0.02, 0.5, 0.02, PAL.white, -0.9, 2.75, 0), at(mob, -0.9, 2.75, 0)); st.anim(t => { mob.rotation.y = t * 0.25; });
  return st.end({ marks: { main: lie[0], others: [lie[1], lie[2], mk(4.1, -0.6, -0.75, 'sit'), ...lie.slice(3)] }, lights: [{ x: -2.9, y: 1.5, z: -2.2, color: PAL.glow, intensity: 7, always: true }, { x: 3.4, y: 2, z: 0.4, color: 0xffb98a, intensity: 5, always: true }],
    cameras: [{ name: 'TEDDY CAM', pos: [2.6, 1.7, 4.2], look: [-1, 0.3, 0], fov: 32 }, { name: 'MOBILE CAM', pos: [-1, 4.6, 4], look: [-0.5, 0, 0.2], fov: 34 }] });
}
export const teddy = c => group(ball(0.13, c, 0, 0.13, 0, 1), ball(0.1, c, 0, 0.32, 0.01, 1), ball(0.04, c, -0.08, 0.41, 0, 0), ball(0.04, c, 0.08, 0.41, 0, 0), ball(0.045, tint(c, 0.12), 0, 0.3, 0.09, 0), ball(0.055, c, -0.1, 0.05, 0.12, 0), ball(0.055, c, 0.1, 0.05, 0.12, 0));
/** Seat 0.46 like a chair. */
export const armchair = (c = PAL.teal) => group(box(0.95, 0.3, 0.85, tint(c, -0.05), 0, 0.08, 0), box(0.6, 0.1, 0.62, tint(c, 0.05), 0, 0.37, 0.08), box(0.95, 0.75, 0.2, c, 0, 0.35, -0.36), box(0.18, 0.55, 0.85, c, -0.4, 0.1, 0), box(0.18, 0.55, 0.85, c, 0.4, 0.1, 0));

function schoolCafeteria(ctx) {
  const { rng, night, skyColor } = ctx, hue = pick(rng, [PAL.teal, PAL.coral, PAL.mustard]), st = stage(ctx, shell({ wall: 0xf3e2c0, low: hue, floor: 0xe9dcc3, pat: 'check', alt: tint(hue, 0.18, -0.2), s: 0.88 })), z = -2.98;
  // serving line
  st.add(box(5.4, 0.9, 0.75, PAL.fog, 1.6, 0, -2.15), box(5.5, 0.06, 0.9, PAL.steel, 1.6, 0.9, -2.15), box(5.4, 0.12, 0.02, hue, 1.6, 0.6, -1.76), rep(3, i => box(5.4, 0.02, 0.04, PAL.steel, 1.6, 0.78, -1.7 + i * 0.09)));
  st.add(rep(5, i => [box(0.8, 0.05, 0.5, PAL.ink, -0.6 + i * 1.08, 0.95, -2.2), box(0.72, 0.05, 0.42, [PAL.mustard, PAL.leaf, PAL.clay, PAL.butter, PAL.coral][i], -0.6 + i * 1.08, 0.97, -2.2)]), box(5.3, 0.4, 0.03, 0xcfe8ee, 1.6, 1.25, -1.86, { opacity: 0.3 }), box(5.4, 0.05, 0.4, PAL.steel, 1.6, 1.66, -2), rep(4, i => box(0.04, 0.75, 0.04, PAL.steel, -1 + i * 1.73, 0.93, -1.86)));
  st.add(at(board(3.6, 0.95, PAL.ink, PAL.walnut), 1.6, 2.05, z), at(text(pick(rng, ['PIZZA DAY', 'TACO DAY', 'SOUP DAY', 'PASTA DAY']), 0.3, PAL.butter), 1.6, 2.5, z + 0.07), at(text('MILK 1.0  PIE 2.0', 0.14, PAL.white), 1.6, 2.2, z + 0.07));
  st.add(at(pane(ctx, { sky: skyColor, night, w: 1.7, h: 1.3 }), -3.2, 1.35, z), at(vending(rng), -4.65, 0, -2.2, 0.35), at(pane(ctx, { sky: skyColor, night, w: 1.7, h: 1.3 }), -5.28, 1.35, 1, PI / 2), bunting(rng, [-5.2, 3.2, -2.5], [-0.4, 3.2, -2.9], 11, 0.35));
  st.add(rail(10.6, 0.6), [-2.6, 0.4, 3.4].map(x => at(pendant(hue, 0.4), x, 3.3, 0.6)));
  const main = mk(-0.75, -0.02, 0.15, 'sit'), others = [];
  const T = (x, zz, w, n) => { st.add(box(w, 0.06, 0.8, PAL.cream, x, 0.7, zz), box(w, 0.04, 0.82, hue, x, 0.67, zz), [-1, 1].map(s => box(0.1, 0.68, 0.6, PAL.steel, x + s * (w / 2 - 0.4), 0, zz)), at(benchSeat(w, hue), x, 0, zz - 0.72), at(benchSeat(w, hue), x, 0, zz + 0.72)); for (let i = 0; i < n; i++) { if (ctx.meal && x === -0.3 && i === 1) st.add(serveAt(ctx, main, 0.76, 0.54)); else st.add(at(dish(rng, pick(rng, [PAL.coral, PAL.teal, PAL.mustard])), x - w / 2 + (i + 0.5) * w / n, 0.76, zz - 0.18, range(rng, -0.15, 0.15))); } };
  T(-0.3, 0.7, 3.6, 4); T(3.6, 0.3, 2.3, 2); T(-3.9, 0.1, 2.3, 2);
  others.push(mk(0.15, -0.02, -0.15, 'sit'), mk(1.05, -0.02, -0.2, 'sit'), mk(-3.35, -0.62, 0.1, 'sit'), mk(1.9, -2.79, 0), mk(3.05, -0.42, 0, 'sit'), mk(4.15, -0.42, -0.2, 'sit'), mk(-1.65, -0.02, 0.3, 'sit'), mk(-4.45, -0.62, 0.2, 'sit'), mk(-1.3, -1.3, 1.9), mk(-3.4, 0.82, PI, 'sit'));
  steam(st, 0.5, 1.02, -2.2); steam(st, 2.65, 1.02, -2.2);
  return st.end({ marks: { main, others }, lights: [{ x: -2, y: 2.5, z: 0.6, color: PAL.glow, intensity: 8 }, { x: 2.2, y: 2.4, z: 0.4, color: PAL.glow, intensity: 8 }],
    cameras: [{ name: 'MENU BOARD CAM', pos: [-4.6, 2.7, 4.6], look: [0.4, 0.9, -0.6], fov: 32 }, { name: 'MILK CARTON CAM', pos: [1.2, 1.35, 3.4], look: [-0.6, 0.95, -0.4], fov: 30 }] });
}

function playground(ctx) {
  const { rng, night } = ctx, st = stage(ctx, outdoors(ctx)), g2 = pick(rng, [PAL.coral, PAL.teal, PAL.mustard]), brick = pick(rng, [PAL.brick, 0xc48a62, 0xb5705a]);
  const pad = snowy(ctx) ? 0xd9dcd9 : 0xd9b98c; st.add(slab(13.5, 6.4, tint(pad, -0.05), 0, 0.02, 0), slab(13.1, 6, pad, 0, 0.035, 0));
  // school building
  st.add(box(13, 3.6, 3, brick, -1.5, 0, -8.5), box(13.4, 0.25, 3.3, PAL.cream, -1.5, 3.6, -8.5), box(3, 4.6, 3.3, tint(brick, 0.04), -1.5, 0, -8.4), prism(3.5, 1.1, 3.7, PAL.navy, -1.5, 4.6, -8.4), box(1.5, 1.9, 0.1, PAL.teal, -1.5, 0, -6.72), box(1.9, 0.12, 0.7, PAL.cream, -1.5, 2.1, -6.6), at(sign('SCHOOL', 0.34, PAL.white, PAL.navy), -1.5, 2.55, -6.76), rep(8, i => { const x = [-7.2, -6, -4.8, -3.7, 0.7, 1.8, 3, 4.2][i]; return [0.8, 2.2].map(y => [box(0.85, 1, 0.06, PAL.white, x, y, -6.98), box(0.7, 0.85, 0.06, night && rng() < 0.4 ? PAL.glow : PAL.sky, x, y + 0.07, -6.95, { glow: night ? 0.6 : 0.2 })]); }), at(clock(st, ctx, 0.36), -1.5, 4.0, -6.73));
  st.add(rep(4, i => at(sTree(ctx, rng, range(rng, 3, 4.4)), [-10.5, -8.5, 7.6, 10][i], 0, [-6, -3.5, -5.5, -3][i])), at(fence(18), -9.5, 0, -4.2), at(fence(26), 9, 0, -4.2), tufts(ctx, 26, -13, 13, -6, -3.4));
  // swings
  const top = 2.5, sx = -4.1, sz = -1.6; st.add([-1.6, 1.6].map(x => [beam([sx + x, top, sz], [sx + x, 0, sz - 0.9], 0.1, g2), beam([sx + x, top, sz], [sx + x, 0, sz + 0.9], 0.1, g2)]), box(3.5, 0.1, 0.1, g2, sx, top - 0.05, sz));
  const sw = [-0.75, 0.75].map((x, i) => { const s = live(at(group([-0.22, 0.22].map(q => box(0.02, 1.95, 0.02, PAL.steel, q, -1.95, 0)), box(0.52, 0.06, 0.26, PAL.char, 0, -2.0, 0)), sx + x, top, sz)); st.anim(t => { s.rotation.x = Math.sin(t * 1.7 + i * 2) * (i ? 0.14 : 0.42); }); return s; }); st.add(sw);
  // slide tower
  const tx = 3.9, tz = -1.7; st.add([-0.55, 0.55].map(x => [-0.55, 0.55].map(q => box(0.1, 3.25, 0.1, PAL.oak, tx + x, 0, tz + q))), box(1.25, 0.1, 1.25, PAL.oak, tx, 1.35, tz), prism(1.6, 0.75, 1.6, g2 === PAL.coral ? PAL.teal : PAL.coral, tx, 3.25, tz), box(1.2, 0.4, 0.05, PAL.mustard, tx, 1.5, tz - 0.55), rep(5, i => box(0.05, 0.05, 0.7, PAL.char, tx + 0.65 + i * -0 + 0.12 * (4 - i) * 0.5, 0.25 + i * 0.27, tz)), beam([tx + 0.95, 0, tz - 0.35], [tx + 0.6, 1.45, tz - 0.35], 0.06, PAL.char), beam([tx + 0.95, 0, tz + 0.35], [tx + 0.6, 1.45, tz + 0.35], 0.06, PAL.char));
  const sl = group(box(0.66, 0.05, 2.35, PAL.butter), box(0.06, 0.2, 2.35, PAL.mustard, -0.33), box(0.06, 0.2, 2.35, PAL.mustard, 0.33)); st.add(at(rot(sl, 0.62), tx, 0.72, tz + 1.5));
  // sandbox, dome, hopscotch, ball
  st.add(box(2.4, 0.18, 1.8, PAL.oak, -4.2, 0, 1.7), box(2.15, 0.19, 1.55, PAL.butter, -4.2, 0.005, 1.7), cone(0.26, 0.3, tint(PAL.butter, -0.06), -4.6, 0.18, 1.6, 7), cyl(0.12, 0.09, 0.2, PAL.coral, -3.7, 0.19, 1.9, 7), cyl(0.12, 0.09, 0.18, PAL.sky, -4.0, 0.19, 1.3, 7));
  rep(6, i => st.add(at(slab(0.42, 0.42, PAL.white, 0, 0.045, 0), 0.6 + i * 0.5, 0, 2.1 + (i % 3 === 1 ? 0 : 0)), at(slab(0.35, 0.35, [PAL.rose, PAL.sky, PAL.butter][i % 3], 0, 0.05, 0), 0.6 + i * 0.5, 0, 2.1), at(rot(text(String(i + 1), 0.22, PAL.white), -PI / 2), 0.6 + i * 0.5, 0.056, 2.2)));
  const bl = live(ball(0.17, PAL.coral, 1.7, 0.2, 0.6)); st.add(bl); st.anim(t => { bl.position.y = 0.2 + Math.abs(Math.sin(t * 3)) * 0.35; });
  st.add(at(P.bench({ color: PAL.teal }), 0, 0, -2.7), at(P.streetLamp({ on: night }), -6.6, 0, -2.8), at(P.streetLamp({ on: night }), 6.4, 0, -2.8, PI), at(backpack(PAL.navy), 0.6, 0.48, -2.7), box(0.06, 5, 0.06, PAL.steel, 1.3, 0, -6), at(flag(st, PAL.coral, 1.2, 0.7), 1.33, 4.2, -6));
  return st.end({ indoor: false, camera: { pos: [2.6, 3.1, 11.8], look: [0, 1.45, -1.2], fov: 26 }, marks: { main: mk(-0.6, 0.7, 0.4), others: [mk(0.6, 0.9, -0.6), mk(-4.85, -1.55 + 0.1, 0, 'sit', 0.06), mk(2.1, 1.7, -1), mk(-2.4, 0.4, 1), mk(-4.6, 2.05, 1.2, undefined, 0.18), mk(tx, tz, 0.1, undefined, 1.45), mk(1.6, -1.2, -0.3), mk(-1.6, 2.2, 0.9), mk(5.6, 0.5, -1.2), mk(0, -2.6, 0, 'sit')].map((k, i) => (i === 1 ? { x: -0.35, y: 0, z: -2.68, ry: 0, pose: 'sit' } : k)).slice(0, 9) },
    lights: [{ x: -6.3, y: 3.2, z: -2.6, color: PAL.glow, intensity: 9 }, { x: 6, y: 3.2, z: -2.6, color: PAL.glow, intensity: 9 }, { x: 0.4, y: 3.4, z: 2.6, color: PAL.glow, intensity: 13, distance: 10 }],
    cameras: [{ name: 'SWING CAM', pos: [-6.8, 2.2, 5.5], look: [0, 1, -1], fov: 34 }, { name: 'SANDBOX CAM', pos: [-5.2, 0.9, 5], look: [0.6, 1.1, -1.4], fov: 36 }] });
}

function stagePlay(ctx) {
  const { rng } = ctx, st = stage(ctx, shell({ w: 11, wall: 0x6b4a55, floor: 0x7d5a44, low: 0x55394a, cap: PAL.mustard, h: 3.9 })), red = pick(rng, [PAL.wine, 0x8a3a3a, 0x3f5672]), k = rng() * 3 | 0;
  st.add(box(8.6, 0.6, 3.4, PAL.walnut, 0, 0, -1.35), box(8.7, 0.08, 3.5, PAL.honey, 0, 0.56, -1.35), rep(12, i => slab(0.03, 3.4, tint(PAL.honey, -0.07), -4 + i * 0.73, 0.645, -1.35)));
  st.add(box(8.2, 3.1, 0.05, k === 1 ? 0x35406a : k ? 0xe9b98c : PAL.sky, 0, 0.6, -2.9));
  if (k === 0) st.add(box(2.6, 1.3, 0.08, PAL.stone, 0.8, 0.6, -2.8), [-0.3, 1.9].map(x => [box(0.7, 2, 0.1, tint(PAL.stone, 0.05), x, 0.6, -2.76), cone(0.55, 0.8, PAL.coral, x, 2.6, -2.76, 4)]), box(0.7, 0.8, 0.1, PAL.walnut, 0.8, 0.6, -2.74), rep(6, i => box(0.24, 0.2, 0.1, PAL.stone, -0.1 + i * 0.36, 1.9, -2.8)), at(P.cloud({ s: 0.6 }), -2, 3, -2.8));
  if (k === 1) st.add(rot(cyl(0.55, 0.55, 0.04, PAL.butter, 1.6, 2.85, -2.86, 14, { glow: 0.8 }), PI / 2), rep(14, () => box(0.06, 0.06, 0.02, PAL.white, range(rng, -3, 3), range(rng, 2, 3.5), -2.86, { glow: 1 })), rep(3, i => rot(cyl(1.1, 1.1, 0.05, tint(PAL.pine, i * 0.03), -2.6 + i * 2.4, 0.4, -2.82, 12), PI / 2)));
  if (k === 2) st.add(rot(cyl(0.8, 0.8, 0.04, PAL.coral, 0.6, 1.5, -2.86, 14), PI / 2), box(8.2, 0.9, 0.06, PAL.teal, 0, 0.6, -2.82), [-1.4, 1.6].map(x => [box(1.6, 0.3, 0.1, PAL.walnut, x, 1.3, -2.76), box(0.06, 1.4, 0.06, PAL.oak, x, 1.5, -2.76), box(0.7, 0.8, 0.03, PAL.cream, x + 0.38, 1.9, -2.74)]));
  st.add([-3.1, 2.9].map((x, i) => at(group(box(0.18, 0.9, 0.06, PAL.bark), rot(cyl(0.65, 0.65, 0.05, i ? PAL.leaf : PAL.moss, 0, 1.35, -0.02, 9), PI / 2), beam([0, 0.6, 0], [0, 0, -0.5], 0.05, PAL.oak)), x, 0.64, -1.95)), at(group(box(0.9, 0.35, 0.5, PAL.oak), box(0.94, 0.08, 0.54, PAL.mustard, 0, 0.32, 0)), 2.1, 0.64, -1.3, -0.3));
  st.add(at(drape(1.7, 3.2, red), -3.75, 0.6, 0.1), at(drape(1.7, 3.2, red), 3.75, 0.6, 0.1), at(drape(9.2, 0.6, red, 34), 0, 3.35, 0.18), box(9.3, 0.1, 0.2, PAL.mustard, 0, 3.92, 0.18), box(9, 0.05, 0.22, PAL.mustard, 0, 3.32, 0.18), [-1, 1].map(s => box(1, 0.12, 0.24, PAL.mustard, s * 4.1, 1.7, 0.1)));
  st.add(rep(9, i => box(0.2, 0.1, 0.12, PAL.glow, -3.2 + i * 0.8, 0.64, 0.28, { glow: 1.2 })), [-1.9, 1.9].map((x, i) => { const c = cyl(0.1, 1.05, 3.1, PAL.glow, x * 0.3, 0.66, -1.0, 12, { opacity: 0.11 }); return [i ? null : c]; }));
  const col = pick(rng, [PAL.teal, PAL.denim, PAL.moss]), aud = [];
  for (const [zz, xs] of [[1.55, [-3.9, -3.0, -2.1, 2.1, 3.0, 3.9]], [2.5, [-4.4, -3.5, -2.6, 2.6, 3.5, 4.4]]]) for (const x of xs) { st.add(at(P.chair({ color: col, seat: tint(col, 0.08) }), x, 0, zz, PI - x * 0.06)); aud.push(mk(x, zz, PI - x * 0.06, 'sit')); }
  st.add(slab(1.5, 2.4, red, 0, 0.03, 1.7), rep(2, i => box(1.4, 0.2 + i * 0.2, 0.35, PAL.walnut, 0, 0, 0.98 - i * 0.32)));
  return st.end({ camera: { pos: [2, 3, 10.4], look: [0, 1.75, -0.6], fov: 26 }, marks: { main: mk(-0.35, -0.75, 0.2, undefined, 0.65), others: [mk(1.05, -0.9, -0.5, undefined, 0.65), mk(-1.8, -1.2, 0.6, undefined, 0.65), ...[1, 4, 7, 10, 0, 5, 8, 9].map(i => aud[i])] },
    lights: [{ x: 0, y: 3.2, z: 0.6, color: 0xffe0a8, intensity: 14, always: true }, { x: -2.8, y: 1.4, z: 0.3, color: PAL.peach, intensity: 5, always: true }, { x: 2.8, y: 1.4, z: 0.3, color: PAL.rose, intensity: 5, always: true }],
    cameras: [{ name: 'PROMPTER CAM', pos: [-3.4, 1.5, 3.6], look: [0.3, 1.6, -1.4], fov: 38 }, { name: 'BALCONY CAM', pos: [0, 5.2, 9], look: [0, 1.2, -1], fov: 26 }] });
}

function schoolGym(ctx) {
  const { rng, night, skyColor } = ctx, c = pick(rng, [PAL.navy, PAL.wine, PAL.pine]), st = stage(ctx, shell({ w: 11.4, d: 6.4, h: 3.9, wall: 0xe6d6b8, low: c, lowH: 1.3, floor: 0xd19a5b })), z = -3.17, L = { y: 0.03 };
  const line = (w, d, x, q, k = PAL.white) => slab(w, d, k, x, L.y, q);
  st.add(line(10.4, 0.06, 0, -2.4), line(10.4, 0.06, 0, 2.7), line(0.06, 5.1, -5.2, 0.15), line(0.06, 5.1, 5.2, 0.15), slab(2.3, 2.6, tint(c, 0.12), 0, 0.026, -1.1), line(2.3, 0.05, 0, 0.2), line(0.05, 2.6, -1.15, -1.1), line(0.05, 2.6, 1.15, -1.1));
  st.add(rep(14, i => { const a = i / 14 * PI, b = (i + 1) / 14 * PI; return beam([Math.cos(a) * 0.95, 0.02, 0.2 + Math.sin(a) * 0.95], [Math.cos(b) * 0.95, 0.02, 0.2 + Math.sin(b) * 0.95], 0.045, PAL.white); }));
  st.add(box(1.7, 1.15, 0.06, PAL.white, 0, 2.45, -2.75), box(0.6, 0.45, 0.02, PAL.coral, 0, 2.65, -2.71), box(0.5, 0.35, 0.02, PAL.white, 0, 2.7, -2.7), beam([-0.4, 3, z], [-0.4, 3, -2.75], 0.07, PAL.steel), beam([0.4, 3, z], [0.4, 3, -2.75], 0.07, PAL.steel));
  const rim = arc(0.24, 0.022, PAL.coral, 12, PI * 2); rim.rotation.x = PI / 2; st.add(at(rim, 0, 2.62, -2.44), rep(8, i => { const a = i * PI / 4; return beam([Math.cos(a) * 0.23, 2.6, -2.44 + Math.sin(a) * 0.23], [Math.cos(a + 0.4) * 0.14, 2.25, -2.44 + Math.sin(a + 0.4) * 0.14], 0.014, PAL.white); })); rim.rotation.set(PI / 2, 0, 0);
  // bleachers left
  st.add(rep(4, i => [box(0.75, 0.4 * (i + 1) + 0.06, 4.6, tint(PAL.oak, -0.06), -3.3 - i * 0.0 - 0.62 * i, 0, 0.1), box(0.5, 0.05, 4.6, PAL.honey, -3.25 - 0.62 * i, 0.4 * (i + 1) + 0.06, 0.1)]).slice(0, 3));
  st.add(at(sign('GO ' + pick(rng, ['BEARS', 'LIONS', 'HAWKS', 'FOXES']) + '!', 0.32, PAL.butter, c, { frame: PAL.butter }), -3.2, 2.75, z), at(group(box(1.7, 0.8, 0.1, PAL.ink), at(text(`${10 + rng() * 60 | 0}:${10 + rng() * 60 | 0}`, 0.36, PAL.coral, { glow: 1.2 }), 0, 0.12, 0.06), at(text('HOME  AWAY', 0.09, PAL.white), 0, 0.62, 0.06)), 3, 2.75, z + 0.03));
  st.add([-1.75, 1.75].map(x => rep(9, i => box(1, 0.05, 0.06, PAL.oak, x + Math.sign(x) * 0.6, 0.25 + i * 0.26, z + 0.14))), [-2.85, -1.85, 1.85, 2.85].map(x => box(0.07, 2.5, 0.16, PAL.walnut, x, 0, z + 0.1)), at(pane(ctx, { sky: skyColor, night, w: 1.3, h: 0.8 }), 4.9, 1.75, z));
  st.add(rep(4, i => box(1.7, 0.14, 0.95, i % 2 ? PAL.denim : tint(PAL.denim, 0.06), 4.2, i * 0.14, -2.3)), at(group(box(1.3, 0.05, 0.4, PAL.steel, 0, 0.25, 0), box(1.3, 0.05, 0.4, PAL.steel, 0, 0.75, 0), [-0.65, 0.65].map(x => box(0.05, 1, 0.4, PAL.steel, x, 0, 0)), rep(6, i => ball(0.17, [PAL.coral, PAL.mustard, PAL.white][i % 3], -0.42 + (i % 3) * 0.42, i > 2 ? 0.97 : 0.47, 0))), 4.95, 0, 0.6, -PI / 2), [4.1, 4.7].map(x => [cyl(0.03, 0.03, 3, PAL.sand, x, 0.8, -1.6, 6), ball(0.07, PAL.sand, x, 0.8, -1.6, 0)]), rail(11.4, -1.6, 3.9, PAL.steel), at(group(cone(0.14, 0.34, PAL.coral), box(0.3, 0.03, 0.3, PAL.coral)), 3.4, 0, 1.6), at(group(cone(0.14, 0.34, PAL.coral), box(0.3, 0.03, 0.3, PAL.coral)), 2.4, 0, 2));
  const bl = live(group(ball(0.16, PAL.clay, 0, 0, 0))); st.add(bl); st.anim(t => { bl.position.set(0.55, 0.18 + Math.abs(Math.cos(t * 4)) * 0.75, 0.85); });
  st.add(at(tube(2), -2, 3.9, 0), at(tube(2), 2.4, 3.9, 0));
  return st.end({ camera: { pos: [2.8, 3.1, 10.6], look: [0, 1.6, -0.5], fov: 26 }, marks: { main: mk(0, 0.8, 0.2), others: [mk(1.5, 0.1, -0.9), mk(-1.5, 0.3, 0.8), mk(3.6, 0.4, -1.2), mk(-3.2, -1.2, PI / 2, 'sit', 0.05), mk(-3.2, 0.7, PI / 2, 'sit', 0.05), mk(-3.82, 1.5, PI / 2, 'sit', 0.45), mk(-3.82, -0.4, PI / 2, 'sit', 0.45), mk(-4.44, 0.6, PI / 2, 'sit', 0.85), mk(1.0, -1.5, 0)] },
    lights: [{ x: -2, y: 3.2, z: 0.3, color: 0xfff0d0, intensity: 10 }, { x: 2.4, y: 3.2, z: 0.3, color: 0xfff0d0, intensity: 10 }],
    cameras: [{ name: 'HOOP CAM', pos: [4.8, 3.4, 3.6], look: [-1.2, 0.8, -0.2], fov: 34 }, { name: 'SCOREBOARD CAM', pos: [-4.8, 3.3, 5.2], look: [0.8, 1, -0.8], fov: 32 }] });
}


// ── university ────────────────────────────────────────────────────────────
function lectureHall(ctx) {
  const { rng, night } = ctx, wood = pick(rng, [PAL.walnut, 0x8a5f42, 0x6d5046]), acc = pick(rng, [PAL.wine, PAL.teal, PAL.navy]), st = stage(ctx, shell({ w: 11.4, d: 6.4, h: 4.1, wall: 0xe0ceb0, low: wood, lowH: 1.7, floor: 0x9a6f4e, cap: PAL.honey })), z = -3.17;
  st.add(rep(15, i => box(0.05, 1.6, 0.08, tint(wood, -0.07), -5.4 + i * 0.77, 0.05, z + 0.03)));
  // tiers rise to the left, everybody looks right
  const others = [mk(3.7, -1.2, -0.7)], xs = [-0.9, -2.2, -3.5, -4.8]; let main;
  xs.forEach((x, i) => {
    const y = i * 0.34; if (i) st.add(box(1.32, y, 5.6, tint(wood, 0.03), x - 0.05, 0, 0.1), box(0.05, 0.06, 5.6, PAL.mustard, x + 0.6, y - 0.05, 0.1));
    st.add(box(0.42, 0.05, 5, PAL.oak, x + 0.42, y + 0.74, 0.1), box(0.05, 0.74, 5, tint(wood, -0.03), x + 0.58, y, 0.1));
    for (const [k, zz] of [1.9, 0.75, -0.4, -1.55].entries()) {
      st.add(at(group(box(0.48, 0.07, 0.46, acc, 0, 0.39, 0), box(0.48, 0.5, 0.07, acc, 0, 0.5, -0.24), box(0.1, 0.4, 0.1, PAL.char)), x - 0.12, y, zz, PI / 2));
      if (rng() < 0.55) st.add(at(rng() < 0.5 ? laptop() : papers(rng, 3), x + 0.42, y + 0.79, zz, -PI / 2 + PI)); if (rng() < 0.3) st.add(at(P.mug(pick(rng, [PAL.coral, PAL.butter, PAL.white])), x + 0.45, y + 0.79, zz + 0.35));
      const s = mk(x - 0.12, zz, PI / 2, 'sit', y); if (i === 0 && k === 0) main = { ...s, ry: 1.2 }; else if (others.length < 11 && rng() < 0.85) others.push(s);
    }
  });
  // projection
  const kind = rng() * 3 | 0, scr = group(box(4.3, 2.35, 0.05, PAL.white), box(4.45, 0.09, 0.1, PAL.char, 0, 2.35, 0.02), box(4.1, 2.15, 0.02, [0x35506b, 0x5b4668, 0x3b6258][kind], 0, 0.1, 0.035, { glow: 0.55 }));
  scr.add(at(text(['PLANETS', 'ECON 101', 'POETRY'][kind], 0.26, PAL.butter, { glow: 0.8 }), 0, 1.85, 0.06));
  if (kind === 0) put(scr, rot(cyl(0.38, 0.38, 0.02, PAL.mustard, -1.2, 0.95, 0.05, 14, { glow: 0.9 }), PI / 2), rep(4, i => rot(cyl(0.09 + i % 2 * 0.07, 0.09 + i % 2 * 0.07, 0.02, [PAL.coral, PAL.screen, PAL.rose, PAL.mint][i], -0.45 + i * 0.6, 0.8 + (i % 3) * 0.2, 0.05, 10, { glow: 0.8 }), PI / 2)));
  if (kind === 1) put(scr, rep(7, i => box(0.32, 0.25 + i * 0.13 + rng() * 0.3, 0.02, i % 2 ? PAL.coral : PAL.butter, -1.4 + i * 0.46, 0.35, 0.05, { glow: 0.7 })), box(3.5, 0.03, 0.02, PAL.white, 0, 0.33, 0.06, { glow: 0.8 }));
  if (kind === 2) put(scr, rep(5, i => box(range(rng, 1.4, 2.6), 0.08, 0.02, PAL.white, -0.4, 1.5 - i * 0.26, 0.05, { glow: 0.7 })), ball(0.2, PAL.rose, 1.4, 0.8, 0.02, 0, { glow: 0.5 }));
  st.add(at(scr, 2.9, 1.5, z + 0.06), rot(cyl(0.05, 1.3, 3.4, 0xfff0c8, 0, 0, 0, 4, { opacity: 0 })), rail(11.4, 0.3, 4.1, wood), [-3.6, -1, 1.7, 4.3].map(x => at(pendant(PAL.mustard, 0.5, 0.24), x, 4.1, 0.3)));
  st.add(at(pane(ctx, { sky: ctx.skyColor, night, w: 1, h: 1.7, frame: wood }), -1.0, 2, z), at(pane(ctx, { sky: ctx.skyColor, night, w: 1, h: 1.7, frame: wood }), -2.9, 2, z), at(pane(ctx, { sky: ctx.skyColor, night, w: 1, h: 1.7, frame: wood }), -4.6, 2, z));
  st.add(box(3.8, 0.16, 3.2, PAL.honey, 3.7, 0, -1.6), at(group(box(0.6, 1.0, 0.42, wood), rot(box(0.7, 0.05, 0.5, PAL.oak, 0, 1.02, 0), 0.2), box(0.02, 0.3, 0.02, PAL.char, 0.2, 1.05, 0), ball(0.04, PAL.char, 0.2, 1.38, 0, 0), at(redShield(acc), 0, 0.35, 0.22)), 2.7, 0.16, -1.1, -0.3), at(desk(1.4, 0.65, wood), 4.6, 0.16, -2.1, -0.3), at(laptop(), 4.5, 0.92, -2.1, 2.8), at(P.bookStack(rng, 5), 4.95, 0.92, -2.2), at(P.plant({ h: 1.2 }), 5.2, 0, 0.6));
  others[0].y = 0.16;
  return st.end({ camera: { pos: [3.2, 3.6, 10.4], look: [0, 1.75, -0.5], fov: 26 }, marks: { main, others }, lights: [{ x: 3, y: 2.6, z: -1.6, color: 0xcfe0ff, intensity: 7, always: true }, { x: -2.5, y: 3, z: 0.6, color: PAL.glow, intensity: 9 }, { x: 2.5, y: 3, z: 1, color: PAL.glow, intensity: 7 }],
    cameras: [{ name: 'PROJECTOR CAM', pos: [5, 3.3, 2.6], look: [-2, 1.2, 0.2], fov: 36 }, { name: 'LAST ROW CAM', pos: [-5, 3.7, 5.4], look: [1.4, 1.2, -1.2], fov: 34 }] });
}
const redShield = c => group(box(0.26, 0.2, 0.03, c, 0, 0.12, 0), rot(tri(0.26, 0.14, 0.03, c, 0, 0.12, 0), 0, PI / 2, 0).rotateX(PI), box(0.05, 0.2, 0.04, PAL.butter, 0, 0.1, 0));

function library(ctx) {
  const { rng, night, skyColor } = ctx, wood = pick(rng, [PAL.walnut, 0x6f4a38, 0x855c3c]), st = stage(ctx, shell({ w: 11, h: 4.4, wall: pick(rng, [0x55695c, 0x5f5866, 0x7a5a4a]), floor: 0xa97b52, cap: PAL.honey })), z = -3;
  for (const x of [-3.55, 3.55]) st.add(at(bookWall(rng, 3.6, 1.95, 4, wood), x, 0, z + 0.2), at(bookWall(rng, 3.6, 1.75, 4, wood), x, 2.35, z + 0.2));
  st.add(at(bookWall(rng, 4.4, 1.95, 4, wood), -5.28, 0, -0.4, PI / 2), at(bookWall(rng, 4.4, 1.75, 4, wood), -5.28, 2.35, -0.4, PI / 2), box(0.8, 0.12, 4.6, tint(wood, 0.05), -5.05, 2.18, -0.4), box(0.05, 0.05, 4.6, PAL.mustard, -4.65, 2.95, -0.4), rep(15, i => box(0.03, 0.65, 0.03, PAL.mustard, -4.65, 2.3, -2.6 + i * 0.32)));
  // mezzanine and arched window
  st.add([-3.55, 3.55].map(x => [box(3.8, 0.12, 0.85, tint(wood, 0.05), x, 2.18, z + 0.45), box(3.8, 0.05, 0.05, PAL.mustard, x, 2.95, z + 0.85), rep(13, i => box(0.03, 0.65, 0.03, PAL.mustard, x - 1.8 + i * 0.3, 2.3, z + 0.85))]), [-5.4, -1.7, 1.7, 5.4].map(x => box(0.2, 4.35, 0.5, tint(wood, -0.04), x, 0, z + 0.3)));
  const sk = night ? 0x3a4a78 : skyColor; st.add(box(2.7, 3.5, 0.06, PAL.honey, 0, 0.75, z + 0.03), rot(cyl(1.0, 1.0, 0.04, sk, 0, 3.1, z + 0.08, 16, { glow: night ? 0.3 : 0.8 }), PI / 2), box(2.0, 2.1, 0.04, sk, 0, 1.0, z + 0.08, { glow: night ? 0.3 : 0.8 }), box(0.06, 3.1, 0.05, PAL.honey, 0, 1, z + 0.13), rep(4, i => box(2.05, 0.05, 0.05, PAL.honey, 0, 1.0 + i * 0.7, z + 0.13)), [-0.5, 0.5].map(x => box(0.04, 2.8, 0.05, PAL.honey, x, 1, z + 0.13)), box(2.5, 0.45, 0.6, wood, 0, 0, z + 0.35), box(2.4, 0.12, 0.55, PAL.wine, 0, 0.45, z + 0.35), at(P.bookStack(rng, 5), 0.8, 0.57, z + 0.35));
  // ladder
  st.add([-0.22, 0.22].map(k => beam([2.6 + k, 0, -1.9], [2.6 + k, 2.2, -2.6], 0.05, PAL.honey)), rep(7, i => box(0.44, 0.04, 0.05, PAL.honey, 2.6, 0.25 + i * 0.28, -1.98 - i * 0.09)));
  // reading table with green lamps
  const bl = (x, q) => group(cyl(0.09, 0.1, 0.03, PAL.mustard, x, 0.77, q, 8), box(0.025, 0.32, 0.025, PAL.mustard, x, 0.78, q), box(0.42, 0.09, 0.16, PAL.leaf, x, 1.08, q), box(0.36, 0.03, 0.12, PAL.glow, x, 1.06, q, { glow: 1.3 }));
  st.add(at(P.rug({ w: 7.2, d: 3.3, color: PAL.wine, edge: PAL.honey }), -0.1, 0, 0.9), at(P.table({ w: 5.2, d: 1.1, h: 0.77, color: wood }), -0.3, 0, 0.9), bl(-1.3, 0.85), bl(1.1, 0.85), at(P.bookStack(rng, 5), -0.15, 0.77, 0.75), at(P.bookStack(rng, 3), 1.9, 0.77, 1.05), at(P.bookStack(rng, 6), -2.4, 0.77, 0.7), at(openBook(), -0.7, 0.78, 0.68), at(openBook(), 0.55, 0.78, 0.68), at(laptop(), -1.9, 0.78, 0.75, PI));
  const seats = [[-0.7, 0], [0.55, 0], [-1.9, 0], [1.7, 0]].map(([x]) => { st.add(at(P.chair({ color: PAL.honey, seat: PAL.wine }), x, 0, 0.12)); return mk(x, 0.12, 0, 'sit'); });
  st.add(at(armchair(PAL.moss), 4.1, 0, 0.1, -0.8), at(stool(wood, 0.5), 3.2, 0, 0.5), at(P.bookStack(rng, 3), 3.2, 0.5, 0.5), at(P.lamp({ h: 1.6, shade: PAL.butter }), 4.8, 0, -0.7), at(group(box(0.9, 0.05, 0.45, wood, 0, 0.3, 0), box(0.9, 0.05, 0.45, wood, 0, 0.75, 0), box(0.05, 0.9, 0.45, wood, -0.45, 0.05, 0), box(0.05, 0.9, 0.45, wood, 0.45, 0.05, 0), rep(7, i => box(0.09, 0.26, 0.3, pick(rng, [PAL.coral, PAL.teal, PAL.mustard, PAL.navy, PAL.cream]), -0.33 + i * 0.11, 0.8, 0)), rep(5, i => box(0.1, 0.27, 0.3, pick(rng, [PAL.coral, PAL.teal, PAL.mustard]), -0.33 + i * 0.12, 0.35, 0))), -3.9, 0, 0.6, 0.5));
  if (!night) st.add(sunPatch(ctx, 0.2, -1.6, 2, 1.4));
  st.add(rep(10, () => ball(0.02, PAL.butter, range(rng, -1.5, 2), range(rng, 1.2, 3), range(rng, -2, 0), 0, { glow: 0.8 })));
  return st.end({ camera: { pos: [2.6, 3.2, 10.8], look: [0, 1.85, -0.6], fov: 26 }, marks: { main: seats[0], others: [seats[1], mk(2.9, -1.0, -0.5), seats[2], seats[3], mk(4.1, 0.1, -0.8, 'sit'), mk(-3.3, -1.6, 2.6)] }, lights: [{ x: -1.3, y: 1.5, z: 0.7, color: PAL.glow, intensity: 5, always: true }, { x: 1.1, y: 1.5, z: 0.7, color: PAL.glow, intensity: 5, always: true }, { x: 4.6, y: 2, z: -0.4, color: PAL.glow, intensity: 7 }],
    cameras: [{ name: 'BOOKEND CAM', pos: [-4.7, 1.7, 3.6], look: [0.3, 1.1, -0.4], fov: 34 }, { name: 'READING LAMP CAM', pos: [1.7, 1.4, 3.6], look: [-0.7, 1.0, -0.2], fov: 32 }] });
}
export const openBook = () => group([-1, 1].map(s => rot(box(0.17, 0.02, 0.24, PAL.white, s * 0.085, 0.015, 0), 0, 0, s * 0.12)), box(0.38, 0.012, 0.26, PAL.wine));

export const flask = (c, s = 1) => at(group(cyl(0.03, 0.12, 0.17, 0xdff1f3, 0, 0, 0, 8, { opacity: 0.35 }), cyl(0.028, 0.03, 0.1, 0xdff1f3, 0, 0.17, 0, 8, { opacity: 0.35 }), cyl(0.07, 0.11, 0.08, c, 0, 0.01, 0, 8, { glow: 0.45 })), 0, 0, 0, 0, s);
export const microscope = () => group(box(0.2, 0.04, 0.26, PAL.char), box(0.06, 0.32, 0.07, PAL.white, 0, 0.03, -0.09), rot(cyl(0.04, 0.04, 0.26, PAL.white, 0, 0.2, -0.02, 7), 0.35), box(0.15, 0.02, 0.15, PAL.char, 0, 0.14, 0.03));
function lab(ctx) {
  const { rng, night, skyColor } = ctx, c = pick(rng, [PAL.teal, PAL.denim, PAL.sage]), liq = [0x7de0b4, PAL.neon, PAL.mustard, 0x8fb8ff, PAL.coral], st = stage(ctx, shell({ wall: 0xe4e8df, low: c, floor: 0xcdd3cd, pat: 'tile', cap: PAL.white, s: 0.9 })), z = -2.98;
  // periodic table
  const cell = (i, j) => (i === 0 && j < 1) || (j < 1 && i === 9) || (j === 1 && (i < 2 || i > 6)) || j > 1; st.add(box(3.3, 1.5, 0.03, PAL.ink, 0.1, 1.55, z + 0.015), rep(60, k => { const i = k % 10, j = k / 10 | 0; return cell(i, j) && j < 5 ? box(0.27, 0.23, 0.02, [PAL.coral, PAL.mustard, PAL.sage, PAL.sky, PAL.lilac, PAL.rose][(i + (j > 3 ? 3 : 0)) / 2 | 0] ?? PAL.rose, -1.32 + i * 0.315, 2.72 - j * 0.27, z + 0.035) : null; }));
  // fume hood right, shelf left
  st.add(at(group(box(1.9, 0.9, 0.8, tint(c, -0.05)), box(1.9, 1.5, 0.1, PAL.fog, 0, 0.9, -0.35), box(0.12, 1.5, 0.8, PAL.fog, -0.9, 0.9, 0), box(0.12, 1.5, 0.8, PAL.fog, 0.9, 0.9, 0), box(1.9, 0.5, 0.85, PAL.fog, 0, 2.2, 0), box(1.6, 0.05, 0.5, 0xeafff2, 0, 2.15, 0, { glow: 0.8 }), box(1.7, 0.55, 0.02, 0xcfe8ee, 0, 1.65, 0.38, { opacity: 0.35 }), cyl(0.25, 0.25, 0.7, PAL.steel, 0, 2.65, 0, 8), at(flask(liq[0], 1.6), -0.4, 0.92, 0), at(flask(liq[1], 1.2), 0.25, 0.92, 0.1)), 3.6, 0, -2.5));
  st.add(at(cabinet(2.2, 0.9, 0.5, c, 4, 1, PAL.char), -3.8, 0, -2.7), rep(2, i => [box(2.2, 0.05, 0.3, PAL.white, -3.8, 1.55 + i * 0.5, -2.82), rep(8, k => cyl(0.05 + rng() * 0.03, 0.08, range(rng, 0.14, 0.28), pick(rng, [PAL.rust, PAL.teal, PAL.butter, PAL.white, PAL.leaf]), -4.72 + k * 0.265, 1.6 + i * 0.5, -2.82, 7))]), at(microscope(), -4.3, 0.95, -2.65), at(molecule(), -3.2, 0.95, -2.65));
  // main bench
  const bench = (x, q, w) => st.add(at(cabinet(w, 0.84, 0.8, tint(c, 0.05), Math.round(w / 0.7), 1, PAL.char), x, 0, q));
  bench(-0.6, 0.55, 3.8); bench(3.6, 0.9, 2);
  st.add(at(flask(liq[2], 1.4), -0.05, 0.9, 0.4), at(flask(liq[1]), 0.3, 0.9, 0.6), at(flask(liq[3], 1.7), 0.75, 0.9, 0.35), at(microscope(), -1.95, 0.9, 0.5, 0.5), at(papers(rng, 4), -1.2, 0.9, 0.7), rep(5, i => [cyl(0.025, 0.02, 0.18, liq[i], -1.55 + i * 0.075, 0.95, 0.25, 6, { glow: 0.4 })]), box(0.45, 0.05, 0.1, PAL.oak, -1.4, 0.98, 0.25), box(0.02, 0.6, 0.02, PAL.steel, 0.95, 0.9, 0.35), beam([0.95, 1.4, 0.35], [0.72, 1.4, 0.35], 0.02, PAL.steel), beam([0.75, 1.3, 0.35], [0.1, 1.2, 0.4], 0.025, 0xdff1f3, { opacity: 0.6 }), at(laptop(), 3.2, 0.9, 0.95, PI - 0.4), at(flask(liq[4], 1.3), 3.95, 0.9, 0.8), at(microscope(), 4.35, 0.9, 1, -0.5));
  for (const x of [-1.9, 2.9]) st.add(at(stool(PAL.oak, 0.6), x, 0, 1.6));
  const bub = rep(4, () => live(ball(0.03, liq[3], 0, 0, 0, 0, { glow: 0.6 }))); st.add(bub); st.anim(t => bub.forEach((b, i) => { const u = (t * 0.6 + i / 4) % 1; b.position.set(0.75 + Math.sin(i * 5 + t * 3) * 0.05, 1.1 + u * 0.55, 0.35); b.scale.setScalar(0.03 * (1 - u * 0.6)); }));
  steam(st, -0.05, 1.3, 0.4, { color: liq[2], opacity: 0.3 }); steam(st, 3.2, 1.35, -2.5, { color: liq[0], opacity: 0.35 });
  st.add(at(skeleton(), 2.05, 0, -2.45, 0.1), at(clock(st, ctx), 2.2, 2.75, z), at(pane(ctx, { sky: skyColor, night, w: 1.7, h: 1.3 }), -5.28, 1.4, 0.4, PI / 2), rail(10.6, 0.4, 3.3, PAL.steel), at(tube(2), -1.8, 3.3, 0.4), at(tube(2), 2.2, 3.3, 0.4));
  return st.end({ marks: { main: mk(-0.4, -0.35, 0.15), others: [mk(0.7, -0.4, -0.5), mk(-1.95, -0.35, 0.3), mk(3.5, 0.0, 0), mk(3.4, -1.5, PI - 0.2), mk(-3.6, -1.8, 2.7), mk(4.4, 0, -0.3)] }, lights: [{ x: 0.3, y: 1.9, z: 0.9, color: 0xc8ffe6, intensity: 4, always: true }, { x: -1.8, y: 2.7, z: 0.4, color: 0xfff3dc, intensity: 8 }, { x: 2.6, y: 2.7, z: 0.2, color: 0xfff3dc, intensity: 7 }],
    cameras: [{ name: 'BEAKER CAM', pos: [2, 1.35, 3.3], look: [-0.5, 1.15, -0.5], fov: 32 }, { name: 'FUME HOOD CAM', pos: [-4.6, 2.8, 3.8], look: [0.6, 0.9, -0.8], fov: 34 }] });
}
const molecule = () => group([[0, 0.12, 0, PAL.coral], [0.18, 0.28, 0.05, PAL.white], [-0.16, 0.3, 0, PAL.white], [0.02, 0.46, 0, PAL.teal], [0.2, 0.56, 0, PAL.white]].map(([x, y, q, k]) => ball(k === PAL.white ? 0.06 : 0.09, k, x, y, q, 1)), beam([0, 0.12, 0], [0.18, 0.28, 0.05], 0.025, PAL.char), beam([0, 0.12, 0], [-0.16, 0.3, 0], 0.025, PAL.char), beam([-0.16, 0.3, 0], [0.02, 0.46, 0], 0.025, PAL.char), beam([0.02, 0.46, 0], [0.2, 0.56, 0], 0.025, PAL.char));
const skeleton = () => { const b = PAL.cream; return group(cyl(0.2, 0.22, 0.04, PAL.char, 0, 0, 0, 8), box(0.03, 1.6, 0.03, PAL.char, 0, 0, -0.08), ball(0.12, b, 0, 1.68, 0, 1), box(0.12, 0.07, 0.12, b, 0, 1.52, 0.03), box(0.03, 0.02, 0.02, PAL.ink, -0.05, 1.68, 0.115), box(0.03, 0.02, 0.02, PAL.ink, 0.05, 1.68, 0.115), box(0.04, 0.55, 0.04, b, 0, 0.98, 0), rep(4, i => box(0.32 - i * 0.02, 0.03, 0.17, b, 0, 1.4 - i * 0.075, 0.02)), box(0.26, 0.1, 0.12, b, 0, 0.9, 0), [-1, 1].map(s => [beam([s * 0.18, 1.42, 0], [s * 0.24, 1.1, 0], 0.035, b), beam([s * 0.24, 1.1, 0], [s * 0.22, 0.82, 0.06], 0.03, b), beam([s * 0.09, 0.9, 0], [s * 0.1, 0.5, 0.02], 0.045, b), beam([s * 0.1, 0.5, 0.02], [s * 0.1, 0.1, 0], 0.04, b), box(0.07, 0.04, 0.17, b, s * 0.1, 0.07, 0.04)])); };

export const roundTable = (r = 0.6, c = PAL.oak, h = 0.75) => group(cyl(r, r, 0.05, c, 0, h - 0.05, 0, 12), cyl(0.05, 0.05, h - 0.05, PAL.char, 0, 0, 0, 6), cyl(0.12, r * 0.6, 0.05, PAL.char, 0, 0, 0, 8));
function uniCafeteria(ctx) {
  const { rng, night } = ctx, acc = pick(rng, [PAL.coral, PAL.teal, PAL.mustard]), st = stage(ctx, shell({ w: 11, h: 3.7, wall: 0xe8ddc8, floor: 0xb9b1a0, pat: 'tile', s: 1.1, cap: PAL.char, low: null })), z = -3;
  // glass wall onto the quad
  st.add(box(6.6, 3.1, 0.03, night ? 0x33426e : ctx.skyColor, -1.9, 0.3, z + 0.02, { glow: night ? 0.3 : 0.75 }), box(6.6, 0.55, 0.04, night ? tint(grassOf(ctx), -0.3) : grassOf(ctx), -1.9, 0.3, z + 0.03), rep(5, i => { const x = -4.7 + i * 1.4 + rng() * 0.5; return [rot(cyl(0.38, 0.38, 0.02, tint(leafOf(ctx, rng), night ? -0.1 : 0), x, 1.35, z + 0.04, 9), PI / 2), box(0.08, 0.6, 0.02, PAL.bark, x, 0.75, z + 0.04)]; }), rep(5, i => box(0.08, 3.2, 0.12, PAL.char, -5.2 + i * 1.65, 0.25, z + 0.07)), box(6.7, 0.08, 0.12, PAL.char, -1.9, 2.5, z + 0.07), box(6.7, 0.3, 0.14, PAL.char, -1.9, 0, z + 0.07));
  // coffee bar
  st.add(box(3.4, 1.02, 0.7, acc, 3.6, 0, -1.7), box(3.5, 0.06, 0.8, PAL.oak, 3.6, 1.02, -1.7), rep(7, i => box(0.04, 0.95, 0.02, tint(acc, -0.07), 2.1 + i * 0.5, 0.03, -1.34)), at(board(3, 1, PAL.ink, PAL.oak), 3.6, 2.1, z), at(text('COFFEE', 0.26, PAL.butter), 3.6, 2.7, z + 0.07), at(text('ESSAYS EXTRA', 0.12, PAL.white), 3.6, 2.35, z + 0.07), at(cabinet(3.2, 0.9, 0.4, PAL.walnut, 4, 1, PAL.steel), 3.6, 0, -2.78), at(espresso(), 4.4, 1.08, -1.75), at(group(box(0.8, 0.4, 0.4, 0xcfe8ee, 0, 0, 0, { opacity: 0.3 }), box(0.76, 0.03, 0.36, PAL.oak), rep(4, i => ball(0.08, pick(rng, [PAL.honey, PAL.rose, PAL.walnut]), -0.27 + i * 0.18, 0.09, 0, 0))), 2.9, 1.08, -1.7), rep(6, i => at(P.mug(pick(rng, [PAL.white, PAL.butter, PAL.mint])), 2.4 + i * 0.14, 0.95, -2.78)));
  steam(st, 4.4, 1.6, -1.6);
  const T = [[-0.9, 0.95, 0.72], [-3.7, 0.3, 0.66], [2.9, 1.3, 0.66]], seats = [];
  T.forEach(([x, q, r], k) => { st.add(at(roundTable(r, k ? PAL.cream : PAL.oak), x, 0, q)); for (const a of [0.45, 5.4, 1.9, 4.2]) { const s = mk(x - Math.sin(a) * (r + 0.32), q - Math.cos(a) * (r + 0.32), a, 'sit'); st.add(at(P.chair({ color: k % 2 ? PAL.oak : acc, seat: PAL.cream }), s.x, 0, s.z, a)); seats.push(s); } const on = rng() < 0.5 ? laptop() : openBook(); st.add(!(ctx.meal && !k) && at(on, x - 0.2, 0.76, q - 0.3, PI + 0.3), at(P.mug(pick(rng, [PAL.coral, PAL.white, PAL.mustard])), x + 0.25, 0.76, q), ctx.meal && !k ? serveAt(ctx, seats[0], 0.76, 0.62) : at(dish(rng, acc), x + 0.05, 0.76, q + 0.3, 0.5)); });
  st.add(at(P.plant({ h: 1.7, pot: PAL.cream }), -4.9, 0, -2.3), at(P.plant({ h: 1.3, pot: PAL.clay }), 1.5, 0, -2.4), at(P.plant({ h: 1.5, pot: PAL.char }), 4.9, 0, 0.2), rail(11, 0.5, 3.7, PAL.char), [-3.7, -2.3, -0.9, 0.5, 1.9, 3.3].map((x, i) => at(pendant([acc, PAL.butter, PAL.cream][i % 3], i > 4 ? 0.25 : 0.5 + (i % 3) * 0.28, 0.22), x, 3.7, 0.5)));
  st.add(rot(at(cork(rng, 1.8, 1.2), -5.47, 1.4, 1), 0, PI / 2));
  return st.end({ camera: { pos: [2.8, 3.2, 10.2], look: [0, 1.55, -0.4], fov: 26 }, marks: { main: seats[0], others: [seats[1], seats[3], seats[2], mk(3.3, -2.3, 0), seats[4], seats[5], seats[8], seats[9], seats[7], mk(1.6, -1.1, 1.8)] }, lights: [{ x: -1, y: 2.1, z: 0.6, color: PAL.glow, intensity: 8 }, { x: 3.4, y: 2.3, z: -0.8, color: PAL.glow, intensity: 8 }, { x: -3.7, y: 2.2, z: 0.5, color: PAL.glow, intensity: 6 }],
    cameras: [{ name: 'NAPKIN CAM', pos: [1.2, 1.4, 3.8], look: [-1.2, 1, -0.3], fov: 34 }, { name: 'PLANT POT CAM', pos: [-4.7, 2.6, 4.4], look: [0.4, 1, -0.6], fov: 34 }] });
}
export const espresso = () => group(box(0.7, 0.42, 0.4, PAL.steel), box(0.72, 0.06, 0.42, PAL.char, 0, 0.42, 0), box(0.6, 0.14, 0.02, PAL.wine, 0, 0.26, 0.2), [-0.18, 0.18].map(x => [box(0.05, 0.05, 0.16, PAL.char, x, 0.2, 0.26), cyl(0.04, 0.035, 0.06, PAL.white, x, 0.02, 0.24, 7)]), rep(4, i => cyl(0.04, 0.035, 0.06, PAL.white, -0.24 + i * 0.15, 0.48, 0, 7)));
export const capHat = (c, tassel = PAL.butter) => group(box(0.34, 0.03, 0.34, c, 0, 0.08, 0), cyl(0.12, 0.13, 0.09, c, 0, 0, 0, 7), box(0.02, 0.14, 0.02, tassel, 0.17, -0.03, 0.1));

function graduation(ctx) {
  const { rng, night } = ctx, c = pick(rng, [PAL.wine, PAL.navy, PAL.pine, PAL.plum]), st = stage(ctx, outdoors(ctx)), stn = 0xe6d8bd;
  // columned hall
  st.add(box(13, 4.4, 4, stn, 0, 0, -10), box(6.4, 0.5, 6, tint(stn, -0.04), 0, 0, -8.6), box(6.6, 0.55, 1.2, stn, 0, 4.4, -7), tri(6.8, 1.5, 1.3, tint(stn, 0.03), 0, 4.95, -7), rep(6, i => [cyl(0.22, 0.27, 3.9, PAL.white, -2.75 + i * 1.1, 0.5, -6.7, 8), box(0.62, 0.14, 0.62, PAL.white, -2.75 + i * 1.1, 4.3, -6.7), box(0.62, 0.12, 0.62, PAL.white, -2.75 + i * 1.1, 0.45, -6.7)]), box(1.1, 2.4, 0.1, PAL.walnut, 0, 0.5, -7.98), at(text('UNIVERSITAS', 0.3, PAL.honey), 0, 4.52, -6.38), [-5.6, -4.4, 4.4, 5.6].map(x => [1, 2.9].map(y => [box(0.8, 1.2, 0.05, PAL.white, x, y, -7.98), box(0.64, 1.04, 0.05, night ? PAL.glow : PAL.sky, x, y + 0.08, -7.96, { glow: night ? 0.8 : 0.2 })])), cyl(1.1, 1.2, 0.9, stn, 0, 4.4, -10, 10), ball(1.15, PAL.teal, 0, 5.4, -10, 1));
  st.add(rep(4, i => at(sTree(ctx, rng, range(rng, 3.4, 4.6)), [-9.4, -7.4, 7.6, 9.6][i], 0, [-5, -7, -7, -4.6][i])), slab(2.6, 9, snowy(ctx) ? 0xd4d4ce : 0xd9c6a2, 0, 0.02, -0.5 + 4), tufts(ctx, 24, -12, 12, -5, -2.6));
  // stage
  st.add(box(8.4, 0.5, 2.6, PAL.walnut, 0, 0, -1.8), box(8.5, 0.06, 2.7, PAL.honey, 0, 0.46, -1.8), box(8.4, 0.34, 0.03, c, 0, 0.06, -0.46), rep(2, i => box(1.4, 0.17 + i * 0.17, 0.35, PAL.oak, 0, 0, 0.1 - i * 0.3)));
  st.add([-3.9, 3.9].map(x => box(0.12, 3.4, 0.12, PAL.white, x, 0.5, -2.9)), box(7.8, 0.95, 0.06, c, 0, 2.75, -2.9), box(7.8, 0.07, 0.08, PAL.butter, 0, 2.78, -2.9), at(text(pick(rng, ['CONGRATULATIONS', 'CLASS OF THE YEAR', 'WELL DONE GRADS']), 0.38, PAL.butter), 0, 3.03, -2.86));
  st.add(rep(22, i => { const a = PI * i / 21; return [-4.3, 4.3].map(x => i < 9 ? ball(0.19, [c, PAL.butter, PAL.white][i % 3], x + Math.sin(i * 1.9) * 0.12, 0.6 + i * 0.3, -2.7, 1) : null); }));
  st.add(at(group(box(0.7, 1.1, 0.45, PAL.walnut), rot(box(0.8, 0.05, 0.55, PAL.oak, 0, 1.12, 0), 0.2), at(redShield(c), 0, 0.5, 0.24), box(0.02, 0.3, 0.02, PAL.char, 0, 1.15, 0)), -1.9, 0.52, -1.35, 0.3), at(group(P.table({ w: 1, d: 0.5, h: 0.7, color: c }), rep(7, i => rot(cyl(0.035, 0.035, 0.34, PAL.white, -0.4 + i * 0.12, 0.74, 0, 6), PI / 2, 0, 0))), 2.5, 0.52, -2));
  const aud = [];
  for (const [q, xs] of [[1.5, [-4.4, -3.5, -2.6, -1.7, 1.7, 2.6, 3.5, 4.4]], [2.6, [-4.9, -4, -3.1, -2.2, 2.2, 3.1, 4, 4.9]]]) for (const x of xs) { const ry = PI - x * 0.05; st.add(at(P.chair({ color: PAL.white }), x, 0, q, ry)); if (rng() < 0.4) st.add(at(capHat(c), x, 0.46, q)); else aud.push(mk(x, q, ry, 'sit')); }
  const conf = rep(6, i => { const r2 = 0.05; const m = live(group()); const col = [PAL.butter, PAL.coral, PAL.white, c, PAL.sky, PAL.rose][i], pts = group(...rep(9, () => rot(box(r2, 0.01, r2, col, range(rng, -4.5, 4.5), range(rng, 0, 4), range(rng, -2.6, 0.6)), rng() * 3, rng() * 3, 0))); m.add(oneMesh(pts, col)); st.add(m); return m; });
  st.anim(t => conf.forEach((m, i) => { m.position.set(Math.sin(t * 0.7 + i) * 0.25, 3.6 - ((t * 0.55 + i * 0.7) % 4.2), 0); }));
  const caps = rep(3, i => { const m = live(capHat(c)); st.add(m); return m; }); st.anim(t => caps.forEach((m, i) => { const u = (t * 0.4 + i * 0.33) % 1; m.position.set(2.2 + i * 0.9, 1.4 + Math.sin(u * PI) * 2, 0.9 + i * 0.3); m.rotation.set(u * 5, u * 6 + i, 0); }));
  st.add([-6.2, 6.2].map(x => [box(0.06, 4.6, 0.06, PAL.steel, x, 0, -3.4), at(flag(st, c, 1.1, 0.65), x, 3.85, -3.4)]));
  return st.end({ indoor: false, camera: { pos: [2.6, 3, 11.4], look: [0, 1.75, -1.4], fov: 26 }, marks: { main: mk(0.1, -1.2, 0.15, undefined, 0.52), others: [mk(1.1, -1.3, -0.6, undefined, 0.52), mk(-1.9, -1.95, 0.3, undefined, 0.52), mk(-3.2, -1.7, 0.5, undefined, 0.52), mk(3.5, -1.4, -0.4, undefined, 0.52), ...aud.slice(0, 7)] },
    lights: [{ x: 0, y: 3.4, z: -0.6, color: PAL.glow, intensity: 12 }, { x: 0, y: 3, z: -5.6, color: PAL.glow, intensity: 10 }],
    cameras: [{ name: 'LECTERN CAM', pos: [-3.6, 1.7, 2.4], look: [0.8, 1.6, -1.6], fov: 34 }, { name: 'TASSEL CAM', pos: [3.4, 1.6, 6.4], look: [-0.2, 1.6, -1.6], fov: 30 }] });
}
/** Fuse a group of one colour into a single mesh, for animated swarms. */
export function oneMesh(g, color, opts) {
  g.updateMatrixWorld(true); const pos = [], nor = [], v = new THREE.Vector3(), N = new THREE.Matrix3();
  g.traverse(o => { if (!o.isMesh) return; const G = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = G.attributes.position, q = G.attributes.normal; N.getNormalMatrix(o.matrixWorld); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(q, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z); } });
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return new THREE.Mesh(G, mat(color, opts));
}

// ── health ────────────────────────────────────────────────────────────────
const trolley = (rng, c = PAL.fog) => group(box(0.75, 0.04, 0.45, PAL.steel, 0, 0.82, 0), box(0.75, 0.04, 0.45, PAL.steel, 0, 0.3, 0), [-1, 1].map(a => [-1, 1].map(b => box(0.03, 0.84, 0.03, PAL.steel, a * 0.36, 0, b * 0.2))), box(0.3, 0.12, 0.25, c, -0.15, 0.34, 0), rep(4, i => cyl(0.03, 0.035, range(rng, 0.09, 0.18), [PAL.coral, PAL.sky, PAL.white, PAL.mustard][i], -0.26 + i * 0.1, 0.86, -0.08, 6)), box(0.2, 0.03, 0.14, PAL.mint, 0.22, 0.86, 0.05));
const waitChair = (c, n = 3) => group(rep(n, i => [box(0.5, 0.06, 0.46, c, (i - (n - 1) / 2) * 0.62, 0.4, 0), box(0.5, 0.45, 0.05, c, (i - (n - 1) / 2) * 0.62, 0.52, -0.23)]), box(n * 0.62, 0.05, 0.06, PAL.steel, 0, 0.34, 0), [-1, 1].map(s => [box(0.05, 0.36, 0.05, PAL.steel, s * (n * 0.31 - 0.2), 0, 0), box(0.05, 0.03, 0.5, PAL.steel, s * (n * 0.31 - 0.2), 0, 0)]));

function hospital(ctx) {
  const { rng, night, skyColor } = ctx, c = pick(rng, [PAL.teal, 0x6b9fa8, PAL.sage]), st = stage(ctx, shell({ w: 11, wall: 0xe9ece4, low: tint(c, 0.12), lowH: 1.2, floor: 0xd8ddd6, pat: 'tile', s: 0.95 })), z = -2.98;
  st.add(slab(11, 0.16, PAL.coral, 0, 0.012, 1.95), slab(11, 0.1, c, 0, 0.012, 2.2), box(11, 0.1, 0.03, PAL.coral, 0, 1.45, z + 0.02));
  // reception
  st.add(box(3.4, 1.05, 0.6, PAL.white, -2.4, 0, -1.7), box(3.5, 0.06, 0.75, PAL.oak, -2.4, 1.05, -1.7), box(3.4, 0.3, 0.02, c, -2.4, 0.35, -1.39), at(redCross(0.42), -2.4, 0.28, -1.36), at(monitor(), -3.1, 1.11, -1.75, PI + 0.4), at(papers(rng, 5), -2.1, 1.11, -1.6), at(vase(rng), -1.2, 1.11, -1.65), at(cabinet(3.2, 0.9, 0.35, PAL.fog, 5, 2), -2.4, 0, -2.78), rep(12, i => box(0.09, 0.3, 0.24, [PAL.coral, PAL.teal, PAL.butter, PAL.navy][rng() * 4 | 0], -3.7 + i * 0.1, 0.9, -2.8)));
  st.add(at(sign('EMERGENCY', 0.3, PAL.white, 0xc9503f, { glow: 0.7 }), -2.4, 2.3, z + 0.03), at(clock(st, ctx), -4.55, 2.55, z));
  st.add(at(swingDoors(tint(c, 0.1)), 1.25, 0, z), at(sign('ICU', 0.18, PAL.white, c, { glow: 0.4 }), 1.25, 2.55, z));
  // gurney, bay curtain, monitor
  const ga = 1.15, gx = 0.85, gz = 0.35; st.add(at(wardBed({ blanket: tint(c, 0.15) }), gx, 0, gz, ga));
  st.add(at(ivStand(), -0.35, 0, -0.75), at(heartMonitor(st, 0.72), 2.15, 0, -1.25, -0.25), at(trolley(rng), 0.2, 0, -1.5, 0.1));
  st.add(box(0.05, 0.05, 3.4, PAL.steel, 3.25, 2.55, -1.3), rot(at(drape(1.7, 2.1, PAL.mint), 3.25, 0.42, -2.1), 0, PI / 2), at(wardBed({ blanket: PAL.butter }), 4.45, 0, -1.55, 0));
  // waiting area
  st.add(at(waitChair(PAL.coral), -4.6, 0, 0.7, PI / 2), at(P.plant({ h: 1.3 }), -4.9, 0, 2.1), at(vending(rng, c), 4.95, 0, 1.2, -PI / 2), at(group(box(0.5, 0.06, 0.5, PAL.wine, 0, 0.46, 0), box(0.5, 0.5, 0.05, PAL.wine, 0, 0.55, -0.25), [-1, 1].map(s => [box(0.05, 0.05, 0.4, PAL.steel, s * 0.27, 0.74, -0.05), box(0.04, 0.3, 0.04, PAL.steel, s * 0.25, 0.94, -0.28), box(0.05, 0.05, 0.14, PAL.char, s * 0.25, 1.2, -0.34)]), [-1, 1].map(s => [rot(cyl(0.3, 0.3, 0.04, PAL.ink, s * 0.3 + 0.02, 0.3, -0.05, 12), 0, 0, PI / 2), rot(cyl(0.24, 0.24, 0.05, PAL.fog, s * 0.3 + 0.025, 0.3, -0.05, 12), 0, 0, PI / 2)]), box(0.4, 0.04, 0.2, PAL.steel, 0, 0.12, 0.4)), -2.7, 0, 1.3, 0.9), at(pane(ctx, { sky: skyColor, night, w: 1.6, h: 1.1 }), -5.48, 1.65, 0.7, PI / 2));
  st.add(rail(11, 0.2, 3.3, PAL.fog), at(tube(2.2), -2.4, 3.3, 0.2), at(tube(2.2), 1.9, 3.3, 0.2));
  const bk = live(box(0.26, 0.12, 0.16, 0xff6a4d, 1.25, 2.95, z + 0.1, { glow: 1.2 })); st.add(bk); st.anim(t => { bk.scale.y = Math.sin(t * 5) > 0 ? 0.12 : 0.05; });
  return st.end({ marks: { main: mk(gx, gz, ga, 'lie', LIE), others: [mk(-0.6, 0.95, 1.75), mk(0.35, -0.95, 0.45), mk(-4.6, 0.7, PI / 2, 'sit'), mk(-4.6, 0.08, PI / 2, 'sit'), mk(-2.5, -2.3, 0.1), mk(3.1, 0.6, -1.5), mk(-4.6, 1.32, PI / 2, 'sit')] }, lights: [{ x: 1, y: 2.7, z: 0.6, color: 0xeaf6ff, intensity: 9 }, { x: -2.6, y: 2.4, z: -0.4, color: 0xffeede, intensity: 7 }, { x: 4.3, y: 2.2, z: -0.8, color: PAL.glow, intensity: 4 }],
    cameras: [{ name: 'EXIT SIGN CAM', pos: [-4.7, 3.1, 4.4], look: [0.8, 0.8, -0.4], fov: 32 }, { name: 'IV DRIP CAM', pos: [3.4, 2.2, 3.4], look: [0.2, 0.8, -0.1], fov: 32 }] });
}

function hospitalRoom(ctx) {
  const { rng, night, skyColor } = ctx, c = pick(rng, [PAL.sage, PAL.sky, PAL.peach]), st = stage(ctx, shell({ w: 9.8, wall: tint(c, 0.14, -0.1), low: tint(c, -0.05), floor: 0xcfc4ae, pat: 'tile', s: 0.95 })), z = -2.98;
  const a = 1.1, x = -0.75, q = 0.1; st.add(at(wardBed({ blanket: pick(rng, [PAL.mint, PAL.sky, PAL.butter]) }), x, 0, q, a));
  st.add(at(heartMonitor(st, 0.9), -0.9, 0, -1.75, 0.15), at(ivStand(), -2.3, 0, -1.2), at(cabinet(0.55, 0.62, 0.5, PAL.white, 1, 2, PAL.oak), -2.75, 0, 0.7, 0.5), at(vase(rng), -2.8, 0.67, 0.65), at(P.mug(PAL.sky), -2.6, 0.67, 0.8));
  st.add(at(pane(ctx, { sky: skyColor, night, w: 2.4, h: 1.5, curtains: PAL.peach }), 2.1, 1.15, z), at(skyline(ctx, { w: 2.2, n: 5, h: [0.25, 0.8] }), 2.1, 1.16, z + 0.05, 0, 1));
  st.g.children.at(-1).scale.z = 0.02;
  st.add(at(armchair(pick(rng, [PAL.teal, PAL.mustard, PAL.rose])), 1.55, 0, -0.55, -0.85), at(P.chair({ color: PAL.oak, seat: PAL.coral }), 1.85, 0, 1.25, -1.6), sunPatch(ctx, 1.9, -1.8, 1.8, 1.1), at(balloons(st, rng, 4), 3.05, 0, -1.5), at(cabinet(1.3, 0.8, 0.45, PAL.oak, 2, 1, PAL.white), 4.1, 0, -2.7), at(bouquet(rng, 9), 3.8, 0.85, -2.65, 0, 1.4), at(teddy(PAL.honey), 4.4, 0.85, -2.6, -0.4), rep(4, i => rot(at(box(0.2, 0.28, 0.02, pick(rng, [PAL.rose, PAL.butter, PAL.sky, PAL.white])), 3.5 + i * 0.27, 1.5 + (i % 2) * 0.1, z + 0.03), 0, 0, (i % 2 ? 0.1 : -0.08))));
  st.add(box(0.05, 0.05, 4.2, PAL.steel, -3.35, 2.6, -0.8), rot(at(drape(1.5, 2.15, PAL.mint), -3.35, 0.42, -2.1), 0, PI / 2), at(P.tv({ w: 1.2 }), -4.8, 1.9, 1.2, PI / 2), at(clock(st, ctx), -2.1, 2.6, z), at(sign('ROOM ' + (100 + (rng() * 300 | 0)), 0.17, PAL.white, tint(c, -0.2)), -0.75, 2.45, z), at(tube(1.5), 1, 3.3, 0.2), rail(9.8, 0.2, 3.3, PAL.white), at(redCross(0.3), 0.3, 2.45, z + 0.04), at(P.door({ color: PAL.oak }), 4.86, 0, 0.6, -PI / 2), at(trolley(rng), 3.4, 0, 1.6, 0.4));
  steam(st, -2.6, 0.8, 0.8, { n: 2, h: 0.35, r: 0.04 }); bedTray(ctx, st);
  return st.end({ camera: { pos: [2.6, 2.95, 8.9], look: [-0.15, 1.3, -0.4], fov: 26 }, marks: { main: mk(x, q, a, 'lie', LIE), others: [mk(1.55, -0.5, -0.85, 'sit'), mk(1.85, 1.25, -1.6, 'sit'), mk(0.45, -1.35, -0.6), mk(-1.6, 1.5, 2.4), mk(3.0, -0.3, -1.1)] }, lights: [{ x: -1.6, y: 2.3, z: -0.8, color: PAL.glow, intensity: 6 }, { x: 2.2, y: 2, z: -0.6, color: PAL.peach, intensity: 5 }, { x: -0.6, y: 1.7, z: -1.2, color: 0x7dffa8, intensity: 1.4, always: true }],
    cameras: [{ name: 'TV SET CAM', pos: [-4.5, 2.7, 0.9], look: [0.4, 0.7, -0.2], fov: 32 }, { name: 'BEDSIDE CAM', pos: [1.9, 1.4, 3.5], look: [-1, 0.95, -0.2], fov: 32 }] });
}

function delivery(ctx) {
  const { rng, night, skyColor } = ctx, c = pick(rng, [PAL.rose, 0xe3b79d, PAL.lilac]), st = stage(ctx, shell({ w: 10, wall: tint(c, 0.13), low: c, floor: 0xc9a986, cap: PAL.white })), z = -2.98;
  const a = 1.0, x = -0.9, q = 0.15; st.add(at(P.rug({ w: 5, d: 3, color: tint(c, 0.08) }), -0.2, 0, 0.5), at(wardBed({ blanket: PAL.butter }), x, 0, q, a), at(heartMonitor(st, 0.72), -2.6, 0, -1.6, 0.4), at(ivStand(), -1.7, 0, -1.7));
  // bassinet under a warmer
  st.add(at(group(box(0.95, 0.5, 0.6, PAL.white, 0, 0.3, 0), box(1.0, 0.04, 0.65, PAL.oak, 0, 0.8, 0), box(0.85, 0.09, 0.5, PAL.mint, 0, 0.84, 0), box(0.95, 0.24, 0.02, 0xd8eef2, 0, 0.84, 0.31, { opacity: 0.35 }), box(0.95, 0.24, 0.02, 0xd8eef2, 0, 0.84, -0.31, { opacity: 0.35 }), box(0.3, 0.07, 0.2, PAL.white, -0.24, 0.93, 0), box(0.07, 1.2, 0.07, PAL.steel, 0, 0.84, -0.36), box(0.85, 0.12, 0.3, PAL.fog, 0, 2.0, -0.2), box(0.75, 0.03, 0.2, 0xffa860, 0, 1.98, -0.2, { glow: 1.4 }), box(0.06, 0.3, 0.06, PAL.steel, -0.4, 0, 0), box(0.06, 0.3, 0.06, PAL.steel, 0.4, 0, 0)), 1.75, 0, -1.55, -0.15));
  st.add(at(pane(ctx, { sky: skyColor, night, w: 1.8, h: 1.4, curtains: PAL.cream }), 3.4, 1.2, z), at(balloons(st, rng, 6), 3.0, 0, -0.8), at(armchair(PAL.sage), 3.8, 0, 0.3, -1.0), at(teddy(PAL.honey), 4.1, 0.02, 1.3, -0.6, 1.5), sunPatch(ctx, 3.2, -1.5));
  st.add(rep(7, i => { const u = i / 6; return rot(at(group(ball(0.09, PAL.white, 0, 0, 0, 0), beam([0, 0.05, 0], [0, 0.4, 0], 0.01, PAL.white)), -1.4 + u * 2.8, 2.35 - Math.sin(u * PI) * 0.25, z + 0.12)); }), box(3, 0.03, 0.03, PAL.oak, 0, 2.74, z + 0.12));
  st.add(at(sign('HELLO', 0.32, PAL.white, tint(c, -0.12)), 0, 1.45, z), at(clock(st, ctx, 0.28), -3.3, 2.5, z), at(cabinet(1.9, 0.9, 0.45, PAL.white, 3, 1, PAL.oak), -3.9, 0, -2.7), rep(4, i => box(0.34, 0.09, 0.28, [PAL.mint, PAL.rose, PAL.butter, PAL.sky][i], -4.3, 0.95 + i * 0.09, -2.7)), at(vase(rng), -3.6, 0.95, -2.65), at(trolley(rng), 0.45, 0, -1.85), at(stool(PAL.teal, 0.5), 0.9, 0, 1.1));
  st.add(rail(10, 0.2, 3.3, PAL.white), at(group(box(0.05, 0.55, 0.05, PAL.steel, 0, -0.55, 0), rot(cyl(0.42, 0.5, 0.12, PAL.white, 0, -0.68, 0, 10), 0.25), rot(cyl(0.36, 0.36, 0.03, 0xfff0d0, 0, -0.7, 0, 10, { glow: 1 }), 0.25)), 0.1, 3.3, 0.2));
  const birth = (ctx.state?.age ?? 30) < 1; // newborn protagonist: main is the baby's spot in the bassinet
  const bed = mk(x, q, a, 'lie', LIE), side = mk(0.65, -0.55, -1.1);
  const crib = mk(1.75, -1.55, PI / 2 - 0.15, 'lie', 0.94);
  return st.end({ camera: { pos: [2.5, 2.9, 8.9], look: [0, 1.3, -0.4], fov: 26 }, marks: { main: birth ? crib : side, others: [bed, ...(birth ? [side] : []), mk(-2.1, 1.25, 2), mk(2.75, -0.5, -0.9), mk(3.75, 0.35, -1, 'sit'), mk(-3.4, -0.3, 1.4)] }, lights: [{ x: 1.7, y: 1.8, z: -1, color: 0xffa860, intensity: 5, always: true }, { x: -0.6, y: 2.5, z: 0.6, color: 0xfff0dc, intensity: 9 }, { x: 3.4, y: 2, z: 0, color: PAL.peach, intensity: 5 }],
    cameras: [{ name: 'WARMER CAM', pos: [4.2, 2.5, 3.6], look: [-0.5, 0.9, -0.4], fov: 32 }, { name: 'SURGERY LAMP CAM', pos: [-0.9, 3.2, 5], look: [0.1, 0.9, -0.5], fov: 32 }] });
}

function doctorOffice(ctx) {
  const { rng, night, skyColor } = ctx, c = pick(rng, [PAL.teal, PAL.denim, PAL.moss]), st = stage(ctx, shell({ w: 9.6, wall: 0xe6e3d3, low: tint(c, 0.14, -0.1), floor: PAL.honey })), z = -2.98;
  // examination couch, main sits on its edge
  st.add(at(group(box(1.95, 0.34, 0.72, PAL.white, 0, 0.1, 0), rep(3, i => box(0.58, 0.26, 0.02, PAL.fog, -0.63 + i * 0.63, 0.14, 0.365)), box(2.05, 0.22, 0.78, c, 0, 0.44, 0), box(1.7, 0.015, 0.5, PAL.white, 0.1, 0.665, 0), box(0.02, 0.35, 0.5, PAL.white, 0.95, 0.32, 0.0), rot(box(0.55, 0.12, 0.72, tint(c, 0.05), -0.86, 0.62, 0), 0, 0, -0.35)), -0.9, 0, -1.15, 0.12), box(0.6, 0.18, 0.35, PAL.steel, -0.6, 0, -0.42));
  st.add(box(0.85, 1.25, 0.04, PAL.white, 1.05, 1.35, z + 0.02), ['E', 'FP', 'TOZ', 'LPED'].map((s, i) => at(text(s, [0.3, 0.2, 0.14, 0.1][i], PAL.ink), 1.05, [2.22, 1.94, 1.73, 1.56][i], z + 0.045)), box(0.6, 0.02, 0.01, PAL.coral, 1.05, 1.48, z + 0.045));
  st.add(at(group(box(0.95, 1.35, 0.04, PAL.cream), ball(0.11, PAL.clay, 0, 1.13, 0.02, 1), box(0.32, 0.42, 0.03, PAL.clay, 0, 0.58, 0.02), [-1, 1].map(s => [box(0.1, 0.4, 0.03, PAL.clay, s * 0.24, 0.58, 0.02), box(0.13, 0.46, 0.03, PAL.clay, s * 0.09, 0.12, 0.02)]), ball(0.06, PAL.wine, 0.05, 0.86, 0.02, 0), box(0.1, 0.2, 0.02, PAL.rose, -0.08, 0.72, 0.04)), -0.9, 1.35, z + 0.02), at(pane(ctx, { sky: skyColor, night, w: 1.5, h: 1.3, curtains: PAL.sage }), -3.3, 1.2, z));
  st.add(at(skeleton(), 2.05, 0, -2.4, -0.15), at(desk(1.7, 0.8, PAL.walnut), 3.55, 0, -0.35, -PI / 2 + 0.1), at(monitor(), 3.6, 0.76, -0.85, -PI / 2 - 0.5), at(papers(rng, 4), 3.4, 0.76, -0.2, 1.4), at(P.lamp({ h: 0.5, shade: PAL.leaf }), 3.6, 0.76, 0.3), at(officeChair(PAL.char), 2.65, 0, -0.35, -1.9 + 0.5), at(P.chair({ color: PAL.oak, seat: c }), 3.1, 0, 1.35, -2.2));
  st.add(rep(4, i => box(0.36, 0.28, 0.03, [PAL.honey, PAL.walnut, PAL.char, PAL.honey][i], 2.95 + (i % 2) * 0.5, 1.7 + (i / 2 | 0) * 0.42, z + 0.02)), rep(4, i => box(0.29, 0.21, 0.02, PAL.white, 2.95 + (i % 2) * 0.5, 1.735 + (i / 2 | 0) * 0.42, z + 0.04)), at(cabinet(1.3, 0.95, 0.45, PAL.white, 2, 2, PAL.oak), 3.6, 0, -2.7), rep(5, i => cyl(0.07, 0.07, 0.18, [PAL.coral, PAL.white, PAL.butter, PAL.sky, PAL.mint][i], 3.15 + i * 0.22, 1.0, -2.7, 7)), at(clock(st, ctx), 4.2, 2.85, z));
  st.add(at(group(box(0.4, 0.08, 0.5, PAL.steel), box(0.07, 1.35, 0.07, PAL.steel, 0, 0.05, -0.2), box(0.55, 0.05, 0.05, PAL.white, 0.05, 1.32, -0.15), box(0.08, 0.1, 0.07, PAL.char, 0.15, 1.3, -0.14)), -2.7, 0, -0.9, 0.5), at(P.shelf({ rng, w: 1.2, h: 1.9 }), -4.55, 0, -1.6, PI / 2), at(P.plant({ h: 1.4 }), -4.2, 0, 1.1), at(P.rug({ w: 2.6, d: 1.7, color: tint(c, 0.1) }), 1.3, 0, 0.9), rail(9.6, 0.2, 3.3), at(pendant(c, 0.4), -0.9, 3.3, 0.2), at(pendant(c, 0.4), 2.6, 3.3, 0.2), at(group(cyl(0.02, 0.02, 1.4, PAL.steel, 0, 0, 0, 5), cyl(0.16, 0.18, 0.04, PAL.char, 0, 0, 0, 8), beam([0, 1.4, 0], [0.3, 1.6, 0.1], 0.03, PAL.steel), rot(cyl(0.07, 0.14, 0.16, PAL.white, 0.33, 1.5, 0.1, 8), 0, 0, 0.5)), -2.05, 0, -1.7));
  return st.end({ camera: { pos: [2.6, 2.8, 8.6], look: [0.1, 1.35, -0.5], fov: 26 }, marks: { main: mk(-0.6, -1.0, 0.25, 'sit', 0.22), others: [mk(0.75, -0.55, -1.2), mk(-2.0, -0.1, 1.2), mk(3.1, 1.35, -2.2, 'sit'), mk(2.65, -0.35, -1.4, 'sit')] }, lights: [{ x: -0.9, y: 2.5, z: 0.3, color: 0xfff0dc, intensity: 9 }, { x: 3.2, y: 1.8, z: 0.2, color: PAL.glow, intensity: 6 }],
    cameras: [{ name: 'EYE CHART CAM', pos: [2.9, 2.2, 3.4], look: [-0.8, 0.9, -0.9], fov: 32 }, { name: 'SKELETON CAM', pos: [-3.9, 2.4, 3.2], look: [0.6, 0.9, -0.7], fov: 34 }] });
}

function therapyOffice(ctx) {
  const { rng, night, skyColor } = ctx, wall = pick(rng, [0xa9b594, 0xc9a68c, 0x9fb1b0]), sofaC = pick(rng, [PAL.mustard, PAL.clay, PAL.teal]), st = stage(ctx, shell({ w: 9.6, wall, floor: PAL.walnut, cap: PAL.cream })), z = -2.98;
  st.add(at(P.rug({ w: 5.4, d: 3.2, color: PAL.wine, edge: PAL.butter }), 0, 0, 0.3), at(P.rug({ w: 3.6, d: 1.9, color: tint(PAL.wine, 0.1), edge: PAL.rose }), 0, 0.012, 0.3));
  st.add(at(P.sofa({ w: 2.3, color: sofaC }), -1.5, 0, -0.9, 0.42), rot(at(box(0.4, 0.36, 0.14, PAL.cream), -2.25, 0.5, -0.75), -0.3, 0.42, 0.1), rot(at(box(0.4, 0.36, 0.14, PAL.teal), -0.75, 0.5, -1.4), -0.3, 0.42, -0.1), at(armchair(PAL.moss), 2.05, 0, -0.2, -0.95), at(group(box(1.1, 0.06, 0.6, PAL.oak, 0, 0.36, 0), rep(4, i => box(0.06, 0.36, 0.06, PAL.walnut, i % 2 ? 0.45 : -0.45, 0, i > 1 ? 0.22 : -0.22))), 0.35, 0, 0.75, 0.1), at(group(box(0.26, 0.11, 0.15, PAL.sky), cone(0.06, 0.12, PAL.white, 0, 0.1, 0, 4)), 0.1, 0.42, 0.7, 0.3), at(P.mug(PAL.cream), 0.65, 0.42, 0.85), at(P.mug(PAL.coral), 0.6, 0.42, 0.6));
  steam(st, 0.6, 0.55, 0.6, { n: 2, h: 0.4, r: 0.04 });
  st.add(at(bookWall(rng, 2.4, 2.5, 6, PAL.oak), 3.3, 0, -2.78), at(pane(ctx, { sky: skyColor, night, w: 2, h: 1.6, curtains: PAL.cream }), -2.9, 1.0, z), at(group(box(1.5, 1.05, 0.05, PAL.oak), box(1.4, 0.95, 0.03, PAL.cream, 0, 0.05, 0.03), rot(cyl(0.26, 0.26, 0.02, PAL.coral, -0.25, 0.62, 0.05, 12), PI / 2), rot(cyl(0.34, 0.34, 0.02, PAL.teal, 0.2, 0.42, 0.045, 12), PI / 2), box(0.9, 0.06, 0.02, PAL.mustard, 0.05, 0.22, 0.065)), 0.35, 1.45, z), at(clock(st, ctx, 0.17), 1.65, 2.3, z));
  st.add(at(P.lamp({ h: 1.65, shade: PAL.butter }), -3.35, 0, -1.7), at(P.plant({ h: 1.6, pot: PAL.cream }), -4.1, 0, -0.3), at(P.plant({ h: 1.1 }), 1.65, 0, -2.4), at(P.plant({ h: 0.7, pot: PAL.teal }), 4.2, 2.5, -2.7), at(stool(PAL.oak, 0.5), 3.1, 0, 0.35), at(P.lamp({ h: 0.5, shade: PAL.peach }), 3.1, 0.5, 0.35), at(openBook(), 2.95, 0.51, 0.55, 0.4), at(group(box(0.62, 0.72, 0.4, PAL.walnut), box(0.5, 0.02, 0.3, PAL.mustard, 0, 0.72, 0), rep(3, i => ball(0.07 - i * 0.015, PAL.stone, 0, 0.78 + i * 0.09, 0, 0))), -0.1, 0, -2.6), sunPatch(ctx, -2.6, -1.6, 1.8, 1.2), at(P.door({ color: PAL.oak }), 4.76, 0, 1.1, -PI / 2));
  const drops = ctx.weather === 'rain' ? rep(5, i => live(box(0.02, 0.16, 0.01, PAL.white, 0, 0, 0))) : []; st.add(drops); st.anim(t => drops.forEach((d, i) => d.position.set(-3.7 + i * 0.4, 2.4 - ((t * 0.5 + i * 0.37) % 1) * 1.3, z + 0.11)));
  const pend = live(group(box(0.02, 0.45, 0.02, PAL.mustard, 0, -0.45, 0), rot(cyl(0.07, 0.07, 0.02, PAL.mustard, 0, -0.48, 0, 8), PI / 2))); st.add(at(pend, 1.65, 2.1, z + 0.08)); st.anim(t => { pend.rotation.z = Math.sin(t * 2.4) * 0.25; });
  const cs = Math.cos(0.42), sn = Math.sin(0.42), on = (dx, dz) => [-1.5 + dx * cs + dz * sn, -0.9 - dx * sn + dz * cs], A = on(-0.1, 0.2), B = on(0.65, 0.2);
  return st.end({ camera: { pos: [2.2, 2.6, 8.4], look: [0.05, 1.2, -0.5], fov: 26 }, marks: { main: mk(...A, 0.65, 'sit'), others: [mk(2.05, -0.15, -0.95, 'sit'), mk(...B, 0.5, 'sit'), mk(3.0, 1.6, -1.8)] }, lights: [{ x: -3.2, y: 1.7, z: -1.4, color: PAL.glow, intensity: 8, always: true }, { x: 3, y: 1.2, z: 0.5, color: PAL.peach, intensity: 5, always: true }],
    cameras: [{ name: 'TISSUE BOX CAM', pos: [1.5, 1.05, 3], look: [-1.4, 0.9, -0.6], fov: 34 }, { name: 'CUCKOO CAM', pos: [3.9, 2.8, 2.8], look: [-1, 0.7, -0.4], fov: 32 }] });
}

// ── institutions ──────────────────────────────────────────────────────────
const column = (h = 3.6, c = PAL.white) => group(box(0.62, 0.16, 0.62, c), cyl(0.2, 0.25, h - 0.32, c, 0, 0.16, 0, 9), box(0.6, 0.16, 0.6, c, 0, h - 0.16, 0));
function courthouse(ctx) {
  const { rng, night, skyColor } = ctx, wood = pick(rng, [PAL.walnut, 0x8b5b3c, 0x68483c]), acc = pick(rng, [PAL.wine, PAL.navy, PAL.pine]), dk = tint(wood, -0.08), st = stage(ctx, shell({ w: 11.4, d: 6.4, h: 4.2, wall: 0xe5d6b9, low: wood, lowH: 1.9, floor: 0xb58a62, cap: PAL.honey })), z = -3.17;
  st.add(rep(13, i => [box(0.62, 1.25, 0.05, tint(wood, 0.05), -5.1 + i * 0.85, 0.3, z + 0.04)]), [-4.9, -2.35, 2.35, 4.9].map(x => at(column(4.1, PAL.cream), x, 0, z + 0.32)));
  // emblem: scales
  st.add(rot(cyl(0.62, 0.62, 0.06, PAL.mustard, 0, 3.35, z + 0.03, 16), PI / 2), rot(cyl(0.54, 0.54, 0.06, acc, 0, 3.35, z + 0.05, 16), PI / 2), box(0.05, 0.7, 0.03, PAL.butter, 0, 3.0, z + 0.12), box(0.66, 0.05, 0.03, PAL.butter, 0, 3.58, z + 0.12), [-1, 1].map(s => [tri(0.26, 0.26, 0.02, PAL.butter, s * 0.3, 3.3, z + 0.11), box(0.3, 0.05, 0.03, PAL.butter, s * 0.3, 3.26, z + 0.12)]), box(0.3, 0.05, 0.03, PAL.butter, 0, 2.98, z + 0.12));
  // bench
  st.add(box(4.6, 0.7, 1.7, dk, 0.2, 0, -2.3), box(3, 1.15, 0.3, wood, 0, 0.6, -1.6), box(3.15, 0.08, 0.5, PAL.honey, 0, 1.75, -1.62), rep(4, i => box(0.58, 0.8, 0.04, tint(wood, 0.06), -1.08 + i * 0.72, 0.75, -1.44)), box(1, 1.9, 0.14, acc, 0, 0.75, -2.95), box(1.1, 0.1, 0.18, PAL.mustard, 0, 2.62, -2.95), at(group(cyl(0.05, 0.05, 0.15, PAL.walnut, 0, 0, 0, 7), box(0.03, 0.03, 0.3, PAL.walnut, 0, 0.06, 0.15)), 0.75, 1.88, -1.65, 0.7), at(papers(rng, 3), -0.6, 1.83, -1.65));
  // witness stand
  st.add(box(1.5, 0.4, 1.4, dk, 2.6, 0, -1.7), at(P.chair({ color: PAL.honey, seat: acc }), 2.6, 0.4, -1.85), box(1.5, 0.95, 0.08, wood, 2.6, 0.1, -1.0), box(1.6, 0.07, 0.18, PAL.honey, 2.6, 1.03, -1.0), box(0.08, 0.95, 1.4, wood, 3.33, 0.1, -1.7), box(0.02, 0.2, 0.02, PAL.char, 2.95, 1.1, -1), ball(0.035, PAL.char, 2.95, 1.32, -0.98, 0), rep(2, i => box(0.55, 0.6, 0.03, tint(wood, 0.06), 2.27 + i * 0.66, 0.28, -0.955)));
  // jury box
  const jury = []; st.add(box(1.1, 0.35, 4, dk, -4.75, 0, 0.1), box(0.08, 0.95, 4, wood, -3.1, 0, 0.1), box(0.18, 0.07, 4.1, PAL.honey, -3.1, 0.95, 0.1), rep(5, i => box(0.03, 0.6, 0.58, tint(wood, 0.06), -3.05, 0.18, -1.5 + i * 0.8)));
  for (const [x, y] of [[-3.75, 0], [-4.75, 0.35]]) for (const q of [-1.3, -0.35, 0.6, 1.55]) { st.add(at(P.chair({ color: PAL.honey, seat: acc }), x, y, q, PI / 2)); jury.push(mk(x, q, PI / 2, 'sit', y)); }
  // counsel table, rail, flags
  st.add(at(P.table({ w: 1.9, d: 0.8, color: wood }), -0.9, 0, 1.55, 0.2), at(papers(rng, 6), -1.2, 0.75, 1.5), at(P.bookStack(rng, 4), -0.4, 0.75, 1.45), at(group(box(0.4, 0.3, 0.12, PAL.rust), box(0.14, 0.05, 0.04, PAL.mustard, 0, 0.3, 0)), 0.5, 0, 1.9, 0.4), at(P.table({ w: 1.7, d: 0.8, color: wood }), 3.4, 0, 1.5, -0.25), at(laptop(), 3.3, 0.75, 1.45, PI));
  for (const [x, c] of [[-1.95, PAL.coral], [1.75, PAL.denim]]) st.add(cyl(0.025, 0.025, 2.6, PAL.mustard, x, 0.6, -2.7, 6), ball(0.06, PAL.mustard, x, 3.25, -2.7, 0), rot(box(0.4, 1.3, 0.1, c, x + 0.14, 1.75, -2.68), 0, 0.3, 0.12), rot(box(0.2, 1.2, 0.12, PAL.cream, x + 0.32, 1.7, -2.64), 0, 0.3, 0.2));
  st.add([-3.6, 3.6].map(x => at(pane(ctx, { sky: skyColor, night, w: 1.1, h: 1.6, frame: PAL.honey }), x, 2.15, z)), sunPatch(ctx, 1, 0.3, 1.8, 2.2), rail(11.4, 0.3, 4.2, wood), [-2.6, 2.6].map(x => at(group(box(0.03, 0.6, 0.03, PAL.mustard, 0, -0.6, 0), cyl(0.42, 0.34, 0.06, PAL.mustard, 0, -0.66, 0, 9), rep(6, i => ball(0.1, PAL.glow, Math.cos(i * 1.047) * 0.4, -0.52, Math.sin(i * 1.047) * 0.4, 0, { glow: 1 }))), x, 4.2, 0.3)));
  return st.end({ camera: { pos: [2.6, 3.3, 10.4], look: [0, 1.8, -0.7], fov: 26 }, marks: { main: mk(2.6, -1.8, 0.1, 'sit', 0.4), others: [mk(1.15, 0.1, 2.5), mk(0, -2.35, 0.05, undefined, 0.7), mk(-0.75, 0.75, 0.2, 'stand'), ...jury.slice(0, 7), mk(4.4, -1.6, -0.6)] }, lights: [{ x: -2.6, y: 3.2, z: 0.4, color: PAL.glow, intensity: 10 }, { x: 2.6, y: 3.2, z: 0.4, color: PAL.glow, intensity: 10 }],
    cameras: [{ name: 'GAVEL CAM', pos: [-1.4, 2.8, 1.6], look: [2, 1.3, -1.6], fov: 32 }, { name: 'JURY CAM', pos: [4.6, 3.4, 4.4], look: [-1, 1.1, -0.8], fov: 34 }] });
}

function policeStation(ctx) {
  const { rng, night } = ctx, c = pick(rng, [PAL.navy, 0x3c5563, 0x4a4a66]), st = stage(ctx, shell({ w: 11, wall: 0xcbd0c4, low: c, lowH: 1.2, floor: 0xb4ab98, pat: 'tile' })), z = -2.98;
  // height chart
  st.add(box(1.7, 2.25, 0.03, PAL.white, -4.2, 0.35, z + 0.05), rep(8, i => [box(1.7, 0.02, 0.02, PAL.ink, -4.2, 0.6 + i * 0.25, z + 0.075), i % 2 ? at(text(String(60 + i * 20), 0.11, PAL.ink), -4.75, 0.64 + i * 0.25, z + 0.075) : null]));
  st.add(at(sign('POLICE', 0.42, PAL.white, 0x3f6fae, { glow: 0.5, frame: PAL.white }), -0.9, 2.45, z), at(clock(st, ctx), 1.55, 2.75, z));
  // case board with string
  st.add(at(cork(rng, 2.3, 1.05), -0.9, 1.2, z)); const pins = rep(5, i => [-1.8 + i * 0.44, 1.45 + (i * 7 % 3) * 0.24, z + 0.09]); st.add(pins.map((p, i) => [ball(0.03, PAL.coral, ...p, 0), i ? beam(pins[i - 1], p, 0.014, PAL.coral) : null]), at(sign('WANTED', 0.09, PAL.ink, PAL.butter), 1.45, 1.9, z), box(0.5, 0.45, 0.02, PAL.sand, 1.45, 1.42, z + 0.03), ball(0.1, PAL.clay, 1.45, 1.65, z + 0.02, 0));
  // cell
  st.add(rep(13, i => cyl(0.028, 0.028, 2.6, PAL.char, 2.9, 0, -2.85 + i * 0.22, 5)), rep(13, i => i > 3 && i < 9 ? null : cyl(0.028, 0.028, 2.6, PAL.char, 2.9 + i * 0.2, 0, -0.2, 5)), [0.1, 1.3, 2.6].map(y => [box(0.06, 0.07, 2.7, PAL.ink, 2.9, y, -1.52), y !== 1.3 && box(2.55, 0.07, 0.06, PAL.ink, 4.2, y, -0.2)]), box(2.5, 0.08, 0.6, PAL.steel, 4.2, 0.42, -2.6), box(2.5, 0.05, 0.05, PAL.char, 4.2, 0.36, -2.32), box(0.7, 0.12, 0.5, PAL.sand, 5, 0.5, -2.6), at(text('IIII II', 0.22, PAL.steel), 4.2, 1.75, z + 0.04));
  // open cell door
  st.add(at(group(rep(6, i => cyl(0.028, 0.028, 2.5, PAL.char, i * 0.2, 0.05, 0, 5)), [0.1, 1.3, 2.5].map(y => box(1.05, 0.06, 0.05, PAL.ink, 0.5, y, 0)), box(0.12, 0.2, 0.08, PAL.mustard, 0.98, 1.05, 0)), 4.6, 0, -0.2, -0.9));
  // interview desk, detective desk
  st.add(at(desk(1.9, 0.9, PAL.oak), -0.4, 0, 0.55, PI / 2 + 0.1), at(P.chair({ color: PAL.char, seat: PAL.steel }), -1.35, 0, 0.6, PI / 2), at(officeChair(c), 0.75, 0, 0.5, -PI / 2), at(monitor(), -0.1, 0.76, -0.1, 1.15), at(group(cyl(0.08, 0.1, 0.03, PAL.char, 0, 0, 0, 7), beam([0, 0, 0], [-0.12, 0.38, 0], 0.025, PAL.char), rot(cyl(0.05, 0.12, 0.14, PAL.leaf, -0.14, 0.32, 0, 8), 0, 0, -0.4), ball(0.05, PAL.glow, -0.16, 0.33, 0, 0, { glow: 1.2 })), -0.4, 0.76, 0.45), at(papers(rng, 5), -0.45, 0.76, 0.9), at(P.mug(PAL.white), -0.15, 0.76, 1.1), at(group(cyl(0.14, 0.14, 0.03, PAL.sand, 0, 0, 0, 9), rep(3, i => ball(0.05, [PAL.rose, PAL.honey, PAL.walnut][i], Math.cos(i * 2.1) * 0.07, 0.05, Math.sin(i * 2.1) * 0.07, 0))), -0.55, 0.76, 1.2));
  st.add(at(desk(1.5, 0.75, PAL.oak), -3.4, 0, -1.3), at(monitor(), -3.7, 0.76, -1.4, PI - 0.4), at(P.bookStack(rng, 6), -2.9, 0.76, -1.3), at(officeChair(PAL.char), -3.4, 0, -1.98), at(cabinet(0.6, 1.35, 0.55, PAL.steel, 1, 4), 2.45, 0, -2.65), at(P.plant({ h: 0.5, pot: PAL.char, leaf: PAL.honey }), 2.45, 1.35, -2.65), at(cabinet(0.6, 1.35, 0.55, tint(PAL.steel, -0.05), 1, 4), 1.8, 0, -2.65), at(P.bench({ w: 2, color: PAL.walnut }), -5, 0, 0.8, PI / 2), at(P.door({ color: PAL.denim }), -5.48, 0, -1.2, PI / 2), at(group(cone(0.17, 0.5, PAL.coral), box(0.36, 0.04, 0.36, PAL.coral), cyl(0.09, 0.11, 0.1, PAL.white, 0, 0.2, 0, 7)), 2.2, 0, 1.6));
  st.add(rail(11, 0.3, 3.3, PAL.steel), at(tube(2), -3, 3.3, 0.3), at(pendant(PAL.char, 0.75, 0.32), -0.4, 3.3, 0.3));
  const red = live(box(0.26, 0.14, 0.18, 0xff5a4d, 0.93, 2.72, z + 0.1, { glow: 1.3 })), blu = live(box(0.26, 0.14, 0.18, 0x5a8dff, -2.73, 2.72, z + 0.1, { glow: 1.3 })); st.add(red, blu); st.anim(t => { const k = Math.sin(t * 4) > 0; red.scale.y = k ? 0.18 : 0.05; blu.scale.y = k ? 0.05 : 0.18; });
  return st.end({ marks: { main: mk(-1.35, 0.6, PI / 2 - 0.2, 'sit'), others: [mk(0.75, 0.5, -PI / 2 + 0.35, 'sit'), mk(-3.4, -1.98, 0, 'sit'), mk(4.2, -2.5, 0, 'sit'), mk(1.9, -0.6, -0.9), mk(-5, 0.8, PI / 2, 'sit'), mk(-1.8, -1.6, 0.6)] }, lights: [{ x: -0.4, y: 2.1, z: 0.4, color: PAL.glow, intensity: 8, always: true }, { x: -3.2, y: 2.6, z: 0, color: 0xeaf2ff, intensity: 6 }, { x: 4.2, y: 2.4, z: -1.4, color: 0xbfd0ff, intensity: 3 }],
    cameras: [{ name: 'ONE-WAY MIRROR CAM', pos: [2.3, 1.9, 4], look: [-1, 0.9, 0], fov: 32 }, { name: 'CELL CAM', pos: [4.8, 2.9, 3.6], look: [-0.8, 0.8, -0.3], fov: 34 }] });
}

function bank(ctx) {
  const { rng, night, skyColor } = ctx, c = pick(rng, [PAL.pine, PAL.wine, PAL.navy]), st = stage(ctx, shell({ w: 11, h: 4, wall: 0xeadfc8, low: 0xc9b79a, lowH: 1.0, floor: 0xe6dcc8, pat: 'check', alt: 0xc7b596, s: 1, cap: PAL.mustard })), z = -2.98;
  // vault
  const vx = -1.7; st.add(box(3.2, 3.2, 0.12, PAL.steel, vx, 0, z + 0.06), box(2.9, 2.95, 0.05, tint(PAL.steel, -0.08), vx, 0.1, z + 0.13), rot(cyl(1.3, 1.3, 0.16, PAL.stone, vx, 1.58, z + 0.14, 20), PI / 2), rot(cyl(1.12, 1.18, 0.16, PAL.fog, vx, 1.58, z + 0.28, 20), PI / 2), rep(12, i => { const a = i * PI / 6; return ball(0.065, PAL.mustard, vx + Math.cos(a) * 0.98, 1.58 + Math.sin(a) * 0.98, z + 0.44, 0); }), box(0.24, 1.1, 0.16, PAL.steel, vx + 1.32, 1.05, z + 0.3));
  const wh = live(group(rep(3, i => rot(box(0.07, 1.0, 0.06, PAL.mustard), 0, 0, i * PI / 3)).map(b => { const g = group(b); b.position.y = 0; b.geometry && (b.position.set(Math.sin(b.rotation.z) * 0.5, -Math.cos(b.rotation.z) * 0.5, 0)); return g; }), rot(cyl(0.16, 0.16, 0.1, PAL.honey, 0, 0, 0.03, 10), PI / 2))); st.add(at(wh, vx, 1.58, z + 0.5)); st.anim(t => { wh.rotation.z = Math.sin(t * 0.3) * 0.8; });
  // teller counter runs front-to-back on the right
  const cx = 1.75; st.add(box(0.7, 1.05, 4.7, c, cx, 0, -0.55), box(0.85, 0.07, 4.8, PAL.white, cx, 1.05, -0.55), rep(5, i => box(0.03, 0.75, 0.7, tint(c, 0.07), cx - 0.36, 0.15, -2.4 + i * 0.93)), rep(4, i => [box(0.07, 1.25, 0.07, PAL.mustard, cx, 1.12, -2.85 + i * 1.55), i < 3 && box(0.02, 0.85, 1.4, 0xcfe8ee, cx, 1.42, -2.08 + i * 1.55, { opacity: 0.28 })]), box(0.14, 0.12, 4.8, PAL.mustard, cx, 2.35, -0.55), rep(3, i => rot(at(sign(String(i + 1), 0.2, PAL.white, c, { glow: 0.5 }), cx - 0.1, 2.5, -2.08 + i * 1.55), 0, -0.7)), rep(2, i => at(monitor(PAL.screen, 0.42), cx + 0.2, 1.12, -2.3 + i * 1.55, 1.7)));
  st.add(at(group(box(0.34, 0.05, 0.2, PAL.oak), rep(3, i => box(0.22, 0.07, 0.11, PAL.leaf, 0, 0.05 + i * 0.07, 0))), cx - 0.05, 1.12, 1.05, 0.4), rep(3, i => cyl(0.05, 0.05, 0.06 + i * 0.05, PAL.mustard, cx - 0.2 + i * 0.13, 1.12, 0.65, 8)));
  st.add([-4.7, 0.7].map(x => at(column(3.9, PAL.white), x, 0, z + 0.4)), at(sign(pick(rng, ['FIRST BANK', 'TRUST BANK', 'SEASIDE BANK']), 0.3, PAL.mustard, c, { frame: PAL.mustard }), 3.4, 3.0, z), at(pane(ctx, { sky: skyColor, night, w: 1.1, h: 1.7, frame: PAL.mustard }), 3.9, 1.1, z), at(clock(st, ctx, 0.3), -1.7, 3.55, z), at(cabinet(1.7, 1.1, 0.45, PAL.walnut, 3, 3), 4.5, 0, 0.6, -PI / 2), at(P.lamp({ h: 0.5, shade: PAL.leaf }), 4.5, 1.1, 0.5));
  const pp = [[-3.4, 0.0], [-1.5, 0.0], [-3.4, 1.8], [-1.5, 1.8], [0.1, 0.0]]; st.add(pp.map(([x, q]) => at(ropePost(), x, 0, q)), rope(pp[0], pp[1], c), rope(pp[2], pp[3], c), rope(pp[1], pp[4], c), slab(4.6, 1.1, c, -1.3, 0.012, 0.9));
  st.add(at(armchair(c), -4.75, 0, -0.9, 1.0), at(P.plant({ h: 1.6, pot: PAL.white }), -4.8, 0, 1.4), at(P.plant({ h: 1.2, pot: PAL.white }), 0.7, 0, -1.8), at(P.painting({ w: 1.5, h: 0.9, frame: PAL.mustard }), -5.48, 1.7, -0.4, PI / 2), rail(11, 0.3, 4, PAL.honey), [-3.4, 0.35].map(x => at(group(box(0.03, 0.7, 0.03, PAL.mustard, 0, -0.7, 0), ball(0.24, PAL.glow, 0, -0.85, 0, 1, { glow: 0.9 }), cyl(0.12, 0.2, 0.08, PAL.mustard, 0, -0.68, 0, 8)), x, 4, 0.3)));
  return st.end({ camera: { pos: [2.4, 3.2, 9.8], look: [-0.1, 1.65, -0.5], fov: 26 }, marks: { main: mk(0.75, 0.95, 1.2), others: [mk(2.65, 0.95, -1.35), mk(2.65, -0.7, -1.3), mk(-0.45, 1.05, 1.5), mk(-1.6, 0.85, 1.4), mk(-2.8, 1.0, 1.3), mk(-4.75, -0.85, 1.0, 'sit'), mk(0.85, -0.75, 1.5), mk(-3.7, -1.9, 0.4)] }, lights: [{ x: -2, y: 2.9, z: 0.3, color: PAL.glow, intensity: 10 }, { x: 2.8, y: 2.6, z: 0.6, color: PAL.glow, intensity: 9 }],
    cameras: [{ name: 'SECURITY CAM 04', pos: [4.8, 3.7, 3.2], look: [-0.4, 0.8, -0.2], fov: 36 }, { name: 'ROPE POST CAM', pos: [-2.4, 1.3, 4.2], look: [1.1, 1.2, 0.2], fov: 32 }] });
}

function careHome(ctx) {
  const { rng, night, skyColor } = ctx, c = pick(rng, [PAL.sage, PAL.peach, PAL.lilac]), st = stage(ctx, shell({ w: 11, wall: tint(c, 0.1, -0.1), low: PAL.cream, floor: PAL.oak })), z = -2.98, gr = grassOf(ctx);
  // garden window
  st.add(box(4.5, 2.1, 0.06, PAL.white, -1.3, 0.72, z + 0.02), box(4.3, 1.9, 0.03, skyColor, -1.3, 0.82, z + 0.05, { glow: night ? 0.3 : 0.8 }), box(4.3, 0.42, 0.03, night ? tint(gr, -0.3) : gr, -1.3, 0.82, z + 0.06), rep(5, i => [rot(cyl(0.2 + (i % 2) * 0.13, 0.2 + (i % 2) * 0.13, 0.02, tint(leafOf(ctx, rng), night ? -0.1 : 0), -3 + i * 0.85, 1.42 + (i % 2) * 0.2, z + 0.075, 9), PI / 2), box(0.05, 0.4, 0.02, PAL.bark, -3 + i * 0.85, 1.05, z + 0.072)]), rep(4, i => box(0.07, 1.9, 0.1, PAL.white, -3.4 + i * 1.43 + 0.0, 0.82, z + 0.08)), box(4.3, 0.06, 0.1, PAL.white, -1.3, 2.1, z + 0.08), box(4.8, 0.07, 0.32, PAL.white, -1.3, 0.68, z + 0.16), rep(4, i => at(P.plant({ h: 0.42 + (i % 2) * 0.12, pot: [PAL.clay, PAL.teal, PAL.butter, PAL.rose][i] }), -3 + i * 1.1, 0.75, z + 0.18)), [-3.75, 1.15].map(x => at(drape(0.55, 2.5, PAL.butter), x, 0.4, z + 0.22)), sunPatch(ctx, -1.6, -1, 3, 1.6));
  // bingo
  st.add(at(board(1.7, 1.15, PAL.white, PAL.oak), 2.9, 1.5, z), at(text('BINGO', 0.24, PAL.coral), 2.9, 2.35, z + 0.07), rep(15, i => box(0.24, 0.18, 0.02, rng() < 0.4 ? PAL.coral : PAL.butter, 2.3 + (i % 5) * 0.3, 1.58 + (i / 5 | 0) * 0.23, z + 0.065)));
  // piano
  st.add(at(group(box(1.55, 1.15, 0.45, PAL.walnut), box(1.55, 0.1, 0.75, PAL.walnut, 0, 0.66, 0.1), box(1.4, 0.03, 0.2, PAL.white, 0, 0.76, 0.34), rep(10, i => box(0.05, 0.03, 0.12, PAL.ink, -0.62 + i * 0.14, 0.785, 0.29)), box(0.35, 0.25, 0.02, PAL.white, 0, 0.9, 0.24), at(vase(rng), 0.5, 1.15, 0), box(0.2, 0.26, 0.03, PAL.mustard, -0.45, 1.15, 0.05), box(0.15, 0.2, 0.03, PAL.sky, -0.45, 1.18, 0.06)), 2.9, 0, -2.7), at(stool(PAL.wine, 0.5), 2.9, 0, -1.9));
  // fish tank
  st.add(at(group(box(1.3, 0.7, 0.45, PAL.oak), box(1.2, 0.62, 0.4, PAL.water, 0, 0.72, 0, { opacity: 0.4 }), box(1.2, 0.05, 0.4, PAL.butter, 0, 0.72, 0), box(1.25, 0.06, 0.44, PAL.char, 0, 1.33, 0), box(1.0, 0.03, 0.2, 0xd6fbff, 0, 1.31, 0, { glow: 1 }), rep(3, i => cone(0.06, 0.3, PAL.leaf, -0.4 + i * 0.38, 0.76, -0.05, 4))), 4.95, 0, -0.9, -PI / 2));
  const fish = rep(3, i => live(group(ball(0.06, [PAL.coral, PAL.mustard, PAL.white][i], 0, 0, 0, 0), rot(tri(0.09, 0.08, 0.02, PAL.coral, -0.12, 0, 0), 0, PI / 2, 0)))); st.add(fish); st.anim(t => fish.forEach((f, i) => { const u = t * (0.5 + i * 0.13) + i * 2; f.position.set(4.95, 0.95 + i * 0.13, -0.9 + Math.sin(u) * 0.42); f.rotation.y = Math.cos(u) > 0 ? -PI / 2 : PI / 2; }));
  // seating circle
  st.add(at(P.rug({ w: 5, d: 2.8, color: tint(c, -0.1), edge: PAL.cream }), -0.8, 0, 0.75)); const cols = [PAL.wine, PAL.teal, PAL.mustard, PAL.moss], A = [[-0.9, -0.55, 0.15], [-3.1, 0.15, 0.95], [1.5, 0.05, -0.8]]; const seats = A.map(([x, q, a], i) => { st.add(at(armchair(cols[(i + (rng() * 4 | 0)) % 4]), x, 0, q, a)); return mk(x + Math.sin(a) * 0.05, q + Math.cos(a) * 0.05, a, 'sit'); });
  st.add(at(roundTable(0.45, PAL.oak, 0.52), -0.6, 0, 1.05), at(box(0.42, 0.03, 0.42, PAL.cream), -0.62, 0.52, 1.05, 0.3), rep(8, i => cyl(0.03, 0.035, 0.06, i % 2 ? PAL.ink : PAL.coral, -0.75 + (i % 4) * 0.09, 0.55, 0.95 + (i / 4 | 0) * 0.17, 6)), at(P.mug(PAL.rose), -0.3, 0.52, 1.25));
  const yarn = [ball(0.12, PAL.coral, -2.35, 0.12, 0.95, 1), ball(0.1, PAL.teal, -2.2, 0.1, 1.2, 1), beam([-2.35, 0.2, 0.95], [-2.2, 0.35, 0.8], 0.02, PAL.steel)]; st.add(cyl(0.24, 0.18, 0.18, PAL.sand, -2.3, 0, 1.05, 8), yarn);
  const walker = group([-1, 1].map(s => [beam([s * 0.25, 0, 0.28], [s * 0.23, 0.88, 0], 0.035, PAL.steel), beam([s * 0.25, 0, -0.2], [s * 0.23, 0.88, 0], 0.035, PAL.steel), box(0.05, 0.05, 0.22, PAL.char, s * 0.23, 0.86, 0), ball(0.05, PAL.leaf, s * 0.25, 0.04, 0.28, 0)]), box(0.46, 0.035, 0.035, PAL.steel, 0, 0.6, 0.08)); st.add(at(walker, 0.3, 0, -0.65, 0.3));
  // birdcage
  st.add(at(group(cyl(0.02, 0.02, 1.9, PAL.mustard, 0, 0, 0, 5), cyl(0.2, 0.22, 0.04, PAL.mustard, 0, 0, 0, 8), beam([0, 1.88, 0], [0.35, 1.88, 0], 0.03, PAL.mustard), cyl(0.2, 0.2, 0.03, PAL.mustard, 0.35, 1.25, 0, 8), rep(8, i => cyl(0.008, 0.008, 0.45, PAL.mustard, 0.35 + Math.cos(i * 0.785) * 0.19, 1.27, Math.sin(i * 0.785) * 0.19, 3)), cone(0.2, 0.14, PAL.mustard, 0.35, 1.7, 0, 8), box(0.25, 0.015, 0.015, PAL.oak, 0.35, 1.42, 0)), -4.9, 0, -2.2, -0.4));
  const bird = live(group(ball(0.06, PAL.butter, 0, 0, 0, 0), ball(0.04, PAL.butter, 0.04, 0.07, 0, 0), cone(0.015, 0.04, PAL.coral, 0.09, 0.05, 0, 4))); st.add(at(bird, -4.58, 1.49, -2.06)); st.anim(t => { bird.position.y = 1.49 + Math.max(0, Math.sin(t * 5)) * 0.03; bird.rotation.y = Math.sin(t * 0.8) > 0.3 ? 1.2 : -0.6; });
  st.add(at(P.lamp({ h: 1.6 }), -4.3, 0, -0.6), at(P.tv({ w: 1.1 }), -5.45, 1.5, 1.2, PI / 2), rep(3, i => rot(at(P.painting({ w: 0.36, h: 0.44, a: [PAL.rose, PAL.sky, PAL.butter][i], b: PAL.clay }), 4.6 + (i === 2 ? -0.27 : i * -0.55), i === 2 ? 2.45 : 1.75, z))), rail(11, 0.2), at(pendant(PAL.cream, 0.35, 0.3), -0.8, 3.3, 0.2), at(pendant(PAL.cream, 0.35, 0.3), 3, 3.3, 0.2), at(clock(st, ctx, 0.2), 1.75, 2.55, z));
  return st.end({ marks: { main: seats[0], others: [seats[1], seats[2], mk(2.9, -1.85, PI - 0.5, 'sit', 0.04), mk(2.9, 1.3, -1.7), mk(3.7, 0.2, -0.8), mk(-2.1, -1.5, 0.5)] }, lights: [{ x: -4, y: 1.7, z: -0.3, color: PAL.glow, intensity: 6, always: true }, { x: -0.4, y: 2.5, z: 0.6, color: PAL.glow, intensity: 9 }, { x: 4.3, y: 1.2, z: -0.7, color: 0xaef0ff, intensity: 3, always: true }],
    cameras: [{ name: 'FISH TANK CAM', pos: [4.8, 2.9, 3.0], look: [-1, 0.7, -0.2], fov: 32 }, { name: 'BIRDCAGE CAM', pos: [-4.7, 2.5, 3.6], look: [0.3, 0.8, -0.4], fov: 34 }] });
}

function grave(rng, snow) {
  const c = tint(PAL.stone, range(rng, -0.07, 0.06), -0.05), k = rng() * 4 | 0, h = range(rng, 0.6, 0.95), g = group(box(0.72, 0.1, 0.34, tint(c, -0.06)));
  if (k === 0) g.add(box(0.55, h * 0.72, 0.14, c, 0, 0.1, 0), rot(cyl(0.275, 0.275, 0.14, c, 0, 0.1 + h * 0.72, -0.07, 10), PI / 2));
  if (k === 1) g.add(box(0.14, h + 0.2, 0.13, c, 0, 0.1, 0), box(0.52, 0.14, 0.13, c, 0, h * 0.75, 0));
  if (k === 2) g.add(box(0.6, h * 0.7, 0.15, c, 0, 0.1, 0), tri(0.6, 0.18, 0.15, c, 0, 0.1 + h * 0.7, 0));
  if (k === 3) g.add(box(0.36, 0.3, 0.3, c, 0, 0.1, 0), cyl(0.07, 0.15, h + 0.2, c, 0, 0.4, 0, 4));
  if (k !== 1 && k !== 3) g.add(...rep(2, i => box(0.3 - i * 0.08, 0.03, 0.02, tint(c, -0.16), 0, 0.42 - i * 0.09, 0.075)));
  if (rng() < 0.45) g.add(at(bouquet(rng, 5), range(rng, -0.2, 0.2), 0.02, 0.3)); if (snow) g.add(box(0.56, 0.05, 0.18, PAL.snow, 0, 0.1 + h * (k === 2 ? 0.8 : k ? 0.95 : 1.05), 0)); if (rng() < 0.2) g.rotation.z = range(rng, -0.07, 0.07);
  return g;
}
function cemetery(ctx) {
  const { rng, night } = ctx, sn = snowy(ctx), gr = tint(grassOf(ctx), sn ? 0 : -0.05, sn ? 0 : -0.12), st = stage(ctx, outdoors(ctx, { ground: gr })), trunk = PAL.bark;
  // the great tree on its knoll
  const kn = ball(1, tint(gr, 0.03), -3.6, -0.55, -5.2, 2); kn.scale.set(4.6, 1.5, 2.6); st.add(kn); const tx = -3.6, tz = -5, ty = 0.35;
  st.add(cyl(0.3, 0.62, 2.6, trunk, tx, ty, tz, 7), beam([tx, ty + 2, tz], [tx - 1.6, ty + 3.7, tz + 0.2], 0.28, trunk), beam([tx, ty + 2.2, tz], [tx + 1.7, ty + 3.6, tz + 0.1], 0.26, trunk), beam([tx, ty + 2.4, tz], [tx + 0.1, ty + 4.2, tz - 0.3], 0.26, trunk), rep(5, i => beam([tx, ty + 0.25, tz], [tx + Math.cos(i * 1.3) * 1, ty - 0.12, tz + Math.sin(i * 1.3) * 0.9], 0.2, trunk)));
  if (ctx.season) { const lf = leafOf(ctx, rng); st.add([[-1.9, 3.7, 0.2, 1.25], [-0.6, 4.5, 0, 1.45], [1, 4.4, -0.2, 1.4], [2, 3.6, 0.2, 1.15], [0.1, 3.7, 0.7, 1.2], [-1.2, 5, -0.4, 1], [0.9, 5.2, -0.3, 0.95]].map(([x, y, q, r], i) => { const b = ball(r, tint(lf, (i % 3 - 1) * 0.035), tx + x, ty + y, tz + q); b.rotation.set(i, i * 2, 0); return b; })); const fall = rep(5, i => { const m = live(box(0.1, 0.015, 0.08, lf)); st.add(m); return m; }); st.anim(t => fall.forEach((m, i) => { const u = (t * 0.13 + i * 0.21) % 1; m.position.set(tx - 1.5 + i * 0.9 + Math.sin(u * 9 + i) * 0.4, ty + 3.4 - u * 4, tz + 1.4); m.rotation.set(u * 9, i, u * 6); })); st.add(rep(16, () => box(0.12, 0.015, 0.09, tint(lf, -0.03), range(rng, -7, 0), 0.01, range(rng, -3, 2)))); }
  else st.add(rep(9, i => { const a = i * 0.7, x = tx + Math.cos(a) * 1.4, y = ty + 3.4 + (i % 3) * 0.35; return [beam([tx + Math.cos(a) * 0.5, ty + 2.7, tz], [x, y, tz + Math.sin(a) * 0.6], 0.1, trunk), beam([x, y, tz + Math.sin(a) * 0.6], [x + Math.cos(a) * 0.8, y + 0.7, tz + Math.sin(a)], 0.05, trunk)]; }));
  // rows of stones, leaving the front centre free
  for (const [q, xs] of [[-2.6, [-0.4, 1, 2.4, 3.8, 5.2, 6.6]], [-4.4, [0.6, 2, 3.5, 5, 6.5, 8]], [-6.4, [-8, -6.8, 1.3, 2.9, 4.5, 6.1, 7.7]], [-0.4, [-6.6, -5.3, 5.3, 6.6]], [1.4, [-6.2, 5.9]]]) for (const x of xs) if (rng() < 0.92) st.add(at(grave(rng, sn), x + range(rng, -0.12, 0.12), 0, q + range(rng, -0.1, 0.1), range(rng, -0.12, 0.12)));
  // path, burial
  st.add(slab(1.5, 9, sn ? 0xd2cfc6 : PAL.sand, 4.3, 0.015, 6.4), rep(8, i => rot(slab(range(rng, 0.7, 1), 0.6, PAL.stone, 0.2 + i * 0.55, 0.03, 2.6 + Math.sin(i) * 0.12), 0, rng(), 0)));
  const bx = -0.35, bz = 0.05; st.add(slab(3.2, 1.8, tint(PAL.leaf, -0.06), bx, 0.03, bz), box(2.3, 0.05, 0.9, PAL.dirt, bx, 0.02, bz), at(group(box(2.15, 0.4, 0.68, PAL.walnut), box(2.25, 0.08, 0.76, tint(PAL.walnut, 0.06), 0, 0.4, 0), prism(2.1, 0.13, 0.6, tint(PAL.walnut, 0.03), 0, 0.48, 0), [-0.7, 0, 0.7].map(x => box(0.22, 0.04, 0.04, PAL.mustard, x, 0.22, 0.36))), bx, 0.22, bz), [-0.9, 0.9].map(x => box(0.1, 0.22, 0.85, PAL.mustard, bx + x, 0, bz)), rep(3, i => at(bouquet(rng, 8), bx - 0.4 + i * 0.4, 0.8, bz, i, 1.2)));
  const wr = arc(0.3, 0.09, PAL.pine, 12, PI * 2); st.add(at(group(at(wr, 0, 1.05, 0.05), rep(7, i => ball(0.06, pick(rng, [PAL.white, PAL.rose, PAL.coral]), Math.cos(i * 0.9) * 0.3, 1.05 + Math.sin(i * 0.9) * 0.3, 0.13, 0)), beam([-0.3, 0, 0.1], [0, 1.3, 0], 0.04, PAL.oak), beam([0.3, 0, 0.1], [0, 1.3, 0], 0.04, PAL.oak), beam([0, 0, -0.35], [0, 1.3, 0], 0.04, PAL.oak), box(0.12, 0.4, 0.02, PAL.wine, 0, 0.45, 0.16)), 1.65, 0, -0.75, -0.3), box(0.08, 0.9, 0.06, PAL.white, -2.1, 0, -0.8));
  const mound = cone(0.85, 0.5, sn ? tint(PAL.dirt, 0.1) : PAL.dirt, -2.9, 0, -0.9, 8); mound.scale.z = 0.6; st.add(mound, beam([-2.5, 0.2, -0.8], [-2.2, 1.35, -1.1], 0.045, PAL.oak), box(0.2, 0.26, 0.05, PAL.steel, -2.55, 0.1, -0.78));
  // chapel, iron fence, gate, lamp
  st.add(at(group(box(2.4, 2.2, 3, PAL.cream), prism(2.9, 1.4, 3.4, PAL.navy, 0, 2.2, 0), box(1, 3.6, 1, tint(PAL.cream, 0.03), 0, 0, 1.6), cone(0.85, 1.7, PAL.navy, 0, 3.6, 1.6, 4), box(0.05, 0.5, 0.05, PAL.mustard, 0, 5.2, 1.6), box(0.28, 0.05, 0.05, PAL.mustard, 0, 5.45, 1.6), box(0.5, 1.1, 0.05, PAL.walnut, 0, 0, 2.12), box(0.34, 0.6, 0.05, PAL.glow, 0, 2.2, 2.12, { glow: night ? 1.2 : 0.3 })), 6.8, 0, -13, -0.25), rep(44, i => i === 30 || i === 31 || i === 32 ? null : [cyl(0.02, 0.02, 1.15, PAL.ink, -12 + i * 0.56, 0, -8.2, 4), cone(0.045, 0.12, PAL.ink, -12 + i * 0.56, 1.15, -8.2, 4)]), box(16.7, 0.05, 0.05, PAL.ink, -3.7, 0.95, -8.2), box(6.4, 0.05, 0.05, PAL.ink, 9.2, 0.95, -8.2), at(P.pineTree({ h: 4.6 }), 9.4, 0, -6.5), at(P.pineTree({ h: 5.4 }), 11, 0, -7.6), at(P.pineTree({ h: 5 }), -9.5, 0, -7.5), at(P.pineTree({ h: 4 }), -11, 0, -5.8), at(P.streetLamp({ h: 2.8, on: night }), 4.0, 0, -1.4), at(P.bench({ color: PAL.stone }), 7.6, 0, 0.6, -0.8), tufts(ctx, 30, -9, 9, -3.5, 4));
  // crows
  const crow = live(group(ball(0.09, PAL.ink, 0, 0, 0, 0), ball(0.06, PAL.ink, 0.09, 0.09, 0, 0), cone(0.02, 0.07, PAL.char, 0.16, 0.07, 0, 4), box(0.16, 0.03, 0.07, PAL.ink, -0.14, 0.01, 0))); st.add(at(crow, -2.1, 0.98, -0.8, 0.5)); st.anim(t => { crow.rotation.z = Math.max(0, Math.sin(t * 1.7)) * -0.3; });
  const small = (ctx.state?.age ?? 30) < 13; // a child would vanish behind the coffin
  const ch = []; for (const x of [-2.3, -1.5]) { const q = 1.9; st.add(at(P.chair({ color: PAL.ink }), x, 0, q, PI - 0.7)); ch.push(mk(x, q, PI - 0.7, 'sit')); }
  return st.end({ indoor: false, camera: { pos: [2.8, 2.9, 11.6], look: [-0.1, 2.0, -1.4], fov: 26 }, marks: { main: small ? mk(-2.0, 0.55, 0.85) : mk(-0.55, -0.95, 0.15), others: [mk(0.35, -1.0, -0.1), mk(1.45, 0.35, -1.3), mk(-1.45, -1.05, 0.35), small ? mk(-0.55, -0.95, 0.15) : mk(-2.3, 0.35, 1.3), mk(2.3, -0.5, -1.0), mk(2.2, 1.1, -1.6), mk(-3.3, 0.45, 1.3), ...ch, mk(3.0, 0.4, -1.3)] },
    lights: [{ x: 3.7, y: 2.6, z: -1.2, color: PAL.glow, intensity: 12 }, { x: -0.2, y: 2.6, z: 2.6, color: 0xffc58a, intensity: 11, distance: 10 }],
    cameras: [{ name: 'CROW CAM', pos: [-5.6, 2.4, 4], look: [0.2, 1, -0.6], fov: 34 }, { name: 'HEADSTONE CAM', pos: [0.7, 1.0, 5.8], look: [-0.4, 1.35, -1], fov: 32 }] });
}

function chapel(ctx) {
  const { rng, night } = ctx, stn = pick(rng, [0xd9cdb6, 0xcfc5b8, 0xe0cfae]), st = stage(ctx, shell({ w: 11, d: 6.6, h: 4.6, wall: stn, floor: 0xa98866, cap: tint(stn, 0.08), low: tint(stn, -0.08), lowH: 0.8, pat: 'tile', s: 1.1 })), z = -3.28;
  const jew = [0xd9604f, 0xe9b44c, 0x4f8fb5, 0x5f9f6f, 0x8a6bb0, 0xe58aa0], gw = night ? 0.45 : 0.95;
  // stained glass lancets
  const glass = (x, w, h, y0) => {
    const nx = Math.round(w / 0.24), ny = Math.round(h / 0.27), g = group(box(w + 0.3, h + 0.1, 0.08, PAL.white, 0, -0.1, 0.01), rot(tri(w + 0.3, w * 0.85, 0.08, PAL.white, 0, h, 0.01), 0, PI / 2, 0), box(w, h, 0.03, PAL.ink, 0, 0, 0.05), tri(w, w * 0.72, 0.03, PAL.ink, 0, h, 0.05));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const u = (i + 0.5) / nx - 0.5, v = (j + 0.5) / ny, d = Math.hypot(u * w, (v - 0.58) * h); const c = d < 0.24 ? jew[1] : d < 0.5 ? jew[0] : (j + Math.abs(i - (nx - 1) / 2)) % 3 < 1 ? jew[4] : (i + j) % 2 ? jew[2] : jew[3]; g.add(box(w / nx - 0.035, h / ny - 0.035, 0.02, c, u * w, j * h / ny + 0.015, 0.07, { glow: gw })); }
    g.add(tri(w * 0.62, w * 0.45, 0.03, jew[1], 0, h + 0.06, 0.06)); st.add(at(g, x, y0, z));
  };
  glass(0, 1.45, 2.2, 1.5); glass(-2.35, 0.95, 1.7, 1.55); glass(2.35, 0.95, 1.7, 1.55); glass(-4.4, 0.72, 1.4, 1.6); glass(4.4, 0.72, 1.4, 1.6);
  // ribs
  st.add([-3.4, -1.35, 1.35, 3.4].map(x => [cyl(0.16, 0.2, 4.0, tint(stn, 0.07), x, 0, z + 0.25, 7), box(0.5, 0.18, 0.5, tint(stn, 0.04), x, 0, z + 0.25), box(0.46, 0.16, 0.46, tint(stn, 0.04), x, 3.95, z + 0.25)]), [-3.4, 3.4].map(x => at(group(box(0.02, 0.9, 0.02, PAL.char, 0, -0.9, 0), box(0.24, 0.36, 0.24, PAL.glow, 0, -1.25, 0, { glow: 0.9 }), box(0.3, 0.05, 0.3, PAL.char, 0, -1.29, 0), cone(0.24, 0.18, PAL.char, 0, -0.9, 0, 4)), x, 4.42, 0.2)), box(11.2, 0.16, 0.2, PAL.walnut, 0, 4.42, 0.2));
  // chancel
  st.add(box(6.4, 0.18, 2.5, tint(stn, 0.05), 0, 0, -2.1), box(5, 0.18, 1.7, tint(stn, 0.08), 0, 0.18, -2.5), slab(1.5, 6.4, PAL.wine, 0, 0.022, 0.1), box(1.5, 0.02, 2.3, PAL.wine, 0, 0.18, -2.02), box(1.9, 0.85, 0.65, PAL.white, 0, 0.36, -2.65), box(2.1, 0.07, 0.75, PAL.honey, 0, 1.21, -2.65), box(0.7, 0.66, 0.7, PAL.wine, 0, 0.6, -2.63), box(0.06, 0.62, 0.05, PAL.mustard, 0, 1.28, -2.65), box(0.32, 0.06, 0.05, PAL.mustard, 0, 1.65, -2.65), [-0.75, 0.75].map(x => at(vase(rng), x, 1.28, -2.65, 0, 1.4)));
  const wax = (x, y, q, h) => { st.add(cyl(0.03, 0.03, h, PAL.white, x, y, q, 6)); return cone(0.025, 0.09, 0xffc060, x, y + h, q, 5, { glow: 1.6 }); }, fl = [];
  for (const s of [-1, 1]) { st.add(cyl(0.03, 0.03, 1.1, PAL.mustard, s * 1.9, 0.18, -1.7, 6), cyl(0.18, 0.2, 0.05, PAL.mustard, s * 1.9, 0.18, -1.7, 8), box(0.62, 0.05, 0.08, PAL.mustard, s * 1.9, 1.26, -1.7)); for (const k of [-0.25, 0, 0.25]) fl.push(wax(s * 1.9 + k, 1.3, -1.7, 0.2 + (k ? 0 : 0.1))); }
  st.add(at(group(box(1.1, 0.75, 0.4, PAL.walnut), box(1.15, 0.05, 0.45, PAL.char, 0, 0.75, 0), rep(12, i => cyl(0.045, 0.04, 0.09, [PAL.wine, PAL.coral, PAL.teal][i % 3], -0.45 + (i % 6) * 0.18, 0.8, -0.1 + (i / 6 | 0) * 0.2, 6))), -4.7, 0, -1.5, 0.9)); for (let i = 0; i < 6; i++) fl.push(cone(0.022, 0.07, 0xffc060, -4.85 + i * 0.11 * 0.62 + 0, 0.9, -1.2 - i * 0.14 * 0.78 - 0.1, 5, { glow: 1.6 }));
  const flames = live(oneMesh(group(...fl), 0xffc060, { glow: 1.6 })), piv = live(group(flames)); st.add(piv); st.anim(t => { flames.position.y = Math.sin(t * 11) * 0.004 + Math.sin(t * 17) * 0.003; flames.position.x = Math.sin(t * 7) * 0.004; });
  // organ + lectern
  st.add(at(group(box(1.5, 1.0, 0.6, PAL.walnut), rep(9, i => cyl(0.065, 0.065, 1.1 + (4 - Math.abs(i - 4)) * 0.24, PAL.mustard, -0.62 + i * 0.155, 1.0, -0.05, 7)), box(1.3, 0.04, 0.22, PAL.white, 0, 0.72, 0.38)), 4.6, 0, -1.7, -0.7), at(group(box(0.5, 1, 0.36, PAL.walnut), rot(box(0.6, 0.04, 0.45, PAL.honey, 0, 1.03, 0), 0.25), at(openBook(), 0, 1.08, 0.02)), 2.4, 0.18, -1.35, -0.4));
  // pews in the foreground
  const pew = w => group(box(w, 0.06, 0.42, PAL.walnut, 0, 0.4, 0), box(w, 0.55, 0.06, PAL.walnut, 0, 0.42, -0.24), box(w, 0.06, 0.1, PAL.honey, 0, 0.96, -0.24), [-1, 1].map(s => box(0.08, 0.95, 0.55, tint(PAL.walnut, 0.05), s * w / 2, 0, -0.02))), cong = [];
  for (const q of [0.55, 1.65, 2.75]) for (const s of [-1, 1]) { const a = PI - s * 0.12, x = s * 2.95; st.add(at(pew(3.1), x, 0, q, a)); for (const k of [-1, 0, 1]) cong.push(mk(x + k * 0.92, q + k * s * 0.11, a, 'sit')); if (q < 1) st.add(at(bouquet(rng, 6), s * 1.3, 0.75, q, 0, 1.3)); }
  for (const s of [-1, 0, 1]) { const b = beam([s * 2.35, 3.2, z + 0.2], [s * 1.9 + 0.8, 0.1, 0.4], 1, [jew[2], jew[1], jew[4]][s + 1], { opacity: night ? 0.04 : 0.1 }); b.scale.x = s ? 0.8 : 1.3; b.scale.z = 0.3; st.add(b); }
  const pickC = [1, 4, 0, 5, 7, 10, 8, 9].map(i => cong[i]);
  return st.end({ camera: { pos: [2.1, 3.3, 11], look: [0, 1.95, -0.8], fov: 26 }, marks: { main: mk(-0.4, -1.05, 0.5, undefined, 0.18), others: [mk(0.45, -1.05, -0.5, undefined, 0.18), mk(0.02, -1.85, 0, undefined, 0.36), mk(-1.35, -1.3, 0.6, undefined, 0.18), mk(1.45, -1.3, -0.6, undefined, 0.18), ...pickC] }, lights: [{ x: 0, y: 3.3, z: 0.3, color: 0xffc58a, intensity: 11, always: true }, { x: -4, y: 1.6, z: -0.8, color: 0xffa860, intensity: 5, always: true }, { x: 3.4, y: 2.4, z: -0.6, color: 0xffc58a, intensity: 6 }],
    cameras: [{ name: 'ORGAN PIPE CAM', pos: [4.6, 3.2, 3.4], look: [-0.7, 1.1, -1.2], fov: 32 }, { name: 'CANDLE CAM', pos: [-4.7, 2.7, 0.7], look: [0.3, 1.1, -1.3], fov: 32 }] });
}

// ── other floor plans; every mark keeps its meaning ──
const lt = (x, y, z, intensity = 9, color = PAL.glow, always = false, distance = 8) => ({ x, y, z, color, intensity, always, distance });
const cam = (name, pos, look, fov = 34) => ({ name, pos, look, fov });
const Z = -2.98, H = PI / 2;
/** Over-bed table with the meal; leaves the visitors' places beside the bed free. */
function bedTray(ctx, st) { if (ctx.meal) st.add(at(group(box(0.62, 0.04, 0.95, PAL.oak, 0, 1.12, 0.12), box(0.05, 1.1, 0.05, PAL.steel, 0, 0.03, 0.56), box(0.5, 0.04, 0.3, PAL.steel, 0, 0, 0.6)), -0.44, 0, 0.26, 1.1 - H), serve(ctx, -0.44, 1.16, 0.26, 1.1)); }

function groupClass(ctx) {               // tables for four, a reading corner, garden windows
  const { rng } = ctx, age = ctx.state?.age ?? 9, big = age >= 12, k = pick(rng, [PAL.coral, PAL.teal, PAL.mustard, PAL.plum]), st = stage(ctx, shell({ w: 11.4, h: 3.6, wall: 0xf1e6cd, low: tint(k, 0.08), lowH: 0.9, floor: 0xc99c6b })), S = [];
  st.add(at(shopWindow(ctx, 4.6, 1.8, { frame: PAL.white, bars: 4, view: 'green' }), 3.0, 1.15, Z), at(board(3.9, 1.35, big ? 0xf6f6f0 : 0x3d6152, big ? PAL.steel : PAL.oak), -2.3, 1.25, Z), at(text(pick(rng, big ? ['ESSAY DUE', 'DNA + RNA', 'F = M A'] : ['TODAY: MATHS', '6 X 7 = 42', 'WE ARE KIND']), 0.24, big ? PAL.navy : PAL.white), -2.3, 2.05, Z + 0.08), at(text(pick(rng, ['PAGE 12', 'PAGE 34', 'READ!']), 0.18, big ? PAL.coral : PAL.butter), -2.6, 1.55, Z + 0.08), at(clock(st, ctx), 0.25, 2.7, Z));
  for (const [i, [x, z]] of [[-0.6, 0.75], [2.9, 0.15], [-3.9, 0.15]].entries()) { st.add(at(P.table({ w: 1.5, d: 1.15, h: 0.72, color: PAL.cream }), x, 0, z), at(papers(rng, 4), x - 0.35, 0.73, z - 0.3), at(papers(rng, 3), x + 0.4, 0.73, z + 0.25), cyl(0.07, 0.06, 0.15, k, x, 0.73, z, 7), rep(4, j => box(0.02, 0.2, 0.02, [PAL.coral, PAL.teal, PAL.leaf, PAL.mustard][j], x - 0.03 + j * 0.02, 0.76, z))); for (const [dx, dz, a] of [[-0.38, -0.95, 0.15], [0.42, -0.95, -0.15], [1.08, 0.1, -H + 0.2], ...(i ? [[-1.08, 0.1, H - 0.2]] : [])]) { const m = mk(x + dx, z + dz, a, 'sit'); st.add(at(P.chair({ color: [k, PAL.sage, PAL.denim][i], seat: PAL.honey }), m.x, 0, m.z, a)); S.push(m); } }
  st.add(at(P.shelf({ rng, w: 1.6, h: 1.0, rows: 2, color: PAL.oak }), 5.45, 0, 0.6, -H), at(globe(), 5.4, 1.0, 0.4), at(P.rug({ w: 1.7, d: 1.3, color: k }), 4.6, 0, 1.9), ball(0.33, PAL.mustard, 4.7, 0.24, 1.9, 1), at(big ? backpack(PAL.navy) : teddy(PAL.honey), 4.1, 0.03, 1.9, -0.4), at(P.plant({ h: 1.3 }), -5.2, 0, -2.4), rep(5, i => at(backpack([PAL.coral, PAL.navy, PAL.moss, PAL.rose, PAL.mustard][i]), 1.3 + i * 0.75, 0, Z + 0.25)), !big && bunting(rng, [-5.6, 3.35, -2.6], [5.6, 3.35, -2.6], 16, 0.3), [-3.9, -0.4, 2.9].map(x => at(pendant(k, 0.6), x, 3.6, 0.2)), rail(11.4, 0.2, 3.6));
  return st.end({ camera: { pos: [2.6, 3, 10], look: [0, 1.4, -0.4], fov: 26 }, marks: { main: S[0], others: [mk(-2.2, -1.75, 0.5), ...S.slice(1), mk(1.35, -1.3, -0.7)] }, lights: [lt(-0.6, 2.7, 1, 11), lt(3, 2.7, 0.4, 8), lt(-3.9, 2.7, 0.2, 7)], cameras: [cam('PENCIL POT CAM', [1.9, 1.6, 3.8], [-0.9, 0.95, 0]), cam('BUNTING CAM', [-4, 3, 3.4], [-0.8, 0.8, 0], 36)] });
}
function rowsClass(ctx) {                // the class as the blackboard sees it
  const { rng } = ctx, age = ctx.state?.age ?? 9, big = age >= 12, wood = pick(rng, [PAL.oak, 0xb98c62, PAL.walnut]), k = pick(rng, [PAL.sage, PAL.sky, PAL.wine]), st = stage(ctx, shell({ w: 11, h: 3.7, wall: 0xe8d9b4, low: k, lowH: 1.2, floor: 0x9d7348, cap: PAL.walnut })), S = [];
  for (const z of [0.95, -0.55, -1.95]) for (const x of [-3.9, -2.2, -0.5, 1.2]) { st.add(at(P.chair({ color: PAL.walnut, seat: k }), x, 0, z - 0.62), at(schoolDesk(rng, wood), x, 0, z)); S.push(mk(x, z - 0.62, 0, 'sit')); if (rng() < 0.35) st.add(at(backpack(pick(rng, [PAL.coral, PAL.navy, PAL.moss, PAL.mustard])), x + 0.55, 0, z - 0.6)); }
  st.add(at(group(box(2.8, 1.5, 0.04, PAL.sky), box(2.9, 0.07, 0.07, PAL.walnut, 0, 1.5, 0), box(2.9, 0.07, 0.07, PAL.walnut, 0, -0.05, 0), [[-0.95, 0.9, 0.7, 0.45], [-0.7, 0.4, 0.32, 0.5], [0.15, 1.0, 0.55, 0.3], [0.2, 0.45, 0.45, 0.5], [0.8, 0.95, 0.9, 0.42], [1.05, 0.3, 0.4, 0.25]].map(([x, y, w, h]) => box(w, h, 0.02, tint(PAL.moss, x * 0.04), x, y, 0.03))), -2.0, 1.55, Z + 0.03), rep(2, i => at(pane(ctx, { w: 1.6, h: 1.5 }), 0.9 + i * 2, 1.5, Z)), at(clock(st, ctx, 0.28), -4.4, 2.6, Z), at(cabinet(1.2, 1.7, 0.45, wood, 2, 2), 4.7, 0, -2.6), at(P.bookStack(rng, 5), 4.5, 1.7, -2.6), at(globe(), 5.0, 1.7, -2.6));
  st.add(at(desk(1.5, 0.75, PAL.walnut), 4.0, 0, 0.9, -H - 0.15), ball(0.06, PAL.coral, 4.0, 0.82, 1.2, 0), at(P.bookStack(rng, 4), 4.0, 0.76, 0.55), !big && rep(9, i => at(box(0.28, 0.28, 0.02, [PAL.coral, PAL.butter, PAL.teal, PAL.rose][i % 4]), -4 + i * 0.5, 3.25, Z + 0.02)), at(P.plant({ h: 1.2 }), 2.45, 0, -2.6), [-3, 0, 3].map(x => at(pendant(PAL.white, 0.7), x, 3.7, 0)), rail(11, 0, 3.7));
  return st.end({ camera: { pos: [2.5, 3, 10], look: [0, 1.4, -0.4], fov: 26 }, marks: { main: S[2], others: [mk(2.75, 0.75, -1.15), S[1], S[3], S[5], S[6], S[7], S[4], S[0], S[9], S[10]] }, lights: [lt(-1, 2.8, 1.4, 11), lt(3.4, 2.7, 0.8, 8), lt(-4, 2.7, 0, 6)], cameras: [cam('BLACKBOARD CAM', [-1.8, 1.9, 4.2], [-0.4, 0.95, 0.2]), cam('MAP CAM', [3.6, 2.9, 3.4], [-0.5, 0.8, 0], 36)] });
}

const cityPad = ctx => snowy(ctx) ? 0xdadeda : 0xb9b3a6;
function courtYard(ctx) {                // town school: a painted court between brick walls, a rope dome
  const { rng } = ctx, st = stage(ctx, outdoors(ctx)), k = pick(rng, [PAL.teal, PAL.coral, PAL.denim]), pad = cityPad(ctx), cr = snowy(ctx) ? 0xd2dadb : tint(k, 0.06), br = pick(rng, [PAL.brick, 0xc48a62]);
  st.add(slab(17, 8.4, pad, 0, 0.02, -0.9), slab(6.4, 4.4, cr, 0.4, 0.035, 0.5), [-1.9, 1.9].map(z => slab(6, 0.07, PAL.white, 0.4, 0.045, 0.5 + z)), [-2.95, 0, 2.95].map(x => slab(0.07, 3.8, PAL.white, 0.4 + x, 0.045, 0.5)), box(17, 1.5, 0.3, br, 0, 0, -4.9), box(17.2, 0.12, 0.42, PAL.cream, 0, 1.5, -4.9), rep(9, i => { const x = -6.4 + i * 1.6; return i % 3 === 0 ? ball(0.42, [PAL.butter, PAL.coral, PAL.mint][i / 3], x, 0.8, -4.72, 1) : i % 3 === 1 ? tri(0.9, 0.9, 0.04, [PAL.leaf, PAL.sky, PAL.rose][i / 3 | 0], x, 0.25, -4.72) : box(0.7, 0.7, 0.04, [PAL.lilac, PAL.mustard, PAL.teal][i / 3 | 0], x, 0.4, -4.72); }), at(facades(ctx, { x0: -13, x1: 13, z: -9, shops: false }), 0, 0, 0));
  st.add(at(group(box(0.14, 3, 0.14, PAL.char), box(1.3, 0.9, 0.06, PAL.white, 0, 2.5, 0.35), box(0.5, 0.4, 0.02, k, 0, 2.62, 0.39), beam([0, 2.8, 0], [0, 2.8, 0.34], 0.08, PAL.char), at(group(rot(new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.025, 4, 12), mat(PAL.coral)), H)), 0, 2.6, 0.62), rep(8, i => beam([Math.cos(i * 0.785) * 0.22, 2.6, 0.62 + Math.sin(i * 0.785) * 0.22], [Math.cos(i * 0.785) * 0.13, 2.25, 0.62 + Math.sin(i * 0.785) * 0.13], 0.012, PAL.white))), 1.6, 0, -2.6));
  const dome = group(), R = 1.35, pt = (i, j) => { const a = i * PI / 4 + j * PI / 8, e = j * 0.5; return [Math.cos(a) * R * Math.cos(e), Math.sin(e) * R * 1.05, Math.sin(a) * R * Math.cos(e)]; }; for (let j = 0; j < 3; j++) for (let i = 0; i < 8; i++) dome.add(beam(pt(i, j), pt(i, j + 1), 0.06, k === PAL.coral ? PAL.teal : PAL.coral), beam(pt(i + 1, j), pt(i, j + 1), 0.06, PAL.mustard)); st.add(at(dome, -5, 0, -1.9));
  const bl = live(ball(0.16, 0xd9823c, 0.5, 0.2, 1.4)); st.add(bl); st.anim(t => { bl.position.y = 0.2 + Math.abs(Math.sin(t * 3.2)) * 0.6; });
  st.add(at(P.bench({ color: k }), -1.5, 0, -2.75), at(P.bench({ color: k }), 5.2, 0, -1.6, -0.5), [-3.2, 3.9, 6.6].map(x => at(sTree(ctx, rng, 3.3), x, 0, -4.1)), at(P.streetLamp({ on: ctx.night }), 7, 0, -2), at(backpack(PAL.mustard), -1.0, 0.45, -2.75), at(nameSign(ctx, 'SCHOOL', 2.4, 0.28, PAL.white, PAL.navy), -1.4, 1.75, -4.75));
  return st.end({ indoor: false, camera: { pos: [2.6, 3, 11.8], look: [0, 1.45, -1.2], fov: 26 }, marks: { main: mk(-0.6, 0.7, 0.4), others: [mk(0.6, 0.9, -0.6), mk(-1.8, -2.68, 0.1, 'sit'), mk(2.1, 1.6, -1), mk(-2.4, 0.4, 1), mk(-4.1, 1.5, 1.1), mk(1.6, -1.1, PI - 0.2), mk(-3.3, -0.9, 0.6), mk(4.4, 0.4, -1.2), mk(-1.4, 2.2, 0.9)] },
    lights: [lt(-4, 3, 1, 11, PAL.glow, false, 9), lt(2.4, 3, 2.2, 12, PAL.glow, false, 10)], cameras: [cam('HOOP CAM', [2.8, 3.1, 3.4], [-0.5, 0.7, 0.5], 36), cam('CHALK CAM', [-2.4, 0.9, 4.4], [-0.1, 0.95, 0.6])] });
}
function woodYard(ctx) {                 // village school: a tree house, logs, a roundabout
  const { rng } = ctx, st = stage(ctx, outdoors(ctx)), sn = snowy(ctx), W = 0xa9784a, k = pick(rng, [PAL.coral, PAL.mustard, PAL.teal]), bark = sn ? 0xdad6cc : 0xb58f62;
  st.add(cyl(3.1, 3.1, 0.03, bark, -4.3, 0.0, -1.4, 18), cyl(1.9, 1.9, 0.03, bark, 3.9, 0, -0.9, 16), slab(9, 2.6, sn ? 0xd3d6d3 : 0xd2bb8e, 0, 0.018, 1.1));
  // tree house
  st.add(at(group(cyl(0.3, 0.45, 3.2, PAL.bark, 0, 0, 0, 8), box(2.3, 0.12, 1.9, W, 0, 1.4, 0.1), box(1.5, 1.05, 1.1, tint(W, 0.05), 0, 1.5, -0.2), box(0.45, 0.8, 0.03, PAL.walnut, 0.3, 1.52, 0.37), box(0.35, 0.35, 0.03, PAL.butter, -0.4, 1.85, 0.37, { glow: 0.4 }), prism(1.8, 0.7, 1.5, k, 0, 2.55, -0.2), [-1.1, 1.1].map(x => [box(0.08, 1.4, 0.08, W, x, 0, 0.95), box(0.06, 0.5, 0.06, W, x, 1.5, 0.98)]), box(2.3, 0.06, 0.05, W, 0, 1.95, 0.98), [-0.2, 0.2].map(x => beam([-0.55 + x, 0, 1.55], [-0.55 + x, 1.5, 1.02], 0.05, W)), rep(5, i => box(0.45, 0.05, 0.05, W, -0.55, 0.25 + i * 0.27, 1.47 - i * 0.095))), -4.6, 0, -2.3), at(sTree(ctx, rng, 5), -4.6, 0, -3.3));
  const ra = live(bake(group(cyl(1.05, 1.05, 0.1, k, 0, 0.2, 0, 14), cyl(0.08, 0.08, 0.95, PAL.steel, 0, 0.2, 0, 7), rep(4, i => { const a = i * H; return [beam([0, 1.05, 0], [Math.cos(a) * 0.95, 0.95, Math.sin(a) * 0.95], 0.05, PAL.white), beam([Math.cos(a) * 0.95, 0.3, Math.sin(a) * 0.95], [Math.cos(a) * 0.95, 0.95, Math.sin(a) * 0.95], 0.05, PAL.white)]; })))); st.add(at(ra, 3.9, 0, -0.9), cyl(0.3, 0.3, 0.2, PAL.char, 3.9, 0, -0.9, 8)); st.anim(t => { ra.rotation.y = t * 0.6; });
  st.add(rot(cyl(0.24, 0.24, 1.9, W, -0.65, 0.24, -2.2, 9), 0, 0, -H), rep(5, i => cyl(0.2, 0.22, 0.2 + i * 0.09, W, 1.0 + i * 0.45, 0, -2.3 + (i % 2) * 0.35, 8)), at(group(box(5.4, 2.4, 2.8, PAL.cream), prism(3.4, 1.4, 5.8, 0x9b5a48, 0, 2.4, 0).rotateY(H), box(1, 1.7, 0.08, k, 0, 0, 1.42), [-1.7, 1.7].map(x => [box(1.1, 1.1, 0.06, PAL.white, x, 0.7, 1.41), box(0.95, 0.95, 0.06, ctx.night ? PAL.glow : PAL.sky, x, 0.77, 1.43, { glow: ctx.night ? 0.7 : 0.2 })]), at(sign('SCHOOL', 0.24, PAL.white, k), 0, 1.95, 1.42)), 2.6, 0, -8), at(fence(40, PAL.oak), 0, 0, -5), rep(5, i => at(sTree(ctx, rng, range(rng, 3.2, 4.6)), [-10, -7.8, -1.6, 7.6, 10][i], 0, [-6, -8.5, -7.5, -6, -4][i])), tufts(ctx, 40, -11, 11, -4.8, 2.8));
  return st.end({ indoor: false, camera: { pos: [2.6, 3, 11.8], look: [0, 1.45, -1.2], fov: 26 }, marks: { main: mk(-0.6, 0.7, 0.4), others: [mk(0.6, 0.9, -0.6), mk(-0.75, -2.2, 0.15, 'sit', 0.02), mk(2.1, 1.7, -1), mk(-2.4, 0.4, 1), mk(-4.3, 0.9, 1.0), mk(-3.7, -1.55, 0.3, undefined, 1.52), mk(2.3, -0.9, 1.3), mk(-1.6, 2.2, 0.9), mk(5.4, 0.5, -1.2)] },
    lights: [lt(-4, 3, 1, 11, PAL.glow, false, 9), lt(2.4, 3, 2.2, 12, PAL.glow, false, 10)], cameras: [cam('TREE HOUSE CAM', [-3.6, 3, 2.8], [-0.4, 0.7, 0.6], 38), cam('ROUNDABOUT CAM', [2.8, 1.1, 4.4], [-0.4, 0.95, 0.6])] });
}

function sharedWard(ctx) {               // two beds with a curtain between them, a long window
  const { rng } = ctx, c = pick(rng, [PAL.mint, PAL.sky, PAL.butter]), st = stage(ctx, shell({ w: 11, h: 3.4, wall: 0xe4eae4, low: tint(c, -0.02), floor: 0xb9c0bb, pat: 'tile', s: 1.1 })), a = 1.1, x = -0.75, q = 0.1;
  st.add(at(wardBed({ blanket: c }), x, 0, q, a), at(wardBed({ blanket: PAL.white }), 3.55, 0, -1.5, 0.55), at(heartMonitor(st, 0.8), -2.4, 0, -1.6, 0.5), at(ivStand(), 2.4, 0, -2.4), at(shopWindow(ctx, 5.4, 1.5, { frame: PAL.white, bars: 5 }), -1.4, 1.35, Z), box(0.05, 0.05, 3, PAL.steel, 1.9, 2.75, -1.5), rot(at(drape(1.5, 2.3, c), 1.9, 0.42, -2.15), 0, H), at(cabinet(0.5, 0.62, 0.45, PAL.white, 1, 2, PAL.oak), -2.95, 0, 0.45, 0.6), at(vase(rng), -2.95, 0.67, 0.45), at(P.chair({ color: PAL.steel, seat: PAL.teal }), 1.45, 0, 0.0, -1.0), at(P.chair({ color: PAL.steel, seat: PAL.teal }), 1.5, 0, 1.5, -1.8));
  st.add(at(redCross(0.36), 3.6, 2.4, Z + 0.03), at(clock(st, ctx), 2.5, 2.75, Z), at(sign('WARD ' + (1 + (rng() * 9 | 0)), 0.16, PAL.white, PAL.teal), 4.7, 2.5, Z), at(trolley(rng), 4.6, 0, 1.4, -0.4), at(P.door({ color: PAL.sage }), -5.48, 0, 0.6, H), at(P.plant({ h: 1.2, pot: PAL.white }), -4.9, 0, -2.4), [-2, 2.4].map(x => at(tube(1.7), x, 3.4, 0)), rail(11, 0, 3.4, PAL.white)); bedTray(ctx, st);
  return st.end({ camera: { pos: [2.6, 2.95, 9.2], look: [0, 1.3, -0.4], fov: 26 }, marks: { main: mk(x, q, a, 'lie', LIE), others: [mk(1.45, 0.05, -1.0, 'sit'), mk(1.5, 1.5, -1.8, 'sit'), mk(0.45, -1.35, -0.6), mk(-1.6, 1.5, 2.4), mk(2.75, 0.75, -1.2)] },
    lights: [lt(-1.2, 2.6, 0.4, 9, 0xf4fbff), lt(3.4, 2.5, 0.2, 7, 0xf4fbff), lt(-0.6, 1.7, -1.2, 2, PAL.glow, true)], cameras: [cam('DRIP CAM', [1.9, 1.5, 3.7], [-0.9, 0.95, -0.1]), cam('CURTAIN RAIL CAM', [2.2, 3, 2.6], [-1, 0.75, 0.1], 36)] });
}
function oldWardRoom(ctx) {              // an old house turned hospital: tall windows, wallpaper, a lamp
  const { rng } = ctx, c = pick(rng, [PAL.rose, PAL.sage, PAL.lilac]), st = stage(ctx, shell({ w: 9.8, h: 3.8, wall: tint(c, 0.12), low: PAL.white, lowH: 1.1, floor: 0xa97c50, cap: PAL.white })), a = 1.1, x = -0.75, q = 0.1;
  st.add(rep(20, i => box(0.05, 2.6, 0.01, tint(c, 0.05), -4.7 + i * 0.49, 1.15, Z + 0.006)), at(wardBed({ blanket: pick(rng, [PAL.coral, PAL.teal, PAL.butter]) }), x, 0, q, a), [-2.6, 0.9].map(u => [at(pane(ctx, { w: 1.4, h: 2.1, view: 'green' }), u, 0.95, Z), [-1, 1].map(s => at(drape(0.42, 2.6, c), u + s * 0.95, 0.65, Z + 0.16))]), at(heartMonitor(st, 0.75), -0.85, 0, -1.95, 0.1), at(cabinet(0.55, 0.62, 0.5, PAL.walnut, 1, 2), -2.75, 0, 0.7, 0.5), at(P.lamp({ h: 0.5 }), -2.75, 0.62, 0.7), at(P.rug({ w: 2, d: 1.4, color: PAL.wine }), 2.3, 0, 0.5), at(armchair(PAL.moss), 1.85, 0, -0.45, -0.9), at(armchair(PAL.mustard), 2.0, 0, 1.35, -1.7));
  st.add(at(group(box(1.5, 1.05, 0.35, PAL.white), box(1.7, 0.1, 0.45, PAL.white, 0, 1.05, 0), box(0.8, 0.7, 0.04, PAL.char, 0, 0, 0.17), rep(3, i => rot(cyl(0.07, 0.07, 0.6, PAL.bark, -0.3, 0.08 + i * 0.1, 0.24, 6), 0, 0, -H))), 3.4, 0, Z + 0.2), at(bouquet(rng, 9), 3.0, 1.15, Z + 0.25, 0, 1.3), at(teddy(PAL.honey), 3.9, 1.15, Z + 0.25), at(P.painting({ w: 1.1, h: 0.8, frame: PAL.mustard }), 3.4, 1.75, Z), at(clock(st, ctx), 2.25, 2.95, Z), at(balloons(st, rng, 3), 4.4, 0, -1.4), at(trolley(rng, PAL.white), 3.8, 0, 0.9, -0.5), at(P.door({ color: PAL.white }), -4.88, 0, 1.0, H), at(pendant(c, 0.7), 0.6, 3.8, 0.3)); bedTray(ctx, st);
  return st.end({ camera: { pos: [2.6, 2.95, 8.9], look: [-0.1, 1.35, -0.4], fov: 26 }, marks: { main: mk(x, q, a, 'lie', LIE), others: [mk(1.85, -0.42, -0.9, 'sit'), mk(2.0, 1.35, -1.7, 'sit'), mk(0.45, -1.35, -0.6), mk(-1.6, 1.5, 2.4), mk(3.0, 0.2, -1.2)] },
    lights: [lt(-2.4, 1.6, 0.4, 6, PAL.glow, true), lt(0.8, 2.6, 0.6, 9), lt(3.4, 2.2, -0.6, 5, PAL.peach)], cameras: [cam('MANTELPIECE CAM', [3.2, 2.1, 2.8], [-0.9, 0.8, 0]), cam('BEDSIDE LAMP CAM', [0.9, 1.5, 3.7], [-1, 0.95, -0.1])] });
}

function villageDoctor(ctx) {            // a practice in a front room
  const { rng } = ctx, c = pick(rng, [PAL.wine, PAL.pine, PAL.denim]), st = stage(ctx, shell({ w: 10, h: 3.5, wall: 0xeedfc0, floor: 0x9c7048, low: PAL.white, lowH: 1.1, cap: PAL.white }));
  st.add(at(group(box(1.95, 0.44, 0.72, PAL.walnut), box(2.05, 0.22, 0.78, c, 0, 0.44, 0), rot(box(0.55, 0.12, 0.72, tint(c, 0.05), -0.86, 0.62, 0), 0, 0, -0.35)), -0.9, 0, -1.15, 0.12), box(0.6, 0.18, 0.35, PAL.oak, -0.6, 0, -0.42), at(shopWindow(ctx, 2.6, 1.8, { frame: PAL.white, view: 'green' }), -1.3, 1.2, Z), [-1, 1].map(s => at(drape(0.42, 2.3, c), -1.3 + s * 1.5, 0.95, Z + 0.16)), at(bookWall(rng, 2.3, 2.5, 5, PAL.walnut), 3.5, 0, Z + 0.18), at(skeleton(), 1.4, 0, -2.4, -0.1), at(desk(1.7, 0.8, PAL.walnut), 3.4, 0, -0.6, PI + 0.25), at(P.lamp({ h: 0.5, shade: PAL.leaf }), 4.0, 0.76, -0.7), at(papers(rng, 4), 3.3, 0.76, -0.5), at(officeChair(c), 3.25, 0, -1.4, 0.2), at(P.chair({ color: PAL.walnut, seat: c }), 2.9, 0, 0.9, -2.4));
  st.add(at(group(box(0.4, 0.08, 0.5, PAL.steel), box(0.07, 1.35, 0.07, PAL.steel, 0, 0.05, -0.2), box(0.55, 0.05, 0.05, PAL.white, 0.05, 1.32, -0.15)), -3.0, 0, -1.4, 0.4), box(0.8, 1.2, 0.04, PAL.white, -4.0, 1.45, Z + 0.02), ['E', 'FP', 'TOZ', 'LPED'].map((t, i) => at(text(t, [0.28, 0.19, 0.13, 0.1][i], PAL.ink), -4.0, [2.28, 2.02, 1.82, 1.65][i], Z + 0.045)), at(P.rug({ w: 3, d: 1.8, color: c }), 0.6, 0, 0.7), at(armchair(PAL.sand), -4.2, 0, 0.6, 1.2), at(P.plant({ h: 1.4 }), -4.5, 0, -2.2), at(clock(st, ctx), 1.4, 2.7, Z), [-0.9, 2.8].map(x => at(pendant(c, 0.6), x, 3.5, 0.2)));
  return st.end({ camera: { pos: [2.6, 2.8, 9], look: [0, 1.4, -0.5], fov: 26 }, marks: { main: mk(-0.6, -1.0, 0.25, 'sit', 0.22), others: [mk(0.75, -0.55, -1.2), mk(-2.0, -0.1, 1.2), mk(2.9, 0.9, -2.4, 'sit'), mk(3.25, -1.4, 0.1, 'sit')] }, lights: [lt(-0.6, 2.5, 0.5, 10), lt(3.3, 2, 0.2, 7)], cameras: [cam('BOOKCASE CAM', [2.8, 2.2, 3.4], [-0.7, 0.9, -0.9]), cam('SKELETON CAM', [-3.9, 2.4, 3.2], [0.2, 0.9, -0.7])] });
}
function modernBank(ctx) {               // glass, desks and cash machines instead of a vault
  const { rng } = ctx, c = pick(rng, [PAL.teal, PAL.coral, PAL.denim]), st = stage(ctx, shell({ w: 11, h: 3.9, wall: 0xe6e8e4, floor: 0xb4afa6, pat: 'tile', s: 1.1, cap: PAL.white }));
  st.add(at(shopWindow(ctx, 4.6, 2.5, { frame: PAL.char, bars: 4 }), -2.0, 0.5, Z), at(nameSign(ctx, 'CITY BANK', 3, 0.3, PAL.white, c, { glow: 0.5 }), 3.7, 2.68, Z), box(3.2, 2.05, 0.06, tint(c, 0.05), 3.7, 0.4, Z + 0.03), rep(3, i => box(0.3, 0.3 + i * 0.35, 0.03, PAL.white, 3.0 + i * 0.45, 0.9, Z + 0.07)), at(counter(3.6, { c, top: PAL.white, h: 1.05, d: 0.6 }), 1.75, 0, 0.0, -H), at(monitor(), 1.9, 1.05, 1.15, -H - 0.3 + PI), at(monitor(), 1.9, 1.05, -0.6, H + 0.3), at(papers(rng, 3), 1.65, 1.05, 0.7), rep(2, i => at(group(box(0.8, 1.75, 0.55, c), box(0.5, 0.36, 0.03, PAL.screen, 0, 1.15, 0.28, { glow: 0.8 }), box(0.5, 0.05, 0.12, PAL.char, 0, 0.95, 0.3), box(0.3, 0.05, 0.03, PAL.ink, 0, 0.75, 0.28), at(text('ATM', 0.14, PAL.white), 0, 1.56, 0.29)), -5.15, 0, -1.6 + i * 1.1, H)));
  st.add(at(benchSeat(1.8, c), -4.6, 0, 1.4, 1.1), at(P.plant({ h: 1.6, pot: PAL.white }), 0.75, 0, -2.4), at(P.plant({ h: 1.4, pot: PAL.white }), 5.0, 0, -2.4), slab(4.4, 1.2, c, -1.3, 0.012, 0.9), at(P.table({ w: 0.7, d: 0.7, h: 1.0, color: PAL.white }), -2.4, 0, -1.5), at(papers(rng, 4), -2.4, 1.01, -1.5), at(clock(st, ctx, 0.28), 1.1, 3.1, Z), [-3.2, 0, 3.2].map(x => at(group(cyl(0.5, 0.5, 0.08, PAL.white, 0, 0, 0, 12), cyl(0.42, 0.42, 0.02, PAL.glow, 0, -0.015, 0, 12, { glow: 1 }), cyl(0.015, 0.015, 0.8, PAL.char, 0, 0.08, 0, 4)), x, 3.1, 0.2)));
  return st.end({ camera: { pos: [2.4, 3.1, 9.8], look: [-0.1, 1.6, -0.5], fov: 26 }, marks: { main: mk(0.75, 0.95, 1.2), others: [mk(2.65, 0.95, -1.35), mk(2.65, -0.7, -1.3), mk(-0.45, 1.05, 1.5), mk(-1.6, 0.85, 1.4), mk(-2.8, 1.0, 1.3), mk(-4.6, 1.4, 1.1, 'sit'), mk(0.85, -0.75, 1.5), mk(-3.95, -1.1, -H)] }, lights: [lt(-1.6, 2.8, 0.6, 11), lt(2.8, 2.8, 0.8, 10)], cameras: [cam('CASH MACHINE CAM', [-4.4, 2.6, 3], [0.8, 1, 0.6], 36), cam('SECURITY CAM 04', [4.8, 3.6, 3.4], [0.2, 0.9, 0.4], 36)] });
}
function gardenTherapy(ctx) {            // white room, wide window, two chairs and a sofa
  const { rng } = ctx, c = pick(rng, [PAL.sage, PAL.peach, PAL.sky]), st = stage(ctx, shell({ w: 9.6, h: 3.4, wall: 0xf0ece0, floor: 0xcba878, cap: PAL.white }));
  st.add(at(shopWindow(ctx, 4.8, 2, { frame: PAL.oak, bars: 4, view: 'green' }), -0.8, 0.9, Z), [-1, 1].map(s => at(drape(0.5, 2.7, c), -0.8 + s * 2.7, 0.4, Z + 0.16)), at(P.rug({ w: 3.8, d: 2.4, color: c }), 0.3, 0, 0.2), at(armchair(PAL.mustard), -1.1, 0, -0.2, 0.75), at(armchair(PAL.teal), 1.75, 0, -0.1, -0.9), at(P.sofa({ w: 1.7, color: PAL.sand }), -3.6, 0, 0.4, 1.2), at(roundTable(0.34, PAL.oak, 0.45), 0.3, 0, 0.45), box(0.22, 0.1, 0.13, PAL.sky, 0.25, 0.47, 0.42), box(0.1, 0.07, 0.03, PAL.white, 0.25, 0.57, 0.42), at(P.mug(PAL.cream), 0.48, 0.47, 0.55), at(P.shelf({ rng, w: 1.5, h: 1.9, color: PAL.oak }), 3.3, 0, -2.75), at(P.plant({ h: 1.7, pot: PAL.white }), 4.3, 0, -1.6), at(P.plant({ h: 1.1, pot: PAL.clay }), -4.3, 0, -2.3), at(P.lamp({ h: 1.7 }), 2.6, 0, -1.3), at(P.painting({ w: 1.2, h: 0.9, frame: PAL.oak, a: c, b: PAL.white }), 4.77, 1.4, 0.4, -H), at(clock(st, ctx), 3.3, 2.6, Z), at(pendant(PAL.cream, 0.6), 0.3, 3.4, 0.3));
  return st.end({ camera: { pos: [2.2, 2.6, 8.6], look: [0.05, 1.2, -0.5], fov: 26 }, marks: { main: mk(-1.08, -0.18, 0.75, 'sit'), others: [mk(1.73, -0.08, -0.9, 'sit'), mk(-3.55, 0.42, 1.2, 'sit'), mk(3.0, 1.4, -1.8)] }, lights: [lt(0.3, 2.4, 0.9, 9, PAL.glow, true), lt(2.6, 1.7, -1, 5, PAL.glow, true)], cameras: [cam('TISSUE BOX CAM', [1.9, 1.3, 3.2], [-0.9, 0.95, -0.1]), cam('FERN CAM', [3.4, 2.5, 2.6], [-0.9, 0.8, 0], 36)] });
}

const plans = (...f) => ctx => f[layout(ctx, f.length)](ctx);
export const SETS = {
  'school/classroom': plans(classroom, groupClass, rowsClass), 'school/nap_room': napRoom, 'school/cafeteria': schoolCafeteria, 'school/playground': plans(playground, courtYard, woodYard), 'school/stage': stagePlay, 'school/gym': schoolGym,
  'university/hall': lectureHall, 'university/library': library, 'university/lab': lab, 'university/cafeteria': uniCafeteria, 'university/graduation': graduation,
  hospital, 'hospital/room': plans(hospitalRoom, sharedWard, oldWardRoom), 'hospital/delivery': delivery, doctor_office: plans(doctorOffice, villageDoctor), therapy_office: plans(therapyOffice, gardenTherapy),
  courthouse, police_station: policeStation, bank: plans(bank, modernBank), care_home: careHome, cemetery, chapel,
};
