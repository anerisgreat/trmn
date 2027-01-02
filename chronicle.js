// chronicle.js — turns a simulated life into a story: milestones, statistics, chapters, awards, an epitaph.
// Pure and deterministic; runs in Node and in the browser. Everything is derived from the result of
// simulateLife(), never from hidden state.
//
//   buildChronicle(life)  → { milestones, stats, series, chapters, achievements, epitaph }
//   statsUpTo(life, day)  → the same `stats` shape, counted from birth through `day`

import { ADVENTURES } from './adventures.js';
import { makeRng, FIELDS, F, EVENT_INFO, HOBBY_INFO } from './life.js';
import { climateOf } from './world.js';

const YEAR = 365.25;
const ageOn = day => Math.floor(day / YEAR);
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const hobbyName = h => HOBBY_INFO[h]?.name.toLowerCase() ?? 'something new';

// ─── Index: running totals and event days, built once per life ────────────────

// Quantities accumulated day by day. Order defines the slot in the totals table.
const S = {
  asleep: 0, beats: 1, breaths: 2, km: 3, coffees: 4, teas: 5, books: 6, meals: 7, pizzas: 8, words: 9, laughs: 10, cries: 11, screen: 12,
  showers: 13, earned: 14, dreams: 15, hugs: 16, songs: 17, photos: 18, dishes: 19, inLove: 20, married: 21, employed: 22, sick: 23, happy: 24,
  hard: 25, withPet: 26, ownHome: 27, commute: 28,
  blinks: 29, teeth: 30, water: 31, hair: 32, cooked: 33, laundry: 34, snooze: 35, keys: 36, calls: 37, sunsets: 38, emails: 39, practice: 40, hobbyDays: 41, purpose: 42, closeKin: 43, umbrellas: 44,
};
const N_SUMS = Object.keys(S).length;
const STRIDE = 32;                 // a checkpoint of all totals every 32 days

function habitsOf(life) {
  const r = makeRng(life.masterSeed, -10), coffee = r();
  return { coffee: coffee < 0.25 ? 0 : (coffee - 0.15) * 3.6, tea: r() * r() * 3, reader: 0.4 + r() * 1.5, screen: 0.5 + r(), song: r() * 3, camera: r() * r() * 5, walker: 0.7 + r() * 0.6,
    snoozer: r() * r() * 3, dreamer: 0.3 + r() * 1.2, quirks: new Set(life.quirks.map(q => q.id)) };
}

// Extra kilometres a day on foot, by hobby.
const KM = new Float64Array(HOBBY_INFO.length); KM[4] = 3; KM[18] = 1.4; KM[21] = 2; KM[22] = 0.7; KM[19] = 0.8; KM[3] = 0.4;

/** Add one day's worth of living to `t`. */
function liveDay(t, buf, d, h, traits) {
  const o = d * FIELDS, y = d / YEAR;
  const happy = buf[o + F.HAPPY], stress = buf[o + F.STRESS], fit = buf[o + F.FITNESS], sick = buf[o + F.SICK], work = buf[o + F.EMPLOYED];
  const hobby = buf[o + F.HOBBY], love = buf[o + F.IN_REL], kids = buf[o + F.CHILDREN], grown = y >= 18;
  t[S.asleep] += (y < 1 ? 15 : y < 3 ? 12.5 : y < 6 ? 11 : y < 13 ? 9.7 : y < 18 ? 8.4 : 7.4) - (stress > 50 ? 0.5 : 0) + (sick ? 1.5 : 0);
  t[S.beats] += 1440 * (y < 1 ? 130 : y < 3 ? 110 : y < 10 ? 92 : y < 16 ? 80 : 76 - fit * 0.14 + stress * 0.08);
  t[S.breaths] += 1440 * (y < 1 ? 40 : y < 6 ? 25 : y < 13 ? 20 : 15);
  t[S.km] += (y < 1 ? 0 : y < 3 ? 1 : y < 13 ? 5 : 2 + fit * 0.055) * (sick ? 0.1 : 1) * (buf[o + F.DISABLED] ? 0.4 : 1) * (y > 78 ? 0.6 : 1) * h.walker + (!sick && buf[o + F.HOBBY] ? KM[hobby] : 0);
  t[S.coffees] += y < 16 ? 0 : h.coffee * (y < 20 ? 0.4 : 1) * (work ? 1.15 : 0.9);
  t[S.teas] += y < 12 ? 0 : h.tea;
  t[S.books] += y < 2 ? 0 : y < 6 ? 0.05 : (buf[o + F.KNOWLEDGE] * 0.00028 + (hobby === 5 ? 0.08 : 0)) * h.reader;
  t[S.meals] += y < 0.5 ? 0 : 3;
  t[S.pizzas] += y < 3 ? 0 : y < 30 ? 0.06 : 0.03;
  t[S.words] += y < 1 ? 0 : y < 3 ? 3000 * (y - 0.9) : (15500 - traits.introversion * 9000) * (y > 80 ? 0.6 : 1);
  t[S.laughs] += happy * (y < 1 ? 0.1 : y < 12 ? 0.6 : 0.2);
  t[S.cries] += y < 1 ? 3 : y < 6 ? 0.5 : y < 13 ? 0.08 : 0.004 + (100 - happy) * 0.0006;
  t[S.screen] += (y < 3 ? 0 : y < 13 ? 1.5 : 2.8) * h.screen + (hobby === 11 ? 1.4 : 0);
  t[S.showers] += y < 2 ? 0.4 : 0.85;
  t[S.earned] += work ? Math.pow(buf[o + F.INCOME] / 100, 1.6) * 710 : 0;
  t[S.dreams] += y < 2 ? 0 : 4.5;
  t[S.hugs] += y < 10 ? 5 : (love ? 2.5 : 0.3) + (kids && grown ? 1.2 : 0);
  t[S.songs] += y < 3 ? 0.5 : h.song * (hobby === 2 || hobby === 12 || hobby === 30 || hobby === 31 ? 2 : 1);
  t[S.photos] += y < 12 ? 0 : h.camera + (hobby === 8 ? 7 : 0);
  t[S.dishes] += y < 10 ? 0 : grown ? 4.5 : 1;
  t[S.inLove] += love;
  t[S.married] += buf[o + F.MARRIED];
  t[S.employed] += work;
  t[S.sick] += sick;
  t[S.happy] += happy >= 70 ? 1 : 0;
  t[S.hard] += happy < 35 ? 1 : 0;
  t[S.withPet] += buf[o + F.PET] ? 1 : 0;
  t[S.ownHome] += buf[o + F.HOUSING] === 3 || buf[o + F.HOUSING] === 4 ? 1 : 0;
  t[S.commute] += work ? 0.62 : 0;
  const lost = 1.6 - traits.conscientiousness * 1.4;
  t[S.blinks] += (24 - (y < 1 ? 15 : y < 13 ? 10 : 7.5)) * 60 * 15;
  t[S.teeth] += y < 1 ? 0 : 1.6 + traits.conscientiousness * 0.5;
  t[S.water] += y < 1 ? 0.7 : y < 13 ? 1.3 : 1.7 + fit * 0.008;
  t[S.hair] += 0.035;
  t[S.cooked] += y < 14 ? 0 : 0.1 + buf[o + F.COOKING] * 0.014;
  t[S.laundry] += grown ? 0.3 + kids * 0.12 : 0;
  t[S.snooze] += (work || y > 6 && y < 18 ? 0.7 : 0.1) * h.snoozer;
  t[S.keys] += y < 12 ? 0 : lost * (h.quirks.has('loses_keys') ? 2.5 : 1);
  t[S.calls] += y < 12 ? 0 : (0.4 + traits.extraversion * 1.8) * (h.quirks.has('hates_phone') ? 0.3 : 1);
  t[S.sunsets] += y < 3 ? 0 : 0.05 + traits.openness * 0.12 * h.dreamer + (h.quirks.has('looks_up') ? 0.1 : 0);
  t[S.emails] += work ? (buf[o + F.JOB_CAT] === 2 ? 28 : buf[o + F.JOB_CAT] === 4 ? 15 : 3) * 0.68 : y < 15 ? 0 : 0.8;
  t[S.practice] += hobby ? (sick ? 0 : 0.45 + buf[o + F.HOBBY_SKILL] * 0.007) * (buf[o + F.RETIRED] ? 1.7 : 1) : 0;
  t[S.hobbyDays] += hobby ? 1 : 0;
  t[S.purpose] += buf[o + F.PURPOSE] >= 62 ? 1 : 0;
  t[S.closeKin] += buf[o + F.BOND] >= 65 ? 1 : 0;
  t[S.umbrellas] += y < 8 || h.quirks.has('no_umbrella') ? 0 : 0.0016 * lost;
}

function yearlyMeans(buf, f, tally) {   // tally[y] = days lived at age y
  const out = [];
  for (let y = 0, o = f; y < tally.length; y++) {
    let sum = 0;
    for (let i = 0; i < tally[y]; i++, o += FIELDS) sum += buf[o];
    out.push(Math.round(sum / tally[y] * 10) / 10);
  }
  return out;
}

const cache = new WeakMap();       // keyed by the packed buffer, which is unique to a life

