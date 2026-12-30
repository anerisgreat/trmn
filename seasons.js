// seasons.js — the list of season starts, and how old everybody was on that day. Runs in Node too.
// The start is part of every seed: another date is another cast, and moving a date gives every name of that season a new life.
import { makeRng } from './life.js';

/** One start per season, oldest first. A date in the future waits until its day has come. `node scripts/season.mjs --launch` starts the last one now. */
export const STARTS = [
  '2026-12-30T12:20:00+02:00',
];
export const SEASONS = STARTS.map((start, i) => ({ n: i + 1, start }));
/** The seasons that have begun. The first one always counts. */
export const begun = (ms = Date.now()) => SEASONS.filter(s => s.n === 1 || Date.parse(s.start) <= ms);
export const latest = ms => begun(ms).at(-1).n;
export const seasonBy = n => SEASONS.find(s => s.n === +n) || SEASONS[latest() - 1];
/** What a season adds to the seeds: its first second, however the date is written. */
export const seasonSeed = n => Date.parse(seasonBy(n).start) / 1000;

const UNBORN = 0.1, SOON = 140, OLDEST = 60 * 365.25, ROOM = 300;
/** The star's day of life when the season began. Below 0: not yet born. Nobody is dead at the start, or about to be. */
export function firstDay(life) {
  const r = makeRng(life.masterSeed, -5), unborn = r() < UNBORN, u = r(), most = Math.min(OLDEST, life.deathDay - ROOM);
  return unborn || most <= 0 ? -1 - Math.floor(u * SOON) : Math.floor(u * most);
}
