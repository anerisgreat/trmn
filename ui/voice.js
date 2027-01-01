// voice.js — the invented language of the show. Runs the tiny-trmn-tts acoustic model (flow matching,
// 0.8 M parameters) in plain JavaScript, then a harmonic vocoder. No dependencies; works in Node, page or worker.
//
//   const v = await loadVoice(arrayBuffer);  v.speak(text, { f0, tract, mood, speed, rng }) → Float32Array at 8000 Hz
//
// The model hears energy as RMS loudness (0–0.15). Larger values, as in tiny-trmn-tts/listen.py, turn it into a buzz.
// It also hardly listens to pitch, so its mel is used only for the shape of the mouth; the vocoder sings the pitch.
export const RATE = 8000;
const HOP = 80, MELS = 40, H = 128, STEPS = 6;
const IDS = { p: 2, t: 3, k: 4, b: 5, d: 6, m: 7, n: 8, s: 9, l: 10, a: 11, e: 12, i: 13, o: 14, u: 15 };
const LETTER = { c: 'k', f: 's', g: 'd', h: 's', j: 'd', q: 'k', r: 'l', v: 'b', w: 'b', x: 'k', y: 'i', z: 's' };
const isVowel = p => p >= 11, isVoiced = p => p >= 11 || p === 10 || p >= 5 && p <= 8;

export function loadVoice(buffer) {
  const n = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n))), half = new Uint16Array(buffer, 4 + n), W = {};
  let at = 0; for (const [name, shape] of head) { const size = shape.reduce((a, b) => a * b, 1), out = W[name] = new Float32Array(size); for (let i = 0; i < size; i++) out[i] = fromHalf(half[at + i]); at += size; }
  for (let n = 0; n < 5; n++) { const b = `decoder.blocks.${n}.`; W[b + 'w1t'] = flip(W[b + 'pw_conv1.weight'], H, H * 4); W[b + 'w2t'] = flip(W[b + 'pw_conv2.weight'], H * 4, H); }
  Object.defineProperty(W, 'mul', { value: kernel(W) });
  return { speak: (text, how) => speak(W, text, how), velocity: (...a) => velocity(W, encode(W, a[0], a[1]), ...a.slice(2)) };
}
function fromHalf(h) { const s = h & 0x8000 ? -1 : 1, e = h >> 10 & 31, m = h & 1023; return e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -24 * m; }

// ── The network ────────────────────────────────────────────────────────────
const GELU = Float32Array.from({ length: 4097 }, (_, i) => { const x = i / 256 - 8, z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + 0.3275911 * z), erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z); return x * 0.5 * (1 + Math.sign(x) * erf); });
const gelu = x => { if (x >= 8) return x; if (x <= -8) return 0; const f = (x + 8) * 256, i = f | 0; return GELU[i] + (GELU[i + 1] - GELU[i]) * (f - i); };
const silu = x => x / (1 + Math.exp(-x));

