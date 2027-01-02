// gear.js — hobby equipment and keepsakes that show up at home. See docs/CONTRACT.md.
// hobbyGear(id, { skill, rng }): on the floor, footprint ≤ 1 x 0.6 m, back against -z; more and better things with skill.
// keepsake(k, rng): ≤ 0.25 m, for a shelf.
import { THREE, PAL, box, cyl, cone, ball, prism, beam, group, at, tint, pick, range } from './kit.js';
import { plant } from './props.js';

const HOBBY = ['', 'painting', 'guitar', 'gardening', 'running', 'reading', 'chess', 'fishing', 'photography', 'cooking', 'woodwork', 'gaming', 'dancing', 'cycling', 'swimming', 'climbing', 'skiing', 'yoga', 'football', 'tennis', 'surfing', 'hiking', 'birdwatching', 'astronomy', 'beekeeping',
  'pottery', 'knitting', 'sewing', 'model_trains', 'baking', 'piano', 'singing', 'theatre', 'writing', 'collecting', 'magic', 'motorbikes'];
export const GEAR_IDS = HOBBY.slice(1);
const BRIGHT = [PAL.coral, PAL.teal, PAL.mustard, PAL.denim, PAL.sage, PAL.rose, PAL.wine, PAL.lilac];
const some = r => pick(r, BRIGHT);
const scale = (o, x, y, z) => { o.scale.x *= x; o.scale.y *= y; o.scale.z *= z; return o; };
const turn = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };
const move = (o, x, y, z) => { o.position.set(x, y, z); return o; };
/** A disc or wheel standing upright, axis along z; x, y is its centre. */
const wheel = (r, t, color, x, y, z, seg = 12) => turn(cyl(r, r, t, color, x, y, z - t / 2, seg), Math.PI / 2);
const tori = new Map();
/** Ring standing upright in the x-y plane: tyres, coils, frames. Centre at x, y, z. */
function hoop(r, t, color, x, y, z, seg = 14) {
  const k = `${(t / r).toFixed(2)}|${seg}`; let g = tori.get(k); if (!g) { g = new THREE.TorusGeometry(1, t / r, 4, seg); g.userData.shared = true; tori.set(k, g); }
  const m = new THREE.Mesh(g, ball(1, color).material); m.scale.setScalar(r); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
}
/** Wall-side rack or shelf board with legs. */
const stand = (w, h, d, color = PAL.oak) => [box(w, 0.035, d, color, 0, h - 0.035, 0), ...[-1, 1].flatMap(x => [-1, 1].map(z => box(0.035, h - 0.035, 0.035, tint(color, -0.07), x * (w / 2 - 0.03), 0, z * (d / 2 - 0.03))))];
const lean = (o, x, z, a = -0.16) => { const g = group(o); g.position.set(x, 0, z); g.rotation.x = a; return g; };
const cup = (h, color = PAL.mustard) => group(box(h * 0.42, h * 0.16, h * 0.42, PAL.walnut), cyl(h * 0.05, h * 0.09, h * 0.3, color, 0, h * 0.16, 0, 6), cyl(h * 0.27, h * 0.12, h * 0.46, color, 0, h * 0.44, 0, 8), ...[-1, 1].map(s => hoop(h * 0.11, h * 0.028, color, s * h * 0.29, h * 0.72, 0, 8)));
const medal = (r, k = PAL.mustard) => group(box(0.03, 0.16, 0.006, r), wheel(0.032, 0.012, k, 0, -0.012, 0.004, 9));
const bottle = (h, color, x, y, z) => group(cyl(h * 0.17, h * 0.17, h * 0.62, color, x, y, z, 7), cyl(h * 0.06, h * 0.16, h * 0.18, color, x, y + h * 0.62, z, 7), cyl(h * 0.06, h * 0.06, h * 0.2, tint(color, 0.1), x, y + h * 0.8, z, 6));
const books = (r, n, x, y, z, w = 0.2) => Array.from({ length: n }, (_, i) => at(box(w, 0.035, w * 0.72, some(r)), x, y + i * 0.035, z, (r() - 0.5) * 0.4));