function indexOf(life) {
  let ix = cache.get(life.buf);
  if (ix) return ix;
  const { buf, eventLog, people, deathDay } = life, n = N_SUMS, habits = habitsOf(life);

  const marks = new Float64Array((Math.floor(deathDay / STRIDE) + 1) * n), run = new Float64Array(n);
  for (let d = 0; d < deathDay; d++) {
    if (d % STRIDE === 0) marks.set(run, d / STRIDE * n);
    liveDay(run, buf, d, habits, life.traits);
  }
  if (deathDay % STRIDE === 0) marks.set(run, deathDay / STRIDE * n);

  const events = [], days = {};     // days[id] = ascending days on which the event happened
  for (const [day, evs] of eventLog) for (const e of evs) { events.push({ day, e }); (days[e.id] ||= []).push(day); }

  const years = ageOn(deathDay) + 1, tally = new Float64Array(years), series = {};
  const TRACKS = { happiness: F.HAPPY, health: F.HEALTH, wealth: F.WEALTH, stress: F.STRESS, friends: F.FRIENDS, loneliness: F.LONELY, fitness: F.FITNESS,
    knowledge: F.KNOWLEDGE, creativity: F.CREATIVITY, fame: F.FAME, karma: F.KARMA, income: F.INCOME, debt: F.DEBT,
    skill: F.HOBBY_SKILL, cooking: F.COOKING, familyBond: F.BOND, purpose: F.PURPOSE };
  for (let d = 0; d <= deathDay; d++) tally[ageOn(d)]++;
  for (const k in TRACKS) series[k] = yearlyMeans(buf, TRACKS[k], tally);

  const meetings = [...people.values()].map(p => p.metOnDay ?? Math.max(0, p.birthDay)).sort((a, b) => a - b);
  const friends = [...people.values()].filter(p => p.spans);
  ix = { life, habits, marks, events, days, series, meetings, friends, jobs: life.jobs.filter(j => !j.promoted), scratch: new Float64Array(n), climate: climateOf(life.masterSeed) };
  ix.warm = ix.climate.id === 'desert' || ix.climate.id === 'tropical';
  cache.set(buf, ix);
  return ix;
}

/** All running totals through `day` inclusive. Cost: at most STRIDE days of scanning. */
function totals(ix, day) {
  const { life, marks, scratch } = ix, n = N_SUMS, stop = Math.min(day + 1, life.deathDay), k = Math.floor(stop / STRIDE);
  scratch.set(marks.subarray(k * n, (k + 1) * n));
  for (let d = k * STRIDE; d < stop; d++) liveDay(scratch, life.buf, d, ix.habits, life.traits);
  return scratch;
}

function countUpTo(arr, day) {      // how many entries of an ascending array are <= day
  let lo = 0, hi = arr ? arr.length : 0;
  while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] <= day) lo = m + 1; else hi = m; }
  return lo;
}

// ─── Statistics ───────────────────────────────────────────────────────────────

/**
 * Lifetime statistics from birth through `day`.
 * @returns {Array<{ id, label, value: number|string, unit: string, group: string, counter: boolean }>}
 *   counter: true for values that can only grow. The list always has the same ids in the same order.
 */
export function statsUpTo(life, day) {
  const ix = indexOf(life), out = [];
  day = Math.max(0, Math.min(day | 0, life.deathDay));
  const t = totals(ix, day), n = (...ids) => ids.reduce((a, id) => a + countUpTo(ix.days[id], day), 0);
  const o = Math.min(day, life.deathDay) * FIELDS, now = f => life.buf[o + f];
  const years = ageOn(day);
  let group = '';
  const add = (id, label, value, unit = '', counter = true) => out.push({ id, label, value: typeof value === 'number' ? Math.floor(value * 10 + 1e-6) / 10 : value, unit, group, counter });
  const whole = (id, label, value, unit) => add(id, label, Math.floor(value), unit);

  group = 'On air';
  whole('days_on_air', 'Days on air', day + 1, 'days');
  whole('birthday_candles', 'Birthday candles blown out', years * (years + 1) / 2, 'candles');
  whole('full_moons', 'Full moons overhead', day / 29.53, 'moons');
  whole('people_met', 'People who entered the story', countUpTo(ix.meetings, day), 'people');
  whole('glitches', 'Times the show leaked through', n(...LEAKS), 'times');

  group = 'Body';
  whole('heartbeats', 'Heartbeats', t[S.beats], 'beats');
  whole('breaths', 'Breaths taken', t[S.breaths], 'breaths');
  whole('hours_slept', 'Hours slept', t[S.asleep], 'hours');
  whole('dreams', 'Dreams dreamt', t[S.dreams], 'dreams');
  whole('km_walked', 'Distance walked', t[S.km], 'km');
  whole('illnesses', 'Times ill', n('illness_acute'), 'times');
  whole('sick_days', 'Days spent ill', t[S.sick], 'days');
  whole('injuries', 'Bumps, breaks and bruises', n('injury_minor', 'injury_serious', 'car_crash', 'serious_accident'), 'injuries');
  whole('surgeries', 'Operations', n('surgery'), 'operations');
  whole('marathons', 'Marathons run', n('marathon'), 'races');

  whole('steps', 'Steps', t[S.km] * 1350, 'steps');
  whole('blinks', 'Blinks (the show went on)', t[S.blinks], 'blinks');
  whole('teeth', 'Times teeth were brushed', t[S.teeth], 'times');
  whole('water', 'Water drunk', t[S.water], 'litres');
  whole('hair', 'Hair grown', t[S.hair], 'cm');
  whole('bones', 'Bones broken', n('broken_bone'), 'bones');
  whole('bad_meals', 'Meals regretted', n('food_poisoning'), 'meals');
  whole('blood', 'Biscuits earned giving blood', n('blood_donation'), 'biscuits');

  group = 'Everyday';
  whole('meals', 'Meals eaten', t[S.meals], 'meals');
  whole('pizzas', 'Pizzas', t[S.pizzas], 'pizzas');
  whole('coffees', 'Coffees drunk', t[S.coffees], 'cups');
  whole('teas', 'Cups of tea', t[S.teas], 'cups');
  whole('showers', 'Showers taken', t[S.showers], 'showers');
  whole('dishes', 'Dishes washed', t[S.dishes], 'dishes');
  whole('screen_hours', 'Hours at a screen', t[S.screen], 'hours');
  whole('photos', 'Photos taken', t[S.photos], 'photos');
  whole('words_spoken', 'Words spoken', t[S.words], 'words');
  whole('power_cuts', 'Evenings by candlelight', n('power_outage'), 'evenings');

  whole('home_cooked', 'Meals cooked at home', t[S.cooked], 'meals');
  whole('laundry', 'Loads of laundry', t[S.laundry], 'loads');
  whole('odd_socks', 'Socks lost to the machine', t[S.laundry] * 0.03, 'socks');
  whole('snoozes', 'Alarm clocks silenced', t[S.snooze], 'times');
  whole('keys', 'Hours spent looking for keys', t[S.keys] / 60, 'hours');
  whole('umbrellas', 'Umbrellas left on trains', t[S.umbrellas] * 3, 'umbrellas');
  whole('calls', 'Phone calls', t[S.calls], 'calls');
  whole('sunsets', 'Sunsets watched to the end', t[S.sunsets], 'sunsets');
  whole('wallets', 'Wallets lost', n('lost_wallet'), 'wallets');
  whole('found_notes', 'Banknotes found in old coats', n('found_money'), 'notes');
  whole('bad_haircuts', 'Haircuts regretted', n('bad_haircut'), 'haircuts');

  group = 'Heart';
  whole('days_in_love', 'Days in love', t[S.inLove], 'days');
  whole('days_married', 'Days married', t[S.married], 'days');
  whole('romances', 'Romances', n('meet_partner', 'workplace_romance'), 'romances');
  whole('heartbreaks', 'Heartbreaks', n('breakup', 'divorce', 'partner_death'), 'times');
  whole('weddings', 'Weddings', n('marry'), 'weddings');
  whole('hugs', 'Hugs', t[S.hugs], 'hugs');
  whole('laughs', 'Laughs', t[S.laughs], 'laughs');
  whole('cries', 'Times in tears', t[S.cries], 'times');
  whole('happy_days', 'Truly happy days', t[S.happy], 'days');
  whole('hard_days', 'Hard days', t[S.hard], 'days');

  whole('anniversaries', 'Round anniversaries', n('wedding_anniversary'), 'toasts');
  whole('blind_dates', 'Blind dates survived', n('blind_date'), 'dates');
  whole('ex_encounters', 'Exes avoided in shops', n('ran_into_ex'), 'times');
  whole('purposeful_days', 'Days with a clear purpose', t[S.purpose], 'days');

  group = 'People';
  whole('friends_made', 'Friends made', n('gain_friend'), 'friends');
  add('friends_now', 'Friends right now', now(F.FRIENDS), 'friends', false);
  let longest = 0;
  for (const p of ix.friends) for (const [a, b] of p.spans) if (a <= day) longest = Math.max(longest, Math.min(b ?? day, day) - a);
  add('longest_friendship', 'Longest friendship', longest / YEAR, 'years');
  whole('children', 'Children', n('first_child', 'subsequent_child'), 'children');
  whole('grandchildren', 'Grandchildren', n('grandchild_born'), 'grandchildren');
  whole('pets', 'Pets', n('adopt_pet'), 'pets');
  whole('pet_days', 'Days with a pet', t[S.withPet], 'days');
  whole('reunions', 'Reunions attended', n('family_reunion', 'school_reunion'), 'reunions');
  whole('goodbyes', 'Last goodbyes', n('family_member_death', 'friend_death', 'partner_death'), 'goodbyes');

  whole('weddings_attended', 'Weddings attended as a guest', n('wedding_guest'), 'weddings');
  whole('surprise_parties', 'Surprise parties', n('surprise_party'), 'parties');
  whole('neighbours', 'Neighbours welcomed', n('new_neighbour'), 'neighbours');
  whole('feuds', 'Feuds over hedges', n('neighbour_feud'), 'feuds');
  whole('sleepovers', 'Sleepovers', n('sleepover'), 'nights');
  whole('child_nights', 'Nights beside a sick child', n('child_sick'), 'nights');
  whole('grandchild_visits', 'Visits from grandchildren', n('grandchild_visit'), 'visits');
  whole('pets_returned', 'Pets that came back', n('pet_found'), 'pets');
  whole('close_days', 'Days with a close family', t[S.closeKin], 'days');

  group = 'Work and money';
  whole('jobs_held', 'Jobs held', ix.jobs.reduce((a, j) => a + (j.from <= day), 0), 'jobs');
  whole('days_employed', 'Days in work', t[S.employed], 'days');
  whole('promotions', 'Promotions', n('promotion'), 'promotions');
  whole('jobs_lost', 'Jobs lost', n('job_loss', 'fired_scandal', 'business_failure'), 'jobs');
  whole('commute_hours', 'Hours spent commuting', t[S.commute], 'hours');
  whole('money_earned', 'Money earned', t[S.earned], '$');
  whole('days_home_owner', 'Days under a roof of their own', t[S.ownHome], 'days');
  whole('cars', 'Cars owned', n('buy_car'), 'cars');

  whole('interviews', 'Job interviews', n('job_interview'), 'interviews');
  whole('emails', 'Emails answered', t[S.emails], 'emails');
  whole('farewell_cakes', 'Farewell cakes at work', n('coworker_farewell'), 'cakes');
  whole('keynotes', 'Speeches to lanyards', n('keynote'), 'speeches');
  whole('patents', 'Patents', n('patent'), 'patents');
  whole('students', 'People taken under a wing', n('mentor_someone'), 'people');
  whole('breakdowns', 'Breakdowns by the road', n('car_breakdown'), 'breakdowns');
  whole('renovations', 'Renovations survived', n('home_renovation'), 'renovations');

  group = 'World';
  whole('towns', 'Towns lived in', life.places.reduce((a, p) => a + (p.day <= day), 0), 'towns');
  add('countries', 'Countries visited', now(F.COUNTRIES), 'countries');
  whole('trips', 'Holidays', n('vacation_beach', 'vacation_mountains', 'vacation_abroad'), 'trips');
  whole('concerts', 'Concerts and festivals', n('concert', 'festival'), 'nights');
  whole('museums', 'Museum visits', n('museum_visit'), 'visits');
  whole('matches', 'Matches watched', n('sports_match'), 'matches');

  whole('road_trips', 'Road trips', n('road_trip'), 'trips');
  whole('ski_trips', 'Ski trips', n('ski_trip'), 'trips');
  whole('cruises', 'Cruises', n('cruise'), 'cruises');
  whole('wet_tents', 'Nights in a wet tent', n('camping_disaster'), 'nights');
  whole('summits', 'Summits', n('summit_reached'), 'summits');

  group = 'Sky';
  whole('storms', 'Big storms', n('big_storm'), 'storms');
  whole('heatwaves', 'Heatwaves', n('heatwave'), 'heatwaves');
  whole('snowed_in', 'Times snowed in', n('snowed_in'), 'times');
  whole('eclipses', 'Eclipses', n('eclipse'), 'eclipses');
  whole('auroras', 'Northern lights', n('northern_lights'), 'nights');
  whole('meteors', 'Nights of falling stars', n('meteor_shower'), 'nights');

  group = 'Mind';
  whole('books_read', 'Books read', t[S.books], 'books');
  whole('songs_sung', 'Songs sung in the shower', t[S.songs], 'songs');
  whole('hobbies', 'Hobbies tried', n('new_hobby', 'learn_instrument'), 'hobbies');
  whole('good_deeds', 'Days given to others', n('volunteer_work'), 'days');
  whole('prizes', 'Prizes won', n('award', 'science_fair', 'sports_win', 'volunteer_award', 'scholarship', 'garden_prize'), 'prizes');
  whole('hobby_hours', 'Hours of practice', t[S.practice], 'hours');
  whole('hobby_days', 'Days with a hobby', t[S.hobbyDays], 'days');
  whole('hobby_milestones', 'Times it suddenly went well', n('hobby_milestone'), 'times');
  whole('contests', 'Contests entered', n('cooking_contest', 'chess_tournament', 'garden_prize', 'spelling_bee', 'marathon'), 'contests');
  whole('works', 'Books, records and exhibitions', n('publish_book', 'record_release', 'art_exhibit', 'memoir'), 'works');
  whole('languages', 'Languages learned', n('language_learned'), 'languages');
  whole('night_classes', 'Night classes', n('night_class'), 'classes');
  whole('goals_reached', 'Life goals reached', n('goal_reached'), 'goals');
  whole('goals_dropped', 'Life goals let go', n('goal_dropped'), 'goals');
  const h = now(F.HOBBY);
  add('hobby_now', 'Hobby right now', h ? HOBBY_INFO[h].name : 'none', '', false);
  add('hobby_level', 'Level at it', h ? LEVELS[Math.min(4, Math.floor(now(F.HOBBY_SKILL) / 20))] : 'none', '', false);
  add('kitchen_level', 'In the kitchen', KITCHEN[Math.min(4, Math.floor(now(F.COOKING) / 16))], '', false);
  const best = extremeYear(ix.series.happiness, years, 1), worst = extremeYear(ix.series.happiness, years, -1);
  add('happiest_year', 'Happiest year', best < 0 ? 'still to come' : `age ${best}`, '', false);
  add('hardest_year', 'Hardest year', worst < 0 ? 'still to come' : `age ${worst}`, '', false);
  return out;
}

