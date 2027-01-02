// news.js — the lines of the strip at the bottom: what is next, what happened, what is never forgotten. → [[title, text], …]
import { ageAt, num, scheduleFor, slotToTime, forecast } from './data.js';
import { channelAt, slotNow, archive } from './live.js';
import { markText } from '../stories.js';
import { occasion } from './occasions.js';
import { sponsorOf } from './adverts.js';
import { awardWeek } from './awards.js';

const DAY = 864e5, SETTLED = 30;                      // a mark is news for a month; after that it is something never forgotten
const isBig = list => list.some(e => Math.abs(e.tone) >= 2);

/** One thing that stayed with somebody, another one every day. */
export function neverForgotten(life, day) {
  const old = (life.marks || []).filter(m => m.day < day - SETTLED);
  return old.length ? markText(life, old[day % old.length], day) : '';
}

function aboutStar(life, ms, channel, quiet) {
  const day = channel.day, slot = slotNow(ms), first = life.name.first, out = [];
  const today = scheduleFor(life, day), events = d => life.events.filter(e => e.day === d);

  const next = today.find(e => e.slot > slot);
  if (next && !/^final_|accident|emergency/.test(next.sceneId)) out.push(['Next', `${slotToTime(next.slot)}  ${next.label}`]);
  const tomorrow = channelAt(life, ms + DAY);
  if (tomorrow.state === 'live' && isBig(events(tomorrow.day))) out.push(['Tomorrow', 'Something big. Clear your evening']);

  for (const e of events(day)) if (e.category !== 'death') out.push(['Today', e.headline || e.name]);
  for (const e of events(day)) if (e.why) out.push(['Why', e.why]);
  const stayed = neverForgotten(life, day);
  if (stayed) out.push(['Never forgotten', stayed]);

  const before = archive(life).findLast(d => d < day);
  if (before != null && ageAt(day) > ageAt(before)) out.push(['Birthday', `${first} is ${ageAt(day)} now`]);
  if (!quiet) {
    const now = today.findLast(e => e.slot <= slot), ad = now && sponsorOf(now, day + (slot >> 2));
    if (ad) out.push(['Sponsor', ad.line]);
  }
  const w = forecast(life, day);
  if (w.headline) out.push(['Weather', `${Math.round(w.lo)}° to ${Math.round(w.hi)}°. ${w.headline}`]);
  out.push(['On air', `Day ${num(channel.n)} of ${first}. It has not been cut`]);
  return out;
}

/** `others`: what is on elsewhere, [{ name, ch, text }]. `quiet`: no adverts today. */
export function newsStrip({ life, ms, quiet, others = [] }) {
  const channel = channelAt(life, ms), holiday = occasion(ms);
  const out = channel.state === 'unborn' ? [['Soon', `${life.fullName} is not born yet. The cameras are in place`]] : aboutStar(life, ms, channel, quiet);
  if (holiday?.name) out.push([holiday.name, holiday.text]);
  if (!holiday?.solemn && awardWeek(ms).on) out.push(['This weekend', 'The weekly awards. See the recap button']);
  for (const x of others) if (x.name !== life.channel.name && x.text) out.push([`Ch ${x.ch}`, `${x.name}: ${x.text}`]);
  return out;
}
