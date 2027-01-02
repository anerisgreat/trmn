// belongings.js — vehicles, homes, venues and keepsakes, derived from a life. Pure; see docs/CONTRACT.md.
// Everything about a life is worked out once (WeakMap) and then only looked up by day.
// Offsets: 2300000+day vehicles · 2340000+day keepsakes · 2380000 homes, family car · 2390000 venues of a town · 2420000 today's venue
import { makeRng, getDay, F, FIELDS } from './life.js';
import { climateOf } from './world.js';
import { heirloomsOn } from './stories.js';

const YEAR = 365.25;
const clamp = (v, lo = 0, hi = 1) => v < lo ? lo : v > hi ? hi : v;
const pick = (r, a) => a[Math.floor(r() * a.length)];
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
/** Weighted choice from { key: weight }. */
function choose(r, odds) { const e = Object.entries(odds).filter(x => x[1] > 0); let u = r() * e.reduce((a, x) => a + x[1], 0); for (const [k, w] of e) if ((u -= w) < 0) return k; return e.at(-1)[0]; }
const once = make => { const m = new WeakMap(); return life => { let v = m.get(life); if (!v) m.set(life, v = make(life)); return v; }; };
const townOn = (life, day) => (life.places ?? []).findLast(p => p.day <= day)?.name ?? 'Seahaven';
const firstName = p => p?.name?.first ?? null;
const events = life => [...life.eventLog].flatMap(([day, list]) => list.map(e => ({ day, e })));

// ─── VEHICLES ─────────────────────────────────────────────────────────────────
export const VEHICLE_TYPES = ['hatchback', 'sedan', 'wagon', 'suv', 'pickup', 'van', 'sports', 'convertible', 'beetle', 'kei', 'classic', 'electric', 'camper', 'motorbike', 'scooter', 'bicycle'];
const PAINT = { plain: [0xf7f3ea, 0x8d979f, 0x33302f, 0xcfd0c8, 0x4d6d92, 0xa7a196], warm: [0xc97b5a, 0xe07a5f, 0xd9a441, 0x7a3440, 0xa8553f, 0xf3d58a], cool: [0x4f8f8f, 0x9cc9dd, 0x5f9460, 0x9db38a, 0x2d3b55, 0xb9d8c2] };
const NICK = {
  any: 'Gerald|Brenda|Old Susan|The Biscuit|Norman|Doris|The Potato|Clive|Margot|The Toaster|Barnaby|Agnes|Mister Beige|Pamela|The Loaf|Humphrey|Beryl|Kevin|Lady Rattle|The Compromise|Winifred|Boris|The Usual|Trudy|Colin|Dented Dave|Ophelia|Uncle Rust|The Teapot|Mildred|Stanley|Plan B|Geraldine|Second Gear',
  suv: 'The Fridge|Big Linda|The Cathedral|Goliath|The Living Room', pickup: 'Hank|The Mule|Dusty|Big Earl|Haystack', van: 'The Whale|Moby|The Shed|Bread Van|Aunt Hilda', sports: 'The Mistake|Vroom|Red Monday|Bad Idea|Low Profile',
  convertible: 'Sunburn|Breezy|Hat Thief|Gloria|Bad Hair Day', beetle: 'Ladybird|Bug|Herb|Pea|Dot', kei: 'Pocket|Crumb|Half Pint|Button|Teacup', classic: 'The Duchess|Sir Leaks|Eleanor|Grandfather|The Colonel',
  electric: 'Whisper|Sparky|Extension Cord|Hush|Kettle', camper: 'The Snail|Wanderlust Wendy|Hotel Regret|Turtle|The Long Weekend', motorbike: 'Thunderpants|Black Betty|Midlife|Nightingale|Loud Steve', scooter: 'Wasp|Noodle|Hairdryer|Pip|Lemon',
  bicycle: 'Squeaky|Rosinante|Clank|Green Bean|Two Wheels Good|The Commuter|Bell', kid: 'Lightning|Turbo|The Red One|Rocket|Scraped Knee|Comet|Speedy|Dragon',
};
const PRICE = { kei: 12, beetle: 16, hatchback: 26, scooter: 5, bicycle: 1, sedan: 40, wagon: 42, van: 36, pickup: 44, electric: 62, suv: 66, classic: 70, convertible: 60, sports: 68, camper: 60, motorbike: 30 };
const spare = new Set(['bicycle', 'scooter', 'motorbike', 'camper']);          // things owned next to the car

