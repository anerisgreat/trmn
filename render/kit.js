// kit.js — shared low-poly building blocks. Every set, prop and character uses these,
// so the whole show has one look. Units: metres. y is the BOTTOM of a shape, not its centre.
import * as THREE from 'three';
export { THREE };

// Warm, slightly faded palette. Prefer these over ad-hoc hex values.
export const PAL = Object.freeze({
  cream: 0xf2e3c6, sand: 0xdcc09a, clay: 0xc97b5a, brick: 0xa8553f, rust: 0x8c4a32,
  peach: 0xf0b48c, coral: 0xe07a5f, rose: 0xd9929a, plum: 0x6d4a5e, wine: 0x7a3440,
  butter: 0xf3d58a, mustard: 0xd9a441, honey: 0xc98a3c,
  sage: 0x9db38a, moss: 0x6f8b57, leaf: 0x5f9460, pine: 0x3c6350, mint: 0xb9d8c2,
  sky: 0x9cc9dd, teal: 0x4f8f8f, denim: 0x4d6d92, navy: 0x2d3b55, lilac: 0xb6a6cc,
  oak: 0xb08357, walnut: 0x7a5538, bark: 0x5b4232, char: 0x33302f, ink: 0x23252e,
  steel: 0x8d979f, stone: 0xa7a196, fog: 0xcfd0c8, white: 0xf7f3ea,
  asphalt: 0x565a63, grass: 0x86a860, dirt: 0x9c7a55, water: 0x5fa3b5, snow: 0xeef2f3,
  glow: 0xffd9a0, neon: 0xff7d9c, screen: 0x9fd8ea,
});

const _mats = new Map();
/** Cached flat Lambert material. opts: { glow: 0..n emissive strength, opacity, double, basic } */
export function mat(color, { glow = 0, opacity = 1, double = false, basic = false } = {}) {
  const key = `${color}|${glow}|${opacity}|${double}|${basic}`;
  let m = _mats.get(key);
  if (!m) {
    const base = { color, transparent: opacity < 1, opacity, side: double ? THREE.DoubleSide : THREE.FrontSide };
    m = basic ? new THREE.MeshBasicMaterial(base)
      : new THREE.MeshLambertMaterial({ ...base, flatShading: true, emissive: glow ? color : 0, emissiveIntensity: glow });
    m.userData.shared = true;               // never dispose, never mutate: clone first
    _mats.set(key, m);
  }
  return m;
}

const _geos = new Map();
function geo(key, make) {
  let g = _geos.get(key);
  if (!g) { g = make(); g.userData.shared = true; _geos.set(key, g); }
  return g;
}

function place(g, color, x, y, z, opts) {
  const m = new THREE.Mesh(g, mat(color, opts));
  m.position.set(x, y, z);
  const see = (opts?.opacity ?? 1) < 1;
  m.castShadow = !see && !opts?.basic;
  m.receiveShadow = !see && !opts?.basic;
  return m;
}

