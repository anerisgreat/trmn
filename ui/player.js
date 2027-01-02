// player.js — broadcast time. Decides which day, slot and scene are on air, and when to move on.
import { scheduleFor, sceneOfEvent, milestones } from './data.js';
import { dayOnAir, channelAt, slotNow, episodeBy } from './live.js';

const CUT_10X = 4.5, SLOTS = 96, PATIENCE = 30000;      // ms to wait for the new day before asking again
export class Player {
  constructor(onScene, onTick, onEnd) { Object.assign(this, { onScene, onTick, onEnd, onSpeed() {}, onNewDay() {}, now: () => Date.now(), speed: '1', paused: false, held: 0, ended: false, day: 0, slot: 0, entry: null, event: null }); }
  load(life) { this.life = life; this.ended = false; this.turning = 0; }
  /** Dwell on screen, in seconds: long scenes a little longer, sleep short. */
  dwell(e) { return this.speed === 'reel' ? 11 : /^sleep/.test(e.sceneId) ? 12 : Math.min(20, 12 + e.duration * 0.8); }
  /** Follow the wall clock (see live.js). Any jump by hand leaves it again. */
  goLive(instant = false) {
    const ms = this.now();
    if (this.life.channel && channelAt(this.life, ms).state === 'over') { this.goto(this.life.deathDay, SLOTS, { instant }); return this.finish(); }
    this.speed = 'live'; this.paused = false; this.liveDay = dayOnAir(this.life, ms);
    this.goto(this.liveDay, slotNow(ms), { instant, live: true }); this.onSpeed(this);
  }
  _leaveLive() { if (this.speed === 'live') { this.speed = '1'; this.onSpeed(this); } }
  goto(day, slot, { event = null, instant = false, live = false } = {}) {
    if (!this.life) return;
    if (!live) this._leaveLive();
    this.ended = false; this.turning = 0; this.day = Math.max(0, Math.min(this.life.deathDay, Math.round(day)));
    const list = this.list = scheduleFor(this.life, this.day);
    slot = Math.max(0, Math.min(SLOTS - 0.01, slot ?? 0));
    this.i = Math.max(0, list.findLastIndex(e => e.slot <= slot)); this.slot = slot; this.event = event;
    this._air(instant);
  }
  _air(instant) {
    this.entry = this.list[this.i]; this.held = 0; this.len = this.dwell(this.entry);
    this.from = Math.min(Math.max(this.slot, this.entry.slot), this.entry.slot + this.entry.duration - 0.01);
    this.onScene(this, instant); this.onTick(this);
  }
  nextDay() { if (this.day >= this.life.deathDay) return this.finish(); this.goto(episodeBy(this.life, this.day, 1), 8); }
  prevDay() { this.goto(episodeBy(this.life, this.day, -1), 8); }
  nextScene() {
    this._leaveLive();
    if (this.i + 1 < this.list.length) { this.i++; this.slot = this.entry.slot + this.entry.duration; this.event = null; this._air(); }
    else if (this.day >= this.life.deathDay) this.finish();
    else this.goto(episodeBy(this.life, this.day, 1), 0);
  }
  milestone(dir) {
    const ms = milestones(this.life), here = this.day;
    // two milestones can share a day, so walk them by index when we stand on one
    let k = this.event ? ms.findIndex(m => m.day === this.event.day && m.id === this.event.id) : -1;
    if (k >= 0) k += dir; else k = dir > 0 ? ms.findIndex(m => m.day > here) : ms.findLastIndex(m => m.day < here);
    if (k >= 0 && k < ms.length) return this.toEvent(ms[k]);
    if (dir > 0 && this.day >= this.life.deathDay || dir > 0 && k >= ms.length) this.finish(); else this.goto(0, 0);
  }
  toEvent(m) { const e = sceneOfEvent(this.life, m.day, m.id); this.goto(m.day, e.slot, { event: m }); }
  /** The last scene of the last day stays on screen behind the end card. */
  finish() {
    const last = this.life.deathDay; let list = scheduleFor(this.life, last), k = list.findLastIndex(e => !/^sleep/.test(e.sceneId));
    if (this.day !== last || this.i !== k) this.goto(last, list[Math.max(0, k)].slot);
    this.ended = true; this.onEnd(this);
  }
  setSpeed(s) {
    if (this.speed === 'live') { this.from = this.slot; this.held = 0; }
    this.speed = s; if (this.entry) { this.len = this.dwell(this.entry); this.held = Math.min(this.held, this.len * 0.6); }
  }
  tick(dt) {
    if (!this.life || !this.entry || this.paused || this.ended && this.speed !== 'live') return;
    if (this.speed === 'live') {
      const ms = this.now(), slot = slotNow(ms);
      if (ms - (this.turning || 0) < PATIENCE) return;      // the new day is on its way: asking again would start it over
      if (slot < this.slot - 1 || ms - (this.checked || 0) > 60000) { this.checked = ms; if (dayOnAir(this.life, ms) !== this.liveDay || slot < this.slot - 1) { this.turning = ms; return this.onNewDay(this); } }
      this.slot = slot; const i = this.list.findLastIndex(x => x.slot <= slot);
      if (i !== this.i) { this.i = i; this.event = null; this._air(); } else this.onTick(this);
      // after the bow the picture stays, with the end card over it, until the morning
      if (!this.ended && this.day >= this.life.deathDay && this.i > this.list.findIndex(e => e.sceneId === 'final_bow')) { this.ended = true; this.onEnd(this); }
      return;
    }
    this.held += dt; const e = this.entry, end = e.slot + e.duration;
    if (this.speed === '10') {
      this.slot += dt * (/^sleep/.test(this._at(this.slot)?.sceneId || '') ? 16 : 4.4);
      if (this.slot >= SLOTS) {
        if (this.day >= this.life.deathDay) return this.finish();
        this.day = episodeBy(this.life, this.day, 1); this.list = scheduleFor(this.life, this.day); this.slot -= SLOTS;
      }
      if (this.held > CUT_10X) { this.i = this.list.findLastIndex(x => x.slot <= this.slot); if (this.list[this.i] !== e) { this.event = null; this._air(); } else this.held = 0; }
    } else {
      this.slot = this.from + (end - this.from) * Math.min(0.999, this.held / this.len);
      if (this.held >= this.len) { if (this.speed === 'reel') this.milestone(1); else this.nextScene(); return; }
    }
    this.onTick(this);
  }
  _at(slot) { return this.list.findLast(x => x.slot <= slot); }
}
