// schedule-debug.mjs — Debug tool for daily schedule generation.
// Usage: node schedule-debug.mjs [options]   (--help lists them)

import { simulateLife, getDay, DAYS, HOBBIES } from './life.js';
import { climateOf, weatherAt } from './world.js';
import { generateDaySchedule, slotToTime, calendarFor, weatherFor, SLOTS, SCENES } from './schedule.js';

const HELP = `
Usage: node schedule-debug.mjs [options]

  --seed <n>         masterSeed (default: wall-clock seconds)
  --day  <n>         simulation day 0–36500
  --age  <n>         age in years (converted to day; --day takes precedence)
  --week             print seven days, starting at the chosen day
  --health <n>       override health 0–100
  --sick             force sick=true
  --no-sick          force sick=false
  --employed         force employed=true
  --no-employed      force employed=false
  --retired          force retired=true
  --married          force married=true
  --children <n>     override numChildren
  --friends <n>      override friendCount
  --job-tier <n>     override jobTier 0–4
  --job <n>          override jobCategory 1 service, 2 professional, 3 trade, 4 creative
  --housing <n>      override housing 0–5
  --pet <n>          override pet 0–3
  --hobby <n>        override hobby 0–36
  --hobby2 <n>       override the second hobby 0–36
  --skill <n>        override hobbySkill 0–100
  --loneliness <n>   override loneliness 0–100
  --event <id>       inject event id (repeatable)
  --help             show this message
`;

const NUMBERS = { '--health': 'health', '--children': 'numChildren', '--friends': 'friendCount', '--job-tier': 'jobTier',
  '--job': 'jobCategory', '--housing': 'housing', '--pet': 'pet', '--hobby': 'hobby', '--hobby2': 'hobby2', '--skill': 'hobbySkill', '--loneliness': 'loneliness' };
const FLAGS = { '--sick': { sick: true }, '--no-sick': { sick: false }, '--employed': { employed: true },
  '--no-employed': { employed: false }, '--retired': { retired: true, employed: false }, '--married': { married: true, inRelationship: true } };

function parseArgs(argv) {
  const opts = { overrides: {}, events: [], week: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined) fail(`${a} needs a value`);
      return v;
    };
    const number = () => { const v = value(), n = Number(v); if (!Number.isFinite(n)) fail(`${a} needs a number, got ${v}`); return n; };
    if (a === '--help')         { process.stdout.write(HELP + '\n'); process.exit(0); }
    else if (a === '--seed')    opts.seed = number() >>> 0;
    else if (a === '--day')     opts.day = number() | 0;
    else if (a === '--age')     opts.age = number();
    else if (a === '--week')    opts.week = true;
    else if (a === '--event')   opts.events.push(value());
    else if (NUMBERS[a])        opts.overrides[NUMBERS[a]] = number();
    else if (FLAGS[a])          Object.assign(opts.overrides, FLAGS[a]);
    else fail(`Unknown option ${a} (try --help)`);
  }
  return opts;
}
function fail(message) { console.error(message); process.exit(1); }

