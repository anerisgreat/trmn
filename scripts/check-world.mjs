#!/usr/bin/env node
// check-world.mjs — validates world.js, food.js, belongings.js and builds every dish, gear and keepsake once.
// node scripts/check-world.mjs [--lives 240] [--seeds 420]      two workers, exits 1 on any failure
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as W from '../world.js';
import * as B from '../belongings.js';
import * as M from '../food.js';
import { simulateLife, getDay } from '../life.js';
import { SCENES, generateDaySchedule } from '../schedule.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? +process.argv[i + 1] : d; };
const YEAR = 365.25, WORKERS = 2;
const bump = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

// ─── IN A WORKER ──────────────────────────────────────────────────────────────
function work({ part, lives, seeds }) {
  const errors = {}, bad = (what, where) => { const e = errors[what] ??= { n: 0, where }; e.n++; };
  const clim = {}, heads = {}, food = { dinner: {}, all: {}, cook: [[0, 0], [0, 0]], restaurant: 0, topShare: 0, topDish: '', favourite: 0, dinners: 0, unique: [] }, things = { vehicle: {}, keep: {}, style: {}, kind: {}, none: 0, days: 0, keeps: 0, regular: 0, visits: 0 }, time = {};
  const timed = (k, n, f) => { const t = performance.now(); f(); const x = time[k] ??= [0, 0]; x[0] += performance.now() - t; x[1] += n; };

  // The sky
  for (let i = part; i < seeds; i += WORKERS) {
    const seed = 1000003 + i * 7919, c = W.climateOf(seed), b = clim[c.id] ??= { seeds: 0, days: 0, snowed: 0, q: [0, 1, 2, 3].map(() => ({ hi: 0, lo: 0, n: 0, kinds: {} })), storm: 0, rainbow: 0, lying: 0, min: 99, max: -99, regions: {} };
    b.seeds++; bump(b.regions, c.region); const from = (i * 977) % 20000; let snowy = 0, last = null, seam = null;
    for (let day = from; day < from + 730; day++) {
      const d = W.dayWeather(seed, day), q = W.seasonOf(seed, day), at = `seed ${seed} day ${day} ${c.id}`, seen = new Set(), Q = b.q[q]; let bow = 0, storm = false;
      b.days++; Q.n++; Q.hi += d.hi; Q.lo += d.lo; bump(Q.kinds, d.kind); if (d.lo < b.min) b.min = d.lo; if (d.hi > b.max) b.max = d.hi; if (d.kind === 'snow') snowy++; if (d.storm) b.storm++; if (d.snowDepth > 1) b.lying++;
      bump(heads, d.headline.replace(/[−\d]+(:00)?/g, '#')); if (/[{}]|undefined|NaN/.test(d.headline)) bad('headline has a hole', d.headline);
      const s = W.sunTimes(seed, day), p = W.phaseOf(seed, day);
      if (!(s.rise > 1 && s.rise < s.set && s.set < 24)) bad('sun times', at); if (Math.abs(W.solarHour(seed, day, s.rise) - 6.5) > 1e-6 || Math.abs(W.solarHour(seed, day, s.set) - 19) > 1e-6) bad('solarHour does not hit 6.5 and 19', at);
      for (const k of ['blossom', 'leaves', 'autumn', 'bare', 'heat']) { if (!(p[k] >= 0 && p[k] <= 1)) bad('phase out of range: ' + k, at); if (last && W.doyOf(seed, day) && Math.abs(p[k] - last[k]) > 0.09) bad('phase jumps: ' + k, at); } last = p;
      for (let h = 6; h < 30; h++) {
        const w = W.weatherAt(seed, day, h % 24); seen.add(w.kind);
        if (h > 6 && h < 23 && w.storm) storm = true; if (w.rainbow) bow = 1;
        if (w.temp < d.lo - 1e-3 || w.temp > d.hi + 1e-3) bad('temperature outside lo..hi', at); if (w.kind === 'snow' && w.temp > 4) bad('snow above 4 °C', at); if (w.kind === 'snow' && q === 2) bad('snow in summer', at);
        if ((w.precip > 0) !== (w.kind === 'rain' || w.kind === 'snow')) bad('precipitation against kind', at); if (w.rainbow && (w.kind === 'snow' || h % 24 < s.rise || h % 24 > s.set)) bad('impossible rainbow', at);
        for (const k of ['wind', 'precip', 'cloud', 'wet']) if (!(w[k] >= 0 && w[k] <= 1)) bad('out of 0..1: ' + k, at); if (!(w.snowDepth >= 0 && w.snowDepth < 200)) bad('snow depth', at);
        if (seam && Math.abs(w.temp - seam) > (h === 6 ? 14 : 7)) bad('temperature jumps', `${at} ${h}:00 ${seam.toFixed(1)} → ${w.temp.toFixed(1)}`); seam = w.temp;
      }
      if (W.kindOfDay(seed, day) !== d.kind) bad('kindOfDay differs from dayWeather', at); { const h = day % 24 + 0.3, a = W.skyAt(seed, day, h), w = W.weatherAt(seed, day, h); if (Object.keys(a).some(k => a[k] !== w[k])) bad('skyAt differs from weatherAt', at); }
      if (!seen.has(d.kind)) bad('day kind is in none of its hours', at); if (d.storm && !storm) bad('storm day without a storm', at); b.rainbow += bow;
    }
    if (snowy) b.snowed++;
    const probe = JSON.stringify([from + 300, from + 4].map(d => [W.dayWeather(seed, d), W.weatherAt(seed, d, 13.4)]));                  // the cache must not change anything
    for (let k = 0; k < 1100; k++) W.dayWeather(seed + 5, k); if (probe !== JSON.stringify([from + 300, from + 4].map(d => [W.dayWeather(seed, d), W.weatherAt(seed, d, 13.4)]))) bad('weather depends on the order of calls', seed);
  }
  // Snow in the warm lowlands: whole lives of 80 years, every day from November to April.
  const freak = [];
  for (let k = part, seed = 40000 + part; k < 48; seed += WORKERS) {
    const c = W.climateOf(seed); if (!/desert|tropical/.test(c.id) || c.region === 'mountains') continue; k += WORKERS;
    const days = []; for (let d = 0; d < 80 * 365; d++) { const doy = W.doyOf(seed, d); if ((doy < 120 || doy > 304) && W.kindOfDay(seed, d) === 'snow') days.push(d); }
    freak.push({ seed, spells: days.filter((d, i) => !i || d - days[i - 1] > 2).length, worst: Math.max(0, ...days.map(d => days.filter(x => x >= d && x < d + 3650).length)) });
  }
  { const s = 77 + part; timed('kindOfDay, random days', 1500, () => { for (let i = 0; i < 1500; i++) W.kindOfDay(s + 9, (i * 7919) % 30000); }); timed('weatherAt, day after day', 24 * 4000, () => { for (let d = 0; d < 4000; d++) for (let h = 0; h < 24; h++) W.weatherAt(s, d, h); }); timed('dayWeather, random days', 1500, () => { for (let i = 0; i < 1500; i++) W.dayWeather(s, (i * 7919) % 30000); }); }

  // Lives
  const places = [...new Set(Object.values(SCENES).map(s => s.location))].filter(l => !/^home|^friend_home|^dorm|^car$|^show\/|^transit$|^airplane$/.test(l)), foodScenes = Object.entries(SCENES).filter(([, s]) => /^(sit_eat|cook|sit_drink|drink)$/.test(s.pose)), wine = /wine|beer|cider|whisky|cocktail|champagne|gin and|sake/i, dry = /alcohol-free/i;
  for (let i = part; i < lives; i += WORKERS) {
    const seed = 500 + i * 104729, life = simulateLife(seed), end = life.deathDay, taste = M.tasteOf(seed), own = {}; let dinners = 0;
    if (!M.DISHES.some(d => d.id === taste.favourite)) bad('favourite is not a dish', seed); const hatedIds = new Set(M.DISHES.filter(d => d.tags.includes(taste.hates)).map(d => d.id));
    const seenV = new Set();
    timed('belongings, first look at a life', 1, () => B.vehiclesOn(life, 0) && B.homeOn(life, 0) && B.keepsakesOn(life, 0));
    for (let day = i % 60; day < end; day += 61) {
      const age = day / YEAR, at = `seed ${seed} day ${day}`, vs = B.vehiclesOn(life, day), home = B.homeOn(life, day), s = getDay(life.buf, day);
      for (const v of vs) {
        if (!seenV.has(v.id)) { seenV.add(v.id); bump(things.vehicle, v.type); } if (!B.VEHICLE_TYPES.includes(v.type)) bad('vehicle type', v.type); if (!(v.wear >= 0 && v.wear <= 1) || !v.name || !(v.color > 0) || v.sinceDay > day) bad('vehicle fields', at);
        if (v.owner === 'self' && age < 15.9 && v.type !== 'bicycle') bad('a child owns a ' + v.type, at); if (age < 12 && v.owner === 'self' && v.wear > 1) bad('wear', at);
      }
      if (new Set(vs.map(v => v.name)).size !== vs.length) bad('two vehicles with one name', at);
      if (age > 20 && age < 80) { things.days++; if (!vs.length) things.none++; }
      bump(things.style, home.style); bump(things.kind, home.kind); if (!B.HOME_STYLES.includes(home.style) || !home.key || !home.town || !(home.plan >= 0 && home.plan <= 1) || home.sinceDay > day) bad('home fields', at);
      if (home.kind !== B.HOME_KINDS[s.housing | 0]) bad('home kind against housing', at);
      for (const [d, l] of life.eventLog) if (d <= day && d > day - 61) for (const e of l) if (e.id === 'buy_car' && e.vehicle && !B.vehiclesOn(life, d).some(v => v.type === e.vehicle && v.sinceDay === d)) bad('the log buys another car than the garage has', `seed ${seed} day ${d} ${e.vehicle}`);
      const loc = places[(day + i) % places.length], pl = B.placeFor(life, day, loc);
      if (pl) { if (/[{}]|undefined/.test(pl.name) || !(pl.style >= 0 && pl.style <= 1) || !pl.key) bad('place fields', pl.name); if (pl.name !== B.placeFor(life, day, loc).name) bad('place changes within a day', at); } else bad('place without a name: ' + loc, at);
      const cafe = B.placeFor(life, day, 'cafe'); things.visits++; if (cafe.regular) things.regular++;

      // Today's table
      const eat = { sceneId: 'eat_dinner_alone', location: 'home/kitchen', pose: 'sit_eat' }, a = M.mealFor(life, day, 50, eat), z = M.mealFor(life, day, 47, { sceneId: 'cook_dinner', location: 'home/kitchen', pose: 'cook' });
      if (JSON.stringify(a) !== JSON.stringify(z)) bad('cooked and eaten dinner differ', at);
      if (age > 3) { dinners++; bump(own, a.id); bump(food.dinner, a.id); if (a.favourite) food.favourite++; if (hatedIds.has(a.id)) bad('hated ingredient at home', at + ' ' + a.name); if (age > 25 && s.cooking != null && s.housing > 0) { const g = food.cook[+(s.cooking > 60)]; g[0]++; if (/^(Slightly burnt|Burnt|Oversalted|Undercooked|Collapsed|Lukewarm|Improvised|Rubbery) /.test(a.name)) g[1]++; } }
      if (age < 0.5 && !/milk|bottle/i.test(a.id)) bad('a newborn eats ' + a.name, at);
      const list = generateDaySchedule(s, life.traits, life.eventLog.get(day) ?? [], day, seed, life.people).map(e => [e, e.slot]);
      const [id, sc] = foodScenes[(day * 7 + i) % foodScenes.length]; if (age > 1) list.push([{ sceneId: id, ...sc, forced: 1 }, (day * 5) % 64]);
      for (const [e, slot] of list) {
        const m = M.mealFor(life, day, slot, e); if (!m) { if (/^(sit_eat|cook)$/.test(e.pose) && !/work_|poison/.test(e.sceneId)) bad('eating nothing in ' + e.sceneId, at); continue; }
        bump(food.all, m.id); const L = m.look;
        if (!m.name || /[{}]|undefined|NaN/.test(m.name + m.drink) || !m.icon || !['breakfast', 'lunch', 'dinner', 'snack', 'drink', 'cake'].includes(m.meal) || !(m.quality >= 0 && m.quality <= 1)) bad('meal fields', `${e.sceneId} ${m.name} ${m.meal} ${m.quality}`);
        if (!['plate', 'bowl', 'box', 'mug', 'board', 'pan', 'cone', 'cake', 'glass', 'basket'].includes(L.vessel) || !['mound', 'flat', 'stack', 'slices', 'soup', 'whole', 'skewer', 'noodles', 'pieces'].includes(L.shape) || !(L.colors.length >= 1 && L.colors.length <= 4) || L.colors.some(x => !(x >= 0))) bad('look', m.id);
        const alcohol = (m.meal === 'drink' && wine.test(m.name) && !dry.test(m.name)) || (m.drink && wine.test(m.drink) && !dry.test(m.drink)); if (alcohol && age < 18) bad('alcohol under 18', `${at} ${e.sceneId}`); if (alcohol && s.addiction && e.sceneId !== 'drink_alone') bad('alcohol while addicted', `${at} ${e.sceneId}`);
      }
    }
    const top = Object.entries(own).sort((a, b) => b[1] - a[1])[0]; if (dinners > 60) { food.unique.push(Object.keys(own).length / Math.min(dinners, 150)); if (top[1] / dinners > food.topShare) { food.topShare = top[1] / dinners; food.topDish = `${top[0]} seed ${seed}`; } } food.dinners += dinners;
    const ks = B.keepsakesOn(life, end - 1); things.keeps += ks.length; const all = new Set(); for (let d = 0; d < end; d += 700) for (const k of B.keepsakesOn(life, d)) all.add(k.id + '|' + k.day); for (const k of all) bump(things.keep, k.split('|')[0]);
    for (let j = 0; j < ks.length; j++) { const k = ks[j]; if (!k.label || /[{}]|undefined|null/.test(k.label)) bad('keepsake label', k.label); if (j && ks[j - 1].day < k.day) bad('keepsakes not newest first', seed); if (!(life.eventLog.get(k.day) ?? []).some(e => e.id === k.eventId)) bad('keepsake without its event', k.eventId); }
    const fresh = simulateLife(seed), mid = Math.floor(end / 2), snap = l => JSON.stringify([B.vehiclesOn(l, mid), B.homeOn(l, mid), B.keepsakesOn(l, mid), B.placeFor(l, mid, 'restaurant'), M.mealFor(l, mid, 50, { sceneId: 'cook_dinner', location: 'home/kitchen', pose: 'cook' })]); if (i < 40 && snap(life) !== snap(fresh)) bad('not deterministic', seed);
    if (i < 24) { timed('belongings, one day', 900, () => { for (let d = 0; d < 300; d++) { B.vehiclesOn(life, d * 20 % end); B.homeOn(life, d * 20 % end); B.keepsakesOn(life, d * 20 % end); } }); timed('placeFor', 600, () => { for (let d = 0; d < 600; d++) B.placeFor(life, d * 17 % end, 'restaurant'); }); timed('mealFor', 600, () => { for (let d = 0; d < 600; d++) M.mealFor(life, d * 17 % end, 50, { sceneId: 'cook_dinner', location: 'home/kitchen', pose: 'cook' }); }); }
  }
  return { errors, clim, heads, freak: { list: [freak] }, food, things, time };
}

