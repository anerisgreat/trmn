// check-schedule.mjs — validates schedule.js over many lives. Exit 1 on failure.
// Usage: node scripts/check-schedule.mjs [--seeds 200] [--step 31] [--jumps]   (--jumps lists moves without travel)
//
// 1. real lives: every event day plus every <step>th day of <seeds> simulated lives
// 2. every event id, injected into many ages, alone and together with others
// 3. synthesised states, to reach the scenes that need a rare combination
// 4. whole weeks of the real lives: variety and routine per age group
// 5. after every heavy event of the real lives, the days that follow: no work, no outings; the last day fits its cause
// 6. two who live together share their evenings, until it gets tense
// The weather is checked by the hour, hobbies by index, cars for a grown-up.
// Sharded over worker threads; the result does not depend on their number.

import { MARKS, GRIEF } from '../stories.js';
import { availableParallelism } from 'node:os';
import { ADVENTURES } from '../adventures.js';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { simulateLife, getDay, makeRng, EVENT_INFO } from '../life.js';
import { generateDaySchedule, weatherFor, seasonOf, calendarFor, slotToTime, SCENES, SLOTS, EVENT_STAGING, HOBBY_SCENES, NEEDS, AFTERMATH, EPILOGUE, aftermathOn, bondsOf, endingOf, underOneRoof } from '../schedule.js';
import { HOBBIES } from '../life.js';
import { weatherAt, skyAt, dayWeather, climateOf, CLIMATE_IDS } from '../world.js';
const RECALL = Object.fromEntries([...MARKS, ...Object.values(GRIEF)].map(m => [m.id, m.recall]));      // a memory is labelled with what comes back

const WORKERS = Math.min(7, Math.max(4, availableParallelism() - 1));
const LIMITS = { idle: 0.05, teleports: 0.03, top20: 0.9 };
// Different waking scenes on an average day, and in an average week.
const VARIETY = { day: 8, week: 25 };
const SHARED = { evenings: 0.85, nights: 0.85 };       // of the days of couples under one roof
const BABY_POSES = new Set(['sleep', 'lie', 'idle', 'crawl', 'sit_eat', 'walk']);

// ─── Vocabulary, from the contract ────────────────────────────────────────────

