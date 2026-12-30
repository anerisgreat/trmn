// nature.js — outdoor sets, plus the two "behind the show" sets (control room, edge of the world).
// The landscape helpers at the top are also used by leisure.js.
import { THREE, PAL, mat, box, cyl, cone, ball, prism, slab, disc, beam, group, at, live, bake, pick, range, tint } from '../kit.js';
import * as P from '../props.js';
import { makeVehicle, pushbike } from '../vehicles.js';
import { canWalk, walkWorld } from './walk.js';

// ───────────────────────────── helpers ─────────────────────────────
const _a = new THREE.Color(), _b = new THREE.Color();
export const mix = (a, b, t) => _a.set(a).lerp(_b.set(b), Math.min(1, Math.max(0, t))).getHex();
const clamp01 = t => Math.min(1, Math.max(0, t));
export const smooth = (lo, hi, v) => { const t = clamp01((v - lo) / (hi - lo)); return t * t * (3 - 2 * t); };
export const hash = (x, z, s) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth value noise, -1..1 */
export const noise = seed => (x, z = 0) => {
  const i = Math.floor(x), k = Math.floor(z), u = smooth(0, 1, x - i), v = smooth(0, 1, z - k);
  const a = hash(i, k, seed), b = hash(i + 1, k, seed), c = hash(i, k + 1, seed), d = hash(i + 1, k + 1, seed);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
};
/** 0 inside radius r0 of (cx, cz), 1 outside r1. */
export const away = (x, z, r0, r1, cx = 0, cz = 0, sx = 1, sz = 1) => smooth(r0, r1, Math.hypot((x - cx) / sx, (z - cz) / sz));

/** Which layout this place has. Call it FIRST: the venue's own rng decides, so a place keeps its layout. */
export const variant = (ctx, n) => { const v = (ctx.rng() * n) | 0; return ctx.variant != null ? ctx.variant % n : v; };
/** Season, snow and climate as numbers. Works without the season 2 keys too. */
export function nowOf(ctx) {
  if (ctx._now) return ctx._now;
  const s = ctx.season ?? 2, id = ctx.climate?.id ?? 'temperate', region = ctx.climate?.region ?? 'plains', warm = id === 'tropical' || id === 'desert', ph = ctx.phase || {};
  const p = { blossom: ph.blossom ?? (s === 1 ? 0.8 : 0), autumn: ph.autumn ?? +(s === 3), bare: ph.bare ?? +(s === 0), heat: ph.heat ?? (s === 2 ? 0.4 : 0) };
  if (warm) { p.autumn = 0; p.bare = 0; p.blossom *= 0.4; }
  if (id === 'mediterranean') { p.autumn *= 0.5; p.bare *= 0.5; }
  const depth = ctx.snowDepth ?? (s === 0 && !warm ? 8 : 0), snow = Math.max(smooth(0.3, 7, depth), ctx.weather === 'snow' ? 0.4 : 0);
  const water = ctx.wet ?? (ctx.weather === 'rain' ? 0.8 : 0), wind = ctx.wind ?? 0.2;
  return (ctx._now = { ...p, id, region, warm, snow, depth, wet: water, wind, ice: snow > 0.75 });
}
/** Palette of the moment: grass, paths, leaves. snow = really white; snowK = 0..1. */
export function seasonal(ctx) {
  const N = nowOf(ctx), { id } = N, snow = N.snow > 0.5, m = (a, b, k) => mix(a, b, k);
  const base = id === 'desert' ? 0xdcb983 : id === 'tropical' ? 0x86b85a : N.blossom > 0.15 ? 0x9dbb6c : 0x8fae62, base2 = id === 'desert' ? 0xcfa76e : id === 'tropical' ? 0x6fa552 : N.blossom > 0.15 ? 0x86ab62 : 0x769a58;
  const tone = c => { if (id === 'desert') return c; c = m(c, 0xb8a45e, N.autumn * 0.85); c = m(c, 0x9f9a6c, N.bare * 0.75); return m(c, 0xc9b267, N.heat * (id === 'mediterranean' ? 0.75 : 0.18)); };
  const green = id === 'mediterranean' ? [0x7d9160, 0x8a9c68, 0x6f8b57] : id === 'nordic' ? [0x7fa35a, 0x8fae62, 0x6b8f5a] : [0x5f9460, 0x6f9b57, 0x7fa35a, 0x558a63];
  const leaf = snow ? [0xe9eef0] : N.autumn > 0.5 ? [0xdb8d3c, 0xc9653c, 0xe0ac46, 0xb5523a] : N.blossom > 0.4 ? [0xf0b3bf, 0xf4c9ce, 0xa9c77a, 0xe79fb0] : N.bare > 0.6 ? [0x8f8a5c, 0x9a8f62] : green;
  return { ...N, snow, snowK: N.snow, green, leaf, ground: snow ? 0xe4eaee : tone(base), ground2: snow ? 0xcfdbe4 : tone(base2), path: snow ? 0xbcb6ac : m(id === 'desert' ? 0xe6cb98 : 0xd9bf94, 0x8d7a60, N.wet * 0.35),
    pine: snow ? 0x46685e : id === 'nordic' ? 0x3a5f55 : 0x416a54, bush: snow ? 0xdde6ea : id === 'desert' ? 0x9a9a62 : m(tone(0x6f8b57), 0xb07a40, N.autumn * 0.6),
    tuft: snow ? 0xb39f78 : id === 'desert' ? 0xb59a5a : tone(0x6f9450), flower: snow ? [0xb84a46] : N.autumn > 0.5 ? [0xc9653c, 0xd9a441] : N.bare > 0.5 ? [0xf7f3ea] : [0xf3d58a, 0xe07a5f, 0xf7f3ea, 0xb6a6cc],
    far: snow ? 0xb9c9d3 : id === 'desert' ? 0xc79468 : id === 'tropical' ? 0x5b9a78 : m(m(0x5f8f73, 0xb07f55, N.autumn * 0.8), 0x8c9080, N.bare * 0.6) };
}
const S0 = seasonal, wet = ctx => ctx.weather && ctx.weather !== 'clear';
/** Thin snow lies in patches; deep snow is already in the palette. */
const dusting = ctx => { const k = nowOf(ctx).snow, n = noise((ctx.seed | 0) + 77); return k < 0.04 || k > 0.5 ? null : (c, x, z) => (n(x * 0.7, z * 0.7) * 0.7 + n(x * 2.1, z * 2.1) * 0.3 > 0.75 - k * 2.2 ? mix(c, 0xe9eef1, 0.82) : c); };
/** Tone an unlit colour for the time of day. */
export const timeTone = (ctx, c) => (ctx.night ? mix(c, 0x0e1630, 0.76) : ctx.dusk ? mix(c, 0xa8505a, 0.34) : c);

/** Vertex-coloured faceted mesh from a flat list of triangles. Its own draw call. */
export class Facets {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, color, shade = 1) {
    this.p.push(...a, ...b, ...c); _a.set(color).multiplyScalar(shade);
    for (let i = 0; i < 3; i++) this.c.push(_a.r, _a.g, _a.b);
  }
  quad(a, b, c, d, color, shade = 1) { this.tri(a, b, c, color, shade); this.tri(a, c, d, color, shade); }
  mesh({ basic = false, fog = true, shadow = true } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    const o = { vertexColors: true, fog }, m = new THREE.Mesh(g, basic ? new THREE.MeshBasicMaterial({ ...o, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ ...o, flatShading: true }));
    m.receiveShadow = shadow; m.castShadow = false;
    return live(m);
  }
}
/** Grid lines: fine near 0, coarser further out. */
function axis(lo, hi, cell, fine) {
  const out = [0];
  for (let v = 0, s = cell; v < hi;) { if (v > fine) s *= 1.22; v += s; out.push(Math.min(v, hi)); }
  for (let v = 0, s = cell; v > lo;) { if (-v > fine) s *= 1.22; v -= s; out.unshift(Math.max(v, lo)); }
  return out;
}
/** Undulating faceted ground. h(x,z) → height, col(x,z,y) → colour. */
export function ground(ctx, { x0 = -34, x1 = 34, z0 = -34, z1 = 9, cell = 0.95, fine = 7, h, col: paintAt = () => null }) {
  const base = seasonal(ctx), patch = noise((ctx.seed | 0) + 9), col = (x, z, y) => paintAt(x, z, y) ?? (patch(x * 0.3, z * 0.3) > 0.2 ? base.ground2 : base.ground);
  const X = axis(x0, x1, cell, fine), Z = axis(z0, z1, cell, fine), f = new Facets(), s = ctx.seed | 0, dust = dusting(ctx), tone = dust ? (x, z, y) => (y < -0.35 ? col(x, z, y) : dust(col(x, z, y), x, z)) : col;
  const v = (i, k) => {
    const e = i === 0 || k === 0 || i === X.length - 1 || k === Z.length - 1 ? 0 : 0.32;
    const x = X[i] + (hash(i, k, s + 1) - 0.5) * e * Math.abs(X[i + 1] - X[i] || 0), z = Z[k] + (hash(i, k, s + 2) - 0.5) * e * Math.abs(Z[k + 1] - Z[k] || 0);
    return [x, h(x, z), z];
  };
  const V = X.map((_, i) => Z.map((_, k) => v(i, k)));
  const put = (a, b, c, i, k) => { const x = (a[0] + b[0] + c[0]) / 3, z = (a[2] + b[2] + c[2]) / 3; f.tri(a, b, c, tone(x, z, (a[1] + b[1] + c[1]) / 3), 0.95 + hash(i, k, s + 5) * 0.1); };
  for (let i = 0; i < X.length - 1; i++) for (let k = 0; k < Z.length - 1; k++) {
    const a = V[i][k], b = V[i][k + 1], c = V[i + 1][k + 1], d = V[i + 1][k];
    if ((i + k) & 1) { put(a, b, c, i, k); put(a, c, d, i + 99, k); } else { put(a, b, d, i, k); put(b, c, d, i + 99, k); }
  }
  return f.mesh();
}
/** Layered far landscape, unlit and unfogged so the colours stay designed.
 *  layer = { z, base, h, color, fade 0..1 (towards the sky), peak (sharpness), freq, trees, snow } */
export function ridges(ctx, layers, width = 150) {
  const f = new Facets(), N0 = nowOf(ctx), murk = ctx.weather === 'fog' ? 0.45 : wet(ctx) ? 0.15 : 0;
  layers.forEach((L, li) => {
    const { z, base = -1, h, color, fade = 0.4, peak = 1, freq = 0.12, step = 2.2 } = L, trees = N0.warm ? 0 : L.trees || 0, snow = N0.id === 'desert' ? 0 : L.snow || 0, n = noise((ctx.seed | 0) * 7 + li * 31 + 3);
    const C = mix(timeTone(ctx, color), ctx.skyColor, Math.min(0.93, fade + murk)), S = mix(timeTone(ctx, 0xf4f6f6), ctx.skyColor, Math.min(0.9, fade * 0.7 + murk));
    if (L.sea) { f.quad([-width / 2, base - 4, z], [width / 2, base - 4, z], [width / 2, h, z], [-width / 2, h, z], C); for (let i = 0; i < 9; i++) { const x = (hash(i, 2, 9) - 0.5) * 60, w = 1 + hash(i, 3, 9) * 3, y = h - 0.15 - hash(i, 4, 9) * 0.9; f.quad([x - w, y, z + 0.1], [x + w, y, z + 0.1], [x + w, y + 0.07, z + 0.1], [x - w, y + 0.07, z + 0.1], mix(C, 0xffffff, 0.3)); } return; }
    if (L.towers) { for (let x = -width / 2, i = 0; x < width / 2; i++) { const w = 2 + hash(i, li, 6) * 3.4, u = hash(i, li, 7), y = base + h * (0.3 + 0.7 * u * u); f.quad([x, base - 3, z], [x + w, base - 3, z], [x + w, y, z], [x, y, z], C, 0.95 + hash(i, li, 8) * 0.1); if (u > 0.8) f.quad([x + w * 0.45, y, z], [x + w * 0.55, y, z], [x + w * 0.52, y + 2, z], [x + w * 0.48, y + 2, z], C); if (ctx.night) for (let k = 0; k < 9; k++) if (hash(i * 9 + k, li, 11) < 0.45) { const wx = x + 0.4 + (k % 3) * (w - 0.8) / 3, wy = y - 0.8 - Math.floor(k / 3) * 1.1; f.quad([wx, wy, z + 0.1], [wx + 0.35, wy, z + 0.1], [wx + 0.35, wy + 0.4, z + 0.1], [wx, wy + 0.4, z + 0.1], 0xffd9a0); } x += w + hash(i, li, 9) * 0.8; } return; }
    const top = x => { const v = snow ? 1 - Math.abs(n(x * freq, li) * 0.72 + n(x * freq * 2.7, li + 9) * 0.28) * 1.25 : (n(x * freq, li) * 0.7 + n(x * freq * 2.7, li + 9) * 0.3 + 1) / 2; if (L.mesa) return base + h * (0.16 + Math.round(Math.max(0, v * 1.5 - 0.35) * 3) / 3.4); return base + h * (0.22 + 0.78 * Math.pow(Math.max(0, v), peak)) + (L.shape ? L.shape(x) * h : 0); };
    const column = i => {
      const x = -width / 2 + i * step, y = top(x), j = hash(i, li, 5), m = snow ? Math.min(1, (h * (snow + (j - 0.5) * 0.2)) / Math.max(0.1, y - base)) : 0.5 + j * 0.2;
      return [[x, y, z], [x + (j - 0.5) * step * 0.8, base + (y - base) * m, z + 0.2], [x, base - 3, z + 0.3]];
    };
    for (let i = 0; i * step < width; i++) {
      const [a, c, e] = column(i), [b, d, q] = column(i + 1), x = a[0];
      const lean = clamp01(0.5 + (a[1] - b[1]) / step * 0.35), sh = 0.93 + lean * 0.11, hi = snow ? S : C;
      f.quad(c, d, b, a, hi, sh); f.quad(e, q, d, c, C, sh * 0.985);
      if (trees) for (let t = 0; t < trees; t++) {
        const k = hash(x * 5 + t, li, 8), tx = x + step * ((t + k * 0.8) / trees), th = (0.6 + k) * (L.treeH ?? 1.6), ty = top(tx) - 0.5, tw = th * (0.24 + (k * 7 % 1) * 0.1);
        f.tri([tx - tw, ty, z + 0.1], [tx + tw, ty, z + 0.1], [tx, ty + th + 0.5, z + 0.1], C, 0.97 + k * 0.05);
      }
    }
  });
  return f.mesh({ basic: true, fog: false, shadow: false });
}
/** Animated faceted water. Returns a live mesh with .userData.tick(t). */
export function water(ctx, { x0, x1, z0, z1, y = 0, cell = 1.1, amp = 0.07, color = PAL.water, reflect = 0.35, fine = 99 }) {
  const f = new Facets(), X = [], Z = [], s = ctx.seed | 0;
  for (let x = x0; x < x1; x += cell) X.push(x); X.push(x1);
  for (let z = z1, c = cell; z > z0; z -= c) { Z.push(z); if (z1 - z > fine) c *= 1.12; } Z.push(z0);
  const far = Math.max(1, z1 - z0);
  for (let i = 0; i < X.length - 1; i++) for (let k = 0; k < Z.length - 1; k++) {
    const a = [X[i], y, Z[k + 1]], b = [X[i], y, Z[k]], c = [X[i + 1], y, Z[k]], d = [X[i + 1], y, Z[k + 1]], j = hash(i, k, s + 40);
    const C = mix(color, ctx.skyColor, clamp01(reflect * (0.6 + 0.8 * (z1 - Z[k]) / far) + (j - 0.5) * 0.16));
    f.tri(a, b, c, j > 0.955 ? mix(C, 0xffffff, 0.45) : C); f.tri(a, c, d, j < 0.035 ? mix(C, 0xffffff, 0.4) : mix(C, color, 0.12));
  }
  const m = f.mesh(), p = m.geometry.attributes.position, base = Float32Array.from(p.array);
  m.userData.tick = t => {
    for (let i = 0; i < p.count; i++) { const x = base[i * 3], z = base[i * 3 + 2]; p.array[i * 3 + 1] = y + amp * (Math.sin(x * 0.9 + t * 1.1 + z * 0.35) + Math.sin(z * 1.3 - t * 0.8 + x * 0.2)) * 0.5; }
    p.needsUpdate = true;
  };
  m.userData.tick(0);
  return m;
}

/** Merge glowing / unlit static meshes so that a hundred bulbs cost one draw call. */
export function fuse(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), bright = [], soft = new Map();
  (function walk(o) {
    if (o.userData.live) return;
    const m = o.material;
    if (o.isMesh && !o.children.length && !m.transparent && m.color) {
      if (m.isMeshBasicMaterial || m.emissiveIntensity >= 0.45) bright.push(o);
      else if (m.emissiveIntensity > 0) { if (!soft.has(m)) soft.set(m, []); soft.get(m).push(o); }
    } else if (o.isMesh && !o.children.length && m.transparent) { if (!soft.has(m)) soft.set(m, []); soft.get(m).push(o); }
    o.children.forEach(walk);
  })(root);
  const v = new THREE.Vector3(), M = new THREE.Matrix4();
  const join = (list, material, colored) => {
    const p = [], c = [];
    for (const o of list) {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, q = g.attributes.position; M.multiplyMatrices(inv, o.matrixWorld);
      const k = o.material.isMeshBasicMaterial ? 1 : 0.55 + o.material.emissiveIntensity * 0.5; _a.copy(o.material.color).multiplyScalar(k);
      for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i).applyMatrix4(M); p.push(v.x, v.y, v.z); if (colored) c.push(_a.r, _a.g, _a.b); }
      o.removeFromParent();
    }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    if (colored) G.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); else G.computeVertexNormals();
    root.add(live(new THREE.Mesh(G, material)));
  };
  if (bright.length) join(bright, new THREE.MeshBasicMaterial({ vertexColors: true }), true);
  for (const [m, list] of soft) if (list.length) join(list, m, false);
  return root;
}
/** One moving object, one draw call. */
export const solid = o => live(bake(o));
/** Everything marked `sway(tree)` becomes one mesh whose crowns lean in the wind (vertex shader). Returns its animation. */
export const sway = o => { o.userData.sway = true; return o; };
export function windy(ctx, root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), trees = [], M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3(), pos = [], nor = [], col = [], bend = [];
  (function walk(o) { if (o.userData.live) return; if (o.userData.sway) trees.push(o); else o.children.forEach(walk); })(root);
  if (!trees.length) return null;
  for (const t of trees) {
    const foot = v.setFromMatrixPosition(t.matrixWorld).applyMatrix4(inv).y, list = []; t.traverse(o => o.isMesh && list.push(o));
    for (const o of list) {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.attributes.position, q = g.attributes.normal, c = o.material.color; M.multiplyMatrices(inv, o.matrixWorld); N.getNormalMatrix(M);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); pos.push(v.x, v.y, v.z); bend.push(Math.min(0.55, Math.max(0, v.y - foot - 0.3) * 0.085)); v.fromBufferAttribute(q, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
    }
    t.removeFromParent();
  }
  const G = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['bend', bend, 1]]) G.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  const u = { uT: { value: 0 }, uW: { value: 0.12 + nowOf(ctx).wind } }, m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = 'attribute float bend;uniform float uT,uW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat q=position.x*.35+position.z*.27;transformed.x+=bend*uW*(.45+.65*sin(uT*1.4+q)+.25*sin(uT*3.3+q*2.7));transformed.z+=bend*uW*.35*sin(uT*1.9+q*1.7);'); };
  m.customProgramCacheKey = () => 'sway';
  const mesh = live(new THREE.Mesh(G, m)); mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'TREES'; root.add(mesh);
  return t => { u.uT.value = t; };
}
/** Puddles on flat ground after rain, ice when it is freezing. spots: [x, z, radius]. */
export function puddles(ctx, spots, y = 0) {
  const N = nowOf(ctx); if (N.wet < 0.25 || N.snow > 0.5) return null;
  const c = mix(ctx.skyColor, 0x3c4a58, ctx.night ? 0.2 : 0.3);
  return group(...spots.map(([x, z, r], i) => { const d = cyl(1, 1, 0.012, tint(c, (i % 3) * 0.015), x, y, z, 9, { glow: 0.14 }); d.scale.x = r * N.wet * 1.3; d.scale.z = r * N.wet * 0.7; d.rotation.y = i * 1.3; return d; }));
}
/** Standard ending of a set: wind in the trees, fuse glows, collect animations. */
export function finish(ctx, g, rest, anims = []) {
  const blow = windy(ctx, g); if (blow) anims = [...anims, blow]; fuse(g);
  return { indoor: false, lights: [], ...rest, group: g, animate: (t, dt) => { for (const a of anims) a?.(t, dt); } };
}
/** The picture shape that suits a hidden camera's name; the director guesses the rest. */
const LENS = [['binocular', /TELESCOPE|HERON|PUFFIN|GULL|EAGLE|SEA CAM|HIDE CAM|OWL|WOODPECKER|CROW NEST|MAST|GIRAFFE/], ['peephole', /LETTERBOX|CUCKOO|TEAPOT|KETTLE|GNOME|MINIBAR|STONE LANTERN/], ['cctv', /CHARGER|PUMP|VENDING|TILL|PASSPORT|FLIGHT BOARD|EXIT|ARRIVALS|CAROUSEL|BOARDING|DOOR CAM/], ['round', /OXYGEN|SMOKE DETECTOR|BELL CAM|HOOP|FOGHORN|HYDRANT|CARABINER|TUNNEL/], ['button', /PILLOW|TOWEL|SCARECROW|SNOWMAN|CARPET/], ['wide', /ROOFTOP|WEATHERCOCK|SKY CAM|LIFT|KITE|OVERHEAD/]];
export const lensed = set => { for (const c of set.cameras || []) c.lens ??= LENS.find(l => l[1].test(c.name))?.[0]; return set; };
/** Out and back for a thing that swims: [x offset, heading], always bow first. */
export const toAndFro = (t, k, r) => [Math.sin(t * k) * r, (1 - Math.tanh(5 * Math.cos(t * k))) * Math.PI / 2];
export const mark = (x, z, ry = 0, pose = 'stand', y = 0) => ({ x, y, z, ry, pose });

// ── plants ──
export const blob = (r, c, x, y, z, rng, d = 0) => { const b = ball(r, c, x, y, z, d); b.rotation.set(rng() * 3, rng() * 3, 0); return b; };
/** Palm, h = height of the crown. */
export function palm(rng, H = 4.6, leaf = PAL.leaf) {
  const p = group(), lean = range(rng, 0.14, 0.28); let q = [0, -0.1, 0];
  for (let i = 1; i < 6; i++) { const e = [Math.pow(i / 5, 1.6) * H * lean, (H * i) / 5, 0]; p.add(beam(q, e, 0.2 - i * 0.02, i % 2 ? PAL.walnut : tint(PAL.walnut, 0.05))); q = e; }
  for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.2, m = [q[0] + Math.cos(a) * 0.95, H + 0.32, Math.sin(a) * 0.95], e = [q[0] + Math.cos(a) * 1.75, H - 0.35, Math.sin(a) * 1.75], c = i % 2 ? leaf : tint(leaf, -0.04), b1 = beam(q, m, 0.3, c), b2 = beam(m, e, 0.24, tint(c, 0.04)); b1.scale.z = b2.scale.z = 0.05; p.add(b1, b2); }
  p.add(ball(0.13, PAL.walnut, q[0] + 0.12, H - 0.15, 0.1, 0), ball(0.13, PAL.walnut, q[0] - 0.1, H - 0.12, 0.12, 0)); return sway(p);
}
export function cactus(rng, h = 2.6) {
  const c = tint(0x6f9160, range(rng, -0.03, 0.04)), r = h * 0.085, g = group(cyl(r * 0.8, r, h, c, 0, 0, 0, 7), ball(r * 0.8, c, 0, h, 0, 0));
  for (const s of [-1, 1]) if (rng() < 0.85) { const y = h * range(rng, 0.35, 0.55), l = h * range(rng, 0.22, 0.36), x = s * r * 3.2; g.add(beam([0, y, 0], [x, y, 0], r * 1.3, c), cyl(r * 0.62, r * 0.7, l, tint(c, 0.02), x, y - r * 0.6, 0, 6), ball(r * 0.62, tint(c, 0.02), x, y - r * 0.6 + l, 0, 0)); }
  if (rng() < 0.5) g.add(ball(r * 0.5, PAL.rose, 0, h + r * 0.7, 0, 0)); return g;
}
export function cypress(rng, h = 4.6, c = 0x476b4d) { return sway(group(cyl(0.06, 0.1, h * 0.15, PAL.bark, 0, 0, 0, 5), cyl(h * 0.1, h * 0.07, h * 0.4, tint(c, -0.02), 0, h * 0.1, 0, 7), cyl(0.02, h * 0.1, h * 0.52, tint(c, 0.02), 0, h * 0.5, 0, 7))); }
/** Broadleaf tree of this climate and this week of the year. big: smoother crown and visible limbs (always a real crown). */
export function leafTree(ctx, rng, h = 4, big = false) {
  const S = seasonal(ctx), u = rng(), own = rng();
  if (!big) {
    if (S.id === 'tropical' && u < 0.7) return palm(rng, h * 0.95);
    if (S.id === 'desert') return u < 0.4 ? palm(rng, h * 0.9, 0x7f9460) : cactus(rng, h * 0.6);
    if (S.id === 'mediterranean' && u < 0.4) return cypress(rng, h * 1.15);
  }
  const birch = S.id === 'nordic' && u < 0.6 && !big, trunk = birch ? 0xe6e0d2 : PAL.bark, g = group(cyl(h * 0.022, h * (birch ? 0.03 : 0.045), h * 0.55, trunk, 0, 0, 0, 6)), n = big ? 5 : 3;
  const full = Math.min(1, Math.max(0, 1.25 - S.bare * 1.2 - own * 0.25)), leaf = S.blossom > 0.05 && (own * 7) % 1 < S.blossom * 0.55 ? pick(rng, [0xf0b3bf, 0xf4c9ce, 0xe79fb0]) : (own * 5) % 1 < S.autumn * 1.05 ? pick(rng, birch ? [0xe0ac46, 0xe8c25a] : [0xdb8d3c, 0xc9653c, 0xe0ac46, 0xb5523a]) : pick(rng, S.green), bare = full < 0.3;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + rng(), r = h * range(rng, 0.14, 0.24), e = [Math.cos(a) * r, h * range(rng, 0.68, 0.86), Math.sin(a) * r];
    if (bare || big) g.add(beam([0, h * (0.36 + i * 0.03), 0], e, h * 0.02, trunk));
    if (bare) { g.add(beam([e[0] * 0.6, h * 0.6, e[2] * 0.6], [e[0] * 1.5, h * 0.8, e[2] * 0.3], h * 0.012, trunk)); if (S.snowK > 0.4) { const b = blob(h * 0.06, 0xe9eef0, e[0], e[1], e[2], rng); b.scale.y *= 0.5; g.add(b); } }
  }
  if (!bare) for (let i = 0; i < (big ? 7 : 4); i++) {
    const a = i * 2.4 + rng(), R = i ? h * (big ? 0.2 : 0.14) : 0, r = h * range(rng, 0.15, 0.22) * (0.55 + 0.45 * full), x = Math.cos(a) * R, y = h * (0.62 + (i % 4) * 0.09), z = Math.sin(a) * R;
    g.add(blob(r, tint(leaf, (i / 7 - 0.4) * 0.1), x, y, z, rng, big ? 1 : 0)); if (S.snowK > 0.4) g.add(blob(r * 0.8, 0xe9eef0, x, y + r * 0.4, z, rng));
  }
  return sway(g);
}
export function pine(ctx, rng, h = 5) {
  const S = seasonal(ctx); if (S.warm) return S.id === 'desert' ? cactus(rng, h * 0.5) : palm(rng, h * 0.8);
  const c = tint(S.pine, range(rng, -0.03, 0.03)), g = group(cyl(0.05 * h * 0.5, 0.04 * h, h * 0.22, PAL.bark, 0, 0, 0, 5));
  for (let i = 0; i < 4; i++) {
    const r = h * (0.23 - i * 0.045), y = h * (0.14 + i * 0.19), k = cone(r, h * 0.31, tint(c, i * 0.018), 0, y, 0, 6); k.rotation.y = rng() * 2; g.add(k);
    if (S.snowK > 0.3) { const s = cone(r * 0.72, h * 0.225, 0xeef3f5, 0, y + h * 0.095, 0, 6); s.rotation.y = k.rotation.y; g.add(s); }
  }
  return sway(g);
}
export function shrub(ctx, rng, r = 0.45) { const S = seasonal(ctx), c = tint(S.bush, range(rng, -0.03, 0.03)); return group(blob(r, c, 0, r * 0.5, 0, rng), blob(r * 0.7, tint(c, 0.04), r * 0.8, r * 0.35, 0.1, rng), blob(r * 0.6, tint(c, -0.03), -r * 0.7, r * 0.3, 0.08, rng)); }
export function tuft(color, rng, h = 0.3) { return group(...[-1, 0, 1].map(i => { const c = cone(0.045, h * range(rng, 0.7, 1.1), color, i * 0.07, -0.03, rng() * 0.08, 3); c.rotation.z = -i * 0.28; return c; })); }
export function flower(color, rng) { const h = range(rng, 0.16, 0.3); return group(cyl(0.012, 0.012, h, PAL.moss, 0, 0, 0, 3), ball(0.05, color, 0, h, 0, 0)); }
export function rock(rng, r = 0.5, color = PAL.stone, snow = false) { const b = blob(r, tint(color, range(rng, -0.05, 0.05)), 0, r * 0.3, 0, rng); b.scale.set(r * range(rng, 0.9, 1.4), r * range(rng, 0.6, 0.9), r); return group(b, snow && at(blob(r * 0.75, 0xeef2f3, 0, r * 0.62, 0, rng), 0, r * 0.62, 0)); }
/** Deterministic scatter. ok(x,z) rejects spots, make(x,z) builds. */
export function scatter(rng, n, [x0, x1, z0, z1], h, ok, make) {
  const out = [];
  for (let i = 0, t = 0; i < n && t < n * 8; t++) { const x = range(rng, x0, x1), z = range(rng, z0, z1); if (!ok(x, z)) continue; out.push(at(make(x, z), x, h(x, z), z, rng() * 6)); i++; }
  return out;
}
// ── dressing ──
/** String of bulbs sagging between two points. */
export function bulbs(a, b, n = 8, sag = 0.5, colors = [PAL.glow], r = 0.055, glow = 1.2) {
  const g = group(), q = i => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; };
  for (let i = 0; i < n; i++) { g.add(beam(q(i), q(i + 1), 0.018, PAL.char)); if (i) { const p = q(i); g.add(ball(r, colors[i % colors.length], p[0], p[1] - r, p[2], 0, { glow })); } }
  return g;
}
/** Triangular party flags. */
export function bunting(a, b, n = 10, sag = 0.4, colors = [PAL.coral, PAL.butter, PAL.teal, PAL.cream]) {
  const g = group(), q = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t], ry = -Math.atan2(b[2] - a[2], b[0] - a[0]);
  for (let i = 0; i < n; i++) {
    const p = q((i + 0.5) / n), c = cyl(0.13, 0, 0.27, colors[i % colors.length], p[0], p[1] - 0.27, p[2], 3); c.scale.z = 0.03; c.rotation.y = ry; g.add(c, beam(q(i / n), q((i + 1) / n), 0.018, PAL.char));
  }
  return g;
}
const FONT = { A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152', K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25573', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247', 0: '75557', 1: '26227', 2: '61247', 3: '61216', 4: '55711', 5: '74616', 6: '34757', 7: '71122', 8: '75757', 9: '75716', '!': '22202', '&': '25653', '+': '02720', '-': '00700', '.': '00002', "'": '22000', '?': '61202' };
/** Block lettering, centred on x, bottom at y = 0. px = size of one pixel. */
export function sign(str, px = 0.06, color = PAL.cream, opts, depth = 0.04) {
  const g = group(), W = str.length * 4 - 1;
  [...str].forEach((ch, i) => { const f = FONT[ch]; if (f) [...f].forEach((row, r) => { for (let c = 0; c < 3; c++) if (row & (4 >> c)) { let n = 1; while (c + n < 3 && row & (4 >> (c + n))) n++; g.add(box(px * n, px, depth, color, (i * 4 + c + n / 2 - W / 2) * px, (4 - r) * px, 0, opts)); c += n; } }); });
  return g;
}
/** Campfire with stones. Returns [group, anim]. */
export function campfire(rng) {
  const g = group(disc(0.55, PAL.char, 0, 0.03, 0, 9)), fl = live(group());
  for (let i = 0; i < 9; i++) { const a = i * 0.698; g.add(at(rock(rng, 0.15), Math.cos(a) * 0.58, 0, Math.sin(a) * 0.58, a)); }
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; g.add(beam([Math.cos(a) * 0.4, 0.04, Math.sin(a) * 0.4], [-Math.cos(a) * 0.05, 0.42, -Math.sin(a) * 0.05], 0.09, PAL.bark)); }
  const F = [[0.27, 0.78, 0xf08a3c, 0, 0], [0.2, 0.55, 0xf7b84e, 0.1, 0.07], [0.12, 0.4, 0xffe6a0, 0, 0.15]].map(([r, h, c, x, z]) => { const m = cone(r, h, c, x, 0.08, z, 5, { basic: true }); fl.add(m); return [m, h]; });
  const sparks = [0, 1, 2, 3].map(() => { const s = ball(0.022, 0xffc070, 0, 1, 0, 0, { basic: true }); fl.add(s); return s; });
  g.add(fl);
  return [g, t => {
    F.forEach(([m, h], i) => { m.scale.y = h * (1 + 0.16 * Math.sin(t * (9 + i * 3)) + 0.09 * Math.sin(t * 17 + i)); m.rotation.y = t * (0.7 + i * 0.4); m.rotation.z = 0.07 * Math.sin(t * 5 + i * 2); });
    sparks.forEach((s, i) => { const k = (t * 0.45 + i * 0.27) % 1; s.position.set(Math.sin(t * 2 + i * 2) * 0.2 * k, 0.7 + k * 1.7, Math.cos(t * 1.6 + i) * 0.15 * k); s.scale.setScalar(0.024 * (1 - k)); });
  }];
}
/** Rising puffs: smoke or steam. */
export function puffs({ x = 0, y = 0, z = 0, r = 0.16, rise = 2, n = 4, color = PAL.fog, speed = 0.18, drift = 0.5 } = {}) {
  const g = live(group()), k = Array.from({ length: n }, () => { const b = ball(r, color, 0, 0, 0, 0, { opacity: 0.45 }); g.add(b); return b; });
  g.position.set(x, y, z);
  return [g, t => k.forEach((b, i) => { const p = (t * speed + i / n) % 1; b.position.set(Math.sin(p * 4 + i) * 0.12 + p * p * drift, p * rise, 0); b.scale.setScalar(r * (0.35 + p) * (p > 0.8 ? (1 - p) * 5 : 1)); })];
}
/** Background people: cheap, static, only for far crowds. */
export function crowd(rng, spots, { arms = 0.4, colors = [PAL.coral, PAL.teal, PAL.mustard, PAL.denim, PAL.rose, PAL.sage, PAL.plum, PAL.cream] } = {}) {
  return group(...spots.map(([x, y, z, ry = 0]) => {
    const c = pick(rng, colors), k = pick(rng, [0xe8b993, 0xc98f66, 0x8f5f43, 0xf0cba8]), H = range(rng, 0.88, 1.08), p = group(cyl(0.16, 0.12, 0.75, PAL.navy, 0, 0, 0, 5), cyl(0.2, 0.17, 0.62, c, 0, 0.72, 0, 5), ball(0.16, k, 0, 1.52, 0, 0), ball(0.165, pick(rng, [PAL.bark, PAL.ink, PAL.honey, PAL.rust]), 0, 1.58, -0.04, 0));
    if (rng() < arms) for (const s of [-1, 1]) p.add(beam([s * 0.2, 1.28, 0], [s * range(rng, 0.25, 0.4), 1.85, 0.05], 0.08, c));
    return at(p, x, y, z, ry, H);
  }));
}
/** Coloured stage beams that sweep. Each is [x, y, z, colour, length]. */
export function stageBeams(list, { r = 0.7, opacity = 0.16, swing = 0.35, base = 0 } = {}) {
  const g = live(group()), k = list.map(([x, y, z, c, L = 5]) => { const p = group(); p.position.set(x, y, z); const b = cyl(0.05, r, L, c, 0, -L, 0, 8, { basic: true, opacity }); p.add(b); g.add(p); return p; });
  return [g, t => k.forEach((p, i) => { p.rotation.z = base + Math.sin(t * 0.7 + i * 1.3) * swing; p.rotation.x = Math.sin(t * 0.5 + i) * 0.14 - 0.1; })];
}
export function duck(c = PAL.white) { return group(blob(0.16, c, 0, 0.06, 0, () => 0.3), ball(0.085, c === PAL.white ? c : PAL.pine, 0.15, 0.24, 0, 0), box(0.08, 0.03, 0.05, PAL.mustard, 0.25, 0.21, 0)); }
function bird(c = PAL.ink) { const w = s => { const b = box(0.3, 0.02, 0.09, c, s * 0.14, 0, 0); b.rotation.z = s * 0.4; return b; }; return group(w(-1), w(1)); }
/** A few birds circling. */
export function flock(ctx, n, x, y, z, r = 3) {
  const g = live(group()), b = Array.from({ length: n }, () => { const k = solid(bird(mix(PAL.ink, ctx.skyColor, 0.3))); g.add(k); return k; });
  g.position.set(x, y, z);
  return [g, t => b.forEach((k, i) => { const a = t * 0.25 + i * 0.5; k.position.set(Math.cos(a) * r * 2, Math.sin(a * 1.7) * 0.5 + i * 0.22, Math.sin(a) * r); k.scale.y = 1 + 0.9 * Math.sin(t * 7 + i); k.rotation.y = -a; })];
}
export const log = (l, r = 0.23, c = PAL.bark) => { const b = cyl(r, r, l, c, l / 2, 0, 0, 7); b.rotation.z = Math.PI / 2; return at(group(b, box(0.02, r * 1.2, r * 1.2, PAL.sand, l / 2, -r * 0.6, 0), box(0.02, r * 1.2, r * 1.2, PAL.sand, -l / 2, -r * 0.6, 0)), 0, r, 0); };
/** Log seat, top at 0.46. */
export const logSeat = (l = 1.5) => group(log(l, 0.23));
/** Wooden sign post with arrow boards. */
export const signPost = (n = 3, colors = [PAL.coral, PAL.cream, PAL.teal]) => group(cyl(0.05, 0.07, 2.1, PAL.walnut, 0, 0, 0, 5), ...Array.from({ length: n }, (_, i) => at(group(box(0.8, 0.2, 0.05, colors[i % 3], i % 2 ? -0.15 : 0.15, 0, 0.07), box(0.45, 0.035, 0.02, PAL.char, i % 2 ? -0.15 : 0.15, 0.08, 0.1)), 0, 1.75 - i * 0.28, 0, (i - 1) * 0.3)));

