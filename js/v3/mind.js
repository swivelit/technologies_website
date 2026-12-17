/* Swivel "mind": a 3D particle brain whose neurons fire in node-to-node cascades.
   Drag to orbit it, click to fire a thought. On scroll it dissolves into six 3D
   product objects on a carousel you can spin. Raw WebGL2, no dependencies. */

const VS = `#version 300 es
in vec3 aA; in vec3 aB; in float aG; in float aN; in float aR; in float aS; in float aL;
uniform mat3 uRot; uniform vec2 uOff; uniform float uScale, uLobe, uMorph, uIntro, uTime, uAspect, uFocal, uDist, uSize;
uniform vec3 uRing[6]; uniform vec3 uCol[6]; uniform float uHot[6];
uniform vec4 uAct[120]; uniform vec3 uMouse;
out vec3 vC;
mat2 r2(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
void main(){
  int g = int(aG + .5);
  int n = int(aN + .5);
  float act = uAct[n >> 2][n & 3] * aR;

  vec3 pa = uRot * aA * uScale + vec3(uOff, 0.);
  pa *= 1. + (1. - uIntro) * (1.6 + aS * 3.2);

  vec3 b = aB;
  float ph = fract(uTime * .63);   // ~38 bpm-feel pulse, 40% slower than before
  float beat = exp(-pow((ph - .06) / .045, 2.)) + .65 * exp(-pow((ph - .27) / .05, 2.));   // lub-dub
  float halo = g == 0 && length(aB) > .44 ? 1. : 0.;
  if (g == 0) { float r = length(b); b *= 1. + beat * (r < .3 ? .22 : .1) + halo * (.12 + beat * .3) + .012 * sin(r * 40. - uTime * 6.); }
  if (g == 4) b.xy = r2(uTime * .5) * b.xy;
  if (g == 3) b *= 1. + .035 * sin(uTime * 1.6);
  float yaw = (g == 0 ? uTime * .35 : sin(uTime * .45 + float(g) * 1.3) * .6) + uHot[g] * sin(uTime * 2.) * .2;
  b.xz = r2(yaw) * b.xz;
  b.yz = r2(-.22) * b.yz;
  vec3 pb = uRing[g] + b * uLobe * (1. + uHot[g] * .3);

  float m = smoothstep(0., 1., clamp((uMorph - aS * .3) / .7, 0., 1.));
  vec3 p = mix(pa, pb, m);
  float burst = sin(m * 3.14159);
  p += normalize(aA + vec3(1e-3)) * burst * (.22 + aS * .55) * min(1., uScale * 1.4);
  p.z += burst * (aS - .35) * 1.1;
  p += .005 * (1. - m * .7) * vec3(sin(uTime * 1.3 + aS * 40.), cos(uTime * 1.1 + aS * 31.), sin(uTime * .9 + aS * 17.));

  vec2 d = p.xy - uMouse.xy;
  float md = exp(-dot(d, d) * 14.) * uMouse.z;
  p.xy += normalize(d + 1e-4) * md * .07;

  float fog = mix(.2, 1., smoothstep(-2.4, 1.1, p.z));
  float near = smoothstep(-.7, .55, (uRot * aA).z);          // far side of the brain recedes, folds on the near side pop
  fog *= mix(mix(.18, 1., near), 1., m);
  vec3 base = mix(vec3(.58, .68, 1.), uCol[g], m * .95);
  vec3 fire = mix(vec3(.8, .95, 1.), uCol[g] * 1.25 + .2, m);
  vC = (base * mix(aL, 1., m) * (.5 + .3 * aS + m * (.08 + uHot[g] * .2)) + fire * (act * 1.7 + md * .8)) * fog;
  if (g == 0) { vC += uCol[0] * m * beat * (.35 + uHot[0] * .35) * fog; vC *= 1. - halo * m * (.55 - beat * .35); }

  float z = uDist - p.z;
  gl_Position = vec4(p.x * uFocal / uAspect, p.y * uFocal, 0., z);
  gl_PointSize = uSize * (1. + act * 1.1 + md * .8 + m * .15) / z;
}`;

const FS = `#version 300 es
precision mediump float;
in vec3 vC; out vec4 o;
void main(){
  vec2 q = gl_PointCoord - .5; float d = dot(q, q) * 4.;
  if (d > 1.) discard;
  o = vec4(vC * pow(1. - d, 1.7), 1.);
}`;