// ─── HOBBIES: (skill 0-1, rng) → parts ───────────────────────────────────────
const G = {
  painting(s, r) {
    const cw = 0.42 + s * 0.12, ch = 0.36 + s * 0.12, art = [box(cw, ch, 0.025, PAL.white, 0, 0, 0), ...picture(s, r, cw - 0.03, ch - 0.03, 0.014)];
    return [beam([-0.27, 0, 0.12], [-0.03, 1.45, -0.12], 0.03, PAL.oak), beam([0.27, 0, 0.12], [0.03, 1.45, -0.12], 0.03, PAL.oak), beam([0, 0, -0.27], [0, 1.4, -0.12], 0.03, PAL.walnut), box(0.5, 0.03, 0.07, PAL.oak, 0, 0.68, 0.04), turn(move(group(...art), 0, 0.71, 0.03), -0.16),
      cyl(0.045, 0.038, 0.1, PAL.teal, 0.38, 0.0, 0.1, 7), ...[-1, 0, 1].map(i => beam([0.38, 0.06, 0.1], [0.38 + i * 0.03, 0.24, 0.1 + i * 0.012], 0.01, some(r))), ...(s > 0.35 ? [lean(group(box(0.34, 0.44, 0.02, PAL.white), ...picture(s, r, 0.31, 0.41, 0.011)), -0.31, -0.18)] : []), ...(s > 0.7 ? [lean(group(box(0.3, 0.3, 0.02, PAL.walnut), ...picture(s, r, 0.26, 0.26, 0.011)), 0.32, -0.2)] : [])];
  },
  guitar(s, r) {
    const wood = pick(r, [PAL.honey, PAL.rust, PAL.oak, PAL.teal]);
    return [lean(guitar(1, wood), -0.18, -0.02), beam([-0.3, 0, 0.12], [-0.18, 0.25, -0.1], 0.02, PAL.char), beam([-0.06, 0, 0.12], [-0.18, 0.25, -0.1], 0.02, PAL.char),
      ...(s > 0.3 ? [box(0.4, 0.38, 0.22, PAL.char, 0.25, 0, -0.14), box(0.36, 0.24, 0.01, PAL.stone, 0.25, 0.03, -0.025), box(0.36, 0.05, 0.01, PAL.butter, 0.25, 0.3, -0.025)] : [box(0.24, 0.01, 0.3, PAL.cream, 0.2, 0, 0.08)]), ...(s > 0.65 ? [lean(guitar(0.92, PAL.wine, true), 0.02, -0.18, -0.1)] : [])];
  },
  gardening(s, r) {
    return [...stand(0.9, 0.62, 0.36, PAL.walnut), box(0.86, 0.025, 0.32, PAL.oak, 0, 0.18, 0), ...[-0.32, -0.08, 0.15].map((x, i) => at(plant({ h: 0.3 + s * 0.35 * r() + s * 0.12, pot: pick(r, [PAL.clay, PAL.brick, PAL.cream]), leaf: pick(r, [PAL.leaf, PAL.moss, PAL.sage]) }), x, 0.62, 0, r() * 3, 0.62)),
      at(can(PAL.teal), 0.29, 0.62, 0.02, 0.4), cyl(0.1, 0.075, 0.13, PAL.clay, -0.28, 0.205, 0, 8), cyl(0.1, 0.075, 0.13, PAL.brick, -0.28, 0.25, 0, 8), box(0.24, 0.16, 0.2, PAL.sand, 0.18, 0.205, 0), ...(s > 0.4 ? [0, 1, 2].map(i => ball(0.05, PAL.coral, 0.1 + i * 0.075, 0.39, 0.03, 0)) : []), ...(s > 0.7 ? [move(scale(ball(0.13, 0xe08a3c, 0, 0, 0), 1.2, 0.8, 1), -0.02, 0.1, 0.17)] : [])];
  },
  running(s, r) {
    const k = some(r); return [...stand(0.7, 0.3, 0.3), shoe(k, -0.2, 0.3, 0), shoe(k, -0.08, 0.3, 0.01), ...(s > 0.3 ? [shoe(PAL.white, 0.12, 0.3, 0), shoe(PAL.white, 0.24, 0.3, 0)] : []), shoe(PAL.char, -0.15, 0.02, 0.02), shoe(PAL.char, -0.03, 0.02, 0.04), bottle(0.2, PAL.sky, 0.22, 0, 0.04), beam([-0.34, 0.95, -0.2], [0.34, 0.95, -0.2], 0.025, PAL.walnut), box(0.03, 0.95, 0.03, PAL.walnut, -0.33, 0, -0.2), box(0.03, 0.95, 0.03, PAL.walnut, 0.33, 0, -0.2),
      ...Array.from({ length: 1 + Math.round(s * 6) }, (_, i) => move(medal(BRIGHT[i % 8], pick(r, [PAL.mustard, PAL.steel, PAL.honey])), -0.27 + i * 0.09, 0.79, -0.18))];
  },
  reading(s, r) {
    const n = 3 + Math.round(s * 5); return [box(0.72, 0.035, 0.3, PAL.walnut, -0.1, 0.4, -0.1), box(0.035, 0.75 + s * 0.6, 0.3, PAL.walnut, -0.46, 0, -0.1), box(0.035, 0.75 + s * 0.6, 0.3, PAL.walnut, 0.26, 0, -0.1), box(0.72, 0.035, 0.3, PAL.walnut, -0.1, 0.05, -0.1), box(0.75, 0.035, 0.3, PAL.walnut, -0.1, 0.75 + s * 0.6, -0.1), ...(s > 0.4 ? [box(0.72, 0.035, 0.3, PAL.walnut, -0.1, 0.75, -0.1), ...row(r, 0.785, 0.4 + s * 0.24)] : []), ...row(r, 0.085, 0.3 + s * 0.34), ...row(r, 0.435, 0.25 + s * 0.4), ...books(r, n, 0.36, 0, 0.06), at(openBook(), 0.355, n * 0.035, 0.06, 0.3)];
  },
  chess(s, r) {
    const sq = 0.05, g = [...stand(0.56, 0.5, 0.5, PAL.walnut), box(0.44, 0.025, 0.44, PAL.bark, 0, 0.5, 0)];
    for (let i = 0; i < 32; i++) { const x = i % 4 * 2 + ((i / 4 | 0) % 2), z = i / 4 | 0; g.push(box(sq, 0.004, sq, PAL.cream, (x - 3.5) * sq, 0.525, (z - 3.5) * sq)); }
    for (let i = 0; i < 18; i++) { const x = r() * 8 | 0, z = i % 2 ? r() * 4 | 0 : 4 + (r() * 4 | 0), h = i < 4 ? 0.1 : 0.055, k = i % 2 ? PAL.ink : PAL.white; g.push(cyl(0.01, 0.019, h, k, (x - 3.5) * sq, 0.528, (z - 3.5) * sq, 6), ball(0.013, k, (x - 3.5) * sq, 0.53 + h, (z - 3.5) * sq, 0)); }
    if (s > 0.3) g.push(box(0.17, 0.09, 0.05, PAL.oak, 0.38, 0, 0.1), wheel(0.033, 0.01, PAL.white, 0.34, 0.045, 0.13, 9), wheel(0.033, 0.01, PAL.white, 0.42, 0.045, 0.13, 9)); if (s > 0.6) g.push(at(cup(0.26), -0.39, 0, -0.1), ...books(r, 4, 0.39, 0, -0.14, 0.17)); return g;
  },
  fishing(s, r) {
    const rods = 1 + Math.round(s * 2.4), g = [box(0.4, 0.2, 0.22, PAL.moss, 0.18, 0, 0.08), box(0.42, 0.04, 0.24, tint(PAL.moss, -0.08), 0.18, 0.2, 0.08), box(0.14, 0.03, 0.03, PAL.char, 0.18, 0.25, 0.08), cyl(0.12, 0.09, 0.2, PAL.steel, -0.2, 0, 0.12, 9), box(0.86, 0.04, 0.05, PAL.walnut, 0, 0.7, -0.24), box(0.04, 0.72, 0.05, PAL.walnut, -0.41, 0, -0.24), box(0.04, 0.72, 0.05, PAL.walnut, 0.41, 0, -0.24)];
    for (let i = 0; i < rods; i++) { const x = -0.32 + i * 0.2; g.push(beam([x, 0.02, -0.16], [x + 0.06, 1.75 + i * 0.05, -0.23], 0.016, some(r)), cyl(0.02, 0.02, 0.26, PAL.sand, x, 0.02, -0.16, 6), wheel(0.04, 0.05, PAL.char, x + 0.03, 0.36, -0.14, 8)); }
    if (s > 0.5) g.push(turn(move(fish(PAL.teal, 0.2), 0.32, 0.44, -0.2), 0, 0, 0.12)); return g;
  },
  photography(s, r) {
    const g = [...tripod(1.15, PAL.char, -0.12), at(camera(1), -0.12, 1.15, 0), box(0.3, 0.2, 0.2, PAL.char, 0.3, 0, 0.1), box(0.31, 0.03, 0.21, PAL.rust, 0.3, 0.2, 0.1)];
    if (s > 0.3) g.push(turn(cyl(0.05, 0.04, 0.16, PAL.ink, -0.12, 1.21, 0.07, 9), Math.PI / 2)); if (s > 0.35) for (let i = 0; i < 4 + s * 3; i++) g.push(box(0.12, 0.14, 0.008, PAL.white, 0.1 + (i % 3) * 0.15, 1.25 - (i / 3 | 0) * 0.19, -0.27), box(0.1, 0.09, 0.01, pick(r, [PAL.sky, PAL.char, PAL.peach, PAL.moss]), 0.1 + (i % 3) * 0.15, 1.29 - (i / 3 | 0) * 0.19, -0.268));
    if (s > 0.35) g.push(beam([0, 1.4, -0.275], [0.48, 1.4, -0.275], 0.012, PAL.char)); return g;
  },
  cooking(s, r) {
    const g = [...stand(0.8, 0.82, 0.42), box(0.76, 0.03, 0.38, PAL.oak, 0, 0.3, 0), cyl(0.15, 0.14, 0.15, PAL.coral, -0.2, 0.82, 0, 10), cyl(0.155, 0.155, 0.02, tint(PAL.coral, -0.08), -0.2, 0.97, 0, 10), ball(0.02, PAL.char, -0.2, 1, 0, 0), box(0.24, 0.025, 0.16, PAL.honey, 0.16, 0.82, 0.06), ball(0.035, PAL.coral, 0.12, 0.88, 0.06, 1), ball(0.03, PAL.leaf, 0.2, 0.875, 0.05, 1), cyl(0.16, 0.12, 0.09, PAL.steel, -0.18, 0.33, 0, 10), cyl(0.13, 0.13, 0.12, PAL.teal, 0.18, 0.33, 0, 10)];
    if (s > 0.25) g.push(beam([-0.38, 1.5, -0.2], [0.38, 1.5, -0.2], 0.025, PAL.char), box(0.03, 0.7, 0.03, PAL.char, -0.37, 0.82, -0.2), box(0.03, 0.7, 0.03, PAL.char, 0.37, 0.82, -0.2), ...Array.from({ length: 2 + Math.round(s * 3) }, (_, i) => { const x = -0.29 + i * 0.145, R = 0.06 + (i % 2) * 0.014; return [box(0.018, 0.16, 0.012, PAL.char, x, 1.33, -0.18), wheel(R, 0.03, i % 2 ? PAL.char : PAL.honey, x, 1.29, -0.18, 10)]; }).flat());
    if (s > 0.6) g.push(...books(r, 5, 0.3, 0.82, -0.12, 0.16), box(0.05, 0.12, 0.09, PAL.walnut, 0.03, 0.82, -0.13), ...[0, 1, 2].map(i => box(0.01, 0.06, 0.02, PAL.char, 0.03, 0.93, -0.16 + i * 0.03))); return g;
  },
  woodwork(s, r) {
    const g = [box(0.96, 0.08, 0.46, PAL.oak, 0, 0.74, 0), ...[-0.4, 0.4].flatMap(x => [-0.17, 0.17].map(z => box(0.08, 0.74, 0.08, PAL.walnut, x, 0, z))), box(0.8, 0.05, 0.36, PAL.walnut, 0, 0.18, 0), box(0.12, 0.09, 0.14, PAL.steel, -0.38, 0.82, 0.13), box(0.03, 0.1, 0.16, PAL.steel, -0.3, 0.82, 0.13), at(group(box(0.26, 0.07, 0.07, PAL.honey), box(0.05, 0.06, 0.03, PAL.char, -0.06, 0.07, 0)), 0.12, 0.82, 0.08, 0.25), ...[0, 1, 2].map(i => at(cyl(0.02, 0.02, 0.012, PAL.sand, 0, 0, 0, 5), 0.02 + i * 0.09, 0.82, 0.18 - i * 0.04, i)), ...[0, 1, 2].map(i => box(0.7, 0.03, 0.08, i % 2 ? PAL.sand : PAL.oak, 0, 0.23 + i * 0.03, -0.05 + i * 0.04))];
    if (s > 0.25) g.push(box(0.92, 0.56, 0.025, PAL.walnut, 0, 0.92, -0.25), hammer(-0.34, 0.98, -0.22), saw(-0.12, 1.2, -0.22), ...[0, 1, 2, 3].map(i => group(box(0.018, 0.12, 0.015, PAL.steel, 0.16 + i * 0.075, 1.08, -0.22), box(0.026, 0.09, 0.024, pick(r, [PAL.coral, PAL.mustard]), 0.16 + i * 0.075, 1.2, -0.22))));
    if (s > 0.6) g.push(at(group(box(0.16, 0.13, 0.12, PAL.honey), prism(0.2, 0.08, 0.16, PAL.brick, 0, 0.13, 0), wheel(0.022, 0.01, PAL.ink, 0, 0.075, 0.06, 7)), 0.36, 0.82, -0.08)); return g;
  },
  gaming(s, r) {
    const w = 0.5 + s * 0.24, g = [...stand(0.96, 0.7, 0.46, PAL.char), box(w, w * 0.58, 0.03, PAL.ink, 0, 0.82, -0.12), box(w - 0.04, w * 0.58 - 0.04, 0.01, PAL.screen, 0, 0.84, -0.1, { glow: 0.9 }), box(0.06, 0.13, 0.04, PAL.ink, 0, 0.7, -0.13), box(0.2, 0.015, 0.12, PAL.ink, 0, 0.7, -0.1), box(0.34, 0.02, 0.12, PAL.navy, -0.06, 0.7, 0.1), box(0.05, 0.025, 0.08, some(r), 0.2, 0.7, 0.1), box(0.18, 0.4, 0.36, PAL.ink, 0.34, 0.02, 0), box(0.01, 0.3, 0.02, pick(r, [PAL.neon, PAL.screen, PAL.mint]), 0.3, 0.07, 0.185, { glow: 1.2 })];
    if (s > 0.35) g.push(hoop(0.075, 0.014, PAL.char, -0.4, 0.8, 0.04, 10), box(0.03, 0.06, 0.05, PAL.neon, -0.475, 0.74, 0.04), box(0.03, 0.06, 0.05, PAL.neon, -0.325, 0.74, 0.04), at(pad(some(r)), -0.24, 0.02, 0.06, 0.5), at(pad(some(r)), -0.06, 0.02, 0.1, -0.4)); if (s > 0.65) g.push(at(cup(0.2), 0.41, 0.7, -0.13)); return g;
  },
  dancing(s, r) {
    const k = pick(r, [PAL.wine, PAL.coral, PAL.plum, PAL.teal]), g = [box(0.5, 1.6, 0.04, PAL.walnut, -0.18, 0, -0.25), box(0.42, 1.5, 0.02, PAL.fog, -0.18, 0.05, -0.225, { glow: 0.12 }), box(0.3, 0.18, 0.18, PAL.char, 0.26, 0, -0.1), wheel(0.055, 0.02, PAL.stone, 0.19, 0.09, -0.005, 9), wheel(0.055, 0.02, PAL.stone, 0.33, 0.09, -0.005, 9), beam([0.16, 0.18, -0.1], [0.36, 0.18, -0.1], 0.015, PAL.steel), shoe(k, -0.02, 0, 0.12), shoe(k, 0.1, 0, 0.16)];
    if (s > 0.35) g.push(cone(0.2, 0.55, k, 0.3, 0.55, -0.12, 9), cyl(0.09, 0.05, 0.22, k, 0.3, 1.02, -0.12, 8), box(0.02, 0.5, 0.02, PAL.char, 0.3, 0.18, -0.12)); if (s > 0.65) g.push(at(cup(0.24), -0.36, 0, 0.12)); return g;
  },
  cycling(s, r) {
    const k = some(r), g = [at(bicycle(k, s > 0.5), 0, 0, 0, 0, 0.97), box(0.04, 0.55, 0.04, PAL.char, 0, 0, -0.2), box(0.3, 0.03, 0.16, PAL.char, 0, 0, -0.16), scale(ball(0.09, k, 0.02, 0.58, -0.2, 1), 1.3, 0.75, 1), bottle(0.17, PAL.sky, -0.4, 0, 0.18)];
    if (s > 0.4) g.push(cyl(0.05, 0.05, 0.03, PAL.char, 0.36, 0, 0.2, 9), cyl(0.02, 0.02, 0.42, PAL.steel, 0.36, 0.03, 0.2, 6), box(0.16, 0.025, 0.025, PAL.char, 0.36, 0.45, 0.2)); if (s > 0.7) g.push(move(medal(PAL.coral), -0.05, 0.4, -0.17), move(medal(PAL.navy, PAL.steel), 0.05, 0.38, -0.17)); return g;
  },
  swimming(s, r) {
    const g = [...stand(0.6, 0.42, 0.34, PAL.white), box(0.3, 0.1, 0.22, PAL.teal, -0.12, 0.42, 0), box(0.3, 0.05, 0.22, PAL.white, -0.12, 0.52, 0), goggles(-0.12, 0.6, 0.06, some(r)), scale(ball(0.08, some(r), 0.18, 0.42, 0, 1), 1, 0.9, 1.15), at(box(0.26, 0.4, 0.05, PAL.coral), -0.36, 0, -0.12, 0.2), ...[0.16, 0.3].map((x, i) => group(prism(0.13, 0.03, 0.4, PAL.mustard, x, 0, 0.02 + i * 0.03), box(0.08, 0.06, 0.12, PAL.char, x, 0.01, -0.12)))];
    if (s > 0.35) g.push(...Array.from({ length: Math.round(s * 5) }, (_, i) => move(medal(BRIGHT[i], i % 2 ? PAL.steel : PAL.mustard), -0.24 + i * 0.11, 0.2, 0.19))); if (s > 0.7) g.push(at(cup(0.24), 0.2, 0.5, -0.1)); return g;
  },
  climbing(s, r) {
    const g = [box(0.7, 1.35 + s * 0.5, 0.06, PAL.sand, 0, 0, -0.26), ...Array.from({ length: 8 + Math.round(s * 9) }, (_, i) => scale(ball(0.045, BRIGHT[i % 8], -0.27 + r() * 0.54, 0.2 + (i / (8 + s * 9)) * (1.1 + s * 0.45), -0.215, 0), 1.2, 0.9, 0.7)), ...[0, 1, 2, 3].map(i => turn(move(hoop(0.12, 0.018, PAL.coral, 0, 0, 0, 12), 0.2, 0.03 + i * 0.03, 0.08), Math.PI / 2)), shoe(PAL.mustard, -0.2, 0, 0.12), shoe(PAL.mustard, -0.09, 0, 0.1), cyl(0.06, 0.05, 0.13, PAL.denim, -0.33, 0, 0.02, 8)];
    if (s > 0.4) g.push(...[0, 1, 2, 3].map(i => hoop(0.028, 0.007, i % 2 ? PAL.steel : PAL.teal, 0.4, 0.95 - i * 0.05, -0.2, 7)), beam([0.4, 1.0, -0.22], [0.4, 0.72, -0.22], 0.015, PAL.wine)); return g;
  },
  skiing(s, r) {
    const k1 = some(r), pair = (x, k) => [0, 0.09].flatMap(d => [lean(group(box(0.07, 1.62, 0.018, k), box(0.07, 0.12, 0.04, PAL.char, 0, 0.7, 0.025), turn(box(0.07, 0.1, 0.018, k, 0, 1.6, 0), 0.5)), x + d, -0.1, -0.09)]);
    const g = [box(0.8, 0.06, 0.06, PAL.walnut, 0, 1.05, -0.25), box(0.05, 1.1, 0.06, PAL.walnut, -0.4, 0, -0.25), box(0.05, 1.1, 0.06, PAL.walnut, 0.4, 0, -0.25), ...pair(-0.28, k1), beam([0, 0, -0.06], [0, 1.15, -0.2], 0.014, PAL.steel), beam([0.06, 0, -0.06], [0.06, 1.15, -0.2], 0.014, PAL.steel), hoop(0.04, 0.007, PAL.char, 0, 0.1, -0.07, 8), hoop(0.04, 0.007, PAL.char, 0.06, 0.1, -0.07, 8), boot(PAL.white, 0.14, 0, 0.1), boot(PAL.white, 0.27, 0, 0.12)];
    if (s > 0.4) g.push(...pair(0.2, some(r))); if (s > 0.3) g.push(scale(ball(0.11, k1, -0.28, 0.11, 0.12, 1), 1, 0.95, 1.1), box(0.17, 0.06, 0.03, PAL.ink, -0.28, 0.1, 0.225)); return g;
  },
  yoga(s, r) {
    const k = pick(r, [PAL.lilac, PAL.teal, PAL.rose, PAL.sage]), g = [box(0.56, 0.02, 0.56, k, -0.18, 0, 0), turn(cyl(0.06, 0.06, 0.56, k, 0.1, 0.06, -0.28, 10), Math.PI / 2), box(0.2, 0.09, 0.12, PAL.oak, 0.32, 0, 0.16), at(plant({ h: 0.5, pot: PAL.cream }), 0.36, 0, -0.13, 0, 0.8), ...(s > 0.3 ? [box(0.2, 0.09, 0.12, PAL.plum, 0.32, 0.09, 0.16), scale(ball(0.13, PAL.mustard, -0.3, 0.07, -0.1, 1), 1.2, 0.5, 1.2)] : []), ...(s > 0.6 ? [cyl(0.06, 0.03, 0.05, PAL.honey, -0.05, 0.02, 0.16, 9), cyl(0.012, 0.012, 0.14, PAL.walnut, 0.06, 0.02, 0.16, 5)] : [])]; return g;
  },
  football(s, r) {
    const k = some(r), g = [soccer(0.11, 0.05, 0.11, 0.12), turn(box(0.4, 0.38, 0.02, k, 0, 0.72, -0.24), 0), box(0.56, 0.13, 0.02, k, 0, 0.97, -0.24), box(0.12, 0.14, 0.004, PAL.white, 0, 0.82, -0.228), box(0.7, 0.03, 0.03, PAL.walnut, 0, 1.1, -0.26), box(0.03, 1.12, 0.03, PAL.walnut, -0.36, 0, -0.26), box(0.03, 1.12, 0.03, PAL.walnut, 0.36, 0, -0.26), shoe(PAL.ink, -0.26, 0, 0.1), shoe(PAL.ink, -0.14, 0, 0.13), ...[0, 1, 2].map(i => cone(0.075, 0.09, 0xe08a3c, 0.32, i * 0.03, 0.1, 8))];
    if (s > 0.35) g.push(soccer(0.1, 0.27, 0.1, -0.12)); if (s > 0.6) g.push(at(cup(0.34), -0.18, 0, -0.14)); return g;
  },
  tennis(s, r) {
    const k = some(r), g = [...stand(0.7, 0.36, 0.3), lean(racket(k), -0.22, 0.14, -0.38), ...(s > 0.3 ? [lean(racket(some(r)), 0.06, 0.16, -0.38)] : []), cyl(0.04, 0.04, 0.22, PAL.sky, 0.26, 0.36, 0, 8), ...[0, 1, 2, 3].map(i => ball(0.034, 0xd7de6a, 0.1 + i * 0.09, 0.034, 0.22 - (i % 2) * 0.09, 1))]; if (s > 0.35) g.push(box(0.4, 0.2, 0.2, PAL.navy, 0.05, 0, -0.06)); if (s > 0.65) g.push(at(cup(0.3), 0.08, 0.36, -0.03)); return g;
  },
  surfing(s, r) {
    const board = (k, h, x) => lean(group(move(scale(ball(0.5, k, 0, 0, 0, 1), 0.46, h, 0.055), 0, h / 2, 0), box(0.03, h * 0.86, 0.012, PAL.white, 0, h * 0.07, 0.025), prism(0.012, 0.12, 0.1, PAL.char, 0, 0.12, -0.07)), x, -0.08, -0.1);
    return [board(some(r), 1.75, -0.24), ...(s > 0.35 ? [board(some(r), 2.0, 0.2)] : []), cyl(0.05, 0.05, 0.05, PAL.cream, 0.0, 0, 0.18, 8), hoop(0.07, 0.01, PAL.ink, 0.38, 0.08, 0.1, 9), box(0.5, 0.02, 0.16, PAL.sand, 0, 0, 0.16), ...(s > 0.6 ? [turn(box(0.26, 0.66, 0.06, PAL.navy, 0.37, 0.6, -0.2), 0, -0.4), scale(ball(0.03, PAL.peach, -0.14, 0.03, 0.17, 0), 1.3, 0.8, 1)] : [])];
  },
  hiking(s, r) {
    const k = some(r), g = [box(0.32, 0.44, 0.2, k, -0.12, 0, -0.08), scale(ball(0.17, tint(k, -0.06), -0.12, 0.45, -0.08, 1), 1, 0.5, 0.7), box(0.22, 0.18, 0.08, tint(k, 0.06), -0.12, 0.05, 0.05), turn(cyl(0.06, 0.06, 0.34, PAL.mustard, 0.05, 0.56, -0.08, 9), 0, 0, Math.PI / 2), boot(PAL.walnut, 0.16, 0, 0.12), boot(PAL.walnut, 0.29, 0, 0.09), beam([0.36, 0, -0.1], [0.32, 1.15, -0.25], 0.02, PAL.oak)];
    if (s > 0.3) g.push(beam([0.42, 0, -0.1], [0.4, 1.15, -0.25], 0.02, PAL.oak), at(box(0.26, 0.012, 0.18, PAL.cream), -0.34, 0, 0.18, 0.3), at(box(0.12, 0.014, 0.18, PAL.moss), -0.32, 0, 0.18, 0.3)); if (s > 0.6) g.push(cyl(0.05, 0.05, 0.03, PAL.honey, -0.2, 0, 0.18, 9), ...[0, 1, 2, 3, 4].map(i => box(0.045, 0.045, 0.006, BRIGHT[i], -0.23 + (i % 3) * 0.08, 0.27 + (i / 3 | 0) * 0.07, 0.022))); return g;
  },
  birdwatching(s, r) {
    const g = [...stand(0.5, 0.6, 0.34), at(binoculars(), -0.1, 0.6, 0.05, 0.3), openBookAt(0.12, 0.6, 0.04), scale(cyl(0.13, 0.13, 0.03, PAL.moss, -0.36, 0, 0.14, 9), 1.15, 1, 1), cyl(0.075, 0.085, 0.08, PAL.moss, -0.36, 0.03, 0.14, 9)];
    if (s > 0.25) g.push(cyl(0.02, 0.025, 1.2, PAL.walnut, 0.38, 0, -0.14, 6), box(0.2, 0.18, 0.18, PAL.oak, 0.38, 1.2, -0.14), prism(0.26, 0.11, 0.26, PAL.brick, 0.38, 1.38, -0.14), wheel(0.03, 0.01, PAL.ink, 0.38, 1.3, -0.05, 8), at(bird(some(r)), 0.38, 1.49, -0.12, 0.7)); if (s > 0.6) g.push(at(bird(PAL.sky), -0.02, 0.6, -0.1, -0.5), ...books(r, 4, 0, 0, 0.02)); return g;
  },
  astronomy(s, r) {
    const L = 0.62 + s * 0.4, k = pick(r, [PAL.white, PAL.navy, PAL.wine]), tube = turn(group(cyl(0.05 + s * 0.045, 0.05 + s * 0.035, L, k, 0, -L * 0.4, 0, 10), cyl(0.06 + s * 0.05, 0.06 + s * 0.05, 0.07, PAL.char, 0, L * 0.58, 0, 10), cyl(0.025, 0.025, 0.12, PAL.char, 0, -L * 0.4 - 0.1, 0, 7), cyl(0.014, 0.014, 0.18, PAL.char, 0.07 + s * 0.045, -L * 0.2, 0, 6)), 0, 0, -0.75);
    return [...tripod(0.95, PAL.walnut, -0.08), move(tube, -0.08, 1.06, 0), at(box(0.28, 0.012, 0.28, PAL.navy), 0.31, 0, 0.1, 0.3), ...Array.from({ length: 7 }, () => ball(0.009, PAL.butter, 0.21 + r() * 0.2, 0.015, r() * 0.2, 0)), ...(s > 0.4 ? [cyl(0.05, 0.07, 0.03, PAL.walnut, 0.36, 0, -0.18, 8), cyl(0.01, 0.01, 0.1, PAL.walnut, 0.36, 0.03, -0.18, 5), ball(0.1, PAL.honey, 0.36, 0.22, -0.18, 1), turn(hoop(0.13, 0.01, PAL.butter, 0.36, 0.22, -0.17, 14), 1.25, 0.2)] : [])];
  },
  beekeeping(s, r) {
    const n = 2 + Math.round(s * 2), g = [...[-0.16, 0.16].map(x => box(0.05, 0.12, 0.4, PAL.walnut, x - 0.18, 0, -0.04)), ...Array.from({ length: n }, (_, i) => [box(0.42, 0.18, 0.42, i % 2 ? PAL.butter : PAL.white, -0.18, 0.12 + i * 0.19, -0.04), box(0.12, 0.025, 0.01, PAL.char, -0.18, 0.21 + i * 0.19, 0.175)]).flat(), box(0.48, 0.05, 0.48, PAL.steel, -0.18, 0.12 + n * 0.19, -0.04), cyl(0.065, 0.065, 0.16, PAL.steel, 0.2, 0, 0.12, 8), cone(0.065, 0.09, PAL.steel, 0.2, 0.16, 0.12, 8), box(0.08, 0.13, 0.05, PAL.rust, 0.29, 0.03, 0.12)];
    for (let i = 0; i < 1 + Math.round(s * 5); i++) g.push(cyl(0.045, 0.045, 0.085, 0xe0a030, 0.16 + (i % 3) * 0.105, (i / 3 | 0) * 0.105, -0.16, 8), cyl(0.047, 0.047, 0.018, PAL.white, 0.16 + (i % 3) * 0.105, 0.085 + (i / 3 | 0) * 0.105, -0.16, 8));
    g.push(...[0, 1, 2].map(i => scale(ball(0.014, PAL.mustard, -0.05 + i * 0.07, 0.72 + i * 0.09 + s * 0.2, 0.2, 0), 1.5, 1, 1))); return g;
  },
  pottery(s, r) {
    const g = [box(0.5, 0.42, 0.46, PAL.steel, -0.2, 0, 0), cyl(0.2, 0.2, 0.03, PAL.fog, -0.2, 0.46, 0, 12), cyl(0.05, 0.05, 0.05, PAL.char, -0.2, 0.42, 0, 8), cyl(0.09, 0.06, 0.09 + s * 0.09, PAL.clay, -0.2, 0.49, 0, 10), cyl(0.072, 0.072, 0.006, tint(PAL.clay, -0.12), -0.2, 0.577 + s * 0.09, 0, 10), ...stand(0.36, 0.86, 0.3).map(o => { o.position.x += 0.3; return o; }), box(0.34, 0.03, 0.28, PAL.oak, 0.3, 0.42, 0)];
    for (let i = 0; i < 2 + Math.round(s * 5); i++) g.push(at(vase(pick(r, [PAL.teal, PAL.cream, PAL.clay, PAL.sage, PAL.denim]), 0.12 + r() * 0.1 * (0.5 + s), r, s < 0.35), 0.18 + (i % 3) * 0.12, i < 3 ? 0.86 : 0.45, i % 2 ? 0.05 : -0.05)); return g;
  },
  knitting(s, r) {
    const k = some(r), g = [cyl(0.2, 0.15, 0.2, PAL.honey, -0.24, 0, 0.06, 10), cyl(0.205, 0.205, 0.03, PAL.walnut, -0.24, 0.19, 0.06, 10), ...[0, 1, 2, 3].map(i => yarn(0.085, BRIGHT[(i * 3 + 1) % 8], -0.24 + (i % 2 ? 0.08 : -0.08), 0.25 + (i > 2 ? 0.05 : 0), 0.06 + (i < 2 ? -0.07 : 0.07))), beam([-0.3, 0.2, 0.06], [-0.12, 0.5, 0.0], 0.012, PAL.oak), beam([-0.16, 0.2, 0.06], [-0.36, 0.49, 0.02], 0.012, PAL.oak), ...stand(0.42, 0.4, 0.32).map(o => { o.position.x += 0.24; return o; })];
    const n = 3 + Math.round(s * 7); for (let i = 0; i < n; i++) g.push(box(0.1, 0.02, 0.012, i % 3 ? k : PAL.cream, 0.2, 0.38 - i * 0.02, 0.165)); g.push(box(0.1, 0.012, 0.24, k, 0.2, 0.4, 0.05), yarn(0.06, k, 0.37, 0.46, 0.04)); if (s > 0.4) g.push(...[0, 1, 2].map(i => box(0.26, 0.05, 0.22, BRIGHT[(i * 2 + 2) % 8], 0.24, 0.02 + i * 0.05, 0)));
    if (s > 0.7) g.push(scale(ball(0.07, PAL.mustard, 0.12, 0.47, -0.08, 1), 1, 0.9, 1), ball(0.028, PAL.white, 0.12, 0.55, -0.08, 1)); return g;
  },
  sewing(s, r) {
    const k = some(r), g = [...stand(0.92, 0.72, 0.46), box(0.36, 0.05, 0.16, PAL.white, -0.14, 0.72, 0), box(0.08, 0.2, 0.12, PAL.white, 0, 0.77, 0), box(0.34, 0.08, 0.11, PAL.white, -0.14, 0.95, 0), box(0.05, 0.12, 0.07, PAL.white, -0.28, 0.84, 0), box(0.006, 0.05, 0.006, PAL.steel, -0.28, 0.79, 0), wheel(0.05, 0.03, PAL.teal, 0.055, 0.9, 0.0, 9), cyl(0.018, 0.018, 0.05, PAL.coral, -0.08, 1.03, 0, 7), box(0.26, 0.012, 0.3, k, -0.3, 0.775, 0.04), box(0.26, 0.2, 0.012, k, -0.3, 0.58, 0.23), ...[0, 1, 2, 3].map(i => cyl(0.02, 0.02, 0.05, BRIGHT[i], 0.17 + i * 0.06, 0.72, 0.14, 7))];
    if (s > 0.3) g.push(...[0, 1, 2].map(i => turn(cyl(0.045, 0.045, 0.4, BRIGHT[(i + 3) % 8], 0.4, 0.06 + (i === 2 ? 0.08 : 0), -0.12 + (i === 2 ? 0.05 : i * 0.1), 8), 0, 0, Math.PI / 2))); if (s > 0.55) g.push(cyl(0.11, 0.075, 0.2, k, 0.32, 1.05, -0.08, 9), cyl(0.075, 0.12, 0.1, k, 0.32, 0.95, -0.08, 9), cone(0.16, 0.2, k, 0.32, 0.86, -0.08, 9), cyl(0.025, 0.04, 0.06, PAL.cream, 0.32, 1.25, -0.08, 7), cyl(0.012, 0.012, 0.16, PAL.walnut, 0.32, 0.72, -0.08, 6)); return g;
  },
  model_trains(s, r) {
    const g = [box(0.98, 0.06, 0.56, PAL.moss, 0, 0.6, 0), box(1, 0.09, 0.58, PAL.walnut, 0, 0.53, 0), ...[-0.44, 0.44].flatMap(x => [-0.23, 0.23].map(z => box(0.05, 0.54, 0.05, PAL.walnut, x, 0, z)))], X = 0.38, Z = 0.19, N = 22, on = a => { const c = Math.cos(a), q = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** 0.6 * X, Math.sign(q) * Math.abs(q) ** 0.7 * Z]; };
    for (let i = 0; i < N; i++) { const [x, z] = on(i / N * 6.283), [u, w] = on((i + 1) / N * 6.283); g.push(beam([x, 0.668, z], [u, 0.668, w], 0.022, PAL.char)); }
    for (let i = 0; i < 2 + Math.round(s * 3); i++) { const a = 1.2 + i * 0.33, [x, z] = on(a), [u, w] = on(a + 0.05); g.push(at(group(box(0.085, 0.045, 0.045, i ? BRIGHT[i] : PAL.ink), ...(i ? [box(0.07, 0.012, 0.047, PAL.cream, 0, 0.022, 0)] : [cyl(0.01, 0.008, 0.03, PAL.ink, -0.025, 0.045, 0, 6), box(0.03, 0.03, 0.045, PAL.coral, 0.025, 0.04, 0)])), x, 0.678, z, -Math.atan2(w - z, u - x))); }
    const hut = (x, z, k) => group(box(0.09, 0.06, 0.07, k, x, 0.66, z), prism(0.11, 0.045, 0.09, PAL.brick, x, 0.72, z)); g.push(hut(-0.12, 0, PAL.cream), cone(0.035, 0.1, PAL.pine, 0.16, 0.66, 0.03, 6)); if (s > 0.25) g.push(hut(0.03, -0.04, PAL.peach), cone(0.035, 0.12, PAL.pine, 0.22, 0.66, -0.04, 6), cone(0.03, 0.09, PAL.pine, -0.22, 0.66, 0.05, 6)); if (s > 0.55) g.push(cone(0.12, 0.18, PAL.stone, 0.37, 0.66, -0.17, 6), cone(0.043, 0.065, PAL.white, 0.37, 0.778, -0.17, 6), hut(-0.02, 0.07, PAL.sky), box(0.14, 0.004, 0.06, PAL.water, 0.1, 0.66, 0.1)); return g;
  },
  baking(s, r) {
    const g = [...stand(0.82, 0.8, 0.44), box(0.78, 0.03, 0.4, PAL.oak, 0, 0.32, 0), cyl(0.13, 0.08, 0.11, PAL.mint, -0.24, 0.8, 0.04, 10), scale(ball(0.11, PAL.cream, -0.24, 0.9, 0.04, 1), 1, 0.4, 1), turn(cyl(0.028, 0.028, 0.24, PAL.honey, 0.12, 0.828, 0.14, 8), 0, 0, Math.PI / 2 + 0.2), box(0.15, 0.2, 0.1, PAL.white, 0.28, 0.35, 0), box(0.13, 0.07, 0.102, PAL.coral, 0.28, 0.42, 0), cyl(0.1, 0.1, 0.07, PAL.steel, -0.2, 0.35, 0, 10)];
    if (s > 0.2) g.push(scale(ball(0.09, PAL.honey, 0.02, 0.84, -0.08, 1), 1.5, 0.8, 0.95), ...[-1, 0, 1].map(i => at(box(0.012, 0.01, 0.1, PAL.cream), 0.02 + i * 0.06, 0.905 - Math.abs(i) * 0.008, -0.08, 0.5))); if (s > 0.5) g.push(cyl(0.02, 0.05, 0.06, PAL.white, 0.27, 0.8, -0.05, 8), cyl(0.13, 0.13, 0.012, PAL.white, 0.27, 0.86, -0.05, 12), cyl(0.1, 0.1, 0.08, PAL.rose, 0.27, 0.872, -0.05, 12), cyl(0.07, 0.07, 0.06, PAL.white, 0.27, 0.952, -0.05, 12), ball(0.02, PAL.wine, 0.27, 1.025, -0.05, 0)); if (s > 0.75) g.push(at(cup(0.2), -0.02, 0.35, 0)); return g;
  },
  piano(s, r) {
    const k = pick(r, [PAL.walnut, PAL.ink, PAL.rust]); if (s < 0.3) return [beam([-0.3, 0.015, 0.12], [0.3, 0.68, -0.12], 0.035, PAL.char), beam([0.3, 0.015, 0.12], [-0.3, 0.68, -0.12], 0.035, PAL.char), box(0.96, 0.08, 0.28, PAL.ink, 0, 0.68, 0), keys(0.86, 0.76, 0.05), box(0.86, 0.02, 0.08, PAL.char, 0, 0.76, -0.09), box(0.24, 0.2, 0.01, PAL.white, 0, 0.77, -0.13)];
    return [box(0.98, 1.05 + s * 0.12, 0.28, k, 0, 0, -0.15), box(1, 0.04, 0.32, tint(k, 0.05), 0, 1.05 + s * 0.12, -0.15), box(0.98, 0.08, 0.26, k, 0, 0.62, 0.1), keys(0.88, 0.7, 0.13), box(0.05, 0.62, 0.05, k, -0.45, 0, 0.19), box(0.05, 0.62, 0.05, k, 0.45, 0, 0.19), box(0.3, 0.22, 0.012, PAL.white, 0, 0.8, 0.005), ...[0, 1, 2, 3].map(i => box(0.24, 0.006, 0.014, PAL.char, 0, 0.84 + i * 0.045, 0.006)), ...[-1, 0, 1].map(i => box(0.03, 0.015, 0.08, PAL.mustard, i * 0.07, 0.05, 0.02)), ...(s > 0.6 ? [at(cup(0.2), 0.35, 1.09 + s * 0.12, -0.15), at(group(cyl(0.05, 0.06, 0.03, PAL.char), prism(0.07, 0.17, 0.09, PAL.walnut, 0, 0.03, 0), beam([0, 0.05, 0.03], [0.03, 0.17, 0.03], 0.007, PAL.mustard)), -0.34, 1.09 + s * 0.12, -0.15)] : [])];
  },
  singing(s, r) {
    const g = [cyl(0.13, 0.15, 0.03, PAL.char, -0.15, 0, 0.05, 10), cyl(0.012, 0.012, 1.35, PAL.steel, -0.15, 0.03, 0.05, 6), turn(cyl(0.022, 0.016, 0.13, PAL.ink, -0.15, 1.37, 0.05, 7), 0.7), ball(0.038, PAL.steel, -0.15, 1.5, 0.155, 1), box(0.32, 0.5, 0.26, PAL.char, 0.28, 0, -0.12), wheel(0.11, 0.02, PAL.stone, 0.28, 0.17, 0.015, 10), wheel(0.05, 0.02, PAL.stone, 0.28, 0.38, 0.015, 8)];
    if (s > 0.35) g.push(cyl(0.012, 0.012, 0.95, PAL.char, -0.38, 0, -0.18, 5), turn(box(0.26, 0.2, 0.012, PAL.char, -0.38, 0.95, -0.18), -0.4), turn(box(0.22, 0.17, 0.01, PAL.white, -0.38, 0.97, -0.165), -0.4)); if (s > 0.6) g.push(...hang(0.28, 0.75, -0.25, PAL.mustard)); return g;
  },
  theatre(s, r) {
    const k = PAL.wine, g = [box(0.52, 0.3, 0.32, PAL.walnut, -0.14, 0, 0.02), box(0.54, 0.05, 0.34, PAL.honey, -0.14, 0.13, 0.02), lean(box(0.52, 0.06, 0.32, tint(PAL.walnut, 0.05), 0, 0.3, 0), -0.14, -0.02, -0.35), scale(ball(0.1, k, -0.26, 0.31, 0.04, 0), 1.2, 0.7, 1), scale(ball(0.1, PAL.mustard, -0.04, 0.31, 0.02, 0), 1.3, 0.6, 1), mask(0.29, 0.62, -0.2, PAL.white, 1), mask(0.36, 0.42, -0.18, PAL.lilac, -1), box(0.05, 0.9, 0.04, PAL.walnut, 0.32, 0, -0.26)];
    if (s > 0.35) g.push(box(0.68, 0.03, 0.03, PAL.char, -0.12, 1.4, -0.24), box(0.03, 1.4, 0.03, PAL.char, -0.45, 0, -0.24), box(0.03, 1.4, 0.03, PAL.char, 0.21, 0, -0.24), ...[0, 1, 2].map(i => group(box(0.18, 0.34, 0.06, BRIGHT[(i * 3 + 6) % 8], -0.34 + i * 0.21, 1.04, -0.24), scale(cone(0.15, 0.5, BRIGHT[(i * 3 + 6) % 8], -0.34 + i * 0.21, 0.62, -0.23, 7), 1, 1, 0.5)))); if (s > 0.6) g.push(at(skull(), 0.33, 0, 0.14, 0.3)); return g;
  },
  writing(s, r) {
    const g = [...stand(0.9, 0.72, 0.46, PAL.walnut), box(0.32, 0.09, 0.26, PAL.teal, -0.08, 0.72, 0.03), turn(cyl(0.028, 0.028, 0.38, PAL.char, -0.08, 0.84, -0.06, 8), 0, 0, Math.PI / 2), turn(box(0.22, 0.2, 0.006, PAL.white, -0.08, 0.84, -0.07), -0.2), ...Array.from({ length: 15 }, (_, i) => cyl(0.009, 0.009, 0.014, PAL.cream, -0.2 + (i % 5) * 0.06, 0.8 + 0.008 * (2 - (i / 5 | 0)), 0.06 + (i / 5 | 0) * 0.035, 5)), ...Array.from({ length: 3 + Math.round(s * 9) }, (_, i) => at(box(0.2, 0.014, 0.26, i % 4 ? PAL.white : PAL.cream), 0.3, 0.72 + i * 0.014, 0.02, (r() - 0.5) * 0.12)), cyl(0.04, 0.035, 0.08, PAL.coral, -0.36, 0.72, 0.1, 8)];
    if (s < 0.6) g.push(...[0, 1, 2, 3].map(i => ball(0.04, PAL.white, -0.1 + i * 0.13, 0.03, 0.12 - (i % 2) * 0.16, 0))); if (s > 0.5) g.push(...Array.from({ length: Math.round(s * 7) }, (_, i) => box(0.035, 0.2, 0.14, i % 2 ? PAL.wine : PAL.mustard, -0.4 + i * 0.038, 0.72, -0.14))); return g;
  },
  collecting(s, r) {
    const g = [box(0.92, 1.35, 0.04, PAL.walnut, 0, 0, -0.24), ...[0, 1, 2, 3].map(i => box(0.92, 0.03, 0.26, PAL.oak, 0, 0.05 + i * 0.42, -0.12)), box(0.03, 1.35, 0.26, PAL.oak, -0.46, 0, -0.12), box(0.03, 1.35, 0.26, PAL.oak, 0.46, 0, -0.12)], kind = r() * 4 | 0, n = 6 + Math.round(s * 15);
    for (let i = 0; i < n; i++) { const x = -0.37 + (i % 7) * 0.123, y = 0.92 - (i / 7 | 0) * 0.42, k = BRIGHT[(i * 5 + 1) % 8]; g.push([() => group(box(0.09, 0.035, 0.05, k, x, y + 0.012, -0.1), box(0.045, 0.028, 0.045, tint(k, 0.08), x - 0.004, y + 0.045, -0.1), ...[-1, 1].map(d => wheel(0.014, 0.056, PAL.ink, x + d * 0.027, y + 0.014, -0.1, 6))), () => at(vase(k, 0.11 + (i % 3) * 0.025, r), x, y, -0.1), () => group(cyl(0.03, 0.036, 0.09, k, x, y, -0.1, 8), ball(0.03, PAL.peach, x, y + 0.115, -0.1, 1), cone(0.033, 0.04, tint(k, -0.1), x, y + 0.13, -0.1, 7)), () => at(bottle(0.13 + (i % 3) * 0.03, k, 0, 0, 0), x, y, -0.1)][kind]()); }
    if (s > 0.6) g.push(box(0.3, 0.012, 0.22, PAL.cream, 0.1, 0.0, 0.14), turn(hoop(0.045, 0.009, PAL.char, -0.1, 0.009, 0.14, 9), Math.PI / 2), box(0.07, 0.014, 0.018, PAL.walnut, -0.18, 0, 0.14)); return g;
  },
  magic(s, r) {
    const g = [cyl(0.24, 0.24, 0.03, PAL.plum, -0.05, 0.66, 0, 12), cyl(0.25, 0.27, 0.2, PAL.wine, -0.05, 0.47, 0, 12), cyl(0.03, 0.03, 0.5, PAL.char, -0.05, 0, 0, 7), cyl(0.16, 0.18, 0.03, PAL.char, -0.05, 0, 0, 9), cyl(0.12, 0.1, 0.18, PAL.ink, -0.1, 0.69, 0, 11), cyl(0.121, 0.115, 0.035, PAL.coral, -0.1, 0.72, 0, 11), cyl(0.17, 0.17, 0.014, PAL.ink, -0.1, 0.865, 0, 12), turn(cyl(0.01, 0.01, 0.26, PAL.ink, 0.13, 0.7, 0.14, 6), 0, 0.4, Math.PI / 2), ...[0, 1, 2, 3, 4].map(i => turn(box(0.055, 0.004, 0.08, i % 2 ? PAL.white : PAL.coral, 0.06 + i * 0.02, 0.692 + i * 0.003, -0.13), 0, -0.5 + i * 0.2))];
    if (s > 0.25) g.push(scale(ball(0.055, PAL.white, -0.1, 0.92, 0, 1), 1, 1.1, 1), ...[-1, 1].map(d => scale(ball(0.018, PAL.white, -0.1 + d * 0.025, 1.02, 0, 0), 0.8, 3.2, 0.7)), ball(0.008, PAL.ink, -0.12, 0.935, 0.05, 0), ball(0.008, PAL.ink, -0.08, 0.935, 0.05, 0)); if (s > 0.45) g.push(box(0.3, 0.9, 0.3, PAL.navy, 0.32, 0, -0.12), ...Array.from({ length: 9 }, (_, i) => ball(0.016, PAL.butter, 0.22 + (i % 3) * 0.1, 0.14 + i * 0.085, 0.033, 0))); if (s > 0.7) g.push(...[0, 1, 2].map(i => hoop(0.09, 0.008, PAL.steel, -0.36 + i * 0.05, 0.1 + i * 0.05, 0.16, 12))); return g;
  },
  motorbikes(s, r) {
    const k = some(r), g = [box(0.56, 0.46, 0.34, PAL.wine, -0.2, 0.05, -0.06), ...[0, 1, 2].map(i => [box(0.52, 0.12, 0.01, tint(PAL.wine, 0.06), -0.2, 0.09 + i * 0.14, 0.115), box(0.2, 0.018, 0.02, PAL.steel, -0.2, 0.15 + i * 0.14, 0.125)]).flat(), scale(ball(0.13, k, -0.3, 0.63, -0.06, 1), 1, 1, 1.1), box(0.19, 0.075, 0.05, PAL.ink, -0.3, 0.61, 0.065), hoop(0.24, 0.06, PAL.ink, 0.19, 0.3, -0.24, 16), hoop(0.15, 0.012, PAL.steel, 0.19, 0.3, -0.24, 12), wrench(-0.03, 0.52, 0.02), bottle(0.17, PAL.mustard, 0.12, 0, 0.14)];
    if (s > 0.35) g.push(box(0.15, 0.13, 0.13, PAL.steel, 0.32, 0, 0.12), ...[0, 1, 2].map(i => box(0.19, 0.014, 0.17, PAL.fog, 0.32, 0.135 + i * 0.024, 0.12)), cyl(0.04, 0.04, 0.03, PAL.char, 0.32, 0.205, 0.12, 7)); if (s > 0.6) g.push(turn(box(0.4, 0.46, 0.09, PAL.ink, -0.2, 0.85, -0.25), 0), box(0.02, 0.36, 0.1, PAL.steel, -0.2, 0.9, -0.24), box(0.46, 0.02, 0.02, PAL.walnut, -0.2, 1.32, -0.25)); return g;
  },
};

