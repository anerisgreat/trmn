// schedule-debug.mjs — Debug tool for daily schedule generation.
// Usage: node schedule-debug.mjs [options]
//
// Options:
//   --seed <n>         masterSeed (default: random from wall clock)
//   --day  <n>         simulation day 0–36500 (default: random)
//   --age  <n>         age in years, converted to day (overridden by --day)
//   --health <n>       override health 0–100
//   --sick             force sick=true
//   --no-sick          force sick=false
//   --employed         force employed=true
//   --no-employed      force employed=false
//   --retired          force retired=true
//   --married          force married=true
//   --children <n>     override numChildren
//   --friends  <n>     override friendCount
//   --job-tier <n>     override jobTier 0–4
//   --loneliness <n>   override loneliness 0–100
//   --event <id>       inject a life event (repeatable, e.g. --event marry)
//   --help             show this message

import { simulateLife, getDay, DAYS } from './life.js';
import { generateDaySchedule, slotToTime, SLOTS, SCENES } from './schedule.js';

// ─── Arg parsing ──────────────────────────────────────────────────────────────

function parseArgs(argv) {
  if (argv.includes('--help')) {
    process.stdout.write([
      '',
      'Usage: node schedule-debug.mjs [options]',
      '',
      '  --seed <n>         masterSeed (default: wall-clock seconds)',
      '  --day  <n>         simulation day 0–36500',
      '  --age  <n>         age in years (converted to day; --day takes precedence)',
      '  --health <n>       override health 0–100',
      '  --sick             force sick=true',
      '  --no-sick          force sick=false',
      '  --employed         force employed=true',
      '  --no-employed      force employed=false',
      '  --retired          force retired=true',
      '  --married          force married=true',
      '  --children <n>     override numChildren',
      '  --friends <n>      override friendCount',
      '  --job-tier <n>     override jobTier 0–4',
      '  --loneliness <n>   override loneliness 0–100',
      '  --event <id>       inject event id (repeatable)',
      '  --help             show this message',
      '',
    ].join('\n'));
    process.exit(0);
  }

  const overrides = {};
  const events    = [];

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = argv[i + 1];
    switch (a) {
      case '--seed':        overrides.seed        = Number(next); i++; break;
      case '--day':         overrides.day         = Number(next); i++; break;
      case '--age':         overrides.age         = Number(next); i++; break;
      case '--health':      overrides.health      = Number(next); i++; break;
      case '--sick':        overrides.sick        = true;  break;
      case '--no-sick':     overrides.sick        = false; break;
      case '--employed':    overrides.employed    = true;  break;
      case '--no-employed': overrides.employed    = false; break;
      case '--retired':     overrides.retired     = true;  break;
      case '--married':     overrides.married     = true;  break;
      case '--children':    overrides.numChildren = Number(next); i++; break;
      case '--friends':     overrides.friendCount = Number(next); i++; break;
      case '--job-tier':    overrides.jobTier     = Number(next); i++; break;
      case '--loneliness':  overrides.loneliness  = Number(next); i++; break;
      case '--event':       events.push({ id: next }); i++; break;
    }
  }

  return { overrides, events };
}

// ─── Formatting helpers ───────────────────────────────────────────────────────

const LINE = '─'.repeat(62);
const DLINE = '═'.repeat(62);

function header(title) {
  return `\n${DLINE}\n  ${title}\n${DLINE}`;
}

function section(title) {
  return `\n${LINE}\n  ${title}\n${LINE}`;
}

function pad(label, value) {
  return `  ${label.padEnd(18)}${value}`;
}

function fmt(n) {
  return typeof n === 'number' ? n.toFixed(1) : String(n);
}

function flag(label, v) {
  return `${label}=${v ? 'yes' : 'no'}`;
}

// ─── Main ────────────────────────────────────────────────────────────────────

const { overrides, events: injectedEvents } = parseArgs(process.argv.slice(2));

const masterSeed = (overrides.seed !== undefined)
  ? overrides.seed
  : (Date.now() / 1000) | 0;

// Run the full simulation to get real per-character state.
const { traits, buf, eventLog } = simulateLife(masterSeed);

// Determine current day.
let currentDay;
if (overrides.day !== undefined) {
  currentDay = Math.max(0, Math.min(DAYS - 1, overrides.day));
} else if (overrides.age !== undefined) {
  currentDay = Math.max(0, Math.min(DAYS - 1, Math.round(overrides.age * 365.25)));
} else {
  // Random day drawn from this character's living days.
  let lastAlive = 0;
  for (let d = 1; d < DAYS; d++) {
    if (buf[d * 22] === 0) { lastAlive = d - 1; break; }
    lastAlive = d;
  }
  currentDay = Math.floor(Math.random() * (lastAlive + 1));
}

