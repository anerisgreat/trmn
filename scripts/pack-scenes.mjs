#!/usr/bin/env node
// pack-scenes.mjs <glb-dir> <output-path>
// Validates every location ID from SCENES has a GLB in <glb-dir>,
// then concatenates them into a single binary scenes.pack.
//
// Format: [4-byte LE uint32: manifest length][UTF-8 JSON manifest][...GLB data]
// Manifest: { version: 1, scenes: [{ id, offset, length }, ...] }
//
// Set STRICT_LOCATIONS=1 to fail the build on missing locations (default: warn).

import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, relative, dirname } from 'path';

const [glbDir, outputPath] = process.argv.slice(2);
if (!glbDir || !outputPath) {
  console.error('Usage: pack-scenes.mjs <glb-dir> <output-path>');
  process.exit(1);
}

// Import SCENES — schedule.js lives one directory up from this script.
const { SCENES } = await import(new URL('../schedule.js', import.meta.url).href);

const requiredIds = new Set(Object.values(SCENES).map(s => s.location));

// Walk glbDir for *.glb, deriving location ID from relative path.
function walkGlbs(dir, base) {
  if (!existsSync(dir)) return [];
  const entries = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      entries.push(...walkGlbs(full, base));
    } else if (name.endsWith('.glb')) {
      const id = relative(base, full).replace(/\.glb$/, '');
      entries.push({ id, path: full });
    }
  }
  return entries;
}

const available = walkGlbs(glbDir, glbDir);
const availableIds = new Set(available.map(e => e.id));

const missing = [...requiredIds].filter(id => !availableIds.has(id));
if (missing.length > 0) {
  const msg = `Missing scene assets for ${missing.length} location(s):\n${missing.map(id => `  - ${id}`).join('\n')}`;
  if (process.env.STRICT_LOCATIONS === '1') {
    console.error(msg);
    process.exit(1);
  }
  console.warn('[warn]', msg);
}

const toPack = available.filter(e => requiredIds.has(e.id));

const scenes = [];
let offset = 0;
const chunks = [];

for (const { id, path } of toPack) {
  const data = readFileSync(path);
  scenes.push({ id, offset, length: data.byteLength });
  offset += data.byteLength;
  chunks.push(data);
}

const manifestBytes = Buffer.from(JSON.stringify({ version: 1, scenes }), 'utf8');
const header = Buffer.allocUnsafe(4);
header.writeUInt32LE(manifestBytes.length, 0);

const outDir = dirname(outputPath);
if (outDir && outDir !== '.') mkdirSync(outDir, { recursive: true });
writeFileSync(outputPath, Buffer.concat([header, manifestBytes, ...chunks]));

const totalKB = ((4 + manifestBytes.length + offset) / 1024).toFixed(1);
console.log(`scenes.pack: ${toPack.length}/${requiredIds.size} scenes packed, ${totalKB} KB`);
