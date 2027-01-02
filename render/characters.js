// characters.js — the cast. Procedural low-poly people and pets, newborn to 100. See docs/CONTRACT.md.
//   spec  = specForProtagonist(..) | specForPerson(..) | specForExtra(archetype, rng)
//   actor = makeCharacter(spec) → { group, height, head, setPose, update(t,dt), setExpression, say, lookAt, dispose }
// Layout: body metres, y up, facing +z. Each joint owns one merged vertex-coloured mesh; all share one material.
import { THREE, PAL, tint, box, cyl, cone, ball, group, at, beam, prism } from './kit.js';
import { makeRng, HOBBIES } from '../life.js';
import { duvet } from './bedding.js';
import { acquireFace, releaseFace, EXPRESSIONS } from './faces.js';
import { rawFace, mixFace, parentFace, faceOf } from './looks.js';

export { EXPRESSIONS };
export const POSES = ['idle', 'walk', 'run', 'sit', 'sit_work', 'sit_eat', 'sit_read', 'sit_drive', 'lie', 'sleep', 'talk', 'wave', 'cheer', 'dance', 'hug', 'cry', 'cook', 'clean', 'carry', 'hammer', 'paint', 'guitar', 'phone', 'push_swing', 'crawl', 'sick', 'think', 'bow', 'exercise', 'chop',
  'drink', 'write', 'knit', 'garden', 'pottery', 'fish', 'swim', 'cycle', 'ski', 'skate', 'climb', 'yoga', 'piano', 'sing', 'juggle', 'photograph', 'telescope', 'bowl', 'sweep', 'umbrella', 'sit_drink', 'sit_play', 'sit_write', 'sit_guitar', 'hold_baby', 'sit_hold_baby'];
export const ARCHETYPES = ['baby', 'toddler', 'child', 'teen', 'adult', 'elder', 'doctor', 'nurse', 'teacher', 'student', 'chef', 'waiter', 'barista', 'office_worker', 'executive', 'builder', 'mechanic', 'farmer', 'shopkeeper', 'police', 'firefighter', 'judge', 'priest', 'musician', 'dj', 'artist', 'athlete', 'coach', 'lifeguard', 'scientist', 'librarian', 'pilot', 'flight_attendant', 'driver', 'mourner', 'bride', 'groom', 'clown', 'tourist', 'hiker', 'camper', 'punk', 'hippie', 'goth', 'gamer', 'jogger', 'beachgoer', 'security', 'camera_operator', 'director_man',
  'baker', 'barber', 'vet', 'dentist', 'postman', 'fisherman', 'sailor', 'skier', 'swimmer', 'cyclist', 'climber', 'dancer', 'singer', 'beekeeper', 'potter', 'knitter', 'cleaner', 'delivery_rider', 'paramedic', 'soldier', 'monk',
  'influencer', 'birdwatcher', 'astronomer', 'market_seller', 'street_performer', 'cowboy', 'surfer'];

const { sin, cos, abs, max, min, PI, asin, acos, floor } = Math;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, k) => a + (b - a) * k;
const curve = (keys, x) => { for (let i = 1; i < keys.length; i++) if (x <= keys[i][0]) { const [a, u] = keys[i - 1], [b, v] = keys[i]; return lerp(u, v, clamp((x - a) / (b - a))); } return keys[keys.length - 1][1]; };
const mixHex = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();
const hashStr = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const noise = (n, s) => { let h = Math.imul(n | 0, 374761393) + Math.imul(s | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

// ─── geometry ────────────────────────────────────────────────────────────────

const BODY_MAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const CLOTH_MAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
BODY_MAT.userData.shared = CLOTH_MAT.userData.shared = true;
const TINTED = BODY_MAT; // a mesh that already carries its colours

/** Collects tapered lofts and kit meshes, then builds a single geometry. */
class Build {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, { r, g, b: u }) { this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); this.c.push(r, g, u, r, g, u, r, g, u); }
  /** rings: [{ y, w, d, x?, z?, c? chamfer 0-0.5 }]; opts: { x,y,z, rx,ry,rz, open } */
  loft(rings, color, o = {}) {
    const R = rings[0].y <= rings[rings.length - 1].y ? rings : [...rings].reverse(), col = new THREE.Color(color);
    const M = xf(o), v = new THREE.Vector3();
    const pts = R.map(r => {
      const a = r.w / 2, b = r.d / 2, k = min(a, b) * 2 * (r.c ?? 0.26), x = r.x || 0, z = r.z || 0;
      return [[-(a - k), b], [a - k, b], [a, b - k], [a, k - b], [a - k, -b], [k - a, -b], [-a, k - b], [-a, b - k]].map(([X, Z]) => v.set(X + x, r.y, Z + z).applyMatrix4(M).toArray());
    });
    for (let j = 0; j + 1 < pts.length; j++) for (let i = 0; i < 8; i++) {
      const n = (i + 1) % 8, a = pts[j][i], b = pts[j][n], c = pts[j + 1][n], d = pts[j + 1][i];
      this.tri(a, b, c, col); this.tri(a, c, d, col);
    }
    if (!o.open) { const lo = pts[0], hi = pts[pts.length - 1]; for (let i = 1; i < 7; i++) { this.tri(lo[0], lo[i + 1], lo[i], col); this.tri(hi[0], hi[i], hi[i + 1], col); } }
    return this;
  }
  box(w, h, d, color, x = 0, y = 0, z = 0, o = {}) { return this.loft([{ y: 0, w, d, c: 0.12 }, { y: h, w, d, c: 0.12 }], color, { x, y, z, ...o }); }
  /** Absorb a kit object or tree. */
  add(obj, o = {}) {
    const wrap = new THREE.Group(); wrap.add(obj); wrap.updateMatrixWorld(true);
    const M = xf(o), m = new THREE.Matrix4(), v = new THREE.Vector3();
    wrap.traverse(k => {
      if (!k.isMesh) return;
      const g = k.geometry.index ? k.geometry.toNonIndexed() : k.geometry, a = g.attributes.position, c = k.material.color;
      m.multiplyMatrices(M, k.matrixWorld); const vc = k.material === BODY_MAT ? g.attributes.color : null;
      for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z); if (vc) this.c.push(vc.getX(i), vc.getY(i), vc.getZ(i)); else this.c.push(c.r, c.g, c.b); }
    });
    return this;
  }
  mesh(material = BODY_MAT) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; return m;
  }
}
const _e = new THREE.Euler(), _q = new THREE.Quaternion();
function xf({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 }) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new THREE.Vector3(s, s, s));
}
/** How different two colours look: 0 the same, about 1.7 black and white. */
const far = (a, b) => a == null || b == null ? 9 : Math.hypot((a >> 16 & 255) - (b >> 16 & 255), (a >> 8 & 255) - (b >> 8 & 255), (a & 255) - (b & 255)) / 255;
/** Orange to tan: paler, it is the colour of bare skin. */
const peach = hex => { const h = new THREE.Color(hex).getHSL({}); return h.h > 0.02 && h.h < 0.14 && h.s > 0.2; };
const ringAt = (R, y) => { if (y <= R[0].y) return R[0]; for (let i = 1; i < R.length; i++) if (y <= R[i].y) { const a = R[i - 1], b = R[i], k = (y - a.y) / (b.y - a.y || 1); return { y, w: lerp(a.w, b.w, k), d: lerp(a.d, b.d, k), z: lerp(a.z || 0, b.z || 0, k), c: lerp(a.c ?? 0.26, b.c ?? 0.26, k) }; } return R[R.length - 1]; };
/** A strip that hugs the front (side 1) or back (-1) of a loft between two heights. */
function panel(b, R, y0, y1, w0, w1, color, { out = 0.008, side = 1, x = 0, x1 = x } = {}) {
  const ys = [y0, ...R.map(r => r.y).filter(y => y > y0 + 0.01 && y < y1 - 0.01), y1], col = new THREE.Color(color);
  const pt = (y, s) => { const r = ringAt(R, y), k = (y - y0) / (y1 - y0), W = lerp(w0, w1, k) / 2, cx = lerp(x, x1, k); return [cx + s * W * side, y, (r.z || 0) + side * (r.d / 2 + out)]; };
  for (let i = 0; i + 1 < ys.length; i++) { const a = pt(ys[i], -1), c = pt(ys[i], 1), d = pt(ys[i + 1], 1), e = pt(ys[i + 1], -1); b.tri(a, c, d, col); b.tri(a, d, e, col); }
}

// ─── heredity ────────────────────────────────────────────────────────────────

const SKIN = [0xf8d7bd, 0xf0c29b, 0xe0ab7e, 0xc88d60, 0xa56f4a, 0x80553b, 0x634130];
const skinHex = t => { const x = clamp(t) * (SKIN.length - 1), i = min(SKIN.length - 2, floor(x)); return mixHex(SKIN[i], SKIN[i + 1], x - i); };
/** The same tone, a little rosier or a little more olive. */
const skinOf = g => { const c = skinHex(g.tone), k = ((g.hue ?? 0.5) - 0.5) * 0.3; return mixHex(c, k > 0 ? 0xe58a72 : 0xb5a04e, Math.abs(k) * (g.tone > 0.6 ? 0.7 : 1)); };
const EYES = [[0x4a2c1c, 0x7a4a28, 0xa8692c, 0x94793a], [0x3f7a52, 0x5a8f5c, 0x7f9a4c, 0x8f8a45], [0x2f62a0, 0x4c86b8, 0x6fb0d0, 0x3f8f9c], [0x66727c, 0x8f9aa2, 0x7d90a8, 0xa9a898]];      // brown, green, blue, grey: four shades each
const eyeOf = g => EYES[g.eye][min(3, floor((g.eshade ?? 0.3) * 4))];
const RECORD_HAIR = [[0.95, 0], [0.62, 0.1], [0.16, 0.1], [0.4, 0.9]]; // black, brown, blond, red → [dark, red]
function hairHex(dark, red) {
  const base = dark > 0.6 ? mixHex(0x6b4128, 0x2a211f, (dark - 0.6) / 0.4) : mixHex(0xe8bf74, 0x6b4128, dark / 0.6);
  return mixHex(base, 0xb9502a, clamp(red * 1.4 - 0.45));
}
const GENES = ['tone', 'dark', 'red', 'nose', 'ear', 'brow', 'jaw', 'gap', 'freck', 'hgt', 'build', 'curl', 'grey', 'bald', 'eyeSize'];
function rawGenes(seed, rec) {
  const r = makeRng(seed | 0, 410000), g = {};
  for (const k of GENES) g[k] = r();
  g.tone = g.tone ** 1.35; g.red *= g.red; g.eye = floor(r() * 4); rawFace(makeRng(seed | 0, 411000), g);
  if (rec) { if (rec.hairColor != null) [g.dark, g.red] = RECORD_HAIR[rec.hairColor & 3]; if (rec.eyeColor != null) g.eye = rec.eyeColor & 3; if (rec.hairType != null) g.curl = (rec.hairType & 3) / 3; }
  return settle(g);
}
const settle = g => { if (g.tone > 0.45) { g.dark = max(g.dark, 0.72 + g.tone * 0.25); g.red *= 0.3; g.eye = g.tone > 0.6 ? 0 : g.eye; } return g; };
function mixGenes(a, b, r) {
  const g = {};
  for (const k of GENES) g[k] = lerp(a[k], b[k], k === 'tone' ? 0.25 + r() * 0.5 : r() < 0.5 ? r() * 0.3 : 1 - r() * 0.3);
  g.eye = r() < 0.5 ? a.eye : b.eye; return settle(mixFace(a, b, r, g));
}
const FACIAL = new Set(['nose', 'ear', 'brow', 'jaw', 'gap', 'eyeSize']);
const _fam = new Map();
/** For scripts/check-faces.mjs. */
export const genesOf = (masterSeed, id, people) => familyGenes(masterSeed, id, people), strangerGenes = (seed, rec) => rawGenes(seed, rec);
function familyGenes(ms, id, people) {
  const key = `${ms}|${id}`; if (_fam.has(key)) return _fam.get(key);
  const r = makeRng((ms ^ hashStr(id)) | 0, 420000), own = rawGenes((ms ^ hashStr(id)) | 0); let g;
  const toward = (o, k, half) => { const n = { ...own }; for (const q of GENES) if (!FACIAL.has(q)) n[q] = lerp(own[q], o[q], k); if (r() < 0.6) n.eye = o.eye; return settle(parentFace(o, half, r, n)); };
  if (id === 'mother') g = own;
  else if (id === 'father') { g = own; g.tone = lerp(own.tone, familyGenes(ms, 'mother').tone, 0.5); settle(g); }
  else if (/^maternal/.test(id)) g = toward(familyGenes(ms, 'mother'), 0.72, /father$/.test(id) ? 1 : 0);
  else if (/^paternal/.test(id)) g = toward(familyGenes(ms, 'father'), 0.72, /father$/.test(id) ? 1 : 0);
  else if (id === 'self' || /^sibling/.test(id)) g = mixGenes(familyGenes(ms, 'mother'), familyGenes(ms, 'father'), r);
  else if (/^(great_)?grandchild/.test(id)) g = mixGenes(familyGenes(ms, people?.get?.(id)?.parentId ?? (/^great/.test(id) ? 'grandchild_0' : 'child_0'), people), own, r);
  else if (/^child/.test(id)) {
    const rec = people?.get?.(id), other = rec?.otherParentId && people.get(rec.otherParentId);
    g = rec?.adopted ? rawGenes(rec.seed, rec) : mixGenes(familyGenes(ms, 'self'), other ? rawGenes(other.seed, other) : own, r);
  } else g = own;
  if (_fam.size > 400) _fam.clear();
  if (people || !/child/.test(id)) _fam.set(key, g);
  return g;
}

// ─── wardrobe ────────────────────────────────────────────────────────────────
// outfit: { top, tc, sleeve 0-1, under, bot, bc, skirt 0-1 of leg, sc, shoe, sock, hat, hc, acc:[..], prop, apron, stripe, glove }

const MUTED = [0x8c9f84, 0x7f93a6, 0xb98d6c, 0xcdb48a, 0x9d7f8d, 0x6f8790, 0xa8a08c, 0x8a6b58, 0xc4a49a, 0x5f7168, 0x76708c];
const PANTS = [0x3e4d66, 0x574a44, 0x6d6656, 0x3b3c44, 0x7c6a52, 0x4d6d92];
const SHOES = [0x4a352b, 0x33302f, 0x6f4e37, 0xe9e2d2, 0x5b5f68];
const ACCENTS = [0xe2553d, 0xeaa62b, 0x2b9f97, 0xd64f7c, 0x3f7fc4];
const p1 = (r, a) => a[floor(r() * a.length)], dk = (c, k = 0.07) => tint(c, -k);

const FAVS = [...MUTED, 0xb0564a, 0x4f8f8f, 0xd9a441, 0x5f7fa8, 0x7d5a96, 0x6f8b57, 0xc98a9a, 0xd98d50];
const _style = new Map();
/** What a person keeps through life: favourite colours, one coat, an umbrella, a hat, a taste and a signature item. */
function styleOf(seed, accent = null) {
  const key = `${seed}|${accent}`; let st = _style.get(key); if (st) return st;
  const r = makeRng(seed | 0, 480000), fav = p1(r, FAVS), fav2 = p1(r, FAVS);
  st = { fav: accent ?? fav, fav2, coat: p1(r, [0x6b5a4c, 0x55606e, 0x7a3440, 0x5f7168, 0x3b4256, 0xb08a5a, 0x8a6b58]), coatKind: p1(r, ['parka', 'trench', 'puffer', 'duffle', 'peacoat']), scarf: accent ?? p1(r, FAVS), knit: accent ?? p1(r, FAVS), winterHat: p1(r, ['beanie', 'beanie', 'beanie', 'earmuffs', 'ushanka', 'beret', 'flatcap']), sunHat: p1(r, ['cap', 'cap', 'straw', 'bucket', 'sunhat']),
    umb: accent ?? p1(r, [0x35283d, 0x3f5f86, 0xc65a44, 0xd9a441, 0x4f8f8f, 0x7d5a96, 0x55606e]), rain: p1(r, [0xc2a878, 0x55606e, 0x5f7168, 0xdcb04a, 0x7a3440]), boots: p1(r, [0x6a4630, 0x4a352b, 0x33302f, 0x8a5f38]), wellies: accent ?? p1(r, [0x4f6b46, 0x3f5f86, 0xb0453a, 0xdcb04a]), taste: p1(r, ['classic', 'classic', 'sporty', 'arty', 'outdoorsy', 'bright', 'edgy']),
    sig: p1(r, ['necklace', 'watch', 'earrings', 'brooch', 'suspenders', 'shoes', 'hat', 'necktie', 'none', 'none', 'none']), sigCol: p1(r, [0xd8452f, 0xeaa62b, 0x2b9f97, 0xd64f7c]), bike: accent ?? p1(r, [0x4f8f8f, 0xb0453a, 0x3f5f86, 0xd9a441, 0x6f8b57, 0x33302f]), shoe: p1(r, SHOES), warm: r(), shades: r() < 0.4, hatty: r() < 0.35, bootsy: r() < 0.45, phase: r() };
  if (_style.size > 500) _style.clear(); _style.set(key, st); return st;
}
// what is in the wardrobe at which age; a taste adds its own pieces
const RACK = [[6, ['tee', 'overalls', 'tee', 'hoodie']], [13, ['tee', 'overalls', 'hoodie', 'tee', 'sweater', 'plaid']], [20, ['hoodie', 'tee', 'hoodie', 'denim', 'bomber', 'tee', 'plaid']], [36, ['tee', 'shirt', 'sweater', 'denim', 'turtle', 'plaid', 'hoodie', 'polo']], [62, ['shirt', 'polo', 'sweater', 'cardigan', 'vestknit', 'turtle', 'tee', 'jacket']], [200, ['cardigan', 'cardigan', 'vestknit', 'shirt', 'track', 'sweater', 'polo']]];
const TASTE = { classic: ['shirt', 'vestknit', 'sweater'], sporty: ['track', 'polo', 'hoodie'], arty: ['turtle', 'smock', 'cardigan'], outdoorsy: ['plaid', 'plaid', 'jacket'], bright: ['hawaii', 'tee', 'sweater'], edgy: ['leather', 'leather', 'tee'] };
const JACKETS = { denim: 0x5b7ba0, leather: 0x33302f, bomber: 0x4f5a45 };
function casual(r, age, fem, { season = 1, hi = null, accent = null, wealth = 50, st = null, hobby = '' } = {}) {
  st ??= styleOf(floor(r() * 2 ** 31), accent);
  const warm = hi != null ? hi > 23 : season === 2, cold = hi != null ? hi < 7 : season === 0, u = r(), any = p1(r, MUTED), roll = r(), pickTop = r(), stripes = r(), sleeves = r(), legs = r(), hob = r(), print = r();
  const main = accent ?? (u < 0.42 ? st.fav : u < 0.62 ? st.fav2 : any);
  const o = { top: 'tee', tc: main, sleeve: 0.45, bot: 'pants', bc: p1(r, PANTS), shoe: u < 0.6 ? st.shoe : p1(r, SHOES), acc: [] };
  if (age < 1.6) return { ...o, top: 'onesie', tc: accent ?? p1(r, [0xf3d58a, 0xb9d8c2, 0x9cc9dd, 0xe8b7ae, 0xb6a6cc]), sleeve: 1, bc: null, shoe: null };
  if (fem && roll < (age > 65 ? 0.45 : 0.34)) { o.top = 'dress'; o.sc = main; o.skirt = age < 13 ? 0.45 : age > 60 ? 0.75 : 0.42 + legs * 0.34; o.bot = 'none'; o.sleeve = cold ? 1 : 0.4; o.stripe = stripes < 0.4 ? tint(main, 0.18) : null; o.dots = stripes > 0.75; if (cold) o.legs = 0x4a4446; }
  else {
    let rack = RACK.find(([a]) => age < a)[1]; if (age > 11) rack = [...rack, ...TASTE[st.taste], ...(wealth > 72 && age > 24 ? ['blazer', 'blazer', 'turtle'] : [])];
    o.top = rack[floor(pickTop * rack.length)];
    if (fem && roll < 0.52) { o.skirt = 0.42 + legs * 0.26; o.sc = o.bc; o.bot = 'none'; if (cold) o.legs = 0x4a4446; } else if (fem && roll < 0.64) o.flares = true;
  }
  o.under = o.top === 'overalls' ? p1(r, [PAL.butter, PAL.mint, PAL.cream]) : o.top === 'vestknit' || o.top === 'blazer' ? PAL.white : PAL.cream; const plain = o.top;
  if (JACKETS[plain]) { o.jk = plain; o.top = 'jacket'; o.under = accent ?? main; o.tc = JACKETS[plain]; }
  if (plain === 'turtle') { o.top = 'sweater'; o.turtle = true; }
  if (['tee', 'overalls', 'sweater', 'hoodie'].includes(o.top) && stripes < 0.42 && !o.turtle) o.stripe = tint(o.top === 'overalls' ? o.under : main, 0.18);
  if (['plaid', 'hawaii', 'track', 'smock'].includes(o.top)) o.stripe = o.top === 'plaid' ? dk(main, 0.16) : PAL.cream;
  if (o.top === 'smock') { o.skirt ??= 0.3; o.sc = o.bot === 'none' ? o.sc : main; o.legs ??= o.bc; if (o.bot !== 'none') o.bot = 'none'; }
  if (o.top === 'track') { o.bot = 'pants'; o.bc = main; o.skirt = undefined; o.shoe = PAL.white; }
  if (o.top === 'tee' && !o.stripe && age < 45 && print < 0.5) o.print = p1(r, [PAL.butter, PAL.cream, 0xe2553d, 0x2b9f97]);
  if (['hoodie', 'jacket', 'sweater', 'blazer', 'track', 'smock', 'cardigan', 'plaid', 'vestknit'].includes(o.top)) o.sleeve = 1;
  if (o.top === 'shirt' && !warm) o.sleeve = 1;
  if (warm) { if (o.bot === 'pants' && age < 66 && legs < 0.7 && o.top !== 'track') o.bot = 'shorts'; if (['hoodie', 'sweater'].includes(o.top)) { o.top = 'tee'; o.turtle = false; o.sleeve = 0.45; } if (o.top === 'jacket' || o.top === 'cardigan') { o.top = 'shirt'; o.tc = main; o.jk = null; o.sleeve = 0.5; } if (o.top === 'plaid') o.sleeve = 0.5; if (age < 60 && sleeves < 0.4 && o.shoe) o.sandal = true; }
  if (!warm && o.top === 'tee' && (cold || sleeves < 0.5)) o.sleeve = 1;
  if (!accent && wealth < 18) { o.tc = mixHex(o.tc, 0x9a9184, 0.35); if (o.bc) o.bc = mixHex(o.bc, 0x8a8278, 0.3); }
  if (age > 12 && hob < 0.4) hobbyTouch(o, hobby, main, fem);
  return o;
}
function hobbyTouch(o, hobby, main, fem) {
  const add = a => { o.acc = [...o.acc, a]; }, tee = x => { if (o.bot !== 'none' || o.top !== 'dress') Object.assign(o, { top: 'tee', jk: null, turtle: false, stripe: null }, x); };
  switch (hobby) {
    case 'painting': case 'pottery': add('paintspots'); break;
    case 'guitar': case 'singing': case 'piano': tee({ under: null, tc: main, print: PAL.butter }); break;
    case 'photography': add('neckcam'); break; case 'birdwatching': add('binoculars'); break;
    case 'running': case 'tennis': case 'swimming': o.top = 'track'; o.stripe = PAL.white; o.sleeve = 1; if (o.bot === 'pants') o.bc = main; break;
    case 'football': tee({ stripe: null, print: null, sleeve: 0.5 }); add('number'); break;
    case 'cycling': o.hat ??= 'cap'; o.hc ??= dk(main, 0.08); break;
    case 'knitting': case 'sewing': o.top = o.top === 'dress' ? 'dress' : 'sweater'; o.stripe = tint(main, 0.2, 0, 0.08); o.zig = true; if (o.top === 'sweater') o.sleeve = 1; break;
    case 'motorbikes': o.top = 'jacket'; o.jk = 'leather'; o.under = main; o.tc = JACKETS.leather; o.sleeve = 1; o.shoe = 0x2a2422; o.boot = 0x2a2422; break;
    case 'surfing': o.top = 'hawaii'; o.sleeve = 0.5; break; case 'hiking': case 'climbing': case 'fishing': o.boot = 0x6a4630; o.shoe = 0x6a4630; break;
    case 'magic': case 'theatre': case 'collecting': case 'chess': add('bowtie'); o.tie = dk(main, 0.12); break;
    case 'yoga': case 'dancing': if (fem) { o.bot = 'none'; o.skirt = undefined; o.legs = 0x4a4858; } break;
    case 'astronomy': case 'gaming': tee({ tc: main, print: 0xb6e0d8 }); break;
  }
}
const WOOLLY = new Set(['jacket', 'track', 'hoodie', 'blazer', 'suit', 'cardigan', 'sweater', 'coatdress', 'turnout', 'hivis']), BRIMS = new Set(['straw', 'sunhat', 'bucket', 'fedora', 'cap', 'cowboy']);
/** The layer for outdoors: temperature first, then rain, snow, wind and sun. The coat is always the same coat. */
function outdoors(o, st, { season = 1, weather, temp, wind = 0.2, precip = 0, snowDepth = 0, age = 30, accent = null, night = false, uniform = false }) {
  const snowing = weather === 'snow', rain = weather === 'rain' || (precip > 0.12 && !snowing), t = (temp ?? [1, 13, 25, 11][season] - (rain ? 3 : 0) - (snowing ? 6 : 0)) - wind * 2, kid = age < 12, coat = accent && st.coat === accent ? 0x55606e : st.coat;
  o = { ...o, acc: [...o.acc] }; const cold = t < 5 || snowing || snowDepth > 4;
  const warmLegs = () => { if (o.bot === 'shorts') o.bot = 'pants'; else if (o.bot === 'none') o.legs ??= 0x3b3c44; o.sandal = false; }, scarf = () => { if (!o.acc.includes('scarf')) { o.acc.push('scarf'); o.scarf = st.scarf; } };
  if (uniform) { if (t < 6) { scarf(); o.glove ??= 0x4a4446; warmLegs(); } if (rain && !o.hat && wind < 0.6) o.prop = 'umbrella'; return o; }
  if (cold) { o.coat = kid ? st.knit : coat; o.coatKind = kid ? 'puffer' : st.coatKind; o.sleeve = 1; scarf(); o.glove = kid ? st.fav2 : 0x4a4446; warmLegs(); if ((!o.hat || BRIMS.has(o.hat)) && (t < 1 || snowing || kid || st.warm < 0.55)) { o.hat = kid ? 'beanie' : st.winterHat; o.hc = st.winterHat === 'ushanka' && !kid ? 0x6b5038 : st.knit; } }
  else if (t < 13) { if (t < 9 || !WOOLLY.has(o.top)) { o.coat = kid ? st.fav2 : coat; o.coatKind = kid ? 'parka' : ['puffer', 'parka'].includes(st.coatKind) ? 'peacoat' : st.coatKind; o.sleeve = 1; } if (t < 8 || wind > 0.55) scarf(); if (t < 10) warmLegs(); }
  else if (t < 18 && ['tee', 'polo', 'tank'].includes(o.top)) { o.under = o.tc; o.tc = coat; o.top = 'jacket'; o.jk = 'bomber'; o.print = null; o.stripe = null; o.sleeve = 1; }
  if (snowDepth > 2 || snowing) { o.boot = o.shoe = o.shoe === accent && accent ? accent : st.boots; o.fur = true; }
  if (rain) {
    if (!cold) { o.coat = kid ? (accent ?? 0xdcb04a) : st.rain === accent ? 0x55606e : st.rain; o.coatKind = 'rain'; o.sleeve = 1; } o.sandal = false; if (o.bot === 'shorts' && t < 16) o.bot = 'pants';
    if (kid || st.bootsy) { o.boot = o.shoe = st.wellies; o.fur = false; }
    if (kid || wind > 0.62) { o.hat = 'rainhood'; o.hc = o.coat; } else { o.prop = 'umbrella'; if (BRIMS.has(o.hat) && o.hat !== 'cap') o.hat = null; }
  } else if (t > 22 && !cold && !night) {
    if (WOOLLY.has(o.top) && !['suit', 'blazer', 'turnout', 'hivis'].includes(o.top)) { if (o.top === 'jacket') o.tc = o.under ?? o.tc; o.top = 'tee'; o.jk = null; o.turtle = false; o.sleeve = 0.45; }
    if (weather !== 'cloudy' && weather !== 'fog') { if (!o.hat && (t > 28 || kid || st.hatty)) { o.hat = kid ? 'cap' : st.sunHat; o.hc = ['straw', 'sunhat'].includes(o.hat) ? 0xe0bd6e : st.fav2; } if (!o.glasses && age > 9 && (st.shades || t > 30)) o.glasses = 'shades'; }
  }
  if (wind > 0.65 && BRIMS.has(o.hat) && !o.prop) o.hat = null;
  return o;
}
const SUIT = (tc = 0x3b4256, tie = PAL.wine) => ({ top: 'suit', tc, under: PAL.white, sleeve: 1, bot: 'pants', bc: tc, shoe: 0x2a2422, acc: ['tie'], tie });
const WORK = {
  doctor: () => ({ top: 'labcoat', tc: PAL.white, under: 0x7fb0b8, sleeve: 1, bot: 'pants', bc: 0x4c6b75, shoe: 0x4a4f55, acc: ['stethoscope'], prop: 'clipboard' }),
  nurse: () => ({ top: 'scrubs', tc: 0x58a5a0, under: PAL.white, sleeve: 0.45, bot: 'pants', bc: 0x58a5a0, shoe: PAL.white, hat: 'nurse', hc: PAL.white, acc: ['badge'], prop: 'clipboard' }),
  teacher: (r, f) => ({ top: 'cardigan', tc: 0xa8683f, under: PAL.cream, sleeve: 1, ...(f ? { bot: 'none', skirt: 0.62, sc: 0x4f5a50 } : { bot: 'pants', bc: 0x5d5344 }), shoe: 0x4a352b, acc: f ? ['necklace'] : ['bowtie'], tie: PAL.teal, prop: 'book', glasses: 'round' }),
  student: r => ({ top: 'hoodie', tc: p1(r, MUTED), sleeve: 1, bot: 'pants', bc: PAL.denim, shoe: PAL.white, acc: ['backpack'], bag: p1(r, [PAL.mustard, PAL.teal, PAL.clay]), prop: 'books' }),
  chef: () => ({ top: 'chef', tc: PAL.white, sleeve: 1, bot: 'pants', bc: 0x55585f, shoe: 0x2a2422, hat: 'toque', hc: PAL.white, acc: ['neckerchief'], tie: 0xc65a44, apron: PAL.white, prop: 'spoon' }),
  waiter: () => ({ top: 'vest', tc: 0x2f2c31, under: PAL.white, sleeve: 1, bot: 'pants', bc: 0x2f2c31, shoe: 0x231f20, acc: ['bowtie'], tie: 0x7a3440, apron: PAL.cream, apronLow: true, prop: 'tray' }),
  barista: () => ({ top: 'shirt', tc: 0xd8cbb0, sleeve: 0.5, bot: 'pants', bc: 0x3f4654, shoe: 0x4a352b, apron: 0x3f6b52, hat: 'cap', hc: 0x3f6b52, acc: [], prop: 'cup' }),
  office_worker: (r, f) => ({ top: 'shirt', tc: p1(r, [0xc8d6df, 0xe6d3c0, 0xd9d2e2]), sleeve: 1, ...(f ? { bot: 'none', skirt: 0.45, sc: 0x4c4a58 } : { bot: 'pants', bc: 0x55524d }), shoe: 0x33302f, acc: f ? ['lanyard'] : ['tie', 'lanyard'], tie: 0x5b7c8f, prop: 'cup' }),
  executive: (r, f) => ({ ...SUIT(0x343a4e, 0xb48a3a), ...(f ? { bot: 'none', skirt: 0.45, sc: 0x343a4e, acc: ['necklace'] } : {}), prop: 'briefcase' }),
  builder: () => ({ top: 'hivis', tc: 0xe88a35, under: 0x5a6b80, sleeve: 1, bot: 'pants', bc: 0x5a5245, shoe: 0x8a5f38, hat: 'hardhat', hc: 0xf0c03e, acc: ['belt'], glove: 0xb98d5a, prop: 'toolbox' }),
  mechanic: () => ({ top: 'overalls', tc: 0x3f5f86, under: 0x8a3f38, sleeve: 0.5, bot: 'pants', bc: 0x3f5f86, shoe: 0x2f2b2a, hat: 'cap', hc: 0x8a3f38, acc: ['smudge'], prop: 'wrench' }),
  farmer: () => ({ top: 'overalls', tc: 0x59708c, under: 0xb8553f, sleeve: 1, bot: 'pants', bc: 0x59708c, shoe: 0x5b6b46, hat: 'straw', hc: 0xe0bd6e, acc: ['neckerchief'], tie: 0xd9a441, prop: 'pitchfork' }),
  shopkeeper: r => ({ top: 'shirt', tc: 0xe2d3b4, sleeve: 0.5, bot: 'pants', bc: 0x5d5344, shoe: 0x4a352b, apron: 0x9a5548, acc: ['nametag'], prop: 'crate' }),
  police: () => ({ top: 'uniform', tc: 0x34476a, sleeve: 1, bot: 'pants', bc: 0x263149, shoe: 0x1f1d20, hat: 'police', hc: 0x263149, acc: ['tie', 'badge', 'belt'], tie: 0x1f2738, prop: 'radio' }),
  firefighter: () => ({ top: 'turnout', tc: 0xc89a48, sleeve: 1, bot: 'pants', bc: 0xc89a48, shoe: 0x2a2a2c, hat: 'firehat', hc: 0xc0392f, acc: [], glove: 0x33302f, prop: 'axe' }),
  judge: () => ({ top: 'robe', tc: 0x25232b, sleeve: 1, wide: true, bot: 'pants', bc: 0x25232b, skirt: 0.93, sc: 0x25232b, shoe: 0x1f1d20, acc: ['jabot'], hat: 'wig', hc: 0xece6d8, prop: 'gavel' }),
  priest: () => ({ top: 'robe', tc: 0xf1ead9, sleeve: 1, wide: true, bot: 'pants', bc: 0xf1ead9, skirt: 0.93, sc: 0xf1ead9, shoe: 0x2a2422, acc: ['stole'], stole: 0x7d5a96, prop: 'openbook' }),
  musician: () => ({ top: 'jacket', tc: 0x7a3440, under: 0x2b2a30, sleeve: 1, bot: 'pants', bc: 0x2f313c, shoe: 0x5b4232, hat: 'fedora', hc: 0x33302f, acc: ['guitarcase'], prop: 'mic' }),
  dj: () => ({ top: 'hoodie', tc: 0x3a3550, stripe: 0xff7d9c, sleeve: 1, bot: 'pants', bc: 0x26262e, shoe: 0xff7d9c, hat: 'headphones', hc: 0xff7d9c, acc: ['necklace'], glasses: 'shades', prop: 'record' }),
  artist: () => ({ top: 'smock', tc: 0xd9cdb8, sleeve: 1, bot: 'none', skirt: 0.35, sc: 0xd9cdb8, legs: 0x4d5a72, shoe: 0x6f4e37, hat: 'beret', hc: 0xb1483d, acc: ['paintspots'], prop: 'palette' }),
  athlete: r => ({ top: 'tank', tc: 0x3f7f9b, stripe: PAL.white, sleeve: 0, bot: 'shorts', bc: 0x2f3b55, shoe: PAL.white, hat: 'headband', hc: PAL.white, acc: ['number'], prop: 'ball' }),
  coach: () => ({ top: 'track', tc: 0x3c7a5c, stripe: PAL.white, sleeve: 1, bot: 'pants', bc: 0x3c7a5c, shoe: PAL.white, hat: 'cap', hc: 0xf0ead8, acc: ['whistle'], prop: 'clipboard' }),
  lifeguard: (r, f) => ({ top: f ? 'onepiece' : 'tank', tc: 0xd8452f, sleeve: 0, bot: 'shorts', bc: 0xd8452f, shoe: null, hat: 'visor', hc: 0xf7f3ea, acc: ['whistle'], glasses: 'shades', prop: 'float' }),
  scientist: () => ({ top: 'labcoat', tc: PAL.white, under: 0x8a6b9e, sleeve: 1, bot: 'pants', bc: 0x4a4f5c, shoe: 0x4a352b, acc: [], glasses: 'goggles', prop: 'flask' }),
  librarian: (r, f) => ({ top: 'cardigan', tc: 0x6d7f5e, under: PAL.cream, sleeve: 1, ...(f ? { bot: 'none', skirt: 0.68, sc: 0x7a5538 } : { bot: 'pants', bc: 0x7a5538 }), shoe: 0x4a352b, acc: ['necklace'], glasses: 'round', hairF: 'bun', prop: 'books' }),
  pilot: () => ({ top: 'suit', tc: 0x2b3654, under: PAL.white, sleeve: 1, bot: 'pants', bc: 0x2b3654, shoe: 0x1f1d20, hat: 'pilot', hc: 0x2b3654, acc: ['tie', 'cuffs'], tie: 0x15192a, glasses: 'shades', prop: 'suitcase' }),
  flight_attendant: (r, f) => ({ top: 'suit', tc: 0x35638f, under: PAL.white, sleeve: 1, ...(f ? { bot: 'none', skirt: 0.45, sc: 0x35638f } : { bot: 'pants', bc: 0x35638f }), shoe: 0x26304a, hat: 'pillbox', hc: 0x35638f, acc: ['neckerchief'], tie: 0xe0a13a, hairF: 'bun', prop: 'tray' }),
  driver: () => ({ top: 'vest', tc: 0x5b5148, under: 0xc8d6df, sleeve: 1, bot: 'pants', bc: 0x454854, shoe: 0x33302f, hat: 'flatcap', hc: 0x6f6250, glove: 0x5b4232, acc: [], prop: 'keys' }),
  mourner: (r, f) => ({ ...SUIT(0x27252c, 0x15141a), ...(f ? { top: 'dress', sleeve: 1, bot: 'none', skirt: 0.62, sc: 0x27252c, hat: 'veilhat', hc: 0x27252c, acc: [] } : {}), prop: 'flower' }),
  bride: () => ({ top: 'gown', tc: 0xfdf8ee, sleeve: 0.35, bot: 'none', skirt: 0.97, flare: 2.3, sc: 0xfdf8ee, shoe: PAL.white, hat: 'veil', hc: PAL.white, acc: ['necklace'], hairF: 'bun', prop: 'bouquet' }),
  groom: () => ({ ...SUIT(0x2c2d38), acc: ['bowtie', 'buttonhole'], tie: 0x1c1b21, prop: null }),
  clown: () => ({ top: 'clown', tc: 0xf0c03e, stripe: 0xe07a5f, sleeve: 1, bot: 'pants', bc: 0x4f9fb0, baggy: true, shoe: 0xd8452f, bigShoe: true, glove: PAL.white, hat: 'clownhat', hc: 0x7d5a96, acc: ['ruff'], prop: 'balloons' }),
  tourist: () => ({ top: 'hawaii', tc: 0x4fa39a, under: PAL.white, sleeve: 0.5, bot: 'shorts', bc: 0xd3bd92, shoe: 0x8a6b4c, sock: PAL.white, hat: 'bucket', hc: 0xe9dcc0, acc: ['neckcam'], prop: 'map' }),
  hiker: () => ({ top: 'jacket', tc: 0xbf6a3a, under: 0x56694a, sleeve: 1, bot: 'pants', bc: 0x6b6148, shoe: 0x6a4630, sock: 0xb0453a, hat: 'bucket', hc: 0x7b8456, acc: ['bigpack'], bag: 0x4f7a5a, prop: 'pole' }),
  camper: () => ({ top: 'plaid', tc: 0xa8433a, stripe: 0x33302f, sleeve: 1, bot: 'pants', bc: 0x5a5040, shoe: 0x6a4630, hat: 'beanie', hc: 0x4f6b5a, acc: [], prop: 'marshmallow' }),
  punk: () => ({ top: 'jacket', tc: 0x26242a, under: 0xb9413b, sleeve: 1, bot: 'pants', bc: 0x5a3b3a, plaid: true, shoe: 0x1c1b1f, acc: ['studs', 'chain'], hair: 'mohawk', hairC: 0x7ac74f, prop: null }),
  hippie: (r, f) => ({ top: 'tiedye', tc: 0xe6a84a, stripe: 0xc7567a, under: 0x6fa58c, sleeve: 0.8, bot: 'pants', bc: 0x7d8fb0, flares: true, shoe: 0x8a5f38, hat: 'headband', hc: 0xc7567a, acc: ['peace'], glasses: 'roundtint', hair: 'long', beardM: 'full', prop: 'flower' }),
  goth: (r, f) => ({ top: f ? 'dress' : 'coatdress', tc: 0x25212b, sleeve: 1, bot: f ? 'none' : 'pants', bc: 0x1d1b22, skirt: f ? 0.6 : 0.72, sc: 0x25212b, shoe: 0x17161a, plat: true, acc: ['choker'], tie: 0x7a2f58, hair: f ? 'long' : 'curtain', hairC: 0x1b1720, lips: 0x5a2140, pale: true, prop: 'umbrellaB' }),
  gamer: () => ({ top: 'hoodie', tc: 0x5b4a8a, stripe: 0x74d6c4, sleeve: 1, bot: 'pants', bc: 0x44464f, shoe: 0x74d6c4, hat: 'headset', hc: 0x26262e, acc: [], glasses: 'square', prop: 'gamepad' }),
  jogger: (r, f) => ({ top: f ? 'tank' : 'tee', tc: 0x7fc0a8, sleeve: f ? 0 : 0.4, bot: 'shorts', bc: 0x3a3d4c, legs: f ? 0x3a3d4c : null, shoe: 0xef7a4b, hat: 'headband', hc: 0xef7a4b, acc: ['armband'], hairF: 'ponytail', prop: 'bottle' }),
  beachgoer: (r, f) => ({ top: f ? 'onepiece' : 'tank', tc: p1(r, [0x4f9fb0, 0xe59a58, 0xb7607c]), sleeve: 0, bot: 'shorts', bc: f ? p1(r, [0xd98d50, 0x5b7fa6]) : p1(r, [0xd9a441, 0x4d6d92]), shoe: null, hat: f ? 'sunhat' : null, hc: 0xe6cc91, acc: ['towel'], glasses: 'shades', prop: 'ring' }),
  security: () => ({ top: 'jacket', tc: 0x2c2d33, under: 0x2c2d33, back: PAL.white, sleeve: 1, bot: 'pants', bc: 0x26262c, shoe: 0x1c1b1f, hat: 'cap', hc: 0x26262c, acc: ['badge', 'belt', 'earpiece'], glasses: 'shades', bulky: 1.2, prop: 'torch' }),
  camera_operator: () => ({ top: 'vest', tc: 0x6d6a52, under: 0x3a3b42, sleeve: 0.5, bot: 'pants', bc: 0x4a4c55, shoe: 0x33302f, hat: 'capback', hc: 0x3a3b42, acc: ['headset', 'pockets'], prop: 'bigcam' }),
  baker: () => ({ top: 'chef', tc: 0xf0e2c8, sleeve: 0.5, bot: 'pants', bc: 0x7c6a52, shoe: 0x4a352b, apron: 0xc9a06a, hat: 'bakercap', hc: PAL.white, acc: ['neckerchief', 'flour'], tie: 0x4f8f8f, prop: 'loaf' }),
  barber: () => ({ top: 'shirt', tc: PAL.white, sleeve: 0.5, bot: 'pants', bc: 0x2f313c, shoe: 0x5b3d2a, apron: 0x2f4a52, acc: ['bowtie', 'comb'], tie: 0xb0342c, hair: 'slick', beardM: 'handlebar', prop: 'scissors' }),
  vet: () => ({ top: 'scrubs', tc: 0x6f9f6a, under: PAL.white, sleeve: 0.45, bot: 'pants', bc: 0x6f9f6a, shoe: PAL.white, acc: ['stethoscope', 'paw'], prop: 'kitten' }),
  dentist: () => ({ top: 'scrubs', tc: 0xa9cfe0, sleeve: 0.45, bot: 'pants', bc: 0xf0f0ea, shoe: PAL.white, hat: 'headlamp', hc: 0x55606e, glove: 0x8fb6d8, acc: ['mask'], prop: 'tooth' }),
  postman: () => ({ top: 'uniform', tc: 0x8fb2cf, sleeve: 0.5, bot: 'shorts', bc: 0x34476a, shoe: 0x2a2422, sock: PAL.white, hat: 'cap', hc: 0x34476a, acc: ['satchel', 'badge'], bag: 0x8a5f38, prop: 'letters' }),
  fisherman: () => ({ top: 'sweater', tc: 0x34476a, turtle: true, coat: 0xdcb04a, coatKind: 'rain', sleeve: 1, bot: 'pants', bc: 0xdcb04a, shoe: 0x4f6b46, boot: 0x4f6b46, hat: 'souwester', hc: 0xdcb04a, acc: [], beardM: 'full', prop: 'catch' }),
  sailor: () => ({ top: 'sailor', tc: PAL.white, stripe: 0x2d4a7a, sleeve: 1, bot: 'pants', bc: PAL.white, flares: true, shoe: 0x231f20, hat: 'sailorcap', hc: PAL.white, acc: ['neckerchief'], tie: 0x2d4a7a, prop: 'coil' }),
  skier: r => ({ top: 'jacket', jk: 'puffer', tc: p1(r, [0xe2553d, 0x2b9f97, 0xeaa62b, 0x7d5a96]), under: 0x33302f, sleeve: 1, bot: 'pants', bc: 0x33384a, shoe: 0xdfe3e6, boot: 0xdfe3e6, glove: 0x26262c, hat: 'skihat', hc: p1(r, [0x3f7fc4, 0xf0ead8, 0xd64f7c]), acc: ['scarf'], scarf: 0xf0ead8, prop: 'skis' }),
  swimmer: (r, f) => ({ top: f ? 'onepiece' : 'none', tc: 0x34507a, stripe: 0xe2553d, sleeve: 0, bot: 'shorts', bc: 0x34507a, shoe: null, hat: 'swimcap', hc: p1(r, [0xe2553d, 0xf0ead8, 0x3f7fc4]), glasses: 'goggles', acc: [], prop: 'board' }),
  cyclist: r => ({ top: 'track', tc: p1(r, [0xeaa62b, 0xe2553d, 0x3f9f7a]), stripe: PAL.white, sleeve: 0.5, bot: 'shorts', bc: 0x26262e, shoe: PAL.white, sock: PAL.white, glove: 0x33302f, hat: 'bikehelmet', hc: p1(r, [PAL.white, 0xe2553d, 0x3f7fc4]), glasses: 'shades', acc: [], prop: 'bottle' }),
  climber: (r, f) => ({ top: 'tank', tc: p1(r, [0x7d5a96, 0x2b9f97, 0xd98d50]), sleeve: 0, bot: 'pants', bc: 0x6b6148, shoe: 0x33302f, hat: 'headband', hc: 0xeaa62b, acc: ['harness'], hairF: 'braid', prop: 'coil' }),
  dancer: (r, f) => ({ top: f ? 'onepiece' : 'tank', tc: f ? 0xe8a5b4 : 0x33302f, sleeve: 0, bot: 'none', legs: f ? 0xf2cfd0 : 0x4a4858, ...(f ? { skirt: 0.2, flare: 3.1, sc: 0xf4c3cc } : {}), shoe: f ? 0xe8a5b4 : 0x26262c, acc: f ? [] : ['sash'], tie: 0xb0342c, hairF: 'bun', prop: 'ribbon' }),
  singer: (r, f) => ({ ...(f ? { top: 'gown', tc: 0x8a2f5c, bot: 'none', skirt: 0.92, flare: 1.5, sc: 0x8a2f5c } : { top: 'blazer', tc: 0x8a2f5c, under: 0x231f20, bot: 'pants', bc: 0x231f20 }), sleeve: f ? 0 : 1, shoe: 0xd9a441, acc: ['necklace', 'sequins'], hairF: 'wavy', prop: 'mic' }),
  beekeeper: () => ({ top: 'track', tc: 0xf4efe0, stripe: 0xd9cfb8, sleeve: 1, bot: 'pants', bc: 0xf4efe0, baggy: true, shoe: 0x7c6a52, boot: 0x7c6a52, glove: 0xd9b36a, hat: 'beeveil', hc: 0xe8dcb8, acc: [], prop: 'smoker' }),
  potter: () => ({ top: 'shirt', tc: 0x7f93a6, sleeve: 0.5, bot: 'pants', bc: 0x5d5344, shoe: 0x6f4e37, apron: 0xa9765a, hat: 'bandana', hc: 0xc97b5a, acc: ['clay'], prop: 'vase' }),
  knitter: (r, f) => ({ top: 'sweater', tc: 0x5f8f8a, stripe: 0xf0d9a8, zig: true, sleeve: 1, ...(f ? { bot: 'none', skirt: 0.62, sc: 0x7a4a5a, legs: 0x4a4446 } : { bot: 'pants', bc: 0x5d5344 }), shoe: 0x6f4e37, acc: ['scarf'], scarf: 0xc7567a, glasses: 'round', prop: 'yarn' }),
  cleaner: () => ({ top: 'scrubs', tc: 0x7fa3c0, sleeve: 0.45, bot: 'pants', bc: 0x55606e, shoe: PAL.white, apron: 0xf0ead8, apronLow: true, glove: 0xf0c03e, hat: 'bandana', hc: 0xd8656a, acc: ['belt'], prop: 'mop' }),
  delivery_rider: () => ({ top: 'jacket', jk: 'puffer', tc: 0x2bb0a0, under: 0x33302f, sleeve: 1, bot: 'pants', bc: 0x33302f, shoe: 0xf0ead8, hat: 'bikehelmet', hc: 0x26262c, glove: 0x33302f, acc: ['cubebag'], bag: 0x2bb0a0, prop: 'pizza' }),
  paramedic: () => ({ top: 'hivis', tc: 0x3f8f5a, under: 0x3f8f5a, sleeve: 1, bot: 'pants', bc: 0x2f5f45, shoe: 0x231f20, boot: 0x231f20, glove: 0x8fb6d8, acc: ['badge', 'stethoscope'], prop: 'medkit' }),
  soldier: () => ({ top: 'uniform', tc: 0x6b7350, camo: true, sleeve: 1, bot: 'pants', bc: 0x6b7350, shoe: 0x4a3a2a, boot: 0x4a3a2a, hat: 'beret', hc: 0x7a3440, acc: ['belt', 'nametag'], hairF: 'bun', hairM: 'buzz', prop: 'duffel' }),
  monk: () => ({ top: 'robe', tc: 0xd98a35, sleeve: 0.9, wide: true, bot: 'none', skirt: 0.92, sc: 0xd98a35, shoe: 0x6a4630, sandal: true, acc: ['sash'], tie: 0x8a3f2c, stole: 0xb0592c, hair: 'buzz', prop: 'beads' }),
  influencer: (r, f) => ({ top: 'hoodie', tc: 0xf0b8c4, stripe: null, sleeve: 1, bot: f ? 'none' : 'pants', legs: 0xf4efe6, bc: 0xf4efe6, skirt: f ? 0.32 : undefined, sc: 0xf7f3ea, shoe: 0xf7f3ea, plat: true, acc: ['necklace'], hat: 'shadesup', hc: 0x33302f, hairF: 'long', hairM: 'curtain', hairC: 0xe2b26a, lips: 0xd64f7c, prop: 'selfie' }),
  birdwatcher: () => ({ top: 'vest', tc: 0x7b8456, under: 0xd9cdb0, sleeve: 0.5, bot: 'pants', bc: 0x6b6148, shoe: 0x6a4630, boot: 0x6a4630, hat: 'bucket', hc: 0x8a8f60, acc: ['binoculars', 'pockets'], prop: 'guide' }),
  astronomer: () => ({ top: 'sweater', turtle: true, tc: 0x2d3b66, stars: true, sleeve: 1, bot: 'pants', bc: 0x5d5344, shoe: 0x4a352b, acc: ['scarf'], scarf: 0xd9a441, glasses: 'round', beardM: 'full', prop: 'chart' }),
  market_seller: () => ({ top: 'plaid', tc: 0x6f8b57, stripe: 0x4f6b46, sleeve: 0.5, bot: 'pants', bc: 0x574a44, shoe: 0x4a352b, apron: 0x3f6b52, apronStripe: PAL.cream, hat: 'flatcap', hc: 0x7c6a52, acc: ['neckerchief'], tie: 0xd8452f, beardM: 'moustache', prop: 'basket' }),
  street_performer: () => ({ top: 'tee', tc: PAL.white, breton: 0x2b2a35, sleeve: 1, bot: 'pants', bc: 0x2b2a35, shoe: 0xf7f3ea, hat: 'bowler', hc: 0x2b2a35, glove: PAL.white, acc: ['suspenders', 'buttonhole'], susp: 0xc0392f, mime: true, prop: 'accordion' }),
  cowboy: () => ({ top: 'vest', tc: 0x7a5538, under: 0xb0564a, sleeve: 1, bot: 'pants', bc: 0x5b7ba0, shoe: 0x6a4630, boot: 0x6a4630, hat: 'cowboy', hc: 0xb08357, acc: ['neckerchief', 'belt'], tie: 0xd8452f, beardM: 'handlebar', prop: 'lasso' }),
  surfer: r => ({ top: 'wetsuit', tc: 0x2b3444, stripe: p1(r, [0x2bb0a0, 0xe2553d, 0xeaa62b]), sleeve: 0.6, bot: 'pants', bc: 0x2b3444, shoe: null, acc: [], hairF: 'long', hairM: 'shaggy', hairC: 0xe0b366, prop: 'surfboard' }),
  host1: () => ({ top: 'blazer', tc: 0xb4553f, under: 0xf4efe6, sleeve: 1, bot: 'pants', bc: 0x3a3840, shoe: 0x231f20, acc: ['necklace'] }),
  host2: () => ({ ...SUIT(0x2f5a5e, 0xf3d58a), prop: null }),
  director_man: () => ({ top: 'blazer', tc: 0x2f2d35, under: 0x26242a, turtle: true, sleeve: 1, bot: 'pants', bc: 0x3a3840, shoe: 0x231f20, hat: 'dirberet', hc: 0x26242a, acc: ['scarf', 'whitehair'], scarf: 0xb34b40, glasses: 'round', beardM: 'goatee', prop: 'megaphone' }),
};
// Hobbies and stages: outfits that no archetype has.
const PLAYS = {
  team: (r, f, c) => ({ top: 'tee', tc: c ?? 0xb0453a, sleeve: 0.55, bot: 'shorts', bc: PAL.white, shoe: 0x33302f, sock: c ?? 0xb0453a, acc: ['number'] }),
  tennis: (r, f, c) => ({ top: 'polo', tc: PAL.white, sleeve: 0.45, ...(f ? { bot: 'none', skirt: 0.26, sc: PAL.white } : { bot: 'shorts', bc: PAL.white }), shoe: PAL.white, hat: 'headband', hc: c ?? 0x3f9f7a, acc: [] }),
  magic: (r, f, c) => ({ ...SUIT(0x2c2433, c ?? 0xb0342c), hat: 'tophat', hc: 0x2c2433, acc: ['bowtie', 'cape'], cape: c ?? 0x8a2f44 }),
  theatre: (r, f, c) => f ? { top: 'gown', tc: c ?? 0x7d5a96, sleeve: 0.5, bot: 'none', skirt: 0.95, flare: 2, sc: c ?? 0x7d5a96, shoe: 0x4a352b, acc: ['ruff'], hat: 'crown', hc: 0xe5b84a } : { top: 'blazer', tc: c ?? 0x7a3440, under: PAL.cream, sleeve: 1, bot: 'shorts', bc: 0xd9a441, legs: PAL.cream, shoe: 0x4a352b, acc: ['ruff', 'cape'], cape: 0x3f4f74, hat: 'crown', hc: 0xe5b84a },
  biker: (r, f, c) => ({ top: 'jacket', jk: 'leather', tc: 0x2a2729, under: c ?? 0x8a3f38, sleeve: 1, bot: 'pants', bc: 0x3b3c44, shoe: 0x231f20, boot: 0x231f20, glove: 0x231f20, acc: ['chain'], hat: 'helmet', hc: c ?? 0xb0453a }),
};
const SPECIAL = {
  pyjama: (r, f, c0, c = c0 != null && peach(c0) ? 0x6f93b8 : c0) => ({ top: 'pyjama', tc: c ? mixHex(c, 0xffffff, 0.35) : 0xa9bfd0, stripe: PAL.white, sleeve: 1, bot: 'pants', bc: c ? mixHex(c, 0xffffff, 0.35) : 0xa9bfd0, shoe: null, slipper: c ?? 0xc97b5a, acc: [] }),
  towel: (r, f, c) => ({ top: 'bathrobe', tc: PAL.white, stripe: c ?? 0x9cc9dd, sleeve: 1, bot: 'none', skirt: 0.55, sc: PAL.white, shoe: null, slipper: c ?? 0x9cc9dd, acc: [] }),
  swim: (r, f, c) => ({ top: f ? 'onepiece' : 'tank', tc: c ?? 0x4f9fb0, sleeve: 0, bot: 'shorts', bc: c ? mixHex(c, 0x23252e, 0.3) : 0x5b7fa6, shoe: null, acc: [] }),
  patient: (r, f, c) => ({ top: 'patient', tc: 0xc3dbe2, stripe: 0x8fb6c4, sleeve: 0.5, bot: 'none', skirt: 0.55, sc: 0xc3dbe2, shoe: null, slipper: c ?? 0xc3dbe2, acc: ['wristband'] }),
  graduate: (r, f, c) => ({ top: 'robe', tc: 0x2b3148, sleeve: 1, wide: true, bot: 'pants', bc: 0x2b3148, skirt: 0.8, sc: 0x2b3148, shoe: 0x2a2422, hat: 'mortar', hc: 0x2b3148, acc: ['stole'], stole: c ?? PAL.mustard, prop: 'scroll' }),
  sport: (r, f, c) => ({ top: f ? 'tank' : 'tee', tc: c ?? 0x7f93a6, sleeve: f ? 0 : 0.4, bot: 'shorts', bc: 0x3a3d4c, legs: f ? 0x3a3d4c : null, shoe: PAL.white, hat: 'headband', hc: c ?? PAL.white, acc: [] }),
  party: (r, f, c) => ({ hat: 'party', hc: c ?? 0x7d5a96 }),
  inmate: () => ({ top: 'pyjama', tc: 0xe08a45, sleeve: 0.5, bot: 'pants', bc: 0xe08a45, shoe: PAL.white, acc: [] }),
  formal: (r, f, c) => f ? { top: 'gown', tc: c ?? p1(r, [0x7a3440, 0x4f6b8a, 0x6d5a86, 0x4d7a66]), sleeve: 0, bot: 'none', skirt: 0.9, sc: c ?? 0x7a3440, shoe: PAL.white, acc: ['necklace'] } : { ...SUIT(p1(r, [0x3b4256, 0x4c4640, 0x35403c])), tie: c ?? p1(r, [0x7a3440, 0x4f8f8f]) },
};

/** Occasion from scene id + location. */
function occasion(scene = '', loc = '') {
  const s = `${scene} ${loc}`;
  const is = re => re.test(s);
  const at = re => re.test(loc);
  if (is(/graduat/)) return 'graduate';
  if (is(/surf(ing|_)/)) return 'surf'; if (is(/beekeep|_bees|beehive/)) return 'bees'; if (is(/motorbike|motorcycle/)) return 'biker'; if (is(/pottery/)) return 'potter'; if (is(/climb/)) return 'climb'; if (is(/tennis/)) return 'tennis'; if (is(/football|soccer|basketball/) && !at(/^stadium$/)) return 'team'; if (is(/magic_|_magic/)) return 'magic';
  if (is(/theatre_(show|play|rehears|stage|perform)|hobby_theatre|on_stage/)) return 'theatre'; if (is(/ballet|dance_(class|lesson|studio|practice)/) || at(/^dance_studio$/)) return 'dance'; if (is(/cycl(e|ing)|_bikes?\b|bike_|biking/)) return 'bike'; if (is(/yoga/)) return 'sport'; if (is(/(^|_)ski(ing|_|\b)|ski_slope|snowboard/)) return 'ski';
  if (is(/\bwedding_(?!anniv)/)) return 'wedding';
  if (is(/funeral|visit_grave|cemetery/)) return 'funeral';
  if (/^work_|_job\b|at_work|after_work|promotion|fired_|career_change|big_project|workplace|burnout|start_business|business_clos|retirement_last|job_interview|to_work|drive_home|walk_home|bus_home/.test(scene)) return 'work';
  if (is(/\bprom_|gala|award|anniversary|casino_night|final_bow/)) return 'formal';
  if (is(/trick_or_treat/)) return 'costume';
  if (is(/swim|\bbeach|pool|hot_spring|snorkel/) && !is(/deck|beach_walk_winter/)) return 'swim';
  if (is(/bathroom_morning|brush_teeth|_bath\b|shower/)) return 'towel';
  if (is(/hospital_(stay|round|visitors|meal)|sleep_hospital|surgery|heart_attack|\bstroke/)) return 'patient';
  if (is(/child_delivery|child_first_hold|childbirth/)) return 'birth';
  if (!at(/school/) && is(/\bsleep|insomnia|wake_up|rest_in_bed|\bnap\b|_nap\b|\bsick_|home_sick|read_evening|night_(feeding|with)|bad_dream|stare_at|depression_day|cartoons/)) return 'pyjama';
  if (is(/exercise|gym_|_gym|marathon|_jog|sports_win|team_practice|hobby_running|physio|recess_indoor/) || at(/^gym$/)) return 'sport';
  if (is(/arrested|prison|jail/)) return 'inmate';
  if (is(/birthday|new_year_countdown/)) return 'party';
  if (is(/dorm/)) return 'casual';
  if (is(/school|kindergarten|college|exam_(hall|results)|walk_to_campus|detention|drama_club/) && !is(/reunion|science_fair/)) return 'school';
  if (is(/\bcook_|_cook|make_breakfast|pack_lunch|wash_dishes|bak(e|ing)_|pancakes|barbecue|hobby_cooking|hobby_woodwork|fix_something/)) return 'cook';
  if (is(/hobby_painting|art_class/)) return 'paint';
  if (is(/_ski\b|sledding|snowman|shovel_snow/)) return 'snow';
  if (at(/mountain|campsite/) || is(/hike|camping/)) return 'hike';
  if (is(/^garden |mow_lawn|care_garden/)) return 'garden';
  if (!scene && at(/office|restaurant_kitchen|farm|factory|workshop|store|studio|newsroom|salon|job_site/)) return 'work';
  return 'casual';
}
const outside = (s, l) => !/car\b|bus\b|transit/.test(l) && /street|city_square|pier|harbour|ski_slope|desert|river|allotment|\bboat|bike_path|lighthouse|countryside|balcony|treehouse|\bmarket|beach|hike|picnic|barbecue|neighbou?rhood|park|yard|playground|cemetery|forest|campsite|mountain|lake|festival|zoo|train_station|gas_station|abroad|stadium|amusement|rooftop|farm|job_site|evening_walk|walk_/.test(`${s} ${l}`);

const SCENE_JOB = [[/clinic/, 'doctor'], [/nurse_|ward/, 'nurse'], [/teach|lecture|grade_/, 'teacher'], [/lab_bench/, 'scientist'], [/kitchen/, 'chef'], [/barista/, 'barista'], [/wait_tables/, 'waiter'], [/hair|salon|barber/, 'barber'], [/bak(e|ing|er)/, 'baker'], [/post_|mail/, 'postman'], [/deliver/, 'delivery_rider'], [/clean|mop/, 'cleaner'], [/pottery/, 'potter'], [/fire_/, 'firefighter'], [/vet_/, 'vet'], [/dentist|dental/, 'dentist'], [/customer|stock|checkout/, 'shopkeeper'], [/drive_route/, 'driver'],
  [/physical|site|beams|carpentry/, 'builder'], [/repair|sort_tools|assembly|machine/, 'mechanic'], [/farm|plant_nursery/, 'farmer'], [/creative|sketch/, 'artist'], [/record|rehearsal/, 'musician'], [/court|bank|news_desk|hotel_desk/, 'executive'], [/library/, 'librarian']];
function jobOutfit(cat, tier, occupation, loc, r, fem, scene) {
  const byScene = /^work_/.test(scene) && SCENE_JOB.find(([re]) => re.test(scene)); if (byScene) return WORK[byScene[1]](r, fem);
  const o = String(occupation || '').toLowerCase().replace(/[\s-]+/g, '_'), L = String(loc || '');
  if (WORK[o] && !/^(baby|child)/.test(o)) return WORK[o](r, fem);
  const hit = [[/dentist|dental|orthodon/, 'dentist'], [/\bvet|veterin/, 'vet'], [/paramedic|ambulance/, 'paramedic'], [/baker|pastry/, 'baker'], [/barber|hairdress|stylist/, 'barber'], [/post(al|man|_)|mail/, 'postman'], [/fisher/, 'fisherman'], [/sailor|captain|ferry|deckhand/, 'sailor'], [/soldier|army|military/, 'soldier'], [/clean|janitor|housekeep/, 'cleaner'], [/courier|deliver/, 'delivery_rider'], [/dancer|choreograph/, 'dancer'], [/singer|vocal/, 'singer'], [/astronom/, 'astronomer'], [/potter|cerami/, 'potter'], [/ski_instr/, 'skier'], [/influenc|streamer/, 'influencer'], [/monk/, 'monk'], [/bee/, 'beekeeper'],
    [/doctor|surgeon/, 'doctor'], [/nurse|care/, 'nurse'], [/teach|professor|tutor/, 'teacher'], [/chef|cook|baker/, 'chef'], [/wait/, 'waiter'], [/barista|barten/, 'barista'],
    [/build|construct|carpent|plumb|electric|weld|roof|mason|brick/, 'builder'], [/mechanic|machinist|printer/, 'mechanic'], [/farm|garden/, 'farmer'], [/shop|cashier|retail|clerk|store/, 'shopkeeper'], [/police|officer|detective/, 'police'], [/fire/, 'firefighter'],
    [/judge/, 'judge'], [/priest|pastor|rabbi/, 'priest'], [/music|sing/, 'musician'], [/paint|artist|sculpt|illustr|potter|design|photog|actor/, 'artist'], [/athlet|player/, 'athlete'], [/coach|trainer/, 'coach'], [/scien|research|chemist|pharma|lab/, 'scientist'],
    [/librar/, 'librarian'], [/pilot/, 'pilot'], [/flight|steward/, 'flight_attendant'], [/driver|courier|postal/, 'driver'], [/guard|security/, 'security'], [/ceo|director|executive|lawyer|bank/, 'executive'], [/account|editor|journal|writer|office|manager|programmer|analyst|admin/, 'office_worker']].find(([re]) => re.test(o));
  if (hit) return WORK[hit[1]](r, fem);
  const at = [[/restaurant_kitchen/, 'chef'], [/farm/, 'farmer'], [/bakery/, 'baker'], [/barber/, 'barber'], [/post_office/, 'postman'], [/^vet$/, 'vet'], [/dentist/, 'dentist'], [/fire_station/, 'firefighter'], [/^market/, 'market_seller'], [/mechanic/, 'mechanic'], [/job_site|factory|warehouse/, 'builder'], [/workshop/, 'mechanic'], [/store|supermarket|bookshop/, 'shopkeeper'], [/hospital|doctor/, 'doctor'], [/lab/, 'scientist'], [/class/, 'teacher'], [/cafe|cafeteria/, 'barista'], [/studio/, 'artist']].find(([re]) => re.test(L));
  const c = { service: 1, professional: 2, trade: 3, creative: 4 }[cat] ?? cat;
  if (at && c !== 2) return WORK[at[1]](r, fem);
  if (tier >= 4) return WORK.executive(r, fem);
  return WORK[{ 1: 'shopkeeper', 2: 'office_worker', 3: 'mechanic', 4: 'artist' }[c] || 'office_worker'](r, fem);
}

function dress({ r, age, fem, scene, location, season, weather, temp, hi, wind, precip, snowDepth, night, accent = null, wealth = 50, employed, cat, tier, occupation, retired, spouse, main, st, hobby }) {
  let occ = occasion(scene, location), base = casual(r, age, fem, { season, hi, accent, wealth, st, hobby }), o = base;
  const adult = age >= 16, air = { season, weather, temp, wind, precip, snowDepth, age, accent, night: night ?? /night|evening|star|dark/.test(scene) }, open = outside(scene, location);
  if (age < 1.6) return base;
  if (occ === 'work') o = adult && !retired && (employed || occupation || /interview/.test(scene)) ? jobOutfit(/interview/.test(scene) ? 2 : cat, tier, /interview/.test(scene) ? '' : occupation, location, r, fem, scene) : base;
  else if (occ === 'wedding') o = (main || spouse) && adult ? WORK[fem ? 'bride' : 'groom'](r, fem) : SPECIAL.formal(r, fem, accent);
  else if (occ === 'funeral') o = WORK.mourner(r, fem);
  else if (occ === 'graduate') o = (main ? !/child_grad/.test(scene) : /child_grad/.test(scene) && age < 27) && age > 14 ? SPECIAL.graduate(r, fem, accent) : SPECIAL.formal(r, fem, accent);
  else if (occ === 'patient') o = main ? SPECIAL.patient(r, fem, accent) : base;
  else if (occ === 'birth') o = main && fem && adult ? SPECIAL.patient(r, fem, accent) : base;
  else if (occ === 'costume') o = age < 14 ? WORK[p1(r, ['clown', 'firefighter', 'pilot', 'chef', 'police'])](r, fem) : base;
  else if (occ === 'paint') o = age > 11 ? { ...WORK.artist(r, fem), prop: null } : { ...base, apron: PAL.cream };
  else if (occ === 'snow') o = outdoors(base, st, { ...air, temp: min(temp ?? -2, 2), snowDepth: 10 });
  else if (occ === 'ski') { const k = WORK.skier(r); o = { ...k, tc: accent ?? st.fav, hc: st.fav2, prop: null }; }
  else if (occ === 'surf') o = { ...WORK.surfer(r), stripe: accent ?? st.fav, prop: null, hairC: null, hairF: null, hairM: null };
  else if (occ === 'bees') o = { ...WORK.beekeeper(), prop: null };
  else if (occ === 'potter') o = { ...base, apron: 0xa9765a, sleeve: min(base.sleeve, 0.6), acc: [...base.acc, 'clay'], prop: null };
  else if (occ === 'climb') o = { ...WORK.climber(r, fem), tc: accent ?? st.fav, prop: null, hairF: null };
  else if (occ === 'dance') o = age > 60 ? SPECIAL.sport(r, fem, accent) : { ...WORK.dancer(r, fem), ...(accent ? { tc: accent } : {}), prop: null, hairF: null };
  else if (occ === 'bike') o = { ...base, hat: 'bikehelmet', hc: accent ?? st.fav2, ...(base.skirt > 0.5 ? { skirt: 0.42 } : {}), ...(/hobby|race|ride_out/.test(scene) && age > 15 ? { ...WORK.cyclist(r), tc: accent ?? st.fav, prop: null, glasses: null, hc: st.fav2 } : {}) };
  else if (PLAYS[occ]) o = PLAYS[occ](r, fem, accent);
  else if (occ === 'inmate') o = main ? SPECIAL.inmate() : base;
  else if (occ === 'party') o = { ...base, ...SPECIAL.party(r, fem, accent) };
  else if (occ === 'school') o = main || age < 19 ? { ...base, acc: [...base.acc, 'backpack'], bag: accent ? mixHex(accent, 0x23252e, 0.45) : p1(r, [PAL.mustard, PAL.teal, PAL.clay]), prop: age > 11 ? 'books' : null } : base;
  else if (occ === 'cook') o = { ...base, apron: accent ? PAL.cream : 0xc97b5a };
  else if (occ === 'garden') o = { ...base, hat: 'straw', hc: 0xe0bd6e, apron: 0x6f8b57 };
  else if (occ === 'hike') o = { ...WORK.hiker(r, fem), ...(accent ? { tc: accent } : {}) };
  else if (occ === 'swim') o = { ...SPECIAL.swim(r, fem, accent), ...(fem && r() < 0.6 ? { hat: 'sunhat', hc: 0xe6cc91 } : {}) };
  else if (SPECIAL[occ]) o = SPECIAL[occ](r, fem, accent);
  if (open) { if (['casual', 'school', 'party', 'bike'].includes(occ) || (['garden', 'cook', 'formal', 'funeral', 'paint'].includes(occ)) || (occ === 'work' && /_to_work|_home$/.test(scene))) { const hat = o.hat; o = outdoors(o, st, air); if (occ === 'bike') o.hat = hat; if (occ === 'funeral') { if (o.coat != null) o.coat = 0x2c2a31; o.scarf = 0x3b3840; if (o.glasses === 'shades') o.sad = true; } } else if (['work', 'hike', 'sport', 'team'].includes(occ)) o = outdoors(o, st, { ...air, uniform: true }); }
  else if (/ice_rink|skating/.test(`${scene} ${location}`)) o = { ...o, acc: [...o.acc, 'scarf'], scarf: st.scarf, glove: st.fav2, sleeve: 1, hat: o.hat ?? 'beanie', hc: o.hc ?? st.knit };
  if (['casual', 'work', 'formal', 'cook'].includes(occ) && age > 13) o = sign(o, st, occ);
  return { ...o };
}

/** The one thing this person is always seen with. */
function sign(o, st, occ) {
  const add = a => ({ ...o, acc: o.acc.includes(a) ? o.acc : [...o.acc, a] }), plain = ['tee', 'shirt', 'polo', 'plaid', 'hawaii'].includes(o.top);
  switch (st.sig) {
    case 'watch': return add('watch'); case 'necklace': return o.tie == null && !['suit', 'uniform'].includes(o.top) ? add('necklace') : o;
    case 'brooch': return o.coat == null && ['cardigan', 'sweater', 'dress', 'blazer', 'suit', 'shirt'].includes(o.top) ? { ...add('brooch'), brooch: st.sigCol } : o;
    case 'suspenders': return occ === 'casual' && plain && o.bot !== 'none' ? { ...add('suspenders'), susp: st.sigCol } : o;
    case 'shoes': return occ === 'casual' && o.shoe != null && !o.boot ? { ...o, shoe: st.sigCol } : o;
    case 'necktie': return occ === 'casual' && ['shirt', 'vestknit', 'cardigan'].includes(o.top) ? { ...add('tie'), tie: st.sigCol } : o;
    case 'hat': return occ === 'casual' && !o.hat ? { ...o, hat: st.sunHat === 'sunhat' || st.sunHat === 'straw' ? 'flatcap' : st.sunHat, hc: st.fav2 } : o;
  } return o;
}

// ─── specs ───────────────────────────────────────────────────────────────────

const F_HAIR = [['long', 'ponytail', 'bob', 'pixie', 'braid', 'halfup', 'fringebob', 'sidebraid', 'spacebuns'], ['wavy', 'bun', 'bob', 'pigtails', 'long', 'halfup', 'crownbraid', 'fringebob'], ['curly', 'ponytail', 'curlybob', 'topknot', 'longcurly', 'halfup'], ['afro', 'puffs', 'dreads', 'curlybob', 'cornrows', 'longcurly', 'topknot']];
const M_HAIR = [['short', 'sidepart', 'spiky', 'curtain', 'undercut', 'bowl', 'slick', 'mullet'], ['quiff', 'sidepart', 'short', 'shaggy', 'undercut', 'manbun', 'slick'], ['curly', 'short', 'quiff', 'shaggy', 'undercut', 'longcurly', 'mullet'], ['buzz', 'afro', 'flattop', 'dreads', 'cornrows', 'fauxhawk']];
const YOUNG_CUTS = new Set(['spacebuns', 'mullet', 'undercut', 'bowl', 'fauxhawk', 'manbun', 'pigtails', 'spiky']), LATE = { spacebuns: 'bob', mullet: 'short', undercut: 'sidepart', bowl: 'short', fauxhawk: 'buzz', manbun: 'slick', pigtails: 'bob', spiky: 'short' };
/** A cut lasts about nine years. Lines of age move in one by one. */
function hairFor(g, seed, age, fem) {
  const t = min(3, floor(g.curl * 3.99)), era = floor((age + noise(seed, 60) * 9) / 9), pick = a => a[floor(noise(seed, 61 + era) * a.length)];
  if (age < 1.3) return 'tuft';
  if (!fem && age > 30 && g.bald > 0.5) { const lost = (age - 30) / (72 - g.bald * 34); if (lost > 1.05) return 'bald'; if (lost > 0.6) return 'balding'; if (lost > 0.28) return 'receding'; }
  if (fem && age > 66) return pick(g.curl > 0.35 ? ['perm', 'perm', 'curlybob', 'bun'] : ['bun', 'pixie', 'bob', 'crownbraid']);
  if (age < 12 && noise(seed, 59 + era) < 0.5) return fem ? (t > 2 ? 'puffs' : 'pigtails') : t > 1 ? 'curly' : 'bowl';
  const h = pick((fem ? F_HAIR : M_HAIR)[t]); return age > 42 && YOUNG_CUTS.has(h) ? LATE[h] : h;
}
const DYES = [0xd64f7c, 0x3f9f97, 0x7d5a96, 0x3f7fc4, 0xe2553d];
function baseSpec(g, r, { age, sex, seed, accent = null, state = null, had = null, day = 0 }) {
  const fem = !sex, greyStart = 32 + g.grey * 24, grey = clamp((age - greyStart) / 26), N = k => noise(seed, k), st = styleOf(seed, accent);
  const hc = hairHex(g.dark, g.red), era = floor(age / 7), since = id => had?.[id] == null || had[id] > day ? Infinity : day - had[id];
  const dyed = age > 14 && age < 40 && st.taste === 'edgy' && noise(seed, 90 + era) < 0.45 ? DYES[floor(N(91) * 5)] : age > 68 && fem && N(92) < 0.12 ? 0xc9b9d8 : fem && age > 42 && age < 66 && N(93) < 0.45 ? hc : null;
  const s = {
    seed: seed | 0, age, sex, genes: g, style: st, skin: skinOf(g), eye: eyeOf(g), eye2: N(94) < 0.008 ? eyeOf({ ...g, eye: (g.eye + 2) % 4 }) : null,
    hair: { style: hairFor(g, seed, age, fem), color: dyed ?? mixHex(hc, 0xdad5cb, grey * grey * 0.4 + grey * 0.55), temple: mixHex(hc, 0xdad5cb, clamp((age - greyStart + 7) / 20) * 0.92) }, baseHair: hc, grey,
    beard: !fem && age > 21 && N(95) < 0.42 ? (a => a[floor(noise(seed, 96 + floor(age / 12)) * a.length)])(age > 55 ? ['full', 'moustache', 'full', 'long', 'chops', 'goatee'] : ['stubble', 'full', 'moustache', 'goatee', 'stubble', 'handlebar', 'chops']) : null,
    glasses: N(97) < (age > 45 ? 0.5 : age > 7 ? 0.16 : 0) ? (a => a[floor(N(98) * a.length)])(age > 58 ? ['round', 'square', 'halfmoon', 'browline'] : fem ? ['round', 'square', 'cateye'] : ['round', 'square', 'browline', 'aviator']) : null,
    build: clamp(g.build * 0.8 + 0.1 + (N(99) - 0.5) * 0.24 + (age > 35 && age < 75 ? 0.12 : 0)), frame: [lerp(0.93, 1.09, N(100)), lerp(0.93, 1.1, N(101))], cane: age >= 80 || (age > 74 && g.build > 0.6),
    vitiligo: N(102) < 0.022, hearing: (age > 66 && N(103) < 0.24) || N(103) < 0.014, braces: age > 10.5 && age < 16 && N(104) < 0.26, mole: N(105) < 0.24 ? 1 + floor(N(106) * 6) : 0, scar: N(107) < 0.03,
    tattoo: age > 19 && N(108) < (st.taste === 'edgy' ? 0.6 : 0.13) ? 1 + floor(N(109) * 3) : 0, earrings: age > 6 && (st.sig === 'earrings' || (fem ? N(110) < 0.4 : N(110) < 0.06)), mobility: null,
  };
  if (age > 17) s.veil = fem ? (N(114) < 0.035 ? 'hijab' : null) : N(114) < 0.015 ? 'turban' : N(114) < 0.03 ? 'kippah' : null;
  if (N(111) < 0.007 && age > 4) s.mobility = 'wheelchair'; else if (N(111) < 0.014 && age > 6) s.mobility = 'prosthetic'; else if (age > 82 && N(112) < 0.16) s.mobility = 'wheelchair';
  if (state?.disabled && age > 4) { s.mobility = N(113) < 0.36 ? 'wheelchair' : N(113) < 0.62 ? 'prosthetic' : 'cane'; if (s.mobility === 'cane') s.cane = true; }
  if (had) { if (since('tattoo') < 1e6) s.tattoo ||= 1 + floor(N(109) * 3); if (since('hearing_aid') < 1e6) s.hearing = true; if (since('braces') < 800) s.braces = true; if (since('got_glasses') < 1e6 || since('reading_glasses') < 1e6) s.glasses ??= 'round'; if (since('broken_bone') < 45) s.cast = true; if (since('bad_haircut') < 45) s.badCut = true; }
  return s;
}
/** 0-1: how far along, when a child of the family is on the way. */
function expecting(id, day, people, star) {
  if (!people?.values) return 0; let best = 0;
  for (const c of people.values()) if (c.birthDay > day && c.birthDay - day < 200 && /^child_/.test(c.id) && !c.adopted && (star || c.otherParentId === id || c.parentId === id)) best = max(best, 1 - (c.birthDay - day) / 200);
  return best;
}
function carryOn(s, o) { // the drink in the hand and the game on the table follow the place and the person
  const { scene, location } = o, w = `${scene} ${location}`, n = noise(s.seed, 120), A = s.age;
  s.drink = A < 4 ? 'juice' : A < 14 ? (n < 0.5 ? 'juice' : 'water') : /bar|pub|rooftop|stadium|festival/.test(w) ? (n < 0.6 ? 'beer' : 'wine') : /restaurant|dinner|date|wedding|anniv|gala|new_year/.test(w) && A > 17 ? (n < 0.7 ? 'wine' : 'glass') : /gym|exercise|beach|summer/.test(w) ? 'water' : /tea|care_/.test(w) || n < 0.35 ? 'teacup' : n < 0.45 ? 'glass' : 'mug';
  s.play = /chess|board|draughts/.test(w) ? 'board' : /card|bingo|casino|game_night|poker/.test(w) ? 'cards' : /gam(e|ing)|arcade|console/.test(w) || A < 45 ? 'gamepad' : 'cards';
}

/** The star. Constant through life: one accent colour, and a cowlick that never lies flat. */
export function specForProtagonist({ masterSeed = 1, traits = {}, day = 0, state = {}, scene = '', location, season, weather, temp, hi, wind, precip, snowDepth, night, had, people, age } = {}) {
  const sc = sceneInfo(scene, location), A = age ?? state.age ?? day / 365.25, sex = traits.sex ?? 1;
  const g = familyGenes(masterSeed, 'self', people), look = makeRng(masterSeed, 430000), r = makeRng(masterSeed, 440000 + floor(day));
  const accent = ACCENTS[floor(look() * ACCENTS.length)], s = baseSpec(g, r, { age: A, sex, seed: masterSeed, accent, state, had, day });
  const signature = (sex ? ['shaggy', 'quiff', 'curly', 'afro'] : ['bob', 'wavy', 'curlybob', 'afro'])[min(3, floor(g.curl * 3.99))];
  s.hair.style = A < 1.3 ? 'tuft' : A > 72 && sex && g.bald > 0.5 ? 'balding' : s.badCut ? 'bowl' : signature; s.hair.color = mixHex(s.baseHair, 0xdad5cb, s.grey * 0.95);
  s.cowlick = true; s.beard = sex && A > 45 && look() < 0.4 ? 'moustache' : null; if (A < 40 && had?.got_glasses == null) s.glasses = null;
  s.accent = accent; s.protagonist = true; s.veil = null; s.vitiligo = s.scar = false; if (!state.disabled) { s.mobility = A > 82 ? s.mobility : null; } if (had) { if (had.tattoo == null) s.tattoo = 0; if (had.braces == null) s.braces = false; }
  if (state.fitness != null) s.build = clamp(s.build + (45 - state.fitness) / 160);
  if (!sex && A > 15) s.bump = expecting('self', day, people, true);
  s.outfit = dress({ r, age: A, fem: !sex, ...sc, season: season ?? seasonOf(day), weather, temp, hi, wind, precip, snowDepth, night, accent, wealth: state.wealthLevel, employed: state.employed, cat: state.jobCategory, tier: state.jobTier, retired: state.retired, occupation: state.occupation, main: true, st: s.style, hobby: (state.hobbySkill ?? 50) > 20 ? HOBBIES[state.hobby] : '' });
  carryOn(s, sc);
  // the accent is always somewhere
  const o = s.outfit;
  if (o.glasses && o.glasses !== 'goggles') s.glasses = o.glasses;
  if (o.shoe != null && !o.boot) o.shoe = accent; if (o.top === 'gown' && o.tc !== accent) o.stripe = accent;
  if (o.tie != null && !/bride|judge/.test(o.top)) o.tie = accent;
  // Nothing that looks like bare skin from across the room.
  if (/pyjama|sweater|tee|cardigan|longsleeve|suit/.test(o.top) && far(o.tc, s.skin) < 0.24) { const c = [0x6f93b8, 0x5f8f8a, 0x8a6b9e][(masterSeed >>> 0) % 3] ?? 0x6f93b8; if (o.bc === o.tc) o.bc = c; o.tc = c; }
  if (o.bot === 'pants' && far(o.bc, s.skin) < 0.16) o.bc = 0x4f5a6b;
  if (o.tc !== accent && o.sc !== accent && o.under !== accent && A >= 1.6 && o.tie == null && o.stole == null && !o.acc.includes('scarf') && !/gown|swim|onepiece|tank|pyjama|bathrobe|patient|wetsuit|none/.test(o.top)) { o.acc = [...o.acc, 'neckerchief']; o.tie = accent; }
  if (state.health < 25 && A > 60) s.cane = true;
  if (state.wealthLevel < 12 && A > 5) o.patch = true;
  return s;
}
const seasonOf = day => floor(((((day % 365) + 365) % 365 + 31) % 365) / 91.3);
function sceneInfo(scene, location) {
  if (scene && typeof scene === 'object') return { scene: String(scene.sceneId ?? scene.id ?? ''), location: location ?? scene.location ?? '' };
  return { scene: String(scene ?? ''), location: String(location ?? '') };
}

export function specForPerson(person, day = 0, { scene = '', masterSeed, location, season, weather, temp, hi, wind, precip, snowDepth, night, people, state = {} } = {}) {
  const id = String(person.id ?? person.role ?? 'friend'), role = String(person.role ?? id), sc = sceneInfo(scene, location);
  if (/^pet/.test(role) || person.species) return { kind: 'pet', species: person.species ?? 'dog', seed: person.seed | 0 };
  const sex = /mother|wife|aunt|sister/.test(role) ? 0 : /father|husband|uncle|brother/.test(role) ? 1 : person.sex ?? 0;
  const kin = masterSeed != null && /mother|father|sibling|child/.test(id);
  const g = kin ? familyGenes(masterSeed, id, people) : rawGenes(person.seed, person);
  const age = clamp((day - (person.birthDay ?? day - 11000)) / 365.25, 0, 104);
  const r = makeRng(person.seed | 0, 440000 + floor(day)), s = baseSpec(g, r, { age, sex, seed: person.seed | 0 });
  if (!sex && age > 15 && /spouse|partner/.test(role)) s.bump = expecting(id, day, people);
  if (!sex && age > 17 && age < 44 && /sibling|friend|cowork|child/.test(role)) { const w = floor(day / 280); if (noise(person.seed, 7000 + w) < 0.035) s.bump = (day / 280 - w) ** 0.8; }
  if (kin) s.veil = null;
  const occ = person.occupation?.id ?? person.occupation?.name ?? person.occupation;
  s.outfit = dress({ r, age, fem: !sex, ...sc, season: season ?? seasonOf(day), weather, temp, hi, wind, precip, snowDepth, night, wealth: /cowork|rival|boss|mentor/.test(role) ? 20 + noise(person.seed, 121) * 75 : state.wealthLevel, st: s.style, hobby: person.hobby ? (typeof person.hobby === 'number' ? HOBBIES[person.hobby] : person.hobby) : HOBBIES[floor(noise(person.seed, 122) * HOBBIES.length)], occupation: occ, employed: /cowork|rival|mentor|boss/.test(role), cat: state.jobCategory, tier: state.jobTier, retired: age > 67, spouse: /spouse|partner/.test(role) });
  applyOutfitLook(s); carryOn(s, sc); return s;
}

const UNDRESSED = new Set(['swimmer', 'beachgoer', 'surfer', 'lifeguard', 'bride', 'groom', 'dancer', 'skier', 'fisherman', 'firefighter', 'judge']), CIVIL = new Set(['child', 'teen', 'adult', 'elder', 'student', 'office_worker', 'executive', 'teacher', 'librarian', 'hippie', 'punk', 'goth', 'influencer', 'knitter', 'mourner', 'tourist', 'gamer', 'artist', 'musician']);
/** wear (optional): the same weather and place fields as for the others, so that passers-by dress for the day. */
const HOSTS = { host1: 107, host2: 115 };      // Dot and Gus always have the same face
/** who (optional, see town.js): { seed, age, sex } of somebody who exists. */
export function specForExtra(archetype = 'adult', rng = makeRng(1, 1), wear = null, who = null) {
  const r = rng, drawn = floor(r() * 2 ** 31), seed = who?.seed ?? HOSTS[archetype] ?? drawn, g = rawGenes(seed);
  const [lo, hi] = { baby: [0.35, 0.9], toddler: [1.6, 3], child: [5, 11], teen: [14, 17.9], elder: [70, 88], student: [15, 22], athlete: [20, 30], punk: [18, 30], goth: [17, 28], gamer: [16, 28], judge: [55, 70], director_man: [58, 66], host1: [46, 47], host2: [62, 63], executive: [42, 60], priest: [48, 70], librarian: [40, 64], bride: [24, 34], groom: [24, 36], lifeguard: [20, 30], hippie: [24, 50], knitter: [58, 82], fisherman: [42, 68], swimmer: [18, 40], dancer: [18, 32], surfer: [18, 34], skier: [18, 48], influencer: [19, 29], delivery_rider: [19, 34], soldier: [20, 38], climber: [20, 42], cyclist: [22, 55], monk: [30, 70], barber: [30, 58] }[archetype] || [24, 58];
  const luck = r(), coin = ['bride', 'host1', 'groom', 'director_man', 'host2'].includes(archetype) ? 0 : r(), age = who?.age ?? lerp(lo, hi, luck), sex = who?.sex ?? (archetype === 'bride' || archetype === 'host1' ? 0 : ['groom', 'director_man', 'host2'].includes(archetype) ? 1 : coin < 0.5 ? 0 : 1);
  const s = baseSpec(g, r, { age, sex, seed });
  s.archetype = archetype;
  s.outfit = WORK[archetype] ? WORK[archetype](r, !sex) : casual(r, age, !sex, { season: wear?.season ?? 1, hi: wear?.hi, st: s.style, wealth: 15 + noise(seed, 121) * 80, hobby: HOBBIES[floor(noise(seed, 122) * HOBBIES.length)] });
  if (archetype === 'child') s.outfit.prop = p1(r, ['teddy', 'lollipop', 'kite', null]);
  if (archetype === 'toddler') s.outfit.prop = 'teddy';
  if (archetype === 'teen') s.outfit.prop = 'skateboard';
  if (archetype === 'adult') s.outfit.prop = p1(r, [null, 'bag', 'cup', null]);
  if (archetype === 'elder' && s.mobility !== 'wheelchair') s.cane = true;
  if (archetype === 'baby') s.outfit.prop = null;
  if (/athlete|jogger|climber|skier|surfer|firefighter|soldier|dancer|cyclist|swimmer/.test(archetype)) { s.mobility = s.mobility === 'wheelchair' ? null : s.mobility; s.build = min(s.build, 0.55); }
  const sc = sceneInfo(wear?.scene, wear?.location);
  if (wear && age > 1.6 && outside(sc.scene, sc.location) && !UNDRESSED.has(archetype)) { const p = s.outfit.prop; s.outfit = outdoors(s.outfit, s.style, { ...wear, age, accent: null, uniform: !CIVIL.has(archetype) }); if (!CIVIL.has(archetype)) s.outfit.prop = p; }
  if (!WORK[archetype] && age > 13) s.outfit = sign(s.outfit, s.style, 'casual');
  applyOutfitLook(s); carryOn(s, sc); return s;
}
function applyOutfitLook(s) {
  const o = s.outfit;
  if (o.glasses) s.glasses = o.glasses;
  if (o.hair) s.hair.style = o.hair; if (o.hairF && !s.sex) s.hair.style = o.hairF; if (o.hairM && s.sex) s.hair.style = o.hairM;
  if (o.hairC) s.hair.color = s.hair.temple = o.hairC;
  if (o.beardM && s.sex) s.beard = o.beardM;
  if (o.lips) s.lips = o.lips; if (o.pale) s.skin = mixHex(s.skin, 0xf4e6e0, 0.4);
  if (o.bulky) s.build = clamp(s.build * o.bulky + 0.1);
  if (o.acc?.includes('whitehair')) s.hair.color = s.hair.temple = 0xdedad2;
  if (s.veil && !/helmet|hardhat|swimcap|beeveil|veil$|crown/.test(o.hat ?? '')) { o.hat = s.veil; o.hc = s.veil === 'kippah' ? 0x2d3b55 : s.style.fav2; if (s.veil === 'turban') s.beard = 'full'; }
  if (o.mime) { s.skin = mixHex(s.skin, 0xfaf6ee, 0.55); s.lips = 0xb0342c; }
  if (o.top === 'clown') { s.hair = { style: 'clown', color: 0xe07a3f }; s.mobility = null; s.clown = true; }
}

// ─── proportions ─────────────────────────────────────────────────────────────

function measure({ age, sex, genes, build, frame = [1, 1], bump = 0 }) {
  const grown = clamp((age - 11) / 8), male = sex ? 1 : 0;
  const H = curve([[0, 0.56], [0.5, 0.66], [1, 0.76], [2, 0.88], [4, 1.04], [7, 1.22], [10, 1.38], [13, 1.54], [16, 1.67], [19, 1.73], [62, 1.72], [78, 1.66], [90, 1.58], [104, 1.5]], age)
    * (1 + grown * (male ? 0.025 : -0.045) + (genes.hgt - 0.5) * 0.12);
  const F = faceOf(genes, age, sex, build), headH = F.h * curve([[0, 0.24], [1, 0.3], [3, 0.335], [7, 0.36], [12, 0.375], [18, 0.385], [104, 0.385]], age);
  const neck = curve([[0, -0.005], [2, 0.005], [8, 0.025], [18, 0.045], [104, 0.04]], age);
  const rest = H - headH - neck, leg = rest * curve([[0, 0.36], [1, 0.42], [3, 0.5], [7, 0.56], [12, 0.61], [18, 0.625], [104, 0.625]], age), T = rest - leg;
  const fat = lerp(0.84, 1.28, build ?? 0.45), bulk = lerp(1, fat, clamp(age / 14));
  const sw = curve([[0, 0.088], [1, 0.11], [3, 0.128], [8, 0.155], [13, 0.18], [18, 0.208], [104, 0.2]], age) * (1 + grown * (male ? 0.1 : -0.06)) * lerp(1, bulk, 0.5) * lerp(1, frame[0], grown);
  const arm = T * curve([[0, 1.05], [1, 1.12], [4, 1.2], [18, 1.27], [104, 1.3]], age);
  const ar = curve([[0, 0.032], [1, 0.037], [6, 0.038], [18, 0.053], [104, 0.048]], age) * lerp(1, bulk, 0.7) * (1 + grown * (male ? 0.08 : -0.1));
  const lr = curve([[0, 0.043], [1, 0.052], [6, 0.056], [18, 0.081], [104, 0.073]], age) * lerp(1, bulk, 0.75);
  const hipW = sw * (1.28 + grown * (male ? 0 : 0.22)) * lerp(1, bulk, 0.35) * lerp(1, frame[1], grown), depth = curve([[0, 0.125], [1, 0.15], [6, 0.165], [18, 0.215], [104, 0.215]], age) * bulk;
  const foot = curve([[0, 0.07], [2, 0.13], [8, 0.2], [18, 0.26], [104, 0.26]], age);
  return { H, headH, F, headW: headH / F.h * 0.98 * F.w, headD: headH * 0.9 * lerp(1, F.w, 0.3), neck, leg, T, sw, arm, up: arm * 0.48, fo: arm * 0.52, ar, lr, hipW, depth, bulk, foot, thigh: leg * 0.47, ankleH: leg * 0.085, shin: leg * 0.445, hipX: hipW * 0.26, k: arm / 0.62, shY: T * 0.86, belly: clamp((age - 30) / 25) * clamp((build - 0.35) * 1.6) * 0.09 + bump * 0.105 };
}

// ─── body parts ──────────────────────────────────────────────────────────────

/** Joint limb hanging down from y = 0. */
function limb(b, r0, r1, len, color, { cuff, bulge = 1.08, lead = 0.55 } = {}) {
  b.loft([{ y: r0 * lead, w: r0 * 1.5, d: r0 * 1.5 }, { y: 0, w: r0 * 2, d: r0 * 2 }, { y: -len * 0.35, w: r0 * 2 * bulge, d: r0 * 2 * bulge }, { y: -len, w: r1 * 2, d: r1 * 2 }], color);
  if (cuff != null) b.loft([{ y: -len * 0.86, w: r1 * 2.25, d: r1 * 2.25 }, { y: -len * 1.02, w: r1 * 2.2, d: r1 * 2.2 }], cuff);
}

function buildTorso(D, s, o) {
  const b = new Build(), { T, sw, depth: d } = D, fem = !s.sex && s.age > 13, kid = s.age < 13, c = o.top === 'none' ? s.skin : o.tc, wide = kid ? 1.02 : 1;
  const waistW = sw * (fem ? 1.38 : 1.56) * wide * lerp(1, D.bulk, 0.4), chestW = sw * (fem ? 1.72 : 1.84);
  const R = [
    { y: -0.02 * T, w: D.hipW * 1.0, d: d * 0.98, z: D.belly * 0.4 },
    { y: 0.26 * T, w: waistW + D.belly * 0.7, d: d * (fem ? 0.88 : 0.96) + D.belly * 1.3, z: D.belly * 0.65 },
    { y: 0.64 * T, w: chestW, d: d * (fem ? 1.12 : 1.05), z: fem ? 0.012 : 0.004 },
    { y: 0.88 * T, w: sw * 1.78, d: d * 0.86, c: 0.3 },
    { y: 1.0 * T, w: sw * 0.95, d: d * 0.62, c: 0.3 },
  ];
  if (s.bump) { R[1].d += s.bump * 0.03; R[2].z += s.bump * 0.02; }
  if (o.top === 'onesie' || s.age < 3) { R[1].w = sw * 1.8; R[1].d = d * 1.12; R[2].w = sw * 1.8; }
  const bare = o.top === 'none' || o.top === 'tank' || o.top === 'onepiece' || o.top === 'gown';
  if (bare) { // straps: skin above a neckline
    const cut = 0.74 * T, lo = R.filter(r => r.y < cut), m = ringAt(R, cut);
    b.loft([...lo, m], c); b.loft([m, R[3], R[4]].map((r, i) => i ? r : { ...r, w: r.w * 0.985, d: r.d * 0.97 }), s.skin);
    if (o.top !== 'none' && (o.top !== 'gown' || s.age < 50)) for (const x of [-1, 1]) for (const side of [1, -1]) panel(b, R, cut - 0.01, 0.97 * T, 0.035 * D.k + 0.012, 0.03 * D.k + 0.01, c, { side, x: x * side * sw * 0.52 * side, out: 0.007 });
  } else b.loft(R, c);
  b.loft([{ y: T * 0.97, w: D.headW * 0.36, d: D.headW * 0.36 }, { y: T + D.neck + 0.03, w: D.headW * 0.33, d: D.headW * 0.33 }], s.skin, { z: -0.004 });
  const has = a => o.acc?.includes(a), P = (y0, y1, w0, w1, col, x) => panel(b, R, y0 * T, y1 * T, w0 * sw, w1 * sw, col, x);
  const collar = (col, k = 1) => b.loft([{ y: T * 0.96, w: sw * 1.02 * k, d: d * 0.72 * k }, { y: T * 1.045, w: sw * 0.86 * k, d: d * 0.62 * k }], col);
  const buttons = (col, n = 3, x = 0) => { for (let i = 0; i < n; i++) P(0.22 + i * 0.18, 0.255 + i * 0.18, 0.08, 0.08, col, { x, out: 0.014 }); };
  switch (o.top) {
    case 'suit': case 'blazer': case 'labcoat': case 'cardigan': case 'jacket': case 'turnout': case 'hivis': case 'vest': case 'coatdress': {
      const low = { suit: 0.42, blazer: 0.38, labcoat: 0.3, cardigan: 0.36, jacket: 0.1, hivis: 0.05, vest: 0.45, turnout: 0.8, coatdress: 0.55 }[o.top], u = o.under ?? PAL.cream;
      if (o.top === 'jacket' || o.top === 'hivis') P(low, 0.98, 0.42, 0.62, u); else P(low, 0.99, 0.02, 0.82, u);
      if (o.top !== 'turnout') collar(o.turtle ? u : ['cardigan', 'jacket'].includes(o.top) ? dk(c) : u, o.turtle ? 0.92 : 1);
      if (o.jk === 'denim') { for (const x of [-1, 1]) { P(0.58, 0.74, 0.42, 0.42, dk(c, 0.05), { x: x * sw * 0.62, out: 0.012 }); P(0.7, 0.74, 0.44, 0.44, 0xc98a3c, { x: x * sw * 0.62, out: 0.014 }); } hem(dk(c, 0.05)); }
      if (o.jk === 'leather') { for (const x of [-1, 1]) P(0.62, 0.97, 0.06, 0.34, tint(c, 0.09), { x: x * sw * 0.36, x1: x * sw * 0.5, out: 0.016 }); P(0.1, 0.6, 0.05, 0.05, PAL.steel, { x: sw * 0.24, out: 0.014 }); hem(tint(c, 0.05)); }
      if (o.jk === 'bomber') { hem(dk(c, 0.08)); P(0.1, 0.95, 0.045, 0.045, PAL.steel, { x: sw * 0.3, out: 0.012 }); }
      if (o.jk === 'puffer') puffs(R, c);
      if (['suit', 'blazer', 'labcoat'].includes(o.top)) for (const x of [-1, 1]) P(low, 0.94, 0.12, 0.3, dk(c, 0.045), { x: x * sw * 0.07, x1: x * sw * 0.5, out: 0.013 });
      P(0, low, 0.05, 0.05, dk(c, 0.09)); if (o.top === 'cardigan' || o.top === 'vest') buttons(o.top === 'vest' ? PAL.mustard : PAL.cream, 2, sw * 0.12);
      if (o.top === 'hivis') { for (const side of [1, -1]) { P(0.28, 0.36, 1.5, 1.52, 0xf2efc0, { side, out: 0.01 }); for (const x of [-1, 1]) P(0.0, 0.92, 0.16, 0.16, 0xf2efc0, { side, x: x * sw * 0.52, out: 0.012 }); } }
      if (o.top === 'turnout') { collar(0x3a3530); for (const y of [0.14, 0.5]) for (const side of [1, -1]) P(y, y + 0.08, 1.5, 1.5, 0xf4f0c4, { side, out: 0.011 }); buttons(0x33302f, 3); }
      break;
    }
    case 'hoodie': b.loft([{ y: T * 0.84, w: sw * 1.25, d: d * 0.4 }, { y: T * 0.96, w: sw * 1.5, d: d * 0.7 }, { y: T * 1.07, w: sw * 1.1, d: d * 0.4 }], dk(c, 0.05), { z: -d * 0.42 }); collar(dk(c, 0.03), 1.06);
      P(0.1, 0.34, 1.0, 0.7, dk(c, 0.045)); for (const x of [-1, 1]) P(0.68, 0.96, 0.045, 0.045, PAL.cream, { x: x * sw * 0.2, out: 0.012 }); if (o.stripe) P(0.46, 0.6, 1.2, 1.2, o.stripe); break;
    case 'vestknit': P(0.6, 0.99, 0.02, 0.62, o.under, { out: 0.012 }); collar(o.under); hem(dk(c, 0.05)); for (const y of [0.24, 0.44]) for (const x of [-0.5, 0, 0.5]) P(y, y + 0.12, 0.18, 0.18, tint(c, 0.1), { x: x * sw, out: 0.009 }); break;
    case 'sailor': P(0.72, 0.97, 0.02, 0.6, 0x8fb2cf, { out: 0.012 }); P(0.64, 0.98, 1.3, 1.1, o.stripe, { side: -1, out: 0.022 }); P(0.68, 0.71, 1.16, 1.14, PAL.white, { side: -1, out: 0.026 }); for (const x of [-1, 1]) P(0.7, 0.98, 0.14, 0.4, o.stripe, { x: x * sw * 0.12, x1: x * sw * 0.5, out: 0.018 }); break;
    case 'wetsuit': collar(dk(c, 0.03), 0.92); for (const x of [-1, 1]) P(0, 0.9, 0.2, 0.26, o.stripe, { x: x * sw * 0.72, out: 0.008 }); P(0.1, 0.95, 0.05, 0.05, PAL.steel, { side: -1, out: 0.01 }); break;
    case 'shirt': case 'polo': case 'uniform': case 'plaid': case 'hawaii': collar(o.top === 'hawaii' ? dk(c, 0.05) : tint(c, 0.05)); P(o.top === 'polo' ? 0.7 : 0, 0.95, 0.09, 0.09, dk(c, 0.05)); if (o.top !== 'polo') buttons(tint(c, o.top === 'uniform' ? 0.4 : 0.12)); P(0.62, 0.76, 0.34, 0.34, dk(c, 0.045), { x: sw * 0.44 });
      if (o.top === 'plaid') for (const side of [1, -1]) { for (const y of [0.16, 0.4, 0.64]) P(y, y + 0.05, 1.42, 1.42, o.stripe, { side, out: 0.006 }); for (const x of [-0.45, 0.45]) P(0, 0.93, 0.08, 0.08, o.stripe, { side, x: x * sw, out: 0.007 }); }
      if (o.top === 'hawaii') for (const [x, y, k] of [[-0.45, 0.2, 0], [0.5, 0.36, 1], [-0.4, 0.55, 1], [0.35, 0.1, 0], [-0.55, 0.78, 0]]) { P(y, y + 0.11, 0.24, 0.16, k ? PAL.butter : 0xf09a86, { x: x * sw, out: 0.009 }); } break;
    case 'tee': case 'sweater': if (o.turtle) b.loft([{ y: T * 0.96, w: sw * 0.98, d: d * 0.68 }, { y: T + D.neck * 0.9 + 0.012, w: sw * 0.8, d: d * 0.6 }], dk(c, 0.03)); else collar(o.top === 'sweater' ? dk(c, 0.04) : tint(c, 0.07), 0.98);
      if (o.breton) for (const y of [0.08, 0.26, 0.44, 0.62, 0.8]) for (const side of [1, -1]) P(y, y + 0.08, 1.5, 1.5, o.breton, { side, out: 0.006 }); if (o.stripe) for (const side of [1, -1]) P(0.44, 0.58, 1.5, 1.5, o.stripe, { side }); if (o.top === 'sweater') b.loft([{ y: -0.03 * T, w: R[0].w * 1.05, d: R[0].d * 1.05, z: R[0].z }, { y: 0.08 * T, w: ringAt(R, 0.08 * T).w * 1.05, d: ringAt(R, 0.08 * T).d * 1.05, z: R[0].z }], dk(c, 0.05)); break;
    case 'track': collar(o.stripe); P(0, 0.95, 0.05, 0.05, o.stripe); break;
    case 'overalls': { // shirt above, bib in front
      b.loft([ringAt(R, 0.5 * T), R[2], R[3], R[4]].map(r => ({ ...r, w: r.w * 1.02, d: r.d * 1.03 })), o.under); P(0.4, 0.8, 1.0, 0.86, c, { out: 0.013 });
      for (const x of [-1, 1]) { P(0.76, 0.99, 0.15, 0.13, c, { x: x * sw * 0.36, out: 0.014 }); P(0.74, 0.79, 0.12, 0.12, PAL.mustard, { x: x * sw * 0.36, out: 0.018 }); P(0.4, 0.99, 0.17, 0.13, c, { x: x * sw * 0.45, side: -1, out: 0.01 }); }
      P(0.5, 0.64, 0.46, 0.46, dk(c, 0.05), { out: 0.018 }); break;
    }
    case 'scrubs': case 'patient': P(0.8, 0.99, 0.02, 0.55, s.skin); if (o.stripe) for (const x of [-0.5, 0, 0.5]) P(0.04, 0.76, 0.05, 0.05, o.stripe, { x: x * sw }); break;
    case 'pyjama': case 'chef': collar(tint(c, 0.05)); if (o.top === 'chef') { for (const x of [-1, 1]) buttons(0x8d979f, 3, x * sw * 0.24); } else { if (o.stripe) for (const x of [-0.5, -0.25, 0.25, 0.5]) P(0, 0.9, 0.05, 0.05, o.stripe, { x: x * sw }); buttons(PAL.cream); } break;
    case 'bathrobe': P(0.4, 0.99, 0.04, 0.6, s.skin); for (const x of [-1, 1]) P(0.3, 0.97, 0.12, 0.2, o.stripe, { x: x * sw * 0.08, x1: x * sw * 0.42, out: 0.013 }); belt(o.stripe); break;
    case 'dress': collar(tint(c, 0.1), 0.98); if (o.stripe) belt(o.stripe); break;
    case 'gown': belt(o.stripe ?? tint(c, 0.04)); break;
    case 'robe': collar(dk(c, 0.03)); P(0, 0.95, 0.05, 0.05, dk(c, 0.06)); break;
    case 'smock': collar(dk(c, 0.04), 1.1); break;
    case 'tiedye': b.loft([ringAt(R, 0.34 * T), R[2], ringAt(R, 0.7 * T)].map(r => ({ ...r, w: r.w * 1.015, d: r.d * 1.02 })), o.stripe); P(0.46, 0.6, 0.5, 0.5, o.under, { out: 0.014 }); collar(o.under); break;
    case 'clown': for (const y of [0.1, 0.42, 0.74]) { const a = ringAt(R, y * T), e = ringAt(R, (y + 0.14) * T); b.loft([a, e].map(r => ({ ...r, w: r.w * 1.03, d: r.d * 1.04 })), o.stripe); } for (const y of [0.3, 0.6]) b.add(ball(0.032, 0xd8452f, 0, y * T, ringAt(R, y * T).d / 2 + 0.02, 0)); break;
    case 'onesie': collar(tint(c, 0.08), 0.95); buttons(PAL.cream, 3); break;
  }
  if (o.print) { P(0.42, 0.72, 0.62, 0.62, o.print, { out: 0.01 }); P(0.5, 0.62, 0.3, 0.02, c, { out: 0.013 }); }
  if (o.zig) for (const side of [1, -1]) for (let i = -2; i <= 2; i++) P(i % 2 ? 0.5 : 0.42, i % 2 ? 0.6 : 0.52, 0.24, 0.24, tint(o.stripe ?? c, i % 2 ? -0.12 : 0.1), { side, x: i * sw * 0.27, out: 0.013 });
  if (o.stars) for (const [x, y] of [[-0.5, 0.3], [0.2, 0.2], [0.55, 0.46], [-0.15, 0.55], [-0.6, 0.74], [0.4, 0.78]]) P(y, y + 0.045, 0.09, 0.09, PAL.butter, { x: x * sw, out: 0.01 });
  if (o.dots) for (const side of [1, -1]) for (const [x, y] of [[-0.45, 0.2], [0.1, 0.3], [0.5, 0.16], [-0.3, 0.55], [0.35, 0.6], [0, 0.8]]) P(y, y + 0.06, 0.1, 0.1, tint(c, 0.24), { side, x: x * sw, out: 0.009 });
  if (o.camo) for (const side of [1, -1]) for (const [x, y, k] of [[-0.45, 0.12, 0], [0.35, 0.26, 1], [-0.2, 0.42, 1], [0.5, 0.58, 0], [-0.55, 0.7, 1], [0.1, 0.78, 0]]) P(y, y + 0.13, 0.42, 0.3, k ? 0x4d5539 : 0x8f8a62, { side, x: x * sw, out: 0.007 });
  function hem(col) { b.loft([{ ...ringAt(R, 0.0), y: -0.03 * T }, ringAt(R, 0.09 * T)].map(r => ({ ...r, w: r.w * 1.05, d: r.d * 1.05 })), col); }
  function puffs(R, c, k = 1.08) { for (const [a, e] of [[0, 0.24], [0.26, 0.5], [0.52, 0.76]]) b.loft([a, (a + e) / 2, e].map((y, i) => { const r = ringAt(R, y * T), q = i === 1 ? k * 1.06 : k * 0.99; return { ...r, w: r.w * q, d: r.d * q * 1.02 }; }), tint(c, a ? 0.012 : 0)); }
  function belt(col, y = 0.22, buckle) { b.loft([y - 0.045, y + 0.045].map(k => { const r = ringAt(R, k * T); return { ...r, w: r.w * 1.05, d: r.d * 1.06 }; }), col); if (buckle) P(y - 0.05, y + 0.05, 0.24, 0.24, buckle, { out: 0.02 }); }
  if (o.apron != null) { if (!o.apronLow) { P(0, 0.72, 1.25, 0.9, o.apron, { out: 0.018 }); if (o.apronStripe) for (const x of [-0.4, 0, 0.4]) P(0, 0.7, 0.1, 0.08, o.apronStripe, { x: x * sw, x1: x * sw * 0.8, out: 0.021 }); for (const x of [-1, 1]) P(0.7, 0.99, 0.08, 0.08, o.apron, { x: x * sw * 0.4, out: 0.018 }); } b.loft([0.05, 0.13].map(k => { const r = ringAt(R, k * T); return { ...r, w: r.w * 1.05, d: r.d * 1.1 }; }), dk(o.apron, 0.04)); }
  if (o.coat != null) {
    const co = o.coat, kind = o.coatKind ?? 'peacoat'; b.loft(R.map(r => ({ ...r, w: r.w * 1.1, d: r.d * 1.13 })), co);
    if (kind === 'puffer') { puffs(R, co, 1.12); P(0, 0.95, 0.06, 0.06, dk(co, 0.1), { out: 0.045 }); } else P(0, 0.95, 0.05, 0.05, dk(co, 0.09), { out: 0.02 });
    if (kind === 'peacoat') for (const x of [-1, 1]) buttons(tint(co, 0.22), 3, x * sw * 0.2);
    if (kind === 'trench') { belt(dk(co, 0.07), 0.2, tint(co, 0.2)); for (const x of [-1, 1]) P(0.6, 0.96, 0.1, 0.42, tint(co, 0.05), { x: x * sw * 0.18, x1: x * sw * 0.46, out: 0.024 }); }
    if (kind === 'duffle') for (const y of [0.24, 0.46, 0.68]) { P(y, y + 0.03, 0.42, 0.42, PAL.cream, { out: 0.024 }); P(y - 0.01, y + 0.04, 0.12, 0.12, 0x6a4630, { x: sw * 0.16, out: 0.028 }); }
    if (kind === 'parka') for (const x of [-1, 1]) P(0.12, 0.34, 0.5, 0.5, dk(co, 0.05), { x: x * sw * 0.45, out: 0.024 });
    if (kind === 'rain') { for (const y of [0.2, 0.44, 0.68]) P(y, y + 0.04, 0.1, 0.1, PAL.cream, { x: sw * 0.12, out: 0.025 }); }
    if (kind === 'parka' || kind === 'duffle' || kind === 'rain') { if (o.hat !== 'rainhood') b.loft([{ y: T * 0.82, w: sw * 1.2, d: d * 0.4 }, { y: T * 0.96, w: sw * 1.55, d: d * 0.75 }, { y: T * 1.08, w: sw * 1.2, d: d * 0.42 }], dk(co, 0.04), { z: -d * 0.44 }); if (kind === 'parka') b.loft([{ y: T * 0.99, w: sw * 1.62, d: d * 1.35, z: -d * 0.12 }, { y: T * 1.07, w: sw * 1.5, d: d * 1.25, z: -d * 0.12 }], 0xcdb48a); }
    else b.loft([{ y: T * 0.9, w: sw * 1.5, d: d * 1.02 }, { y: T * 1.04, w: sw * 1.15, d: d * 0.85 }], dk(co, 0.04));
  }
  const tie = o.tie ?? PAL.wine, front = y => ringAt(R, y * T).d / 2 + (ringAt(R, y * T).z || 0);
  if (has('tie')) { P(0.86, 0.96, 0.2, 0.24, tie, { out: 0.02 }); P(0.4, 0.87, 0.26, 0.13, tie, { out: 0.018 }); }
  if (has('bowtie')) for (const x of [-1, 1]) b.loft([{ y: -0.05, w: 0.055, d: 0.03 }, { y: 0, w: 0.02, d: 0.02 }], tie, { x: 0, y: T * 0.93, z: front(0.93) + 0.02, rz: x * PI / 2, s: D.k * 1.25 });
  if (has('neckerchief') || has('scarf')) {
    const col = has('scarf') ? o.scarf ?? tie : tie, k = has('scarf') ? 1.25 : 1.06;
    b.loft([{ y: T * 0.9, w: sw * 1.12 * k, d: d * 0.85 * k }, { y: T * 0.99, w: sw * 1.08 * k, d: d * 0.86 * k }, { y: T + D.neck * 0.8 + 0.012, w: sw * 0.8 * k, d: d * 0.64 * k }], col);
    if (has('scarf')) P(0.36, 0.92, 0.3, 0.26, dk(col, 0.03), { x: sw * 0.3, out: 0.034 }); else P(0.7, 0.93, 0.02, 0.62, col, { out: 0.022 });
  }
  if (has('stethoscope')) { for (const x of [-1, 1]) P(0.56, 0.98, 0.07, 0.07, 0x3a3d45, { x: x * sw * 0.28, x1: x * sw * 0.36, out: 0.02 }); b.add(cyl(0.03, 0.03, 0.015, PAL.steel, 0, 0, 0, 6), { x: sw * 0.28, y: T * 0.54, z: front(0.54) + 0.012, rx: PI / 2 }); }
  if (has('badge')) P(0.64, 0.75, 0.2, 0.2, PAL.mustard, { x: sw * 0.46, out: 0.02 });
  if (has('nametag')) P(0.76, 0.83, 0.3, 0.3, PAL.white, { x: sw * 0.5, out: 0.02 });
  if (has('buttonhole')) P(0.7, 0.8, 0.16, 0.16, 0xd8452f, { x: sw * 0.52, out: 0.022 });
  if (has('lanyard') || has('whistle') || has('peace') || has('neckcam')) { const col = has('whistle') ? 0xd8452f : has('neckcam') ? 0x33302f : 0x4f8f8f, end = has('neckcam') ? 0.52 : 0.46; for (const x of [-1, 1]) P(end, 0.97, 0.04, 0.04, col, { x: x * sw * 0.04, x1: x * sw * 0.36, out: 0.017 }); if (has('neckcam')) b.box(0.13, 0.09, 0.06, 0x33302f, 0, T * 0.42, front(0.46) + 0.035).add(cyl(0.03, 0.035, 0.05, 0x55585f, 0, 0, 0, 7), { y: T * 0.42 + 0.045, z: front(0.46) + 0.06, rx: PI / 2 }); else P(end - 0.12, end, 0.24, 0.24, has('lanyard') ? PAL.white : PAL.mustard, { out: 0.02 }); }
  if (has('necklace') || has('choker')) b.loft([{ y: T * 0.985, w: sw * 0.98, d: d * 0.68 }, { y: T * 1.02, w: sw * 0.9, d: d * 0.64 }], has('choker') ? tie : 0xf0dfa8);
  if (has('stole')) for (const x of [-1, 1]) P(-0.02, 0.98, 0.24, 0.24, o.stole, { x: x * sw * 0.42, x1: x * sw * 0.36, out: 0.018 });
  if (has('jabot')) { P(0.74, 0.96, 0.44, 0.26, PAL.white, { out: 0.02 }); }
  if (has('ruff')) b.loft([{ y: T * 0.93, w: sw * 1.4, d: d * 1.35 }, { y: T * 0.99, w: sw * 2.1, d: d * 1.9 }, { y: T * 1.05, w: sw * 1.3, d: d * 1.2 }], PAL.white);
  if (has('number')) { for (const side of [1, -1]) { P(0.3, 0.62, 0.7, 0.7, PAL.white, { side, out: 0.012 }); P(0.34, 0.58, 0.13, 0.13, 0x2f3b55, { side, out: 0.016 }); } }
  if (has('studs')) for (const x of [-1, 1]) for (const i of [0, 1]) b.add(cone(0.014, 0.035, PAL.steel, x * sw * (0.62 + i * 0.2), T * (0.93 - i * 0.03), 0, 4));
  if (has('chain')) P(0.5, 0.56, 0.7, 0.7, PAL.steel, { out: 0.02 });
  if (has('paintspots')) for (const [x, y, k] of [[-0.4, 0.3, 0xe2553d], [0.3, 0.45, 0x2b9f97], [-0.1, 0.16, 0xeaa62b], [0.5, 0.2, 0x3f7fc4]]) P(y, y + 0.08, 0.16, 0.13, k, { x: x * sw, out: 0.012 });
  if (has('smudge')) P(0.3, 0.38, 0.28, 0.2, 0x2d3a4c, { x: -sw * 0.4, out: 0.014 });
  if (has('pockets')) for (const x of [-1, 1]) P(0.14, 0.36, 0.5, 0.5, dk(c, 0.07), { x: x * sw * 0.42, out: 0.02 });
  if (has('towel')) for (const x of [-1, 1]) P(0.42, 0.98, 0.3, 0.3, 0xf2c14e, { x: x * sw * 0.42, out: 0.024 });
  if (has('belt')) belt(0x4a352b, 0.06, PAL.mustard);
  if (o.back != null) P(0.62, 0.76, 1.1, 1.1, o.back, { side: -1, out: 0.012 });
  if (o.patch) P(0.14, 0.32, 0.34, 0.34, tint(c, 0.12), { x: -sw * 0.4, out: 0.012 });
  if (has('suspenders')) for (const side of [1, -1]) for (const x of [-1, 1]) P(0.02, 0.98, 0.12, 0.12, o.susp ?? 0xc0392f, { side, x: x * sw * 0.5, x1: x * sw * 0.42, out: 0.018 });
  if (has('brooch') && o.coat == null) { P(0.72, 0.8, 0.15, 0.15, o.brooch ?? PAL.mustard, { x: sw * 0.5, out: 0.022 }); P(0.745, 0.775, 0.06, 0.06, PAL.white, { x: sw * 0.5, out: 0.026 }); }
  if (has('binoculars')) { for (const x of [-1, 1]) P(0.5, 0.97, 0.04, 0.04, 0x33302f, { x: x * sw * 0.1, x1: x * sw * 0.38, out: 0.017 }); for (const x of [-1, 1]) b.add(cyl(0.024, 0.034, 0.1, 0x33302f, 0, 0, 0, 7), { x: x * 0.036, y: T * 0.34, z: front(0.42) + 0.045 }); b.box(0.05, 0.03, 0.03, 0x55585f, 0, T * 0.46, front(0.46) + 0.045); }
  if (has('sash')) { belt(tie, 0.12); if (o.stole != null) for (const side of [1, -1]) P(0.06, 0.98, 0.5, 0.42, o.stole, { side, x: -sw * 0.55 * side, x1: sw * 0.5 * side, out: 0.014 }); }
  if (has('harness')) { belt(0xe2553d, 0.05); b.add(ball(0.06, 0x3f5f86, sw * 0.75, 0, -d * 0.45, 0)); }
  if (has('sequins')) for (const [x, y] of [[-0.4, 0.2], [0.3, 0.14], [0.05, 0.36], [-0.5, 0.5], [0.45, 0.46], [-0.1, 0.6]]) P(y, y + 0.045, 0.08, 0.08, 0xffe2a0, { x: x * sw, out: 0.016 });
  if (has('comb')) { P(0.62, 0.76, 0.3, 0.3, PAL.white, { x: sw * 0.5, out: 0.02 }); P(0.72, 0.83, 0.05, 0.05, 0x33302f, { x: sw * 0.45, out: 0.024 }); P(0.72, 0.85, 0.05, 0.05, 0xc0392f, { x: sw * 0.56, out: 0.024 }); }
  if (has('paw')) { P(0.62, 0.7, 0.16, 0.16, PAL.white, { x: -sw * 0.45, out: 0.016 }); for (const x of [-0.08, 0, 0.08]) P(0.72, 0.76, 0.06, 0.06, PAL.white, { x: sw * (x * 1.3 - 0.45), out: 0.016 }); }
  if (has('flour') || has('clay')) for (const [x, y] of [[-0.35, 0.2], [0.3, 0.42], [0.1, 0.12], [-0.2, 0.52]]) P(y, y + 0.09, 0.24, 0.16, has('flour') ? PAL.white : 0x8a5538, { x: x * sw, out: 0.024 });
  if (has('cape')) for (const side of [-1]) { b.loft([{ y: -D.leg * 0.55, w: sw * 3, d: 0.03, z: -d * 0.95 }, { y: T * 0.3, w: sw * 2.3, d: 0.03, z: -d * 0.68 }, { y: T * 0.98, w: sw * 1.5, d: 0.05, z: -d * 0.42 }], o.cape); b.loft([{ y: T * 0.92, w: sw * 1.5, d: d * 1.0 }, { y: T * 1.02, w: sw * 1.1, d: d * 0.8 }], o.cape); }
  const zb = -ringAt(R, 0.6 * T).d / 2;
  if (has('satchel')) { const bg = o.bag ?? 0x8a5f38; for (const side of [1, -1]) P(0.1, 0.98, 0.13, 0.13, dk(bg, 0.05), { side, x: -sw * 0.62 * side, x1: sw * 0.46 * side, out: 0.02 }); b.box(0.1 * D.k, 0.2 * D.k, 0.27 * D.k, bg, -(D.hipW * 0.5 + 0.075), -T * 0.18, 0.02).box(0.104 * D.k, 0.1 * D.k, 0.274 * D.k, dk(bg, 0.06), -(D.hipW * 0.5 + 0.075), T * 0.03, 0.02); }
  if (has('cubebag')) { const q = 0.4 * D.k; b.box(q, q, q * 0.9, o.bag, 0, T * 0.12, zb - q * 0.47).box(q * 1.02, 0.03, q * 0.92, dk(o.bag, 0.1), 0, T * 0.12 + q * 0.85, zb - q * 0.47).box(q * 0.5, q * 0.24, 0.01, PAL.white, 0, T * 0.12 + q * 0.4, zb - q * 0.93); for (const x of [-1, 1]) P(0.3, 0.98, 0.15, 0.15, 0x33302f, { x: x * sw * 0.55, x1: x * sw * 0.45, out: 0.022 }); }
  if (has('backpack') || has('bigpack')) {
    const big = has('bigpack'), w = sw * (big ? 1.65 : 1.45), h = T * (big ? 1.0 : 0.72), dd = d * (big ? 0.85 : 0.65), bg = o.bag ?? PAL.mustard;
    b.loft([{ y: 0, w: w, d: dd }, { y: h * 0.7, w, d: dd }, { y: h, w: w * 0.8, d: dd * 0.65, z: dd * 0.1 }], bg, { y: T * 0.12, z: zb - dd / 2 }); b.box(w * 0.66, h * 0.36, dd * 0.4, dk(bg, 0.06), 0, T * 0.18, zb - dd * 1.12);
    if (big) b.loft([{ y: -w * 0.55, w: 0.15, d: 0.15, c: 0.3 }, { y: w * 0.55, w: 0.15, d: 0.15, c: 0.3 }], PAL.butter, { y: T * 1.2, z: zb - dd * 0.5, rz: PI / 2 });
    for (const x of [-1, 1]) P(0.3, 0.98, 0.17, 0.17, dk(bg, 0.05), { x: x * sw * 0.58, x1: x * sw * 0.45, out: 0.022 });
  }
  if (has('guitarcase')) { b.loft([{ y: -0.42, w: 0.34, d: 0.1 }, { y: -0.2, w: 0.36, d: 0.12 }, { y: 0.0, w: 0.25, d: 0.12 }, { y: 0.1, w: 0.27, d: 0.1 }, { y: 0.2, w: 0.1, d: 0.08 }, { y: 0.55, w: 0.11, d: 0.07 }], 0x5b4232, { y: T * 0.62, z: zb - 0.08, rz: -0.35 }); P(0.1, 0.98, 0.1, 0.1, 0x4a352b, { x: -sw * 0.55, x1: sw * 0.4, out: 0.02 }); }
  return b;
}

const COAT_LEN = { parka: 0.36, trench: 0.64, puffer: 0.12, duffle: 0.46, peacoat: 0.2, rain: 0.5 };
function buildPelvis(D, o, s) {
  const b = new Build(), c = o.top === 'onesie' || o.top === 'onepiece' && o.bot === 'none' ? o.tc : o.bc ?? o.legs ?? o.sc ?? o.tc;
  b.loft([{ y: -D.lr * 1.15, w: D.hipW * 0.72, d: D.depth * 0.72 }, { y: -D.lr * 0.2, w: D.hipW * 1.02, d: D.depth * 1.0 }, { y: D.T * 0.08, w: D.hipW * 0.98, d: D.depth * 0.97, z: D.belly * 0.4 }], c);
  if (o.bot === 'pants' || o.bot === 'shorts') b.loft([{ y: D.T * 0.0, w: D.hipW * 1.03, d: D.depth * 1.03, z: D.belly * 0.4 }, { y: D.T * 0.07, w: D.hipW * 1.02, d: D.depth * 1.02, z: D.belly * 0.4 }], dk(c, 0.06));
  return b;
}

/** How far down from the hip a skirt or a coat hides the legs; 0: not worth it. */
const hemOf = (D, o) => { const l = max(o.skirt ?? 0, o.coat != null ? COAT_LEN[o.coatKind] ?? 0.42 : 0, o.top === 'labcoat' ? 0.5 : 0); return l > 0.18 ? D.leg * l * 0.93 : 0; };
/** The part of a leg that shows below a hem: everything above is folded away, so that it cannot come through the cloth. */
function below(mesh, depth) {
  const g = mesh.geometry.clone(), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > -depth) p.setXYZ(i, p.getX(i) * 0.8, -depth, p.getZ(i) * 0.8);
  p.needsUpdate = true; g.computeBoundingSphere(); const m = new THREE.Mesh(g, mesh.material); m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow; m.visible = false; return m;
}
/** The hem swings with the legs and the waist stays where the torso ends: two morphs, deeper and wider. */
function flowing(geo, D) {
  const p = geo.attributes.position, n = p.count, deep = new Float32Array(n * 3), wide = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const t = clamp(-p.getY(i) / (D.leg * 0.3)), k = t * (2 - t); deep[i * 3 + 2] = p.getZ(i) * k; wide[i * 3] = p.getX(i) * k; }
  geo.morphTargetsRelative = true; geo.morphAttributes.position = [new THREE.BufferAttribute(deep, 3), new THREE.BufferAttribute(wide, 3)];
}

/** Skirts, robes and coat tails: [standing cone, seated lap]. */
function buildSkirt(D, o) {
  const list = [];
  if (o.skirt) list.push([o.skirt, o.sc, o.flare ?? (o.skirt > 0.75 ? 1.55 : 1.62), 1]);
  if (o.coat != null) list.push([COAT_LEN[o.coatKind] ?? 0.42, o.coat, 1.38, 1.1]);
  if (o.top === 'labcoat') list.push([0.5, o.tc, 1.35, 1.04]);
  if (o.coat == null && (o.top === 'suit' || o.top === 'blazer' || o.top === 'cardigan' || o.top === 'chef' || o.top === 'jacket' || o.top === 'turnout' || o.top === 'hivis') && !o.skirt) list.push([0.13, o.tc, 1.14, 1.04]);
  if (o.apron != null) list.push([0, o.apron]);
  if (!list.length) return null;
  const st = new Build(), lap = new Build(), W = D.hipW, dp = D.depth;
  for (const [len, col, fl, k] of list) {
    if (!len) { // apron front
      const L = D.leg * 0.46, z = (o.skirt ? dp * 0.82 : dp * 0.58) + 0.012; st.loft([{ y: -L, w: W * 0.95, d: 0.02, z: 0.03 }, { y: 0.05, w: W * 0.88, d: 0.02 }], col, { z }); st.box(W * 0.34, 0.09, 0.02, dk(col, 0.05), 0, -L * 0.5, z + 0.022);
      lap.box(W * 0.95, 0.02, D.thigh * 0.95, col, 0, D.lr * 1.2, D.thigh * 0.5); continue;
    }
    const L = D.leg * len, w0 = W * 1.04 * k, d0 = dp * 1.06 * k, over = D.T * 0.1;
    st.loft([{ y: -L, w: W * fl * k, d: (dp * fl * 1.12 + 0.02) * k, c: 0.3 }, { y: -L * 0.45, w: W * lerp(1.1, fl, 0.55) * k, d: dp * lerp(1.12, fl * 1.1, 0.55) * k, c: 0.3 }, { y: 0, w: w0, d: d0, z: D.belly * 0.3 }, { y: over, w: w0 * 0.98, d: d0 * 0.98, z: D.belly * 0.4 }], col);
    if (len > 0.2) st.loft([{ y: -L - 0.002, w: W * fl * k * 1.015, d: (dp * fl * 1.12 + 0.02) * k * 1.015, c: 0.3 }, { y: -L + 0.035, w: W * fl * k * 1.0, d: (dp * fl * 1.12 + 0.02) * k * 1.0, c: 0.3 }], dk(col, 0.045));
    lap.loft([{ y: -D.lr, w: w0, d: d0 }, { y: over, w: w0 * 0.98, d: d0 * 0.98 }], col);
    if (len > 0.2) {
      const n = min(L, D.thigh * 1.06), h = D.lr * 2.6;
      lap.loft([{ y: -D.lr * 1.1, w: W * 1.14 * k, d: h }, { y: 0, w: W * 1.24 * k, d: h }, { y: n, w: W * 1.32 * k, d: h * 0.96 }], col, { rx: PI / 2 });
      if (L > D.thigh * 1.1) { const tilt = asin(clamp((0.46 + D.lr * 0.98 - D.shin - D.ankleH) / D.thigh, -0.3, 0.32)); lap.loft([{ y: -(L - D.thigh), w: W * 1.5 * k, d: h * 1.1 }, { y: D.lr * 1.05, w: W * 1.34 * k, d: h * 1.0 }], col, { z: D.thigh, rx: -tilt }); }
    }
  }
  return [st, lap];
}

function buildArm(D, s, o, side) {
  const sl = o.sleeve ?? 0.45, loose = o.wide ? 1.35 : o.coat != null ? 1.24 : ['hoodie', 'jacket', 'sailor', 'suit', 'blazer', 'labcoat', 'turnout', 'sweater', 'clown', 'bathrobe', 'cardigan', 'smock'].includes(o.top) ? 1.15 : 1.07;
  const c = o.coat ?? (o.top === 'overalls' || o.top === 'vest' || o.top === 'hivis' || o.top === 'vestknit' ? o.under : o.top === 'none' ? s.skin : o.tc), up = new Build(), fo = new Build(), r = D.ar, trim = o.top === 'track' || o.top === 'clown' ? o.stripe : o.acc?.includes('cuffs') ? 0xe0b84a : o.wide ? tint(c, 0.05) : dk(c, 0.05);
  if (sl >= 0.75) limb(up, r * 1.12 * loose, r * 0.98 * loose, D.up, c);
  else { limb(up, r, r * 0.88, D.up, s.skin); if (sl > 0) up.loft([{ y: r * 0.72, w: r * 1.75, d: r * 1.75 }, { y: 0, w: r * 2.32, d: r * 2.32 }, { y: -D.up * sl * 1.25, w: r * 2.42, d: r * 2.42 }], c); }
  const fr = r * 0.86, wrist = r * 0.7;
  if (sl >= 1 || o.coat != null) limb(fo, fr * 1.08 * loose, wrist * (o.wide ? 1.9 : 1.18) * loose, D.fo * 0.8, c, { cuff: trim, bulge: 1.02 });
  else limb(fo, fr, wrist, D.fo * 0.86, s.skin, { bulge: 1.04 });
  const h = curve([[0, 0.03], [3, 0.034], [18, 0.047], [104, 0.045]], s.age), hc = o.glove ?? (s.vitiligo ? mixHex(s.skin, 0xfbe6d6, 0.7) : s.skin);
  const naked = sl < 1 && o.coat == null, band = (y0, y1, col, k = 2.3) => fo.loft([{ y: -D.fo * y1, w: lerp(fr, wrist, y1) * k, d: lerp(fr, wrist, y1) * k }, { y: -D.fo * y0, w: lerp(fr, wrist, y0) * k, d: lerp(fr, wrist, y0) * k }], col);
  if (s.cast && side === 'L') band(0.12, 0.92, 0xf4f1ea, 2.7);
  else if (naked && s.vitiligo) { band(0.3, 0.44, mixHex(s.skin, 0xfbe6d6, 0.7), 2.12); }
  if (naked && s.tattoo && (s.tattoo !== 2 || side === 'R')) { const ink = mixHex(s.skin, 0x25405a, 0.72); if (s.tattoo === 1) band(0.34, 0.42, ink, 2.14); band(0.5, s.tattoo === 3 ? 0.78 : 0.56, ink, 2.14); if (s.tattoo === 3) band(0.6, 0.66, mixHex(s.skin, 0xb0453a, 0.7), 2.17); }
  if (o.acc?.includes('watch') && side === 'L') { band(0.76, 0.84, 0x4a352b, 2.5); fo.box(wrist * 1.3, 0.012, wrist * 1.2, s.age > 40 ? 0xe5b84a : PAL.steel, wrist * 1.35, -D.fo * 0.83, 0, { rz: PI / 2 }); }
  fo.loft([{ y: -D.fo - h * 0.75, w: h * 1.25, d: h * 1.4 }, { y: -D.fo - h * 0.1, w: h * 1.65, d: h * 1.9 }, { y: -D.fo + h * 1.1, w: h * 1.15, d: h * 1.25 }], hc);
  fo.box(h * 0.6, h * 1.0, h * 0.62, hc, 0, -D.fo - h * 0.25, h * 1.02);
  if (o.acc?.includes('wristband')) fo.loft([{ y: -D.fo * 0.84, w: wrist * 2.5, d: wrist * 2.5 }, { y: -D.fo * 0.76, w: wrist * 2.5, d: wrist * 2.5 }], s.accent ?? PAL.white);
  if (o.acc?.includes('armband')) up.loft([{ y: -D.up * 0.8, w: r * 2.2, d: r * 2.2 }, { y: -D.up * 0.55, w: r * 2.3, d: r * 2.3 }], 0x33302f);
  return [up, fo];
}

function buildLeg(D, s, o, side) {
  const th = new Build(), sh = new Build(), ft = new Build(), r = D.lr, long = o.bot === 'pants' || o.top === 'onesie', cov = long ? (o.top === 'onesie' ? o.tc : o.bc) : o.legs ?? null, bag = o.baggy ? 1.25 : 1;
  const shorts = o.bot === 'shorts', metal = s.mobility === 'prosthetic' && side === 'R' && s.age > 4;
  limb(th, r * 1.02 * bag, r * 0.84 * bag, D.thigh, cov ?? s.skin, { lead: 0.35 });
  if (shorts) th.loft([{ y: r * 0.3, w: r * 1.9, d: r * 1.9 }, { y: 0, w: r * 2.2, d: r * 2.2 }, { y: -D.thigh * 0.66, w: r * 2.3, d: r * 2.35 }], o.bc);
  if (o.plaid) th.loft([{ y: -D.thigh * 0.5, w: r * 2.12, d: r * 2.12 }, { y: -D.thigh * 0.36, w: r * 2.2, d: r * 2.2 }], 0x8a3f38);
  if (o.patch && long) th.box(r * 0.9, r * 1.1, 0.02, tint(o.bc, 0.12), 0, -D.thigh * 0.9, r * 0.92);
  if (metal && !(long && o.bot === 'pants')) { sh.loft([{ y: -D.shin * 0.3, w: r * 1.5, d: r * 1.5 }, { y: r * 0.4, w: r * 1.9, d: r * 1.9 }], s.accent ?? s.style?.fav ?? 0x4d6d92).loft([{ y: -D.shin * 1.05, w: r * 0.55, d: r * 0.55 }, { y: -D.shin * 0.25, w: r * 0.6, d: r * 0.6 }], PAL.steel); }
  else limb(sh, r * 0.86 * bag, r * (o.flares ? 1.35 : 0.68) * bag, D.shin, cov ?? s.skin, { bulge: long ? 1 : 1.1, cuff: long && s.age < 13 && s.age > 1.6 ? tint(o.bc, 0.12) : undefined });
  const f = D.foot, H = D.ankleH, barefoot = o.shoe == null, c = o.sandal ? s.skin : o.shoe ?? o.slipper ?? (o.top === 'onesie' ? o.tc : s.skin), w = f * 0.44, big = o.bigShoe ? 1.55 : 1;
  if (o.boot != null && !barefoot) { sh.loft([{ y: -D.shin * 1.04, w: r * 1.8, d: r * 1.9 }, { y: -D.shin * 0.52, w: r * 2.0, d: r * 2.05 }], o.boot); if (o.fur) sh.loft([{ y: -D.shin * 0.56, w: r * 2.2, d: r * 2.25 }, { y: -D.shin * 0.44, w: r * 2.2, d: r * 2.25 }], 0xe6d9c0); }
  else if ((!barefoot && !o.sandal && !metal) || o.sock) sh.loft([{ y: -D.shin * 1.02, w: r * 1.5, d: r * 1.5 }, { y: -D.shin * 0.84, w: r * 1.48, d: r * 1.48 }], o.sock ?? (long ? cov : PAL.cream));
  ft.loft([{ y: -H, w: w * 1.02, d: f * big, z: f * 0.2 * big }, { y: -H * 0.62, w: w * 1.02, d: f * big, z: f * 0.2 * big }, { y: -H * 0.05, w: w * 0.86, d: f * 0.62, z: f * 0.03 }, { y: H * 0.45, w: w * 0.78, d: f * 0.42, z: 0 }], c);
  if (o.sandal && !barefoot) for (const z of [0.08, 0.32]) ft.loft([{ y: -H, w: w * 1.1, d: f * 0.1, z: f * z }, { y: -H * 0.3, w: w * 1.06, d: f * 0.1, z: f * z }], o.shoe);
  if (!barefoot && s.age > 1.5) ft.loft([{ y: -H, w: w * 1.09, d: f * 1.05 * big, z: f * 0.2 * big }, { y: -H * (o.plat ? 0.35 : 0.72), w: w * 1.07, d: f * 1.04 * big, z: f * 0.2 * big }], o.sandal ? o.shoe : c === PAL.white ? 0xcfc6b4 : s.protagonist && o.boot == null ? PAL.white : dk(c, 0.08));
  return [th, sh, ft];
}

// ─── head, hair, hats ────────────────────────────────────────────────────────

const HATCAP = new Set(['cap', 'capback', 'toque', 'hardhat', 'beanie', 'police', 'pilot', 'firehat', 'straw', 'bucket', 'sunhat', 'fedora', 'flatcap', 'beret', 'dirberet', 'rainhood', 'pillbox', 'mortar', 'wig', 'veilhat', 'nurse', 'clownhat', 'ushanka', 'souwester', 'sailorcap', 'skihat', 'bikehelmet', 'helmet', 'beeveil', 'bandana', 'bowler', 'tophat', 'cowboy', 'bakercap', 'crown']);
const WRAPPED = new Set(['swimcap', 'hijab', 'turban', 'wig']); // the hat is the whole head of hair
const PERCHED = new Set(['sailorcap', 'bakercap', 'crown', 'pillbox', 'veilhat', 'nurse', 'beret', 'dirberet', 'clownhat']); // sit on top of the hair, so the hair below them shows

function buildHead(D, s, o) {
  const b = new Build(), h = D.headH, w = D.headW, d = D.headD, sk = s.skin;
  const ring = (y, k, f, bk, c = 0.2) => ({ y: y * h, w: w * k, d: d * (f + bk), z: d * (f - bk) / 2, c });
  const F = D.F, N = F.nose, E = F.ear;
  b.loft([{ ...ring(-F.chinL, F.chin, F.jut, 0.2), c: F.edge + 0.04 }, ring(0.13, F.jaw, 0.5, 0.42, F.edge), ring(0.28, F.low, 0.5, 0.48, F.edge), ring(0.44, F.cheek, 0.5, 0.52, F.edge * 0.9), ring(0.74, F.fore, 0.5, 0.54, F.edge * 0.9), ring(0.93, F.crown, 0.4, 0.44, 0.22), ring(1.0, F.crown * 0.62, 0.22, 0.28, 0.24)], sk);
  const nx = s.clown ? 0xd8302a : mixHex(sk, 0xc9543f, N.red);
  if (s.clown) b.add(ball(h * 0.125, nx, 0, h * 0.38, d * 0.56, 0));
  else if (N.button) { b.add(ball(w * (0.045 + N.w * 0.2), nx, 0, h * (N.y + 0.02 + N.tilt * 0.01), d * (0.5 + N.p * 0.28), 1)); }
  else {      // from below: underside, tip, back, root. tilt: -1 a hook, 1 turned up
    const back = d * 0.03, at = (y, k, p, c = 0.24) => ({ y: h * y, w: w * N.w * k, d: d * p + back, z: (d * p - back) / 2, c }), L = N.l, P = N.p, up = max(0, N.tilt), dn = max(0, -N.tilt), tip = L * (0.2 + up * 0.24 - dn * 0.1), q = 0.86 + N.bulb * 0.42;
    b.loft([at(-L * 0.06 * (1 - up), 0.78, P * (0.35 + dn * 0.55)), at(tip, q, P * (1 + N.bulb * 0.16)), at(tip + L * 0.2, lerp(0.62, 0.86, N.bulb), P * (0.84 - up * 0.2)), at(lerp(tip + L * 0.2, L, 0.5), 0.56, P * (0.52 - up * 0.18 + N.hump * 0.42)), at(L, 0.4, P * 0.1)], nx, { y: h * (N.y - dn * 0.01), z: d * 0.5 });
    if (N.wing) for (const x of [-1, 1]) b.loft([{ y: 0, w: w * 0.045, d: d * P * 0.6 }, { y: h * (0.035 + N.wing * 0.03), w: w * 0.065, d: d * P * 0.8 }, { y: h * (0.06 + N.wing * 0.045), w: w * 0.03, d: d * P * 0.3 }], dk(nx, 0.015), { x: x * w * N.w * (0.42 + N.wing * 0.1), y: h * (N.y - 0.004), z: d * (0.5 + P * 0.2) });
  }
  for (const x of [-1, 1]) b.loft([{ y: -h * E.lobe * 0.03, w: w * 0.055, d: d * E.s * lerp(0.35, 0.72, E.lobe) }, { y: h * E.s * 0.3, w: w * 0.08, d: d * E.s * 0.72 }, { y: h * E.s * 0.75, w: w * 0.1, d: d * E.s * 1.02, z: -d * 0.01 }, { y: h * E.s * (1.12 + E.tip * 0.22), w: w * 0.05, d: d * E.s * lerp(0.78, 0.3, E.tip), z: -d * 0.02 }], dk(sk, 0.02), { x: x * w * 0.515, y: h * E.y, z: -d * 0.02, rz: -x * (0.06 + E.out * 0.5), ry: x * E.out * 0.55 });
  hair(b, D, s, o, ring); if (s.beard) beard(b, D, s, ring);
  hat(b, D, s, o, ring);
  const ex = w * 0.57, muff = /headphones|headset|hijab|ushanka|earmuffs|rainhood|swimcap|wig|beeveil/.test(o.hat ?? '');
  if (s.earrings && !muff) for (const x of [-1, 1]) b.add(ball(h * 0.035, 0xe5b84a, x * ex, h * 0.27, 0, 0));
  if (s.hearing && !muff) { b.loft([{ y: 0, w: w * 0.06, d: d * 0.09 }, { y: h * 0.2, w: w * 0.06, d: d * 0.08 }], 0xd9c3a5, { x: -ex - w * 0.01, y: h * 0.36, z: -d * 0.1 }); b.add(beam([-ex - w * 0.02, h * 0.54, -d * 0.08], [-ex - w * 0.02, h * 0.44, d * 0.04], 0.012, 0xeadcc4)); }
  if (o.acc?.includes('mask')) { b.loft([ring(-0.02, 0.7, 0.52, 0), ring(0.16, 0.9, 0.56, 0), ring(0.36, 0.86, 0.585, 0)], 0x9fc9dc); for (const x of [-1, 1]) b.box(w * 0.02, 0.012, d * 0.5, PAL.white, x * w * 0.5, h * 0.33, d * 0.24); }
  return b;
}

function glasses(b, D, s) {
  const { headH: h, headW: w, headD: d } = D, k = s.glasses, dark = k === 'shades', col = k === 'aviator' ? 0xc9a24a : k === 'cateye' ? 0x7a2f48 : dark ? 0x25232b : k === 'goggles' ? 0xd9a441 : k === 'roundtint' ? 0xd9a441 : s.grey > 0.5 ? 0x8a6b3a : 0x3a2f35;
  const gold = k === 'aviator' || k === 'halfmoon', z = d * 0.5 + 0.016 * D.k + 0.004, y = h * (s.age < 3 ? 0.4 : 0.455), r = D.headH * 0.152, gx = D.headH * 0.2 + (D.F.eye.gap - 24) * D.headH * 0.0045;
  for (const x of [-1, 1]) {
    if (k === 'goggles') { b.loft([{ y: -r * 0.9, w: r * 1.9, d: 0.03, c: 0.3 }, { y: r * 0.9, w: r * 2.1, d: 0.03, c: 0.3 }], 0x3f6f86, { x: x * gx, y, z }); b.loft([{ y: -r * 0.55, w: r * 1.3, d: 0.034, c: 0.3 }, { y: r * 0.55, w: r * 1.5, d: 0.034, c: 0.3 }], 0xa9dcea, { x: x * gx, y, z: z + 0.002 }); }
    else if (k === 'halfmoon') for (const [a, e] of [[[-1, 0], [1, 0]], [[-1, 0], [-0.5, -0.85]], [[-0.5, -0.85], [0.5, -0.85]], [[0.5, -0.85], [1, 0]]]) b.add(beam([x * gx + a[0] * r, y - r * 0.45 + a[1] * r, z], [x * gx + e[0] * r, y - r * 0.45 + e[1] * r, z], 0.011, 0xc9a24a));
    else if (dark || k === 'roundtint') b.loft([{ y: -r * 0.95, w: r * 1.6, d: 0.012 }, { y: -r * 0.2, w: r * 2.1, d: 0.014 }, { y: r * 0.75, w: r * 2.15, d: 0.014 }], dark ? col : 0xd08a4a, { x: x * gx, y, z, });
    else { // open frames so the eyes stay visible
      const n = k === 'square' || k === 'browline' ? 4 : 8, sq = n === 4, R = r * (sq ? 1.32 : 1.12), t = gold ? 0.011 : 0.011 + 0.004 * D.k, off = sq ? PI / 4 : PI / 8; if (k === 'browline') b.box(r * 2.2, r * 0.42, 0.018, 0x3a2a25, x * gx, y + r * 0.7, z); if (k === 'cateye') b.loft([{ y: 0, w: r * 0.5, d: 0.014 }, { y: r * 0.55, w: r * 0.16, d: 0.014, x: x * r * 0.24 }], col, { x: x * (gx + r * 1.0), y: y + r * 0.5, z });
      for (let i = 0; i < n; i++) { const a = off + i * 2 * PI / n, e = off + (i + 1) * 2 * PI / n; b.add(beam([x * gx + cos(a) * R, y + sin(a) * R, z], [x * gx + cos(e) * R, y + sin(e) * R, z], t, col)); }
    }
    // the arms start where this frame ends, go round the corner of the face, then back to the ear
    const ex = x * (gx + r * ({ goggles: 1.05, halfmoon: 1, square: 0.93, browline: 1.08 }[k] ?? (dark || k === 'roundtint' ? 1.06 : 1.04))), ey = y + (k === 'halfmoon' ? -r * 0.45 : k === 'browline' ? r * 0.7 : dark ? r * 0.5 : r * 0.35), hx = x * w * 0.525, m = k === 'halfmoon' ? 0xc9a24a : col;
    b.add(beam([ex, ey, z], [hx, y + r * 0.4, d * 0.46], 0.013, m)).add(beam([hx, y + r * 0.4, d * 0.46], [hx, y + r * 0.35, -d * 0.02], 0.013, m));
  }
  b.box(w * 0.12, 0.013, 0.014, col, 0, y + r * 0.25, z);
}

function beard(b, D, s, ring) {
  const { headH: h, headW: w, headD: d } = D, c = dk(s.hair.color, 0.02), k = s.beard;
  if (k === 'stubble') return; const J = max(0.86, D.F.jaw / 0.93, D.F.low / 1.02), low = D.F.chinL;
  if (k !== 'goatee' && k !== 'chops') for (const x of [-1, 1]) b.loft([{ y: 0, w: h * 0.05, d: 0.03 }, { y: w * 0.16, w: h * 0.09, d: 0.035 }], c, { x: x * w * 0.17, y: h * 0.275, z: d * 0.515, rz: x * PI / 2 - x * 0.22 });
  if (k === 'handlebar') for (const x of [-1, 1]) b.loft([{ y: 0, w: h * 0.06, d: 0.03 }, { y: h * 0.13, w: h * 0.02, d: 0.02, x: x * h * 0.03 }], c, { x: x * w * 0.32, y: h * 0.25, z: d * 0.52 });
  if (k === 'chops') for (const x of [-1, 1]) b.loft([{ y: h * 0.06, w: w * 0.14, d: d * 0.4, z: d * 0.05 }, { y: h * 0.24, w: w * 0.12, d: d * 0.36 }, { y: h * 0.52, w: w * 0.07, d: d * 0.2, z: -d * 0.03 }], c, { x: x * w * 0.48, z: d * 0.2 });
  if (k === 'long') b.loft([{ y: -h * 0.62, w: w * 0.2, d: d * 0.1, z: d * 0.42 }, { y: -h * 0.3, w: w * 0.6, d: d * 0.26, z: d * 0.4 }, { y: -h * 0.02, w: w * 0.84, d: d * 0.46, z: d * 0.32 }], tint(c, 0.03));
  if (k === 'full' || k === 'long') { b.loft([{ ...ring(-0.12 - low, 0.5 * J, 0.42, 0.0), c: 0.3 }, { ...ring(0.0, 0.86 * J, 0.555, 0.02) }, { ...ring(0.12, 1.0 * J, 0.545, 0.0) }, { ...ring(0.175, 1.03 * J, 0.53, 0.0) }], c); for (const x of [-1, 1]) b.box(w * 0.05, h * 0.32, d * 0.24, c, x * w * 0.505, h * 0.16, d * 0.12); }
  if (k === 'goatee') b.loft([{ y: -h * (0.09 + low), w: w * 0.14, d: d * 0.1 }, { y: h * 0.02, w: w * 0.3, d: d * 0.14 }, { y: h * 0.11, w: w * 0.24, d: d * 0.08 }], c, { z: d * 0.48 });
}

function hair(b, D, s, o, ring) {
  const { headH: h, headW: w, headD: d } = D, c = HATCAP.has(o.hat) && s.hair.temple != null ? s.hair.temple : s.hair.color, c2 = tint(c, 0.035), st = s.hair.style, hatted = HATCAP.has(o.hat), covered = hatted && !PERCHED.has(o.hat); // under a hat hair is trimmed to fit, never gone
  if (WRAPPED.has(o.hat)) return; const ct = s.hair.temple ?? c;
  // building blocks
  const cap = (y0 = 0.78, top = 1.1, k = 1.09) => { if (hatted) top = covered ? 1.02 : 1.05; b.loft([ring(y0, k, 0.53, 0.58), ring(min(0.95, top - 0.06), k * 0.96, 0.49, 0.54, 0.24), ring(top, k * 0.62, 0.28, 0.34, 0.3)], c); };
  const back = (y0 = 0.2, k = 1.1, f = 0.02, deep = 0.6) => b.loft([ring(y0, k * 0.94, f, deep - 0.05), ring(y0 + (0.8 - y0) * 0.4, k, f, deep), ring(covered ? 0.77 : 0.84, k, f, deep)], c);
  const sides = (y0, f = 0.3, t = 0.07) => { for (const x of [-1, 1]) b.loft([{ y: h * y0, w: w * t, d: d * (f + 0.2) }, { y: h * (covered ? 0.78 : 0.86), w: w * (t + 0.03), d: d * (f + 0.4) }], y0 < 0.4 ? mixHex(c, ct, 0.3) : ct, { x: x * w * 0.53, z: d * (f - 0.2) / 2 }); };
  const fringe = (y0, w0 = 0.98, x = 0, slant = 0) => { if (covered) b.loft([{ y: h * min(y0, 0.69), w: w * w0 * 0.9, d: d * 0.06 }, { y: h * 0.79, w: w * w0 * 0.94, d: d * 0.07 }], c2, { x: w * x * 0.4, z: d * 0.5 }); else b.loft([{ y: h * y0, w: w * w0 * 0.94, d: d * 0.07 }, { y: h * 0.9, w: w * w0, d: d * 0.14, z: -d * 0.03 }], c2, { x: w * x, z: d * 0.535, rz: slant }); };
  const puff = (r, x, y, z, col = c, det = 1) => b.add(ball(r * h, col, x * w, y * h, z * d, det));
  const strand = (pts, r0, r1, col = c) => { for (let i = 0; i + 1 < pts.length; i++) { const n = pts.length - 1; b.add(beam(pts[i].map((v, j) => v * [w, h, d][j]), pts[i + 1].map((v, j) => v * [w, h, d][j]), lerp(r0, r1, i / n) * h, i % 2 ? tint(col, 0.02) : col)); } };
  const locks = (n, y1, r) => { for (let i = 0; i < n; i++) { const a = lerp(-1.95, 1.95, i / (n - 1)); strand([[sin(a) * 0.52, 0.86, -cos(a) * 0.55], [sin(a) * 0.6, 0.45, -cos(a) * 0.62], [sin(a) * 0.62, y1, -cos(a) * 0.6]], r, r * 0.8, i % 2 ? c2 : c); } };
  switch (st) {
    case 'bald': break;
    case 'tuft': if (s.age > 0.6) cap(0.88, 1.05, 0.9); if (!hatted) { b.loft([{ y: 0, w: w * 0.18, d: d * 0.14 }, { y: h * 0.1, w: w * 0.15, d: d * 0.12, z: d * 0.04 }, { y: h * 0.17, w: w * 0.04, d: d * 0.05, z: d * 0.12 }], c, { y: h * 0.98, z: d * 0.02 }); } break;
    case 'balding': back(0.34, 1.08, 0.0, 0.58); sides(0.52, -0.02, 0.07); break;
    case 'buzz': cap(0.8, 1.045, 1.035); back(0.45, 1.04, 0.0, 0.56); break;
    case 'flattop': b.loft([ring(0.8, 1.06, 0.53, 0.57), ring(1.0, 1.08, 0.5, 0.56), ring(hatted ? 1.02 : 1.24, 1.02, 0.48, 0.5, 0.12)], c); back(0.42, 1.06, 0.0, 0.57); break;
    case 'short': cap(0.79, 1.1); back(0.3); sides(0.6, 0.12); fringe(0.76, 0.86); break;
    case 'sidepart': cap(0.8, 1.1); back(0.28); sides(0.56, 0.14); if (!hatted) { b.loft([ring(0.86, 0.8, 0.6, 0.3), ring(1.02, 0.82, 0.52, 0.34), ring(1.16, 0.52, 0.34, 0.24)], c2, { x: w * 0.12 }); } break;
    case 'quiff': cap(0.82, 1.08); back(0.28); sides(0.55, 0.1); if (!hatted) b.loft([{ y: 0, w: w * 0.86, d: d * 0.4 }, { y: h * 0.16, w: w * 0.88, d: d * 0.5, z: d * 0.08 }, { y: h * 0.3, w: w * 0.62, d: d * 0.26, z: d * 0.05 }], c2, { y: h * 0.86, z: d * 0.32 }); break;
    case 'spiky': cap(0.8, 1.06); back(0.3); sides(0.6, 0.1); if (!hatted) for (const [x, z, t] of [[-0.3, 0.3, 0.3], [0, 0.38, 0.15], [0.3, 0.3, -0.3], [-0.2, -0.02, 0.25], [0.2, 0, -0.25], [0, -0.28, 0]]) b.add(cone(h * 0.15, h * 0.32, c2, 0, 0, 0, 5), { x: x * w, y: h * 0.95, z: z * d, rz: t, rx: z * 0.9 }); break;
    case 'shaggy': cap(0.78, 1.14, 1.12); back(0.12, 1.14); sides(0.42, 0.18, 0.09); if (!hatted) { b.loft([{ y: 0, w: w * 0.6, d: d * 0.09 }, { y: h * 0.22, w: w * 0.64, d: d * 0.16, z: -d * 0.04 }], c2, { x: w * 0.2, y: h * 0.71, z: d * 0.545, rz: 0.12 }); b.loft([{ y: 0, w: w * 0.4, d: d * 0.08 }, { y: h * 0.17, w: w * 0.44, d: d * 0.14, z: -d * 0.04 }], c, { x: -w * 0.28, y: h * 0.76, z: d * 0.545, rz: -0.2 }); } break;
    case 'curtain': cap(0.84, 1.12, 1.1); back(0.05, 1.12); for (const x of [-1, 1]) b.loft([{ y: -h * 0.5, w: w * 0.1, d: d * 0.3 }, { y: 0, w: w * 0.3, d: d * 0.36 }], c2, { x: x * w * 0.42, y: h * 0.94, z: d * 0.36, rz: x * 0.16 }); break;
    case 'curly': case 'curlybob': case 'perm': {
      const low = st === 'curlybob' ? 0.08 : st === 'perm' ? 0.24 : 0.36; cap(0.8, 1.06, 1.08); back(low + 0.06, 1.1);
      const n = 9; for (let i = 0; i < n; i++) { const a = lerp(-2.05, 2.05, i / (n - 1)); puff(st === 'perm' ? 0.17 : 0.19, sin(a) * 0.5, lerp(low + 0.1, 0.62, i % 2), -cos(a) * 0.5, i % 2 ? c : c2, 0); }
      if (!hatted) { for (const [x, y, z] of [[-0.34, 0.92, 0.38], [0, 0.97, 0.44], [0.34, 0.92, 0.38], [-0.4, 0.98, 0], [0.4, 0.98, 0], [0, 1.1, 0.08], [-0.2, 1.05, -0.3], [0.22, 1.05, -0.3]]) puff(0.2, x, y, z, y > 1 ? c2 : c, 0); }
      else for (const [x, y, z] of covered ? [[-0.44, 0.68, 0.34], [0.44, 0.68, 0.34], [-0.2, 0.74, 0.46], [0.2, 0.74, 0.46]] : [[-0.34, 0.88, 0.4], [0, 0.9, 0.45], [0.34, 0.88, 0.4], [-0.46, 0.88, 0.05], [0.46, 0.88, 0.05]]) puff(covered ? 0.13 : 0.18, x, y, z, x ? c : c2, 0); break;
    }
    case 'afro': if (covered) { b.loft([ring(0.24, 1.1, -0.08, 0.62, 0.3), ring(0.44, 1.36, 0.04, 0.76, 0.3), ring(0.7, 1.36, 0.26, 0.76, 0.3), ring(0.8, 1.12, 0.3, 0.58, 0.3)], c); fringe(0.7, 0.96); }
      else if (hatted) { b.loft([ring(0.28, 1.12, -0.06, 0.62, 0.3), ring(0.48, 1.36, 0.05, 0.76, 0.3), ring(0.76, 1.42, 0.42, 0.78, 0.3), ring(0.94, 1.26, 0.5, 0.66, 0.3), ring(1.05, 0.86, 0.36, 0.44, 0.3)], c); b.loft([ring(0.79, 0.98, 0.54, 0), ring(0.93, 1.06, 0.54, 0)], c); } else { b.loft([ring(0.3, 1.12, -0.06, 0.62, 0.3), ring(0.5, 1.4, 0.05, 0.78, 0.3), ring(0.78, 1.52, 0.44, 0.84, 0.3), ring(1.05, 1.4, 0.52, 0.74, 0.3), ring(1.27, 1.0, 0.36, 0.5, 0.3), ring(1.38, 0.5, 0.14, 0.26, 0.3)], c); b.loft([ring(0.79, 0.98, 0.54, 0), ring(0.95, 1.1, 0.56, 0)], c); } break;
    case 'puffs': cap(0.82, 1.05, 1.05); back(0.4, 1.05, 0.0, 0.57); if (!hatted) for (const x of [-1, 1]) { puff(0.27, x * 0.5, 1.08, -0.08); puff(0.09, x * 0.36, 0.95, -0.04, s.accent ?? 0xe0a13a, 0); } else for (const x of [-1, 1]) { puff(0.22, x * 0.66, 0.46, -0.34); puff(0.08, x * 0.54, 0.56, -0.26, s.accent ?? 0xe0a13a, 0); } break;
    case 'receding': cap(0.88, 1.08, 1.05); back(0.32, 1.08); sides(0.55, 0.0, 0.07); if (!hatted) b.loft([{ y: 0, w: w * 0.4, d: d * 0.1 }, { y: h * 0.12, w: w * 0.5, d: d * 0.24, z: -d * 0.08 }], c2, { y: h * 0.9, z: d * 0.4 }); break;
    case 'undercut': cap(0.92, 1.08, 1.0); b.loft([ring(0.4, 1.03, 0.0, 0.55), ring(0.86, 1.04, 0.3, 0.56)], mixHex(ct, s.skin, 0.35)); if (!hatted) b.loft([ring(0.88, 0.96, 0.56, 0.5), ring(1.06, 0.98, 0.6, 0.46), ring(1.2, 0.66, 0.46, 0.3)], c2, { x: w * 0.07, rz: -0.05 }); else fringe(0.8, 0.8); break;
    case 'fauxhawk': b.loft([ring(0.42, 1.03, 0.0, 0.55), ring(0.92, 1.03, 0.5, 0.55)], mixHex(ct, s.skin, 0.3)); cap(0.9, 1.04, 0.96); if (!hatted) b.loft([ring(0.96, 0.5, 0.5, 0.5), ring(1.18, 0.42, 0.5, 0.44), ring(1.3, 0.24, 0.36, 0.26)], c2); break;
    case 'bowl': cap(0.8, 1.1, 1.14); back(0.4, 1.14, 0.1, 0.6); sides(0.58, 0.44, 0.1); fringe(0.74, 1.02); break;
    case 'slick': cap(0.86, 1.09, 1.07); back(0.24, 1.09, 0.0, 0.62); sides(0.6, -0.02, 0.06); if (!hatted) b.loft([ring(0.9, 0.9, 0.52, 0.5), ring(1.05, 0.84, 0.44, 0.52), ring(1.13, 0.5, 0.2, 0.42)], c2); break;
    case 'mullet': cap(0.8, 1.12, 1.09); sides(0.6, 0.1, 0.07); back(-0.18, 1.02, -0.2, 0.68); fringe(0.77, 0.8); if (!hatted) for (const x of [-0.28, 0, 0.28]) b.add(cone(h * 0.13, h * 0.24, c2, 0, 0, 0, 5), { x: x * w, y: h * 0.98, z: d * 0.2, rz: -x, rx: 0.3 }); break;
    case 'manbun': cap(0.84, 1.08, 1.05); back(0.36, 1.06); sides(0.6, -0.02, 0.06); if (!hatted) puff(0.17, 0, 1.05, -0.44, c2); else puff(0.15, 0, 0.44, -0.68, c2); break;
    case 'cornrows': b.loft([ring(0.42, 1.04, 0.0, 0.56), ring(0.84, 1.05, 0.5, 0.57), ring(covered ? 0.9 : 1.03, covered ? 1.0 : 0.66, 0.3, 0.36)], mixHex(c, s.skin, 0.25)); if (!covered) for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.21; strand([[x, 0.84, 0.52], [x * 0.9, 1.05 - abs(x) * 0.12, 0.2], [x * 0.9, 1.05 - abs(x) * 0.12, -0.28], [x * 0.9, 0.72, -0.6]], 0.085, 0.075); } for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.19; strand([[x, 0.7, -0.6], [x, 0.3, -0.63], [x * 1.1, -0.12, -0.58]], 0.075, 0.055); } break;
    case 'longcurly': cap(0.8, 1.1, 1.12); back(-0.1, 1.12, -0.06, 0.62); for (let i = 0; i < 13; i++) { const a = lerp(-2.0, 2.0, (i % 7) / 6), y = i < 7 ? 0.42 : -0.02 - (i % 2) * 0.1; puff(0.21, sin(a) * 0.6, y, -cos(a) * 0.56, i % 2 ? c : c2, 0); } if (!hatted) for (const [x, y, z] of [[-0.32, 0.94, 0.38], [0.02, 0.99, 0.42], [0.34, 0.93, 0.38], [-0.42, 1.0, -0.02], [0.42, 1.0, -0.02], [0, 1.12, -0.02]]) puff(0.2, x, y, z, c2, 0); else fringe(0.75, 0.9); break;
    case 'halfup': cap(0.8, 1.11, 1.09); back(-0.42, 1.08, -0.14, 0.6); sides(0.3, 0.06, 0.07); fringe(0.76, 0.62, 0.12, 0.08); if (!hatted) { puff(0.17, 0, 1.04, -0.42, c2); puff(0.07, 0, 0.94, -0.5, s.accent ?? 0xc97b5a, 0); } break;
    case 'spacebuns': cap(0.8, 1.1, 1.08); back(0.36, 1.08); fringe(0.74, 0.9); if (!hatted) for (const x of [-1, 1]) puff(0.19, x * 0.4, 1.12, -0.04, c2); else for (const x of [-1, 1]) puff(0.15, x * 0.58, 0.5, -0.3, c2); break;
    case 'sidebraid': cap(0.8, 1.11, 1.09); back(0.26, 1.09); sides(0.3, 0.1, 0.08); fringe(0.74, 0.62, -0.16, -0.14); for (let i = 0; i < 5; i++) puff(0.14 - i * 0.014, 0.6 - i * 0.03, 0.2 - i * 0.17, 0.02 + i * 0.075, i % 2 ? c2 : c, 0); puff(0.055, 0.46, -0.62, 0.38, s.accent ?? 0xc97b5a, 0); break;
    case 'crownbraid': cap(0.8, 1.09, 1.07); back(0.32, 1.08); fringe(0.79, 0.7, 0.1, 0.05); if (!covered) for (let i = 0; i < 9; i++) { const a = lerp(-1.75, 1.75, i / 8); puff(0.12, sin(a) * 0.5, 0.9 + cos(a) * 0.12, cos(a) * 0.36, i % 2 ? c2 : tint(c, -0.03), 0); } break;
    case 'fringebob': cap(0.8, 1.12, 1.13); back(0.12, 1.15, 0.08, 0.62); sides(0.1, 0.32, 0.11); fringe(0.7, 1.0); break;
    case 'mohawk': b.loft([ring(0.82, 1.02, 0.505, 0.55), ring(0.95, 0.88, 0.42, 0.48), ring(1.02, 0.52, 0.24, 0.3)], mixHex(s.skin, 0x2a211f, 0.35)); if (!hatted) for (let i = 0; i < 6; i++) { const a = lerp(0.75, -1.15, i / 5); b.loft([{ y: 0, w: w * 0.2, d: d * 0.28 }, { y: h * (0.5 - abs(i - 2) * 0.03), w: w * 0.09, d: d * 0.24 }], i % 2 ? c : tint(c, 0.06), { y: h * (0.6 + cos(a) * 0.38), z: sin(a) * d * 0.4, rx: a }); } break;
    case 'bob': cap(0.79, 1.12, 1.13); back(0.0, 1.16, 0.1, 0.62); sides(-0.02, 0.34, 0.11); fringe(0.735, 0.92); break;
    case 'pixie': cap(0.78, 1.12, 1.1); back(0.26, 1.1); sides(0.36, 0.16, 0.06); fringe(0.72, 0.6, 0.16, 0.12); break;
    case 'long': cap(0.8, 1.12, 1.11); back(-0.5, 1.1, -0.12, 0.62); sides(-0.22, 0.24, 0.1); if (!hatted) for (const x of [-1, 1]) b.loft([{ y: 0, w: w * 0.08, d: d * 0.1 }, { y: h * 0.24, w: w * 0.48, d: d * 0.14 }], c2, { x: x * w * 0.3, y: h * 0.76, z: d * 0.5, rz: x * 0.3 }); break;
    case 'wavy': cap(0.8, 1.13, 1.13); b.loft([ring(-0.42, 0.8, -0.16, 0.56), ring(-0.2, 1.22, -0.08, 0.72), ring(0.05, 1.06, -0.08, 0.6), ring(0.35, 1.26, 0.0, 0.7), ring(0.84, 1.12, 0.05, 0.6)], c); sides(0.06, 0.24, 0.12); fringe(0.74, 0.62, -0.16, -0.14); break;
    case 'ponytail': cap(0.8, 1.1, 1.07); back(0.42, 1.07); fringe(0.77, 0.7, 0.1, 0.06); puff(0.09, 0, 0.82, -0.62, s.accent ?? 0xc97b5a, 0); b.loft([{ y: -h * 0.85, w: w * 0.1, d: d * 0.1, z: -d * 0.06 }, { y: -h * 0.42, w: w * 0.34, d: d * 0.32, z: -d * 0.16 }, { y: -h * 0.05, w: w * 0.3, d: d * 0.3, z: -d * 0.1 }, { y: h * 0.06, w: w * 0.14, d: d * 0.16 }], c2, { y: h * 0.84, z: -d * 0.68 }); break;
    case 'pigtails': cap(0.8, 1.1, 1.08); back(0.4, 1.08); fringe(0.745, 0.9); for (const x of [-1, 1]) { puff(0.09, x * 0.56, 0.68, -0.18, s.accent ?? 0xe0a13a, 0); b.loft([{ y: -h * 0.52, w: w * 0.08, d: d * 0.08 }, { y: -h * 0.24, w: w * 0.28, d: d * 0.27 }, { y: 0, w: w * 0.14, d: d * 0.14 }], c2, { x: x * w * 0.64, y: h * 0.68, z: -d * 0.18, rz: x * 0.35 }); } break;
    case 'braid': cap(0.8, 1.1, 1.07); back(0.38, 1.07); fringe(0.77, 0.66, -0.12, -0.08); for (let i = 0; i < 5; i++) puff(0.15 - i * 0.016, 0.0, 0.48 - i * 0.2, -0.64 + i * 0.02, i % 2 ? c2 : c, 0); puff(0.055, 0, -0.5, -0.55, s.accent ?? 0xc97b5a, 0); break;
    case 'bun': cap(0.8, 1.1, 1.07); back(0.34, 1.07); fringe(0.78, 0.6, 0.12, 0.08); if (hatted) puff(0.2, 0, 0.42, -0.72, c2); else puff(0.23, 0, 1.12, -0.32, c2); break;
    case 'topknot': cap(0.82, 1.08, 1.05); back(0.42, 1.05); if (!hatted) { puff(0.2, 0, 1.2, -0.08, c2); puff(0.08, 0, 1.07, -0.06, s.accent ?? 0xc97b5a, 0); } else puff(0.18, 0, 0.46, -0.68, c2); break;
    case 'dreads': cap(0.8, 1.1, 1.08); back(0.4, 1.06); locks(9, -0.18, 0.12); break;
    case 'clown': cap(0.9, 1.04, 0.9); for (const x of [-1, 1]) { puff(0.32, x * 0.62, 0.72, -0.08); puff(0.26, x * 0.62, 0.42, -0.16, c2, 0); puff(0.22, x * 0.46, 0.98, -0.1, c2, 0); } break;
  }
  if (s.cowlick && !hatted && st !== 'tuft') { // signature: one lock that never lies flat
    const top = { afro: 1.32, quiff: 1.06, curly: 1.14, curlybob: 1.14, balding: 0.97 }[st] ?? 1.06;
    b.loft([{ y: 0, w: w * 0.17, d: d * 0.17 }, { y: h * 0.14, w: w * 0.13, d: d * 0.13, x: w * 0.03 }, { y: h * 0.24, w: w * 0.08, d: d * 0.08, x: w * 0.12 }, { y: h * 0.27, w: w * 0.02, d: d * 0.03, x: w * 0.2 }], st === 'balding' ? c : c2, { y: h * top, z: -d * 0.12, x: -w * 0.03 });
  }
}

function hat(b, D, s, o, ring) {
  if (!o.hat) return;
  const { headH: h, headW: w, headD: d } = D, c = o.hc ?? PAL.char, c2 = dk(c, 0.06), Y = (y, k, f = 0.55, bk = 0.6, ch = 0.24) => ring(y, k, f, bk, ch);
  const brim = (y, R, col = c2, t = 0.045) => b.add(cyl(R * w * 0.94, R * w, h * t, col, 0, h * y, -d * 0.02, 10));
  const visor = (y = 0.77, col = c2, dir = 1) => b.loft([{ y: 0, w: w * 0.8, d: d * 0.44, z: d * 0.2, c: 0.34 }, { y: h * 0.05, w: w * 0.86, d: d * 0.4, z: d * 0.15, c: 0.34 }], col, { y: h * y, z: d * 0.5 * dir, ry: dir < 0 ? PI : 0, rx: 0.12 });
  switch (o.hat) {
    case 'cap': case 'capback': b.loft([Y(0.76, 1.15), Y(0.98, 1.1, 0.52, 0.56), Y(1.16, 0.6, 0.28, 0.32)], c); visor(0.76, c2, o.hat === 'cap' ? 1 : -1); break;
    case 'visor': b.loft([Y(0.76, 1.13, 0.55, 0.6), Y(0.88, 1.13, 0.55, 0.6)], c); visor(0.77, c2); break;
    case 'toque': b.loft([Y(0.76, 1.12), Y(0.98, 1.08)], c); b.loft([Y(0.97, 1.02), Y(1.2, 1.42, 0.7, 0.72, 0.3), Y(1.42, 1.3, 0.62, 0.64, 0.3), Y(1.52, 0.8, 0.36, 0.38, 0.3)], tint(c, 0.01)); break;
    case 'hardhat': b.loft([Y(0.8, 1.2, 0.6, 0.64), Y(1.02, 1.12, 0.54, 0.58), Y(1.2, 0.66, 0.3, 0.34)], c); brim(0.77, 0.74, c); b.box(w * 0.16, h * 0.08, d * 0.95, tint(c, 0.08), 0, h * 1.15, -d * 0.02); visor(0.78, c); break;
    case 'beanie': b.loft([Y(0.86, 1.14), Y(1.08, 1.06, 0.5, 0.55), Y(1.24, 0.56, 0.24, 0.3)], c); b.loft([Y(0.73, 1.18, 0.57, 0.62), Y(0.9, 1.18, 0.57, 0.62)], tint(c, 0.07)); b.add(ball(h * 0.1, tint(c, 0.16), 0, h * 1.28, -d * 0.03, 0)); break;
    case 'police': case 'pilot': b.loft([Y(0.77, 1.12), Y(0.95, 1.13)], 0x1f2230); b.loft([Y(0.94, 1.14, 0.56, 0.6), Y(1.1, 1.42, 0.76, 0.68, 0.3), Y(1.18, 1.0, 0.5, 0.5, 0.3)], c); visor(0.77, 0x17181f); b.box(w * 0.2, h * 0.17, d * 0.05, 0xe5b84a, 0, h * 0.94, d * 0.62); if (o.hat === 'pilot') b.loft([Y(0.86, 1.15, 0.57, 0.62), Y(0.93, 1.15, 0.57, 0.62)], 0xe5b84a); break;
    case 'firehat': b.loft([Y(0.8, 1.2, 0.6, 0.64), Y(1.04, 1.1, 0.52, 0.56), Y(1.22, 0.6, 0.28, 0.32)], c); b.loft([{ y: 0, w: w * 1.42, d: d * 1.75, z: -d * 0.16, c: 0.32 }, { y: h * 0.06, w: w * 1.3, d: d * 1.55, z: -d * 0.12, c: 0.32 }], c2, { y: h * 0.75 }); b.box(w * 0.36, h * 0.3, d * 0.06, 0xf0c03e, 0, h * 0.86, d * 0.58); b.box(w * 0.1, h * 0.12, d * 0.9, c2, 0, h * 1.16, -d * 0.02); break;
    case 'straw': case 'sunhat': case 'bucket': case 'fedora': { const f = o.hat === 'fedora', bk = o.hat === 'bucket', R = f ? 0.82 : bk ? 0.78 : o.hat === 'sunhat' ? 1.16 : 1.02; b.loft([Y(0.8, 1.14), Y(1.06, 1.02, 0.48, 0.54), Y(f ? 1.24 : 1.18, 0.72, 0.36, 0.4)], c); brim(0.77, R, bk ? c2 : c); b.loft([Y(0.82, 1.17, 0.57, 0.62), Y(0.93, 1.13, 0.55, 0.6)], o.hat === 'straw' ? 0xa8553f : o.hat === 'sunhat' ? s.accent ?? 0xc97b5a : dk(c, 0.1)); break; }
    case 'flatcap': b.loft([Y(0.8, 1.14, 0.56, 0.6), Y(0.94, 1.26, 0.72, 0.62, 0.3), Y(1.08, 0.9, 0.5, 0.5, 0.3)], c); visor(0.79, c2); break;
    case 'beret': case 'dirberet': b.loft([{ y: 0, w: w * 1.05, d: d * 1.06, c: 0.28 }, { y: h * 0.12, w: w * 1.42, d: d * 1.36, x: w * 0.1, c: 0.3 }, { y: h * 0.26, w: w * 0.9, d: d * 0.86, x: w * 0.12, c: 0.3 }], c, { y: h * 0.84, z: -d * 0.03, rz: -0.12 }); b.box(w * 0.05, h * 0.09, w * 0.05, c2, w * 0.13, h * 1.07, -d * 0.03); break;
    case 'rainhood': b.loft([Y(0.1, 1.2, -0.02, 0.62), Y(0.5, 1.3, 0.1, 0.72), Y(0.84, 1.28, 0.3, 0.72)], c); b.loft([Y(0.79, 1.26, 0.62, 0.7), Y(1.02, 1.12, 0.56, 0.6), Y(1.18, 0.6, 0.3, 0.34)], c); break;
    case 'pillbox': b.loft([{ y: 0, w: w * 0.68, d: d * 0.68 }, { y: h * 0.2, w: w * 0.62, d: d * 0.62 }], c, { y: h * 1.0, x: w * 0.1, z: d * 0.04, rz: -0.12 }); b.box(w * 0.12, h * 0.08, d * 0.04, 0xe5b84a, w * 0.1, h * 1.05, d * 0.37); break;
    case 'nurse': b.loft([{ y: 0, w: w * 0.74, d: d * 0.3 }, { y: h * 0.24, w: w * 0.94, d: d * 0.24, z: -d * 0.04 }], c, { y: h * 0.97, z: d * 0.2 }); b.box(w * 0.2, h * 0.055, d * 0.03, 0xd8452f, 0, h * 1.06, d * 0.34); b.box(w * 0.065, h * 0.16, d * 0.032, 0xd8452f, 0, h * 1.008, d * 0.34); break;
    case 'mortar': b.loft([Y(0.8, 1.12), Y(1.06, 1.0, 0.48, 0.54)], c); b.box(w * 1.5, h * 0.05, d * 1.55, tint(c, 0.03), 0, h * 1.07, 0, { ry: 0.0 }); b.add(beam([0, h * 1.13, 0], [w * 0.72, h * 1.13, d * 0.4], 0.012, s.accent ?? 0xe5b84a)); b.box(w * 0.08, h * 0.4, w * 0.08, s.accent ?? 0xe5b84a, w * 0.72, h * 0.72, d * 0.4); break;
    case 'party': b.add(cone(h * 0.3, h * 0.62, c, 0, 0, 0, 7), { y: h * 1.02, x: w * 0.08, rz: -0.14 }); b.add(ball(h * 0.09, PAL.butter, 0, 0, 0, 0), { y: h * 1.64, x: w * 0.17 }); break;
    case 'clownhat': b.add(cyl(h * 0.17, h * 0.2, h * 0.26, c, 0, 0, 0, 8), { y: h * 1.0, x: w * 0.12, rz: -0.2 }); b.add(cyl(h * 0.32, h * 0.32, h * 0.03, c, 0, 0, 0, 8), { y: h * 1.0, x: w * 0.12, rz: -0.2 }); break;
    case 'headband': b.loft([Y(0.74, 1.13, 0.56, 0.61), Y(0.84, 1.13, 0.56, 0.61)], c); break;
    case 'headphones': case 'headset': for (const x of [-1, 1]) b.loft([{ y: 0, w: h * 0.34, d: h * 0.34, c: 0.3 }, { y: w * 0.13, w: h * 0.26, d: h * 0.26, c: 0.3 }], c, { x: x * w * 0.52, y: h * 0.44, rz: -x * PI / 2 }); { const A = 7, pt = i => { const a = PI * i / A; return [cos(a) * w * 0.63, h * 0.5 + sin(a) * h * 0.72, 0]; }; for (let i = 0; i < A; i++) b.add(beam(pt(i), pt(i + 1), 0.034, dk(c, 0.03))); } if (o.hat === 'headset') b.add(beam([-w * 0.58, h * 0.4, d * 0.1], [-w * 0.3, h * 0.18, d * 0.62], 0.016, 0x33302f)); break;
    case 'wig': b.loft([Y(0.78, 1.18, 0.56, 0.62), Y(1.0, 1.1, 0.5, 0.56), Y(1.14, 0.66, 0.3, 0.36)], c); for (const x of [-1, 1]) for (let i = 0; i < 4; i++) b.loft([{ y: 0, w: w * 0.24, d: d * 0.62, c: 0.3 }, { y: h * 0.19, w: w * 0.24, d: d * 0.62, c: 0.3 }], i % 2 ? c : c2, { x: x * w * 0.6, y: h * (0.72 - i * 0.24), z: -d * 0.12 }); b.loft([Y(-0.1, 1.1, -0.2, 0.62), Y(0.8, 1.16, -0.1, 0.64)], c2); break;
    case 'veil': b.loft([{ y: 0, w: w * 0.8, d: d * 0.24 }, { y: h * 0.13, w: w * 0.66, d: d * 0.18 }], 0xf4e3b0, { y: h * 1.04, z: d * 0.16 }); b.loft([Y(-1.5, 1.95, -0.62, 0.78, 0.2), Y(-0.4, 1.6, -0.56, 0.74, 0.2), Y(0.5, 1.36, -0.3, 0.74), Y(1.02, 1.16, 0.06, 0.62), Y(1.18, 0.7, 0.1, 0.36)], c); break;
    case 'earmuffs': for (const x of [-1, 1]) b.add(ball(h * 0.19, tint(c, 0.05), x * w * 0.6, h * 0.46, -d * 0.02, 1)); { const A = 7, pt = i => { const a = PI * i / A; return [cos(a) * w * 0.63, h * 0.5 + sin(a) * h * 0.72, 0]; }; for (let i = 0; i < A; i++) b.add(beam(pt(i), pt(i + 1), 0.026, 0x33302f)); } break;
    case 'ushanka': b.loft([Y(0.84, 1.16), Y(1.08, 1.14, 0.54, 0.58), Y(1.22, 0.86, 0.4, 0.44)], c); b.loft([Y(0.76, 1.24, 0.62, 0.66), Y(0.98, 1.26, 0.64, 0.66)], 0xcdb48a); for (const x of [-1, 1]) b.loft([{ y: 0, w: w * 0.1, d: d * 0.36 }, { y: h * 0.56, w: w * 0.13, d: d * 0.5 }], 0xcdb48a, { x: x * w * 0.6, y: h * 0.24, z: -d * 0.06 }); break;
    case 'souwester': b.loft([Y(0.8, 1.16), Y(1.06, 1.06, 0.5, 0.56), Y(1.2, 0.6, 0.3, 0.34)], c); b.loft([{ y: -h * 0.1, w: w * 1.62, d: d * 1.8, z: -d * 0.2, c: 0.32 }, { y: h * 0.05, w: w * 1.2, d: d * 1.3, z: -d * 0.05, c: 0.3 }], c2, { y: h * 0.78 }); break;
    case 'sailorcap': b.loft([Y(0.95, 1.0, 0.46, 0.5), Y(1.06, 1.02, 0.48, 0.52)], 0x2d4a7a); b.loft([Y(1.05, 1.14, 0.56, 0.6, 0.3), Y(1.2, 1.18, 0.58, 0.62, 0.3), Y(1.23, 0.9, 0.44, 0.48, 0.3)], c); break;
    case 'bakercap': b.loft([Y(0.93, 1.02, 0.48, 0.52), Y(1.06, 1.04, 0.5, 0.54)], c); b.loft([Y(1.04, 1.12, 0.56, 0.58, 0.3), Y(1.18, 1.1, 0.52, 0.56, 0.3), Y(1.24, 0.7, 0.3, 0.36, 0.3)], tint(c, -0.03)); break;
    case 'skihat': b.loft([Y(0.86, 1.14), Y(1.08, 1.06, 0.5, 0.55), Y(1.24, 0.56, 0.24, 0.3)], c); b.loft([Y(0.73, 1.18, 0.57, 0.62), Y(0.84, 1.18, 0.57, 0.62)], tint(c, 0.07)); b.loft([Y(0.86, 1.2, 0.58, 0.62), Y(0.94, 1.2, 0.58, 0.62)], 0x33302f); b.loft([{ y: 0, w: w * 0.8, d: d * 0.12 }, { y: h * 0.2, w: w * 0.86, d: d * 0.12 }], 0xe59a58, { y: h * 0.81, z: d * 0.6 }); b.add(ball(h * 0.11, PAL.white, 0, h * 1.3, -d * 0.03, 0)); break;
    case 'swimcap': b.loft([Y(0.34, 1.05, -0.02, 0.57), Y(0.76, 1.08, 0.3, 0.6), Y(0.8, 1.08, 0.54, 0.6), Y(1.0, 0.9, 0.44, 0.48), Y(1.08, 0.5, 0.22, 0.28)], c); b.box(w * 0.14, h * 0.05, d * 1.04, tint(c, -0.12), 0, h * 1.02, -d * 0.04); break;
    case 'bikehelmet': case 'helmet': { const f = o.hat === 'helmet'; b.loft([Y(0.8, 1.2, 0.58, 0.64), Y(1.02, 1.16, 0.56, 0.62), Y(1.2, 0.76, 0.38, 0.44)], c); if (f) { b.loft([Y(0.12, 1.18, -0.05, 0.62), Y(0.5, 1.26, 0.06, 0.68), Y(0.84, 1.22, 0.2, 0.66)], c); b.box(w * 0.2, h * 0.05, d * 1.0, PAL.white, 0, h * 1.18, 0); } else { for (const x of [-0.28, 0, 0.28]) b.box(w * 0.1, h * 0.07, d * 0.8, dk(c, 0.2), x * w, h * (1.17 - abs(x) * 0.22), -d * 0.02); for (const x of [-1, 1]) b.add(beam([x * w * 0.55, h * 0.78, 0.0], [x * w * 0.4, h * 0.0, d * 0.16], 0.014, 0x33302f)); } visor(0.79, dk(c, 0.08)); break; }
    case 'beeveil': brim(0.84, 1.02, c); b.loft([Y(0.85, 1.12), Y(1.12, 1.0, 0.48, 0.52), Y(1.2, 0.6, 0.3, 0.34)], c); for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI + 0.31, q = 0.9; b.add(beam([cos(a) * w * q, h * 0.85, sin(a) * d * q], [cos(a) * w * 0.7, -h * 0.12, sin(a) * d * 0.72], 0.007, 0x4a4650)); } for (const [y, q] of [[0.55, 0.84], [0.22, 0.77], [-0.1, 0.71]]) for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI + 0.31, e = (i + 1) / 10 * 2 * PI + 0.31; b.add(beam([cos(a) * w * q, h * y, sin(a) * d * q], [cos(e) * w * q, h * y, sin(e) * d * q], y < 0 ? 0.022 : 0.007, y < 0 ? c : 0x4a4650)); } break;
    case 'bandana': b.loft([Y(0.8, 1.13, 0.55, 0.6), Y(1.0, 1.06, 0.5, 0.55), Y(1.13, 0.66, 0.3, 0.36)], c); b.loft([Y(0.77, 1.15, 0.56, 0.61), Y(0.87, 1.15, 0.56, 0.61)], c2); b.add(ball(h * 0.08, c2, 0, h * 0.76, -d * 0.66, 0)); for (const x of [-1, 1]) b.loft([{ y: -h * 0.22, w: w * 0.18, d: 0.02 }, { y: 0, w: w * 0.07, d: 0.02 }], c2, { x: x * w * 0.08, y: h * 0.76, z: -d * 0.67, rz: x * 0.4 }); for (const [x, y] of [[-0.3, 0.92], [0.02, 0.96], [0.32, 0.91]]) b.box(w * 0.07, h * 0.045, 0.012, PAL.white, x * w, h * y, d * 0.535); break;
    case 'bowler': case 'tophat': { const t = o.hat === 'tophat'; b.loft(t ? [Y(0.8, 1.04, 0.5, 0.54), Y(1.5, 1.1, 0.53, 0.57), Y(1.52, 1.08, 0.52, 0.56)] : [Y(0.8, 1.1), Y(1.06, 1.06, 0.5, 0.55, 0.3), Y(1.22, 0.7, 0.32, 0.38, 0.3)], c); brim(0.77, 0.78, c); b.loft([Y(0.82, 1.13, 0.55, 0.59), Y(0.93, 1.13, 0.55, 0.59)], t ? s.accent ?? 0x8a2f44 : dk(c, 0.1)); break; }
    case 'cowboy': b.loft([Y(0.8, 1.12), Y(1.16, 1.0, 0.48, 0.54), Y(1.3, 0.8, 0.4, 0.46)], c); b.box(w * 0.2, h * 0.05, d * 0.66, dk(c, 0.12), 0, h * 1.27, -d * 0.03); b.loft([{ y: 0, w: w * 1.5, d: d * 1.75, c: 0.34 }, { y: h * 0.04, w: w * 1.5, d: d * 1.75, c: 0.34 }], c, { y: h * 0.77 }); for (const x of [-1, 1]) b.loft([{ y: 0, w: w * 0.08, d: d * 1.3, c: 0.3 }, { y: h * 0.17, w: w * 0.06, d: d * 1.0, x: x * w * 0.1, c: 0.3 }], dk(c, 0.03), { x: x * w * 0.76, y: h * 0.78 }); b.loft([Y(0.82, 1.15, 0.56, 0.6), Y(0.92, 1.13, 0.55, 0.6)], 0x5b3d2a); break;
    case 'crown': b.loft([Y(0.96, 1.0, 0.47, 0.51), Y(1.08, 1.04, 0.49, 0.53)], c); for (let i = 0; i < 7; i++) { const a = i / 7 * 2 * PI + 0.22; b.add(cone(h * 0.07, h * 0.2, c, cos(a) * w * 0.46, h * 1.06, sin(a) * d * 0.46, 4)); } b.box(w * 0.1, h * 0.08, 0.014, 0xc0392f, 0, h * 0.98, d * 0.5); break;
    case 'hijab': b.loft([Y(-0.16, 1.24, 0.38, 0.62, 0.3), Y(0.02, 1.16, 0.42, 0.62), Y(0.1, 1.14, 0.3, 0.64), Y(0.16, 1.14, 0.0, 0.64), Y(0.5, 1.2, 0.1, 0.68), Y(0.8, 1.16, 0.3, 0.66)], c); b.loft([Y(0.78, 1.16, 0.56, 0.66), Y(0.98, 1.1, 0.52, 0.6), Y(1.12, 0.66, 0.3, 0.38)], c); b.loft([Y(0.77, 1.02, 0.555, 0.0), Y(0.84, 1.04, 0.56, 0.0)], c2); break;
    case 'turban': b.loft([Y(0.4, 1.06, -0.1, 0.6), Y(0.74, 1.14, 0.2, 0.64)], c2); for (let i = 0; i < 4; i++) b.loft([Y(0.74 + i * 0.13, 1.26 - i * 0.06, 0.62 - i * 0.03, 0.66 - i * 0.03, 0.3), Y(0.89 + i * 0.13, 1.22 - i * 0.13, 0.6 - i * 0.06, 0.64 - i * 0.06, 0.3)], i % 2 ? c2 : c, { rz: i % 2 ? 0.05 : -0.05 }); break;
    case 'kippah': b.loft([Y(1.05, 0.62, 0.16, 0.42, 0.3), Y(1.16, 0.4, 0.08, 0.3, 0.3)], c); break;
    case 'headlamp': b.loft([Y(0.78, 1.13, 0.56, 0.61), Y(0.86, 1.13, 0.56, 0.61)], c); b.add(cyl(h * 0.1, h * 0.12, 0.03, PAL.steel, 0, 0, 0, 8), { y: h * 0.86, z: d * 0.56, rx: PI / 2 }); b.add(cyl(h * 0.075, h * 0.075, 0.034, PAL.butter, 0, 0, 0, 8), { y: h * 0.86, z: d * 0.56, rx: PI / 2 }); break;
    case 'shadesup': for (const x of [-1, 1]) b.loft([{ y: 0, w: w * 0.34, d: 0.014 }, { y: h * 0.13, w: w * 0.38, d: 0.014 }], c, { x: x * w * 0.23, y: h * 0.96, z: d * 0.56, rx: -0.5 }); b.box(w * 0.16, 0.014, 0.014, c, 0, h * 1.03, d * 0.52); break;
    case 'veilhat': b.loft([{ y: 0, w: w * 0.8, d: d * 0.7 }, { y: h * 0.16, w: w * 0.72, d: d * 0.62 }], c, { y: h * 1.02, x: w * 0.12, rz: -0.16 }); b.add(cyl(w * 0.7, w * 0.72, h * 0.03, c, 0, 0, 0, 9), { y: h * 1.0, x: w * 0.1, rz: -0.16 }); b.add(ball(h * 0.09, 0x6d4a5e, w * 0.38, h * 1.12, d * 0.2, 0)); break;
  }
}

// ─── hand props ──────────────────────────────────────────────────────────────
// Grip at the origin, y up, +z away from the body. hold: 'low' hanging, 'mid' forearm forward, 'up' raised, 'floor' stick to the ground.

const G = 0x33302f;
const PROPS = {
  cup: ['mid', () => group(cyl(0.045, 0.036, 0.11, PAL.white, 0, -0.04, 0, 7), cyl(0.048, 0.048, 0.018, 0x7a5538, 0, 0.07, 0, 7), cyl(0.047, 0.043, 0.045, 0xa8683f, 0, -0.01, 0, 7))],
  clipboard: ['mid', () => at(group(box(0.23, 0.31, 0.018, 0x9a6b43, 0, -0.06, 0), box(0.19, 0.25, 0.01, PAL.white, 0, -0.045, -0.013), box(0.09, 0.035, 0.03, PAL.steel, 0, 0.225, -0.005)), 0.04, 0, 0.03)],
  tray: ['tray', () => group(cyl(0.21, 0.18, 0.02, PAL.steel, 0, 0.02, 0, 10), cyl(0.03, 0.02, 0.12, 0xd98d6a, 0.07, 0.04, 0.03, 6), cyl(0.03, 0.02, 0.1, PAL.butter, -0.07, 0.04, -0.03, 6), cyl(0.035, 0.03, 0.07, PAL.white, 0.01, 0.04, -0.1, 7))],
  spoon: ['up', () => group(box(0.022, 0.36, 0.022, PAL.oak, 0, -0.08, 0), at(ball(0.05, PAL.oak, 0, 0.3, 0, 0), 0, 0.31, 0))],
  briefcase: ['low', () => group(box(0.1, 0.27, 0.4, 0x5b3d2a, 0, -0.32, 0), box(0.025, 0.05, 0.14, G, 0, -0.05, 0), box(0.106, 0.03, 0.06, PAL.mustard, 0, -0.14, 0.09), box(0.106, 0.03, 0.06, PAL.mustard, 0, -0.14, -0.09))],
  toolbox: ['low', () => group(box(0.17, 0.18, 0.38, 0xc0392f, 0, -0.27, 0), box(0.18, 0.03, 0.39, 0x8a2a24, 0, -0.1, 0), box(0.025, 0.09, 0.2, G, 0, -0.08, 0))],
  suitcase: ['low', () => group(box(0.17, 0.4, 0.32, 0x3f4f74, 0, -0.62, 0), box(0.18, 0.03, 0.33, 0x2b3654, 0, -0.42, 0), box(0.02, 0.22, 0.02, PAL.steel, 0, -0.22, 0.06), box(0.02, 0.22, 0.02, PAL.steel, 0, -0.22, -0.06), box(0.03, 0.03, 0.16, G, 0, -0.01, 0))],
  bag: ['low', () => group(box(0.12, 0.24, 0.28, 0xb98d5a, 0, -0.38, 0), box(0.02, 0.16, 0.02, 0x7a5538, 0, -0.15, 0.08), box(0.02, 0.16, 0.02, 0x7a5538, 0, -0.15, -0.08), box(0.02, 0.02, 0.18, 0x7a5538, 0, 0, 0))],
  bags: ['low', () => group(box(0.18, 0.26, 0.24, PAL.sand, 0, -0.34, 0), box(0.02, 0.1, 0.12, PAL.walnut, 0, -0.09, 0), cone(0.05, 0.12, PAL.leaf, 0.03, -0.09, 0.05, 5))],
  wrench: ['up', () => group(box(0.035, 0.3, 0.022, PAL.steel, 0, -0.1, 0), box(0.1, 0.06, 0.028, PAL.steel, 0, 0.18, 0), box(0.03, 0.06, 0.028, PAL.steel, 0.035, 0.24, 0), box(0.03, 0.06, 0.028, PAL.steel, -0.035, 0.24, 0))],
  book: ['mid', () => group(box(0.18, 0.24, 0.05, 0x7a3440, 0, -0.06, 0), box(0.165, 0.22, 0.055, PAL.cream, 0.012, -0.05, 0))],
  books: ['mid', () => group(box(0.26, 0.05, 0.19, PAL.teal, 0, -0.02, 0.05), box(0.24, 0.045, 0.18, PAL.mustard, 0.01, 0.03, 0.05), box(0.25, 0.05, 0.17, PAL.clay, -0.01, 0.075, 0.05))],
  openbook: ['mid', () => openBook(0x4a352b)],
  scroll: ['mid', () => group(beam([-0.13, 0, 0], [0.13, 0, 0], 0.05, PAL.cream), beam([-0.02, 0, 0], [0.02, 0, 0], 0.058, 0xd8452f))],
  crate: ['two', () => group(box(0.4, 0.2, 0.28, 0xb08357, 0, -0.06, 0), ...[-0.12, 0, 0.12].map((x, i) => ball(0.065, [0xd8452f, 0xe6a02f, 0x7fa650][i], x, 0.15, 0.03, 0)), ball(0.06, 0x7fa650, -0.06, 0.15, -0.07, 0), ball(0.06, 0xd8452f, 0.07, 0.15, -0.07, 0))],
  radio: ['up', () => group(box(0.055, 0.14, 0.04, 0x26262c, 0, -0.05, 0), box(0.012, 0.12, 0.012, 0x26262c, 0.018, 0.09, 0))],
  axe: ['up', () => group(box(0.03, 0.72, 0.03, PAL.oak, 0, -0.34, 0), box(0.03, 0.1, 0.18, 0xc0392f, 0, 0.27, 0.06), box(0.024, 0.16, 0.05, PAL.steel, 0, 0.24, 0.16))],
  gavel: ['up', () => group(box(0.026, 0.27, 0.026, 0x8a5f38, 0, -0.06, 0), beam([0, 0.22, -0.09], [0, 0.22, 0.09], 0.09, 0x6a4630))],
  mic: ['mic', () => group(cyl(0.022, 0.016, 0.16, G, 0, -0.06, 0, 6), ball(0.042, PAL.steel, 0, 0.12, 0, 0))],
  record: ['mid', () => group(at(group(cyl(0.16, 0.16, 0.012, 0x1c1b21, 0, 0, 0, 14), cyl(0.05, 0.05, 0.016, 0xff7d9c, 0, 0, 0, 8)), 0, 0.09, 0)).children[0].rotateX(PI / 2).parent],
  palette: ['mid', () => group(cyl(0.17, 0.17, 0.016, 0xc89a64, 0, 0.02, 0.05, 9), ...[0xe2553d, 0xeaa62b, 0x2b9f97, 0x3f7fc4, 0xf7f3ea].map((c, i) => ball(0.027, c, cos(i * 1.1) * 0.11, 0.045, 0.05 + sin(i * 1.1) * 0.11, 0)))],
  ball: ['mid', () => group(ball(0.125, 0xd9803f, 0, 0.1, 0.05, 1))],
  float: ['low', () => group(box(0.07, 0.72, 0.18, 0xe2452f, 0, -0.42, 0.02), box(0.074, 0.08, 0.184, PAL.white, 0, -0.2, 0.02), box(0.074, 0.08, 0.184, PAL.white, 0, 0.05, 0.02))],
  ring: ['low', () => { const g = group(); for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI, e = (i + 1) / 10 * 2 * PI, R = 0.24; g.add(beam([0, -0.22 + sin(a) * R, cos(a) * R], [0, -0.22 + sin(e) * R, cos(e) * R], 0.1, i % 2 ? PAL.white : 0xef7a4b)); } return g; }],
  flask: ['up', () => group(cyl(0.022, 0.024, 0.1, PAL.mint, 0, 0.03, 0, 7), cyl(0.026, 0.085, 0.12, 0x74c69d, 0, -0.08, 0, 8), cyl(0.03, 0.03, 0.02, PAL.white, 0, 0.12, 0, 7))],
  bouquet: ['two', () => group(cone(0.075, 0.2, 0x7fa06a, 0, 0, 0, 6).rotateX(PI).translateY(-0.12), ...[[0, 0.12, 0, 0xf4b7b0], [0.075, 0.09, 0.02, PAL.white], [-0.075, 0.09, 0.02, 0xe88f86], [0, 0.08, 0.08, PAL.white], [0.03, 0.1, -0.06, 0xe88f86], [-0.045, 0.13, 0.04, 0xf6dfa4]].map(([x, y, z, c]) => ball(0.055, c, x, y, z, 0)))],
  balloons: ['up', () => group(...[[-0.2, 0.95, 0xe2553d], [0.17, 1.02, 0x3f7fc4], [0, 1.22, 0xeaa62b]].flatMap(([x, y, c]) => [ball(0.16, c, x, y, 0, 1), cone(0.03, 0.05, c, x, y - 0.18, 0, 5), beam([0, 0, 0], [x, y - 0.17, 0], 0.007, PAL.cream)]))],
  map: ['mid', () => group(box(0.15, 0.22, 0.012, PAL.butter, -0.07, -0.02, 0.04), box(0.15, 0.22, 0.012, PAL.mint, 0.08, -0.02, 0.05), box(0.05, 0.05, 0.014, 0xd8452f, 0.06, 0.08, 0.047))],
  pole: ['floor', () => group(box(0.03, 1.05, 0.03, 0x8a6b4c, 0, 0, 0), box(0.045, 0.14, 0.045, G, 0, 0.9, 0))],
  pitchfork: ['floor', () => group(box(0.032, 1.2, 0.032, PAL.oak, 0, 0, 0), box(0.24, 0.03, 0.03, PAL.steel, 0, 1.2, 0), ...[-0.1, 0, 0.1].map(x => box(0.02, 0.24, 0.02, PAL.steel, x, 1.22, 0)))],
  cane: ['floor', () => group(box(0.03, 1.0, 0.03, 0x6a4630, 0, 0, 0), box(0.034, 0.034, 0.13, 0x6a4630, 0, 1.0, 0.02), box(0.036, 0.04, 0.036, G, 0, 0, 0))],
  marshmallow: ['mid', () => group(beam([0, 0, 0], [0, 0.22, 0.62], 0.016, 0x7a5a3c), at(cyl(0.035, 0.035, 0.06, PAL.white, 0, 0, 0, 7), 0, 0.2, 0.62))],
  umbrella: ['up', s => umbrella(s?.style?.umb ?? 0xc65a44)], umbrellaB: ['up', () => umbrella(0x35283d)],
  flower: ['up', () => group(box(0.014, 0.24, 0.014, PAL.moss, 0, -0.08, 0), ball(0.05, PAL.white, 0, 0.18, 0, 0), ball(0.024, PAL.mustard, 0, 0.2, 0.03, 0))],
  gamepad: ['mid', () => group(box(0.2, 0.05, 0.11, 0x33323c, 0.08, 0, 0.03), box(0.03, 0.02, 0.03, 0x74d6c4, 0.14, 0.05, 0.03), box(0.03, 0.02, 0.03, 0xe2553d, 0.02, 0.05, 0.03))],
  bottle: ['mid', () => group(cyl(0.034, 0.036, 0.16, 0x7fc4dc, 0, -0.06, 0, 7), cyl(0.018, 0.022, 0.05, 0xef7a4b, 0, 0.1, 0, 6))],
  torch: ['mid', () => group(beam([0, 0, -0.08], [0, 0, 0.12], 0.045, 0x26262c), beam([0, 0, 0.12], [0, 0, 0.18], 0.07, PAL.butter))],
  bigcam: ['shoulder', () => group(box(0.15, 0.19, 0.4, 0x34353e, 0, 0, 0), beam([0, 0.09, 0.2], [0, 0.09, 0.36], 0.12, 0x23252e), beam([0, 0.09, 0.36], [0, 0.09, 0.38], 0.09, PAL.screen), box(0.04, 0.05, 0.22, 0x23252e, 0, 0.23, 0.02), box(0.03, 0.05, 0.03, 0x23252e, 0, 0.19, 0.08), box(0.03, 0.03, 0.03, 0xe2352f, 0.05, 0.19, 0.17), box(0.09, 0.13, 0.12, 0x4a4c55, 0, 0.03, -0.24))],
  megaphone: ['mic', () => group(beam([0, 0, 0], [0, 0.1, 0], 0.03, G), at(cyl(0.12, 0.035, 0.28, 0xf0e8d8, 0, 0, 0, 8), 0, 0.13, -0.06).rotateX(PI / 2), at(cyl(0.128, 0.12, 0.03, 0xd8452f, 0, 0, 0, 8), 0, 0.13, 0.22).rotateX(PI / 2))],
  keys: ['mid', () => group(box(0.02, 0.09, 0.012, PAL.mustard, 0, -0.1, 0), box(0.05, 0.05, 0.012, PAL.mustard, 0, -0.03, 0))],
  teddy: ['low', () => group(ball(0.085, 0xb07a4a, 0, -0.16, 0, 1), ball(0.068, 0xb9875a, 0, -0.03, 0, 1), ...[-1, 1].flatMap(x => [ball(0.028, 0xb07a4a, x * 0.05, 0.03, 0, 0), ball(0.035, 0xb07a4a, x * 0.07, -0.23, 0.04, 0), ball(0.03, 0xb07a4a, x * 0.09, -0.12, 0.02, 0)]), ball(0.027, PAL.cream, 0, -0.045, 0.055, 0))],
  lollipop: ['up', () => group(box(0.012, 0.16, 0.012, PAL.white, 0, -0.04, 0), cyl(0.065, 0.065, 0.025, 0xe2553d, 0, 0, 0, 9).rotateX(PI / 2).translateZ(-0.16), cyl(0.036, 0.036, 0.03, PAL.butter, 0, 0, 0, 8).rotateX(PI / 2).translateZ(-0.16))],
  kite: ['up', () => group(beam([0, 0, 0], [0.12, 0.8, -0.2], 0.008, PAL.cream), at(box(0.26, 0.26, 0.012, 0x3f7fc4, 0, 0, 0), 0.14, 0.8, -0.2).rotateZ(PI / 4), box(0.05, 0.05, 0.02, 0xeaa62b, 0.12, 0.7, -0.19), box(0.05, 0.05, 0.02, 0xe2553d, 0.09, 0.6, -0.16))],
  skateboard: ['low', () => group(box(0.03, 0.2, 0.6, 0xa8683f, 0, -0.12, 0), box(0.034, 0.12, 0.3, 0x74c6b0, 0.002, -0.08, 0), ...[-0.2, 0.2].flatMap(z => [-0.09, 0.05].map(y => box(0.05, 0.05, 0.05, PAL.cream, -0.035, y - 0.01, z))))],
  // pose tools
  phone: [null, () => group(box(0.075, 0.15, 0.014, 0x26262c, 0, -0.04, 0), box(0.062, 0.125, 0.006, PAL.screen, 0, -0.028, -0.01))],
  hammer: [null, () => group(box(0.03, 0.32, 0.03, PAL.oak, 0, -0.06, 0), box(0.06, 0.07, 0.17, PAL.steel, 0, 0.25, 0.01))],
  brush: [null, () => group(box(0.018, 0.26, 0.018, PAL.oak, 0, -0.08, 0), box(0.024, 0.04, 0.024, PAL.steel, 0, 0.18, 0), cone(0.018, 0.06, 0xe2553d, 0, 0.22, 0, 5))],
  pan: [null, () => group(cyl(0.15, 0.12, 0.05, 0x33343c, 0, 0, 0.24, 9), cyl(0.12, 0.12, 0.012, 0x4a4c55, 0, 0.042, 0.24, 9), beam([0, 0.02, -0.03], [0, 0.03, 0.11], 0.03, 0x6a4630), box(0.07, 0.02, 0.06, PAL.butter, 0.02, 0.05, 0.25), box(0.05, 0.02, 0.05, 0xe2553d, -0.045, 0.05, 0.21))],
  spatula: [null, () => group(beam([0, 0.03, 0], [0, -0.05, 0.2], 0.018, PAL.oak), at(box(0.07, 0.012, 0.09, PAL.steel, 0, 0, 0), 0, -0.07, 0.23))],
  fork: [null, () => group(beam([0, 0, -0.05], [0, 0.02, 0.1], 0.013, PAL.steel), box(0.035, 0.012, 0.05, PAL.steel, 0, 0.015, 0.12), ball(0.024, 0xd98d50, 0, 0.035, 0.14, 0))],
  knife: [null, () => group(beam([0, 0, -0.06], [0, 0, 0.05], 0.028, 0x4a352b), box(0.01, 0.055, 0.17, PAL.steel, 0, -0.035, 0.13))],
  broom: ['floor', () => group(box(0.03, 1.3, 0.03, PAL.oak, 0, 0.1, 0), box(0.26, 0.07, 0.06, 0xa8553f, 0, 0.13, 0), box(0.31, 0.14, 0.09, 0xe0bd6e, 0, 0, 0))],
  glass: [null, () => group(cyl(0.036, 0.03, 0.12, 0xf0c35a, 0, -0.05, 0, 7), cyl(0.038, 0.038, 0.02, PAL.white, 0, 0.07, 0, 7))],
  water: [null, () => group(cyl(0.036, 0.03, 0.12, 0xa9dcea, 0, -0.05, 0, 7))],
  wine: [null, () => group(cyl(0.04, 0.02, 0.07, 0x8a2f44, 0, 0.03, 0, 7), cyl(0.008, 0.008, 0.07, PAL.fog, 0, -0.04, 0, 5), cyl(0.032, 0.032, 0.008, PAL.fog, 0, -0.045, 0, 7))],
  beer: [null, () => group(cyl(0.047, 0.044, 0.12, 0xe0a13a, 0, -0.06, 0, 8), cyl(0.052, 0.048, 0.035, PAL.white, 0, 0.055, 0, 8), box(0.02, 0.09, 0.05, 0xe8c98a, 0, -0.045, 0.06))],
  mug: [null, s => group(cyl(0.045, 0.042, 0.1, s?.style?.fav2 ?? PAL.coral, 0, -0.05, 0, 8), cyl(0.038, 0.038, 0.006, 0x5b3d2a, 0, 0.048, 0, 8))],
  teacup: [null, () => group(cyl(0.05, 0.03, 0.06, PAL.white, 0, -0.01, 0, 8), cyl(0.042, 0.042, 0.006, 0xb8743a, 0, 0.047, 0, 8), cyl(0.07, 0.055, 0.012, 0x7f93a6, 0, -0.03, 0, 9))],
  juice: [null, () => group(box(0.065, 0.11, 0.045, 0xe59a58, 0, -0.05, 0), box(0.067, 0.04, 0.047, PAL.butter, 0, -0.02, 0), beam([0.01, 0.06, 0], [-0.005, 0.13, -0.01], 0.01, PAL.white))],
  notepad: [null, () => at(group(box(0.16, 0.012, 0.21, 0x4f8f8f, 0, 0, 0), box(0.145, 0.014, 0.19, PAL.white, 0, 0.004, -0.004), box(0.1, 0.004, 0.008, 0x55606e, 0, 0.018, 0.05), box(0.08, 0.004, 0.008, 0x55606e, -0.01, 0.018, 0.02)), -0.02, 0.02, 0.05)],
  pen: [null, () => group(beam([0, -0.05, 0.03], [0, 0.09, -0.04], 0.012, 0x34476a), beam([0, -0.065, 0.0375], [0, -0.05, 0.03], 0.008, PAL.mustard))],
  trowel: [null, () => group(beam([0, 0, -0.05], [0, 0, 0.07], 0.028, 0xc0392f), beam([0, 0, 0.07], [0, -0.01, 0.12], 0.014, PAL.steel), box(0.07, 0.012, 0.13, PAL.steel, 0, -0.02, 0.18))],
  rod: [null, () => group(beam([0, -0.22, -0.2], [0, 0.12, 0.12], 0.026, 0x6a4630), beam([0, 0.12, 0.12], [0, 0.95, 0.95], 0.014, 0x3a3b42), beam([0, 0.95, 0.95], [0, 1.4, 1.5], 0.009, 0x55606e), cyl(0.04, 0.04, 0.035, PAL.steel, 0.03, -0.02, 0.0, 7))],
  skipole: [null, () => group(beam([0, 0.06, 0.02], [0, -0.72, -0.5], 0.018, 0x4a4c55), box(0.032, 0.11, 0.032, 0x26262c, 0, -0.02, 0), cyl(0.05, 0.05, 0.01, 0x26262c, 0, -0.64, -0.44, 7))],
  ski: ['foot', () => group(box(0.085, 0.02, 1.34, 0xe2553d, 0, -0.02, 0.06), beam([0, -0.012, 0.72], [0, 0.07, 0.9], 0.07, 0xe2553d), box(0.088, 0.022, 0.3, PAL.white, 0, -0.019, 0.42), box(0.1, 0.05, 0.3, 0x3a3b42, 0, 0, 0))],
  blade: ['foot', () => group(box(0.014, 0.05, 0.29, PAL.steel, 0, -0.055, 0), box(0.03, 0.02, 0.07, 0x4a4c55, 0, -0.018, 0.09), box(0.03, 0.02, 0.05, 0x4a4c55, 0, -0.018, -0.08))],
  camera: [null, () => group(box(0.15, 0.09, 0.055, 0x33323c, 0.085, -0.03, 0), box(0.05, 0.028, 0.045, 0x33323c, 0.085, 0.06, 0), cyl(0.036, 0.04, 0.075, 0x55585f, 0, 0, 0, 8).rotateX(PI / 2).translateX(0.085).translateZ(-0.012).translateY(0.03), box(0.152, 0.028, 0.057, 0xb98d5a, 0.085, -0.012, 0))],
  hand: [null, () => group(...[-0.5, -0.25, 0, 0.25, 0.5].map((a, i) => { const m = box(0.055, 0.09, 0.003, i % 2 ? PAL.white : PAL.cream, 0, 0, 0); m.rotation.set(0.25, 0, -a); m.position.set(a * 0.07, 0.01, i * 0.004); return m; }), box(0.02, 0.02, 0.003, 0xd8452f, 0, 0.055, -0.012))],
  card: [null, () => { const m = box(0.055, 0.085, 0.004, 0xb0453a, 0, 0, 0); m.rotation.x = 0.5; m.position.set(0, -0.01, 0.045); return group(m); }],
  pawn: [null, () => group(cyl(0.012, 0.022, 0.05, 0x3a2f35, 0, -0.07, 0.03, 6), ball(0.016, 0x3a2f35, 0, -0.015, 0.03, 0))],
  loaf: ['mid', () => group(...[-0.07, 0, 0.07].map((x, i) => beam([x, -0.1, 0.02], [x * 1.9, 0.36 + (i % 2) * 0.05, 0.06], 0.058, i % 2 ? 0xd98f4a : 0xc97b3a)), cyl(0.15, 0.11, 0.17, 0xb98d5a, 0, -0.08, 0.03, 8))],
  scissors: ['up', () => group(beam([0.012, -0.03, 0], [-0.02, 0.17, 0], 0.014, PAL.steel), beam([-0.012, -0.03, 0], [0.02, 0.17, 0], 0.014, PAL.steel), ball(0.024, 0xc0392f, 0.024, -0.05, 0, 0), ball(0.024, 0xc0392f, -0.024, -0.05, 0, 0))],
  kitten: ['two', () => group(ball(0.1, 0xe09a4e, 0, 0, 0, 1), ball(0.075, 0xe6a85e, 0.08, 0.1, 0.05, 1), cone(0.028, 0.05, 0xe09a4e, 0.045, 0.155, 0.05, 4), cone(0.028, 0.05, 0xe09a4e, 0.115, 0.155, 0.05, 4), ball(0.012, G, 0.055, 0.11, 0.115, 0), ball(0.012, G, 0.105, 0.11, 0.115, 0), beam([-0.08, -0.02, 0.02], [-0.15, -0.15, 0.05], 0.035, 0xe09a4e))],
  tooth: ['mid', () => group(box(0.13, 0.1, 0.11, PAL.white, 0, 0.05, 0.05), box(0.045, 0.08, 0.09, PAL.white, 0.042, -0.02, 0.05), box(0.045, 0.08, 0.09, PAL.white, -0.042, -0.02, 0.05), box(0.05, 0.02, 0.05, 0xf0b0a8, 0, 0.145, 0.05))],
  letters: ['mid', () => group(box(0.2, 0.13, 0.012, PAL.white, 0, -0.02, 0.05), box(0.2, 0.13, 0.012, PAL.butter, 0.02, 0.0, 0.034), box(0.2, 0.13, 0.012, 0xb9d8c2, -0.015, 0.02, 0.018), box(0.03, 0.035, 0.004, 0xd8452f, 0.065, 0.06, 0.06))],
  catch: ['up', () => group(beam([0, 0.02, 0], [0, -0.12, 0.03], 0.008, PAL.cream), beam([0, -0.12, 0.03], [0, -0.38, 0.03], 0.085, 0x8fb0bd), box(0.03, 0.1, 0.13, 0x6f93a3, 0, -0.5, 0.03), ball(0.014, G, 0.045, -0.18, 0.04, 0))],
  coil: ['low', () => { const g = group(); for (let i = 0; i < 9; i++) { const a = i / 9 * 2 * PI, e = (i + 1) / 9 * 2 * PI; g.add(beam([0, -0.17 + sin(a) * 0.17, cos(a) * 0.13], [0, -0.17 + sin(e) * 0.17, cos(e) * 0.13], 0.055, i % 2 ? 0xe59a58 : 0xd98a45)); } return g; }],
  skis: ['floor', () => group(box(0.075, 1.6, 0.02, 0xe2553d, 0.045, 0, 0.02), box(0.075, 1.6, 0.02, 0xe2553d, -0.045, 0, 0.02), box(0.17, 0.3, 0.024, PAL.white, 0, 0.55, 0.02), box(0.018, 1.2, 0.018, 0x4a4c55, 0.1, 0, -0.03))],
  board: ['low', () => group(box(0.05, 0.42, 0.3, 0x3f9fc0, 0, -0.42, 0.02), box(0.052, 0.08, 0.302, PAL.white, 0, -0.2, 0.02))],
  ribbon: ['up', () => group(beam([0, 0, 0], [0, 0.26, 0.1], 0.012, PAL.white), ...[0, 1, 2, 3, 4, 5].map(i => beam([0.07 * sin(i * 1.4), 0.26 - i * 0.09, 0.1 + i * 0.06], [0.07 * sin(i * 1.4 + 1.4), 0.17 - i * 0.09, 0.16 + i * 0.06], 0.022, 0xe88fa8)))],
  smoker: ['mid', () => group(cyl(0.06, 0.06, 0.13, PAL.steel, 0, -0.04, 0.05, 8), cone(0.06, 0.1, PAL.steel, 0, 0.09, 0.05, 8), box(0.07, 0.12, 0.05, 0x8a5538, 0, -0.03, -0.035), ball(0.05, PAL.fog, 0.03, 0.25, 0.08, 0), ball(0.035, PAL.fog, -0.02, 0.33, 0.1, 0))],
  vase: ['two', () => group(cyl(0.085, 0.055, 0.12, 0xb8643f, 0, -0.12, 0, 9), cyl(0.045, 0.085, 0.08, 0xc97b5a, 0, 0, 0, 9), cyl(0.06, 0.045, 0.045, 0xb8643f, 0, 0.08, 0, 9))],
  yarn: ['mid', () => group(ball(0.075, 0xc7567a, 0, 0.05, 0.05, 1), beam([-0.06, -0.04, 0.02], [0.1, 0.2, 0.08], 0.011, PAL.oak), beam([0.07, -0.04, 0.02], [-0.09, 0.2, 0.08], 0.011, PAL.oak))],
  mop: ['floor', () => group(box(0.028, 1.2, 0.028, 0x5fa3b5, 0, 0.1, 0), box(0.2, 0.04, 0.09, 0x55585f, 0, 0.1, 0), cyl(0.1, 0.17, 0.11, PAL.cream, 0, 0, 0, 8))],
  pizza: ['mid', () => group(...[0, 1, 2].map(i => box(0.34, 0.04, 0.34, i % 2 ? 0xd8b98a : 0xe2cc9a, 0, -0.02 + i * 0.043, 0.1)), box(0.12, 0.004, 0.12, 0xd8452f, 0, 0.108, 0.1))],
  medkit: ['low', () => group(box(0.16, 0.26, 0.36, 0xd8452f, 0, -0.36, 0), box(0.166, 0.05, 0.15, PAL.white, 0, -0.26, 0), box(0.166, 0.15, 0.05, PAL.white, 0, -0.31, 0), box(0.03, 0.08, 0.16, G, 0, -0.1, 0))],
  duffel: ['low', () => group(beam([0, -0.32, -0.28], [0, -0.32, 0.28], 0.25, 0x59633f), box(0.03, 0.18, 0.03, 0x3f472d, 0, -0.2, 0.1), box(0.03, 0.18, 0.03, 0x3f472d, 0, -0.2, -0.1))],
  beads: ['mid', () => { const g = group(); for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI; g.add(ball(0.018, i ? 0x6a4630 : 0xd9a441, sin(a) * 0.05, -0.09 + cos(a) * 0.09, 0.045, 0)); } return g; }],
  selfie: ['up', () => group(beam([0, -0.04, 0], [0.04, 0.42, 0.42], 0.018, 0x33323c), box(0.09, 0.17, 0.012, 0xe88fa8, 0.04, 0.4, 0.43), box(0.075, 0.14, 0.006, PAL.screen, 0.04, 0.415, 0.42))],
  guide: ['mid', () => group(box(0.13, 0.18, 0.03, 0x5f7a4a, 0, -0.04, 0), box(0.06, 0.05, 0.034, PAL.butter, 0, 0.04, 0.001))],
  chart: ['mid', () => group(cyl(0.15, 0.15, 0.012, 0x2b3654, 0, 0, 0, 12).rotateX(PI / 2).translateZ(-0.05).translateY(0.03), ...[[0, 0.06], [0.06, 0.09], [-0.07, 0.03], [0.05, -0.04], [-0.03, 0.12], [-0.04, -0.06]].map(([x, y]) => box(0.018, 0.018, 0.03, PAL.butter, x, y - 0.03, 0.036)))],
  basket: ['two', () => group(cyl(0.22, 0.16, 0.16, 0xb98d5a, 0, -0.08, 0, 9), ...[[0, 0.02, 0xd8452f], [0.1, 0.05, 0xeaa62b], [-0.1, 0.04, 0x7fa650], [0.03, -0.09, 0xeaa62b], [-0.06, -0.08, 0x7d5a96], [0.05, 0.12, 0xd8452f]].map(([x, z, c]) => ball(0.055, c, x, 0.1, z, 0)))],
  accordion: ['two', () => group(box(0.1, 0.32, 0.18, 0xb0342c, 0.17, -0.14, 0), box(0.1, 0.32, 0.18, 0xb0342c, -0.17, -0.14, 0), ...[-0.09, -0.03, 0.03, 0.09].map((x, i) => box(0.05, 0.28 + (i % 2) * 0.02, 0.15 + (i % 2) * 0.02, i % 2 ? 0x33302f : PAL.cream, x, -0.125, 0)), box(0.02, 0.27, 0.05, PAL.white, 0.23, -0.12, 0.06), ...[0, 1, 2, 3].map(i => box(0.022, 0.02, 0.032, G, 0.231, -0.09 + i * 0.065, 0.066)))],
  lasso: ['low', () => { const g = group(); for (const R of [0.13, 0.165]) for (let i = 0; i < 9; i++) { const a = i / 9 * 2 * PI, e = (i + 1) / 9 * 2 * PI; g.add(beam([R * 0.2, -0.17 + sin(a) * R, cos(a) * R], [R * 0.2, -0.17 + sin(e) * R, cos(e) * R], 0.018, 0xd8b98a)); } return g; }],
  surfboard: ['floor', () => { const b = new Build().loft([{ y: 0, w: 0.16, d: 0.03 }, { y: 0.3, w: 0.4, d: 0.055 }, { y: 1.0, w: 0.47, d: 0.06 }, { y: 1.6, w: 0.32, d: 0.045 }, { y: 1.95, w: 0.05, d: 0.02 }], PAL.cream).loft([{ y: 0.85, w: 0.475, d: 0.064 }, { y: 1.05, w: 0.472, d: 0.064 }], 0xe2553d).loft([{ y: 1.12, w: 0.462, d: 0.063 }, { y: 1.2, w: 0.45, d: 0.063 }], 0x2b9f97); const m = b.mesh(TINTED); m.position.z = 0.05; return group(m); }],
  // torso props
  pad: [null, () => group(box(0.19, 0.045, 0.1, 0x33323c, 0, 0, 0), box(0.03, 0.02, 0.03, 0x74d6c4, 0.06, 0.04, 0.0), box(0.03, 0.02, 0.03, 0xe2553d, -0.06, 0.04, 0.0))],
  paper: [null, () => group(box(0.21, 0.012, 0.28, 0x7f93a6, 0, 0, 0), box(0.195, 0.014, 0.265, PAL.white, 0, 0.002, 0), ...[0, 1, 2, 3].map(i => box(0.14 - (i % 2) * 0.03, 0.004, 0.008, 0x55606e, -0.01, 0.015, 0.09 - i * 0.035)))],
  knitting: [null, s => group(beam([0.1, 0.05, 0.03], [-0.09, -0.02, 0.05], 0.012, PAL.oak), beam([-0.1, 0.05, 0.03], [0.09, -0.02, 0.05], 0.012, PAL.steel), ...[0, 1, 2, 3, 4].map(i => box(0.17, 0.045, 0.02, i % 2 ? tint(s?.style?.fav2 ?? 0xc7567a, 0.14) : s?.style?.fav2 ?? 0xc7567a, 0, -0.06 - i * 0.045, 0.04 - i * 0.004)))],
  tbook: [null, () => openBook(0x7a3440)],
  guitar: [null, s => group(...guitarParts(s))], guitarS: [null, s => group(...guitarParts(s))],
  box: [null, () => group(box(0.42, 0.32, 0.32, 0xc49a68, 0, -0.16, 0), box(0.07, 0.324, 0.324, 0xe2cc9a, 0, -0.161, 0), box(0.43, 0.02, 0.33, 0xb0885a, 0, 0.15, 0))],
  gift: [null, () => group(box(0.3, 0.24, 0.26, 0xe07a5f, 0, -0.12, 0), box(0.06, 0.244, 0.264, PAL.butter, 0, -0.121, 0), ball(0.05, PAL.butter, 0.04, 0.15, 0, 0), ball(0.05, PAL.butter, -0.04, 0.15, 0, 0))],
  baby: [null, () => { const g = group(at(ball(0.105, PAL.cream, 0, 0, 0, 1), -0.16, 0.05, 0.02), at(ball(0.09, 0xeab893, 0, 0, 0, 1), -0.17, 0.06, 0.045)), w = at(ball(0.12, 0xf3d58a, 0, 0, 0, 1), 0.04, 0, 0); w.scale.set(0.24, 0.12, 0.12); g.add(w, box(0.016, 0.022, 0.01, G, -0.2, 0.07, 0.128), box(0.016, 0.022, 0.01, G, -0.14, 0.07, 0.13)); return g; }],
  bassinet: [null, () => { const g = group(cyl(0.26, 0.2, 0.16, 0xc89a64, 0, 0, 0, 9), cyl(0.275, 0.27, 0.04, 0xdab27c, 0, 0.14, 0, 9), cyl(0.225, 0.225, 0.03, PAL.white, 0, 0.12, 0, 9)); g.scale.set(1, 1, 1.35); return g; }],
};
/** Gear on the floor. make(c) → [parts, tick(v, T)]; c = { D, s, part(Build), hand(side) }. `big` gear can be left out when the set has its own. */
const spokes = (b, R, col, tyre = 0x2b2a30, n = 10, t = 0.045) => { for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, e = (i + 1) / n * 2 * PI; b.add(beam([0, sin(a) * R, cos(a) * R], [0, sin(e) * R, cos(e) * R], t, tyre)); if (i % 2) b.add(beam([0, 0, 0], [0, sin(a) * R, cos(a) * R], 0.01, col)); } b.add(ball(0.035, col, 0, 0, 0, 0)); return b; };
const scopeEye = D => { const u = D.T + D.neck, q = D.headH * 0.45, d = D.headD * 0.5; return { y: D.leg + cos(0.36) * u + cos(0.44) * q - sin(0.44) * d, z: sin(0.36) * u + sin(0.44) * q + cos(0.44) * d }; };
const GEAR = {
  // The line runs from the tip of the rod to a float that stays where it was cast. root.userData.water: the level of the water below the feet.
  fishline: { make({ part, hand, tip }) {
    const line = part(new Build().add(beam([0, 0, 0], [0, 1, 0], 0.006, PAL.white))), bob = part(new Build().add(ball(0.05, 0xe2452f, 0, 0, 0, 0)).add(ball(0.036, PAL.white, 0, 0.035, 0, 0))), ring = part(new Build().add(cyl(0.13, 0.13, 0.004, PAL.white, 0, 0, 0, 10))), a = new THREE.Vector3(), b = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    return [[line, bob, ring], (v, T) => {
      tip(a); const u = T * 0.11 % 1, bite = u > 0.74 && u < 0.86 ? abs(sin(T * 9)) : 0, w = line.parent?.userData.water ?? 0;
      b.set(0.32 + 0.05 * sin(T * 0.31), w + 0.02 + 0.018 * sin(T * 1.7) - 0.07 * bite, 2.35 + 0.06 * sin(T * 0.23)); bob.position.copy(b); bob.rotation.set(0.12 * sin(T * 1.3), 0, 0.15 * sin(T * 1.1)); ring.position.set(b.x, w + 0.012, b.z); const s = 0.6 + (T * (bite ? 1.6 : 0.5) % 1) * 1.6; ring.scale.set(s, 1, s);
      b.sub(a); const L = b.length(); line.position.copy(a); line.scale.y = L; line.quaternion.setFromUnitVectors(Y, b.divideScalar(L || 1));
    }];
  } },
  bike: { big: true, make({ D, s, part }) {
    const q = D.leg / 0.81, col = s.style?.bike ?? s.accent ?? 0x4f8f8f, b = new Build(), l = (a, e, t, c = col) => b.add(beam(a, e, t, c)), kid = s.age < 6.5;
    l([0, 0.28, 0], [0, 0.74, -0.18], 0.042); l([0, 0.28, 0], [0, 0.72, 0.4], 0.046); l([0, 0.7, -0.16], [0, 0.78, 0.38], 0.04); l([0, 0.28, 0], [0, 0.33, -0.5], 0.03); l([0, 0.68, -0.16], [0, 0.33, -0.5], 0.026); l([0, 0.96, 0.33], [0, 0.72, 0.41], 0.036, PAL.steel); l([0.05, 0.7, 0.42], [0.05, 0.33, 0.56], 0.024); l([-0.05, 0.7, 0.42], [-0.05, 0.33, 0.56], 0.024);
    l([-0.24, 0.98, 0.34], [0.24, 0.98, 0.34], 0.028, PAL.steel); for (const x of [-1, 1]) l([x * 0.15, 0.98, 0.34], [x * 0.25, 0.98, 0.33], 0.04, 0x33302f); b.box(0.13, 0.05, 0.27, 0x4a352b, 0, 0.75, -0.19); b.box(0.08, 0.06, 0.05, PAL.butter, 0, 0.84, 0.44);
    if (s.age > 6.5 && s.seed % 3 === 0) b.loft([{ y: 0, w: 0.24, d: 0.18 }, { y: 0.2, w: 0.32, d: 0.25 }], 0xb98d5a, { y: 0.78, z: 0.56 });
    if (kid) for (const x of [-1, 1]) { l([0, 0.33, -0.5], [x * 0.2, 0.12, -0.52], 0.025, PAL.steel); b.add(cyl(0.11, 0.11, 0.035, PAL.char, 0, 0, 0, 8), { x: x * 0.2 + 0.017, y: 0.11, z: -0.52, rz: PI / 2 }); }
    const f = part(b), w1 = part(spokes(new Build(), 0.31, PAL.fog)), w2 = part(spokes(new Build(), 0.31, PAL.fog)), cr = part(new Build().add(beam([0.07, 0, 0], [0.07, 0.16, 0], 0.024, PAL.steel)).add(beam([-0.07, 0, 0], [-0.07, -0.16, 0], 0.024, PAL.steel)).add(box(0.1, 0.022, 0.08, PAL.char, 0.12, 0.15, 0)).add(box(0.1, 0.022, 0.08, PAL.char, -0.12, -0.17, 0)).add(cyl(0.075, 0.075, 0.012, PAL.steel, 0, 0, 0, 9), { x: 0.05, rz: PI / 2 }));
    const all = [f, w1, w2, cr]; for (const m of all) m.scale.setScalar(q); w1.position.set(0, 0.33 * q, 0.56 * q); w2.position.set(0, 0.33 * q, -0.5 * q); cr.position.set(0, 0.28 * q, 0);
    return [all, (v, T) => { w1.rotation.x = w2.rotation.x = T * 9 % (2 * PI); cr.rotation.x = T * 5; f.rotation.z = 0.3 * v[C.rr]; }];
  } },
  wheelchair: { make({ s, part }) {
    const c = s.accent ?? s.style?.fav ?? 0x4d6d92, b = new Build(), l = (a, e, t = 0.026, k = 0x55585f) => b.add(beam(a, e, t, k)); b.box(0.42, 0.05, 0.42, 0x33323c, 0, 0.45, 0); b.box(0.42, 0.4, 0.035, c, 0, 0.55, -0.23);
    for (const x of [-0.22, 0.22]) { l([x, 0.3, -0.22], [x, 0.98, -0.25]); l([x, 0.96, -0.24], [x, 0.98, -0.36], 0.035, G); l([x, 0.44, -0.2], [x, 0.44, 0.24]); l([x, 0.44, 0.24], [x * 0.75, 0.1, 0.42]); l([x, 0.68, -0.2], [x, 0.68, 0.14], 0.035, G); l([x, 0.44, 0.13], [x, 0.68, 0.13]); b.add(cyl(0.065, 0.065, 0.03, G, 0, 0, 0, 8), { x: x + 0.015, y: 0.065, z: 0.24, rz: PI / 2 }); l([x, 0.1, 0.24], [x, 0.44, 0.22]); } b.box(0.34, 0.02, 0.15, G, 0, 0.07, 0.44);
    const f = part(b), w = [-1, 1].map(x => { const m = part(spokes(new Build(), 0.29, PAL.fog, 0x2b2a30, 12, 0.035)); m.position.set(x * 0.275, 0.305, -0.06); return m; });
    return [[f, ...w], (v, T, pose) => { if (ROLLS.has(pose)) w[0].rotation.x = w[1].rotation.x = T * 3.2 % (2 * PI); }];
  } },
  wheel: { big: true, make({ part }) {
    const b = new Build().add(group(cyl(0.17, 0.15, 0.05, PAL.oak, 0, 0.41, -0.02, 9), ...[0, 1, 2].map(i => beam([sin(i * 2.1 + 3.1) * 0.17, 0, cos(i * 2.1 + 3.1) * 0.17 - 0.02], [sin(i * 2.1 + 3.1) * 0.1, 0.42, cos(i * 2.1 + 3.1) * 0.1 - 0.02], 0.035, PAL.walnut)), cyl(0.12, 0.17, 0.42, 0x6f8790, 0, 0, 0.5, 8), cyl(0.2, 0.17, 0.05, 0x55707a, 0, 0.41, 0.5, 10), cyl(0.05, 0.05, 0.03, PAL.steel, 0, 0.45, 0.5, 7)));
    const k = part(new Build().add(group(cyl(0.14, 0.14, 0.02, PAL.fog, 0, 0, 0, 10))).loft([{ y: 0.02, w: 0.15, d: 0.15, c: 0.3 }, { y: 0.08, w: 0.2, d: 0.19, c: 0.3 }, { y: 0.15, w: 0.16, d: 0.165, c: 0.3 }, { y: 0.2, w: 0.19, d: 0.18, c: 0.3 }], 0xb8704a).loft([{ y: 0.196, w: 0.14, d: 0.135, c: 0.3 }, { y: 0.203, w: 0.14, d: 0.135, c: 0.3 }], 0x7d4630)); k.position.set(0, 0.48, 0.5);
    return [[part(b), k], (v, T) => { k.rotation.y = T * 9 % (2 * PI); const u = 0.5 - 0.5 * cos(T * 0.5), w = 1 + 0.12 * sin(T * 0.5); k.scale.set(w, 0.8 + 0.5 * u, w); }];
  } },
  scope: { big: true, make({ D, part }) {
    const e = scopeEye(D), b = new Build(), x = D.headW * 0.2, a = 0.75, L = 0.95, z0 = e.z + 0.05, y0 = e.y + 0.01, P = t => [x, y0 + sin(a) * t, z0 + 0.06 + cos(a) * t], hub = P(0.3); b.add(beam([x, e.y, e.z + 0.012], P(0.02), 0.035, G)).add(beam(P(0), P(0.12), 0.055, G)).add(beam(P(0.1), P(L), 0.115, 0xe8ddc6)).add(beam(P(L - 0.12), P(L + 0.03), 0.14, 0x3f5f86)).add(beam(P(0.38), P(0.46), 0.125, PAL.mustard));
    for (let i = 0; i < 3; i++) { const q = i * 2.094 + 0.5; b.add(beam([hub[0], hub[1] - 0.03, hub[2]], [hub[0] + sin(q) * 0.36, 0, hub[2] + cos(q) * 0.36], 0.032, PAL.oak)); } b.add(ball(0.06, G, hub[0], hub[1] - 0.05, hub[2], 0)); return [[part(b)], null];
  } },
  mat: { big: true, make({ D, s, part }) { const c = s.style?.fav2 ?? 0x7d9db0, q = lerp(D.k, 1, 0.4); return [[part(new Build().box(0.66 * q, 0.012, 1.9 * q, c, 0, 0, 0.12 * q).box(0.6 * q, 0.014, 0.04, tint(c, 0.12), 0, 0, 0.95 * q))], null]; } },
  seedling: { make({ D, part }) { const b = new Build(), z = D.T * 0.62 + 0.26 * D.k - D.thigh * 0.1; b.add(cyl(0.05, 0.15, 0.05, 0x7a5a40, 0, 0, z, 8)); for (const [x, q, r] of [[-0.03, 0.02, 0.4], [0.035, 0.0, -0.4], [0, -0.03, 0]]) b.add(cone(0.028, 0.13, 0x6f9f50, 0, 0, 0, 4), { x, y: 0.04, z: z + q, rz: r }); b.add(ball(0.03, 0xe88f86, 0, 0.19, z, 0)); b.add(cyl(0.055, 0.04, 0.08, PAL.clay, D.sw * 1.7, 0, z - 0.08, 7)).add(ball(0.05, 0x7fa650, D.sw * 1.7, 0.11, z - 0.08, 0)); return [[part(b)], null]; } },
  leaves: { make({ part }) { const b = new Build(); for (let i = 0; i < 9; i++) b.add(box(0.06, 0.012, 0.05, [0xc97b3a, 0xb0653a, 0xd9a441][i % 3], 0, 0, 0), { x: sin(i * 2.4) * 0.03 * i, y: 0.002 + (9 - i) * 0.005, z: 0.72 + cos(i * 2.4) * 0.018 * i, ry: i }); const m = part(b); return [[m], (v, T) => { m.position.x = 0.05 * cos(T * 2); }]; } },
  balls: { make({ D, part }) {
    const m = [0xe2553d, 0xeaa62b, 0x3f7fc4].map(c => part(new Build().add(ball(0.042, c, 0, 0, 0, 1))));
    return [m, (v, T) => { const A = D.arm, X = D.sw * 1.05, Y = v[C.y] + D.shY - 0.47 * A, Z = 0.62 * A, r = 0.05 * D.k; for (let i = 0; i < 3; i++) { const u = (T + i * 0.5) % 1.5, half = u >= 0.75, w = half ? u - 0.75 : u, g = half ? 1 : -1; let x, y; if (w < 0.25) { const a = w * 4 * PI; x = g * (X + r * cos(a)); y = Y - 0.045 * D.k * sin(a); } else { const f = (w - 0.25) / 0.5; x = lerp(g * (X - r), -g * (X + r), f); y = Y + 4 * f * (1 - f) * 0.62 * lerp(D.k, 1, 0.4); } m[i].position.set(x + v[C.x], y, Z); } }];
  } },
  bowl: { make({ D, s, part, hand }) {
    const R = 0.108 * lerp(D.k, 1, 0.5), m = part(new Build().add(ball(R, s.accent ?? s.style?.fav ?? 0x3f5f86, 0, 0, 0, 1)).box(0.03, 0.012, 0.03, G, 0.02, R * 0.9, 0.02).box(0.03, 0.012, 0.03, G, -0.025, R * 0.9, 0.01));
    return [[m], (v, T) => { const u = T / 7 % 1; m.visible = true; if (u < 0.395 || u > 0.93) { const h = hand('R'); m.position.set(h.x, h.y - R * 0.5, h.z + R * 0.5); m.rotation.x = 0; } else { const d = (u - 0.395) * 7; m.position.set(-D.sw, max(R, 0.3 - d * 1.6), 0.55 + d * 3.1); m.rotation.x = d * 3.1 / R; m.visible = d < 1.35; } }];
  } },
};
function openBook(c) { return at(group(at(box(0.17, 0.016, 0.24, c, 0, 0, 0), -0.08, 0, 0), at(box(0.17, 0.016, 0.24, c, 0, 0, 0), 0.08, 0, 0), at(box(0.155, 0.022, 0.22, PAL.cream, 0, 0, 0), -0.078, 0.014, 0), at(box(0.155, 0.022, 0.22, PAL.white, 0, 0, 0), 0.078, 0.014, 0)), 0, 0, 0); }
function umbrella(c) { return group(box(0.018, 1.06, 0.018, G, 0, -0.1, 0), cyl(0.0, 0.56, 0.24, c, 0, 0.78, 0, 8), cone(0.02, 0.08, G, 0, 1.0, 0, 4)); }
function guitarParts(s) {
  const f = (r, x, c, z = 0, t = 0.07) => { const m = cyl(r, r, t, c, 0, 0, 0, 9); m.rotation.x = PI / 2; m.position.set(x, 0, z); return m; }, skin = s?.outfit?.glove ?? s?.skin ?? 0xe0ab7e;
  return [f(0.15, -0.1, 0xc97f3f), f(0.118, 0.07, 0xc97f3f), f(0.045, 0.03, 0x4a2f20, 0.032, 0.045), box(0.42, 0.045, 0.03, 0x5b3d2a, 0.38, -0.022, 0.06), box(0.13, 0.075, 0.03, 0x3a281d, 0.64, -0.037, 0.06), box(0.03, 0.1, 0.02, 0x4a2f20, -0.14, -0.05, 0.072),
    ...[0, 1, 2, 3].map(i => box(0.017, 0.05, 0.02, skin, FRET - 0.033 + i * 0.022, -0.036 + (i % 2) * 0.006, 0.083))]; // the fingers of the fretting hand, over the strings
}
// where the guitar hangs: G is its frame in torso space (y from shoulder height), gp() a point of it
const STRUM_POLE = [0.3, 1, 1.1], NEST = { x: 0, y: 0, z: 0 };
function nest(D, seated) { NEST.x = -0.03; NEST.z = D.front + 0.085 + 0.04 * D.k; NEST.y = seated ? max(-0.46 * D.arm, -D.shY + D.lr * 1.9 + D.ar * 1.1) : -0.44 * D.arm; return NEST; }
const FRET = 0.4, G6 = { x: 0, y: 0, z: 0, k: 1, a: 0 }, GP = new THREE.Vector3();
function guitarAt(D, seated) { G6.k = lerp(D.k, 1, 0.25); G6.a = seated ? 0.24 : 0.32; G6.x = 0; G6.y = seated ? max(-0.5 * D.arm, -D.shY + D.lr * 1.75 + 0.13 * G6.k) : -0.52 * D.arm; G6.z = D.front; return G6; }
const gp = (x, y) => { const c = cos(G6.a) * G6.k, n = sin(G6.a) * G6.k; return GP.set(G6.x + x * c - y * n, G6.y + x * n + y * c, G6.z); };

// ─── poses ───────────────────────────────────────────────────────────────────
// A pose writes channels into S (angles: forward / outward / flexed are positive). Left is +x.

const C = { y: 0, z: 1, x: 2, rp: 3, ry: 4, rr: 5, sp: 6, sy: 7, sr: 8, hp: 9, hy: 10, hr: 11, Lh: 12, Lo: 13, Lk: 14, Rh: 15, Ro: 16, Rk: 17, Le: 18, Re: 19, look: 20, sit: 21, hop: 22, tx: 23, tz: 24, tilt: 25, La: 26, Ra: 27, Lt: 28, Rt: 29, N: 30 }; // tilt: thing in the right hand; a: ankle (free modes); t: twist of the thigh
const newState = () => ({ v: new Float32Array(C.N), L: new THREE.Quaternion(), R: new THREE.Quaternion(), mode: 'feet' });
const copyState = (a, b) => { a.v.set(b.v); a.L.copy(b.L); a.R.copy(b.R); a.mode = b.mode; };
const smooth = k => k * k * (3 - 2 * k);
const pulse = (x, a) => clamp(sin(x) * a + 0.5); // soft square wave

const F1 = new THREE.Vector3(), F2 = new THREE.Vector3(), F3 = new THREE.Vector3(), MA = new THREE.Matrix4(), MB = new THREE.Matrix4(), KQ = new THREE.Quaternion(), FACE = [0, 0];

class Rig {
  constructor(D, spec) { this.D = D; this.spec = spec; this.S = newState(); this.S2 = newState(); this.kept = 0; this.say = null; this.mood = 0; this.free = true; this.chair = spec.mobility === 'wheelchair';
    this.tempo = lerp(0.9, 1.1, noise(spec.seed, 31)) * curve([[0, 1.08], [10, 1.1], [30, 1], [60, 0.96], [85, 0.84]], spec.age); this.gait = lerp(0.88, 1.1, noise(spec.seed, 32)); this.sway = lerp(0.5, 1.6, noise(spec.seed, 33));
    this.vig = curve([[0, 1], [55, 1], [75, 0.72], [95, 0.5]], spec.age); this.stride = (spec.outfit.skirt ?? 0) > 0.7 ? 0.5 : (spec.outfit.skirt ?? 0) > 0.5 ? 0.75 : 1; this.stoop = curve([[0, 0], [62, 0], [78, 0.2], [95, 0.42]], spec.age); }
  arm(side, fwd, out, el, twist = 0) { const g = side === 'L' ? 1 : -1; this.S[side].setFromEuler(_e.set(-fwd, twist * g, out * g)); this.S.v[side === 'L' ? C.Le : C.Re] = el; }
  /** Two-bone IK. Target in torso space: x outward from the spine on that side, y from shoulder height, z forward; metres. */
  hand(side, x, y, z, px = 0.42, py = -1, pz = -0.4) {
    const { sw, up: a, fo: b } = this.D, g = side === 'L' ? 1 : -1;
    F1.set(g * (x - sw), y, z); const d = clamp(F1.length(), abs(a - b) + 0.01, (a + b) * 0.995); F1.normalize();
    const flex = PI - acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
    F2.set(g * px, py, pz); F2.addScaledVector(F1, -F2.dot(F1)).normalize(); F3.crossVectors(F1, F2);
    MA.makeBasis(F1, F2, F3);
    const Y = -a - b * cos(flex), Z = b * sin(flex), L = Math.hypot(Y, Z) || 1, c = -Y / L, s = Z / L;
    MB.set(0, 0, 1, 0, -c, -s, 0, 0, s, -c, 0, 0, 0, 0, 0, 1); // columns e1=(0,-c,s) e2=(0,-s,-c) e3=x
    this.S[side].setFromRotationMatrix(MA.multiply(MB.transpose())); this.S.v[side === 'L' ? C.Le : C.Re] = flex;
  }
  /** Hand to a point in root space (x outward, y from the floor, z forward); call it after the body channels are set. */
  reach(side, x, y, z, px = 0.7, py = -1, pz = -0.3) {
    const v = this.S.v, p = v[C.rp] + v[C.sp] + (this.S.mode === 'sit' || this.S.mode === 'feet' ? this.stoop : 0), Y = y - v[C.y] - v[C.hop], Z = z - v[C.z], c = cos(p), s = sin(p);
    this.hand(side, x, Y * c + Z * s - this.D.shY, Z * c - Y * s, px, py, pz);
  }
  /** Ankle to a point in root space, sole level. */
  foot(side, y, z, o = 0.05) {
    const v = this.S.v, a = this.D.thigh, b = this.D.shin, r = v[C.rp], Y0 = y - v[C.y], Z0 = z - v[C.z], Y = Y0 * cos(r) + Z0 * sin(r), Z = Z0 * cos(r) - Y0 * sin(r), d = clamp(Math.hypot(Y, Z), abs(a - b) + 0.01, (a + b) * 0.998);
    const k = PI - acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1)), h = Math.atan2(Z, -Y) + acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), L = side === 'L';
    v[L ? C.Lh : C.Rh] = h; v[L ? C.Lk : C.Rk] = k; v[L ? C.Lo : C.Ro] = o; v[L ? C.La : C.Ra] = h - r - k;
  }
  level() { const v = this.S.v; v[C.La] = v[C.Lh] - v[C.rp] - v[C.Lk]; v[C.Ra] = v[C.Rh] - v[C.rp] - v[C.Rk]; }
  /** Fretting hand behind the neck, strumming hand in front of the strings. */
  strum(T, seated) {
    const { D } = this, v = this.S.v, s = sin(T * 7), h = 0.047 * min(1, D.k + 0.15); guitarAt(D, seated);
    v[C.hp] = 0.14 + 0.05 * sin(T * 3.5); v[C.hr] = 0.08; v[C.look] = 0.2; v[C.sr] = 0.03 * sin(T * 1.75);
    const Z = D.front + 0.075 * G6.k + h * 1.2 + D.ar * 0.95 + (seated ? max(0, D.bulk - 1.05) * 0.05 * 4 : 0); let q = 0; while (q < 0.12 && Math.hypot(gp(0.02 - q, q * 0.7).x + D.sw, GP.y, Z) > D.arm * (seated ? 0.8 : 0.86)) q += 0.02; // a short reach over a big belly: strum nearer the shoulder
    const r = gp(0.02 - q, 0.045 + 0.045 * s + q * 0.7); this.hand('R', -r.x, r.y, Z, ...STRUM_POLE); const l = gp(FRET, -0.012); this.hand('L', l.x, l.y, l.z + 0.042 * G6.k - h * 0.8, 0.8, -1, -0.3);
  }
  /** Both forearms under a lying baby, its head in the crook of the left arm; NEST is where its back rests. */
  cradle(T, seated) {
    const { D } = this, v = this.S.v, A = D.arm, W = D.sw, n = nest(D, seated), b = 0.006 * sin(T * 1.9), y = n.y - D.ar * 0.95;
    v[C.sp] = seated ? 0.02 : -0.05; v[C.sr] = 0.05 * sin(T * 1.5); v[C.sy] = 0.07 * sin(T * 1.5 + 0.6); v[C.hp] = 0.27; v[C.hy] = 0.16; v[C.hr] = -0.1 + 0.03 * sin(T * 0.8); v[C.look] = 0.12;
    this.hand('L', -W * 0.25, y + b, n.z + 0.03, 0.9, -1, -0.5); this.hand('R', -W * 0.15, y - D.ar * 0.3 + b, n.z + 0.075, 0.9, -1, -0.2);
  }
  /** Blend the arm that was just posed back towards the pose it had at keep(). */
  keep(side) { const v = this.S.v; KQ.copy(this.S[side]); this.kept = v[side === 'L' ? C.Le : C.Re]; }
  mix(side, e) { const v = this.S.v, i = side === 'L' ? C.Le : C.Re; this.S[side].slerp(KQ, 1 - e); v[i] = lerp(this.kept, v[i], e); }
  legs(h, o = 0.05, k = 0) { const v = this.S.v; v[C.Lh] = v[C.Rh] = h; v[C.Lo] = v[C.Ro] = o; v[C.Lk] = v[C.Rk] = k; }
  /** Point in front of the face (head pitch included), torso space with y from shoulder height. */
  face(fy, fz, hp) { const D = this.D, Y = D.headH * fy, Z = D.headD * 0.5 + fz; FACE[0] = D.T + D.neck - D.shY + Y * cos(hp) - Z * sin(hp); FACE[1] = Z * cos(hp) + Y * sin(hp); return FACE; }

  eval(pose, t, ph) {
    const { S, D, spec } = this, v = S.v, A = D.arm, W = D.sw, vig = this.vig, age = spec.age;
    v.fill(0); v[C.look] = 1; v[C.La] = v[C.Ra] = 0.1; S.mode = 'feet'; this.arm('L', 0.04, 0.13, 0.16); this.arm('R', 0.04, 0.13, 0.16); this.legs(0, 0.045, 0);
    const T = this.T = t * this.tempo + ph * 7, br = sin(T * 1.7), infant = age < 1.05;
    v[C.sp] = 0.012 * br;
    if (infant) pose = this.infantPose(pose);
    switch (pose) {
      case 'walk': case 'run': {
        const run = pose === 'run' && age < 78, f = (run ? 2.5 : curve([[0, 1.5], [3, 1.35], [10, 1.05], [60, 0.92], [90, 0.72]], age)) * 2 * PI, w = T * f / (run ? 1.6 : 1), amp = (run ? 0.82 : 0.46) * lerp(0.7, 1, vig) * this.stride * this.gait, s = sin(w), c = cos(w);
        v[C.Lh] = amp * s + (run ? 0.18 : 0.05); v[C.Rh] = -amp * s + (run ? 0.18 : 0.05);
        v[C.Lk] = (run ? 0.35 : 0.1) + (run ? 1.35 : 0.72) * max(0, c) ** 1.2; v[C.Rk] = (run ? 0.35 : 0.1) + (run ? 1.35 : 0.72) * max(0, -c) ** 1.2;
        v[C.sy] = 0.1 * s; v[C.sr] = 0.035 * c * this.sway; if (this.mood > 0 && age < 12) v[C.hop] = 0.035 * abs(s) * D.k; v[C.sp] += run ? 0.22 : 0.05; v[C.hp] = run ? -0.12 : -0.03; v[C.look] = 0.4;
        if (age < 2.6) { this.arm('L', 0.3 + 0.15 * s, 1.15, 0.5); this.arm('R', 0.3 - 0.15 * s, 1.15, 0.5); v[C.rr] = 0.09 * c; v[C.Lo] = v[C.Ro] = 0.13; }
        else { const q = run ? 0.75 : 0.5 * vig; this.arm('L', -q * s + (run ? 0.1 : 0), run ? 0.2 : 0.14, run ? 1.55 : 0.28 + 0.18 * max(0, -s)); this.arm('R', q * s + (run ? 0.1 : 0), run ? 0.2 : 0.14, run ? 1.55 : 0.28 + 0.18 * max(0, s)); }
        if (run) v[C.hop] = 0.06 * D.k * abs(s); break;
      }
      case 'sit': case 'sit_work': case 'sit_eat': case 'sit_read': case 'sit_drive': case 'sit_drink': case 'sit_play': case 'sit_write': case 'sit_guitar': case 'sit_hold_baby': case 'knit': case 'piano': case 'pottery': this.sit(pose, T); break;
      case 'lie': case 'sleep': {
        S.mode = 'lie'; v[C.rp] = -PI / 2; v[C.y] = D.depth * 0.5 + 0.01; const top = D.H / 2; /* origin = mid-length of the body, at every age */ v[C.z] = -top + D.T + D.neck + D.headH; v[C.look] = pose === 'lie' ? 0.5 : 0;
        v[C.hp] = 0.24; v[C.sp] = 0.13 + (pose === 'sleep' ? 0.004 : 0.012) * sin(T * 1.2); this.legs(0.03, 0.07, 0.06); this.arm('L', 0.05, 0.24, 0.12); this.arm('R', 0.05, 0.24, 0.12);
        if (pose === 'sleep') { v[C.hy] = 0.35 * (ph > 0.5 ? 1 : -1) + 0.012 * sin(T * 0.13); this.hand('R', 0.02, -0.62 * A, D.depth * 0.75 + 0.05, 1, -0.4, 0.3); if (ph > 0.35) this.hand('L', W * 1.7, -0.02, 0.04, 1, -1, 0.2); }
        else if (infant) { this.legs(0.7 + 0.35 * sin(T * 3), 0.35, 0.9); v[C.Rh] = 0.7 - 0.35 * sin(T * 3.3); this.arm('L', 0.8 + 0.4 * sin(T * 2.6), 0.6, 0.8); this.arm('R', 0.8 - 0.4 * sin(T * 2.2), 0.6, 0.8); }
        else { this.hand('L', 0.05, -0.68 * A, D.depth * 0.6 + 0.05, 1, -0.4, 0.3); if (!this.covered) { v[C.Lh] = 0.5; v[C.Lk] = 1.0; } } break;
      }
      case 'talk': {
        const a = pulse(T * 0.9, 2), b = pulse(T * 0.67 + 2, 2), j = sin(T * 5.2) * 0.04 * A;
        this.hand('R', lerp(1.05, 1.45, a) * W, lerp(-0.78, -0.42, a) * A + j * a, lerp(0.28, 0.62, a) * A); this.hand('L', lerp(1.05, 1.35, b) * W, lerp(-0.8, -0.5, b) * A - j * b, lerp(0.24, 0.55, b) * A);
        v[C.hp] = 0.04 * sin(T * 2.6); v[C.hr] = 0.06 * sin(T * 1.1); v[C.sy] = 0.07 * sin(T * 0.8); v[C.look] = 0.3; this.shift(T, 0.6); break;
      }
      case 'wave': this.arm('R', 0.12, 2.35 + 0.1 * sin(T * 7), 0.25); S.R.multiply(_q.setFromEuler(_e.set(0, 0, 0.28 * sin(T * 7)))); v[C.sr] = -0.04; v[C.hr] = 0.08; v[C.look] = 0.2; this.shift(T, 0.4); break;
      case 'cheer': { const j = abs(sin(T * 4.2)), q = 0.12 * sin(T * 8.4); this.arm('L', 0.1 + q, 2.6 + q, 0.35 * (1 - j)); this.arm('R', 0.1 - q, 2.6 - q, 0.35 * (1 - j)); v[C.hop] = 0.11 * j * D.k * (vig > 0.9 ? 1 : 0); this.legs(0.32 * (1 - j) * vig, 0.09, 0.64 * (1 - j) * vig); v[C.hp] = -0.12; v[C.look] = 0.2; break; }
      case 'dance': {
        const w = T * (4.4 + ph * 0.8), s = sin(w), c2 = abs(sin(w)), k = lerp(0.5, 1, clamp(vig * 1.4 - 0.4)); v[C.x] = 0.05 * s * k; v[C.rr] = 0.07 * s * k; v[C.sr] = -0.16 * s * k; v[C.sy] = 0.25 * sin(w / 2) * k; v[C.hr] = 0.13 * s; this.legs(0.24 * c2 * k + 0.08, 0.11, 0.5 * c2 * k + 0.16);
        if (ph < 0.34) { this.arm('L', 0.5, 1.0 + 0.9 * (s * 0.5 + 0.5) * k, 1.0); this.arm('R', 0.5, 1.0 + 0.9 * (0.5 - s * 0.5) * k, 1.0); }
        else if (ph < 0.67) { this.hand('L', W * 1.1, (-0.35 + 0.18 * s) * A, 0.55 * A); this.hand('R', W * 1.1, (-0.35 - 0.18 * s) * A, 0.55 * A); }
        else { this.arm('R', 0.2, 2.5 + 0.2 * s, 0.25); this.arm('L', 0.15, 0.55 + 0.25 * s, 1.0, -0.6); }
        v[C.look] = 0.2; break;
      }
      case 'hug': v[C.sp] = 0.13; v[C.hp] = 0.08; v[C.hr] = 0.24; v[C.rr] = 0.03 * sin(T * 1.1); this.hand('L', W * 0.3, -0.16 * A, 0.72 * A, 1.2, -0.2, 0); this.hand('R', W * 0.25, -0.34 * A, 0.7 * A, 1.2, -0.3, 0); v[C.look] = 0; this.legs(0.04, 0.06, 0.05); break;
      case 'cry': { const hp = 0.42, sh = 0.018 * sin(T * 13) * pulse(T * 1.3, 1.5); v[C.sp] = 0.2 + sh * 2; v[C.hp] = hp; v[C.look] = 0; const [y, z] = this.face(0.36, 0.035, hp); this.hand('L', D.headW * 0.2, y + sh, z, 1, -1, 0); this.hand('R', D.headW * 0.2, y - sh, z, 1, -1, 0); this.legs(0.06, 0.02, 0.12); break; }
      case 'cook': { const w = T * 3.4; v[C.sp] = 0.1; v[C.hp] = 0.3; v[C.look] = 0.12; this.hand('L', W * 0.75, -0.52 * A + 0.015 * sin(T * 6.8), 0.5 * A); this.hand('R', (0.55 + 0.22 * cos(w)) * W, -0.34 * A + 0.02 * sin(w), (0.64 + 0.06 * sin(w)) * A); this.shift(T, 0.4); break; }
      case 'chop': { const s = abs(sin(T * 6)); v[C.sp] = 0.14; v[C.hp] = 0.36; v[C.look] = 0.05; this.hand('L', W * 0.45, -0.56 * A, 0.56 * A); this.hand('R', W * 0.5, (-0.52 + 0.16 * s) * A, 0.56 * A); break; }
      case 'clean': { const s = sin(T * 2.6); v[C.sp] = 0.2; v[C.sy] = 0.2 * s; v[C.hp] = 0.2; v[C.look] = 0.1; this.hand('R', (0.45 + 0.35 * -s) * W, -0.34 * A, 0.6 * A); this.hand('L', (0.3 + 0.35 * s) * W, -0.62 * A, 0.6 * A); v[C.tx] = -0.42; v[C.tz] = 0.42 * s; v[C.Lh] = 0.22; v[C.Rh] = -0.2; v[C.Rk] = 0.1; v[C.Lk] = 0.12; break; }
      case 'carry': { const b = 0.01 * sin(T * 3); v[C.sp] = -0.07; v[C.hp] = 0.05; const w = 0.21 * D.k, small = spec.carryProp === 'baby'; if (small) { this.hand('L', W * 0.35, -0.5 * A + b, D.depth / 2 + 0.22 * D.k, 1, -1, 0); this.hand('R', W * 0.8, -0.42 * A + b, D.depth / 2 + 0.17 * D.k, 1, -1, 0); v[C.hp] = 0.3; v[C.hr] = 0.1; v[C.rr] = 0.04 * sin(T * 1.6); v[C.look] = 0.1; } else for (const q of ['L', 'R']) this.hand(q, w, -0.66 * A + b, D.depth / 2 + 0.19 * D.k, 1, -0.6, -0.5); this.legs(0.05, 0.06, 0.1); break; }
      case 'hammer': { const u = (T * 1.25) % 1, r = u < 0.62 ? smooth(u / 0.62) : 1 - ((u - 0.62) / 0.38) ** 2 * 1; v[C.sp] = 0.2 - 0.1 * r; v[C.sy] = 0.18 * r; v[C.hp] = 0.26; v[C.look] = 0.04; this.arm('R', lerp(0.75, 2.05, r), 0.16, lerp(0.5, 1.45, r)); this.hand('L', W * 0.7, -0.52 * A, 0.62 * A); v[C.Lh] = 0.28; v[C.Lk] = 0.28; v[C.Rh] = -0.14; v[C.Rk] = 0.08; break; }
      case 'paint': { const a = sin(T * 1.9), b = sin(T * 0.47); v[C.look] = 0.12; v[C.hr] = 0.07 * b; this.hand('R', (0.7 + 0.45 * b) * W, (-0.02 + 0.16 * a) * A, 0.78 * A); this.hand('L', W * 1.25, -0.5 * A, 0.45 * A); this.shift(T, 0.5); break; }
      case 'guitar': this.strum(T, false); v[C.Rk] = 0.12 * max(0, sin(T * 3.5)); v[C.Rh] = 0.08 * max(0, sin(T * 3.5)); break;
      case 'hold_baby': this.cradle(T, false); this.legs(0.04, 0.07, 0.07); v[C.x] = 0.03 * sin(T * 1.5) * D.k; break;
      case 'phone': v[C.hp] = 0.36; v[C.sp] = 0.07; v[C.look] = 0.06; this.hand('R', W * 0.28, -0.32 * A, 0.5 * A, 1, -1, -0.2); this.hand('L', W * 0.3, (-0.4 + 0.012 * sin(T * 9)) * A, 0.46 * A, 1, -1, -0.2); this.shift(T, 0.5); break;
      case 'push_swing': { const u = sin(T * 1.9), f = u * 0.5 + 0.5; v[C.sp] = 0.06 + 0.24 * f; v[C.look] = 0.1; for (const q of ['L', 'R']) this.hand(q, W * 0.9, -0.2 * A, lerp(0.38, 0.93, f) * A, 1, -1, -0.3); v[C.Lh] = 0.3 * f + 0.1; v[C.Lk] = 0.3 * f + 0.05; v[C.Rh] = -0.3 * f; v[C.Rk] = 0.05; break; }
      case 'crawl': {
        const w = T * 5, s = sin(w), hip = D.thigh * 0.97 + D.lr * 0.55, want = clamp((A * 0.94 + 0.05 * D.k - hip) / D.shY, -0.45, 0.5), p = acos(want); S.mode = 'free'; v[C.y] = hip; v[C.z] = -D.T * 0.4; v[C.rp] = p; v[C.hp] = -p * 0.78; v[C.look] = 0.5;
        v[C.Lh] = p + 0.28 * s; v[C.Rh] = p - 0.28 * s; v[C.Lk] = PI / 2 + 0.24 * s; v[C.Rk] = PI / 2 - 0.24 * s; v[C.Lo] = v[C.Ro] = 0.1; { const e = 2 * acos(clamp((hip + D.shY * want - 0.045 * D.k) / A, 0.3, 0.998)); this.arm('L', p - 0.3 * s - e / 2, 0.1, e); this.arm('R', p + 0.3 * s - e / 2, 0.1, e); } v[C.sr] = 0.05 * s; v[C.La] = v[C.Ra] = 0.9; break;
      }
      case 'sick': v[C.sp] = 0.36 + 0.03 * sin(T * 1.3); v[C.hp] = 0.22; v[C.hr] = 0.1 * sin(T * 0.8); v[C.rr] = 0.035 * sin(T * 0.9); v[C.look] = 0.1; this.hand('L', W * 0.15, -0.6 * A, D.depth * 0.5 + 0.06, 1, -0.5, -0.3); this.hand('R', W * 0.3, -0.48 * A, D.depth * 0.5 + 0.06, 1, -0.5, -0.3); this.legs(0.18, 0.03, 0.34); break;
      case 'think': { const hp = 0.1, [y, z] = this.face(-0.03, 0.0, hp); v[C.hp] = hp; v[C.hr] = 0.12 + 0.03 * sin(T * 0.6); v[C.look] = 0.25; this.hand('R', 0.02, y, z, 0.5, -1, 0.1); this.hand('L', -W * 0.35, -0.5 * A, D.depth * 0.5 + 0.09, 1, -0.7, 0); this.shift(T, 0.5); break; }
      case 'bow': { const u = T * 0.2 % 1, f = u < 0.18 ? smooth(u / 0.18) : u < 0.5 ? 1 : u < 0.72 ? 1 - smooth((u - 0.5) / 0.22) : 0; v[C.sp] = 0.95 * f * lerp(0.6, 1, vig); v[C.hp] = 0.25 * f; v[C.look] = 0; this.hand('R', 0.0, -0.5 * A, D.depth * 0.5 + 0.06, 1, -0.5, 0); this.arm('L', -0.35 * f, 0.16, 0.2); v[C.rp] = 0; v[C.Lh] = v[C.Rh] = -0.1 * f; break; }
      case 'exercise': { const w = T * 5.6, j = 0.5 - 0.5 * cos(w), k = vig < 0.85 ? 0.62 : 1; this.arm('L', 0.08, lerp(0.15, 2.75 * k, j), 0.12); this.arm('R', 0.08, lerp(0.15, 2.75 * k, j), 0.12); this.legs(0.06, lerp(0.04, 0.42 * k, j), 0.12); v[C.hop] = k === 1 ? 0.09 * abs(sin(w)) * D.k : 0; v[C.look] = 0; break; }
      case 'drink': { const u = T * 0.16 % 1, f = smooth(clamp(min(u / 0.12, (0.5 - u) / 0.12))), hp = -0.16 * f; v[C.hp] = hp; v[C.look] = 0.7 * (1 - f); this.sip(f, hp); this.hand('L', W * 0.35, -0.62 * A, D.depth * 0.5 + 0.08, 1, -0.6, -0.2); this.shift(T, 0.8); break; }
      case 'write': { const n = T * 0.5 % 3, j = sin(T * 11); v[C.hp] = n < 2.4 ? 0.36 : 0.02; v[C.look] = n < 2.4 ? 0.05 : 0.9; v[C.sp] = 0.05; this.hand('L', W * 0.5, -0.42 * A, 0.5 * A, 1, -1, -0.2); this.hand('R', W * (0.1 + 0.22 * (n % 1)) + 0.004 * j, -0.36 * A + 0.006 * j, 0.5 * A, 1, -0.8, -0.2); this.shift(T, 0.7); break; }
      case 'garden': { // on both knees, digging
        const u = T * 0.42 % 1, dig = sin(T * 4.2), pat = u > 0.72, low = 0.09 * D.k + 0.02; S.mode = 'free'; v[C.sit] = 1; v[C.y] = D.thigh * cos(0.42) + D.lr * 0.72; v[C.z] = -D.thigh * 0.62; this.legs(0.42, 0.1, PI / 2 + 0.42); v[C.La] = v[C.Ra] = 0.95;
        v[C.sp] = 0.62 + 0.05 * dig; v[C.hp] = -0.05; v[C.look] = 0.1; const Z = D.T * 0.62 + 0.16 * D.k; this.reach('R', W * 0.4, low + (pat ? 0.05 : 0.06 + 0.05 * dig) * D.k, Z + (pat ? 0.02 : 0.05 * cos(T * 4.2)), 1, -0.2, -0.6); this.reach('L', W * (pat ? 0.5 : 1.15), low + (pat ? 0.03 * abs(sin(T * 7)) : 0), Z - (pat ? 0 : 0.08), 1, -0.2, -0.6); break;
      }
      case 'fish': { const u = T * 0.11 % 1, pull = u > 0.8 ? sin((u - 0.8) / 0.2 * PI) : 0, q = 0.02 * sin(T * 1.1); v[C.sp] = -0.05 - 0.12 * pull; v[C.look] = 0.5; v[C.tilt] = -0.3 * pull + q; this.hand('R', W * 0.35, (-0.52 + 0.14 * pull) * A + q * 0.2, 0.52 * A, 1, -0.8, -0.3); this.hand('L', W * 0.25, (-0.4 + 0.18 * pull) * A + q * 0.2, 0.72 * A, 1, -0.8, -0.3); this.legs(0.06, 0.1, 0.1 + 0.2 * pull); this.shift(T, 0.4); break; }
      case 'swim': { // breaststroke on the spot; shoulders where a grown-up's would be
        const w = T * 2.2, u = 0.5 - 0.5 * cos(w), g = sin(w); S.mode = 'free'; v[C.y] = 1.2 - D.shY + 0.035 * g; v[C.sp] = 0.24; v[C.hp] = -0.2 + 0.05 * g; v[C.look] = 0.5; for (let i = 0; i < 2; i++) this.hand(i ? 'L' : 'R', lerp(W * 0.35, W + 0.72 * A, smooth(u)), -0.2 * A - 0.05 * u, lerp(0.86, 0.3, u) * A, 0.6, -1, -0.4);
        this.legs(0.35 + 0.45 * u, 0.12 + 0.3 * u, 0.5 + 0.8 * u); break;
      }
      case 'cycle': { // see GEAR.bike for the same numbers
        const q = D.leg / 0.81, w = T * 5, coast = clamp(sin(T * 0.37) * 4 - 2.6), a = w; S.mode = 'free'; v[C.sit] = 1; v[C.y] = 0.875 * q; v[C.z] = -0.17 * q; v[C.sp] = 0.36 + 0.02 * sin(w * 2) - 0.1 * coast; v[C.hp] = -0.24; v[C.look] = 0.45; v[C.rr] = 0.025 * sin(w); v[C.y] += 0.006 * sin(w * 2);
        this.foot('L', (0.28 + 0.16 * cos(a)) * q + D.ankleH + 0.01, 0.16 * sin(a) * q - D.foot * 0.18, 0.04); this.foot('R', (0.28 - 0.16 * cos(a)) * q + D.ankleH + 0.01, -0.16 * sin(a) * q - D.foot * 0.18, 0.04); for (let i = 0; i < 2; i++) this.reach(i ? 'L' : 'R', 0.21 * q, 1.0 * q, 0.37 * q, 0.7, -0.8, -0.2); break;
      }
      case 'ski': { const w = T * 1.25, c = sin(w), up = abs(cos(w)); S.mode = 'free'; v[C.ry] = -0.5 * cos(w); v[C.rr] = 0.26 * c * vig; v[C.sr] = -0.2 * c * vig; v[C.sy] = 0.28 * cos(w); this.legs(0.62 - 0.12 * up, 0.05, 1.0 - 0.2 * up); v[C.sp] = 0.42; v[C.hp] = -0.3; v[C.look] = 0.2; v[C.y] = D.thigh * cos(v[C.Lh]) + D.shin * cos(v[C.Lh] - v[C.Lk]) + D.ankleH + 0.03 + D.hipX * abs(sin(v[C.rr])) - D.leg * (1 - cos(v[C.rr])); this.level(); const pl = clamp(sin(w * 2) * 2 - 1) * 0.16; this.hand('L', W * 1.7, (-0.5 + (c > 0 ? pl : 0)) * A, 0.62 * A, 1, -0.6, -0.5); this.hand('R', W * 1.7, (-0.5 + (c < 0 ? pl : 0)) * A, 0.62 * A, 1, -0.6, -0.5); break; }
      case 'skate': { const w = T * 2.1, s = sin(w), l = max(0, s), r = max(0, -s); v[C.ry] = 0.16 * s; v[C.rr] = 0.1 * s * vig; v[C.x] = -0.05 * s; v[C.sp] = 0.3 * vig + 0.05; v[C.hp] = -0.2; v[C.look] = 0.4; v[C.Lh] = 0.42 - 0.8 * l * vig; v[C.Rh] = 0.42 - 0.8 * r * vig; v[C.Lk] = 0.6 - 0.28 * l; v[C.Rk] = 0.6 - 0.28 * r; v[C.Lo] = 0.05 + 0.34 * l * vig; v[C.Ro] = 0.05 + 0.34 * r * vig; v[C.hop] = 0.055 * D.k;
        if (age < 7 || age > 66) { this.arm('L', 0.3, 1.05 + 0.1 * s, 0.35); this.arm('R', 0.3, 1.05 - 0.1 * s, 0.35); } else { this.arm('L', 0.7 * s, 0.42, 0.5); this.arm('R', -0.7 * s, 0.42, 0.5); } break; }
      case 'climb': { // the wall is 0.45 m in front; holds sit on a grid
        const st = 0.42 * D.k, u = (0.12 + 0.95 * (0.5 - 0.5 * cos(T * 0.22))) * D.k, at = p => { const q = u / st + p, n = floor(q); return st * (n + smooth(clamp((q - n - 0.55) / 0.45)) - p); }; S.mode = 'free'; v[C.y] = D.leg * 0.8 + u; v[C.z] = 0.45 - max(0.26 * D.k, D.depth * 0.5 + 0.13); v[C.x] = 0.05 * sin(u / st * PI) * D.k; v[C.sp] = 0.03; v[C.hp] = -0.35; v[C.look] = 0.5; v[C.rr] = 0.07 * sin(u / st * 2 * PI);
        const f = 0.45 - D.foot * 0.62; this.foot('L', D.ankleH + 0.04 + at(0.5) , f, 0.3); this.foot('R', D.ankleH + 0.04 + at(0), f, 0.3); const hy = D.leg * 0.8 + D.shY + 0.52 * A; this.reach('L', W * 1.35, hy + at(0.25), 0.43, 1, -0.7, -0.3); this.reach('R', W * 1.35, hy + 0.1 * A + at(0.75), 0.43, 1, -0.7, -0.3); break;
      }
      case 'yoga': { const list = vig < 0.8 ? ASANA_SOFT : ASANAS, u = T / 8, n = floor(u), f = smooth(clamp((u - n - 0.8) / 0.2)); this.asana(list[n % list.length], T); if (f > 0) { copyState(this.S2, S); v.fill(0); this.asana(list[(n + 1) % list.length], T); for (let i = 0; i < C.N; i++) v[i] = lerp(this.S2.v[i], v[i], f); KQ.copy(S.L); S.L.slerpQuaternions(this.S2.L, KQ, f); KQ.copy(S.R); S.R.slerpQuaternions(this.S2.R, KQ, f); v[C.y] = lerp(v[C.y], max(v[C.y], this.ground(v)), min(1, 4 * f * (1 - f))); } break; }
      case 'sing': { const s = sin(T * 1.6), big = pulse(T * 0.55, 1.6), [y, z] = this.face(0.06, 0.075, -0.06); this.hand('R', 0.03, y - 0.03, z, 1, -0.7, 0); v[C.hp] = -0.05 - 0.14 * big; v[C.sr] = 0.05 * s; v[C.sy] = 0.08 * sin(T * 0.8); v[C.sp] = 0.04 - 0.08 * big; this.hand('L', lerp(W * 1.05, W * 2.4, big), lerp(-0.62, -0.12, big) * A, lerp(0.45, 0.62, big) * A, 0.8, -1, -0.2); v[C.look] = 0.7; this.shift(T, 1); break; }
      case 'juggle': { const b = T * 4 * PI; v[C.hp] = -0.2; v[C.look] = 0.05; for (let i = 0; i < 2; i++) this.hand(i ? 'L' : 'R', W * 1.05 + 0.05 * cos(b + i * PI) * D.k, -0.5 * A - 0.045 * sin(b + i * PI) * D.k, 0.6 * A, 0.8, -1, -0.4); this.legs(0.08, 0.08, 0.16); this.shift(T, 0.5); break; }
      case 'photograph': { const u = T * 0.13 % 1, f = smooth(clamp(min(u / 0.08, (0.66 - u) / 0.08))), hp = lerp(0.42, 0.02, f), lean = 0.12 * f, [y, z] = this.face(0.4, 0.1 * D.k, hp); v[C.hp] = hp; v[C.sp] = lean; v[C.look] = 0; v[C.sy] = 0.1 * sin(T * 0.5) * f; const Y = lerp(-0.42 * A, y - 0.02, f), Z = lerp(0.5 * A, z, f); this.hand('R', 0.085 * D.k, Y, Z, 1, -0.9, 0); this.hand('L', 0.05 * D.k, Y - 0.05 * D.k, Z + 0.04, 0.8, -1, 0); this.legs(0.3 * f * vig, 0.09, 0.5 * f * vig); break; }
      case 'telescope': { const u = T * 0.07 % 1, f = smooth(clamp(min(u / 0.05, (0.8 - u) / 0.05))); S.mode = 'free'; v[C.sp] = 0.36 * f; v[C.hp] = lerp(-0.45, 0.08, f); v[C.look] = 0.5 * (1 - f); this.legs(0.04, 0.09, 0.08); v[C.y] = this.ground(v); this.level(); const e = scopeEye(D); this.reach('R', W * 0.35, lerp(D.leg * 0.95, e.y - 0.05 * D.k, f), lerp(0.12, e.z + 0.14 * D.k, f), 1, -0.8, 0); this.arm('L', 0.1, 0.16, 0.3); if (u > 0.86) this.arm('L', 2.2, 0.35, 0.15); break; }
      case 'bowl': { // hold, swing back, let go, watch
        const u = T / 7 % 1, back = smooth(clamp((u - 0.2) / 0.12)), go = smooth(clamp((u - 0.33) / 0.08)), done = smooth(clamp((u - 0.6) / 0.1)), rest = smooth(clamp((u - 0.92) / 0.08)), lunge = go * (1 - done); this.hand('L', lerp(W * 0.3, W * 1.9, min(1, back) * (1 - done)), -0.45 * A, 0.45 * A, 1, -0.8, 0); this.hand('R', W * 0.35, -0.42 * A, 0.45 * A, 1, -0.8, 0); const sw = max(back, go);
        if (sw > 0) { this.keep('R'); this.arm('R', lerp(-1.05, 1.5, go), 0.06, 0.12); this.mix('R', sw * (1 - done)); } if (done > 0 && rest < 1) { this.keep('R'); const win = floor(T / 7) % 3 > 0; if (win) this.arm('R', 2.6, 0.25, 0.5 + 0.3 * sin(T * 9)); else this.hand('R', W * 1.1, -0.55 * A, 0.1 * A, 1, 0, -0.8); this.mix('R', done * (1 - rest)); }
        v[C.sp] = 0.06 + 0.3 * back * (1 - done) + 0.18 * lunge; v[C.hp] = -0.2 * lunge; v[C.look] = 0.2; v[C.Lh] = 0.85 * lunge + 0.03; v[C.Lk] = 0.95 * lunge + 0.05; v[C.Rh] = -0.5 * lunge; v[C.Rk] = 0.55 * lunge + 0.05; break;
      }
      case 'sweep': { const w = T * 2, s = sin(w), f = 0.5 + 0.5 * s; v[C.sp] = 0.22; v[C.sy] = -0.26 * s; v[C.hp] = 0.16; v[C.look] = 0.08; this.hand('R', W * 0.35, -0.24 * A, 0.56 * A); this.hand('L', W * (0.6 + 0.2 * s), -0.66 * A, 0.64 * A); v[C.tx] = -0.36 - 0.18 * f; v[C.tz] = 0.55 * cos(w); v[C.Lh] = 0.3 + 0.08 * s; v[C.Lk] = 0.26; v[C.Rh] = -0.22; v[C.Rk] = 0.12; break; }
      case 'umbrella': { const u = T * 0.09 % 1 > 0.7; this.hand('R', W * 0.75, -0.3 * A + 0.004 * sin(T * 5), 0.42 * A, 1, -1, -0.2); if (u) this.hand('L', W * 1.7, -0.3 * A, 0.72 * A, 0.7, -1, -0.2); else this.hand('L', -W * 0.15, -0.5 * A, D.depth * 0.5 + 0.08, 1, -0.7, 0); v[C.hp] = u ? -0.24 : 0.02; v[C.look] = 0.7; this.shift(T, 0.7); break; }
      case 'bassinet': S.mode = 'free'; v[C.rp] = -0.95; v[C.y] = 0.2; v[C.z] = 0.07; v[C.hp] = 0.35; this.legs(1.0 + 0.3 * sin(T * 2.7), 0.3, 0.9); v[C.Rh] = 1.0 - 0.3 * sin(T * 3.1); this.arm('L', 0.9 + 0.35 * sin(T * 2.3), 0.5, 0.9); this.arm('R', 0.9 - 0.35 * sin(T * 1.9), 0.5, 0.9); break;
      case 'floorsit': { const wv = pulse(T * 0.8, 2); S.mode = 'free'; v[C.y] = D.lr * 1.05; this.legs(1.5, 0.38, 0.25); v[C.sp] = 0.06; v[C.rr] = 0.05 * sin(T * 1.4); this.arm('L', 0.5 + 0.7 * wv * (0.8 + 0.3 * sin(T * 9)), 0.35, 0.6); this.arm('R', 0.6, 0.35, 0.5); break; }
      default: this.shift(T, 1); this.arm('L', 0.03 + 0.03 * br, 0.13, 0.2); this.arm('R', 0.03 - 0.03 * br, 0.13, 0.2);
    }
    this.act(pose, T, ph);
    if (this.chair && age > 4 && !ON_SEAT.test(pose) && S.mode !== 'lie') this.wheel(pose, T);
    const st = this.stoop; // elders fold forward, knees soft
    if (st && (S.mode === 'feet' || S.mode === 'sit')) { v[C.sp] += st; v[C.hp] -= st * 0.75; if (S.mode === 'feet') { for (const k of [C.Lh, C.Rh]) v[k] += st * 0.35; for (const k of [C.Lk, C.Rk]) v[k] += st * 0.7; } }
    if (S.mode === 'feet') v[C.y] = this.ground(v);
    return S;
  }
  shift(T, k) { const v = this.S.v, s = pulse(T * 0.42, 2.4) - 0.5; v[C.x] = 0.035 * s * k * this.D.k; v[C.rr] = -0.035 * s * k; v[C.sr] = 0.045 * s * k; v[C.Lk] = v[C.Lk] + 0.16 * k * max(0, -s); v[C.Lh] += 0.09 * k * max(0, -s); v[C.Rk] += 0.16 * k * max(0, s); v[C.Rh] += 0.09 * k * max(0, s); }
  /** Small life on top of a pose: fidgets, nods, talking hands, posture that follows the mood. Never the same twice, always the same for the same moment. */
  act(pose, T, ph) {
    const { S, D, spec } = this, v = S.v, A = D.arm, W = D.sw, sd = spec.seed; if (spec.age < 1.6 || S.mode === 'lie' || S.mode === 'free') return;
    const seated = S.mode === 'sit', calm = pose === 'idle' || pose === 'sit', speaks = this.say === true;
    if (this.mood < 0) { v[C.sp] += 0.05; v[C.hp] += 0.12; v[C.look] *= 0.5; } else if (this.mood > 0) v[C.hp] -= 0.03;
    if (speaks && (calm || pose === 'talk')) { v[C.hp] += 0.045 * sin(T * 3.7) * sin(T * 1.3); v[C.hr] += 0.05 * sin(T * 1.9 + ph); }
    else if (this.say === false) { const g = noise(floor(T / 2.2), sd + 3) < 0.45 ? sin((T / 2.2 % 1) * PI) : 0; v[C.hp] += 0.07 * g * sin(T * 6.5); v[C.hr] += 0.05 * sin(T * 0.7 + ph * 9); } // listening: nods, a tilted head
    if (pose === 'talk' || (speaks && calm)) {
      const P = 3.1, n = floor(T / P), u = T / P - n, e = smooth(clamp(min(u / 0.16, (0.86 - u) / 0.16))) * (seated ? 0.85 : 1), r = noise(n, sd + 17), j = 0.03 * sin(T * 5.6) * A; if (e <= 0) return;
      if (this.say === false) { if (seated) return; this.keep('R'); this.arm('R', 0.06, 0.13, 0.22); this.mix('R', 0.85); this.keep('L'); this.arm('L', 0.06, 0.13, 0.22); this.mix('L', 0.85); return; }
      this.keep('R');
      if (r < 0.2) this.hand('R', W * 1.25, -0.02 * A + j, 0.5 * A, 1, -1, 0);                                              // one finger up: point one
      else if (r < 0.42) { this.hand('R', W * 2.1, -0.36 * A + j, 0.52 * A, 0.7, -1, -0.3); this.mix('R', e); this.keep('L'); this.hand('L', W * 2.1, -0.36 * A - j, 0.52 * A, 0.7, -1, -0.3); this.mix('L', e); v[C.hr] += 0.05 * e; return; } // this big
      else if (r < 0.56) this.hand('R', -W * 0.1, -0.24 * A, D.depth * 0.5 + 0.05, 1, -0.6, 0);                                  // who, me?
      else if (r < 0.7) this.hand('R', W * 0.8, -0.3 * A, 0.86 * A + j, 0.8, -1, 0);                                          // over there
      else if (seated) this.hand('R', W * 1.3, -0.42 * A + j, 0.62 * A, 1, -1, -0.2);
      else return;
      this.mix('R', e); return;
    }
    if (!calm || this.still) return;
    const P = 7 + ph * 5, n = floor(T / P), u = T / P - n, e = this.pensive && seated ? 1 : smooth(clamp(min(u / 0.1, (0.62 - u) / 0.1))), r = this.pensive && seated ? 0.2 : noise(n, sd + 11) * 1.5; if (e <= 0 || r >= 1) return;
    const k = floor(r * 6), kid = spec.age < 12;
    this.keep('R');
    if (k === 0) { const [y, z] = this.face(0.92, -D.headD * 0.42, v[C.hp]); this.hand('R', D.headW * 0.5, y + 0.012 * sin(T * 13), z, 1, -0.2, 0.3); v[C.hr] -= 0.1 * e; this.mix('R', e); }   // scratches the head
    else if (k === 1 && seated) { const [y, z] = this.face(-0.04, -0.01, 0.12); v[C.sp] += 0.16 * e; v[C.hp] += 0.02; v[C.hr] += 0.08 * e; this.hand('R', 0.02, y, z, 0.6, -1, 0.1); this.mix('R', e); } // chin on hand
    else if (k === 1 || k === 2 && !kid) { // hands on hips, or arms crossed
      const crossed = k === 2; this.keep('R'); if (crossed) this.hand('R', -W * 0.45, -0.36 * A, D.depth * 0.5 + 0.075, 1, -0.6, 0); else this.hand('R', D.hipW * 0.55, -D.shY + 0.02 * D.k, 0.04, 1.4, 0, -0.8); this.mix('R', e);
      this.keep('L'); if (crossed) this.hand('L', -W * 0.45, -0.44 * A, D.depth * 0.5 + 0.04, 1, -0.6, 0); else this.hand('L', D.hipW * 0.55, -D.shY + 0.02 * D.k, 0.04, 1.4, 0, -0.8); this.mix('L', e);
    }
    else if (k === 2) { if (!seated) { v[C.hop] += 0.04 * abs(sin(T * 6)) * e; this.arm('R', 0.5 * sin(T * 6), 0.2, 0.2); this.mix('R', e); this.keep('L'); this.arm('L', -0.5 * sin(T * 6), 0.2, 0.2); this.mix('L', e); } } // a child that cannot stand still
    else if (k === 3 && this.free) { this.keep('L'); this.hand('L', W * 0.2, -0.3 * A, 0.5 * A, 1, -0.3, 0); this.mix('L', e); v[C.hp] += 0.3 * e; v[C.look] *= 1 - e; }                              // the time
    else if (k === 4 && this.vig > 0.75 && !seated) { this.arm('R', 2.6, 0.35, 0.9); this.mix('R', e); this.keep('L'); this.arm('L', 2.6, 0.35, 0.9); this.mix('L', e); v[C.sp] -= 0.1 * e; v[C.hp] -= 0.15 * e; }     // a stretch
    else if (k === 5 && !seated) { this.arm('R', -0.62, -0.02, 0.75, 0.9); this.mix('R', e); this.keep('L'); this.arm('L', -0.62, -0.02, 0.75, 0.9); this.mix('L', e); v[C.sp] -= 0.03 * e; }                    // hands behind the back
  }
  /** In a wheelchair: the same acting from the waist up. */
  wheel(pose, T) {
    const { S, D } = this, v = S.v, A = D.arm, W = D.sw, go = ROLLS.has(pose); S.mode = 'sit'; v[C.sit] = 1; v[C.x] = v[C.rp] = v[C.rr] = v[C.ry] = v[C.hop] = 0; v[C.y] = 0.5 + D.lr * 0.98; v[C.z] = clamp(0.2 - D.thigh, -0.08, 0.05); if (pose === 'dance') v[C.ry] = 0.5 * sin(T * 1.1);
    v[C.sp] = clamp(v[C.sp], -0.1, 0.5); v[C.Lt] = v[C.Rt] = 0; this.legs(PI / 2, 0.06, clamp(PI / 2 - (D.leg < 0.5 ? 0.9 : 0.12), 0.3, 1.6));
    if (go) { const w = T * 3.2, c = cos(w), l = max(0, sin(w)) * 0.1; v[C.sp] = 0.14 + 0.08 * c; v[C.hp] = -0.08; v[C.look] = 0.5; this.reach('L', 0.31, 0.66 + l, 0.02 + 0.2 * c, 1, -0.2, -1); this.reach('R', 0.31, 0.66 + l, 0.02 + 0.2 * c, 1, -0.2, -1); }
  }
  /** Right hand and whatever it holds: f = 0 resting, 1 at the lips. */
  sip(f, hp, y0 = -0.5 * this.D.arm, z0 = 0.52 * this.D.arm) { const D = this.D, [y, z] = this.face(0.16, 0.07 * D.k + 0.015, hp); this.hand('R', lerp(D.sw * 0.7, 0.02, f), lerp(y0, y - 0.02, f), lerp(z0, z, f), 1, -0.7, 0); this.S.v[C.tilt] = -0.75 * f; }
  asana(n, T) {
    const { S, D } = this, v = S.v, A = D.arm, W = D.sw, b = sin(T * 1.1); S.mode = 'free'; v[C.La] = v[C.Ra] = 0; let stand = true;
    if (n === 0) { this.legs(0, 0.03, 0); const up = 2.95 - 0.04 * b; this.arm('L', up, 0.02, 0.06); this.arm('R', up, 0.02, 0.06); v[C.hp] = -0.22; v[C.sp] = -0.05; }
    else if (n === 1) { v[C.Lh] = 0.62; v[C.Lo] = 0.95; v[C.Lk] = 2.05; v[C.Lt] = 1.15; v[C.Ro] = 0.0; v[C.rr] = 0.02 * sin(T * 1.7); this.hand('L', 0.02, -0.2 * A, 0.4 * A, 1, -0.5, 0); this.hand('R', 0.02, -0.2 * A, 0.4 * A, 1, -0.5, 0); }
    else if (n === 2) { v[C.Lh] = 1.12; v[C.Lk] = 1.12; v[C.Rh] = -0.62; v[C.Rk] = 0.06; v[C.sp] = -0.04; this.arm('L', 2.7, 0.15 + 0.02 * b, 0.05); this.arm('R', 2.7, 0.15 + 0.02 * b, 0.05); v[C.hp] = -0.12; }
    else if (n === 3) { this.legs(-0.52, 0.1, 0.03); v[C.sp] = 2.22; v[C.hp] = 0.25; v[C.z] = -0.1; }
    else if (n === 4) { stand = false; v[C.sit] = 1; v[C.y] = D.lr * 1.05; v[C.z] = -0.12; v[C.Lh] = v[C.Rh] = 1.36; v[C.Lo] = v[C.Ro] = 0.78; v[C.Lk] = 2.35; v[C.Rk] = 2.2; v[C.Lt] = v[C.Rt] = 1.3; v[C.La] = v[C.Ra] = 1.35; v[C.sp] = 0.015 * b; }
    else { stand = false; v[C.y] = D.lr * 2.3; v[C.z] = -0.35 * D.k; this.legs(1.62, 0.16, 2.95); v[C.La] = v[C.Ra] = 0.9; v[C.sp] = 1.5; v[C.hp] = 0.2; }
    if (stand) { v[C.y] = this.ground(v); const t = v[C.Lt]; v[C.La] = v[C.Lh] - v[C.Lk]; v[C.Ra] = v[C.Rh] - v[C.Rk]; if (t) v[C.La] = -0.5; }
    if (n === 3) { this.reach('L', W * 1.1, 0.05 * D.k, v[C.z] + D.T * 0.7 + A * 0.72, 1, -0.2, 0); this.reach('R', W * 1.1, 0.05 * D.k, v[C.z] + D.T * 0.7 + A * 0.72, 1, -0.2, 0); }
    if (n === 4) { this.reach('L', D.thigh * 0.72, D.lr * 2.5, v[C.z] + D.thigh * 0.55, 1, -0.3, -0.5); this.reach('R', D.thigh * 0.72, D.lr * 2.5, v[C.z] + D.thigh * 0.55, 1, -0.3, -0.5); }
    if (n === 5) { this.reach('L', W * 1.2, 0.05 * D.k, D.T + A * 0.55 + v[C.z], 1, 0, 0); this.reach('R', W * 1.2, 0.05 * D.k, D.T + A * 0.55 + v[C.z], 1, 0, 0); }
  }
  infantPose(p) {
    if (/^(sit$|lie|sleep)/.test(p)) return p; if (/^(sit|knit|piano)/.test(p)) return p === 'sit_eat' ? p : 'sit';
    if (this.spec.age < 0.5) return 'bassinet';
    return p === 'walk' || p === 'run' || p === 'crawl' ? 'crawl' : p === 'swim' ? p : 'floorsit';
  }
  sit(pose, T) {
    const { S, D } = this, v = S.v, A = D.arm, W = D.sw, seat = 0.46 + D.lr * 0.98; S.mode = 'sit'; v[C.sit] = 1; v[C.y] = seat;
    const reach = D.shin + D.ankleH, drop = clamp((seat - reach) / D.thigh, -0.3, 0.32), hx = PI / 2 - asin(drop), touch = (seat - reach) / D.thigh < 0.34;
    v[C.z] = clamp(0.21 - D.thigh, -0.05, 0.1); const short = D.thigh < 0.31;      // small children: legs over the edge of the seat, not through it
    this.legs(hx, this.spec.outfit.skirt ? 0.025 : 0.07, short ? 0.35 : hx); if (!touch && !short) { v[C.Lk] += 0.28 * sin(T * 2.4) - 0.1; v[C.Rk] -= 0.28 * sin(T * 2.4) + 0.1; }
    if (this.spec.age < 0.5) { v[C.rp] = -0.5; v[C.hp] = 0.25; v[C.y] += 0.02; }
    const lap = -D.shY + D.lr * 1.05 + 0.03, b = 0.006 * sin(T * 1.7), top = this.desk; if (top && /^sit_(work|eat|write|drink|play)$/.test(pose)) { this.atDesk(pose, T, top); if (pose !== 'sit_play' || this.spec.play === 'board') return; }
    switch (pose) {
      case 'sit_work': v[C.sp] = 0.1; v[C.hp] = 0.12; v[C.look] = 0.18; this.hand('L', W * 0.6, max(lap + 0.1, -0.52 * A) + 0.008 * sin(T * 11), 0.66 * A); this.hand('R', W * 0.6, max(lap + 0.1, -0.52 * A) + 0.008 * sin(T * 12.7 + 1), 0.66 * A); break;
      case 'sit_eat': { const f = smooth(pulse(T * 1.5, 1.4)), hp = 0.16 * f + 0.08, [y, z] = this.face(0.2, 0.07 * D.k, hp); v[C.sp] = 0.09; v[C.hp] = hp; v[C.look] = 0.3 * (1 - f); this.hand('R', lerp(W * 0.6, 0.02, f), lerp(max(lap + 0.12, -0.5 * A), y, f), lerp(0.62 * A, z + 0.04, f), 1, -0.7, 0); this.hand('L', W * 0.75, max(lap + 0.1, -0.52 * A), 0.58 * A); break; }
      case 'sit_read': v[C.hp] = 0.36; v[C.look] = 0.04; for (const q of ['L', 'R']) this.hand(q, 0.15 * D.k, max(lap + 0.14, -0.44 * A) + b, 0.48 * A, 1, -0.9, -0.1); break;
      case 'sit_drive': { const s = 0.05 * sin(T * 0.9) + 0.02 * sin(T * 2.3); v[C.look] = 0.3; v[C.sp] = 0.02; this.hand('L', W * 0.8, (-0.3 + s) * A, 0.74 * A); this.hand('R', W * 0.8, (-0.3 - s) * A, 0.74 * A); break; }
      case 'sit_drink': { const u = T * 0.17 % 1, f = smooth(clamp(min(u / 0.12, (0.42 - u) / 0.12))), hp = 0.05 - 0.16 * f; v[C.hp] = hp; v[C.look] = 0.8 * (1 - f); v[C.sp] = 0.04; this.sip(f, hp, max(lap + 0.14, -0.5 * A), 0.6 * A); this.hand('L', W * 0.7, max(lap + 0.1, -0.54 * A), 0.55 * A); break; }
      case 'sit_write': { const n = T * 0.5 % 4, j = sin(T * 11), y = max(lap + 0.11, -0.52 * A), up = n > 3.4; v[C.sp] = 0.16; v[C.hp] = up ? 0.02 : 0.3; v[C.hr] = up ? 0.12 : 0.06; v[C.look] = up ? 0.6 : 0.04; this.hand('L', W * 1.0, y, 0.6 * A); if (up) { const [q, z] = this.face(0.02, 0.02, 0.02); this.hand('R', W * 0.25, q, z, 1, -0.9, 0); } else this.hand('R', W * (0.7 - 0.45 * (n % 1)) + 0.004 * j, y + 0.02 + 0.006 * j, 0.68 * A, 1, -0.6, -0.4); break; }
      case 'sit_play': {
        const kind = this.spec.play ?? 'gamepad'; v[C.sp] = 0.12; v[C.hp] = 0.14; v[C.look] = 0.2;
        if (kind === 'gamepad') { const j = 0.012 * sin(T * 8.3), l = 0.12 * sin(T * 0.9) * sin(T * 0.31); v[C.sr] = l; v[C.look] = 0; v[C.hp] = 0.02; this.hand('L', 0.09 * D.k, max(lap + 0.12, -0.5 * A) + j, 0.52 * A, 1, -0.8, -0.2); this.hand('R', 0.09 * D.k, max(lap + 0.12, -0.5 * A) - j, 0.52 * A, 1, -0.8, -0.2); }
        else if (kind === 'cards') { const u = T * 0.2 % 1, f = smooth(clamp(min((u - 0.5) / 0.12, (0.85 - u) / 0.12))); this.hand('L', W * 0.35, -0.34 * A, 0.56 * A, 1, -0.9, -0.1); this.hand('R', lerp(0.0, W * 0.3, f), lerp(-0.3 * A, max(lap + 0.12, -0.5 * A), f), lerp(0.56, 0.86, f) * A, 1, -0.8, -0.1); v[C.hp] = 0.24; }
        else { const u = T * 0.11 % 1, f = smooth(clamp(min((u - 0.55) / 0.08, (0.85 - u) / 0.08))), [y, z] = this.face(-0.03, 0, 0.2); v[C.hp] = 0.2; v[C.sp] = 0.14 + 0.1 * f; this.hand('L', W * 0.5, max(lap + 0.1, -0.52 * A), 0.52 * A); this.hand('R', lerp(0.02, W * 0.2, f), lerp(y, max(lap + 0.16, -0.46 * A), f), lerp(z, 0.88 * A, f), 0.8, -1, 0); } break;
      }
      case 'knit': { const j = sin(T * 6), k = cos(T * 6); v[C.hp] = 0.3 + (T * 0.1 % 1 > 0.8 ? -0.28 : 0); v[C.look] = 0.25; v[C.sp] = 0.04; const y = max(lap + 0.17, -0.44 * A); this.hand('L', 0.07 * D.k + 0.008 * j, y + 0.01 * k, 0.5 * A, 1, -0.9, -0.1); this.hand('R', 0.07 * D.k - 0.012 * k, y + 0.016 * j, 0.5 * A, 1, -0.9, -0.1); break; }
      case 'sit_guitar': this.strum(T, true); v[C.sp] = 0.03; break;
      case 'sit_hold_baby': this.cradle(T, true); break;
      case 'piano': { const m = T * 0.55, sway = sin(T * 1.05); v[C.sp] = 0.1 + 0.05 * sway; v[C.sr] = 0.04 * sin(T * 0.7); v[C.hp] = 0.16 - 0.08 * sway; v[C.hr] = 0.06 * sin(T * 0.7); v[C.look] = 0.08; this.reach('L', 0.2 + 0.11 * sin(m), 0.8 + 0.022 * max(0, sin(T * 7)), 0.5, 1, -0.4, -0.5); this.reach('R', 0.2 + 0.11 * sin(m * 1.7 + 1), 0.8 + 0.022 * max(0, sin(T * 9.4)), 0.5, 1, -0.4, -0.5); v[C.Rk] -= touch ? 0.12 + 0.05 * max(0, sin(T * 2.1)) : 0; break; }
      case 'pottery': { const u = 0.5 - 0.5 * cos(T * 0.5), y = 0.56 + 0.1 * u, r = 0.095 + 0.025 * sin(T * 0.5); if (!short) { v[C.Lo] = v[C.Ro] = 0.42; } v[C.sp] = 0.3; v[C.hp] = 0.2; v[C.look] = 0.05; this.reach('L', r, y + 0.02 * sin(T * 1.7), 0.5, 1, -0.5, -0.4); this.reach('R', r, y, 0.49, 1, -0.5, -0.4); break; }
      default: this.hand('L', W * 0.62, lap + b, D.thigh * 0.72 + v[C.z] * 0.3, 1, -0.4, -0.5); this.hand('R', W * 0.62, lap + b, D.thigh * 0.66 + v[C.z] * 0.3, 1, -0.4, -0.5); v[C.hr] = 0.03 * sin(T * 0.5);
    }
  }
  /** At a table whose height is known: hands, paper and cup rest on it. `y`: its top, `z`: where the hands come down, both in root space. */
  atDesk(pose, T, { y, z }) {
    const { S, D } = this, v = S.v, W = D.sw, h = D.ar * 0.9 + 0.012, on = (q, x, dy = 0, dz = 0) => this.reach(q, x, y + h + dy, z + dz, 1, -0.55, -0.5);
    if (pose === 'sit_work') { v[C.sp] = 0.1; v[C.hp] = 0.14; v[C.look] = 0.18; on('L', W * 0.6, 0.014 + 0.008 * sin(T * 11)); on('R', W * 0.6, 0.014 + 0.008 * sin(T * 12.7 + 1)); }
    else if (pose === 'sit_write') { const n = T * 0.5 % 4, j = sin(T * 11), up = n > 3.4; v[C.sp] = 0.16; v[C.hp] = up ? 0.02 : 0.3; v[C.hr] = up ? 0.12 : 0.06; v[C.look] = up ? 0.6 : 0.04; on('L', W * 0.95, 0, -0.02); if (up) { const [q, d] = this.face(0.02, 0.02, 0.02); this.hand('R', W * 0.25, q, d, 1, -0.9, 0); } else on('R', W * (0.62 - 0.4 * (n % 1)) + 0.004 * j, 0.022 + 0.005 * j, 0.03); }
    else if (pose === 'sit_eat') { const f = smooth(pulse(T * 1.5, 1.4)), hp = 0.16 * f + 0.08, [q, d] = this.face(0.2, 0.07 * D.k, hp); v[C.sp] = 0.09; v[C.hp] = hp; v[C.look] = 0.3 * (1 - f); this.hand('R', 0.02, q, d + 0.04, 1, -0.7, 0); this.keep('R'); on('R', W * 0.6, 0.035); this.mix('R', 1 - f); on('L', W * 0.8); }
    else if (pose === 'sit_drink') { const u = T * 0.17 % 1, f = smooth(clamp(min(u / 0.12, (0.42 - u) / 0.12))), hp = 0.05 - 0.16 * f; v[C.hp] = hp; v[C.look] = 0.8 * (1 - f); v[C.sp] = 0.04; this.sip(1, hp); this.keep('R'); on('R', W * 0.7, 0.05); this.mix('R', 1 - f); v[C.tilt] = -0.75 * f; on('L', W * 0.75); }
    else if (this.spec.play === 'board') { const u = T * 0.11 % 1, f = smooth(clamp(min((u - 0.55) / 0.08, (0.85 - u) / 0.08))), [q, d] = this.face(-0.03, 0, 0.2); v[C.hp] = 0.2; v[C.sp] = 0.14 + 0.1 * f; on('L', W * 0.5); this.hand('R', 0.02, q, d, 0.8, -1, 0); this.keep('R'); on('R', W * 0.2, 0.07, 0.1); this.mix('R', f); }
  }
  footPitch(b) { return b < 0 ? b * 0.42 : b * 0.3; }
  ground(v) { // lowest sole point of either foot sits on y = 0
    return -min(this.sole(v[C.Lh], v[C.Lo], v[C.Lk], v[C.rp]), this.sole(v[C.Rh], v[C.Ro], v[C.Rk], v[C.rp]));
  }
  sole(h, o, k, rp) {
    const { thigh, shin, ankleH, foot } = this.D, a = h - rp, b = a - k, g = this.footPitch(b), an = -thigh * cos(a) - shin * cos(b) - ankleH * cos(g);
    return min(an - foot * 0.3 * sin(g), an + foot * 0.7 * sin(g)) * cos(o);
  }
}

const ON_SEAT = /^(sit|knit|piano|pottery|lie|sleep|swim)/, ROLLS = new Set(['walk', 'run', 'cycle', 'ski', 'skate', 'climb', 'crawl', 'push_swing']);
const ASANAS = [0, 1, 2, 3, 5, 4], ASANA_SOFT = [0, 4];
const PUFF = new Set(['run', 'exercise', 'dance', 'climb', 'cycle', 'swim']), SIDES = ['L', 'R'];
const MOUTHS = [0, 1, 2, 1, 0, 2, 1];
const HOLD = new Set(['idle', 'walk', 'talk', 'wave', 'floorsit']);
const CONCENTRATE = new Set(['write', 'knit', 'garden', 'pottery', 'climb', 'juggle', 'telescope', 'sit_write', 'sit_play', 'sit_work', 'paint', 'hammer', 'chop', 'piano', 'photograph', 'bowl', 'sit_read']);
const SOCIAL = { talk: 0.85, wave: 0.9, idle: 0.5, sit: 0.6, sit_eat: 0.45, sit_drink: 0.65, umbrella: 0.5, drink: 0.6, walk: 0.25, sit_play: 0.2, cook: 0.2, sing: 0.3, hold_baby: 0.3, sit_hold_baby: 0.3, cheer: 0.4, dance: 0.5, think: 0.2 };
// pose → { L, R: in the hands, T: at the chest, F: on both feet, G: gear on the floor }. '@drink' and '@play' come from the spec.
const TOOLS = {
  cook: { L: 'pan', R: 'spatula' }, chop: { R: 'knife' }, hammer: { R: 'hammer' }, paint: { R: 'brush', L: 'palette' }, phone: { R: 'phone' }, clean: { R: 'broom' }, sit_eat: { R: 'fork' }, sit_read: { T: 'tbook' }, guitar: { T: 'guitar' }, sit_guitar: { T: 'guitarS' }, carry: { T: 'box' },
  drink: { R: '@drink' }, sit_drink: { R: '@drink' }, write: { L: 'notepad', R: 'pen' }, sit_write: { T: 'paper', R: 'pen' }, knit: { T: 'knitting' }, garden: { R: 'trowel', G: 'seedling' }, pottery: { G: 'wheel' }, fish: { R: 'rod', G: 'fishline' }, cycle: { G: 'bike' },
  ski: { L: 'skipole', R: 'skipole', F: 'ski' }, skate: { F: 'blade' }, yoga: { G: 'mat' }, sing: { R: 'mic' }, juggle: { G: 'balls' }, photograph: { R: 'camera' }, telescope: { G: 'scope' }, bowl: { G: 'bowl' }, sweep: { R: 'broom', G: 'leaves' }, umbrella: { R: '@umbrella' }, sit_play: { '@play': 1 },
};
const PLAY = { gamepad: { T: 'pad' }, cards: { L: 'hand', R: 'card' }, board: { R: 'pawn' } };
const FOLLOW = new Set(['hammer', 'brush', 'knife', 'fork', 'spatula', 'trowel']);
const LAP_TILT = { phone: -0.5, notepad: -0.45 }, TOPS = { broom: 0.98, pitchfork: 0.92, mop: 0.95, skis: 0.95, surfboard: 1.1 };

/** Build a person (or a pet, when spec.kind === 'pet'). */
export function makeCharacter(spec) {
  if (spec.kind === 'pet') return makePet(spec.species, makeRng(spec.seed | 0, 1), spec);
  const s = { seed: 1, age: 30, sex: 1, build: 0.45, ...spec };
  s.genes = s.genes ?? rawGenes(s.seed); s.skin = s.skin ?? skinOf(s.genes); s.eye = s.eye ?? eyeOf(s.genes);
  s.hair = s.hair ?? { style: 'short', color: hairHex(s.genes.dark, s.genes.red) }; s.baseHair = s.baseHair ?? s.hair.color; s.grey = s.grey ?? 0;
  s.outfit = { acc: [], ...(s.outfit ?? casual(makeRng(s.seed, 2), s.age, !s.sex)) };
  const o = s.outfit, D = measure(s); D.front = max(D.depth * 0.57, D.depth * 0.48 + D.belly * 1.3) + (o.coat != null ? 0.05 : 0.03); const rig = new Rig(D, s), ph = noise(s.seed, 77);
  if (s.age < 2) { o.prop = o.prop === 'teddy' ? 'teddy' : null; if (s.age < 1.6) o.hat = o.hat === 'party' ? 'party' : null; }

  const joint = (parent, x, y, z) => { const j = new THREE.Group(); j.position.set(x, y, z); parent.add(j); return j; };
  const root = new THREE.Group(); root.userData.live = true; root.name = s.archetype || (s.protagonist ? 'protagonist' : 'person');
  const body = joint(root, 0, D.leg, 0), spine = joint(body, 0, 0, 0), head = joint(spine, 0, D.T + D.neck, 0), own = [];
  root.userData.person = D.H * 0.88; root.userData.eye = D.H * 0.88;
  const put = (j, b, m) => { const k = b.mesh(m); j.add(k); own.push(k); return k; };
  put(body, buildPelvis(D, o, s)); const torsoMesh = put(spine, buildTorso(D, s, o)); put(head, buildHead(D, s, o)); let specs = null; if (s.glasses) { const b = new Build(); glasses(b, D, s); specs = put(head, b); }      // on their own, so that they come off for the night
  const atHem = (h, kn) => abs(min(hem, D.thigh) * sin(h) + max(0, hem - D.thigh) * sin(h - kn)), hemWide = (o.flare ?? (o.skirt ? 1.6 : 1.38)) * 1.12;      // how far a leg is from the middle where the hem is
  const arms = {}, legs = {}, hem = hemOf(D, o), tucks = []; let tucked = false;
  for (const [k, g] of [['L', 1], ['R', -1]]) {
    const sh = joint(spine, g * D.sw, D.shY, 0), el = joint(sh, 0, -D.up, 0), grip = joint(el, 0, -D.fo, 0), [u, f] = buildArm(D, s, o, k); put(sh, u); put(el, f); arms[k] = { sh, el, grip };
    const hip = joint(body, g * D.hipX, 0, 0), kn = joint(hip, 0, -D.thigh, 0), an = joint(kn, 0, -D.shin, 0), [t, c, ft] = buildLeg(D, s, o, k); const T0 = put(hip, t), C0 = put(kn, c); put(an, ft); legs[k] = { hip, kn, an };
    if (hem) { const at = [[hip, T0, hem, D.thigh], [kn, C0, hem - D.thigh, D.shin]].filter(x => x[2] > 0); for (const [j, full, d, len] of at) { const part = d < len ? below(full, d) : null; if (part) { j.add(part); own.push(part); } tucks.push([full, part]); } }
  }
  const sk = buildSkirt(D, o); let skirt, lap; if (sk) { skirt = put(body, sk[0], CLOTH_MAT); flowing(skirt.geometry, D); skirt.updateMorphTargets(); lap = put(body, sk[1], CLOTH_MAT); lap.visible = false; }

  // face
  const faceMat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const fs = D.headH * 0.8, face = new THREE.Mesh(new THREE.PlaneGeometry(fs, fs * 0.94), faceMat); face.position.set(0, D.headH * 0.055 + fs * 0.47, D.headD * 0.5 + 0.004); face.receiveShadow = true; face.renderOrder = 1; head.add(face);
  const F = D.F, fem = !s.sex && s.age > 16, N2 = k => noise(s.seed, k), old = s.age < 45 ? (s.age < 3 ? 1 : 20) : floor(s.age / 5) * 5, room = D.headW * D.F.cheek * (0.5 - F.edge * 0.9) / fs * 128;      // half the flat front of the face, in the units of the picture
  const held = new Map(), fp = { skin: s.skin, eye: s.eye, eye2: s.eye2, brow: mixHex(s.grey > 0.6 ? s.hair.color : s.baseHair, 0x2a1d1c, s.grey > 0.6 ? 0.25 : 0.35), E: { ...F.eye, gap: min(F.eye.gap, room - 15) }, B: F.brow, M: F.mouth, room, blush: F.blush, cleft: F.cleft, lash: !s.sex && s.age > 3, freckles: s.genes.freck > 0.66 && s.genes.tone < 0.55 ? 1 + floor(N2(130) * 3) : 0, stubble: s.beard === 'stubble' ? s.hair.color : null,
    lips: s.lips ?? (fem ? mixHex(s.skin, [0xb23a48, 0xc9574f, 0x9c3350, 0xb5604a, 0x8a3a3a][floor(N2(131) * 5)], [0.62, 0.45, 0.3, 0.55][floor(N2(132) * 4)]) : null), age: old, clown: s.clown, vit: s.vitiligo, braces: s.braces, mole: s.mole, scar: s.scar, spots: s.age > 72 && s.genes.freck > 0.4 }; fp.id = JSON.stringify(fp, (k, v) => typeof v === 'number' && v % 1 ? +v.toFixed(2) : v);
  let cE = '', cB = false, cM = 0, cT = false;
  const setFace = (expr, blink, mouth, tears) => { if (expr === cE && blink === cB && mouth === cM && tears === cT) return; cE = expr; cB = blink; cM = mouth; cT = tears; const id = `${expr}|${blink}|${mouth}|${tears}`; let f = held.get(id); if (!f) { f = acquireFace({ ...fp, tears }, expr, blink, mouth); held.set(id, f); } const had = !!faceMat.map; faceMat.map = f.tex; if (!had) faceMat.needsUpdate = true; };

  // props
  const props = new Map();
  const getProp = (id, slot) => {
    const key = id + slot; let p = props.get(key); if (p) return p;
    const [hold, make] = PROPS[id], b = new Build(); b.add(make(s)); const m = b.mesh(); m.visible = false; const k = D.k * (hold === 'mid' || hold === 'up' ? 1 : 1);
    m.scale.setScalar(lerp(k, 1, 0.25)); own.push(m);
    if (slot === 'FL' || slot === 'FR') { m.scale.setScalar(D.foot / 0.26); m.position.set(0, -D.ankleH, D.foot * 0.2); legs[slot[1]].an.add(m); }
    else if (slot === 'T') { spine.add(m); const z = D.depth / 2, y = D.shY, A = D.arm; if (id === 'tbook') { m.position.set(0, y - 0.44 * A + 0.02, 0.5 * A); m.rotation.x = 0.75; } else if (id === 'guitar' || id === 'guitarS') { const q = guitarAt(D, id === 'guitarS'); m.position.set(q.x, y + q.y, q.z); m.rotation.set(0, 0, q.a); } else if (id === 'baby') { m.position.set(0.02, y - 0.38 * A, z + 0.13 * D.k); m.rotation.set(0, 0, -0.32); } else if (id === 'bigcam') { m.position.set(D.sw * 0.98 + 0.03, y + 0.075, 0.08); } else if (id === 'pad') { m.position.set(0, y - 0.5 * A + 0.01, 0.54 * A); m.rotation.x = 0.35; } else if (id === 'knitting') { m.position.set(0, y - 0.43 * A, 0.52 * A); m.rotation.x = -0.15; } else if (id === 'paper') { m.position.set(-0.02, max(y - 0.52 * A, D.lr * 1.05 + 0.13) - 0.055, 0.68 * A); m.rotation.x = -0.16; } else if (hold === 'two') { m.position.set(0, y - 0.55 * A, z + 0.2 * D.k); } else m.position.set(0, y - 0.62 * A, z + 0.19 * D.k); }
    else if (hold === 'floor') root.add(m); else { arms[slot].grip.add(m); if (FOLLOW.has(id)) m.rotation.x = PI / 2; else m.userData.level = true; }
    if (id === 'paper' && slot === 'T') lay(m); m.userData.id = id; m.userData.floor = hold === 'floor'; m.userData.slot = slot; props.set(key, m); return m;
  };
  const lying = { depth: D.depth, half: D.sw * 1.3 + 0.03, foot: D.foot, chin: D.headH + D.neck * 0.5 };      // what a cover has to go over
  let extra = null, hidden = false; // blanket, swaddle or bassinet
  const showExtra = kind => {
    if (extra && extra.userData.kind !== kind) { extra.visible = false; extra = null; }
    if (!kind || extra) return; extra = own.find(m => m.userData.kind === kind);
    if (!extra) {
      const b = new Build(), col = s.accent ? mixHex(s.accent, 0xfff4e0, 0.25) : MUTED[floor(ph * MUTED.length)];
      if (kind === 'blanket') { extra = duvet({ w: D.sw * 2.5 + 0.12, top: max(-D.H * 0.32, lying.chin - D.H * 0.5), foot: D.H * 0.5 + 0.07, drop: 0, bodies: [{ x: 0, z: 0, H: D.H, ...lying }], look: { color: col, second: PAL.cream, kind: s.age < 13 ? 'dots' : 'plain' }, seed: s.seed }); root.add(extra); own.push(extra); extra.userData.kind = kind; extra.visible = true; return; }
      if (kind === 'swaddle') { // a small parcel: only the face looks out, whatever the arms are doing inside
        const y0 = D.H * 0.5 - lying.chin, w = D.sw * 2 + 0.05, d = D.depth * 1.45 + 0.03, hem = tint(col, 0.09), y1 = D.H * 0.45;
        b.loft([{ y: -y1, w: w * 0.5, d: d * 0.6 }, { y: -y1 * 0.72, w: w * 0.86, d: d * 0.95 }, { y: -y1 * 0.1, w: w * 1.04, d: d * 1.1 }, { y: y0 * 0.55, w: w * 1.02, d: d * 1.06 }, { y: y0, w: w * 0.78, d: d * 0.86 }], col);
        b.loft([{ y: y0 - 0.045, w: w * 0.9, d: d * 0.98 }, { y: y0 + 0.012, w: w * 0.82, d: d * 0.92 }], hem); b.loft([{ y: -y1 * 0.6, w: w * 0.3, d: 0.02 }, { y: y0 * 0.85, w: w * 0.12, d: 0.02 }], hem, { x: w * 0.16, z: d * 0.535, rz: 0.35 });
        extra = put(root, b); extra.rotation.x = -PI / 2; extra.position.y = d * 0.5 - 0.005; extra.userData.kind = kind; extra.visible = true; return;
      }
      b.add(PROPS.bassinet[1]());
      extra = put(root, b); extra.userData.kind = kind;
    }
    extra.visible = true;
  };

  const gears = new Map(), getGear = id => { let g = gears.get(id); if (!g) { const [parts, tick] = GEAR[id].make({ D, s, tip: v => { handPos('R'); const p = active.find(m => m.userData.id === 'rod'); v.set(0, 1.4, 1.5); if (p) { p.updateMatrix(); v.applyMatrix4(p.matrix); arms.R.grip.updateMatrix(); v.applyMatrix4(arms.R.grip.matrix); } v.applyMatrix4(hm); }, hand: side => handPos(side), part: b => { const m = b.mesh(); root.add(m); own.push(m); return m; } }); gears.set(id, g = { parts, tick, big: GEAR[id].big, id }); } return g; };

  const shown = newState(), from = newState(); let pose = 'idle', k = 1, expr = 'neutral', saying = null, active = [], floorGear = [], hold = null, yaw = 0, pitch = 0, twist = 0, manual = null, first = true, dead = false, T = 0, bigGear = true, mateYaw = 0, matePitch = 0, mate = false, glance = -1e9;
  const E = rig.S, gq = new THREE.Quaternion(), hm = new THREE.Matrix4(), hv = new THREE.Vector3();
  const handPos = side => { const a = arms[side]; hm.copy(body.matrix).multiply(spine.matrix).multiply(a.sh.matrix).multiply(a.el.matrix); return hv.set(0, -D.fo, 0).applyMatrix4(hm); };
  function findMate() { // the nearest person that can be seen without turning round
    mate = false; const list = root.parent?.children; if (!list) return; let best = 3.6;
    for (let i = 0; i < list.length; i++) { const o = list[i]; if (o === root || !o.userData.person) continue; const dx = o.position.x - root.position.x, dz = o.position.z - root.position.z, d = Math.hypot(dx, dz); if (d > best || d < 0.3) continue; let a = Math.atan2(dx, dz) - root.rotation.y; a -= 2 * PI * Math.round(a / (2 * PI)); if (abs(a) > 1.75) continue; best = d; mate = true; mateYaw = clamp(a, -1.05, 1.05); matePitch = clamp(Math.atan2(root.position.y + root.userData.eye - o.position.y - o.userData.eye, d), -0.42, 0.42); }
  }

  function wear() { // choose which props are visible for the current pose
    for (const p of props.values()) p.visible = false; for (const g of gears.values()) for (const m of g.parts) m.visible = false; active = []; floorGear = []; hold = null;
    const eff = s.age < 1.05 ? rig.infantPose(pose) : pose, rolling = rig.chair && s.age > 4 && !ON_SEAT.test(pose); let t = s.age < 1.05 ? null : TOOLS[eff]; if (t?.['@play']) t = PLAY[s.play] ?? PLAY.gamepad;
    if (t) for (const slot in t) {
      let id = t[slot]; if (id === 'box') id = s.carryProp && PROPS[s.carryProp] ? s.carryProp : 'box'; if (id === '@drink') id = PROPS[s.drink] ? s.drink : s.age < 12 ? 'juice' : 'mug'; if (id === '@umbrella') id = 'umbrella';
      if (slot === 'G') { if (!(GEAR[id].big && !bigGear) && !(rolling && GEAR[id].big && id !== 'scope')) floorGear.push(getGear(id)); }
      else if (slot === 'F') { if (!rolling) active.push(getProp(id, 'FL'), getProp(id, 'FR')); }
      else active.push(id === 'bags' ? getProp('bags', 'L') : getProp(id, slot));
    }
    if (rolling) floorGear.push(getGear('wheelchair'));
    const mine = s.cane && !rig.chair && !o.prop?.match(/umbrella|bouquet/) ? 'cane' : o.prop;
    if (HOLD.has(eff) && mine && PROPS[mine] && s.age > 1.2 && !(rolling && (pose === 'walk' || PROPS[mine][0] === 'low' || PROPS[mine][0] === 'floor') && !/umbrella/.test(mine))) { const h = PROPS[mine][0], two = h === 'two' || h === 'shoulder'; hold = h; active.push(getProp(mine, two ? 'T' : 'L')); }
    for (const p of active) p.visible = true; for (const g of floorGear) for (const m of g.parts) m.visible = true;
    rig.free = !hold; const small = s.age < 0.5 || rig.parcel && s.age < 1.05;
    showExtra(small && (eff === 'sleep' || rig.parcel && eff === 'lie') ? 'swaddle' : eff === 'sleep' && !rig.covered ? 'blanket' : eff === 'bassinet' ? 'bassinet' : null);
  }
  function applyHold() {
    const A = D.arm, W = D.sw, w = 0.012 * sin(T * 2.1);
    if (hold === 'low') { if (pose !== 'walk') rig.arm('L', 0.02, 0.2, 0.08); else { const v = E.v[C.Rh]; rig.arm('L', v * 0.25, 0.2, 0.1); } }
    else if (hold === 'mid') rig.hand('L', W * 0.95, -0.55 * A + w, 0.5 * A);
    else if (hold === 'up') rig.hand('L', W * 1.35, -0.34 * A + w, 0.52 * A);
    else if (hold === 'tray') rig.hand('L', W * 1.4, -0.2 * A + w * 0.5, 0.45 * A, 1, -1, -0.2);
    else if (hold === 'mic') { if (pose === 'talk') { const [y, z] = rig.face(-0.02, 0.09, 0); rig.hand('L', 0.05, y, z, 1, -0.8, 0); } else rig.hand('L', W * 0.9, -0.45 * A, 0.45 * A); }
    else if (hold === 'floor') { const sw = pose === 'walk' ? 0.12 * sin(T * 3) : 0; rig.hand('L', W * 1.5, -0.62 * A, (0.42 + sw) * A, 1, -0.6, -0.6); }
    else if (hold === 'shoulder') { rig.hand('L', W * 1.55, -0.02 * A, 0.42 * A, 1, -1, 0); if (pose !== 'wave') rig.hand('R', -W * 0.45, -0.02 * A, 0.5 * A, 1, -1, 0); }
    else if (hold === 'two') { const q = o.prop === 'crate' ? 0.19 * D.k : 0.035, y = -0.56 * A, z = D.depth / 2 + 0.2 * D.k; rig.hand('L', q, y, z, 1, -0.7, -0.4); if (pose !== 'wave') rig.hand('R', q, y, z, 1, -0.7, -0.4); }
  }

  const crib = { x: 0, y: 0, z: 0, ry: 0 };
  const lay = p => { if (!rig.desk) return; root.add(p); p.position.set(-0.02, rig.desk.y + 0.004, rig.desk.z + 0.05); p.rotation.set(0, 0.06, 0); };       // the paper lies on the table
  const actor = {
    /** Where a lying baby goes, in this character's local space: set its group.position to x, y, z and rotation.y to ry. Call it after update(); the object is reused. */
    cradle() { const n = nest(D, shown.mode === 'sit'); body.updateMatrix(); spine.updateMatrix(); hv.set(n.x, D.shY + n.y, n.z).applyMatrix4(spine.matrix).applyMatrix4(body.matrix); crib.x = hv.x; crib.y = hv.y; crib.z = hv.z; crib.ry = -PI / 2 + body.rotation.y + spine.rotation.y; return crib; },
    group: root, height: D.H, lying, head, spec: s,
    setPose(name, { gear = true } = {}) { if (!POSES.includes(name)) name = 'idle'; if (name === pose && gear === bigGear && !first) return; bigGear = gear; copyState(from, shown); pose = name; k = first ? 1 : 0; wear(); },
    setExpression(name) { expr = EXPRESSIONS.includes(name) ? name : 'neutral'; rig.mood = expr === 'sad' || expr === 'sick' ? -1 : expr === 'happy' || expr === 'love' ? 1 : 0; },
    /** The table in front of somebody seated: { y: its top, z: how far away the hands come down }, in this character's space; null: none. */
    setDesk(d) { rig.desk = d; const p = props.get('paperT'); if (p) lay(p); },
    /** Somebody else lays the cover (one duvet for the whole bed), so this one brings none and keeps the legs flat. */
    cover(on = true, holds = false) { rig.covered = on; rig.holds = holds; wear(); },
    /** Carried by somebody: a baby comes wrapped. */
    wrap(on = true) { rig.parcel = on; wear(); },
    /** Holds still and looks ahead, as for a photograph. */
    still(on = true) { rig.still = on; manual = on ? 0 : null; },
    say(on) { saying = !!on; rig.say = saying; },
    pensive(on = true) { rig.pensive = on; },      // seated: chin on hand, lost in thought
    lookAt(y) { manual = y == null ? null : clamp(y, -1.1, 1.1); },
    update(t, dt = 0.016) {
      if (dead) return; T = t; dt = clamp(dt, 0, 0.1);
      rig.eval(pose, t, ph); if (hold) applyHold();
      if (k < 1) { k = min(1, k + dt / 0.38); const q = smooth(k); for (let i = 0; i < C.N; i++) shown.v[i] = lerp(from.v[i], E.v[i], q); shown.L.slerpQuaternions(from.L, E.L, q); shown.R.slerpQuaternions(from.R, E.R, q); shown.mode = q < 0.5 ? from.mode : E.mode; if (from.mode === 'feet' && E.mode === 'feet') shown.v[C.y] = rig.ground(shown.v); }
      else copyState(shown, E);
      const v = shown.v;
      // where the eyes go: to somebody near, around the room, or back to the work
      const gt = t * rig.tempo / 3.1 + ph * 9, n = floor(gt); if (n !== glance) { glance = n; findMate(); }
      const r = noise(n, s.seed), social = mate && r < (saying === false ? 0.95 : SOCIAL[pose] ?? 0.12), amt = social ? (v[C.look] > 0.02 ? 1 : 0) : v[C.look];
      const aim = manual ?? (social ? mateYaw * amt : r > 0.62 ? 0 : (noise(n, s.seed + 5) - 0.5) * 1.1 * amt), tip = social ? matePitch * amt : (noise(n, s.seed + 6) - 0.55) * 0.16 * v[C.look], ease = min(1, dt * (3.4 + 3 * ph));
      yaw = first ? aim : yaw + (aim - yaw) * ease; pitch = first ? tip : pitch + (tip - pitch) * ease; const tw = social && SOCIAL[pose] >= 0.5 ? aim * 0.28 : 0; twist = first ? tw : twist + (tw - twist) * ease * 0.6;
      body.position.set(v[C.x], v[C.y] + v[C.hop], v[C.z]); body.rotation.set(v[C.rp], v[C.ry], v[C.rr]);
      spine.rotation.set(v[C.sp], v[C.sy] + twist, v[C.sr]); head.rotation.set(v[C.hp] + pitch, v[C.hy] + yaw - twist - v[C.sy] * 0.7, v[C.hr], 'YXZ'); root.userData.eye = shown.mode === 'lie' ? 0.3 : v[C.y] + (D.T + D.neck + D.headH * 0.5) * cos(v[C.sp] + v[C.rp]);
      const br = sin(t * 1.9 * rig.tempo + ph * 6) * (PUFF.has(pose) ? 1.8 : 1); torsoMesh.scale.set(1 + 0.004 * br, 1 + 0.003 * br, 1 + 0.014 * br);
      for (const q of SIDES) {
        const g = q === 'L' ? 1 : -1, a = arms[q], l = legs[q], h = v[C[q + 'h']], kn = v[C[q + 'k']], b = h - v[C.rp] - kn;
        a.sh.quaternion.copy(shown[q]); a.el.rotation.x = -v[C[q + 'e']];
        l.hip.rotation.set(-h, g * v[C[q + 't']], g * v[C[q + 'o']], 'XZY'); l.kn.rotation.x = kn;
        l.an.rotation.x = shown.mode === 'feet' ? b - rig.footPitch(b) : shown.mode === 'sit' ? clamp(b, -0.5, 0.5) : v[C[q + 'a']];
      }
      { const under = shown.mode === 'lie' && !rig.holds && (rig.covered || extra?.userData.kind === 'swaddle' || extra?.userData.kind === 'blanket'); if (under !== hidden) { hidden = under; for (const q of SIDES) { arms[q].sh.visible = !under; legs[q].hip.visible = !under; } } }      // what is under a cover is under it
      if (tucks.length) { const on = shown.mode === 'feet' || shown.mode === 'sit' || shown.mode === 'lie' && pose !== 'sleep'; if (on !== tucked) { tucked = on; for (const [full, part] of tucks) { full.visible = !on; if (part) part.visible = on; } } }
      if (skirt) { const sit = v[C.sit] > 0.5 || (shown.mode === 'free' && pose !== 'crawl'); skirt.visible = !sit; lap.visible = sit; const lie = shown.mode === 'lie'; const sh = o.skirt > 0.5 ? D.shin : 0, m = max(abs(D.thigh * sin(v[C.Lh]) + sh * sin(v[C.Lh] - v[C.Lk])), abs(D.thigh * sin(v[C.Rh]) + sh * sin(v[C.Rh] - v[C.Rk]))); const flow = skirt.morphTargetInfluences; flow[0] = lie ? (o.skirt > 0.3 ? -0.38 : -0.05) : max(min(0.9, m / (D.depth * 1.1)) * 0.75, hem ? min(2.4, (max(atHem(v[C.Lh], v[C.Lk]), atHem(v[C.Rh], v[C.Rk])) * 1.45 + D.lr * 1.75) / (D.depth * 0.5 * hemWide) - 1) : 0); if (lie && pose === 'sleep') skirt.visible = false; flow[1] = 0.5 * v[C.Lo]; lap.rotation.x = sit ? PI / 2 - (v[C.Lh] + v[C.Rh]) / 2 : 0; }
      if (active.length || floorGear.length) {
        body.updateMatrix(); spine.updateMatrix(); arms.L.sh.updateMatrix(); arms.L.el.updateMatrix(); arms.R.sh.updateMatrix(); arms.R.el.updateMatrix();
        for (const p of active) {
          const u = p.userData;
          if (u.floor) { const h = handPos(u.slot), base = lerp(D.k, 1, 0.25), top = TOPS[u.id] ?? 1, rx = v[C.tx], rz = v[C.tz]; p.rotation.set(rx, 0, rz); const len = max(0.05, h.y) / (cos(rx) * cos(rz)), dir = hv; p.scale.set(base, len / top, base); const up = F1.set(0, len, 0).applyEuler(p.rotation); p.position.set(dir.x - up.x, u.id === 'broom' ? 0.055 : 0, dir.z - up.z); }
          else if (u.level) { const a = arms[u.slot]; gq.copy(body.quaternion).multiply(spine.quaternion).multiply(a.sh.quaternion).multiply(a.el.quaternion).invert(); p.quaternion.copy(gq); if (v[C.ry]) p.quaternion.multiply(_q.setFromEuler(_e.set(0, v[C.ry], 0))); if (u.slot === 'R' && v[C.tilt]) p.quaternion.multiply(_q.setFromEuler(_e.set(v[C.tilt], 0, 0))); if (LAP_TILT[u.id]) p.quaternion.multiply(_q.setFromEuler(_e.set(LAP_TILT[u.id], 0, 0))); if (u.id === 'umbrella' || u.id === 'umbrellaB') p.quaternion.multiply(_q.setFromEuler(_e.set(0, 0, 0.12))); if (u.id === 'balloons') p.quaternion.multiply(_q.setFromEuler(_e.set(0.05 * sin(t), 0, 0.06 * sin(t * 1.3)))); }
        }
      }
      for (let i = 0; i < floorGear.length; i++) floorGear[i].tick?.(v, rig.T, pose);
      // face
      const talking = saying ?? (pose === 'talk' || pose === 'sing'), phase = pose === 'talk' && saying == null ? sin(t * 0.55 + ph * 40) > -0.2 : true, u = t * (pose === 'sing' ? 2.4 : 7.5) + ph * 20, mouth = talking && phase ? MOUTHS[floor(noise(floor(u), s.seed) * 7)] : 0;
      const asleep = pose === 'sleep'; if (specs) specs.visible = !asleep; const bt = t / (2.1 + ph * 1.3) + ph, bn = floor(bt), bf = bt - bn - noise(bn, s.seed + 21) * 0.6, bl = !asleep && noise(bn, s.seed + 22) < 0.85 && ((bf > 0 && bf < 0.05) || (noise(bn, s.seed + 23) < 0.2 && bf > 0.1 && bf < 0.14));
      let e2 = asleep ? 'asleep' : pose === 'cry' ? 'sad' : expr;
      if (e2 === 'neutral') { if (pose === 'sick') e2 = 'sick'; else if (pose === 'hug') e2 = 'love'; else if (pose === 'cheer' || pose === 'dance') e2 = 'happy'; else if (CONCENTRATE.has(pose) && mouth === 0) e2 = 'focus'; }
      if (!bl && mouth === 0 && !asleep) { const m = floor(t / 2.6 + ph * 5), q = noise(m, s.seed + 41); if (e2 === 'neutral' && q < (mate ? 0.4 : 0.22)) e2 = 'smile'; else if (e2 === 'happy' && q < 0.5) e2 = 'smile'; else if (e2 === 'sad' && q < 0.25 && pose !== 'cry') e2 = 'sleepy'; }
      setFace(e2, bl, asleep ? 0 : mouth, pose === 'cry'); first = false;
    },
    dispose() { if (dead) return; dead = true; root.removeFromParent(); for (const m of own) m.geometry.dispose(); face.geometry.dispose(); faceMat.map = null; faceMat.dispose(); for (const f of held.values()) releaseFace(f.key); held.clear(); },
  };
  actor.setPose('idle'); actor.update(ph * 5, 0); first = true;
  return actor;
}

// ─── pets ────────────────────────────────────────────────────────────────────

const PET_EXTRA = ['rabbit', 'parrot', 'fish', 'tortoise', 'hamster'];
const TAN = 0xc98a4b, INK = 0x3b3438, SNOW = 0xf3ece0;
// dogs: length, leg, width, tallness, head; ears drop | prick | long | button; tail plume | stub | curl | whip; muzzle length
const DOGS = {
  retriever: { c: [0xd9a35c, 0xe8d3ac, 0xc98a4b], ears: 'drop', tail: 'plume', ruff: 1 },
  labrador: { c: [INK, 0x6a4630, 0xe8d3ac], ears: 'drop', tail: 'whip', same: 1 },
  shepherd: { c: [0xb9854f], leg: 0.23, L: 0.5, ears: 'prick', tail: 'plume', saddle: INK, mask: INK, snout: 1.15 },
  husky: { c: [0x7f8790, 0x4a4650], leg: 0.21, ears: 'prick', tail: 'curl', white: 1, ruff: 1 },
  corgi: { c: [0xd98d50], L: 0.42, leg: 0.1, w: 0.2, tall: 0.19, ears: 'prick', tail: 'stub', white: 1, ruff: 1, bigEar: 1 },
  dachshund: { c: [0x7a4630, INK, 0xa5663a], L: 0.54, leg: 0.085, w: 0.145, tall: 0.15, hs: 0.175, ears: 'long', tail: 'whip', c2: TAN, snout: 1.35 },
  poodle: { c: [SNOW, 0x8a8078, 0xc9a07c], leg: 0.21, w: 0.16, tall: 0.18, hs: 0.18, ears: 'long', tail: 'pom', curls: 1, same: 1, snout: 1.1 },
  dalmatian: { c: [SNOW], leg: 0.23, ears: 'drop', tail: 'whip', spots: INK, earC: INK, same: 1 },
  pug: { c: [0xdcc199], L: 0.34, leg: 0.12, w: 0.19, tall: 0.18, hs: 0.2, ears: 'button', tail: 'curl', mask: INK, earC: INK, snout: 0.45, same: 1 },
  terrier: { c: [SNOW, 0xc9a07c], L: 0.36, leg: 0.14, w: 0.16, tall: 0.17, hs: 0.18, ears: 'button', tail: 'up', patch: TAN, beard: 1 },
  collie: { c: [INK, 0x8a5a3a], ears: 'button', tail: 'plume', white: 1, ruff: 1 },
  mutt: { c: [TAN, 0x8a5a3a, 0xa8a08c], ears: 'drop', oddEar: 1, tail: 'up', patch: 0x6a4630 },
};
const CATS = {
  tabby: { c: [0x9a8468, 0xa8a29a], stripe: 1 }, ginger: { c: [0xe09a4e], stripe: 1 }, tuxedo: { c: [INK], socks: 1 }, black: { c: [0x36323a], same: 1 },
  calico: { c: [SNOW], patch: 0xd98d50, patch2: INK, same: 1 }, siamese: { c: [0xeadbc3], point: 0x5b463c, same: 1 }, white: { c: [SNOW], same: 1 }, grey: { c: [0x7f8790], same: 1 }, persian: { c: [0xd9c4a5, 0xa8a29a, 0xe6b98a], ruff: 1, bushy: 1 },
};
// what a pet does with itself while nobody asks: [act, weight]; one act per spell of about nine seconds
const HABITS = { dog: [['look', 3], ['sit', 3], ['scratch', 1], ['sniff', 2], ['shake', 0.7], ['stretch', 0.8], ['lie', 2]], cat: [['look', 1.5], ['sit', 3], ['groom', 2.4], ['stretch', 1], ['scratch', 0.5], ['lie', 2.5]], rabbit: [['look', 2], ['sniff', 3], ['groom', 2], ['upright', 1.4], ['lie', 1.2]] };
const HABIT_SUM = Object.fromEntries(Object.entries(HABITS).map(([k, l]) => [k, l.reduce((a, x) => a + x[1], 0)]));
function habit(sp, T, seed) {
  if (noise(floor(T / 45), seed + 3) < (sp === 'cat' ? 0.42 : 0.24)) return 'curl';
  const list = HABITS[sp]; let q = noise(floor(T / 9), seed) * HABIT_SUM[sp]; for (let i = 0; i < list.length; i++) if ((q -= list[i][1]) < 0) return list[i][0]; return 'look';
}
export const PET_BREEDS = { dog: Object.keys(DOGS), cat: Object.keys(CATS) };
/** species: 'dog' | 'cat' | 'rabbit' | 'hamster' | 'parrot' | 'fish' | 'tortoise' | 'other', or the life-state number 1-3. opts: { age in years, breed }. */
export function makePet(species = 'dog', rng = makeRng(1, 1), { age = 4, breed } = {}) {
  const r = rng; let sp = { 1: 'dog', 2: 'cat', 3: 'other' }[species] ?? String(species); sp = { goldfish: 'fish', fish_bowl: 'fish', bird: 'parrot', turtle: 'tortoise', bunny: 'rabbit' }[sp] ?? sp;
  if (!['dog', 'cat', ...PET_EXTRA].includes(sp)) sp = p1(r, PET_EXTRA);
  const ph = r(), seed = floor(r() * 1e6), root = new THREE.Group(), own = []; root.userData.live = true; root.name = 'pet_' + sp;
  const J = (par, x, y, z, b) => { const j = new THREE.Group(); j.position.set(x, y, z); par.add(j); if (b) { const m = b.mesh(); j.add(m); own.push(m); } return j; };
  let lids = null; // eyes are their own small mesh so they can blink and close
  const eyes = (b, x, y, z, R = 0.02) => { lids = { x, y, z, R }; };
  const mountEyes = head => { const { x, y, z, R } = lids, b = new Build(); for (const s of [-1, 1]) { b.add(ball(R, 0x2a1d1c, s * x, 0, z, 0)); b.add(ball(R * 0.36, 0xffffff, s * x - R * 0.3, R * 0.45, z + R * 0.75, 0)); } lids = J(head, 0, y, 0, b); };
  let pose = 'idle', expr = 'neutral', saying = false, dead = false, h = 0.5, dozing = false; const st = { sit: 0, lie: 0, go: 0, curl: 0, scratch: 0, sniff: 0, shake: 0, stretch: 0, groom: 0, up: 0 }, ST = Object.keys(st);
  let animate, headJ;
  if (sp === 'dog' || sp === 'cat' || sp === 'rabbit') {
    const dog = sp === 'dog', cat = sp === 'cat', rab = !dog && !cat, kinds = dog ? DOGS : CATS, pick = p1(r, Object.keys(kinds)), B = rab ? { c: [0xd9c4a5, SNOW, 0x9a8478, 0x5b4a44], lop: r() < 0.4, patch: r() < 0.35 ? 0x8a6a50 : null } : kinds[breed] ?? kinds[pick];
    const c = p1(r, B.c), c2 = B.c2 ?? (B.same ? tint(c, 0.03) : B.white || B.socks ? SNOW : r() < 0.6 ? PAL.cream : dk(c, 0.1)), collar = p1(r, ACCENTS), young = age < 1 ? 0.6 + 0.4 * age : 1, earC = B.earC ?? B.point ?? dk(c, dog && !B.same ? 0.1 : 0.03), legC = B.point ?? (B.socks || B.white ? SNOW : B.c2 ?? c);
    root.name += '_' + (rab ? B.lop ? 'lop' : 'rabbit' : breed ?? pick);
    const L = B.L ?? (dog ? 0.46 : cat ? 0.36 : 0.24), leg = B.leg ?? (dog ? 0.2 : cat ? 0.16 : 0.07), w = B.w ?? (dog ? 0.2 : cat ? 0.15 : 0.18), tall = B.tall ?? (dog ? 0.21 : cat ? 0.16 : 0.19), hs = B.hs ?? (dog ? 0.21 : cat ? 0.2 : 0.17); h = (leg + tall + hs) * young;
    const wide = B.ruff && cat ? 1.18 : 1, FL = { rx: PI / 2 }, side = (y, z, q, col) => { for (const x of [-1, 1]) bb.box(w * 0.05, q, q * 1.1, col, x * w * 0.515 * wide, tall * y, L * z); };
    const bb = new Build().loft([{ y: -L / 2, w: w * 0.86, d: tall * 0.86, z: 0 }, { y: -L * 0.2, w: w * wide, d: tall * (rab ? 1.2 : 0.98) }, { y: L * 0.28, w: w * 1.06 * wide, d: tall * 1.08 }, { y: L / 2, w: w * 0.72, d: tall * 0.7 }], c, FL);
    bb.loft([{ y: L * 0.12, w: w * 0.62, d: tall * 0.5, z: tall * 0.32 }, { y: L * 0.51, w: w * 0.55, d: tall * 0.55, z: tall * 0.12 }], c2, FL);
    if (B.stripe) for (const y of [-0.3, -0.1, 0.1, 0.3]) bb.loft([{ y: y * L - 0.014, w: w * 1.09, d: tall * 0.62, z: -tall * 0.26 }, { y: y * L + 0.014, w: w * 1.09, d: tall * 0.62, z: -tall * 0.26 }], dk(c, 0.12), FL);
    if (B.saddle) bb.loft([{ y: -L * 0.44, w: w * 0.8, d: tall * 0.5, z: -tall * 0.24 }, { y: -L * 0.1, w: w * 1.08, d: tall * 0.62, z: -tall * 0.24 }, { y: L * 0.34, w: w * 0.98, d: tall * 0.5, z: -tall * 0.32 }], B.saddle, FL);
    if (B.spots) { for (const [y, z, q] of [[-0.1, -0.34, 0.04], [0.14, -0.14, 0.03], [-0.26, 0.02, 0.034], [0.1, 0.2, 0.042], [-0.2, 0.32, 0.028]]) side(y, z, q, B.spots); for (const [x, z, q] of [[0.1, -0.25, 0.04], [-0.2, 0, 0.034], [0.16, 0.22, 0.03]]) bb.box(q, 0.012, q * 1.1, B.spots, x * w, tall * 0.5, z * L); }
    if (B.patch) { bb.loft([{ y: -L * 0.36, w: w * 0.98, d: tall * 0.6, z: -tall * 0.24 }, { y: -L * 0.06, w: w * 1.07, d: tall * 0.66, z: -tall * 0.24 }], B.patch, FL); bb.loft([{ y: L * 0.1, w: w * 0.6, d: tall * 0.4, z: -tall * 0.38, x: w * 0.27 }, { y: L * 0.32, w: w * 0.6, d: tall * 0.4, z: -tall * 0.38, x: w * 0.27 }], B.patch2 ?? B.patch, FL); }
    if (B.curls) for (const [x, y, z] of [[-1, 0.2, 0.3], [1, 0.2, 0.3], [0, 0.42, 0.3], [-0.8, 0.1, 0.05], [0.8, 0.1, 0.05], [0, 0.46, 0]]) bb.add(ball(w * 0.42, c, x * w * 0.32, y * tall, z * L, 0));
    const body = J(root, 0, leg + tall / 2, 0, bb); root.scale.setScalar(young);
    const hb = new Build(), H = hs, hc = c, old = age > 9 ? mixHex(c, 0xd8d2c8, 0.7) : null; hb.loft([{ y: -H * 0.42, w: H * 0.8, d: H * 0.72 }, { y: -H * 0.1, w: H * 1.12, d: H * 0.92 }, { y: H * 0.26, w: H * 1.04, d: H * 0.88 }, { y: H * 0.48, w: H * 0.66, d: H * 0.6 }], hc);
    if (dog) {
      const q = B.snout ?? 1, mz = B.mask ?? old ?? c2, D2 = H * 0.36 * q;
      hb.loft([{ y: 0, w: H * 0.6, d: D2 }, { y: H * 0.34, w: H * 0.48, d: D2 * 0.84 }], mz, { y: -H * 0.38, z: H * (0.4 + 0.15 * q) }); hb.box(H * 0.24, H * 0.15, H * 0.12, 0x2a2224, 0, -H * 0.12, H * (0.4 + 0.3 * q));
      if (B.white) hb.loft([{ y: -H * 0.1, w: H * 0.36, d: H * 0.05, z: H * 0.45 }, { y: H * 0.27, w: H * 0.14, d: H * 0.05, z: H * 0.435 }], SNOW);
      if (B.patch) hb.box(H * 0.42, H * 0.4, H * 0.04, B.patch, H * 0.27, -H * 0.08, H * 0.42);
      if (B.beard) hb.loft([{ y: -H * 0.6, w: H * 0.3, d: H * 0.2 }, { y: -H * 0.3, w: H * 0.56, d: H * 0.34 }], tint(c, 0.03), { z: H * 0.52 });
      if (B.curls) for (const [x, y, z] of [[0, 0.56, 0.05], [-0.28, 0.46, 0], [0.28, 0.46, 0], [0, 0.42, -0.3]]) hb.add(ball(H * 0.3, c, x * H, y * H, z * H, 0));
      for (const x of [-1, 1]) { const k = B.oddEar && x > 0 ? 'prick' : B.ears, e = B.bigEar ? 1.35 : 1;
        if (k === 'prick') { hb.add(cone(H * 0.2 * e, H * 0.46 * e, earC, 0, 0, 0, 4), { x: x * H * 0.35, y: H * 0.34, z: -H * 0.04, rz: -x * 0.14 }); hb.add(cone(H * 0.11 * e, H * 0.3 * e, 0xdba79c, 0, 0, 0, 4), { x: x * H * 0.35, y: H * 0.36, z: H * 0.06 * e, rz: -x * 0.14 }); }
        else if (k === 'button') hb.loft([{ y: -H * 0.16, w: H * 0.12, d: H * 0.12, z: H * 0.14 }, { y: H * 0.1, w: H * 0.32, d: H * 0.2, z: H * 0.02 }], earC, { x: x * H * 0.42, y: H * 0.4, rz: x * 0.3 });
        else { const l = k === 'long' ? 0.82 : 0.5; hb.loft([{ y: -H * l, w: H * 0.15, d: H * 0.34 }, { y: -H * l * 0.7, w: H * 0.16, d: H * 0.42 }, { y: H * 0.1, w: H * 0.12, d: H * 0.3 }], earC, { x: x * H * 0.6, y: H * 0.3, z: -H * 0.05, rz: x * 0.2 }); if (B.curls) hb.add(ball(H * 0.24, c, x * H * 0.66, -H * 0.34, -H * 0.05, 0)); } }
      eyes(hb, H * 0.27, H * 0.1, H * 0.45, H * 0.105);
    }
    if (cat) {
      const mask = B.point;
      hb.loft([{ y: 0, w: H * 0.46, d: H * 0.14 }, { y: H * 0.2, w: H * 0.36, d: H * 0.12 }], mask ?? old ?? (B.socks ? SNOW : c2), { y: -H * 0.32, z: H * 0.46 }); hb.box(H * 0.12, H * 0.08, H * 0.06, 0xd9808a, 0, -H * 0.16, H * 0.53);
      if (B.stripe) for (const x of [-0.17, 0, 0.17]) hb.box(H * 0.07, H * 0.17, H * 0.05, dk(c, 0.12), x * H, H * 0.27, H * 0.36);
      if (B.patch) { hb.loft([{ y: H * 0.0, w: H * 0.52, d: H * 0.92 }, { y: H * 0.27, w: H * 0.5, d: H * 0.92 }, { y: H * 0.5, w: H * 0.3, d: H * 0.6 }], B.patch, { x: H * 0.29 }); }
      if (B.ruff) for (const x of [-1, 1]) hb.loft([{ y: -H * 0.5, w: H * 0.12, d: H * 0.3 }, { y: -H * 0.12, w: H * 0.2, d: H * 0.44 }, { y: H * 0.12, w: H * 0.06, d: H * 0.24 }], tint(c, 0.03), { x: x * H * 0.58 });
      for (const x of [-1, 1]) { const ec = B.point ?? (B.patch ? x > 0 ? B.patch : B.patch2 : c); hb.add(cone(H * 0.2, H * 0.36, ec, 0, 0, 0, 4), { x: x * H * 0.34, y: H * 0.36, rz: -x * 0.16 }); hb.add(cone(H * 0.11, H * 0.24, 0xe0a5a0, 0, 0, 0, 4), { x: x * H * 0.34, y: H * 0.38, z: H * 0.09, rz: -x * 0.16 }); for (const q of [0, 1]) hb.add(beam([x * H * 0.2, -H * (0.2 + q * 0.06), H * 0.5], [x * H * 0.72, -H * (0.12 + q * 0.18), H * 0.44], 0.006, c === SNOW ? 0xb5aca0 : PAL.cream)); }
      eyes(hb, H * 0.27, H * 0.08, H * 0.43, H * 0.12);
    }
    if (rab) {
      hb.box(H * 0.12, H * 0.09, H * 0.08, 0xd9808a, 0, -H * 0.12, H * 0.44); hb.add(ball(H * 0.17, c2, 0, -H * 0.26, H * 0.4, 0));
      for (const x of [-1, 1]) { const E = B.lop ? { x: x * H * 0.5, y: H * 0.42, z: -H * 0.02, rz: x * (PI + 0.22) } : { x: x * H * 0.22, y: H * 0.4, z: -H * 0.05, rz: -x * 0.2 }, l = B.lop ? 0.85 : 1; hb.loft([{ y: 0, w: H * 0.2, d: H * 0.13 }, { y: H * 0.55 * l, w: H * 0.28, d: H * 0.13 }, { y: H * 0.95 * l, w: H * 0.12, d: H * 0.09 }], B.patch ?? c, E); if (!B.lop) hb.loft([{ y: H * 0.1, w: H * 0.1, d: H * 0.05 }, { y: H * 0.8, w: H * 0.12, d: H * 0.05 }], 0xe5b0a8, { ...E, z: H * 0.015 }); }
      eyes(hb, H * 0.36, H * 0.08, H * 0.36, H * 0.12);
    }
    const neck = new Build(); if (!rab) neck.loft([{ y: -0.05, w: w * 0.66, d: w * 0.66 }, { y: hs * 0.4, w: w * 0.56, d: w * 0.56 }], c); if (B.ruff) neck.loft([{ y: -hs * 0.42, w: w * 0.8, d: w * 0.74, z: w * 0.16 }, { y: -hs * 0.08, w: w * 1.12, d: w * 1.0, z: w * 0.08 }, { y: hs * 0.2, w: w * 0.8, d: w * 0.8 }], B.white ? SNOW : c2); if (!rab) { neck.loft([{ y: hs * 0.13, w: w * 0.74, d: w * 0.74 }, { y: hs * 0.27, w: w * 0.72, d: w * 0.72 }], collar); neck.box(0.035, 0.04, 0.012, PAL.mustard, 0, hs * 0.02, w * (B.ruff ? 0.52 : 0.38)); }
    const nk = J(body, 0, tall * 0.3, L * 0.42, neck), hd = J(nk, 0, hs * (rab ? 0.42 : 0.72), hs * 0.12, hb); headJ = hd; nk.rotation.order = 'YXZ';
    const legsJ = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => { const lw = w * 0.3, b = new Build().loft([{ y: -leg, w: lw * 1.12, d: lw * 1.4, z: lw * 0.14 }, { y: -leg * 0.78, w: lw * 1.05, d: lw * 1.2, z: lw * 0.06 }, { y: -leg * 0.7, w: lw * 0.92, d: lw * 0.95 }], legC).loft([{ y: -leg * 0.7, w: lw * 0.92, d: lw * 0.95 }, { y: tall * 0.25, w: lw * 1.15, d: lw * 1.3 }], B.point ? mixHex(c, B.point, 0.5) : c); if (B.curls) b.add(ball(lw * 0.85, c, 0, -leg * 0.62, 0, 0)); return J(body, x * w * 0.33, -tall / 2, z * L * 0.36, b); });
    const tb = new Build(), tk = B.tail, tc = B.point ?? (B.saddle ? B.saddle : dog ? c : dk(c, 0.03)), curly = tk === 'curl', stub = rab || tk === 'stub';
    if (rab) tb.add(ball(0.05, PAL.white, 0, 0.02, -0.02, 0)); else if (tk === 'stub') tb.add(ball(w * 0.24, B.white ? SNOW : c, 0, 0.01, 0, 0));
    else if (curly) { const q = w * 0.24; for (const [a, e] of [[[0, 0, 0], [0, q * 2, -q * 0.7]], [[0, q * 2, -q * 0.7], [0, q * 3.1, q * 0.6]], [[0, q * 3.1, q * 0.6], [0, q * 2.3, q * 1.7]]]) tb.add(beam(a, e, w * (B.ruff ? 0.36 : 0.24), c)); }
    else { const f = tk === 'plume' || B.bushy ? 1.9 : 1, l = tk === 'up' ? 0.7 : 1; tb.loft([{ y: 0, w: w * 0.24, d: w * 0.24 }, { y: (dog ? 0.13 : 0.2) * l, w: w * 0.28 * f, d: w * 0.28 * f, z: dog ? 0.0 : 0.03 }, { y: (dog ? 0.25 : 0.36) * l, w: w * 0.12, d: w * 0.12, z: dog ? 0.04 : -0.02 }], tc); if (tk === 'pom') tb.add(ball(w * 0.32, c, 0, 0.25, 0.04, 0)); if (B.white) tb.loft([{ y: 0.19, w: w * 0.36, d: w * 0.36, z: 0.02 }, { y: 0.26, w: w * 0.12, d: w * 0.12, z: 0.04 }], SNOW); }
    const tail = J(body, 0, tall * (curly ? 0.36 : 0.25), -L * 0.46, tb); tail.rotation.order = 'YXZ';
    const tMax = min(0.72, Math.asin(clamp((1.5 * leg - 0.05) / (0.72 * L), 0.22, 0.7))), bow = Math.asin(min(0.42, leg * 0.62 / (0.72 * L))), turn = noise(seed, 8) < 0.5 ? 1 : -1; let ky = 0;
    animate = (t, dt) => {
      const T = t + ph * 9, { sit, lie, go, curl, scratch, sniff, shake, stretch, groom, up } = st, rs = sin(T * (pose === 'run' ? 15 : rab ? 9 : 10)), s = rs * 0.5 * go, tilt = -tMax * sit - 0.5 * up * sit + bow * stretch; // tilt < 0: haunches down, chest up
      const seat = 0.05 + sin(max(0, -tilt)) * L * 0.36 + tall / 2 * cos(tilt), hopY = rab ? abs(sin(T * 4.5)) * 0.09 * go : abs(rs) * 0.012 * go, bodyY = lerp(lerp(leg + tall / 2 + hopY - sin(bow) * L * 0.36 * stretch, seat, sit), tall * 0.48, lie);
      body.position.y = bodyY; body.rotation.set(lerp(tilt, 0, lie), 0, shake * 0.2 * sin(T * 32)); body.scale.y = 1 + 0.015 * sin(T * 2.2) + 0.03 * lie * sin(T * 1.4);
      const chest = sin(-tilt) * L * 0.36;
      for (let i = 0; i < 4; i++) {
        const l = legsJ[i], f = i < 2, sg = i === 0 || i === 3 ? 1 : -1; let a = f ? lerp(-tilt, -1.15 - tilt, stretch) : -tilt - 1.5 * sit, z = 0;
        if (i === 0 && groom + up > 0) a = lerp(a, -tilt - 1.9 + 0.35 * sin(T * 8) * groom, max(groom, up * 0.8)); if (i === 1 && up > 0) a = lerp(a, -tilt - 1.5, up); if (i === 2 && scratch > 0) { a = lerp(a, -tilt - 2.35 + 0.3 * sin(T * 34), scratch); z = 0.45 * scratch; }
        l.rotation.set(lerp(a + s * sg, f ? -1.45 : 1.35, lie), 0, z); const reach = f ? (bodyY - tall / 2 * cos(tilt) + chest) / leg : 1; l.scale.y = lerp(f && sit > 0.01 && !(i === 0 && groom > 0.3) && up < 0.3 ? clamp(reach, 0.6, 1.6) : 1, rab ? 0.7 : 0.85, lie);
      }
      const want = (noise(floor(T / 2.8), seed + 1) - 0.5) * 1.1 * (1 - lie) * (1 - max(groom, scratch, sniff * 0.6)); ky += (want - ky) * min(1, dt * 4);
      nk.rotation.set(lerp(-tilt * 0.75 + (rab ? 0 : 0.12) + sniff * (rab ? 0.5 : 1.35) + groom * 0.35 - stretch * 0.3, 0.9, lie), curl * turn * 1.55, 0);
      hd.rotation.set(lerp(-0.1 - tilt * 0.2 + 0.04 * sin(T * 1.8) - sniff * (0.35 + 0.08 * sin(T * 11)) + groom * (0.25 + 0.16 * sin(T * 8)), curl > 0.5 ? -0.55 : -0.72, lie), ky + 0.3 * sniff * sin(T * 1.1) + curl * turn * 0.7, (dog && expr === 'happy' ? 0.2 * sin(T * 1.3) : 0.06 * sin(T * 0.7)) - scratch * 0.42 + groom * -0.2 + shake * 0.35 * sin(T * 32 + 1)); if (saying) hd.rotation.x -= 0.18 * abs(sin(T * 9));
      if (stub) tail.rotation.set(0, 0, dog ? sin(T * 13) * 0.3 * (1 - lie) : 0);
      else if (curly) tail.rotation.set(0, 0, sin(T * 7) * 0.25 * (1 - lie));
      else if (dog) tail.rotation.set(lerp(tk === 'up' ? -0.2 : -0.6, -1.7, max(lie, sit * 0.6)), -curl * turn * 1.7, sin(T * (expr === 'happy' || go ? 14 : 7)) * 0.5 * (1 - max(lie, sniff * 0.5)));
      else tail.rotation.set(lerp(-0.55 + 0.12 * sin(T * 1.1), -1.6, max(lie, sit * 0.75)), -curl * turn * 1.8, (0.3 * sin(T * 1.3)) * (1 - curl) + lie * (1 - curl));
    };
  } else if (sp === 'parrot') {
    h = 1.32; const [c, wing, tl, belly, crest, bill] = p1(r, [[0x4fa35c, 0x3f8a4c, 0xd8452f, 0x8cc07a, 0xeaa62b, 0xf3d58a], [0x3f7fc4, 0x3568a8, 0x3568a8, 0xeaa62b, 0x4fa35c, 0x3a3436], [0xd8452f, 0x3f7fc4, 0xd8452f, 0xe0604a, 0xd8452f, 0xf3d58a], [0x8f9aa2, 0x7b868e, 0xc0392f, 0xaab3ba, 0x8f9aa2, 0x3a3436], [SNOW, 0xe6ddcc, SNOW, 0xfaf5ea, 0xf0c84a, 0x5b5f68], [0xf0d36a, 0xa8a29a, 0xa8a29a, 0xf5e29a, 0xf0d36a, 0xd9b0a0]]), pb = new Build().add(group(cyl(0.16, 0.18, 0.03, PAL.walnut, 0, 0, 0, 8), cyl(0.018, 0.022, 1.0, PAL.walnut, 0, 0.02, 0, 6), beam([-0.2, 1.02, 0], [0.2, 1.02, 0], 0.032, PAL.oak), cyl(0.035, 0.028, 0.05, PAL.steel, 0.18, 1.04, 0, 6))); J(root, 0, 0, 0, pb);
    const b = new Build().loft([{ y: 0, w: 0.09, d: 0.1 }, { y: 0.07, w: 0.145, d: 0.15, z: 0.01 }, { y: 0.17, w: 0.13, d: 0.13, z: 0.0 }], c).loft([{ y: -0.26, w: 0.04, d: 0.02, z: -0.09 }, { y: 0.04, w: 0.08, d: 0.04, z: -0.05 }], tl); b.loft([{ y: 0.03, w: 0.08, d: 0.03, z: 0.07 }, { y: 0.14, w: 0.07, d: 0.03, z: 0.062 }], belly); const bd = J(root, -0.03, 1.035, 0, b);
    const wg = [-1, 1].map(s => J(bd, s * 0.068, 0.16, -0.01, new Build().loft([{ y: -0.18, w: 0.02, d: 0.05, z: -0.04 }, { y: -0.06, w: 0.035, d: 0.11 }, { y: 0, w: 0.03, d: 0.08 }], wing))); const hb = new Build().loft([{ y: -0.02, w: 0.1, d: 0.1 }, { y: 0.06, w: 0.13, d: 0.13 }, { y: 0.12, w: 0.09, d: 0.09 }], c); hb.loft([{ y: -0.045, w: 0.02, d: 0.025, z: 0.03 }, { y: 0.02, w: 0.05, d: 0.06, z: 0.0 }, { y: 0.055, w: 0.04, d: 0.03, z: -0.01 }], bill, { y: 0.02, z: 0.08 }); for (const s of [-1, 1]) hb.add(ball(0.03, PAL.white, s * 0.05, 0.065, 0.045, 0)); eyes(hb, 0.06, 0.066, 0.056, 0.016); hb.loft([{ y: 0, w: 0.03, d: 0.05 }, { y: 0.07, w: 0.012, d: 0.02, z: -0.04 }], crest, { y: 0.11 }); headJ = J(bd, 0, 0.19, 0.01, hb);
    animate = (t) => { const T = t + ph * 9, n = floor(T / 1.4), sl = st.lie; headJ.rotation.set(sl * 0.5 + (saying ? 0.2 * sin(T * 12) : 0), (noise(n, seed) - 0.5) * 1.6 * (1 - sl), (noise(n, seed + 9) - 0.5) * 0.7 * (1 - sl)); const preen = noise(floor(T / 7), seed + 2) < 0.25 && !sl ? 1 : 0, dance = noise(floor(T / 7), seed + 2) > 0.86 || pose === 'dance' ? 1 : 0; if (preen) headJ.rotation.set(0.5 + 0.12 * sin(T * 13), 1.9, 0.2); bd.position.y = 1.035 - 0.0 + 0.012 * dance * abs(sin(T * 5)); bd.position.x = -0.03 + 0.05 * dance * sin(T * 2.5); bd.rotation.x = 0.05 * sin(T * 2.2) + 0.12 + 0.18 * dance * sin(T * 5); const f = st.go || expr === 'happy' ? abs(sin(T * 11)) * 1.0 : max(0, sin(T * 0.6) - 0.93) * 9 * abs(sin(T * 14)); wg[0].rotation.z = -f; wg[1].rotation.z = f; };
  } else if (sp === 'fish') {
    h = 1.02; J(root, 0, 0, 0, new Build().add(group(cyl(0.19, 0.22, 0.04, PAL.walnut, 0, 0, 0, 8), cyl(0.04, 0.05, 0.6, PAL.walnut, 0, 0.04, 0, 6), cyl(0.2, 0.17, 0.04, PAL.oak, 0, 0.64, 0, 9), cyl(0.12, 0.11, 0.035, 0xe0b48c, 0, 0.7, 0, 8), cone(0.03, 0.12, PAL.leaf, -0.06, 0.72, -0.03, 5), box(0.05, 0.06, 0.05, PAL.clay, 0.06, 0.72, -0.05))));
    const fc = p1(r, [0xef7a3a, 0xeaa62b, 0xe2553d, 0x4a4650, SNOW, 0x5f7fc4]), fan = r() < 0.4 ? 1.7 : 1, fb = new Build().loft([{ y: -0.05, w: 0.02, d: 0.05 }, { y: 0.0, w: 0.05, d: 0.075 }, { y: 0.045, w: 0.03, d: 0.045 }], fc, { rx: PI / 2 }).loft([{ y: -0.045 - 0.055 * fan, w: 0.008, d: 0.09 * fan }, { y: -0.045, w: 0.012, d: 0.03 }], tint(fc, 0.1), { rx: PI / 2 }).loft([{ y: 0.03, w: 0.008, d: 0.05 }, { y: 0.06, w: 0.006, d: 0.025, z: -0.015 }], tint(fc, 0.1)); if (fc === SNOW) fb.loft([{ y: -0.012, w: 0.053, d: 0.05, z: -0.02 }, { y: 0.022, w: 0.048, d: 0.05, z: -0.02 }], 0xe2553d, { rx: PI / 2 }); eyes(fb, 0.024, 0.01, 0.025, 0.011); headJ = J(root, 0, 0.83, 0, fb); headJ.scale.setScalar(1.35);
    for (const [m, p] of [[ball(0.17, 0xa9dcea, 0, 0.83, 0, 2, { opacity: 0.28 }), 2], [cyl(0.12, 0.12, 0.012, 0x8fd0e0, 0, 0.93, 0, 10, { opacity: 0.45 }), 3], [cyl(0.1, 0.12, 0.03, 0xd7eef2, 0, 0.965, 0, 10, { opacity: 0.5 }), 3]]) { m.renderOrder = p; root.add(m); }
    animate = t => { const a = (t + ph * 9) * (st.lie ? 0.15 : 0.8); headJ.position.set(cos(a) * 0.075, 0.82 + 0.025 * sin(a * 2.3), sin(a) * 0.075); headJ.rotation.y = -a + 0.25 * sin(t * 9); };
  } else if (sp === 'hamster') {
    h = 1.12; const c = p1(r, [0xd9a35c, 0xe8d3ac, 0x9a8478, 0xc98a4b]), wire = 0xd9d4c8, stand = new Build().add(group(box(0.62, 0.04, 0.4, PAL.oak, 0, 0.62, 0), box(0.05, 0.62, 0.05, PAL.walnut, -0.27, 0, -0.15), box(0.05, 0.62, 0.05, PAL.walnut, 0.27, 0, -0.15), box(0.05, 0.62, 0.05, PAL.walnut, -0.27, 0, 0.15), box(0.05, 0.62, 0.05, PAL.walnut, 0.27, 0, 0.15), box(0.56, 0.07, 0.35, 0x5f8f8f, 0, 0.66, 0), box(0.53, 0.015, 0.32, 0xe0c48f, 0, 0.72, 0), box(0.12, 0.09, 0.12, PAL.clay, -0.2, 0.73, -0.08), prism(0.15, 0.06, 0.14, 0xb0564a, -0.2, 0.82, -0.08)));
    for (let i = 0; i < 9; i++) for (const z of [-0.165, 0.165]) { const x = -0.265 + i * 0.06625; stand.add(beam([x, 0.73, z], [x, 1.08, z], 0.005, wire)); }
    for (let i = 1; i < 5; i++) for (const x of [-0.265, 0.265]) { const z = -0.165 + i * 0.066; stand.add(beam([x, 0.73, z], [x, 1.08, z], 0.005, wire)); }
    for (const z of [-0.165, 0.165]) stand.add(beam([-0.27, 1.08, z], [0.27, 1.08, z], 0.012, wire)); for (const x of [-0.265, 0.265]) stand.add(beam([x, 1.08, -0.165], [x, 1.08, 0.165], 0.012, wire)); stand.add(beam([-0.05, 1.12, 0], [0.05, 1.12, 0], 0.014, 0x5f8f8f)); for (const x of [-0.05, 0.05]) stand.add(beam([x, 1.08, 0], [x, 1.12, 0], 0.01, 0x5f8f8f)); stand.add(beam([-0.265, 1.08, 0], [0.265, 1.08, 0], 0.008, wire)); J(root, 0, 0, 0, stand);
    const R0 = 0.125, wb = new Build(), at2 = i => [cos(i * PI / 5) * R0, sin(i * PI / 5) * R0]; for (let i = 0; i < 10; i++) { const [x, y] = at2(i), [X, Y] = at2(i + 1); for (const z of [-0.05, 0.05]) wb.add(beam([x, y, z], [X, Y, z], 0.009, 0xe2a53d)); wb.add(beam([x, y, -0.05], [x, y, 0.05], 0.007, 0xe2a53d)); if (i % 5 === 0) wb.add(beam([0, 0, -0.055], [x, y, -0.055], 0.008, 0xe2a53d)); } const wheel = J(root, 0.12, 0.87, -0.02, wb);
    const hb = new Build().loft([{ y: -0.055, w: 0.05, d: 0.05 }, { y: -0.02, w: 0.085, d: 0.08 }, { y: 0.025, w: 0.078, d: 0.074 }, { y: 0.06, w: 0.04, d: 0.042, z: 0.004 }], c, { rx: PI / 2 }).loft([{ y: -0.01, w: 0.05, d: 0.03, z: 0.028 }, { y: 0.052, w: 0.045, d: 0.03, z: 0.012 }], PAL.cream, { rx: PI / 2 }); for (const x of [-1, 1]) { hb.add(ball(0.014, 0xe0a5a0, x * 0.026, 0.042, 0.018, 0)); hb.box(0.016, 0.014, 0.022, 0xe0a5a0, x * 0.024, -0.047, 0.02); } hb.box(0.01, 0.008, 0.008, 0xd9808a, 0, 0.0, 0.06); eyes(hb, 0.023, 0.016, 0.044, 0.008); headJ = J(root, 0, 0, 0, hb);
    let spun = 0, hx = -0.08; animate = (t, dt) => { const T = t + ph * 9, q = noise(floor(T / 8), seed), run = st.lie < 0.5 && (st.go > 0.5 || q < 0.4), nap = st.lie > 0.5 || q > 0.8, nib = !run && !nap; dozing = nap; if (run) spun += min(dt, 0.1) * 9; wheel.rotation.z = -spun; const X = run ? 0.12 : nap ? -0.12 : -0.04; hx += clamp(X - hx, -dt * 0.35, dt * 0.35); const on = clamp((hx - 0.0) / 0.12), arrived = abs(X - hx) < 0.01; headJ.position.set(hx, 0.775 + 0.018 * on + (run && arrived ? 0.006 * abs(sin(T * 22)) : 0), lerp(0.06, -0.02, on)); headJ.rotation.set(nib && arrived ? -0.55 + 0.06 * sin(T * 17) : nap ? 0.15 : 0, lerp(nap ? 0.9 : 0.35 * sin(floor(T / 3) * 2.1), PI / 2, max(on, arrived ? 0 : 1)), 0); headJ.scale.set(1, 1 + 0.04 * sin(T * (nap ? 2.4 : 7)), 1); };
  } else {
    h = 0.27; const c = 0x6f8b57, sh = p1(r, [0x8a6b3f, 0x7a5a3c, 0x6b7348]), b = new Build().loft([{ y: 0, w: 0.3, d: 0.36, c: 0.32 }, { y: 0.05, w: 0.33, d: 0.4, c: 0.32 }, { y: 0.14, w: 0.26, d: 0.31, c: 0.32 }, { y: 0.2, w: 0.12, d: 0.15, c: 0.32 }], sh); b.loft([{ y: -0.015, w: 0.31, d: 0.38, c: 0.32 }, { y: 0.02, w: 0.35, d: 0.42, c: 0.32 }], 0xd9c08a); for (const [x, z] of [[0, 0.1], [0.08, -0.03], [-0.08, -0.03], [0, -0.13]]) b.add(cyl(0.02, 0.045, 0.02, tint(sh, 0.1), x, 0.0, z, 6), { y: 0.145 - abs(z) * 0.18 }); const bd = J(root, 0, 0.06, 0, b);
    const hb = new Build().loft([{ y: -0.12, w: 0.06, d: 0.06, z: -0.03 }, { y: 0, w: 0.07, d: 0.07 }], c, { rx: 0.9 }).loft([{ y: -0.03, w: 0.08, d: 0.1 }, { y: 0.03, w: 0.1, d: 0.12 }, { y: 0.07, w: 0.07, d: 0.08 }], c, { z: 0.02 }); eyes(hb, 0.046, 0.035, 0.05, 0.015); headJ = J(root, 0, 0.12, 0.25, hb);
    const lg = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => J(root, x * 0.13, 0.07, z * 0.13, new Build().loft([{ y: -0.07, w: 0.075, d: 0.085 }, { y: 0.02, w: 0.06, d: 0.06 }], c)));
    let shy = 0; animate = t => { const T = t + ph * 9, g = sin(T * 3) * 0.4 * st.go, hid = pose === 'idle' && noise(floor(T / 14), seed) < 0.22; shy += ((hid ? 1 : 0) - shy) * 0.05; const sl = max(st.lie, shy); for (let i = 0; i < 4; i++) { lg[i].rotation.x = i === 0 || i === 3 ? g : -g; lg[i].scale.setScalar(1 - 0.4 * sl); } bd.position.y = 0.06 - 0.035 * sl; headJ.position.set(0, 0.12 - 0.04 * sl + 0.01 * sin(T), 0.25 - 0.13 * sl); headJ.rotation.set(0.08 * sin(T * 0.8), 0.4 * sin(T * 0.4) * (1 - sl), 0); };
  }
  mountEyes(headJ); let started = false;
  const pet = {
    group: root, height: h, head: headJ, spec: { kind: 'pet', species: sp },
    setPose(n) { pose = POSES.includes(n) ? n : 'idle'; }, setExpression(n) { expr = n; }, say(on) { saying = !!on; }, lookAt() {},
    update(t, dt = 0.016) {
      if (dead) return; const q = started ? min(1, dt * 6) : 1, act = pose === 'idle' && HABITS[sp] && expr !== 'happy' && !saying ? habit(sp, t + ph * 60, seed) : pose, nap = act === 'curl' || act === 'sleep';
      for (let i = 0; i < ST.length; i++) { const n = ST[i], on = n === 'sit' ? /^sit|talk|hug|think|groom|scratch|upright/.test(act) : n === 'lie' ? nap || /^lie|sick/.test(act) : n === 'go' ? /walk|run|crawl|dance|exercise|cheer/.test(act) : n === 'curl' ? nap && (sp === 'dog' || sp === 'cat') : n === 'up' ? act === 'upright' : act === n; st[n] += ((on ? 1 : 0) - st[n]) * q; }
      dozing = nap || /^lie/.test(pose); animate(t, started ? dt : 1); started = true; lids.scale.y = dozing && sp !== 'fish' ? 0.14 : (t / 3.7 + ph) % 1 < 0.04 ? 0.15 : 1;
    },
    dispose() { if (dead) return; dead = true; root.removeFromParent(); for (const m of own) m.geometry.dispose(); },
  };
  pet.update(ph, 0); started = false; return pet;
}
