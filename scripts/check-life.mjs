// Checks life.js against its contract: determinism, invariants, population targets.
//   node scripts/check-life.mjs [--n 1000] [--workers 4]       (n below 1000 is refused)
// Exit code 1 on any failure. The result does not depend on the worker count.

import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { simulateLife, getDay, peopleOn, makeRng, EVENT_INFO, HOBBIES, HOBBY_INFO, JOB_TITLES, DAYS, FIELDS, F } from '../life.js';
import { dayWeather } from '../world.js';
import { buildChronicle, statsUpTo } from '../chronicle.js';
import { shard, summarize, aggregate, parseArgs } from '../stats.mjs';

// ─── Per-life invariants ──────────────────────────────────────────────────────

const PERCENT = ['HEALTH', 'INCOME', 'LONELY', 'WEALTH', 'DEBT', 'HAPPY', 'STRESS', 'FITNESS', 'FAME', 'KNOWLEDGE', 'CREATIVITY', 'KARMA', 'HOBBY_SKILL', 'COOKING', 'BOND', 'PURPOSE'].map(k => [k, F[k], 100]);
const RANGES = [...PERCENT, ['EDU', F.EDU, 6], ['JOB_TIER', F.JOB_TIER, 4], ['JOB_CAT', F.JOB_CAT, 4], ['HOUSING', F.HOUSING, 5], ['PET', F.PET, 3],
  ['HOBBY', F.HOBBY, HOBBIES.length - 1], ['HOBBY2', F.HOBBY2, HOBBIES.length - 1], ['FRIENDS', F.FRIENDS, 30], ['CHILDREN', F.CHILDREN, 20], ['GRANDCHILDREN', F.GRANDCHILDREN, 60], ['COUNTRIES', F.COUNTRIES, 200]];
const DEATHS = new Set(['family_member_death', 'partner_death', 'friend_death', 'pet_death', 'child_death']);
const MOURNING = new Set(['funeral', 'remembrance', 'unsaid', 'back_water', 'back_hills', 'back_music', 'back_table']);        // the dead are visited: these need somebody who has died
const BIRTHS = new Set(['sibling_born', 'first_child', 'subsequent_child', 'grandchild_born', 'great_grandchild_born']);
const NEEDS_PERSON = Object.entries(EVENT_INFO).filter(([, e]) => e.headline.includes('{person}')).map(([id]) => id);

// Events that wait for their weather: it must be out there on that day.
const SKY = { first_snow: w => w.kind === 'snow' || w.snowDepth > 0, big_storm: w => w.storm, snowed_in: w => w.snowDepth > 20, camping_disaster: w => w.kind === 'rain' || w.storm, northern_lights: w => w.kind === 'clear', meteor_shower: w => w.kind === 'clear' };
const CONTRACT = readFileSync(new URL('../docs/CONTRACT.md', import.meta.url), 'utf8');

const flat = life => JSON.stringify([[...life.eventLog], [...life.people], life.jobs, life.places, life.goals, life.quirks, life.countries, life.deathDay, life.causeOfDeath, life.name]);

