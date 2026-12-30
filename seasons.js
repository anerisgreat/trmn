// seasons.js — when each season began, and how old everybody was on that day. Runs in Node too.
// A name is one person per season. A season is never changed once it is on air: its people live by its start.
// Set the start with `node scripts/season.mjs --launch`; a new season is one more line here.
import { makeRng } from './life.js';

export const SEASONS = [
  { n: 1, start: '2026-12-30T12:20:00+02:00', print: null },
];
export const latest = () => SEASONS.at(-1).n;
export const seasonBy = n => SEASONS.find(s => s.n === +n) || SEASONS.at(-1);

const UNBORN = 0.1, SOON = 140, OLDEST = 60 * 365.25, ROOM = 300;
/** The star's day of life when the season began. Below 0: not yet born. Nobody is dead at the start, or about to be. */
export function firstDay(life) {
  const r = makeRng(life.masterSeed, -5), unborn = r() < UNBORN, u = r(), most = Math.min(OLDEST, life.deathDay - ROOM);
  return unborn || most <= 0 ? -1 - Math.floor(u * SOON) : Math.floor(u * most);
}
