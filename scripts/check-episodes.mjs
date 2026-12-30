#!/usr/bin/env node
// check-episodes.mjs — do the days that go on air (ui/live.js, episodes) show what happens in a life? About ten seconds.
import { simulateLife, EVENT_INFO } from '../life.js';
import { episodes, DAYS_PER_DAY } from '../ui/live.js';

const N = +(process.argv[2] || 150), bad = [], tally = { 0: [0, 0], 1: [0, 0], 2: [0, 0] }, missed = {}; let week = 0, all = 0, longest = 0, next = 0, heavy = 0, ms = 0, late = 0;
for (let i = 1; i <= N; i++) {
  const life = simulateLife(i * 7919), t = performance.now(), l = episodes(life); ms += performance.now() - t; const on = new Set(l);
  if (l.length !== Math.floor(life.deathDay / DAYS_PER_DAY) + 1 || l[0] !== 0 || l.at(-1) !== life.deathDay) bad.push(`life ${i}: wrong length or ends`);
  for (let k = 1; k < l.length; k++) { const s = l[k] - l[k - 1]; if (s < 1) bad.push(`life ${i}: goes back at ${k}`); longest = Math.max(longest, s); late = Math.max(late, Math.abs(l[k] - k * DAYS_PER_DAY)); all++; if (s % 7 === 1) week++; }
  for (const [d, list] of life.eventLog) for (const e of list) { const v = Math.abs(EVENT_INFO[e.id].tone), x = tally[v]; x[1]++; if (on.has(d)) x[0]++; else missed[e.id] = (missed[e.id] || 0) + 1; if (v === 2 && d < life.deathDay) { heavy++; if (on.has(d + 1)) next++; } }
}
const pct = ([a, b]) => 100 * a / b;
console.log(`on air: ${pct(tally[2]).toFixed(2)}% of the big events, ${pct(tally[1]).toFixed(1)}% of the others, ${pct(tally[0]).toFixed(1)}% of the neutral ones`);
console.log(`the day after a big event follows at once: ${pct([next, heavy]).toFixed(0)}%   weekdays in order: ${pct([week, all]).toFixed(0)}%   longest jump ${longest} days, off the pace by at most ${late}   ${(ms / N).toFixed(0)} ms per life`);
console.log('missed most:', Object.entries(missed).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x.join(' ')).join(', ') || 'nothing');
if (pct(tally[2]) < 99.9) bad.push('big events are not on air'); if (pct(tally[1]) < 97) bad.push('too many events are not on air'); if (ms / N > 150) bad.push('too slow');
console.log(bad.length ? 'FAILED\n' + bad.slice(0, 8).join('\n') : 'ok'); process.exit(bad.length ? 1 : 0);
