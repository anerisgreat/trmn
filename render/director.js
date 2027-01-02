// director.js — stages one schedule entry at a time: set, light, cast, cameras. Knows nothing about UI.
import { THINGS } from './things.js';
import { keepsake } from './gear.js';
import { table as plainTable } from './props.js';
import * as THREE from 'three';
import { bake, bakeSteps, disposeTree, box, ball, cyl, group, at, live, beam, PAL } from './kit.js';
import { childSeat } from './props.js';
import { duvet, footOf, COVERS } from './bedding.js';
import { makeRng, getDay, peopleOn, HOBBIES } from '../life.js';
import { generateLocationProps } from '../locations.js';
import * as World from '../world.js';
import { mealFor } from '../food.js';
import { whoIs } from './town.js';
import { vehiclesOn, homeOn, placeFor, keepsakesOn } from '../belongings.js';
import { makeSky, skyColorAt, lightAt } from './sky.js';
import { makePost } from './post.js';

const YEAR = 365.25;
const load = p => import(p).catch(e => { console.warn('[director] missing module', p, e.message); return {}; });
let SETS = {}, CH = {};
/** Load sets and characters. A missing file costs scenes, not the show. */
export async function loadStage() {
  const [ch, ex, ...sets] = await Promise.all(['./characters.js', './sets/_example.js',
    './sets/home.js', './sets/travel.js', './sets/civic.js', './sets/work.js', './sets/leisure.js', './sets/nature.js',
    './sets/town.js', './sets/outdoors.js', './sets/homeplus.js', './sets/studio.js'].map(load));
  CH = ch; SETS = Object.assign({}, ex.SETS, ...sets.map(m => m.SETS));
  return { sets: Object.keys(SETS), characters: !!ch.makeCharacter };
}
export const setIds = () => Object.keys(SETS).filter(k => !k.startsWith('example/')).sort();

export const hourOf = slot => (6 + slot * 0.25) % 24;
const strHash = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return Math.abs(h); };

export const seasonOf = (seed, day) => World.seasonOf(seed, day);

// ── Casting ────────────────────────────────────────────────────────────────
/** State on a day. The buffer already says "dead" on the last day, so that day borrows the one before. */
export const stateOn = (life, day) => getDay(life.buf, Math.max(0, Math.min(day, life.deathDay - 1)));
export const jobOn = (life, day) => life.jobs?.findLast(j => j.from <= day && (j.to == null || day < j.to));
/** A pure helper of another module must never cost the show a scene. */
const safe = (f, or) => { try { return f() ?? or; } catch (e) { console.warn('[director]', e.message); return or; } };
/** Event id → the last day it happened, up to `day`. */
function hadBy(life, day) { const had = {}; for (const [d, evs] of life.eventLog) { if (d > day) break; for (const e of evs) had[e.id] = d; } return had; }
/** Weather at an hour; a forced kind (debug) brings the rest that belongs to it. */
export function skyOver(seed, day, hour, kind) {
  const w = World.weatherAt(seed, day, hour); if (!kind || kind === w.kind) return w;
  const wet = kind === 'rain' || kind === 'snow', storm = kind === 'storm';
  return { ...w, kind: storm ? 'rain' : kind, storm, rainbow: false, precip: storm ? 1 : wet ? 0.6 : 0, wind: storm ? 0.9 : w.wind, cloud: kind === 'clear' ? 0.1 : 0.85, snowDepth: kind === 'snow' ? Math.max(8, w.snowDepth) : 0, wet: storm || kind === 'rain' ? 1 : 0, temp: kind === 'snow' ? Math.min(-1, w.temp) : Math.max(5, w.temp) };
}
const ageOn = (p, day) => (day - p.birthDay) / YEAR;
export const isAlive = (p, day) => p.birthDay <= day && day < (p.deathDay ?? Infinity);
/** Is this person part of the protagonist's life on this day? */
export function isAround(p, day) {
  if (!isAlive(p, day)) return false;
  if (p.spans) return p.spans.some(([a, b]) => a <= day && (b == null || b > day));
  if (p.metOnDay != null && day < p.metOnDay) return false;
  if (p.marriedOnDay != null && p.metOnDay == null && day < p.marriedOnDay) return false;
  if (p.leftOnDay != null && day >= p.leftOnDay) return false;
  if (p.lostOnDay != null && day >= p.lostOnDay) return false;
  return true;
}
const starts = (p, ...k) => k.some(x => p.id.startsWith(x));

function resolveToken(token, life, day, rng, used, home = false) {
  const now = peopleOn(life, day), free = list => list.filter(p => p && !used.has(p.id));
  const meant = new Set((life.eventLog.get(day) || []).map(e => e.personId)), first = list => [...list.filter(p => meant.has(p.id)), ...list.filter(p => !meant.has(p.id))];      // whom today is about
  const take = (list, n = 1) => { const it = free(list).filter(p => meant.has(p.id)); if (it.length) return [...it, ...free(list).filter(p => !meant.has(p.id))].slice(0, n); const out = []; list = free(list); while (out.length < n && list.length) out.push(list.splice((rng() * list.length) | 0, 1)[0]); return out; };
  // children on screen are the ones who still live at home, youngest first
  const kids = free(now.children).sort((a, b) => b.birthDay - a.birthDay), young = kids.filter(p => p.leftHomeOnDay ? day < p.leftHomeOnDay : ageOn(p, day) < 19);
  const near = (list, n) => { const me = day / YEAR, close = free(list).filter(p => Math.abs(ageOn(p, day) - me) < 6); return take(close.length >= n ? close : list, n); };
  if (token.startsWith('id:')) { const p = life.people.get(token.slice(3)); return p && p.birthDay <= day && p.deathDay > day ? free([p]) : []; }
  switch (token) {
    case 'spouse': case 'partner': return free([now.spouse || now.partner]);
    case 'child': return first(kids.some(p => meant.has(p.id)) || !young.length ? kids : young).slice(0, 1);
    case 'children': return first(kids.some(p => meant.has(p.id)) || !young.length ? kids : young).slice(0, 3);
    // Parents who live apart take turns: the other one has every second weekend.
    case 'parents': case 'parent': {
      const gone = now.parents.filter(p => p.livesApartSince < day), away = Math.floor(day / 7) % 2 && day % 7 > 4;
      const list = gone.length && home && day < 19 * YEAR ? now.parents.filter(p => gone.includes(p) === !!away || now.parents.length < 2) : now.parents;
      return token === 'parents' ? free(list) : take(list);
    }
    case 'mother': case 'father': return free(now.parents.filter(p => p.id === token));
    case 'great_grandchild': return take(now.greats);
    case 'sibling': return take(now.siblings);
    case 'grandparent': return take(now.grandparents);
    case 'grandchild': return take(now.grandchildren);
    case 'friend': return near(now.friends, 1);
    case 'friends': return near(now.friends, 3);
    case 'coworker': return take(now.coworkers.filter(p => ageOn(p, day) < 67));      // a colleague who has retired leaves the chair to somebody from the town
    case 'pet': return free([now.pet]);
  }
  return [];
}
// Who stands in when the life has nobody for that part.
const STAND_IN = { friend: 'adult', friends: 'adult', coworker: 'office_worker' };
// People a public place always has. [archetype, …] in order of the marks they fill.
const REGULARS = {
  'school/classroom': ['teacher', 'student', 'student', 'student', 'student'], 'school/cafeteria': ['student', 'student', 'student', 'chef'],
  'school/playground': ['child', 'child', 'child', 'teacher'], 'school/nap_room': ['child', 'child', 'teacher'], 'school/gym': ['student', 'coach', 'student', 'student'],
  'university/hall': ['teacher', 'student', 'student', 'student', 'student'], 'university/library': ['student', 'librarian', 'student'], 'university/lab': ['scientist', 'student', 'student'],
  'university/cafeteria': ['student', 'student', 'student', 'chef'], hospital: ['nurse', 'doctor', 'elder'], 'hospital/room': ['nurse', 'doctor'], doctor_office: ['doctor', 'nurse'],
  office: ['office_worker', 'office_worker', 'executive'], 'office/conference': ['executive', 'office_worker', 'office_worker', 'office_worker'], cafeteria: ['office_worker', 'office_worker', 'chef'],
  job_site: ['builder', 'builder', 'builder'], store: ['adult', 'elder'], restaurant_kitchen: ['chef', 'chef', 'waiter'], factory: ['mechanic', 'mechanic', 'mechanic'],
  bar: ['punk', 'adult', 'hippie'], cafe: ['adult', 'student', 'elder'], restaurant: ['adult', 'adult', 'elder'], cinema: ['adult', 'teen', 'adult', 'elder'],
  gym: ['coach', 'athlete', 'jogger'], museum: ['security', 'tourist', 'elder'], concert: ['musician', 'punk', 'teen', 'goth'], supermarket: ['adult', 'elder'],
  street: ['adult', 'office_worker', 'elder'], transit: ['adult', 'office_worker', 'student', 'elder'], park: ['jogger', 'elder', 'child'], beach: ['beachgoer', 'lifeguard', 'beachgoer', 'child'],
  neighborhood: ['elder', 'jogger'], airport: ['flight_attendant', 'tourist', 'pilot'], train_station: ['tourist', 'office_worker', 'adult'], cemetery: ['priest', 'mourner', 'mourner', 'mourner'],
  'show/control_room': ['director_man', 'camera_operator', 'camera_operator'], stadium: ['athlete', 'adult', 'teen', 'coach'], festival: ['hippie', 'musician', 'punk', 'teen'], zoo: ['tourist', 'child', 'farmer'],
  bakery: ['adult', 'elder'], barber: ['elder', 'adult'], laundromat: ['student', 'adult'], market: ['adult', 'elder', 'tourist'], library: ['student', 'elder', 'child'], post_office: ['elder', 'adult'],
  vet: ['adult', 'elder'], dentist: ['adult', 'child'], daycare: ['toddler', 'child', 'toddler', 'child'], bowling: ['teen', 'adult', 'adult'], ice_rink: ['skier', 'child', 'teen', 'adult'], karaoke: ['adult', 'student', 'punk'],
  dance_studio: ['dancer', 'dancer', 'teen'], pottery_studio: ['adult', 'hippie'], climbing_gym: ['climber', 'climber', 'teen'], theatre: ['dancer', 'singer', 'adult', 'elder', 'adult'], nightclub: ['punk', 'student', 'goth', 'adult'],
  city_square: ['tourist', 'office_worker', 'street_performer', 'elder', 'delivery_rider'], fire_station: ['firefighter', 'firefighter'], warehouse: ['builder', 'driver', 'builder'], call_center: ['office_worker', 'office_worker', 'office_worker', 'office_worker'],
  ambulance: ['paramedic', 'paramedic'], mechanic: ['adult'], aquarium: ['tourist', 'child', 'elder'], observatory: ['adult', 'child'], polling_station: ['adult', 'elder'], police_station: ['police', 'police'],
};
// Jobs done from the staff side of a set: [star's mark, then who comes first], as indices into
// marks.others; -1 is the set's main mark (the customer's, pupil's or patient's place).
/** Who always stands behind the counter: location → { index in marks.others: archetype }. Visitors never get these marks. */
const STATIONS = {
  bar: { 1: 'barista' }, cafe: { 1: 'barista' }, restaurant: { 1: 'waiter' }, supermarket: { 1: 'shopkeeper' }, store: { 0: 'shopkeeper' }, bank: { 0: 'office_worker' }, salon: { 0: 'barber' },
  bakery: { 0: 'baker', 1: 'baker' }, barber: { 0: 'barber' }, market: { 0: 'market_seller', 2: 'market_seller', 3: 'market_seller' }, library: { 0: 'librarian' }, post_office: { 0: 'postman', 1: 'postman' }, vet: { 0: 'vet' },
  dentist: { 0: 'dentist', 1: 'nurse' }, daycare: { 0: 'teacher' }, bowling: { 1: 'shopkeeper' }, dance_studio: { 0: 'dancer' }, pottery_studio: { 0: 'potter' }, music_room: { 0: 'teacher' }, nightclub: { 1: 'barista', 2: 'dj' },
  mechanic: { 0: 'mechanic', 1: 'mechanic' }, observatory: { 0: 'astronomer' }, polling_station: { 0: 'office_worker', 1: 'office_worker' },
};
const STAFF = {
  work_checkout: [1, -1], work_barista: [1, -1], work_bank_counter: [0, -1, 1], work_cut_hair: [0, -1, 1],
  work_teach_class: [0, -1], work_give_lecture: [0, -1], work_clinic: [0, -1], work_ward_round: [2, -1, 3],
  work_nurse_station: [0, 1, 4, -1], work_court_case: [2, 1, -1],
  work_bar_shift: [1, -1], work_bar_glasses: [1, -1], work_wait_tables: [1, -1], work_customer_service: [0, -1], work_pharmacy: [0, -1], work_sweep_salon: [0], work_bakery_oven: [0, 1], work_bakery_counter: [0, -1, 1],
  work_barber_chair: [0, -1], work_barber_sweep: [0], work_market_stall: [0, -1, 2], work_market_crates: [0, 2], work_library_counter: [0, -1], work_library_return: [0, -1], work_post_counter: [0, -1, 1], work_post_sorting: [1, 0],
  work_vet_table: [0, 2, -1], work_vet_waiting: [0, 1], work_dentist_chair: [0, -1, 1], work_dentist_xray: [1, 0], work_daycare_jackets: [0, -1, 1], work_daycare_nap: [0, 6, 1], work_mechanic_lift: [0, 1], work_mechanic_quote: [0, -1],
  work_dance_teach: [0, -1, 1, 2], work_dj_booth: [2, -1, 0], work_dj_soundcheck: [2, 1],
};
const SKIP_EXTRAS = new Set(['show/edge']);