// ─── PARTS ───────────────────────────────────────────────────────────────────
function picture(s, r, w, h, z) {                 // a landscape that gets better
  const sky = pick(r, [PAL.sky, PAL.peach, PAL.navy, PAL.butter]), g = [box(w, h, 0.004, sky, 0, 0.015, z)];
  if (s < 0.2) return [...g, box(w * 0.4, 0.02, 0.006, some(r), -0.02, h * 0.3, z), box(0.02, h * 0.4, 0.006, some(r), 0.06, h * 0.2, z), turn(box(w * 0.5, 0.02, 0.006, some(r), 0, h * 0.6, z), 0, 0, 0.5)];
  g.push(box(w, h * 0.34, 0.006, pick(r, [PAL.moss, PAL.water, PAL.sand]), 0, 0.015, z + 0.001), wheel(h * 0.09, 0.008, sky === PAL.butter ? PAL.coral : PAL.butter, w * range(r, -0.3, 0.3), h * 0.74, z + 0.003, 9));
  if (s > 0.4) g.push(turn(prism(0.004, h * 0.38, w * 0.6, pick(r, [PAL.plum, PAL.teal, PAL.stone]), -w * 0.12, 0.015 + h * 0.3, z + 0.003), 0, Math.PI / 2)); if (s > 0.6) g.push(box(w * 0.14, h * 0.13, 0.006, PAL.white, w * 0.2, h * 0.22, z + 0.005), turn(prism(0.007, h * 0.08, w * 0.19, PAL.brick, w * 0.2, h * 0.35, z + 0.005), 0, Math.PI / 2)); return g;
}
function guitar(size, wood, electric = false) {
  const g = group(wheel(0.17, 0.07, wood, 0, 0.18, 0, 11), wheel(0.125, 0.07, wood, 0, 0.4, 0, 11), box(0.17, 0.2, 0.07, wood, 0, 0.21, 0), box(0.045, 0.48, 0.03, PAL.walnut, 0, 0.46, 0.03), box(0.07, 0.13, 0.025, electric ? wood : PAL.walnut, 0, 0.93, 0.02), box(0.1, 0.015, 0.012, PAL.walnut, 0, 0.13, 0.04), box(0.022, 0.8, 0.003, PAL.cream, 0, 0.14, 0.047));
  g.add(electric ? box(0.09, 0.09, 0.01, PAL.white, 0, 0.22, 0.036) : wheel(0.047, 0.01, PAL.ink, 0, 0.33, 0.034, 9)); if (size !== 1) g.scale.setScalar(size); return g;
}
const can = c => group(cyl(0.075, 0.085, 0.15, c, 0, 0, 0, 8), beam([0.07, 0.04, 0], [0.19, 0.17, 0], 0.022, c), hoop(0.06, 0.01, c, -0.08, 0.09, 0, 8), cyl(0.03, 0.014, 0.03, c, 0.19, 0.16, 0, 6));
/** Shoe with the toe towards +z. */
const shoe = (c, x, y, z) => group(box(0.085, 0.022, 0.25, PAL.white, x, y, z), box(0.078, 0.05, 0.2, c, x, y + 0.022, z), box(0.075, 0.055, 0.1, c, x, y + 0.06, z - 0.055), box(0.05, 0.006, 0.05, PAL.white, x, y + 0.072, z + 0.03));
const boot = (c, x, y, z) => group(box(0.1, 0.03, 0.26, PAL.char, x, y, z), box(0.092, 0.07, 0.24, c, x, y + 0.03, z), box(0.09, 0.17, 0.12, c, x, y + 0.08, z - 0.055), box(0.095, 0.02, 0.02, PAL.mustard, x, y + 0.13, z + 0.005), box(0.095, 0.02, 0.02, PAL.mustard, x, y + 0.19, z + 0.005));
const row = (r, y, w) => { const g = []; for (let x = -0.42; x < -0.42 + w;) { const t = range(r, 0.025, 0.05); g.push(box(t, range(r, 0.18, 0.27), 0.2, some(r), x + t / 2, y, -0.09)); x += t + 0.004; } return g; };
const openBook = () => group(turn(box(0.13, 0.014, 0.17, PAL.white, -0.062, 0.008, 0), 0, 0, 0.12), turn(box(0.13, 0.014, 0.17, PAL.white, 0.062, 0.008, 0), 0, 0, -0.12), box(0.27, 0.008, 0.18, PAL.wine));
const openBookAt = (x, y, z) => at(openBook(), x, y, z, -0.2, 0.9);
const fish = (c, l) => group(scale(ball(l * 0.3, c, 0, 0, 0, 1), 1.7, 0.65, 0.45), turn(cone(l * 0.17, l * 0.2, c, l * 0.42 + l * 0.18, 0, 0, 4), 0, 0, Math.PI / 2), ball(l * 0.04, PAL.ink, -l * 0.34, l * 0.05, l * 0.1, 0));
const tripod = (h, c, x) => [0, 1, 2].map(i => { const a = i * 2.094 + 0.52; return beam([x + Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24], [x, h, 0], 0.025, c); });
const camera = s => at(group(box(0.17, 0.11, 0.07, PAL.ink), box(0.07, 0.035, 0.06, PAL.ink, 0, 0.11, 0), wheel(0.042, 0.07, PAL.char, 0, 0.055, 0.065, 9), wheel(0.03, 0.01, PAL.sky, 0, 0.055, 0.1, 8), box(0.172, 0.03, 0.072, PAL.rust, 0, 0.03, 0)), 0, 0, 0, 0, s);
const hammer = (x, y, z) => group(box(0.02, 0.22, 0.02, PAL.oak, x, y, z), box(0.09, 0.035, 0.035, PAL.char, x, y + 0.21, z));
const saw = (x, y, z) => group(box(0.2, 0.06, 0.008, PAL.steel, x + 0.02, y, z), box(0.07, 0.09, 0.022, PAL.honey, x - 0.1, y - 0.01, z));
const wrench = (x, y, z) => at(group(box(0.16, 0.012, 0.022, PAL.steel), box(0.035, 0.014, 0.045, PAL.steel, 0.08, 0, 0)), x, y, z, 0.6);
const pad = c => group(box(0.12, 0.03, 0.06, c), ball(0.026, c, -0.06, 0.015, 0.02, 0), ball(0.026, c, 0.06, 0.015, 0.02, 0), cyl(0.01, 0.01, 0.015, PAL.ink, -0.03, 0.03, 0, 6), cyl(0.01, 0.01, 0.015, PAL.ink, 0.03, 0.03, 0.01, 6));
const goggles = (x, y, z, c) => group(...[-1, 1].map(s => wheel(0.03, 0.02, c, x + s * 0.036, y, z, 8)), ...[-1, 1].map(s => wheel(0.02, 0.024, PAL.sky, x + s * 0.036, y, z, 8)), box(0.02, 0.008, 0.01, c, x, y - 0.004, z));
function bicycle(c, race) {
  const R = 0.22, y = 0.24, a = [-0.27, y, 0], b = [0.27, y, 0], m = [-0.03, 0.22, 0], seat = [-0.1, 0.56, 0], head = [0.19, 0.57, 0];
  return group(...[a, b].flatMap(p => [hoop(R, 0.02, PAL.ink, p[0], p[1], 0, 16), wheel(0.025, 0.05, PAL.steel, p[0], p[1], 0, 7), ...[0, 1, 2].map(i => { const t = i * 1.047; return beam([p[0] + Math.cos(t) * R, p[1] + Math.sin(t) * R, 0], [p[0] - Math.cos(t) * R, p[1] - Math.sin(t) * R, 0], 0.005, PAL.steel); })]),
    beam(a, m, 0.024, c), beam(m, seat, 0.026, c), beam(seat, head, 0.026, c), beam(m, head, 0.028, c), beam(a, seat, 0.02, c), beam(b, head, 0.024, tint(c, -0.06)), beam(seat, [-0.115, 0.63, 0], 0.02, PAL.steel), box(0.15, 0.03, 0.08, PAL.char, -0.12, 0.63, 0), beam(head, [0.18, 0.66, 0], 0.02, PAL.steel), box(0.025, 0.025, 0.34, PAL.char, race ? 0.24 : 0.17, 0.655, 0), ...(race ? [box(0.09, 0.02, 0.02, PAL.char, 0.2, 0.655, 0)] : [box(0.17, 0.11, 0.17, PAL.honey, 0.31, 0.56, 0)]), wheel(0.05, 0.02, PAL.steel, m[0], m[1], 0.02, 9), box(0.05, 0.015, 0.06, PAL.char, 0.03, 0.15, 0.06));
}
const soccer = (R, x, y, z) => group(ball(R, PAL.white, x, y, z, 1), ...[[0, 1, 0], [0.75, 0.3, 0.6], [-0.75, 0.3, 0.6], [0, -0.35, 0.93], [0.9, -0.2, -0.4], [-0.9, -0.2, -0.4]].map(p => ball(R * 0.27, PAL.ink, x + p[0] * R * 0.8, y + p[1] * R * 0.8, z + p[2] * R * 0.8, 0)));
const racket = c => group(cyl(0.017, 0.02, 0.2, PAL.char, 0, 0, 0, 6), beam([0, 0.2, 0], [0, 0.34, 0], 0.02, c), scale(hoop(0.115, 0.012, c, 0, 0.47, 0, 14), 1, 1.2, 1), ...[-2, -1, 0, 1, 2].flatMap(i => [box(0.004, 0.24, 0.003, PAL.white, i * 0.038, 0.35, 0), box(0.21, 0.004, 0.003, PAL.white, 0, 0.47 + i * 0.045, 0)]));
const binoculars = () => group(...[-1, 1].flatMap(s => [turn(cyl(0.032, 0.026, 0.13, PAL.char, s * 0.04, 0.034, -0.06, 8), Math.PI / 2), turn(cyl(0.027, 0.027, 0.01, PAL.sky, s * 0.04, 0.034, 0.068, 8), Math.PI / 2)]), box(0.05, 0.025, 0.06, PAL.char, 0, 0.025, -0.02));
const bird = c => group(scale(ball(0.04, c, 0, 0.04, 0, 1), 1, 0.95, 1.4), ball(0.028, c, 0, 0.085, 0.035, 1), turn(cone(0.009, 0.025, PAL.mustard, 0, 0.083, 0.058, 4), Math.PI / 2), turn(box(0.03, 0.01, 0.06, tint(c, -0.1), 0, 0.045, -0.075), 0.3), ball(0.005, PAL.ink, 0.02, 0.092, 0.052, 0), ball(0.005, PAL.ink, -0.02, 0.092, 0.052, 0), scale(ball(0.03, PAL.cream, 0, 0.035, 0.022, 0), 1, 0.9, 1));
function vase(c, h, r, wonky = false) { const w = h * range(r, 0.22, 0.34), g = group(cyl(w, w * 0.6, h * 0.45, c, 0, 0, 0, 8), cyl(w * 0.5, w, h * 0.3, c, 0, h * 0.45, 0, 8), cyl(w * 0.62, w * 0.5, h * 0.25, tint(c, 0.06), 0, h * 0.75, 0, 8), cyl(w * 0.45, w * 0.45, 0.003, PAL.ink, 0, h, 0, 7)); if (wonky) g.rotation.z = 0.12; return g; }
const yarn = (R, c, x, y, z) => group(ball(R, c, x, y, z, 1), ...[0, 1, 2].map(i => turn(hoop(R * 0.97, R * 0.09, tint(c, 0.07), x, y, z, 10), i * 1.1, i * 0.9 + 0.3)));
const keys = (w, y, z) => { const n = 21, g = [box(w, 0.02, 0.13, PAL.white, 0, y, z)]; for (let i = 0; i < n; i++) { g.push(box(0.003, 0.003, 0.13, PAL.stone, -w / 2 + (i + 1) * w / (n + 1), y + 0.019, z)); if (![2, 6].includes(i % 7)) g.push(box(w / n * 0.5, 0.012, 0.075, PAL.ink, -w / 2 + (i + 1) * w / (n + 1), y + 0.02, z - 0.027)); } return group(...g); };
const hang = (x, y, z, c) => [wheel(0.15, 0.015, PAL.ink, x, y, z, 14), wheel(0.05, 0.02, c, x, y, z + 0.003, 9), box(0.36, 0.36, 0.012, PAL.walnut, x, y - 0.18, z - 0.018)];
const mask = (x, y, z, c, mood) => group(scale(ball(0.095, c, x, y, z, 1), 0.85, 1.1, 0.4), ...[-1, 1].map(s => turn(box(0.035, 0.013, 0.02, PAL.ink, x + s * 0.034, y + 0.02, z + 0.032), 0, 0, s * mood * -0.35)), ...[-1, 0, 1].map(s => turn(box(0.027, 0.013, 0.02, PAL.ink, x + s * 0.022, y - 0.05 + (s ? mood * 0.009 : 0), z + 0.03), 0, 0, s * mood * 0.6)));
const skull = () => group(ball(0.075, PAL.cream, 0, 0.115, 0, 1), box(0.075, 0.045, 0.07, PAL.cream, 0, 0.015, 0.025), ball(0.019, PAL.ink, -0.026, 0.105, 0.062, 0), ball(0.019, PAL.ink, 0.026, 0.105, 0.062, 0), ...[-1, 0, 1].map(i => box(0.004, 0.025, 0.004, PAL.ink, i * 0.018, 0.02, 0.061)));