/** Rolling meadow, flat near the stage, rising towards the back. */
export const meadow = (ctx, { r0 = 4.5, r1 = 12, amp = 0.9, rise = 1.4, cz = 0 } = {}) => { const n = noise((ctx.seed | 0) + 11); return (x, z) => away(x, z, r0, r1, 0, cz, 1.5, 1) * ((n(x * 0.16, z * 0.16) + 0.45) * amp + smooth(-6, -30, z) * rise) + n(x * 0.6, z * 0.6) * 0.035; };

/** What lies on the horizon in this part of the country. */
export function vista(ctx, extra = []) {
  const S = seasonal(ctx), far = { z: -52, h: 9, color: S.far, fade: 0.62, freq: 0.05 }, near = { z: -38, h: 4.6, color: S.far, fade: 0.36, freq: 0.08, trees: 2, treeH: 1.4 };
  if (S.id === 'desert') return ridges(ctx, [{ z: -80, h: 17, base: 0, color: 0xb0705a, fade: 0.6, freq: 0.05, mesa: true }, { z: -56, h: 9, color: 0xc1805a, fade: 0.36, freq: 0.07, mesa: true }, ...extra]);
  return ridges(ctx, [...({
    mountains: [{ z: -95, h: 34, base: 0, color: 0x7c93ab, fade: 0.58, freq: 0.035, peak: 1.6, snow: 0.55, step: 3.2 }, { z: -62, h: 13, color: S.far, fade: 0.46, freq: 0.05 }, { z: -42, h: 5, color: S.pine, fade: 0.22, freq: 0.08, trees: 3, treeH: 2.4 }],
    hills: [{ z: -70, h: 17, color: S.far, fade: 0.68, freq: 0.035 }, { z: -52, h: 11, color: S.far, fade: 0.48, freq: 0.05 }, near],
    city: [{ z: -72, h: 22, towers: true, color: 0x7f8fa8, fade: 0.68 }, { z: -56, h: 13, towers: true, color: 0x6f7f98, fade: 0.48 }, near],
    coast: [{ z: -90, h: 6, color: 0x6a8fa0, fade: 0.7, freq: 0.04 }, { z: -80, sea: true, h: 1.5, color: 0x3f97a6, fade: 0.25 }, { z: -40, h: 2.6, color: S.far, fade: 0.34, freq: 0.09, trees: 1, treeH: 1.2 }],
  }[S.region] || [far, near]), ...extra], S.region === 'mountains' ? 190 : 150);
}
export const picnicTable = (c = PAL.oak) => group(box(1.8, 0.07, 0.75, c, 0, 0.7, 0), ...[-1, 1].flatMap(s => [box(1.8, 0.06, 0.3, tint(c, 0.03), 0, 0.4, s * 0.72), beam([s * 0.65, 0, 0.72], [s * 0.65, 0.72, 0.2], 0.07, tint(c, -0.06)), beam([s * 0.65, 0, -0.72], [s * 0.65, 0.72, -0.2], 0.07, tint(c, -0.06)), box(0.07, 0.07, 1.5, tint(c, -0.06), s * 0.65, 0.34, 0)]));
export const hayBale = (c = 0xdcb85e) => { const b = cyl(0.55, 0.55, 1.1, c, 0.55, 0.55, 0, 10); b.rotation.z = Math.PI / 2; return group(b, box(0.02, 0.5, 0.5, tint(c, -0.08), 0.56, 0.3, 0)); };
/** Two swings on an A-frame, seats 0.46 high. Returns [group, anim]; only the free one moves. */
export function swings(c = PAL.coral, w = 2.6) {
  const g = group(beam([-w / 2, 2.3, 0], [w / 2, 2.3, 0], 0.1, c)), seat = x => group(box(0.5, 0.05, 0.24, PAL.walnut, 0, -1.89, 0), box(0.02, 1.85, 0.02, PAL.steel, -0.23, -1.85, 0), box(0.02, 1.85, 0.02, PAL.steel, 0.23, -1.85, 0));
  for (const s of [-1, 1]) for (const z of [-0.7, 0.7]) g.add(beam([s * w / 2, 2.3, 0], [s * (w / 2 + 0.12), 0, z], 0.08, tint(c, -0.05)));
  const a = at(seat(), -w * 0.23, 2.3, 0), b = at(solid(seat()), w * 0.23, 2.3, 0); g.add(a, b); return [g, t => { b.rotation.x = Math.sin(t * 1.9) * 0.35; }];
}
export const slide = (c = PAL.teal, d = PAL.butter) => group(...[[-0.4, -0.35], [0.4, -0.35], [-0.4, 0.35], [0.4, 0.35]].map(([x, z]) => box(0.09, 2.3, 0.09, c, x, 0, z)), box(0.95, 0.08, 0.85, PAL.oak, 0, 1.25, 0), cyl(0, 0.85, 0.6, d, 0, 2.3, 0, 4), beam([0.45, 1.3, 0], [2.15, 0.22, 0], 0.5, d), ...[-0.27, 0.27].map(z => beam([0.45, 1.42, z], [2.2, 0.36, z], 0.08, tint(d, -0.08))), ...[0, 1, 2, 3].map(i => box(0.06, 0.05, 0.6, PAL.steel, -0.55 - (3 - i) * 0.09, 0.22 + i * 0.3, 0)), beam([-0.9, 0, 0.3], [-0.45, 1.3, 0.3], 0.06, c), beam([-0.9, 0, -0.3], [-0.45, 1.3, -0.3], 0.06, c));
export function bandstand(c = PAL.white, roof = PAL.teal, lit = false) {
  const g = group(cyl(2.3, 2.4, 0.5, PAL.stone, 0, 0, 0, 8), cyl(2.2, 2.2, 0.06, PAL.oak, 0, 0.5, 0, 8), cyl(0.3, 2.75, 1.15, roof, 0, 3.05, 0, 8), cyl(2.78, 2.78, 0.12, c, 0, 2.95, 0, 8), ball(0.16, PAL.mustard, 0, 4.3, 0, 0), ball(0.12, PAL.glow, 0, 2.7, 0, 0, { glow: lit ? 1.4 : 0.3 }));
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4, b = a + Math.PI / 4, p = [Math.cos(a) * 2.05, Math.sin(a) * 2.05], q = [Math.cos(b) * 2.05, Math.sin(b) * 2.05]; g.add(cyl(0.06, 0.07, 2.45, c, p[0], 0.54, p[1], 6)); if (i !== 1) { g.add(beam([p[0], 1.3, p[1]], [q[0], 1.3, q[1]], 0.06, c)); for (let k = 1; k < 5; k++) g.add(box(0.035, 0.75, 0.035, c, p[0] + (q[0] - p[0]) * k / 5, 0.55, p[1] + (q[1] - p[1]) * k / 5)); } }
  for (let i = 0; i < 3; i++) g.add(box(1.3, 0.17 * (3 - i), 0.32, tint(PAL.stone, 0.03), 0, 0, 2.3 + i * 0.3)); return g;
}
export const parasol = (c, k = PAL.cream, H = 2.2) => { const p = group(cyl(0.03, 0.03, H, PAL.white, 0, 0, 0, 5)); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, b = a + Math.PI / 4, u = [0, H + 0.22, 0], v = [Math.cos(a) * 1.3, H - 0.3, Math.sin(a) * 1.3], q = [Math.cos(b) * 1.3, H - 0.3, Math.sin(b) * 1.3]; p.add(tris([[u, q, v]], i % 2 ? c : k), tris([[u, v, q]], tint(i % 2 ? c : k, -0.12))); } return p; };
/** Plain triangles in one kit colour; they bake. */
export function tris(list, color, opts) { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(2), 3)); G.computeVertexNormals(); const m = new THREE.Mesh(G, mat(color, opts)); m.castShadow = m.receiveShadow = true; return m; }
/** Rowing boat, bow at +x, 2.7 m long. */
export function rowboat(hull = PAL.coral, oars = true) {
  const b = group(box(0.06, 0.4, 0.84, hull, -1, 0, 0), box(2.2, 0.05, 0.8, PAL.walnut, 0, 0.02, 0), box(0.28, 0.05, 0.8, PAL.oak, 0.3, 0.25, 0), box(0.28, 0.05, 0.8, PAL.oak, -0.55, 0.25, 0));
  for (const s of [-1, 1]) b.add(at(box(2, 0.4, 0.06, hull), 0, 0, s * 0.42), at(box(0.72, 0.4, 0.06, hull), 1.26, 0, s * 0.22, s * 0.62), oars ? beam([-0.5, 0.3, s * 0.1], [0.75, 0.5, s * 1.15], 0.045, PAL.oak) : group()); return b;
}
/** The start of most layouts: rolling land, a coloured path, the horizon of the region. */
export function land(ctx, { path = () => false, col = null, bump = null, vistaOf = vista, cell = 0.9, z0 = -34, x1 = 34, ...m } = {}) {
  const S = seasonal(ctx), base = meadow(ctx, m), h = bump ? (x, z) => bump(x, z, base(x, z)) : base, n = noise((ctx.seed | 0) + 9);
  const g = group(ground(ctx, { h, cell, z0, x0: -x1, x1, col: (x, z, y) => col?.(x, z, y) ?? (path(x, z) ? S.path : n(x * 0.3, z * 0.3) > 0.2 ? S.ground2 : S.ground) }), vistaOf(ctx));
  return { S, h, g, rng: ctx.rng, lit: ctx.night || ctx.dusk || ctx.weather === 'rain', free: (x, z) => !path(x, z) };
}
export const snowman = (c = PAL.coral) => group(ball(0.42, PAL.white, 0, 0.36, 0), ball(0.3, PAL.white, 0, 0.92, 0), ball(0.21, PAL.white, 0, 1.33, 0), cone(0.04, 0.22, PAL.mustard, 0, 1.33, 0.2, 5), cyl(0.15, 0.15, 0.2, PAL.char, 0, 1.5, 0, 8), cyl(0.24, 0.24, 0.03, PAL.char, 0, 1.49, 0, 8), box(0.46, 0.09, 0.4, c, 0, 1.12, 0));
export const glade = (ctx, h, ok, n = 14, area = [-20, 20, -22, -5], lo = 3.6, hi = 5.6) => scatter(ctx.rng, n, area, h, ok, () => leafTree(ctx, ctx.rng, range(ctx.rng, lo, hi)));
export const trim = (ctx, h, ok, { tufts = 24, flowers = 22, area = [-8.5, 8.5, -6, 5] } = {}) => { const S = seasonal(ctx), r = ctx.rng; return [...scatter(r, tufts, area, h, ok, () => tuft(S.tuft, r)), ...(S.snow || S.id === 'desert' ? [] : scatter(r, Math.round(flowers * (1 - S.bare * 0.7)), area, h, ok, () => flower(pick(r, S.flower), r)))]; };
export const lampPost = (x, z, y = 0, lit) => at(P.streetLamp({ h: 3, on: lit }), x, y, z);

