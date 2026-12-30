// guide-worker.js — what is on, on many channels at once, without making the picture wait. A day's programme is kept, a life is not (6 MB each).
import { simulateLife, getDay, EVENT_INFO } from '../life.js';
import { generateDaySchedule } from '../schedule.js';
import { castName } from '../names.js';
import { latest, seasonBy, firstDay } from '../seasons.js';
import { channelAt, slotNow, channelNo } from './live.js';
import { week } from './awards.js';

const days = new Map();
function programme(name, season, ms) {
  const s = seasonBy(season ?? latest(ms)), who = castName(name, s.n); if (!who) return null;
  const key = `${who.seed}:${Math.floor((ms - new Date(ms).getTimezoneOffset() * 60000 - 216e5) / 864e5)}`; if (days.has(key)) return days.get(key);
  const life = simulateLife(who.seed, who); life.channel = { start: Date.parse(s.start), from: firstDay(life) };
  const c = channelAt(life, ms), out = { ch: channelNo(who.seed), state: c.state, age: Math.floor(c.day / 365.25), days: c.days, list: [], big: '' };
  if (c.state === 'live') {
    const events = life.eventLog.get(c.day) || [], state = getDay(life.buf, Math.max(0, Math.min(c.day, life.deathDay - 1)));
    out.list = generateDaySchedule(state, life.traits, events, c.day, who.seed, life.people, life).map(e => [e.slot, e.label]); out.baby = c.day < 365;
    const big = events.map(e => EVENT_INFO[e.id]).find(i => i && i.tone >= 2 && i.category !== 'death'); if (big) out.big = big.name;        // good news only: a death is never announced
  }
  if (days.size > 600) days.clear(); days.set(key, out); return out;
}
/** The last seven days of a channel, for the weekly awards; null when it is not on air or in mourning. */
function judged(name, season, ms) {
  const s = seasonBy(season ?? latest(ms)), who = castName(name, s.n); if (!who) return null;
  const life = simulateLife(who.seed, who); life.masterSeed ??= who.seed; life.channel = { start: Date.parse(s.start), from: firstDay(life) }; const w = week(life, ms); return w && { name, ch: channelNo(who.seed), ...w };
}
onmessage = ({ data: { names, season, ms, awards } }) => {
  if (awards) { postMessage({ awards: names.map(n => { try { return judged(n, season, ms); } catch (e) { console.warn('awards:', n, e.message); return null; } }).filter(Boolean) }); return; }
  for (const name of names) {
    let r = null; try { r = programme(name, season, ms); } catch (e) { console.warn('guide:', name, e.message); }
    if (!r) { postMessage({ name }); continue; } const slot = slotNow(ms), now = r.list.findLast(x => x[0] <= slot);
    postMessage({ name, ch: r.ch, state: r.state, age: r.age, text: r.state === 'unborn' ? (r.days === 1 ? 'Due tomorrow' : `Due in ${r.days} days`) : r.state === 'over' ? `Off air, lived to ${r.age}` : (r.big && `Today: ${r.big.toLowerCase()}`) || now?.[1] || '' });
  }
};