const fallbackRng = () => { let a = 7; return () => (a = (a * 16807) % 2147483647) / 2147483647; };
/** Equipment for a hobby (index into HOBBIES or its name). */
export function hobbyGear(id, { skill = 0, rng } = {}) {
  const name = typeof id === 'number' ? HOBBY[id] : id, make = G[name];
  if (!make) return group();
  const g = group(...make(Math.max(0, Math.min(1, skill / 100)), rng || fallbackRng()));
  g.name = 'gear:' + name; return g;
}

// ─── KEEPSAKES ───────────────────────────────────────────────────────────────
const frame = (w, h, c, ...inside) => turn(group(box(w, h, 0.014, c), box(w - 0.024, h - 0.024, 0.004, PAL.white, 0, 0.012, 0.007), ...inside, beam([0, h * 0.6, 0], [0, 0.0, -0.06], 0.008, c)), -0.12);
const face = (x, y, k, hair, s = 1) => [ball(0.017 * s, k, x, y, 0.012, 1), scale(ball(0.018 * s, hair, x, y + 0.008 * s, 0.009, 0), 1, 0.8, 0.8), box(0.034 * s, 0.03 * s, 0.006, BRIGHT[Math.round(x * 100 + 20) % 8], x, y - 0.045 * s, 0.009)];
const SKIN = [PAL.peach, PAL.sand, PAL.oak, PAL.walnut, 0xe8c4a0], HAIR = [PAL.bark, PAL.ink, PAL.honey, PAL.rust, PAL.stone];
const K = {
  trophy: r => [cup(range(r, 0.17, 0.24), pick(r, [PAL.mustard, PAL.mustard, PAL.steel, PAL.honey]))],
  photo: r => { const wide = r() < 0.6, w = wide ? 0.19 : 0.14, h = wide ? 0.14 : 0.18, n = wide ? 2 + (r() * 2 | 0) : 1, back = pick(r, [PAL.sky, PAL.mint, PAL.peach, PAL.butter]); return [frame(w, h, pick(r, [PAL.walnut, PAL.mustard, PAL.ink, PAL.white, PAL.coral]), box(w - 0.034, h - 0.034, 0.004, back, 0, 0.017, 0.009), ...Array.from({ length: n }, (_, i) => face((i - (n - 1) / 2) * 0.046, h * 0.5 + (i % 2) * 0.008, pick(r, SKIN), pick(r, HAIR), n === 1 ? 1.5 : 1)).flat())]; },
  souvenir_snow: r => [cyl(0.055, 0.065, 0.04, pick(r, [PAL.wine, PAL.navy, PAL.walnut]), 0, 0, 0, 10), cyl(0.045, 0.045, 0.008, PAL.white, 0, 0.04, 0, 9), cone(0.03, 0.055, r() < 0.5 ? PAL.pine : PAL.stone, -0.008, 0.045, 0, 6), cone(0.012, 0.02, PAL.white, -0.008, 0.082, 0, 6), box(0.018, 0.016, 0.018, PAL.coral, 0.024, 0.045, 0.012), ball(0.062, PAL.sky, 0, 0.088, 0, 1, { opacity: 0.3 })],
  shell: r => { const c = pick(r, [PAL.peach, PAL.cream, PAL.rose]); return r() < 0.5 ? [...[-3, -2, -1, 0, 1, 2, 3].map(i => move(turn(scale(cyl(0.017, 0.004, 0.09 - Math.abs(i) * 0.005, i % 2 ? c : tint(c, 0.07), 0, 0, 0, 6), 1, 1, 0.7), -0.3, 0, -i * 0.29), 0, 0.012, 0.01)), box(0.045, 0.02, 0.022, c)] : [0, 1, 2, 3, 4].map(i => ball(0.038 - i * 0.0068, i % 2 ? c : tint(c, -0.06), i * 0.024 - 0.04, 0.036 - i * 0.004, i * 0.006, 1)); },
  postcard: r => [turn(group(box(0.16, 0.11, 0.004, PAL.white), box(0.148, 0.098, 0.004, pick(r, [PAL.sky, PAL.peach, PAL.butter]), 0, 0.006, 0.002), box(0.148, 0.035, 0.005, pick(r, [PAL.water, PAL.sand, PAL.moss]), 0, 0.006, 0.003), wheel(0.013, 0.006, PAL.coral, 0.04, 0.078, 0.004, 8), ...(r() < 0.5 ? [box(0.02, 0.04, 0.006, PAL.cream, -0.03, 0.035, 0.004), turn(prism(0.006, 0.02, 0.028, PAL.brick, -0.03, 0.075, 0.004), 0, Math.PI / 2)] : [turn(prism(0.006, 0.05, 0.07, PAL.plum, -0.025, 0.038, 0.004), 0, Math.PI / 2)])), -0.2)],
  medal: r => [turn(group(box(0.1, 0.15, 0.012, PAL.navy), box(0.026, 0.085, 0.008, pick(r, BRIGHT), 0, 0.06, 0.006), wheel(0.028, 0.012, pick(r, [PAL.mustard, PAL.steel, PAL.honey]), 0, 0.045, 0.01, 10)), -0.15), box(0.1, 0.012, 0.05, PAL.walnut)],
  ticket: r => { const c = pick(r, [PAL.butter, PAL.rose, PAL.mint, PAL.coral]); return [turn(group(box(0.12, 0.055, 0.004, c), box(0.004, 0.055, 0.006, PAL.white, 0.026, 0, 0), box(0.06, 0.008, 0.006, PAL.ink, -0.022, 0.032, 0), box(0.04, 0.005, 0.006, PAL.ink, -0.03, 0.017, 0)), -0.25, 0.2, 0.05), turn(box(0.11, 0.05, 0.004, tint(c, -0.08), 0.02, 0, -0.022), -0.2, -0.15), box(0.1, 0.014, 0.03, PAL.walnut, 0, 0, -0.012)]; },
  diploma: r => r() < 0.6 ? [frame(0.21, 0.16, PAL.walnut, box(0.1, 0.012, 0.004, PAL.ink, 0, 0.112, 0.008), ...[0, 1, 2].map(i => box(0.13 - i * 0.02, 0.005, 0.004, PAL.stone, 0, 0.088 - i * 0.015, 0.008)), wheel(0.014, 0.006, PAL.coral, 0.055, 0.036, 0.01, 8), box(0.012, 0.018, 0.005, PAL.coral, 0.055, 0.014, 0.008))] : [turn(cyl(0.022, 0.022, 0.2, PAL.cream, 0.1, 0.022, 0, 9), 0, 0, Math.PI / 2), turn(cyl(0.024, 0.024, 0.022, PAL.coral, 0.011, 0.022, 0, 9), 0, 0, Math.PI / 2), box(0.03, 0.012, 0.03, PAL.coral, 0, 0.04, 0.012)],
  ring_box: r => { const c = pick(r, [PAL.navy, PAL.wine, PAL.teal]); return [box(0.08, 0.035, 0.07, c), box(0.066, 0.008, 0.056, PAL.cream, 0, 0.032, 0), move(turn(box(0.08, 0.03, 0.07, c), -1.25), 0, 0.042, -0.035), hoop(0.017, 0.0035, PAL.mustard, 0, 0.054, 0, 10), ball(0.008, PAL.sky, 0, 0.074, 0, 0, { glow: 0.3 })]; },
  baby_shoes: r => { const c = pick(r, [PAL.sky, PAL.rose, PAL.butter, PAL.mint, PAL.white]); return [-1, 1].flatMap(s => [box(0.04, 0.012, 0.09, PAL.cream, s * 0.028, 0, s * 0.006), scale(ball(0.024, c, s * 0.028, 0.022, 0.018 + s * 0.006, 1), 0.85, 0.75, 1.1), box(0.036, 0.036, 0.04, c, s * 0.028, 0.012, -0.018 + s * 0.006), box(0.028, 0.004, 0.028, PAL.ink, s * 0.028, 0.0465, -0.018 + s * 0.006), box(0.026, 0.008, 0.008, PAL.coral, s * 0.028, 0.038, 0.012 + s * 0.006)]); },
  guitar: r => [lean(at(guitar(0.215, pick(r, [PAL.honey, PAL.rust, PAL.oak])), 0, 0.01, 0), 0, 0, -0.15), box(0.08, 0.012, 0.05, PAL.walnut), beam([0, 0.01, -0.02], [0, 0.1, -0.022], 0.006, PAL.char)],
  painting: r => [turn(group(box(0.2, 0.17, 0.014, pick(r, [PAL.mustard, PAL.walnut, PAL.white])), move(group(...picture(0.4 + r() * 0.6, r, 0.17, 0.14, 0.008)), 0, 0, 0)), -0.14), beam([-0.05, 0, 0.03], [-0.05, 0.02, -0.05], 0.008, PAL.oak), beam([0.05, 0, 0.03], [0.05, 0.02, -0.05], 0.008, PAL.oak)],
  plant: r => [at(plant({ h: range(r, 0.7, 0.95), pot: pick(r, [PAL.clay, PAL.cream, PAL.teal, PAL.rose]), leaf: pick(r, [PAL.leaf, PAL.sage, PAL.moss]) }), 0, 0, 0, r() * 3, 0.24)],
  pet_bowl: r => { const c = pick(r, [PAL.coral, PAL.teal, PAL.mustard, PAL.lilac]); return [cyl(0.075, 0.1, 0.05, c, 0, 0, 0, 11), cyl(0.062, 0.062, 0.004, tint(c, -0.14), 0, 0.048, 0, 10), ...strewn(r, 6, 0.045, 0.052, PAL.rust), scale(ball(0.013, PAL.white, 0, 0.022, 0.088, 0), 1, 0.9, 0.4), ...[-1, 0, 1].map(i => scale(ball(0.006, PAL.white, i * 0.012, 0.038 - Math.abs(i) * 0.003, 0.084, 0), 1, 1, 0.5))]; },
  record: r => [turn(group(box(0.2, 0.2, 0.008, pick(r, BRIGHT)), wheel(0.06, 0.004, pick(r, BRIGHT), -0.02, 0.1, 0.006, 11), box(0.12, 0.014, 0.004, PAL.white, 0.02, 0.165, 0.005), wheel(0.094, 0.004, PAL.ink, 0.035, 0.1, -0.008, 16), wheel(0.03, 0.006, PAL.coral, 0.035, 0.1, -0.008, 9)), -0.16), box(0.14, 0.012, 0.05, PAL.walnut)],
  book: r => { const c = pick(r, [PAL.wine, PAL.navy, PAL.teal, PAL.mustard]); return [turn(group(box(0.13, 0.19, 0.032, PAL.cream), box(0.138, 0.196, 0.006, c, 0, -0.002, 0.018), box(0.138, 0.196, 0.006, c, 0, -0.002, -0.018), box(0.006, 0.196, 0.04, c, -0.068, -0.002, 0), box(0.09, 0.016, 0.004, PAL.butter, 0, 0.13, 0.022), box(0.06, 0.008, 0.004, PAL.butter, 0, 0.105, 0.022), box(0.05, 0.006, 0.004, PAL.butter, 0, 0.03, 0.022)), -0.13), box(0.1, 0.012, 0.07, PAL.oak)]; },
  vase: r => { const c = pick(r, [PAL.teal, PAL.denim, PAL.clay, PAL.lilac, PAL.mustard]), n = r() < 0.65 ? 3 : 0; return [vase(c, n ? 0.13 : 0.2, r), ...Array.from({ length: n }, (_, i) => [beam([0, 0.11, 0], [(i - 1) * 0.035, 0.2 + (i % 2) * 0.018, (i % 2) * 0.012], 0.005, PAL.leaf), ball(0.017, BRIGHT[(i * 2) % 8], (i - 1) * 0.035, 0.205 + (i % 2) * 0.018, (i % 2) * 0.012, 0)]).flat()]; },
  letter: r => [turn(group(box(0.15, 0.1, 0.006, PAL.cream), ...[-1, 1].map(s => turn(box(0.09, 0.004, 0.003, PAL.sand, s * 0.037, 0.075, 0.004), 0, 0, s * 0.62)), wheel(0.014, 0.008, PAL.wine, 0, 0.05, 0.005, 8)), -0.2), turn(box(0.14, 0.1, 0.004, PAL.white, 0.012, 0.018, -0.012), -0.2, 0, 0.06), box(0.12, 0.012, 0.04, PAL.walnut, 0, 0, -0.008)],
  globe: r => [cyl(0.045, 0.055, 0.016, PAL.walnut, 0, 0, 0, 9), cyl(0.008, 0.008, 0.04, PAL.mustard, 0, 0.016, 0, 6), turn(hoop(0.083, 0.005, PAL.mustard, 0, 0.135, 0, 14), 0, 0, 0.4), ball(0.074, PAL.water, 0, 0.135, 0, 1), ...Array.from({ length: 7 }, (_, i) => { const a = i * 0.95 + r(), b = (r() - 0.5) * 1.6; return scale(ball(0.027, pick(r, [PAL.moss, PAL.sand, PAL.leaf]), Math.cos(a) * Math.cos(b) * 0.056, 0.135 + Math.sin(b) * 0.056, Math.sin(a) * Math.cos(b) * 0.056, 0), 1, 0.9, 1); })],
  jersey: r => { const c = pick(r, BRIGHT); return [frame(0.21, 0.21, PAL.ink, box(0.1, 0.12, 0.005, c, 0, 0.035, 0.01), ...[-1, 1].map(s => turn(box(0.05, 0.036, 0.005, c, s * 0.063, 0.115, 0.01), 0, 0, s * -0.5)), box(0.012, 0.05, 0.004, PAL.white, 0.012, 0.07, 0.013), box(0.012, 0.05, 0.004, PAL.white, -0.012, 0.07, 0.013))]; },
  ship_bottle: r => [box(0.12, 0.014, 0.05, PAL.walnut), box(0.012, 0.028, 0.06, PAL.walnut, -0.045, 0.008, 0), box(0.012, 0.028, 0.06, PAL.walnut, 0.03, 0.008, 0), box(0.1, 0.012, 0.045, PAL.water, -0.012, 0.045, 0), scale(ball(0.02, PAL.rust, -0.012, 0.064, 0, 0), 1.7, 0.6, 0.7), ...[-0.026, 0.004].map((x, i) => group(box(0.003, 0.04, 0.003, PAL.walnut, x, 0.068, 0), box(0.02, 0.026, 0.003, i ? PAL.white : PAL.cream, x + 0.003, 0.074, 0.003))), turn(cyl(0.046, 0.046, 0.14, PAL.mint, 0.058, 0.075, 0, 10, { opacity: 0.3 }), 0, 0, Math.PI / 2), turn(cyl(0.016, 0.03, 0.03, PAL.mint, 0.058, 0.075, 0, 9, { opacity: 0.4 }), 0, 0, -Math.PI / 2), turn(cyl(0.013, 0.013, 0.024, PAL.oak, 0.086, 0.075, 0, 7), 0, 0, -Math.PI / 2)],
  // Heirlooms
  pocket_watch: () => [cyl(0.05, 0.06, 0.02, PAL.walnut, 0, 0, 0, 10), turn(group(wheel(0.055, 0.018, 0xd9a93f, 0, 0.075, 0, 16), wheel(0.046, 0.006, PAL.cream, 0, 0.075, 0.012, 16), box(0.005, 0.03, 0.003, PAL.ink, 0, 0.075, 0.017), move(turn(box(0.004, 0.024, 0.003, PAL.ink, 0, 0, 0), 0, 0, -1.9), 0.011, 0.071, 0.018), wheel(0.011, 0.01, 0xd9a93f, 0, 0.141, 0, 8)), -0.18), Array.from({ length: 7 }, (_, i) => ball(0.006, 0xd9a93f, 0.03 + i * 0.011, 0.026 - Math.min(i, 3) * 0.006, 0.05 + i * 0.004, 0))],
  music_box: () => [box(0.16, 0.06, 0.11, PAL.wine), box(0.166, 0.012, 0.116, 0xd9a93f, 0, 0.055, 0), move(turn(box(0.16, 0.09, 0.012, PAL.wine), -0.25), 0, 0.066, -0.055), cone(0.022, 0.045, PAL.rose, 0, 0.066, 0.005, 8), ball(0.011, PAL.peach, 0, 0.12, 0.005, 1), move(turn(cyl(0.004, 0.004, 0.04, 0xd9a93f, 0, 0, 0, 5), 0, 0, -1.57), 0.1, 0.03, 0), box(0.006, 0.03, 0.012, 0xd9a93f, 0.12, 0.02, 0)],
  compass: () => [cyl(0.07, 0.07, 0.022, 0xc08a35, 0, 0, 0, 16), cyl(0.06, 0.06, 0.004, PAL.cream, 0, 0.021, 0, 16), turn(box(0.012, 0.004, 0.05, PAL.coral, 0, 0.026, -0.024), 0, 0.5), turn(box(0.012, 0.004, 0.05, PAL.navy, 0, 0.026, 0.024), 0, 0.5), move(turn(cyl(0.07, 0.07, 0.014, 0xc08a35, 0, 0, 0, 16), -1.75), 0, 0.085, -0.075)],
  fountain_pen: () => [box(0.17, 0.02, 0.06, PAL.walnut), cyl(0.022, 0.026, 0.045, PAL.navy, -0.055, 0.02, 0, 8), cyl(0.014, 0.014, 0.008, PAL.ink, -0.055, 0.064, 0, 8), beam([0.01, 0.03, 0], [0.085, 0.17, -0.01], 0.014, PAL.ink), beam([-0.008, 0.0, 0], [0.01, 0.032, 0], 0.007, 0xd9a93f), beam([0.05, 0.1, 0.009], [0.075, 0.148, 0.001], 0.005, 0xd9a93f)],
  tea_pot: () => [scale(ball(0.068, 0x7fa9b8, 0, 0.062, 0, 2), 1.1, 0.9, 1.1), cyl(0.035, 0.04, 0.012, PAL.cream, 0, 0.118, 0, 10), ball(0.011, 0xd9a93f, 0, 0.138, 0, 1), beam([0.06, 0.05, 0], [0.125, 0.115, 0], 0.018, 0x7fa9b8), hoop(0.034, 0.008, 0x7fa9b8, -0.088, 0.068, 0, 10), box(0.04, 0.003, 0.003, PAL.cream, 0.01, 0.07, 0.072)],
  recipe_book: () => [turn(group(box(0.15, 0.17, 0.03, PAL.cream), box(0.158, 0.178, 0.006, 0xa8503c, 0, -0.003, 0.017), box(0.158, 0.178, 0.006, 0xa8503c, 0, -0.003, -0.017), box(0.09, 0.03, 0.004, PAL.cream, 0, 0.105, 0.021), box(0.02, 0.05, 0.003, PAL.mustard, 0.045, 0.17, 0)), -0.14), beam([0.05, 0.02, 0.05], [-0.03, 0.14, 0.03], 0.01, PAL.oak), ball(0.016, PAL.oak, -0.034, 0.148, 0.028, 1)],
  pocket_knife: () => [box(0.15, 0.014, 0.07, PAL.walnut), box(0.09, 0.016, 0.022, PAL.wine, -0.01, 0.014, 0.005), box(0.014, 0.018, 0.024, PAL.steel, 0.036, 0.013, 0.005), beam([0.036, 0.024, 0.005], [0.085, 0.085, 0.005], 0.01, PAL.steel)],
  chess_king: () => [cyl(0.032, 0.042, 0.02, PAL.oak, 0, 0, 0, 10), cyl(0.018, 0.03, 0.085, PAL.honey, 0, 0.02, 0, 10), cyl(0.028, 0.02, 0.018, PAL.oak, 0, 0.103, 0, 10), cyl(0.026, 0.017, 0.035, PAL.honey, 0, 0.12, 0, 10), box(0.008, 0.032, 0.008, PAL.oak, 0, 0.153, 0), box(0.024, 0.008, 0.008, PAL.oak, 0, 0.166, 0)],
  quilt: () => [0, 1, 2].map(i => Array.from({ length: 5 }, (_, k) => box(0.042, 0.03, 0.15, [PAL.coral, PAL.teal, PAL.mustard, PAL.navy, PAL.cream, PAL.sage][(i * 2 + k) % 6], -0.084 + k * 0.042, i * 0.032, 0))),
  mantel_clock: () => [box(0.17, 0.02, 0.07, PAL.walnut), box(0.13, 0.12, 0.055, PAL.oak, 0, 0.02, 0), prism(0.15, 0.045, 0.06, PAL.walnut, 0, 0.14, 0), wheel(0.045, 0.006, PAL.cream, 0, 0.085, 0.03, 14), box(0.005, 0.032, 0.003, PAL.ink, 0, 0.083, 0.034), box(0.024, 0.005, 0.003, PAL.ink, 0.011, 0.083, 0.034)],
};
function strewn(r, n, R, y, c) { return Array.from({ length: n }, (_, i) => ball(0.013, i % 2 ? c : tint(c, 0.06), Math.cos(i * 2.4) * R * Math.sqrt(i / n), y, Math.sin(i * 2.4) * R * Math.sqrt(i / n), 0)); }
export const KEEPSAKE_IDS = Object.keys(K);
/** A keepsake ({ id } or an id) for a shelf, standing on y = 0. */
export function keepsake(kept, rng) { const make = K[kept?.id ?? kept] ?? K.photo, g = group(...make(rng || fallbackRng())); g.name = 'keepsake:' + (kept?.id ?? kept); return g; }