// ───────────────────────────── sets ─────────────────────────────
export const SETS = {
  park(ctx) {
    const { rng } = ctx, S = seasonal(ctx), lit = ctx.night || ctx.dusk, base = meadow(ctx), side = rng() < 0.5 ? 1 : -1, px = -5.4, pz = -5.2;
    const pond = (x, z) => 1 - away(x, z, 0.72, 1.12, px, pz, 4.4, 2.5);
    const h = (x, z) => Math.max(base(x, z), -0.02) * (1 - pond(x, z)) - pond(x, z) * 0.7;
    const pathZ = x => 1.1 + Math.sin(x * 0.32 + side) * 0.8 - smooth(4, 16, x) * 7, onPath = (x, z) => Math.abs(z - pathZ(x)) < 0.75;
    const w = water(ctx, { x0: px - 6, x1: px + 6, z0: pz - 3.4, z1: pz + 3.4, y: -0.2, amp: 0.03, color: S.snow ? 0xa9c6d3 : PAL.water, reflect: 0.45 });
    const g = group(ground(ctx, { h, cell: 0.8, col: (x, z, y) => (pond(x, z) > 0.12 ? PAL.sand : onPath(x, z) ? S.path : y > 0.5 ? S.ground2 : S.ground) }), w,
      vista(ctx));
    // the old tree and its bench
    g.add(at(leafTree(ctx, rng, 6.4, true), 3.5, 0, -2.3, rng() * 6), at(P.bench({ w: 2, color: PAL.oak }), 0.2, 0, -0.75));
    g.add(at(P.streetLamp({ h: 3, on: lit }), -1.8, 0, -1.7), at(P.streetLamp({ h: 3, on: lit }), 8.2, h(8.2, -4.4), -4.4));
    // red bridge over the pond
    const br = group(); for (let i = 0; i < 9; i++) { const t = i / 8, a = (t - 0.5) * 2, y = 0.75 * (1 - a * a); br.add(box(0.46, 0.08, 1.1, PAL.clay, a * 2, y + 0.1, 0)); if (i % 2 === 0) for (const s of [-1, 1]) br.add(box(0.07, 0.62, 0.07, PAL.brick, a * 2, y + 0.15, s * 0.5)); if (i) { const b = (i - 1) / 4 - 1, yb = 0.75 * (1 - b * b); for (const s of [-1, 1]) br.add(beam([b * 2, yb + 0.76, s * 0.5], [a * 2, y + 0.76, s * 0.5], 0.07, PAL.coral)); } }
    g.add(at(br, px + 1.4, 0.02, pz - 0.2, 0.55));
    // picnic and kite
    const cloth = group(slab(1.7, 1.3, PAL.cream, 0, 0.05, 0), ...[-1, 0, 1].map(i => slab(0.2, 1.3, PAL.coral, i * 0.55, 0.06, 0)), at(box(0.42, 0.26, 0.3, PAL.honey), 0.45, 0.05, -0.2), beam([0.27, 0.32, -0.2], [0.63, 0.32, -0.2], 0.03, PAL.walnut), ball(0.07, PAL.coral, -0.3, 0.12, 0.2, 0), ball(0.07, PAL.mustard, -0.14, 0.12, 0.27, 0));
    if (!S.snow) g.add(at(cloth, 5.6, h(5.6, 1.6), 1.6, 0.2)); else g.add(at(group(ball(0.42, PAL.white, 0, 0.36, 0), ball(0.3, PAL.white, 0, 0.92, 0), ball(0.21, PAL.white, 0, 1.33, 0), cone(0.04, 0.22, PAL.mustard, 0, 1.33, 0.2, 5), cyl(0.15, 0.15, 0.2, PAL.char, 0, 1.5, 0, 8), cyl(0.24, 0.24, 0.03, PAL.char, 0, 1.49, 0, 8), box(0.46, 0.09, 0.4, PAL.coral, 0, 1.12, 0)), 5.6, h(5.6, 1.2), 1.2, -0.3));
    const kite = group(), kb = box(0.62, 0.62, 0.03, pick(rng, [PAL.coral, PAL.mustard, PAL.teal])); kb.rotation.z = Math.PI / 4; kite.add(kb); for (let i = 0; i < 4; i++) kite.add(box(0.14, 0.07, 0.02, PAL.cream, Math.sin(i) * 0.12, -0.35 - i * 0.22, 0));
    solid(kite); if (!ctx.night) g.add(kite);
    // houses beyond the trees
    for (let i = 0; i < 4; i++) { const x = -15 + i * 8.5 + rng() * 3, z = -24 - rng() * 3; g.add(at(P.house({ w: 3.6, wall: pick(rng, [PAL.cream, PAL.peach, PAL.mint, PAL.rose]), roof: S.snow ? 0xdfe7ea : pick(rng, [PAL.brick, PAL.denim, PAL.plum]), lit }), x, h(x, z) - 0.1, z, (rng() - 0.5) * 0.4)); }
    const ok = (x, z) => pond(x, z) < 0.03 && !onPath(x, z) && Math.hypot(x / 1.7, z - 0.4) > 3.6;
    g.add(...scatter(rng, 13, [-20, 20, -22, -5], h, (x, z) => ok(x, z) && (Math.abs(x) > 5 || z < -11), () => leafTree(ctx, rng, range(rng, 3.4, 5.4))), ...scatter(rng, 7, [-13, 13, -9, 1], h, ok, () => shrub(ctx, rng, range(rng, 0.35, 0.6))));
    const near = (x, z) => pond(x, z) < 0.02 && !onPath(x, z);
    g.add(...scatter(rng, 26, [-8, 9, -6, 5], h, near, () => tuft(S.tuft, rng)), ...(S.snow ? [] : scatter(rng, 26, [-7, 8, -4, 4], h, near, () => flower(pick(rng, S.flower), rng))));
    g.add(group(puddles(ctx, [[0.9, 1.3, 0.5], [-2.2, 1.5, 0.35], [3.2, 1.9, 0.4]], 0.02))); const ducks = [0, 1, 2].map(i => { const d = solid(duck(i ? PAL.white : PAL.walnut)); g.add(d); return d; });
    return finish(ctx, g, {
      marks: { main: mark(-0.25, -0.72, 0.12, 'sit'), others: [mark(0.65, -0.72, -0.25, 'sit'), mark(1.9, 1.1, -0.7), mark(-2.6, 1.2, 0.9), mark(4.4, 1, 0.6), mark(-4.6, 0.6, 2.6), mark(2.9, 2.6, -2.4), mark(-3.7, 2.2, 2.2)] },
      lights: lit ? [{ x: -1.3, y: 2.7, z: -0.6, color: PAL.glow, intensity: 11, distance: 9 }, { x: 6.6, y: 2.4, z: -3.6, color: PAL.glow, intensity: 7, distance: 8 }] : [],
      camera: { pos: [-1.6, 1.9, 11.4], look: [0.1, 1.75, 0] },
      cameras: [{ name: 'DUCK CAM', pos: [-2.7, 0.8, 2.9], look: [0.3, 1, -0.7], fov: 32 }, { name: 'BRANCH CAM', pos: [4.2, 4.6, 5.6], look: [-0.4, 0.5, -0.8], fov: 34 }],
    }, [w.userData.tick, t => ducks.forEach((d, i) => { const a = t * 0.12 + i * 0.7; d.position.set(px + 0.2 + Math.cos(a) * 2 - i * 0.2, -0.22 + Math.sin(t * 2 + i) * 0.015, pz + 0.6 + Math.sin(a) * 0.9); d.rotation.y = -a - Math.PI / 2; }),
      t => { kite.position.set(-3.4 + Math.sin(t * 0.5) * 0.7, 4.1 + Math.sin(t * 0.8) * 0.3, -7); kite.rotation.z = Math.sin(t * 0.9) * 0.3; }]);
  },

  beach(ctx) {
    const { rng } = ctx, S = seasonal(ctx), lit = ctx.night || ctx.dusk, n = noise(ctx.seed + 4), cold = S.snow || S.bare > 0.6, SAND = cold ? 0xd9cdb4 : 0xe8cf9f;
    const h = (x, z) => (z < -2.4 ? -smooth(-2.4, -9, z) * 1.5 : 0) + n(x * 0.5, z * 0.5) * 0.04 + away(x, z, 6, 13, 0, 1, 1, 1) * smooth(-3, 2, z) * (0.9 + n(x * 0.2, z * 0.3) * 0.7);
    const sea = water(ctx, { x0: -52, x1: 52, z0: -72, z1: -2.2, y: -0.24, cell: 1.7, amp: 0.13, color: 0x3f97a6, reflect: 0.42, fine: 14 });
    const foam = [0, 1].map(i => { const f = group(); for (let x = -17; x < 17; x += 1.1) { const b = box(1.25, 0.05, 0.16 + 0.2 * hash(x * 9, i, 3), 0xf4f7f2, x, 0, n(x * 0.33, i * 5) * 0.55 + Math.sin(x * 0.4) * 0.25); b.rotation.y = n(x * 0.5, 7) * 0.35; f.add(b); } return solid(f); });
    const g = group(ground(ctx, { z0: -11, h, col: (x, z) => (z < -2.3 ? 0xb99a6c : z < -1.2 ? 0xcfae7c : n(x * 0.7, z * 0.7) > 0.35 ? tint(SAND, -0.02) : SAND) }), sea, ...foam,
      ridges(ctx, [{ z: -80, base: -0.6, h: 9, color: 0x6a8fa0, fade: 0.62, freq: 0.05, shape: x => 0.15 - smooth(-26, 4, x) * 0.75 }, { z: -70, base: -0.6, h: 7, color: S.far, fade: 0.32, freq: 0.06, shape: x => -1.1 + smooth(12, 50, x) * 1.5 }]));
    // lifeguard tower
    const tw = group(); for (const sx of [-1, 1]) for (const sz of [-1, 1]) tw.add(beam([sx * 0.95, 0, sz * 0.85], [sx * 0.7, 1.7, sz * 0.6], 0.11, PAL.cream));
    tw.add(box(1.9, 0.1, 1.7, PAL.oak, 0, 1.7, 0), box(1.3, 1.15, 1.1, pick(rng, [PAL.coral, PAL.mint, PAL.butter]), 0, 1.8, -0.15), box(0.7, 0.5, 0.05, PAL.navy, 0, 2.2, 0.41), prism(1.8, 0.55, 1.6, PAL.white, 0, 2.95, -0.05), beam([1.1, 0, 1.5], [0.6, 1.75, 0.8], 0.07, PAL.walnut), beam([0.7, 0, 1.7], [0.2, 1.75, 0.8], 0.07, PAL.walnut));
    for (let i = 0; i < 5; i++) tw.add(box(0.5, 0.05, 0.09, PAL.walnut, 0.86 - i * 0.09, 0.2 + i * 0.32, 1.5 - i * 0.14));
    tw.add(at(group(cyl(0.02, 0.02, 1.2, PAL.char, 0, 0, 0, 4), box(0.5, 0.3, 0.02, PAL.coral, 0.26, 0.85, 0)), 0.75, 3, 0));
    g.add(at(tw, 5.6, h(5.6, -1.4) - 0.05, -1.4, -0.45));
    // parasol camp
    const parasol = (c, k = PAL.cream) => { const p = group(cyl(0.03, 0.03, 2.2, PAL.white, 0, 0, 0, 5)); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, u = [0, 2.42, 0], v = [Math.cos(a) * 1.35, 1.9, Math.sin(a) * 1.35], q = [Math.cos(a + Math.PI / 4) * 1.35, 1.9, Math.sin(a + Math.PI / 4) * 1.35]; const f = new Facets(); f.tri(u, q, v, c); const m = f.mesh(); m.userData.live = false; m.geometry.deleteAttribute('color'); m.material.dispose(); m.material = mat(i % 2 ? c : k); m.castShadow = true; const under = new THREE.Mesh(m.geometry.clone(), mat(tint(i % 2 ? c : k, -0.12))); const ix = under.geometry.attributes.position; for (let j = 0; j < 3; j++) { const tmp = ix.array[3 + j]; ix.array[3 + j] = ix.array[6 + j]; ix.array[6 + j] = tmp; } under.geometry.computeVertexNormals(); p.add(m, under); } return p; };
    const chairB = c => { const k = group(box(0.62, 0.05, 0.62, c, 0, 0.41, 0.02)); const b = box(0.62, 0.8, 0.05, c, 0, 0.42, -0.28); b.rotation.x = -0.35; k.add(b); for (const s of [-1, 1]) k.add(beam([s * 0.33, 0, 0.34], [s * 0.33, 0.62, -0.34], 0.05, PAL.oak), beam([s * 0.33, 0, -0.42], [s * 0.33, 0.6, 0.3], 0.05, PAL.oak)); return k; };
    const pc = pick(rng, [PAL.coral, PAL.teal, PAL.mustard]), towel = (c, d) => group(slab(0.85, 1.9, c, 0, 0.05, 0), slab(0.85, 0.16, d, 0, 0.056, 0.75), slab(0.85, 0.16, d, 0, 0.056, 0.45));
    if (!cold) { const p = parasol(pc); p.rotation.z = 0.1; g.add(at(p, -0.35, 0, -0.75), at(parasol(PAL.denim), -8.4, h(-8.4, -0.3), -0.3), at(towel(PAL.butter, PAL.rose), -3.5, 0, 1.2, -0.25), at(towel(PAL.mint, PAL.teal), -4.7, 0, 1, -0.1)); }
    g.add(at(chairB(pc), -1, 0, -0.1, 0.25), at(chairB(PAL.cream), 0.35, 0, -0.15, -0.2), at(group(box(0.5, 0.34, 0.34, PAL.teal), box(0.54, 0.08, 0.38, PAL.white, 0, 0.34, 0)), 1.15, 0, -0.35, -0.2));
    // sandcastle, ball, surfboards, driftwood
    const sc = 0xdcb67c, castle = group(box(0.95, 0.24, 0.75, sc)); for (const [x, z] of [[-0.42, -0.3], [0.42, -0.3], [-0.42, 0.3], [0.42, 0.3]]) castle.add(cyl(0.13, 0.17, 0.48, tint(sc, 0.03), x, 0, z, 7), cone(0.15, 0.17, tint(sc, 0.05), x, 0.48, z, 7)); castle.add(cyl(0.16, 0.2, 0.7, sc, 0, 0, 0, 7), cyl(0.008, 0.008, 0.35, PAL.char, 0, 0.7, 0, 3), box(0.16, 0.1, 0.01, PAL.coral, 0.08, 0.93, 0));
    g.add(at(castle, 2.8, 0, 1.4, 0.3), at(cyl(0.12, 0.09, 0.2, PAL.coral), 3.6, 0, 1.75), ball(0.2, PAL.white, 3.2, 0.2, 2.4), ball(0.202, PAL.coral, 3.2, 0.2, 2.4, 0));
    for (const [i, c] of [PAL.butter, PAL.coral].entries()) { const s = ball(1, c, 0, 1, 0, 1); s.scale.set(0.27, 1.08, 0.05); s.rotation.z = 0.1 - i * 0.16; s.position.set(7.8 + i * 0.6, h(8, 0.3) + 1, 0.3); g.add(s); }
    // palms where it is warm, wind-bent pines elsewhere
    const hot = S.warm || S.id === 'mediterranean' || S.id === 'temperate' && !cold, dune = (H, x, z, r) => at(hot ? palm(rng, H) : pine(ctx, rng, H * 0.8), x, h(x, z) - 0.1, z, r);
    g.add(dune(5, -7.4, -1, 0.2), dune(4.1, -8.7, 0.6, 2.6), dune(4.7, 10.4, -0.6, 2.8));
    g.add(...scatter(rng, 22, [-14, 14, 0, 6], h, (x, z) => Math.abs(x) > 6.2, () => tuft(cold ? 0xb7a274 : 0x9fae62, rng, 0.55)));
    for (const s of [-1, 1]) g.add(at(rock(rng, 0.9, 0x9a8f86), s * 11 - 1, -0.4, -4), at(rock(rng, 0.6, 0x9a8f86), s * 12.4, -0.3, -3.2));
    // boats, sun or moon glitter
    const boat = (c, s) => { const f = new Facets(); f.tri([-0.08, 0.5, 0], [-0.08, 3, 0], [-1.3, 0.55, 0], timeTone(ctx, PAL.white)); f.tri([0.08, 0.5, 0], [0.95, 0.5, 0], [0.08, 2.6, 0], timeTone(ctx, c)); return solid(at(group(f.mesh({ basic: true, fog: false }), box(2, 0.35, 0.6, PAL.walnut, 0, 0.05, 0), cyl(0.03, 0.03, 3, PAL.char, 0, 0.3, 0, 4)), 0, 0, 0, 0, s)); };
    const b1 = boat(PAL.coral, 1.25), b2 = boat(PAL.butter, 0.9); g.add(b1, b2);
    const [fk, fa] = flock(ctx, 4, -3, 5.2, -16, 3); g.add(fk);
    const glx = ctx.night ? 0xcfdcf5 : ctx.dusk ? 0xffe0a8 : 0xffffff, gl = live(group()); for (let i = 0; i < 16; i++) { const z = -9 - i * 2.6, b = box(range(rng, 0.5, 1.6) * (1 + i * 0.09), 0.02, 0.1 + i * 0.02, glx, 3.2 + i * 0.35 + (rng() - 0.5) * 2.6, 0, z, { opacity: 0.55, basic: true }); gl.add(b); } fuse(gl); gl.position.y = -0.08; g.add(gl);
    return finish(ctx, g, {
      marks: { main: mark(-1, -0.08, 0.25, 'sit'), others: [mark(0.35, -0.12, -0.2, 'sit'), mark(1.9, 1.7, 0.9), mark(3, 0.2, -0.4), mark(-2.6, -1.5, 2.9), mark(-3.5, 1.2, -0.25, 'lie', 0.05), mark(-4.7, 1, -0.1, 'lie', 0.05), mark(-5.8, 0.5, 0.9), mark(1.6, -1.6, 3), mark(2.6, -4.6, 0.3, 'stand', -1.3), mark(-3.4, -5.4, 0.2, 'stand', -1.3)] },
      lights: lit ? [{ x: 0, y: 2.2, z: 1.8, color: ctx.night ? 0xa9c0ff : 0xffb27a, intensity: 5, distance: 9 }] : [],
      camera: { pos: [1.8, 2.3, 11.6], look: [0.2, 1.7, 0] },
      cameras: [{ name: 'TOWEL CAM', pos: [-2.3, 0.6, 4.8], look: [-0.2, 1, -0.4], fov: 32 }, { name: 'LIFEGUARD CAM', pos: [5.2, 4.2, 3.4], look: [-1.2, 0.3, -0.4], fov: 36 }],
    }, [sea.userData.tick, fa, t => { foam.forEach((f, i) => f.position.set(Math.sin(t * 0.2 + i) * 0.3, -0.05 - i * 0.05, -2.4 - i * 1.5 + Math.sin(t * 0.55 + i * 1.8) * 0.45)); b1.position.set((t * 0.35 + 19) % 60 - 30, -0.2 + Math.sin(t) * 0.05, -30); b1.rotation.z = Math.sin(t * 0.8) * 0.04; b2.position.set((t * 0.25 + 52) % 84 - 42, -0.2, -44); gl.position.x = Math.sin(t * 0.5) * 0.15; }]);
  },

  forest(ctx) {
    const { rng } = ctx, S = seasonal(ctx), base = meadow(ctx, { r0: 3.6, r1: 10, amp: 1.3, rise: 2.2 });
    const stream = (x, z) => 1 - smooth(0.5, 1.5, Math.abs(x + 5.4 - Math.sin(z * 0.45) * 0.9 + z * 0.12));
    const h = (x, z) => base(x, z) * (1 - stream(x, z) * 0.7) - stream(x, z) * 0.45, trail = (x, z) => Math.abs(x - 1.3 - Math.sin(z * 0.3) * 1.6 + smooth(-4, -16, z) * 3) < 0.8;
    const floorC = S.snow ? S.ground : [0, 0x7f9a58, 0x5f7f50, 0xb07a40][ctx.season ?? 2], floorD = S.snow ? S.ground2 : tint(floorC, -0.05), w = water(ctx, { x0: -9.5, x1: -2.6, z0: -20, z1: 7, y: -0.27, amp: 0.035, cell: 0.9, color: S.snow ? 0x9dbfcd : 0x5b9aa3, reflect: 0.3 });
    const g = group(ground(ctx, { h, col: (x, z) => (stream(x, z) > 0.55 ? 0x8d8672 : trail(x, z) ? S.path : noise(9)(x * 0.4, z * 0.4) > 0.15 ? floorD : floorC) }), w);
    // fading ranks of trunks do the depth work
    const haze = ctx.night ? 0x223350 : ctx.dusk ? 0xf0b98a : 0xcfe3cd, F = new Facets();
    [[-34, 0.66, 26], [-28, 0.48, 22], [-22, 0.3, 18]].forEach(([z, f, n], li) => {
      const C = mix(timeTone(ctx, S.snow ? 0x7d8f98 : S.pine), mix(haze, ctx.skyColor, 0.4), f), y = 1.2 - li * 0.35;
      F.quad([-60, -3, z], [60, -3, z], [60, y + 1.2, z], [-60, y + 1.2, z], C);
      for (let i = 0; i < n; i++) {
        const x = (i / n - 0.5) * 66 + (rng() - 0.5) * 3, H = range(rng, 9, 15), t = range(rng, 0.22, 0.4); F.quad([x - t, y - 1, z + 0.05], [x + t, y - 1, z + 0.05], [x + t * 0.4, y + H, z + 0.05], [x - t * 0.4, y + H, z + 0.05], C, 0.93);
        for (let k = 0; k < 4; k++) { const r = 2.7 - k * 0.5, yy = y + H * (0.3 + k * 0.17); F.tri([x - r, yy, z + 0.02], [x + r, yy, z + 0.02], [x, yy + H * 0.3, z + 0.02], C, 0.97 + rng() * 0.06); }
      }
    });
    g.add(F.mesh({ basic: true, fog: false, shadow: false }), ridges(ctx, [{ z: -52, h: 14, base: 2, color: S.far, fade: 0.78, freq: 0.05, peak: 1.4 }]));
    const free = (x, z) => stream(x, z) < 0.05 && !trail(x, z) && Math.hypot(x / 1.6, z) > 3.3;
    const giant = H => { const r = range(rng, 0.3, 0.42), t = group(cyl(r * 0.62, r, H, tint(PAL.bark, range(rng, -0.02, 0.05)), 0, -0.2, 0, 7)); for (let i = 0; i < 4; i++) { const a = i * 1.57 + rng(); t.add(beam([Math.cos(a) * r * 0.5, 0.45, Math.sin(a) * r * 0.5], [Math.cos(a) * r * 2.4, -0.12, Math.sin(a) * r * 2.4], r * 0.55, PAL.bark)); } for (let i = 0; i < 3; i++) { const a = rng() * 6; t.add(beam([0, 2.5 + i, 0], [Math.cos(a) * 0.8, 3 + i, Math.sin(a) * 0.8], 0.06, PAL.bark)); } if (!S.snow) t.add(at(blob(r * 0.75, PAL.moss, 0, 0, 0, rng), r * 0.5, 0.2, r * 0.6)); return t; };
    for (const [x, z] of [[-3.1, -3.4], [3.9, -2.5], [7.2, -1.2], [-8.4, -2.6], [6.1, -6.4], [-1.2, -8.2], [9.6, -5.5], [-11, -6]]) g.add(at(giant(range(rng, 8, 10)), x + rng() * 0.5, h(x, z), z, rng() * 6));
    g.add(...scatter(rng, 14, [-20, 20, -19, -7], h, free, () => (rng() < 0.7 ? pine(ctx, rng, range(rng, 5, 8.5)) : leafTree(ctx, rng, range(rng, 4.5, 6.5)))));
    g.add(...scatter(rng, 5, [-12, 12, -9, 0], h, free, () => shrub(ctx, rng, range(rng, 0.35, 0.6))), ...scatter(rng, 7, [-9, 9, -6, 3], h, (x, z) => !trail(x, z) && Math.hypot(x / 1.7, z) > 2.3, () => rock(rng, range(rng, 0.2, 0.5), 0x8d9288, S.snow)));
    const fern = () => { const f = group(); for (let i = 0; i < 6; i++) { const a = i * 1.047, b = beam([0, 0.02, 0], [Math.cos(a) * 0.36, 0.28, Math.sin(a) * 0.36], 0.1, i % 2 ? S.tuft : tint(S.tuft, -0.05)); b.scale.z = 0.02; f.add(b); } return f; };
    g.add(...scatter(rng, 20, [-8, 8, -5, 4], h, (x, z) => free(x, z) || Math.abs(x) > 5, fern));
    // fallen log seat and toadstools
    g.add(at(logSeat(2.5), 0, 0, -0.6, 0.05), at(rock(rng, 0.4, 0x8d9288, S.snow), -1.7, 0, -0.9));
    if (!S.snow) for (let i = 0; i < 9; i++) { const [cx, cz] = i < 5 ? [1.9, -1.1] : [-2.7, 0.9], r = range(rng, 0.07, 0.15), x = cx + (rng() - 0.5) * 0.8, z = cz + (rng() - 0.5) * 0.6; g.add(at(group(cyl(r * 0.3, r * 0.4, r * 1.6, PAL.cream, 0, 0, 0, 5), cone(r, r * 0.8, PAL.coral, 0, r * 1.4, 0, 7)), x, h(x, z), z)); }
    // light shafts, fireflies or drifting leaves
    if (!ctx.night && !wet(ctx)) for (let i = 0; i < 4; i++) { const b = box(0.8 + rng() * 0.8, 12, 0.02, ctx.dusk ? 0xffd9a0 : 0xfff3c9, -4 + i * 3.2 + rng(), -0.2, -5.5 - i * 0.8, { basic: true, opacity: 0.13 }); b.rotation.z = -0.38; g.add(b); }
    const motes = Array.from({ length: 10 }, (_, i) => { const m = live(ctx.night || ctx.dusk ? ball(0.035, 0xe9f29a, 0, 0, 0, 0, { basic: true }) : box(0.12, 0.01, 0.08, S.snow ? PAL.white : pick(rng, S.leaf), 0, 0, 0)); m.castShadow = false; g.add(m); return [m, range(rng, -6, 6), range(rng, -5, 2.5), i]; });
    // a deer keeps its distance
    const d = 0xa9744a, deer = group(box(0.85, 0.42, 0.32, d, 0, 0.75, 0), beam([0.36, 1.05, 0], [0.62, 1.5, 0], 0.17, d), box(0.34, 0.17, 0.16, d, 0.76, 1.45, 0), ...[[-0.33, 0.1], [-0.33, -0.1], [0.33, 0.1], [0.33, -0.1]].map(([x, z]) => box(0.08, 0.8, 0.08, tint(d, -0.06), x, 0, z)), box(0.1, 0.14, 0.12, PAL.cream, -0.45, 0.95, 0));
    for (const s of [-1, 1]) deer.add(beam([0.62, 1.6, s * 0.05], [0.5, 1.95, s * 0.22], 0.035, PAL.cream), beam([0.56, 1.78, s * 0.14], [0.74, 1.98, s * 0.22], 0.03, PAL.cream));
    g.add(at(deer, 2.6, h(2.6, -8), -8, 0.5));
    return finish(ctx, g, {
      marks: { main: mark(-0.35, -0.6, 0.1, 'sit'), others: [mark(0.6, -0.6, -0.15, 'sit'), mark(1.8, 1.2, -0.9), mark(-2, 1.1, 0.9), mark(2.8, 0.2, -1.1), mark(-3.2, -0.6, 1.1), mark(4.4, 0.8, -1.3)] },
      lights: [{ x: 0.5, y: 2.6, z: 1.6, color: ctx.night ? 0xa8c4ff : 0xffe2a8, intensity: ctx.night ? 14 : 6, distance: 10 }],
      camera: { pos: [0.6, 1.7, 10.8], look: [0, 1.85, 0] },
      cameras: [{ name: 'OWL CAM', pos: [-3.4, 4.6, 4.8], look: [0.3, 0.5, -0.5], fov: 34 }, { name: 'MUSHROOM CAM', pos: [0.7, 0.45, 3.9], look: [-0.1, 1.05, -0.7], fov: 34 }],
    }, [w.userData.tick, t => motes.forEach(([m, x, z, i]) => { const fly = ctx.night || ctx.dusk, k = fly ? 1 + Math.sin(t * 0.7 + i * 2) * 0.7 : 5 - ((t * 0.35 + i * 0.5) % 5); m.position.set(x + Math.sin(t * 0.5 + i) * 0.8, k, z + Math.cos(t * 0.4 + i) * 0.5); if (fly) m.scale.setScalar(0.035 * (0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7))); else m.rotation.set(t + i, i, t * 0.7); })]);
  },

  campsite(ctx) {
    const { rng } = ctx, S = seasonal(ctx), lit = ctx.night || ctx.dusk, h = meadow(ctx, { r0: 4.8, r1: 13, amp: 1, rise: 1.2 }), tc = pick(rng, [PAL.mustard, PAL.coral, PAL.teal]), fx = 0, fz = 0.9;
    const g = group(ground(ctx, { h, col: (x, z) => (Math.hypot((x - fx) / 1.25, z - fz) < 2.4 ? S.snow ? 0xcbbfa9 : PAL.dirt : Math.hypot(x, z) < 6 ? S.ground : S.ground2) }),
      ridges(ctx, [{ z: -70, h: 21, base: 0, color: 0x7c93ab, fade: 0.55, freq: 0.045, peak: 1.6, snow: 0.56 }, { z: -52, h: 10, color: S.far, fade: 0.42, freq: 0.06 }, { z: -38, h: 5, color: S.pine, fade: 0.2, freq: 0.08, trees: 3, treeH: 2.4 }]));
    const [fire, fa] = campfire(rng); g.add(at(fire, fx, 0, fz));
    // canvas tent, glowing from inside when it is dark
    const tent = (c, L, W, H) => {
      const t = group(), F = (pts, col, glow) => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); G.computeVertexNormals(); const m = new THREE.Mesh(G, mat(col, { glow })); m.castShadow = true; t.add(m); }, gl = lit ? 0.42 : 0, w = W / 2, l = L / 2;
      F([[-w, 0, l], [0, H, l], [0, H, -l], [-w, 0, l], [0, H, -l], [-w, 0, -l]].reverse(), c, gl); F([[w, 0, l], [0, H, l], [0, H, -l], [w, 0, l], [0, H, -l], [w, 0, -l]], tint(c, 0.03), gl);
      F([[-w, 0, -l], [0, H, -l], [w, 0, -l]], tint(c, -0.1), 0);
      F([[-w, 0, l], [-w * 0.32, 0, l], [0, H, l]], tint(c, 0.07), gl); F([[w * 0.32, 0, l], [w, 0, l], [0, H, l]], tint(c, 0.07), gl);
      F([[-w * 0.32, 0, l - 0.05], [w * 0.32, 0, l - 0.05], [0, H, l - 0.05]], lit ? 0xffd591 : 0x4a3a34, lit ? 1 : 0);
      F([[-w * 0.33, 0, l + 0.02], [-w * 0.62, 0, l + 0.36], [0, H, l]].reverse(), tint(c, 0.12), gl);
      t.add(beam([0, 0, l + 0.02], [0, H + 0.12, l + 0.02], 0.05, PAL.walnut), beam([0, H, l], [0, 0, l + 1.2], 0.018, PAL.cream), slab(W * 0.9, L * 0.95, PAL.plum, 0, 0.03, 0)); return t;
    };
    g.add(at(tent(tc, 2.9, 2.7, 1.95), -3.7, h(-3.7, -1.9), -1.9, 0.62), at(tent(pick(rng, [PAL.sage, PAL.denim, PAL.rose]), 2.3, 2.1, 1.5), 6.9, h(6.9, -4) - 0.03, -4, -0.5));
    // seats around the fire
    g.add(at(logSeat(1.7), -1.75, 0, 0.15, 0.95), at(logSeat(1.7), 1.75, 0, 0.15, -0.95), at(logSeat(1.2), 0, 0, -1, 0));
    // cooler, lantern, kettle, pack, axe, guitar
    const guitar = group(ball(0.21, PAL.honey, 0, 0.24, 0), ball(0.16, PAL.honey, 0, 0.5, 0), cyl(0.06, 0.06, 0.02, PAL.char, 0, 0.32, 0.075, 8), box(0.06, 0.6, 0.04, PAL.walnut, 0, 0.6, 0), box(0.1, 0.16, 0.04, PAL.char, 0, 1.18, 0)); for (const i of [0, 1]) guitar.children[i].scale.z = 0.075; guitar.children[2].rotation.x = Math.PI / 2; guitar.rotation.x = -0.25;
    guitar.position.set(2.75, 0.02, -0.65); guitar.rotation.y = -0.5; g.add(guitar);
    const lantern = group(cyl(0.09, 0.1, 0.05, PAL.char, 0, 0, 0, 6), cyl(0.075, 0.075, 0.17, PAL.glow, 0, 0.05, 0, 6, { glow: lit ? 1.4 : 0.1 }), cone(0.11, 0.08, PAL.char, 0, 0.22, 0, 6));
    g.add(at(group(box(0.7, 0.4, 0.42, PAL.denim), box(0.74, 0.09, 0.46, PAL.white, 0, 0.4, 0)), 3.3, 0, 0, -0.4), at(lantern, 3.3, 0.49, 0), at(lantern.clone(), -2.2, 0, -1.1), at(group(box(0.4, 0.55, 0.28, PAL.coral), box(0.3, 0.2, 0.1, PAL.wine, 0, 0.08, 0.17), cyl(0.09, 0.09, 0.5, PAL.sage, 0, 0.62, 0, 6)), -2.55, 0, 0.6, 0.6));
    const roll = g.children[g.children.length - 1].children[2]; roll.rotation.z = Math.PI / 2; roll.position.x = 0.25;
    g.add(beam([-0.75, 0, fz], [-0.05, 1.45, fz], 0.05, PAL.bark), beam([0.75, 0, fz], [0.05, 1.45, fz], 0.05, PAL.bark), beam([0, 0, fz - 0.75], [0, 1.45, fz], 0.05, PAL.bark), beam([0, 0.98, fz], [0, 1.4, fz], 0.015, PAL.char), cyl(0.12, 0.15, 0.17, PAL.steel, 0, 0.82, fz, 7));
    g.add(at(cyl(0.3, 0.34, 0.42, PAL.walnut, 0, 0, 0, 8), 4.5, h(4.5, -0.9), -0.9), beam([4.5, 0.42, -0.9], [4.95, 0.95, -0.9], 0.045, PAL.honey), box(0.2, 0.13, 0.05, PAL.steel, 4.52, 0.4, -0.9));
    // string lights between the pines
    const pA = [-5.6, -3.6], pB = [3.7, -3.7]; for (const [x, z] of [pA, pB]) g.add(at(pine(ctx, rng, 5), x, h(x, z), z)); g.add(bulbs([-5.4, 3.1, -3], [3.6, 3.2, -3.1], 13, 0.45, [PAL.glow, PAL.butter], 0.06, lit ? 1.3 : 0.5));
    const ok = (x, z) => Math.hypot(x / 1.4, z) > 5.4 && !(x > 4.6 && x < 9.4 && z > -6.4); g.add(...scatter(rng, 24, [-22, 22, -22, -3], h, ok, () => pine(ctx, rng, range(rng, 4.5, 8))), ...scatter(rng, 6, [-10, 10, -5, 4], h, ok, () => rock(rng, range(rng, 0.25, 0.6), PAL.stone, S.snow)), ...scatter(rng, 18, [-9, 9, -4, 4], h, (x, z) => Math.hypot((x - fx) / 1.4, z - fz) > 2.9, () => tuft(S.tuft, rng)));
    const [smoke, sa] = puffs({ x: 0, y: 1.3, z: fz, r: 0.2, rise: 3.6, color: ctx.night ? 0x7683a0 : PAL.fog }); g.add(smoke);
    return finish(ctx, g, {
      marks: { main: mark(-1.72, 0.17, 0.95, 'sit'), others: [mark(1.72, 0.17, -0.95, 'sit'), mark(0, -1, 0, 'sit'), mark(-2.5, 2.4, 1.6), mark(2.7, 2.2, -1.6), mark(4, -2, -0.5), mark(-1.2, -2.6, 0.4)] },
      lights: [{ x: fx, y: 0.9, z: fz + 0.1, color: 0xff9a4a, intensity: 16, distance: 10, always: true }, { x: -2.6, y: 1.5, z: 1.4, color: 0xffc070, intensity: lit ? 3 : 0, distance: 6 }],
      camera: { pos: [-0.9, 1.75, 10.8], look: [0.1, 1.75, 0] },
      cameras: [{ name: 'LANTERN CAM', pos: [-1.1, 1.3, 5.4], look: [0, 0.95, 0], fov: 34 }, { name: 'PINE CAM', pos: [4.2, 4.4, 5.4], look: [-0.2, 0.5, 0.2], fov: 34 }],
    }, [fa, sa]);
  },

  mountain(ctx) {
    const { rng } = ctx, S = seasonal(ctx), lit = ctx.night || ctx.dusk, n = noise(ctx.seed + 21), R = 0x9a958f;
    const h = (x, z) => { const e = 1 - smooth(-1.7, -5.5, z + n(x * 0.4) * 0.9) * 1; return n(x * 0.7, z * 0.7) * 0.05 + away(x, z, 3.8, 9, 0, 0.8, 1.25, 1) * (smooth(3, 9, x) * 2.4 + smooth(-5, -10, x) * 0.9) * e - (1 - e) * 9; };
    const g = group(ground(ctx, { z0: -14, h, x0: -26, x1: 26, col: (x, z, y) => (y < -0.4 ? tint(R, -0.08) : S.snow ? (n(x, z) > 0.3 ? 0xb9bcc0 : S.ground) : y > 1.1 ? tint(R, 0.03) : n(x * 0.8, z * 0.8) > -0.05 ? S.ground2 : R) }),
      ridges(ctx, [{ z: -110, base: -14, h: 42, color: 0x8398b3, fade: 0.72, freq: 0.028, peak: 1.5, snow: 0.5, step: 3.4 }, { z: -84, base: -14, h: 33, color: 0x6d86a3, fade: 0.52, freq: 0.035, peak: 1.8, snow: 0.55, step: 3 }, { z: -60, base: -13, h: 20, color: 0x5b7d8c, fade: 0.34, freq: 0.05, peak: 1.3 }, { z: -42, base: -12, h: 11.5, color: S.pine, fade: 0.14, freq: 0.07, trees: 3, treeH: 2 }], 230));
    // cloud sea in the valley
    const sea = live(group()); for (let i = 0; i < 16; i++) { const b = ball(1, mix(ctx.night ? 0x51628c : 0xffffff, ctx.skyColor, 0.25), -36 + i * 4.8 + rng() * 2, -5.2 - rng() * 1.4, -34 + (i % 3) * 3, 1, { basic: true }); b.scale.set(range(rng, 3, 6), range(rng, 0.7, 1.3), 1.4); sea.add(b); } sea.children.forEach(b => (b.userData.live = false)); sea.userData.live = false; fuse(sea); live(sea); g.add(sea);
    // summit cairn and flag
    const cairn = group(); [0.52, 0.42, 0.34, 0.25, 0.17].reduce((y, r) => { const b = blob(r, tint(R, range(rng, -0.06, 0.06)), (rng() - 0.5) * 0.08, y + r * 0.5, 0, rng); b.scale.y = r * 0.6; cairn.add(b); return y + r * 0.92; }, 0);
    g.add(at(cairn, 2.5, 0, -1.2)); const pole = group(cyl(0.03, 0.04, 2.9, PAL.walnut, 0, 0, 0, 5)); g.add(at(pole, 3.2, 0, -1.4));
    const flag = group(...[0, 1, 2].map(i => box(0.3, 0.52 - i * 0.05, 0.03, i % 2 ? PAL.cream : PAL.coral, 0.16 + i * 0.3, 0, 0))); flag.children.forEach(live); live(flag); flag.position.set(3.2, 2.35, -1.4); g.add(flag);
    // prayer-flag line, signpost, rucksacks, boulders to sit on
    g.add(bunting([3.2, 2.2, -1.4], [6.6, 2.7, -0.9], 9, 0.3, [PAL.denim, PAL.cream, PAL.coral, PAL.sage, PAL.butter]), cyl(0.04, 0.05, 1.6, PAL.walnut, 6.6, h(6.6, -0.9) - 0.1, -0.9, 5), at(signPost(3), -3.5, 0, -1, 0.15));
    const seat = (x, z, r) => { const b = ball(1, tint(R, 0.02), x, 0.12, z, 1); b.scale.set(r, 0.36, 0.44); return b; }; g.add(seat(0, -0.75, 1.15), at(rock(rng, 0.5, R, S.snow), -1.5, 0, -1.2));
    const pack = c => group(box(0.42, 0.6, 0.28, c), box(0.32, 0.24, 0.1, tint(c, -0.08), 0, 0.08, 0.18), box(0.44, 0.1, 0.3, tint(c, 0.07), 0, 0.58, 0), box(0.52, 0.15, 0.17, PAL.sage, 0, 0.7, 0)); g.add(at(pack(PAL.teal), 1.35, 0, 0.05, -0.4), at(pack(PAL.mustard), -2.5, 0, -0.4, 0.5), beam([1.8, 0, -0.1], [1.95, 1.25, -0.5], 0.025, PAL.char), beam([1.95, 0, 0.05], [2.05, 1.25, -0.4], 0.025, PAL.char));
    g.add(...scatter(rng, 11, [-12, 12, -1.5, 4], h, (x, z) => Math.abs(x) > 4.6 && !(x > 4.8 && x < 7 && z < 1), () => rock(rng, range(rng, 0.35, 1), R, S.snow)), ...scatter(rng, 20, [-7, 8, -1.4, 3.4], h, (x, z) => Math.hypot(x, z + 0.7) > 1.5, () => (S.snow || rng() < 0.5 ? tuft(S.tuft, rng, 0.24) : flower(pick(rng, S.flower), rng))));
    for (const [x, z, H] of [[-7.4, -1.4, 3.6], [-9, -0.3, 4.6], [9.2, -0.5, 3.4]]) g.add(at(pine(ctx, rng, H), x, h(x, z) - 0.1, z));
    const [fk, bf] = flock(ctx, 3, 3, 3.9, -14, 3); g.add(fk);
    return finish(ctx, g, {
      marks: { main: mark(-0.4, -0.68, 0.1, 'sit'), others: [mark(0.5, -0.68, -0.15, 'sit'), mark(-2.1, 0.9, 0.7), mark(2.2, 0.9, -0.8), mark(3.9, 0.2, -0.9), mark(-4.4, 0.4, 0.8), mark(-3.2, 2.2, 1.5)] },
      lights: lit ? [{ x: -1, y: 2, z: 2.2, color: ctx.night ? 0x9fb8ff : 0xffa870, intensity: 6, distance: 9 }] : [],
      camera: { pos: [0.9, 2, 11.2], look: [0, 1.95, 0] },
      cameras: [{ name: 'EAGLE CAM', pos: [-5.4, 4.6, 5], look: [0.7, 0.7, -0.8], fov: 36 }, { name: 'BOULDER CAM', pos: [0.9, 0.9, 4.2], look: [-0.1, 1.1, -0.7], fov: 32 }],
    }, [bf, t => { sea.position.x = Math.sin(t * 0.05) * 2; flag.children.forEach((b, i) => { b.position.z = Math.sin(t * 4 - i * 1.1) * 0.07 * (i + 1); b.rotation.y = Math.cos(t * 4 - i * 1.1) * 0.22; }); }]);
  },

  lake(ctx) {
    const { rng } = ctx, S = seasonal(ctx), lit = ctx.night || ctx.dusk, n = noise(ctx.seed + 31);
    // shore wraps round from the left; the jetty runs out to the middle
    const edge = x => 1.6 - smooth(-3, -9, x) * 5.5 - smooth(5, 11, x) * 3.4 + n(x * 0.5) * 0.4;
    const h = (x, z) => { const d = z - edge(x), far = smooth(-23, -29, z); return Math.max(d > 0 ? smooth(0, 1.6, d) * 0.3 + smooth(1, 7, d) * (0.7 + n(x * 0.2, z * 0.2) * 0.5) : Math.max(-1.6, d * 0.7), -1.6 + far * 3.4) + n(x * 0.6, z * 0.6) * 0.04; };
    const w = water(ctx, { x0: -40, x1: 40, z0: -30, z1: 6, y: -0.02, cell: 1.5, amp: S.ice ? 0 : 0.045, color: S.ice ? 0xcfe0e8 : S.snow ? 0x7fa9bb : 0x3f8794, reflect: S.ice ? 0.25 : 0.5, fine: 12 });
    const g = group(ground(ctx, { z0: -36, h, col: (x, z, y) => (z < -16 ? S.ground2 : y < 0.14 ? 0xb7a17c : y > 0.6 ? S.ground2 : S.ground) }), w,
      ridges(ctx, [{ z: -90, h: 30, base: 0, color: 0x7590ab, fade: 0.55, freq: 0.035, peak: 1.7, snow: 0.5, step: 3 }, { z: -62, h: 13, color: S.far, fade: 0.42, freq: 0.05 }, { z: -42, h: 5, base: 0, color: S.pine, fade: 0.16, freq: 0.08, trees: 3, treeH: 2.6 }], 190));
    // jetty
    const J = group(); for (let i = 0; i < 17; i++) J.add(box(1.75, 0.06, 0.29, tint(PAL.oak, (hash(i, 1, 4) - 0.5) * 0.08), (hash(i, 2, 4) - 0.5) * 0.06, 0.3, 2.6 - i * 0.31)); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) J.add(cyl(0.07, 0.08, 1.9, PAL.walnut, s * 0.92, -1.2, 2.2 - i * 1.5, 6)); J.add(at(group(P.lamp({ h: 0.5, on: lit })), 0.92, 0.7, -2.3));
    g.add(at(J, 0, 0, 0)); const Y = 0.36;
    // tackle box as seat, rod, bucket
    g.add(at(group(box(0.62, 0.38, 0.44, PAL.teal), box(0.66, 0.08, 0.48, PAL.cream, 0, 0.38, 0)), -0.45, Y, -1.05, 0.2), at(group(box(0.56, 0.38, 0.42, PAL.oak), box(0.6, 0.08, 0.46, PAL.walnut, 0, 0.38, 0)), 0.5, Y, -1.1, -0.2), at(cyl(0.16, 0.12, 0.28, PAL.steel, 0, 0, 0, 8), -0.7, Y, -0.35), beam([-0.8, Y + 0.05, -1.4], [-2.5, 2.1, -2.5], 0.03, PAL.honey), beam([-2.5, 2.1, -2.5], [-3.2, 0, -3], 0.008, PAL.white));
    const bob = live(ball(0.08, PAL.coral, -3.2, 0, -3, 0)); g.add(bob);
    // rowing boat
    const hull = pick(rng, [PAL.coral, PAL.mint, PAL.butter]), boat = group(); for (const s of [-1, 1]) { boat.add(at(box(2, 0.4, 0.06, hull), 0, 0, s * 0.42), at(box(0.72, 0.4, 0.06, hull), 1.26, 0, s * 0.22, s * 0.62), at(box(0.06, 0.05, 0.12, PAL.char), 0.1, 0.4, s * 0.45)); boat.add(beam([-0.5, 0.3, s * 0.1], [0.75, 0.5, s * 1.15], 0.045, PAL.oak)); } boat.add(box(0.06, 0.4, 0.84, hull, -1, 0, 0), box(2.2, 0.05, 0.8, PAL.walnut, 0, 0.02, 0), box(0.28, 0.05, 0.8, PAL.oak, 0.3, 0.25, 0), box(0.28, 0.05, 0.8, PAL.oak, -0.55, 0.25, 0)); solid(boat); g.add(boat);
    // cabin on the left shore
    const cx = -7.5, cz = -1.7, cab = group(); for (let i = 0; i < 8; i++) cab.add(box(3.4, 0.27, 2.6, i % 2 ? PAL.walnut : tint(PAL.walnut, 0.05), 0, i * 0.28, 0)); cab.add(prism(4, 1.35, 3.3, S.snow ? 0xe9eff2 : PAL.brick, 0, 2.24, 0), box(0.45, 1.5, 0.45, PAL.stone, 1, 2.4, -0.4), box(0.8, 1.75, 0.07, PAL.teal, 0.2, 0, 1.32), box(0.9, 0.75, 0.05, PAL.cream, -0.95, 0.85, 1.32), box(0.74, 0.6, 0.05, lit ? PAL.glow : PAL.sky, -0.95, 0.92, 1.34, { glow: lit ? 1.2 : 0.1 }), box(3.8, 0.12, 1.1, PAL.oak, 0, -0.05, 1.8), box(0.7, 0.6, 0.05, lit ? PAL.glow : PAL.sky, 0, 0, 0, { glow: lit ? 1.2 : 0.1 })); const wn = cab.children[cab.children.length - 1]; wn.position.set(1.71, 0.95, 0); wn.rotation.y = Math.PI / 2;
    g.add(at(cab, cx, h(cx, cz) + 0.05, cz, 0.55)); const [smoke, sa] = puffs({ x: cx + 0.7, y: h(cx, cz) + 4, z: cz - 0.6, r: 0.24, rise: 2.4, color: ctx.night ? 0x7683a0 : PAL.white }); g.add(smoke);
    const land = (x, z) => z > edge(x) + 1.2 && Math.hypot((x - cx) / 1.4, z - cz) > 2.6 && Math.abs(x) > 1.5;
    g.add(at(pine(ctx, rng, 5.4), -10.6, h(-10.6, -0.6) - 0.05, -0.6), at(pine(ctx, rng, 7), -12.2, h(-12.2, -3) - 0.05, -3), at(pine(ctx, rng, 6.4), 8.9, h(8.9, 1.2) - 0.05, 1.2), at(pine(ctx, rng, 7.8), 11, h(11, -0.4) - 0.05, -0.4), at(leafTree(ctx, rng, 5, true), 6.7, h(6.7, 2.7) - 0.05, 2.7));
    g.add(...scatter(rng, 14, [-26, 26, -31, -27], h, () => true, () => pine(ctx, rng, range(rng, 4, 7))), ...scatter(rng, 9, [-9, 10, -3, 4], h, (x, z) => Math.abs(z - edge(x)) < 0.8 && Math.abs(x) > 1.4, () => rock(rng, range(rng, 0.25, 0.55), 0x8f948f, S.snow)), ...scatter(rng, 16, [-9, 9, 1, 5], h, land, () => tuft(S.tuft, rng)));
    for (let i = 0; i < 26; i++) { const x = (i < 13 ? -3.4 : 4.2) + rng() * 2.2 - 0.8, z = edge(x) + 0.1 - rng() * 0.8, H = range(rng, 0.7, 1.3); g.add(box(0.03, H, 0.03, S.tuft, x, -0.2, z), i % 2 ? cyl(0.05, 0.05, 0.22, PAL.walnut, x, H - 0.28, z, 5) : group()); }
    const [fk, bf] = flock(ctx, 4, 5, 4.2, -18, 3); if (!ctx.night) g.add(fk);
    return finish(ctx, g, {
      marks: { main: mark(-0.45, -1.05, 0.25, 'sit', Y), others: [mark(0.5, -1.1, -0.3, 'sit', Y), mark(-0.66, 1, 0.4, 'stand', Y), mark(-2.9, 2.6, 1.6, 'stand', h(-2.9, 2.6)), mark(3.6, 2.4, -1.9, 'stand', h(3.6, 2.4)), mark(-4.4, 1.8, 0.8, 'stand', h(-4.4, 1.8)), mark(1.9, -5.2, -0.2, 'stand', S.ice ? 0 : -1.07), mark(-2.2, -5.8, 0.25, 'stand', S.ice ? 0 : -1.07)] },
      lights: lit ? [{ x: 0.9, y: 1.7, z: -2, color: PAL.glow, intensity: 10, distance: 8 }, { x: cx + 1.4, y: 2, z: cz + 2.2, color: PAL.glow, intensity: 6, distance: 6 }] : [],
      camera: { pos: [2.6, 2.3, 10.6], look: [-0.7, 1.75, -1] },
      cameras: [{ name: 'BOBBER CAM', pos: [-3.4, 0.8, 0.5], look: [0, 1.15, -1.1], fov: 32 }, { name: 'BOAT CAM', pos: [4.8, 2.6, 2.2], look: [-0.5, 0.95, -1], fov: 34 }],
    }, [w.userData.tick, sa, bf, t => { bob.position.y = Math.sin(t * 1.8) * 0.04; boat.position.set(2.6, -0.1 + Math.sin(t * 1.1) * 0.03, -1.4); boat.rotation.set(Math.sin(t * 0.9) * 0.03, 0.35 + Math.sin(t * 0.3) * 0.06, 0); }]);
  },

  festival(ctx) {
    const { rng } = ctx, S = seasonal(ctx), lit = ctx.night || ctx.dusk, h = meadow(ctx, { r0: 7, r1: 16, amp: 0.8, rise: 1 }), acc = pick(rng, [[PAL.coral, PAL.butter, PAL.teal], [PAL.rose, PAL.mustard, PAL.lilac], [PAL.neon, PAL.butter, PAL.sky]]), zs = -6.2;
    const g = group(ground(ctx, { h, col: (x, z) => (Math.abs(x) < 1.8 + (z + 5) * 0.25 && z > -5 ? mix(S.ground, S.path, 0.55) : S.ground) }),
      ridges(ctx, [{ z: -60, h: 11, color: S.far, fade: 0.6, freq: 0.05 }, { z: -42, h: 6, color: S.far, fade: 0.34, freq: 0.07, trees: 2, treeH: 1.6 }]));
    // stage: deck, sunburst back wall, truss, speaker stacks
    const st = group(box(8.4, 0.9, 3.4, PAL.plum), box(8.6, 0.09, 3.5, PAL.walnut, 0, 0.9, 0), box(8, 3.6, 0.12, 0x352b45, 0, 0.95, -1.5));
    for (let i = 0; i < 11; i++) { const a = (i / 10) * Math.PI, c = Math.cos(a), sn = Math.sin(a); st.add(beam([c * 0.95, 1.3 + sn * 0.95, -1.4], [c * 3.1, 1.3 + sn * 2.6, -1.4], 0.26, acc[i % 3], { glow: lit ? 0.8 : 0 })); }
    const sun = cyl(0.82, 0.82, 0.12, PAL.butter, 0, 1.35, -1.36, 14, { glow: lit ? 1.1 : 0.3 }); sun.rotation.x = Math.PI / 2; sun.position.y = 1.55; st.add(sun);
    for (const s of [-1, 1]) { st.add(box(0.22, 5.1, 0.22, PAL.steel, s * 4.1, 0, 1.4), box(0.22, 5.1, 0.22, PAL.steel, s * 4.1, 0, -1.5), box(0.16, 0.16, 3, PAL.steel, s * 4.1, 4.95, 0)); for (let i = 0; i < 4; i++) st.add(box(0.8, 0.58, 0.6, PAL.ink, s * 4.85, 0.95 + i * 0.6 - 0.95, 1.2), at(cyl(0.2, 0.2, 0.03, PAL.char, 0, 0, 0, 9), 0, 0, 0)); }
    for (const z of [1.4, -1.5]) st.add(box(8.4, 0.2, 0.2, PAL.steel, 0, 4.95, z)); st.add(prism(9.4, 0.8, 4, acc[0], 0, 5.1, 0));
    for (let i = 0; i < 7; i++) st.add(box(0.26, 0.24, 0.24, PAL.ink, -3.3 + i * 1.1, 4.68, 1.45), box(0.18, 0.06, 0.18, acc[i % 3], -3.3 + i * 1.1, 4.63, 1.45, { glow: 1.2 }));
    // drums, amps, mic
    st.add(at(drumKit(acc[0]), 0, 0.95, -0.55), box(0.75, 0.7, 0.4, PAL.ink, -2.3, 0.95, -0.7), box(0.75, 0.7, 0.4, PAL.ink, 2.3, 0.95, -0.7), box(0.6, 0.5, 0.03, PAL.steel, -2.3, 1.05, -0.48), box(0.6, 0.5, 0.03, PAL.steel, 2.3, 1.05, -0.48), at(micStand(), 0, 0.99, 1.1));
    g.add(at(st, 0, 0, zs));
    // striped stalls and pennants
    const stall = (c, o) => { const t = group(box(2.5, 0.95, 1.1, PAL.oak, 0, 0, 0.2), box(2.6, 0.08, 1.25, PAL.cream, 0, 0.95, 0.2)); for (const x of [-1.25, 1.25]) for (const z of [-0.7, 0.75]) t.add(cyl(0.04, 0.04, 2.3, PAL.white, x, 0, z, 5)); for (let i = 0; i < 6; i++) { const b = box(0.46, 0.06, 1.9, i % 2 ? PAL.cream : c, -1.15 + i * 0.46, 2.35, 0.1); b.rotation.x = 0.28; t.add(b, box(0.46, 0.22, 0.03, i % 2 ? PAL.cream : c, -1.15 + i * 0.46, 1.86, 1.02)); } for (let i = 0; i < 6; i++) t.add(o === 0 ? ball(0.12, pick(rng, [PAL.coral, PAL.mustard, PAL.leaf]), -1 + i * 0.4, 1.13, 0.4, 0) : cyl(0.09, 0.07, 0.26, pick(rng, acc), -1 + i * 0.4, 1.03, 0.4, 6)); t.add(ball(0.09, PAL.glow, 0, 1.95, 0.4, 0, { glow: lit ? 1.4 : 0.5 })); return t; };
    g.add(at(stall(acc[0], 0), -7.2, 0, -2.6, 0.75), at(stall(acc[2], 1), 7.3, 0, -2.6, -0.75));
    for (const [x, z, c] of [[-5.4, -4.4, 0], [5.4, -4.4, 1], [-9.4, -0.4, 2], [9.6, -0.4, 0]]) { g.add(cyl(0.05, 0.06, 4.6, PAL.white, x, 0, z, 5)); const f = group(); for (let i = 0; i < 3; i++) f.add(box(0.36, 0.8 - i * 0.22, 0.02, acc[(c + i) % 3], 0.2 + i * 0.36, 3.7 + i * 0.08, 0)); g.add(at(f, x, 0, z, 0.2)); }
    g.add(bulbs([-9.4, 4.4, -0.4], [-5.4, 4.4, -4.4], 9, 0.4, acc, 0.07, lit ? 1.3 : 0.6), bulbs([-5.4, 4.4, -4.4], [5.4, 4.4, -4.4], 14, 0.5, acc, 0.07, lit ? 1.3 : 0.6), bulbs([5.4, 4.4, -4.4], [9.6, 4.4, -0.4], 9, 0.4, acc, 0.07, lit ? 1.3 : 0.6));
    const sp = []; for (let i = 0; i < 26; i++) { const x = range(rng, -4.6, 4.6), z = range(rng, -4, -2.5); sp.push([x, 0, z, Math.PI + (rng() - 0.5) * 0.8]); } g.add(crowd(rng, sp, { arms: 0.55 }));
    // tents on the hill, balloons
    for (let i = 0; i < 7; i++) { const x = (i < 4 ? -19 : 7) + i * 2.6 + rng(), z = -13 - rng() * 4; g.add(at(prism(1.8, 1.2, 2, pick(rng, [PAL.coral, PAL.teal, PAL.butter, PAL.lilac, PAL.sage])), x, h(x, z), z, Math.PI / 2 + rng() - 0.5)); }
    const bl = solid(group(...[0, 1, 2, 3, 4].map(i => group(ball(0.24, acc[i % 3], Math.sin(i * 2.2) * 0.3, 2.6 + (i % 3) * 0.3, Math.cos(i * 2.2) * 0.25), beam([0, 0.9, 0], [Math.sin(i * 2.2) * 0.3, 2.4 + (i % 3) * 0.3, Math.cos(i * 2.2) * 0.25], 0.012, PAL.cream))))); g.add(at(bl, 5.5, 0, -1.1));
    g.add(at(box(0.6, 0.5, 0.5, PAL.oak), 5.5, 0, -1.1, 0.3), at(box(1.5, 0.46, 0.45, PAL.sand), -3.9, 0, 0.1, 0.6), at(box(1.5, 0.46, 0.45, PAL.sand), 3.7, 0, 0.4, -0.7));
    const [bm, ba] = stageBeams([-3.3, -1.1, 1.1, 3.3].map((x, i) => [x, 4.65, zs + 1.45, acc[i % 3], 4.6]), { opacity: lit ? 0.22 : 0.07 }); g.add(bm);
    return finish(ctx, g, {
      marks: { main: mark(-0.4, 0.4, 0.35), others: [mark(0.6, 0.3, -0.45), mark(-1.7, -0.3, 0.7), mark(1.9, -0.2, -0.8), mark(-3.9, 0.1, 0.6, 'sit'), mark(3.7, 0.4, -0.7, 'sit'), mark(0, zs + 0.7, 0, 'stand', 0.99), mark(-1.7, zs + 0.5, 0.2, 'stand', 0.99), mark(1.7, zs + 0.5, -0.2, 'stand', 0.99), mark(-5.6, -0.9, 0.9), mark(5.6, 0.4, -1.6)] },
      lights: [{ x: 0, y: 3.6, z: zs + 1.6, color: acc[0], intensity: 18, distance: 10, always: lit }, { x: 0, y: 2.6, z: 2.4, color: PAL.glow, intensity: lit ? 9 : 0, distance: 8 }],
      camera: { pos: [0.6, 1.9, 12], look: [0, 2.15, -1] },
      cameras: [{ name: 'SPEAKER CAM', pos: [-3.4, 2.6, 4.6], look: [0.2, 1.4, -1], fov: 36 }, { name: 'BALLOON CAM', pos: [5, 2.5, 3.8], look: [-0.5, 1.1, -0.5], fov: 34 }],
    }, [ba, t => { bl.rotation.z = Math.sin(t * 0.8) * 0.05; }]);
  },

  zoo(ctx) {
    const { rng } = ctx, S = seasonal(ctx), lit = ctx.night || ctx.dusk, base = meadow(ctx, { r0: 6, r1: 14, amp: 0.8, rise: 1.6 }), h = (x, z) => (z < -2.4 ? base(x, z) : base(x, z) * 0.6), flip = rng() < 0.5 ? -1 : 1, E = 0x949aa3;
    const sav = S.snow ? 0xdcd5c4 : 0xd9b872, g = group(ground(ctx, { h, cell: 0.9, col: (x, z) => (z < -2.3 && z > -13 && Math.abs(x) < 10 ? (noise(3)(x * 0.5, z * 0.5) > 0.3 ? tint(sav, -0.04) : sav) : z > -2 && z < 2.6 ? S.path : S.ground) }),
      ridges(ctx, [{ z: -52, h: 10, color: S.far, fade: 0.65, freq: 0.05 }, { z: -36, h: 5, color: S.far, fade: 0.34, freq: 0.08, trees: 2, treeH: 1.5 }]));
    // fence
    for (let x = -10; x <= 10; x += 1.25) g.add(box(0.12, 1.0, 0.12, PAL.walnut, x, h(x, -2) - 0.05, -2)); for (const y of [0.42, 0.82]) g.add(box(20, 0.09, 0.07, PAL.oak, 0, y, -2));
    // elephant
    const el = group(box(2.1, 1.35, 1.25, E, 0, 1, 0), box(1.7, 0.3, 1.05, tint(E, 0.03), 0, 2.3, 0), box(0.95, 1.0, 0.95, tint(E, 0.02), 1.4, 1.55, 0), ...[[-0.72, 0.38], [-0.72, -0.38], [0.72, 0.38], [0.72, -0.38]].map(([x, z]) => cyl(0.23, 0.26, 1.1, tint(E, -0.05), x, 0, z, 7)), beam([-1.05, 2, 0], [-1.3, 1.1, 0], 0.07, E));
    for (const s of [-1, 1]) { const ear = box(0.12, 0.95, 0.85, tint(E, -0.04), 1.12, 1.5, s * 0.72); ear.rotation.y = s * 0.6; el.add(ear, beam([1.8, 1.7, s * 0.3], [2.3, 1.55, s * 0.36], 0.1, PAL.cream), ball(0.05, PAL.ink, 1.72, 2.2, s * 0.44, 0)); }
    const trunk = group(beam([0, 0, 0], [0.25, -0.65, 0], 0.27, E), beam([0.25, -0.6, 0], [0.32, -1.15, 0], 0.21, tint(E, 0.02)), beam([0.32, -1.1, 0], [0.6, -1.3, 0], 0.16, E)); trunk.position.set(1.85, 1.9, 0); solid(trunk); el.add(trunk);
    g.add(at(el, flip * -3.1, h(-3.1, -5.2), -5.2, flip > 0 ? -0.35 : Math.PI + 0.35));
    const calf = el.clone(true); g.add(at(calf, flip * -6.4, h(6.4, -4.4), -4.4, flip > 0 ? -0.2 : Math.PI + 0.2, 0.5));
    // giraffes
    const gir = () => { const Y = 0xe3b25c, B = 0xa8683a, n = group(box(1.25, 0.72, 0.6, Y, 0, 1.75, 0), beam([0.5, 2.2, 0], [1.15, 4.1, 0], 0.32, Y), box(0.62, 0.3, 0.3, Y, 1.35, 4.05, 0), box(0.2, 0.2, 0.26, PAL.cream, 1.68, 4.05, 0), beam([-0.6, 2.35, 0], [-0.85, 1.6, 0], 0.05, B), ...[[-0.5, 0.2], [-0.5, -0.2], [0.5, 0.2], [0.5, -0.2]].map(([x, z]) => box(0.14, 1.85, 0.14, Y, x, 0, z))); for (const s of [-1, 1]) n.add(cyl(0.025, 0.025, 0.24, B, 1.18, 4.33, s * 0.08, 4), ball(0.045, B, 1.18, 4.58, s * 0.08, 0), box(0.06, 0.07, 0.2, Y, 1.05, 4.28, s * 0.22)); for (let i = 0; i < 7; i++) n.add(box(0.22, 0.2, 0.02, B, -0.45 + (i % 4) * 0.3, 1.85 + (i > 3 ? 0.32 : 0), 0.305)); for (let i = 0; i < 4; i++) n.add(at(box(0.17, 0.2, 0.36, B), 0.62 + i * 0.14, 2.5 + i * 0.4, 0)); return n; };
    g.add(at(gir(), flip * 2.4, h(2.4, -6.2), -6.2, flip > 0 ? Math.PI - 0.35 : 0.35), at(gir(), flip * 5, h(5, -8), -8, flip > 0 ? Math.PI + 0.3 : -0.3, 0.8));
    // acacias
    const aca = H => { const t = group(beam([0, 0, 0], [0.25, H * 0.55, 0], 0.2, PAL.bark), beam([0.25, H * 0.5, 0], [-0.7, H * 0.85, 0], 0.11, PAL.bark), beam([0.25, H * 0.5, 0], [1.1, H * 0.85, 0.1], 0.11, PAL.bark)); for (const [x, y, r] of [[-0.8, 0.88, 1.15], [1.1, 0.9, 1.25], [0.1, 1, 1.3]]) { const b = ball(1, S.snow ? 0xd9dfd8 : pick(rng, [PAL.moss, PAL.leaf]), x, H * y, 0, 1); b.scale.set(r, 0.3, r * 0.8); t.add(b); } return t; };
    g.add(at(aca(4.4), flip * 7.6, h(7.6, -5.4), -5.4), at(aca(3.7), flip * 0.9, h(0.4, -11.5), -11.5));
    // flamingo pool, front corner
    const pool = group(cyl(1.55, 1.65, 0.16, PAL.stone, 0, 0, 0, 11), cyl(1.38, 1.38, 0.03, 0x7ab8c4, 0, 0.15, 0, 11)); for (const [x, z, a] of [[-0.5, 0.2, 0.3], [0.35, -0.3, 2.6], [0.6, 0.5, 0.9]]) pool.add(at(group(cyl(0.018, 0.018, 0.6, PAL.rose, 0.02, 0, 0, 4), at(ball(0.2, 0xf09aa6, 0, 0.72, 0, 0)), beam([0.13, 0.78, 0], [0.26, 1.08, 0], 0.05, 0xf09aa6), beam([0.26, 1.06, 0], [0.16, 1.27, 0], 0.05, 0xf09aa6), ball(0.075, 0xf09aa6, 0.17, 1.29, 0, 0), beam([0.2, 1.29, 0], [0.34, 1.2, 0], 0.04, PAL.ink)), x, 0.16, z, a)); g.add(at(pool, -5.1, 0, -0.45, 0, 0.8));
    // entrance arch
    const ar = group(...[-1, 1].map(s => box(0.42, 3, 0.42, PAL.clay, s * 1.75, 0, 0)), box(4.3, 0.95, 0.3, PAL.pine, 0, 2.95, 0), at(sign('ZOO', 0.14, PAL.butter, { glow: lit ? 1 : 0 }, 0.08), 0, 3.08, 0.18), ...[-1, 1].map(s => ball(0.26, PAL.butter, s * 1.75, 4.05, 0))); g.add(at(ar, 5.0, 0, -2.4, -0.2));
    // info board, bench, ice-cream cart, bin, map
    const cart = group(box(1.2, 0.75, 0.7, PAL.mint, 0, 0.3, 0), box(1.26, 0.07, 0.76, PAL.white, 0, 1.05, 0), cyl(0.03, 0.03, 1.4, PAL.white, 0, 1, 0, 5), cone(0.95, 0.42, PAL.coral, 0, 2.2, 0, 8), cone(0.13, 0.36, PAL.sand, 0.4, 1.1, 0.1, 6), ball(0.13, PAL.rose, 0.4, 1.5, 0.1)); for (const s of [-1, 1]) { const w = cyl(0.27, 0.27, 0.08, PAL.char, s * 0.38, 0.27, 0.4, 10); w.rotation.x = Math.PI / 2; cart.add(w); } g.add(at(cart, 5.6, 0, -0.9, -0.3));
    g.add(at(P.bench({ w: 1.9 }), -2.4, 0, 0.1, 0.3));
    if (lit) g.add(bulbs([-9, 3, -1.8], [3.4, 3.1, -2], 14, 0.4, [PAL.glow], 0.07, 1.3)), g.add(cyl(0.05, 0.05, 3, PAL.char, -9, 0, -1.8, 5));
    g.add(...scatter(rng, 11, [-20, 20, -20, -11], h, () => true, () => leafTree(ctx, rng, range(rng, 4, 5.5))), ...scatter(rng, 7, [-11, 11, -9.5, -2.8], h, (x, z) => Math.abs(x) > 5.6 || z < -8.4, () => rock(rng, range(rng, 0.3, 0.7), 0xb79a78, S.snow)), ...scatter(rng, 14, [-9, 9, -9, -2.6], h, () => true, () => tuft(0xb89a52, rng, 0.4)), ...scatter(rng, 6, [-11, 11, 2.8, 5], h, (x) => Math.abs(x) > 4, () => shrub(ctx, rng, 0.4)));
    return finish(ctx, g, {
      marks: { main: mark(-0.4, 0.2, 0.2), others: [mark(0.6, 0, -0.35), mark(-2.75, 0.22, 0.3, 'sit'), mark(-2.0, 0, 0.3, 'sit'), mark(2.4, 0.7, -0.7), mark(-1.3, -1.2, Math.PI - 0.3), mark(4.0, 0.5, -0.8), mark(-3.3, 2.1, 0.9)] },
      lights: lit ? [{ x: 0, y: 3, z: 0.6, color: PAL.glow, intensity: 13, distance: 10 }, { x: 5.4, y: 2.8, z: 0, color: PAL.glow, intensity: 6, distance: 7 }] : [],
      camera: { pos: [-0.8, 1.9, 11.6], look: [0, 2, 0] },
      cameras: [{ name: 'FENCE CAM', pos: [-1.2, 1, 5], look: [0.1, 1.25, -0.2], fov: 34 }, { name: 'GIRAFFE CAM', pos: [flip * 3.2, 4.6, 5], look: [-0.2, 0.7, -0.2], fov: 34 }],
    }, [t => { trunk.rotation.z = Math.sin(t * 0.9) * 0.14; }]);
  },

  garden_center(ctx) {
    const { rng } = ctx, S = seasonal(ctx), lit = ctx.night || ctx.dusk, g = group(slab(13, 7.5, 0xbfae92, 0, 0, 0.2), slab(2.2, 7.5, 0xd2c3a6, -0.3, 0.012, 0.2), slab(60, 40, S.ground, 0, -0.03, -14)), W = 6, D = -3.4, FR = PAL.white;
    g.add(ridges(ctx, [{ z: -46, h: 10, color: S.far, fade: 0.6, freq: 0.05 }, { z: -34, h: 5.5, color: S.far, fade: 0.32, freq: 0.08, trees: 2 }]));
    for (let i = 0; i < 6; i++) g.add(at(leafTree(ctx, rng, range(rng, 4, 5.5)), -11 + i * 4.4, 0, -10 - rng() * 3));
    // glasshouse ribs
    for (let z = D; z <= 2.7; z += 2) { for (const s of [-1, 1]) g.add(box(0.1, 2.7, 0.1, FR, s * W, 0, z), beam([s * W, 2.7, z], [0, 4.6, z], 0.1, FR)); if (z < 0) g.add(box(W * 2, 0.06, 0.06, FR, 0, 2.7, z)); }
    for (const [x, y] of [[-W, 2.7], [W, 2.7], [0, 4.6], [-W / 2, 3.65], [W / 2, 3.65]]) g.add(box(0.08, 0.08, 6.2, FR, x, y, -0.35)); for (let x = -W + 1.5; x < W; x += 1.5) g.add(box(0.06, 2.7 + (1 - Math.abs(x) / W) * 1.9, 0.06, FR, x, 0, D)); g.add(box(W * 2, 0.55, 0.12, PAL.brick, 0, 0, D), box(W * 2, 0.06, 0.08, FR, 0, 1.6, D));
    const gc = ctx.night ? 0x7a92c0 : 0xdff1f0; g.add(box(W * 2, 2.1, 0.02, gc, 0, 0.55, D, { opacity: 0.16 }), box(0.02, 2.7, 6, gc, -W, 0, -0.4, { opacity: 0.16 }), box(0.02, 2.7, 6, gc, W, 0, -0.4, { opacity: 0.16 }));
    // staging: tiers of pots in colour blocks
    const cols = [[PAL.coral, PAL.peach], [PAL.butter, PAL.mustard], [PAL.rose, 0xf0b3bf], [PAL.lilac, PAL.plum], [PAL.white, PAL.mint]].sort(() => rng() - 0.5);
    const pot = (c, k) => { const p = group(cyl(0.12, 0.085, 0.17, k ? PAL.clay : tint(PAL.clay, -0.05), 0, 0, 0, 6), ball(0.15, PAL.leaf, 0, 0.24, 0, 0)); for (let i = 0; i < 3; i++) p.add(ball(0.062, pick(rng, c), Math.cos(i * 2.1 + k) * 0.1, 0.36, Math.sin(i * 2.1 + k) * 0.1, 0)); return p; };
    const bench = (n, c) => { const b = group(); for (let r = 0; r < 3; r++) { const y = 0.5 + (2 - r) * 0.32, z = -0.42 + r * 0.42; b.add(box(2.5, 0.06, 0.4, PAL.oak, 0, y, z)); for (const s of [-1, 0, 1]) b.add(box(0.07, y, 0.07, PAL.walnut, s * 1.15, 0, z)); for (let i = 0; i < n; i++) b.add(at(pot(c[r % c.length], i % 2), -1.05 + i * (2.1 / (n - 1)), y + 0.06, z, rng() * 6)); } return b; };
    g.add(at(bench(6, [cols[0], cols[1], cols[0]]), -4.1, 0, -2.1, 0.12), at(bench(6, [cols[2], cols[3], cols[4]]), 2.2, 0, -2.4, 0), at(bench(5, [cols[1], cols[4], cols[2]]), 5, 0, -0.6, -1.25));
    // hanging baskets, citrus trees, trolley, sacks, watering cans, sign
    for (const [i, x] of [-4.4, -2.2, 0, 2.2, 4.4].entries()) { const y = 2.35 - (i % 2) * 0.12; g.add(cyl(0.012, 0.012, 3.4 - y + (1 - Math.abs(x) / W) * 1.2, PAL.char, x, y, -1.3, 3), cyl(0.24, 0.13, 0.17, PAL.walnut, x, y - 0.12, -1.3, 7)); for (let k = 0; k < 6; k++) g.add(ball(0.13, k % 2 ? PAL.leaf : pick(rng, cols[i]), x + Math.cos(k) * 0.2, y + 0.02 - (k % 3) * 0.12, -1.3 + Math.sin(k) * 0.2, 0)); }
    const topi = (x, z, b) => at(group(box(0.42, 0.38, 0.42, PAL.teal), cyl(0.03, 0.03, 0.9, PAL.bark, 0, 0.35, 0, 5), ball(0.38, PAL.leaf, 0, 1.45, 0, 1), ...(b ? [0, 1, 2, 3, 4].map(i => ball(0.07, PAL.mustard, Math.cos(i * 1.3) * 0.34, 1.35 + (i % 3) * 0.14, Math.sin(i * 1.3) * 0.34 + 0.05, 0)) : [])), x, 0, z); g.add(topi(-2.2, -2.7, 1), topi(0.2, -2.8, 0), topi(-5.4, 0.3, 1));
    const cart = group(box(1.1, 0.07, 0.65, PAL.steel, 0, 0.3, 0), beam([-0.55, 0.3, 0.28], [-0.75, 1.05, 0.28], 0.04, PAL.coral), beam([-0.55, 0.3, -0.28], [-0.75, 1.05, -0.28], 0.04, PAL.coral), box(0.05, 0.05, 0.62, PAL.coral, -0.75, 1.03, 0), at(pot(cols[0], 1), -0.2, 0.37, 0.1, 0, 1.4), at(pot(cols[3], 0), 0.25, 0.37, -0.05, 0, 1.4), ...[-0.4, 0.4].map(x => ball(0.1, PAL.char, x, 0.12, 0.25, 0))); g.add(at(cart, 1.7, 0, 0.6, 0.35));
    for (let i = 0; i < 4; i++) g.add(at(box(0.75, 0.17, 0.5, i % 2 ? PAL.sage : PAL.honey), -5.1, i * 0.17, 1.3, rng() * 0.25)); g.add(at(group(cyl(0.16, 0.19, 0.3, PAL.teal, 0, 0, 0, 8), beam([0.15, 0.08, 0], [0.42, 0.34, 0], 0.05, PAL.teal), beam([-0.17, 0.05, 0], [-0.17, 0.36, 0], 0.03, PAL.teal)), -4.4, 0, 1.35, 0.4));
    g.add(at(group(box(3.1, 0.75, 0.08, PAL.pine), at(sign('GARDEN', 0.105, PAL.cream, { glow: 0.8 }), 0, 0.115, 0.06)), 0, 2.95, -0.9)); if (lit) for (const z of [-2.8]) g.add(bulbs([-W, 2.75, z], [W, 2.75, z], 14, 0.12, [PAL.glow], 0.06, 1.3));
    return finish(ctx, g, { indoor: true,
      marks: { main: mark(-0.7, 0.1, 0.25), others: [mark(0.4, -0.1, -0.4), mark(-3.4, -0.4, 0.5), mark(3.2, -0.6, -0.4), mark(-2.4, 1, 0.9), mark(3.2, 1.2, -1), mark(-0.8, -1.7, 0.2)] },
      lights: [{ x: -1.6, y: 2.5, z: 1.4, color: PAL.glow, intensity: 16, distance: 8 }, { x: 3, y: 2.5, z: 0.6, color: PAL.glow, intensity: 12, distance: 7 }],
      camera: { pos: [-1, 2, 10.4], look: [0, 1.65, 0] },
      cameras: [{ name: 'HANGING BASKET CAM', pos: [-4, 2.9, 3.4], look: [0.1, 0.9, -0.4], fov: 38 }, { name: 'TROLLEY CAM', pos: [3.1, 0.8, 3.4], look: [-0.8, 1.05, -0.3], fov: 34 }],
    });
  },

  'show/control_room'(ctx) {
    const { rng } = ctx, lit = ctx.night || ctx.dusk, WL = 0x2c3048, FL = 0x252839, H = 5.2, Zb = -3, R = 1.5, cy = 2.35, g = group(slab(12.2, 6.6, FL, 0, 0, 0), box(12.4, 0.3, 6.6, 0x1b1d2a, 0, -0.36, 0));
    // back wall with a real round hole
    const sh = new THREE.Shape(); sh.moveTo(-6, 0); sh.lineTo(6, 0); sh.lineTo(6, H); sh.lineTo(-6, H); const hole = new THREE.Path(); hole.absarc(0, cy, R, 0, Math.PI * 2, true); sh.holes.push(hole);
    const wg = new THREE.ExtrudeGeometry(sh, { depth: 0.25, bevelEnabled: false, curveSegments: 14 }), wm = new THREE.Mesh(wg, mat(WL)); wm.position.z = Zb - 0.25; wm.receiveShadow = true; g.add(wm);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, b = ((i + 1) / 24) * Math.PI * 2; g.add(beam([Math.cos(a) * (R + 0.08), cy + Math.sin(a) * (R + 0.08), Zb + 0.05], [Math.cos(b) * (R + 0.08), cy + Math.sin(b) * (R + 0.08), Zb + 0.05], 0.2, i % 6 ? PAL.steel : PAL.mustard)); }
    g.add(box(0.05, R * 2, 0.05, PAL.steel, 0, cy - R, Zb - 0.12), box(R * 2, 0.05, 0.05, PAL.steel, 0, cy, Zb - 0.12));
    for (const s of [-1, 1]) g.add(box(0.2, H, 6.6, tint(WL, -0.02), s * 6.1, 0, 0));
    // the town, seen from high up inside the moon
    const T = group(), day = !ctx.night, gc = ctx.night ? 0x4a7070 : 0x86a860; T.add(cyl(7, 7, 0.1, gc, 0, -0.1, 0, 20), slab(14, 0.24, ctx.night ? 0x6a7090 : PAL.sand, 0, 0.03, 0.3), slab(0.24, 12, ctx.night ? 0x6a7090 : PAL.sand, 0.7, 0.035, 0));
    for (let i = 0; i < 56; i++) { const x = range(rng, -2.8, 2.8), z = range(rng, -4, 3); if (Math.abs(z - 0.3) < 0.34 || Math.abs(x - 0.7) < 0.34) { T.add(ball(0.07, PAL.glow, x, 0.12, z, 0, { glow: 1.2 })); continue; } if (rng() < 0.62) { const w = range(rng, 0.3, 0.44), hh = range(rng, 0.2, 0.34); T.add(at(group(box(w, hh, 0.3, pick(rng, [PAL.cream, PAL.peach, PAL.mint, PAL.rose])), prism(w + 0.06, 0.17, 0.36, pick(rng, [PAL.brick, PAL.denim, PAL.plum]), 0, hh, 0), box(0.09, 0.1, 0.02, PAL.glow, -0.07, 0.09, 0.16, { glow: 1.2 }), box(0.09, 0.1, 0.02, PAL.glow, 0.08, 0.09, 0.16, { glow: 1.2 })), x, 0, z)); } else T.add(cone(0.14, 0.42, pick(rng, [PAL.pine, PAL.leaf]), x, 0, z, 5)); }
    T.children.forEach(o => { const { x, z } = o.position, c = Math.cos(0.55), q = Math.sin(0.55); o.position.x = x * c + z * q; o.position.z = z * c - x * q; o.rotation.y += 0.55; }); T.rotation.x = 0.5; T.position.set(0, 0.4, -6.4); g.add(T, box(18, 12, 0.05, ctx.skyColor, 0, -2, -13, { basic: true }), box(18, 1.2, 0.05, mix(ctx.skyColor, ctx.night ? 0x5a6fae : 0xfff0d0, 0.5), 0, 3.3, -12.9, { basic: true }));
    // monitor walls: each tile is a tiny scene
    const flick = [], pic = (w, hh) => {
      const p = group(box(w, hh, 0.12, 0x14161f, 0, 0, 0)), k = rng(), iw = w - 0.09, ih = hh - 0.09, B = { basic: true }, z = 0.065;
      if (k < 0.07) { [0xe8e4d4, 0xe0c04a, 0x58b9b9, 0x5faa5a, 0xb85a9a, 0xc0503f, 0x3e58a8].forEach((c, i) => p.add(box(iw / 7, ih, 0.01, c, (-3 + i) * (iw / 7), 0.045, z, B))); return p; }
      const [sky, gr] = pick(rng, [[0x9cc9dd, 0x86a860], [0xf0b48c, 0x9c7a55], [0x3d4f7c, 0x3c6350], [0xf2e3c6, 0xb08357], [0xd9929a, 0x6d4a5e], [0xb9d8c2, 0x6f8b57], [0xf3d58a, 0xc97b5a], [0x7ec0c8, 0xdcc09a]]);
      p.add(box(iw, ih, 0.01, sky, 0, 0.045, z, B), box(iw, ih * range(rng, 0.25, 0.42), 0.01, gr, 0, 0.045, z + 0.006, B));
      if (k < 0.4) { p.add(box(iw * 0.26, ih * 0.34, 0.01, 0xf7efdc, iw * 0.2, 0.045 + ih * 0.22, z + 0.01, B), prism(iw * 0.34, ih * 0.2, 0.01, 0xa8553f, iw * 0.2, 0.045 + ih * 0.56, z + 0.01, B)); }
      else if (k < 0.65) p.add(cone(iw * 0.1, ih * 0.5, 0x3c6350, iw * 0.24, 0.045 + ih * 0.25, z + 0.01, 3, B)); else p.add(ball(ih * 0.13, 0xfff0c0, iw * 0.26, 0.045 + ih * 0.75, z, 0, B));
      const px = range(rng, -0.28, 0.02) * iw, ph = ih * range(rng, 0.3, 0.62); p.add(box(ph * 0.3, ph * 0.7, 0.01, pick(rng, [0xe07a5f, 0x4d6d92, 0xd9a441, 0x4f8f8f]), px, 0.045 + ih * 0.06, z + 0.016, B), ball(ph * 0.17, 0xe8b993, px, 0.045 + ih * 0.06 + ph * 0.84, z + 0.02, 0, B));
      if (rng() < 0.25) p.add(box(0.05, 0.05, 0.01, 0xff4d4d, -iw * 0.43, hh - 0.13, z + 0.02, B)); return p;
    };
    for (const s of [-1, 1]) for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const big = r === 1 && c === 1; if ((r === 1 || r === 2) && (c === 1 || c === 2) && !big) continue; const w = 0.9, hh = 0.62, x = s * (2.28 + c * 0.97), y = 1.02 + r * 0.7; const m = big ? pic(w * 2 + 0.07, hh * 2 + 0.08) : pic(w, hh); g.add(at(m, big ? s * (2.28 + 1.5 * 0.97) : x, y, Zb + 0.1)); if (!big && rng() < 0.16) { const f = box(w - 0.09, hh - 0.09, 0.01, 0xffffff, x, y + 0.045, Zb + 0.2, { basic: true, opacity: 0.2 }); live(f); flick.push(f); g.add(f); } }
    // dais and mission desks
    g.add(cyl(1.9, 2.05, 0.16, 0x363b58, 0, 0, -1.6, 14), cyl(1.92, 1.92, 0.03, 0x4a5078, 0, 0.14, -1.6, 14));
    const desk = () => { const d = group(box(2.3, 0.7, 0.62, 0x3a3f5e), box(2.4, 0.06, 0.8, PAL.steel, 0, 0.7, 0.02)), t = box(2.2, 0.05, 0.34, 0x4c5277, 0, 0.78, -0.2); t.rotation.x = 0.4; d.add(t); for (let i = 0; i < 9; i++) d.add(box(0.07, 0.04, 0.07, pick(rng, [PAL.coral, PAL.butter, PAL.mint, PAL.screen]), -0.95 + i * 0.235, 0.84, -0.16, { glow: 1 }), box(0.07, 0.03, 0.05, pick(rng, [PAL.coral, PAL.butter, PAL.mint]), -0.95 + i * 0.235, 0.76, 0.12, { glow: 0.7 })); d.add(at(P.mug(PAL.coral), 0.98, 0.76, 0.2)); for (const x of [-0.6, 0.55]) d.add(at(group(box(0.62, 0.42, 0.05, 0x14161f), box(0.55, 0.35, 0.02, PAL.screen, 0, 0.035, 0.03, { glow: 0.8 }), box(0.55, 0.12, 0.02, PAL.teal, 0, 0.035, 0.035, { glow: 0.6 })), x, 0.92, -0.42)); return d; };
    const seat = () => group(box(0.5, 0.07, 0.5, PAL.coral, 0, 0.39, 0), box(0.48, 0.55, 0.07, PAL.coral, 0, 0.52, -0.25), cyl(0.04, 0.04, 0.35, PAL.steel, 0, 0.05, 0, 5), cyl(0.26, 0.28, 0.05, PAL.char, 0, 0, 0, 6));
    // desks sit at the sides; operators look across them towards their screens
    for (const s of [-1, 1]) g.add(at(desk(), s * 3.7, 0, -1, -s * 0.62), at(seat(), s * 3.2, 0, -0.25, Math.PI - s * 0.62), at(desk(), s * 4.9, 0, 1.15, -s * 1.12), at(seat(), s * 4.1, 0, 1.55, Math.PI - s * 1.12));
    // ON AIR, clocks, camera on a tripod, cables, headset hook
    g.add(at(group(box(1.75, 0.42, 0.1, 0x14161f), at(sign('ON AIR', 0.055, 0xff6a5a, { glow: 1.3 }), 0, 0.075, 0.06)), 0, 3.92 - 0.02, Zb + 0.08));
    const cam = group(box(0.34, 0.3, 0.62, PAL.ink, 0, 1.35, 0), cyl(0.12, 0.14, 0.22, PAL.char, 0, 1.4, 0, 8), box(0.05, 0.05, 0.05, 0xff5a4a, 0.1, 1.66, 0.25, { glow: 1.3 }), ...[0, 1, 2].map(i => beam([0, 1.35, 0], [Math.cos(i * 2.1) * 0.45, 0, Math.sin(i * 2.1) * 0.45], 0.04, PAL.steel))); cam.children[1].rotation.x = Math.PI / 2; cam.children[1].position.set(0, 1.5, 0.3); g.add(at(cam, -1.95, 0, 1.3, 0.9));
    for (const s of [-1, 1]) g.add(beam([s * 6, 4.6, 2.4], [s * 6, 4.6, -2.9], 0.12, PAL.steel), box(0.04, 0.05, 5, s < 0 ? PAL.teal : PAL.coral, s * 5.98, 0.5, -0.2, { glow: 0.9 }));
    return finish(ctx, g, { indoor: true,
      marks: { main: mark(0.3, -0.9, -0.1, 'stand', 0.17), others: [mark(-0.85, -0.85, 0.5, 'stand', 0.17), mark(-3.2, -0.25, Math.PI + 0.62, 'sit'), mark(3.2, -0.25, Math.PI - 0.62, 'sit'), mark(-4.1, 1.55, Math.PI + 1.12, 'sit'), mark(4.1, 1.55, Math.PI - 1.12, 'sit'), mark(1.7, 0.9, -0.9), mark(-1.2, 1.5, 2.6)] },
      lights: [{ x: 0, y: 2.6, z: 0.9, color: day && !lit ? 0xbfe3ff : 0x9fb6ff, intensity: 16, distance: 8, always: true }, { x: -3.6, y: 2, z: -1.2, color: PAL.screen, intensity: 11, distance: 5, always: true }, { x: 3.6, y: 2, z: -1.2, color: 0xffb98a, intensity: 11, distance: 5, always: true }],
      camera: { pos: [0.5, 2.1, 10.6], look: [0, 1.95, 0] },
      cameras: [{ name: 'MOON CAM', pos: [2.7, 3.3, 2.6], look: [-0.4, 1.2, -1.5], fov: 40 }, { name: 'DESK CAM', pos: [2.7, 1.4, 4], look: [0.1, 1.4, -1], fov: 34 }],
    }, [t => flick.forEach((f, i) => { f.visible = Math.sin(t * (1.3 + i * 0.4) + i * 2) > 0.2; })]);
  },

  'show/edge'(ctx) {
    const { rng } = ctx, Zw = -6, Y = 2.6, dx = -1.9, sky = ctx.night ? 0x3d5288 : ctx.dusk ? 0xf0ad8c : 0x8ec6e0, top = ctx.night ? 0x1c2850 : ctx.dusk ? 0x8d86b0 : 0x4f97c8, low = ctx.night ? 0x7480b2 : ctx.dusk ? 0xfbdcae : 0xe6ecdc;
    // the painted wall: panels, each a hair off its neighbours
    const F = new Facets(), pw = 2.4, ph = 2.1; for (let r = 0; r < 9; r++) for (let c = -16; c < 16; c++) {
      const y0 = -0.4 + r * ph, x0 = c * pw + (r % 2) * pw * 0.5, a = 0.02, j = 0.985 + hash(c, r, ctx.seed) * 0.035, col = y => mix(mix(low, sky, smooth(-0.6, 5, y)), top, smooth(4, 17, y));
      const p = [[x0 + a, y0 + a, Zw], [x0 + pw - a, y0 + a, Zw], [x0 + pw - a, y0 + ph - a, Zw], [x0 + a, y0 + ph - a, Zw]], cutsDoor = x0 < dx + 0.62 && x0 + pw > dx - 0.62 && y0 < Y + 2.2 && y0 + ph > Y; if (cutsDoor) { // panel(s) round the doorway
        const L = dx - 0.6, Rr = dx + 0.6, T = Y + 2.15, bit = (xa, xb, ya, yb) => { if (xb - xa > 0.01 && yb - ya > 0.01) F.quad([xa, ya, Zw], [xb, ya, Zw], [xb, yb, Zw], [xa, yb, Zw], col((ya + yb) / 2 ), j); };
        const X0 = p[0][0], X1 = p[1][0], Y0 = p[0][1], Y1 = p[2][1]; bit(X0, Math.min(X1, L), Y0, Y1); bit(Math.max(X0, Rr), X1, Y0, Y1); bit(Math.max(X0, L), Math.min(X1, Rr), Math.max(Y0, T), Y1); bit(Math.max(X0, L), Math.min(X1, Rr), Y0, Math.min(Y1, Y)); continue; }
      F.quad(p[0], p[1], p[2], p[3], col(y0 + ph / 2), j);
    }
    const g = group(F.mesh({ basic: true, fog: false, shadow: false }));
    // characters throw a shadow on the sky: that is the whole idea of this set
    const shade = live(new THREE.Mesh(new THREE.PlaneGeometry(40, 18), new THREE.ShadowMaterial({ opacity: 0.3, color: 0x1d2a4a }))); shade.position.set(dx + 0.6 + 20, 8.6, Zw + 0.09); shade.receiveShadow = true; const shadeL = live(shade.clone()); shadeL.position.x = dx - 0.6 - 20; g.add(shade, shadeL);
    // the seam backing must not cover the doorway: split it in three
    const seam = mix(mix(sky, top, 0.6), 0x2d3b55, 0.18), sb = (xa, xb, ya, yb) => box(xb - xa, yb - ya, 0.03, seam, (xa + xb) / 2, ya, Zw - 0.05); g.add(sb(-45, dx - 0.6, -1, 20), sb(dx + 0.6, 45, -1, 20), sb(dx - 0.6, dx + 0.6, Y + 2.15, 20), sb(dx - 0.6, dx + 0.6, -1, Y));
    // the dark behind the door
    g.add(box(1.2, 2.15, 0.05, 0x0b0c12, dx, Y, Zw - 1.3, { basic: true }), box(0.05, 2.15, 1.3, 0x12141d, dx - 0.62, Y, Zw - 0.7, { basic: true }), box(0.05, 2.15, 1.3, 0x0e1018, dx + 0.62, Y, Zw - 0.7, { basic: true }), box(1.3, 0.05, 1.3, 0x181b26, dx, Y - 0.05, Zw - 0.7, { basic: true }), box(1.3, 0.05, 1.3, 0x0b0c12, dx, Y + 2.15, Zw - 0.7, { basic: true }));
    const leafD = box(1.12, 2.1, 0.06, mix(sky, low, 0.35)); g.add(at(group(at(leafD, -0.56, 0, 0), ball(0.05, PAL.steel, -1, 1, 0.07, 0)), dx - 0.6, Y, Zw + 0.05, 0.75));
    const fr = mix(sky, 0x2d3b55, 0.3); g.add(box(0.08, 2.23, 0.08, fr, dx - 0.64, Y, Zw + 0.03), box(0.08, 2.23, 0.08, fr, dx + 0.64, Y, Zw + 0.03), box(1.36, 0.08, 0.08, fr, dx, Y + 2.15, Zw + 0.03), at(group(box(0.86, 0.3, 0.06, 0x3c6350), at(sign('EXIT', 0.036, PAL.white, { glow: 1.2 }, 0.02), 0, 0.06, 0.04)), dx, Y + 2.36, Zw + 0.05));
    // painted clouds, flat on the wall, and their soft undersides
    const cc = ctx.night ? 0x7d8cba : ctx.dusk ? 0xfde0c4 : 0xfbf7ee; [[-9.5, 5.6, 1.5], [4.6, 6.3, 1.75], [10.8, 3.8, 1.1], [-5.6, 9.2, 1.1], [15, 7.6, 1.6], [-16, 7.4, 1.7], [1, 10, 1.2]].forEach(([x, y, s], i) => { x += (rng() - 0.5) * 1.4; y += (rng() - 0.5) * 0.5; [[0, 0, 1.25], [1.25, -0.22, 0.85], [-1.3, -0.2, 0.9], [0.5, 0.5, 0.85], [-0.6, 0.42, 0.75], [2.1, -0.4, 0.5], [-2.15, -0.38, 0.55]].forEach(([a, b, r], k) => { const m = cyl(1, 1, 1, tint(cc, (k % 3) * -0.012), 0, 0, 0, 9, { basic: true }); m.scale.set(r * s, 0.012, r * s * 0.62); m.rotation.x = Math.PI / 2; m.position.set(x + a * s, y + b * s, Zw + 0.012 + k * 0.004 + i * 0.0005); g.add(m); }); });
    // walkway and stair
    const con = ctx.night ? 0xaab4cf : 0xeee9dc, walk = 1.5; g.add(box(13, 0.7, walk, con, 9.9, -0.45, Zw + walk / 2)); const n = 13, sx = 3.4, run = 0.3; for (let i = 0; i < n; i++) g.add(box(run + 0.01, (Y - 0.25) * ((i + 1) / n) + 0.65, 1.2, i % 2 ? con : tint(con, -0.025), sx - (i + 0.5) * run, -0.4, Zw + 0.6));
    const lx = sx - n * run, lw = 2.9; g.add(box(lw, Y + 0.4, 1.35, tint(con, -0.015), lx - lw / 2, -0.4, Zw + 0.675), box(lw + 0.1, 0.09, 1.45, con, lx - lw / 2, Y - 0.09, Zw + 0.7));
    const rail = tint(con, -0.12); for (let i = 0; i <= 4; i++) { const x = sx - (i / 4) * n * run, y = 0.25 + (Y - 0.25) * (i / 4); g.add(box(0.045, 0.95, 0.045, rail, x, y, Zw + 1.16)); } g.add(beam([sx, 1.18, Zw + 1.16], [lx, Y + 0.93, Zw + 1.16], 0.05, rail)); g.add(box(0.045, 0.95, 0.045, rail, lx - lw + 0.05, Y, Zw + 1.3), box(0.045, 0.045, 1.25, rail, lx - lw + 0.05, Y + 0.93, Zw + 0.68));
    // calm sea, foam where it meets the wall, the little boat that got this far
    const w = water(ctx, { x0: -36, x1: 36, z0: Zw - 0.05, z1: 13, y: 0, cell: 1.25, amp: 0.05, color: ctx.night ? 0x33507e : 0x5fa9b8, reflect: 0.42 }); g.add(w); for (let x = -26; x < 3; x += 1.3) g.add(box(range(rng, 0.7, 1.4), 0.03, 0.09, PAL.white, x, 0.04, Zw + 0.08));
    const boat = group(), W = PAL.white; for (const s of [-1, 1]) boat.add(at(box(2.5, 0.55, 0.08, W), 0, 0, s * 0.52), at(box(0.95, 0.55, 0.08, W), -1.62, 0, s * 0.27, s * 0.62), at(box(2.5, 0.1, 0.1, PAL.coral), 0, 0.5, s * 0.52)); boat.add(box(0.08, 0.55, 1.1, W, 1.25, 0, 0), box(2.6, 0.06, 1, PAL.oak, 0, 0.3, 0), box(0.9, 0.4, 0.7, PAL.cream, -0.6, 0.35, 0), cyl(0.045, 0.06, 4.3, PAL.walnut, -0.2, 0.3, 0, 6), beam([-0.2, 0.95, 0], [1.5, 0.9, 0.1], 0.06, PAL.walnut), beam([-1.8, 0.5, 0], [-2.9, 0.85, 0], 0.07, PAL.walnut));
    const sail = new Facets(); sail.tri([-0.12, 1.1, 0.02], [1.4, 1.05, 0.1], [0.55, 2.4, 0.22], PAL.cream); sail.tri([-0.12, 1.1, 0.02], [0.55, 2.4, 0.22], [-0.12, 4.3, 0], 0xf7efdc); sail.tri([-0.3, 3.9, 0], [-0.3, 1.2, 0], [-2.6, 0.95, 0], 0xefe2c8); for (const [a, b, c, col] of [[[-0.12, 1.1, 0], [0.55, 2.4, 0.2], [1.4, 1.05, 0.08], 0xe9dcc2]]) sail.tri(a, b, c, col); const sm = sail.mesh(); sm.material.side = THREE.DoubleSide; boat.add(sm); solid(boat); g.add(boat);
    return finish(ctx, g, {
      marks: { main: mark(dx, Zw + 0.75, 0.12, 'stand', Y), others: [mark(5.1, Zw + 0.75, -1.1, 'stand', 0.25), mark(6.3, Zw + 0.8, -1.1, 'stand', 0.25), mark(7.3, Zw + 0.65, -1.2, 'stand', 0.25), mark(8.3, Zw + 0.8, -1.2, 'stand', 0.25), mark(9.3, Zw + 0.7, -1.2, 'stand', 0.25)] },
      lights: [{ x: dx + 0.9, y: Y + 1.9, z: Zw + 2.4, color: ctx.night ? 0xcfdcff : 0xffe6bc, intensity: 9, distance: 8, always: true }],
      camera: { pos: [2.2, 2.5, 12.5], look: [-0.6, 3.3, Zw], fov: 27 },
      cameras: [{ name: 'EXIT CAM', pos: [dx + 2.8, Y + 1.7, 0.4], look: [dx, Y + 1.15, Zw + 0.5], fov: 34 }, { name: 'SEA CAM', pos: [-7.5, 0.7, 3.5], look: [-0.6, 2.9, Zw], fov: 36 }, { name: 'SKY CAM', pos: [9, 8.5, 9], look: [0.4, 1.6, Zw], fov: 34 }],
    }, [w.userData.tick, t => { boat.position.set(-7.4, -0.12 + Math.sin(t * 0.9) * 0.05, Zw + 2.6); boat.rotation.set(Math.sin(t * 0.7) * 0.035, Math.PI - 0.25, Math.sin(t * 0.55) * 0.03); }]);
  },
};