const DRIVES = new Set(['learn_bike', 'drivers_license', 'buy_car', 'car_crash', 'car_breakdown', 'bankruptcy', 'midlife_crisis', 'lottery_win', 'retirement_party', 'lifelong_dream', 'road_trip', 'sabbatical', 'gap_year', 'inheritance', 'move_care_home', 'dementia_onset']);
const garage = once(life => {
  const seed = life.masterSeed, clim = climateOf(seed), T = life.traits ?? {}, open = T.openness ?? 0.5, careful = T.conscientiousness ?? 0.5, outgoing = T.extraversion ?? 1 - (T.introversion ?? 0.5);
  const all = [], end = life.deathDay ?? 36500, at = d => { const o = clamp(d, 0, end - 1) * FIELDS, b = life.buf; return { wealthLevel: b[o + F.WEALTH], numChildren: b[o + F.CHILDREN], jobCategory: b[o + F.JOB_CAT], inCollege: b[o + F.IN_COLLEGE] === 1, hobby: b[o + F.HOBBY], hobby2: b[o + F.HOBBY2] }; };
  let n = 0;
  const get = (r, type, day, o = {}) => {
    const flashy = 0.35 + outgoing * 0.4, group = type === 'sports' || type === 'convertible' || o.kid ? (r() < 0.75 ? 'warm' : 'cool') : r() > flashy ? 'plain' : r() < 0.5 ? 'warm' : 'cool';
    const pool = (o.kid ? NICK.kid : NICK[type] && (type === 'bicycle' || r() < 0.6) ? NICK[type] : NICK.any).split('|').filter(x => !all.some(v => v.name === x));
    const v = { id: `v${n++}`, type, color: pick(r, PAINT[group]), name: pool.length ? pick(r, pool) : 'Number ' + n, sinceDay: day, until: end, wear0: o.wear ?? 0, bumps: [], owner: o.owner ?? 'self' };
    all.push(v); return v;
  };
  const have = (day, f = () => true) => all.filter(v => v.owner === 'self' && v.sinceDay <= day && v.until > day && f(v));
  const car = day => have(day, v => !spare.has(v.type))[0];
  const typeFor = (r, s, age, day) => {
    const w = s.wealthLevel, kids = s.numChildren && age < 62 ? s.numChildren : 0, lean = t => Math.exp(-(((w - PRICE[t]) / (w > PRICE[t] ? 42 : 17)) ** 2));
    const like = { hatchback: 1.5, sedan: 1 + careful * 0.9, wagon: 0.5 + kids * 0.8 + (s.hobby === 16 ? 0.6 : 0), suv: 0.5 + kids * 0.5 + (clim.region === 'mountains' ? 0.8 : 0) + (clim.id === 'desert' ? 0.4 : 0), pickup: 0.25 + (s.jobCategory === 3 ? 1.6 : 0) + (clim.region === 'plains' ? 0.6 : 0),
      van: 0.15 + (kids > 2 ? 2.2 : kids * 0.3) + (s.jobCategory === 3 ? 0.7 : 0) + (s.hobby === 20 ? 1.2 : 0), sports: kids ? 0.15 : age < 60 ? 0.7 * outgoing + 0.3 : 0.2, convertible: (kids ? 0.12 : 0.55) * (['mediterranean', 'desert', 'tropical'].includes(clim.id) ? 1.9 : clim.id === 'nordic' ? 0.3 : 0.8),
      beetle: 0.45 + open * 0.9, kei: (kids > 1 ? 0.1 : 0.7) + (clim.region === 'city' ? 0.8 : 0), classic: age > 40 ? 0.35 + open * 0.4 + (s.hobby === 34 ? 1.2 : 0) : 0.06, electric: 0.5 + open * 0.9 + (clim.region === 'city' ? 0.4 : 0) };
    const last = car(day)?.type; if (last) like[last] = (like[last] ?? 0) * 0.35;
    return choose(r, Object.fromEntries(Object.entries(like).map(([t, k]) => [t, k * lean(t)])));
  };
  const usedWear = (r, s) => clamp((62 - s.wealthLevel) / 100 + (r() - 0.4) * 0.35, 0, 0.7);
  const trade = (r, day, s, age, type) => { const old = car(day); if (old && !(s.wealthLevel > 78 && r() < 0.35)) old.until = day; return get(r, type ?? typeFor(r, s, age, day), day, { wear: usedWear(r, s) }); };

  // The parents' cars, until the first home away from them.
  const p = makeRng(seed, 2380000), pw = life.parentWealth ?? 45, sibs = [...life.people.values()].filter(x => /^sibling/.test(x.role)).length;
  let leaves = end; for (let d = 0; d < end; d += 5) if (life.buf[d * FIELDS + F.HOUSING] > 0) { leaves = d; break; }
  if (pw > 14) for (let d = -Math.floor(p() * 2500); d < leaves;) {
    const long = Math.floor((6 + p() * 6) * YEAR), odds = { hatchback: 1.4, sedan: 1.3, wagon: 1.2 + sibs * 0.4, suv: 0.7, van: 0.3 + (sibs > 1 ? 1.2 : 0), pickup: 0.3, beetle: 0.5, kei: sibs ? 0.1 : 0.5, classic: 0.15, electric: 0.5 };
    const v = get(p, choose(p, Object.fromEntries(Object.entries(odds).map(([t, k]) => [t, k * Math.exp(-(((pw - PRICE[t]) / 26) ** 2))]))), d, { owner: 'parents', wear: clamp((60 - pw) / 110) });
    v.until = Math.min(d + long, leaves); d += long;
  }
  const isHobby = (s, i) => s.hobby === i || s.hobby2 === i;
  const list = events(life), last = list.length - 1, lastBuy = list.findLast(x => x.e.id === 'buy_car')?.day ?? -1;
  let bikeAt = null, quit = end;
  // Things that depend on the state (hobbies, age) are looked at twice a year, between the events.
  let tick = 13 * 365;
  const look = day => {
    const s = at(day), age = day / YEAR, r = makeRng(seed, 2300000 + day);
    const own = t => have(day, v => v.type === t)[0];
    if (day >= quit) return;
    if (age < 80 && isHobby(s, 13) && !have(day, v => v.type === 'bicycle' && v.good)[0]) { if (own('bicycle')) own('bicycle').until = day; get(r, 'bicycle', day, {}).good = true; bikeAt ??= day; }
    if (age >= 18 && age < 76 && isHobby(s, 36) && !own('motorbike') && s.wealthLevel > 15) { get(r, 'motorbike', day, { wear: usedWear(r, s) }).hobby = true; }
    const m = own('motorbike'); if (m && m.hobby && !isHobby(s, 36) && r() < 0.3) m.until = day;
    const c = own('camper'); if (c && (age > 82 || r() < 0.03)) c.until = day;
    if (bikeAt != null && !own('bicycle') && age >= 13 && age < 70 && r() < (s.inCollege ? 0.5 : (age < 20 ? 0.3 : 0.05) * (clim.region === 'hills' || clim.region === 'mountains' ? 0.5 : 1))) get(r, 'bicycle', day, { wear: r() * 0.5 });
    const b = own('bicycle'); if (b && (age > 78 || (!isHobby(s, 13) && r() < 0.045))) b.until = day;
    if (age >= 16 && age < 45 && !car(day) && !own('scooter') && s.wealthLevel > 8 && r() < 0.05 * (['mediterranean', 'tropical'].includes(clim.id) ? 2.5 : clim.id === 'nordic' ? 0.4 : 1)) get(r, 'scooter', day, { wear: r() * 0.5 });
    const sc = own('scooter'); if (sc && (age > 50 || (car(day) && r() < 0.2))) sc.until = day;
    const mine = car(day); if (mine && wearOn(mine, day) >= 1 && r() < 0.35) mine.until = day;
    if (age > 84 && r() < 0.18 && have(day).length) { quit = day; for (const v of have(day)) v.until = day; }
  };
  for (let i = 0; i <= last; i++) {
    const { day, e } = list[i], age = day / YEAR; if (!DRIVES.has(e.id)) continue;
    for (; tick < day; tick += 183) look(tick);
    if (day >= quit) break;
    const r = makeRng(seed, 2300000 + day), s = at(day);
    if (e.id === 'learn_bike') { bikeAt = day; const b = get(r, 'bicycle', day, { kid: true }); b.until = Math.min(end, Math.floor((12 + r() * 2) * YEAR)); if (b.until <= day) b.until = Math.min(end, day + 1500); }
    else if (e.id === 'drivers_license') { if (!car(day) && r() < 0.2 + pw / 220) { const dad = all.findLast(v => v.owner === 'parents'); get(r, r() < 0.3 && dad ? dad.type : choose(r, { hatchback: 3, beetle: 2, kei: 2, wagon: 1, sedan: 0.6, pickup: 0.5 }), day, { wear: 0.55 + r() * 0.3 }); } }
    else if (e.id === 'buy_car') { const type = VEHICLE_TYPES.includes(e.vehicle) ? e.vehicle : undefined; if (spare.has(type)) { const old = have(day, v => v.type === type)[0]; if (old) old.until = day; get(r, type, day, { wear: usedWear(r, s) }); } else trade(r, day, s, age, type); }
    else if (e.id === 'car_crash') { const v = car(day); if (v) { if (r() < 0.6) { v.until = day; if (s.wealthLevel > 18) { const d = Math.min(day + 20 + Math.floor(r() * 60), end - 1); if (d > day) get(r, typeFor(r, { ...s, wealthLevel: s.wealthLevel * 0.75 }, age, day), d, { wear: 0.25 + r() * 0.3 }); } } else v.bumps.push([day, 0.25]); } }
    else if (e.id === 'car_breakdown') { const v = car(day); if (v) { v.bumps.push([day, 0.14]); if (wearOn(v, day) > 0.95) v.until = day; } }
    else if (e.id === 'bankruptcy') { for (const v of have(day)) if (v.type !== 'bicycle') v.until = day; if (r() < 0.5) get(r, r() < 0.5 ? 'scooter' : 'bicycle', day, { wear: 0.6 }); }
    else if (e.id === 'midlife_crisis' && s.wealthLevel > 25) { const u = r(); if (u < 0.45 && !have(day, v => v.type === 'motorbike')[0]) get(r, 'motorbike', day, { wear: 0.1 }).until = Math.min(end, day + Math.floor((2 + r() * 7) * YEAR)); else if (u < 0.75) trade(r, day, s, age, r() < 0.5 ? 'sports' : 'convertible'); }
    else if (e.id === 'lottery_win') trade(r, day, { ...s, wealthLevel: 95 }, age, pick(r, ['sports', 'convertible', 'classic', 'electric', 'suv']));
    else if ((e.id === 'retirement_party' || e.id === 'lifelong_dream' || e.id === 'road_trip' || e.id === 'sabbatical' || e.id === 'gap_year') && age < 76 && !have(day, v => v.type === 'camper')[0]) { if (r() < (s.wealthLevel > 42 ? 0.2 : 0.06) * (0.5 + open)) get(r, 'camper', day, { wear: usedWear(r, s) }); }
    else if (e.id === 'inheritance' && r() < 0.16) get(r, 'classic', day, { wear: 0.4 }).until = Math.min(end, day + Math.floor((3 + r() * 9) * YEAR));
    else if (e.id === 'move_care_home') quit = day;
    else if (e.id === 'dementia_onset' && age > 50) quit = day < lastBuy ? Math.min(quit, lastBuy + Math.floor((0.5 + r() * 2) * YEAR)) : day;   // the keys go, but not before the last car in the log
  }
  for (; tick < end; tick += 183) look(tick);
  for (const v of all) if (v.owner === 'self') v.until = Math.min(v.until, Math.max(v.sinceDay, quit));
  return all.filter(v => v.until > v.sinceDay).map(v => ({ ...v, until: Math.min(v.until, end) }));
});
const PACE = { bicycle: 0.05, scooter: 0.06, motorbike: 0.05, classic: 0.012 };
function wearOn(v, day) { let w = v.wear0 + Math.max(0, day - v.sinceDay) / YEAR * (PACE[v.type] ?? 0.052); for (const [d, b] of v.bumps) if (d <= day) w += b; return clamp(w); }
const rankOf = v => (v.type === 'bicycle' ? 4 : v.type === 'scooter' ? 3 : v.type === 'motorbike' ? 2 : v.type === 'camper' ? 1 : 0) + (v.owner === 'parents' ? 0.5 : 0);