function check(seed, life) {
  const { buf, eventLog, people, deathDay } = life, bad = new Set();
  const again = simulateLife(seed);
  if (Buffer.compare(Buffer.from(buf.buffer), Buffer.from(again.buf.buffer)) !== 0) bad.add('same seed gives a different buf');
  if (flat(life) !== flat(again)) bad.add('same seed gives a different eventLog or people');

  if (buf.length !== DAYS * FIELDS) bad.add('buf has the wrong size');
  for (let i = 0; i < buf.length; i++) if (!Number.isFinite(buf[i])) { bad.add(`non-finite value in field ${i % FIELDS}`); break; }
  for (const [name, f, hi] of RANGES) for (let d = 0; d <= deathDay; d++) {
    const v = buf[d * FIELDS + f];
    if (v < 0 || v > hi) { bad.add(`${name} out of 0..${hi}`); break; }
  }
  if (!(deathDay > 0 && deathDay < DAYS)) bad.add('deathDay out of range');
  for (let d = 0; d < DAYS; d++) if ((buf[d * FIELDS + F.ALIVE] === 1) !== d < deathDay) { bad.add('alive flag disagrees with deathDay'); break; }

  let previous = -1, deaths = 0;
  for (const [d, evs] of eventLog) {
    if (d <= previous) bad.add('eventLog days are not ascending');
    previous = d;
    if (d > deathDay) bad.add('event after death');
    for (const e of evs) {
      if (!EVENT_INFO[e.id]) bad.add(`no EVENT_INFO for ${e.id}`);
      if (e.id === 'premature_death') { deaths++; if (d !== deathDay || !e.cause) bad.add('death entry is wrong'); }
      if (NEEDS_PERSON.includes(e.id) && !e.personId) bad.add(`${e.id} without personId`);
      if (!e.personId) continue;
      const p = people.get(e.personId);
      if (!p) { bad.add(`${e.id} names an unknown person`); continue; }
      if (p.birthDay > d) bad.add(`${e.id} involves an unborn person`);
      if (MOURNING.has(e.id)) { if (!(p.deathDay < d)) bad.add(`${e.id} for somebody who is alive`); continue; }
      if (DEATHS.has(e.id) ? p.deathDay !== d : p.deathDay <= d) bad.add(`${e.id} involves a dead person or the wrong day`);
      if (e.adopted ? p.metOnDay !== d || p.birthDay >= d || p.birthDay < d - 7.1 * 365.25 : BIRTHS.has(e.id) && p.birthDay !== d) bad.add(`${e.id} is not on the birth day`);
      if (p.metOnDay > d) bad.add(`${e.id} involves someone not met yet`);
      if (p.lostOnDay < d && !p.spans) bad.add(`${e.id} involves someone long gone`);
      if (p.spans && !p.spans.some(([a, b]) => a <= d && (b === null || b >= d))) bad.add(`${e.id} involves a friend who is gone`);
      if (e.id !== 'marry' && e.id !== 'ran_into_ex' && /^(spouse|partner|coworker)/.test(p.id) && p.leftOnDay < d) bad.add(`${e.id} involves someone long gone`);
    }
  }
  for (const [d, evs] of eventLog) for (const e of evs) {
    if (SKY[e.id] && !SKY[e.id](dayWeather(seed, d))) bad.add(`${e.id} without the weather for it`);
    if (e.hobby !== undefined && !HOBBY_INFO[e.hobby]) bad.add(`${e.id} with an unknown hobby`);
    if (e.goal !== undefined && !life.goals.some(g => g.id === e.goal && (e.id === 'goal_reached' ? g.doneDay : g.droppedDay) === d)) bad.add(`${e.id} does not match life.goals`);
    if (/^goal_/.test(e.id) && !e.goal || /^(new_hobby|hobby_milestone|learn_instrument)$/.test(e.id) && !e.hobby) bad.add(`${e.id} without its payload`);
  }
  for (const g of life.goals) if (g.doneDay !== null && g.droppedDay !== null || (g.doneDay ?? g.droppedDay ?? DAYS) <= g.setDay || !g.name || !g.icon) bad.add('broken goal');
  if (life.goals.length > 4 || deathDay > 14 * 365.25 && !life.goals.length || new Set(life.goals.map(g => g.id)).size !== life.goals.length) bad.add('not 1-4 different goals');
  if (life.quirks.length < 2 || life.quirks.length > 3 || life.quirks.some(q => !q.id || !q.name)) bad.add('not 2-3 quirks');
  for (const [k, v] of Object.entries(life.traits)) if (k !== 'sex' && !(v >= 0 && v <= 1)) bad.add(`trait ${k} out of 0..1`);
  if (Math.abs(life.traits.extraversion + life.traits.introversion - 1) > 1e-9) bad.add('extraversion is not 1 - introversion');
  for (const j of life.jobs) if (!JOB_TITLES[j.category]?.some(t => t.title === j.title && t.work === j.work && t.tier === j.tier)) bad.add('job is not in JOB_TITLES');
  for (let d = 0; d < deathDay; d += 7) {
    const o = d * FIELDS, h = buf[o + F.HOBBY], h2 = buf[o + F.HOBBY2];
    if (h2 && (h2 === h || !h)) bad.add('hobby2 without, or equal to, hobby');
    if (!h && buf[o + F.HOBBY_SKILL]) bad.add('hobbySkill without a hobby');
  }
  if (life.countries.length !== buf[deathDay * FIELDS + F.COUNTRIES]) bad.add('countries does not match countriesVisited');
  if (deaths !== 1) bad.add('not exactly one death');

  for (const p of people.values()) {
    if (!p.name || !p.name.first || typeof `${p.name}` !== 'string') bad.add('person without a name');
    if (!(p.deathDay > p.birthDay)) bad.add('person dies before birth');
    if (p.id.startsWith('spouse') && !(p.marriedOnDay >= 0)) bad.add('spouse without marriedOnDay');
  }
  for (let d = 0; d < deathDay; d += 17) {
    const o = d * FIELDS, who = peopleOn(life, d);
    if ((buf[o + F.MARRIED] === 1) !== !!who.spouse) bad.add('married does not match a living spouse');
    if ((buf[o + F.IN_REL] === 1) !== !!(who.spouse || who.partner)) bad.add('inRelationship does not match a living partner');
    if (who.spouse && who.partner) bad.add('spouse and partner at once');
    if (buf[o + F.FRIENDS] !== who.friends.length) bad.add('friendCount does not match people');
    if (buf[o + F.CHILDREN] !== who.children.length) bad.add('numChildren does not match people');
    if (buf[o + F.GRANDCHILDREN] !== who.grandchildren.length) bad.add('grandchildren does not match people');
    if ((buf[o + F.PET] > 0) !== !!who.pet) bad.add('pet does not match people');
    if ((buf[o + F.EMPLOYED] === 1) && (buf[o + F.RETIRED] === 1 || buf[o + F.IN_COLLEGE] === 1)) bad.add('employed while retired or in college');
    if ((buf[o + F.EMPLOYED] === 1) && !buf[o + F.JOB_CAT]) bad.add('employed without a jobCategory');
  }
  checkChronicle(life, bad);
  return [...bad];
}

