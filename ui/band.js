// band.js — the players. Some fifty instruments, all made here: plucked strings (a burst of noise running round a loop), struck bars and
// tines (a few ringing partials), a piano (fourteen slightly mistuned partials), bowed, blown and electric voices (oscillators with their
// own overtones, vibrato and breath) and drums. Struck and plucked notes are worked out once, on first use, and kept.
export const RATE = 24000; const { sin, exp, PI, min, max, abs, floor, round, tanh } = Math, TAU = 2 * PI, hz = m => 440 * 2 ** ((m - 69) / 12);
let ns = 1234567; const nz = () => { ns ^= ns << 13; ns ^= ns >>> 17; ns ^= ns << 5; return (ns >>> 0) / 2147483648 - 1; };          // noise only: nobody can hear which

/** Ringing partials: [ratio, loudness, seconds to die away]. */
function ring(f, parts, len, knock = 0) {
  const n = floor(len * RATE), out = new Float32Array(n);
  for (const [k, a, d] of parts) { const w = TAU * f * k / RATE; if (w > 2.8) continue; const c = 2 * Math.cos(w); let y1 = sin(-w), y2 = sin(-2 * w), e = a; const fall = exp(-1 / (d * RATE)); for (let i = 0; i < n; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; out[i] += y * e; e *= fall; } }
  for (let i = 0; i < 260 && i < n; i++) out[i] *= min(1, i / 24); if (knock) { let l = 0; for (let i = 0; i < 700 && i < n; i++) { l += (nz() - l) * 0.35; out[i] += l * knock * exp(-i / 160); } } return out;
}
/** Karplus and Strong's string. soft: how dull the attack, damp: how fast it dies, pos: where it is plucked. */
function string(f, { len = 2.6, soft = 0.4, damp = 0.996, pos = 0.18, bright = 0.5, body = 0 }) {
  const n = floor(len * RATE), out = new Float32Array(n), T = RATE / f - 0.5, N = max(2, floor(T)), fr = T - N, C = (1 - fr) / (1 + fr), buf = new Float32Array(N); let l = 0, m = 0; for (let i = 0; i < N; i++) { l += (nz() - l) * (1 - soft); buf[i] = l; } const comb = buf.slice(), P = max(1, floor(N * pos)); for (let i = 0; i < N; i++) { buf[i] = comb[i] - comb[(i + N - P) % N]; m += buf[i]; } m /= N; for (let i = 0; i < N; i++) buf[i] -= m;
  let j = 0, last = 0, ax = 0, ay = 0, b1 = 0, b2 = 0; const g = damp ** (220 / max(110, f)); for (let i = 0; i < n; i++) { const x = buf[j], y = g * (bright * x + (1 - bright) * last); last = x; const a = C * y + ax - C * ay; ax = y; ay = a; buf[j] = a; j = (j + 1) % N; let o = x; if (body) { b1 += 0.035 * (x - b1); b2 += 0.12 * (b1 - b2); o = x * (1 - body) + b2 * body * 5; } out[i] = o; }
  for (let i = 0; i < 1200; i++) out[n - 1 - i] *= i / 1200; return out;
}
function piano(f) { const parts = [], B = 0.00035, life = 3.4 * (262 / f) ** 0.45; for (let k = 1; k < 15; k++) { const s = k * (1 + B * k * k) ** 0.5, a = abs(sin(PI * k / 7.3)) / k ** (f < 200 ? 0.85 : 1.25); parts.push([s, a * 0.7, life / (1 + 0.32 * k)], [s * 1.0009, a * 0.35, life * 1.5 / (1 + 0.32 * k)]); } return ring(f, parts, min(4, life * 1.5), 0.12); }
function tines(f) { const n = floor(2.8 * RATE), out = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / RATE, w = TAU * f * t; out[i] = min(1, i / 60) * (sin(w + 1.5 * exp(-t * 3.2) * sin(w)) * exp(-t * 1.5) + 0.16 * sin(w * 7.01) * exp(-t * 11) + 0.1 * sin(w * 2) * exp(-t * 2.2)); } return out; }
const noise = (len, f) => { const n = floor(len * RATE), o = new Float32Array(n); f(o, n); return o; };
/** Noise between two frequencies, dying away. */
const hush = (len, lo, hi, fall, a = 1, attack = 0) => noise(len, (o, n) => { let l = 0, h = 0; const kl = 1 - exp(-TAU * hi / RATE), kh = 1 - exp(-TAU * lo / RATE); for (let i = 0; i < n; i++) { l += (nz() - l) * kl; h += (l - h) * kh; o[i] = (l - h) * a * exp(-i / RATE / fall) * (attack ? min(1, i / RATE / attack) : 1); } });
const thump = (f0, f1, fall, len = 0.4, click = 0) => noise(len, (o, n) => { let w = 0; for (let i = 0; i < n; i++) { const t = i / RATE; w += TAU * (f1 + (f0 - f1) * exp(-t * 28)) / RATE; o[i] = sin(w) * exp(-t / fall) + (i < 90 ? nz() * click * (1 - i / 90) : 0); } });
const mix = (...a) => { const o = new Float32Array(max(...a.map(x => x.length))); for (const x of a) for (let i = 0; i < x.length; i++) o[i] += x[i]; return o; };
const crush = (a, k) => { for (let i = 0; i < a.length; i++) a[i] = round(a[floor(i / k) * k] * 7) / 7; return a; };
const metal = (len, fall, list, a) => ring(1, list.map((f, i) => [f, a / (1 + i * 0.2), fall * (1 - i * 0.06)]), len);

