"""Pack the tiny-trmn-tts acoustic model (model.fp32.onnx) into assets/voice/voice.bin for ui/voice.js.
Needs python with numpy and onnx:  python scripts/pack-voice.py ../tiny-trmn-tts/model.fp32.onnx assets/voice/voice.bin
Format: uint32 header length, JSON [[name, shape], ...] padded to 4 bytes, then the tensors as little-endian float16."""
import json, struct, sys
import numpy as np, onnx
from onnx import numpy_helper as nh
g = onnx.load(sys.argv[1]).graph
raw = {i.name: nh.to_array(i) for i in g.initializer}
by_input = {tuple(n.input): n for n in g.node}
out = {k: v for k, v in raw.items() if v.dtype == np.float32 and not k.startswith('onnx::') and v.ndim}
# The exporter renames Linear weights to onnx::MatMul_n, in the order pitch, energy, then conv1 and conv2 of each block.
mm = sorted((k for k in raw if k.startswith('onnx::MatMul_')), key=lambda k: int(k.split('_')[1]))
names = ['decoder.pitch_embed.weight', 'decoder.energy_embed.weight'] + [f'decoder.blocks.{b}.pw_conv{c}.weight' for b in range(5) for c in (1, 2)]
assert len(mm) == len(names), mm
out |= {n: raw[k] for n, k in zip(names, mm)}
head = json.dumps([[k, list(v.shape)] for k, v in out.items()], separators=(',', ':')).encode()
head += b' ' * (-len(head) % 4)
with open(sys.argv[2], 'wb') as f:
    f.write(struct.pack('<I', len(head)) + head)
    for v in out.values(): f.write(v.astype('<f2').tobytes())
print(len(out), 'tensors', sum(v.size for v in out.values()), 'values')
