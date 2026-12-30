// voice-worker.js — keeps the speech model off the page's own thread.
import { loadVoice } from './voice.js';
import { makeRng } from '../life.js';
const ready = fetch(new URL('../assets/voice/voice.bin', import.meta.url)).then(r => { if (!r.ok) throw new Error('voice.bin ' + r.status); return r.arrayBuffer(); }).then(loadVoice);
onmessage = async ({ data: { id, text, how, seed } }) => {
  try { const pcm = (await ready).speak(text, { ...how, rng: makeRng(seed >>> 0, 1800000) }); postMessage({ id, pcm }, [pcm.buffer]); } catch (e) { postMessage({ id, error: e.message }); }
};
