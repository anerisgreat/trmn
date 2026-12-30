// check-recap.mjs — what the hosts say: every recap has its minimum of items and everybody's facts, in whole sentences. Exit 1 on failure.
// Usage: node scripts/check-recap.mjs [lives = 90] [--show seed day]
import { registerHooks } from 'node:module';
registerHooks({ resolve: (id, ctx, next) => id === 'three' ? { url: new URL('../vendor/three.module.min.js', import.meta.url).href, shortCircuit: true } : next(id, ctx) });
const { makeLife, scheduleFor, sceneOfEvent, dateOf } = await import('../ui/data.js'), { makeBroadcast, RANGES } = await import('../ui/broadcast.js'), { facts, highlights, status } = await import('../ui/biography.js'), { archive, channelAt } = await import('../ui/live.js');
const { SETS } = await import('../render/sets/studio.js');
const bad = {}, fail = (k, at) => (bad[k] ??= []).push(at), show = process.argv.indexOf('--show'), N = show > 0 ? 1 : +process.argv[2] || 90, START = Date.parse('2026-12-30T00:00:00Z'), t0 = performance.now(), sizes = {}; let worst = 0;
const el = () => ({ addEventListener() {}, classList: { add() {}, remove() {} }, hidden: true, dataset: {}, matches: () => false }), nodes = {}, $ = id => nodes[id] ??= el();
globalThis.setInterval = () => 0;
for (let i = 0; i < N; i++) {
  const seed = show > 0 ? +process.argv[show + 1] : 1e6 + i * 7919, life = makeLife(seed);
  for (const f of show > 0 ? [0] : [0, 0.02, 0.2, 0.45, 0.8, 1]) {
    const from = show > 0 ? +process.argv[show + 2] : Math.floor(life.deathDay * f * 0.98); delete life.story;
    const one = Object.assign(Object.create(Object.getPrototypeOf(life)), life); one.channel = { name: life.name.first, season: 1, start: START, from };
    const now = START + (f === 1 ? 400 : 0) * 864e5 + 12 * 36e5, at = `seed ${seed} from day ${from}`;      // the season has only just begun, or is long over
    const cast = makeBroadcast({ $, store: { get: () => null, set() {} }, now: () => now }); cast.channel(one);
    const l = archive(one), c = channelAt(one, now); if (l[0] !== 0 || l.at(-1) !== life.deathDay || l.some((d, k) => k && d <= l[k - 1])) fail('the archive has holes', at); if (c.state === 'live' && Math.abs(l.indexOf(c.day) + 1 - c.n) > 0) fail('the number of the day is wrong', `${at}: ${c.n} is ${l.indexOf(c.day) + 1}`);
    for (const [range, , span, many] of RANGES) {
      const t = performance.now(), p = cast.programme(range), again = cast.programme(range); worst = Math.max(worst, (performance.now() - t) / 2); const plain = p.list.filter(x => !x.bio); (sizes[range] ??= []).push(plain.length);
      if (JSON.stringify(p) !== JSON.stringify(again)) fail('not the same twice', at);
      if (plain.length < (p.last ? p.last < 300 ? 1 : many : 0)) fail(`too few items: ${range}`, `${at}: ${plain.length}`);
      if (new Set(plain.map(x => x.entry.sceneId)).size < plain.length) fail('the same scene twice', `${at} ${range}`);
      if (p.list.filter(x => x.plain && /lecture|_class|sleep/.test(x.entry.sceneId)).length > 1) fail('dull', `${at} ${range} ${plain.map(x => x.entry.sceneId)}`);
      if (!p.list.some(x => x.bio)) fail('nobody is introduced', at); if (p.list.some(x => x.day > c.day || c.state === 'live' && c.day > 0 && x.day >= c.day && x.day > 0)) fail('tells the future', `${at} ${range}`);
      const said = p.list.flatMap(x => [x.tab, x.title, x.text, x.small, ...(x.lines || []).map(y => y[1])]).filter(Boolean), all = said.join('\n'), F = facts(life, p.last), live = F.children.filter(F.alive).length;
      for (const s of said) if (/undefined|null|NaN|\[object|\{|  | \.|,,|\.\./.test(s) || /\bis is\b|\ba [aeio]|: \./i.test(s)) fail('a hole in the text', `${at}: ${s}`); for (const x of p.list) for (const [, s] of x.lines || []) if (s.length > 150) fail('too long to read', `${at}: ${s}`);
      if (range === 'all') { for (const m of F.marriages) if (!all.includes(m.p.name.first)) fail('a marriage is missing', at); for (const k of ['birth', 'family']) if (!p.list.some(x => x.bio === k)) fail('no ' + k, at); for (const x of [...F.parents, ...F.siblings]) if (!all.includes(x.name.first)) fail('somebody of the family is missing', at); for (const x of F.children.slice(0, 5)) if (!all.includes(x.name.first)) fail('a child is missing', at); if (F.jobs.length && !p.list.some(x => x.bio === 'work')) fail('no work', at); }
      if (!p.over && F.age >= 18) { if (F.wed && !all.includes(`Married to ${F.wed.p.name.first}`)) fail('married to whom?', at); if (!F.wed && !/ingle|married|Widowed/.test(all)) fail('no word about love', at); if (!live && !/No children/.test(all)) fail('no word about children', at); }
      if (show > 0) { console.log(`\n── ${range}`); for (const x of p.list) { console.log(`${String(x.day).padStart(6)} ${(x.tab || '').padEnd(14)} ${x.title || x.text}  [${x.small || ''}]  ${x.entry.sceneId}${x.bio === 'now' || x.bio === 'family' ? ' ' + x.entry.cast.join(' ') : ''}`); for (const [k, s] of x.lines || []) console.log(`           ${k ? 'Gus' : 'Dot'}: ${s}`); } }
    }
  }
}
console.log('highlights, fewest and mean:', Object.entries(sizes).map(([k, l]) => `${k} ${Math.min(...l)}/${(l.reduce((a, b) => a + b) / l.length).toFixed(1)}`).join('  '), `  slowest ${worst.toFixed(0)} ms  ${((performance.now() - t0) / 1000).toFixed(0)} s`);
if (!SETS['show/portrait']) fail('no portrait set', '');
for (const [k, l] of Object.entries(bad)) console.log(`FAIL ${k}: ${l.length}×\n     ${l.slice(0, 4).join('\n     ')}`); console.log(Object.keys(bad).length ? 'FAILED' : 'ok'); process.exit(Object.keys(bad).length ? 1 : 0);