const LEAKS = ['studio_light_falls', 'deja_vu_day', 'radio_glitch', 'seen_that_extra', 'rain_only_here', 'sky_tear'];
const LEVELS = ['beginner', 'getting somewhere', 'decent', 'very good', 'a master'], KITCHEN = ['toast', 'pasta', 'three good dishes', 'no recipe needed', 'guests ask for seconds'];

// The best (sign 1) or worst (-1) of the complete years so far; -1 while there is none.
function extremeYear(v, years, sign) {
  let at = -1;
  for (let y = 0; y < years; y++) if (at < 0 || (v[y] - v[at]) * sign > 0) at = y;
  return at;
}

// ─── Milestones ───────────────────────────────────────────────────────────────

// Always told. Events with tone ±2 are told too, except the ones in SKIP; others only the first time.
const ALWAYS = new Set(['birth', 'sibling_born', 'first_child', 'subsequent_child', 'marry', 'engagement', 'divorce', 'graduation_party', 'college_enrollment', 'college_dropout',
  'gap_year', 'study_abroad', 'move_city', 'retirement_party', 'buy_home', 'inheritance', 'career_change', 'start_business', 'sabbatical', 'move_care_home', 'child_leaves_home', 'reconciliation',
  'midlife_crisis', 'spiritual_awakening', 'studio_light_falls', 'deja_vu_day', 'radio_glitch', 'last_goodbye', 'premature_death', 'drivers_license', 'first_day_school',
  'imaginary_friend', 'learn_instrument', 'viral_moment', 'goal_reached', 'goal_dropped', 'seen_that_extra', 'rain_only_here', 'sky_tear', 'parent_moves_in', 'time_capsule', 'learn_to_cook',
  'first_phone', 'got_glasses', 'braces', 'treehouse', 'first_grey_hair', 'reading_glasses', 'hearing_aid', 'hip_replacement', 'tattoo', 'keynote', 'eclipse', 'old_letter_found', 'child_wedding']);
const FIRST = new Set(['first_word', 'first_job', 'promotion', 'gain_friend', 'new_hobby', 'bully_encounter', 'school_play', 'science_fair', 'first_crush', 'first_heartbreak', 'prom',
  'therapy', 'volunteer_work', 'award', 'vacation_abroad', 'concert', 'marathon', 'art_exhibit', 'publish_book', 'adopt_pet', 'pet_death', 'friend_death', 'sports_win', 'grandchild_born',
  'move_in_together', 'surprise_party', 'pet_found', 'lost_pet', 'northern_lights', 'summit_reached', 'first_haircut', 'lemonade_stand', 'sleepover', 'chickenpox', 'broken_bone', 'summer_camp', 'school_trip', 'spelling_bee',
  'detention', 'all_nighter', 'student_protest', 'internship', 'roommate_trouble', 'blind_date', 'ran_into_ex', 'housewarming', 'neighbour_feud', 'favourite_cafe_closes', 'child_first_day_school', 'child_in_trouble',
  'grandchild_visit', 'remote_work', 'pay_cut', 'mentor_someone', 'home_renovation', 'car_breakdown', 'road_trip', 'camping_disaster', 'cruise', 'ski_trip', 'bad_haircut', 'night_class', 'cooking_contest', 'chess_tournament',
  'big_catch', 'food_poisoning', 'kidney_stone', 'heatwave', 'big_storm', 'snowed_in', 'meteor_shower', 'blood_donation', 'wedding_guest',
  'rekindled_friendship', 'meet_partner', 'job_loss', 'exam_failure', 'burnout', 'school_reunion', 'surgery', 'stock_crash', 'financial_windfall', 'arrested', 'big_project', 'child_graduates', ...ADVENTURES.filter(a => a.tone === 2 || a.after || a.is.has('once')).map(a => a.id)]);

