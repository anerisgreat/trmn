import { simulateLife, getDay, DAYS, FIELDS, F } from './life.js';

const N = 1000;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function mean(arr) {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

function pct(arr, p) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * p / 100))];
}

function pctTrue(arr) {
  return ((arr.filter(Boolean).length / arr.length) * 100).toFixed(1) + '%';
}

function fmt(n) {
  return typeof n === 'number' ? n.toFixed(1) : n;
}

function row(label, ...vals) {
  const padded = label.padEnd(30);
  return padded + vals.map(v => String(v).padStart(9)).join('');
}

function header(title) {
  const line = '─'.repeat(60);
  return `\n${line}\n  ${title}\n${line}`;
}

// ─── Per-life analysis ────────────────────────────────────────────────────────

function analyze(traits, buf, eventLog) {
  // eventLog values are now Array<{id, personId?, attended?}>
  // Find death day (first day where alive=0 after birth)
  let deathDay = 0;
  for (let d = 1; d < DAYS; d++) {
    if (buf[d * FIELDS + F.ALIVE] === 0) { deathDay = d - 1; break; }
    deathDay = d;
  }

  const deathAge = (deathDay / 365.25) | 0;
  const final = getDay(buf, deathDay);

  // Event counts
  const counts = {};
  for (const [, evs] of eventLog) {
    for (const ev of evs) counts[ev.id] = (counts[ev.id] || 0) + 1;
  }

  // Illness recovery times: days between illness_acute and next illness_recovery
  const recoveryTimes = [];
  let illnessDay = null;
  const sortedDays = [...eventLog.keys()].sort((a, b) => a - b);
  for (const d of sortedDays) {
    const evs = eventLog.get(d);
    if (evs.some(e => e.id === 'illness_acute')) illnessDay = d;
    if (evs.some(e => e.id === 'illness_recovery') && illnessDay !== null) {
      recoveryTimes.push(d - illnessDay);
      illnessDay = null;
    }
  }

  // Peak scans over lifetime
  let peakFriends = 0;
  let peakJobTier = 0;
  for (let d = 0; d <= deathDay; d++) {
    const fc = buf[d * FIELDS + F.FRIENDS];
    const jt = buf[d * FIELDS + F.JOB_TIER];
    if (fc > peakFriends) peakFriends = fc;
    if (jt > peakJobTier) peakJobTier = jt;
  }

  return { deathAge, deathDay, traits, final, counts, recoveryTimes, peakFriends, peakJobTier };
}

// ─── Simulate ─────────────────────────────────────────────────────────────────

process.stderr.write(`Simulating ${N} lives...\n`);
const results = [];
for (let i = 0; i < N; i++) {
  if (i > 0 && i % 100 === 0) process.stderr.write(`  ${i}/${N}\n`);
  const { traits, buf, eventLog } = simulateLife(i);
  results.push(analyze(traits, buf, eventLog));
}
process.stderr.write(`  ${N}/${N} done.\n\n`);

// ─── Print statistics ─────────────────────────────────────────────────────────

const R = results;
const c = (id) => R.map(r => r.counts[id] || 0);
const finals = R.map(r => r.final);
const traits = R.map(r => r.traits);

console.log(`\n${'='.repeat(60)}`);
console.log(`  TRMN Life Statistics  (N=${N})`);
console.log('='.repeat(60));

// ── Demographics ──────────────────────────────────────────────────────────────
const ages = R.map(r => r.deathAge);
console.log(header('Demographics'));
console.log(row('Age at death',    'mean', 'p10', 'p25', 'p50', 'p75', 'p90', 'min', 'max'));
console.log(row('',
  fmt(mean(ages)), pct(ages,10), pct(ages,25), pct(ages,50),
  pct(ages,75), pct(ages,90), Math.min(...ages), Math.max(...ages)
));
console.log('');
console.log(row('Died before 18',   pctTrue(ages.map(a => a < 18))));
console.log(row('Died before 40',   pctTrue(ages.map(a => a < 40))));
console.log(row('Survived to 65',   pctTrue(ages.map(a => a >= 65))));
console.log(row('Survived to 100',  pctTrue(ages.map(a => a >= 100))));
console.log('');