// ───────────────────────────── more layouts ─────────────────────────────
// Every place has several real layouts; `variant` picks one from the venue's rng, so a place keeps its own.
const HP = Math.PI / 2;
const MORE = {
  park: [
    /** Bandstand on the lawn, flower beds, a ring path. */
    ctx => {
      const ring = (x, z) => Math.abs(Math.hypot((x - 1.2) / 1.25, z + 4.6) - 4.6) < 0.62 || z > 0 && z < 1.5 && x < 1.2 && x > -14, { S, h, g, rng, lit, free } = land(ctx, { path: ring, r0: 6.5, r1: 13 }), rc = pick(rng, [PAL.teal, PAL.brick, PAL.navy, PAL.pine]);
      g.add(at(bandstand(PAL.white, S.snow ? PAL.snow : rc, lit), 1.2, 0, -4.8), at(P.bench({ w: 1.9 }), -3, 0, -0.9, 0.35), at(P.bench({ w: 1.9 }), 4.9, 0, -0.6, -0.5), lampPost(-1.2, -1.2, 0, lit), lampPost(6.6, -2.2, 0, lit));
      const bed = (x, z, w, c) => { const b = group(cyl(w, w + 0.08, 0.14, PAL.stone, 0, 0, 0, 10), cyl(w - 0.08, w - 0.08, 0.02, S.snow ? PAL.snow : PAL.bark, 0, 0.13, 0, 10)); if (!S.snow) for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26) * (w - 0.18), y = 0.26 + (i % 3) * 0.04; b.add(group(box(0.03, y, 0.03, PAL.moss, Math.cos(a) * r, 0.12, Math.sin(a) * r), S.bare < 0.6 && ball(0.085, i < 8 ? PAL.butter : c, Math.cos(a) * r, 0.12 + y, Math.sin(a) * r, 0))); } return at(b, x, 0, z); };
      g.add(bed(-5.4, -3.2, 1.1, PAL.coral), bed(7.4, 0.6, 0.9, PAL.lilac), bunting([-0.8, 3, -3], [3.2, 3, -3], 12, 0.25));
      g.add(...glade(ctx, h, (x, z) => free(x, z) && Math.hypot(x - 1.2, z + 4.8) > 5.6, 13), ...trim(ctx, h, (x, z) => free(x, z) && Math.hypot(x - 1.2, z + 4.8) > 2.9), at(leafTree(ctx, rng, 6, true), -7.6, h(-7.6, -5), -5), group(puddles(ctx, [[-1.8, 1, 0.5], [2.6, 0.6, 0.4], [-5, 0.7, 0.4]], 0.02)));
      const [fk, fa] = flock(ctx, 5, -2, 5.6, -14, 3); g.add(fk); if (lit) g.add(bulbs([-1.3, 2.9, -3.4], [3.7, 2.9, -3.4], 12, 0.2, [PAL.glow], 0.06, 1.3));
      return finish(ctx, g, {
        marks: { main: mark(-0.5, 0.75, 0.25), others: [mark(0.65, 0.55, -0.5), mark(-3.4, -0.85, 0.35, 'sit'), mark(-2.6, -1.15, 0.35, 'sit'), mark(4.55, -0.72, -0.5, 'sit'), mark(5.3, -0.35, -0.5, 'sit'), mark(2.9, 0.3, -0.8), mark(-1.9, 1.5, 0.8), mark(1.2, -4.6, 0, 'stand', 0.56)] },
        lights: lit ? [{ x: 1.2, y: 2.5, z: -4, color: PAL.glow, intensity: 13, distance: 8 }, { x: -0.8, y: 2.8, z: -0.4, color: PAL.glow, intensity: 10, distance: 8 }] : [],
        camera: { pos: [-1.8, 2, 11.8], look: [0.5, 1.8, 0] }, cameras: [{ name: 'BANDSTAND CAM', pos: [2.6, 2.1, -2.6], look: [-0.9, 1.1, 1.2], fov: 38 }, { name: 'TULIP CAM', pos: [-4.6, 0.7, 3.6], look: [0.2, 1.1, 0], fov: 34 }] }, [fa]);
    },
    /** Playground: swings, slide, sandpit, and parents on benches. */
    ctx => {
      const pit = (x, z) => Math.hypot((x - 4) / 1.5, z + 1.6) < 1.5, rubber = (x, z) => Math.hypot((x + 0.6) / 1.7, z + 0.6) < 2.6, { S, h, g, rng, lit } = land(ctx, { r0: 7, r1: 13, col: (x, z) => (pit(x, z) ? 0xe3c48d : rubber(x, z) && !seasonal(ctx).snow ? 0xcaa06f : null) }), c = pick(rng, [PAL.coral, PAL.mustard, PAL.teal]);
      const [sw, sa] = swings(c, 2.8), dome = group(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, b = a + Math.PI / 3, p = (q, r, y) => [Math.cos(q) * r, y, Math.sin(q) * r]; dome.add(beam(p(a, 1.3, 0), p(a, 1, 1), 0.06, PAL.teal), beam(p(a, 1, 1), p(b, 1, 1), 0.06, PAL.butter), beam(p(a, 1, 1), [0, 1.6, 0], 0.06, PAL.coral), beam(p(a, 1.3, 0), p(b, 1, 1), 0.045, PAL.teal)); }
      const saw = solid(group(box(3, 0.09, 0.3, PAL.mustard, 0, 0.5, 0), box(0.05, 0.3, 0.3, PAL.char, -1.1, 0.59, 0), box(0.05, 0.3, 0.3, PAL.char, 1.1, 0.59, 0)));
      g.add(at(sw, -0.9, 0, 0.35), at(slide(PAL.teal, PAL.butter), 5, 0, -4.4, 0.35), at(dome, -5.2, 0, -3.4), at(cyl(0.12, 0.2, 0.5, PAL.char, 0, 0, 0, 6), 1.6, 0, -3.6), at(saw, 1.6, 0, -3.6, 0.3));
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.add(at(box(1.05, 0.16, 0.18, PAL.oak), 4 + Math.cos(a) * 2.2, 0, -1.6 + Math.sin(a) * 1.48, -a + HP)); }
      g.add(at(cyl(0.12, 0.09, 0.2, PAL.coral), 4.6, 0, -1.4), at(cone(0.2, 0.26, 0xdcb67c), 3.6, 0.0, -1.5), beam([4.2, 0.05, -1.1], [4.4, 0.12, -0.8], 0.05, PAL.teal), at(P.bench({ w: 1.8 }), -4.1, 0, -0.3, 0.7), at(P.bench({ w: 1.8, color: PAL.sage }), 3.5, 0, 1.5, -1.0));
      const horse = (x, z, k, r) => at(group(cyl(0.05, 0.08, 0.35, PAL.steel, 0, 0, 0, 6), box(0.7, 0.3, 0.24, k, 0, 0.35, 0), beam([0.3, 0.55, 0], [0.45, 0.95, 0], 0.18, k), box(0.3, 0.14, 0.16, k, 0.52, 0.9, 0), box(0.05, 0.05, 0.4, PAL.char, 0.34, 0.85, 0)), x, 0, z, r); g.add(horse(7.3, -0.6, PAL.rose, 2.6), horse(-7, -0.8, PAL.sky, 0.4), lampPost(7.8, -3.4, 0, lit), lampPost(-2.8, -4.6, 0, lit));
      for (let x = -10; x <= 10; x += 1.2) g.add(box(0.08, 0.75, 0.08, PAL.pine, x, h(x, -6.4) - 0.05, -6.4)); g.add(box(20, 0.06, 0.05, PAL.pine, 0, 0.6, -6.4), box(20, 0.06, 0.05, PAL.pine, 0, 0.25, -6.4));
      g.add(...glade(ctx, h, (x, z) => z < -7.5 || Math.abs(x) > 9, 14), ...trim(ctx, h, (x, z) => !pit(x, z) && !rubber(x, z), { flowers: 14 }), group(puddles(ctx, [[0.8, 1.9, 0.5], [-2.8, 2, 0.35]], 0.02))); if (S.snow) g.add(at(snowman(c), 6, 0, 1.2, -0.4));
      return finish(ctx, g, {
        marks: { main: mark(-1.55, -0.75, 0), others: [mark(-1.55, 0.35, 0, 'sit'), mark(0.7, 1.35, -0.7), mark(-4.45, 0.0, 0.7, 'sit'), mark(-3.8, -0.6, 0.7, 'sit'), mark(3.3, 1.2, -1, 'sit'), mark(3.75, 1.85, -1, 'sit'), mark(3.5, -1.2, 0.3), mark(2.4, -0.6, 0.9), mark(-3.6, 1.7, 1.1)] },
        lights: lit ? [{ x: -1.8, y: 2.8, z: 1.6, color: PAL.glow, intensity: 11, distance: 9 }, { x: 6.4, y: 2.6, z: -2, color: PAL.glow, intensity: 8, distance: 8 }] : [],
        camera: { pos: [1.4, 2.2, 11.8], look: [0.1, 1.55, 0] }, cameras: [{ name: 'SLIDE CAM', pos: [4.4, 2.6, 4.4], look: [-1, 0.9, -0.5], fov: 34 }, { name: 'SANDPIT CAM', pos: [-5.2, 1, 3.8], look: [-0.8, 1, -0.4], fov: 34 }] }, [sa, t => { saw.rotation.z = Math.sin(t * 1.3) * 0.13; }]);
    },
    /** A hill with a winding path, one tree, and the whole town below. */
    ctx => {
      const px = z => Math.sin(z * 0.42) * 2.6 + 1, path = (x, z) => z < 2 && Math.abs(x - px(z)) < 0.62 || Math.abs(z - 1.4 - Math.sin(x * 0.3) * 0.3) < 0.6;
      const { S, h, g, rng, lit, free } = land(ctx, { path, r0: 4, r1: 11, amp: 0.4, bump: (x, z, y) => y + smooth(-2.5, -14, z) * 3.6 * (1 - smooth(9, 22, Math.abs(x - 1))) });
      g.add(at(leafTree(ctx, rng, 6.6, true), -2.2, h(-2.2, -9.5) - 0.1, -9.5), at(P.bench({ w: 1.9 }), -0.4, 0, -0.75, 0.1), at(P.bench({ w: 1.5 }), -0.4, h(-0.4, -9) - 0.02, -8.6, 0.3), lampPost(3, 0.2, 0, lit), lampPost(px(-6) - 1, -6, h(px(-6) - 1, -6), lit));
      const scope = group(cyl(0.05, 0.09, 1.1, PAL.teal, 0, 0, 0, 7), box(0.2, 0.2, 0.2, PAL.teal, 0, 1.05, 0), beam([-0.28, 1.18, 0], [0.3, 1.32, 0], 0.15, PAL.steel)); g.add(at(scope, 4.6, h(4.6, -0.6), -0.6, 0.6), at(signPost(3), -3.3, h(-3.3, -0.4), -0.4, 0.2));
      for (let i = 0; i < 7; i++) { const x = -5.6 + i * 0.95 + (i > 3 ? 4.6 : 0), z = -2.6 - (i % 2) * 0.2; g.add(at(rock(rng, range(rng, 0.25, 0.45), PAL.stone, S.snow), x, h(x, z) - 0.05, z)); }
      g.add(...glade(ctx, h, (x, z) => Math.abs(x) > 8, 13, [-22, 22, -20, 0]), ...scatter(rng, 7, [-12, 12, -8, 0], h, (x, z) => free(x, z) && Math.abs(x) > 5, () => shrub(ctx, rng, range(rng, 0.3, 0.55))), ...trim(ctx, h, free, { tufts: 30, flowers: 34, area: [-9, 9, -10, 4.5] }), group(puddles(ctx, [[1.6, 1.8, 0.4], [-2.4, 1.2, 0.45]], 0.03)));
      const kites = [PAL.coral, PAL.butter].map((c, i) => { const k = box(0.6, 0.6, 0.03, c); k.rotation.z = Math.PI / 4; const o = solid(group(k, ...[0, 1, 2, 3].map(j => box(0.13, 0.06, 0.02, i ? PAL.teal : PAL.cream, Math.sin(j) * 0.1, -0.45 - j * 0.2, 0)))); if (!ctx.night) g.add(o); return o; });
      return finish(ctx, g, {
        marks: { main: mark(-0.85, -0.7, 0.1, 'sit'), others: [mark(0.05, -0.8, -0.2, 'sit'), mark(1.3, 1.3, -0.6), mark(-2.2, 1.3, 0.8), mark(3.9, -0.1, 1.9, 'stand', h(3.9, -0.1)), mark(2.6, 1.5, -1), mark(-4, 1.4, 0.8, 'stand', h(-4, 1.4))] },
        lights: lit ? [{ x: 2.6, y: 2.8, z: 1.4, color: PAL.glow, intensity: 11, distance: 9 }, { x: -1.6, y: 2, z: 2, color: 0xa9c0ff, intensity: 5, distance: 8 }] : [],
        camera: { pos: [1.5, 1.8, 11.4], look: [0, 2.05, 0] }, cameras: [{ name: 'KITE CAM', pos: [-4.4, 4.4, 5], look: [0.2, 0.6, -0.4], fov: 34 }, { name: 'SIGNPOST CAM', pos: [-3.2, 1.2, 3.9], look: [0, 1.05, -0.6], fov: 32 }] },
        [t => kites.forEach((k, i) => { k.position.set(2.8 + i * 2.6 + Math.sin(t * 0.5 + i) * 0.7, 5.1 + i * 0.7 + Math.sin(t * 0.9 + i * 2) * 0.35, -9); k.rotation.z = Math.sin(t * 0.8 + i) * 0.3; })]);
    },
  ],

  beach: [
    /** Promenade: beach huts, boardwalk, ice cream. The sea lies behind the railing. */
    ctx => {
      const S = seasonal(ctx), { rng } = ctx, lit = ctx.night || ctx.dusk, n = noise(ctx.seed + 4), SAND = S.snow ? 0xdfe3e4 : 0xe8cf9f, sea = water(ctx, { x0: -52, x1: 52, z0: -72, z1: -8.4, y: -0.5, cell: 1.8, amp: 0.14, color: 0x3f97a6, reflect: 0.42, fine: 12 }), h = (x, z) => -smooth(-3.4, -4.2, z) * 0.3 - smooth(-6.5, -13, z) * 1.4 + n(x * 0.5, z * 0.5) * 0.03;
      const g = group(ground(ctx, { z0: -16, h, col: (x, z) => (z > -3 ? 0xd2bd98 : n(x * 0.7, z * 0.7) > 0.3 ? tint(SAND, -0.03) : SAND) }), sea, ridges(ctx, [{ z: -84, base: -0.6, h: 10, color: 0x6a8fa0, fade: 0.6, freq: 0.05, shape: x => 0.2 - smooth(-6, 26, -x) * 0.9 }]));
      for (let i = 0; i < 30; i++) g.add(box(0.62, 0.05, 3.5, tint(PAL.oak, (hash(i, 2, 4) - 0.5) * 0.07), -10 + i * 0.68, 0, -0.9)); for (let x = -10; x <= 10; x += 1.6) g.add(box(0.09, 0.95, 0.09, PAL.white, x, 0, -2.7)); for (const y of [0.45, 0.9]) g.add(box(20.4, 0.06, 0.06, PAL.white, 0, y, -2.7));
      const hut = (c, x) => at(group(box(1.7, 2, 1.7, c), prism(2, 0.8, 2.1, PAL.white, 0, 2, 0), box(0.8, 1.6, 0.05, PAL.white, 0, 0, 0.86), ...[0, 1, 2, 3].map(i => box(0.1, 2, 0.03, PAL.cream, -0.72 + i * 0.48, 0, 0.855))), x, 0.02, -1.6), hc = [PAL.coral, PAL.teal, PAL.butter, PAL.rose, PAL.sky, PAL.mint]; for (const [i, x] of [-8.6, -6.6, -4.6, 6.2, 8.2].entries()) { const k = hut(hc[(i + (rng() * 6 | 0)) % 6], x); k.children[1].rotation.y = HP; g.add(k); }
      const cart = group(box(1.5, 0.85, 0.8, PAL.mint, 0, 0.35, 0), box(1.6, 0.07, 0.9, PAL.white, 0, 1.2, 0), at(parasol(pick(rng, [PAL.coral, PAL.teal]), PAL.cream, 2.3), -0.4, 0.2, 0), ...[0.15, 0.4, 0.62].map((x, i) => group(cone(0.09, 0.24, PAL.sand, x, 1.27, 0.15, 6), ball(0.1, [PAL.rose, PAL.cream, PAL.mint][i], x, 1.55, 0.15, 0)))); for (const s of [-1, 1]) { const w = cyl(0.3, 0.3, 0.08, PAL.char, s * 0.48, 0.3, 0.42, 10); w.rotation.x = HP; cart.add(w); }
      g.add(at(cart, 3.9, 0.05, -1.5, -0.25), at(P.bench({ w: 1.9, color: PAL.white }), -1.6, 0.05, -1.9, 0.05), lampPost(1.4, -2.3, 0.05, lit), lampPost(-3.2, -2.3, 0.05, lit), bulbs([-3.2, 3, -2.3], [1.4, 3, -2.3], 10, 0.35, [PAL.glow, PAL.coral, PAL.butter], 0.06, lit ? 1.3 : 0.5));
      if (!S.snow) for (const [x, c] of [[-5, PAL.coral], [-1.4, PAL.butter], [2.6, PAL.teal], [6.4, PAL.rose]]) g.add(at(parasol(c, PAL.cream, 1.9), x, -0.42, -7.2)); for (const [i, x] of [-9.4, 10.4].entries()) g.add(at(S.warm || S.id === 'mediterranean' ? palm(rng, 5) : leafTree(ctx, rng, 4.4), x, 0, 1.2 - i * 0.6)); g.add(group(puddles(ctx, [[0.8, 0.4, 0.5], [-2.4, 0.2, 0.4], [3, 0.9, 0.4]], 0.06)));
      const [fk, fa] = flock(ctx, 5, 2, 5, -15, 3); g.add(fk);
      return finish(ctx, g, {
        marks: { main: mark(-0.2, 0.2, 0.2, 'stand', 0.05), others: [mark(0.95, 0, -0.5, 'stand', 0.05), mark(-2, -1.87, 0.05, 'sit', 0.05), mark(-1.2, -1.87, 0.05, 'sit', 0.05), mark(3, 0.1, 0.9, 'stand', 0.05), mark(-3, 0.5, 0.8, 'stand', 0.05), mark(5, 0.3, -1, 'stand', 0.05), mark(2, -10.5, 0.2, 'stand', -1.55), mark(-3, -11, 0.2, 'stand', -1.55)] },
        lights: lit ? [{ x: -0.6, y: 2.8, z: -0.4, color: PAL.glow, intensity: 14, distance: 9 }, { x: 4, y: 2.2, z: 0, color: 0xffb27a, intensity: 6, distance: 6 }] : [],
        camera: { pos: [1.8, 2.3, 11.6], look: [0, 1.65, 0] }, cameras: [{ name: 'ICE CREAM CAM', pos: [4.4, 1.7, 3.6], look: [-0.3, 1.2, -0.6], fov: 34 }, { name: 'GULL CAM', pos: [-4.6, 4, 5], look: [0.2, 0.7, -0.7], fov: 34 }] }, [sea.userData.tick, fa]);
    },
    /** Rocky cove: cliffs, tide pools, driftwood fire. */
    ctx => {
      const S = seasonal(ctx), { rng } = ctx, lit = ctx.night || ctx.dusk, n = noise(ctx.seed + 14), R = S.id === 'mediterranean' || S.id === 'desert' ? 0xd8b98c : 0x8e8a86, SAND = 0xd9c39a, edge = x => -2.6 + Math.sin(x * 0.4) * 0.5, side = x => smooth(6, 9.5, Math.abs(x));
      const h = (x, z) => side(x) * (2.6 + n(x * 0.5, z * 0.5) * 1.3) * smooth(-13, -8, z) - (1 - side(x)) * smooth(edge(x), edge(x) - 5, z) * 1.6 + n(x * 0.6, z * 0.6) * 0.05, sea = water(ctx, { x0: -50, x1: 50, z0: -72, z1: -2, y: -0.25, cell: 1.7, amp: 0.14, color: 0x35899a, reflect: 0.4, fine: 13 });
      const g = group(ground(ctx, { z0: -14, h, col: (x, z, y) => (y > 0.35 ? S.snow && y > 1.6 ? S.ground : y > 2.6 ? S.ground2 : tint(R, n(x, z) * 0.05) : z < edge(x) ? 0xb09a72 : n(x * 0.7, z * 0.7) > 0.35 ? tint(SAND, -0.03) : SAND) }), sea, ridges(ctx, [{ z: -80, base: -0.6, h: 12, color: 0x6a8fa0, fade: 0.6, freq: 0.05, shape: x => 0.1 - smooth(-30, -4, x) * 0.9 }]));
      const arch = group(blob(1.9, R, -1.7, 0.6, 0, rng), blob(1.5, tint(R, 0.03), -1.6, 2.6, 0, rng), blob(1.3, R, -0.2, 3.6, 0, rng), blob(1.5, tint(R, -0.03), 1.3, 2.7, 0, rng), blob(1.7, R, 1.6, 0.5, 0, rng)); g.add(at(arch, 4.6, -0.6, -11, 0.2, 1.1));
      for (const [x, z, r] of [[-3.6, -1.6, 0.8], [-4.8, -2.6, 0.6], [3.3, -2.1, 0.7], [4.6, -1.2, 0.5], [5.3, 0.6, 0.6], [-5.4, 0.4, 0.7]]) g.add(at(rock(rng, r, R, S.snow), x, h(x, z) - 0.1, z)); for (const [x, z] of [[-3, 1.8], [3.7, 1.9]]) { g.add(cyl(0.7, 0.7, 0.02, 0x7ab8c4, x, 0.05, z, 9, { glow: 0.12 })); for (let i = 0; i < 9; i++) g.add(at(rock(rng, 0.17, R), x + Math.cos(i * 0.7) * 0.75, 0, z + Math.sin(i * 0.7) * 0.6)); g.add(ball(0.07, PAL.coral, x + 0.2, 0.08, z + 0.1, 0), ball(0.05, PAL.plum, x - 0.2, 0.08, z - 0.15, 0)); }
      const [fire, fa] = campfire(rng); g.add(at(fire, 0, 0, 1.1, 0, 0.85), at(group(log(1.9, 0.23, 0xcbbba4)), -1.35, 0, -0.1, 0.6), at(group(log(1.8, 0.23, 0xc3b299)), 1.45, 0, 0, -0.7), beam([-2.6, 0.05, 2.6], [-1.2, 0.18, 2.9], 0.12, 0xc3b299), at(cyl(0.12, 0.09, 0.2, PAL.teal), 2.6, 0, 1.1), at(box(0.45, 0.3, 0.32, PAL.honey), 0.1, 0.02, -0.9, 0.3));
      const boat = solid(rowboat(pick(rng, [PAL.coral, PAL.mint, PAL.butter]))); g.add(boat); g.add(...scatter(rng, 9, [-14, 14, -7, 3], h, (x, z) => side(x) > 0.95, () => (rng() < 0.6 ? pine(ctx, rng, range(rng, 2.6, 4)) : shrub(ctx, rng, 0.5)))); const [fk, bf] = flock(ctx, 5, -3, 5.6, -14, 3); g.add(fk);
      const foam = solid(group(...Array.from({ length: 20 }, (_, i) => at(box(1.1, 0.05, 0.16 + hash(i, 1, 3) * 0.2, 0xf4f7f2), -10 + i * 1.05, 0, n(i * 0.5, 3) * 0.6, n(i, 7) * 0.4)))); g.add(foam);
      return finish(ctx, g, {
        marks: { main: mark(-1.35, -0.1, 0.6, 'sit'), others: [mark(1.45, 0, -0.7, 'sit'), mark(-0.3, -1.4, 0.1), mark(2.6, 0.1, -0.9), mark(-2.8, 0.7, 0.9), mark(1.9, 2.4, -2.2), mark(0.8, -6.2, 0.2, 'stand', -1.3), mark(-2.2, -6.8, 0.2, 'stand', -1.3)] },
        lights: [{ x: 0, y: 0.9, z: 1.2, color: 0xff9a4a, intensity: 14, distance: 9, always: true }], camera: { pos: [-1.4, 2, 11.2], look: [0.2, 1.7, 0] },
        cameras: [{ name: 'TIDE POOL CAM', pos: [2.9, 0.7, 4], look: [-0.8, 1, -0.2], fov: 34 }, { name: 'CLIFF CAM', pos: [-4.9, 4.6, 5], look: [0, 0.4, 0], fov: 34 }] },
        [sea.userData.tick, fa, bf, t => { boat.position.set(-3 + Math.sin(t * 0.2) * 0.3, -0.35 + Math.sin(t) * 0.05, -7.4); boat.rotation.set(Math.sin(t * 0.8) * 0.05, 0.4, 0); foam.position.set(0, -0.12, -3.6 + Math.sin(t * 0.55) * 0.35); }]);
    },
  ],

  forest: [
    /** Clearing with old stones, bluebells and a hut. */
    ctx => {
      const { S, h, g, rng, lit } = land(ctx, { r0: 4.6, r1: 11, amp: 1.2, rise: 2, path: (x, z) => Math.abs(x + 0.6 - Math.sin(z * 0.35) * 1.4) < 0.6 && z < 5, vistaOf: c => ridges(c, [{ z: -50, h: 14, base: 1, color: S0(c).far, fade: 0.7, freq: 0.05 }, { z: -34, h: 5, base: 0, color: S0(c).pine, fade: 0.42, freq: 0.09, trees: 4, treeH: 6 }]) });
      for (let i = 0; i < 7; i++) { const a = -0.35 - i * 0.41, x = 0.6 + Math.cos(a) * 3.9, z = -0.7 + Math.sin(a) * 2.5, H = range(rng, 1.1, 2), b = blob(1, tint(0x8f9690, range(rng, -0.05, 0.05)), 0, 0, 0, rng); b.scale.set(0.4, H * 0.62, 0.28); g.add(at(group(b, !S.snow && at(blob(0.22, PAL.moss, 0, 0, 0, rng), 0.1, H * 0.5, 0.1)), x, h(x, z) + H * 0.4, z, -a)); }
      const slabR = ball(1, 0x9a9f98, 0, 0.1, 0, 1); slabR.scale.set(1.25, 0.37, 0.5); g.add(at(group(slabR), -0.1, 0, -0.75));
      const hut = group(box(2.6, 1.9, 2.2, PAL.walnut), ...[0, 1, 2, 3, 4].map(i => box(2.64, 0.05, 2.24, tint(PAL.walnut, -0.07), 0, 0.3 + i * 0.36, 0)), prism(3.3, 1.5, 3, S.snow ? PAL.snow : PAL.moss, 0, 1.9, 0), box(0.75, 1.5, 0.05, PAL.teal, 0.5, 0, 1.12), box(0.6, 0.5, 0.05, lit ? PAL.glow : PAL.sky, -0.6, 0.9, 1.12, { glow: lit ? 1.2 : 0.1 }), box(0.35, 1.3, 0.35, PAL.stone, -0.8, 2.3, 0)); g.add(at(hut, 5.6, h(5.6, -5.6) - 0.1, -5.6, -0.4));
      const [sm, sa] = puffs({ x: 5, y: h(5.6, -5.6) + 3.7, z: -5.3, r: 0.2, rise: 2 }); g.add(sm);
      const blue = S.snow ? null : S.autumn > 0.5 ? PAL.coral : 0x7f86c8; if (blue) g.add(...scatter(rng, 60, [-9, 9, -7, 4], h, (x, z) => Math.hypot(x / 1.6, z) > 2.7, () => group(cone(0.05, 0.22, S.tuft, 0, 0, 0, 3), ball(0.055, blue, 0.03, 0.23, 0, 0)))); for (let i = 0; i < 6; i++) g.add(at(group(cyl(0.05, 0.06, 0.18, PAL.cream, 0, 0, 0, 5), cone(0.14, 0.12, PAL.coral, 0, 0.16, 0, 7)), 2.4 + i * 0.2, 0, 0.9 + (i % 2) * 0.24));
      const ok = (x, z) => Math.hypot(x / 1.5, z) > 6 && Math.hypot(x - 5.6, z + 5.6) > 2.8; g.add(...scatter(rng, 26, [-19, 19, -19, 1], h, ok, () => (rng() < 0.45 ? pine(ctx, rng, range(rng, 5, 8)) : leafTree(ctx, rng, range(rng, 5, 7.4)))), ...scatter(rng, 12, [-9, 9, -6, 4], h, (x, z) => Math.abs(x) > 3.8, () => tuft(S.tuft, rng, 0.4)));
      const motes = [0, 1, 2, 3, 4, 5, 6].map(i => { const m = live(ball(0.035, lit ? 0xe9f29a : PAL.white, 0, 0, 0, 0, { basic: true })); m.castShadow = false; g.add(m); return m; });
      return finish(ctx, g, {
        marks: { main: mark(-0.55, -0.7, 0.15, 'sit'), others: [mark(0.45, -0.7, -0.15, 'sit'), mark(1.7, 1, -0.8), mark(-2, 1.1, 0.8), mark(3, 0.4, -1), mark(-3.4, 0.2, 1), mark(-1, 2.2, 2.8)] },
        lights: [{ x: 0.2, y: 2.4, z: 1.6, color: ctx.night ? 0xa8c4ff : 0xffe2a8, intensity: ctx.night ? 12 : 5, distance: 9 }, { x: 5, y: h(5.6, -5.6) + 1.3, z: -3.8, color: PAL.glow, intensity: lit ? 8 : 0, distance: 6 }],
        camera: { pos: [-0.8, 1.8, 11], look: [0.3, 1.75, 0] }, cameras: [{ name: 'STANDING STONE CAM', pos: [3.9, 1.8, 3.6], look: [-0.2, 0.95, -0.6], fov: 34 }, { name: 'BLUEBELL CAM', pos: [-2.4, 0.5, 4], look: [0, 1, -0.7], fov: 34 }] },
        [sa, t => motes.forEach((m, i) => { m.position.set(Math.sin(t * 0.4 + i * 2) * 3.5, 1.1 + Math.sin(t * 0.7 + i) * 0.6, -0.8 + Math.cos(t * 0.3 + i * 1.4) * 2); m.scale.setScalar(0.03 * (0.6 + 0.4 * Math.sin(t * 2 + i * 1.7))); })]);
    },
    /** Boardwalk through tall trees to a birdwatching hide on stilts. */
    ctx => {
      const bog = (x, z) => smooth(0.55, 0.2, Math.abs(noise(5)(x * 0.22 + 3, z * 0.3))) * away(x, z, 3.2, 4.6, 0, 0.4, 1.7, 1) * (1 - smooth(-9, -13, z)), { S, h, g, rng, lit } = land(ctx, { r0: 5, r1: 12, amp: 0.8, rise: 1.8, bump: (x, z, y) => y - bog(x, z) * 0.32, col: (x, z) => (bog(x, z) > 0.6 ? 0x7a7a5a : null), vistaOf: c => ridges(c, [{ z: -50, h: 13, base: 1, color: S0(c).far, fade: 0.72, freq: 0.05 }, { z: -33, h: 4, base: 0, color: S0(c).pine, fade: 0.4, freq: 0.09, trees: 4, treeH: 6.5 }]) });
      const w = water(ctx, { x0: -12, x1: 12, z0: -12, z1: 5, y: -0.17, amp: 0.02, cell: 1.2, color: S.ice ? 0xcfe0e8 : 0x4f8078, reflect: 0.3 }); g.add(w);
      for (let i = 0; i < 24; i++) g.add(box(0.56, 0.07, 1.7, tint(PAL.oak, (hash(i, 3, 4) - 0.5) * 0.1), -7 + i * 0.6, 0.11, 0.3)); for (let i = 0; i < 9; i++) g.add(box(1.4, 0.07, 0.5, tint(PAL.oak, (hash(i, 4, 4) - 0.5) * 0.1), 3.8, 0.11, -0.9 - i * 0.55)); for (let x = -6.6; x < 7; x += 2.2) g.add(box(0.1, 1.1, 0.1, PAL.walnut, x, -0.1, 1.25)); 
      const hide = group(...[[-1, -0.8], [1, -0.8], [-1, 0.8], [1, 0.8]].map(([x, z]) => box(0.14, 1.3, 0.14, PAL.bark, x, -0.2, z)), box(2.5, 0.1, 2.1, PAL.oak, 0, 1.05, 0), box(2.3, 0.85, 1.8, PAL.walnut, 0, 1.15, 0), box(2.1, 0.35, 1.6, PAL.ink, 0, 2, 0), box(2.3, 0.3, 1.8, PAL.walnut, 0, 2.35, 0), prism(2.9, 0.7, 2.5, S.snow ? PAL.snow : PAL.pine, 0, 2.65, 0), ...[0, 1, 2, 3].map(i => box(0.7, 0.06, 0.2, PAL.oak, 0, 0.2 + i * 0.25, 2 - i * 0.26))); g.add(at(hide, 3.8, 0.05, -6.8));
      const giant = (H, r) => { const c = tint(PAL.bark, range(rng, -0.02, 0.06)), t = group(cyl(r * 0.55, r, H, c, 0, -0.3, 0, 7)); for (let i = 0; i < 4; i++) { const a = i * 1.57 + rng(); t.add(beam([0, 0.4, 0], [Math.cos(a) * r * 2.6, -0.15, Math.sin(a) * r * 2.6], r * 0.5, c)); } if (!S.snow) for (let i = 0; i < 3; i++) t.add(box(r * 0.9, 0.05, r * 0.6, PAL.honey, r * 0.6, 0.8 + i * 0.25, r * 0.5)); return t; };
      for (const [x, z] of [[-2.9, -2.6], [1.2, -3.8], [6.6, -2.6], [-6.4, -3.6], [-1, -7], [8.8, -5.4], [-9.4, -6]]) g.add(at(giant(range(rng, 8, 10), range(rng, 0.28, 0.42)), x, h(x, z), z)); g.add(...scatter(rng, 15, [-19, 19, -19, -9], h, () => true, () => (rng() < 0.5 ? pine(ctx, rng, range(rng, 5, 8)) : leafTree(ctx, rng, range(rng, 5, 7)))));
      for (let i = 0; i < 30; i++) { const x = range(rng, -9, 9), z = range(rng, -5, -1.4), H = range(rng, 0.5, 1); if (Math.abs(x - 3.8) > 1) g.add(box(0.03, H, 0.03, S.tuft, x, -0.15, z), i % 3 ? group() : cyl(0.045, 0.045, 0.18, PAL.walnut, x, H - 0.25, z, 5)); } g.add(...trim(ctx, h, (x, z) => z > 1.7, { tufts: 16, flowers: 8, area: [-8, 8, 1.6, 4.5] }));
      g.add(at(P.bench({ w: 1.8 }), -1.5, 0.18, 0, 0.1), at(group(cyl(0.05, 0.06, 1, PAL.walnut, 0, 0, 0, 5), at(box(0.8, 0.5, 0.05, PAL.cream), 0, 0.95, 0), box(0.25, 0.2, 0.06, PAL.teal, -0.18, 1.15, 0.01), box(0.25, 0.04, 0.06, PAL.char, 0.18, 1.25, 0.01)), 2.2, 0, -1.1, -0.2));
      const birds = [PAL.coral, PAL.sky].map((c, i) => { const b = solid(group(ball(0.08, c, 0, 0.08, 0, 0), ball(0.05, tint(c, -0.1), 0.08, 0.15, 0, 0), box(0.12, 0.02, 0.05, tint(c, -0.1), -0.11, 0.09, 0))); g.add(b); return b; }), dr = solid(group(duck(PAL.walnut))); g.add(dr);
      return finish(ctx, g, {
        marks: { main: mark(0.3, 0.45, 0.15, 'stand', 0.18), others: [mark(1.4, 0.2, -0.5, 'stand', 0.18), mark(-1.9, 0.02, 0.1, 'sit', 0.18), mark(-1.1, -0.06, 0.1, 'sit', 0.18), mark(3.8, -2.4, 0.1, 'stand', 0.18), mark(-3.4, 0.5, 0.9, 'stand', 0.18), mark(4.4, 0.4, -1, 'stand', 0.18)] },
        lights: [{ x: 0.5, y: 2.5, z: 2, color: ctx.night ? 0xa8c4ff : 0xffe2a8, intensity: ctx.night ? 13 : 5, distance: 10 }], camera: { pos: [1.2, 1.9, 11], look: [0.2, 1.8, 0] },
        cameras: [{ name: 'HIDE CAM', pos: [3.6, 2.6, 4.2], look: [0, 1.1, 0], fov: 34 }, { name: 'WOODPECKER CAM', pos: [-3.9, 3.4, 4.4], look: [0.2, 0.9, 0], fov: 34 }] },
        [w.userData.tick, t => { birds.forEach((b, i) => { b.position.set(-6.6 + 2.2 * (i ? 1 : 4), 1.0 + Math.max(0, Math.sin(t * 2.4 + i * 2)) * 0.05, 1.25); b.rotation.y = Math.sin(t * 0.6 + i) * 1.4; }); dr.position.set(-4.6 + Math.sin(t * 0.15), -0.18, -1.9); dr.rotation.y = Math.cos(t * 0.15) > 0 ? 0 : Math.PI; }]);
    },
  ],

  campsite: [
    /** Camper van with an awning, folding table, fairy lights, a lake behind. */
    ctx => {
      const { S, h, g, rng, lit } = land(ctx, { r0: 7, r1: 13, amp: 0.6, rise: 0, bump: (x, z, y) => (z < -8 ? y - smooth(-8, -11, z) * 1.6 : y) }), c = pick(rng, [PAL.coral, PAL.teal, PAL.mustard, PAL.sage]), own = ctx.vehicle?.type === 'camper' ? ctx.vehicle : null;
      const w = water(ctx, { x0: -45, x1: 45, z0: -34, z1: -8.6, y: -0.5, cell: 2, amp: S.ice ? 0 : 0.05, color: S.ice ? 0xcfe0e8 : 0x4a8d9c, reflect: 0.5, fine: 9 }); g.add(w);
      g.add(at(makeVehicle(own || { type: 'camper', color: c, wear: 0.4 }, { night: false }), -2.7, 0, -2.9), at(group(box(2.6, 0.05, 1.9, c, 0, 0, 0), ...[-1.05, -0.35, 0.35, 1.05].map(x => box(0.33, 0.055, 1.9, PAL.cream, x, 0.001, 0))), -3.9, 2.42, -0.95), box(0.05, 2.42, 0.05, PAL.steel, -5.15, 0, -0.05), box(0.05, 2.42, 0.05, PAL.steel, -2.65, 0, -0.05), box(2.6, 0.02, 1.8, PAL.sage, -3.9, 0.01, -0.95));
      const fold = (x, z, r, k) => at(group(box(0.5, 0.05, 0.46, k, 0, 0.41, 0), box(0.5, 0.5, 0.05, k, 0, 0.5, -0.23), beam([-0.23, 0, 0.2], [-0.23, 0.42, -0.2], 0.035, PAL.steel), beam([0.23, 0, 0.2], [0.23, 0.42, -0.2], 0.035, PAL.steel), beam([-0.23, 0, -0.2], [-0.23, 0.42, 0.2], 0.035, PAL.steel), beam([0.23, 0, -0.2], [0.23, 0.42, 0.2], 0.035, PAL.steel)), x, 0, z, r);
      g.add(fold(-0.9, 0.2, HP - 0.35, PAL.teal), fold(1.1, 0.2, -HP + 0.35, PAL.coral), fold(3, -0.6, -0.7, PAL.mustard), at(group(box(0.9, 0.05, 0.7, PAL.fog, 0, 0.66, 0), ...[-0.38, 0.38].flatMap(x => [-0.28, 0.28].map(z => box(0.04, 0.66, 0.04, PAL.steel, x, 0, z))), at(P.mug(PAL.coral), -0.2, 0.71, 0.1), at(P.mug(PAL.cream), 0.22, 0.71, 0), cyl(0.13, 0.13, 0.12, PAL.steel, 0, 0.71, -0.18, 8)), 0.1, 0, 0.15));
      const lantern = group(cyl(0.09, 0.1, 0.05, PAL.char, 0, 0, 0, 6), cyl(0.075, 0.075, 0.17, PAL.glow, 0, 0.05, 0, 6, { glow: lit ? 1.4 : 0.1 }), cone(0.11, 0.08, PAL.char, 0, 0.22, 0, 6)); g.add(at(lantern, 0.42, 0.71, 0.28), at(pushbike({ color: PAL.coral }), 5, 0, -2.1, 0.4), at(pushbike({ color: PAL.butter, r: 0.26 }), 5.9, 0, -1.5, 0.5));
      const [fire, fa] = campfire(rng); g.add(at(fire, 3.4, 0, 1.7, 0, 0.8), at(logSeat(1.3), 4.9, 0, 1.1, -1.0)); const poleAt = [4.2, -2.6]; g.add(cyl(0.04, 0.05, 3, PAL.walnut, poleAt[0], 0, poleAt[1], 5), bulbs([-2.65, 2.42, -0.05], [poleAt[0], 2.9, poleAt[1]], 13, 0.35, [PAL.glow, PAL.butter, PAL.coral], 0.06, lit ? 1.3 : 0.5));
      g.add(...scatter(rng, 15, [-20, 20, -8, 1], h, (x, z) => Math.abs(x) > 8.2, () => pine(ctx, rng, range(rng, 4.5, 7.5))), ...trim(ctx, h, (x, z) => Math.abs(x) > 5 || z > 1.8, { tufts: 24, flowers: 16 }), at(rowboat(PAL.mint, false), 7.4, -0.1, -7.4, 0.6));
      const line = group(beam([5.4, 1.9, -4.6], [8, 1.9, -3.9], 0.015, PAL.cream), box(0.05, 2, 0.05, PAL.walnut, 5.4, 0, -4.6), box(0.05, 2, 0.05, PAL.walnut, 8, 0, -3.9), ...[0, 1, 2].map(i => box(0.4, 0.55, 0.02, [PAL.coral, PAL.white, PAL.denim][i], 6 + i * 0.65, 1.34, -4.42 + i * 0.18))); g.add(line);
      return finish(ctx, g, {
        marks: { main: mark(-0.9, 0.2, HP - 0.35, 'sit'), others: [mark(1.1, 0.2, -HP + 0.35, 'sit'), mark(3, -0.6, -0.7, 'sit'), mark(-3.4, -0.6, 0.6, 'stand', 0.03), mark(2, 1.9, -1.9), mark(4.9, 1.1, -1, 'sit'), mark(-2, 1.6, 0.9)] },
        lights: [{ x: 3.4, y: 0.9, z: 1.8, color: 0xff9a4a, intensity: 11, distance: 8, always: true }, { x: -2.6, y: 2, z: 0.2, color: PAL.glow, intensity: lit ? 10 : 0, distance: 8 }],
        camera: { pos: [1.2, 1.9, 11.4], look: [0, 1.5, 0] }, cameras: [{ name: 'AWNING CAM', pos: [-4.3, 2.1, 3.6], look: [0, 0.9, 0], fov: 34 }, { name: 'KETTLE CAM', pos: [3.9, 1.5, 3.9], look: [-0.5, 0.95, 0], fov: 32 }] }, [w.userData.tick, fa]);
    },
    /** Summer camp: cabins, flagpole, a big fire ring and canoes. */
    ctx => {
      const { S, h, g, rng, lit } = land(ctx, { r0: 7.5, r1: 14, amp: 0.8, rise: 1.6, path: (x, z) => Math.hypot(x / 1.35, z - 0.2) < 2.5 || Math.abs(x - 0.4) < 0.5 && z < 0 && z > -8 }), team = pick(rng, [PAL.coral, PAL.teal, PAL.mustard]);
      const cabinAt = (x, z, r) => { const k = group(...Array.from({ length: 6 }, (_, i) => box(2.9, 0.33, 2.2, i % 2 ? PAL.walnut : tint(PAL.walnut, 0.05), 0, 0.25 + i * 0.33, 0)), box(3.1, 0.25, 3.2, PAL.oak, 0, 0, 0.5), prism(3.6, 1.2, 3.8, S.snow ? PAL.snow : PAL.pine, 0, 2.22, 0.5), box(0.75, 1.55, 0.05, team, 0, 0.25, 1.12), ...[-1, 1].flatMap(s => [box(0.6, 0.55, 0.05, lit ? PAL.glow : PAL.sky, s * 0.92, 1.1, 1.12, { glow: lit ? 1.1 : 0.1 }), box(0.1, 2, 0.1, PAL.oak, s * 1.4, 0.2, 1.95)])); return at(k, x, h(x, z), z, r); };
      g.add(cabinAt(-5.6, -5.6, 0.45), cabinAt(-0.6 - 1.2, -8.8, 0.05), cabinAt(5.4, -5.8, -0.45), cyl(0.05, 0.07, 5.4, PAL.white, 2.4, 0, -3.4, 6), at(sign('CAMP', 0.075, PAL.cream), 0.35, 2.55, -5.05), box(0.12, 2.9, 0.12, PAL.bark, -0.9, 0, -5.1), box(0.12, 2.9, 0.12, PAL.bark, 1.6, 0, -5.1), box(2.9, 0.62, 0.1, PAL.walnut, 0.35, 2.4, -5.15));
      const flag = group(...[0, 1, 2].map(i => box(0.32, 0.6, 0.03, i === 1 ? PAL.cream : team, 0.18 + i * 0.32, 0, 0))); flag.children.forEach(live); live(flag); flag.position.set(2.4, 4.6, -3.4); g.add(flag);
      const [fire, fa] = campfire(rng); g.add(at(fire, 0, 0, 0.95, 0, 1.15)); const ringAt = [[-2.2, 0.3, 1.1], [2.2, 0.3, -1.1], [-1.05, -1.0, 0.45], [1.1, -1.0, -0.45]]; for (const [x, z, r] of ringAt) g.add(at(logSeat(1.35), x, 0, z, r));
      for (let i = 0; i < 3; i++) { const k = solid(group(at(rowboat([PAL.coral, PAL.butter, PAL.teal][i], false), 0, 0, 0))); k.rotation.x = Math.PI; k.position.set(5.6 + i * 0.12, 0.62 + i * 0.36, 0.2 - i * 0.05); k.rotation.y = 0.2; k.scale.setScalar(0.9); g.add(k); } g.add(box(0.12, 0.22, 1.3, PAL.bark, 4.9, 0, 0.2), box(0.12, 0.22, 1.3, PAL.bark, 6.4, 0, 0.1));
      g.add(at(picnicTable(), -5.4, 0, 0.2, 0.3), at(box(0.6, 0.9, 0.05, PAL.oak), -3.9, 0.6, -2.4, 0.3), box(0.07, 1.5, 0.07, PAL.bark, -3.9, 0, -2.45), ...bunts(team), at(group(cyl(0.45, 0.45, 0.08, PAL.cream, 0, 0, 0, 12), cyl(0.3, 0.3, 0.09, PAL.denim, 0, 0, 0, 12), cyl(0.15, 0.15, 0.1, PAL.coral, 0, 0, 0, 10)), 8, 1, -3));
      const tgt = g.children.at(-1); tgt.rotation.x = HP; g.add(beam([7.6, 0, -3.2], [8, 1.5, -3.1], 0.06, PAL.oak), beam([8.4, 0, -3.2], [8, 1.5, -3.1], 0.06, PAL.oak));
      function bunts(c) { return [bunting([-4.2, 2.3, -3.9], [0.2 - 1.1, 2.9, -5.1], 8, 0.35, [c, PAL.cream, PAL.butter]), bunting([1.6, 2.9, -5.1], [4.1, 2.3, -4.1], 7, 0.3, [c, PAL.cream, PAL.butter])]; }
      g.add(...scatter(rng, 22, [-20, 20, -20, -2], h, (x, z) => (Math.abs(x) > 8.6 || z < -11.5), () => pine(ctx, rng, range(rng, 5, 8.5))), ...trim(ctx, h, (x, z) => Math.hypot(x / 1.35, z) > 3.4, { tufts: 24, flowers: 12 })); const [sm, sa] = puffs({ x: 0, y: 1.3, z: 0.95, r: 0.2, rise: 3.4 }); g.add(sm);
      return finish(ctx, g, {
        marks: { main: mark(-1.05, -1, 0.45, 'sit'), others: [mark(1.1, -1, -0.45, 'sit'), mark(-2.2, 0.3, 1.1, 'sit'), mark(2.2, 0.3, -1.1, 'sit'), mark(0, -2.2, 0), mark(3.4, 1.2, -1), mark(-3.6, 1.4, 1), mark(3.6, -1.8, -0.5)] },
        lights: [{ x: 0, y: 1, z: 1.1, color: 0xff9a4a, intensity: 17, distance: 10, always: true }, { x: -1.6, y: 2.2, z: -6, color: PAL.glow, intensity: lit ? 8 : 0, distance: 8 }],
        camera: { pos: [1, 2, 11.6], look: [0, 1.75, 0] }, cameras: [{ name: 'FLAGPOLE CAM', pos: [3.8, 4.2, 4.6], look: [-0.4, 0.5, -0.3], fov: 34 }, { name: 'MARSHMALLOW CAM', pos: [-1.8, 1.2, 4.6], look: [-0.2, 0.95, -0.6], fov: 32 }] },
        [fa, sa, t => flag.children.forEach((b, i) => { b.position.z = Math.sin(t * 4 - i * 1.1) * 0.06 * (i + 1); })]);
    },
  ],

  mountain: [
    /** Alpine hut with a sun terrace and cows below. */
    ctx => {
      const { S, h, g, rng, lit } = land(ctx, { r0: 6.5, r1: 13, amp: 1.6, rise: 0, bump: (x, z, y) => y - smooth(-7, -13, z) * 6, vistaOf: c => ridges(c, [{ z: -110, base: -10, h: 46, color: 0x8398b3, fade: 0.68, freq: 0.028, peak: 1.5, snow: 0.52, step: 3.4 }, { z: -76, base: -10, h: 26, color: 0x5b7d8c, fade: 0.42, freq: 0.045, peak: 1.4, snow: 0.8 }, { z: -48, base: -10, h: 12, color: S0(c).pine, fade: 0.18, freq: 0.07, trees: 3, treeH: 2 }], 230) }), t0 = pick(rng, [PAL.coral, PAL.teal, PAL.brick]);
      const hut = group(box(4.6, 0.9, 3, PAL.stone), ...Array.from({ length: 6 }, (_, i) => box(4.6, 0.31, 3, i % 2 ? PAL.walnut : tint(PAL.walnut, 0.045), 0, 0.9 + i * 0.31, 0)), prism(5.2, 1.35, 4.2, S.snow ? PAL.snow : tint(PAL.bark, 0.05), 0, 2.72, 0), box(0.5, 1.3, 0.5, PAL.stone, 1.2, 3.1, -0.4), box(0.85, 1.9, 0.06, t0, 0.2, 0, 1.52));
      for (const x of [-1.3, 1.5]) { hut.add(box(0.8, 0.75, 0.05, lit ? PAL.glow : PAL.sky, x, 1.1, 1.52, { glow: lit ? 1.2 : 0.1 }), box(0.26, 0.8, 0.06, t0, x - 0.55, 1.08, 1.53), box(0.26, 0.8, 0.06, t0, x + 0.55, 1.08, 1.53), box(1.1, 0.16, 0.22, PAL.oak, x, 0.92, 1.62)); if (!S.snow) for (let i = 0; i < 5; i++) hut.add(ball(0.1, i % 2 ? PAL.coral : PAL.rose, x - 0.4 + i * 0.2, 1.13, 1.64, 0)); }
      g.add(at(hut, -4, 0, -3.6, 0.25)); for (let i = 0; i < 16; i++) g.add(box(0.5, 0.05, 3.2, tint(PAL.oak, (hash(i, 5, 4) - 0.5) * 0.07), -3.6 + i * 0.53, 0, -0.35)); for (let x = -0.9; x < 4.8; x += 1.4) g.add(box(0.08, 0.95, 0.08, PAL.walnut, x, 0, -1.9)); g.add(box(5.7, 0.07, 0.09, PAL.walnut, 1.8, 0.93, -1.9), box(5.7, 0.05, 0.05, PAL.walnut, 1.8, 0.5, -1.9));
      const tb = at(picnicTable(), 0.3, 0.05, -0.35, 0); g.add(tb, at(P.mug(PAL.white), 0, 0.82, -0.2), at(P.mug(PAL.white), 0.7, 0.82, -0.45), at(cyl(0.14, 0.1, 0.03, PAL.white, 0, 0, 0, 10), 0.35, 0.82, -0.25), at(cone(0.09, 0.08, PAL.mustard, 0, 0, 0, 4), 0.35, 0.85, -0.25), at(parasol(t0, PAL.cream, 2.5), 3, 0.05, -1.3), at(signPost(3), 5.4, 0, -0.6, -0.3));
      const cow = (x, z, r) => { const k = group(box(1.1, 0.55, 0.48, PAL.white, 0, 0.55, 0), box(0.4, 0.4, 0.5, PAL.walnut, -0.1, 0.65, 0), box(0.34, 0.32, 0.3, PAL.walnut, 0.7, 0.85, 0), box(0.14, 0.16, 0.24, PAL.rose, 0.9, 0.86, 0), ...[-0.4, 0.4].flatMap(a => [-0.16, 0.16].map(b => box(0.1, 0.56, 0.1, PAL.white, a, 0, b))), ball(0.08, PAL.mustard, 0.56, 0.66, 0, 0)); return at(k, x, h(x, z), z, r); }; if (!S.snow) g.add(cow(6.6, -4.2, 2.6), cow(8.4, -2.6, 0.4), cow(3.6, -6.4, 0.2)); else g.add(at(snowman(t0), 6.4, h(6.4, -1.8), -1.8, -0.4));
      g.add(...scatter(rng, 8, [-15, 15, -6, 1], h, (x, z) => Math.abs(x) > 8.6, () => pine(ctx, rng, range(rng, 3.6, 6))), ...trim(ctx, h, (x, z) => z > 1.4 || x > 5.4, { tufts: 20, flowers: 26 }), ...scatter(rng, 6, [-10, 10, 1.6, 4.4], h, (x) => Math.abs(x) > 4, () => rock(rng, range(rng, 0.2, 0.5), 0x9a958f, S.snow)));
      const pk = c => group(box(0.42, 0.6, 0.28, c), box(0.32, 0.24, 0.1, tint(c, -0.08), 0, 0.08, 0.18), box(0.52, 0.15, 0.17, PAL.sage, 0, 0.6, 0)); g.add(at(pk(PAL.teal), -1.3, 0.05, 0.6, 0.4), at(pk(PAL.mustard), -1.8, 0.05, 0.3, -0.2)); const [sm, sa] = puffs({ x: -2.9, y: 4.5, z: -4.2, r: 0.22, rise: 2 }); g.add(sm);
      return finish(ctx, g, {
        marks: { main: mark(-0.1, -1.07, 0, 'sit', -0.0), others: [mark(0.75, -1.07, -0.1, 'sit', 0.0), mark(2.2, 0.6, -0.9, 'stand', 0.05), mark(-1.9, 1.2, 0.8), mark(3.2, -0.5, -0.8, 'stand', 0.05), mark(-2.6, -0.8, 0.8, 'stand', 0.05), mark(4.6, 1, -1.1)] },
        lights: lit ? [{ x: -3, y: 2.2, z: -0.6, color: PAL.glow, intensity: 12, distance: 8 }, { x: 1.4, y: 2, z: 1.4, color: 0xffb27a, intensity: 6, distance: 8 }] : [],
        camera: { pos: [1.6, 2, 11.2], look: [-0.1, 1.75, 0] }, cameras: [{ name: 'CUCKOO CAM', pos: [-3.4, 2.4, 3.6], look: [0.4, 0.9, -0.8], fov: 34 }, { name: 'COWBELL CAM', pos: [4.4, 1.4, 3.6], look: [-0.2, 1, -0.8], fov: 34 }] }, [sa]);
    },
    /** Ridge path under a crag, rope bridge and waterfall. The rock face is right behind the mark, for climbers. */
    ctx => {
      const S = seasonal(ctx), { rng } = ctx, lit = ctx.night || ctx.dusk, R = S.id === 'desert' ? 0xc2835c : 0x968f88, n = noise(ctx.seed + 33);
      const h = (x, z) => { const gorge = 1 - smooth(1.3, 2.4, Math.abs(x - 5.4 + z * 0.1)); return n(x * 0.7, z * 0.7) * 0.04 * (1 - gorge) - gorge * 5 - smooth(2.6, 6, z) * 2.4 + away(x, z, 5, 10, 0, 0, 2, 1) * n(x * 0.3, z * 0.3) * 0.5; };
      const g = group(ground(ctx, { z0: -12, z1: 8, x0: -26, x1: 26, h, col: (x, z, y) => (y < -0.5 ? tint(R, -0.07) : S.snow ? S.ground : n(x * 0.8, z * 0.8) > 0.2 ? R : S.ground2) }), ridges(ctx, [{ z: -100, base: -8, h: 42, color: 0x8398b3, fade: 0.7, freq: 0.03, peak: 1.6, snow: 0.5, step: 3.4 }, { z: -64, base: -8, h: 22, color: 0x5b7d8c, fade: 0.38, freq: 0.05, peak: 1.3 }], 220));
      // crag: a wall of tilted slabs with holds
      const F = new Facets(), cols = 15, rows = 6, P0 = (i, k) => { const x = -10.5 + i * 0.86, y = k * 1.35 - 0.2; return [x + (hash(i, k, 3) - 0.5) * 0.4, y + (hash(i, k, 4) - 0.5) * 0.4, -1.75 - k * 0.12 + (k ? (hash(i, k, 5) - 0.6) * 0.75 : 0) - (i > 12 ? (i - 12) * 1.1 : 0)]; };
      for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) { const a = P0(i, k), b = P0(i + 1, k), c = P0(i + 1, k + 1), d = P0(i, k + 1), t = 0.92 + hash(i, k, 8) * 0.14, C = S.snowK > 0.4 && hash(i, k, 9) > 0.7 ? 0xe8edf0 : R; F.tri(a, b, c, C, t); F.tri(a, c, d, C, t * 0.97); } g.add(F.mesh());
      for (let i = 0; i < 16; i++) g.add(at(blob(0.09, [PAL.coral, PAL.butter, PAL.teal][i % 3], 0, 0, 0, rng), -1.6 + (i % 4) * 0.45 + rng() * 0.2, 0.5 + i * 0.26, -1.72 - i * 0.012)); g.add(beam([-0.9, 0.1, -1.4], [-0.75, 5.6, -2.0], 0.025, PAL.coral));
      // rope bridge to the right
      for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9, x = 3.6 + u * 3.6; g.add(box(0.3, 0.06, 1.0, tint(PAL.oak, (i % 3) * 0.02), x, 0.02 - Math.sin(u * Math.PI) * 0.28, 0.4)); } for (const z of [-0.1, 0.9]) { let p = null; for (let i = 0; i <= 8; i++) { const u = i / 8, q = [3.6 + u * 3.6, 0.98 - Math.sin(u * Math.PI) * 0.3, z]; if (p) g.add(beam(p, q, 0.035, PAL.sand), beam(q, [q[0], q[1] - 0.95, z], 0.018, PAL.sand)); p = q; } g.add(box(0.14, 1.2, 0.14, PAL.bark, 3.55, 0, z), box(0.14, 1.2, 0.14, PAL.bark, 7.3, 0, z)); }
      const fx = 6.4, fz = -5.4, fall = Array.from({ length: 5 }, (_, i) => { const b = live(box(0.18 + (i % 3) * 0.1, 1.1, 0.05, 0xf2f8f9, 0, 0, 0, { basic: true, opacity: 0.6 })); b.castShadow = false; g.add(b); return b; });
      g.add(box(1.5, 10.6, 0.1, ctx.night ? 0x5f7d98 : 0xb9d8e0, fx, -5, fz, { glow: 0.25 }), ...[-1, 1].flatMap(s => [0, 1, 2, 3].map(k => { const b = blob(1, tint(R, (hash(k, s + 2, 7) - 0.5) * 0.08), fx + s * (2.1 + hash(k, s + 2, 8) * 0.5), -3.6 + k * 2.6, fz - 0.3, rng); b.scale.set(1.7, 1.9, 1.1); return b; })), box(7, 10, 0.4, tint(R, -0.05), fx, -5, fz - 0.4)); const [mist, ma] = puffs({ x: fx, y: -1.4, z: fz + 0.6, r: 0.6, rise: 1.6, n: 5, color: PAL.white }); g.add(mist);
      g.add(at(rock(rng, 0.62, R, S.snow), 2.4, 0, -1.2), at(ball(1, tint(R, 0.03), 0, 0.1, 0, 1), 1.3, 0.1, 1.5)); g.children.at(-1).scale.set(0.7, 0.36, 0.42); g.children.at(-1).position.y = 0.1; g.add(at(rock(rng, 0.4, R, S.snow), -3.4, 0, -1.1), at(signPost(2), 3, 0, -0.75, -0.2), ...scatter(rng, 12, [-10, 10, -1, 2.5], h, (x, z) => Math.abs(x) > 3.4 && Math.abs(x - 5.4) > 2.6, () => rock(rng, range(rng, 0.2, 0.55), R, S.snow)), ...scatter(rng, 18, [-7, 3.4, -1, 2.6], h, (x, z) => Math.hypot(x, z) > 1.2, () => tuft(S.tuft, rng, 0.24)));
      for (const [x, z, H] of [[-8.2, 0.2, 3], [8.9, -1.6, 4.4], [10.5, -0.6, 3.6], [8.4, -4.4, 5]]) g.add(at(pine(ctx, rng, H), x, h(x, z) - 0.1, z)); const coil = ring3(0.2, PAL.coral); g.add(at(coil, -1.5, 0.05, 0.5)); function ring3(r, c) { const k = group(); for (let i = 0; i < 8; i++) { const a = i * 0.785; k.add(beam([Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a + 0.785) * r, 0.02, Math.sin(a + 0.785) * r], 0.07, c)); } return k; }
      const [fk, bf] = flock(ctx, 3, 4, 5, -14, 3); g.add(fk);
      return finish(ctx, g, {
        marks: { main: mark(-0.6, -0.55, 0.2), others: [mark(0.7, 0, -0.6), mark(1.3, 1.5, -0.3, 'sit'), mark(-2.3, 0.8, 0.9), mark(2.7, 0.7, -1), mark(-3.4, 0.2, 0.8), mark(-1.5, 1.8, 2.4)] },
        lights: lit ? [{ x: -0.6, y: 2, z: 2.2, color: ctx.night ? 0x9fb8ff : 0xffa870, intensity: 7, distance: 9 }] : [], camera: { pos: [1.6, 2, 11.2], look: [0.3, 1.9, 0] },
        cameras: [{ name: 'CARABINER CAM', pos: [-3.6, 3.4, 4], look: [-0.2, 0.9, -0.6], fov: 34 }, { name: 'BRIDGE CAM', pos: [4.2, 1.5, 3.4], look: [-0.5, 1.1, -0.5], fov: 34 }] },
        [bf, ma, t => fall.forEach((b, i) => { b.position.set(fx - 0.5 + i * 0.25, 4.4 - ((t * 3 + i * 1.9) % 8), fz + 0.08); })]);
    },
  ],

  lake: [
    /** Pebble shore with a boathouse, canoes and a bathing raft. */
    ctx => {
      const S = seasonal(ctx), { rng } = ctx, lit = ctx.night || ctx.dusk, n = noise(ctx.seed + 51), edge = x => -1.5 + n(x * 0.3) * 0.5 - smooth(4, 12, Math.abs(x)) * 1.5, h = (x, z) => { const d = z - edge(x); return d > 0 ? smooth(0, 5, d) * 0.12 + away(x, z, 6, 12) * (0.6 + n(x * 0.2, z * 0.2) * 0.5) : Math.max(-1.5, d * 0.5) + smooth(-26, -31, z) * 3.6; };
      const w = water(ctx, { x0: -42, x1: 42, z0: -32, z1: 1, y: -0.12, cell: 1.6, amp: S.ice ? 0 : 0.05, color: S.ice ? 0xcfe0e8 : 0x3f8794, reflect: S.ice ? 0.25 : 0.5, fine: 11 }), g = group(ground(ctx, { z0: -36, h, col: (x, z) => (z < -16 ? S.ground2 : z < edge(x) + 1.6 ? tint(0xb7ab95, n(x * 3, z * 3) * 0.05) : S.ground) }), w, vista(ctx));
      const bh = pick(rng, [PAL.brick, PAL.teal, PAL.denim]), house = group(box(3, 2.2, 3, bh), prism(3.6, 1.2, 3.5, S.snow ? PAL.snow : PAL.char, 0, 2.2, 0), box(1.7, 1.8, 0.06, PAL.white, 0, 0, 1.51), box(1.5, 1.65, 0.07, PAL.ink, 0, 0, 1.52), box(0.5, 0.5, 0.06, lit ? PAL.glow : PAL.sky, 0, 2.3, 1.72, { glow: lit ? 1 : 0.1 }), ...[-1.3, 1.3].map(x => box(0.12, 2.2, 0.06, PAL.white, x, 0, 1.52))); house.children[1].rotation.y = HP; g.add(at(house, -5.6, 0.1, -1.8, 0.4));
      for (let i = 0; i < 3; i++) { const b = at(rowboat([PAL.coral, PAL.butter, PAL.mint][i], i === 1), 3.4 + i * 1.5, 0.08, -0.5 + i * 0.5, 1.15 + i * 0.12); g.add(b); }
      for (let i = 0; i < 26; i++) { const x = range(rng, -8, 8), z = edge(x) + range(rng, -0.3, 1.4); g.add(at(rock(rng, range(rng, 0.08, 0.2), 0x9a978f, S.snow), x, h(x, z), z)); }
      g.add(at(logSeat(2.2), -0.1, 0.04, -0.4, 0.05), at(P.lamp({ h: 0.5, on: lit }), 1.4, 0.06, -0.5), at(group(slab(1.4, 1, PAL.coral, 0, 0.02, 0), slab(0.2, 1, PAL.cream, 0.3, 0.026, 0), box(0.4, 0.28, 0.3, PAL.honey, -0.4, 0.02, -0.2)), -2.9, 0.06, 1.2, 0.2));
      const raft = solid(group(...[0, 1, 2, 3, 4, 5].map(i => box(0.36, 0.1, 2, tint(PAL.oak, (i % 2) * 0.03), -1 + i * 0.4, 0, 0)), box(0.06, 0.9, 0.06, PAL.steel, 1, 0.1, 0.5), box(0.06, 0.9, 0.06, PAL.steel, 1, 0.1, 0.9), box(0.05, 0.05, 0.4, PAL.steel, 1, 0.9, 0.7))); g.add(raft);
      const swan = [0, 1].map(i => { const k = solid(group(ball(0.24, PAL.white, 0, 0.12, 0, 0), beam([0.18, 0.2, 0], [0.26, 0.55, 0], 0.07, PAL.white), beam([0.26, 0.55, 0], [0.38, 0.52, 0], 0.07, PAL.white), box(0.09, 0.04, 0.05, PAL.coral, 0.45, 0.5, 0))); g.add(k); return k; });
      g.add(at(leafTree(ctx, rng, 5.8, true), 7.8, h(7.8, 0.4), 0.4), ...scatter(rng, 14, [-24, 24, -35, -30], h, () => true, () => pine(ctx, rng, range(rng, 4, 7))), ...scatter(rng, 6, [-14, 14, -3, 3], h, (x) => Math.abs(x) > 8.4, () => pine(ctx, rng, range(rng, 4, 6.5))), ...trim(ctx, h, (x, z) => z > 1, { tufts: 20, flowers: 16, area: [-8, 8, 0.8, 5] })); if (S.ice) g.add(at(snowman(bh), 3.4, 0, 1.4, -0.4));
      return finish(ctx, g, {
        marks: { main: mark(-0.5, -0.4, 0.15, 'sit', 0.02), others: [mark(0.45, -0.4, -0.2, 'sit', 0.02), mark(1.9, 1, -0.8, 'stand', 0.09), mark(-2, 1.4, 0.8, 'stand', 0.1), mark(-2.6, 0, 0.8, 'stand', 0.05), mark(3, 1.9, -1.1, 'stand', 0.1), ...(S.ice ? [mark(0.9, -5, 0.2, 'stand', -0.1), mark(-2.4, -6, 0.3, 'stand', -0.1)] : [mark(0.9, -5.4, 0.2, 'stand', -1.17), mark(-2.6, -6.2, 0.3, 'stand', -1.17)])] },
        lights: lit ? [{ x: 1.4, y: 1, z: -0.2, color: PAL.glow, intensity: 10, distance: 7 }, { x: -4.6, y: 2.4, z: 0.6, color: PAL.glow, intensity: 7, distance: 7 }] : [],
        camera: { pos: [1.4, 2.1, 11], look: [0, 1.7, 0] }, cameras: [{ name: 'BOATHOUSE CAM', pos: [-3.4, 2, 3.8], look: [0.2, 0.9, -0.5], fov: 34 }, { name: 'OAR CAM', pos: [3.4, 1, 4], look: [-0.3, 1, -0.5], fov: 32 }] },
        [w.userData.tick, t => { raft.position.set(3.2, -0.12 + (S.ice ? 0 : Math.sin(t) * 0.03), -8.4); swan.forEach((k, i) => { const [x, r] = toAndFro(t, 0.12, 2); k.position.set(-1.5 + x + i * 0.8, -0.12, -8 - i * 0.7); k.rotation.y = r; k.visible = !S.ice; }); }]);
    },
    /** Lakeside promenade: willow, iron railing, pedal boats. */
    ctx => {
      const S = seasonal(ctx), { rng } = ctx, lit = ctx.night || ctx.dusk, n = noise(ctx.seed + 61), h = (x, z) => (z > -2.4 ? n(x * 0.5, z * 0.5) * 0.02 + smooth(2.5, 8, z) * 0.3 : -1.3 + smooth(-25, -30, z) * 3.8), w = water(ctx, { x0: -42, x1: 42, z0: -31, z1: -2.2, y: -0.45, cell: 1.6, amp: S.ice ? 0 : 0.045, color: S.ice ? 0xcfe0e8 : 0x47909c, reflect: 0.5, fine: 11 });
      const g = group(ground(ctx, { z0: -36, h, cell: 0.8, col: (x, z) => (z < -16 ? S.ground2 : z > -2.6 && z < 1.4 ? S.path : S.ground) }), w, vista(ctx), box(44, 1.4, 0.3, PAL.stone, 0, -1.36, -2.45), box(44, 0.1, 0.45, tint(PAL.stone, 0.06), 0, 0, -2.45));
      for (let x = -11; x <= 11; x += 1.1) if (Math.abs(x - 2.2) > 0.9) g.add(cyl(0.035, 0.05, 0.85, PAL.pine, x, 0.08, -2.4, 5)); for (const y of [0.5, 0.9]) g.add(box(12, 0.05, 0.05, PAL.pine, -4.7, y, -2.4), box(8.6, 0.05, 0.05, PAL.pine, 7.3, y, -2.4)); for (let i = 0; i < 9; i++) g.add(box(1.5, 0.07, 0.42, tint(PAL.oak, (i % 3) * 0.02), 2.2, 0, -2.6 - i * 0.45)); for (const z of [-3.6, -6]) for (const s of [-1, 1]) g.add(cyl(0.08, 0.08, 1.7, PAL.walnut, 2.2 + s * 0.78, -1.3, z, 6));
      const wil = group(cyl(0.16, 0.34, 2.6, PAL.bark, 0, 0, 0, 7)); for (let i = 0; i < 6; i++) { const a = i * 1.05, e = [Math.cos(a) * 1.5, 3.5, Math.sin(a) * 1.3]; wil.add(beam([0, 2.3, 0], e, 0.1, PAL.bark)); if (S.bare < 0.7) { wil.add(blob(0.8, tint(pick(rng, S.autumn > 0.5 ? [0xd9b04a, 0xc9a040] : S.green), 0.03), e[0], e[1], e[2], rng)); for (let k = 0; k < 4; k++) { const b = a + k * 0.32 - 0.5, r = 2 + (k % 2) * 0.3, L = 1.5 + ((i * 3 + k) % 4) * 0.35; wil.add(box(0.16, L, 0.05, tint(S.autumn > 0.5 ? 0xd9b04a : 0x86a860, (k % 2) * -0.05), Math.cos(b) * r, 3.5 - L, Math.sin(b) * r)); } } } g.add(at(sway(wil), -5.4, 0, -1.2));
      const boats = [PAL.white, PAL.butter, PAL.coral].map((c, i) => { const b = solid(group(box(1.7, 0.3, 0.4, c, 0, 0, 0.42), box(1.7, 0.3, 0.4, c, 0, 0, -0.42), box(1.3, 0.12, 0.9, tint(c, -0.06), -0.1, 0.28, 0), box(0.12, 0.45, 0.9, PAL.teal, -0.5, 0.4, 0), i === 0 && group(beam([0.8, 0.3, 0], [0.9, 1.1, 0], 0.13, c), box(0.3, 0.16, 0.16, c, 1.0, 1.08, 0), box(0.12, 0.06, 0.1, PAL.coral, 1.2, 1.1, 0)))); g.add(b); return b; });
      g.add(at(P.bench({ w: 1.9, color: PAL.sage }), -0.6, 0, -1.3, 0.06), at(P.bench({ w: 1.7, color: PAL.sage }), 5.2, 0, -1.2, -0.2), lampPost(1, -1.8, 0, lit), lampPost(-3, -1.8, 0, lit), lampPost(7.4, -1.8, 0, lit), at(group(cyl(0.2, 0.17, 0.7, PAL.pine, 0, 0, 0, 8), cyl(0.22, 0.22, 0.06, PAL.char, 0, 0.7, 0, 8)), 3.6, 0, -1.3), at(group(cyl(0.5, 0.4, 0.5, PAL.clay, 0, 0, 0, 9), ...[0, 1, 2, 3, 4, 5].map(i => ball(0.17, S.snow ? PAL.snow : pick(rng, S.flower), Math.cos(i) * 0.26, 0.6, Math.sin(i) * 0.26, 0))), 3.4, 0, 1.6), group(puddles(ctx, [[0.8, 0.9, 0.5], [-2.4, 0.4, 0.4], [3.6, 0.3, 0.45]], 0.03)));
      g.add(...scatter(rng, 15, [-24, 24, -34, -29], h, () => true, () => leafTree(ctx, rng, range(rng, 4, 6))), at(leafTree(ctx, rng, 5), 8.8, 0, 0.2), ...trim(ctx, h, (x, z) => z > 1.7, { tufts: 14, flowers: 20, area: [-8, 8, 1.6, 5] })); const [fk, bf] = flock(ctx, 4, 4, 4.6, -16, 3); g.add(fk);
      return finish(ctx, g, {
        marks: { main: mark(-1.05, -1.27, 0.06, 'sit'), others: [mark(-0.15, -1.3, -0.15, 'sit'), mark(1.3, 0.2, -0.7), mark(-2.4, 0.5, 0.8), mark(4.8, -1.14, -0.2, 'sit'), mark(2.4, -0.6, -0.9), mark(3, 0.9, -1), mark(-3.8, 0.4, 0.9), mark(3.9, -9, -0.1, 'stand', S.ice ? -0.43 : -1.5), mark(-5, -8.6, 0.2, 'stand', S.ice ? -0.43 : -1.5)] },
        lights: lit ? [{ x: 1.4, y: 2.8, z: -0.9, color: PAL.glow, intensity: 12, distance: 9 }, { x: -2.6, y: 2.8, z: -0.9, color: PAL.glow, intensity: 12, distance: 9 }] : [],
        camera: { pos: [1.8, 2.1, 11], look: [0, 1.75, 0] }, cameras: [{ name: 'WILLOW CAM', pos: [-4, 2.4, 3.4], look: [-0.3, 0.9, -1.2], fov: 34 }, { name: 'SWAN BOAT CAM', pos: [3.4, 1.3, 3.2], look: [-0.7, 1, -1.2], fov: 34 }] },
        [w.userData.tick, bf, t => boats.forEach((b, i) => { const q = S.ice ? 0 : 1, [x, r] = toAndFro(t, 0.1, 2); b.position.set(4.6 + i * 1.6 + (i ? 0 : q * x - 6), -0.5 + q * Math.sin(t * 1.1 + i) * 0.03, i ? -4.4 : -7.4); b.rotation.y = i ? 0.3 : q * r; })]);
    },
  ],

  festival: [
    /** Village fair: wagon stage, hay bales, maypole and pennants. */
    ctx => {
      const { S, h, g, rng, lit } = land(ctx, { r0: 8, r1: 15, amp: 0.8, rise: 1.2, path: (x, z) => Math.hypot(x / 1.6, z - 0.4) < 2.6 }), acc = pick(rng, [[PAL.coral, PAL.butter, PAL.teal], [PAL.rose, PAL.mustard, PAL.sage], [PAL.wine, PAL.cream, PAL.denim]]), zs = -4.8, sx = -0.4;
      const cart = group(box(5.4, 0.12, 2.4, PAL.oak, 0, 0.87, 0), box(5.4, 0.3, 0.08, acc[0], 0, 0.6, 1.18), ...Array.from({ length: 9 }, (_, i) => box(0.3, 0.3, 0.09, PAL.cream, -2.4 + i * 0.6, 0.6, 1.181)), ...[-1, 1].flatMap(s => [box(0.1, 2.3, 0.1, PAL.walnut, s * 2.6, 0.95, -1.1), box(0.1, 2.3, 0.1, PAL.walnut, s * 2.6, 0.95, 1.05)]), box(5.4, 2.1, 0.06, acc[2], 0, 1.05, -1.15), prism(6, 0.9, 2.9, acc[0], 0, 3.2, 0));
      for (const s of [-1, 1]) for (const z of [-1, 1.02]) { const w = cyl(0.44, 0.44, 0.1, PAL.bark, s * 1.8, 0.44, z + 0.14, 10); w.rotation.x = HP; cart.add(w); const u = cyl(0.12, 0.12, 0.14, acc[1], s * 1.8, 0.44, z + 0.16, 8); u.rotation.x = HP; cart.add(u); } for (let i = 0; i < 7; i++) cart.add(ball(0.12, acc[i % 3], -2.1 + i * 0.7, 2.7, -1.05, 0));
      g.add(at(cart, sx, 0, zs), at(micStand(), sx, 0.99, zs + 0.95), at(box(0.7, 0.6, 0.4, PAL.ink), sx + 1.9, 0.99, zs - 0.6));
      for (const [x, z, r] of [[-3.2, 0.1, 0.5], [3.2, 0.1, -0.5], [-4.6, 1.4, 1.1], [4.9, 1.5, -1.0]]) g.add(at(group(box(1.5, 0.46, 0.55, 0xdcb85e), box(1.52, 0.05, 0.12, tint(0xdcb85e, -0.1), 0, 0.2, 0.22), box(0.06, 0.47, 0.56, PAL.clay, -0.4, 0, 0), box(0.06, 0.47, 0.56, PAL.clay, 0.4, 0, 0)), x, 0, z, r)); g.add(at(hayBale(), 7.4, 0, -4.4, 0.4), at(hayBale(), 8.7, 0, -4, 0.2), at(hayBale(), 8.1, 1.1, -4.2, 0.3));
      const pole = [5.6, -5.6]; g.add(cyl(0.07, 0.09, 5, PAL.white, pole[0], 0, pole[1], 6), cyl(0.5, 0.5, 0.1, acc[0], pole[0], 4.7, pole[1], 9)); for (let i = 0; i < 8; i++) { const a = i * 0.785; g.add(beam([pole[0] + Math.cos(a) * 0.45, 4.7, pole[1] + Math.sin(a) * 0.45], [pole[0] + Math.cos(a) * 1.9, 0.9, pole[1] + Math.sin(a) * 1.3], 0.045, acc[i % 3])); }
      g.add(crowd(rng, Array.from({ length: 8 }, (_, i) => [pole[0] + Math.cos(i * 0.785) * 2.1, 0, pole[1] + Math.sin(i * 0.785) * 1.4, -i * 0.785 - HP]), { arms: 1 }), crowd(rng, Array.from({ length: 11 }, () => [sx + range(rng, -2.8, 2.8), 0, range(rng, -3.1, -2.4), Math.PI + rng() - 0.5]), { arms: 0.4 }));
      for (const [a, b] of [[[-7.6, 3.4, -2.6], [sx - 2.6, 3.3, zs + 1]], [[sx + 2.6, 3.3, zs + 1], [7.4, 3.4, -2]], [[-7.6, 3.4, -2.6], [-6.6, 3.2, 2.4]]]) g.add(bunting(a, b, 12, 0.4, acc)); for (const [x, z] of [[-7.6, -2.6], [7.4, -2], [-6.6, 2.4]]) g.add(cyl(0.05, 0.06, 3.5, PAL.white, x, 0, z, 5)); if (lit) g.add(bulbs([-7.6, 3.2, -2.6], [7.4, 3.2, -2], 22, 0.7, [PAL.glow, PAL.butter], 0.07, 1.3));
      const st = group(box(2.2, 0.95, 0.9, PAL.oak), box(2.3, 0.07, 1.05, PAL.cream, 0, 0.95, 0), ...[0, 1, 2, 3].map(i => group(cyl(0.15, 0.13, 0.05, PAL.white, -0.75 + i * 0.5, 1.02, 0.1, 9), cyl(0.12, 0.13, 0.12, [PAL.clay, PAL.honey, PAL.wine, PAL.butter][i], -0.75 + i * 0.5, 1.06, 0.1, 9))), ...[-1.05, 1.05].map(x => box(0.07, 2.2, 0.07, PAL.white, x, 0, -0.35)), prism(2.6, 0.5, 1.5, acc[1], 0, 2.2, 0)); g.add(at(st, -6.6, 0, -1.2, 0.7));
      g.add(...glade(ctx, h, (x, z) => z < -11 || Math.abs(x) > 11, 13), ...trim(ctx, h, (x, z) => Math.hypot(x / 1.6, z) > 3, { tufts: 16, flowers: 18 }));
      return finish(ctx, g, {
        marks: { main: mark(-0.5, 0.5, 0.3), others: [mark(0.6, 0.35, -0.4), mark(-3.5, 0.26, 0.5, 'sit'), mark(-2.85, -0.1, 0.5, 'sit'), mark(3.2, 0.1, -0.5, 'sit'), mark(1.9, 1.3, -0.8), mark(-1.8, 1.4, 0.7), mark(sx, zs + 0.45, 0, 'stand', 0.99), mark(sx - 1.4, zs + 0.2, 0.2, 'stand', 0.99), mark(sx + 1.3, zs + 0.3, -0.2, 'stand', 0.99), mark(4.4, -1.5, 0.4), mark(-5.6, -0.2, 0.9)] },
        lights: [{ x: sx, y: 2.7, z: zs + 1.2, color: 0xffc98a, intensity: 13, distance: 8, always: lit }, { x: 0, y: 2.8, z: 1.6, color: PAL.glow, intensity: lit ? 9 : 0, distance: 8 }],
        camera: { pos: [0.8, 2, 11.8], look: [0, 1.85, -0.6] }, cameras: [{ name: 'PIE STALL CAM', pos: [-4.9, 1.8, 3.6], look: [0, 1.1, -0.4], fov: 36 }, { name: 'MAYPOLE CAM', pos: [4.4, 2.8, 4.2], look: [-0.7, 1, -0.6], fov: 34 }] });
    },
    /** Night market: food trucks, long tables, a ferris wheel. */
    ctx => {
      const { S, h, g, rng, lit } = land(ctx, { r0: 9, r1: 16, amp: 0.6, rise: 0.8, col: (x, z) => (Math.abs(x) < 9 && z > -5.4 && z < 3.4 && !seasonal(ctx).snow ? tint(0xb59f7c, noise(4)(x, z) * 0.02) : null) }), acc = pick(rng, [[PAL.neon, PAL.butter, PAL.sky], [PAL.coral, PAL.mint, PAL.mustard]]);
      const truck = (c, x, z, r, sgn) => { const k = group(makeVehicle({ type: 'van', color: c, wear: 0.2 }, { night: false })); k.add(box(2.1, 0.85, 0.04, PAL.ink, -0.95, 1.12, 0.93), box(2, 0.75, 0.03, lit ? PAL.glow : 0xcdb896, -0.95, 1.17, 0.945, { glow: lit ? 1.1 : 0.1 }), box(2.2, 0.06, 0.4, PAL.oak, -0.95, 1.08, 1.1), ...[0, 1, 2, 3, 4, 5].map(i => { const b = box(0.37, 0.05, 1.0, i % 2 ? PAL.cream : acc[0], -1.85 + i * 0.37, 2.12, 1.32); b.rotation.x = 0.25; return b; }), at(sign(sgn, 0.07, acc[1], { glow: lit ? 1.2 : 0.2 }), -0.95, 2.3, 0.86)); return at(k, x, 0, z, r); };
      g.add(truck(PAL.teal, -4.7, -3, 0.32, 'TACOS'), truck(PAL.coral, 4.9, -3.1, -0.32, 'NOODLE'));
      const table = (x, z, r) => at(picnicTable(PAL.sand), x, 0, z, r); g.add(table(-3, 0.5, 0.15), table(3.1, 0.4, -0.12)); for (const [x, z] of [[-3.3, 0.45], [-2.6, 0.6], [2.8, 0.5], [3.5, 0.3]]) g.add(at(cyl(0.1, 0.07, 0.09, pick(rng, acc), 0, 0, 0, 8), x, 0.77, z), ball(0.06, PAL.honey, x, 0.87, z, 0));
      // stage at the back for the band
      const zs = -6.4; g.add(box(3.8, 0.95, 2.2, PAL.plum, 0, 0, zs), box(3.9, 0.06, 2.3, PAL.walnut, 0, 0.93, zs), box(3.8, 2.4, 0.08, 0x352b45, 0, 0.95, zs - 1.05), at(micStand(), 0, 0.99, zs + 0.8), at(drumKit(acc[0]), 0, 0.99, zs - 0.5), box(4.2, 0.1, 0.1, PAL.steel, 0, 3.5, zs + 0.9), ...[-2, 2].map(x => box(0.1, 3.5, 0.1, PAL.steel, x, 0, zs + 0.9))); for (let i = 0; i < 5; i++) g.add(box(0.2, 0.18, 0.2, acc[i % 3], -1.6 + i * 0.8, 3.3, zs + 0.95, { glow: lit ? 1.2 : 0.2 }));
      const R = 4.4, wheel = group(); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, b = a + Math.PI / 6, p = [Math.cos(a) * R, Math.sin(a) * R], q = [Math.cos(b) * R, Math.sin(b) * R]; wheel.add(beam([p[0], p[1], 0], [q[0], q[1], 0], 0.12, PAL.cream), i % 2 ? group() : beam([0, 0, 0], [p[0], p[1], 0], 0.07, PAL.fog), ball(0.14, acc[i % 3], p[0], p[1], 0.12, 0, { glow: lit ? 1.4 : 0.3 })); } fuse(wheel); solid(wheel); wheel.position.set(10.4, 5.6, -16); g.add(wheel, beam([8.6, 0, -16.4], [10.4, 5.6, -16.4], 0.25, PAL.teal), beam([12.2, 0, -16.4], [10.4, 5.6, -16.4], 0.25, PAL.teal));
      const cabs = Array.from({ length: 6 }, (_, i) => { const c = solid(group(box(0.9, 0.55, 0.7, acc[i % 3], 0, -1, 0), prism(1.1, 0.35, 0.9, PAL.cream, 0, -0.15, 0), box(0.06, 0.7, 0.06, PAL.steel, 0, -0.6, 0))); g.add(c); return c; });
      for (const [x, z] of [[-8.4, 1], [8.4, 1], [-1.5, -3.8], [1.7, -3.8]]) g.add(cyl(0.05, 0.06, 3.6, PAL.char, x, 0, z, 5)); for (const [a, b] of [[[-8.4, 3.5, 1], [-1.5, 3.5, -3.8]], [[-1.5, 3.5, -3.8], [1.7, 3.5, -3.8]], [[1.7, 3.5, -3.8], [8.4, 3.5, 1]]]) g.add(bulbs(a, b, 14, 0.55, [PAL.glow, acc[0], PAL.butter], 0.075, lit ? 1.3 : 0.5));
      g.add(crowd(rng, Array.from({ length: 12 }, () => [range(rng, -2.4, 2.4), 0, range(rng, -4.8, -3.7), Math.PI + rng() - 0.5]), { arms: 0.5 }), at(group(cyl(0.24, 0.2, 0.75, PAL.pine, 0, 0, 0, 8), cyl(0.26, 0.26, 0.06, PAL.char, 0, 0.75, 0, 8)), 1.2, 0, -1.6), ...glade(ctx, h, (x, z) => z < -12 && Math.abs(x - 10) > 4 || Math.abs(x) > 13, 11), group(puddles(ctx, [[0.4, 1.8, 0.6], [-1.6, 2.2, 0.4], [2, 1.9, 0.4]], 0.03)));
      return finish(ctx, g, {
        marks: { main: mark(-0.4, 0.5, 0.25), others: [mark(0.7, 0.35, -0.45), mark(-3.4, -0.25, 0.1, 'sit', 0), mark(-2.6, -0.15, 0.1, 'sit', 0), mark(2.7, -0.3, -0.1, 'sit', 0), mark(3.5, -0.4, -0.1, 'sit', 0), mark(1.7, 1.6, -0.8), mark(-1.6, 1.6, 0.8), mark(0, zs + 0.45, 0, 'stand', 0.99), mark(-1.2, zs + 0.3, 0.2, 'stand', 0.99), mark(1.2, zs + 0.3, -0.2, 'stand', 0.99), mark(5.6, 0.7, -1)] },
        lights: [{ x: -3.8, y: 2, z: -0.8, color: 0xffb870, intensity: lit ? 12 : 3, distance: 8, always: lit }, { x: 3.8, y: 2, z: -0.8, color: 0xffb870, intensity: lit ? 12 : 3, distance: 8, always: lit }, { x: 0, y: 3, z: 1.6, color: acc[0], intensity: lit ? 8 : 0, distance: 8 }],
        camera: { pos: [-0.6, 2.1, 12], look: [0, 1.95, 0] }, cameras: [{ name: 'TACO CAM', pos: [-4.6, 2.2, 3.9], look: [0, 1, 0], fov: 36 }, { name: 'LANTERN CAM', pos: [4.6, 3, 4.6], look: [-0.5, 0.9, 0], fov: 34 }] },
        [t => { const a0 = t * 0.12; wheel.rotation.z = a0; cabs.forEach((c, i) => { const a = a0 + i * Math.PI / 3; c.position.set(10.4 + Math.cos(a) * R, 5.6 + Math.sin(a) * R, -15.8); }); }]);
    },
  ],

  zoo: [
    /** Penguin pool with fake ice, a glass wall and feeding time. */
    ctx => {
      const flip = ctx.rng() < 0.5 ? -1 : 1, { S, h, g, rng, lit } = land(ctx, { r0: 9, r1: 15, amp: 0.8, rise: 1.4, col: (x, z) => (z > -1.9 && z < 2.6 ? seasonal(ctx).path : z > -8.4 && z < -1.8 && Math.abs(x) < 8.4 ? 0xd9e6ea : null), bump: (x, z, y) => (z < -2.2 && z > -5.4 && Math.abs(x) < 7.6 ? -1.1 : y) }), ICE = [0xe6f0f3, 0xd2e4ea, 0xc3dbe4];
      const w = water(ctx, { x0: -7.7, x1: 7.7, z0: -5.6, z1: -2.1, y: 0.1, cell: 0.9, amp: 0.03, color: 0x4aa3b8, reflect: 0.25 }); g.add(w, box(15.8, 0.42, 0.24, PAL.stone, 0, -0.02, -2), box(15.8, 0.75, 0.05, 0xd5ecf0, 0, 0.4, -2, { opacity: 0.22 })); for (let x = -7.8; x <= 7.8; x += 1.95) g.add(box(0.08, 0.85, 0.12, PAL.steel, x, 0.35, -2)); g.add(box(15.8, 0.06, 0.12, PAL.steel, 0, 1.18, -2));
      for (let i = 0; i < 13; i++) { const x = -7.4 + i * 1.22, H = 0.8 + hash(i, 1, 12) * 1.9, b = blob(1, ICE[i % 3], x, H * 0.4, -6.4 - hash(i, 2, 12) * 1.2, rng); b.scale.set(1.1, H * 0.62, 0.9); g.add(b); } g.add(box(3.4, 0.35, 1.4, ICE[0], flip * 2.4, 0, -5.5), box(2.2, 0.75, 1.1, ICE[1], flip * 3.2, 0, -5.9), box(1.6, 0.25, 1, ICE[0], flip * -3.4, 0, -5.4), box(2.5, 0.2, 0.6, ICE[2], flip * -3.4, 0.0, -5));
      const pen = (s = 1) => at(group(ball(0.2, PAL.ink, 0, 0.32, -0.02, 1), ball(0.16, PAL.white, 0, 0.3, 0.07, 1), ball(0.12, PAL.ink, 0, 0.62, 0, 1), box(0.04, 0.04, 0.12, PAL.mustard, 0, 0.6, 0.13), box(0.07, 0.03, 0.12, PAL.mustard, -0.07, 0, 0.05), box(0.07, 0.03, 0.12, PAL.mustard, 0.07, 0, 0.05), box(0.05, 0.26, 0.12, PAL.ink, -0.2, 0.22, 0), box(0.05, 0.26, 0.12, PAL.ink, 0.2, 0.22, 0), ball(0.04, PAL.butter, 0.08, 0.6, 0.06, 0)), 0, 0, 0, 0, s);
      const movers = [0, 1, 2].map(i => { const p = solid(group(pen(1.15))); g.add(p); return p; }); for (const [x, y, z, r] of [[2.1, 0.35, -5.5, 0.3], [2.9, 0.75, -5.7, -0.2], [3.8, 0.75, -5.8, 0.5], [-3.3, 0.25, -5.3, 0.4], [-3.9, 0.25, -5.4, -0.4]]) g.add(at(group(pen(1.15)), flip * x, y, z, r)); const swim = solid(group(at(pen(1), 0, 0, 0))); swim.rotation.x = 1.3; g.add(swim);
      const board = group(box(1.4, 0.9, 0.06, PAL.teal, 0, 0.9, 0), box(0.08, 1, 0.08, PAL.walnut, -0.6, 0, 0), box(0.08, 1, 0.08, PAL.walnut, 0.6, 0, 0), at(sign('FEED 3', 0.045, PAL.cream), 0, 1.45, 0.05), box(0.9, 0.05, 0.02, PAL.cream, 0, 1.2, 0.04), box(0.6, 0.05, 0.02, PAL.cream, 0, 1.06, 0.04)); g.add(at(board, 3.6, 0, -1.2, -0.3), at(P.bench({ w: 1.9 }), -3.2, 0, -0.9, 0.4), at(group(cyl(0.18, 0.14, 0.3, PAL.steel, 0, 0, 0, 8), ball(0.08, PAL.sky, 0, 0.3, 0, 0), ball(0.07, PAL.steel, 0.07, 0.31, 0.03, 0)), 1.1, 0, -1.5));
      const ar = group(...[-1, 1].map(s => box(0.42, 3, 0.42, PAL.denim, s * 1.7, 0, 0)), box(4.1, 0.9, 0.3, PAL.navy, 0, 2.95, 0), at(sign('POLAR', 0.12, PAL.white, { glow: lit ? 1 : 0 }, 0.08), 0, 3.1, 0.18)); g.add(at(ar, flip * -6.4, 0, 0.4, flip * 0.55), at(parasol(PAL.coral), 6.3, 0, 0.2), at(group(box(1, 0.8, 0.6, PAL.mint, 0, 0.25, 0), box(1.06, 0.06, 0.66, PAL.white, 0, 1.05, 0), cone(0.12, 0.3, PAL.sand, 0.3, 1.1, 0.1, 6), ball(0.12, PAL.rose, 0.3, 1.45, 0.1)), 6.2, 0, -0.2, -0.4), lampPost(-1.4, -1.4, 0, lit), lampPost(5, -1.4, 0, lit));
      g.add(...glade(ctx, h, (x, z) => z < -9.5 || Math.abs(x) > 10, 14), ...trim(ctx, h, (x, z) => z > 3, { tufts: 8, flowers: 8 }), group(puddles(ctx, [[0.8, 1.2, 0.5], [-1.8, 0.8, 0.4], [2.8, 0.7, 0.4]], 0.03)));
      return finish(ctx, g, {
        marks: { main: mark(-0.4, 0, 0.2), others: [mark(0.7, -0.1, -0.4), mark(-3.55, -0.75, 0.4, 'sit'), mark(-2.8, -1.05, 0.4, 'sit'), mark(2.2, -0.9, Math.PI + 0.4), mark(-1.5, 1.3, 0.8), mark(1.9, 1.2, -0.9), mark(4.6, 0.2, -0.8), mark(-4.6, 1.5, 0.9)] },
        lights: lit ? [{ x: -0.6, y: 2.8, z: -0.4, color: PAL.glow, intensity: 12, distance: 9 }, { x: 0, y: 1.2, z: -4, color: 0x7fd0e0, intensity: 9, distance: 8, always: true }] : [],
        camera: { pos: [1, 2.2, 11.4], look: [0, 1.6, 0] }, cameras: [{ name: 'PENGUIN CAM', pos: [flip * 1.6, 1.5, -4.6], look: [-0.4, 1.35, 0.4], fov: 40 }, { name: 'FISH BUCKET CAM', pos: [3.6, 1.1, 3.6], look: [-0.4, 1.1, -0.4], fov: 34 }] },
        [w.userData.tick, t => { movers.forEach((p, i) => { p.position.set(flip * (0.9 + i * 0.75) + Math.sin(t * 0.3 + i) * 0.35, 0.35, -5.15); p.rotation.set(0, Math.sin(t * 0.3 + i) * 1.2, Math.sin(t * 5 + i) * 0.1); p.visible = Math.abs(p.position.x - flip * 2.4) < 1.5; }); swim.position.set(((t * 1.1) % 13) - 6.5, 0.02, -3.4); swim.rotation.set(HP - 0.1, 0, -HP); }]);
    },
    /** Monkey island and an aviary; goats who eat maps. */
    ctx => {
      const { S, h, g, rng, lit } = land(ctx, { r0: 9, r1: 15, amp: 0.8, rise: 1.4, col: (x, z) => (z > -1.7 && z < 2.8 ? seasonal(ctx).path : null), bump: (x, z, y) => { const d = Math.hypot((x + 1.4) / 1.45, z + 5.4); return d < 2 ? 0.35 * smooth(2, 1.5, d) + y * 0 : d < 3 ? -0.9 : y; } }), w = water(ctx, { x0: -6, x1: 3.2, z0: -8.6, z1: -2.2, y: -0.22, cell: 0.9, amp: 0.02, color: 0x5fa3a0, reflect: 0.3 }); g.add(w);
      for (let i = 0; i < 26; i++) { const a = i * 0.2417, x = -1.4 + Math.cos(a) * 4.55, z = -5.4 + Math.sin(a) * 3.12; g.add(at(rock(rng, 0.28, PAL.stone, S.snow), x, 0, z)); }
      const T = group(beam([-1.6, 0, 0], [-1.3, 3.6, 0], 0.22, PAL.bark), beam([1.5, 0, -0.3], [1.2, 3.1, -0.2], 0.2, PAL.bark), beam([-1.35, 3, 0], [1.25, 2.6, -0.2], 0.12, PAL.bark), beam([-1.4, 2.2, 0], [-2.4, 2.9, 0.3], 0.1, PAL.bark), box(1.2, 0.08, 0.9, PAL.oak, 1.3, 1.6, -0.2), blob(0.8, S.green[0], -1.3, 3.9, 0, rng), beam([-0.6, 2.85, 0], [-0.55, 1, 0.1], 0.04, PAL.sand), beam([0.5, 2.7, -0.1], [0.45, 1.3, 0], 0.04, PAL.sand)); const tyre = group(); for (let i = 0; i < 10; i++) { const a = i * 0.628; tyre.add(beam([Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0], [Math.cos(a + 0.628) * 0.3, Math.sin(a + 0.628) * 0.3, 0], 0.13, PAL.ink)); } tyre.position.set(-0.55, 0.75, 0.1); T.add(tyre); g.add(at(T, -1.4, 0.3, -5.4));
      const mk = (c = 0x8a5a3c) => group(ball(0.17, c, 0, 0.2, 0, 0), ball(0.13, c, 0.02, 0.45, 0.03, 0), ball(0.08, PAL.sand, 0.02, 0.43, 0.12, 0), beam([-0.1, 0.15, -0.1], [-0.35, 0.45, -0.25], 0.04, c), beam([0.14, 0.28, 0.05], [0.26, 0.05, 0.16], 0.05, c), beam([-0.12, 0.28, 0.05], [-0.22, 0.02, 0.14], 0.05, c)); for (const [x, y, z, r] of [[-0.1, 1.98, -5.6, 0.2], [-1.4, 0.34, -4.2, -0.2], [-2.2, 0.34, -4.5, 0.6]]) g.add(at(mk(), x, y, z, r, 1.2)); const swinger = solid(group(at(mk(0x7a4f34), 0, -1.35, 0, 0, 1.2), box(0.03, 0.75, 0.03, PAL.sand, 0, -0.75, 0))); swinger.position.set(-0.9, 3, -5.5); g.add(swinger);
      // aviary dome
      const av = group(), ar = 2.5; for (let i = 0; i < 8; i++) { const a = i * 0.785, b = a + 0.785; for (let k = 0; k < 3; k++) { const e = k * 0.5236, f = e + 0.5236, p = (q, u) => [Math.cos(q) * Math.cos(u) * ar, Math.sin(u) * ar * 1.25, Math.sin(q) * Math.cos(u) * ar]; av.add(beam(p(a, e), p(a, f), 0.045, PAL.pine), k ? beam(p(a, e), p(b, e), 0.04, PAL.pine) : group()); } } av.add(cyl(ar, ar + 0.05, 0.3, PAL.stone, 0, 0, 0, 8), beam([0, 0, 0], [0.2, 2.2, 0], 0.12, PAL.bark), beam([0.1, 1.5, 0], [1.1, 2, 0.2], 0.07, PAL.bark), beam([0.15, 1.8, 0], [-0.9, 2.3, 0.3], 0.07, PAL.bark)); for (const [x, y, c] of [[0.7, 1.86, PAL.coral], [-0.6, 2.15, PAL.teal], [1, 2, PAL.butter]]) av.add(ball(0.13, c, x, y + 0.13, 0.2, 0), box(0.05, 0.3, 0.05, tint(c, -0.08), x, y - 0.2, 0.15), ball(0.08, tint(c, 0.05), x, y + 0.3, 0.24, 0)); g.add(at(av, 6.1, 0, -4.8));
      // goats behind a low fence, keeper's barrow
      for (let x = -9.4; x < -4.6; x += 0.8) g.add(box(0.09, 0.7, 0.09, PAL.white, x, 0, -1.2)); g.add(box(4.9, 0.07, 0.05, PAL.white, -7.2, 0.5, -1.2), box(4.9, 0.07, 0.05, PAL.white, -7.2, 0.25, -1.2)); for (const [x, z, r, c] of [[-6.2, -1.9, -1.4, PAL.cream], [-7.8, -2.5, 0.4, PAL.walnut]]) g.add(at(group(box(0.7, 0.36, 0.3, c, 0, 0.36, 0), box(0.24, 0.22, 0.18, c, 0.42, 0.62, 0), box(0.05, 0.18, 0.04, PAL.stone, 0.38, 0.82, 0.05), box(0.05, 0.18, 0.04, PAL.stone, 0.38, 0.82, -0.05), box(0.05, 0.12, 0.05, PAL.white, 0.52, 0.52, 0), ...[-0.25, 0.25].flatMap(a => [-0.1, 0.1].map(b => box(0.06, 0.38, 0.06, c, a, 0, b)))), x, 0, z, r));
      g.add(at(P.bench({ w: 1.9 }), 3.4, 0, -0.9, -0.35), at(signPost(3), -3.3, 0, -0.9, 0.2), at(group(box(1.7, 0.6, 0.12, PAL.pine), at(sign('ZOO', 0.09, PAL.butter, { glow: lit ? 1 : 0 }), 0, 0.08, 0.08)), -7, 2.4, 0.2, 0.6), box(0.12, 2.6, 0.12, PAL.walnut, -7.6, 0, 0.5), box(0.12, 2.6, 0.12, PAL.walnut, -6.3, 0, -0.3), lampPost(2, -1.3, 0, lit));
      g.add(...glade(ctx, h, (x, z) => z < -10 || Math.abs(x) > 10.5, 13), ...scatter(rng, 7, [-10, 10, -9.5, -8.8], h, () => true, () => shrub(ctx, rng, 0.5)), group(puddles(ctx, [[0.6, 1.3, 0.5], [-2, 1.1, 0.4]], 0.03)), ...trim(ctx, h, (x, z) => z > 3.1, { tufts: 10, flowers: 10 }));
      return finish(ctx, g, {
        marks: { main: mark(-0.4, 0.1, 0.2), others: [mark(0.7, 0, -0.4), mark(3.05, -1.0, -0.35, 'sit'), mark(3.8, -0.74, -0.35, 'sit'), mark(-1.9, -0.9, Math.PI - 0.3), mark(1.9, 1.3, -0.9), mark(-2.2, 1.4, 0.8), mark(-5.4, 0.3, 0.6), mark(4.9, 0.9, -1.1)] },
        lights: lit ? [{ x: 1.6, y: 2.8, z: -0.2, color: PAL.glow, intensity: 13, distance: 10 }, { x: 5.6, y: 1.6, z: -3.6, color: PAL.glow, intensity: 7, distance: 7 }] : [],
        camera: { pos: [-0.8, 2.1, 11.6], look: [0, 1.75, 0] }, cameras: [{ name: 'BANANA CAM', pos: [-2.6, 2.6, -2.9], look: [-0.2, 1.1, 0.6], fov: 40 }, { name: 'PARROT CAM', pos: [4.6, 2.9, 3.6], look: [-0.4, 0.9, -0.4], fov: 34 }] }, [w.userData.tick, t => { swinger.rotation.z = Math.sin(t * 1.7) * 0.5; }]);
    },
  ],

  garden_center: [
    /** Outdoor nursery: rows of young trees, sheds, a gravel path. */
    ctx => {
      const { S, h, g, rng, lit } = land(ctx, { r0: 9, r1: 16, amp: 0.5, rise: 1, col: (x, z) => (Math.abs(x) < 8.6 && z > -7 && z < 3 ? (seasonal(ctx).snow ? 0xd8dde0 : tint(0xcdbd9b, noise(4)(x * 2, z * 2) * 0.025)) : null) }), acc = pick(rng, [PAL.coral, PAL.teal, PAL.mustard]);
      const potted = (x, z, k) => { const c = tint(PAL.clay, (k % 3) * 0.02), t = k % 3 === 0 ? group(cone(0.36, 1.5, S.pine, 0, 0.35, 0, 7)) : k % 3 === 1 ? group(cyl(0.03, 0.03, 0.9, PAL.bark, 0, 0.3, 0, 5), ball(0.38, S.bare > 0.6 ? 0x9a8f62 : S.autumn > 0.5 ? 0xdb8d3c : S.green[k % S.green.length], 0, 1.4, 0, 0)) : group(ball(0.36, S.snow ? PAL.snow : S.green[1], 0, 0.5, 0, 0), ...(S.snow ? [] : [0, 1, 2, 3].map(i => ball(0.08, pick(rng, S.flower), Math.cos(i * 1.6) * 0.26, 0.66 + (i % 2) * 0.1, Math.sin(i * 1.6) * 0.26, 0)))); return at(sway(group(cyl(0.23, 0.17, 0.32, c, 0, 0, 0, 7), t)), x, 0, z); };
      for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) if (Math.abs(-6 + i * 1.5) > 0.9 || r) g.add(potted(-6 + i * 1.5 + (r % 2) * 0.3, -2.3 - r * 1.35, i + r)); for (let r = 0; r < 3; r++) g.add(box(13.6, 0.06, 0.6, PAL.oak, 0.1, -0.03, -2.3 - r * 1.35));
      const table = (x, z, r) => { const b = group(box(2.2, 0.07, 0.9, PAL.oak, 0, 0.75, 0), ...[-1, 1].flatMap(s => [box(0.07, 0.75, 0.07, PAL.walnut, s, 0, 0.35), box(0.07, 0.75, 0.07, PAL.walnut, s, 0, -0.35)])); for (let i = 0; i < 15; i++) { const c = pick(rng, [PAL.coral, PAL.butter, PAL.rose, PAL.lilac, PAL.white]); b.add(box(0.26, 0.09, 0.2, PAL.char, -0.86 + (i % 5) * 0.43, 0.82, -0.27 + (i / 5 | 0) * 0.27), ball(0.12, PAL.leaf, -0.86 + (i % 5) * 0.43, 0.96, -0.27 + (i / 5 | 0) * 0.27, 0), ball(0.065, c, -0.8 + (i % 5) * 0.43, 1.06, -0.24 + (i / 5 | 0) * 0.27, 0)); } return at(b, x, 0, z, r); }; g.add(table(-4.2, 0.2, 0.25), table(4.1, 0.1, -0.25));
      const shed = group(box(2.8, 2.1, 2, PAL.sage), prism(3.3, 0.9, 2.6, S.snow ? PAL.snow : PAL.brick, 0, 2.1, 0), box(1.5, 0.9, 0.05, PAL.ink, -0.3, 1, 1.01), box(1.7, 0.08, 0.4, PAL.oak, -0.3, 0.92, 1.12), box(0.4, 0.3, 0.3, PAL.char, -0.7, 1, 1.05), at(sign('PLANTS', 0.06, PAL.cream, { glow: lit ? 0.9 : 0 }), -0.1, 2.05, 1.08)); g.add(at(shed, 7.4, 0, -3.8, -0.5));
      const barrow = group(box(0.9, 0.35, 0.6, acc, 0, 0.35, 0), beam([-0.4, 0.4, 0.25], [-1.1, 0.62, 0.28], 0.05, PAL.oak), beam([-0.4, 0.4, -0.25], [-1.1, 0.62, -0.28], 0.05, PAL.oak), beam([-0.3, 0.36, 0.22], [-0.35, 0, 0.22], 0.05, PAL.steel), beam([-0.3, 0.36, -0.22], [-0.35, 0, -0.22], 0.05, PAL.steel), ball(0.3, PAL.bark, 0, 0.62, 0, 0)), wh = cyl(0.2, 0.2, 0.1, PAL.ink, 0.6, 0.2, 0.05, 10); wh.rotation.x = HP; barrow.add(wh); g.add(at(barrow, 2, 0, -0.5, 0.5));
      for (let i = 0; i < 6; i++) g.add(at(box(0.75, 0.17, 0.5, i % 2 ? PAL.sage : PAL.honey), -7 + (i % 2) * 0.05, (i >> 1) * 0.17, 1 + (i % 2) * 0.55, rng() * 0.2)); g.add(at(P.bench({ w: 1.6, color: PAL.white }), -2.2, 0, -1.3, 0.1), at(group(cyl(0.5, 0.6, 0.12, PAL.stone, 0, 0, 0, 9), cyl(0.12, 0.2, 0.8, PAL.stone, 0, 0.1, 0, 7), cyl(0.5, 0.2, 0.18, PAL.stone, 0, 0.85, 0, 9), cyl(0.44, 0.44, 0.02, PAL.water, 0, 1.02, 0, 9)), -6.4, 0, -1), ...[0, 1, 2].map(i => at(group(cyl(0.1, 0.13, 0.22, [PAL.coral, PAL.denim, PAL.mustard][i], 0, 0, 0, 6), ball(0.09, 0xe8b993, 0, 0.3, 0, 0), cone(0.1, 0.22, [PAL.teal, PAL.coral, PAL.wine][i], 0, 0.34, 0, 6), cone(0.06, 0.12, PAL.white, 0, 0.17, 0.08, 5)), 2.9 + i * 0.35, 0, -1.2)));
      for (const x of [-7.6, 0, 7.6]) g.add(cyl(0.05, 0.06, 3, PAL.walnut, x, 0, -1.6, 5)); g.add(bulbs([-7.6, 2.9, -1.6], [0, 2.9, -1.6], 12, 0.35, [PAL.glow], 0.06, lit ? 1.3 : 0.4), bulbs([0, 2.9, -1.6], [7.6, 2.9, -1.6], 12, 0.35, [PAL.glow], 0.06, lit ? 1.3 : 0.4), ...glade(ctx, h, (x, z) => z < -9, 11), group(puddles(ctx, [[0.8, 1.5, 0.5], [-1.9, 1.3, 0.4]], 0.03)));
      return finish(ctx, g, {
        marks: { main: mark(-0.5, 0.4, 0.25), others: [mark(0.65, 0.2, -0.45), mark(-2.6, 1.3, 0.8), mark(-2.2, -1.27, 0.1, 'sit'), mark(3, 1.2, -0.8), mark(-4, 1.3, 0.6), mark(4.6, 1.4, -1), mark(6.3, -1.8, -0.5)] },
        lights: lit ? [{ x: -2, y: 2.5, z: 0.4, color: PAL.glow, intensity: 13, distance: 9 }, { x: 4, y: 2.5, z: 0.4, color: PAL.glow, intensity: 11, distance: 8 }] : [],
        camera: { pos: [1.2, 2.2, 11.2], look: [0, 1.5, 0] }, cameras: [{ name: 'GNOME CAM', pos: [3.2, 0.7, 3.4], look: [-0.5, 1.1, 0], fov: 34 }, { name: 'SCARECROW CAM', pos: [-4.6, 2.8, 4], look: [0, 0.9, 0], fov: 34 }] });
    },
    /** The indoor shop: seed racks, tools, a till, houseplants on a pallet. */
    ctx => {
      const { rng } = ctx, S = seasonal(ctx), lit = ctx.night || ctx.dusk, g = group(slab(12.4, 6.6, 0xb8ab98, 0, 0, 0), box(12.4, 0.3, 6.6, 0x8d8474, 0, -0.36, 0)), Z = -3.2, acc = pick(rng, [PAL.coral, PAL.teal, PAL.mustard]);
      for (let i = 0; i < 9; i++) g.add(slab(0.03, 6.6, 0xa89b88, -5.6 + i * 1.4, 0.006, 0)); g.add(box(12.4, 3.4, 0.16, 0x9db38a, 0, 0, Z - 0.08), box(0.16, 3.4, 6.4, 0x94aa82, -6.2, 0, 0), box(0.16, 3.4, 6.4, 0x94aa82, 6.2, 0, 0), box(12.4, 0.9, 0.05, PAL.white, 0, 0, Z + 0.02));
      for (const x of [-4.2, 0, 4.2]) g.add(at(P.windowPane({ w: 1.7, h: 0.8, sky: ctx.skyColor, night: ctx.night }), x, 2.3, Z)); g.add(box(12.2, 0.12, 0.12, PAL.walnut, 0, 3.3, -1.6), box(12.2, 0.12, 0.12, PAL.walnut, 0, 3.3, 0.4));
      const rack = (x, z, r) => { const k = group(box(1.5, 1.7, 0.12, PAL.oak, 0, 0.1, 0)); for (let j = 0; j < 5; j++) { k.add(box(1.5, 0.03, 0.16, PAL.walnut, 0, 0.25 + j * 0.3, 0.1)); for (let i = 0; i < 7; i++) k.add(box(0.15, 0.21, 0.02, pick(rng, [PAL.coral, PAL.butter, PAL.leaf, PAL.rose, PAL.sky, PAL.cream]), -0.6 + i * 0.2, 0.28 + j * 0.3, 0.12)); } return at(k, x, 0, z, r); }; g.add(rack(-3.9, -2.4, 0), rack(-5.5, -0.8, HP));
      const tools = group(box(2.4, 1.3, 0.05, PAL.cream, 0, 0.95, 0)); for (let i = 0; i < 7; i++) tools.add(box(0.05, 0.9, 0.05, PAL.oak, -1 + i * 0.33, 1.1, 0.05), i % 3 === 0 ? box(0.2, 0.26, 0.03, PAL.steel, -1 + i * 0.33, 1, 0.06) : i % 3 === 1 ? box(0.28, 0.05, 0.12, PAL.coral, -1 + i * 0.33, 1.05, 0.08) : box(0.16, 0.2, 0.03, PAL.teal, -1 + i * 0.33, 1.02, 0.06)); g.add(at(tools, 0.6, 0, Z + 0.06));
      const till = group(box(2.2, 0.95, 0.75, PAL.walnut), box(2.3, 0.06, 0.85, PAL.oak, 0, 0.95, 0), box(0.4, 0.28, 0.32, PAL.char, -0.5, 1.01, 0), box(0.3, 0.14, 0.02, PAL.screen, -0.5, 1.16, -0.17, { glow: 0.7 }), at(P.plant({ h: 0.5 }), 0.7, 1.01, 0), box(1.9, 0.5, 0.03, acc, 0, 0.25, 0.39)); g.add(at(till, 4, 0, -1.4, -0.25));
      const pallet = group(...[0, 1, 2, 3].map(i => box(2.6, 0.1, 0.26, PAL.oak, 0, 0.1, -0.52 + i * 0.34)), ...[-1.1, 0, 1.1].map(x => box(0.12, 0.1, 1.4, PAL.walnut, x, 0, 0))); for (let i = 0; i < 9; i++) pallet.add(at(P.plant({ h: range(rng, 0.5, 1.1), pot: pick(rng, [PAL.clay, PAL.cream, acc, PAL.denim]), leaf: pick(rng, [PAL.leaf, PAL.moss, PAL.pine]) }), -1 + (i % 5) * 0.5 + (i > 4 ? 0.25 : 0), 0.2, i > 4 ? 0.3 : -0.3)); g.add(at(pallet, -3.9, 0, 0.8, 0.12));
      for (const [x, z] of [[-1.6, -2.6], [2.5, -2.6]]) g.add(at(P.plant({ h: 1.9, pot: acc }), x, 0, z)); for (let i = 0; i < 6; i++) g.add(at(group(cyl(0.012, 0.012, 0.7, PAL.char, 0, 0.12, 0, 3), cyl(0.2, 0.1, 0.16, PAL.walnut, 0, 0, 0, 7), ball(0.2, PAL.leaf, 0, 0.18, 0, 0), ball(0.13, pick(rng, [PAL.rose, PAL.coral, PAL.butter]), 0.14, 0.08, 0.08, 0), ball(0.13, PAL.moss, -0.14, -0.02, 0.05, 0)), -5 + i * 2, 2.5, -1.6)); for (let i = 0; i < 4; i++) g.add(at(box(0.75, 0.17, 0.5, i % 2 ? PAL.sage : PAL.honey), 5.2, i * 0.17, 0.9, rng() * 0.25));
      g.add(at(group(cyl(0.22, 0.24, 0.2, PAL.stone, 0, 0, 0, 7), cyl(0.12, 0.15, 0.7, PAL.stone, 0, 0.2, 0, 6), ball(0.15, PAL.stone, 0, 1, 0, 0), beam([0.1, 0.8, 0], [0.35, 1.05, 0], 0.06, PAL.stone)), 2.4, 0, 0.9, -0.4), at(P.bench({ w: 1.4, color: acc }), -1.7, 0, -1.5, 0.1)); for (const x of [-3, 1, 4.6]) g.add(cyl(0.01, 0.01, 0.7, PAL.char, x, 2.6, 0.4, 3), cone(0.26, 0.2, acc, x, 2.45, 0.4, 8), ball(0.08, PAL.glow, x, 2.45, 0.4, 0, { glow: 1.2 }));
      return finish(ctx, g, { indoor: true,
        marks: { main: mark(0.4, 0.2, 0.2), others: [mark(1.5, -0.1, -0.5), mark(4.2, -2.3, -0.25), mark(-1.7, -1.47, 0.1, 'sit'), mark(-2.3, -0.4, 0.5), mark(-0.8, 1.2, 0.8), mark(3.4, 0.6, -0.9), mark(-0.6, -2.1, 0.2)] },
        lights: [{ x: -2.4, y: 2.3, z: 0.8, color: PAL.glow, intensity: 11, distance: 7, always: true }, { x: 2.8, y: 2.3, z: 0.8, color: PAL.glow, intensity: 11, distance: 7, always: true }],
        camera: { pos: [1.4, 2, 10.2], look: [0, 1.5, 0] }, cameras: [{ name: 'SEED RACK CAM', pos: [-3.4, 2.2, 3.2], look: [0.6, 1, -0.4], fov: 36 }, { name: 'TILL CAM', pos: [3.6, 1.9, 2.6], look: [0, 1.1, -0.3], fov: 36 }] });
    },
  ],
};
for (const [id, one] of Object.entries(SETS)) { const all = [one, ...(MORE[id] || [])]; SETS[id] = ctx => lensed(canWalk(ctx, id) ? walkWorld(ctx, id) : all[MORE[id] ? variant(ctx, all.length) : 0](ctx)); }