const list = (a, and = 'and') => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${and} ${a.at(-1)}`);
const relation = p => {
  const r = p.role.replace(/_\d+$/, '').replace(/^(maternal|paternal)_/, '');
  return { child: ['daughter', 'son'], sibling: ['sister', 'brother'], grandchild: ['granddaughter', 'grandson'], great_grandchild: ['great-granddaughter', 'great-grandson'], spouse: ['wife', 'husband'] }[r]?.[p.sex] ?? r;
};
const MOVES = ['The scenery looks oddly familiar.', 'New street, same extras.', 'The boxes stay taped for a month.', 'The sky is the same blue as before.', 'A neighbour waves on cue.'];

// Longer texts for moments where the simulation knows more than the headline says.
const TEXT = {
  birth: ({ life, people }) => `${life.name} is born in ${life.places[0].name} to ${people.get('mother').name.first} and ${people.get('father').name.first}. Every camera is on.`,
  graduation_party: ({ first, e }) => (e.level === 'college' ? `${first} graduates from college. The hat is thrown too hard and lands on a boom mic.` : `${first} finishes school. Caps in the air, parents in tears.`),
  first_job: ({ first, job }) => `${first} starts a first job as ${an(job?.fullTitle)}.`,
  new_job: ({ first, job }) => `${first} starts work as ${an(job?.fullTitle)}.`,
  promotion: ({ first, job }) => `${first} is promoted to ${job?.fullTitle}.`,
  career_change: ({ first, job }) => `${first} starts over as ${an(job?.fullTitle)}.`,
  retirement_party: ({ first, life, day }) => `After ${life.jobs.filter(j => !j.promoted && j.from <= day).length} jobs, ${first} hands in the badge. There is cake.`,
  marry: ({ first, p, day }) => `${first} marries ${p.name}, ${ageOn(day - p.birthDay)}. The rain machine stays off all day.`,
  divorce: ({ first, p, day }) => `After ${span(day - p.marriedOnDay)} of marriage, ${first} and ${p.name.first} divorce.`,
  partner_death: ({ first, p, day }) => (p.marriedOnDay === undefined ? `${p.name} dies at ${ageOn(day - p.birthDay)}. ${first} keeps the voicemail.` : `${p.name} dies at ${ageOn(day - p.birthDay)}, after ${span(day - p.marriedOnDay)} of marriage. ${first} still sets out two cups.`),
  first_child: ({ first, p, e }) => e.adopted ? `${p.name.first} ${e.arrived < 1 ? 'is a few months old' : `is ${Math.floor(e.arrived)}`} and comes to stay. ${first} becomes a parent at a desk, with a pen.` : `${p.name.first} is born, and ${first} becomes a parent. Ratings soar.`,
  subsequent_child: ({ p, e }) => e.adopted ? `${p.name.first}${e.arrived < 1 ? '' : `, ${Math.floor(e.arrived)},`} comes to stay, and there is one more coat on the hook.` : `${p.name.first} is born. The house gets louder.`,
  grandchild_born: ({ first, p, people }) => `${people.get(p.parentId)?.name.first} has a baby: ${p.name.first}. ${first} is a grandparent.`,
  family_member_death: ({ first, p, e, day }) => `${first}'s ${relation(p)}, ${p.name.first}, dies at ${ageOn(day - p.birthDay)}. ${e.attended ? `${first} is there to say goodbye.` : `${first} cannot make it to the funeral.`}`,
  friend_death: ({ first, p, day }) => `${p.name.first}, a friend for ${span(day - p.spans[0][0])}, dies. ${first} keeps the phone number.`,
  adopt_pet: ({ first, p }) => `${first} brings home a ${p.species} and names it ${p.name.first}.`,
  pet_death: ({ first, p }) => `${p.name.first} the ${p.species} dies. ${first} keeps the collar in a drawer.`,
  move_city: ({ first, place, life, day }) => `${first} packs up and moves to ${place}. ${MOVES[(life.places.findIndex(x => x.day === day) - 1) % MOVES.length]}`,
  new_hobby: ({ first, e }) => `${first} takes up ${hobbyName(e.hobby)}${e.second ? ', as if there were time for two hobbies' : ''}.`,
  hobby_milestone: ({ first, e }) => (e.level === 3 ? `${first} has mastered ${hobbyName(e.hobby)}. People ask for advice and get it at length.` : `Somewhere between Tuesday and Wednesday, ${first} became seriously good at ${hobbyName(e.hobby)}.`),
  learn_instrument: ({ first, e }) => (e.hobby === 30 ? `${first} learns the piano. The neighbours learn it too.` : `Three chords on the guitar, and ${first} is a musician.`),
  goal_reached: ({ first, goal, day }) => `${goal.name}: done. It took ${first} ${span(day - goal.setDay)}.`,
  goal_dropped: ({ first, goal, day }) => `After ${span(day - goal.setDay)}, ${first} lets a plan go. It said: ${goal.name.toLowerCase()}.`,
  first_snow: ({ first, warm }) => (warm ? `It snows in a place where it never snows. ${first} asks no questions and builds a small snowman.` : `${first} sees snow for the first time and tries to eat all of it.`),
  learn_to_cook: ({ first, e }) => `${first} makes ${e.dish}. From scratch, with every pan in the house.`,
  cooking_contest: ({ first, e }) => (e.rank === 1 ? `${first} wins the cooking contest with ${e.dish}.` : `${first} comes ${ordinal(e.rank)} in a cooking contest. The ${e.dish} was robbed.`),
  chess_tournament: ({ first, e }) => (e.rank === 1 ? `${first} wins a chess tournament and shakes hands as if it were nothing.` : `${first} comes ${ordinal(e.rank)} in a chess tournament and replays one move for a week.`),
  collection_complete: ({ first, e }) => `The collection of ${e.things} is complete. ${first} looks at it for a while, a little lost.`,
  record_release: ({ first, e }) => `${first} releases a record${e.hobby ? ` after years of ${hobbyName(e.hobby)}` : ''}. The family owns eleven copies.`,
  big_catch: ({ first, e }) => `${first} lands a fish of ${e.kilos} kilos. By autumn it weighs ${Math.round(e.kilos * 1.6)}.`,
  summit_reached: ({ first, e }) => `${first} stands on top of ${e.place}. Up here the sky is oddly close.`,
  ski_trip: ({ first, e }) => `${first} skis down ${e.place}, sometimes on purpose.`,
  vacation_abroad: ({ first, e }) => `${first} travels to ${e.place}. The show hires new extras.`,
  gap_year: ({ first, e }) => `${first} takes a year off and ends up in ${e.place}.`,
  study_abroad: ({ first, e }) => `${first} spends a term in ${e.place} and comes back with an opinion on coffee.`,
  cruise: ({ first, e }) => `${first} cruises to ${e.place} and gains two kilos.`,
  road_trip: ({ first, e }) => `${first} drives to ${e.place}, the long way round.`,
  language_learned: ({ first, e }) => `${first} orders dinner in ${e.language}, and the right dinner comes.`,
  night_class: ({ first, e }) => `${first} takes a night class in ${e.subject === 'a language' ? 'a new language' : e.subject}.`,
  time_capsule: ({ first, e }) => (e.opened ? `${first} digs up the tin from childhood. The letter inside is addressed to a much richer person.` : `${first} buries a tin in the ground: a marble, a tooth, a letter to the future.`),
  old_letter_found: ({ first, letter }) => (letter ? `A letter from ${letter.name.first} falls out of a book. ${first} reads it standing up, then again sitting down.` : `A letter falls out of a book, and ${first} sits down.`),
  parent_moves_in: ({ first, p }) => `${p.name.first} moves in with ${first}. So does a lamp nobody likes.`,
  child_wedding: ({ first, p }) => `${p.name.first} gets married. ${first} gives a speech that is only four minutes too long.`,
  child_in_trouble: ({ first, p }) => `A phone call about ${p.name.first}. ${first} listens, says thank you, and stares at the wall.`,
  child_first_day_school: ({ first, p }) => `${p.name.first} walks into school without looking back. ${first} is the one who cries.`,
  move_in_together: ({ first, p }) => `${first} and ${p.name.first} move in together. There are now two toasters.`,
  ran_into_ex: ({ first, p }) => `${first} meets ${p.name.first} between the tinned soups. Both look wonderful, both say so.`,
  pet_found: ({ first, p, e }) => `${p.name.first} the ${p.species} is back after ${e.days} ${e.days === 1 ? 'day' : 'days'}. ${first} forgives everything.`,
  lost_pet: ({ first, p }) => `${p.name.first} the ${p.species} is gone. ${first} walks the streets with a torch and a tin of food.`,
  premature_death: ({ life, e, day }) => `${life.name} dies at ${ageOn(day)}. The credits say: ${e.cause}.`,
  engagement: ({ first, p, day }) => `${first} and ${p.name.first} are engaged, ${span(day - p.metOnDay)} after they met.`,
  rekindled_friendship: ({ first, p }) => `The phone rings. It is ${p.name.first}, and it is as if no time has passed for ${first}.`,
};
const ordinal = n => (n % 100 > 10 && n % 100 < 14 ? `${n}th` : `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`);
const an = s => (s ? `${/^[AEIOU]/i.test(s) ? 'an' : 'a'} ${s}` : 'something new');
const span = days => { const y = Math.round(days / YEAR); return y < 1 ? 'less than a year' : y === 1 ? 'a year' : `${y} years`; };

