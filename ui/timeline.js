// timeline.js — the whole life on one strip: chapters, milestones, mood, and a scrubber.
import { milestones, chapters, series, ageAt, num, esc } from './data.js';

export function makeTimeline(root, { onSeek, onEvent }) {
  root.innerHTML = `<div class="tl-chapters"></div><div class="tl-marks" role="group" aria-label="Milestones"></div>
    <div class="tl-track"><svg preserveAspectRatio="none" aria-hidden="true"></svg><div class="veil"></div></div>
    <input id="scrub" type="range" min="0" step="1" aria-label="Day of life"><div class="tl-head"></div><div class="tl-tip" hidden></div>`;
  const $ = s => root.querySelector(s), scrub = $('#scrub'), head = $('.tl-head'), tip = $('.tl-tip'), veil = $('.veil'), marks = $('.tl-marks'), chaps = $('.tl-chapters');
  let life = null, day = 0, dragging = false, timer = 0;
  const showTip = (x, html) => { const w = root.clientWidth; tip.innerHTML = html; tip.hidden = false; const h = tip.offsetWidth / 2; tip.style.left = Math.max(h, Math.min(w - h, x)) + 'px'; };

  function draw() {
    if (!life) return;
    const total = life.deathDay || 1, w = root.clientWidth, pos = d => d / total * 100;
    chaps.innerHTML = chapters(life).map(c => `<button data-day="${c.fromDay}" style="left:${pos(c.fromDay)}%;width:${pos(c.toDay - c.fromDay + 1)}%" title="${esc(c.title)}">${esc(c.title)}</button>`).join('');
    for (const b of chaps.children) if (b.offsetWidth < 34) { b.textContent = ''; b.setAttribute('aria-label', b.title); }
    // Heaviest first; the great turns of a life may overlap a little, anything else that would touch an icon stays off the strip.
    const taken = [], put = [];
    for (const m of [...milestones(life)].sort((a, b) => b.weight - a.weight || a.day - b.day)) {
      const x = m.day / total * w; if (taken.some(t => Math.abs(t - x) < (m.weight >= 3 ? 9 : 21))) continue; taken.push(x); put.push(m);
    }
    marks.innerHTML = ''; for (const m of put.sort((a, b) => a.day - b.day)) {
      const b = document.createElement('button'); b.textContent = m.icon; b.style.left = `clamp(11px, ${pos(m.day)}%, calc(100% - 11px))`; b.dataset.day = m.day;
      b.setAttribute('aria-label', `${m.name}, age ${ageAt(m.day)}`); b.onclick = () => onEvent(m);
      const t = () => showTip(m.day / total * w, `${esc(m.name)}, age ${ageAt(m.day)}`); b.onmouseenter = b.onfocus = t; b.onmouseleave = b.onblur = () => { tip.hidden = true; };
      marks.append(b);
    }
    const svg = $('svg'), ss = series(life).slice(0, 2), all = ss.flatMap(s => s.points), lo = Math.min(...all), span = Math.max(10, Math.max(...all) - lo), y = v => (90 - (v - lo) / span * 78).toFixed(1); svg.setAttribute('viewBox', '0 0 100 100');
    svg.innerHTML = ss.map((s, i) => { const L = s.points.map((v, j) => `${j ? Math.min(100, (j + 0.5) * 36525 / total).toFixed(2) : 0},${y(v)}`).join(' ');
      return i ? `<polyline points="${L}" fill="none" stroke="${s.color}" stroke-width="1.5" vector-effect="non-scaling-stroke" opacity=".8"/>`
        : `<polygon points="0,100 ${L} 100,${y(s.points.at(-1))} 100,100" fill="${s.color}" opacity=".2"/><polyline points="${L}" fill="none" stroke="${s.color}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`; }).join('');
    scrub.max = total; set(day, true);
  }
  function set(d, force) {
    if ((d === day && !force) || (dragging && !force)) return; day = d; if (!life) return;
    const p = d / (life.deathDay || 1) * 100; head.style.left = p + '%'; veil.style.left = p + '%';
    if (!dragging) scrub.value = d;
    scrub.setAttribute('aria-valuetext', `Day ${num(d)}, age ${ageAt(d)}`);
    for (const b of marks.children) b.classList.toggle('later', +b.dataset.day > d);
    const c = chapters(life); [...chaps.children].forEach((b, i) => { b.classList.toggle('now', c[i].fromDay <= d && d <= c[i].toDay); b.classList.toggle('later', c[i].fromDay > d); });
  }
  chaps.onclick = e => { const b = e.target.closest('button'); if (b) onSeek(+b.dataset.day); };
  scrub.addEventListener('input', () => {
    dragging = true; const d = +scrub.value; set(d, true); showTip(d / life.deathDay * root.clientWidth, `Day ${num(d)}, age ${ageAt(d)}`);
    clearTimeout(timer); timer = setTimeout(() => { dragging = false; tip.hidden = true; onSeek(d); }, 260);
  });
  scrub.addEventListener('mousemove', e => { if (!life || dragging) return; const r = root.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), d = Math.round(f * life.deathDay); showTip(f * r.width, `Day ${num(d)}, age ${ageAt(d)}`); });
  scrub.addEventListener('mouseleave', () => { if (!dragging) tip.hidden = true; });
  let rw = 0; new ResizeObserver(() => { if (root.clientWidth !== rw) { rw = root.clientWidth; draw(); } }).observe(root);
  return { load(l) { life = l; draw(); }, clear() { life = null; marks.innerHTML = chaps.innerHTML = $('svg').innerHTML = ''; }, set };
}
