"""Packs the story teller (TinyStories-Instruct-8M, GPT-Neo) for ui/story.js: python3 scripts/pack-story.py MODEL_DIR TOKENIZER.json VOCAB.txt OUT.bin

What makes 108 MB into 9: every matrix becomes whole numbers (−127…127) with one scale per row, and of the 50 257 word pieces only
those stay that occur in the stories it learnt from (VOCAB.txt, made by scripts/story-vocab.py), with all the pieces they are built from.
File: 'TRMNLM01', length of the JSON header (u32), header, then the tensors in the order of header.t: rows of i8, or f32, each 4-byte aligned."""
import json, struct, sys, numpy as np, torch

src, tok, vocab, out = sys.argv[1:5]; POS = 512
cfg = json.load(open(src + '/config.json')); sd = torch.load(src + '/pytorch_model.bin', map_location='cpu', weights_only=True)
T = json.load(open(tok))['model']; ids = T['vocab']; back = {i: s for s, i in ids.items()}; merges = [tuple(m.split(' ')) if isinstance(m, str) else tuple(m) for m in T['merges']]; made = {a + b: (a, b) for a, b in merges}
keep = set(i for s, i in ids.items() if len(s) == 1); todo = [int(x) for x in open(vocab).read().split()]
while todo:
    i = todo.pop()
    if i in keep: continue
    keep.add(i); s = back[i]
    if s in made: todo += [ids[p] for p in made[s]]
keep = sorted(keep); new = {i: n for n, i in enumerate(keep)}; words = [back[i] for i in keep]
pairs = [[new[ids[a]], new[ids[b]]] for a, b in merges if ids.get(a + b) in new and ids[a] in new and ids[b] in new]
get = lambda k: sd['transformer.' + k].float().numpy(); t, blob = [], bytearray()
def add(name, a, q):
    a = np.ascontiguousarray(a, dtype=np.float32); e = {'n': name, 's': list(a.shape), 'o': len(blob)}
    if q:
        k = np.maximum(np.abs(a).max(1), 1e-9) / 127; blob.extend(k.astype('<f4').tobytes()); blob.extend(np.clip(np.rint(a / k[:, None]), -127, 127).astype(np.int8).tobytes()); e['q'] = 1
    else: blob.extend(a.astype('<f4').tobytes())
    blob.extend(b'\0' * (-len(blob) % 4)); t.append(e)
add('wte', get('wte.weight')[keep], 1); add('wpe', get('wpe.weight')[:POS], 1)
for i in range(cfg['num_layers']):
    p = f'h.{i}.'
    for n, k in (('ln1', 'ln_1'), ('ln2', 'ln_2')): add(f'{i}.{n}.w', get(p + k + '.weight'), 0); add(f'{i}.{n}.b', get(p + k + '.bias'), 0)
    for n, k in (('q', 'attn.attention.q_proj'), ('k', 'attn.attention.k_proj'), ('v', 'attn.attention.v_proj'), ('o', 'attn.attention.out_proj'), ('fc', 'mlp.c_fc'), ('pr', 'mlp.c_proj')):
        add(f'{i}.{n}.w', get(p + k + '.weight'), 1)
        if n in ('o', 'fc', 'pr'): add(f'{i}.{n}.b', get(p + k + '.bias'), 0)
add('lnf.w', get('ln_f.weight'), 0); add('lnf.b', get('ln_f.bias'), 0)
head = json.dumps({'d': cfg['hidden_size'], 'heads': cfg['num_heads'], 'layers': cfg['num_layers'], 'pos': POS, 'words': words, 'merges': [x for p in pairs for x in p], 'eos': new[50256] if 50256 in new else -1, 't': t}, ensure_ascii=False, separators=(',', ':')).encode()
head += b' ' * (-(12 + len(head)) % 4)
open(out, 'wb').write(b'TRMNLM01' + struct.pack('<I', len(head)) + head + blob); print(f'{len(words)} words, {len(pairs)} merges, {(12 + len(head) + len(blob)) / 1e6:.2f} MB')