// Death by decade
const decadeLabels = ['0-9','10-19','20-29','30-39','40-49','50-59','60-69','70-79','80-89','90-99','100'];
const decades = decadeLabels.map((_, i) =>
  i < 10
    ? R.filter(r => r.deathAge >= i*10 && r.deathAge < (i+1)*10).length
    : R.filter(r => r.deathAge >= 100).length
);
console.log('  Age distribution:');
decadeLabels.forEach((lbl, i) => {
  const count = decades[i];
  const bar = '#'.repeat(Math.round(count / N * 40));
  console.log(`    ${lbl.padStart(6)}  ${String(count).padStart(4)}  ${bar}`);
});
console.log('');
console.log(row('Female / Male',
  pctTrue(traits.map(t => t.sex === 0)),
  pctTrue(traits.map(t => t.sex === 1))
));

// ── Traits (RNG sanity check) ─────────────────────────────────────────────────
console.log(header('Birth Traits (means — should all be ~0.50)'));
console.log(row('Introversion',  fmt(mean(traits.map(t => t.introversion)))));
console.log(row('Ambition',      fmt(mean(traits.map(t => t.ambition)))));
console.log(row('Resilience',    fmt(mean(traits.map(t => t.resilience)))));
console.log(row('Base health',   fmt(mean(traits.map(t => t.baseHealth)))));

// ── Relationships ─────────────────────────────────────────────────────────────
console.log(header('Relationships'));
const everInRel    = R.map(r => (r.counts['meet_partner'] || 0) > 0);
const everMarried  = R.map(r => (r.counts['marry'] || 0) > 0);
const marriedAtDeath = finals.map(f => f.married);
const marriageCount  = c('marry');
const everDivorced   = finals.map(f => f.everDivorced);
const divorceCount   = finals.map(f => f.divorceCount);
const widowedAtDeath = finals.map(f => f.widowed);
const nonMaritalRels = R.map(r => Math.max(0, (r.counts['meet_partner'] || 0) - (r.counts['marry'] || 0)));

console.log(row('Ever in a relationship',      pctTrue(everInRel)));
console.log(row('Ever married',                pctTrue(everMarried)));
console.log(row('Married at death',            pctTrue(marriedAtDeath)));
console.log(row('Mean marriages per life',     fmt(mean(marriageCount))));
console.log(row('Ever divorced',               pctTrue(everDivorced)));
console.log(row('Mean divorces per life',      fmt(mean(divorceCount))));
console.log(row('Widowed at death',            pctTrue(widowedAtDeath)));
console.log(row('Mean non-marital rels',       fmt(mean(nonMaritalRels))));

// ── Family ────────────────────────────────────────────────────────────────────
console.log(header('Family'));
const kidCount = finals.map(f => f.numChildren);
console.log(row('With any children',   pctTrue(kidCount.map(k => k > 0))));
console.log(row('Mean children',       fmt(mean(kidCount))));
const kidBuckets = [0,1,2,3].map(k => pctTrue(kidCount.map(c => c === k)));
console.log(row('0 / 1 / 2 / 3 / 4+',
  ...kidBuckets,
  pctTrue(kidCount.map(c => c >= 4))
));

// ── Health ────────────────────────────────────────────────────────────────────
console.log(header('Health'));
const illnesses   = c('illness_acute');
const minorInj    = c('injury_minor');
const seriousInj  = c('injury_serious');
const chronic     = finals.map(f => f.chronicDisease);
const disabled    = finals.map(f => f.disabled);
const sickAtDeath = finals.map(f => f.sick);
const accidents   = c('serious_accident');

