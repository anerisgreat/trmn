// captions.js — subtitles. The very small story teller (story-worker.js) is told who is there and what they are doing, and
// makes up what they say; the invented voices then speak those very words. Nothing is loaded while subtitles are off.
import { makeRng } from '../life.js';

const PLACE = { 'home/kitchen': 'in the kitchen', 'home/living_room': 'at home', 'home/bedroom': 'in the bedroom', 'home/nursery': 'in the baby’s room', 'home/yard': 'in the garden', 'home/dining_room': 'at the table', street: 'on the street', neighborhood: 'on the street', transit: 'on the bus', car: 'in the car', beach: 'at the beach', park: 'in the park', office: 'at work', 'office/conference': 'at work', factory: 'at work', airplane: 'on a plane', boat: 'on a boat', train: 'on a train', hospital: 'in the hospital', 'hospital/room': 'in the hospital', cemetery: 'at a sad place with many flowers', farm: 'on a farm', stadium: 'at a big game', rooftop: 'on the roof', mountain: 'on a mountain', campsite: 'in a tent in the woods', 'show/studio': 'at a big table' };
const placeOf = loc => PLACE[loc] || (loc.startsWith('school') ? 'at school' : loc.startsWith('home') ? 'at home' : loc.startsWith('university') ? 'at school' : `in the ${loc.split('/').pop().replace(/_/g, ' ')}`);
const DOING = [[/eat/, m => m ? `They were eating ${m}.` : 'They were eating.'], [/drink/, () => '{a} was holding a cup of coffee.'], [/cook|chop/, () => '{a} was making food.'], [/read/, () => '{a} was reading a book.'], [/phone/, () => '{a} was holding a phone.'], [/hug/, () => '{a} gave {b} a big hug.'], [/cry/, () => '{a} was crying.'], [/dance/, () => 'They were dancing.'], [/walk/, () => 'They went for a long walk.'], [/hammer|carry|work|write/, () => '{a} was working hard.'], [/paint/, () => '{a} was painting a picture.'], [/guitar|piano|sing/, () => '{a} was playing a song.'], [/sleep|lie/, () => '{a} was in bed.'], [/drive/, () => '{a} was driving.'], [/sit/, () => 'They sat next to each other.']];
const EVENTS = [[/breakup|divorce|separat|parting/, 'They did not love each other any more, and it was time to say goodbye.'], [/wedding|marri/, 'It was the day of the wedding.'], [/proposal|engag/, '{a} had a ring in a small box.'], [/funeral|death|goodbye/, 'Someone they loved had died.'], [/birth$|born/, 'A new baby had come.'], [/fight|argu|affair/, 'They were very angry with each other.'], [/first_kiss|first_date|crush/, '{a} liked {b} very much.'], [/fired|laid_off|job_loss/, '{a} had lost the job.'], [/graduat/, 'School was over for ever.']];
const cap = s => s && s[0].toUpperCase() + s.slice(1);
/** One or two whole sentences, or null. */
export function tidy(t) {
  t = String(t || '').replace(/\s+/g, ' ').replace(/[^\p{L}\p{N} .,!?'’-]/gu, '').trim(); const s = t.match(/[^.!?]+[.!?]+/g) || (t.length > 3 ? [t + '…'] : []);
  let out = ''; for (const x of s.slice(0, 2)) if (!out || (out + x).length < 96) out += x; out = out.trim();
  return /\p{L}{2}/u.test(out) && out.length < 150 ? cap(out) : null;
}
export const readTime = t => 1.1 + t.split(' ').length * 0.32;

export function makeCaptions({ el, audio, store, onChange = () => {} }) {
  const wantsLess = navigator.connection?.saveData || !matchMedia('(hover: hover)').matches;       // phones: only when asked, it is an 18 MB download
  let on = store.get('cc') ? store.get('cc') === '1' : !wantsLess, worker = null, broken = false, id = 0, timer = 0, now = null; const jobs = new Map();
  function ask(prompt, seed) {
    if (!worker) {
      const fail = m => { console.info('subtitles:', m); broken = true; for (const f of jobs.values()) f(null); jobs.clear(); };
      try { worker = new Worker(new URL('./story-worker.js', import.meta.url), { type: 'module' }); } catch (e) { fail(e.message); return Promise.resolve(null); }
      worker.onerror = e => fail(e.message); worker.onmessage = ({ data }) => { const f = jobs.get(data.id); jobs.delete(data.id); if (data.error) fail(data.error); f?.(data.error ? null : data.text); };
    }
    return new Promise(ok => { jobs.set(++id, ok); worker.postMessage({ id, prompt, seed }); });
  }
  function show(name, text, seconds) { clearTimeout(timer); el.textContent = ''; if (!text) return; if (name) { const b = document.createElement('b'); b.textContent = name + ' '; el.append(b); } el.append(text); timer = setTimeout(() => { el.textContent = ''; }, seconds * 1000 + 250); }
  /** Keep a few lines ahead of the conversation, each one written with the ones before it in mind. */
  async function write(s) {
    if (s.busy) return; s.busy = true;
    while (s === now && on && !broken && s.lines.length < 4 && s.n < 40) {
      const main = s.n % 2 === 0, [a, b] = main ? [s.a, s.b] : [s.b, s.a], r = s.rng, verb = s.sad ? ['said', 'whispered', 'said', 'cried'] : ['said', 'asked', 'said', 'smiled and said'];
      const lead = `${cap(a)} looked at ${b} and ${verb[(r() * verb.length) | 0]}, "`, raw = await ask(`${s.intro} ${s.said.slice(-5).join(' ')} ${lead}`, (r() * 2 ** 31) | 0); if (s !== now) return;
      const text = tidy(raw); s.n++; if (!text || s.past.has(text)) { s.n--; if (++s.miss > 6) break; continue; }
      s.past.add(text); s.said.push(`${lead}${text}"`); const line = { main, text, buf: null }; s.lines.push(line); audio.speech(text, main ? s.whoA : s.whoB, s.mood).then(x => { line.buf = x; });
    }
    s.busy = false;
  }
  return {
    get on() { return on && !broken; }, show,
    toggle() { on = !on; store.set('cc', on ? '1' : '0'); broken = false; if (!on) show(); else if (now) setTimeout(write, 0, now); onChange(on); return on; },
    clear() { now = null; show(); },
    /** A new scene. `d`: { a, b, whoA, whoB, location, pose, meal, weather, tone, event, seed, relation } or null when nobody talks. */
    scene(d) {
      show(); now = null; if (!d) return; const fill = t => t.replaceAll('{a}', d.a).replaceAll('{b}', d.b);
      const doing = DOING.find(x => x[0].test(d.pose || ''))?.[1](d.meal) || '', ev = EVENTS.find(x => x[0].test(d.event || ''))?.[1] || '', mood = d.tone < 0 ? `${d.a} was very sad.` : d.tone > 0 ? `${d.a} was very happy.` : '';
      const s = now = { a: d.a, b: d.b, whoA: d.whoA, whoB: d.whoB, mood: Math.max(-1, Math.min(1, d.tone)), sad: d.tone < 0, rng: makeRng(d.seed, 1640000 + d.key % 50000), lines: [], said: [], past: new Set(), n: 0, miss: 0, busy: false,
        intro: cap(fill([`${d.weather ? `It was a ${d.weather} day.` : ''} {a} and ${d.relation}{b} were ${placeOf(d.location)}.`, ev, doing, mood].filter(Boolean).join(' ').trim())) };
      if (on && !broken) setTimeout(() => { if (now === s) write(s); }, 2500);          // not for scenes that are only passed by
    },
    /** Somebody opens their mouth. → seconds, or undefined when there is no line for them yet */
    turn(main) {
      const s = now; if (!on || broken || !s || s.lines[0]?.main !== main) return undefined; const l = s.lines.shift(), d = Math.max(audio.playSpeech(l.buf, main ? 1 : 0.8), readTime(l.text));
      show(cap(main ? s.a : s.b) + ':', l.text, d); write(s); return d;
    },
  };
}
