// sky.js — everything the weather and the hour decide: dome, sun, hemisphere, fog, rain, snow.
// The sky is a painted dome (as it should be): sun, moon and stars live in its shader.
import * as THREE from 'three';

// hour, sky top, horizon, key light, key strength, hemisphere sky, hemisphere ground, hemisphere strength
const KEYS = [
  [0,    0x141c3a, 0x26325a, 0x8fa8e8, 0.85, 0x5a6fae, 0x2a2438, 1.10],
  [4.8,  0x1b2344, 0x3a3f68, 0x8fa8e8, 0.80, 0x5f70a8, 0x2e2638, 1.10],
  [6.3,  0x6a7aa8, 0xf0b092, 0xffb27a, 1.70, 0xdcc0c4, 0x8a6a68, 1.45],
  [8,    0x86b8d0, 0xf0dcb8, 0xffd29a, 2.30, 0xfff0dc, 0xb58d6e, 1.80],
  [12,   0x6fb0d0, 0xcfe4dc, 0xffedcc, 2.55, 0xfff4e4, 0xb8946e, 1.90],
  [16,   0x7fb2cc, 0xf2deb6, 0xffdc9c, 2.45, 0xfff0d8, 0xb58d6e, 1.85],
  [18.2, 0x8a7aa6, 0xf4a47a, 0xff9a5c, 2.10, 0xf2c4aa, 0x8a6068, 1.50],
  [19.5, 0x3c4274, 0xb4748c, 0xc890b8, 0.95, 0x8a82ba, 0x40304a, 1.20],
  [21,   0x141c3a, 0x26325a, 0x8fa8e8, 0.85, 0x5a6fae, 0x2a2438, 1.10],
  [24,   0x141c3a, 0x26325a, 0x8fa8e8, 0.85, 0x5a6fae, 0x2a2438, 1.10],
];
const A = new THREE.Color(), B = new THREE.Color();
const mixHex = (a, b, t, out = new THREE.Color()) => out.copy(A.setHex(a)).lerp(B.setHex(b), t);
// grey target, how far towards it, sun multiplier, hemisphere multiplier, fog near, fog far
const WEATHER = {
  clear:  [0xffffff, 0,    1,    1,    26, 78],
  cloudy: [0xb9bdc0, 0.55, 0.5,  1.05, 24, 70],
  rain:   [0x7f8b96, 0.68, 0.32, 0.95, 16, 54],
  snow:   [0xd4dadf, 0.62, 0.5,  1.15, 14, 48],
  fog:    [0xc6c8c4, 0.75, 0.38, 1.10, 7,  32],
};

export function lightAt(hour, weather = 'clear') {
  const h = ((hour % 24) + 24) % 24;
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++;
  const p = KEYS[i], q = KEYS[i + 1], t = (h - p[0]) / (q[0] - p[0]), lerp = (a, b) => a + (b - a) * t;
  const [grey, amt, sunK, hemiK, near, far] = WEATHER[weather] || WEATHER.clear;
  const day = Math.min(1, Math.max(0, lerp(p[4], q[4]) - 0.85) / 1.2);          // 0 night .. 1 day
  const cloud = new THREE.Color(grey).multiplyScalar(0.10 + 0.9 * day), wash = c => c.lerp(cloud, amt);
  return {
    top: wash(mixHex(p[1], q[1], t)), horizon: wash(mixHex(p[2], q[2], t)),
    sun: mixHex(p[3], q[3], t).lerp(new THREE.Color(0xffffff), amt * 0.4 * day), sunI: lerp(p[4], q[4]) * (sunK + (1 - sunK) * 0.75 * (1 - day)),     // moonlight survives the weather, or nothing reads
    hemiSky: mixHex(p[5], q[5], t), hemiGround: mixHex(p[6], q[6], t), hemiI: lerp(p[7], q[7]) * hemiK,
    near, far, day, overcast: amt,
  };
}
/** Flat colour for windows and set code (ctx.skyColor). */
export function skyColorAt(hour, weather) { const l = lightAt(hour, weather); return l.horizon.lerp(l.top, 0.45).getHex(); }

