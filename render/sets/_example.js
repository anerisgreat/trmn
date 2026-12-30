// _example.js — reference set: copy this shape. See docs/CONTRACT.md.
import { PAL, box, group, at } from '../kit.js';
import * as P from '../props.js';
export const SETS = {
  'example/lounge'(ctx) {
    const { rng, wall, floor, night, skyColor } = ctx;
    const g = group(
      P.room({ w: 11, d: 6, wall, floor, planks: true }),
      at(P.windowPane({ sky: skyColor, night, curtains: PAL.rose }), -2.2, 1.2, -3),
      at(P.rug({ w: 3.6, d: 2.2 }), 0, 0, 0.2), at(P.sofa(), 0, 0, -1.6),
      at(P.lamp({ on: true }), -1.8, 0, -1.7), at(P.shelf({ rng }), 2.6, 0, -2.8), at(P.plant(), 4.2, 0, -2.3),
      at(P.tv(), 4.7, 0.9, 0, -Math.PI / 2), at(P.painting(), 0.3, 1.5, -3), at(P.table({ w: 1.2, d: 0.6, h: 0.42 }), 0, 0, 0.3), at(P.mug(), 0.3, 0.42, 0.3),
    );
    return { group: g, indoor: true,
      marks: { main: { x: -0.4, z: -1.35, ry: 0.1, pose: 'sit' }, others: [{ x: 0.6, z: -1.35, ry: -0.2, pose: 'sit' }, { x: 2.2, z: 0.2, ry: -1 }] },
      lights: [{ x: -1.8, y: 1.6, z: -1.6, color: PAL.glow, intensity: 8 }] };
  },
};
