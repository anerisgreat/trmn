// life-worker.js — works out a whole life aside, so that the page stays awake while tuning in. A life goes back whole; its
// buffer is handed over, not copied. Names lose their class on the way: revive() in life.js puts it back.
import { simulateLife } from '../life.js';
import { starNow } from './live.js';

onmessage = ({ data: { id, seed, who, star } }) => {
  try {
    if (star != null) return postMessage({ id, star: starNow(star) });
    const life = simulateLife(seed, who);
    postMessage({ id, life }, [life.buf.buffer]);
  } catch (e) { postMessage({ id, error: e.message }); }
};
