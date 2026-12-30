// The matrix product of ui/voice.js as WebAssembly SIMD. Its output is embedded there as KERNEL:
//   nix shell nixpkgs#llvmPackages.clang-unwrapped nixpkgs#lld -c sh -c 'clang --target=wasm32 -O3 -msimd128 -ffast-math \
//     -nostdlib -Wl,--no-entry -Wl,--import-memory -Wl,--strip-all -o kernel.wasm scripts/voice-kernel.c && base64 -w0 kernel.wasm'
#include <wasm_simd128.h>
#define V(p) wasm_v128_load(p)
#define ADD(s, a, b) s = wasm_f32x4_add(s, wasm_f32x4_mul(a, b))
static float sum(v128_t v) { return wasm_f32x4_extract_lane(v, 0) + wasm_f32x4_extract_lane(v, 1) + wasm_f32x4_extract_lane(v, 2) + wasm_f32x4_extract_lane(v, 3); }
// out[n][outs] = x[n][ins] · wt[outs][ins] + b[outs]; ins and outs are multiples of 4
__attribute__((export_name("mul"))) void mul(const float *x, int n, int ins, int outs, const float *wt, const float *b, float *out) {
  for (int o = 0; o < outs; o += 4) {
    const float *w0 = wt + o * ins, *w1 = w0 + ins, *w2 = w1 + ins, *w3 = w2 + ins;
    for (int r = 0; r < n; r++) {
      const float *p = x + r * ins; v128_t a = wasm_f32x4_splat(0), c = a, d = a, e = a;
      for (int i = 0; i < ins; i += 4) { v128_t v = V(p + i); ADD(a, v, V(w0 + i)); ADD(c, v, V(w1 + i)); ADD(d, v, V(w2 + i)); ADD(e, v, V(w3 + i)); }
      float *q = out + r * outs + o; q[0] = sum(a) + b[o]; q[1] = sum(c) + b[o + 1]; q[2] = sum(d) + b[o + 2]; q[3] = sum(e) + b[o + 3];
    }
  }
}