/** What stands in front of the house, the one in daily use first (newest car, then two wheels). `owner` is 'parents' while it is theirs. */
export function vehiclesOn(life, day) {
  return garage(life).filter(v => v.sinceDay <= day && v.until > day).sort((a, b) => rankOf(a) - rankOf(b) || b.sinceDay - a.sinceDay)
    .map(v => ({ id: v.id, type: v.type, color: v.color, name: v.name, sinceDay: v.sinceDay, wear: wearOn(v, day), owner: v.owner }));
}

// ─── HOMES ────────────────────────────────────────────────────────────────────
export const HOME_KINDS = ['parents', 'dorm', 'rental', 'house', 'big_house', 'care_home'];
export const HOME_STYLES = ['cottage', 'modern', 'industrial', 'farmhouse', 'townhouse', 'bungalow', 'brick_block', 'loft', 'cabin'];
const MOVES = new Set(['first_apartment', 'buy_home', 'sell_home', 'move_city', 'move_in_together', 'move_care_home', 'divorce']);
const STREETS = 'Marigold Lane|Lantern Street|Old Harbour Road|Camera Close|Mulberry Row|Second Take Road|Quiet Street|Tin Kettle Lane|Plum Tree Court|Halfway Hill|Baker’s Steps|Moonrise Avenue|Painted Sky Drive|Goose Lane|Wickerwork Street|Little Bridge Road|Curtain Road|Ferry Lane|Sugar Hill|Low Sun Terrace|Long Shadow Lane|Button Street|Extra’s Row|Cardigan Way';
function styleFor(r, kind, clim, s) {
  const reg = clim.region, w = s.wealthLevel ?? 45, city = reg === 'city';
  if (kind === 'care_home') return pick(r, ['bungalow', 'brick_block', 'cottage']);
  if (kind === 'dorm') return pick(r, ['brick_block', 'brick_block', 'modern', 'industrial']);
  if (kind === 'rental') return choose(r, { brick_block: 3 + (w < 35 ? 2 : 0), townhouse: 1.6, loft: city ? 1.6 : 0.5, industrial: city ? 1.2 : 0.4, modern: w > 45 ? 1.4 : 0.4, bungalow: city ? 0.2 : 0.8, cottage: city ? 0 : 0.6 });
  const big = kind === 'big_house' || w > 66;
  return choose(r, { cottage: (big ? 0.7 : 1.8) + (reg === 'coast' ? 0.8 : 0), modern: big ? 2.4 : 0.6, farmhouse: reg === 'plains' ? 3 : reg === 'hills' ? 1.6 : 0.3, townhouse: city ? 3 : 0.7, bungalow: (big ? 0.4 : 1.3) + (clim.id === 'desert' || clim.id === 'tropical' ? 1.8 : 0),
    cabin: reg === 'mountains' ? 2.8 : clim.id === 'nordic' ? 1.5 : 0.15, loft: city && big ? 1 : 0.1, industrial: city ? 0.5 : 0.1, brick_block: city && !big ? 0.7 : 0.05 });
}
const homes = once(life => {
  const seed = life.masterSeed, clim = climateOf(seed), end = Math.max(1, life.deathDay ?? 36500), out = [], H = d => life.buf[d * FIELDS + F.HOUSING] | 0;
  const add = (day, h) => {
    if (h === 0 && out.length) { out.push({ ...out[0], from: day, sinceDay: day }); return; }         // back to the old room
    const r = makeRng(seed, 2380100 + out.length), s = h === 0 ? { wealthLevel: life.parentWealth } : getDay(life.buf, day), kind = HOME_KINDS[h], town = townOn(life, day);
    let style = styleFor(r, h === 0 ? ((s.wealthLevel ?? 45) < 28 ? 'rental' : (s.wealthLevel ?? 45) > 68 ? 'big_house' : 'house') : kind, clim, s), prev = out.at(-1);
    if (prev && prev.style === style && h > 1 && h < 5) style = styleFor(r, kind, clim, s);
    out.push({ key: 'home' + out.length, kind, style, plan: r(), sinceDay: day, from: day, town, address: `${1 + Math.floor(r() * 98)} ${pick(r, STREETS.split('|'))}` });
  };
  const moved = new Set(); for (const [d, list] of life.eventLog) if (list.some(e => MOVES.has(e.id) && !(e.id === 'divorce'))) moved.add(d);
  add(0, 0);
  for (let d = 1, h = 0; d < end; d++) { const k = H(d); if (k !== h || (k > 1 && k < 5 && moved.has(d))) { add(d, k); h = k; } }
  return out;
});
/** The home on that day. Going back to the parents gives back the same key, so the old room looks the same. */
export function homeOn(life, day) {
  const h = homes(life).findLast(x => x.from <= day) ?? homes(life)[0];
  return { key: h.key, kind: h.kind, style: h.style, plan: h.plan, sinceDay: h.sinceDay, town: h.town, address: h.address };
}

