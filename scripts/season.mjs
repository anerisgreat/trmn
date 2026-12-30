#!/usr/bin/env node
// Seasons on air must not change: the same name has to stay the same person with the same life.
// node scripts/season.mjs            check the seasons that have been launched
// node scripts/season.mjs --launch   the latest season starts now: write its start and its fingerprint into seasons.js
import fs from 'node:fs'; import { createHash } from 'node:crypto';
import { castName } from '../names.js'; import { SEASONS, firstDay } from '../seasons.js'; import { simulateLife } from '../life.js';
const NAMES = 'Aner Chen Ella Tom Lou Yair Niva Jordan Michal Gal Sam|Smith Mary-Jane Zoë אנר נועה Qwrtz Kim Alex Dana Rob Kate|Bloom Max'.split(' ').map(n => n.replace('|', ' '));
export function fingerprint(season) {
  const h = createHash('sha256');
  for (const n of NAMES) { const w = castName(n, season), l = simulateLife(w.seed, w); h.update(JSON.stringify([w, `${l.name}`, l.traits, firstDay(l), l.deathDay, l.causeOfDeath, [...l.eventLog], [...l.people].map(([id, p]) => [id, `${p.name}`, p.sex, p.birthDay, p.deathDay]), l.jobs])); }
  return h.digest('hex').slice(0, 16);
}
const file = new URL('../seasons.js', import.meta.url), last = SEASONS.at(-1);
if (process.argv.includes('--launch')) {
  if (last.print && !process.argv.includes('--again')) { console.error(`Season ${last.n} is on air since ${last.start}. Add --again to start it over: everybody's age changes.`); process.exit(1); }
  const line = `  { n: ${last.n}, start: '${new Date().toISOString().slice(0, 19)}Z', print: '${fingerprint(last.n)}' },`, src = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, src.replace(new RegExp(`^  \\{ n: ${last.n},.*$`, 'm'), line)); console.log(line.trim());
} else {
  let bad = 0; for (const s of SEASONS) { const now = fingerprint(s.n); if (!s.print) console.log(`season ${s.n}: not launched yet (${now})`); else if (s.print === now) console.log(`season ${s.n}: ok`); else { bad++; console.log(`season ${s.n}: CHANGED ${s.print} → ${now}. People who are on air would get another life.`); } }
  process.exit(bad ? 1 : 0);
}
