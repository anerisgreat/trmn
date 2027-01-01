#!/usr/bin/env node
// check-town.mjs — are the extras people? Names for all, staff that stays, classmates that stay, and friends seen before they are friends. (--lives 40, --show SEED)
import { simulateLife } from '../life.js'; import { makeRng, peopleOn } from '../life.js'; import { whoIs, origin } from '../render/town.js'; import { placeFor } from '../belongings.js';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : +process.argv[i + 1]; }, Y = 365.25; let bad = 0; const check = (ok, t) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${t}`); if (!ok) bad++; }, pc = (a, b) => (100 * a / b).toFixed(0) + ' %';
const ask = (life, day, slot, list, location, scene = '') => { const rng = makeRng(life.masterSeed ^ 0x70776e, day * 97 + slot), used = new Set(), place = placeFor(life, day, location)?.name; return list.map(([role, post]) => whoIs(life, day, { role, post, location, place, scene, used, rng })); };
const SPOTS = [['cafe', [['barista', 0], ['adult'], ['student'], ['elder']]], ['school/classroom', [['teacher'], ['student'], ['student'], ['student'], ['student']]], ['office', [['office_worker'], ['office_worker'], ['executive']], 'work_desk'], ['supermarket', [['shopkeeper', 0], ['adult'], ['elder']]], ['hospital', [['nurse'], ['doctor'], ['elder']]], ['airport', [['tourist'], ['pilot']]], ['park', [['jogger'], ['elder'], ['child']]], ['wedding', [['bride'], ['groom']]]];
if (process.argv.includes('--show')) { const life = simulateLife(arg('show', 37)); for (const a of [7, 7.02, 11, 20, 34, 34.5, 60]) for (const [l, list, sc] of SPOTS) if ((l === 'school/classroom') === (a < 18)) console.log(a, l.padEnd(17), ask(life, Math.round(a * Y), 20, list, l, sc).map(x => `${x.person.name.first} ${x.person.name.last} (${Math.floor((a * Y - x.person.birthDay) / Y)}, ${x.kind})`).join(' · ')); process.exit(); }
let n = 0, nameless = 0, twice = 0, age = 0, again = 0, post = 0, postSame = 0, friends = 0, before = 0, dead = 0, differ = 0; const kinds = {}, mates = [], seenBefore = new Set();
for (let s = 0; s < arg('lives', 40); s++) {
  const life = simulateLife(5501 + s * 7717), seen = new Map(), met = new Set(), barista = new Map();
  for (let d = 900; d < life.deathDay; d += 23) for (const [l, list, sc] of SPOTS) {
    const a = d / Y; if (l === 'school/classroom' && a > 18 || l === 'office' && !peopleOn(life, d).coworkers.length || l === 'wedding' && d % 5) continue;
    const got = ask(life, d, 30, list, l, sc), ids = new Set(); if (d % 7 === 0 && JSON.stringify(got) !== JSON.stringify(ask(life, d, 30, list, l, sc))) differ++;
    got.forEach((x, i) => { n++; const p = x.person, y = (d - p.birthDay) / Y; kinds[x.kind] = (kinds[x.kind] || 0) + 1; if (!p.name?.first || !p.name.last) nameless++; if (ids.has(p.id)) twice++; ids.add(p.id); if (!(y > 1.3 && y < 96)) age++; if (p.deathDay <= d) dead++; if (seen.has(p.id)) again++; seen.set(p.id, d); if (x.real && /^(friend|partner)/.test(p.role) && p.metOnDay > d) met.add(p.id);
      if (l === 'cafe' && !i) { const k = placeFor(life, d, 'cafe')?.name, was = barista.get(k); if (was) { post++; if (was === p.id) postSame++; } barista.set(k, p.id); } });
    if (l === 'school/classroom' && a > 12.2 && a < 17.8) { const c = mates[s] ||= {}; for (const x of got.slice(1)) c[x.person.id] = (c[x.person.id] || 0) + 1; }
  }
  for (const p of life.people.values()) if (/^friend/.test(p.role) && p.metOnDay > 2000) { friends++; if (met.has(p.id)) before++; }
}
check(!nameless, `everybody has a name (${n} extras)`); check(!twice, 'nobody is in one picture twice'); check(!age, `ages between 1 and 96 (${age} outside)`); check(!dead, 'nobody is dead'); check(!differ, 'the same day gives the same people');
check(again / n > 0.5, `seen before: ${pc(again, n)}`); check(postSame / post > 0.55, `the same barista as three weeks ago: ${pc(postSame, post)}`);
const size = mates.filter(Boolean).map(c => Object.keys(c).length); check(Math.max(...size) < 30, `a school class is ${Math.min(...size)}-${Math.max(...size)} people over six years`);
check(before / friends > 0.25, `friends who were in the background before: ${pc(before, friends)} of ${friends}`); console.log('    ', Object.entries(kinds).map(([k, v]) => `${k} ${pc(v, n)}`).join(', ')); console.log(bad ? `${bad} FAILED` : 'ok'); process.exit(bad ? 1 : 0);