/** Sums numbers, joins arrays and objects of two workers. */
function join(a, b) { if (a === undefined) return b; if (b === undefined) return a; if (typeof a === 'number') return a + b; if (Array.isArray(a)) return a.length === b.length && a.length <= 4 ? a.map((x, i) => join(x, b[i])) : a.concat(b); if (typeof a === 'object' && a) { const o = { ...a }; for (const k in b) o[k] = k === 'min' ? Math.min(a[k] ?? 99, b[k]) : k === 'max' ? Math.max(a[k] ?? -99, b[k]) : k === 'topShare' ? Math.max(a[k], b[k]) : join(a[k], b[k]); return o; } return a; }

// ─── THE MODELS ───────────────────────────────────────────────────────────────
async function models(check) {
  registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: new URL('../vendor/three.module.min.js', import.meta.url).href, shortCircuit: true } : next(s, c) });
  const F = await import('../render/food.js'), G = await import('../render/gear.js'), { THREE } = await import('../render/kit.js'), { HOBBIES, makeRng } = await import('../life.js');
  const measure = g => { g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g); let tris = 0; g.traverse(o => { if (o.isMesh) tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; }); return { b, tris, w: b.max.x - b.min.x, d: b.max.z - b.min.z, h: b.max.y, y: b.min.y }; };
  const wrong = [], looks = new Set(); let most = 0;
  for (const d of [...M.DISHES, ...M.SPECIALS]) { const g = F.makeDish({ id: d.id, name: d.name, meal: 'dinner', look: { vessel: d.vessel, shape: d.shape, colors: d.colors }, drink: null }), m = measure(g); most = Math.max(most, m.tris); looks.add(d.vessel + '/' + d.shape + '/' + d.colors.join()); if (!(m.w > 0.06 && m.w < 0.48 && m.d < 0.42 && m.h < 0.42 && Math.abs(m.y) < 0.012 && m.tris < 1400)) wrong.push(`${d.id} ${m.w.toFixed(2)}x${m.d.toFixed(2)}x${m.h.toFixed(2)} y${m.y.toFixed(3)} ${m.tris}`); }
  for (const name of M.DRINKS) { const m = measure(F.makeDrink({ id: 'x', name: 'x', meal: 'dinner', drink: name })); if (!(m.h > 0.04 && m.h < 0.2 && m.w < 0.16 && Math.abs(m.y) < 0.01)) wrong.push('drink ' + name); }
  check(!wrong.length, `every dish and drink can be built and fits a table (${M.DISHES.length + M.SPECIALS.length} dishes, ${looks.size} different looks, most ${most | 0} triangles)`, wrong.slice(0, 6).join('; '));
  const off = []; for (let h = 1; h < 37; h++) for (const skill of [0, 30, 60, 100]) for (const s of [1, 2, 3]) { const m = measure(G.hobbyGear(h, { skill, rng: makeRng(s, h) })); if (!(m.w > 0.2 && m.w <= 1.03 && m.d <= 0.65 && m.h < 2.2 && Math.abs(m.y) < 0.03 && m.tris < 3000)) off.push(`${G.GEAR_IDS[h - 1]}@${skill} ${m.w.toFixed(2)}x${m.d.toFixed(2)}x${m.h.toFixed(2)} y${m.y.toFixed(3)} ${m.tris | 0}`); }
  check(!off.length, 'gear for all 36 hobbies stays within 1 x 0.6 m and on the floor', [...new Set(off)].slice(0, 6).join('; '));
  check(HOBBIES.slice(1).every((h, i) => G.GEAR_IDS[i] === h), `gear follows the order of HOBBIES (${HOBBIES.length - 1})`, HOBBIES.slice(1).filter((h, i) => G.GEAR_IDS[i] !== h).join());
  const less = G.GEAR_IDS.filter(h => measure(G.hobbyGear(h, { skill: 100, rng: makeRng(1, 1) })).tris <= measure(G.hobbyGear(h, { skill: 0, rng: makeRng(1, 1) })).tris); check(!less.length, 'more skill, more gear', less.join());
  const big = []; for (const id of B.KEEPSAKES) for (const s of [1, 2, 3, 4, 5, 6]) { const m = measure(G.keepsake({ id }, makeRng(s, 9))); if (!(m.w <= 0.262 && m.d <= 0.262 && m.h <= 0.262 && Math.abs(m.y) < 0.02) || !G.KEEPSAKE_IDS.includes(id)) big.push(`${id} ${m.w.toFixed(2)}x${m.d.toFixed(2)}x${m.h.toFixed(2)} y${m.y.toFixed(3)}`); }
  check(!big.length, `all ${B.KEEPSAKES.length} keepsakes fit a shelf (≤ 0.25 m)`, [...new Set(big)].slice(0, 6).join('; '));
}

