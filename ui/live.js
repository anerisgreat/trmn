// live.js — real time. The star's clock is the viewer's clock: a day takes a day and a night's sleep
// takes a night. Overnight (at 06:00, when a schedule day begins) the life moves on DAYS_PER_DAY days.
// A seed is a birth moment in unix seconds, so a life has the same age for everybody.
import { EVENT_INFO, simulateLife } from '../life.js';
import { calendarFor } from '../schedule.js';

export const DAYS_PER_DAY = 10;
export const FIRST_STAR = 1718625600;                 // Zelda Wren, 17 June 2024. Each later star is born as the last one leaves.

/** Local calendar day number of a moment; days turn at 06:00. */
const dayNo = ms => { const d = new Date(ms); return Math.floor((ms - d.getTimezoneOffset() * 60000 - 6 * 3600000) / 86400000); };
export const slotNow = ms => { const d = new Date(ms); return ((d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60 + 1080) % 1440) / 15; };
/** How many real days a life runs. */
export const runLength = life => Math.floor(life.deathDay / DAYS_PER_DAY) + 1;
const mod = (a, n) => ((a % n) + n) % n;
/** Which real day of the run is on now? A life that is over, or not yet born, is shown as a rerun. */
export const indexNow = (life, ms) => mod(dayNo(ms) - dayNo(life.masterSeed * 1000), runLength(life));

/** The one day, of the ten that pass, that is broadcast: the last day if it is among them, else a day
 *  of great joy or grief, else the one with the viewer's weekday (preferring one where something happens). */
export function dayOnAir(life, ms) {
  if (life.channel) return channelAt(life, ms).day;
  return pickDay(life, indexNow(life, ms) * DAYS_PER_DAY, ms);
}
/** A named life runs once, from the start of its season. → { state: 'unborn' | 'live' | 'over', day, days: until the birth } */
export function channelAt(life, ms) {
  const c = life.channel, from = c.from + Math.max(0, dayNo(ms) - dayNo(c.start)) * DAYS_PER_DAY, to = from + DAYS_PER_DAY - 1;
  if (to < 0) return { state: 'unborn', day: 0, days: Math.ceil(-to / DAYS_PER_DAY) };
  if (from > life.deathDay) return { state: 'over', day: life.deathDay };
  return { state: 'live', day: from <= 0 ? 0 : pickDay(life, from, ms) };
}
function pickDay(life, from, ms) {
  const to = Math.min(from + DAYS_PER_DAY - 1, life.deathDay);
  if (to === life.deathDay) return to;
  const weekday = (new Date(ms - 6 * 3600000).getDay() + 6) % 7; let best = from, top = -1;
  for (let d = from; d <= to; d++) {
    let tone = 0; for (const e of life.eventLog.get(d) || []) tone = Math.max(tone, Math.abs(EVENT_INFO[e.id]?.tone || 0));
    const score = (tone >= 2 ? 8 : tone) + (calendarFor(life.masterSeed, d).weekday === weekday ? 4 : 0);
    if (score > top) { top = score; best = d; }
  }
  return best;
}
/** Seed of the life on the main channel at this moment. */
export function starNow(ms) {
  let seed = FIRST_STAR;
  for (;;) { const n = runLength(simulateLife(seed)); if (dayNo(ms) - dayNo(seed * 1000) < n) return seed; seed += n * 86400; }
}
