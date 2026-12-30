// world.js — climate, weather hour by hour, sun and seasons. Pure; see docs/CONTRACT.md.
//
// A broadcast day runs from 06:00 to 06:00, so the hours 0–5 belong to the END of `day`.
// Fronts are slow noise over absolute time, showers and gusts fast noise on top; each climate says how often
// a front is wet. Lying snow looks back at most SNOW_BACK days, so any day costs the same.
// Offsets: 1900000+day daily draws · 1940000 fronts · 1957000 warm and cold spells · 1965000 climate, years,
// showers · 1970000 fast noise · 2030000 gusts · 2063000+day headlines
import { makeRng } from './life.js';

const YEAR = 365, SNOW_BACK = 36;
const clamp = (v, lo = 0, hi = 1) => v < lo ? lo : v > hi ? hi : v;
const ramp = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const wave = (doy, peak) => Math.cos((doy - peak) / YEAR * 2 * Math.PI);       // 1 at the peak, -1 half a year away
const bump = (doy, mid, wide) => { const d = Math.abs(((doy - mid) % YEAR + YEAR * 1.5) % YEAR - YEAR / 2); return Math.exp(-((d / wide) ** 2)); };

let bSeed = null, bDoy = 0;
/** Day of the year of the birth: 0 = January 1. */
export function birthDoy(seed) { if (seed !== bSeed) { bDoy = Math.floor(makeRng(seed, 130000)() * YEAR); bSeed = seed; } return bDoy; }
export const doyOf = (seed, day) => (birthDoy(seed) + day) % YEAR;
/** 0 winter, 1 spring, 2 summer, 3 autumn. */
export function seasonOf(seed, day) { const d = doyOf(seed, day); return d < 60 || d >= 335 ? 0 : d < 152 ? 1 : d < 244 ? 2 : 3; }

// ─── CLIMATES ─────────────────────────────────────────────────────────────────
// share of lives, name, lat, mean and yearly swing °C, daily swing, wet and grey: [winter, summer] share of time,
// front: days per front, fog: chance of a foggy morning [winter, summer], heat: chance of an afternoon thunderstorm in midsummer,
// wind, spell: size of warm and cold spells, spring: day of the year of the blossom, regions: [coast, city, plains, hills, mountains]
const CLIMATES = {
  temperate:     { share: 30, name: 'Temperate',     lat: 50, mean: 10.3, swing: 10.6, daily: 8,  wet: [0.27, 0.17], grey: [0.34, 0.2],  front: 3.2, fog: [0.16, 0.05], heat: 0.24, wind: 0.26, spell: 6,   spring: 112, regions: [2, 4, 2, 2, 1] },
  maritime:      { share: 17, name: 'Maritime',      lat: 55, mean: 9.8,  swing: 6,   daily: 5,  wet: [0.38, 0.25], grey: [0.34, 0.3],  front: 2.2, fog: [0.13, 0.13], heat: 0.07, wind: 0.42, spell: 4.5, spring: 108, regions: [7, 2, 1, 2, 0.6] },
  mediterranean: { share: 15, name: 'Mediterranean', lat: 38, mean: 16.5, swing: 8.5, daily: 9,  wet: [0.24, 0.03], grey: [0.24, 0.07], front: 3.4, fog: [0.10, 0.04], heat: 0.05, wind: 0.24, spell: 4.5, spring: 82,  regions: [5, 3, 1, 3, 1] },
  continental:   { share: 16, name: 'Continental',   lat: 47, mean: 8,    swing: 15,  daily: 10, wet: [0.21, 0.13], grey: [0.3, 0.16],  front: 3.8, fog: [0.13, 0.04], heat: 0.4,  wind: 0.24, spell: 7.5, spring: 122, regions: [0, 3, 5, 2, 2] },
  nordic:        { share: 10, name: 'Nordic',        lat: 62, mean: 3.5,  swing: 11.5, daily: 6, wet: [0.27, 0.22], grey: [0.36, 0.24], front: 3.2, fog: [0.10, 0.07], heat: 0.08, wind: 0.3,  spell: 6,   spring: 140, regions: [4, 2, 1, 2, 3] },
  desert:        { share: 5,  name: 'Desert',        lat: 32, mean: 21,   swing: 10.5, daily: 15, wet: [0.09, 0.02], grey: [0.16, 0.06], front: 4,  fog: [0.07, 0.01], heat: 0.05, wind: 0.26, spell: 4.5, spring: 70,  regions: [1, 3, 4, 2, 2] },
  tropical:      { share: 7,  name: 'Tropical',      lat: 12, mean: 26.5, swing: 1.8, daily: 7,  wet: [0.06, 0.21], grey: [0.16, 0.25], front: 3,  fog: [0.12, 0.05], heat: 0.62, wind: 0.22, spell: 1.8, spring: 75,  regions: [6, 3, 1, 2, 1] },
};
export const CLIMATE_IDS = Object.keys(CLIMATES);
const REGIONS = ['coast', 'city', 'plains', 'hills', 'mountains'];
const REGION_NAME = { coast: 'coast', city: 'city', plains: 'plains', hills: 'hills', mountains: 'highlands' };
const draw = (u, weights) => { u *= weights.reduce((a, b) => a + b, 0); for (let i = 0; i < weights.length; i++) if ((u -= weights[i]) < 0) return i; return weights.length - 1; };

