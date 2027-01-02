#!/usr/bin/env node
// check-speed.mjs — is everything that the page works out fast enough? Only says something on a quiet machine, so scripts/check.mjs
// runs it last and alone; the other checks are about what comes out and have no clock. About 15 seconds.
import { simulateLife, getDay } from '../life.js';
import { generateDaySchedule } from '../schedule.js';
import { episodes } from '../ui/live.js';
import * as W from '../world.js';
import * as B from '../belongings.js';
import * as M from '../food.js';

let fails = 0;
/** The mean of three rounds. `round(k)` does `n` things. */
function timed(what, limit, n, round) {
  const t = performance.now(); range(3, round); const us = (performance.now() - t) * 1000 / (3 * n);
  const show = x => (x < 1000 ? `${x.toFixed(1)} µs` : `${(x / 1000).toFixed(1)} ms`), ok = us < limit; if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${show(us)} (at most ${show(limit)})`);
}
const range = (n, f) => { for (let i = 0; i < n; i++) f(i); }, LIVES = 10;
const lives = k => Array.from({ length: LIVES }, (_, i) => simulateLife((1 + i + k * LIVES) * 7919));
const sets = [0, 1, 2].map(lives), life = sets[0].find(l => l.deathDay > 15000);

timed('episodes of a life', 150e3, LIVES, k => sets[k].forEach(episodes));
timed('kindOfDay, random days', 1000, 1500, k => range(1500, i => W.kindOfDay(86 + k * 100, (i * 7919) % 30000)));
timed('weatherAt, day after day', 100, 24 * 4000, k => range(4000, d => range(24, h => W.weatherAt(77 + k * 100, d, h))));
timed('dayWeather, random days', 1000, 1500, k => range(1500, i => W.dayWeather(77 + k * 100, (i * 7919) % 30000)));
timed('belongings, first look at a life', 30e3, LIVES, k => sets[k].forEach(l => { B.vehiclesOn(l, 0); B.homeOn(l, 0); B.keepsakesOn(l, 0); }));
timed('belongings, one day', 100, 900, k => range(300, i => { const d = (i * 20 + k) % life.deathDay; B.vehiclesOn(life, d); B.homeOn(life, d); B.keepsakesOn(life, d); }));
timed('placeFor', 100, 600, k => range(600, i => B.placeFor(life, (i * 17 + k) % life.deathDay, 'restaurant')));
timed('mealFor', 100, 600, k => range(600, i => M.mealFor(life, (i * 17 + k) % life.deathDay, 50, { sceneId: 'cook_dinner', location: 'home/kitchen', pose: 'cook' })));
timed('a day\'s schedule', 30e3, 40, k => range(40, i => { const d = (i * 211 + k) % life.deathDay; generateDaySchedule(getDay(life.buf, d), life.traits, life.eventLog.get(d) || [], d, life.masterSeed, life.people, life); }));
timed('a whole life', 1e6, 5, k => range(5, i => simulateLife(900 + k * 5 + i)));
console.log(fails ? `\n${fails} FAILED. Was the machine busy? Run it alone.` : '\nall fast enough'); process.exit(fails ? 1 : 0);
