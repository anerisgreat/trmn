// broadcast.js — what makes it television: the hosts and their recap, the strip of news at the bottom, a picture to send.
import { makeRng, ageAt, num, esc, sceneOfEvent, scheduleFor, slotToTime, forecast, dateOf } from './data.js';
import { channelAt, slotNow, archive } from './live.js';
import { biography, status, highlights, goodbyes } from './biography.js';
import { makeHosts } from './quips.js';
import { readTime } from './captions.js';
import { castLife } from './data.js';
import { occasion, birthdayLines } from './occasions.js';
import { ADS, sponsorOf } from './adverts.js';
import { ceremony, awardWeek } from './awards.js';
import { onSale, dressed } from '../render/sets/studio.js';

const HOSTS = [{ name: 'Dot', who: { age: 46, male: false, seed: 5201 } }, { name: 'Gus', who: { age: 63, male: true, seed: 5202 } }];
// in days on air, 36 or 37 of them are a year of the life (see episodes), and how many highlights each has
export const RANGES = [['days', 'Yesterday', 1, 4], ['week', 'Last week', 7, 5], ['year', 'Last year', 37, 8], ['ten', 'Last ten years', 365, 10], ['all', 'Whole life', Infinity, 10]];
const HELP = { scheduleFor, sceneOfEvent, dateOf };

