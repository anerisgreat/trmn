// biography.js — what the hosts have to say about a life: who this is, the family they came from, whom they married, the children, how things
// stand now. And what deserves a place in a recap. Pure, no pictures: scripts/check-recap.mjs runs it in Node.
import { peopleOn, getDay, makeRng, EVENT_INFO } from '../life.js';
import { SCENES } from '../schedule.js';
import { BIO } from './quips.js';
import { ADVENTURES } from '../adventures.js';
import { marksOn, markText } from '../stories.js';

const RARE = new Map(ADVENTURES.filter(a => a.tone > 0 && a.rate > 0 && !a.over).map(a => [a.id, a.rate]));      // how often such a thing comes along

const YEAR = 365.25, age = d => Math.floor(d / YEAR), WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], n2w = n => WORDS[n] ?? String(n), cap = s => s[0].toUpperCase() + s.slice(1);
const an = s => `${/^(hon|hour)/i.test(s) || /^[aeiou]/i.test(s) && !/^(uni|use|eu|one)/i.test(s) ? 'an' : 'a'} ${s}`, and = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`, some = (n, one, many = one + 's') => `${n2w(n)} ${n === 1 ? one : many}`;
const kind = (p, k) => p.role.replace(/_\d+$/, '') === k, first = p => typeof p.name === 'string' ? p.name : p.name.first, full = p => typeof p.name === 'string' ? p.name : `${p.name.first} ${p.name.last ?? ''}`.trim(), bySex = (p, w, m) => p.sex ? m : w;
const job = t => t ? t.toLowerCase().replace(/\b(dj|tv|it|hr|ceo|vp|qa|ux)\b/g, s => s.toUpperCase()) : '';
const portrait = (day, ids) => ({ day, tone: 1, entry: { sceneId: 'family_portrait_alone', location: 'show/portrait', pose: 'idle', cast: ids.map(i => `id:${i}`), slot: 30, duration: 4, label: 'The family' } });

/** The facts behind the script, as they stand on `day`. */
export function facts(life, day) {
  const s = getDay(life.buf, Math.max(0, Math.min(day, life.deathDay - 1))), all = [...life.people.values()], now = peopleOn(life, day), of = k => all.filter(p => kind(p, k) && p.birthDay <= day).sort((a, b) => a.birthDay - b.birthDay), alive = p => p.deathDay > day;
  const marriages = of('spouse').filter(p => p.marriedOnDay != null && p.marriedOnDay <= day).sort((a, b) => a.marriedOnDay - b.marriedOnDay).map(p => { const died = p.deathDay <= day && !(p.leftOnDay != null && p.leftOnDay < p.deathDay); return { p, from: p.marriedOnDay, died, to: died ? p.deathDay : p.leftOnDay != null && p.leftOnDay <= day ? p.leftOnDay : null }; });
  return { s, now, day, age: age(day), marriages, wed: marriages.find(m => m.to == null) || null, parents: ['mother', 'father'].map(id => life.people.get(id)).filter(Boolean), siblings: of('sibling'), children: of('child'), grandchildren: of('grandchild'), greats: of('great_grandchild'), alive,
    jobs: (life.jobs || []).filter(j => j.from <= day), job: (life.jobs || []).findLast(j => j.from <= day && (j.to == null || j.to > day)), home: (life.places || []).findLast(p => p.day <= day)?.name, born: life.places?.[0]?.name, he: life.traits.sex ? 'he' : 'she', his: life.traits.sex ? 'his' : 'her', him: life.traits.sex ? 'him' : 'her' };
}
/** What they do: 'a truck driver', 'retired, once a baker', 'at school'. */
function doing(f) {
  const { s, age: a } = f, was = job(f.jobs.at(-1)?.fullTitle);
  if (a < 3) return 'too small for anything but looking around'; if (a < 6) return 'not at school yet';
  if (s.retired) return was ? `retired, once ${an(was)}` : 'retired'; if (f.job && s.employed) return an(job(f.job.fullTitle)); if (s.inCollege) return 'at university'; if (a < 18) return 'at school';
  return was ? `between jobs, last ${an(was)}` : 'looking for a first job';
}
/** How things stand on that day: the end of a whole-life recap, and of every recap when the life is over. → { title, small, lines, scene } */
export function status(life, day, over = false) {
  const f = facts(life, day), { he, his } = f, name = life.name.first, He = cap(he), kids = f.children.filter(f.alive), grand = f.grandchildren.filter(f.alive), greats = f.greats.filter(f.alive), sib = f.siblings.filter(f.alive), mate = f.now.spouse || f.now.partner, folks = f.parents.filter(f.alive), lines = [];
  if (over) {
    const cause = life.causeOfDeath ? String(life.causeOfDeath).replace(/_/g, ' ') : ''; lines.push([0, `${name} lived to ${age(life.deathDay)}${cause ? `. ${cap(cause)}` : ''}.`]);
    const left = [mate && (f.wed ? `${his} ${bySex(mate, 'wife', 'husband')} ${first(mate)}` : `${his} partner ${first(mate)}`), kids.length && some(kids.length, 'child', 'children'), grand.length && some(grand.length, 'grandchild', 'grandchildren'), greats.length && some(greats.length, 'great-grandchild', 'great-grandchildren'), !kids.length && sib.length && some(sib.length, 'sibling')].filter(Boolean);
    lines.push([1, left.length ? `${He} leaves behind ${and(left)}.` : f.now.friends.length ? `${He} leaves behind ${some(f.now.friends.length, 'friend')}, and us.` : `${He} leaves behind ${his} viewers. All of us.`]);
  } else {
    const small = f.age < 1, months = Math.floor(day / 30.44); lines.push([0, small ? `${name} is ${months < 1 ? 'a few days old' : `${some(months, 'month')} old`} and lives in ${f.home}.` : `${name} is ${f.age}, lives in ${f.home}, and is ${doing(f)}.`]);
    const past = f.marriages.filter(m => m.to != null), ex = past.at(-1);
    if (f.age >= 18) lines.push([1, f.wed ? `Married to ${full(f.wed.p)}${day - f.wed.from > YEAR ? ` for ${some(age(day - f.wed.from), 'year')}` : ', only just'}${past.length ? `. It is ${his} ${['', 'second', 'third', 'fourth', 'fifth'][past.length] ?? 'latest'} marriage` : ''}.` : mate ? `${ex ? 'Not married now' : 'Not married'}, but there is ${first(mate)}.` : ex ? (ex.died ? `Widowed. ${first(ex.p)} is still in every room.` : `Divorced from ${full(ex.p)}, and single.`) : 'Never married. Single, at the moment.']);
    else if (folks.length) lines.push([1, `At home: ${and([...folks.filter(p => !(p.livesApartSince <= day)).map(p => bySex(p, 'mum', 'dad') + ' ' + first(p)), ...sib.filter(p => day - p.birthDay < 19 * YEAR).map(p => bySex(p, 'sister', 'brother') + ' ' + first(p)), ...(f.now.pet ? [`${first(f.now.pet)}, who has a tail`.replace(', who has a tail', ' the pet')] : [])].slice(0, 5)) || 'a very quiet house'}.`]);
    if (f.age >= 18) lines.push([0, kids.length ? `${cap(some(kids.length, 'child', 'children'))}: ${and(kids.slice(0, 5).map(first))}${kids.length > 5 ? ' and more' : ''}.${grand.length ? ` And ${some(grand.length, 'grandchild', 'grandchildren')}${greats.length ? `, and ${some(greats.length, 'great-grandchild', 'great-grandchildren')}` : ''}.` : ''}` : f.children.length ? 'No children living.' : f.age < 45 ? 'No children so far.' : 'No children.']);
  }
  const ids = [...(mate ? [mate] : []), ...(f.age < 18 || !mate && !kids.length ? folks : []), ...kids, ...(f.age < 18 || !kids.length ? sib : []), ...grand, ...greats, ...(folks.length && f.age >= 18 && (mate || kids.length) ? folks : []), ...(f.now.pet ? [f.now.pet] : [])].filter((p, i, l) => l.indexOf(p) === i).slice(0, 9).map(p => p.id);
  return { tab: over ? 'The end' : 'Right now', title: over ? `${life.fullName}, ${age(life.deathDay)}` : `${life.fullName}, ${f.age < 1 ? 'newborn' : f.age}`, small: over ? '' : `${f.home}${f.wed ? `, married to ${first(f.wed.p)}` : ''}${kids.length ? `, ${some(kids.length, 'child', 'children')}` : ''}`, lines, ...portrait(Math.min(day, life.deathDay - 1), ids), bio: 'now' };
}

const KIN = { mother: ['mother', 'mother'], father: ['father', 'father'], sibling: ['sister', 'brother'], child: ['daughter', 'son'], grandchild: ['granddaughter', 'grandson'], great_grandchild: ['great-granddaughter', 'great-grandson'], spouse: ['wife', 'husband'], partner: ['partner', 'partner'] };
const kin = p => { const k = p.role.replace(/_\d+$/, ''); return k === 'pet' ? `the ${p.species || 'pet'}` : bySex(p, ...(KIN[k] || (/mother$/.test(k) ? ['grandmother', 'grandmother'] : ['grandfather', 'grandfather']))); };
/** Who was close and is gone since `from` (not included) up to `to`: { p, day, how: 'died' | 'left' | 'lost' }. Not a partner who became the spouse, or who came back. */
export function losses(life, from, to) {
  const all = [...life.people.values()], out = [];
  for (const p of all) {
    if (/^(friend|coworker)/.test(p.role)) continue; const began = p.metOnDay ?? p.birthDay, left = p.leftOnDay != null && p.leftOnDay < p.deathDay, day = left ? p.leftOnDay : p.deathDay;
    if (!(day > from && day <= to) || began >= day || left && all.some(q => q.formerId === p.id && (q.metOnDay ?? 0) <= to)) continue;
    out.push({ p, day, how: !left ? 'died' : kind(p, 'pet') ? 'lost' : 'left' });
  }
  const brief = out.filter(x => x.how === 'left' && kind(x.p, 'partner')).sort((a, b) => (b.day - b.p.metOnDay) - (a.day - a.p.metOnDay)).slice(2);      // of many short loves, the two longest
  return out.filter(x => !brief.includes(x)).sort((a, b) => a.day - b.day);
}
/** The screens for them: one last picture together, taken while all of them were still there. Most recaps have none. */
export function goodbyes(life, from, to, H) {
  const his = life.traits.sex ? 'his' : 'her', name = life.name.first, out = [], keep = k => BIO[k][Math.floor(makeRng(life.masterSeed, 1680000 + to % 40000)() * BIO[k].length)][0];
  for (const died of [true, false]) {
    const rest = losses(life, from, to).filter(x => (x.how !== 'left') === died);
    while (rest.length) {
      const day = Math.max(0, rest[0].day - 1), group = rest.filter(x => (x.p.metOnDay ?? x.p.birthDay) <= day).slice(0, 6), lines = []; for (const x of group) rest.splice(rest.indexOf(x), 1);
      if (died) {
        const say = x => `${kind(x.p, 'pet') ? `${first(x.p)} ${kin(x.p)}` : `${his} ${kin(x.p)} ${first(x.p)}`}${x.how === 'lost' ? ', who never came home' : age(x.day - x.p.birthDay) ? `, at ${age(x.day - x.p.birthDay)}` : ''}`;
        for (let i = 0; i < group.length; i += 2) { const t = group.slice(i, i + 2).map(say); lines.push([(i / 2) % 2, i ? `And ${t.join('; and ')}.` : `${name} had to say goodbye to ${t.join('; and to ')}.`]); }
        lines.push([lines.length % 2, group.every(x => kind(x.p, 'pet')) ? keep('keepPet') : keep('keep')]);
      } else for (const [i, x] of group.entries()) {
        const n = age(x.day - (x.p.marriedOnDay ?? x.p.metOnDay)); lines.push([i % 2, `${name} and ${first(x.p)} ${kind(x.p, 'spouse') ? 'are divorced' : 'are no longer together'}, after ${n ? some(n, 'year') : 'less than a year'}.`]);
      }
      const when = [...new Set(group.map(x => H.dateOf(life, x.day).date))];
      out.push({ ...portrait(day, group.map(x => x.p.id)), tone: died ? -2 : -1, tab: died ? 'We had to say goodbye' : 'Gone separate ways', title: and(group.map(x => first(x.p))), small: group.length === 1 && to - from < 500 ? `${when[0]}` : `Age ${age(day)}`, lines, bio: 'goodbye' });
    }
  }
  return out;
}

/** The chapters that every life story has, each on the day it belongs to. `H`: { scheduleFor, sceneOfEvent, dateOf } from data.js. */
export function biography(life, day, H) {
  const f = facts(life, day), { he, his } = f, He = cap(he), name = life.name.first, out = [], ev = life.events, at = (d, id) => H.sceneOfEvent(life, d, id), r = makeRng(life.masterSeed, 1670000), one = k => BIO[k][(r() * BIO[k].length) | 0][0].replaceAll('{name}', name), [mum, dad] = f.parents, past = p => p.deathDay <= day;
  // 1. The birth
  const zero = H.scheduleFor(life, 0), cry = zero.find(e => e.sceneId === 'newborn_hold') || at(0, 'birth');
  out.push({ day: 0, tone: 2, tab: 'The first day', title: `${name} is born`, small: `${H.dateOf(life, 0).date}, ${f.born}`, entry: cry, bio: 'birth', key: -2, ids: ['birth'], lines: [[0, `${life.fullName}, born in ${f.born} on ${H.dateOf(life, 0).date}.`], [1, one('birth')]] });
  // 2. The family, once most of it is there
  const young = f.siblings.filter(p => p.birthDay > 0 && p.birthDay < 14 * YEAR), pose = Math.max(0, Math.min(day, Math.max(5 * YEAR, ...young.map(p => p.birthDay + 1.5 * YEAR)) | 0)), there = p => p.birthDay <= pose && p.deathDay > pose, older = f.siblings.filter(p => p.birthDay <= 0), later = f.siblings.filter(p => p.birthDay > 0);
  const grandpa = [...life.people.values()].filter(p => /grand(mother|father)$/.test(p.role) && there(p)), split = ev.find(e => e.id === 'parents_divorce' && e.day <= day), lost = f.parents.filter(p => p.deathDay <= day && p.deathDay < 18 * YEAR), pet = [...life.people.values()].find(p => kind(p, 'pet') && p.metOnDay <= pose && p.deathDay > pose);
  const parent = (p, w) => p && `${cap(his)} ${w} ${past(p) ? 'was' : 'is'} ${first(p)}${p.occupation ? `, ${an(job(p.occupation))}` : ''}.`;
  const fam = [[0, [parent(mum, 'mother'), parent(dad, 'father')].filter(Boolean).join(' ')]];
  const named = (l, w) => `${l.length === 1 ? an(`${w} ${bySex(l[0], 'sister', 'brother')}`) : `${n2w(l.length)} ${w} ${l.every(p => p.sex) ? 'brothers' : l.every(p => !p.sex) ? 'sisters' : 'siblings'}`}, ${and(l.map(first))}`;
  fam.push([1, !f.siblings.length ? one(f.age < 14 ? 'onlySoFar' : 'only') : `${cap(and([older.length && named(older, 'older'), later.length && named(later, 'younger')].filter(Boolean)))}.`]);
  if (lost.length) fam.push([0, `${He} lost ${his} ${bySex(lost[0], 'mother', 'father')} at ${age(lost[0].deathDay)}.`]); else if (split) fam.push([0, `The parents split up when ${he} was ${age(split.day)}.`]);
  out.push({ ...portrait(pose, [mum, dad, ...f.siblings, ...grandpa, ...(pet ? [pet] : [])].filter(there).slice(0, 9).map(p => p.id)), tab: 'The family', title: `The ${life.name.last || name} family`, small: and([mum, dad, ...f.siblings].filter(there).map(first)), lines: fam, bio: 'family', key: -1 });
  // 3. Work
  const j0 = f.jobs[0], jn = f.jobs.at(-1), fj = ev.find(e => e.id === 'first_job' && e.day <= day);
  if (j0) { const d = fj?.day ?? j0.from, names = [...new Set(f.jobs.map(j => job(j.fullTitle)))]; out.push({ day: d, tone: 1, tab: `Age ${age(d)}`, title: `First job: ${j0.fullTitle}`, small: H.dateOf(life, d).date, entry: at(d, fj ? 'first_job' : 'new_job'), bio: 'work', ids: ['first_job'], lines: [[0, `At ${age(d)}, ${he} started work as ${an(job(j0.fullTitle))}.`], [1, names.length < 2 ? one('stayed') : names.length === 2 ? `Later, ${he} became ${an(names[1])}.` : `${cap(n2w(names.length))} different jobs since. The last: ${job(jn.fullTitle)}.`]] }); }
  // 4. Everybody they married
  for (const [i, m] of f.marriages.entries()) {
    const d = m.from, long = age((m.to ?? day) - d), knew = age(d - (m.p.metOnDay ?? d)), met = [...life.people.values()].find(p => p.id === m.p.formerId)?.metOnDay ?? m.p.metOnDay, years = age(d - met);
    out.push({ day: d, tone: 2, tab: `Age ${age(d)}`, title: `${name} marries ${full(m.p)}`, small: H.dateOf(life, d).date, entry: at(d, 'marry'), bio: 'marriage', ids: ['marry'], person: m.p.id, lines: [[0, `At ${age(d)}, ${name} married ${full(m.p)}${i ? '' : years > 0 ? `, after ${some(years, 'year')} together` : ', after a very short think'}.`],
      [1, m.died ? `${long ? `${cap(some(long, 'year'))} together` : 'Not even a year'}, until ${first(m.p)} died.` : m.to != null ? `It lasted ${long ? some(long, 'year') : 'less than a year'}.` : long ? `${cap(some(long, 'year'))}, and still married.` : 'The cake is not finished yet.']] });
  }
  // 5. The children
  if (f.children.length) {
    const c = f.children, e0 = ev.find(e => e.day <= day && /^(first|subsequent)_child$/.test(e.id)), d = Math.max(0, e0?.day ?? c[0].birthDay), lead = life.people.get(e0?.e.personId) || c[0], gone = c.filter(past), adopted = ev.filter(e => e.day <= day && e.e.adopted).length;
    out.push({ day: d, tone: 2, tab: `Age ${age(d)}`, title: c.length === 1 ? `${first(lead)} arrives` : `The first of ${n2w(c.length)}: ${first(lead)}`, small: H.dateOf(life, d).date, entry: at(d, e0?.id || 'first_child'), bio: 'children', ids: ['first_child', 'subsequent_child'], lines: [[0, `${name} became a parent at ${age(d)}. ${c.length === 1 ? `One child, ${first(c[0])}` : `${cap(n2w(c.length))} children in the end: ${and(c.slice(0, 6).map(first))}`}.`.replace('in the end: ', day < 45 * YEAR ? 'so far: ' : 'in all: ')],
      [1, gone.length ? `${and(gone.map(first))} died before ${f.him}. We do not joke about that.` : adopted ? `${adopted === c.length ? (c.length === 1 ? 'Adopted' : 'All adopted') : `${cap(n2w(adopted))} of them adopted`}. The whole crew signed the card.` : one('children')]] });
  }
  // 6. What they did with the time in between: the rarest of it, with the rest in one breath
  const did = []; for (const e of ev) if (e.day <= day && RARE.has(e.id) && !did.some(x => x.id === e.id)) did.push(e);
  if (did.length > 3) {
    const by = [...did].sort((x, y) => RARE.get(x.id) - RARE.get(y.id) || x.day - y.day), top = by.find(e => at(e.day, e.id)), rest = by.filter(e => e !== top).slice(0, 3).sort((x, y) => x.day - y.day), quoted = e => `“${e.name}”`;
    if (top) out.push({ day: top.day, tone: top.tone, tab: `Age ${age(top.day)}`, title: top.headline || top.name, small: H.dateOf(life, top.day).date, entry: at(top.day, top.id), bio: 'did', ids: [top.id], lines: [[0, `${cap(n2w(did.length))} adventures so far.`.replace(' so far', day >= life.deathDay - 1 ? ' in one life' : ' so far')], [1, `My favourite episodes: ${and(rest.map(quoted))}.`]] });
  }
  // 7. What stayed: the two marks that say most, first of all one that was overcome
  const weight = m => (m.faced != null && m.faced <= day ? 3 : 0) + (m.theme ? 2 : 0) + (/lost_|grief/.test(m.id) ? 1 : 0), told = m => [/^(new_parent|held_by)$/.test(m.id) ? -5 : 0, weight(m)].reduce((a, b) => a + b), stay = [...marksOn(life, day)].sort((a, b) => told(b) - told(a) || a.day - b.day).slice(0, 2), m = stay[0];
  if (m && f.age >= 12) {
    const back = m.faced != null && m.faced <= day ? ev.find(e => e.day === m.faced && /^(face|back)_/.test(e.id)) : null, e = back || ev.find(e => e.day === m.day && e.id === m.event), two = stay[1];
    if (e) out.push({ day: e.day, tone: back ? 1 : Math.max(-1, Math.min(1, e.tone)), tab: `Age ${age(e.day)}`, title: 'What stayed', small: H.dateOf(life, e.day).date, entry: at(e.day, e.id), bio: 'stayed', ids: [e.id], lines: [[0, markText(life, m, day)], ...(two ? [[1, markText(life, two, day)]] : [])] });
  }
  // 8. The thing in the family
  const thing = (life.heirlooms || []).map(x => ({ x, h: x.history.filter(h => h.day <= day), e: ev.findLast(e => e.day <= day && e.e.thing === x.name) })).filter(y => y.e && y.h.length > 2).sort((a, b) => b.h.length - a.h.length)[0];
  if (thing) { const { x, h, e } = thing, tell = k => `${cap(k.text)}.`; out.push({ day: e.day, tone: 1, tab: `Age ${age(e.day)}`, title: x.name, small: H.dateOf(life, e.day).date, entry: at(e.day, e.id), bio: 'thing', ids: [e.id], lines: [[0, tell(h[0])], ...h.slice(1).slice(-2).map((k, i) => [(i + 1) % 2, tell(k)])] }); }
  return out;
}

// ── What is worth showing ──────────────────────────────────────────────────
// Turning points first, whatever the tone of the event says.
const WEIGHT = { marry: 12, first_child: 12, birth: 12, child_death: 13, partner_death: 12, divorce: 10, subsequent_child: 8, grandchild_born: 8, great_grandchild_born: 8, family_member_death: 7, golden_wedding: 10, silver_wedding: 7, graduation_party: 8, first_job: 7, buy_home: 7, retirement_party: 8, move_in_together: 6, engagement: 8,
  meet_partner: 7, first_kiss: 6, serious_accident: 8, cancer_diagnosis: 9, cancer_remission: 9, heart_attack: 9, stroke: 9, lifelong_dream: 11, lottery_win: 11, honeymoon: 6, parents_divorce: 8, coming_out: 8, sibling_born: 6, first_day_school: 6, first_steps: 6, first_word: 6, learn_bike: 5, breakup: 5, move_city: 5, start_business: 7, funeral: 5, sabbatical: 5, radio_glitch: 8, studio_light_falls: 8, deja_vu_day: 7 };
const counts = new WeakMap();
/** How much an event matters in this life: turning points, strong feelings, and what happened only once. */
export function weigh(life, x) {
  let c = counts.get(life); if (!c) { c = {}; for (const e of life.events) c[e.id] = (c[e.id] || 0) + 1; counts.set(life, c); }
  return (WEIGHT[x.id] ?? Math.abs(x.tone) * 2 + (/family|love/.test(x.category) ? 1 : 0)) + 3 / Math.sqrt(c[x.id]);
}
const HEAVY = /grief|ceiling|in_dark|sick|funeral|grave|hospital|^parting/;      // no jokes over these
const DULL = /sleep|wake|final_|commute|^drive|bus_|taxi|^ride|bathroom|_class|lecture|dictation|exam|meeting|^work_|^care_nap|medication|shower|brush|laundry|dishes|homework|study|toilet|nap$|chores|scroll/, OURS = /spouse|partner|child|sibling|parent|friend|pet|grand/;
/** The best ordinary moment there is: with people, out of the house, and not what every other day has. */
function moment(entries, usual, taken) {
  let best = null;
  for (const e of entries) {
    if (e.slot < 4 || taken.scenes.has(e.sceneId) || !SCENES[e.sceneId]) continue;
    const s = (DULL.test(e.sceneId) ? -8 : 0) + Math.min(3, (e.cast || []).filter(t => OURS.test(t) && !/^extra/.test(t)).length * 1.5) + (e.location.startsWith('home') ? 0 : 1.5) - (taken.places.has(e.location) ? 3 : 0) + 4 / (usual.get(e.sceneId) || 1) + Math.min(1.5, e.duration * 0.2) - e.slot * 0.001;
    if (!best || s > best.s) best = { e, s };
  }
  return best;
}
/**
 * The top of a stretch of life, best first in, then in order of time. Always `n` items if there are days enough: turning points by weight,
 * then the best ordinary moments. Nothing is left to chance. `days`: the days that were on air; `skip`: event ids that are told elsewhere.
 */
export function highlights(life, days, n, H, skip = []) {
  if (!days.length) return []; const on = new Set(days), out = [], taken = { scenes: new Set(), places: new Set() }, ids = new Set(skip), from = days[0], to = days.at(-1);
  const add = (day, entry, x) => { taken.scenes.add(entry.sceneId); taken.places.add(entry.location); out.push({ day, entry, ...x }); };
  const evs = life.events.filter(e => e.day >= from && e.day <= to && on.has(e.day) && !/premature_death|death_cap/.test(e.id)).map(e => ({ e, w: weigh(life, e) })).sort((a, b) => b.w - a.w || a.e.day - b.e.day);
  // Over many years the choice is spread out: every highlight makes its own time of life a little less urgent.
  const near = to - from > 3000 ? (to - from) / 14 : 0;
  while (out.length < n && evs.length) {
    let k = 0, top = -1e9; evs.forEach(({ e, w }, i) => { const v = w - (near ? out.filter(x => Math.abs(x.day - e.day) < near).length * 3 : 0); if (v > top) { top = v; k = i; } });
    const [{ e }] = evs.splice(k, 1); if (ids.has(e.id) || days.length > 1 && out.some(x => x.day === e.day)) continue; const s = H.sceneOfEvent(life, e.day, e.id); if (!s || taken.scenes.has(s.sceneId)) continue; ids.add(e.id); add(e.day, s, { tone: e.tone, text: e.headline || e.name, id: e.id, about: e.e?.adopted ? 'adoption' : e.id, note: e.mark || e.why || '' }); }
  if (out.length < n) {
    // Ordinary days, spread over the stretch; more of them than are needed, so that there is something to choose from.
    const free = days.filter(d => d < life.deathDay), want = Math.min(free.length, Math.max(8, (n - out.length) * 4)), look = Array.from({ length: want }, (_, i) => free[Math.floor((i + 0.5) * free.length / want)]), plan = new Map(look.map(d => [d, H.scheduleFor(life, d)])), usual = new Map();
    const sample = days.length > 1 ? [...plan.values()] : [1, 2, 3, 4, 5, 6].map(k => to - k).filter(d => d >= 0).map(d => H.scheduleFor(life, d)); for (const l of sample) for (const id of new Set(l.map(e => e.sceneId))) usual.set(id, (usual.get(id) || 0) + 1);
    while (out.length < n) {
      let top = null; for (const [d, l] of plan) { const used = out.filter(x => x.day === d).length, m = moment(l, usual, taken); if (!m) continue; const s = m.s - used * (days.length >= n ? 6 : 1); if (!top || s > top.s) top = { s, d, e: m.e }; }
      if (!top) break; const sad = HEAVY.test(top.e.sceneId); add(top.d, top.e, { tone: sad ? -1 : 0, text: top.e.label, plain: !sad });
    }
  }
  return out.sort((a, b) => a.day - b.day || a.entry.slot - b.entry.slot);
}
export { EVENT_INFO };
