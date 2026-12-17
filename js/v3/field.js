/* Footer "neural field": a 3D particle wave surface in the six product colours.
   It lifts under the cursor, glows by proximity, and sends shockwaves on click/tap. */

const VS = `#version 300 es
in vec2 aP; in float aS;
uniform float uTime, uAspect, uFocal, uDist, uSize, uTilt, uYOff;
uniform vec3 uMouse; uniform vec4 uRip[8]; uniform vec3 uCol[6];
out vec3 vC;
void main(){
  float x = aP.x, z = aP.y;
  float h = .11 * sin(x * 1.5 + uTime * .7) * cos(z * 1.2 - uTime * .5)
          + .05 * sin((x + z) * 3.1 + uTime * 1.3)
          + .03 * sin(x * 5.3 - z * 4.1 - uTime * 1.9);
  float crest = 0.;
  for (int i = 0; i < 8; i++) {
    vec4 r = uRip[i];
    float age = uTime - r.z;
    if (r.w <= 0. || age < 0. || age > 4.) continue;
    float d = distance(vec2(x, z), r.xy), front = d - 1.7 * age;
    float w = sin(front * 11.) * exp(-abs(front) * 3.2) * exp(-age * .8) * r.w;
    h += .2 * w; crest += max(0., w);
  }
  float md = distance(vec2(x, z), uMouse.xy);
  float glow = exp(-md * md * 2.6) * uMouse.z;
  h += .3 * glow;

  float c = cos(uTilt), s = sin(uTilt);
  float y2 = h * c - z * s + uYOff;
  float z2 = h * s + z * c;
  float w = uDist - z2;
  gl_Position = vec4(x * uFocal / (uAspect * w), y2 * uFocal / w, 0., 1.);
  gl_PointSize = uSize * (1. + glow * 1.4 + crest * .8) / w;

  float u = clamp((x + 3.6) / 7.2, 0., .999) * 5.;
  int k = int(floor(u));
  vec3 col = mix(uCol[k], uCol[min(k + 1, 5)], fract(u));
  float depth = smoothstep(-2.6, 1.4, z);
  vC = col * (.55 + h * 2.2 + glow * 1.3 + crest * 1.4) * mix(.35, 1., depth) + vec3(1.) * glow * .3;
}`;

const FS = `#version 300 es
precision mediump float;
in vec3 vC; out vec4 o;
void main(){
  vec2 q = gl_PointCoord - .5; float d = dot(q, q) * 4.;
  if (d > 1.) discard;
  o = vec4(vC * pow(1. - d, 1.6), 1.);
}`;

const COLS = ['#8a7dff', '#ff6b2c', '#ff4d5e', '#ff78b9', '#2fd4bd', '#ffb224'];
const hex = (c) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

export function startField(canvas, host, reduce, onRipple) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true });
  if (!gl) return false;
  const small = matchMedia('(max-width: 860px)').matches;
  const cols = small ? 110 : 220, rows = small ? 56 : 84;
  const X0 = -4.4, X1 = 4.4, Z0 = -2.8, Z1 = 1.2;
  const pts = new Float32Array(cols * rows * 2), seed = new Float32Array(cols * rows);
  let i = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    pts[i * 2] = X0 + ((c + (r % 2) * 0.5) / (cols - 1)) * (X1 - X0);
    pts[i * 2 + 1] = Z0 + (r / (rows - 1)) * (Z1 - Z0);
    seed[i] = Math.random(); i++;
  }

  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  try { gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog)); }
  catch (e) { console.warn('[field]', e); return false; }
  gl.useProgram(prog);
  gl.bindVertexArray(gl.createVertexArray());
  const attr = (n, d, k) => { const l = gl.getAttribLocation(prog, n); if (l < 0) return; const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, k, gl.FLOAT, false, 0, 0); };
  attr('aP', pts, 2); attr('aS', seed, 1);
  const U = {}; ['uTime', 'uAspect', 'uFocal', 'uDist', 'uSize', 'uTilt', 'uYOff', 'uMouse', 'uRip', 'uCol'].forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));
  gl.uniform3fv(U.uCol, COLS.flatMap(hex));
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);

  const F = 1.9, D = 3.6, TILT = 1.0, YOFF = -0.75;
  let W = 0, H = 0, aspect = 1;
  function layout() {
    const dpr = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75);
    W = canvas.clientWidth; H = canvas.clientHeight; aspect = W / H;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(U.uAspect, aspect); gl.uniform1f(U.uFocal, F); gl.uniform1f(U.uDist, D);
    gl.uniform1f(U.uTilt, TILT); gl.uniform1f(U.uYOff, YOFF);
    gl.uniform1f(U.uSize, (small ? 15 : 17) * dpr * Math.max(0.8, Math.min(1.3, H / 800)));
  }
  layout(); addEventListener('resize', layout, { passive: true });

  // screen point -> position on the field plane (h = 0)
  const toPlane = (cx, cy) => {
    const r = canvas.getBoundingClientRect();
    const X = ((cx - r.left) / r.width) * 2 - 1, Y = -(((cy - r.top) / r.height) * 2 - 1);
    const c = Math.cos(TILT), s = Math.sin(TILT);
    const z = (-F * YOFF - Y * D) / (F * s - Y * c);
    const x = (X * aspect * (D - z * c)) / F;
    return [x, z];
  };

  const rip = new Float32Array(32); let ri = 0, t = 0;
  const ripple = (x, z, a = 1) => { rip.set([x, z, t, a], (ri++ % 8) * 4); };
  let mx = 0, mz = 0, mOn = 0, mT = 0, lastRip = 0;
  host.addEventListener('pointermove', (e) => {
    [mx, mz] = toPlane(e.clientX, e.clientY); mT = 1;
    if (e.pointerType !== 'mouse' && t - lastRip > 0.25) { ripple(mx, mz, 0.6); lastRip = t; }
  }, { passive: true });
  host.addEventListener('pointerleave', () => (mT = 0));
  host.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a,button')) return;
    const [x, z] = toPlane(e.clientX, e.clientY); ripple(x, z, 1.4); lastRip = t;
    onRipple?.(Math.min(1, Math.max(0, (x + 3.6) / 7.2)));
  });

  let raf = 0, last = 0, on = false, nextAuto = 1;
  const api = { tilt(x, y) { mx = x * 3; mz = -0.6 - y * 1.6; mT = 1; } };
  const frame = (ms) => {
    const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0; last = ms;
    if (!reduce) t += dt;
    if (t > nextAuto && mOn < 0.2) { ripple(-2.4 + Math.random() * 4.8, -2.2 + Math.random() * 2.4, 0.8); nextAuto = t + 2.6 + Math.random() * 2; }
    mOn += (mT - mOn) * Math.min(1, dt * 5);
    gl.uniform1f(U.uTime, t); gl.uniform3f(U.uMouse, mx, mz, mOn); gl.uniform4fv(U.uRip, rip);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, cols * rows);
    raf = on && !reduce ? requestAnimationFrame(frame) : 0;
  };
  new IntersectionObserver(([e]) => {
    on = e.isIntersecting;
    if (on && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  }).observe(canvas);
  return api;
}