function buildMilestones(life, ix) {
  const seen = new Set(), out = [], first = life.name.first;
  for (const { day, e } of ix.events) {
    const info = EVENT_INFO[e.id], isFirst = !seen.has(e.id);
    seen.add(e.id);
    const metSpouse = (e.id === 'meet_partner' || e.id === 'workplace_romance') && life.people.get(e.personId).marriedAs;
    if (!(metSpouse || ALWAYS.has(e.id) || FIRST.has(e.id) && isFirst || !FIRST.has(e.id) && Math.abs(info.tone) === 2 || e.rank === 1 || e.id === 'hobby_milestone' && e.level > 1)) continue;
    if (e.id === 'hobby_milestone' && e.level < 2) continue;
    const p = e.personId ? life.people.get(e.personId) : null;
    const ctx = { life, e, p, day, first, people: life.people, place: life.places.findLast(x => x.day <= day)?.name, job: life.jobs.findLast(j => j.from <= day),
      goal: e.goal && life.goals.find(g => g.id === e.goal), letter: e.from && life.people.get(e.from), warm: ix.warm };
    const text = TEXT[e.id] ? TEXT[e.id](ctx) : info.headline.replace(/\{name\}/g, first).replace(/\{person\}/g, p ? p.name.first : 'someone').replace(/\{thing\}/g, (e.thing || 'it').replace(`${life.name.first}'s `, 'the ')).replace(/\{age\}/g, ageOn(day));
    out.push({ day, age: ageOn(day), id: e.id, icon: info.icon, title: info.name, text, tone: info.tone });
  }
  return out;
}

// ─── What a life was about ────────────────────────────────────────────────────

// Per hobby: a chapter title, and a line for the epitaph.
const HOBBY_STORY = { painting: ['Paint on the Ceiling', 'Painted the same window for years and never got it wrong.'], guitar: ['Four Chords', 'Is remembered in the key of G.'], gardening: ['Things That Grow', 'Knew the soil by its first name.'],
  running: ['Round the Park Again', 'Ran, mostly for no reason, always in the rain.'], reading: ['One More Page', 'Left a bookmark on page 212.'], chess: ['White to Move', 'Thought ahead, except about dinner.'], fishing: ['Nothing Was Biting', 'Sat by the water and called it fishing.'],
  photography: ['Hold Still', 'Is in none of the photographs, having taken them all.'], cooking: ['Something on the Stove', 'Never let anyone leave hungry.'], woodwork: ['Sawdust', 'Made a table that will outlast the show.'], gaming: ['One More Level', 'Saved often.'],
  dancing: ['Kitchen Disco', 'Danced first and looked for the floor afterwards.'], cycling: ['Two Wheels', 'Took every hill personally.'], swimming: ['Lane Four', 'Was always happiest under water, where the microphones do not work.'], climbing: ['Chalk on Everything', 'Went up. That was the whole plan.'],
  skiing: ['Waiting for Snow', 'Lived for four months of the year.'], yoga: ['Breathe Out', 'Could touch both toes and forgive most people.'], football: ['Jumpers for Goalposts', 'Once hit the crossbar and spoke of it for decades.'], tennis: ['Advantage', 'The ball was in.'],
  surfing: ['Salt in the Hair', 'Always waited for the next wave.'], hiking: ['The Long Way Up', 'Preferred the path to the place.'], birdwatching: ['Do Not Move', 'Knew the birds, and suspected which ones were on wires.'], astronomy: ['The Telescope Years', 'Counted the stars and got the same number every time.'],
  beekeeping: ['Forty Thousand Housemates', 'Leaves behind one house and several thousand bees.'], pottery: ['Clay Under the Nails', 'Every cup in this house leans a little to the left.'], knitting: ['Everyone Gets a Scarf', 'Nobody who knew this person was ever cold.'],
  sewing: ['Pins in the Carpet', 'Let things out, took things in, mended the rest.'], model_trains: ['Always on Time', 'Ran the only punctual railway in the country.'], baking: ['Flour on the Phone', 'The recipe says: until it looks right.'], piano: ['The Same Four Bars', 'Never did get the left hand quite right.'],
  singing: ['From the Bathroom, Live', 'Sang in the shower, and the building knew the words.'], theatre: ['Break a Leg', 'Played many parts, this one best.'], writing: ['Draft Eleven', 'Would have cut this line.'], collecting: ['One Is Missing', 'Collected everything and gave most of it away.'],
  magic: ['Pick a Card', 'For the last trick, please watch the box.'], motorbikes: ['Oil on the Driveway', 'Left the engine warm.'] };
const GOAL_STORY = { see_world: 'Stamps', write_book: 'Chapter One, Again', run_marathon: 'Forty-two Kilometres', own_home: 'Four Walls and a Drainpipe', big_family: 'More Chairs', find_love: 'Is This Seat Taken', get_dog: 'Please, Please, a Dog', degree: 'With Honours',
  to_the_top: 'The Lift Goes Up', own_business: 'Nobody Else to Blame', mastery: 'Ten Thousand Hours', play_music: 'Scales', no_worries: 'The Good Envelopes', summit: 'Thin Air', northern_lights: 'Looking North', many_friends: 'Room for One More', give_back: 'Sleeves Rolled Up',
  exhibit: 'White Walls', make_record: 'Side A', language: 'Lost in Translation', get_fit: 'This Time Really', garden: 'The Marrow Years', cook_well: 'A Pinch of Something', debt_free: 'The Last Instalment', be_famous: 'Do You Know Who That Is', old_friend: 'An Old Number',
  memoir: 'From Memory', sea: 'The Deep End', collection: 'Almost Complete', grandmaster: 'Checkmate', road: 'No Map', hold_family: 'Everyone Home by Seven' };
const CLIMATE_STORY = { temperate: ['Four Seasons', 'Mostly Cloudy'], maritime: ['Sideways Rain', 'Salt on the Windows'], mediterranean: ['The Shutters Are Down', 'Long Lunches'], continental: ['Snow to the Windowsill', 'Hot Summers, Hard Winters'],
  nordic: ['Dark by Four', 'The Sun at Midnight'], desert: ['Dust on Everything', 'Waiting for a Cloud'], tropical: ['The Rain Is Punctual', 'Ceiling Fans'] };
const EVENT_STORY = { parent_moves_in: 'The Lamp Nobody Likes', neighbour_feud: 'The Hedge', record_release: 'Now in Shops', memoir: 'As Told by Themselves', viral_moment: 'Fifteen Minutes', big_storm: 'After the Storm', snowed_in: 'Snowed In', heatwave: 'Too Hot to Argue', natural_disaster: 'The Year of the Tarpaulin',
  home_renovation: 'Three Weeks, Said the Builder', language_learned: 'With Subtitles', garden_prize: 'Best in Show', sky_tear: 'A Seam in the Sky', studio_light_falls: 'Something Fell', rain_only_here: 'A Very Small Cloud', seen_that_extra: 'That Man Again', midlife_crisis: 'The Motorbike Brochure',
  treehouse: 'The Password', lost_pet: 'Have You Seen This Animal', cancer_remission: 'The Bell', addiction_recovery: 'Day One', sabbatical: 'Out of Office', keynote: 'Is This On', student_protest: 'Paint on a Bedsheet', cruise: 'Nine Restaurants' };
const QUIRK_STORY = { hums: 'If you hear humming, that is only the fridge. Probably.', counts_stairs: 'It was 29,000 stairs, give or take.', talks_to_plants: 'The plants have been told.', always_early: 'Ten minutes early, as usual.', always_late: 'Late for everything but this.',
  cold_coffee: 'There is still a cup somewhere, cold.', odd_socks: 'Buried in odd socks, on purpose.', names_objects: 'The toaster, Gerald, is inconsolable.', lists: 'Item one: live. Done.', sugar_packets: 'Bequeaths 4,112 packets of sugar.', window_seat: 'Asked for the window seat.',
  sneezes_twice: 'Always twice. Bless you, and bless you.', whistles: 'It is quieter now, and nobody likes it.', lucky_coin: 'The lucky coin worked for a very long time.', saves_string: 'Left a box marked: string, too short to use.', bad_puns: 'Would have made a grave joke here.',
  last_page: 'Had already read how it ends.', same_lunch: 'Cheese and pickle, every day, no regrets.', waves_at_trains: 'Wave at the next train.', checks_stove: 'The stove is off. It has been checked.', collects_pebbles: 'Bring a pebble.', sings_wrong_words: 'Got the words wrong and the tune right.',
  hates_phone: 'Please do not call.', birthday_memory: 'Never forgot yours.', loses_keys: 'Was let in without a key.', greets_dogs: 'Dogs will notice first.', sleeps_diagonal: 'Finally has the whole bed.', apologises: 'Sorry about the chair.', looks_up: 'Looked up more than was good for the show.',
  looks_into_lens: 'Looked straight into the camera, once in a while, and smiled.', no_umbrella: 'Got wet. Did not mind.', old_radio: 'The old radio is still on.', weather_talk: 'Was right about the weather.', picks_lint: 'You have something on your shoulder.',
  midnight_snack: 'There is no cheese left.', shoelaces: 'Tied both laces, slowly.', corner_table: 'The corner table is free.', hums_at_fridge: 'Closed the fridge at last.', tells_same_story: 'You have heard this one.', keeps_tickets: 'Kept the ticket for this, too.' };