let cSeed = null, C = null;
function climate(seed) {
  if (seed === cSeed) return C;
  const r = makeRng(seed, 1965000); r();
  const id = CLIMATE_IDS[draw(r(), CLIMATE_IDS.map(k => CLIMATES[k].share))], base = CLIMATES[id], region = REGIONS[draw(r(), base.regions)];
  const up = { coast: 0, city: 0.8, plains: 0, hills: -1.4, mountains: -4.2 }[region], sea = region === 'coast' ? 0.82 : 1;
  C = { ...base, id, region, mean: base.mean + up + (r() - 0.5) * 1.6, swing: base.swing * sea, daily: base.daily * sea, wind: base.wind * { coast: 1.25, city: 0.85, plains: 1.1, hills: 1, mountains: 1.2 }[region],
    spring: base.spring - up * 3, warm: id === 'tropical' || id === 'desert',
    info: Object.freeze({ id, name: `${base.name} ${REGION_NAME[region]}`, region }) };
  cSeed = seed; return C;
}
/** { id, name, region } — for life. */
export const climateOf = seed => climate(seed).info;

// ─── ONE DAY, HOUR BY HOUR ────────────────────────────────────────────────────
const at = (seed, off) => makeRng(seed, off)();
const memo = new Map();              // base → the last interval: neighbouring hours share it
/** Smooth noise; one random value per whole t. */
function noise(seed, base, t) {
  const i = Math.floor(t), f = t - i; let m = memo.get(base); if (!m) memo.set(base, m = { seed: null, i: 0, a: 0, b: 0 });
  if (m.seed !== seed || m.i !== i) { m.a = m.seed === seed && m.i === i - 1 ? m.b : at(seed, base + i); m.b = at(seed, base + i + 1); m.seed = seed; m.i = i; }
  return m.a + (m.b - m.a) * f * f * (3 - 2 * f);
}
// The mix of slow and fast noise is not uniform: this table turns it into a rank 0..1, so that "wet 27% of the time" means it.
const mixed = (seed, t, front) => 0.74 * noise(seed, 1940000, t / front) + 0.26 * noise(seed, 1970000, t * 1.6);
const RANK = Array.from({ length: 4000 }, (_, i) => mixed(20260101, i * 0.37, 3)).sort((a, b) => a - b).filter((_, i) => i % 50 === 0);
function rank(v) { let lo = 0, hi = RANK.length - 1; if (v <= RANK[0]) return 0; if (v >= RANK[hi]) return 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (RANK[m] <= v) lo = m; else hi = m; } return (lo + (v - RANK[lo]) / (RANK[hi] - RANK[lo] || 1)) / (RANK.length - 1); }

const season2 = ([w, s], doy) => w + (s - w) * (0.5 + 0.5 * wave(doy, 200));
const normal = (c, doy) => c.mean + c.swing * wave(doy, c.id === 'tropical' ? 120 : c.id === 'maritime' ? 212 : 204);
const KIND = ['clear', 'cloudy', 'rain', 'snow', 'fog'], CLEAR = 0, CLOUDY = 1, RAIN = 2, SNOW = 3, FOG = 4;
const SLOTS = 1024, cache = new Array(SLOTS);

