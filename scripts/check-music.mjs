#!/usr/bin/env node
// check-music.mjs — is what the composer writes music? Many songs in every style: lengths, chord notes on strong beats, no clashes, sane ranges, variety.
import { compose, STYLES, stylesFor, themeOf, SCALES } from '../ui/score.js';
import { HIT, RATE } from '../ui/band.js';
import fs from 'node:fs'; const band = fs.readFileSync(new URL('../ui/band.js', import.meta.url), 'utf8'), known = i => new RegExp(`\\b${i}:`).test(band);
let bad = 0; const say = (ok, m) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${m}`); }, used = new Set(), secs = [], titles = new Set(); let strong = 0, inChord = 0, clash = 0, leadN = 0, wide = 0, leap = 0, silent = 0, bars = 0; const N = 40, tunes = new Set();
for (const style of Object.keys(STYLES)) for (let n = 0; n < N; n++) {
  const c = { seed: n * 7919 + 13, n, key: n * 31, style, mood: ['warm', 'low', 'still', 'bright'][n % 4], age: n * 2, name: 'Lou', guest: n % 3 ? { seed: n + 5, name: 'Bea' } : null }, s = compose(c), t = compose(c); titles.add(s.title); let len = 0, prev = null, b, sig = [], quiet = 0;
  while ((b = s.bar())) {
    if (JSON.stringify(b) !== JSON.stringify(t.bar())) { say(false, `${style} ${n} is not deterministic`); break; } len += b.beats * s.beat; bars++;
    if (!b.notes.length) quiet++; const keys = b.notes.filter(x => x.part === 'keys');
    for (const x of b.notes) { used.add(x.i); if (!(x.t >= 0 && x.t < b.beats + 0.01 && x.d > 0 && x.v > 0 && x.v <= 1.3 && Number.isFinite(x.n))) say(false, `${style}: strange note ${JSON.stringify(x)}`); if (x.part === 'bass' && (x.n < 23 || x.n > 64)) wide++;
      if (x.part !== 'lead') continue; leadN++; sig.push(x.n); if (x.n < 55 || x.n > 90) wide++; if (prev != null && Math.abs(x.n - prev) > 14) leap++; prev = x.n;
      if (Math.abs(x.t - Math.round(x.t)) < 0.01 && x.d >= 0.45) { strong++; const on = keys.filter(k => k.t <= x.t + 0.05 && k.t + k.d >= x.t - 0.6 || Math.floor(k.t) === Math.floor(x.t)), pcs = new Set(on.map(k => k.n % 12)); if (!on.length || pcs.has(x.n % 12)) inChord++; if (on.some(k => Math.abs(k.n - x.n) === 1 && Math.abs(k.t - x.t) < 0.3)) clash++; } }
  }
  if (quiet > 1) silent++; secs.push([style, len]); tunes.add(sig.slice(0, 16).join());
}
const L = secs.map(x => x[1]); say(Math.min(...L) > 55 && Math.max(...L) < 420, `songs last ${Math.min(...L) | 0} to ${Math.max(...L) | 0} s, on average ${(L.reduce((a, b) => a + b) / L.length) | 0} s`);
say(inChord / strong > 0.85, `strong beats of the tune in the chord: ${(100 * inChord / strong).toFixed(1)} %`); say(clash / strong < 0.02, `half-tone clashes: ${(100 * clash / strong).toFixed(2)} %`); say(wide === 0, `notes out of range: ${wide}`); say(leap / leadN < 0.02, `leaps wider than a ninth: ${(100 * leap / leadN).toFixed(2)} %`); say(!silent, `songs with silent bars: ${silent}`);
say(tunes.size > secs.length * 0.97, `${tunes.size} different tunes in ${secs.length} songs, ${titles.size} titles`); const miss = [...used].filter(i => !known(i)); say(!miss.length, `${used.size} instruments, all in the band${miss.length ? ': missing ' + miss : ''}`);
const seen = {}; for (let i = 0; i < 4000; i++) { const loc = ['home/kitchen', 'office', 'cafe', 'beach', 'car', 'park', 'home/living_room', 'arcade', 'nightclub', 'desert', 'chapel', 'gym'][i % 12], w = stylesFor({ mood: i % 9 ? 'warm' : 'low', age: i % 90, location: loc, hour: i % 24, climate: 'temperate' }); const k = Object.entries(w).sort((a, b) => b[1] * ((i * 7 + b[0].length * 31) % 17) - a[1] * ((i * 7 + a[0].length * 31) % 17))[0][0]; seen[k] = 1; } say(Object.keys(seen).length >= 15, `${Object.keys(seen).length} styles turn up in ordinary places`);
say(new Set(Array.from({ length: 500 }, (_, i) => themeOf(i).steps.join() + themeOf(i).r4)).size > 480, 'people have themes of their own');
// In tune? The strongest partial near the note (or its octave, or its twelfth: a music box) must sit within a tenth of a semitone.
const off = []; for (const [k, I] of Object.entries(HIT)) for (const n of /bass/.test(k) ? [30, 39, 48] : [51, 60, 69, 78]) {
  const f = 440 * 2 ** ((n - 69) / 12), a = I.make(f), from = 1200, N = Math.min(a.length - from, 24000), power = g => { let re = 0, im = 0; const w = 2 * Math.PI * g / RATE; for (let i = 0; i < N; i++) { const h = Math.sin(Math.PI * i / N) ** 2; re += a[from + i] * h * Math.cos(w * i); im += a[from + i] * h * Math.sin(w * i); } return re * re + im * im; };
  let best = 0, cents = 0; for (const oct of [1, 2]) for (let c = -60; c <= 60; c += 4) { const p = power(f * oct * 2 ** (c / 1200)); if (p > best) { best = p; cents = c; } } if (Math.abs(cents) > 10) off.push(`${k} ${n}: ${cents}`); }
say(!off.length, `struck and plucked instruments are in tune${off.length ? ' except (cents) ' + off.join(', ') : ''}`); process.exit(bad ? 1 : 0);
