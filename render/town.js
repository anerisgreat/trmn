// town.js — who the extras are. Pure, runs in Node (scripts/check-town.mjs). Everybody in the background has a name, a face and an age, and most of them come back:
//   staff       whoever has a post keeps it for years: the barista, the class teacher, the doctor
//   circle      a fixed group: the same classmates all through school, the same colleagues as long as the job lasts
//   resident    the town: 170 people who are born, grow old and die beside the star; everybody has places they go to
//   familiar    people of the star's own life, before and after: a friend who is not one yet, a colleague from the last job, an ex
//   stranger    seen once
import { makeRng, NAMES, peopleOn } from '../life.js';

const YEAR = 365.25, hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }, pick = (r, a) => a[Math.floor(r() * a.length)];
/** Ages by kind of extra, where it matters. */
const AGES = { baby: [0.35, 0.9], toddler: [1.6, 3.4], child: [5, 12], teen: [13.5, 18], student: [15, 25], elder: [68, 90], judge: [48, 66], executive: [40, 62], priest: [45, 66], librarian: [32, 62], director_man: [50, 64], athlete: [20, 32], punk: [18, 30], goth: [17, 28], gamer: [16, 28], dancer: [18, 34], surfer: [18, 34], swimmer: [18, 40], lifeguard: [19, 32], soldier: [20, 38], skier: [18, 48], influencer: [19, 29], delivery_rider: [19, 34], bride: [24, 34], groom: [24, 36], knitter: [58, 82], hippie: [24, 50] };
const ages = role => AGES[role] || [24, 60];
const STAFF = new Set('teacher nurse doctor waiter librarian coach shopkeeper market_seller barista chef baker barber postman vet dentist mechanic potter astronomer scientist security judge police firefighter paramedic priest executive builder driver camera_operator director_man farmer lifeguard dj flight_attendant pilot'.split(' ')), CIVIL = new Set(['adult', 'elder', 'teen', 'child', 'student', 'jogger', 'office_worker', 'toddler', 'hippie', 'gamer', 'cyclist']);
const AWAY = /^(airport|hotel|abroad|resort|cruise|train_station|mountain|ski|campsite|beach|road|motel|transit|festival|stadium|zoo|aquarium|museum)/, TOWN = /^(supermarket|cafe|bar|park|street|neighborhood|bakery|market|library|post_office|restaurant|cinema|laundromat|salon|barber|gym|city_square|store|community_hall|home|bank)/, SCHOOL = /^(school|daycare)/;

const made = new WeakMap();
const book = life => { let b = made.get(life); if (!b) made.set(life, b = { known: new Set([life.name.first, ...[...life.people.values()].map(p => p.name?.first).filter(Boolean)]), map: new Map(), past: new Set([...life.people.values()].map(p => p.formerId).filter(Boolean)) }); return b; };
/** One person for ever: the same key gives the same one. born(r) → birthday. */
function someone(life, key, born, sex) {
  const b = book(life), k = `${key}|${sex ?? ''}`; let p = b.map.get(k); if (p) return p;
  const seed = hash(`${life.masterSeed}|${key}`), r = makeRng(seed, 1); const s = sex ?? (r() < 0.5 ? 0 : 1); let first = ''; for (let i = 0; i < 12 && (!first || b.known.has(first)); i++) first = pick(r, s ? NAMES.MALE : NAMES.FEMALE);
  p = { id: `town:${key}`, seed, sex: s, name: { first, last: pick(r, NAMES.LAST) }, birthDay: Math.round(born(r)) }; b.map.set(k, p); return p;
}
/** Whoever has post number i on that day; somebody else after `years`. */
function post(life, key, i, day, years, [lo, hi], from = -Infinity) {
  const off = hash(key + i) % Math.round(years * YEAR), era = Math.floor((day + off) / (years * YEAR)), start = era * years * YEAR - off, top = Math.max(lo + 1, hi - years);
  return { p: someone(life, `${key}#${i}.${era}`, r => start - (lo + r() * (top - lo)) * YEAR), since: Math.max(start, from) };
}
export const townOn = (life, day) => (life.places || []).findLast(p => p.day <= day)?.name ?? 'Seahaven';
function residents(life, town) {
  const b = book(life), k = 'town ' + town; if (!b.map.has(k)) b.map.set(k, Array.from({ length: 170 }, (_, i) => { const p = someone(life, `${town}/${i}`, r => (-88 + i * 1.03 + r()) * YEAR); p.until ??= p.birthDay + (68 + makeRng(p.seed, 2)() * 26) * YEAR; return p; })); return b.map.get(k);
}
const jobOn = (life, day) => { const l = life.jobs || []; let i = l.findLastIndex(j => j.from <= day && (j.to == null || j.to > day)); if (i < 0) return null; const now = l[i]; while (l[i].promoted && i > 0) i--; return { from: l[i].from, now }; };