const age      = Math.floor(currentDay / 365.25) | 0;
const today    = { ...getDay(buf, currentDay) };  // mutable copy for overrides

// Apply CLI overrides to the state snapshot.
const overrideKeys = ['health','sick','employed','retired','married','numChildren','friendCount','jobTier','loneliness'];
for (const k of overrideKeys) {
  if (overrides[k] !== undefined) today[k] = overrides[k];
}

// Merge injected events with actual events for this day.
const realEvents    = eventLog.get(currentDay) || [];
const effectiveEvents = [...realEvents, ...injectedEvents];

// ─── Print header ────────────────────────────────────────────────────────────

console.log(header('TRMN Schedule Debug'));
console.log('');
console.log(pad('Seed:',       masterSeed));
console.log(pad('Day:',        `${currentDay}  (age ${age})`));
if (Object.keys(overrides).length > 0) {
  const applied = overrideKeys
    .filter(k => overrides[k] !== undefined)
    .map(k => `${k}=${overrides[k]}`);
  if (applied.length > 0) console.log(pad('Overrides:', applied.join('  ')));
}
if (injectedEvents.length > 0) {
  console.log(pad('Injected events:', injectedEvents.map(e => e.id).join(', ')));
}

// ─── Print character state ────────────────────────────────────────────────────

console.log(section('Character State'));
console.log(`  ${flag('alive', today.alive)}  health=${fmt(today.health)}  ${flag('sick', today.sick)}  ${flag('disabled', today.disabled)}  ${flag('chronic', today.chronicDisease)}`);
console.log(`  ${flag('employed', today.employed)}  jobTier=${today.jobTier}  income=${fmt(today.incomeLevel)}  ${flag('retired', today.retired)}`);
console.log(`  ${flag('married', today.married)}  ${flag('inRel', today.inRelationship)}  ${flag('divorced', today.everDivorced)}  ${flag('widowed', today.widowed)}`);
console.log(`  children=${today.numChildren}  friends=${today.friendCount}  loneliness=${fmt(today.loneliness)}`);
console.log(`  wealth=${fmt(today.wealthLevel)}  debt=${fmt(today.debtLevel)}`);
console.log(`  eduStage=${today.eduStage}  ${flag('inCollege', today.inCollege)}`);

// ─── Print traits ─────────────────────────────────────────────────────────────

console.log(section('Traits'));
const sexLabel = traits.sex === 0 ? 'female' : 'male';
console.log(`  sex=${sexLabel}  introversion=${fmt(traits.introversion)}  ambition=${fmt(traits.ambition)}`);
console.log(`  resilience=${fmt(traits.resilience)}  baseHealth=${fmt(traits.baseHealth)}`);

// ─── Print today's events ─────────────────────────────────────────────────────

console.log(section('Events Today'));
if (effectiveEvents.length === 0) {
  console.log('  (none)');
} else {
  for (const e of effectiveEvents) {
    const extras = [];
    if (e.personId)  extras.push(`person=${e.personId}`);
    if (e.attended !== undefined) extras.push(`attended=${e.attended}`);
    if (injectedEvents.includes(e)) extras.push('(injected)');
    console.log(`  ${e.id}${extras.length ? '  ' + extras.join('  ') : ''}`);
  }
}

// ─── Generate and print schedule ──────────────────────────────────────────────

const schedule = generateDaySchedule(today, traits, effectiveEvents, currentDay, masterSeed);

const totalSlots = schedule.reduce((acc, e) => acc + e.duration, 0);
const SLOT_LABEL_W = 30;
const LOC_W        = 26;

console.log(section(`Schedule  (${totalSlots}/${SLOTS} slots)`));
console.log(`  ${'Time'.padEnd(6)}  ${'Scene'.padEnd(SLOT_LABEL_W)}  ${'Location'.padEnd(LOC_W)}  Dur`);
console.log(`  ${LINE.slice(2)}`);

for (const entry of schedule) {
  const time  = slotToTime(entry.slot);
  const label = entry.label.padEnd(SLOT_LABEL_W);
  const loc   = entry.location.padEnd(LOC_W);
  const dur   = `${entry.duration} slot${entry.duration === 1 ? '' : 's'}`;
  console.log(`  ${time}  ${label}  ${loc}  ${dur}`);
}

console.log('');