/** Struck and plucked. l: loudness. */
export const HIT = {
  piano: { l: 0.62, make: piano }, rhodes: { l: 0.6, make: tines }, toypiano: { l: 0.42, make: f => ring(f, [[1, 1, 0.5], [2.8, 0.5, 0.25], [5.4, 0.25, 0.12], [8.9, 0.1, 0.06]], 1.2, 0.2) },
  vibes: { l: 0.6, make: f => ring(f, [[1, 1, 1.6], [4, 0.22, 0.5], [10, 0.05, 0.12]], 3), trem: 5.2 }, marimba: { l: 0.75, make: f => ring(f, [[1, 1, 0.42], [3.95, 0.28, 0.1], [9.2, 0.08, 0.04]], 1.2, 0.15) }, xylo: { l: 0.5, make: f => ring(f * 2, [[1, 1, 0.16], [3, 0.4, 0.07], [6, 0.12, 0.03]], 0.7, 0.2) }, kalimba: { l: 0.62, make: f => ring(f, [[1, 1, 0.7], [5.4, 0.2, 0.09], [2.01, 0.12, 0.3]], 1.8, 0.25) },
  musicbox: { l: 0.42, make: f => ring(f * 2, [[1, 1, 0.9], [2.01, 0.12, 0.5], [6.1, 0.2, 0.16], [9.7, 0.06, 0.06]], 2.2, 0.06) }, celesta: { l: 0.45, make: f => ring(f * 2, [[1, 1, 0.8], [3, 0.16, 0.25], [4.1, 0.08, 0.2]], 2) }, glock: { l: 0.32, make: f => ring(f * 2, [[1, 1, 1.1], [2.76, 0.3, 0.5], [5.4, 0.18, 0.22]], 2.4, 0.05) }, bowl: { l: 0.42, make: f => ring(f, [[1, 1, 3.4], [1.004, 0.7, 3], [2.72, 0.45, 1.8], [5.1, 0.12, 0.8]], 4.5) }, steelpan: { l: 0.5, make: f => ring(f, [[1, 1, 0.55], [2.003, 0.55, 0.45], [3.01, 0.22, 0.25], [4.1, 0.14, 0.12]], 1.5, 0.12) },
  nylon: { l: 0.95, make: f => string(f, { soft: 0.72, damp: 0.994, pos: 0.3, body: 0.35 }) }, steel: { l: 0.8, make: f => string(f, { soft: 0.35, damp: 0.9975, pos: 0.13, bright: 0.55, body: 0.2 }) }, twang: { l: 0.75, make: f => string(f, { soft: 0.1, damp: 0.998, pos: 0.09, bright: 0.62 }), trem: 6 }, eguitar: { l: 0.75, make: f => string(f, { soft: 0.45, damp: 0.9965, pos: 0.22, bright: 0.52 }) },
  uke: { l: 0.9, make: f => string(f, { len: 1.3, soft: 0.5, damp: 0.985, pos: 0.25, body: 0.3 }) }, banjo: { l: 0.6, make: f => string(f, { len: 1.2, soft: 0.05, damp: 0.985, pos: 0.1, bright: 0.6 }) }, mandolin: { l: 0.65, make: f => mix(string(f, { len: 1.4, soft: 0.15, damp: 0.988, pos: 0.12 }), string(f * 1.004, { len: 1.4, soft: 0.2, damp: 0.988, pos: 0.12 })) }, harp: { l: 0.85, make: f => string(f, { len: 3, soft: 0.6, damp: 0.9975, pos: 0.42 }) }, pizz: { l: 1, make: f => string(f, { len: 0.7, soft: 0.7, damp: 0.96, pos: 0.2, body: 0.4 }) },
  clav: { l: 0.6, make: f => string(f, { len: 0.9, soft: 0.02, damp: 0.985, pos: 0.06, bright: 0.66 }) }, bass: { l: 1.15, make: f => string(f, { len: 1.8, soft: 0.86, damp: 0.99, pos: 0.32, body: 0.55 }) }, ebass: { l: 1.05, make: f => string(f, { len: 2.2, soft: 0.74, damp: 0.9965, pos: 0.2, body: 0.3 }) }, pluck: { l: 0.5, make: f => ring(f, [1, 2, 3, 4, 5, 6, 7, 8].map(k => [k, 1 / k, 0.5 / k ** 0.8]), 0.9) },
};
/** Bowed, blown and electric. w: overtones; a, r: seconds to swell and to die; cut: lowpass in multiples of the note; n: how many together; vib: cents; air: breath. */
const saw = n => Array.from({ length: n }, (_, i) => 1 / (i + 1));
const HOLD = {
  strings: { l: 0.3, w: saw(18), a: 0.22, r: 0.5, cut: 5, n: 3, wide: 9, vib: 7 }, violin: { l: 0.36, w: [1, 0.6, 0.55, 0.5, 0.32, 0.3, 0.2, 0.16, 0.12, 0.1, 0.06], a: 0.09, r: 0.2, cut: 7, vib: 16 }, viola: { l: 0.4, w: [1, 0.8, 0.45, 0.5, 0.3, 0.2, 0.12, 0.08], a: 0.1, r: 0.22, cut: 6, vib: 14 }, cello: { l: 0.5, w: [1, 0.9, 0.6, 0.4, 0.42, 0.2, 0.16, 0.1, 0.06], a: 0.1, r: 0.25, cut: 7, vib: 11 },
  flute: { l: 0.5, w: [1, 0.28, 0.1, 0.03], a: 0.07, r: 0.12, vib: 10, air: 0.1 }, whistle: { l: 0.36, w: [1, 0.03], up: 12, a: 0.05, r: 0.1, vib: 18, air: 0.05 }, clarinet: { l: 0.42, w: [1, 0.05, 0.6, 0.05, 0.32, 0.06, 0.16, 0.04, 0.07], a: 0.04, r: 0.09, cut: 8, vib: 5 }, oboe: { l: 0.32, w: [0.6, 0.8, 1, 0.7, 0.4, 0.3, 0.2, 0.1], a: 0.04, r: 0.09, cut: 8, vib: 12 }, sax: { l: 0.34, w: [1, 0.85, 0.7, 0.5, 0.42, 0.3, 0.2, 0.15, 0.1, 0.08], a: 0.05, r: 0.13, cut: 5, open: 2, vib: 14, air: 0.05 },
  trumpet: { l: 0.3, w: [1, 0.95, 0.85, 0.7, 0.55, 0.42, 0.3, 0.22, 0.15, 0.1], a: 0.03, r: 0.09, cut: 4, open: 3, vib: 9 }, muted: { l: 0.3, w: [0.4, 0.6, 1, 0.9, 0.7, 0.3, 0.16, 0.08], a: 0.03, r: 0.1, cut: 5, vib: 10 }, brass: { l: 0.24, w: saw(14), a: 0.05, r: 0.14, cut: 3, open: 3, n: 2, wide: 7 }, tuba: { l: 0.48, w: [1, 0.6, 0.3, 0.14, 0.06], a: 0.03, r: 0.1, cut: 5 }, harmonica: { l: 0.32, w: [1, 0.6, 0.5, 0.42, 0.22, 0.2, 0.1], a: 0.04, r: 0.1, cut: 6, n: 2, wide: 5, vib: 12, air: 0.04 }, melodica: { l: 0.3, w: [1, 0.55, 0.65, 0.3, 0.3, 0.14], a: 0.03, r: 0.08, cut: 6, air: 0.04 },
  accordion: { l: 0.26, w: [1, 0.7, 0.5, 0.45, 0.3, 0.25, 0.16, 0.1], a: 0.05, r: 0.1, cut: 7, n: 2, wide: 11 }, organ: { l: 0.28, w: [1, 0.8, 0.5, 0.3, 0, 0.18, 0, 0.16], a: 0.012, r: 0.06, n: 2, wide: 3, vib: 6 }, choir: { l: 0.3, w: [1, 0.7, 0.5, 0.2, 0.14, 0.08, 0.05], a: 0.28, r: 0.6, cut: 4, n: 3, wide: 12, vib: 12, air: 0.03 },
  sawpad: { l: 0.22, w: saw(16), a: 0.35, r: 0.7, cut: 3.2, n: 3, wide: 12 }, saw: { l: 0.26, w: saw(20), a: 0.015, r: 0.12, cut: 6, open: 2, n: 2, wide: 8, vib: 8 }, square: { l: 0.2, w: [1, 0, 1 / 3, 0, 1 / 5, 0, 1 / 7, 0, 1 / 9], a: 0.004, r: 0.03, vib: 10 }, pulse: { l: 0.17, w: Array.from({ length: 16 }, (_, i) => sin(PI * (i + 1) / 4) / (i + 1)), a: 0.004, r: 0.03 }, tri: { l: 0.6, w: [1, 0, 1 / 9, 0, 1 / 25], a: 0.004, r: 0.03 }, synthbass: { l: 0.6, w: saw(14), a: 0.008, r: 0.06, cut: 3, open: 4, n: 2, wide: 5 }, sub: { l: 0.36, w: [1, 0.12], a: 0.2, r: 0.7 }, slide: { l: 0.36, w: [1, 0.45, 0.3, 0.16, 0.1], a: 0.02, r: 0.4, cut: 6, vib: 16, glide: -2 },
};
const DRUM = {
  kick: { l: 1, p: 0, make: () => thump(150, 46, 0.13, 0.45, 0.25) }, snare: { l: 0.62, p: 0.05, make: () => mix(hush(0.35, 700, 6500, 0.075, 1.3), thump(260, 180, 0.06, 0.2).map(x => x * 0.6)) }, brush: { l: 0.42, p: 0.1, make: () => hush(0.35, 1200, 7000, 0.09, 1.2, 0.02) }, rim: { l: 0.36, p: 0.2, make: () => ring(1, [[1720, 1, 0.012], [2600, 0.6, 0.008], [820, 0.5, 0.014]], 0.12, 0.4) }, hat: { l: 0.27, p: -0.3, make: () => hush(0.12, 6500, 11500, 0.024, 2.2) }, open: { l: 0.2, p: -0.3, make: () => hush(0.5, 6000, 11500, 0.13, 2.2) },
  ride: { l: 0.27, p: 0.35, make: () => mix(metal(1.2, 0.34, [5230, 3480, 4310, 7120, 8650, 2790], 0.3), hush(0.3, 6000, 11000, 0.05, 1)) }, crash: { l: 0.22, p: -0.4, make: () => mix(hush(2, 3000, 11000, 0.5, 1.8), metal(2, 0.6, [3140, 4210, 5870, 7010], 0.1)) }, tom: { l: 0.7, p: 0.3, make: () => thump(190, 105, 0.15, 0.4, 0.15) }, clap: { l: 0.45, p: -0.1, make: () => noise(0.3, (o, n) => { const b = hush(0.3, 900, 4500, 0.05, 1.8); for (const d of [0, 0.011, 0.023]) for (let i = 0; i + d * RATE < n; i++) o[floor(i + d * RATE)] += b[i] * 0.6; }) },
  shaker: { l: 0.2, p: 0.4, make: () => hush(0.14, 5000, 11000, 0.03, 2, 0.018) }, tamb: { l: 0.22, p: 0.35, make: () => mix(hush(0.25, 7000, 11500, 0.05, 1.6), metal(0.3, 0.07, [6400, 8100, 9300], 0.35)) }, tri: { l: 0.16, p: 0.5, make: () => metal(1.6, 0.6, [4100, 6680, 9100], 0.6) }, sleigh: { l: 0.16, p: -0.45, make: () => mix(hush(0.25, 7000, 11500, 0.05, 1), metal(0.35, 0.1, [5200, 6900, 8400, 9800], 0.4)) },
  conga: { l: 0.6, p: -0.25, make: () => thump(330, 215, 0.09, 0.35, 0.3) }, cow: { l: 0.2, p: 0.3, make: () => ring(1, [[562, 1, 0.09], [845, 0.9, 0.08], [1690, 0.35, 0.04], [2530, 0.2, 0.03]], 0.35) }, clave: { l: 0.3, p: 0.3, make: () => ring(1, [[2480, 1, 0.03], [4900, 0.2, 0.01]], 0.15) },
  ckick: { l: 0.75, p: 0, make: () => crush(thump(260, 50, 0.09, 0.25), 4) }, csnare: { l: 0.4, p: 0, make: () => crush(hush(0.18, 300, 9000, 0.05, 1.5), 5) }, chat: { l: 0.16, p: 0, make: () => crush(hush(0.06, 3000, 11000, 0.014, 2), 2) },
};

