// Everything in render/things.js: /dev/preview.html?page=/dev/things-preview.js&from=0 (forty at a time)
import { THINGS } from '../render/things.js';
export default ({ THREE, scene, q, makeRng }) => {
  const l = Object.keys(THINGS).filter(k => THINGS[k]); l.slice(+(q.get('from') || 0), +(q.get('from') || 0) + 40).forEach((k, i) => { const g = THINGS[k][1](makeRng(1, 7)), s = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()), f = 1.7 / Math.max(s.x, s.y, s.z), p = new THREE.Group(); g.position.y -= new THREE.Box3().setFromObject(g).min.y; p.add(g); p.scale.setScalar(f); p.rotation.y = -0.35; p.position.set((i % 8 - 3.5) * 2.6, (2 - (i / 8 | 0)) * 2.3, 0); scene.add(p); console.log(k); });
  scene.fog = null; const w = 11, h = w / 1.8; const camera = new THREE.OrthographicCamera(-w, w, h, -h, 0.1, 100); camera.position.set(0, 9, 30); camera.lookAt(0, 0.8, 0); return { camera };
};