// ─── VENUES ───────────────────────────────────────────────────────────────────
// type: [how many a town has, share of visits that go to the regular one, names]. {L} a family name, {T} the town, {S} a street word.
const V = (count, loyal, names) => ({ count, loyal, names: names.split('|') });
const VENUES = {
  cafe: V(4, 0.74, 'The Second Cup|Café Interlude|Grounds for Appeal|The Slow Spoon|Kettle & Crumb|Bean There|The Corner Table|Café Rehearsal|Milk & Two Chairs|The Long Pause|Froth|Window Seat|{L}’s Coffee|The Paper Cup|Half Past Ten|Bitter Sweet|Refill|The Warm Side|Steam Room|Café Continuity|The Unread Newspaper|Saucer|Little Dipper|The Lost Glove'),
  restaurant: V(6, 0.42, 'The Copper Pan|Trattoria {L}|The Second Helping|Golden Carp|Table Nine|Chez {L}|The Salted Lemon|Lantern Garden|The Hungry Extra|Osteria Luna|Blue Door|The Good Fork|Saffron House|{L} & Daughters|The Last Reservation|Paper Lantern|The Olive Branch|Smoke & Onion|Casa Paloma|The Folded Napkin|Bistro Tuesday|The Quiet Pig|Harissa|Plum Blossom|Under the Stairs'),
  bar: V(3, 0.8, 'The Last Take|The Crooked Coaster|The Anchor|The Moth & Lamp|The Blind Camera|Closing Time|The Wet Umbrella|{L}’s|The Patient Dog|Off Air|The Low Stool|The Brass Ear|One More|The Tired Horse|The Dim View|Nobody’s Business|The Three Extras'),
  bakery: V(2, 0.85, 'Rise & Shine|The Daily Loaf|{L} Bakery|Crust & Co.|Upper Crumb|The Early Oven|Knead to Know|Flour Child|The Warm Paper Bag|Bread Winner|Sunday Rolls|Butter Side Up'),
  bookshop: V(2, 0.78, 'The Dog-Eared Page|Chapter Eleven|Spine & Co.|The Plot Thickens|Unfinished Stories|The Margin|Read Again|{L} Books|Between the Lines|The Turned Leaf|Footnotes|The Quiet Shelf|Second Edition'),
  gym: V(2, 0.92, 'Iron Will|The Sweat Shop|Tomorrow Fitness|{L}’s Gym|New Year Gym|Reps & Regrets|The Heavy Room|Pulse|Good Intentions|Mostly Stretching|The Squat Rack'),
  supermarket: V(3, 0.72, 'FreshCo|Basket|Daily Mart|{L} & Sons|SaveMore|The Big Aisle|Corner Fresh|Plenty|Aisle Nine|Turnip & Co.|Superb Market|Pantry'),
  store: V(5, 0.35, 'Odds & Ends|{L}’s Hardware|The Useful Shop|Button & Thread|Second Season|The Sock Drawer|Things|Nearly New|Paper & String|The Lamp Shop|Everything {L}|The Right Shoe|Bits & Bobs|Department of Coats'),
  market: V(2, 0.8, '{T} Market|Saturday Market|The Old Fish Hall|The Covered Market|Market on the Square|The Cabbage Exchange|Lantern Market'),
  cinema: V(2, 0.75, 'The Rialto|The Starlight|Electric Palace|The Paradise|Odeon {T}|The Orpheum|The Flicker|The Matinee|The Little Bijou|Screen Two|The Velvet Seat|The Luxor'),
  museum: V(2, 0.6, '{T} Museum|The {L} Collection|Museum of Small Things|The Old Customs House|Gallery North|Museum of Local Weather|The Long Gallery|The Button Museum|House of Clocks'),
  concert: V(2, 0.55, 'The Echo Room|{T} Hall|The Tin Roof|The Loud Barn|The Assembly|The Encore|The Velvet Amp|The Warehouse|Soundcheck|The Old Tram Shed'),
  casino: V(1, 1, 'The Lucky Seven|The Golden Goose|Casino Fortuna|The House Always|Double or Nothing|The Red Carpet|The Last Chip'),
  arcade: V(1, 1, 'Pixel Palace|Insert Coin|Token World|The High Score|Player Two|The Claw|Game Over & Over'),
  venue: V(3, 0.3, 'The Orangery|{T} Assembly Rooms|The Glass House|{L} Hall|The Old Boathouse|The Ballroom|The Long Barn|The Rose Room|The Grand, More or Less|The Folding Chair'),
  salon: V(2, 0.85, 'Curl Up & Dye|Shear Delight|A Cut Above|The Mane Event|{L} Hair|Fringe Benefits|Hair Today|Split Ends|The Parting'),
  barber: V(2, 0.9, 'The Close Shave|{L} & Son, Barbers|Short Back & Sides|The Sharp Chair|Clippers|Same As Last Time|The Hot Towel|A Little Off the Top'),
  laundromat: V(1, 1, 'The Spin Cycle|Bubble & Co.|The Lost Sock|Clean Slate|Tumble|Soap Opera|Wishy Washy|40 Degrees'),
  bowling: V(1, 1, 'Pin Drop|Gutter & Glory|Ten Pin Alley|Lucky Strike Lanes|Split Happens|Moonlight Lanes|Rented Shoes'), ice_rink: V(1, 1, 'The Frozen Pond|{T} Ice Hall|Cold Feet|Blade & Bruise|The Slippery Slope|The Mirror'),
  karaoke: V(1, 1, 'Off Key|Mike’s Mics|Sing Sing|The Wrong Verse|Echo & the Funnymen|Box of Songs|Tone Deaf'), nightclub: V(2, 0.6, 'Afterglow|The Basement|Neon Moth|Club Vertigo|Room 5|Late Edition|The Blue Hour|Strobe|Too Loud'),
  dance_studio: V(1, 1, 'Two Left Feet|Studio {L}|Step by Step|The Mirror Room|Dip & Turn|Heel & Toe'), pottery_studio: V(1, 1, 'Feat of Clay|The Wobbly Bowl|Kiln Time|Mud & Fire|Earth & Thumb|The Leaning Jug'),
  climbing_gym: V(1, 1, 'The Crux|Vertical|Chalk & Awe|The Overhang|Hold On|Up the Wall'), music_room: V(1, 1, '{L} Music School|The Practice Room|Scales & Arpeggios|The Patient Neighbour|Three Chords|The Metronome'),
  theatre: V(1, 1, 'Theatre Royal {T}|The Prompt Corner|The Little Theatre|The Trapdoor|The Red Curtain|The Playhouse|The Understudy'), stadium: V(1, 1, '{T} Park|The {L} Ground|Riverside Stadium|The Cauldron, Seats 900|Northside|The Mudbath'),
  swimming_pool: V(1, 1, '{T} Baths|The Lido|Deep End|The Blue Rectangle|No Running Pool|{L} Memorial Pool'), amusement_park: V(1, 1, 'Wonder Pier|Funderland|The Merry Go|Dizzy Acres|Cotton Candy Coast|Whirligig Park'),
  zoo: V(1, 1, '{T} Zoo|The Little Zoo|{L} Animal Park|The Sleepy Lion|Two By Two'), aquarium: V(1, 1, '{T} Aquarium|The Glass Sea|Deep Blue|The Octopus’s Office|Fish & Quiet'), observatory: V(1, 1, '{T} Observatory|The Dome on the Hill|{L} Observatory|The Upward Glance'),
  garden_center: V(1, 1, 'Root & Branch|Thyme to Grow|{L} Nurseries|The Potting Shed|Good Dirt|Bloomers|Mostly Alive'), mechanic: V(2, 0.9, '{L} Motors|The Oily Rag|Second Gear Garage|Honest {L}’s|Bang & Olafson|The Strange Noise|Nuts & Bolts'),
  gas_station: V(2, 0.6, 'Last Drop|Fill & Go|Route Nowhere|{L} Fuel|The Full Tank|Pump & Pantry'), bank: V(2, 0.95, 'First Bank of {T}|Mutual & Cautious|{L} Savings|Penny & Trust|The Sensible Bank|Harbour Credit'),
  vet: V(1, 1, 'Paws & Claws|Dr. {L}, Veterinary|The Cone of Shame|Tails Up|The Brave Cat Clinic'), dentist: V(1, 1, 'Dr. {L}, Dentist|The Gentle Drill|Open Wide|Bridge & Crown|This Won’t Hurt Dental'),
  doctor_office: V(1, 1, 'Dr. {L}’s Practice|{T} Medical Practice|The Waiting Room|Green Door Clinic|Old Magazines Surgery'), therapy_office: V(1, 1, 'Dr. {L}, Room 3|The Box of Tissues|And How Was That Practice|The Quiet Couch'), hospital: V(1, 1, 'St. {F}’s Hospital|{T} General|Hillside Hospital|{L} Memorial Hospital'),
  chapel: V(1, 1, 'St. {F}’s|Chapel on the Hill|The Old Chapel|St. {F}-by-the-Bus-Stop|The Lantern Chapel'), cemetery: V(1, 1, '{T} Cemetery|Willow Ground|Hillside Cemetery|The Quiet Acre|Evergreen'), care_home: V(1, 1, 'Autumn Court|The Willows|Sunset Lodge|Rosemary House|{L} House|Evening Primrose'),
  courthouse: V(1, 1, '{T} Courthouse|The Old Court|{L} Hall of Justice'), police_station: V(1, 1, '{T} Police|Mill Lane Station|The Blue Lamp'), fire_station: V(1, 1, '{T} Fire Station|Station No. 1|Engine House Nine'), post_office: V(1, 1, '{T} Post Office|The Old Sorting Office|Stamp & Queue'),
  library: V(1, 1, '{T} Library|The {L} Library|The Reading Room|The Hush'), community_hall: V(1, 1, '{T} Community Hall|{L} Hall|The Folding Tables|The Tea Urn Rooms'), polling_station: V(1, 1, '{T} Community Hall|The School Gym, With Curtains|The Pencil on a String'),
  daycare: V(1, 1, 'Little Acorns|The Busy Bees|Small Steps|Sticky Fingers|The Nap Mat|Tiny Boots'), school: V(2, 1, '{T} School|{L} School|Hillcrest School|St. {F}’s School|Mill Lane School|Oak Street School|Chalk Hill School|Riverside School'),
  university: V(1, 1, '{T} University|{L} College|The Institute, {T}|St. {F}’s College|University of {T} and Surroundings'), airport: V(1, 1, '{T} Airport|{L} International|{T} Regional, Gate 1 of 1'), train: V(4, 0.6, 'The 7:42 to {T}, at some point|The {T} Stopping Train|The Coast Line|The Slow Line|The {L} Express, all stations|The Milk Train|Line 4, Third Carriage|The Night Mail|The Two-Carriage Local|The Scenic Route, by necessity'), train_station: V(1, 1, '{T} Central|{T} Junction|{T} Road Station'), 
  park: V(3, 0.72, 'Duckpond Park|{L} Park|Lantern Park|The Green|Willow Park|Bandstand Park|The Long Meadow|Acorn Gardens|Kite Hill|Bench Park|Statue of Someone Park|Old Orchard Park'), beach: V(2, 0.7, '{T} Beach|Pebble Cove|Driftwood Bay|The Long Sands|Gull Point|Towel Beach|Cold Toes Cove'),
  lake: V(1, 1, 'Lake {L}|Mirror Lake|Heron Water|The Millpond|Lake Placeholder|Stillwater'), forest: V(1, 1, '{L} Woods|The Old Wood|Whispering Pines|Owl Wood|The Same Tree Twice|Fernhollow'), mountain: V(1, 1, 'Mount {L}|The Old Man|Cloudcap|Backdrop Peak|The Molar|Windy Top'),
  campsite: V(2, 0.6, 'Bent Peg Camping|Owl Hollow|Campsite Seven|The Damp Field|Pinecone Camp|Dry Socks Meadow'), river: V(1, 1, 'The {L}|The Slow Water|River Amble|The Reed|The Silver Bend'), harbour: V(1, 1, '{T} Harbour|The Old Quay|Herring Dock'), pier: V(1, 1, '{T} Pier|The Long Pier|Gull Pier'), lighthouse: V(1, 1, '{L} Light|The Old Lamp|Last Light'),
  allotment: V(1, 1, 'Plot 14, {S} Allotments|Rhubarb Row|The Marrow Patch|Beans & Gossip'), ski_slope: V(2, 0.6, 'The Nursery Slope|Blue Run|Broken Pole|Powder & Plaster|{L} Ridge'), hot_spring: V(1, 1, 'The Steam Pools|{L} Springs|Warm Rocks'), city_square: V(1, 1, 'Clock Square|Market Square|{L} Square|Fountain Square|Pigeon Square'), rooftop: V(2, 0.6, 'The Top Floor|Above the Bakery|Skyline|Roof No. 9|The Water Tower'),
  hotel: V(9, 0, 'Hotel Bellevue|The Grand Pause|Hotel Miramar|The Partial Sea View|Hotel Aurora|The Royal, Two Stars|Pension {L}|The Swan|Hotel Continental|The Extra Pillow|Seaview Lodge|The Late Checkout'),
  office: V(8, 1, '{L} & Partners|Northlight Ltd.|Bright & Beige|Paperweight Inc.|Meridian Group|Consolidated Things|{L} Associates|Harbour Insurance|Blue Folder|Meetings & Co.|Omnicam Studios|Spreadsheet House|Lark & {L}'), store_job: V(3, 1, '{L}’s|The Useful Shop|Everything {L}'), job_site: V(6, 1, 'Harbour Flats|The {L} Site|The New Bridge|Lot 40|Phase Two|The Unfinished Tower|Mill Conversion'),
  workshop: V(4, 1, '{L} Workshop|The Bench|Sawdust & Sons|The Old Forge|{L} Makes'), factory: V(3, 1, '{T} Works|{L} Manufacturing|The Biscuit Factory|Umbrella Works|The Button Mill'), farm: V(3, 1, '{L} Farm|Mudgate Farm|Seven Cows|Long Furrow|Windy Acres'), studio: V(4, 1, 'Studio {L}|Northlight Studio|The Paint Shed|Unit 4B|The Big Window'),
  newsroom: V(2, 1, 'The {T} Herald|The Daily {L}|The Morning Lantern|{T} Gazette'), warehouse: V(2, 1, '{L} Storage|Depot 9|Shelf & Forklift|The Big Shed'), call_center: V(2, 1, 'Please Hold Ltd.|{L} Connect|Your Call Matters|Line One'), restaurant_kitchen: V(1, 1, ''),
  'abroad/city': V(9, 0, 'Porto Vela|San Lirio|Kurohama|Villefranc|Marabel|Ostrava Nova|Tel Shemesh|Bergsund|Isola Bianca|Al Zahra|Santa Paloma|Nivlheim|Kampung Biru|Grand Perrault|Old Zagora'), 'abroad/temple': V(6, 0, 'The Temple of a Thousand Steps|The White Cloister|The Moss Shrine|The Sun Gate|The Bell Temple|The Temple of No Photographs|The Red Pagoda'),
  desert: V(2, 0, 'The Red Flats|Bone Valley|The Empty Quarter-ish|Mirage Point'), street: V(6, 0.4, STREETS), festival: V(2, 0.5, 'The {T} Fair|Lantern Festival|Mudstock|The Harvest Fair|Wellies Weekend'),
};
// Many sets are rooms of the same building.
const ALIAS = { ambulance: 'hospital', lift: 'library', 'office/conference': 'office', cafeteria: 'office', 'hospital/room': 'hospital', 'hospital/delivery': 'hospital', 'school/nap_room': 'daycare', bike_path: 'river', boat: 'harbour', countryside: 'farm', neighborhood: 'street' };
const typeOf = loc => VENUES[loc] ? loc : ALIAS[loc] ?? (loc.startsWith('school/') ? 'school' : loc.startsWith('university/') ? 'university' : null);
const FAMILY = 'Amsel|Barlow|Bellamy|Birch|Castellan|Conti|Dahl|Dover|Ekberg|Farrow|Fontaine|Hale|Holm|Kaplan|Lacroix|Larkin|Lindqvist|Marsh|Mercer|Moreno|Novak|Okafor|Olsen|Paloma|Quinn|Rossi|Sato|Thorne|Varga|Wren|Yilmaz|Zeller'.split('|');
const SAINTS = 'Agnes|Bruno|Clara|Dunstan|Elmo|Felix|Hilda|Ivo|Martha|Oswald|Swithin|Ursula|Vitus|Winifred'.split('|');
const WORKPLACE = new Set(['office', 'job_site', 'workshop', 'factory', 'farm', 'studio', 'newsroom', 'warehouse', 'call_center']);
const TRIPS = new Set(['hotel', 'abroad/city', 'abroad/temple', 'desert']);

