// data.js — one tidy view of a life for the UI, on top of life.js, schedule.js and chronicle.js.
import { simulateLife, revive, getDay, makeRng, HOBBIES } from '../life.js';
import { EVENT_INFO as INFO } from '../life.js';
import { stateOn, jobOn } from '../render/director.js';
import { buildChronicle, statsUpTo } from '../chronicle.js';
import { generateDaySchedule, slotToTime, calendarFor, EVENT_STAGING } from '../schedule.js';

import { starNow } from './live.js';
import * as World from '../world.js';
import { mealFor, tasteOf } from '../food.js';
import { whyOf, markText } from '../stories.js';
import { placeFor, vehiclesOn, homeOn, keepsakesOn } from '../belongings.js';
import { skyOver, hourOf } from '../render/director.js';

const safe = (f, or) => { try { return f() ?? or; } catch (e) { console.warn('[ui]', e.message); return or; } };
export const placeOn = (life, day, location) => safe(() => placeFor(life, day, location), null);
export const mealOn = (life, day, entry) => safe(() => mealFor(life, day, entry.slot, entry), null);
const SKY = { clear: ['☀️', 'clear'], cloudy: ['☁️', 'overcast'], rain: ['🌧️', 'rain'], snow: ['❄️', 'snow'], fog: ['🌫️', 'fog'] };
export function skyAt(life, day, hour, kind) {
  const w = skyOver(life.masterSeed, day, hour, kind), { rise, set } = World.sunTimes(life.masterSeed, day), dark = hour < rise || hour > set, [icon, text] = SKY[w.kind] || SKY.clear;
  return { ...w, icon: w.storm ? '⛈️' : w.rainbow ? '🌈' : w.kind === 'clear' && dark ? '🌙' : icon, text: [w.storm ? 'thunderstorm' : text, w.wind > 0.6 && 'windy', w.snowDepth > 1 && w.kind !== 'snow' && `${Math.round(w.snowDepth)} cm of snow`].filter(Boolean).join(', ') };
}
/** The day outside: headline, climate, sun, and the sky every three hours. */
export function forecast(life, day) {
  const seed = life.masterSeed, w = World.dayWeather(seed, day), sun = World.sunTimes(seed, day), c = World.climateOf(seed);
  return { ...w, climate: c.name, sun, hours: [6, 9, 12, 15, 18, 21, 0, 3].map(h => ({ h, ...skyAt(life, day, h) })) };
}
/** What belongs to the star on a day. */
export function belongings(life, day) {
  return { cars: safe(() => vehiclesOn(life, day), []), home: safe(() => homeOn(life, day), null), keepsakes: safe(() => keepsakesOn(life, day), []), taste: safe(() => tasteOf(life.masterSeed), null) };
}
export { hourOf };

export const YEAR = 365.25;
export const ageAt = day => Math.floor(day / YEAR);
export const num = n => Math.round(n).toLocaleString('en-US');
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export { slotToTime, getDay, stateOn, jobOn };
export const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
export const nameOf = p => typeof p?.name === 'string' ? p.name : p?.name ? [p.name.first, p.name.last].filter(Boolean).join(' ') : '';
export const firstOf = p => typeof p?.name === 'string' ? p.name.split(' ')[0] : p?.name?.first || '';

/** The life of a name in a season, on its own channel. → life or null when there is no name in it. */
export async function castLife(name, season) {
  const [{ castName }, S] = await Promise.all([import('../names.js'), import('../seasons.js')]), s = S.seasonBy(season), who = castName(name, s.n); if (!who) return null;
  const life = await loadLife(who.seed, who);
  life.channel = { name: who.last ? `${who.first} ${who.last}` : who.first, season: s.n, start: Date.parse(s.start), from: S.firstDay(life) };
  return life;
}
// A life takes about half a second, on phones more: a worker does it (life-worker.js). Without one it is worked out here.
let worker = null, lastJob = 0; const jobs = new Map();
function hire() {
  if (worker !== null) return worker;
  if (typeof Worker === 'undefined' || typeof document === 'undefined') return worker = false;
  const quit = e => { console.info('life worker:', e.message); worker?.terminate?.(); worker = false; for (const job of jobs.values()) job(null); jobs.clear(); };
  try { worker = new Worker(new URL('./life-worker.js', import.meta.url), { type: 'module' }); } catch (e) { quit(e); return worker; }
  worker.onerror = quit;
  worker.onmessage = ({ data }) => { const job = jobs.get(data.id); jobs.delete(data.id); if (data.error) console.warn('life worker:', data.error); job?.(data.error ? null : data); };
  return worker;
}
/** → what the worker sends back, or null when it cannot */
const aside = job => hire() ? new Promise(done => { jobs.set(++lastJob, done); worker.postMessage({ ...job, id: lastJob }); }) : Promise.resolve(null);
export async function loadLife(seed, who) { const r = await aside({ seed: seed >>> 0, who }); return r ? dress(revive(r.life), seed) : makeLife(seed, who); }
/** The seed of the life on the main channel. Finding it takes a few lives. */
export async function loadStar(ms) { return (await aside({ star: ms }))?.star ?? starNow(ms); }
export const makeLife = (seed, who) => dress(simulateLife(seed >>> 0, who), seed);
/** What the page wants to know besides: the events in order, with their words. */
function dress(life, seed) {
  life.masterSeed = seed >>> 0;
  life.fullName = nameOf(life);
  life.events = [];
  for (const [day, list] of [...life.eventLog].sort((a, b) => a[0] - b[0])) for (const e of list) {
    const i = INFO[e.id] || { name: cap(e.id.replace(/_/g, ' ')), icon: '•', tone: 0, category: 'other', headline: '' };
    life.events.push({ day, id: e.id, e, icon: i.icon, tone: i.tone, name: i.name, category: i.category, headline: headline(life, e, i, day), why: whyOf(life, day, e, id => INFO[id]?.name ?? id), ...(e.mark && { mark: markText(life, life.marks.find(m => m.id === e.mark)) }) });
  }
  return life;
}
function headline(life, e, info, day) {
  const p = e.personId && life.people.get(e.personId);
  return (e.adopted ? '{name} adopts {person}' : info.headline || info.name).replace(/\{name\}/g, life.name.first).replace(/\{person\}/g, firstOf(p) || 'someone').replace(/\{thing\}/g, (e.thing || 'it').replace(`${life.name.first}'s `, 'the ')).replace(/\{age\}/g, e.age ?? ageAt(day));
}