/** Phonemes → hidden states, one row of H per frame. */
function encode(W, ids, durations) {
  const P = ids.length; let x = new Float32Array(P * H); const emb = W['encoder.embed.weight'];
  ids.forEach((id, p) => x.set(emb.subarray(id * H, id * H + H), p * H));
  for (const layer of [0, 2]) {
    const w = W[`encoder.conv.${layer}.weight`], b = W[`encoder.conv.${layer}.bias`], y = new Float32Array(P * H);
    for (let p = 0; p < P; p++) for (let o = 0; o < H; o++) { let s = b[o]; for (let k = 0; k < 3; k++) { const q = p + k - 1; if (q < 0 || q >= P) continue; for (let c = 0; c < H; c++) s += w[(o * H + c) * 3 + k] * x[q * H + c]; } y[p * H + o] = layer ? s : silu(s); }
    x = y;
  }
  const T = durations.reduce((a, b) => a + b, 0), out = new Float32Array(T * H); let t = 0;
  durations.forEach((d, p) => { for (let i = 0; i < d; i++) out.set(x.subarray(p * H, p * H + H), t++ * H); });
  return out;
}
// The matrix product does nearly all the work: WebAssembly SIMD (source: scripts/voice-kernel.c), with plain JavaScript as a fallback.
export const KERNEL = 'AGFzbQEAAAABCwFgB39/f39/f38AAg8BA2VudgZtZW1vcnkCAAEDAgEABAUBcAEBAQcHAQNtdWwAAArjBQHgBQIMfwV7AkAgA0EBSA0AIAFBAUgNAAJAIAJBAUgNACACQQJ0IQcgAkEDdCEIIAJBBHQhCSACQQxsIQpBACELA0AgBSALQQJ0IgxqIQ0gBiAMaiEOIAAhD0EAIRADQEEAIREgDyESIAQhDP0MAAAAAAAAAAAAAAAAAAAAACITIRQgEyEVIBMhFgNAIAz9AAAAIBL9AAAAIhf95gEgFv3kASEWIAwgCmr9AAAAIBf95gEgE/3kASETIAwgCGr9AAAAIBf95gEgFP3kASEUIAwgB2r9AAAAIBf95gEgFf3kASEVIBJBEGohEiAMQRBqIQwgEUEEaiIRIAJIDQALIA4gECADbEECdGoiDCAW/R8AIBb9HwGSIBb9HwKSIBb9HwOSIA0qAgCSOAIAIAwgFf0fACAV/R8BkiAV/R8CkiAV/R8DkiANKgIEkjgCBCAMIBT9HwAgFP0fAZIgFP0fApIgFP0fA5IgDSoCCJI4AgggDCAT/R8AIBP9HwGSIBP9HwKSIBP9HwOSIA0qAgySOAIMIA8gB2ohDyAQQQFqIhAgAUcNAAsgBCAJaiEEIAtBBGoiCyADSA0ADAILCyADQQJ0IQIgA0EDdCEIIAFBAXEhBEEAIAFB/v///wdxayEKIAYhD0EAIQ0DQCAFIA1BAnQiEGohDEEAIRICQAJAIAFBAUYNAEEAIQcgDyESA0AgEiAMKgIAOAIAIBJBBGogDCoCBDgCACASQQhqIAwqAgg4AgAgEkEMaiAMKgIMOAIAIBIgAmoiESAMKgIAOAIAIBFBBGogDCoCBDgCACARQQhqIAwqAgg4AgAgEUEMaiAMKgIMOAIAIBIgCGohEiAKIAdBfmoiB0cNAAsgBEUNAUEAIAdrIRILIAYgEGogEiADbEECdGoiEiAMKgIAOAIAIBIgDCoCBDgCBCASIAwqAgg4AgggEiAMKgIMOAIMCyAPQRBqIQ8gDUEEaiINIANIDQALCws=';
function kernel(W) {
  try {
    const big = Object.keys(W).filter(k => /w[12]t$/.test(k)), start = 1 << 17, need = big.reduce((a, k) => a + W[k].byteLength, start), memory = new WebAssembly.Memory({ initial: Math.ceil(need / 65536) + 64 });
    const { mul } = new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(KERNEL), c => c.charCodeAt(0))), { env: { memory } }).exports;
    let at = start; const place = new Map(); for (const k of big) { new Float32Array(memory.buffer, at, W[k].length).set(W[k]); place.set(W[k], at); at += W[k].byteLength; }
    return (x, n, ins, outs, wt, b, out) => {
      const pb = at, px = pb + 4096, po = px + n * ins * 4, end = po + n * outs * 4; if (end > memory.buffer.byteLength) memory.grow(Math.ceil((end - memory.buffer.byteLength) / 65536));
      new Float32Array(memory.buffer, pb, outs).set(b); new Float32Array(memory.buffer, px, n * ins).set(x.length === n * ins ? x : x.subarray(0, n * ins));
      mul(px, n, ins, outs, place.get(wt), pb, po); out.set(new Float32Array(memory.buffer, po, n * outs));
    };
  } catch { return mulJS; }
}
/** out = x · w + b for n rows, two rows and two outputs at a time; wt holds one row of `ins` weights per output. */
function mulJS(x, n, ins, outs, wt, b, out) {
  let r = 0;
  for (; r + 1 < n; r += 2) {
    const p = r * ins, q = p + ins, d = r * outs, e = d + outs;
    for (let o = 0; o < outs; o += 2) {
      const k = o * ins, l = k + ins; let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
      for (let i = 0; i < ins; i++) { const a = x[p + i], c = x[q + i], u = wt[k + i], v = wt[l + i]; s0 += a * u; s1 += a * v; s2 += c * u; s3 += c * v; }
      out[d + o] = s0 + b[o]; out[d + o + 1] = s1 + b[o + 1]; out[e + o] = s2 + b[o]; out[e + o + 1] = s3 + b[o + 1];
    }
  }
  if (r < n) for (let o = 0; o < outs; o++) { let s = b[o]; for (let i = 0; i < ins; i++) s += x[r * ins + i] * wt[o * ins + i]; out[r * outs + o] = s; }
}
const flip = (w, a, b) => { const t = new Float32Array(w.length); for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) t[j * a + i] = w[i * b + j]; return t; };
/** One look at the noisy mel x [T × MELS] at flow time `time`. */
function velocity(W, cond, pitch, energy, x, time) {
  const T = pitch.length, emb = new Float32Array(64), D = n => W['decoder.' + n];
  for (let i = 0; i < 32; i++) { const a = time * Math.exp(-Math.log(10000) * i / 31) * 1000; emb[i] = Math.sin(a); emb[i + 32] = Math.cos(a); }
  const dense = (v, w, b, n, f) => Float32Array.from({ length: n }, (_, o) => { let s = b[o]; for (let i = 0; i < v.length; i++) s += w[o * v.length + i] * v[i]; return f ? f(s) : s; });
  const te = dense(dense(emb, D('t_mlp.0.weight'), D('t_mlp.0.bias'), H, silu), D('t_mlp.2.weight'), D('t_mlp.2.bias'), H);
  const inW = D('input_proj.weight'), inB = D('input_proj.bias'), pw = D('pitch_embed.weight'), pb = D('pitch_embed.bias'), ew = D('energy_embed.weight'), eb = D('energy_embed.bias');
  const IN = MELS + H + 32, row = new Float32Array(IN); const h = new Float32Array(T * H);
  for (let t = 0; t < T; t++) {
    row.set(x.subarray(t * MELS, t * MELS + MELS)); row.set(cond.subarray(t * H, t * H + H), MELS);
    for (let i = 0; i < 16; i++) { row[MELS + H + i] = pitch[t] * pw[i] + pb[i]; row[MELS + H + 16 + i] = energy[t] * ew[i] + eb[i]; }
    for (let o = 0; o < H; o++) { let s = inB[o] + te[o]; for (let i = 0, k = o * IN; i < IN; i++) s += inW[k + i] * row[i]; h[t * H + o] = s; }
  }
  const v = new Float32Array(T * H), wide = new Float32Array(T * H * 4), sum = new Float32Array(T * H);
  for (let n = 0; n < 5; n++) {
    const B = k => D(`blocks.${n}.${k}`), dw = B('dw_conv.weight'), db = B('dw_conv.bias'), nw = B('norm.weight'), nb = B('norm.bias'), gm = B('gamma');
    for (let t = 0; t < T; t++) {
      const o = t * H, k0 = Math.max(0, 3 - t), k1 = Math.min(7, T - t + 3); let mean = 0, sq = 0;
      for (let c = 0; c < H; c++) { let s = db[c]; for (let k = k0; k < k1; k++) s += dw[c * 7 + k] * h[(t + k - 3) * H + c]; v[o + c] = s; mean += s; }
      mean /= H; for (let c = 0; c < H; c++) { const e = v[o + c] - mean; sq += e * e; } const inv = 1 / Math.sqrt(sq / H + 1e-5);
      for (let c = 0; c < H; c++) v[o + c] = (v[o + c] - mean) * inv * nw[c] + nb[c];
    }
    W.mul(v, T, H, H * 4, B('w1t'), B('pw_conv1.bias'), wide); for (let i = 0; i < wide.length; i++) wide[i] = gelu(wide[i]);
    W.mul(wide, T, H * 4, H, B('w2t'), B('pw_conv2.bias'), sum);
    for (let t = 0, i = 0; t < T; t++) for (let c = 0; c < H; c++, i++) h[i] += sum[i] * gm[c];
  }
  const oW = D('output_proj.weight'), oB = D('output_proj.bias'), out = new Float32Array(T * MELS);
  for (let t = 0; t < T; t++) for (let o = 0; o < MELS; o++) { let s = oB[o]; for (let c = 0; c < H; c++) s += oW[o * H + c] * h[t * H + c]; out[t * MELS + o] = s; }
  return out;
}