// ── Poses on marks ─────────────────────────────────────────────────────────
const need = pose => pose.startsWith('sit') || pose === 'knit' || pose === 'piano' ? 'sit' : pose === 'sleep' || pose === 'lie' ? 'lie' : ['guitar', 'phone', 'talk', 'cry', 'think', 'hug', 'sick', 'crawl', 'wave', 'drink', 'write', 'sing'].includes(pose) ? null : 'stand';
const kind = m => m?.pose === 'sit' || m?.pose === 'lie' ? m.pose : 'stand';
/** Reconcile what the script wants with the furniture that is really there. */
function poseOn(mark, pose) {
  const k = kind(mark), n = need(pose);
  if (mark.y < -0.5) return ['wave', 'cheer'].includes(pose) ? pose : 'swim';   // in the water
  if (k === 'lie') return pose === 'sleep' ? 'sleep' : 'lie';
  if (k === 'sit') return n === 'sit' ? pose : { drink: 'sit_drink', write: 'sit_write', guitar: 'sit_guitar' }[pose] || 'sit';
  if (n === 'lie') return pose;
  if (n === 'sit') return { sit_read: 'think', sit_eat: 'idle', sit_work: 'phone', sit_drive: 'idle', sit_drink: 'drink', sit_write: 'write', sit_guitar: 'guitar' }[pose] || 'idle';
  return pose;
}
function companionPose(mark, mainPose, i, rng, tone, asleep) {
  const k = kind(mark);
  if (mark.y < -0.5) return rng() < 0.3 ? 'wave' : 'swim';
  if (k === 'lie') return mainPose === 'sleep' || asleep ? 'sleep' : 'lie';
  if (k === 'sit') return ['sit_eat', 'sit_work', 'sit_read', 'sit_drink', 'sit_play', 'sit_write'].includes(mainPose) ? mainPose : 'sit';
  if (['cheer', 'dance', 'exercise', 'cook', 'clean', 'paint', 'hammer', 'yoga', 'skate', 'ski', 'cycle', 'garden', 'sing', 'juggle', 'fish', 'photograph', 'drink'].includes(mainPose) && rng() < 0.75) return mainPose;
  if (tone < 0) return rng() < 0.3 ? 'cry' : 'idle';
  return i === 0 ? 'talk' : ['idle', 'talk', 'idle', 'phone'][(rng() * 4) | 0];
}

const stepladder = () => group([-0.24, 0.24].map(x => [beam([x * 1.15, 0, 0], [x, 2.7, 0.1], 0.05, PAL.steel), beam([x * 1.2, 0, 1.05], [x, 2.7, 0.16], 0.04, PAL.steel)]), [0, 1, 2, 3, 4, 5, 6].map(i => box(0.5, 0.035, 0.1, i === 6 ? PAL.coral : PAL.fog, 0, 0.36 + i * 0.38, 0.03 + i * 0.012)), beam([-0.25, 1.3, 0.05], [-0.25, 1.3, 0.62], 0.015, PAL.char), beam([0.25, 1.3, 0.05], [0.25, 1.3, 0.62], 0.015, PAL.char));
const cushions = () => group([[0, PAL.coral], [1, PAL.butter], [2, PAL.teal]].map(([i, c]) => box(0.85 - i * 0.06, 0.24, 0.5, c, (i % 2 - 0.5) * 0.06, i * 0.25, 0.28)));
/** Two trestles, and on them the shelf of the title: two sides, two boards, and the third at an angle. */
const brokenShelf = () => group([-0.5, 0.5].map(x => [box(0.06, 0.6, 0.4, PAL.walnut, x, 0, 0.1), box(0.1, 0.05, 0.5, PAL.walnut, x, 0.6, 0.1)]), box(1.3, 0.045, 0.42, PAL.oak, 0, 0.65, 0.1), box(0.9, 0.04, 0.24, PAL.sand, 0, 0.7, 0.12), [-0.45, 0.45].map(x => box(0.04, 0.5, 0.24, PAL.honey, x, 0.7, 0.12)), box(0.88, 0.03, 0.24, PAL.sand, 0, 0.93, 0.12), beam([-0.43, 1.12, 0.12], [0.43, 1.22, 0.12], 0.035, PAL.sand), box(0.16, 0.08, 0.1, PAL.coral, 0.56, 0.7, -0.02));

/** A table on the road with a cloth, plates, cakes and a string of flags. */
const longTable = () => group(box(3.4, 0.05, 0.75, PAL.white, 0, 0.7, 0), box(3.42, 0.28, 0.77, PAL.white, 0, 0.45, 0), [-1.5, 1.5].map(x => box(0.07, 0.5, 0.6, PAL.oak, x, 0, 0)), [-1.3, -0.65, 0, 0.65, 1.3].map((x, i) => [cyl(0.13, 0.13, 0.02, PAL.mint, x, 0.75, 0.2, 10), i % 2 ? cyl(0.17, 0.17, 0.12, PAL.coral, x, 0.76, -0.12, 10) : cyl(0.06, 0.05, 0.22, PAL.butter, x, 0.76, -0.12, 8)]), [-1, 1].map(x => box(0.05, 2.5, 0.05, PAL.oak, x * 1.75, 0, -0.3)), beam([-1.75, 2.45, -0.3], [1.75, 2.45, -0.3], 0.015, PAL.char), Array.from({ length: 11 }, (_, i) => box(0.18, 0.2, 0.015, [PAL.coral, PAL.butter, PAL.teal][i % 3], -1.6 + i * 0.32, 2.23, -0.3)));
const danceFloor = rng => group(ball(0.34, 0xe6eef2, 0, 3.15, -0.4, 1, { glow: 0.5 }), box(0.02, 0.6, 0.02, PAL.char, 0, 3.45, -0.4), Array.from({ length: 26 }, () => box(0.24, 0.006, 0.24, [0xffd28a, 0xff9fb0, 0x9fe0ff, 0xc9b0ff][(rng() * 4) | 0], (rng() - 0.5) * 6.5, 0.012, (rng() - 0.5) * 4.5, { glow: 0.8 })), [-3.4, 3.4].map((x, k) => [0, 1, 2].map(i => ball(0.17, [PAL.coral, PAL.butter, PAL.teal][(i + k) % 3], x + (i - 1) * 0.22, 1.7 + (i % 2) * 0.3, -1.6, 1))));

