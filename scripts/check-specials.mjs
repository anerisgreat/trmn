// check-specials.mjs — holidays, birthdays, adverts and the weekly awards: dates, lines, products, and a ceremony for any list of channels. Exit 1 on failure.
import { registerHooks } from 'node:module';
registerHooks({ resolve: (id, ctx, next) => id === 'three' ? { url: new URL('../vendor/three.module.min.js', import.meta.url).href, shortCircuit: true } : next(id, ctx) });
const { occasion, OCCASIONS, BIRTHDAY, birthdayLines } = await import('../ui/occasions.js'), { ADS, PLACES, sponsorOf } = await import('../ui/adverts.js'), { CATEGORIES, LINES, week, ceremony, awardWeek } = await import('../ui/awards.js');
const { PRODUCTS, SETS, onSale, DECOR, dressed } = await import('../render/sets/studio.js'), { POSES, ARCHETYPES } = await import('../render/characters.js'), { simulateLife, makeRng } = await import('../life.js'), { SCENES } = await import('../schedule.js');
const bad = {}, fail = (k, at) => (bad[k] ??= []).push(at), day = s => new Date(`${s}T12:00:00`).getTime(), t0 = performance.now();
// lines: whole sentences, not too long, nothing left open
const line = (t, at, open = /\{(?!name\}|age\})/) => { if (t.length > 90 || !/[.!?…"]$/.test(t) || /  |undefined/.test(t) || open.test(t)) fail('a bad line', `${at}: ${t}`); }, seen = new Set();
const pools = [...OCCASIONS.filter(x => x.lines).map(x => [x.id, x.lines, 4]), ...Object.entries(BIRTHDAY).map(([k, l]) => ['birthday ' + k, l, 3]), ...Object.entries(LINES).map(([k, l]) => ['awards ' + k, l, 6])];
for (const [k, l, n] of pools) { if (l.length < n) fail('a small pool', k); for (const q of l) { if (seen.has(q.join())) fail('written twice', q[0]); seen.add(q.join()); q.forEach(t => line(t, k)); } }
// dates, checked against a printed calendar
for (const [d, id] of Object.entries({ '2026-12-31': 'newyearseve', '2027-01-01': 'newyear', '2027-02-14': 'valentine', '2028-02-29': 'leapday', '2027-03-14': 'pi', '2027-03-23': 'purim', '2027-03-28': 'easter', '2027-04-22': 'passover', '2027-05-25': 'lagbaomer', '2027-06-11': 'shavuot', '2027-10-02': 'roshhashanah', '2027-10-16': 'sukkot', '2027-10-31': 'halloween', '2027-12-25': 'hanukkah', '2027-08-13': 'friday13', '2027-02-06': 'newmoonyear', '2028-12-25': 'christmas', '2027-11-21': 'television' })) { const o = occasion(day(d)); if (o?.id !== id) fail('the wrong day', `${d}: ${o?.id}, not ${id}`); }
for (const d of ['2027-05-04', '2027-05-11', '2027-10-11']) if (!occasion(day(d))?.solemn) fail('not quiet', `${d}: ${JSON.stringify(occasion(day(d)))}`);
const met = {}, year = []; for (let t = day('2027-01-01'); t < day('2031-01-01'); t += 864e5) { const o = occasion(t); if (o) { met[o.id] = (met[o.id] || 0) + 1; year.push(o); if (!o.solemn && /\{|undefined|NaN/.test(o.text + o.name)) fail('a hole in the card', o.id); } }
for (const x of OCCASIONS) if (!met[x.id]) fail('never comes', x.id);
if (occasion(new Date(2027, 11, 24, 20).getTime())?.id !== 'hanukkah') fail('the evening before', 'hanukkah');
for (let a = 1; a < 100; a++) for (const q of birthdayLines(makeRng(a, 1600200), a)) if (!q?.length) fail('no birthday lines', a);
for (const x of OCCASIONS) if (x.lines && !DECOR[x.decor]) fail('no decoration', `${x.id}: ${x.decor}`);
for (const k in DECOR) { dressed.decor = k; try { SETS['show/studio']({ rng: makeRng(1, 200000) }); } catch (e) { fail('the decoration breaks', `${k}: ${e.message}`); } } dressed.decor = '';
// products
for (const ad of ADS) {
  if (!PRODUCTS[ad.shape]) fail('no model', ad.shape); if (!/^[A-Z0-9 ]{1,16}$/.test(ad.name)) fail('a bad name', ad.name); if (!(ad.a >= 0 && ad.b >= 0)) fail('no colour', ad.name);
  if (!ARCHETYPES.includes(ad.who)) fail('unknown presenter', `${ad.name}: ${ad.who}`); if (!POSES.includes(ad.pose)) fail('unknown pose', `${ad.name}: ${ad.pose}`); if (ad.say.length < 2) fail('a short spot', ad.name); ad.say.forEach(t => line(t, ad.name, /\{/)); if (ad.line.length > 70) fail('a long slogan', ad.line);
  onSale.ad = ad; const s = SETS['show/advert']({ rng: makeRng(1, 200000) }); if (!s.marks.main || !s.group.children.length) fail('no set', ad.name); s.animate(1);
}
if (new Set(ADS.map(a => a.id)).size < ADS.length) fail('two products with one name', ''); for (const a of ADS) for (const w of a.where) if (!PLACES[w]) fail('unknown place', `${a.name}: ${w}`);
for (const s of [ADS.map(a => a.line), ADS.map(a => a.small), ADS.map(a => a.say[0])]) if (new Set(s).size < s.length) fail('written twice', s.find((x, i) => s.indexOf(x) !== i));
for (const a of ADS) if (a.small.length > 60) fail('long small print', a.small);
const sold = new Set(Object.entries(SCENES).flatMap(([sceneId, s]) => Array.from({ length: 80 }, (_, i) => i).map(n => sponsorOf({ sceneId, ...s, pose: s.pose }, n)?.id))); for (const a of ADS) if (!sold.has(a.id)) fail('never fits a scene', a.id);
// the awards
const START = Date.parse('2026-12-30T00:00:00Z'), now = START + 40 * 864e5 + 432e5, N = +process.argv[2] || 60, list = [], won = {}; let quiet = 0, slow = 0;
for (let i = 0; i < N; i++) {
  const seed = 1e6 + i * 7919, life = simulateLife(seed); life.masterSeed ??= seed; life.channel = { name: 'N' + i, season: 1, start: START, from: Math.floor(life.deathDay * ((i * 0.37) % 0.9)) };
  const t = performance.now(), w = week(life, now); slow = Math.max(slow, performance.now() - t); if (!w) { quiet++; continue; } list.push({ name: 'N' + i, ...w });
  for (const [k, b] of Object.entries(w.best)) { won[k] = (won[k] || 0) + 1; if (!b.entry?.sceneId || !b.words || /undefined|NaN/.test(b.words) || !(b.score > 0)) fail('a bad nomination', `${seed} ${k} ${b.words}`); }
  if (Object.keys(w.best).length < 4) fail('hardly anything to win', `${seed}: ${Object.keys(w.best)}`); if (JSON.stringify(w) !== JSON.stringify(week(life, now))) fail('not the same twice', seed);
}
for (const [id] of CATEGORIES) if (!won[id]) fail('nobody is ever nominated', id);
for (const n of [1, 2, 5, list.length]) for (let k = 0; k < 30; k++) { const c = ceremony(list.slice(0, n), now + k * 6048e5); if (!c || c.prizes.length < 3) { fail('no ceremony', n); continue; } for (const p of c.prizes) { for (const t of [...p.names, ...p.lines]) line(t, p.id, /\{/); if (!p.nominees.some(x => x.name === p.winner.name)) fail('the winner was not nominated', p.id); } }
if (ceremony([], now) !== null) fail('a ceremony for nobody', ''); if (!awardWeek(day('2027-01-01')).on || awardWeek(day('2027-01-04')).on || awardWeek(day('2027-01-01')).key !== awardWeek(day('2027-01-03')).key) fail('the wrong weekend', '');
if (process.argv.includes('--show')) { const c = ceremony(list.slice(0, 6), now); console.log(JSON.stringify(c, (k, v) => (k === 'entry' ? v.sceneId : v), 1)); }
console.log(`${OCCASIONS.length} occasions, ${year.length} days in four years; ${ADS.length} products; ${seen.size} exchanges; ${N} channels, ${quiet} left out; nominated: ${JSON.stringify(won)}; slowest week ${slow.toFixed(0)} ms; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
for (const [k, l] of Object.entries(bad)) console.log(`FAIL ${k}: ${l.length}×\n     ${l.slice(0, 5).join('\n     ')}`); console.log(Object.keys(bad).length ? 'FAILED' : 'ok'); process.exit(Object.keys(bad).length ? 1 : 0);
