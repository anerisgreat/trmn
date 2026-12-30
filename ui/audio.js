// audio.js — everything you hear, made on the spot: lo-fi music, the sound of the place, and voices in the
// show's own language (voice.js). Nothing is created or downloaded until the sound is switched on.
import { makeRng } from '../life.js';
import { RATE } from './voice.js';

const AHEAD = 2.2, hz = m => 440 * 2 ** ((m - 69) / 12);
// Four bars each: root (semitones above the key) and the notes of the chord above that root.
const M7 = [0, 4, 7, 11, 14], m9 = [0, 3, 7, 10, 14], D9 = [0, 4, 10, 14, 17], m7 = [0, 3, 7, 10], ADD9 = [0, 4, 7, 14], M6 = [0, 4, 7, 9], mM = [0, 3, 7, 9], SUS = [0, 5, 7, 14], D13 = [0, 4, 10, 16, 21];
const SONGS = {
  warm: [[[5, M7], [4, m7], [2, m9], [0, M7]], [[0, M7], [9, m9], [2, m9], [7, D9]], [[2, m9], [7, D9], [0, M7], [9, m9]], [[0, M7], [5, M7], [4, m7], [9, m9]], [[5, M7], [7, D9], [4, m7], [9, m9]], [[0, M6], [2, m9], [5, M7], [7, SUS]], [[9, m9], [2, m9], [7, D13], [0, M7]], [[5, M7], [5, mM], [4, m7], [9, D9]], [[0, ADD9], [4, m7], [5, M7], [5, mM]]],
  low: [[[9, m9], [4, m7], [5, M7], [0, ADD9]], [[2, m9], [5, mM], [0, M7], [9, m9]], [[4, m7], [5, M7], [9, m9], [7, SUS]], [[9, m9], [2, m9], [4, m7], [5, M7]], [[5, ADD9], [4, m7], [2, m9], [2, m9]], [[9, m9], [5, M7], [2, m9], [4, m7]], [[2, m9], [9, m7], [5, M7], [9, m9]], [[9, m9], [7, SUS], [5, M7], [4, m7]], [[2, m9], [4, m7], [9, m9], [9, m7]], [[5, M7], [5, mM], [0, ADD9], [9, m9]]],
  still: [[[0, M7], [9, m9], [5, M7], [5, M7]], [[2, m9], [0, ADD9], [5, M7], [0, SUS]], [[5, ADD9], [4, m7], [5, ADD9], [0, M7]], [[0, ADD9], [5, M7], [0, ADD9], [9, m9]], [[5, M7], [0, ADD9], [5, M7], [2, m9]], [[0, M7], [0, SUS], [5, M7], [5, mM]], [[9, m9], [5, ADD9], [0, ADD9], [7, SUS]]],
  bright: [[[5, M7], [7, D9], [0, M6], [9, m7]], [[0, M7], [2, m9], [4, m7], [5, M7]], [[2, m9], [5, M7], [0, M6], [7, SUS]], [[0, M6], [0, M7], [5, M7], [5, mM]], [[9, m7], [7, SUS], [5, M7], [7, D9]], [[0, M6], [9, m7], [5, M7], [7, D9]], [[0, M7], [7, SUS], [5, M7], [0, M6]], [[5, M7], [0, M6], [2, m9], [7, D13]], [[0, ADD9], [5, ADD9], [9, m7], [5, M7]]],
};
// A song is a row of sections of bars; U is A once more, a little higher. A and B have their own chords and tune; what plays grows and thins out.
const FORMS = [['i4', 'A8', 'B8', 'C8', 'b4', 'A8', 'B8', 'U8', 'o4'], ['i2', 'C8', 'A8', 'C8', 'B8', 'b4', 'U8', 'C4', 'o4'], ['i4', 'A8', 'b4', 'B8', 'A8', 'b2', 'C8', 'U8', 'o4'], ['b4', 'A8', 'B8', 'A8', 'C8', 'B8', 'o4'], ['i4', 'A8', 'B8', 'A8', 'b4', 'B8', 'A8', 'o4'], ['i2', 'A8', 'A8', 'B8', 'b4', 'A8', 'B4', 'o4'], ['i4', 'B8', 'A8', 'b2', 'B8', 'A8', 'A4', 'o2'], ['i4', 'A8', 'B8', 'C8', 'A8', 'b4', 'C8', 'o4']];
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
// Words the speech model knows from its training, so that the babble flows.
const WHO = ['the bird', 'a stone', 'the light', 'the wind', 'the water', 'a small boat', 'the old man', 'a tall tree', 'the long path', 'that sound', 'the red door', 'the dark room'];
const DOES = ['moves', 'sits', 'falls', 'rises', 'waits', 'turns', 'stays', 'lands', 'flows', 'rests', 'runs', 'finds', 'holds'];
const HOW = ['slowly', 'softly', 'suddenly', 'gently', 'lightly', 'barely', 'in the still air', 'near the old wall', 'on the open sea', 'over the flat land'];