// product order: Swico, Good One, Grab Basket, Manas, Business Assistant, Defect Detector
const COLS = ['#8a7dff', '#ff6b2c', '#ff4d5e', '#ff78b9', '#2fd4bd', '#ffb224'];

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- six product objects, each roughly within ±0.5 ---------- */
function makeShapes(R) {
  const pick = (w) => { const tot = w.reduce((a, b) => a + b, 0); let s = 0; const r = R() * tot; for (let i = 0; i < w.length; i++) { s += w[i]; if (r <= s) return i; } return w.length - 1; };
  const tube = (x, y, z, rad) => { const a = R() * 6.283, r = rad * (0.7 + 0.3 * R()); return [x + Math.cos(a) * r * (R() < 0.5 ? 1 : 0.6), y + Math.sin(a) * r, z + Math.cos(a + 1.57) * r]; };

  // Swico: particle orb with a heartbeat (shell, bright core, pulse halo)
  const orb = () => {
    const k = pick([62, 20, 18]);
    const u = R() * 2 - 1, a = R() * 6.283, q = Math.sqrt(1 - u * u);
    const r = k === 0 ? 0.4 + (R() - 0.5) * 0.02 : k === 1 ? 0.17 * Math.cbrt(R()) : 0.46 + R() * 0.04;  // shell, core, pulse halo
    return [q * Math.cos(a) * r, u * r, q * Math.sin(a) * r];
  };

  // Good One: price tag with string
  const inTag = (x, y) => {
    if (x < -0.42 || x > 0.5 || Math.abs(y) > 0.27) return false;
    if (x > 0.22 && Math.abs(y) > (0.27 * (0.5 - x)) / 0.28) return false;
    if ((x - 0.32) ** 2 + y * y < 0.055 ** 2) return false;
    if (x < -0.36 && Math.abs(y) > 0.21 && (x + 0.36) ** 2 + (Math.abs(y) - 0.21) ** 2 > 0.06 ** 2) return false;
    return true;
  };
  const tag = () => {
    if (R() < 0.16) {
      const t = R(), u = 1 - t;
      const bx = u ** 3 * 0.32 + 3 * u * u * t * 0.6 + 3 * u * t * t * 0.62 + t ** 3 * 0.18;
      const by = 3 * u * u * t * 0.05 + 3 * u * t * t * 0.48 + t ** 3 * 0.42;
      return tube(bx - 0.04, by, 0.02, 0.012);
    }
    for (;;) {
      const x = -0.42 + R() * 0.92, y = (R() * 2 - 1) * 0.27;
      if (!inTag(x, y)) continue;
      const edge = !inTag(x + 0.03, y) || !inTag(x - 0.03, y) || !inTag(x, y + 0.03) || !inTag(x, y - 0.03);
      if (!edge && R() < 0.45) continue;
      return [x - 0.04, y, edge ? (R() * 2 - 1) * 0.04 : R() < 0.5 ? -0.04 : 0.04];
    }
  };

  // Grab Basket: woven basket with handle
  const basket = () => {
    const k = pick([55, 12, 13, 20]);
    if (k === 0) {
      for (;;) {
        const a = R() * 6.283, t = R(), y = -0.28 + t * 0.4, r = 0.3 + t * 0.16;
        const ua = ((a / 6.283) * 18) % 1, uy = (t * 6) % 1;
        if (ua < 0.28 || uy < 0.3) return [Math.cos(a) * r, y, Math.sin(a) * r];
      }
    }
    if (k === 1) { const a = R() * 6.283; return tube(Math.cos(a) * 0.46, 0.12, Math.sin(a) * 0.46, 0.028); }
    if (k === 2) { for (;;) { const x = (R() * 2 - 1) * 0.3, z = (R() * 2 - 1) * 0.3; if (x * x + z * z < 0.09 && (Math.abs((x * 10) % 1) < 0.35 || Math.abs((z * 10) % 1) < 0.35)) return [x, -0.28, z]; } }
    const a = R() * Math.PI; return tube(Math.cos(a) * 0.44, 0.12 + Math.sin(a) * 0.36, 0, 0.026);
  };

  // Manas: lotus
  const petals = [];
  for (let i = 0; i < 8; i++) petals.push({ yaw: (i / 8) * 6.283, tilt: 0.42, len: 0.46, w: 0.15 });
  for (let i = 0; i < 6; i++) petals.push({ yaw: (i / 6) * 6.283 + 0.4, tilt: 0.95, len: 0.36, w: 0.12 });
  for (let i = 0; i < 4; i++) petals.push({ yaw: (i / 4) * 6.283 + 0.8, tilt: 1.3, len: 0.24, w: 0.09 });
  const pw = petals.map((q) => q.len * q.w);
  const lotus = () => {
    if (R() < 0.06) { const a = R() * 6.283, r = 0.07 * Math.sqrt(R()); return [Math.cos(a) * r, -0.08 + R() * 0.05, Math.sin(a) * r]; }
    for (;;) {
      const p = petals[pick(pw)];
      const u = R(), v = R() * 2 - 1;
      const edge = Math.abs(v) > 0.86;
      if (!edge && R() < 0.35) continue;
      const w = p.w * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.05)), 0.75);
      const along = u * p.len, across = v * w, lift = u * u * 0.12 + v * v * 0.05;
      const ct = Math.cos(p.tilt), st = Math.sin(p.tilt);
      const r0 = along * ct - lift * st, y0 = along * st + lift * ct;
      const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
      return [r0 * cy - across * sy, y0 - 0.14, r0 * sy + across * cy];
    }
  };

  // Business Assistant: gear
  const gr = (a) => 0.39 + 0.085 * Math.min(1, Math.max(0, Math.cos(a * 10) * 2.2 + 0.5));
  const inGear = (x, y) => {
    const r = Math.hypot(x, y), a = Math.atan2(y, x);
    if (r > gr(a) || r < 0.13) return false;
    for (let k = 0; k < 5; k++) { const b = (k / 5) * 6.283; if ((x - Math.cos(b) * 0.265) ** 2 + (y - Math.sin(b) * 0.265) ** 2 < 0.058 ** 2) return false; }
    return true;
  };
  const gear = () => {
    if (R() < 0.3) { const a = R() * 6.283, r = R() < 0.75 ? gr(a) : 0.13; return [Math.cos(a) * r, Math.sin(a) * r, (R() * 2 - 1) * 0.075]; }
    for (;;) { const x = (R() * 2 - 1) * 0.48, y = (R() * 2 - 1) * 0.48; if (inGear(x, y)) return [x, y, R() < 0.5 ? -0.075 : 0.075]; }
  };

  // Defect Detector: magnifier with a check mark
  const cx = -0.08, cy = 0.1;
  const mag = () => {
    const k = pick([36, 24, 22, 18]);
    if (k === 0) { const a = R() * 6.283; return tube(cx + Math.cos(a) * 0.3, cy + Math.sin(a) * 0.3, 0, 0.042); }
    if (k === 1) { const d = 0.3 + R() * 0.34; return tube(cx + d * 0.7071, cy - d * 0.7071, 0, 0.05); }
    if (k === 2) {
      const t = R(), seg = t < 0.35;
      const [x0, y0, x1, y1] = seg ? [-0.2, 0.1, -0.11, 0.0] : [-0.11, 0.0, 0.07, 0.22];
      const s = seg ? t / 0.35 : (t - 0.35) / 0.65;
      return tube(x0 + (x1 - x0) * s, y0 + (y1 - y0) * s, 0, 0.026);
    }
    const a = R() * 6.283, r = 0.27 * Math.sqrt(R()); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, (R() * 2 - 1) * 0.01];
  };
  return [orb, tag, basket, lotus, gear, mag];
}


