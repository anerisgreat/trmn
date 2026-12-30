// live.js — real time. The star's clock is the viewer's clock: a day takes a day and a night's sleep
// takes a night. A year of the life has only 36 or 37 days on air (see Episodes), so it moves on about DAYS_PER_DAY days a day.
// A seed is a birth moment in unix seconds, so a life has the same age for everybody.
import { EVENT_INFO, simulateLife } from '../life.js';

export const DAYS_PER_DAY = 10;
export const FIRST_STAR = 1718625600;                 // Zelda Wren, 17 June 2024. Each later star is born as the last one leaves.

/** Local calendar day number of a moment; days turn at 06:00. */
const dayNo = ms => { const d = new Date(ms); return Math.floor((ms - d.getTimezoneOffset() * 60000 - 6 * 3600000) / 86400000); };
export const slotNow = ms => { const d = new Date(ms); return ((d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60 + 1080) % 1440) / 15; };
/** The number of a channel: always the same for the same person. */
export const channelNo = seed => 100 + seed % 900;
/** How many real days a life runs. */
export const runLength = life => Math.floor(life.deathDay / DAYS_PER_DAY) + 1;
const mod = (a, n) => ((a % n) + n) % n;
/** Which real day of the run is on now? A life without a channel is shown again and again. */
export const indexNow = (life, ms) => mod(dayNo(ms) - dayNo(life.masterSeed * 1000), runLength(life));

// ── Episodes ───────────────────────────────────────────────────────────────
// One real day shows one day of the life, and a year of the life takes 36 or 37 of them. Which ones: every day on which
// something happens, the days right after it one by one, and quiet weeks are skipped to keep the pace. The best walk
// through the whole life is found at once (dynamic programming), so everybody sees the same days.
const DRIFT = 45, STEP = 30;                          // days ahead of or behind the even pace; longest jump
const FOLLOW = [0, 14, 9, 6, 4, 3];                   // worth of the days after something heavy, if nothing is skipped
const walks = new WeakMap();
/** The days of a life that go on air, in order. The last one is the last day. */
export function episodes(life) {
  let days = walks.get(life); if (days) return days;
  const c = life.channel, from = Math.max(0, c?.from ?? 0); days = walk(life, from, life.deathDay, weekdayOfStart(life)); walks.set(life, days); return days;
}
const weekdayOfStart = (life, c = life.channel) => Math.floor((c?.start ?? life.masterSeed * 1000) / 864e5) + 3 + (c && c.from < 0 ? unbornFor(c) : 0);      // of the first episode, Monday = 0; UTC, so that it is the same everywhere
const past = new WeakMap();
/** Everything that was ever on air, from the first day: the show has been running since the birth, whenever the season began. */
export function archive(life) {
  let days = past.get(life); if (days) return days; const l = episodes(life), from = l[0]; if (!from) return l;
  const n = Math.floor(from / DAYS_PER_DAY) + 1, before = walk(life, 0, from, weekdayOfStart(life) - n + 1 + 7 * Math.ceil(n / 7));
  days = Int32Array.from([...before.subarray(0, -1), ...l]); past.set(life, days); return days;
}
/** The best way through a life from one day to another, about DAYS_PER_DAY days a step. `started`: weekday of the first one. */
function walk(life, from, last, started) {
  const n = Math.floor((last - from) / DAYS_PER_DAY) + 1, W = 2 * DRIFT + 1;
  const worth = new Float32Array(last + 1), after = new Float32Array(last + 1);
  for (const [d, list] of life.eventLog) if (d <= last) {
    let top = 0; for (const e of list) top = Math.max(top, Math.abs(EVENT_INFO[e.id]?.tone || 0)); worth[d] += [55, 70, 400][top] + list.length;
    if (top >= 2) for (let k = 1; k < FOLLOW.length && d + k <= last; k++) after[d + k] = Math.max(after[d + k], FOLLOW[k]); else if (d < last) after[d + 1] = Math.max(after[d + 1], 3);
  }
  const best = new Float32Array(n * W).fill(-1e9), back = new Uint8Array(n * W), at = k => (k === n - 1 ? last : from + k * DAYS_PER_DAY); best[DRIFT] = 0;
  for (let k = 1; k < n; k++) {
    const mid = from + k * DAYS_PER_DAY, only = k === n - 1, wd = (started + k) % 7;
    for (let o = -DRIFT; o <= DRIFT; o++) {
      const d = mid + o; if (d <= from || d > last || only && d !== last || !only && d === last) continue;
      const own = worth[d] - Math.abs(o) * 0.02 + (d % 7 === wd ? 7 : (d % 7 > 4) === (wd > 4) ? 2 : 0); let top = -1e9, by = 0;
      for (let step = 1; step <= STEP; step++) {
        const p = o + DAYS_PER_DAY - step; if (p < -DRIFT || p > DRIFT) continue;
        const v = best[(k - 1) * W + p + DRIFT] + (step === 1 ? after[d] : 0) - (step > 21 ? (step - 21) * 0.5 : 0); if (v > top) { top = v; by = step; }
      }
      best[k * W + o + DRIFT] = top + own; back[k * W + o + DRIFT] = by;
    }
  }
  const days = new Int32Array(n); let d = last; for (let k = n - 1; k > 0; k--) { days[k] = d; d -= back[k * W + d - (from + k * DAYS_PER_DAY) + DRIFT] || DAYS_PER_DAY; } days[0] = from; return days;
}
/** The neighbour of a day among the episodes: dir 1 or -1. */
export function episodeBy(life, day, dir) {
  const l = archive(life), k = dir > 0 ? l.findIndex(d => d > day) : l.findLastIndex(d => d < day); return k >= 0 ? l[k] : dir > 0 ? life.deathDay : Math.max(0, day - 1);
}
/** How many of its own days a life of this age has had on air, 36.5 to the year. */
const numberOf = (life, k) => Math.floor(Math.max(0, life.channel?.from ?? 0) / DAYS_PER_DAY) + k + 1;
const unbornFor = c => Math.max(0, Math.ceil(-c.from / DAYS_PER_DAY));

/** The day that is broadcast now. */
export function dayOnAir(life, ms) { return life.channel ? channelAt(life, ms).day : episodes(life)[indexNow(life, ms)]; }
/** A named life runs once, from the start of its season. → { state: 'unborn' | 'live' | 'over', day, n: number of the episode, days: until the birth } */
export function channelAt(life, ms) {
  const c = life.channel, k = Math.max(0, dayNo(ms) - dayNo(c.start)) - unbornFor(c), l = episodes(life);
  if (k < 0) return { state: 'unborn', day: 0, n: 0, days: -k };
  return k < l.length ? { state: 'live', day: l[k], n: numberOf(life, k) } : { state: 'over', day: life.deathDay, n: numberOf(life, l.length - 1) };
}
/** Seed of the life on the main channel at this moment. */
export function starNow(ms) {
  let seed = FIRST_STAR;
  for (;;) { const n = runLength(simulateLife(seed)); if (dayNo(ms) - dayNo(seed * 1000) < n) return seed; seed += n * 86400; }
}