/** The hobby with the most days between two days (sampled monthly), or 0. */
function mainHobby(buf, from, to) {
  const days = new Map();
  for (let d = from; d <= to; d += 30) { const h = buf[d * FIELDS + F.HOBBY]; if (h) days.set(h, (days.get(h) || 0) + 1 + buf[d * FIELDS + F.HOBBY_SKILL] / 100); }
  return [...days].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 0;
}

// ─── Chapters ─────────────────────────────────────────────────────────────────

function buildChapters(life, ix) {
  const { deathDay, buf } = life, rng = makeRng(life.masterSeed, -11), at = (id, i = 0) => ix.days[id]?.[i], y = a => Math.round(a * YEAR);
  const has = (id, a, b) => (ix.days[id] || []).some(d => d >= a && d <= b);
  const mood = (a, b) => { let s = 0, n = 0; for (let d = a; d <= b; d += 30) { s += buf[d * FIELDS + F.HAPPY]; n++; } return s / n; };

  // Candidate openings, most important first; a chapter lasts at least MIN years.
  const starts = [0], MIN = 3.5 * YEAR;
  const open = day => { if (day !== undefined && day < deathDay - YEAR && starts.every(s => Math.abs(s - day) >= MIN)) starts.push(Math.round(day)); };
  open(y(6)); open(y(13)); open(at('college_enrollment') < y(20) ? at('college_enrollment') : y(18.2));
  open(at('first_child')); open(at('retirement_party')); open(at('marry')); open(at('partner_death'));
  open(at('divorce')); open(at('move_care_home')); open(at('start_business'));
  if (ix.days.child_leaves_home) open(ix.days.child_leaves_home.at(-1));
  open(y(30)); open(y(40)); open(y(50)); open(y(75)); open(y(86));
  starts.sort((a, b) => a - b);

  const used = new Set(), place = d => life.places.findLast(p => p.day <= d).name, first = life.name.first;
  return starts.map((from, i) => {
    const to = i + 1 < starts.length ? starts[i + 1] - 1 : deathDay, a = from / YEAR, m = mood(from, to), opens = id => has(id, from, from + 1);
    const names = [];
    if (i === starts.length - 1 && a > 55) names.push('The Long Evening', 'Last Light', 'Before the Credits', 'The Quiet Season');
    if (a < 1) names.unshift('Pilot', 'Cold Open', `Live from ${place(from)}`);
    else if (a < 7) names.unshift('Scraped Knees', 'The Big Schoolbag', 'Everything Is Enormous', 'The Back Garden Years');
    else if (a < 14) names.unshift('Slammed Doors', 'Headphones On', 'Too Tall for the Set', 'Notes Passed in Class');
    else if (opens('college_enrollment')) names.unshift('The Reading List', 'Instant Noodles', 'A Room with a Roommate', 'Away from Home');
    else if (opens('first_child')) names.unshift('Small Shoes by the Door', 'Nobody Sleeps', `Enter ${life.people.get('child_0').name.first}`, 'The Loud Years');
    else if (opens('retirement_party')) names.unshift('No Alarm Clock', 'The Garden Gets Attention', 'Every Day Is Sunday');
    else if (opens('marry')) names.unshift('Two Toothbrushes', 'Rice in the Hair', 'The Double Act');
    else if (opens('partner_death')) names.unshift('One Cup', 'The Empty Chair', 'Learning the House Again');
    else if (opens('divorce')) names.unshift('Half the Furniture', 'Recast', 'Starting from the Kitchen');
    else if (opens('move_care_home')) names.unshift('A Smaller Set', 'The Window Seat');
    else if (opens('start_business')) names.unshift('Open for Business', 'Name on the Door');
    else if (opens('child_leaves_home')) names.unshift('The Quiet House', 'A Spare Room at Last');
    else if (a < 20) names.unshift('First Pay, First Rent', 'Out Past the Streetlights', 'Unscripted');
    if (a >= 20) {
      if (has('lottery_win', from, to)) names.unshift('Six Numbers');
      if (has('bankruptcy', from, to)) names.push('Down to Nothing');
      if (has('move_city', from, to)) names.push(`The ${place(to)} Years`);
      names.push(...(m > 72 ? ['Good Weather', 'The Golden Hour', 'Nothing Wrong Anywhere'] : m < 45 ? ['Rain Machine', 'The Long Winter', 'Low Batteries'] : a >= 62 ? ['Slow Mornings', 'The Long Afternoon', 'Reruns', 'Cardigan Weather'] : ['The Middle of the Story', 'Business as Usual', `${first}, Continued`]));
    }
    // Half of the chapters are named after what this life was about just then.
    const own = [];
    if (a > 5) {
      for (const id in EVENT_STORY) if (has(id, from, to)) own.push(EVENT_STORY[id]);
      for (const g of life.goals) if (g.doneDay >= from && g.doneDay <= to && g.doneDay !== null || g.setDay >= from && g.setDay <= to) own.push(GOAL_STORY[g.id], GOAL_STORY[g.id]);
      const h = mainHobby(buf, from, to);
      if (h) own.push(HOBBY_STORY[HOBBY_INFO[h].id][0], HOBBY_STORY[HOBBY_INFO[h].id][0]);
      if (i % 3 === 1) own.push(pick(rng, CLIMATE_STORY[ix.climate.id]));
    }
    const mine = own.filter(x => !used.has(x));
    if (mine.length && rng() < 0.55) { const title = pick(rng, mine); used.add(title); return { title, fromDay: from, toDay: to }; }
    const free = names.filter(x => !used.has(x)), title = free.length ? (free.length > 2 ? free[Math.floor(rng() * Math.min(3, free.length))] : free[0]) : `${first}, Season ${i + 1}`;
    used.add(title);
    return { title, fromDay: from, toDay: to };
  });
}

// ─── Achievements ─────────────────────────────────────────────────────────────

const A = (id, icon, title, desc, when) => ({ id, icon, title, desc, when });
const nth = (id, n = 1) => q => q.nth(id, n);
const total = (key, v) => q => q.total(key, v);
const field = (f, v) => q => q.field(f, v);
const lived = years => q => (q.life.deathDay >= Math.round(years * YEAR) ? Math.round(years * YEAR) : null);