const cache = new Map();
export function scheduleFor(life, day) {
  const k = `${life.masterSeed}:${life.fullName}:${day}`; if (cache.has(k)) return cache.get(k);
  const raw = generateDaySchedule(stateOn(life, day), life.traits, life.eventLog.get(day) || [], day, life.masterSeed, life.people, life), out = [];
  for (const e of raw) { const p = out[out.length - 1]; if (p && p.sceneId === e.sceneId) p.duration += e.duration; else out.push({ ...e }); }
  if (cache.size > 40) cache.delete(cache.keys().next().value);
  cache.set(k, out); return out;
}
const staged = new Map();
/** Scene ids that the schedule uses for an event. Some rows are functions, so read the ids from their text. */
export function eventScenes(id) {
  if (!staged.has(id)) { const v = EVENT_STAGING[id]; staged.set(id, new Set([...String(typeof v === 'function' ? v : v?.s || '').matchAll(/([a-z_]+)@/g)].map(m => m[1]))); }
  return staged.get(id);
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], LEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export function dateOf(life, day) {
  const c = calendarFor(life.masterSeed, day); let d = c.doy, m = 0; while (d >= LEN[m]) d -= LEN[m++];
  return { ...c, date: `${d + 1} ${MONTHS[m]}`, name: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][c.weekday], holiday: c.holiday && cap(c.holiday.replace(/_/g, ' ').replace('years', "year's")) };
}
/** Which scene of an event day shows the event? The one that ordinary days around it do not have. */
export function sceneOfEvent(life, day, id) {
  const today = scheduleFor(life, day), usual = new Set();
  const words = (id || '').split('_').filter(w => w.length > 3);
  const mine = eventScenes(id), own = today.filter(e => mine.has(e.sceneId)).sort((a, b) => b.duration - a.duration)[0]; if (own) return own;
  for (let d = 1; d <= 4; d++) if (day - d >= 0) for (const e of scheduleFor(life, day - d)) usual.add(e.sceneId);
  const fresh = today.filter(e => !usual.has(e.sceneId) && !/sleep|drive|commute|bus|^walk_/.test(e.sceneId));
  return fresh.find(e => words.some(w => e.sceneId.includes(w))) || fresh.sort((a, b) => b.duration - a.duration)[0] || today.find(e => e.slot >= 24) || today[0];
}

// ── Story structure ────────────────────────────────────────────────────────
/** The chronicle costs a few hundred ms, so it is built on first use, after the first picture. */
const story = life => life.story ||= buildChronicle(life);
const MAJOR = new Set(['birth', 'first_child', 'marry', 'divorce', 'partner_death', 'first_job', 'college_graduation', 'premature_death', 'death_cap', 'buy_home', 'studio_light_falls', 'deja_vu_day', 'radio_glitch', 'lifelong_dream', 'lottery_win']);
export const milestones = life => life.ms ||= story(life).milestones.map(m => ({ ...m, name: m.title, headline: m.text, weight: MAJOR.has(m.id) ? 3 : Math.abs(m.tone) }));
export const chapters = life => story(life).chapters;
export const epitaph = life => story(life).epitaph;
export const awards = (life, day) => story(life).achievements.map(a => ({ ...a, earned: a.day != null && a.day <= day }));
const LINES = [['happiness', 'Happiness', '#f3d58a'], ['health', 'Health', '#a6bf92'], ['wealth', 'Wealth', '#9cc9dd'], ['loneliness', 'Loneliness', '#dba0a7']];
/** Yearly means, index = age. */
export const series = life => LINES.map(([key, label, color]) => ({ key, label, color, points: story(life).series[key] }));
const show = s => typeof s.value !== 'number' ? s.value : s.unit === '$' ? '$' + num(s.value) : (Number.isInteger(s.value) ? num(s.value) : s.value) + (['km', 'hours', 'years'].includes(s.unit) ? ' ' + (s.value === 1 ? s.unit.replace(/s$/, '') : s.unit) : '');
export function statGroups(life, day) {
  const groups = new Map();
  for (const s of statsUpTo(life, day)) { if (!groups.has(s.group)) groups.set(s.group, []); groups.get(s.group).push({ id: s.id, label: s.label, raw: s.value, value: show(s) }); }
  return [...groups].map(([title, items]) => ({ title, items }));
}
export { makeRng, INFO, HOBBIES };
export const climateOf = seed => World.climateOf(seed);
