// faces.js — procedural faces: features only, on a transparent canvas, shared through a refcounted cache.
// acquireFace(params, expression, blink, mouth) → { key, tex }; releaseFace(key) when done.
import * as THREE from 'three';

export const EXPRESSIONS = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'sleepy', 'sick', 'love'];
const SIZE = 256, KEEP = 72;
const cache = new Map(); // key → { tex, refs }; insertion order doubles as LRU order

const css = (hex, a = 1) => `rgba(${hex >> 16 & 255},${hex >> 8 & 255},${hex & 255},${a})`;
const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();

export function acquireFace(p, expr = 'neutral', blink = false, mouth = 0) {
  const key = [p.skin, p.eye, p.brow, p.browW, p.gap, p.eyeSize, p.lash | 0, p.freckles | 0, p.stubble ?? '', p.lips ?? '', p.age, p.clown | 0, p.paint | 0, p.tears | 0, p.vit | 0, p.braces | 0, p.mole | 0, p.scar | 0, p.spots | 0, expr, blink | 0, mouth].join('|');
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
  const ey = baby ? 70 : 60, my = baby ? 99 : 97, gap = (baby ? 26 : 24) + p.gap * 3;
  const ew = 9.2 * p.eyeSize, eh = 13 * p.eyeSize;
  const ell = (x, y, rx, ry, fill, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fillStyle = fill; g.fill(); };
  const curve = (x0, y0, qx, qy, x1, y1, w, col) => { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(qx, qy, x1, y1); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };

  if (p.clown) { ell(cx - gap, ey - 2, 15, 21, css(0xfdf9f0)); ell(cx + gap, ey - 2, 15, 21, css(0xfdf9f0)); ell(cx, my, 27, 14, css(0xfdf9f0)); }
  if (p.stubble != null) {
    g.beginPath(); g.moveTo(22, 80); g.quadraticCurveTo(64, 92, 106, 80); g.lineTo(100, 122); g.lineTo(28, 122); g.fillStyle = css(p.stubble, 0.2); g.fill();
  }
  if (p.vit) { const v = css(new THREE.Color(p.skin).lerp(new THREE.Color(0xfdeadb), 0.72).getHex()); g.beginPath(); g.moveTo(24, 40); g.quadraticCurveTo(36, 34, 50, 44); g.quadraticCurveTo(58, 58, 49, 72); g.quadraticCurveTo(38, 84, 27, 72); g.quadraticCurveTo(20, 56, 24, 40); g.fillStyle = v; g.fill(); ell(76, 100, 21, 14, v, 0.2); ell(96, 30, 9, 6, v, 0.4); }
  if (p.spots) for (const [x, y, r] of [[30, 34, 2.4], [96, 38, 2], [90, 82, 2.6], [34, 88, 1.8], [80, 24, 1.7]]) ell(x, y, r, r * 0.8, css(0x8a5a3a, 0.3));
  if (p.mole) ell(p.mole === 1 ? 84 : 42, 90, 1.9, 1.9, css(0x4a2a20, 0.85));
  if (p.scar) { curve(28, 38, 33, 45, 35, 54, 2, css(shade(p.skin, 0.72))); curve(29, 47, 32, 45, 35, 44, 1.5, css(shade(p.skin, 0.72))); }
  // cheeks
  const sick = expr === 'sick', warm = expr === 'love' || expr === 'happy' || expr === 'smile';
  const blush = sick ? css(0x8fae5a, 0.5) : css(0xe8604c, (warm ? 0.42 : 0.22) + (baby ? 0.12 : 0));
  ell(cx - gap - 12, ey + 20, 10, 6.5, blush); ell(cx + gap + 12, ey + 20, 10, 6.5, blush);
  if (p.freckles) for (const s of [-1, 1]) for (const [x, y] of [[-5, 16], [1, 19], [6, 15]]) ell(cx + s * (gap + 6 + x), ey + y, 1.3, 1.3, css(0x9a5a3a, 0.65));

  // age lines
  if (p.age >= 45) {
    const a = Math.min(0.75, (p.age - 40) / 55), L = css(line, a);
    for (const s of [-1, 1]) {
      curve(cx + s * 21, my - 17, cx + s * 27, my - 9, cx + s * 25, my + 1, 1.8, L);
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
    ell(x, ey, (ew + 1.7) * big, (eh + 1.5) * big, css(0xfffaf0));
    ell(x, ey + 0.6, ew * big, eh * big * 0.96, css(ink));
    ell(x, ey + 5, ew * 0.7, eh * 0.45, css(shade(p.eye, 0.85)));
    ell(x, ey + 1.5, ew * 0.55, eh * 0.5, css(ink));
    ell(x - 2.8, ey - 4.4, 2.7, 3.1, css(0xffffff)); ell(x + 3, ey + 5, 1.2, 1.4, css(0xffffff, 0.8));
    g.restore();
    if (expr === 'sleepy' || sick) curve(x - ew - 3, ey - 1, x, ey - 2.5, x + ew + 3, ey - 1, 3.2, css(line));
    if (p.lash) { curve(x + s * (ew + 1), ey - 6, x + s * (ew + 4), ey - 8, x + s * (ew + 6), ey - 12, 2.5, css(ink)); curve(x - ew, ey - eh + 3, x, ey - eh - 4, x + ew + 1, ey - eh + 4, 2.6, css(ink)); }
  }

  // brows: [inner dy, outer dy]
  const [bi, bo] = { angry: [8, -5], sad: [-6, 4], surprised: [-7, -6], sick: [-3, 3], happy: [-3, -1], love: [-4, 0], sleepy: [1, 3], smile: [-2, -1], focus: [4, 0] }[expr] || [0, 0];
  const by = ey - eh - (baby ? 8 : 8.5);
  for (const s of [-1, 1]) curve(cx + s * (gap - 8), by + bi, cx + s * (gap + 1), by - 4 + (bi + bo) / 2, cx + s * (gap + 10), by + 1 + bo, p.browW * (baby ? 0.55 : 1), css(p.brow, baby ? 0.6 : 1));

  // mouth
  const lip = css(p.lips ?? shade(p.skin, 0.42)), dark = css(0x6d2529), tongue = css(0xd9685f), teeth = css(0xfffaf0);
  const open = (w, h, grin) => {
    g.beginPath();
    if (grin) { g.moveTo(cx - w, my - 4); g.quadraticCurveTo(cx, my - 1, cx + w, my - 4); g.quadraticCurveTo(cx + w * 0.8, my + h * 1.5, cx, my + h * 1.5); g.quadraticCurveTo(cx - w * 0.8, my + h * 1.5, cx - w, my - 4); }
    else g.ellipse(cx, my + 1, w, h, 0, 0, 7);
    g.fillStyle = dark; g.fill(); g.save(); g.clip();
    ell(cx, my + h * (grin ? 1.45 : 1) + 1, w * 0.75, h * 0.6, tongue);
    if (grin && !baby) { g.fillStyle = teeth; g.fillRect(cx - w, my - 7, w * 2, 6.5); if (p.braces) { g.fillStyle = css(0x8d979f); g.fillRect(cx - w, my - 3.4, w * 2, 1.2); for (let i = -2; i <= 2; i++) g.fillRect(cx + i * 5.4 - 1.3, my - 4.6, 2.6, 3.4); } }
    g.restore(); if (p.lips) { g.lineWidth = 2.2; g.strokeStyle = lip; g.stroke(); }
  };
  if (mouth === 2) open(9, 8.5); else if (mouth === 1) open(11, 4.5);
  else switch (expr) {
    case 'happy': open(baby ? 11 : 15, 9, true); break;
    case 'smile': curve(cx - 13, my - 4, cx, my + 10, cx + 13, my - 4, 3.8, lip); break;
    case 'focus': curve(cx - 7, my + 1, cx, my - 1, cx + 7, my + 2, 3.6, lip); break;
    case 'love': curve(cx - 13, my - 3, cx, my + 11, cx + 13, my - 3, 3.8, lip); break;
    case 'sad': curve(cx - 11, my + 5, cx, my - 7, cx + 11, my + 5, 3.8, lip); break;
    case 'angry': curve(cx - 12, my + 3, cx, my - 5, cx + 12, my + 3, 4.2, lip); break;
    case 'surprised': open(6.5, 8.5); break;
    case 'sleepy': open(5, 3.4); break;
    case 'asleep': curve(cx - 6, my, cx, my + 4, cx + 6, my, 3.2, lip); break;
    case 'sick': g.beginPath(); g.moveTo(cx - 13, my + 2); for (let i = 1; i <= 4; i++) g.quadraticCurveTo(cx - 13 + i * 6.5 - 3.2, my + (i % 2 ? -5 : 8), cx - 13 + i * 6.5, my + 2); g.lineWidth = 3.4; g.strokeStyle = lip; g.stroke(); break;
    default: curve(cx - 10, my - 1, cx, my + 6, cx + 10, my - 1, 3.6, lip);
  }
  if (p.tears) for (const s of [-1, 1]) { const x = cx + s * (gap + 5); ell(x, ey + 22, 4.2, 6.5, css(0x8fd0ee, 0.95)); ell(x - 1.2, ey + 20, 1.3, 2, css(0xffffff, 0.9)); }
}
function heart(g, x, y, r, col) {
  g.beginPath(); g.moveTo(x, y + r); g.bezierCurveTo(x - r * 1.7, y - r * 0.1, x - r * 0.9, y - r * 1.3, x, y - r * 0.4); g.bezierCurveTo(x + r * 0.9, y - r * 1.3, x + r * 1.7, y - r * 0.1, x, y + r); g.fillStyle = col; g.fill();
}
