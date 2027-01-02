// moment.js — everything the story teller may know about one moment of a life. Pure: runs in the page and in Node (scripts/check-story.mjs).
import { getDay, HOBBIES } from '../life.js';
import { traitsOn, marksOn, isOver } from '../stories.js';

const LOUD = new Set(['studio_light_falls', 'deja_vu_day', 'radio_glitch', 'sky_tear', 'rain_only_here', 'seen_that_extra']);

/** What happened in the last two months and is worth a word. `info`: id → { tone }. */
export function newsOf(life, day, info) {
  const out = [];
  for (let d = day; d > day - 60 && d >= 0 && out.length < 4; d--) {
    for (const e of life.eventLog.get(d) || []) if (Math.abs(info[e.id]?.tone || 0) >= 1 || LOUD.has(e.id)) out.push({ id: e.id, ago: day - d });
  }
  return out.slice(0, 4);
}
/** Who the star is on that day: what they were born with, what life has made of it, and what they never forgot. */
export function selfOf(life, day) {
  const last = Math.max(0, Math.min(day, life.deathDay - 1));
  return {
    traits: traitsOn(life, day), born: life.traits, hobby: HOBBIES[getDay(life.buf, last).hobby],
    marks: marksOn(life, day).map(m => ({ id: m.id, theme: m.theme, over: isOver(m, day) })),
  };
}
