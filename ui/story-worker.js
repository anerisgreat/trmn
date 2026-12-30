// story-worker.js — a very small story teller (TinyStories-1M) off the main thread. It only continues a text up to the next quotation mark.
// Loaded on first use: the runtime and the tokenizer library come from a CDN, the model from this site.
const CDN = 'https://cdn.jsdelivr.net/npm/', VOCAB = 50257, EOS = 50256;
let ready = null;
const boot = () => ready ||= (async () => {
  const base = new URL('../model/', import.meta.url), name = 'TinyStories-1M';
  const probe = await fetch(new URL(name + '/config.json', base)); if (!probe.ok) throw new Error('model not built');
  const ort = await import(CDN + 'onnxruntime-web@1.20.1/dist/ort.wasm.min.mjs'); ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = CDN + 'onnxruntime-web@1.20.1/dist/';
  const { env, AutoTokenizer } = await import(CDN + '@huggingface/transformers@3/dist/transformers.min.js');
  env.localModelPath = base.pathname; env.allowRemoteModels = false; env.allowLocalModels = true;
  const [tokenizer, session] = await Promise.all([AutoTokenizer.from_pretrained(name), ort.InferenceSession.create(new URL(name + '/onnx/model.onnx', base).href, { executionProviders: ['wasm'] })]);
  return { ort, tokenizer, session };
})();
const rngOf = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function sample(logits, rnd, seen, k = 30, temp = 0.75) {
  const top = []; let floor = -Infinity;
  for (let i = 0; i < logits.length; i++) { const v = seen.has(i) ? logits[i] - 0.9 : logits[i]; if (v > floor || top.length < k) { top.push([v, i]); if (top.length > k * 4) { top.sort((a, b) => b[0] - a[0]); top.length = k; floor = top[k - 1][0]; } } }
  top.sort((a, b) => b[0] - a[0]); top.length = Math.min(k, top.length);
  const e = top.map(([v, i]) => [Math.exp((v - top[0][0]) / temp), i]); let r = rnd() * e.reduce((s, x) => s + x[0], 0);
  for (const [v, i] of e) if ((r -= v) <= 0) return i; return e[0][1];
}
onmessage = async ({ data: { id, prompt, seed, max = 26 } }) => {
  try {
    const { ort, tokenizer, session } = await boot(), ids = Array.from(tokenizer(prompt).input_ids.data, Number).slice(-220), start = ids.length, rnd = rngOf(seed), seen = new Set(); let raw = '';
    for (let n = 0; n < max; n++) {
      const { logits } = await session.run({ input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]) });
      const t = sample(logits.data.subarray((ids.length - 1) * VOCAB, ids.length * VOCAB), rnd, seen); if (t === EOS) break;
      ids.push(t); seen.add(t); raw = tokenizer.decode(ids.slice(start), { skip_special_tokens: true }); if (/["\n]/.test(raw)) break;
    }
    postMessage({ id, text: raw.split(/["\n]/)[0].trim() });
  } catch (e) { postMessage({ id, error: String(e.message || e) }); }
};
