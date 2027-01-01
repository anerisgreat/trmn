// faces.js — procedural faces: features only, on a transparent canvas, shared through a refcounted cache.
// acquireFace(params, expression, blink, mouth) → { key, tex }; releaseFace(key) when done.
import * as THREE from 'three';

export const EXPRESSIONS = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'sleepy', 'sick', 'love'];
const SIZE = 256, KEEP = 72;
const cache = new Map(); // key → { tex, refs }; insertion order doubles as LRU order

const css = (hex, a = 1) => `rgba(${hex >> 16 & 255},${hex >> 8 & 255},${hex & 255},${a})`;
const lerp = (a, b, k) => a + (b - a) * k;
const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();

export function acquireFace(p, expr = 'neutral', blink = false, mouth = 0) {
  const key = [p.id, p.tears | 0, expr, blink | 0, mouth].join('|');      // p.id: everything about this face, as text
  let e = cache.get(key);
  if (e) cache.delete(key);
  else {
    const c = document.createElement('canvas'); c.width = c.height = SIZE;
    const g = c.getContext('2d'); g.scale(SIZE / 128, SIZE / 128); g.lineCap = g.lineJoin = 'round';
    drawFace(g, p, expr, blink, mouth);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    tex.userData.shared = true;
    e = { tex, refs: 0 };
  }
  e.refs++; cache.set(key, e);
  if (cache.size > KEEP) for (const [k, v] of cache) { if (cache.size <= KEEP) break; if (!v.refs) { v.tex.dispose(); cache.delete(k); } }
  return { key, tex: e.tex };
}
export function releaseFace(key) { const e = cache.get(key); if (e && e.refs > 0) e.refs--; }
export function disposeFaces() { for (const [k, v] of cache) if (!v.refs) { v.tex.dispose(); cache.delete(k); } }
export const faceCacheSize = () => cache.size;