let townSeed = null; const towns = new Map();
function venuesOf(seed, town, type) {
  if (seed !== townSeed) { towns.clear(); townSeed = seed; }
  const id = town + ':' + type; let list = towns.get(id);
  if (list) return list;
  const r = makeRng(seed, 2390000 + hash(id) % 29000), v = VENUES[type], names = v.names.slice(); list = [];
  for (let i = 0; i < v.count && names.length; i++) {
    const name = names.splice(Math.floor(r() * names.length), 1)[0].replace('{L}', pick(r, FAMILY)).replace('{T}', town).replace('{F}', pick(r, SAINTS)).replace('{S}', pick(r, STREETS.split('|')).split(' ')[0]);
    list.push({ key: id + ':' + i, name, style: r() });
  }
  towns.set(id, list); return list;
}
const closings = once(life => events(life).filter(x => x.e.id === 'favourite_cafe_closes').map(x => x.day));
const trips = once(life => events(life).filter(x => /^(vacation_|study_abroad|cruise|ski_trip|road_trip|gap_year)/.test(x.e.id)).map(x => x.day));

/** { key, name, style, regular } of the venue visited today, or null for places without a sign (home, sky, the car). */
export function placeFor(life, day, location) {
  if (location === 'restaurant_kitchen') location = 'restaurant';
  const type = typeOf(location); if (!type) return null;
  const seed = life.masterSeed, town = townOn(life, day), v = VENUES[type], list = venuesOf(seed, town, type), n = list.length;
  let i = 0, regular = true;
  if (TRIPS.has(type)) { const t = trips(life).findLast(d => d <= day && d > day - 40) ?? Math.floor(day / 21) * 21; i = hash(type + t) % n; regular = false; }
  else if (WORKPLACE.has(type)) { const job = (life.jobs ?? []).findLast(j => j.from <= day && (j.to == null || j.to > day)); i = (job ? job.from + (job.title?.length ?? 0) : 0) % n; }
  else if (type === 'school') i = day < 12 * YEAR ? 0 : 1 % n;
  else {
    const shut = type === 'cafe' ? closings(life).filter(d => d <= day && townOn(life, d) === town).length : 0;    // the favourite closes: the next one is learned
    const r = makeRng(seed, 2420000 + (day * 131 + hash(type)) % 79000); regular = n === 1 || r() < v.loyal;
    i = regular ? shut % n : (shut + 1 + Math.floor(r() * (n - 1))) % n;
  }
  return { key: list[i].key, name: list[i].name, style: list[i].style, regular };
}