const boxGeo = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
export function box(w, h, d, color, x = 0, y = 0, z = 0, opts) {
  const m = place(boxGeo(), color, x, y, z, opts); m.scale.set(w, h, d); return m;
}
/** Tapered cylinder; seg 5-8 looks best. Cone: rTop = 0. */
export function cyl(rTop, rBot, h, color, x = 0, y = 0, z = 0, seg = 8, opts) {
  const R = Math.max(rTop, rBot) || 1, a = +(rTop / R).toFixed(3), b = +(rBot / R).toFixed(3);
  const m = place(geo(`cyl${a}|${b}|${seg}`, () => new THREE.CylinderGeometry(a, b, 1, seg).translate(0, 0.5, 0)), color, x, y, z, opts);
  m.scale.set(R, h, R); return m;
}
export const cone = (r, h, color, x, y, z, seg = 7, opts) => cyl(0, r, h, color, x, y, z, seg, opts);
/** Faceted ball. Here y IS the centre. */
export function ball(r, color, x = 0, y = 0, z = 0, detail = 1, opts) {
  const m = place(geo(`ico${detail}`, () => new THREE.IcosahedronGeometry(1, detail)), color, x, y, z, opts);
  m.scale.setScalar(r); return m;
}
/** Triangular prism, ridge along x: roofs, tents, books. */
export function prism(w, h, d, color, x = 0, y = 0, z = 0, opts) {
  const g = geo('prism', () => {
    const s = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
    return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2);
  });
  const m = place(g, color, x, y, z, opts); m.scale.set(w, h, d); return m;
}
/** Flat ground/rug disc or rectangle lying on y. */
export function slab(w, d, color, x = 0, y = 0, z = 0, opts) { return box(w, 0.04, d, color, x, y - 0.04, z, opts); }
export function disc(r, color, x = 0, y = 0, z = 0, seg = 16, opts) { return cyl(r, r, 0.04, color, x, y - 0.04, z, seg, opts); }
/** Square beam between two [x,y,z] points: rails, wires, branches, legs. */
export function beam(a, b, t, color, opts) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const m = box(t, A.distanceTo(B), t, color, ...a, opts);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
  return m;
}
export function group(...kids) { const g = new THREE.Group(); for (const k of kids.flat(9)) if (k) g.add(k); return g; }
/** Position an object: at(obj, x, y, z, rotationY, scale) */
export function at(o, x = 0, y = 0, z = 0, ry = 0, s = 1) {
  o.position.set(x, y, z); o.rotation.y = ry; if (s !== 1) o.scale.multiplyScalar(s); return o;
}
/** Mark an object as animated so bake() leaves it alone. */
export function live(o) { o.userData.live = true; return o; }
export const pick = (rng, arr) => arr[(rng() * arr.length) | 0];
export const range = (rng, lo, hi) => lo + rng() * (hi - lo);
/** Shift a colour: dl lightness, ds saturation, dh hue (all -1..1). */
export function tint(color, dl = 0, ds = 0, dh = 0) { return new THREE.Color(color).offsetHSL(dh, ds, dl).getHex(); }

/** Merge all opaque, static, plain meshes into one vertex-coloured mesh (one draw call). */
export function bake(root) { for (const _ of bakeSteps(root)); return root; }
/** The same in small steps, a millisecond or two each: the scene on air must not stutter while the next one is built. */
export function* bakeSteps(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), hit = [];
  (function walk(o) {
    if (o.userData.live || !o.visible) return;
    const m = o.material;
    if (o.isMesh && m?.isMeshLambertMaterial && !m.transparent && !m.emissiveIntensity && !m.map && m.side === THREE.FrontSide) hit.push(o);
    o.children.forEach(walk);
  })(root);
  let n = 0; for (const o of hit) n += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
  if (!n) return;
  yield;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), M = new THREE.Matrix4(), N = new THREE.Matrix3();
  let i = 0, since = 0;
  for (const o of hit) {
    M.multiplyMatrices(inv, o.matrixWorld); N.getNormalMatrix(M);
    const g = o.geometry, ix = g.index?.array, p = g.attributes.position.array, q = g.attributes.normal.array, count = ix ? ix.length : p.length / 3, { r, g: gr, b } = o.material.color, e = M.elements, f = N.elements;
    for (let k = 0; k < count; k++, i += 3) {
      const j = (ix ? ix[k] : k) * 3, x = p[j], y = p[j + 1], z = p[j + 2], u = q[j], v = q[j + 1], w = q[j + 2];
      pos[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const X = f[0] * u + f[3] * v + f[6] * w, Y = f[1] * u + f[4] * v + f[7] * w, Z = f[2] * u + f[5] * v + f[8] * w, l = Math.sqrt(X * X + Y * Y + Z * Z) || 1;
      nor[i] = X / l; nor[i + 1] = Y / l; nor[i + 2] = Z / l; col[i] = r; col[i + 1] = gr; col[i + 2] = b;
    }
    if ((since += count + 60) > 9000) { since = 0; yield; }
  }
  yield;
  for (const o of hit) { if (o.children.length) { const g = new THREE.Group(); g.copy(o, false); while (o.children.length) g.add(o.children[0]); o.parent.add(g); } o.removeFromParent(); }
  const G = new THREE.BufferGeometry();
  for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) G.setAttribute(k, new THREE.BufferAttribute(a, 3));
  const out = new THREE.Mesh(G, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  out.castShadow = out.receiveShadow = true; out.name = 'BAKED';
  root.add(out);
}
/** Free only what is not shared with the kit caches. */
export function disposeTree(root) {
  root.traverse(o => {
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    for (const m of [o.material].flat()) if (m && !m.userData.shared) { m.map?.dispose(); m.dispose(); }
  });
}
