// props.js — reusable low-poly furniture and scenery. Each returns a Group with its origin on the
// floor at the prop's centre, facing +z (towards the camera). Place with at(obj, x, y, z, ry).
import { THREE, PAL, box, cyl, cone, ball, prism, slab, beam, group, at, tint, pick, range } from './kit.js';

/** Cutaway room: floor, back wall and optional side walls. Open towards +z.
 *  Back wall inner face is z = -d/2; left inner face is x = -w/2. */
export function room({ w = 10, d = 6, h = 3.1, wall = PAL.cream, floor = PAL.oak, left = true, right = true, trim = PAL.white, planks = false } = {}) {
  const t = 0.16, g = group(box(w + 2 * t, 0.3, d + t, tint(floor, -0.12), 0, -0.301, -t / 2), slab(w, d, floor, 0, 0.001, 0));
  if (planks) for (let i = 1; i < w / 0.7; i++) g.add(slab(0.025, d, tint(floor, -0.05), -w / 2 + i * 0.7, 0.005, 0));
  g.add(box(w + 2 * t, h, t, wall, 0, 0, -d / 2 - t / 2), box(w, 0.13, 0.04, trim, 0, 0, -d / 2 + 0.02));
  const side = s => [box(t, h, d, tint(wall, -0.03), s * (w / 2 + t / 2), 0, 0), box(0.04, 0.13, d, trim, s * (w / 2 - 0.02), 0, 0)];
  if (left) g.add(...side(-1)); if (right) g.add(...side(1));
  return g;
}
/** Wall window. Set z to the wall's inner face. sky = ctx.skyColor. */
export function windowPane({ w = 1.5, h = 1.3, sky = PAL.sky, frame = PAL.white, curtains = null, night = false } = {}) {
  const g = group(box(w + 0.16, h + 0.16, 0.06, frame, 0, -0.08, 0.02), box(w, h, 0.04, sky, 0, 0, 0.05, { glow: night ? 0.25 : 0.75 }),
    box(0.05, h, 0.05, frame, 0, 0, 0.07), box(w, 0.05, 0.05, frame, 0, h / 2, 0.07), box(w + 0.3, 0.06, 0.2, frame, 0, -0.12, 0.1));
  if (curtains != null) for (const s of [-1, 1]) g.add(box(0.3, h + 0.5, 0.1, curtains, s * (w / 2 + 0.12), -0.3, 0.12));
  return g;
}
export function door({ color = PAL.walnut, frame = PAL.white } = {}) {
  return group(box(1.1, 2.2, 0.07, frame, 0, 0, 0.03), box(0.92, 2.08, 0.06, color, 0, 0, 0.06), ball(0.05, PAL.mustard, 0.34, 1, 0.13));
}
export function table({ w = 1.6, d = 0.9, h = 0.75, color = PAL.oak } = {}) {
  const g = group(box(w, 0.07, d, color, 0, h - 0.07, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.07, h - 0.07, 0.07, tint(color, -0.08), sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08)));
  return g;
}
/** Seat height 0.46. A character sits at the chair's origin facing the same way. */
export function chair({ color = PAL.walnut, seat = null } = {}) {
  const g = group(box(0.46, 0.06, 0.46, seat ?? color, 0, 0.4, 0), box(0.46, 0.5, 0.05, color, 0, 0.46, -0.2));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.05, 0.4, 0.05, tint(color, -0.06), sx * 0.2, 0, sz * 0.2));
  return g;
}
export function sofa({ w = 2.1, color = PAL.teal } = {}) {
  const k = tint(color, 0.05);
  return group(box(w, 0.32, 0.9, color, 0, 0.08, 0), box(w, 0.55, 0.24, color, 0, 0.35, -0.36), box(0.24, 0.5, 0.9, color, -w / 2, 0.1, 0), box(0.24, 0.5, 0.9, color, w / 2, 0.1, 0),
    box(w / 2 - 0.16, 0.12, 0.62, k, -w / 4 + 0.05, 0.38, 0.1), box(w / 2 - 0.16, 0.12, 0.62, k, w / 4 - 0.05, 0.38, 0.1));
}
/** Head at -z. Mattress top is y = 0.55. */
export function bed({ w = 1.6, l = 2.1, frame = PAL.walnut, blanket = PAL.denim, pillows = w > 1.2 ? 2 : 1 } = {}) {
  const g = group(box(w + 0.1, 0.3, l, frame, 0, 0.05, 0), box(w + 0.1, 0.95, 0.09, frame, 0, 0, -l / 2), box(w, 0.2, l - 0.08, PAL.white, 0, 0.35, 0), box(w + 0.06, 0.1, l * 0.62, blanket, 0, 0.49, l * 0.18));
  for (let i = 0; i < pillows; i++) g.add(box(0.55, 0.13, 0.34, PAL.white, pillows > 1 ? (i - 0.5) * w * 0.48 : 0, 0.55, -l / 2 + 0.3));
  return g;
}
export function shelf({ w = 1.3, h = 1.9, d = 0.32, rows = 4, color = PAL.walnut, rng = null, books = true } = {}) {
  const g = group(box(0.05, h, d, color, -w / 2, 0, 0), box(0.05, h, d, color, w / 2, 0, 0), box(w, h, 0.03, tint(color, -0.08), 0, 0, -d / 2));
  const cols = [PAL.coral, PAL.teal, PAL.mustard, PAL.navy, PAL.sage, PAL.cream, PAL.wine];
  for (let r = 0; r <= rows; r++) {
    const y = (r * (h - 0.05)) / rows; g.add(box(w, 0.05, d, color, 0, y, 0));
    if (r < rows && books && rng) for (let x = -w / 2 + 0.1; x < w / 2 - 0.12;) {
      const t = range(rng, 0.05, 0.1); if (rng() < 0.82) g.add(box(t, range(rng, 0.55, 0.8) * (h / rows - 0.06), d * 0.7, pick(rng, cols), x + t / 2, y + 0.05, 0)); x += t + 0.008;
    }
  }
  return g;
}
/** Floor lamp (h 1.6) or table lamp (h 0.5). Pair with a set light at the same spot. */
export function lamp({ h = 1.6, shade = PAL.butter, on = true } = {}) {
  const r = h > 1 ? 0.24 : 0.16;
  return group(cyl(r * 0.6, r * 0.7, 0.04, PAL.char), cyl(0.02, 0.02, h, PAL.char, 0, 0, 0, 5), cyl(r * 0.65, r, r * 1.3, shade, 0, h - r * 0.6, 0, 8, { glow: on ? 0.9 : 0 }));
}
export function plant({ h = 0.9, pot = PAL.clay, leaf = PAL.leaf } = {}) {
  const g = group(cyl(0.17, 0.12, 0.26, pot));
  for (let i = 0; i < 6; i++) { const a = i * 1.047, l = cone(0.09, h - 0.22, i % 2 ? leaf : tint(leaf, 0.06), 0, 0.22, 0, 4); l.rotation.set(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45); g.add(l); }
  return g;
}
export function tree({ h = 3.2, rng = null, leaf = PAL.leaf, trunk = PAL.bark } = {}) {
  const r = rng || (() => 0.5), g = group(cyl(0.09, 0.16, h * 0.5, trunk, 0, 0, 0, 6));
  for (let i = 0; i < 4; i++) { const b = ball(h * range(r, 0.17, 0.25), tint(leaf, range(r, -0.04, 0.05)), (r() - 0.5) * h * 0.3, h * (0.55 + i * 0.11), (r() - 0.5) * h * 0.3); b.rotation.set(r() * 3, r() * 3, 0); g.add(b); }
  return g;
}
export function pineTree({ h = 3.6, leaf = PAL.pine } = {}) {
  return group(cyl(0.09, 0.13, h * 0.25, PAL.bark, 0, 0, 0, 6), ...[0, 1, 2].map(i => cone(h * (0.26 - i * 0.055), h * 0.38, tint(leaf, i * 0.03), 0, h * (0.18 + i * 0.22), 0, 7)));
}
export function bush({ r = 0.45, leaf = PAL.moss } = {}) { return group(ball(r, leaf, 0, r * 0.6, 0), ball(r * 0.7, tint(leaf, 0.05), r * 0.8, r * 0.45, 0.1), ball(r * 0.6, tint(leaf, -0.03), -r * 0.75, r * 0.4, 0.05)); }
export function painting({ w = 0.9, h = 0.65, frame = PAL.walnut, a = PAL.sky, b = PAL.moss } = {}) {
  return group(box(w + 0.1, h + 0.1, 0.05, frame, 0, -0.05, 0.02), box(w, h, 0.03, a, 0, 0, 0.045), box(w, h * 0.38, 0.03, b, 0, 0, 0.05), ball(h * 0.12, PAL.butter, w * 0.22, h * 0.72, 0.05));
}
export function tv({ w = 1.2, on = true } = {}) { return group(box(w, w * 0.58, 0.07, PAL.ink, 0, 0, 0), box(w - 0.08, w * 0.58 - 0.08, 0.02, on ? PAL.screen : 0x15171c, 0, 0.04, 0.035, { glow: on ? 0.9 : 0 })); }
export function rug({ w = 2.6, d = 1.7, color = PAL.coral, edge = PAL.cream } = {}) { return group(slab(w, d, edge, 0, 0.018, 0), slab(w - 0.2, d - 0.2, color, 0, 0.024, 0)); }
export function bench({ w = 1.6, color = PAL.oak } = {}) { return group(box(w, 0.06, 0.45, color, 0, 0.42, 0), box(w, 0.3, 0.05, color, 0, 0.58, -0.22), box(0.07, 0.9, 0.42, PAL.char, -w / 2 + 0.12, 0, -0.02), box(0.07, 0.9, 0.42, PAL.char, w / 2 - 0.12, 0, -0.02)); }
export function streetLamp({ h = 3.4, on = false } = {}) { return group(cyl(0.05, 0.08, h, PAL.char, 0, 0, 0, 6), box(0.6, 0.06, 0.08, PAL.char, 0.25, h, 0), box(0.32, 0.1, 0.18, PAL.glow, 0.42, h - 0.1, 0, { glow: on ? 1.3 : 0.1 })); }
export function carBody({ color = PAL.coral } = {}) {
  const g = group(box(3.6, 0.55, 1.6, color, 0, 0.35, 0), box(1.9, 0.5, 1.42, tint(color, 0.05), -0.15, 0.9, 0), box(1.7, 0.36, 1.46, PAL.navy, -0.15, 0.95, 0), box(0.06, 0.14, 1.2, PAL.butter, 1.8, 0.6, 0, { glow: 0.5 }), box(0.06, 0.12, 1.2, PAL.wine, -1.8, 0.62, 0));
  for (const x of [-1.15, 1.15]) for (const z of [-0.78, 0.78]) { const w = cyl(0.33, 0.33, 0.2, PAL.ink, x, 0.33, z - 0.1, 10); w.rotation.x = Math.PI / 2; g.add(w); }
  return g;
}
export function house({ w = 4, d = 3, h = 2.4, wall = PAL.cream, roof = PAL.brick, lit = false } = {}) {
  const win = (x, y) => group(box(0.8, 0.8, 0.04, PAL.white, x, y, d / 2 + 0.02), box(0.66, 0.66, 0.04, lit ? PAL.glow : PAL.sky, x, y + 0.07, d / 2 + 0.04, { glow: lit ? 1 : 0.2 }));
  return group(box(w, h, d, wall), prism(w + 0.4, h * 0.6, d + 0.5, roof, 0, h, 0), box(0.4, 1, 0.4, tint(roof, -0.08), w * 0.28, h + 0.4, -0.3), box(0.75, 1.6, 0.06, PAL.teal, 0, 0, d / 2 + 0.03), win(-w * 0.3, 0.9), win(w * 0.3, 0.9));
}
export function building({ w = 3, h = 8, d = 3, color = PAL.sand, lit = 0, rng = null } = {}) {
  const g = group(box(w, h, d, color), box(w + 0.15, 0.2, d + 0.15, tint(color, -0.1), 0, h, 0)), r = rng || (() => 0.5);
  for (let y = 1; y < h - 0.8; y += 1.2) for (let x = -w / 2 + 0.5; x < w / 2 - 0.2; x += 0.8) { const on = r() < lit; g.add(box(0.42, 0.65, 0.04, on ? PAL.glow : PAL.navy, x, y, d / 2 + 0.01, { glow: on ? 1 : 0 })); }
  return g;
}
export function cloud({ s = 1, color = PAL.white } = {}) { return at(group(ball(0.6, color, 0, 0, 0, 1, { glow: 0.25 }), ball(0.42, color, 0.6, -0.08, 0, 1, { glow: 0.25 }), ball(0.45, color, -0.62, -0.06, 0.1, 1, { glow: 0.25 })), 0, 0, 0, 0, s); }
export function mug(color = PAL.coral) { return group(cyl(0.05, 0.045, 0.1, color, 0, 0, 0, 8)); }
export function bookStack(rng, n = 4) { const c = [PAL.coral, PAL.teal, PAL.mustard, PAL.navy, PAL.sage]; return group(...Array.from({ length: n }, (_, i) => at(box(0.24, 0.045, 0.17, pick(rng, c)), 0, i * 0.045, 0, rng() * 0.6))); }
/** A child seat that stands on a car seat (top 0.46), facing +z like the seat. Under five a shell with wings, later a booster. */
export function childSeat({ age = 2, color = PAL.teal } = {}) {
  const dark = tint(color, -0.12), back = age < 5 ? 0.6 : 0.68;
  return group(box(0.44, 0.09, 0.4, dark, 0, 0.44, 0.02), box(0.42, back, 0.07, color, 0, 0.5, -0.21),
    ...[-1, 1].flatMap(s => [box(0.05, age < 5 ? 0.2 : 0.1, 0.36, color, s * 0.215, 0.48, 0), box(0.05, 0.24, 0.17, dark, s * 0.2, 0.5 + back - 0.24, -0.12), age < 5 && box(0.035, 0.3, 0.02, PAL.char, s * 0.12, 0.68, -0.165)]));
}
export { beam };