/** The snow machine is sometimes delivered to the wrong set: in every fifth decade of winters, for a day or two. */
function wrongSnow(seed, day) {
  const t = birthDoy(seed) + day + 20, winter = Math.floor(t / YEAR), r = makeRng(seed, 1969500 + Math.floor(winter / 10));
  if (r() >= 0.2 || winter % 10 !== Math.floor(r() * 10)) return false;
  const from = Math.floor(r() * 62), p = t % YEAR;
  return p >= from && p < from + (r() < 0.5 ? 1 : 2);
}
const zeros = () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];      // plain arrays are quicker to make than typed ones
/** Everything but the lying snow and the puddles: 25 samples from 06:00 to 06:00. */
function rawDay(seed, day) {
  const key = ((day + seed * 7) % SLOTS + SLOTS) % SLOTS, hit = cache[key];
  if (hit && hit.day === day && hit.seed === seed) return hit;
  const c = climate(seed), doy = ((birthDoy(seed) + day) % YEAR + YEAR) % YEAR, r = makeRng(seed, 1900000 + day), n = 25;
  const o = { seed, day, kind: zeros(), temp: zeros(), precip: zeros(), cloud: zeros(), wind: zeros(), storm: zeros(), freak: false };
  const wetShare = season2(c.wet, doy), grey = season2(c.grey, doy), summer = c.id === 'tropical' ? clamp(0.55 + 0.6 * wave(doy, 235)) : clamp(wave(doy, 198) * 1.35), avg = normal(c, doy);
  const uFog = r(), fogLifts = 7.5 + r() * r() * 9 + (summer < 0.2 ? r() * 5 : 0), uHeat = r(), hot0 = 13 + r() * 5.5, hotLen = 1 + r() * 2.6; r(); const size = 0.55 + r() * 0.45, sulk = r();
  const freak = o.freak = c.warm && avg > 8 && wrongSnow(seed, day);
  const dawn = rank(mixed(seed, day + 0.29, c.front)), foggy = !freak && uFog < season2(c.fog, doy) * 1.5 && dawn < 1 - wetShare && dawn > 0.18;
  const warmth = noise(seed, 1957000, (day + 0.5) / 5.5) - 0.5, storms = !freak && uHeat < c.heat * summer * (1 + warmth);
  let minT = 99;
  for (let i = 0; i < n; i++) {
    const h = i + 6, T = day + h / 24, odd = freak ? ramp(6, 13, h) * (1 - ramp(21, 30, h)) : 0, w = odd > 0.5 ? 0.97 : rank(mixed(seed, T, c.front)), P = odd > 0.5 ? 0.15 : wetShare;
    const gust = noise(seed, 2030000, T * 0.9), cell = noise(seed, 1965400, (T * 5.3) % 4000);
    let cloud = w > 1 - P ? 0.72 + 0.28 * (w - 1 + P) / P : w > 1 - P - grey ? 0.55 + 0.3 * (w - 1 + P + grey) / grey : 0.45 * (w / (1 - P - grey)) ** 2;
    let precip = w > 1 - P ? clamp((0.2 + 0.75 * Math.sqrt((w - 1 + P) / P)) * (0.35 + cell * 1.1) * (cell < 0.2 ? 0 : 1)) : 0;
    if (odd > 0.93) precip = Math.max(precip, 0.4);
    let wind = clamp(c.wind * (0.35 + 1.5 * gust) + (precip > 0 ? 0.12 : 0) + (c.wind > 0.35 && summer < 0.3 ? (gust - 0.55) * 0.5 : 0) + 0.05 * Math.sin(Math.PI * clamp((h - 8) / 12)));
    let storm = precip > 0.25 && wind > 0.85;
    // Heat builds, breaks in the afternoon, and is forgotten by dinner.
    const p = storms ? (h - hot0) / hotLen : -9;
    let cool = 0;
    if (p > -1.2 && p < 0) cloud = Math.max(cloud, 0.6 + 0.3 * (1 + p));
    if (p >= 0 && p < 1) { precip = Math.max(precip, size * (p < 0.55 ? 1 : 0.7)); cloud = Math.max(cloud, 0.95); wind = clamp(Math.max(wind, 0.45 + size * 0.45)); storm = storm || size > 0.68; }
    if (p >= 0) cool = 4.5 * Math.min(1, 0.4 + p * hotLen * 0.6) * Math.exp(-(p * hotLen) / 7);
    const spell = (noise(seed, 1957000, T / 5.5) - 0.5) * 2, year = noise(seed, 1965000 + 10, (day + birthDoy(seed)) / YEAR) - 0.5;
    const curve = h <= 15 ? -Math.cos((h - 6) / 9 * Math.PI) : Math.cos((h - 15) / 15 * Math.PI);
    let t = avg + spell * c.spell + year * 2 + curve * c.daily / 2 * (1 - cloud * 0.55) - (precip > 0 && summer > 0.2 ? 1.5 : 0) - cool;
    if (odd) t += (0.4 + curve * 0.6 - t) * odd;
    if (precip > 0 && t < 2 && (doy >= 152 && doy < 244 || c.warm && c.region !== 'mountains' && !freak)) t = 2;       // it never snows in summer, nor by itself in the warm lowlands
    let kind = cloud > 0.55 ? CLOUDY : CLEAR;
    if (precip > 0.08) kind = t < 1.4 ? SNOW : RAIN; else precip = 0;
    if (foggy && kind !== RAIN && kind !== SNOW && h < fogLifts) { kind = FOG; cloud = Math.max(cloud, 0.8); wind *= 0.3; }
    else if (foggy && h < fogLifts + 1.5 && kind === CLEAR && sulk < 0.4) { kind = CLOUDY; cloud = 0.6; }
    if (t < minT) minT = t;
    o.kind[i] = kind; o.temp[i] = t; o.precip[i] = precip; o.cloud[i] = clamp(cloud); o.wind[i] = wind; o.storm[i] = +storm;
  }
  o.mild = minT > 9;                                   // nothing lies after a day like this
  return cache[key] = o;
}
/** One hour later: how much snow lies (cm) and how wet the ground is. */
function layHour(o, i, s) {
  const t = o.temp[i], p = o.precip[i];
  if (o.kind[i] === SNOW) s.snow += p * 1.7; else if (p) { s.snow -= p * 0.8; s.wet = Math.min(1, s.wet + p * 1.4); }
  if (t > 0.5) { const melt = Math.min(s.snow, (t - 0.5) * 0.075 + (o.cloud[i] < 0.4 && i < 11 ? 0.12 : 0)); s.snow -= melt; if (melt > 0.05) s.wet = Math.min(1, s.wet + 0.25); }
  s.snow = Math.max(0, s.snow * (0.9965 - s.snow * 6e-5));
  if (!p) s.wet = Math.max(0, s.wet * (t > 15 ? 0.6 : 0.8) - 0.02);
}
function dayOf(seed, day) {
  const o = rawDay(seed, day);
  if (o.snow) return o;
  const s = { snow: 0, wet: 0 };
  let from = day; while (day - from < SNOW_BACK && from > day - SNOW_BACK && !rawDay(seed, from - 1).mild) from--;
  for (let d = from === day ? day - 1 : from; d < day; d++) { const b = rawDay(seed, d); for (let i = 0; i < 24; i++) layHour(b, i, s); }
  o.snow = zeros(); o.wet = zeros();
  for (let i = 0; i < 25; i++) { o.snow[i] = s.snow; layHour(o, i, s); o.wet[i] = s.wet; }
  return o;
}

