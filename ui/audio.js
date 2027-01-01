// audio.js — everything you hear, made on the spot: lo-fi music, the sound of the place, and voices in the
// show's own language (voice.js). Nothing is created or downloaded until the sound is switched on.
import { makeRng } from '../life.js';
import { RATE } from './voice.js';
import { compose } from './score.js';
import { makeBand } from './band.js';

const AHEAD = 1.8;
// Words the speech model knows from its training, so that the babble flows.
const WHO = ['the bird', 'a stone', 'the light', 'the wind', 'the water', 'a small boat', 'the old man', 'a tall tree', 'the long path', 'that sound', 'the red door', 'the dark room'];
const DOES = ['moves', 'sits', 'falls', 'rises', 'waits', 'turns', 'stays', 'lands', 'flows', 'rests', 'runs', 'finds', 'holds'];
const HOW = ['slowly', 'softly', 'suddenly', 'gently', 'lightly', 'barely', 'in the still air', 'near the old wall', 'on the open sea', 'over the flat land'];

const PLACES = [
  ['waves', /beach|sea|ocean|pier|boat|cruise|harbour|lighthouse|pool|lake|river|hot_spring|aquarium/], ['traffic', /street|neighborhood|parking|bus_stop|city|rooftop|balcony/], ['engine', /^car$|transit|bus$|train$|plane|taxi|road_trip/],
  ['crowd', /bar$|cafe|restaurant|cafeteria|airport|station|museum|supermarket|store|mall|market|stadium|concert|festival|cinema|venue|zoo|casino|party|gym|bakery|bowling|ice_rink|karaoke|nightclub|theatre|library|post_office|barber|polling/], ['fire', /camp|fireplace/], ['beep', /^hospital/], ['clock', /^home\/(living|study|bedroom)|therapy|care_home|office$/],
  ['hum', /office|factory|lab|control_room|kitchen|laundr|warehouse|call_center|mechanic|basement/],
];

