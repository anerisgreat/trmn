// talk.js — speak to the star. Nothing is fetched until the box is focused for the first time.
// onnxruntime-web must be a classic script; the model takes input_ids only.
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.min.js';
const TOK = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3/dist/transformers.min.js';
const EOS = 50256, VOCAB = 50257, MAX_NEW = 48;
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('could not load ' + src)); document.head.append(s); });

let ready = null;
function boot() {
  return ready ||= (async () => {
    const base = new URL('../model/', import.meta.url);
    const probe = await fetch(new URL('TinyStories-1M/config.json', base)); if (!probe.ok) throw new Error('model not built');
    if (!globalThis.ort) await script(ORT);
    const { env, AutoTokenizer } = await import(TOK);
    env.localModelPath = base.pathname; env.allowRemoteModels = false; env.allowLocalModels = true;
    const [tokenizer, session] = await Promise.all([AutoTokenizer.from_pretrained('TinyStories-1M'),
      ort.InferenceSession.create(new URL('TinyStories-1M/onnx/model.onnx', base).href, { executionProviders: ['wasm'] })]);
    return { tokenizer, session };
  })();
}
function sample(logits, rnd, k = 40, temp = 0.85) {
  const top = []; let floor = -Infinity;
  for (let i = 0; i < logits.length; i++) if (logits[i] > floor || top.length < k) { top.push([logits[i], i]); if (top.length > k * 4) { top.sort((a, b) => b[0] - a[0]); top.length = k; floor = top[k - 1][0]; } }
  top.sort((a, b) => b[0] - a[0]); top.length = Math.min(k, top.length);
  const e = top.map(([v, i]) => [Math.exp((v - top[0][0]) / temp), i]); let r = rnd() * e.reduce((s, x) => s + x[0], 0);
  for (const [v, i] of e) if ((r -= v) <= 0) return i; return e[0][1];
}

export function initTalk({ form, input, reply, who, rng, onSpeak, onReply = () => 0 }) {
  let busy = false, hide = 0;
  const say = (t, note) => { clearTimeout(hide); reply.className = note ? 'note' : ''; reply.textContent = t; };
  const later = ms => { hide = setTimeout(() => { reply.textContent = ''; }, ms); };
  const gone = e => { console.info('talk box:', e.message); say(`${who().first} can't hear you on this set. The voice model is not installed.`, true); later(6000); ready = null; };
  let warmed = false;
  input.addEventListener('focus', () => { if (warmed) return; warmed = true; boot().catch(gone); });
  form.addEventListener('submit', async ev => {
    ev.preventDefault(); const text = input.value.trim(); if (!text || busy) return;
    busy = true; input.value = ''; let hold = 0;
    try {
      say(`${who().first} looks around…`, true);
      const { tokenizer, session } = await boot(), w = who();
      const kind = w.age < 13 ? (w.male ? 'boy' : 'girl') : w.age > 65 ? `old ${w.male ? 'man' : 'woman'}` : w.male ? 'man' : 'woman';
      const prompt = `There was a ${kind} named ${w.first}. Someone asked ${w.male ? 'him' : 'her'}, "${text}" ${w.first} smiled and said, "`;
      const ids = Array.from(tokenizer(prompt).input_ids.data, Number), start = ids.length, rnd = rng(); let out = '';
      onSpeak(true);
      for (let n = 0; n < MAX_NEW; n++) {
        const t = new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]);
        const { logits } = await session.run({ input_ids: t });
        const id = sample(logits.data.subarray((ids.length - 1) * VOCAB, ids.length * VOCAB), rnd); if (id === EOS) break;
        ids.push(id); const raw = tokenizer.decode(ids.slice(start), { skip_special_tokens: true });
        out = raw.split('"')[0].trim(); if (out) say(out);
        if (raw.includes('"') || /[.!?]\s*\S*$/.test(out) && out.length > 60) break;
      }
      if (!out) say('…'); hold = await onReply(out); later(9000);
    } catch (e) { gone(e); }
    setTimeout(() => onSpeak(false), Math.max(900, hold * 1000)); busy = false;
  });
}
