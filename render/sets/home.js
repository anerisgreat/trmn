// home.js — every room of the protagonist's home, plus friend_home and dorm/room.
// Layout of this file: 1) Stage helper  2) room shell and windows  3) furniture  4) the life that shows  5) the sets.
// Every set has several floor plans. S.layout() draws one first from ctx.rng (which the home seeds) and the
// architecture (STYLES) leans on the choice. Whatever changes from day to day must use S.sub(k), never S.rng,
// so that a home stays itself. All sets mirror left/right and follow three wealth tiers.
import { THREE, PAL, mat, box, cyl, cone, ball, prism, slab, disc, beam, group, at, live, pick, range, tint } from '../kit.js';
import * as P from '../props.js';
import { makeRng } from '../../life.js';
import * as World from '../../world.js';
import { makeDish, makeDrink } from '../food.js';
import { hobbyGear, keepsake } from '../gear.js';
import { makeVehicle } from '../vehicles.js';

const { PI, sin, cos, abs, max, min } = Math;
const HALF = PI / 2;

/* ───────────────────────────── 1. Stage helper ───────────────────────────── */

const _c = new THREE.Color();
export const mix = (a, b, t) => new THREE.Color(a).lerp(_c.set(b), t).getHex();
export const tierOf = w => (w ?? 50) < 30 ? 0 : (w ?? 50) < 70 ? 1 : 2;

const TEXTILES = [
  [PAL.coral, PAL.teal, PAL.butter], [PAL.teal, PAL.mustard, PAL.clay], [PAL.mustard, PAL.denim, PAL.rose],
  [PAL.sage, PAL.clay, PAL.butter], [PAL.plum, PAL.honey, PAL.sage], [PAL.denim, PAL.peach, PAL.wine], [PAL.pine, PAL.rose, PAL.mustard],
];

/** Everything a set needs: placement (mirrored by seed), household style, marks and cameras. */
/** The season as it looks outside: a tropical winter is green. */
const seasonFor = ({ season = 1, phase: p }) => p?.bare == null ? season : season === 0 && p.bare < 0.5 || season === 3 && p.autumn < 0.25 && p.bare < 0.5 ? 2 : season;
/** Snow on the ground, 0-1. */
const snowOn = ctx => ctx.snowDepth != null ? min(1, ctx.snowDepth / 12) : ctx.season === 0 ? 0.8 : 0;
export function stage(ctx, { flip = true, tier = tierOf(ctx.state?.wealthLevel), styleSeed = 210000, home = false, foreign = false } = {}) {
  const { rng } = ctx, st = ctx.state || {}, hr = makeRng(ctx.seed ?? 1, styleSeed + (home && !foreign && ctx.homeInfo?.key != null ? hash(ctx.homeInfo.key) : ctx.wall ?? 0) % 9973);
  const s = flip && rng() < 0.5 ? -1 : 1, root = group(), anim = [];
  const [a, b, c] = pick(hr, TEXTILES);
  const S = {
    ctx, rng, st, s, root, anim, tier, age: st.age ?? 35, kids: st.numChildren ?? 0, a, b, c,
    lit: ctx.night || ctx.dusk || ctx.weather === 'rain', night: ctx.night, season: seasonFor(ctx), snow: snowOn(ctx), pair: !!(st.married || st.inRelationship),
    wood: tier === 0 ? pick(hr, [0xb1966f, 0x9c8266, 0xa88a5e]) : tier === 1 ? pick(hr, [PAL.oak, 0xa06f45, 0xc09664]) : pick(hr, [PAL.walnut, 0x63422f, 0x8a5636]),
    metal: tier === 2 ? PAL.mustard : tier === 1 ? PAL.char : PAL.steel,
    paper: pick(hr, ['plain', 'stripes', 'twotone', 'dots', 'panels', 'boards']),
    put(o, x = 0, y = 0, z = 0, ry = 0, sc = 1) { at(o, s * x, y, z, s * ry, sc); root.add(o); return o; },
    raw(...o) { root.add(...o.flat(9).filter(Boolean)); },
    done({ indoor = true, has, main, others, lights = [], camera, cameras = [] }) {
      const m = ([x, z, ry = 0, pose = 'stand', y]) => ({ x: s * x, z, ry: s * ry, pose, ...(y != null && { y }) });
      const v = k => ({ ...k, pos: [s * k.pos[0], k.pos[1], k.pos[2]], look: [s * k.look[0], k.look[1], k.look[2]] });
      // Room cameras must not look past the open front edge of the far side wall: turn them until they do not.
      const inside = k => {
        if (!indoor || !S.w) return k;
        const [px, , pz] = k.pos, dx = k.look[0] - px, dz = pz - k.look[2], side = Math.sign(dx) || 1, half = Math.atan(Math.tan(k.fov * PI / 360) * 2.39);
        const need = min(1.35, Math.atan2(max(0, pz - S.d / 2) + 0.15, abs(side * S.w / 2 - px)) + half), len = Math.hypot(dx, dz);
        return Math.atan2(dz, abs(dx)) >= need ? k : { ...k, look: [px + side * cos(need) * len, k.look[1], pz - sin(need) * len] };
      };
      fuseGlow(root, ctx.night ? 0.3 : 0.65);
      return { group: root, indoor, ...(S.plan && { layout: S.plan[0], layouts: S.plan[1], dims: [S.w, S.d] }), marks: { main: m(main), others: others.map(m), ...(has && { has }) }, lights: lights.map(l => ({ ...l, x: s * l.x })),
        ...(camera && { camera: v(camera) }), cameras: cameras.map(k => v(inside(k))), animate: (t, dt) => { for (const f of anim) f(t, dt); } };
    },
  };
  if (home) dress(S, hr, foreign);
  return S;
}

const hash = s => { let h = 7; for (const c of String(s)) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return abs(h); };
/** What an architect and a decade leave behind. couch, arm, chair, bed, lamp, kit: furniture families. */
export const STYLES = {
  cottage:     { paper: ['boards', 'dots', 'stripes'], ceil: 'beams', floor: 'planks', win: 'grid', couch: 'skirt', arm: 'wing', chair: 'spindle', bed: 'post', lamp: 'shade', kit: 'shaker' },
  modern:      { paper: ['plain', 'slats', 'accent'], ceil: 'strip', floor: 'wide', win: 'bare', couch: 'low', arm: 'shell', chair: 'shell', bed: 'platform', lamp: 'globe', kit: 'flat' },
  industrial:  { paper: ['concrete'], ceil: 'ducts', floor: 'concrete', win: 'steel', couch: 'leather', arm: 'sling', chair: 'metal', bed: 'iron', lamp: 'cage', kit: 'steel' },
  farmhouse:   { paper: ['shiplap', 'boards'], ceil: 'beams', floor: 'wide', win: 'grid', couch: 'skirt', arm: 'wing', chair: 'ladder', bed: 'post', lamp: 'lantern', kit: 'shaker' },
  townhouse:   { paper: ['panels', 'twotone', 'stripes'], ceil: 'cornice', floor: 'planks', win: 'tall', couch: 'buttoned', arm: 'wing', chair: 'parsons', bed: 'uphol', lamp: 'branch', kit: 'classic' },
  bungalow:    { paper: ['wainscot', 'twotone'], ceil: 'rail', floor: 'planks', win: 'sash', couch: 'frame', arm: 'frame', chair: 'spindle', bed: 'slat', lamp: 'paper', kit: 'retro' },
  brick_block: { paper: ['stripes', 'twotone', 'plain', 'dots'], ceil: 'pipe', floor: 'planks', win: 'sash', couch: 'basic', arm: 'basic', chair: 'mixed', bed: 'slat', lamp: 'shade', kit: 'laminate' },
  loft:        { paper: ['brick'], ceil: 'ducts', floor: 'wide', win: 'steel', couch: 'leather', arm: 'sling', chair: 'metal', bed: 'platform', lamp: 'cage', kit: 'open' },
  cabin:       { paper: ['logs'], ceil: 'beams', floor: 'wide', win: 'grid', couch: 'log', arm: 'frame', chair: 'ladder', bed: 'log', lamp: 'lantern', kit: 'shaker' },
};
const POOR = { couch: 'basic', arm: 'basic', chair: 'mixed', bed: 'basic', lamp: 'bulb', kit: 'laminate' };
const ROUGH = ['brick', 'shiplap', 'logs', 'concrete'];        // walls that no wallpaper covers

/** Give a stage its home: architecture, season, holidays, mess, and stable random streams. */
function dress(S, hr, foreign) {
  const { ctx, st, rng, tier } = S, h = st.housing ?? 3, p = ctx.phase, info = foreign ? null : ctx.homeInfo;
  S.home = true;
  const guess = pick(hr, h === 1 || h === 2 || h === 5 ? ['brick_block', 'loft', 'modern', 'industrial', 'brick_block'] : h === 4 ? ['modern', 'townhouse', 'farmhouse', 'cottage'] : ['cottage', 'bungalow', 'townhouse', 'farmhouse', 'cabin']);
  S.style = STYLES[info?.style] ? info.style : guess;
  const look = STYLES[S.style]; S.paper = pick(hr, look.paper); S.arch = look;
  S.fam = k => (tier === 0 && POOR[k]) || look[k];
  S.walls = alt => ROUGH.includes(S.paper) ? S.paper : alt;
  S.flat = info?.kind ? /flat|apart|dorm/.test(info.kind) || S.style === 'loft' || S.style === 'brick_block' : h === 1 || h === 2;
  S.phase = p && p.blossom != null ? p : { blossom: +(S.season === 1), leaves: +(S.season === 1 || S.season === 2), autumn: +(S.season === 3), bare: +(S.season === 0), heat: +(S.season === 2) };
  S.region = foreign ? null : ctx.climate?.region;
  S.holiday = holidayOf(ctx); S.scene = ctx.sceneId || '';
  S.mess = max(0, min(1, ((st.stress ?? 40) - 40) / 70 + (tier === 0 ? 0.25 : tier === 2 ? -0.2 : 0) + (S.kids && S.age > 20 && S.age < 48 ? 0.15 : 0) + (st.addiction ? 0.2 : 0)));
  S.keep = foreign ? [] : ctx.keepsakes || [];
  S.hob = ctx.hobby?.id ?? st.hobby ?? 0; S.hob2 = ctx.hobby2?.id ?? 0; S.hobSkill = ctx.hobby?.skill ?? st.hobbySkill ?? 30;
  S.little = S.age < 13 || (S.kids > 0 && S.age > 20 && S.age < 46);        // small children about
  S.diners = /alone|single|insomnia|sick|final/.test(S.scene) ? 1 : /couple|two|romantic/.test(S.scene) ? 2 : min(5, 1 + (S.pair ? 1 : 0) + S.kids + (S.age < 18 ? 2 : 0));
  S.cooking = /cook|make_b|pancake|bake|recipe|pack_lunch|barbecue/.test(S.scene);
  S.layout = (n, likes = {}) => {
    const u = rng(), v = rng(), fav = likes[S.style]; S.base = (rng() * 2 ** 31) | 0; S.sub = k => makeRng(S.base, k);
    const i = ctx.layout != null ? ctx.layout % n : fav != null && v < 0.55 ? fav : (((u + (info?.plan ?? 0)) % 1) * n) | 0;
    S.plan = [i, n]; return i;
  };
  /** Put things in the frame of a piece of furniture at (x, z) turned by ry; the mirror stays right. */
  S.local = (x, z, ry = 0) => (o, lx = 0, y = 0, lz = 0, lry = 0, sc = 1) => S.put(o, ...swap(loc(x, z, ry, lx, lz), y), ry + lry, sc);
}
const swap = ([x, z], y) => [x, y, z];
/** Which feast decorates the house today, if any. */
export function holidayOf(ctx) {
  const id = ctx.sceneId || '', d = ctx.state?.currentDay;
  if (/birthday/.test(id)) return 'birthday';
  if (/winter_gifts|decorate_tree|new_year/.test(id)) return 'xmas';
  if (/harvest/.test(id)) return 'harvest';
  if (/candy|trick/.test(id)) return 'halloween';
  if (d == null || !World.doyOf) return ctx.season === 0 ? 'xmas' : null;
  const y = World.doyOf(ctx.seed, d);
  return y >= 350 || y < 6 ? 'xmas' : y >= 41 && y < 46 ? 'valentine' : y >= 92 && y < 103 ? 'spring' : y >= 289 && y < 305 ? 'halloween' : y >= 318 && y < 332 ? 'harvest' : null;
}
/** A random stream of its own for one prop, at the constant price of one draw from S.rng. */
const fork = S => S.home ? makeRng((S.rng() * 2 ** 31) | 0, 3) : S.rng;
/** A set with several floor plans: open(ctx) makes the stage, each plan furnishes it. */
export const plans = (list, likes, open = ctx => stage(ctx, { home: true })) => ctx => { const S = open(ctx), i = S.layout(list.length, likes); return list[i](S, ctx); };
/** Modules of other owners may fail; a missing vase must not cost the scene. */
const safe = f => { try { return f(); } catch (e) { console.warn('[home]', e.message); return null; } };

/** Merge every static glowing mesh into one unlit vertex-coloured mesh, so 40 fairy lights cost one draw call. */
export function fuseGlow(root, ambient) {
  root.updateMatrixWorld(true);
  const hit = [];
  (function walk(o) {
    if (o.userData.live) return;
    if (o.isMesh && o.material.emissiveIntensity > 0 && !o.material.transparent && o.material.emissive?.getHex()) hit.push(o);
    o.children.forEach(walk);
  })(root);
  if (!hit.length) return;
  const pos = [], col = [], v = new THREE.Vector3();
  for (const o of hit) {
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.attributes.position, k = min(1.35, o.material.emissiveIntensity + ambient), c = o.material.color;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pos.push(v.x, v.y, v.z); col.push(c.r * k, c.g * k, c.b * k); }
    o.removeFromParent();
  }
  const G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ vertexColors: true })); m.name = 'GLOW'; root.add(m);
}

/** group.add that ignores falsy children and flattens arrays. */
export const add = (g, ...kids) => { for (const k of kids.flat(9)) if (k) g.add(k); return g; };
const rot = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };
let _tri = null;
/** Upright triangle in the xy plane, thickness d: gables, hills, sails, pennants. */
export const tri = (w, h, d, color, x = 0, y = 0, z = 0, o) => {
  if (!_tri) { _tri = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]), { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5); _tri.userData.shared = true; }
  const m = new THREE.Mesh(_tri, mat(color, o)); m.position.set(x, y, z); m.scale.set(w, h, d); m.castShadow = m.receiveShadow = true; return m;
};
/** Horizontal cylinder along x. */
export const roll = (r, l, color, x, y, z, seg = 8) => rot(cyl(r, r, l, color, x + l / 2, y, z, seg), 0, 0, HALF);
/** Disc facing +z: plates on walls, clocks, wheels. */
export const coin = (r, t, color, x, y, z, seg = 12, o) => rot(cyl(r, r, t, color, x, y, z, seg, o), HALF);

/** Warm (or moonlit) window light lying on the floor. */
export function sunPatch(S, x, z, w = 1.5, l = 1.9, skew = 0.7) {
  const storm = S.home && S.ctx.storm; if (!storm && ['rain', 'snow', 'fog'].includes(S.ctx.weather)) return;
  const pos = [], q = (u0, u1, v0, v1) => {
    const p = (u, v) => [x + (u - 0.5) * w + v * skew, 0.034, z + v * l], [a, b, c, d] = [p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)];
    pos.push(...a, ...d, ...b, ...b, ...d, ...c);
  };
  for (const [a, b] of [[0, 0.47], [0.53, 1]]) for (const [c, d] of [[0, 0.47], [0.53, 1]]) q(a, b, c, d);
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.computeVertexNormals();
  const m = new THREE.Mesh(G, storm ? flash(S) : mat(S.night ? 0x9db8ff : 0xffe0a0, { basic: true, double: true, opacity: S.night ? 0.1 : S.ctx.dusk ? 0.34 : 0.26 }));
  m.scale.x = S.s; if (storm) live(m); S.raw(m);
}
/** One flickering material per set: lightning on the panes and on the floor. */
function flash(S) {
  if (S.bolt) return S.bolt;
  S.bolt = new THREE.MeshBasicMaterial({ color: 0xe6edff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  S.anim.push(t => { const k = (t + 4) % 11; S.bolt.opacity = k < 0.09 ? 0.75 : k < 0.2 ? 0.1 : k < 0.5 ? 0.6 * (0.5 - k) / 0.3 : 0; });
  return S.bolt;
}

/** Lazy steam or smoke rising from a point (already in stage coordinates). */
export function steam(S, x, y, z, { n = 3, r = 0.06, h = 0.5, color = PAL.white, opacity = 0.35 } = {}) {
  const g = live(group()), puffs = Array.from({ length: n }, () => ball(r, color, 0, 0, 0, 0, { opacity }));
  g.add(...puffs); S.put(g, x, y, z);
  S.anim.push(t => puffs.forEach((p, i) => { const k = (t * 0.35 + i / n) % 1; p.position.set(sin(t * 1.3 + i * 2) * 0.05 * k, k * h, 0); p.scale.setScalar(r * (0.4 + k) * (1 - k * k) + 0.001); }));
}

/* ───────────────────────────── 2. Shell, windows ───────────────────────────── */

function wallpaper(S, w, h, wall, style, full = true) {
  const g = group(), dk = tint(wall, -0.05), lt = tint(wall, 0.04), n = max(1, Math.round(w / 0.9)), white = mix(PAL.white, wall, 0.25);
  if (style === 'stripes') for (let x = -w / 2 + 0.25; x < w / 2; x += 0.5) g.add(box(0.2, h, 0.012, lt, x, 0, 0));
  if (style === 'twotone') g.add(box(w, 1.05, 0.014, mix(wall, S.a, 0.38), 0, 0, 0), box(w, 0.06, 0.04, white, 0, 1.05, 0));
  if (style === 'boards') { g.add(box(w, 1.15, 0.014, white, 0, 0, 0), box(w, 0.06, 0.07, white, 0, 1.15, 0)); for (let x = -w / 2 + 0.2; x < w / 2; x += 0.2) g.add(box(0.018, 1.15, 0.02, tint(white, -0.07), x, 0, 0)); }
  if (style === 'dots' && full) for (let r = 0; r < 5; r++) for (let x = -w / 2 + 0.35 + (r % 2) * 0.35; x < w / 2 - 0.1; x += 0.7) g.add(rot(box(0.1, 0.1, 0.012, dk, x, 0.4 + r * 0.55, 0), 0, 0, PI / 4));
  if (style === 'wainscot') { const c = tint(S.wood, 0.02); g.add(box(w, 1.35, 0.014, c, 0, 0, 0), box(w, 0.05, 0.13, tint(c, 0.04), 0, 1.35, 0.03)); for (let x = -w / 2 + 0.45; x < w / 2; x += 0.9) g.add(box(0.07, 1.35, 0.03, tint(c, -0.05), x, 0, 0)); }
  if (style === 'accent') { if (full) g.add(box(w, h, 0.01, mix(wall, S.a, 0.45), 0, 0, 0)); }
  if (style === 'slats') { if (full) for (let x = -w / 2 + 0.08; x < w / 2; x += 0.17) g.add(box(0.1, h, 0.014, tint(S.wood, 0.06), x, 0, 0)); }
  if (style === 'shiplap') { const c = mix(PAL.white, wall, 0.35); g.add(box(w, h, 0.01, c, 0, 0, 0)); for (let y = 0.24; y < h; y += 0.26) g.add(box(w, 0.018, 0.013, tint(c, -0.12), 0, y, 0)); }
  if (style === 'concrete') { const c = mix(0xa39e95, wall, 0.3); g.add(box(w, h, 0.01, c, 0, 0, 0)); for (let y = 1.02; y < h; y += 1.02) g.add(box(w, 0.015, 0.013, tint(c, -0.08), 0, y, 0)); for (let i = 1; i < w / 1.6; i++) { const x = -w / 2 + i * 1.6; g.add(box(0.015, h, 0.013, tint(c, -0.08), x, 0, 0)); if (full) for (const y of [0.25, 1.3, 2.3]) g.add(box(0.04, 0.04, 0.016, tint(c, -0.14), x - 0.2, y, 0)); } }
  if (style === 'logs') { const c = mix(0xa8774c, wall, 0.15); for (let y = 0, i = 0; y < h - 0.05; y += 0.31, i++) g.add(box(w, 0.265, 0.014, tint(c, (i % 3 - 1) * 0.022), 0, y, 0), box(w, 0.046, 0.011, tint(c, -0.17), 0, y + 0.264, 0)); }
  if (style === 'brick') { const c = mix(0xb0604a, wall, 0.22), r = S.sub(77); g.add(box(w, h, 0.01, full ? c : mix(c, wall, 0.75), 0, 0, 0)); if (full) for (let i = 0; i < 90; i++) { const row = (r() * 19) | 0; g.add(box(0.36, 0.12, 0.013, tint(c, range(r, -0.07, 0.06)), min(w / 2 - 0.2, max(-w / 2 + 0.2, (((r() * w / 0.4) | 0) + (row % 2) / 2) * 0.4 - w / 2)), 0.05 + row * 0.16, 0)); } }
  if (style === 'panels') { g.add(box(w, 1, 0.016, dk, 0, 0, 0), box(w, 0.06, 0.05, lt, 0, 1, 0)); for (let i = 0; i < n; i++) g.add(box(w / n - 0.22, 0.6, 0.035, tint(wall, -0.015), -w / 2 + (i + 0.5) * w / n, 0.23, 0)); }
  return g;
}

/** The room itself: floor boards, wallpaper, and the marks that money (or its absence) leaves on a wall. */
export function shell(S, { w = 10, d = 6, h = 3.1, floor = S.arch?.floor || 'planks', wall = S.ctx.wall, floorColor = S.ctx.floor, paper = S.paper, right = true, left = true } = {}) {
  const { tier } = S, rng = S.home ? S.sub(1) : S.rng; S.h = h;
  wall = tier === 0 ? mix(wall, 0xb8a585, 0.38) : tier === 2 ? tint(wall, -0.03, 0.05) : wall;
  floorColor = tier === 0 ? mix(floorColor, 0x9a8a74, 0.4) : tier === 2 ? tint(mix(floorColor, S.wood, 0.5), -0.03) : floorColor;
  if (tier === 0 && paper === 'panels') paper = 'stripes';
  floorColor = mix(floorColor, 0x8d8272, 0.24);
  S.w = w; S.d = d; S.L = -w / 2; S.R = w / 2; S.B = -d / 2; S.wall = wall; S.floor = floorColor;
  S.raw(P.room({ w, d, h, wall, floor: floorColor, left: S.s > 0 ? left : right, right: S.s > 0 ? right : left, trim: tier === 0 ? mix(PAL.white, wall, 0.5) : PAL.white }));
  if (floor === 'planks' || floor === 'wide') {
    const n = Math.round(w / (floor === 'wide' ? 0.68 : 0.42)), pw = w / n;
    for (let i = 0; i < n; i++) for (let z = -d / 2, k = 0; z < d / 2 - 0.05 && k < 5; k++) {
      const l = min(range(rng, 1.3, 3.2), d / 2 - z), o = range(rng, -0.035, 0.03) - (tier === 0 && rng() < 0.12 ? 0.09 : 0);
      S.raw(slab(pw - 0.018, l - 0.018, tint(floorColor, o), -w / 2 + (i + 0.5) * pw, 0.014, z + l / 2)); z += l;
    }
  } else if (floor === 'tiles') {
    const n = Math.round(w / 0.6), m = Math.round(d / 0.6), other = mix(floorColor, tier === 2 ? 0x3a3f47 : S.a, tier === 2 ? 0.75 : 0.28);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if ((i + j) % 2) S.raw(slab(w / n - 0.01, d / m - 0.01, tier === 0 && rng() < 0.08 ? tint(other, -0.1) : other, -w / 2 + (i + 0.5) * w / n, 0.012, -d / 2 + (j + 0.5) * d / m));
  } else if (floor === 'concrete') {
    const c = mix(floorColor, 0xa39d93, 0.65); S.raw(slab(w, d, c, 0, 0.01, 0)); for (let i = 1; i < 4; i++) S.raw(slab(0.02, d, tint(c, -0.08), -w / 2 + i * w / 4, 0.014, 0)); S.raw(slab(w, 0.02, tint(c, -0.08), 0, 0.014, 0.2));
    for (let i = 0; i < 6; i++) S.raw(slab(range(rng, 0.5, 1.6), range(rng, 0.4, 1), tint(c, range(rng, -0.025, 0.025)), range(rng, -w / 2 + 1, w / 2 - 1), 0.012, range(rng, -d / 2 + 0.7, d / 2 - 0.7)));
  } else if (floor === 'carpet') S.raw(slab(w - 0.12, d - 0.12, mix(floorColor, S.b, 0.35), 0, 0.02, 0));
  S.raw(at(wallpaper(S, w, h, wall, paper), 0, 0, -d / 2 + 0.006));
  if (left) S.put(wallpaper(S, d, h, tint(wall, -0.03), paper, false), S.L + 0.006, 0, 0, HALF);
  if (right) S.put(wallpaper(S, d, h, tint(wall, -0.03), paper, false), S.R - 0.006, 0, 0, -HALF);
  if (S.home) ceiling(S, h); else if (tier === 2) S.raw(box(w, 0.14, 0.1, PAL.white, 0, h - 0.14, -d / 2 + 0.05), box(w, 0.05, 0.14, PAL.white, 0, h - 0.05, -d / 2 + 0.07));
  if (tier === 0) { // damp patches, a crack, a corner of exposed brick
    for (let i = 0; i < 3; i++) S.raw(rot(box(range(rng, 0.4, 1), range(rng, 0.3, 0.8), 0.01, tint(wall, -0.05), range(rng, -w / 2 + 0.8, w / 2 - 0.8), range(rng, 1.4, 2.2), -d / 2 + 0.012), 0, 0, range(rng, -0.1, 0.1)));
    const cx = range(rng, -w / 4, w / 4); let p = [cx, h, -d / 2 + 0.02];
    for (let i = 0; i < 4; i++) { const q = [p[0] + range(rng, -0.25, 0.25), p[1] - 0.2, p[2]]; S.raw(beam(p, q, 0.025, tint(wall, -0.2))); p = q; }
    for (let r = 0; r < 4; r++) for (let i = 0; i < 4 - r; i++) S.put(box(0.24, 0.1, 0.03, r + i & 1 ? PAL.brick : PAL.clay, 0, 0, 0), S.R - 0.2 - i * 0.26 - (r % 2) * 0.12, h - 0.14 - r * 0.12, S.B + 0.01);
  }
  return S;
}

/** What is left of the ceiling in a cutaway: beams, ducts, cornices. */
function ceiling(S, h) {
  const { w, d, B, raw } = S, k = S.arch.ceil, wd = tint(mix(S.wood, PAL.bark, 0.4), -0.02);
  if (k === 'beams') { const n = 4; for (let i = 0; i < n; i++) raw(box(0.17, 0.2, d * 0.5, wd, -w / 2 + (i + 0.5) * w / n, h - 0.2, B + d * 0.25)); raw(box(w, 0.18, 0.16, wd, 0, h - 0.2, B + 0.1)); }
  if (k === 'ducts') { raw(roll(0.17, w * 0.96, 0x9aa3a8, 0, h - 0.24, B + 0.62, 8)); for (let i = 0; i < 5; i++) raw(roll(0.18, 0.05, 0x7f888d, -w * 0.4 + i * w * 0.2, h - 0.24, B + 0.62, 8)); raw(cyl(0.12, 0.17, 0.16, 0x7f888d, S.s * w * 0.22, h - 0.5, B + 0.62, 8), roll(0.025, w, PAL.rust, 0, h - 0.12, B + 0.12, 5)); }
  if (k === 'cornice') raw(box(w, 0.14, 0.1, PAL.white, 0, h - 0.14, B + 0.05), box(w, 0.05, 0.17, PAL.white, 0, h - 0.05, B + 0.08), box(w, 0.04, 0.05, PAL.white, 0, h - 0.24, B + 0.025));
  if (k === 'rail') raw(box(w, 0.07, 0.05, S.wood, 0, h - 0.6, B + 0.025), box(w, 0.1, 0.08, S.wood, 0, h - 0.1, B + 0.04));
  if (k === 'strip') raw(box(w, 0.1, 0.16, PAL.white, 0, h - 0.1, B + 0.08), box(w * 0.94, 0.02, 0.04, PAL.glow, 0, h - 0.125, B + 0.1, { glow: S.lit ? 1.2 : 0.3 }));
  if (k === 'pipe') raw(roll(0.035, w, tint(S.wall, 0.05), 0, h - 0.16, B + 0.08, 6), cyl(0.035, 0.035, h - 0.16, tint(S.wall, 0.05), S.s * (w / 2 - 0.09), 0, B + 0.08, 6));
}

/** Rain, snow, leaves or petals passing a pane, in one draw call. */
function falling(S, w, h, kind) {
  const r = S.sub(91), g = group(), n = kind === 'rain' ? 26 : kind === 'snow' ? 24 : 7, sky = S.ctx.skyColor, y0 = [], hh = [];
  for (let i = 0; i < n; i++) {
    const x = range(r, -0.45, 0.45) * w, l = kind === 'rain' ? range(r, 0.08, 0.17) : kind === 'snow' ? 0.028 : 0.04, y = r() * (h - l); y0.push(y); hh.push(h - l);
    g.add(kind === 'rain' ? box(0.012, l, 0.005, mix(sky, 0xffffff, 0.5), x, y, 0, { glow: 0.6 }) : kind === 'snow' ? box(l, l, 0.005, 0xffffff, x, y, 0, { glow: 0.7 }) : box(0.06, l, 0.005, kind === 'leaf' ? pick(r, [PAL.honey, PAL.clay, PAL.mustard]) : 0xf0c4c8, x, y, 0, { glow: 0.5 }));
  }
  fuseGlow(g, 0.2); const at0 = g.children[0].geometry.attributes.position, base = at0.array.slice(), per = at0.count / n, v = kind === 'rain' ? 1.9 : kind === 'snow' ? 0.22 : 0.15;
  S.anim.push(t => { for (let i = 0; i < n; i++) { const y = (((y0[i] - t * v * (0.8 + (i % 5) * 0.1)) % hh[i]) + hh[i]) % hh[i] - y0[i], x = kind === 'rain' ? 0 : sin(t * 0.8 + i) * 0.03 * w; for (let k = i * per * 3; k < (i + 1) * per * 3; k += 3) { at0.array[k] = base[k] + x; at0.array[k + 1] = base[k + 1] + y; } } at0.needsUpdate = true; });
  return live(g);
}

/** Window with a world behind it: hills or a skyline, weather, snow on the sill. Origin: sill bottom, on the wall face. */
export function win(S, { w = 1.5, h = 1.35, curtain = null, view = null, open = S.season === 2 && !S.lit, sill = null, kind = S.arch?.win || 'sash' } = {}) {
  const { ctx, night } = S, rng = fork(S), wt = ctx.weather, sky = ['rain', 'fog', 'snow'].includes(wt) ? mix(ctx.skyColor, night ? 0x39415a : 0xb9c0c0, 0.55) : ctx.skyColor, big = kind === 'steel' || kind === 'bare';
  view ??= S.home ? (S.flat ? (S.region === 'coast' && S.tier === 2 ? 'sea' : 'city') : { city: 'garden', coast: 'sea', mountains: 'peaks', plains: 'fields', hills: 'hills' }[S.region] || 'hills') : S.st.housing === 2 || S.st.housing === 1 ? 'city' : 'hills';
  if (S.home && big) { w *= 1.1; h *= 1.06; }
  const frame = kind === 'steel' ? 0x3d4043 : S.home && ['log', 'frame'].includes(S.arch.couch) ? tint(S.wood, 0.02) : kind === 'bare' ? 0x5a5650 : S.tier === 0 ? 0xd8ccb4 : PAL.white, G = { glow: night ? 0.55 : 0.6 }, dim = c => mix(c, sky, night ? 0.72 : 0.3);
  const g = group(box(w + 0.2, h + 0.2, 0.05, frame, 0, -0.1, 0.02), box(w, h, 0.03, sky, 0, 0, 0.04, G)), ph = S.phase || { bare: +(S.season === 0), autumn: +(S.season === 3), blossom: 0 }, snow = S.snow > 0.15;
  const land = snow ? PAL.snow : ph.autumn > 0.5 ? PAL.honey : S.season === 0 ? 0x9c9a78 : PAL.moss, leaf = ph.bare > 0.6 ? mix(PAL.bark, PAL.stone, 0.35) : ph.autumn > 0.4 ? pick(rng, [PAL.clay, PAL.mustard, PAL.honey]) : ph.blossom > 0.5 ? 0xe9b7bd : PAL.leaf;
  const hill = (a, b, c, x, z) => g.add(tri(w * a, h * b, 0.006, dim(c), w * x, 0, z, G)), tree = (x, y, k) => g.add(box(0.03 * k, 0.16 * k, 0.006, dim(PAL.bark), x, y, 0.066, G), coin(0.12 * k, 0.008, dim(leaf), x, y + 0.24 * k, 0.066, 7, G), coin(0.08 * k, 0.008, dim(tint(leaf, 0.05)), x + 0.08 * k, y + 0.3 * k, 0.068, 7, G));
  if (kind === 'tall') { const f = coin(w / 2 + 0.09, 0.05, frame, 0, h + 0.04, -0.012, 14), p = coin(w / 2, 0.052, sky, 0, h + 0.04, 0, 14, G); f.scale.z *= 0.36; p.scale.z *= 0.3; g.add(f, p); }
  if (view === 'city') for (let x = -w / 2, i = 0; x < w / 2 - 0.05; i++) {
    const bw = min(range(rng, 0.18, 0.34), w / 2 - x), bh = h * range(rng, 0.25, 0.68); g.add(box(bw, bh, 0.012, dim(pick(rng, [PAL.clay, PAL.sand, PAL.denim, PAL.stone])), x + bw / 2, 0, 0.055, G)); if (S.home && snow) g.add(box(bw, 0.025, 0.013, PAL.snow, x + bw / 2, bh, 0.055, G));
    for (let y = 0.08; y < bh - 0.08; y += 0.13) for (let k = 0.05; k < bw - 0.04; k += 0.09) { const on = rng() < (S.lit ? 0.4 : 0.15); if (on) g.add(box(0.04, 0.06, 0.008, S.lit ? PAL.glow : dim(PAL.white), x + k + 0.02, y, 0.063, { glow: S.lit ? 1 : 0.4 })); } x += bw;
  } else if (view === 'sea') { const sea = dim(PAL.water), x = range(rng, -0.25, 0.25) * w; g.add(box(w, h * 0.34, 0.008, sea, 0, 0, 0.056, G), box(w, h * 0.09, 0.008, dim(PAL.sand), 0, 0, 0.062, G), tri(0.13, 0.2, 0.006, dim(PAL.white), x, h * 0.35, 0.062, G), box(0.16, 0.03, 0.008, dim(S.a), x, h * 0.32, 0.063, G)); for (let i = 0; i < 4; i++) g.add(box(w * 0.18, 0.012, 0.006, dim(tint(PAL.water, 0.15)), range(rng, -0.38, 0.38) * w, h * (0.13 + i * 0.045), 0.062, G)); }
  else if (view === 'peaks') { hill(0.75, 0.72, 0x7f8a94, -0.12, 0.05); hill(0.6, 0.56, 0x929a9f, 0.2, 0.053); g.add(tri(w * 0.2, h * 0.19, 0.006, dim(PAL.snow), -w * 0.12, h * 0.53, 0.055, G), tri(w * 0.15, h * 0.14, 0.006, dim(PAL.snow), w * 0.2, h * 0.42, 0.058, G), box(w, h * 0.13, 0.008, dim(land), 0, 0, 0.062, G)); for (let i = 0; i < 5; i++) g.add(tri(0.17, 0.36, 0.008, dim(snow ? mix(PAL.pine, PAL.snow, 0.35) : PAL.pine), (i - 2) * w * 0.2 + range(rng, -0.05, 0.05), 0.05, 0.066, G)); }
  else if (view === 'fields') { for (let i = 0; i < 4; i++) g.add(box(w, h * 0.09, 0.006, dim(snow ? tint(PAL.snow, -i * 0.02) : [PAL.moss, PAL.butter, PAL.sage, land][i]), 0, h * (0.27 - i * 0.09), 0.054 + i * 0.002, G)); g.add(box(0.13, 0.12, 0.008, dim(PAL.brick), w * 0.22, h * 0.34, 0.06, G), tri(0.18, 0.09, 0.008, dim(PAL.char), w * 0.22, h * 0.34 + 0.12, 0.06, G)); tree(-w * 0.24, h * 0.3, 0.8); }
  else if (view === 'garden') { g.add(box(w, h * 0.16, 0.008, dim(land), 0, 0, 0.056, G)); for (let x = -w / 2 + 0.06; x < w / 2; x += 0.13) g.add(box(0.1, h * 0.28, 0.006, dim(PAL.white), x, h * 0.06, 0.06, G)); g.add(box(w * 0.42, h * 0.3, 0.005, dim(PAL.peach), w * 0.24, h * 0.18, 0.054, G), tri(w * 0.5, h * 0.2, 0.006, dim(snow ? PAL.snow : PAL.brick), w * 0.24, h * 0.48, 0.054, G)); tree(-w * 0.24, h * 0.2, 1.2); }
  else {
    hill(0.7, 0.4, tint(land, 0.05), -0.15, 0.056); hill(0.5, 0.3, land, 0.25, 0.06); g.add(box(w, h * 0.12, 0.008, dim(tint(land, -0.04)), 0, 0, 0.064, G));
    const tx = range(rng, -0.3, 0.3) * w; for (let i = 0; i < 3; i++) g.add(tri(0.34 - i * 0.07, 0.3, 0.008, dim(snow ? mix(PAL.pine, PAL.snow, 0.4) : PAL.pine), tx, 0.08 + i * 0.15, 0.066, G)); if (S.home) tree(-tx || 0.3, h * 0.12, 1);
  }
  if (wt === 'clear') g.add(coin(0.09, 0.008, night ? 0xf4efdc : 0xfff0c0, w * 0.28, h * 0.78, 0.058, 10, { glow: night ? 1 : 0.8 }));
  if (night && wt === 'clear') for (let i = 0; i < 6; i++) g.add(box(0.018, 0.018, 0.008, 0xffffff, range(rng, -0.45, 0.45) * w, h * range(rng, 0.6, 0.95), 0.056, { glow: 1 }));
  if (S.home) { // the weather moves; only the first pane of a set gets it, the others hold still
    const k = wt === 'rain' || wt === 'snow' ? wt : ph.autumn > 0.45 ? 'leaf' : ph.blossom > 0.55 ? 'petal' : null;
    if (k && (S.panes = (S.panes || 0) + 1) < 3) g.add(at(falling(S, w, h, k), 0, 0, 0.074));
    if (wt === 'rain' && !S.wet) S.wet = true;
    if (ctx.storm) { const p = live(new THREE.Mesh(box(1, 1, 1, PAL.white).geometry, flash(S))); p.position.set(0, 0, 0.078); p.scale.set(w, h, 0.004); g.add(p); }
  } else {
    if (wt === 'rain') for (let i = 0; i < 16; i++) g.add(rot(box(0.012, range(rng, 0.08, 0.2), 0.006, mix(sky, 0xffffff, 0.45), range(rng, -0.45, 0.45) * w, h * range(rng, 0.05, 0.8), 0.07, G), 0, 0, 0.18));
    if (wt === 'snow') for (let i = 0; i < 18; i++) g.add(box(0.028, 0.028, 0.006, 0xffffff, range(rng, -0.47, 0.47) * w, h * range(rng, 0.05, 0.95), 0.07, { glow: 0.7 }));
  }
  if (snow) { const d = S.home ? 0.5 + S.snow * 0.7 : 1; g.add(box(w, 0.05 * d, 0.02, PAL.snow, 0, 0, 0.082), box(w * 0.3, 0.09 * d, 0.018, PAL.snow, -w * 0.33, 0, 0.082)); }
  if (big) { // steel grid or one big pane; a roller blind instead of curtains
    const nx = kind === 'steel' ? max(2, Math.round(w / 0.45)) : w > 1.9 ? 2 : 1, ny = kind === 'steel' ? max(2, Math.round(h / 0.45)) : 1, t = kind === 'steel' ? 0.03 : 0.045;
    for (let i = 1; i < nx; i++) g.add(box(t, h, 0.04, frame, -w / 2 + i * w / nx, 0, 0.09)); for (let i = 1; i < ny; i++) g.add(box(w, t, 0.04, frame, 0, i * h / ny, 0.09));
    if (curtain != null && kind === 'bare') g.add(box(w + 0.1, 0.09, 0.1, PAL.white, 0, h - 0.02, 0.13), box(w + 0.02, h * (night ? 0.5 : 0.2), 0.015, mix(curtain, PAL.white, 0.35), 0, h - h * (night ? 0.5 : 0.2), 0.12)), curtain = null;
  } else {
    const sash = () => group(box(w / 2, 0.05, 0.04, frame, w / 4, 0, 0), box(w / 2, 0.05, 0.04, frame, w / 4, h - 0.05, 0), box(0.05, h, 0.04, frame, 0.025, 0, 0), box(0.05, h, 0.04, frame, w / 2 - 0.025, 0, 0), box(w / 2, 0.035, 0.03, frame, w / 4, h / 2, 0), kind === 'grid' && [box(0.03, h, 0.03, frame, w / 4, 0, 0), box(w / 2, 0.03, 0.03, frame, w / 4, h * 0.25, 0), box(w / 2, 0.03, 0.03, frame, w / 4, h * 0.75, 0)]);
    g.add(at(sash(), -w / 2, 0, 0.09, open ? -1.1 : 0), at(sash(), w / 2, 0, 0.09, open ? PI + 1.1 : PI));
  }
  g.add(box(w + 0.34, 0.06, 0.24, frame, 0, -0.14, 0.12));
  if (curtain != null) {
    const n = 3, fw = 0.13, dk = tint(curtain, -0.05), shut = S.home && /depress|sick|sleep_day/.test(S.scene), m = shut ? Math.ceil((w / 2 + 0.3) / fw) : n;
    g.add(roll(0.022, w + 0.95, S.metal, 0, h + 0.26, 0.31, 6));
    for (const s of [-1, 1]) for (let i = 0; i < m; i++) g.add(box(fw, h + 0.62, 0.08 + (i % 2) * 0.05, i % 2 ? dk : curtain, s * (w / 2 + 0.36 - i * fw), -0.36, 0.31));
  }
  for (const [i, o] of [sill].flat().entries()) if (o) g.add(at(o, -w * 0.28 + i * 0.42, -0.08, 0.15));
  if (S.home && S.holiday === 'xmas' && kind !== 'steel') g.add(coin(0.17, 0.05, PAL.pine, 0, h * 0.62, 0.13, 9), coin(0.09, 0.06, sky, 0, h * 0.62, 0.13, 8, G), box(0.12, 0.07, 0.03, PAL.wine, 0, h * 0.62 - 0.2, 0.16));
  if (S.home && S.holiday === 'halloween') g.add(rot(tri(0.2, 0.09, 0.01, PAL.ink, -0.1, h * 0.7, 0.12), 0, 0, 0.3), rot(tri(0.2, 0.09, 0.01, PAL.ink, 0.1, h * 0.7, 0.12), 0, 0, -0.3));
  return g;
}

/* ───────────────────────────── 3. Furniture and clutter ───────────────────────────── */

const legs = (w, d, h, t, c) => [-1, 1].flatMap(x => [-1, 1].map(z => box(t, h, t, c, x * (w / 2 - t / 2), 0, z * (d / 2 - t / 2))));
const handle = (S, x, y, z, w = 0.14, h = 0.025) => box(w, h, 0.03, S.metal, x, y, z);

export function drawing(rng, { w = 0.26, h = 0.2, sky = false } = {}) { // a child's picture
  const k = (rng() * 3) | 0, c = pick(rng, [PAL.coral, PAL.teal, PAL.mustard, PAL.lilac]);
  return rot(group(box(w, h, 0.01, PAL.white), box(w, h * 0.2, 0.012, PAL.leaf, 0, 0, 0.001), coin(h * 0.12, 0.012, PAL.butter, w * 0.3, h * 0.76, 0, 6),
    k === 0 && [box(w * 0.3, h * 0.3, 0.014, c, -w * 0.1, h * 0.18, 0.001), tri(w * 0.4, h * 0.2, 0.014, PAL.brick, -w * 0.1, h * 0.48, 0.001)],
    k === 1 && [-0.2, 0, 0.18].flatMap((x, i) => [box(0.03, h * (0.36 - i * 0.07), 0.014, [c, PAL.denim, PAL.coral][i], x * w, h * 0.16, 0.001), coin(0.024, 0.014, PAL.peach, x * w, h * (0.58 - i * 0.07), 0.001, 6)]),
    k === 2 && [box(0.012, h * 0.4, 0.014, PAL.moss, -w * 0.12, h * 0.15, 0.001), coin(0.045, 0.014, c, -w * 0.12, h * 0.62, 0.001, 6)]), 0, 0, range(rng, -0.1, 0.1));
}
export function photo(rng, { w = 0.3, h = 0.36, n = 2, frame = PAL.walnut } = {}) { // framed portrait
  const g = group(box(w, h, 0.035, frame), box(w - 0.06, h - 0.06, 0.012, pick(rng, [PAL.cream, PAL.sky, PAL.mint, PAL.peach]), 0, 0.03, 0.016));
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.085, y = 0.03 + (i % 2) * -0.0; add(g, box(0.075, h * 0.32, 0.012, pick(rng, [PAL.coral, PAL.denim, PAL.pine, PAL.wine]), x, y, 0.022), coin(0.032, 0.012, pick(rng, [0xe8b48c, 0xc98f63, 0x8a5a3c]), x, h * 0.32 + 0.06, 0.022, 7)); }
  return g;
}
export function gallery(S, { n = 5, w = 2, h = 1.1 } = {}) { // wall of frames
  const g = group(), rng = fork(S); let x = -w / 2, row = 0;
  for (let i = 0; i < n; i++) {
    const fw = range(rng, 0.26, 0.5), fh = range(rng, 0.28, 0.48); if (x + fw > w / 2 + 0.1) { x = -w / 2 + range(rng, 0, 0.2); row++; }
    const kid = S.home && S.little && i % 3 === 2, f = kid ? group(box(fw, fh, 0.03, PAL.white), at(drawing(rng, { w: fw * 0.8, h: fh * 0.6 }), 0, fh * 0.2, 0.02)) : rng() < 0.55 ? photo(rng, { w: fw, h: fh, n: 1 + ((rng() * 3) | 0), frame: S.tier === 2 ? PAL.mustard : S.wood }) : P.painting({ w: fw, h: fh, frame: S.wood, a: pick(rng, [PAL.sky, PAL.peach, PAL.butter, PAL.lilac]), b: pick(rng, [PAL.moss, PAL.teal, PAL.clay]) });
    add(g, rot(at(f, x + fw / 2, h * 0.52 * (1 - row) + range(rng, 0, 0.06), 0), 0, 0, S.tier === 0 ? range(rng, -0.08, 0.08) : 0)); x += fw + 0.13;
  }
  return g;
}
export function flowers(rng, { pot = PAL.cream, n = 5, h = 0.3 } = {}) {
  const g = group(cyl(0.05, 0.065, 0.16, pot, 0, 0, 0, 7)), c = pick(rng, [PAL.coral, PAL.butter, PAL.rose, PAL.lilac, PAL.white]);
  for (let i = 0; i < n; i++) { const a = i * 2.4, r = 0.04 + 0.025 * i, y = 0.15 + h * range(rng, 0.55, 1); add(g, beam([0, 0.14, 0], [cos(a) * r, y, sin(a) * r], 0.012, PAL.leaf), ball(0.042, c, cos(a) * r, y, sin(a) * r, 0)); }
  return g;
}
export const candle = (S, h = 0.18) => group(cyl(0.045, 0.05, 0.03, S.metal, 0, 0, 0, 7), cyl(0.02, 0.02, h, PAL.cream, 0, 0.02, 0, 6), cone(0.016, 0.05, PAL.glow, 0, 0.02 + h, 0, 5, { glow: S.lit ? 1.3 : 0.2 }));
export const plate = (food = PAL.clay, c = PAL.white) => group(cyl(0.13, 0.09, 0.025, c, 0, 0, 0, 10), food != null && [cyl(0.07, 0.08, 0.035, food, 0.01, 0.02, 0, 6), box(0.06, 0.03, 0.05, PAL.leaf, -0.05, 0.02, 0.03)]);
export const bottle = (c = PAL.pine, h = 0.28) => group(cyl(0.035, 0.04, h * 0.62, c, 0, 0, 0, 7), cyl(0.014, 0.018, h * 0.4, c, 0, h * 0.6, 0, 6));
export const jar = (c = PAL.honey, h = 0.16) => group(cyl(0.05, 0.05, h, c, 0, 0, 0, 7), cyl(0.045, 0.045, 0.03, PAL.walnut, 0, h, 0, 7));
export function fruitBowl(rng) { return group(cyl(0.17, 0.09, 0.09, PAL.teal, 0, 0, 0, 9), ...[0, 1, 2, 3, 4].map(i => ball(0.062, pick(rng, [PAL.coral, PAL.mustard, PAL.moss, 0xe08a3c]), cos(i * 1.5) * 0.075, 0.1 + (i === 4 ? 0.06 : 0), sin(i * 1.5) * 0.075, 0))); }
export const book = (c = PAL.coral, open = false) => open ? group(rot(box(0.16, 0.015, 0.22, PAL.white, -0.08, 0.02, 0), 0, 0, -0.12), rot(box(0.16, 0.015, 0.22, PAL.white, 0.08, 0.02, 0), 0, 0, 0.12), box(0.34, 0.01, 0.24, c)) : box(0.17, 0.035, 0.23, c);
export const papers = (rng, n = 4) => group(...Array.from({ length: n }, (_, i) => at(box(0.21, 0.006, 0.29, i % 3 === 2 ? PAL.butter : PAL.white), range(rng, -0.16, 0.16), i * 0.007, range(rng, -0.1, 0.1), range(rng, -0.6, 0.6))));
export const shoes = (c = PAL.rust, big = 1) => at(group(...[-0.09, 0.1].flatMap((x, i) => [rot(box(0.1, 0.07, 0.26, c, x, 0, i * 0.05), 0, i * 0.35 - 0.1), box(0.1, 0.12, 0.1, c, x, 0, -0.08 + i * 0.05), box(0.11, 0.025, 0.28, PAL.white, x, 0, i * 0.05)])), 0, 0, 0, 0, big);
export const ringRug = (r, a, b) => group(disc(r, a, 0, 0.022, 0, 18), disc(r * 0.78, b, 0, 0.028, 0, 18), disc(r * 0.55, a, 0, 0.034, 0, 18), disc(r * 0.3, b, 0, 0.04, 0, 14));
export function patternRug(S, { w = 3, d = 2 } = {}) {
  const k = (S.rng() * 3) | 0, g = group(slab(w, d, S.c, 0, 0.022, 0), slab(w - 0.22, d - 0.22, S.a, 0, 0.028, 0));
  if (k === 0) { for (let i = 0; i < 5; i++) add(g, slab(0.12, d - 0.22, i % 2 ? S.b : S.c, -w / 2 + (i + 1) * w / 6, 0.034, 0)); }
  if (k === 1) { for (let i = -1; i <= 1; i++) add(g, rot(slab(0.62, 0.62, S.c, i * w * 0.27, 0.034, 0), 0, PI / 4), rot(slab(0.36, 0.36, S.b, i * w * 0.27, 0.04, 0), 0, PI / 4)); }
  if (k === 2) add(g, slab(w - 0.6, d - 0.6, S.c, 0, 0.034, 0), slab(w - 0.76, d - 0.76, S.a, 0, 0.04, 0));
  for (let z = -d / 2 + 0.06; z < d / 2; z += 0.14) for (const x of [-1, 1]) add(g, slab(0.1, 0.03, S.c, x * (w / 2 + 0.04), 0.02, z)); // fringe
  return g;
}

/** Hanging lamp; origin at the bulb. */
export function pendant(S, { y = 2, style = S.home ? S.fam('lamp') : S.tier, color = S.c, top = 3.1, r = 0.26 } = {}) {
  const g = { glow: S.lit ? 1.15 : 0.12 }, wire = box(0.02, top - y, 0.02, PAL.char, 0, 0, 0);
  if (style === 'globe') return group(wire, cyl(0.05, 0.05, 0.05, S.metal, 0, 0.05, 0, 7), ball(r * 0.72, S.lit ? PAL.glow : PAL.white, 0, -0.1, 0, 1, { glow: S.lit ? 1.1 : 0.25 }));
  if (style === 'paper') return group(wire, ball(r * 1.15, PAL.cream, 0, -0.1, 0, 2, { glow: S.lit ? 1 : 0.15 }), ...[-0.12, 0, 0.12].map(k => cyl(r * 1.13 * cos(k * 3), r * 1.13 * cos(k * 3), 0.012, 0xb9a98a, 0, -0.1 + k * 1.2, 0, 12)));
  if (style === 'cage') return group(wire, cyl(0.05, 0.07, 0.1, PAL.char, 0, 0, 0, 7), ball(0.07, PAL.glow, 0, -0.07, 0, 1, g), ...[0, 1, 2, 3, 4].map(i => beam([cos(i * 1.257) * 0.06, 0.02, sin(i * 1.257) * 0.06], [cos(i * 1.257) * r * 0.75, -0.2, sin(i * 1.257) * r * 0.75], 0.014, PAL.char)), cyl(r * 0.76, r * 0.76, 0.016, PAL.char, 0, -0.21, 0, 9));
  if (style === 'lantern') return group(wire, box(0.24, 0.03, 0.24, PAL.char, 0, 0.02, 0), box(0.14, 0.24, 0.14, PAL.glow, 0, -0.24, 0, g), ...[-1, 1].flatMap(x => [-1, 1].map(z => box(0.02, 0.28, 0.02, PAL.char, x * 0.1, -0.26, z * 0.1))), box(0.24, 0.02, 0.24, PAL.char, 0, -0.27, 0));
  if (style === 0 || style === 'bulb') return group(wire, cyl(0.03, 0.03, 0.08, PAL.char, 0, -0.02, 0, 6), ball(0.065, PAL.glow, 0, -0.06, 0, 1, g));
  if (style === 1 || style === 'shade') return group(wire, cyl(0.07, r, 0.24, color, 0, -0.02, 0, 10), cyl(r * 0.8, r * 0.8, 0.02, PAL.glow, 0, -0.03, 0, 10, g));
  return group(wire, roll(0.02, 1.3, PAL.mustard, 0, 0, 0, 6), ...[-0.6, -0.3, 0, 0.3, 0.6].map(x => group(cyl(0.012, 0.012, 0.14, PAL.mustard, x, -0.14, 0, 5), ball(0.075, PAL.glow, x, -0.2, 0, 1, g))));
}
export function tableLamp(S, { h = 0.42, shade = S.c, base = S.b } = {}) {
  return group(cyl(0.05, 0.09, h * 0.55, base, 0, 0, 0, 8), cyl(0.012, 0.012, h * 0.2, PAL.char, 0, h * 0.5, 0, 5), cyl(0.09, 0.15, h * 0.45, S.lit ? mix(shade, PAL.glow, 0.55) : shade, 0, h * 0.62, 0, 9, { glow: S.lit ? 0.95 : 0.03 }));
}
export function wallClock(S, r = 0.2) {
  const h = (S.ctx.hour ?? 10) % 24, hand = (a, l, t) => { const b = box(t, l, 0.012, PAL.ink, 0, 0, 0.055); b.rotation.z = -a; return b; };
  return group(coin(r, 0.04, S.a, 0, 0, 0, 14), coin(r * 0.84, 0.045, PAL.white, 0, 0, 0, 14), hand((h % 12) / 12 * 2 * PI, r * 0.45, 0.022), hand((h % 1) * 2 * PI, r * 0.68, 0.014));
}
export function cushion(c, s = 0.4) { const g = box(s, s, 0.14, c, 0, 0, 0); return group(rot(g, -0.28), box(s * 0.5, s * 0.5, 0.15, tint(c, 0.07), 0, s * 0.25, -0.02).rotateX(-0.28)); }

export function couch(S, { w = 2.3, color = S.b, kind = S.home ? S.fam('couch') : S.tier === 2 ? 'buttoned' : 'basic' } = {}) {
  const { tier } = S; if (kind === 'leather') color = mix(0x7d4d31, color, 0.12); if (kind === 'low') color = mix(color, 0xb9b2a6, 0.35);
  const k = tint(color, 0.05), dk = tint(color, -0.05), g = group(), ends = f => { for (const s of [-1, 1]) add(g, f(s)); };
  if (kind === 'buttoned') { // deep, buttoned, brass feet
    add(g, box(w, 0.26, 0.95, dk, 0, 0.14, 0), box(w, 0.62, 0.24, color, 0, 0.3, -0.38), ...legs(w - 0.1, 0.85, 0.14, 0.06, PAL.mustard));
    ends(s => [box(0.22, 0.34, 0.92, color, s * (w / 2 - 0.02), 0.28, 0), rot(cyl(0.14, 0.14, 0.95, k, s * (w / 2 - 0.02), 0.62, -0.47, 8), HALF)]);
    for (let i = 0; i < 6; i++) add(g, box(0.03, 0.03, 0.02, dk, -w / 2 + 0.38 + i * (w - 0.76) / 5, 0.72 + (i % 2) * 0.09, -0.255));
  } else if (kind === 'low') { add(g, box(w + 0.1, 0.22, 0.98, color, 0, 0.16, 0), box(w + 0.1, 0.34, 0.22, dk, 0, 0.36, -0.38), ...legs(w - 0.3, 0.7, 0.16, 0.035, PAL.char)); ends(s => box(0.26, 0.24, 0.98, dk, s * (w / 2 + 0.02), 0.34, 0)); }
  else if (kind === 'skirt') { add(g, box(w, 0.4, 0.9, color, 0, 0.02, 0), box(w, 0.5, 0.24, color, 0, 0.4, -0.36), box(w + 0.3, 0.16, 0.94, dk, 0, 0.01, 0)); ends(s => [box(0.2, 0.42, 0.88, color, s * w / 2, 0.12, 0), rot(cyl(0.13, 0.13, 0.9, k, s * w / 2, 0.56, -0.44, 8), HALF)]); }
  else if (kind === 'leather') { add(g, box(w, 0.26, 0.94, dk, 0, 0.13, 0), box(w, 0.5, 0.24, color, 0, 0.36, -0.37), box(w * 0.92, 0.035, 0.05, PAL.char, 0, 0.02, 0.4), ...legs(w - 0.1, 0.86, 0.14, 0.045, PAL.char)); ends(s => box(0.26, 0.5, 0.94, color, s * w / 2, 0.12, 0)); }
  else if (kind === 'frame') { const c = S.wood; add(g, box(w, 0.07, 0.8, c, 0, 0.3, 0), rot(box(w, 0.5, 0.05, c, 0, 0.4, -0.42), -0.1), ...legs(w - 0.04, 0.8, 0.32, 0.06, c)); ends(s => [box(0.07, 0.05, 0.84, tint(c, 0.04), s * (w / 2 + 0.02), 0.62, 0), box(0.055, 0.32, 0.055, c, s * (w / 2 + 0.02), 0.3, 0.34), box(0.055, 0.32, 0.055, c, s * (w / 2 + 0.02), 0.3, -0.32)]); }
  else if (kind === 'log') { const c = 0x9a6a42, r = 0.085; add(g, roll(r, w + 0.2, c, 0, 0.28, 0.38, 7), roll(r, w + 0.2, c, 0, 0.92, -0.42, 7), box(w, 0.14, 0.8, tint(c, -0.05), 0, 0.24, 0)); ends(s => [cyl(r, r, 0.98, c, s * (w / 2 + 0.05), 0, -0.42, 7), cyl(r, r, 0.68, c, s * (w / 2 + 0.05), 0, 0.38, 7), rot(cyl(r, r, 0.9, c, s * (w / 2 + 0.05), 0.66, -0.46, 7), HALF)]); }
  else { add(g, box(w, 0.3, 0.9, color, 0, 0.1, 0), box(w, 0.52, 0.22, color, 0, 0.38, -0.36), ...legs(w - 0.1, 0.8, 0.1, 0.07, PAL.bark)); ends(s => box(0.2, 0.52, 0.9, dk, s * w / 2, 0.1, 0)); }
  const n = w > 2 ? 3 : 2, cw = (w - 0.22) / n, bh = kind === 'low' ? 0.28 : 0.4;
  for (let i = 0; i < n; i++) { const x = -w / 2 + 0.11 + (i + 0.5) * cw; add(g, box(cw - 0.03, 0.1, 0.66, tier === 0 && i === 1 ? tint(k, 0.03, -0.12) : k, x, 0.38, 0.1), rot(box(cw - 0.04, bh, 0.12, k, x, 0.47, -0.22), -0.12)); if (kind === 'log') add(g, box(cw - 0.02, 0.102, 0.12, S.c, x, 0.38, 0.12), box(0.1, 0.102, 0.665, S.c, x, 0.38, 0.1)); }
  if (tier === 0) add(g, box(0.3, 0.012, 0.26, S.a, -w * 0.3, 0.482, 0.2), box(w * 0.34, 0.03, 0.3, S.c, w * 0.27, 0.9, -0.36), box(w * 0.34, 0.36, 0.03, S.c, w * 0.27, 0.56, -0.225)); // patch, throw hiding the wear
  add(g, at(cushion(S.a), -w / 2 + 0.36, 0.48, -0.08, 0.25), at(cushion(S.c, 0.36), w / 2 - 0.34, 0.48, -0.08, -0.3));
  return g;
}
export function armchair(S, { color = S.a, kind = S.home ? S.fam('arm') : 'basic' } = {}) {
  const k = tint(color, 0.05), dk = tint(color, -0.05), sit = box(0.6, 0.09, 0.6, k, 0, 0.38, 0.08);
  if (kind === 'wing') return group(box(0.8, 0.3, 0.76, color, 0, 0.12, 0), rot(box(0.8, 0.86, 0.18, color, 0, 0.36, -0.34), -0.1), sit, ...[-1, 1].flatMap(s => [box(0.16, 0.42, 0.72, dk, s * 0.4, 0.14, 0), rot(box(0.12, 0.42, 0.3, k, s * 0.4, 0.68, -0.22), -0.08), rot(cyl(0.09, 0.09, 0.7, k, s * 0.4, 0.57, -0.3, 7), HALF)]), ...legs(0.76, 0.66, 0.12, 0.06, S.wood));
  if (kind === 'shell') return group(cyl(0.36, 0.26, 0.2, color, 0, 0.26, 0.02, 10), rot(box(0.7, 0.5, 0.12, color, 0, 0.42, -0.3), -0.2), ...[-1, 1].map(s => rot(box(0.1, 0.26, 0.52, dk, s * 0.36, 0.38, -0.04), 0, 0, s * -0.15)), cyl(0.27, 0.27, 0.05, k, 0, 0.44, 0.06, 10), cyl(0.035, 0.035, 0.24, PAL.steel, 0, 0.03, 0, 6), cyl(0.24, 0.28, 0.035, PAL.steel, 0, 0, 0, 10));
  if (kind === 'sling') { const c = mix(0x8a5636, color, 0.15); return group(rot(box(0.62, 0.05, 0.62, c, 0, 0.42, 0.06), 0.06), rot(box(0.62, 0.62, 0.05, c, 0, 0.44, -0.24), -0.28), ...[-1, 1].flatMap(s => [beam([s * 0.36, 0, 0.36], [s * 0.36, 0.6, 0.32], 0.035, PAL.char), beam([s * 0.36, 0, -0.3], [s * 0.36, 0.98, -0.44], 0.035, PAL.char), beam([s * 0.36, 0.6, 0.34], [s * 0.36, 0.6, -0.36], 0.045, S.wood), beam([s * 0.36, 0.4, 0.34], [s * 0.36, 0.4, -0.34], 0.03, PAL.char)])); }
  if (kind === 'frame') return group(box(0.66, 0.05, 0.7, S.wood, 0, 0.32, 0), rot(box(0.62, 0.56, 0.12, k, 0, 0.44, -0.28), -0.18), sit, ...[-1, 1].flatMap(s => [box(0.055, 0.62, 0.055, S.wood, s * 0.36, 0, 0.32), box(0.055, 0.62, 0.055, S.wood, s * 0.36, 0, -0.32), box(0.09, 0.045, 0.8, tint(S.wood, 0.05), s * 0.36, 0.6, 0)]));
  return group(box(0.86, 0.3, 0.8, color, 0, 0.12, 0), rot(box(0.86, 0.72, 0.2, color, 0, 0.34, -0.34), -0.1), box(0.18, 0.46, 0.78, dk, -0.4, 0.14, 0), box(0.18, 0.46, 0.78, dk, 0.4, 0.14, 0), box(0.6, 0.09, 0.6, k, 0, 0.38, 0.08), ...legs(0.8, 0.7, 0.12, 0.06, S.wood));
}
export function xmasTree(S, h = 2.1) {
  const g = group(P.pineTree({ h }), cyl(0.2, 0.15, 0.24, PAL.wine, 0, 0, 0, 8)), cs = [PAL.coral, PAL.mustard, PAL.screen, PAL.rose, PAL.glow];
  for (let i = 0; i < 26; i++) { const k = (i + 0.5) / 26, y = h * (0.22 + k * 0.62), r = h * 0.25 * (1 - k * 0.86), a = i * 2.4; add(g, ball(i % 2 ? 0.045 : 0.026, cs[i % 5], cos(a) * r, y, sin(a) * r, 0, i % 2 ? undefined : { glow: S.lit ? 1.4 : 0.7 })); }
  add(g, rot(box(0.15, 0.15, 0.04, PAL.butter, 0, h * 0.98, 0, { glow: 0.9 }), 0, 0, PI / 4), ball(0.05, PAL.butter, 0, h * 0.99 + 0.08, 0, 0, { glow: 0.9 }));
  for (const [x, z, s, c, r] of [[-0.5, 0.35, 0.34, S.a, S.c], [0.15, 0.55, 0.26, S.b, PAL.cream], [0.55, 0.3, 0.3, PAL.wine, PAL.butter]]) add(g, at(group(box(s, s * 0.7, s, c), box(s * 0.16, s * 0.72, s * 1.02, r), box(s * 1.02, s * 0.72, s * 0.16, r), box(s * 0.35, 0.05, s * 0.12, r, 0, s * 0.7, 0)), x, 0, z, x));
  return g;
}
export function fireplace(S) {
  const c = S.tier === 2 ? 0xe9e1d2 : PAL.brick, on = S.season === 0 || (S.season === 3 && S.lit), g = group(box(1.7, 1.15, 0.36, c, 0, 0, 0.18), box(1.0, 0.78, 0.02, PAL.ink, 0, 0.06, 0.365), box(1.95, 0.09, 0.5, S.wood, 0, 1.15, 0.2), box(1.8, 0.06, 0.7, PAL.stone, 0, 0, 0.35), box(1.2, 2, 0.2, tint(c, 0.03), 0, 1.2, 0.1));
  if (S.tier < 2) for (let r = 0; r < 7; r++) for (const s of [-1, 1]) add(g, box(0.27, 0.12, 0.02, r % 2 ? PAL.clay : PAL.rust, s * (0.68 - (r % 2) * 0.02), 0.09 + r * 0.15, 0.36));
  for (const x of [-0.18, 0.12]) add(g, rot(cyl(0.06, 0.06, 0.6, PAL.bark, x + 0.2, 0.12, 0.42, 6), 0, x, HALF));
  if (on) {
    const f = live(group(cone(0.2, 0.5, 0xf08a3c, 0, 0.16, 0.42, 5, { glow: 1 }), cone(0.12, 0.34, PAL.butter, 0.04, 0.16, 0.48, 5, { glow: 1.2 }), cone(0.11, 0.3, 0xf08a3c, -0.22, 0.14, 0.44, 5, { glow: 1 }))); add(g, f);
    S.anim.push(t => f.children.forEach((k, i) => { k.scale.y = [0.5, 0.34, 0.3][i] * (0.85 + 0.2 * sin(t * (9 + i * 2.3) + i) + 0.1 * sin(t * 17)); }));
  }
  if (S.season === 0) for (const [i, x] of [-0.55, -0.2, 0.25, 0.6].entries()) add(g, box(0.13, 0.26, 0.05, [S.a, PAL.wine, S.b, PAL.pine][i], x, 0.86, 0.45), box(0.2, 0.1, 0.05, [S.a, PAL.wine, S.b, PAL.pine][i], x + 0.04, 0.8, 0.45), box(0.15, 0.06, 0.06, PAL.white, x, 1.08, 0.45));
  add(g, at(candle(S, 0.22), -0.75, 1.24, 0.22), at(candle(S, 0.14), -0.6, 1.24, 0.25), at(flowers(S.rng, { pot: S.a }), 0.7, 1.24, 0.22), at(photo(S.rng, { n: 3, w: 0.42, h: 0.32 }), 0.2, 1.24, 0.25));
  return g;
}
export function recordPlayer(S) { const r = fork(S); return group(box(0.95, 0.5, 0.42, S.wood, 0, 0.14, 0), ...legs(0.9, 0.38, 0.14, 0.05, PAL.char), ...Array.from({ length: 12 }, (_, i) => box(0.05, 0.36, 0.3, pick(r, [S.a, S.b, S.c, PAL.wine, PAL.navy, PAL.cream]), -0.4 + i * 0.073, 0.2, 0.08)), box(0.5, 0.1, 0.38, PAL.char, -0.15, 0.64, 0), cyl(0.16, 0.16, 0.02, PAL.ink, -0.18, 0.74, 0, 14), cyl(0.05, 0.05, 0.025, S.a, -0.18, 0.74, 0, 8), beam([0.05, 0.77, -0.12], [-0.06, 0.77, 0.08], 0.02, PAL.fog)); }
export function guitar(c = PAL.honey) { return group(rot(group(coin(0.2, 0.1, c, 0, 0.2, 0, 9), coin(0.15, 0.1, c, 0, 0.45, 0, 9), coin(0.06, 0.105, PAL.ink, 0, 0.4, 0, 8), box(0.055, 0.62, 0.05, PAL.walnut, 0, 0.55, 0.05), box(0.1, 0.16, 0.05, PAL.bark, 0, 1.16, 0.05), box(0.14, 0.03, 0.12, PAL.bark, 0, 0.16, 0.05)), -0.2)); }
export function piano(S) { const c = S.tier === 2 ? PAL.ink : S.wood, g = group(box(1.5, 1.2, 0.42, c, 0, 0, 0), box(1.5, 0.1, 0.3, c, 0, 0.66, 0.34), box(1.4, 0.03, 0.2, PAL.white, 0, 0.76, 0.36), box(1.56, 0.05, 0.5, tint(c, 0.06), 0, 1.2, 0), at(book(PAL.cream, true), 0, 0.92, 0.27)); g.children.at(-1).rotation.x = 1.2; for (let i = 0; i < 13; i++) if (i % 7 !== 2 && i % 7 !== 6) add(g, box(0.045, 0.03, 0.12, PAL.ink, -0.6 + i * 0.1, 0.785, 0.32)); add(g, box(0.07, 0.68, 0.07, c, -0.68, 0, 0.42), box(0.07, 0.68, 0.07, c, 0.68, 0, 0.42)); return g; }
export function radiator(w = 1) { const g = group(); for (let x = -w / 2; x <= w / 2; x += 0.11) add(g, box(0.08, 0.55, 0.1, PAL.fog, x, 0.1, 0)); return add(g, box(w + 0.1, 0.05, 0.08, PAL.fog, 0, 0.16, 0), box(0.05, 0.16, 0.05, PAL.fog, w / 2, 0, 0)), g; }
export function laptop(S, on = true) { return group(box(0.36, 0.02, 0.25, PAL.steel), rot(box(0.36, 0.25, 0.015, PAL.steel, 0, 0.015, -0.125), -0.25), rot(box(0.32, 0.21, 0.01, on ? PAL.screen : PAL.ink, 0, 0.035, -0.112, on ? { glow: 0.9 } : undefined), -0.25), box(0.3, 0.006, 0.12, PAL.char, 0, 0.02, -0.02)); }
export function dresser(S, { w = 1.2, h = 0.85, color = S.wood, rows = 3, cols = 2 } = {}) { const g = group(box(w, h - 0.1, 0.45, color, 0, 0.1, 0), box(w + 0.06, 0.05, 0.5, tint(color, 0.05), 0, h, 0), ...legs(w, 0.42, 0.1, 0.06, tint(color, -0.1))); const dw = w / cols, dh = (h - 0.14) / rows; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const x = -w / 2 + (i + 0.5) * dw, y = 0.13 + j * dh; add(g, box(dw - 0.05, dh - 0.04, 0.02, tint(color, 0.035), x, y, 0.23), handle(S, x, y + dh * 0.45, 0.25)); } return g; }
export function wardrobe(S, { w = 1.3, h = 2.1, color = S.wood, open = false } = {}) {
  const r = fork(S), g = group(box(w, h, 0.6, color), box(w + 0.1, 0.09, 0.68, tint(color, 0.05), 0, h, 0), box(w, 0.1, 0.62, tint(color, -0.08), 0, 0, 0.01));
  if (open) { add(g, box(w - 0.12, h - 0.25, 0.02, PAL.bark, 0, 0.16, 0.3), at(group(box(w / 2 - 0.04, h - 0.2, 0.04, tint(color, 0.04), (w / 2) / 2, 0, 0)), -w / 2, 0.14, 0.32, -2)); for (let i = 0; i < 7; i++) add(g, box(0.08, range(r, 0.7, 1.1), 0.05, pick(r, [S.a, S.b, S.c, PAL.navy, PAL.cream, PAL.wine]), -w / 2 + 0.2 + i * 0.14, 0.75, 0.32)); }
  else for (const s of [-1, 1]) add(g, box(w / 2 - 0.05, h - 0.2, 0.03, tint(color, 0.035), s * w / 4, 0.14, 0.31), box(w / 2 - 0.25, h * 0.36, 0.02, tint(color, -0.02), s * w / 4, h * 0.5, 0.325), box(w / 2 - 0.25, h * 0.26, 0.02, tint(color, -0.02), s * w / 4, 0.28, 0.325), box(0.025, 0.2, 0.04, S.metal, s * 0.07, h * 0.48, 0.34));
  return g;
}
export const cardboard = (rng, s = 0.5, label = true) => group(box(s, s * 0.75, s * 0.85, 0xc79a68), box(s * 1.005, s * 0.76, 0.07, 0xdcb98a), label && box(s * 0.4, s * 0.2, 0.012, pick(rng, [PAL.white, PAL.butter, PAL.coral]), s * 0.05, s * 0.25, s * 0.43));
export function poster(rng, age) { // one look per kind: planet, band, mountain, cat, stripes
  const w = 0.52, h = 0.72, k = (rng() * 5) | 0, bg = pick(rng, age > 12 ? [PAL.ink, PAL.wine, PAL.teal, PAL.plum] : [PAL.sky, PAL.butter, PAL.mint, PAL.peach]), a = pick(rng, [PAL.coral, PAL.mustard, PAL.mint, PAL.rose]);
  return rot(group(box(w, h, 0.012, bg), k === 0 && [coin(0.14, 0.02, a, 0, 0.4, 0, 12), rot(box(0.42, 0.025, 0.026, PAL.cream, 0, 0.39, 0), 0, 0, 0.3)], k === 1 && [box(0.4, 0.09, 0.02, a, 0, 0.55, 0), ...[-0.13, 0, 0.13].flatMap(x => [box(0.08, 0.22, 0.02, PAL.cream, x, 0.12, 0), coin(0.035, 0.02, PAL.peach, x, 0.38, 0, 7)])],
    k === 2 && [tri(0.4, 0.34, 0.02, a, -0.03, 0.08, 0.01), tri(0.24, 0.2, 0.024, PAL.cream, 0.1, 0.08, 0.01), coin(0.05, 0.02, PAL.butter, 0.12, 0.55, 0, 8)], k === 3 && [coin(0.13, 0.02, a, 0, 0.3, 0, 8), tri(0.09, 0.12, 0.02, a, -0.08, 0.38, 0.01), tri(0.09, 0.12, 0.02, a, 0.08, 0.38, 0.01), box(0.025, 0.03, 0.03, PAL.ink, -0.05, 0.31, 0), box(0.025, 0.03, 0.03, PAL.ink, 0.05, 0.31, 0)],
    k === 4 && [0, 1, 2, 3].map(i => box(0.42 - i * 0.08, 0.07, 0.02, i % 2 ? PAL.cream : a, 0, 0.14 + i * 0.12, 0))), 0, 0, range(rng, -0.05, 0.05));
}
export function bunting(S, w, n = 9, sag = 0.3) { const g = group(), cs = [S.a, S.b, S.c, PAL.cream]; let p = [-w / 2, sag, 0]; for (let i = 1; i <= n; i++) { const u = i / n, q = [-w / 2 + u * w, sag * (2 * u - 1) ** 2, 0]; add(g, beam(p, q, 0.012, PAL.cream), rot(tri(0.17, 0.2, 0.012, cs[i % 4], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0), PI)); p = q; } return g; }
export function fairyLights(S, w, n = 14, sag = 0.25, rows = 2) { const g = group(); for (let r = 0; r < rows; r++) { let p = null; for (let i = 0; i <= n; i++) { const u = i / n, q = [-w / 2 + u * w, sag * cos(u * PI * 2 * rows + r * PI) * 0.5, 0]; if (p) add(g, beam(p, q, 0.008, PAL.char)); add(g, ball(0.025, [PAL.glow, PAL.butter, PAL.peach][i % 3], q[0], q[1] - 0.03, 0.01, 0, { glow: S.lit ? 1.4 : 0.5 })); p = q; } } return g; }
export function teddy(c = PAL.honey) { return group(ball(0.13, c, 0, 0.12, 0, 0), ball(0.1, c, 0, 0.31, 0.01, 1), ball(0.04, c, -0.08, 0.39, 0, 0), ball(0.04, c, 0.08, 0.39, 0, 0), ball(0.045, PAL.cream, 0, 0.29, 0.08, 0), box(0.02, 0.02, 0.02, PAL.ink, -0.035, 0.33, 0.09), box(0.02, 0.02, 0.02, PAL.ink, 0.035, 0.33, 0.09), ball(0.055, c, -0.1, 0.05, 0.1, 0), ball(0.055, c, 0.1, 0.05, 0.1, 0), ball(0.045, c, -0.14, 0.17, 0.05, 0), ball(0.045, c, 0.14, 0.17, 0.05, 0)); }
export function blocks(rng, n = 6) { const cs = [PAL.coral, PAL.teal, PAL.mustard, PAL.sage, PAL.denim], g = group(); for (let i = 0; i < n; i++) add(g, at(box(0.15, 0.15, 0.15, cs[i % 5]), i < 3 ? (i - 1) * 0.18 : i < 5 ? (i - 3.5) * 0.18 : 0, i < 3 ? 0 : i < 5 ? 0.15 : 0.3, 0, range(rng, -0.2, 0.2))); return g; }
export const toyBall = (c = PAL.coral, r = 0.14) => group(ball(r, c, 0, r, 0), cyl(r * 1.01, r * 1.01, r * 0.3, PAL.cream, 0, r * 0.85, 0, 10));
export function toyTrain(S) { const car = (c, x, e) => group(box(0.22, 0.12, 0.14, c, x, 0.05, 0), e && [box(0.08, 0.1, 0.13, S.b, x - 0.07, 0.16, 0), cyl(0.025, 0.02, 0.09, PAL.ink, x + 0.06, 0.16, 0, 6)], [-0.07, 0.07].map(k => box(0.06, 0.06, 0.17, PAL.char, x + k, 0, 0))); return group(car(S.a, 0.28, true), car(PAL.mustard, 0, false), car(PAL.sage, -0.28, false)); }
export function rocket() { return group(cyl(0.02, 0.11, 0.18, PAL.coral, 0, 0.5, 0, 7), cyl(0.11, 0.09, 0.42, PAL.white, 0, 0.1, 0, 7), coin(0.045, 0.03, PAL.sky, 0, 0.36, 0.09, 8), ...[0, 2.1, 4.2].map(a => at(box(0.03, 0.2, 0.12, PAL.coral), sin(a) * 0.12, 0, cos(a) * 0.12, a))); }
export function toys(S, n = 5) { const r = S.home ? S.sub(31) : S.rng, L = [() => teddy(pick(r, [PAL.honey, PAL.rose, PAL.sage])), () => blocks(r), () => toyBall(S.a), () => toyTrain(S), () => rocket()], g = []; for (let i = 0; i < n; i++) g.push(L[i % 5]()); return g; }
/** Whatever animal the family has: its bed, bowl or tank. The pet itself is an actor. */
export function petCorner(S) {
  const k = S.st.pet | 0; if (!k) return null;
  if (k === 3) return group(at(dresser(S, { w: 0.6, h: 0.7, cols: 1, rows: 2 }), 0, 0, 0), box(0.52, 0.34, 0.3, 0x9fd8e0, 0, 0.76, 0, { glow: 0.35 }), box(0.54, 0.04, 0.32, PAL.char, 0, 1.1, 0), box(0.07, 0.05, 0.31, PAL.coral, 0.1, 0.92, 0.01), box(0.05, 0.04, 0.31, PAL.mustard, -0.12, 0.86, 0.01), box(0.03, 0.2, 0.31, PAL.leaf, -0.2, 0.77, 0.01));
  if (k === 2) return group(cyl(0.05, 0.05, 1.2, PAL.sand, 0, 0, 0, 7), box(0.55, 0.06, 0.45, S.a), box(0.45, 0.06, 0.4, S.a, 0.1, 0.62, 0), box(0.4, 0.06, 0.38, S.a, -0.05, 1.2, 0), ball(0.05, PAL.coral, 0.26, 0.42, 0.1, 0), beam([0.26, 0.6, 0.1], [0.26, 0.45, 0.1], 0.01, PAL.char));
  return group(cyl(0.42, 0.44, 0.13, S.a, 0, 0, 0, 10), cyl(0.3, 0.32, 0.04, PAL.cream, 0, 0.11, 0, 10), at(group(box(0.2, 0.05, 0.05, PAL.white), ball(0.04, PAL.white, -0.1, 0.03, 0, 0), ball(0.04, PAL.white, 0.1, 0.03, 0, 0)), 0.1, 0.16, 0.1, 0.5));
}
export const bowl = c => cyl(0.12, 0.15, 0.07, c, 0, 0, 0, 9);

/** What the cover meets at the foot of each kind of bed: a board or rail to tuck it behind, posts, or a wide frame that it must not hang into. */
export const BED_END = { slat: { end: { back: 0.037, tuck: 0.03 } }, iron: { end: { back: 0.037, tuck: 0.2 } }, post: { end: { back: 0.037, tuck: 0.03, inset: 0.02 } }, log: { end: { back: 0.035, tuck: 0.2, inset: 0.003 }, drop: 0.2 }, uphol: { drop: 0.18 } };
/** Bed, head at -z, mattress top 0.55. Dressed by wealth. */
export function bedFor(S, { w = 1.7, l = 2.15, blanket = S.a, second = S.c, frame = S.wood, messy = false, kind = S.home ? S.fam('bed') : ['basic', 'slat', 'uphol'][S.tier] } = {}) {
  const g = group(), n = w > 1.3 ? 2 : 1, { tier } = S, rb = fork(S);
  add(g, box(w, 0.2, l - 0.08, PAL.white, 0, 0.34, 0));
  if (kind === 'platform') add(g, box(w + 0.5, 0.12, l + 0.25, frame, 0, 0.1, 0.02), box(w + 0.1, 0.1, l - 0.2, tint(frame, -0.12), 0, 0, 0), box(w, 0.14, l - 0.1, PAL.white, 0, 0.21, 0), box(w + 0.9, 0.62, 0.07, frame, 0, 0.3, -l / 2 - 0.05));
  else if (kind === 'iron') { const c = PAL.char; add(g, box(w, 0.06, l, c, 0, 0.28, 0), box(w + 0.02, 0.12, l - 0.1, 0xb9b0a0, 0, 0.24, 0)); for (const [z, h] of [[-l / 2 - 0.02, 1.15], [l / 2, 0.72]]) { add(g, box(w + 0.1, 0.045, 0.045, c, 0, h, z), box(w + 0.1, 0.035, 0.035, c, 0, h * 0.66, z)); for (const x of [-1, 1]) add(g, box(0.055, h + 0.04, 0.055, c, x * (w / 2 + 0.03), 0, z), ball(0.05, PAL.mustard, x * (w / 2 + 0.03), h + 0.08, z, 0)); for (let i = 0; i < 5; i++) add(g, box(0.022, h - 0.3, 0.022, c, (i - 2) * w * 0.19, 0.3, z)); } }
  else if (kind === 'post') { add(g, box(w + 0.1, 0.24, l, frame, 0, 0.1, 0), box(w, 0.75, 0.06, frame, 0, 0.35, -l / 2), box(w * 0.7, 0.16, 0.06, tint(frame, 0.04), 0, 1.1, -l / 2), box(w, 0.3, 0.06, frame, 0, 0.2, l / 2)); for (const x of [-1, 1]) for (const z of [-1, 1]) add(g, box(0.1, z < 0 ? 1.4 : 0.8, 0.1, tint(frame, -0.03), x * (w / 2 + 0.04), 0, z * l / 2), ball(0.075, frame, x * (w / 2 + 0.04), (z < 0 ? 1.4 : 0.8) + 0.05, z * l / 2, 0)); }
  else if (kind === 'log') { const c = 0x9a6a42, R = 0.09; add(g, box(w, 0.2, l, tint(c, -0.05), 0, 0.14, 0)); for (const x of [-1, 1]) add(g, cyl(R, R, 1.25, c, x * (w / 2 + 0.05), 0, -l / 2, 7), cyl(R, R, 0.75, c, x * (w / 2 + 0.05), 0, l / 2 + 0.05, 7), rot(cyl(R * 0.8, R * 0.8, l, c, x * (w / 2 + 0.05), 0.24, -l / 2, 7), HALF)); for (const y of [0.65, 0.87, 1.09]) add(g, roll(R * 0.8, w + 0.1, tint(c, 0.03), 0, y, -l / 2, 7)); add(g, roll(R * 0.8, w + 0.1, c, 0, 0.6, l / 2 + 0.05, 7)); }
  else if (kind === 'basic') add(g, box(w + 0.02, 0.24, l - 0.1, 0xa08a70, 0, 0.1, 0), ...legs(w, l - 0.1, 0.1, 0.07, PAL.char), ...[-1, 0, 1].map(k => box(0.04, 0.42, 0.04, PAL.char, k * w * 0.45, 0.4, -l / 2)), box(w, 0.04, 0.04, PAL.char, 0, 0.82, -l / 2));
  else if (kind === 'slat') add(g, box(w + 0.1, 0.24, l, frame, 0, 0.1, 0), box(w + 0.14, 1.0, 0.08, frame, 0, 0, -l / 2 - 0.02), box(w + 0.2, 0.06, 0.13, tint(frame, 0.05), 0, 1, -l / 2 - 0.02), box(w + 0.12, 0.42, 0.07, frame, 0, 0.05, l / 2), ...Array.from({ length: 5 }, (_, i) => box(0.06, 0.38, 0.02, tint(frame, 0.05), (i - 2) * w * 0.2, 0.58, -l / 2 + 0.03)));
  else { add(g, box(w + 0.16, 0.24, l + 0.05, tint(S.b, -0.05), 0, 0.1, 0), box(w + 0.4, 1.35, 0.14, S.b, 0, 0, -l / 2 - 0.05)); for (let i = 0; i < 5; i++) add(g, box((w + 0.3) / 5 - 0.03, 0.75, 0.05, tint(S.b, 0.04), (i - 2) * (w + 0.36) / 5, 0.56, -l / 2 + 0.03)); }
  const top = live(group()); add(top, box(w + 0.09, 0.3, l * 0.6, blanket, 0, 0.27, l * 0.18), box(w + 0.1, 0.06, 0.28, PAL.white, 0, 0.525, -l * 0.14));
  if (messy) add(top, rot(box(w * 0.7, 0.08, 0.5, tint(blanket, 0.05), 0.1, 0.55, l * 0.3), 0.05, 0.35));
  if (w > 1) add(top, box(w + 0.13, 0.31, l * 0.17, second, 0, 0.28, l * 0.32)); // throw across the foot
  else for (let i = 0; i < 3; i++) add(top, box(w + 0.1, 0.302, 0.07, second, 0, 0.275, l * (0.02 + i * 0.15)));
  for (let i = 0; i < n; i++) { const x = n > 1 ? (i - 0.5) * w * 0.48 : 0; add(g, rot(box(min(0.62, w * 0.75), 0.13, 0.36, PAL.white, x, 0.545, -l / 2 + 0.3), 0.12, range(rb, -0.12, 0.12))); if (tier === 2) add(g, rot(box(0.42, 0.3, 0.12, second, x, 0.58, -l / 2 + 0.16), -0.35)); }
  add(g, top); g.userData.bed = { w, l, y: 0.555, ...BED_END[kind], color: blanket, second, made: top };      // made: the cover of the empty bed; it goes when somebody lies in it
  return g;
}
export function crib(S, c = PAL.white) { const g = group(box(1.15, 0.08, 0.68, c, 0, 0.38, 0), box(1.05, 0.12, 0.58, PAL.cream, 0, 0.46, 0), box(0.55, 0.08, 0.59, S.c, 0.22, 0.52, 0)); for (const z of [-0.33, 0.33]) { add(g, box(1.2, 0.05, 0.05, c, 0, z < 0 ? 1.02 : 0.86, z)); for (let i = 0; i < 9; i++) add(g, box(0.03, z < 0 ? 0.62 : 0.46, 0.03, c, -0.52 + i * 0.13, 0.42, z)); } for (const x of [-0.6, 0.6]) add(g, box(0.06, 1.12, 0.74, c, x, 0, 0)); return g; }
export function mobile(S, y = 2.3, top = 3.1) { // slowly turning crib mobile
  const g = live(group(box(0.6, 0.02, 0.02, S.wood), box(0.02, 0.02, 0.6, S.wood))), cs = [PAL.butter, S.a, PAL.sky, S.b];
  for (let i = 0; i < 4; i++) { const a = i * HALF, l = 0.22 + (i % 2) * 0.12; add(g, group(box(0.008, l, 0.008, PAL.char, cos(a) * 0.29, -l, sin(a) * 0.29), i % 2 ? rot(box(0.12, 0.12, 0.03, cs[i], cos(a) * 0.29, -l - 0.1, sin(a) * 0.29), 0, 0, 0.8) : ball(0.07, cs[i], cos(a) * 0.29, -l - 0.05, sin(a) * 0.29, 0))); }
  S.anim.push(t => { g.rotation.y = t * 0.35; }); return group(g, box(0.012, top - y, 0.012, PAL.char));
}
/** Desk facing +z; a person sits behind it (at z = -0.55 of the desk, facing +z) or in front. */
export function desk(S, { w = 1.5, d = 0.7, color = S.wood } = {}) {
  if (S.tier === 0) return group(box(w, 0.05, d, 0xc7a877, 0, 0.7, 0), ...[-1, 1].flatMap(s => [beam([s * w * 0.4, 0, -d * 0.4], [s * w * 0.4, 0.7, d * 0.05], 0.05, color), beam([s * w * 0.4, 0, d * 0.4], [s * w * 0.4, 0.7, -d * 0.05], 0.05, color)]), box(w * 0.8, 0.04, 0.04, color, 0, 0.32, 0));
  const g = group(box(w, 0.06, d, tint(color, 0.03), 0, 0.69, 0)); for (const s of S.tier === 2 ? [-1, 1] : [1]) for (let i = 0; i < 3; i++) add(g, box(0.4, 0.21, d - 0.06, color, s * (w / 2 - 0.22), 0.05 + i * 0.215, 0), box(0.34, 0.17, 0.02, tint(color, 0.05), s * (w / 2 - 0.22), 0.07 + i * 0.215, d / 2 - 0.03), handle(S, s * (w / 2 - 0.22), 0.15 + i * 0.215, d / 2 - 0.01, 0.1));
  if (S.tier === 1) add(g, ...[-1, 1].map(z => box(0.06, 0.69, 0.06, color, -w / 2 + 0.06, 0, z * (d / 2 - 0.06)))); else add(g, box(w - 0.8, 0.4, 0.03, color, 0, 0.29, d / 2 - 0.06)); return g;
}
export function deskLamp(S, c = S.a) { return group(cyl(0.08, 0.09, 0.03, PAL.char, 0, 0, 0, 8), beam([0, 0.02, 0], [-0.12, 0.28, 0], 0.02, PAL.char), beam([-0.12, 0.28, 0], [0.08, 0.45, 0], 0.02, PAL.char), rot(cyl(0.04, 0.1, 0.14, c, 0.13, 0.34, 0, 8), 0, 0, 0.35), rot(cyl(0.085, 0.085, 0.01, PAL.glow, 0.14, 0.335, 0, 8, { glow: S.lit ? 1.4 : 0.1 }), 0, 0, 0.35)); }
export function globe() { return group(cyl(0.07, 0.09, 0.03, PAL.walnut, 0, 0, 0, 8), box(0.02, 0.1, 0.02, PAL.mustard, 0, 0.02, 0), ball(0.13, PAL.teal, 0, 0.23, 0, 1), box(0.1, 0.09, 0.05, PAL.sage, 0.03, 0.2, 0.1), box(0.06, 0.07, 0.05, PAL.sage, -0.07, 0.26, 0.09)); }
export function easel(S) { return group(beam([-0.3, 0, 0.15], [0, 1.6, 0], 0.045, S.wood), beam([0.3, 0, 0.15], [0, 1.6, 0], 0.045, S.wood), beam([0, 0, -0.45], [0, 1.5, -0.02], 0.045, S.wood), box(0.7, 0.05, 0.12, S.wood, 0, 0.62, 0.1), rot(group(box(0.8, 0.62, 0.03, PAL.white), box(0.7, 0.2, 0.034, PAL.teal, 0, 0.05, 0), tri(0.5, 0.26, 0.036, PAL.plum, -0.05, 0.24, 0.0), coin(0.07, 0.034, PAL.coral, 0.2, 0.46, 0, 9)), -0.12).translateY(0.67).translateZ(0.09)); }
export function bicycle(c = PAL.teal, r = 0.33) {
  const wheel = x => { const g = group(); for (let i = 0; i < 12; i++) { const a = i * PI / 6, b = a + PI / 6; add(g, beam([x + cos(a) * r, r + sin(a) * r, 0], [x + cos(b) * r, r + sin(b) * r, 0], 0.035, PAL.ink)); if (i < 3) add(g, beam([x + cos(a) * r, r + sin(a) * r, 0], [x - cos(a) * r, r - sin(a) * r, 0], 0.008, PAL.steel)); } return g; };
  const L = [[-1.5 * r, r], [0, r * 0.9], [r * 1.25, r * 2.2], [-r * 0.55, r * 2.25], [1.6 * r, r]].map(([x, y]) => [x, y, 0]);
  return group(wheel(-1.5 * r), wheel(1.6 * r), beam(L[0], L[1], 0.035, c), beam(L[1], L[2], 0.04, c), beam(L[3], L[2], 0.04, c), beam(L[1], L[3], 0.04, c), beam(L[0], L[3], 0.03, c), beam(L[4], [r * 1.15, r * 2.7, 0], 0.035, c), box(0.26, 0.05, 0.12, PAL.walnut, -r * 0.6, r * 2.45, 0), box(0.04, 0.04, 0.46, PAL.char, r * 1.1, r * 2.7, 0));
}

/* Kitchen and bathroom units */
export function fridge(S, { h = 1.85, open = S.home && /insomnia|make_b|drink_alone|cook_lunch|pack_lunch|money/.test(S.scene) } = {}) {
  const { tier } = S, rng = fork(S), c = tier === 2 ? 0xb4bcc0 : tier === 1 ? pick(rng, [PAL.white, PAL.mint, PAL.coral, PAL.butter]) : 0xd9d0b8, w = tier === 2 ? 1.15 : 0.85, g = group(box(w, h, 0.7, c), box(w + 0.01, 0.025, 0.71, tint(c, -0.15), 0, h * 0.64, 0), box(w - 0.1, 0.08, 0.6, PAL.char, 0, -0.001, 0.06));
  if (tier === 2) add(g, box(0.02, h * 0.64, 0.02, tint(c, -0.2), 0, 0, 0.35), box(0.04, 0.8, 0.05, PAL.steel, -0.07, 0.3, 0.38), box(0.04, 0.8, 0.05, PAL.steel, 0.07, 0.3, 0.38), box(0.24, 0.34, 0.02, PAL.ink, -0.3, 1.3, 0.35)); else add(g, box(0.04, 0.4, 0.05, PAL.steel, -w / 2 + 0.09, 0.72, 0.38), box(0.04, 0.26, 0.05, PAL.steel, -w / 2 + 0.09, h * 0.68, 0.38));
  if (tier === 0) add(g, box(0.2, 0.12, 0.01, PAL.rust, w * 0.3, 0.05, 0.351), box(0.1, 0.2, 0.01, tint(c, -0.1), w * 0.36, 0.3, 0.351));
  if (open) { // the door stands open: plenty, or one lemon
    const hh = h * 0.6, x0 = -w / 2 + 0.05, foods = [PAL.leaf, PAL.coral, PAL.butter, PAL.white, 0xe08a3c, PAL.wine, PAL.mint]; add(g, box(w - 0.1, hh, 0.02, 0xeaf2ee, 0, 0.1, 0.35, { glow: 0.75 }));
    for (let r = 0; r < 4; r++) { add(g, box(w - 0.12, 0.02, 0.1, PAL.fog, 0, 0.12 + r * hh / 4, 0.4)); for (let i = 0; i < 5; i++) if (rng() < [0.16, 0.62, 0.95][tier]) add(g, i % 2 ? box(0.09, range(rng, 0.08, hh / 4 - 0.06), 0.08, pick(rng, foods), x0 + 0.1 + i * (w - 0.25) / 5, 0.14 + r * hh / 4, 0.4) : cyl(0.04, 0.045, range(rng, 0.08, hh / 4 - 0.06), pick(rng, foods), x0 + 0.1 + i * (w - 0.25) / 5, 0.14 + r * hh / 4, 0.4, 7)); }
    const dr = group(box(w - 0.02, hh + 0.08, 0.05, c, w / 2, 0, 0), box(w - 0.12, 0.12, 0.09, PAL.fog, w / 2, 0.2, -0.05), box(w - 0.12, 0.12, 0.09, PAL.fog, w / 2, 0.6, -0.05)); add(g, at(dr, -w / 2, 0.07, 0.37, -1.75));
  }
  const n = open ? 0 : min(4, S.kids + (S.age < 14 ? 2 : 0) + (S.home && S.st.grandchildren ? 1 : 0)); // drawings, notes and magnets
  for (let i = 0; i < n; i++) add(g, at(drawing(rng, { w: 0.2, h: 0.16 }), -0.1 + (i % 2) * 0.26, 0.5 + ((i / 2) | 0) * 0.27, 0.36));
  if (S.home && (S.st.wealthLevel ?? 50) < 25 && S.age > 20) add(g, rot(box(0.15, 0.2, 0.008, PAL.white, -0.02, 1.28, 0.358), 0, 0, 0.06), box(0.12, 0.025, 0.01, PAL.coral, -0.02, 1.42, 0.36)); // the bill
  if (S.age > 25) add(g, box(0.12, 0.17, 0.008, PAL.butter, 0.12, 1.32, 0.355), at(photo(rng, { w: 0.13, h: 0.16, frame: PAL.white }), -0.12, 1.42, 0.35));
  for (let i = 0; i < 7; i++) add(g, box(0.035, 0.035, 0.02, [PAL.coral, PAL.teal, PAL.mustard, PAL.navy][i % 4], range(rng, -0.25, 0.35), range(rng, 1.22, 1.7), 0.36));
  add(g, at(box(0.2, 0.3, 0.09, PAL.coral), -0.18, h, 0.1, 0.2), at(box(0.18, 0.26, 0.08, PAL.mustard), 0.04, h, 0.08, -0.15), at(fruitBowl(rng), w * 0.32, h, 0.1)); return g;
}
export function counter(S, w, { color, top, front = 'panel', doors = max(1, Math.round(w / 0.55)), drawers = false } = {}) {
  if (front === 'open') { const g = group(box(w, 0.06, 0.64, top, 0, 0.88, 0.01), box(w, 0.04, 0.55, S.wood, 0, 0.42, 0), box(w, 0.04, 0.55, S.wood, 0, 0.08, 0), ...legs(w, 0.56, 0.88, 0.05, PAL.char)), r = fork(S); for (const y of [0.12, 0.46]) for (let x = -w / 2 + 0.2; x < w / 2 - 0.1; x += 0.36) add(g, at(pick(r, [() => basket(S, 0.14), () => cyl(0.14, 0.12, 0.16, S.a, 0, 0, 0, 9), () => group(...[0, 1, 2].map(i => cyl(0.13, 0.09, 0.05, i % 2 ? S.c : PAL.white, 0, i * 0.045, 0, 9))), () => box(0.24, 0.2, 0.3, PAL.oak)])(), x, y, 0.02)); return g; }
  const g = group(box(w, 0.8, 0.58, color, 0, 0.08, 0), box(w, 0.09, 0.5, tint(color, -0.12)), box(w + 0.02, 0.06, 0.66, top, 0, 0.88, 0.01)), dw = w / doors;
  if (front === 'flat' || front === 'steel') { for (let i = 0; i < doors; i++) add(g, box(dw - 0.018, 0.72, 0.02, i % 3 === 1 ? tint(color, 0.02) : color, -w / 2 + (i + 0.5) * dw, 0.09, 0.295), front === 'steel' && box(dw - 0.1, 0.025, 0.04, PAL.steel, -w / 2 + (i + 0.5) * dw, 0.76, 0.32)); add(g, box(w, 0.03, 0.02, PAL.char, 0, 0.835, 0.295)); return g; }
  if (front === 'skirt') { add(g, box(w - 0.06, 0.72, 0.02, S.a, 0, 0.1, 0.3)); for (let x = -w / 2 + 0.1; x < w / 2; x += 0.16) add(g, box(0.07, 0.72, 0.05, tint(S.a, 0.05), x, 0.1, 0.3)); return g; }
  for (let i = 0; i < doors; i++) { const x = -w / 2 + (i + 0.5) * dw; if (front === 'shaker') add(g, box(dw - 0.17, 0.55, 0.012, tint(color, -0.03), x, 0.2, 0.312)); if (drawers && i === 0) for (let k = 0; k < 3; k++) add(g, box(dw - 0.05, 0.22, 0.02, tint(color, 0.04), x, 0.13 + k * 0.245, 0.295), handle(S, x, 0.27 + k * 0.245, 0.31)); else add(g, box(dw - 0.05, 0.7, 0.02, S.tier === 0 && i === 1 ? tint(color, -0.05) : tint(color, 0.04), x, 0.13, 0.295), handle(S, x + (i % 2 ? -1 : 1) * dw * 0.2, 0.74, 0.31, 0.1)); }
  return g;
}
export function uppers(S, w, color, open = false, front = 'panel') { const rng = fork(S), n = max(1, Math.round(w / 0.55)), dw = w / n, g = group(); if (open) { for (const y of [0, 0.42]) { add(g, box(w, 0.045, 0.28, S.wood, 0, y, 0.14)); for (let x = -w / 2 + 0.12; x < w / 2 - 0.05; x += range(rng, 0.36, 0.46)) add(g, at(pick(rng, [() => jar(pick(rng, [PAL.honey, PAL.clay, PAL.sage, PAL.cream])), () => P.mug(pick(rng, [S.a, S.b, S.c])), () => bottle(pick(rng, [PAL.pine, PAL.wine, PAL.honey])), () => group(...[0, 1].map(i => cyl(0.085, 0.07, 0.045, i % 2 ? PAL.white : S.c, 0, i * 0.05, 0, 7)))])(), x, y + 0.045, 0.14)); } return g; }
  add(g, box(w, 0.75, 0.32, color, 0, 0, 0.16), box(w + 0.04, 0.05, 0.36, tint(color, 0.05), 0, 0.75, 0.17)); for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * dw; if (front === 'flat') add(g, box(dw - 0.018, 0.72, 0.02, i % 3 === 1 ? tint(color, 0.02) : color, x, 0.02, 0.325)); else add(g, box(dw - 0.05, 0.68, 0.02, tint(color, 0.04), x, 0.035, 0.325), front === 'glass' && box(dw - 0.18, 0.5, 0.01, 0xbfd6d8, x, 0.12, 0.338), handle(S, x + (i % 2 ? -1 : 1) * dw * 0.3, 0.1, 0.34, 0.03, 0.12)); } return g; }
export function stove(S) {
  const c = S.tier === 2 ? PAL.navy : S.tier === 1 ? PAL.white : 0xcfc4a8, g = group(box(0.72, 0.9, 0.62, c), box(0.74, 0.04, 0.66, PAL.char, 0, 0.9, 0), box(0.56, 0.36, 0.02, PAL.ink, 0, 0.28, 0.31), box(0.44, 0.22, 0.012, 0xf0a050, 0, 0.35, 0.318, { glow: S.lit ? 0.8 : 0.25 }), box(0.56, 0.035, 0.05, PAL.steel, 0, 0.68, 0.33), box(0.72, 0.2, 0.05, c, 0, 0.94, -0.3));
  for (let i = 0; i < 4; i++) add(g, coin(0.028, 0.03, S.tier === 2 ? PAL.mustard : PAL.steel, -0.24 + i * 0.16, 0.8, 0.31, 7), cyl(0.09, 0.1, 0.02, PAL.ink, i % 2 ? 0.17 : -0.17, 0.94, i < 2 ? -0.14 : 0.15, 8));
  add(g, cyl(0.12, 0.11, 0.16, S.a, 0.17, 0.96, -0.12, 10), cyl(0.03, 0.03, 0.03, PAL.char, 0.17, 1.13, -0.12, 6), cyl(0.13, 0.1, 0.05, PAL.char, -0.17, 0.96, 0.14, 10), beam([-0.17, 1, 0.2], [-0.3, 1.02, 0.42], 0.03, PAL.walnut)); return g;
}
export function kettle(c) { return group(cyl(0.07, 0.11, 0.15, c, 0, 0, 0, 8), ball(0.02, PAL.char, 0, 0.17, 0, 0), beam([0.09, 0.05, 0], [0.18, 0.13, 0], 0.03, c), beam([-0.08, 0.14, 0], [0, 0.24, 0], 0.018, PAL.char), beam([0, 0.24, 0], [0.08, 0.14, 0], 0.018, PAL.char)); }
export function stool(S, c = S.a) { return group(cyl(0.18, 0.17, 0.06, c, 0, 0.6, 0, 9), ...[0, 1, 2, 3].map(i => { const a = i * HALF + 0.78; return beam([cos(a) * 0.12, 0.6, sin(a) * 0.12], [cos(a) * 0.2, 0, sin(a) * 0.2], 0.035, S.wood); }), box(0.24, 0.025, 0.025, S.wood, 0, 0.24, 0.14)); }
export const roundTable = (r, c, h = 0.74) => group(cyl(r, r, 0.05, c, 0, h - 0.05, 0, 14), cyl(0.06, 0.08, h - 0.08, mix(c, PAL.ink, 0.2), 0, 0.03, 0, 7), cyl(0.12, r * 0.55, 0.06, mix(c, PAL.ink, 0.2), 0, 0, 0, 8));
/** Dining chair in three qualities. Seat 0.46, faces +z. */
export function seat(S, i = 0, kind = S.home ? S.fam('chair') : ['mixed', 'spindle', 'parsons'][S.tier]) {
  if (kind === 'ladder') return group(box(0.44, 0.05, 0.42, 0xd9bd8e, 0, 0.41, 0), ...[-1, 1].flatMap(x => [box(0.05, 1, 0.05, S.wood, x * 0.2, 0, -0.2), box(0.05, 0.42, 0.05, S.wood, x * 0.2, 0, 0.18)]), ...[0.56, 0.72, 0.88].map(y => box(0.38, 0.07, 0.025, S.wood, 0, y, -0.2)), box(0.38, 0.03, 0.03, S.wood, 0, 0.18, 0.18));
  if (kind === 'shell') { const c = [S.a, PAL.white, S.b, S.c][i % 4]; return group(box(0.46, 0.05, 0.44, c, 0, 0.41, 0), rot(box(0.44, 0.4, 0.05, c, 0, 0.45, -0.2), -0.16), ...[-1, 1].flatMap(x => [beam([x * 0.1, 0.41, 0.1], [x * 0.21, 0, 0.21], 0.032, S.wood), beam([x * 0.1, 0.41, -0.1], [x * 0.21, 0, -0.21], 0.032, S.wood)])); }
  if (kind === 'metal') { const c = i % 3 === 1 ? S.a : 0x596066; return group(box(0.42, 0.035, 0.42, i % 2 ? S.wood : c, 0, 0.425, 0), ...[-1, 1].flatMap(x => [beam([x * 0.17, 0.43, 0.17], [x * 0.21, 0, 0.22], 0.032, c), beam([x * 0.17, 0.43, -0.17], [x * 0.21, 0, -0.22], 0.032, c), beam([x * 0.18, 0.44, -0.18], [x * 0.16, 0.86, -0.24], 0.032, c)]), box(0.4, 0.13, 0.03, c, 0, 0.76, -0.23)); }
  if (kind === 'mixed') return P.chair({ color: [S.wood, S.b, PAL.stone, S.a][i % 4] }); // nothing matches
  if (kind === 'spindle') return group(cyl(0.24, 0.22, 0.05, S.wood, 0, 0.41, 0, 9), ...[-1, 1].flatMap(x => [beam([x * 0.14, 0.42, 0.12], [x * 0.2, 0, 0.2], 0.04, S.wood), beam([x * 0.14, 0.42, -0.12], [x * 0.2, 0, -0.2], 0.04, S.wood)]), ...[-0.16, -0.05, 0.05, 0.16].map(x => box(0.028, 0.44, 0.028, S.wood, x, 0.45, -0.2)), box(0.44, 0.09, 0.04, S.wood, 0, 0.87, -0.2), cyl(0.2, 0.2, 0.03, S.a, 0, 0.45, 0, 9));
  return group(box(0.5, 0.12, 0.48, S.b, 0, 0.36, 0), rot(box(0.5, 0.66, 0.09, S.b, 0, 0.46, -0.21), -0.08), ...legs(0.46, 0.44, 0.38, 0.05, S.wood), box(0.4, 0.5, 0.02, tint(S.b, 0.05), 0, 0.54, -0.16));
}
export function towel(c, w = 0.36, h = 0.6) { return group(roll(0.015, w + 0.14, PAL.steel, 0, h, 0.07, 6), box(w, h, 0.05, c, 0, 0, 0.075), box(w + 0.004, 0.05, 0.054, tint(c, 0.1), 0, h * 0.18, 0.075)); }
const mirrorPane = (S, w, h) => group(box(w + 0.09, h + 0.09, 0.05, S.tier === 2 ? PAL.mustard : S.wood, 0, -0.045, 0.02), box(w, h, 0.02, mix(0xd6e6e4, S.wall, 0.25), 0, 0, 0.045, { glow: 0.15 }), rot(box(0.06, h * 0.7, 0.012, PAL.white, -w * 0.18, h * 0.16, 0.052), 0, 0, -0.45), rot(box(0.03, h * 0.5, 0.012, PAL.white, -w * 0.02, h * 0.2, 0.052), 0, 0, -0.45));
const loc = (x, z, ry, lx, lz) => [x + lx * cos(ry) + lz * sin(ry), z - lx * sin(ry) + lz * cos(ry)];
const doorTo = S => P.door({ color: S.tier === 0 ? tint(S.wall, -0.12) : S.tier === 1 ? S.wood : PAL.white });

/* ───────────────────────────── 4. The life that shows ───────────────────────────── */

/** The keepsakes of this life that belong to one room (every room has its own share), then ordinary shelf things. */
export function mementos(S, { w = 1, room = 0, gap = 0.28, deep = 0 } = {}) {
  const g = group(), n = max(1, Math.floor(w / gap)), r = S.sub(40 + room), mine = [...S.keep].reverse().filter((_, i) => i % 7 === room % 7).slice(-n);
  const plain = [() => P.bookStack(r, 3), () => flowers(r, { pot: S.a, h: 0.16, n: 4 }), () => jar(S.c), () => photo(r, { w: 0.18, h: 0.22, n: 1 }), () => at(P.plant({ h: 0.4, pot: S.b }), 0, 0, 0, 0, 0.7), () => candle(S, 0.12), () => bottle(PAL.teal, 0.2)];
  for (let i = 0; i < n; i++) { const f = pick(r, plain), turn = range(r, -0.25, 0.25), k = mine[i], o = (k && safe(() => keepsake(k, S.sub(400 + i + room * 20)))) || f(); add(g, at(o, -w / 2 + (i + 0.5) * w / n, 0, deep, turn)); }
  return g;
}
/** Wall shelf with keepsakes; origin on the wall face. */
export const memoryShelf = (S, o = {}) => { const w = o.w ?? 1.1; return group(box(w + 0.1, 0.04, 0.27, S.wood, 0, 0, 0.14), ...[-1, 1].map(s => box(0.03, 0.12, 0.18, S.metal, s * w * 0.36, -0.12, 0.1)), at(mementos(S, { ...o, w }), 0, 0.04, 0.15)); };
export const gear = (S, id = S.hob, skill = S.hobSkill) => id ? safe(() => hobbyGear(id, { skill, rng: S.sub(60 + id) })) : null;
export const laundry = S => { const r = S.sub(33); return group(basket(S, 0.26), ...[0, 1, 2, 3].map(i => rot(box(range(r, 0.2, 0.34), 0.08, range(r, 0.2, 0.3), pick(r, [S.a, S.b, S.c, PAL.white]), range(r, -0.08, 0.08), 0.34 + i * 0.05, 0), 0, r() * 3, range(r, -0.2, 0.2))), rot(box(0.3, 0.05, 0.22, S.c, 0.38, 0, 0.1), 0, 0.6)); };
export function heap(S, k = 0) { // what a bad month leaves on a floor
  const r = S.sub(34 + k); return [() => group(...[0, 1, 2, 3, 4].map(i => rot(box(range(r, 0.22, 0.42), 0.07, range(r, 0.2, 0.34), pick(r, [S.a, S.b, S.c, PAL.navy, PAL.cream]), range(r, -0.2, 0.2), i * 0.035, range(r, -0.12, 0.12)), 0, r() * 3, range(r, -0.12, 0.12)))),
    () => group(...[0, 1, 2].map(i => at(box(0.36, 0.05, 0.36, 0xc79a68), 0, i * 0.052, 0, r() * 0.7)), at(P.mug(S.a), 0.3, 0, 0.1), at(bottle(PAL.pine, 0.24), -0.3, 0, 0.1), at(cyl(0.035, 0.035, 0.12, PAL.coral, 0, 0, 0, 7), 0.36, 0, -0.08)),
    () => group(papers(r, 6), at(papers(r, 4), 0.3, 0, 0.15), at(P.bookStack(r, 4), -0.32, 0, 0))][k % 3]();
}
/** What the children of the house leave about; it grows up with them. */
export function kidThings(S) {
  const r = S.sub(32), young = S.age < 13 || S.age < 42; if (!(S.kids || S.age < 18 || S.st.grandchildren)) return null;
  if (young || S.st.grandchildren && S.age > 58) { const t = toys(S, 5); return group(at(t[1], 0, 0, -0.1, 0.2), at(t[r() < 0.5 ? 3 : 0], 0.15, 0, 0.32, 0.4), at(t[2], -0.42, 0, 0.15)); }
  return group(at(box(0.32, 0.42, 0.2, S.a), 0, 0, -0.1, 0.3), at(box(0.24, 0.2, 0.06, tint(S.a, 0.06)), 0.03, 0.06, 0.02, 0.3), at(toyBall(PAL.clay, 0.13), 0.42, 0, 0.1), at(shoes(PAL.white), -0.35, 0, 0.15, 0.6)); // school bag years
}
/** One prop for a free spot of about 1 x 0.6 m. When this life has nothing for it, something modest or nothing. */
export function corner(S, kind, x, z, ry = 0) {
  if (kind === 'gear' && /^(fix_something|wood_chair|hobby_woodwork)$/.test(S.scene)) return null;      // the work stands here
  const small = () => P.plant({ h: 0.9, pot: S.b, leaf: PAL.sage }), o = { gear: () => gear(S) || small(), gear2: () => gear(S, S.hob2, 25), pet: () => petCorner(S), kids: () => kidThings(S), plant: () => P.plant({ h: 1.3, pot: S.a }),
    laundry: () => S.mess > 0.25 ? laundry(S) : null, mess: () => S.mess > 0.4 ? heap(S, 0) : null, boxes: () => S.mess > 0.4 ? heap(S, 1) : null, papers: () => S.mess > 0.5 ? heap(S, 2) : null }[kind](); if (o) S.put(o, x, 0, z, ry); return o;
}
export const pumpkin = (r = 0.18, face = false, lit = false) => group(...[0, 1, 2, 3, 4].map(i => { const b = ball(r * 0.62, i % 2 ? 0xd9803a : 0xe08a3c, cos(i * 1.257) * r * 0.45, r * 0.6, sin(i * 1.257) * r * 0.45, 0); return b; }), cyl(0.02, 0.03, 0.09, PAL.moss, 0, r * 1.1, 0, 5), face && [-0.45, 0.45].map(x => tri(r * 0.32, r * 0.3, 0.02, PAL.butter, x * r, r * 0.7, r * 0.98, { glow: lit ? 1.3 : 0.3 })), face && box(r * 0.9, r * 0.16, 0.02, PAL.butter, 0, r * 0.36, r * 0.98, { glow: lit ? 1.3 : 0.3 }));
export const balloon = (c, h = 1.6) => group(ball(0.17, c, 0, h, 0, 1), box(0.01, h - 0.15, 0.01, PAL.cream, 0, 0, 0));
export function present(c, r, s = 0.3) { return group(box(s, s * 0.7, s, c), box(s * 0.16, s * 0.72, s * 1.02, r), box(s * 1.02, s * 0.72, s * 0.16, r), box(s * 0.35, 0.05, s * 0.12, r, 0, s * 0.7, 0)); }
/** The feast of the week. garland: [x, y, w] on the back wall; tree: [x, z, h]; floor: free spots [x, z]; top: [x, y, z] on furniture. */
export function festive(S, { garland, tree, floor = [], top } = {}) {
  const k = S.holiday, { put, B } = S; if (!k) return false;
  const swag = (cs, f) => { if (!garland) return; const [x, y, w] = garland, g = group(), n = Math.round(w / 0.3); let p = null; for (let i = 0; i <= n; i++) { const u = i / n, q = [-w / 2 + u * w, -0.12 * sin(((u * 3) % 1) * PI), 0]; if (p) add(g, beam(p, q, k === 'xmas' ? 0.07 : 0.012, cs[0])); add(g, f(cs[1 + i % (cs.length - 1)], q)); p = q; } put(g, x, y, B + 0.07); };
  if (k === 'xmas') { swag([PAL.pine, PAL.coral, PAL.butter, PAL.wine], (c, q) => ball(0.045, c, q[0], q[1] - 0.05, 0.03, 0, { glow: S.lit ? 0.9 : 0.3 })); if (tree) put(xmasTree(S, tree[2] ?? (S.tier === 0 ? 1.4 : 2.1)), tree[0], 0, tree[1]); if (/gifts/.test(S.scene)) for (const [i, [x, z]] of floor.entries()) put(group(present(S.a, PAL.cream), rot(box(0.5, 0.012, 0.35, S.c, 0.35, 0, 0.1), 0, 0.5), rot(box(0.3, 0.08, 0.2, PAL.wine, -0.3, 0, 0.1), 0, 1)), x, 0, z, i); }
  if (k === 'halloween') { swag([PAL.char, 0xe08a3c, PAL.ink, PAL.plum], (c, q) => rot(tri(0.17, 0.2, 0.012, c, q[0], q[1], 0), PI)); for (const [i, [x, z]] of floor.entries()) put(pumpkin(i ? 0.15 : 0.22, true, S.lit), x, 0, z, i ? 0.4 : -0.1); if (top) put(pumpkin(0.12, true, S.lit), ...top); }
  if (k === 'harvest') { swag([PAL.bark, PAL.honey, PAL.clay, PAL.mustard, PAL.brick], (c, q) => rot(box(0.1, 0.1, 0.012, c, q[0], q[1] - 0.05, 0), 0, 0, 0.78)); if (floor[0]) put(group(pumpkin(0.2), at(pumpkin(0.13), 0.33, 0, 0.1), rot(cyl(0.03, 0.09, 0.4, 0xd9b45a, -0.28, 0, 0, 6), 0, 0, 0.15)), floor[0][0], 0, floor[0][1]); if (top) put(group(pumpkin(0.1), at(pumpkin(0.07), 0.2, 0, 0.05)), ...top); }
  if (k === 'spring') { swag([PAL.cream, PAL.butter, PAL.mint, PAL.rose, PAL.sky], (c, q) => ball(0.05, c, q[0], q[1] - 0.05, 0, 1)); if (top) put(group(cyl(0.16, 0.11, 0.1, PAL.sand, 0, 0, 0, 9), ...[0, 1, 2, 3].map(i => ball(0.05, [PAL.coral, PAL.butter, PAL.mint, PAL.lilac][i], cos(i * 1.6) * 0.07, 0.11, sin(i * 1.6) * 0.07, 1))), ...top); }
  if (k === 'valentine') { swag([PAL.wine, PAL.coral, PAL.rose], (c, q) => group(rot(box(0.09, 0.09, 0.012, c, q[0], q[1] - 0.11, 0), 0, 0, PI / 4), coin(0.045, 0.012, c, q[0] - 0.035, q[1] - 0.02, 0, 8), coin(0.045, 0.012, c, q[0] + 0.035, q[1] - 0.02, 0, 8))); if (top) put(flowers(S.sub(36), { pot: PAL.wine, n: 8 }), ...top); }
  if (k === 'birthday') { swag([PAL.cream, S.a, S.b, S.c, PAL.butter], (c, q) => rot(tri(0.2, 0.24, 0.012, c, q[0], q[1], 0), PI)); const n = /alone/.test(S.scene) ? 1 : 3; for (const [x, z] of floor.slice(0, 2)) for (let i = 0; i < n; i++) put(balloon([S.a, S.b, PAL.butter][i], 1.5 + i * 0.22), x + (i - 1) * 0.16, 0, z + (i % 2) * 0.12); }
  return true;
}
/** The dish and the drink in front of somebody at (x, z) who faces ry. False when nothing is served. */
export function serve(S, x, y, z, ry = 0, { drink = true, side = 0.21 } = {}) {
  const m = S.ctx.meal; if (!m) return false;
  const cup = m.meal === 'drink' || m.look?.vessel === 'mug' || m.look?.vessel === 'glass', d = safe(() => cup ? makeDrink(m) : makeDish(m)); if (d) S.put(d, x, y, z, ry);
  if (drink && !cup && m.drink) { const c = safe(() => makeDrink(m)), [u, v] = loc(x, z, ry, side, 0.08); if (c) S.put(c, u, y, v, ry); }
  if (m.look?.steam && !S.hot) { S.hot = true; steam(S, x, y + 0.1, z, { n: 2, r: 0.045, h: 0.38 }); }
  return true;
}
/** Everybody at the table gets the same meal; nobody eats, nobody gets a plate. seats: [x, z, ry]. */
export function setTable(S, seats, y, reach = 0.46, n = S.diners) {
  const eat = S.ctx.meal || S.scene === '' || /eat|breakfast|lunch|dinner|brunch/.test(S.scene), r = S.sub(37); if (!eat) return;
  for (const [x, z, ry = 0] of seats.slice(0, max(1, n))) { const [u, v] = loc(x, z, ry, 0, reach); if (!serve(S, u, y, v, ry)) { S.put(plate(pick(r, [PAL.clay, PAL.mustard, 0xb98a5a]), S.tier === 0 ? pick(r, [PAL.white, PAL.mint, PAL.butter]) : PAL.white), u, y, v); const [p, q] = loc(x, z, ry, 0.2, reach + 0.06); S.put(cyl(0.035, 0.03, 0.1, S.b, 0, 0, 0, 7), p, y, q); } }
}
/** Something for the middle of a table: the game of the evening, flowers of the season, fruit. */
export function centre(S, x, y, z) {
  const r = S.sub(38), k = S.holiday;
  if (/game_night/.test(S.scene)) return S.put(group(box(0.62, 0.02, 0.62, S.c), box(0.5, 0.022, 0.5, PAL.cream), ...Array.from({ length: 10 }, (_, i) => box(0.09, 0.026, 0.09, [S.a, S.b, PAL.mustard][i % 3], cos(i * 0.628) * 0.19, 0, sin(i * 0.628) * 0.19)), ...[0, 1, 2, 3].map(i => cone(0.025, 0.08, [PAL.coral, PAL.teal, PAL.butter, PAL.ink][i], cos(i * 1.7) * 0.2, 0.025, sin(i * 1.7) * 0.2, 6)), box(0.04, 0.04, 0.04, PAL.white, 0.02, 0.022, 0.03), box(0.15, 0.03, 0.2, PAL.wine, 0.42, 0, 0.1)), x, y, z, 0.1);
  if (/power_outage/.test(S.scene)) return S.put(group(...[0, 1, 2, 3].map(i => at(candle({ ...S, lit: true }, 0.1 + i * 0.04), (i - 1.5) * 0.14, 0, (i % 2) * 0.1))), x, y, z);
  if (k === 'xmas') return S.put(group(...Array.from({ length: 10 }, (_, i) => ball(0.055, i % 3 ? PAL.pine : PAL.leaf, cos(i * 0.628) * 0.17, 0.04, sin(i * 0.628) * 0.17, 0)), ...[0, 1, 2].map(i => at(candle(S, 0.12), cos(i * 2.1) * 0.12, 0.03, sin(i * 2.1) * 0.12))), x, y, z);
  if (k === 'halloween' || k === 'harvest') return S.put(group(pumpkin(0.11, k === 'halloween', S.lit), at(pumpkin(0.07), 0.2, 0, 0.04)), x, y, z);
  return S.put(S.phase.blossom > 0.5 || S.phase.heat > 0.6 && r() < 0.6 || r() < 0.3 ? flowers(r, { pot: S.b, h: 0.26, n: 6 }) : fruitBowl(r), x, y, z);
}
/** Turning fan for hot days. */
export function fan(S) { const b = live(group(...[0, 1, 2, 3].map(i => rot(box(0.1, 0.17, 0.012, PAL.fog, 0, 0.03, 0), 0, 0, i * HALF)))); S.anim.push(t => { b.rotation.z = t * 9; }); return group(cyl(0.14, 0.17, 0.04, S.b, 0, 0, 0, 9), cyl(0.02, 0.02, 0.9, S.b, 0, 0, 0, 6), at(b, 0, 1.0, 0.07), coin(0.06, 0.1, S.b, 0, 1.0, -0.02, 8), ...Array.from({ length: 9 }, (_, i) => beam([cos(i * 0.698) * 0.22, 1 + sin(i * 0.698) * 0.22, 0.08], [cos(i * 0.698 + 0.698) * 0.22, 1 + sin(i * 0.698 + 0.698) * 0.22, 0.08], 0.014, PAL.steel))); }
/** Umbrella and boots by the door, with the weather still on them. */
export function weatherGear(S) { const wt = S.ctx.weather, wet = wt === 'rain' || S.ctx.wet > 0.4, sn = S.snow > 0.2 || wt === 'snow'; return group((wet || sn) && disc(0.42, sn ? 0xdfe8ec : 0x8fa6ae, 0, 0.05, 0.1, 9), cyl(0.13, 0.11, 0.45, S.c, 0, 0.01, 0, 8), beam([0, 0.1, 0], [0.09, 0.85, 0], 0.03, PAL.navy), beam([0, 0.1, 0], [-0.08, 0.8, 0.05], 0.03, PAL.wine), (wet || sn) && at(group(...[0, 0.16].map(x => group(box(0.11, 0.3, 0.12, wet ? PAL.mustard : S.a, x, 0, 0), box(0.11, 0.09, 0.24, wet ? PAL.mustard : S.a, x, 0, 0.06)))), 0.34, 0.01, 0.1, -0.3), S.phase.heat > 0.6 && at(group(cyl(0.2, 0.2, 0.02, PAL.butter, 0, 0, 0, 10), cyl(0.1, 0.12, 0.1, PAL.butter, 0, 0.02, 0, 9)), 0.4, 0, 0)); }
/** Opening in the back wall with the next room behind it. */
export function glimpse(S, { w = 1.15, h = 2.25, arch = false } = {}) {
  const r = fork(S), c = mix(S.wall, S.lit ? 0xf0b060 : PAL.bark, S.lit ? 0.35 : 0.42), G = { glow: S.lit ? 0.45 : 0.02 }, t = S.tier === 0 ? tint(S.wall, -0.1) : S.arch?.couch === 'log' ? S.wood : PAL.white, dk = k => mix(k, c, 0.45);
  return group(box(w + 0.24, h + 0.12, 0.05, t, 0, 0, 0.02), arch && coin(w / 2 + 0.12, 0.05, t, 0, h, -0.005, 14), arch && coin(w / 2, 0.053, c, 0, h, 0, 14, G), box(w, h, 0.04, c, 0, 0, 0.035, G), box(w, 0.32, 0.01, dk(S.floor), 0, 0, 0.056, G), box(w * 0.36, 0.95, 0.012, dk(S.wood), w * 0.24 * (r() < 0.5 ? -1 : 1), 0.18, 0.06, G), box(0.32, 0.24, 0.012, dk(S.a), 0, 1.45, 0.058, G), coin(0.12, 0.012, S.lit ? PAL.glow : dk(PAL.butter), w * 0.2, 1.2, 0.064, 9, { glow: S.lit ? 1.1 : 0.05 }));
}
export function woodStove(S) { // cast iron, pipe up the wall
  const on = S.season === 0 || S.lit && S.season === 3, g = group(box(1.3, 0.05, 0.95, PAL.stone), box(0.66, 0.56, 0.5, PAL.char, 0, 0.2, 0), box(0.74, 0.05, 0.58, PAL.ink, 0, 0.76, 0), ...legs(0.6, 0.44, 0.2, 0.06, PAL.ink), box(0.4, 0.3, 0.02, on ? 0xf08a3c : 0x2a2624, 0, 0.34, 0.255, { glow: on ? 1.1 : 0 }), box(0.03, 0.3, 0.03, PAL.char, 0, 0.34, 0.262), cyl(0.08, 0.08, 2.3, PAL.ink, 0, 0.8, -0.05, 8), cyl(0.1, 0.1, 0.04, PAL.char, 0, 1.6, -0.05, 8), at(kettle(S.a), 0.12, 0.81, 0.08));
  for (let i = 0; i < 6; i++) add(g, rot(cyl(0.055, 0.055, 0.36, i % 2 ? PAL.bark : 0xa07850, 0.52 + (i % 3) * 0.12 - (i > 2 ? -0.05 : 0), 0.1 + (i > 2 ? 0.1 : 0), -0.2, 6), HALF)); return g;
}
export const books = (S, o) => P.shelf({ rng: fork(S), color: S.wood, ...o });
export function monitor(S, w = 0.66) { return group(box(w, w * 0.58, 0.035, PAL.ink, 0, 0.13, 0), box(w - 0.05, w * 0.58 - 0.05, 0.02, PAL.screen, 0, 0.155, 0.012, { glow: 0.85 }), box(0.06, 0.14, 0.05, PAL.ink), box(0.24, 0.02, 0.17, PAL.ink)); }
export function officeChair(c, hi = false) { return group(cyl(0.05, 0.05, 0.3, PAL.char, 0, 0.12, 0, 6), ...[0, 1, 2, 3, 4].map(i => beam([0, 0.12, 0], [cos(i * 1.257) * 0.28, 0.03, sin(i * 1.257) * 0.28], 0.045, PAL.char)), box(0.5, 0.09, 0.48, c, 0, 0.38, 0), rot(box(0.48, hi ? 0.85 : 0.52, 0.08, c, 0, 0.5, -0.24), -0.1)); }
export const beanbag = c => group(cyl(0.42, 0.5, 0.3, c, 0, 0, 0, 9), ball(0.35, tint(c, 0.03), 0, 0.3, -0.13, 1));
export const pouf = (S, c = S.c) => group(cyl(0.3, 0.32, 0.36, c, 0, 0, 0, 10), cyl(0.31, 0.3, 0.07, tint(c, 0.06), 0, 0.36, 0, 10));
export function telly(S) { // the set of the house, by wealth; on a console, faces +z
  const g = group(at(dresser(S, { w: S.tier === 2 ? 1.9 : 1.35, h: 0.5, rows: 1, cols: 3 }), 0, 0, 0));
  if (S.tier) add(g, at(P.tv({ w: S.tier === 2 ? 1.7 : 1.15 }), 0, 0.62, 0)); else add(g, at(group(box(0.78, 0.6, 0.5, 0x6d5442), box(0.56, 0.44, 0.02, PAL.screen, -0.06, 0.08, 0.255, { glow: S.lit ? 1 : 0.6 }), box(0.03, 0.03, 0.03, PAL.butter, 0.31, 0.4, 0.26), beam([0, 0.6, 0], [-0.22, 1.05, 0], 0.012, PAL.steel), beam([0, 0.6, 0], [0.22, 1.05, 0], 0.012, PAL.steel)), 0, 0.55, 0)); return g;
}
export function lowTable(S, w = 1.2) { return S.tier === 0 ? group(cardboard(S.sub(39), 0.62, false), box(w * 0.8, 0.04, 0.56, S.wood, 0, 0.42, 0)) : S.arch?.kit === 'steel' || S.arch?.kit === 'open' ? group(box(w, 0.09, 0.62, tint(S.wood, 0.03), 0, 0.34, 0), ...[-1, 1].flatMap(x => [-1, 1].map(z => rot(cyl(0.08, 0.08, 0.05, PAL.char, x * w * 0.38, 0.08, z * 0.2 - 0.02, 9), HALF))), box(w - 0.1, 0.18, 0.5, tint(S.wood, -0.05), 0, 0.16, 0)) : S.tier === 2 ? group(box(w + 0.1, 0.05, 0.68, 0xe8e2d6, 0, 0.39, 0), ...legs(w, 0.58, 0.39, 0.05, PAL.mustard)) : P.table({ w, d: 0.6, h: 0.44, color: S.wood }); }
export const LOW = S => S.tier === 0 ? 0.46 : S.arch?.kit === 'steel' || S.arch?.kit === 'open' ? 0.43 : 0.44;
/** The evidence of living on a low table, or the meal eaten from it. seat: where the star sits. */
export function onLowTable(S, x, z, ry = 0, seat = null) {
  const T = S.local(x, z, ry), y = LOW(S), r = S.sub(35), fed = seat && S.ctx.meal; if (fed) serve(S, seat[0], y, seat[1], seat[2] ?? 0, { side: 0.18 }); else T(P.mug(S.a), -0.32, y, 0.08); if (S.pair && S.age >= 18) T(P.mug(S.b), 0.06, y, 0.2);
  T(P.bookStack(r, 3), 0.36, y, -0.1); T(book(S.b, true), 0.2, y, 0.16, 0.3); T(box(0.05, 0.025, 0.17, PAL.ink), 0.48, y, 0.15, 0.6); if (S.mess > 0.45) { T(P.mug(S.c), -0.44, y, -0.16); T(papers(r, 3), 0, y, -0.12); T(P.mug(S.b), 0.06, y, -0.2); }
}
/** The vehicle of the day (faces +x); null when this life has none. */
export function vehicle(S) {
  const c = S.ctx, v = c.vehicle || (Array.isArray(c.vehicles) && !c.vehicles.length ? null : { type: ['wagon', 'hatchback', 'sports'][S.tier], color: [PAL.rust, S.b, PAL.coral][S.tier], wear: S.tier ? 0.1 : 0.8 });
  return v && { type: v.type, two: /bike|scooter|bicycle/.test(v.type), model: safe(() => makeVehicle(v, { night: S.lit })) || group() };
}
/** Boxes, bills and forts: what single scenes need. spots: free floor [x, z]. */
export function sceneBits(S, spots = []) {
  const { put } = S, r = S.sub(50), at_ = i => spots[i % spots.length] || [2, 1];
  if (/moving|first_apartment|sell_home|divorce|new_home|housewarming/.test(S.scene)) spots.forEach(([x, z], i) => put(group(cardboard(r, 0.6), i % 2 && at(cardboard(r, 0.45), 0.03, 0.45, 0, 0.3)), x, 0, z, i * 0.4));
  if (/build_fort/.test(S.scene)) put(group(rot(box(1.5, 0.03, 1.1, S.a, 0, 0.95, 0), 0.12, 0, 0.05), rot(box(0.03, 0.95, 1.1, tint(S.a, -0.04), -0.76, 0, 0), 0, 0, 0.06), at(cushion(S.c), 0.4, 0, 0.2), at(cushion(S.b), 0, 0, -0.1), box(0.05, 0.95, 0.05, S.wood, 0.72, 0, 0.5), box(0.05, 0.95, 0.05, S.wood, 0.72, 0, -0.5)), ...swap(at_(0), 0));
  if (/burglary/.test(S.scene)) spots.forEach(([x, z], i) => put(i % 2 ? group(rot(box(0.5, 0.2, 0.4, S.wood), 0.3, 0.4, 0.2), at(papers(r, 4), 0.4, 0, 0.2)) : heap(S, i), x, 0, z, i));
  if (/photos|memoir/.test(S.scene)) put(group(box(0.36, 0.28, 0.26, PAL.wine), ...[0, 1, 2, 3].map(i => at(rot(photo(r, { n: 1, w: 0.2, h: 0.16, frame: PAL.white }), -HALF), (i - 1.5) * 0.26, 0.03, 0.42 + (i % 2) * 0.14))), ...swap(at_(0), 0));
}

/* ───────────────────────────── 5. Sets ───────────────────────────── */

const CAM = { pos: [1.8, 2.9, 9.9], look: [0, 1.12, -0.5], fov: 26 };
const warm = (x, y, z, intensity = 7, distance = 7, color = 0xffb870) => ({ x, y, z, color, intensity, distance });
const coats = (S, w = 1.2) => { const r = S.sub(20), n = 2 + min(3, S.kids + (S.pair ? 1 : 0)), bulky = S.season === 0 || S.season === 3; return group(box(w, 0.12, 0.05, S.wood), ...Array.from({ length: n }, (_, i) => { const k = i > 1 && S.kids ? 0.7 : 1, c = [S.b, PAL.navy, S.c, S.a, PAL.mustard][i]; return group(box(bulky ? 0.27 : 0.2, (bulky ? 0.85 : 0.6) * k, bulky ? 0.16 : 0.09, c, 0, -0.85 * k + (bulky ? 0 : 0.2), 0), box(0.28, 0.2, bulky ? 0.18 : 0.1, tint(c, 0.04), 0, -0.2, 0)).translateX(-w / 2 + 0.15 + i * (w - 0.3) / max(1, n - 1)).translateZ(0.11).translateY(0.04); }), S.snow > 0.2 && [box(0.1, 0.5, 0.04, PAL.wine, w / 2 - 0.05, -0.45, 0.22)]); };
const shoeRow = (S, n = 3) => { const r = S.sub(21); return group(...Array.from({ length: n }, (_, i) => at(shoes(pick(r, [PAL.rust, PAL.navy, PAL.coral, PAL.char]), i === 2 && S.kids ? 0.7 : 1), (i - (n - 1) / 2) * 0.38, 0, 0, range(r, -0.4, 0.4)))); };
const consoleTable = (S, w = 1.1) => group(P.table({ w, d: 0.36, h: 0.8, color: S.wood }), at(tableLamp(S), -w * 0.32, 0.8, 0), at(group(cyl(0.11, 0.08, 0.05, S.a, 0, 0, 0, 8), box(0.05, 0.03, 0.08, PAL.mustard, 0, 0.03, 0)), 0.02, 0.8, 0.04), at(papers(S.sub(22), S.mess > 0.5 ? 9 : 3), w * 0.3, 0.8, 0, 0.3));
const frontDoor = (S, x) => { const { put, B, ctx } = S; put(P.door({ color: S.a }), x, 0, B); put(box(0.7, 0.26, 0.03, ctx.skyColor, 0, 0, 0, { glow: 0.6 }), x, 1.62, B + 0.1); put(slab(1.1, 0.6, PAL.honey, 0, 0.03, 0), x, 0, B + 0.6); put(slab(0.8, 0.34, PAL.bark, 0, 0.036, 0), x, 0, B + 0.6);
  if (S.holiday === 'xmas') put(group(...Array.from({ length: 10 }, (_, i) => ball(0.075, i % 3 ? PAL.pine : PAL.leaf, cos(i * 0.628) * 0.2, sin(i * 0.628) * 0.2, 0, 0)), box(0.14, 0.1, 0.06, PAL.wine, 0, -0.24, 0.06)), x, 1.3, B + 0.13); if (S.holiday === 'harvest' || S.holiday === 'halloween') put(group(...[0, 1, 2, 3].map(i => rot(box(0.1, 0.42, 0.04, i % 2 ? PAL.honey : PAL.mustard, 0, 0, 0), 0, 0, (i - 1.5) * 0.22))), x, 1.1, B + 0.12); };

/** Stairs along the back wall, front door beside them. */
function hallStairs(S, ctx) {
  shell(S, { w: 10, d: 5.6 }); const { rng, put, L, R, B, tier, wood } = S, n = 9, sx = R - 0.5, steps = group(), white = tier === 0 ? tint(wood, 0.02) : ['logs', 'wainscot'].includes(S.paper) ? wood : PAL.white;
  for (let i = 0; i < n; i++) { const x = 2.4 - 3.1 + i * 0.36, h = (i + 1) * 0.24; add(steps, box(0.36, h, 1.05, tint(S.wall, -0.07), x, 0, 0), box(0.4, 0.05, 1.1, wood, x - 0.01, h, 0.01), tier > 0 && box(0.4, 0.052, 0.6, S.a, x - 0.012, h, 0), box(0.045, 0.8, 0.045, white, x, h + 0.04, 0.5)); }
  add(steps, beam([-0.86, 1.1, 0.5], [2.35, 3.24, 0.5], 0.08, wood), box(0.12, 1.2, 0.12, wood, -0.92, 0, 0.5), ball(0.09, wood, -0.92, 1.25, 0.5)); if (S.s < 0) steps.scale.x = -1;
  const st = group(steps); put(st, sx - 2.2, 0, B + 0.56);
  for (let i = 0; i < 3; i++) put(photo(rng, { n: 1 + (i % 3), w: 0.34, h: 0.42, frame: tier === 2 ? PAL.mustard : wood }), sx - 2.6 + i * 0.62, 1.55 + i * 0.4, B + 0.02);
  const dx = -1.25; frontDoor(S, dx); put(box(1.1, 0.32, 0.03, ctx.skyColor, 0, 0, 0, { glow: 0.6 }), dx, 2.3, B + 0.05);
  const cx = dx - 1.35; put(coats(S), cx, 1.7, B + 0.03); put(box(1.2, 0.36, 0.36, tier === 0 ? 0xb99a6b : wood), cx, 0, B + 0.24); put(shoeRow(S), cx, 0, B + 0.6); put(weatherGear(S), dx + 0.85, 0, B + 0.3);
  put(win(S, { w: 1.3, curtain: S.c, sill: P.plant({ h: 0.4, pot: S.a }) }), L + 0.011, 1.1, -0.3, HALF); if (!S.lit) sunPatch(S, L + 1, -0.6, 1.2, 1.6, 0.5);
  put(ringRug(1.35, S.a, S.c), L + 1.75, 0, 0.75); put(armchair(S, { color: S.b }), L + 1.25, 0, 0.35, 0.75); put(P.lamp({ on: S.lit, shade: S.c }), L + 0.5, 0, -0.35); put(recordPlayer(S), L + 0.45, 0, 1.75, HALF);
  put(roundTable(0.27, wood, 0.5), L + 2.15, 0, -0.1); if (!serve(S, L + 2.15, 0.5, -0.05, 0, { drink: false })) put(P.mug(S.a), L + 2.15, 0.5, -0.05);
  put(consoleTable(S), R - 0.3, 0, 0.7, -HALF); put(mirrorPane(S, 0.6, 0.8), R - 0.01, 1.25, 0.7, -HALF); corner(S, 'plant', R - 0.45, 1.75); corner(S, 'gear2', 0.75, -1.25, -0.1); if (S.kids && S.age > 20) { put(toyBall(S.a), 3.3, 0, 0.2); put(box(0.3, 0.36, 0.16, S.a), dx + 0.72, 0, B + 0.95, 0.4); }
  put(pendant(S, { y: 2.15, color: S.a }), -0.6, 2.15, 0); festive(S, { garland: [-2.3, 2.62, 3.6], floor: [[0.0, B + 0.45], [3.1, 1.4]], top: [R - 0.3, 0.8, 1.05] }); sceneBits(S, [[2.4, 1.6], [3.3, 1.5]]);
  return S.done({ main: [0.1, 0.5, 0.15], others: [[1.35, 0.35, -0.6], [L + 1.3, 0.42, 0.75, 'sit'], [-1.4, -0.5, 0.4], [2.6, 0.9, -0.7], [-1.0, 1.4, 0.4]], lights: [{ x: -0.6, y: 2, z: 0.2, color: PAL.glow, intensity: 9, distance: 8 }, warm(L + 0.7, 1.5, 0, 6, 5)],
    camera: { ...CAM, pos: [2.4, 2.9, 9.9] }, cameras: [{ name: 'COAT CAM', pos: [-3.6, 2.2, 5.2], look: [0.6, 1, -0.8], fov: 34 }, { name: 'MIRROR CAM', lens: 'mirror', pos: [4.6, 1.7, 3], look: [-0.8, 0.95, -0.2], fov: 36 }] });
}
/** A broad staircase comes down towards us in the middle; doorways left and right. */
function hallGrand(S, ctx) {
  shell(S, { w: 10, d: 5.8, floor: S.tier === 2 ? 'tiles' : undefined }); const { put, L, R, B, tier, wood } = S, white = ['logs', 'wainscot'].includes(S.paper) ? wood : PAL.white, n = 7;
  for (let i = 0; i < n; i++) { const h = (i + 1) * 0.2, z = B + 0.17 + (n - 1 - i) * 0.3; put(box(2, h, 0.3, tint(S.wall, 0.03)), 0, 0, z); put(box(2.06, 0.045, 0.34, wood), 0, h, z + 0.01); if (tier) put(box(1.05, 0.05, 0.345, S.a), 0, h, z + 0.012); for (const s of [-1, 1]) put(box(0.05, 0.72, 0.05, white), s * 0.98, h + 0.04, z); }
  for (const s of [-1, 1]) { put(group(beam([s * 0.98, 0.98, B + 0.17 + (n - 1) * 0.3], [s * 0.98, 2.18, B + 0.2], 0.09, wood))); put(group(box(0.15, 1.1, 0.15, wood), ball(0.12, tier === 2 ? PAL.mustard : wood, 0, 1.2, 0)), s * 0.98, 0, B + 0.2 + n * 0.3); }
  put(win(S, { w: 1.5, h: 1, curtain: null }), 0, 1.75, B); put(glimpse(S, { arch: tier === 2 }), -2.55, 0, B); put(glimpse(S), 3.9, 0, B);
  put(memoryShelf(S, { w: 1, room: 1 }), 2.2, 1.45, B); put(dresser(S, { w: 1.2, h: 0.8 }), 2.2, 0, B + 0.27); put(tableLamp(S), 1.85, 0.85, B + 0.25); put(gallery(S, { n: 3, w: 1.2, h: 0.6 }), 2.2, 2.05, B + 0.01);
  put(P.door({ color: S.a }), L + 0.01, 0, 0.3, HALF); put(coats(S, 1), L + 0.03, 1.7, -1.2, HALF); put(shoeRow(S), L + 0.35, 0, -1.2, HALF); put(weatherGear(S), L + 0.4, 0, 1.4, HALF); put(slab(0.7, 1.1, PAL.honey, 0, 0.03, 0), L + 0.6, 0, 0.3);
  put(patternRug(S, { w: 3.4, d: 2 }), 0.2, 0, 1.1); put(armchair(S), R - 1, 0, -0.3, -0.85); put(P.lamp({ on: S.lit, shade: S.c }), R - 0.4, 0, -1.1); put(roundTable(0.26, wood, 0.5), R - 1.65, 0, -0.95); if (!serve(S, R - 1.65, 0.5, -0.95, 0, { drink: false })) put(book(S.a), R - 1.65, 0.5, -0.95, 0.4);
  put(consoleTable(S), R - 0.3, 0, 1.55, -HALF); put(mirrorPane(S, 0.6, 0.8), R - 0.01, 1.25, 1.55, -HALF); corner(S, 'gear2', -3.75, B + 0.45); corner(S, 'pet', L + 0.7, 2.3); put(pendant(S, { y: 2.35, r: 0.34 }), 0.1, 2.35, 0.7);
  festive(S, { garland: [0, 2.95, 4.4], tree: [-1.75, -0.7, 2.2], floor: [[1.5, 0.1], [-1.55, 0.3]], top: [2.5, 0.85, B + 0.27] }); if (S.little) put(toyBall(S.c), 1.9, 0, 1.9); sceneBits(S, [[2.6, 2], [-2.6, 2.1]]);
  return S.done({ main: [-0.35, 0.95, 0.15], others: [[0.95, 0.8, -0.55], [R - 1, -0.23, -0.85, 'sit'], [-2.3, 0.2, 0.7], [2.5, 1, -0.7], [-2.2, 1.6, 0.6]], lights: [{ x: 0.1, y: 2.1, z: 0.9, color: PAL.glow, intensity: 10, distance: 8 }, warm(R - 0.7, 1.6, -0.8, 6, 5)],
    camera: { ...CAM, pos: [1.9, 2.8, 9.9] }, cameras: [{ name: 'BANISTER CAM', pos: [1.6, 2.5, 4.6], look: [-0.8, 0.9, 0.2], fov: 36 }, { name: 'LETTERBOX CAM', lens: 'wide', pos: [-4.4, 1.2, 3.6], look: [0.6, 1.05, 0.4], fov: 36 }] });
}
/** A flat: steel door with a chain, everything on hooks, the kitchen one step away. */
function hallFlat(S, ctx) {
  shell(S, { w: 8.6, d: 4.8, h: 2.9 }); const { rng, put, L, R, B, tier, wood } = S;
  const dx = 1.0; put(group(box(1.16, 2.24, 0.07, tint(S.wall, -0.14), 0, 0, 0.03), box(0.96, 2.1, 0.07, S.a, 0, 0, 0.06), coin(0.035, 0.03, PAL.steel, 0, 1.55, 0.1, 8), box(0.1, 0.05, 0.04, PAL.steel, 0.36, 1.35, 0.1), ball(0.045, PAL.steel, 0.36, 1.02, 0.13), ...[0, 1, 2, 3].map(i => box(0.04, 0.02, 0.02, PAL.mustard, 0.32 - i * 0.045, 1.33 - i * 0.012, 0.13)), box(0.3, 0.06, 0.03, PAL.steel, 0, 0.62, 0.1)), dx, 0, B);
  put(slab(1.1, 0.6, PAL.bark, 0, 0.03, 0), dx, 0, B + 0.6); put(group(box(0.24, 0.32, 0.07, PAL.cream), box(0.1, 0.06, 0.02, PAL.char, 0, 0.22, 0.04), coin(0.02, 0.02, PAL.coral, 0, 0.08, 0.04, 7)), dx - 0.85, 1.35, B + 0.04);
  put(glimpse(S, { w: 1.7 }), -1.55, 0, B); put(coats(S, 1.3), 2.75, 1.7, B + 0.03); put(group(box(1.3, 0.05, 0.36, wood, 0, 0.42, 0), box(1.3, 0.04, 0.34, wood, 0, 0.12, 0), ...legs(1.3, 0.34, 0.42, 0.05, wood)), 2.75, 0, B + 0.24); put(shoeRow(S), 2.75, 0.17, B + 0.26); put(shoeRow(S, 2), 2.6, 0, B + 0.65); put(weatherGear(S), R - 0.4, 0, B + 0.95);
  put(bicycle(S.b, 0.34), L + 0.2, 1.25, 0.55, HALF); put(group(box(0.06, 0.05, 0.3, PAL.char), box(0.06, 0.3, 0.05, PAL.char, 0, -0.15, -0.14)), L + 0.17, 1.72, 0.5, HALF);   // bicycle on the wall: floor space is expensive
  put(books(S, { w: 0.9, h: 2.1, rows: 5 }), L + 0.55, 0, B + 0.2); put(memoryShelf(S, { w: 1.1, room: 1 }), R - 0.01, 1.5, 0.35, -HALF); put(consoleTable(S, 1), R - 0.3, 0, 0.35, -HALF); put(patternRug(S, { w: 3.4, d: 1.4 }), 0, 0, 0.55);
  put(gallery(S, { n: 2, w: 0.8, h: 0.4 }), 0.0, 1.85, B + 0.01); put(cardboard(rng, 0.5), L + 0.5, 0, 0.6, 0.2); put(papers(S.sub(23), 3), dx + 0.1, 0.045, B + 0.65); put(group(at(pouf(S), 0, 0, 0)), -2.7, 0, 0.35); corner(S, 'gear2', L + 0.7, 1.75, 0.6); put(pendant(S, { y: 2.2, top: 2.9 }), 0.1, 2.2, 0.2);
  festive(S, { garland: [0.4, 2.55, 5.4], tree: [R - 0.6, 1.6, 1.1], floor: [[0.0, B + 0.4], [2.2, 1.6]], top: [R - 0.3, 0.8, 0.55] }); sceneBits(S, [[1.9, 1.5], [-1.9, 1.5]]); if (S.kids && S.age > 20) corner(S, 'kids', 2.55, 1.55, -0.4);
  return S.done({ main: [-0.1, 0.35, 0.15], others: [[1.1, 0.25, -0.6], [-2.7, 0.4, 0.6, 'sit', 0], [dx, B + 1, 0.1], [2.3, 0.6, -0.8], [-1.3, 1.45, 0.5]], lights: [{ x: 0.1, y: 2, z: 0.4, color: PAL.glow, intensity: 9, distance: 7 }, warm(-1.5, 1.7, B + 0.7, 5, 5)],
    camera: { pos: [1.6, 2.6, 8.2], look: [0, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'PEEPHOLE CAM', lens: 'peephole', pos: [2.6, 1.6, 3.4], look: [-0.7, 1, -0.3], fov: 38 }, { name: 'BICYCLE BELL CAM', pos: [-3.4, 2, 3], look: [0.5, 0.95, -0.4], fov: 38 }] });
}
/** Bungalow entrance: a sidelight door in the centre, a long bench under hooks, a glazed porch corner. */
function hallPorch(S, ctx) {
  shell(S, { w: 9.6, d: 5.4 }); const { put, L, R, B, wood } = S; frontDoor(S, 0.55); for (const s of [-1, 1]) put(win(S, { w: 0.42, h: 1.9, kind: 'bare' }), 0.55 + s * 0.95, 0.3, B);
  put(group(box(2.1, 0.08, 0.48, wood, 0, 0.4, 0), box(2.1, 0.06, 0.44, tint(wood, -0.05), 0, 0.1, 0), ...[-1.02, 0, 1.02].map(x => box(0.06, 0.4, 0.46, wood, x, 0, 0)), box(2.1, 1.35, 0.05, tint(wood, 0.04), 0, 0.48, -0.22), box(2.2, 0.06, 0.4, wood, 0, 2.0, -0.05)), 2.95, 0, B + 0.27); put(coats(S, 1.7), 2.95, 1.62, B + 0.1); put(shoeRow(S, 4), 2.95, 0.16, B + 0.28); for (const [i, x] of [-0.7, 0, 0.7].entries()) put(basket(S, 0.17), 2.95 + x, 2.06, B + 0.25, i);
  put(at(cushion(S.a, 0.36), 0, 0, 0), 2.2, 0.48, B + 0.22, 0.2); put(weatherGear(S), 1.95 - 0.55, 0, B + 0.95);
  put(win(S, { w: 1.7, h: 1.5, curtain: S.c, sill: [P.plant({ h: 0.4, pot: S.a }), null, flowers(S.sub(24))] }), -2.2, 0.95, B); if (!S.lit) sunPatch(S, -2, B + 0.9, 1.7, 2, 0.8); put(group(box(1.7, 0.42, 0.42, wood), box(1.66, 0.08, 0.4, S.b, 0, 0.42, 0)), -2.2, 0, B + 0.24);
  put(win(S, { w: 1.9, h: 1.5, curtain: S.c }), L + 0.011, 0.95, 0.0, HALF); put(ringRug(1.25, S.b, S.c), -2.75, 0, 0.55); put(armchair(S), L + 1.15, 0, 0.1, 0.85); put(roundTable(0.3, wood, 0.5), L + 0.75, 0, 1.15); put(recordPlayer(S), R - 0.32, 0, -0.45, -HALF); put(memoryShelf(S, { w: 1.2, room: 1 }), R - 0.01, 1.45, -0.45, -HALF);
  if (!serve(S, L + 0.75, 0.5, 1.15, 0, { drink: false })) put(P.mug(S.a), L + 0.75, 0.5, 1.15); put(P.lamp({ on: S.lit, shade: S.c }), L + 0.45, 0, -0.85); put(patternRug(S, { w: 2.4, d: 1.5 }), 1.2, 0, 0.7); corner(S, 'gear2', R - 0.7, 1.75, -0.9); corner(S, 'plant', L + 0.5, B + 0.5); corner(S, 'pet', -0.95, B + 0.55); if (S.little) corner(S, 'kids', 2.6, 1.85, -0.4);
  put(pendant(S, { y: 2.2, color: S.a }), 0.8, 2.2, 0.2); festive(S, { garland: [-0.4, 2.72, 5], tree: [-0.95, B + 0.75, 1.9], floor: [[1.45, 1.75], [2.35, 1.8]], top: [L + 0.7, 0.5, 1.3] }); sceneBits(S, [[2.5, 1.8], [-0.9, 1.9]]);
  return S.done({ main: [0.35, 0.35, 0.1], others: [[1.55, 0.3, -0.6], [L + 1.2, 0.16, 0.85, 'sit'], [-0.95, 0.75, 0.6], [2.6, 0.5, -0.8], [-0.2, 1.6, 0.2]], lights: [{ x: 0.8, y: 2, z: 0.4, color: PAL.glow, intensity: 9, distance: 7 }, warm(L + 0.8, 1.5, -0.4, 6, 5)],
    camera: { ...CAM, pos: [1.9, 2.7, 9.3] }, cameras: [{ name: 'DOORMAT CAM', lens: 'wide', pos: [-0.7, 0.5, 3.6], look: [0.5, 1.1, -0.4], fov: 38 }, { name: 'HAT SHELF CAM', pos: [3.9, 2.3, 2.7], look: [-0.5, 0.9, -0.1], fov: 40 }] });
}

/* Kitchen: the era of the cupboards comes from the architecture, the floor plan from the home. */
function kitchenLook(S) {
  const r = S.sub(5), kit = S.fam('kit'), loud = [PAL.honey, PAL.mustard, PAL.clay].includes(S.b);
  const K = { shaker: { color: pick(r, [loud ? PAL.cream : S.b, PAL.sage, PAL.cream, 0x8fb0a8, PAL.pine]), top: S.wood, front: 'shaker', up: pick(r, ['glass', 'open']), splash: 'tiles' },
    flat: { color: pick(r, [PAL.white, 0x5f6f6a, PAL.navy, PAL.cream, tint(S.wood, 0.05)]), top: 0xe8e2d6, front: 'flat', up: 'flat', splash: 'slab' }, steel: { color: 0x8f979b, top: 0xaab2b5, front: 'steel', up: 'open', splash: 'subway' },
    classic: { color: pick(r, [PAL.navy, PAL.pine, PAL.cream, 0x5f4a3c]), top: 0xe8e2d6, front: 'panel', up: 'glass', splash: 'subway' }, retro: { color: pick(r, [PAL.mint, PAL.butter, 0xe9a48c, PAL.sky]), top: 0xd9cdb6, front: 'panel', up: 'panel', splash: 'checker' },
    laminate: { color: S.tier === 0 ? mix(0xc9b48c, S.b, 0.2) : pick(r, [PAL.cream, 0xc9a878, S.b]), top: S.tier === 0 ? 0xb39a78 : S.wood, front: S.tier === 0 && r() < 0.4 ? 'skirt' : 'panel', up: S.tier === 0 ? 'open' : 'panel', splash: 'tiles' }, open: { color: S.wood, top: tint(S.wood, 0.06), front: 'open', up: 'open', splash: 'subway' } }[kit];
  K.kit = kit; K.floor = kit === 'retro' ? 'tiles' : ['steel', 'open'].includes(kit) ? undefined : kit === 'flat' ? undefined : r() < 0.7 ? 'tiles' : undefined; return K;
}
const onCounter = [S => [group(box(0.3, 0.2, 0.17, S.tier === 0 ? PAL.steel : S.a), box(0.2, 0.05, 0.04, 0xd9a066, 0, 0.19, 0))], S => [kettle(S.b)], S => [group(jar(PAL.honey, 0.2), at(jar(PAL.cream, 0.16), 0.13), at(jar(PAL.clay, 0.12), 0.25))], S => [group(box(0.3, 0.02, 0.2, S.wood), box(0.2, 0.1, 0.11, 0xd9a066, 0, 0.02, 0))],
  S => [group(box(0.24, 0.34, 0.26, PAL.char), box(0.14, 0.05, 0.12, PAL.steel, 0, 0.12, 0.13), cyl(0.06, 0.05, 0.1, 0x6b4a36, 0, 0.0, 0.16, 7))], S => S.tier ? [group(box(0.5, 0.28, 0.34, PAL.char), box(0.3, 0.19, 0.012, S.lit ? 0xf0a050 : PAL.ink, -0.06, 0.045, 0.172, { glow: 0.2 }))] : null, S => [group(box(0.13, 0.22, 0.12, S.wood), ...[0, 1, 2].map(i => box(0.025, 0.1, 0.02, PAL.ink, -0.04 + i * 0.04, 0.22, 0)))],
  S => [group(box(0.4, 0.22, 0.14, S.b), box(0.18, 0.13, 0.01, PAL.cream, -0.08, 0.05, 0.07), coin(0.03, 0.02, PAL.char, 0.12, 0.11, 0.07, 7), beam([0.17, 0.2, 0], [0.24, 0.44, 0], 0.01, PAL.steel))], S => [P.plant({ h: 0.42, pot: S.a, leaf: PAL.sage })], S => [group(cyl(0.09, 0.07, 0.17, S.a, 0, 0, 0, 8), ...[0, 1, 2, 3].map(i => beam([0, 0.1, 0], [cos(i * 1.6) * 0.09, 0.34, sin(i * 1.6) * 0.06], 0.018, i % 2 ? S.wood : PAL.steel)))]];
const sinkTop = S => { const c = S.metal === PAL.char ? PAL.steel : S.metal; return group(box(0.62, 0.03, 0.4, PAL.steel, 0, 0, 0), box(0.52, 0.005, 0.3, tint(PAL.steel, -0.15), 0, 0.03, 0), cyl(0.02, 0.025, 0.26, c, 0, 0, -0.19, 6), box(0.03, 0.03, 0.2, c, 0, 0.25, -0.1), at(bottle(PAL.sage, 0.18), 0.38, 0, -0.1)); };
const dishes = S => { const n = S.mess > 0.5 ? 7 : 4; return group(box(0.4, 0.02, 0.3, S.a), ...Array.from({ length: n }, (_, i) => S.mess > 0.5 ? rot(cyl(0.12, 0.08, 0.03, i % 2 ? PAL.white : S.c, (i % 2) * 0.05, 0.02 + i * 0.035, 0, 9), 0, 0, (i % 3 - 1) * 0.08) : rot(cyl(0.11, 0.11, 0.015, PAL.white, -0.12 + i * 0.075, 0.13, -0.05, 9), 0, 0, HALF)), at(P.mug(S.b), 0.16, 0.02, 0.09)); };
const larder = (S, c, w = 0.95) => group(box(w, 2.2, 0.6, c), ...[-1, 1].flatMap(s => [box(w / 2 - 0.055, 1.3, 0.02, tint(c, 0.04), s * w * 0.242, 0.8, 0.3), handle(S, s * 0.05, 1.3, 0.32, 0.025, 0.2)]), box(w - 0.07, 0.6, 0.02, tint(c, 0.04), 0, 0.12, 0.3), at(basket(S), 0, 2.2, 0));
const ovenTower = (S, c) => group(box(0.76, 2.2, 0.6, c), box(0.62, 0.5, 0.02, PAL.ink, 0, 0.75, 0.3), box(0.46, 0.26, 0.012, 0xf0a050, 0, 0.84, 0.312, { glow: S.cooking || S.lit ? 0.7 : 0.1 }), box(0.56, 0.03, 0.05, PAL.steel, 0, 1.18, 0.32), box(0.62, 0.34, 0.02, PAL.char, 0, 1.36, 0.3), box(0.36, 0.22, 0.012, PAL.ink, -0.08, 1.42, 0.312), box(0.68, 0.38, 0.02, tint(c, 0.04), 0, 1.78, 0.3), box(0.68, 0.55, 0.02, tint(c, 0.04), 0, 0.12, 0.3));
function hood(S, K) { const c = K.color; if (S.tier === 0) return group(roll(0.012, 0.8, PAL.char, 0, 0.1, 0.06, 5), ...[-0.25, 0, 0.25].map((x, i) => group(box(0.02, 0.16, 0.02, PAL.char, x, -0.06, 0.06), coin(0.1 - i * 0.015, 0.04, PAL.char, x, -0.16, 0.05, 9))));
  if (K.front === 'flat') return group(box(0.8, 0.06, 0.48, PAL.steel, 0, 0, 0.24), box(0.28, 1.15, 0.26, PAL.steel, 0, 0.06, 0.14)); if (K.front === 'steel' || K.front === 'open') return group(cyl(0.16, 0.46, 0.34, 0x6d7479, 0, 0, 0.32, 4).rotateY(PI / 4), cyl(0.14, 0.14, 1, 0x6d7479, 0, 0.3, 0.3, 8));
  const m = S.tier === 2 ? PAL.steel : c; return group(tri(0.95, 0.42, 0.45, m, 0, 0, 0.24), box(0.95, 0.09, 0.5, tint(c, 0.05), 0, -0.05, 0.25), box(0.36, 1, 0.3, m, 0, 0.16, 0.16)); }
/** Pots on a hob at stage coordinates; when somebody cooks, today's dish is in the pan. */
function pots(S, x, y, z) { const m = S.ctx.meal, c = m?.look?.colors || [PAL.clay]; if (S.cooking) S.put(group(cyl(0.15, 0.12, 0.06, PAL.char, 0, 0, 0, 10), cyl(0.13, 0.13, 0.02, c[0], 0, 0.045, 0, 9), ...[0, 1, 2, 3].map(i => box(0.04, 0.03, 0.04, c[i % c.length], cos(i * 1.7) * 0.07, 0.055, sin(i * 1.7) * 0.07)), beam([0, 0.04, 0.12], [0.05, 0.06, 0.36], 0.03, S.wood)), x, y, z); if (S.cooking || S.lit) steam(S, x, y + 0.15, z, { n: 3 }); }
/** A run of units along a wall, its middle at (x, z), facing ry: 'fridge', 'larder', 'oven', 'stove', 'sink:1.6', 'count:1.2', 'gap:0.3'. Returns the centre of every unit in stage coordinates. */
export function run(S, K, x, z, ry, items, { uppers: up = true, view = {}, pane = true } = {}) {
  const T = S.local(x, z, ry), W = { fridge: S.tier === 2 ? 1.25 : 0.95, larder: 1, oven: 0.8, stove: 0.78 }, list = items.map(t => { const [k, w] = t.split(':'); return [k, +w || W[k] || 1]; }), out = {}, r = S.sub(9), used = new Set(), white = S.tier === 2 ? 0xf3ece0 : tint(S.wall, 0.06);
  let u = -list.reduce((n, [, w]) => n + w, 0) / 2;
  const tiles = (c, w) => { if (K.splash === 'slab') return T(box(w, 0.66, 0.014, 0xddd6c8), c, 0.94, -0.312); const checker = K.splash === 'checker', tw = checker ? 0.22 : 0.36, th = checker ? 0.2 : 0.17, rows = 2, n = Math.floor(w / tw);
    T(box(w, rows * th + 0.02, 0.01, tint(white, -0.05)), c, 0.94, -0.314); for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) if (!checker || (i + j) % 2) T(box(tw - 0.015, th - 0.015, 0.016, checker ? S.a : K.splash === 'subway' ? white : (i * 7 + j * 3) % 5 === 0 ? S.c : white), c - w / 2 + (i + 0.5) * w / n, 0.95 + j * th, -0.31); };
  for (const [k, w] of list) {
    const c = u + w / 2, at_ = loc(x, z, ry, c, 0); u += w; (out[k] ??= []).push(at_);
    if (k === 'fridge') T(fridge(S), c, 0, 0.06); if (k === 'larder') T(larder(S, K.front === 'open' ? S.wood : K.color, w - 0.05), c, 0, 0); if (k === 'oven') T(ovenTower(S, K.front === 'open' ? S.wood : K.color), c, 0, 0);
    if (k === 'stove') { tiles(c, w); T(stove(S), c, 0, 0); T(hood(S, K), c, 1.85, -0.32); const [px, pz] = loc(x, z, ry, c - 0.17, 0.14); pots(S, px, 0.99, pz); }
    if (k === 'sink') { T(counter(S, w - 0.01, K), c, 0, 0); tiles(c, w); T(sinkTop(S), c, 0.94, 0); T(dishes(S), c + min(0.8, w / 2 - 0.25), 0.94, 0); if (pane) T(win(S, { w: min(1.7, w), h: 1.1, sill: [flowers(S.sub(25)), null, P.plant({ h: 0.34, pot: S.a })], ...view }), c, 1.42, -0.32); if (S.holiday === 'halloween') T(pumpkin(0.1, true, S.lit), c - w / 2 + 0.2, 0.94, 0.05); }
    if (k === 'count') { T(counter(S, w - 0.01, { ...K, drawers: !out.drawn }), c, 0, 0); out.drawn = true; tiles(c, w); if (up) T(uppers(S, w - 0.02, K.color, K.up === 'open', K.up), c, 1.62, -0.32);
      const n = max(1, Math.floor(w / 0.75)); for (let i = 0; i < n; i++) { let j; do j = (r() * onCounter.length) | 0; while (used.has(j) && used.size < onCounter.length); used.add(j); const o = onCounter[j](S); if (o) T(o[0], c - w / 2 + (i + 0.5) * w / n - (j === 2 ? 0.12 : 0), 0.94, -0.02); } }
  }
  return out;
}
/** Board, knife and vegetables, and the plate that is nearly ready. */
function prep(S, x, y, z, ry = 0) { const T = S.local(x, z, ry), c = S.ctx.meal?.look?.colors || [PAL.coral, PAL.leaf]; T(group(box(0.46, 0.03, 0.3, tint(PAL.oak, 0.08)), box(0.05, 0.05, 0.05, c[0], -0.12, 0.03, 0), box(0.06, 0.05, 0.05, c[0], -0.04, 0.03, 0.06), cyl(0.03, 0.02, 0.2, 0xe08a3c, 0.1, 0.045, 0, 5).rotateZ(HALF), box(0.05, 0.04, 0.05, c[1] ?? PAL.leaf, 0.14, 0.03, 0.08), rot(box(0.2, 0.015, 0.035, PAL.steel, 0.02, 0.04, -0.09), 0, 0.3)), 0, y, 0);
  if (S.cooking) { const [u, v] = loc(x, z, ry, -0.48, 0.02); serve(S, u, y, v, 0, { drink: false }); if (/bak|pancake/.test(S.scene)) T(group(cyl(0.14, 0.1, 0.12, PAL.cream, 0, 0, 0, 9), cyl(0.12, 0.12, 0.02, 0xf0dcae, 0, 0.1, 0, 9), roll(0.035, 0.34, S.wood, 0.42, 0.035, 0.05, 7)), 0.42, y, 0); } }
const highChair = (S, x, z, ry) => { if (S.kids && S.age > 20 && S.age < 42 || S.age < 3) S.put(group(box(0.36, 0.05, 0.34, PAL.cream, 0, 0.62, 0), box(0.36, 0.4, 0.05, S.c, 0, 0.66, -0.16), box(0.42, 0.04, 0.22, PAL.white, 0, 0.85, 0.2), ...legs(0.44, 0.44, 0.62, 0.04, S.wood)), x, 0, z, ry); };
const petBowls = (S, x, z) => { if (S.st.pet) S.put(group(bowl(S.a), at(bowl(S.b), 0.34, 0, 0)), x, 0, z); };
const kitchenShell = (S, K, o) => shell(S, { paper: S.walls('plain'), floor: K.floor, ...o });

/** Island in front of a full run; breakfast at a small table. */
function kitchenIsland(S, ctx) {
  const K = kitchenLook(S); kitchenShell(S, K, { w: 10, d: 5.8 }); const { rng, put, L, R, B, tier, wood } = S; const fw = tier === 2 ? 1.25 : 0.95, rest = 9.3 - fw - 1 - 1.7 - 0.78 - 1;
  const at_ = run(S, K, 0, B + 0.32, 0, ['fridge', `count:${(rest * 0.4).toFixed(2)}`, 'sink:1.7', `count:${(1).toFixed(2)}`, 'stove', `count:${(rest * 0.6).toFixed(2)}`, 'larder'], { view: { curtain: tier === 2 ? null : S.c } }), c1 = at_.sink[0][0];
  const ix = -1.55, iz = 0.35, ic = K.front === 'open' ? S.a : K.color; put(group(box(2.1, 0.86, 0.72, tint(ic, tier === 2 ? 0.05 : -0.02), 0, 0, 0), box(2.3, 0.07, 0.9, K.top, 0, 0.86, 0), ...[-0.68, 0, 0.68].map(x => box(0.6, 0.62, 0.02, tint(ic, 0.05), x, 0.12, 0.36))), ix, 0, iz);
  prep(S, ix - 0.1, 0.93, iz + 0.05); centre(S, ix + 0.75, 0.93, iz + 0.05); if (S.cooking) put(bottle(PAL.honey), ix - 0.98, 0.93, iz + 0.2); else { put(P.mug(S.a), ix - 0.7, 0.93, iz + 0.12); put(bottle(PAL.honey), ix - 0.88, 0.93, iz - 0.1); }
  for (const x of tier === 2 ? [0] : [-0.55, 0.55]) put(pendant(S, { y: 2.05, r: 0.24 }), ix + x, 2.05, iz);
  const tx = 2.35, tz = 0.4; put(patternRug(S, { w: 2.7, d: 2.1 }), tx, 0, tz); put(tier === 0 ? P.table({ w: 1.15, d: 0.85, h: 0.74, color: wood }) : roundTable(0.66, wood), tx, 0, tz); const seats = [[tx - 0.95, tz, HALF], [tx + 0.95, tz, -HALF], [tx + 0.12, tz - 0.85, 0]]; seats.forEach(([x, z, ry], i) => put(seat(S, i), x, 0, z, ry)); setTable(S, seats, 0.74, 0.57);
  if (!ctx.meal) put(tier === 2 ? candle(S) : box(0.09, 0.22, 0.09, PAL.white), tx, 0.74, tz); put(wallClock(S), R - 0.01, 2.1, -0.6, -HALF); if (S.little || S.st.grandchildren) put(drawing(S.sub(26), { w: 0.4, h: 0.3 }), R - 0.01, 1.35, 0.3, -HALF); corner(S, 'plant', R - 0.4, 1.7); highChair(S, tx + 1.45, tz - 0.95, -0.7); petBowls(S, L + 0.5, 0.6);
  put(memoryShelf(S, { w: 0.9, room: 2 }), L + 0.01, 1.55, 0.3, HALF); put(towel(S.c, 0.3, 0.45), L + 0.01, 0.75, 0.9, HALF); if (!S.lit) sunPatch(S, c1 + 0.2, B + 0.95, 1.7, 1.9, 0.9);
  festive(S, { garland: [0, 2.72, 6], floor: [[0.35, 1.9], [L + 0.6, 1.7]] }); sceneBits(S, [[0.4, 2.1]]); if (S.phase.heat > 0.6) put(fan(S), L + 0.55, 0, -0.6, 0.7);
  return S.done({ main: [ix, iz - 0.78, 0.1], others: [[ix + 1.65, iz - 0.35, -0.6], [tx - 0.95, tz, HALF, 'sit'], [tx + 0.95, tz, -HALF, 'sit'], [tx + 0.12, tz - 0.85, 0, 'sit'], [ix - 1.7, 0.7, 0.9], [0.3, 1.35, -0.2]], lights: [{ x: ix, y: 1.9, z: iz + 0.3, color: PAL.glow, intensity: 9, distance: 7 }, warm(tx, 2.3, 0.6, 6, 6)],
    camera: CAM, cameras: [{ name: 'FRIDGE CAM', lens: 'wide', pos: [-4.4, 2.3, 4.6], look: [0.4, 0.8, -0.8], fov: 36 }, { name: 'KETTLE CAM', pos: [4.2, 1.7, 4.4], look: [0, 0.95, -0.8], fov: 34 }] });
}
/** A cooking peninsula from the side wall with pans above it; the table stands in the window bay. */
function kitchenPeninsula(S, ctx) {
  const K = kitchenLook(S); kitchenShell(S, K, { w: 9.8, d: 5.8 }); const { put, L, R, B, tier, wood } = S, pc = K.front === 'open' ? S.a : K.color;
  run(S, K, R - 2.55, B + 0.32, 0, ['oven', 'count:1.1', 'sink:1.5', 'fridge'].concat(tier === 2 ? [] : ['gap:0.3']), {}); put(books(S, { w: 0.8, h: 1.9, rows: 5 }), L + 3.9, 0, B + 0.2);
  // peninsula: hob, board, bread
  const px = 1.25, pz = 0.3; put(group(box(2.7, 0.86, 0.7, tint(pc, -0.02)), box(2.85, 0.07, 0.86, K.top, 0, 0.86, 0), ...[-0.9, 0, 0.9].map(x => box(0.8, 0.62, 0.02, tint(pc, 0.05), x, 0.12, 0.35))), px, 0, pz); put(box(R - px - 1.35, 0.86, 0.7, tint(pc, -0.04)), (px + 1.35 + R) / 2, 0, pz); put(box(R - px - 1.35, 0.07, 0.86, K.top), (px + 1.35 + R) / 2, 0.86, pz);
  put(box(0.66, 0.025, 0.5, PAL.ink), px + 0.85, 0.93, pz); put(cyl(0.12, 0.11, 0.16, S.a, 0, 0, 0, 10), px + 1.0, 0.955, pz - 0.08); pots(S, px + 0.68, 0.955, pz + 0.04); prep(S, px - 0.15, 0.93, pz + 0.03); centre(S, px + 1.95, 0.93, pz);
  put(group(box(1.7, 0.03, 0.03, PAL.char, 0, 0, -0.2), box(1.7, 0.03, 0.03, PAL.char, 0, 0, 0.2), ...[-0.8, 0.8].map(x => box(0.02, 0.75, 0.02, PAL.char, x, 0, 0)), ...[-0.6, -0.25, 0.1, 0.5].map((x, i) => group(box(0.015, 0.14, 0.015, PAL.steel, x, -0.14, 0.2), i % 2 ? coin(0.13, 0.05, PAL.char, x, -0.27, 0.2, 10) : cyl(0.1, 0.09, 0.14, [S.a, PAL.steel][i >> 1], x, -0.28, 0.2, 9)))), px + 0.3, 2.35, pz);
  // the bay
  const tx = L + 1.75, tz = -0.55; put(win(S, { w: 2, h: 1.5, curtain: S.c, sill: [P.plant({ h: 0.4, pot: S.a }), null, null, flowers(S.sub(25))] }), tx, 0.95, B); put(win(S, { w: 1.6, h: 1.5, curtain: S.c }), L + 0.011, 0.95, -0.6, HALF); if (!S.lit) sunPatch(S, tx + 0.3, B + 0.9, 1.9, 2, 0.8); put(ringRug(1.4, S.a, S.c), tx, 0, tz + 0.1);
  put(roundTable(0.62, wood), tx, 0, tz); const seats = [[tx + 0.95, tz + 0.1, -HALF], [tx - 0.95, tz + 0.1, HALF], [tx, tz - 0.9, 0]]; seats.forEach(([x, z, ry], i) => put(seat(S, i), x, 0, z, ry)); setTable(S, seats, 0.74, 0.52); put(pendant(S, { y: 2.05, r: 0.32 }), tx, 2.05, tz);
  put(memoryShelf(S, { w: 0.9, room: 2 }), R - 0.01, 1.5, 1.5, -HALF); put(wallClock(S), L + 3.9, 2.3, B + 0.01); highChair(S, L + 0.75, 1.0, 1); petBowls(S, L + 2.6, 1.75); corner(S, 'plant', R - 0.45, 1.9); corner(S, 'boxes', L + 0.6, 1.9, 0.4); if (S.phase.heat > 0.6) put(fan(S), -1.0, 0, B + 0.55, 0.2);
  festive(S, { garland: [-0.6, 2.75, 7], floor: [[-0.8, 1.7], [-1.9, 1.9]] }); sceneBits(S, [[-0.9, 1.9]]);
  return S.done({ main: [px - 0.1, pz - 0.82, 0], others: [[px - 1.75, pz - 0.5, 0.7], ...seats.map(s => [...s, 'sit']), [px + 1.3, pz - 0.85, -0.5], [-0.75, 1.3, 0.3]], lights: [{ x: px, y: 1.95, z: pz + 0.4, color: PAL.glow, intensity: 9, distance: 7 }, warm(tx, 1.9, tz + 0.3, 7, 6)],
    camera: CAM, cameras: [{ name: 'PAN RACK CAM', pos: [3.4, 2.3, 4.2], look: [-0.2, 0.85, -0.6], fov: 36 }, { name: 'SUGAR BOWL CAM', pos: [-3.4, 1.3, 3.6], look: [0.8, 1.0, -0.5], fov: 36 }] });
}
/** One long worn table does everything; the range sits in a chimney. */
function kitchenFarm(S, ctx) {
  const K = kitchenLook(S); kitchenShell(S, K, { w: 10, d: 5.8 }); const { put, L, R, B, tier, wood } = S, brick = S.paper === 'brick' ? 0x6d4438 : tier === 2 ? 0xe9e1d2 : PAL.brick;
  for (const s of [-1, 1]) put(box(0.34, 2.2, 0.75, brick), s * 0.92, 0, B + 0.38); put(box(2.3, 0.95, 0.75, brick), 0, 2.15, B + 0.38); put(box(2.5, 0.09, 0.9, wood), 0, 2.08, B + 0.44); put(box(1.5, 2.1, 0.02, tint(brick, -0.12)), 0, 0, B + 0.02); for (let i = 0; i < 10; i++) put(box(0.26, 0.1, 0.02, tint(brick, i % 2 ? 0.05 : -0.05)), (i % 2 ? 1 : -1) * (0.92 - (i % 3) * 0.02), 0.15 + i * 0.2, B + 0.76);
  put(group(box(1.3, 0.88, 0.6, tier === 0 ? 0xcfc4a8 : S.a), box(1.34, 0.05, 0.66, PAL.char, 0, 0.88, 0), ...[-0.32, 0.32].flatMap(x => [box(0.52, 0.36, 0.02, tint(tier === 0 ? 0xcfc4a8 : S.a, 0.05), x, 0.36, 0.3), box(0.4, 0.03, 0.05, PAL.steel, x, 0.7, 0.33)]), box(0.36, 0.05, 0.012, 0xf0a050, -0.32, 0.5, 0.315, { glow: 0.5 }), at(cyl(0.14, 0.13, 0.2, PAL.steel, 0, 0, 0, 10), 0.35, 0.93, -0.05), at(kettle(S.b), 0.05, 0.93, -0.05)), 0, 0, B + 0.4); pots(S, -0.35, 0.94, B + 0.45); put(mementos(S, { w: 2, room: 2, gap: 0.33 }), 0, 2.17, B + 0.6);
  run(S, K, L + 1.95, B + 0.32, 0, ['fridge', 'sink:1.9'], { view: { curtain: S.c } });
  const hx = 2.6; put(group(at(dresser(S, { w: 1.7, h: 0.88, color: K.front === 'open' ? wood : K.color }), 0, 0, 0), box(1.64, 1.2, 0.04, tint(wood, -0.08), 0, 0.93, -0.2), ...[1.3, 1.72, 2.12].map(y => box(1.7, 0.045, 0.3, wood, 0, y, -0.07)), ...Array.from({ length: 12 }, (_, i) => i < 6 ? coin(0.12, 0.02, i % 2 ? S.a : PAL.white, -0.68 + i * 0.27, 1.49, -0.14, 9) : at(P.mug([S.a, S.b, S.c][i % 3]), -0.68 + (i - 6) * 0.27, 1.77, -0.05))), hx, 0, B + 0.27); put(jar(PAL.honey, 0.2), hx - 0.5, 0.93, B + 0.32); put(group(box(0.3, 0.02, 0.2, wood), box(0.2, 0.1, 0.11, 0xd9a066, 0, 0.02, 0)), hx + 0.3, 0.93, B + 0.32, 0.2); put(larder(S, tint(wood, 0.03), 0.9), R - 0.6, 0, B + 0.32);
  const tz = 0.55, tw = 2.9; put(patternRug(S, { w: 4, d: 2.4 }), 0, 0, tz); put(group(box(tw, 0.09, 1, tint(wood, 0.04), 0, 0.68, 0), ...legs(tw - 0.2, 0.86, 0.68, 0.12, tier === 0 ? wood : PAL.white)), 0, 0, tz); const y = 0.77;
  const seats = [[1.0, tz - 0.86, 0], [-1.05, tz - 0.86, 0], [tw / 2 + 0.42, tz, -HALF], [-tw / 2 - 0.42, tz, HALF]]; seats.forEach(([x, z, ry], i) => put(seat(S, i), x, 0, z, ry)); if (S.cooking || !ctx.meal) prep(S, 0.05, y, tz - 0.1); setTable(S, S.cooking ? [] : seats, y, 0.52); centre(S, 0.15, y, tz + 0.28);
  put(group(box(1.5, 0.05, 0.36, wood, 0, 0.42, 0), box(0.06, 0.42, 0.3, wood, -0.6, 0, 0), box(0.06, 0.42, 0.3, wood, 0.6, 0, 0)), -0.5, 0, tz + 0.85); put(pendant(S, { y: 1.98, r: 0.32 }), -0.55, 1.98, tz); put(pendant(S, { y: 1.98, r: 0.32 }), 0.75, 1.98, tz);
  put(win(S, { w: 1.3, h: 1.3, curtain: S.c }), R - 0.01, 1, 0.2, -HALF); corner(S, 'pet', R - 0.7, 1.4); highChair(S, tw / 2 + 0.75, tz - 1.0, -0.7); petBowls(S, L + 0.5, 0.2); if (tier < 2) for (let i = 0; i < 4; i++) put(group(box(0.012, 0.25, 0.012, PAL.sand), rot(cone(0.09, 0.3, i % 2 ? PAL.sage : PAL.lilac, 0, 0, 0, 6), PI)), -1.5 - i * 0.3, 2.55, B + 0.4); put(wallClock(S), -1.55, 2.35, B + 0.01); corner(S, 'laundry', L + 0.6, 1.8);
  festive(S, { garland: [0, 2.0, 2.2], floor: [[3.4, 0.2], [-3.4, 1.9]] }); sceneBits(S, [[3.2, 1.9], [-3.2, 1.8]]);
  return S.done({ main: [-0.05, tz - 0.92, 0.05], others: [[2.05, -0.75, -0.7], ...seats.map(s => [...s, 'sit']), [-2.75, 0.0, 0.7], [2.95, 0.6, -0.8]], lights: [{ x: 0.1, y: 1.85, z: tz + 0.2, color: PAL.glow, intensity: 10, distance: 7 }, warm(0, 1.3, B + 1.1, 5, 5, 0xff9a50)],
    camera: CAM, cameras: [{ name: 'BREAD CAM', pos: [2.6, 1.5, 4.2], look: [-0.4, 0.95, -0.3], fov: 34 }, { name: 'CHIMNEY CAM', pos: [-3.6, 2.5, 3.8], look: [0.5, 0.75, -0.2], fov: 38 }] });
}
/** Seven metres for everything: one short run, a trolley, a folding table, the laundry overhead. */
function kitchenette(S, ctx) {
  const K = kitchenLook(S); kitchenShell(S, K, { w: 7.8, d: 5 , h: 2.9 }); const { put, L, R, B, tier, wood } = S;
  run(S, K, -0.95, B + 0.32, 0, ['fridge', 'count:0.9', 'sink:1.5', 'stove', 'count:0.9'], { view: { curtain: S.c, view: S.flat ? 'city' : null } }); put(P.door({ color: tier === 0 ? tint(S.wall, -0.12) : wood }), 2.85, 0, B); put(coats(S, 0.7), 2.0, 1.75, B + 0.03);
  const cx = -0.7, cz = 0.2; put(group(box(1.15, 0.05, 0.55, K.top, 0, 0.86, 0), box(1.05, 0.04, 0.5, wood, 0, 0.45, 0), box(1.05, 0.04, 0.5, wood, 0, 0.12, 0), ...legs(1.1, 0.5, 0.86, 0.045, S.metal), ...[-0.35, 0, 0.32].map((x, i) => cyl(0.13, 0.11, 0.16 + i * 0.03, [S.a, PAL.steel, S.c][i], x, 0.49, 0, 9)), at(basket(S, 0.17), -0.25, 0.16, 0), at(bottle(PAL.pine), 0.3, 0.16, 0)), cx, 0, cz); prep(S, cx + 0.12, 0.91, cz); if (!S.cooking) put(P.mug(S.a), cx - 0.42, 0.91, cz + 0.08);
  const tx = 2.35, tz = 0.35; put(P.table({ w: 0.95, d: 0.8, h: 0.74, color: tier ? wood : 0xb0b8b0 }), tx, 0, tz); const seats = [[tx - 0.85, tz, HALF], [tx + 0.85, tz, -HALF], [tx, tz - 0.8, 0]].slice(0, 3); seats.forEach(([x, z, ry], i) => put(seat(S, i), x, 0, z, ry)); setTable(S, seats, 0.74, 0.55); if (!ctx.meal) put(flowers(S.sub(27), { h: 0.2 }), tx, 0.74, tz); put(pendant(S, { y: 2.0, top: 2.9 }), tx, 2.0, tz);
  // clothes line under the ceiling
  put(group(box(2, 0.012, 0.012, PAL.white, 0, 0, 0), box(2, 0.012, 0.012, PAL.white, 0, 0, 0.3), ...[0, 1, 2, 3].map(i => box([0.3, 0.2, 0.42, 0.24][i], [0.42, 0.3, 0.36, 0.5][i], 0.02, [PAL.white, S.a, S.b, S.c][i], -0.75 + i * 0.48, -[0.42, 0.3, 0.36, 0.5][i], (i % 2) * 0.3))), L + 1.2, 2.72, 0.1); put(radiator(0.9), L + 0.1, 0, 0.2, HALF); put(memoryShelf(S, { w: 0.9, room: 2 }), L + 0.01, 1.5, 0.3, HALF); put(patternRug(S, { w: 1.8, d: 1 }), cx, 0, cz - 0.75);
  put(gallery(S, { n: 2, w: 0.8, h: 0.4 }), R - 0.01, 1.5, 0.4, -HALF); corner(S, 'boxes', R - 0.6, 1.8, -0.4); petBowls(S, L + 0.4, 1.3); highChair(S, tx + 0.95, tz - 0.95, -0.8); corner(S, 'plant', R - 0.4, -0.9); if (S.phase.heat > 0.6) put(fan(S), L + 0.5, 0, 1.8, 0.7);
  festive(S, { garland: [0, 2.62, 5.6], floor: [[0.7, 1.9], [-2.4, 1.7]] }); sceneBits(S, [[0.9, 2], [-2.3, 1.8]]); if (!S.lit) sunPatch(S, -0.6, B + 0.9, 1.3, 1.6, 0.7);
  return S.done({ main: [cx, cz - 0.72, 0.08], others: [[0.65, -0.35, -0.7], ...seats.map(s => [...s, 'sit']), [-2.3, 0.6, 0.8], [0.4, 1.3, -0.1]], lights: [{ x: tx - 0.3, y: 1.85, z: tz + 0.2, color: PAL.glow, intensity: 8, distance: 6 }, warm(cx, 2.2, 0.6, 6, 6)],
    camera: { pos: [1.5, 2.6, 7.9], look: [0, 1.08, -0.5], fov: 26 }, cameras: [{ name: 'CLOTHES LINE CAM', pos: [-3.2, 2.3, 3.4], look: [0.4, 0.8, -0.3], fov: 40 }, { name: 'TROLLEY CAM', pos: [0.9, 1.35, 3.4], look: [-0.6, 1.0, -0.6], fov: 34 }] });
}
/** Breakfast bar with stools and a padded booth in the corner. */
function kitchenBooth(S, ctx) {
  const K = kitchenLook(S); if (K.kit === 'retro' || K.kit === 'laminate') K.floor = 'tiles'; kitchenShell(S, K, { w: 9.8, d: 5.7 }); const { put, L, R, B, tier, wood } = S, pad = S.a, base = K.front === 'open' ? wood : K.color;
  run(S, K, R - 2.75, B + 0.32, 0, ['larder', 'stove', 'count:0.8', 'sink:1.4', 'fridge'], {});
  // booth: benches along two walls
  const bx = L + 1.35, bz = B + 1.25; put(group(box(2.7, 0.38, 0.55, wood), box(2.7, 0.1, 0.52, pad, 0, 0.36, 0.01), box(2.7, 0.55, 0.12, pad, 0, 0.5, -0.21), ...Array.from({ length: 6 }, (_, i) => box(0.02, 0.5, 0.13, tint(pad, -0.06), -1.1 + i * 0.44, 0.52, -0.2))), L + 1.35, 0, B + 0.3); put(group(box(1.5, 0.38, 0.55, wood), box(1.5, 0.1, 0.52, pad, 0, 0.36, 0.01), box(1.5, 0.55, 0.12, pad, 0, 0.5, -0.21)), L + 0.3, 0, B + 1.32, HALF);
  put(group(box(1.35, 0.06, 0.8, K.top, 0, 0.7, 0), box(1.37, 0.03, 0.82, PAL.steel, 0, 0.69, 0), cyl(0.05, 0.07, 0.7, PAL.steel, 0, 0, 0, 8), cyl(0.28, 0.32, 0.04, PAL.steel, 0, 0, 0, 10)), bx + 0.15, 0, bz); const seats = [[bx - 0.2, B + 0.36, 0], [bx + 0.5, B + 0.36, 0], [L + 0.36, bz + 0.1, HALF]]; setTable(S, seats, 0.76, 0.62, min(3, S.diners)); if (!ctx.meal) centre(S, bx + 0.2, 0.76, bz + 0.1);
  put(win(S, { w: 1.9, h: 1.2, curtain: null, sill: [null, P.plant({ h: 0.34, pot: S.b })] }), bx, 1.3, B); put(win(S, { w: 1.3, h: 1.2 }), L + 0.011, 1.3, bz, HALF); put(pendant(S, { y: 1.95, r: 0.34 }), bx + 0.15, 1.95, bz); if (!S.lit) sunPatch(S, bx + 0.6, B + 1.5, 1.6, 1.6, 0.8);
  const ix = 1.25, iz = 0.25; put(group(box(2.5, 0.98, 0.46, base), box(2.7, 0.07, 0.74, K.top, 0, 0.98, 0.08), box(2.5, 0.1, 0.02, tint(base, -0.08), 0, 0.1, 0.24), ...[-0.83, 0, 0.83].map(x => box(0.72, 0.6, 0.02, tint(base, 0.05), x, 0.28, 0.24))), ix, 0, iz); for (const x of [-0.75, 0.05, 0.85]) put(at(stool(S), 0, 0, 0), ix + x, 0, iz + 0.75); prep(S, ix - 0.2, 1.05, iz + 0.02); centre(S, ix + 0.9, 1.05, iz + 0.05); if (!S.cooking) put(P.mug(S.c), ix - 0.8, 1.05, iz + 0.1); for (const x of [-0.6, 0.6]) put(pendant(S, { y: 2.1, r: 0.2 }), ix + x, 2.1, iz);
  put(wallClock(S, 0.26), -0.95, 2.25, B + 0.01); put(poster(S.sub(28), 30), L + 0.012, 1.5, 0.75, HALF); put(recordPlayer(S), L + 0.4, 0, 1.0, HALF); put(memoryShelf(S, { w: 0.9, room: 2 }), R - 0.01, 1.5, 0.6, -HALF); corner(S, 'plant', R - 0.45, 1.75); petBowls(S, -1.2, 1.9); corner(S, 'kids', -2.2, 1.65, 0.3); highChair(S, bx + 1.45, bz + 0.15, -HALF); if (S.phase.heat > 0.6) put(fan(S), R - 0.6, 0, 0.7, -0.6);
  festive(S, { garland: [0, 2.72, 6.4], floor: [[-1.4, 1.2], [3.6, 1.2]] }); sceneBits(S, [[-1.4, 2.1]]);
  return S.done({ main: [ix - 0.1, iz - 0.75, 0], others: [[ix - 1.75, 0.0, 0.7], ...seats.map(s => [...s, 'sit']), [ix + 1.65, iz - 0.4, -0.6], [-0.8, 1.35, 0.4]], lights: [{ x: ix, y: 1.95, z: iz + 0.45, color: PAL.glow, intensity: 9, distance: 7 }, warm(bx + 0.2, 1.75, bz + 0.3, 7, 6)],
    camera: CAM, cameras: [{ name: 'NAPKIN CAM', pos: [-3.7, 1.7, 3.4], look: [0.6, 0.95, -0.6], fov: 38 }, { name: 'CLOCK RADIO CAM', pos: [3.9, 2.1, 3.6], look: [-0.5, 0.9, -0.6], fov: 38 }] });
}

/* Living rooms */
const window2 = (S, x, o = {}) => { S.put(win(S, { w: S.tier === 2 ? 2 : 1.6, h: 1.5, curtain: S.c, sill: P.plant({ h: 0.4, pot: S.b }), ...o }), x, 0.95, S.B); if (!S.lit || S.ctx.storm) sunPatch(S, x + 0.15, S.B + 0.9, 1.7, 2.2, 0.9); };
const treeOr = (S, x, z, h) => S.holiday === 'xmas' ? S.put(xmasTree(S, h ?? [1.4, 2.1, 2.5][S.tier]), x, 0, z) : S.put(P.plant({ h: 1.5, pot: S.a }), x, 0, z);
/** Old-age things: a walking stick, a blanket basket, balls of wool. */
const elderThings = (S, x, z) => { if (S.age >= 65) S.put(group(basket(S, 0.2), ...[0, 1, 2].map(i => ball(0.075, [S.a, S.c, S.b][i], (i - 1) * 0.1, 0.31, (i % 2) * 0.08, 0)), beam([-0.05, 0.3, 0], [0.2, 0.55, 0.05], 0.012, PAL.steel), beam([0.35, 0, 0], [0.35, 0.86, 0.02], 0.03, S.wood), box(0.03, 0.03, 0.16, S.wood, 0.35, 0.85, 0.06)), x, 0, z); };
const party = (S, x, y, z) => { if (S.holiday === 'birthday' && !S.ctx.meal) S.put(group(cyl(0.2, 0.2, 0.12, PAL.cream, 0, 0, 0, 11), cyl(0.205, 0.205, 0.03, S.a, 0, 0.08, 0, 11), ...[0, 1, 2, 3, 4].map(i => group(box(0.015, 0.09, 0.015, S.b, cos(i * 1.26) * 0.12, 0.12, sin(i * 1.26) * 0.12), box(0.02, 0.03, 0.02, PAL.glow, cos(i * 1.26) * 0.12, 0.21, sin(i * 1.26) * 0.12, { glow: 1.3 })))), x, y, z); };

/** Couch in the middle, a focal wall beside it (hearth, piano or crates), television on the side. */
function livingClassic(S, ctx) {
  shell(S, { w: 10.6, d: 6 }); const { rng, put, L, R, B, tier, wood } = S, piano_ = S.hob === 26 || S.hob2 === 26 || S.sub(2)() < 0.25, focus = tier === 0 ? 'shelf' : piano_ ? 'piano' : 'fire', sx = -0.7, sz = -1.05, sw = tier === 2 ? 2.7 : 2.3, seat_ = [sx - 0.48, sz + 0.14];
  put(patternRug(S, { w: 4, d: 2.6 }), sx + 0.2, 0, 0.45); put(couch(S, { w: sw }), sx, 0, sz); put(gallery(S, { n: tier === 0 ? 3 : 6, w: 2.2 }), sx, 1.45, B + 0.01); put(lowTable(S, 1.25), sx + 0.1, 0, 0.5); onLowTable(S, sx + 0.1, 0.5, 0, [seat_[0], 0.42]); party(S, sx + 0.1, LOW(S), 0.5);
  window2(S, L + 1.75); if (tier < 2) put(radiator(1.2), L + 1.75, 0.02, B + 0.1); treeOr(S, L + 0.95, -1.4); put(armchair(S), L + 1.5, 0, 0.55, 0.95); put(P.lamp({ on: S.lit, shade: S.c }), sx - sw / 2 - 0.5, 0, sz - 0.25);
  if (focus === 'fire') { put(fireplace(S), 2.6, 0, B); put(tier === 2 ? mirrorPane(S, 0.9, 1) : P.painting({ w: 1, h: 0.7, frame: wood, a: ctx.dusk ? PAL.peach : PAL.sky, b: PAL.teal }), 2.6, 1.75, B + 0.2); put(books(S, { w: 0.95, h: 2.3, rows: 5 }), 4.45, 0, B + 0.2); put(group(basket(S, 0.26), ...[0, 1, 2].map(i => rot(cyl(0.05, 0.05, 0.42, PAL.bark, -0.12 + i * 0.12, 0.34, 0.2, 6), HALF))), 1.4, 0, B + 0.4); }
  if (focus === 'piano') { put(piano(S), 2.5, 0, B + 0.25); put(gallery(S, { n: 3, w: 1.3, h: 0.7 }), 2.5, 1.65, B + 0.01); put(tableLamp(S), 2, 1.25, B + 0.25); put(mementos(S, { w: 0.6, room: 3 }), 2.85, 1.25, B + 0.25); put(books(S, { w: 1.1, h: 2.2, rows: 5 }), 4.3, 0, B + 0.2); put(group(cyl(0.2, 0.2, 0.08, S.a, 0, 0.42, 0, 10), cyl(0.05, 0.12, 0.42, wood, 0, 0, 0, 7)), 2.5, 0, B + 1.05); }
  if (focus === 'shelf') { const r = S.sub(6); for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - (i === 2); j++) put(group(box(0.62, 0.42, 0.36, 0xb08a5c), box(0.54, 0.34, 0.02, 0x8a6a44, 0, 0.04, 0.175), ...[0, 1, 2, 3].map(k => box(0.07, range(r, 0.2, 0.31), 0.2, pick(r, [S.a, S.b, S.c, PAL.navy, PAL.wine]), -0.18 + k * 0.1, 0.05, 0.12))), 1.75 + i * 0.64, j * 0.43, B + 0.22); put(mementos(S, { w: 1.1, room: 3 }), 2.05, 1.3, B + 0.22); put(win(S, { w: 1, h: 1 }), 4.2, 1.2, B); put(cardboard(r), 4.3, 0, B + 0.45, 0.2); }
  put(telly(S), R - 0.35, 0, -0.05, -HALF); if (focus !== 'shelf') put(memoryShelf(S, { w: 1.3, room: focus === 'piano' ? 4 : 3 }), R - 0.01, tier === 2 ? 1.95 : 1.65, -0.05, -HALF); corner(S, 'plant', R - 0.45, 1.6);
  corner(S, 'kids', 1.75, 0.85, 0.3); corner(S, 'pet', 3.6, tier === 0 ? -1.5 : -1.3); corner(S, 'gear', 3.3, 1.2, -0.5); corner(S, 'mess', -3.6, 1.95, 0.4); elderThings(S, L + 2.35, 1.35); if (S.phase.heat > 0.6) put(fan(S), 0.95, 0, -1.6, 0.2);
  if (tier !== 1) put(pendant(S, { y: 2.45 }), sx + 0.2, 2.45, 0.2); festive(S, { garland: focus === 'fire' ? [2.6, 1.5, 2] : [-0.6, 2.75, 5], floor: [[2.4, 0.3], [-3.0, -1.2], [0.8, 1.9]], top: [sx + 0.62, LOW(S), 0.42] }); sceneBits(S, [[2.2, 1.7], [0.4, 1.95], [-3.0, 1.9]]);
  return S.done({ main: [...seat_, 0.12, 'sit'], others: [[sx + 0.42, sz + 0.14, -0.25, 'sit'], [L + 1.55, 0.6, 0.95, 'sit'], [1.35, -0.35, -0.5], [2.6, -0.4, -0.6], [-2.6, 1.55, 0.5], [0.9, 1.75, -0.4]],
    lights: [{ x: sx - 0.6, y: 1.9, z: 0.6, color: PAL.glow, intensity: 14, distance: 9 }, focus === 'fire' && (S.season === 0 || S.season === 3) ? warm(2.6, 0.6, B + 0.9, 8, 6, 0xff9a50) : warm(2.6, 2, B + 1.4, 5, 6), warm(R - 0.9, 0.95, 0, 3, 4, 0x9fd8ea)],
    camera: { pos: [2.3, 2.95, 10], look: [0.05, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'TV CAM', pos: [4.6, 1.5, 2.6], look: [-1.3, 0.85, -0.8], fov: 34 }, { name: 'LAMP CAM', pos: [-4.7, 2.4, 4], look: [0.4, 0.7, -0.9], fov: 38 }, { name: 'BOOKSHELF CAM', pos: [1.2, 1.5, 4.6], look: [-0.8, 0.8, -1], fov: 28 }] });
}
/** Corner couch under a picture window; a low console along the other half of the wall. */
function livingCorner(S, ctx) {
  shell(S, { w: 10.4, d: 6 }); const { put, L, R, B, tier, wood } = S, sx = -1.2, sz = B + 0.75, seat_ = [sx - 0.1, sz + 0.14], kind = S.fam('couch') === 'log' || S.fam('couch') === 'frame' ? S.fam('couch') : undefined;
  put(P.rug({ w: 4.3, d: 2.9, color: S.a, edge: S.c }), -1.1, 0, 0.25); put(couch(S, { w: 2.6, kind }), sx, 0, sz); put(couch(S, { w: 1.9, kind }), sx - 1.95, 0, sz + 1.35, HALF); put(win(S, { w: 2.9, h: 1.35, curtain: S.c }), -1.3, 1.2, B); if (!S.lit || ctx.storm) sunPatch(S, -0.9, B + 1.3, 2.6, 2.2, 0.9);
  put(lowTable(S, 1.1), -1.0, 0, 0.35); onLowTable(S, -1.0, 0.35, 0, [seat_[0], 0.22]); party(S, -1.0, LOW(S), 0.35); put(P.lamp({ on: S.lit, shade: S.c }), sx - 2.05, 0, sz + 0.05); put(pouf(S), -0.9, 0, 1.75);
  const cx = 2.75; put(group(box(3, 0.42, 0.45, tier === 2 ? PAL.white : wood, 0, 0.12, 0), box(3.05, 0.05, 0.5, tint(wood, 0.05), 0, 0.54, 0), ...[-1, 0, 1].map(k => box(0.94, 0.34, 0.02, tint(wood, 0.05), k, 0.16, 0.23)), ...[-1.4, 1.4].map(x => box(0.05, 0.12, 0.4, PAL.char, x, 0, 0))), cx, 0, B + 0.3); put(mementos(S, { w: 1.1, room: 3 }), cx - 0.85, 0.59, B + 0.3); put(recordStack(S), cx + 0.2, 0.59, B + 0.3); put(tableLamp(S), cx + 1.2, 0.59, B + 0.28);
  for (const [i, y] of [1.35, 1.85].entries()) put(group(box(1.9, 0.045, 0.24, wood, 0, 0, 0.12), at(mementos(S, { w: 1.8, room: 4 + i, gap: 0.36 }), 0, 0.045, 0.13)), cx + (i ? 0.35 : -0.35), y, B); put(telly(S), R - 0.35, 0, 0.35, -HALF); treeOr(S, R - 0.6, B + 0.65, 1.7); corner(S, 'plant', L + 0.5, B + 0.5);
  corner(S, 'gear', 2.6, -1.5, 0); corner(S, 'pet', L + 0.7, 1.75); corner(S, 'kids', 1.7, 1.1, 0.4); corner(S, 'boxes', 0.65, 1.95, 0.6); elderThings(S, 0.75, sz + 0.05); if (S.phase.heat > 0.6) put(fan(S), 0.6, 0, B + 0.5, -0.1); put(gallery(S, { n: 4, w: 1.5, h: 0.8 }), L + 0.01, 1.5, 0.5, HALF); put(pendant(S, { y: 2.35, r: 0.36 }), -0.9, 2.35, 0.3);
  festive(S, { garland: [0, 2.82, 7], floor: [[2.8, 0.6], [-2.7, 2.0], [0.4, 1.2]], top: [-0.62, LOW(S), 0.25] }); sceneBits(S, [[2.6, 1.8], [-2.4, 2.1], [0.9, 2.1]]);
  return S.done({ main: [...seat_, 0.1, 'sit'], others: [[sx + 0.78, sz + 0.14, -0.3, 'sit'], [sx - 1.81, sz + 1.55, HALF - 0.2, 'sit'], [0.95, -0.2, -0.6], [2.0, 0.1, -0.7], [-0.1, 1.9, -0.2], [3.2, 1.35, -0.8]],
    lights: [{ x: -1.6, y: 1.9, z: 0.2, color: PAL.glow, intensity: 13, distance: 9 }, warm(cx + 0.8, 1.5, B + 1, 6, 6), warm(R - 0.9, 0.95, 0.3, 3, 4, 0x9fd8ea)],
    camera: { pos: [2, 2.95, 10], look: [0, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'REMOTE CAM', pos: [4.3, 1.5, 3], look: [-1.4, 0.85, -1], fov: 34 }, { name: 'CACTUS CAM', pos: [1.7, 1.7, 4.3], look: [-1.0, 0.8, -1.2], fov: 32 }] });
}
const recordStack = S => { const r = S.sub(29); return group(box(0.5, 0.1, 0.36, PAL.char), cyl(0.15, 0.15, 0.02, PAL.ink, -0.05, 0.1, 0, 12), cyl(0.05, 0.05, 0.025, S.a, -0.05, 0.1, 0, 7), ...[0, 1, 2, 3, 4, 5].map(i => rot(box(0.035, 0.31, 0.3, pick(r, [S.a, S.b, S.c, PAL.wine, PAL.navy, PAL.cream]), 0.34 + i * 0.045, 0, 0), 0, 0, -0.06))); };
/** Two couches face each other across the hearth. */
function livingHearth(S, ctx) {
  shell(S, { w: 10, d: 6 }); const { put, L, R, B, tier, wood } = S, x0 = 1.75, z0 = -0.1, on = (s, lx, t) => [...loc(s * x0, z0, -s * (HALF - 0.25), lx, 0.14), -s * t], seat_ = on(-1, 0.42, 1.2), stove_ = S.style === 'cabin' || S.style === 'modern' || tier === 0;
  put(patternRug(S, { w: 3.7, d: 2.8 }), 0, 0, 0.1); if (stove_) { put(woodStove(S), 0, 0, B + 0.52); put(gallery(S, { n: 4, w: 1.4, h: 0.8 }), -1.15, 1.6, B + 0.01); } else { put(fireplace(S), 0, 0, B); put(tier === 2 ? mirrorPane(S, 1, 0.9) : P.painting({ w: 1.1, h: 0.7, frame: wood, a: PAL.peach, b: S.b }), 0, 1.7, B + 0.2); }
  put(couch(S, { w: 2.1 }), -x0, 0, z0, HALF - 0.25); put(couch(S, { w: 2.1, color: S.a }), x0, 0, z0, -HALF + 0.25); put(lowTable(S, 1), 0, 0, 0.35); onLowTable(S, 0, 0.35, 0, [-0.36, 0.3, HALF]); party(S, 0, LOW(S), 0.35);
  window2(S, -3.55, { w: 1.4 }); window2(S, 3.55, { w: 1.4 }); put(books(S, { w: 1.1, h: 2.4, rows: 5 }), L + 0.2, 0, -0.55, HALF); put(memoryShelf(S, { w: 1.3, room: 3 }), L + 0.01, 1.4, 1.25, HALF); put(recordPlayer(S), L + 0.32, 0, 1.25, HALF); put(telly(S), R - 0.35, 0, 0.3, -HALF); put(P.lamp({ on: S.lit, shade: S.c }), -2.75, 0, -1.55); put(P.lamp({ on: S.lit, shade: S.c }), 2.75, 0, -1.55);
  treeOr(S, R - 0.85, B + 0.95); corner(S, 'gear', L + 0.95, B + 0.55); corner(S, 'pet', 0.95, -1.3); corner(S, 'kids', 2.95, 1.75, -0.4); corner(S, 'mess', -3.3, 2.1, 0.4); elderThings(S, -2.9, 1.0); if (S.phase.heat > 0.6) put(fan(S), 3.1, 0, 0.9, -0.8); put(memoryShelf(S, { w: 1, room: 4 }), R - 0.01, 1.7, 0.3, -HALF); put(pendant(S, { y: 2.4, r: 0.36 }), 0, 2.4, 0.2);
  festive(S, { garland: [0, 1.5, 2], floor: [[-0.95, 1.6], [1.3, 1.85], [3.3, -0.6]], top: [0.36, LOW(S), 0.2] }); sceneBits(S, [[0.9, 2.1], [-2.2, 2.1], [3.2, 1.9]]);
  return S.done({ main: [...seat_, 'sit'], others: [[...on(1, -0.42, 1.2), 'sit'], [...on(1, 0.42, 1.4), 'sit'], [-0.45, 1.5, 0.2], [0.75, -0.9, -0.4], [3.2, 0.5, -1], [-3.4, 0.6, 1]],
    lights: [{ x: 0, y: 2, z: 0.6, color: PAL.glow, intensity: 11, distance: 9 }, warm(0, 0.6, B + 0.95, S.season === 0 || S.season === 3 ? 9 : 4, 6, 0xff9a50), warm(-2.6, 1.7, -1.3, 6, 5)],
    camera: { pos: [1.4, 3, 10], look: [0, 1.05, -0.5], fov: 26 }, cameras: [{ name: 'MANTEL CAM', pos: [1.3, 1.9, 3.9], look: [-1.2, 0.8, -0.5], fov: 36 }, { name: 'EMBER CAM', pos: [2.9, 1.4, 3.6], look: [-1, 0.85, -0.4], fov: 34 }] });
}
/** Tall room: sleeping gallery with a ladder, a glass wall, the couch out in the middle. */
function livingLoft(S, ctx) {
  shell(S, { w: 10.8, d: 6.2, h: 3.7 }); const { put, L, R, B, tier, wood } = S, sx = -0.9, sz = -0.75, seat_ = [sx - 0.45, sz + 0.14], st = tint(PAL.char, 0.03);
  put(win(S, { w: 3.4, h: 2.35, curtain: S.style === 'loft' || S.style === 'industrial' ? null : S.c, kind: 'steel' }), -1.9, 0.75, B); if (!S.lit || ctx.storm) sunPatch(S, -1.5, B + 1, 3.2, 2.4, 1); put(patternRug(S, { w: 3.9, d: 2.5 }), sx + 0.1, 0, 0.5); put(couch(S, { w: 2.4 }), sx, 0, sz); put(consoleTable(S, 1.8), sx, 0, sz - 0.72);
  put(lowTable(S, 1.3), sx + 0.1, 0, 0.65); onLowTable(S, sx + 0.1, 0.65, 0, [seat_[0], 0.55]); party(S, sx + 0.1, LOW(S), 0.65); put(armchair(S), sx - 2.15, 0, 0.55, 0.95);
  // the gallery
  const gx = R - 1.7; put(box(3.4, 0.16, 2.1, wood), gx, 2.2, B + 1.05); for (const z of [2]) put(box(0.1, 2.2, 0.1, st), gx - 1.6, 0, B + z); put(box(0.1, 2.2, 0.1, st), R - 0.12, 0, B + 2); put(box(3.4, 0.05, 0.05, st), gx, 3.15, B + 2.05); for (let i = 0; i < 9; i++) put(box(0.03, 0.8, 0.03, st), gx - 1.65 + i * 0.41, 2.36, B + 2.05); put(group(box(1.9, 0.24, 1.2, PAL.white), box(1.2, 0.26, 1.24, S.a, 0.3, 0, 0), box(0.35, 0.12, 0.5, PAL.white, -0.7, 0.24, 0)), gx + 0.4, 2.36, B + 0.75);
  put(group(...[-0.24, 0.24].map(x => beam([x, 0, 0.62], [x, 3.0, 0], 0.06, wood)), ...[0, 1, 2, 3, 4, 5, 6].map(i => box(0.46, 0.04, 0.09, wood, 0, 0.32 + i * 0.32, 0.62 - (0.32 + i * 0.32) * 0.207 - 0.02))), gx - 1.0, 0, B + 2.05);
  put(telly(S), gx + 0.55, 0, B + 0.35); put(gallery(S, { n: 4, w: 1.7, h: 0.8 }), gx + 0.3, 1.35, B + 0.01); put(books(S, { w: 1.3, h: 1.9, rows: 4 }), R - 0.2, 0, B + 1.25, -HALF); put(memoryShelf(S, { w: 1.4, room: 3 }), R - 0.01, 1.4, 1.0, -HALF); put(recordPlayer(S), R - 0.35, 0, 1.0, -HALF);
  put(P.lamp({ h: 1.8, on: S.lit, shade: S.c }), sx + 1.65, 0, sz - 0.2); treeOr(S, L + 0.7, B + 0.75); corner(S, 'gear', L + 0.65, 1.7, HALF - 0.3); corner(S, 'pet', L + 1.9, B + 0.55); corner(S, 'kids', 2.25, 1.75, -0.3); corner(S, 'boxes', -3, 2.2, 0.5); elderThings(S, -3.1, -0.45); if (S.phase.heat > 0.6) put(fan(S), 1.1, 0, -1.6, -0.2); put(P.painting({ w: 0.9, h: 1.3, frame: PAL.char, a: S.a, b: S.c }), L + 0.01, 1.3, 0.2, HALF); put(pendant(S, { y: 2.5, top: 3.7, r: 0.38, style: 'cage' }), sx, 2.5, 0.4);
  festive(S, { garland: [-1.9, 3.35, 3.8], floor: [[1.2, 1.1], [-2.5, 1.9], [2.9, 1.2]], top: [sx + 0.62, LOW(S), 0.52] }); sceneBits(S, [[1.4, 1.9], [-2.4, 2.1], [3.3, 2.0]]);
  return S.done({ main: [...seat_, 0.1, 'sit'], others: [[sx + 0.42, sz + 0.14, -0.25, 'sit'], [sx - 2.1, 0.6, 0.95, 'sit'], [1.15, 0.2, -0.6], [2.3, 0.75, -0.7], [0.4, 1.85, -0.3], [-2.4, 1.6, 0.5]],
    lights: [{ x: sx - 0.2, y: 2.2, z: 0.6, color: PAL.glow, intensity: 13, distance: 9 }, warm(gx, 1.7, B + 1.3, 7, 6), warm(gx + 0.5, 1, B + 1, 3, 4, 0x9fd8ea)],
    camera: { pos: [1.9, 3.1, 10.2], look: [0, 1.4, -0.5], fov: 28 }, cameras: [{ name: 'GALLERY CAM', pos: [3.2, 3.0, 3.6], look: [-1.2, 0.7, -0.4], fov: 40 }, { name: 'AMPLIFIER CAM', pos: [-4.2, 1.5, 3.9], look: [0.3, 0.9, -0.6], fov: 36 }] });
}
/** Small, full and warm: a wall of books around a window seat. */
function livingSnug(S, ctx) {
  shell(S, { w: 9.2, d: 5.6 }); const { put, L, R, B, tier, wood } = S, sx = -0.55, sz = -0.35, ry = 0.28, seatAt = lx => loc(sx, sz, ry, lx, 0.14), seat_ = seatAt(-0.42), wx = -0.9;
  put(books(S, { w: 1.5, h: 2.6, rows: 6 }), wx - 1.85, 0, B + 0.2); put(books(S, { w: 1.5, h: 2.6, rows: 6 }), wx + 1.85, 0, B + 0.2); put(box(2.2, 0.35, 0.36, wood), wx, 2.27, B + 0.18); put(win(S, { w: 1.6, h: 1.25 }), wx, 0.95, B); put(group(box(2.1, 0.42, 0.5, wood), box(2.05, 0.09, 0.46, S.b, 0, 0.42, 0.01), at(cushion(S.a, 0.36), -0.75, 0.5, -0.02, 0.3), at(cushion(S.c, 0.34), 0.75, 0.5, -0.02, -0.3)), wx, 0, B + 0.26); if (!S.lit || ctx.storm) sunPatch(S, wx + 0.2, B + 1, 1.5, 1.6, 0.8);
  put(ringRug(1.65, S.a, S.c), 0, 0, 0.75); put(couch(S, { w: 2 }), sx, 0, sz, ry); put(lowTable(S, 0.95), 0.05, 0, 1.0, 0.1); onLowTable(S, 0.05, 1.0, 0.1, [-0.25, 0.92, 0.2]); party(S, 0.05, LOW(S), 1.0); put(armchair(S), 1.95, 0, 0.35, -0.75);
  put(woodStove(S), 2.75, 0, B + 0.52); put(gallery(S, { n: 3, w: 1.1, h: 0.7 }), R - 0.9 + 0.35, 1.6, B + 0.01); if (S.hob === 26 || S.hob2 === 26) put(piano(S), R - 0.35, 0, 0.35, -HALF); else put(telly({ ...S, tier: min(1, tier) }), R - 0.35, 0, 0.5, -HALF); put(memoryShelf(S, { w: 1.3, room: 3 }), R - 0.01, 1.6, 0.4, -HALF);
  put(P.lamp({ on: S.lit, shade: S.c }), -1.95, 0, -1.15); put(group(roundTable(0.32, wood, 0.6), at(globe(), 0, 0.6, 0)), L + 0.5, 0, 0.2); put(memoryShelf(S, { w: 1.1, room: 4 }), L + 0.01, 1.5, 0.3, HALF); treeOr(S, L + 0.75, 1.3, 1.6); corner(S, 'gear', -2.75, B + 0.95, 0.3); corner(S, 'pet', 1.35, -1.35); corner(S, 'kids', 1.55, 1.75, 0.3); corner(S, 'papers', -2.3, 1.55, 0.3); elderThings(S, 2.75, 1.0);
  put(pendant(S, { y: 2.3, r: 0.34 }), 0.1, 2.3, 0.7); if (S.phase.heat > 0.6) put(fan(S), 0.95, 0, -1.95, -0.1); festive(S, { garland: [wx, 2.72, 5], floor: [[-1.4, 1.8], [3.3, 1.8], [2.4, 1.7]], top: [0.4, LOW(S), 1.15] }); sceneBits(S, [[-1.5, 1.9], [3, 1.9]]);
  return S.done({ main: [...seat_, ry, 'sit'], others: [[...seatAt(0.45), ry - 0.3, 'sit'], [1.9, 0.42, -0.75, 'sit'], [0.85, -0.7, -0.4], [-2.4, 0.65, 0.8], [wx + 0.2, B + 0.4, 0.1, 'sit', 0.03], [2.9, -0.7, -0.6]],
    lights: [{ x: -1.4, y: 1.9, z: 0.4, color: PAL.glow, intensity: 11, distance: 8 }, warm(2.7, 0.9, B + 1.2, 7, 6, 0xff9a50), warm(wx, 2.2, B + 1, 4, 5)],
    camera: { pos: [1.7, 2.8, 9], look: [0, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'DICTIONARY CAM', pos: [2.4, 1.9, 3.6], look: [-0.9, 0.8, -0.4], fov: 36 }, { name: 'TEAPOT CAM', pos: [-1.9, 1.2, 4.2], look: [0, 0.9, -0.4], fov: 34 }] });
}

/* Bedrooms */
const quilt = (S, bed, w) => { const b = bed.userData.bed.made, cs = [S.a, S.b, S.c, PAL.cream]; for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) add(b, box(w / 5 - 0.03, 0.02, 0.34, cs[(i + j * 2) % 4], (i - 2) * w / 5, 0.565, 0.05 + j * 0.37)); };
const rockingChair = S => group(armchair(S, { color: S.b, kind: 'frame' }), ...[-0.34, 0.34].map(x => group(beam([x, 0.05, -0.5], [x, 0.0, 0], 0.05, S.wood), beam([x, 0, 0], [x, 0.05, 0.5], 0.05, S.wood))));
/** Everything about sleeping in a bed at (bx, bz, ry): the bed, night stands, who lies where. */
function sleeping(S, bx, bz, ry, { w, stands = [-1, 1], blanket } = {}) {
  const { put, tier, st, age } = S, elder = age >= 68, couple = S.pair; w ??= couple ? 1.85 : tier === 0 ? 1.15 : 1.5; const b = bedFor(S, { w, blanket, messy: tier === 0 || S.mess > 0.6 }), T = S.local(bx, bz, ry), r = S.sub(51); put(b, bx, 0, bz, ry); if (elder) quilt(S, b, w);
  for (const s of stands) { const lx = s * (w / 2 + (S.fam('bed') === 'platform' ? 0.55 : 0.42)); T(dresser(S, { w: 0.5, h: 0.52, rows: 2, cols: 1, color: tier === 0 ? 0xb08a5c : S.wood }), lx, 0, -0.85); T(tableLamp(S), lx, 0.57, -0.93); T(s === stands[0] ? elder ? group(cyl(0.03, 0.03, 0.08, 0xe08a3c, 0, 0, 0, 7), at(cyl(0.035, 0.03, 0.1, 0xbfe0e6, 0, 0, 0, 7), -0.1, 0, 0.04)) : S.ctx.meal && /drink|breakfast/.test(S.ctx.meal.meal) && safe(() => makeDrink(S.ctx.meal)) || P.mug(S.a) : couple ? P.mug(S.b) : P.bookStack(r, 2), lx + 0.13, 0.57, -0.7, 0.3); }
  const lx = couple ? w * 0.24 : 0; return { w, couple, elder, T, me: [...loc(bx, bz, ry, -lx, 0), ry, 'lie', 0.57], you: couple ? [...loc(bx, bz, ry, lx, 0), ry, 'lie', 0.57] : null };
}
const closet = (S, x, z, ry = 0) => { const { put, tier } = S, r = S.sub(52); if (tier) return put(wardrobe(S, { w: tier === 2 ? 1.9 : 1.3, open: r() < 0.4 }), x, 0, z, ry);
  put(group(roll(0.02, 1.2, PAL.steel, 0, 1.55, 0, 6), ...[-0.6, 0.6].map(x => box(0.03, 1.55, 0.03, PAL.steel, x, 0, 0)), box(1.2, 0.03, 0.36, PAL.steel, 0, 0.1, 0), ...Array.from({ length: 7 }, (_, i) => { const h = range(r, 0.6, 0.95); return box(0.05, h, 0.34, pick(r, [S.a, S.b, S.c, PAL.navy, PAL.cream]), -0.45 + i * 0.14, 1.52 - h, 0); })), x, 0, z, ry); };
const suitcase = S => /vacation|pack/.test(S.scene) && group(box(0.7, 0.16, 0.5, S.b), rot(box(0.7, 0.05, 0.5, S.b, 0, 0.16, -0.25), -1.3), box(0.6, 0.06, 0.4, S.a, 0, 0.15, 0), box(0.24, 0.08, 0.3, PAL.cream, 0.15, 0.16, 0));
const bedroomShell = (S, o) => { const elder = S.age >= 68; return shell(S, { w: 9.8, d: 5.8, floor: S.tier === 2 && S.arch.floor !== 'concrete' ? 'carpet' : undefined, paper: S.walls(elder && S.paper === 'accent' ? 'stripes' : S.paper), ...o }); };
/** Late things: a rocking chair, a stick; before that, a pouf. */
const seatCorner = (S, x, z, ry) => { if (S.age >= 68) { S.put(rockingChair(S), x, 0, z, ry); S.put(group(beam([0, 0, 0], [0, 0.85, 0.02], 0.03, S.wood), box(0.03, 0.03, 0.16, S.wood, 0, 0.84, 0.06)), x - 0.55, 0, z - 0.4, 0.4); return [[x, z + 0.05, ry, 'sit']]; } S.put(pouf(S), x - 0.3, 0, z + 0.3); return []; };
const nightCams = (bx, bz, x = 1.8) => [{ name: 'ALARM CLOCK CAM', pos: [x, 1.6, 2.7], look: [bx, 0.75, bz], fov: 36 }, { name: 'WARDROBE CAM', pos: [4.4, 2.6, 3.2], look: [-1.2, 0.6, -1], fov: 40 }];

function bedHead(S) {
  bedroomShell(S); const { put, L, R, B, tier, wood } = S, r = S.sub(53), bx = -0.55, bz = B + 1.22, w0 = S.pair ? 1.85 : 1.5; put(patternRug(S, { w: w0 + 1.7, d: 1.9 }), bx, 0, bz + 0.55);
  const N = sleeping(S, bx, bz, 0), { couple, elder } = N; put(couple ? P.painting({ w: 1.1, h: 0.6, frame: wood, a: PAL.peach, b: PAL.teal }) : gallery(S, { n: 3, w: 1.3, h: 0.5 }), bx, tier === 2 || S.fam('bed') !== 'slat' ? 1.75 : 1.5, B + 0.01); put(win(S, { w: 1.4, h: 1.5, curtain: S.c, sill: P.plant({ h: 0.35, pot: S.a }) }), L + 1.35, 0.95, B); if (!S.lit || S.ctx.storm) sunPatch(S, L + 1.5, B + 0.9, 1.4, 2.2, 0.9);
  put(dresser(S, { w: 1.1 }), 2.3, 0, B + 0.27); put(mirrorPane(S, 0.7, 0.85), 2.3, 1.25, B); put(mementos(S, { w: 0.9, room: 5 }), 2.3, 0.9, B + 0.27); closet(S, R - (tier === 2 ? 1.05 : 0.8), B + 0.34); put(P.door({ color: tier === 2 ? PAL.white : wood }), R - 0.01, 0, -0.35, -HALF); if (tier === 2) put(P.tv({ w: 1.1 }), R - 0.05, 1.2, 1.3, -HALF);
  const extra = seatCorner(S, 3.25, 0.45, -0.7); put(shoes(S.a), bx + N.w / 2 + 0.45, 0.03, 0.1, 0.5); corner(S, 'laundry', R - 0.45, 1.6) || corner(S, 'plant', R - 0.45, 1.6); corner(S, 'plant', L + 0.42, 0.2); if (S.st.pet !== 3) corner(S, 'pet', L + 0.7, 1.5); corner(S, 'gear2', L + 0.55, B + 0.95, HALF); corner(S, 'mess', 0.9, 1.9, 0.5); const sc = suitcase(S); if (sc) put(sc, 2.2, 0, 1.6, 0.3); if (S.phase.heat > 0.6) put(fan(S), 1.35, 0, B + 0.5, -0.3); put(pendant(S, { y: 2.4, r: 0.32 }), 0.4, 2.4, 0.1); festive(S, { garland: [0, 2.78, 6] });
  return S.done({ main: N.me, others: [couple ? N.you : [1.4, -0.5, -0.8], [1.5, 0.35, -0.5], [2.2, -0.9, -0.4], ...extra, [0.9, 1.35, -0.3], ...(couple ? [[1.4, -0.5, -0.8]] : [])], lights: [{ x: bx - N.w / 2 - 0.4, y: 1.15, z: bz - 0.5, color: PAL.glow, intensity: 7, distance: 6 }, warm(0.6, 2.2, 0.9, 8, 8)], camera: { pos: [2.4, 3.2, 9.4], look: [-0.05, 1.02, -0.5], fov: 26 }, cameras: nightCams(bx, bz) });
}
function bedSide(S) {
  bedroomShell(S); const { put, L, R, B, tier, wood } = S, bx = L + 1.22, bz = -0.75; put(patternRug(S, { w: 2.6, d: 2.8 }), bx + 1.1, 0, bz + 0.2); const N = sleeping(S, bx, bz, HALF, { stands: S.pair ? [-1, 1] : [-1] }), { couple } = N;
  put(gallery(S, { n: 3, w: 1.4, h: 0.6 }), L + 0.01, 1.7, bz, HALF); put(win(S, { w: 1.8, h: 1.45, curtain: S.c, sill: flowers(S.sub(54)) }), -0.4, 1.0, B); put(dresser(S, { w: 1.4 }), -0.4, 0, B + 0.27); put(mementos(S, { w: 1.2, room: 5 }), -0.4, 0.9, B + 0.27); if (!S.lit || S.ctx.storm) sunPatch(S, 0.3, B + 0.9, 1.7, 2.2, 0.9);
  put(mirrorPane(S, 0.6, 1.5), 1.55, 0.35, B); closet(S, R - (tier === 2 ? 1.05 : 0.8), B + 0.34); put(P.door({ color: tier === 2 ? PAL.white : wood }), R - 0.01, 0, -0.35, -HALF); if (tier === 2) put(P.tv({ w: 1.2 }), 2.75, 1.35, B + 0.03);
  const extra = seatCorner(S, 3.25, 0.45, -0.7); put(shoes(S.a), bx + 1.6, 0.03, bz + 0.7, 0.5); corner(S, 'laundry', R - 0.45, 1.6) || corner(S, 'plant', R - 0.45, 1.6); corner(S, 'plant', L + 0.42, 1.95); if (S.st.pet !== 3) corner(S, 'pet', 3.4, 1.75); corner(S, 'gear2', 2.75, B + 0.45); corner(S, 'mess', 0.2, 1.75, 0.5); const sc = suitcase(S); if (sc) put(sc, 2.2, 0, 1.6, 0.3); if (S.phase.heat > 0.6) put(fan(S), 0.75, 0, B + 0.5, -0.4); put(pendant(S, { y: 2.4, r: 0.32 }), 0.4, 2.4, 0.1); festive(S, { garland: [0, 2.78, 6] });
  return S.done({ main: N.me, others: [couple ? N.you : [1.4, -0.5, -0.8], [1.5, 0.45, -0.7], [2.2, -0.9, -0.4], ...extra, [-0.9, 1.5, -0.3], ...(couple ? [[1.4, -0.5, -0.8]] : [])], lights: [{ x: bx - 0.4, y: 1.15, z: bz + N.w / 2 + 0.3, color: PAL.glow, intensity: 7, distance: 6 }, warm(0.6, 2.2, 0.9, 8, 8)], camera: { pos: [2.2, 3.2, 9.4], look: [-0.05, 1.02, -0.5], fov: 26 }, cameras: [{ name: 'ALARM CLOCK CAM', pos: [1.6, 1.5, 3.2], look: [bx, 0.75, bz], fov: 34 }, nightCams(bx, bz)[1]] });
}
/** The bed in a niche between built-in cupboards, under a wide window. */
function bedNiche(S) {
  bedroomShell(S, { w: 9.4 }); const { put, L, R, B, tier, wood } = S, bx = 0.35, bz = B + 1.25, c = S.fam('kit') === 'flat' ? PAL.white : tint(wood, 0.03); put(ringRug(1.9, S.c, S.a), bx, 0, bz + 0.75);
  const N = sleeping(S, bx, bz, 0, { stands: [] }), { couple } = N, nx = 1.32; for (const s of [-1, 1]) put(group(box(1.1, 2.55, 0.58, c), ...[-1, 1].map(k => box(0.5, 1.75, 0.02, tint(c, 0.04), k * 0.265, 0.72, 0.295)), ...[-1, 1].map(k => box(0.5, 0.52, 0.02, tint(c, 0.04), k * 0.265, 0.12, 0.295)), ...[-1, 1].map(k => handle(S, k * 0.05, 1.3, 0.32, 0.025, 0.2))), bx + s * (nx + 0.55), 0, B + 0.29);
  put(box(2 * nx, 0.36, 0.58, c), bx, 2.19, B + 0.29); put(win(S, { w: 1.7, h: 0.85, kind: S.arch.win === 'tall' ? 'sash' : S.arch.win }), bx, 1.32, B); for (const s of [-1, 1]) put(ball(0.08, PAL.glow, 0, 0, 0, 1, { glow: S.lit ? 1.3 : 0.25 }), bx + s * (nx - 0.1), 1.35, B + 0.5); for (const s of [-1, 1]) put(box(0.22, 0.05, 0.4, wood), bx + s * (nx - 0.12), 0.95, B + 0.25);
  put(win(S, { w: 1.5, h: 1.4, curtain: S.c }), L + 0.011, 1, -0.6, HALF); if (!S.lit || S.ctx.storm) sunPatch(S, L + 1.1, -0.9, 1.3, 1.7, 0.6); put(group(P.table({ w: 1.15, d: 0.45, h: 0.76, color: wood })), L + 0.35, 0, 1.35, HALF); put(mementos(S, { w: 0.9, room: 5 }), L + 0.35, 0.76, 1.35, HALF); put(mirrorPane(S, 0.6, 0.7), L + 0.01, 1.2, 1.35, HALF); put(P.door({ color: tier === 2 ? PAL.white : wood }), R - 0.01, 0, -1.2, -HALF); put(memoryShelf(S, { w: 1, room: 6 }), R - 0.01, 1.5, 0.35, -HALF);
  const extra = seatCorner(S, 3.3, 0.35, -0.7); put(gallery(S, { n: 3, w: 1.1, h: 0.7 }), L + 0.95, 1.55, B + 0.01); corner(S, 'gear2', L + 0.85, B + 0.45); corner(S, 'plant', R - 0.5, B + 0.55); corner(S, 'laundry', R - 0.5, 1.75); if (S.st.pet !== 3) corner(S, 'pet', L + 1.2, 2.1); corner(S, 'mess', 2.1, 1.85, 0.4); const sc = suitcase(S); if (sc) put(sc, -1.9, 0, 1.2, 0.3); if (S.phase.heat > 0.6) put(fan(S), 2.95, 0, B + 0.9, -0.5); put(pendant(S, { y: 2.4 }), bx, 2.4, 0.4); festive(S, { garland: [bx, 2.8, 5] });
  return S.done({ main: N.me, others: [couple ? N.you : [2, -0.75, -0.9], [-1.4, -0.6, 0.9], [2.1, 0.5, -0.7], ...extra, [-1.0, 1.0, 0.4], ...(couple ? [[2, -0.75, -0.9]] : [])], lights: [{ x: bx - 1, y: 1.4, z: B + 1.1, color: PAL.glow, intensity: 6, distance: 6 }, warm(-1, 2.2, 0.9, 8, 8)], camera: { pos: [2, 3.2, 9.2], look: [0, 1.02, -0.5], fov: 26 }, cameras: nightCams(bx, bz, 2.4) });
}
/** A big plain room: bed on the diagonal, a folding screen, clothes on a rail. */
function bedScreen(S) {
  bedroomShell(S, { w: 10 }); const { put, L, R, B, tier, wood } = S, ry = 0.62, bx = -2.35, bz = -0.95; put(P.rug({ w: 3.4, d: 2.3, color: S.a, edge: S.c }), bx + 1.1, 0, 0.35, 0.3); const N = sleeping(S, bx, bz, ry, { stands: [1] }), { couple } = N;
  put(group(...[0, 1, 2, 3].map(i => { const a = i % 2 ? 0.45 : -0.45; return at(group(box(0.62, 1.75, 0.03, i % 2 ? S.b : tint(S.b, 0.04)), box(0.66, 0.05, 0.05, wood, 0, 1.75, 0), box(0.04, 1.8, 0.05, wood, -0.31, 0, 0)), (i - 1.5) * 0.55, 0, 0, a); })), 2.05, 0, B + 0.55); put(win(S, { w: 2.2, h: 1.6, curtain: S.c, sill: P.plant({ h: 0.4, pot: S.a }) }), 0.0, 0.9, B); if (!S.lit || S.ctx.storm) sunPatch(S, 0.4, B + 0.9, 2, 2.2, 0.9); put(P.plant({ h: 1.8, pot: S.a }), L + 0.55, 0, B + 0.55);
  put(group(at(dresser(S, { w: 1.5, h: 0.75 }), 0, 0, 0), at(mementos(S, { w: 1.2, room: 5 }), 0, 0.8, 0)), R - 0.3, 0, 0.35, -HALF); put(mirrorPane(S, 0.8, 0.8), R - 0.01, 1.25, 0.35, -HALF); closet(S, R - (tier === 2 ? 1.1 : 0.9), B + 0.36); put(P.door({ color: tier === 2 ? PAL.white : wood }), L + 0.01, 0, 1.35, HALF); put(group(P.painting({ w: 0.9, h: 1.1, frame: wood, a: S.c, b: S.a })), -1.95, 1.45, B + 0.01);
  const extra = seatCorner(S, 3.1, 0.95, -0.8); put(P.lamp({ on: S.lit, shade: S.c }), 3.45, 0, -0.95); corner(S, 'gear2', 1.0, B + 1.25, -0.2); corner(S, 'laundry', R - 0.5, 1.85); if (S.st.pet !== 3) corner(S, 'pet', L + 1.6, 2.2); corner(S, 'mess', 0.3, 2.05, 0.4); const sc = suitcase(S); if (sc) put(sc, 1.8, 0, 1.7, 0.3); if (S.phase.heat > 0.6) put(fan(S), 1.35, 0, -0.9, -0.7); put(pendant(S, { y: 2.35, r: 0.36 }), 0.2, 2.35, 0.2); festive(S, { garland: [0, 2.8, 7] });
  return S.done({ main: N.me, others: [couple ? N.you : [0.45, -0.75, -0.8], [0.6, 0.55, -0.7], [1.7, -0.35, -0.8], ...extra, [-0.55, 1.6, -0.2], ...(couple ? [[0.45, -0.75, -0.8]] : [])], lights: [{ x: bx + 1.1, y: 1.2, z: bz - 0.7, color: PAL.glow, intensity: 7, distance: 6 }, warm(0.8, 2.2, 0.8, 8, 8)], camera: { pos: [2.1, 3.2, 9.6], look: [-0.05, 1.02, -0.5], fov: 26 }, cameras: [{ name: 'SCREEN CAM', pos: [2.0, 1.8, 2.8], look: [bx, 0.75, bz + 0.2], fov: 36 }, { name: 'SOCK DRAWER CAM', pos: [4.2, 2.5, 3], look: [-1.4, 0.6, -0.8], fov: 40 }] });
}
function nurseryHills(S, ctx) {
  nurseryShell(S, ctx, { w: 8.4, d: 5 }); const { rng, put, L, R, B, tier, wood } = S;
  // painted wall: moon or sun, clouds, hills, stars
  const cl = PAL.white; for (const [x, y, k] of [[-2.7, 2.35, 1], [2.9, 2.5, 0.8], [0.9, 2.6, 0.6]]) put(group(coin(0.2, 0.014, cl, 0, 0, 0, 9), coin(0.15, 0.014, cl, 0.22, -0.04, 0, 9), coin(0.14, 0.014, cl, -0.22, -0.05, 0, 9)), x, y, B + 0.012, 0, k);
  for (const [x, w, h, c] of [[-1.7, 2.6, 0.75, PAL.sage], [0.3, 3, 0.55, PAL.mint], [2.4, 2.8, 0.85, tint(PAL.sage, 0.05)]]) put(tri(w, h, 0.012, c, 0, 0, 0), x, 1.1, B + 0.02);
  for (let i = 0; i < 9; i++) put(rot(box(0.07, 0.07, 0.012, PAL.butter), 0, 0, 0.78), range(rng, L + 0.4, R - 0.4), range(rng, 1.95, 2.75), B + 0.014);
  const cx = -0.55, cz = -0.75; put(ringRug(1.5, S.a, S.c), cx + 0.35, 0, 0.35); put(crib(S, tier === 0 ? 0xc7a877 : tier === 1 ? PAL.white : S.wood), cx, 0, cz); put(mobile(S, 2.35), cx, 2.35, cz); put(teddy(PAL.honey), cx + 0.42, 0.56, cz - 0.15, -0.7, 0.7);
  if (tier === 2) for (const x of [-0.75, 0.75]) put(box(0.35, 2, 0.06, PAL.white), cx + x, 1, B + 0.16);
  // window, moon lamp, changing table
  put(win(S, { w: 1.3, h: 1.35, curtain: S.a }), L + 1.35, 1.05, B); if (!S.lit || ctx.storm) sunPatch(S, L + 1.5, B + 0.9, 1.3, 2, 0.8);
  const dx = 2.05; put(dresser(S, { w: 1.3, h: 0.86, color: tier === 0 ? wood : PAL.white }), dx, 0, B + 0.28); put(group(box(0.72, 0.09, 0.44, S.a), box(0.72, 0.07, 0.08, tint(S.a, 0.05), 0, 0.09, -0.18)), dx - 0.2, 0.91, B + 0.28); put(group(...[0, 1, 2].map(i => box(0.2, 0.05, 0.16, i % 2 ? S.a : PAL.white, 0, i * 0.05, 0))), dx + 0.45, 0.91, B + 0.25); put(group(box(1.2, 0.05, 0.24, wood), at(mementos(S, { w: 1.1, room: 6 }), 0, 0.05, 0)), dx, 1.72, B + 0.14);
  put(coin(0.2, 0.06, PAL.butter, 0, 0, 0, 14, { glow: S.lit ? 1.1 : 0.35 }), 0.75, 2.05, B + 0.02); put(coin(0.17, 0.07, S.wall, 0, 0, 0, 14), 0.85, 2.1, B + 0.021);
  // rocking chair and lamp
  const rx = L + 1.25, rz = 0.55; put(group(armchair(S, { color: S.a }), ...[-0.34, 0.34].map(x => group(beam([x, 0.05, -0.55], [x, 0.0, 0], 0.05, wood), beam([x, 0, 0], [x, 0.05, 0.55], 0.05, wood)))), rx, 0, rz, 0.85); put(P.lamp({ on: S.lit, shade: PAL.butter }), L + 0.45, 0, -0.2); put(roundTable(0.24, wood, 0.48), rx + 0.15, 0, rz + 0.95); put(bottle(PAL.white, 0.2), rx + 0.15, 0.48, rz + 0.95);
  put(P.shelf({ w: 1, h: 1.1, rng, rows: 3, color: tier === 0 ? wood : PAL.white }), R - 0.2, 0, -0.3, -HALF); put(teddy(PAL.sage), R - 0.25, 1.1, -0.5, -HALF); put(rocket(), R - 0.25, 1.1, 0, 0);
  const ts = toys(S, 5); put(ts[1], 1.55, 0, 0.7, 0.2); put(ts[2], 2.3, 0, 1.25); put(ts[3], 0.9, 0, 1.45, 0.4); put(ts[0], 3, 0, 0.3, -0.6);
  put(bunting(S, 3.4, 9, 0.22), 1.6, 2.78, B + 0.05); put(group(cyl(0.2, 0.17, 0.42, PAL.white, 0, 0, 0, 9)), 3.1, 0, B + 0.35); festive(S, { garland: [-0.4, 2.85, 3], tree: [R - 0.6, 1.1, 0.9], floor: [[2.6, 1.9]] }); corner(S, 'laundry', L + 0.5, 1.9); if (S.phase.heat > 0.6) put(fan(S), 3.4, 0, B + 0.6, -0.4);
  const infant = S.age < 3, cot = [cx, cz, HALF, 'lie', 0.59];
  return S.done({ main: infant ? cot : [rx + 0.04, rz + 0.04, 0.85, 'sit'], others: [infant ? [cx - 0.1, cz + 0.85, PI - 0.5] : cot, [infant ? rx + 0.04 : cx + 1.1, infant ? rz + 0.04 : cz + 0.55, infant ? 0.85 : -0.9, infant ? 'sit' : 'stand'], [1.5, -0.35, -0.8], [-0.9, 1.4, 0.4], [2.5, -0.2, -0.9]],
    lights: [{ x: L + 0.6, y: 1.6, z: 0, color: PAL.glow, intensity: 7, distance: 6 }, { x: 0.8, y: 1.9, z: B + 0.7, color: 0xffd58a, intensity: 5, distance: 6 }],
    camera: { pos: [1.9, 2.7, 8.1], look: [-0.05, 1.12, -0.5], fov: 26 }, cameras: [{ name: 'TEDDY CAM', lens: 'button', pos: [3.3, 1.35, 1.9], look: [-0.9, 0.75, -0.5], fov: 34 }, { name: 'MOBILE CAM', pos: [cx + 0.9, 2.5, 2.2], look: [cx, 0.6, cz], fov: 32 }] });
}

function bathClassic(S, ctx) {
  bathShell(S, ctx, { w: 7.8, d: 4.8 }); const { rng, put, L, R, B, tier, wood } = S;
  const tile = tier === 2 ? 0xf0ebe0 : tier === 1 ? pick(S.sub(7), [PAL.mint, S.a, PAL.rose, PAL.sky]) : 0xc9c3a8;
  for (let r = 0; r < 5; r++) for (let i = 0; i < 26; i++) { const t = (i + r) % 2 && r === 4 ? S.c : tint(tile, range(rng, -0.02, 0.02)), x = L + 0.16 + i * 0.3; if (x < R && !(tier === 0 && rng() < 0.06)) put(box(0.28, 0.24, 0.018, t), x, 0.14 + r * 0.26, B + 0.012); }
  put(box(7.8, 0.05, 0.05, PAL.white), 0, 1.45, B + 0.03);
  // tub
  const tx = L + 1.35, tz = B + 0.62, lw = 1.95, tubC = tier === 0 ? 0xe5dcc4 : PAL.white;
  put(group(box(lw, 0.5, 0.06, tubC, 0, 0.12, 0.38), box(lw, 0.5, 0.06, tubC, 0, 0.12, -0.38), box(0.06, 0.5, 0.8, tubC, -lw / 2, 0.12, 0), box(0.06, 0.5, 0.8, tubC, lw / 2, 0.12, 0), box(lw, 0.06, 0.8, tubC, 0, 0.1, 0), box(lw + 0.12, 0.05, 0.1, tint(tubC, -0.03), 0, 0.6, 0.4), box(lw + 0.12, 0.05, 0.1, tint(tubC, -0.03), 0, 0.6, -0.4), box(0.1, 0.05, 0.9, tint(tubC, -0.03), -lw / 2, 0.6, 0), box(0.1, 0.05, 0.9, tint(tubC, -0.03), lw / 2, 0.6, 0), box(lw - 0.06, 0.03, 0.72, 0x8fc4cc, 0, 0.47, 0),
    ...(tier === 1 ? legs(lw - 0.2, 0.7, 0.13, 0.09, PAL.mustard) : [box(lw, 0.12, 0.82, tier === 0 ? tint(tubC, -0.08) : S.b)]), ...Array.from({ length: 9 }, (_, i) => ball(range(rng, 0.07, 0.13), PAL.white, range(rng, -0.8, 0.5), 0.5, range(rng, -0.22, 0.24), 0))), tx, 0, tz);
  put(group(beam([0, 0.6, 0], [0, 0.86, 0], 0.035, S.metal), beam([0, 0.86, 0], [-0.18, 0.86, 0], 0.035, S.metal)), tx + lw / 2 - 0.05, 0, tz - 0.1);
  const duck = live(group(ball(0.07, PAL.butter, 0, 0.05, 0, 1), ball(0.05, PAL.butter, 0.04, 0.13, 0, 1), cone(0.02, 0.05, PAL.clay, 0.085, 0.13, 0, 4).rotateZ(-HALF))); put(duck, tx + 0.5, 0.48, tz + 0.12); S.anim.push(t => { duck.position.y = 0.48 + sin(t * 1.4) * 0.012; duck.rotation.y = sin(t * 0.4) * 0.6; });
  steam(S, tx - 0.2, 0.65, tz, { n: 3, r: 0.13, h: 0.9, opacity: 0.18 });
  if (tier < 2) { put(roll(0.02, lw + 0.3, PAL.steel, 0, 0, 0, 6), tx, 2.25, tz + 0.42); for (let i = 0; i < 6; i++) put(box(0.12, 1.75, 0.05 + (i % 2) * 0.05, i % 2 ? S.a : tint(S.a, 0.06)), tx - lw / 2 + 0.02 + i * 0.11, 0.48, tz + 0.43); put(group(beam([0, 0, 0], [0, 1.3, 0], 0.03, PAL.steel), beam([0, 1.3, 0], [-0.25, 1.35, 0], 0.03, PAL.steel), cyl(0.04, 0.1, 0.05, PAL.steel, -0.28, 1.29, 0, 8)), tx + lw / 2, 0.85, tz - 0.36); }
  else { put(box(0.03, 1.9, 1.3, 0xcfe8ea, 0, 0, 0, { opacity: 0.25 }), R - 1.35, 0.05, B + 0.7); put(group(beam([0, 0, 0], [0, 1.1, 0], 0.03, PAL.mustard), beam([0, 1.1, 0], [0, 1.1, 0.35], 0.03, PAL.mustard), cyl(0.05, 0.14, 0.04, PAL.mustard, 0, 1.05, 0.35, 10)), R - 0.65, 1.1, B + 0.05); }
  put(win(S, { w: 1, h: 0.9, sill: [bottle(PAL.teal, 0.2), P.plant({ h: 0.3, pot: S.b })] }), tx, 1.62, B);
  // basin
  const vx = 0.45; put(tier === 0 ? group(cyl(0.1, 0.14, 0.72, PAL.white, 0, 0, 0, 7), box(0.62, 0.16, 0.46, PAL.white, 0, 0.72, 0), box(0.46, 0.01, 0.3, 0xd8dcd6, 0, 0.88, 0.02)) : group(counter(S, tier === 2 ? 1.9 : 1.1, { color: tier === 2 ? S.wood : S.b, top: tier === 2 ? 0xe8e2d6 : PAL.white }).translateY(-0.08), ...(tier === 2 ? [-0.45, 0.45] : [0]).map(x => cyl(0.24, 0.16, 0.12, PAL.white, x, 0.86, 0, 12))), vx, 0, B + 0.34);
  const vy = 0.88; put(group(beam([0, 0, 0], [0, 0.24, 0], 0.035, S.metal === PAL.char ? PAL.steel : S.metal), beam([0, 0.24, 0], [0, 0.22, 0.16], 0.035, S.metal === PAL.char ? PAL.steel : S.metal)), vx, vy, B + 0.12);
  const vm = tier === 2 ? 1.7 : tier === 1 ? 0.85 : 0.55; put(mirrorPane(S, vm, 0.85), vx, 1.35, B + 0.02); for (const x of tier === 0 ? [0] : [-vm / 2 - 0.16, vm / 2 + 0.16]) put(ball(0.085, PAL.glow, 0, 0, 0, 1, { glow: S.lit ? 1.3 : 0.25 }), vx + x, tier === 0 ? 2.4 : 1.8, B + 0.13);
  put(brushes(S), vx + 0.26, vy, B + 0.2); put(bottle(S.c, 0.2), vx - 0.27, vy, B + 0.18);
  // toilet, mat, laundry
  const ox = tier === 2 ? 2.0 : 2.1; put(group(cyl(0.2, 0.15, 0.4, PAL.white, 0, 0, 0.12, 9), cyl(0.24, 0.22, 0.05, tier === 0 ? PAL.walnut : PAL.white, 0, 0.4, 0.14, 10), box(0.46, 0.4, 0.2, PAL.white, 0, 0.42, -0.16), box(0.5, 0.05, 0.24, tint(PAL.white, -0.05), 0, 0.82, -0.16)), ox, 0, B + 0.34); put(group(roll(0.055, 0.12, PAL.white, 0, 0, 0.09, 8), box(0.1, 0.12, 0.006, PAL.white, 0, -0.12, 0.14)), ox + 0.42, 0.75, B + 0.02); put(memoryShelf(S, { w: 0.6, room: 6 }), ox, 1.75, B);
  put(P.rug({ w: 1.25, d: 0.7, color: S.a }), vx, 0, B + 1.15); put(P.rug({ w: 1.1, d: 0.6, color: S.c }), tx + 0.3, 0, tz + 0.95);
  if (tier < 2) put(group(box(0.68, 0.88, 0.62, PAL.white), coin(0.22, 0.04, PAL.steel, 0, 0.42, 0.3, 12), coin(0.17, 0.05, PAL.navy, 0, 0.42, 0.3, 12), box(0.6, 0.1, 0.02, PAL.fog, 0, 0.74, 0.31), at(basket(S, 0.2), 0, 0.88, 0), box(0.2, 0.1, 0.24, S.a, 0.04, 1.16, 0), box(0.26, 0.08, 0.14, S.c, -0.03, 1.2, 0.05)), R - 0.45, 0, B + 1.3, -HALF); else put(group(cyl(0.22, 0.2, 0.44, S.wood, 0, 0, 0, 9), box(0.3, 0.08, 0.3, PAL.white, 0, 0.44, 0), box(0.28, 0.08, 0.28, S.a, 0, 0.52, 0)), vx - 1.35, 0, B + 0.5);
  put(towel(S.a), R - 0.01, 0.95, 0.2, -HALF); put(towel(S.b, 0.3, 0.45), R - 0.01, 1.05, 0.75, -HALF); put(towel(S.c), L + 0.01, 1, 0.3, HALF); put(basket(S, 0.24), L + 0.4, 0, 0.9); put(group(box(0.32, 0.05, 0.3, PAL.steel, 0, 0, 0), box(0.12, 0.012, 0.05, PAL.ink, 0, 0.05, 0.08)), 1.55, 0, 0.35, 0.3);
  if (S.kids && S.age > 20 || S.age < 12) { put(group(box(0.4, 0.2, 0.26, PAL.coral), box(0.44, 0.03, 0.3, tint(PAL.coral, 0.05), 0, 0.2, 0)), vx + 0.85, 0, B + 0.8, -0.2); put(at(group(box(0.2, 0.05, 0.09, PAL.coral), box(0.08, 0.08, 0.07, PAL.white, 0, 0.05, 0)), 0, 0, 0), tx - 0.1, 0.5, tz + 0.12, 0.4); }
  if (tier === 2) put(P.plant({ h: 1.4, pot: S.c }), R - 0.45, 0, 0.9);
  bathThings(S, [1.55, 1.75], [-2.2, 1.9]);
  return S.done({ main: [vx - 0.05, B + 1.15, 0.45], others: [[vx + 1.15, B + 1.5, -0.7], [tx + 0.3, tz + 1.05, 0.3], [tx - 0.45, tz, HALF, 'sit', -0.28], [ox + 0.3, 0.7, -0.6], [-0.7, 0.9, 0.3]],
    lights: [{ x: vx, y: 2.1, z: B + 1.5, color: 0xffdcae, intensity: 9, distance: 8 }, { x: tx, y: 2, z: tz + 0.6, color: 0xffc98a, intensity: 4, distance: 5 }],
    camera: { pos: [1.8, 2.6, 7.5], look: [0, 1.08, -0.6], fov: 26 }, cameras: [{ name: 'MIRROR CAM', lens: 'mirror', pos: [vx + 1.5, 1.75, 2.6], look: [vx - 0.3, 1.1, -1.2], fov: 30 }, { name: 'RUBBER DUCK CAM', lens: 'round', pos: [2.7, 1.2, 2.9], look: [tx + 0.7, 0.75, tz], fov: 32 }] });
}

function deskClassic(S, ctx) {
  shell(S, { w: 8.4, d: 5 }); const { rng, put, L, R, B, tier, wood } = S, dx = -0.15, dz = 0.1, teen = S.age < 20;
  put(patternRug(S, { w: 3, d: 2 }), dx, 0, dz - 0.1); put(desk(S, { w: tier === 2 ? 1.9 : 1.55 }), dx, 0, dz + 0.1); const t = 0.75, z = dz + 0.1;
  put(group(cyl(0.05, 0.05, 0.3, PAL.char, 0, 0.12, 0, 6), ...[0, 1, 2, 3, 4].map(i => beam([0, 0.12, 0], [cos(i * 1.257) * 0.28, 0.03, sin(i * 1.257) * 0.28], 0.045, PAL.char)), box(0.5, 0.09, 0.48, S.b, 0, 0.38, 0), rot(box(0.48, tier === 2 ? 0.85 : 0.52, 0.08, S.b, 0, 0.5, -0.24), -0.1)), dx, 0, dz - 0.62);
  put(laptop(S), dx - 0.05, t, z - 0.08, PI); put(deskLamp(S), dx + 0.62, t, z - 0.1, PI); if (!serve(S, dx - 0.42, t, z + 0.1, 0, { drink: false })) { put(P.mug(S.a), dx - 0.42, t, z + 0.1); steam(S, dx - 0.42, t + 0.12, z + 0.1, { n: 2, r: 0.03, h: 0.25 }); } put(papers(rng, 5), dx + 0.32, t, z + 0.14); put(P.bookStack(rng, 4), dx - 0.63, t, z - 0.1); put(group(P.mug(S.c), ...[0, 1, 2].map(i => beam([0, 0.05, 0], [cos(i * 2) * 0.05, 0.2, sin(i * 2) * 0.05], 0.013, [PAL.coral, PAL.navy, PAL.mustard][i]))), dx + 0.42, t, z - 0.14);
  // wall of books and thought behind the desk
  const bw = tier === 0 ? 1 : 1.35, n = tier === 0 ? 1 : tier === 1 ? 2 : 3; for (let i = 0; i < n; i++) put(P.shelf({ w: bw, h: tier === 2 ? 2.6 : 2.1, rows: 5, rng, color: wood }), 1.15 + i * bw * 1.02, 0, B + 0.18); put(at(globe(), 0, 0, 0), 1.2, tier === 2 ? 2.6 : 2.1, B + 0.18);
  put(group(box(1.5, 0.95, 0.04, 0xc79a68), box(1.6, 0.05, 0.06, wood, 0, 0.95, 0), box(1.6, 0.05, 0.06, wood, 0, -0.05, 0), ...Array.from({ length: 10 }, (_, i) => rot(box(0.2, 0.18, 0.012, [PAL.butter, PAL.rose, PAL.white, PAL.mint][i % 4], -0.55 + (i % 5) * 0.27, 0.12 + (i > 4 ? 0.42 : 0) + range(rng, 0, 0.08), 0.03), 0, 0, range(rng, -0.12, 0.12))), beam([-0.5, 0.3, 0.045], [0.05, 0.75, 0.045], 0.012, PAL.coral), beam([0.05, 0.75, 0.045], [0.5, 0.28, 0.045], 0.012, PAL.coral)), -0.4, 1.45, B + 0.02);
  put(win(S, { w: 1.4, h: 1.45, curtain: S.c, sill: P.plant({ h: 0.36, pot: S.b }) }), L + 1.35, 0.98, B); if (!S.lit || ctx.storm) sunPatch(S, L + 1.5, B + 0.9, 1.4, 2, 0.9); if (tier < 2) put(radiator(1.1), L + 1.35, 0, B + 0.1);
  put(dresser(S, { w: 1, h: 0.72, rows: 2, cols: 2, color: tier === 0 ? PAL.steel : wood }), -0.4, 0, B + 0.26); put(group(box(0.46, 0.2, 0.36, PAL.fog), box(0.3, 0.02, 0.22, PAL.white, 0, 0.2, 0.08)), -0.6, 0.77, B + 0.26); put(P.plant({ h: 0.4, pot: S.a, leaf: PAL.sage }), -0.08, 0.77, B + 0.26);
  put(armchair(S), R - 0.95, 0, 0.35, -0.9); put(P.lamp({ on: S.lit, shade: S.c }), R - 0.4, 0, -0.45); put(P.plant({ h: 1.5, pot: S.a }), L + 0.5, 0, 0.1); put(memoryShelf(S, { w: 1.2, room: 4 }), L + 0.01, 1.5, 0.7, HALF); put(group(cyl(0.16, 0.13, 0.32, PAL.steel, 0, 0, 0, 8), ...[0, 1, 2].map(i => ball(0.07, PAL.white, [-0.05, 0.05, 0.36][i], [0.33, 0.35, 0.06][i], [0, 0.04, 0.1][i], 0))), dx + 1.25, 0, 0.45);
  for (let i = 0; i < 3; i++) put(P.bookStack(rng, 3 + i), L + 0.45 + i * 0.35, 0, 1.3 - i * 0.12, i); if (tier === 0) put(cardboard(rng), 2.75, 0, B + 0.45, 0.2); if (teen) put(poster(rng, S.age), 0.55, 1.6, B + 0.02); put(wallClock(S), R - 0.01, 2.2, -0.9, -HALF); corner(S, 'gear', 1.95, B + 0.75, 0); corner(S, 'papers', -1.7, 1.75, 0.3); festive(S, { garland: [0.3, 2.85, 5], floor: [[2.4, 1.6]], top: [dx + 0.08, t, z + 0.2] }); if (S.phase.heat > 0.6) put(fan(S), L + 1.4, 0, -0.55, 0.7); put(pendant(S, { y: 2.45 }), 0.2, 2.45, -0.1);
  return S.done({ main: [dx, dz - 0.6, 0, 'sit'], others: [[1.5, 0.35, -0.9], [R - 1, 0.4, -0.9, 'sit'], [-1.6, -0.3, 0.7], [-1.9, 1.1, 0.7]],
    lights: [{ x: dx + 0.45, y: 1.35, z: z + 0.1, color: PAL.glow, intensity: 5, distance: 5 }, { x: R - 0.6, y: 1.6, z: -0.2, color: 0xffb870, intensity: 6, distance: 6 }],
    camera: { pos: [2, 2.6, 8.1], look: [0, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'WEBCAM', lens: 'wide', pos: [dx + 0.1, 1.15, 2.2], look: [dx, 1.05, -0.6], fov: 32 }, { name: 'CORK BOARD CAM', pos: [-3.3, 2.3, 2.6], look: [0.4, 0.8, -0.5], fov: 36 }] });
}

function diningClassic(S, ctx) {
  shell(S, { w: 9.6, d: 5.6 }); const { rng, put, L, R, B, tier, wood } = S, tx = 0, tz = 0.15, tw = [1.9, 2.3, 2.9][tier], feast = S.holiday === 'xmas' || S.holiday === 'harvest', birthday = S.holiday === 'birthday';
  put(patternRug(S, { w: tw + 1.9, d: 2.6 }), tx, 0, tz - 0.1); const cloth = tier === 0 ? S.c : null; put(group(P.table({ w: tw, d: 1.02, h: 0.75, color: wood }), cloth && box(tw + 0.05, 0.16, 1.07, cloth, 0, 0.6, 0), !cloth && box(tw + 0.02, 0.012, 0.32, feast ? PAL.wine : S.a, 0, 0.75, 0)), tx, 0, tz); const ty = 0.765;
  const seats = [[0, -0.88, 0], [tw * 0.31, -0.88, 0], [-tw * 0.31, -0.88, 0], [tw / 2 + 0.42, 0, -HALF], [-tw / 2 - 0.42, 0, HALF]]; if (tw < 2) seats.splice(0, 3, [-0.4, -0.88, 0], [0.4, -0.88, 0]);
  seats.forEach(([x, z, ry], i) => put(seat(S, i), tx + x, 0, tz + z, ry)); setTable(S, seats.map(([x, z, ry]) => [tx + x, tz + z, ry]), ty, 0.53);
  const r = S.sub(8); if (birthday) party(S, tx, ty, tz + 0.12); else if (/game_night|outage/.test(S.scene) || !ctx.meal && S.scene) centre(S, tx, ty, tz + 0.1); else { put(feast ? group(cyl(0.28, 0.24, 0.03, PAL.white, 0, 0, 0, 11), ball(0.17, 0xb8733c, 0, 0.13, 0, 1), ball(0.07, 0xb8733c, 0.17, 0.15, 0.09, 0), ball(0.07, 0xb8733c, 0.17, 0.15, -0.09, 0), ...[0, 1, 2, 3, 4].map(i => ball(0.04, i % 2 ? PAL.leaf : PAL.coral, cos(i * 1.3) * 0.22, 0.05, sin(i * 1.3) * 0.22, 0))) : sharedBowl(S), tx + 0.02, ty, tz + 0.12); if (!S.hot) steam(S, tx + 0.02, ty + 0.2, tz + 0.12, { r: 0.07, h: 0.6 }); }
  for (const x of tier === 0 ? [0.42] : [-0.42, 0.42]) put(candle(S, 0.2), tx + x, ty, tz + 0.3); if (S.diners > 1) put(bottle(PAL.wine, 0.32), tx - 0.62, ty, tz + 0.32); put(flowers(r, { pot: S.b, h: 0.24 }), tx + 0.68, ty, tz + 0.34);
  put(pendant(S, { y: tier === 2 ? 2.15 : 1.98, r: 0.36, color: S.a }), tx, tier === 2 ? 2.15 : 1.98, tz);
  // sideboard / china cabinet and window
  put(win(S, { w: tier === 2 ? 2.2 : 1.6, h: 1.4, curtain: S.c, sill: P.plant({ h: 0.35, pot: S.a }) }), L + 2.05, 1, B); if (!S.lit || ctx.storm) sunPatch(S, L + 2.1, B + 0.9, 1.7, 2, 0.9); if (tier < 2) put(radiator(1.1), L + 2.05, 0, B + 0.1);
  const cx = 2.55; if (tier === 0) { put(dresser(S, { w: 1.4, h: 0.8 }), cx, 0, B + 0.27); put(gallery(S, { n: 3, w: 1.3, h: 0.7 }), cx, 1.4, B + 0.01); put(P.mug(S.a), cx - 0.3, 0.86, B + 0.27); put(group(box(0.4, 0.24, 0.2, S.b), box(0.2, 0.14, 0.01, PAL.cream, -0.07, 0.05, 0.1), coin(0.035, 0.02, PAL.char, 0.12, 0.12, 0.1, 7)), cx + 0.3, 0.86, B + 0.25); }
  else { const c = tier === 2 ? wood : pick(rng, [S.b, wood, PAL.cream]); put(group(at(dresser(S, { w: 1.8, h: 0.85, color: c }), 0, 0, 0), box(1.7, 1.35, 0.05, tint(c, -0.1), 0, 0.9, -0.2), ...[-0.86, 0, 0.86].map(x => box(0.06, 1.35, 0.36, c, x, 0.9, -0.05)), box(1.9, 0.1, 0.46, c, 0, 2.25, -0.03), ...[1.32, 1.75].map(y => box(1.7, 0.04, 0.34, c, 0, y, -0.05)), ...Array.from({ length: 15 }, (_, i) => { const x = -0.7 + (i % 5) * 0.35, y = 0.92 + ((i / 5) | 0) * 0.43; return i % 3 === 0 ? group(cyl(0.05, 0.04, 0.09, S.a, x, y + 0.02, 0, 7)) : i % 3 === 1 ? coin(0.12, 0.02, i % 2 ? PAL.white : S.c, x, y + 0.16, -0.12, 10) : group(...[0, 1, 2].map(k => cyl(0.09, 0.07, 0.03, k % 2 ? S.c : PAL.white, x, y + 0.02 + k * 0.03, 0, 8))); })), cx, 0, B + 0.27); put(basket(S, 0.17), cx + 0.5, 2.35, B + 0.25); put(P.plant({ h: 0.4, pot: S.a, leaf: PAL.sage }), cx - 0.5, 2.35, B + 0.25); }
  put(tier === 0 ? P.painting({ w: 0.6, h: 0.45, frame: wood }) : P.painting({ w: 1, h: 0.75, frame: tier === 2 ? PAL.mustard : wood, a: S.c, b: S.b }), 0.35, 1.5, B + 0.01); put(P.door({ color: tier === 2 ? PAL.white : wood }), R - 0.01, 0, -0.75, -HALF); put(P.plant({ h: 1.4, pot: S.b }), L + 0.5, 0, B + 0.55); put(memoryShelf(S, { w: 1.4, room: 5 }), L + 0.01, 1.5, 0.1, HALF); put(at(dresser(S, { w: 1.1, h: 0.75 }), 0, 0, 0), L + 0.3, 0, 0.1, HALF); put(tableLamp(S), L + 0.3, 0.8, -0.15); put(P.bookStack(rng, 3), L + 0.3, 0.8, 0.4, HALF);
  if (S.kids && S.age > 20 && S.age < 45) put(group(box(0.38, 0.05, 0.36, PAL.white, 0, 0.6, 0), box(0.38, 0.42, 0.05, S.c, 0, 0.64, -0.17), box(0.46, 0.04, 0.24, PAL.white, 0, 0.84, 0.2), ...legs(0.46, 0.46, 0.6, 0.045, wood)), tx + tw / 2 + 0.95, 0, tz - 0.95, -0.9);
  festive(S, { garland: [0.4, 2.7, 5], tree: [R - 0.85, 1, 1.7], floor: [[-2.9, 1.9], [3.0, 1.9]] }); sceneBits(S, [[3, 1.9]]); corner(S, 'gear2', L + 0.75, 1.9, 0.6); corner(S, 'pet', R - 1.1, B + 0.6); if (S.phase.heat > 0.6) put(fan(S), 3.6, 0, B + 0.55, -0.4); if (S.holiday !== 'xmas') put(group(cyl(0.18, 0.15, 0.5, S.a, 0, 0, 0, 8), P.plant({ h: 0.9 }).translateY(0.3)), R - 0.5, 0, 1.1);
  return S.done({ main: [...(tw < 2 ? [-0.4] : [0]), tz - 0.88, 0, 'sit'], others: [...seats.slice(1).map(([x, z, ry]) => [tx + x, tz + z, ry, 'sit']), [tx + tw / 2 + 1.1, 1.1, -0.9], [-tw / 2 - 1.1, 1.15, 0.8]],
    lights: [{ x: 0, y: 1.75, z: tz + 0.25, color: PAL.glow, intensity: 10, distance: 7 }, { x: L + 0.7, y: 1.3, z: 0, color: 0xffb870, intensity: 5, distance: 5 }],
    camera: { pos: [2.1, 2.7, 9.2], look: [0, 1.08, -0.5], fov: 26 }, cameras: [{ name: 'CANDLE CAM', pos: [0.6, 1.35, 3.3], look: [0, 1.0, -0.6], fov: 34 }, { name: 'CHINA CAM', pos: [4.1, 2.2, 3], look: [-0.7, 0.8, -0.2], fov: 38 }] });
}

function garageSingle(S, ctx) {
  garageShell(S, ctx, { w: 9.4, d: 5.8 }); const { rng, put, L, R, B, tier } = S, wood = S.wood, hot = PAL.coral;
  for (let i = 0; i < 5; i++) put(slab(0.02, 5.8, 0x87817a, 0, 0.006, 0), L + 1.9 * i, 0, 0); put(disc(0.42, 0x6f6963, 0, 0.012, 0, 9), -1.9, 0, 0.9); put(disc(0.2, 0x5f5953, 0, 0.016, 0, 7), -2.2, 0, 1.2);
  for (let i = 0; i < 12; i++) put(box(0.09, 0.09, 5.8, tint(S.wall, -0.09)), L + 0.05, 0.25 * i, 0); // slatted wall
  const cx = -2.05, cz = -0.2, v = vehicle(S); if (v) put(v.model, cx, 0, v.two ? -0.4 : cz, -HALF + 0.24); else garageLife(S, cx, cz); put(box(0.5, 0.012, 0.13, PAL.butter), cx, 0, 2.4); washing(S, -0.55, 1.75);
  // workbench and pegboard
  const bx = 1.75; put(group(box(2.6, 0.09, 0.75, wood, 0, 0.85, 0), ...legs(2.5, 0.65, 0.85, 0.1, tint(wood, -0.06)), box(2.4, 0.05, 0.6, tint(wood, -0.04), 0, 0.28, 0), at(cardboard(rng, 0.42), -0.8, 0.33, 0), box(0.45, 0.3, 0.4, PAL.coral, 0.1, 0.33, 0), cyl(0.14, 0.14, 0.32, S.b, 0.75, 0.33, 0, 9), box(0.22, 0.14, 0.24, PAL.steel, 1.05, 0.94, 0.2), box(0.1, 0.18, 0.05, PAL.steel, 1.05, 1.02, 0.32)), bx, 0, B + 0.42);
  put(group(box(2.6, 1.1, 0.04, 0xcaa271), ...Array.from({ length: 11 }, (_, i) => { const x = -1.12 + i * 0.225, k = i % 6; return k === 0 ? group(box(0.03, 0.4, 0.03, PAL.walnut, x, 0.55, 0.03), box(0.17, 0.08, 0.06, PAL.steel, x, 0.92, 0.03)) : k === 1 ? group(box(0.04, 0.42, 0.02, PAL.steel, x, 0.5, 0.03), coin(0.05, 0.02, PAL.steel, x, 0.95, 0.03, 6)) : k === 2 ? group(tri(0.13, 0.5, 0.015, PAL.fog, x, 0.42, 0.03), box(0.13, 0.12, 0.03, hot, x, 0.34, 0.03)) : k === 3 ? coin(0.1, 0.04, PAL.butter, x, 0.75, 0.03, 9) : k === 4 ? group(box(0.02, 0.3, 0.02, PAL.steel, x, 0.45, 0.03), box(0.04, 0.16, 0.04, hot, x, 0.75, 0.03)) : box(0.12, 0.32, 0.04, S.b, x, 0.55, 0.03); }), ...Array.from({ length: 8 }, (_, i) => cyl(0.05, 0.05, 0.12, [PAL.honey, PAL.mint, PAL.clay, PAL.sky][i % 4], -1.05 + i * 0.3, 0.08, 0.09, 6)), box(2.6, 0.03, 0.16, wood, 0, 0.05, 0.09)), bx, 1.35, B + 0.03);
  put(deskLamp(S, PAL.mustard), bx - 1, 0.94, B + 0.3); put(S.hob === 10 ? S.sub(3) && group(box(0.5, 0.05, 0.3, PAL.oak), box(0.3, 0.3, 0.26, tint(PAL.oak, 0.05), 0, 0.05, 0), box(0.24, 0.22, 0.01, tint(PAL.oak, -0.05), 0, 0.09, 0.131)) : group(box(0.44, 0.03, 0.3, PAL.oak), box(0.26, 0.2, 0.2, PAL.cream, 0, 0.03, 0), prism(0.32, 0.13, 0.26, PAL.brick, 0, 0.23, 0), coin(0.035, 0.012, PAL.ink, 0, 0.13, 0.1, 8)), bx + 0.05, 0.94, B + 0.45, 0.2); // a half-made birdhouse
  put(group(box(0.02, 0.4, 0.02, PAL.char, -0.5), box(0.02, 0.4, 0.02, PAL.char, 0.5), box(1.3, 0.06, 0.16, PAL.white), box(1.2, 0.03, 0.08, PAL.glow, 0, -0.03, 0, { glow: S.lit ? 1.4 : 0.6 })), bx, 2.72, B + 0.75);
  // the rest of a life in storage
  if (S.bike) put(group(bicycle(S.a, 0.34)), L + 0.2, 1.3, 0.2, HALF); else put(ladder_(), L + 0.12, 1.5, 0.2, HALF); const m = tier === 0 ? 4 : 6; put(group(...[-0.75, 0.75].flatMap(x => [box(0.05, 2, 0.05, PAL.steel, x, 0, -0.2), box(0.05, 2, 0.05, PAL.steel, x, 0, 0.2)]), ...[0.35, 1.05, 1.75].map(y => box(1.56, 0.04, 0.46, PAL.steel, 0, y, 0)), ...Array.from({ length: m }, (_, i) => at(cardboard(rng, 0.42), -0.5 + (i % 3) * 0.5, 0.39 + ((i / 3) | 0) * 0.7, 0, range(rng, -0.15, 0.15))), at(basket(S, 0.17), -0.4, 1.79, 0), at(toyBall(hot, 0.13), 0.1, 1.79, 0), cyl(0.09, 0.09, 0.22, S.b, 0.5, 1.79, 0, 8)), R - 0.35, 0, -0.5, -HALF);
  put(group(...[0, 1, 2].map(i => group(cyl(0.34, 0.34, 0.2, PAL.ink, 0, i * 0.21, 0, 12), cyl(0.18, 0.18, 0.205, PAL.steel, 0, i * 0.21, 0, 9)))), 3.4, 0, 1.15); put(group(box(0.5, 0.24, 0.6, tier === 0 ? PAL.stone : PAL.moss, 0, 0.12, 0), box(0.28, 0.16, 0.3, PAL.char, 0, 0.36, 0), beam([-0.2, 0.3, -0.25], [-0.2, 0.95, -0.85], 0.03, PAL.char), beam([0.2, 0.3, -0.25], [0.2, 0.95, -0.85], 0.03, PAL.char), box(0.44, 0.04, 0.04, PAL.char, 0, 0.94, -0.85), ...[-0.27, 0.27].flatMap(x => [rot(cyl(0.1, 0.1, 0.05, PAL.ink, x, 0.1, 0.22, 8), 0, 0, HALF), rot(cyl(0.1, 0.1, 0.05, PAL.ink, x, 0.1, -0.22, 8), 0, 0, HALF)])), 2.6, 0, 1.75, -0.5);
  put(group(beam([0, 0, 0.1], [0, 1.9, 0], 0.05, PAL.sand), box(0.4, 0.12, 0.05, S.a, 0, 1.75, 0)), L + 0.3, 0, B + 0.25); put(win(S, { w: 1.1, h: 0.6, view: 'hills' }), -2.2, 2, B); put(box(0.9, 0.35, 0.02, PAL.cream), -0.55, 2.2, B + 0.02); put(box(0.7, 0.05, 0.025, hot), -0.55, 2.35, B + 0.02); put(P.door({ color: PAL.white }), -0.55, 0, B);
  if (tier === 2) put(group(box(0.85, 1.3, 0.35, hot), ...[0, 1, 2, 3, 4].map(i => group(box(0.78, 0.2, 0.02, tint(hot, 0.05), 0, 0.12 + i * 0.23, 0.18), box(0.4, 0.03, 0.03, PAL.steel, 0, 0.24 + i * 0.23, 0.2)))), 3.45, 0, B + 0.25);
  corner(S, 'gear', 1.4, 1.75, 0.5); festive(S, { garland: [bx, 2.55, 2.6] }); if (/garage_band/.test(S.scene)) band(S, 0.45, 1.9);
  return S.done({ main: [bx - 0.35, B + 1.25, 0.35], others: [[bx + 0.95, -0.9, -0.6], [-0.35, 0.75, -0.9], [1.4, 0.9, -0.5], [0.2, 1.7, -0.3]],
    lights: [{ x: bx, y: 2.45, z: B + 1.1, color: 0xffe2b8, intensity: 9, distance: 7 }, { x: -2, y: 2.4, z: 0.8, color: 0xffb870, intensity: 5, distance: 6 }],
    camera: { pos: [2.1, 2.8, 9.2], look: [-0.05, 1.12, -0.5], fov: 26 }, cameras: [{ name: 'TOOLBOX CAM', pos: [3.6, 1.7, 2], look: [0.6, 1, -1.8], fov: 36 }, { name: 'HEADLIGHT CAM', lens: 'round', pos: [-0.6, 1.2, 4], look: [0.8, 1, -1.2], fov: 30 }] });
}

function atticTrunk(S, ctx) {
  const { rng, put, tier, wood, raw } = S, w = 8.6, d = 5.2, h = 3.5, plank = mix(0x9a6d47, ctx.wall, tier === 0 ? 0.05 : 0.18), B = -d / 2; Object.assign(S, { w, d, L: -w / 2, R: w / 2, B, wall: plank, floor: 0x8a6243 });
  raw(box(w + 0.6, 0.3, d + 0.2, 0x5f4330, 0, -0.32, 0)); for (let i = 0; i < 18; i++) raw(box(w / 18 - 0.02, 0.04, d, tint(0x94704f, range(rng, -0.04, 0.03)), -w / 2 + (i + 0.5) * w / 18, -0.04, 0));
  // gable wall built from boards, then rafters
  for (let i = 0; i < 17; i++) { const y = i * 0.21, k = w * (1 - (y + 0.2) / (h + 0.12)) + 0.1; if (k > 0.3) raw(box(k, 0.2, 0.1, tint(plank, range(rng, -0.03, 0.03)), 0, y, B - 0.05)); }
  const slope = Math.atan2(h, w / 2), len = Math.hypot(h, w / 2) + 0.2; for (const s of [-1, 1]) { const p = group(rot(box(0.08, len, d, tint(plank, s > 0 ? -0.09 : -0.05), 0, 0, 0), 0, 0, s * (HALF - slope))); raw(at(p, s * (w / 2 + 0.05), 0, 0)); } for (let i = 0; i < 4; i++) { const z = B + 0.12 + i * 1.62; for (const s of [-1, 1]) raw(beam([s * (w / 2 - 0.05), 0, z], [0, h - 0.04, z], 0.15, PAL.bark)); raw(box(w * 0.36, 0.13, 0.13, PAL.bark, 0, h * 0.68, z)); } raw(box(0.16, 0.2, d, PAL.bark, 0, h - 0.2, 0));
  // round window and its shaft of light
  const sky = ctx.skyColor; raw(coin(0.56, 0.06, PAL.white, 0, 1.75, B, 14), coin(0.47, 0.08, sky, 0, 1.75, B, 14, { glow: S.night ? 0.6 : 0.95 }), box(0.05, 1, 0.1, PAL.white, 0, 1.25, B + 0.02), box(1, 0.05, 0.1, PAL.white, 0, 1.73, B + 0.02)); { const beamM = rot(cyl(0.46, 0.95, 3.1, S.night ? 0x9db8ff : 0xffe0a0, 0, 1.75, B + 0.1, 14, { opacity: S.night ? 0.06 : 0.14, basic: true }), 0); beamM.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.12, -1.05, 1.6).normalize()); beamM.scale.y = 2.6; const g = new THREE.CylinderGeometry(0.95, 0.46, 1, 14, 1, true).translate(0, 0.5, 0); beamM.geometry = g; beamM.scale.set(1, 2.6, 1); raw(beamM); }
  const motes = live(group(...Array.from({ length: 9 }, () => ball(0.014, 0xffe9c0, range(rng, -0.6, 0.8), range(rng, 0.3, 1.8), range(rng, -1.8, 0.4), 0, { glow: 0.8 })))); { const cp = motes.children.map(m => m.position.clone()); raw(motes); S.anim.push(t => motes.children.forEach((m, i) => m.position.set(cp[i].x + sin(t * 0.3 + i) * 0.15, cp[i].y + sin(t * 0.21 + i * 2) * 0.12, cp[i].z))); }
  // trunk of memories, open
  put(group(box(1.15, 0.5, 0.65, PAL.teal), box(1.17, 0.05, 0.67, PAL.honey, 0, 0.45, 0), box(0.07, 0.52, 0.68, PAL.honey, -0.4, 0, 0), box(0.07, 0.52, 0.68, PAL.honey, 0.4, 0, 0), rot(box(1.15, 0.16, 0.65, PAL.teal, 0, 0.52, -0.36), -1.15), box(0.45, 0.12, 0.4, S.a, -0.22, 0.47, 0), box(0.35, 0.1, 0.45, PAL.cream, 0.25, 0.47, 0), at(photo(rng, { n: 3 }), 0.25, 0.52, 0.05, 0.2), at(teddy(), -0.3, 0.55, 0.05, 0.3, 0.9)), 0.35, 0, -1.2, -0.12);
  put(ringRug(1.15, mix(S.a, 0x9a8a74, 0.4), mix(S.c, 0x9a8a74, 0.4)), 0.1, 0, 0.35); put(papers(rng, 5), 0.75, 0.05, 0.15); put(photo(rng, { n: 2 }), 0.2, 0.05, 0.75).rotation.x = -HALF;
  // forgotten things
  put(group(cyl(0.2, 0.13, 0.5, S.c, 0, 0.95, 0, 9), cyl(0.12, 0.2, 0.3, S.c, 0, 0.68, 0, 9), ball(0.05, wood, 0, 1.5, 0, 0), cyl(0.03, 0.03, 0.7, wood, 0, 0, 0, 6), ...[0, 2.1, 4.2].map(a => beam([0, 0.14, 0], [cos(a) * 0.26, 0, sin(a) * 0.26], 0.04, wood))), -1.75, 0, B + 0.75);
  put(group(...[-0.18, 0.18].map(z => group(beam([-0.6, 0.12, z], [-0.25, 0.02, z], 0.05, S.a), beam([-0.25, 0.02, z], [0.25, 0.02, z], 0.05, S.a), beam([0.25, 0.02, z], [0.6, 0.12, z], 0.05, S.a), beam([-0.25, 0.04, z], [-0.2, 0.45, z * 0.6], 0.06, PAL.cream), beam([0.25, 0.04, z], [0.2, 0.45, z * 0.6], 0.06, PAL.cream))), box(0.62, 0.24, 0.26, PAL.cream, 0, 0.42, 0), rot(box(0.16, 0.42, 0.2, PAL.cream, 0.3, 0.55, 0), 0, 0, -0.45), rot(box(0.34, 0.17, 0.18, PAL.cream, 0.52, 0.84, 0), 0, 0, -0.35), box(0.24, 0.05, 0.29, PAL.wine, -0.02, 0.66, 0), rot(box(0.07, 0.4, 0.08, PAL.rust, 0.25, 0.64, 0), 0, 0, -0.45)), 1.95, 0, -0.75, -0.5); // rocking horse
  [[-2.9, -1.4, 0.62], [-2.55, -0.7, 0.5], [-3.1, 0.1, 0.55], [2.75, -1.75, 0.6], [3.15, -0.95, 0.5], [2.2, B + 0.5, 0.55]].forEach(([x, z, s], i) => { put(cardboard(rng, s), x, 0, z, range(rng, -0.25, 0.25)); if (i % 2 === 0 && i < 4) put(cardboard(rng, s * 0.75), x + (x < 0 ? 0.08 : -0.08), s * 0.75, z, range(rng, -0.4, 0.4)); });
  put(group(cyl(0.2, 0.22, 0.05, wood, 0, 0.3, 0), box(0.4, 0.3, 0.36, wood), beam([0.1, 0.34, -0.08], [-0.05, 0.62, -0.1], 0.035, PAL.mustard), rot(cyl(0.3, 0.05, 0.42, PAL.mustard, -0.03, 0.6, -0.1, 9), 0.5, 0, 0.45)), -1.2, 0, 0.0, 0.5); put(at(mementos(S, { w: 1.1, room: 0, gap: 0.3 }), 0, 0, 0), 2.35, 0.42, B + 0.5); paintCorner(S, 0.75, 1.55, PI + 0.5); put(P.bookStack(rng, 7), -2.05, 0, 0.45); put(group(roll(0.2, 1, S.a, 0, 0.2, 0, 9), roll(0.1, 1.02, S.c, 0, 0.2, 0, 8)), -3.1, 0, 1.2, HALF - 0.25);
  put(P.lamp({ h: 1.3, on: S.lit, shade: PAL.butter }), -0.95, 0, B + 0.6); put(group(box(0.7, 1, 0.04, PAL.mustard, 0, 0, 0), box(0.58, 0.88, 0.05, 0xb8cccb, 0, 0.06, 0)), 1.62, 0, B + 0.35, -0.1); put(fairyLights(S, 2.9, 10, 0.3, 1), 0, h * 0.68 - 0.02, B + 1.8);
  for (const [x, y, z] of [[-0.9, 2.72, B + 0.05], [1.2, 2.45, B + 0.05]]) for (let i = 0; i < 3; i++) raw(beam([x, y, z], [x + (i - 1) * 0.3, y - 0.3, z], 0.008, PAL.fog));
  return S.done({ main: [-0.25, -0.3, 0.35], others: [[1.15, 0.1, -0.7], [-1.05, 0.95, 0.6], [0.55, 1.2, -0.3], [-0.55, -1.35, 0.3]], lights: [{ x: -0.95, y: 1.5, z: B + 1, color: PAL.glow, intensity: 8, distance: 6, always: true }, { x: 0.6, y: 1.9, z: 0.6, color: S.night ? 0x9db8ff : 0xffd08a, intensity: 4, distance: 6, always: true }],
    camera: { pos: [1.7, 2.4, 8.6], look: [0, 1.35, -0.6], fov: 26 }, cameras: [{ name: 'MOTHBALL CAM', pos: [1.9, 1.5, 3.4], look: [-0.2, 0.8, -1], fov: 34 }, { name: 'RAFTER CAM', pos: [-0.9, 2.05, 4.6], look: [0.3, 0.75, -0.8], fov: 34 }] });
}

function friendBay(S, ctx) {
  shell(S, { w: 9.2, d: 5.5 }); const { rng, put, L, R, B, wood } = S, soul = S.soul;
  put(ringRug(1.7, S.a, S.c), 0, 0, 0.55); put(couch(S, { w: 1.9, color: S.b }), -0.95, 0, -0.75, 0.35); put(armchair(S, { color: S.a }), 1.45, 0, -0.35, -0.75); put(group(cyl(0.34, 0.36, 0.34, S.c, 0, 0, 0, 9), cyl(0.36, 0.34, 0.08, tint(S.c, 0.05), 0, 0.34, 0, 9)), -1.2, 0, 1.45);
  put(roundTable(0.52, wood, 0.42), 0.15, 0, 0.6); if (!serve(S, -0.2, 0.42, 0.7)) { put(P.mug(S.a), 0.0, 0.42, 0.75); steam(S, 0, 0.54, 0.75, { n: 2, r: 0.03, h: 0.25 }); } if (S.diners > 1) serve(S, 0.48, 0.42, 0.42, -HALF, { drink: false }); else put(P.mug(S.b), 0.35, 0.42, 0.5); put(group(cyl(0.16, 0.12, 0.06, PAL.cream, 0, 0, 0, 9), ...[0, 1, 2, 3].map(i => ball(0.05, PAL.mustard, cos(i * 1.6) * 0.07, 0.08, sin(i * 1.6) * 0.07, 0))), 0.1, 0.42, 0.48); festive(S, { garland: [0.3, 2.62, 3.4], floor: [[3.3, 1.5], [-3.2, 1.6]] });
  // bay window with a seat full of cushions
  put(win(S, { w: 2.4, h: 1.45, curtain: S.c, open: S.season === 2 }), 0.3, 1.05, B); put(group(box(2.9, 0.45, 0.6, wood), box(2.8, 0.1, 0.56, S.a, 0, 0.45, 0), ...[-1.1, -0.65, 0.9].map((x, i) => at(cushion([S.b, S.c, PAL.cream][i], 0.36), x, 0.55, 0, 0))), 0.3, 0, B + 0.32); if (!S.lit || ctx.storm) sunPatch(S, 0.5, B + 0.95, 2.2, 1.9, 0.8);
  put(P.shelf({ w: 1.25, h: 2.2, rows: 5, rng, color: wood }), -2.35, 0, B + 0.2); put(P.lamp({ on: S.lit, shade: S.c }), -1.55, 0, B + 0.45); put(doorTo(S), L + 0.9, 0, B); put(P.lamp({ h: 1.4, on: S.lit, shade: S.a }), 2.35, 0, -0.75);
  if (soul === 'plants') { for (const [x, z, h] of [[L + 0.5, 0, 1.8], [L + 0.9, 0.7, 1.1], [L + 0.4, 1.3, 1.3], [R - 0.5, -1.6, 2], [R - 0.5, -0.8, 1.2], [R - 0.9, -2.1, 1.3], [R - 0.4, 0.2, 1.6], [2.5, -2.2, 0.8]]) put(P.plant({ h, pot: pick(rng, [S.a, S.b, S.c, PAL.clay]), leaf: pick(rng, [PAL.leaf, PAL.sage, PAL.moss, PAL.pine]) }), x, 0, z); for (let i = 0; i < 4; i++) put(group(box(0.01, 0.8, 0.01, PAL.cream), ball(0.14, S.c, 0, 0, 0, 0), ...[0, 1, 2, 3, 4].map(k => beam([0, 0.05, 0], [cos(k * 1.26) * 0.18, -0.35 - (k % 2) * 0.2, sin(k * 1.26) * 0.18], 0.04, k % 2 ? PAL.leaf : PAL.sage))), -1.2 + i * 1.05, 2.35, B + 0.45); }
  if (soul === 'music') { put(piano(S), R - 0.35, 0, -0.3, -HALF); put(guitar(PAL.honey), 2.4, 0, B + 0.3); put(guitar(S.a), 2.95, 0, B + 0.3); put(recordPlayer(S), L + 0.4, 0, 0.8, HALF); put(group(cyl(0.3, 0.3, 0.32, S.a, 0, 0, 0, 12), cyl(0.29, 0.29, 0.02, PAL.white, 0, 0.32, 0, 12), cyl(0.2, 0.2, 0.18, S.a, -0.15, 0.55, -0.25, 10), cyl(0.24, 0.24, 0.012, PAL.mustard, 0.38, 0.85, -0.2, 10), box(0.02, 0.85, 0.02, PAL.steel, 0.38, 0, -0.2), box(0.02, 0.6, 0.02, PAL.steel, -0.15, 0, -0.25)), 3.35, 0, B + 0.8); for (let i = 0; i < 4; i++) put(group(coin(0.17, 0.02, PAL.ink, 0, 0, 0, 14), coin(0.06, 0.03, [S.a, S.b, S.c, PAL.coral][i], 0, 0, 0, 8)), 2.3 + i * 0.45, 2 + (i % 2) * 0.35, B + 0.01); }
  if (soul === 'games') { put(group(box(0.8, 1.75, 0.7, S.a), box(0.6, 0.48, 0.03, PAL.screen, 0, 1.05, 0.35, { glow: 0.9 }), rot(box(0.8, 0.08, 0.4, tint(S.a, -0.08), 0, 0.88, 0.45), 0.25), box(0.7, 0.2, 0.05, PAL.butter, 0, 1.55, 0.35, { glow: 0.7 }), beam([-0.15, 0.95, 0.48], [-0.15, 1.08, 0.48], 0.025, PAL.ink), ball(0.03, PAL.coral, -0.15, 1.1, 0.48, 0), box(0.05, 0.03, 0.05, PAL.mint, 0.12, 0.95, 0.5)), 2.9, 0, B + 0.45); put(P.tv({ w: 1.1 }), R - 0.15, 0.62, 0, -HALF); put(dresser(S, { w: 1.4, h: 0.55, rows: 1 }), R - 0.3, 0, 0, -HALF); put(poster(rng, 20), R - 0.01, 1.6, 0.2, -HALF); put(poster(rng, 20), L + 0.01, 1.5, 0.2, HALF); put(poster(rng, 20), L + 0.01, 1.5, 0.9, HALF); }
  if (soul === 'art') { put(easel(S), 2.9, 0, -1.3, -0.5); put(gallery(S, { n: 6, w: 1.7, h: 1.1 }), L + 0.01, 1.2, 0.2, HALF); for (let i = 0; i < 4; i++) put(rot(box(0.7 - i * 0.08, 0.9 - i * 0.1, 0.04, [S.a, PAL.cream, S.c, S.b][i]), -0.15), R - 0.8 + i * 0.05, 0, B + 0.2 + i * 0.12); put(group(cyl(0.2, 0.2, 0.04, wood, 0, 0.55, 0), ...[0, 2.1, 4.2].map(a => beam([0, 0.55, 0], [cos(a) * 0.2, 0, sin(a) * 0.2], 0.03, wood)), ...[0, 1, 2].map(i => cyl(0.04, 0.04, 0.08, [S.a, S.b, PAL.mustard][i], cos(i * 2) * 0.1, 0.59, sin(i * 2) * 0.1, 6))), 3.6, 0, -0.75); put(P.painting({ w: 1, h: 0.8, frame: PAL.white, a: S.c, b: S.a }), R - 0.01, 1.4, 0.1, -HALF); }
  if (soul !== 'plants') { put(P.plant({ h: 1.6, pot: S.a }), L + 0.5, 0, -0.7); put(gallery(S, { n: 3, w: 1.1, h: 0.6 }), L + 0.01, 2, 0.2, HALF); } put(fairyLights(S, 7.4, 22, 0.35, 2), 0, 2.85, B + 0.06); put(shoes(S.a), L + 1.3, 0, B + 0.55, 0.3); put(shoes(S.b), L + 1.65, 0, B + 0.6, -0.2);
  return S.done({ main: [-0.72, -0.55, 0.35, 'sit'], others: [[1.4, -0.27, -0.75, 'sit'], [-1.28, -0.38, 0.35, 'sit'], [0.5, -0.95, 0], [2.4, 0.85, -0.8], [-2.7, 0.6, 0.7], [0.3, B + 0.42, 0, 'sit', 0.05]],
    lights: [{ x: -1.55, y: 1.6, z: B + 0.8, color: PAL.glow, intensity: 8, distance: 6 }, { x: 2.35, y: 1.4, z: -0.4, color: 0xffb870, intensity: 7, distance: 6 }],
    camera: { pos: [2.1, 2.8, 8.9], look: [0, 1.12, -0.5], fov: 26 }, cameras: [{ name: 'SNACK BOWL CAM', pos: [0.9, 1, 3.2], look: [-0.3, 0.95, -0.8], fov: 38 }, { name: 'CURTAIN CAM', pos: [3.8, 2.3, 2.8], look: [-0.6, 0.7, -0.3], fov: 38 }] });
}

function dormHalves(S, ctx) {
  dormShell(S, ctx, { w: 8, d: 5 }); const { rng, put, L, R, B, wood } = S;
  for (let r = 0; r < 12; r++) for (let i = 0; i < 4; i++) if (rng() < 0.9) put(box(0.36, 0.2, 0.014, tint(mix(S.wall, PAL.brick, 0.32), range(rng, -0.03, 0.03))), -0.72 + i * 0.4 + (r % 2) * 0.16, 0.14 + r * 0.235, B + 0.01); // painted-brick column
  put(win(S, { w: 1.5, h: 1.45, view: 'city', sill: [P.plant({ h: 0.3, pot: S.a }), bottle(PAL.pine)] }), 0, 1.05, B); put(radiator(1.2), 0, 0, B + 0.1); if (!S.lit || ctx.storm) sunPatch(S, 0.2, B + 0.9, 1.5, 1.8, 0.8);
  // mirrored halves: ours is messy with character, the roommate's is not
  const half = (s, c1, c2, mine) => {
    const x = s * 2.75; const bd = group(box(1.06, 0.1, 2.1, wood, 0, 0.32, 0), box(1.0, 0.16, 2.0, PAL.white, 0, 0.4, 0), box(1.05, 0.2, 1.3, c1, 0, 0.38, 0.35), box(1.06, 0.202, 0.12, c2, 0, 0.381, 0.1), box(1.06, 0.202, 0.12, c2, 0, 0.381, 0.6), box(0.6, 0.12, 0.34, c2, 0, 0.55, -0.78), ...[-1, 1].flatMap(k => [box(0.08, 0.95, 0.08, wood, k * 0.52, 0, -1.05), box(0.08, 0.62, 0.08, wood, k * 0.52, 0, 1.02)]), box(1.06, 0.45, 0.05, wood, 0, 0.45, -1.05), box(0.8, 0.24, 0.7, PAL.denim, 0, 0.02, 0.5)); put(bd, x + s * 0.55, 0, B + 1.12);
    for (let i = 0; i < 4; i++) put(poster(rng, 20), s > 0 ? R - 0.01 : L + 0.01, 1.3 + (i % 2) * 0.1 + (i > 1 ? 0.85 : 0), B + 0.8 + (i % 2) * 0.72, -s * HALF); put(uppers({ ...S, rng }, 1, wood, true), x + s * 0.6, 1.5, B);
    const dz = 1.05; put(box(0.62, 0.05, 1.3, wood), x + s * 0.92, 0.7, dz); for (const z of [-0.6, 0.6]) put(box(0.58, 0.7, 0.05, wood), x + s * 0.92, 0, dz + z); put(at(laptop(S, mine), 0, 0, 0), x + s * 0.92, 0.75, dz, -s * HALF); put(deskLamp(S, c1), x + s * 1.05, 0.75, dz - 0.45, s > 0 ? PI : 0); put(P.bookStack(rng, mine ? 5 : 3), x + s * 1, 0.75, dz + 0.45, 0.3); if (mine) { if (!serve(S, x + s * 0.75, 0.75, dz + 0.3, s * HALF, { drink: false })) put(P.mug(c1), x + s * 0.75, 0.75, dz + 0.3); put(papers(rng, 4), x + s * 0.8, 0.75, dz - 0.22); } put(P.chair({ color: wood, seat: c1 }), x + s * 0.3, 0, dz, s * HALF);
  };
  half(-1, S.a, S.c, true); half(1, S.b, PAL.cream, false);
  put(ringRug(0.95, S.c, S.a), 0, 0, 0.5); put(beanbag(S.b), 1.65, 0, -0.5, -0.5); put(fairyLights(S, 6.6, 20, 0.3, 1), 0, 2.78, B + 0.05); put(group(box(0.55, 0.62, 0.52, PAL.white), box(0.03, 0.3, 0.04, PAL.steel, -0.2, 0.2, 0.27), box(0.44, 0.26, 0.34, PAL.char, 0, 0.62, 0), box(0.26, 0.18, 0.012, 0xf0a050, -0.05, 0.66, 0.172, { glow: 0.3 }), at(box(0.28, 0.1, 0.24, S.a), 0, 0.88, 0, 0.2)), -1.3, 0, B + 0.35); corner(S, 'gear', 1.1, B + 0.75, 0);
  put(shoes(PAL.coral), -1.1, 0, 0.9, 0.8); put(box(0.34, 0.42, 0.2, S.a), -2, 0, 0.2, 0.3); put(group(box(0.34, 0.05, 0.34, 0xc79a68), cyl(0.13, 0.13, 0.012, PAL.mustard, 0, 0.05, 0, 9)), 0.12, 0.05, 0.62, 0.3); for (let i = 0; i < 3; i++) put(cyl(0.035, 0.035, 0.12, [PAL.coral, PAL.steel, PAL.teal][i], 0, 0, 0, 7), 0.45 + i * 0.09, 0.05, 0.35 + (i % 2) * 0.1); 
  return S.done({ main: [-3.05, 1.05, -HALF, 'sit'], others: [[-0.4, -0.55, -0.1], [3.05, 1.05, HALF, 'sit'], [-3.3, B + 1.1, 0, 'lie', 0.58], [0.8, 0.35, -0.6], [3.3, B + 1.1, 0, 'lie', 0.58], [-1.0, 1.55, 0.4]],
    lights: [{ x: -3.2, y: 1.4, z: 0.8, color: PAL.glow, intensity: 6, distance: 5 }, { x: 0, y: 2.4, z: B + 0.9, color: 0xffb870, intensity: 6, distance: 7 }],
    camera: { pos: [1.2, 2.8, 7.8], look: [0, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'POSTER CAM', pos: [1.6, 1.9, 3], look: [-2.4, 0.9, 0], fov: 38 }, { name: 'MICROWAVE CAM', pos: [-0.6, 1.4, 3.8], look: [0.1, 1, -1], fov: 34 }] });
}

function yardDeck(S, ctx) {
  const { rng, put, tier, wood, a, b, c } = S, season = S.snow > 0.2 ? 0 : S.season === 0 ? 4 : S.season, flat = S.flat, wall = tier === 0 ? mix(ctx.wall, 0xb8a585, 0.4) : ctx.wall;
  lawn(S); put(slab(9.6, 7.2, tint(S.grass, 0.025), 0, 0.006, 0), 0.6, 0, 0.4);
  // the back of the house
  const hx = -5.1, hz = -2.9, qx0 = hx + 0.6, qz0 = hz + 1.25; put(group(box(5.4, 3.3, 3, wall, 0, 0, -1.5), ...Array.from({ length: 10 }, (_, i) => box(5.42, 0.03, 0.02, tint(wall, -0.06), 0, 0.3 + i * 0.3, 0.005)), prism(6, 1.7, 4, tier === 2 ? PAL.navy : PAL.brick, 0, 3.3, -1.5), season === 0 && prism(5.9, 1.62, 3.9, PAL.snow, 0, 3.48, -1.45), box(0.6, 1.6, 0.6, PAL.brick, -1.6, 4, -1.6), box(6, 0.12, 0.12, PAL.white, 0, 3.24, 0.45)), hx, 0, hz);
  put(group(box(1.9, 2.3, 0.06, PAL.white, 0, 0, 0.02), box(0.82, 2.1, 0.05, S.lit ? PAL.glow : 0xa9ccd2, -0.44, 0.08, 0.04, { glow: S.lit ? 1 : 0.25 }), box(0.82, 2.1, 0.05, S.lit ? PAL.glow : 0xa9ccd2, 0.44, 0.08, 0.04, { glow: S.lit ? 1 : 0.25 })), hx + 1.35, 0.22, hz);
  put(group(box(1.2, 1.15, 0.06, PAL.white, 0, 0, 0.02), box(1, 0.95, 0.05, S.lit ? PAL.glow : 0xa9ccd2, 0, 0.1, 0.04, { glow: S.lit ? 1 : 0.25 }), box(0.05, 0.95, 0.06, PAL.white, 0, 0.1, 0.05), box(1.3, 0.2, 0.26, a, 0, -0.22, 0.14), ...[0, 1, 2, 3].map(i => ball(0.11, season === 0 ? PAL.snow : i % 2 ? c : PAL.leaf, -0.45 + i * 0.3, 0.04, 0.16, 0))), hx - 0.9, 1.15, hz);
  // deck with table; food smoke from the grill
  const dw = 5, deck = tier === 0 ? PAL.stone : S.wood; for (let i = 0; i < 9; i++) put(box(dw, 0.18, 0.24, tint(deck, (i % 3 - 1) * 0.02)), hx + 0.5, 0, hz + 0.18 + i * 0.255); put(box(1.2, 0.09, 0.35, tint(deck, -0.05)), hx + 2, 0, hz + 2.5);
  if (tier) { for (const x of [-1.9, 2.9]) put(box(0.12, 2.7, 0.12, PAL.white), hx + x, 0.18, hz + 2.1); put(box(5.1, 0.14, 0.14, PAL.white), hx + 0.5, 2.85, hz + 2.1); for (let i = 0; i < 9; i++) put(box(0.07, 0.1, 2.3, PAL.white), hx - 1.8 + i * 0.58, 2.97, hz + 1.1); put(fairyLights(S, 4.8, 9, 0.3, 1), hx + 0.5, 2.7, hz + 2.18); } yardLife(S, { table: [qx0, 0.9, qz0], gate: [6.2, 2.6], free: [[2.75, 2.2], [3.6, 1.6]], porch: [hx + 2.35, 0.18, hz + 0.5] });
  const qx = hx + 0.6, qz = hz + 1.25; put(tier === 0 ? P.table({ w: 0.9, d: 0.7, h: 0.72, color: 0xb0b8b0 }) : roundTable(0.55, wood, 0.72), qx, 0.18, qz); put(seat({ ...S, tier: min(1, tier), b: PAL.white }, 1), qx - 0.85, 0.18, qz, HALF - 0.3); put(seat({ ...S, tier: min(1, tier), b: PAL.white }, 2), qx + 0.85, 0.18, qz, -HALF + 0.3); if (!serve(S, qx - 0.25, 0.9, qz + 0.05, HALF - 0.3)) put(P.mug(a), qx - 0.2, 0.9, qz + 0.1); put(group(cyl(0.07, 0.06, 0.2, 0xf3d58a), box(0.01, 0.1, 0.01, PAL.white, 0, 0.18, 0)), qx + 0.12, 0.9, qz - 0.1);
  const gx = -0.75, gz = -1.35; put(group(...[0, 2.1, 4.2].map(k => beam([0, 0.5, 0], [cos(k) * 0.3, 0, sin(k) * 0.3], 0.04, PAL.char)), cyl(0.36, 0.2, 0.24, tier === 2 ? PAL.navy : PAL.wine, 0, 0.5, 0, 10), cyl(0.35, 0.35, 0.02, PAL.char, 0, 0.74, 0, 10), ...[0, 1, 2].map(i => box(0.18, 0.04, 0.05, PAL.rust, -0.05 + i * 0.03, 0.76, -0.12 + i * 0.11))), gx, 0, gz); if (S.scene.includes('barbecue') || season === 2 && ctx.weather === 'clear') steam(S, gx, 0.85, gz, { n: 4, r: 0.12, h: 1.3, color: PAL.fog, opacity: 0.25 });
  // boundary
  if (flat) { put(box(16, 1.5, 0.25, PAL.brick), 5.2, 0, -4.2); put(box(16, 0.1, 0.35, PAL.stone), 5.2, 1.5, -4.2); for (let i = 0; i < 24; i++) put(box(0.5, 0.16, 0.02, i % 3 ? PAL.clay : PAL.rust), -1.6 + (i * 1.37) % 13, 0.12 + (i % 7) * 0.19, -4.07); [[-9, 9], [0, 7.5], [4.2, 10], [8.6, 8], [13, 11]].forEach(([x, h], i) => put(P.building({ w: 3.6, h, d: 3, color: [PAL.clay, PAL.sand, PAL.rose, PAL.stone, PAL.brick][i], lit: S.lit ? 0.45 : 0.06, rng }), x, 0, -10 - (i % 2) * 3)); }
  else {
    const fc = tier === 0 ? 0x9a8468 : tier === 1 ? PAL.white : S.wood; for (let i = 0; i < 34; i++) { if (tier === 0 && rng() < 0.1) continue; put(rot(group(box(0.36, 1.15 + (tier === 2 ? 0.45 : 0), 0.05, tint(fc, (i % 3 - 1) * 0.02)), tier === 1 && cone(0.25, 0.15, fc, 0, 1.15, 0, 4)), 0, 0, tier === 0 ? range(rng, -0.05, 0.05) : 0), -2.2 + i * 0.4, 0, -4.2); } put(box(13.6, 0.08, 0.04, tint(fc, -0.05)), 4.5, 0.75, -4.24); if (season === 0) put(box(13.6, 0.05, 0.1, PAL.snow), 4.5, 1.16 + (tier === 2 ? 0.45 : 0), -4.2);
    [[1.4, PAL.cream, PAL.brick], [6.8, PAL.mint, PAL.navy], [12.6, PAL.peach, PAL.rust], [-12, PAL.butter, PAL.pine]].forEach(([x, w, r], i) => { put(P.house({ w: 4.2, wall: w, roof: season === 0 ? PAL.snow : r, lit: S.lit && i !== 2 }), x, 0, -10.5 - (i % 2)); });
  }
  backdrop(S); for (const [x, z, h] of [[4.2, -6.2, 3.6], [9.7, -6.4, 4.4]]) put(seasonTree(S, h), x, 0, z);
  // the big tree and what hangs from it
  const tx = 4.3, tz = -2.2; put(seasonTree(S, 5, true), tx, 0, tz); const child = S.age < 14 || (S.kids && S.age < 60);
  if (child) { const sw = live(group(beam([0, 0, -0.2], [0, -1.8, -0.2], 0.018, PAL.bark), beam([0, 0, 0.2], [0, -1.8, 0.2], 0.018, PAL.bark), box(0.24, 0.04, 0.55, a, 0, -1.84, 0))); put(group(beam([0.05, 2.25, 0], [-1.5, 2.45, 0], 0.13, PAL.bark)), tx, 0, tz); put(sw, tx - 1.15, 2.4, tz); S.anim.push(t => { sw.rotation.z = sin(t * 1.1) * 0.12; }); put(toyBall(a, 0.17), 2.75, 0, 2.3); put(group(box(0.9, 0.18, 0.9, PAL.butter), box(0.78, 0.02, 0.78, PAL.sand, 0, 0.17, 0), cyl(0.09, 0.07, 0.14, PAL.coral, 0.1, 0.19, 0, 7), cone(0.12, 0.14, PAL.sand, -0.2, 0.19, 0.12, 6)), 5.6, 0, 0.6, 0.3); if (S.age < 14 && tier) put(bicycle(a, 0.24), 0.9, 0, -2.3, 0.3); }
  else { put(group(beam([-1.1, 0, 0], [-1.1, 1.1, 0], 0.09, wood), beam([1.1, 0, 0], [1.1, 1.1, 0], 0.09, wood), ...Array.from({ length: 8 }, (_, i) => { const u = i / 8, v = (i + 1) / 8, y = k => 0.95 - 0.5 * sin(k * PI); return beam([-1.1 + u * 2.2, y(u), 0], [-1.1 + v * 2.2, y(v), 0], 0.05, i % 2 ? c : a).translateZ(0).scale.setZ(0.7) && rot(group(beam([-1.1 + u * 2.2, y(u), 0], [-1.1 + v * 2.2, y(v), 0], 0.05, i % 2 ? c : a)), 0); }), ...Array.from({ length: 6 }, (_, i) => box(0.3, 0.03, 0.6, i % 2 ? c : a, -0.75 + i * 0.3, 0.92 - 0.48 * sin((i + 0.8) / 6.6 * PI), 0))), 4.6, 0, -0.7, 0.15); }
  // flower bed and vegetable patch
  for (let i = 0; i < 9; i++) { const x = -1.5 + i * 0.75; if (abs(x - tx) < 0.5) continue; if (season === 0) { if (i % 2) put(ball(0.24, PAL.snow, 0, 0.1, 0, 1), x, 0, -3.75); } else put(i % 3 && season < 3 ? bloom(S, pick(rng, [a, c, PAL.rose, PAL.butter])) : P.bush({ r: 0.32, leaf: season > 2 ? (season === 4 ? PAL.stone : PAL.honey) : PAL.moss }), x, 0, -3.72 + range(rng, -0.08, 0.1)); }
  put(group(box(2.3, 0.22, 1.05, wood), box(2.16, 0.02, 0.9, PAL.bark, 0, 0.215, 0), ...Array.from({ length: 10 }, (_, i) => season === 0 ? box(0.2, 0.04, 0.2, PAL.snow, -0.88 + (i % 5) * 0.44, 0.23, i < 5 ? -0.22 : 0.22) : i < 5 ? group(cone(0.11, 0.26, PAL.leaf, -0.88 + i * 0.44, 0.22, -0.22, 5), ball(0.045, PAL.coral, -0.84 + i * 0.44, 0.34, -0.13, 0)) : ball(0.12, i % 2 ? PAL.mint : PAL.moss, -0.88 + (i - 5) * 0.44, 0.27, 0.22, 0))), 1.75, 0, -0.35, -0.08); put(group(cyl(0.13, 0.15, 0.24, PAL.teal, 0, 0, 0, 8), beam([0.1, 0.05, 0], [0.32, 0.26, 0], 0.03, PAL.teal), beam([-0.12, 0.06, 0], [-0.08, 0.32, 0], 0.025, PAL.teal)), 0.35, 0, 0.2);
  // laundry
  if (tier < 2) { put(group(box(0.08, 1.95, 0.08, wood, -1.5), box(0.08, 1.95, 0.08, wood, 1.5), box(3, 0.015, 0.015, PAL.white, 0, 1.85, 0)), 7.2, 0, -2.2, -0.35); const cl = live(group()); [[-1.1, 0.55, 0.7, PAL.white], [-0.45, 0.4, 0.5, a], [0.1, 0.35, 0.8, b], [0.7, 0.6, 0.6, c]].forEach(([x, w, h, k]) => cl.add(group(box(w, h, 0.025, k, 0, -h, 0)).translateX(x))); put(cl, 7.2, 1.86, -2.2, -0.35); S.anim.push(t => cl.children.forEach((k, i) => { k.rotation.x = 0.1 * sin(t * 1.6 + i) + 0.08; })); }
  else { put(group(slab(4, 2.4, 0xe0d6c2, 0, 0.05, 0), slab(3.4, 1.8, season === 0 ? 0xb9cdd2 : PAL.water, 0, 0.06, 0, { glow: 0.12 }), ...[0, 1, 2].map(i => slab(0.7, 0.03, 0xb8dde2, -1 + i * 0.9, 0.07, -0.4 + i * 0.35))), 7.4, 0, -0.9, -0.1); put(group(box(0.6, 0.1, 1.6, PAL.white, 0, 0.25, 0), rot(box(0.6, 0.1, 0.7, PAL.white, 0, 0.3, -0.9), 0.9), box(0.56, 0.03, 1.4, a, 0, 0.35, 0.05)), 8.3, 0, 1.25, -0.5); }
  // the season itself
  if (season === 0) put(group(ball(0.42, PAL.snow, 0, 0.36, 0), ball(0.3, PAL.snow, 0, 0.92, 0), ball(0.2, PAL.snow, 0, 1.32, 0), cone(0.035, 0.2, 0xe08a3c, 0, 1.3, 0.18, 5).rotateX(HALF), box(0.04, 0.04, 0.04, PAL.ink, -0.07, 1.36, 0.17), box(0.04, 0.04, 0.04, PAL.ink, 0.07, 1.36, 0.17), cyl(0.2, 0.22, 0.09, a, 0, 1.1, 0, 9), cyl(0.15, 0.15, 0.2, PAL.ink, 0, 1.48, 0, 8), cyl(0.24, 0.24, 0.03, PAL.ink, 0, 1.47, 0, 8), beam([0.25, 0.95, 0], [0.7, 1.25, 0.05], 0.03, PAL.bark), beam([-0.25, 0.95, 0], [-0.65, 1.15, 0.1], 0.03, PAL.bark)), 3.1, 0, 0.9, -0.2);
  if (season === 3) { for (let i = 0; i < 46; i++) put(slab(0.11, 0.09, pick(rng, [PAL.mustard, PAL.clay, PAL.honey, PAL.brick]), 0, 0.03, 0), range(rng, -1.5, 8.5), 0, range(rng, -3, 3.4), rng() * 3); put(group(ball(0.35, PAL.honey, 0, 0.1, 0, 0), ball(0.25, PAL.clay, 0.3, 0.06, 0.1, 0), beam([0.6, 0, 0], [0.75, 1.3, -0.2], 0.03, wood), box(0.4, 0.05, 0.2, PAL.mustard, 0.58, 0, 0)), 3.1, 0, 1); }
  if (season === 2 && tier < 2) put(group(cyl(0.85, 0.85, 0.22, PAL.sky, 0, 0, 0, 14), cyl(0.76, 0.76, 0.02, PAL.water, 0, 0.21, 0, 14, { glow: 0.12 }), at(group(ball(0.09, PAL.butter, 0, 0.05, 0, 0), ball(0.06, PAL.butter, 0.06, 0.14, 0, 0)), 0.2, 0.22, 0)), 3.2, 0, 1.2);
  const pet = S.st.pet | 0; if (pet === 1) put(group(box(0.9, 0.62, 0.9, a), box(0.4, 0.44, 0.02, PAL.ink, 0, 0.02, 0.45), at(prism(1.1, 0.4, 1.1, PAL.brick, 0, 0.62, 0), 0, 0.62, 0, HALF), bowl(b).translateX(0.65).translateZ(0.3)), -1.7, 0, -3.15, 0.2);
  for (let i = 0; i < 4; i++) put(rot(cyl(0.26, 0.28, 0.05, PAL.stone, 0, 0, 0, 7), 0, i), hx + 2.6 + i * 0.62, 0, hz + 3 + (i % 2) * 0.12);
  return S.done({ indoor: false, main: [0.6, 1, 0.15], others: [[1.9, 1.3, -0.5], [-0.75, 0.15, 0.2], [qx - 0.85, qz, HALF - 0.3, 'sit', 0.18], [qx + 0.85, qz, -HALF + 0.3, 'sit', 0.18], [-1.2, 1.7, 0.5], [4.7, 2.3, -0.6]],
    lights: [{ x: hx + 1.4, y: 2.3, z: hz + 1.6, color: PAL.glow, intensity: 12, distance: 9 }, { x: 0.6, y: 2.6, z: 0.5, color: 0xffc98a, intensity: 5, distance: 8 }],
    camera: { pos: [2.6, 3.2, 12], look: [0.15, 1.3, -1.2], fov: 26 }, cameras: [{ name: 'BIRDHOUSE CAM', lens: 'round', pos: [5.6, 3.2, 5], look: [-1.2, 0.8, -1.2], fov: 36 }, { name: 'KITCHEN WINDOW CAM', pos: [-4.4, 1.9, 5.4], look: [2, 0.9, -1.2], fov: 34 }, { name: 'GNOME CAM', pos: [0.4, 0.35, 5], look: [1, 1.05, -1], fov: 32 }] });
}
/** Child bedroom, for the young protagonist (1 bed) or the family's children (up to 3 beds). */
function kidToys(S, n) {
  const { rng, put, L, R, B, tier, wood, ctx } = S, bunk = n >= 2 && S.age >= 20, theme = pick(rng, ['space', 'forest', 'sea']), bx = L + 1.2, bz = -1.15, white = tier === 0 ? wood : PAL.white, own = S.age < 13;
  // wall art of the theme
  if (theme === 'space') { put(group(coin(0.34, 0.02, S.a, 0, 0, 0, 14), rot(box(1, 0.05, 0.03, PAL.cream, 0, 0, 0.01), 0, 0, 0.35)), 2.9, 2.35, B + 0.01); for (let i = 0; i < 12; i++) put(rot(box(0.07, 0.07, 0.014, PAL.butter), 0, 0, 0.78), range(rng, -1, R - 0.4), range(rng, 1.7, 2.9), B + 0.012); put(rocket(), 0.95, 1.9, B + 0.16, 0, 1.1); }
  if (theme === 'forest') for (let i = 0; i < 6; i++) put(group(...[0, 1, 2].map(k => tri(0.8 - k * 0.18, 0.55, 0.014 + k * 0.004, tint(i % 2 ? PAL.sage : PAL.pine, k * 0.03), 0, 0.3 + k * 0.32, 0)), box(0.1, 0.3, 0.014, PAL.bark)), -0.6 + i * 0.95, 1.06, B + 0.012, 0, 1 - (i % 3) * 0.14);
  if (theme === 'sea') { for (let i = 0; i < 24; i++) put(rot(box(0.27, 0.27, 0.012, i % 2 ? PAL.teal : PAL.sky), 0, 0, 0.78), L + 0.2 + i * 0.38, 0.95, B + 0.02); put(group(tri(0.5, 0.55, 0.02, PAL.cream, 0.05, 0.22, 0), box(0.6, 0.16, 0.03, S.a, 0, 0.05, 0), box(0.02, 0.7, 0.03, wood, 0, 0.18, 0)), 2.6, 1.7, B + 0.01); for (const x of [0.7, 1.6]) put(group(coin(0.12, 0.02, S.c, 0, 0, 0, 7), tri(0.13, 0.14, 0.02, S.c, 0.16, -0.07, 0)), x, 2.2 + x * 0.15, B + 0.01); }
  put(ringRug(1.35, S.a, S.c), 0.35, 0, 0.55);
  let lie; if (bunk) {
    const fr = group(...[-1, 1].flatMap(x => [-1, 1].map(z => box(0.09, 1.95, 0.09, white, x * 1.02, 0, z * 0.46)))); [0.38, 1.35].forEach((y, i) => add(fr, box(2.1, 0.12, 0.98, white, 0, y - 0.1, 0), box(1.98, 0.13, 0.88, PAL.white, 0, y, 0), box(1.3, 0.14, 0.94, i ? S.c : S.a, 0.32, y + 0.01, 0), box(0.12, 0.142, 0.95, i ? S.a : S.b, 0.1, y + 0.01, 0), box(0.36, 0.1, 0.56, PAL.white, -0.78, y + 0.12, 0), box(2, 0.07, 0.05, white, 0, y + 0.3, i ? 0.46 : -0.46))); for (let i = 0; i < 5; i++) add(fr, box(0.36, 0.05, 0.05, wood, 0.78, 0.25 + i * 0.27, 0.54)); for (const x of [0.6, 0.96]) add(fr, box(0.05, 1.7, 0.05, wood, x, 0, 0.53)); add(fr, at(teddy(), 0.5, 1.5, -0.15, 0.5)); put(fr, bx + 0.05, 0, B + 0.6); lie = [bx + 0.05, B + 0.62, HALF, 'lie', 0.53];
    if (n > 2) { put(bedFor(S, { w: 0.95, l: 1.75, blanket: S.b, second: S.c, frame: white }), R - 0.75, 0, B + 1.05); }
  } else { put(bedFor(S, { w: 1.05, l: 1.95, blanket: S.a, second: S.c, frame: white }), bx + 0.1, 0, B + 0.72, HALF); put(teddy(), bx - 0.35, 0.56, B + 0.45, 0.6); lie = [bx + 0.05, B + 0.72, HALF, 'lie', 0.57]; if (tier === 2) put(group(cyl(0.02, 0.75, 1, S.c, 0, 0, 0, 7)), bx - 0.3, 2.1, B + 0.6); else put(group(box(1.2, 0.04, 0.22, wood), ...[0, 1, 2].map(i => at([rocket, () => blocks(rng, 3), () => P.bookStack(rng, 3)][i](), -0.4 + i * 0.4, 0.04, 0, 0, 0.7))), bx + 0.1, 1.5, B + 0.13); }
  put(win(S, { w: 1.35, h: 1.35, curtain: S.c }), 0.35, 1.02, B); if (!S.lit || ctx.storm) sunPatch(S, 0.5, B + 0.9, 1.4, 1.9, 0.8); put(group(box(1.7, 0.42, 0.42, white), ...[-0.55, 0, 0.55].map((x, i) => group(box(0.48, 0.32, 0.02, [S.a, S.b, S.c][i], x, 0.05, 0.21), box(0.14, 0.03, 0.02, PAL.cream, x, 0.25, 0.225)))), 0.35, 0, B + 0.24); put(P.plant({ h: 0.45, pot: S.b }), 1, 0.42, B + 0.24); put(rocket(), -0.3, 0.42, B + 0.26, 0, 0.6);
  // play table, tent or dollhouse
  if (!(bunk && n > 2)) { put(P.shelf({ w: 1.15, h: 1.35, rows: 3, rng, color: white }), 2.35, 0, B + 0.2); put(globe(), 2.05, 1.35, B + 0.2); put(at(teddy(PAL.rose), 0, 0, 0), 2.6, 1.35, B + 0.2); if (rng() < 0.5 || tier === 0) put(group(...[0, 1, 2, 3].map(i => { const a = i * HALF + 0.785; return beam([cos(a) * 0.72, 0, sin(a) * 0.72], [-cos(a) * 0.09, 1.75, -sin(a) * 0.09], 0.04, wood); }), cyl(0.02, 0.86, 1.6, S.c, 0, 0, 0, 4), rot(tri(0.62, 1.05, 0.02, tint(S.c, -0.3), 0, 0, 0.62), -0.0)), R - 0.95, 0, -0.75, -0.4); else put(group(box(1, 0.8, 0.45, PAL.peach), prism(1.12, 0.42, 0.55, S.a, 0, 0.8, 0), ...[-0.25, 0.25].flatMap(x => [box(0.4, 0.3, 0.02, PAL.plum, x, 0.06, 0.225), box(0.4, 0.28, 0.02, PAL.teal, x, 0.45, 0.225), box(0.12, 0.13, 0.03, PAL.butter, x, 0.08, 0.235), box(0.16, 0.08, 0.03, PAL.white, x, 0.46, 0.235)])), R - 0.5, 0, -0.6, -HALF + 0.3); }
  const tx = 2.35, tz = 0.75; put(group(cyl(0.48, 0.48, 0.05, white, 0, 0.46, 0, 12), ...[0, 2.1, 4.2].map(a => beam([cos(a) * 0.25, 0.46, sin(a) * 0.25], [cos(a) * 0.38, 0, sin(a) * 0.38], 0.05, wood))), tx, 0, tz); put(at(drawing(rng), 0, 0, 0), tx - 0.05, 0.52, tz + 0.2).rotation.x = -HALF; for (let i = 0; i < 5; i++) put(box(0.13, 0.02, 0.02, [PAL.coral, PAL.teal, PAL.mustard, PAL.leaf, PAL.lilac][i]), tx + 0.2 + (i % 2) * 0.08, 0.51, tz - 0.2 + i * 0.08, i); put(group(cyl(0.17, 0.15, 0.3, S.a, 0, 0, 0, 9)), tx + 0.72, 0, tz + 0.1); put(P.chair({ color: white, seat: S.b }), tx - 0.75, 0, tz - 0.1, HALF - 0.4);
  const ts = toys(S, 5); put(ts[1], 0.0, 0.04, 0.55, 0.3); put(ts[3], 0.85, 0.04, 1.05, 0.5); put(ts[2], -1.45, 0, 1.2); if (!bunk) put(ts[0], -1.1, 0.0, 0.15, 0.5); if (tier > 0) for (let i = 0; i < 9; i++) { const a = i * 0.698, b = a + 0.698; put(group(beam([cos(a) * 0.55, 0.03, sin(a) * 0.4], [cos(b) * 0.55, 0.03, sin(b) * 0.4], 0.05, wood)), 0.95, 0.03, 1.35); }
  for (let i = 0; i < 4; i++) put(drawing(rng, { w: 0.34, h: 0.26 }), L + 0.01, 1.25 + (i % 2) * 0.36, -0.1 + ((i / 2) | 0) * 0.48, HALF); put(bunting(S, 5.4, 13, 0.3), 0.4, 2.75, B + 0.05); if (own) put(box(0.3, 0.4, 0.18, S.b), -2.6, 0, 0.55, 0.4); put(tableLamp(S, { h: 0.36, shade: PAL.butter }), 0.35, 0.42, B + 0.24); put(pendant(S, { y: 2.4, style: 1, color: S.a, r: 0.3 }), 0.4, 2.4, 0.3); if (own && S.age > 6) put(dresser(S, { w: 0.9, h: 0.7, color: white, cols: 1 }), L + 0.3, 0, 1.15, HALF);
  festive(S, { tree: [R - 0.55, 1.9, 0.9], floor: [[-1.9, 1.9]] }); const inBed = own; return S.done({ main: inBed ? lie : [-0.75, -0.35, 0.5], others: [inBed ? [-0.55, -0.45, -0.7] : lie, [tx - 0.75, tz - 0.1, HALF - 0.4, 'sit'], [1.35, 0.1, -0.6], [-1.0, 0.6, 0.6], [-2.2, 0.45, 0.6], [1.6, 1.75, -0.4]],
    lights: [{ x: 0.4, y: 2.1, z: 0.5, color: PAL.glow, intensity: 8, distance: 7 }, { x: 0.35, y: 1, z: B + 0.7, color: 0xffb870, intensity: 4, distance: 5 }],
    camera: { pos: [2, 2.8, 8.8], look: [-0.05, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'TEDDY CAM', lens: 'button', pos: [2.6, 2.3, 3], look: [-2, 0.75, -1.3], fov: 36 }, { name: 'TOY BOX CAM', pos: [-0.6, 0.7, 3.8], look: [0.4, 0.85, -0.8], fov: 34 }] });
}

function teenPosters(S) {
  const { rng, put, L, R, B, tier, wood, ctx } = S, bx = L + 1.25;
  put(slab(3.4, 2.2, mix(S.b, PAL.ink, 0.25), 0, 0.022, 0), 0.1, 0, 0.35); for (let i = 0; i < 4; i++) put(slab(3.4, 0.14, S.a, 0, 0.028, 0), 0.1, 0, -0.45 + i * 0.52);
  put(bedFor(S, { w: 1.25, l: 2.1, blanket: S.b, second: S.a, messy: true }), bx, 0, B + 0.82, HALF); put(group(rot(box(0.5, 0.08, 0.35, S.a), 0, 0.5), box(0.2, 0.09, 0.2, S.c, 0.2, 0.02, 0.1)), bx + 0.8, 0.62, B + 0.95);
  for (let i = 0; i < 5; i++) put(poster(rng, S.age), L + 0.6 + i * 0.62, 1.42 + (i % 2) * 0.32, B + 0.012); for (let i = 0; i < 3; i++) put(poster(rng, S.age), L + 0.012, 1.3 + (i % 2) * 0.3, -0.9 + i * 0.68, HALF); put(fairyLights(S, 4, 14, 0.25, 1), L + 2.1, 2.7, B + 0.05); festive(S, { garland: [2.4, 2.75, 3] }); put(memoryShelf(S, { w: 1, room: 6 }), R - 0.01, 2.1, 0.2, -HALF);
  put(win(S, { w: 1.4, h: 1.45, curtain: mix(S.c, PAL.ink, 0.15) }), 0.75, 1, B); if (!S.lit || ctx.storm) sunPatch(S, 0.9, B + 0.9, 1.4, 1.9, 0.8);
  // desk station against the back wall, seen three-quarter
  const dx = 2.55, dz = B + 0.45; put(desk(S, { w: 1.7 }), dx, 0, dz); if (tier === 0) put(laptop(S), dx - 0.1, 0.75, dz); else { put(group(box(0.72, 0.43, 0.04, PAL.ink, 0, 0.13, 0), box(0.67, 0.38, 0.02, PAL.screen, 0, 0.155, 0.02, { glow: 0.9 }), box(0.06, 0.14, 0.06, PAL.ink), box(0.26, 0.02, 0.18, PAL.ink), box(0.46, 0.02, 0.15, PAL.char, 0, 0, 0.28), box(0.26, 0.42, 0.4, PAL.ink, 0.62, 0, 0), box(0.02, 0.36, 0.01, S.a, 0.55, 0.03, 0.205, { glow: 0.9 })), dx - 0.15, 0.75, dz - 0.08); } put(deskLamp(S), dx - 0.68, 0.75, dz - 0.05); put(P.bookStack(rng, 3), dx - 0.62, 0.75, dz + 0.2); put(P.mug(S.c), dx + 0.2, 0.75, dz + 0.22); put(group(box(1.5, 0.04, 0.24, wood), ...[0, 1, 2, 3].map(i => [cyl(0.03, 0.06, 0.2, PAL.mustard, -0.5 + i * 0.16, 0.04, 0, 6)]), ...Array.from({ length: 6 }, (_, i) => box(0.06, 0.26, 0.18, pick(rng, [S.a, S.b, S.c, PAL.navy]), 0.22 + i * 0.075, 0.04, 0))), dx, 1.75, B + 0.13);
  put(group(cyl(0.05, 0.05, 0.3, PAL.char, 0, 0.12, 0, 6), ...[0, 1, 2, 3, 4].map(i => beam([0, 0.12, 0], [cos(i * 1.257) * 0.27, 0.03, sin(i * 1.257) * 0.27], 0.045, PAL.char)), box(0.48, 0.09, 0.46, S.a, 0, 0.37, 0), rot(box(0.46, 0.62, 0.08, S.a, 0, 0.48, -0.23), -0.1)), dx - 0.35, 0, dz + 0.85, 0.5);
  put(wardrobe(S, { w: 1.1, h: 1.95, open: true, color: tier === 0 ? wood : mix(wood, PAL.white, 0.3) }), R - 0.36, 0, 0.1, -HALF); put(group(cyl(0.45, 0.52, 0.3, S.c, 0, 0, 0, 9), ball(0.36, tint(S.c, 0.04), 0, 0.3, -0.14, 1)), 1.15, 0, -0.75, -0.3); corner(S, 'gear', -0.5, B + 0.45, 0);
  put(rot(group(box(0.8, 0.03, 0.22, S.a, 0, 0.08, 0), ...[-0.26, 0.26].flatMap(x => [-0.07, 0.07].map(z => rot(cyl(0.035, 0.035, 0.03, PAL.butter, x, 0.04, z, 6), HALF)))), 0, 0.4), -0.55, 0, 1.45, 0.4); put(shoes(PAL.coral), 0.75, 0.03, 1.2, 0.7); for (const [x, z, c] of [[-1.3, 0.75, S.a], [1.7, 0.95, S.c], [-1.75, 1.15, PAL.navy]]) put(group(rot(box(0.42, 0.06, 0.3, c), 0, 0.6), rot(box(0.22, 0.08, 0.26, tint(c, 0.05), 0.08, 0.02, 0.05), 0, 1.2)), x, 0, z); put(P.plant({ h: 1.1, pot: S.a }), L + 0.45, 0, 0.75); put(basket(S), R - 0.45, 0, 1.2); put(recordPlayer(S), L + 0.35, 0, 1.5, HALF); put(pendant(S, { y: 2.35, style: 1, color: S.a }), 0.3, 2.35, 0.2);
  const lie = [bx, B + 0.82, HALF, 'lie', 0.57]; return S.done({ main: lie, others: [[0.1, 0.1, -0.5], [dx - 0.33, dz + 0.88, 0.5, 'sit'], [-0.9, -0.35, 0.3], [1.9, 0.35, -0.6], [-0.3, 0.9, 0.4]],
    lights: [{ x: dx - 0.5, y: 1.4, z: dz + 0.5, color: PAL.glow, intensity: 6, distance: 5 }, { x: 0.2, y: 2.1, z: 0.4, color: 0xffb870, intensity: 6, distance: 7 }, { x: dx, y: 1.2, z: dz + 0.6, color: 0x9fd8ea, intensity: 3, distance: 4 }],
    camera: { pos: [2, 2.8, 8.8], look: [-0.05, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'POSTER CAM', pos: [2.9, 2.1, 2.4], look: [-1.9, 0.7, -1.2], fov: 38 }, { name: 'MONITOR CAM', pos: [3.4, 1.35, 3.2], look: [0.6, 0.95, -1.1], fov: 34 }] });
}

/* Children's rooms: the same room under home/bedroom and home/children_room while the star is a child. */
const kidShell = (S, o) => shell(S, { w: 9.2, d: 5.4, floor: 'carpet', paper: S.walls(pick(S.sub(4), ['stripes', 'dots', 'twotone'])), ...o });
/** A bed under a little roof of its own, a blackboard wall, a play kitchen. */
function kidHouse(S, n) {
  kidShell(S); const { put, L, R, B, tier, wood, ctx } = S, own = S.age < 13, white = tier === 0 ? wood : PAL.white, r = S.sub(11), bx = L + 1.45, bz = B + 0.75;
  put(ringRug(1.3, S.b, S.c), 0.1, 0, 0.65); put(bedFor(S, { w: 1.05, l: 1.95, blanket: S.a, second: S.c, frame: white, kind: 'slat' }), bx, 0, bz, HALF);
  for (const x of [-1.08, 0, 1.08]) { for (const z of [-0.6, 0.6]) if (x || z < 0) put(box(0.07, 1.7, 0.07, white), bx + x, 0, bz + z); for (const s of [-1, 1]) put(group(beam([0, 1.7, s * 0.6], [0, 2.3, 0], 0.065, white)), bx + x, 0, bz); } for (const [y, z] of [[2.28, 0], [1.68, -0.6], [1.68, 0.6]]) put(box(2.25, 0.07, 0.07, white), bx, y, bz + z);
  put(fairyLights(S, 2.1, 9, 0.2, 1), bx, 1.62, bz + 0.64); put(group(...[0, 1, 2].map(i => box(0.36, 1.35 - i * 0.12, 0.03, tint(S.c, i * 0.03), i * 0.3, 0, 0))), bx - 0.95, 0.75 + 0.1, bz - 0.58); if (own) put(teddy(), bx - 0.4, 0.56, bz - 0.22, 0.6);
  // blackboard
  put(group(box(2.3, 1.35, 0.03, 0x3d4a45), box(2.4, 0.05, 0.09, wood, 0, -0.05, 0.03), box(2.4, 0.05, 0.05, wood, 0, 1.35, 0.01), coin(0.14, 0.01, PAL.butter, -0.75, 1.0, 0.016, 9), box(0.5, 0.4, 0.01, PAL.cream, 0.1, 0.18, 0.02), box(0.42, 0.32, 0.012, 0x3d4a45, 0.1, 0.21, 0.022), tri(0.62, 0.3, 0.012, S.a, 0.1, 0.58, 0.02), ...[0, 1, 2].map(i => group(box(0.02, 0.26 - i * 0.05, 0.012, PAL.cream, 0.6 + i * 0.17, 0.18, 0.02), coin(0.05, 0.012, PAL.rose, 0.6 + i * 0.17, 0.5 - i * 0.05, 0.02, 8)))), 0.75, 0.75, B);
  put(win(S, { w: 1.25, h: 1.35, curtain: S.c }), 3.15, 1.02, B); if (!S.lit || ctx.storm) sunPatch(S, 3.2, B + 0.9, 1.3, 1.8, 0.7);
  put(group(box(1, 0.55, 0.4, white), box(1.02, 0.04, 0.44, wood, 0, 0.55, 0), box(1, 0.5, 0.05, S.b, 0, 0.59, -0.18), cyl(0.09, 0.09, 0.015, PAL.ink, -0.25, 0.59, 0.03, 8), cyl(0.08, 0.07, 0.09, S.a, -0.25, 0.605, 0.03, 8), box(0.3, 0.012, 0.22, PAL.steel, 0.25, 0.59, 0.02), box(0.36, 0.3, 0.02, tint(white, -0.1), -0.25, 0.14, 0.2), ball(0.03, PAL.coral, 0.4, 0.44, 0.21, 0)), 3.2, 0, B + 0.25);
  put(books(S, { w: 1.1, h: 1.1, rows: 3, color: white }), R - 0.2, 0, -0.5, -HALF); put(mementos(S, { w: 1, room: 6 }), R - 0.22, 1.1, -0.5, -HALF); if (n > 1 && !own) put(bedFor(S, { w: 0.95, l: 1.75, blanket: S.b, second: S.c, frame: white, kind: 'slat' }), R - 1.0, 0, 1.0, HALF);
  else { put(group(cyl(0.45, 0.45, 0.05, white, 0, 0.46, 0, 12), ...[0, 2.1, 4.2].map(a => beam([cos(a) * 0.25, 0.46, sin(a) * 0.25], [cos(a) * 0.36, 0, sin(a) * 0.36], 0.05, wood))), 2.55, 0, 0.55); put(rot(drawing(r), -HALF), 0, 0, 0); S.root.children.at(-1).position.set(S.s * 2.5, 0.52, 0.65); }
  const chair_ = [1.8, 0.45, HALF - 0.4]; put(P.chair({ color: white, seat: S.b }), chair_[0], 0, chair_[1], chair_[2]); const t = toys(S, 5); put(t[1], -0.2, 0.04, 0.95, 0.3); put(t[3], 0.55, 0.04, 1.35, 0.5); put(t[2], -1.6, 0, 1.5); put(t[4], L + 0.6, 0, 1.2); for (let i = 0; i < 4; i++) put(drawing(r, { w: 0.34, h: 0.26 }), L + 0.01, 1.25 + (i % 2) * 0.36, 0.55 + ((i / 2) | 0) * 0.48, HALF);
  if (own && S.age > 6) put(box(0.3, 0.4, 0.18, S.b), -2.2, 0, 0.55, 0.4); if (S.st.pet === 3) corner(S, 'pet', -0.6, B + 0.45); put(pendant(S, { y: 2.4, style: 'paper', r: 0.3 }), 0.5, 2.4, 0.3); festive(S, { garland: [1.2, 2.6, 4], tree: [R - 0.6, 2.0, 0.9], floor: [[-2.4, 1.9]] }); if (S.holiday !== 'xmas') put(bunting(S, 3.6, 9, 0.25), 1.6, 2.72, B + 0.05);
  const lie = [bx + 0.05, bz, HALF, 'lie', 0.57]; return S.done({ main: own ? lie : [-0.55, -0.35, 0.4], others: [own ? [-0.65, -0.5, -0.8] : lie, [...chair_, 'sit'], [1.1, -0.35, -0.5], [-1.0, 0.45, 0.6], [-2.6, 0.35, 0.7], [1.35, 1.75, -0.4]], lights: [{ x: 0.4, y: 2.1, z: 0.5, color: PAL.glow, intensity: 8, distance: 7 }, warm(bx, 1.4, bz + 0.4, 5, 5)],
    camera: { pos: [2, 2.8, 8.8], look: [-0.05, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'CHALK CAM', pos: [2.4, 2.2, 3.1], look: [-1.8, 0.75, -1.2], fov: 38 }, { name: 'TOY KITCHEN CAM', pos: [3.3, 1.3, 2.4], look: [-0.6, 0.8, -0.6], fov: 38 }] });
}
/** The room is a ship: bunk in the hull, porthole, mast with a crow's nest and a rope. */
function kidShip(S, n) {
  kidShell(S, { floor: 'planks', paper: S.walls('boards') }); const { put, L, R, B, tier, wood, ctx } = S, own = S.age < 13, r = S.sub(11), hull = tier === 0 ? wood : S.a, bx = L + 1.5, bz = B + 0.72;
  put(P.rug({ w: 3.6, d: 2.2, color: PAL.water, edge: PAL.sky }), 0.1, 0, 0.6); for (let i = 0; i < 5; i++) put(slab(0.5, 0.05, 0xb8dde2, 0, 0.03, 0), -1 + i * 0.55, 0, 0.2 + (i % 3) * 0.4);
  put(group(box(2.1, 0.42, 1.02, hull), box(2.2, 0.08, 1.1, wood, 0, 0.42, 0), box(2.0, 0.12, 0.92, PAL.white, 0, 0.44, 0), box(1.25, 0.1, 0.94, S.b, 0.35, 0.485, 0), box(1.25, 0.102, 0.12, PAL.cream, 0.35, 0.485, 0.2), box(0.34, 0.11, 0.6, PAL.white, -0.76, 0.55, 0), box(0.09, 1.05, 1.1, hull, -1.06, 0, 0), rot(box(0.7, 0.42, 0.72, hull, 1.05, 0, 0), 0, PI / 4), rot(box(0.76, 0.08, 0.78, wood, 1.05, 0.42, 0), 0, PI / 4), ...[-0.5, 0.2].map(x => group(coin(0.13, 0.03, PAL.butter, x, 0.21, 0.51, 10), coin(0.09, 0.035, PAL.sky, x, 0.21, 0.51, 9)))), bx, 0, bz);
  put(group(coin(0.44, 0.06, wood, 0, 0, 0, 14), coin(0.36, 0.07, ctx.skyColor, 0, 0, 0, 14, { glow: S.night ? 0.5 : 0.8 }), box(0.7, 0.04, 0.09, wood, 0, -0.02, 0), box(0.04, 0.7, 0.09, wood, 0, -0.35, 0)), bx + 0.1, 1.75, B); if (own) put(teddy(), bx - 0.45, 0.56, bz - 0.2, 0.6);
  // mast, sail, nest
  const mx = 0.95, mz = B + 0.5; put(cyl(0.07, 0.09, 3, wood), mx, 0, mz); put(group(cyl(0.4, 0.28, 0.4, wood, 0, 0, 0, 9), cyl(0.43, 0.43, 0.05, tint(wood, 0.06), 0, 0.4, 0, 9)), mx, 2.15, mz); put(group(tri(1.15, 1.35, 0.02, PAL.cream), tri(0.5, 0.58, 0.026, S.a, 0, 0.76, 0)), mx - 0.75, 0.75, mz - 0.1); put(box(1.5, 0.05, 0.05, wood), mx - 0.6, 0.7, mz - 0.06); put(group(...[0, 1, 2, 3, 4, 5].map(i => box(0.36, 0.03, 0.03, PAL.sand, 0, 0.25 + i * 0.32, 0)), ...[-1, 1].map(s => box(0.025, 2.2, 0.025, PAL.sand, s * 0.17, 0, 0))), mx + 0.55, 0, mz);
  put(win(S, { w: 1.2, h: 1.3, curtain: S.c }), 2.75, 1.05, B); if (!S.lit || ctx.storm) sunPatch(S, 2.9, B + 0.9, 1.2, 1.7, 0.7); put(group(box(0.85, 0.42, 0.5, PAL.rust), rot(cyl(0.25, 0.25, 0.86, PAL.rust, 0.43, 0.42, 0, 10), 0, 0, HALF), box(0.07, 0.68, 0.53, PAL.mustard, -0.28, 0, 0), box(0.07, 0.68, 0.53, PAL.mustard, 0.28, 0, 0), box(0.12, 0.14, 0.05, PAL.mustard, 0, 0.34, 0.26)), 2.75, 0, B + 0.4);
  put(books(S, { w: 1.1, h: 1.35, rows: 3 }), R - 0.2, 0, -0.9, -HALF); put(mementos(S, { w: 1, room: 6 }), R - 0.22, 1.35, -0.9, -HALF); put(group(box(0.95, 0.7, 0.012, PAL.butter), box(0.3, 0.22, 0.016, PAL.sage, -0.2, 0.32, 0), box(0.2, 0.3, 0.016, PAL.clay, 0.2, 0.14, 0), ...[0, 1, 2, 3].map(i => box(0.06, 0.02, 0.018, PAL.coral, -0.15 + i * 0.1, 0.28 - i * 0.03, 0))), R - 0.012, 1.2, 0.45, -HALF);
  put(desk(S, { w: 1.15, d: 0.55 }), R - 0.55, 0, 0.75, -HALF); put(tableLamp(S, { h: 0.34 }), R - 0.5, 0.75, 1.15); put(papers(r, 3), R - 0.62, 0.75, 0.7, 0.3); const chair_ = [R - 1.25, 0.75, HALF]; put(P.chair({ color: wood, seat: S.b }), chair_[0], 0, chair_[1], chair_[2]); if (n > 1 && !own) put(group(box(0.75, 0.16, 1.6, PAL.white), box(0.78, 0.17, 1, S.c, 0, 0, 0.25), box(0.5, 0.1, 0.3, PAL.white, 0, 0.16, -0.55)), L + 0.65, 0, 1.4);
  const t = toys(S, 5); put(t[1], 0.35, 0.04, 1.2, 0.3); put(t[2], -1.75, 0, 1.55); put(t[0], 1.75, 0, 1.45, -0.4); put(t[3], -0.75, 0.04, 1.5, 0.4); for (let i = 0; i < 3; i++) put(drawing(r, { w: 0.34, h: 0.26 }), L + 0.01, 1.35 + (i % 2) * 0.3, 0.35 + i * 0.42, HALF); if (S.st.pet === 3) corner(S, 'pet', L + 0.5, 0.7, HALF); put(pendant(S, { y: 2.35, style: 'lantern' }), 0, 2.35, 0.5); festive(S, { garland: [-1.6, 2.72, 3.4], tree: [R - 0.6, 2.1, 0.9], floor: [[2.3, 1.9]] });
  const lie = [bx - 0.02, bz, HALF, 'lie', 0.56]; return S.done({ main: own ? lie : [-0.35, -0.3, 0.3], others: [own ? [-0.5, -0.45, -0.8] : lie, [...chair_, 'sit'], [0.95, -0.2, -0.6], [-1.15, 0.55, 0.6], [-2.4, 0.5, 0.7], [1.5, 0.9, -0.6]], lights: [{ x: 0.2, y: 2.1, z: 0.6, color: PAL.glow, intensity: 8, distance: 7 }, warm(bx, 1.4, bz + 0.6, 4, 5)],
    camera: { pos: [2, 2.8, 8.8], look: [-0.05, 1.1, -0.5], fov: 26 }, cameras: [{ name: "CROW'S NEST CAM", pos: [1.7, 2.5, 3], look: [-1.8, 0.65, -1.3], fov: 38 }, { name: 'TREASURE MAP CAM', pos: [3.7, 1.8, 2.4], look: [-0.7, 0.7, -0.6], fov: 40 }] });
}
const teenBits = S => { const { put } = S; put(shoes(PAL.coral), 0.75, 0.03, 1.5, 0.7); if (S.mess > 0.1) corner(S, 'mess', -1.6, 1.6, 0.3) || put(heap(S, 0), -1.7, 0, 1.6, 0.4); if (S.holiday === 'xmas') put(xmasTree(S, 0.7), S.R - 0.45, 0, 2.1); };
/** Bed under the window, a real desk on the side wall, posters where the parents gave up. */
function teenWindow(S) {
  shell(S, { w: 9, d: 5.4 }); const { put, L, R, B, tier, wood, ctx } = S, r = S.sub(12), bx = -0.15, bz = B + 1.15; put(P.rug({ w: 3.2, d: 2, color: mix(S.b, PAL.ink, 0.2), edge: S.a }), 0.1, 0, 0.9); put(win(S, { w: 1.9, h: 1.3, curtain: mix(S.c, PAL.ink, 0.15) }), bx, 1.25, B); if (!S.lit || ctx.storm) sunPatch(S, 1.3, B + 1, 1.5, 1.9, 0.7);
  put(bedFor(S, { w: 1.3, l: 2.1, blanket: S.b, second: S.a, messy: true }), bx, 0, bz); put(fairyLights(S, 2.4, 10, 0.2, 1), bx, 2.75, B + 0.25); put(group(roundTable(0.25, wood, 0.52), at(tableLamp(S), 0, 0.52, 0)), bx - 1.05, 0, B + 0.45); for (let i = 0; i < 5; i++) put(poster(r, S.age), i < 3 ? L + 0.55 + i * 0.62 : 1.55 + (i - 3) * 0.6, 1.4 + (i % 2) * 0.28, B + 0.012);
  const dz = 0.35; put(desk(S, { w: 1.7 }), L + 0.42, 0, dz, HALF); if (tier) put(monitor(S, 0.72), L + 0.32, 0.75, dz, HALF); else put(laptop(S), L + 0.4, 0.75, dz, HALF); put(deskLamp(S), L + 0.32, 0.75, dz + 0.65, 1.2); put(P.bookStack(r, 4), L + 0.38, 0.75, dz - 0.62); put(P.mug(S.c), L + 0.6, 0.75, dz + 0.35); put(memoryShelf(S, { w: 1.4, room: 6 }), L + 0.01, 1.6, dz, HALF); const ch = [L + 1.2, dz, -HALF]; put(officeChair(S.a), ch[0], 0, ch[1], ch[2]);
  closet(S, R - 1.0, B + 0.36); put(P.door({ color: wood }), R - 0.01, 0, -0.6, -HALF); put(poster(r, S.age), R - 0.06, 1.1, -0.6, -HALF); put(recordPlayer(S), R - 0.35, 0, 0.9, -HALF); for (let i = 0; i < 3; i++) put(group(coin(0.17, 0.02, PAL.ink, 0, 0, 0, 12), coin(0.06, 0.03, [S.a, S.b, S.c][i], 0, 0, 0, 7)), R - 0.01, 1.35 + (i % 2) * 0.35, 0.5 + i * 0.4, -HALF); put(beanbag(S.c), 2.15, 0, 0.0, -0.6); corner(S, 'gear', L + 1.05, B + 0.5); if (S.hob2) corner(S, 'gear2', R - 0.85, 1.9, -0.8); teenBits(S); put(pendant(S, { y: 2.35, style: 'paper' }), 0.6, 2.35, 0.4); festive(S, { garland: [2.9, 2.6, 2.4] });
  return S.done({ main: [bx, bz, 0, 'lie', 0.57], others: [[1.2, -0.55, -0.7], [...ch, 'sit'], [1.05, 0.55, -0.5], [-1.5, -0.65, 0.6], [-0.2, 1.7, 0.2]], lights: [{ x: L + 0.9, y: 1.4, z: dz + 0.3, color: PAL.glow, intensity: 6, distance: 5 }, warm(0.6, 2.1, 0.5, 6, 7), warm(L + 1, 1.2, dz, 3, 4, 0x9fd8ea)],
    camera: { pos: [2, 2.9, 8.7], look: [-0.05, 1.05, -0.5], fov: 26 }, cameras: [{ name: 'POSTER CAM', pos: [2.6, 2.2, 2.4], look: [-0.7, 0.7, -1.4], fov: 38 }, { name: 'MONITOR CAM', pos: [-2.9, 1.7, 2.7], look: [0.4, 0.8, -0.8], fov: 38 }] });
}
/** Mattress on pallets, a gaming corner, a wall painted without asking. */
function teenPallet(S) {
  shell(S, { w: 9.2, d: 5.4 }); const { put, L, R, B, tier, wood, ctx } = S, r = S.sub(12), bx = R - 1.6, bz = B + 0.95, mural = [[2.2, 1.5, S.a], [1.6, 1.05, S.c], [1.0, 0.62, S.b]];
  for (const [i, [w, h, c]] of mural.entries()) put(tri(w * 1.5, h * 1.5, 0.012 + i * 0.004, c), -0.9, 0.55, B + 0.01); put(coin(0.36, 0.016, PAL.butter, 0, 0, 0, 14), 0.75, 2.35, B + 0.01); put(win(S, { w: 1.35, h: 1.4, curtain: mix(S.c, PAL.ink, 0.15) }), bx + 0.1, 1.15, B); if (!S.lit || ctx.storm) sunPatch(S, bx - 0.7, B + 1.2, 1.2, 1.7, -0.6);
  put(P.rug({ w: 3.3, d: 2.1, color: mix(S.a, PAL.ink, 0.25), edge: S.c }), -0.7, 0, 0.6); put(group(...[0, 1].flatMap(j => [0, 1, 2, 3, 4].map(i => box(2.2, 0.05, 0.22, tint(0xb99a6b, (i % 3 - 1) * 0.03), 0, 0.06 + j * 0.17, -0.55 + i * 0.275))), ...[-0.95, 0, 0.95].map(x => box(0.1, 0.27, 1.3, 0x9a7d54, x, 0, 0)), box(2.05, 0.24, 1.2, PAL.white, 0, 0.29, 0), box(1.35, 0.12, 1.24, S.b, 0.35, 0.43, 0), rot(box(0.6, 0.08, 0.8, S.a, 0.6, 0.55, 0.1), 0, 0.3), rot(box(0.38, 0.13, 0.6, PAL.white, -0.8, 0.53, 0), 0, 0.1)), bx, 0, bz, HALF - HALF); 
  const dx = -1.4, dz = B + 0.5; put(group(box(1.9, 0.06, 0.7, 0x3a3d42, 0, 0.69, 0), ...[-0.85, 0.85].map(x => box(0.06, 0.69, 0.6, PAL.char, x, 0, 0))), dx, 0, dz); if (tier) { put(monitor(S, 0.75), dx - 0.35, 0.75, dz - 0.1, 0.12); if (tier === 2) put(monitor(S, 0.75), dx + 0.42, 0.75, dz - 0.1, -0.12); } else put(laptop(S), dx, 0.75, dz); put(group(box(0.24, 0.42, 0.4, PAL.ink), box(0.02, 0.36, 0.01, S.a, -0.07, 0.03, 0.205, { glow: 0.9 })), dx + 0.75, 0.0, dz); put(deskLamp(S), dx - 0.8, 0.75, dz); put(box(0.46, 0.02, 0.15, PAL.char), dx, 0.75, dz + 0.22); const ch = [dx + 0.25, dz + 0.9, 0.5]; put(officeChair(S.a, true), ch[0], 0, ch[1], ch[2]);
  closet(S, L + 0.36, 0.1, HALF); for (let i = 0; i < 4; i++) put(poster(r, S.age), R - 0.012, 1.3 + (i % 2) * 0.3, -0.6 + i * 0.6, -HALF); put(memoryShelf(S, { w: 1, room: 6 }), L + 0.9, 1.6, B); corner(S, 'gear', L + 0.95, B + 0.45); put(telly({ ...S, tier: 0 }), R - 0.4, 0, 1.45, -HALF); put(beanbag(S.c), 1.95, 0, 1.25, 0.7); put(fairyLights(S, 5, 16, 0.3, 1), 1.2, 2.75, B + 0.06); corner(S, 'gear2', L + 0.7, 1.75, 0.7); teenBits(S); put(pendant(S, { y: 2.35, style: 'bulb' }), 0, 2.35, 0.4); festive(S, { garland: [-2.6, 2.6, 3] });
  return S.done({ main: [bx, bz, HALF, 'lie', 0.53], others: [[0.75, -0.1, 0.6], [...ch, 'sit'], [0.3, 0.75, 0.4], [-0.1, -0.95, 0.4], [-0.9, 1.2, 0.5]], lights: [{ x: dx, y: 1.4, z: dz + 0.6, color: 0x9fd8ea, intensity: 4, distance: 5 }, warm(0.4, 2.1, 0.5, 6, 7), warm(bx, 1.5, bz + 0.6, 5, 5)],
    camera: { pos: [1.4, 2.8, 8.8], look: [0, 1.08, -0.5], fov: 26 }, cameras: [{ name: 'LAVA CAM', pos: [-0.9, 2.2, 2.6], look: [2.3, 0.65, -1.5], fov: 38 }, { name: 'HEADSET CAM', pos: [-3.3, 1.8, 2.6], look: [0.6, 0.8, -0.8], fov: 40 }] });
}

/* Nurseries */
function nurseryShell(S, ctx, o) { const r = S.sub(13), theme = pick(r, [PAL.mint, PAL.butter, PAL.peach, PAL.sky, PAL.lilac]); S.c = PAL.cream; S.a = pick(r, [PAL.rose, PAL.sage, PAL.sky, PAL.butter]); return shell(S, { floor: S.arch.floor === 'concrete' ? 'carpet' : undefined, wall: mix(ctx.wall, theme, 0.65), paper: S.walls('twotone'), ...o }); }
const changing = (S, x, z, ry) => { const T = S.local(x, z, ry), c = S.tier === 0 ? S.wood : PAL.white; T(dresser(S, { w: 1.3, h: 0.86, color: c })); T(group(box(0.72, 0.09, 0.44, S.a), box(0.72, 0.07, 0.08, tint(S.a, 0.05), 0, 0.09, -0.18)), -0.2, 0.91, 0); T(group(...[0, 1, 2].map(i => box(0.2, 0.05, 0.16, i % 2 ? S.a : PAL.white, 0, i * 0.05, 0))), 0.45, 0.91, -0.03); };
const rocker = (S, x, z, ry) => S.put(group(armchair(S, { color: S.a, kind: 'wing' }), ...[-0.34, 0.34].map(k => group(beam([k, 0.05, -0.55], [k, 0.0, 0], 0.05, S.wood), beam([k, 0, 0], [k, 0.05, 0.55], 0.05, S.wood)))), x, 0, z, ry);
const nurseryDone = (S, cot, rk, stand, others, o) => { const infant = S.age < 3; return S.done({ main: infant ? cot : rk, others: [infant ? stand : cot, infant ? rk : [cot[0] + 1.15, cot[1] + 0.6, -0.9], ...others], ...o }); };
/** Crib with a canopy in the corner, a hot-air balloon on the ceiling, animals along the wall. */
function nurseryBalloon(S, ctx) {
  nurseryShell(S, ctx, { w: 8.4, d: 5 }); const { put, L, R, B, tier, wood } = S, cx = 1.15, cz = -0.95; put(ringRug(1.35, S.a, S.c), 0.2, 0, 0.5); put(crib(S, tier === 0 ? 0xc7a877 : PAL.white), cx, 0, cz); put(cone(0.62, 0.9, S.a, 0, 0, 0, 9), cx, 2.05, cz - 0.35); for (const s of [-1, 1]) put(rot(box(0.24, 1.35, 0.05, tint(S.a, 0.05)), 0, 0, s * -0.16), cx + s * 0.62, 0.9, cz - 0.4); put(teddy(PAL.honey), cx + 0.42, 0.56, cz - 0.15, -0.7, 0.7);
  const bl = live(group(ball(0.34, S.b, 0, 0.62, 0, 1), cyl(0.33, 0.12, 0.26, S.c, 0, 0.18, 0, 9), box(0.18, 0.14, 0.18, wood, 0, -0.12, 0), ...[-1, 1].map(s => box(0.012, 0.24, 0.012, PAL.char, s * 0.08, 0, 0)))); put(group(bl), -0.95, 1.95, -0.6); S.anim.push(t => { bl.position.y = sin(t * 0.7) * 0.06; bl.rotation.y = t * 0.2; });
  [PAL.clay, PAL.steel, PAL.honey, PAL.sage].forEach((c, i) => put(group(box(0.44, 0.26, 0.012, c, 0, 0.16, 0), box(0.08, 0.18, 0.012, c, -0.15, 0, 0), box(0.08, 0.18, 0.012, c, 0.15, 0, 0), i === 0 ? group(box(0.09, 0.5, 0.012, c, 0.2, 0.36, 0), box(0.18, 0.11, 0.013, c, 0.26, 0.82, 0)) : i === 1 ? group(coin(0.14, 0.012, c, 0.28, 0.36, 0, 9), box(0.05, 0.28, 0.012, c, 0.4, 0.1, 0)) : coin(0.12, 0.012, c, 0.26, 0.42, 0, 9)), -2.9 + i * 0.95 + (i > 1 ? 1.75 : 0), 1.15, B + 0.016));
  put(win(S, { w: 1.3, h: 1.35, curtain: S.a }), -0.65, 1.05, B); if (!S.lit || ctx.storm) sunPatch(S, -0.5, B + 0.9, 1.3, 2, 0.8); changing(S, R - 0.3, -0.35, -HALF); put(memoryShelf(S, { w: 1.1, room: 6 }), R - 0.01, 1.6, -0.35, -HALF); put(tableLamp(S, { shade: PAL.butter }), -1.85, 0.72, B + 0.28); put(dresser(S, { w: 0.8, h: 0.66, rows: 2, cols: 1, color: PAL.white }), -1.85, 0, B + 0.27);
  const rx = -2.05, rz = 0.25; rocker(S, rx, rz, 0.8); put(roundTable(0.24, wood, 0.48), rx - 0.75, 0, rz + 0.6); if (!serve(S, rx - 0.75, 0.48, rz + 0.6, 0, { drink: false })) put(bottle(PAL.white, 0.2), rx - 0.75, 0.48, rz + 0.6); put(books(S, { w: 0.9, h: 1, rows: 3, color: PAL.white }), L + 0.2, 0, -0.6, HALF); put(teddy(PAL.sage), L + 0.25, 1, -0.6, HALF); const t = toys(S, 5); put(t[1], 0.55, 0.04, 1.2, 0.2); put(t[2], 2.2, 0, 1.5); put(t[3], -0.4, 0.04, 1.5, 0.4); corner(S, 'laundry', R - 0.5, 1.1); if (S.phase.heat > 0.6) put(fan(S), R - 0.6, 0, 1.9, -0.6); festive(S, { garland: [-0.4, 2.78, 5], tree: [R - 0.6, 1.9, 0.9], floor: [[1.6, 1.9]] });
  return nurseryDone(S, [cx, cz, HALF, 'lie', 0.59], [rx + 0.04, rz + 0.04, 0.8, 'sit'], [cx - 0.1, cz + 0.88, PI - 0.5], [[-0.3, -0.5, 0.6], [-1.0, 1.35, 0.4], [2.55, 0.35, -0.9]], { lights: [{ x: -1.8, y: 1.5, z: B + 0.8, color: PAL.glow, intensity: 7, distance: 6 }, warm(1.4, 2, 0.4, 6, 6, 0xffd58a)], camera: { pos: [1.7, 2.7, 8.1], look: [0, 1.12, -0.5], fov: 26 }, cameras: [{ name: 'GIRAFFE CAM', lens: 'button', pos: [-1.5, 2.1, 2.2], look: [0.9, 0.7, -0.8], fov: 38 }, { name: 'CANOPY CAM', pos: [2.2, 2.4, 2.0], look: [0.6, 0.6, -0.9], fov: 36 }] });
}
/** Half a grown-up room still: the crib by the window, a day bed for whoever is on duty. */
function nurseryDuty(S, ctx) {
  nurseryShell(S, ctx, { w: 8.8, d: 5 }); const { put, L, R, B, tier, wood } = S, cx = -1.75, cz = -0.9; put(patternRug(S, { w: 3, d: 1.7 }), 0, 0, 0.7); put(win(S, { w: 1.7, h: 1.4, curtain: S.a }), -1.75, 1.1, B); if (!S.lit || ctx.storm) sunPatch(S, -1.3, B + 1.0, 1.6, 2, 0.9); put(crib(S, wood), cx, 0, cz); put(mobile(S, 2.35), cx, 2.35, cz); put(teddy(PAL.rose), cx + 0.42, 0.56, cz - 0.15, -0.7, 0.7);
  const bx = 1.75, bz = B + 0.6; put(group(box(1.95, 0.34, 0.9, wood), box(1.9, 0.12, 0.86, S.a, 0, 0.34, 0), box(0.07, 0.75, 0.9, wood, -0.99, 0, 0), box(0.07, 0.75, 0.9, wood, 0.99, 0, 0), box(1.95, 0.75, 0.06, wood, 0, 0, -0.45), ...[-0.62, 0, 0.62].map((x, i) => at(cushion([S.b, S.c, PAL.cream][i], 0.4), x, 0.46, -0.26))), bx, 0, bz); put(gallery(S, { n: 3, w: 1.3, h: 0.5 }), bx, 1.55, B + 0.01); put(at(rot(moon(S), 0, 0, 0.2), 0, 0, 0), 0.05, 2.2, B + 0.03);
  changing(S, L + 0.3, 0.55, HALF); put(memoryShelf(S, { w: 1.1, room: 6 }), L + 0.01, 1.6, 0.55, HALF); put(P.lamp({ on: S.lit, shade: PAL.butter }), 0.35, 0, B + 0.45); put(group(roundTable(0.26, wood, 0.5)), 3.15, 0, B + 1.3); if (!serve(S, 3.15, 0.5, B + 1.3, 0, { drink: false })) put(group(bottle(PAL.white, 0.2), at(P.mug(S.a), 0.13, 0, 0.08)), 3.15, 0.5, B + 1.3);
  put(books(S, { w: 1.0, h: 1.3, rows: 3, color: PAL.white }), R - 0.2, 0, 0.35, -HALF); put(rocket(), R - 0.25, 1.3, 0.3); const t = toys(S, 5); put(t[1], 0.5, 0.04, 1.35, 0.2); put(t[0], 2.6, 0, 1.2, -0.6); put(t[2], -2.6, 0, 1.75); corner(S, 'laundry', R - 0.55, 1.6); corner(S, 'plant', L + 0.45, B + 0.45); if (S.phase.heat > 0.6) put(fan(S), 3.3, 0, 1.4, -0.7); festive(S, { garland: [1.4, 2.7, 4], tree: [2.9, 1.8, 0.9], floor: [[-1.6, 1.9]] }); if (!S.holiday) put(bunting(S, 3.6, 9, 0.22), 1.5, 2.72, B + 0.05);
  return nurseryDone(S, [cx, cz, HALF, 'lie', 0.59], [bx - 0.45, bz + 0.1, 0.1, 'sit'], [cx + 0.05, cz + 0.88, PI - 0.4], [[bx + 0.45, bz + 0.1, -0.2, 'sit'], [0.45, -0.2, -0.5], [1.4, 0.45, -0.6], [-0.9, 1.4, 0.4]], { lights: [{ x: 0.4, y: 1.7, z: B + 0.8, color: PAL.glow, intensity: 7, distance: 6 }, warm(-1.6, 2, 0.3, 5, 6, 0xffd58a)], camera: { pos: [1.6, 2.7, 8.3], look: [0, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'BABY MONITOR', lens: 'cctv', pos: [-0.3, 2.2, 1.9], look: [-1.8, 0.55, -1], fov: 38 }, { name: 'DAY BED CAM', pos: [3.3, 1.8, 2.7], look: [-0.7, 0.8, -0.8], fov: 38 }] });
}
const moon = S => group(coin(0.2, 0.05, PAL.butter, 0, 0, 0, 14, { glow: S.lit ? 1.1 : 0.35 }), coin(0.17, 0.056, S.wall, 0.09, 0.05, 0, 14));

/* Bathrooms: every one has a tub, a basin and a rubber duck. */
function bathShell(S, ctx, o) { return shell(S, { floor: S.arch.floor === 'concrete' ? 'concrete' : 'tiles', paper: 'plain', wall: mix(S.ctx.wall, 0xfdf6e6, 0.45), floorColor: mix(ctx.floor, PAL.cream, 0.7), ...o }); }
/** One toothbrush for everybody who lives here. */
const brushes = S => group(P.mug(S.a), ...[S.b, PAL.coral, PAL.leaf].slice(0, 1 + min(2, S.kids + (S.pair ? 1 : 0))).map((k, i) => beam([0, 0.05, 0], [0.03 - i * 0.03, 0.22, 0.01 - i * 0.02], 0.014, k)));
const tiling = (S, w, h, c, step = 0.3) => { const r = S.sub(14), g = group(box(w, h, 0.012, tint(c, -0.05))), m = Math.round(w / step), n = Math.round(h / step); for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) if (!(S.tier === 0 && r() < 0.06)) add(g, box(w / m - 0.02, h / n - 0.02, 0.018, j === n - 1 && i % 2 ? S.c : tint(c, range(r, -0.02, 0.02)), -w / 2 + (i + 0.5) * w / m, 0.01 + j * h / n, 0)); return add(g, box(w, 0.04, 0.045, PAL.white, 0, h, 0.012)); };
const duckAt = (S, x, y, z) => { const d = live(group(ball(0.07, PAL.butter, 0, 0.05, 0, 1), ball(0.05, PAL.butter, 0.04, 0.13, 0, 1), rot(cone(0.02, 0.05, PAL.clay, 0.085, 0.13, 0, 4), 0, 0, -HALF))); S.put(d, x, y, z); S.anim.push(t => { d.position.y = y + sin(t * 1.4) * 0.012; d.rotation.y = sin(t * 0.4) * 0.6; }); };
const foam = (S, n, w, d) => { const r = S.sub(15); return Array.from({ length: n }, () => ball(range(r, 0.07, 0.13), PAL.white, range(r, -w / 2, w / 2), 0.5, range(r, -d / 2, d / 2), 0)); };
const loo = (S, x, z, ry = 0) => { const T = S.local(x, z, ry); T(group(cyl(0.2, 0.15, 0.4, PAL.white, 0, 0, 0.12, 9), cyl(0.24, 0.22, 0.05, S.tier === 0 ? PAL.walnut : PAL.white, 0, 0.4, 0.14, 10), box(0.46, 0.4, 0.2, PAL.white, 0, 0.42, -0.16), box(0.5, 0.05, 0.24, tint(PAL.white, -0.05), 0, 0.82, -0.16))); T(group(roll(0.055, 0.12, PAL.white, 0, 0, 0.09, 8), box(0.1, 0.12, 0.006, PAL.white, 0, -0.12, 0.14)), 0.45, 0.75, -0.32); };
function basin(S, x, z, ry = 0, w = 0.9) { const { tier } = S, T = S.local(x, z, ry), c = S.metal === PAL.char ? PAL.steel : S.metal; T(tier === 0 ? group(cyl(0.1, 0.14, 0.72, PAL.white, 0, 0, 0, 7), box(0.62, 0.16, 0.46, PAL.white, 0, 0.72, 0), box(0.46, 0.01, 0.3, 0xd8dcd6, 0, 0.88, 0.02)) : group(counter(S, w, { color: tier === 2 ? S.wood : S.b, top: PAL.white, front: S.fam('kit') === 'flat' ? 'flat' : 'panel' }).translateY(-0.08), cyl(0.24, 0.16, 0.12, PAL.white, 0, 0.86, 0, 12)));
  T(group(beam([0, 0, 0], [0, 0.24, 0], 0.035, c), beam([0, 0.24, 0], [0, 0.22, 0.16], 0.035, c)), 0, 0.88, -0.22); T(mirrorPane(S, max(0.55, w * 0.8), 0.85), 0, 1.35, -0.32); T(ball(0.085, PAL.glow, 0, 0, 0, 1, { glow: S.lit ? 1.3 : 0.25 }), 0, 2.4, -0.2); T(brushes(S), 0.25, 0.88, -0.12); T(bottle(S.c, 0.2), -0.25, 0.88, -0.14); }
const washer = S => group(box(0.68, 0.88, 0.62, PAL.white), coin(0.22, 0.04, PAL.steel, 0, 0.42, 0.3, 12), coin(0.17, 0.05, PAL.navy, 0, 0.42, 0.3, 12), box(0.6, 0.1, 0.02, PAL.fog, 0, 0.74, 0.31), at(basket(S, 0.2), 0, 0.88, 0), box(0.2, 0.1, 0.24, S.a, 0.04, 1.16, 0));
function bathThings(S, a, b) { const { put } = S, old = S.age >= 70; if (S.little) put(group(basket(S, 0.17), at(toyBall(S.a, 0.09), 0.02, 0.26, 0), box(0.14, 0.05, 0.08, PAL.coral, 0.25, 0, 0.1)), a[0], 0, a[1]); if (S.mess > 0.35) put(group(rot(box(0.5, 0.05, 0.3, S.a), 0, 0.4), rot(box(0.3, 0.07, 0.24, PAL.white, 0.1, 0.03, 0.05), 0, 1)), b[0], 0, b[1]); if (old) put(group(box(0.42, 0.05, 0.3, PAL.white, 0, 0.42, 0), ...legs(0.4, 0.28, 0.42, 0.035, PAL.steel)), b[0] + 0.1, 0, b[1] - 0.4); festive(S, { garland: [0, 2.6, 3] }); }
/** Claw-foot tub in the middle of the light. */
function bathClaw(S, ctx) {
  bathShell(S, ctx, { w: 7.8, d: 4.8, paper: S.walls('boards') }); const { put, L, R, B, tier, wood } = S, tx = -1.15, tz = -0.95, c = tier === 0 ? 0xe5dcc4 : PAL.white; put(win(S, { w: 1.5, h: 1.25, curtain: S.c, sill: [bottle(PAL.teal, 0.2), P.plant({ h: 0.3, pot: S.b })] }), tx, 1.25, B); if (!S.lit || ctx.storm) sunPatch(S, tx + 0.7, B + 1.2, 1.3, 1.6, 0.8);
  put(group(...[-1, 1].flatMap(s => [box(1.7, 0.46, 0.06, S.b, 0, 0.16, s * 0.4), rot(box(0.07, 0.5, 0.82, S.b, s * 0.88, 0.16, 0), 0, 0, s * -0.12), box(1.95, 0.055, 0.1, c, 0, 0.62, s * 0.42), box(0.1, 0.055, 0.92, c, s * 0.94, 0.64, 0), ...[-1, 1].map(z => ball(0.075, PAL.mustard, s * 0.7, 0.08, z * 0.32, 0))]), box(1.7, 0.06, 0.76, c, 0, 0.12, 0), box(1.72, 0.03, 0.76, 0x8fc4cc, 0, 0.47, 0), ...foam(S, 8, 1.3, 0.4)), tx, 0, tz);
  put(group(beam([0, 0, 0], [0, 0.92, 0], 0.035, S.metal), beam([0, 0.92, 0], [-0.2, 0.86, 0], 0.035, S.metal)), tx + 1.08, 0, tz); duckAt(S, tx + 0.55, 0.48, tz + 0.12); steam(S, tx - 0.2, 0.65, tz, { n: 3, r: 0.13, h: 0.9, opacity: 0.18 }); put(ringRug(0.7, S.a, S.c), tx, 0, tz + 1.15); put(stool(S, wood), tx - 1.45, 0, tz + 0.1); put(group(box(0.24, 0.08, 0.2, PAL.white), box(0.22, 0.08, 0.18, S.a, 0, 0.08, 0)), tx - 1.45, 0.66, tz + 0.1);
  const vx = 1.15; basin(S, vx, B + 0.34, 0, tier === 2 ? 1.5 : 1); loo(S, 2.45, B + 0.34); put(memoryShelf(S, { w: 0.7, room: 6 }), 2.45, 1.75, B); if (tier < 2) put(washer(S), R - 0.4, 0, 0.0, -HALF); else put(larder(S, wood, 0.9), R - 0.32, 0, 0, -HALF); put(P.rug({ w: 1.1, d: 0.65, color: S.a }), vx, 0, B + 1.15); put(towel(S.a), R - 0.01, 0.95, 0.95, -HALF); put(group(...[-0.2, 0.2].map(x => box(0.04, 1.5, 0.04, wood, x, 0, 0)), ...[0.4, 0.8, 1.2].map(y => box(0.44, 0.04, 0.04, wood, 0, y, 0)), box(0.36, 0.4, 0.05, S.b, 0, 0.82, 0.02), box(0.36, 0.36, 0.05, S.c, 0, 0.45, 0.02)), L + 0.2, 0, 0.7, HALF); put(basket(S, 0.24), L + 0.4, 0, 1.5); put(group(box(0.32, 0.05, 0.3, PAL.steel), box(0.12, 0.012, 0.05, PAL.ink, 0, 0.05, 0.08)), 2.3, 0, 0.45, 0.3); bathThings(S, [1.9, 1.7], [-2.2, 1.6]);
  return S.done({ main: [vx - 0.05, B + 1.2, 0.35], others: [[vx + 1.2, B + 1.55, -0.7], [tx + 0.2, tz + 1.05, 0.3], [tx - 0.35, tz, HALF, 'sit', -0.28], [2.2, 1.0, -0.6], [-0.5, 1.1, 0.3]], lights: [{ x: vx, y: 2.1, z: B + 1.5, color: 0xffdcae, intensity: 9, distance: 8 }, warm(tx, 2, tz + 0.6, 5, 5, 0xffc98a)], camera: { pos: [1.6, 2.6, 7.5], look: [0, 1.08, -0.6], fov: 26 }, cameras: [{ name: 'MIRROR CAM', lens: 'mirror', pos: [vx + 1.4, 1.8, 2.5], look: [vx - 0.4, 1.1, -1.2], fov: 32 }, { name: 'RUBBER DUCK CAM', lens: 'round', pos: [2.0, 1.25, 2.6], look: [tx + 0.8, 0.8, tz], fov: 34 }] });
}
/** One tiled wall with a deep square tub behind half a wall, a long shelf basin. */
function bathDeep(S, ctx) {
  bathShell(S, ctx, { w: 8, d: 4.8 }); const { put, L, R, B, tier, wood } = S, col = pick(S.sub(7), [PAL.sage, PAL.sky, S.a, PAL.cream, 0x8fa8a4]), tx = 2.25, tz = B + 0.85; put(tiling(S, 8, 1.2, tier === 0 ? 0xc9c3a8 : col, 0.4), 0, 0, B + 0.01); put(tiling(S, 2.6, 1.2, tier === 0 ? 0xc9c3a8 : col, 0.65), R - 0.012, 0, B + 1.3, -HALF);
  const tub = tier === 2 ? wood : tint(col, -0.08); put(group(box(2.3, 0.6, 0.12, tub, 0, 0, 0.78), box(0.12, 0.6, 1.6, tub, -1.12, 0, 0), box(2.3, 0.05, 0.2, PAL.white, 0, 0.6, 0.78), box(0.2, 0.05, 1.6, PAL.white, -1.12, 0.6, 0), box(2.2, 0.1, 1.5, 0x6fa7b0), box(2.15, 0.03, 1.5, 0x8fc4cc, 0, 0.47, 0), ...foam(S, 9, 1.5, 0.9), box(0.6, 0.16, 0.36, tint(tub, 0.05), -0.6, 0, 1.02)), tx + 0.55, 0, tz);
  put(group(beam([0, 0, 0], [0, 0.2, 0], 0.04, S.metal), beam([0, 0.2, 0], [0.0, 0.18, 0.24], 0.04, S.metal)), tx + 0.6, 1.0, B + 0.04); put(group(beam([0, 0, 0], [0, 1.1, 0], 0.03, PAL.steel), beam([0, 1.1, 0], [0, 1.1, 0.35], 0.03, PAL.steel), cyl(0.05, 0.14, 0.04, PAL.steel, 0, 1.05, 0.35, 10)), tx + 1.2, 1.2, B + 0.05); put(box(0.03, 1.35, 1.5, 0xcfe8ea, 0, 0, 0, { opacity: 0.22 }), tx - 0.57, 0.65, tz); duckAt(S, tx + 1.0, 0.48, tz + 0.3); steam(S, tx + 0.5, 0.65, tz, { n: 3, r: 0.13, h: 0.9, opacity: 0.18 }); put(win(S, { w: 1.4, h: 0.75, sill: [bottle(PAL.teal, 0.2), P.plant({ h: 0.3, pot: S.b })] }), tx + 0.2, 1.65, B);
  const vx = -0.4; if (tier === 0) basin(S, vx, B + 0.34); else { put(group(box(2.2, 0.09, 0.5, wood, 0, 0.8, 0), box(2.2, 0.05, 0.46, tint(wood, -0.05), 0, 0.3, 0), ...[-1.05, 1.05].map(x => box(0.06, 0.8, 0.46, wood, x, 0, 0)), cyl(0.24, 0.16, 0.13, PAL.white, 0, 0.88, 0.02, 12), ...[-0.8, -0.45].map(x => at(basket(S, 0.15), x, 0.35, 0)), ...[0, 1, 2].map(i => box(0.3, 0.07, 0.3, [S.a, PAL.white, S.b][i], 0.7, 0.35 + i * 0.07, 0)), at(P.plant({ h: 0.4, pot: S.a }), 0.85, 0.89, 0), at(brushes(S), -0.35, 0.89, 0.05)), vx, 0, B + 0.27); put(coin(0.48, 0.04, S.metal, 0, 0, 0, 18), vx, 1.85, B + 0.01); put(coin(0.43, 0.05, mix(0xd6e6e4, S.wall, 0.25), 0, 0, 0, 18, { glow: 0.15 }), vx, 1.85, B + 0.01); for (const s of [-1, 1]) put(ball(0.085, PAL.glow, 0, 0, 0, 1, { glow: S.lit ? 1.3 : 0.25 }), vx + s * 0.72, 1.9, B + 0.12); }
  loo(S, L + 1.05, B + 0.34); put(memoryShelf(S, { w: 0.7, room: 6 }), L + 1.05, 1.7, B); put(P.door({ color: tier === 2 ? PAL.white : wood }), L + 0.01, 0, 0.2, HALF); put(towel(S.a), L + 0.01, 1, 1.3, HALF); put(P.rug({ w: 1.5, d: 0.7, color: S.a }), vx, 0, B + 1.1); if (tier < 2) put(washer(S), R - 0.4, 0, 0.75, -HALF); else corner(S, 'plant', R - 0.5, 0.7); put(basket(S, 0.24), -2.0, 0, B + 0.5); bathThings(S, [1.0, 1.75], [-2.2, 1.6]);
  return S.done({ main: [vx - 0.05, B + 1.15, 0.3], others: [[vx + 1.15, B + 1.6, -0.6], [1.55, 0.35, 0.4], [tx + 0.1, tz, HALF, 'sit', -0.28], [-1.9, 0.0, 0.7], [0.2, 1.1, 0]], lights: [{ x: vx, y: 2.1, z: B + 1.5, color: 0xffdcae, intensity: 9, distance: 8 }, warm(tx + 0.3, 2, tz + 0.7, 5, 5, 0xffc98a)], camera: { pos: [1.2, 2.6, 7.7], look: [0, 1.06, -0.6], fov: 26 }, cameras: [{ name: 'TOOTHBRUSH CAM', lens: 'mirror', pos: [1.2, 1.7, 2.6], look: [-0.6, 1.1, -1.1], fov: 32 }, { name: 'SOAP DISH CAM', pos: [-0.9, 1.6, 2.7], look: [1.9, 0.7, -1.2], fov: 38 }] });
}

/* Desks */
const deskTop = (S, x, z, ry, { side = 1, lap = true } = {}) => { const T = S.local(x, z, ry), r = S.sub(17); if (lap) T(S.tier === 2 ? monitor(S, 0.7) : laptop(S), 0, 0.75, -0.12); T(deskLamp(S), side * 0.62, 0.75, -0.12, side > 0 ? 0 : PI); T(papers(r, 4), -side * 0.45, 0.75, 0.08); T(P.bookStack(r, 4), -side * 0.65, 0.75, -0.15); const [u, v] = loc(x, z, ry, side * 0.38, 0.1); if (!serve(S, u, 0.75, v, ry + PI, { drink: false })) { S.put(P.mug(S.a), u, 0.75, v); steam(S, u, 0.87, v, { n: 2, r: 0.03, h: 0.25 }); } };
/** Desk under the window, back to the room; shelves left and right. */
function deskWindow(S, ctx) {
  shell(S, { w: 8.4, d: 5 }); const { put, L, R, B, tier, wood } = S, r = S.sub(16), dx = L + 0.48, dz = -0.2;
  put(P.rug({ w: 2.8, d: 2, color: S.a, edge: S.c }), -0.6, 0, 0.2); put(desk(S, { w: 1.9 }), dx, 0, dz, HALF); put(win(S, { w: 1.7, h: 1.35, curtain: S.c }), L + 0.011, 1.15, dz, HALF); if (!S.lit || ctx.storm) sunPatch(S, L + 1.6, dz + 0.4, 1.6, 1.6, 0.4); deskTop(S, dx, dz, HALF); const ch = [dx + 0.85, dz, -HALF]; put(officeChair(S.b, tier === 2), ch[0], 0, ch[1], ch[2]);
  put(books(S, { w: 1.3, h: 2.5, rows: 6 }), L + 0.85, 0, B + 0.2); put(books(S, { w: 1.3, h: 2.5, rows: 6 }), L + 2.2, 0, B + 0.2); put(gallery(S, { n: 4, w: 1.4, h: 0.8 }), 0.0, 1.45, B + 0.01); put(dresser(S, { w: 1.2, h: 0.72, rows: 2, color: tier === 0 ? PAL.steel : wood }), 0.0, 0, B + 0.27); put(tableLamp(S), -0.35, 0.77, B + 0.27); put(globe(), 0.3, 0.77, B + 0.27);
  put(couch(S, { w: 1.7 }), 2.55, 0, B + 0.75, -0.15); put(memoryShelf(S, { w: 1.5, room: 4 }), 2.5, 1.65, B); put(P.lamp({ on: S.lit, shade: S.c }), R - 0.4, 0, B + 0.5); put(P.door({ color: tier === 2 ? PAL.white : wood }), R - 0.01, 0, 0.1, -HALF); corner(S, 'gear', R - 0.75, 1.5, -0.6); corner(S, 'plant', L + 0.45, 1.5); corner(S, 'papers', -0.5, 1.75, 0.3); corner(S, 'pet', 1.0, 1.6); if (S.phase.heat > 0.6) put(fan(S), 1.0, 0, B + 0.5, -0.3); put(pendant(S, { y: 2.4 }), 0, 2.4, 0.1); festive(S, { garland: [1.4, 2.8, 5], floor: [[2.6, 1.7], [-2.4, 1.8]] });
  return S.done({ main: [...ch, 'sit'], others: [[2.5, B + 0.89, -0.15, 'sit'], [-1.15, 0.75, -1.1], [0.55, -0.4, -0.8], [1.6, 0.55, -0.9]], lights: [{ x: dx + 0.3, y: 1.4, z: dz + 0.6, color: PAL.glow, intensity: 5, distance: 5 }, warm(R - 0.8, 1.6, B + 1, 7, 6)],
    camera: { pos: [1.6, 2.6, 8.1], look: [0, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'WEBCAM', lens: 'wide', pos: [-2.6, 1.5, 3.3], look: [-3.0, 0.95, -0.3], fov: 34 }, { name: 'DEADLINE CAM', pos: [0.6, 2, 2.9], look: [-2.8, 0.85, -0.4], fov: 38 }] });
}
/** An L of planks over filing cabinets, whiteboard, two screens. */
function deskPlanks(S, ctx) {
  shell(S, { w: 8.4, d: 5 }); const { put, L, R, B, tier, wood } = S, r = S.sub(16), dx = 0.1, dz = B + 0.42, cab = S.fam('kit') === 'flat' ? PAL.white : S.b; put(ringRug(1.3, S.a, S.c), 0.3, 0, 0.35);
  put(group(box(3.4, 0.06, 0.7, wood, 0, 0.69, 0), ...[-1.4, 1.4].map(x => group(box(0.46, 0.69, 0.6, cab, x, 0, 0), ...[0, 1, 2].map(i => box(0.4, 0.19, 0.02, tint(cab, 0.04), x, 0.05 + i * 0.21, 0.3)), ...[0, 1, 2].map(i => handle(S, x, 0.17 + i * 0.21, 0.32))))), dx, 0, dz); if (tier) { put(monitor(S, 0.7), dx - 0.1, 0.75, dz - 0.12); put(monitor(S, 0.6), dx + 0.62, 0.75, dz - 0.08, -0.35); put(box(0.42, 0.02, 0.14, PAL.fog), dx - 0.05, 0.75, dz + 0.18); } else put(laptop(S), dx, 0.75, dz);
  put(deskLamp(S), dx - 0.85, 0.75, dz); put(P.bookStack(r, 5), dx - 1.4, 0.75, dz); put(papers(r, 5), dx - 0.55, 0.75, dz + 0.12); put(P.plant({ h: 0.4, pot: S.a }), dx + 1.45, 0.75, dz); if (!serve(S, dx + 0.42, 0.75, dz + 0.2, PI, { drink: false })) put(P.mug(S.a), dx + 0.42, 0.75, dz + 0.18); const ch = [dx - 0.25, dz + 0.92, 0.55]; put(officeChair(S.a, tier === 2), ch[0], 0, ch[1], ch[2]);
  put(group(box(1.7, 0.95, 0.03, PAL.white), box(1.76, 0.04, 0.06, PAL.steel, 0, -0.04, 0.02), box(1.76, 0.04, 0.05, PAL.steel, 0, 0.95, 0.01), ...[0, 1, 2].map(i => box(0.3, 0.2, 0.012, [PAL.butter, PAL.mint, PAL.rose][i], -0.55 + i * 0.5, 0.55 - (i % 2) * 0.12, 0.02)), beam([-0.4, 0.62, 0.025], [-0.2, 0.55, 0.025], 0.014, PAL.navy), beam([0.1, 0.55, 0.025], [0.3, 0.62, 0.025], 0.014, PAL.navy), ...[0, 1, 2, 3].map(i => box(0.5 - i * 0.08, 0.018, 0.01, i % 2 ? PAL.coral : PAL.navy, -0.35, 0.1 + i * 0.07, 0.02))), dx - 0.1, 1.5, B + 0.01); put(memoryShelf(S, { w: 1, room: 4 }), dx + 1.65, 1.65, B);
  put(win(S, { w: 1.3, h: 1.45, curtain: S.c, sill: P.plant({ h: 0.36, pot: S.b }) }), L + 1.15, 1, B); if (!S.lit || ctx.storm) sunPatch(S, L + 1.3, B + 0.9, 1.3, 2, 0.8); put(books(S, { w: 1.4, h: 2.1, rows: 5 }), R - 0.2, 0, -0.9, -HALF); put(armchair(S), -2.6, 0, 0.1, 0.8); put(P.lamp({ on: S.lit, shade: S.c }), L + 0.45, 0, -0.75); put(P.door({ color: tier === 2 ? PAL.white : wood }), L + 0.01, 0, 1.35, HALF); corner(S, 'gear', 2.75, 0.85, -0.6); corner(S, 'papers', 1.3, 1.7, 0.4); corner(S, 'pet', -1.3, 1.75); corner(S, 'plant', R - 0.5, B + 0.45); if (S.phase.heat > 0.6) put(fan(S), R - 0.7, 0, 1.75, -0.8); put(wallClock(S), R - 0.01, 2.3, 0.3, -HALF); put(pendant(S, { y: 2.4 }), 0.1, 2.4, 0.1); festive(S, { garland: [0.4, 2.78, 5], floor: [[2.2, 1.8], [-2.5, 1.6]] });
  return S.done({ main: [...ch, 'sit'], others: [[-2.55, 0.17, 0.8, 'sit'], [1.35, -0.5, -0.7], [-1.35, -0.45, 0.6], [0.95, 0.75, -0.3]], lights: [{ x: dx - 0.7, y: 1.35, z: dz + 0.5, color: PAL.glow, intensity: 5, distance: 5 }, warm(L + 0.8, 1.6, -0.3, 6, 6), warm(dx + 0.2, 1.2, dz + 0.6, 3, 4, 0x9fd8ea)],
    camera: { pos: [2, 2.6, 8.1], look: [0, 1.08, -0.5], fov: 26 }, cameras: [{ name: 'WEBCAM', lens: 'wide', pos: [1.0, 1.5, 2.6], look: [-0.2, 0.95, -1.2], fov: 32 }, { name: 'WHITEBOARD CAM', pos: [-2.7, 2.2, 2.7], look: [0.4, 0.8, -1], fov: 36 }] });
}

/* Dining rooms */
const sharedBowl = S => group(cyl(0.2, 0.13, 0.12, S.b, 0, 0, 0, 11), cyl(0.18, 0.18, 0.02, 0xc98b4a, 0, 0.11, 0, 10), ...[0, 1, 2, 3].map(i => ball(0.045, i % 2 ? PAL.leaf : PAL.coral, cos(i * 1.6) * 0.09, 0.13, sin(i * 1.6) * 0.09, 0)));
const dinnerThings = (S, x, y, z) => { if (S.holiday === 'birthday') party(S, x, y, z); else centre(S, x, y, z); };
/** Round table in the light of a bay. */
function diningRound(S, ctx) {
  shell(S, { w: 9.2, d: 5.6 }); const { put, L, R, B, tier, wood } = S, tx = -0.2, tz = -0.1, rr = tier === 0 ? 0.62 : 0.78; put(ringRug(1.75, S.a, S.c), tx, 0, tz + 0.1); put(roundTable(rr, wood), tx, 0, tz); if (tier === 0) put(cyl(rr + 0.02, rr + 0.02, 0.015, S.c, 0, 0, 0, 14), tx, 0.735, tz); const ty = 0.75, seats = [[-0.25, 0], [1.05, 1], [-1.45, 2], [2.35, 3], [-2.5, 4]].map(([a, i]) => [tx - sin(-a) * (rr + 0.42), tz - cos(a) * (rr + 0.42), -a]);
  seats.forEach(([x, z, ry], i) => put(seat(S, i), x, 0, z, ry)); setTable(S, seats, ty, 0.72); dinnerThings(S, tx, ty, tz + 0.02); put(pendant(S, { y: 1.95, r: 0.4, color: S.a }), tx, 1.95, tz);
  for (const x of [-1.6, 0, 1.6]) put(win(S, { w: 1.2, h: 1.6, curtain: null }), x - 0.2, 0.95, B); for (const x of [-2.65, 2.25]) put(group(box(0.34, 2.05, 0.1, S.c), box(0.36, 0.06, 0.12, tint(S.c, -0.06), 0, 1.0, 0)), x, 0.65, B + 0.12); put(box(5.4, 0.05, 0.05, S.metal), -0.2, 2.75, B + 0.14); if (!S.lit || ctx.storm) sunPatch(S, 0.1, B + 0.9, 3, 2.2, 0.9); if (tier < 2) put(radiator(1.6), -0.2, 0, B + 0.1);
  const cx = R - 0.3; put(dresser(S, { w: 1.6, h: 0.85 }), cx, 0, -0.75, -HALF); put(mementos(S, { w: 1.3, room: 5 }), cx, 0.9, -0.75, -HALF); put(tier ? mirrorPane(S, 1, 0.8) : gallery(S, { n: 3, w: 1.1, h: 0.6 }), R - 0.01, 1.5, -0.75, -HALF); put(P.door({ color: tier === 2 ? PAL.white : wood }), L + 0.01, 0, -0.6, HALF); put(memoryShelf(S, { w: 1.2, room: 3 }), L + 0.01, 1.55, 0.85, HALF); put(dresser(S, { w: 1, h: 0.7, rows: 2, cols: 1 }), L + 0.3, 0, 0.85, HALF); put(tableLamp(S), L + 0.3, 0.75, 0.85); corner(S, 'plant', R - 0.6, B + 0.6); corner(S, 'gear2', R - 0.8, 1.6, -0.6); corner(S, 'pet', L + 0.7, B + 0.7);
  if (S.kids && S.age > 20 && S.age < 45) highChair(S, tx + 1.9, tz + 0.95, -1.9); if (S.phase.heat > 0.6) put(fan(S), 2.7, 0, B + 1.0, -0.5); festive(S, { garland: [-0.2, 2.85, 4.6], tree: [R - 0.75, 0.75, 1.7], floor: [[-3.0, 1.9], [2.9, 1.95]] }); sceneBits(S, [[2.9, 2], [-2.7, 2.1]]);
  return S.done({ main: [...seats[0], 'sit'], others: [...seats.slice(1).map(s => [...s, 'sit']), [2.6, 0.55, -0.9], [-2.7, -0.75, 0.6]], lights: [{ x: tx, y: 1.7, z: tz + 0.25, color: PAL.glow, intensity: 10, distance: 7 }, warm(L + 0.8, 1.3, 0.9, 5, 5)],
    camera: { pos: [1.9, 2.7, 8.9], look: [0, 1.06, -0.5], fov: 26 }, cameras: [{ name: 'CANDLE CAM', pos: [1.6, 1.5, 3.2], look: [-0.4, 0.95, -0.7], fov: 36 }, { name: 'GRAVY CAM', pos: [-2.6, 2.1, 3.4], look: [0.1, 0.8, -0.5], fov: 36 }] });
}
/** Long trestle with a bench, a hearth at the end of it. */
function diningHearth(S, ctx) {
  shell(S, { w: 10, d: 5.8 }); const { put, L, R, B, tier, wood } = S, tx = -0.55, tz = 0.05, tw = [2.2, 2.5, 3][tier], ty = 0.76; put(patternRug(S, { w: tw + 1.4, d: 2.5 }), tx, 0, tz); put(group(box(tw, 0.08, 1, tint(wood, 0.02), 0, 0.68, 0), ...[-1, 1].flatMap(s => [beam([s * (tw / 2 - 0.35), 0, -0.36], [s * (tw / 2 - 0.35), 0.68, 0.36], 0.09, wood), beam([s * (tw / 2 - 0.35), 0, 0.36], [s * (tw / 2 - 0.35), 0.68, -0.36], 0.09, wood)]), box(tw - 0.7, 0.07, 0.07, wood, 0, 0.32, 0)), tx, 0, tz);
  const seats = [[tx - tw * 0.16, tz - 0.86, 0], [tx + tw * 0.16, tz - 0.86, 0], [tx + tw / 2 + 0.42, tz, -HALF], [tx - tw / 2 - 0.42, tz, HALF]], xs = tw * 0.62 + 0.3; put(group(box(xs + 0.3, 0.08, 0.36, wood, 0, 0.39, 0), ...[-1, 1].map(s => box(0.08, 0.39, 0.32, wood, s * xs / 2, 0, 0)), box(xs + 0.2, 0.05, 0.34, S.b, 0, 0.46, 0)), tx, 0, tz - 0.86); for (const i of [2, 3]) put(seat(S, i), seats[i][0], 0, seats[i][1], seats[i][2]);
  setTable(S, seats, ty, 0.52); dinnerThings(S, tx, ty, tz + 0.18); for (const s of [-1, 1]) put(candle(S, 0.2), tx + s * 0.55, ty, tz + 0.22); for (const s of tier === 0 ? [0] : [-1, 1]) put(pendant(S, { y: 2.0, r: 0.27, color: S.a }), tx + s * 0.7, 2.0, tz);
  const fx = R - 1.55; if (tier === 0) put(woodStove(S), fx, 0, B + 0.52); else { put(fireplace(S), fx, 0, B); put(P.painting({ w: 1, h: 0.7, frame: wood, a: S.c, b: S.b }), fx, 1.75, B + 0.2); } put(win(S, { w: 1.7, h: 1.4, curtain: S.c, sill: P.plant({ h: 0.35, pot: S.a }) }), L + 1.8, 1, B); if (!S.lit || ctx.storm) sunPatch(S, L + 2, B + 0.9, 1.7, 2, 0.9);
  put(group(box(1.5, 0.05, 0.26, wood, 0, 0, 0.13), ...Array.from({ length: 6 }, (_, i) => coin(0.12, 0.02, i % 2 ? PAL.white : S.c, -0.6 + i * 0.24, 0.17, 0.05, 10)), ...[0, 1, 2, 3].map(i => group(at(P.mug([S.a, S.b, S.c, PAL.white][i]), -0.5 + i * 0.32, -0.16, 0.14)))), 0.55, 1.7, B); put(dresser(S, { w: 1.4 }), 0.55, 0, B + 0.27); put(jar(PAL.honey), 0.2, 0.9, B + 0.27); put(sharedBowl(S), 0.75, 0.9, B + 0.27); put(P.door({ color: tier === 2 ? PAL.white : wood }), L + 0.01, 0, -1.0, HALF); put(memoryShelf(S, { w: 1.4, room: 5 }), L + 0.01, 1.5, 0.75, HALF); put(memoryShelf(S, { w: 1, room: 2 }), R - 0.01, 1.6, -0.1, -HALF); put(armchair(S), R - 0.8, 0, 0.2, -0.9); corner(S, 'plant', L + 0.5, 1.8); corner(S, 'gear2', R - 0.85, 1.75, -0.7); corner(S, 'pet', R - 2.4, -0.95);
  if (S.kids && S.age > 20 && S.age < 45) highChair(S, tx - tw / 2 - 0.55, tz + 1.1, 1.9); if (S.phase.heat > 0.6) put(fan(S), L + 0.6, 0, B + 0.5, 0.5); festive(S, { garland: [-0.9, 2.8, 5], tree: [R - 0.65, -1.2, 1.6], floor: [[2.5, 1.9], [-2.9, 2.1]] }); sceneBits(S, [[2.5, 2], [-2.6, 2.2]]);
  return S.done({ main: [...seats[0], 'sit'], others: [...seats.slice(1).map(s => [...s, 'sit']), [R - 0.86, 0.26, -0.9, 'sit'], [1.95, 1.15, -0.9], [-1.9, -1.55, 0.5]], lights: [{ x: tx, y: 1.7, z: tz + 0.25, color: PAL.glow, intensity: 10, distance: 7 }, warm(fx, 0.7, B + 1.1, S.season === 0 || S.season === 3 ? 7 : 4, 5, 0xff9a50)],
    camera: { pos: [2, 2.75, 9.4], look: [0, 1.06, -0.5], fov: 26 }, cameras: [{ name: 'BENCH CAM', pos: [0.9, 1.45, 3.3], look: [-0.7, 0.95, -0.6], fov: 36 }, { name: 'EMBER CAM', pos: [3.9, 2.0, 3.0], look: [-0.7, 0.8, -0.3], fov: 38 }] });
}

/* Garages */
/** A wall that needs filling when nobody here owns a bicycle: a ladder on two hooks. */
const ladder_ = () => group(box(2.3, 0.05, 0.05, PAL.oak, 0, 0, 0), box(2.3, 0.05, 0.05, PAL.oak, 0, 0.36, 0), ...Array.from({ length: 7 }, (_, i) => box(0.05, 0.34, 0.04, PAL.oak, -0.96 + i * 0.32, 0.03, 0)));
function garageShell(S, ctx, o) { S.bike = (ctx.vehicles || []).some(v => v.type === 'bicycle'); return shell(S, { floor: 'plain', paper: S.style === 'loft' || S.style === 'industrial' ? S.walls('plain') : 'plain', wall: mix(ctx.wall, 0xc8b795, 0.5), floorColor: 0x9a948a, ...o }); }
const oil = (S, x, z) => { S.put(disc(0.42, 0x6f6963, 0, 0.012, 0, 9), x, 0, z); S.put(disc(0.2, 0x5f5953, 0, 0.016, 0, 7), x - 0.3, 0, z + 0.3); };
/** No car: chalk marks, boxes, a table-tennis table that became a shelf. */
function garageLife(S, x, z) { const r = S.sub(18), T = S.local(x, z, 0.12); T(group(box(2.3, 0.05, 1.3, PAL.pine, 0, 0.72, 0), box(2.32, 0.052, 0.03, PAL.white, 0, 0.721, 0), box(0.02, 0.15, 1.36, PAL.fog, 0, 0.77, 0), ...legs(2.1, 1.1, 0.72, 0.06, PAL.char))); T(cardboard(r, 0.45), -0.75, 0.77, -0.25, 0.2); T(heap(S, 2) || cardboard(r, 0.4), 0.7, 0.77, -0.2, 0.3); T(group(coin(0.09, 0.02, PAL.coral, 0, 0.09, 0, 10), box(0.03, 0.1, 0.02, wood_)), 0.35, 0.78, 0.35, 0.6); T(cardboard(r, 0.55), -0.6, 0, 0.1, 0.1); T(cardboard(r, 0.5), 0.35, 0, -0.1, -0.2); }
const wood_ = 0xa06f45;
const washing = (S, x, z) => { if (/wash_car|clean_garage/.test(S.scene)) { S.put(group(cyl(0.17, 0.14, 0.28, PAL.sky, 0, 0, 0, 9), ...[0, 1, 2, 3].map(i => ball(0.08, PAL.white, cos(i * 1.6) * 0.08, 0.29, sin(i * 1.6) * 0.08, 0)), box(0.2, 0.1, 0.13, PAL.butter, 0.33, 0, 0.1)), x, 0, z); S.put(disc(0.7, 0x86a4ac, 0, 0.014, 0, 11), x - 0.5, 0, z + 0.2); } };
const band = (S, x, z) => S.put(group(box(0.6, 0.55, 0.32, PAL.ink), box(0.52, 0.36, 0.02, PAL.char, 0, 0.04, 0.16), box(0.5, 0.06, 0.02, PAL.fog, 0, 0.45, 0.16), at(guitar(S.a), 0.5, 0, 0.1)), x, 0, z, -0.3);
const pegboard = (S, w, x) => { const r = S.sub(19), n = Math.floor(w / 0.24); S.put(group(box(w, 1.05, 0.04, 0xcaa271), ...Array.from({ length: n }, (_, i) => { const k = (r() * 5) | 0, u = -w / 2 + (i + 0.5) * w / n; return k === 0 ? group(box(0.03, 0.4, 0.03, PAL.walnut, u, 0.4, 0.03), box(0.16, 0.08, 0.06, PAL.steel, u, 0.77, 0.03)) : k === 1 ? group(box(0.04, 0.42, 0.02, PAL.steel, u, 0.35, 0.03), coin(0.05, 0.02, PAL.steel, u, 0.8, 0.03, 6)) : k === 2 ? group(tri(0.13, 0.5, 0.015, PAL.fog, u, 0.27, 0.03), box(0.13, 0.12, 0.03, PAL.coral, u, 0.19, 0.03)) : k === 3 ? coin(0.1, 0.04, PAL.butter, u, 0.6, 0.03, 9) : box(0.12, 0.32, 0.04, S.b, u, 0.4, 0.03); }), box(w, 0.03, 0.16, S.wood, 0, 0.0, 0.09)), x, 1.35, S.B + 0.03); };
/** Open door behind the car, the workbench along the side. */
function garageDoor(S, ctx) {
  garageShell(S, ctx, { w: 9.6, d: 5.8 }); const { put, L, R, B, tier } = S, wood = S.wood, r = S.sub(16), cx = 1.95, v = vehicle(S); oil(S, cx - 0.2, 0.8);
  const sky = ctx.skyColor, gr = S.snow > 0.2 ? PAL.snow : PAL.grass; put(group(box(3.2, 2.35, 0.05, PAL.white, 0, 0, 0.01), box(3, 2.25, 0.05, sky, 0, 0, 0.02, { glow: S.night ? 0.25 : 0.55 }), box(3, 0.55, 0.052, tint(gr, -0.04), 0, 0, 0.022), tri(1.5, 0.55, 0.053, 0x9c968c, 0, 0, 0.024), box(0.75, 0.6, 0.054, PAL.cream, -0.85, 0.5, 0.024), tri(0.95, 0.35, 0.055, PAL.brick, -0.85, 1.1, 0.025), coin(0.3, 0.054, PAL.moss, 0.95, 0.95, 0.026, 8), ...[0, 1, 2].map(i => box(3.05, 0.13, 0.1, tint(PAL.white, -0.03 * i), 0, 2.24 + i * 0.14, 0.09 + i * 0.05))), cx, 0, B); if (!S.lit) sunPatch(S, cx - 0.3, B + 0.8, 2.6, 1.6, 0.3);
  if (v) put(v.model, cx, 0, 0.05, v.two ? 0.3 : -HALF + 0.22); else garageLife(S, cx, 0); washing(S, cx - 1.55, 1.7);
  put(group(box(2.5, 0.09, 0.72, wood, 0, 0.85, 0), ...legs(2.4, 0.62, 0.85, 0.1, tint(wood, -0.06)), box(2.3, 0.05, 0.58, tint(wood, -0.04), 0, 0.28, 0), box(0.45, 0.3, 0.4, PAL.coral, 0.3, 0.33, 0), at(cardboard(r, 0.42), -0.75, 0.33, 0), cyl(0.14, 0.14, 0.32, S.b, 0.85, 0.33, 0, 9), box(0.22, 0.14, 0.24, PAL.steel, -1.05, 0.94, 0.2)), -1.75, 0, B + 0.4); pegboard(S, 2.4, -1.75); put(deskLamp(S, PAL.mustard), -2.6, 0.94, B + 0.3); put(box(0.4, 0.16, 0.24, S.a), -1.35, 0.94, B + 0.35, 0.2);
  put(group(...[-0.75, 0.75].flatMap(x => [-0.2, 0.2].map(z => box(0.05, 2, 0.05, PAL.steel, x, 0, z))), ...[0.35, 1.05, 1.75].map(y => box(1.56, 0.04, 0.46, PAL.steel, 0, y, 0)), ...[0, 1, 2, 3].map(i => at(cardboard(r, 0.42), -0.4 + (i % 2) * 0.7, 0.39 + ((i / 2) | 0) * 0.7, 0, range(r, -0.15, 0.15))), at(toyBall(PAL.coral, 0.13), 0.3, 1.79, 0), at(basket(S, 0.17), -0.4, 1.79, 0)), L + 0.32, 0, -0.35, HALF); if (S.bike) put(group(bicycle(S.a, 0.34)), L + 0.45, 0, 1.35, HALF + 0.2);
  put(group(...[0, 1].map(i => group(cyl(0.34, 0.34, 0.2, PAL.ink, 0, i * 0.21, 0, 12), cyl(0.18, 0.18, 0.205, PAL.steel, 0, i * 0.21, 0, 9)))), R - 0.5, 0, 1.65); corner(S, 'gear', -3.0, 1.95, 0.4); festive(S, { garland: [-1.75, 2.75, 2.6] }); if (/garage_band/.test(S.scene)) band(S, -2.2, 1.35);
  return S.done({ main: [-1.65, B + 1.2, 0.35], others: [[-0.6, B + 1.7, -0.7], [-0.9, 0.55, -0.4], [-2.6, 0.15, 0.7], [-0.45, 1.75, -0.4]], lights: [{ x: -1.7, y: 2.4, z: B + 1.1, color: 0xffe2b8, intensity: 9, distance: 7 }, warm(1.6, 2.4, 0.8, 5, 6)],
    camera: { pos: [-1.4, 2.8, 9.4], look: [0, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'SPANNER CAM', pos: [-0.4, 1.7, 2.5], look: [-1.8, 1.0, -1.7], fov: 36 }, { name: 'LICENCE PLATE CAM', lens: 'cctv', pos: [3.9, 1.9, 3.6], look: [-1.2, 0.9, -1.1], fov: 36 }] });
}
/** Carport: posts, open sides, tools in a chest. */
function garageCarport(S, ctx) {
  garageShell(S, ctx, { w: 9.4, d: 5.8, paper: S.walls('boards') }); const { put, L, R, B, tier } = S, wood = S.wood, r = S.sub(16), cx = -2.25, v = vehicle(S); oil(S, cx + 0.2, 1);
  for (let i = 0; i < 5; i++) put(box(9.4, 0.14, 0.12, tint(wood, -0.05)), 0, 2.9, B + 0.5 + i * 1.1); for (const x of [-0.2]) put(box(0.16, 2.9, 0.16, wood), x, 0, B + 0.12); if (v) put(v.model, cx, 0, 0.0, v.two ? 0.2 : -HALF + 0.12); else garageLife(S, cx, 0); washing(S, -0.75, 1.9);
  put(win(S, { w: 1.5, h: 0.75 }), cx, 1.85, B); const bx = 2.2; put(group(box(1.9, 0.08, 1.0, wood, 0, 0.82, 0), box(1.7, 0.7, 0.8, tint(wood, -0.06), 0, 0.1, 0), ...[0, 1, 2].flatMap(j => [-0.42, 0.42].map(x => group(box(0.76, 0.19, 0.02, tint(wood, 0.03), x, 0.14 + j * 0.22, 0.4), box(0.2, 0.025, 0.03, PAL.steel, x, 0.24 + j * 0.22, 0.42)))), box(0.24, 0.16, 0.2, PAL.steel, -0.75, 0.9, 0.35)), bx, 0, B + 0.65); pegboard(S, 2.6, bx); put(group(box(0.5, 0.06, 0.34, PAL.oak), box(0.05, 0.3, 0.3, PAL.oak, -0.2, 0.06, 0), box(0.05, 0.3, 0.3, PAL.oak, 0.2, 0.06, 0), box(0.5, 0.05, 0.34, PAL.oak, 0, 0.36, 0)), bx + 0.3, 0.9, B + 0.7, 0.2); put(deskLamp(S, PAL.mustard), bx - 0.35, 0.9, B + 0.35);
  if (tier) put(group(box(0.85, 1.1, 0.42, PAL.coral), ...[0, 1, 2, 3].map(i => group(box(0.78, 0.2, 0.02, tint(PAL.coral, 0.05), 0, 0.12 + i * 0.23, 0.21), box(0.4, 0.03, 0.03, PAL.steel, 0, 0.24 + i * 0.23, 0.23)))), R - 0.3, 0, -0.35, -HALF); put(group(box(1.8, 0.05, 0.4, wood, 0, 0, 0.2), at(cardboard(r, 0.42), -0.55, 0.05, 0.2), at(cardboard(r, 0.36), 0.1, 0.05, 0.2, 0.2), at(basket(S, 0.17), 0.6, 0.05, 0.2)), R - 0.01, 1.75, -0.2, -HALF); if (S.bike) put(bicycle(S.a, 0.34), 3.55, 0, 1.3, HALF - 0.25); put(group(...[0, 1, 2, 3, 4, 5, 6].map(i => rot(cyl(0.08, 0.08, 0.5, i % 2 ? PAL.bark : 0xa07850, ((i % 4) - 1.5) * 0.17 + (i > 3 ? 0.08 : 0), 0.08 + (i > 3 ? 0.15 : 0), -0.25, 7), HALF))), -0.75, 0, B + 0.75); put(P.door({ color: PAL.white }), 0.45, 0, B);
  corner(S, 'gear', 1.9, 1.75, 0.3); festive(S, { garland: [bx, 2.72, 2.6] }); if (/garage_band/.test(S.scene)) band(S, 0.6, 1.95);
  return S.done({ main: [bx - 0.55, B + 1.6, 0.3], others: [[bx + 0.6, -0.95, -0.4], [0.4, 0.3, -0.6], [-0.55, -1.0, 0.7], [1.0, 1.0, -0.2]], lights: [{ x: bx, y: 2.45, z: B + 1.2, color: 0xffe2b8, intensity: 9, distance: 7 }, warm(-2, 2.4, 0.8, 5, 6)],
    camera: { pos: [1.8, 2.8, 9.2], look: [0, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'SAWDUST CAM', pos: [3.5, 1.7, 2.3], look: [1.2, 1, -1.4], fov: 36 }, { name: 'HEADLIGHT CAM', lens: 'round', pos: [-0.5, 1.3, 4], look: [1.3, 1, -1.1], fov: 32 }] });
}

/* Attics */
function atticShell(S, ctx, { w = 8.6, d = 5.2, h = 3.5 } = {}) {
  const { rng, tier, raw } = S, plank = mix(0x9a6d47, ctx.wall, tier === 0 ? 0.05 : 0.18), B = -d / 2; Object.assign(S, { w, d, L: -w / 2, R: w / 2, B, wall: plank, floor: 0x8a6243 }); raw(box(w + 0.6, 0.3, d + 0.2, 0x5f4330, 0, -0.32, 0)); for (let i = 0; i < 18; i++) raw(box(w / 18 - 0.02, 0.04, d, tint(0x94704f, range(rng, -0.04, 0.03)), -w / 2 + (i + 0.5) * w / 18, -0.04, 0));
  for (let i = 0; i < 17; i++) { const y = i * 0.21, k = w * (1 - (y + 0.2) / (h + 0.12)) + 0.1; if (k > 0.3) raw(box(k, 0.2, 0.1, tint(plank, range(rng, -0.03, 0.03)), 0, y, B - 0.05)); }
  const slope = Math.atan2(h, w / 2), len = Math.hypot(h, w / 2) + 0.2; for (const s of [-1, 1]) raw(at(group(rot(box(0.08, len, d, tint(plank, s > 0 ? -0.09 : -0.05), 0, 0, 0), 0, 0, s * (HALF - slope))), s * (w / 2 + 0.05), 0, 0)); for (let i = 0; i < 4; i++) { const z = B + 0.12 + i * 1.62; for (const s of [-1, 1]) raw(beam([s * (w / 2 - 0.05), 0, z], [0, h - 0.04, z], 0.15, PAL.bark)); raw(box(w * 0.36, 0.13, 0.13, PAL.bark, 0, h * 0.68, z)); } raw(box(0.16, 0.2, d, PAL.bark, 0, h - 0.2, 0));
}
/** Somebody paints up here: easel, canvases, jars. main stands behind the easel at (x, z), which faces ry. */
function paintCorner(S, x, z, ry) { if (S.hob !== 1 && !/paint/.test(S.scene)) return false; const T = S.local(x, z, ry); T(easel(S)); T(group(cyl(0.18, 0.18, 0.04, S.wood, 0, 0.55, 0, 9), ...[0, 2.1, 4.2].map(a => beam([0, 0.55, 0], [cos(a) * 0.18, 0, sin(a) * 0.18], 0.03, S.wood)), ...[0, 1, 2].map(i => cyl(0.035, 0.035, 0.09, [S.a, S.b, PAL.mustard][i], cos(i * 2) * 0.1, 0.59, sin(i * 2) * 0.1, 6))), 0.7, 0, 0.1); return true; }
const oldThings = (S, spots) => { const r = S.sub(20); for (const [i, [x, z, s]] of spots.entries()) { S.put(cardboard(r, s), x, 0, z, range(r, -0.25, 0.25)); if (i % 2 === 0) S.put(cardboard(r, s * 0.75), x + (x < 0 ? 0.06 : -0.06), s * 0.75, z, range(r, -0.4, 0.4)); } };
/** Half a studio: big window in the gable, a day bed, records. */
function atticStudio(S, ctx) {
  atticShell(S, ctx, { w: 9, h: 3.7 }); const { put, B, tier, wood } = S, r = S.sub(16); put(win(S, { w: 1.9, h: 1.55, kind: 'steel' }), 0.1, 0.95, B); if (!S.lit || ctx.storm) sunPatch(S, 0.3, B + 1, 2, 2.2, 0.6); put(patternRug(S, { w: 2.8, d: 1.9 }), 0.1, 0, 0.45);
  put(group(box(1.9, 0.3, 0.85, wood), box(1.85, 0.16, 0.82, S.b, 0, 0.3, 0), at(cushion(S.a, 0.38), -0.65, 0.46, -0.2, 0.2), at(cushion(S.c, 0.36), 0.1, 0.46, -0.24)), -2.0, 0, B + 0.75, 0.35); put(P.lamp({ h: 1.25, on: S.lit, shade: PAL.butter }), -1.05, 0, B + 0.4); put(at(mementos(S, { w: 1.4, room: 0, gap: 0.3 }), 0, 0, 0), 2.0, 0.46, B + 0.55); put(group(box(1.6, 0.42, 0.45, tint(wood, -0.04)), box(1.65, 0.04, 0.5, wood, 0, 0.42, 0), ...[0, 1, 2].map(i => box(0.48, 0.32, 0.02, [S.a, S.b, S.c][i], (i - 1) * 0.52, 0.05, 0.23))), 2.0, 0, B + 0.55);
  if (!paintCorner(S, 0.95, 0.95, PI + 0.5)) put(group(cyl(0.2, 0.13, 0.5, S.c, 0, 0.95, 0, 9), cyl(0.12, 0.2, 0.3, S.c, 0, 0.68, 0, 9), ball(0.05, wood, 0, 1.5, 0, 0), cyl(0.03, 0.03, 0.7, wood, 0, 0, 0, 6), ...[0, 2.1, 4.2].map(a => beam([0, 0.14, 0], [cos(a) * 0.26, 0, sin(a) * 0.26], 0.04, wood))), 2.45, 0, -0.75); for (let i = 0; i < 4; i++) put(rot(box(0.7 - i * 0.08, 0.85 - i * 0.1, 0.03, [S.a, PAL.cream, S.c, S.b][i]), -0.14), 1.2 + i * 0.02, 0, B + 0.2 + i * 0.09); put(recordPlayer(S), -2.95, 0, 0.45, HALF - 0.15);
  oldThings(S, [[3.3, -0.4, 0.55], [2.95, 0.45, 0.45], [-3.4, -1.15, 0.45]]); put(fairyLights(S, 3, 10, 0.3, 1), 0, 2.5, B + 1.8); put(P.bookStack(r, 6), -1.0, 0, -0.75); put(pouf(S), -1.2, 0, 1.6); corner(S, 'papers', 0.4, 1.95, 0.3); festive(S, { garland: [0.1, 2.75, 1.7] });
  return S.done({ main: [0.0, 0.05, 0.35], others: [[-1.75, B + 0.9, 0.35, 'sit'], [-1.15, 0.4, 0.7], [1.6, -0.3, -0.7], [0.2, -1.1, 0.1]], lights: [{ x: -1.05, y: 1.5, z: B + 0.9, color: PAL.glow, intensity: 8, distance: 6, always: true }, { ...warm(1, 2, 0.6, 4, 6, S.night ? 0x9db8ff : 0xffd08a), always: true }],
    camera: { pos: [1.7, 2.4, 8.8], look: [0, 1.4, -0.6], fov: 26 }, cameras: [{ name: 'SKYLIGHT CAM', pos: [1.5, 2.1, 3.4], look: [-0.5, 0.8, -0.8], fov: 36 }, { name: 'DUST CAM', pos: [-1.9, 1.4, 3.7], look: [0.5, 0.95, -0.7], fov: 36 }] });
}
/** Archive of a family: shelves of boxes, a suitcase mountain, a dress rail, a big old mirror. */
function atticArchive(S, ctx) {
  atticShell(S, ctx, { w: 9, h: 3.4 }); const { put, raw, B, wood } = S, r = S.sub(16); raw(coin(0.5, 0.06, PAL.white, 1.05, 1.75, B, 6), coin(0.42, 0.08, ctx.skyColor, 1.05, 1.75, B, 6, { glow: S.night ? 0.5 : 0.95 }), box(0.05, 0.86, 0.1, PAL.white, 1.05, 1.32, B + 0.02)); if (!S.lit || ctx.storm) sunPatch(S, 1.1, B + 1.1, 0.9, 1.5, 0.4); put(ringRug(1.1, mix(S.b, 0x9a8a74, 0.35), mix(S.c, 0x9a8a74, 0.35)), 0, 0, 0.35);
  put(group(...[-1, 1].map(x => box(0.07, 1.5, 0.42, PAL.bark, x * 0.95, 0, 0)), ...[0.12, 0.62, 1.12].map(y => box(1.9, 0.05, 0.42, wood, 0, y, 0)), ...Array.from({ length: 5 }, (_, i) => at(cardboard(r, 0.38), -0.62 + (i % 3) * 0.6, 0.17 + ((i / 3) | 0) * 0.5, 0, range(r, -0.1, 0.1))), at(mementos(S, { w: 1.7, room: 0, gap: 0.3 }), 0, 1.17, 0)), -0.7, 0, B + 0.32);
  const T = S.local(2.35, -0.95, -0.5); [[0.95, 0.3, 0.55, PAL.rust], [0.8, 0.26, 0.5, PAL.teal], [0.62, 0.22, 0.42, PAL.mustard]].forEach(([w, h, d, c], i) => T(group(box(w, h, d, c), box(0.06, h + 0.01, d + 0.01, tint(c, -0.1), -w * 0.28, 0, 0), box(0.06, h + 0.01, d + 0.01, tint(c, -0.1), w * 0.28, 0, 0), box(0.18, 0.04, 0.03, PAL.ink, 0, h * 0.5, d / 2 + 0.02)), 0, [0, 0.3, 0.56][i], 0, (i - 1) * 0.15));
  put(group(roll(0.02, 1.3, PAL.steel, 0, 1.4, 0, 6), ...[-0.62, 0.62].map(x => box(0.03, 1.4, 0.03, PAL.steel, x, 0, 0)), ...[-0.62, 0.62].map(x => box(0.05, 0.04, 0.5, PAL.steel, x, 0, 0)), ...Array.from({ length: 6 }, (_, i) => { const h = range(r, 0.65, 0.95); return box(0.06, h, 0.36, [S.a, PAL.cream, S.b, PAL.wine, S.c, PAL.navy][i], -0.45 + i * 0.18, 1.38 - h, 0); })), -2.55, 0, -0.95, 0.5); put(rot(group(box(0.75, 1.55, 0.05, PAL.mustard), box(0.62, 1.42, 0.06, 0xb8cccb, 0, 0.065, 0)), -0.08), 1.95, 0, B + 0.35, -0.1);
  put(group(box(1, 0.45, 0.55, PAL.pine), box(1.02, 0.05, 0.57, PAL.honey, 0, 0.4, 0), box(0.12, 0.12, 0.03, PAL.honey, 0, 0.28, 0.28), at(photo(r, { n: 3 }), -0.2, 0.46, 0), at(P.bookStack(r, 3), 0.25, 0.46, 0)), 1.1, 0, -0.55, -0.25); put(photo(r, { n: 2 }), -0.15, 0.05, 0.85).rotation.x = -HALF; put(papers(r, 5), 0.4, 0.05, 0.6); put(teddy(), 0.85, 0, 0.45, -0.6); put(S.sub(2)() < 0.5 ? crib(S, 0xb99a6b) : guitar(PAL.rust), S.sub(2)() < 0.5 ? 3.0 : 2.9, 0, 0.55, -0.35, 0.75);
  oldThings(S, [[-3.35, 0.35, 0.5], [-2.7, 0.85, 0.42]]); paintCorner(S, 0.85, 1.6, PI + 0.5); put(group(beam([0, 0.6, 0], [0, 0, 0], 0.012, PAL.char), ball(0.07, PAL.glow, 0, -0.08, 0, 1, { glow: 1.3 })), -0.2, 2.0, 0.1); festive(S, { garland: [-0.7, 2.35, 2.2] });
  return S.done({ main: [-0.35, -0.35, 0.3], others: [[0.35, -1.15, -0.2], [-1.4, 0.55, 0.8], [1.5, 0.35, -0.8], [0.35, 1.35, -0.3]], lights: [{ x: -0.2, y: 1.85, z: 0.3, color: PAL.glow, intensity: 8, distance: 6, always: true }, { ...warm(1.2, 1.9, 0.2, 3, 6, S.night ? 0x9db8ff : 0xffd08a), always: true }],
    camera: { pos: [1.4, 2.4, 8.7], look: [0, 1.3, -0.6], fov: 26 }, cameras: [{ name: 'SUITCASE CAM', pos: [1.9, 1.5, 3.4], look: [-0.4, 0.85, -0.7], fov: 34 }, { name: 'COBWEB CAM', pos: [-1.6, 2.0, 4.2], look: [0.3, 0.8, -0.7], fov: 34 }] });
}

/* A friend's home, always the same friend's */
const friendly = ctx => { const r = makeRng(ctx.seed ?? 1, 219000), S = stage(ctx, { styleSeed: 218000, tier: r() < 0.25 ? 0 : r() < 0.7 ? 1 : 2, home: true, foreign: true }); S.soul = pick(r, ['plants', 'music', 'games', 'art']); S.pick = (r() * 3) | 0; return S; };
/** What the friend lives for, on whichever two walls are free. */
function soulWall(S, x, z, ry = -HALF) {
  const T = S.local(x, z, ry), r = S.sub(21), k = S.soul; if (k === 'music') { T(piano(S), 0, 0, 0.34); T(guitar(PAL.honey), 1.15, 0, 0.3); for (let i = 0; i < 4; i++) T(group(coin(0.17, 0.02, PAL.ink, 0, 0, 0, 14), coin(0.06, 0.03, [S.a, S.b, S.c, PAL.coral][i], 0, 0, 0, 8)), -0.65 + i * 0.44, 1.8 + (i % 2) * 0.35, 0.02); }
  if (k === 'plants') { T(group(...[0, 0.5].map((y, i) => box(1.9 - i * 0.3, 0.05, 0.6 - i * 0.28, S.wood, 0, 0.4 + y, -0.02 - i * 0.1)), ...[-0.85, 0.85].map(u => box(0.06, 0.4, 0.5, S.wood, u, 0, 0)), ...[-0.7, 0.7].map(u => box(0.05, 0.5, 0.05, S.wood, u, 0.45, -0.15))), 0, 0, 0.36); for (let i = 0; i < 7; i++) T(P.plant({ h: range(r, 0.45, 0.95), pot: pick(r, [S.a, S.b, S.c, PAL.clay]), leaf: pick(r, [PAL.leaf, PAL.sage, PAL.moss, PAL.pine]) }), i < 4 ? -0.7 + i * 0.47 : -0.5 + (i - 4) * 0.5, i < 4 ? 0.45 : 0.95, i < 4 ? 0.5 : 0.24); T(P.plant({ h: 1.8, pot: S.a }), 1.3, 0, 0.4); }
  if (k === 'games') { T(dresser(S, { w: 1.6, h: 0.55, rows: 1 }), 0, 0, 0.3); T(P.tv({ w: 1.25 }), 0, 0.62, 0.2); for (const s of [-1, 1]) T(poster(r, 20), s * 1.2, 1.35, 0.01); T(poster(r, 20), 0, 1.75, 0.01); T(group(...[0, 1, 2, 3].map(i => box(0.34 - i * 0.03, 0.07, 0.3, [S.a, S.b, S.c, PAL.mustard][i], 0, i * 0.07, 0))), 0.65, 0.6, 0.32); }
  if (k === 'art') { T(gallery(S, { n: 6, w: 2, h: 1.1 }), 0, 1.25, 0.01); for (let i = 0; i < 4; i++) T(rot(box(0.75 - i * 0.08, 0.85 - i * 0.12, 0.04, [S.a, PAL.cream, S.c, S.b][i]), -0.15), -0.3 + i * 0.1, 0, 0.16 + i * 0.12); T(easel(S), 0.95, 0, 0.75, 0.3); }
}
const friendTable = (S, x, z) => { if (!serve(S, x - 0.3, 0.42, z + 0.05)) { S.put(P.mug(S.a), x - 0.2, 0.42, z + 0.08); steam(S, x - 0.2, 0.54, z + 0.08, { n: 2, r: 0.03, h: 0.25 }); } if (S.diners > 1) serve(S, x + 0.28, 0.42, z - 0.08, -HALF, { drink: false }); S.put(group(cyl(0.16, 0.12, 0.06, PAL.cream, 0, 0, 0, 9), ...[0, 1, 2, 3].map(i => ball(0.05, PAL.mustard, cos(i * 1.6) * 0.07, 0.08, sin(i * 1.6) * 0.07, 0))), x, 0.42, z - 0.12); };
/** Kitchen and couch in one room. */
function friendOpen(S, ctx) {
  shell(S, { w: 9.4, d: 5.5 }); const { put, L, R, B, wood } = S, sx = 1.2, sz = -0.35, K = S.fam('kit') === 'flat' ? 'flat' : 'panel', col = S.b; put(P.rug({ w: 3, d: 2.1, color: S.a, edge: S.c }), 1.1, 0, 0.5); put(couch(S, { w: 2.1 }), sx, 0, sz, -0.1); put(roundTable(0.5, wood, 0.42), 1.0, 0, 0.85); friendTable(S, 1.0, 0.85);
  put(counter(S, 1.7, { color: col, top: S.wood, front: K }), L + 1.0, 0, B + 0.32); put(uppers(S, 1.7, col, true, K), L + 1.0, 1.55, B); put(stove(S), L + 2.2, 0, B + 0.32); put(kettle(S.a), L + 2.1, 0.96, B + 0.3); put(fridge(S), L + 3.0, 0, B + 0.36); put(fruitBowl(S.sub(22)), L + 0.75, 0.96, B + 0.3); const [ix, iz] = [-2.35, 0.15]; put(group(box(1.6, 0.86, 0.6, tint(col, -0.03)), box(1.8, 0.06, 0.8, wood, 0, 0.86, 0)), ix, 0, iz); put(group(P.mug(S.c), at(bottle(PAL.wine), 0.3, 0, 0)), ix - 0.2, 0.92, iz); for (const s of [-0.45, 0.45]) put(stool(S), ix + s, 0, iz + 0.72);
  put(win(S, { w: 2, h: 1.45, curtain: S.c }), 1.35, 1.0, B); if (!S.lit || ctx.storm) sunPatch(S, 1.5, B + 0.95, 1.9, 1.9, 0.8); soulWall(S, R, -0.35); put(P.lamp({ on: S.lit, shade: S.c }), -0.2, 0, B + 0.95); put(books(S, { w: 0.8, h: 2, rows: 5 }), R - 0.55, 0, B + 0.2); put(pendant(S, { y: 2.1 }), ix, 2.1, iz); put(gallery(S, { n: 4, w: 1.4, h: 0.9 }), L + 0.01, 1.4, 0.0, HALF); put(shoes(S.a), L + 0.4, 0, 1.5, 0.4); festive(S, { garland: [1.35, 2.75, 3], floor: [[2.6, 1.7], [-3.5, 1.9]] }); put(fairyLights(S, 4, 12, 0.3, 1), 2.2, 2.85, B + 0.06);
  return S.done({ main: [sx - 0.4, sz + 0.14, -0.05, 'sit'], others: [[sx + 0.42, sz + 0.08, -0.2, 'sit'], [-0.45, 0.35, 0.5], [2.75, 1.0, -1.0], [-0.95, -0.7, 0.4], [-0.9, 1.4, 0.6]], lights: [{ x: 0, y: 1.6, z: B + 1.3, color: PAL.glow, intensity: 8, distance: 6 }, warm(ix, 1.8, iz + 0.3, 7, 6)],
    camera: { pos: [1.2, 2.8, 9], look: [0, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'SNACK BOWL CAM', pos: [2.2, 1.2, 3.4], look: [0.8, 0.9, -0.4], fov: 38 }, { name: 'KITCHENETTE CAM', pos: [-3.3, 2.2, 3], look: [1.1, 0.7, -0.3], fov: 38 }] });
}
/** Low living: floor cushions, two armchairs, a wall of whatever they collect. */
function friendFloor(S, ctx) {
  shell(S, { w: 9, d: 5.5 }); const { put, L, R, B, wood } = S; put(patternRug(S, { w: 3.6, d: 2.4 }), 0.1, 0, 0.4); put(armchair(S, { color: S.b }), -0.85, 0, -0.65, 0.3); put(armchair(S, { color: S.a }), 0.95, 0, -0.65, -0.3); put(roundTable(0.5, wood, 0.42), 0.05, 0, 0.55); friendTable(S, 0.05, 0.55); put(pouf(S), 1.4, 0, 1.25); put(pouf(S, S.a), -1.45, 0, 1.35);
  S.B0 = B; soulWall(S, 0.1, B, 0); put(win(S, { w: 1.2, h: 1.45, curtain: S.c }), L + 1.05, 1.05, B); if (!S.lit || ctx.storm) sunPatch(S, L + 1.3, B + 0.95, 1.2, 1.9, 0.8); put(books(S, { w: 1.2, h: 2.2, rows: 5 }), R - 0.2, 0, -0.9, -HALF); put(P.lamp({ on: S.lit, shade: S.c }), R - 0.55, 0, 0.25); put(doorTo(S), L + 0.01, 0, -0.4, HALF); put(coats(S), L + 0.01, 1.6, 0.85, HALF); put(shoes(S.a), L + 0.35, 0, 0.7, HALF); put(shoes(S.b), L + 0.35, 0, 1.05, HALF - 0.3); put(P.plant({ h: 1.6, pot: S.a }), R - 0.55, 0, B + 0.5); put(pendant(S, { y: 2.3, r: 0.4, style: 'paper' }), 0.05, 2.3, 0.5); festive(S, { garland: [0.1, 2.8, 5], floor: [[2.8, 1.7], [-2.9, 1.8]] }); put(P.lamp({ h: 1.35, on: S.lit, shade: S.a }), -2.0, 0, -0.9);
  return S.done({ main: [-0.81, -0.55, 0.3, 'sit'], others: [[0.91, -0.55, -0.3, 'sit'], [2.05, 0.3, -0.8], [-2.1, 0.45, 0.8], [0.1, -0.75, 0], [2.4, 1.1, -0.9]], lights: [{ x: 0.05, y: 2, z: 0.8, color: PAL.glow, intensity: 9, distance: 7 }, warm(R - 0.8, 1.5, 0.5, 6, 6)],
    camera: { pos: [1.7, 2.8, 8.8], look: [0, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'BISCUIT CAM', pos: [1.6, 1.3, 3.2], look: [-0.5, 0.9, -0.4], fov: 38 }, { name: 'COAT HOOK CAM', pos: [-3.4, 2.2, 2.9], look: [0.4, 0.75, -0.4], fov: 36 }] });
}

/* Dormitories */
function dormShell(S, ctx, o) { S.wood = 0xc39a68; return shell(S, { floor: 'carpet', paper: 'plain', floorColor: mix(ctx.floor, S.b, 0.25), ...o }); }
const dormy = ctx => stage(ctx, { styleSeed: 217000, tier: 1, home: true, foreign: true });
const studentDesk = (S, x, z, ry, c, mine) => { const T = S.local(x, z, ry), r = S.sub(mine ? 23 : 24); T(group(box(1.2, 0.05, 0.6, S.wood, 0, 0.7, 0), ...[-0.57, 0.57].map(u => box(0.05, 0.7, 0.56, S.wood, u, 0, 0)))); T(laptop(S, mine), 0, 0.75, -0.08); T(deskLamp(S, c), -0.42, 0.75, -0.1); T(P.bookStack(r, mine ? 5 : 3), 0.45, 0.75, -0.08); if (mine) { T(papers(r, 4), -0.22, 0.75, 0.15); const [u, v] = loc(x, z, ry, 0.27, 0.16); if (!serve(S, u, 0.75, v, ry + PI, { drink: false })) S.put(P.mug(c), u, 0.75, v); } T(P.chair({ color: S.wood, seat: c }), 0, 0, 0.62, PI); return [...loc(x, z, ry, 0, 0.62), ry + PI, 'sit']; };
const pizzaBox = S => group(box(0.34, 0.05, 0.34, 0xc79a68), cyl(0.13, 0.13, 0.012, PAL.mustard, 0, 0.05, 0, 9), ...[0, 1, 2].map(i => cyl(0.035, 0.035, 0.12, [PAL.coral, PAL.steel, PAL.teal][i], 0.32 + i * 0.09, 0, (i % 2) * 0.1, 7)));
/** Two high beds with the desks underneath. */
function dormLofts(S, ctx) {
  dormShell(S, ctx, { w: 8.2, d: 5, h: 3.4 }); const { put, L, R, B, wood } = S, r = S.sub(16), chairs = []; put(win(S, { w: 1.7, h: 1.5, view: 'city', curtain: S.c }), 0, 1.05, B); put(radiator(1.4), 0, 0, B + 0.1); if (!S.lit || ctx.storm) sunPatch(S, 0.2, B + 0.9, 1.6, 1.8, 0.8);
  for (const s of [-1, 1]) { const x = s * (S.R - 1.12), c = s < 0 ? S.a : S.b, z = B + 0.62; put(group(...[-1, 1].flatMap(u => [-1, 1].map(v => box(0.09, 2.45, 0.09, wood, u * 1.03, 0, v * 0.5))), box(2.12, 0.12, 1.06, wood, 0, 1.72, 0), box(2, 0.15, 0.96, PAL.white, 0, 1.84, 0), box(1.3, 0.17, 0.99, c, 0.32 * -s, 1.85, 0), box(0.36, 0.12, 0.6, PAL.white, 0.76 * s, 1.99, 0), box(2.12, 0.07, 0.05, wood, 0, 2.2, 0.5), ...[0, 1, 2, 3, 4].map(i => box(0.3, 0.05, 0.06, wood, -s * 0.8, 0.3 + i * 0.32, 0.56))), x, 0, z); chairs.push(studentDesk(S, x + s * 0.2, B + 0.38, 0, c, s < 0)); for (let i = 0; i < 2; i++) put(poster(r, 20), s * (S.R - 0.01), 1.3, B + 1.7 + i * 0.75, -s * HALF); put(uppers({ ...S }, 0.9, wood, true), x - s * 0.1, 1.05, B); }
  put(ringRug(1, S.c, S.a), 0, 0, 0.55); put(beanbag(S.b), 1.65, 0, 0.55, -0.5); put(pizzaBox(S), 0.05, 0.05, 0.75, 0.3); put(group(box(0.55, 0.62, 0.5, PAL.white), box(0.44, 0.26, 0.34, PAL.char, 0, 0.62, 0), box(0.26, 0.18, 0.012, 0xf0a050, -0.05, 0.66, 0.172, { glow: 0.3 })), R - 0.4, 0, 1.6, -HALF); corner(S, 'gear', L + 0.75, 1.6, 0.5); put(shoes(PAL.coral), -1.15, 0, 1.1, 0.8); put(box(0.34, 0.42, 0.2, S.a), -1.65, 0, 0.35, 0.3); put(fairyLights(S, 6.6, 20, 0.3, 1), 0, 3.05, B + 0.05); festive(S, { garland: [0, 2.8, 2.4] });
  return S.done({ main: chairs[0], others: [[-0.45, -0.5, -0.2], chairs[1], [0.75, 0.0, -0.6], [-1.05, 0.95, 0.5], [0.7, 1.35, -0.3]], lights: [{ x: -2.4, y: 1.45, z: B + 1.0, color: PAL.glow, intensity: 5, distance: 5 }, warm(0, 2.6, 0.2, 7, 7), warm(2.6, 1.4, B + 1.0, 3, 4)],
    camera: { pos: [1.2, 2.8, 8.1], look: [0, 1.25, -0.5], fov: 28 }, cameras: [{ name: 'LADDER CAM', pos: [0.3, 1.8, 3.2], look: [-2.3, 1.0, -1.3], fov: 38 }, { name: 'NOODLE CAM', pos: [-0.5, 1.4, 3.9], look: [0.1, 1, -1], fov: 36 }] });
}
/** A single: narrow, tidy on the left, a life on the right. */
function dormSingle(S, ctx) {
  dormShell(S, ctx, { w: 7.6, d: 5 }); const { put, L, R, B, wood } = S, r = S.sub(16), bx = L + 0.75, bz = B + 1.2; put(bedFor(S, { w: 1.05, l: 2.1, blanket: S.a, second: S.c, frame: wood, kind: 'basic', messy: true }), bx, 0, bz); put(group(...[0, 1, 2, 3].map(i => at(poster(r, 20), 0, 0, 0, 0)).map((p, i) => at(p, (i % 2) * 0.62 - 0.31, ((i / 2) | 0) * 0.75, 0))), L + 0.01, 1.2, bz + 0.15, HALF); put(win(S, { w: 1.6, h: 1.45, view: 'city', curtain: S.c, sill: P.plant({ h: 0.3, pot: S.a }) }), -0.25, 1.05, B); if (!S.lit || ctx.storm) sunPatch(S, 0, B + 0.9, 1.6, 1.9, 0.8); put(radiator(1.3), -0.25, 0, B + 0.1);
  const ch = studentDesk(S, 1.75, B + 0.38, 0, S.a, true); put(group(box(1.1, 0.8, 0.03, 0xc79a68), ...Array.from({ length: 7 }, (_, i) => rot(box(0.18, 0.16, 0.012, [PAL.butter, PAL.rose, PAL.white, PAL.mint][i % 4], -0.38 + (i % 4) * 0.25, 0.1 + (i > 3 ? 0.36 : 0), 0.02), 0, 0, range(r, -0.1, 0.1)))), 1.75, 1.45, B + 0.01); put(books({ ...S, tier: 1 }, { w: 0.8, h: 2.1, rows: 5 }), R - 0.45, 0, B + 0.2); put(closetBox(S), R - 0.35, 0, -0.35, -HALF); put(doorTo(S), R - 0.01, 0, 1.0, -HALF);
  put(group(box(0.55, 0.62, 0.5, PAL.white), box(0.44, 0.26, 0.34, PAL.char, 0, 0.62, 0), box(0.26, 0.18, 0.012, 0xf0a050, -0.05, 0.66, 0.172, { glow: 0.3 }), at(box(0.28, 0.1, 0.24, S.a), 0, 0.88, 0, 0.2)), L + 0.4, 0, 0.85, HALF); put(ringRug(1.05, S.c, S.a), 0.1, 0, 0.5); put(beanbag(S.b), -0.95, 0, 0.35, 0.5); put(pizzaBox(S), 0.35, 0.05, 0.95, 0.3); corner(S, 'gear', L + 0.75, 1.75, 0.6); corner(S, 'mess', 1.7, 1.8, 0.4); put(fairyLights(S, 6, 18, 0.3, 1), 0, 2.78, B + 0.05); put(memoryShelf({ ...S, keep: S.ctx.keepsakes || [] }, { w: 0.9, room: 6 }), R - 0.01, 2.2, -0.35, -HALF); festive(S, { garland: [0, 2.7, 3] });
  return S.done({ main: ch, others: [[0.35, -0.65, 0.3], [bx, bz, 0, 'lie', 0.57], [0.55, 0.25, 0.5], [2.45, 0.35, -0.7], [-0.6, 1.4, 0.4]], lights: [{ x: 1.4, y: 1.45, z: B + 1, color: PAL.glow, intensity: 6, distance: 5 }, warm(-0.6, 2.3, 0, 6, 7)],
    camera: { pos: [-0.9, 2.7, 7.6], look: [0, 1.1, -0.5], fov: 26 }, cameras: [{ name: 'POSTER CAM', pos: [-1.6, 1.9, 2.9], look: [1.5, 0.9, -1.2], fov: 38 }, { name: 'KETTLE CAM', pos: [0.5, 1.5, 3.8], look: [0.7, 1, -1], fov: 36 }] });
}
const closetBox = S => group(box(1.0, 2.0, 0.6, S.wood), ...[-1, 1].map(k => box(0.46, 1.86, 0.02, tint(S.wood, 0.04), k * 0.245, 0.07, 0.31)), ...[-1, 1].map(k => box(0.02, 0.2, 0.03, PAL.char, k * 0.05, 0.95, 0.33)));

/* Yards */
const yardStage = ctx => { const S = stage(ctx, { home: true }); S.look = S.snow > 0.2 ? 0 : S.season === 0 ? 4 : S.season; return S; };
function yardLife(S, { gate, free = [], porch }) {
  const { put } = S, k = S.holiday, wet = S.ctx.wet ?? (S.ctx.weather === 'rain' ? 0.8 : 0), r = S.sub(25); const v = gate && (S.ctx.vehicle || Array.isArray(S.ctx.vehicles)) && vehicle(S); if (v) put(v.model, gate[0], 0, gate[1], gate[2] ?? -HALF);
  if (k === 'halloween' && porch) { put(pumpkin(0.24, true, S.lit), ...porch); put(pumpkin(0.16, true, S.lit), porch[0] + 0.4, porch[1], porch[2] + 0.15); } if (k === 'harvest' && porch) put(group(pumpkin(0.22), at(pumpkin(0.14), 0.36, 0, 0.1)), ...porch); if (k === 'xmas' && porch) put(xmasTree(S, 1.0), ...porch); if (k === 'birthday' && porch) for (let i = 0; i < 3; i++) put(balloon([S.a, S.b, PAL.butter][i], 1.5 + i * 0.2), porch[0] + i * 0.15, porch[1], porch[2]);
  if (k === 'spring') for (const [i, [x, z]] of free.entries()) put(ball(0.07, [PAL.coral, PAL.butter, PAL.sky][i % 3], 0, 0.07, 0, 1), x + 0.4, 0, z + 0.2); if (wet > 0.4 && S.snow < 0.2) for (let i = 0; i < 4; i++) put(disc(range(r, 0.3, 0.6), mix(S.grass, S.ctx.skyColor, 0.5), 0, 0.022, 0, 9), range(r, -1.5, 5), 0, range(r, 1.9, 3.3)); if (/wash_car/.test(S.scene) && gate) washing(S, gate[0] - 1.3, gate[1] + 1.2);
}
const pane = (S, w, h, bars = 1) => group(box(w + 0.18, h + 0.18, 0.06, PAL.white, 0, -0.09, 0.02), box(w, h, 0.05, S.lit ? PAL.glow : 0xa9ccd2, 0, 0, 0.04, { glow: S.lit ? 1 : 0.25 }), ...Array.from({ length: bars }, (_, i) => box(0.05, h, 0.06, PAL.white, -w / 2 + (i + 1) * w / (bars + 1), 0, 0.05)));
const yardWall = (S) => S.tier === 0 ? mix(S.ctx.wall, 0xb8a585, 0.4) : S.ctx.wall;
const facade = (S, w, h, d) => { const wall = yardWall(S), g = group(box(w, h, d, wall, 0, 0, -d / 2)), rough = S.arch.paper?.[0]; if (rough === 'logs') for (let i = 0; i < h / 0.3; i++) add(g, roll(0.12, w + 0.1, tint(S.wood, (i % 2) * 0.03), 0, 0.15 + i * 0.3, 0.02, 7)); else for (let i = 1; i < h / 0.34; i++) add(g, box(w + 0.02, 0.03, 0.02, tint(wall, -0.06), 0, i * 0.34, 0.005)); return g; };
const fence = (S, x0, x1, z) => { const { put, tier } = S, r = S.sub(26), c = tier === 0 ? 0x9a8468 : tier === 1 ? PAL.white : S.wood, hedge = S.style === 'cottage' || S.style === 'farmhouse'; if (hedge) { for (let x = x0; x < x1; x += 1.1) put(rot(box(1.12, 1.15 + r() * 0.1, 0.7, tint(S.look === 0 ? mix(PAL.moss, PAL.snow, 0.5) : S.look === 3 ? PAL.honey : PAL.moss, range(r, -0.03, 0.03))), 0, range(r, -0.03, 0.03)), x + 0.55, 0, z); return; } for (let x = x0; x < x1; x += 0.42) if (tier || r() > 0.1) put(rot(box(0.38, 1.2 + (tier === 2 ? 0.4 : 0), 0.05, tint(c, range(r, -0.02, 0.02))), 0, 0, tier ? 0 : range(r, -0.05, 0.05)), x, 0, z); put(box(x1 - x0, 0.08, 0.05, tint(c, -0.05)), (x0 + x1) / 2, 0.75, z - 0.04); };
const beds = (S, xs, z) => { const r = S.sub(27); for (const x of xs) put_(S, S.look === 0 ? ball(0.22, PAL.snow, 0, 0.1, 0, 1) : S.look < 3 && r() < 0.65 ? bloom(S, pick(r, [S.a, S.c, PAL.rose, PAL.butter])) : P.bush({ r: 0.3, leaf: S.look === 3 ? PAL.honey : S.look === 4 ? PAL.stone : PAL.moss }), x, z + range(r, -0.06, 0.06)); };
const put_ = (S, o, x, z) => S.put(o, x, 0, z);
const neighbours = S => { [[-9, PAL.butter, PAL.pine], [0.5, PAL.cream, PAL.brick], [8.5, PAL.mint, PAL.navy]].forEach(([x, w, r], i) => S.put(P.house({ w: 4.2, wall: w, roof: S.look === 0 ? PAL.snow : r, lit: S.lit && i !== 1 }), x, 0, -11 - (i % 2))); backdrop(S); };
const gardenTable = (S, x, z, y = 0) => { const { put, tier, wood } = S; put(tier === 0 ? P.table({ w: 0.95, d: 0.75, h: 0.72, color: 0xb0b8b0 }) : roundTable(0.58, wood, 0.72), x, y, z); const T = { ...S, tier: min(1, tier), b: PAL.white }; put(seat(T, 1), x - 0.88, y, z, HALF - 0.3); put(seat(T, 2), x + 0.88, y, z, -HALF + 0.3); if (!serve(S, x - 0.27, y + 0.72, z + 0.05, HALF - 0.3)) put(P.mug(S.a), x - 0.2, y + 0.72, z + 0.1); if (S.diners > 1) serve(S, x + 0.27, y + 0.72, z + 0.05, -HALF + 0.3, { drink: false }); put(group(cyl(0.07, 0.06, 0.2, 0xf3d58a)), x + 0.05, y + 0.72, z - 0.2); return [[x - 0.88, z, HALF - 0.3, 'sit', y], [x + 0.88, z, -HALF + 0.3, 'sit', y]]; };
const grill = (S, x, z) => { S.put(group(...[0, 2.1, 4.2].map(k => beam([0, 0.5, 0], [cos(k) * 0.3, 0, sin(k) * 0.3], 0.04, PAL.char)), cyl(0.36, 0.2, 0.24, S.tier === 2 ? PAL.navy : PAL.wine, 0, 0.5, 0, 10), cyl(0.35, 0.35, 0.02, PAL.char, 0, 0.74, 0, 10), ...[0, 1, 2].map(i => box(0.18, 0.04, 0.05, PAL.rust, -0.05 + i * 0.03, 0.76, -0.12 + i * 0.11))), x, 0, z); if (/barbecue/.test(S.scene) || S.look === 2 && S.ctx.weather === 'clear') steam(S, x, 0.85, z, { n: 4, r: 0.12, h: 1.3, color: PAL.fog, opacity: 0.25 }); };
const swing = (S, x, z) => { const { put, a } = S, c = S.wood; put(group(...[-1, 1].flatMap(s => [beam([s * 1.1, 0, -0.55], [s * 1.0, 2.2, 0], 0.09, c), beam([s * 1.1, 0, 0.55], [s * 1.0, 2.2, 0], 0.09, c)]), box(2.2, 0.1, 0.1, c, 0, 2.18, 0)), x, 0, z); for (const s of [-1, 1]) { const w = live(group(box(0.02, 1.7, 0.02, PAL.bark, -0.2, -1.7, 0), box(0.02, 1.7, 0.02, PAL.bark, 0.2, -1.7, 0), box(0.5, 0.04, 0.22, a, 0, -1.72, 0))); put(w, x + s * 0.5, 2.18, z); S.anim.push(t => { w.rotation.x = sin(t * 1.1 + s) * 0.1; }); } };
const sandpit = (S, x, z) => S.put(group(box(1.1, 0.18, 1.1, PAL.butter), box(0.96, 0.02, 0.96, S.look === 0 ? PAL.snow : PAL.sand, 0, 0.17, 0), cyl(0.09, 0.07, 0.14, PAL.coral, 0.1, 0.19, 0, 7), cone(0.12, 0.14, PAL.sand, -0.2, 0.19, 0.12, 6)), x, 0, z, 0.2);
const snowman = (S, x, z) => S.look === 0 && S.put(group(ball(0.42, PAL.snow, 0, 0.36, 0), ball(0.3, PAL.snow, 0, 0.92, 0), ball(0.2, PAL.snow, 0, 1.32, 0), cone(0.035, 0.2, 0xe08a3c, 0, 1.3, 0.18, 5).rotateX(HALF), box(0.04, 0.04, 0.04, PAL.ink, -0.07, 1.36, 0.17), box(0.04, 0.04, 0.04, PAL.ink, 0.07, 1.36, 0.17), cyl(0.2, 0.22, 0.09, S.a, 0, 1.1, 0, 9), cyl(0.15, 0.15, 0.2, PAL.ink, 0, 1.48, 0, 8), cyl(0.24, 0.24, 0.03, PAL.ink, 0, 1.47, 0, 8)), x, 0, z, -0.2);
const fallen = (S, x0, x1, z0, z1, n = 36) => { const r = S.sub(28), k = S.phase; if (S.look === 3 || k.autumn > 0.4) for (let i = 0; i < n; i++) S.put(slab(0.11, 0.09, pick(r, [PAL.mustard, PAL.clay, PAL.honey, PAL.brick]), 0, 0.03, 0), range(r, x0, x1), 0, range(r, z0, z1), r() * 3); if (S.look === 1 && k.blossom > 0.4) for (let i = 0; i < n / 2; i++) S.put(slab(0.07, 0.07, i % 2 ? 0xf0d0cc : 0xe9b7bd, 0, 0.03, 0), range(r, x0, x1), 0, range(r, z0, z1), r() * 3); };
const youngOnes = S => S.age < 14 || S.kids > 0 && S.age < 60;
/** The house stands across the back: porch, patio, driveway. */
function yardPatio(S, ctx) {
  const { put, tier, wood, a, c } = S; lawn(S); const hz = -3.1, h = 3.1, w = 8.4, hx = -0.6; put(facade(S, w, h, 3.2), hx, 0, hz); put(prism(w + 0.8, 1.8, 4.3, S.look === 0 ? PAL.snow : tier === 2 ? PAL.navy : PAL.brick, 0, 0, 0), hx, h, hz - 1.6); put(box(w + 0.8, 0.12, 0.12, PAL.white), hx, h - 0.06, hz + 0.5); put(box(0.6, 1.5, 0.6, PAL.brick), hx + 2.6, h + 0.6, hz - 1.6);
  put(pane(S, 1.7, 2.1, 1), hx - 0.2, 0.2, hz); put(pane(S, 1.3, 1.1), hx - 2.8, 1.1, hz); put(pane(S, 1.3, 1.1), hx + 2.5, 1.1, hz); for (const x of [-2.8, 2.5]) { put(box(1.5, 0.2, 0.26, a), hx + x, 0.82, hz + 0.15); beds2(S, hx + x, 1.02, hz + 0.17); }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) put(slab(0.86, 0.72, tint(0xc9b18a, ((i + j) % 3 - 1) * 0.03), 0, 0.012, 0), hx - 2.4 + i * 0.9, 0, hz + 0.5 + j * 0.76); const seats = gardenTable(S, hx - 1.75, hz + 1.35, 0.02); if (tier && S.look !== 0) put(group(cyl(0.03, 0.03, 2.2, PAL.white), cone(1.2, 0.42, S.a, 0, 2.0, 0, 8)), hx - 1.75, 0.02, hz + 1.35); grill(S, hx + 1.55, hz + 1.0);
  put(slab(2.7, 9, 0xa7a196, 0, 0.01, 0), 5.35, 0, -0.5); yardLife(S, { gate: [5.35, -0.9, -HALF + 0.05], free: [[2.7, 2.3], [-3, 2.2]], porch: [hx + 1.0, 0.02, hz + 0.4] }); put(group(box(0.1, 1, 0.1, wood), rot(box(0.24, 0.2, 0.42, PAL.coral, 0, 1, 0), 0, HALF)), 3.7, 0, 2.6);
  put(seasonTree(S, 4.6, true), -6.2, 0, -1.6); for (const [x, z, k] of [[7.8, -5.8, 4], [-8.8, -6, 3.8]]) put(seasonTree(S, k), x, 0, z); beds(S, [2.6, 3.1, 3.6, -5.0], hz + 0.35); if (youngOnes(S)) { swing(S, -4.6, 0.9); sandpit(S, 2.8, 1.7); put(toyBall(a, 0.17), -2.4, 0, 2.6); } else { put(group(box(2.3, 0.22, 1, wood), box(2.16, 0.02, 0.86, PAL.bark, 0, 0.215, 0), ...Array.from({ length: 10 }, (_, i) => S.look === 0 ? box(0.2, 0.04, 0.2, PAL.snow, -0.88 + (i % 5) * 0.44, 0.23, i < 5 ? -0.22 : 0.22) : ball(0.12, i % 2 ? PAL.mint : PAL.moss, -0.88 + (i % 5) * 0.44, 0.27, i < 5 ? -0.22 : 0.22, 0))), -4.6, 0, 0.8, 0.1); }
  if (S.st.pet === 1) kennel(S, 2.5, hz + 0.9); snowman(S, -3.1, 2.1); fallen(S, -6, 4, -1, 3.4); neighbours(S);
  return S.done({ indoor: false, main: [0.4, 0.55, 0.15], others: [[1.7, 0.85, -0.5], [hx + 0.7, hz + 1.75, 0.4], ...seats, [-1.4, 1.3, 0.5], [3.3, 0.6, -0.8]], lights: [{ x: hx - 0.2, y: 2.3, z: hz + 1.4, color: PAL.glow, intensity: 12, distance: 9 }, warm(1, 2.6, 1.2, 5, 8)],
    camera: { pos: [2, 3.1, 11.6], look: [0, 1.35, -1.2], fov: 26 }, cameras: [{ name: 'LETTERBOX CAM', lens: 'wide', pos: [3.9, 1.6, 4.9], look: [-0.6, 0.95, -0.9], fov: 34 }, { name: 'GUTTER CAM', pos: [-4.6, 3, 4.6], look: [0.8, 0.8, -0.8], fov: 36 }] });
}
const beds2 = (S, x, y, z) => S.put(group(...[0, 1, 2, 3, 4].map(i => ball(0.11, S.look === 0 ? PAL.snow : S.look > 2 ? PAL.moss : i % 2 ? S.c : PAL.leaf, -0.56 + i * 0.28, 0.02, 0, 0))), x, y, z);
const kennel = (S, x, z) => S.put(group(box(0.9, 0.62, 0.9, S.a), box(0.4, 0.44, 0.02, PAL.ink, 0, 0.02, 0.45), at(prism(1.1, 0.4, 1.1, PAL.brick, 0, 0, 0), 0, 0.62, 0, HALF), bowl(S.b).translateX(0.65).translateZ(0.3)), x, 0, z, 0.2);
/** The long garden: greenhouse, shed, pond, fruit trees; the house is behind the camera. */
function yardGarden(S, ctx) {
  const { put, tier, wood, a, c } = S; lawn(S); fence(S, -9, 9.4, -4.3); const G = 0xcfe8ea, gx = -4.1, gz = -2.3; for (let i = 0; i < 7; i++) put(rot(cyl(0.3, 0.32, 0.03, PAL.stone, 0, 0, 0, 7), 0, i), -2.4 + i * 0.75, 0, 2.6 - i * 0.12 + (i % 2) * 0.12);
  put(group(box(2.5, 0.35, 2.1, PAL.brick), box(2.4, 1.35, 2, G, 0, 0.35, 0, { opacity: 0.28 }), at(prism(2.1, 0.7, 2.5, G, 0, 0, 0, { opacity: 0.28 }), 0, 1.7, 0, HALF), ...[-1.22, -0.4, 0.4, 1.22].flatMap(x => [box(0.05, 1.4, 0.05, PAL.white, x, 0.35, 1.02), beam([x, 1.72, 1.04], [x, 2.4, 0], 0.05, PAL.white), beam([x, 1.72, -1.04], [x, 2.4, 0], 0.05, PAL.white)]), box(2.5, 0.05, 0.05, PAL.white, 0, 1.72, 1.03), box(2.5, 0.05, 0.05, PAL.white, 0, 2.38, 0), box(2.1, 0.04, 0.5, wood, 0, 0.75, -0.6), ...[0, 1, 2, 3, 4].map(i => at(P.plant({ h: 0.6 + (i % 3) * 0.15, pot: PAL.clay, leaf: i % 2 ? PAL.leaf : PAL.moss }), -0.85 + i * 0.42, 0.79, -0.6)), ...[0, 1, 2].map(i => ball(0.06, PAL.coral, -0.6 + i * 0.5, 1.2, -0.45, 0))), gx, 0, gz, 0.18);
  const sx = 5.4, sz = -2.7; put(group(box(2, 1.9, 1.7, S.b), ...Array.from({ length: 6 }, (_, i) => box(0.02, 1.9, 0.02, tint(S.b, -0.08), -0.9 + i * 0.36, 0, 0.855)), box(0.75, 1.55, 0.04, tint(S.b, 0.08), -0.35, 0, 0.86), box(0.45, 0.45, 0.05, S.lit ? PAL.glow : 0xa9ccd2, 0.55, 0.85, 0.85, { glow: S.lit ? 0.9 : 0.25 }), prism(2.4, 0.75, 2.1, S.look === 0 ? PAL.snow : PAL.char, 0, 1.9, 0)), sx, 0, sz, -0.2); put(group(beam([0, 0, 0.1], [0, 1.4, 0], 0.035, wood), box(0.24, 0.26, 0.03, PAL.steel, 0, 0, 0.12), beam([0.25, 0, 0.1], [0.2, 1.45, 0], 0.03, wood), box(0.3, 0.05, 0.05, PAL.steel, 0.25, 0, 0.1)), sx - 1.35, 0, sz + 0.95);
  for (const x of [0.2, 2.2]) put(group(box(1.7, 0.24, 1, wood), box(1.56, 0.02, 0.86, PAL.bark, 0, 0.235, 0), ...Array.from({ length: 8 }, (_, i) => S.look === 0 ? box(0.24, 0.05, 0.24, PAL.snow, -0.6 + (i % 4) * 0.4, 0.25, i < 4 ? -0.2 : 0.2) : S.look === 4 ? null : i < 4 ? group(cone(0.11, 0.3, PAL.leaf, -0.6 + i * 0.4, 0.25, -0.2, 5), ball(0.045, x > 1 ? PAL.coral : PAL.butter, -0.55 + i * 0.4, 0.4, -0.1, 0)) : ball(0.12, i % 2 ? PAL.mint : PAL.moss, -0.6 + (i - 4) * 0.4, 0.3, 0.2, 0))), x, 0, -2.6, 0.03);
  put(group(disc(1.05, 0xb8ab93, 0, 0.015, 0, 12), disc(0.88, S.look === 0 ? 0xcfe0e6 : PAL.water, 0, 0.03, 0, 12, { glow: 0.12 }), ...(S.look === 0 ? [] : [disc(0.16, PAL.leaf, 0.3, 0.04, 0.2, 8), disc(0.13, PAL.leaf, -0.25, 0.04, 0.35, 8), ball(0.06, PAL.rose, 0.32, 0.07, 0.2, 0), ball(0.05, PAL.clay, -0.3, 0.03, -0.25, 0)]), ...[0, 1, 2, 3, 4, 5, 6].map(i => ball(0.13, tint(PAL.stone, (i % 3 - 1) * 0.04), cos(i * 0.9) * 1.0, 0.05, sin(i * 0.9) * 1.0, 0))), 4.4, 0, 0.6); put(rot(group(box(1.5, 0.05, 0.4, wood, 0, 0.42, 0), box(1.5, 0.3, 0.05, wood, 0, 0.55, -0.2), ...legs(1.4, 0.36, 0.42, 0.07, tint(wood, -0.05))), 0), -1.55, 0, -1.55, 0.15); const bench = [[-1.9, -1.5, 0.15, 'sit'], [-1.2, -1.6, 0.15, 'sit']];
  put(seasonTree(S, 4.4, true), 7.7, 0, -0.8); put(seasonTree(S, 3.2), -6.8, 0, -0.4); put(seasonTree(S, 3.6), 1.3, 0, -5.8); beds(S, [-2.4, -1.8, -1.2, -0.6, 3.4, 3.9], -3.9); put(group(cyl(0.13, 0.15, 0.24, PAL.teal, 0, 0, 0, 8), beam([0.1, 0.05, 0], [0.32, 0.26, 0], 0.03, PAL.teal), beam([-0.12, 0.06, 0], [-0.08, 0.32, 0], 0.025, PAL.teal)), 1.25, 0, -1.7); const tx = 2.05, tz = 1.75; if (S.ctx.meal) { put(P.table({ w: 0.8, d: 0.55, h: 0.45, color: wood }), -1.15, 0, -0.75, 0.15); serve(S, -1.3, 0.46, -0.78, 0.15); }
  if (youngOnes(S)) { swing(S, -4.4, 1.0); put(toyBall(a, 0.17), 2.6, 0, 2.4); } if (S.st.pet === 1) kennel(S, 3.4, -1.7); yardLife(S, { free: [[2.4, 2.4], [-1.5, 2.9]], porch: [-0.4, 0, -0.95] }); snowman(S, 2.5, 1.5); fallen(S, -4, 8, -2, 3.4); neighbours(S);
  return S.done({ indoor: false, main: [0.45, 0.35, 0.15], others: [[1.65, 0.65, -0.5], ...bench, [-0.75, 0.8, 0.6], [2.8, -0.35, -0.6], [-2.3, 0.4, 0.8]], lights: [{ x: -3.4, y: 1.6, z: -0.8, color: PAL.glow, intensity: 6, distance: 7 }, warm(0.8, 2.6, 0.8, 7, 9)],
    camera: { pos: [2.2, 3.1, 11.8], look: [0.2, 1.25, -1.2], fov: 26 }, cameras: [{ name: 'BIRDHOUSE CAM', lens: 'round', pos: [5.2, 3, 4.6], look: [-0.6, 0.8, -0.8], fov: 36 }, { name: 'TOMATO CAM', pos: [-3.0, 1.6, 4.6], look: [1.2, 0.9, -0.8], fov: 36 }, { name: 'GNOME CAM', pos: [0.2, 0.4, 5], look: [0.7, 1.05, -1], fov: 32 }] });
}
/** Courtyard between flats: bikes, bins, washing lines, one big tree in a ring of bench. */
function yardCourt(S, ctx) {
  const { put, tier, wood, a, b, c } = S, r = S.sub(16); lawn(S, S.look === 0 ? 0xcfd8de : 0xb4a893, 46, 32, false); for (let i = 0; i < 26; i++) put(slab(range(r, 0.6, 1), range(r, 0.4, 0.7), tint(S.grass, range(r, -0.03, 0.03)), 0, 0.008, 0), range(r, -6, 6), 0, range(r, -3, 3.5));
  const block = (x, z, w, h, col, ry = 0) => { const T = S.local(x, z, ry); T(group(box(w, h, 2.4, col, 0, 0, -1.2), box(w + 0.2, 0.2, 2.6, tint(col, -0.1), 0, h, -1.2), S.look === 0 && box(w + 0.2, 0.08, 2.6, PAL.snow, 0, h + 0.2, -1.2), box(w, 0.5, 0.05, tint(col, -0.12), 0, 0, 0.01))); const q = S.sub(30 + x | 0); for (let y = 0; y < Math.floor(h / 2.4); y++) for (let i = 0; i < Math.floor(w / 1.7); i++) { const u = -w / 2 + (i + 0.5) * w / Math.floor(w / 1.7), on = S.lit && q() < 0.6; if (y === 0 && i === 1) { T(group(box(1.15, 2.1, 0.06, tint(col, -0.2)), box(0.9, 1.95, 0.08, S.b), box(0.5, 0.6, 0.09, on ? PAL.glow : 0xa9ccd2, 0, 1.1, 0, { glow: on ? 1 : 0.2 }), box(1.4, 0.1, 0.6, PAL.stone, 0, 2.2, 0.25)), u, 0, 0.02); continue; } T(group(box(0.95, 1.2, 0.05, PAL.white, 0, 0, 0.01), box(0.8, 1.05, 0.05, on ? PAL.glow : 0x9fbec6, 0, 0.07, 0.03, { glow: on ? 1 : 0.2 }), y > 0 && i % 2 === 0 && group(box(1.3, 0.08, 0.6, PAL.stone, 0, -0.25, 0.3), box(1.3, 0.6, 0.04, [a, b, c][(i + y) % 3], 0, -0.2, 0.58))), u, 0.75 + y * 2.4, 0); } };
  block(-0.4, -3.6, 8.6, 7.4, mix(ctx.wall, PAL.clay, 0.35)); block(-6.4, -1.5, 5, 7.4, mix(ctx.wall, PAL.sand, 0.4), HALF); block(6.6, -1.7, 5, 5, mix(ctx.wall, PAL.brick, 0.5), -HALF);
  const tx = 2.5, tz = -1.35; put(seasonTree(S, 4.4, true), tx, 0, tz); put(group(cyl(0.62, 0.62, 0.36, PAL.stone, 0, 0, 0, 8), cyl(1.0, 1.0, 0.07, wood, 0, 0.38, 0, 8), cyl(0.6, 0.6, 0.05, S.look === 0 ? PAL.snow : PAL.moss, 0, 0.42, 0, 8)), tx, 0, tz); const bench = [[tx - 0.55, tz + 0.62, -0.7, 'sit'], [tx + 0.3, tz + 0.78, 0.35, 'sit']], seats = gardenTable(S, -2.4, -0.7);
  for (let i = 0; i < 3; i++) put(bicycle([a, b, PAL.fog][i], 0.33), -4.6 + i * 0.12, 0, -2.6 + i * 0.6, 0.12); for (let i = 0; i < 3; i++) put(group(box(0.6, 0.95, 0.6, [PAL.pine, PAL.navy, PAL.char][i]), rot(box(0.66, 0.07, 0.68, tint([PAL.pine, PAL.navy, PAL.char][i], 0.05), 0, 0.95, 0), 0.06), ...[-0.2, 0.2].map(x => rot(cyl(0.08, 0.08, 0.05, PAL.ink, x, 0.08, -0.3, 7), 0, 0, HALF))), 4.9, 0, -2.75 + i * 0.75, -HALF);
  put(group(box(6.2, 0.012, 0.012, PAL.white)), -0.6, 3.5, -2.0); const cl = live(group()); [[-2.2, 0.55, 0.7, PAL.white], [-1.5, 0.4, 0.5, a], [-0.8, 0.35, 0.8, b], [0.1, 0.6, 0.6, c], [0.9, 0.3, 0.5, PAL.cream]].forEach(([x, w, h, k]) => cl.add(group(box(w, h, 0.025, k, 0, -h, 0)).translateX(x))); if (ctx.weather !== 'rain' && ctx.weather !== 'snow') { put(cl, -0.9, 3.5, -2.0); S.anim.push(t => cl.children.forEach((k, i) => { k.rotation.x = 0.1 * sin(t * 1.6 + i) + 0.08; })); } grill(S, -0.6, -2.35);
  for (const [i, x] of [-1.9, -0.9, 0.5, 1.2].entries()) put(group(box(0.8, 0.4, 0.42, [a, wood, b, wood][i]), at(S.look === 0 ? ball(0.2, PAL.snow, 0, 0, 0, 1) : S.look > 2 ? P.bush({ r: 0.24, leaf: PAL.moss }) : bloom(S, [PAL.rose, c, PAL.butter, a][i], 0.36), 0, 0.4, 0)), x, 0, -3.15); if (youngOnes(S)) { for (let i = 0; i < 6; i++) put(group(box(0.44, 0.012, 0.44, PAL.cream), box(0.38, 0.014, 0.38, S.grass)), 0.8 + (i % 3 === 2 ? 0.24 : 0), 0, 2.9 - i * 0.46 - 0.2); put(toyBall(a, 0.17), 3.3, 0, 1.5); }
  yardLife(S, { free: [[3, 2.4]], porch: [-1.55, 0, -2.75], gate: [4.7, 1.0, -HALF + 0.12] }); snowman(S, 3.6, 0.9); fallen(S, 0, 5, -2, 3, 26); if (S.st.pet === 1) put(group(bowl(b)), -1.4, 0, 0.9); put(fairyLights(S, 7, 18, 0.4, 1), -0.4, 3.0, -1.2);
  return S.done({ indoor: false, main: [0.1, 0.6, 0.15], others: [[1.35, 0.95, -0.5], ...seats, ...bench, [-1.25, 1.35, 0.6], [2.9, 1.15, -0.8]], lights: [{ x: -1, y: 2.8, z: -1.6, color: PAL.glow, intensity: 11, distance: 9 }, warm(1.5, 2.6, 1, 6, 9)],
    camera: { pos: [1.6, 3.1, 11.4], look: [0, 1.45, -1.2], fov: 27 }, cameras: [{ name: 'LAUNDRY LINE CAM', pos: [-3.2, 3.1, 4.6], look: [0.7, 0.8, -0.6], fov: 36 }, { name: 'INTERCOM CAM', lens: 'peephole', pos: [2.9, 1.5, 4.6], look: [-0.8, 1.0, -0.9], fov: 34 }] });
}

/* The young star's room keeps its layout whichever door the schedule uses. */
const kidPlans = [(S, n) => kidToys(kidShell(S), n), kidHouse, kidShip], teenPlans = [S => teenPosters(shell(S, { w: 9, d: 5.4 })), teenWindow, teenPallet];
const ownRoom = (ctx, list, n) => { const S = stage({ ...ctx, rng: makeRng(ctx.seed ?? 1, 215000 + hash(ctx.homeInfo?.key ?? 'home') % 2000) }, { home: true }); return list[S.layout(list.length)](S, n); };
const nurseries = plans([nurseryHills, nurseryBalloon, nurseryDuty]);
const adultRoom = plans([bedHead, bedSide, bedNiche, bedScreen], { cottage: 0, farmhouse: 0, bungalow: 1, townhouse: 2, modern: 2, loft: 3, industrial: 3, cabin: 1 });
const friendRoom = [friendBay, friendOpen, friendFloor];

export const SETS = {
  home: plans([hallStairs, hallGrand, hallFlat, hallPorch], { cottage: 0, farmhouse: 0, townhouse: 1, brick_block: 2, loft: 2, industrial: 2, bungalow: 3, cabin: 3 }),
  'home/living_room': plans([livingClassic, livingCorner, livingHearth, livingLoft, livingSnug], { bungalow: 0, modern: 1, townhouse: 2, farmhouse: 2, loft: 3, industrial: 3, cottage: 4, cabin: 4 }),
  'home/kitchen': plans([kitchenIsland, kitchenPeninsula, kitchenFarm, kitchenette, kitchenBooth], { modern: 0, townhouse: 1, farmhouse: 2, cottage: 2, cabin: 2, brick_block: 3, bungalow: 4 }),
  'home/bedroom'(ctx) { const age = ctx.state?.age ?? 35; return age < 3 ? nurseries(ctx) : age < 13 ? ownRoom(ctx, kidPlans, 1) : age < 20 ? ownRoom(ctx, teenPlans) : adultRoom(ctx); },
  'home/children_room'(ctx) { const st = ctx.state || {}, age = st.age ?? 35; return ownRoom(ctx, age >= 13 && age < 20 && !st.numChildren ? teenPlans : kidPlans, max(1, st.numChildren | 0)); },
  'home/nursery': nurseries,
  'home/bathroom': plans([bathClassic, bathClaw, bathDeep], { cottage: 1, farmhouse: 1, townhouse: 1, modern: 2, loft: 2 }),
  'home/desk': plans([deskClassic, deskWindow, deskPlanks], { modern: 2, industrial: 2, loft: 2, cottage: 1 }),
  'home/dining_room': plans([diningClassic, diningRound, diningHearth], { bungalow: 1, brick_block: 1, farmhouse: 2, cabin: 2 }),
  'home/garage': plans([garageSingle, garageDoor, garageCarport], { cabin: 2, farmhouse: 2, modern: 1 }),
  'home/attic': plans([atticTrunk, atticStudio, atticArchive], { loft: 1 }),
  'home/yard'(ctx) { const S = yardStage(ctx), list = [yardDeck, yardPatio, yardGarden, yardCourt]; let i = S.layout(4, S.flat ? {} : { cottage: 2, farmhouse: 2, townhouse: 0, modern: 1, bungalow: 1 }); if (ctx.layout == null) { if (S.flat) i = 3; else if (i === 3) i = 1; S.plan = [i, 4]; } return list[i](S, ctx); },
  friend_home(ctx) { const S = friendly(ctx), n = S.layout(3), i = ctx.layout != null ? n : S.pick; S.plan = [i, 3]; return friendRoom[i](S, ctx); },
  'dorm/room': plans([dormHalves, dormLofts, dormSingle], {}, dormy),
};
/* Outdoor helpers, also used by travel.js */
export function lawn(S, color = null, w = 46, d = 32, tufts = true) {
  S.grass = color ?? (S.snow > 0.2 ? 0xd6e4f0 : S.season === 0 ? 0x9c9f6c : S.season === 3 ? 0xa39a58 : S.season === 2 ? 0x8fa85c : PAL.grass);
  S.raw(box(w, 0.4, d, S.grass, 0, -0.4, -4));
  if (S.snow <= 0.2 && color == null && tufts) for (let i = 0; i < 40; i++) S.put(cone(0.05, 0.16, tint(S.grass, -0.06), 0, 0, 0, 3), range(S.rng, -9, 10), 0, range(S.rng, -3.5, 4.5));
}
export function seasonTree(S, h = 3.6, big = false) {
  const { rng, season } = S;
  if (season === 0) { const g = group(cyl(0.07 * h / 3, 0.15 * h / 3, h * 0.55, PAL.bark, 0, 0, 0, 6)); for (let i = 0; i < 7; i++) { const a = i * 2.4, y = h * (0.35 + i * 0.045), r = h * range(rng, 0.16, 0.27), e = [cos(a) * r, y + h * 0.24, sin(a) * r]; add(g, beam([0, y, 0], e, 0.055, PAL.bark), beam([cos(a) * r * 0.5, y + h * 0.12, sin(a) * r * 0.5], [cos(a + 0.7) * r * 0.9, y + h * 0.3, sin(a + 0.7) * r * 0.9], 0.03, PAL.bark), S.snow > 0.2 && ball(0.075, PAL.snow, e[0] * 0.7, y + h * 0.18, e[2] * 0.7, 0)); } return g; }
  const leaf = season === 3 ? pick(rng, [PAL.honey, PAL.clay, PAL.mustard, PAL.brick]) : season === 1 && rng() < 0.4 ? pick(rng, [0xe9b7bd, 0xf0d0cc]) : pick(rng, [PAL.leaf, PAL.moss, PAL.pine]);
  const t = P.tree({ h, rng, leaf }); if (big) { t.add(beam([0, h * 0.35, 0], [h * 0.18, h * 0.6, 0.1], 0.12, PAL.bark)); for (let i = 0; i < 4; i++) t.add(ball(h * 0.16, tint(leaf, range(rng, -0.05, 0.05)), cos(i * 1.6) * h * 0.24, h * 0.68, sin(i * 1.6) * h * 0.2, 1)); }
  return t;
}
export function bloom(S, c, h = 0.42) { const g = group(); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.11, k = h * range(S.rng, 0.7, 1.1), z = (i % 2) * 0.1; add(g, box(0.02, k, 0.02, PAL.leaf, x, 0, z), S.season === 3 ? null : ball(0.065, i % 3 ? c : tint(c, 0.08), x, k, z, 0), box(0.1, 0.02, 0.04, PAL.moss, x, k * 0.4, z)); } return g; }
/** Car with its nose towards +z, 1.7 wide, about 3.8 long. kind: hatch | wagon | sport | taxi | van */
export function motor(S, { color = PAL.coral, kind = 'hatch', rusty = false } = {}) {
  const lo = kind === 'sport', van = kind === 'van', long = kind === 'wagon' || van, lt = tint(color, 0.04), dk = tint(color, -0.08), glass = 0x35506a, on = S.lit;
  const y0 = lo ? 0.26 : 0.34, bh = lo ? 0.42 : 0.52, rh = van ? 0.95 : lo ? 0.42 : 0.56, cl = van ? 2.7 : long ? 2.35 : lo ? 1.35 : 1.75, cz = van ? -0.45 : long ? -0.55 : lo ? -0.4 : -0.35, top = y0 + bh;
  const g = group(box(1.68, bh, 3.7, color, 0, y0, 0), box(1.72, 0.12, 3.76, dk, 0, y0, 0), box(1.5, 0.06, 1.0, lt, 0, top - 0.02, 1.25));
  // cabin: tapered glasshouse from a 4-sided frustum
  const cab = rot(cyl(0.8, 1, rh, glass, 0, 0, 0, 4), 0, PI / 4); const cg = group(cab); cg.scale.set(1.5 / 1.414, 1, cl / 1.414); cg.position.set(0, top, cz); const roof = box(1.22, 0.07, cl * 0.8, lt, 0, top + rh - 0.02, cz); add(g, cg, roof);
  for (const x of [-1, 1]) { add(g, beam([x * 0.72, top, cz + cl / 2 - 0.03], [x * 0.58, top + rh, cz + cl * 0.4], 0.07, lt), beam([x * 0.72, top, cz - cl / 2 + 0.03], [x * 0.58, top + rh, cz - cl * 0.4], 0.09, lt), beam([x * 0.755, top, cz - 0.05], [x * 0.615, top + rh, cz - 0.05], 0.07, lt), box(0.16, 0.1, 0.1, color, x * 0.92, top + 0.06, cz + cl / 2 - 0.25), box(0.03, 0.035, 0.18, PAL.fog, x * 0.85, top - 0.13, cz + 0.2), box(0.02, bh * 0.75, 0.02, dk, x * 0.845, y0 + 0.1, cz + 0.02));
    add(g, coin(0.13, 0.05, PAL.white, x * 0.6, y0 + bh * 0.62, 1.84, 9, { glow: on ? 1.3 : 0.15 }), box(0.26, 0.15, 0.05, PAL.coral, x * 0.62, y0 + bh * 0.5, -1.85, { glow: on ? 0.9 : 0.1 }));
    for (const z of [-1.15, 1.15]) add(g, rot(cyl(0.34, 0.34, 0.22, PAL.ink, x * 0.86 + 0.11, 0.34, z, 12), 0, 0, HALF), rot(cyl(0.18, 0.18, 0.24, rusty ? PAL.rust : PAL.fog, x * 0.86 + 0.12, 0.34, z, 8), 0, 0, HALF)); }
  add(g, box(0.72, 0.14, 0.04, PAL.char, 0, y0 + bh * 0.5, 1.86), box(1.74, 0.11, 0.16, PAL.fog, 0, y0 - 0.02, 1.84), box(1.74, 0.11, 0.16, PAL.fog, 0, y0 - 0.02, -1.84), box(0.42, 0.13, 0.03, PAL.butter, 0, y0 + 0.08, 1.93), box(0.42, 0.13, 0.03, PAL.butter, 0, y0 + 0.2, -1.88));
  if (lo) add(g, box(1.5, 0.05, 0.3, dk, 0, top + 0.22, -1.7), box(0.06, 0.22, 0.1, dk, 0.5, top, -1.7), box(0.06, 0.22, 0.1, dk, -0.5, top, -1.7), box(0.16, 0.012, 1.2, PAL.cream, 0.18, top + 0.035, 1.25), box(0.16, 0.012, 1.2, PAL.cream, -0.18, top + 0.035, 1.25));
  if (kind === 'taxi') add(g, box(0.5, 0.17, 0.2, PAL.butter, 0, top + rh + 0.05, cz, { glow: on ? 1.1 : 0.3 })); if (kind === 'wagon' || van) for (const x of [-0.45, 0.45]) add(g, box(0.05, 0.06, cl * 0.75, PAL.char, x, top + rh + 0.05, cz));
  if (rusty) add(g, box(0.02, 0.24, 0.5, PAL.stone, 0.85, y0 + 0.12, 1.5), box(0.02, 0.16, 0.35, PAL.bark, 0.85, y0 + 0.05, -1.5), box(0.6, 0.02, 0.5, PAL.stone, -0.3, top + 0.03, 1.3));
  return g;
}
/** Rounded hills and clouds behind everything. */
export function backdrop(S, { z = -19, hills = true, clouds = true } = {}) {
  const land = S.snow > 0.2 ? 0xdde6ea : S.season === 0 ? 0x9c9a78 : S.season === 3 ? 0xb39a5c : PAL.moss, sky = S.ctx.skyColor;
  if (hills) [[-15, 9, 4.2], [-4, 11, 3.4], [8, 9, 5], [18, 10, 3.8]].forEach(([x, r, h], i) => { const b = ball(1, mix(tint(land, (i % 2) * 0.03), sky, S.night ? 0.45 : 0.3), 0, 0, 0, 2); b.scale.set(r, h, 4); S.put(b, x, -0.2, z - (i % 2) * 2); });
  if (clouds && !S.night) for (let i = 0; i < 4; i++) { const c = live(group(P.cloud({ s: range(S.rng, 0.9, 1.6), color: ['rain', 'snow', 'fog'].includes(S.ctx.weather) ? PAL.fog : PAL.white }))), x = -14 + i * 8.5 + range(S.rng, -2, 2); fuseGlow(c, 0.5); S.put(c, x, range(S.rng, 6.2, 8.6), z + 2); S.anim.push(t => { c.position.x = S.s * (((x + 20 + t * 0.12) % 40) - 20); }); }
}
export function basket(S, r = 0.24) { return group(cyl(r, r * 0.8, r * 1.4, PAL.sand, 0, 0, 0, 9), cyl(r * 1.05, r * 1.05, 0.05, PAL.honey, 0, r * 1.35, 0, 9)); }

/* For homeplus.js */
export { loc, rot, legs, warm, coats, shoeRow, consoleTable, sleeping, closetBox, atticShell, pane, neighbours, washer, pegboard, fence, facade, fallen, snowman, mirrorPane, paintCorner, larder, garageShell, doorTo, safe, hash, tiling };