const DOME_V = `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const DOME_F = `
uniform vec3 uTop, uHor, uSun, uSunDir, uMoonDir; uniform float uStars, uDisc, uTime, uIndoor, uCloud, uDay, uWind, uBow, uFlash, uAurora, uMeteor, uEclipse; varying vec3 vDir;
float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(vec3(i, 1.)), hash(vec3(i + vec2(1, 0), 1.)), f.x), mix(hash(vec3(i + vec2(0, 1), 1.)), hash(vec3(i + vec2(1, 1), 1.)), f.x), f.y); }
void main(){
  vec3 d = normalize(vDir);
  vec3 c = mix(uHor, uTop, smoothstep(-.02, .42, d.y));
  if (uAurora > .01) { float w = d.x * 5. + sin(d.x * 9. + uTime * .16) * .5, band = smoothstep(.12, .2, d.y) * smoothstep(.62, .2, d.y + .1 * sin(w * 1.7 + uTime * .2)); c += mix(vec3(.12, .75, .5), vec3(.5, .25, .75), smoothstep(.2, .5, d.y)) * band * (.45 + .55 * noise(vec2(w * 3., uTime * .22))) * uAurora; }
  if (uMeteor > .01) for (int i = 0; i < 3; i++) { float k = float(i), n = floor(uTime * .4 + k * .33), f = fract(uTime * .4 + k * .33), hx = hash(vec3(n, k, 2.)), hy = hash(vec3(n, k, 5.)); vec2 q = d.xy - vec2(hx * 1.1 - .3 - f * .5, .3 + hy * .25 - f * .16), dir = normalize(vec2(-.5, -.16)); float al = -dot(q, dir), ac = abs(q.x * dir.y - q.y * dir.x); c += vec3(1., .95, .8) * step(0., al) * smoothstep(.16, 0., al) * smoothstep(.0035, .001, ac) * step(d.z, 0.) * uMeteor * (1. - f); }
  float s = dot(d, uSunDir);
  c += uSun * uDisc * (smoothstep(.9975, .9982, s) * .8 + pow(max(s, 0.0), 60.0) * .22);
  if (uStars > .01) {
    vec3 g = d * 95.0, id = floor(g); float h = hash(id);
    float r = length(fract(g) - .5);
    c += vec3(.95, .92, .8) * step(.982, h) * smoothstep(.22, .05, r) * uStars * (.65 + .35 * sin(uTime * (1.0 + h * 2.0) + h * 400.0)) * smoothstep(-.02, .12, d.y);
    float m = dot(d, uMoonDir);
    c = mix(c, vec3(.95, .9, .74), smoothstep(.9980, .9983, m) * uStars);
    c += vec3(.35, .38, .5) * pow(max(m, 0.0), 220.0) * .35 * uStars;
  }
  if (uEclipse > .01) { c = mix(c, c * .28, uEclipse); c += vec3(1., .9, .7) * (smoothstep(.9950, .9975, s) * .9) * uEclipse; c = mix(c, vec3(.02), smoothstep(.9976, .9980, s) * uEclipse); }
  if (uBow > .01) { float a = acos(clamp(dot(d, normalize(vec3(uSunDir.x > 0. ? -.35 : .35, -.12, -1.))), -1., 1.)), t = (a - .44) / .055; if (t > 0. && t < 1. && d.y > 0.) { t = floor(t * 6.) / 6.; c = mix(c, .5 + .5 * cos(6.2832 * (vec3(.0, .33, .67) + .78 * (1. - t))), uBow * .42); } }
  if (uCloud > .02 && d.y > .015) {        // flat paper clouds that drift with the wind
    vec2 p = d.xz / (d.y + .22) * 1.15 + vec2(uTime * (.006 + .03 * uWind), 0.); float n = noise(p * 1.6) * .62 + noise(p * 3.7) * .28 + noise(p * 8.) * .1, e = mix(.78, .3, uCloud);
    float body = smoothstep(e, e + .035, n), top = smoothstep(e + .1, e + .13, n); vec3 lit = mix(mix(uTop, uHor, .5) * 1.25, mix(uHor, vec3(1.), .62), uDay * (1. - uCloud * .45));
    c = mix(c, mix(lit, lit * mix(.9, .8, uCloud), top), body * smoothstep(.015, .1, d.y) * mix(.75, .5, uCloud));
  }
  c += vec3(.75, .78, .95) * uFlash * smoothstep(-.1, .5, d.y);
  gl_FragColor = vec4(mix(c, vec3(.026, .024, .032) + dot(uHor, vec3(.3, .59, .11)) * .035, uIndoor), 1.0);
}`;

export function makeSky(scene) {
  const fog = scene.fog = new THREE.Fog(0xffffff, 20, 60);
  const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
  sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 10, bottom: -10, near: 1, far: 46 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  const u = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uIndoor: { value: 0 },
    uSunDir: { value: new THREE.Vector3() }, uMoonDir: { value: new THREE.Vector3(-0.3, 0.13, -1).normalize() }, uStars: { value: 0 }, uDisc: { value: 1 }, uTime: { value: 0 },
    ...Object.fromEntries(['uCloud', 'uDay', 'uWind', 'uBow', 'uFlash', 'uAurora', 'uMeteor', 'uEclipse'].map(k => [k, { value: 0 }])) };
  const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(120, 4),
    new THREE.ShaderMaterial({ uniforms: u, vertexShader: DOME_V, fragmentShader: DOME_F, side: THREE.BackSide, depthWrite: false, fog: false }));
  dome.frustumCulled = false; dome.renderOrder = -10;

  // One buffer of drops, moved entirely in the vertex shader. Rain draws streaks, snow draws dots.
  const N = 900, rp = new Float32Array(N * 6), re = new Float32Array(N * 2), sp = new Float32Array(N * 3);
  const r = k => { const x = Math.sin(k * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };   // fixed scatter, no Math.random
  for (let i = 0; i < N; i++) {
    const p = [(r(i) - 0.5) * 30, r(i + 4001) * 11, (r(i + 9001) - 0.6) * 20];
    sp.set(p, i * 3); rp.set(p, i * 6); rp.set(p, i * 6 + 3); re[i * 2 + 1] = 1;
  }
  const pu = { uT: { value: 0 }, uC: { value: new THREE.Color() }, uW: { value: 0 } };
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('e', new THREE.BufferAttribute(re, 1));
  const rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ uniforms: pu, transparent: true, depthWrite: false,
    vertexShader: `attribute float e; uniform float uT, uW; void main(){ vec3 p = position; float h = mod(p.y - uT * 11.0, 11.0); p.y = h + e * .42; p.x += (e * .42 + h) * (.1 + uW * .55); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, .34); }` }));
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const snow = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: { ...pu, uS: { value: 60 } }, transparent: true, depthWrite: false,
    vertexShader: `uniform float uT, uS, uW; void main(){ vec3 p = position; float k = position.x * 7.0; p.y = mod(p.y - uT * (.75 + .35 * sin(k)), 11.0); p.x += sin(uT * .7 + k) * .35; p.x = mod(p.x - uT * uW * 3. + 15., 30.) - 15.; vec4 v = modelViewMatrix * vec4(p, 1.0); gl_PointSize = uS * (1.0 + .5 * sin(k * 3.0)) / -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform vec3 uC; void main(){ if (abs(gl_PointCoord.x - .5) + abs(gl_PointCoord.y - .5) > .5) discard; gl_FragColor = vec4(uC, .92); }` }));
  // What the season lets loose: petals, leaves, fireflies, dust in the heat. Flat diamonds again, few of them.
  const fu = { uT: pu.uT, uW: pu.uW, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uFly: { value: 0 }, uSize: { value: 90 } };
  const drift = new THREE.Points(sg.clone(), new THREE.ShaderMaterial({ uniforms: fu, transparent: true, depthWrite: false,
    vertexShader: `uniform float uT, uW, uFly, uSize; varying float vK; varying float vG; void main(){ vec3 p = position; float k = position.x * 7.0 + position.z * 3.0; vK = fract(sin(k) * 43.7);
      if (uFly > .5) { p.y = .3 + mod(p.y, 2.2) + sin(uT * .5 + k) * .3; p.x += sin(uT * .31 + k * 2.) * .8; p.z += cos(uT * .27 + k) * .6; vG = smoothstep(.2, 1., sin(uT * 1.3 + k * 5.)); }
      else { float h = mod(p.y - uT * (.5 + .3 * vK), 9.); p.y = h + sin(uT * 1.6 + k) * .1; p.x = mod(p.x - uT * (.25 + uW * 3.2) + sin(uT * 1.1 + k) * .4 + 15., 30.) - 15.; vG = .55 + .45 * abs(sin(uT * 2.4 + k)); }
      vec4 v = modelViewMatrix * vec4(p, 1.0); gl_PointSize = uSize * (uFly > .5 ? .55 : .7 + .6 * vG) / -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform vec3 uA, uB; uniform float uFly; varying float vK, vG; void main(){ vec2 q = abs(gl_PointCoord - .5); if (q.x * (uFly > .5 ? 1. : 1. + vK) + q.y > .5) discard; gl_FragColor = vec4(mix(uA, uB, vK) * (uFly > .5 ? 1. : .75 + .3 * vG), uFly > .5 ? vG : .95); }` }));
  rain.frustumCulled = snow.frustumCulled = drift.frustumCulled = false; rain.visible = snow.visible = drift.visible = false;
  let storm = false, base = null, inside = false;
  scene.add(dome, hemi, sun, sun.target, rain, snow, drift);

  return {
    sun, fog, snowMat: snow.material,
    /** Returns the light description, so the director can grade point lights with it. */
    set({ hour, weather, indoor, wx = {}, phase = {}, season = 1, show = null }) {
      const l = lightAt(hour, weather), h = ((hour % 24) + 24) % 24;
      u.uTop.value.copy(l.top); u.uHor.value.copy(l.horizon); u.uSun.value.copy(l.sun);
      u.uStars.value = Math.max(0, 1 - l.day * 5) * (1 - Math.min(1, l.overcast * 1.4));
      u.uDisc.value = l.day * (1 - l.overcast);
      u.uIndoor.value = indoor ? 1 : 0;
      // The visible sun crosses the backdrop left to right; the key light stays in front of the
      // subjects, because this is television. Its height and side still follow the hour.
      const k = Math.min(1, Math.max(0, (h - 6) / 13)), arc = Math.sin(k * Math.PI), isDay = h >= 6 && h < 19;
      u.uSunDir.value.set((k - 0.5) * 1.5, 0.06 + arc * 0.5, -1).normalize();
      const side = isDay ? (k - 0.5) * -13 : 6;
      if (indoor) sun.position.set(4 + side * 0.2, 8.5, 7.5);
      else sun.position.set(Math.abs(side) < 2.5 ? 2.5 : side, isDay ? 5 + arc * 7 : 9, 7.5);
      sun.position.multiplyScalar(1.5);
      sun.color.copy(l.sun); hemi.color.copy(l.hemiSky); hemi.groundColor.copy(l.hemiGround);
      const nightRoom = indoor ? 1 - l.day : 0; if (nightRoom) { hemi.color.lerp(new THREE.Color(0xb9a8a8), 0.45 * nightRoom); hemi.groundColor.lerp(new THREE.Color(0x5a4238), 0.4 * nightRoom); }
      sun.intensity = l.sunI * (indoor ? 0.92 - 0.42 * nightRoom : 1);
      hemi.intensity = l.hemiI * (indoor ? 1 - 0.28 * nightRoom : 1.55 - 0.55 * l.day) + (indoor ? l.overcast * 0.25 : 0);
      fog.color.copy(l.horizon); fog.near = indoor ? 40 : l.near; fog.far = indoor ? 120 : l.far;
      const wind = wx.wind ?? 0.2, fall = wx.precip ?? 0.6, clearNight = l.day < 0.15 && weather === 'clear';
      rain.visible = !indoor && weather === 'rain'; snow.visible = !indoor && weather === 'snow';
      rg.setDrawRange(0, 2 * Math.round(N * (0.25 + 0.75 * fall))); sg.setDrawRange(0, Math.round(N * (0.25 + 0.75 * fall)));
      u.uCloud.value = show ? 0 : wx.cloud ?? (weather === 'clear' ? 0.15 : 0.8); u.uDay.value = l.day; u.uWind.value = pu.uW.value = wind; u.uBow.value = !indoor && wx.rainbow ? 1 : 0;
      u.uAurora.value = show === 'aurora' ? 1 : 0; u.uMeteor.value = show === 'meteors' ? 1 : 0; u.uEclipse.value = show === 'eclipse' ? 1 : 0;
      if (show && show !== 'eclipse') u.uStars.value = 1;
      if (show === 'eclipse') { u.uSunDir.value.set(0.25, 0.3, -1).normalize(); sun.intensity *= 0.3; hemi.intensity *= 0.55; }
      // Petals in spring, leaves in autumn, fireflies on clear summer nights, dust in the heat: [count, colour, colour, glows?]
      const [n, a, b, fly] = indoor || rain.visible || snow.visible ? [0] : (phase.blossom ?? 0) > 0.35 && l.day > 0.2 ? [40 + 110 * phase.blossom, 0xf4c6cf, 0xfbeee6] : (phase.autumn ?? 0) > 0.3 && l.day > 0.1 ? [30 + 110 * phase.autumn * (0.4 + wind), 0xc8743a, 0xd9a441]
        : season === 2 && clearNight ? [70, 0xf4e08a, 0xd8e87a, 1] : (phase.heat ?? 0) > 0.5 && l.day > 0.4 ? [50, 0xfff0c8, 0xf6e2b0] : [0];
      drift.visible = n > 0; if (n) { drift.geometry.setDrawRange(0, Math.round(n)); fu.uA.value.setHex(a); fu.uB.value.setHex(b); fu.uFly.value = fly ? 1 : 0; fu.uSize.value = a === 0xfff0c8 ? 28 : 85; }
      storm = !!wx.storm; inside = indoor; base = [sun.intensity, hemi.intensity]; u.uFlash.value = 0;
      pu.uC.value.copy(l.horizon).lerp(new THREE.Color(0xffffff), weather === 'snow' ? 0.75 : 0.5);
      return l;
    },
    update(t, camera) {
      u.uTime.value = pu.uT.value = t; dome.position.copy(camera.position);
      if (storm && base) { const f = this.flash(t), k = inside ? 0.5 : 1; u.uFlash.value = f * 0.8; sun.intensity = base[0] * (1 + f * 1.2 * k); hemi.intensity = base[1] * (1 + f * 1.6 * k); }
    },
    /** Lightning, 0-1: a double flicker about every eleven seconds. */
    flash(t) { const n = Math.floor(t / 11), at = Math.abs(Math.sin(n * 91.7)) * 8 + 1.5, d = t - n * 11 - at; return d < 0 || d > 0.6 ? 0 : Math.max(0, 1 - d * 8, d > 0.18 ? 0.8 - (d - 0.18) * 3 : 0); },
  };
}