// ── instruments, shared with leisure.js ──
export function drumKit(c = PAL.coral) {
  const k = cyl(0.36, 0.36, 0.36, c, 0, 0.36, 0, 10); k.rotation.x = Math.PI / 2; k.position.set(0, 0.36, 0); const f = cyl(0.3, 0.3, 0.02, PAL.cream, 0, 0, 0, 10); f.rotation.x = Math.PI / 2; f.position.set(0, 0.36, 0.36);
  const cym = (x, y, z) => { const d = cyl(0.27, 0.27, 0.02, PAL.mustard, x, y, z, 9); d.rotation.z = x > 0 ? 0.18 : -0.18; return group(d, cyl(0.015, 0.015, y, PAL.steel, x, 0, z, 4)); };
  return group(k, f, cyl(0.17, 0.17, 0.2, c, -0.24, 0.76, 0.05, 8), cyl(0.17, 0.17, 0.2, c, 0.22, 0.76, 0.05, 8), cyl(0.22, 0.22, 0.4, c, 0.62, 0.15, -0.1, 8), cyl(0.2, 0.2, 0.16, PAL.cream, -0.6, 0.5, -0.1, 8), cym(-0.72, 1.12, 0.12), cym(0.7, 1.18, 0.1));
}
export function micStand() { return group(cyl(0.16, 0.18, 0.03, PAL.char, 0, 0, 0, 8), cyl(0.014, 0.014, 1.4, PAL.steel, 0, 0, 0, 4), beam([0, 1.38, 0], [0, 1.45, -0.14], 0.025, PAL.steel), ball(0.05, PAL.ink, 0, 1.46, -0.16, 0)); }