const hourIn = hour => ((hour - 6) % 24 + 24) % 24;     // hours since 06:00
const mixAt = (a, x) => { const i = Math.floor(x); return a[i] + (a[i + 1] - a[i]) * (x - i); };

/** Height of the sun in degrees. */
function sunHeight(c, seed, day, hour) {
  const { rise, set } = sunTimes(seed, day), h = (hour % 24 + 24) % 24;
  if (h <= rise || h >= set) return -5;
  const noon = 90 - Math.abs(c.lat - 23.4 * wave(doyOf(seed, day), 172));
  return noon * Math.sin((h - rise) / (set - rise) * Math.PI);
}
/** The weather at a moment. Hours 0–5 are the night that follows `day`. */
export function weatherAt(seed, day, hour) {
  const o = dayOf(seed, day), x = hourIn(hour), i = Math.floor(x), kind = o.kind[i], cloud = o.cloud[i];
  let rainbow = false;
  if (o.temp[i] > 4 && !o.storm[i] && kind !== FOG && kind !== SNOW) {
    const past = i && o.kind[i - 1] === RAIN && kind !== RAIN && x - i < 0.75 && cloud < 0.78, parting = kind === RAIN && o.precip[i] < 0.4 && i < 24 && o.kind[i + 1] === CLEAR;
    if (past || parting) { const s = sunHeight(climate(seed), seed, day, hour); rainbow = s > 3 && s < 42; }
  }
  return { kind: KIND[kind], temp: mixAt(o.temp, x), wind: mixAt(o.wind, x), precip: o.precip[i], cloud, storm: !!o.storm[i], rainbow, snowDepth: mixAt(o.snow, x), wet: clamp(o.wet[i]) };
}

