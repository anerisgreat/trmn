// post.js — the broadcast look: one fullscreen pass over the rendered scene.
// Bloom is read from the target's own mip chain, so there are no extra blur passes.
import * as THREE from 'three';

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `
precision highp float;
uniform sampler2D tScene; uniform vec2 uRes; uniform float uTime, uFade, uGrain, uPx, uNight, uStatic, uLens;
varying vec2 vUv;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float bayer(vec2 p){ // 4x4 ordered matrix, 0..1
  ivec2 i = ivec2(mod(p, 4.0)); int x = i.x ^ i.y;
  int v = ((x & 1) << 3) | ((i.y & 1) << 2) | (x & 2) | ((i.y & 2) >> 1);
  return (float(v) + .5) / 16.0;
}
vec3 toSrgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - .055, step(.0031308, c)); }
void main(){
  vec2 uv = vUv, d = uv - .5;
  // The shape of the hidden camera. q: picture coordinates with height 1. m: 1 inside the glass, 0 outside.
  int lens = int(uLens + .5); float asp = uRes.x / uRes.y, m = 1.0, rim = 0.0; vec2 q = d * vec2(asp, 1.0);
  if (lens > 0) {
    float bulge = lens == 1 ? .42 : lens == 5 ? .22 : lens == 6 || lens == 8 ? .10 : lens == 3 ? .05 : .12, big = lens == 1 ? .60 : lens == 5 ? .76 : .5;
    float e = 1.0;                                             // distance to the edge of the glass, 1 = on the edge
    if (lens == 1 || lens == 5) e = length(q) / big;
    else if (lens == 7) e = length(q) / .82;
    else if (lens == 2) { vec2 k = abs(q) - vec2(min(asp * .5, 1.2) - .30, .20); e = (length(max(k, 0.0)) + min(max(k.x, k.y), 0.0)) / .24; }
    else if (lens == 3) { float w = min(.32, asp * .20); e = min(length(q - vec2(w, 0.0)), length(q + vec2(w, 0.0))) / .485; }
    else if (lens == 4) { float body = max(abs(q.x) - (.13 + (.0 - q.y) * .16), abs(q.y + .2) - .32); e = min(length(q - vec2(0.0, .14)) / .33, 1.0 + body * 8.0); }
    else { vec2 k = abs(q) - vec2(asp * .5 - .12, .38); e = (length(max(k, 0.0)) + min(max(k.x, k.y), 0.0)) / .115; }
    float soft = lens == 4 ? .05 : .02; m = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, e); rim = smoothstep(.72, 1.0, e) * m;
    uv = .5 + d * (1.0 - bulge * (.25 - min(dot(q, q), .5)) * 1.1);
  }
  // Lost signal: the lines tear sideways before the snow covers them.
  float tick = floor(uTime * 24.0), line = floor(vUv.y * 90.0);
  uv.x += (hash(vec2(line, tick)) - .5) * .22 * uStatic * uStatic + sin(vUv.y * 9.0 + tick) * .012 * uStatic;
  vec3 c = texture2D(tScene, uv).rgb;
#ifdef BLOOM
  vec3 b = vec3(0.0); vec2 o = 6.0 * uPx / uRes;
  for (int i = 0; i < 4; i++) {
    vec2 s = vec2(i < 2 ? -1.0 : 1.0, (i & 1) == 0 ? -1.0 : 1.0);
    b += textureLod(tScene, uv + o * s, 3.0).rgb * .15 + textureLod(tScene, uv + o * s * 3.2, 5.0).rgb * .10;
  }
  float l = dot(b, vec3(.3, .59, .11));
  c += b * smoothstep(.42, 1.25, l) * .34;      // only what is already bright spills
  c = mix(c, b, .05);                           // a touch of old lens
#endif
  c = c / (1.0 + max(max(c.r, max(c.g, c.b)) - .82, 0.0) * .72); // soft shoulder
  c = toSrgb(c);
  float y = dot(c, vec3(.3, .59, .11));
  c = mix(vec3(y), c, 1.06);
  c += mix(vec3(.018, .010, .034), vec3(.016, .008, -.008), smoothstep(.05, .8, y)); // plum shadows, warm lights
  c = mix(c, c * c * (3.0 - 2.0 * c), .16);
  float r = dot(d * vec2(.92, 1.0), d * vec2(.92, 1.0));
  c *= 1.0 - smoothstep(.10, .62, r) * mix(.40, .50, uNight);
  if (lens == 6) { c = mix(vec3(dot(c, vec3(.3, .59, .11))) * vec3(.93, 1.04, .98), c, .45); c *= .94 + .06 * step(.5, fract(gl_FragCoord.y / uPx / 4.0)); }
  if (lens > 0) c = mix(vec3(.020, .018, .026), c * (1.0 - rim * .55), m);
  vec2 px = floor(gl_FragCoord.xy / uPx);
  c += (hash(px + floor(uTime * 12.0) * 17.0) - .5) * uGrain;
  float n = 40.0; c = floor(c * n + bayer(px)) / n;
  if (uStatic > 0.0) {
    vec2 g = floor(gl_FragCoord.xy / max(2.0, uRes.y / 300.0)); float snow = hash(vec2(floor(g.x * .6), g.y) + tick * 37.0);
    float roll = .75 + .25 * sin(vUv.y * 5.0 + uTime * 9.0), bar = step(.93, hash(vec2(floor(vUv.y * 22.0), tick + 5.0)));
    c = mix(c, vec3(.50, .51, .55) * snow * snow * roll + bar * .10 * snow, smoothstep(0.0, .75, uStatic));
  }
  gl_FragColor = vec4(c * uFade, 1.0);
}`;

