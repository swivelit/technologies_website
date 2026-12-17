/* Extra interaction layer: gyroscope 3D on phones, cursor spark trail, text decode,
   3D odometer figures, and a hidden "neural storm" easter egg. */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- gyroscope: tilt the phone to move the 3D scenes ---------- */
export function startGyro({ onTilt, askButton }) {
  if (!matchMedia('(pointer: coarse)').matches || typeof DeviceOrientationEvent === 'undefined') return;
  let gx = 0, gy = 0, sx = 0, sy = 0, base = null, live = false;
  const handler = (e) => {
    if (e.gamma == null || e.beta == null) return;
    const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    let x = e.gamma, y = e.beta;
    if (ang === 90) { x = e.beta; y = -e.gamma; } else if (ang === -90 || ang === 270) { x = -e.beta; y = e.gamma; }
    if (base === null) base = y;                       // whatever angle they hold the phone at is "neutral"
    base += (y - base) * 0.004;                        // and it slowly re-centres
    gx = clamp(x / 25, -1, 1); gy = clamp((y - base) / 22, -1, 1);
    if (!live) { live = true; if (askButton) askButton.hidden = true; requestAnimationFrame(tick); }
  };
  const tick = () => {
    sx += (gx - sx) * 0.12; sy += (gy - sy) * 0.12;
    onTilt(sx, sy);
    requestAnimationFrame(tick);
  };
  const listen = () => addEventListener('deviceorientation', handler, { passive: true });
  listen();                                            // Android etc. start sending straight away
  if (typeof DeviceOrientationEvent.requestPermission === 'function' && askButton) {
    // iOS only sends motion after a tap; the button hides itself as soon as data arrives
    setTimeout(() => { if (!live) askButton.hidden = false; }, 1200);
    askButton.addEventListener('click', async () => {
      try { if ((await DeviceOrientationEvent.requestPermission()) === 'granted') { askButton.textContent = '3D tilt on'; setTimeout(() => (askButton.hidden = true), 1600); } }
      catch (e) { askButton.hidden = true; }
    });
  }
}

/* ---------- spark trail behind the cursor (desktop, dark sections) ---------- */
export function startTrail() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const cv = document.createElement('canvas'); cv.className = 'trail'; cv.setAttribute('aria-hidden', 'true');
  document.body.append(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, raf = 0, ps = [], lx = 0, ly = 0, last = 0;
  const size = () => { dpr = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  size(); addEventListener('resize', size, { passive: true });
  const PAL = ['#8a7dff', '#ff6b2c', '#ff4d5e', '#ff78b9', '#2fd4bd', '#ffb224', '#8fb0ff'];
  const colourAt = (el) => {
    const prod = el.closest('.prod');
    if (prod) return getComputedStyle(prod).getPropertyValue('--c').trim() || '#8fb0ff';
    return PAL[Math.floor(Math.random() * PAL.length)];
  };
  addEventListener('pointermove', (e) => {
    const zone = e.target.closest?.('[data-tone]');
    if (!zone || zone.dataset.tone !== 'dark' || e.target.closest('input,textarea,.foot')) { lx = e.clientX; ly = e.clientY; return; }
    const vx = e.clientX - lx, vy = e.clientY - ly, sp = Math.hypot(vx, vy);
    lx = e.clientX; ly = e.clientY;
    const n = Math.min(4, Math.floor(sp / 6));
    const c = colourAt(e.target);
    for (let i = 0; i < n; i++) {
      ps.push({ x: e.clientX - vx * (i / n), y: e.clientY - vy * (i / n), vx: vx * 0.04 + (Math.random() - 0.5) * 1.6, vy: vy * 0.04 + (Math.random() - 0.5) * 1.6 - 0.4, r: 1 + Math.random() * 2.2, life: 1, c });
    }
    if (ps.length > 360) ps.splice(0, ps.length - 360);
    if (!raf) { last = 0; raf = requestAnimationFrame(draw); }
  }, { passive: true });
  function draw(ms) {
    const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0.016; last = ms;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    for (const p of ps) {
      p.life -= dt * 1.3; p.x += p.vx; p.y += p.vy; p.vy += 0.02; p.vx *= 0.98; p.vy *= 0.98;
      if (p.life <= 0) continue;
      ctx.globalAlpha = p.life * 0.9; ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.4 + p.life * 0.6), 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ps = ps.filter((p) => p.life > 0);
    raf = ps.length ? requestAnimationFrame(draw) : 0;
    if (!raf) ctx.clearRect(0, 0, W, H);
  }
}

/* ---------- text decode ---------- */
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+<>/\\=';
export function decode(el, text = el.dataset.text || el.textContent, dur = 520) {
  if (!el.dataset.text) el.dataset.text = text;
  const t0 = performance.now();
  cancelAnimationFrame(el._dec);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      out += c === ' ' || i / text.length < k * 1.15 - 0.15 ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    }
    el.textContent = out;
    if (k < 1) el._dec = requestAnimationFrame(step); else el.textContent = text;
  };
  el._dec = requestAnimationFrame(step);
}

/* ---------- 3D odometer figures ---------- */
export function odometer(b, reduce) {
  const final = b.textContent.trim();
  b.setAttribute('aria-label', final);
  b.textContent = '';
  const cols = [];
  [...final].forEach((ch) => {
    if (/\d/.test(ch)) {
      const win = document.createElement('span'); win.className = 'odo'; win.setAttribute('aria-hidden', 'true');
      const col = document.createElement('span'); col.className = 'odo__col';
      col.innerHTML = Array.from({ length: 20 }, (_, i) => `<span>${i % 10}</span>`).join('');
      win.append(col); b.append(win);
      cols.push([col, 10 + +ch]);
    } else { const s = document.createElement('span'); s.textContent = ch; s.setAttribute('aria-hidden', 'true'); b.append(s); }
  });
  const go = () => cols.forEach(([col, n], i) => { col.style.transitionDelay = `${i * 0.12}s`; col.style.setProperty('--n', n); });
  if (reduce) { cols.forEach(([col, n]) => { col.style.transition = 'none'; col.style.setProperty('--n', n); }); return; }
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { go(); io.disconnect(); } }, { threshold: 0.4 });
  io.observe(b);
}

/* ---------- easter egg: type "swivel" ---------- */
export function startStorm(onStorm) {
  let buf = '';
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,textarea')) return;
    if (e.key.length !== 1) return;
    buf = (buf + e.key.toLowerCase()).slice(-6);
    if (buf === 'swivel') { buf = ''; onStorm(); }
  });
}