function drawFace(g, p, expr, blink, mouth) {
  const baby = p.age < 3, ink = 0x2a1d1c;
  const line = shade(p.skin, 0.5), cx = 64;
  const { E, B, M } = p, ey = baby ? 70 : 60, my = (baby ? 99 : 97) + M.y, gap = E.gap, mw = M.w;
  const ew = 9.2 * E.s / Math.sqrt(E.round), eh = 13 * E.s * E.round, tilt = s => -s * E.tilt, bx = Math.min(gap + 12, p.room - 9), lidY = eh * (1 - E.lid * 1.25);
  const ell = (x, y, rx, ry, fill, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fillStyle = fill; g.fill(); };
  const curve = (x0, y0, qx, qy, x1, y1, w, col) => { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(qx, qy, x1, y1); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };

  if (p.clown) { ell(cx - gap, ey - 2, 15, 21, css(0xfdf9f0)); ell(cx + gap, ey - 2, 15, 21, css(0xfdf9f0)); ell(cx, my, 27, 14, css(0xfdf9f0)); }
  if (p.stubble != null) {
    g.beginPath(); g.moveTo(22, 80); g.quadraticCurveTo(64, 92, 106, 80); g.lineTo(100, 122); g.lineTo(28, 122); g.fillStyle = css(p.stubble, 0.2); g.fill();
  }
  if (p.vit) { const v = css(new THREE.Color(p.skin).lerp(new THREE.Color(0xfdeadb), 0.72).getHex()); g.beginPath(); g.moveTo(24, 40); g.quadraticCurveTo(36, 34, 50, 44); g.quadraticCurveTo(58, 58, 49, 72); g.quadraticCurveTo(38, 84, 27, 72); g.quadraticCurveTo(20, 56, 24, 40); g.fillStyle = v; g.fill(); ell(76, 100, 21, 14, v, 0.2); ell(96, 30, 9, 6, v, 0.4); }
  if (p.spots) for (const [x, y, r] of [[30, 34, 2.4], [96, 38, 2], [90, 82, 2.6], [34, 88, 1.8], [80, 24, 1.7]]) ell(x, y, r, r * 0.8, css(0x8a5a3a, 0.3));
  if (p.mole) { const [x, y] = [[84, 90], [42, 90], [cx + gap + 3, ey + 19], [cx - gap - 9, ey + 14], [76, 112], [cx - 14, 30]][p.mole - 1]; ell(x, y, 1.9, 1.9, css(0x4a2a20, 0.85)); }
  if (p.scar) { curve(28, 38, 33, 45, 35, 54, 2, css(shade(p.skin, 0.72))); curve(29, 47, 32, 45, 35, 44, 1.5, css(shade(p.skin, 0.72))); }
  // cheeks
  const sick = expr === 'sick', warm = expr === 'love' || expr === 'happy' || expr === 'smile';
  const blush = sick ? css(0x8fae5a, 0.5) : css(0xe8604c, p.blush + (warm ? 0.2 : 0) + (baby ? 0.12 : 0));
  ell(cx - bx, ey + 20, 9, 6.5, blush); ell(cx + bx, ey + 20, 9, 6.5, blush);
  if (p.freckles) for (const s of [-1, 1]) for (const [x, y] of [[-5, 16], [1, 19], [6, 15], ...(p.freckles > 1 ? [[-10, 19], [-2, 23], [9, 21]] : []), ...(p.freckles > 2 ? [[-15, 15], [4, 26], [-12, 26], [-22, -28], [-8, -30]] : [])]) ell(cx + s * (bx - 6 + x), ey + y, 1.3, 1.3, css(0x9a5a3a, 0.65));
  if (p.cleft) curve(cx, 115, cx + 0.8, 118, cx, 122, 2.2, css(line, 0.5));
  if (E.bags > 0.08) for (const s of [-1, 1]) curve(cx + s * (gap - 7), ey + eh + 3, cx + s * gap, ey + eh + 6.5, cx + s * (gap + 7), ey + eh + 2.5, 2, css(line, E.bags * 0.7));
  if (M.dimple && warm) for (const s of [-1, 1]) curve(cx + s * (16 * mw + 4), my - 6, cx + s * (16 * mw + 6.5), my - 2, cx + s * (16 * mw + 4), my + 2, 1.9, css(line, 0.55));

  // age lines
  if (p.age >= 45) {
    const a = Math.min(0.75, (p.age - 40) / 55), L = css(line, a);
    for (const s of [-1, 1]) {
      curve(cx + s * 21, my - 17, cx + s * (15 * mw + 12), my - 9, cx + s * (15 * mw + 10), my + 1, 1.8, L);
      if (p.age >= 55) { curve(cx + s * (gap + 14), ey - 1, cx + s * (gap + 18), ey - 3, cx + s * (gap + 21), ey - 6, 1.6, L); curve(cx + s * (gap + 14), ey + 4, cx + s * (gap + 18), ey + 4, cx + s * (gap + 21), ey + 6, 1.6, L); }
      if (p.age >= 65) curve(cx + s * (gap - 7), ey + 15, cx + s * gap, ey + 19, cx + s * (gap + 8), ey + 14, 1.6, L);
    }
    if (p.age >= 60) curve(42, 21, 64, 17, 86, 21, 1.7, L);
    if (p.age >= 72) curve(46, 28, 64, 25, 82, 28, 1.7, L);
  }

  // eyes
  const asleep = blink || expr === 'asleep';
  for (const s of [-1, 1]) {
    const x = cx + s * gap;
    if (asleep) { curve(x - 9, ey + 1, x, ey + 8, x + 9, ey + 1, 3.6, css(ink)); if (p.lash) curve(x + s * 9, ey + 1, x + s * 12, ey + 2, x + s * 13, ey + 5, 2.4, css(ink)); continue; }
    if (expr === 'happy') { curve(x - 9.5, ey + 5, x, ey - 11, x + 9.5, ey + 5, 4.8, css(ink)); if (p.lash) curve(x + s * 9, ey + 4, x + s * 12, ey + 2, x + s * 14, ey - 1, 2.4, css(ink)); continue; }
    if (expr === 'love') { heart(g, x, ey, 11.5, css(0xd8344a)); ell(x - 4, ey - 4, 2, 2.4, css(0xffffff, 0.85)); continue; }
    const big = expr === 'surprised' ? 1.16 : 1;
    g.save();
    if (expr === 'sleepy' || sick) { g.beginPath(); g.rect(x - 20, ey - 1, 40, 30); g.clip(); }
    if (expr === 'focus') { g.beginPath(); g.rect(x - 20, ey - eh * 0.55, 40, 40); g.clip(); }
    if (expr === 'angry') { g.beginPath(); g.moveTo(x + s * 20, ey - 16); g.lineTo(x - s * 20, ey + 1); g.lineTo(x - s * 20, ey + 30); g.lineTo(x + s * 20, ey + 30); g.clip(); }
    if (expr === 'sad') { g.beginPath(); g.moveTo(x - s * 20, ey - 19); g.lineTo(x + s * 20, ey - 1); g.lineTo(x + s * 20, ey + 30); g.lineTo(x - s * 20, ey + 30); g.clip(); }
    if (E.lid > 0.05 && expr !== 'surprised') { g.beginPath(); g.moveTo(x - 24, ey - lidY - s * E.tilt * 24 * -1); g.lineTo(x + 24, ey - lidY - s * E.tilt * 24); g.lineTo(x + 24, ey + 34); g.lineTo(x - 24, ey + 34); g.clip(); }
    const t = tilt(s), iw = ew * big, ih = eh * big, ic = s < 0 && p.eye2 || p.eye, k = E.iris;
    ell(x, ey, iw + 1.7 + E.white, ih + 1.5, css(0xfffaf0), t);      // the white, the dark ring, the colour, the pupil, two lights
    ell(x, ey + 0.6, iw, ih * 0.96, css(ink), t);
    ell(x, ey + ih * (0.46 - k * 0.2), iw * lerp(0.62, 0.84, k), ih * lerp(0.4, 0.74, k), css(shade(ic, lerp(0.85, 1.12, k))), t);
    ell(x, ey + ih * 0.11, iw * 0.5, ih * 0.44, css(ink), t);
    ell(x - iw * 0.3, ey - ih * 0.33, 2.7 * E.s, 3.1 * E.s, css(0xffffff)); ell(x + iw * 0.33, ey + ih * 0.38, 1.2, 1.4, css(0xffffff, 0.8));
    g.restore();
    if (E.lid > 0.05 && expr !== 'surprised' && expr !== 'sleepy' && !sick) curve(x - ew - 2.5, ey - lidY + s * E.tilt * ew + 1, x, ey - lidY - 1.6, x + ew + 2.5, ey - lidY - s * E.tilt * ew + 1, 2.2, css(line, 0.9));
    if (expr === 'sleepy' || sick) curve(x - ew - 3, ey - 1, x, ey - 2.5, x + ew + 3, ey - 1, 3.2, css(line));
    if (p.lash) { const l = E.lash, ox = x + s * (ew + 0.5), oy = ey - eh * 0.4 - E.tilt * ew, top = Math.min(eh, E.lid > 0.05 ? lidY : eh); curve(ox, oy, ox + s * 3 * l, oy - 2 * l, ox + s * 5 * l, oy - 6 * l, 2.5, css(ink)); if (l > 0.95) curve(ox - s * 2.5, oy - 4, ox - s * 0.5, oy - 7 * l, ox + s * 1.2, oy - 9.5 * l, 2, css(ink)); if (l > 0.5) curve(x - ew, ey - top + 3 + s * E.tilt * ew, x, ey - top - 4, x + ew + 1, ey - top + 4 - s * E.tilt * ew, 2.6, css(ink)); }
  }

  // brows: [inner dy, outer dy]
  const [bi, bo] = { angry: [8, -5], sad: [-6, 4], surprised: [-7, -6], sick: [-3, 3], happy: [-3, -1], love: [-4, 0], sleepy: [1, 3], smile: [-2, -1], focus: [4, 0] }[expr] || [0, 0];
  const by = Math.max(17, ey - Math.min(eh, 14) - (baby ? 6 : 6.5) - B.high - B.w * 0.3), bt = B.tilt * (expr === 'angry' ? 0.3 : 1), bc = css(p.brow, baby ? 0.6 : 1), bw = B.w * (baby ? 0.5 : 1);
  for (const s of [-1, 1]) {
    const x0 = cx + s * (gap - B.len * 0.82), x1 = cx + s * (gap + 0.16 * B.len), x2 = cx + s * (gap + B.len), y0 = by + bi + bt, y1 = by - B.arch + (bi + bo) / 2, y2 = by + 1 + bo - bt;
    g.beginPath(); g.moveTo(x0, y0 - bw / 2); g.quadraticCurveTo(x1, y1 - bw / 2, x2, y2 - bw * 0.14); g.quadraticCurveTo(x1, y1 + bw * 0.62, x0, y0 + bw / 2); g.closePath(); g.fillStyle = g.strokeStyle = bc; g.lineWidth = 1.2; g.fill(); g.stroke();      // thick inside, thin outside
  }
  if (B.one) curve(cx - gap + B.len * 0.8, by + bi + bt, cx, by + bi + bt + 2, cx + gap - B.len * 0.8, by + bi + bt, bw * 0.55, css(p.brow, 0.6));

  // mouth
  const lip = css(p.lips ?? shade(p.skin, 0.42)), dark = css(0x6d2529), tongue = css(0xd9685f), teeth = css(0xfffaf0);
  // A closed mouth: lips if there are any to speak of, and the line between them.
  const closed = (w, y0, q, lw) => {
    w *= mw; const k = M.skew, up = M.up, lo = M.low, l = [cx - w, my + y0 + k], r = [cx + w, my + y0 - k], tint = css(p.lips ?? new THREE.Color(p.skin).lerp(new THREE.Color(0xa8473f), 0.34).getHex());
    if (up + lo > 2.6 && !p.clown) { const b = M.bow * 2.4, m = my + (y0 + q) / 2, i = w * 0.3; g.beginPath(); g.moveTo(...l); g.quadraticCurveTo(cx - i * 1.6, m - up * 1.5 - b * 0.4, cx - i * 0.7, m - up * 1.4 - b * 0.5); g.quadraticCurveTo(cx - i * 0.2, m - up - b * 0.1, cx, m - up + b * 0.5); g.quadraticCurveTo(cx + i * 0.2, m - up - b * 0.1, cx + i * 0.7, m - up * 1.4 - b * 0.5); g.quadraticCurveTo(cx + i * 1.6, m - up * 1.5 - b * 0.4, ...r); g.quadraticCurveTo(cx, my + q + lo * 2.3, ...l); g.fillStyle = tint; g.fill(); }
    curve(...l, cx, my + q, ...r, lw - (up + lo > 2.6 ? 1.1 : 0), up + lo > 2.6 ? css(shade(p.lips ?? p.skin, 0.4)) : lip);
    if (M.skew && Math.abs(M.skew) > 1) { const s = M.skew > 0 ? 1 : -1; curve(cx + s * (w + 2.5), my + y0 - Math.abs(k) - 3, cx + s * (w + 4), my + y0 - Math.abs(k), cx + s * (w + 2), my + y0 - Math.abs(k) + 2.5, 1.6, css(line, 0.5)); }
  };
  const open = (w, h, grin) => {
    w *= lerp(1, mw, 0.8);
    g.beginPath();
    if (grin) { g.moveTo(cx - w, my - 4); g.quadraticCurveTo(cx, my - 1, cx + w, my - 4); g.quadraticCurveTo(cx + w * 0.8, my + h * 1.5, cx, my + h * 1.5); g.quadraticCurveTo(cx - w * 0.8, my + h * 1.5, cx - w, my - 4); }
    else g.ellipse(cx, my + 1, w, h, 0, 0, 7);
    g.fillStyle = dark; g.fill(); g.save(); g.clip();
    ell(cx, my + h * (grin ? 1.45 : 1) + 1, w * 0.75, h * 0.6, tongue);
    if (grin && !baby) { g.fillStyle = teeth; g.fillRect(cx - w, my - 7, w * 2, 6.5); if (M.gap) { g.fillStyle = dark; g.fillRect(cx - (p.age < 20 ? 0 : 1), my - 7, p.age < 20 ? 5 : 2, 6.5); } else if (M.big) { g.fillStyle = teeth; g.fillRect(cx - 5, my - 7, 10, 9); g.fillStyle = css(line, 0.35); g.fillRect(cx - 0.4, my - 5, 0.9, 7); } if (p.braces) { g.fillStyle = css(0x8d979f); g.fillRect(cx - w, my - 3.4, w * 2, 1.2); for (let i = -2; i <= 2; i++) g.fillRect(cx + i * 5.4 - 1.3, my - 4.6, 2.6, 3.4); } }
    g.restore(); if (p.lips) { g.lineWidth = 2.2; g.strokeStyle = lip; g.stroke(); }
  };
  if (mouth === 2) open(9, 8.5); else if (mouth === 1) open(11, 4.5);
  else switch (expr) {
    case 'happy': open(baby ? 11 : 15, 9, true); break;
    case 'smile': closed(13, -4, 10, 3.8); break;
    case 'focus': closed(7, 1, -1, 3.6); break;
    case 'love': closed(13, -3, 11, 3.8); break;
    case 'sad': closed(11, 5, -7, 3.8); break;
    case 'angry': closed(12, 3, -5, 4.2); break;
    case 'surprised': open(6.5, 8.5); break;
    case 'sleepy': open(5, 3.4); break;
    case 'asleep': closed(6, 0, 4, 3.2); break;
    case 'sick': g.beginPath(); g.moveTo(cx - 13, my + 2); for (let i = 1; i <= 4; i++) g.quadraticCurveTo(cx - 13 + i * 6.5 - 3.2, my + (i % 2 ? -5 : 8), cx - 13 + i * 6.5, my + 2); g.lineWidth = 3.4; g.strokeStyle = lip; g.stroke(); break;
    default: closed(10, -1, 6, 3.6);
  }
  if (p.tears) for (const s of [-1, 1]) { const x = cx + s * (gap + 5); ell(x, ey + 22, 4.2, 6.5, css(0x8fd0ee, 0.95)); ell(x - 1.2, ey + 20, 1.3, 2, css(0xffffff, 0.9)); }
}
function heart(g, x, y, r, col) {
  g.beginPath(); g.moveTo(x, y + r); g.bezierCurveTo(x - r * 1.7, y - r * 0.1, x - r * 0.9, y - r * 1.3, x, y - r * 0.4); g.bezierCurveTo(x + r * 0.9, y - r * 1.3, x + r * 1.7, y - r * 0.1, x, y + r); g.fillStyle = col; g.fill();
}