export function makeBand(ctx, out) {
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; to && g.connect(to); return g; }, kept = new Map(), waves = new Map(), wobble = new Map(); let song = null, live = 0;
  // Everybody has a place in the room: pan, how much of the hall, how much of the echo.
  const hall = ctx.createConvolver(), len = floor(ctx.sampleRate * 2.4), ir = ctx.createBuffer(2, len, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < len; i++) { const t = i / len; l += (nz() - l) * (0.55 - 0.42 * t); d[i] = (i < 700 ? 0 : l) * (1 - t) ** 3.2; } }
  hall.buffer = ir; const low = ctx.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 220; const wet = gain(0.2, out); hall.connect(low); low.connect(wet);
  const echo = ctx.createDelay(2), again = gain(0.38), dull = ctx.createBiquadFilter(), back = gain(0, out); dull.type = 'lowpass'; dull.frequency.value = 1900; echo.connect(dull); dull.connect(again); again.connect(echo); dull.connect(back); back.connect(hall);
  const duck = gain(1, out), part = (v, pan, hallv, echov, to) => { const g = gain(v), p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(to); const h = gain(hallv, hall); p.connect(h); if (echov) p.connect(gain(echov, echo)); return g; };
  const bus = { drums: part(0.62, 0, 0.12, 0, out), bass: part(0.52, 0, 0.03, 0, duck), keys: part(0.36, -0.28, 0.5, 0.12, duck), pad: part(0.42, 0.12, 0.8, 0, duck), lead: part(0.72, 0.16, 0.6, 0.5, out), second: part(0.5, -0.4, 0.7, 0.4, out) };
  const buffer = (k, a) => { let b = kept.get(k); if (!b) { a = a(); let top = 0; for (const x of a) top = max(top, abs(x)); for (let i = 0; i < a.length; i++) a[i] *= 0.9 / (top || 1); b = ctx.createBuffer(1, a.length, RATE); b.copyToChannel(a, 0); kept.set(k, b); if (kept.size > 260) kept.delete(kept.keys().next().value); } return b; };
  const shake = (f, depth) => { const k = f + '|' + depth; let w = wobble.get(k); if (!w) { const o = ctx.createOscillator(); o.frequency.value = f; w = gain(depth); o.connect(w); o.start(); wobble.set(k, w); } return w; };
  function hit(inst, n, t, d, v, to, damp) {
    const drum = DRUM[inst], I = drum || HIT[inst], at = drum ? 0 : round(n / 3) * 3, s = ctx.createBufferSource(), g = gain(v * I.l * (drum ? 1 : 0.85)); s.buffer = buffer(inst + at, () => drum ? I.make() : I.make(hz(at))); if (!drum) s.playbackRate.value = 2 ** ((n - at) / 12); else s.playbackRate.value = 0.97 + (abs(sin(t * 91.7)) * 0.06);
    if (drum) { const p = ctx.createStereoPanner(); p.pan.value = I.p; g.connect(p); p.connect(to); s.onended = () => { live--; g.disconnect(); p.disconnect(); }; } else { g.connect(to); s.onended = () => { live--; g.disconnect(); }; }
    if (I.trem) { const m = gain(v * I.l * 0.22); const w = shake(I.trem, 1); w.connect(m); m.connect(g.gain); const e = s.onended; s.onended = () => { e(); w.disconnect(m); m.disconnect(); }; }
    s.connect(g); s.start(t); live++; if (damp && !drum) { const e = t + d; g.gain.setValueAtTime(v * I.l * 0.85, e); g.gain.setTargetAtTime(0, e, 0.09); s.stop(e + 0.6); }
  }
  function hold(inst, n, t, d, v, to) {
    const I = HOLD[inst], f = hz(n + (I.up || 0)), g = gain(0), num = I.n || 1, end = t + max(d, I.a * 0.8), osc = []; let into = g, lp = null; if (!waves.has(inst)) waves.set(inst, ctx.createPeriodicWave(new Float32Array(I.w.length + 1), Float32Array.from([0, ...I.w])));
    if (I.cut) { lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.6; const c = min(9000, max(500, f * I.cut)); if (I.open) { lp.frequency.setValueAtTime(min(10000, c * I.open), t); lp.frequency.setTargetAtTime(c, t, 0.14); } else lp.frequency.value = c; lp.connect(g); into = lp; }
    for (let i = 0; i < num; i++) { const o = ctx.createOscillator(); o.setPeriodicWave(waves.get(inst)); o.frequency.value = f; o.detune.value = num > 1 ? (i - (num - 1) / 2) * I.wide : 0; if (I.glide) { o.detune.setValueAtTime(I.glide * 100, t); o.detune.setTargetAtTime(0, t, 0.06); } if (I.vib && d > 0.3) { const w = shake(5 + (inst.length % 4) * 0.3, I.vib); w.connect(o.detune); o.addEventListener('ended', () => w.disconnect(o.detune)); } o.connect(into); o.start(t); o.stop(end + I.r * 3.2); osc.push(o); }
    if (I.air) { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), a = gain(I.air * 2.2); s.buffer = buffer('air', () => hush(2, 200, 9000, 99, 1)); s.loop = true; b.type = 'bandpass'; b.frequency.value = min(8000, f * 2); b.Q.value = 2; s.connect(b); b.connect(a); a.connect(g); s.start(t); s.stop(end + I.r); }
    const top = v * I.l / num ** 0.5; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(top, t + min(I.a, d * 0.7 + 0.02)); if (d > 0.6) g.gain.setTargetAtTime(top * 0.8, t + I.a, 0.5); g.gain.setTargetAtTime(0, end, I.r * 0.45); g.connect(to); live++; osc[0].onended = () => { live--; g.disconnect(); lp?.disconnect(); };
  }
  return {
    bus, hall, get live() { return live; },
    /** A new song takes the stage. */
    seat(s, t) { song = s; wet.gain.setTargetAtTime((s.room ?? 0.2) * 1.1, t, 0.3); back.gain.setTargetAtTime(s.echo || 0, t, 0.3); echo.delayTime.setValueAtTime(min(1.9, s.beat * 0.75), t); },
    /** x: a note of score.js, t: the start of its bar in seconds. */
    play(x, t0, beat) {
      const t = t0 + x.t * beat, d = x.d * beat, to = bus[x.part] || bus.lead; if (live > 170) return;
      if (DRUM[x.i]) { hit(x.i, 0, t, d, x.v, to); if (song?.duck && (x.i === 'kick') && x.v > 0.3) { const k = duck.gain; k.setTargetAtTime(1 - song.duck, t, 0.012); k.setTargetAtTime(1, t + 0.06, beat * 0.22); } }
      else if (HIT[x.i]) hit(x.i, x.n, t, d, x.v, to, x.part === 'bass' || x.i === 'clav' || x.i === 'pizz'); else if (HOLD[x.i]) hold(x.i, x.n, t, d, x.v, to);
    },
    /** A chord out of nowhere for a big moment: up and bright, or one low bell. */
    sting(t, tone, key = 50) { if (tone > 0) for (const [i, n] of [0, 4, 7, 11, 12, 16, 19, 23, 24].entries()) hit('harp', key + 12 + n, t + i * 0.055, 2, 0.4 - i * 0.015, bus.lead); else { hit('piano', key - 12, t, 3, 0.6, bus.second); hit('piano', key - 5, t + 0.02, 3, 0.3, bus.second); hit('bowl', key + 12, t + 0.5, 4, 0.35, bus.second); } },
    /** Works out the notes a song will need before they are needed, a few per call. */
    warm(list) { let n = 0; for (const x of list) { const I = DRUM[x.i] || HIT[x.i]; if (!I) continue; const at = DRUM[x.i] ? 0 : round(x.n / 3) * 3; if (kept.has(x.i + at)) continue; buffer(x.i + at, () => DRUM[x.i] ? I.make() : I.make(hz(at))); if (++n > 1) return false; } return true; },
  };
}
