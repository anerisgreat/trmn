#!/usr/bin/env node
// check-stories.mjs — does one thing lead to another? Marks change people and keep their word, causes come before effects, grudges have a reason, heirlooms have one owner at a time.
// node scripts/check-stories.mjs [--lives 250] [--show SEED]
import { simulateLife, EVENT_INFO, getDay } from '../life.js'; import { ADVENTURES } from '../adventures.js'; import { generateDaySchedule, SCENES } from '../schedule.js'; import { keepsakesOn, KEEPSAKES } from '../belongings.js';
import { MARKS, GRIEF, THEMES, HEIRLOOMS, MADE, inTheme, traitsOn, markText, whyOf, tieOn, tieWhy, heirloomsOn } from '../stories.js';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : +process.argv[i + 1]; }, Y = 365.25, title = id => EVENT_INFO[id].name, a1 = d => (d / Y).toFixed(1).padStart(5);
if (process.argv.includes('--show')) {
  const l = simulateLife(arg('show', 37)); console.log(`${l.name}\n\nNever forgotten`); for (const m of l.marks) console.log(a1(m.day), markText(l, m), m.faced ? `(got over it at ${a1(m.faced)})` : '');
  console.log('\nWhy'); for (const [d, es] of l.eventLog) for (const e of es) if (e.why) console.log(a1(d), title(e.id).padEnd(24), whyOf(l, d, e, title));
  console.log('\nHeirlooms'); for (const x of l.heirlooms) { console.log(x.name); for (const h of x.history) console.log(a1(h.day), h.text); }
  console.log('\nTies at the end'); for (const p of l.people.values()) if (p.ties) console.log(String(Math.round(tieOn(p, l.deathDay))).padStart(5), `${p.name} (${p.role})`, tieWhy(p, l.deathDay)?.words || ''); process.exit();
}
const bad = new Map(), fail = (what, at) => bad.set(what, [...(bad.get(what) || []), at]), ids = new Set(), N = arg('lives', 250), free = new Set(ADVENTURES.filter(a => a.over || a.is.has('story')).map(a => a.id)), spots = Object.fromEntries(ADVENTURES.map(a => [a.id, a.scenes.map(x => x.location)]));
let marks = 0, faced = 0, why = 0, moved = 0, none = 0, given = 0, relived = 0, days = 0, broke = 0, drift = 0, things = 0;
for (let s = 0; s < N; s++) {
  const seed = 900 + s * 613, l = simulateLife(seed), ev = [...l.eventLog].flatMap(([d, es]) => es.map(e => ({ d, e }))); marks += l.marks.length; none += !l.marks.length;
  const end = traitsOn(l, l.deathDay); for (const k in end) if (!(end[k] >= 0 && end[k] <= 1)) fail('trait out of range', `${seed} ${k}`); moved += Math.max(...['openness', 'agreeableness', 'neuroticism', 'resilience', 'ambition'].map(k => Math.abs(end[k] - l.traits[k])));
  for (const m of l.marks) {
    ids.add(m.id); if (m.faced != null) { faced++; if (m.faced <= m.day) fail('got over it too early', `${seed} ${m.id}`); } if (!ev.some(x => x.d === m.day && x.e.id === m.event && x.e.mark === m.id)) fail('a mark without its event', `${seed} ${m.id}`);
    if (/\{|somebody|undefined/.test(markText(l, m))) fail('a hole in the text', `${seed} ${markText(l, m)}`);
    if (m.pull < 0) for (const { d, e } of ev) if (d > m.day && d < (m.faced ?? 1e9) && !free.has(e.id) && e.id !== 'learn_swim' && ADVENTURES.some(a => a.id === e.id) && (inTheme(m.theme, e.id) || spots[e.id].some(x => inTheme(m.theme, '', x)))) fail('does what they never do', `${seed} ${m.id}: ${e.id} at ${a1(d)}`);
  }
  for (const { d, e } of ev) if (e.why) { why++; const t = whyOf(l, d, e, title); if (e.why.day > d) fail('the cause comes later', `${seed} ${e.id}`); if (!t || /undefined|\{|somebody/.test(t)) fail('no reason given', `${seed} ${e.id}: ${t}`); if (!e.why.mark && !(l.eventLog.get(e.why.day) || []).some(x => x.id === e.why.id)) fail('a cause that never happened', `${seed} ${e.id} < ${e.why.id} ${e.why.day}`); if (e.id === 'lose_friend') broke++; } else if (e.id === 'lose_friend') drift++;
  things += l.heirlooms.length; for (const x of l.heirlooms) { if (x.history.some((h, i) => i && h.day < x.history[i - 1].day)) fail('a history out of order', `${seed} ${x.name}`); if (x.history.some(h => h.holder === 'star')) given++; for (const { d, e } of ev) if (e.thing === x.name && !x.history.some(h => h.day === d)) fail('an event the thing knows nothing of', `${seed} ${e.id}`); if (!HEIRLOOMS[x.kind] && !Object.values(MADE).some(m => m[0] === x.kind) || !KEEPSAKES.includes(x.kind)) fail('no model', x.kind); }
  for (const p of l.people.values()) for (const x of p.ties || []) if (!(l.eventLog.get(x.day) || []).some(e => e.id === x.id && e.personId === p.id)) fail('a grudge about nothing', `${seed} ${p.id} ${x.id}`);
  for (let d = 4000 + s * 7; d < l.deathDay; d += 1201) { days++; const held = heirloomsOn(l, d); if (held.some(h => !keepsakesOn(l, d).some(k => k.label === h.name))) fail('not on the shelf', `${seed} ${d}`);
    for (const e of generateDaySchedule(getDay(l.buf, d), l.traits, l.eventLog.get(d) || [], d, seed, l.people, l)) if (e.mark) { relived++; const m = l.marks.find(x => x.id === e.mark); if (!m || m.day >= d || e.label !== m.recall) fail('remembers the future', `${seed} ${d}`); } }
}
const check = (ok, t) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${t}`); if (!ok) fail('target', t); }, per = n => (n / N).toFixed(1);
check(marks / N >= 5 && marks / N <= 10, `marks per life: ${per(marks)}`); check(none / N < 0.06, `lives without any: ${none} of ${N}`); check(moved / N > 0.06 && moved / N < 0.3, `how far the most changed trait moved: ${(moved / N).toFixed(2)}`); check(faced / N > 0.5, `got over something: ${per(faced)} per life`);
check(why / N > 7, `events with a cause: ${per(why)} per life`); check(given / things > 0.5, `heirlooms that reach the star: ${given} of ${things}`); check(broke > 0 && broke < drift, `friends lost over something: ${broke}, just so: ${drift}`); check(relived / days > 0.05, `days on which something comes back: ${(100 * relived / days).toFixed(0)} %`);
const never = [...MARKS, ...Object.values(GRIEF)].map(m => m.id).filter(id => !ids.has(id)); check(never.length < 3, `marks never seen: ${never.join(' ') || 'none'}`);
for (const t of Object.keys(THEMES)) if (!Object.keys(SCENES).some(id => inTheme(t, id, SCENES[id].location))) fail('a theme without a scene', t);
for (const [k, v] of bad) console.log(`FAIL ${k}: ${v.length}×  ${v.slice(0, 4).join(' | ')}`); console.log(bad.size ? `${bad.size} FAILED` : 'ok'); process.exit(bad.size ? 1 : 0);
