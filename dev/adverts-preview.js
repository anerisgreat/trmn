// The products of ui/adverts.js in a grid: /dev/preview.html?page=/dev/adverts-preview.js
import { ADS } from '../ui/adverts.js';
import { PRODUCTS } from '../render/sets/studio.js';
import { text } from '../render/sets/civic.js';
export default ({ THREE, scene }) => {
  ADS.forEach((ad, i) => { const g = PRODUCTS[ad.shape](ad.a, ad.b, ad.name), x = (i % 8 - 3.5) * 1.9, y = 5.4 - (i / 8 | 0) * 1.95; g.position.set(x, y, 0); g.rotation.y = -0.45; scene.add(g); const t = text(ad.name, 0.11, 0x33302f); t.position.set(x, y - 0.22, 0.6); scene.add(t); });
  const camera = new THREE.PerspectiveCamera(21, 2, 0.1, 100); camera.position.set(0, 3.6, 22); camera.lookAt(0, 3.1, 0); return { camera };
};
