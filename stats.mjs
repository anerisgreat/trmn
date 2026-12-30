// Aggregate statistics over many simulated lives.
//   node stats.mjs [--n 1000] [--workers 4] [--json]
// Seeds 0..n-1 are sharded over worker threads; the result does not depend on the worker count.

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { pathToFileURL } from 'node:url';
import { simulateLife, getDay, FIELDS, F, EVENT_INFO, HOBBIES, HOBBY_INFO, HOUSING } from './life.js';
import { climateOf } from './world.js';

const YEAR = 365.25;

// ─── Sharding (also used by scripts/check-life.mjs) ───────────────────────────

/**
 * Run the module at `url` in `workers` threads. Each thread gets workerData.seeds and posts one
 * array of results in the same order. Resolves to the results ordered by seed.
 */
export async function shard(url, n, workers) {
  const out = new Array(n);
  await Promise.all(Array.from({ length: Math.min(workers, n) }, (_, w) => new Promise((resolve, reject) => {
    const seeds = [];
    for (let i = w; i < n; i += workers) seeds.push(i);
    const worker = new Worker(new URL(url), { workerData: { shard: url, seeds } });
    worker.once('message', res => { seeds.forEach((seed, i) => { out[seed] = res[i]; }); resolve(); });
    worker.once('error', reject);
    worker.once('exit', code => { if (code) reject(new Error(`worker exited with ${code}`)); });
  })));
  return out;
}

export function parseArgs(argv, defaults) {
  const o = { ...defaults };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].replace(/^--/, '');
    if (!argv[i].startsWith('--') || !(key in o)) throw new Error(`unknown argument ${argv[i]}`);
    if (typeof o[key] === 'boolean') { o[key] = true; continue; }
    o[key] = Number(argv[++i]);
    if (!Number.isInteger(o[key]) || o[key] < 1) throw new Error(`--${key} needs a positive integer`);
  }
  return o;
}

// ─── Per-life summary ─────────────────────────────────────────────────────────

export function summarize(life) {
  const { traits, buf, eventLog, people, deathDay, causeOfDeath, jobs, places } = life;
  const counts = {}, first = {};
  let kidIllness = 0, adultIllness = 0, illDay = -1;
  const recovery = [];
  for (const [d, evs] of eventLog) for (const { id } of evs) {
    counts[id] = (counts[id] || 0) + 1;
    first[id] ??= d / YEAR;
    if (id === 'illness_acute') { illDay = d; if (d < 12 * YEAR) kidIllness++; else if (d >= 25 * YEAR && d < 65 * YEAR) adultIllness++; }
    if (id === 'illness_recovery' && illDay >= 0) { recovery.push(d - illDay); illDay = -1; }
  }
  const sum = { happiness: 0, stress: 0, loneliness: 0, health: 0 };
  let peakFriends = 0, peakTier = 0, everUnemployed = false, worked = false, retiredAt = null, peakFame = 0, daysMarried = 0;
  const wealthAt = {}, hobbyDays = new Array(HOBBIES.length).fill(0), skillAt = {};
  let peakSkill = 0, two = 0, started = -1;
  const grown = { cooking: 0, familyBond: 0, purpose: 0, wealth: 0, days: 0 };
  for (let d = 0; d < deathDay; d++) {
    const o = d * FIELDS;
    sum.happiness += buf[o + F.HAPPY]; sum.stress += buf[o + F.STRESS]; sum.loneliness += buf[o + F.LONELY]; sum.health += buf[o + F.HEALTH];
    if (buf[o + F.FRIENDS] > peakFriends) peakFriends = buf[o + F.FRIENDS];
    if (buf[o + F.JOB_TIER] > peakTier) peakTier = buf[o + F.JOB_TIER];
    if (buf[o + F.FAME] > peakFame) peakFame = buf[o + F.FAME];
    if (buf[o + F.MARRIED]) daysMarried++;
    if (buf[o + F.EMPLOYED]) worked = true;
    else if (worked && !buf[o + F.RETIRED] && !buf[o + F.IN_COLLEGE]) everUnemployed = true;
    if (buf[o + F.RETIRED] && retiredAt === null) retiredAt = d / YEAR;
    const h = buf[o + F.HOBBY], skill = buf[o + F.HOBBY_SKILL];
    hobbyDays[h]++;
    if (buf[o + F.HOBBY2]) two++;
    if (skill > peakSkill) peakSkill = skill;
    if (!h || d && buf[o - FIELDS + F.HOBBY] !== h) started = h ? d : -1;      // skill after 1, 5 and 15 unbroken years
    if (started >= 0) for (const n of [1, 5, 15]) if (d - started === Math.round(n * YEAR)) (skillAt[n] ||= []).push(skill);
    if (d >= 25 * YEAR) { grown.days++; grown.cooking += buf[o + F.COOKING]; grown.familyBond += buf[o + F.BOND]; grown.purpose += buf[o + F.PURPOSE]; grown.wealth += buf[o + F.WEALTH]; }
    if (d % 3652 === 0 && d) wealthAt[Math.round(d / 365.2)] = buf[o + F.WEALTH];
  }
  const days = Math.max(1, deathDay);
  const adultYears = Math.max(0, Math.min(65, deathDay / YEAR) - 25);
  return {
    age: deathDay / YEAR, cause: causeOfDeath, reachedCap: deathDay === 36500, traits, counts, first,
    final: getDay(buf, deathDay), born: [...people.keys()].filter(id => id.startsWith('child_')).length,
    mean: Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, v / days])),
    peakFriends, peakTier, peakFame, everUnemployed, worked, retiredAt, daysMarried, wealthAt,
    kidIllness: deathDay >= 12 * YEAR ? kidIllness / 12 : null, adultIllness: adultYears > 10 ? adultIllness / adultYears : null,
    hobbyDays, skillAt, peakSkill, twoHobbies: two / days, climate: climateOf(life.masterSeed).id, countries: life.countries.length,
    grown: grown.days ? Object.fromEntries(Object.entries(grown).map(([k, v]) => [k, v / grown.days])) : null,
    goals: life.goals.map(g => ({ id: g.id, end: g.doneDay !== null ? 'done' : g.droppedDay !== null ? 'dropped' : 'open' })), quirks: life.quirks.map(q => q.id),
    events: Object.values(counts).reduce((a, b) => a + b, 0), big: Object.entries(counts).reduce((a, [id, n]) => a + (Math.abs(EVENT_INFO[id].tone) === 2 ? n : 0), 0),
    recovery, jobs: jobs.filter(j => !j.promoted).length, places: places.length,
    collegeGrad: [...eventLog.values()].some(evs => evs.some(e => e.id === 'graduation_party' && e.level === 'college')),
  };
}

