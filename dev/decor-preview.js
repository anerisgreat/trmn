// The hosts' studio in all its decorations: /dev/preview.html?page=/dev/decor-preview.js&from=0
import { SETS, DECOR, dressed } from '../render/sets/studio.js';
export default ({ THREE, scene, q, makeRng }) => {
  Object.keys(DECOR).slice(+(q.get('from') || 0), +(q.get('from') || 0) + 9).forEach((k, i) => { dressed.decor = k; const s = SETS['show/studio']({ rng: makeRng(1, 200000) }); s.group.position.set((i % 3 - 1) * 14, (1 - (i / 3 | 0)) * 6, 0); scene.add(s.group); });
  scene.fog = null; const w = 21, h = w / 2.39 * 1.0; const camera = new THREE.OrthographicCamera(-w, w, h, -h, 0.1, 100); camera.position.set(0, 3.2, 30); camera.lookAt(0, 1.9, 0); return { camera };
};
