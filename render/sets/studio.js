// studio.js — the hosts' studio (never part of a life; ui/broadcast.js shows it) and the inside of an ambulance.
import { PAL, box, cyl, cone, ball, prism, beam, slab, group, at, live, range, tint } from '../kit.js';
import { building } from '../props.js';
import { sign } from './nature.js';
import { text, sign as plate } from './civic.js';

/** What is sold on show/advert now: set it before the set is built (ui/adverts.js has the list). */
export const onSale = { ad: null };
/** How the hosts' studio is decorated: a key of DECOR, or ''. Set it before the set is built. */
export const dressed = { decor: '' };
// on the desk (top at y 0.93, z 0.5), above the window and at the sides
const row = (n, w, f) => Array.from({ length: n }, (_, i) => f(-w / 2 + i * w / (n - 1), i)), garland = (cols, y = 3.45) => row(17, 9, (x, i) => at(prism(0.26, 0.3, 0.03, cols[i % cols.length]), x, y - 0.25 * Math.cos(i * Math.PI / 4) ** 2, -2.9));
const candle = (x, h, c = PAL.white, y = 0.93, z = 0.5) => group(cyl(0.03, 0.03, h, c, x, y, z, 6), ball(0.04, 0xffc36a, x, y + h + 0.05, z, 0, { glow: 2 }));
const heart = (c, s) => at(group(at(ball(0.2, c, -0.13, 0.32, 0, 1)), ball(0.2, c, 0.13, 0.32, 0, 1), at(cone(0.3, 0.36, c, 0, 0, 0, 8), 0, 0.28, 0)), 0, 0, 0, 0, s), balloons = cols => [-1, 1].flatMap(s => [0, 1, 2].map(i => group(ball(0.24, cols[(i + (s > 0 ? 1 : 0)) % cols.length], s * (2.9 + i * 0.34), 2.25 + (i % 2) * 0.42, -1.6, 1), box(0.012, 1.6, 0.012, PAL.white, s * (2.9 + i * 0.34), 0.6 + (i % 2) * 0.42, -1.6))));
const cakeOf = c => group(cyl(0.3, 0.3, 0.18, PAL.cream, 0, 0.93, 0.5, 12), cyl(0.31, 0.31, 0.05, c, 0, 1.1, 0.5, 12), cyl(0.18, 0.18, 0.13, PAL.cream, 0, 1.14, 0.5, 12), cyl(0.19, 0.19, 0.03, c, 0, 1.26, 0.5, 12), ...[-0.09, 0, 0.09].map(x => candle(x, 0.11, PAL.white, 1.29)));
const lights = (cols, y = 3.42) => row(19, 9.5, (x, i) => ball(0.07, cols[i % cols.length], x, y - 0.18 * (i % 3), -2.88, 0, { glow: 1.6 })), GAY = [0xe2553d, 0xf0c03e, 0x2b9f97, 0xd64f7c, 0x5f7fd0];
export const DECOR = {
  party: () => [garland(GAY), balloons(GAY), [-0.2, 0.2].map(x => group(cone(0.07, 0.16, 0xe8f0f4, x, 1.02, 0.5, 8, { opacity: 0.7 }), box(0.015, 0.1, 0.015, PAL.white, x, 0.93, 0.5)))],
  cake: () => [garland(GAY), balloons(GAY), cakeOf(0xd64f7c)],
  hearts: () => [row(9, 8, (x, i) => at(heart(i % 2 ? 0xd64f7c : 0xe2553d, 0.8), x, 2.95 + (i % 2) * 0.3, -2.85)), at(heart(0xe2553d, 0.7), 0, 0.93, 0.5)],
  flowers: () => [-1.95, 0, 1.95].map((x, k) => group(cyl(0.09, 0.07, 0.2, PAL.teal, x, 0.93, 0.5, 8), ...row(5, 0.34, (u, i) => ball(0.08, GAY[(i + k) % 5], x + u, 1.24 + (i % 2) * 0.1, 0.5, 0)), ball(0.13, PAL.sage, x, 1.12, 0.46, 0))),
  pie: () => [cyl(0.32, 0.24, 0.1, 0xb08357, 0, 0.93, 0.5, 14), cyl(0.29, 0.29, 0.03, 0x8a2f3d, 0, 1.03, 0.5, 14), [-0.14, 0, 0.14].map(x => box(0.05, 0.02, 0.5, 0xd9a86a, x, 1.055, 0.5)), at(text('3.14159265', 0.32, 0xffd98a, { glow: 1 }), 0, 3.05, -2.85)],
  odd: () => [at(group(cone(0.5, 0.5, 0xe2553d, 0, 0, 0, 8), cyl(0.02, 0.02, 0.8, PAL.walnut, 0, -0.5, 0, 5)), 2.95, 2.2, -1.6), at(prism(0.5, 0.35, 0.03, GAY[1]), 0, 3.3, -2.85), group(ball(0.13, 0xf0c03e, 0, 1.04, 0.5, 1), ball(0.08, 0xf0c03e, 0.07, 1.18, 0.55, 1), box(0.08, 0.02, 0.05, 0xe2813d, 0.15, 1.16, 0.57))],
  masks: () => [garland(GAY), row(5, 7, (x, i) => at(group(box(0.56, 0.24, 0.04, GAY[i]), ...[-0.14, 0.14].map(u => box(0.14, 0.09, 0.02, PAL.ink, u, 0.08, 0.025)), box(0.05, 0.3, 0.04, GAY[(i + 2) % 5], 0.3, 0.08, 0)), x, 2.75, -2.85)), row(3, 0.4, x => cone(0.1, 0.08, 0xd9a86a, x, 0.93, 0.5, 3))],
  eggs: () => [row(7, 1, (x, i) => { const e = ball(0.08, GAY[i % 5], x, 1.02, 0.5 + (i % 2) * 0.1, 1); e.scale.y *= 1.3; return e; }), group(ball(0.16, PAL.cream, 2.0, 1.07, 0.5, 1), ball(0.11, PAL.cream, 2.0, 1.28, 0.54, 1), box(0.04, 0.2, 0.03, PAL.cream, 1.95, 1.34, 0.52), box(0.04, 0.2, 0.03, PAL.cream, 2.05, 1.34, 0.52))],
  lanterns: () => row(7, 9, (x, i) => group(box(0.015, 0.4 + (i % 2) * 0.25, 0.015, PAL.ink, x, 3.4 - (i % 2) * 0.25, -2.6), ball(0.24, i % 2 ? 0xe2553d : 0xf0a83e, x, 3.1 - (i % 2) * 0.25, -2.6, 1, { glow: 0.9 }), cyl(0.1, 0.1, 0.05, 0xd9a441, x, 3.3 - (i % 2) * 0.25, -2.6, 8))),
  fire: () => [-2.95, 2.95].map(x => group(...[-0.5, 0.5].map(t => { const l = cyl(0.06, 0.06, 0.8, PAL.bark, 0, -0.4, 0, 6); l.rotation.z = Math.PI / 2 + t; return at(group(l), x, 0.55, -1.4); }), cone(0.32, 0.9, 0xf08a3c, x, 0.3, -1.4, 6, { glow: 1 }), cone(0.2, 0.55, 0xffe6a0, x, 0.32, -1.2, 6, { glow: 1.6 }))),
  apples: () => [row(4, 0.7, x => group(ball(0.1, 0xc8402f, x - 0.1, 1.03, 0.55, 1), box(0.015, 0.06, 0.015, PAL.bark, x - 0.1, 1.12, 0.55))), cyl(0.11, 0.09, 0.17, 0xe0a13a, 0.48, 0.93, 0.5, 10, { glow: 0.3 }), cyl(0.12, 0.12, 0.03, PAL.cream, 0.48, 1.1, 0.5, 10)],
  leaves: () => [row(15, 9.4, (x, i) => ball(0.34, i % 2 ? PAL.sage : 0x6f8f4d, x, 3.35 + (i % 3) * 0.1, -2.7, 0)), row(7, 8, (x, i) => group(box(0.012, 0.5, 0.012, PAL.oak, x, 2.75, -2.6), ball(0.1, [0xc8402f, 0xf0c03e, 0xe2813d][i % 3], x, 2.7, -2.6, 0))), ball(0.09, 0xf0d23e, 0, 1.02, 0.5, 1)],
  pumpkins: () => [-2.05, 0, 2.05].map((x, i) => { const p = ball(0.2 - (i % 2) * 0.04, 0xe2813d, x, 1.09, 0.5, 1); p.scale.y *= 0.8; return group(p, box(0.04, 0.08, 0.04, 0x6f8f4d, x, 1.22, 0.5), ...[-0.06, 0.06].map(u => box(0.045, 0.045, 0.03, 0xffd35a, x + u, 1.1, 0.68, { glow: 1.8 })), box(0.13, 0.03, 0.03, 0xffd35a, x, 1.03, 0.68, { glow: 1.8 })); }).concat(row(6, 8, (x, i) => group(box(0.5, 0.05, 0.02, PAL.ink, x, 3.0 + (i % 2) * 0.3, -2.8), ball(0.07, PAL.ink, x, 3.0 + (i % 2) * 0.3, -2.8, 0)))),
  candles: () => [box(0.9, 0.04, 0.12, 0xd9a441, 0, 0.93, 0.5), box(0.05, 0.12, 0.05, 0xd9a441, 0, 0.97, 0.5), row(9, 0.8, (x, i) => candle(x, i === 4 ? 0.2 : 0.12, i === 4 ? 0x9cc9dd : PAL.white, 0.97)), [1.75, 1.95, 2.15].map(x => group(ball(0.1, 0xc98a4a, x, 1.0, 0.5, 1), ball(0.04, 0xc8402f, x, 1.08, 0.5, 0)))],
  tree: () => [lights(GAY), at(group(cyl(0.1, 0.12, 0.3, PAL.bark, 0, 0, 0, 7), cone(0.75, 0.9, 0x3f7050, 0, 0.25, 0, 8), cone(0.58, 0.8, 0x4a7d5a, 0, 0.8, 0, 8), cone(0.38, 0.7, 0x3f7050, 0, 1.3, 0, 8), ball(0.09, 0xffd35a, 0, 2.05, 0, 0, { glow: 1.6 }), ...Array.from({ length: 10 }, (_, i) => ball(0.055, GAY[i % 5], Math.cos(i * 2.4) * (0.62 - i * 0.045), 0.45 + i * 0.14, Math.sin(i * 2.4) * (0.62 - i * 0.045) , 0, { glow: 0.8 }))), 2.9, 0.1, -1.2), box(0.26, 0.2, 0.2, 0xb0453a, 0, 0.93, 0.5), box(0.05, 0.205, 0.205, PAL.cream, 0, 0.93, 0.5)],
  spoons: () => [lights([0xffd98a]), [-0.35, 0, 0.35].map(x => at(PRODUCTS.spoon(0xe0b040, 0x5b3340), x, 0.93, 0.5, 0, 0.42))],
};
const four = (w, d, h, c, y = 0, t = 0.08) => [-1, 1].flatMap(i => [-1, 1].map(j => box(t, h, t, c, i * w, y, j * d)));
/** The products, about one metre high, standing on the ground. (a, b: the two colours, n: name) */
export const PRODUCTS = {
  box: (a, b, n) => group(box(0.8, 1.1, 0.34, a), box(0.82, 0.34, 0.35, b, 0, 0.62, 0), at(text(n.split(' ')[0], 0.1, PAL.white), 0, 0.73, 0.185), at(cyl(0.2, 0.13, 0.12, b, 0, 0, 0, 9), 0, 0.2, 0.2), ...[-0.1, 0, 0.1].map(x => ball(0.06, PAL.butter, x, 0.35, 0.22, 0))),
  can: (a, b) => group(cyl(0.36, 0.36, 0.95, a, 0, 0.03, 0, 14), cyl(0.37, 0.37, 0.36, b, 0, 0.32, 0, 14), ...[0, 0.98].map(y => cyl(0.38, 0.38, 0.05, PAL.steel, 0, y, 0, 14)), box(0.16, 0.02, 0.05, PAL.steel, 0, 1.03, 0.1), ball(0.12, a, 0, 0.5, 0.33, 1)),
  teapot: (a, b) => group(ball(0.42, a, 0, 0.45, 0, 1), cyl(0.2, 0.24, 0.07, b, 0, 0.82, 0, 10), ball(0.06, b, 0, 0.93, 0, 0), beam([0.34, 0.4, 0], [0.72, 0.74, 0], 0.1, a), ...[[-0.38, 0.62, -0.62, 0.6], [-0.62, 0.6, -0.6, 0.34], [-0.6, 0.34, -0.38, 0.3]].map(([x, y, u, v]) => beam([x, y, 0], [u, v, 0], 0.07, b)), cyl(0.26, 0.28, 0.06, b, 0, 0, 0, 10)),
  bottle: (a, b) => group(cyl(0.24, 0.24, 0.68, a, 0, 0, 0, 12), cyl(0.09, 0.24, 0.24, a, 0, 0.68, 0, 12), cyl(0.09, 0.09, 0.16, a, 0, 0.92, 0, 10), cyl(0.11, 0.11, 0.07, b, 0, 1.08, 0, 10), cyl(0.25, 0.25, 0.28, b, 0, 0.2, 0, 12), ball(0.05, PAL.white, 0, 0.34, 0.25, 0)),
  tube: (a, b) => { const t = box(0.62, 0.9, 0.24, a, 0, 0.2, 0); return group(cyl(0.12, 0.14, 0.2, b, 0, 0, 0, 10), t, box(0.68, 0.1, 0.06, b, 0, 1.1, 0), box(0.3, 0.12, 0.02, PAL.white, -0.03, 0.6, 0.13), at(prism(0.14, 0.12, 0.02, PAL.white), 0.18, 0.6, 0.13)); },
  jar: (a, b) => group(cyl(0.34, 0.34, 0.68, a, 0, 0, 0, 12), cyl(0.36, 0.36, 0.14, b, 0, 0.7, 0, 12), box(0.44, 0.3, 0.02, b, 0, 0.2, 0.335), box(0.2, 0.07, 0.02, a, 0, 0.32, 0.35), ...[-0.11, 0.11].flatMap(x => [0, 0.05].map(y => ball(0.04, a, x, 0.31 + y, 0.35, 0)))),
  bowl: (a, b) => { const w = live(group(cyl(0.2, 0.36, 0.3, a, 0, 0, 0, 10, { opacity: 0.9 }), ball(0.21, a, 0, 0.32, 0, 1, { opacity: 0.9 }))); w.position.y = 0.3; const g = group(cyl(0.5, 0.3, 0.3, b, 0, 0, 0, 12), w); g.userData.wobble = w; return g; },
  spoon: (a, b) => { const s = group(box(0.1, 0.75, 0.05, a), ball(0.2, a, 0, 0.92, 0, 1)); s.children[1].scale.multiply({ x: 1, y: 1.35, z: 0.35 }); return group(cyl(0.3, 0.34, 0.1, b, 0, 0, 0, 12), at(s, 0, 0.08, 0)); },
  chair: (a, b) => group(...four(0.25, 0.25, 0.45, b), box(0.62, 0.09, 0.62, a, 0, 0.45, 0), box(0.62, 0.6, 0.08, a, 0, 0.54, -0.27)),
  pillow: (a, b) => { const p = ball(0.55, a, 0, 0, 0, 2); p.scale.multiply({ x: 1.15, y: 0.42, z: 0.75 }); return group(at(p, 0, 0.24, 0), box(1.05, 0.03, 0.03, b, 0, 0.22, 0.38)); },
  sock: (a, b) => group(box(0.28, 0.72, 0.26, a, -0.08, 0.2, 0), box(0.62, 0.26, 0.27, a, 0.1, 0, 0), box(0.3, 0.16, 0.28, b, -0.08, 0.86, 0), box(0.16, 0.27, 0.28, b, 0.36, 0, 0), box(0.285, 0.06, 0.265, b, -0.08, 0.6, 0)),
  shoe: (a, b) => group(box(0.95, 0.1, 0.36, b), box(0.42, 0.4, 0.32, a, -0.24, 0.1, 0), box(0.5, 0.22, 0.32, a, 0.2, 0.1, 0), ...[0, 1, 2].map(i => box(0.04, 0.03, 0.24, PAL.white, 0.04 + i * 0.11, 0.32, 0))),
  umbrella: (a, b) => group(cone(0.72, 0.42, a, 0, 0.75, 0, 8), cyl(0.725, 0.725, 0.03, b, 0, 0.74, 0, 8), cyl(0.025, 0.025, 1.2, PAL.walnut, 0, 0.05, 0, 6), box(0.16, 0.05, 0.05, PAL.walnut, 0.07, 0.02, 0)),
  lamp: (a, b) => group(cyl(0.24, 0.27, 0.07, b, 0, 0, 0, 12), cyl(0.03, 0.03, 0.62, b, 0, 0.07, 0, 6), cyl(0.2, 0.4, 0.4, a, 0, 0.66, 0, 12, { glow: 0.9 })),
  clock: (a, b) => group(...four(0.2, 0.02, 0.1, a), face(0.5, a, b, 0.6)),
  watch: (a, b) => group(box(0.26, 1.2, 0.05, b, 0, 0, -0.02), face(0.33, a, PAL.white, 0.6)),
  phone: (a, b) => group(box(0.5, 0.95, 0.26, a), box(0.38, 0.24, 0.02, b, 0, 0.62, 0.135, { glow: 0.6 }), cyl(0.045, 0.045, 0.25, a, 0.17, 0.95, 0, 6), ...Array.from({ length: 9 }, (_, i) => box(0.09, 0.07, 0.02, PAL.white, -0.13 + (i % 3) * 0.13, 0.12 + (i / 3 | 0) * 0.12, 0.135))),
  poster: (a, b) => group(...four(0.42, 0.02, 0.2, PAL.walnut), box(1.1, 0.95, 0.07, PAL.walnut, 0, 0.18, 0), box(1.0, 0.85, 0.02, a, 0, 0.23, 0.04), at(group(sun(b)), 0.2, 0.8, 0.05), at(prism(0.7, 0.36, 0.02, tint(a, -0.12)), -0.1, 0.24, 0.055), box(1.0, 0.07, 0.03, b, 0, 0.23, 0.045)),
  bucket: (a, b) => group(cyl(0.4, 0.32, 0.62, PAL.steel, 0, 0, 0, 12), cyl(0.37, 0.37, 0.04, a, 0, 0.6, 0, 12), cyl(0.395, 0.355, 0.26, b, 0, 0.18, 0, 12), box(0.13, 0.34, 0.03, a, 0.16, 0.32, 0.375), at(group(box(0.05, 0.42, 0.04, PAL.oak, 0, 0.12, 0), box(0.2, 0.16, 0.06, a)), 0.62, 0, 0.1)),
  roll: (a, b) => { const o = group(); for (let i = 0; i < 14; i++) { const t = i / 14 * Math.PI * 2, s = box(0.24, 0.16, 0.32, i % 7 ? a : b, 0, -0.08, 0); s.rotation.z = t + Math.PI / 2; s.position.set(Math.cos(t) * 0.42, 0.52 + Math.sin(t) * 0.42, 0); o.add(s); } return o; },
  ladder: (a, b) => group(...[-0.27, 0.27].map(x => box(0.08, 1.5, 0.08, a, x, 0, 0)), ...[0, 1, 2, 3, 4].map(i => box(0.5, 0.06, 0.07, b, 0, 0.18 + i * 0.27, 0))),
  soap: (a, b) => group(cyl(0.6, 0.5, 0.08, b, 0, 0, 0, 12), box(0.8, 0.3, 0.46, a, 0, 0.08, 0), box(0.42, 0.03, 0.2, tint(a, 0.08), 0, 0.38, 0), ...[[-0.4, 0.5, 0.11], [0.32, 0.6, 0.15], [0.1, 0.8, 0.08], [0.48, 0.32, 0.09]].map(([x, y, r]) => ball(r, PAL.white, x, y, 0.1, 1, { opacity: 0.6 }))),
  cube: (a, b) => group(box(0.95, 0.85, 0.8, a), box(0.14, 0.86, 0.81, b), at(box(0.5, 0.03, 0.8, a), -0.62, 0.84, 0), at(box(0.5, 0.03, 0.8, a), 0.62, 0.84, 0)),
  egg: (a, b) => { const e = ball(0.36, a, 0, 0.5, 0, 1); e.scale.multiply({ x: 1, y: 1.3, z: 1 }); return group(cyl(0.24, 0.16, 0.2, b, 0, 0, 0, 10), e); },
  cheese: (a, b) => group(cyl(0.6, 0.6, 0.04, b, 0, 0, 0, 14), at(prism(0.95, 0.6, 0.5, a), 0, 0.04, 0), ...[[-0.15, 0.2, 0.08], [0.12, 0.3, 0.06], [0.2, 0.12, 0.05]].map(([x, y, r]) => ball(r, tint(a, -0.15), x, y, 0.25, 0))),
  pan: (a, b) => { const p = cyl(0.42, 0.34, 0.14, a, 0, 0, 0, 14); p.rotation.x = Math.PI / 2; p.position.set(0, 0.95, 0); const i = cyl(0.35, 0.35, 0.02, tint(a, 0.12), 0, 0, 0, 14); i.rotation.x = Math.PI / 2; i.position.set(0, 0.95, 0.14); return group(p, i, box(0.09, 0.55, 0.07, b, 0, 0.05, 0.05), cyl(0.2, 0.24, 0.07, b, 0, 0, 0.05, 10)); },
  mug: (a, b) => group(cyl(0.34, 0.3, 0.68, a, 0, 0, 0, 12), cyl(0.3, 0.3, 0.02, 0x4a3226, 0, 0.67, 0, 12), cyl(0.345, 0.335, 0.16, b, 0, 0.26, 0, 12), box(0.2, 0.07, 0.09, a, 0.4, 0.5, 0), box(0.2, 0.07, 0.09, a, 0.4, 0.16, 0), box(0.07, 0.41, 0.09, a, 0.5, 0.16, 0)),
  bag: (a, b) => group(cyl(0.3, 0.4, 0.8, a, 0, 0, 0, 8), cyl(0.2, 0.3, 0.12, a, 0, 0.8, 0, 8), cyl(0.21, 0.21, 0.05, b, 0, 0.88, 0, 8), cone(0.24, 0.16, a, 0, 0.93, 0, 8), box(0.36, 0.3, 0.05, b, 0, 0.26, 0.35)),
  cone: (a, b) => { const c = cone(0.26, 0.7, b, 0, 0, 0, 9); c.rotation.x = Math.PI; c.position.set(0, 0.75, 0); return group(cyl(0.22, 0.26, 0.12, PAL.white, 0, 0, 0, 10), c, ball(0.3, a, 0, 0.88, 0, 1), ball(0.22, tint(a, 0.05), 0.04, 1.14, 0, 1), ball(0.06, 0xc8402f, 0.06, 1.38, 0, 0)); },
  bone: (a, b) => group(cyl(0.45, 0.5, 0.08, b, 0, 0, 0, 12), box(0.7, 0.16, 0.16, a, 0, 0.27, 0), ...[-0.38, 0.38].flatMap(x => [0.26, 0.45].map(y => ball(0.14, a, x, y, 0, 1)))),
  tv: (a, b) => group(...four(0.36, 0.16, 0.16, a), box(1.0, 0.76, 0.42, a, 0, 0.16, 0), box(0.66, 0.54, 0.03, b, -0.1, 0.27, 0.21, { glow: 0.5 }), ...[0.42, 0.6].map(y => cyl(0.045, 0.045, 0.05, PAL.white, 0.35, y, 0.22, 8)), beam([0, 0.9, 0], [-0.25, 1.3, 0], 0.03, PAL.steel), beam([0, 0.9, 0], [0.25, 1.3, 0], 0.03, PAL.steel)),
  radio: (a, b) => group(box(1.0, 0.62, 0.3, a), box(0.42, 0.42, 0.02, tint(a, -0.14), -0.22, 0.1, 0.16), ...[0.16, 0.26, 0.36, 0.46].map(y => box(0.36, 0.025, 0.03, b, -0.22, y, 0.165)), box(0.36, 0.13, 0.03, b, 0.26, 0.4, 0.155, { glow: 0.4 }), ...[0.16, 0.36].map(x => ball(0.06, PAL.white, x, 0.22, 0.16, 0)), beam([0.4, 0.62, 0], [0.62, 1.15, 0], 0.03, PAL.steel)),
  wheel: (a, b) => { const o = PRODUCTS.roll(a, a); for (let i = 0; i < 4; i++) { const s = box(0.05, 0.8, 0.05, b, 0, -0.4, 0); const h = group(s); h.rotation.z = i * Math.PI / 4; h.position.set(0, 0.52, 0); o.add(h); } o.add(ball(0.11, b, 0, 0.52, 0.04, 0)); return o; },
  bed: (a, b) => group(...four(0.55, 0.3, 0.16, PAL.walnut), box(1.25, 0.12, 0.75, PAL.walnut, 0, 0.16, 0), box(1.2, 0.18, 0.7, PAL.white, 0, 0.28, 0), box(0.8, 0.12, 0.74, a, 0.22, 0.38, 0), box(0.28, 0.13, 0.5, b, -0.42, 0.46, 0), box(0.08, 0.85, 0.78, PAL.walnut, -0.64, 0, 0)),
  hat: (a, b) => group(cyl(0.66, 0.66, 0.05, a, 0, 0.2, 0, 14), cyl(0.3, 0.36, 0.42, a, 0, 0.25, 0, 12), cyl(0.365, 0.37, 0.1, b, 0, 0.25, 0, 12), cyl(0.2, 0.24, 0.2, PAL.walnut, 0, 0, 0, 8)),
  book: (a, b) => at(group(box(0.8, 1.05, 0.05, a, 0, 0, 0.12), box(0.8, 1.05, 0.05, a, 0, 0, -0.12), box(0.05, 1.05, 0.28, a, -0.4, 0, 0), box(0.74, 0.97, 0.2, PAL.cream, 0, 0.04, 0), box(0.5, 0.2, 0.02, b, 0.02, 0.66, 0.15), box(0.36, 0.05, 0.02, b, 0.02, 0.25, 0.15)), 0, 0, 0, 0.2),
  glasses: (a, b) => group(cyl(0.3, 0.36, 0.1, PAL.white, 0, 0, 0, 12), box(0.06, 0.4, 0.06, PAL.walnut, 0, 0.1, -0.1), ...[-0.3, 0.3].map(x => { const o = cyl(0.27, 0.27, 0.05, a, 0, 0, 0, 12), i = cyl(0.21, 0.21, 0.07, b, 0, 0, 0, 12, { glow: 0.2 }); for (const m of [o, i]) { m.rotation.x = Math.PI / 2; m.position.set(x, 0.62, 0); } return group(o, i); }), box(0.12, 0.05, 0.05, a, 0, 0.66, 0.02), ...[-0.56, 0.56].map(x => box(0.04, 0.05, 0.5, a, x, 0.68, -0.23))),
  duck: (a, b) => { const o = ball(0.42, a, 0, 0.32, 0, 1); o.scale.multiply({ x: 1.2, y: 0.8, z: 0.9 }); return group(o, ball(0.27, a, 0.26, 0.78, 0, 1), box(0.2, 0.07, 0.2, b, 0.55, 0.72, 0), ball(0.04, PAL.ink, 0.42, 0.86, 0.18, 0), cone(0.16, 0.25, a, -0.45, 0.45, 0, 5)); },
  cake: (a, b) => group(cyl(0.6, 0.6, 0.04, PAL.white, 0, 0, 0, 14), cyl(0.5, 0.5, 0.3, b, 0, 0.04, 0, 14), cyl(0.51, 0.51, 0.08, a, 0, 0.32, 0, 14), cyl(0.3, 0.3, 0.22, b, 0, 0.4, 0, 12), cyl(0.31, 0.31, 0.06, a, 0, 0.6, 0, 12), ball(0.09, 0xc8402f, 0, 0.73, 0, 1)),
  nail: (a, b) => { const p = cone(0.08, 0.25, a, 0, 0, 0, 8); p.rotation.x = Math.PI; p.position.set(0, 0.3, 0); return group(box(0.8, 0.12, 0.4, b), p, cyl(0.08, 0.08, 0.8, a, 0, 0.3, 0, 8), cyl(0.24, 0.24, 0.07, a, 0, 1.08, 0, 12)); },
  comb: (a, b) => group(cyl(0.4, 0.45, 0.08, b, 0, 0, 0, 12), box(1.05, 0.2, 0.08, a, 0, 0.62, 0), ...Array.from({ length: 11 }, (_, i) => box(0.05, 0.42, 0.06, a, -0.49 + i * 0.098, 0.22, 0)), box(0.06, 0.15, 0.06, b, 0, 0.08, 0)),
  key: (a, b) => { const r = PRODUCTS.roll(a, a); r.scale.setScalar(0.55); r.position.set(0, 0.8, 0); return group(cyl(0.3, 0.36, 0.1, b, 0, 0, 0, 12), box(0.09, 0.8, 0.09, a, 0, 0.1, 0), box(0.24, 0.08, 0.08, a, 0.14, 0.16, 0), box(0.18, 0.08, 0.08, a, 0.12, 0.32, 0), r); },
  plant: (a, b) => { const p = ball(0.27, a, 0, 0.8, 0, 1); p.scale.multiply({ x: 1, y: 1.5, z: 1 }); return group(cyl(0.33, 0.24, 0.42, b, 0, 0, 0, 10), cyl(0.3, 0.3, 0.03, 0x4a3226, 0, 0.41, 0, 10), p, box(0.24, 0.1, 0.1, a, 0.3, 0.72, 0), box(0.1, 0.3, 0.1, a, 0.4, 0.72, 0), box(0.24, 0.1, 0.1, a, -0.3, 0.88, 0), box(0.1, 0.25, 0.1, a, -0.4, 0.88, 0), ball(0.07, 0xd64f7c, 0, 1.22, 0, 0)); },
  balloon: (a, b) => { const o = ball(0.42, a, 0, 1.0, 0, 1); o.scale.multiply({ x: 1, y: 1.15, z: 1 }); return group(o, cone(0.08, 0.1, a, 0, 0.45, 0, 6), box(0.02, 0.46, 0.02, b, 0, 0, 0), cyl(0.18, 0.22, 0.08, b, 0, 0, 0, 10)); },
  guitar: (a, b) => { const c = [[0.4, 0.1], [0.3, 0.52]].map(([r, y]) => { const m = cyl(r, r, 0.16, a, 0, 0, 0, 14); m.rotation.x = Math.PI / 2; m.position.set(0, y + r, -0.08); return m; }), h = cyl(0.12, 0.12, 0.02, PAL.ink, 0, 0, 0, 12); h.rotation.x = Math.PI / 2; h.position.set(0, 0.72, 0.085); return group(...c, h, box(0.1, 0.75, 0.07, b, 0, 0.95, 0.06), box(0.18, 0.2, 0.07, b, 0, 1.68, 0.06), box(0.24, 0.05, 0.05, b, 0, 0.34, 0.09), box(0.3, 0.12, 0.3, PAL.walnut)); },
  cup: (a, b) => group(box(0.44, 0.2, 0.44, b), cyl(0.05, 0.12, 0.25, a, 0, 0.2, 0, 8), cyl(0.36, 0.16, 0.5, a, 0, 0.42, 0, 12), cyl(0.38, 0.38, 0.05, a, 0, 0.9, 0, 12), ...[-1, 1].flatMap(s => [box(0.2, 0.05, 0.06, a, s * 0.42, 0.82, 0), box(0.05, 0.3, 0.06, a, s * 0.5, 0.55, 0), box(0.22, 0.05, 0.06, a, s * 0.38, 0.55, 0)])),
  fan: (a, b) => { const g = group(cyl(0.28, 0.34, 0.08, a, 0, 0, 0, 12), cyl(0.04, 0.04, 0.5, a, 0, 0.08, 0, 6), ball(0.12, a, 0, 0.82, 0, 1)); for (let i = 0; i < 3; i++) { const w = group(box(0.22, 0.4, 0.03, b, 0, 0.08, 0.1)); w.rotation.z = i * Math.PI * 2 / 3; w.position.set(0, 0.82, 0); g.add(w); } return g; },
  candle: (a, b) => group(cyl(0.4, 0.44, 0.1, b, 0, 0, 0, 12), cyl(0.17, 0.17, 0.75, a, 0, 0.1, 0, 10), box(0.02, 0.1, 0.02, PAL.ink, 0, 0.85, 0), ball(0.09, 0xffc36a, 0, 1.0, 0, 1, { glow: 2 }), box(0.22, 0.05, 0.06, b, 0.5, 0.05, 0)),
  broom: (a, b) => group(at(prism(0.6, 0.4, 0.22, a), 0, 0.14, 0), box(0.6, 0.16, 0.22, tint(a, -0.1)), box(0.2, 0.08, 0.16, b, 0, 0.46, 0), cyl(0.035, 0.035, 1.0, PAL.oak, 0, 0.5, 0, 6)),
  door: (a, b) => group(box(0.1, 1.5, 0.14, PAL.white, -0.46, 0, 0), box(0.1, 1.5, 0.14, PAL.white, 0.46, 0, 0), box(1.02, 0.1, 0.14, PAL.white, 0, 1.5, 0), at(group(box(0.82, 1.48, 0.06, a, 0.41, 0, 0), ball(0.05, b, 0.72, 0.7, 0.06, 0), box(0.5, 0.45, 0.02, tint(a, -0.06), 0.41, 0.85, 0.035)), -0.41, 0, 0, -0.55)),
};
function sun(c) { const m = cyl(0.17, 0.17, 0.02, c, 0, 0, 0, 14, { glow: 0.3 }); m.rotation.x = Math.PI / 2; return m; }
function face(r, a, b, y) { const g = group(cyl(r, r, 0.12, a, 0, 0, 0, 16), cyl(r * 0.86, r * 0.86, 0.02, b, 0, 0.12, 0, 16)), hand = (l, t) => { const h = box(0.045, l, 0.02, PAL.ink); h.rotation.z = t; h.position.set(0, y, 0.15); return h; }; g.rotation.x = Math.PI / 2; g.position.y = y; return group(g, hand(r * 0.5, 0.9), hand(r * 0.72, -0.5)); }

