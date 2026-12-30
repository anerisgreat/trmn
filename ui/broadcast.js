// broadcast.js — what makes it television: the hosts and their recap, the strip of news at the bottom, a picture to send.
import { makeRng, ageAt, num, esc, sceneOfEvent, scheduleFor, slotToTime, forecast, dateOf } from './data.js';
import { channelAt, slotNow, archive } from './live.js';
import { biography, status, highlights } from './biography.js';
import { readTime } from './captions.js';

const HOSTS = [{ name: 'Dot', who: { age: 46, male: false, seed: 5201 } }, { name: 'Gus', who: { age: 63, male: true, seed: 5202 } }];
const SAY = {
  open: [['Good evening. A lot has happened to {name}.', 'I took notes. I lost them.'], ['Welcome back. You missed a few things.', '{name} did not notice you were gone.'], ['Here is {name}, as you left them.', 'Roughly.'], ['We never stopped filming.', 'We are not allowed to.']],
  whole: [['A whole life in two minutes.', 'I have seen it three times.'], ['Let us start at the very beginning.', 'It was a small beginning.']],
  2: ['I am not crying. It is the lamp.', 'I wore my good tie for this.', 'We played it twice in the control room.', 'I have been waiting years for that one.', 'You can hear a cameraman clapping.', 'The whole crew had cake.'],
  1: ['Good for {name}.', 'I like it when they smile.', 'Nobody told us. We had one camera on it.', 'That went better than rehearsed.', 'It is the small things.', 'My sister sent me a clip of that.', 'I would watch it again.'],
  0: ['And that was that.', 'It is not in the script.', 'You had to be there.', 'I have no questions.', 'Make of that what you like.'],
  '-1': ['Oh, {name}.', 'It happens to all of us.', 'We nearly looked away.', 'I did not enjoy that week.', 'It passed. It took a while.', 'They kept the lights low that day.'],
  '-2': ['We left the camera running. Nobody spoke.', 'I still think about it.', 'There is no good angle for that.', 'We stayed with {name} all night.', 'Give us a moment.'],
  plain: ['An ordinary day. My favourite kind.', 'Nothing happened. Beautifully.', 'Four cameras on that. Worth it.', 'This is the part people skip. Do not skip it.', 'I could watch this for hours. I have.'],
  close: [['And now, live.', 'Do not touch the dial.'], ['That is all we have. The rest is happening now.', 'Back to {name}.'], ['More when there is more.', 'There is always more.']],
  over: [['And that was the life of {name}.', 'Thank you for watching.']],
};
// in days on air, 36 or 37 of them are a year of the life (see episodes), and how many highlights each has
export const RANGES = [['days', 'Yesterday', 1, 4], ['week', 'Last week', 7, 5], ['year', 'Last year', 37, 8], ['ten', 'Last ten years', 365, 10], ['all', 'Whole life', Infinity, 10]];
const HELP = { scheduleFor, sceneOfEvent, dateOf };