/* ---------- anatomical brain: SDF lobes + noise-folded gyri ---------- */
function perlinFactory(R) {
  const perm = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  const P = new Uint8Array(512); for (let i = 0; i < 512; i++) P[i] = perm[i & 255];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10), lerp = (a, b, t) => a + (b - a) * t;
  const grad = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
  return (x, y, z) => {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z, B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
    return lerp(lerp(lerp(grad(P[AA], x, y, z), grad(P[BA], x - 1, y, z), u), lerp(grad(P[AB], x, y - 1, z), grad(P[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(grad(P[AA + 1], x, y, z - 1), grad(P[BA + 1], x - 1, y, z - 1), u), lerp(grad(P[AB + 1], x, y - 1, z - 1), grad(P[BB + 1], x - 1, y - 1, z - 1), u), v), w);
  };
}
const ell = (px, py, pz, cx, cy, cz, rx, ry, rz) => {
  const x = px - cx, y = py - cy, z = pz - cz;
  const k0 = Math.hypot(x / rx, y / ry, z / rz), k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

// one hemisphere (s = ±1); z is front, y is up
const LOBES = [
  [0.37, 0.05, -0.05, 0.4, 0.5, 0.88],   // main cerebral mass
  [0.34, 0.0, 0.45, 0.37, 0.45, 0.52],   // frontal lobe
  [0.31, -0.02, -0.62, 0.3, 0.33, 0.42], // occipital lobe
  [0.42, -0.3, 0.0, 0.23, 0.19, 0.62],   // temporal lobe
];
function hemi(x, y, z, s) {
  const L = LOBES;
  let up = smin(smin(ell(x, y, z, s * L[0][0], L[0][1], L[0][2], L[0][3], L[0][4], L[0][5]), ell(x, y, z, s * L[1][0], L[1][1], L[1][2], L[1][3], L[1][4], L[1][5]), 0.14),
    ell(x, y, z, s * L[2][0], L[2][1], L[2][2], L[2][3], L[2][4], L[2][5]), 0.14);
  up = Math.max(up, -(y + 0.2));                         // flat underside of frontal/occipital
  const tp = ell(x, y, z, s * L[3][0], L[3][1], L[3][2], L[3][3], L[3][4], L[3][5]);
  // Sylvian fissure: a sharp seam at the front, blending smoothly into the parietal/occipital at the back
  const k = 0.02 + 0.22 * Math.min(1, Math.max(0, (-z + 0.05) / 0.45));
  const d = Math.max(smin(up, tp, k), 0.022 - s * x);   // medial wall -> longitudinal fissure
  return [d, up, tp];
}

function brainSampler(R) {
  const noise = perlinFactory(R);
  const fold = (x, y, z) => {
    const f = 4.1;
    const wx = noise(x * 1.7 + 11, y * 1.7, z * 1.7) * 0.55, wy = noise(x * 1.7, y * 1.7 + 23, z * 1.7) * 0.55, wz = noise(x * 1.7, y * 1.7, z * 1.7 + 37) * 0.55;
    return noise((x + wx) * f, (y + wy) * f, (z + wz) * f) + 0.35 * noise(x * f * 2.1, y * f * 2.1, z * f * 2.1);
  };
  const gauss = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.2831853 * R());
  const dir = () => { let x, y, z, l; do { x = gauss(); y = gauss(); z = gauss(); l = Math.hypot(x, y, z); } while (l < 1e-6); return [x / l, y / l, z / l]; };
  const LW = [45, 20, 12, 23];

  function cerebrum() {
    for (;;) {
      const s = R() < 0.5 ? -1 : 1;
      let r = R() * 100, k = 0; while (r > LW[k]) { r -= LW[k]; k++; }
      const L = LOBES[k], [dx, dy, dz] = dir();
      let x = s * L[0] + dx * L[3], y = L[1] + dy * L[4], z = L[2] + dz * L[5];
      if (Math.abs(fold(x, y, z)) < 0.05) continue;       // cheap early reject (folds vary slowly)
      let g = [0, 0, 0], d = 0;
      for (let it = 0; it < 3; it++) {                    // project onto the hemisphere surface
        const e = 0.002;
        d = hemi(x, y, z, s)[0];
        g = [(hemi(x + e, y, z, s)[0] - hemi(x - e, y, z, s)[0]) / (2 * e), (hemi(x, y + e, z, s)[0] - hemi(x, y - e, z, s)[0]) / (2 * e), (hemi(x, y, z + e, s)[0] - hemi(x, y, z - e, s)[0]) / (2 * e)];
        const gg = g[0] * g[0] + g[1] * g[1] + g[2] * g[2] || 1;
        x -= (d * g[0]) / gg; y -= (d * g[1]) / gg; z -= (d * g[2]) / gg;
      }
      const [dd, up, tp] = hemi(x, y, z, s);
      if (Math.abs(dd) > 0.01) continue;
      const gl = Math.hypot(g[0], g[1], g[2]) || 1, nx = g[0] / gl, ny = g[1] / gl, nz = g[2] / gl;
      let lum = 1;
      const medial = s * x < 0.03;
      if (medial) { if (R() < 0.75) continue; lum = 0.35; }
      if (Math.abs(up - tp) < 0.035 && z > -0.05 && !medial) { if (R() < 0.8) continue; lum = 0.3; }            // Sylvian fissure
      if (!medial && y > -0.16 && Math.abs(z - (0.06 - 0.32 * (y - 0.5))) < 0.022) { if (R() < 0.75) continue; lum = 0.4; } // central sulcus
      const f = fold(x, y, z), a = Math.abs(f);
      if (a < 0.075) continue;                            // sulci: dark channels between gyri
      const crown = Math.min(1, (a - 0.075) / 0.22);      // 0 at the gyrus edge, 1 on its crown
      const sink = 0.05 * (1 - crown);
      lum *= 0.5 + 0.5 * crown;
      return [x - nx * sink, y - ny * sink + 0.1, z - nz * sink, lum];
    }
  }
  function cerebellum() {
    for (;;) {
      const [dx, dy, dz] = dir();
      if (dy > 0.55) continue;                            // top is hidden under the occipital lobe
      const x = dx * 0.46, y = -0.42 + dy * 0.19, z = -0.6 + dz * 0.3;
      const band = (y + 0.035 * Math.sin(x * 7) + 0.02 * Math.sin(z * 9)) * 52;
      if (band - Math.floor(band) < 0.38) continue;       // folia
      if (Math.abs(x) < 0.035 && R() < 0.7) continue;     // vermis
      return [x, y + 0.1, z, 0.7];
    }
  }
  function stem() {
    const t = R(), a = R() * 6.283;
    const r = (0.115 - 0.05 * t) * (t < 0.25 ? 1 + 0.25 * Math.sin((t / 0.25) * Math.PI) : 1);
    const cx = 0, cy = -0.3 - t * 0.46, cz = -0.2 - t * 0.12;
    return [cx + Math.cos(a) * r, cy + 0.1, cz + Math.sin(a) * r * 0.85, 0.55];
  }
  return () => { const r = R(); return r < 0.89 ? cerebrum() : r < 0.975 ? cerebellum() : stem(); };
}

function buildBrain(N, M) {
  const R = rng(11);
  const gauss = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.2831853 * R());
  const dir = () => { let x, y, z, l; do { x = gauss(); y = gauss(); z = gauss(); l = Math.hypot(x, y, z); } while (l < 1e-6); return [x / l, y / l, z / l]; };
  const shapes = makeShapes(rng(5));
  const pos = new Float32Array(N * 3), tgt = new Float32Array(N * 3), grp = new Float32Array(N), seed = new Float32Array(N);

  const sample = brainSampler(rng(17));
  const lum = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const [x, y, z, l] = sample();
    lum[i] = l;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    const g = i % 6;
    const p = shapes[g]();
    tgt[i * 3] = p[0]; tgt[i * 3 + 1] = p[1]; tgt[i * 3 + 2] = p[2];
    grp[i] = g; seed[i] = R();
  }

  const nIdx = new Int32Array(M);
  for (let j = 0; j < M; j++) nIdx[j] = Math.floor(R() * N);
  const neu = new Float32Array(M * 3);
  for (let j = 0; j < M; j++) for (let k = 0; k < 3; k++) neu[j * 3 + k] = pos[nIdx[j] * 3 + k];
  const aN = new Float32Array(N), aR = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
    let best = 1e9, bj = 0;
    for (let j = 0; j < M; j++) {
      const dx = px - neu[j * 3], dy = py - neu[j * 3 + 1], dz = pz - neu[j * 3 + 2];
      const d = dx * dx + dy * dy + dz * dz;
      if (d < best) { best = d; bj = j; }
    }
    aN[i] = bj; aR[i] = Math.exp(-best / (2 * 0.055 * 0.055));
  }
  const nb = [];
  for (let j = 0; j < M; j++) {
    const d = [];
    for (let k = 0; k < M; k++) if (k !== j) {
      const dx = neu[j * 3] - neu[k * 3], dy = neu[j * 3 + 1] - neu[k * 3 + 1], dz = neu[j * 3 + 2] - neu[k * 3 + 2];
      d.push([dx * dx + dy * dy + dz * dz, k]);
    }
    d.sort((a, b) => a[0] - b[0]);
    nb.push(d.slice(0, 6).map((e) => e[1]));
  }
  return { pos, tgt, grp, seed, lum, aN, aR, neu, nb };
}

