// cast-list.js — who is who in the picture: a name, what they are to the star, and for how long.
import { ageAt, esc, eventScenes, YEAR } from './data.js';
import { origin } from '../render/town.js';
import { tieWhy, markText } from '../stories.js';

/** Role → [for a woman, for a man]. */
const KIN = {
  mother: ['mother', 'mother'], father: ['father', 'father'], child: ['daughter', 'son'], sibling: ['sister', 'brother'],
  grandchild: ['granddaughter', 'grandson'], great_grandchild: ['great-granddaughter', 'great-grandson'],
  spouse: ['wife', 'husband'], partner: ['girlfriend', 'boyfriend'], coworker: ['colleague', 'colleague'],
  adult: ['passer-by', 'passer-by'], elder: ['older passer-by', 'older passer-by'], teen: ['teenager', 'teenager'], child_extra: ['child', 'child'],
};
const MET_AT = { school: 'from school', university: 'from university', work: 'from work' };
const PUBLIC_POSTS = /^(nurse|doctor|police|firefighter|paramedic)$/;
const yearsSince = (day, since) => Math.floor((day - since) / YEAR), plural = n => `${n} year${n > 1 ? 's' : ''}`;

/** Role without its number and side: 'maternal_grandmother' → { role, side, bare: 'grandmother' }. */
function partsOf(actor) {
  const role = String(actor.role || '').replace(/_\d+$/, ''), side = role.match(/^(maternal|paternal)_/)?.[1];
  return { role, side, bare: role.replace(/^(maternal|paternal)_/, '') };
}
function wordFor(actor, person, bare) {
  if (actor.role === 'star') return 'the star';
  if (actor.pet) return person?.species || 'pet';
  return KIN[bare]?.[+!!(person ? person.sex : actor.male)] ?? bare.replace(/_/g, ' ');
}
/** Somebody from the background: what they do here, and whether we have seen them before. '' for everybody else. */
function backgroundRole(actor, { role }, word, { day, his, place }) {
  const years = actor.since != null ? yearsSince(day, actor.since) : 0;
  return {
    staff: `${word}${place && !PUBLIC_POSTS.test(role) ? ` at ${place}` : ''}${years >= 1 ? `, for ${plural(years)}` : ''}`,
    colleague: `${his} colleague`, boss: `${his} boss`, classmate: day / YEAR < 19 ? 'classmate' : 'fellow student',
    regular: 'often here', passer: 'lives in town', stranger: /^(adult|elder|teen)$/.test(role) ? 'passer-by' : word,
    'old friend': `once ${his} friend`, 'old colleague': `once ${his} colleague`, ex: `${his} ex`,
  }[actor.kind] || '';
}
/** "34, his sister, mother's side, married 5 years" */
function relationOf(actor, person, { side, bare }, word, { day, his }) {
  if (actor.role === 'star') return `${ageAt(day)}, the star`;
  const age = person?.birthDay != null && !actor.pet ? yearsSince(day, person.birthDay) : null, out = [];
  if (age != null) out.push(age < 1 ? 'baby' : age);
  const owner = person ? (actor.pet ? 'the ' : `${his} `) : '';
  out.push(`${owner}${word}${side ? `, ${side === 'maternal' ? 'mother' : 'father'}'s side` : ''}`);
  if (person && /^(friend|coworker|partner|spouse)$/.test(bare)) {
    const married = person.marriedOnDay != null && person.marriedOnDay <= day, since = married ? person.marriedOnDay : person.metOnDay;
    const years = since != null ? yearsSince(day, since) : 0;
    if (years >= 1) out.push(`${married ? 'married' : 'for'} ${plural(years)}`);
  }
  return out.join(', ');
}
function metWhere(life, actor, person) {
  return person && /^friend/.test(person.role) && actor.kind == null && person.metOnDay > 1000 ? MET_AT[origin(life, person)] : '';
}
const fullName = (actor, person, first) => {
  if (actor.role === 'star') return first;
  if (!person || actor.pet) return actor.name || '';
  return String(person.name?.first ? `${person.name.first} ${person.name.last ?? ''}` : person.name);
};

/** Everybody in the picture, each once: [{ name, line, n, extra? }]. `info`: director.info(). */
export function castOf(life, info) {
  const day = info.day ?? 0, scene = { day, his: life.traits.sex ? 'his' : 'her', place: info.place }, seen = new Map();
  for (const actor of info.cast || []) {
    if (actor.role === 'crew') continue;
    const person = actor.id ? life.people.get(actor.id) : null, parts = partsOf(actor), word = wordFor(actor, person, parts.bare);
    const background = backgroundRole(actor, parts, word, scene);
    if (background) {
      seen.set(actor.full + background, { name: actor.full, line: `${Math.floor(actor.age ?? 0)}, ${background}`, n: 1, extra: !/^(colleague|boss|classmate)/.test(actor.kind) });
      continue;
    }
    const key = actor.name ? actor.id || actor.name : word;
    if (seen.has(key)) { seen.get(key).n++; continue; }
    const line = [relationOf(actor, person, parts, word, scene), metWhere(life, actor, person), person && tieWhy(person, day)?.words].filter(Boolean).join(', ');
    seen.set(key, { name: fullName(actor, person, life.name.first), line, n: 1 });
  }
  return [...seen.values()];
}
/** Why this is happening, when the life knows: a cause of today's event, or what the star is thinking of. */
export function whyNow(life, info, entry) {
  const day = info.day ?? 0, event = life.events.find(x => x.day === day && (x.why || x.mark) && eventScenes(x.id).has(info.sceneId));
  if (event) return event.why || event.mark;
  const mark = entry?.mark && entry.sceneId === info.sceneId && life.marks.find(m => m.id === entry.mark);
  return mark ? markText(life, mark, day) : '';
}
export function castHtml(life, info, entry) {
  const all = castOf(life, info), named = all.filter(x => x.name), nameless = all.filter(x => !x.name), why = whyNow(life, info, entry);
  const list = people => `<ul>${people.map(x => `<li><b>${esc(x.name.trim())}</b><span>${esc(x.line)}</span></li>`).join('')}</ul>`, around = named.filter(x => x.extra);
  return `<h2>In this scene</h2>${list(named.filter(x => !x.extra))}`
    + (around.length ? `<h2>Around them</h2>${list(around)}` : '')
    + (nameless.length ? `<p>Extras: ${esc(nameless.map(x => x.n > 1 ? `${x.line} ×${x.n}` : x.line).join(', '))}</p>` : '')
    + (why ? `<h2>Why</h2><p>${esc(why)}</p>` : '');
}