function checkChronicle(life, bad) {
  const c = buildChronicle(life), years = Math.floor(life.deathDay / 365.25) + 1;
  if (JSON.stringify(c) !== JSON.stringify(buildChronicle(life))) bad.add('chronicle is not deterministic');
  if (c.stats.length < 100 || c.achievements.length < 110) bad.add('chronicle has fewer than 100 stats or 110 achievements');
  if (new Set(c.achievements.map(a => a.id)).size !== c.achievements.length) bad.add('duplicate achievement id');
  if (/\bundefined\b|\bnull\b/.test(JSON.stringify([c.milestones, c.chapters]))) bad.add('undefined in the chronicle');
  if (new Set(c.stats.map(s => s.id)).size !== c.stats.length) bad.add('duplicate stat id');
  for (const s of c.stats) if (s.value === undefined || typeof s.value === 'number' && !(s.value >= 0 && Number.isFinite(s.value))) bad.add(`stat ${s.id} is ${s.value}`);
  for (const m of c.milestones) if (m.day > life.deathDay || /[{}]|undefined|NaN/.test(m.text + m.title)) bad.add(`broken milestone ${m.id}`);
  for (const [k, v] of Object.entries(c.series)) if (v.length !== years || v.some(x => !Number.isFinite(x))) bad.add(`series ${k} is broken`);
  c.chapters.forEach((x, i) => { if (x.fromDay !== (i ? c.chapters[i - 1].toDay + 1 : 0) || x.toDay < x.fromDay) bad.add('chapters do not tile the life'); });
  if (c.chapters.at(-1).toDay !== life.deathDay) bad.add('last chapter does not end at death');
  if (!c.epitaph || /undefined|NaN/.test(c.epitaph + c.chapters.map(x => x.title))) bad.add('broken epitaph or chapter title');
  for (const a of c.achievements) if (a.day !== null && !(a.day >= 0 && a.day <= life.deathDay)) bad.add(`achievement ${a.id} on day ${a.day}`);
  // Statistics up to the last day are the final statistics, and counters never go backwards.
  if (JSON.stringify(statsUpTo(life, life.deathDay)) !== JSON.stringify(c.stats)) bad.add('statsUpTo(deathDay) differs from stats');
  const rng = makeRng(life.deathDay, 1);
  let a = Math.floor(rng() * life.deathDay), b = Math.floor(rng() * life.deathDay);
  if (a > b) [a, b] = [b, a];
  const early = statsUpTo(life, a), late = statsUpTo(life, b);
  early.forEach((s, i) => { if (s.id !== late[i].id) bad.add('statsUpTo changes shape'); else if (s.counter && s.value > late[i].value) bad.add(`counter ${s.id} decreases`); });
}

// ─── Population targets ───────────────────────────────────────────────────────

