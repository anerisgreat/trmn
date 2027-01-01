// captions.js — subtitles. The story teller (story-worker.js) is told who is there and what they are doing (scenario.js), and
// makes up what they say; the invented voices then speak those very words. Somebody alone is heard thinking, in italics and without a
// voice. Nothing is loaded while subtitles are off.
import { makeRng } from '../life.js';
import { makeScript } from './scenario.js';

const cap = s => s && s[0].toUpperCase() + s.slice(1);
export const readTime = t => 1.1 + t.split(' ').length * 0.32;
const ROUND = 6;                                                      // so many lines about one thing, then the talk moves on

export function makeCaptions({ el, audio, store, onChange = () => {} }) {
  const wantsLess = navigator.connection?.saveData || !matchMedia('(hover: hover)').matches;       // phones: only when asked, it is a 10 MB download
  let on = store.get('cc') ? store.get('cc') === '1' : !wantsLess, worker = null, broken = false, id = 0, timer = 0, muse = 0, now = null; const jobs = new Map();
  function ask(q) {
    if (!worker) {
      const fail = m => { console.info('subtitles:', m); broken = true; for (const f of jobs.values()) f(null); jobs.clear(); };
      try { worker = new Worker(new URL('./story-worker.js', import.meta.url), { type: 'module' }); } catch (e) { fail(e.message); return Promise.resolve(null); }
      worker.onerror = e => fail(e.message); worker.onmessage = ({ data }) => { const f = jobs.get(data.id); jobs.delete(data.id); if (data.error) fail(data.error); f?.(data.error ? null : data.text); };
    }
    return new Promise(ok => { jobs.set(++id, ok); worker.postMessage({ ...q, id }); });
  }
  function show(name, text, seconds, thought = false) {
    clearTimeout(timer); el.textContent = ''; el.classList.toggle('thought', thought); if (!text) return;
    if (name) { const b = document.createElement('b'); b.textContent = name + ' '; el.append(b); } el.append(text); timer = setTimeout(() => { el.textContent = ''; }, seconds * 1000 + 250);
  }
  /** The next line of a scene, written with the ones before it in mind. → in the real names, or '' */
  async function line(s, main, extra = '') {
    if (!s.script || s.n % ROUND === 0 && s.n !== s.at) { const old = s.script; s.at = s.n; s.script = makeScript({ ...s.d, rng: s.rng, round: Math.floor(s.n / ROUND) }); s.told = s.told.slice(-2).map(x => s.script.tell(old.real(x))); s.said = s.said.slice(-6); }
    const c = s.script, lead = c.lead(main), text = await ask({ prompt: `${c.open} ${[...s.told.slice(-4), extra, lead].filter(Boolean).join(' ')}`, words: c.words, avoid: c.avoid, like: c.like, said: s.said, self: main ? c.a : c.b, other: main ? c.b : c.a, seed: (s.rng() * 2 ** 31) | 0, tries: 3 });
    if (!text) return ''; s.said.push(text); s.told.push(`${lead}${text}"`); return c.real(text);
  }
  /** Keep a few lines ahead of the conversation. */
  async function write(s) {
    if (s.busy) return; s.busy = true;
    while (s === now && on && !broken && s.lines.length < 4 && s.miss < 6) {
      const main = s.n % 2 === 0, text = await line(s, main); if (s !== now) return;
      if (!text) { s.miss++; continue; } s.n++; const l = { main, text, buf: null }; s.lines.push(l); audio.speech(text, main ? s.d.whoA : s.d.whoB, s.mood).then(x => { l.buf = x; });
    }
    s.busy = false;
  }
  /** Alone: a thought now and then. */
  function think(s, wait) {
    clearTimeout(muse); muse = setTimeout(async () => {
      if (s !== now || !on || broken || document.hidden) return s === now && think(s, 20); const text = await line(s, true); if (s !== now || !on) return;
      if (text) { s.n++; show(cap(s.d.a) + ':', text, readTime(text) + 1.6, true); } think(s, 24 + s.rng() * 40);
    }, wait * 1000);
  }
  const begin = s => { if (s.d.b) write(s); else if (s.d.awake) think(s, 3 + s.rng() * 5); };
  return {
    get on() { return on && !broken; }, show,
    toggle() { on = !on; store.set('cc', on ? '1' : '0'); broken = false; if (!on) show(); else if (now) setTimeout(begin, 0, now); onChange(on); return on; },
    clear() { now = null; clearTimeout(muse); show(); },
    /** A new scene. `d`: see makeScript in scenario.js, with seed and key instead of rng, and awake; b is null for somebody alone; d is null when there is nothing to hear. */
    scene(d) {
      show(); clearTimeout(muse); now = null; if (!d) return;
      const s = now = { d, mood: Math.max(-1, Math.min(1, d.tone)), rng: makeRng(d.seed, 1640000 + d.key % 50000), lines: [], told: [], said: [], n: 0, at: -1, miss: 0, busy: false };
      if (on && !broken) setTimeout(() => { if (now === s) begin(s); }, 2500);          // not for scenes that are only passed by
    },
    /** Somebody opens their mouth. → seconds, or undefined when there is no line for them yet */
    turn(main) {
      const s = now; if (!on || broken || !s || !s.d.b || s.lines[0]?.main !== main) return undefined; const l = s.lines.shift(), d = Math.max(audio.playSpeech(l.buf, main ? 1 : 0.8), readTime(l.text));
      show(cap(main ? s.d.a : s.d.b) + ':', l.text, d); write(s); return d;
    },
    /** For the talk box: a voice from the sky asks the star something. → what they answer, or null */
    warm: () => ask({ warm: true }),
    async answer(d, question, rng) {
      const c = makeScript({ ...d, b: null, whoB: null, relation: '', rng }), he = d.whoA.male ? 'He' : 'She', q = c.tell(question).replace(/["\n]/g, ' ').slice(0, 160);
      broken = false; const text = await ask({ prompt: `${c.open} Then ${c.a} heard a voice from the sky. The voice said, "${q}" ${c.a} looked up. ${he} answered, "`, words: [...c.words, ...q.toLowerCase().match(/[a-z]{4,}/g) || []], avoid: c.avoid, like: [], said: [], self: c.a, other: '', seed: (rng() * 2 ** 31) | 0, tries: 5 });
      return text == null ? null : c.real(text);
    },
  };
}