/** Where the star and this friend know each other from: 'school', 'university', 'work' or 'around'. */
export function origin(life, p) {
  const d = p.metOnDay ?? 0, a = d / YEAR; if (a < 18.3) return a < 4.5 ? 'around' : 'school'; if (life.events?.some(e => e.id === 'college_enrollment' && e.day <= d && d - e.day < 4 * YEAR)) return 'university';
  return jobOn(life, d) && hash(p.seed + 'o') % 100 < 55 ? 'work' : 'around';
}
/** People of this life who are not in it yet, or no longer. */
function familiar(life, day, where, [lo, hi], used, r) {
  const b = book(life), soon = [], gone = [];
  for (const p of life.people.values()) {
    if (p.species || used.has(p.id) || b.past.has(p.id) || p.deathDay <= day || p.birthDay > day || !/^(friend|coworker|partner|spouse)/.test(p.role)) continue; const a = (day - p.birthDay) / YEAR; if (a < lo || a > hi) continue;
    if (/^(friend|partner)/.test(p.role) && p.metOnDay > day && p.metOnDay < day + 900 && origin(life, p) === where) soon.push(p);
    else if (where === 'around' && p.leftOnDay != null && p.leftOnDay < day - 200 && p.leftOnDay > day - 12 * YEAR && !p.spans) gone.push(p);
  }
  if (soon.length && r() < 0.4) return { real: pick(r, soon), kind: where === 'around' ? 'passer' : where === 'work' ? 'colleague' : 'classmate' };
  if (gone.length && r() < 0.1) { const p = pick(r, gone); return { real: p, kind: /^friend/.test(p.role) ? 'old friend' : /^coworker/.test(p.role) ? 'old colleague' : 'ex' }; }
  return null;
}

/**
 * Who this extra is. role: the archetype; post: number of the fixed post they stand at, if any; used: ids already in the picture.
 * → { person: { id, seed, sex, birthDay, name }, kind, since?, real? } or null (the crew and the hosts are who they are)
 * kind: staff colleague classmate regular passer stranger 'old friend' 'old colleague' ex
 */
export function whoIs(life, day, { role, location = '', place = '', scene = '', post: at = null, used = new Set(), rng, sex }) {
  if (/^show\//.test(location) || /^host/.test(role)) return null;
  const A = day / YEAR, town = townOn(life, day), r = rng, [lo, hi] = ages(role), fits = p => { const a = (day - p.birthDay) / YEAR; return a >= lo && a <= hi; }, spot = `${town}/${place || location}`, working = /^work_/.test(scene), job = jobOn(life, day);
  const out = (p, kind, more = {}) => { if (used.has(p.id)) return null; used.add(p.id); return { person: p, kind, ...more }; }, among = (n, f) => { const s = Math.floor(r() * n); for (let i = 0; i < n; i++) { const x = f((s + i) % n); if (x) return x; } return null; };
  const met = (where, range) => { const f = familiar(life, day, where, range, used, r); return f && out(f.real, f.kind, { real: f.real }); };
  if (sex == null && !/bride|groom/.test(role)) {
    // 1. The circle: school, university, work
    if (SCHOOL.test(location) && A > 2 && A < 18.6 && /^(child|student|teen|toddler)$/.test(role)) {
      const stage = A < 5.5 ? 'daycare' : A < 12 ? 'primary' : 'high', near = [Math.max(1.4, A - 1.3), A + 1.3]; return met('school', near) || among(13, i => out(someone(life, `${town}/${stage}/${i}`, q => (q() - 0.5) * 1.3 * YEAR), 'classmate')) || stranger();
    }
    if (/^(university|dorm)/.test(location) && role === 'student' && A > 17 && A < 30 && !working) { const near = [17.5, A + 5]; return met('university', near) || among(18, i => out(someone(life, `${town}/uni/${Math.floor((A - 17) / 6)}/${i}`, q => (q() - 0.35) * 4 * YEAR), 'classmate')) || stranger(); }
    if (working && job && (role === 'office_worker' || STAFF.has(role))) {
      const real = role === 'office_worker' && r() < 0.6 && peopleOn(life, day).coworkers.find(p => !used.has(p.id) && day - p.birthDay < 67 * YEAR); if (real) return out(real, 'colleague', { real });
      const soon = role === 'office_worker' && met('work', [19, 68]); if (soon) return soon;
      const c = among(role === 'office_worker' ? 7 : role === 'executive' ? 1 : 3, i => { const x = post(life, `job${job.from}/${role}`, i, day, 9, ages(role), job.from); return out(x.p, role === 'executive' ? 'boss' : 'colleague', { since: x.since }); }); if (c) return c;
    }
    // 2. The staff
    if (at != null || STAFF.has(role)) {
      const far = AWAY.test(location), main = at ?? (role === 'teacher' && SCHOOL.test(location) ? 0 : Math.floor(r() * (/hospital|doctor/.test(location) ? 3 : 2))), n = r() < 0.12 ? main + 10 : main;      // now and then somebody else has the shift
      for (let i = 0; i < 4; i++) { const x = post(life, `${far ? location : spot}/${role}`, n + i * 20, day, role === 'teacher' ? 4 : 7, ages(role)), q = out(x.p, 'staff', { since: x.since }); if (q) return q; }
    }
    // 3. The town
    if (CIVIL.has(role) && !AWAY.test(location)) {
      const f = TOWN.test(location) && !/funeral|wedding|grave/.test(scene) && met('around', /child|teen|toddler/.test(role) ? [lo, hi] : role === 'elder' ? [64, 95] : [18, 67]); if (f) return f;
      if (r() < 0.68) {
        const here = residents(life, town).filter(p => fits(p) && p.until > day && !used.has(p.id)).map(p => [p, hash(spot + p.id)]).sort((a, b) => a[1] - b[1]).map(x => x[0]), often = here.slice(0, Math.max(2, Math.ceil(here.length / 5)));
        const p = often.length && r() < 0.75 ? pick(r, often) : here.length ? pick(r, here) : null; if (p) return out(p, often.includes(p) ? 'regular' : 'passer');
      }
    }
  }
  return stranger();
  function stranger() { const s = sex ?? (role === 'bride' ? 0 : role === 'groom' ? 1 : null), p = someone(life, `x${Math.floor(r() * 2 ** 31).toString(36)}`, q => day - (lo + q() * (hi - lo)) * YEAR, s); book(life).map.delete(`${p.id.slice(5)}|${s ?? ''}`); return out(p, 'stranger') || { person: p, kind: 'stranger' }; }
}