const PLACES = [
  ['waves', /beach|sea|ocean|pier|boat|cruise|harbour|lighthouse|pool|lake|river|hot_spring|aquarium/], ['traffic', /street|neighborhood|parking|bus_stop|city|rooftop|balcony/], ['engine', /^car$|transit|bus$|train$|plane|taxi|road_trip/],
  ['crowd', /bar$|cafe|restaurant|cafeteria|airport|station|museum|supermarket|store|mall|market|stadium|concert|festival|cinema|venue|zoo|casino|party|gym|bakery|bowling|ice_rink|karaoke|nightclub|theatre|library|post_office|barber|polling/], ['fire', /camp|fireplace/], ['beep', /^hospital/], ['clock', /^home\/(living|study|bedroom)|therapy|care_home|office$/],
  ['hum', /office|factory|lab|control_room|kitchen|laundr|warehouse|call_center|mechanic|basement/],
];

export function makeAudio({ store }) {
  let ctx = null, on = false, scene = null, seed = 1, timer = 0, paused = false, speakJob = 0;
  let master, music, room, voice, noise, layers = [], song = null, worker = null, jobs = new Map(), queue = [], working = false, lines = new Map(), playing = null, broken = false, snowG = null;
  const level = { music: +(store.get('vol.music') ?? 60), room: +(store.get('vol.room') ?? 60), voice: +(store.get('vol.voice') ?? 70) };

  // ── Plumbing ─────────────────────────────────────────────────────────────
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
  function boot() {
    ctx = new AudioContext(); const squash = ctx.createDynamicsCompressor(); squash.threshold.value = -16; squash.ratio.value = 4; squash.connect(ctx.destination);
    master = gain(0, squash);
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); { const r = makeRng(7, 1700000), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; }
    const tape = filter('lowpass', 3200, 0.4, master); music = gain(0, tape); room = gain(0, master);
    const mic = filter('highpass', 140, 0.5, filter('lowpass', 3500, 0.6, filter('lowpass', 3700, 0.9, master))), air = ctx.createConvolver(), len = ctx.sampleRate * 0.35, ir = ctx.createBuffer(2, len, ctx.sampleRate), r = makeRng(8, 1700000);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (r() * 2 - 1) * (1 - i / len) ** 4; } air.buffer = ir;
    voice = gain(0, mic); const wet = gain(0.16, mic); air.connect(wet); voice.connect(air);
    volumes(); timer = setInterval(tick, 250);
  }
  function volumes() { if (!ctx) return; const t = ctx.currentTime, v = k => (level[k] / 100) ** 2; music.gain.setTargetAtTime(v('music') * 1.9, t, 0.1); room.gain.setTargetAtTime(v('room') * 1.6, t, 0.1); voice.gain.setTargetAtTime(v('voice') * 0.42, t, 0.1); }
  const hiss = (to, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(); return s; };
  function blip(to, t, { f, to: f2 = f, a = 0.01, d = 0.1, v = 0.2, type = 'sine' }) { const o = ctx.createOscillator(), g = gain(0, to); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + a + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(0, t + a, d * 0.38); o.connect(g); o.start(t); o.stop(t + a + d * 2); o.onended = () => g.disconnect(); }
  function puff(to, t, { f, q = 1, d = 0.08, v = 0.2, type = 'highpass', a = 0.002 }) { const s = ctx.createBufferSource(), g = gain(0, to), b = filter(type, f, q, g); s.buffer = noise; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); s.connect(b); s.start(t, (t * 1.7) % 3.5, a + d + 0.05); s.onended = () => g.disconnect(); }

  // ── Music ────────────────────────────────────────────────────────────────
  // Songs last three to five minutes and follow each other; the mood of the scene picks the next one, or cuts in at the bar.
  let songs = 0;
  function moodNow() {
    const h = scene?.clock ?? scene?.hour ?? 12, id = scene?.sceneId || '', loc = scene?.location || '';
    if (/sleep|insomnia/.test(id) || h < 6 || h >= 23) return 'still';
    if ((scene?.tone ?? 0) < 0 || /funeral|cemetery|bedside|final_/.test(id + loc)) return 'low';
    return (scene?.tone ?? 0) > 0 || /festival|party|beach|playground|amusement|picnic|birthday/.test(id + loc) ? 'bright' : 'warm';
  }
  function pickSong(at) {
    const mood = moodNow(), loud = /concert|festival|party|dance|wedding|nightclub|^bar/.test((scene?.sceneId || '') + ' ' + (scene?.location || ''));
    if (song && !song.over && song.mood === mood && song.loud === loud) return;
    const n = songs++, r = makeRng(seed, 1700000 + ((scene?.day || 0) * 31 + (scene?.slot | 0) * 7 + n * 101) % 49000), p = a => a[(r() * a.length) | 0], list = [...SONGS[mood]], take = () => list.splice((r() * list.length) | 0, 1)[0] || SONGS[mood][0], still = mood === 'still';
    // a tune is a short motif that is repeated, answered and bent, not a row of dice
    const tune = () => { const m = Array.from({ length: 8 }, () => r() < 0.5 ? null : (r() * 5) | 0); if (m.every(x => x == null)) m[0] = 2; const bend = m.map(x => x == null ? null : Math.min(7, Math.max(0, x + (r() < 0.4 ? 1 : r() < 0.3 ? -1 : 0)))), end = bend.map((x, i) => i > 4 ? null : i === 4 ? 0 : x); return [m, bend, m, end]; };
    const parts = Object.fromEntries(['A', 'B', 'C'].map(k => [k, { chords: take(), tune: tune() }]));
    song = { mood, loud, r, parts, lift: p([2, 2, 3, 5]), feel: p(still ? ['four'] : ['four', 'four', 'four', 'half', 'three']), bars: p(FORMS).flatMap(x => Array.from({ length: +x.slice(1) }, (_, i) => ({ k: x[0], i, last: i === x.slice(1) - 1 }))),
      key: 46 + ((r() * 9) | 0) - (mood === 'low' || still ? 3 : 0), beat: 60 / (still ? 52 + r() * 8 : mood === 'low' ? 60 + r() * 8 : loud ? 84 + r() * 10 : mood === 'bright' ? 78 + r() * 10 : 68 + r() * 12),
      drums: still ? 0 : mood === 'low' ? 0.35 : loud ? 1 : 0.75, leads: still ? { A: p(['vibes', 'pad']), B: p(['pad', 'flute']), C: 'vibes' } : { A: p(['piano', 'pluck', 'vibes', 'flute']), B: p(['piano', 'vibes', 'flute']), C: p(['pluck', 'flute', 'pad']) }, comp: p(['long', 'long', 'stabs', 'roll']), kit: p([0, 1, 2]), bass: p([0, 1, 2]), swing: 0.52 + r() * 0.12,
      at: Math.max(at, song ? (song.next || 0) + (song.over ? 1.5 : 0) : 0), bar: 0 };
  }
  function keys(t, notes, d, v, roll = 0.018) {              // a soft electric piano: sine, a bell on top, a slow fall
    for (const [i, n] of notes.entries()) { const s = t + i * roll, f = hz(n) * (1 + (song.r() - 0.5) * 0.003); blip(music, s, { f, a: 0.02, d, v }); blip(music, s, { f: f * 2, a: 0.01, d: d * 0.35, v: v * 0.22 }); blip(music, s, { f: f * 1.003, type: 'triangle', a: 0.05, d: d * 0.8, v: v * 0.25 }); }
  }
  function sing(t, n, d, v) {                  // the instrument that has the tune
    const f = hz(n), k = song.lead;
    if (k === 'pluck') { blip(music, t, { f, type: 'triangle', a: 0.004, d: d * 0.55, v: v * 1.2 }); blip(music, t, { f: f * 3, a: 0.002, d: 0.07, v: v * 0.25 }); }
    else if (k === 'vibes') { blip(music, t, { f, a: 0.004, d: d * 1.7, v }); blip(music, t, { f: f * 4, a: 0.002, d: d * 0.4, v: v * 0.16 }); }
    else if (k === 'flute') { blip(music, t, { f, a: 0.07, d: d * 0.9, v: v * 0.95 }); blip(music, t, { f: f * 1.005, type: 'triangle', a: 0.09, d: d * 0.8, v: v * 0.35 }); puff(music, t, { f: f * 2, q: 4, type: 'bandpass', a: 0.04, d: d * 0.4, v: v * 0.25 }); }
    else if (k === 'pad') { blip(music, t, { f, a: 0.35, d: d * 2.2, v: v * 0.8 }); blip(music, t, { f: f * 1.006, a: 0.4, d: d * 2.2, v: v * 0.6 }); }
    else { blip(music, t, { f, a: 0.01, d: d * 1.1, v }); blip(music, t, { f: f * 2, a: 0.006, d: d * 0.4, v: v * 0.2 }); }
  }
  function bar() {
    const s = song, b = s.beat, t = s.at, r = s.r, sec = s.bars[s.bar], quiet = sec.k === 'i' || sec.k === 'o', brk = sec.k === 'b', up1 = sec.k === 'U', part = s.parts[quiet || up1 ? 'A' : brk ? 'B' : sec.k], [root, chord] = part.chords[sec.i % 4];
    s.lead = s.leads[brk ? 'B' : 'ABC'.includes(sec.k) ? sec.k : 'A'];
    const lazy = 0.025, key = s.key + (up1 ? s.lift : 0), base = key + root, up = base > 56 ? 0 : 12, swing = b * s.swing, still = s.mood === 'still', v = s.drums * (quiet ? 0.45 : brk ? 0 : 1), notes = chord.map(n => base + up + n);
    if (s.comp === 'roll' && !brk && !still) for (let i = 0; i < 8; i++) { if (i % 4 && r() < 0.2) continue; keys(t + (i >> 1) * b + (i & 1 ? swing : 0), [notes[[0, 2, 1, 3, 2, 4, 1, 3][i] % notes.length]], b * 1.4, 0.075); }
    else if (s.comp === 'stabs' && !quiet && !brk && !still) for (const k of r() < 0.5 ? [0, 1 + s.swing, 3] : [0, 2 + s.swing]) keys(t + k * b, k ? notes.slice(1) : notes, b * 1.1, 0.066);
    else { keys(t, notes, b * (still ? 4.4 : 3), quiet ? 0.066 : 0.075, brk ? 0.09 : 0.018); if (!still && !brk && r() < 0.7) keys(t + b * 2 + swing, notes.slice(1, 4), b * 1.3, 0.05); }
    if (!(sec.k === 'i' && sec.i < 2)) {
      const low = base - 12, fifth = low + 7, line = still || brk ? [[0, low, 2.4]] : [[[0, low, 1.7], [2.5, r() < 0.5 ? fifth : low, 1]], [[0, low, 0.9], [1 + s.swing, low, 0.6], [2, fifth, 0.9], [3 + s.swing, low + 12, 0.5]], [[0, low, 0.9], [1, low + chord[1], 0.8], [2, fifth, 0.8], [3, low + (r() < 0.5 ? 9 : 10), 0.7]]][s.bass];
      for (const [k, n, d] of line) blip(music, t + k * b, { f: hz(n), a: 0.02, d: b * d, v: 0.19 });
    }
    if (!quiet || sec.k === 'o') { const m = part.tune[sec.i % 4], rest = still ? 0.55 : brk ? 0.5 : 0.12; for (let i = 0; i < 8; i++) if (m[i] != null && r() > rest && !(sec.k === 'o' && i > 3)) { const n = PENTA[m[i]] + key + 24; sing(t + (i >> 1) * b + (i & 1 ? swing : 0) + r() * 0.02, n, b * 1.1, 0.048); if (sec.k === 'C' || sec.k === 'B' && sec.i > 3 && !still) sing(t + (i >> 1) * b + (i & 1 ? swing : 0) + 0.03, n - 5, b, 0.02); } }
    if (v) {
      const K = [r() < 0.4 ? [0, 1 + s.swing, 2 + s.swing] : [0, 2 + s.swing], [0, 1.5, 2.5], [0, 2, 2 + s.swing]][s.kit], fill = sec.last && !quiet, back = s.feel === 'half' ? [2] : s.feel === 'three' ? [1, 2.5] : [1, 3];
      for (const k of K) blip(music, t + k * b, { f: 120, to: 42, a: 0.003, d: 0.2, v: 0.5 * v });
      for (const k of fill ? [...back, 3.33, 3.66] : back) puff(music, t + k * b + lazy, { f: s.kit === 1 ? 2300 : 1700, q: s.kit === 1 ? 2.4 : 0.7, type: 'bandpass', d: s.kit === 1 ? 0.06 : 0.15, v: (k % 1 ? 0.2 : 0.32) * v });
      for (let i = 0; i < 8; i++) if (i % 2 === 0 || r() < 0.75) puff(music, t + (i >> 1) * b + (i & 1 ? swing : 0) + lazy * 0.5, { f: 6500, d: s.kit === 2 && i === 7 ? 0.16 : 0.035, v: (i % 2 ? 0.05 : 0.085) * v });
    }
    for (let i = 0; i < 9; i++) puff(music, t + r() * b * 4, { f: 2500, d: 0.004, v: 0.02 + r() * 0.05 });      // dust on the record
    s.bar++; s.next = s.at += b * 4; if (s.bar >= s.bars.length) s.over = true;
  }

  // ── The place ────────────────────────────────────────────────────────────
  function place() {
    const t = ctx.currentTime; for (const l of layers) { l.out.gain.cancelScheduledValues(t); l.out.gain.setTargetAtTime(0, t, 0.35); setTimeout(() => { l.stop.forEach(s => s.stop()); l.out.disconnect(); }, 2200); }
    layers = []; if (!scene) return;
    const { location: loc = '', indoor, weather, night, season, storm, wind = 0.2 } = scene, r = makeRng(seed, 1750000 + (scene.day % 40000) + scene.slot);
    const bed = (v, type, f, q, sway) => { const out = gain(0, room), b = filter(type, f, q, out), l = { out, stop: [hiss(b, 0.7 + r() * 0.5)] }; out.gain.setTargetAtTime(v, t, 0.5); if (sway) { const o = ctx.createOscillator(), g = gain(v * sway[1], out.gain); o.frequency.value = sway[0]; o.connect(g); o.start(t); l.stop.push(o); } layers.push(l); return l; };
    const every = (min, max, f) => { const l = { out: gain(1, room), stop: [], next: t + 0.5 + r() * max, tick(now) { while (this.next < now + AHEAD) { f(this.out, this.next); this.next += min + r() * (max - min); } } }; layers.push(l); };
    const is = Object.fromEntries(PLACES.map(([k, re]) => [k, re.test(loc)]));
    if (weather === 'rain') { bed(indoor ? 0.05 : 0.11, indoor ? 'lowpass' : 'bandpass', indoor ? 700 : 2600, 0.4); if (!indoor) every(0.03, 0.25, (o, at) => puff(o, at, { f: 3500, d: 0.02, v: 0.05 })); }
    if (storm) every(9, 24, (o, at) => { const far = 0.4 + r() * 0.6; puff(o, at, { f: 95, type: 'lowpass', a: 0.25, d: 2.6 + r() * 2, v: 0.5 * far * (indoor ? 0.7 : 1) }); puff(o, at + 0.5 + r(), { f: 70, type: 'lowpass', a: 0.3, d: 3, v: 0.4 * far }); });
    if (wind > 0.5) bed((indoor ? 0.03 : 0.075) * wind, 'bandpass', indoor ? 320 : 520, 1.4, [0.13, 0.85]);
    if (is.waves) bed(0.09, 'lowpass', 650, 0.3, [0.11, 0.8]); else if (!indoor) bed(weather === 'snow' ? 0.05 : 0.035, 'bandpass', 380, 0.6, [0.07, 0.6]); else bed(0.012, 'lowpass', 220, 0.5);
    if (is.traffic && !indoor) { bed(0.06, 'lowpass', 170, 0.4, [0.05, 0.4]); every(6, 20, (o, at) => puff(o, at, { f: 420, q: 0.8, type: 'bandpass', a: 1.4, d: 2.2, v: 0.09 })); }
    if (is.engine) { bed(0.11, 'lowpass', 130, 1.5, [2.1, 0.12]); every(1.5, 4, (o, at) => puff(o, at, { f: 160, type: 'lowpass', d: 0.12, v: 0.2 })); }
    if (is.crowd) { bed(0.035, 'bandpass', 520, 1.2, [0.7, 0.35]); bed(0.02, 'bandpass', 1100, 1.6, [1.3, 0.5]); if (/bar|cafe|rest/.test(loc)) every(2, 8, (o, at) => { blip(o, at, { f: 2400 + r() * 900, a: 0.002, d: 0.16, v: 0.02 }); }); }
    if (is.hum) bed(0.03, 'bandpass', 120, 6);
    if (is.fire || /fire/.test(scene.sceneId || '')) { bed(0.04, 'lowpass', 400, 0.5, [0.9, 0.3]); every(0.08, 0.9, (o, at) => puff(o, at, { f: 1800, d: 0.012, v: 0.14 })); }
    if (is.beep) every(1.05, 1.05, (o, at) => blip(o, at, { f: 880, a: 0.004, d: 0.07, v: 0.016 }));
    if (is.clock && indoor) every(1, 1, (o, at) => puff(o, at, { f: 2600, q: 3, type: 'bandpass', d: 0.012, v: 0.06 }));
    if (!indoor && !is.engine && weather !== 'rain' && season !== 0) {
      if (night) every(0.5, 1.1, (o, at) => { for (let i = 0; i < 4; i++) blip(o, at + i * 0.045, { f: 4300, a: 0.006, d: 0.024, v: 0.012 }); });
      else every(1.2, 6, (o, at) => { const f = 2300 + r() * 1700, n = 1 + (r() * 4 | 0); for (let i = 0; i < n; i++) blip(o, at + i * 0.13, { f: f * (1 + r() * 0.3), to: f * (0.75 + r() * 0.6), a: 0.012, d: 0.08, v: 0.022 }); });
    }
  }

  // ── Voices ───────────────────────────────────────────────────────────────
  const hush = () => { try { playing?.stop(); } catch { /* not started */ } playing = null; };
  /** → Promise of an AudioBuffer. One job at a time, the lowest `order` first, so that everybody's first line is ready first. */
  function think(text, who, mood, order = 0) {
    if (broken) return Promise.resolve(null);
    if (!worker) start();
    return new Promise(ok => { if (broken) return ok(null); queue.push({ order, ok, msg: { text, how: voiceOf(who, mood), seed: (who.seed ^ (order + 1)) >>> 0 } }); queue.sort((a, b) => a.order - b.order); next(); });
  }
  function next() { if (working || !queue.length) return; working = true; const q = queue.shift(), id = ++speakJob; jobs.set(id, q.ok); worker.postMessage({ id, ...q.msg }); }
  function start() {
    const fail = m => { console.warn('voices:', m); broken = true; for (const f of jobs.values()) f(null); jobs.clear(); for (const q of queue.splice(0)) q.ok(null); };
    try { worker = new Worker(new URL('./voice-worker.js', import.meta.url), { type: 'module' }); } catch (e) { return fail(e.message); }
    worker.onerror = e => fail(e.message);
    worker.onmessage = ({ data }) => { const f = jobs.get(data.id); jobs.delete(data.id); working = false; next(); if (data.error) return fail(data.error); const b = ctx.createBuffer(1, data.pcm.length, RATE); b.copyToChannel(data.pcm, 0); f(b); };
  }
  function voiceOf({ age = 30, male = false, seed: s = 1 }, mood) {
    const r = makeRng(s >>> 0, 1800001), grown = Math.min(1, Math.max(0, (age - 9) / 8)), kid = 330 - Math.min(9, age) * 7, f0 = (kid + ((male ? 112 : 200) - kid) * grown) * (0.88 + r() * 0.26) * (age > 65 ? (male ? 1.1 : 0.92) : 1);
    return { f0, tract: (1.3 - Math.min(9, age) * 0.012) * (1 - grown) + (male ? 0.86 : 1.01) * grown + (r() - 0.5) * 0.07, speed: (age > 70 ? 0.86 : 1) * (0.95 + r() * 0.15), breath: age > 65 ? 0.3 : 0.08 + r() * 0.12, mood };
  }
  function play(buffer, v = 1) { if (!buffer || !on || paused) return 0; hush(); const s = playing = ctx.createBufferSource(), g = gain(v, voice); s.buffer = buffer; s.connect(g); s.onended = () => { g.disconnect(); if (playing === s) playing = null; }; s.start(); return buffer.duration; }
  /** A person on screen takes a turn to speak. Each of them has three lines per scene, made ahead of time. */
  function line(who, main) {
    const mood = Math.max(-1, Math.min(1, scene?.tone ?? 0)), key = `${scene?.day}:${scene?.slot}:${who.seed}:${main}`; let l = lines.get(key);
    if (!l) { const r = makeRng(who.seed >>> 0, 1810000 + ((scene?.day || 0) * 7 + (scene?.slot | 0)) % 80000), p = a => a[(r() * a.length) | 0]; l = { n: 0, bufs: [] }; lines.set(key, l); if (lines.size > 6) lines.delete(lines.keys().next().value);
      for (let i = 0; i < 3; i++) think(who.age < 2 ? p(['ba', 'da da', 'ma ma']) : r() < 0.3 ? `${p(DOES)}?` : `${p(WHO)} ${p(DOES)}${r() < 0.4 ? ' ' + p(HOW) : ''}.`, who, mood, i * 2 + (main ? 1 : 2)).then(b => { if (b) l.bufs.push(b); }); }
    return l;
  }
  function tick() {
    if (!on || paused || ctx.state !== 'running') return; const t = ctx.currentTime;
    pickSong(t + 0.15); if (song.at < t) song.at = t + 0.1; while (song.at < t + AHEAD) { if (song.over) pickSong(t + 0.15); bar(); } for (const l of layers) { if (l.next < t) l.next = t + 0.1; l.tick?.(t); }
  }
  return {
    get on() { return on; }, level, get context() { return ctx; },
    async toggle(want = !on, quietly) { on = want; if (!quietly) store.set('sound', on ? '1' : ''); if (on && !ctx) { boot(); place(); } if (!ctx) return on; if (on && !paused) await ctx.resume(); master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.12); if (!on) { hush(); setTimeout(() => { if (!on) ctx.suspend(); }, 700); } return on; },
    volume(k, v) { level[k] = v; store.set('vol.' + k, v); volumes(); },
    pause(p) { if (p === paused) return; paused = p; if (ctx && on) { if (p) ctx.suspend(); else ctx.resume(); } },
    /** What is on air now: director.info() plus tone; `s` is the seed of the life. */
    scene(info, s) { scene = info; seed = s >>> 0; hush(); for (const q of queue.splice(0)) q.ok(null); lines.clear(); if (ctx && on) place(); else layers = []; },
    prepare(who, main) { if (on && !paused) line(who, main); },
    /** → seconds of speech, 0 when it is not ready yet, undefined when there is no sound. */
    turn(who, main) { if (!on || paused || broken) return undefined; const l = line(who, main); return l.bufs.length ? play(l.bufs[l.n++ % l.bufs.length], main ? 1 : 0.8) : 0; },
    /** Any words, for the subtitles and the hosts. → Promise of a buffer for playSpeech, or null */
    speech(text, who, mood) { return on && !paused && text ? think(text, who, mood, 0) : Promise.resolve(null); },
    playSpeech: (buffer, v) => play(buffer, v),
    /** Static, as loud as the snow on the picture is thick (0 to 1). */
    snow(v) { if (!ctx || !on) return; if (!snowG) { if (!v) return; snowG = gain(0, master); hiss(filter('highpass', 700, 0.4, filter('lowpass', 6000, 0.3, snowG))); } snowG.gain.setTargetAtTime(v * v * 0.075 * (level.room / 60), ctx.currentTime, 0.03); },
    /** The star says these very words (as far as the language allows). → seconds, 0 when silent */
    async say(text, who) { if (!on || paused || !text) return 0; return play(await think(text, who, 0.3, 0)); },
  };
}
