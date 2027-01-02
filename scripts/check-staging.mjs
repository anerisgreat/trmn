#!/usr/bin/env node
// check-staging.mjs — things that go wrong only when a scene is put on stage, and that no model of a life notices:
// a star who cannot be dressed (the director then shows a blank figure), and a duvet that cuts through the bed. (--lives 120)
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return n(s === 'three' ? ${JSON.stringify(new URL('../vendor/three.module.min.js', import.meta.url).href)} : s, c); }`));
const THREE = await import('three'), { simulateLife, makeRng } = await import('../life.js'), { scheduleFor, stateOn } = await import('../ui/data.js');
const { specForProtagonist } = await import('../render/characters.js'), { duvet, footOf } = await import('../render/bedding.js'), { PAL } = await import('../render/kit.js');
const { bedFor, BED_END } = await import('../render/sets/home.js'), { wardBed } = await import('../render/sets/civic.js');
const i = process.argv.indexOf('--lives'), N = i < 0 ? 120 : +process.argv[i + 1]; let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };

// ── the star, in the scenes of real days ──
let scenes = 0, blank = 0, why = '';
for (let n = 0; n < N; n++) {
  const masterSeed = 100003 + n * 104729, life = simulateLife(masterSeed);
  for (let day = 30 + n; day < life.deathDay; day += 211) {
    const state = stateOn(life, day);
    for (const e of scheduleFor(life, day)) {
      scenes++;
      try { specForProtagonist({ masterSeed, traits: life.traits, day, state, scene: e.sceneId, location: e.location, night: e.slot > 64, people: life.people }); } catch (x) { blank++; why ||= `: ${x.message} (seed ${masterSeed}, day ${day}, ${e.sceneId})`; }
    }
  }
}
check(scenes > 1e4 && !blank, `the star can be dressed in ${scenes - blank} of ${scenes} scenes${why}`);

// ── the duvet: how much of it lies inside wood or mattress, in cm² ──
const ray = new THREE.Raycaster(), up = new THREE.Vector3(0.0123, 1, 0.0077).normalize(), DOTS = 6;
function cut(bed, H) {
  const b = bed.userData.bed, solid = [], z = -b.l / 2 + 0.25 + H / 2, top = z - H * 0.32; b.made.removeFromParent(); bed.updateMatrixWorld(true);
  bed.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.side = THREE.DoubleSide; solid.push(o); } });      // both sides, to count how often a ray goes in and out
  const bodies = (b.w > 1.3 ? [-b.w / 4, b.w / 4] : [0]).map(x => ({ x, z, H })), P = duvet({ w: b.w, top, ...footOf(b), bodies, seed: 5 }).geometry.attributes.position;
  const [p, q, r, s] = [0, 1, 2, 3].map(() => new THREE.Vector3()); let sum = 0;
  for (let t = 0; t < P.count; t += 3) {
    p.fromBufferAttribute(P, t); q.fromBufferAttribute(P, t + 1).sub(p); r.fromBufferAttribute(P, t + 2).sub(p); const area = s.crossVectors(q, r).length() / 2 * 1e4;
    for (let k = 0; k < DOTS; k++) {
      let u = ((k + 0.5) * 0.618) % 1, v = ((k + 0.5) * 0.382 + 0.1) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; }
      s.copy(p).addScaledVector(q, u).addScaledVector(r, v); if (s.z < top + 0.12) continue;      // the fold at the top is meant to sink in
      s.y += b.y; ray.set(s, up); if (solid.some(o => ray.intersectObject(o, false).length % 2)) sum += area / DOTS;
    }
  }
  return sum;
}
const S = () => ({ home: null, tier: 1, a: PAL.coral, b: PAL.teal, c: PAL.mustard, wood: PAL.walnut, rng: makeRng(3, 1) }), beds = [];
for (const kind of ['basic', 'platform', ...Object.keys(BED_END)]) for (const [w, l] of [[1.85, 2.15], [1.25, 2.1], [1.05, 1.95], [0.95, 1.75]]) beds.push([`${kind}, ${w} m wide`, cut(bedFor(S(), { w, l, kind }), Math.min(1.75, l - 0.35))]);
beds.push(['hospital', cut(wardBed(), 1.7)]); beds.sort((a, b) => b[1] - a[1]);
check(beds[0][1] < 100, `no duvet cuts through its bed: at most ${beds[0][1].toFixed(0)} cm² (${beds[0][0]}; ${beds.length} beds, limit 100)`);
console.log(bad ? `${bad} FAILED` : 'ok'); process.exit(bad ? 1 : 0);
