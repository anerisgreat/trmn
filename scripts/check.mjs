#!/usr/bin/env node
// check.mjs — every check there is, one command. Exit 1 when one fails.
// node scripts/check.mjs [name …] [--jobs 4] [--verbose]      e.g. check.mjs town faces
// Checks run side by side, the long ones first, never more than half the machine; check-speed runs last and alone, because it has a clock.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), argv = process.argv.slice(2), VERBOSE = argv.includes('--verbose');
const at = argv.indexOf('--jobs'), jobs = at < 0 ? os.availableParallelism() >> 1 : +argv.splice(at, 2)[1];
const CORES = Math.max(1, jobs || 1), only = argv.filter(a => !a.startsWith('--'));
/** [name, how many cores it uses] The order is the order of starting. */
const ALL = [['life', 4], ['schedule', 4], ['recap', 1], ['faces', 1], ['stories', 1], ['town', 1], ['staging', 1], ['world', 2], ['specials', 1], ['story', 2], ['music', 1], ['episodes', 1], ['season', 1]];
const LAST = [['speed', 1]];

const found = fs.readdirSync(here).filter(f => /^check-.*\.mjs$/.test(f)).map(f => f.slice(6, -4)), known = [...ALL, ...LAST].map(c => c[0]);
const forgotten = found.filter(n => !known.includes(n)), unknown = only.filter(n => !known.includes(n));
if (forgotten.length || unknown.length) { console.error(forgotten.length ? `Not in the list of check.mjs: ${forgotten.join(', ')}` : `No such check: ${unknown.join(', ')}. There are: ${known.join(', ')}`); process.exit(2); }

const failed = [], start = performance.now();
function run([name, cores]) {
  return new Promise(done => {
    const t = performance.now(), file = name === 'season' ? 'season.mjs' : `check-${name}.mjs`, child = spawn(process.execPath, [path.join(here, file)]);
    let out = ''; for (const s of [child.stdout, child.stderr]) s.on('data', d => { out += d; });
    child.on('close', code => {
      console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${name.padEnd(9)} ${((performance.now() - t) / 1000).toFixed(0).padStart(4)} s`);
      if (code !== 0) failed.push(name); if (code !== 0 || VERBOSE) console.log(out.trimEnd().split('\n').slice(VERBOSE ? 0 : -25).map(l => `       ${l}`).join('\n'));
      done(Math.min(cores, CORES));
    });
  });
}
async function all(list) {
  const waiting = list.filter(c => !only.length || only.includes(c[0])), running = new Map(); let free = CORES;
  while (waiting.length || running.size) {
    for (let i = 0; i < waiting.length;) { const need = Math.min(waiting[i][1], CORES); if (need > free) { i++; continue; } const c = waiting.splice(i, 1)[0]; free -= need; running.set(c[0], run(c).then(n => { free += n; running.delete(c[0]); })); }
    await Promise.race(running.values());
  }
}
await all(ALL); await all(LAST);
console.log(`\n${failed.length ? `FAILED: ${failed.join(', ')}` : 'all checks passed'} (${((performance.now() - start) / 60000).toFixed(1)} min)`); process.exit(failed.length ? 1 : 0);
