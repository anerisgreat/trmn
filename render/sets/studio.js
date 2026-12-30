// studio.js — the hosts' studio (never part of a life; ui/broadcast.js shows it) and the inside of an ambulance.
import { PAL, box, cyl, ball, slab, group, at, live, range, tint } from '../kit.js';
import { building } from '../props.js';
import { sign } from './nature.js';
import { text, sign as plate } from './civic.js';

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
    return { group: g, indoor: true, marks: { main: { ...mark(-0.95, -0.5, 0.2, true), y: 0.0 }, others: [{ ...mark(0.95, -0.5, -0.2, true), y: 0.0 }] },
      lights: [{ x: -1.7, y: 3, z: 2.6, color: 0xffdcae, intensity: 20, distance: 9, always: true }, { x: 1.9, y: 2.8, z: 2.4, color: 0xffcfa0, intensity: 16, distance: 9, always: true }, { x: 0, y: 2.6, z: -2, color: 0x8fb0ff, intensity: 9, distance: 7, always: true }],
      camera: { pos: [0.3, 1.75, 7.2], look: [0, 1.5, -0.5], fov: 28 }, cameras: [{ name: 'DESK LEFT', pos: [1.6, 1.55, 4.2], look: [-0.85, 1.3, -0.5], fov: 30 }, { name: 'DESK RIGHT', pos: [-1.6, 1.55, 4.2], look: [0.85, 1.3, -0.5], fov: 30 }],
      animate(t) { lamp.visible = t % 1.4 < 0.9; } };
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
