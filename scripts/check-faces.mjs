#!/usr/bin/env node
// check-faces.mjs — are people different from each other, and do children look like both of their parents? (--lives 300)
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return n(s === 'three' ? ${JSON.stringify(new URL('../vendor/three.module.min.js', import.meta.url).href)} : s, c); }`));
const { simulateLife } = await import('../life.js'), { genesOf, strangerGenes } = await import('../render/characters.js'), { faceDistance, faceOf, GROUPS } = await import('../render/looks.js');
const i = process.argv.indexOf('--lives'), N = i < 0 ? 300 : +process.argv[i + 1]; let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; }, mean = l => l.reduce((a, b) => a + b, 0) / l.length, pc = x => (x * 100).toFixed(1) + ' %', two = x => x.toFixed(2);
const near = (c, p, keys) => mean(keys.map(k => Math.abs(c[k] - p[k])));

// 1. Strangers
const crowd = Array.from({ length: 400 }, (_, k) => strangerGenes(k * 7919 + 13)), all = []; let twin = 9;
for (let a = 0; a < crowd.length; a++) for (let b = a + 1; b < crowd.length; b++) { const d = faceDistance(crowd[a], crowd[b]); all.push(d); twin = Math.min(twin, d); }
const apart = mean(all); check(apart > 0.9 && apart < 1.1, `two strangers are ${two(apart)} apart`); check(twin > 0.4, `the two most alike of 400 strangers are ${two(twin)} apart`);
// 2. Every measure is a number, and the head keeps its shape: jaw inside cheeks, features inside the face
let broken = 0; for (const g of crowd) for (const age of [0, 0.5, 2, 6, 11, 16, 30, 55, 80, 104]) for (const sex of [0, 1]) for (const build of [0, 0.5, 1]) { const f = faceOf(g, age, sex, build), flat = x => typeof x === 'object' ? Object.values(x).flatMap(flat) : [x]; if (flat(f).some(x => typeof x === 'number' && !Number.isFinite(x)) || f.chin >= f.jaw || f.low < f.jaw - 1e-9 || f.low > 1.09 + 1e-9 || f.cheek > 1.1) broken++; }
check(!broken, `faces at ten ages keep a human outline (${broken} broken)`);
// 3. Families of real lives
const own = [], foreign = [], both = [], groups = [], sib = [], gran = [], grand = []; let adopted = 0, kids = 0, same = 0;
for (let n = 0; n < N; n++) {
  const seed = 100003 + n * 104729, life = simulateLife(seed), P = life.people, G = id => genesOf(seed, id, P), other = crowd[n % crowd.length], parents = [];
  parents.push([G('self'), G('mother'), G('father')]); for (const [id, p] of P) { if (/^sibling/.test(id)) { parents.push([G(id), G('mother'), G('father')]); sib.push(faceDistance(G(id), G('self'))); } if (/^maternal_grand/.test(id)) gran.push(faceDistance(G(id), G('mother'))); if (/grandchild/.test(id) && P.get(p.parentId)) grand.push(faceDistance(G(id), G(p.parentId)));
    if (/^child/.test(id)) { kids++; const o = P.get(p.otherParentId); if (p.adopted) adopted++; else if (o) parents.push([G(id), G('self'), strangerGenes(o.seed, o)]); } }
  for (const [c, m, f] of parents) { own.push((faceDistance(c, m) + faceDistance(c, f)) / 2); foreign.push(faceDistance(c, other)); let a = 0, b = 0; for (const [name, k] of Object.entries(GROUPS)) { const x = near(c, m, k), y = near(c, f, k); groups.push(Math.min(x, y)); if (!/shape|skin/.test(name)) x < y ? a++ : b++; } both.push(a && b ? 1 : 0); }
}
check(mean(own) < 0.72 * mean(foreign), `a child is ${two(mean(own))} from its parents and ${two(mean(foreign))} from a stranger (${own.length} children)`);
check(mean(groups) < 0.12, `every feature comes from one of the two: off by ${two(mean(groups))} on average`);
check(mean(both) > 0.85, `has features of both: ${pc(mean(both))}`);
check(mean(sib) < 0.75 && mean(sib) > 0.3, `brothers and sisters are ${two(mean(sib))} apart: alike, not the same`);
check(mean(gran) < 0.85, `the mother and her parents: ${two(mean(gran))}`); check(mean(grand) < 0.8, `grandchildren and their parent: ${two(mean(grand))} (${grand.length})`);
console.log(`     adopted children look like themselves: ${adopted} of ${kids}`); console.log(bad ? `${bad} FAILED` : 'ok'); process.exit(bad ? 1 : 0);