/** weatherAt without snowDepth, wet and rainbow: no look back over the past days, so cheap for any single day. */
export function skyAt(seed, day, hour) {
  const o = rawDay(seed, day), x = hourIn(hour), i = Math.floor(x);
  return { kind: KIND[o.kind[i]], temp: mixAt(o.temp, x), wind: mixAt(o.wind, x), precip: o.precip[i], cloud: o.cloud[i], storm: !!o.storm[i] };
}
const countKinds = o => { const n = [0, 0, 0, 0, 0]; for (let i = 1; i < 16; i++) n[o.kind[i]]++; return n; };
function mainKind(n) {
  const falls = n[RAIN] + n[SNOW];
  return falls >= 4 ? (n[SNOW] >= n[RAIN] ? SNOW : RAIN) : n[FOG] >= 5 ? FOG : n[CLOUDY] + n[FOG] * 0.5 + falls > n[CLEAR] && n[CLOUDY] ? CLOUDY : n[CLEAR] ? CLEAR : n.indexOf(Math.max(...n));
}
/** dayWeather(seed, day).kind, just as cheap. */
export const kindOfDay = (seed, day) => KIND[mainKind(countKinds(rawDay(seed, day)))];

/** The day in short; `kind` is what the waking hours (07–22) mostly look like. */
export function dayWeather(seed, day) {
  const o = dayOf(seed, day);
  if (o.sum) return o.sum;
  const n = countKinds(o); let lo = 99, hi = -99, wind = 0, storm = false, depth = 0;
  for (let i = 0; i < 25; i++) { const t = o.temp[i]; if (t < lo) lo = t; if (t > hi) hi = t; if (i > 0 && i < 16) { wind += o.wind[i] / 15; if (o.storm[i]) storm = true; } if (o.snow[i] > depth) depth = o.snow[i]; }
  const kind = mainKind(n);
  const sum = { kind: KIND[kind], lo: Math.floor(lo), hi: Math.ceil(hi), wind, storm, snowDepth: depth, headline: '' };
  sum.headline = headline(seed, day, o, sum, n);
  return o.sum = Object.freeze(sum);
}