export const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
export const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
export const share = a => (a.length ? 100 * a.filter(Boolean).length / a.length : 0);
export const quantile = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
export const corr = (a, b) => {
  const ma = mean(a), mb = mean(b);
  return mean(a.map((x, i) => (x - ma) * (b[i] - mb))) / (sd(a) * sd(b) || 1);
};
const tally = a => { const m = {}; for (const x of a) m[x] = (m[x] || 0) + 1; return m; };

function hobbyShare(R) {
  const sum = HOBBIES.map((_, i) => R.reduce((a, r) => a + r.hobbyDays[i], 0)), all = sum.reduce((a, b) => a + b, 0) - sum[0];
  return Object.fromEntries(HOBBIES.map((h, i) => [h + ' %', 100 * sum[i] / all]).slice(1));
}

/** Everything below is computed from the per-life summaries, in seed order. */
export function aggregate(R) {
  const n = R.length;
  const final = k => R.map(r => r.final[k]);
  const c = id => R.map(r => r.counts[id] || 0);
  const ever = id => share(c(id));
  const firsts = id => R.map(r => r.first[id]).filter(x => x !== undefined);
  const ages = R.map(r => r.age);
  const trait = k => R.map(r => r.traits[k]);
  const adults = R.filter(r => r.age >= 65), grown = R.filter(r => r.grown);
  const num = (a, p = false) => (p ? { p10: quantile(a, 0.1), p50: quantile(a, 0.5), p90: quantile(a, 0.9) } : mean(a));
  return {
    n,
    lifespan: {
      'mean age at death': mean(ages), ...num(ages, true),
      'died before 18 %': share(ages.map(a => a < 18)), 'died before 40 %': share(ages.map(a => a < 40)),
      'reached 65 %': share(ages.map(a => a >= 65)), 'reached 90 %': share(ages.map(a => a >= 90)), 'reached 100 (cap) %': share(R.map(r => r.reachedCap)),
      'female %': share(trait('sex').map(x => x === 0)),
    },
    causes: Object.fromEntries(Object.entries(tally(R.map(r => r.cause))).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k + ' %', 100 * v / n])),
    traits: Object.fromEntries(['introversion', 'ambition', 'resilience', 'baseHealth', 'openness', 'conscientiousness', 'extraversion', 'agreeableness', 'neuroticism'].map(k => [k, mean(trait(k))])),
    love: {
      'ever in a relationship %': share(R.map(r => r.counts.meet_partner || r.counts.workplace_romance)), 'ever married %': ever('marry'),
      'first marriage, median age': quantile(firsts('marry'), 0.5), 'marriages per life': mean(c('marry')), 'years married': mean(R.map(r => r.daysMarried / YEAR)),
      'ever divorced %': ever('divorce'), 'widowed at death %': share(final('widowed')), 'married at death %': share(final('married')),
    },
    family: {
      'childless %': share(R.map(r => r.born === 0)), 'children, mean': mean(R.map(r => r.born)), 'first child, median age': quantile(firsts('first_child'), 0.5),
      ...Object.fromEntries([0, 1, 2, 3, 4, 5].map(k => [`${k} children %`, share(R.map(r => r.born === k))])),
      'grandchildren, mean': mean(c('grandchild_born')), 'pets, mean': mean(c('adopt_pet')),
    },
    education: {
      'college enrolled %': ever('college_enrollment'), 'college graduated %': share(R.map(r => r.collegeGrad)), 'dropped out %': ever('college_dropout'),
      'scholarship %': ever('scholarship'), 'knowledge at death': mean(final('knowledge')),
    },
    career: {
      'ever employed %': share(R.map(r => r.worked)), ...Object.fromEntries(['none', 'entry', 'mid', 'senior', 'exec'].map((k, i) => [`peak tier ${k} %`, share(R.map(r => r.peakTier === i))])),
      'jobs held': mean(R.map(r => r.jobs)), 'job losses': mean(c('job_loss')), 'ever unemployed after first job %': share(R.map(r => r.everUnemployed)),
      'retirement, median age': quantile(R.map(r => r.retiredAt).filter(x => x !== null), 0.5), 'started a business %': ever('start_business'), 'burnout %': ever('burnout'),
    },
    health: {
      'acute illnesses per year, under 12': mean(R.map(r => r.kidIllness).filter(x => x !== null)), 'acute illnesses per year, 25-65': mean(R.map(r => r.adultIllness).filter(x => x !== null)),
      'days to recover': mean(R.flatMap(r => r.recovery)), 'disabled at death %': share(final('disabled')), 'chronic disease by death %': share(final('chronicDisease')),
      'cancer diagnosis %': ever('cancer_diagnosis'), 'heart attack %': ever('heart_attack'), 'stroke %': ever('stroke'), 'dementia %': ever('dementia_onset'),
      'ever depressed %': ever('depression_episode'), 'ever addicted %': ever('addiction_onset'), 'care home %': ever('move_care_home'),
    },
    social: {
      'friends at peak': mean(R.map(r => r.peakFriends)), 'friends at death': mean(final('friendCount')), 'friends made': mean(c('gain_friend')), 'moves of city': mean(c('move_city')),
      'countries visited': mean(final('countriesVisited')),
    },
    money: {
      'wealth at 30': mean(R.map(r => r.wealthAt[30]).filter(x => x !== undefined)), 'wealth at 50': mean(R.map(r => r.wealthAt[50]).filter(x => x !== undefined)), 'wealth at 70': mean(R.map(r => r.wealthAt[70]).filter(x => x !== undefined)),
      'ever owned a home %': ever('buy_home'), 'bankruptcy %': ever('bankruptcy'), 'windfall %': ever('financial_windfall'), 'lottery win %': ever('lottery_win'),
      'burglary %': ever('burglary'), 'house fire %': ever('house_fire'),
    },
    wellbeing: {
      'happiness, mean over life': mean(R.map(r => r.mean.happiness)), 'happiness, sd over lives': sd(R.map(r => r.mean.happiness)),
      'stress': mean(R.map(r => r.mean.stress)), 'loneliness': mean(R.map(r => r.mean.loneliness)), 'health': mean(R.map(r => r.mean.health)),
      'peak fame': mean(R.map(r => r.peakFame)),
    },
    depth: {
      'events per life': mean(R.map(r => r.events)), 'big moments (tone 2) %': 100 * mean(R.map(r => r.big / r.events)),
      'goals per life': mean(R.filter(r => r.age > 30).map(r => r.goals.length)), 'goals reached %': share(R.flatMap(r => r.goals).map(g => g.end === 'done')), 'goals dropped %': share(R.flatMap(r => r.goals).map(g => g.end === 'dropped')),
      'days with a hobby %': 100 * mean(R.map(r => 1 - r.hobbyDays[0] / Math.max(1, r.age * YEAR))), 'days with two hobbies %': 100 * mean(R.map(r => r.twoHobbies)),
      'skill after 1 year': mean(R.flatMap(r => r.skillAt[1] || [])), 'skill after 5 years': mean(R.flatMap(r => r.skillAt[5] || [])), 'skill after 15 years': mean(R.flatMap(r => r.skillAt[15] || [])),
      'peak skill, median': quantile(R.map(r => r.peakSkill), 0.5), 'peak skill over 80 %': share(R.map(r => r.peakSkill >= 80)),
      'cooking, adult mean': mean(grown.map(r => r.grown.cooking)), 'family bond, adult mean': mean(grown.map(r => r.grown.familyBond)), 'purpose, adult mean': mean(grown.map(r => r.grown.purpose)),
    },
    correlations: {
      'conscientiousness ~ wealth': corr(grown.map(r => r.traits.conscientiousness), grown.map(r => r.grown.wealth)), 'openness ~ countries': corr(adults.map(r => r.traits.openness), adults.map(r => r.countries)),
      'openness ~ hobbies tried': corr(adults.map(r => r.traits.openness), adults.map(r => r.counts.new_hobby || 0)), 'neuroticism ~ happiness': corr(trait('neuroticism'), R.map(r => r.mean.happiness)),
      'agreeableness ~ volunteering': corr(adults.map(r => r.traits.agreeableness), adults.map(r => r.counts.volunteer_work || 0)), 'agreeableness ~ family bond': corr(grown.map(r => r.traits.agreeableness), grown.map(r => r.grown.familyBond)),
      'conscientiousness ~ detention': corr(adults.map(r => r.traits.conscientiousness), adults.map(r => r.counts.detention || 0)), 'purpose ~ happiness': corr(grown.map(r => r.grown.purpose), grown.map(r => r.mean.happiness)),
      'ambition ~ peak tier': corr(adults.map(r => r.traits.ambition), adults.map(r => r.peakTier)),
      'introversion ~ friends at peak': corr(trait('introversion'), R.map(r => r.peakFriends)),
      'resilience ~ happiness': corr(trait('resilience'), R.map(r => r.mean.happiness)),
      'base health ~ lifespan': corr(trait('baseHealth'), ages),
    },
    'housing at death': Object.fromEntries(HOUSING.map((h, i) => [h + ' %', share(final('housing').map(x => x === i))])),
    'share of hobby days': hobbyShare(R),
    'share by family': Object.fromEntries(['art', 'craft', 'sport', 'mind', 'nature', 'stage'].map(f => [f + ' %', Object.entries(hobbyShare(R)).reduce((a, [k, v]) => a + (HOBBY_INFO[HOBBIES.indexOf(k.slice(0, -2))].family === f ? v : 0), 0)])),
    'hobby at death': Object.fromEntries(HOBBIES.map((h, i) => [(h || 'none') + ' %', share(final('hobby').map(x => x === i))])),
    events: Object.fromEntries(Object.keys(EVENT_INFO).map(id => [id, { 'lives %': ever(id), 'per life': mean(c(id)), 'median first age': firsts(id).length ? quantile(firsts(id), 0.5) : null }])),
    ageHistogram: Array.from({ length: 10 }, (_, i) => R.filter(r => Math.min(9, Math.floor(r.age / 10)) === i).length),
  };
}