function contract() {
  const text = readFileSync(new URL('../docs/CONTRACT.md', import.meta.url), 'utf8');
  const section = title => {
    const at = text.indexOf(`\n## ${title}`);
    if (at < 0) throw new Error(`docs/CONTRACT.md has no section "${title}"`);
    const from = text.indexOf('\n', at + 1) + 1, end = text.indexOf('\n## ', from);
    return text.slice(from, end < 0 ? undefined : end);
  };
  const words = s => s.split(/\s+/).filter(Boolean);
  const locations = section('Location ids').split('\n').filter(l => /^(sets-|\s)/.test(l))
    .flatMap(l => words(l.replace(/sets-\w+:/g, ' ').replace(/\|\s*\w+:/g, ' ')));
  const poses = words(section('POSES').trim());
  const archetypes = words(section('Archetypes').trim());
  const castLine = section('Schedule').match(/living people:\s*([\s\S]*?), or `extra/)[1];
  const events = words(section('Event ids').replace(/^Existing.*?New:/s, '').replace(/^Season \d.*?:/gm, '').replace(/\([^)]*\)/g, ''));
  return { locations: new Set(locations), poses: new Set(poses), archetypes: new Set(archetypes),
           tokens: new Set(words(castLine)), events: new Set(events) };
}

const cached = fn => { const m = new Map(); return x => { let v = m.get(x); if (v === undefined) m.set(x, v = fn(x)); return v; }; };

const zone = cached(loc => /^(home|dorm|neighborhood)/.test(loc) ? 'home'
  : /^(car|transit|street|gas_station|airport|airplane|train|bike_path|show)/.test(loc) ? null
  : /^(abroad|hotel)/.test(loc) ? 'away' : loc.split('/')[0]);

// A holiday hotel stands at the beach, on the slope or in the old town.
const resort = cached(loc => /^(hotel|beach|mountain|abroad|campsite|forest|lake)/.test(loc));
const nextDoor = (a, b) => resort(a) && resort(b);

// What the checks need to know about a scene, looked up once.
const about = cached(id => {
  const sc = SCENES[id];
  return sc && { sc, home: sc.location.startsWith('home'), work: id.startsWith('work_'), working: id.startsWith('work'), kinder: id.startsWith('kindergarten_'),
    
    // a scene is about the children when they come first in its cast, or are the only family in it
    kids: !!sc.cast[0]?.startsWith('child') || (sc.cast.some(x => x.startsWith('child')) && sc.cast.every(x => x.startsWith('child') || x.startsWith('extra:'))), sleep: sc.pose === 'sleep' || id.startsWith('sleep') };
});

function stageOf(t, day) {
  const age = day / 365.25;
  if (age < 1.5) return 'baby';
  if (age < 3) return 'toddler';
  if (t.inCollege) return 'college';
  if (age < 18) return t.eduStage === 0 ? 'preschool' : age < 7 ? 'kindergarten' : age < 12 ? 'primary' : 'teen';
  if (t.housing === 5) return 'care home';
  if (t.retired || age >= 68) return 'retired';
  if (t.numChildren > 0 && age < 50) return 'parent';
  return age < 30 ? 'young adult' : 'midlife';
}

// Scene → the hobbies it belongs to.
const HOBBY_OF = new Map();
HOBBY_SCENES.forEach((ids, h) => ids.forEach(id => HOBBY_OF.set(id, [...(HOBBY_OF.get(id) ?? []), h])));

// ─── One day ──────────────────────────────────────────────────────────────────

function makeChecker(vocab) {
  const r = { days: 0, entries: 0, errors: {}, scenes: {}, realScenes: {}, hobbies: {}, weeks: {}, endings: {}, after: { days: 0 }, couples: { days: 0, evenings: 0, nights: 0, tense: 0, strain: 0 }, locations: {}, stages: {}, moves: 0, teleports: 0, twice: 0, jumps: {}, staged: {} };
  const error = (kind, detail) => { const e = r.errors[kind] ??= { n: 0, examples: [] }; e.n++; if (e.examples.length < 4) e.examples.push(typeof detail === 'function' ? detail() : detail); };
  const known = cached(x => x.startsWith('extra:') ? vocab.archetypes.has(x.slice(6)) : vocab.tokens.has(x));

  function day(t, traits, events, d, seed, people, { real = false, again = false, life } = {}) {
    let list;
    const where = () => `seed ${seed} day ${d} [${events.map(e => e.id)}]`;
    try { list = generateDaySchedule(t, traits, events, d, seed, people, life); }
    catch (err) { error('exception', () => `${where()}: ${err.stack.split('\n').slice(0, 2).join(' ')}`); return []; }
    r.days++;
    if (again) {
      r.twice++;
      const copy = events.map(e => ({ ...e }));
      if (JSON.stringify(generateDaySchedule({ ...t }, traits, copy, d, seed, people, life)) !== JSON.stringify(list)) error('not deterministic', where);
    }
    const age = d / 365.25, wet = ['rain', 'snow'].includes(weatherFor(seed, d));
    const st = r.stages[stageOf(t, d)] ??= { waking: 0, idle: 0, scenes: {} };
    let slot = 0, prev = null;
    const hourly = again ? weatherAt : skyAt;                    // skyAt is quicker: no snow on the ground; every eighth day asks the full weather
    const staged = new Set(events.flatMap(ev => EVENT_STAGING[ev.id] ? stagedIds(ev, t, d, traits, seed, life, new Set(events.map(e => e.id))) : []));
    for (const e of list) {
      const info = about(e.sceneId), sc = info?.sc, at = () => `${where()} ${slotToTime(e.slot)} ${e.sceneId}`;
      r.entries++;
      if (!sc) { error('unknown scene', at); continue; }
      if (e.slot !== slot) error('gap or overlap', at);
      if (!Number.isInteger(e.duration) || e.duration < 1) error('bad duration', () => `${at()} ${e.duration}`);
      slot += e.duration;
      if (!sc.filler && (e.duration < sc.minDuration || e.duration > sc.maxDuration)) error('duration out of limits', () => `${at()} ${e.duration}`);
      const rehomed = info.home && (e.location === 'dorm/room' || e.location === 'care_home');
      if (e.location !== (SCENES[e.as] ?? sc).location && !rehomed) error('location differs from its scene', at);
      if (!vocab.locations.has(e.location)) error('unknown location', () => `${at()} ${e.location}`);
      if (!vocab.poses.has(e.pose)) error('unknown pose', () => `${at()} ${e.pose}`);
      if (e.label !== (e.mark ? RECALL[e.mark] : sc.label) || e.mark && !e.sceneId.startsWith('relive_') || !Array.isArray(e.cast)) error('malformed entry', at);
      for (const x of e.cast) {
        if (!known(x)) error('unknown cast', () => `${at()} ${x}`);
        if (/^(spouse|partner)$/.test(x) && /^(parting_|breakup_talk)/.test(e.sceneId) && events.some(v => v.id === 'breakup' || v.id === 'divorce')) continue;      // the one who leaves is still there
        if (x === 'spouse' && !t.married) error('spouse of the unmarried', at);
        if (x === 'partner' && !t.inRelationship) error('partner of the single', at);
        if (x === 'pet' && !(t.pet > 0)) error('pet without a pet', at);
        if ((x === 'grandchild') && !(t.grandchildren > 0)) error('grandchild without one', at);
      }
      if (!(t.numChildren > 0) && (e.cast.some(x => x === 'child' || x === 'children') || info.kids))
        error('children of the childless', at);
      if (wet && sc.weatherSafe === false) error('fair-weather scene in rain or snow', at);
      if (sc.weatherSafe === false) for (let i = e.slot >> 2; i <= Math.min(23, (e.slot + e.duration - 1) >> 2); i++) {
        const { kind } = hourly(seed, d, (6 + i) % 24);
        if (kind === 'rain' || kind === 'snow') { error('fair-weather scene in a wet hour', () => `${at()} ${kind} at ${(6 + i) % 24}:00`); break; }
      }
      if (sc.needs && !staged.has(e.sceneId)) {
        const w = (sc.needs === 'snowy' ? weatherAt : hourly)(seed, d, (6 + (e.slot >> 2)) % 24);
        if (!NEEDS[sc.needs](w, () => w.snowDepth)) error('scene without its weather', () => `${at()} needs ${sc.needs}, ${w.kind} ${w.temp.toFixed(1)}°`);
      }
      if (e.location === 'car' && age < 17 && !e.cast.some(x => /^(spouse|partner|parents?|grandparent|extra:driver)$/.test(x))) error('under 17 in the car without a grown-up', at);
      for (const h of HOBBY_OF.get(e.sceneId) ?? []) if (h === t.hobby || h === t.hobby2) r.hobbies[`${h} ${e.sceneId}`] = (r.hobbies[`${h} ${e.sceneId}`] ?? 0) + 1;
      if (e.location === 'beach' && e.pose === 'lie' && seasonOf(seed, d) === 0) error('lying on the beach in winter', at);
      if (e.location === 'swimming_pool' && !['idle', 'wave', 'cheer', 'exercise', 'swim'].includes(e.pose)) error('wrong pose in the water', at);
      if (age < 14 && info.work) error('child at work', at);
      if (age < 16 && e.pose === 'sit_drive' && real) error('child at the wheel', at);
      if (real && !t.employed && t.inCollege && e.sceneId === 'drive_to_work') error('student commuting to work', at);
      if (info.kinder && (age < 3 || age >= 7 || t.eduStage !== 1)) error('wrong age for kindergarten', at);
      if (prev) {
        const a = zone(prev.location), b = zone(e.location);
        if (a !== b) { r.moves++; if (a !== null && b !== null && !nextDoor(prev.location, e.location) && !info.working && !about(prev.sceneId).working) { r.teleports++; const k = `${prev.sceneId} > ${e.sceneId}`; r.jumps[k] = (r.jumps[k] ?? 0) + 1; } }
      }
      if (!info.sleep) {
        st.waking += e.duration;
        st.scenes[e.sceneId] = (st.scenes[e.sceneId] ?? 0) + e.duration;
        if (e.sceneId === 'idle_home') st.idle += e.duration;
      }
      r.scenes[e.sceneId] = (r.scenes[e.sceneId] ?? 0) + 1;
      if (real) r.realScenes[e.sceneId] = (r.realScenes[e.sceneId] ?? 0) + 1;
      r.locations[e.location] = (r.locations[e.location] ?? 0) + 1;
      prev = e;
    }
    if (age < 1.5) for (const e of list) if (!SCENES[e.sceneId].absent && !BABY_POSES.has(e.pose) && e.location !== 'car') error('a baby does not do that', () => `${where()} ${e.sceneId} ${e.pose}`);
    const last = events.find(e => e.id === 'premature_death' || e.id === 'death_cap');
    if (last) {
      const at = list.findIndex(e => e.sceneId.startsWith('final_death_')), n = list.filter(e => e.sceneId.startsWith('final_death_')).length, end = endingOf(last.cause ?? life?.causeOfDeath, seed, d);
      if (n !== 1) error('last day without exactly one death scene', () => `${where()} ${n}`);
      else if (list.slice(at + 1).some(e => !EPILOGUE.includes(e.sceneId))) error('something happens after the death', where);
      if (/accident|collapse|asleep/.test(end) && list.slice(0, at).some(e => /^final_(letters|bed|two|record|ward|doctor)/.test(e.sceneId))) error('a farewell that nobody could expect', () => `${where()} ${last.cause}`);
      r.endings[`${last.cause ?? '?'}: ${end}`] = (r.endings[`${last.cause ?? '?'}: ${end}`] ?? 0) + 1;
    } else if (list.some(e => e.sceneId.startsWith('final_'))) error('a last-day scene on another day', () => `${where()} ${list.find(e => e.sceneId.startsWith('final_')).sceneId}`);
    if (slot !== SLOTS) error('day is not 96 slots', () => `${where()} ${slot}`);
    if (events.some(e => e.id === 'premature_death' || e.id === 'death_cap') && list.findLast(e => e.sceneId !== 'final_empty_set')?.location !== 'show/edge') error('last day does not end at show/edge', where);

    const party = events.find(e => e.id === 'graduation_party' && e.level);
    if (party && !events.some(e => e.id === 'premature_death') && !list.some(e => e.sceneId === `graduation_${party.level}`)) error('graduation of the wrong level', where);

    // Every event shows at least one of its scenes, unless the day is the last one.
    for (const ev of events) {
      const def = EVENT_STAGING[ev.id];
      if (!def) { error('event without staging', ev.id); continue; }
      const ids = stagedIds(ev, t, d, traits, seed, life, new Set(events.map(e => e.id)));
      if (!ids.length) continue;
      if (ids.some(id => list.some(e => e.sceneId === id))) r.staged[ev.id] = (r.staged[ev.id] ?? 0) + 1;
      else error('event not staged', () => `${where()} ${ev.id}`);
    }
    return list;
  }
  return { r, day, error };
}

function stagedIds(ev, t, d, traits, seed, life, ids) {
  const livedTogether = underOneRoof(life, d, t, ids);
  const age = d / 365.25;
  const g = age < 1.5 ? 'b' : age < 3 ? 'd' : age < 12 ? 'k' : age < 18 && !t.inCollege && !t.retired ? 't' : t.retired || age >= 68 ? 'e' : 'a';
  const def = EVENT_STAGING[ev.id];
  return (typeof def === 'function' ? def({ g, t, age, traits, livedTogether, seed, day: d, care: t.housing === 5, dorm: t.housing === 1, yard: t.housing === 0 || t.housing === 3 || t.housing === 4, wet: ['rain', 'snow'].includes(weatherFor(seed, d)) }, ev) : def).s.filter(Boolean).map(x => x.split('@')[0]);
}

// ─── Synthesised lives ────────────────────────────────────────────────────────

function synthState(rng, day) {
  const age = day / 365.25, int = n => Math.floor(rng() * n), yes = p => rng() < p;
  const s = { alive: true, health: 20 + rng() * 80, sick: yes(0.06), disabled: yes(0.05), chronicDisease: yes(0.1), eduStage: 0,
    inCollege: false, collegeDropout: false, employed: false, jobTier: 0, incomeLevel: 0, retired: false, inRelationship: false, married: false,
    everDivorced: false, divorceCount: 0, widowed: false, numChildren: 0, friendCount: int(9), loneliness: rng() * 100, wealthLevel: rng() * 100,
    debtLevel: rng() * 60, jobCategory: 0, happiness: rng() * 100, stress: rng() * 100, fitness: rng() * 100, fame: rng() * 100, knowledge: rng() * 100,
    creativity: rng() * 100, karma: rng() * 100, housing: 0, pet: int(4), grandchildren: 0, countriesVisited: 0, addiction: false, hobby: age < 5 ? 0 : int(HOBBIES.length), hobby2: 0,
    hobbySkill: rng() * 100, cooking: rng() * 100, familyBond: rng() * 100, purpose: rng() * 100 };
  if (s.hobby && yes(0.35)) s.hobby2 = 1 + int(HOBBIES.length - 1);
  if (s.sick && yes(0.5)) s.health = rng() * 18;
  if (age < 5) return s;
  if (age < 18) {
    s.eduStage = age < 6.5 ? 1 : age < 13 ? 2 : 3;
    if (age >= 16) { s.employed = yes(0.3); s.jobCategory = s.employed ? 1 : 0; s.inRelationship = yes(0.4); }
    return s;
  }
  s.eduStage = 4;
  if (age < 23 && yes(0.6)) { s.eduStage = 5; s.inCollege = true; s.housing = yes(0.7) ? 1 : 2; s.inRelationship = yes(0.4); return s; }
  s.retired = age > 65 && yes(0.9);
  s.employed = !s.retired && yes(0.85);
  if (s.employed) { s.jobCategory = 1 + int(4); s.jobTier = 1 + int(4); s.incomeLevel = rng() * 100; }
  s.housing = age > 74 && yes(0.4) ? 5 : age < 26 && yes(0.3) ? 0 : 2 + int(3);
  s.inRelationship = yes(0.65); s.married = s.inRelationship && yes(0.75); s.widowed = !s.married && age > 50 && yes(0.4);
  if (age > 22 && yes(0.6)) { s.numChildren = 1 + int(3); if (age > 48) s.grandchildren = int(3); }
  s.addiction = yes(0.12);
  return s;
}

function synthPeople(state, day, rng) {
  const people = new Map();
  for (let i = 0; i < state.numChildren; i++)
    people.set(`child_${i}`, { role: `child_${i}`, birthDay: Math.max(18 * 365, day - Math.floor(rng() * Math.min(day - 18 * 365, 30 * 365))), deathDay: 1e9 });
  return people;
}

// Ages at which an event can be injected, and what it needs to be true.
const CHILDHOOD = { birth: [0, 0], first_word: [0.8, 1.4], first_steps: [0.9, 1.5], first_day_school: [5, 7], kindergarten_start: [5, 6.4], primary_school_start: [6, 10],
  middle_school_start: [11, 14], lost_tooth: [6, 9], learn_bike: [5, 10], imaginary_friend: [3, 8], bully_encounter: [7, 15], school_play: [6, 16], science_fair: [8, 16],
  sports_win: [10, 18], first_crush: [11, 15], first_kiss: [13, 17], first_heartbreak: [14, 18], prom: [16, 18], drivers_license: [16, 20], exam_failure: [12, 22],
  scholarship: [17, 18], high_school_graduation: [18, 18.2], graduation_party: [18, 23], gap_year: [18, 21], study_abroad: [19, 23], college_enrollment: [18, 22],
  college_graduation: [21, 24], college_dropout: [19, 23], sibling_born: [1, 8], injury_minor: [2, 90], gain_friend: [1, 80], lose_friend: [3, 80],
  family_member_death: [4, 70], illness_acute: [1, 90], illness_recovery: [1, 90], financial_windfall: [5, 80], financial_hardship: [5, 80],
  first_haircut: [1, 3], learn_swim: [4.6, 9.2], treehouse: [6, 12], lemonade_stand: [6, 12.5], sleepover: [7, 14], chickenpox: [2, 10], broken_bone: [3, 95], summer_camp: [8, 15.5], school_trip: [7, 17.8],
  spelling_bee: [7.5, 13], first_phone: [9.6, 15.6], got_glasses: [6, 40], braces: [10, 16], detention: [10, 18], learn_to_cook: [10, 25], first_snow: [0.3, 12], roommate_trouble: [18, 34], all_nighter: [17, 40],
  student_protest: [16, 32], internship: [18, 34], tattoo: [17.5, 62], lost_pet: [3, 90], pet_found: [3, 90], car_breakdown: [18, 86], heatwave: [2, 100], big_storm: [2, 100], snowed_in: [2, 100], food_poisoning: [3, 95],
  eclipse: [4, 100], northern_lights: [4, 95], meteor_shower: [5, 95], time_capsule: [8, 70], surprise_party: [6, 90], wedding_guest: [4, 88], new_neighbour: [4, 95], bad_haircut: [7, 80], camping_disaster: [5, 72],
  home_alone: [9, 13], paper_round: [12.5, 17.5], favourite_teacher: [7, 17.8], school_dance: [12.4, 17], best_friend: [5, 14], parents_divorce: [3, 17], parent_new_partner: [4, 17.9], parent_job_loss: [4, 17], coming_out: [15, 24], first_vote: [18, 27],
  wisdom_teeth: [17, 29], locked_out: [12, 92], stuck_in_lift: [6, 88], street_party: [4, 95], friend_quarrel: [10, 85], big_birthday: [1, 99], ski_trip: [6, 70], found_money: [5, 95], language_learned: [12, 85], hobby_milestone: [6, 95], goal_reached: [7, 95], goal_dropped: [7, 95], rescue: [12, 78], big_catch: [8, 88], summit_reached: [12, 74] };
const CAUSES = ['accident', 'heart attack', 'stroke', 'heart disease', 'cancer', 'old age', 'overdose', 'sudden illness', 'pneumonia', 'chronic disease', 'dementia', 'accident', 'accident', 'heart attack', 'stroke'];
const LATE = { mandatory_retirement: [64, 66], retirement_party: [58, 68], grandchild_born: [48, 75], move_care_home: [74, 95], last_goodbye: [60, 98],
  dementia_onset: [65, 90], child_graduates: [42, 65], child_leaves_home: [38, 60], premature_death: [2, 99], midlife_crisis: [40, 55],
  hip_replacement: [58, 92], hearing_aid: [58, 92], memoir: [60, 92], grandchild_visit: [48, 95], child_wedding: [44, 80], old_letter_found: [38, 96], reading_glasses: [43, 56], child_first_day_school: [24, 55],
  garden_prize: [26, 94], parent_moves_in: [38, 68], great_grandchild_born: [66, 98], golden_wedding: [70, 95], silver_wedding: [45, 75], stops_driving: [73, 96], first_day_retired: [58, 70], child_first_steps: [20, 50], child_learns_bike: [24, 60], parent_care: [38, 78] };

for (const a of ADVENTURES) CHILDHOOD[a.id] = a.ages;

function shapeFor(id, s) {
  if (/^(marry|honeymoon|silver_wedding|golden_wedding|wedding_anniversary|first_child|subsequent_child|pregnancy_loss|reconciliation|child_wedding)$/.test(id)) s.married = s.inRelationship = true;
  if (/^(meet_partner|proposal_rejected|engagement|first_kiss|workplace_romance|move_in_together)$/.test(id)) s.inRelationship = true;
  if (/child_graduates|child_leaves|first_child|subsequent_child|grandchild|^child_/.test(id)) s.numChildren = Math.max(1, s.numChildren);
  if (/^grandchild/.test(id)) s.grandchildren = 1;
  if (/^(adopt_pet|lost_pet|pet_found)$/.test(id)) s.pet = s.pet || 1;
  const is = ADVENTURES.find(a => a.id === id)?.is; if (is?.has('kids')) s.numChildren = Math.max(1, s.numChildren); if (is?.has('grandkids')) s.grandchildren = 1; if (is?.has('couple')) s.inRelationship = true;
  if (id === 'move_care_home') s.housing = 5;
  if (id === 'premature_death') s.alive = false;
  return s;
}

// ─── The days after, and two under one roof ───────────────────────────────────

/** Heavy events cancel work and outings for as long as their rule says, unless something else happens. */
function afterwards(life, seed, day, error, r) {
  for (const [from, events] of life.eventLog) if (events.some(e => AFTERMATH[e.id])) for (let d = from + 1; d < Math.min(from + 14, life.deathDay); d++) {
    const today = life.eventLog.get(d) ?? [];
    const c = { day: d, traits: life.traits }, rule = aftermathOn(c, life);
    if (!rule || !(rule.staged.length || d < from + 5 && (rule.off || rule.stay))) continue;
    const kept = new Set(rule.staged.flatMap(x => x.s.map(y => y.split('@')[0])));
    const list = day(getDay(life.buf, d), life.traits, today, d, seed, life.people, { real: true, life });
    r.after.days++;
    if (!today.length && !list.some(e => rule.staged.length && kept.has(e.sceneId)) && rule.staged.length) error('a later day without its scene', () => `seed ${seed} day ${d}: ${[...kept]}`);
    if (today.length || d >= from + 5) continue;
    const at = e => `seed ${seed} day ${d}, after ${events.map(x => x.id)} on ${from}: ${e.sceneId}`;
    const work = list.find(e => e.sceneId.startsWith('work_') || /^(school_class|high_school_class)$/.test(e.sceneId));
    if (rule.off && work) error('back to work too soon', () => at(work));
    const out = rule.stay && list.find(e => !kept.has(e.sceneId) && !e.sceneId.startsWith('work_') && !/^(home|dorm|care_home|hospital|neighborhood|school|university)/.test(e.location) && zone(e.location) !== null && !/^(chapel|college_cafeteria)/.test(e.sceneId));
    if (out) error('out for fun too soon', () => at(out));
  }
}

/** Every 40th day of a couple's life under one roof: an evening scene and a night with the other in it. */
function together(life, seed, r) {
  const people = life.people;
  for (const b of bondsOf(life)) for (let d = b.home + 3; d < Math.min(b.to, life.deathDay); d += b.to - d > 40 || b.to - d < 9 ? 40 : 8) {
    const t = getDay(life.buf, d), events = life.eventLog.get(d) ?? [], strained = /breakup|divorce/.test(b.end) && b.to - d <= 35;
    if (t.sick || events.length || aftermathOn({ day: d, traits: life.traits }, life)?.share > 0.3) continue;
    const list = generateDaySchedule(t, life.traits, events, d, seed, people, life), mate = e => e.cast.includes('spouse') || e.cast.includes('partner');
    if (strained) { r.couples.tense++; if (list.some(e => /^(tense_|sleep_sofa|couple_quarrel)/.test(e.sceneId))) r.couples.strain++; continue; }
    r.couples.days++;
    if (list.some(e => e.slot + e.duration > 44 && SCENES[e.sceneId].pose !== 'sleep' && mate(e))) r.couples.evenings++;
    if (list.some(e => SCENES[e.sceneId].pose === 'sleep' && mate(e))) r.couples.nights++;
  }
}

// ─── Weeks ────────────────────────────────────────────────────────────────────

/** Six weeks in a row from every third year of a life: how many different things happen, and does anything come back? */
function weeksOf(life, seed, i, r) {
  for (let from = 200 + i * 37 % 300; from + 42 < life.deathDay; from += 1096) {
    const t0 = getDay(life.buf, from), st = r.weeks[stageOf(t0, from)] ??= { weeks: 0, days: 0, inDay: 0, inWeek: 0, runs: 0, same: 0, regular: 0 };
    const seen = new Map();
    let before = null;
    st.runs++;
    for (let w = 0; w < 6; w++) {
      const week = new Set(), text = [];
      for (let k = 0; k < 7; k++) {
        const d = from + w * 7 + k, list = generateDaySchedule(getDay(life.buf, d), life.traits, life.eventLog.get(d) ?? [], d, seed, life.people, life);
        const ids = new Set(list.filter(e => !about(e.sceneId).sleep).map(e => e.sceneId));
        st.days++; st.inDay += ids.size;
        for (const id of ids) { week.add(id); if (!about(id).working && !DAILY.test(id)) seen.set(`${k} ${id}`, (seen.get(`${k} ${id}`) ?? 0) + 1); }
        text.push(list.map(e => e.sceneId).join());
      }
      st.weeks++; st.inWeek += week.size;
      const all = text.join('|'); if (all === before) st.same++;
      before = all;
    }
    // Things of one weekday: how many of the six weeks had the most faithful of them?
    st.regular += Math.max(0, ...[...seen].filter(([key]) => [0, 1, 2, 3, 4, 5, 6].filter(k => seen.get(`${k} ${key.slice(2)}`) > 1).length === 1).map(x => x[1])) / 6;
  }
}
const DAILY = /^(eat_|drive_|walk_to|commute|bus_|school_|kindergarten_|high_school_|college_|baby_feeding|baby_diaper|shower|brush|get_)/;

// ─── Worker ───────────────────────────────────────────────────────────────────

function work({ index, seeds, step }) {
  const vocab = contract(), { r, day, error } = makeChecker(vocab);
  const allEvents = [...new Set([...Object.keys(EVENT_STAGING), ...vocab.events, ...Object.keys(EVENT_INFO ?? {})])].filter(id => id !== 'birth');

  for (let i = index; i < seeds; i += WORKERS) {
    const seed = 1 + i * 7919, life = simulateLife(seed);
    for (let d = 0, k = 0; d < 36501; d++) {
      const events = life.eventLog.get(d) ?? [];
      if (d > 0 && !events.length && (d + i) % step) continue;
      const t = getDay(life.buf, d);
      if (!t.alive && !events.length) break;
      day(t, life.traits, events, d, seed, life.people, { real: true, again: k++ % 8 === 0, life });
      if (!t.alive) break;
    }
    afterwards(life, seed, day, error, r); together(life, seed, r);
    if (i % 8 < 2) weeksOf(life, seed, i, r);      // a quarter of the lives
  }

  const traitsOf = rng => ({ sex: rng() < 0.5 ? 0 : 1, introversion: rng(), ambition: rng(), resilience: rng(), baseHealth: rng() });
  const total = 60000;
  for (let i = index; i < total; i += WORKERS) {
    const rng = makeRng(77, i), seed = 1 + Math.floor(rng() * 1e9), d = Math.floor(rng() * 34000), s = synthState(rng, d);
    day(s, traitsOf(rng), [], d, seed, synthPeople(s, d, rng), { again: i % 16 < 2 });
  }

  allEvents.forEach((id, n) => {
    const [from, till] = CHILDHOOD[id] ?? LATE[id] ?? [21, 70];
    for (let j = index; j < 80; j += WORKERS) {
      const rng = makeRng(99 + n, j), seed = 1 + Math.floor(rng() * 1e9), d = Math.max(1, Math.floor((from + rng() * (till - from)) * 365.25));
      const s = shapeFor(id, synthState(rng, d)), events = [{ id, attended: rng() < 0.7, ...(id === 'premature_death' && { cause: CAUSES[j % CAUSES.length] }), ...(id === 'graduation_party' && { level: d < 19.5 * 365.25 ? 'school' : 'college' }) }];
      // The second half of the runs has company: up to three more events on the same day.
      if (j >= 40 && d > 21 * 365.25) for (let k = 0; k < 1 + j % 3; k++) {
        const other = allEvents[Math.floor(rng() * allEvents.length)];
        if (!CHILDHOOD[other] && !LATE[other] && other !== 'death_cap' && !EVENT_STAGING[other]?.trip && !EVENT_STAGING[id]?.trip && !events.some(e => e.id === other)) { events.push({ id: other, attended: true }); shapeFor(other, s); }
      }
      day(s, traitsOf(rng), events, d, seed, synthPeople(s, d, rng), { again: j % 8 < 2 });
    }
  });
  parentPort.postMessage(r);
}

// Per climate, in ten years: kinds of weather at least, winter snow days at least, snow days at most (not in the mountains).
const SNOW = { temperate: [5, 40, Infinity], continental: [5, 40, Infinity], nordic: [5, 40, Infinity], maritime: [4, 0, 40], 'maritime hills': [4, 0, 80], 'maritime mountains': [4, 20, Infinity],
  mediterranean: [4, 0, 5], desert: [4, 0, 5], tropical: [4, 0, 5] };

// ─── Main ─────────────────────────────────────────────────────────────────────

function merge(a, b) {
  for (const k in b) {
    if (typeof b[k] === 'number') a[k] = (a[k] ?? 0) + b[k];
    else if (Array.isArray(b[k])) a[k] = (a[k] ?? []).concat(b[k]).slice(0, 6);
    else a[k] = merge(a[k] ?? {}, b[k]);
  }
  return a;
}

async function main() {
  const arg = (name, def) => { const i = process.argv.indexOf(name); return i < 0 ? def : Number(process.argv[i + 1]); };
  const seeds = arg('--seeds', 200), step = arg('--step', 31), started = Date.now();
  const vocab = contract(), problems = [];
  const fail = m => problems.push(m);

  // The catalog itself
  for (const [id, sc] of Object.entries(SCENES)) {
    if (!vocab.locations.has(sc.location)) fail(`${id}: unknown location ${sc.location}`);
    if (!vocab.poses.has(sc.pose)) fail(`${id}: unknown pose ${sc.pose}`);
    if (!sc.label) fail(`${id}: no label`);
    if (!(sc.minDuration >= 1 && sc.minDuration <= sc.defaultDuration && sc.defaultDuration <= sc.maxDuration)) fail(`${id}: durations out of order`);
    for (const x of sc.cast) if (x.startsWith('extra:') ? !vocab.archetypes.has(x.slice(6)) : !vocab.tokens.has(x)) fail(`${id}: unknown cast ${x}`);
  }
  for (const [id, def] of Object.entries(EVENT_STAGING)) if (typeof def !== 'function')
    for (const x of def.s.filter(Boolean)) if (!SCENES[x.split('@')[0]]) fail(`event ${id}: unknown scene ${x}`);
  for (const id of new Set([...vocab.events, ...Object.keys(EVENT_INFO ?? {})])) if (!EVENT_STAGING[id]) fail(`event ${id} has no staging`);

  // Hobbies
  if (HOBBIES.length !== HOBBY_SCENES.length) fail(`${HOBBIES.length - 1} hobbies, scenes for ${HOBBY_SCENES.length - 1}`);
  HOBBY_SCENES.forEach((ids, h) => {
    if (h && ids.length < 2) fail(`hobby ${HOBBIES[h]} has ${ids.length} scenes`);
    if (h && !(ids.some(id => zone(SCENES[id].location) === 'home') && ids.some(id => zone(SCENES[id].location) !== 'home'))) fail(`hobby ${HOBBIES[h]} is not both at home and out`);
  });
  for (const [id, sc] of Object.entries(SCENES)) if (sc.needs && !NEEDS[sc.needs]) fail(`${id}: unknown weather ${sc.needs}`);

  // Calendar and weather
  const climates = new Set(), kinds = new Set();
  for (let seed = 1; seed <= 50; seed++) {
    const seen = new Set(), snow = [0, 0, 0, 0];
    for (let d = 0; d < 3650; d++) {
      const w = weatherFor(seed, d), q = seasonOf(seed, d);
      seen.add(w); if (w === 'snow') snow[q]++;
      if (w !== dayWeather(seed, d).kind) fail(`weatherFor differs from dayWeather, seed ${seed} day ${d}`);
      if (q !== calendarFor(seed, d).season) fail(`season mismatch seed ${seed} day ${d}`);
    }
    const { id, region } = climateOf(seed), high = region === 'mountains', all = snow.reduce((a, b) => a + b);
    climates.add(id); seen.forEach(w => kinds.add(w));
    const [kindsMin, winterMin, most] = SNOW[`${id} ${region}`] ?? SNOW[id];
    if (seen.size < kindsMin || snow[2] || snow[0] < winterMin || (all > most && !high)) fail(`weather of seed ${seed} (${id} ${region}): ${[...seen]}, snow by season ${snow}`);
  }

  if (climates.size !== CLIMATE_IDS.length || kinds.size !== 5) fail(`only ${[...climates]} with ${[...kinds]} in 50 seeds`);

  const parts = await Promise.all(Array.from({ length: WORKERS }, (_, index) => new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { index, seeds, step } });
    w.once('message', resolve); w.once('error', reject);
    w.once('exit', code => { if (code) reject(new Error(`worker exited with ${code}`)); });
  })));
  const r = parts.reduce(merge, {});

  for (const [kind, e] of Object.entries(r.errors ?? {})) fail(`${kind}: ${e.n}×\n      ${e.examples.join('\n      ')}`);
  const unseen = Object.keys(SCENES).filter(id => !r.scenes[id]);
  if (unseen.length) fail(`scenes never emitted: ${unseen.join(' ')}`);
  const idleHobby = HOBBY_SCENES.flatMap((ids, h) => ids.filter(id => !r.hobbies[`${h} ${id}`]).map(id => `${HOBBIES[h]}: ${id}`));
  if (idleHobby.length) fail(`hobby scenes never emitted for their hobby: ${idleHobby.join(', ')}`);
  const empty = [...vocab.locations].filter(l => !r.locations[l]);
  if (empty.length) fail(`locations never emitted: ${empty.join(' ')}`);

  const pct = x => `${(100 * x).toFixed(1)}%`;
  console.log(`${r.days} days, ${r.entries} entries, ${r.twice} generated twice, ${((Date.now() - started) / 1000).toFixed(1)} s`);
  console.log(`${Object.keys(SCENES).length} scenes (${Object.keys(r.realScenes).length} seen in the ${seeds} real lives), ${vocab.locations.size} locations, ${Object.keys(r.staged).length} events staged`);
  let waking = 0, idle = 0;
  console.log('\nstage          waking slots   scenes   top-20 share   idle   most common');
  for (const [name, s] of Object.entries(r.stages)) {
    const sorted = Object.entries(s.scenes).sort((a, b) => b[1] - a[1]), top = sorted.slice(0, 20).reduce((n, x) => n + x[1], 0) / s.waking;
    waking += s.waking; idle += s.idle;
    console.log(`${name.padEnd(14)} ${String(s.waking).padStart(12)} ${String(sorted.length).padStart(8)} ${pct(top).padStart(14)} ${pct(s.idle / s.waking).padStart(6)}   ${sorted.slice(0, 3).map(x => `${x[0]} ${pct(x[1] / s.waking)}`).join(', ')}`);
    if (top > LIMITS.top20 && !['baby', 'toddler', 'care home'].includes(name)) fail(`${name}: the top 20 scenes fill ${pct(top)} of waking time`);
  }
  console.log('\nstage            weeks   scenes a day   a week   identical weeks   most regular thing');
  for (const [name, w] of Object.entries(r.weeks)) {
    const inDay = w.inDay / w.days, inWeek = w.inWeek / w.weeks;
    console.log(`${name.padEnd(14)} ${String(w.weeks).padStart(7)} ${inDay.toFixed(1).padStart(14)} ${inWeek.toFixed(1).padStart(8)} ${String(w.same).padStart(17)} ${(6 * w.regular / w.runs).toFixed(1).padStart(13)} of 6 weeks`);
    if (inDay < VARIETY.day) fail(`${name}: only ${inDay.toFixed(1)} different scenes a day`);
    if (inWeek < VARIETY.week) fail(`${name}: only ${inWeek.toFixed(1)} different scenes a week`);
    if (w.same) fail(`${name}: ${w.same} weeks repeat the week before exactly`);
  }
  const { days: cd, evenings, nights, tense, strain } = r.couples;
  console.log(`\nCouples under one roof: evenings shared ${pct(evenings / cd)}, nights ${pct(nights / cd)} of ${cd} days; ${pct(strain / tense)} of ${tense} days before a separation show it`);
  if (evenings / cd < SHARED.evenings || nights / cd < SHARED.nights) fail('couples who live together see too little of each other');
  if (strain / tense < 0.7) fail('separations come out of nowhere');
  console.log(`Days after a heavy event: ${r.after.days} checked.  Endings: ${Object.entries(r.endings).sort((a, b) => b[1] - a[1]).map(x => x.join(' ')).join(', ')}`);
  console.log(`\nidle_home: ${pct(idle / waking)} of waking slots.  Moves without travel: ${pct(r.teleports / r.moves)} of ${r.moves}`);
  if (process.argv.includes('--jumps')) console.log(Object.entries(r.jumps).sort((a, b) => b[1] - a[1]).slice(0, 25).map(x => `  ${x[1]}  ${x[0]}`).join('\n'));
  if (idle / waking > LIMITS.idle) fail('idle share too high');
  if (r.teleports / r.moves > LIMITS.teleports) fail('too many moves without travel');

  if (problems.length) { console.log(`\nFAILED\n${problems.slice(0, 40).map(p => `  - ${p}`).join('\n')}`); process.exit(1); }
  console.log('\nOK');
}

if (isMainThread) await main(); else work(workerData);
