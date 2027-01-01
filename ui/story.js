// story.js — runs the story teller (TinyStories-Instruct-8M, packed by scripts/pack-story.py) in plain JS with the voice's WASM kernel.
// It remembers what it has read (one key and value per word and layer), so a line that continues the same story costs only its new words.
// No library and no other site is needed. Runs in a worker and in Node.
import { KERNEL } from './voice.js';

const { exp, min, max, sqrt, tanh, abs } = Math, PAGE = 65536;
const ROOM = 64;                                                                      // words pushed through at once
/** The word pieces of GPT-2: bytes are written as printable letters. */
const BYTES = (() => { const m = [], n = {}; let x = 256; for (let i = 0; i < 256; i++) { const c = (i > 32 && i < 127) || (i > 160 && i < 173) || i > 173 ? i : x++; m[i] = String.fromCharCode(c); n[m[i]] = i; } return { to: m, from: n }; })();
const SPLIT = /'(?:s|t|re|ve|m|ll|d)| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu;

export function makeStory(buf) {
  const view = new DataView(buf), hl = view.getUint32(8, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 12, hl))), base = 12 + hl, { d, heads, layers, words } = h, dh = d / heads, V = words.length, Vp = (V + 3) & ~3;
  const id = new Map(words.map((w, i) => [w, i])), rank = new Map(); for (let i = 0; i < h.merges.length; i += 2) rank.set(h.merges[i] * V + h.merges[i + 1], i);
  // weights go into the kernel's memory as floats: 9 million of them, 37 MB
  const T = new Map(h.t.map(e => [e.n, e])), mats = [...T.values()].filter(e => e.q && e.n !== 'wpe'), size = e => (e.n === 'wte' ? Vp : e.s[0]) * e.s[1], start = PAGE * 2, need = mats.reduce((a, e) => a + size(e) * 4, start), scratch = (ROOM * (d * 6 + 1024) + 3 * Vp + layers * (2 * d + 1024) + 1024) * 4;
  const memory = new WebAssembly.Memory({ initial: Math.ceil((need + scratch) / PAGE) + 1 }), { mul } = new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(KERNEL), c => c.charCodeAt(0))), { env: { memory } }).exports;
  const rows = (e, out) => { const [n, m] = e.s, k = new Float32Array(buf.slice(base + e.o, base + e.o + n * 4)), q = new Int8Array(buf, base + e.o + n * 4, n * m); for (let r = 0, i = 0; r < n; r++) for (let c = 0; c < m; c++, i++) out[i] = q[i] * k[r]; return out; };
  const at = {}; let p = start; for (const e of mats) { rows(e, new Float32Array(memory.buffer, p, size(e))); at[e.n] = p; p += size(e) * 4; }
  const f32 = n => new Float32Array(buf.slice(base + T.get(n).o, base + T.get(n).o + T.get(n).s[0] * 4)), pos = rows(T.get('wpe'), new Float32Array(h.pos * d)), wte = new Float32Array(memory.buffer, at.wte, Vp * d);
  const zero = p; p += max(Vp, 1024) * 4; const bias = {}; for (let i = 0; i < layers; i++) for (const k of ['o', 'fc', 'pr']) { const b = f32(`${i}.${k}.b`); bias[`${i}.${k}`] = p; new Float32Array(memory.buffer, p, b.length).set(b); p += b.length * 4; }
  const F = n => { const a = p; p += n * 4; if (p > memory.buffer.byteLength) throw new Error('scratch'); return [a, new Float32Array(memory.buffer, a, n)]; };
  if (p + (ROOM * (d * 6 + 1024) + Vp) * 4 > memory.buffer.byteLength) throw new Error('memory');
  const [ax, X] = F(ROOM * d), [aq, Q] = F(ROOM * d), [ak, K] = F(ROOM * d), [av, U] = F(ROOM * d), [ah, H] = F(ROOM * 1024), [ay, Y] = F(ROOM * d), [al, L] = F(Vp);
  const ln = Array.from({ length: layers }, (_, i) => ['ln1', 'ln2'].map(k => [f32(`${i}.${k}.w`), f32(`${i}.${k}.b`)])), last = [f32('lnf.w'), f32('lnf.b')];
  const keys = ln.map(() => new Float32Array(h.pos * d)), vals = ln.map(() => new Float32Array(h.pos * d)), S = new Float32Array(ROOM * d), score = new Float32Array(h.pos);
  let seen = [];                                                                      // the words already read
  const norm = (src, n, [w, b], out) => { for (let r = 0; r < n; r++) { const o = r * d; let m = 0, v = 0; for (let i = 0; i < d; i++) m += src[o + i]; m /= d; for (let i = 0; i < d; i++) v += (src[o + i] - m) ** 2; const k = 1 / sqrt(v / d + 1e-5); for (let i = 0; i < d; i++) out[o + i] = (src[o + i] - m) * k * w[i] + b[i]; } };
  function push(ids) {                                                                // reads up to ROOM words; the last one's prediction is in L
    const n = ids.length, t0 = seen.length; for (let r = 0; r < n; r++) { const a = ids[r] * d, b = (t0 + r) * d; for (let i = 0; i < d; i++) S[r * d + i] = wte[a + i] + pos[b + i]; }
    for (let l = 0; l < layers; l++) {
      norm(S, n, ln[l][0], X); mul(ax, n, d, d, at[`${l}.q.w`], zero, aq); mul(ax, n, d, d, at[`${l}.k.w`], zero, ak); mul(ax, n, d, d, at[`${l}.v.w`], zero, av);
      const KK = keys[l], VV = vals[l]; KK.set(K.subarray(0, n * d), t0 * d); VV.set(U.subarray(0, n * d), t0 * d); X.fill(0, 0, n * d);
      for (let r = 0; r < n; r++) for (let g = 0; g < heads; g++) {
        const o = r * d + g * dh, t = t0 + r + 1, from = l % 2 ? max(0, t - 256) : 0; let top = -Infinity, sum = 0;
        for (let j = from; j < t; j++) { let s = 0; const a = j * d + g * dh; for (let i = 0; i < dh; i++) s += Q[o + i] * KK[a + i]; score[j] = s; if (s > top) top = s; }
        for (let j = from; j < t; j++) sum += score[j] = exp(score[j] - top);
        for (let j = from; j < t; j++) { const s = score[j] / sum; if (s < 1e-5) continue; const a = j * d + g * dh; for (let i = 0; i < dh; i++) X[o + i] += s * VV[a + i]; }
      }
      mul(ax, n, d, d, at[`${l}.o.w`], bias[`${l}.o`], ay); for (let i = 0; i < n * d; i++) S[i] += Y[i];
      norm(S, n, ln[l][1], X); mul(ax, n, d, 1024, at[`${l}.fc.w`], bias[`${l}.fc`], ah);
      for (let i = 0; i < n * 1024; i++) { const x = H[i]; H[i] = 0.5 * x * (1 + tanh(0.7978845608 * (x + 0.044715 * x * x * x))); }
      mul(ah, n, 1024, d, at[`${l}.pr.w`], bias[`${l}.pr`], ay); for (let i = 0; i < n * d; i++) S[i] += Y[i];
    }
    for (const x of ids) seen.push(x);
    const o = (n - 1) * d; norm(S.subarray(o, o + d), 1, last, X); mul(ax, 1, d, Vp, at.wte, zero, al); return L;
  }
  /** Reads a whole text; what it has in common with the one before is not read again. → scores for the next word */
  function read(ids) { ids = ids.slice(-(h.pos - 60)); let k = 0; while (k < seen.length && k < ids.length - 1 && seen[k] === ids[k]) k++; seen.length = k; let out; for (; k < ids.length; k += ROOM) out = push(ids.slice(k, k + ROOM)); return out; }
  const bpe = w => {
    if (id.has(w)) return [id.get(w)]; const a = [...w].map(c => id.get(c)).filter(x => x != null);
    for (;;) { let best = Infinity, j = -1; for (let i = 0; i + 1 < a.length; i++) { const r = rank.get(a[i] * V + a[i + 1]); if (r < best) { best = r; j = i; } } if (j < 0) return a; const m = id.get(words[a[j]] + words[a[j + 1]]); if (m == null) return a; a.splice(j, 2, m); }
  };
  const encode = s => (s.match(SPLIT) || []).flatMap(w => bpe([...new TextEncoder().encode(w)].map(b => BYTES.to[b]).join('')));
  const decode = ids => new TextDecoder().decode(Uint8Array.from([...ids.map(i => words[i]).join('')], c => BYTES.from[c]));
  /**
   * Continues a text up to the next quotation mark. avoid: words (whole pieces) that may not come; like: words it should reach for.
   * → { text, ended (it closed the quotation itself), p (how sure it was, per word) }
   */
  function say(prompt, { rnd, max: most = 30, temp = 0.7, top = 30, avoid, like } = {}) {
    const ids = typeof prompt === 'string' ? encode(prompt) : prompt; let out = read(ids), raw = '', sum = 0; const got = [], used = new Map();
    for (let n = 0; n < most; n++) {
      const best = []; let floor = -Infinity;
      for (let i = 0; i < V; i++) { let v = out[i]; if (v < floor - 2) continue; if (avoid?.has(i)) continue; if (like?.has(i) && !used.has(i)) v += 1.6; const u = used.get(i); if (u) v -= 0.55 * min(u, 3); if (v > floor || best.length < top) { best.push([v, i]); if (best.length > top * 3) { best.sort((a, b) => b[0] - a[0]); best.length = top; floor = best[top - 1][0]; } } }
      best.sort((a, b) => b[0] - a[0]); best.length = min(top, best.length); const e = best.map(([v]) => exp((v - best[0][0]) / temp)), all = e.reduce((a, b) => a + b, 0); let r = rnd() * all, c = 0; while (c < e.length - 1 && (r -= e[c]) > 0) c++;
      const t = best[c][1]; if (t === h.eos) break; sum += Math.log(e[c] / all); got.push(t); used.set(t, (used.get(t) || 0) + 1); raw = decode(got); if (/["\n]/.test(raw)) break; if (seen.length >= h.pos - 1) break; out = push([t]);
    }
    return { text: raw.split(/["\n]/)[0].trim(), ended: raw.includes('"'), p: got.length ? sum / got.length : -9 };
  }
  /** The pieces that spell these words, with and without a capital and a space before them: only words of one piece count. */
  const pieces = list => new Set(list.flatMap(w => [w, ' ' + w, w[0].toUpperCase() + w.slice(1), ' ' + w[0].toUpperCase() + w.slice(1)]).map(w => encode(w)).filter(a => a.length === 1).map(a => a[0]));
  return { say, encode, decode, read, pieces, words: V, get length() { return seen.length; } };
}