export function makeBroadcast({ $, store, director, audio, captions, backstage, still, now, resume, hold }) {
  const pickOf = r => a => a[(r() * a.length) | 0]; let run = 0, life = null, crawlN = 0, extra = [], before = null;
  const wait = (s, me) => new Promise((ok, no) => setTimeout(() => me === run ? ok() : no(new Error('stopped')), s * 1000));
  const seenAll = () => { try { return JSON.parse(store.get('seen')) || {}; } catch { return {}; } }, keyOf = l => `${l.channel.name}|${l.channel.season}`;

  // ── The card at the bottom ───────────────────────────────────────────────
  const band = (tab, html, cls = '') => { const b = $('band'); b.className = cls; b.innerHTML = `<div class="tab">${esc(tab)}</div><div class="body">${html}</div>`; b.hidden = false; b.classList.remove('in'); void b.offsetWidth; b.classList.add('in'); };
  const unband = () => { $('band').hidden = true; $('band').innerHTML = ''; };
  let offerT = 0;
  function offer(auto = false) {
    const c = channelAt(life, now()), away = before == null ? 0 : Math.max(0, c.n - before - 1); clearTimeout(offerT);
    if (c.state === 'unborn' || auto && away < 1) return; const first = life.name.first;
    const list = [...(away ? [['since', 'Since last time']] : []), ...RANGES.filter(r => r[2] < c.n || r[0] === 'all').map(r => [r[0], r[1]])];
    band(away ? 'While you were away' : 'Recap', `<p>${away ? away === 1 ? `You missed a day of ${esc(first)}.` : `You missed ${num(away)} days of ${esc(first)}.` : `How much of ${esc(first)} did you miss?`}</p><div class="picks">${list.map(([k, t], i) => `<button data-range="${k}" class="${i ? '' : 'first'}">${t}</button>`).join('')}<button data-range="" class="no">${c.state === 'over' ? 'Close' : 'Stay live'}</button></div>`, 'offer');
    if (auto) offerT = setTimeout(() => { if (!$('band').matches(':hover, :focus-within')) unband(); }, 25000);
  }
  $('band').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; clearTimeout(offerT); if ('skip' in b.dataset) return stop(true); if ('range' in b.dataset) { const r = b.dataset.range; unband(); if (r) recap(r); } });

  const staged = async me => { for (let k = 0; k < 400; k++) { await wait(0.1, me); if (!director.work && !director.lost) return; } };
  async function speak(k, text, me, seconds = 0) {
    const h = HOSTS[k], buf = await Promise.race([audio.speech(text, h.who, 0.2), new Promise(ok => setTimeout(ok, 1800, null))]); if (me !== run) throw new Error('stopped');
    const s = director.stageNow, a = s?.loc === 'show/studio' ? [s.main, s.partner][k] : null, d = Math.max(audio.playSpeech(buf, 1), readTime(text), seconds);
    captions.show(h.name + ':', text, d); if (a) { a.saying = true; a.c.say(true); } await wait(d, me).finally(() => { if (a) { a.saying = false; a.c.say(false); } });
  }
  const studio = () => director.show({ life: backstage(), day: 12000, slot: 58, hour: 21, weather: 'clear', tone: 0, entry: { sceneId: 'studio_alone', location: 'show/studio', pose: 'sit', cast: ['extra:host1', 'extra:host2'], absent: true, slot: 58, duration: 4 } });
  /** The running order: who this is, then the highlights. A whole life has its chapters among them, and ends with how things stand. */
  function programme(range) {
    const c = channelAt(life, now()), over = c.state === 'over', aired = archive(life), k = over ? aired.length - 1 : aired.indexOf(c.day)      /* the last day is told by status() */, done = k > 0 ? aired.slice(0, k) : aired.slice(0, 1), last = done.at(-1), set = RANGES.find(r => r[0] === range);
    if (range === 'all') {
      const bio = biography(life, last, HELP), told = bio.flatMap(x => x.ids || []), top = last ? highlights(life, done, 10, HELP, told) : [];
      return { over, last, list: [...bio, ...top].sort((a, b) => (a.key ?? a.day) - (b.key ?? b.day)).concat(last > 400 || over ? [status(life, over ? life.deathDay - 1 : last, over)] : []) };
    }
    const span = set?.[2] ?? Math.max(1, c.n - (before ?? c.n - 1) - 1), many = set?.[3] ?? (span <= 2 ? 4 : span <= 10 ? 5 : span <= 60 ? 8 : 10);
    return { over, last, list: [status(life, over ? life.deathDay - 1 : last, over), ...(last ? highlights(life, done.slice(-span), many, HELP) : [])] };
  }
  async function recap(range) {
    const me = ++run, { over, last, list } = programme(range), all = range === 'all', r = makeRng(life.masterSeed, 1660000 + last % 30000), pick = pickOf(r), fill = t => t.replaceAll('{name}', life.name.first), bag = {};
    const line = k => { const b = bag[k]?.length ? bag[k] : bag[k] = [...SAY[k]]; return b.splice((r() * b.length) | 0, 1)[0]; };      // no line twice until all were used
    hold(); unband(); captions.clear(); director.lose(); const name = life.name.first, title = all ? `The ${name} story` : range === 'since' ? 'While you were away' : RANGES.find(x => x[0] === range)[1];
    try {
      studio(); await staged(me); director.speaking = true; director.camLen = 1e9;
      band(title, `<p>${esc(life.fullName)}</p><small>with Dot and Gus</small><button data-skip>Skip</button>`, 'chyron');
      const o = pick(all ? SAY.whole : SAY.open); await speak(0, fill(o[0]), me); await speak(1, fill(o[1]), me);
      for (const [i, x] of list.entries()) {
        director.show({ life, day: x.day, slot: x.entry.slot, entry: x.entry, tone: x.tone }); await staged(me); director.speaking = false;
        const d = dateOf(life, x.day), single = !all && list.at(-1).day === list[1]?.day; band(x.tab || (single ? slotToTime(x.entry.slot) : x.day < 365 ? 'The first year' : `Age ${ageAt(x.day)}`), `<p>${esc(x.title || x.text)}</p><small>${esc(x.small ?? `${d.name} ${d.date}`)}</small><button data-skip>Skip</button>`, 'chyron');
        await wait(x.bio ? 0.8 : 1.6, me);
        if (x.lines) for (const [k, t] of x.lines) await speak(k, t, me, 2.4); else await speak(i % 2, fill(line(x.plain ? 'plain' : Math.max(-2, Math.min(2, x.tone)))), me, 3.4);
        await wait(0.7, me);
      }
      studio(); await staged(me); director.speaking = true; band(over ? 'Good night' : 'Back to live', `<p>${esc(life.fullName)}</p><small>with Dot and Gus</small><button data-skip>Skip</button>`, 'chyron');
      const z = pick(over ? SAY.over : SAY.close); await speak(0, fill(z[0]), me); await speak(1, fill(z[1]), me); stop(true);
    } catch (e) { if (e.message !== 'stopped') { console.warn('recap:', e); if (me === run) stop(true); } }
  }
  /** Ends the recap. `back`: return to the channel. */
  function stop(back) { run++; director.speaking = false; unband(); clearTimeout(offerT); captions.show(); if (back) resume(); }

  // ── The strip at the bottom ──────────────────────────────────────────────
  function news() {
    const ms = now(), c = channelAt(life, ms), first = life.name.first, out = [];
    if (c.state === 'unborn') out.push(['Soon', `${life.fullName} is not born yet. The cameras are in place`]);
    else {
      const slot = slotNow(ms), next = scheduleFor(life, c.day).find(e => e.slot > slot); if (next && !/^final_|accident|emergency/.test(next.sceneId)) out.push(['Next', `${slotToTime(next.slot)}  ${next.label}`]);
      const big = l => (l || []).some(e => Math.abs(e.tone) >= 2), on = d => life.events.filter(e => e.day === d), tm = channelAt(life, ms + 864e5);
      if (tm.state === 'live' && big(on(tm.day))) out.push(['Tomorrow', 'Something big. Clear your evening']);
      for (const e of on(c.day)) if (e.category !== 'death') out.push(['Today', e.headline || e.name]);
      const near = archive(life).findLast(d => d < c.day); if (near != null && ageAt(c.day) > ageAt(near)) out.push(['Birthday', `${first} is ${ageAt(c.day)} now`]);
      const w = forecast(life, c.day); if (w.headline) out.push(['Weather', `${Math.round(w.lo)}° to ${Math.round(w.hi)}°. ${w.headline}`]);
      out.push(['On air', `Day ${num(c.n)} of ${life.name.first}. It has not been cut`]);
    }
    for (const x of extra) if (x.name !== life.channel.name && x.text) out.push([`Ch ${x.ch}`, `${x.name}: ${x.text}`]);
    return out;
  }
  function crawl() { if (!life || $('crawl').hidden) return; const l = news(); if (!l.length) return; const [t, s] = l[crawlN++ % l.length]; $('crawl').innerHTML = `<b>${esc(t)}</b><span>${esc(s)}</span>`; }

  // ── A picture to send ────────────────────────────────────────────────────
  async function moment() {
    const W = 1280, H = 720, c = document.createElement('canvas'), g = c.getContext('2d'), css = getComputedStyle(document.documentElement), v = n => css.getPropertyValue(n).trim(); c.width = W; c.height = H;
    director.snap(g, W, H); const shade = g.createLinearGradient(0, H - 260, 0, H); shade.addColorStop(0, 'rgba(12,13,18,0)'); shade.addColorStop(1, 'rgba(12,13,18,.8)'); g.fillStyle = shade; g.fillRect(0, H - 260, W, 260);
    g.fillStyle = v('--signal'); g.fillRect(48, H - 134, 9, 92); g.fillStyle = v('--text'); g.font = `600 24px ${v('--sans')}`; g.fillText($('who').textContent, 76, H - 108); g.font = `500 48px ${v('--serif')}`; g.fillText($('scene-label').textContent, 76, H - 56, W - 260);
    g.font = `600 26px ${v('--mono')}`; g.textAlign = 'right'; g.fillText($('clock').textContent, W - 48, 62); g.textAlign = 'left'; g.fillStyle = '#b8432d'; g.font = `700 19px ${v('--sans')}`; const lw = g.measureText($('live').textContent).width; g.fillRect(48, 36, lw + 30, 34); g.fillStyle = '#fff'; g.fillText($('live').textContent, 63, 60); g.fillStyle = v('--text'); g.fillText($('ch').textContent, lw + 94, 60);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9)), file = new File([blob], `${life.name.first}.jpg`, { type: 'image/jpeg' }), text = `${life.name.first}, right now: ${$('scene-label').textContent}`, url = location.href;
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text: `${text}\n${url}` }); return ''; } catch (e) { if (e.name === 'AbortError') return ''; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); try { await navigator.clipboard.writeText(url); return 'Picture saved, link copied'; } catch { return 'Picture saved'; }
  }
  setInterval(crawl, 13000);
  return {
    offer, recap, programme, stop, moment, crawl,
    /** A channel is on. */
    channel(l) { life = l; before = seenAll()[keyOf(l)] ?? null; crawlN = 0; crawl(); },
    /** Remember how far this life has been watched. */
    mark() { if (!life?.channel) return; const c = channelAt(life, now()), all = seenAll(), k = keyOf(life); if (c.state === 'unborn' || all[k] === c.n) return; all[k] = c.n; store.set('seen', JSON.stringify(all)); },
    also(x) { extra = [...extra.filter(y => y.name !== x.name), x].slice(-5); }, unband,
  };
}
