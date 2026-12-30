// Sheet of dishes: /dev/preview.html?page=/dev/food-preview.js&from=0&n=40&cols=10  &set=dishes|specials|drinks|birthday
import { DISHES, SPECIALS, DRINKS } from '/food.js';
import { makeDish, makeDrink } from '/render/food.js';
import { THREE, slab, bake, group, at } from '/render/kit.js';
export default function ({ scene, q }) {
  const n = (k, d) => q.has(k) ? +q.get(k) : d, set = q.get('set') || 'dishes', cols = n('cols', 10), W = n('w', 1400);
  const dish = d => ({ id: d.id, name: d.name, meal: 'dinner', look: { vessel: d.vessel, shape: d.shape, colors: d.colors }, drink: null });
  let list = set === 'drinks' ? DRINKS.map(name => ({ name, meal: 'dinner', id: name, drink: name, sip: 1 })) : (set === 'specials' ? SPECIALS : DISHES).map(dish);
  if (set === 'birthday') list = [...SPECIALS, ...DISHES].filter(d => d.cuisine === 'cake' && (d.vessel === 'cake' || SPECIALS.includes(d))).map((d, i) => ({ ...dish(d), look: { vessel: 'cake', shape: d.shape, colors: d.colors, candles: 1 + i % 12 } }));
  if (q.has('ids')) list = list.filter(d => q.get('ids').split(',').includes(d.id));
  list = list.slice(n('from', 0), n('from', 0) + n('n', 60));
  const rows = Math.ceil(list.length / cols), s = 0.46, H = Math.round(W * rows / cols * 0.86); q.set('h', H);
  scene.background = new THREE.Color(0xcdb89a); scene.fog = null; scene.add(slab(20, 20, 0xb89a78, 0, 0, 0)); let tris = 0, most = 0, who = '';
  list.forEach((m, i) => { const g = m.sip ? makeDrink(m) : makeDish(m), x = (i % cols - (cols - 1) / 2) * s, z = ((i / cols | 0) - (rows - 1) / 2) * s; let t = 0; g.traverse(o => { if (o.isMesh) { const e = o.geometry; t += (e.index ? e.index.count : e.attributes.position.count) / 3; } }); tris += t; if (t > most) { most = t; who = m.name; }
    scene.add(at(group(bake(g)), x, 0, z)); });
  const cam = new THREE.OrthographicCamera(-cols * s / 2, cols * s / 2, rows * s * 0.43, -rows * s * 0.43, 0.1, 50); cam.position.set(0, 10, 8); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  list.forEach((m, i) => { const l = document.createElement('div'); l.className = 'l'; l.style.cssText = `left:${(i % cols) * W / cols}px;top:${((i / cols | 0) + 0.02) * H / rows}px;font-size:10px;max-width:${W / cols - 12}px`; l.textContent = m.name; document.body.append(l); });
  const z = rows * s / 2; cam.top = z * Math.SQRT1_2 * 1.1; cam.bottom = -cam.top; console.log(`avg ${(tris / list.length) | 0} tris, most ${most | 0} (${who})`); return { camera: cam };
}