// ── Text → how it is said ──────────────────────────────────────────────────
function prosody(text, { f0 = 200, mood = 0, speed = 1, rng }) {
  const ids = [], dur = [], accent = [], words = text.toLowerCase().split(/\s+/).map(w => [w.replace(/[^a-z]/g, ''), /[.,!?;:]$/.test(w)]).filter(w => w[0]).slice(0, 12), slow = (1 - mood * 0.12) / speed;
  words.forEach(([w, stop], n) => {
    let stressed = false;
    for (const c of w.slice(0, 10)) { const id = IDS[LETTER[c] || c]; if (id === ids.at(-1)) continue; const v = isVowel(id), s = v && !stressed; if (s) stressed = true; ids.push(id); accent.push(s ? 0.6 + rng() * 0.5 : 0); dur.push(Math.max(3, Math.round((v ? (s ? 11 : 8) : 6) * slow * (n === words.length - 1 ? 1.25 : 1)))); }
    ids.push(1); accent.push(0); dur.push(stop ? 14 : 3);
  });
  ids.unshift(1); dur.unshift(4); accent.unshift(0);
  const T = dur.reduce((a, b) => a + b, 0), pitch = new Float32Array(T), energy = new Float32Array(T), voiced = new Float32Array(T), wide = 1 + mood * 0.4, ask = /\?\s*$/.test(text); let t = 0;
  ids.forEach((id, p) => { for (let i = 0; i < dur[p]; i++, t++) {
    const u = t / T, bump = Math.sin(Math.PI * (i + 0.5) / dur[p]) * accent[p], semis = (2.2 - 5 * u + bump * 4.5 + (ask && u > 0.75 ? (u - 0.75) * 34 : 0)) * wide + mood * 2;
    pitch[t] = f0 * 2 ** (semis / 12); voiced[t] = isVoiced(id) ? 1 : 0; energy[t] = isVowel(id) ? 0.12 + accent[p] * 0.02 : id === 1 ? 0.004 : isVoiced(id) ? 0.07 : 0.03;
  } });
  smooth(energy, 3); smooth(voiced, 2); for (let k = 0; k < 2; k++) smooth(pitch, 5);
  return { ids, dur, pitch, energy, voiced, T };
}
function smooth(a, r) { const b = a.slice(); for (let i = 0; i < a.length; i++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) if (i + k >= 0 && i + k < a.length) { s += b[i + k]; n++; } a[i] = s / n; } }
const gauss = rng => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());