const SEASONS  = ['winter', 'spring', 'summer', 'autumn'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const line = '─'.repeat(62), double = '═'.repeat(62);
const yn  = v => (v ? 'yes' : 'no');
const num = v => (typeof v === 'number' ? v.toFixed(1) : '?');
const section = title => console.log(`\n${line}\n  ${title}\n${line}`);

const opts = parseArgs(process.argv.slice(2));
const seed = opts.seed ?? (Date.now() / 1000) >>> 0;
const life = simulateLife(seed);
const day  = Math.max(0, Math.min(DAYS - 1,
  opts.day ?? (opts.age !== undefined ? Math.ceil(opts.age * 365.25) : seed % (life.deathDay ?? 25000))));

function dayOf(d, inject) {
  const state  = { ...getDay(life.buf, d), ...opts.overrides };
  const events = [...(life.eventLog.get(d) ?? []), ...inject.map(id => ({ id, attended: true }))];
  return { state, events, cal: calendarFor(seed, d), weather: weatherFor(seed, d),
           schedule: generateDaySchedule(state, life.traits, events, d, seed, life.people, life) };
}

function describeDay({ cal, weather }) {
  return [WEEKDAYS[cal.weekday], SEASONS[cal.season], weather, cal.holiday, cal.birthday && 'birthday'].filter(Boolean).join(', ');
}

function printSchedule(schedule, d) {
  const total = schedule.reduce((n, e) => n + e.duration, 0);
  section(`Schedule  (${total}/${SLOTS} slots)`);
  const hours = [8, 11, 14, 17, 20, 23].map(h => { const w = weatherAt(seed, d, h); return `${h}h ${w.storm ? 'storm' : w.kind} ${Math.round(w.temp)}°`; });
  console.log(`  ${hours.join('  ')}\n`);
  console.log(`  ${'Time'.padEnd(7)}${'Dur'.padEnd(5)}${'Scene'.padEnd(26)}${'Location'.padEnd(22)}${'Pose'.padEnd(10)}Cast`);
  for (const e of schedule)
    console.log(`  ${slotToTime(e.slot).padEnd(7)}${String(e.duration).padEnd(5)}${e.sceneId.padEnd(26)}${e.location.padEnd(22)}${e.pose.padEnd(10)}${e.absent ? '(off camera) ' : ''}${e.cast.join(' ')}`);
}

const today = dayOf(day, opts.events);
const { state: st, events } = today;

console.log(`\n${double}\n  TRMN Schedule Debug  (${Object.keys(SCENES).length} scenes)\n${double}\n`);
console.log(`  Seed:             ${seed}`);
console.log(`  Day:              ${day}  (age ${Math.floor(day / 365.25)})`);
console.log(`  Calendar:         ${describeDay(today)}`);
const job = life.jobs?.findLast(j => j.from <= day && (j.to == null || day < j.to));
console.log(`  Climate:          ${climateOf(seed).name}`);
console.log(`  Job:              ${job ? `${job.fullTitle ?? job.title} (${job.work ?? '?'})` : 'none'}`);
console.log(`  Quirks:           ${(life.quirks ?? []).map(q => q.name).join(', ') || 'none'}`);
if (opts.events.length) console.log(`  Injected events:  ${opts.events.join(', ')}`);
if (!st.alive) console.log('  Not alive on this day');

section('Character State');
console.log(`  alive=${yn(st.alive)}  health=${num(st.health)}  sick=${yn(st.sick)}  disabled=${yn(st.disabled)}  chronic=${yn(st.chronicDisease)}`);
console.log(`  employed=${yn(st.employed)}  job=${st.jobCategory ?? '?'}  jobTier=${st.jobTier}  income=${num(st.incomeLevel)}  retired=${yn(st.retired)}`);
console.log(`  married=${yn(st.married)}  inRel=${yn(st.inRelationship)}  divorced=${yn(st.everDivorced)}  widowed=${yn(st.widowed)}`);
console.log(`  children=${st.numChildren}  grandchildren=${st.grandchildren ?? '?'}  friends=${st.friendCount}  loneliness=${num(st.loneliness)}`);
console.log(`  wealth=${num(st.wealthLevel)}  debt=${num(st.debtLevel)}  housing=${st.housing ?? '?'}  pet=${st.pet ?? '?'}  hobby=${HOBBIES[st.hobby] || 'none'} (skill ${num(st.hobbySkill)})  hobby2=${HOBBIES[st.hobby2] || 'none'}`);
console.log(`  happiness=${num(st.happiness)}  stress=${num(st.stress)}  addiction=${yn(st.addiction)}  eduStage=${st.eduStage}  inCollege=${yn(st.inCollege)}`);

section('Traits');
const tr = life.traits;
console.log(`  sex=${tr.sex ? 'male' : 'female'}  introversion=${num(tr.introversion)}  ambition=${num(tr.ambition)}`);
console.log(`  resilience=${num(tr.resilience)}  baseHealth=${num(tr.baseHealth)}`);

section('Events Today');
if (!events.length) console.log('  (none)');
events.forEach((e, i) => console.log(`  ${e.id}${e.personId ? `  ${e.personId}` : ''}${i >= events.length - opts.events.length ? '  (injected)' : ''}`));

printSchedule(today.schedule, day);

if (opts.week) {
  for (let d = day + 1; d < Math.min(day + 7, DAYS); d++) {
    const next = dayOf(d, []);
    console.log(`\n${double}\n  Day ${d}: ${describeDay(next)}${next.events.length ? `  [${next.events.map(e => e.id).join(', ')}]` : ''}`);
    if (!next.state.alive) { console.log('  Not alive on this day'); break; }
    printSchedule(next.schedule, d);
  }
}
console.log('');
