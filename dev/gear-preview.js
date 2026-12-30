// /dev/preview.html?page=/dev/gear-preview.js&set=gear|keepsakes&skill=20,60,95&from=0&n=12&w=1500   size check: warns when a thing is too big or floats
import { hobbyGear, keepsake, GEAR_IDS, KEEPSAKE_IDS } from '/render/gear.js';
import { THREE, slab, box, bake, group, at } from '/render/kit.js';
import { makeRng } from '/life.js';
export default function ({ scene, q }) {
  const n = (k, d) => q.has(k) ? +q.get(k) : d, small = q.get('set') === 'keepsakes', skills = (q.get('skill') || '15,55,95').split(',').map(Number), W = n('w', 1500), all = (small ? KEEPSAKE_IDS : GEAR_IDS).filter(id => !q.has('ids') || q.get('ids').split(',').includes(id)).slice(n('from', 0), n('from', 0) + n('n', 99));
  const items = all.flatMap((id, i) => (small ? [1, 2, 3] : skills).map(s => ({ id, s, g: small ? keepsake({ id }, makeRng(s, 40 + i)) : hobbyGear(id, { skill: s, rng: makeRng(n('seed', 1), 40 + i) }) })));
  const cols = n('cols', 9), rows = Math.ceil(items.length / cols), sx = small ? 0.33 : 1.3, H = Math.round(W * rows * (small ? 1 : 1.35) / cols); q.set('h', H); let tris = 0, most = 0, who = '';
  scene.background = new THREE.Color(0xcdb89a); scene.fog = null;
  const cw = sx, ch = sx * (small ? 1 : 1.35); // one orthographic world: each row stands on its own shelf
  items.forEach((it, i) => {
    const c = new THREE.Box3().setFromObject(it.g), w = c.max.x - c.min.x, d = c.max.z - c.min.z, lim = small ? [0.27, 0.27, 0.27] : [1.02, 2.1, 0.62]; let t = 0; it.g.traverse(o => { if (o.isMesh) t += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); tris += t; if (t > most) { most = t; who = it.id; }
    const bad = [w > lim[0] && 'wide ' + w.toFixed(2), d > lim[2] && 'deep ' + d.toFixed(2), c.max.y > lim[1] && 'high ' + c.max.y.toFixed(2), Math.abs(c.min.y) > 0.012 && 'floor ' + c.min.y.toFixed(3), !small && Math.max(-c.min.x, c.max.x) > 0.52 && `x ${c.min.x.toFixed(2)}..${c.max.x.toFixed(2)}`, !small && (c.min.z < -0.32 || c.max.z > 0.32) && `z ${c.min.z.toFixed(2)}..${c.max.z.toFixed(2)}`].filter(Boolean); if (bad.length) console.log(it.id, it.s, bad.join(', '));
    const x = (i % cols - (cols - 1) / 2) * cw, y = -(i / cols | 0) * ch * 1.06; scene.add(at(group(bake(it.g)), x, y, 0, small ? 0.35 : 0.3)); if (i % cols === 0) scene.add(slab(cols * cw, small ? 0.3 : 0.9, 0xb89a78, 0, y, 0));
    const l = document.createElement('div'); l.className = 'l'; l.style.cssText = `left:${(i % cols) * W / cols}px;top:${(i / cols | 0) * H / rows}px;font-size:10px`; l.textContent = `${it.id} ${it.s}`; document.body.append(l);
  });
  const tall = rows * ch * 1.06 * Math.cos(0.3), cam = new THREE.OrthographicCamera(-cols * cw / 2, cols * cw / 2, tall / 2, -tall / 2, 0.1, 60), mid = -(rows - 1) * ch * 1.06 / 2 + ch * 0.42; cam.position.set(0, mid + 20 * Math.sin(0.3), 20 * Math.cos(0.3)); cam.lookAt(0, mid, 0);
  console.log(`avg ${(tris / items.length) | 0} tris, most ${most | 0} (${who})`); return { camera: cam };
}
