// walk.js — endless worlds for walking, running and cycling. The star steps on the spot in the middle; the world goes by.
// Everything near moves at exactly ctx.walking.speed (feet and ground agree); only the far backdrop and the sea stand still.
import { PAL, box, cyl, cone, ball, prism, slab, beam, group, at, live, bake, pick, range, tint } from '../kit.js';
import * as P from '../props.js';
import { shopfront } from './travel.js';
import { seasonal, vista, water, finish, fuse, mark, leafTree, pine, palm, cactus, shrub, tuft, flower, rock, log, hayBale, picnicTable, parasol, signPost, lampPost, sign, flock, puddles, mix } from './nature.js';

const HP = Math.PI / 2, LEN = 8, N = 7;
/** Flat patches that make the ground move: colour, count, z range, size. */
const patches = (r, c, n, z0, z1, s, y = 0.006) => Array.from({ length: n }, () => { const d = cyl(1, 1, 0.012, tint(c, range(r, -0.02, 0.02)), range(r, -3.6, 3.6), y, range(r, z0, z1), 7); const k = s * range(r, 0.6, 1.3); d.scale.x = k; d.scale.z = k * 0.55; d.rotation.y = r() * 3; return d; });
const hillock = (r, c, z, h = 1.6) => { const b = ball(1, c, range(r, -2, 2), -0.3, z, 1); b.scale.set(range(r, 5, 7), h * range(r, 0.6, 1.2), 3); return b; };
const fence = (z, c, h = 0.8) => group(box(LEN, 0.07, 0.06, c, 0, h * 0.85, z), box(LEN, 0.06, 0.05, c, 0, h * 0.45, z), ...[-3, -1, 1, 3].map(x => box(0.1, h, 0.1, c, x, 0, z)));
const greens = (ctx, r, S, z0, z1, n = 6) => Array.from({ length: n }, (_, i) => at(i % 2 && !S.snow && S.id !== 'desert' ? flower(pick(r, S.flower), r) : tuft(S.tuft, r), range(r, -4, 4), 0, range(r, z0, z1)));