// ─── HEADLINES ────────────────────────────────────────────────────────────────
const HEAD = {
  freak: ['Snow at {lo} degrees. The machine was meant for another show', 'Unscheduled snow. The palm trees have been told to act natural', 'The weather department pressed the wrong button and is standing by it'],
  storm: ['Thunder at {hour}. The dog has been informed', 'A storm around {hour}, with the big sound effects', 'Heat until {hour}, then consequences', 'Lightning expected. Somebody left the good fuse in', 'Storm at {hour}. Washing on the line is on its own', 'Thunder from {hour}, mostly for dramatic effect'],
  gale: ['Hats are a poor investment today', 'Wind strong enough to have opinions', 'Rain, but sideways', 'Umbrellas will be sacrificed', 'The bins are on the move again'],
  windy: ['Windy. All haircuts are provisional', 'A breeze with somewhere to be', 'Dry, but the wind wants a word', 'Good day for kites, bad day for newspapers', 'The wind machine has been serviced, and it shows'],
  shower: ['Mostly {rest}, with one shower at {hour} for morale', 'A shower around {hour}. It will pass; most things do', '{hour}: a short rain nobody ordered', 'Carry an umbrella to {hour}, then forget it somewhere', 'One cloud has plans for {hour}'],
  lifts: ['Fog until {hour}, then a town', 'The fog lifts at {hour}. Everything is still there', 'Morning fog. The set is not ready yet', 'Thick fog early. Budget reasons', 'Fog first, scenery later'],
  fog: ['Fog all day. Assume the hills', 'Visibility: a neighbour, possibly', 'The horizon is off sick today', 'Fog. The lighthouse is getting overtime', 'Nothing to see today, and plenty of it'],
  firstSnow: ['Snow overnight. The town has gone quiet to listen', 'Fresh snow. The first footprints are the cat’s', 'It is snowing properly now', 'Snow, and everyone has forgotten how to drive', 'Snowing. The children know already'],
  deep: ['{depth} centimetres on the ground, and more on the way', 'The car is a gentle white hill', 'Snow on snow. The shovel is no longer a decoration', '{depth} cm. The garden gnome was last seen Tuesday', 'More snow. The path is now a tradition'],
  lying: ['{sky}, with {depth} cm of yesterday on the ground', 'Snow underfoot, {sky} overhead', 'The snowman is holding up better than expected', 'Cold and bright white. Squint accordingly', '{depth} cm still lying. Nobody has moved it, so it stays'],
  thaw: ['Thaw. Everything drips', 'The snowman is losing an argument with {hi} degrees', 'The snow is leaving by the gutters', 'Slush: the worst of both worlds'],
  frost: ['{lo} degrees at night. The puddles have been laminated', 'Hard frost. Breath will be visible, as proof', 'Cold enough to regret the short jacket', 'Clear and freezing. The stars are sharper than the knives', '{hi} at best. Tea is a strategy'],
  heat: ['{hi} degrees. Move slowly and blame no one', 'Too hot to argue, though some will try', '{hi} degrees. The ice cream van has right of way', 'Hot. The cat has become a liquid', 'Heat all day. The shade is fully booked', '{hi} degrees and the asphalt remembers shoes'],
  warm: ['Warm, up to {hi}. The good chairs may go outside', '{hi} degrees and no complaints on file', 'Sun and a light wind. Suspiciously pleasant', 'A fine day, delivered on time', 'Sunny. Someone will mow', 'Blue sky, freshly painted', 'Warm enough for sleeves to be optional'],
  mild: ['Clear, {hi} degrees. An easy day for the sky', 'Sunny spells, joined end to end', 'Dry and bright. Nothing to report, and it is lovely', 'Clear sky. The moon may stay on late', 'A good drying day, say the people who know', 'Fair, with a chance of errands'],
  cold: ['Bright but cold. The sun is decorative today', 'Clear, {hi} degrees. Gloves, then keys, in that order', 'Low sun, long shadows, cold ears', 'Clear and crisp. The bench is free for a reason'],
  cloudy: ['Cloudy. The sky is between ideas', 'Grey, in several tasteful shades', 'Overcast, {hi} degrees, no further questions', 'Clouds all day, but polite ones', 'A lid on the town today', 'Cloud cover. The sun is working from home', 'Neither here nor there, weather-wise', 'It looks like rain. It is only looking'],
  rain: ['Rain, on and off, mostly on', 'Rain from {hour}. The gardens are pleased', 'Rain. The weather department is catching up on its quota', 'A day for soup', 'Steady rain and one lost glove', 'Wet. The ducks have issued a statement of support', 'Rain until it is finished', 'Rain. The gutters are practising scales', 'Puddles, in all sizes', 'It rains as if somebody is paying per litre'],
  downpour: ['Rain by the bucket. The buckets are also wet', 'It is raining in capital letters', 'Heavy rain. Even the fish are indoors'],
  coldrain: ['Rain at {hi} degrees. Almost snow, but not trying', 'Cold rain. A day best seen through a window', 'Wet and {hi} degrees. Socks matter today'],
  muggy: ['Warm rain. The air can be worn', 'Rain, {hi} degrees, frogs in good voice', 'The afternoon rain is punctual, unlike the bus'],
};
function headline(seed, day, o, s, n) {
  const r = makeRng(seed, 2063000 + day), first = k => { for (let i = 1; i < 17; i++) if (o.kind[i] === k) return i + 6; return 12; }, falls = n[RAIN] + n[SNOW], lying = o.snow[4];
  let hour = 12, id, blow = 0; for (let i = 1; i < 16; i++) blow = Math.max(blow, o.wind[i]);
  const warmStorm = s.storm && s.hi > 17;
  if (o.freak) id = 'freak';
  else if (warmStorm) { id = 'storm'; hour = 7; while (hour < 21 && !o.storm[hour - 6]) hour++; }
  else if (s.storm) id = n[SNOW] ? 'deep' : 'gale';
  else if (s.kind === 'snow') id = lying > 12 ? 'deep' : 'firstSnow';
  else if (s.kind === 'rain') { hour = first(RAIN); let sum = 0; for (let i = 1; i < 16; i++) sum += o.precip[i]; id = sum > 8 && r() < 0.6 ? 'downpour' : s.hi < 7 ? 'coldrain' : s.hi > 26 ? 'muggy' : 'rain'; }
  else if (s.kind === 'fog') id = 'fog';
  else if (n[FOG]) { id = 'lifts'; hour = 7; while (hour < 21 && o.kind[hour - 6] === FOG) hour++; }
  else if (n[RAIN]) { id = 'shower'; hour = first(RAIN); }
  else if (lying > 1.5) id = s.hi > 3 ? 'thaw' : 'lying';
  else if (s.hi >= 31) id = 'heat';
  else if (blow > 0.62) id = 'windy';
  else if (s.lo < -4) id = 'frost';
  else if (s.kind === 'cloudy') id = 'cloudy';
  else id = s.hi > 21 ? 'warm' : s.hi > 8 ? 'mild' : 'cold';
  if (id === 'deep' && lying < 3) id = 'firstSnow';
  const list = HEAD[id].filter(x => !(id === 'rain' && hour < 9 && x.includes('{hour}')));
  const text = list[Math.floor(r() * list.length)], sky = s.kind === 'cloudy' ? 'grey sky' : 'blue sky', deg = v => String(v).replace('-', '−');
  const out = text.replace('{hour}', `${String(hour).padStart(2, '0')}:00`).replace('{hi}', deg(s.hi)).replace('{lo}', deg(s.lo)).replace('{depth}', Math.max(1, Math.round(lying))).replace('{rest}', s.kind === 'cloudy' ? 'grey' : 'dry').replace('{sky}', sky);
  return out[0].toUpperCase() + out.slice(1);
}

