// schedule.js — Deterministic daily schedule generator.
// Same (masterSeed, currentDay, state, events) → identical 96-slot schedule on any platform.
//
// How a day is built:
//   1. context()    who is this today: age group, season, weather, holiday, job, family at home
//   2. planDay()    base blocks from waking to bedtime (work, school, meals, free time, vacation)
//   3. placeForced  events, birthdays and holidays claim their slots (EVENT_STAGING is the table)
//   4. carve        base blocks are cut around them; free time may turn into an outing
//   5. addTravel    a change of place costs a slot or more of the neighbouring block
//   6. tile         every fragment is filled exactly with scenes from its pool
//
// PRNG offsets (makeRng(masterSeed, offset); this module owns 50000–199999):
//    50000 + day        (…86500)   the day's own stream
//   130001                         commute and other habits, for life
//   130010 + category              workplace within a job category
//   131000 + calendar year         yearly vacation
//   132000 + job epoch (2 years)   night shifts
//   133000 + age / 3    (…133033)  rituals: the Tuesday thing, the weekend thing
//   134000                         how the life ends
//   135000 + week       (…140214)  weekly habits, hospital stays
//
// The weather is that of world.js, hour by hour: scenes with weatherSafe:false wait for a dry hour,
// scenes with `needs` for the weather that they are about (NEEDS).

import { makeRng } from './life.js';
import { ADVENTURES } from './adventures.js';
import { traitsOn, pullsOn, marksOn, inTheme, THEMES } from './stories.js';
import * as World from './world.js';
import { birthDoy, seasonOf, phaseOf, weatherAt } from './world.js';

// ─── SLOT LAYOUT ──────────────────────────────────────────────────────────────
// 96 slots × 15 min = 24 hours, anchored at 06:00.

export const SLOTS    = 96;
export const SLOT_MIN = 15;

// Convert slot index to "HH:MM" string (slot 0 = 06:00).
export function slotToTime(slot) {
  const total = 6 * 60 + slot * SLOT_MIN;
  const hh    = Math.floor(total / 60) % 24;
  const mm    = total % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// ─── SCENE CATALOG ────────────────────────────────────────────────────────────
// Durations are in slots. weatherSafe:false → never emitted in rain or snow.
// needs → only in an hour with that weather (NEEDS). filler:true → may exceed its duration limits. absent:true → the protagonist is not in shot.

const s = (label, location, defaultDuration, minDuration, maxDuration, pose, cast = [], extra) =>
  ({ label, location, defaultDuration, minDuration, maxDuration, pose, cast, ...extra });
const DRY = { weatherSafe: false };
const WARM = { ...DRY, needs: 'warm' }, HOT_DRY = { ...DRY, needs: 'hot' }, CLEAR = { ...DRY, needs: 'clear' };
const RAIN = { needs: 'rain' }, STORM = { needs: 'storm' }, SNOWING = { needs: 'snowing' }, SNOWY = { needs: 'snowy' }, COLD = { needs: 'cold' }, HOT = { needs: 'hot' }, FOG = { needs: 'fog' };

export const SCENES = {

  // ── Waking and washing ────────────────────────────────────────────────────
  wake_up:              s('Wake up',                'home/bedroom',       1, 1, 1, 'sit'),
  wake_up_together:     s('Wake up together',       'home/bedroom',       1, 1, 1, 'talk', ['spouse']),
  wake_up_child:        s('Time to get up',         'home/children_room', 1, 1, 1, 'sit', ['parent']),
  wake_up_dorm:         s('Alarm, snooze, alarm',   'dorm/room',          1, 1, 1, 'sit'),
  wake_up_care:         s('Morning round',          'care_home',          1, 1, 1, 'sit', ['extra:nurse']),
  bathroom_morning:     s('Morning bathroom',       'home/bathroom',      1, 1, 2, 'idle'),
  brush_teeth_child:    s('Brush your teeth',       'home/bathroom',      1, 1, 1, 'idle', ['parent']),
  get_dressed:          s('Get dressed',            'home/bedroom',       1, 1, 1, 'idle'),
  morning_coffee:       s('Morning coffee',         'home/kitchen',       1, 1, 1, 'idle'),
  morning_exercise:     s('Morning exercise',       'home/living_room',   2, 1, 4, 'exercise'),
  morning_news:         s('Morning news',           'home/living_room',   1, 1, 2, 'sit'),
  morning_jog:          s('Morning jog',            'neighborhood',       2, 1, 3, 'run', ['extra:jogger'], DRY),
  make_breakfast:       s('Make breakfast',         'home/kitchen',       1, 1, 2, 'cook'),
  eat_breakfast_alone:  s('Breakfast (alone)',      'home/kitchen',       1, 1, 2, 'sit_eat'),
  eat_breakfast_family: s('Breakfast with family',  'home/kitchen',       2, 1, 2, 'sit_eat', ['spouse', 'children']),
  breakfast_couple:     s('Breakfast for two',      'home/kitchen',       2, 1, 2, 'sit_eat', ['spouse']),
  breakfast_with_parents: s('Breakfast with the family', 'home/kitchen',  2, 1, 2, 'sit_eat', ['parents', 'sibling']),
  sunday_pancakes:      s('Weekend pancakes',       'home/kitchen',       3, 2, 4, 'cook', ['spouse', 'children']),
  wake_children:        s('Wake the children',      'home/children_room', 1, 1, 1, 'talk', ['children']),
  pack_school_bag:      s('Pack school bags',       'home/children_room', 1, 1, 1, 'carry', ['child']),
  pack_own_bag:         s('Where is the homework?', 'home/children_room', 1, 1, 1, 'carry'),
  pack_lunch:           s('Pack lunch',             'home/kitchen',       1, 1, 1, 'cook'),

  // ── Travel ────────────────────────────────────────────────────────────────
  drive_to_work:        s('Drive to work',          'car',     2, 1, 4, 'sit_drive'),
  commute_bus_to_work:  s('Bus to work',            'transit', 3, 1, 5, 'sit', ['extra:office_worker', 'extra:driver']),
  walk_to_work:         s('Walk to work',           'street',  2, 1, 4, 'walk'),
  drive_to_school:      s('Ride to school',         'car',     1, 1, 2, 'sit', ['parent']),
  walk_to_school:       s('Walk to school',         'street',  2, 1, 4, 'walk', ['extra:teen']),
  walk_to_school_parent: s('Hand in hand to school', 'street', 1, 1, 3, 'walk', ['parent']),
  school_bus:           s('School bus',             'transit', 1, 1, 3, 'sit', ['extra:child', 'extra:driver']),
  drive_home:           s('Drive home',             'car',     2, 1, 4, 'sit_drive'),
  commute_bus_home:     s('Bus home',               'transit', 3, 1, 5, 'sit', ['extra:office_worker', 'extra:driver']),
  walk_home:            s('Walk home',              'street',  2, 1, 4, 'walk'),
  drive_to_hospital:    s('Drive to hospital',      'car',     1, 1, 2, 'sit'),
  drive_to_funeral:     s('Drive to funeral',       'car',     1, 1, 2, 'sit'),
  drop_off_children:    s('School run',             'car',     1, 1, 2, 'sit_drive', ['children']),
  pick_up_children:     s('Pick up children',       'car',     1, 1, 2, 'sit_drive', ['children']),
  drive_across_town:    s('Drive across town',      'car',     1, 1, 3, 'sit_drive'),
  ride_with_parents:    s('Back seat',              'car',     1, 1, 3, 'sit', ['parents']),
  bus_across_town:      s('Window seat',            'transit', 1, 1, 3, 'sit', ['extra:elder', 'extra:student']),
  walk_across_town:     s('On foot',                'street',  1, 1, 3, 'walk'),
  taxi_ride:            s('Taxi',                   'car',     1, 1, 3, 'sit', ['extra:driver']),
  walk_to_campus:       s('Walk to campus',         'street',  1, 1, 2, 'walk', ['extra:student']),
  stop_for_gas:         s('Stop for gas',           'gas_station', 1, 1, 1, 'idle', ['extra:shopkeeper']),

  // ── Work: office and professions ──────────────────────────────────────────
  work_desk:            s('Work at desk',           'office',            8, 3, 14, 'sit_work', ['coworker']),
  work_meeting:         s('Work meeting',           'office/conference', 4, 2, 6, 'talk', ['coworker', 'extra:office_worker', 'extra:executive']),
  work_phone_call:      s('Work call',              'office',            2, 1, 3, 'phone'),
  work_email:           s('Catch up on emails',     'office',            2, 1, 4, 'sit_work'),
  work_presentation:    s('Slide 14 of 60',         'office/conference', 3, 2, 5, 'talk', ['coworker', 'extra:executive', 'extra:office_worker']),
  work_manage_team:     s('One-on-ones',            'office/conference', 3, 2, 6, 'talk', ['coworker']),
  work_bank_counter:    s('Behind the counter',     'bank',              6, 3, 12, 'sit_work', ['extra:adult', 'coworker']),
  work_bank_vault:      s('Counting the drawer',    'bank',              2, 1, 4, 'sit_work'),
  work_court_case:      s('In court',               'courthouse',        6, 3, 10, 'talk', ['extra:judge', 'extra:adult', 'coworker']),
  work_legal_papers:    s('Case files',             'office',            6, 3, 10, 'sit_work', ['coworker']),
  work_clinic:          s('Seeing patients',        'doctor_office',     6, 3, 12, 'talk', ['extra:adult', 'extra:nurse']),
  work_ward_round:      s('Ward round',             'hospital/room',     4, 2, 8, 'talk', ['extra:elder', 'extra:nurse']),
  work_nurse_station:   s('Nurses\' station',       'hospital',          5, 2, 10, 'walk', ['coworker', 'extra:doctor']),
  work_teach_class:     s('Teaching',               'school/classroom',  6, 3, 10, 'talk', ['extra:child', 'extra:child', 'extra:child']),
  work_grade_papers:    s('Grading papers',         'school/classroom',  3, 1, 6, 'sit_work'),
  work_lab_bench:       s('At the bench',           'university/lab',    6, 3, 12, 'sit_work', ['coworker', 'extra:scientist']),
  work_give_lecture:    s('Giving a lecture',       'university/hall',   4, 2, 6, 'talk', ['extra:student', 'extra:student', 'extra:student']),
  work_news_desk:       s('Newsroom shift',         'newsroom',          6, 3, 12, 'sit_work', ['coworker', 'extra:office_worker']),
  work_news_deadline:   s('Deadline',               'newsroom',          3, 2, 5, 'phone', ['coworker']),
  work_library_desk:    s('Shelving returns',       'bookshop',          5, 2, 10, 'carry', ['extra:student', 'extra:elder']),
  // ── Work: service ─────────────────────────────────────────────────────────
  work_customer_service: s('Customer service shift', 'store',            8, 3, 14, 'talk', ['extra:adult', 'coworker']),
  work_stock_shelves:   s('Stocking shelves',       'store',             4, 2, 8, 'carry', ['coworker']),
  work_checkout:        s('On the till',            'supermarket',       6, 3, 12, 'talk', ['extra:adult', 'extra:elder']),
  work_barista:         s('Pulling espresso',       'cafe',              6, 3, 12, 'cook', ['extra:adult', 'coworker']),
  work_wait_tables:     s('Waiting tables',         'restaurant',        6, 3, 10, 'carry', ['extra:adult', 'extra:adult', 'coworker']),
  work_kitchen_prep:    s('Prep',                   'restaurant_kitchen', 5, 2, 10, 'cook', ['coworker', 'extra:chef']),
  work_kitchen_rush:    s('The rush',               'restaurant_kitchen', 6, 3, 10, 'cook', ['extra:chef', 'extra:waiter', 'coworker']),
  work_cut_hair:        s('Cut and blow-dry',       'salon',             6, 2, 12, 'talk', ['extra:adult', 'coworker']),
  work_sweep_salon:     s('Sweeping up',            'salon',             1, 1, 2, 'clean', ['coworker']),
  work_drive_route:     s('Driving the route',      'transit',           8, 3, 14, 'sit_drive', ['extra:adult', 'extra:elder']),
  work_hotel_desk:      s('Turning down the rooms', 'hotel',             6, 3, 14, 'clean'),
  // ── Work: trade ───────────────────────────────────────────────────────────
  work_physical_labor:  s('Physical work',          'job_site',          8, 3, 14, 'hammer', ['coworker', 'extra:builder']),
  work_site_plans:      s('Reading the plans',      'job_site',          2, 1, 4, 'think', ['extra:builder', 'coworker']),
  work_carry_beams:     s('Hauling timber',         'job_site',          4, 2, 8, 'carry', ['extra:builder', 'coworker']),
  work_repair_engine:   s('Under the hood',         'workshop',          6, 3, 12, 'hammer', ['coworker', 'extra:mechanic']),
  work_carpentry:       s('Building a chair',       'workshop',          6, 3, 12, 'hammer', ['coworker']),
  work_sort_tools:      s('Every tool in place',    'workshop',          2, 1, 4, 'clean'),
  work_sort_engine_tools: s('Sockets, by size',       'workshop',          2, 1, 4, 'clean'),
  work_paint_walls:     s('Second coat',            'friend_home',       6, 3, 12, 'paint', ['coworker']),
  work_crane_load:      s('Left a bit. Stop',       'job_site',          5, 2, 10, 'wave', ['extra:builder', 'coworker']),
  work_watch_parts:     s('The smallest screw',     'workshop',          5, 2, 10, 'think'),
  work_farm_field:      s('In the field',           'farm',              6, 3, 12, 'carry', ['extra:farmer', 'coworker'], DRY),
  work_farm_animals:    s('Feeding the animals',    'farm',              4, 2, 8, 'carry', ['extra:farmer']),
  work_farm_fence:      s('Mending the barn',       'farm',              5, 2, 10, 'hammer', ['extra:farmer', 'coworker']),
  work_assembly_line:   s('On the line',            'factory',           8, 3, 14, 'carry', ['coworker', 'extra:mechanic']),
  work_machine_check:   s('Checking the machines',  'factory',           3, 1, 6, 'think', ['coworker']),
  work_plant_nursery:   s('Potting seedlings',      'garden_center',     6, 2, 12, 'carry', ['coworker', 'extra:elder']),
  // ── Work: creative ────────────────────────────────────────────────────────
  work_creative_studio: s('Studio work',            'studio',            8, 3, 14, 'paint', ['extra:artist']),
  work_sketch_ideas:    s('Sketching ideas',        'studio',            3, 1, 6, 'think'),
  work_record_track:    s('Recording session',      'music_room',        6, 3, 10, 'piano', ['extra:musician', 'coworker']),
  work_rehearsal:       s('Sound check',            'concert',           4, 2, 8, 'guitar', ['extra:musician', 'extra:dj']),
  work_flower_wreath:   s('Mind the thorns', 'garden_center',    5, 2, 10, 'garden', ['extra:adult', 'coworker']),
  work_fashion_pins:    s('Pins, everywhere',       'studio',            5, 2, 10, 'think', ['extra:adult', 'coworker']),
  work_play_test:       s('Finding the bug on purpose', 'office',        5, 2, 10, 'sit_play', ['coworker']),
  work_stage_rehearsal: s('Rehearsal',              'venue',             6, 3, 10, 'talk', ['coworker', 'extra:director_man']),
  work_write_cafe:      s('Writing at the cafe',    'cafe',              5, 2, 10, 'sit_work', ['extra:barista']),
  work_write_draft:     s('Third draft',            'studio',            6, 3, 12, 'sit_work'),
  work_photo_shoot:     s('Photo shoot',            'studio',            5, 2, 10, 'idle', ['extra:artist', 'extra:adult']),
  // ── Work: shared ──────────────────────────────────────────────────────────
  work_break:           s('Five minutes',           'cafeteria',         1, 1, 2, 'phone', ['coworker']),
  work_lunch_break:     s('Lunch break',            'cafeteria',         3, 1, 4, 'sit_eat', ['coworker', 'extra:office_worker']),
  work_lunch_bench:     s('Lunch on a bench',       'park',              3, 1, 4, 'sit_eat', [], DRY),
  work_lunch_cafe:      s('Lunch with a coworker',  'cafe',              3, 1, 4, 'sit_eat', ['coworker', 'extra:barista']),
  after_work_drinks:    s('Drinks after work',      'bar',               5, 3, 8, 'cheer', ['coworker', 'extra:office_worker']),
  work_overtime:        s('Last one in the office', 'office',            5, 3, 8, 'sit_work'),
  after_school_job:     s('After-school shift',     'store',             8, 3, 12, 'carry', ['extra:shopkeeper']),

  // ── Kindergarten and school ───────────────────────────────────────────────
  kindergarten_class:   s('Kindergarten class',     'school/classroom',  5, 2, 8, 'sit', ['extra:teacher', 'extra:child', 'extra:child']),
  kindergarten_circle:  s('Circle time',            'school/classroom',  2, 1, 4, 'sit', ['extra:teacher', 'extra:child', 'extra:child', 'extra:child']),
  kindergarten_crafts:  s('Glue and glitter',       'school/classroom',  3, 1, 5, 'paint', ['extra:teacher', 'extra:child']),
  kindergarten_nap:     s('Nap time',               'school/nap_room',   4, 2, 6, 'sleep', ['extra:child', 'extra:child']),
  kindergarten_lunch:   s('Kindergarten lunch',     'school/cafeteria',  2, 1, 3, 'sit_eat', ['extra:child', 'extra:child']),
  kindergarten_playground: s('Playground',          'school/playground', 3, 1, 6, 'run', ['extra:child', 'extra:child', 'extra:teacher'], DRY),
  school_class:         s('Class',                  'school/classroom',  4, 2, 6, 'sit_work', ['extra:teacher', 'extra:child', 'extra:child']),
  school_blackboard:    s('Called to the board',    'school/classroom',  1, 1, 2, 'think', ['extra:teacher', 'extra:child']),
  school_recess:        s('Recess',                 'school/playground', 2, 1, 3, 'run', ['extra:child', 'extra:child'], DRY),
  school_recess_indoor: s('Indoor recess',          'school/gym',        2, 1, 3, 'run', ['extra:child', 'extra:child']),
  school_lunch:         s('School lunch',           'school/cafeteria',  2, 1, 3, 'sit_eat', ['extra:child', 'extra:child']),
  school_gym_class:     s('Gym class',              'school/gym',        4, 2, 5, 'exercise', ['extra:coach', 'extra:child', 'extra:child']),
  school_art_class:     s('Art class',              'school/classroom',  3, 2, 5, 'paint', ['extra:teacher', 'extra:child']),
  school_choir:         s('Choir practice',         'school/stage',      3, 2, 4, 'talk', ['extra:teacher', 'extra:child', 'extra:child']),
  high_school_class:    s('Double period',          'school/classroom',  4, 2, 6, 'sit_work', ['extra:teacher', 'extra:teen', 'extra:teen']),
  high_school_test:     s('Pop quiz',               'school/classroom',  2, 1, 4, 'think', ['extra:teacher', 'extra:teen']),
  high_school_gym:      s('Laps',                   'school/gym',        3, 2, 5, 'run', ['extra:coach', 'extra:teen', 'extra:teen']),
  high_school_break:    s('Leaning on lockers',     'school/playground', 2, 1, 3, 'talk', ['extra:teen', 'extra:teen']),
  high_school_lunch:    s('The right table',        'school/cafeteria',  2, 1, 3, 'sit_eat', ['extra:teen', 'extra:teen']),
  drama_club:           s('Drama club',             'school/stage',      5, 3, 7, 'talk', ['extra:teen', 'extra:teacher']),
  team_practice:        s('Team practice',          'school/gym',        6, 3, 8, 'exercise', ['extra:coach', 'extra:teen', 'extra:teen']),
  detention:            s('Detention',              'school/classroom',  3, 2, 4, 'sit', ['extra:teacher']),
  homework:             s('Homework',               'home/children_room', 3, 1, 5, 'sit_work'),
  homework_help:        s('Homework, with help',    'home/kitchen',      2, 1, 4, 'sit_work', ['parent']),
  exam_cramming:        s('Cramming',               'home/desk',         4, 2, 8, 'sit_work'),

  // ── College ───────────────────────────────────────────────────────────────
  college_lecture:      s('Lecture',                'university/hall',    4, 2, 6, 'sit_work', ['extra:teacher', 'extra:student', 'extra:student']),
  college_study_library: s('Study in library',      'university/library', 5, 2, 12, 'sit_read', ['extra:student', 'extra:librarian']),
  college_lab:          s('Lab work',               'university/lab',     4, 2, 6, 'sit_work', ['extra:scientist', 'extra:student']),
  college_cafeteria:    s('Campus cafeteria',       'university/cafeteria', 2, 1, 3, 'sit_eat', ['extra:student', 'extra:student']),
  college_between:      s('Between lectures',       'university/hall',    1, 1, 2, 'phone', ['extra:student']),
  college_seminar:      s('Seminar argument',       'university/library', 3, 2, 5, 'talk', ['extra:student', 'extra:teacher']),
  college_dorm_study:   s('Study in dorm',          'dorm/room',          4, 2, 8, 'sit_work'),
  dorm_shared_music:    s('Someone has a guitar',   'dorm/room',          3, 1, 5, 'guitar', ['extra:student']),
  dorm_talk_all_night:  s('Talking until late',     'dorm/room',          3, 1, 6, 'talk', ['extra:student']),
  dorm_noodles:         s('Instant noodles',        'dorm/room',          1, 1, 2, 'sit_eat'),
  dorm_party:           s('Dorm party',             'dorm/room',          6, 3, 8, 'dance', ['extra:student', 'extra:student', 'extra:student']),
  dorm_scroll:          s('On the bunk, scrolling', 'dorm/room',          1, 1, 3, 'phone'),
  dorm_game:            s('Best of five',           'dorm/room',          3, 1, 5, 'sit', ['extra:gamer']),
  dorm_laundry:         s('Out of clean socks',     'dorm/room',          2, 1, 3, 'clean'),

  // ── Baby and small child ──────────────────────────────────────────────────
  baby_feeding:         s('Feeding time',           'home/nursery',      1, 1, 2, 'lie', ['parent']),
  baby_diaper:          s('Fresh diaper',           'home/nursery',      1, 1, 1, 'lie', ['parent']),
  baby_tummy_time:      s('Tummy time',             'home/nursery',      2, 1, 3, 'crawl', ['parent']),
  baby_mobile:          s('Watching the mobile',    'home/nursery',      2, 1, 3, 'lie'),
  baby_nap:             s('Baby nap',               'home/nursery',      5, 2, 8, 'sleep'),
  baby_crawl:           s('Across the carpet',      'home/living_room',  2, 1, 4, 'crawl', ['parents']),
  baby_cry:             s('Nobody knows why',       'home/nursery',      1, 1, 2, 'cry', ['parent']),
  baby_lullaby:         s('Lullaby',                'home/nursery',      1, 1, 2, 'lie', ['parent']),
  baby_bath:            s('Baby bath',              'home/bathroom',     2, 1, 2, 'sit', ['parent']),
  baby_grandparents:    s('Passed around',          'home/living_room',  3, 2, 5, 'sit', ['grandparent', 'parents']),
  baby_stroller:        s('Stroller in the park',   'park',              4, 2, 6, 'sit', ['parent'], DRY),
  baby_checkup:         s('Baby checkup',           'doctor_office',     2, 1, 3, 'cry', ['extra:doctor', 'parent']),
  toddler_blocks:       s('Tower, crash, again',    'home/living_room',  3, 1, 5, 'sit', ['parent']),
  toddler_kitchen_floor: s('Pots and spoons',       'home/kitchen',      2, 1, 4, 'sit', ['parent']),
  toddler_highchair:    s('Mostly on the floor',    'home/kitchen',      2, 1, 3, 'sit_eat', ['parent']),
  toddler_chase:        s('Running from pajamas',   'home/living_room',  1, 1, 2, 'run', ['parent']),
  toddler_nap:          s('Afternoon nap',          'home/children_room', 6, 2, 8, 'sleep'),
  toddler_puddles:      s('Puddle inspection',      'neighborhood',      2, 1, 3, 'walk', ['parent']),
  cartoons:             s('Cartoons',               'home/living_room',  2, 1, 4, 'sit', ['sibling']),
  child_bath:           s('Bath time',              'home/bathroom',     2, 1, 3, 'sit', ['parent']),
  story_from_parent:    s('One more story',         'home/children_room', 1, 1, 2, 'lie', ['parent']),
  bad_dream:            s('Something under the bed', 'home/children_room', 1, 1, 2, 'cry', ['parent']),
  night_feeding_self:   s('Three in the morning',   'home/nursery',      1, 1, 2, 'cry', ['parent']),

  // ── Childhood free time ───────────────────────────────────────────────────
  play_toys:            s('Toys everywhere',        'home/children_room', 3, 1, 6, 'sit'),
  play_with_sibling:    s('Whose turn is it',       'home/children_room', 3, 1, 5, 'talk', ['sibling']),
  build_fort:           s('Pillow fort',            'home/living_room',  3, 2, 6, 'crawl', ['sibling']),
  draw_pictures:        s('Drawing the family',     'home/kitchen',      2, 1, 4, 'paint'),
  play_in_yard:         s('Backyard expedition',    'home/yard',         3, 1, 6, 'run', [], DRY),
  explore_attic:        s('Attic treasure',         'home/attic',        2, 1, 4, 'crawl'),
  ride_bikes:           s('Bikes until dark',       'neighborhood',      4, 2, 6, 'cycle', ['friend'], DRY),
  help_cook:            s('Helping, sort of',       'home/kitchen',      2, 1, 3, 'cook', ['parent']),
  go_to_park_with_parents: s('Park with parents',   'park',              4, 2, 6, 'push_swing', ['parents'], DRY),
  playdate:             s('Playdate',               'friend_home',       5, 3, 8, 'run', ['friend']),
  swim_lesson:          s('Swimming lesson',        'swimming_pool',     3, 2, 5, 'swim', ['extra:coach', 'extra:child']),
  zoo_family:           s('Day at the zoo',         'zoo',               8, 4, 12, 'wave', ['parents', 'sibling']),
  shopping_with_parent: s('In the shopping cart',   'supermarket',       3, 2, 4, 'sit', ['parent']),
  grandparents_visit:   s('At the grandparents\'',  'friend_home',       6, 3, 10, 'sit_eat', ['grandparent']),
  build_snowman:        s('Snowman',                'home/yard',         3, 2, 5, 'carry', ['sibling', 'parent'], SNOWY),
  sledding:             s('Sledding',               'park',              4, 2, 6, 'cheer', ['extra:child', 'parent'], SNOWY),
  amusement_family:     s('One more ride',          'amusement_park',    8, 4, 12, 'cheer', ['parents', 'extra:clown']),
  dinner_with_parents:  s('Family dinner',          'home/dining_room',  3, 1, 4, 'sit_eat', ['parents', 'sibling']),
  cafeteria_tray_dinner: s('Microwave dinner',      'home/living_room',  2, 1, 3, 'sit_eat', ['sibling']),

  // ── Teen ──────────────────────────────────────────────────────────────────
  teen_room_music:      s('Door closed, music on',  'home/children_room', 3, 1, 6, 'lie'),
  teen_phone:           s('Texting under the desk', 'home/children_room', 2, 1, 4, 'phone'),
  teen_argument:        s('You never listen',       'home/kitchen',      1, 1, 2, 'talk', ['parent']),
  teen_mirror:          s('Practicing in the mirror', 'home/bathroom',   1, 1, 2, 'think'),
  hang_at_arcade:       s('Arcade',                 'arcade',            5, 2, 8, 'cheer', ['friends', 'extra:gamer']),
  hang_at_mall:         s('Not buying anything',    'store',             4, 2, 6, 'walk', ['friends']),
  garage_band:          s('Garage band',            'home/garage',       4, 2, 8, 'guitar', ['friends']),
  skate_street:         s('Skating the curb',       'street',            4, 2, 6, 'run', ['friend'], DRY),
  sneak_rooftop:        s('Up on the roof',         'rooftop',           3, 2, 6, 'sit', ['friend'], DRY),

  // ── Home, daytime ─────────────────────────────────────────────────────────
  home_chores:          s('Household chores',       'home/living_room',  3, 1, 6, 'clean'),
  laundry:              s('Folding laundry',        'home/bedroom',      2, 1, 3, 'clean'),
  clean_bathroom:       s('Scrubbing the tub',      'home/bathroom',     1, 1, 3, 'clean'),
  fix_something:        s('Fixing the shelf',       'home/garage',       3, 1, 5, 'hammer'),
  sort_attic:           s('Boxes in the attic',     'home/attic',        3, 2, 6, 'carry'),
  wash_car:             s('Washing the car',        'home/garage',       2, 1, 4, 'clean'),
  pay_bills:            s('Paying bills',           'home/desk',         2, 1, 3, 'sit_work'),
  watch_tv_day:         s('Daytime TV',             'home/living_room',  4, 2, 6, 'sit'),
  read_book:            s('Read a book',            'home/living_room',  3, 1, 6, 'sit_read'),
  nap:                  s('Nap',                    'home/bedroom',      4, 2, 6, 'sleep'),
  garden:               s('Gardening',              'home/yard',         4, 2, 8, 'carry', [], DRY),
  mow_lawn:             s('Mowing the lawn',        'home/yard',         2, 1, 4, 'walk', [], DRY),
  rake_leaves:          s('Raking leaves',          'home/yard',         2, 1, 4, 'clean', [], DRY),
  shovel_snow:          s('Shoveling snow',         'home/yard',         2, 1, 3, 'carry', [], SNOWY),
  barbecue:             s('Barbecue',               'home/yard',         5, 3, 8, 'cook', ['friends', 'spouse', 'children'], DRY),
  porch_sit:            s('Sitting outside',        'home/yard',         2, 1, 4, 'sit', [], DRY),
  cook_lunch:           s('Cook lunch',             'home/kitchen',      2, 1, 3, 'cook'),
  eat_lunch_home:       s('Lunch at home',          'home/kitchen',      2, 1, 3, 'sit_eat'),
  bake_bread:           s('Baking',                 'home/kitchen',      4, 2, 6, 'cook'),
  tea_break:            s('Kettle on',              'home/kitchen',      1, 1, 2, 'think'),
  job_search:           s('Job search',             'home/desk',         4, 2, 8, 'sit_work'),
  write_letters:        s('Writing letters',        'home/desk',         2, 1, 4, 'sit_work'),
  work_from_home:       s('Working from home',      'home/desk',         8, 3, 12, 'sit_work'),
  phone_scroll:         s('Phone',                  'home/living_room',  1, 1, 3, 'phone'),
  watch_rain:           s('Watching the rain',      'home/living_room',  1, 1, 3, 'think', [], RAIN),
  look_at_photos:       s('Old photographs',        'home/living_room',  2, 1, 4, 'think'),
  play_with_pet:        s('Playing with the pet',   'home/living_room',  1, 1, 3, 'sit', ['pet']),
  walk_dog:             s('Walk the dog',           'neighborhood',      2, 1, 4, 'walk', ['pet']),
  water_plants:         s('Watering the plants',    'home/living_room',  1, 1, 1, 'idle'),
  play_with_children:   s('On the floor with the kids', 'home/children_room', 3, 1, 6, 'sit', ['children']),
  help_with_homework:   s('Helping with homework',  'home/kitchen',      2, 1, 4, 'sit_work', ['child']),
  parent_feed_baby:     s('Feeding the baby',       'home/nursery',      1, 1, 2, 'sit', ['child']),
  parent_rock_baby:     s('Rocking the baby',       'home/nursery',      2, 1, 3, 'hug', ['child']),
  grandchild_play:      s('Grandchild on the carpet', 'home/living_room', 4, 2, 8, 'sit', ['grandchild']),
  children_visit:       s('The children visit',     'home/dining_room',  6, 3, 8, 'sit_eat', ['children', 'spouse']),
  idle_home:            s('At home',                'home',              1, 1, 4, 'idle', [], { filler: true }),

  // ── Hobbies ───────────────────────────────────────────────────────────────
  hobby_at_home:        s('Hobby time',             'home/desk',         3, 1, 6, 'think'),
  hobby_painting:       s('Painting at home',       'home/attic',        5, 2, 8, 'paint'),
  hobby_guitar:         s('Same three chords',      'home/bedroom',      3, 1, 6, 'guitar'),
  hobby_chess:          s('Chess in the park',      'park',              4, 2, 8, 'think', ['extra:elder'], DRY),
  hobby_chess_club:     s('Chess club',             'community_hall',    5, 3, 8, 'think', ['extra:elder', 'extra:student']),
  hobby_fishing:        s('Fishing',                'lake',              8, 4, 16, 'sit', ['friend'], DRY),
  hobby_photography:    s('Waiting for the light',  'forest',            5, 2, 8, 'idle', [], DRY),
  hobby_cooking:        s('An ambitious recipe',    'home/kitchen',      4, 2, 7, 'cook'),
  hobby_woodwork:       s('Sawdust',                'home/garage',       5, 2, 8, 'hammer'),
  hobby_gaming:         s('One more level',         'home/desk',         4, 1, 8, 'sit_work'),
  hobby_dancing:        s('Dance class',            'community_hall',    4, 3, 7, 'dance', ['extra:adult', 'extra:adult']),
  hobby_running:        s('Long run',               'park',              3, 2, 6, 'run', ['extra:jogger'], DRY),

  // ── Evening at home ───────────────────────────────────────────────────────
  cook_dinner:          s('Cook dinner',            'home/kitchen',      3, 1, 4, 'cook'),
  cook_together:        s('Cooking together',       'home/kitchen',      3, 1, 4, 'cook', ['spouse']),
  order_pizza:          s('Pizza on the couch',     'home/living_room',  2, 1, 3, 'sit_eat'),
  eat_dinner_alone:     s('Dinner (alone)',         'home/kitchen',      2, 1, 3, 'sit_eat'),
  eat_dinner_family:    s('Dinner with family',     'home/dining_room',  3, 1, 4, 'sit_eat', ['spouse', 'children']),
  dinner_couple:        s('Dinner for two',         'home/dining_room',  3, 1, 4, 'sit_eat', ['spouse']),
  wash_dishes:          s('Wash dishes',            'home/kitchen',      1, 1, 2, 'clean'),
  evening_walk:         s('Evening walk',           'neighborhood',      2, 1, 4, 'walk', [], DRY),
  evening_walk_couple:  s('Around the block together', 'neighborhood',   2, 1, 4, 'walk', ['spouse'], DRY),
  watch_tv_evening:     s('Watch TV',               'home/living_room',  4, 1, 6, 'sit'),
  watch_tv_together:    s('Same couch, same show',  'home/living_room',  4, 1, 6, 'sit', ['spouse']),
  family_game_night:    s('Board game night',       'home/dining_room',  4, 2, 6, 'cheer', ['spouse', 'children']),
  family_movie_night:   s('Movie night',            'home/living_room',  6, 4, 8, 'sit', ['parents', 'sibling']),
  read_evening:         s('Read before bed',        'home/bedroom',      2, 1, 4, 'sit_read'),
  evening_bath:         s('Long bath',              'home/bathroom',     2, 1, 3, 'sit'),
  evening_bath_children: s("Children's bath time",  'home/bathroom',     2, 1, 3, 'clean', ['children']),
  bedtime_story:        s('Bedtime story',          'home/children_room', 1, 1, 2, 'sit_read', ['child']),
  romantic_evening:     s('Evening together',       'home/living_room',  2, 1, 4, 'hug', ['spouse']),
  couple_quarrel:       s('A quiet argument',       'home/kitchen',      1, 1, 3, 'talk', ['spouse']),
  call_family:          s('Call family',            'home/living_room',  1, 1, 3, 'phone'),
  stare_at_ceiling:     s('Staring at the ceiling', 'home/bedroom',      2, 1, 5, 'lie'),
  sit_in_dark:          s('Lights off',             'home/living_room',  2, 1, 4, 'think'),
  drink_alone:          s('One more glass',         'home/kitchen',      3, 1, 6, 'think'),
  stargazing:           s('Looking up',             'home/yard',         1, 1, 3, 'think', [], CLEAR),

  // ── Out and about ─────────────────────────────────────────────────────────
  go_to_bar:            s('Bar with friends',       'bar',               6, 3, 8, 'cheer', ['friends']),
  bar_alone:            s('End of the bar',         'bar',               4, 2, 8, 'sit', ['extra:adult']),
  go_to_park:           s('Walk in the park',       'park',              4, 2, 6, 'walk', [], DRY),
  park_with_children:   s('Pushing the swing',      'park',              4, 2, 6, 'push_swing', ['children'], DRY),
  picnic:               s('Picnic',                 'park',              5, 3, 8, 'sit_eat', ['spouse', 'friends'], DRY),
  feed_ducks:           s('Feeding the ducks',      'lake',              3, 2, 5, 'idle', ['extra:child'], DRY),
  visit_friend:         s('Visit a friend',         'friend_home',       5, 2, 8, 'talk', ['friend']),
  dinner_party:         s('Dinner at a friend\'s',  'friend_home',       6, 4, 9, 'sit_eat', ['friends', 'spouse']),
  coffee_with_friend:   s('Coffee with a friend',   'cafe',              3, 2, 5, 'talk', ['friend', 'extra:barista']),
  cafe_alone:           s('Corner table',           'cafe',              3, 2, 5, 'sit_read', ['extra:barista']),
  restaurant_date:      s('Table for two',          'restaurant',        5, 3, 7, 'sit_eat', ['spouse', 'extra:waiter']),
  dating_dinner:        s('Date night',             'restaurant',        5, 3, 7, 'sit_eat', ['partner', 'extra:waiter']),
  blind_date:           s('Blind date',             'restaurant',        4, 2, 6, 'sit_eat', ['extra:adult', 'extra:waiter']),
  restaurant_family:    s('Eating out',             'restaurant',        5, 3, 7, 'sit_eat', ['children', 'spouse', 'extra:waiter']),
  cinema_friends:       s('Front row seats',        'cinema',            7, 5, 9, 'sit', ['friends']),
  cinema_date:          s('Popcorn and hands',      'cinema',            7, 5, 9, 'sit', ['partner']),
  cinema_alone:         s('Matinee',                'cinema',            7, 5, 9, 'sit', ['extra:adult']),
  gym_session:          s('Gym',                    'gym',               4, 2, 7, 'exercise', ['extra:athlete']),
  swim_laps:            s('Swimming laps',          'swimming_pool',     4, 2, 6, 'swim', ['extra:lifeguard']),
  museum_wander:        s('Museum afternoon',       'museum',            6, 3, 9, 'think', ['extra:tourist']),
  concert_night:        s('Live music',             'concert',           7, 4, 10, 'dance', ['friends', 'extra:musician']),
  casino_night:         s('Feeling lucky',          'casino',            6, 3, 10, 'sit', ['extra:adult', 'extra:waiter']),
  arcade_with_children: s('Tickets for prizes',     'arcade',            4, 2, 6, 'cheer', ['children']),
  grocery_shopping:     s('Groceries',              'supermarket',       3, 1, 5, 'walk', ['extra:shopkeeper']),
  clothes_shopping:     s('Trying things on',       'store',             4, 2, 6, 'think', ['extra:shopkeeper']),
  browse_books:         s('Between the shelves',    'bookshop',          3, 2, 6, 'sit_read', ['extra:librarian']),
  stadium_game:         s('At the game',            'stadium',           8, 5, 12, 'cheer', ['friends', 'extra:athlete']),
  amusement_with_children: s('Rollercoaster line',  'amusement_park',    8, 4, 12, 'cheer', ['children']),
  zoo_with_children:    s('Zoo with the kids',      'zoo',               7, 4, 10, 'talk', ['children']),
  rooftop_drinks:       s('Rooftop evening',        'rooftop',           5, 3, 8, 'talk', ['friends'], DRY),
  community_evening:    s('Community evening',      'community_hall',    4, 2, 7, 'talk', ['extra:elder', 'extra:adult']),
  support_group:        s('Folding chairs in a circle', 'community_hall', 4, 3, 6, 'sit', ['extra:adult', 'extra:adult']),
  chapel_service:       s('Sunday service',         'chapel',            4, 3, 6, 'sit', ['extra:priest', 'extra:elder']),
  beach_day:            s('Beach day',              'beach',             8, 4, 14, 'lie', ['extra:beachgoer'], DRY),
  forest_hike:          s('Forest hike',            'forest',            7, 4, 12, 'walk', ['extra:hiker'], DRY),
  mountain_hike:        s('Up the mountain',        'mountain',          10, 6, 16, 'walk', ['extra:hiker'], DRY),
  lake_swim:            s('Off the jetty',          'lake',              5, 3, 8, 'swim', ['friend'], DRY),
  festival_stroll:      s('Street festival',        'festival',          5, 3, 8, 'walk', ['extra:clown', 'extra:musician'], DRY),
  garden_center_trip:   s('Choosing a fern',        'garden_center',     3, 2, 5, 'think', ['extra:shopkeeper']),
  haircut:              s('Haircut',                'salon',             2, 1, 4, 'sit', ['extra:adult']),
  bank_errand:          s('Bank errand',            'bank',              2, 1, 3, 'talk', ['extra:office_worker']),
  doctor_checkup:       s('Checkup',                'doctor_office',     2, 1, 4, 'sit', ['extra:doctor']),
  therapy_session:      s('Therapy',                'therapy_office',    3, 2, 4, 'talk', ['extra:doctor']),
  visit_grave:          s('Fresh flowers',          'cemetery',          2, 1, 4, 'bow'),
  visit_parents:        s('Visiting the parents',   'friend_home',       6, 3, 9, 'sit_eat', ['parents']),
  volunteer_shift:      s('Volunteer shift',        'community_hall',    5, 3, 8, 'carry', ['extra:elder', 'extra:adult']),
  people_watching:      s('People watching',        'street',            1, 1, 3, 'sit'),

  // ── Care home ─────────────────────────────────────────────────────────────
  care_breakfast:       s('Porridge again',         'care_home',         2, 1, 3, 'sit_eat', ['extra:elder', 'extra:nurse']),
  care_common_room:     s('Common room',            'care_home',         3, 1, 5, 'sit', ['extra:elder']),
  care_bingo:           s('Bingo',                  'care_home',         4, 2, 6, 'cheer', ['extra:elder', 'extra:elder', 'extra:nurse']),
  care_physio:          s('Chair exercises',        'care_home',         2, 1, 4, 'exercise', ['extra:nurse', 'extra:elder']),
  care_window:          s('Chair by the window',    'care_home',         2, 1, 4, 'think'),
  care_visit:           s('Visiting hour',          'care_home',         4, 2, 6, 'talk', ['children', 'grandchild']),
  care_singalong:       s('Someone plays piano',    'care_home',         3, 1, 5, 'talk', ['extra:musician', 'extra:elder']),
  care_nap:             s('Dozing in the chair',    'care_home',         3, 1, 6, 'sleep'),
  care_dinner:          s('Early supper',           'care_home',         2, 1, 3, 'sit_eat', ['extra:elder', 'extra:nurse']),
  care_garden_walk:     s('Once around the park',   'park',              2, 1, 4, 'walk', ['extra:nurse'], DRY),
  care_cards:           s('Cards for matchsticks',  'care_home',         3, 1, 6, 'think', ['extra:elder']),
  care_read:            s('Large print',            'care_home',         2, 1, 4, 'sit_read'),

  // ── Illness ───────────────────────────────────────────────────────────────
  stay_home_sick:       s('Home sick',              'home/living_room',  4, 2, 8, 'sick'),
  rest_in_bed:          s('Rest in bed',            'home/bedroom',      6, 2, 10, 'lie'),
  sick_child_bed:       s('Cool hand on forehead',  'home/children_room', 5, 2, 10, 'lie', ['parent']),
  take_medication:      s('Take medication',        'home/bathroom',     1, 1, 1, 'sick'),
  sick_soup:            s('Soup',                   'home/kitchen',      1, 1, 2, 'sit_eat'),
  sick_window:          s('Watching others go by',  'home/living_room',  1, 1, 3, 'think'),
  sick_tv:              s('Blanket and reruns',     'home/living_room',  4, 1, 6, 'sit'),
  hospital_stay:        s('Hospital bed',           'hospital/room',     6, 2, 12, 'lie', ['extra:nurse']),
  hospital_round:       s('The doctor stops by',    'hospital/room',     1, 1, 2, 'lie', ['extra:doctor', 'extra:nurse']),
  hospital_visitors:    s('Visitors with grapes',   'hospital/room',     3, 1, 5, 'talk', ['spouse', 'children', 'friend']),
  hospital_parents:     s('Parents at the bedside', 'hospital/room',     4, 1, 8, 'lie', ['parents']),
  hospital_meal:        s('Gelatin',                'hospital/room',     1, 1, 2, 'sit_eat'),
  hospital_corridor:    s('Pacing the corridor',    'hospital',          1, 1, 3, 'walk', ['extra:nurse']),

  // ── Vacation ──────────────────────────────────────────────────────────────
  vacation_pack:        s('Sitting on the suitcase', 'home/bedroom',     2, 1, 3, 'carry'),
  road_trip:            s('Road trip',              'car',               6, 2, 12, 'sit'),
  airport_wait:         s('Gate change',            'airport',           4, 2, 6, 'sit', ['extra:tourist', 'extra:pilot']),
  airplane_flight:      s('Window seat, clouds',    'airplane',          10, 4, 16, 'sit', ['extra:flight_attendant', 'extra:tourist']),
  train_station_wait:   s('Platform 3',             'train_station',     2, 1, 4, 'idle', ['extra:tourist']),
  train_ride:           s('Fields going by',        'transit',           5, 2, 10, 'sit', ['extra:tourist']),
  hotel_breakfast:      s('Hotel breakfast',        'hotel',             2, 1, 3, 'sit_eat', ['extra:waiter']),
  hotel_rest:           s('Nothing to do',          'hotel',             2, 1, 5, 'lie'),
  hotel_balcony:        s('Hotel balcony',          'hotel',             1, 1, 3, 'think'),
  vacation_swim:        s('Into the waves',         'beach',             3, 1, 6, 'swim', ['extra:lifeguard', 'extra:beachgoer'], DRY),
  vacation_sandcastle:  s('Sandcastle',             'beach',             3, 1, 6, 'sit', ['extra:child'], DRY),
  vacation_beach_walk:  s('Coats on the beach',     'beach',             4, 1, 8, 'walk'),
  vacation_sunset:      s('Sunset on the sand',     'beach',             2, 1, 4, 'sit', [], DRY),
  vacation_dinner:      s('Menu with pictures',     'restaurant',        4, 2, 6, 'sit_eat', ['extra:waiter']),
  vacation_stroll:      s('Into town',              'street',            1, 1, 3, 'walk', ['extra:tourist']),
  vacation_sights:      s('Lost with a map',        'abroad/city',       5, 2, 9, 'walk', ['extra:tourist', 'extra:tourist']),
  vacation_temple:      s('Shoes off at the temple', 'abroad/temple',    4, 2, 7, 'bow', ['extra:tourist']),
  vacation_market:      s('Haggling',               'abroad/city',       3, 1, 5, 'talk', ['extra:shopkeeper']),
  vacation_museum:      s('Every museum in town',   'museum',            4, 2, 7, 'think', ['extra:tourist']),
  vacation_ski:         s('Falling down a mountain', 'mountain',         6, 3, 12, 'ski', ['extra:athlete']),
  vacation_trail:       s('Ridge trail',            'mountain',          6, 3, 12, 'walk', ['extra:hiker'], DRY),
  vacation_viewpoint:   s('The view',               'mountain',          2, 1, 4, 'think', ['extra:hiker']),
  camp_setup:           s('Which pole goes where',  'campsite',          2, 1, 4, 'hammer', ['extra:camper']),
  camp_fire:            s('Campfire',               'campsite',          4, 1, 8, 'guitar', ['extra:camper']),
  camp_breakfast:       s('Beans at dawn',          'campsite',          2, 1, 3, 'cook', ['extra:camper']),
  camp_forest:          s('Into the trees',         'forest',            5, 2, 10, 'walk', ['extra:hiker'], DRY),
  camp_lake:            s('Cold lake',              'lake',              4, 2, 8, 'exercise', ['extra:camper'], DRY),
  camp_tent_rain:       s('Rain on the tent',       'campsite',          4, 1, 8, 'lie'),

  // ── Birthdays and holidays ────────────────────────────────────────────────
  birthday_party:       s('Birthday party',         'venue',             6, 3, 8, 'cheer', ['friends', 'spouse', 'children']),
  birthday_child:       s('Blow out the candles',   'home/living_room',  6, 3, 8, 'cheer', ['parents', 'extra:child', 'extra:child', 'extra:clown']),
  birthday_baby:        s('Cake on the face',       'home/dining_room',  3, 2, 5, 'sit_eat', ['parents', 'grandparent']),
  birthday_teen:        s('Too old for candles',    'home/dining_room',  4, 2, 7, 'cheer', ['parents', 'extra:teen']),
  birthday_dinner:      s('Birthday dinner',        'restaurant',        5, 3, 7, 'sit_eat', ['spouse', 'children', 'extra:waiter']),
  birthday_alone:       s('One candle, one cupcake', 'home/kitchen',     2, 1, 4, 'think'),
  birthday_care:        s('A cake for the corridor', 'care_home',        3, 2, 5, 'cheer', ['extra:nurse', 'extra:elder']),
  birthday_care_family: s('The children bring a cake', 'care_home',      3, 2, 5, 'cheer', ['children', 'extra:nurse', 'extra:elder']),
  new_year_countdown:   s('Countdown',              'rooftop',           4, 2, 6, 'cheer', ['friends', 'spouse', 'extra:dj']),
  new_year_brunch:      s('First day of the year',  'home/kitchen',      3, 1, 5, 'sit_eat', ['spouse', 'children', 'parents']),
  valentine_dinner:     s('Roses and a short menu', 'restaurant',        5, 3, 7, 'sit_eat', ['spouse', 'extra:waiter']),
  valentine_single:     s('Discount chocolates',    'home/living_room',  3, 1, 5, 'sit_eat'),
  spring_festival:      s('Spring festival',        'festival',          7, 4, 10, 'dance', ['extra:musician', 'extra:clown']),
  summer_fireworks:     s('Fireworks',              'park',              4, 2, 6, 'cheer', ['extra:child', 'extra:adult']),
  trick_or_treat:       s('Trick or treat',         'neighborhood',      5, 3, 7, 'walk', ['extra:child', 'extra:goth', 'parent']),
  hand_out_candy:       s('Handing out candy',      'home/yard',         4, 2, 6, 'wave', ['extra:child', 'extra:child']),
  harvest_dinner:       s('Harvest dinner',         'home/dining_room',  6, 4, 8, 'sit_eat', ['parents', 'spouse', 'children', 'sibling']),
  decorate_tree:        s('Decorating the tree',    'home/living_room',  3, 2, 5, 'carry', ['parents', 'spouse', 'children']),
  winter_gifts:         s('Wrapping paper',         'home/living_room',  4, 2, 6, 'cheer', ['parents', 'spouse', 'children', 'sibling']),

  // ── Sleep ─────────────────────────────────────────────────────────────────
  sleep:                s('Sleep',                  'home/bedroom',      32, 1, 48, 'sleep'),
  sleep_together:       s('Sleep, side by side',    'home/bedroom',      32, 1, 48, 'sleep', ['spouse']),
  sleep_child:          s('Night light on',         'home/children_room', 40, 1, 48, 'sleep'),
  sleep_crib:           s('Asleep in the crib',     'home/nursery',      40, 1, 48, 'sleep'),
  sleep_dorm:           s('Asleep in the dorm',     'dorm/room',         28, 1, 48, 'sleep'),
  sleep_care:           s('Night at the care home', 'care_home',         36, 1, 48, 'sleep'),
  sleep_hospital:       s('Night on the ward',      'hospital/room',     32, 1, 48, 'sleep', ['extra:nurse']),
  sleep_hotel:          s('Unfamiliar pillow',      'hotel',             32, 1, 48, 'sleep'),
  sleep_tent:           s('Asleep in the tent',     'campsite',          32, 1, 48, 'sleep'),
  sleep_day:            s('Asleep by daylight',     'home/bedroom',      24, 4, 30, 'sleep'),
  sleep_fitfully:       s('Restless sleep',         'home/bedroom',      32, 1, 48, 'lie'),
  insomnia_awake:       s('Awake at night',         'home/kitchen',      3, 1, 8, 'think'),
  night_with_baby:      s('Up with the baby',       'home/nursery',      2, 1, 4, 'hug', ['child']),

  // ── Life events: the beginning ────────────────────────────────────────────
  show_premiere:        s('Stand by, and we are live', 'show/control_room', 2, 1, 3, 'idle', ['extra:director_man', 'extra:camera_operator', 'extra:camera_operator'], { absent: true }),
  birth_delivery:       s('Birth',                  'hospital/delivery', 10, 6, 14, 'cry', ['parents', 'extra:doctor', 'extra:nurse']),
  newborn_hold:         s('First hello',            'hospital/room',     5, 2, 8, 'lie', ['parents']),
  newborn_sleep:        s('Asleep in the bassinet', 'hospital/room',     6, 1, 48, 'sleep', ['extra:nurse']),
  newborn_visitors:     s('Everyone wants a look',  'hospital/room',     4, 2, 6, 'lie', ['grandparent', 'parents', 'sibling']),
  first_word:           s('First word',             'home/kitchen',      2, 1, 4, 'talk', ['parents']),
  first_steps:          s('First steps',            'home/living_room',  2, 1, 4, 'walk', ['parents']),
  sibling_arrives:      s('A new sibling',          'hospital/room',     4, 2, 6, 'think', ['parents', 'sibling', 'extra:nurse']),
  school_gate:          s('At the school gate',     'school/playground', 2, 1, 3, 'wave', ['parent', 'extra:teacher', 'extra:child']),
  new_school_hall:      s('A much bigger school',   'school/classroom',  2, 1, 4, 'idle', ['extra:teacher', 'extra:teen', 'extra:teen']),
  lost_tooth:           s('A tooth, gone',          'home/bathroom',     2, 1, 3, 'cheer', ['parent']),
  learn_bike:           s('No training wheels',     'street',            4, 2, 6, 'cycle', ['parent']),
  imaginary_friend:     s('Tea with nobody',        'home/children_room', 4, 2, 6, 'talk'),
  bully_encounter:      s('Behind the gym',         'school/playground', 2, 1, 3, 'cry', ['extra:child', 'extra:teen']),
  school_play:          s('School play',            'school/stage',      5, 3, 7, 'bow', ['extra:child', 'extra:teacher', 'parents']),
  science_fair:         s('Science fair volcano',   'school/gym',        5, 3, 7, 'talk', ['extra:teacher', 'extra:child', 'parents']),
  sports_win:           s('The winning point',      'stadium',           5, 3, 7, 'cheer', ['extra:coach', 'extra:athlete', 'extra:athlete']),
  make_friend_play:     s('Do you want to play?',   'school/playground', 3, 2, 5, 'wave', ['friend']),
  baby_playdate:        s('Two babies, one rattle', 'home/living_room',  3, 2, 5, 'crawl', ['parent', 'friend']),
  make_friend_cafe:     s('Someone new',            'cafe',              4, 2, 6, 'talk', ['friend', 'extra:barista']),
  first_crush:          s('Forgetting how to talk', 'school/cafeteria',  2, 1, 3, 'wave', ['extra:teen']),
  first_kiss:           s('First kiss',             'park',              2, 1, 4, 'hug', ['partner', 'extra:teen']),
  first_heartbreak:     s('First heartbreak',       'home/children_room', 5, 2, 8, 'cry'),
  prom_getting_ready:   s('Crooked bow tie',        'home/bathroom',     2, 1, 3, 'think', ['parent']),
  prom_night:           s('Prom',                   'school/gym',        10, 6, 14, 'dance', ['extra:teen', 'extra:teen', 'extra:dj']),
  driving_test:         s('Driving test',           'car',               3, 2, 5, 'sit_drive', ['extra:driver']),
  exam_hall:            s('Exam hall',              'university/hall',   4, 2, 6, 'sit_work', ['extra:teacher', 'extra:student']),
  exam_results:         s('Reading the list twice', 'school/classroom',  2, 1, 4, 'sick', ['extra:teacher']),
  scholarship_letter:   s('The thick envelope',     'home/kitchen',      2, 1, 4, 'cheer', ['parents']),
  graduation_school:    s('Caps in the air',        'school/stage',      6, 3, 8, 'cheer', ['parents', 'extra:teen', 'extra:teacher']),
  graduation_college:   s('Graduation',             'university/graduation', 7, 4, 10, 'bow', ['parents', 'extra:student', 'extra:teacher']),
  graduation_party:     s('Graduation party',       'venue',             7, 4, 10, 'dance', ['friends', 'extra:dj']),
  gap_year_departure:   s('Backpack bigger than you', 'airport',         4, 2, 6, 'wave', ['parents', 'extra:tourist']),
  college_arrival:      s('Move-in day',            'dorm/room',         6, 3, 8, 'carry', ['parents', 'extra:student']),
  college_leaving:      s('Handing in the key',     'university/hall',   3, 2, 5, 'carry', ['extra:teacher']),

  // ── Life events: love and family ──────────────────────────────────────────
  meet_partner:         s('Same table by accident', 'cafe',              5, 3, 8, 'talk', ['partner', 'extra:barista']),
  meet_partner_walk:    s('Walking the long way',   'park',              3, 1, 5, 'walk', ['partner']),
  breakup_talk:         s('We should talk',         'cafe',              3, 2, 5, 'cry', ['extra:adult']),
  proposal:             s('On one knee',            'restaurant',        4, 2, 6, 'bow', ['partner', 'extra:waiter']),
  wedding_prep:         s('Buttons and nerves',     'home/bedroom',      2, 1, 4, 'think', ['friend']),
  wedding_ceremony:     s('Wedding ceremony',       'chapel',            6, 3, 8, 'talk', ['spouse', 'extra:priest', 'parents', 'friends']),
  wedding_reception:    s('Wedding reception',      'venue',             9, 4, 12, 'dance', ['spouse', 'friends', 'parents', 'extra:dj']),
  anniversary_dinner:   s('Anniversary dinner',     'restaurant',        6, 3, 8, 'sit_eat', ['spouse', 'extra:waiter']),
  affair_hotel:         s('A room under another name', 'hotel',          5, 3, 8, 'hug', ['extra:adult']),
  reconciliation:       s('Starting over',          'home/kitchen',      4, 2, 6, 'hug', ['spouse']),
  divorce_papers:       s('Signing the papers',     'courthouse',        4, 2, 6, 'sit_work', ['extra:adult', 'extra:judge']),
  divorce_empty_room:   s('Half the shelves',       'home/living_room',  4, 2, 8, 'think'),
  partner_bedside:      s('Holding a hand',         'hospital/room',     8, 4, 12, 'cry', ['extra:nurse']),
  empty_side_of_bed:    s('The other pillow',       'home/bedroom',      4, 2, 8, 'cry'),
  child_delivery:       s('In the delivery room',   'hospital/delivery', 10, 6, 14, 'cheer', ['child', 'extra:doctor', 'extra:nurse']),
  childbirth:           s('One more push',          'hospital/delivery', 10, 6, 14, 'lie', ['extra:doctor', 'extra:nurse', 'spouse']),
  child_first_hold:     s('Hello, you',             'hospital/room',     5, 3, 8, 'hug', ['child', 'spouse']),
  pregnancy_loss:       s('A quiet room',           'hospital/room',     6, 3, 8, 'cry', ['spouse', 'extra:nurse']),
  child_graduates:      s('That one is mine',       'university/graduation', 6, 3, 8, 'cheer', ['child', 'spouse']),
  child_leaves_home:    s('Waving at the car',      'street',            2, 1, 4, 'wave', ['child', 'spouse']),
  child_empty_room:     s('The empty room',         'home/children_room', 3, 1, 5, 'think'),
  grandchild_born:      s('Meeting the grandchild', 'hospital/room',     6, 3, 8, 'hug', ['grandchild', 'child']),
  family_reunion:       s('Family reunion',         'park',              10, 5, 14, 'sit_eat', ['parents', 'sibling', 'children', 'spouse', 'grandchild']),
  adopt_pet:            s('This one',               'zoo',               3, 2, 5, 'hug', ['pet', 'extra:scientist']),
  adopt_pet_home:       s('Sniffing every corner',  'home/living_room',  4, 2, 6, 'sit', ['pet']),
  pet_farewell:         s('Under the apple tree',   'home/yard',         3, 2, 5, 'bow'),
  funeral_ceremony:     s('Funeral',                'cemetery',          6, 3, 8, 'bow', ['extra:priest', 'spouse', 'children', 'extra:mourner', 'extra:mourner']),
  funeral_wake:         s('Funeral wake',           'venue',             4, 2, 6, 'talk', ['extra:mourner', 'extra:mourner', 'sibling']),
  // ── Season 3: families and years ──────────────────────────────────────────
  funeral_morning:      s('The good shoes',         'home/bedroom',       2, 1, 3, 'think', ['spouse']),
  child_death_call:     s('Nobody is ready for this call', 'home/living_room', 2, 1, 3, 'phone', ['spouse']),
  child_death_hold:     s('Holding on to each other', 'home/living_room', 4, 2, 6, 'cry', ['spouse', 'children']),
  child_death_things:   s('A jumper that still smells of them', 'home/children_room', 3, 1, 6, 'cry'),
  remembrance_grave:    s('Telling the news to a stone', 'cemetery',      3, 1, 5, 'talk'),
  remembrance_candle:   s('One candle on the table', 'home/dining_room',  2, 1, 3, 'sit', ['spouse', 'children']),
  parents_divorce_talk: s('They both sat down first', 'home/living_room', 3, 1, 4, 'sit', ['mother', 'father']),
  parents_divorce_bag:  s('One suitcase in the hall', 'home/hallway',     1, 1, 2, 'hug', ['parent']),
  parents_divorce_night: s('Too quiet downstairs',  'home/children_room', 3, 1, 5, 'cry'),
  new_partner_pancakes: s('Somebody new makes the pancakes', 'home/kitchen', 3, 1, 4, 'think', ['parent', 'extra:adult']),
  parent_home_early:    s('Home at eleven, in a tie', 'home/kitchen',     2, 1, 4, 'talk', ['parent']),
  home_alone_king:      s('The whole house',        'home/living_room',   3, 1, 5, 'dance'),
  home_alone_noise:     s('That was the fridge. Probably', 'home/hallway', 1, 1, 2, 'think'),
  paper_round_street:   s('Forty letterboxes before school', 'neighborhood', 3, 1, 4, 'walk'),
  good_teacher:         s('Stay a minute, will you?', 'school/classroom', 2, 1, 3, 'talk', ['extra:teacher']),
  school_dance_wall:    s('An hour by the wall',    'school/gym',         2, 1, 3, 'idle', ['friends', 'extra:teacher']),
  school_dance_floor:   s('Then the good song',     'school/gym',         5, 2, 6, 'dance', ['friends', 'extra:teen', 'extra:dj']),
  best_friend_oath:     s('For ever, at least',     'park',               4, 2, 6, 'talk', ['friend']),
  sibling_wedding_speech: s('Three cards, shaking', 'venue',              3, 1, 4, 'talk', ['sibling', 'extra:groom', 'parents', 'friend']),
  sibling_wedding_dance: s('Everybody up',          'venue',              7, 3, 10, 'dance', ['sibling', 'spouse', 'parents', 'extra:dj']),
  niece_nephew_hold:    s('Mind the head',          'hospital/room',      3, 1, 5, 'hold_baby', ['sibling', 'extra:nurse']),
  sibling_fallout_row:  s('It was never about the armchair', 'home/living_room', 2, 1, 3, 'talk', ['sibling']),
  sibling_peace_tea:    s('The weather, first',     'cafe',               4, 2, 6, 'sit_drink', ['sibling']),
  parent_care_pills:    s('Morning, noon, night',   'friend_home',        3, 1, 5, 'talk', ['parent']),
  parent_care_walk:     s('Slowly round the block', 'neighborhood',       2, 1, 4, 'walk', ['parent']),
  child_steps_floor:    s('Come on, come to me',    'home/living_room',   3, 1, 5, 'cheer', ['child', 'spouse']),
  child_bike_run:       s('I am holding it. I am holding it', 'park',     4, 2, 6, 'cheer', ['child', 'spouse']),
  great_grandchild_hold: s('Four generations, one sofa', 'home/living_room', 5, 2, 8, 'sit_hold_baby', ['great_grandchild', 'child', 'grandchild']),
  friend_quarrel_bar:   s('And another thing',      'cafe',               2, 1, 4, 'talk', ['friend']),
  friend_quarrel_home:  s('The answer, two hours late', 'home/living_room', 1, 1, 2, 'think'),
  street_party_tables:  s('Tables on the road',     'neighborhood',       6, 3, 9, 'talk', ['spouse', 'friend', 'extra:elder', 'extra:adult', 'extra:child'], DRY),
  street_party_hall:    s('The whole street, moved indoors', 'community_hall', 6, 3, 9, 'talk', ['extra:elder', 'extra:adult', 'extra:child']),
  honeymoon_arrival:    s('Two pillows, one view',  'hotel',              3, 1, 4, 'hug', ['spouse']),
  honeymoon_walk:       s('No plans at all',        'beach',              6, 3, 9, 'walk', ['spouse']),
  honeymoon_rain:       s('Rain all day. Nobody minds', 'hotel',          6, 3, 9, 'talk', ['spouse']),
  silver_wedding_dance: s('The same song',          'venue',              7, 3, 10, 'dance', ['spouse', 'children', 'friends', 'extra:musician']),
  golden_wedding_table: s('Fifty years, one table', 'venue',              5, 2, 7, 'talk', ['spouse', 'children', 'grandchild', 'friends']),
  golden_wedding_dance: s('Slower, but the same song', 'venue',           3, 1, 5, 'dance', ['spouse', 'children', 'extra:musician']),
  proposal_rejected:    s('Get up, please. People are looking', 'restaurant', 2, 1, 3, 'talk', ['partner', 'extra:waiter']),
  proposal_ring_drawer: s('Back in the sock drawer', 'home/bedroom',      2, 1, 3, 'think'),
  coming_out_table:     s('I want to tell you something', 'home/dining_room', 3, 1, 4, 'talk', ['parents', 'sibling']),
  coming_out_hug:       s('We know. We love you',   'home/dining_room',   2, 1, 3, 'hug', ['parents', 'sibling']),
  big_birthday_first:   s('One candle, both hands', 'home/dining_room',   4, 2, 6, 'sit_eat', ['parents', 'grandparent', 'sibling']),
  big_birthday_18:      s('Eighteen',               'venue',              8, 4, 12, 'dance', ['friends', 'parents', 'extra:dj']),
  big_birthday_morning: s('Breakfast with a candle in it', 'home/kitchen', 2, 1, 3, 'cheer', ['spouse', 'children', 'pet']),
  big_birthday_round:   s('Too many candles for one cake', 'venue',       7, 3, 10, 'cheer', ['spouse', 'children', 'friends', 'sibling', 'extra:dj']),
  big_birthday_old:     s('The mayor sends a card', 'home/living_room',   6, 3, 8, 'sit', ['spouse', 'children', 'grandchild', 'great_grandchild', 'friend']),
  big_birthday_care:    s('Sparkling juice for everyone', 'care_home',    5, 3, 8, 'cheer', ['friend', 'extra:nurse', 'extra:elder', 'extra:elder']),
  great_grandchild_care: s('The youngest and the oldest', 'care_home',    5, 3, 8, 'sit_hold_baby', ['great_grandchild', 'child', 'grandchild', 'extra:nurse']),
  bad_boss_desk:        s('Do you call this finished?', 'office',         2, 1, 3, 'talk', ['extra:executive']),
  bad_boss_corridor:    s('Counting to ten',        'cafeteria',          1, 1, 2, 'think'),
  business_trip_gate:   s('A tie at the gate',      'airport',            3, 1, 4, 'sit', ['extra:office_worker', 'extra:flight_attendant']),
  business_trip_meeting: s('Slides in another town', 'office/conference', 8, 4, 12, 'talk', ['extra:executive', 'extra:office_worker', 'extra:office_worker']),
  business_trip_hotel:  s('A very small kettle',    'hotel',              4, 1, 8, 'sit'),
  reply_all_moment:     s('Sent',                   'office',             1, 1, 2, 'sit_work', ['extra:office_worker', 'extra:office_worker']),
  reply_all_canteen:    s('Everybody has read it',  'cafeteria',          2, 1, 3, 'think', ['coworker', 'extra:office_worker', 'extra:office_worker']),
  retired_monday_six:   s('Up at six, for nothing', 'home/kitchen',       2, 1, 4, 'think'),
  retired_monday_road:  s('Waving at the commuters', 'neighborhood',      2, 1, 3, 'wave', ['extra:office_worker', 'extra:cyclist']),
  first_vote_booth:     s('It does not fit in the slot', 'polling_station', 2, 1, 3, 'write', ['extra:elder', 'extra:adult']),
  last_drive_keys:      s('The last time round the block', 'car',         2, 1, 3, 'sit_drive'),
  last_drive_table:     s('Two keys on the table',  'home/dining_room',   2, 1, 3, 'talk', ['child', 'spouse']),
  last_drive_alone:     s('One key less on the ring', 'home/dining_room', 2, 1, 3, 'think'),
  wisdom_teeth_chair:   s('Open wide. Wider',       'dentist',            4, 2, 6, 'lie', ['extra:dentist', 'extra:nurse']),
  wisdom_teeth_soup:    s('Soup, through a straw',  'home/living_room',   3, 1, 5, 'sit'),
  locked_out_step:      s('In socks',               'neighborhood',       2, 1, 3, 'think', ['extra:elder']),
  locked_out_lock:      s('Forty seconds, eighty in the hand', 'neighborhood', 1, 1, 2, 'talk', ['extra:mechanic']),
  lift_stuck:           s('Between three and four', 'lift',               3, 1, 5, 'talk', ['extra:office_worker', 'extra:elder', 'extra:delivery_rider']),
  adoption_wait:        s('Two chairs and a closed door', 'office/conference', 2, 1, 4, 'sit', ['spouse', 'extra:executive']),
  adoption_meet:        s('This is them',           'community_hall',     3, 1, 5, 'hold_baby', ['spouse', 'extra:executive']),
  adoption_hello:       s('Somebody behind a chair leg', 'community_hall', 3, 1, 5, 'talk', ['child', 'spouse', 'extra:executive']),
  adoption_room:        s('Which one is my bed?', 'home/children_room', 3, 2, 6, 'talk', ['child']),
  adoption_plate:       s('What do you like to eat?', 'home/kitchen', 3, 2, 5, 'cook', ['child', 'spouse']),
  adoption_walk:        s('The long way round the block', 'neighborhood', 3, 2, 6, 'walk', ['child', 'spouse']),
  adoption_story:       s('The same story, a third time', 'home/children_room', 3, 2, 5, 'sit_read', ['child']),
  adoption_door:        s('The door stays open a little', 'home/children_room', 2, 1, 4, 'sit', ['child']),
  adoption_drawing:     s('Everybody has too many arms', 'home/living_room', 3, 2, 5, 'sit_write', ['child']),
  adoption_suitcase:    s('One small suitcase',     'home/children_room', 3, 2, 5, 'think', ['child']),
  adoption_neighbours:  s('The whole street happens to walk past', 'neighborhood', 2, 1, 4, 'wave', ['child', 'spouse', 'extra:elder']),
  adoption_hide:        s('Ten, nine, eight',       'home/living_room',  3, 2, 5, 'cheer', ['child']),
  adoption_bath:        s('The ducks are introduced', 'home/bathroom',   2, 1, 4, 'talk', ['child']),
  adoption_home:        s('Three coats on the hook', 'home/living_room',  5, 2, 8, 'hug', ['child', 'spouse']),
  ambulance_ride:       s('Stay with me',           'ambulance',          1, 1, 2, 'lie', ['extra:paramedic', 'extra:paramedic']),
  storm_radio:          s('They say it will be a big one', 'home/kitchen', 1, 1, 2, 'think', ['spouse']),
  storm_shutters:       s('Everything that can fly comes inside', 'home/yard', 2, 1, 3, 'carry', ['spouse', 'children']),
  storm_candles:        s('Candles, and counting after the lightning', 'home/dining_room', 3, 1, 5, 'sit', ['spouse', 'children', 'parents']),
  feud_letter:          s('A note under the door, in capitals', 'home/hallway', 1, 1, 2, 'think'),
  feud_curtain:         s('Watching from behind the curtain', 'home/living_room', 1, 1, 2, 'think', ['spouse']),
  good_news_told:       s('And then I, and then it', 'home/dining_room',  2, 1, 3, 'talk', ['parents', 'sibling']),
  good_news_call:       s('Telling it for the third time', 'home/living_room', 1, 1, 2, 'phone'),
  good_news_toast:      s('Two glasses, good reason', 'home/dining_room', 2, 1, 3, 'cheer', ['spouse', 'children']),
  feud_measuring:       s('Measuring the hedge, loudly', 'home/yard',     2, 1, 3, 'idle', ['extra:elder']),

  bad_news_call:        s('The phone rings',        'home/living_room',  2, 1, 3, 'phone'),
  unanswered_call:      s('No answer again',        'home/living_room',  1, 1, 3, 'phone'),
  old_friend_meeting:   s('Twenty years, one table', 'cafe',             5, 3, 8, 'hug', ['friend']),
  school_reunion:       s('Name tags',              'school/gym',        7, 4, 10, 'talk', ['friends', 'extra:adult', 'extra:dj']),

  // ── Life events: homes and money ──────────────────────────────────────────
  moving_boxes:         s('Moving day',             'home/living_room',  14, 6, 24, 'carry', ['friend']),
  first_apartment:      s('Dinner on a box',        'home/living_room',  4, 2, 6, 'sit_eat', ['friend']),
  buy_home:             s('Keys in the palm',       'street',            3, 2, 5, 'cheer', ['spouse', 'extra:office_worker']),
  sell_home:            s('Last look around',       'home/living_room',  3, 2, 5, 'think'),
  sign_contract:        s('Sign here, and here',    'bank',              3, 2, 5, 'sit_work', ['extra:office_worker']),
  buy_car:              s('New car smell',          'home/garage',       3, 2, 5, 'cheer', ['extra:shopkeeper']),
  buy_car_drive:        s('The long way home',      'car',               3, 2, 5, 'sit_drive'),
  money_worries:        s('Numbers that do not add up', 'home/desk',     4, 2, 6, 'think'),
  overhear_parents:     s('Voices in the kitchen',  'home/kitchen',      2, 1, 4, 'think', ['parents']),
  bankruptcy_court:     s('Bankruptcy',             'courthouse',        5, 3, 8, 'sit', ['extra:judge', 'extra:office_worker']),
  good_news_letter:     s('An unexpected check',    'home/kitchen',      2, 1, 4, 'cheer'),
  lottery_win:          s('Six numbers',            'home/living_room',  3, 2, 5, 'cheer', ['spouse', 'children']),
  inheritance_reading:  s('Reading the will',       'office/conference', 4, 2, 6, 'sit', ['sibling', 'extra:executive']),
  stock_crash:          s('Red arrows',             'home/desk',         4, 2, 6, 'cry'),
  scam_realization:     s('The number is not in service', 'home/desk',   3, 2, 5, 'phone'),
  tax_audit:            s('Seven years of receipts', 'office/conference', 5, 3, 8, 'sit_work', ['extra:office_worker']),
  burglary_found:       s('The door was open',      'home/living_room',  2, 1, 4, 'think'),
  police_report:        s('Filing a report',        'police_station',    4, 2, 6, 'talk', ['extra:police']),
  lawsuit_hearing:      s('Lawsuit',                'courthouse',        7, 4, 10, 'sit', ['extra:judge', 'extra:executive', 'extra:adult']),
  jury_duty:            s('Juror number seven',     'courthouse',        10, 6, 14, 'sit', ['extra:judge', 'extra:adult', 'extra:elder']),
  arrested_booking:     s('Look into the camera',   'police_station',    8, 4, 14, 'sit', ['extra:police', 'extra:punk']),
  house_fire:           s('Everyone on the street', 'street',            6, 3, 8, 'cry', ['extra:firefighter', 'extra:firefighter']),
  house_fire_hotel:     s('A borrowed blanket',     'hotel',             5, 2, 10, 'think'),
  natural_disaster:     s('Sandbags and soup',      'community_hall',    8, 4, 12, 'carry', ['extra:firefighter', 'extra:adult', 'extra:child']),
  power_outage:         s('Candles',                'home/living_room',  6, 3, 10, 'talk', ['spouse', 'children', 'parents']),

  // ── Life events: work and fame ────────────────────────────────────────────
  job_interview:        s('Job interview',          'office/conference', 3, 2, 4, 'talk', ['extra:executive', 'extra:office_worker']),
  first_day_at_work:    s('The first day',          'office',            6, 3, 8, 'sit_work', ['coworker', 'extra:executive']),      // set where the job is, see firstDayAt()
  promotion_news:       s('A bigger desk',          'office/conference', 2, 1, 4, 'cheer', ['coworker', 'extra:executive']),
  fired_talk:           s('Close the door, please', 'office/conference', 2, 1, 4, 'sit', ['extra:executive']),
  carry_box_out:        s('One cardboard box',      'street',            2, 1, 3, 'carry'),
  scandal_cameras:      s('No comment',             'street',            3, 1, 5, 'walk', ['extra:camera_operator', 'extra:camera_operator']),
  career_change_talk:   s('A different door',       'office/conference', 3, 2, 5, 'talk', ['extra:executive']),
  big_project_crunch:   s('Whiteboard full',        'office/conference', 8, 4, 12, 'think', ['coworker', 'extra:office_worker']),
  award_ceremony:       s('And the award goes to',  'venue',             6, 3, 8, 'bow', ['coworker', 'spouse', 'extra:musician']),
  workplace_romance:    s('The last elevator',      'office',            2, 1, 4, 'talk', ['coworker']),
  burnout_collapse:     s('Head on the desk',       'office',            3, 1, 5, 'sick', ['coworker']),
  sabbatical_morning:   s('No alarm',               'home/yard',         4, 2, 8, 'sit_read'),
  start_business:       s('The sign goes up',       'store',             7, 4, 10, 'hammer', ['friend', 'spouse']),
  business_celebration: s('Best year yet',          'rooftop',           6, 3, 8, 'cheer', ['extra:executive', 'extra:office_worker', 'extra:dj']),
  business_closing:     s('Everything must go',     'store',             6, 3, 8, 'carry'),
  union_strike:         s('Picket line',            'street',            10, 4, 14, 'cheer', ['coworker', 'extra:builder', 'extra:mechanic']),
  retirement_party:     s('A clock and a cake',     'cafeteria',         5, 3, 7, 'cheer', ['extra:office_worker', 'extra:executive', 'extra:elder']),
  retirement_last_look: s('Desk, emptied',          'office',            2, 1, 3, 'think'),
  volunteer_award:      s('For services to the neighborhood', 'community_hall', 4, 2, 6, 'bow', ['extra:elder', 'extra:adult', 'extra:child']),
  publish_book:         s('Signing copies',         'bookshop',          6, 3, 8, 'sit_work', ['extra:librarian', 'extra:adult', 'extra:student']),
  art_exhibit:          s('Opening night',          'museum',            7, 4, 9, 'talk', ['extra:artist', 'extra:hippie', 'friends']),
  viral_moment:         s('Four million views',     'home/living_room',  3, 2, 5, 'phone'),
  viral_strangers:      s('Can we get a photo?',    'street',            2, 1, 4, 'wave', ['extra:teen', 'extra:tourist']),

  // ── Life events: leisure ──────────────────────────────────────────────────
  vacation_beach:       s('First look at the sea',  'beach',             4, 2, 6, 'cheer', ['spouse', 'children', 'extra:beachgoer']),
  vacation_mountains:   s('Thin air',               'mountain',          6, 3, 10, 'walk', ['spouse', 'children', 'extra:hiker']),
  vacation_abroad:      s('Every sign unreadable',  'abroad/city',       6, 3, 10, 'walk', ['spouse', 'children', 'extra:tourist']),
  study_abroad:         s('A semester elsewhere',   'abroad/city',       8, 4, 12, 'carry', ['extra:student', 'extra:tourist']),
  concert_event:        s('The band, finally',      'concert',           8, 5, 10, 'dance', ['friends', 'extra:musician', 'extra:punk']),
  festival_event:       s('Festival',               'festival',          10, 5, 14, 'dance', ['friends', 'extra:hippie', 'extra:dj']),
  museum_visit:         s('The painting looks back', 'museum',           6, 3, 8, 'think', ['extra:tourist']),
  sports_match:         s('Section C, row 12',      'stadium',           8, 5, 10, 'cheer', ['friends', 'extra:athlete']),
  marathon:             s('Marathon',               'street',            14, 8, 18, 'run', ['extra:athlete', 'extra:jogger', 'extra:adult']),
  marathon_finish:      s('Finish line',            'stadium',           2, 1, 4, 'cheer', ['spouse', 'friends', 'extra:athlete']),
  learn_instrument:     s('First three chords',     'music_room',            4, 2, 6, 'piano', ['extra:musician']),
  new_hobby:            s('Buying all the gear',    'store',             3, 2, 5, 'think', ['extra:shopkeeper']),
  lifelong_dream:       s('Exactly as imagined',    'mountain',          8, 4, 10, 'cheer', ['spouse', 'friend']),
  midlife_crisis:       s('A very red car',         'car',               5, 3, 8, 'sit_drive'),
  midlife_rooftop:      s('Is this it?',            'rooftop',           4, 2, 6, 'think'),
  spiritual_awakening:  s('Light through the glass', 'chapel',           5, 3, 8, 'bow', ['extra:priest']),

  // ── Life events: body and mind ────────────────────────────────────────────
  feeling_ill:          s('Something is off',       'home/bathroom',     1, 1, 2, 'sick'),
  doctor_visit_sick:    s('Say aah',                'doctor_office',     3, 1, 4, 'sick', ['extra:doctor']),
  feeling_better:       s('Window open again',      'home/kitchen',      2, 1, 4, 'idle'),
  injury_minor:         s('Bandage',                'home/bathroom',     1, 1, 3, 'sick'),
  accident_scene:       s('Lights and sirens',      'street',            1, 1, 3, 'lie', ['extra:paramedic', 'extra:paramedic', 'extra:firefighter']),
  car_crash:            s('Glass on the road',      'street',            2, 1, 3, 'sit', ['extra:police', 'extra:driver']),
  emergency_room:       s('Emergency room',         'hospital',          6, 3, 12, 'lie', ['extra:doctor', 'extra:nurse']),
  surgery:              s('Count back from ten',    'hospital/delivery', 8, 4, 12, 'sleep', ['extra:doctor', 'extra:nurse', 'extra:doctor']),
  diagnosis_talk:       s('The word nobody wants',  'doctor_office',     3, 2, 5, 'cry', ['extra:doctor', 'spouse']),
  diagnosis_drive:      s('Parked, not driving',    'car',               2, 1, 4, 'cry'),
  remission_bell:       s('Ringing the bell',       'hospital',          3, 2, 5, 'cheer', ['extra:nurse', 'spouse', 'children']),
  dementia_lost:        s('This was the street',    'street',            3, 1, 5, 'think', ['extra:police']),
  depression_day:       s('Curtains closed',        'home/bedroom',      14, 4, 24, 'lie'),
  therapy_first:        s('The first session',      'therapy_office',    4, 2, 5, 'talk', ['extra:doctor']),
  addiction_night:      s('Just one more',          'casino',            8, 4, 12, 'sit', ['extra:waiter', 'extra:adult']),
  addiction_recovery:   s('One year, one coin',     'community_hall',    5, 3, 7, 'talk', ['extra:adult', 'extra:adult', 'extra:elder']),
  move_care_home:       s('A room with a view',     'care_home',         8, 4, 12, 'sit', ['extra:nurse', 'extra:elder']),
  move_care_home_family: s('The children carry the boxes', 'care_home',  8, 4, 12, 'sit', ['children', 'extra:nurse']),
  last_goodbye:         s('Everyone in one room',   'home/bedroom',      8, 4, 12, 'lie', ['spouse', 'children', 'grandchild', 'sibling', 'friend']),

  // ── The show leaks through ────────────────────────────────────────────────
  studio_light_falls:   s('It fell from the sky',   'street',            2, 1, 4, 'think'),
  studio_light_news:    s('An aircraft in trouble, they say', 'home/living_room', 1, 1, 3, 'sit'),
  radio_glitch:         s('The radio knows the way', 'car',              3, 1, 4, 'sit_drive'),
  deja_vu_street:       s('The same dog, the same bike', 'street',       1, 1, 2, 'think', ['extra:jogger', 'extra:elder']),
  control_room_glimpse: s('Cut to camera four',     'show/control_room', 1, 1, 2, 'idle', ['extra:director_man', 'extra:camera_operator', 'extra:security'], { absent: true }),

  // ── The final day ─────────────────────────────────────────────────────────
  final_breakfast:      s('Nothing burned, for once', 'home/kitchen',    3, 1, 6, 'sit_eat'),
  final_letters:        s('A letter, unhurried',    'home/desk',         4, 1, 8, 'sit_work'),
  final_window:         s('Afternoon light',        'home/living_room',  4, 1, 8, 'think'),
  final_walk:           s('The streets, empty',     'street',            4, 2, 6, 'walk'),
  final_sky_wall:       s('The sky has a wall',     'show/edge',         4, 2, 6, 'think'),
  final_bow:            s('Good afternoon, good evening, and good night', 'show/edge', 4, 2, 6, 'bow'),

  // ══ SEASON 2 ══════════════════════════════════════════════════════════════
  // ── Hobbies, in the order of HOBBIES (rows with skill limits: HOBBY_ROWS) ─
  paint_first_try:      s('It was meant to be a horse', 'home/living_room', 3, 2, 6, 'paint'),
  paint_outdoors:       s('The same hill, again',   'countryside',       6, 3, 9, 'paint', ['extra:hiker'], DRY),
  paint_class:          s('Life drawing, fully clothed', 'studio',       5, 3, 7, 'paint', ['extra:artist', 'extra:adult']),
  paint_commission:     s('A portrait, paid in cake', 'home/hobby_room', 5, 2, 8, 'paint', ['friend']),
  guitar_blisters:      s('Fingertips',             'home/living_room',  2, 1, 4, 'guitar'),
  guitar_porch:         s('A song for the hedge',   'home/yard',         3, 1, 5, 'guitar', [], DRY),
  guitar_open_mic:      s('Open mic, second slot',  'bar',               5, 3, 8, 'guitar', ['extra:musician', 'friends']),
  garden_seeds:         s('Something green, maybe', 'home/balcony',      2, 1, 4, 'garden'),
  garden_allotment:     s('Plot seventeen',         'allotment',         6, 3, 10, 'garden', ['extra:elder'], DRY),
  garden_tomatoes:      s('Too many tomatoes',      'home/yard',         4, 2, 6, 'garden', [], DRY),
  garden_catalogue:     s('Reading seed catalogues', 'home/kitchen',     2, 1, 4, 'sit_read'),
  run_first:            s('Round the block, nearly', 'neighborhood',     2, 1, 3, 'run', [], DRY),
  run_intervals:        s('Until that lamp post',   'bike_path',         4, 2, 6, 'run', ['extra:jogger'], DRY),
  run_club:             s('Running club',           'city_square',       4, 3, 7, 'run', ['extra:jogger', 'extra:athlete'], DRY),
  run_stretch:          s('Stretching on the stairs', 'home/hallway',    1, 1, 2, 'exercise'),
  read_library:         s('A pile by the window',   'library',           5, 2, 9, 'sit_read', ['extra:librarian']),
  read_book_club:       s('Nobody finished the book', 'home/living_room', 5, 3, 7, 'talk', ['friends']),
  read_balcony:         s('One chapter, outside',   'home/balcony',      3, 1, 5, 'sit_read', [], WARM),
  read_past_bedtime:    s('One more chapter',       'home/bedroom',      3, 1, 5, 'sit_read'),
  chess_problems:       s('White to move',          'home/desk',         3, 1, 5, 'think'),
  chess_lost_again:     s('Check, again',           'home/dining_room',  4, 2, 6, 'sit_play', ['friend']),
  chess_square:         s('Blitz in the square',    'city_square',       4, 2, 7, 'sit_play', ['extra:elder', 'extra:tourist'], DRY),
  fish_river:           s('Waist-deep in the river', 'river',            8, 4, 14, 'fish', ['extra:fisherman'], DRY),
  fish_pier:            s('Nothing is biting',      'pier',              6, 3, 12, 'fish', ['extra:fisherman'], DRY),
  fish_flies:           s('Tying flies',            'home/dining_room',  3, 1, 5, 'sit_work'),
  photo_street:         s('Strangers, with permission', 'street',        4, 2, 7, 'photograph', ['extra:elder', 'extra:cyclist'], DRY),
  photo_darkroom:       s('Red light on',           'home/basement',     4, 2, 6, 'think'),
  photo_lighthouse:     s('The postcard angle',     'lighthouse',        5, 3, 8, 'photograph', ['extra:tourist'], DRY),
  photo_thumb:          s('Forty pictures of a thumb', 'home/living_room', 2, 1, 3, 'photograph'),
  cook_sauce:           s('Day two of the sauce',   'home/kitchen',      4, 2, 7, 'cook'),
  cook_class:           s('How to hold the knife',  'restaurant_kitchen', 5, 3, 7, 'cook', ['extra:chef', 'extra:adult']),
  cook_for_friends:     s('Six plates, five chairs', 'home/dining_room', 6, 4, 8, 'sit_eat', ['friends', 'spouse']),
  cook_smoke:           s('The smoke alarm knows this recipe', 'home/kitchen', 3, 1, 4, 'cook'),
  wood_birdhouse:       s('A birdhouse, leaning',   'home/basement',     4, 2, 7, 'hammer'),
  wood_chair:           s('Four equal legs, almost', 'home/garage',      5, 2, 9, 'hammer'),
  wood_shared_shop:     s('The good saw is taken',  'workshop',          5, 3, 8, 'hammer', ['extra:builder']),
  wood_spoon:           s('Carving a spoon',        'home/kitchen',      3, 1, 5, 'sit_work'),
  game_couch_coop:      s('Player two',             'home/living_room',  4, 2, 7, 'sit_play', ['friend']),
  game_tournament:      s('Quarter final, plastic chairs', 'arcade',     6, 3, 9, 'sit_play', ['extra:gamer', 'extra:gamer']),
  game_stuck:           s('The same boss',          'home/desk',         3, 1, 6, 'sit_play'),
  dance_kitchen:        s('Dancing with the broom', 'home/kitchen',      1, 1, 2, 'dance'),
  dance_studio_class:   s('Counting to eight',      'dance_studio',      4, 3, 7, 'dance', ['extra:dancer', 'extra:adult']),
  dance_social:         s('The Saturday floor',     'nightclub',         6, 3, 9, 'dance', ['extra:dancer', 'extra:dj']),
  dance_showcase:       s('Shoes that click',       'theatre',           5, 3, 8, 'dance', ['extra:dancer', 'extra:dancer', 'extra:musician']),
  cycle_railway:        s('Along the old railway',  'bike_path',         5, 2, 9, 'cycle', ['extra:cyclist'], DRY),
  cycle_hill:           s('The long climb',         'countryside',       7, 4, 12, 'cycle', ['extra:cyclist'], DRY),
  cycle_basement:       s('Pedalling nowhere',      'home/basement',     3, 1, 5, 'cycle'),
  cycle_repair:         s('One screw left over',    'home/hallway',      3, 1, 5, 'hammer'),
  swim_slow_lane:       s('Slow lane',              'swimming_pool',     4, 2, 6, 'swim', ['extra:swimmer', 'extra:lifeguard']),
  swim_cold_club:       s('Cold water club',        'lake',              3, 2, 5, 'swim', ['extra:swimmer', 'extra:swimmer'], DRY),
  swim_float:           s('Learning to float',      'swimming_pool',     3, 2, 5, 'swim', ['extra:coach']),
  swim_goggles:         s('Goggles, at the mirror', 'home/bathroom',     1, 1, 2, 'think'),
  climb_yellow:         s('The yellow route',       'climbing_gym',      5, 2, 8, 'climb', ['extra:climber', 'friend']),
  climb_first_wall:     s('Do not look down',       'climbing_gym',      4, 2, 6, 'climb', ['extra:coach']),
  climb_rock:           s('Real rock',              'mountain',          9, 5, 14, 'climb', ['extra:climber', 'friend'], DRY),
  climb_doorframe:      s('Hanging from the doorframe', 'home/hallway',  1, 1, 2, 'exercise'),
  ski_first_lift:       s('First lift up',          'ski_slope',         9, 5, 14, 'ski', ['extra:skier', 'friend']),
  ski_snowplough:       s('Snowplough',             'ski_slope',         6, 4, 10, 'ski', ['extra:coach', 'extra:child']),
  ski_wax:              s('Waxing the skis',        'home/basement',     2, 1, 4, 'clean'),
  ski_squats:           s('Legs for the winter',    'home/living_room',  2, 1, 3, 'exercise'),
  yoga_mat:             s('Mostly breathing',       'home/living_room',  2, 1, 4, 'yoga'),
  yoga_class:           s('Downward, allegedly',    'dance_studio',      4, 3, 6, 'yoga', ['extra:hippie', 'extra:adult']),
  yoga_sunrise:         s('Greeting the sun by name', 'park',            3, 2, 5, 'yoga', ['extra:hippie'], DRY),
  yoga_balcony:         s('Balance, with pigeons',  'home/balcony',      2, 1, 3, 'yoga', [], DRY),
  football_sunday:      s('Sunday league',          'park',              6, 4, 8, 'run', ['friends', 'extra:athlete'], DRY),
  football_garage_door: s('Against the garage door', 'home/yard',        2, 1, 4, 'run', [], DRY),
  football_five:        s('Five a side',            'school/gym',        4, 3, 7, 'run', ['friends', 'extra:coach']),
  football_couch:       s('Shouting at the screen', 'home/living_room',  6, 3, 8, 'cheer', ['friend']),
  tennis_wall:          s('Losing to a wall',       'park',              3, 2, 5, 'exercise', [], DRY),
  tennis_match:         s('Second serve',           'stadium',           6, 3, 9, 'exercise', ['friend', 'extra:athlete'], DRY),
  tennis_doubles:       s('Doubles, indoors',       'school/gym',        4, 3, 7, 'exercise', ['friends', 'extra:coach']),
  tennis_strings:       s('Listening to the strings', 'home/living_room', 1, 1, 3, 'sit_work'),
  surf_carry:           s('Board under the arm',    'beach',             6, 3, 10, 'carry', ['extra:surfer'], DRY),
  surf_flat_sea:        s('Flat sea, high hopes',   'beach',             5, 2, 8, 'sit', ['extra:surfer', 'extra:surfer'], DRY),
  surf_wax:             s('Coconut wax',            'home/hallway',      2, 1, 3, 'clean'),
  surf_carpet:          s('Surfing the carpet',     'home/living_room',  1, 1, 3, 'skate'),
  hike_yellow_marks:    s('Follow the yellow marks', 'forest',           8, 4, 12, 'walk', ['friend', 'extra:hiker'], DRY),
  hike_ridge:           s('Above the clouds',       'mountain',          10, 6, 16, 'walk', ['extra:hiker', 'friend'], DRY),
  hike_stile:           s('Sandwich on a stile',    'countryside',       5, 3, 8, 'sit_eat', ['extra:hiker'], DRY),
  hike_map:             s('Planning with a pencil', 'home/dining_room',  2, 1, 4, 'sit_write'),
  hike_boots:           s('Breaking in the boots',  'home/hallway',      1, 1, 3, 'walk'),
  bird_hide:            s('Nobody move',            'lake',              6, 3, 10, 'telescope', ['extra:birdwatcher'], DRY),
  bird_window:          s('A robin, logged',        'home/living_room',  2, 1, 4, 'telescope'),
  bird_dawn:            s('Dawn chorus',            'river',             5, 3, 8, 'telescope', ['extra:birdwatcher'], DRY),
  bird_dispute:         s('A dispute about a finch', 'community_hall',   4, 3, 6, 'talk', ['extra:birdwatcher', 'extra:elder']),
  astro_yard:           s('Saturn, if you squint',  'home/yard',         3, 1, 6, 'telescope', [], CLEAR),
  astro_club:           s('Queue for the big lens', 'observatory',       5, 3, 8, 'telescope', ['extra:astronomer', 'extra:student']),
  astro_charts:         s('Marking the chart',      'home/desk',         2, 1, 5, 'sit_write'),
  astro_balcony:        s('City stars: four',       'home/balcony',      2, 1, 4, 'telescope', [], CLEAR),
  bee_hive:             s('Checking the hive',      'allotment',         4, 2, 7, 'garden', ['extra:beekeeper'], DRY),
  bee_yard:             s('Telling the bees',       'home/yard',         2, 1, 4, 'garden', [], DRY),
  bee_honey:            s('Eleven jars',            'home/kitchen',      4, 2, 6, 'cook'),
  bee_chapter_one:      s('Chapter one: do not run', 'home/desk',        2, 1, 4, 'sit_read'),
  bee_market:           s('Honey, cash only',       'market',            6, 3, 9, 'talk', ['extra:market_seller', 'extra:elder']),
  pot_wheel:            s('Centring',               'pottery_studio',    5, 3, 8, 'pottery', ['extra:potter']),
  pot_collapse:         s('No longer a vase',       'pottery_studio',    4, 2, 6, 'pottery', ['extra:potter', 'extra:adult']),
  pot_glaze:            s('Choosing between two blues', 'home/living_room', 2, 1, 4, 'paint'),
  pot_bowls:            s('Everyone gets a bowl',   'home/dining_room',  4, 2, 6, 'talk', ['friends']),
  knit_sofa:            s('Knit two, lose one',     'home/living_room',  3, 1, 6, 'knit'),
  knit_circle:          s('Knitting circle',        'community_hall',    5, 3, 7, 'knit', ['extra:knitter', 'extra:elder']),
  knit_three_sleeves:   s('A sweater with three sleeves', 'home/bedroom', 3, 1, 5, 'knit'),
  knit_wool:            s('The right grey',         'market',            2, 1, 4, 'think', ['extra:market_seller']),
  sew_machine:          s('Straight seams',         'home/hobby_room',   4, 2, 7, 'sit_work'),
  sew_hem:              s('Taking up a hem',        'home/bedroom',      2, 1, 4, 'knit'),
  sew_fitting:          s('Pins. Hold still',       'home/living_room',  3, 1, 5, 'knit', ['friend']),
  sew_repair_cafe:      s('Repair café',            'community_hall',    5, 3, 7, 'sit_work', ['extra:adult', 'extra:elder']),
  trains_timetable:     s('The 8:15 to the sofa',   'home/basement',     5, 2, 9, 'sit_play'),
  trains_carpet:        s('Track across the carpet', 'home/living_room', 3, 1, 6, 'sit_play'),
  trains_forest:        s('A forest of sponge',     'home/desk',         3, 1, 6, 'paint'),
  trains_society:       s('The society meets',      'community_hall',    5, 3, 7, 'talk', ['extra:elder', 'extra:elder']),
  trains_numbers:       s('Writing down numbers',   'train_station',     4, 2, 7, 'write', ['extra:tourist']),
  bake_starter:         s('Feeding the starter',    'home/kitchen',      2, 1, 3, 'cook'),
  bake_sank:            s('It sank in the middle',  'home/kitchen',      4, 2, 6, 'cook'),
  bake_three_tiers:     s('Three tiers, one elbow', 'home/kitchen',      5, 3, 8, 'cook'),
  bake_next_door:       s('A tin for next door',    'neighborhood',      1, 1, 2, 'carry', ['extra:elder']),
  bake_with_baker:      s('Lessons at the oven',    'bakery',            5, 3, 7, 'cook', ['extra:baker']),
  piano_scales:         s('Scales',                 'home/living_room',  2, 1, 4, 'piano'),
  piano_lamp:           s('Playing with one lamp on', 'home/living_room', 3, 1, 5, 'piano'),
  piano_lesson:         s('Again from bar nine',    'music_room',        3, 2, 5, 'piano', ['extra:teacher']),
  piano_recital:        s('A recital for eleven people', 'theatre',      5, 3, 7, 'piano', ['extra:musician', 'extra:elder']),
  sing_shower:          s('Good acoustics',         'home/bathroom',     1, 1, 2, 'sing'),
  sing_choir:           s('Choir night',            'chapel',            5, 3, 7, 'sing', ['extra:singer', 'extra:singer', 'extra:elder']),
  sing_karaoke:         s('Song number 4417',       'karaoke',           5, 3, 8, 'sing', ['friends']),
  sing_lesson:          s('Breathing from below',   'music_room',        3, 2, 5, 'sing', ['extra:singer']),
  theatre_lines:        s('Learning lines',         'home/bedroom',      3, 1, 5, 'talk'),
  theatre_rehearsal:    s('Enter, stage left',      'theatre',           6, 3, 9, 'talk', ['extra:director_man', 'extra:dancer']),
  theatre_third_tree:   s('Third tree from the left', 'theatre',         5, 3, 7, 'idle', ['extra:director_man', 'extra:adult']),
  theatre_curtain:      s('Row six is coughing',    'theatre',           6, 4, 8, 'bow', ['extra:dancer', 'extra:musician']),
  write_chapter_two:    s('Chapter two, again',     'home/desk',         4, 2, 7, 'sit_write'),
  write_cafe_notes:     s('Notebook, cold coffee',  'cafe',              4, 2, 7, 'sit_write', ['extra:barista']),
  write_group:          s('Kind remarks only',      'library',           4, 3, 6, 'talk', ['extra:student', 'extra:elder']),
  write_one_sentence:   s('One good sentence',      'home/kitchen',      2, 1, 4, 'sit_write'),
  collect_sorting:      s('Sorting by year',        'home/desk',         3, 1, 6, 'sit_work'),
  collect_market:       s('Table eleven, under the lamp', 'market',      4, 2, 7, 'think', ['extra:market_seller']),
  collect_swap:         s('Two for one, both chipped', 'community_hall', 5, 3, 7, 'talk', ['extra:adult', 'extra:elder']),
  collect_lecture:      s('Explaining the collection', 'home/living_room', 3, 1, 5, 'talk', ['friend']),
  magic_coin:           s('The coin falls out',     'home/bedroom',      2, 1, 4, 'juggle'),
  magic_cards:          s('Pick a card. Another one', 'home/living_room', 2, 1, 4, 'juggle', ['friend']),
  magic_square:         s('A hat on the ground',    'city_square',       4, 2, 7, 'juggle', ['extra:child', 'extra:tourist'], DRY),
  magic_party:          s('The rabbit is late',     'community_hall',    4, 3, 6, 'juggle', ['extra:child', 'extra:child', 'extra:adult']),
  moto_chrome:          s('Chrome',                 'home/garage',       3, 1, 5, 'clean'),
  moto_parts:           s('Parts on newspaper',     'home/living_room',  3, 1, 5, 'hammer'),
  moto_viewpoint:       s('Stopped for the view',   'countryside',       6, 3, 10, 'idle', ['friend'], DRY),
  moto_meet:            s('Twelve engines, one thermos', 'gas_station',  4, 2, 6, 'talk', ['friends', 'extra:punk'], DRY),
  moto_specialist:      s('Somebody who knows',     'mechanic',          3, 2, 5, 'talk', ['extra:mechanic']),

  // ── Weather ───────────────────────────────────────────────────────────────
  storm_window:         s('Counting after the flash', 'home/living_room', 2, 1, 4, 'think', [], STORM),
  storm_unplug:         s('Unplugging everything',  'home/hallway',      1, 1, 1, 'idle', [], STORM),
  storm_pet:            s('Somebody is under the table', 'home/kitchen', 1, 1, 3, 'bow', ['pet'], STORM),
  storm_big_bed:        s('Everyone in one bed',    'home/bedroom',      2, 1, 4, 'hug', ['children', 'spouse'], STORM),
  storm_closer:         s('Is it closer now?',      'home/children_room', 2, 1, 4, 'sit', ['parent'], STORM),
  rain_umbrella_two:    s('One umbrella, two opinions', 'neighborhood',  1, 1, 3, 'umbrella', ['spouse'], RAIN),
  rain_walk:            s('Out in it anyway',       'neighborhood',      2, 1, 3, 'umbrella', [], RAIN),
  rain_bus_stop:        s('The bus is a rumour',    'street',            1, 1, 3, 'umbrella', ['extra:elder', 'extra:student'], RAIN),
  rain_drip:            s('A bucket under the drip', 'home/attic',       1, 1, 2, 'carry', [], RAIN),
  rain_laundry:         s('Rescuing the washing',   'home/balcony',      1, 1, 1, 'carry', [], RAIN),
  rain_boots:           s('Boots, finally',         'neighborhood',      2, 1, 4, 'run', ['parent'], RAIN),
  rain_race:            s('Racing raindrops',       'home/living_room',  1, 1, 3, 'think', [], RAIN),
  snow_sticking:        s('It is sticking',         'home/living_room',  1, 1, 2, 'think', [], SNOWING),
  snow_truce:           s('Truce, then not',        'home/yard',         3, 1, 5, 'cheer', ['children', 'spouse'], SNOWY),
  snow_battle:          s('Ammunition behind the hedge', 'home/yard',    3, 1, 5, 'run', ['sibling', 'extra:child'], SNOWY),
  snow_angel:           s('An angel, with hood',    'home/yard',         1, 1, 2, 'lie', [], SNOWY),
  snow_windscreen:      s('Scraping the windscreen', 'neighborhood',     1, 1, 2, 'clean', [], SNOWY),
  snow_quiet:           s('The quiet after snow',   'neighborhood',      2, 1, 4, 'walk', [], SNOWY),
  ice_penguin:          s('Walking like a penguin', 'street',            1, 1, 3, 'walk', ['extra:elder', 'extra:postman'], COLD),
  ice_salt:             s('Salt on the steps',      'neighborhood',      1, 1, 2, 'sweep', [], COLD),
  ice_rink_friends:     s('Holding the rail',       'ice_rink',          5, 3, 7, 'skate', ['friends']),
  ice_rink_children:    s('Overtaken by a five-year-old', 'ice_rink',    5, 3, 7, 'skate', ['children']),
  ice_rink_parent:      s('Falling, politely',      'ice_rink',          4, 3, 6, 'skate', ['parent', 'extra:child']),
  cold_cocoa:           s('Cocoa, both hands',      'home/kitchen',      1, 1, 2, 'sit_drink', [], COLD),
  cold_blanket:         s('One blanket for everyone', 'home/living_room', 3, 1, 5, 'sit_drink', ['spouse', 'children', 'parents'], COLD),
  hot_fan:              s('In front of the fan',    'home/living_room',  2, 1, 4, 'sit', [], HOT),
  hot_fridge:           s('Standing at the open fridge', 'home/kitchen', 1, 1, 1, 'think', [], HOT),
  hot_paddling:         s('Feet in the paddling pool', 'home/yard',      3, 1, 5, 'sit', ['children'], HOT_DRY),
  hot_sprinkler:        s('Through the sprinkler',  'home/yard',         3, 1, 5, 'run', ['sibling'], HOT_DRY),
  hot_melting:          s('It is melting',          'city_square',       2, 1, 4, 'sit_eat', ['friend'], HOT_DRY),
  hot_night:            s('Too warm to sleep',      'home/balcony',      2, 1, 4, 'idle', [], { needs: 'balmy' }),
  fog_street:           s('The street ends early',  'neighborhood',      2, 1, 3, 'walk', [], FOG),
  fog_window:           s('The neighbours are gone', 'home/living_room', 1, 1, 3, 'think', [], FOG),
  wind_kite:            s('A kite, briefly',        'park',              3, 2, 5, 'run', ['parent'], { weatherSafe: false, needs: 'windy' }),
  wind_kite_children:   s('Who let go of the string', 'park',            3, 2, 5, 'run', ['children'], { weatherSafe: false, needs: 'windy' }),
  wind_bin:             s('Chasing the bin',        'neighborhood',      1, 1, 1, 'run', [], { needs: 'windy' }),
  spring_coats_open:    s('Coats open',             'park',              3, 2, 6, 'walk', ['extra:elder', 'extra:jogger'], WARM),
  spring_windows:       s('Every window open',      'home/living_room',  2, 1, 4, 'sweep', [], WARM),
  spring_blossom:       s('Under the blossom',      'park',              3, 2, 6, 'sit', ['spouse'], DRY),
  autumn_leaf_pile:     s('Into the pile',          'home/yard',         2, 1, 4, 'cheer', ['sibling'], DRY),
  autumn_chestnuts:     s('Pockets full of chestnuts', 'park',           3, 2, 5, 'bow', ['parent'], DRY),
  autumn_mushrooms:     s('Probably edible',        'forest',            5, 3, 9, 'walk', ['friend'], DRY),
  autumn_early_dark:    s('Dark before dinner',     'home/living_room',  1, 1, 3, 'think'),
  winter_lights:        s('Untangling the lights',  'home/living_room',  2, 1, 4, 'sit_work'),
  summer_watermelon:    s('Seeds over the fence',   'home/yard',         2, 1, 3, 'sit_eat', ['spouse', 'children', 'sibling'], WARM),
  summer_late_light:    s('Still light',            'home/balcony',      2, 1, 4, 'sit_drink', ['spouse'], WARM),

  // ── Food ──────────────────────────────────────────────────────────────────
  market_saturday:      s('Saturday market',        'market',            4, 2, 6, 'walk', ['extra:market_seller', 'extra:elder']),
  market_cheese:        s('Arguing about cheese',   'market',            3, 2, 5, 'talk', ['spouse', 'extra:market_seller']),
  market_cherry:        s('A cherry, for free',     'market',            3, 2, 5, 'wave', ['parent', 'extra:market_seller']),
  bakery_dawn:          s('Still warm',             'bakery',            1, 1, 2, 'idle', ['extra:baker']),
  bakery_queue:         s('The Sunday queue',       'bakery',            2, 1, 3, 'talk', ['extra:elder', 'extra:baker']),
  bakery_glass:         s('Nose against the glass', 'bakery',            2, 1, 3, 'wave', ['parent', 'extra:baker']),
  cook_with_child:      s('Flour on the ceiling',   'home/kitchen',      3, 2, 5, 'cook', ['child']),
  leftovers_midnight:   s('Cold pasta, no plate',   'home/kitchen',      1, 1, 2, 'sit_eat'),
  cook_soup_pot:        s('Soup for three days',    'home/kitchen',      3, 2, 5, 'cook'),
  cook_jam:             s('Jam, eleven minutes too long', 'home/kitchen', 4, 2, 6, 'cook'),
  toast_dinner:         s('Toast counts',           'home/kitchen',      1, 1, 2, 'sit_eat'),
  tea_balcony:          s('Tea with the pigeons',   'home/balcony',      1, 1, 3, 'sit_drink', [], DRY),
  restaurant_alone:     s('Table for one',          'restaurant',        4, 3, 6, 'sit_eat', ['extra:waiter']),
  street_food:          s('Something on a stick',   'city_square',       2, 1, 4, 'sit_eat', ['extra:street_performer', 'extra:market_seller'], DRY),
  cafe_brunch:          s('Breakfast at noon',      'cafe',              4, 2, 6, 'sit_eat', ['friends', 'extra:barista']),
  delivery_bell:        s('The bell, the bag',      'home/hallway',      1, 1, 1, 'carry', ['extra:delivery_rider']),
  spice_shelf:          s('Three jars of cumin',    'home/kitchen',      1, 1, 3, 'clean'),
  recipe_handwriting:   s('Somebody else\'s handwriting', 'home/kitchen', 3, 1, 5, 'cook'),
  ice_cream_van:        s('The van with the song',  'neighborhood',      1, 1, 2, 'wave', ['extra:market_seller', 'extra:child'], WARM),
  good_biscuits:        s('The good biscuits',      'home/kitchen',      1, 1, 2, 'sit_drink'),

  // ── Errands ───────────────────────────────────────────────────────────────
  laundromat_spin:      s('Watching it spin',       'laundromat',        4, 2, 6, 'sit_read', ['extra:adult']),
  laundromat_socks:     s('Thirteen socks',         'laundromat',        3, 2, 5, 'clean', ['extra:student', 'extra:elder']),
  post_office_queue:    s('Number eighty-one',      'post_office',       2, 1, 4, 'idle', ['extra:postman', 'extra:elder']),
  post_office_parcel:   s('Too much tape',          'post_office',       1, 1, 3, 'carry', ['extra:postman']),
  barber_trim:          s('Just the sides',         'barber',            2, 1, 4, 'sit', ['extra:barber']),
  barber_child:         s('Both ears still there',  'barber',            2, 1, 3, 'sit', ['extra:barber', 'parent']),
  dentist_checkup:      s('Open wide',              'dentist',           2, 1, 4, 'lie', ['extra:dentist']),
  dentist_child:        s('A sticker for bravery',  'dentist',           2, 1, 3, 'lie', ['extra:dentist', 'parent']),
  vet_visit:            s('It knows where we are',  'vet',               2, 2, 4, 'bow', ['pet', 'extra:vet']),
  library_overdue:      s('Eleven days overdue',    'library',           2, 1, 4, 'talk', ['extra:librarian']),
  library_afternoon:    s('The quiet table',        'library',           4, 2, 7, 'sit_read', ['extra:librarian', 'extra:student']),
  library_story_hour:   s('Story hour',             'library',           3, 2, 4, 'sit', ['extra:librarian', 'parent', 'extra:child']),
  polling_vote:         s('Behind the curtain',     'polling_station',   2, 1, 3, 'write', ['extra:elder', 'extra:adult']),
  mechanic_noise:       s('That noise it makes',    'mechanic',          2, 1, 4, 'talk', ['extra:mechanic']),
  recycling:            s('Glass, paper, other',    'neighborhood',      1, 1, 2, 'carry'),

  // ── Around town and past the last bus stop ────────────────────────────────
  square_pigeons:       s('Pigeons and opinions',   'city_square',       3, 1, 5, 'sit', ['extra:elder', 'extra:tourist'], DRY),
  square_silver:        s('A man painted silver',   'city_square',       2, 1, 3, 'idle', ['extra:street_performer', 'extra:child'], DRY),
  aquarium_ray:         s('Nose to nose with a ray', 'aquarium',         5, 3, 7, 'think', ['extra:tourist']),
  aquarium_children:    s('Which one is the boss?', 'aquarium',          5, 3, 7, 'wave', ['children']),
  aquarium_family:      s('The slow fish',          'aquarium',          5, 3, 7, 'wave', ['parents', 'sibling']),
  observatory_visit:    s('Everyone whispers',      'observatory',       4, 3, 6, 'telescope', ['extra:astronomer', 'extra:tourist']),
  bowling_friends:      s('Gutter, again',          'bowling',           6, 3, 8, 'bowl', ['friends']),
  bowling_family:       s('With the barriers up',   'bowling',           5, 3, 7, 'bowl', ['children', 'spouse']),
  bowling_child:        s('Both hands',             'bowling',           4, 3, 6, 'bowl', ['parents', 'sibling']),
  karaoke_friends:      s('Who chose this song?',   'karaoke',           6, 3, 8, 'sing', ['friends', 'extra:singer']),
  nightclub_night:      s('Too loud to talk',       'nightclub',         7, 4, 9, 'dance', ['friends', 'extra:dj', 'extra:goth']),
  theatre_evening:      s('Row six, knees sideways', 'theatre',          7, 5, 9, 'sit', ['spouse', 'extra:elder']),
  pier_walk:            s('To the end and back',    'pier',              3, 2, 6, 'walk', ['extra:fisherman', 'extra:tourist'], DRY),
  harbour_names:        s('Reading the names on boats', 'harbour',       3, 2, 6, 'idle', ['extra:sailor'], DRY),
  river_feet:           s('Feet in the river',      'river',             4, 2, 7, 'sit', ['spouse', 'friend'], WARM),
  boat_stood_up:        s('Somebody stood up',      'boat',              5, 3, 8, 'sit', ['friend', 'extra:sailor'], WARM),
  lighthouse_walk:      s('Walk to the lighthouse', 'lighthouse',        5, 3, 8, 'walk', ['extra:tourist'], DRY),
  countryside_walk:     s('Past the last bus stop', 'countryside',       6, 3, 9, 'walk', ['spouse', 'extra:farmer'], DRY),
  hot_spring_steam:     s('Steam and strangers',    'hot_spring',        5, 3, 7, 'sit', ['extra:adult', 'extra:elder']),
  bike_bells:           s('Bells and apologies',    'bike_path',         4, 2, 6, 'cycle', ['extra:cyclist', 'extra:jogger'], DRY),
  bike_family:          s('A line of bicycles',     'bike_path',         4, 2, 7, 'cycle', ['children', 'spouse'], DRY),
  slow_train:           s('The slow train, for fun', 'train',            5, 3, 8, 'sit', ['extra:tourist', 'extra:elder']),
  climbing_try:         s('A colleague suggested this', 'climbing_gym',  4, 3, 6, 'climb', ['coworker', 'extra:coach']),

  // ── Small quiet moments ───────────────────────────────────────────────────
  hallway_keys:         s('Where are the keys',     'home/hallway',      1, 1, 1, 'think'),
  hallway_mail:         s('Bills and one postcard', 'home/hallway',      1, 1, 1, 'idle'),
  hallway_bulb:         s('One bulb, three chairs', 'home/hallway',      1, 1, 2, 'hammer'),
  laundry_hum:          s('The machine hums',       'home/laundry',      2, 1, 3, 'clean'),
  laundry_ironing:      s('Ironing with the radio on', 'home/laundry',   2, 1, 4, 'clean'),
  basement_why:         s('What did I come down for?', 'home/basement',  1, 1, 2, 'think'),
  basement_shelves:     s('Labelled "various"',     'home/basement',     3, 1, 5, 'carry'),
  balcony_street:       s('The street, at this hour', 'home/balcony',    1, 1, 3, 'idle'),
  hobby_room_tidy:      s('Tidying the good room',  'home/hobby_room',   2, 1, 4, 'sweep'),
  window_across:        s('The light across the street', 'home/bedroom', 1, 1, 2, 'think'),
  dust_in_light:        s('Dust in the light',      'home/living_room',  1, 1, 2, 'think'),
  old_sweater:          s('Smells like another house', 'home/bedroom',   1, 1, 2, 'think'),
  radio_song:           s('They still play this one', 'home/kitchen',    1, 1, 2, 'dance'),
  // Something from long ago comes back (stories.js): the label is what they think of.
  relive_window:        s('Something from long ago', 'home/living_room', 2, 1, 3, 'think'),
  relive_cup:           s('Something from long ago', 'home/kitchen',     1, 1, 2, 'sit_drink'),
  relive_bed:           s('Something from long ago', 'home/bedroom',     1, 1, 2, 'sit'),
  relive_bench:         s('Something from long ago', 'park',             2, 1, 3, 'sit', [], DRY),
  fern_talk:            s('Talking to the fern',    'home/living_room',  1, 1, 1, 'talk'),
  crossword:            s('Seven across',           'home/kitchen',      2, 1, 4, 'sit_write'),
  list_of_lists:        s('A list of lists',        'home/desk',         1, 1, 3, 'sit_write'),
  loud_clock:           s('The clock is louder on Sundays', 'home/living_room', 1, 1, 3, 'sit'),
  diary:                s('Three lines a day',      'home/bedroom',      1, 1, 2, 'sit_write'),
  jigsaw:               s('One piece missing',      'home/dining_room',  4, 2, 7, 'sit_play'),
  sew_button:           s('A button, reattached',   'home/bedroom',      1, 1, 2, 'knit'),
  not_sleeping:         s('Not asleep, just resting', 'home/living_room', 2, 1, 4, 'lie'),
  sunday_call:          s('The Sunday call',        'home/living_room',  2, 1, 3, 'phone'),
  video_call:           s('You are on mute',        'home/desk',         2, 1, 3, 'talk'),
  just_looking:         s('Flights, just looking',  'home/desk',         2, 1, 3, 'sit_work'),
  slow_dance:           s('Slow dance, kitchen tiles', 'home/kitchen',   1, 1, 2, 'dance', ['spouse']),
  reading_side_by_side: s('Reading, side by side',  'home/bedroom',      2, 1, 4, 'sit_read', ['spouse']),
  whose_turn:           s('Whose turn is the bathroom', 'home/bathroom', 1, 1, 2, 'clean', ['spouse']),
  sofa_wine:            s('One glass, two straws',  'home/living_room',  2, 1, 4, 'sit_drink', ['spouse']),
  nobody_home:          s('Nobody home for one hour', 'home/living_room', 2, 1, 4, 'lie'),

  // ── Neighbours ────────────────────────────────────────────────────────────
  neighbour_fence:      s('Over the fence',         'home/yard',         2, 1, 3, 'talk', ['extra:elder'], DRY),
  neighbour_sugar:      s('Half a cup of sugar',    'home/hallway',      1, 1, 2, 'talk', ['extra:adult']),
  neighbour_stairs:     s('Between the second and third floor', 'home/hallway', 1, 1, 2, 'talk', ['extra:elder']),
  neighbour_wall:       s('Through the wall, a trumpet', 'home/bedroom', 1, 1, 2, 'think'),
  neighbour_cat:        s('Not our cat',            'home/yard',         1, 1, 2, 'bow', [], DRY),
  neighbour_ball:       s('Can we have our ball back', 'home/yard',      1, 1, 1, 'wave', ['extra:child', 'extra:child'], DRY),
  neighbour_plants:     s('Watering for next door', 'friend_home',       1, 1, 2, 'garden'),

  // ── Pets ──────────────────────────────────────────────────────────────────
  pet_bath:             s('Nobody enjoys this',     'home/bathroom',     2, 1, 3, 'clean', ['pet']),
  pet_lap:              s('Cannot move, sorry',     'home/living_room',  3, 1, 5, 'sit_read', ['pet']),
  pet_brush:            s('Enough hair for a second one', 'home/hallway', 1, 1, 2, 'sweep', ['pet']),
  pet_trick:            s('Sit. Sit. Sit',          'home/yard',         2, 1, 3, 'talk', ['pet'], DRY),
  pet_supper:           s('Already fed, allegedly', 'home/kitchen',      1, 1, 1, 'idle', ['pet']),
  pet_secrets:          s('Telling the pet everything', 'home/children_room', 2, 1, 4, 'hug', ['pet']),
  dog_park:             s('Names of dogs, not owners', 'park',           4, 2, 6, 'talk', ['pet', 'extra:adult'], DRY),
  dog_beach:            s('A stick, thrown forever', 'beach',            4, 2, 6, 'wave', ['pet'], DRY),

  // ── Babies ────────────────────────────────────────────────────────────────
  baby_peekaboo:        s('Where did you go?',      'home/living_room',  1, 1, 2, 'sit', ['parent']),
  baby_hands:           s('Discovering hands',      'home/nursery',      1, 1, 3, 'lie'),
  baby_wall_light:      s('Light on the wall',      'home/nursery',      1, 1, 3, 'lie'),
  baby_carried:         s('Carried round the kitchen', 'home/kitchen',   1, 1, 3, 'sit', ['parent']),
  baby_music_box:       s('The same eleven notes',  'home/nursery',      1, 1, 2, 'lie'),
  baby_teething:        s('A tooth is coming',      'home/living_room',  1, 1, 3, 'cry', ['parent']),
  baby_carrots:         s('Carrots, everywhere',    'home/kitchen',      1, 1, 2, 'sit_eat', ['parent']),
  baby_mirror:          s('Who is that?',           'home/bedroom',      1, 1, 2, 'sit', ['parent']),
  baby_pet:             s('Nose to nose',           'home/living_room',  1, 1, 2, 'crawl', ['pet', 'parent']),
  baby_basket:          s('In the laundry basket',  'home/bedroom',      1, 1, 2, 'sit', ['parent']),
  baby_blanket_grass:   s('Blanket on the grass',   'home/yard',         2, 1, 4, 'crawl', ['parent'], WARM),
  baby_sibling_hold:    s('Held, very carefully',   'home/living_room',  1, 1, 2, 'sit', ['sibling', 'parent']),
  baby_sofa_edge:       s('Holding on to the sofa', 'home/living_room',  1, 1, 3, 'idle', ['parent']),
  baby_speech:          s('A long speech',          'home/nursery',      1, 1, 2, 'sit', ['parent']),
  baby_hiccups:         s('Hiccups',                'home/nursery',      1, 1, 1, 'sit', ['parent']),
  baby_phone_call:      s('Grandma, on the small screen', 'home/kitchen', 1, 1, 2, 'sit', ['parent']),
  baby_rain:            s('What is that sound?',    'home/nursery',      1, 1, 2, 'lie', ['parent'], RAIN),
  baby_cafe:            s('Asleep under the table', 'cafe',              3, 2, 4, 'sleep', ['parent', 'extra:barista']),
  baby_supermarket:     s('Smiled at by strangers', 'supermarket',       3, 2, 4, 'sit', ['parent', 'extra:elder']),
  baby_swimming:        s('Baby swimming',          'swimming_pool',     2, 2, 4, 'wave', ['parent', 'extra:coach']),
  baby_rhymes:          s('Rhyme time',             'library',           3, 2, 4, 'sit', ['parent', 'extra:librarian']),
  baby_first_duck:      s('First duck',             'lake',              3, 2, 5, 'sit', ['parents'], DRY),
  baby_market:          s('Everyone says hello',    'market',            3, 2, 4, 'sit', ['parent', 'extra:market_seller']),
  baby_car_nap:         s('Round the block until asleep', 'car',         2, 1, 3, 'sleep', ['parent']),
  stroller_ride:        s('Pushed through town',    'street',            1, 1, 3, 'sit', ['parent'], DRY),

  // ── Toddlers, and day care ────────────────────────────────────────────────
  toddler_why:          s('Why?',                   'home/kitchen',      1, 1, 2, 'talk', ['parent']),
  toddler_shoes:        s('Left shoe, right foot',  'home/hallway',      1, 1, 2, 'sit', ['parent']),
  toddler_box:          s('Better than the toy',    'home/living_room',  2, 1, 4, 'sit_play'),
  toddler_wall_art:     s('On the wall, too',       'home/living_room',  2, 1, 3, 'paint', ['parent']),
  toddler_stairs:       s('Up the stairs, forever', 'home/hallway',      1, 1, 3, 'crawl', ['parent']),
  toddler_broom:        s('Helping with the broom', 'home/kitchen',      1, 1, 3, 'sweep', ['parent']),
  toddler_wrong_cup:    s('The wrong cup',          'home/kitchen',      1, 1, 2, 'cry', ['parent']),
  toddler_dance:        s('Dancing with both knees', 'home/living_room', 1, 1, 2, 'dance', ['parents']),
  toddler_banana_phone: s('Calling on a banana',    'home/living_room',  1, 1, 2, 'phone'),
  toddler_hiding:       s('Hiding, badly',          'home/bedroom',      1, 1, 2, 'bow', ['parent']),
  toddler_sand_lunch:   s('Eating sand',            'home/yard',         2, 1, 4, 'sit_play', ['parent'], DRY),
  toddler_gently:       s('Gently. Gently',         'home/living_room',  1, 1, 2, 'sit', ['pet', 'parent']),
  toddler_same_book:    s('The same book',          'home/living_room',  1, 1, 3, 'sit_read', ['parent']),
  toddler_potty:        s('Sitting, waiting, nothing', 'home/bathroom',  1, 1, 2, 'sit', ['parent']),
  toddler_layers:       s('Too many layers',        'home/yard',         1, 1, 3, 'idle', ['parent'], SNOWY),
  toddler_nursery_song: s('All the gestures',       'home/living_room',  1, 1, 2, 'sing', ['parent']),
  toddler_sandpit:      s('Whose bucket',           'park',              4, 2, 6, 'sit_play', ['parent', 'extra:toddler'], DRY),
  toddler_slide:        s('Again',                  'park',              3, 2, 5, 'cheer', ['parent'], DRY),
  toddler_trains:       s('Waving at trains',       'train_station',     2, 1, 4, 'wave', ['parent']),
  toddler_firetruck:    s('The big red one',        'fire_station',      2, 2, 4, 'wave', ['extra:firefighter', 'parent']),
  daycare_goodbye:      s('Not letting go of the leg', 'daycare',        1, 1, 1, 'cry', ['parent', 'extra:teacher']),
  daycare_blocks:       s('Taller than the teacher', 'daycare',          3, 1, 5, 'sit_play', ['extra:toddler', 'extra:teacher']),
  daycare_paint:        s('Handprints',             'daycare',           3, 1, 4, 'paint', ['extra:teacher', 'extra:toddler']),
  daycare_song:         s('The song about the bus', 'daycare',           2, 1, 3, 'sing', ['extra:teacher', 'extra:toddler', 'extra:toddler']),
  daycare_lunch:        s('Peas, counted',          'daycare',           2, 1, 3, 'sit_eat', ['extra:toddler', 'extra:teacher']),
  daycare_nap:          s('Small mats, small shoes', 'daycare',          5, 2, 7, 'sleep', ['extra:toddler', 'extra:toddler']),
  daycare_dressup:      s('A crown and a fire helmet', 'daycare',        2, 1, 4, 'cheer', ['extra:child', 'extra:toddler']),
  daycare_window:       s('Is that our car?',       'daycare',           1, 1, 2, 'think', ['extra:teacher']),

  // ── Children ──────────────────────────────────────────────────────────────
  treehouse_password:   s('Password required',      'home/treehouse',    4, 2, 7, 'talk', ['friend'], DRY),
  treehouse_lookout:    s('Enemy at the hedge',     'home/treehouse',    3, 1, 5, 'telescope', [], DRY),
  child_bricks:         s('Do not step there',      'home/children_room', 3, 1, 6, 'sit_play'),
  child_cape:           s('Cape day',               'home/bedroom',      1, 1, 3, 'cheer'),
  child_shadow_wolf:    s('A rabbit, or a wolf',    'home/children_room', 1, 1, 2, 'wave', ['parent']),
  child_marbles:        s('The blue one is not for sale', 'neighborhood', 3, 1, 5, 'sit_play', ['extra:child'], DRY),
  child_hide_seek:      s('Ready or not',           'home/hallway',      2, 1, 3, 'idle', ['sibling']),
  child_chalk:          s('Chalk to the corner',    'neighborhood',      2, 1, 4, 'exercise', ['extra:child'], DRY),
  child_planes:         s('Out of the window it goes', 'home/living_room', 1, 1, 3, 'wave'),
  child_dinosaurs:      s('Naming every dinosaur',  'home/children_room', 1, 1, 3, 'talk', ['parent']),
  child_ants:           s('Ants, observed',         'home/yard',         2, 1, 4, 'crawl', [], WARM),
  child_pocket_money:   s('Fifty cents, three sweets', 'store',          2, 1, 3, 'think', ['extra:shopkeeper', 'friend']),
  child_nothing_to_do:  s('Nothing to do',          'home/children_room', 1, 1, 3, 'lie'),
  child_ten_minutes:    s('Ten more minutes',       'home/living_room',  2, 1, 4, 'sit_play'),
  child_set_table:      s('Forks on the left',      'home/dining_room',  1, 1, 1, 'carry', ['parent']),
  child_goalposts:      s('Jackets for goalposts',  'park',              4, 2, 7, 'run', ['extra:child', 'extra:child', 'friend'], DRY),
  child_cinema:         s('Popcorn, mostly on the floor', 'cinema',      7, 5, 9, 'sit', ['parents', 'sibling']),
  child_music_lesson:   s('Recorder, forty minutes', 'music_room',       3, 2, 4, 'sing', ['extra:teacher']),
  child_swans:          s('Swans, mostly',          'dance_studio',      3, 2, 5, 'dance', ['extra:dancer', 'extra:child', 'extra:child']),
  child_beans:          s('Beans up borrowed sticks', 'allotment',    4, 2, 7, 'garden', ['grandparent'], DRY),
  child_patience:       s('Patience, says the grown-up', 'pier',         5, 3, 8, 'fish', ['grandparent'], DRY),
  child_climbing:       s('Higher than the grown-ups dare',  'climbing_gym',      4, 2, 6, 'climb', ['parent', 'extra:coach']),
  child_library:        s('Six books, the maximum', 'library',           3, 2, 5, 'sit_read', ['parent', 'extra:librarian']),
  child_bikes_family:   s('Wait for me',            'bike_path',         4, 2, 6, 'cycle', ['parents', 'sibling'], DRY),
  child_market_coin:    s('Trusted with the list',  'supermarket',       2, 1, 4, 'think', ['extra:shopkeeper', 'parent']),

  // ── In class ──────────────────────────────────────────────────────────────
  kindergarten_handprints: s('Handprints, with a date',   'school/classroom',  2, 1, 4, 'paint', ['extra:teacher', 'extra:child']),
  kindergarten_song:    s('The song with the gestures', 'school/classroom', 2, 1, 3, 'sing', ['extra:teacher', 'extra:child', 'extra:child']),
  kindergarten_tower:   s('Whose tower is it',      'school/classroom',  2, 1, 4, 'sit_play', ['extra:child', 'extra:child']),
  kindergarten_sunflower: s('Watering the sunflower', 'school/playground', 2, 1, 3, 'garden', ['extra:teacher', 'extra:child'], DRY),
  kindergarten_helmet:  s('A firefighter today',    'school/classroom',  2, 1, 3, 'cheer', ['extra:child', 'extra:child']),
  school_recorders:     s('Twenty recorders',       'school/stage',      3, 2, 4, 'sing', ['extra:teacher', 'extra:child', 'extra:child']),
  school_dictation:     s('Two Ls, one M',          'school/classroom',  2, 1, 4, 'sit_write', ['extra:teacher', 'extra:child']),
  school_hamster:       s('The class hamster',      'school/classroom',  1, 1, 2, 'think', ['extra:child', 'extra:child']),
  school_fire_drill:    s('Fire drill, no fire',    'school/playground', 1, 1, 2, 'idle', ['extra:teacher', 'extra:child', 'extra:child']),
  school_show_tell:     s('Show and tell',          'school/classroom',  2, 1, 3, 'talk', ['extra:teacher', 'extra:child', 'extra:child']),
  school_bean_cups:     s('Beans in cups',          'school/classroom',  2, 1, 3, 'garden', ['extra:teacher', 'extra:child']),
  school_daydream:      s('Out of the window',      'school/classroom',  2, 1, 3, 'think', ['extra:teacher', 'extra:child']),
  high_school_note:     s('A note, folded eight times', 'school/classroom', 1, 1, 2, 'sit_write', ['extra:teacher', 'extra:teen']),
  high_school_chemistry: s('It was supposed to be blue', 'school/classroom', 3, 2, 5, 'think', ['extra:teacher', 'extra:teen']),
  high_school_debate:   s('Against the motion',     'school/stage',      2, 1, 4, 'talk', ['extra:teacher', 'extra:teen', 'extra:teen']),
  high_school_band:     s('Brass section, flat',    'school/stage',      3, 2, 4, 'guitar', ['extra:teacher', 'extra:teen']),
  high_school_essay:    s('Two sides, no more',     'school/classroom',  3, 2, 5, 'sit_write', ['extra:teacher', 'extra:teen']),
  high_school_volleyball: s('Picked fourth',        'school/gym',        3, 2, 5, 'exercise', ['extra:coach', 'extra:teen', 'extra:teen']),
  high_school_window:   s('Three years left',       'school/classroom',  1, 1, 3, 'think', ['extra:teacher', 'extra:teen']),

  // ── Teenagers ─────────────────────────────────────────────────────────────
  teen_nearly_trick:    s('Nearly a trick',         'street',            4, 2, 6, 'skate', ['friend', 'extra:teen'], DRY),
  teen_last_stop:       s('To the last stop and back', 'transit',        4, 2, 6, 'sit', ['friend']),
  teen_diary_key:       s('Locked, with a key',     'home/children_room', 2, 1, 3, 'sit_write'),
  teen_hair_dye:        s('It said chestnut',       'home/bathroom',     2, 1, 3, 'sick'),
  teen_hoops:           s('Shooting hoops alone',   'home/yard',         2, 1, 4, 'exercise', [], DRY),
  teen_babysitting:     s('Babysitting next door',  'friend_home',       6, 4, 9, 'sit_play', ['extra:child', 'extra:toddler']),
  teen_skipping_stones: s('Stones across the water', 'river',            4, 2, 6, 'idle', ['friends'], DRY),
  teen_treehouse:       s('Too tall for it now',    'home/treehouse',    2, 1, 4, 'lie', [], DRY),
  teen_four_straws:     s('One cola, four straws',  'cafe',              4, 2, 6, 'sit_drink', ['friends', 'extra:barista']),
  teen_library:         s('Studying, technically',  'library',           4, 2, 7, 'sit_read', ['friend', 'extra:librarian']),
  teen_basement:        s('Low ceiling, loud music', 'home/basement',    4, 2, 7, 'sit_play', ['friends']),
  teen_pancakes:        s('Pancakes for dinner',    'home/kitchen',      2, 1, 3, 'cook'),
  teen_slow_walk:       s('Walking very slowly',    'park',              3, 2, 6, 'walk', ['partner'], DRY),
  teen_leaving_plan:    s('Planning to leave town', 'home/children_room', 2, 1, 4, 'lie'),
  teen_bowling:         s('Shoes someone else wore', 'bowling',          5, 3, 7, 'bowl', ['friends']),
  teen_paper_round:     s('Paper round',            'neighborhood',      2, 1, 3, 'cycle'),
  teen_square:          s('Sitting on the fountain', 'city_square',      4, 2, 6, 'sit', ['friends', 'extra:teen'], DRY),

  // ── Students ──────────────────────────────────────────────────────────────
  college_printer:      s('The printer, again',     'university/library', 1, 1, 2, 'think', ['extra:student']),
  college_group_work:   s('One of us did the work', 'university/library', 3, 2, 5, 'talk', ['extra:student', 'extra:student']),
  college_posters:      s('Putting up posters',     'university/hall',   1, 1, 3, 'hammer', ['extra:student']),
  college_microscope:   s('It moved',               'university/lab',    3, 2, 5, 'telescope', ['extra:scientist', 'extra:student']),
  college_lawn:         s('Reading on the lawn',    'park',              4, 2, 6, 'sit_read', ['extra:student'], WARM),
  college_essay:        s('Two thousand words by noon', 'university/library', 4, 2, 8, 'sit_write', ['extra:student']),
  dorm_labelled_milk:   s('Labelled milk',          'dorm/room',         1, 1, 2, 'think', ['extra:student']),
  dorm_call_home:       s('Everything is fine, really', 'dorm/room',     1, 1, 2, 'phone'),
  dorm_window:          s('Other people\'s windows', 'dorm/room',        1, 1, 2, 'think'),
  dorm_cards:           s('Playing for the top bunk', 'dorm/room',       2, 1, 4, 'sit_play', ['extra:student']),
  dorm_pushups:         s('Eleven push-ups',        'dorm/room',         1, 1, 2, 'exercise'),
  dorm_haircut:         s('A friend with scissors', 'dorm/room',         1, 1, 2, 'sit', ['extra:student']),

  // ── Parents ───────────────────────────────────────────────────────────────
  parent_sports_day:    s('Cheering for the wrong child', 'school/playground', 4, 2, 6, 'cheer', ['child', 'extra:teacher', 'extra:adult'], DRY),
  parent_evening:       s('Tiny chairs',            'school/classroom',  2, 1, 3, 'sit', ['extra:teacher']),
  parent_bench:         s('Coffee by the climbing frame', 'park',        4, 2, 6, 'sit_drink', ['children', 'extra:adult'], DRY),
  parent_barefoot:      s('Barefoot, one brick',    'home/children_room', 1, 1, 1, 'sick', ['child']),
  parent_everybody_shoes: s('Everybody, shoes',     'home/hallway',      1, 1, 1, 'talk', ['children']),
  parent_letting_go:    s('Letting go of the saddle', 'neighborhood',    2, 1, 4, 'run', ['child'], DRY),
  parent_closed_door:   s('Talking to a door',      'home/hallway',      1, 1, 2, 'talk', ['child']),
  parent_treehouse:     s('Not to any known plan',  'home/treehouse',    4, 2, 8, 'hammer', ['child'], DRY),
  parent_mitten:        s('One mitten missing',     'daycare',           1, 1, 2, 'hug', ['child', 'extra:teacher']),
  parent_stroller_laps: s('Stroller laps',          'neighborhood',      2, 1, 4, 'walk', ['child'], DRY),
  parent_shoulder:      s('Asleep on a shoulder',   'home/living_room',  2, 1, 4, 'hug', ['child']),
  parent_ballet:        s('Third swan from the right', 'dance_studio',   3, 2, 4, 'wave', ['child', 'extra:dancer']),

  // ── Later years ───────────────────────────────────────────────────────────
  elder_bench:          s('The bench with the view', 'park',             3, 2, 6, 'sit', ['extra:elder'], DRY),
  elder_radio:          s('Fixing the radio, again', 'home/desk',        3, 1, 5, 'sit_work'),
  elder_computer_class: s('Computers for beginners', 'library',          4, 3, 6, 'sit_work', ['extra:librarian', 'extra:elder']),
  elder_tea_dance:      s('Tea dance',              'community_hall',    5, 3, 7, 'dance', ['extra:elder', 'extra:musician']),
  elder_lunch_club:     s('Lunch club',             'community_hall',    4, 2, 6, 'sit_eat', ['extra:elder', 'extra:elder']),
  elder_water_class:    s('Water aerobics',         'swimming_pool',     3, 2, 5, 'exercise', ['extra:coach', 'extra:elder']),
  elder_zoo:            s('Older than the tortoise', 'zoo',              6, 4, 9, 'wave', ['grandchild']),
  elder_spoon:          s('Licking the spoon',      'home/kitchen',      3, 2, 5, 'cook', ['grandchild']),
  elder_pill_box:       s('Monday, Tuesday, Wednesday', 'home/kitchen',  1, 1, 1, 'sit_work'),
  elder_cards:          s('Four chairs, three players', 'home/dining_room', 4, 2, 6, 'sit_play', ['friends']),

  // ── Care home ─────────────────────────────────────────────────────────────
  care_knitting:        s('A scarf for nobody in particular', 'care_home', 3, 1, 5, 'knit', ['extra:elder']),
  care_crossword:       s('Four letters, a river',  'care_home',         2, 1, 4, 'sit_write'),
  care_radio:           s('The concert on the radio', 'care_home',       2, 1, 4, 'sit', ['extra:elder']),
  care_hairdresser:     s('Hairdresser on Thursdays', 'care_home',       2, 1, 3, 'sit', ['extra:barber', 'extra:elder']),
  care_tea_dance:       s('Shoes with proper heels', 'care_home',        3, 2, 5, 'dance', ['extra:elder', 'extra:musician']),
  care_all_verses:      s('Songs with all the verses', 'care_home',      2, 1, 4, 'sing', ['extra:elder', 'extra:singer']),
  care_watercolours:    s('Watercolours',           'care_home',         3, 1, 5, 'paint', ['extra:elder']),
  care_robin:           s('The same robin',         'care_home',         1, 1, 3, 'telescope'),
  care_letter:          s('A letter in good ink',   'care_home',         2, 1, 3, 'sit_write'),
  care_who_is_who:      s('Who is who',             'care_home',         2, 1, 3, 'talk', ['extra:nurse']),
  care_tea_at_three:    s('Tea at three',           'care_home',         1, 1, 2, 'sit_drink', ['extra:elder', 'extra:elder']),
  care_second_floor:    s('News from the second floor', 'care_home',     1, 1, 3, 'talk', ['extra:elder']),
  care_old_film:        s('A film they saw when it was new', 'care_home', 5, 3, 7, 'sit', ['extra:elder', 'extra:elder']),
  care_school_visit:    s('The children come to sing', 'care_home',      2, 2, 4, 'cheer', ['extra:child', 'extra:child', 'extra:teacher']),
  care_geraniums:       s('Geraniums',              'care_home',         1, 1, 2, 'garden'),
  care_dominoes:        s('Double six',             'care_home',         3, 1, 5, 'sit_play', ['extra:elder']),
  care_lounge_service:  s('Service in the lounge',  'care_home',         3, 2, 4, 'bow', ['extra:priest', 'extra:elder']),
  care_can_you_hear:    s('Can you hear me?',       'care_home',         1, 1, 2, 'phone'),
  care_corridor:        s('The length of the corridor', 'care_home',     1, 1, 2, 'walk', ['extra:nurse']),
  care_blood_pressure:  s('Blood pressure, fine',   'care_home',         1, 1, 1, 'sit', ['extra:doctor']),
  care_table_four:      s('Somebody new at table four', 'care_home',     2, 1, 3, 'talk', ['extra:elder']),
  care_corridor_light:  s('The corridor light',     'care_home',         1, 1, 2, 'think'),
  care_minibus_lake:    s('Minibus to the lake',    'lake',              4, 2, 6, 'sit', ['extra:nurse', 'extra:elder'], DRY),
  care_cake_in_town:    s('Cake in town',           'cafe',              3, 2, 5, 'sit_eat', ['children', 'extra:waiter']),

  // ── New ways to get there ─────────────────────────────────────────────────
  train_to_work:        s('Third carriage, left side', 'train',          3, 1, 5, 'sit', ['extra:office_worker', 'extra:student']),
  train_home:           s('Everyone looks at their shoes', 'train',      3, 1, 5, 'sit', ['extra:office_worker', 'extra:elder']),
  cycle_to_work:        s('Trouser leg in the sock', 'bike_path',        2, 1, 4, 'cycle', ['extra:cyclist'], DRY),
  cycle_home:           s('Home, downhill',         'bike_path',         2, 1, 4, 'cycle', [], DRY),
  cycle_to_school:      s('No hands, once',         'bike_path',         1, 1, 3, 'cycle', ['extra:teen'], DRY),
  drive_in_rain:        s('Wipers',                 'car',               1, 1, 4, 'sit_drive', [], RAIN),
  drive_in_snow:        s('Second gear only',       'car',               1, 1, 4, 'sit_drive', [], SNOWING),
  walk_in_rain:         s('Under the umbrella',     'street',            1, 1, 4, 'umbrella', ['extra:office_worker'], RAIN),
  newborn_ride_home:    s('Slower than the bicycles', 'car',             2, 1, 3, 'sit', ['parents']),
  bring_baby_home:      s('Nobody has ever driven this carefully', 'car', 2, 1, 3, 'sit', ['spouse', 'child']),
  baby_first_evening:   s('So. Now what?',          'home/living_room',  2, 1, 4, 'hug', ['child', 'spouse']),

  // ── Work: new places ──────────────────────────────────────────────────────
  work_bakery_oven:     s('Bread before the birds', 'bakery',            6, 3, 10, 'cook', ['extra:baker', 'coworker']),
  work_bakery_counter:  s('Which one is without nuts?', 'bakery',        5, 2, 10, 'talk', ['extra:adult', 'coworker']),
  work_barber_chair:    s('So. Holidays?',          'barber',            6, 2, 12, 'talk', ['extra:adult', 'coworker']),
  work_barber_sweep:    s('Other people\'s hair',   'barber',            1, 1, 2, 'sweep', ['coworker']),
  work_market_stall:    s('Three for two',          'market',            6, 3, 12, 'talk', ['extra:adult', 'extra:market_seller']),
  work_market_crates:   s('Crates before sunrise',  'market',            3, 2, 5, 'carry', ['extra:market_seller']),
  work_library_counter: s('Shh',                    'library',           5, 2, 10, 'talk', ['extra:student', 'extra:librarian']),
  work_library_return:  s('Back to its place',      'library',           4, 2, 8, 'carry', ['extra:elder', 'coworker']),
  work_post_counter:    s('Sign here',              'post_office',       5, 2, 10, 'talk', ['extra:adult', 'coworker']),
  work_post_sorting:    s('Sorting by street',      'post_office',       4, 2, 8, 'carry', ['extra:postman', 'coworker']),
  work_vet_table:       s('Hold still, please',         'vet',               5, 2, 10, 'talk', ['extra:vet', 'extra:adult']),
  work_vet_waiting:     s('A parrot, a cat, silence', 'vet',             2, 1, 4, 'write', ['extra:elder', 'coworker']),
  work_dentist_chair:   s('This will not hurt',     'dentist',           6, 2, 12, 'talk', ['extra:adult', 'coworker']),
  work_dentist_xray:    s('Holding it to the light', 'dentist',          1, 1, 3, 'think', ['extra:dentist']),
  work_daycare_jackets: s('Fourteen jackets',       'daycare',           5, 2, 9, 'talk', ['extra:toddler', 'extra:child', 'coworker']),
  work_daycare_nap:     s('Nobody is asleep',       'daycare',           3, 2, 5, 'sing', ['extra:toddler', 'extra:toddler']),
  work_fire_waiting:    s('Waiting for the bell',   'fire_station',      5, 2, 9, 'sit_play', ['extra:firefighter', 'coworker']),
  work_fire_polish:     s('Polishing the truck',    'fire_station',      4, 2, 8, 'clean', ['extra:firefighter']),
  work_fire_cat:        s('A cat, again',           'neighborhood',      2, 1, 4, 'climb', ['extra:firefighter', 'extra:elder']),
  work_warehouse_aisle: s('Aisle forty',            'warehouse',         7, 3, 12, 'carry', ['coworker', 'extra:driver']),
  work_warehouse_count: s('Counted, twice',         'warehouse',         3, 1, 6, 'write', ['coworker']),
  work_call_headset:    s('Your call is important', 'call_center',       7, 3, 12, 'phone', ['coworker', 'extra:office_worker']),
  work_call_script:     s('Page three of the script', 'call_center',     4, 2, 8, 'sit_work', ['coworker']),
  work_mechanic_lift:   s('Under the lift',         'mechanic',          6, 3, 12, 'hammer', ['extra:mechanic', 'coworker']),
  work_mechanic_quote:  s('It will not be cheap',   'mechanic',          2, 1, 4, 'talk', ['extra:adult']),
  work_harbour_nets:    s('Mending nets',           'harbour',           5, 2, 9, 'knit', ['extra:fisherman', 'coworker']),
  work_boat_catch:      s('Out before the gulls',   'boat',              8, 4, 14, 'fish', ['extra:fisherman', 'extra:sailor']),
  work_train_driver:    s('Signal, signal, green',  'train',             8, 3, 14, 'sit_drive', ['extra:driver']),
  work_train_tickets:   s('Tickets, please',        'train',             6, 3, 12, 'walk', ['extra:tourist', 'extra:elder']),
  work_cabin_trolley:   s('Chicken or pasta',       'airplane',          7, 4, 12, 'carry', ['extra:flight_attendant', 'extra:tourist']),
  work_gate_desk:       s('Final call',             'airport',           4, 2, 7, 'talk', ['extra:tourist', 'extra:pilot']),
  work_police_desk:     s('One umbrella, described', 'police_station',   5, 2, 10, 'sit_write', ['extra:police', 'extra:elder']),
  work_police_beat:     s('Walking the beat',       'street',            4, 2, 8, 'walk', ['extra:police']),
  work_aquarium_feed:   s('The octopus has a favourite', 'aquarium',     5, 2, 9, 'carry', ['extra:scientist', 'extra:child']),
  work_observatory:     s('Waiting for a clear hour', 'observatory',     7, 3, 12, 'telescope', ['extra:astronomer', 'coworker']),
  work_dance_teach:     s('And five, six',          'dance_studio',      5, 3, 9, 'dance', ['extra:dancer', 'extra:child', 'extra:child']),
  work_music_teach:     s('The same minuet',        'music_room',        5, 2, 9, 'piano', ['extra:child', 'extra:student']),
  work_theatre_show:    s('House lights down',      'theatre',           6, 4, 9, 'talk', ['extra:dancer', 'coworker']),
  work_theatre_set:     s('A door that leads nowhere', 'theatre',        6, 3, 10, 'hammer', ['extra:builder', 'extra:director_man']),
  work_pottery_cups:    s('Forty cups',             'pottery_studio',    7, 3, 12, 'pottery', ['extra:potter']),
  work_pottery_kiln:    s('Opening the kiln',       'pottery_studio',    2, 1, 4, 'think', ['extra:potter']),
  work_pharmacy:        s('Twice a day, with food', 'store',             6, 3, 12, 'talk', ['extra:elder', 'coworker']),
  work_reception:       s('Do you have an appointment?', 'office',       6, 3, 12, 'phone', ['extra:adult', 'extra:office_worker']),
  work_code:            s('It works on my machine', 'office',            7, 3, 12, 'sit_work', ['coworker']),
  work_blueprint:       s('North is up',            'office/conference', 4, 2, 7, 'think', ['coworker', 'extra:builder']),
  work_viewing:         s('Full of light, they say', 'friend_home',      4, 2, 6, 'talk', ['extra:adult', 'extra:adult']),
  work_pipes:           s('It was the other pipe',  'friend_home',       5, 2, 9, 'hammer', ['extra:adult']),
  work_wiring:          s('Which one is live?',     'job_site',          5, 2, 9, 'climb', ['extra:builder', 'coworker']),
  work_roof:            s('Best view of the week',  'rooftop',           6, 3, 10, 'hammer', ['extra:builder', 'coworker'], DRY),
  work_courier:         s('Eleven stops before noon', 'city_square',     5, 3, 9, 'cycle', ['extra:delivery_rider']),
  work_care_round:      s('The same story, gladly', 'care_home',         6, 3, 10, 'talk', ['extra:elder', 'extra:nurse']),
  work_care_lunch:      s('Mashed, not lumpy',      'care_home',         3, 2, 5, 'carry', ['extra:elder', 'extra:elder']),
  work_cake_room_two:   s('Cake in meeting room two', 'office/conference', 1, 1, 2, 'sit_eat', ['coworker', 'extra:office_worker']),
  work_paper_jam:       s('Paper jam',              'office',            1, 1, 2, 'think', ['coworker']),
  work_office_window:   s('Fourteenth floor, rain or shine', 'office',   1, 1, 2, 'think'),
  work_lunch_desk:      s('Crumbs in the keyboard', 'office',            2, 1, 3, 'sit_eat'),
  work_lunch_square:    s('Noodles on the steps',   'city_square',       3, 1, 4, 'sit_eat', ['coworker'], DRY),

  // ── Vacation ──────────────────────────────────────────────────────────────
  vacation_slope:       s('Blue run, red face',     'ski_slope',         6, 3, 12, 'ski', ['extra:skier', 'extra:coach']),
  vacation_hot_spring:  s('Snow on the hair, not the feet', 'hot_spring', 4, 2, 6, 'sit', ['extra:tourist']),
  vacation_boat_tour:   s('Everyone leans left',    'boat',              4, 2, 7, 'sit', ['extra:sailor', 'extra:tourist'], DRY),
  vacation_pier_cone:   s('A gull has noticed the cone', 'pier',         2, 1, 4, 'sit_eat', ['extra:tourist'], DRY),
  vacation_desert:      s('Sand, in all directions', 'desert',           6, 3, 9, 'walk', ['extra:tourist', 'extra:cowboy']),
  vacation_village:     s('A village with one café', 'countryside',      5, 2, 8, 'walk', ['extra:farmer'], DRY),
  vacation_night_train: s('A city goes by, unnamed', 'train',            4, 2, 8, 'sit', ['extra:tourist']),
  vacation_lighthouse:  s('A hundred and ninety steps', 'lighthouse',    3, 2, 6, 'walk', ['extra:tourist'], DRY),
  camp_river:           s('Canoe, mostly sideways', 'river',             4, 2, 8, 'sit', ['extra:camper'], DRY),
  camp_stars:           s('More stars than planned', 'campsite',         2, 1, 4, 'lie', [], CLEAR),

  // ── Season 2 events: small and young ──────────────────────────────────────
  first_haircut:        s('First haircut',          'barber',            2, 1, 3, 'cry', ['extra:barber', 'parent']),
  learn_swim:           s('Without armbands',       'swimming_pool',     3, 2, 5, 'swim', ['parent', 'extra:coach']),
  treehouse_build:      s('Planks and promises',    'home/treehouse',    6, 3, 9, 'hammer', ['parent', 'friend']),
  lemonade_stand:       s('Lemonade, one coin',     'neighborhood',      6, 3, 8, 'talk', ['friend', 'extra:adult']),
  slumber_party:        s('Four sleeping bags, no sleep', 'home/living_room', 8, 4, 12, 'sit_play', ['friends']),
  chickenpox:           s('Do not scratch',         'home/children_room', 6, 3, 10, 'sick', ['parent']),
  broken_bone_branch:   s('The highest branch',     'park',              1, 1, 2, 'cry', ['extra:child', 'parent']),
  broken_bone_cast:     s('Everyone signs the cast', 'hospital',         4, 2, 7, 'sit', ['extra:doctor', 'parent']),
  summer_camp_arrival:  s('Name sewn into everything', 'campsite',       4, 2, 7, 'carry', ['extra:child', 'extra:camper', 'extra:child']),
  summer_camp_letter:   s('Dear all, it is fine',   'campsite',          2, 1, 3, 'sit_write', ['extra:child']),
  school_trip_museum:   s('Two by two',             'museum',            6, 3, 9, 'walk', ['extra:teacher', 'extra:child', 'extra:child']),
  school_trip_aquarium: s('Do not tap the glass',   'aquarium',          6, 3, 9, 'wave', ['extra:teacher', 'extra:child', 'extra:child']),
  spelling_bee:         s('Three silent letters',   'school/stage',      4, 2, 6, 'talk', ['extra:teacher', 'extra:child', 'parents']),
  first_phone:          s('Zero contacts',          'home/children_room', 3, 1, 5, 'phone'),
  got_glasses:          s('Leaves have edges',      'store',             2, 1, 4, 'think', ['extra:shopkeeper', 'parent']),
  braces:               s('Smile, if you must',     'dentist',           3, 2, 5, 'lie', ['extra:dentist', 'parent']),
  learn_to_cook:        s('An egg, unassisted',     'home/kitchen',      2, 1, 4, 'cook', ['parent']),
  roommate_talk:        s('Whose yoghurt was it',   'dorm/room',         2, 1, 4, 'talk', ['extra:student']),
  roommate_note:        s('A note on the fridge',   'home/kitchen',      2, 1, 3, 'think'),
  all_nighter_dorm:     s('Page nine, almost sunrise', 'dorm/room',      8, 3, 14, 'sit_write'),
  all_nighter_desk:     s('Coffee number five',     'home/desk',         8, 3, 14, 'sit_write'),
  student_protest:      s('Cardboard and marker',   'city_square',       7, 4, 10, 'cheer', ['extra:student', 'extra:student', 'extra:police']),
  internship:           s('Coffee for eleven',      'office',            10, 4, 16, 'carry', ['extra:executive', 'extra:office_worker']),

  // ── Season 2 events: people ───────────────────────────────────────────────
  move_in_together:     s('Two kettles',            'home/kitchen',      5, 3, 8, 'carry', ['partner']),
  surprise_party:       s('Everyone behind the sofa', 'home/living_room', 6, 3, 8, 'cheer', ['friends', 'spouse', 'children']),
  wedding_guest_chapel: s('Eleventh row, tissues ready', 'chapel',       3, 2, 5, 'sit', ['extra:bride', 'extra:groom', 'extra:priest']),
  wedding_guest_table:  s('Table nine',             'venue',             8, 4, 10, 'sit_eat', ['friends', 'extra:bride', 'extra:groom']),
  housewarming:         s('Everyone brings a plant', 'home/living_room', 6, 4, 9, 'cheer', ['friends', 'spouse']),
  new_neighbour:        s('A cake and a surname',   'home/hallway',      2, 1, 3, 'talk', ['extra:adult', 'extra:elder']),
  neighbour_feud:       s('It is about the hedge',  'home/yard',         2, 1, 4, 'talk', ['extra:elder']),
  coworker_farewell:    s('A card signed by everyone', 'cafeteria',      2, 1, 4, 'hug', ['coworker', 'extra:office_worker']),
  mentor_someone:       s('You remind me of someone', 'cafe',            4, 2, 6, 'talk', ['coworker', 'extra:barista']),
  child_did_not_look:   s('Did not look back',      'school/playground', 2, 1, 3, 'wave', ['child', 'spouse', 'extra:teacher']),
  child_fever:          s('38.9',                   'home/children_room', 8, 4, 14, 'sit', ['child']),
  child_wedding_chapel: s('Crying before the music', 'chapel',           4, 2, 6, 'cry', ['child', 'spouse', 'extra:priest']),
  child_wedding_speech: s('A speech on four cards', 'venue',             8, 4, 11, 'talk', ['children', 'spouse', 'extra:musician']),
  child_in_trouble:     s('A call from the headmaster', 'school/classroom', 2, 1, 4, 'sit', ['child', 'extra:teacher']),
  parent_armchair:      s('An armchair from another house', 'home/living_room', 6, 3, 9, 'carry', ['parent', 'spouse']),
  grandchild_visit:     s('Everything fragile, moved up', 'home/living_room', 6, 3, 9, 'sit_play', ['grandchild', 'child']),
  ran_into_ex:          s('You look well',          'supermarket',       2, 1, 3, 'talk', ['extra:adult']),
  lost_pet_calling:     s('A name, called down the street', 'neighborhood', 4, 2, 7, 'walk', ['spouse', 'children', 'parent']),
  lost_pet_posters:     s('A photo on every lamp post', 'street',        2, 1, 4, 'hammer'),
  pet_found:            s('Two gardens away',       'home/yard',         2, 1, 4, 'hug', ['pet']),

  // ── Season 2 events: weather and roads ────────────────────────────────────
  car_breakdown:        s('Hood up, hazard lights', 'street',            3, 1, 5, 'think', ['extra:cyclist']),
  car_breakdown_garage: s('The mechanic makes a face',        'mechanic',          3, 1, 4, 'talk', ['extra:mechanic']),
  road_trip_view:       s('No map, one cassette',   'countryside',       4, 2, 7, 'sit_eat', ['spouse', 'friend']),
  camping_disaster:     s('The tent is floating',   'campsite',          6, 3, 9, 'carry', ['spouse', 'children', 'friend']),
  cruise_deck:          s('Deck four, buffet included', 'boat',          8, 4, 12, 'sit_drink', ['spouse', 'extra:tourist', 'extra:sailor']),
  ski_trip:             s('Blue, red, black, plaster', 'ski_slope',      8, 4, 12, 'ski', ['friend', 'spouse', 'extra:skier']),
  food_poisoning:       s('It was the shrimp',      'home/bathroom',     3, 1, 5, 'sick'),
  heatwave:             s('Thirty-nine in the shade', 'home/living_room', 6, 3, 9, 'lie'),
  heatwave_fountain:    s('Shoes off, fountain on', 'city_square',       3, 2, 5, 'cheer', ['extra:child', 'extra:adult']),
  big_storm:            s('The roof holds',         'home/living_room',  4, 2, 7, 'hug', ['spouse', 'children', 'parents']),
  big_storm_after:      s('Half a fence',           'neighborhood',      2, 1, 4, 'sweep', ['extra:elder']),
  snowed_in_door:       s('The door opens inward',  'home/hallway',      2, 1, 3, 'think'),
  snowed_in:            s('Nobody is going anywhere', 'home/living_room', 8, 4, 12, 'sit_play', ['spouse', 'children', 'parents', 'sibling']),
  first_snow:           s('First snow',             'home/yard',         2, 1, 4, 'cheer', ['parents', 'spouse', 'children']),
  first_snow_window:    s('White, all of it',       'home/living_room',  1, 1, 3, 'sit', ['parents']),
  eclipse:              s('Everybody looks up',     'city_square',       2, 1, 4, 'think', ['extra:astronomer', 'extra:child', 'extra:police']),
  northern_lights:      s('The sky, moving',        'countryside',       3, 2, 5, 'think', ['spouse', 'parents', 'friend']),
  meteor_shower:        s('Eleven wishes',          'countryside',       3, 2, 5, 'lie', ['spouse', 'parents', 'friend']),

  // ── Season 2 events: homes, work, money ───────────────────────────────────
  home_renovation:      s('There used to be a wall here', 'home/living_room', 12, 5, 18, 'hammer', ['spouse', 'extra:builder']),
  night_class:          s('Adult beginners, room six', 'school/classroom', 5, 3, 7, 'sit_write', ['extra:teacher', 'extra:adult', 'extra:elder']),
  language_learned:     s('Dreaming in the other language', 'cafe',      4, 2, 6, 'talk', ['extra:tourist']),
  remote_work:          s('Shirt above, pyjamas below', 'home/desk',     8, 4, 14, 'sit_work'),
  pay_cut:              s('Just until things improve', 'office/conference', 2, 1, 4, 'sit', ['extra:executive']),
  patent:               s('Patent pending',         'office/conference', 3, 2, 5, 'sit_write', ['extra:executive', 'coworker']),
  keynote:              s('Next slide, please',     'university/hall',   5, 3, 7, 'talk', ['extra:adult', 'extra:executive', 'extra:student']),
  lost_wallet:          s('Every pocket, twice',    'street',            2, 1, 4, 'think', ['extra:police']),
  found_money:          s('A note on the pavement', 'street',            1, 1, 2, 'bow'),
  favourite_cafe_closes: s('Chairs on the tables',  'cafe',              3, 2, 5, 'think', ['extra:barista']),
  time_capsule:         s('To be opened later',     'home/yard',         3, 1, 5, 'garden', ['friend', 'spouse', 'children']),
  old_letter_found:     s('Between two pages',      'home/attic',        3, 1, 5, 'sit_read'),

  // ── Season 2 events: hobbies and triumphs ─────────────────────────────────
  garden_prize:         s('A rosette for the pumpkin', 'community_hall', 4, 2, 6, 'cheer', ['extra:farmer', 'extra:elder']),
  cooking_contest:      s('Ninety seconds left',    'restaurant_kitchen', 6, 3, 8, 'cook', ['extra:chef', 'extra:chef']),
  chess_tournament:     s('Board four',             'community_hall',    10, 5, 14, 'sit_play', ['extra:elder', 'extra:student']),
  hobby_milestone:      s('Good, actually',         'home/living_room',  2, 1, 4, 'cheer'),
  collection_complete:  s('The last empty slot',    'home/hobby_room',   3, 1, 5, 'cheer'),
  record_release:       s('Side A',                 'music_room',        5, 3, 7, 'cheer', ['extra:musician', 'friends']),
  big_catch:            s('It was this big',        'lake',              6, 3, 10, 'fish', ['extra:fisherman', 'friend']),
  summit_reached:       s('Nothing above but weather', 'mountain',       8, 4, 12, 'cheer', ['extra:climber', 'friend']),
  rescue:               s('Somebody had to jump',   'river',             3, 1, 5, 'carry', ['extra:child', 'extra:paramedic', 'extra:adult']),
  blood_donation:       s('A biscuit afterwards',   'hospital/room',     2, 1, 4, 'lie', ['extra:nurse']),
  goal_reached:         s('Crossed off the list',   'home/desk',         2, 1, 3, 'sit_write'),
  goal_dropped:         s('Folded, put in a drawer', 'home/desk',        2, 1, 4, 'think'),
  memoir:               s('Chapter one: the moon',  'home/desk',         6, 3, 9, 'sit_write'),

  // ── Season 2 events: the body ─────────────────────────────────────────────
  tattoo:               s('Are we sure about the spelling?', 'salon',    4, 2, 6, 'sit', ['extra:punk']),
  bad_haircut:          s('It will grow',           'barber',            2, 1, 3, 'sit', ['extra:barber']),
  bad_haircut_mirror:   s('It has not grown',       'home/bathroom',     1, 1, 3, 'cry'),
  kidney_stone:         s('Worse than advertised',  'hospital',          5, 2, 9, 'sick', ['extra:doctor', 'extra:nurse']),
  hearing_aid:          s('The clock has a sound',  'doctor_office',     2, 1, 4, 'think', ['extra:doctor']),
  hip_replacement:      s('A new part, fitted',     'hospital/delivery', 8, 4, 12, 'sleep', ['extra:doctor', 'extra:nurse']),
  hip_four_steps:       s('Four steps to the window', 'hospital/room',   2, 1, 4, 'walk', ['extra:nurse']),
  first_grey_hair:      s('One, by the temple',     'home/bathroom',     1, 1, 3, 'think'),
  reading_glasses:      s('Arms not long enough',   'store',             2, 1, 4, 'think', ['extra:shopkeeper']),

  // ── The show leaks through, again ─────────────────────────────────────────
  seen_that_extra:      s('The same face, selling shoes', 'store',       2, 1, 4, 'think', ['extra:shopkeeper']),
  seen_that_extra_bus:  s('And driving the bus',    'transit',           2, 1, 3, 'sit', ['extra:driver']),
  rain_only_here:       s('Rain, one metre wide',   'street',            2, 1, 4, 'umbrella'),
  sky_tear:             s('A seam in the blue',     'pier',              3, 1, 5, 'think'),
  sky_tear_repair:      s('Ladder, paint, no questions', 'show/edge',    1, 1, 2, 'paint', ['extra:camera_operator', 'extra:director_man'], { absent: true }),

  // ── Work: the rest of the job centre ──────────────────────────────────────
  work_bar_shift:       s('The usual?',             'bar',               6, 3, 12, 'talk', ['extra:adult', 'coworker']),
  work_bar_glasses:     s('Polishing one glass',    'bar',               1, 1, 3, 'clean', ['extra:adult']),
  work_pool_chair:      s('No running',             'swimming_pool',     6, 3, 12, 'idle', ['extra:child', 'extra:adult']),
  work_pool_lanes:      s('Lane ropes, untangled',  'swimming_pool',     2, 1, 4, 'exercise', ['coworker']),
  work_gym_trainer:     s('Two more, and two more', 'gym',               6, 2, 11, 'talk', ['extra:adult', 'coworker']),
  work_gym_weights:     s('Everything back on the rack', 'gym',          1, 1, 3, 'carry', ['extra:adult']),
  work_laundry_folding: s('Other people\'s sheets', 'laundromat',        6, 3, 12, 'clean', ['coworker', 'extra:adult']),
  work_laundry_coins:   s('Change for the machines', 'laundromat',       2, 1, 4, 'talk', ['extra:student']),
  work_station_platform: s('Platform two, not four', 'train_station',    6, 2, 11, 'talk', ['extra:tourist', 'coworker']),
  work_station_tracks:  s('Listening to the rails', 'train_station',     3, 1, 6, 'think', ['extra:builder']),
  work_zoo_buckets:     s('Breakfast for forty',    'zoo',               5, 2, 9, 'carry', ['coworker']),
  work_zoo_questions:   s('No, it is not asleep',   'zoo',               3, 1, 6, 'talk', ['extra:child', 'extra:tourist']),
  work_museum_guard:    s('Please, not with fingers', 'museum',          6, 2, 11, 'idle', ['extra:tourist', 'extra:elder']),
  work_museum_tour:     s('And on your left',       'museum',            4, 2, 8, 'talk', ['extra:tourist', 'extra:tourist']),
  work_museum_restore:  s('One square centimetre a day', 'museum',       6, 3, 11, 'paint', ['coworker']),
  work_forest_marks:    s('A red dot on some of them', 'forest',         6, 3, 11, 'paint', ['coworker'], DRY),
  work_forest_logs:     s('Counting rings',         'forest',            3, 1, 7, 'carry', ['coworker']),
  work_truck_road:      s('Four hundred kilometres of radio', 'car',     8, 3, 14, 'sit_drive'),
  work_truck_stop:      s('Coffee from a machine',  'gas_station',       2, 1, 3, 'sit_drink', ['extra:driver']),
  work_dj_booth:        s('They want the old one',  'nightclub',         6, 3, 11, 'dance', ['extra:punk', 'extra:student']),
  work_dj_soundcheck:   s('Check. Check',           'nightclub',         2, 1, 4, 'think', ['coworker']),
  work_therapy_hour:    s('And how was that for you?', 'therapy_office', 5, 3, 9, 'sit', ['extra:adult']),
  work_therapy_notes:   s('Notes, in between',      'therapy_office',    1, 1, 3, 'sit_write'),
  work_ward_beds:       s('Eleven beds, one pen', 'hospital/room',    5, 2, 9, 'talk', ['extra:elder', 'extra:nurse']),
  work_lecture_hall:    s('Row nine is asleep',     'university/hall',   5, 3, 8, 'talk', ['extra:student', 'extra:student']),

  // ── Couples: good weeks, and the other kind ───────────────────────────────
  couple_how_was_it:    s('So, how was it?',        'home/kitchen',      1, 1, 3, 'talk', ['spouse']),
  couple_dishes:        s('One washes, one supervises', 'home/kitchen',  1, 1, 2, 'clean', ['spouse']),
  couple_in_the_way:    s('In the way, on purpose', 'home/kitchen',      1, 1, 1, 'hug', ['spouse']),
  couple_nothing:       s('Talking about nothing',  'home/living_room',  2, 1, 4, 'sit', ['spouse']),
  couple_salt:          s('Too much salt, says one', 'home/kitchen',     2, 1, 3, 'cook', ['spouse']),
  couple_toothbrushes:  s('Two toothbrushes',       'home/bathroom',     1, 1, 1, 'idle', ['spouse']),
  couple_credits:       s('Asleep by the opening credits', 'home/living_room', 3, 1, 6, 'sit', ['spouse']),
  couple_nowhere:       s('Nowhere to be',          'home/bedroom',      2, 1, 4, 'lie', ['spouse']),
  couple_note:          s('A note by the kettle',   'home/kitchen',      1, 1, 1, 'think'),
  tense_dinner:         s('Passing the salt, in silence', 'home/dining_room', 2, 1, 3, 'sit_eat', ['spouse']),
  tense_plates:         s('Plates, put down loudly', 'home/kitchen',     1, 1, 2, 'clean', ['spouse']),
  tense_dishwasher:     s('It is not about the dishwasher', 'home/kitchen', 2, 1, 3, 'talk', ['spouse']),
  tense_door:           s('A door, then the quiet', 'home/hallway',      1, 1, 2, 'think'),
  tense_screens:        s('Two screens, one sofa',  'home/living_room',  3, 1, 5, 'sit', ['spouse']),
  sleep_sofa:           s('A night on the sofa',    'home/living_room',  32, 1, 48, 'sleep'),
  parting_talk:         s('We both know',           'home/kitchen',      4, 2, 6, 'talk', ['spouse']),
  parting_packing:      s('Which of these are mine?', 'home/bedroom',    3, 1, 5, 'carry', ['spouse']),
  parting_door:         s('A key on the table',     'home/hallway',      1, 1, 2, 'cry', ['spouse']),
  split_one_plate:      s('One plate, one fork',    'home/kitchen',      1, 1, 3, 'sit_eat'),
  split_left_side:      s('Still on the left side', 'home/bedroom',      2, 1, 4, 'lie'),
  split_friend:         s('Ice cream, no advice',   'home/living_room',  3, 2, 5, 'sit_eat', ['friend']),
  split_box:            s('A box marked Yours',     'home/hallway',      1, 1, 3, 'carry'),
  split_typed:          s('Typed, and deleted',     'home/living_room',  1, 1, 2, 'phone'),
  wedding_morning_after: s('Cake for breakfast',    'home/kitchen',      2, 1, 3, 'sit_eat', ['spouse']),

  // ── The days after ────────────────────────────────────────────────────────
  tell_family:          s('Telling the others',     'home/living_room',  2, 1, 3, 'phone'),
  ride_in_silence:      s('Nobody turns the radio on', 'car',            1, 1, 4, 'sit', ['spouse', 'children', 'extra:driver']),
  grief_say_it_again:   s('Saying it again',        'home/living_room',  1, 1, 2, 'phone'),
  grief_casserole:      s('The fourth casserole',   'home/hallway',      1, 1, 2, 'carry', ['extra:elder']),
  grief_papers:         s('Forms, in triplicate',   'home/desk',         2, 1, 4, 'sit_write'),
  grief_coat:           s('A coat on the hook',     'home/hallway',      1, 1, 2, 'think'),
  grief_visitors:       s('People who lower their voices', 'home/living_room', 3, 1, 5, 'talk', ['sibling', 'friends']),
  grief_vases:          s('More flowers than vases', 'home/kitchen',     1, 1, 2, 'think'),
  grief_cold_tea:       s('Tea, gone cold',         'home/kitchen',      2, 1, 4, 'sit_drink'),
  grief_photograph:     s('Choosing the photograph', 'home/dining_room', 2, 1, 4, 'sit_work', ['children']),
  grief_whispering:     s('Grown-ups, whispering',  'home/hallway',      1, 1, 3, 'think', ['parents']),
  grief_lap:            s('Held for longer than usual', 'home/living_room', 2, 1, 3, 'hug', ['parent']),
  recover_stairs:       s('Sixteen steps, with a break', 'home/hallway', 1, 1, 2, 'walk'),
  recover_pillows:      s('Every pillow in the house', 'home/living_room', 3, 1, 5, 'lie'),
  recover_grapes:       s('Grapes, again',          'home/living_room',  2, 1, 4, 'talk', ['friend']),
  recover_window:       s('As far as the window',   'home/living_room',  1, 1, 2, 'walk'),
  worry_leaflet:        s('Reading the leaflet twice', 'home/kitchen',   2, 1, 3, 'sit_read'),
  worry_ordinary:       s('Looking at ordinary things', 'home/living_room', 2, 1, 3, 'think'),
  worry_calls:          s('A second opinion',       'home/desk',         1, 1, 2, 'phone'),
  upheaval_list:        s('A list of what there was', 'home/desk',       2, 1, 4, 'sit_write'),
  upheaval_photos:      s('Drying the photographs', 'home/dining_room',  2, 1, 4, 'sit_work'),
  upheaval_hold:        s('Your claim is important', 'home/living_room', 2, 1, 3, 'phone'),
  upheaval_scrub:       s('Scrubbing the same wall', 'home/hallway',     2, 1, 4, 'clean'),
  hotel_toothbrush:     s('Reception has toothbrushes', 'hotel',         1, 1, 2, 'think'),
  jobless_alarm:        s('The alarm rings anyway', 'home/bedroom',      1, 1, 2, 'sit'),
  jobless_adverts:      s('Must be flexible',       'home/desk',         3, 1, 5, 'sit_work'),
  jobless_dressed:      s('Dressed, nowhere to go', 'home/hallway',      1, 1, 2, 'think'),
  jobless_weekday:      s('So this is what mornings look like', 'home/living_room', 2, 1, 3, 'think'),

  // ── Toddlers do not sit ───────────────────────────────────────────────────
  toddler_laps:         s('Door to window and back', 'home/living_room', 1, 1, 3, 'run'),
  toddler_fell:         s('Down. Up again',         'home/living_room',  1, 1, 2, 'crawl', ['parent']),
  toddler_summit:       s('The north face of the sofa', 'home/living_room', 1, 1, 3, 'climb', ['parent']),
  toddler_ball:         s('The ball went under again', 'home/living_room', 1, 1, 3, 'crawl'),
  toddler_dizzy:        s('Dizzy, on purpose',      'home/living_room',  1, 1, 2, 'dance'),
  toddler_race:         s('Faster than the grown-ups', 'home/hallway',   1, 1, 2, 'run', ['parent']),

  // ── The last day. final_death_* is the death; only EPILOGUE follows it ────
  final_doctor_home:    s('The doctor keeps the coat on', 'home/bedroom', 1, 1, 2, 'lie', ['extra:doctor']),
  final_bed_window:     s('Bed by the window',      'home/bedroom',      3, 1, 6, 'lie'),
  final_two_at_a_time:  s('Two at a time, on tiptoe', 'home/bedroom',    4, 1, 6, 'lie', ['children', 'grandchild', 'spouse', 'sibling']),
  final_record:         s('That record once more',  'home/living_room',  2, 1, 4, 'sit', ['spouse']),
  final_ward_tree:      s('The same tree, all day', 'hospital/room',     3, 1, 6, 'lie'),
  final_ward_chairs:    s('Everyone takes a chair', 'hospital/room',     4, 1, 6, 'lie', ['spouse', 'children', 'sibling', 'friend']),
  final_ward_corridor:  s('The corridor, dimmed',   'hospital/room',     3, 1, 8, 'lie', ['extra:nurse']),
  final_errand:         s('Just quickly to the corner', 'street',        1, 1, 2, 'walk'),
  final_collapse:       s('Halfway through a sentence', 'home/living_room', 1, 1, 1, 'sick', ['spouse']),
  final_collapse_street: s('Sitting down for a second', 'street',        1, 1, 1, 'sick', ['extra:adult']),
  final_emergency:      s('Somebody runs',          'hospital',          3, 1, 8, 'lie', ['extra:doctor', 'extra:nurse']),
  final_death_street:   s('The other side of the road', 'street',        1, 1, 2, 'lie', ['extra:adult']),
  final_death_home:     s('A cup, still warm',      'home/living_room',  1, 1, 2, 'lie'),
  final_death_sleep:    s('Between two breaths',    'home/bedroom',      1, 1, 2, 'sleep'),
  final_death_ward:     s('Somebody opens the window', 'hospital/room',  1, 1, 2, 'sleep', ['extra:nurse', 'spouse', 'children']),
  final_death_care:     s('The night nurse stops at the door', 'care_home', 1, 1, 2, 'sleep', ['extra:nurse']),
  final_death_child:    s('The nurses speak quietly', 'hospital/room',   1, 1, 2, 'sleep', ['parents', 'extra:nurse']),
  final_empty_set:      s('The light stays on',     'home/living_room',  8, 1, 48, 'idle', [], { absent: true, filler: true }),
  // Everything in adventures.js: scenes that only play when it happens.
  ...Object.fromEntries(ADVENTURES.flatMap(a => a.scenes.map(x => [x.id, s(x.label, x.location, x.dur, Math.max(1, x.dur >> 1), Math.min(24, x.dur + 4), x.pose, x.cast)]))),
  final_control_room:   s('Nobody says cut',        'show/control_room', 1, 1, 2, 'idle', ['extra:director_man', 'extra:camera_operator'], { absent: true }),
};

// ─── EVENT STAGING ────────────────────────────────────────────────────────────
// eventId → { s: ['sceneId@slot:duration', …], free?, work?, school?, after?, trip? } or (c) => same.
//   free    the day off: no work or school          work/school  a work or school day even if it is not
//   after   mood of the rest of the day: 'hospital' | 'maternity' | 'rest' | 'quiet' | 'home'
//   trip    the whole day away: 'beach' | 'mountains' | 'abroad'

const ev = (scenes, opts) => ({ s: scenes.split(' '), ...opts });
const kid = c => 'bdkt'.includes(c.g);

const ADOPTED = e => ev(`adoption_wait@14:2 ${e.arrived < 1.2 ? 'adoption_meet' : 'adoption_hello'}@17:3 adoption_home@24:7`, { free: 1, after: 'home' });
export const EVENT_STAGING = {
  birth:                  ev('birth_delivery@2:10 newborn_hold@13:5', { free: 1 }),
  first_word:             ev('first_word@9:2', { free: 1 }),
  first_steps:            ev('first_steps@38:2', { free: 1 }),
  sibling_born:           ev('sibling_arrives@34:4'),
  kindergarten_start:     ev('school_gate@11:2', { school: 1 }),
  first_day_school:       ev('school_gate@10:2', { school: 1 }),
  primary_school_start:   ev('school_gate@10:2', { school: 1 }),
  middle_school_start:    ev('new_school_hall@11:2', { school: 1 }),
  lost_tooth:             ev('lost_tooth@44:2'),
  learn_bike:             ev('learn_bike@42:4'),
  imaginary_friend:       ev('imaginary_friend@42:4'),
  bully_encounter:        ev('bully_encounter@27:2', { school: 1 }),
  school_play:            ev('school_play@46:5', { school: 1 }),
  science_fair:           ev('science_fair@28:5', { school: 1 }),
  sports_win:             ev('sports_win@42:5'),
  first_crush:            ev('first_crush@24:2', { school: 1 }),
  first_kiss:             ev('first_kiss@48:2'),
  first_heartbreak:       ev('first_heartbreak@44:5', { after: 'quiet' }),
  prom:                   ev('prom_getting_ready@48:2 prom_night@53:11'),
  drivers_license:        ev('driving_test@38:3'),
  exam_failure:           c => c.t.inCollege ? ev('exam_hall@14:4 bad_news_call@44:1') : ev('exam_results@30:2', { school: 1 }),
  scholarship:            ev('scholarship_letter@42:2'),
  high_school_graduation: ev('graduation_school@20:6', { free: 1 }),
  // level says which one; without it, age decides.
  graduation_party:       (c, e) => ev(((e.level ?? (c.age >= 20 ? 'college' : 'school')) === 'college' ? 'graduation_college@20:7' : 'graduation_school@20:6')
                                       + ' graduation_party@54:8', { free: 1 }),
  gap_year:               ev('gap_year_departure@16:4', { trip: 'abroad' }),
  study_abroad:           ev('study_abroad@16:8', { trip: 'abroad' }),
  college_enrollment:     ev('college_arrival@16:6', { free: 1 }),
  college_dropout:        ev('college_leaving@20:3', { free: 1, after: 'quiet' }),
  college_graduation:     ev('graduation_college@20:7', { free: 1 }),

  meet_partner:           ev('meet_partner@46:5 meet_partner_walk@52:3'),
  engagement:             ev('proposal@52:4'),
  marry:                  ev('wedding_prep@14:2 wedding_ceremony@24:6 wedding_reception@31:12', { free: 1 }),
  wedding_anniversary:    ev('anniversary_dinner@52:6'),
  affair:                 ev('affair_hotel@46:5'),
  reconciliation:         ev('reconciliation@50:4'),
  workplace_romance:      ev('workplace_romance@42:2', { work: 1 }),
  breakup:                c => ev(c.livedTogether ? 'parting_talk@38:4 parting_packing@42:3 parting_door@45:1 divorce_empty_room@50:4' : 'breakup_talk@46:3 stare_at_ceiling@54:4', { free: c.livedTogether ? 1 : 0 }),
  divorce:                ev('parting_talk@14:4 parting_packing@18:4 parting_door@22:1 divorce_empty_room@44:5', { free: 1 }),
  partner_death:          ev('partner_bedside@10:10 tell_family@24:3 empty_side_of_bed@54:4', { free: 1 }),
  // The mother stays the night; the father goes home to an unusually quiet evening.
  first_child:            (c, e) => e?.adopted ? ADOPTED(e) : c.traits?.sex === 0 ? ev('childbirth@14:12 child_first_hold@27:6', { free: 1, after: 'maternity' })
                                                   : ev('child_delivery@14:12 child_first_hold@27:6', { free: 1, after: 'home' }),
  subsequent_child:       (c, e) => e?.adopted ? ADOPTED(e) : c.traits?.sex === 0 ? ev('childbirth@18:9 child_first_hold@28:5', { free: 1, after: 'maternity' })
                                                   : ev('child_delivery@18:9 child_first_hold@28:5', { free: 1, after: 'home' }),
  pregnancy_loss:         ev('pregnancy_loss@18:6', { free: 1, after: 'quiet' }),
  child_graduates:        ev('child_graduates@20:6', { free: 1 }),
  child_leaves_home:      ev('child_leaves_home@17:2 child_empty_room@50:3', { free: 1 }),
  grandchild_born:        ev('grandchild_born@30:6', { free: 1 }),
  // Season 3
  funeral:                ev('funeral_morning@14:2 funeral_ceremony@20:6 funeral_wake@27:4', { free: 1 }),
  child_death:            ev('child_death_call@16:2 child_death_hold@18:5 child_death_things@50:3', { free: 1 }),
  remembrance:            c => ev(c.care ? 'care_window@30:2' : 'remembrance_grave@30:3 remembrance_candle@52:2'),
  parents_divorce:        ev('parents_divorce_talk@40:3 parents_divorce_bag@44:1 parents_divorce_night@52:4'),
  parent_new_partner:     ev('new_partner_pancakes@14:3', { free: 1 }),
  parent_job_loss:        ev('parent_home_early@40:2'),
  home_alone:             ev('home_alone_king@46:4 home_alone_noise@51:1'),
  paper_round:            ev('paper_round_street@4:3'),
  favourite_teacher:      ev('good_teacher@28:2', { school: 1 }),
  school_dance:           ev('school_dance_wall@52:2 school_dance_floor@54:6'),
  best_friend:            ev('best_friend_oath@40:5'),
  sibling_wedding:        ev('sibling_wedding_speech@28:3 sibling_wedding_dance@32:10', { free: 1 }),
  niece_nephew_born:      ev('niece_nephew_hold@44:4'),
  sibling_fallout:        ev('sibling_fallout_row@46:2 stare_at_ceiling@54:2'),
  sibling_peace:          ev('sibling_peace_tea@42:5'),
  parent_care:            ev('parent_care_pills@38:4 parent_care_walk@43:2'),
  child_first_steps:      ev('child_steps_floor@46:4'),
  child_learns_bike:      ev('child_bike_run@42:5'),
  great_grandchild_born:  c => ev(c.care ? 'great_grandchild_care@34:5' : 'great_grandchild_hold@34:7', { free: 1 }),
  friend_quarrel:         ev('friend_quarrel_bar@46:3 friend_quarrel_home@52:1'),
  street_party:           c => ev(wetBetween(c.seed, c.day, 38, 47) || seasonOf(c.seed, c.day) === 0 ? 'street_party_hall@38:8' : 'street_party_tables@38:8', { free: 1 }),
  honeymoon:              c => ev(`honeymoon_arrival@16:3 ${wetBetween(c.seed, c.day, 24, 33) ? 'honeymoon_rain' : 'honeymoon_walk'}@24:8`, { trip: 'beach' }),
  silver_wedding:         ev('silver_wedding_dance@52:9'),
  golden_wedding:         ev('golden_wedding_table@30:6 golden_wedding_dance@36:4', { free: 1 }),
  proposal_rejected:      ev('proposal_rejected@52:2 proposal_ring_drawer@57:2'),
  coming_out:             ev('coming_out_table@48:3 coming_out_hug@51:2'),
  big_birthday:           (c, e) => c.care ? ev('big_birthday_care@34:6') : ev((e.age ?? Math.round(c.age)) <= 2 ? 'big_birthday_first@36:5' : (e.age ?? c.age) < 25 ? 'big_birthday_morning@8:2 big_birthday_18@54:10' : (e.age ?? c.age) >= 85 ? 'big_birthday_old@34:7' : 'big_birthday_morning@8:2 big_birthday_round@52:9'),
  bad_boss:               ev('bad_boss_desk@22:2 bad_boss_corridor@24:1', { work: 1 }),
  business_trip:          ev('business_trip_gate@8:3 business_trip_meeting@18:9 business_trip_hotel@50:6', { free: 1, hotel: 1 }),
  reply_all:              ev('reply_all_moment@20:1 reply_all_canteen@26:2', { work: 1 }),
  first_day_retired:      ev('retired_monday_six@2:2 retired_monday_road@8:2', { free: 1 }),
  first_vote:             ev('first_vote_booth@44:2'),
  stops_driving:          c => ev(`last_drive_keys@30:2 ${c.t.numChildren > 0 ? 'last_drive_table' : 'last_drive_alone'}@34:2`),
  wisdom_teeth:           ev('wisdom_teeth_chair@18:4 wisdom_teeth_soup@26:4', { free: 1 }),
  locked_out:             ev('locked_out_step@44:2 locked_out_lock@46:1'),
  stuck_in_lift:          ev('lift_stuck@42:4'),
  family_reunion:         ev('family_reunion@22:12', { free: 1 }),
  adopt_pet:              ev('adopt_pet@36:3 adopt_pet_home@42:4'),
  pet_death:              ev('pet_farewell@42:3', { after: 'quiet' }),
  family_member_death:    c => ev(kid(c) ? 'overhear_parents@16:2' : 'bad_news_call@16:2 tell_family@19:2', { free: 1 }),
  friend_death:           ev('bad_news_call@12:2', { free: 1 }),
  gain_friend:            c => ev(c.g === 'b' || c.g === 'd' ? 'baby_playdate@20:3' : kid(c) ? 'make_friend_play@38:3' : 'make_friend_cafe@46:4'),
  lose_friend:            c => ev(kid(c) ? 'overhear_parents@48:1' : 'unanswered_call@52:1'),
  rekindled_friendship:   ev('old_friend_meeting@46:5'),
  school_reunion:         ev('school_reunion@54:8'),

  move_city:              ev('moving_boxes@12:16 first_apartment@50:4', { free: 1 }),
  first_apartment:        ev('moving_boxes@14:10 first_apartment@48:4', { free: 1 }),
  buy_home:               ev('sign_contract@16:3 buy_home@21:3', { free: 1 }),
  sell_home:              ev('sell_home@14:3 sign_contract@20:3', { free: 1 }),
  buy_car:                ev('buy_car@38:3 buy_car_drive@41:3'),
  bankruptcy:             ev('bankruptcy_court@16:5 money_worries@44:4', { free: 1, after: 'quiet' }),
  financial_windfall:     c => ev(kid(c) ? 'overhear_parents@46:2' : 'good_news_letter@46:2'),
  financial_hardship:     c => ev(kid(c) ? 'overhear_parents@46:2' : 'money_worries@46:4'),
  lottery_win:            ev('lottery_win@52:4'),
  inheritance:            ev('inheritance_reading@18:4', { free: 1 }),
  stock_crash:            ev('stock_crash@44:4', { after: 'quiet' }),
  scam_victim:            ev('scam_realization@42:3'),
  tax_audit:              ev('tax_audit@16:5'),
  burglary:               ev('burglary_found@44:2 police_report@47:4'),
  lawsuit:                ev('lawsuit_hearing@14:7', { free: 1 }),
  jury_duty:              ev('jury_duty@14:10', { free: 1 }),
  arrested:               ev('arrested_booking@44:10'),
  house_fire:             ev('house_fire@38:5 house_fire_hotel@46:8', { hotel: 1 }),
  natural_disaster:       ev('natural_disaster@20:10', { free: 1 }),
  power_outage:           ev('power_outage@52:7'),

  first_job:              ev('job_interview@12:2 first_day_at_work@15:6', { work: 1 }),
  new_job:                ev('job_interview@14:3 first_day_at_work@28:6', { work: 1 }),
  promotion:              ev('promotion_news@30:2', { work: 1 }),
  job_loss:               ev('fired_talk@28:2 carry_box_out@30:2', { work: 1, after: 'home' }),
  fired_scandal:          ev('fired_talk@24:2 scandal_cameras@26:3', { work: 1, after: 'quiet' }),
  career_change:          ev('career_change_talk@18:3', { work: 1 }),
  big_project:            ev('big_project_crunch@30:10', { work: 1 }),
  award:                  ev('award_ceremony@52:6'),
  burnout:                ev('burnout_collapse@30:3', { work: 1, after: 'rest' }),
  sabbatical:             ev('sabbatical_morning@12:4', { free: 1 }),
  start_business:         ev('start_business@16:7', { free: 1 }),
  business_success:       ev('business_celebration@52:6', { work: 1 }),
  business_failure:       ev('business_closing@18:6', { free: 1, after: 'quiet' }),
  union_strike:           ev('union_strike@14:10', { free: 1 }),
  mandatory_retirement:   ev('retirement_last_look@32:2 retirement_party@34:5', { work: 1, after: 'home' }),
  retirement_party:       ev('retirement_last_look@32:2 retirement_party@34:5', { work: 1, after: 'home' }),
  volunteer_work:         ev('volunteer_shift@30:6', { free: 1 }),
  volunteer_award:        ev('volunteer_award@50:4'),
  publish_book:           ev('publish_book@42:6'),
  art_exhibit:            ev('art_exhibit@52:7'),
  viral_moment:           ev('viral_moment@16:2 viral_strangers@40:2'),

  vacation_beach:         ev('vacation_beach@7:4', { trip: 'beach' }),
  vacation_mountains:     ev('vacation_mountains@9:8', { trip: 'mountains' }),
  vacation_abroad:        ev('vacation_abroad@9:8', { trip: 'abroad' }),
  concert:                ev('concert_event@55:8'),
  festival:               ev('festival_event@30:12', { free: 1 }),
  museum_visit:           ev('museum_visit@32:6', { free: 1 }),
  sports_match:           ev('sports_match@44:8'),
  marathon:               ev('marathon@8:14 marathon_finish@22:2', { free: 1 }),
  learn_instrument:       ev('learn_instrument@46:4'),
  new_hobby:              ev('new_hobby@44:3'),
  midlife_crisis:         ev('midlife_crisis@44:5 midlife_rooftop@54:4'),
  spiritual_awakening:    ev('spiritual_awakening@16:5', { free: 1 }),
  lifelong_dream:         ev('lifelong_dream@20:8', { free: 1 }),

  illness_acute:          ev('feeling_ill@9:1 doctor_visit_sick@16:3', { free: 1, after: 'rest' }),
  illness_recovery:       ev('feeling_better@8:2'),
  health_recovery_boost:  ev('feeling_better@8:2'),
  injury_minor:           ev('injury_minor@44:1'),
  injury_serious:         ev('accident_scene@22:1 ambulance_ride@23:1 emergency_room@24:7', { after: 'hospital' }),
  serious_accident:       ev('accident_scene@18:2 ambulance_ride@20:1 emergency_room@21:10', { after: 'hospital' }),
  car_crash:              ev('car_crash@13:2 ambulance_ride@15:1 emergency_room@16:8', { after: 'hospital' }),
  chronic_disease_onset:  ev('diagnosis_talk@18:3', { free: 1, after: 'quiet' }),
  surgery:                ev('surgery@14:9', { free: 1, after: 'hospital' }),
  cancer_diagnosis:       ev('diagnosis_talk@18:3 diagnosis_drive@21:2', { free: 1, after: 'quiet' }),
  cancer_remission:       ev('remission_bell@20:3', { free: 1 }),
  heart_attack:           ev('accident_scene@14:1 ambulance_ride@15:1 emergency_room@16:10', { free: 1, after: 'hospital' }),
  stroke:                 ev('accident_scene@12:1 ambulance_ride@13:1 emergency_room@14:10', { free: 1, after: 'hospital' }),
  dementia_onset:         ev('dementia_lost@20:3 diagnosis_talk@28:3', { free: 1, after: 'quiet' }),
  depression_episode:     ev('depression_day@12:16', { free: 1, after: 'quiet' }),
  therapy:                ev('therapy_first@42:4'),
  addiction_onset:        ev('addiction_night@56:10'),
  addiction_recovery:     ev('addiction_recovery@50:5'),
  move_care_home:         c => ev(c.t.numChildren > 0 ? 'move_care_home_family@16:8' : 'move_care_home@16:8', { free: 1 }),
  last_goodbye:           ev('last_goodbye@34:8', { free: 1, after: 'quiet' }),

  studio_light_falls:     ev('studio_light_falls@11:2 control_room_glimpse@13:1 studio_light_news@15:1'),
  radio_glitch:           ev('radio_glitch@38:3 control_room_glimpse@41:1'),
  deja_vu_day:            ev('deja_vu_street@12:1 deja_vu_street@28:1 control_room_glimpse@29:1 deja_vu_street@46:1', { dejaVu: 1 }),

  // ── Season 2 ──────────────────────────────────────────────────────────────
  first_haircut:          ev('first_haircut@18:2'),
  learn_swim:             ev('learn_swim@38:3'),
  treehouse:              ev('treehouse_build@18:7', { free: 1 }),
  lemonade_stand:         ev('lemonade_stand@30:6', { free: 1 }),
  sleepover:              ev('slumber_party@56:10'),
  chickenpox:             ev('chickenpox@14:8', { free: 1, after: 'rest' }),
  broken_bone:            c => ev(kid(c) ? 'broken_bone_branch@38:1 broken_bone_cast@40:5' : 'accident_scene@38:1 ambulance_ride@39:1 broken_bone_cast@40:5', { after: 'rest' }),
  summer_camp:            ev('summer_camp_arrival@12:5 summer_camp_letter@44:2', { trip: 'camping', solo: 1 }),
  school_trip:            c => ev(c.age < 12 ? 'school_trip_museum@17:7' : 'school_trip_aquarium@17:7', { school: 1 }),
  spelling_bee:           ev('spelling_bee@28:4', { school: 1 }),
  first_phone:            ev('first_phone@44:3'),
  got_glasses:            ev('got_glasses@40:3'),
  braces:                 ev('braces@39:3'),
  detention:              ev('detention@38:3', { school: 1 }),
  learn_to_cook:          ev('learn_to_cook@44:3'),
  car_breakdown:          ev('car_breakdown@34:3 car_breakdown_garage@38:3'),
  roommate_trouble:       c => ev(c.t.housing === 1 ? 'roommate_talk@50:3' : 'roommate_note@50:2'),
  all_nighter:            c => ev(c.t.housing === 1 ? 'all_nighter_dorm@64:12' : 'all_nighter_desk@64:12'),
  student_protest:        ev('student_protest@28:8', { free: 1 }),
  internship:             ev('internship@12:12', { free: 1 }),
  blind_date:             ev('blind_date@52:5'),
  move_in_together:       ev('move_in_together@18:7', { free: 1 }),
  surprise_party:         ev('surprise_party@52:7'),
  wedding_guest:          ev('wedding_guest_chapel@24:4 wedding_guest_table@32:9', { free: 1 }),
  road_trip:              ev('road_trip@11:6 road_trip_view@18:4', { free: 1 }),
  camping_disaster:       ev('camping_disaster@30:7', { trip: 'camping' }),
  cruise:                 ev('cruise_deck@14:10', { trip: 'beach' }),
  ski_trip:               ev('ski_trip@12:10', { trip: 'mountains' }),
  food_poisoning:         ev('food_poisoning@12:4', { free: 1, after: 'rest' }),
  heatwave:               ev('heatwave@28:6 heatwave_fountain@46:3'),
  big_storm:              c => ev(c.care || c.dorm ? 'big_storm@46:5' : `storm_radio@10:1 ${c.yard ? 'storm_shutters@38:2 ' : ''}big_storm@46:5 storm_candles@51:3`),
  snowed_in:              ev('snowed_in_door@10:2 snowed_in@14:9', { free: 1 }),
  first_snow:             c => ev(c.g === 'b' ? 'first_snow_window@14:2' : 'first_snow@14:2'),
  home_renovation:        ev('home_renovation@14:14', { free: 1 }),
  housewarming:           ev('housewarming@50:7'),
  new_neighbour:          ev('new_neighbour@46:2'),
  neighbour_feud:         c => ev(`feud_letter@10:1 ${c.yard && !c.wet ? 'feud_measuring@36:2 ' : ''}neighbour_feud@44:2 feud_curtain@48:1`),
  garden_prize:           ev('garden_prize@30:5', { free: 1 }),
  cooking_contest:        ev('cooking_contest@28:7', { free: 1 }),
  chess_tournament:       ev('chess_tournament@16:12', { free: 1 }),
  hobby_milestone:        ev('hobby_milestone@46:2'),
  collection_complete:    ev('collection_complete@46:3'),
  record_release:         ev('record_release@50:6'),
  big_catch:              ev('big_catch@14:8', { free: 1 }),
  summit_reached:         ev('summit_reached@14:10', { free: 1 }),
  tattoo:                 ev('tattoo@42:4'),
  bad_haircut:            ev('bad_haircut@40:2 bad_haircut_mirror@44:1'),
  lost_wallet:            ev('lost_wallet@44:2'),
  found_money:            ev('found_money@44:1'),
  night_class:            ev('night_class@52:6'),
  language_learned:       ev('language_learned@46:4'),
  job_interview:          ev('job_interview@15:3'),
  remote_work:            ev('remote_work@13:12', { free: 1 }),
  pay_cut:                ev('pay_cut@30:2', { work: 1 }),
  coworker_farewell:      ev('coworker_farewell@34:3', { work: 1 }),
  patent:                 ev('patent@20:3', { work: 1 }),
  keynote:                ev('keynote@20:6', { free: 1 }),
  mentor_someone:         ev('mentor_someone@44:4'),
  blood_donation:         ev('blood_donation@40:3'),
  rescue:                 ev('rescue@42:3'),
  lost_pet:               ev('lost_pet_calling@40:5 lost_pet_posters@46:2', { after: 'quiet' }),
  pet_found:              ev('pet_found@42:3'),
  child_first_day_school: ev('child_did_not_look@9:2'),
  child_sick:             ev('child_fever@14:9', { free: 1 }),
  child_wedding:          ev('child_wedding_chapel@24:4 child_wedding_speech@32:10', { free: 1 }),
  child_in_trouble:       ev('child_in_trouble@34:3'),
  parent_moves_in:        ev('parent_armchair@16:7', { free: 1 }),
  kidney_stone:           ev('kidney_stone@16:6', { free: 1, after: 'rest' }),
  hearing_aid:            ev('hearing_aid@18:2'),
  hip_replacement:        ev('hip_replacement@13:8 hip_four_steps@44:2', { free: 1, after: 'hospital' }),
  first_grey_hair:        ev('first_grey_hair@9:1'),
  reading_glasses:        ev('reading_glasses@42:2'),
  grandchild_visit:       ev('grandchild_visit@20:8', { free: 1 }),
  memoir:                 ev('memoir@16:7', { free: 1 }),
  time_capsule:           ev('time_capsule@40:4'),
  old_letter_found:       ev('old_letter_found@42:3'),
  eclipse:                ev('eclipse@24:2'),
  northern_lights:        ev('northern_lights@68:4'),
  meteor_shower:          ev('meteor_shower@68:4'),
  goal_reached:           ev('goal_reached@50:2'),
  goal_dropped:           ev('goal_dropped@54:2'),
  favourite_cafe_closes:  ev('favourite_cafe_closes@44:3'),
  ran_into_ex:            ev('ran_into_ex@44:2'),
  seen_that_extra:        ev('seen_that_extra@26:2 seen_that_extra_bus@40:2 control_room_glimpse@42:1'),
  rain_only_here:         ev('rain_only_here@20:2 control_room_glimpse@22:1'),
  sky_tear:               ev('sky_tear@36:3 sky_tear_repair@39:1 control_room_glimpse@40:1'),

  // Things that begin in the middle of the day take the day off, unless they happen at school or at work.
  ...Object.fromEntries(ADVENTURES.map(a => [a.id, ev(a.scenes.map(x => `${x.id}@${x.at}:${x.dur}`).join(' '), a.is.has('school') ? { school: 1 } : a.is.has('work') ? { work: 1 } : a.is.has('free') || a.scenes.some(x => x.at > 10 && x.at < 37) ? { free: 1 } : {})])),

  // The last day is cut short by lastAct(); these mark it.
  premature_death:        ev('', { free: 1, final: 1 }),
  death_cap:              ev('', { free: 1, final: 1 }),
};

// ─── CALENDAR AND WEATHER ─────────────────────────────────────────────────────

const YEAR = 365;
const HOLIDAYS = { 0: 'new_year', 44: 'valentine', 100: 'spring_festival', 184: 'midsummer',
                   303: 'halloween', 330: 'harvest', 350: 'tree', 358: 'midwinter', 364: 'new_years_eve' };
const DAYS_OFF = new Set(['new_year', 'midsummer', 'harvest', 'midwinter', 'new_years_eve']);

/** Season on a given day of life: 0 winter, 1 spring, 2 summer, 3 autumn. */
export { seasonOf };

/** { doy, year, season, weekday 0..6 (5, 6 = weekend), weekend, holiday|null, birthday } */
export function calendarFor(masterSeed, day) {
  const abs = birthDoy(masterSeed) + day, doy = abs % YEAR, weekday = day % 7;
  return { doy, year: Math.floor(abs / YEAR), season: seasonOf(masterSeed, day), weekday, weekend: weekday >= 5,
           holiday: HOLIDAYS[doy] ?? null, birthday: day > 0 && Math.floor(day / 365.25) > Math.floor((day - 1) / 365.25) };
}

/** 'clear' | 'cloudy' | 'rain' | 'snow' | 'fog': what most of the day looks like. */
export const weatherFor = World.kindOfDay ?? ((masterSeed, day) => World.dayWeather(masterSeed, day).kind);
// The sky without the snow on the ground, which is dear to work out on a day out of the blue.
const skyAt = World.skyAt ?? weatherAt;

// What `needs` means. w = the weather of the hour, depth() = snow on the ground in cm.
export const NEEDS = {
  rain: w => w.kind === 'rain', storm: w => w.storm, snowing: w => w.kind === 'snow', fog: w => w.kind === 'fog', clear: w => w.kind === 'clear',
  windy: w => w.wind >= 0.5, cold: w => w.temp <= 3, warm: w => w.temp >= 17, balmy: w => w.temp >= 20, hot: w => w.temp >= 27,
  snowy: (w, depth) => w.temp < 9 && depth() >= 3,
};
const isWet = w => w.kind === 'rain' || w.kind === 'snow';
/** Sky of the hour that a slot lies in; the hours after midnight still belong to the day. */
/** Does it rain or snow in one of these slots, by the hour? */
const TOLD = new Set(['learn_bike', 'first_kiss', 'scholarship', 'child_first_steps', 'child_learns_bike', 'volunteer_award', 'learn_swim', 'first_snow', 'collection_complete', 'language_learned', 'patent', 'rescue', 'pet_found', 'goal_reached', 'promotion', 'good_news', 'award', 'favourite_teacher', 'best_friend', 'niece_nephew_born', 'paper_round']);
export const wetBetween = (seed, day, a, b) => { if (['rain', 'snow'].includes(weatherFor(seed, day))) return true; for (let i = a >> 2; i <= b >> 2; i++) if (['rain', 'snow'].includes(skyAt(seed, day, (6 + i) % 24).kind ?? skyAt(seed, day, (6 + i) % 24))) return true; return false; };
function sky(c, slot) { const i = Math.min(23, slot >> 2); return c.skies[i] ??= skyAt(c.seed, c.day, (6 + i) % 24); }
/** How many of the next `len` slots stay dry? None at all on a day that is mostly rain or snow. */
function dryRun(c, slot, len) {
  if (c.wet) return 0;
  let a = slot;
  while (a < slot + len && a < SLOTS && !isWet(sky(c, a))) a = (a | 3) + 1;
  return Math.max(0, Math.min(a - slot, len));
}
/** Does the weather allow this scene from `slot` on, for `len` slots? */
const fair = (c, sc, slot, len) => (sc.weatherSafe !== false || dryRun(c, slot, len) >= len) &&
  (!sc.needs || NEEDS[sc.needs](sky(c, slot), () => weatherAt(c.seed, c.day, (6 + Math.min(23, slot >> 2)) % 24).snowDepth));

// ─── SCENE POOLS ──────────────────────────────────────────────────────────────
// Rows: [sceneId, weight, phases, groups, condition(c)?]
//   phases  m 06–09  a 09–12  p 12–18  e 18–22  n after 22          * any
//   groups  b baby  d toddler  k child  t teen  a adult  e elder    * any

const yard  = c => c.yard;
const sad   = c => c.sad;
const wet   = c => c.wet;
const warm  = c => c.cal.season > 0;
const small = c => c.kidSmall;
const balmy = c => warm(c) && sky(c, 36).temp >= 17;                   // a day for the beach

const HOME = [
  ['baby_tummy_time', 3, '*', 'b'], ['baby_mobile', 3, '*', 'b'], ['baby_crawl', 3, '*', 'b', c => c.age > 0.5],
  ['baby_cry', 2, '*', 'b'], ['baby_feeding', 2, '*', 'b'], ['baby_diaper', 2, '*', 'b'],
  ['baby_lullaby', 1, 'pe', 'b'], ['baby_grandparents', 1, 'p', 'b', c => c.cal.weekend],
  ['toddler_blocks', 4, '*', 'd'], ['toddler_kitchen_floor', 3, '*', 'd'], ['toddler_chase', 2, 'me', 'd'],
  ['toddler_puddles', 2, 'ap', 'd', c => c.weather !== 'snow'], ['cartoons', 2, 'mpe', 'dk'],
  ['play_toys', 3, '*', 'dk'], ['draw_pictures', 2, '*', 'dk'], ['play_with_sibling', 2, 'ape', 'dk'],
  ['build_fort', 1.5, 'pe', 'k'], ['play_in_yard', 3, 'ap', 'dk', yard], ['explore_attic', 0.6, 'ap', 'k', yard],
  ['ride_bikes', 2, 'ape', 'k', c => c.age >= 6], ['help_cook', 1.5, 'pe', 'k'],
  ['build_snowman', 6, 'ap', 'dk', yard],
  ['homework', 4, 'pe', 'kt', c => c.school], ['homework_help', 2, 'pe', 'k', c => c.school],
  ['exam_cramming', 1, 'e', 't', c => c.school], ['baby_nap', 0.4, 'ap', 'b'],
  ['teen_room_music', 3, 'pen', 't'], ['teen_phone', 3, '*', 't'], ['teen_argument', 0.8, 'e', 't'],
  ['teen_mirror', 1, 'mpe', 't'], ['garage_band', 1, 'pe', 't', c => yard(c) && c.t.friendCount > 1],
  ['family_movie_night', 1, 'e', 'kt', c => c.cal.weekend || c.cal.weekday === 4],
  ['home_chores', 2.5, 'ap', 'ae'], ['laundry', 1.5, 'ape', 'ae'], ['clean_bathroom', 0.8, 'ap', 'ae'],
  ['fix_something', 1, 'ap', 'ae', yard], ['sort_attic', 0.4, 'ap', 'ae', yard], ['wash_car', 0.6, 'ap', 'ae', c => yard(c) && c.car],
  ['pay_bills', 0.8, 'ape', 'ae'], ['watch_tv_day', 1.5, 'p', 'aet', c => !c.cal.weekend || wet(c)],
  ['read_book', 2, 'ape', 'kae', c => c.age > 8], ['nap', 1, 'p', 'ae', c => c.g === 'e' || c.cal.weekend || c.t.stress > 70],
  ['garden', 2, 'ap', 'ae', c => yard(c) && c.cal.season > 0], ['mow_lawn', 1, 'ap', 'tae', c => yard(c) && c.cal.season === 2],
  ['rake_leaves', 1.5, 'ap', 'tae', c => yard(c) && c.cal.season === 3], ['shovel_snow', 5, 'map', 'tae', yard],
  ['barbecue', 1, 'pe', 'ae', c => yard(c) && c.cal.season === 2 && c.cal.weekend && c.t.friendCount > 0],
  ['porch_sit', 1.2, 'mape', 'ae', c => yard(c) && c.cal.season > 0], ['bake_bread', 0.8, 'ap', 'ae'], ['tea_break', 2, 'ape', 'ae'],
  ['job_search', 6, 'ap', 'a', c => !c.t.employed && !c.t.inCollege], ['write_letters', 0.8, 'ap', 'e'],
  ['phone_scroll', 1.5, '*', 'ta'], ['watch_rain', 2, '*', 'ktae'], ['look_at_photos', 0.7, 'pe', 'ae', c => c.g === 'e' || sad(c) || c.t.widowed],
  ['play_with_pet', 1.5, '*', 'ktae'], ['walk_dog', 3, '*', 'ktae', c => c.t.pet === 1 && c.age >= 8], ['water_plants', 0.8, 'map', 'ae'],
  ['play_with_children', 3, 'ape', 'a', small], ['help_with_homework', 2, 'pe', 'a', small],
  ['parent_feed_baby', 4, '*', 'a', c => c.kidBaby], ['parent_rock_baby', 3, '*', 'a', c => c.kidBaby],
  ['grandchild_play', 1.5, 'ap', 'ae', c => c.cal.weekend], ['children_visit', 2, 'p', 'ae', c => c.cal.weekend && !c.kidsHome],
  ['idle_home', 0.12, '*', 'ktae'],
  ['hobby_at_home', 0.8, 'pe', 'ktae'], 
  ['evening_walk', 1.2, 'e', 'tae'], ['evening_walk_couple', 1.5, 'e', 'ae', c => c.couple],
  ['watch_tv_evening', 2.5, 'en', 'tae'], ['watch_tv_together', 3, 'en', 'ae', c => c.couple],
  ['family_game_night', 1, 'e', 'ae', c => c.kidsHome], ['read_evening', 1.5, 'en', 'ktae', c => c.age > 7], ['evening_bath', 1, 'en', 'ae'],
  ['romantic_evening', 1.5, 'en', 'ae', c => c.couple], ['couple_quarrel', 0.5, 'en', 'ae', c => c.couple && (c.t.stress > 55 || c.t.happiness < 40)],
  ['call_family', 1, 'pe', 'ae'], ['stare_at_ceiling', 3, 'pen', 'tae', sad], ['sit_in_dark', 2, 'en', 'ae', sad],
  ['drink_alone', 4, 'en', 'ae', c => c.t.addiction], ['drink_alone', 0.4, 'en', 'ae', c => c.t.loneliness > 60],
  ['stargazing', 0.8, 'en', 'ktae', yard], ['unanswered_call', 0.3, 'e', 'ae', c => c.t.loneliness > 55],
  ['feeling_better', 0.3, 'm', 'ae'],
];

const DORM = [
  ['college_dorm_study', 4, '*', '*'], ['dorm_shared_music', 1.5, 'pen', '*'], ['dorm_talk_all_night', 2, 'en', '*'],
  ['dorm_noodles', 1.5, 'pen', '*'], ['dorm_scroll', 1.5, '*', '*'], ['dorm_game', 1.5, 'pen', '*'],
  ['dorm_laundry', 1, 'ap', '*'], ['stare_at_ceiling', 1.5, 'pen', '*', sad], ['dorm_party', 1.5, 'e', '*', c => c.cal.weekday >= 4],
];

const CARE = [
  ['care_common_room', 3, '*', '*'], ['care_bingo', 1.5, 'p', '*'], ['care_physio', 1.5, 'ap', '*'], ['care_window', 2, '*', '*'],
  ['care_visit', 3, 'p', '*', c => c.cal.weekend], ['care_singalong', 1, 'pe', '*'], ['care_nap', 2, 'p', '*'],
  ['care_garden_walk', 1.5, 'ap', '*', c => !c.after?.stay], ['care_cards', 2, 'ape', '*'], ['care_read', 1.5, '*', '*'], ['look_at_photos', 1, 'pe', '*'],
];

const SICK = [
  ['sick_child_bed', 5, '*', 'bdkt'], ['rest_in_bed', 4, '*', 'ae'], ['stay_home_sick', 3, '*', 'ktae'], ['sick_soup', 2, 'ape', '*'],
  ['take_medication', 1, '*', '*'], ['sick_window', 2, '*', '*'], ['sick_tv', 3, 'ape', 'ktae'],
];

const HOSPITAL = [
  ['hospital_stay', 4, '*', 'tae'], ['hospital_round', 2, '*', '*'], ['hospital_visitors', 3, 'pe', 'ae'], ['hospital_parents', 5, '*', 'bdkt'],
  ['hospital_meal', 1.5, '*', 'dktae'], ['hospital_corridor', 1, '*', 'ktae'],
];
const MATERNITY = [['child_first_hold', 4, '*', '*'], ['hospital_round', 2, '*', '*'], ['hospital_visitors', 2, 'pe', '*'], ['hospital_meal', 2, '*', '*'],
  ['hospital_stay', 1.5, '*', '*']];
const NEWBORN = [['newborn_sleep', 4, '*', '*'], ['newborn_hold', 3, '*', '*'], ['newborn_visitors', 3, 'pe', '*'], ['hospital_round', 1, '*', '*']];

const QUIET = [
  ['look_at_photos', 3, '*', 'ktae'], ['stare_at_ceiling', 3, '*', 'ktae'], ['sit_in_dark', 2, 'en', 'tae'], ['call_family', 2, '*', 'tae'],
  ['tea_break', 2, '*', 'tae'], ['evening_walk', 2, 'pe', 'tae'], ['watch_rain', 2, '*', 'ktae'], ['play_with_pet', 2, '*', 'ktae'],
  ['play_toys', 2, '*', 'dk'], ['draw_pictures', 2, '*', 'dk'], ['baby_mobile', 2, '*', 'b'], ['baby_feeding', 2, '*', 'b'],
  ['baby_crawl', 2, '*', 'b'], ['read_evening', 1, 'e', 'ktae'],
];
const FINAL = [['final_letters', 3, '*', 'tae'], ['final_window', 3, '*', '*'], ['look_at_photos', 2, '*', '*'], ['call_family', 1, '*', 'tae'],
  ['play_with_pet', 1, '*', '*'], ['tea_break', 1, '*', 'ktae']];

const KINDER = [['kindergarten_class', 3, '*', '*'], ['kindergarten_circle', 3, '*', '*'], ['kindergarten_crafts', 3, '*', '*'], ['kindergarten_playground', 3, '*', '*']];
const PRIMARY = [['school_class', 6, '*', '*'], ['school_blackboard', 1.5, '*', '*'], ['school_gym_class', 1.5, '*', '*'],
  ['school_art_class', 1.5, '*', '*'], ['school_choir', 0.8, '*', '*']];
const HIGH = [['high_school_class', 6, '*', '*'], ['high_school_test', 1.5, '*', '*'], ['high_school_gym', 1.5, '*', '*'],
  ['school_art_class', 1, '*', '*'], ['school_blackboard', 1, '*', '*']];
const CAMPUS = [['college_lecture', 5, '*', '*'], ['college_lab', 2.5, '*', '*'], ['college_study_library', 3, '*', '*'],
  ['college_between', 1.5, '*', '*'], ['college_seminar', 1.5, '*', '*']];

const VACATION = {
  beach:     [['vacation_swim', 4, 'map', '*', balmy], ['vacation_sandcastle', 3, 'map', 'dkta', c => balmy(c) && (kid(c) || c.kidsHome)], ['beach_day', 4, 'ap', '*', balmy],
              ['vacation_beach_walk', 6, 'mape', '*', c => !balmy(c)],
              ['vacation_sunset', 4, 'e', '*', warm], ['hotel_rest', 2, 'pen', '*'], ['hotel_balcony', 2, '*', '*'], ['vacation_museum', 2, 'ap', '*', wet],
              ['bar_alone', 1, 'e', 'ae'], ['read_book', 0, '*', '*']],
  mountains: [['vacation_trail', 5, 'map', '*', c => c.cal.season > 0], ['vacation_ski', 6, 'map', '*', c => c.cal.season === 0],
              ['vacation_viewpoint', 3, 'mape', '*'], ['hotel_rest', 2, 'pen', '*'], ['hotel_balcony', 2, '*', '*'], ['lake_swim', 1, 'ap', '*', c => c.cal.season === 2]],
  abroad:    [['vacation_sights', 5, '*', '*'], ['vacation_temple', 3, 'ap', '*'], ['vacation_market', 3, 'ape', '*'], ['vacation_museum', 2, 'ap', '*'],
              ['hotel_balcony', 1.5, '*', '*'], ['hotel_rest', 1, 'pen', '*']],
  camping:   [['camp_forest', 4, 'map', '*'], ['camp_lake', 4, 'ap', '*'], ['camp_setup', 1, 'ap', '*'], ['camp_fire', 5, 'en', '*'],
              ['camp_tent_rain', 5, '*', '*', wet], ['camp_breakfast', 0.5, 'm', '*'], ['camp_fire', 0.8, 'p', '*'], ['hobby_fishing', 1, 'map', 'tae']],
};

// Outings: a stay somewhere else, cut out of free time.
const OUT = [
  ['baby_stroller', 6, 'ap', 'bd'], ['baby_checkup', 1, 'ap', 'b', c => !c.cal.weekend],
  ['go_to_park_with_parents', 4, 'ap', 'dk'], ['shopping_with_parent', 2, 'ap', 'dk'], ['grandparents_visit', 1.5, 'p', 'dkt', c => c.cal.weekend],
  ['zoo_family', 1.5, 'ap', 'dk', c => c.cal.weekend && c.cal.season > 0], ['playdate', 2.5, 'p', 'k'], ['swim_lesson', 1.5, 'ap', 'k'],
  ['sledding', 8, 'ap', 'kt'], ['amusement_family', 1, 'ap', 'kt', c => c.cal.weekend && c.cal.season === 2],
  ['festival_stroll', 1.2, 'pe', 'ktae', c => c.cal.season === 2 || c.cal.season === 3],
  ['hang_at_arcade', 2.5, 'pe', 't'], ['hang_at_mall', 2, 'p', 't'], ['skate_street', 1.5, 'p', 't'], ['sneak_rooftop', 0.8, 'e', 't'],
  ['team_practice', 2.5, 'p', 't', c => c.school && c.habit < 0.45], ['drama_club', 2.5, 'p', 't', c => c.school && c.habit > 0.65],
  ['detention', 0.4, 'p', 't', c => c.school], ['after_school_job', 12, 'pe', 't', c => c.t.employed],
  ['go_to_bar', 2.5, 'e', 'a', c => c.age >= 21 && c.t.friendCount > 1], ['bar_alone', 1, 'e', 'ae', c => c.age >= 21 && (c.t.loneliness > 45 || c.t.addiction)],
  ['after_work_drinks', 1.5, 'e', 'a', c => c.workday && c.age >= 21], ['go_to_park', 2, 'ape', 'tae'], ['park_with_children', 5, 'ap', 'a', small],
  ['picnic', 1, 'ap', 'ae', c => c.cal.season === 1 || c.cal.season === 2], ['feed_ducks', 2, 'ap', 'de'],
  ['visit_friend', 2, 'pe', 'tae'], ['dinner_party', 1, 'e', 'ae', c => c.t.friendCount > 2], ['coffee_with_friend', 2, 'ape', 'ae'],
  ['cafe_alone', 1, 'ap', 'ae'], ['restaurant_date', 1.5, 'e', 'ae', c => c.couple], ['dating_dinner', 5, 'e', 'ae', c => c.dating],
  ['cinema_date', 2.5, 'e', 'tae', c => c.dating], ['blind_date', 0.8, 'e', 'a', c => !c.t.inRelationship && !c.couple && c.t.loneliness > 25],
  ['restaurant_family', 1.5, 'e', 'a', c => c.kidsHome], ['cinema_friends', 1.2, 'pe', 'tae'], ['cinema_alone', 0.7, 'p', 'ae'],
  ['gym_session', 1.5, 'ape', 'ae', c => c.t.fitness > 35 && c.age < 75], ['swim_laps', 1, 'ap', 'tae'], ['museum_wander', 0.8, 'ap', 'ae'],
  ['concert_night', 0.8, 'e', 'ta', c => c.age >= 16], ['casino_night', 0.25, 'e', 'ae', c => c.age >= 21], ['casino_night', 3, 'e', 'ae', c => c.age >= 21 && c.t.addiction],
  ['arcade_with_children', 1, 'p', 'a', small], ['grocery_shopping', 3, 'ape', 'ae'], ['clothes_shopping', 1, 'ap', 'ae'],
  ['people_watching', 0.7, 'ap', 'ae'],
  ['browse_books', 1, 'ap', 'ktae', c => c.age > 6], ['stadium_game', 1, 'pe', 'tae', c => c.cal.weekend],
  ['amusement_with_children', 1, 'ap', 'a', c => small(c) && c.cal.weekend && c.cal.season > 0], ['zoo_with_children', 1.2, 'ap', 'a', c => small(c) && c.cal.weekend],
  ['rooftop_drinks', 1, 'e', 'a', c => c.cal.season === 2], ['community_evening', 1, 'pe', 'ae', c => c.g === 'e' || c.habit > 0.7],
  ['support_group', 4, 'e', 'ae', c => c.t.addiction && c.cal.weekday === 2], ['beach_day', 1.5, 'ap', 'ktae', c => balmy(c) && c.cal.weekend],
  ['forest_hike', 1.2, 'ap', 'ktae', c => c.age > 6 && c.age < 78 && c.cal.weekend], ['mountain_hike', 0.6, 'a', 'ta', c => c.cal.weekend && c.cal.season > 0],
  ['lake_swim', 1, 'p', 'kta', c => c.cal.season === 2 && c.age > 6], ['garden_center_trip', 0.8, 'ap', 'ae', c => c.yard && c.cal.season > 0],
  ['haircut', 0.8, 'ap', 'ktae'], ['bank_errand', 0.6, 'ap', 'ae', c => !c.cal.weekend], ['doctor_checkup', 0.5, 'ap', 'ktae', c => !c.cal.weekend],
  ['doctor_checkup', 2, 'ap', 'ae', c => !c.cal.weekend && (c.t.chronicDisease || c.t.cancer || c.age > 75)],
  ['therapy_session', 3, 'pe', 'ae', c => !c.cal.weekend && (c.sad || c.t.stress > 70)], ['visit_grave', 1, 'ap', 'ae', c => c.t.widowed || c.age > 60],
  ['visit_parents', 1, 'p', 'a', c => c.cal.weekend && c.age < 58 && c.t.housing !== 0], ['volunteer_shift', 1, 'ap', 'ae', c => c.t.karma > 55],
];

// ── Season 2 rows ───────────────────────────────────────────────────────────

const flat     = c => c.t.housing === 2;                    // rented, upstairs, no garden
const balcony  = c => c.t.housing === 2 || c.t.housing === 4;
const season   = (...q) => c => q.includes(c.cal.season);
const both     = (...f) => c => f.every(x => x(c));
const lateYear = c => c.cal.doy >= 330 || c.cal.doy < 6;
const petOf    = n => c => c.t.pet === n;
const ages     = (a, b) => c => c.age >= a && c.age < b;

HOME.push(
  // babies
  ['baby_peekaboo', 2, '*', 'b', c => c.age > 0.3], ['baby_hands', 2, '*', 'b', c => c.age < 0.6], ['baby_wall_light', 1.5, 'map', 'b'], ['baby_carried', 2, '*', 'b'],
  ['baby_music_box', 1.5, '*', 'b'], ['baby_teething', 1.5, '*', 'b', c => c.age > 0.35], ['baby_carrots', 2, 'ape', 'b', c => c.age > 0.45], ['baby_mirror', 1.5, '*', 'b'],
  ['baby_pet', 2, '*', 'b', c => c.age > 0.4], ['baby_basket', 1.5, 'ap', 'b'], ['baby_blanket_grass', 3, 'ap', 'b', yard], ['baby_sibling_hold', 1, 'pe', 'b'],
  ['baby_sofa_edge', 3, '*', 'b', c => c.age > 0.75], ['baby_speech', 2, '*', 'b', c => c.age > 0.25], ['baby_hiccups', 1, '*', 'b', c => c.age < 0.9],
  ['baby_phone_call', 1, 'pe', 'b'], ['baby_rain', 3, '*', 'b'],
  // toddlers
  ['toddler_why', 2, '*', 'd', c => c.age > 2], ['toddler_shoes', 1.5, 'map', 'd'], ['toddler_box', 2.5, '*', 'd'], ['toddler_wall_art', 1.5, 'ape', 'd'], ['toddler_stairs', 2, '*', 'bd', c => c.age > 1],
  ['toddler_broom', 1.5, 'ap', 'd'], ['toddler_wrong_cup', 1.5, '*', 'd'], ['toddler_dance', 1.5, 'pe', 'd'], ['toddler_banana_phone', 1.5, '*', 'd'], ['toddler_hiding', 1.5, '*', 'd'],
  ['toddler_sand_lunch', 2.5, 'ap', 'd', both(yard, warm)], ['toddler_gently', 2, '*', 'd'], ['toddler_same_book', 2, '*', 'bd', c => c.age > 1], ['toddler_potty', 1.5, '*', 'd', c => c.age > 2],
  ['toddler_layers', 6, 'ap', 'd', yard], ['toddler_nursery_song', 1.5, '*', 'd'],
  // children
  ['treehouse_password', 2, 'ape', 'k', both(yard, warm)], ['treehouse_lookout', 1.5, 'ap', 'k', both(yard, warm)], ['child_bricks', 3, '*', 'k'], ['child_cape', 1.5, '*', 'dk'], ['child_shadow_wolf', 1, 'e', 'k'],
  ['child_marbles', 1.2, 'ap', 'k', warm], ['child_hide_seek', 1.5, 'ape', 'k'], ['child_chalk', 1.5, 'ap', 'k', warm], ['child_planes', 1, '*', 'k'], ['child_dinosaurs', 1.5, '*', 'dk'],
  ['child_ants', 1.5, 'ap', 'k', yard], ['child_nothing_to_do', 1.5, 'ape', 'k'], ['child_ten_minutes', 2, 'pe', 'k', c => c.age > 5], ['child_set_table', 0.8, 'e', 'k', c => c.age > 5],
  ['rain_boots', 5, 'ap', 'dk'], ['rain_race', 3, '*', 'dkt'], ['storm_closer', 7, '*', 'dk'], ['snow_battle', 6, 'ap', 'kt', yard], ['snow_angel', 4, 'ap', 'k', yard],
  ['hot_sprinkler', 6, 'ap', 'dk', yard], ['autumn_leaf_pile', 3, 'ap', 'dk', both(yard, season(3))], ['ice_cream_van', 2, 'p', 'k', season(2)],
  // teenagers
  ['teen_diary_key', 1.5, 'en', 't'], ['teen_hair_dye', 0.4, 'pe', 't'], ['teen_hoops', 2, 'pe', 't', yard], ['teen_treehouse', 1, 'pe', 't', both(yard, warm)], ['teen_basement', 1.5, 'pe', 't', yard],
  ['teen_pancakes', 0.8, 'e', 't'], ['teen_leaving_plan', 1.5, 'pen', 't', c => c.age > 14], ['teen_paper_round', 1, 'mp', 't', c => c.age > 13 && c.habit < 0.4], ['child_ten_minutes', 1.5, 'pe', 't'],
  // weather
  ['storm_window', 8, '*', 'ktae'], ['storm_unplug', 3, '*', 'ae'], ['storm_pet', 6, '*', 'ktae', c => c.t.pet === 1 || c.t.pet === 2], ['storm_big_bed', 6, 'en', 'a', small],
  ['rain_umbrella_two', 1.5, 'pe', 'ae', c => c.couple], ['rain_walk', 1.2, 'ape', 'tae'], ['rain_drip', 0.8, '*', 'ae', yard], ['rain_laundry', 2, 'map', 'ae', balcony],
  ['snow_sticking', 5, '*', 'ktae'], ['snow_truce', 5, 'ap', 'a', both(yard, small)], ['snow_windscreen', 3, 'ma', 'ae', c => c.car], ['snow_quiet', 2.5, 'pen', 'tae'], ['ice_salt', 1.2, 'ma', 'ae', season(0)],
  ['cold_cocoa', 1.5, 'pe', 'ktae'], ['cold_blanket', 1.2, 'en', 'ktae'], ['hot_fan', 4, 'ape', 'ktae'], ['hot_fridge', 3, 'ape', 'ktae'], ['hot_paddling', 4, 'ap', 'ae', both(yard, small)],
  ['hot_night', 3, 'n', 'tae', balcony], ['fog_street', 2.5, 'map', 'ktae', c => c.age > 9], ['fog_window', 3, 'mape', 'ktae'], ['wind_bin', 1.5, 'map', 'tae'],
  ['spring_windows', 3, 'ap', 'ae', season(1)], ['autumn_early_dark', 1.5, 'pe', 'ktae', c => c.cal.season === 0 || c.cal.doy > 285], ['winter_lights', 4, 'pe', 'ktae', c => lateYear(c) && c.cal.doy > 200],
  ['summer_watermelon', 2, 'ap', 'ktae', both(yard, season(2))], ['summer_late_light', 3, 'e', 'ae', both(balcony, season(2))],
  // food
  ['cook_with_child', 1.5, 'ap', 'a', small], ['leftovers_midnight', 2, 'n', 'tae'], ['cook_soup_pot', 1.2, 'ap', 'ae', c => c.cal.season === 0 || c.cal.season === 3], ['cook_jam', 1, 'ap', 'ae', season(2, 3)],
  ['toast_dinner', 0.5, 'e', 'ae', c => !c.couple], ['tea_balcony', 2, 'mape', 'ae', both(balcony, warm)], ['delivery_bell', 0.6, 'e', 'ae'], ['spice_shelf', 0.6, 'ap', 'ae'],
  ['recipe_handwriting', 0.8, 'ap', 'ae', c => c.age > 30], ['good_biscuits', 1, 'ap', 'ktae'],
  // small moments
  ['hallway_keys', 0.8, 'map', 'ae'], ['hallway_mail', 1, 'a', 'ae', c => c.cal.weekday < 6], ['recycling', 0.6, 'map', 'ae'], ['hallway_bulb', 0.4, 'e', 'ae'], ['laundry_hum', 1.2, 'ap', 'ae', yard], ['laundry_ironing', 0.8, 'pe', 'ae', yard],
  ['basement_why', 0.7, 'ape', 'ae', yard], ['basement_shelves', 0.4, 'ap', 'ae', yard], ['balcony_street', 2, '*', 'ae', balcony], ['hobby_room_tidy', 0.5, 'ap', 'ae', c => c.t.housing === 4],
  ['window_across', 0.8, 'en', 'tae'], ['dust_in_light', 0.8, 'ap', 'ae', c => !c.wet], ['old_sweater', 0.6, '*', 'ae', c => c.sad || c.t.widowed || c.age > 50], ['radio_song', 1, 'ape', 'ae'],
  ['relive_window', 2, 'ape', 'tae', c => c.relive], ['relive_cup', 2, 'map', 'tae', c => c.relive], ['relive_bed', 2.5, 'en', 'ktae', c => c.relive], ['fern_talk', 0.6, 'map', 'ae'], ['crossword', 1.2, 'map', 'ae', c => c.g === 'e' || c.cal.weekend], ['list_of_lists', 0.8, 'mape', 'ae'], ['loud_clock', 1.5, 'p', 'ae', c => c.cal.weekday === 6],
  ['diary', 1, 'en', 'ae', c => c.habit > 0.6], ['jigsaw', 1, 'pe', 'kae', c => c.age > 6 && (c.wet || c.cal.season === 0)], ['sew_button', 0.5, 'pe', 'ae'], ['not_sleeping', 1, 'p', 'ae'],
  ['sunday_call', 1, 'pe', 'ae', c => c.cal.weekday === 6], ['video_call', 0.8, 'pe', 'ae'], ['just_looking', 0.7, 'pen', 'ae', c => c.cal.season === 0], ['slow_dance', 0.7, 'en', 'ae', c => c.couple],
  ['reading_side_by_side', 1.5, 'en', 'ae', c => c.couple], ['whose_turn', 0.5, 'ap', 'ae', c => c.couple], ['sofa_wine', 1, 'en', 'ae', c => c.couple && c.age >= 21],
  ['nobody_home', 1, 'ap', 'a', c => c.kidsHome && !c.cal.weekend],
  // neighbours
  ['neighbour_fence', 1.5, 'ape', 'ae', both(yard, warm)], ['neighbour_sugar', 0.7, 'ap', 'ae'], ['neighbour_stairs', 1.5, 'ape', 'ae', flat], ['neighbour_wall', 0.8, 'en', 'tae', flat],
  ['neighbour_cat', 0.8, 'ape', 'ktae', c => yard(c) && c.t.pet !== 2], ['neighbour_ball', 1, 'p', 'ae', both(yard, warm)],
  // pets
  ['pet_bath', 0.6, 'ap', 'ktae', petOf(1)], ['pet_lap', 2.5, 'pen', 'tae', petOf(2)], ['pet_brush', 0.8, 'ap', 'ktae', c => c.t.pet === 1 || c.t.pet === 2], ['pet_trick', 1.2, 'ap', 'ktae', both(yard, petOf(1))],
  ['pet_supper', 1.2, 'me', 'ktae'], ['pet_secrets', 1.5, 'pe', 'kt'],
  // parents
  ['parent_barefoot', 0.8, 'pe', 'a', small], ['parent_everybody_shoes', 1.2, 'map', 'a', small], ['parent_letting_go', 1.2, 'ap', 'a', both(small, warm)], ['parent_closed_door', 1.5, 'e', 'a', c => c.kidTeen],
  ['parent_treehouse', 0.8, 'ap', 'a', c => small(c) && yard(c) && warm(c) && c.cal.weekend], ['parent_stroller_laps', 3, 'ap', 'a', c => c.kidBaby], ['parent_shoulder', 3, '*', 'a', c => c.kidBaby],
  // later years
  ['elder_radio', 1, 'ap', 'e'], ['elder_spoon', 1.5, 'ap', 'e', c => c.cal.weekend], ['elder_pill_box', 1, 'me', 'e'], ['elder_cards', 1, 'pe', 'e', c => c.t.friendCount > 1],
);

DORM.push(
  ['dorm_labelled_milk', 1, '*', '*'], ['dorm_call_home', 1, 'pe', '*'], ['dorm_window', 1, 'pen', '*'], ['dorm_cards', 1.5, 'pen', '*'], ['dorm_pushups', 0.8, 'map', '*'], ['dorm_haircut', 0.4, 'pe', '*'],
  ['storm_window', 6, '*', '*'], ['snow_sticking', 4, '*', '*'], ['leftovers_midnight', 1.5, 'n', '*'], ['cold_cocoa', 1, 'pe', '*'], ['video_call', 0.6, 'pe', '*'],
);

CARE.push(
  ['care_knitting', 1.5, 'ape', '*'], ['care_crossword', 1.5, 'map', '*'], ['care_radio', 1.5, 'ape', '*'], ['care_hairdresser', 8, 'a', '*', c => c.cal.weekday === 3], ['care_tea_dance', 5, 'p', '*', c => c.cal.weekday === 4],
  ['care_all_verses', 1.5, 'pe', '*'], ['care_watercolours', 4, 'a', '*', c => c.cal.weekday === 1], ['care_robin', 1.5, 'map', '*'], ['care_letter', 1, 'ap', '*'], ['care_who_is_who', 1.5, 'ape', '*'],
  ['care_tea_at_three', 6, 'p', '*'], ['care_second_floor', 1.5, '*', '*'], ['care_old_film', 2, 'e', '*'], ['care_school_visit', 3, 'a', '*', c => !c.cal.weekend && c.cal.season !== 2], ['care_geraniums', 1.2, 'ap', '*'],
  ['care_dominoes', 1.5, 'ape', '*'], ['care_lounge_service', 9, 'a', '*', c => c.cal.weekday === 6], ['care_can_you_hear', 1, 'pe', '*'], ['care_corridor', 1.5, '*', '*'],
  ['care_blood_pressure', 1.5, 'ma', '*'], ['care_table_four', 0.8, 'ape', '*'], ['care_corridor_light', 2, 'en', '*'],
  ['storm_window', 6, '*', '*'], ['snow_sticking', 5, '*', '*'], ['fog_window', 3, 'mape', '*'], ['watch_rain', 2, '*', '*'], ['old_sweater', 0.8, 'pe', '*'], ['hot_fan', 3, 'ape', '*'],
);

SICK.push(['hot_fan', 2, 'ape', 'tae'], ['good_biscuits', 1, 'ape', 'tae'], ['pet_lap', 4, '*', 'tae', petOf(2)], ['baby_carried', 4, '*', 'b'], ['baby_teething', 3, '*', 'b'], ['toddler_same_book', 3, '*', 'dk'],
  ['cartoons', 3, '*', 'dk'], ['rain_race', 3, '*', 'k']);
QUIET.push(['old_sweater', 1.5, '*', 'ae'], ['window_across', 1.5, 'en', 'tae'], ['storm_window', 5, '*', 'ktae'], ['baby_carried', 2, '*', 'b'], ['toddler_same_book', 2, '*', 'd'], ['pet_secrets', 2, '*', 'kt'], ['balcony_street', 1.5, '*', 'ae', balcony]);

KINDER.push(['kindergarten_handprints', 1.5, '*', '*'], ['kindergarten_song', 2, '*', '*'], ['kindergarten_tower', 2, '*', '*'], ['kindergarten_sunflower', 2, '*', '*', warm], ['kindergarten_helmet', 1.5, '*', '*']);
PRIMARY.push(['school_recorders', 1, '*', '*'], ['school_dictation', 2, '*', '*'], ['school_hamster', 1, '*', '*'], ['school_fire_drill', 0.25, '*', '*'], ['school_show_tell', 1.2, '*', '*'], ['school_bean_cups', 1.5, '*', '*', season(1)],
  ['school_daydream', 1.5, '*', '*'], ['rain_race', 1, '*', '*']);
PRIMARY.pop();          // the window of rain_race is at home
HIGH.push(['high_school_note', 1, '*', '*'], ['high_school_chemistry', 1.5, '*', '*'], ['high_school_debate', 0.8, '*', '*'], ['high_school_band', 0.8, '*', '*'], ['high_school_essay', 2, '*', '*'],
  ['high_school_volleyball', 1.2, '*', '*'], ['high_school_window', 1.5, '*', '*']);
CAMPUS.push(['college_printer', 0.8, '*', '*'], ['college_group_work', 1.5, '*', '*'], ['college_posters', 0.6, '*', '*'], ['college_microscope', 1.2, '*', '*'], ['college_essay', 2, '*', '*']);

const DAYCARE = [['daycare_blocks', 3, '*', '*'], ['daycare_paint', 2, '*', '*'], ['daycare_song', 2, '*', '*'], ['daycare_dressup', 1.5, '*', '*'], ['daycare_window', 1, 'p', '*']];
// The day a baby comes home from hospital, seen by the parent.
const ARRIVAL = [['baby_first_evening', 4, '*', '*'], ['parent_rock_baby', 4, '*', '*'], ['parent_feed_baby', 4, '*', '*'], ['parent_shoulder', 3, '*', '*'], ['tea_break', 1, '*', '*'], ['call_family', 2, '*', '*'], ['not_sleeping', 1.5, '*', '*']];

VACATION.beach.push(['vacation_boat_tour', 2, 'ap', '*'], ['vacation_pier_cone', 2, 'pe', '*'], ['vacation_lighthouse', 1.5, 'ap', '*'], ['aquarium_ray', 2, 'ap', 'tae', wet], ['pier_walk', 1, 'pe', 'tae']);
VACATION.mountains.push(['vacation_slope', 6, 'map', '*', c => c.cal.season === 0 && c.age > 5], ['vacation_hot_spring', 2.5, 'pe', '*', c => c.age > 5], ['vacation_village', 1.5, 'ap', '*', warm]);
VACATION.abroad.push(['vacation_desert', 1.2, 'map', '*'], ['vacation_village', 1.5, 'ap', '*'], ['vacation_night_train', 0.8, 'pe', '*'], ['vacation_boat_tour', 1, 'ap', '*'], ['vacation_lighthouse', 0.6, 'ap', '*']);
VACATION.camping.push(['camp_river', 3, 'ap', '*'], ['camp_stars', 5, 'en', '*']);

OUT.push(['relive_bench', 2.5, 'map', 'tae', c => c.relive]);
OUT.push(
  ['baby_cafe', 2, 'ap', 'b'], ['baby_supermarket', 2, 'ap', 'b'], ['baby_swimming', 1.5, 'ap', 'b', c => c.age > 0.4], ['baby_rhymes', 1.5, 'ap', 'b'], ['baby_first_duck', 2, 'ap', 'b'], ['baby_market', 1.5, 'a', 'b'],
  ['baby_car_nap', 1.5, 'pe', 'b'], ['toddler_sandpit', 3, 'ap', 'd', warm], ['toddler_slide', 3, 'ap', 'd'], ['toddler_trains', 1.5, 'ap', 'd'], ['toddler_firetruck', 1, 'ap', 'dk', c => c.age < 7],
  ['market_cherry', 1.2, 'a', 'dk', c => c.cal.weekend], ['bakery_glass', 1.5, 'ma', 'dk'], ['library_story_hour', 1.2, 'ap', 'dk', c => c.age < 8], ['barber_child', 0.8, 'ap', 'dk'], ['dentist_child', 0.5, 'ap', 'k', c => !c.cal.weekend],
  ['aquarium_family', 1.2, 'ap', 'dk', c => c.cal.weekend], ['bowling_child', 1, 'pe', 'k', c => c.age > 5 && c.cal.weekend], ['ice_rink_parent', 2.5, 'ap', 'k', c => c.cal.season === 0 && c.age > 4],
  ['child_pocket_money', 1, 'p', 'k', c => c.age > 6], ['child_goalposts', 2.5, 'p', 'k', c => c.age > 5], ['child_cinema', 1, 'p', 'k', c => c.cal.weekend], ['child_music_lesson', 2, 'p', 'k', c => c.age > 5 && c.commute > 0.6],
  ['child_swans', 2, 'p', 'k', c => c.commute < 0.3], ['child_beans', 1.5, 'ap', 'k', warm], ['child_patience', 1, 'ap', 'k', warm], ['child_climbing', 1, 'p', 'k', c => c.age > 5], ['child_library', 1.5, 'ap', 'k', c => c.age > 5],
  ['child_bikes_family', 1.5, 'ap', 'k', c => c.age > 5 && c.cal.weekend && warm(c)], ['child_market_coin', 1, 'ap', 'k', c => c.age > 6], ['wind_kite', 6, 'ap', 'k'], ['autumn_chestnuts', 3, 'ap', 'dk', season(3)],
  ['teen_nearly_trick', 2, 'p', 't'], ['teen_last_stop', 1, 'pe', 't'], ['teen_babysitting', 1.2, 'pe', 't', c => c.age > 14], ['teen_skipping_stones', 1.5, 'pe', 't', warm], ['teen_four_straws', 2, 'pe', 't'], ['teen_library', 1.5, 'p', 't'],
  ['teen_slow_walk', 5, 'pe', 't', c => c.dating], ['teen_bowling', 1.2, 'pe', 't'], ['teen_square', 1.5, 'pe', 't', warm], ['ice_rink_friends', 2.5, 'pe', 'tae', c => c.cal.season === 0 && c.age < 70], ['college_lawn', 4, 'ap', 'a', c => c.t.inCollege],
  // weather
  ['rain_bus_stop', 1, 'ap', 'tae'], ['ice_penguin', 1.5, 'ap', 'ae', season(0)], ['ice_rink_children', 3, 'ap', 'a', c => small(c) && c.cal.season === 0], ['hot_melting', 6, 'ap', 'ktae', c => c.age > 6], ['wind_kite_children', 6, 'ap', 'a', small],
  ['spring_coats_open', 4, 'ap', 'tae', season(1)], ['spring_blossom', 4, 'ap', 'tae', c => c.cal.season === 1 && phaseOf(c.seed, c.day).blossom > 0.4], ['autumn_mushrooms', 2, 'ap', 'ae', c => c.cal.season === 3 && c.age < 80],
  // food and errands
  ['market_saturday', 6, 'a', 'ae', c => c.cal.weekday === 5], ['market_cheese', 2.5, 'a', 'ae', c => c.couple && c.cal.weekend], ['bakery_dawn', 2, 'm', 'ae'], ['bakery_queue', 4, 'ma', 'ae', c => c.cal.weekday === 6], ['restaurant_alone', 0.8, 'e', 'ae', c => !c.couple],
  ['street_food', 1.2, 'pe', 'tae'], ['cafe_brunch', 1.5, 'a', 'a', c => c.cal.weekend && c.t.friendCount > 1], ['laundromat_spin', 2.5, 'ape', 'a', flat], ['laundromat_spin', 3, 'ape', 'a', c => c.dorm], ['laundromat_socks', 1.5, 'ape', 'a', c => flat(c) || c.dorm],
  ['post_office_queue', 0.8, 'ap', 'ae', c => !c.cal.weekend], ['post_office_parcel', 0.6, 'ap', 'ae', c => !c.cal.weekend], ['post_office_parcel', 4, 'ap', 'ae', c => c.cal.doy > 335 && c.cal.doy < 357 && !c.cal.weekend],
  ['barber_trim', 0.8, 'ap', 'tae'], ['dentist_checkup', 0.4, 'ap', 'tae', c => !c.cal.weekend], ['vet_visit', 0.8, 'ap', 'ktae', c => !c.cal.weekend], ['library_overdue', 0.7, 'ap', 'ktae', c => c.age > 8], ['library_afternoon', 1, 'ap', 'tae'],
  ['polling_vote', 60, 'ap', 'ae', c => c.cal.doy === 312 && c.cal.year % 2 === 0], ['mechanic_noise', 0.5, 'ap', 'ae', c => c.car && !c.cal.weekend], ['neighbour_plants', 0.5, 'ap', 'ae', season(2)],
  // town
  ['square_pigeons', 1.2, 'ap', 'ae'], ['square_silver', 0.7, 'ap', 'ktae', c => c.age > 6], ['aquarium_ray', 0.5, 'ap', 'tae'], ['aquarium_children', 1.2, 'ap', 'a', c => small(c) && c.cal.weekend], ['observatory_visit', 0.6, 'e', 'ktae', c => c.age > 7],
  ['bowling_friends', 1.2, 'e', 'ae', c => c.age < 75], ['bowling_family', 1, 'pe', 'a', c => c.kidsHome && c.cal.weekend], ['karaoke_friends', 0.9, 'e', 'a', c => c.t.friendCount > 1], ['nightclub_night', 2, 'e', 'a', c => c.age < 38 && c.cal.weekday >= 4 && !c.kidsHome],
  ['theatre_evening', 1, 'e', 'ae', c => c.age > 24], ['pier_walk', 1, 'ape', 'tae'], ['harbour_names', 0.8, 'ap', 'ae'], ['river_feet', 1.5, 'p', 'tae'], ['boat_stood_up', 1, 'p', 'tae'], ['lighthouse_walk', 0.6, 'ap', 'ae', c => c.cal.weekend],
  ['countryside_walk', 1.5, 'ap', 'ae', c => c.cal.weekend && c.age < 82], ['hot_spring_steam', 0.5, 'pe', 'ae', c => c.cal.season === 0], ['bike_bells', 1, 'ap', 'tae', c => c.age < 72 && warm(c)], ['bike_family', 1.5, 'ap', 'a', c => small(c) && c.cal.weekend && warm(c)],
  ['slow_train', 0.5, 'ap', 'ae', c => c.cal.weekend], ['climbing_try', 0.4, 'e', 'a', c => c.workday && c.age < 50],
  ['dog_park', 4, 'ap', 'ktae', c => petOf(1)(c) && c.age > 9], ['dog_beach', 1.5, 'ap', 'tae', petOf(1)],
  // parents and later years
  ['parent_sports_day', 4, 'ap', 'a', c => small(c) && !c.cal.weekend && c.cal.season === 1], ['parent_evening', 0.6, 'e', 'a', c => c.kidsHome && !c.cal.weekend && c.cal.season !== 2], ['parent_bench', 2.5, 'ap', 'a', small],
  ['parent_mitten', 2, 'p', 'a', c => c.kidBaby && !c.cal.weekend], ['parent_ballet', 0.8, 'p', 'a', small],
  ['elder_bench', 2.5, 'ap', 'e'], ['elder_computer_class', 1, 'ap', 'e', c => !c.cal.weekend], ['elder_tea_dance', 1.2, 'p', 'e'], ['elder_lunch_club', 1.5, 'a', 'e'], ['elder_water_class', 1.2, 'a', 'e'], ['elder_zoo', 1.5, 'ap', 'e', c => c.cal.weekend],
);

// Trips out of the care home.
const OUT_CARE = [['care_minibus_lake', 3, 'ap', '*', warm], ['care_cake_in_town', 2, 'p', '*', c => c.cal.weekend], ['care_garden_walk', 3, 'ap', '*'], ['library_afternoon', 0.8, 'ap', '*'], ['elder_bench', 2, 'ap', '*'], ['chapel_service', 1, 'a', '*', c => c.cal.weekday === 6]];

// ─── HOBBIES ──────────────────────────────────────────────────────────────────
// Per index of HOBBIES: [sceneId, weight, phases, groups, from skill, to skill, condition?]. Beginners and
// experts do different things; what needs a garden, a garage or a cellar is left out where there is none.

const older = n => c => c.age >= n;
const HOBBY_ROWS = [ [],
  [['hobby_painting', 4, 'ape', 'ktae', 20, 100], ['paint_first_try', 4, 'ape', 'ktae', 0, 40], ['paint_outdoors', 4, 'ap', 'tae', 30, 100], ['paint_class', 4, 'pe', 'tae', 0, 75], ['paint_commission', 3, 'ape', 'tae', 65, 100]],
  [['hobby_guitar', 4, 'ape', 'ktae', 0, 70], ['guitar_blisters', 3, 'pe', 'ktae', 0, 35], ['guitar_porch', 3, 'pe', 'ktae', 35, 100], ['guitar_open_mic', 4, 'e', 'ae', 50, 100]],
  [['garden', 4, 'ap', 'ktae', 0, 100, c => warm(c)], ['garden_seeds', 3, 'map', 'ktae', 0, 100], ['garden_allotment', 4, 'ap', 'ktae', 15, 100, warm], ['garden_tomatoes', 4, 'ap', 'tae', 45, 100, season(2, 3)], ['garden_catalogue', 3, 'pe', 'tae', 0, 100, season(0, 3)], ['garden_center_trip', 2, 'ap', 'ktae', 0, 100]],
  [['hobby_running', 5, 'map', 'ktae', 30, 100, ages(8, 72)], ['run_first', 4, 'mape', 'ktae', 0, 40], ['run_intervals', 4, 'ape', 'tae', 40, 100, ages(12, 75)], ['run_club', 3, 'pe', 'tae', 25, 100, ages(14, 75)], ['run_stretch', 2, '*', 'ktae', 0, 100]],
  [['read_book', 4, 'ape', 'ktae', 0, 100], ['read_library', 3, 'ap', 'ktae', 0, 100], ['read_book_club', 2, 'e', 'ae', 30, 100], ['read_balcony', 4, 'ape', 'ktae', 0, 100], ['read_past_bedtime', 4, 'en', 'ktae', 0, 100], ['browse_books', 2, 'ap', 'ktae', 0, 100]],
  [['hobby_chess', 3, 'ap', 'ktae', 0, 100], ['hobby_chess_club', 4, 'pe', 'ktae', 25, 100], ['chess_problems', 3, 'ape', 'ktae', 45, 100], ['chess_lost_again', 3, 'pe', 'ktae', 0, 50], ['chess_square', 3, 'ap', 'tae', 40, 100]],
  [['hobby_fishing', 4, 'ap', 'ktae', 20, 100], ['fish_river', 4, 'map', 'tae', 55, 100], ['fish_pier', 4, 'ap', 'ktae', 0, 60], ['fish_flies', 3, 'ape', 'ktae', 25, 100]],
  [['hobby_photography', 4, 'ap', 'ktae', 25, 100], ['photo_street', 4, 'ap', 'tae', 30, 100], ['photo_darkroom', 3, 'pe', 'tae', 45, 100], ['photo_lighthouse', 3, 'ap', 'tae', 0, 70], ['photo_thumb', 4, 'ape', 'ktae', 0, 45]],
  [['hobby_cooking', 4, 'ape', 'ktae', 25, 100], ['cook_sauce', 4, 'ape', 'tae', 55, 100], ['cook_class', 4, 'pe', 'tae', 0, 60], ['cook_for_friends', 3, 'e', 'ae', 40, 100], ['cook_smoke', 4, 'pe', 'ktae', 0, 40]],
  [['hobby_woodwork', 4, 'ape', 'ktae', 15, 100], ['wood_birdhouse', 4, 'ape', 'ktae', 0, 45], ['wood_chair', 4, 'ape', 'tae', 55, 100], ['wood_shared_shop', 4, 'pe', 'tae', 0, 100], ['wood_spoon', 3, 'pe', 'ktae', 0, 100]],
  [['hobby_gaming', 4, 'apen', 'ktae', 0, 100], ['game_couch_coop', 3, 'pe', 'ktae', 0, 100], ['game_tournament', 3, 'pe', 'ktae', 55, 100], ['game_stuck', 3, 'apen', 'ktae', 0, 60]],
  [['hobby_dancing', 4, 'pe', 'ktae', 0, 70], ['dance_kitchen', 4, 'ape', 'ktae', 0, 100], ['dance_studio_class', 5, 'pe', 'ktae', 15, 100], ['dance_social', 3, 'e', 'a', 40, 100], ['dance_showcase', 2, 'e', 'ktae', 65, 100]],
  [['cycle_railway', 5, 'ap', 'ktae', 0, 100], ['cycle_hill', 4, 'ap', 'tae', 50, 100, ages(14, 76)], ['cycle_basement', 3, 'ape', 'tae', 25, 100], ['cycle_repair', 3, 'ape', 'ktae', 0, 100]],
  [['swim_slow_lane', 5, 'mape', 'ktae', 25, 100], ['swim_cold_club', 3, 'map', 'tae', 55, 100], ['swim_float', 5, 'ap', 'ktae', 0, 35], ['swim_goggles', 2, 'map', 'ktae', 0, 100]],
  [['climb_yellow', 5, 'pe', 'ktae', 25, 100], ['climb_first_wall', 5, 'pe', 'ktae', 0, 40], ['climb_rock', 3, 'a', 'tae', 60, 100, ages(15, 70)], ['climb_doorframe', 3, '*', 'ktae', 0, 100]],
  [['ski_first_lift', 6, 'ap', 'ktae', 35, 100, c => c.cal.season === 0 && c.age < 78], ['ski_snowplough', 6, 'ap', 'ktae', 0, 45, c => c.cal.season === 0 && c.age < 78], ['ski_wax', 3, 'ape', 'ktae', 20, 100], ['ski_squats', 3, 'mape', 'ktae', 0, 100]],
  [['yoga_mat', 4, '*', 'ktae', 0, 100], ['yoga_class', 5, 'pe', 'tae', 0, 80], ['yoga_sunrise', 4, 'ma', 'tae', 50, 100, warm], ['yoga_balcony', 3, 'map', 'tae', 25, 100, warm]],
  [['football_sunday', 5, 'ap', 'ktae', 20, 100, ages(9, 62)], ['football_garage_door', 4, 'ape', 'ktae', 0, 100, c => c.age < 60], ['football_five', 4, 'pe', 'ktae', 30, 100, ages(9, 58)], ['football_couch', 3, 'pe', 'ktae', 0, 100]],
  [['tennis_wall', 5, 'ap', 'ktae', 0, 50], ['tennis_match', 4, 'ap', 'tae', 45, 100], ['tennis_doubles', 4, 'pe', 'ktae', 20, 100, c => c.age < 80], ['tennis_strings', 3, 'ape', 'ktae', 15, 100]],
  [['surf_carry', 5, 'map', 'tae', 25, 100, c => warm(c) && c.age < 72], ['surf_flat_sea', 4, 'ap', 'tae', 0, 100, warm], ['surf_wax', 3, 'ape', 'ktae', 15, 100], ['surf_carpet', 3, 'ape', 'ktae', 0, 60]],
  [['hike_yellow_marks', 5, 'ap', 'ktae', 0, 70], ['hike_ridge', 4, 'a', 'tae', 55, 100, ages(14, 78)], ['hike_stile', 4, 'ap', 'ktae', 0, 100], ['hike_map', 3, 'pe', 'ktae', 20, 100], ['hike_boots', 3, 'ape', 'ktae', 0, 40]],
  [['bird_hide', 5, 'ap', 'ktae', 15, 100], ['bird_window', 4, 'map', 'ktae', 0, 100], ['bird_dawn', 4, 'ma', 'tae', 50, 100], ['bird_dispute', 3, 'pe', 'tae', 30, 100]],
  [['astro_yard', 7, 'en', 'ktae', 15, 100], ['astro_club', 4, 'e', 'ktae', 20, 100], ['astro_charts', 3, 'pen', 'ktae', 0, 100], ['astro_balcony', 6, 'en', 'ktae', 0, 60]],
  [['bee_hive', 5, 'ap', 'tae', 20, 100, warm], ['bee_yard', 4, 'ap', 'ktae', 35, 100, warm], ['bee_honey', 3, 'ape', 'tae', 45, 100, season(2, 3)], ['bee_chapter_one', 4, 'pe', 'ktae', 0, 45], ['bee_market', 4, 'a', 'ae', 60, 100, c => c.cal.weekend]],
  [['pot_wheel', 5, 'pe', 'ktae', 30, 100], ['pot_collapse', 5, 'pe', 'ktae', 0, 45], ['pot_glaze', 3, 'ape', 'ktae', 15, 100], ['pot_bowls', 2, 'e', 'tae', 60, 100]],
  [['knit_sofa', 4, 'apen', 'ktae', 0, 100], ['knit_circle', 4, 'pe', 'tae', 25, 100], ['knit_three_sleeves', 3, 'ape', 'ktae', 0, 45], ['knit_wool', 3, 'a', 'tae', 0, 100]],
  [['sew_machine', 4, 'ape', 'ktae', 25, 100], ['sew_hem', 4, 'ape', 'ktae', 0, 50], ['sew_fitting', 3, 'pe', 'tae', 55, 100], ['sew_repair_cafe', 4, 'pe', 'tae', 40, 100]],
  [['trains_timetable', 5, 'ape', 'ktae', 30, 100], ['trains_carpet', 4, 'ape', 'ktae', 0, 50], ['trains_forest', 3, 'pe', 'ktae', 25, 100], ['trains_society', 4, 'pe', 'tae', 40, 100], ['trains_numbers', 3, 'ap', 'ktae', 0, 100, older(9)]],
  [['bake_bread', 2, 'ap', 'tae', 20, 100], ['bake_starter', 3, 'map', 'tae', 45, 100], ['bake_sank', 4, 'ape', 'ktae', 0, 45], ['bake_three_tiers', 3, 'ap', 'tae', 65, 100], ['bake_next_door', 2, 'pe', 'ktae', 30, 100], ['bake_with_baker', 4, 'ma', 'tae', 25, 100]],
  [['piano_scales', 4, 'ape', 'ktae', 0, 55], ['piano_lamp', 4, 'en', 'ktae', 40, 100], ['piano_lesson', 4, 'pe', 'ktae', 0, 70], ['piano_recital', 3, 'e', 'ktae', 65, 100]],
  [['sing_shower', 3, 'mpe', 'ktae', 0, 100], ['sing_choir', 5, 'e', 'ktae', 20, 100], ['sing_karaoke', 3, 'e', 'a', 0, 100], ['sing_lesson', 4, 'pe', 'ktae', 0, 60]],
  [['theatre_lines', 4, 'pen', 'ktae', 0, 100], ['theatre_rehearsal', 5, 'pe', 'ktae', 35, 100], ['theatre_third_tree', 5, 'pe', 'ktae', 0, 45], ['theatre_curtain', 3, 'e', 'ktae', 60, 100]],
  [['write_chapter_two', 4, 'apen', 'ktae', 35, 100], ['write_cafe_notes', 4, 'ap', 'tae', 0, 100], ['write_group', 3, 'pe', 'tae', 25, 100], ['write_one_sentence', 3, 'mape', 'ktae', 0, 50]],
  [['collect_sorting', 4, 'ape', 'ktae', 0, 100], ['collect_market', 4, 'a', 'ktae', 0, 100], ['collect_swap', 4, 'pe', 'ktae', 25, 100], ['collect_lecture', 3, 'pe', 'ktae', 55, 100]],
  [['magic_coin', 4, 'ape', 'ktae', 0, 50], ['magic_cards', 4, 'pe', 'ktae', 20, 100], ['magic_square', 3, 'ap', 'tae', 45, 100], ['magic_party', 3, 'p', 'tae', 55, 100]],
  [['moto_chrome', 4, 'ape', 'tae', 0, 100], ['moto_parts', 4, 'ape', 'ktae', 0, 60], ['moto_viewpoint', 5, 'ap', 'ae', 20, 100, c => warm(c) && c.age < 78], ['moto_meet', 3, 'ap', 'ae', 35, 100], ['moto_specialist', 3, 'ap', 'tae', 0, 100]],
];
/** Scenes per hobby index, for the check and for anybody who wants to show a hobby. */
export const HOBBY_SCENES = HOBBY_ROWS.map(rows => rows.map(r => r[0]));
const ROOMS = { 'home/yard': yard, 'home/garage': yard, 'home/attic': yard, 'home/basement': yard, 'home/hobby_room': yard, 'home/laundry': yard, 'home/treehouse': yard, 'home/balcony': balcony };
// In one room, a dorm or a care home, only what fits on a chair or a carpet.
const INDOOR_POSES = new Set(['sit_work', 'sit_read', 'sit_write', 'sit_play', 'knit', 'think', 'paint', 'guitar', 'juggle', 'yoga', 'talk', 'sing', 'photograph', 'telescope', 'exercise']);

/** The hobby rows of today for one side of the front door, `share` times their weight. */
function hobbyRows(c, index, skill, out, share) {
  const list = [];
  for (const [id, w, ph, g, lo, hi, cond] of HOBBY_ROWS[index] ?? []) {
    const sc = SCENES[id], home = zoneOf(sc.location) === 'home';
    if (home === out || skill < lo || skill > hi || !(bits(g, 'bdktae') & c.gBit) || c.wet && sc.weatherSafe === false) continue;
    if (c.homePool !== 'home' && home && !(INDOOR_POSES.has(sc.pose) && !ROOMS[sc.location])) continue;
    if (c.homePool === 'home' && ROOMS[sc.location] && !ROOMS[sc.location](c) || cond && !cond(c) || !castable(c, sc)) continue;
    list.push(today(id, w * share, bits(ph, 'mapen'), sc));
  }
  return list;
}

// ─── RITUALS ──────────────────────────────────────────────────────────────────
// Every few years a person has one weekday evening and one weekend slot that belong to something.
// [sceneId, groups, condition?]; weeks still differ, because one time in five it does not happen.

const RITUALS = {
  week: [['library_afternoon', 'ae'], ['bowling_friends', 'ae'], ['karaoke_friends', 'a'], ['community_evening', 'ae'], ['swim_laps', 'tae'], ['gym_session', 'a'], ['cinema_alone', 'ae'], ['go_to_bar', 'a', older(21)], ['coffee_with_friend', 'ae'],
         ['cafe_alone', 'ae'], ['visit_friend', 'tae'], ['elder_tea_dance', 'e'], ['elder_water_class', 'e'], ['swim_lesson', 'k'], ['child_music_lesson', 'k', older(5)], ['child_swans', 'k'], ['child_climbing', 'k', older(5)], ['child_library', 'k', older(5)],
         ['playdate', 'k'], ['teen_library', 't'], ['teen_four_straws', 't'], ['hang_at_arcade', 't'], ['toddler_slide', 'd'], ['library_story_hour', 'd'], ['baby_rhymes', 'b'], ['baby_swimming', 'b', older(0.4)]],
  weekend: [['market_saturday', 'ae'], ['bakery_queue', 'ae'], ['cafe_brunch', 'a'], ['forest_hike', 'tae'], ['harbour_names', 'ae'], ['visit_parents', 'a', c => c.t.housing !== 0], ['cafe_alone', 'ae'], ['elder_bench', 'e'], ['countryside_walk', 'ae'], ['bike_bells', 'ta'],
            ['stadium_game', 'tae'], ['child_goalposts', 'k', older(5)], ['bakery_glass', 'dk'], ['grandparents_visit', 'dkt'], ['market_cherry', 'dk'], ['teen_square', 't'], ['baby_market', 'b'], ['baby_first_duck', 'b']],
};
function ritualToday(c) {
  if (c.care || c.dorm) return null;
  const r = makeRng(c.seed, 133000 + Math.floor(c.age / 3)), weekend = c.cal.weekend;
  const a = r(), b = r(), pickWeek = r(), pickEnd = r(), viaHobby = r();
  if (c.cal.weekday !== (weekend ? 5 + Math.floor(b * 2) : Math.floor(a * 5)) || c.weekSkip < 0.2) return null;
  if (viaHobby < 0.5 && c.t.hobby) { const own = c.hobbyOut.filter(x => x.w > 0); if (own.length) return own[Math.floor((weekend ? pickEnd : pickWeek) * own.length)].id; }
  const fits = RITUALS[weekend ? 'weekend' : 'week'].filter(([id, g, cond]) => (bits(g, 'bdktae') & c.gBit) && castable(c, SCENES[id]) && (!cond || cond(c)));
  return fits.length ? fits[Math.floor((weekend ? pickEnd : pickWeek) * fits.length)][0] : null;
}

// ─── WORKPLACES ───────────────────────────────────────────────────────────────
// By jobCategory 1 service, 2 professional, 3 trade, 4 creative; see workplace().

const row = (id, w, cond) => [id, w, '*', '*', cond];
const J = (loc, rows, opts) => ({ loc, rows: rows.concat(SHARED_WORK), ...opts });
const SHARED_WORK = [
  row('work_break', 1.2),
  row('work_manage_team', 2, c => c.t.jobTier >= 3), row('work_meeting', 1.5, c => c.t.jobTier >= 3), row('work_phone_call', 1, c => c.t.jobTier >= 4),
];
const OFFICE_ROWS = [row('work_desk', 5), row('work_meeting', 2.5), row('work_phone_call', 1.5), row('work_email', 2), row('work_presentation', 1),
  row('work_paper_jam', 0.6), row('work_office_window', 0.6), row('work_cake_room_two', 0.4)];

const JOBS = {
  1: [ J('store',              [row('work_customer_service', 5), row('work_stock_shelves', 3)], { start: 12 }),
       J('supermarket',        [row('work_checkout', 5), row('work_stock_shelves', 2)], { start: 10 }),
       J('cafe',               [row('work_barista', 5)], { start: 6 }),
       J('restaurant_kitchen', [row('work_kitchen_prep', 3), row('work_kitchen_rush', 4)], { start: 18 }),
       J('restaurant',         [row('work_wait_tables', 5), row('work_kitchen_prep', 1)], { start: 18 }),
       J('salon',              [row('work_cut_hair', 5), row('work_sweep_salon', 1.5)], { start: 13 }),
       J('hospital',           [row('work_nurse_station', 4), row('work_ward_round', 4)], { start: 6, night: 1 }),
       J('transit',            [row('work_drive_route', 5)], { start: 5 }),
       J('hotel',              [row('work_hotel_desk', 5)], { start: 8, night: 1 }) ],
  2: [ J('office',             OFFICE_ROWS, { start: 12, home: 1 }),
       J('office',             OFFICE_ROWS, { start: 11, home: 1 }),
       J('bank',               [row('work_bank_counter', 5), row('work_bank_vault', 1.5), row('work_email', 1)], { start: 12 }),
       J('courthouse',         [row('work_court_case', 3), row('work_legal_papers', 4), row('work_phone_call', 1)], { start: 12 }),
       J('doctor_office',      [row('work_clinic', 5), row('work_ward_round', 2)], { start: 9 }),
       J('hospital',           [row('work_ward_round', 5), row('work_nurse_station', 2)], { start: 5, night: 1 }),
       J('school/classroom',   [row('work_teach_class', 6), row('work_grade_papers', 2)], { start: 9, len: 28 }),
       J('university/lab',     [row('work_lab_bench', 5), row('work_give_lecture', 2), row('work_email', 1)], { start: 13 }),
       J('newsroom',           [row('work_news_desk', 5), row('work_news_deadline', 2)], { start: 14 }) ],
  3: [ J('job_site',           [row('work_physical_labor', 5), row('work_carry_beams', 3), row('work_site_plans', 1.5)], { start: 5 }),
       J('workshop',           [row('work_repair_engine', 5), row('work_sort_engine_tools', 1.5)], { start: 9 }),
       J('workshop',           [row('work_carpentry', 5), row('work_sort_tools', 1.5)], { start: 9 }),
       J('farm',               [row('work_farm_field', 6), row('work_farm_animals', 3), row('work_farm_fence', 2)], { start: 3 }),
       J('factory',            [row('work_assembly_line', 5), row('work_machine_check', 2)], { start: 5, night: 1 }),
       J('garden_center',      [row('work_plant_nursery', 5)], { start: 10 }) ],
  4: [ J('studio',             [row('work_creative_studio', 5), row('work_sketch_ideas', 2)], { start: 14, home: 1 }),
       J('studio',             [row('work_photo_shoot', 5), row('work_sketch_ideas', 1), row('work_email', 1)], { start: 14 }),
       J('concert',            [row('work_record_track', 3), row('work_rehearsal', 4)], { start: 20 }),
       J('venue',              [row('work_stage_rehearsal', 5), row('work_sketch_ideas', 1)], { start: 18 }),
       J('cafe',               [row('work_write_cafe', 3), row('work_write_draft', 4)], { start: 13, home: 1 }),
       J('newsroom',           [row('work_news_desk', 4), row('work_news_deadline', 2), row('work_photo_shoot', 1)], { start: 14 }),
       J('bookshop',           [row('work_library_desk', 5), row('work_write_draft', 1)], { start: 13 }) ],
};

// Season 2 workplaces. `t` matches job titles: with the life at hand, a baker bakes.
const CAKE = [row('work_cake_room_two', 0.3)];
JOBS[1].push(
  J('bakery',         [row('work_bakery_oven', 5), row('work_bakery_counter', 4)], { start: 2, t: /baker|pastry|confection/i }),
  J('barber',         [row('work_barber_chair', 6), row('work_barber_sweep', 1.5)], { start: 12, t: /barber/i }),
  J('market',         [row('work_market_crates', 2), row('work_market_stall', 6)], { start: 3, t: /market|florist|grocer|greengrocer|vendor/i }),
  J('post_office',    [row('work_post_counter', 4), row('work_post_sorting', 4)], { start: 6, t: /post|mail/i }),
  J('call_center',    [row('work_call_headset', 5), row('work_call_script', 3)], { start: 11, home: 1, t: /call|telephon|support|dispatch/i }),
  J('daycare',        [row('work_daycare_jackets', 5), row('work_daycare_nap', 2)], { start: 6, len: 32, t: /nursery|child|nanny|day ?care|kindergarten|au pair/i }),
  J('care_home',      [row('work_care_round', 5), row('work_care_lunch', 2)], { start: 5, night: 1, t: /care |carer|caregiver/i }),
  J('fire_station',   [row('work_fire_waiting', 4), row('work_fire_polish', 3), row('work_fire_cat', 1)], { start: 6, night: 1, t: /fire|paramedic|ambulance/i }),
  J('police_station', [row('work_police_desk', 4), row('work_police_beat', 3)], { start: 7, night: 1, t: /police|security|detective/i }),
  J('airplane',       [row('work_cabin_trolley', 5), row('work_gate_desk', 2)], { start: 6, t: /flight|cabin|steward|purser/i }),
  J('airplane',       [row('work_gate_desk', 5), row('work_phone_call', 1)], { start: 6, t: /pilot|officer$/i }),
  J('train',          [row('work_train_tickets', 5)], { start: 5, t: /conductor|\btrain\b|ticket/i }),
  J('city_square',    [row('work_courier', 5)], { start: 11, t: /courier|delivery|messenger/i }),
  J('bar',            [row('work_bar_shift', 6), row('work_bar_glasses', 1.5)], { start: 40, t: /\bbar(back|tend)|nightlife/i }),
  J('swimming_pool',  [row('work_pool_chair', 6), row('work_pool_lanes', 1)], { start: 8, t: /lifeguard|pool/i }),
  J('gym',            [row('work_gym_trainer', 6), row('work_gym_weights', 1.5)], { start: 10 }),
  J('laundromat',     [row('work_laundry_folding', 6), row('work_laundry_coins', 1.5)], { start: 8 }),
  J('train_station',  [row('work_station_platform', 6)], { start: 4 }),
  J('zoo',            [row('work_zoo_buckets', 4), row('work_zoo_questions', 3)], { start: 6, t: /zoo/i }),
  J('museum',         [row('work_museum_guard', 5), row('work_museum_tour', 3)], { start: 12, t: /museum|cloakroom|tour guide|visitor/i }),
  J('office',         [row('work_reception', 6), row('work_email', 1.5), ...CAKE], { start: 10, t: /reception/i }),
);
JOBS[2].push(
  J('office',         [row('work_code', 6), row('work_meeting', 2), row('work_paper_jam', 0.4), ...CAKE], { start: 15, home: 1, t: /program|develop|software|data|engineer/i }),
  J('office',         [row('work_blueprint', 5), row('work_desk', 3), row('work_site_plans', 1.5), ...CAKE], { start: 13, home: 1, t: /architect|planner|surveyor/i }),
  J('store',          [row('work_pharmacy', 6), row('work_stock_shelves', 1.5)], { start: 11, t: /pharmac|optician/i }),
  J('hospital/room',  [row('work_ward_beds', 5), row('work_ward_round', 2), row('work_email', 1)], { start: 6, night: 1 }),
  J('therapy_office', [row('work_therapy_hour', 6), row('work_therapy_notes', 2)], { start: 13, t: /psycho|therap|clinical/i }),
  J('university/hall', [row('work_lecture_hall', 5), row('work_email', 1.5)], { start: 14 }),
  J('vet',            [row('work_vet_table', 5), row('work_vet_waiting', 2)], { start: 9, t: /\bvet/i }),
  J('dentist',        [row('work_dentist_chair', 5), row('work_dentist_xray', 1.5)], { start: 9, t: /dentist|dental|orthodont/i }),
  J('library',        [row('work_library_counter', 4), row('work_library_return', 4)], { start: 12, t: /librar|archiv/i }),
  J('observatory',    [row('work_observatory', 5), row('work_email', 1.5)], { start: 28, t: /astronom|physic|meteorolog/i }),
  J('aquarium',       [row('work_aquarium_feed', 5), row('work_email', 1)], { start: 10, t: /biolog|zoolog|marine|ecolog/i }),
  J('friend_home',    [row('work_viewing', 5), row('work_phone_call', 2), row('work_email', 1.5)], { start: 14, t: /estate ag|realtor|insurance|sales/i }),
);
JOBS[3].push(
  J('mechanic',       [row('work_mechanic_lift', 5), row('work_mechanic_quote', 1.5)], { start: 8, t: /mechanic/i }),
  J('warehouse',      [row('work_warehouse_aisle', 5), row('work_warehouse_count', 2)], { start: 4, night: 1, t: /warehouse|forklift|logistic|mover/i }),
  J('harbour',        [row('work_boat_catch', 5), row('work_harbour_nets', 4)], { start: 1, t: /fisher|sailor|dock|boat|harbou?r/i }),
  J('rooftop',        [row('work_roof', 6), row('work_carry_beams', 1.5), row('work_site_plans', 1)], { start: 5, t: /roof|chimney|solar/i }),
  J('job_site',       [row('work_wiring', 6), row('work_site_plans', 1)], { start: 6, t: /electric|elevator|lift /i }),
  J('friend_home',    [row('work_pipes', 6), row('work_phone_call', 1)], { start: 8, t: /plumb|heating|tiler/i }),
  J('friend_home',    [row('work_paint_walls', 6), row('work_phone_call', 1)], { start: 8, t: /decorat/i }),
  J('job_site',       [row('work_crane_load', 5), row('work_site_plans', 2), row('work_carry_beams', 1)], { start: 5, t: /crane|construction manager/i }),
  J('workshop',       [row('work_watch_parts', 5), row('work_sort_tools', 1.5)], { start: 10, t: /watchmak|clock/i }),
  J('forest',         [row('work_forest_marks', 4), row('work_forest_logs', 4)], { start: 5, t: /forest/i }),
  J('gas_station',    [row('work_truck_road', 6), row('work_truck_stop', 1.5)], { start: 1, t: /truck|haulage/i }),
  J('gas_station',    [row('work_truck_stop', 5), row('work_phone_call', 1)], { start: 3, t: /pump/i }),
  J('train_station',  [row('work_station_tracks', 6)], { start: 4, night: 1, t: /track worker|railway/i }),
  J('train',          [row('work_train_driver', 5)], { start: 3, night: 1, t: /\btrain\b|locomot/i }),
);
JOBS[4].push(
  J('theatre',        [row('work_theatre_show', 4), row('work_stage_rehearsal', 4)], { start: 28, t: /actor|actress|comed|understudy|artistic director|puppet/i }),
  J('theatre',        [row('work_theatre_set', 5), row('work_sketch_ideas', 1.5)], { start: 12, t: /set design|costume|stage|props|production design/i }),
  J('pottery_studio', [row('work_pottery_cups', 5), row('work_pottery_kiln', 1.5)], { start: 13, t: /potter|ceram|glass|sculpt/i }),
  J('nightclub',      [row('work_dj_booth', 6), row('work_dj_soundcheck', 1.5)], { start: 44, t: /\bdj\b|record label/i }),
  J('museum',         [row('work_museum_restore', 6), row('work_museum_guard', 1)], { start: 12, t: /gallery|restorer|curator/i }),
  J('dance_studio',   [row('work_dance_teach', 5), row('work_sketch_ideas', 0.6)], { start: 18, t: /danc|choreo/i }),
  J('music_room',     [row('work_music_teach', 5), row('work_record_track', 1.5)], { start: 16, t: /music t|composer|pianist|singer|conservatory/i }),
  J('garden_center',  [row('work_flower_wreath', 5), row('work_plant_nursery', 2)], { start: 10, t: /florist|floral/i }),
  J('studio',         [row('work_fashion_pins', 5), row('work_sketch_ideas', 2)], { start: 13, t: /seamstress|fashion/i }),
  J('office',         [row('work_play_test', 5), row('work_code', 3), row('work_meeting', 1)], { start: 14, home: 1, t: /playtest|game/i }),
);
// Titles that belong to the first season's workplaces: [category, index in JOBS[category], title].
for (const [cat, i, t] of [[1, 0, /shop|sales|retail/i], [1, 1, /cashier/i], [1, 2, /barista/i], [1, 3, /cook|chef|dishwash|kitchen/i], [1, 4, /wait|server|sommelier|restaurant/i], [1, 5, /hairdress|beaut|nail|stylist/i], [1, 6, /care worker|orderly|nurse/i],
  [1, 7, /bus|tram|taxi|driver/i], [1, 8, /hotel|housekeep|concierge|bellhop/i], [2, 0, /account|analyst|clerk|manager|civil|bookkeep|consult|market|econom|hr\b/i], [2, 1, /account|analyst|clerk|manager|civil|bookkeep|consult|dispatch|translat/i],
  [2, 2, /bank|teller|broker/i], [2, 3, /law|legal|judge|notary/i], [2, 4, /doctor/i], [2, 5, /nurse|surgeon|midwife/i], [2, 6, /teacher|headm/i], [2, 7, /scien|chemist|professor|lectur|research/i], [2, 8, /journal|press/i],
  [3, 0, /brick|builder|mason|construct|plaster|roofer's/i], [3, 1, /tool|smith|repair/i], [3, 2, /carpent|joiner|cabinet|upholster/i], [3, 3, /farm|shepherd|vintner/i], [3, 4, /machin|weld|print|factory|assembl|tailor/i], [3, 5, /garden|landscap/i],
  [4, 0, /design|illustr|artist|painter|animat|tattoo|creative director/i], [4, 1, /photo|film|camera|runner|executive producer/i], [4, 2, /music|sound/i], [4, 4, /writer|author|poet|novel/i], [4, 5, /journal|report|copywrit|editor|cartoon/i], [4, 6, /editor|critic|translat|book/i]]) JOBS[cat][i].t = t;

/** Where this person works now: by job title and its workplace when the life is given, else drawn once per life and category. */
function workplace(c, life) {
  const jobs = JOBS[c.cat] ?? JOBS[1], u = makeRng(c.seed, 130010 + c.cat)();
  let now = null;
  if (c.t.employed) for (const j of life?.jobs ?? []) if (j.from <= c.day && (j.to == null || c.day < j.to)) now = j;
  const is = j => j.t?.test(now.title), at = j => j.loc === now.work;
  const fits = !now ? [] : [jobs.filter(j => is(j) && at(j)), jobs.filter(is), jobs.filter(at), Object.values(JOBS).flat().filter(at)].find(x => x.length) ?? [];
  return fits.length ? fits[Math.floor(u * fits.length)] : jobs[Math.floor(u * jobs.length)];
}
/** Somebody's first day is at their own place of work, not in just any office: the most usual scene of that job. */
function firstDayAt(c) {
  const id = c.job?.rows.filter(r => /^work_/.test(r[0]) && c.job.loc !== 'office').sort((a, b) => b[1] - a[1])[0]?.[0], sc = SCENES[id];
  return sc ? { as: id, sc: { ...sc, cast: [...new Set(['coworker', ...sc.cast])] } } : null;
}
const CATEGORY = { service: 1, professional: 2, trade: 3, creative: 4 };

const POOLS = { home: HOME, dorm: DORM, care: CARE, sick: SICK, hospital: HOSPITAL, maternity: MATERNITY, newborn: NEWBORN, quiet: QUIET, final: FINAL,
                kinder: KINDER, primary: PRIMARY, high: HIGH, campus: CAMPUS, daycare: DAYCARE, arrival: ARRIVAL, ...VACATION };
// Always possible, one slot or more: used when nothing in the pool fits.
const FALLBACK = { home: 'idle_home', dorm: 'dorm_scroll', care: 'care_window', sick: 'sick_window', hospital: 'hospital_round', maternity: 'hospital_round',
                   newborn: 'newborn_sleep', quiet: 'final_window', final: 'final_window', kinder: 'kindergarten_circle',
                   primary: 'school_blackboard', high: 'school_blackboard', campus: 'college_between', work: 'work_break', daycare: 'daycare_song', arrival: 'parent_shoulder',
                   beach: 'hotel_balcony', mountains: 'hotel_balcony', abroad: 'hotel_balcony', camping: 'camp_fire' };

// ─── WHAT STAYS AFTERWARDS ────────────────────────────────────────────────────
// eventId → how it bends the rest of its day and the days that follow. Everything about aftermath is here.
//   today   pool for the rest of the day, from the first scene of the event on
//   ward    nights in hospital        rest   days in bed at home after that
//   off     days without work or school        stay   days without going out, spent in `pool`
//   fade    until this day the free hours at home still partly belong to `pool`, and evenings out are rare
//   on      { day: scenes } that belong to a later day

const kinOf = e => (/^(child|parent|sibling|grandparent|grandchild)/.exec(e.personId ?? '') ?? ['other'])[0];
const HURT = { today: 'hospital', ward: 3, rest: 7, off: 14, stay: 9, fade: 20, pool: 'recover' };
const WORRIED = { today: 'worry', off: 2, stay: 2, fade: 14, pool: 'worry' };
const PARTED = c => c.livedTogether ? { today: 'split', off: 1, stay: 3, fade: 25, pool: 'split' } : { today: 'quiet', stay: 1, fade: 7, pool: 'quiet' };
const ADOPTION = [['adoption_suitcase', 6, 'map', '*'], ['adoption_room', 6, 'map', '*'], ['adoption_plate', 8, '*', '*'], ['adoption_walk', 8, 'map', '*'], ['adoption_drawing', 8, 'ape', '*'], ['adoption_neighbours', 5, 'map', '*'], ['adoption_hide', 8, 'ape', '*'], ['adoption_bath', 7, 'e', '*'], ['adoption_story', 9, 'en', '*'], ['adoption_door', 6, 'n', '*'], ['call_family', 4, '*', '*'], ...HOME];
POOLS.adoption = ADOPTION;
const BORN = (c, e) => e?.adopted ? { off: 20, stay: 6, fade: 25, pool: e.arrived < 1.2 ? 'arrival' : 'adoption' } : ({ off: c.traits?.sex === 0 ? 30 : 12, stay: 6, fade: 25, pool: 'arrival' });

export const AFTERMATH = {
  partner_death:       { today: 'grief', off: 14, stay: 6, fade: 30, pool: 'grief' },          // funerals are events of their own (THEN in life.js)
  child_death:         { today: 'grief', off: 25, stay: 10, fade: 30, pool: 'grief' },
  parents_divorce:     { today: 'quiet', fade: 12, pool: 'quiet' },
  proposal_rejected:   { today: 'quiet', fade: 9, pool: 'quiet' },
  sibling_fallout:     { fade: 4, pool: 'quiet' },
  wisdom_teeth:        { rest: 1, off: 2, stay: 2, fade: 4, pool: 'recover' },
  big_storm:           { fade: 2, pool: 'upheaval', on: { 1: 'big_storm_after@18:3' } },
  neighbour_feud:      { fade: 1, pool: 'quiet' },
  family_member_death: (c, e) => ({ today: 'grief', pool: 'grief',
                           ...(kinOf(e) === 'child' ? { off: 14, stay: 6, fade: 30 } : /parent|sibling/.test(kinOf(e)) && kinOf(e) !== 'grandparent' ? { off: 5, stay: 3, fade: 14 } : { off: 1, stay: 1, fade: 6 }) }),
  friend_death:        { today: 'grief', off: 1, stay: 2, fade: 8, pool: 'grief' },
  pet_death:           { today: 'quiet', stay: 1, fade: 5, pool: 'quiet' },
  pregnancy_loss:      { today: 'quiet', off: 7, stay: 4, fade: 25, pool: 'quiet' },
  breakup:             PARTED,
  divorce:             c => ({ ...PARTED(c), on: { 12: 'divorce_papers@16:3' } }),
  first_child:         BORN,
  subsequent_child:    BORN,
  marry:               { off: 4, on: { 1: 'wedding_morning_after@12:2' } },
  injury_serious:      HURT,
  serious_accident:    { ...HURT, ward: 5, rest: 9, off: 21, stay: 14, fade: 30 },
  car_crash:           { ...HURT, ward: 2, rest: 4, off: 7, stay: 6, fade: 14 },
  heart_attack:        { ...HURT, ward: 5, rest: 8, off: 25, stay: 13, fade: 30 },
  stroke:              { ...HURT, ward: 6, rest: 8, off: 28, stay: 14, fade: 30 },
  surgery:             { ...HURT, ward: 2, rest: 4, off: 10, stay: 6, fade: 14 },
  hip_replacement:     { ...HURT, rest: 6, off: 20, fade: 25 },
  cancer_diagnosis:    { ...WORRIED, stay: 3, fade: 21 },
  chronic_disease_onset: WORRIED,
  dementia_onset:      WORRIED,
  house_fire:          { today: 'hotel', off: 3, stay: 2, fade: 14, pool: 'upheaval' },
  natural_disaster:    { today: 'upheaval', off: 3, stay: 2, fade: 10, pool: 'upheaval' },
  burglary:            { today: 'upheaval', fade: 5, pool: 'upheaval' },
  arrested:            { today: 'quiet', off: 2, stay: 2, fade: 8, pool: 'quiet' },
  job_loss:            { today: 'jobless', off: 1, stay: 1, fade: 20, pool: 'jobless' },
  fired_scandal:       { today: 'jobless', off: 1, stay: 3, fade: 25, pool: 'jobless' },
  business_failure:    { today: 'jobless', off: 1, stay: 2, fade: 20, pool: 'jobless' },
  bankruptcy:          { today: 'quiet', stay: 1, fade: 10, pool: 'quiet' },
  burnout:             { today: 'quiet', rest: 2, off: 14, stay: 4, fade: 20, pool: 'quiet' },
  depression_episode:  { today: 'quiet', off: 2, stay: 3, fade: 20, pool: 'quiet' },
  last_goodbye:        { today: 'quiet', off: 14, stay: 14, fade: 14, pool: 'quiet' },
};
const FADE = 30;
const ruleOf = (c, e) => { const r = AFTERMATH[e.id]; return typeof r === 'function' ? r(c, e) : r; };

/** What the last weeks still do to this day: { off, stay, ward, rest, share, pool, staged } or null. */
export function aftermathOn(c, life) {
  let out = null;
  for (let n = 1; n <= FADE && n < c.day; n++) for (const e of life?.eventLog.get(c.day - n) ?? []) {
    if (!AFTERMATH[e.id]) continue;
    const was = bondsOf(life).find(b => b.to === c.day - n), r = ruleOf({ traits: c.traits, livedTogether: was ? was.home <= was.to : e.id === 'divorce' }, e);
    out ??= { off: false, stay: false, ward: false, rest: false, share: 0, pool: null, weight: 0, staged: [] };
    const ward = r.ward ?? 0, stay = n <= (r.stay ?? 0), share = stay ? 1 : n <= (r.fade ?? 0) ? 0.75 * (1 - n / (r.fade + 1)) : 0;
    out.off ||= n <= (r.off ?? 0); out.stay ||= stay; out.ward ||= n <= ward; out.rest ||= n <= ward + (r.rest ?? 0);
    if (share > out.share) { out.share = share; out.pool = r.pool; }
    if (r.on?.[n]) out.staged.push({ s: r.on[n].split(' '), free: 1, after: 'quiet' });
  }
  return out;
}

// ─── TWO PEOPLE ───────────────────────────────────────────────────────────────

const bonds = new WeakMap();
/** Relationships of a life: [{ from, home: day they moved in together, to: last day, end: event id }]. */
export function bondsOf(life) {
  let list = bonds.get(life);
  if (list) return list;
  bonds.set(life, list = []);
  const now = () => { const b = list.at(-1); return b && !b.end ? b : null; };
  for (const [day, events] of life.eventLog) for (const { id } of events) {
    if (/^(breakup|divorce|partner_death)$/.test(id)) { const b = now(); if (b) { b.to = day; b.end = id; } }
    else if (/^(meet_partner|workplace_romance|move_in_together|marry)$/.test(id)) {
      let b = now();
      if (!b) list.push(b = { from: day, home: Infinity, to: Infinity, end: null });
      if (/^m[oa][vr]/.test(id)) b.home = Math.min(b.home, day);
    }
  }
  return list;
}
/** Do they live under one roof on this day (its last day included)? Without a life at hand, the married do. */
export function underOneRoof(life, day, t, ids) {
  const bond = life && bondsOf(life).find(b => b.from <= day && day <= b.to);
  return bond ? bond.home <= day : !!t.married || ids.has('divorce');
}
const TENSE_DAYS = 35;

// Only for two who are well: these stop when it gets tense.
const LOVING = new Set(('wake_up_together breakfast_couple cook_together watch_tv_together romantic_evening evening_walk_couple slow_dance reading_side_by_side sofa_wine restaurant_date cinema_date dating_dinner '
  + 'river_feet spring_blossom summer_late_light rain_umbrella_two couple_how_was_it couple_dishes couple_in_the_way couple_nothing couple_salt couple_toothbrushes couple_credits couple_nowhere couple_note').split(' '));
// While a mother is still in hospital, the father is at home without her.
const bornToday = c => (c.events || []).some(e => /^(first|subsequent)_child$/.test(e.id) && !e.adopted);
const mateAway = c => c.father && (bornToday(c) ? c.used.has('child_delivery') : c.newArrival && !c.used.has('bring_baby_home'));
const NEWBORN_CARE = /^parent_(feed|rock|shoulder|stroller)/;
const ALONE = { sleep_together: 'sleep', dinner_couple: 'eat_dinner_alone', cook_together: 'cook_dinner', wake_up_together: 'wake_up', breakfast_couple: 'eat_breakfast_alone' };
const good = c => c.couple && !c.tense, tense = c => c.tense > 0;

HOME.push(
  ['couple_how_was_it', 2, 'pe', 'ae', c => good(c) && c.workday], ['couple_dishes', 1.5, 'pe', 'ae', good], ['couple_in_the_way', 1.2, 'ape', 'ae', good], ['couple_nothing', 2, 'pen', 'ae', good],
  ['couple_salt', 1.5, 'pe', 'ae', good], ['couple_toothbrushes', 1.5, 'en', 'ae', good], ['couple_credits', 2, 'en', 'ae', good], ['couple_nowhere', 3, 'ma', 'ae', c => good(c) && c.cal.weekend && !c.kidSmall], ['couple_note', 0.6, 'ma', 'ae', good],
  ['tense_plates', 5, 'ape', 'ae', tense], ['tense_dishwasher', 8, 'pe', 'ae', tense], ['tense_door', 5, 'pen', 'ae', tense], ['tense_screens', 7, 'en', 'ae', tense], ['couple_quarrel', 4, 'pen', 'ae', tense],
  ['toddler_laps', 3, '*', 'd'], ['toddler_fell', 2.5, '*', 'd'], ['toddler_summit', 2.5, '*', 'd'], ['toddler_ball', 2, '*', 'd'], ['toddler_dizzy', 1.5, '*', 'd'], ['toddler_race', 2, '*', 'd'],
);
const GRIEF = [
  ['grief_say_it_again', 2, '*', 'ae'], ['grief_casserole', 1.5, 'ape', 'ae'], ['grief_papers', 1.5, 'ap', 'ae'], ['grief_coat', 2, '*', 'ktae'], ['grief_visitors', 2, 'ape', 'ae'], ['grief_vases', 1.5, '*', 'tae'],
  ['grief_cold_tea', 2.5, '*', 'tae'], ['grief_photograph', 1.5, 'ap', 'ae'], ['grief_whispering', 4, '*', 'kt'], ['grief_lap', 4, '*', 'dkt'], ['look_at_photos', 2.5, '*', 'ktae'], ['stare_at_ceiling', 2, '*', 'ktae'],
  ['home_chores', 0.8, 'ap', 'ae'], ['laundry', 0.8, 'ap', 'ae'], ['water_plants', 0.8, '*', 'ae'], ['play_with_pet', 1.5, '*', 'ktae'], ['watch_tv_evening', 1.5, 'en', 'tae'], ['evening_bath', 0.8, 'en', 'ae'], ['not_sleeping', 1, 'p', 'ae'],
  ['sit_in_dark', 2, 'en', 'tae'], ['pet_secrets', 2, '*', 'kt'], ['play_toys', 2, '*', 'dk'], ['draw_pictures', 2, '*', 'dk'], ['baby_carried', 3, '*', 'b'], ['baby_mobile', 2, '*', 'b'], ['baby_feeding', 1, '*', 'b'], ['old_sweater', 1, '*', 'ae'],
];
const SPLIT = [
  ['split_one_plate', 2, '*', '*'], ['split_left_side', 2, '*', '*'], ['split_friend', 2.5, 'pe', '*'], ['split_box', 1.5, 'ap', '*'], ['split_typed', 2, '*', '*'], ['divorce_empty_room', 1, 'ape', '*'],
  ['stare_at_ceiling', 2, '*', '*'], ['sit_in_dark', 1.5, 'en', '*'], ['call_family', 1.5, 'pe', '*'], ['tea_break', 1, '*', '*'], ['play_with_pet', 2, '*', '*'], ['watch_tv_evening', 2, 'en', '*'],
];
const RECOVER = [['recover_stairs', 2, '*', 'ktae'], ['recover_pillows', 3, '*', 'ktae'], ['recover_grapes', 2, 'ape', 'ktae'], ['recover_window', 2, '*', 'ktae'], ...SICK.filter(r => r[0] !== 'sick_child_bed'), ['read_book', 1.5, '*', 'ktae'], ['call_family', 1, 'ape', 'ae'],
  ['play_toys', 3, '*', 'dk'], ['toddler_same_book', 2, '*', 'dk'], ['baby_carried', 3, '*', 'b'], ['baby_mobile', 2, '*', 'b']];
const WORRY = [['worry_leaflet', 2, '*', 'tae'], ['worry_ordinary', 2.5, '*', 'tae'], ['worry_calls', 1.5, 'ap', 'tae'], ...QUIET];
const UPHEAVAL = [['upheaval_list', 2.5, '*', 'ae'], ['upheaval_photos', 2.5, '*', 'tae'], ['upheaval_hold', 2, 'ap', 'ae'], ['upheaval_scrub', 2.5, 'ape', 'tae'], ...QUIET];
const JOBLESS = [['jobless_alarm', 2, 'm', 'tae'], ['jobless_adverts', 3, 'ap', 'tae'], ['jobless_dressed', 2, 'ma', 'tae'], ['jobless_weekday', 2, 'ap', 'tae'], ['stare_at_ceiling', 1.5, '*', 'tae'], ['tea_break', 1.5, '*', 'tae'], ['call_family', 1.5, 'pe', 'tae'],
  ['money_worries', 1, 'pe', 'ae'], ['watch_tv_evening', 2, 'en', 'tae'], ['sit_in_dark', 1, 'en', 'tae'], ['play_with_pet', 1.5, '*', 'tae']];
const HOTEL = [['house_fire_hotel', 2, '*', '*'], ['hotel_toothbrush', 3, '*', '*']];
const LAST_WARD = [['final_ward_tree', 3, 'map', 'tae'], ['final_ward_tree', 1, 'map', 'k'], ['final_ward_chairs', 4, 'ape', 'tae'], ['final_ward_corridor', 4, 'en', 'tae'], ['hospital_round', 1.5, '*', '*'], ['hospital_parents', 5, '*', 'bdkt'], ['hospital_visitors', 1, 'pe', 'ae'], ['hospital_stay', 1, '*', 'tae']];
FINAL.push(['final_bed_window', 3, '*', 'tae'], ['final_two_at_a_time', 3, 'ape', 'ae'], ['final_record', 2, 'pe', 'tae'], ['final_doctor_home', 1.2, 'ap', 'tae']);
Object.assign(POOLS, { grief: GRIEF, split: SPLIT, recover: RECOVER, worry: WORRY, upheaval: UPHEAVAL, jobless: JOBLESS, hotel: HOTEL, lastward: LAST_WARD });
Object.assign(FALLBACK, { grief: 'grief_coat', split: 'split_left_side', recover: 'recover_pillows', worry: 'worry_ordinary', upheaval: 'upheaval_scrub', jobless: 'jobless_weekday', hotel: 'hotel_toothbrush', lastward: 'hospital_round', quiet: 'stare_at_ceiling' });

// ─── THE LAST DAY ─────────────────────────────────────────────────────────────
// Only who expects it says goodbye. Everybody else has an ordinary day, and it stops.
//   accident   on the way somewhere            collapse   at an ordinary moment, sometimes with a last hour in hospital
//   asleep     an ordinary day, and no morning ward       in hospital, with visitors, at night
//   farewell   at home (or in the care home), with everyone who can come

const ENDINGS = { accident: [['accident', 1]], overdose: [['collapse', 1]], 'sudden illness': [['collapse', 1]], 'heart attack': [['collapse', 1]], stroke: [['collapse', 1]], 'infant illness': [['ward', 1]],
  'heart disease': [['collapse', 0.4], ['asleep', 0.7], ['ward', 1]], cancer: [['farewell', 0.5], ['ward', 1]], 'chronic disease': [['farewell', 0.4], ['ward', 1]],
  pneumonia: [['ward', 0.8], ['farewell', 1]], dementia: [['asleep', 0.4], ['farewell', 1]], 'old age': [['asleep', 0.5], ['farewell', 1]] };
export const EPILOGUE = ['final_empty_set', 'final_control_room', 'final_walk', 'final_sky_wall', 'final_bow'];
/** How this life ends: 'accident' | 'collapse' | 'asleep' | 'ward' | 'farewell'. */
export function endingOf(cause, seed, day) {
  const u = makeRng(seed, 134000)(), way = (ENDINGS[cause] ?? ENDINGS['old age']).find(x => u < x[1])[0];
  return day < 14 * 365 && (way === 'farewell' || way === 'asleep') ? 'ward' : way;
}

/** Cut the day where the life ends, and let the show say goodbye. */
function lastAct(c, entries, lastStaged, emit) {
  const day = entries.splice(0), night = c.end !== 'accident' && c.end !== 'collapse';
  const awake = Math.max(20, day.findLast(e => SCENES[e.sceneId].pose !== 'sleep' && e.slot < 84)?.slot ?? 20);
  const wish = Math.max(lastStaged, night ? between(c, 66, 84) : Math.min(between(c, 54, 74), awake));
  let i = day.findIndex(e => e.slot + e.duration > wish);
  const place = n => day[n]?.location ?? '', moving = l => /^(car|street|transit|bike_path)/.test(l);
  if (!night) {
    // An accident wants a road; a collapse a home or a pavement. Look for the next good moment, then for the last one.
    const fits = n => n > 0 && day[n].slot >= Math.max(lastStaged, 16) && day[n].slot <= 78 && SCENES[day[n - 1].sceneId].pose !== 'sleep' && (moving(place(n - 1)) || (c.end === 'collapse' && /^(home|care_home|dorm)/.test(place(n - 1))));
    const free = n => n > 0 && day[n].slot >= Math.max(lastStaged, 16) && day[n].slot <= 78 && SCENES[day[n - 1].sceneId].pose !== 'sleep' && zoneOf(place(n - 1)) === 'home';
    const later = day.map((_, n) => n), found = later.find(n => n >= i && fits(n)) ?? later.findLast(n => n < i && fits(n)) ?? later.findLast(free);
    i = found ?? Math.max(1, i);
  }
  const at = night ? wish : day[i].slot;
  for (const e of day) if (e.slot < at) entries.push(e.slot + e.duration > at ? { ...e, duration: at - e.slot } : e);
  while (entries.length && entries.at(-1).duration < SCENES[entries.at(-1).sceneId].minDuration) { const e = entries.pop(); entries.at(-1).duration += e.duration; }
  c.last = null;
  let cur = at;
  const go = (id, n) => { emit(id, cur, n); cur += n; }, was = entries.at(-1)?.location ?? 'home', small = c.age < 14;
  const ward = small ? 'final_death_child' : 'final_death_ward';
  if (c.end === 'accident') {
    if (!moving(was)) go(kid(c) && c.age < 8 ? 'walk_across_town' : 'final_errand', 1);
    if (chance(c, 0.35)) { go('accident_scene', 1); go('ambulance_ride', 1); go('final_emergency', between(c, 2, 6)); go(ward, 1); } else go('final_death_street', 1);
  } else if (c.end === 'collapse') {
    const inside = !moving(was);
    go(inside ? 'final_collapse' : 'final_collapse_street', 1);
    if (!inside || chance(c, 0.6)) { go('ambulance_ride', 1); go('final_emergency', between(c, 2, 6)); go(ward, 1); } else go('final_death_home', 1);
  } else go(c.end === 'ward' ? ward : c.care ? 'final_death_care' : 'final_death_sleep', 1);
  if (SLOTS - cur > 7) go('final_empty_set', Math.min(4, SLOTS - cur - 7));     // about an hour of silence
  const walk = Math.min(3, SLOTS - cur - 5);
  go('final_control_room', 1);
  go('final_walk', walk); go('final_sky_wall', 2); go('final_bow', 2);
  if (cur < SLOTS) go('final_empty_set', SLOTS - cur);                           // behind the end card, until the morning
  return entries;
}

// ─── QUIRKS ───────────────────────────────────────────────────────────────────
// A quirk makes some scenes more frequent. { quirk id: [scenes, factor] }

const QUIRKS = {
  talks_to_plants: ['fern_talk garden_seeds', 6], lists: ['list_of_lists', 6], cold_coffee: ['tea_break', 2], sugar_packets: ['cafe_alone', 2.5], corner_table: ['cafe_alone restaurant_alone', 2.5],
  waves_at_trains: ['toddler_trains slow_train', 5], checks_stove: ['not_sleeping hallway_keys', 3], loses_keys: ['hallway_keys', 6], greets_dogs: ['dog_park pet_trick', 2], looks_up: ['stargazing astro_yard', 4],
  old_radio: ['radio_song elder_radio care_radio', 5], hums: ['radio_song', 3], midnight_snack: ['leftovers_midnight', 6], hums_at_fridge: ['hot_fridge leftovers_midnight', 4], birthday_memory: ['call_family sunday_call', 2.5],
  hates_phone: ['sunday_call video_call call_family', 0.3], window_seat: ['window_across balcony_street', 4], weather_talk: ['storm_window fog_window watch_rain', 3], shoelaces: ['toddler_shoes', 3], last_page: ['read_book', 2],
  saves_string: ['good_biscuits basement_shelves', 4], collects_pebbles: ['pier_walk teen_skipping_stones', 3], keeps_tickets: ['look_at_photos', 2], tells_same_story: ['care_who_is_who care_second_floor', 3], no_umbrella: ['rain_walk', 4],
};
const boosts = new WeakMap();
function quirkBoost(life) {
  if (!life?.quirks?.length) return null;
  let m = boosts.get(life);
  if (!m) { boosts.set(life, m = new Map()); for (const q of life.quirks) { const [ids, k] = QUIRKS[q.id] ?? ['']; if (ids) for (const id of ids.split(' ')) m.set(id, k); } }
  return id => m.get(id) ?? 1;
}

// ─── CONTEXT ──────────────────────────────────────────────────────────────────

const DEFAULTS = { alive: true, health: 80, eduStage: 0, jobTier: 0, incomeLevel: 0, numChildren: 0, friendCount: 0, loneliness: 30,
  wealthLevel: 30, debtLevel: 0, happiness: 60, stress: 30, fitness: 50, fame: 0, knowledge: 30, creativity: 30, karma: 50, hobbySkill: 40, hobby2: 0, cooking: 30,
  pet: 0, grandchildren: 0, countriesVisited: 0, hobby: 0 };

function context(today, traits, events, day, seed, people, life) {
  const t = { ...DEFAULTS };
  for (const k in today) if (today[k] !== undefined && today[k] !== null) t[k] = today[k];
  const age = day / 365.25, cal = calendarFor(seed, day), weather = weatherFor(seed, day);
  const ids = new Set(events.map(e => e.id));
  const g = age < 1.5 ? 'b' : age < 3 ? 'd' : age < 12 ? 'k' : age < 18 && !t.inCollege && !t.retired ? 't'
          : t.retired || age >= 68 ? 'e' : 'a';
  t.housing ??= age < 18 ? 0 : t.inCollege ? 1 : t.wealthLevel > 60 ? 4 : t.wealthLevel > 30 ? 3 : 2;

  const c = { t, traits, day, age, seed, cal, weather, ids, events, g, rng: makeRng(seed, 50000 + day), used: new Map(), last: null, skies: [],
    rows: new Map(), gBit: bits(g, 'bdktae') };
  c.wet      = weather === 'rain' || weather === 'snow';
  c.dorm     = t.housing === 1;
  c.care     = t.housing === 5;
  c.homePool = c.care ? 'care' : c.dorm && g !== 'k' ? 'dorm' : 'home';
  c.yard     = t.housing === 0 || t.housing === 3 || t.housing === 4;
  c.sad      = !!t.depressed || t.happiness < 32 || t.loneliness > 72;
  const bond = life && bondsOf(life).find(b => b.from <= day && day <= b.to);
  // Under one roof: married, or moved in together. On the last day of it, it is `livedTogether`.
  c.livedTogether = underOneRoof(life, day, t, ids);
  c.couple   = (!!t.married || !!t.inRelationship) && c.livedTogether;
  c.tense    = c.couple && bond?.end && bond.end !== 'partner_death' && bond.to > day && bond.to - day <= TENSE_DAYS ? 1 - (bond.to - day) / (TENSE_DAYS + 1) : 0;
  c.after    = aftermathOn(c, life);
  c.dating   = !!t.inRelationship && !t.married && age >= 14;

  // Children at home: exact when `people` is given, else guessed from the parent's age.
  const kids = [];
  if (people && t.numChildren > 0) for (const p of people.values())
    if (String(p.role).startsWith('child_') && p.birthDay <= day && p.deathDay > day) kids.push((day - p.birthDay) / 365.25);
  c.kidsHome = t.numChildren > 0 && (people ? kids.some(a => a < 18) : age < 50);
  c.kidSmall = t.numChildren > 0 && (people ? kids.some(a => a >= 2 && a < 12) : age < 42);
  c.kidBaby  = t.numChildren > 0 && kids.some(a => a < 2);
  c.kidTeen  = t.numChildren > 0 && kids.some(a => a >= 12 && a < 18);
  c.newArrival = kids.some(a => Math.round(a * 365.25) === 1);
  c.father   = traits?.sex !== 0;

  const fixed = makeRng(seed, 130001);
  c.habit = fixed(); c.commute = fixed(); c.commuteLen = 1 + Math.floor(fixed() * 3); c.offDay = Math.floor(fixed() * 5);
  c.owl = fixed() - 0.5; c.mornings = fixed();             // early bird or night owl; how the day begins, two days out of three
  c.car = age >= 18 && age < 82 && (t.wealthLevel > 18 || t.incomeLevel > 25 || c.kidsHome) && c.commute < 0.75;
  const week = makeRng(seed, 135000 + Math.floor(day / 7));
  c.weekDraw = week(); c.weekSkip = week();
  const era = Math.imul(seed ^ Math.floor(age / 6), 0x9E3779B1), now = Math.imul(seed + Math.floor(day / 7), 0x85EBCA6B);
  c.taste = h => { const own = mix(era, h); return (0.35 + 1.9 * own * own) * (0.6 + 0.8 * mix(now, h)); };
  // What they never forget: some things come back in some weeks, and around the day itself; some places are avoided.
  const pulls = life?.marks?.length ? pullsOn(life, day) : {}; c.avoid = c.seek = 0; for (const k in pulls) if (pulls[k] < 0) c.avoid |= THEME_BIT[k]; else c.seek |= THEME_BIT[k];
  const marks = life?.marks?.length ? marksOn(life, day - 25) : [], haunt = makeRng(seed, 136000 + Math.floor(day / 7)); c.relive = null;
  if (marks.length && !t.dementia) { const near = marks.find(m => { const k = (day - m.day) % 365.25; return k < 2 || k > 363.5; }); c.relive = near || (haunt() < 0.22 ? marks[Math.floor(haunt() * marks.length)] : null); }
  const quirk = quirkBoost(life);
  c.boost = c.couple || quirk ? id => (quirk ? quirk(id) : 1) * (LOVING.has(id) ? (c.tense ? 0 : 1.6) : 1) : null;

  c.cat = CATEGORY[t.jobCategory] ?? (t.jobCategory >= 1 ? t.jobCategory | 0 : 1 + Math.floor(makeRng(seed ^ 0x5A5A5A5A, 0)() * 4));
  c.job = workplace(c, life);
  const { hobby, hobby2, hobbySkill } = t, second = hobby2 && hobby2 !== hobby ? hobby2 : 0;
  c.hobbyHome = hobbyRows(c, hobby, hobbySkill, false, 1.5).concat(hobbyRows(c, second, hobbySkill * 0.6, false, 0.7));
  c.hobbyOut  = hobbyRows(c, hobby, hobbySkill, true, 1.8).concat(hobbyRows(c, second, hobbySkill * 0.6, true, 0.8));
  c.ritual = c.after?.share > 0 ? null : ritualToday(c);
  // Most small children with a place at day care spend their weekdays there.
  c.daycare = (g === 'd' || g === 'k' && t.eduStage === 0 && age < 6.5) && c.habit < 0.65 && !cal.weekend && !DAYS_OFF.has(cal.holiday);
  return c;
}

// Two numbers to one in 0..1; cheap, and the same everywhere.
function mix(a, b) { let h = Math.imul(a ^ b, 0x9E3779B1); h ^= h >>> 15; h = Math.imul(h, 0xC2B2AE35); return ((h ^ h >>> 13) >>> 0) / 4294967296; }
const hashOf = id => { let h = 7; for (let i = 0; i < id.length; i++) h = Math.imul(h, 31) + id.charCodeAt(i) | 0; return h; };

// The yearly week away: { type, first, last } or null.
function vacationToday(c) {
  const { cal, t, g } = c;
  if (c.age < 4 || c.age > 84 || c.care || t.disabled && g === 'e') return null;
  const rng = makeRng(c.seed, 131000 + cal.year);
  const willing = rng(), when = rng(), length = 5 + Math.floor(rng() * 5), kind = rng();
  const odds = g === 'k' || g === 't' ? 0.7 : g === 'e' ? (t.wealthLevel > 20 ? 0.55 : 0.15)
             : t.inCollege ? 0.5 : t.employed ? (t.wealthLevel > 12 ? 0.8 : 0.3) : 0.1;
  if (willing > odds) return null;
  const start = when < 0.75 ? 158 + Math.floor(when / 0.75 * 70) : 8 + Math.floor((when - 0.75) * 4 * 40);
  const i = cal.doy - start;
  if (i < 0 || i >= length) return null;
  const summer = start > 100, poor = t.wealthLevel < 25;
  const afraid = !!(c.avoid & THEME_BIT.water);
  const type = !summer ? (kind < 0.6 || poor ? 'mountains' : 'abroad')
             : kind < 0.35 ? (afraid ? 'mountains' : 'beach') : kind < 0.6 || poor ? 'camping' : kind < 0.75 ? 'mountains' : 'abroad';
  return { type, first: i === 0, last: i === length - 1 };
}

// ─── STAGED MOMENTS OF THE DAY ────────────────────────────────────────────────

function holidayStaging(c) {
  const { g, t, cal } = c, young = kid(c), friends = t.friendCount > 0;
  if (c.care) return cal.holiday === 'midwinter' ? ev('care_singalong@34:4') : null;
  switch (cal.holiday) {
    case 'new_year':        return g === 'b' ? null : ev('new_year_brunch@16:3');
    case 'valentine':       return young ? null : t.married || c.dating ? ev('valentine_dinner@52:5') : ev('valentine_single@54:3');
    case 'spring_festival': return g === 'b' || c.wet ? null : ev('spring_festival@36:7');
    case 'midsummer':       return g === 'b' ? null : ev('summer_fireworks@58:3');
    case 'halloween':       return g === 'k' ? ev('trick_or_treat@48:5') : g === 'b' || g === 'd' || c.dorm ? null : ev('hand_out_candy@48:4');
    case 'harvest':         return g === 'b' ? null : ev('harvest_dinner@46:6');
    case 'tree':            return g === 'b' ? null : ev('decorate_tree@50:3');
    case 'midwinter':       return ev(g === 'b' ? 'baby_grandparents@32:4' : 'winter_gifts@14:4');
    case 'new_years_eve':   return young || g === 'e' || !friends ? null : ev('new_year_countdown@70:4');
  }
  return null;
}

function birthdayStaging(c) {
  const { g, t } = c, r = c.rng();
  if (c.care) return ev(t.numChildren > 0 ? 'birthday_care_family@36:3' : 'birthday_care@36:3');
  if (g === 'b' || g === 'd') return ev('birthday_baby@38:3');
  if (g === 'k') return ev('birthday_child@40:6');
  if (g === 't') return ev('birthday_teen@48:4');
  if (t.friendCount > 2 && r < 0.45) return ev('birthday_party@54:7');
  if (t.married || c.kidsHome || (t.friendCount > 0 && r < 0.7)) return ev('birthday_dinner@52:5');
  return ev('birthday_alone@54:2');
}

function collectStaging(c, events) {
  const list = [], seen = new Set(), shown = new Set(), fresh = x => !shown.has(x.split('@')[0]);
  const add = st => { if (st) list.push({ ...st, after: st.today ?? st.after, s: st.s.filter(Boolean).map(x => {
    const [, id, at, dur] = /^(\w+)@(\d+):(\d+)$/.exec(x); return { id, at: +at, dur: +dur }; }) }); };
  for (const e of events) {
    const key = e.id;
    if (seen.has(key)) continue;           // two of a kind on one day share their scenes
    // Two events with the same party (mandatory_retirement, retirement_party) need it once.
    const def = EVENT_STAGING[e.id];
    const st = typeof def === 'function' ? def(c, e) : def;
    seen.add(key);
    if (st) add({ ...st, today: AFTERMATH[e.id] && ruleOf(c, e).today, s: st.s.filter(fresh) });
    if (st) st.s.forEach(x => shown.add(x.split('@')[0]));
  }
  // Good news is told at home the same evening.
  const good = !c.final && !c.care && !c.dorm && !c.after?.stay && list.length === 1 && list[0].s.length && !list[0].free && !list[0].today && !list[0].trip && c.age >= 4 && [...c.ids].find(id => TOLD.has(id));
  if (good) { const { at, dur } = list[0].s.at(-1), slot = Math.max(52, at + dur + 2); if (slot <= 58) add(ev(c.age < 18 ? `good_news_told@${slot}:2` : c.couple ? `good_news_toast@${slot}:2` : `good_news_call@${slot}:1`)); }
  if (!c.final) for (const st of c.after?.staged ?? []) add({ ...st, s: st.s.filter(fresh) });
  if (!c.final && !c.after?.stay && !list.some(x => x.today)) {
    const heavy = list.some(x => inWard(x));
    if (c.cal.birthday && !heavy && !c.ids.has('big_birthday')) add(birthdayStaging(c));
    if (c.cal.holiday && !heavy && !c.vac) add(holidayStaging(c));
  }
  return list;
}

// Events that end with a night in hospital.
const inWard = st => st.after === 'hospital' || st.after === 'maternity';

// Give every staged scene its slots: at the wished time, or in the nearest gap that holds it.
function placeForced(staging, lo, hi) {
  const placed = [];
  const gapAt = (id, at, dur, from) => {
    let best = null, cost = Infinity;
    const sorted = placed.slice().sort((x, y) => x.a - y.a);
    let a = from;
    for (const p of [...sorted, { a: hi, b: hi }]) {
      if (p.a - a >= dur) {
        const start = Math.min(Math.max(at, a), p.a - dur), d = Math.abs(start - at);
        if (d < cost) { cost = d; best = start; }
      }
      a = Math.max(a, p.b);
    }
    return best;
  };
  // A trip to hospital ends the day, so on a crowded day it comes last.
  const list = staging.filter(x => !inWard(x)).concat(staging.filter(x => inWard(x)));
  const others = list.filter(x => !inWard(x) && x.s.length);
  for (const st of list) {
    let from = lo;
    let shift = 0;
    if (inWard(st) && st.s.length && others.length) {
      const end = Math.max(...placed.map(p => p.b)), total = st.s.reduce((n, x) => n + x.dur, 0);
      if (end + total <= hi) { shift = Math.max(0, end + 1 - st.s[0].at); from = Math.min(end + 1, hi - total); }
    }
    for (const x of st.s) {
      const min = SCENES[x.id].minDuration;
      let start = null, dur = x.dur;
      for (const f of from === lo ? [lo] : [from, lo]) {
        for (dur = x.dur; dur >= min; dur--) { start = gapAt(x.id, x.at + shift, dur, f); if (start !== null) break; }
        if (start !== null) break;
      }
      if (start === null) continue;
      placed.push({ a: start, b: start + dur, type: 'forced', id: x.id, zone: zoneOf(SCENES[x.id].location), st });
      from = start + dur;
    }
  }
  return placed.sort((x, y) => x.a - y.a);
}

// ─── THE BASE DAY ─────────────────────────────────────────────────────────────
// Blocks: { a, b, type:'pool'|'fixed'|'free'|'travel'|'forced', pool, zone, id }.
// `pool` on a fixed block is what fills it when an event leaves less than the scene's minimum.

const chance = (c, p) => c.rng() < p;
const between = (c, lo, hi) => lo + Math.floor(c.rng() * (hi - lo + 1));

function sleepScene(c) {
  if (c.vac && !c.vac.last) return c.vac.type === 'camping' ? 'sleep_tent' : 'sleep_hotel';
  if (c.care) return 'sleep_care';
  if (c.homePool === 'dorm') return 'sleep_dorm';
  if (c.g === 'b') return 'sleep_crib';
  if (c.g === 'd' || c.g === 'k' || c.g === 't') return 'sleep_child';
  return c.tense && mix(c.seed, c.day) < c.tense * 0.7 ? 'sleep_sofa' : c.couple ? 'sleep_together' : 'sleep';
}

function schoolLevel(c) {
  const e = c.t.eduStage;
  if (e < 1 || e > 3 || c.age >= 19.5) return null;
  return e === 3 || c.age >= 14 ? 'high' : e === 1 && c.age < 7 ? 'kinder' : 'primary';
}

function planDay(c, staging) {
  const { g, t, cal } = c;
  const blocks = [];
  let cur = 0;
  const push  = (b, len) => { len = Math.min(len, SLOTS - cur); if (len > 0) { blocks.push({ ...b, a: cur, b: cur + len }); cur += len; } };
  const fix   = (id, len, zone = zoneOf(SCENES[id].location), pool = c.homePool) => push({ type: 'fixed', id, zone, pool }, len ?? SCENES[id].defaultDuration);
  const to    = (slot, pool, zone) => push({ type: 'pool', pool, zone }, slot - cur);
  const free  = slot => push({ type: 'free', pool: c.homePool, zone: 'home' }, slot - cur);
  const night = sleepScene(c), owl = n => Math.round(c.owl * n);
  const homeNight = c.vac ? sleepScene({ ...c, vac: null }) : night;
  const asleep = slot => push({ type: 'fixed', id: homeNight, zone: 'home', pool: c.homePool, sleep: 1 }, slot - cur);
  const done  = (bed, tail) => ({ blocks, bed, tail: tail ?? [[night, SLOTS]] });

  const off    = staging.some(x => x.free) || !!c.after?.off;
  const forceW = staging.some(x => x.work), forceS = staging.some(x => x.school);
  const level  = schoolLevel(c);
  c.school = !!level;

  // ── The last day ────────────────────────────────────────────────────────
  if (c.end === 'farewell') {
    asleep(between(c, 2, 7));
    if (g === 'b' || g === 'd') fix('baby_feeding', 1); else fix(c.care ? 'wake_up_care' : 'wake_up', 1);
    fix(c.care ? 'care_breakfast' : chance(c, 0.5) ? 'final_breakfast' : 'final_bed_window', 3);
    to(24, 'final', 'home'); fix('eat_lunch_home', 2); to(48, 'final', 'home');
    if (g !== 'b' && g !== 'd') fix(g === 'k' || g === 't' ? 'dinner_with_parents' : 'eat_dinner_alone', 2);
    to(58, 'final', 'home');
    return done(58);
  }

  // ── Birth ───────────────────────────────────────────────────────────────
  if (c.day === 0) {
    fix('show_premiere', 2, null, 'newborn');
    to(56, 'newborn', 'hospital');
    return done(56, [['newborn_sleep', SLOTS]]);
  }

  // ── Away from home ──────────────────────────────────────────────────────
  if (c.vac) {
    const { type, first, last } = c.vac, camp = type === 'camping';
    const travel = type === 'abroad' ? [['airport_wait', 3], ['airplane_flight', between(c, 7, 12)]]
                 : type === 'mountains' ? [['train_station_wait', 2], ['train_ride', between(c, 4, 8)]]
                 : [['road_trip', between(c, 4, 9)]];
    if (first) {
      asleep(2); fix(kid(c) ? 'wake_up_child' : 'wake_up', 1); fix('bathroom_morning', 1); fix('eat_breakfast_alone', 1);
      fix('vacation_pack', 2); travel.forEach(([id, n]) => fix(id, n, null));
    } else {
      push({ type: 'fixed', id: camp ? 'sleep_tent' : 'sleep_hotel', zone: 'away', pool: type, sleep: 1 }, between(c, 4, 10));
      fix(camp ? 'camp_breakfast' : 'hotel_breakfast', 2, 'away', type);
    }
    if (last) {
      to(22, type, 'away'); travel.forEach(([id, n]) => fix(id, n, null));
      to(50, 'home', 'home'); fix(kid(c) ? 'dinner_with_parents' : 'eat_dinner_alone', 2); to(62, 'home', 'home');
      return done(kid(c) ? 60 : 62);
    }
    to(camp ? 50 : 51, type, 'away');
    if (!camp) fix('vacation_dinner', between(c, 3, 5), 'away', type);
    const bed = g === 'k' ? 60 : 66;
    to(bed, type, 'away');
    return done(bed);
  }

  // ── Ill ─────────────────────────────────────────────────────────────────
  if (c.sick) {
    asleep(between(c, 3, 8));
    const ward = c.inHospital, pool = ward ? (c.final ? 'lastward' : 'hospital') : 'sick', zone = ward ? 'hospital' : 'home';
    if (ward) { blocks[0].id = 'sleep_hospital'; blocks[0].zone = 'hospital'; fix('hospital_round', 1, zone, pool); fix('hospital_meal', 1, zone, pool); }
    else { fix(c.care ? 'wake_up_care' : kid(c) ? 'sick_child_bed' : 'rest_in_bed', 2, zone, pool); fix('take_medication', 1, zone, pool); }
    const bed = kid(c) ? 54 : 60;
    to(bed, pool, zone);
    const dozing = !kid(c) && !ward && !c.care && !c.dorm;
    return done(bed, [[ward ? 'sleep_hospital' : dozing ? 'sleep_fitfully' : night, SLOTS]]);
  }

  // ── Baby and toddler ────────────────────────────────────────────────────
  if (g === 'b') {
    if (c.day === 1 && !c.final) {      // the ride home
      push({ type: 'fixed', id: 'newborn_sleep', zone: 'hospital', pool: 'newborn', sleep: 1 }, 5); to(13, 'newborn', 'hospital'); fix('newborn_ride_home', 2, null);
    } else asleep(between(c, 1, 4));
    fix('baby_feeding', 1); fix('baby_diaper', 1);
    to(Math.max(cur, 11) + between(c, 0, 2), 'home', 'home'); fix('baby_nap', between(c, 4, 6));
    free(27); fix('baby_feeding', 1); to(30, 'home', 'home'); fix('baby_nap', between(c, 5, 7));
    free(47); fix('baby_bath', 2); fix('baby_feeding', 1); fix('baby_lullaby', 1);
    const bed = cur, up = between(c, 68, 86);
    return done(bed, c.age < 0.8 || chance(c, 0.3) ? [[night, up], ['night_feeding_self', up + 1], [night, SLOTS]] : null);
  }
  if (g === 'd') {
    asleep(between(c, 2, 5)); fix('toddler_highchair', 2);
    if (c.daycare && !off) {
      fix('daycare_goodbye', 1); to(24, 'daycare', 'daycare'); fix('daycare_lunch', 2); fix('daycare_nap', between(c, 3, 5)); to(between(c, 36, 40), 'daycare', 'daycare');
    } else { free(24); fix('toddler_highchair', 2); fix('toddler_nap', between(c, 5, 7)); }
    free(47); fix('dinner_with_parents', 2); to(52, 'home', 'home'); fix('child_bath', 2); fix('story_from_parent', 1);
    return done(cur);
  }

  // ── Care home ───────────────────────────────────────────────────────────
  if (c.care) {
    asleep(between(c, 2, 5)); fix('wake_up_care', 1); fix('care_breakfast', 2);
    to(24, 'care', 'home'); fix('care_dinner', 2); push({ type: 'free', pool: 'care', zone: 'home' }, 46 - cur); fix('care_dinner', 2); to(58, 'care', 'home');
    return done(58, chance(c, 0.12) ? [[night, 80], ['care_corridor_light', 81], [night, SLOTS]] : null);
  }

  // ── School children, and children too small for school ──────────────────
  if (g === 'k' || g === 't') {
    const holiday = cal.season === 2 || cal.doy >= 355 || cal.doy < 5 || DAYS_OFF.has(cal.holiday);
    const schoolDay = level && (forceS || (!cal.weekend && !holiday && !off));
    c.school = !!level && !holiday;
    const teen = g === 't';
    asleep(schoolDay ? (teen ? 3 : 4) : teen ? between(c, 8, 16) : between(c, 4, 7));
    if (teen) { fix('wake_up', 1); fix('bathroom_morning', 1); } else { fix('wake_up_child', 1); fix('brush_teeth_child', 1); }
    if (schoolDay) {
      fix('breakfast_with_parents', teen ? 1 : 2);
      if (teen || c.age > 6) fix('pack_own_bag', 1);
      const breakId = level === 'high' ? 'high_school_break' : dryRun(c, 17, 2) < 2 ? 'school_recess_indoor' : 'school_recess';
      const lunch   = level === 'high' ? 'high_school_lunch' : level === 'primary' ? 'school_lunch' : 'kindergarten_lunch';
      if (level === 'kinder') {
        to(24, 'kinder', 'school'); fix(lunch, 2, 'school', 'kinder'); fix('kindergarten_nap', 4, 'school', 'kinder'); to(35, 'kinder', 'school');
      } else {
        to(17, level, 'school'); fix(breakId, 2, 'school', level); to(25, level, 'school');
        fix(lunch, 2, 'school', level); to(level === 'high' ? 38 : 36, level, 'school');
      }
    } else {
      fix(cal.weekend && chance(c, 0.4) ? 'breakfast_with_parents' : teen ? 'eat_breakfast_alone' : 'breakfast_with_parents', teen ? 1 : 2);
      if (c.daycare && !off) {
        fix('daycare_goodbye', 1); to(24, 'daycare', 'daycare'); fix('daycare_lunch', 2); fix('daycare_nap', between(c, 3, 5)); to(between(c, 36, 40), 'daycare', 'daycare');
      } else { if (cur < 24) free(24); fix('eat_lunch_home', 2); }
    }
    free(48 + between(c, 0, 2));
    fix(chance(c, 0.12) ? 'cafeteria_tray_dinner' : 'dinner_with_parents', 2);
    if (teen) { free(64 + (cal.weekend || cal.weekday === 4 ? between(c, 1, 5) : between(c, 0, 2))); return done(cur); }
    to(54 + Math.floor(c.age / 3), 'home', 'home');
    if (c.age < 9 || chance(c, 0.4)) fix('child_bath', 2);
    if (c.age < 9) fix('story_from_parent', 1);
    const bed = cur, bad = bed + between(c, 8, 26);
    return done(bed, chance(c, 0.05) ? [[night, bad], ['bad_dream', bad + 1], [night, SLOTS]] : null);
  }

  // ── Adults ──────────────────────────────────────────────────────────────
  const elder = g === 'e';
  const { job } = c;
  const nightJob = job.night && t.employed && makeRng(c.seed, 132000 + Math.floor(c.age / 2))() < 0.4;
  const weekendJob = c.cat === 1 && c.habit < 0.5;        // some service jobs trade a weekday for Saturday
  const isWorkday = wd => weekendJob ? wd !== 6 && wd !== c.offDay : wd < 5;
  const canWork = t.employed && !DAYS_OFF.has(cal.holiday) && !off;
  const works = forceW || (canWork && isWorkday(cal.weekday));
  const quietDay = !staging.length && !c.after?.off;
  c.workday = works;

  const morning = (wake, brisk) => {
    asleep(wake);
    const dorm = c.homePool === 'dorm';
    fix(dorm ? 'wake_up_dorm' : c.couple && !c.tense && chance(c, 0.7) ? 'wake_up_together' : 'wake_up', 1);
    if (dorm) { fix('dorm_noodles', 1); return; }
    fix('bathroom_morning', !brisk && chance(c, 0.5) ? 2 : 1);
    if (brisk || chance(c, 0.5)) fix('get_dressed', 1);
    const r = chance(c, 0.65) ? c.mornings : c.rng();
    if (t.pet === 1 && r < 0.6) fix('walk_dog', brisk ? 1 : 2);
    else if (r < 0.12 && dryRun(c, cur, 2) === 2 && c.age < 65) fix('morning_jog', 2);
    else if (r < 0.2 && c.age < 80) fix('morning_exercise', brisk ? 1 : 2);
    else if (r < 0.5) fix('morning_coffee', 1);
    else if (r < 0.65) fix('morning_news', 1);
    if (c.kidSmall) { fix('wake_children', 1); if (brisk && cal.season !== 2 && chance(c, 0.5)) fix('pack_school_bag', 1); }
    if (brisk && chance(c, 0.15)) fix('pack_lunch', 1);
    if (c.kidsHome && !brisk && chance(c, 0.45)) fix('sunday_pancakes', 2);
    else if (c.kidsHome) fix('eat_breakfast_family', brisk ? 1 : 2);
    else if (t.housing === 0 && c.age < 40 && !c.couple) fix('breakfast_with_parents', 1);
    else if (c.couple && !(c.tense && chance(c, 0.6))) fix('breakfast_couple', brisk ? 1 : 2);
    else { if (chance(c, 0.5)) fix('make_breakfast', 1); fix('eat_breakfast_alone', 1); }
  };
  const dinner = () => {
    if (c.homePool === 'dorm') { fix('college_cafeteria', 2, 'university', 'dorm'); return; }
    if (c.tense && chance(c, 0.6)) { fix('cook_dinner', 1); fix('tense_dinner', 2); fix('tense_plates', 1); return; }
    const lazy = chance(c, 0.18);
    if (lazy) { fix('order_pizza', 2); return; }
    if (t.housing === 0 && c.age < 40 && !c.couple) { fix('dinner_with_parents', 2); return; }
    fix(c.couple && !c.tense && chance(c, 0.4) ? 'cook_together' : 'cook_dinner', between(c, 1, 3));
    fix(c.kidsHome ? 'eat_dinner_family' : c.couple ? 'dinner_couple' : 'eat_dinner_alone', c.kidsHome || c.couple ? between(c, 2, 3) : between(c, 1, 2));
    if (chance(c, 0.6)) fix('wash_dishes', 1);
  };
  const evening = bed => {
    if (c.kidSmall && c.homePool === 'home') {
      to(54, 'home', 'home'); if (chance(c, 0.6)) fix('evening_bath_children', between(c, 1, 2)); fix('bedtime_story', 1);
    }
    free(Math.max(bed, cur + 1));
    return cur;
  };
  const nightTail = bed => {
    if (c.homePool === 'dorm' || c.care) return null;
    const p = 0.03 + (t.stress > 65 ? 0.12 : 0) + (c.sad ? 0.15 : 0) + (elder ? 0.05 : 0);
    const r = c.rng(), at = Math.min(88, bed + between(c, 6, 18));
    if (c.kidBaby && r < 0.7 && !(c.father && bornToday(c))) return [[night, at], ['night_with_baby', at + 2], [night, SLOTS]];
    if (r < p) return [[night, at], ['insomnia_awake', at + between(c, 2, 4)], [night, SLOTS]];
    return r < p * 2 && c.sad ? [['sleep_fitfully', SLOTS]] : null;
  };
  const late = cal.weekend && cal.weekday === 5 || cal.weekday === 4;

  // Yesterday a child was born: the family comes home.
  if (c.newArrival && !staging.length && c.homePool === 'home' && !t.inCollege) {
    if (c.traits?.sex === 0) { push({ type: 'fixed', id: 'sleep_hospital', zone: 'hospital', pool: 'maternity', sleep: 1 }, between(c, 3, 6)); to(between(c, 14, 18), 'maternity', 'hospital'); }
    else { morning(between(c, 1, 4), true); to(14, 'home', 'home'); fix('child_first_hold', 4, 'hospital', 'maternity'); }
    c.workday = false;
    fix('bring_baby_home', 2, null); to(48, 'arrival', 'home'); dinner(); to(between(c, 62, 66), 'arrival', 'home');
    const bed = cur, at = bed + between(c, 6, 12);
    return done(bed, [[night, at], ['night_with_baby', at + 2], [night, SLOTS]]);
  }

  // Night shift: home at dawn, asleep by daylight, out again after dinner.
  if (nightJob && works && quietDay && c.homePool === 'home' && !forceW) {
    const back = isWorkday((cal.weekday + 6) % 7);
    if (back) {
      fix(travelScene(c, 'work', 'home'), 1, null); fix('eat_breakfast_alone', 2); fix('bathroom_morning', 1);
      push({ type: 'fixed', id: 'sleep_day', zone: 'home', pool: 'home', sleep: 1 }, between(c, 24, 28));
      fix('wake_up', 1);
    } else morning(between(c, 4, 8), false);
    free(50); dinner(); to(62, 'home', 'home');
    to(SLOTS, 'work', 'work');
    return done(SLOTS, []);
  }

  if (t.inCollege) {
    const lectures = (!cal.weekend && cal.season !== 2 && !DAYS_OFF.has(cal.holiday) && !off);
    morning(lectures ? between(c, 5, 10) : between(c, 10, 18) + owl(4), lectures);
    if (lectures) {
      const end = between(c, 34, 44);
      to(25, 'campus', 'university'); fix('college_cafeteria', 2, 'university', 'campus'); to(end, 'campus', 'university');
    } else { if (cur < 24) free(24); if (c.homePool === 'home') fix('eat_lunch_home', 2); }
    free(49 + between(c, 0, 2)); dinner();
    const bed = evening(68 + (late ? between(c, 2, 6) : between(c, 0, 3)));
    return done(bed, nightTail(bed));
  }

  if (works) {
    const start = job.start, len = (job.len ?? 34) + (t.jobTier >= 3 ? 2 : 0);
    const remote = job.home && !forceW && quietDay && c.weekDraw < 0.35 && cal.weekday === 2 + Math.floor(c.habit * 3);
    morning(Math.max(0, Math.min(start - 6, 8)), start < 16);
    if (c.kidSmall && !cal.weekend && cal.season !== 2 && start >= 11 && start < 16) fix('drop_off_children', 1, null);
    if (remote) {
      fix('work_from_home', 24 - cur > 12 ? 12 : 24 - cur); fix('cook_lunch', 1); fix('eat_lunch_home', 1); fix('work_from_home', 10); to(40, 'home', 'home');
    } else {
      if (start > cur + 2) free(start);
      const end = Math.min(start + len, 64), mid = Math.max(cur + 6, Math.min(start + 13, 28));
      to(mid, 'work', 'work');
      const nice = dryRun(c, cur, 3) === 3 && cal.season > 0, atDesk = c.job.loc === 'office' && t.stress > 50;
      const lunch = nice && chance(c, 0.3) ? (chance(c, 0.5) ? 'work_lunch_bench' : 'work_lunch_square') : atDesk && chance(c, 0.3) ? 'work_lunch_desk' : chance(c, 0.25) ? 'work_lunch_cafe' : 'work_lunch_break';
      fix(lunch, between(c, 2, 3), 'work', 'work');
      if (c.t.jobTier >= 2 && c.cat === 2 && quietDay && traitsAmbition(c) > 0.55 && chance(c, 0.1)) { to(end, 'work', 'work'); fix('work_overtime', 5, 'work', 'work'); }
      else to(end, 'work', 'work');
    }
    if (cur < 47) free(47 + between(c, 0, 2));
    if (cur < 58) dinner(); else fix('eat_dinner_alone', 2);
    const bed = evening(Math.max(Math.min(start - 4, 0) + 66 + owl(3) + (late ? between(c, 1, 5) : between(c, 0, 3)), cur + 3));
    return done(bed, nightTail(bed));
  }

  // At home today: weekend, retired, out of work.
  const wake = elder ? between(c, 1, 4) : c.kidSmall ? between(c, 3, 6) : between(c, 4, 9) + owl(6);
  morning(wake, false);
  if (elder && chance(c, 0.4)) fix('morning_news', 1);
  if (cal.weekday === 6 && !c.dorm && (c.habit < 0.2 || (elder && c.habit < 0.45)) && c.weekDraw < 0.8 && cur < 16) fix('chapel_service', 4);
  const lunchAt = between(c, 23, 27);
  free(lunchAt);
  if (chance(c, 0.6)) fix('cook_lunch', between(c, 1, 2));
  fix('eat_lunch_home', between(c, 1, 2));
  if (elder && chance(c, 0.45)) fix('nap', between(c, 3, 5));
  if (c.kidSmall && !cal.weekend && cal.season !== 2) { free(36); fix('pick_up_children', 1, null); }
  free((elder ? 46 : 48) + between(c, 0, 2));
  dinner();
  const bed = evening(elder ? between(c, 60, 64) + owl(3) : 66 + owl(4) + (late ? between(c, 1, 5) : between(c, 0, 3)));
  return done(bed, nightTail(bed));
}

const traitsAmbition = c => c.traits?.ambition ?? 0.5;

// ─── FITTING IT ALL TOGETHER ──────────────────────────────────────────────────

// Coarse place of a location. Moving between two zones takes travel; null is already on the move.
const ZONES = new Map();
function zoneOf(loc) {
  let z = ZONES.get(loc);
  if (z === undefined) ZONES.set(loc, z =
    /^(home|dorm|neighborhood)/.test(loc) ? 'home'
    : /^(car|ambulance|lift|transit|street|gas_station|airport|airplane|train|bike_path|show)/.test(loc) ? null
    : /^(abroad|hotel)/.test(loc) ? 'away' : loc.split('/')[0]);
  return z;
}

const phaseAt = slot => slot < 12 ? 'm' : slot < 24 ? 'a' : slot < 48 ? 'p' : slot < 64 ? 'e' : 'n';

// A row's scene can be cast: nobody is asked to appear who does not exist.
function castable(c, sc) {
  for (const x of sc.cast) {
    if ((x === 'child' || x === 'children') && !(c.t.numChildren > 0)) return false;
    if (x === 'grandchild' && !(c.t.grandchildren > 0)) return false;
    if (x === 'pet' && !(c.t.pet > 0)) return false;
    if ((x === 'friend' || x === 'friends') && !(c.t.friendCount > 0) && !kid(c)) return false;
  }
  return true;
}

const GROWN_UP = /^(spouse|partner|parents?|grandparent|extra:driver)$/;
const PARTING = /^(parting_|breakup_talk)/;
const SOLO = /alone|insomnia|diary|call|typed|crying|secret|work_|_letter|money/;
// Two who live together are mostly in the same room of an evening, whatever else is going on.
const joins = (c, sc, id, slot) => c.couple && !c.tense && !c.after?.stay && /^home\/(living_room|kitchen|dining_room|yard|balcony)/.test(sc.location) && /^(sit|sit_eat|sit_read|sit_drink|cook|clean|think|knit)$/.test(sc.pose) &&
  !SOLO.test(id) && !sc.absent && (slot >= 46 || c.cal.weekend && slot >= 14) && mix(c.seed + slot, c.day) < (slot >= 46 ? 0.75 : 0.45);
const EXTRAORDINARY = new Set(ADVENTURES.flatMap(a => a.scenes.map(x => x.id)));
function castFor(c, sc, id, slot) {
  const out = [];
  if (PARTING.test(id)) return [...sc.cast.map(x => x === 'spouse' || x === 'extra:adult' ? (c.ids.has('divorce') ? 'spouse' : 'partner') : x)];
  for (let x of sc.cast) {
    if (EXTRAORDINARY.has(id) && ((x === 'child' || x === 'children') && !(c.t.numChildren > 0) || x === 'grandchild' && !(c.t.grandchildren > 0) || x === 'pet' && !(c.t.pet > 0))) continue;
    if (x === 'partner' && c.t.married) x = 'spouse';
    else if (x === 'spouse' && !c.t.married && c.t.inRelationship) x = 'partner';
    if (x === 'spouse' && !c.t.married) continue;
    if (x === 'partner' && !c.t.inRelationship) continue;
    if ((x === 'child' || x === 'children') && !(c.t.numChildren > 0)) continue;
    if (x === 'grandchild' && !(c.t.grandchildren > 0)) continue;
    if (x === 'pet' && !(c.t.pet > 0)) continue;
    if (x === 'grandparent' && c.age > 40) continue;
    if ((x === 'friend' || x === 'friends') && !(c.t.friendCount > 0)) {
      if (!kid(c)) continue;
      x = c.g === 't' ? 'extra:teen' : c.g === 'k' ? 'extra:child' : 'extra:toddler';
    }
    if (c.g === 't' && x === 'extra:child' && !sc.location.startsWith('home')) x = 'extra:teen';
    out.push(x);
  }
  // Under 17 somebody else drives, the family if it can.
  if (sc.location === 'car' && c.age < 17 && !out.some(x => GROWN_UP.test(x))) out.push('parents');
  // The one who brings a newborn home without a partner takes a taxi.
  if (sc === SCENES.bring_baby_home && !out.some(x => GROWN_UP.test(x))) out.push('extra:driver');
  // Nobody in the family goes on vacation alone, except to summer camp.
  if (c.vac && !c.vac.solo) for (const x of kid(c) ? ['parents'] : [c.t.married ? 'spouse' : c.couple && 'partner', c.kidsHome && 'children'])
    if (x && !out.includes(x)) out.push(x);
  const mate = c.t.married ? 'spouse' : 'partner';
  if (c.couple && !out.includes(mate) && joins(c, sc, id, slot)) out.push(mate);
  // Whoever holds the baby is named first.
  if (c.age < 1.5) out.sort((x, y) => (HOLDS.test(y) ? 1 : 0) - (HOLDS.test(x) ? 1 : 0));
  return mateAway(c) && /^home/.test(sc.location) ? out.filter(x => x !== mate) : out;
}
const HOLDS = /^(parents?|grandparent)$/;
/** A baby is held, lies, sleeps, eats in a high chair or crawls. It does not sit on the sofa and chat. */
function babyPose(c, sc, cast) {
  if (/^(sleep|lie|crawl|sit_eat)$/.test(sc.pose) || sc.location === 'car') return sc.pose === 'sit_eat' && c.age < 0.45 ? 'lie' : sc.pose;
  if (c.age > 0.75 && /^(walk|idle)$/.test(sc.pose)) return sc.pose;
  return cast.some(x => HOLDS.test(x) || /^extra:(nurse|doctor|teacher|barber|adult)$/.test(x)) ? 'idle' : 'lie';
}

// Rows resolved once: phase and group letters to bit masks, the scene looked up.
const bits = (letters, all) => letters === '*' ? 63 : [...letters].reduce((m, x) => m | 1 << all.indexOf(x), 0);
const PHASE_BIT = { m: 1, a: 2, p: 4, e: 8, n: 16 };
const compiled = new Map();
function compile(rows, gBit) {
  let byGroup = compiled.get(rows);
  if (!byGroup) compiled.set(rows, byGroup = {});
  return byGroup[gBit] ??= rows.filter(r => bits(r[3], 'bdktae') & gBit).map(([id, w, phases, , cond]) => {
    const sc = SCENES[id];
    return { id, w, ph: bits(phases, 'mapen'), cond, sc, hash: hashOf(id), people: sc.cast.some(x => !x.startsWith('extra:')) };
  });
}
const today = (id, w, ph, sc) => ({ id, w, ph, sc, min: sc.minDuration, sky: !!sc.needs || sc.weatherSafe === false });

// The rows possible at all today, weighted by taste, by phase of the day.
function rowsToday(c, rows) {
  let out = c.rows.get(rows);
  if (out) return out;
  const all = [];
  for (const { id, w, ph, sc, cond, hash, people } of compile(rows, c.gBit))
    if (!(c.wet && sc.weatherSafe === false) && (!cond || cond(c)) && (!people || castable(c, sc)))
      all.push(today(id, w * c.taste(hash) * (c.boost ? c.boost(id) : 1), ph, sc));
  if (rows === OUT) all.push(...c.hobbyOut);
  else if (rows === HOME || rows === DORM || rows === CARE) all.push(...c.hobbyHome);
  out = [1, 2, 4, 8, 16].map(bit => all.filter(x => x.ph & bit));
  c.rows.set(rows, out);
  return out;
}

// The themes of every scene as bits, so that the inner loop below only compares numbers.
const THEME_BIT = Object.fromEntries(Object.keys(THEMES).map((k, i) => [k, 1 << i])), themeBits = new Map();
const themesOf = (id, sc) => { let b = themeBits.get(id); if (b === undefined) { b = 0; for (const k in THEME_BIT) if (inTheme(k, id, sc.location)) b |= THEME_BIT[k]; themeBits.set(id, b); } return b; };
const fitWeight = new Float64Array(1024), fitIndex = new Uint16Array(1024);
function choose(c, rows, slot, room, fade) {
  const list = rowsToday(c, rows)[31 - Math.clz32(PHASE_BIT[phaseAt(slot)])], { used, last } = c;
  const away = mateAway(c), no = c.free ? 0 : c.avoid, yes = c.free ? 0 : c.seek;
  let total = 0, n = 0;
  for (let i = 0; i < list.length; i++) {
    const x = list[i];
    if (x.min > room || away && (LOVING.has(x.id) || x.sc.cast[0] === 'spouse' || NEWBORN_CARE.test(x.id)) || x.id === last || x.sky && !fair(c, x.sc, slot, x.min)) continue;
    let w = x.w; if (no || yes) { const b = themesOf(x.id, x.sc); if (b & no) continue; if (b & yes) w *= 1.7; }
    const times = used.get(x.id) ?? 0; if (times) w *= fade ** times;
    if (w > 0) { fitIndex[n] = i; fitWeight[n++] = w; total += w; }
  }
  if (!n && no) { c.free = true; const id = choose(c, rows, slot, room, fade); c.free = false; return id; }
  if (!n) return null;
  let r = c.rng() * total, i = 0;
  while (i < n - 1 && (r -= fitWeight[i]) >= 0) i++;
  return list[fitIndex[i]].id;
}

function durationOf(c, id, room, slot) {
  const sc = SCENES[id];
  const d = Math.round(sc.defaultDuration * (0.7 + c.rng() * 0.6));
  const n = Math.min(room, sc.maxDuration, Math.max(sc.minDuration, d));
  return sc.weatherSafe === false ? Math.max(sc.minDuration, dryRun(c, slot, n)) : n;      // back before the rain
}

// Cut the base blocks around the staged scenes, and let `after` change the rest of the day.
function carve(blocks, forced, bed) {
  const out = [];
  const mood = a => forced.reduce((m, f) => f.st.after && (f.st.today ? f.st.s[0].id : f.st.s.at(-1).id) === f.id && f.b <= a ? f.st.after : m, null);
  for (const blk of blocks) {
    let a = blk.a;
    const end = Math.min(blk.b, bed);
    const add = (from, till) => {
      if (till <= from) return;
      const m = blk.sleep ? null : mood(from);
      // Half an hour between two scenes of the same event is the way from one to the other.
      const f1 = forced.find(f => f.b === from), f2 = forced.find(f => f.a === till);
      if (f1 && f2 && f1.st === f2.st && till - from <= 2 && f1.zone !== f2.zone) {
        out.push({ a: from, b: till, type: 'travel', from: f1.zone, to: f2.zone, zone: null });
        return;
      }
      let next = { ...blk, a: from, b: till };
      if (m === 'hospital' || m === 'maternity') next = { a: from, b: till, type: 'pool', pool: m, zone: 'hospital' };
      else if (m === 'rest')  next = { a: from, b: till, type: 'pool', pool: 'sick', zone: 'home' };
      else if (m === 'hotel') next = { a: from, b: till, type: 'pool', pool: m, zone: 'away' };
      else if (m && m !== 'home') next = { a: from, b: till, type: 'pool', pool: m, zone: 'home' };
      else if (m === 'home' && blk.zone === 'work') next = { a: from, b: till, type: 'free', pool: 'home', zone: 'home' };
      out.push(next);
    };
    for (const f of forced) {
      if (f.b <= a || f.a >= end) continue;
      add(a, f.a);
      a = f.b;
    }
    add(a, end);
  }
  return out.concat(forced).sort((x, y) => x.a - y.a);
}

// Turn part of a free block into a stay somewhere else.
function outings(c, blk, depth = 0) {
  // The days after belong to what happened; later only some of the hours do.
  if (c.after?.pool && !blk.eased && (c.after.stay || c.rng() < c.after.share)) return [{ a: blk.a, b: blk.b, type: 'pool', pool: c.after.pool, zone: 'home' }];
  blk = { ...blk, eased: 1 };
  const len = blk.b - blk.a;
  const home = (a, b) => ({ a, b, type: 'pool', pool: blk.pool, zone: 'home' });
  const eve = blk.a >= 48, shy = c.traits?.introversion ?? 0.5;
  let p = kid(c) ? (c.g === 'b' ? 0.45 : 0.55) : c.g === 'e' ? 0.6 - Math.max(0, c.age - 75) * 0.02 : c.workday ? 0.4 : 0.68;
  p += (0.5 - shy) * 0.35 - (c.sad ? 0.2 : 0) + (c.cal.weekend ? 0.1 : 0) - (eve ? 0.12 : 0) - (c.kidSmall && eve ? 0.2 : 0) - depth * 0.15 - (c.bigDay ? 0.5 : 0) - (c.after?.share ?? 0) * 0.5;
  if (c.care) p = 0.22;
  const lead = len > 7 ? Math.floor(c.rng() * Math.min(5, len - 6)) : 0, at = blk.a + lead;
  const due = c.ritual && !c.used.has(c.ritual) && !c.bigDay && (blk.a >= 36 || !c.workday) && SCENES[c.ritual].minDuration <= blk.b - at - 2 && fair(c, SCENES[c.ritual], at + 1, SCENES[c.ritual].minDuration);
  if (len < 5 || c.rng() > (due ? 0.92 : p)) return [home(blk.a, blk.b)];
  const id = due ? c.ritual : choose(c, c.care ? OUT_CARE : OUT, at + 1, blk.b - at - 2, 0);
  if (!id) return [home(blk.a, blk.b)];
  c.used.set(id, 1);
  const dur = Math.min(durationOf(c, id, blk.b - at - 2, at + 1), 16);
  // The outing block includes its way there, taken back by addTravel.
  const start = at + 1, end = start + dur, zone = zoneOf(SCENES[id].location) ?? 'out';
  const rest = blk.b - end > 1 ? (blk.b - end >= 9 && depth < 1 ? outings(c, { ...blk, a: end }, depth + 1) : [home(end, blk.b)]) : [];
  const before = lead + 1 > 0 ? [home(blk.a, start)] : [];
  const stay = { a: start, b: rest.length ? end : blk.b, type: 'fixed', id, zone, pool: blk.pool };
  if (stay.b - stay.a > SCENES[id].maxDuration) { stay.b = end; return [...before, stay, home(end, blk.b)]; }
  return [...before, stay, ...rest];
}

// Blocks that changed too much to keep their scene fall back to a pool; neighbours that match merge.
function settle(c, list) {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    let blk = list[i];
    const len = blk.b - blk.a;
    if (blk.type === 'fixed' && len < SCENES[blk.id].minDuration)
      blk = { ...blk, type: 'pool', zone: blk.zone === 'work' || blk.zone === 'school' || blk.zone === 'away' ? blk.zone : 'home' };
    if (blk.type === 'pool' && (blk.zone === 'work' || blk.zone === 'school' || blk.zone === 'university') && len < 4) {
      const near = [out.at(-1), list[i + 1]].some(n => n && n.zone === blk.zone);
      if (!near) blk = { ...blk, pool: c.homePool, zone: 'home' };
    }
    const prev = out.at(-1);
    if (prev && blk.type === 'pool' && prev.type === 'pool' && prev.pool === blk.pool && prev.zone === blk.zone) prev.b = blk.b;
    else out.push({ ...blk });
  }
  return out;
}

const AT_WORK = new Set(['office', 'cafeteria']);

function addTravel(c, list, tailZone) {
  const resort = z => z === 'away' || z === 'beach' || z === 'mountain';
  const same = (x, y) => x === y || x === null || y === null || (c.vac && resort(x) && resort(y)) ||
    (x === 'work' && (AT_WORK.has(y) || y === zoneOf(c.job.loc))) || (y === 'work' && (AT_WORK.has(x) || x === zoneOf(c.job.loc)));
  const out = [];
  const spare = x => x.type === 'forced' || x.sleep ? 0 : x.b - x.a - (x.type === 'fixed' ? SCENES[x.id].minDuration : 0);
  const items = [...list, { a: SLOTS, b: SLOTS, type: 'forced', zone: tailZone, end: 1 }];
  for (let i = 0; i < items.length; i++) {
    const blk = items[i];
    let prev = out.at(-1);
    if (prev && !same(prev.zone, blk.zone)) {
      // A minute at home between two places is not worth the detour.
      const next = items[i + 1];
      if (blk.type === 'pool' && blk.zone === 'home' && blk.b - blk.a <= 2 && next && !next.end && next.zone && next.zone !== 'home') {
        if (next.zone === prev.zone) { out.push({ a: blk.a, b: blk.b, type: 'fixed', id: prev.zone === 'hospital' ? 'hospital_corridor' : 'people_watching', zone: null, pool: c.homePool }); continue; }
        out.push({ a: blk.a, b: blk.b, type: 'travel', from: prev.zone, to: next.zone, zone: null });
        continue;
      }
      const commute = prev.zone === 'work' || blk.zone === 'work';
      const want = commute && (prev.zone === 'home' || blk.zone === 'home') ? c.commuteLen : 1;
      const fromNext = Math.min(want, spare(blk)), fromPrev = fromNext ? 0 : Math.min(want, spare(prev));
      const step = { type: 'travel', from: prev.zone, to: blk.zone, zone: null };
      if (fromNext > 0) { out.push({ ...step, a: blk.a, b: blk.a + fromNext }); blk.a += fromNext; }
      else if (fromPrev > 0) {
        prev.b -= fromPrev;
        const a = prev.b;
        if (prev.b === prev.a) out.pop();
        out.push({ ...step, a, b: a + fromPrev });
      }
    }
    if (!blk.end && blk.b > blk.a) out.push(blk);
  }
  return out;
}

const RUSHED = ['serious_accident', 'injury_serious', 'car_crash', 'heart_attack', 'stroke', 'broken_bone'];
function travelScene(c, from, to, slot, len) {
  const homeward = to === 'home', { g } = c;
  const nice = !isWet(sky(c, slot)), ride = dryRun(c, slot, len) === len && c.cal.season > 0 && c.age < 66, r = c.rng();
  if (c.grave && homeward && /^(hospital|cemetery|venue)$/.test(from)) return 'ride_in_silence';
  if (g === 'b' || g === 'd') return to === 'hospital' ? 'drive_to_hospital' : r < 0.4 && fair(c, SCENES.stroller_ride, slot, len) ? 'stroller_ride' : 'ride_with_parents';
  if (c.care && to !== 'hospital' && to !== 'cemetery') return 'taxi_ride';
  if (to === 'hospital') return RUSHED.some(id => c.ids.has(id)) ? 'ambulance_ride' : 'drive_to_hospital';
  if (to === 'cemetery') return 'drive_to_funeral';
  if (kid(c) && (from === 'school' || to === 'school') && from !== 'home' && !homeward) return 'school_bus';      // an outing with the class
  if (g === 'k') {
    if (to === 'school') return c.commute < 0.35 ? 'drive_to_school' : c.commute < 0.65 && nice ? 'walk_to_school_parent' : 'school_bus';
    if (from === 'school' && homeward) return c.commute < 0.5 || !nice ? 'school_bus' : c.age < 9 ? 'ride_with_parents' : 'walk_home';
    return 'ride_with_parents';
  }
  if (g === 't') {
    if (to === 'school') return ride && c.commute < 0.25 ? 'cycle_to_school' : c.commute < 0.5 && nice ? 'walk_to_school' : c.commute < 0.8 ? 'school_bus' : 'drive_to_school';
    if (from === 'school' && homeward) return c.commute < 0.5 && nice ? 'walk_home' : 'school_bus';
    return r < 0.4 ? 'bus_across_town' : r < 0.75 && nice ? 'walk_across_town' : 'ride_with_parents';
  }
  const wheels = c.commute > 0.82 && c.commute <= 0.9, rails = c.commute > 0.75 && c.commute <= 0.82;
  if (to === 'work' && (rails || wheels && ride)) return rails ? 'train_to_work' : 'cycle_to_work';
  if (from === 'work' && homeward && (rails || wheels && ride)) return rails ? 'train_home' : 'cycle_home';
  if (to === 'work') return c.car ? 'drive_to_work' : c.commute > 0.9 || c.commute < 0.1 ? 'walk_to_work' : 'commute_bus_to_work';
  if (from === 'work' && homeward) return c.car ? 'drive_home' : c.commute > 0.9 || c.commute < 0.1 ? 'walk_home' : 'commute_bus_home';
  if (to === 'university' || (from === 'university' && homeward)) return c.homePool === 'dorm' ? 'walk_to_campus' : homeward ? 'commute_bus_home' : 'bus_across_town';
  if (c.car && r < 0.75) return homeward ? 'drive_home' : 'drive_across_town';
  if (r < 0.3 && nice && c.age < 80) return homeward ? 'walk_home' : 'walk_across_town';
  if (r > 0.85 || c.age > 82) return 'taxi_ride';
  return homeward ? 'commute_bus_home' : 'bus_across_town';
}

// The same way in other weather.
function inWeather(c, id, slot) {
  const { kind } = sky(c, slot), sc = SCENES[id];
  if (sc.pose === 'sit_drive' && sc.location === 'car' && !sc.cast.length) return kind === 'rain' ? 'drive_in_rain' : kind === 'snow' ? 'drive_in_snow' : id;
  return kind === 'rain' && sc.pose === 'walk' && sc.location === 'street' && c.age >= 12 ? 'walk_in_rain' : id;
}

/**
 * Generate a complete 96-slot day schedule deterministically.
 *
 * @param {object} today       Result of getDay(buf, currentDay); missing keys get defaults
 * @param {object} traits      { sex, introversion, ambition, resilience, baseHealth }
 * @param {Array}  dayEvents   eventLog.get(currentDay) || []
 * @param {number} currentDay  Day index (0–36500)
 * @param {number} masterSeed  uint32; same seed → same schedule
 * @param {Map}    [people]    simulateLife().people; optional, makes the ages of the children exact
 * @param {object} [life]      simulateLife(); optional, for the job title and the quirks
 * @returns {Array<{slot, duration, sceneId, location, label, pose, cast, absent?}>}
 */
export function generateDaySchedule(today, traits, dayEvents, currentDay, masterSeed, people, life) {
  let events = dayEvents ?? [];
  if (currentDay === 0 && !events.some(e => e.id === 'birth')) events = [{ id: 'birth' }, ...events];
  if (life?.marks) traits = traitsOn(life, currentDay);
  const c = context(today, traits, events, currentDay, masterSeed, people, life);

  c.final = c.ids.has('premature_death') || c.ids.has('death_cap') || (today.alive === false && currentDay > 0);
  if (c.final) c.end = endingOf(events.find(e => e.cause)?.cause ?? life?.causeOfDeath, masterSeed, currentDay);
  const illToday = c.ids.has('illness_acute');
  c.inHospital = !!c.t.sick && c.t.health < 18 && c.weekDraw < 0.5;
  if (c.end) c.inHospital = c.end === 'ward';
  c.sick = !!c.t.sick && !illToday && !c.final && (c.inHospital || c.t.health < 45 || c.rng() < 0.65);
  if (c.end === 'ward') c.sick = true;
  if (c.end) c.after = null;
  if (c.after && (c.after.ward || c.after.rest) && currentDay > 1) { c.sick = true; c.inHospital = c.after.ward; }
  c.vac = c.final || c.after?.stay || c.after?.off || c.sick || currentDay === 0 ? null : vacationToday(c);

  const staging = collectStaging(c, events);
  const trip = c.final ? null : staging.find(x => x.trip);
  if (trip) c.vac = { type: trip.trip, first: false, last: false, solo: !!trip.solo };
  else if (events.some(e => EVENT_STAGING[e.id])) c.vac = null;     // things that happen, happen at home
  c.bigDay = staging.some(x => x.s.length && x.free);
  if ((trip || c.bigDay) && !c.final) c.sick = false;
  c.grave = c.after?.pool === 'grief' || staging.some(x => x.today === 'grief');

  const plan = planDay(c, staging);
  const firstWaking = plan.blocks.find(x => !x.sleep);
  const lo = currentDay === 0 ? 2 : Math.min((firstWaking?.a ?? 0) + 3, 14);
  // Staged scenes stay clear of sleep; a late one keeps us up .
  const hi = 76;
  const wakeAt = firstWaking?.a ?? 0;
  const forced = placeForced(staging, Math.max(lo, wakeAt + 1), hi);
  const lastEnd = forced.length ? forced.at(-1).b : 0;
  const bed = lastEnd < plan.bed ? plan.bed : lastEnd + 2;
  if (bed > plan.bed) plan.blocks.push({ a: plan.bed, b: bed, type: 'pool', pool: c.vac ? c.vac.type : c.homePool, zone: c.vac ? 'away' : 'home' });

  let tail = plan.tail;
  const hospital = forced.some(f => inWard(f.st));
  if (hospital) tail = [['sleep_hospital', SLOTS]];
  else if (forced.some(f => f.st.hotel)) tail = [['sleep_hotel', SLOTS]];
  else if (bed > plan.bed) tail = [[tail.at(-1)?.[0] ?? 'sleep', SLOTS]];

  let list = carve(plan.blocks, forced, bed);
  list = settle(c, list.flatMap(x => x.type === 'free' ? outings(c, x) : [x]));
  const tailZone = !tail.length ? null : hospital || c.inHospital || currentDay === 0 ? 'hospital' : c.vac && !c.vac.last || forced.some(f => f.st.hotel) ? 'away' : 'home';
  list = addTravel(c, list, tailZone);

  // ── Fill ────────────────────────────────────────────────────────────────
  const entries = [];
  const inTown = loc => /^(museum|restaurant|bar)/.test(loc);
  const emit = (id, slot, duration) => {
    if (ALONE[id] && mateAway(c) && duration <= SCENES[ALONE[id]].maxDuration) id = ALONE[id];
    const first = id === 'first_day_at_work' ? firstDayAt(c) : null, sc = first ? { ...first.sc, label: SCENES[id].label } : SCENES[id];
    let prev = entries.at(-1);
    // On vacation the hotel is next to everything except the town.
    if (c.vac && prev && prev.location !== sc.location && zoneOf(prev.location) && zoneOf(sc.location) &&
        (inTown(prev.location) || inTown(sc.location)) && duration > sc.minDuration) {
      emit('vacation_stroll', slot++, 1); duration--; prev = entries.at(-1);
    }
    c.last = id;
    c.used.set(id, (c.used.get(id) ?? 0) + 1);
    if (prev && prev.sceneId === id && prev.duration + duration <= sc.maxDuration) { prev.duration += duration; return; }
    // Residents of a dorm or a care home do at their place what others do at home.
    const location = sc.location.startsWith('home') && c.homePool !== 'home' ? (c.care ? 'care_home' : 'dorm/room') : sc.location;
    const e = { slot, duration, sceneId: id, location, label: sc.label, pose: sc.pose, cast: castFor(c, sc, id, slot) };
    if (c.age < 1.5 && !sc.absent) e.pose = babyPose(c, sc, e.cast);
    if (sc.absent) e.absent = true;
    if (id.startsWith('heirloom_')) e.thing = c.events.find(x => x.thing)?.kind;      // a model of render/gear.js
    if (c.relive && id.startsWith('relive_')) { e.label = c.relive.recall; e.mark = c.relive.id; }
    if (first) e.as = first.as;
    entries.push(e);
  };
  const fill = (rows, fallback, fade, a, b) => {
    while (a < b) {
      let id = choose(c, rows, a, b - a, fade), d;
      if (id) d = durationOf(c, id, b - a, a);
      else {
        const prev = entries.at(-1);
        if (prev && prev.sceneId === c.last && rows.some(r => r[0] === c.last) && prev.duration < SCENES[c.last].maxDuration && fair(c, SCENES[c.last], a, Math.min(b - a, SCENES[c.last].maxDuration - prev.duration))) {
          d = Math.min(b - a, SCENES[c.last].maxDuration - prev.duration); id = c.last;
        } else { id = fallback; d = Math.min(b - a, SCENES[id].maxDuration); }
      }
      emit(id, a, d);
      a += d;
    }
  };

  for (const blk of list) {
    if (blk.type === 'pool') {
      const work = blk.pool === 'work' || blk.zone === 'work';
      fill(work ? c.job.rows : POOLS[blk.pool], FALLBACK[work ? 'work' : blk.pool], work ? 0.55 : blk.zone === 'school' ? 0.35 : 0.12, blk.a, blk.b);
    } else if (blk.type === 'travel') {
      let a = blk.a;
      let id = travelScene(c, blk.from, blk.to, a, blk.b - a);
      if (id.startsWith('drive_') && c.car && SCENES[id].pose === 'sit_drive' && blk.b - a > 1 && c.rng() < 0.12) { emit('stop_for_gas', a, 1); a++; }
      emit(inWeather(c, id, a), a, blk.b - a);
    } else {
      // A long fixed block (sleep, mostly) may exceed its scene; the rest goes to its pool.
      const sc = SCENES[blk.id];
      let d = Math.min(blk.b - blk.a, sc.maxDuration);
      if (blk.type === 'fixed' && sc.weatherSafe === false) d = dryRun(c, blk.a, d);          // rained off, or cut short
      if (blk.type === 'fixed' && sc.needs && !blk.staged && !fair(c, sc, blk.a, Math.max(1, d))) d = 0;
      if (d >= sc.minDuration) emit(blk.id, blk.a, d); else d = 0;
      if (blk.a + d < blk.b) fill(POOLS[blk.pool ?? c.homePool], FALLBACK[blk.pool ?? c.homePool], 0.12, blk.a + d, blk.b);
    }
  }
  let at = bed;
  for (const [id, until] of tail) if (until > at) { emit(id, at, until - at); at = until; }
  if (c.final) return lastAct(c, entries, lastEnd, emit);
  return entries;
}