export function makePost(renderer) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, defines: { BLOOM: 1 },
    uniforms: { tScene: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uFade: { value: 0 },
      uGrain: { value: 0.03 }, uPx: { value: 1 }, uNight: { value: 0 }, uStatic: { value: 0 }, uLens: { value: 0 } },
  });
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  const mesh = new THREE.Mesh(tri, mat); mesh.frustumCulled = false; scene.add(mesh);
  let rt = null, low = false;
  const u = mat.uniforms, size = new THREE.Vector2();

  function build() {
    rt?.dispose();
    renderer.getDrawingBufferSize(size);
    rt = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), {
      type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: low ? 0 : 4,
      generateMipmaps: !low, minFilter: low ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    });
    u.tScene.value = rt.texture; u.uRes.value.copy(size);
    u.uPx.value = Math.max(1, renderer.getPixelRatio());
  }
  return {
    uniforms: u,
    resize: build,
    /** low: no bloom, no MSAA. still: no moving grain (prefers-reduced-motion). */
    setQuality({ low: l, still }) {
      low = l; u.uGrain.value = still ? 0 : 0.03;
      if (low) delete mat.defines.BLOOM; else mat.defines.BLOOM = 1;
      mat.needsUpdate = true; build();
    },
    /** The shape of the camera on air: peephole mirror binocular keyhole button cctv round dash wide, or null. */
    lens(name) { u.uLens.value = { peephole: 1, mirror: 2, binocular: 3, keyhole: 4, button: 5, cctv: 6, round: 7, dash: 8, wide: 8 }[name] || 0; },
    /** Compile what a new stage needs for this target, without drawing it. */
    warm(root, camera, sc) { if (!rt) build(); const before = renderer.getRenderTarget(); renderer.setRenderTarget(rt); try { return renderer.compileAsync(root, camera, sc); } catch (e) { return Promise.reject(e); } finally { renderer.setRenderTarget(before); } },
    render(sc, camera) {
      if (!rt) build();
      renderer.setRenderTarget(rt); renderer.render(sc, camera);
      renderer.setRenderTarget(null); renderer.render(scene, cam);
    },
    dispose() { rt?.dispose(); mat.dispose(); tri.dispose(); },
  };
}