function targets(R, A) {
  const pct = (g, k) => A[g][k + ' %'];
  const D = A.depth, C = A.correlations, hobbies = Object.values(A['share of hobby days']), ever = id => A.events[id]['lives %'], per = id => A.events[id]['per life'];
  const inClimate = (id, ...where) => { const some = R.filter(r => where.includes(r.climate)); return some.reduce((a, r) => a + (r.counts[id] || 0), 0) / some.length; };
  const rows = [
    ['median death age', 78, 84, A.lifespan.p50], ['mean death age', 74, 80, A.lifespan['mean age at death']],
    ['died before 18 %', 0.7, 2.5, pct('lifespan', 'died before 18')], ['died before 40 %', 3, 7, pct('lifespan', 'died before 40')],
    ['reached 65 %', 80, 88, pct('lifespan', 'reached 65')], ['reached 90 %', 15, 28, pct('lifespan', 'reached 90')], ['reached 100 %', 0.5, 3, pct('lifespan', 'reached 100 (cap)')],
    ['ever married %', 78, 90, pct('love', 'ever married')], ['ever divorced %', 30, 42, pct('love', 'ever divorced')],
    ['first marriage median age', 26, 32, A.love['first marriage, median age']],
    ['childless %', 15, 25, pct('family', 'childless')], ['mean children', 1.7, 2.3, A.family['children, mean']], ['first child median age', 27, 32, A.family['first child, median age']],
    ['college enrolled %', 45, 65, pct('education', 'college enrolled')], ['college graduated %', 33, 45, pct('education', 'college graduated')],
    ['peak tier exec %', 8, 18, pct('career', 'peak tier exec')], ['ever unemployed after first job %', 50, 80, pct('career', 'ever unemployed after first job')],
    ['job losses, mean', 1.5, 4, A.career['job losses']], ['retirement median age', 62, 67, A.career['retirement, median age']],
    ['disabled at death %', 15, 30, pct('health', 'disabled at death')], ['chronic disease by death %', 50, 75, pct('health', 'chronic disease by death')],
    ['acute illnesses/yr, under 12', 1, 3, A.health['acute illnesses per year, under 12']], ['acute illnesses/yr, 25-65', 0.6, 1.4, A.health['acute illnesses per year, 25-65']],
    ['friends at peak, mean', 8, 14, A.social['friends at peak']], ['moves of city, mean', 1, 4, A.social['moves of city']],
    ['house fire %', 0, 4, pct('money', 'house fire')], ['bankruptcy %', 4, 10, pct('money', 'bankruptcy')], ['windfall %', 20, 40, pct('money', 'windfall')],
    ['burglary %', 10, 25, pct('money', 'burglary')], ['lottery win %', 0.3, 2, pct('money', 'lottery win')], ['cancer diagnosis %', 30, 42, pct('health', 'cancer diagnosis')],
    ['ever depressed %', 15, 30, pct('health', 'ever depressed')], ['ever addicted %', 8, 16, pct('health', 'ever addicted')],
    ['happiness, mean', 50, 68, A.wellbeing['happiness, mean over life']], ['happiness, sd over lives', 7, 100, A.wellbeing['happiness, sd over lives']],
    ...['studio_light_falls', 'deja_vu_day', 'radio_glitch', 'seen_that_extra', 'rain_only_here', 'sky_tear'].map(id => [`${id} %`, 1, 4, A.events[id]['lives %']]),
    ['r ambition ~ peak tier', 0.1, 1, A.correlations['ambition ~ peak tier']], ['r introversion ~ friends', -1, -0.1, A.correlations['introversion ~ friends at peak']],
    // season 2
    ['events per life', 480, 640, D['events per life']], ['big moments, % of events', 8, 100, D['big moments (tone 2) %']],
    ['goals per life (over 30)', 2, 3.5, D['goals per life']], ['goals reached %', 45, 65, D['goals reached %']], ['goals dropped %', 20, 50, D['goals dropped %']],
    ['commonest hobby, % of hobby days', 2, 9, Math.max(...hobbies)], ['rarest hobby, % of hobby days', 0.2, 3, Math.min(...hobbies)], ['smallest hobby family %', 8, 17, Math.min(...Object.values(A['share by family']))],
    ['days with a hobby %', 70, 92, D['days with a hobby %']], ['days with two hobbies %', 25, 65, D['days with two hobbies %']],
    ['skill after 1 year', 15, 40, D['skill after 1 year']], ['skill growth, year 1 to 5', 15, 45, D['skill after 5 years'] - D['skill after 1 year']], ['skill growth, year 5 to 15', 3, 30, D['skill after 15 years'] - D['skill after 5 years']],
    ['peak skill over 80 %', 35, 75, D['peak skill over 80 %']], ['cooking, adult mean', 35, 60, D['cooking, adult mean']], ['family bond, adult mean', 45, 70, D['family bond, adult mean']], ['purpose, adult mean', 45, 65, D['purpose, adult mean']],
    ['learned to swim %', 85, 97, ever('learn_swim')], ['learned to cook %', 85, 99, ever('learn_to_cook')], ['moved in together %', 70, 95, ever('move_in_together')], ['child weddings, per life', 0.5, 1.5, per('child_wedding')],
    ['parent moves in %', 8, 25, ever('parent_moves_in')], ['food poisoning, per life', 1, 3, per('food_poisoning')], ['big storms, per life', 1, 4, per('big_storm')], ['road trips, per life', 2, 7, per('road_trip')],
    ['record released %', 6, 25, ever('record_release')], ['garden prize %', 4, 20, ever('garden_prize')], ['patent %', 2, 12, ever('patent')], ['language learned %', 25, 55, ever('language_learned')], ['summit %', 15, 45, ever('summit_reached')],
    ['snowed in, nordic + continental, per life', 2.5, 9, inClimate('snowed_in', 'nordic', 'continental')], ['snowed in, desert + tropical, per life', 0, 0.2, inClimate('snowed_in', 'desert', 'tropical')],
    ['heatwaves, desert + continental, per life', 0.6, 6, inClimate('heatwave', 'desert', 'continental')],
    ['r conscientiousness ~ wealth', 0.12, 0.8, C['conscientiousness ~ wealth']], ['r openness ~ countries', 0.1, 0.8, C['openness ~ countries']], ['r openness ~ hobbies tried', 0.05, 0.8, C['openness ~ hobbies tried']],
    ['r neuroticism ~ happiness', -0.95, -0.15, C['neuroticism ~ happiness']], ['r agreeableness ~ volunteering', 0.1, 0.9, C['agreeableness ~ volunteering']], ['r agreeableness ~ family bond', 0.1, 0.9, C['agreeableness ~ family bond']],
    ['r conscientiousness ~ detention', -0.8, -0.1, C['conscientiousness ~ detention']], ['r purpose ~ happiness', 0.15, 0.95, C['purpose ~ happiness']],
    ['r resilience ~ happiness', 0.1, 1, A.correlations['resilience ~ happiness']], ['r base health ~ lifespan', 0.1, 1, A.correlations['base health ~ lifespan']],
  ];
  return rows.map(([name, lo, hi, value]) => ({ name, lo, hi, value, ok: value >= lo && value <= hi }));
}