const ACHIEVEMENTS = [
  A('hello_world', '👶', 'Hello, World', 'Be born on live television', nth('birth')),
  A('on_two_feet', '👣', 'On Two Feet', 'Take the first steps', nth('first_steps')),
  A('no_stabilisers', '🚲', 'No Stabilisers', 'Learn to ride a bike', nth('learn_bike')),
  A('table_for_two', '👻', 'Table for Two', 'Have an imaginary friend', nth('imaginary_friend')),
  A('star_turn', '🎭', 'Star Turn', 'Act in three school plays', nth('school_play', 3)),
  A('trophy_shelf', '🏆', 'Trophy Shelf', 'Win at sports three times', nth('sports_win', 3)),
  A('camera_shy', '💋', 'Camera Shy', 'Share a first kiss', nth('first_kiss')),
  A('scholar', '🎓', 'Scholar', 'Graduate from college', q => q.eventWhere('graduation_party', e => e.level === 'college')),
  A('late_bloomer', '📚', 'Late Bloomer', 'Start college after 21', q => q.eventWhere('college_enrollment', (e, d) => d > 21 * YEAR)),
  A('open_road', '🎒', 'Open Road', 'Take a gap year', nth('gap_year')),
  A('own_key', '🔑', 'A Key of Their Own', 'Move into a first apartment', nth('first_apartment')),
  A('homeowner', '🏡', 'Load-bearing Walls', 'Buy a home', nth('buy_home')),
  A('big_house', '🏰', 'The Big House', 'Live in a big house', field(F.HOUSING, 4)),
  A('i_do', '💒', 'I Do', 'Get married', nth('marry')),
  A('encore', '💍', 'Encore', 'Get married a second time', nth('marry', 2)),
  A('silver', '🥈', 'Silver', 'Stay married for 25 years', q => q.eventWhere('wedding_anniversary', e => e.years === 25)),
  A('gold', '🥇', 'Gold', 'Stay married for 50 years', q => q.eventWhere('wedding_anniversary', e => e.years === 50)),
  A('ten_thousand_days', '💞', 'Ten Thousand Days', 'Spend 10,000 days in love', total('inLove', 10000)),
  A('full_table', '🍼', 'Full Table', 'Have three children', nth('subsequent_child', 2)),
  A('next_season', '👵', 'Next Season', 'Become a grandparent', nth('grandchild_born')),
  A('dynasty', '🌳', 'Dynasty', 'Have five grandchildren', nth('grandchild_born', 5)),
  A('good_human', '🐾', 'Good Human', 'Give homes to three pets', nth('adopt_pet', 3)),
  A('ensemble_cast', '🤝', 'Ensemble Cast', 'Have fifteen friends at once', field(F.FRIENDS, 15)),
  A('old_friends', '🧉', 'Old Friends', 'Keep a friend for forty years', q => q.friendship(40)),
  A('second_take', '☎️', 'Second Take', 'Rekindle a lost friendship', nth('rekindled_friendship')),
  A('corner_office', '🏢', 'Corner Office', 'Reach the top of a career', field(F.JOB_TIER, 4)),
  A('jack_of_trades', '🧰', 'Many Hats', 'Hold eight different jobs', q => q.ix.jobs[7]?.from ?? null),
  A('open_sign', '🏪', 'Open Sign', 'Start a business', nth('start_business')),
  A('takes_off', '🚀', 'It Actually Worked', 'Have a business take off', nth('business_success')),
  A('get_up_again', '🥊', 'Get Up Again', 'Find work after losing a job', q => q.after('job_loss', 'new_job')),
  A('jackpot', '🎰', 'Jackpot', 'Win the lottery', nth('lottery_win')),
  A('from_zero', '🌱', 'From Zero', 'Go bankrupt and reach comfort again', q => q.afterField('bankruptcy', F.WEALTH, 50)),
  A('comfortable', '💰', 'Comfortable', 'Reach a wealth of 80', q => q.field(F.WEALTH, 80, 18 * YEAR)),
  A('in_print', '📖', 'In Print', 'Publish a book', nth('publish_book')),
  A('white_wall', '🎨', 'White Wall', 'Exhibit art', nth('art_exhibit')),
  A('famous', '🌟', 'Known to Strangers', 'Reach a fame of 40', field(F.FAME, 40)),
  A('finish_line', '🏃', 'Finish Line', 'Run a marathon', nth('marathon')),
  A('five_finishes', '👟', 'Worn-out Shoes', 'Run five marathons', nth('marathon', 5)),
  A('well_read', '📚', 'Well Read', 'Read 500 books', total('books', 500)),
  A('caffeinated', '☕', 'Caffeinated', 'Drink 25,000 coffees', total('coffees', 25000)),
  A('around_the_world', '🌍', 'Around the World on Foot', 'Walk 40,075 km', total('km', 40075)),
  A('two_billion', '🫀', 'Two Billion Beats', 'Reach two billion heartbeats', total('beats', 2e9)),
  A('stamps', '🛂', 'Stamps', 'Visit five countries', field(F.COUNTRIES, 5)),
  A('globetrotter', '✈️', 'Globetrotter', 'Visit ten countries', field(F.COUNTRIES, 10)),
  A('front_row', '🎶', 'Front Row', 'Go to 20 concerts', nth('concert', 20)),
  A('good_neighbour', '🧡', 'Good Neighbour', 'Volunteer ten times', nth('volunteer_work', 10)),
  A('clean', '🌿', 'One Day at a Time', 'Recover from addiction', nth('addiction_recovery')),
  A('rang_the_bell', '🌈', 'Rang the Bell', 'Survive cancer', nth('cancer_remission')),
  A('still_here', '🫶', 'Still Here', 'Survive a heart attack or stroke by five years', q => q.survived(['heart_attack', 'stroke'], 5)),
  A('finally', '🌠', 'Finally', 'Fulfil a lifelong dream', nth('lifelong_dream')),
  A('clock_out', '🎉', 'Clocked Out', 'Retire', nth('retirement_party')),
  A('early_exit', '🏝️', 'Early Exit', 'Retire before 60', q => q.eventWhere('retirement_party', (e, d) => d < 60 * YEAR)),
  A('nomad', '🚚', 'New Backdrop', 'Live in five towns', q => q.life.places[4]?.day ?? null),
  A('thirty_thousand', '📺', 'Thirty Thousand Episodes', 'Stay on air for 30,000 days', q => (q.life.deathDay >= 29999 ? 29999 : null)),
  A('ninety', '🕯️', 'Ninety Candles', 'Turn ninety', lived(90)),
  A('season_finale', '💯', 'Series Record', 'Reach the last day of the show, at a hundred', q => (q.life.deathDay === 36500 ? 36500 : null)),
  A('soup_of_childhood', '✂️', 'Hold Still', 'Survive the first haircut', nth('first_haircut')),
  A('deep_end', '🏊', 'The Deep End', 'Learn to swim', nth('learn_swim')),
  A('no_adults', '🌳', 'No Adults Allowed', 'Have a treehouse', nth('treehouse')),
  A('entrepreneur', '🍋', 'Entrepreneur', 'Run a lemonade stand', nth('lemonade_stand')),
  A('snow_day', '⛄', 'Is It Always Like This?', 'See snow for the first time', nth('first_snow')),
  A('frequent_flyer', '🪑', 'Regular Customer', 'Get detention three times', nth('detention', 3)),
  A('dear_future', '⏳', 'Dear Future Me', 'Dig up a time capsule', q => q.eventWhere('time_capsule', e => e.opened)),
  A('not_burnt', '🍳', 'Not Burnt', 'Learn to cook', nth('learn_to_cook')),
  A('chefs_kiss', '🍲', "Chef's Kiss", 'Reach a cooking skill of 60', field(F.COOKING, 60)),
  A('golden_ladle', '🥄', 'Golden Ladle', 'Win a cooking contest', q => q.eventWhere('cooking_contest', e => e.rank === 1)),
  A('beginner', '🎯', 'Getting the Hang of It', 'Get decent at a hobby', nth('hobby_milestone')),
  A('master', '🏅', 'Master', 'Reach a hobby skill of 80', field(F.HOBBY_SKILL, 80)),
  A('virtuoso', '👑', 'Virtuoso', 'Reach a hobby skill of 90', field(F.HOBBY_SKILL, 90)),
  A('ten_thousand', '⌛', 'Ten Thousand Hours', 'Practise a hobby for 10,000 hours', total('practice', 10000)),
  A('dabbler', '🧩', 'Dabbler', 'Take up eight hobbies', nth('new_hobby', 8)),
  A('renaissance', '🎭', 'Renaissance Person', 'Have hobbies from five of the six families', q => q.families(5)),
  A('double_life', '🎪', 'Double Life', 'Have two hobbies at once', q => q.eventWhere('new_hobby', e => e.second)),
  A('checkmate', '♟️', 'Checkmate', 'Win a chess tournament', q => q.eventWhere('chess_tournament', e => e.rank === 1)),
  A('best_in_show', '🥕', 'Best in Show', 'Win a garden prize', nth('garden_prize')),
  A('full_set', '📮', 'Full Set', 'Complete a collection', nth('collection_complete')),
  A('side_a', '💿', 'Side A', 'Release a record', nth('record_release')),
  A('this_big', '🐟', 'This Big', 'Land a really big fish', q => q.eventWhere('big_catch', e => e.kilos >= 20)),
  A('top_of_the_set', '🚩', 'Top of the Set', 'Stand on a summit', nth('summit_reached')),
  A('three_peaks', '🏔️', 'Three Peaks', 'Stand on three summits', nth('summit_reached', 3)),
  A('crossed_off', '✅', 'Crossed Off', 'Reach a life goal', nth('goal_reached')),
  A('all_of_them', '📜', 'The Whole List', 'Reach three life goals', nth('goal_reached', 3)),
  A('let_it_go', '🍃', 'Let It Go', 'Give up a goal, and reach another one later', q => q.after('goal_dropped', 'goal_reached')),
  A('long_haul', '🧭', 'The Long Haul', 'Reach a goal after twenty years', q => q.life.goals.filter(g => g.doneDay !== null && g.doneDay - g.setDay >= 20 * YEAR).map(g => g.doneDay).sort((a, b) => a - b)[0] ?? null),
  A('subtitles_off', '🗣️', 'Subtitles Off', 'Learn a language', nth('language_learned')),
  A('small_chair', '🌜', 'Small Chair', 'Take three night classes', nth('night_class', 3)),
  A('two_toasters', '🗝️', 'Two Toasters', 'Move in with someone', nth('move_in_together')),
  A('aisle_seven', '😳', 'Aisle Seven', 'Run into an ex three times', nth('ran_into_ex', 3)),
  A('always_a_guest', '💐', 'Always a Guest', 'Attend ten weddings', nth('wedding_guest', 10)),
  A('they_remembered', '🎈', 'They Remembered', 'Get a surprise party', nth('surprise_party')),
  A('hedge_war', '🪓', 'The Hedge War', 'Fall out with a neighbour', nth('neighbour_feud')),
  A('night_shift', '🌡️', 'Night Shift', 'Sit up with a sick child five times', nth('child_sick', 5)),
  A('proud_speech', '👰', 'Four Minutes Too Long', 'Give a speech at the wedding of a child', nth('child_wedding')),
  A('three_generations', '🧳', 'Three Generations', 'Have a parent move in', nth('parent_moves_in')),
  A('good_biscuits', '🍪', 'The Good Biscuits', 'Have grandchildren visit ten times', nth('grandchild_visit', 10)),
  A('close_knit', '🫂', 'Close Knit', 'Reach a family bond of 85 as an adult', q => q.field(F.BOND, 85, 25 * YEAR)),
  A('reason_to_get_up', '☀️', 'Reason to Get Up', 'Reach a sense of purpose of 80', field(F.PURPOSE, 80)),
  A('home_again', '🎀', 'Home Again', 'Get a lost pet back', nth('pet_found')),
  A('patented', '📝', 'Patented', 'Invent something', nth('patent')),
  A('lanyard', '🎙️', 'Lanyard', 'Give a keynote', nth('keynote')),
  A('under_a_wing', '🧑‍🏫', 'Under a Wing', 'Become a mentor', nth('mentor_someone')),
  A('half_a_suit', '💻', 'Half a Suit', 'Work from home', nth('remote_work')),
  A('three_weeks', '🧱', 'Three Weeks, He Said', 'Renovate a home', nth('home_renovation')),
  A('long_way_round', '🛣️', 'The Long Way Round', 'Take ten road trips', nth('road_trip', 10)),
  A('hard_shoulder', '🛠️', 'Hard Shoulder', 'Break down five times', nth('car_breakdown', 5)),
  A('wet_socks', '⛺', 'Wet Socks', 'Survive a camping disaster', nth('camping_disaster')),
  A('nine_restaurants', '🛳️', 'Nine Restaurants', 'Go on a cruise', nth('cruise')),
  A('permanent', '🖋️', 'Permanent', 'Get a tattoo', nth('tattoo')),
  A('pint_giver', '🩸', 'Eight Biscuits', 'Give blood eight times', nth('blood_donation', 8)),
  A('hero', '🛟', 'Unscripted Hero', 'Save someone', nth('rescue')),
  A('curtain', '🌌', 'Green Curtain', 'See the northern lights', nth('northern_lights')),
  A('lights_out', '🌑', 'Who Turned That Off?', 'See an eclipse', nth('eclipse')),
  A('wishes', '☄️', 'Out of Wishes', 'Watch three meteor showers', nth('meteor_shower', 3)),
  A('all_weathers', '🌦️', 'All Weathers', 'Live through a storm, a heatwave and being snowed in', q => q.all('big_storm', 'heatwave', 'snowed_in')),
  A('in_own_words', '📔', 'In Their Own Words', 'Write a memoir', nth('memoir')),
  A('familiar_face', '🧍', 'Familiar Face', 'Recognise an extra', nth('seen_that_extra')),
  A('own_cloud', '🌧️', 'A Cloud of Their Own', 'Be rained on alone', nth('rain_only_here')),
  A('seam', '🧵', 'The Seam', 'See the sky come loose', nth('sky_tear')),
  A('suspicious', '🕵️', 'Asking Questions', 'See the show leak through twice', q => q.ix.events.filter(x => LEAKS.includes(x.e.id))[1]?.day ?? null),
  A('sirius', '💡', 'Sirius', 'See a studio light fall from the sky', nth('studio_light_falls')),
  A('same_dog', '🔁', 'Same Dog, Three Times', 'Notice the loop', nth('deja_vu_day')),
  A('wrong_frequency', '📻', 'Wrong Frequency', 'Hear the crew on the radio', nth('radio_glitch')),
];