/** One entry per place: `base` = the still parts, `tile(i)` = eight metres of world. */
const WORLDS = {
  street(ctx, S, r, lit) {
    const floor = S.snow ? 0xdfe5e8 : ctx.floor ?? PAL.stone, K = { ctx, rng: r, lit, season: S.snow ? 0 : ctx.season }, cols = [PAL.sand, PAL.rose, PAL.mint, PAL.clay, PAL.butter, PAL.stone, PAL.peach, PAL.cream], awn = [PAL.teal, PAL.coral, PAL.pine, PAL.mustard, PAL.wine, PAL.denim], o = r() * 8 | 0;
    return { base: [box(90, 0.4, 8, floor, 0, -0.4, -2.3), box(90, 0.4, 14, 0x5c6067, 0, -0.52, 8.7), box(90, 0.14, 0.2, tint(floor, 0.07), 0, -0.13, 1.75)], tile: i => [
      ...[0, 1].map(k => at(shopfront(K, { w: 3.95, h: range(r, 5.2, 7.6), color: cols[(i * 2 + k + o) % 8], awn: awn[(i * 2 + k + o) % 6], kind: (i + k) % 3 }), k * 4 - 2, 0, -2.9)), ...[-3, -1, 1, 3].map(x => box(0.03, 0.012, 4.4, tint(floor, -0.07), x, 0, -0.5)), box(2, 0.012, 0.14, PAL.butter, 0, -0.12, 5), box(2, 0.012, 0.14, PAL.butter, 4, -0.12, 5),
      i % 2 ? at(P.streetLamp({ on: lit }), -3.4, 0, 1.4) : at(group(leafTree(ctx, r, 4.4), slab(0.9, 0.9, PAL.bark, 0, 0.012, 0)), 1.4, 0, 1.2),
      [() => at(P.bench({ w: 1.6 }), 2, 0, -1.9), () => at(group(box(0.46, 1, 0.42, PAL.coral), prism(0.5, 0.15, 0.46, PAL.coral, 0, 1, 0)), 0, 0, -2.2), () => at(group(cyl(0.21, 0.18, 0.75, PAL.pine, 0, 0, 0, 9), cyl(0.23, 0.23, 0.07, PAL.char, 0, 0.75, 0, 9)), -1.4, 0, -2.2), () => at(P.plant({ h: 1.1, pot: PAL.clay }), 0, 0, -2.4)][i % 4]()] };
  },
  neighborhood(ctx, S, r, lit) {
    const walls = [PAL.mint, PAL.peach, PAL.butter, PAL.rose, PAL.cream, ctx.wall ?? PAL.sand, PAL.sky, PAL.sand], roofs = [PAL.navy, PAL.brick, PAL.teal, PAL.rust, PAL.pine], pave = S.snow ? 0xdfe5e8 : PAL.stone, o = r() * 8 | 0;
    return { base: [box(90, 0.4, 30, S.ground, 0, -0.42, -14), box(90, 0.4, 2.9, pave, 0, -0.4, 0), box(90, 0.4, 14, 0x656970, 0, -0.52, 8.6), box(90, 0.14, 0.2, PAL.fog, 0, -0.13, 1.55)], tile: i => [
      at(P.house({ w: range(r, 4, 5), d: 3.4, h: range(r, 2.5, 3.1), wall: walls[(i + o) % 8], roof: S.snow ? PAL.snow : roofs[(i + o) % 5], lit: lit && i % 4 !== 3 }), -0.6, 0, -6.4), box(0.9, 0.03, 3.2, S.path, -0.6, 0, -3.1), ...[-3, -1, 1, 3].map(x => box(0.03, 0.012, 2.8, tint(pave, -0.08), x, 0, 0)), box(2, 0.012, 0.14, PAL.butter, 0, -0.12, 5), box(2, 0.012, 0.14, PAL.butter, 4, -0.12, 5),
      ...(i % 3 === 0 ? [-3.4, -2.7, -2, 0.8, 1.5, 2.2, 2.9, 3.6].map(x => group(box(0.12, 0.7, 0.05, PAL.white, x, 0, -1.8), box(0.7, 0.05, 0.04, PAL.white, x, 0.45, -1.83))) : i % 3 === 1 ? [-3.2, -2.1, 1.1, 2.2, 3.3].map(x => at(shrub(ctx, r, 0.4), x, 0, -1.9)) : [box(3, 0.45, 0.25, 0xa99a88, -2.6, 0, -1.8), box(3.4, 0.45, 0.25, 0xa99a88, 2, 0, -1.8)]),
      at(leafTree(ctx, r, range(r, 3.6, 4.8)), 3, 0, -3.4), i % 2 ? at(P.streetLamp({ h: 3.2, on: lit }), -2.4, 0, 1.3) : at(group(box(0.07, 0.95, 0.07, PAL.walnut), box(0.24, 0.2, 0.4, pick(r, roofs), 0, 0.95, 0)), 0.5, 0, -1.55), ...greens(ctx, r, S, -4.6, -2.2, 3)] };
  },
  park(ctx, S, r, lit) {
    return { far: true, base: [box(110, 0.4, 44, S.ground, 0, -0.43, -12), box(110, 0.4, 2.7, S.path, 0, -0.41, 0)], tile: i => [
      ...patches(r, S.path, 5, -1.5, -1.2, 0.5, -0.012), ...patches(r, S.path, 4, 1.2, 1.5, 0.5, -0.012), ...patches(r, tint(S.path, -0.04), 5, -0.9, 0.9, 0.35), ...patches(r, S.ground2, 6, -9, -2.6, 1.6, -0.02), ...patches(r, S.ground2, 3, 2.6, 5, 1, -0.02), hillock(r, tint(S.ground2, -0.01), -15), at(leafTree(ctx, r, range(r, 4.4, 6)), -2.6, 0, range(r, -6, -3.6)), at(leafTree(ctx, r, range(r, 3.8, 5)), 1.8, 0, range(r, -11, -8)), ...greens(ctx, r, S, -4, -1.9, 6), ...greens(ctx, r, S, 2, 4.6, 5),
      i % 2 ? lampPost(-0.4, -1.8, 0, lit) : at(P.bench({ w: 1.7 }), 0.8, 0, -2),
      [() => at(group(cyl(1.3, 1.4, 0.2, PAL.stone, 0, 0, 0, 9), ...Array.from({ length: 14 }, (_, k) => ball(0.1, pick(r, S.snow ? [PAL.snow] : [PAL.coral, PAL.butter, PAL.rose]), Math.cos(k * 2.4) * (0.3 + k * 0.06), 0.34, Math.sin(k * 2.4) * (0.3 + k * 0.06), 0))), 3, 0, -3.6), () => at(picnicTable(), 3, 0, -4), () => at(group(cyl(2, 2, 0.02, S.ice ? 0xd8e6ec : PAL.water, 0, 0, 0, 11), ...Array.from({ length: 9 }, (_, k) => at(rock(r, 0.24, PAL.stone, S.snow), Math.cos(k * 0.7) * 2, 0, Math.sin(k * 0.7) * 2))), 2.4, 0, -4.8), () => at(signPost(2), 3.2, 0, -1.9)][i % 4]()] };
  },
  beach(ctx, S, r) {
    const sand = S.snow ? 0xdfe3e2 : 0xe6cd9c, wetSand = mix(sand, 0x9c8462, 0.35);
    return { far: 'coast', base: [box(110, 0.4, 14, sand, 0, -0.42, 5.2), box(110, 0.4, 2.2, wetSand, 0, -0.44, -2.6)], sea: [-3.2, -0.12], tile: i => [
      ...patches(r, tint(sand, -0.035), 7, -1.5, 3.6, 0.8, -0.014), ...patches(r, tint(sand, 0.03), 4, -1.5, 3.6, 0.6, -0.012), ...patches(r, wetSand, 5, -1.9, -1.5, 0.8, -0.016), ...[-3, -0.6, 1.8].map(x => box(range(r, 1.4, 2.2), 0.03, 0.14, 0xf4f8f6, x, -0.06, range(r, -3.7, -3.3))), ...[0, 1, 2, 3].map(() => ball(0.05, pick(r, [PAL.white, PAL.rose, PAL.sand]), range(r, -4, 4), 0.01, range(r, -1.6, 3), 0)), at(rock(r, range(r, 0.3, 0.8), 0xa3968a, S.snow), range(r, -3.5, 3.5), -0.15, -4.4),
      [() => group(at(parasol(pick(r, [PAL.coral, PAL.teal, PAL.butter])), 0, 0, 2.6 - 4.7), slab(1.6, 0.7, PAL.coral, 0.9, 0.012, -1.7)), () => at(log(1.8, 0.16, 0xb9a58c), 0.5, 0, -1.8, 0.3), () => at(group(cyl(0.3, 0.42, 0.4, tint(sand, -0.04), 0, 0, 0, 8), cyl(0.12, 0.17, 0.5, tint(sand, -0.04), 0.4, 0, 0.1, 7), box(0.02, 0.4, 0.02, PAL.walnut, 0, 0.4, 0), box(0.2, 0.12, 0.02, PAL.coral, 0.1, 0.68, 0)), 1, 0, -1.7), () => group(box(0.07, 2.2, 0.07, PAL.white, 0, 0, -1.8), box(0.6, 0.4, 0.03, PAL.coral, 0.32, 1.75, -1.8))][i % 4]()] };
  },
  forest(ctx, S, r) {
    const tree = (lo, hi) => (S.warm || r() < 0.45 ? leafTree(ctx, r, range(r, lo, hi)) : pine(ctx, r, range(r, lo, hi))), moss = mix(S.ground, S.pine, S.snow ? 0 : 0.25);
    return { far: true, base: [box(110, 0.4, 44, moss, 0, -0.43, -12), box(110, 0.4, 2.1, tint(S.path, -0.05), 0, -0.41, 0)], tile: i => [
      ...patches(r, tint(S.path, -0.05), 5, -1.3, -0.9, 0.55, -0.012), ...patches(r, tint(S.path, -0.05), 5, 0.9, 1.3, 0.55, -0.012), ...patches(r, tint(S.path, -0.1), 4, -0.7, 0.7, 0.3), ...patches(r, S.ground2, 7, -8, -1.8, 1.3, -0.02), at(tree(5, 7), -3.2, 0, range(r, -3.4, -2.4)), at(tree(5, 7), -0.4, 0, range(r, -6, -4.4)), at(tree(5, 7), 2.4, 0, range(r, -4.4, -2.6)), at(tree(5, 7.4), -1.8, 0, -9), S.snow ? group() : at(tree(5, 7.4), 1.8, 0, -11), ...greens(ctx, r, S, -3, -1.4, 7), ...greens(ctx, r, S, 1.8, 4.2, 5),
      [() => at(log(2.2, 0.24), 0.6, 0, -1.9, 0.2), () => at(rock(r, 0.8, 0x93908a, S.snow), 0.6, 0, -2), () => group(...[0, 1, 2, 3].map(k => group(cyl(0.05, 0.07, 0.18, PAL.cream, 0.4 + k * 0.24, 0, -1.6 - (k % 2) * 0.2, 6), cone(0.15, 0.12, PAL.coral, 0.4 + k * 0.24, 0.17, -1.6 - (k % 2) * 0.2, 7)))), () => at(signPost(2), 0.6, 0, -1.7)][i % 4]()] };
  },
  mountain(ctx, S, r) {
    const R = 0x9a938a;
    return { far: 'mountains', base: [box(110, 0.4, 44, S.ground, 0, -0.43, -12), box(110, 0.4, 1.9, S.snow ? 0xd3dbe0 : 0xb7a68e, 0, -0.41, 0)], tile: i => [
      ...patches(r, S.snow ? 0xd3dbe0 : 0xb7a68e, 8, -1.2, 1.2, 0.5, -0.012), ...patches(r, R, 4, -0.8, 0.8, 0.22), ...patches(r, S.ground2, 6, -8, -2, 1.5, -0.02), hillock(r, tint(S.ground2, -0.02), -13, 2.6), at(rock(r, range(r, 0.7, 1.4), R, S.snow), -2.8, 0, -3), at(rock(r, range(r, 0.3, 0.6), R, S.snow), 1.2, 0, -1.7), at(rock(r, range(r, 0.9, 1.9), R, S.snow), 2.6, 0, -6.4), at(pine(ctx, r, range(r, 2.6, 4.4)), -0.6, 0, range(r, -7, -4.6)), at(pine(ctx, r, range(r, 3, 5)), 3.4, 0, -9.6), ...greens(ctx, r, S, -3.4, -1.4, 5), ...greens(ctx, r, S, 1.8, 4.2, 5), at(rock(r, 0.2, R, S.snow), range(r, -3, 3), 0, 2.6),
      [() => fence(-1.6, PAL.oak), () => at(group(...[0, 1, 2, 3].map(k => at(rock(r, 0.34 - k * 0.07, R), 0, k * 0.24, 0))), 0, 0, -1.6), () => fence(-1.6, PAL.oak), () => at(signPost(3), 0, 0, -1.6)][i % 4]()] };
  },
  countryside(ctx, S, r, lit) {
    const cow = () => group(box(1.4, 0.62, 0.6, PAL.white, 0, 0.7, 0), box(0.55, 0.4, 0.62, PAL.walnut, -0.2, 0.93, 0), box(0.3, 0.28, 0.24, PAL.white, 0.85, 1.05, 0), ...[-0.5, 0.5].flatMap(x => [-0.18, 0.18].map(z => box(0.1, 0.72, 0.1, PAL.white, x, 0, z)))), sheep = () => group(ball(0.36, 0xeee7d8, 0, 0.52, 0, 0), box(0.24, 0.22, 0.2, PAL.char, 0.4, 0.55, 0), ...[-0.18, 0.18].map(x => box(0.08, 0.3, 0.2, PAL.char, x, 0, 0))), crops = S.snow ? [0xe4eaee] : [0xe0bf62, S.ground2, 0x9c7a55, 0xb9c26a];
    return { far: true, base: [box(110, 0.4, 44, S.ground, 0, -0.43, -12), box(110, 0.4, 2.7, S.path, 0, -0.41, 0), box(110, 0.42, 0.35, S.ground2, 0, -0.41, 0.1)], tile: i => [
      ...patches(r, S.path, 8, -1.4, 1.4, 0.45, -0.01), ...patches(r, S.ground2, 4, 2.4, 5, 1.1, -0.02), box(LEN - 0.3, 0.1, 6, crops[i % crops.length], 0, -0.05, -9), ...[-2, -1, 0, 1, 2].map(k => box(LEN - 0.3, 0.2, 0.3, tint(crops[i % crops.length], -0.04), 0, 0, -9 + k * 1.1)), hillock(r, tint(S.ground2, -0.02), -16, 2.2), i % 4 < 2 ? fence(-1.9, PAL.oak) : group(...Array.from({ length: 16 }, (_, k) => box(0.54, range(r, 0.55, 0.75), 0.4, tint(0xa39d92, range(r, -0.04, 0.04)), -3.75 + k * 0.5, 0, -1.9))), at(leafTree(ctx, r, range(r, 4, 5.4)), 3, 0, -3.4), ...greens(ctx, r, S, -1.7, -1.5, 3), ...greens(ctx, r, S, 1.7, 4.2, 7),
      [() => group(at(cow(), -2, 0, -3.8), at(cow(), 0.4, 0, -4.8, 2.6)), () => group(at(sheep(), -2, 0, -3.4), at(sheep(), -0.8, 0, -4.4, 2), at(sheep(), 0.8, 0, -3.6, 4)), () => at(P.house({ wall: PAL.cream, roof: S.snow ? PAL.snow : PAL.brick, lit }), -1, 0, -5), () => group(at(hayBale(), -2, 0, -4, 0.3), at(hayBale(), 0.4, 0, -4.8, 1), at(hayBale(), -1, 0, -5.2))][i % 4]()] };
  },
  bike_path(ctx, S, r, lit) {
    const tar = S.snow ? 0xd9dfe2 : 0xb8735c;
    return { far: true, base: [box(110, 0.4, 5.3, S.ground, 0, -0.43, 4.2), box(110, 0.4, 3.4, S.ground, 0, -0.43, -2), box(110, 0.4, 3, tar, 0, -0.41, 0), box(110, 0.3, 4, S.night ? 0x35506a : S.ice ? 0xcfe0e8 : 0x4f8f94, 0, -0.75, -5.6, { glow: 0.08 }), box(110, 0.4, 30, S.ground, 0, -0.43, -22.6)], tile: i => [
      box(1.3, 0.012, 0.1, PAL.cream, -2, -0.008, 0), box(1.3, 0.012, 0.1, PAL.cream, 2, -0.008, 0), ...patches(r, S.ground2, 4, 2.2, 5, 1, -0.02), ...patches(r, S.ground2, 3, -3.2, -1.9, 0.6, -0.02), box(range(r, 1, 2), 0.02, 0.1, 0xdcecec, range(r, -3, 3), -0.44, range(r, -6.6, -4.6)), at(leafTree(ctx, r, range(r, 5, 6)), -2, 0, -8.6), at(leafTree(ctx, r, range(r, 5, 6)), 2, 0, -8.6), hillock(r, tint(S.ground2, -0.02), -17), ...greens(ctx, r, S, -3.4, -1.8, 5), ...greens(ctx, r, S, 1.8, 4.4, 7), lampPost(-3.4, -2, 0, lit && i % 2),
      [() => at(P.bench({ w: 1.7 }), 1, 0, -2.2), () => at(leafTree(ctx, r, 4.2), 1.4, 0, -2.6), () => at(group(cyl(0.04, 0.05, 1.1, PAL.white, 0, 0, 0, 5), box(0.34, 0.26, 0.05, PAL.denim, 0, 1.05, 0), at(sign(`${i + 3}`, 0.03, PAL.white), 0, 1.1, 0.04)), 1, 0, -1.8), () => at(signPost(3), 1.4, 0, -2)][i % 4]()] };
  },
  pier(ctx, S, r, lit) {
    const c = pick(r, [PAL.teal, PAL.coral, PAL.denim]), wood = S.snow ? 0xdfe0dc : PAL.oak;
    return { far: 'coast', base: [box(110, 0.2, 4.2, tint(wood, -0.05), 0, -0.24, -0.3), box(110, 0.24, 0.2, PAL.walnut, 0, -0.4, 1.75)], sea: [9, -1.5], tile: i => [
      ...Array.from({ length: 10 }, (_, k) => box(0.76, 0.05, 4.2, tint(wood, ((k * 7 + i) % 4) * 0.014 - 0.02), -3.6 + k * 0.8, -0.05, -0.3)), box(LEN, 0.07, 0.09, PAL.white, 0, 0.9, -2.3), box(LEN, 0.04, 0.05, PAL.white, 0, 0.48, -2.3), ...[-3, -1, 1, 3].map(x => box(0.08, 0.95, 0.08, PAL.white, x, 0, -2.3)), ...[-2, 2].map(x => cyl(0.16, 0.18, 3, PAL.bark, x, -3.2, 1.5, 7)), lampPost(-3, -2.1, 0, lit),
      [() => at(P.bench({ w: 1.7, color: PAL.white }), 0.6, 0, -1.8), () => at(group(box(2.3, 2.2, 1, c), prism(2.8, 0.8, 1.5, S.snow ? PAL.snow : PAL.cream, 0, 2.2, 0), box(1.6, 0.85, 0.05, PAL.ink, 0, 1.05, 0.5), box(1.8, 0.07, 0.3, PAL.walnut, 0, 1, 0.6)), 1, 0, -2.6), () => group(beam([0.4, 0.7, -2.2], [0.8, 2.3, -3.8], 0.035, PAL.walnut), at(group(box(0.6, 0.34, 0.44, c)), -0.4, 0, -1.9)), () => at(group(cyl(0.05, 0.08, 1.2, PAL.teal, 0, 0, 0, 6), box(0.5, 0.26, 0.24, PAL.teal, 0, 1.2, 0)), 1, 0, -1.9, 0.4)][i % 4]()] };
  },
};
export const canWalk = (ctx, id) => !!(ctx.walking && WORLDS[id]);
export function walkWorld(ctx, id) {
  const S = seasonal(ctx), r = ctx.rng, lit = ctx.night || ctx.dusk || ctx.weather === 'rain', dir = r() < 0.5 ? 1 : -1, v = ctx.walking.speed ?? 1.1, W = WORLDS[id]({ ...ctx }, { ...S, night: ctx.night }, r, lit), L = LEN * N, anims = [];
  const g = group(...W.base); if (W.far) { const c = typeof W.far === 'string' ? Object.assign(Object.create(ctx), { _now: undefined, climate: { id: ctx.climate?.id || 'temperate', region: W.far } }) : ctx; g.add(vista(c)); }
  if (W.sea) { const w = water(ctx, { x0: -48, x1: 48, z0: -60, z1: W.sea[0], y: W.sea[1], cell: 1.8, amp: 0.1, color: 0x3f8fa0, reflect: 0.42, fine: 11 }), [b, ba] = flock(ctx, 4, 2, 5, -13); g.add(w, b); anims.push(w.userData.tick, ba); }
  const tiles = Array.from({ length: N }, (_, i) => { const t = group(...W.tile(i)); t.add(group(puddles(ctx, [[-1.4, -0.7, 0.5], [2, 0.9, 0.4]].slice(i % 2), 0.012))); fuse(t); bake(t); live(t); t.traverse(o => { if (o.isMesh) o.receiveShadow = true; }); g.add(t); return t; });
  const lay = t => tiles.forEach((k, i) => { k.position.x = ((i * LEN - dir * v * t) % L + L) % L - L / 2; }); lay(0); anims.push(lay);
  const m = (x, z, turn = 0) => mark(x * dir, z, dir * (HP - turn));
  return finish(ctx, g, { walks: { dir }, marks: { main: m(0, 0.35), others: [m(-0.5, -0.5), m(-1.3, 0.45), m(-1.8, -0.45), m(3, -0.9), m(-4, -0.95), m(5.4, -0.85), m(-6, -0.8)] },
    lights: lit ? [{ x: -2.6, y: 2.8, z: 0.8, color: PAL.glow, intensity: 11, distance: 9 }, { x: 2.8, y: 2.8, z: 0.8, color: PAL.glow, intensity: 11, distance: 9 }] : [],
    camera: { pos: [dir * 0.9, 1.75, 9], look: [dir * 0.4, 1.3, -0.2] }, cameras: [{ name: 'AHEAD CAM', pos: [dir * 4.6, 1.5, 2.8], look: [0, 1.15, 0.1], fov: 32 }, { name: 'BALLOON CAM', lens: 'wide', pos: [-dir * 3.4, 3, 5.2], look: [dir * 0.5, 0.95, 0], fov: 34 }] }, anims);
}
