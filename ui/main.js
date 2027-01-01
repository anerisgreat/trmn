// main.js — boots the channel and wires picture, clock, desk and programme guide together.
import { Director, loadStage, isAround } from '../render/director.js';
import { makeLife, castLife, eventScenes, dateOf, milestones, ageAt, num, esc, slotToTime, epitaph, statGroups, awards, getDay, stateOn, scheduleFor, makeRng, YEAR, placeOn, mealOn, skyAt, hourOf, HOBBIES, firstOf, climateOf } from './data.js';
import { Player } from './player.js';
import { makeTimeline } from './timeline.js';
import { TABS, RENDER } from './panels.js';
import { initTalk } from './talk.js';
import { starNow, channelAt, slotNow, channelNo } from './live.js';
import { makeCaptions } from './captions.js';
import { origin } from '../render/town.js';
import { makeBroadcast } from './broadcast.js';
import { begun, latest } from '../seasons.js';
import { makeAudio } from './audio.js';

const $ = id => document.getElementById(id);
const store = { get: k => { try { return localStorage.getItem('trmn.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('trmn.' + k, v); } catch { /* private mode */ } } };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const app = $('app'), panel = $('panel');
let life = null, tab = null, shownEntry = null;
// Ways to watch: 'watch' (a name's channel, live, hardly any controls), 'recap' (the hosts look back), 'retro' (a finished life with controls)
// and 'dev' (?dev in the address: everything). 'gate' asks for a name.
const DEV = new URLSearchParams(location.search).has('dev') || new URLSearchParams(location.hash.slice(1)).has('dev'), LOCAL = /^(localhost|127\.|\[::1\])/.test(location.hostname);
let mode = ''; const setMode = m => { mode = app.dataset.mode = m; $('gate').hidden = m !== 'gate'; };
const force = {};                                     // debug overrides: loc, hour, weather, age

// ── Address: #seed=1&day=9000&slot=20&pause=1 (also accepted as ?query) ────
function readAddress() {
  const q = new URLSearchParams(location.hash.slice(1) || location.search), n = k => q.has(k) && q.get(k) !== '' && Number.isFinite(+q.get(k)) ? +q.get(k) : undefined;
  return { name: q.get('name') || '', season: n('season'), seed: q.get('seed') ? toSeed(q.get('seed')) : undefined, day: n('day'), slot: n('slot'), pause: q.get('pause') === '1', tab: q.get('tab'), speed: q.get('speed'), low: q.get('low') === '1', loc: q.get('loc'), hour: n('hour'), weather: q.get('weather'), cam: n('cam'), end: q.get('end') === '1', at: Date.parse(q.get('at')) || 0 };
}
function toSeed(s) { s = String(s).trim(); if (/^\d+$/.test(s)) return Number(s) >>> 0; let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; }
const nowSeed = () => (Date.now() / 1000) | 0;

// ── Picture ────────────────────────────────────────────────────────────────
let director;
try { director = new Director($('c'), { still }); } catch (e) { $('splash').innerHTML = '<p>This broadcast needs WebGL 2.</p>'; throw e; }
const audio = makeAudio({ store, onSong: s => nowPlaying(s) }); let tone = 0, airedEvent = '';
new ResizeObserver(() => director.resize()).observe($('stage'));
director.onCamera = (name, i, n) => { $('cam').textContent = `CAM ${String(i + 1).padStart(2, '0')}  ${name}`; $('cam').setAttribute('aria-label', `Camera ${i + 1} of ${n}, ${name}. Next camera`); };
director.onStage = i => { $('c').setAttribute('aria-label', `${i.camera ? '' : 'Test card. '}${$('scene-label').textContent}, ${i.location?.replace(/[/_]/g, ' ')}`); sceneSound(i); };
director.onTurn = (who, main) => mode === 'recap' ? undefined : captions.turn(main) ?? audio.turn(who, main);      // during a recap the hosts talk over the pictures
/** A small label when a song begins, as on the music channels: its name and who plays it. */
function nowPlaying(s) { const el = $('song'); if (mode === 'recap' || mode === 'gate' || !s || !audio.on || !audio.level.music) return; el.innerHTML = `<i>♪</i><b>${esc(s.title)}</b><span>${esc(s.band)}</span>`; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
/** Who is who in the picture: a name, what they are to the star, and for how long. */
function roll() {
  const el = $('cast'); if (el.hidden || !life) return; const i = director.info(), first = life.name.first, day = i.day ?? 0, seen = new Map(), his = life.traits.sex ? 'his' : 'her';
  for (const a of i.cast || []) {
    if (a.role === 'crew') continue; const p = a.id && life.people.get(a.id), role = String(a.role || '').replace(/_\d+$/, ''), side = role.match(/^(maternal|paternal)_/)?.[1], bare = role.replace(/^(maternal|paternal)_/, ''), n = p?.birthDay != null ? Math.floor((day - p.birthDay) / 365.25) : null;
    const word = a.role === 'star' ? 'the star' : a.pet ? p?.species || 'pet' : KIN[bare]?.[+!!(p ? p.sex : a.male)] ?? bare.replace(/_/g, ' '), met = /^(friend|coworker|partner|spouse)$/.test(bare) ? p?.marriedOnDay != null && p.marriedOnDay <= day ? ['married', p.marriedOnDay] : p?.metOnDay != null ? ['since', p.metOnDay] : null : null, yrs = met ? Math.floor((day - met[1]) / 365.25) : 0;
    const line = a.role === 'star' ? `${ageAt(day)}, the star` : [n != null && !a.pet ? (n < 1 ? 'baby' : n) : '', `${p ? (a.pet ? 'the ' : his + ' ') : ''}${word}${side ? `, ${side === 'maternal' ? 'mother' : 'father'}'s side` : ''}`, met && yrs >= 1 ? `${met[0] === 'married' ? 'married' : 'for'} ${yrs} year${yrs > 1 ? 's' : ''}` : ''].filter(x => x !== '').join(', ');
    // The background: what they do here, and whether we have seen them before.
    const met2 = a.since != null ? Math.floor((day - a.since) / 365.25) : 0, his2 = his, where = p && /^friend/.test(p.role) && a.kind == null && life.people.get(p.id).metOnDay > 1000 ? { school: 'from school', university: 'from university', work: 'from work' }[origin(life, p)] : '';
    const sort = { staff: `${word}${i.place && !/^(nurse|doctor|police|firefighter|paramedic)$/.test(role) ? ` at ${i.place}` : ''}${met2 >= 1 ? `, for ${met2} year${met2 > 1 ? 's' : ''}` : ''}`, colleague: `${his2} colleague`, boss: `${his2} boss`, classmate: A(day) < 19 ? 'classmate' : 'fellow student', regular: 'often here', passer: 'lives in town', stranger: /^(adult|elder|teen)$/.test(role) ? 'passer-by' : word, 'old friend': `once ${his2} friend`, 'old colleague': `once ${his2} colleague`, ex: `${his2} ex` }[a.kind];
    if (sort) { const k = a.full + sort; seen.set(k, { name: a.full, line: [Math.floor(a.age ?? 0), sort].join(', '), n: 1, extra: !/^(colleague|boss|classmate)/.test(a.kind) }); continue; }
    const key = a.name ? a.id || a.name : word; if (seen.has(key)) seen.get(key).n++; else seen.set(key, { name: a.role === 'star' ? first : p && !a.pet ? String(p.name?.first ? `${p.name.first} ${p.name.last ?? ''}` : p.name) : a.name || '', line: where ? `${line}, ${where}` : line, n: 1 });
  }
  const list = [...seen.values()], known = list.filter(x => x.name && !x.extra), around = list.filter(x => x.name && x.extra), rest = list.filter(x => !x.name), li = x => `<li><b>${esc(x.name.trim())}</b><span>${esc(x.line)}</span></li>`;
  el.innerHTML = `<h2>In this scene</h2><ul>${known.map(li).join('')}</ul>${around.length ? `<h2>Around them</h2><ul>${around.map(li).join('')}</ul>` : ''}${rest.length ? `<p>Extras: ${esc(rest.map(x => x.n > 1 ? `${x.line} ×${x.n}` : x.line).join(', '))}</p>` : ''}`;
}
const A = day => day / 365.25, KIN = { mother: ['mother', 'mother'], father: ['father', 'father'], child: ['daughter', 'son'], sibling: ['sister', 'brother'], grandchild: ['granddaughter', 'grandson'], great_grandchild: ['great-granddaughter', 'great-grandson'], spouse: ['wife', 'husband'], partner: ['girlfriend', 'boyfriend'], coworker: ['colleague', 'colleague'], adult: ['passer-by', 'passer-by'], elder: ['older passer-by', 'older passer-by'], teen: ['teenager', 'teenager'], child_extra: ['child', 'child'] };
director.onSnow = v => audio.snow(v); addEventListener('visibilitychange', () => audio.snow(0));
const captions = makeCaptions({ el: $('captions'), audio, store, onChange: on => $('cc').setAttribute('aria-pressed', on) }); $('cc').setAttribute('aria-pressed', captions.on);
function sceneSound(i) { if (!life) return; roll(); {
  const p = director.stageNow?.partner, who = p?.id && life.people.get(p.id), day = i.day ?? 0; audio.scene({ ...i, sceneId: i.sceneId ?? player.entry?.sceneId, pose: director.stageNow?.entry?.pose ?? player.entry?.pose, tone, event: airedEvent, age: day / YEAR, name: life.name.first, guest: who && !p.pet ? { seed: who.seed, name: firstOf(who) } : null, climate: climateOf(life.masterSeed).id, holiday: dateOf(life, day).holiday }, life.masterSeed); } if (mode === 'recap') return; subtitles(); if (!captions.on) for (const t of director.talkers()) audio.prepare(t.who, t.main); }
const RELATION = { spouse: ['wife', 'husband'], partner: ['girlfriend', 'boyfriend'], mother: ['mom', 'mom'], father: ['dad', 'dad'], child: ['daughter', 'son'], sibling: ['sister', 'brother'], grandmother: ['grandma', 'grandma'], grandfather: ['grandpa', 'grandpa'], grandchild: ['little granddaughter', 'little grandson'], friend: ['friend', 'friend'], coworker: ['friend from work', 'friend from work'], boss: ['boss', 'boss'] };
const LOUD = new Set(['studio_light_falls', 'deja_vu_day', 'radio_glitch', 'sky_tear', 'rain_only_here', 'seen_that_extra']);
/** Everything the story teller may know about this moment. */
function moment() {
  const s = director.stageNow, a = s?.main, e = player.entry; if (!a?.star || !a.c.who || !e || !life) return null;
  const day = player.day, h = hourOf(player.slot), w = skyAt(life, day, h, force.weather), st = stateOn(life, day), news = [...life.events].reverse().filter(x => x.day <= day && day - x.day < 60 && (Math.abs(x.tone) >= 1 || LOUD.has(x.id))).slice(0, 4).map(x => ({ id: x.id, ago: day - x.day }));
  return { a: life.name.first, whoA: a.c.who, location: e.location, sceneId: e.sceneId, pose: e.pose, meal: mealOn(life, day, e)?.name?.toLowerCase() || '', weather: w.storm ? 'storm' : w.kind, night: h < 6 || h > 20, tone, news, hobby: HOBBIES[st.hobby], traits: life.traits, holiday: dateOf(life, day).holiday || '', awake: e.pose !== 'sleep' && !e.absent && a.c.who.age >= 4, seed: life.masterSeed, key: day * 97 + Math.floor(player.slot) };
}
/** Tell the story teller who is talking and what about. */
function subtitles() {
  const s = director.stageNow, d = moment(), b = s?.partner; if (!['watch', 'retro'].includes(mode) || !d || d.whoA.age < 2) return captions.scene(null);
  if (!s.talks) return captions.scene(b || /^(final_|funeral)/.test(d.sceneId) ? null : { ...d, b: null, whoB: null, relation: '' });
  if (!b?.c.who || b.c.who.age < 2) return captions.scene(null);
  const role = String(b.role || 'adult').replace(/_\d+$/, '').replace(/^(ma|pa)ternal_/, ''), rel = RELATION[role]?.[+!!b.c.who.male], kid = b.c.who.age < 14;
  captions.scene({ ...d, b: b.name || `the ${/^(adult|elder|teen|child)$/.test(role) ? (kid ? (b.c.who.male ? 'boy' : 'girl') : b.c.who.male ? 'man' : 'woman') : role.replace(/_/g, ' ')}`, relation: b.kind ? { colleague: 'friend from work', classmate: 'friend from school', boss: 'boss', 'old friend': 'friend', 'old colleague': 'friend' }[b.kind] || '' : b.name && rel ? rel : '', whoB: b.c.who });
}

function air(p, instant) {
  const e = { ...p.entry }; if (force.loc) e.location = force.loc;
  const age = force.age, day = age != null ? Math.min(life.deathDay, Math.round(age * YEAR) + (p.day % 300)) : p.day;
  const ev = p.event || life.events.filter(x => x.day === p.day).sort((a, b) => Math.abs(b.tone) - Math.abs(a.tone)).find(x => relates(x, p.entry));
  tone = ev?.tone || moodOf(p); airedEvent = ev?.id || '';
  director.show({ life, day, slot: p.slot, entry: e, hour: force.hour, weather: force.weather, tone }, { instant });
  $('ending').hidden = true; app.classList.remove('ended');
  const s = stateOn(life, p.day);
  $('who').textContent = `${life.fullName}, ${p.day < 14 ? 'newborn' : p.day < 61 ? `${Math.floor(p.day / 7)} weeks` : p.day < 700 ? `${Math.floor(p.day / 30.44)} months` : ageAt(p.day)}${s.sick ? ', unwell' : ''}`;
  detail(p); $('scene-label').textContent = p.entry.label; $('headline').textContent = ev ? ev.headline : '';
  const l = $('lower'); l.classList.remove('swap'); void l.offsetWidth; l.classList.add('swap');
  refresh();
}
const TRIP = /^(car|ambulance|transit|street|train)/;
/** What happened today stays on the face: before a bad hour on the way there, after it for the rest of the day and the next ones. */
function moodOf(p) {
  const heavy = life.events.filter(x => x.day <= p.day && p.day - x.day < 6 && Math.abs(x.tone) >= 2);
  for (const x of heavy.sort((a, b) => b.day - a.day || Math.abs(b.tone) - Math.abs(a.tone))) {
    const ago = p.day - x.day; if (ago) { if (x.tone <= -3 && ago < 2 + 2 * -x.tone || x.tone >= 3 && ago === 1) return Math.sign(x.tone) * 2; continue; }
    const mine = scheduleFor(life, p.day).filter(e => relates(x, e)); if (!mine.length) continue;
    const first = mine[0].slot, on = p.slot >= first; if (on) return Math.sign(x.tone) * 2;
    if (x.tone < 0 && TRIP.test(p.entry.location) && first - p.slot <= 3) return -2;
  }
  return /to_hospital|ambulance_ride|emergency_room/.test(p.entry.sceneId) && !life.events.some(x => x.day === p.day && x.tone > 0) ? -2 : 0;
}
/** Where exactly, and what is on the plate. */
function detail(p) {
  const at = p.entry.location.startsWith('home') ? null : placeOn(life, p.day, p.entry.location), m = mealOn(life, p.day, p.entry);
  $('detail').textContent = [at?.name, m?.name && (m.name + (m.drink && m.meal !== 'drink' ? ` and ${m.drink}` : ''))].filter(Boolean).join(' · ');
  const w = skyAt(life, p.day, hourOf(p.slot), force.weather); $('air').textContent = `${w.icon} ${Math.round(w.temp)}°`; $('air').title = w.text;
}
/** In Live a scene can last for hours: once an hour the light and the weather move on. */
let airedHour = -1;
function hourly(p) {
  if (p.speed !== 'live' || !p.entry || !life) { airedHour = -1; return; }
  const h = Math.floor(p.slot / 4); if (h === airedHour) return; const first = airedHour < 0; airedHour = h; if (first) return;
  detail(p); director.show({ life, day: p.day, slot: p.slot, entry: force.loc ? { ...p.entry, location: force.loc } : p.entry, hour: force.hour, weather: force.weather, tone });
}
const relates = (ev, entry) => eventScenes(ev.id).has(entry.sceneId);

let dateDay = -1;
const clockAt = slot => { const m = (360 + Math.floor(slot * 15 + 1e-6)) % 1440; return `${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const player = new Player(air, p => {
  $('clock').textContent = p.speed === 'live' ? clockAt(p.slot) : slotToTime(Math.floor(p.slot)); $('day').textContent = `Day ${num(p.day)}`; if (dateDay !== p.day) { dateDay = p.day; $('day').title = $('date').textContent = dateOf(life, p.day).name.slice(0, 3) + ' ' + dateOf(life, p.day).date; } timeline.set(p.day); hourly(p);
}, () => ending());
player.onSpeed = () => showSpeed();
player.onNewDay = () => life.channel ? tune({ name: life.channel.name, season: life.channel.season }, { live: true }) : onMain ? tune(starNow(player.now()), { live: true }) : player.goLive();      // 06:00: ten days have passed, or a new life begins
let onMain = false;                                                         // watching the main channel, not a life of one's own choice

const timeline = makeTimeline($('timeline'), { onSeek: d => player.goto(d, 12), onEvent: m => player.toEvent(m) });

// ── The end ────────────────────────────────────────────────────────────────
function ending() {
  const d = life.deathDay, el = $('ending'), cause = life.causeOfDeath ? String(life.causeOfDeath).replace(/_/g, ' ') : '';
  const pick = ['heartbeats', 'km_walked', 'books_read', 'laughs', 'coffees', 'hugs', 'friends_made', 'countries'], items = statGroups(life, d).flatMap(g => g.items).filter(i => pick.includes(i.id) && i.raw), aw = awards(life, d).filter(a => a.earned).length;
  el.innerHTML = `<h2 id="end-name">${esc(life.fullName)}</h2><p class="span">${num(d + 1)} days on air, ${ageAt(d)} years old.${cause ? ` Cause of death: ${esc(cause)}.` : ''}</p>
    <p class="epitaph">${esc(epitaph(life).replace(`${life.fullName}, ${ageAt(d)}. `, ''))}</p><p class="facts">${items.map(i => `<span>${esc(i.label)} <b>${esc(i.value)}</b></span>`).join('')}${aw ? `<span>Awards <b>${aw}</b></span>` : ''}</p>
    <div class="row"><button class="btn primary" data-new>${DEV ? 'Tune in to another life' : 'Watch another channel'}</button>${DEV ? '' : '<button class="btn" data-recap>The whole life in two minutes</button>'}<button class="btn" data-again>Watch from the start</button></div>`;
  el.hidden = false; app.classList.add('ended'); $('live').textContent = 'OFF AIR'; $('live').className = 'live off';
}
$('ending').addEventListener('click', e => { if (e.target.closest('[data-recap]')) return broadcast.recap('all'); if (e.target.closest('[data-new]')) DEV ? another() : leave(); if (e.target.closest('[data-again]')) { if (!DEV) setMode('retro'); player.goto(0, 0); syncLive(); } });

// ── Tuning ─────────────────────────────────────────────────────────────────
// Another life: someone born up to about 75 of their years ago, so that you tune in midway.
const freshSeed = () => { const s = nowSeed(); return s - Math.floor(makeRng(s, 1600000)() * 2700) * 86400; };
const another = () => { onMain = false; return tune(freshSeed()); };
const mainChannel = () => { onMain = true; return tune(starNow(player.now())); };
const addressOf = l => l.channel ? new URLSearchParams({ name: l.channel.name, ...(l.channel.season !== latest() && { season: l.channel.season }) }) : `seed=${l.masterSeed}`;
let tuning = 0, tuned = false;
/** `seed`: a number, or { name, season } for a channel. */
async function tune(seed, { day, slot, live = day == null && slot == null } = {}) {
  const me = ++tuning; $('splash').classList.toggle('snow', !!director.stageNow && !still); $('splash').classList.remove('gone'); $('gate').hidden = true; broadcast.stop(); captions.clear(); director.lose(); music();
  await new Promise(r => setTimeout(r, life ? 380 : 30));                  // let the card paint before the heavy work
  const next = typeof seed === 'object' ? await castLife(seed.name, seed.season) : makeLife(seed); if (me !== tuning) return; if (!next) return DEV ? tune(1) : gate('That name has no letters in it. Try another.');
  clearInterval(waiting); waiting = 0;
  // the address follows, so that a reload or a copied address brings back this life (the main channel has none)
  if (tuned) history.replaceState(null, '', onMain ? location.pathname + location.search : '#' + addressOf(next)); tuned = true;
  life = next; dateDay = -1; expose();
  $('ch').textContent = life.channel ? `CH ${channelNo(life.masterSeed)}` : '';
  if (!DEV) { remember(life.channel); setMode('watch'); showFav(); broadcast.channel(life); broadcast.mark(); listings(mine().slice(0, 6)); setTimeout(() => { if (me === tuning && mode === 'watch') broadcast.offer(true); }, 5000); if (channelAt(life, player.now()).state === 'unborn') return expecting(me); }
  player.load(life); timeline.clear();
  document.title = `The ${life.fullName} Show`; $('msg').placeholder = `Say something to ${life.name.first}`; $('msg-label').textContent = `Speak to ${life.name.first}`;
  for (const k of Object.keys(force)) delete force[k];
  const held = player.paused;
  if (live) { player.goLive(true); if (held) player.paused = true; } else { player.goto(day ?? player.day, slot ?? 24, { instant: true }); showSpeed(); }
  syncLive(); requestAnimationFrame(() => $('splash').classList.add('gone')); music();
  setTimeout(() => { if (me === tuning) { timeline.load(life); timeline.set(player.day, true); refresh(true); } }, 60);       // the chronicle waits until the picture is up
}

// ── Channels: one name, one life ───────────────────────────────────────────
const namesIn = k => { try { return JSON.parse(store.get(k)) || []; } catch { return []; } }, keep = (k, list) => store.set(k, JSON.stringify(list.slice(0, 500)));
const remember = c => keep('channels', [c.name, ...namesIn('channels').filter(n => n !== c.name)]);
const isFav = n => namesIn('favorites').includes(n);
const setFav = (n, on) => { keep('favorites', on ? [...namesIn('favorites').filter(x => x !== n), n] : namesIn('favorites').filter(x => x !== n)); if (!on && !namesIn('channels').includes(n)) remember({ name: n }); };
const STAR = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.6l2.3 4.7 5.1.7-3.7 3.6.9 5.1L10 14.3l-4.6 2.4.9-5.1L2.6 8l5.1-.7z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';
function showFav() { const on = !!life?.channel && isFav(life.channel.name); $('fav').setAttribute('aria-pressed', on); $('fav').title = on ? 'Remove from favorites' : 'Add to favorites'; $('fav').setAttribute('aria-label', $('fav').title); }
// What is on now, on every channel in the list. Worked out aside (guide-worker.js); a row fills in when it is known.
const onNow = new Map(), mine = () => [...new Set([...namesIn('favorites'), ...namesIn('channels')])]; let guide = null;
const row = n => { const g = onNow.get(n); return `<i>${g?.ch ?? '···'}</i><b>${esc(n)}</b><span>${esc(g?.text || '')}</span>`; };
function listings(names) {
  if (!names.length || !guideOn()) return;
  guide.postMessage({ names, ms: player.now() });
}
let jury = null;
/** The last seven days of every channel in the list, for the weekly awards. */
const judges = () => new Promise(ok => { const names = [...new Set([...(life?.channel ? [life.channel.name] : []), ...mine()])].slice(0, 12); if (!names.length || !guideOn()) return ok([]); const t = setTimeout(ok, 30000, []); jury = l => { clearTimeout(t); jury = null; ok(l); }; guide.postMessage({ awards: true, names, ms: player.now() }); });
function guideOn() {
  if (!guide) { try { guide = new Worker(new URL('./guide-worker.js', import.meta.url), { type: 'module' }); } catch { return false; } guide.onerror = e => console.info('listings:', e.message);
    guide.onmessage = ({ data }) => { if (data.awards) return jury?.(data.awards); onNow.set(data.name, data); broadcast.also(data); if (mode === 'gate') for (const li of $('recent').querySelectorAll('li')) if (li.dataset.name === data.name) li.querySelector('[data-do=go]').innerHTML = row(data.name); }; }
  return true;
}
setInterval(() => { if (!document.hidden && mode === 'gate') listings(mine()); else if (mode === 'watch') listings(mine().slice(0, 6)); }, 120000);
/** The lists under the question: favorites first, then everything else that was watched, the latest first. */
function lists() {
  const fav = namesIn('favorites'), rest = namesIn('channels').filter(n => !fav.includes(n)), y = $('recent').querySelector('.rest')?.scrollTop || 0;
  const chip = (n, on) => `<li data-name="${esc(n)}"><button type="button" data-do="go">${row(n)}</button><button type="button" data-do="fav" aria-pressed="${on}" aria-label="${on ? 'Remove' : 'Add'} ${esc(n)} ${on ? 'from' : 'to'} favorites">${STAR}</button><button type="button" data-do="x" aria-label="Remove ${esc(n)} from the list">×</button></li>`;
  const part = (title, list, cls, on) => list.length ? `<h2>${title}</h2><ul class="${cls}">${list.map(n => chip(n, on)).join('')}</ul>` : '';
  $('recent').innerHTML = part('Favorites', fav, 'favs', true) + part('Watched before', rest, 'rest', false); $('recent').hidden = !fav.length && !rest.length;
  const r = $('recent').querySelector('.rest'); if (r) r.scrollTop = y;
}
const channelHash = (name, season) => '#' + new URLSearchParams({ name, ...(season && +season !== latest() && { season }) });
const leave = () => { if (location.hash) location.hash = ''; else gate(); };
/** Sound is on unless the viewer has turned it off; browsers want a click or a key first, which the gate has had. */
function music() { if (!DEV && store.get('sound') !== '' && !audio.on && navigator.userActivation?.hasBeenActive) sound(true); }
function route() { const a = readAddress(); return a.name ? tune({ name: a.name, season: a.season }) : gate(); }
/** The question. The people behind the show can be seen at work behind it. */
let backstage = null; const crew = () => backstage ||= makeLife(1);
function gate(note = '') {
  tuning++; broadcast.stop(); captions.clear(); clearInterval(waiting); waiting = 0; player.life = null; setMode('gate'); openTab(tab); $('ending').hidden = true; app.classList.remove('ended'); document.title = 'trmn';
  crew(); life = null; audio.toggle(false, true); $('mute').setAttribute('aria-pressed', false); director.frozen = false; director.calm = true;
  director.show({ life: backstage, day: 12000, slot: 60, entry: { sceneId: 'final_control_room', location: 'show/control_room', pose: 'idle', cast: ['extra:director_man', 'extra:camera_operator'], absent: true, slot: 60, duration: 4 }, hour: 21, tone: 0 }, { instant: !director.stageNow });
  $('gate-note').textContent = note; $('name').value = ''; lists(); listings(mine());
  $('splash').classList.add('gone'); if (matchMedia('(hover: hover)').matches) $('name').focus();
}
$('gate').addEventListener('submit', e => { e.preventDefault(); const name = $('name').value.trim(); if (!name) return $('name').focus(); const h = channelHash(name); if (location.hash === h) route(); else location.hash = h; });
$('recent').onclick = e => {
  const b = e.target.closest('button'), li = b?.closest('li'); if (!b) return; const n = li.dataset.name, act = b.dataset.do;
  if (act === 'go') { const h = channelHash(n); if (location.hash === h) route(); else location.hash = h; return; }
  const near = (li.nextElementSibling || li.previousElementSibling)?.dataset.name;
  if (act === 'fav') setFav(n, !isFav(n)); else for (const k of ['favorites', 'channels']) keep(k, namesIn(k).filter(x => x !== n));
  lists(); const to = [...$('recent').querySelectorAll('li')].find(l => l.dataset.name === (act === 'fav' ? n : near)); (to?.querySelector(`[data-do=${act}]`) || $('name')).focus({ preventScroll: true });
};
$('fav').onclick = () => { const n = life?.channel?.name; if (n) { setFav(n, !isFav(n)); showFav(); } };
const broadcast = makeBroadcast({ $, store, director, audio, captions, backstage: () => crew(), now: () => player.now(), judges,
  hold() { player.life = null; setMode('recap'); $('ending').hidden = true; app.classList.remove('ended'); director.frozen = false; director.calm = true; $('live').textContent = 'RECAP'; $('live').className = 'live off'; audio.pause(false); },
  resume() { if (!life) return; setMode('watch'); player.load(life); director.lose(); player.goLive(); syncLive(); } });
$('recap').onclick = () => broadcast.offer(); $('cc').onclick = () => captions.toggle(); $('people').onclick = () => { const on = $('cast').hidden; $('people').setAttribute('aria-pressed', on); $('cast').hidden = !on; if (on) roll(); }; $('snap').onclick = async () => { const t = await broadcast.moment(); if (t) toast(t); };
// Nobody touches anything: the controls leave the picture. They come back with the pointer or the keyboard.
let idleT = 0; const awake = () => { app.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => app.classList.add('idle'), 5000); }; for (const t of ['pointermove', 'pointerdown', 'keydown']) addEventListener(t, awake, { passive: true });
$('switch').onclick = leave; $('mute').onclick = () => sound();
/** Nobody is born yet: an empty room, and the date. */
let waiting = 0;
function expecting(me) {
  player.life = null; timeline.clear(); $('ending').hidden = true; app.classList.remove('ended'); let shown = -1;
  const look = () => {
    const c = channelAt(life, player.now()), slot = slotNow(player.now()); if (c.state !== 'unborn') { clearInterval(waiting); waiting = 0; return route(); }
    $('clock').textContent = clockAt(slot); if (shown === (slot / 4 | 0)) return; shown = slot / 4 | 0;
    director.show({ life, day: 0, slot: slot | 0, entry: { sceneId: 'awaiting_alone', location: 'home/nursery', pose: 'idle', cast: [], absent: true, slot: slot | 0, duration: 4 }, tone: 0 });
    $('who').textContent = life.fullName; $('scene-label').textContent = c.days === 1 ? 'Due tomorrow' : `Due in ${c.days} days`; $('detail').textContent = 'The room is ready'; $('headline').textContent = '';
    const w = skyAt(life, 0, hourOf(slot)); $('air').textContent = `${w.icon} ${Math.round(w.temp)}°`;
  };
  player.paused = false; player.ended = false; $('live').textContent = 'SOON'; $('live').className = 'live off'; director.frozen = false; director.calm = true; audio.pause(false);
  look(); if (me === tuning) { waiting = setInterval(look, 5000); $('splash').classList.add('gone'); music(); }
}
if (begun().length > 1) {                                                    // a single season is never mentioned
  $('season').innerHTML = begun().map(s => `<option value="${s.n}">Season ${s.n}</option>`).join(''); $('season-pick').hidden = false;
  $('season').onchange = e => { if (life?.channel) location.hash = channelHash(life.channel.name, e.target.value); };
}
function expose() { if (life.channel) $('season').value = life.channel.season;
  window.__life = { traits: life.traits, buf: life.buf, eventLog: life.eventLog, people: life.people, masterSeed: life.masterSeed, deathDay: life.deathDay, name: life.name, get currentDay() { return player.day; }, get today() { return getDay(life.buf, player.day); }, get schedule() { return player.list; } }; }

// ── Transport ──────────────────────────────────────────────────────────────
const onAir = () => player.speed === 'live';
function syncLive() { const p = player.paused; app.classList.toggle('paused', p); $('play').setAttribute('aria-label', p ? 'Play' : 'Pause'); $('live').textContent = player.ended ? 'OFF AIR' : p ? 'PAUSED' : onAir() ? 'LIVE' : 'REPLAY'; $('live').className = 'live' + (p || player.ended || !onAir() ? ' off' : ''); app.classList.toggle('onair', onAir()); director.frozen = p; director.calm = onAir(); audio.pause(p); }
function pause(on = !player.paused) { player.paused = on; if (!on && onAir()) player.goLive(); else if (!on && player.ended) player.goto(0, 0); syncLive(); }
function speed(s) { if (s === 'live') player.goLive(); else { player.setSpeed(s); if (player.paused) pause(false); } showSpeed(); }
function showSpeed() { const s = player.speed; for (const b of $('speed').children) { const on = b.dataset.speed === s; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } if (life) syncLive(); }
function sound(want) { audio.toggle(want).then(on => { for (const b of [$('sound'), $('mute')]) { b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Sound off' : 'Sound on'); } if (on && director.stageNow) sceneSound(director.info()); }); }
$('sound').onclick = () => sound();
// Browsers allow sound only after a touch or a key; if it was on last time, the first one brings it back.
if (DEV ? store.get('sound') : store.get('sound') !== '') { const wake = e => { if (mode === 'gate') return; removeEventListener('pointerdown', wake, true); removeEventListener('keydown', wake, true); if (!e.target.closest?.('#sound, #mute') && e.key !== 'm') sound(true); }; addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true); }
const act = f => () => { f(); syncLive(); };
$('play').onclick = () => pause(); $('next-day').onclick = act(() => player.nextDay()); $('next-ms').onclick = act(() => player.milestone(1)); $('prev-ms').onclick = act(() => player.milestone(-1)); $('cam').onclick = () => director.cut();
$('speed').onclick = e => { const s = e.target.dataset.speed; if (s) speed(s); };
$('speed').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const k = [...$('speed').children], b = k[(k.indexOf(e.target) + d + k.length) % k.length]; speed(b.dataset.speed); b.focus(); };
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (mode === 'recap') broadcast.stop(true); else if (e.target.id === 'msg') e.target.blur(); else openTab(null); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !life) return;
  if (e.key === ' ' && e.target.tagName === 'BUTTON') return;             // space already presses the focused button
  const k = { ' ': () => pause(), ArrowRight: () => player.nextDay(), ArrowLeft: () => player.prevDay(), n: () => player.milestone(1), N: () => player.milestone(-1), c: () => director.cut(), m: () => { sound(); return true; }, 0: () => speed('live'), 1: () => speed('1'), 2: () => speed('10'), 3: () => speed('reel'), r: () => another(),
    ArrowDown: () => { if (!panel.contains(document.activeElement)) player.nextScene(); else return true; }, f: () => document.fullscreenElement ? document.exitFullscreen() : $('stage').requestFullscreen?.() }[e.key];
  if (mode === 'gate' || mode === 'recap' || mode === 'watch' && !'cmf'.includes(e.key) || mode === 'retro' && ['0', 'r'].includes(e.key)) return;
  if (k && k() !== true) { e.preventDefault(); syncLive(); }
});

// ── Programme guide ────────────────────────────────────────────────────────
const ctx = { audio, get life() { return life; }, player, director, force, allLog: false, debugOpen: false };
$('tabs').innerHTML = TABS.map(([id, t], i) => `<button role="tab" id="tab-${id}" data-tab="${id}" aria-selected="false" aria-controls="panel" tabindex="${i ? -1 : 0}">${t}</button>`).join('');
function openTab(id) {
  const last = tab; tab = id === tab ? null : id; panel.hidden = !tab; app.classList.toggle('with-panel', !!tab);
  for (const b of $('tabs').children) { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', on); b.tabIndex = on || (!tab && b === $('tabs').firstChild) ? 0 : -1; }
  if (tab) { panel.setAttribute('aria-labelledby', 'tab-' + tab); refresh(true); panel.scrollTop = 0; } else if (last && panel.contains(document.activeElement)) $('tab-' + last).focus();
}
function refresh(now) {
  if (!tab || !life || !player.entry) return;
  if (!now && tab === 'desk' && panel.contains(document.activeElement)) return;   // do not pull controls from under a hand
  for (const [i, e] of life.events.entries()) e.i = i;
  const y = panel.scrollTop, f = panel.contains(document.activeElement) ? document.activeElement : null, key = f && ['slot', 'ev', 'all', 'close'].map(k => k in f.dataset ? `[data-${k}="${f.dataset[k]}"]` : '').join('');
  panel.innerHTML = RENDER[tab](ctx); panel.scrollTop = y; if (key) panel.querySelector(key)?.focus({ preventScroll: true });
}
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) openTab(b.dataset.tab); };
$('tabs').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const k = [...$('tabs').children], b = k[(k.indexOf(e.target) + d + k.length) % k.length]; if (b.dataset.tab !== tab) openTab(b.dataset.tab); b.focus(); };
const restage = () => { player.goto(player.day, player.slot, { event: player.event }); };
panel.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if ('close' in d) openTab(null); else if (d.slot) player.goto(player.day, +d.slot); else if (d.ev) player.toEvent(life.events[+d.ev]);
  else if ('new' in d) another(); else if ('main' in d) mainChannel(); else if ('share' in d) share(); else if ('clear' in d) { for (const k of Object.keys(force)) delete force[k]; b.blur(); restage(); }
  syncLive();
});
panel.addEventListener('submit', e => { e.preventDefault(); const v = panel.querySelector('#seed').value; if (v.trim()) { document.activeElement.blur(); onMain = false; tune(/^\d+$/.test(v.trim()) ? toSeed(v) : { name: v }); } });
panel.addEventListener('change', e => {
  const t = e.target; if ('all' in t.dataset) { ctx.allLog = t.checked; refresh(true); }
  if (t.dataset.vol) audio.volume(t.dataset.vol, +t.value);
  if ('low' in t.dataset) { director.setQuality(t.checked); store.set('low', t.checked ? '1' : ''); }
  if (t.id.startsWith('f-')) { const k = t.id.slice(2); if (t.value === '') delete force[k]; else force[k] = t.type === 'range' ? +t.value : t.value; restage(); }
});
panel.addEventListener('input', e => { if (e.target.type === 'range') e.target.nextElementSibling.textContent = e.target.value; });
panel.addEventListener('toggle', e => { if (e.target.id === 'debug') ctx.debugOpen = e.target.open; }, true);

let toastT = 0; const toast = t => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 2400); };
async function share() {
  const u = new URL(location.href); u.search = '?dev'; u.hash = onAir() ? addressOf(life) : `${addressOf(life)}&day=${player.day}&slot=${Math.floor(player.slot)}`;
  try { await navigator.clipboard.writeText(u.href); toast('Link copied'); } catch { history.replaceState(null, '', u); toast('The link is in the address bar'); }
}

initTalk({ form: $('talk'), input: $('msg'), reply: $('reply'), who: () => ({ first: life?.name.first || 'The star' }), warm: () => captions.warm(), onSpeak: on => director.speak(on),
  ask: text => { const d = moment(); return d && d.whoA.age >= 2 ? captions.answer(d, text, makeRng(life.masterSeed, 1500000 + (Date.now() / 1000 | 0) % 90000)) : ''; }, onReply: text => { const s = director.stageNow?.main; return s?.c.who ? audio.say(text, s.c.who) : 0; } });

// ── On air ─────────────────────────────────────────────────────────────────
window.__show = {
  goto: ({ seed, day, slot } = {}) => seed != null && (seed >>> 0) !== life?.masterSeed ? tune(seed, { day, slot }) : player.goto(day ?? player.day, slot ?? player.slot, { instant: true }),
  setScene(id) { import('../schedule.js').then(({ SCENES }) => { const s = SCENES[id]; player.entry && director.show({ life, day: player.day, slot: player.slot, hour: force.hour, weather: force.weather, entry: s ? { ...s, sceneId: id, slot: player.slot, duration: 4 } : { ...player.entry, location: id } }, { instant: true }); }); },
  get lifeRef() { return life; }, pause, speed, end: () => player.finish(), info: () => ({ ...director.info(), mode, seed: life?.masterSeed, paused: player.paused, speed: player.speed, entry: player.entry }), director, player, broadcast, captions, audio,
};
const a = readAddress();
if (a.low || store.get('low')) director.setQuality(true);
let prev = performance.now();
(function loop(now) { requestAnimationFrame(loop); const dt = Math.max(0, (now - prev) / 1000); if (onAir() && dt < 0.03) return; prev = now; if (!document.hidden) { player.tick(Math.min(dt, 0.25)); director.frame(dt); } })(prev);
await loadStage();
if (a.pause) player.paused = true;
if (a.at && (DEV || LOCAL)) { const off = a.at - Date.now(); player.now = () => Date.now() + off; }    // tests: pretend it is another moment
setMode(DEV ? 'dev' : 'gate'); if (!DEV) { $('gate').hidden = true; $('tab-desk').hidden = true; }
if (!DEV) await route(); else { if (a.seed == null && !a.name) onMain = true; await tune(a.name ? { name: a.name, season: a.season } : a.seed ?? starNow(player.now()), a); }
if (DEV) {
if (['1', '10', 'reel'].includes(a.speed)) speed(a.speed);
if (a.pause) pause(true);
if (a.loc || a.hour != null || a.weather) { Object.assign(force, Object.fromEntries(Object.entries({ loc: a.loc, hour: a.hour, weather: a.weather }).filter(x => x[1] != null))); player.goto(player.day, player.slot, { instant: true }); }
if (a.cam) director.cut(a.cam);
if (a.tab && RENDER[a.tab]) openTab(a.tab);
if (a.end) player.finish();
}
addEventListener('hashchange', () => { if (!DEV) return route(); const h = readAddress(); if (h.seed != null || h.day != null) window.__show.goto(h); });
