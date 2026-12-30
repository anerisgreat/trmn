// awards.js — the weekly awards: the last seven days on air of every channel in the viewer's list, judged by Dot and Gus.
// `week()` runs in the guide worker (a life is heavy) and returns the best candidate of one channel for every category;
// `ceremony()` puts the channels next to each other. Runs in Node too. A channel in mourning is left out: nobody wins anything that week.
import { getDay, EVENT_INFO, makeRng } from '../life.js';
import { generateDaySchedule } from '../schedule.js';
import { mealFor } from '../food.js';
import { archive, channelAt } from './live.js';
import { pool } from './quips.js';

const hours = slots => { const h = Math.round(slots / 2) / 2; return h === 0.5 ? 'half an hour' : h === 1 ? 'one hour' : `${h} hours`; }, sum = l => l.reduce((n, e) => n + e.duration, 0);
const longest = l => l.reduce((a, b) => (b.duration > (a?.duration ?? 0) ? b : a), null), kinds = (l, f) => new Set(l.map(f)).size;
const clock = slot => { const m = (360 + slot * 15) % 1440; return `${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const total = re => d => { const l = d.list.filter(e => re.test(`${e.sceneId} ${e.pose}`)), n = sum(l); return n >= 2 && [n, longest(l), hours(n)]; };
/** [id, title, what is read out before the names, judge(day) → [score, scene, words] or false] */
export const CATEGORIES = [
  ['meal', 'Best meal', 'For the best thing on a plate', d => { const m = d.meals.reduce((a, b) => (b.meal.quality > (a?.meal.quality ?? 0) ? b : a), null); return m && [m.meal.quality, m.entry, m.meal.name]; }],
  ['worst_meal', 'Bravest meal', 'For eating it anyway', d => { const m = d.meals.reduce((a, b) => (b.meal.quality < (a?.meal.quality ?? 1) ? b : a), null); return m && m.meal.quality < 0.5 && [1 - m.meal.quality, m.entry, m.meal.name]; }],
  ['sleep', 'Longest sleep', 'For work done lying down', d => { const l = d.list.filter(e => e.pose === 'sleep'), n = sum(l); return n > 24 && [n, longest(l), hours(n)]; }],
  ['ride', 'Longest way there', 'For patience on the road', total(/commute|bus_|transit|traffic|train_ride|sit_drive|_queue|waiting/)],
  ['talk', 'Most talked', 'For words, and the number of them', total(/ talk$|phone$/)],
  ['read', 'Best reader', 'For looking at paper', total(/sit_read$/)],
  ['walk', 'Most steps', 'For going somewhere on foot', total(/ (walk|run)$/)],
  ['music', 'Best noise', 'For music, or something close to it', total(/guitar$|piano$| sing$| dance$/)],
  ['busy', 'Busiest day', 'For not sitting still', d => { const n = kinds(d.list, e => e.sceneId); return n > 11 && [n, longest(d.awake), `${n} things in one day`]; }],
  ['places', 'Most places in a day', 'For opening doors', d => { const n = kinds(d.list, e => e.location); return n > 4 && [n, longest(d.awake.filter(e => !e.location.startsWith('home'))), `${n} places`]; }],
  ['home', 'Best at staying in', 'For never leaving the set', d => { const l = d.awake.filter(e => e.location.startsWith('home')), n = sum(l); return n > 40 && [n, longest(l), `${hours(n)} at home, awake`]; }],
  ['early', 'First one up', 'For seeing the sun before we did', d => { const e = d.awake[0]; return e && e.slot < 8 && [20 - e.slot, e, `up at ${clock(e.slot)}`]; }],
  ['happy', 'Best mood', 'For a face we could use on a poster', d => d.state.happiness > 55 && [d.state.happiness, longest(d.awake), `${Math.round(d.state.happiness)} out of 100`]],
  ['news', 'News of the week', 'For something that does not happen every day', d => { const e = d.events.map(x => EVENT_INFO[x.id]).find(i => i && i.tone >= 1); return e && [e.tone, longest(d.awake), e.name]; }],
];
const DAYS = 7;
/** The best of one channel in its last seven days on air: { name, ch, best: { category: { score, day, entry, words } } }, or null. */
export function week(life, ms) {
  const c = channelAt(life, ms); if (c.state !== 'live') return null;
  const all = archive(life), k = all.indexOf(c.day), days = [...all.slice(Math.max(0, k - DAYS), k)], best = {}; if (!days.length) return null;
  const seen = days.map(day => ({ day, events: life.eventLog.get(day) || [] })); if (seen.some(d => d.events.some(e => EVENT_INFO[e.id]?.category === 'death' || EVENT_INFO[e.id]?.tone <= -2))) return null;
  for (const d of seen) {
    d.state = getDay(life.buf, d.day); d.list = [];
    for (const e of generateDaySchedule(d.state, life.traits, d.events, d.day, life.masterSeed, life.people, life)) { const p = d.list.at(-1); if (p?.sceneId === e.sceneId) p.duration += e.duration; else d.list.push({ ...e }); }
    d.awake = d.list.filter(e => e.pose !== 'sleep' && !e.absent); if (!d.awake.length) continue;
    d.meals = d.awake.filter(e => /eat|breakfast|lunch|dinner/.test(`${e.pose} ${e.sceneId}`)).map(entry => { try { return { entry, meal: mealFor(life, d.day, entry.slot, entry) }; } catch { return null; } }).filter(x => x?.meal?.name && x.meal.quality != null);
    for (const [id, , , judge] of CATEGORIES) { const r = judge(d); if (r && r[1] && !(best[id]?.score >= r[0])) best[id] = { score: r[0], day: d.day, entry: r[1], words: r[2] }; }
  }
  return { best };
}
/** Which week it is, by its Friday: the awards are offered from Friday to Sunday, once a week. */
export function awardWeek(ms) { const d = new Date(ms), wd = (d.getDay() + 2) % 7, f = new Date(d.getFullYear(), d.getMonth(), d.getDate() - wd, 12); return { on: wd < 3, key: `${f.getFullYear()}-${f.getMonth() + 1}-${f.getDate()}`, n: Math.floor(f.getTime() / 6048e5) }; }

export const LINES = {
  open: pool(`
    Good evening, and welcome to the awards. | I am wearing the jacket.
    It is the end of the week. | Somebody has to win something.
    The envelopes are here. | They are still warm. I was sitting on them.
    A big night for small things. | The best kind of night.
    We have watched everything. | Everything. My eyes are square.
    Nobody knows they are nominated. | That keeps it honest.
    Please hold your applause. | I cannot hold it. Go on, Dot.
    The jury is me. | And me. We did not agree on anything.
    Tonight we give out statues. | They are spoons. We painted them.
    Welcome to the weekly awards. | There is a carpet. It is a bath mat.`),
  names: pool(`
    And here are the nominated.
    The jury needed two pots of tea for this one.
    We looked at every minute of it.
    This was a strong week for it. | We say that every week.
    Drum roll. | I do not have a drum. I have a desk.
    Quiet, please. | That was my chair.
    I have the envelope. | It is a gas bill. The other one, Gus.
    I would have liked to win this myself. | You were not on the list, Gus.`),
  winner: pool(`
    And the spoon goes to {name}. | Well deserved. They have no idea.
    {name}! | I knew it. I wrote it down after.
    The winner is {name}. | Somebody clap. I am holding the envelope.
    It is {name}. | They would like to thank nobody. They do not know.
    {name} takes it home. | They are home already.
    {name}, and it was not close. | It was a little close. We measured.
    This one belongs to {name}. | We will leave it by the door.
    It says {name}. | It says it twice. I checked with a ruler.
    {name} wins. | I am not crying. It is the lamp.
    Ladies and gentlemen: {name}. | And everybody else: next week.`),
  only: pool(`
    There was one name on the list. | A tense evening.
    Only {name} was nominated. | And still I was nervous.
    {name} wins against nobody. | Nobody played well.
    The winner, out of one, is {name}. | A clear result.
    {name} again. | Who else? You only watch {name}.
    No competition this week. | {name} would have won anyway. Probably.`),
  close: pool(`
    That was the awards. | I am keeping the jacket on.
    Same time next week. | Same spoons.
    If your favourite did not win, it was Gus. | It was a fair spoon.
    Thank you to the jury. | You are welcome. You are welcome.
    Now they all go back to their lives. | They never left them. That is the good part.
    Good night, winners. | Good night, everybody else. You were close.`),
};
/** The show itself. `list`: [{ name, best }]. → { open, close, prizes: [{ id, title, ask, names, nominees, winner, lines }] } or null when there is nothing to give. */
export function ceremony(list, ms, prizes = 3) {
  const at = awardWeek(ms), r = makeRng(at.n, 1600100), one = l => l[(r() * l.length) | 0], left = CATEGORIES.map(c => [c, list.filter(x => x.best[c[0]]).sort((a, b) => b.best[c[0]].score - a.best[c[0]].score || (a.name < b.name ? -1 : 1))]).filter(x => x[1].length), out = [], won = new Map(), said = new Set();
  const fresh = l => { const f = l.filter(x => !said.has(x)), x = one(f.length ? f : l); said.add(x); return x; };
  while (out.length < prizes && left.length) {      // a category with a contest comes first, and a channel that has not won yet
    const w = left.map(([, l]) => (l.length > 1 ? 2 : 1) * (won.has(l[0].name) ? 0.25 : 1)); let x = r() * w.reduce((a, b) => a + b), i = 0; while (i < w.length - 1 && (x -= w[i]) > 0) i++;
    const [[id, title, ask], l] = left.splice(i, 1)[0], names = l.slice(0, 3).map(y => ({ name: y.name, ...y.best[id] })), win = names[0]; won.set(win.name, true);
    out.push({ id, title, ask, names: fresh(LINES.names), nominees: [...names].sort((a, b) => (a.name < b.name ? -1 : 1)), winner: win, lines: fresh(names.length > 1 ? LINES.winner : LINES.only).map(t => t.replaceAll('{name}', win.name)) });
  }
  return out.length ? { key: at.key, open: one(LINES.open), close: one(LINES.close), prizes: out } : null;
}