export async function collect(n, workers) { return shard(import.meta.url, n, workers); }

// ─── Output ───────────────────────────────────────────────────────────────────

function print(A) {
  const f = v => (v === null ? '-' : v.toFixed(Math.abs(v) < 1 ? 3 : 1)).padStart(9);
  console.log(`\nTRMN life statistics (N=${A.n})`);
  for (const [title, group] of Object.entries(A)) {
    if (title === 'n' || title === 'events' || title === 'ageHistogram') continue;
    console.log(`\n── ${title} ${'─'.repeat(Math.max(2, 50 - title.length))}`);
    for (const [k, v] of Object.entries(group)) console.log(`  ${k.padEnd(40)}${f(v)}`);
  }
  console.log('\n── age at death ' + '─'.repeat(38));
  A.ageHistogram.forEach((c, i) => console.log(`  ${(i * 10 + (i === 9 ? '+' : `-${i * 10 + 9}`)).padEnd(7)}${String(c).padStart(5)}  ${'#'.repeat(Math.round(c / A.n * 60))}`));
  console.log(`\n── events ${'─'.repeat(44)}\n  ${''.padEnd(26)}${'lives %'.padStart(9)}${'per life'.padStart(9)}${'med. age'.padStart(9)}`);
  for (const [id, e] of Object.entries(A.events)) console.log(`  ${id.padEnd(26)}${f(e['lives %'])}${f(e['per life'])}${f(e['median first age'])}`);
}

if (!isMainThread && workerData?.shard === import.meta.url) work();
else if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

function work() { parentPort.postMessage(workerData.seeds.map(seed => summarize(simulateLife(seed)))); }

async function main() {
  const o = parseArgs(process.argv.slice(2), { n: 1000, workers: 4, json: false });
  const t = performance.now();
  const A = aggregate(await collect(o.n, o.workers));
  if (o.json) console.log(JSON.stringify(A, null, 1)); else print(A);
  process.stderr.write(`${o.n} lives in ${((performance.now() - t) / 1000).toFixed(1)} s with ${o.workers} workers\n`);
}