// ─── Entry points ─────────────────────────────────────────────────────────────

if (!isMainThread) {
  parentPort.postMessage(workerData.seeds.map(seed => {
    const life = simulateLife(seed);
    return { summary: summarize(life), bad: check(seed, life) };
  }));
} else {
  const o = parseArgs(process.argv.slice(2), { n: 1000, workers: 4 });
  if (o.n < 1000) { console.error('--n must be at least 1000'); process.exit(1); }
  const t = performance.now();
  const res = await shard(import.meta.url, o.n, o.workers);
  const R = res.map(r => r.summary), A = aggregate(R);
  let failed = 0;

  const T = targets(R, A);
  console.log(`\n  ${'target'.padEnd(36)}${'min'.padStart(8)}${'max'.padStart(8)}${'got'.padStart(9)}`);
  for (const r of T) {
    if (!r.ok) failed++;
    console.log(`${r.ok ? ' ' : '!'} ${r.name.padEnd(36)}${String(r.lo).padStart(8)}${String(r.hi).padStart(8)}${r.value.toFixed(2).padStart(9)}${r.ok ? '' : '   MISSED'}`);
  }

  const never = Object.entries(A.events).filter(([, e]) => !e['per life']).map(([id]) => id);
  if (never.length) { failed++; console.log(`\n! events that never happen: ${never.join(', ')}`); }

  // The catalogs themselves.
  const missing = JOB_TITLES.flatMap(c => c.map(t => t.work)).filter(w => !new RegExp(`(^|\\s)${w}(\\s|$)`, 'm').test(CONTRACT));
  if (missing.length) { failed++; console.log(`\n! workplaces that are not location ids: ${[...new Set(missing)].join(', ')}`); }
  if (HOBBIES.length !== 37 || HOBBIES.some((h, i) => i && HOBBY_INFO[i]?.id !== h)) { failed++; console.log('\n! HOBBIES and HOBBY_INFO disagree'); }
  JOB_TITLES.forEach((c, i) => { if (i && c.length < 40) { failed++; console.log(`\n! only ${c.length} job titles in category ${i}`); } });

  const broken = new Map();
  res.forEach((r, seed) => r.bad.forEach(b => broken.set(b, [...(broken.get(b) || []), seed])));
  for (const [what, seeds] of broken) { failed++; console.log(`! ${what}: ${seeds.length} lives, e.g. seeds ${seeds.slice(0, 5).join(' ')}`); }

  console.log(`\n${failed ? `${failed} checks FAILED` : 'all checks passed'}  (N=${o.n}, ${((performance.now() - t) / 1000).toFixed(1)} s, ${o.workers} workers)`);
  process.exit(failed ? 1 : 0);
}