// ─── SUN ──────────────────────────────────────────────────────────────────────
/** { rise, set } in local hours, with summer time where people bother. Polar summers are cut to 21 h, winters to 5 h. */
export function sunTimes(seed, day) {
  const c = climate(seed), doy = doyOf(seed, day), rad = Math.PI / 180, decl = 23.44 * wave(doy, 172) * rad;
  const cosH = clamp((Math.sin(-0.83 * rad) - Math.sin(c.lat * rad) * Math.sin(decl)) / (Math.cos(c.lat * rad) * Math.cos(decl)), -1, 1);
  const half = clamp(Math.acos(cosH) / rad / 15, 2.5, 10.5), noon = 12.2 + (!c.warm && doy >= 87 && doy < 300 ? 1 : 0);
  return { rise: noon - half, set: noon + half };
}
/** The hour with the same light on a standard day (sunrise 6.5, sunset 19), 0–24. */
export function solarHour(seed, day, hour) {
  const { rise, set } = sunTimes(seed, day), h = (hour % 24 + 24) % 24;
  if (h >= rise && h <= set) return 6.5 + (h - rise) / (set - rise) * 12.5;
  return (19 + ((h - set + 24) % 24) / (24 - set + rise) * 11.5) % 24;
}

// ─── THE YEAR ─────────────────────────────────────────────────────────────────
/** { blossom, leaves, autumn, bare, heat }, each 0–1. autumn = how much of the foliage has turned; bare = 1 − leaves. */
export function phaseOf(seed, day) {
  const c = climate(seed), doy = doyOf(seed, day), year = Math.floor((birthDoy(seed) + day) / YEAR), shift = (at(seed, 1965200 + year) - 0.5) * 16, sp = c.spring + shift;
  const heat = clamp((normal(c, doy) - 14) / 11);
  if (c.id === 'tropical') return { blossom: 0.25 + 0.55 * bump(doy, sp, 45), leaves: 1, autumn: 0, bare: 0, heat };
  const fall = 292 - (sp - 112) * 0.7, grown = ramp(sp - 22, sp + 26, doy) * (1 - ramp(fall, fall + 42, doy)), turned = ramp(fall - 32, fall + 12, doy) * (1 - ramp(fall + 40, fall + 58, doy));
  const ever = { mediterranean: 0.55, desert: 0.5, maritime: 0.08 }[c.id] ?? 0, leaves = ever + (1 - ever) * grown;
  return { blossom: bump(doy, sp, 20) * (c.id === 'desert' ? 0.6 : 1), leaves, autumn: turned * (1 - ever), bare: 1 - leaves, heat };
}
