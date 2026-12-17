/* Liquid hover on product screenshots: one shared WebGL canvas slides inside the hovered
   phone frame (so it inherits the 3D tilt) and redraws the screenshot with ripples that
   spread from the cursor, plus a slight chromatic split. Desktop pointers only. */

const VS = `attribute vec2 p; varying vec2 v; void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const FS = `precision mediump float;
uniform sampler2D T; uniform vec2 M; uniform float t, A, R; varying vec2 v;
void main(){
  vec2 d = v - M; d.x *= R;
  float r = length(d);
  float w = sin(r * 46. - t * 8.) * exp(-r * 4.2) * A;
  vec2 dir = normalize(d + 1e-5); dir.x /= R;
  vec2 uv = v + dir * w * .016;
  float ca = .007 * A * exp(-r * 2.5);
  vec3 c = vec3(texture2D(T, uv + dir * ca).r, texture2D(T, uv).g, texture2D(T, uv - dir * ca).b);
  c += w * .1;
  gl_FragColor = vec4(c, 1.);
}`;

export function startLiquid() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const cv = document.createElement('canvas');
  cv.className = 'liquid';
  cv.setAttribute('aria-hidden', 'true');
  const gl = cv.getContext('webgl', { premultipliedAlpha: false, antialias: true });
  if (!gl) return;
  const sh = (ty, src) => { const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
  gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const pl = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(pl); gl.vertexAttribPointer(pl, 2, gl.FLOAT, false, 0, 0);
  const U = { M: gl.getUniformLocation(pr, 'M'), t: gl.getUniformLocation(pr, 't'), A: gl.getUniformLocation(pr, 'A'), R: gl.getUniformLocation(pr, 'R') };
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  const tex = new Map();
  const texFor = (img) => {
    if (tex.has(img)) return tex.get(img);
    const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); } catch (e) { return null; }
    tex.set(img, tx); return tx;
  };

  let img = null, amt = 0, target = 0, mx = 0.5, my = 0.5, raf = 0, t0 = performance.now();
  const attach = (fig) => {
    const im = fig.querySelector('img');
    if (!im || !im.complete || !im.naturalWidth) return;
    if (!texFor(im)) return;
    img = im; gl.bindTexture(gl.TEXTURE_2D, tex.get(im));
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(im.clientWidth * dpr); cv.height = Math.round(im.clientHeight * dpr);
    Object.assign(cv.style, { left: im.offsetLeft + 'px', top: im.offsetTop + 'px', width: im.clientWidth + 'px', height: im.clientHeight + 'px', borderRadius: getComputedStyle(im).borderRadius });
    gl.viewport(0, 0, cv.width, cv.height);
    fig.append(cv);
    target = 1; if (!raf) raf = requestAnimationFrame(draw);
  };
  const draw = (ms) => {
    amt += (target - amt) * 0.08;
    gl.uniform2f(U.M, mx, my); gl.uniform1f(U.t, (ms - t0) / 1000); gl.uniform1f(U.A, amt);
    gl.uniform1f(U.R, img ? img.clientWidth / img.clientHeight : 0.5);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    cv.style.opacity = Math.min(1, amt * 4).toFixed(3);
    if (target === 0 && amt < 0.01) { cv.remove(); img = null; raf = 0; return; }
    raf = requestAnimationFrame(draw);
  };
  document.addEventListener('pointerover', (e) => {
    const fig = e.target.closest?.('.phone');
    if (fig && (!img || !fig.contains(img))) attach(fig);
  });
  document.addEventListener('pointermove', (e) => {
    if (!img) return;
    const r = img.getBoundingClientRect();
    mx = (e.clientX - r.left) / r.width; my = 1 - (e.clientY - r.top) / r.height;
    if (!e.target.closest?.('.phone')) target = 0;
  }, { passive: true });
}