// ─── REPORT ───────────────────────────────────────────────────────────────────
if (!isMainThread) parentPort.postMessage(work(workerData));
else {
  const lives = arg('lives', 240), seeds = arg('seeds', 420), t0 = performance.now(); let fails = 0;
  const check = (ok, what, detail = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${!ok && detail ? '\n       ' + detail : ''}`); };
  const parts = await Promise.all(Array.from({ length: WORKERS }, (_, part) => new Promise((done, no) => new Worker(fileURLToPath(import.meta.url), { workerData: { part, lives, seeds } }).on('message', done).on('error', no))));
  const R = parts.reduce(join), pc = v => (100 * v).toFixed(0) + '%', within = (v, [a, b]) => v >= a && v <= b;
  const RULES = ['temperature outside lo..hi', 'snow above 4 °C', 'snow in summer', 'precipitation against kind', 'impossible rainbow', 'day kind is in none of its hours', 'temperature jumps', 'weather depends on the order of calls', 'not deterministic', 'cooked and eaten dinner differ', 'hated ingredient at home', 'alcohol under 18', 'alcohol while addicted', 'home kind against housing', 'two vehicles with one name', 'keepsake without its event'];
  for (const rule of RULES) check(!R.errors[rule], `never: ${rule}`, R.errors[rule] && `${R.errors[rule].n}x, first ${R.errors[rule].where}`);
  const rest = Object.entries(R.errors).filter(([k]) => !RULES.includes(k)); check(!rest.length, 'no other broken field or rule', rest.slice(0, 12).map(([k, e]) => `${k} ${e.n}x (${e.where})`).join('\n       '));

  // [share of lives], winter high, summer high, wet days in winter, wet days in summer, storm days a year, days a year with lying snow
  const T = { temperate: [[0.2, 0.4], [1, 8], [19, 26], [0.2, 0.42], [0.1, 0.3], [6, 45], [20, 95]], maritime: [[0.1, 0.25], [4, 10], [13, 20], [0.3, 0.52], [0.18, 0.4], [15, 80], [1, 40]], mediterranean: [[0.08, 0.22], [8, 15], [23, 30], [0.12, 0.35], [0.01, 0.14], [1, 14], [0, 15]], continental: [[0.09, 0.24], [-6, 3], [21, 29], [0.12, 0.32], [0.1, 0.32], [18, 60], [75, 150]],
    nordic: [[0.05, 0.16], [-8, 1], [12, 19], [0.18, 0.42], [0.14, 0.36], [4, 35], [115, 215]], desert: [[0.02, 0.09], [12, 21], [31, 40], [0.03, 0.2], [0, 0.09], [1, 15], [0, 12]], tropical: [[0.03, 0.12], [25, 32], [25, 32], [0.03, 0.2], [0.15, 0.42], [50, 130], [0, 4]] };
  for (const id of W.CLIMATE_IDS) {
    const c = R.clim[id], t = T[id]; if (!c) { check(false, `${id}: nobody lives there`); continue; }
    const hi = q => c.q[q].hi / c.q[q].n, wet = q => ((c.q[q].kinds.rain || 0) + (c.q[q].kinds.snow || 0)) / c.q[q].n, per = n => n / c.days * 365, v = [c.seeds / seeds, hi(0), hi(2), wet(0), wet(2), per(c.storm), per(c.lying)];
    const kinds = {}; for (const q of c.q) for (const k in q.kinds) bump(kinds, k, q.kinds[k]);
    check(v.every((x, i) => within(x, t[i])), `${id.padEnd(13)} ${pc(v[0]).padStart(3)} of lives · high ${v[1].toFixed(0)}/${v[2].toFixed(0)} °C (${c.min}..${c.max}) · wet days ${pc(v[3])}/${pc(v[4])} · storms ${v[5].toFixed(0)} · snow lies ${v[6].toFixed(0)} d · rainbows ${per(c.rainbow).toFixed(0)}`, 'outside: ' + v.map((x, i) => within(x, t[i]) ? '' : `#${i} ${x.toFixed(2)} not in ${t[i]}`).filter(Boolean).join(', '));
    check(['clear', 'cloudy', 'rain', 'fog'].every(k => kinds[k] / c.days > 0.008) && (c.snowed > 0 || id === 'desert' || id === 'tropical'), `${id.padEnd(13)} all kinds kinds: ${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${(100 * n / c.days).toFixed(1)}%`).join(' ')}`);
  }
  const fr = R.freak.list.flat(2), sp = fr.map(x => x.spells).sort((a, b) => a - b), over = fr.filter(x => x.worst > 5), share = fr.filter(x => x.spells <= 3).length / fr.length;
  check(sp.at(-1) > 0 && !over.length && share >= 0.85, `freak snow in ${fr.length} whole desert and tropical lives: ${sp[sp.length >> 1]} occasions in the median, most ${sp.at(-1)}, ${pc(share)} have 0-3, never more than ${Math.max(...fr.map(x => x.worst))} days in 10 years`, over.slice(0, 5).map(x => `seed ${x.seed}: ${x.worst}`).join(', '));
  const hs = Object.entries(R.heads).sort((a, b) => b[1] - a[1]), days = hs.reduce((a, h) => a + h[1], 0); check(hs.length > 70 && hs[0][1] / days < 0.04, `${hs.length} headlines, the commonest on ${(100 * hs[0][1] / days).toFixed(1)}% of days`, hs[0][0]);

  const V = R.things, own = Object.values(V.vehicle).reduce((a, b) => a + b, 0), miss = B.VEHICLE_TYPES.filter(t => !V.vehicle[t]); check(!miss.length, `every vehicle type occurs: ${B.VEHICLE_TYPES.map(t => `${t} ${V.vehicle[t] || 0}`).join(', ')}`, 'missing ' + miss.join());
  check(Object.values(V.vehicle).every(n => n / own < 0.4), 'no vehicle type is more than 40%'); check(within(V.none / V.days, [0.05, 0.4]), `adults without any vehicle: ${pc(V.none / V.days)}`);
  const lost = B.HOME_STYLES.filter(t => !V.style[t]), sum = Object.values(V.style).reduce((a, b) => a + b, 0); check(!lost.length && Object.values(V.style).every(n => n / sum < 0.4), `home styles: ${Object.entries(V.style).map(([k, n]) => `${k} ${pc(n / sum)}`).join(', ')}`, 'missing ' + lost.join());
  const gone = B.KEEPSAKES.filter(k => !V.keep[k]); check(!gone.length, `every keepsake occurs: ${B.KEEPSAKES.map(k => `${k} ${V.keep[k] || 0}`).join(', ')}`, 'missing ' + gone.join()); check(within(V.keeps / lives, [15, 90]), `keepsakes at the end of a life: ${(V.keeps / lives).toFixed(0)}`); check(within(V.regular / V.visits, [0.6, 0.85]), `the regular café: ${pc(V.regular / V.visits)} of visits`);

  const E = R.food, dn = Object.entries(E.dinner).sort((a, b) => b[1] - a[1]), served = M.DISHES.filter(d => E.all[d.id]).length; check(M.DISHES.length >= 200 && M.CUISINES.length >= 12, `${M.DISHES.length} dishes in ${M.CUISINES.length} cuisines, and ${M.SPECIALS.length} for school, hospital, camp and holidays`); check(new Set(M.DISHES.map(d => d.id)).size === M.DISHES.length, 'dish ids are unique');
  check(served / M.DISHES.length > 0.97, `${served} of ${M.DISHES.length} dishes were served`, M.DISHES.filter(d => !E.all[d.id]).map(d => d.id).join()); const spec = M.SPECIALS.filter(d => E.all[d.id]).length; check(spec / M.SPECIALS.length > 0.9, `${spec} of ${M.SPECIALS.length} special dishes were served`, M.SPECIALS.filter(d => !E.all[d.id]).map(d => d.id).join());
  check(dn[0][1] / E.dinners < 0.035, `commonest dinner of all: ${dn[0][0]} ${(100 * dn[0][1] / E.dinners).toFixed(1)}%`); check(E.topShare < 0.2, `most repeated dinner in one life: ${pc(E.topShare)} (${E.topDish})`); check(within(E.favourite / E.dinners, [0.03, 0.12]), `the favourite is ${(100 * E.favourite / E.dinners).toFixed(1)}% of dinners`);
  const u = E.unique.sort((a, b) => a - b), f = E.cook.map(([n, b]) => b / n); check(u[u.length >> 1] > 0.3, `different dinners per dinner looked at, median life: ${pc(u[u.length >> 1])}`); if (E.cook[0][0]) check(f[0] > 0.06 && f[0] < 0.35 && (!E.cook[1][0] || f[1] < f[0] * 0.6), `failed dinners: ${pc(f[0])} for ordinary cooks, ${pc(f[1] || 0)} for good ones`);
  for (const [k, [ms, n]] of Object.entries(R.time)) { const us = ms * 1000 / n, max = k.startsWith('belongings, first') ? 30000 : k.includes('random') ? 1000 : 100; check(us < max, `${k}: ${us < 1000 ? us.toFixed(1) + ' µs' : (us / 1000).toFixed(1) + ' ms'}`); }
  await models(check);
  console.log(`\n${fails ? fails + ' FAILED' : 'all good'} · ${lives} lives, ${seeds} skies x 2 years · ${((performance.now() - t0) / 1000).toFixed(0)} s`); process.exit(fails ? 1 : 0);
}