export function makeAudio({ store, onSong = () => {} }) {
  let ctx = null, on = false, scene = null, seed = 1, timer = 0, paused = false, speakJob = 0;
  let master, music, stage, talk, thin, tape, room, voice, noise, layers = [], worker = null, jobs = new Map(), queue = [], working = false, lines = new Map(), playing = null, broken = false, snowG = null;
  const level = { music: +(store.get('vol.music') ?? 60), room: +(store.get('vol.room') ?? 60), voice: +(store.get('vol.voice') ?? 70) };

  // ── Plumbing ─────────────────────────────────────────────────────────────
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
  function boot() {
    ctx = new AudioContext(); const squash = ctx.createDynamicsCompressor(); squash.threshold.value = -16; squash.ratio.value = 4; squash.connect(ctx.destination);
    master = gain(0, squash);
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); { const r = makeRng(7, 1700000), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; }
    tape = filter('lowpass', 12000, 0.4, master); thin = filter('highpass', 35, 0.4, tape); talk = gain(1, thin); stage = gain(1, talk); music = gain(0, stage); room = gain(0, master); band = makeBand(ctx, music);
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
  // score.js writes, band.js plays. Songs last two to four minutes and follow each other. Another mood, a guitar on somebody's knee or
  // the studio brings another one, at the next bar, once the band has worked out its first notes.
  let band = null, song = null, coming = null, songs = 0, recent = [], stung = '';
  const near = re => re.test(`${scene?.sceneId || ''} ${scene?.location || ''}`);
  function moodNow() {
    const h = scene?.clock ?? scene?.hour ?? 12; if (near(/^show\//) || near(/ show\//)) return 'bright'; if (near(/sleep|insomnia/) || h < 6 || h >= 23) return 'still';
    if ((scene?.tone ?? 0) < 0 || near(/funeral|cemetery|bedside|final_/)) return 'low';
    return (scene?.tone ?? 0) > 0 || near(/festival|party|beach|playground|amusement|picnic|birthday/) ? 'bright' : 'warm';
  }
  /** What makes the band stop and start something else. */
  const occasion = () => { const m = moodNow(), show = near(/show\/(studio|portrait|advert)/) && (near(/advert/) ? 'jingle' : 'studio'), hands = /guitar|piano/.exec(scene?.pose || '')?.[0]; return show || hands || `${m}${m === 'bright' || m === 'warm' ? near(/concert|festival|party|dance|nightclub/) ? '!' : '' : ''}`; };
  function book() {
    const sig = occasion(); if (coming?.sig === sig || !coming && song && !song.over && song.sig === sig) return; const n = songs++, big = Math.abs(scene?.tone ?? 0) >= 2;
    const s = compose({ seed, n, key: (scene?.day || 0) * 31 + (scene?.slot | 0) * 7, mood: moodNow(), age: scene?.age, name: scene?.name, guest: scene?.guest, special: big, location: scene?.location, sceneId: scene?.sceneId, pose: scene?.pose, hour: scene?.clock ?? scene?.hour, weather: scene?.weather, climate: scene?.climate, holiday: scene?.holiday, recent, jingle: sig === 'jingle' });
    s.sig = sig; s.list = []; for (let b; (b = s.bar());) s.list.push(b); s.i = 0; coming = s; const first = s.list.slice(0, 10).flatMap(b => b.notes), all = s.list.flatMap(b => b.notes);
    const warm = () => { if (coming !== s && song !== s) return; if (!s.ready) s.ready = band.warm(first); const done = s.ready && band.warm(all); if (!done) setTimeout(warm, s.ready ? 60 : 12); }; warm();
  }
  function bar(t) {
    book(); if (coming?.ready && (!song || song.over || song.sig !== coming.sig)) { const at = Math.max(t + 0.1, song?.at || 0) + (song?.over ? 1.2 : 0); song = coming; coming = null; song.at = at; band.seat(song, at); recent = [...recent.slice(-5), song.style]; colour(); onSong(song); }
    if (!song || song.over) return false; const s = song, b = s.list[s.i++]; for (const x of b.notes) band.play(x, s.at, s.beat);
    if (s.grit) for (let i = 0; i < 8; i++) puff(music, s.at + (i + Math.abs(Math.sin(s.i * 9.1 + i * 3.7))) * s.beat * b.beats / 9, { f: 2500, d: 0.004, v: 0.012 + 0.03 * Math.abs(Math.sin(s.i * 5.3 + i)) });      // dust on the record
    s.at += b.beats * s.beat; if (s.i >= s.list.length) s.over = true; return true;
  }
  /** Where the music comes from: a small radio in the car and the shop, far away under water, an old record, or the best seats. */
  function colour() {
    if (!ctx) return; const t = ctx.currentTime, radio = near(/ (car|supermarket|store|lift|gas_station|salon|barber|laundromat|waiting|mechanic)$/), under = near(/swim/) && scene?.pose === 'swim', [lo, hi, v] = under ? [30, 750, 1.1] : radio ? [330, 3300, 0.95] : song?.grit ? [45, 5200, 1] : [35, 12000, 1];
    thin.frequency.setTargetAtTime(lo, t, 0.25); tape.frequency.setTargetAtTime(hi, t, 0.25); stage.gain.setTargetAtTime(v, t, 0.25);
    const calm = !near(/concert|festival|party|dance|nightclub|show\//) && (moodNow() === 'still' || scene?.quiet); band?.bus.drums.gain.setTargetAtTime(calm ? 0.36 : 0.62, t, 0.8);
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
  function play(buffer, v = 1) { if (!buffer || !on || paused) return 0; hush(); const s = playing = ctx.createBufferSource(), g = gain(v, voice); s.buffer = buffer; s.connect(g); s.onended = () => { g.disconnect(); if (playing === s) playing = null; }; s.start(); const t = ctx.currentTime; talk.gain.cancelScheduledValues(t); talk.gain.setTargetAtTime(0.62, t, 0.08); talk.gain.setTargetAtTime(1, t + buffer.duration, 0.35); return buffer.duration; }
  /** A person on screen takes a turn to speak. Each of them has three lines per scene, made ahead of time. */
  function line(who, main) {
    const mood = Math.max(-1, Math.min(1, scene?.tone ?? 0)), key = `${scene?.day}:${scene?.slot}:${who.seed}:${main}`; let l = lines.get(key);
    if (!l) { const r = makeRng(who.seed >>> 0, 1810000 + ((scene?.day || 0) * 7 + (scene?.slot | 0)) % 80000), p = a => a[(r() * a.length) | 0]; l = { n: 0, bufs: [] }; lines.set(key, l); if (lines.size > 6) lines.delete(lines.keys().next().value);
      for (let i = 0; i < 3; i++) think(who.age < 2 ? p(['ba', 'da da', 'ma ma']) : r() < 0.3 ? `${p(DOES)}?` : `${p(WHO)} ${p(DOES)}${r() < 0.4 ? ' ' + p(HOW) : ''}.`, who, mood, i * 2 + (main ? 1 : 2)).then(b => { if (b) l.bufs.push(b); }); }
    return l;
  }
  function tick() {
    if (!on || paused || ctx.state !== 'running') return; const t = ctx.currentTime;
    if (song && !song.over && song.at < t) song.at = t + 0.1; for (let k = 0; k < 6 && (!song || song.over || song.at < t + AHEAD); k++) if (!bar(t)) break; for (const l of layers) { if (l.next < t) l.next = t + 0.1; l.tick?.(t); }
  }
  return {
    get on() { return on; }, get song() { return song; }, level, get context() { return ctx; },
    async toggle(want = !on, quietly) { on = want; if (!quietly) store.set('sound', on ? '1' : ''); if (on && !ctx) { boot(); place(); } if (!ctx) return on; if (on && !paused) await ctx.resume(); master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.12); if (!on) { hush(); setTimeout(() => { if (!on) ctx.suspend(); }, 700); } return on; },
    volume(k, v) { level[k] = v; store.set('vol.' + k, v); volumes(); },
    pause(p) { if (p === paused) return; paused = p; if (ctx && on) { if (p) ctx.suspend(); else ctx.resume(); } },
    /** What is on air now: director.info() plus tone; `s` is the seed of the life. */
    scene(info, s) { scene = info; seed = s >>> 0; hush(); for (const q of queue.splice(0)) q.ok(null); lines.clear(); if (ctx && on) { place(); colour(); const big = Math.abs(info.tone) >= 2 && info.event && `${info.day}:${info.event}`; if (big && big !== stung) { stung = big; band.sting(ctx.currentTime + 0.15, info.tone, song?.key); } } else layers = []; },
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
