// Contact sheet of every vehicle: /dev/preview.html?page=/dev/vehicles-preview.js&wear=0.8&hour=21&w=1400&h=1000
import { makeVehicle, VEHICLES } from '/render/vehicles.js';
import { box, bake, at, group, PAL } from '/render/kit.js';
const COLORS = [0xd9695a, 0x4d6d92, 0x6f8b57, 0xa7a196, 0xc98a3c, 0xf2e3c6, 0xe07a5f, 0x4f8f8f, 0x9cc9dd, 0xd9a441, 0x7a3440, 0xf7f3ea, 0xb9d8c2, 0x33302f, 0x9db38a, 0x4d6d92];
export default ({ THREE, scene, q }) => {
  const wear = +(q.get('wear') || 0), night = +(q.get('hour') || 14) >= 19, only = q.get('type'), list = only ? only.split(',') : VEHICLES, cols = +(q.get('cols') || 4), ry = +(q.get('ry') || -0.6);
  const rows = Math.ceil(list.length / cols), dx = 6.4, dz = 5.2; scene.fog = null;
  scene.add(box(80, 0.2, 80, PAL.stone, 0, -0.2, 0));
  list.forEach((type, i) => { const v = bake(group(makeVehicle({ type, color: COLORS[VEHICLES.indexOf(type) % 16], wear }, { night, ladder: q.has('ladder'), ...(q.has('rack') && { rack: true }), ...(q.has('bike') && { bike: true }) }))); let n = 0; v.traverse(o => { if (o.isMesh) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; }); console.log(type, n, 'tris'); scene.add(at(v, ((i % cols) - (cols - 1) / 2) * dx, 0, ((i / cols | 0) - (rows - 1) / 2) * dz, ry)); });
  const c = new THREE.PerspectiveCamera(20, 1.4, 0.1, 300), D = Math.max(cols * dx, rows * dz * 1.1) * +(q.get('far') || 2.1); c.position.set(0, D * 0.55, D * 0.84); c.lookAt(0, 0.4, 0); return { camera: c };
};