function dummy() {                       // only until characters.js can be loaded
  const g = group(box(0.4, 0.62, 0.24, 0x4d6d92, 0, 0.78), box(0.36, 0.78, 0.2, 0x33302f), ball(0.2, 0xd9a27a, 0, 1.6), cyl(0.21, 0.2, 0.1, 0x5b4232, 0, 1.7)), root = group(g);
  return { group: root, height: 1.8, setPose(p) { g.position.y = p.startsWith('sit') ? -0.35 : 0; const lie = p === 'lie' || p === 'sleep'; g.rotation.x = lie ? -Math.PI / 2 : 0; g.position.z = lie ? 0.9 : 0; }, update() {}, setExpression() {}, say() {}, dispose() {} };
}
function build(make, label) { try { const c = make(); if (c?.group) return c; } catch (e) { console.warn('[director] character failed:', label, e.message); } return dummy(); }

/** A character that also remembers whose voice it has. */
const actor = spec => Object.assign(CH.makeCharacter(spec), { who: { age: spec.age ?? 30, male: !!spec.sex, seed: (spec.seed ?? 1) >>> 0 } });

/** Metres per second in the poses that go somewhere. A set with `walks` moves its world past the star instead. */
const WALKING = { walk: 1.1, run: 2.6, cycle: 4 };
/** The picture shape that belongs to a camera: its own `lens`, or what the name says. */
const LENSES = [['peephole', /PEEP|SPY|DOORBELL/], ['keyhole', /KEYHOLE/], ['binocular', /NEIGHBOUR|BINOCULAR|BIRD ?WATCH/], ['mirror', /MIRROR/], ['button', /BUTTON|TEDDY|BROOCH|TIE PIN/], ['dash', /DASH/], ['cctv', /CCTV|SECURITY|TICKET|CASH|COUNTER|GATE/], ['round', /CLOCK|LAMP|PORTHOLE|DRUM|PLATE/]];
const lensOf = c => c.lens || LENSES.find(l => l[1].test(c.name))?.[0] || null;
const CLOSE_NAMES = ['BUTTON CAM', 'MIRROR CAM', 'RADIO CAM', 'WALLPAPER CAM', 'NEIGHBOUR CAM', 'CLOCK CAM'];
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class Director {
  constructor(canvas, { still = false } = {}) {
    this.canvas = canvas; this.still = still; this.low = false; this.frozen = false;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.sky = makeSky(this.scene); this.post = makePost(r);
    this.camera = new THREE.PerspectiveCamera(26, 2.39, 0.1, 260);
    // Always three point lights: a changing number of lights would recompile every material.
    this.lamps = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xffffff, 0, 7, 1.6); this.scene.add(l); return l; });
    this.ray = new THREE.Raycaster();
    this.stageNow = null; this.work = null; this.half = null; this.dropped = 0; this.fade = 0; this.fadeTo = 0; this.t = 0; this.camI = 0; this.camT = 0;
    this.scale = 1; this.slow = 0; this.onCamera = () => {}; this.onStage = () => {}; this.onTurn = () => {};
    this.post.setQuality({ low: false, still });
    this.resize();
  }
  setQuality(low) {
    this.low = low; this.scale = 1; this.renderer.shadowMap.enabled = !low;
    this.scene.traverse(o => { if (o.isMesh && o.material?.isMeshLambertMaterial) o.material.needsUpdate = true; });
    this.post.setQuality({ low, still: this.still }); this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth || 2, h = this.canvas.clientHeight || 2;
    this.renderer.setPixelRatio((this.low ? 1 : Math.min(window.devicePixelRatio || 1, 2)) * this.scale);
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.post.resize(); this.dirty = true;
  }
  /** Ask for a scene. The one on air stays while the next is built in small slices, then they change in the dark. */
  show(desc, { instant = false } = {}) {
    const late = this.work && ++this.dropped > 2;          // scenes that change faster than they can be built
    this._abandon(); if (!this.lost) this.fadeTo = 1;
    const gen = this._build(desc);
    if (instant || late || !this.stageNow) { this.dropped = 0; try { let x; do x = gen.next(); while (!x.done); this._commit(x.value); } catch (e) { this._failed(desc, e); } return; }
    this.work = { gen, desc, ready: null };
  }
  _failed(desc, e) { console.error('[director] staging failed', desc.entry?.location, e); this._abandon(); this.lost = false; this.fade = 0; this.fadeTo = 1; this.wake = 1.4; }
  /** Nothing but static until the next stage is up: the viewer changes the channel. */
  lose() { this.lost = true; this.fadeTo = 0; }
  _abandon() { this.work = null; if (this.half) { this._strike(this.half); this.half = null; } }
  /** Build for a few milliseconds; when everything stands, let the shaders compile, then fade. */
  _slice() {
    const w = this.work; if (!w || w.ready || w.warming) return;
    const t = performance.now();
    try {
      do { const x = w.gen.next(); if (x.done) { w.warming = true; const go = () => { if (this.work === w) { w.ready = x.value; this.fadeTo = 0; } }; this.post.warm(x.value.root, this.camera, this.scene).then(go, go); setTimeout(go, 1500); return; } } while (performance.now() - t < 5);
    } catch (e) { this._failed(w.desc, e); }
  }
  /** The new stage goes on air: into the scene, with its light, its lamps and its first camera. */
  _commit(st) {
    const old = this.stageNow; this.half = null; this.work = null; this.stageNow = st; if (old) this._strike(old);
    this.scene.add(st.root);
    this.sky.set(st.sky); this.post.uniforms.uNight.value = 1 - st.light.day; this.post.stock(/^show\//.test(st.loc || '') ? 30 : st.age ?? 30, st.grey || 0);
    this.lamps.forEach((l, i) => {
      const s = st.set.lights?.[i]; if (!s) { l.intensity = 0; return; }
      l.color.set(s.color ?? 0xffc98a); l.distance = s.distance ?? 7; l.position.set(s.x, s.y, s.z);
      l.intensity = (s.intensity ?? 6) * (s.always ? 1 : 0.22 + 0.78 * (1 - st.light.day));
    });
    this.camI = 0; this.camT = 0; this.camLen = 7 + st.rng() * 3; this.camRng = st.rng;
    this.lost = false; this.fade = 0; this.fadeTo = 1; this.wake = 1.4; this.dropped = 0; this.blip = 0;
    this._applyCamera(0, true); this.onStage(this.info());
  }
  _strike(s) {
    this.scene.remove(s.root);
    for (const a of s.actors) { try { a.c.dispose(); } catch (e) { console.warn(e); } }
    disposeTree(s.set.group);
  }
  /** One step per yield, so that a frame never waits for a whole scene. → the stage, not yet on air */
  *_build({ life, day, slot, entry, weather: forcedW, hour: forcedH, state: forcedS, tone = 0 }) {
    const seed = life.masterSeed, clock = forcedH ?? hourOf(slot), wx = skyOver(seed, day, clock, forcedW), weather = wx.kind, hour = forcedH ?? World.solarHour(seed, day, clock), season = seasonOf(seed, day);
    const age = Math.floor(day / YEAR), state = { ...stateOn(life, day), age, currentDay: day, occupation: jobOn(life, day)?.title, ...forcedS };
    const loc = SETS[entry.location] ? entry.location : SETS[entry.location.split('/')[0]] ? entry.location.split('/')[0] : 'example/lounge';
    const night = hour < 6 || hour >= 19, dusk = !night && (hour < 8 || hour >= 17);
    const home = safe(() => homeOn(life, day), null), props = generateLocationProps(entry.location, seed, state, life.eventLog, home), place = entry.location.startsWith('home') ? null : safe(() => placeFor(life, day, entry.location), null);
    const cars = safe(() => vehiclesOn(life, day), []), key = entry.location.startsWith('home') ? home?.key : place?.key, hobby = (id, skill) => id ? { id, name: HOBBIES[id], skill: skill ?? 30 } : null;
    const ctx = { id: entry.location, sceneId: entry.sceneId, seed, rng: makeRng(seed, 410000 + strHash(entry.location + (key ?? '')) % 90000), hour, clock, night, dusk, season, weather,
      weekday: day % 7, skyColor: skyColorAt(hour, weather), wall: props.wallColor, floor: props.floorColor, accent: props.accent, state,
      temp: wx.temp, wind: wx.wind, storm: wx.storm, snowDepth: wx.snowDepth, wet: wx.wet, phase: World.phaseOf(seed, day), climate: World.climateOf(seed),
      meal: safe(() => mealFor(life, day, slot, entry), null), vehicles: cars, vehicle: cars[0] || null, homeInfo: home, place, keepsakes: safe(() => keepsakesOn(life, day), []),
      hobby: hobby(state.hobby, state.hobbySkill), hobby2: hobby(state.hobby2), walking: WALKING[entry.pose] ? { speed: WALKING[entry.pose], pose: entry.pose } : null };
    yield;
    let set;
    try { set = SETS[loc](ctx); } catch (e) { console.warn('[director] set failed:', loc, e); set = SETS['example/lounge'](ctx); }
    yield; const root = group(set.group); yield* bakeSteps(set.group); yield; root.updateMatrixWorld(true); yield;
    let ride = null; set.group.traverse(o => { if (o.userData.ride) ride = o; });
    const sky = { hour, weather, indoor: !!set.indoor, wx, phase: ctx.phase, season, show: /northern_lights|aurora/.test(entry.sceneId) ? 'aurora' : /meteor/.test(entry.sceneId) ? 'meteors' : /eclipse/.test(entry.sceneId) ? 'eclipse' : null }, light = lightAt(hour, weather);
    const rng = makeRng(seed, 700000 + day * 3 + (entry.slot ?? slot) * 7), extraRng = makeRng(seed, 900000 + day * 5 + (entry.slot ?? slot));
    const st = this.half = { root, sky, rng, set, ride, actors: [], cams: [], ctx, entry, day, slot, loc, light, t: 0, age: ctx.state?.age ?? 30, grey: 0 };
    // After a death the colour goes out of the days, and comes back.
    for (let d = Math.max(0, day - 12); d <= day; d++) for (const e of life.eventLog?.get(d) || []) st.grey = Math.max(st.grey, /^(child_death|partner_death)$/.test(e.id) ? 0.8 - (day - d) * 0.06 : /^(family_member_death|pregnancy_loss|funeral|last_goodbye|friend_death)$/.test(e.id) ? 0.6 - (day - d) * 0.12 : 0);
    yield; yield* this._cast(st, life, day, entry, rng, extraRng, tone);
    yield; this._thing(st, st.entry?.sceneId, rng); this._covers(st, ctx, life.masterSeed); this._tables(st); this._motion(st, rng); this._angle(st);
    for (const a of st.actors) { a.c.update(0.4, 0.016); a.c.group.updateMatrixWorld(true); }
    set.animate?.(0.1, 0.016);
    yield* this._cameras(st, rng);
    return st;
  }
  *_cast(st, life, day, entry, rng, extraRng, tone) {
    const { set, ctx } = st, marks = set.marks, script = entry.as || entry.sceneId || '', staff = STAFF[script], asked = staff && /^sit/.test(entry.pose) ? 'talk' : entry.pose || 'idle',
      wanted = marks.does && /^work_/.test(script) && !/^sit/.test(asked) && !marks.does.includes(asked) ? marks.does[0] : asked, want = need(wanted);
    let others = [...(marks.others || [])], main = marks.main;
    // Raised marks at a concert are the stage: only musicians (or a star who plays) stand there.
    const stage = ['concert', 'festival'].includes(entry.location) ? others.filter(m => kind(m) === 'stand' && m.y > 0.6) : [];
    others = others.filter(m => !stage.includes(m)); if (set.walks) others = others.filter(m => kind(m) === 'stand');
    if (stage.length && wanted === 'guitar') main = stage.shift();
    if (staff) {
      const all = i => i < 0 ? marks.main : marks.others[i], first = staff.map(all).filter(Boolean);
      main = first[0]; others = [...first.slice(1), ...[...marks.others, marks.main].filter(m => !first.includes(m))];
    } else if (wanted === 'swim' && others.some(m => m.y < -0.5)) {
      const j = others.findIndex(m => m.y < -0.5); [main, others[j]] = [others[j], main];
    } else if (want && kind(main) !== want && !(want === 'stand' && kind(main) === 'stand')) {
      const j = others.findIndex(m => kind(m) === want);           // furniture that suits the script
      if (j >= 0 && want !== 'stand') [main, others[j]] = [others[j], main];
      else if (j >= 0 && kind(main) === 'lie') [main, others[j]] = [others[j], main];
    }
    // The posts of the staff are kept free of visitors, unless the script gives one to somebody.
    const quiet = /^final_|_alone$|insomnia/.test(entry.sceneId || ''), given = (staff || []).map(i => marks.others?.[i]);
    const posts = quiet ? [] : Object.entries(STATIONS[entry.location] || {}).map(([i, role]) => ({ mark: marks.others?.[i], role })).filter(p => p.mark && p.mark !== main && !given.includes(p.mark));
    others = others.filter(m => !posts.some(p => p.mark === m));
    // Nobody takes to bed while the other one is up and about.
    if (!staff && !['sleep', 'lie', 'sick'].includes(wanted) && kind(main) !== 'lie') others = [...others.filter(m => kind(m) !== 'lie'), ...others.filter(m => kind(m) === 'lie')];
    // Visitors stand beside the bed; it belongs to the patient (a new mother, a dying partner), or stays empty.
    const meet = entry.sceneId === 'grandchild_born', vigil = entry.sceneId === 'partner_bedside';
    if (kind(main) === 'lie' && (meet || vigil || entry.location === 'hospital/room' && !ctx.state.sick && ctx.state.age >= 3 && ['hug', 'cry', 'talk'].includes(wanted))) {
      const bed = main; main = vigil ? { x: -0.45, y: 0, z: -0.95, ry: -0.25 } : { x: 0.35, y: 0, z: 0.75, ry: 0.15 };
      others = others.filter(m => Math.hypot(m.x - main.x, m.z - main.z) > 0.8); if (meet || vigil) others.unshift(bed);
    }
    // In a car: nobody under 17 drives. The star rides along when a scene says "sit" and brings somebody who can drive.
    const inCar = marks.driver || st.loc === 'car', wheel = main, starAge = ctx.state.age ?? 30, driverToken = /^(extra:driver|parents?|grandparent|spouse|partner|friend)$/;
    const rides = inCar && (starAge < 17 || entry.pose === 'sit' && (entry.cast || []).some(t => driverToken.test(t)));
    const taxi = (entry.cast || []).includes('extra:driver');
    if (rides) { const k = starAge < 13 || taxi ? 1 : 0; main = others[k] || others[0]; others = others.filter(m => m !== main); }
    const buckle = (mark, age) => { if (!inCar || age >= 10) return; const s = at(live(bake(childSeat({ age, color: [PAL.teal, PAL.coral, PAL.mustard][Math.floor(rng() * 3)] }))), mark.x, 0, mark.z, mark.ry || 0); (st.ride || st.set.group).add(s); };
    const add = (c, mark, pose, info) => {
      const lift = kind(mark) === 'stand' || mark.y != null ? mark.y || 0 : 0;
      c.group.position.set(mark.x, lift, mark.z); c.group.rotation.y = mark.ry || 0;
      const p = info.pet ? (pose || 'idle') : pose; c.setPose(p, { gear: !marks.has?.includes(p) }); st.root.add(c.group);
      const a = { c, mark, pose: p, ...info, x: mark.x, z: mark.z, ry: mark.ry || 0, y: lift }; st.actors.push(a); return a;
    };
    const wear = { masterSeed: life.masterSeed, scene: script, location: entry.location, season: ctx.season, weather: ctx.weather, people: life.people, state: ctx.state, temp: ctx.temp, wind: ctx.wind, precip: ctx.weather === 'rain' || ctx.weather === 'snow' ? 1 : 0, snowDepth: ctx.snowDepth, hobby: ctx.hobby?.id, climate: ctx.climate.id, night: ctx.night, hi: safe(() => World.dayWeather(ctx.seed, day).hi, ctx.temp), had: hadBy(life, day) };
    const tokens = [...(entry.cast || [])];
    // Behind the scenes the star is not in shot: the first extra takes the lead.
    // At home there is seldom a bed at hand: who dies there lies on the sofa or the floor, eyes closed.
    const fallen = /^final_(collapse|death_home)$/.test(entry.sceneId || '') && kind(main) !== 'lie'; if (fallen) main = this._rest(main, others, entry.sceneId === 'final_death_home');
    // Nobody digs or builds a castle from the sofa.
    if (THINGS[entry.sceneId] && !entry.absent && kind(main) === 'sit' && /^(crawl|garden|hammer|carry|wave)$/.test(wanted)) { const m = this._rest(main, others, false); main = { x: m.x, z: m.z, ry: 0.1 }; }
    const me = entry.absent ? build(() => actor(CH.specForExtra((tokens.shift() || 'extra:director_man').replace('extra:', ''), extraRng, wear)), 'lead')
      : build(() => actor(CH.specForProtagonist({ ...wear, traits: life.traits, day })), 'protagonist');
    // Nobody climbs or hammers thin air: what the scene needs stands in front of the star.
    const bring = (thing, d) => st.root.add(at(bake(thing), main.x + Math.sin(main.ry || 0) * d, main.y > 0 ? main.y : 0, main.z + Math.cos(main.ry || 0) * d, main.ry || 0));
    if (wanted === 'climb' && !/climbing|mountain|cliff/.test(entry.location)) bring(starAge < 6 ? cushions() : stepladder(), 0.45);
    if (entry.sceneId === 'street_party_tables') bring(longTable(), 1.05);
    if (/^school_dance/.test(entry.sceneId)) st.root.add(at(bake(danceFloor(rng)), 0, 0, 0));
    if (entry.sceneId === 'fix_something') bring(brokenShelf(), 0.62);
    const a0 = add(me, main, inCar && !rides && wanted === 'sit' ? 'sit_drive' : fallen ? 'sleep' : poseOn(main, rides && wanted === 'sit_drive' ? 'sit' : wanted), { main: true, star: !entry.absent, name: entry.absent ? 'crew' : life.name.first });
    if (rides) buckle(main, starAge);
    // Moods wander through the day: a good hour and a flat one, slower in the morning.
    const s = { ...ctx.state, happiness: (ctx.state.happiness ?? 55) + 18 * Math.sin(day * 2.4 + (entry.slot ?? slot) * 0.13) + 9 * Math.sin(day + (entry.slot ?? slot) * 0.41) - ((entry.slot ?? slot) < 6 ? 8 : 0) - (/^(work_|commute)/.test(entry.sceneId || '') ? 5 : 0) };
    me.setExpression(tone <= -2 ? 'sad' : tone >= 2 ? 'happy' : { cry: 'sad', sleep: 'sleepy', sick: 'sick', cheer: 'happy', dance: 'happy', hug: 'love' }[wanted] || (s.sick ? 'sick' : (s.happiness ?? 55) > 68 ? 'happy' : (s.happiness ?? 55) < 25 ? 'sad' : 'neutral'));

    // Living people first, then stand-ins and the extras that the place needs.
    const used = new Set(), cast = [], luck = makeRng(life.masterSeed ^ 0x70776e, day * 97 + (entry.slot ?? slot));
    const folk = (role, more) => safe(() => whoIs(life, day, { role, location: entry.location, place: ctx.place?.name, scene: script, used, rng: luck, ...more }), null);
    const dressed = (role, w) => w?.real ? CH.specForPerson(w.real, day, wear) : CH.specForExtra(role, extraRng, wear, w && { seed: w.person.seed, sex: w.person.sex, age: ageOn(w.person, day) });
    const card = w => w ? { id: w.real?.id, name: ['stranger', 'passer', 'staff'].includes(w.kind) ? null : w.person.name.first, full: `${w.person.name.first} ${w.person.name.last ?? ''}`.trim(), kind: w.kind, since: w.since } : { name: null };      // strangers are not spoken of by name, but the cast list knows it
    if (meet) {                              // the baby of the day with its own parents, not any child and grandchild
      const id = (life.eventLog.get(day) || []).find(e => e.id === 'grandchild_born')?.personId, all = peopleOn(life, day), baby = life.people.get(id) || [...all.grandchildren].sort((a, b) => b.birthDay - a.birthDay)[0];
      const kid = all.children.find(p => p.id === baby?.parentId) || [...all.children].sort((a, b) => a.birthDay - b.birthDay)[0], male = kid && CH.specForPerson(kid, day, wear).sex;
      if (!kid || male) { let sp; do sp = CH.specForExtra('adult', extraRng, wear); while (sp.sex); const w = folk('adult', { sex: 0 }); cast.push({ extra: 'adult', who: w, spec: w ? null : sp }); }
      if (kid) cast.push({ person: kid }); if (baby) cast.push({ person: baby }); tokens.length = 0;
    }
    if (vigil) {
      const all = peopleOn(life, Math.max(0, day - 1)), id = (life.eventLog.get(day) || []).find(e => e.id === 'partner_death')?.personId, p = life.people.get(id) || all.spouse || all.partner;
      if (p) { used.add(p.id); cast.push({ person: p, onDay: Math.max(0, day - 1) }); } else others = others.filter(m => kind(m) !== 'lie');
    }
    for (const token of tokens) {
      if (stage.length && /^extra:(musician|dj)$/.test(token)) continue;     // they are booked below
      if (posts.some(p => !p.taken && token === 'extra:' + p.role && (p.taken = true))) continue;
      if (entry.sceneId === 'breakup_talk' && token === 'extra:adult') { const ex = resolveToken('partner', life, day, rng, used)[0] || resolveToken('partner', life, Math.max(0, day - 1), rng, used)[0]; if (ex) { used.add(ex.id); cast.push({ person: ex }); continue; } }
      if (token.startsWith('extra:')) { cast.push({ extra: token.slice(6) }); continue; }
      let got = resolveToken(token, life, day, rng, used, entry.location.startsWith('home'));
      if (!got.length && /^parting_/.test(entry.sceneId)) for (let b = 1; b <= 45 && !got.length && day > b; b++) got = resolveToken(token, life, day - b, rng, used);   // on paper the partner is gone already
      for (const p of got) { used.add(p.id); cast.push({ person: p }); }
      if (!got.length && STAND_IN[token]) for (let i = 0; i < (token === 'friends' ? 2 : 1); i++) cast.push({ extra: ctx.state.age < 13 ? 'child' : ctx.state.age < 19 ? 'teen' : STAND_IN[token] });
    }
    const crowd = SKIP_EXTRAS.has(st.loc) || quiet ? [] : (REGULARS[entry.location] || []).slice(staff && !STATIONS[entry.location] ? 1 : 0);   // the star already does the first regular's job
    const goal = Math.min(others.length, Math.max(cast.length, Math.min(crowd.length, 5)));
    for (const x of crowd) { if (stage.length && x === 'musician') continue; if (cast.length >= goal) break; if (!cast.some(c => c.extra === x) || crowd.indexOf(x) !== crowd.lastIndexOf(x)) cast.push({ extra: x }); }
    // Babies are held by the first grown-up, never left on the floor or the sofa. They come last, when the arms are there.
    const inArms = m => !inCar && m.person && !m.person.species && ageOn(m.person, day) < (/^parent_.*baby/.test(entry.sceneId || '') ? 2.4 : 1.2) && !(starAge < 12 && !cast.some(x => x.person ? ageOn(x.person, day) >= 16 : !/child|toddler|baby/.test(x.extra)));
    const hold = (h, c) => {          // → where the baby lies, in the arms of h
      const lying = kind(h.mark) === 'lie', sit = kind(h.mark) === 'sit', q = !lying && h.c.cradle?.();
      if (!lying) { h.pose = q ? (sit ? 'sit_hold_baby' : 'hold_baby') : sit ? h.pose : 'hug'; h.c.setPose(h.pose); }
      const f = lying ? 0 : 0.27, H = h.c.height || 1.7, sn = Math.sin(h.ry), cs = Math.cos(h.ry); h.holding = true;
      if (q) c.heldBy = h;
      return q ? { x: h.x + q.x * cs + q.z * sn, y: h.y + q.y, z: h.z + q.z * cs - q.x * sn, ry: h.ry + q.ry, pose: 'lie' }
        : { x: h.x + sn * f, z: h.z + cs * f, y: h.y + (lying ? 0.3 : sit ? 0.72 : H * 0.6), ry: h.ry + Math.PI / 2, pose: 'lie' };
    };
    cast.sort((a, b) => inArms(a) - inArms(b));
    if (inCar) {      // seats: a grown-up at the wheel, grown-ups in front, children in the back
      const old = m => m.person ? ageOn(m.person, day) : ['child', 'toddler', 'baby'].includes(m.extra) ? 8 : m.extra === 'teen' ? 15 : 30;
      for (let k = cast.length - 1; k >= 0; k--) if (cast[k].person && (cast[k].person.species || starts(cast[k].person, 'pet'))) cast.splice(k, 1);
      if (rides && !cast.some(m => old(m) >= 18)) cast.unshift({ extra: 'driver' });
      cast.sort((a, b) => (old(b) >= 18) - (old(a) >= 18));
      const front = marks.others[0], back = marks.others.slice(1, 3), free = others.filter(m => m !== wheel), seats = [];
      for (const m of cast) {
        if (rides && !seats.length) { seats.push(wheel); continue; }
        const want = old(m) >= 13 && !taxi ? [front, ...back] : [...back, front], k = free.indexOf(want.find(x => free.includes(x)));
        if (k >= 0) seats.push(...free.splice(k, 1));
      }
      others = seats; cast.length = Math.min(cast.length, seats.length);
    }
    let i = 0;
    for (const m of cast) {
      yield; const p = m.person, isPet = p && (p.species || starts(p, 'pet'));
      if (isPet) {
        const c = build(() => CH.makePet(p.species || 'dog', makeRng(p.seed, 1), { age: ageOn(p, day) }), 'pet');
        const f = V(Math.sin(a0.ry), 0, Math.cos(a0.ry)), side = kind(main) === 'stand' ? 0.8 : 1.15;
        add(c, { x: main.x + side * f.z + f.x * 0.5, z: main.z - side * f.x + f.z * 0.55, ry: a0.ry - 0.5 }, 'idle', { pet: true, name: p.name, id: p.id });
        continue;
      }
      if (inArms(m)) {
        const free = a => a && !a.holding, h = [starAge >= 12 && !entry.absent ? a0 : null, ...st.actors.filter(a => a.adult)].find(free) || a0;
        if (!free(h)) continue; const c = build(() => actor(CH.specForPerson(p, day, wear)), p.id);
        c.wrap?.(); add(c, hold(h, c), 'sleep', { extra: false, held: true, id: p.id, name: p.name?.first || p.name, role: p.role });
        continue;
      }
      if (i >= others.length) continue;
      const age = p ? ageOn(p, day) : 30;
      // a baby cannot hold a stool; give it a standing mark if there is one left
      if (age < 1.5 && !inCar) { const j = others.findIndex((o, k) => k >= i && kind(o) === 'stand'); if (j > i) [others[i], others[j]] = [others[j], others[i]]; }
      const mark = others[i], w = p || m.spec ? null : m.who || folk(m.extra), c = build(() => p ? actor(CH.specForPerson(p, m.onDay ?? day, wear))
        : actor(m.spec || dressed(m.extra, w)), p?.id || m.extra);
      if (inCar) buckle(mark, p ? age : m.extra === 'child' ? 8 : 30);
      const pose = st.loc === 'show/portrait' ? (kind(mark) === 'sit' ? 'sit' : age < 1 ? 'crawl' : 'idle') : inCar ? (mark === wheel ? 'sit_drive' : 'sit') : age < 1 ? 'crawl' : companionPose(mark, wanted, i, rng, tone, (ctx.hour < 7 || ctx.hour >= 23) && !/hug|talk/.test(wanted) && age >= 1);
      const a = add(c, mark, pose, { extra: !p, adult: age >= 18 && m.extra !== 'child' && m.extra !== 'teen', role: p?.role || m.extra, ...(p ? { id: p.id, name: p.name?.first || p.name } : card(w)) });
      if (tone < 0) c.setExpression('sad'); else if (tone > 0 || ['cheer', 'dance'].includes(wanted)) c.setExpression('happy');
      if (i === 0) st.partner = a;
      i++;
    }
    for (const [j, mark] of stage.entries()) {
      const dj = j === 1 && entry.cast?.includes('extra:dj'), role = dj ? 'dj' : 'musician', w = folk(role), c = build(() => actor(dressed(role, w)), 'band');
      add(c, mark, dj ? 'dance' : 'guitar', { extra: true, ...card(w), role }); c.setExpression('happy');
    }
    for (const [j, p] of posts.entries()) {
      yield; const w = folk(p.role, { post: j }), c = build(() => actor(dressed(p.role, w)), p.role), sit = kind(p.mark) === 'sit';
      const a = add(c, p.mark, p.role === 'dj' ? 'dance' : sit ? 'sit_write' : p.role === 'dancer' ? companionPose(p.mark, wanted, 0, rng, tone) : j ? 'idle' : 'talk', { extra: true, adult: true, ...card(w), role: p.role });
      if (!st.partner && wanted === 'talk') st.partner = a;
    }
    // The star is the baby: the first grown-up takes its place and holds it, unless it lies in a cot or plays on the floor.
    const small = day / YEAR < 1.2, nurse = small && !inCar && !entry.absent && kind(main) !== 'lie' && !['crawl', 'walk', 'run', 'cheer'].includes(wanted) && st.actors.find(a => a.adult && kind(a.mark) !== 'lie');
    if (nurse) {
      if (st.loc !== 'show/portrait') Object.assign(nurse, { mark: main, x: main.x, z: main.z, y: main.y || 0, ry: main.ry || 0 }); nurse.c.group.position.set(nurse.x, nurse.y, nurse.z); nurse.c.group.rotation.y = nurse.ry;
      const q = hold(nurse, me); Object.assign(a0, { mark: q, x: q.x, y: q.y, z: q.z, ry: q.ry, pose: 'sleep', held: true }); me.group.position.set(q.x, q.y, q.z); me.group.rotation.y = q.ry; me.wrap?.(); me.setPose('sleep');
    }
    st.main = a0; if (small) st.partner = null;
    if (entry.absent && !entry.cast?.length) { me.group.visible = false; st.partner = null; }     // nobody is left; the light stays on
    st.talks = !!st.partner && (wanted === 'talk' || /talk|sit$|sit_eat|phone|hug/.test(wanted)) && wanted !== 'sleep';
  }
  _clear3(from, to, y) {                 // is the straight line between two floor points free of furniture?
    for (const h of [0.25, 0.9]) {
      const a = V(from.x, y + h, from.z), d = V(to.x, y + h, to.z).sub(a), len = d.length();
      this.ray.set(a, d.normalize()); this.ray.far = len + 0.3;
      if (this.ray.intersectObject((this.half || this.stageNow).set.group, true).length) return false;
    }
    return true;
  }
  _ground(p) {
    this.ray.set(V(p.x, 1.5, p.z), V(0, -1, 0)); this.ray.far = 3;
    const h = this.ray.intersectObject((this.half || this.stageNow).set.group, true)[0]; return h ? h.point.y : -9;
  }
  /** One duvet for everybody in a bed. By day somebody who only lies down stays on top of it. */
  _covers(st, ctx, seed) {
    const age = ctx.state?.age ?? 30, late = ctx.night || ctx.hour < 8 || ctx.hour >= 21, script = st.entry?.sceneId || '', beds = [];
    st.set.group.updateMatrixWorld(true); st.set.group.traverse(o => { if (o.userData.bed) beds.push(o); });
    for (const [n, o] of beds.entries()) {
      const b = o.userData.bed, inv = o.matrixWorld.clone().invert(), here = [];
      for (const a of st.actors) { if (a.pet || a.held || kind(a.mark) !== 'lie' || !a.c.cover || (a.c.spec?.age ?? 30) < 0.5) continue; const p = V(a.x, 0, a.z).applyMatrix4(inv); if (Math.abs(p.x) < b.w / 2 && Math.abs(p.z) < b.l / 2) here.push({ a, x: p.x, z: p.z, H: a.c.height || 1.7, ...a.c.lying }); }
      if (!here.some(h => h.a.pose === 'sleep') && !((late || b.ward || /sick|rest_in_bed|insomnia|depress|recover/.test(script)) && here.length)) continue;
      const arms = here.some(h => h.a.holding), top = Math.min(...here.map(h => arms ? h.z - h.H * 0.12 : Math.max(h.z - h.H * 0.32, h.z - h.H / 2 + (h.chin || 0)))), kinds = age >= 68 ? ['quilt', 'checks', 'quilt', 'border'] : age < 13 ? ['dots', 'stripes', 'checks', 'dots'] : COVERS;
      const m = duvet({ w: b.w, top, ...footOf(b), bodies: here, look: { color: b.color, second: b.second, kind: b.ward ? 'border' : kinds[(seed + n + Math.floor(age / 7)) % kinds.length] }, seed: seed % 1e6 + n });
      m.position.y = b.y; const g = new THREE.Group(); g.applyMatrix4(o.matrixWorld); g.add(m); st.set.group.add(g); for (const h of here) h.a.c.cover(true, !!h.a.holding); if (b.made) b.made.visible = false;
    }
  }
  /** Everybody seated learns how high the table in front of them is, so that hands and paper lie on it. */
  /** What this is all about (things.js): the balloon, the sandcastle. Goes where nothing stands and where it hides nobody. */
  _thing(st, id, rng) {
    // An heirloom, larger than life, on a small table. What is lost cannot be seen.
    const old = /^heirloom_(given|gone|found|mended|passed)/.test(id || '') && st.entry.thing, row = old ? ['side', () => group(plainTable({ w: 0.6, d: 0.5, h: 0.62 }), at(keepsake(old), 0, 0.67, 0, 0, 2))] : THINGS[id], me = st.main; if (!row || !me) return; const [where, make] = row; let g; try { g = bake(group(make(rng))); } catch (e) { return console.warn('[director] thing:', id, e.message); }
    const b = new THREE.Box3().setFromObject(g), w = b.max.x - b.min.x, d = b.max.z - b.min.z, h = b.max.y, cx = (b.max.x + b.min.x) / 2, cz = (b.max.z + b.min.z) / 2;
    if (where === 'sky') { at(g, me.x + 1.7, 3.1, me.z - 0.6); st.root.add(g); return; }
    const back = where === 'back', want = back ? { x: me.x - Math.sign(me.x || 1) * (w * 0.3 + 0.9), z: me.z - d / 2 - 1 } : where === 'front' ? { x: me.x + 0.12, z: me.z + d / 2 + 0.42 } : { x: me.x + (me.x > 0.3 ? -1 : 1) * (w / 2 + 0.55), z: me.z + 0.15 }, floor = [[0, 0], [0, 0.75], [0.8, 0.6], [-0.8, 0.6]].map(([x, z]) => this._ground({ x: me.x + x, z: me.z + z })).filter(y => y > -1).sort((p, q) => p - q), base = kind(me.mark) === 'sit' ? floor[0] ?? 0 : this._ground(me); let best = null;
    const [x0, x1, z0, z1] = back ? [-5.5, 5.5, me.z - 6.5, me.z + 0.3] : [me.x - 3.2, me.x + 3.2, me.z - 1.3, me.z + 1.7], step = back ? 0.45 : 0.22;
    for (let z = z0; z <= z1; z += step) for (let x = x0; x <= x1; x += step) {
      const cost = Math.hypot(x - want.x, (z - want.z) * 1.3); if (best && cost >= best.cost) continue;
      if (st.actors.some(a => Math.abs(a.x - x) < w / 2 + 0.24 && Math.abs(a.z - z) < d / 2 + 0.24 || a.z < z && h > 0.62 && Math.abs(a.x - x) < w / 2 + 0.28)) continue;       // in the way, or in front of somebody
      if (back && st.actors.filter(a => a.z > z && Math.abs(a.x - x) < w * 0.32).length > 1) continue;
      let ok = true, y = -9; for (let u = -1; u <= 1 && ok; u += w > 1.2 ? 0.5 : 1) for (let v = -1; v <= 1; v++) { const q = this._ground({ x: x + u * w / 2, z: z + v * d / 2 }); if (!(Math.abs(q - base) < (back ? 0.3 : 0.12))) { ok = false; break; } y = Math.max(y, Math.min(q, y > -9 ? y + 0.1 : q)); }
      if (ok) best = { cost, x, y, z };
    }
    if (!best) return; at(g, best.x - cx, best.y - Math.max(0, b.min.y), best.z - cz); st.set.group.add(g); st.thing = g;
  }
  _tables(st) {
    for (const a of st.actors) {
      if (a.pet || a.held || kind(a.mark) !== 'sit' || !a.c.setDesk) continue; const sn = Math.sin(a.ry), cs = Math.cos(a.ry), rows = [], tall = a.c.height || 1.7;
      const top = (side, d) => { this.ray.set(V(a.x + sn * d + cs * side, a.y + 1.25, a.z + cs * d - sn * side), V(0, -1, 0)); this.ray.far = 0.85; const h = this.ray.intersectObject(st.set.group, true).find(x => x.point.y - a.y < 1.0); return h ? h.point.y - a.y : 0; };
      for (let d = 0.2; d < 0.75; d += 0.05) { const l = [-0.16, 0, 0.16].map(s => top(s, d)).filter(y => y > 0.52).sort((p, q) => p - q); if (l.length > 1) rows.push({ d, y: l[0] }); }      // the lowest: not the bowl on the table
      if (rows.length < 3) continue; const y = Math.min(...rows.map(r => r.y)), edge = rows[0].d, z = Math.max(edge + 0.1, tall * 0.2), far = tall * 0.31;
      if (y < 0.46 + tall * 0.27 && z < far) a.c.setDesk({ y, z });
    }
  }
  /** Room for somebody to lie down: along the sofa, else on an empty piece of floor. */
  _rest(main, others, sofa) {
    const next = sofa && kind(main) === 'sit' && others.filter(o => kind(o) === 'sit' && Math.abs(o.z - main.z) < 0.25 && Math.abs(o.x - main.x) < 1.5).sort((a, b) => Math.abs(a.x - main.x) - Math.abs(b.x - main.x))[0];
    if (next) return { x: (main.x + next.x) / 2, y: 0.5, z: main.z + 0.12, ry: Math.PI / 2, pose: 'lie' };
    let best = null;
    for (let z = 0.2; z <= 2.4; z += 0.3) for (let x = -2.4; x <= 2.4; x += 0.3) for (const ry of [1.35, 1.8]) {
      const cost = Math.hypot(x - main.x, z - main.z) + Math.abs(x) * 0.2; if (best && cost >= best.cost) continue;
      const s = Math.sin(ry), c = Math.cos(ry); let ok = true; for (let u = -1; u <= 1.01 && ok; u += 0.33) for (const v of [-0.3, 0, 0.3]) { const g = this._ground({ x: x + s * u + c * v, z: z + c * u - s * v }); if (g > 0.07 || g < -0.1) { ok = false; break; } }
      if (ok) best = { cost, x, z, y: 0.02, ry, pose: 'lie' };
    }
    return best || { x: main.x + 0.2, y: 0.02, z: Math.min(main.z + 1.15, 1.6), ry: 1.25, pose: 'lie' };
  }
  /** Anglers: in a river they stand in the water and fish along it; elsewhere the float finds the water below. */
  _angle(st) {
    const all = st.actors.filter(a => a.pose === 'fish' && kind(a.mark) === 'stand'); if (!all.length) return;
    if (st.entry.location === 'river') {
      const x = st.main.x, bank = this._ground({ x, z: st.main.z }); let z = st.main.z; while (z > -8 && !(this._ground({ x, z }) < bank - 0.04 && this._ground({ x, z: z - 0.6 }) < bank - 0.04)) z -= 0.25;
      if (z > -8) { const w = this._ground({ x, z: z - 0.5 }); all.forEach((a, i) => { const side = i % 2 ? 1 : -1; a.x = x + side * (0.5 + i * 0.25); a.z = z - 0.75 - i * 0.2; a.y = w - 0.4; a.ry = side * 1.2; a.fixed = true; a.c.group.position.set(a.x, a.y, a.z); a.c.group.rotation.y = a.ry; a.c.group.userData.water = 0.4; }); return; }
    }
    for (const a of all) { const g = this._ground({ x: a.x + Math.sin(a.ry) * 2.35 + Math.cos(a.ry) * 0.32, z: a.z + Math.cos(a.ry) * 2.35 - Math.sin(a.ry) * 0.32 }); a.c.group.userData.water = Math.min(0, Math.max(-1.6, g) - a.y); }
  }
  _motion(st, rng) {
    if (st.loc === 'show/portrait') { for (const a of st.actors) if (!a.pet) { a.c.still?.(); a.c.setExpression('happy'); } return; }        // hold still, please
    if (st.entry?.pose === 'think') st.main?.c.pensive?.();
    const m = st.main, set = st.set, occupied = (x0, x1, z, skip) => st.actors.some(a => !skip.includes(a) && Math.abs(a.z - z) < 0.55 && a.x > Math.min(x0, x1) - 0.4 && a.x < Math.max(x0, x1) + 0.4);
    if (set.walks) {                  // the world moves, the walkers stay in the picture
      const dir = set.walks.dir || 1, v = WALKING[m.pose] || 1.1; st.flow = -dir * v;
      const go = a => { a.ry = dir * Math.PI / 2; a.c.group.rotation.y = a.ry; };
      go(m); const p = st.partner; if (p && !p.held) { go(p); p.pose = m.pose; p.c.setPose(m.pose); p.z = m.z - 0.7; p.x = m.x - dir * (m.pose === 'cycle' ? 1.9 : m.pose === 'run' ? 1.0 : 0.6); }
      for (const a of st.actors) {    // the others pass by, or are passed
        if (a === m || a === p || a.held) continue; if (a.pet || !a.extra) { go(a); a.pose = m.pose; a.c.setPose(a.pet ? 'walk' : m.pose); continue; }
        const own = rng() < 0.6 ? -dir : dir; a.drift = own * (0.9 + rng() * 0.4) + st.flow; a.x = (rng() - 0.5) * 24; if (Math.abs(a.z - m.z) < 0.9) a.z = m.z - 1.3 - rng() * 0.5; a.ry = own * Math.PI / 2; a.c.group.rotation.y = a.ry; a.pose = 'walk'; a.c.setPose('walk');
      }
      for (const a of st.actors) a.c.group.position.set(a.x, a.y, a.z);
      return;
    }
    if (['walk', 'run'].includes(m.pose) && Math.abs(m.y) < 0.3 && !(set.indoor && m.pose === 'run')) {
      let best = null;
      for (const half of set.indoor ? [2.2, 1.4] : [5, 3.6, 2.4]) for (const c of [0, m.x]) {
        if (best) break;
        for (const lane of [0, 0.7, 1.3, -0.7, 2]) {
          const z = m.z + lane, a = { x: c - half, z }, b = { x: c + half, z };
          if (occupied(a.x, b.x, z, [m]) || lane && ![a, { x: c, z }, b].every(q => Math.abs(this._ground(q) - m.y) < 0.06)) continue;
          if (this._clear3(a, b, m.y) && this._clear3(b, a, m.y)) { best = { x0: a.x, x1: b.x, z }; break; }
        }
      }
      const speed = m.pose === 'run' ? 2.4 : m.c.height < 1.2 ? 0.65 : 0.95, dir = rng() < 0.5 ? 1 : -1;
      if (best) {
        m.z = best.z; m.path = { ...best, dir, speed }; m.x = dir > 0 ? best.x0 : best.x1;
        const p = st.partner;            // company walks along, one step behind and one lane back
        if (p && !p.extra) { p.path = { ...best, dir, speed }; p.x = m.x - dir * 0.5; p.z = m.z - 0.7; p.pose = m.pose; p.c.setPose(m.pose); }
      } else if (set.indoor || m.pose === 'walk') { m.pose = 'idle'; m.c.setPose('idle'); }
    }
    // Someone arrives: a standing extra comes in from the side of the frame.
    const late = st.actors.filter(a => a !== m && !a.path && !a.pet && !a.holding && a.pose !== 'crawl' && Math.abs(a.y) < 0.3 && kind(a.mark) === 'stand' && a !== st.partner);
    for (const a of late) {
      if (rng() > 0.6) continue;
      const w = set.indoor ? 4.6 : 9, side = a.mark.x >= 0 ? 1 : -1, z = a.mark.z, from = { x: side * w, z };
      if (Math.abs(from.x - a.mark.x) < 1 || occupied(from.x, a.mark.x, z, [a]) || !this._clear3(from, a.mark, a.y)) continue;
      a.enter = { from: from.x, to: a.mark.x, delay: rng() * 3, speed: 1.05, pose: a.pose }; a.x = from.x; a.c.setPose('walk'); a.c.group.position.x = a.x;
      break;
    }
  }
  _headOf(a) { const b = new THREE.Box3().setFromObject(a.c.group), lying = a.pose === 'lie' || a.pose === 'sleep'; const c = b.getCenter(V()); if (lying) return V(c.x, b.max.y, c.z); return V(a.c.group.position.x, b.max.y - Math.min(0.2, a.c.height * 0.14), a.c.group.position.z); }
  *_cameras(st, rng) {
    yield;
    const set = st.set, k = set.camera || {}, name = CLOSE_NAMES[(rng() * CLOSE_NAMES.length) | 0];
    st.cams.push({ name: k.name || 'WIDE', pos: k.pos || [3.2, 3.2, 12], look: k.look || [0, 1.15, 0], fov: k.fov || 26 });
    const close = [];
    const tryShot = (target, facing, dist, label, spreads, ups = [0.35, 1.0]) => {
      for (const s of spreads) for (const up of ups) {
        const ang = facing + s, pos = V(target.x + Math.sin(ang) * dist, target.y + up, target.z + Math.cos(ang) * dist);
        if (set.indoor && (Math.abs(pos.x) > 4.4 || pos.z < -2.4)) continue;
        const d = pos.clone().sub(target), len = d.length(); this.ray.set(target.clone().addScaledVector(d, 0.28 / len), d.normalize()); this.ray.far = len;
        if (this.ray.intersectObject(set.group, true).length) continue;
        close.push({ name: label, pos: pos.toArray(), look: [target.x, target.y - 0.18, target.z], fov: 24, close: true, follow: !!st.main.path }); return;
      }
    };
    if (!st.main.path) {
      const h = this._headOf(st.main), lying = kind(st.main.mark) === 'lie' || ['lie', 'sleep'].includes(st.main.pose);
      const sx = st.main.ry, flip = rng() < 0.5 ? 1 : -1;
      if (lying) tryShot(h, 0, 2.9, name, [1.05 * flip, -1.05 * flip, 0.6 * flip, -0.6 * flip, 0], [2.3, 1.7]);   // a face on a pillow looks at the ceiling
      else tryShot(h, sx, 4.3, name, [0.5 * flip, -0.5 * flip, 0.95 * flip, -0.95 * flip, 0]);
      yield; if (st.partner && !st.partner.enter) {
        const p = this._headOf(st.partner), mid = h.clone().add(p).multiplyScalar(0.5), gap = h.distanceTo(p);
        if (gap < 3.6) tryShot(mid, 0, 4.6 + gap * 0.9, 'TWO-SHOT', [0.15 * flip, -0.3 * flip, 0.5]);
      }
    } else close.push({ name: 'KERB CAM', pos: [0, 1.1, st.main.z + 6.4], look: [0, 1.0, st.main.z], fov: 26, follow: true });
    const extra = (set.cameras || []).map((c, i) => ({ fov: 26, ...c, name: c.name || `CAM ${i + 2}` }));
    // wide, close, hidden camera, close, …
    const seen = c => {
      const h = st.main.head, from = V(...c.pos), d = h.clone().sub(from), len = d.length(); this.ray.set(from, d.normalize()); this.ray.far = len - 0.25;
      return !this.ray.intersectObject(set.group, true).length && !st.actors.some(a => a !== st.main && this.ray.ray.intersectBox(a.box, V())?.distanceTo(from) < len - 0.2);
    };
    st.main.head = this._headOf(st.main); for (const a of st.actors) a.box = new THREE.Box3().setFromObject(a.c.group).expandByScalar(-0.08);
    while (close.length || extra.length) { if (close.length) st.cams.push(close.shift()); if (extra.length) st.cams.push(extra.shift()); }
    if (st.loc === 'show/edge') st.cams = st.cams.filter(c => !c.close);     // the ending belongs to the wall, not to the face
    else if (!st.main.path) { const good = []; for (const c of st.cams) { yield; if (seen(c)) good.push(c); } if (good.length) st.cams = [...good, ...st.cams.filter(c => !good.includes(c))]; } // open on a camera that sees the star
  }
  cut(n = 1) {
    const s = this.stageNow; if (!s) return;
    this.camI = (this.camI + n + s.cams.length) % s.cams.length; this.camT = 0; this.camLen = (8 + (this.camRng?.() ?? 0.5) * 6) * (this.calm ? 2.5 : 1);
    this._applyCamera(0, true); this.dirty = true; if (!this.still) this.blip = 1;       // a crackle between two cameras
  }
  _applyCamera(dt, announce) {
    const s = this.stageNow; if (!s) return; const c = s.cams[this.camI], cam = this.camera;
    this.camT += dt;
    const t = this.camT, still = this.still ? 0 : 1, amp = c.close ? 0.10 : 0.28;
    const pos = V(...c.pos), look = V(...c.look), asp = cam.aspect;
    let fov = c.fov || 26;
    if (asp < 2.2) {                     // narrower screens: turn to the star instead of showing the middle
      const f = Math.min(1, (2.2 - asp) / 0.9), mx = s.main.x;
      if (!c.close && !c.follow) { look.x += (mx - look.x) * 0.75 * f; pos.x += (mx - pos.x) * 0.3 * f; fov *= 1 - 0.06 * f; }
    }
    if (c.follow) { const dx = s.main.x * 0.8; look.x += dx; pos.x += dx * 0.75; }
    const side = V().subVectors(look, pos).cross(cam.up).normalize();
    pos.addScaledVector(side, Math.sin(t * 0.13 + this.camI) * amp * still); pos.y += Math.sin(t * 0.09 + 1) * amp * 0.35 * still;
    pos.lerp(look, Math.min(0.05, t * 0.0032) * still);  // slow push in
    cam.position.copy(pos); cam.lookAt(look); if (cam.fov !== fov) cam.fov = fov; cam.updateProjectionMatrix();
    if (announce) { this.post.lens(lensOf(c)); this.onCamera(c.name, this.camI, s.cams.length); }
  }
  /** Advance and draw one frame. dt in seconds. */
  frame(dt) {
    dt = Math.min(dt, 0.1);
    if (this.fade !== this.fadeTo) {
      const v = dt / (this.still ? (this.fadeTo ? 0.55 : 0.32) : this.fadeTo ? 0.42 : 0.2); this.fade += Math.sign(this.fadeTo - this.fade) * Math.min(v, Math.abs(this.fadeTo - this.fade)); this.dirty = true;
    }
    this._slice();
    if (this.fade <= 0.001 && this.work?.ready) this._commit(this.work.ready);
    if (this.blip > 0) { this.blip = Math.max(0, this.blip - dt / 0.26); this.dirty = true; }
    if (this.fade < 1 && !this.still) { this.snow = (this.snow || 0) + dt; this.dirty = true; }
    const moving = !this.frozen || this.wake > 0;
    if (!moving && !this.dirty) return false;
    this.wake = Math.max(0, (this.wake || 0) - dt); this.dirty = false;
    const s = this.stageNow; if (!s) return false;
    if (moving) {
      this.t += dt; s.t += dt; this._converse(s, dt);
      s.set.animate?.(s.t, dt);
      for (const a of s.actors) this._act(a, s, dt);
      for (const a of s.actors) if (a.c.heldBy) {       // a baby follows the arms that rock it
        const h = a.c.heldBy, H = h.c.group, q = h.c.cradle(), y = H.rotation.y, sn = Math.sin(y), cs = Math.cos(y);
        a.c.group.position.set(H.position.x + q.x * cs + q.z * sn, H.position.y + q.y, H.position.z + q.z * cs - q.x * sn); a.c.group.rotation.y = y + q.ry;
      }
      if (!this.frozen && this.camT > this.camLen && s.cams.length > 1 && !this.work) this.cut();
      this._applyCamera(dt);
      this.sky.update(this.still ? 0 : this.t, this.camera);
    } else this._applyCamera(0);
    const U = this.post.uniforms; U.uTime.value = this.t + (this.snow || 0);
    if (this.still) U.uFade.value = this.fade * this.fade * (3 - 2 * this.fade); else { U.uFade.value = 1; U.uStatic.value = Math.max(1 - this.fade, this.blip || 0); if (U.uStatic.value !== this.heard) this.onSnow?.(this.heard = U.uStatic.value); }
    this.renderer.info.reset(); this.post.render(this.scene, this.camera);
    this._pace(dt); return true;
  }
  _act(a, s, dt) {
    const g = a.c.group;
    if (a.drift) { a.x += a.drift * dt; if (Math.abs(a.x) > 13) a.x = -Math.sign(a.drift) * 13; g.position.x = a.x; }
    else if (a.path) {
      const p = a.path; a.x += p.dir * p.speed * dt;
      if ((p.dir > 0 && a.x > p.x1) || (p.dir < 0 && a.x < p.x0)) p.dir *= -1;
      const want = p.dir * Math.PI / 2, cur = g.rotation.y; g.rotation.y = cur + (want - cur) * Math.min(1, dt * 4 + (s.t < 0.1 ? 1 : 0));
      g.position.x = a.x; g.position.z = a.z;
    } else if (a.enter) {
      const e = a.enter;
      if (e.delay > 0) e.delay -= dt; else {
        const dir = Math.sign(e.to - a.x); a.x += dir * e.speed * dt; g.rotation.y = dir * Math.PI / 2;
        if (Math.abs(e.to - a.x) < 0.05 || Math.sign(e.to - a.x) !== dir) { a.x = e.to; g.rotation.y = a.ry; a.c.setPose(e.pose); a.enter = null; }
        g.position.x = a.x;
      }
    }
    if (s.ride) {      // aboard a vehicle: rock with its body, or the seats slide about under the people
      s.ride.updateMatrix(); g.position.set(a.x, a.y, a.z).applyMatrix4(s.ride.matrix);
      g.rotation.order = 'ZYX'; g.rotation.z = s.ride.rotation.z;
    }
    a.c.update(s.t, dt);
  }
  /** The star and the partner take turns: six, then a pause, so nobody talks all day. onTurn says how long a
   *  spoken line lasts; 0 = still being made (wait for it a while), undefined = no sound, only the mouth moves. */
  _converse(s, dt) {
    if (!s.talks || this.speaking) return;
    const c = s.chat ||= { n: 0, wait: 0.6, late: 0, a: null, left: 0 };
    if (c.a) { if ((c.left -= dt) > 0) return; c.a.saying = false; c.a.c.say(false); c.a = null; c.wait = ++c.n % 6 ? 0.45 : 25; return; }
    if ((c.wait -= dt) > 0) return;
    const a = c.n % 2 ? s.partner : s.main, d = a.c.who ? this.onTurn(a.c.who, !!a.main) : undefined;
    if (d === 0 && c.late < 8) { c.late += 0.15; c.wait = 0.15; return; }
    c.late = 0; c.a = a; c.left = d || 2.4; a.saying = true; a.c.say(true);
  }
  /** The people who talk with each other in this scene, the star first. */
  talkers() { const s = this.stageNow; return s?.talks ? [s.main, s.partner].filter(a => a?.c.who).map(a => ({ who: a.c.who, main: !!a.main })) : []; }
  /** The star speaks (used by the talk box). */
  speak(on) { this.speaking = on; const c = this.stageNow?.chat; if (c?.a) { c.a.saying = false; c.a.c.say(false); c.a = null; c.wait = 1; } const m = this.stageNow?.main; if (m) { m.saying = on; m.c.say(on); this.wake = on ? 60 : 1; } }
  /** The picture without static, drawn into a 2D canvas of w × h, whatever the shape of the window. */
  snap(g, w, h) {
    const R = this.renderer, ratio = R.getPixelRatio(); if (!this.stageNow) return;
    R.setPixelRatio(1); R.setSize(w, h, false); this.camera.aspect = w / h; this.post.resize(); this._applyCamera(0); this.post.uniforms.uStatic.value = 0; this.post.uniforms.uFade.value = 1;
    this.post.render(this.scene, this.camera); g.drawImage(R.domElement, 0, 0, w, h); R.setPixelRatio(ratio); this.resize();
  }
  _pace(dt) {                            // step the resolution down on machines that cannot keep up
    if (document.hidden || dt >= 0.1) return;
    this.slow = this.slow * 0.97 + dt * 0.03;
    this.n = (this.n || 0) + 1;
    if (this.n > 150 && this.slow > 0.034 && this.scale > 0.55) { this.scale *= 0.8; this.n = 0; this.resize(); }
  }
  info() {
    const s = this.stageNow, m = this.renderer.info;
    return { location: s?.entry.location, set: s?.loc, sceneId: s?.entry.sceneId, day: s?.day, slot: s?.slot, hour: s?.ctx.hour, clock: s?.ctx.clock, weather: s?.ctx.weather, storm: s?.ctx.storm, wind: s?.ctx.wind, temp: s?.ctx.temp, place: s?.ctx.place?.name, meal: s?.ctx.meal, season: s?.ctx.season, night: s?.ctx.night, indoor: !!s?.set.indoor,
      camera: s?.cams[this.camI]?.name, cameras: s?.cams.map(c => c.name), cast: s?.actors.map(a => ({ role: a.main ? (a.star ? 'star' : 'crew') : a.role || 'pet', name: a.name, full: a.full, kind: a.kind, since: a.since, pose: a.pose, id: a.id, pet: !!a.pet, age: a.c.who?.age, male: a.c.who?.male })),
      memory: { ...m.memory }, programs: m.programs?.length, calls: m.render.calls, triangles: m.render.triangles };
  }
}
