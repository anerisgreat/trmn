// schedule.js — Deterministic daily schedule generator.
// Same (masterSeed, currentDay) → identical 96-slot schedule on any platform.

import { makeRng } from './life.js';

// ─── SLOT LAYOUT ──────────────────────────────────────────────────────────────
// 96 slots × 15 min = 24 hours, anchored at 06:00.

export const SLOTS    = 96;
export const SLOT_MIN = 15;

const B = Object.freeze({
  MORNING_START:    0,   // 06:00
  MORNING_END:     12,   // 09:00
  EARLY_DAY_START: 12,
  EARLY_DAY_END:   24,   // 12:00
  AFTERNOON_START: 24,
  AFTERNOON_END:   44,   // 17:00
  EARLY_EVE_START: 44,
  EARLY_EVE_END:   56,   // 20:00
  LATE_EVE_START:  56,
  LATE_EVE_END:    64,   // 22:00
  SLEEP_START:     64,
  SLEEP_END:       96,   // 06:00 next day
});

// ─── HELPERS ──────────────────────────────────────────────────────────────────

// Convert slot index to "HH:MM" string (slot 0 = 06:00).
export function slotToTime(slot) {
  const total   = 6 * 60 + slot * SLOT_MIN;
  const hh      = Math.floor(total / 60) % 24;
  const mm      = total % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// ─── SCENE CATALOG ────────────────────────────────────────────────────────────
// Each entry: label, location, defaultDuration (slots), minDuration, maxDuration.
// blocks/stages are metadata for future filtering — not enforced by the generator.

export const SCENES = {

  // ── Morning / home ────────────────────────────────────────────────────────
  wake_up:              { label: 'Wake up',                    location: 'home/bedroom',        defaultDuration: 1,  minDuration: 1,  maxDuration: 1 },
  bathroom_morning:     { label: 'Morning bathroom',           location: 'home/bathroom',       defaultDuration: 1,  minDuration: 1,  maxDuration: 2 },
  get_dressed:          { label: 'Get dressed',                location: 'home/bedroom',        defaultDuration: 1,  minDuration: 1,  maxDuration: 1 },
  morning_coffee:       { label: 'Morning coffee',             location: 'home/kitchen',        defaultDuration: 1,  minDuration: 1,  maxDuration: 1 },
  morning_exercise:     { label: 'Morning exercise',           location: 'home/yard',           defaultDuration: 2,  minDuration: 1,  maxDuration: 4 },
  morning_news:         { label: 'Morning news',               location: 'home/living_room',    defaultDuration: 1,  minDuration: 1,  maxDuration: 2 },
  make_breakfast:       { label: 'Make breakfast',             location: 'home/kitchen',        defaultDuration: 1,  minDuration: 1,  maxDuration: 2 },
  eat_breakfast_alone:  { label: 'Breakfast (alone)',          location: 'home/kitchen',        defaultDuration: 1,  minDuration: 1,  maxDuration: 2 },
  eat_breakfast_family: { label: 'Breakfast with family',      location: 'home/kitchen',        defaultDuration: 2,  minDuration: 1,  maxDuration: 2 },
  wake_children:        { label: 'Wake the children',          location: 'home/children_room',  defaultDuration: 1,  minDuration: 1,  maxDuration: 1 },
  pack_school_bag:      { label: 'Pack school bag',            location: 'home',                defaultDuration: 1,  minDuration: 1,  maxDuration: 1 },
  pack_lunch:           { label: 'Pack lunch',                 location: 'home/kitchen',        defaultDuration: 1,  minDuration: 1,  maxDuration: 1 },

  // ── Transitions / travel ──────────────────────────────────────────────────
  drive_to_work:        { label: 'Drive to work',              location: 'car',                 defaultDuration: 2,  minDuration: 1,  maxDuration: 4 },
  commute_bus_to_work:  { label: 'Bus to work',                location: 'transit',             defaultDuration: 3,  minDuration: 2,  maxDuration: 5 },
  walk_to_work:         { label: 'Walk to work',               location: 'street',              defaultDuration: 2,  minDuration: 1,  maxDuration: 4 },
  drive_to_school:      { label: 'Drive to school',            location: 'car',                 defaultDuration: 1,  minDuration: 1,  maxDuration: 2 },
  walk_to_school:       { label: 'Walk to school',             location: 'street',              defaultDuration: 2,  minDuration: 1,  maxDuration: 4 },
  drive_home:           { label: 'Drive home',                 location: 'car',                 defaultDuration: 2,  minDuration: 1,  maxDuration: 4 },
  commute_bus_home:     { label: 'Bus home',                   location: 'transit',             defaultDuration: 3,  minDuration: 2,  maxDuration: 5 },
  walk_home:            { label: 'Walk home',                  location: 'street',              defaultDuration: 2,  minDuration: 1,  maxDuration: 4 },
  drive_to_hospital:    { label: 'Drive to hospital',          location: 'car',                 defaultDuration: 1,  minDuration: 1,  maxDuration: 2 },
  drive_to_funeral:     { label: 'Drive to funeral',           location: 'car',                 defaultDuration: 1,  minDuration: 1,  maxDuration: 2 },
  pick_up_children:     { label: 'Pick up children',           location: 'car',                 defaultDuration: 1,  minDuration: 1,  maxDuration: 2 },

  // ── Work ─────────────────────────────────────────────────────────────────
  work_desk:            { label: 'Work at desk',               location: 'office',              defaultDuration: 8,  minDuration: 4,  maxDuration: 16 },
  work_meeting:         { label: 'Work meeting',               location: 'office/conference',   defaultDuration: 4,  minDuration: 2,  maxDuration: 6 },
  work_phone_call:      { label: 'Work call',                  location: 'office',              defaultDuration: 2,  minDuration: 1,  maxDuration: 3 },
  work_email:           { label: 'Catch up on emails',         location: 'office',              defaultDuration: 2,  minDuration: 1,  maxDuration: 4 },
  work_lunch_break:     { label: 'Lunch break',                location: 'cafeteria',           defaultDuration: 3,  minDuration: 2,  maxDuration: 4 },
  work_physical_labor:  { label: 'Physical work',              location: 'job_site',            defaultDuration: 8,  minDuration: 4,  maxDuration: 16 },
  work_customer_service:{ label: 'Customer service shift',     location: 'store',               defaultDuration: 8,  minDuration: 4,  maxDuration: 16 },
  work_creative_studio: { label: 'Studio work',                location: 'studio',              defaultDuration: 8,  minDuration: 4,  maxDuration: 16 },

  // ── Education ─────────────────────────────────────────────────────────────
  kindergarten_class:   { label: 'Kindergarten class',         location: 'school/classroom',    defaultDuration: 8,  minDuration: 4,  maxDuration: 12 },
  kindergarten_nap:     { label: 'Nap time',                   location: 'school/nap_room',     defaultDuration: 4,  minDuration: 2,  maxDuration: 6 },
  kindergarten_lunch:   { label: 'Kindergarten lunch',         location: 'school/cafeteria',    defaultDuration: 2,  minDuration: 2,  maxDuration: 2 },
  kindergarten_playground: { label: 'Playground',              location: 'school/playground',   defaultDuration: 4,  minDuration: 2,  maxDuration: 6 },
  school_class:         { label: 'Class',                      location: 'school/classroom',    defaultDuration: 4,  minDuration: 4,  maxDuration: 4 },
  school_recess:        { label: 'Recess',                     location: 'school/playground',   defaultDuration: 2,  minDuration: 2,  maxDuration: 2 },
  school_lunch:         { label: 'School lunch',               location: 'school/cafeteria',    defaultDuration: 2,  minDuration: 2,  maxDuration: 2 },
  college_lecture:      { label: 'Lecture',                    location: 'university/hall',     defaultDuration: 4,  minDuration: 4,  maxDuration: 4 },
  college_study_library:{ label: 'Study in library',           location: 'university/library',  defaultDuration: 6,  minDuration: 4,  maxDuration: 12 },
  college_lab:          { label: 'Lab work',                   location: 'university/lab',      defaultDuration: 4,  minDuration: 4,  maxDuration: 6 },
  college_cafeteria:    { label: 'Campus cafeteria',           location: 'university/cafeteria',defaultDuration: 2,  minDuration: 2,  maxDuration: 3 },
  college_dorm_study:   { label: 'Study in dorm',              location: 'dorm/room',           defaultDuration: 4,  minDuration: 2,  maxDuration: 8 },

  // ── Home / daytime ────────────────────────────────────────────────────────
  home_chores:          { label: 'Household chores',           location: 'home',                defaultDuration: 4,  minDuration: 2,  maxDuration: 8 },
  watch_tv_day:         { label: 'Watch TV',                   location: 'home/living_room',    defaultDuration: 4,  minDuration: 2,  maxDuration: 8 },
  read_book:            { label: 'Read a book',                location: 'home/living_room',    defaultDuration: 4,  minDuration: 2,  maxDuration: 8 },
  nap:                  { label: 'Nap',                        location: 'home/bedroom',        defaultDuration: 4,  minDuration: 2,  maxDuration: 6 },
  garden:               { label: 'Gardening',                  location: 'home/yard',           defaultDuration: 4,  minDuration: 2,  maxDuration: 8 },
  cook_lunch:           { label: 'Cook lunch',                 location: 'home/kitchen',        defaultDuration: 2,  minDuration: 1,  maxDuration: 3 },
  eat_lunch_home:       { label: 'Lunch at home',              location: 'home/kitchen',        defaultDuration: 2,  minDuration: 1,  maxDuration: 2 },
  job_search:           { label: 'Job search',                 location: 'home/desk',           defaultDuration: 4,  minDuration: 2,  maxDuration: 8 },
  phone_scroll:         { label: 'Phone',                      location: 'home',                defaultDuration: 2,  minDuration: 1,  maxDuration: 4 },
  hobby_at_home:        { label: 'Hobby time',                 location: 'home',                defaultDuration: 4,  minDuration: 2,  maxDuration: 8 },
  idle_home:            { label: 'At home',                    location: 'home',                defaultDuration: 1,  minDuration: 1,  maxDuration: 96 },

  // ── Evening / social ──────────────────────────────────────────────────────
  cook_dinner:          { label: 'Cook dinner',                location: 'home/kitchen',        defaultDuration: 3,  minDuration: 2,  maxDuration: 4 },
  eat_dinner_alone:     { label: 'Dinner (alone)',             location: 'home/kitchen',        defaultDuration: 2,  minDuration: 1,  maxDuration: 3 },
  eat_dinner_family:    { label: 'Dinner with family',         location: 'home/dining_room',    defaultDuration: 3,  minDuration: 2,  maxDuration: 4 },
  wash_dishes:          { label: 'Wash dishes',                location: 'home/kitchen',        defaultDuration: 1,  minDuration: 1,  maxDuration: 2 },
  evening_walk:         { label: 'Evening walk',               location: 'neighborhood',        defaultDuration: 2,  minDuration: 1,  maxDuration: 4 },
  go_to_bar:            { label: 'Bar with friends',           location: 'bar',                 defaultDuration: 6,  minDuration: 4,  maxDuration: 8 },
  go_to_park:           { label: 'Walk in the park',           location: 'park',                defaultDuration: 4,  minDuration: 2,  maxDuration: 6 },
  go_to_park_with_parents: { label: 'Park with parents',       location: 'park',                defaultDuration: 4,  minDuration: 2,  maxDuration: 6 },
  visit_friend:         { label: 'Visit a friend',             location: 'friend_home',         defaultDuration: 4,  minDuration: 2,  maxDuration: 8 },
  call_family:          { label: 'Call family',                location: 'home',                defaultDuration: 2,  minDuration: 1,  maxDuration: 3 },
  watch_tv_evening:     { label: 'Watch TV',                   location: 'home/living_room',    defaultDuration: 4,  minDuration: 2,  maxDuration: 8 },
  read_evening:         { label: 'Read before bed',            location: 'home/bedroom',        defaultDuration: 2,  minDuration: 1,  maxDuration: 4 },
  evening_bath_children:{ label: "Children's bath time",       location: 'home/bathroom',       defaultDuration: 2,  minDuration: 1,  maxDuration: 3 },
  bedtime_story:        { label: 'Bedtime story',              location: 'home/children_room',  defaultDuration: 1,  minDuration: 1,  maxDuration: 2 },
  romantic_evening:     { label: 'Evening together',           location: 'home',                defaultDuration: 2,  minDuration: 1,  maxDuration: 4 },

  // ── Special / event-driven ────────────────────────────────────────────────
  stay_home_sick:       { label: 'Home sick',                  location: 'home',                defaultDuration: 8,  minDuration: 4,  maxDuration: 20 },
  rest_in_bed:          { label: 'Rest in bed',                location: 'home/bedroom',        defaultDuration: 8,  minDuration: 4,  maxDuration: 20 },
  take_medication:      { label: 'Take medication',            location: 'home',                defaultDuration: 1,  minDuration: 1,  maxDuration: 1 },
  emergency_room:       { label: 'Emergency room',             location: 'hospital',            defaultDuration: 12, minDuration: 8,  maxDuration: 20 },
  hospital_stay:        { label: 'Hospital stay',              location: 'hospital',            defaultDuration: 20, minDuration: 12, maxDuration: 32 },
  funeral_ceremony:     { label: 'Funeral',                    location: 'cemetery',            defaultDuration: 6,  minDuration: 4,  maxDuration: 8 },
  funeral_wake:         { label: 'Funeral wake',               location: 'venue',               defaultDuration: 4,  minDuration: 2,  maxDuration: 6 },
  wedding_ceremony:     { label: 'Wedding ceremony',           location: 'venue',               defaultDuration: 6,  minDuration: 4,  maxDuration: 8 },
  wedding_reception:    { label: 'Wedding reception',          location: 'venue',               defaultDuration: 8,  minDuration: 6,  maxDuration: 12 },
  birthday_party:       { label: 'Birthday party',             location: 'venue',               defaultDuration: 6,  minDuration: 4,  maxDuration: 8 },
  job_interview:        { label: 'Job interview',              location: 'office',              defaultDuration: 2,  minDuration: 2,  maxDuration: 4 },
  moving_boxes:         { label: 'Moving day',                 location: 'home',                defaultDuration: 20, minDuration: 16, maxDuration: 28 },

  // ── Sleep ─────────────────────────────────────────────────────────────────
  sleep:                { label: 'Sleep',                      location: 'home/bedroom',        defaultDuration: 32, minDuration: 8,  maxDuration: 32 },
  sleep_fitfully:       { label: 'Restless sleep',             location: 'home/bedroom',        defaultDuration: 32, minDuration: 8,  maxDuration: 32 },
  insomnia_awake:       { label: 'Awake at night',             location: 'home',                defaultDuration: 4,  minDuration: 2,  maxDuration: 8 },
};

// ─── INTERNAL HELPERS ─────────────────────────────────────────────────────────

// Classify the character's current life stage from today's packed state + age.
function detectLifeStage(today, age) {
  if (today.sick && today.health < 25) return 'very_sick';
  if (today.sick)                      return 'sick';
  if (age < 5)                         return 'toddler';
  if (today.eduStage === 1)            return 'kindergarten';
  if (today.eduStage === 2 || today.eduStage === 3) return 'school';
  if (today.inCollege)                 return 'college';
  if (today.retired)                   return 'retired';
  if (today.employed)                  return 'worker';
  if (age >= 16)                       return 'unemployed';
  return 'child';
}

// Extract which life events require forced schedule blocks today.
function collectForced(dayEvents) {
  const ids      = new Set(dayEvents.map(e => e.id));
  const funeralEntry = dayEvents.find(e => e.id === 'family_member_death');
  return {
    illness:  ids.has('illness_acute'),
    accident: ids.has('serious_accident') || ids.has('injury_serious'),
    newChild: ids.has('first_child') || ids.has('subsequent_child'),
    married:  ids.has('marry'),
    funeral:  !!(funeralEntry?.attended),
    moving:   ids.has('move_city'),
    death:    ids.has('premature_death'),
  };
}

// Work scene keyed by jobCategory string (jobCategory is not packed into the
// buffer — it's derived here from masterSeed for a consistent per-character type).
const WORK_SCENES = {
  service:      'work_customer_service',
  professional: 'work_desk',
  trade:        'work_physical_labor',
  creative:     'work_creative_studio',
};
const JOB_CATS = Object.keys(WORK_SCENES);

// Derive commute scene from introversion trait + rng draw.
function commuteScene(traits, toWork, rng) {
  if (traits.introversion > 0.6) return toWork ? 'drive_to_work'       : 'drive_home';
  return rng() < 0.5             ? (toWork ? 'commute_bus_to_work' : 'commute_bus_home')
                                 : (toWork ? 'drive_to_work'       : 'drive_home');
}

// Schedule builder: sequential slot allocation, clamped to SLOTS.
function makeBuilder() {
  const entries = [];
  let   cursor  = 0;

  const self = {
    push(sceneId, duration) {
      if (cursor >= SLOTS) return self;
      const scene = SCENES[sceneId];
      const dur   = Math.min(duration ?? scene.defaultDuration, SLOTS - cursor);
      entries.push({ slot: cursor, duration: dur, sceneId, location: scene.location, label: scene.label });
      cursor += dur;
      return self;
    },
    // Fill from current position to `toSlot` with `sceneId`.
    fill(sceneId, toSlot) {
      const rem = Math.min(toSlot, SLOTS) - cursor;
      if (rem > 0) self.push(sceneId, rem);
      return self;
    },
    get slot() { return cursor; },
    build() {
      if (cursor < SLOTS) self.push('sleep', SLOTS - cursor);
      return entries;
    },
  };
  return self;
}

// ─── SCHEDULE GENERATION ──────────────────────────────────────────────────────

/**
 * Generate a complete 96-slot day schedule deterministically.
 *
 * @param {object}   today       - Result of getDay(buf, currentDay)
 * @param {object}   traits      - { sex, introversion, ambition, resilience, baseHealth }
 * @param {Array}    dayEvents   - eventLog.get(currentDay) || []
 * @param {number}   currentDay  - Day index (0–36500)
 * @param {number}   masterSeed  - uint32; same seed → same schedule
 * @returns {Array<{slot, duration, sceneId, location, label}>}
 */
export function generateDaySchedule(today, traits, dayEvents, currentDay, masterSeed) {
  const age     = Math.floor(currentDay / 365.25) | 0;
  const stage   = detectLifeStage(today, age);
  const forced  = collectForced(dayEvents);
  // Isolated RNG stream: offset 50000 clears the life sim's 0–36500 range.
  const rng     = makeRng(masterSeed, currentDay + 50000);
  const b       = makeBuilder();

  // Derive a stable job category for scene selection (jobCategory is not in
  // the packed buffer). Consistent per character across all days.
  const catRng     = makeRng(masterSeed ^ 0x5A5A5A5A, 0);
  const jobCat     = JOB_CATS[Math.floor(catRng() * JOB_CATS.length)];
  const workScene  = WORK_SCENES[jobCat];

  const hasYoungChildren = today.numChildren > 0 && age < 40;

  // ── FULL-DAY OVERRIDES ────────────────────────────────────────────────────

  if (forced.death) {
    // Character dies today — minimal morning, then idle.
    b.push('wake_up').push('bathroom_morning').push('eat_breakfast_alone');
    b.fill('idle_home', B.SLEEP_START);
    b.push('sleep', B.SLEEP_END - B.SLEEP_START);
    return b.build();
  }

  if (forced.moving) {
    b.push('wake_up').push('get_dressed').push('morning_coffee');
    b.fill('moving_boxes', B.EARLY_EVE_END);
    b.fill('idle_home', B.SLEEP_START);
    b.push('sleep', B.SLEEP_END - B.SLEEP_START);
    return b.build();
  }

  // ── MORNING (slots 0–11, 06:00–09:00) ────────────────────────────────────

  b.push('wake_up');

  if (stage === 'very_sick' || stage === 'sick') {
    b.push('take_medication');
    b.fill('rest_in_bed', B.MORNING_END);
  } else {
    b.push('bathroom_morning', rng() < 0.5 ? 1 : 2);
    b.push('get_dressed');

    const isYoungChild = stage === 'toddler' || stage === 'kindergarten' || stage === 'school' || stage === 'child';

    if (!isYoungChild) {
      if (rng() < 0.2)       b.push('morning_exercise', 2);
      else if (rng() < 0.5)  b.push('morning_coffee');
    }

    if (hasYoungChildren) {
      b.push('wake_children');
      if (stage === 'worker' || stage === 'school' || stage === 'kindergarten')
        b.push('pack_school_bag');
    }

    if (today.married || hasYoungChildren || isYoungChild) b.push('eat_breakfast_family');
    else { b.push('make_breakfast'); b.push('eat_breakfast_alone'); }

    // Transition to daytime location
    if (stage === 'worker') {
      b.push(commuteScene(traits, true, rng));
    } else if (stage === 'kindergarten') {
      b.push('drive_to_school');
    } else if (stage === 'school') {
      b.push(age < 12 ? 'drive_to_school' : 'walk_to_school');
    } else if (stage === 'college') {
      b.push(rng() < 0.5 ? 'drive_to_work' : 'walk_to_work'); // campus commute
    }

    if (forced.newChild) b.push('drive_to_hospital');

    b.fill('idle_home', B.MORNING_END);
  }

  // ── EARLY DAYTIME (slots 12–23, 09:00–12:00) ─────────────────────────────

  if (forced.illness || stage === 'very_sick' || stage === 'sick') {
    if (stage === 'very_sick') b.push('drive_to_hospital');
    b.fill(stage === 'very_sick' ? 'hospital_stay' : 'rest_in_bed', B.EARLY_DAY_END);

  } else if (forced.newChild) {
    b.fill('hospital_stay', B.EARLY_DAY_END);

  } else if (forced.married || forced.funeral) {
    // Morning prep at home before afternoon ceremony
    b.fill('idle_home', B.EARLY_DAY_END);

  } else {
    switch (stage) {
      case 'toddler':
        b.push('kindergarten_playground', 4);
        b.fill('idle_home', B.EARLY_DAY_END);
        break;

      case 'kindergarten':
        b.push('kindergarten_class', 8);
        b.fill('idle_home', B.EARLY_DAY_END);
        break;

      case 'school':
        b.push('school_class', 4);
        b.push('school_recess', 2);
        b.push('school_class', 4);
        b.fill('idle_home', B.EARLY_DAY_END);
        break;

      case 'college':
        b.push(rng() < 0.6 ? 'college_lecture' : 'college_study_library', 8);
        b.push('college_cafeteria', 2);
        b.fill('idle_home', B.EARLY_DAY_END);
        break;

      case 'worker':
        b.push(workScene, 8);
        b.push(rng() < 0.3 ? 'work_meeting' : 'work_email', 2);
        b.fill('idle_home', B.EARLY_DAY_END);
        break;

      case 'retired':
        b.push(rng() < 0.5 ? 'morning_news' : 'garden', 4);
        b.push(rng() < 0.5 ? 'home_chores' : 'read_book', 4);
        b.fill('idle_home', B.EARLY_DAY_END);
        break;

      case 'unemployed':
        b.push('job_search', 4);
        b.push(rng() < 0.4 ? 'home_chores' : 'watch_tv_day', 4);
        b.fill('idle_home', B.EARLY_DAY_END);
        break;

      default: // child, unknown
        b.push('hobby_at_home', 6);
        b.fill('idle_home', B.EARLY_DAY_END);
    }
  }

  // ── AFTERNOON (slots 24–43, 12:00–17:00) ─────────────────────────────────

  if (forced.illness || stage === 'very_sick' || stage === 'sick') {
    b.push('eat_lunch_home', 2);
    b.push('take_medication');
    b.fill(stage === 'very_sick' ? 'hospital_stay' : 'rest_in_bed', B.AFTERNOON_END);

  } else if (forced.newChild) {
    b.fill('hospital_stay', B.AFTERNOON_END);

  } else if (forced.accident) {
    b.push('emergency_room', 12);
    b.fill('idle_home', B.AFTERNOON_END);

  } else if (forced.married) {
    b.push('wedding_ceremony', 6);
    b.fill('idle_home', B.AFTERNOON_END);

  } else if (forced.funeral) {
    b.push('drive_to_funeral');
    b.push('funeral_ceremony', 6);
    b.fill('funeral_wake', B.AFTERNOON_END);

  } else {
    switch (stage) {
      case 'toddler':
        b.push('nap', 4);
        b.push('kindergarten_playground', 4);
        b.fill('idle_home', B.AFTERNOON_END);
        break;

      case 'kindergarten':
        b.push('kindergarten_lunch', 2);
        b.push('kindergarten_nap', 4);
        b.push('kindergarten_playground', 4);
        b.fill('idle_home', B.AFTERNOON_END);
        break;

      case 'school':
        b.push('school_lunch', 2);
        b.push('school_class', 4);
        b.push('school_class', 4);
        b.push('school_recess', 2);
        b.fill('idle_home', B.AFTERNOON_END);
        break;

      case 'college':
        b.push('work_lunch_break', 3);
        b.push(rng() < 0.5 ? 'college_lecture' : 'college_lab', 4);
        b.push('college_study_library', 4);
        b.fill('idle_home', B.AFTERNOON_END);
        break;

      case 'worker':
        b.push('work_lunch_break', 3);
        b.push(workScene, 8);
        b.push(rng() < 0.3 ? 'work_meeting' : 'work_phone_call', 2);
        b.push(commuteScene(traits, false, rng)); // commute home
        if (hasYoungChildren) b.push('pick_up_children');
        b.fill('idle_home', B.AFTERNOON_END);
        break;

      case 'retired':
        b.push('cook_lunch', 2);
        b.push('eat_lunch_home', 2);
        b.push('nap', 4);
        b.push(rng() < 0.5 ? 'garden' : 'read_book', 4);
        b.fill('idle_home', B.AFTERNOON_END);
        break;

      case 'unemployed':
        b.push('cook_lunch', 2);
        b.push('eat_lunch_home', 2);
        b.push(rng() < 0.5 ? 'job_search' : 'home_chores', 6);
        b.fill('idle_home', B.AFTERNOON_END);
        break;

      default:
        b.push('hobby_at_home', 6);
        b.fill('idle_home', B.AFTERNOON_END);
    }
  }

  // ── EARLY EVENING (slots 44–55, 17:00–20:00) ─────────────────────────────

  if (stage === 'very_sick') {
    b.fill('hospital_stay', B.EARLY_EVE_END);

  } else if (stage === 'sick') {
    b.push('eat_dinner_alone', 2);
    b.push('watch_tv_evening', 4);
    b.fill('idle_home', B.EARLY_EVE_END);

  } else if (forced.married) {
    b.push('wedding_reception', 8);
    b.fill('idle_home', B.EARLY_EVE_END);

  } else if (forced.funeral) {
    b.fill('funeral_wake', B.EARLY_EVE_END);

  } else if (stage === 'toddler' || stage === 'kindergarten') {
    b.push('go_to_park_with_parents', 4);
    b.push('eat_dinner_family', 3);
    b.push('evening_bath_children', 2);
    b.fill('idle_home', B.EARLY_EVE_END);

  } else if (stage === 'school' || stage === 'child') {
    b.push('eat_dinner_family', 3);
    b.push(rng() < 0.5 ? 'hobby_at_home' : 'watch_tv_evening', 3);
    b.fill('idle_home', B.EARLY_EVE_END);

  } else if (hasYoungChildren) {
    b.push('go_to_park_with_parents', 4);
    b.push('cook_dinner', 2);
    b.push('eat_dinner_family', 3);
    b.push('evening_bath_children', 2);
    b.fill('idle_home', B.EARLY_EVE_END);

  } else if (today.married) {
    b.push('cook_dinner', 3);
    b.push('eat_dinner_family', 3);
    b.push(rng() < 0.4 ? 'evening_walk' : 'romantic_evening', 3);
    b.push('wash_dishes');
    b.fill('idle_home', B.EARLY_EVE_END);

  } else if (today.friendCount > 3 && age >= 16 && age < 45 && rng() < 0.3) {
    b.push('go_to_bar', 8);
    b.fill('idle_home', B.EARLY_EVE_END);

  } else {
    b.push('cook_dinner', 3);
    b.push('eat_dinner_alone', 2);
    b.push('wash_dishes');
    b.push(rng() < 0.5 ? 'evening_walk' : 'watch_tv_evening', 3);
    b.fill('idle_home', B.EARLY_EVE_END);
  }

  // ── LATE EVENING (slots 56–63, 20:00–22:00) ──────────────────────────────

  if (stage === 'very_sick') {
    b.fill('hospital_stay', B.LATE_EVE_END);
  } else if (stage === 'toddler' || stage === 'kindergarten') {
    b.push('bedtime_story', 1);
    b.fill('sleep', B.SLEEP_END);
  } else if (stage === 'school' || stage === 'child') {
    b.push(rng() < 0.5 ? 'watch_tv_evening' : 'read_book', 2);
    b.fill('idle_home', B.LATE_EVE_END);
  } else {
    if (hasYoungChildren)              b.push('bedtime_story');
    if (today.married && !hasYoungChildren && rng() < 0.5) b.push('romantic_evening', 2);
    b.push(rng() < 0.5 ? 'watch_tv_evening' : 'read_evening', 3);
    b.fill('idle_home', B.LATE_EVE_END);
  }

  // ── SLEEP (slots 64–95, 22:00–06:00) ─────────────────────────────────────

  b.push(stage === 'sick' || stage === 'very_sick' ? 'sleep_fitfully' : 'sleep',
         B.SLEEP_END - B.SLEEP_START);

  return b.build();
}
