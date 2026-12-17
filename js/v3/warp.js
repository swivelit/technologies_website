/* Section warp: when you jump to a section, a sweep of coloured particle streaks rises
   across the screen, a dark veil covers the jump, then the streaks fly off to reveal it. */

const COLS = ['#8a7dff', '#ff6b2c', '#ff4d5e', '#ff78b9', '#2fd4bd', '#ffb224', '#8fb0ff', '#ffffff'];

export function startWarp({ reduce, jump, onStart }) {
  const cv = document.createElement('canvas');
  cv.className = 'warp'; cv.setAttribute('aria-hidden', 'true');
  document.body.append(cv);
  const ctx = cv.getContext('2d');
  let busy = false;

  function run(target) {
    if (reduce) { jump(target); return; }
    if (busy) return;
    busy = true; onStart?.();
    const dpr = Math.min(devicePixelRatio || 1, 1.5), W = innerWidth, H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.display = 'block';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = W < 700 ? 420 : 1100;
    const ps = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: H + Math.random() * H * 0.9, v: H * (2.2 + Math.random() * 2.4),
      l: 30 + Math.random() * 140, w: 0.8 + Math.random() * 1.8, c: COLS[Math.floor(Math.random() * COLS.length)],
    }));
    const T = 1000, JUMP = 430;
    let t0 = 0, jumped = false, last = 0;
    const frame = (ms) => {
      if (!t0) { t0 = ms; last = ms; }
      const t = ms - t0, dt = Math.min(0.05, (ms - last) / 1000); last = ms;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, W, H);
      const veil = t < JUMP ? Math.pow(t / JUMP, 1.6) : Math.max(0, 1 - (t - JUMP) / (T - JUMP - 120));
      ctx.fillStyle = `rgba(7,8,12,${veil.toFixed(3)})`; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      for (const p of ps) {
        p.y -= p.v * dt * (t < JUMP ? 1 : 1.5);
        const a = Math.max(0, Math.min(1, 1.4 - t / T));
        const g = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.l);
        g.addColorStop(0, p.c); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = a; ctx.strokeStyle = g; ctx.lineWidth = p.w;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y + p.l); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (!jumped && t >= JUMP) { jumped = true; jump(target); }
      if (t < T) requestAnimationFrame(frame);
      else { ctx.clearRect(0, 0, W, H); cv.style.display = 'none'; busy = false; }
    };
    requestAnimationFrame(frame);
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.closest('.pnav') || a.classList.contains('skip')) return;
    const href = a.getAttribute('href');
    const el = href.length > 1 ? document.querySelector(href) : document.body;
    if (!el) return;
    e.preventDefault(); e.stopPropagation();
    run(el);
  }, true);

  return { run };
}
