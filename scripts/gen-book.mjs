#!/usr/bin/env node
import fs from 'fs';
import path from 'path';

const out = process.argv[2] ?? 'book.glb';

// Book: 0.14 wide, 0.18 tall, 0.03 deep
const hw = 0.07, hh = 0.09, hd = 0.015;

// 8 vertices, VEC3 float32 = 96 bytes
const positions = new Float32Array([
  -hw, -hh, -hd,  // 0
   hw, -hh, -hd,  // 1
   hw,  hh, -hd,  // 2
  -hw,  hh, -hd,  // 3
  -hw, -hh,  hd,  // 4
   hw, -hh,  hd,  // 5
   hw,  hh,  hd,  // 6
  -hw,  hh,  hd,  // 7
]);

// 12 triangles, uint16 = 72 bytes
const indices = new Uint16Array([
  0,1,5,  0,5,4,   // -y bottom
  3,7,6,  3,6,2,   // +y top
  4,5,6,  4,6,7,   // +z front
  1,0,3,  1,3,2,   // -z back
  0,4,7,  0,7,3,   // -x left
  5,1,2,  5,2,6,   // +x right
]);

const posByteLen = positions.byteLength; // 96
const idxByteLen = indices.byteLength;   // 72
const binByteLen = posByteLen + idxByteLen; // 168

const gltf = {
  asset: { version: '2.0', generator: 'gen-book.mjs' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
  materials: [{
    pbrMetallicRoughness: {
      baseColorFactor: [0.55, 0.1, 0.1, 1.0],
      metallicFactor: 0.0,
      roughnessFactor: 0.9,
    },
  }],
  accessors: [
    { bufferView: 0, componentType: 5126, count: 8, type: 'VEC3',
      min: [-hw, -hh, -hd], max: [hw, hh, hd] },
    { bufferView: 1, componentType: 5123, count: 36, type: 'SCALAR' },
  ],
  bufferViews: [
    { buffer: 0, byteOffset: 0,          byteLength: posByteLen, target: 34962 },
    { buffer: 0, byteOffset: posByteLen, byteLength: idxByteLen, target: 34963 },
  ],
  buffers: [{ byteLength: binByteLen }],
};

const jsonBytes = Buffer.from(JSON.stringify(gltf), 'utf8');
const jsonPadded = Math.ceil(jsonBytes.length / 4) * 4;
const binPadded  = Math.ceil(binByteLen / 4) * 4;
const totalLen   = 12 + 8 + jsonPadded + 8 + binPadded;

const buf = Buffer.alloc(totalLen, 0);
let off = 0;

// Header
buf.writeUInt32LE(0x46546C67, off); off += 4; // magic "glTF"
buf.writeUInt32LE(2,          off); off += 4; // version
buf.writeUInt32LE(totalLen,   off); off += 4;

// JSON chunk
buf.writeUInt32LE(jsonPadded,  off); off += 4;
buf.writeUInt32LE(0x4E4F534A, off); off += 4; // "JSON"
jsonBytes.copy(buf, off);
buf.fill(0x20, off + jsonBytes.length, off + jsonPadded); // pad with spaces
off += jsonPadded;

// BIN chunk
buf.writeUInt32LE(binPadded,   off); off += 4;
buf.writeUInt32LE(0x004E4942, off); off += 4; // "BIN\0"
Buffer.from(positions.buffer).copy(buf, off); off += posByteLen;
Buffer.from(indices.buffer).copy(buf, off);   // zeros pad remainder (already 0)

fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, buf);
console.log(`wrote ${buf.length} bytes → ${out}`);