// ─── KEEPSAKES ────────────────────────────────────────────────────────────────
export const KEEPSAKES = ['trophy', 'photo', 'souvenir_snow', 'shell', 'postcard', 'medal', 'ticket', 'diploma', 'ring_box', 'baby_shoes', 'guitar', 'painting', 'plant', 'pet_bowl', 'record', 'book', 'vase', 'letter', 'globe', 'jersey', 'ship_bottle',
  'pocket_watch', 'music_box', 'compass', 'fountain_pen', 'tea_pot', 'recipe_book', 'pocket_knife', 'chess_king', 'quilt', 'mantel_clock'];      // the second row: heirlooms (stories.js)
// event: [[id, chance, label…]…]. {p} the person, {t} the town, {a} the age, {trip} where the journey went.
const KEEP = {
  sports_win: [['trophy', 1, 'School trophy, slightly dented', 'First place, in a field of six', 'A cup with somebody else’s name spelled right']], science_fair: [['medal', 0.7, 'Science fair ribbon, volcano division']], school_play: [['photo', 0.6, 'School play: third tree from the left', 'The school play, seen from row nine']],
  chess_tournament: [['trophy', 0.8, 'A plastic king on a marble-look base']], cooking_contest: [['trophy', 0.8, 'Golden ladle, awarded for a stew']], garden_prize: [['trophy', 0.7, 'Best marrow in {t}'], ['vase', 0.4, 'Vase from the garden committee']], spelling_bee: [['medal', 0.8, 'Spelling medal. The engraving has a typo']],
  first_haircut: [['photo', 0.6, 'First haircut, before the tears']], first_steps: [['baby_shoes', 0.8, 'The first shoes, size nothing']], first_day_school: [['photo', 0.8, 'First day of school, bag bigger than child']], lost_tooth: [['photo', 0.3, 'A grin with a gap in it']], learn_swim: [['medal', 0.7, 'Swimming badge, 25 metres, some of it walked']],
  school_trip: [['postcard', 0.5, 'Postcard from the school trip, never sent']], summer_camp: [['photo', 0.7, 'Summer camp, all elbows and mosquito bites']], treehouse: [['photo', 0.6, 'The treehouse, before the roof came off']], prom: [['photo', 0.9, 'Prom, in borrowed shoes', 'Prom night, eyes closed']], first_kiss: [['ticket', 0.4, 'Bus ticket kept for private reasons']],
  graduation_party: [['diploma', 1, 'Diploma, in the good frame', 'Graduated, with witnesses']], night_class: [['diploma', 0.4, 'Night class certificate']], language_learned: [['diploma', 0.5, 'Language certificate, spoken with an accent']], scholarship: [['letter', 0.8, 'The scholarship letter']], patent: [['diploma', 0.9, 'Patent No. 4,118: a better hinge']],
  gap_year: [['globe', 0.7, 'Globe with a year’s worth of pins']], study_abroad: [['globe', 0.7, 'Globe from the term abroad'], ['postcard', 0.5, 'Postcard from {trip}']],
  engagement: [['ring_box', 1, 'The box the ring came in']], marry: [['photo', 1, 'Wedding day with {p}', '{p} and the cake, seconds before'], ['vase', 0.35, 'Wedding present. Nobody admits to the vase']], wedding_anniversary: [['photo', 0.3, '{p}, another year on'], ['vase', 0.12, 'Anniversary vase, year {a}']], move_in_together: [['plant', 0.6, 'The plant bought together']],
  first_child: [['baby_shoes', 1, 'The first shoes of {p}'], ['photo', 0.6, '{p}, four hours old']], subsequent_child: [['baby_shoes', 0.45, 'The first shoes of {p}'], ['photo', 0.6, '{p}, unimpressed by the world']], child_graduates: [['photo', 0.8, '{p} in a square hat']], child_wedding: [['photo', 0.9, 'The wedding of {p}. Everyone cried']],
  child_first_day_school: [['photo', 0.7, '{p} on the first day of school']], grandchild_born: [['photo', 0.7, '{p}, a brand new grandchild'], ['baby_shoes', 0.2, 'Knitted shoes for {p}, outgrown in a week']], family_reunion: [['photo', 0.7, 'Family reunion: one uncle is always blurred', 'Family reunion: spot the feud', 'Family reunion, take eleven', 'Family reunion: the long table']], partner_death: [['letter', 0.8, 'The last letter from {p}']], family_member_death: [['photo', 0.5, '{p}, as remembered'], ['letter', 0.15, 'A letter from {p}, unfolded often']],
  friend_death: [['photo', 0.5, '{p}, laughing at something off camera']], rekindled_friendship: [['letter', 0.6, 'A letter from {p}, after all those years']], gain_friend: [['photo', 0.05, '{p}, the summer it began']], school_reunion: [['photo', 0.6, 'School reunion, name tags on']], old_letter_found: [['letter', 1, 'The letter from behind the drawer']], adopt_pet: [['pet_bowl', 1, 'The bowl of {p}']], pet_death: [['photo', 0.8, '{p}, a very good animal']],
  vacation_beach: [['shell', 0.75, 'Shell from the beach. It says the same as all the others', 'Shell, still sandy', 'The good shell, of forty', 'A stone that looked better wet', 'Shell with somebody still in it, briefly']], vacation_mountains: [['souvenir_snow', 0.7, 'Snow globe with a very small mountain', 'Snow globe from the summit café', 'Snow globe. The snow has settled for good', 'Snow globe with a goat']], ski_trip: [['souvenir_snow', 0.7, 'Snow globe: skier, upright'], ['medal', 0.2, 'Ski school medal, everyone got one']], first_snow: [['photo', 0.5, 'First snow, second mitten missing']],
  vacation_abroad: [['postcard', 0.7, 'Postcard from {trip}', '{trip}: wish you were here, in better handwriting'], ['globe', 0.15, 'Globe, {trip} circled in pencil']], cruise: [['ship_bottle', 0.9, 'The cruise ship, in a bottle, still calmer than the real one']], road_trip: [['postcard', 0.5, 'Postcard from a motel with a pool'], ['photo', 0.4, 'The road trip, hour eleven']],
  concert: [['ticket', 0.35, 'Concert ticket, row 14, behind someone tall', 'Ticket stub from {v}, ears still ringing', '{v}, standing room, both shoes survived', 'A ticket for a support act nobody remembers'], ['record', 0.2, 'The record from that concert', 'A signed record. The signature may be a shopping list', 'Live at {v}, clapping audible']], festival: [['ticket', 0.3, 'Festival wristband and a ticket', 'Festival ticket, laundered twice', 'Ticket and dried mud']], museum_visit: [['postcard', 0.12, 'Museum postcard of the painting', 'Postcard from {v}: the gift shop']], sports_match: [['ticket', 0.15, 'Match ticket. They lost', 'Match ticket. A draw, but a loud one', 'Ticket, {v}, the good end'], ['jersey', 0.15, 'Match-day jersey, one size optimistic', 'Away jersey, worn at home', 'A jersey signed by the substitute goalkeeper']],
  marathon: [['medal', 1, 'Marathon medal: 42 km and a banana', 'Finisher’s medal. The knees remember']], summit_reached: [['photo', 0.9, 'The summit, thumb partly in frame']], big_catch: [['photo', 0.9, 'The fish, held closer to the camera']], volunteer_award: [['medal', 1, 'The thanks of {t}, on a ribbon']], award: [['trophy', 1, 'Award for something at work, heavy', 'Glass award, shaped like ambition']], rescue: [['medal', 1, 'Medal for doing the obvious thing quickly']],
  learn_instrument: [['guitar', 0.9, 'The first guitar, five good strings']], record_release: [['record', 1, 'Own record, pressing of 300']], publish_book: [['book', 1, 'Author’s copy, first edition', 'Their name on a spine']], memoir: [['book', 1, 'The memoir. Everyone is in it']], art_exhibit: [['painting', 1, 'The painting that did not sell, luckily', 'From the exhibition, still with the red dot']],
  first_apartment: [['plant', 0.8, 'First apartment plant, somehow alive']], housewarming: [['plant', 0.7, 'Housewarming plant from the neighbours'], ['vase', 0.4, 'A vase, regifted at least once']], buy_home: [['photo', 0.5, 'The keys, held up to the camera']], retirement_party: [['ship_bottle', 0.4, 'Retirement gift: a ship with nowhere to be'], ['photo', 0.6, 'The last day at work']], inheritance: [['ship_bottle', 0.25, 'Inherited: ship in a bottle, origin disputed'], ['vase', 0.35, 'Inherited vase. It was always ugly']],
  wedding_guest: [['photo', 0.4, 'Somebody else’s wedding']], eclipse: [['photo', 0.4, 'The eclipse, mostly thumb']], northern_lights: [['photo', 0.6, 'The northern lights, a green smear']], viral_moment: [['photo', 0.3, 'The picture everybody saw']], collection_complete: [['trophy', 0.5, 'A homemade cup for a complete collection']], studio_light_falls: [['letter', 0.5, 'A label that says SIRIUS']], time_capsule: [['letter', 0.7, 'A note to the future, opened by it']], volunteer_work: [['letter', 0.04, 'Thank-you card with forty signatures']],
  lifelong_dream: [['photo', 0.9, 'The dream, on an ordinary Tuesday']], surprise_party: [['photo', 0.6, 'The surprised face, rehearsed']], hobby_milestone: [['medal', 0.3, 'Medal from the club']], coworker_farewell: [['photo', 0.3, 'The old team, one box of tissues']],
};
// The same for the experiences of adventures.js.
Object.assign(KEEP, {
  tadpoles: [['photo', 0.5, 'Eleven tadpoles, all called Steve']], sandcastle_prize: [['photo', 0.6, 'The castle, four minutes before the sea']], snowman_contest: [['photo', 0.6, 'The mayor, in snow']], library_card: [['book', 0.5, 'A library book, nineteen years overdue']], first_goal: [['jersey', 0.5, 'The shirt of the first goal, never washed']], swim_badge: [['medal', 0.8, 'Badge: twenty-five metres, mostly swimming']], magic_show: [['ticket', 0.5, 'A ticket for the magic show, drawn by hand']], treasure_map: [['letter', 0.8, 'A treasure map with tea stains, made on purpose']], high_score: [['trophy', 0.7, 'High score, three letters, one plastic cup']], the_recital: [['photo', 0.5, 'The recital. One baby is yawning']], first_flight: [['souvenir_snow', 0.5, 'Snow globe with a small aeroplane'], ['ticket', 0.6, 'The first boarding pass']],
  own_boat: [['ship_bottle', 0.7, 'The boat, in a bottle. This one does not leak']], sail_island: [['shell', 0.6, 'A shell from the island. The goat was looking']], scuba_dive: [['shell', 0.6, 'A shell from eleven metres down']], whale_watching: [['photo', 0.8, 'Grey water, taken one second after the whale']], lighthouse_stay: [['souvenir_snow', 0.6, 'Snow globe with a lighthouse. It blinks, briefly']], strait_swim: [['medal', 1, 'For swimming to the other side']], balloon_ride: [['photo', 0.8, 'The town from above, one shoe in the picture']], solo_flight: [['jersey', 1, 'The shirt with the back cut out: first solo']], skydive: [['photo', 0.9, 'Falling, cheeks first']], big_wall: [['photo', 1, 'The north face, and an apple']], desert_night: [['vase', 0.4, 'A jar of sand with a label: Tuesday']], night_train: [['ticket', 0.5, 'A night train ticket, punched four times']], bike_tour: [['photo', 0.7, 'The bicycle, leaning against the sea']], pilgrimage: [['shell', 0.9, 'The shell from the long walk, and the stone from the boot']],
  found_fossil: [['shell', 0.9, 'A snail, one hundred and sixty million years old']], plant_tree: [['photo', 0.7, 'A tree as high as a knee']], tree_grown: [['photo', 0.8, 'The same tree. There is a person in front, for scale']], giant_pumpkin: [['photo', 0.6, 'The pumpkin, and behind it a wheelbarrow'], ['trophy', 0.3, 'Second prize, to a marrow']], rare_bird: [['photo', 0.8, 'A branch. The bird was here']], comedy_set: [['ticket', 0.6, 'A ticket from the night with the stool']], form_band: [['record', 0.5, 'The demo tape. One song, very loud']], band_gig: [['ticket', 0.7, 'A ticket for thirty people']], band_reunion: [['photo', 0.9, 'The band, again. Everybody is sitting down']], choir_concert: [['photo', 0.12, 'The choir. Second row, behind somebody tall']], opening_night: [['ticket', 0.8, 'Opening night, row one, a rose pressed in it']], film_premiere: [['ticket', 0.9, 'The film with the ear in it']], portrait_sitting: [['painting', 1, 'A portrait. It looks like an uncle']], dance_show: [['medal', 0.7, 'Number eleven, with three sequins left']], circus: [['ticket', 0.2, 'A circus ticket that still smells of sawdust']], opera_night: [['ticket', 0.15, 'Opera programme, damp']], photo_exhibition: [['painting', 0.8, 'Print of the puddle']], author_signing: [['book', 0.8, 'A signed book. Dedicated to somebody called Row Nine']], newspaper_photo: [['letter', 0.8, 'Page seven, framed, name spelled wrong']], tv_quiz: [['trophy', 0.7, 'A glass thing from the television quiz']], quiz_final: [['trophy', 1, 'Quiz champions. On the lid there is a duck']], auction: [['vase', 0.5, 'Bought by scratching an ear']], flea_market: [['vase', 0.18, 'Four coins, flea market, probably an urn']],
  pen_pal: [['letter', 0.9, 'The first letter from very far away. It is about a cat']], pen_pal_visit: [['photo', 1, 'Two people who know each other’s handwriting']], bottle_answered: [['letter', 1, 'A letter that begins: I found your bottle']], family_tree: [['letter', 0.7, 'The family tree, with a goose in it']], ancestral_village: [['photo', 1, 'The village. Everybody has the nose']], family_quilt: [['painting', 0.8, 'A square that did not fit into the quilt']], ship_in_bottle: [['ship_bottle', 1, 'Nine weeks of holding one’s breath']], old_car_rally: [['photo', 0.8, 'The old car, moving']], build_cabin: [['photo', 0.9, 'Three straight walls and a fourth']], night_school_degree: [['diploma', 1, 'The late degree, in the very good frame']], goose_attack: [['photo', 0.3, 'A blurred park, taken while running']], foster_dog: [['photo', 0.6, 'A small dog, no longer under the sofa']], mistaken_identity: [['postcard', 0.5, 'A postcard to somebody else. It asks about the horses']], school_talk: [['letter', 0.5, 'Twenty thank-you letters. Nineteen show dinosaurs']],
});
const VENUE_OF = { concert: 'concert', museum_visit: 'museum', sports_match: 'stadium' };
const shelfOf = once(life => {
  const out = [], seed = life.masterSeed; let fire = 0;
  for (const [day, list] of life.eventLog) {
    const r = makeRng(seed, 2340000 + day), who = id => firstName(life.people.get(id));
    for (const e of list) {
      if (e.id === 'house_fire') { fire++; for (const k of out) if (!k.gone && r() < 0.6) k.gone = day; continue; }
      if (e.id === 'burglary') { const k = out.filter(x => !x.gone && ['trophy', 'vase', 'record', 'guitar'].includes(x.id)); if (k.length && r() < 0.5) pick(r, k).gone = day; continue; }
      if (e.id === 'divorce') { for (const k of out) if (!k.gone && (k.id === 'ring_box' || (k.eventId === 'marry' && k.id === 'photo')) && r() < 0.8) k.gone = day; continue; }
      if (e.id === 'move_care_home') { const dear = { photo: 3, letter: 3, baby_shoes: 2, ring_box: 2, pet_bowl: 1, medal: 1 }, rest = out.filter(k => !k.gone).map(k => [k, (dear[k.id] ?? 0) + r()]).sort((a, b) => b[1] - a[1]).slice(9); for (const [k] of rest) k.gone = day; continue; }
      for (const [id, chance, ...labels] of KEEP[e.id] ?? []) {
        if (r() >= chance) continue;
        const person = who(e.personId), fit = labels.filter(l => person || !l.includes('{p}')), same = out.filter(k => k.id === id && k.eventId === e.id).length;
        if (!fit.length || (same >= labels.length && r() < 0.75)) continue;
        const label = pick(r, fit.filter(l => !out.some(k => k.raw === l)).length ? fit.filter(l => !out.some(k => k.raw === l)) : fit);
        out.push({ id, day, eventId: e.id, raw: label, label: label.replace('{p}', person).replace('{v}', label.includes('{v}') ? placeFor(life, day, VENUE_OF[e.id]).name : '').replace('{t}', townOn(life, day)).replace('{a}', Math.floor(day / YEAR)).replace('{trip}', label.includes('{trip}') ? placeFor(life, day, 'abroad/city').name : ''), gone: 0 });
      }
    }
  }
  return out.reverse();
});
const lastOf = (life, x, day) => { const d = x.history.findLast(h => h.day <= day).day; return { day: d, eventId: (life.eventLog.get(d) || []).find(e => e.thing === x.name || x.made)?.id }; };
/** Things kept from this very life, newest first. Fire, burglars, divorce and the care home take some away. */
export function keepsakesOn(life, day) { return heirloomsOn(life, day).map(x => ({ id: x.kind, ...lastOf(life, x, day), label: x.name })).concat(shelfOf(life).filter(k => k.day <= day && (!k.gone || k.gone > day)).map(({ id, day, eventId, label }) => ({ id, day, eventId, label }))).sort((a, b) => b.day - a.day); }
