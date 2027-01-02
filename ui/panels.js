// panels.js — the programme guide: today, life log, people, numbers, awards, and the desk (settings).
import { scheduleFor, dateOf, slotToTime, stateOn, jobOn, series, statGroups, awards, chapters, ageAt, num, esc, cap, nameOf, YEAR, makeRng, forecast, belongings, mealOn, placeOn } from './data.js';
import * as Life from '../life.js';
import { marksOn, markText, tieWhy } from '../stories.js';
import { specForPerson } from '../render/characters.js';
import { isAround, isAlive, setIds, seasonOf } from '../render/director.js';

export const TABS = [['today', 'Today'], ['log', 'Life log'], ['people', 'People'], ['things', 'Things'], ['numbers', 'Numbers'], ['awards', 'Awards'], ['desk', 'Desk']];
const SEASON = ['winter', 'spring', 'summer', 'autumn'];
const meter = (label, v, c) => `<div class="meter" style="--v:${Math.max(0, Math.min(100, v))};--c:${c}"><span>${label}<b>${Math.round(v)}</b></span><i></i></div>`;
const facts = rows => `<dl class="facts-list">${rows.filter(r => r[1] !== '' && r[1] != null && r[1] !== false).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;

function occupation(s, age) {
  if (age < 3) return 'Baby'; if (age < 5) return 'At home'; if (s.eduStage >= 1 && s.eduStage <= 3 && age < 19) return ['', 'Kindergarten', 'Primary school', 'Secondary school'][s.eduStage];
  if (s.inCollege) return 'College student'; if (s.retired) return 'Retired';
  if (s.employed) return ['', 'Junior', 'Experienced', 'Senior', 'Head of'][s.jobTier] + ' ' + ({ service: 'service job', professional: 'professional', trade: 'trade work', creative: 'creative' }[Life.JOB_CATEGORIES[s.jobCategory]] || 'employee');
  return 'Between jobs';
}
function love(s) { return s.married ? 'Married' : s.inRelationship ? 'In a relationship' : s.widowed ? 'Widowed' : s.everDivorced ? 'Divorced' : 'Single'; }

function today(ctx) {
  const { life, player } = ctx, d = player.day, s = stateOn(life, d), age = ageAt(d), list = scheduleFor(life, d), ev = life.events.filter(e => e.day === d);
  const w = forecast(life, d), own = belongings(life, d), se = SEASON[seasonOf(life.masterSeed, d)], cal = dateOf(life, d);
  return head(life.fullName, `${cal.name} ${cal.date}, age ${age}. ${cal.birthday ? 'Birthday. ' : ''}${cal.holiday ? cal.holiday + '. ' : ''}${cap(se)}.`) +
    weatherBox(w) +
    (ev.length ? `<h3>Today's story</h3><ul class="log">${ev.map(logRow).join('')}</ul>` : '') +
    (player.speed === 'live' ? `<p class="nownext"><b>Now</b> ${esc(list[player.i]?.label)}${list[player.i + 1] ? `, until ${slotToTime(list[player.i + 1].slot)}<br><b>Next</b> ${esc(list[player.i + 1].label)}` : ', until 06:00'}</p><p class="empty">Live: their clock is your clock. Every morning at 06:00, ten of their days have gone by.</p>` : '') +
    `<h3>Schedule</h3><ol class="sched">${list.map((e, i) => `<li><button data-slot="${e.slot}" class="${i === player.i ? 'now' : player.speed === 'live' && i < player.i ? 'past' : ''}" ${i === player.i ? 'aria-current="time"' : ''}><time>${slotToTime(e.slot)}</time><span>${esc(e.label)}<small>${esc(whereAndWhat(life, d, e))}</small></span></button></li>`).join('')}</ol>` +
    `<h3>State of the star</h3><div class="meters">${[['Happiness', s.happiness, '#f3d58a'], ['Health', s.health, '#a6bf92'], ['Stress', s.stress, '#e8745c'], ['Loneliness', s.loneliness, '#dba0a7'], ['Fitness', s.fitness, '#a6bf92'], ['Wealth', s.wealthLevel, '#9cc9dd'], ['Knowledge', s.knowledge, '#9cc9dd'], ['Creativity', s.creativity, '#f3d58a'], ['Fame', s.fame, '#f3d58a'], ['Karma', s.karma, '#a6bf92']].filter(m => m[1] !== undefined).map(m => meter(...m)).join('')}</div>` +
    facts([['Occupation', s.employed && jobOn(life, d)?.fullTitle || occupation(s, age)], ['Love', age >= 14 ? love(s) : ''], ['Home', s.housing !== undefined ? cap(Life.HOUSING[s.housing] || '') : ''], ['Hobby', hobbyLine(s.hobby, s.hobbySkill)], ['Also', hobbyLine(s.hobby2)], ['Drives', own.cars[0] ? `${own.cars[0].name}, ${own.cars[0].type}` : ''], ['Cooking', age >= 10 && s.cooking != null ? level(s.cooking) : ''], ['Debt', s.debtLevel > 1 ? Math.round(s.debtLevel) + ' of 100' : ''], ['Living with', [s.chronicDisease && 'chronic disease', s.disabled && 'disability', s.addiction && 'addiction', s.sick && 'a fever'].filter(Boolean).join(', ')]]);
}
const level = v => ['hopeless', 'beginner', 'getting there', 'good', 'very good', 'masterly'][Math.min(5, Math.floor(v / 17))];
const hobbyLine = (i, skill) => i ? cap((Life.HOBBY_INFO?.[i]?.name || Life.HOBBIES[i]).replace(/_/g, ' ')) + (skill != null ? `, ${level(skill)}` : '') : '';
const clock = h => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`;
const weatherBox = w => `<div class="weather"><p><b>${Math.round(w.lo)}° to ${Math.round(w.hi)}°</b> ${esc(w.headline)}</p><ol>${w.hours.map(x => `<li title="${esc(x.text)}"><small>${String(x.h).padStart(2, '0')}</small><span aria-label="${esc(x.text)}">${x.icon}</span><small>${Math.round(x.temp)}°</small></li>`).join('')}</ol><small>${esc(w.climate)} climate. Sun ${clock(w.sun.rise)} to ${clock(w.sun.set)}.</small></div>`;
const whereAndWhat = (life, d, e) => { const m = mealOn(life, d, e), at = e.location.startsWith('home') ? null : placeOn(life, d, e.location); return [at?.name || place(e.location), m?.name].filter(Boolean).join(' · '); };
const goalsOn = (life, d) => (life.goals || []).filter(g => g.setDay <= d).map(g => [`${g.icon} ${g.name}`, g.doneDay != null && g.doneDay <= d ? `done at ${ageAt(g.doneDay)}` : g.droppedDay != null && g.droppedDay <= d ? 'given up' : 'still trying']);
/** What this life has gathered: goals, home, vehicles, things on the shelf. */
function things(ctx) {
  const { life, player } = ctx, d = player.day, o = belongings(life, d), goals = goalsOn(life, d), q = life.quirks || [];
  return head('Things', `What ${life.name.first} has, wants and keeps`) +
    (goals.length ? `<h3>Goals</h3>${facts(goals)}` : '') + (q.length && d > 1000 ? `<h3>Known for</h3><ul class="plain">${q.map(x => `<li>${esc(x.name)}</li>`).join('')}</ul>` : '') +
    (o.home ? `<h3>Home</h3>${facts([['Style', cap(String(o.home.style || '').replace(/_/g, ' '))], ['Town', o.home.town], ['Since age', ageAt(o.home.sinceDay)]])}` : '') +
    (o.cars.length ? `<h3>Vehicles</h3><ul class="plain">${o.cars.map(c => `<li><i class="dot" style="background:${hex(c.color)}"></i>${esc(c.name)}<small>${esc(cap(c.type))}, since age ${ageAt(c.sinceDay)}${c.wear > 0.7 ? ', falling apart' : c.wear > 0.4 ? ', well used' : ''}</small></li>`).join('')}</ul>` : '') +
    (o.taste ? `<h3>Taste</h3>${facts([['Favourite', cap(String(o.taste.favouriteName || o.taste.favourite).replace(/_/g, ' '))], ['Kitchen', cap(o.taste.cuisine)], ['Never', cap(o.taste.hates)], ['Drinks', cap(o.taste.drink)]])}` : '') +
    (marksOn(life, d).length ? `<h3>Never forgotten</h3><ul class="plain">${[...marksOn(life, d)].reverse().map(m => `<li>${esc(markText(life, m, d))}<small>age ${ageAt(m.day)}${m.faced != null && m.faced <= d ? `, got over it at ${ageAt(m.faced)}` : ''}</small></li>`).join('')}</ul>` : '') +
    (life.heirlooms || []).filter(x => x.history[0].day <= d).map(x => `<h3>${esc(x.name)}</h3><ul class="plain">${x.history.filter(h => h.day <= d).map(h => `<li>${esc(cap(h.text))}<small>${h.day < 0 ? `${Math.round(-h.day / YEAR)} years before the show` : `age ${ageAt(h.day)}`}</small></li>`).join('')}</ul>`).join('') +
    `<h3>On the shelf</h3>` + (o.keepsakes.length ? `<ul class="plain">${o.keepsakes.map(k => `<li>${esc(k.label)}<small>age ${ageAt(k.day)}</small></li>`).join('')}</ul>` : '<p class="empty">Nothing worth dusting yet.</p>');
}
const place = l => ({ home: 'Home', transit: 'Bus', venue: 'Function room', 'show/control_room': 'Control room', 'show/edge': 'The edge of the set' }[l] || cap(l.split('/').pop().replace(/_/g, ' ')) + (l.startsWith('home/') ? ', home' : l.startsWith('school/') ? ', school' : l.startsWith('university/') ? ', campus' : ''));
const head = (h, p) => `<header><div><h2>${esc(h)}</h2>${p ? `<p>${esc(p)}</p>` : ''}</div><button class="x" data-close aria-label="Close panel">×</button></header>`;
const logRow = e => `<li><button data-ev="${e.i}"><span class="ic" aria-hidden="true">${e.icon}</span><span>${esc(e.headline || e.name)}<small>${esc(e.name)}, age ${ageAt(e.day)}, day ${num(e.day)}</small>${e.why ? `<small>${esc(e.why)}</small>` : ''}${e.mark ? `<small><b>Stays:</b> ${esc(e.mark)}</small>` : ''}</span></button></li>`;

const DULL = new Set(['illness_recovery', 'health_recovery_boost', 'injury_minor', 'illness_acute', 'gain_friend', 'lose_friend']);
function log(ctx) {
  const { life, player } = ctx, seen = life.events.filter(e => e.day <= player.day), list = ctx.allLog ? seen : seen.filter(e => !DULL.has(e.id)); let out = '', ch = null;
  for (const e of [...list].reverse().slice(0, 400)) { const c = chapters(life).findLast(c => c.fromDay <= e.day); if (c !== ch) { out += `${ch ? '</ul>' : ''}<h3>${esc(c?.title || '')}</h3><ul class="log">`; ch = c; } out += logRow(e); }
  return head('Life log', `${num(seen.length)} events so far, newest first`) + `<label class="switch">Include small moments<input type="checkbox" data-all ${ctx.allLog ? 'checked' : ''}></label>` + (out ? out + '</ul>' : '<p class="empty">Nothing has happened yet. Give it a day.</p>');
}

const hex = c => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
const BG = ['#4d6d92', '#6f8b57', '#c97b5a', '#6d4a5e', '#4f8f8f', '#c98a3c'];
function avatar(p, day, life) {           // a tiny flat portrait, drawn from the same spec as the 3D figure
  const bg = BG[(makeRng(p.seed >>> 0, 77)() * 6) | 0], open = `<svg class="avatar" viewBox="0 0 34 34" aria-hidden="true"><rect width="34" height="34" rx="7" fill="${bg}"/>`;
  if (p.species) return `${open}<path d="M9 9l5 5h6l5-5v13l-5 6h-6l-5-6z" fill="#e8d3ae"/><path d="M13 18h2v2h-2zM19 18h2v2h-2zM15.5 23h3l-1.5 2z" fill="#33302f"/></svg>`;
  let s = {}; try { s = specForPerson(p, Math.min(day, p.deathDay - 1), { masterSeed: life.masterSeed, people: life.people }); } catch { /* plain portrait */ }
  const skin = hex(s.skin ?? 0xd9a27a), hair = hex(s.hair?.color ?? 0x5b4232), bald = /bald/.test(s.hair?.style || '');
  return `${open}${p.sex ? '' : `<rect x="8" y="9" width="18" height="17" rx="2" fill="${hair}"/>`}<rect x="11" y="24" width="12" height="4" fill="${skin}"/><rect x="7" y="28" width="20" height="6" fill="${hex(s.outfit?.tc ?? 0xf2e8d5)}"/><rect x="10" y="10" width="14" height="15" rx="2" fill="${skin}"/>` +
    (bald ? `<path d="M9 12h2v7H9zM23 12h2v7h-2z" fill="${hair}"/>` : `<rect x="9" y="7" width="16" height="6" rx="1.5" fill="${hair}"/>`) + (s.beard ? `<rect x="12" y="21" width="10" height="${s.beard === 'full' ? 4 : 1.6}" fill="${hair}"/>` : '') +
    `<path d="M13 17h2v2h-2zM19 17h2v2h-2z" fill="#262228"/>${s.glasses ? '<path d="M11.5 15.7h5v4.6h-5zM17.5 15.7h5v4.6h-5z" fill="none" stroke="#262228" stroke-width=".9"/>' : ''}</svg>`;
}
const roleName = p => { const r = (p.role || p.id).replace(/_\d+$/, ''); return { maternal_grandmother: 'Grandmother, mother\'s side', maternal_grandfather: 'Grandfather, mother\'s side', paternal_grandmother: 'Grandmother, father\'s side', paternal_grandfather: 'Grandfather, father\'s side', child: p.sex ? 'Son' : 'Daughter', sibling: p.sex ? 'Brother' : 'Sister', spouse: p.sex ? 'Husband' : 'Wife', grandchild: p.sex ? 'Grandson' : 'Granddaughter', pet: cap(p.species || 'pet') }[r] || cap(r.replace(/_/g, ' ')); };
function people(ctx) {
  const { life, player } = ctx, d = player.day, G = { Family: [], Love: [], Friends: [], Pets: [], 'At work': [] };
  for (const p of life.people.values()) {
    const since = p.metOnDay ?? p.marriedOnDay ?? p.birthDay; if (since > d) continue;
    if (p.marriedAs && life.people.get(p.marriedAs)?.marriedOnDay <= d) continue;      // same person, now listed as spouse
    const r = p.role || p.id, g = /^(spouse|partner)/.test(r) ? 'Love' : /^friend/.test(r) ? 'Friends' : /^pet/.test(r) ? 'Pets' : /^(coworker|rival|mentor)/.test(r) ? 'At work' : 'Family';
    G[g].push(p);
  }
  const row = p => {
    const alive = isAlive(p, d), here = isAround(p, d), age = Math.max(0, Math.floor((Math.min(d, p.deathDay) - p.birthDay) / YEAR));
    const left = p.leftOnDay != null && d >= p.leftOnDay ? (/^spouse/.test(p.id) ? 'former ' + roleName(p).toLowerCase() : 'former partner') : null;
    const lost = p.lostOnDay != null && d >= p.lostOnDay ? { quarrel: 'not speaking', drifted: 'drifted apart', moved: 'moved away', death: '' }[p.lostCause] ?? 'lost touch' : null;
    return `<li class="${here ? '' : 'gone'}">${avatar(p, d, life)}<span><b>${esc(nameOf(p) || roleName(p))}</b><small>${esc([left ? cap(left) : roleName(p), age >= 20 && p.occupation, lost, here && tieWhy(p, d)?.words].filter(Boolean).join(', '))}</small></span><span class="age">${alive ? age : `died at ${age}`}</span></li>`;
  };
  const alive = [...life.people.values()].filter(p => isAround(p, d) && !/^pet/.test(p.id)).length;
  return head('People', `${alive} in ${life.traits.sex ? 'his' : 'her'} life today`) + Object.entries(G).filter(g => g[1].length).map(([t, list]) =>
    `<h3>${t}</h3><ul class="people">${list.sort((a, b) => isAround(b, d) - isAround(a, d) || a.birthDay - b.birthDay).map(row).join('')}</ul>`).join('');
}
function numbers(ctx) {
  const { life, player } = ctx, d = player.day, ss = series(life), t = life.traits, f = Math.min(1, d / (life.deathDay || 1)) * 100;
  const spark = `<svg class="spark" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="${ss.map(s => s.label).join(', ')} over the whole life">${ss.map(s => `<polyline fill="none" stroke="${s.color}" stroke-width="1.6" vector-effect="non-scaling-stroke" points="${s.points.map((v, i) => `${(i / (s.points.length - 1) * 100).toFixed(1)},${(95 - v * 0.9).toFixed(1)}`).join(' ')}"/>`).join('')}<line x1="${f}" x2="${f}" y1="0" y2="100" stroke="#f2e8d5" stroke-width="1" vector-effect="non-scaling-stroke"/></svg><div class="keys">${ss.map(s => `<span><i style="background:${s.color}"></i>${s.label}</span>`).join('')}</div>`;
  return head('Numbers', `Everything counted up to day ${num(d)}`) + `<h3>The whole run</h3>${spark}` +
    `<h3>Born with</h3><div class="meters">${[['Introversion', t.introversion, '#dba0a7'], ['Ambition', t.ambition, '#f3d58a'], ['Resilience', t.resilience, '#a6bf92'], ['Constitution', t.baseHealth, '#9cc9dd'], ...Object.entries(t).filter(([k, v]) => !['sex', 'introversion', 'ambition', 'resilience', 'baseHealth'].includes(k) && typeof v === 'number' && v >= 0 && v <= 1).map(([k, v]) => [cap(k.replace(/([A-Z])/g, ' $1').toLowerCase()), v, '#9cc9dd'])].map(([l, v, c]) => meter(l, v * 100, c)).join('')}</div>` +
    statGroups(life, d).map(g => { const on = g.items.filter(i => i.raw && i.raw !== '0'), off = g.items.length - on.length; return `<h3>${esc(g.title)}${off ? `<small>${off} not yet</small>` : ''}</h3>${facts(on.map(i => [i.label, i.value]))}`; }).join('');
}
function honours(ctx) {
  const { life, player } = ctx, list = awards(life, player.day), got = list.filter(a => a.earned).sort((a, b) => (b.day ?? 0) - (a.day ?? 0)), rest = list.filter(a => !a.earned);
  const row = a => `<li class="${a.earned ? '' : 'locked'}"><span class="ic" aria-hidden="true">${a.icon || '🏅'}</span><span>${esc(a.title)}<small>${esc(a.desc)}${a.earned && a.day != null ? `, age ${ageAt(a.day)}` : ''}</small></span></li>`;
  return head('Awards', `${got.length} of ${list.length}`) + (got.length ? `<ul class="awards">${got.map(row).join('')}</ul>` : '<p class="empty">No awards yet.</p>') + (rest.length ? `<h3>Not yet</h3><ul class="awards">${rest.map(row).join('')}</ul>` : '');
}
function desk(ctx) {
  const i = ctx.director.info(), F = ctx.force, sel = (id, list, v) => `<select id="${id}"><option value="">As broadcast</option>${list.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  const sl = (id, label, max, v, step = 1) => `<div class="field"><label for="${id}">${label}</label><input type="range" id="${id}" min="0" max="${max}" step="${step}" value="${v}"><output>${F[id.slice(2)] ?? 'auto'}</output></div>`;
  return head('Desk', `Seed ${ctx.life.masterSeed}`) + `<h3>Another life</h3><button class="btn primary" data-new>Tune in to another life</button>
    <form class="field" data-seed><label class="sr" for="seed">Seed number or any word</label><input id="seed" type="text" maxlength="40" placeholder="Seed number or any word"><button class="btn">Go</button></form>
    <h3>This moment</h3><button class="btn" data-share>Copy a link to this scene</button>
    <h3>Sound</h3>${[['music', 'Music'], ['room', 'The place'], ['voice', 'Voices']].map(([k, l]) => `<div class="field"><label for="v-${k}">${l}</label><input type="range" id="v-${k}" data-vol="${k}" min="0" max="100" value="${ctx.audio.level[k]}"><output>${ctx.audio.level[k]}</output></div>`).join('')}
    <h3>Picture</h3><label class="switch">Low quality, for slow machines<input type="checkbox" data-low ${ctx.director.low ? 'checked' : ''}></label>
    <h3>Keys</h3>${[['Space', 'Pause or play'], ['← →', 'Previous or next day'], ['↓', 'Next scene'], ['N', 'Next milestone'], ['Shift N', 'Previous milestone'], ['0', 'Live, in real time'], ['1 2 3', 'Speed'], ['C', 'Next camera'], ['M', 'Sound on or off'], ['F', 'Full screen'], ['R', 'Another life'], ['Esc', 'Close panel']].map(([k, v]) => `<div class="switch"><span>${v}</span><kbd>${k}</kbd></div>`).join('')}
    <details id="debug" ${ctx.debugOpen ? 'open' : ''}><summary>Scene debug</summary>
      <div class="field"><label for="f-loc">Location</label>${sel('f-loc', setIds(), F.loc)}</div><div class="field"><label for="f-weather">Weather</label>${sel('f-weather', ['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog'], F.weather)}</div>
      ${sl('f-hour', 'Hour', 23.5, F.hour ?? i.hour ?? 12, 0.5)}${sl('f-age', 'Age', ageAt(ctx.life.deathDay), F.age ?? ageAt(ctx.player.day))}
      <button class="btn" data-clear>Back to the broadcast</button><pre>${esc(JSON.stringify(i, null, 1))}</pre></details>`;
}
export const RENDER = { today, log, people, things, numbers, awards: honours, desk };
