#!/usr/bin/env node
// Headless screenshot of any page in this repo.
// node scripts/shot.mjs '<path+query>' out.png [width=1280] [height=536] [virtualMs=6000]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = process.env.TRMN_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [url, out, w = 1280, h = 536, ms = 6000] = process.argv.slice(2);
if (!url || !out) { console.error('usage: shot.mjs <path> <out.png> [w] [h] [virtualMs]'); process.exit(2); }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm' };
const srv = http.createServer((q, s) => {
  const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(0, '127.0.0.1', () => {
  const prof = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'trmn-shot-'));
  const c = spawn('chromium', ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--enable-logging=stderr', '--v=0',
    `--user-data-dir=${prof}`, `--virtual-time-budget=${ms}`, `--window-size=${w},${h}`, `--screenshot=${path.resolve(out)}`, `http://127.0.0.1:${srv.address().port}${url}`]);
  let log = ''; c.stderr.on('data', d => log += d);
  const kill = setTimeout(() => c.kill('SIGKILL'), 55000);
  c.on('close', code => {
    clearTimeout(kill); srv.close(); srv.closeAllConnections(); fs.rmSync(prof, { recursive: true, force: true });
    log.split('\n').filter(l => /CONSOLE/.test(l) && !/GPU stall|GL Driver/.test(l)).slice(0, 30).forEach(l => console.log(l));
    console.log(code === 0 && fs.existsSync(out) ? `ok ${out}` : `FAILED exit=${code}`); process.exit(code === 0 ? 0 : 1);
  });
});