const mark = (x, z, ry = 0, sit) => ({ x, z, ry, ...(sit && { sit: true, pose: 'sit' }) });
export const SETS = {
  'show/studio'(ctx) {
    const { rng } = ctx, W = 0x26324f, g = group(slab(13, 8, 0x1c2236, 0, 0, 0), cyl(3.5, 3.7, 0.14, 0x33415f, 0, 0, 0, 18), cyl(3.45, 3.45, 0.03, PAL.coral, 0, 0.135, 0, 18, { glow: 0.25 }));
    // back wall with a wide window on the town at night
    g.add(box(13, 0.7, 0.2, W, 0, 0, -3.1), box(13, 1.2, 0.2, W, 0, 3.6, -3.1), box(2.6, 3, 0.2, W, -5.2, 0.7, -3.1), box(2.6, 3, 0.2, W, 5.2, 0.7, -3.1));
    for (const x of [-3.9, -1.3, 1.3, 3.9]) g.add(box(0.09, 2.9, 0.12, PAL.steel, x, 0.7, -3.1));
    g.add(box(16, 7, 0.1, 0x3a3f6b, 0, -1, -9, { basic: true }), ball(0.75, 0xfff1c9, -2.5, 3.4, -8.6, 1, { basic: true }));
    for (let i = 0; i < 11; i++) g.add(at(building({ w: range(rng, 0.9, 1.5), h: range(rng, 1.6, 3.7), d: 1, color: [0x2a3052, 0x343a60, 0x20264a][i % 3], lit: 0.5, rng }), -5.6 + i * 1.12, -0.6, -6 - (i % 3) * 0.8));
    // the desk: a long curve of panels, with a glowing edge
    for (let i = -4; i <= 4; i++) { const a = i * 0.17; g.add(at(group(box(0.66, 0.72, 0.1, i % 2 ? 0xb4553f : PAL.coral), box(0.68, 0.05, 0.1, PAL.butter, 0, 0.06, 0.02, { glow: 0.6 })), Math.sin(a) * 3.6, 0.14, -2.35 + Math.cos(a) * 3.6 - 0.4, a)); }
    g.add(box(4.6, 0.07, 0.95, PAL.oak, 0, 0.86, 0.52));
    for (const s of [-1, 1]) {
      g.add(at(group(cyl(0.05, 0.05, 0.4, PAL.steel, 0, 0, 0, 6), box(0.56, 0.08, 0.54, PAL.teal, 0, 0.38, 0), box(0.54, 0.72, 0.09, PAL.teal, 0, 0.5, -0.27)), s * 0.95, 0.14, -0.55, -s * 0.18));
      g.add(cyl(0.05, 0.045, 0.11, s < 0 ? PAL.mustard : PAL.sage, s * 1.5, 0.93, 0.5, 8), box(0.34, 0.015, 0.24, PAL.white, s * 0.8, 0.93, 0.5));
      g.add(at(group(box(1.7, 2.5, 0.12, 0x14161f), box(1.56, 2.36, 0.02, s < 0 ? 0x3d5a80 : 0x7a4a5e, 0, 0.07, 0.07, { glow: 0.45 }), ball(0.36, 0xf3d58a, 0, 1.55, 0.09, 1, { glow: 0.5 }), box(1.56, 0.7, 0.03, s < 0 ? 0x4f8f6f : 0xb08357, 0, 0.07, 0.08, { glow: 0.3 })), s * 4.5, 0.75, -2.4, -s * 0.5));
      g.add(box(0.05, 0.05, 6, s < 0 ? PAL.coral : PAL.teal, s * 6, 4.3, 0, { glow: 0.9 }));
    }
    g.add(at(sign('MEANWHILE', 0.075, 0xffd98a, { glow: 1.2 }), 0, 2.5, -2.9));
    const lamp = live(ball(0.06, 0xff4d3d, 0, 0, 0, 0, { glow: 1.5 })); g.add(at(group(lamp), 2.1, 1.0, 0.6));
    { const extra = DECOR[dressed.decor]?.(); if (extra) g.add(...extra.flat(9)); }
    return { group: g, indoor: true, marks: { main: { ...mark(-0.95, -0.5, 0.2, true), y: 0.0 }, others: [{ ...mark(0.95, -0.5, -0.2, true), y: 0.0 }] },
      lights: [{ x: -1.7, y: 3, z: 2.6, color: 0xffdcae, intensity: 20, distance: 9, always: true }, { x: 1.9, y: 2.8, z: 2.4, color: 0xffcfa0, intensity: 16, distance: 9, always: true }, { x: 0, y: 2.6, z: -2, color: 0x8fb0ff, intensity: 9, distance: 7, always: true }],
      camera: { pos: [0.3, 1.75, 7.2], look: [0, 1.5, -0.5], fov: 28 }, cameras: [{ name: 'DESK LEFT', pos: [1.6, 1.55, 4.2], look: [-0.85, 1.3, -0.5], fov: 30 }, { name: 'DESK RIGHT', pos: [-1.6, 1.55, 4.2], look: [0.85, 1.3, -0.5], fov: 30 }],
      animate(t) { lamp.visible = t % 1.4 < 0.9; } };
  },

  // A commercial: a coloured corner, the product on a turntable, its name in lights, and somebody who has been paid to like it.
  'show/advert'(ctx) {
    const ad = onSale.ad || { name: 'GOOD SPOON', shape: 'spoon', a: 0xc9ced3, b: 0xb0453a }, pale = c => ((c >> 16) * 0.3 + (c >> 8 & 255) * 0.59 + (c & 255) * 0.11) / 255, base = pale(ad.b) < 0.62 ? ad.b : pale(ad.a) < 0.62 ? ad.a : PAL.teal, back = tint(base, pale(base) < 0.3 ? 0.16 : 0.03, -0.05), g = group(slab(16, 9, tint(back, -0.1), 0, 0, 0), box(16, 6, 0.2, back, 0, 0, -3.2), cyl(2.1, 2.1, 0.05, tint(back, 0.12), 1.2, 2.0, 0, 24));
    const style = [...ad.name].reduce((n, c) => n * 31 + c.charCodeAt(0) >>> 0, 7) % 4, flat = (m, x, y, z = -3.06) => { m.rotation.x = Math.PI / 2; m.position.set(x, y, z); return m; }, soft = tint(back, 0.07);
    if (style === 1) g.children.pop(); else flat(g.children.at(-1), 1.2, 1.75, -3.05);
    if (style === 0) for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, ray = box(0.16, 1.1, 0.03, soft); ray.rotation.z = -a; ray.position.set(1.2 + Math.sin(a) * 2.4, 1.75 + Math.cos(a) * 2.4, -3.07); g.add(ray); }
    if (style === 1) for (let i = 0; i < 9; i++) g.add(box(0.85, 6, 0.02, soft, -7 + i * 1.75, 0, -3.08));                                   // stripes
    if (style === 2) for (let i = 0; i < 44; i++) { const x = -5 + (i % 11), y = 0.6 + (i / 11 | 0) * 1.05 + (i % 2) * 0.5; if (Math.hypot(x - 1.2, y - 1.75) > 2.25) g.add(flat(cyl(0.2, 0.2, 0.03, soft, 0, 0, 0, 10), x, y)); }      // dots
    if (style === 3) for (const [r, c] of [[3.1, 0.035], [2.6, 0.07]]) g.add(flat(cyl(r, r, 0.02, tint(back, c), 0, 0, 0, 24), 1.2, 1.75, -3.09 + (3.1 - r) * 0.02));      // rings
    g.add(cyl(0.85, 0.95, 0.55, PAL.white, 1.2, 0, 0, 18), cyl(0.87, 0.87, 0.05, ad.a, 1.2, 0.52, 0, 18, { glow: 0.3 }));
    const model = (PRODUCTS[ad.shape] || PRODUCTS.cube)(ad.a, ad.b, ad.name), turn = live(group(at(model, 0, 0, 0, 0, 1.05))); turn.position.set(1.2, 0.575, 0); g.add(turn);
    const h = Math.min(0.42, 5 * 5.4 / (ad.name.length * 4 - 1)); g.add(at(text(ad.name, h, PAL.white, { glow: 0.9 }), 0, 3.15, -2.6), at(text(ad.name, h, tint(back, -0.28)), 0.04, 3.11, -2.66));
    for (const s of [-1, 1]) g.add(at(group(cyl(0.22, 0.16, 0.45, ad.a, 0, 0, 0, 8), ball(0.45, PAL.sage, 0, 0.85, 0, 1)), s * 3.6, 0, -1.8));
    return { group: g, indoor: true, marks: { main: mark(-0.85, 0.35, 0.3), others: [mark(-2.1, -0.4, 0.5)] },
      lights: [{ x: -1.8, y: 3, z: 3, color: 0xfff0d8, intensity: 20, distance: 10, always: true }, { x: 2.4, y: 2.8, z: 2.6, color: 0xffe6c0, intensity: 18, distance: 9, always: true }],
      camera: { pos: [0.2, 1.75, 8.4], look: [0.1, 1.75, -0.4], fov: 27 }, cameras: [{ name: 'PACK SHOT', pos: [1.2, 1.6, 4.4], look: [1.2, 1.15, 0], fov: 30 }],
      animate(t) { turn.rotation.y = Math.sin(t * 0.5) * 0.7; const w = model.userData.wobble; if (w) w.scale.set(1 + Math.sin(t * 7) * 0.04, 1 - Math.sin(t * 7) * 0.06, 1); } };
  },

  // Cut open along the side: a stretcher, two seats, cupboards, and the street lights going by.
  ambulance(ctx) {
    const { rng, wall, accent } = ctx, W = wall, L = 2.35, D = 1.05, g = group(box(L * 2, 0.12, D * 2, 0x6a727c, 0, -0.12, 0), box(L * 2 + 0.3, 0.3, D * 2, 0xf4efe6, 0, -0.42, 0), box(L * 2 + 0.3, 0.07, D * 2 + 0.02, accent, 0, -0.3, 0));
    const out = ctx.night ? 0x1d2440 : ctx.dusk ? 0xd9a08c : 0xa9cfe0, wz = -D;
    g.add(box(L * 2, 0.95, 0.08, W, 0, 0, wz), box(L * 2, 0.35, 0.08, W, 0, 1.75, wz), box(0.7, 0.8, 0.08, W, -2.0, 0.95, wz), box(1.5, 0.8, 0.08, W, 1.6, 0.95, wz), box(0.3, 0.8, 0.08, W, -0.1, 0.95, wz));      // two windows between the panels
    g.add(box(L * 2, 0.08, D * 2, 0xf4efe6, 0, 2.1, 0), box(0.08, 2.1, D * 2, W, -L, 0, 0), box(L * 2, 0.06, 0.03, accent, 0, 0.8, wz + 0.05), box(30, 9, 0.1, out, 0, -3, wz - 5, { basic: true }));
    for (const s of [-0.55, 0.55]) { g.add(box(0.7, 2.0, 0.06, W, L + 0.02, 0, s, {})); g.children.at(-1).rotation.y = Math.PI / 2; g.add(at(box(0.36, 0.5, 0.02, out, 0, 1.2, 0, { basic: true }), L - 0.03, 0, s, Math.PI / 2)); }
    // stretcher along the car, cupboards, monitor, drip, oxygen
    g.add(box(1.95, 0.08, 0.62, PAL.steel, -0.35, 0.5, 0.1), box(1.9, 0.12, 0.58, 0x4d6d92, -0.35, 0.58, 0.1), box(0.36, 0.1, 0.46, PAL.white, -1.1, 0.7, 0.1), box(1.1, 0.05, 0.62, 0xd98a4a, 0.05, 0.86, 0.1));
    for (const x of [-1.15, 0.45]) for (const z of [-0.15, 0.35]) g.add(cyl(0.025, 0.025, 0.42, PAL.steel, x, 0.08, z, 5), ball(0.07, PAL.ink, x, 0.07, z, 0));
    for (let i = 0; i < 4; i++) g.add(box(0.42, 0.3, 0.26, i % 2 ? 0xdfe6e4 : 0xcfdad8, 0.98 + i * 0.44, 1.35, wz + 0.17), box(0.14, 0.03, 0.02, accent, 0.98 + i * 0.44, 1.47, wz + 0.31));
    g.add(box(1.3, 0.75, 0.4, 0xdfe6e4, 1.6, 0, wz + 0.25), box(0.22, 0.3, 0.12, accent, 1.25, 0.8, wz + 0.25), box(0.12, 0.05, 0.125, PAL.white, 1.25, 0.93, wz + 0.26), box(0.05, 0.14, 0.125, PAL.white, 1.25, 0.885, wz + 0.26));
    g.add(cyl(0.02, 0.02, 1.25, PAL.steel, -1.55, 0.75, -0.25, 5), box(0.16, 0.24, 0.05, 0xbfe0ea, -1.55, 1.75, -0.18, { opacity: 0.8 }), cyl(0.09, 0.09, 0.6, 0x5faa7a, -2.1, 0, wz + 0.25, 8));
    g.add(box(0.5, 0.36, 0.14, PAL.ink, -0.1, 1.2, wz + 0.12)); const beat = live(group(...Array.from({ length: 9 }, (_, i) => at(box(0.035, 0.03, 0.02, 0x8fe08a, 0, 0, 0, { glow: 1.4 }), -0.28 + i * 0.045, 1.33, wz + 0.2)))); g.add(beat);
    for (const [x, z] of [[-0.45, wz + 0.42], [0.55, wz + 0.42]]) g.add(box(0.44, 0.07, 0.4, 0x3a4152, x, 0.39, z), box(0.44, 0.5, 0.06, 0x3a4152, x, 0.5, z - 0.2));
    const lamps = live(group()); for (let i = 0; i < 5; i++) lamps.add(box(0.08, 2.6, 0.08, 0x3a4152, i * 3 - 6, 0, wz - 2.6), ball(0.17, 0xffe2a0, i * 3 - 6, 2.05 - (i % 2) * 0.5, wz - 2.5, 0, { glow: ctx.night ? 1.6 : 0.4 }), box(range(rng, 1.2, 2), range(rng, 1.6, 2.6), 0.3, [0x7c8396, 0xa08474, 0x8a9a8a][i % 3], i * 3 - 4.5, -0.6, wz - 3.8));
    g.add(lamps); const blue = live(ball(0.09, 0x5a9bff, L - 0.2, 2.02, 0.7, 0, { glow: 2 })); g.add(blue);
    return { group: g, indoor: true, marks: { main: { x: -0.35, y: 0.7, z: 0.1, ry: Math.PI / 2, pose: 'lie' }, others: [{ x: -0.45, z: wz + 0.42, ry: -0.1, pose: 'sit' }, { x: 0.55, z: wz + 0.42, ry: -0.5, pose: 'sit' }, { x: 1.5, z: 0.35, ry: -1.4 }] },
      lights: [{ x: -0.6, y: 1.9, z: 0.6, color: 0xeaf4ff, intensity: 7, distance: 5, always: true }, { x: 1.6, y: 1.8, z: 0.8, color: 0x8fb0ff, intensity: 4, distance: 4, always: true }],
      camera: { pos: [0.35, 1.75, 6.4], look: [0, 1.0, 0], fov: 22 }, cameras: [{ name: 'MONITOR CAM', pos: [1.7, 1.75, 2.6], look: [-0.5, 0.85, 0], fov: 34 }, { name: 'CEILING CAM', pos: [-1.9, 1.95, 2.2], look: [0, 0.7, -0.1], fov: 38, lens: 'round' }],
      animate(t) { lamps.position.x = -((t * 6) % 3); blue.visible = t % 0.7 < 0.35; beat.children.forEach((b, i) => { const p = (t * 1.6 + i * 0.11) % 1; b.scale.y = 0.03 * (p < 0.12 ? 4.5 : p < 0.2 ? 0.4 : 1); }); } };
  },

  // The cabin of a lift between two floors: brushed steel, a mirror, a panel of buttons that does not answer.
  lift(ctx) {
    const { rng, wall, accent } = ctx, L = 1.75, B = -1.35, H = 2.55, st = 0xb9bfc4, g = group(box(L * 2, 0.1, 2.3, 0x4a4c55, 0, -0.1, -0.25), box(L * 2 + 0.2, 3.4, 0.5, 0x57534e, 0, -3.5, -0.25));
    for (let i = 0; i < 6; i++) g.add(box(L / 3 - 0.02, H, 0.05, tint(st, i % 2 ? 0.02 : -0.01), -L + (i + 0.5) * L / 3, 0, B));
    g.add(box(1.5, 1.05, 0.03, 0xdfeaec, -0.35, 1.15, B + 0.04), box(L * 2, 0.06, 0.07, PAL.oak, 0, 0.95, B + 0.09), box(0.06, H, 2.2, tint(wall, -0.05), -L, 0, -0.25), box(0.06, H, 2.2, tint(wall, -0.05), L, 0, -0.25), box(L * 2 + 0.1, 0.1, 2.3, 0xe9ece6, 0, H, -0.25));
    g.add(box(0.05, 1.05, 0.34, PAL.steel, L - 0.04, 0.85, -0.55), box(0.52, 0.2, 0.05, PAL.ink, 1.2, 2.15, B + 0.05), at(text('3-4', 0.11, 0xff8a5a), 1.08, 2.18, B + 0.09)); const keys = live(group(...Array.from({ length: 8 }, (_, i) => ball(0.035, i === 3 ? 0xffc36a : PAL.white, L - 0.075, 0.98 + (i >> 1) * 0.17, -0.63 + (i % 2) * 0.16, 0, { glow: i === 3 ? 1.6 : 0.3 })))); g.add(keys);
    g.add(at(plate('MAX 8 PERSONS', 0.07, PAL.ink, PAL.butter), 1.18, 1.75, B + 0.05), box(0.42, 0.3, 0.02, accent, -1.4, 1.6, B + 0.04), box(0.3, 0.03, 0.022, PAL.white, -1.4, 1.76, B + 0.045), box(0.3, 0.03, 0.022, PAL.white, -1.4, 1.68, B + 0.045));
    // the shaft around it: the edge of the floor above and below, cables, a doorway that is half too high
    g.add(box(9, 0.5, 0.6, 0x7c7468, 0, 3.05, -1.7), box(9, 6, 0.2, 0x3b3733, 0, -2.5, -2.1), box(1.6, 1.2, 0.1, 0xffe0a0, 3.0, 3.55, -1.95, { glow: 0.5 }), ...[-0.3, -0.1, 0.1, 0.3].map(x => box(0.03, 3, 0.03, PAL.char, x, H + 0.1, -0.3)), ...[-2.05, 2.05].map(x => box(0.12, 9, 0.16, 0x6d727a, x, -4, -0.8)));
    const lamp = live(box(1.7, 0.04, 0.5, 0xfff4d8, 0, H - 0.05, -0.3, { glow: 1.3 })); g.add(lamp);
    return { group: g, indoor: true, marks: { main: { x: -0.35, z: -0.3, ry: 0.3 }, others: [{ x: 0.5, z: -0.45, ry: -0.4 }, { x: -1.15, z: -0.6, ry: 0.6 }, { x: 1.2, z: -0.15, ry: -0.8 }] },
      lights: [{ x: 0, y: 2.2, z: 0.3, color: 0xfff0d0, intensity: 8, distance: 6, always: true }, { x: 0, y: 1.2, z: 2, color: 0xffd9a8, intensity: 4, distance: 6, always: true }],
      camera: { pos: [0.5, 1.9, 6.6], look: [0, 1.25, -0.4], fov: 25 }, cameras: [{ name: 'LIFT CCTV', pos: [1.6, 2.4, 0.75], look: [-0.7, 0.9, -0.7], fov: 60, lens: 'cctv' }, { name: 'MIRROR CAM', pos: [-0.3, 1.6, 3.2], look: [0, 1.35, -0.6], fov: 32 }],
      animate(t) { lamp.visible = !(t % 7 > 6.7 && t * 9 % 1 < 0.5); } };
  },

  // A photographer's corner: a painted cloth, two chairs, and the whole family told to hold still. The marks go to whoever is named, in order.
  'show/portrait'(ctx) {
    const { rng } = ctx, a = ctx.state?.age ?? 30, child = a < 18, tone = [0x8d9f97, 0xb39a7c, 0x7f90a8, 0xa98a88][(rng() * 4) | 0], g = group(slab(16, 9, 0x6b5142, 0, 0, 0), box(16, 5, 0.2, 0x3b3f52, 0, 0, -3.2));
    for (let i = 0; i < 9; i++) g.add(box(0.9, 3.5, 0.05, tint(tone, (i % 3 - 1) * 0.018), -3.6 + i * 0.9, 0, -2.2 - (i % 2) * 0.03)); g.add(box(8.2, 0.03, 4.4, tint(tone, -0.03), 0, 0, -0.1), cyl(0.09, 0.09, 8.6, PAL.oak, 0, 0, 0, 8)); { const roll = g.children.at(-1); roll.rotation.z = Math.PI / 2; roll.position.set(4.3, 3.55, -2.2); }
    for (const s of [-1, 1]) g.add(box(0.07, 3.6, 0.07, PAL.char, s * 4.25, 0, -2.2), at(group(cyl(0.03, 0.03, 2.2, PAL.char, 0, 0, 0, 6), box(0.95, 0.95, 0.1, 0x1d1e26, 0, 2.05, 0), box(0.86, 0.86, 0.03, 0xfff4dc, 0, 2.095, 0.06, { glow: 1.1 })), s * 3.75, 0, 1.0, -s * 0.75));
    for (const s of [-1, 1]) g.add(at(group(box(0.56, 0.07, 0.54, PAL.walnut, 0, 0.4, 0), box(0.5, 0.05, 0.48, 0xa8453a, 0, 0.45, 0), box(0.56, 0.75, 0.06, PAL.walnut, 0, 0.45, -0.27), ...[-0.23, 0.23].flatMap(x => [-0.22, 0.22].map(z => box(0.06, 0.4, 0.06, PAL.walnut, x, 0, z)))), s * 0.46, 0, 0, -s * 0.12));
    g.add(box(2.7, 0.34, 0.7, tint(tone, -0.08), 0, 0, -1.0));      // a step for the back row
    g.add(at(group(cyl(0.16, 0.12, 0.4, PAL.teal, 0, 0, 0, 8), ball(0.42, PAL.sage, 0, 0.8, 0, 1)), -3.0, 0, -1.4));
    const seat = [{ ...mark(-0.46, 0.0, 0.12, true), y: 0 }, { ...mark(0.46, 0.0, -0.12, true), y: 0 }], stand = [mark(1.28, -0.1, -0.16), mark(-1.28, -0.1, 0.16), mark(1.95, -0.35, -0.22), mark(-1.95, -0.35, 0.22), { ...mark(0, -1.0, 0), y: 0.34 }, mark(2.6, -0.65, -0.28), mark(-2.6, -0.65, 0.28), { ...mark(0.85, -1.0, -0.08), y: 0.34 }, { ...mark(-0.85, -1.0, 0.08), y: 0.34 }];
    return { group: g, indoor: true, marks: child ? { main: mark(0, 0.85, 0), others: [...seat, ...stand] } : { main: seat[0], others: [seat[1], ...stand] },
      lights: [{ x: -2.6, y: 2.7, z: 2.6, color: 0xffecd0, intensity: 17, distance: 9, always: true }, { x: 2.8, y: 2.6, z: 2.4, color: 0xffe0b8, intensity: 14, distance: 9, always: true }],
      camera: { pos: [0, 1.55, 8.6], look: [0, 1.02, -0.2], fov: 25 }, cameras: [{ name: 'FAMILY ALBUM', pos: [0.5, 1.5, 7.4], look: [0, 1.0, -0.2], fov: 27 }] };
  },
};