class Query {
  constructor(life, ix) { this.life = life; this.ix = ix; }
  nth(id, n) { return this.ix.days[id]?.[n - 1] ?? null; }
  eventWhere(id, ok) { return this.ix.events.find(x => x.e.id === id && ok(x.e, x.day))?.day ?? null; }
  field(f, v, from = 0) {
    const { buf, deathDay } = this.life;
    for (let d = Math.ceil(from); d < deathDay; d++) if (buf[d * FIELDS + f] >= v) return d;
    return null;
  }
  total(key, v) {                   // first day whose running total reaches v
    const last = this.life.deathDay - 1, value = d => totals(this.ix, d)[S[key]];
    if (last < 0 || value(last) < v) return null;
    let lo = 0, hi = last;
    while (lo < hi) { const m = (lo + hi) >> 1; if (value(m) >= v) hi = m; else lo = m + 1; }
    return lo;
  }
  /** The day on which all of the events have happened at least once. */
  all(...ids) { const d = ids.map(id => this.nth(id, 1)); return d.includes(null) ? null : Math.max(...d); }
  families(n) {
    const seen = new Set();
    for (const { day, e } of this.ix.events) if (e.id === 'new_hobby' || e.id === 'learn_instrument') { seen.add(HOBBY_INFO[e.hobby].family); if (seen.size === n) return day; }
    return null;
  }
  friendship(years) {
    const need = Math.ceil(years * YEAR), ends = [];
    for (const p of this.ix.friends) for (const [a, b] of p.spans) if ((b ?? this.life.deathDay) - a >= need) ends.push(a + need);
    return ends.length ? Math.min(...ends) : null;
  }
  after(a, b) { const d = this.nth(a, 1); return d === null ? null : this.ix.days[b]?.find(x => x > d) ?? null; }
  afterField(id, f, v) { const d = this.nth(id, 1); return d === null ? null : this.field(f, v, d + 1); }
  survived(ids, years) {
    const need = Math.ceil(years * YEAR), d = Math.min(...ids.map(id => this.nth(id, 1) ?? Infinity));
    return d + need < this.life.deathDay ? d + need : null;
  }
}

// ─── Epitaph ──────────────────────────────────────────────────────────────────

function buildEpitaph(life, ix) {
  const { people, deathDay, traits } = life, rng = makeRng(life.masterSeed, -12), age = ageOn(deathDay), n = id => ix.days[id]?.length || 0;
  const first = life.name.first;
  if (age < 18) return `${life.name}, ${age < 1 ? 'less than a year' : age === 1 ? 'one year' : `${age} years`} on air. The shortest shows are the ones people remember word for word.`;

  const roles = [], long = life.jobs.reduce((a, j) => (!a || (j.to ?? deathDay) - j.from > (a.to ?? deathDay) - a.from ? j : a), null);
  const job = long && life.jobs.filter(j => j.work === long.work && j.category === long.category).reduce((a, j) => (j.tier > a.tier ? j : a), long);     // the best title in the longest line of work
  if (job) roles.push(/^(DJ|Open)/.test(job.title) ? job.title : job.title.toLowerCase());
  const kids = n('first_child') + n('subsequent_child');
  if (kids) roles.push(kids === 1 ? 'parent of one' : `parent of ${['', '', 'two', 'three', 'four', 'five'][kids] || 'many'}`);
  if (n('publish_book')) roles.push('author'); else if (n('art_exhibit')) roles.push('artist'); else if (n('marathon') > 1) roles.push('runner'); else if (n('volunteer_work') > 8) roles.push('good neighbour');

  const spouse = [...people.values()].filter(p => p.marriedOnDay !== undefined).sort((a, b) => (b.leftOnDay ?? deathDay) - b.marriedOnDay - (a.leftOnDay ?? deathDay) + a.marriedOnDay)[0];
  const years = spouse ? Math.round(((spouse.leftOnDay ?? deathDay) - spouse.marriedOnDay) / YEAR) : 0;
  const happy = ix.series.happiness.reduce((a, b) => a + b, 0) / ix.series.happiness.length;
  const lines = [];
  if (years >= 25) lines.push(`Loved ${spouse.name.first} for ${years} years and said so on most of them.`);
  if (n('lottery_win')) lines.push('Won the lottery once and never stopped checking the numbers.');
  if (LEAKS.some(id => n(id))) lines.push('Always suspected something about the sky.');
  if (n('lifelong_dream')) lines.push('Got round to it in the end.');
  if (n('job_loss') + n('business_failure') + n('bankruptcy') + n('divorce') >= 5) lines.push('Fell down often, got up one time more.');
  if (n('addiction_recovery') || n('cancer_remission') > 1) lines.push('Came back from further away than most.');
  if (n('adopt_pet') >= 4) lines.push('Survived by a great many good reports from animals.');
  if (traits.introversion > 0.75) lines.push('Said little, noticed everything.');
  if (traits.introversion < 0.25) lines.push('Never left a party first.');
  if (happy > 72) lines.push('Was, against all the rules of drama, happy.');
  if (happy < 48) lines.push('It was not an easy script. It was played with care.');
  if (!lines.length) lines.push(...['Watched by everyone, known by a few. The few were enough.', 'Left the kitchen light on.', 'Good morning, and in case we do not see you: good night.']);
  // A second line about what filled the days: a goal, the hobby, a quirk, or the weather.
  const own = [], h = mainHobby(life.buf, 0, deathDay), won = life.goals.filter(g => g.doneDay !== null), lost = life.goals.filter(g => g.doneDay === null);
  if (h) own.push(HOBBY_STORY[HOBBY_INFO[h].id][1], HOBBY_STORY[HOBBY_INFO[h].id][1]);
  for (const q of life.quirks) own.push(QUIRK_STORY[q.id]);
  if (won.length) own.push(`Wanted to ${lower(pick(rng, won).name)}, and did.`);
  if (won.length > 2) own.push('Finished the list.');
  if (lost.length && !won.length) own.push(`Always meant to ${lower(pick(rng, lost).name)}. Talked about it beautifully.`);
  if (n('snowed_in') > 4) own.push('Knew what to do with snow.');
  if (n('garden_prize')) own.push('Survived by one enormous marrow.');
  if (n('memoir')) own.push('The rest is in the book.');
  return `${life.name}, ${age}. ${roles.length ? `${list(roles).replace(/^./, c => c.toUpperCase())}. ` : ''}${pick(rng, lines)}${own.length ? ` ${pick(rng, own)}` : ''}`;
}
const lower = s => s[0].toLowerCase() + s.slice(1);

// ─── Entry point ──────────────────────────────────────────────────────────────

/**
 * @param {object} life  result of simulateLife()
 * @returns {{
 *   milestones: Array<{ day, age, id, icon, title, text, tone }>,
 *   stats: Array<{ id, label, value, unit, group, counter }>,
 *   series: { [track:string]: number[] },            // yearly means; index = age
 *   chapters: Array<{ title, fromDay, toDay }>,      // tile the life, both ends inclusive
 *   achievements: Array<{ id, icon, title, desc, day: number|null }>,   // null = never unlocked
 *   epitaph: string,
 * }}
 */
export function buildChronicle(life) {
  const ix = indexOf(life), q = new Query(life, ix);
  return {
    milestones: buildMilestones(life, ix),
    stats: statsUpTo(life, life.deathDay),
    series: Object.fromEntries(Object.entries(ix.series).map(([k, v]) => [k, [...v]])),
    chapters: buildChapters(life, ix),
    achievements: ACHIEVEMENTS.map(({ id, icon, title, desc, when }) => ({ id, icon, title, desc, day: when(q) })),
    epitaph: buildEpitaph(life, ix),
  };
}