export function makeBroadcast({ $, store, director, audio, captions, backstage, still, now, resume, hold, judges = async () => [] }) {
  const pickOf = r => a => a[(r() * a.length) | 0]; let run = 0, life = null, crawlN = 0, extra = [], before = null;
  let hurry = () => {}, skipping = false;      // the advert can be skipped on its own
  const wait = (s, me) => new Promise((ok, no) => { if (skipping) return no(new Error('skipped')); const t = setTimeout(() => me === run ? ok() : no(new Error('stopped')), s * 1000); hurry = () => { clearTimeout(t); no(new Error('skipped')); }; });
  const seenAll = () => { try { return JSON.parse(store.get('seen')) || {}; } catch { return {}; } }, keyOf = l => `${l.channel.name}|${l.channel.start}`      /* by date: a season that starts over has not been seen */;

  // ── The card at the bottom ───────────────────────────────────────────────
  const band = (tab, html, cls = '') => { const b = $('band'); b.className = cls; b.innerHTML = `<div class="tab">${esc(tab)}</div><div class="body">${html}</div>`; b.hidden = false; b.classList.remove('in'); void b.offsetWidth; b.classList.add('in'); };
  const unband = () => { $('band').hidden = true; $('band').innerHTML = ''; };
  let offerT = 0;
  // ── Today is special ─────────────────────────────────────────────────────
  const heavy = (day, back = 5) => life.events.some(e => e.day <= day && day - e.day <= back && e.tone <= -2);
  /** Is today, on air, the first day of a new year of the life? */
  const birthday = c => { if (c.state !== 'live') return 0; const last = archive(life).findLast(d => d < c.day); return last != null && ageAt(c.day) > ageAt(last) && !heavy(c.day) ? ageAt(c.day) : 0; };
  /** What the hosts have ready today: [id, on the button, key, tab, text]. Nothing on a day of mourning. */
  function specials() {
    const ms = now(), o = occasion(ms), c = channelAt(life, ms), age = birthday(c), w = awardWeek(ms), out = []; if (o?.solemn) return out;
    if (age) out.push(['birthday', 'The birthday', `${keyOf(life)}|${age}`, 'Birthday', `${life.name.first} is ${age} today. Dot and Gus have a cake.`]);
    if (o) out.push(['occasion', o.name, o.key, o.name, o.text]);
    if (w.on) out.push(['awards', 'The awards', 'awards|' + w.key, 'The weekly awards', 'The best and the bravest of the week, on all your channels.']);
    return out;
  }
  const shown = () => { try { return JSON.parse(store.get('specials')) || []; } catch { return []; } }, markShown = l => store.set('specials', JSON.stringify([...new Set([...shown(), ...l.map(x => x[2])])].slice(-60)));
  function offer(auto = false) {
    const c = channelAt(life, now()), away = before == null ? 0 : Math.max(0, c.n - before - 1); clearTimeout(offerT);
    const sp = specials(), fresh = sp.filter(x => !shown().includes(x[2]));
    if (c.state === 'unborn' && !(auto && fresh.length)) return; const first = life.name.first;
    if (auto && away < 1) {      // nothing was missed: once per occasion, a small card
      if (!fresh.length) return; const [id, , , tab, text] = fresh[0]; markShown([fresh[0]]);
      band(tab, `<p>${esc(text)}</p><div class="picks"><button data-range="${id}" class="first">Watch</button><button data-range="" class="no">Not now</button></div>`, 'offer'); offerT = setTimeout(() => { if (!$('band').matches(':hover, :focus-within')) unband(); }, 25000); return;
    }
    if (auto) markShown(sp);
    const list = [...(away ? [['since', 'Since last time']] : []), ...RANGES.filter(r => r[2] < c.n || r[0] === 'all').map(r => [r[0], r[1]]), ...sp.map(x => [x[0], x[1]])];
    band(away ? 'While you were away' : 'Recap', `<p>${away ? away === 1 ? `You missed a day of ${esc(first)}.` : `You missed ${num(away)} days of ${esc(first)}.` : `How much of ${esc(first)} did you miss?`}</p><div class="picks">${list.map(([k, t], i) => `<button data-range="${k}" class="${i ? '' : 'first'}">${t}</button>`).join('')}<button data-range="" class="no">${c.state === 'over' ? 'Close' : 'Stay live'}</button></div>`, 'offer');
    if (auto) offerT = setTimeout(() => { if (!$('band').matches(':hover, :focus-within')) unband(); }, 25000);
  }
  $('band').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; clearTimeout(offerT); if (b.dataset.skip === 'ad') { skipping = true; captions.show(); return hurry(); } if ('skip' in b.dataset) return stop(true); if ('range' in b.dataset) { const r = b.dataset.range; unband(); if (r) (SHOWS[r] || recap)(r); } });

  const staged = async me => { for (let k = 0; k < 400; k++) { await wait(0.1, me); if (!director.work && !director.lost) return; } };
  async function speak(k, text, me, seconds = 0) {
    const h = HOSTS[k], buf = await Promise.race([audio.speech(text, h.who, 0.2), new Promise(ok => setTimeout(ok, 1800, null))]); if (me !== run) throw new Error('stopped'); if (skipping) throw new Error('skipped');
    const s = director.stageNow, a = s?.loc === 'show/studio' ? [s.main, s.partner][k] : null, d = Math.max(audio.playSpeech(buf, 1), readTime(text), seconds);
    captions.show(h.name + ':', text, d); if (a) { a.saying = true; a.c.say(true); } await wait(d, me).finally(() => { if (a) { a.saying = false; a.c.say(false); } });
  }
  const studio = (decor = '') => { dressed.decor = decor; director.show({ life: backstage(), day: 12000, slot: 58, hour: 21, weather: 'clear', tone: 0, entry: { sceneId: 'studio_alone', location: 'show/studio', pose: 'sit', cast: ['extra:host1', 'extra:host2'], absent: true, slot: 58, duration: 4 } }); };
  /** The running order. A whole life has its chapters among the highlights, and ends with how things stand. The others are for people who know the star: highlights, and whom they missed saying goodbye to. */
  function programme(range) {
    const c = channelAt(life, now()), over = c.state === 'over', aired = archive(life), k = over ? aired.length - 1 : aired.indexOf(c.day)      /* the last day is told by status() */, done = k > 0 ? aired.slice(0, k) : aired.slice(0, 1), last = done.at(-1), set = RANGES.find(r => r[0] === range);
    if (range === 'all') {
      const bio = biography(life, last, HELP), told = bio.flatMap(x => x.ids || []), top = last ? highlights(life, done, 10, HELP, told) : [];
      return { over, last, list: [...bio, ...top].sort((a, b) => (a.key ?? a.day) - (b.key ?? b.day)).concat(last > 400 || over ? [status(life, over ? life.deathDay - 1 : last, over)] : []) };
    }
    const span = set?.[2] ?? Math.max(1, c.n - (before ?? c.n - 1) - 1), many = set?.[3] ?? (span <= 2 ? 4 : span <= 10 ? 5 : span <= 60 ? 8 : 10);
    const days = done.slice(-span), since = done[done.length - days.length - 1] ?? 0;
    return { over, last, since, list: [...(last ? highlights(life, days, many, HELP) : []), ...goodbyes(life, since, last, HELP), ...(over || !last ? [status(life, over ? life.deathDay - 1 : last, over)] : [])] };
  }
  // ── The other shows at the desk ──────────────────────────────────────────
  const SKIP = '<button data-skip>Skip</button>', card = (tab, big, small = 'with Dot and Gus') => band(tab, `<p>${esc(big)}</p><small>${esc(small)}</small>${SKIP}`, 'chyron');
  /** Runs one show: takes the picture, plays it, gives the picture back. */
  async function onDesk(name, play) {
    const me = ++run; skipping = false; hold(); unband(); captions.clear(); director.lose();
    try { await play(me, async (lines, fill = t => t) => { for (const [i, t] of lines.entries()) await speak(i % 2, fill(t), me); }); if (me === run) stop(true); } catch (e) { if (e.message !== 'stopped') { console.warn(name + ':', e); if (me === run) stop(true); } }
  }
  const desk = async (decor, me) => { studio(decor); await staged(me); director.speaking = true; director.camLen = 1e9; };
  const heard = () => { try { return JSON.parse(store.get('adverts')) || []; } catch { return []; } };      // most of them have to come round before one is shown again
  /** One advert. Skipping it goes on with the show. */
  async function advert(me, r) {
    const had = heard(), fresh = ADS.filter(a => !had.includes(a.id)), ad = pickOf(r)(fresh); store.set('adverts', JSON.stringify([...had, ad.id].slice(-(ADS.length - 40)))); onSale.ad = ad; skipping = false; captions.show();
    try {
      director.show({ life: backstage(), day: 12000 + ADS.indexOf(ad) * 7      /* another day, another presenter */, slot: 24, hour: 13, weather: 'clear', tone: 2, entry: { sceneId: 'advert_alone', location: 'show/advert', pose: ad.pose, cast: ['extra:' + ad.who], absent: true, slot: 24, duration: 4 } }); director.speaking = false;
      band('Advert', `<p>${esc(ad.title)}</p><small>${esc(ad.small)}</small><button data-skip="ad">Skip</button>`, 'chyron'); await staged(me); director.camLen = 1e9; await wait(0.8, me);
      for (const [i, t] of ad.say.entries()) { if (i && i === ad.say.length - 1) director.cut(Math.max(1, director.stageNow?.cams?.findIndex(c => c.name === 'PACK SHOT') ?? 1)); await speak(i % 2, t, me, 2.2); } await wait(1, me);
    } catch (e) { if (e.message !== 'skipped') throw e; } finally { skipping = false; }
  }
  const quiet = () => { const o = occasion(now()), c = channelAt(life, now()); return !!o?.solemn || c.state !== 'live' || heavy(c.day); };
  const SHOWS = {
    birthday: () => { const c = channelAt(life, now()), age = birthday(c), name = life.name.first; if (!age) return; return onDesk('birthday', async (me, talk) => {
      const r = makeRng(life.masterSeed, 1661000 + age), [open, year, close] = birthdayLines(r, age), fill = t => t.replaceAll('{name}', name).replaceAll('{age}', age), done = archive(life).filter(d => d < c.day).slice(-37), best = highlights(life, done, 8, HELP).filter(x => (x.tone ?? 0) >= 0).sort((a, b) => (b.tone ?? 0) - (a.tone ?? 0))[0];
      await desk('cake', me); card('Birthday', `${name} is ${age}`); await talk(open, fill);
      if (best) { director.show({ life, day: best.day, slot: best.entry.slot, entry: best.entry, tone: best.tone }); await staged(me); director.speaking = false; const d = dateOf(life, best.day); card('The best of the year', best.title || best.text, `${d.name} ${d.date}`); await wait(1.4, me); await talk(year, fill); await wait(1.2, me); await desk('cake', me); card('Birthday', `Happy birthday, ${name}`); }
      await talk(close, fill);
    }); },
    occasion: () => { const o = occasion(now()); if (!o || o.solemn) return; return onDesk('occasion', async (me, talk) => {
      const r = makeRng(life.masterSeed, 1662000 + new Date(now()).getDate()), l = [...o.lines], one = () => l.splice((r() * l.length) | 0, 1)[0], fill = t => t.replaceAll('{name}', life.name.first);
      await desk(o.decor, me); card(o.name, o.text); await talk(one(), fill); await wait(0.6, me); await talk(one(), fill);
      if (!quiet()) { await advert(me, r); await desk(o.decor, me); card(o.name, 'Back to the desk'); } await talk(one(), fill);
    }); },
    awards: () => onDesk('awards', async (me, talk) => {
      const jury = judges(); await desk('spoons', me); card('The weekly awards', 'The jury is coming in'); const c = ceremony((await jury), now()); if (me !== run) throw new Error('stopped');
      if (!c) { await speak(0, 'Nobody has won anything this week.', me); await speak(1, 'I had a speech ready. It can wait.', me); return; }
      await talk(c.open);
      for (const [i, p] of c.prizes.entries()) {
        if (i) await desk('spoons', me); card(p.title, p.ask, p.nominees.map(x => `${x.name}: ${x.words}`).join('  ·  ')); await talk(p.names); await wait(1.5 + p.nominees.length, me);
        const w = p.winner, l = w.name === life.channel.name ? life : await castLife(w.name); if (me !== run) throw new Error('stopped');
        if (l) { director.show({ life: l, day: w.day, slot: w.entry.slot, entry: w.entry, tone: 0 }); await staged(me); director.speaking = false; } card(p.title, w.name, w.words); await wait(1, me); await talk(p.lines); await wait(1.4, me);
      }
      await desk('spoons', me); card('The weekly awards', 'Good night, winners'); await talk(c.close);
    }),
  };
  async function recap(range) {
    skipping = false; const me = ++run, { over, last, list } = programme(range), all = range === 'all', dots = makeHosts(makeRng(life.masterSeed, 1660000 + last * 7 + Math.max(0, RANGES.findIndex(x => x[0] === range) + 1)), life.name.first);
    const talk = async lines => { for (const [k, t] of lines) await speak(k, t, me); };
    // a long one has an advert in the middle, never next to something sad
    const calm = x => x && (x.tone ?? 0) > -2 && x.bio !== 'goodbye', pause = list.length >= 7 && !quiet() ? list.findIndex((x, i) => i >= (list.length >> 1) - 1 && i < list.length - 1 && calm(x) && calm(list[i + 1])) : -1;
    hold(); unband(); captions.clear(); director.lose(); const name = life.name.first, title = all ? `The ${name} story` : range === 'since' ? 'While you were away' : RANGES.find(x => x[0] === range)[1];
    try {
      studio(); await staged(me); director.speaking = true; director.camLen = 1e9;
      band(title, `<p>${esc(life.fullName)}</p><small>with Dot and Gus</small><button data-skip>Skip</button>`, 'chyron');
      await talk(dots.frame(all ? 'whole' : 'open'));
      for (const [i, x] of list.entries()) {
        director.show({ life, day: x.day, slot: x.entry.slot, entry: x.entry, tone: x.tone }); await staged(me); director.speaking = false;
        const d = dateOf(life, x.day), single = !all && new Set(list.filter(y => !y.bio).map(y => y.day)).size === 1; band(x.tab || (single ? slotToTime(x.entry.slot) : x.day < 365 ? 'The first year' : `Age ${ageAt(x.day)}`), `<p>${esc(x.title || x.text)}</p><small>${esc(x.small ?? `${d.name} ${d.date}`)}</small><button data-skip>Skip</button>`, 'chyron');
        await wait(x.bio ? 0.8 : 1.6, me);
        if (x.lines) for (const [k, t] of x.lines) await speak(k, t, me, 2.4); else { const q = dots.about(x, i % 2); for (const [k, t] of q) await speak(k, t, me, q.length > 1 ? 1.8 : 3.4); }
        await wait(0.7, me); if (i === pause) await advert(me, makeRng(life.masterSeed, 1663000 + last));
      }
      studio(); await staged(me); director.speaking = true; band(over ? 'Good night' : 'Back to live', `<p>${esc(life.fullName)}</p><small>with Dot and Gus</small><button data-skip>Skip</button>`, 'chyron');
      await talk(dots.frame(over ? 'over' : 'close')); stop(true);
    } catch (e) { if (e.message !== 'stopped') { console.warn('recap:', e); if (me === run) stop(true); } }
  }
  /** Ends the recap. `back`: return to the channel. */
  function stop(back) { run++; skipping = false; dressed.decor = ''; director.speaking = false; unband(); clearTimeout(offerT); captions.show(); if (back) resume(); }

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
      if (!quiet()) { const e = scheduleFor(life, c.day).findLast(x => x.slot <= slot), ad = e && sponsorOf(e, c.day + (slot >> 2)); if (ad) out.push(['Sponsor', ad.line]); }
      const w = forecast(life, c.day); if (w.headline) out.push(['Weather', `${Math.round(w.lo)}° to ${Math.round(w.hi)}°. ${w.headline}`]);
      out.push(['On air', `Day ${num(c.n)} of ${life.name.first}. It has not been cut`]);
    }
    const o = occasion(ms); if (o?.name) out.push([o.name, o.text]); if (!o?.solemn && awardWeek(ms).on) out.push(['This weekend', 'The weekly awards. See the recap button']);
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