// ── Mel → sound ────────────────────────────────────────────────────────────
// Slaney mel scale, as librosa: linear below 1 kHz, logarithmic above.
const melOf = f => f < 1000 ? f * 3 / 200 : 15 + Math.log(f / 1000) / Math.log(6.4) * 27, hzOf = m => m < 15 ? m * 200 / 3 : 1000 * 6.4 ** ((m - 15) / 27);
const EDGES = Float32Array.from({ length: MELS + 2 }, (_, i) => hzOf(i * melOf(4000) / (MELS + 1)));
const NB = 64;                                        // envelope points, 0–4000 Hz
/** Smooth away the model's own 200 Hz harmonics, so that only the shape of the mouth is left. */
function envelopes(mel, T) {
  const env = new Float32Array(T * NB), lin = new Float32Array(MELS);
  for (let t = 0; t < T; t++) {
    for (let m = 0; m < MELS; m++) lin[m] = 10 ** (Math.min(20, mel[t * MELS + m] * 40 - 40) / 20);
    for (let b = 0; b < NB; b++) { const f = b * 4000 / (NB - 1), wid = 130 + f * 0.03; let s = 0, n = 1e-9; for (let m = 0; m < MELS; m++) { const d = (EDGES[m + 1] - f) / wid; if (d > 2.5 || d < -2.5) continue; const w = Math.exp(-d * d) * (EDGES[m + 2] - EDGES[m]); s += w * lin[m] * lin[m]; n += w; } env[t * NB + b] = Math.sqrt(s / n); }
  }
  return env;
}
function vocode(mel, { T, pitch, voiced }, { tract = 1, breath = 0.12, rng }) {
  const env = envelopes(mel, T), N = T * HOP, out = new Float32Array(N), peak = 34, amp = new Float32Array(peak + 1), next = new Float32Array(peak + 1), phase = new Float64Array(peak + 1);
  const at = (t, f) => { const x = Math.min(NB - 1.001, f / tract * (NB - 1) / 4000), i = x | 0, r = Math.min(T - 1, t) * NB; return env[r + i] + (env[r + i + 1] - env[r + i]) * (x - i); };
  for (let k = 1; k <= peak; k++) phase[k] = k * k * 0.9;                       // spread phases: softer than a click train
  for (let t = 0; t < T; t++) {
    const p0 = pitch[t], p1 = pitch[Math.min(T - 1, t + 1)], v = voiced[Math.min(T - 1, t + 1)], jitter = 1 + (rng() - 0.5) * 0.012;
    for (let k = 1; k <= peak; k++) { const f = p1 * k; next[k] = f < 3800 ? at(t + 1, f) * v * Math.sqrt(p1 / 200) : 0; }
    for (let k = 1; k <= peak; k++) {
      const a0 = amp[k], a1 = next[k]; if (a0 < 1e-5 && a1 < 1e-5) { amp[k] = a1; continue; }
      let ph = phase[k]; const w0 = 2 * Math.PI * k * p0 * jitter / RATE, w1 = 2 * Math.PI * k * p1 * jitter / RATE;
      for (let i = 0, o = t * HOP; i < HOP; i++, o++) { const u = i / HOP; ph += w0 + (w1 - w0) * u; out[o] += (a0 + (a1 - a0) * u) * Math.sin(ph); }
      phase[k] = ph % (2 * Math.PI); amp[k] = a1;
    }
  }
  // hiss: s, t, k and a little breath, as noise in ten bands that follow the envelope
  for (let b = 0; b < 10; b++) {
    const f = 300 + b * 360, w = 2 * Math.PI * f / RATE, r = 0.87, c1 = 2 * r * Math.cos(w), c2 = -r * r, g = 1 - r; let y1 = 0, y2 = 0;
    for (let t = 0; t < T; t++) { const nx = Math.min(T - 1, t + 1), lvl = (q, vo) => at(q, f) * (1 - vo + vo * breath * (b > 3 ? 1.6 : 0.4)), a0 = lvl(t, voiced[t]), a1 = lvl(nx, voiced[nx]);
      for (let i = 0, o = t * HOP; i < HOP; i++, o++) { const y = (rng() * 2 - 1) * g + c1 * y1 + c2 * y2; y2 = y1; y1 = y; out[o] += y * (a0 + (a1 - a0) * i / HOP) * 1.6; } }
  }
  let top = 1e-6; for (const s of out) top = Math.max(top, Math.abs(s));
  const fade = 160; for (let i = 0; i < N; i++) out[i] = Math.tanh(out[i] / top * 1.5) * 0.9 * Math.min(1, i / fade, (N - i) / fade);
  return out;
}

function speak(W, text, { f0 = 200, tract = 1, mood = 0, speed = 1, breath, rng } = {}) {
  const p = prosody(text, { f0, mood, speed, rng }), cond = encode(W, p.ids, p.dur), hears = p.pitch.map((v, t) => p.voiced[t] > 0.5 ? Math.max(150, Math.min(280, v * 200 / f0)) : 0);
  const x = Float32Array.from({ length: p.T * MELS }, () => gauss(rng) * 0.8);
  for (let s = 0; s < STEPS; s++) { const v = velocity(W, cond, hears, p.energy, x, s / STEPS); for (let i = 0; i < x.length; i++) x[i] += v[i] / STEPS; }
  return vocode(x, p, { tract, breath, rng });
}
