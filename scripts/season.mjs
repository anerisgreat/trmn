#!/usr/bin/env node
// Seasons on air must not change: the same name has to stay the same person with the same life.
// node scripts/season.mjs                    check the seasons that have been launched (their fingerprints: scripts/launched.json)
// node scripts/season.mjs --launch           the last season of the list starts now
// node scripts/season.mjs --launch --next    a new season starts now, after the ones there are
// node scripts/season.mjs --launch --again   start the last one over: every name gets a new life
import fs from 'node:fs'; import { createHash } from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { castName } from '../names.js'; import { SEASONS, firstDay } from '../seasons.js'; import { simulateLife } from '../life.js';
const NAMES = 'Aner Chen Ella Tom Lou Yair Niva Jordan Michal Gal Sam|Smith Mary-Jane Zoë אנר נועה Qwrtz Kim Alex Dana Rob Kate|Bloom Max'.split(' ').map(n => n.replace('|', ' '));
export function fingerprint(season) {
  const h = createHash('sha256');
  for (const n of NAMES) { const w = castName(n, season), l = simulateLife(w.seed, w); h.update(JSON.stringify([w, `${l.name}`, l.traits, firstDay(l), l.deathDay, l.causeOfDeath, [...l.eventLog], [...l.people].map(([id, p]) => [id, `${p.name}`, p.sex, p.birthDay, p.deathDay]), l.jobs])); }
  return h.digest('hex').slice(0, 16);
}
const has = f => process.argv.includes(f), list = new URL('../seasons.js', import.meta.url), book = new URL('./launched.json', import.meta.url), prints = fs.existsSync(book) ? JSON.parse(fs.readFileSync(book, 'utf8')) : {}, last = SEASONS.at(-1);
if (has('--print')) console.log(fingerprint(last.n));
else if (has('--launch')) {
  if (prints[last.start] && !has('--again') && !has('--next')) { console.error(`Season ${last.n} is on air since ${last.start}. Add --next for a new season, or --again to start this one over: every name gets a new life.`); process.exit(1); }
  const start = `${new Date().toISOString().slice(0, 19)}Z`, src = fs.readFileSync(list, 'utf8'), line = `  '${last.start}',\n`; if (!src.includes(line)) throw new Error('seasons.js: cannot find the last start');
  fs.writeFileSync(list, src.replace(line, `${has('--next') ? line : ''}  '${start}',\n`)); if (has('--again')) delete prints[last.start];
  prints[start] = execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--print'], { encoding: 'utf8' }).trim();       // a fresh process reads the new list
  fs.writeFileSync(book, JSON.stringify(prints, null, 2) + '\n'); console.log(`Season ${has('--next') ? last.n + 1 : last.n} starts ${start}, ${prints[start]}`);
} else {
  let bad = 0; for (const s of SEASONS) { const now = fingerprint(s.n), was = prints[s.start]; if (!was) console.log(`season ${s.n}: not launched yet (${now})`); else if (was === now) console.log(`season ${s.n}: ok`); else { bad++; console.log(`season ${s.n}: CHANGED ${was} → ${now}. People who are on air would get another life.`); } }
  for (const start of Object.keys(prints)) if (!SEASONS.some(s => s.start === start)) { bad++; console.log(`The launched season of ${start} is no longer in the list: its people are gone.`); }
  process.exit(bad ? 1 : 0);
}