console.log(row('Mean acute illnesses',       fmt(mean(illnesses))));
console.log(row('Mean minor injuries',        fmt(mean(minorInj))));
console.log(row('Mean serious injuries',      fmt(mean(seriousInj))));
console.log(row('With chronic disease',       pctTrue(chronic)));
console.log(row('Disabled at death',          pctTrue(disabled)));
console.log(row('Sick at death',              pctTrue(sickAtDeath)));
console.log(row('Had serious accident',       pctTrue(accidents.map(n => n > 0))));

const allRecovery = R.flatMap(r => r.recoveryTimes);
if (allRecovery.length) {
  console.log(row('Illness recovery (days)',
    'mean', 'p50', 'p90'
  ));
  console.log(row('',
    fmt(mean(allRecovery)), pct(allRecovery, 50), pct(allRecovery, 90)
  ));
}

// ── Career ────────────────────────────────────────────────────────────────────
console.log(header('Career'));
const everEmployed   = R.map(r => (r.counts['first_job'] || 0) > 0 || (r.counts['new_job'] || 0) > 0);
const college        = R.map(r => (r.counts['college_enrollment'] || 0) > 0);
const retiredAtDeath = finals.map(f => f.retired);
const unemployedAtDeath = finals.map(f => !f.employed && !f.retired);
const peakTier       = R.map(r => r.peakJobTier);
const jobLosses      = c('job_loss');
const incomeAtDeath  = finals.map(f => f.incomeLevel);

console.log(row('Ever employed',           pctTrue(everEmployed)));
console.log(row('College educated',        pctTrue(college)));
console.log(row('Retired at death',        pctTrue(retiredAtDeath)));
console.log(row('Unemployed at death',     pctTrue(unemployedAtDeath)));
console.log(row('Mean peak job tier',      fmt(mean(peakTier))));
console.log(row('Mean job losses',         fmt(mean(jobLosses))));
console.log(row('Mean income at death',    fmt(mean(incomeAtDeath))));

// Job tier distribution at death
const tierAtDeath = finals.map(f => f.jobTier);
const tierLabels  = ['0 (none)','1 (entry)','2 (mid)','3 (senior)','4 (exec)'];
console.log('  Job tier at death:');
tierLabels.forEach((lbl, i) =>
  console.log(`    ${lbl.padEnd(14)} ${pctTrue(tierAtDeath.map(t => t === i))}`)
);

// ── Social & Financial ────────────────────────────────────────────────────────
console.log(header('Social'));
const friendsAtDeath  = finals.map(f => f.friendCount);
const peakFriends     = R.map(r => r.peakFriends);
const friendsGained   = c('gain_friend');
const friendsLost     = c('lose_friend');
const moves           = c('move_city');

console.log(row('Mean friends at death',    fmt(mean(friendsAtDeath))));
console.log(row('Mean peak friends',        fmt(mean(peakFriends))));
console.log(row('Mean friends gained',      fmt(mean(friendsGained))));
console.log(row('Mean friends lost',        fmt(mean(friendsLost))));
console.log(row('Mean city moves',          fmt(mean(moves))));

console.log(header('Financial'));
const wealthAtDeath  = finals.map(f => f.wealthLevel);
const debtAtDeath    = finals.map(f => f.debtLevel);
const everBankrupt   = R.map(r => (r.counts['bankruptcy'] || 0) > 0);
const everWindfall   = R.map(r => (r.counts['financial_windfall'] || 0) > 0);
const houseFires     = R.map(r => (r.counts['house_fire'] || 0) > 0);

console.log(row('Mean wealth at death',     fmt(mean(wealthAtDeath))));
console.log(row('Mean debt at death',       fmt(mean(debtAtDeath))));
console.log(row('Ever bankrupt',            pctTrue(everBankrupt)));
console.log(row('Ever had windfall',        pctTrue(everWindfall)));
console.log(row('Ever had house fire',      pctTrue(houseFires)));

console.log('\n' + '='.repeat(60) + '\n');
