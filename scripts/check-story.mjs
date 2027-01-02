#!/usr/bin/env node
// check-story.mjs — do people talk about what is going on? Plays the story teller over real scenes of many lives.
// And does what has happened to somebody show in what they say? Plays the same scenes with and without it.
// node scripts/check-story.mjs [--show] [--n 60] [--model result/model/story.bin] [--from SEED]      (the model: also $TRMN_MODEL)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { simulateLife, getDay, makeRng, EVENT_INFO } from '../life.js'; import { generateDaySchedule } from '../schedule.js'; import { mealFor } from '../food.js'; import * as World from '../world.js';
import { makeStory } from '../ui/story.js'; import { makeScript, writeLine, STAYS } from '../ui/scenario.js'; import { selfOf, newsOf } from '../ui/moment.js';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, SHOW = process.argv.includes('--show'), N = +arg('n', 60), FROM = +arg('from', 1);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), file = arg('model', process.env.TRMN_MODEL || path.join(root, 'result/model/story.bin'));
if (!fs.existsSync(file)) { console.error(`No story model at ${file}. Run "nix build" first, or name one with --model.`); process.exit(1); }
const b = fs.readFileSync(file), story = makeStory(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const NAMES = [['Bilbo', 'Mira'], ['Aner', 'Saoirse'], ['Ngozi', 'Wim'], ['Lou', 'Xiomara'], ['Tariq', 'Bea']], REL = { spouse: ['wife', 'husband'], partner: ['girlfriend', 'boyfriend'], mother: ['mom', 'mom'], father: ['dad', 'dad'], child: ['daughter', 'son'], friend: ['friend', 'friend'], sibling: ['sister', 'brother'] };

// ─── What stayed ──────────────────────────────────────────────────────────────
// Every scene is played twice with the same dice: as somebody to whom nothing ever happened, and as who they are now.
// Counted: lines with a word of the speaker's own marks. As many foreign marks are the control: those must not come up more.
function stays() {
  const T = { lines: 0, own: [0, 0], foreign: [0, 0], scenes: 0 }, has = (text, words) => words.some(w => new RegExp(`\\b${w.replace(/(e|y)$/, '')}`).test(text.toLowerCase()));
  const play = (d, seed) => { const out = [];
    for (const round of [0, 1]) { const s = makeScript({ ...d, round, rng: makeRng(seed, 88 + round) }), rnd = makeRng(seed, 77 + round), said = []; let told = '';
      for (let i = 0; i < 2; i++) { const lead = s.lead(true), r = writeLine(story, { prompt: `${s.open}${told} ${lead}`, words: s.words, avoid: s.avoid, like: s.like, said, self: s.a, other: '', rnd }); if (r) { said.push(r.text); told += ` ${lead}${r.text}"`; } out.push(r ? s.real(r.text) : ''); } }
    return out; };
  for (let seed = 5000 + FROM; T.scenes < N / 2; seed++) {
    const L = simulateLife(seed), rng = makeRng(seed, 31), day = Math.floor(L.deathDay * (0.3 + 0.65 * rng())), me = selfOf(L, day); if (day < 12 * 365 || !me.marks.length) continue;
    const list = generateDaySchedule(getDay(L.buf, day), L.traits, L.eventLog.get(day) || [], day, seed, L.people, L).filter(e => !/^sleep/.test(e.sceneId)), e = list[(rng() * list.length) | 0], mine = new Set(me.marks.map(m => m.id));
    const d = { a: 'Bilbo', b: null, whoA: { age: day / 365.25, male: !!L.traits.sex }, whoB: null, location: e.location, sceneId: e.sceneId, pose: e.pose, mark: e.mark, tone: 0, news: newsOf(L, day, EVENT_INFO), hobby: me.hobby };
    const own = [...mine].flatMap(id => STAYS.get(id).words), others = [...STAYS.keys()].filter(id => !mine.has(id)), foreign = others.filter((_, i) => i % Math.floor(others.length / mine.size) === 0).slice(0, mine.size).flatMap(id => STAYS.get(id).words).filter(w => !own.includes(w));
    const plain = play({ ...d, traits: me.born }, seed), now = play({ ...d, ...me }, seed); T.scenes++; T.lines += plain.length;
    [plain, now].forEach((l, k) => { for (const t of l) { T.own[k] += has(t, own); T.foreign[k] += has(t, foreign); } });
    if (SHOW) console.log(`\n— ${e.sceneId}, ${Math.floor(day / 365.25)}, ${[...mine].join(', ')}\n    before: ${plain.join(' / ')}\n    now:    ${now.join(' / ')}`);
  }
  return T;
}
if (!isMainThread) { parentPort.postMessage(stays()); process.exit(); }
const stayed = new Promise((ok, no) => new Worker(new URL(import.meta.url), { argv: process.argv.slice(2) }).on('message', ok).on('error', no));

// ─── Scenes ───────────────────────────────────────────────────────────────────
let scenes = 0, lines = 0, on = 0, stranger = 0, self = 0, twice = 0, empty = 0, nursery = 0, adult = 0; const all = new Map(), t0 = performance.now();
for (let seed = FROM; scenes < N; seed++) {
  const L = simulateLife(seed), rng = makeRng(seed, 31), [x, y] = NAMES[seed % 5];
  for (let k = 0; k < 4 && scenes < N; k++) {
    const day = 1500 + ((rng() * (L.deathDay - 1600)) | 0), today = getDay(L.buf, day), list = generateDaySchedule(today, L.traits, L.eventLog.get(day) || [], day, seed, L.people, L).filter(e => !/^sleep/.test(e.sceneId)), e = list[(rng() * list.length) | 0]; if (!e) continue;
    const tok = (e.cast || []).find(t => REL[t]), age = day / 365.25, hour = (6 + e.slot / 4) % 24, male = !!L.traits.sex, mb = rng() < 0.5, news = newsOf(L, day, EVENT_INFO);
    const d = { a: x, b: tok ? y : null, whoA: { age, male }, whoB: tok ? { age: tok === 'child' ? Math.max(3, age - 28) : /mother|father/.test(tok) ? age + 28 : age, male: mb } : null, relation: tok ? REL[tok][+mb] : '', location: e.location, sceneId: e.sceneId, pose: e.pose, meal: mealFor(L, day, e.slot, e)?.name?.toLowerCase(), weather: World.weatherAt(seed, day, hour).kind, night: hour < 6 || hour > 20, tone: 0, news, mark: e.mark, ...selfOf(L, day), rng: makeRng(seed, 1640000 + day) };
    const s = makeScript(d); let text = s.open; const said = []; if (SHOW) console.log(`\n— ${e.label} (${e.sceneId}, ${e.location}), ${Math.floor(age)}${tok ? ', with ' + d.relation : ', alone'}\n  ${s.open.split('\n\n')[1]}`); scenes++;
    for (let i = 0; i < (tok ? 4 : 2); i++) {
      const main = !tok || i % 2 === 0, lead = s.lead(main), r = writeLine(story, { prompt: `${text} ${lead}`, words: s.words, avoid: s.avoid, like: s.like, said, self: main ? s.a : s.b, other: main ? s.b : s.a, rnd: rng });
      lines++; if (!r) { empty++; continue; } said.push(r.text); text += ` ${lead}${r.text}"`; const out = s.real(r.text), low = out.toLowerCase(); if (SHOW) console.log(`    ${main ? x : y}: ${out}`);
      const near = [...s.words, ...(s.open.toLowerCase().split('story:')[1].match(/[a-z]{4,}/g) || [])].filter(w => !/^(once|upon|time|there|named|were|very|they|that|with|happy|felt|down|have|this|said|loved)$/.test(w)); on += near.some(w => low.includes(w.replace(/(e|y|ing|ed)$/, '')));
      const caps = (out.match(/(?<![.!?] )(?<!^)\b[A-Z][a-z]+/g) || []).filter(w => ![x, y, 'Mom', 'Dad', 'Mommy', 'Daddy', 'Grandma', 'Grandpa', 'Mama', 'God', 'Yes', 'No'].includes(w)); if (caps.length) { stranger++; if (SHOW) console.log('      ^ who is', caps.join()); } self += new RegExp(`\\b${main ? x : y}\\b`).test(out); if (s.grown) { adult++; nursery += /\b(mommy|daddy|toy|toys|doll)\b/.test(low); }
      all.set(out, (all.get(out) || 0) + 1);
    }
  }
}
for (const n of all.values()) if (n > 1) twice += n - 1; const pc = v => (100 * v / lines).toFixed(1) + ' %', rows = [['about the scene', on, 65, 1], ['to somebody who is not there', stranger, 2, -1], ['to themselves by name', self, 3, -1], ['said before by somebody', twice, 12, -1], ['nothing to say', empty, 2, -1]]; let bad = 0;
console.log(`\n${scenes} scenes, ${lines} lines, ${((performance.now() - t0) / lines).toFixed(0)} ms each`);
for (const [name, v, lim, dir] of rows) { const ok = dir > 0 ? 100 * v / lines >= lim : 100 * v / lines <= lim; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${pc(v)} (${dir > 0 ? 'at least' : 'at most'} ${lim} %)`); }
console.log(`     nursery words between grown-ups: ${nursery} of ${adult}`);
const S = await stayed, share = n => (100 * n / S.lines).toFixed(1) + ' %', shift = S.own[1] / Math.max(1, S.own[0]), drift = S.foreign[1] / S.lines - S.foreign[0] / S.lines;
for (const [ok, text] of [[shift >= 1.8 && S.own[1] / S.lines >= 0.25, `what happened to them comes up: ${share(S.own[1])} of ${S.lines} lines, ${share(S.own[0])} without it (at least 25 %, and 1.8 times as often)`], [drift < 0.08, `what never happened to them does not: ${share(S.foreign[1])}, ${share(S.foreign[0])} without it (at most 8 % more)`]]) { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); } process.exit(bad ? 1 : 0);