function hex(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }

export function startMind({ canvas, hero, split, stage, labels, onFront, onGo, onFire, reduce, onFail }) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) { onFail(); return null; }

  const small = matchMedia('(max-width: 860px)').matches || (navigator.hardwareConcurrency || 8) <= 4;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const N = small ? 20000 : 46000, M = 480;
  let B = null;

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  try {
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (e) { console.warn('[mind]', e); onFail(); return null; }
  gl.useProgram(prog);

  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const attr = (name, data, size) => { const loc = gl.getAttribLocation(prog, name); if (loc < 0) return; const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); };
  const upload = () => { attr('aA', B.pos, 3); attr('aB', B.tgt, 3); attr('aG', B.grp, 1); attr('aN', B.aN, 1); attr('aR', B.aR, 1); attr('aS', B.seed, 1); attr('aL', B.lum, 1); };

  const U = {}; ['uRot', 'uOff', 'uScale', 'uLobe', 'uMorph', 'uIntro', 'uTime', 'uAspect', 'uFocal', 'uDist', 'uSize', 'uRing', 'uCol', 'uHot', 'uAct', 'uMouse'].forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));
  gl.uniform3fv(U.uCol, COLS.flatMap(hex));
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST);

  const F = 1.9, D = 3.4, STEP = Math.PI / 3;
  let W = 0, H = 0, dpr = 1, aspect = 1, halfW = 1, halfH = 1, lobe = 0.6, Rx = 1.8, Rz = 1.3, Zc = 0.45, Cy = 0;
  function layout() {
    const nw = canvas.clientWidth, nh = canvas.clientHeight;
    if (W && nw === W && (nh === H || (coarse && Math.abs(nh - H) < 160))) return;   // ignore URL-bar show/hide
    dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75);
    W = nw; H = nh;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    aspect = W / H; halfH = D / F; halfW = halfH * aspect;
    if (aspect < 0.9) { Rx = halfW * 1.02; Rz = 1.45; Zc = 0.45; Cy = halfH * 0.04; lobe = Math.min(0.5, halfW * 0.56); }
    else if (H < 560) { Rx = Math.min(2.6, halfW * 0.66); Rz = 1.3; Zc = 0.7; Cy = -halfH * 0.1; lobe = 0.5; }   // landscape phones
    else { Rx = Math.min(2.55, halfW * 0.72); Rz = 1.55; Zc = 0.6; Cy = -halfH * 0.06; lobe = 0.6; }
    if (aspect < 0.9 && H < 700) { Cy = halfH * 0.0; lobe *= 0.88; }
    gl.uniform1f(U.uAspect, aspect); gl.uniform1f(U.uFocal, F); gl.uniform1f(U.uDist, D);
    gl.uniform1f(U.uSize, (small ? 7.5 : 11) * dpr * Math.max(0.8, Math.min(1.25, H / 900)));
    gl.uniform1f(U.uLobe, lobe);
  }
  layout();
  addEventListener('resize', layout, { passive: true });

  // --- cascade simulation ---
  const R = rng(99);
  const act = new Float32Array(M), refr = new Float32Array(M);
  let queue = [], now = 0, nextSpont = 0.3;
  function fire(i, depth) {
    if (refr[i] > 0) return;
    act[i] = 1; refr[i] = 1.4;
    if (depth > 16) return;
    const nb = B.nb[i];
    queue.push({ i: nb[Math.floor(R() * nb.length)], t: now + 0.06 + R() * 0.08, d: depth + 1 });
    if (R() < 0.22) queue.push({ i: nb[Math.floor(R() * nb.length)], t: now + 0.08 + R() * 0.1, d: depth + 2 });
  }
  function step(dt) {
    now += dt;
    const k = Math.exp(-dt * 3.4);
    for (let j = 0; j < M; j++) { act[j] *= k; refr[j] -= dt; }
    if (queue.length) {
      const due = queue.filter((e) => e.t <= now); queue = queue.filter((e) => e.t > now);
      due.forEach((e) => fire(e.i, e.d));
    }
    if (now > nextSpont) { fire(Math.floor(R() * M), 0); nextSpont = now + 0.18 + R() * 0.35; }
  }

  // --- view state ---
  let morph = 0, spinScroll = 0, spinDrag = 0, spinVel = 0, intro = reduce ? 1 : 0, visible = true;
  let mx = 0, my = 0, mOn = 0, mTarget = 0, tx = 0, ty = 0;
  let yaw = 0, pitch = -0.26, yawVel = 0, pitchVel = 0, gyX = 0, gyY = 0;
  const rot = new Float32Array(9), ring = new Float32Array(18), hot = new Float32Array(6);
  let front = -1;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function rotation(t) {
    const th = Math.PI / 2 + 0.14 + yaw + (reduce ? 0 : (aspect < 0.9 ? 0.12 : 0.3) * Math.sin(t * 0.16)) + tx * 0.2 + gyX * 0.7;
    const ph = pitch + ty * 0.12 + gyY * 0.35;
    const cy = Math.cos(th), sy = Math.sin(th), cx = Math.cos(ph), sx = Math.sin(ph);
    rot.set([cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy]);
  }
  function offset() {
    const k = 1 - Math.min(1, morph * 1.4);
    if (aspect < 0.9) return [0, halfH * (0.5 * k + 1.6 * Math.sin(morph * Math.PI)), Math.min(0.7, halfW * 0.76) * (0.85 + 0.15 * k)];  // rises clear of the hero text
    const mid = aspect < 1.5;
    return [halfW * (mid ? 0.5 : 0.38) * k, (mid ? 0.25 : 0.05) * k, mid ? 0.78 + 0.22 * (1 - k) : 1.0];
  }
  const v = (x, y, z) => [rot[0] * x + rot[3] * y + rot[6] * z, rot[1] * x + rot[4] * y + rot[7] * z, rot[2] * x + rot[5] * y + rot[8] * z];
  const project = (x, y, z) => { const w = D - z; return [((x * F) / (aspect * w) * 0.5 + 0.5) * W, (1 - ((y * F) / w * 0.5 + 0.5)) * H, D / w]; };
  const spin = () => spinScroll + spinDrag;

  function carousel(t) {
    const s = spin();
    let best = -2;
    for (let g = 0; g < 6; g++) {
      const a = g * STEP - s;
      const c = Math.cos(a);
      ring[g * 3] = Rx * Math.sin(a);
      ring[g * 3 + 1] = Cy - 0.22 * c + 0.04 * Math.sin(t * 0.8 + g);
      ring[g * 3 + 2] = Rz * c - Zc;
      if (c > best) { best = c; front = g; }
      hot[g] += ((c > 0.93 ? 1 : 0) - hot[g]) * 0.08;
    }
    const show = smooth(0.62, 0.9, morph);
    labels.forEach((li) => {
      const g = +li.dataset.g;
      const [px, py, sc] = project(ring[g * 3], ring[g * 3 + 1] + lobe * 0.55, ring[g * 3 + 2]);
      const c = Math.cos(g * STEP - s);
      const o = aspect < 0.9 ? 0 : show * smooth(-0.6, 0.4, c) * (1 - smooth(0.86, 0.97, c));
      li.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) scale(${(sc * 0.85).toFixed(3)})`;
      li.style.opacity = o.toFixed(3);
      li.style.zIndex = Math.round(sc * 100);
      li.style.pointerEvents = o > 0.3 ? 'auto' : 'none';
    });
    onFront(show > 0.5 ? front : -1);
  }

  // --- pointer: orbit the brain, spin the carousel, fire thoughts ---
  let drag = null;
  addEventListener('pointermove', (e) => {
    const nx = (e.clientX / W) * 2 - 1, ny = -((e.clientY / H) * 2 - 1);
    mx = (nx * aspect * D) / F; my = (ny * D) / F; mTarget = e.pointerType === 'mouse' ? 1 : 0;
    tx += (nx - tx) * 0.5; ty += (ny - ty) * 0.5;
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved = drag.moved || Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6;
      if (drag.mode === 'brain') { yawVel = dx * 0.006; pitchVel = dy * 0.004; yaw += yawVel; pitch = Math.max(-0.9, Math.min(0.6, pitch + pitchVel)); }
      else if (drag.mode === 'spin') { const d = -dx * 0.006; spinDrag += d; spinVel = d; }
      drag.x = e.clientX; drag.y = e.clientY;
    }
  }, { passive: true });
  document.addEventListener('pointerleave', () => (mTarget = 0));
  addEventListener('pointerdown', (e) => {
    if (!visible || e.button > 0 || e.target.closest('a,button,input,textarea,label')) return;
    if (!hero.contains(e.target) && !stage.contains(e.target)) return;
    let mode = morph > 0.5 ? 'spin' : 'brain';
    if (mode === 'brain' && coarse) mode = 'tap';
    drag = { mode, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false };
    if (mode !== 'tap') document.documentElement.classList.add('is-dragging');
  });
  const endDrag = (e) => {
    if (!drag || !B) return;
    const d = drag; drag = null;
    document.documentElement.classList.remove('is-dragging');
    if (d.moved || e.type === 'pointercancel') return;
    if (morph > 0.5) {
      let best = 1e9, bg = -1;
      for (let g = 0; g < 6; g++) {
        const [px, py, sc] = project(ring[g * 3], ring[g * 3 + 1], ring[g * 3 + 2]);
        const dd = Math.hypot(px - e.clientX, py - e.clientY);
        if (dd < lobe * sc * H * 0.2 && dd < best) { best = dd; bg = g; }
      }
      if (bg >= 0) onGo(bg);
      return;
    }
    const [ox, oy, sc] = offset();
    let best = 1e9, bj = 0;
    for (let j = 0; j < M; j++) {
      const p = v(B.neu[j * 3], B.neu[j * 3 + 1], B.neu[j * 3 + 2]);
      const dx = p[0] * sc + ox - mx, dy = p[1] * sc + oy - my, dd = dx * dx + dy * dy;
      if (dd < best) { best = dd; bj = j; }
    }
    refr[bj] = 0; fire(bj, 0); onFire?.();
    for (let n = 0; n < 3; n++) { const k = B.nb[bj][n]; refr[k] = 0; queue.push({ i: k, t: now + 0.05, d: 0 }); }
  };
  addEventListener('pointerup', endDrag);
  addEventListener('pointercancel', endDrag);
  addEventListener('keydown', (e) => {
    if (morph < 0.5 || !visible || e.target.closest('input,textarea')) return;
    if (e.key === 'ArrowRight') spinDrag += STEP; else if (e.key === 'ArrowLeft') spinDrag -= STEP;
  });

  function onScroll() {
    const r = split.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
    // dispersal begins with the first scroll out of the hero and completes ~30% into the pinned stage
    const lead = (innerHeight - r.top) / (innerHeight + (r.height - innerHeight) * 0.3);
    morph = smooth(0.04, 1, lead);
    spinScroll = smooth(0.4, 0.97, p) * STEP * 5;
    split.style.setProperty('--head', smooth(0.03, 0.22, p).toFixed(3));
    split.style.setProperty('--focus', smooth(0.3, 0.42, p).toFixed(3));
    // once the sticky stage starts leaving, carry the canvas with it
    canvas.style.transform = r.bottom < innerHeight ? `translate3d(0,${(r.bottom - innerHeight).toFixed(1)}px,0)` : '';
    const vis = r.bottom > 0;
    if (vis !== visible) { visible = vis; canvas.style.opacity = vis ? 1 : 0; if (vis) loop.kick(); }
    if (reduce) loop.kick();
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });

  // --- render loop ---
  let last = performance.now(), t0 = last, raf = 0;
  function frame(tms) {
    raf = 0;
    if (!B) return;
    const dt = Math.min(0.05, (tms - last) / 1000); last = tms;
    const t = (tms - t0) / 1000;
    if (!reduce) { step(dt); intro = Math.min(1, intro + dt / 2.4); }
    if (!drag) {
      yaw += yawVel; yawVel *= 0.94; pitch += pitchVel; pitchVel *= 0.9; pitch += (-0.26 - pitch) * 0.01;
      spinDrag += spinVel; spinVel *= 0.9;
      if (Math.abs(spinVel) < 0.002) { const target = Math.round(spin() / STEP) * STEP - spinScroll; spinDrag += (target - spinDrag) * 0.08; }
    }
    mOn += (mTarget - mOn) * Math.min(1, dt * 4);
    rotation(reduce ? 0 : t);
    carousel(reduce ? 0 : t);
    const [ox, oy, sc] = offset();
    const ei = 1 - Math.pow(1 - intro, 3);
    gl.uniformMatrix3fv(U.uRot, false, rot);
    gl.uniform2f(U.uOff, ox, oy); gl.uniform1f(U.uScale, sc);
    gl.uniform1f(U.uMorph, morph); gl.uniform1f(U.uIntro, ei); gl.uniform1f(U.uTime, reduce ? 0 : t);
    gl.uniform3fv(U.uRing, ring); gl.uniform1fv(U.uHot, hot);
    gl.uniform3f(U.uMouse, mx, my, reduce ? 0 : mOn * (1 - morph * 0.5));
    gl.uniform4fv(U.uAct, act);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, N);
    if (visible && !reduce && !document.hidden) raf = requestAnimationFrame(frame);
  }
  const loop = {
    t0,
    tilt(x, y) { gyX = x; gyY = y; },
    storm() { if (!B) return; for (let n = 0; n < 60; n++) { const j = Math.floor(R() * M); refr[j] = 0; queue.push({ i: j, t: now + n * 0.03, d: 0 }); } },
    kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loop.kick(); });
  buildAsync(N, M).then((b) => { B = b; upload(); onScroll(); loop.kick(); });
  onScroll();
  return loop;
}

/* build the particle data in a worker so phones never freeze while the page loads */
function buildAsync(N, M) {
  return new Promise((res) => {
    let done = false;
    const local = () => { if (!done) { done = true; res(buildBrain(N, M)); } };
    try {
      const w = new Worker(new URL(import.meta.url), { type: 'module' });
      const to = setTimeout(() => { w.terminate(); local(); }, 6000);
      w.onmessage = (e) => { clearTimeout(to); w.terminate(); if (!done) { done = true; res(e.data); } };
      w.onerror = (e) => { e.preventDefault?.(); clearTimeout(to); w.terminate(); local(); };
      w.postMessage({ N, M });
    } catch (e) { local(); }
  });
}

if (typeof document === 'undefined' && typeof self !== 'undefined' && typeof self.postMessage === 'function') {
  self.onmessage = (e) => {
    const B = buildBrain(e.data.N, e.data.M);
    self.postMessage(B, [B.pos.buffer, B.tgt.buffer, B.grp.buffer, B.seed.buffer, B.lum.buffer, B.aN.buffer, B.aR.buffer, B.neu.buffer]);
  };
}
