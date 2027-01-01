// story-worker.js — the story teller (story.js) off the main thread. Its model is on this site; nothing else is loaded.
import { makeStory } from './story.js';
import { writeLine } from './scenario.js';

let ready = null, sets = { key: '' };
const boot = () => ready ||= (async () => { const r = await fetch(new URL('../model/story.bin', import.meta.url)); if (!r.ok) throw new Error('the story teller is not built (nix build)'); return makeStory(await r.arrayBuffer()); })();
const rngOf = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** { id, prompt, words, avoid, like, said, self, other, seed, tries } → { id, text } */
onmessage = async ({ data: q }) => {
  try {
    const story = await boot(); if (q.warm) return postMessage({ id: q.id, text: '' });
    const key = `${q.avoid.length}|${q.avoid[0]}|${q.avoid.at(-1)}|${q.avoid.join().length}|${q.like}`; if (sets.key !== key) sets = { key, avoid: story.pieces(q.avoid), like: story.pieces(q.like) };
    postMessage({ id: q.id, text: writeLine(story, { ...q, rnd: rngOf(q.seed), sets })?.text || '' });
  } catch (e) { postMessage({ id: q.id, error: String(e.message || e) }); }
};
