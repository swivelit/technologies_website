import { startMind } from './mind.js';
import { startField } from './field.js';
import { createSound } from './sound.js';
import { startLiquid } from './liquid.js';
import { startWarp } from './warp.js';
import { startGyro, startTrail, decode, odometer, startStorm } from './fx.js';

let mindLoop = null;
const sound = createSound(() => mindLoop?.t0 ?? null);
let warp = null;
let fieldApi = null;

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* run a demo only while it is on screen */
function whenVisible(el, on, off) {
  const io = new IntersectionObserver(([e]) => (e.isIntersecting ? on() : off && off()), { threshold: 0.15 });
  io.observe(el);
}

/* ---------- the mind ---------- */
{
  const canvas = $('#mind');
  const labels = $$('#lobes li');
  const focus = $('#focus'), fCat = $('#focusCat'), fName = $('#focusName'), fLine = $('#focusLine'), fGo = $('#focusGo');
  const colours = ['--swico', '--goodone', '--grab', '--manas', '--assist', '--detect'];
  let shown = -2;
  const onFront = (g) => {
    if (g === shown || g < 0) return;
    shown = g;
    const li = labels.find((l) => +l.dataset.g === g);
    fCat.textContent = li.querySelector('span').textContent;
    fName.textContent = li.querySelector('b').textContent; if (!reduce) decode(fName, fName.textContent, 480);
    fLine.textContent = li.dataset.line;
    fGo.href = '#' + li.dataset.id;
    fGo.textContent = 'Explore ' + li.querySelector('b').textContent;
    focus.style.setProperty('--fc', `var(${colours[g]})`);
    focus.classList.remove('swap'); void focus.offsetWidth; focus.classList.add('swap');
  };
  const onGo = (g) => { const li = labels.find((l) => +l.dataset.g === g); const el = $('#' + li.dataset.id); warp ? warp.run(el) : el.scrollIntoView(); };
  let ok = false;
  try {
    mindLoop = startMind({
      canvas, hero: $('#hero'), split: $('#split'), stage: $('#stage'), labels, onFront: (g) => { sound.focus(g === 0); onFront(g); }, onGo, onFire: () => sound.fire(), reduce,
      onFail: () => document.documentElement.classList.add('no-gl'),
    });
    ok = !!mindLoop;
  } catch (e) { console.warn('[mind]', e); }
  if (!ok) document.documentElement.classList.add('no-gl');
}

if (matchMedia('(pointer: coarse)').matches) { const h = $('#hint'); if (h) h.lastChild.textContent = 'Tap the mind to fire a thought.'; }

/* ---------- nav ---------- */
{
  const nav = $('#nav'), burger = $('#burger'), menu = $('#menu');
  const tones = $$('[data-tone]');
  const setNav = () => {
    nav.classList.toggle('is-solid', scrollY > 40);
    const y = 34;
    const sec = tones.find((s) => { const r = s.getBoundingClientRect(); return r.top <= y && r.bottom > y; });
    nav.classList.toggle('is-light', sec?.dataset.tone === 'light');
  };
  addEventListener('scroll', setNav, { passive: true }); setNav();
  const close = () => { menu.hidden = true; burger.setAttribute('aria-expanded', 'false'); document.body.style.overflow = ''; };
  burger.addEventListener('click', () => {
    const open = menu.hidden;
    menu.hidden = !open; burger.setAttribute('aria-expanded', String(open)); document.body.style.overflow = open ? 'hidden' : '';
  });
  $$('a', menu).forEach((a) => a.addEventListener('click', close));
  addEventListener('keydown', (e) => e.key === 'Escape' && !menu.hidden && close());
}

/* ---------- reveals ---------- */
{
  const groups = ['.hero__copy > *', '.prod__text > *', '.prod__vis > *', '.about__cols p', '.why h3', '.why li',
    '.vm > div', '.figs li', '.people li', '.story > *', '.careers__in > *', '.contact__in > *'];
  $$('.people li, .vm > div').forEach((el) => el.setAttribute('data-tilt', ''));
  groups.forEach((sel) => $$(sel).forEach((el, i) => { if (el.hasAttribute('data-tilt') || /^H[12]$/.test(el.tagName)) return; el.dataset.r = ''; el.style.setProperty('--d', `${Math.min(i % 6, 5) * 0.07}s`); }));
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  $$('[data-r]').forEach((el) => io.observe(el));
}

/* ---------- product nav ---------- */
{
  const links = $$('.pnav a');
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    links.forEach((a) => a.classList.toggle('on', a.hash === '#' + e.target.id));
    const on = links.find((a) => a.classList.contains('on'));
    const nav = on?.parentElement;   // scroll only the chip row, never the page
    if (nav && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' });
  }), { rootMargin: '-45% 0px -50% 0px' });
  $$('.prod').forEach((s) => io.observe(s));
}

/* ---------- Swico: talk to Elli ---------- */
{
  const btn = $('#talkBtn'), log = $('#talkLog'), state = $('#talkState'), cv = $('#wave'), orb = $('#orb');
  const ctx = cv.getContext('2d');
  const script = [
    { me: 'நாளைக்கு காலையில 9 மணிக்கு meeting இருக்கு, remind பண்ணு', tr: 'Remind me about tomorrow’s 9 AM meeting' },
    { ai: 'சரி! நாளை காலை 9 மணிக்கு நினைவூட்டுகிறேன். Agenda-வும் சேர்க்கவா?', tr: 'Done, I’ll remind you at 9 tomorrow. Add the agenda too?' },
    { me: 'Yes. And what’s left for today?' },
    { ai: 'Agenda added. You have 3 tasks today. Next up: Review CNC PoC at 4:30 PM.' },
  ];
  let mode = 'idle', level = 0, running = false, raf = 0, ph = 0;
  const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('ta', { granularity: 'grapheme' }) : null;
  const chars = (s) => (seg ? [...seg.segment(s)].map((x) => x.segment) : Array.from(s));

  function draw() {
    const w = cv.clientWidth, h = 56, dpr = Math.min(devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = h * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const target = mode === 'listen' ? 0.9 : mode === 'speak' ? 0.65 : mode === 'think' ? 0.25 : 0.08;
    level += (target - level) * 0.12; ph += 0.12;
    const n = Math.floor(w / 6);
    for (let i = 0; i < n; i++) {
      const x = i * 6 + 2, env = Math.sin((i / n) * Math.PI);
      const noise = mode === 'idle' || mode === 'think' ? 0.5 + 0.5 * Math.sin(ph + i * 0.35) : Math.random();
      const bh = Math.max(2, env * level * noise * (h - 6));
      ctx.fillStyle = `rgba(160,150,255,${0.35 + env * 0.6})`;
      ctx.fillRect(x, (h - bh) / 2, 3, bh);
    }
    orb.style.setProperty('--lvl', (1 + level * 0.35 * Math.random()).toFixed(3));
    raf = requestAnimationFrame(draw);
  }
  whenVisible(cv, () => { if (!raf && !reduce) draw(); }, () => { cancelAnimationFrame(raf); raf = 0; });
  if (reduce) { mode = 'idle'; }

  async function type(el, text) {
    if (reduce) { el.textContent = text; return; }
    for (const c of chars(text)) { el.textContent += c; await wait(c === ' ' ? 30 : 22); }
  }
  async function say(line) {
    const who = line.me ? 'me' : 'ai';
    const div = document.createElement('div'); div.className = `msg msg--${who}`;
    const p = document.createElement('span'); div.append(p);
    log.append(div);
    mode = who === 'me' ? 'listen' : 'speak';
    state.textContent = who === 'me' ? 'Listening…' : 'Elli is replying…';
    await type(p, line.me || line.ai);
    if (line.tr) { const s = document.createElement('small'); s.textContent = line.tr; div.append(s); }
    mode = 'think'; state.textContent = 'Thinking…';
    await wait(reduce ? 200 : 650);
  }
  btn.addEventListener('click', async () => {
    if (running) return;
    running = true; btn.disabled = true; log.textContent = '';
    for (const line of script) await say(line);
    mode = 'idle'; state.textContent = "Swico's assistant · ready";
    btn.textContent = 'Talk again'; btn.disabled = false; running = false;
  });
}

/* ---------- Grab Basket: live order ---------- */
{
  const route = $('#route'), rider = $('#rider'), eta = $('#eta'), steps = $$('#steps li');
  const len = route.getTotalLength();
  let t = 0, last = 0, raf = 0;
  const T = 14;
  function tick(ms) {
    const dt = last ? (ms - last) / 1000 : 0; last = ms; t = (t + dt) % (T + 2);
    const p = Math.min(1, t / T);
    const travel = Math.min(1, Math.max(0, (p - 0.3) / 0.62));
    const pt = route.getPointAtLength(travel * len);
    rider.setAttribute('cx', pt.x); rider.setAttribute('cy', pt.y);
    const stage = p >= 0.95 ? 3 : p >= 0.3 ? 2 : p >= 0.14 ? 1 : 0;
    steps.forEach((li, i) => li.classList.toggle('on', i <= stage));
    eta.textContent = stage === 3 ? 'Delivered · enjoy!' : stage < 2 ? 'Packing your order' : `Arriving in ${Math.max(1, Math.round(18 * (1 - travel)))} min`;
    raf = requestAnimationFrame(tick);
  }
  if (reduce) { const pt = route.getPointAtLength(len * 0.6); rider.setAttribute('cx', pt.x); rider.setAttribute('cy', pt.y); steps.slice(0, 3).forEach((l) => l.classList.add('on')); eta.textContent = 'Arriving in 7 min'; }
  else whenVisible($('#track'), () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } }, () => { cancelAnimationFrame(raf); raf = 0; });
}

/* ---------- Manas: one breath ---------- */
{
  const btn = $('#breatheBtn'), ring = $('#ring'), txt = $('#breatheTxt');
  let busy = false;
  const phase = async (label, scale, secs) => {
    txt.textContent = label;
    ring.style.transitionDuration = reduce ? '0s' : `${secs}s`;
    ring.style.transform = `scale(${scale})`;
    for (let s = secs; s > 0; s--) { txt.textContent = `${label} · ${s}`; await wait(1000); }
  };
  btn.addEventListener('click', async () => {
    if (busy) return; busy = true; btn.disabled = true;
    for (let i = 0; i < 2; i++) { await phase('Breathe in', 1, 4); await phase('Hold', 1, 2); await phase('Breathe out', 0.72, 6); }
    txt.textContent = 'Nicely done.'; btn.textContent = 'Again'; btn.disabled = false; busy = false;
  });
}

/* ---------- AI Business Assistant: live console ---------- */
{
  const T = {
    health: [['Appointment confirmed', 'OPD 10:30 · sent on WhatsApp'], ['Follow-up call completed', 'Post-op patient · Ward 3'], ['Lab report shared', 'SMS + email to patient'], ['Vaccination reminders sent', '14 families · due this week'], ['Discharge summary drafted', 'Bed 12 · awaiting sign-off'], ['Insurance pre-auth checked', 'Status updated in HIS']],
    edu: [['Admission enquiry answered', 'B.Tech CSE · callback booked'], ['Fee reminders sent', 'Semester 2 · 212 students'], ['Parents notified', 'Attendance below 75% · 9 students'], ['Timetable published', 'Dept. of Mechanical'], ['Counselling call scheduled', 'Applicant from Madurai'], ['Hostel request logged', 'Room change · Block C']],
    mfg: [['Shift roster updated', 'Line 2 · night shift'], ['Inventory alert raised', 'M8 bolts below reorder level'], ['Daily output report sent', 'Plant head · 6:00 PM'], ['Maintenance ticket opened', 'CNC-04 spindle vibration'], ['Supplier follow-up', 'PO 7713 · delivery ETA confirmed'], ['Quality log compiled', 'Batch 22-B']],
    ent: [['Lead qualified', 'Retail chain · 14 stores'], ['Branch report compiled', 'Coimbatore · weekly'], ['Leave request approved', 'Policy check passed'], ['Invoice reminders sent', '3 accounts · 30+ days'], ['Meeting notes summarised', 'Ops review · 6 actions'], ['CRM record updated', 'Call outcome logged']],
  };
  const feed = $('#feed'), done = $('#cDone'), hours = $('#cHours'), live = $('#cLive');
  const tabs = $$('.console__tabs button');
  let key = 'health', i = 0, nDone = 0, nHours = 0, timer = 0, on = false;
  const running = () => $$('em:not(.done)', feed).length;
  function add() {
    const [title, meta] = T[key][i++ % T[key].length];
    const li = document.createElement('li');
    li.innerHTML = '<i></i><div><b></b><small></small></div><em>Running</em>';
    li.querySelector('b').textContent = title; li.querySelector('small').textContent = meta;
    feed.prepend(li);
    while (feed.children.length > 6) feed.lastElementChild.remove();
    live.textContent = running();
    setTimeout(() => {
      const em = li.querySelector('em'); em.textContent = 'Done'; em.classList.add('done');
      nDone++; nHours += 0.1 + Math.random() * 0.35;
      done.textContent = nDone; hours.textContent = nHours.toFixed(1); live.textContent = running();
    }, 1100 + Math.random() * 1400);
  }
  const startFeed = () => { if (on) return; on = true; add(); timer = setInterval(add, reduce ? 4000 : 1700); };
  const stopFeed = () => { on = false; clearInterval(timer); };
  tabs.forEach((b) => b.addEventListener('click', () => {
    tabs.forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    key = b.dataset.k; i = 0; feed.textContent = ''; add();
  }));
  whenVisible($('#console'), startFeed, stopFeed);
}

/* ---------- Defect Detector: inspection line ---------- */
{
  const cv = $('#lineCv'), ctx = cv.getContext('2d');
  const sIn = $('#dIn'), sOk = $('#dOk'), sNg = $('#dNg'), sLast = $('#dLast');
  const DEF = ['Burr on outer edge', 'Surface scratch', 'Missing bolt hole', 'Bore out of tolerance'];
  const R = Math.random;
  let parts = [], W = 0, H = 0, dpr = 1, last = 0, raf = 0, spawnAt = 0, belt = 0, nIn = 0, nOk = 0, nNg = 0, scan = 0;
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  function newPart() {
    const bad = R() < 0.24;
    return { x: -H * 0.3, r: H * 0.2, rot: R() * 6.28, bad, kind: bad ? Math.floor(R() * DEF.length) : -1, ang: R() * 6.28, done: false, conf: (bad ? 94 + R() * 5 : 97 + R() * 2.9).toFixed(1) };
  }
  function drawPart(p, y) {
    const { x, r } = p;
    ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot);
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#e9edf3'); g.addColorStop(0.55, '#9aa3b2'); g.addColorStop(1, '#4b5260');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.fill();
    if (p.kind === 0) { ctx.fillStyle = '#c9ced8'; ctx.beginPath(); const a = p.ang; ctx.moveTo(Math.cos(a - 0.12) * r, Math.sin(a - 0.12) * r); ctx.lineTo(Math.cos(a) * r * 1.14, Math.sin(a) * r * 1.14); ctx.lineTo(Math.cos(a + 0.12) * r, Math.sin(a + 0.12) * r); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, 6.283); ctx.stroke();
    const bore = p.kind === 3 ? 0.3 : 0.24;
    ctx.fillStyle = '#0b0c11'; ctx.beginPath(); ctx.arc(0, 0, r * bore, 0, 6.283); ctx.fill();
    for (let k = 0; k < 6; k++) {
      if (p.kind === 2 && k === 2) continue;
      const a = (k / 6) * 6.283; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, r * 0.075, 0, 6.283); ctx.fill();
    }
    if (p.kind === 1) { ctx.strokeStyle = 'rgba(40,42,50,.85)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(r * 0.3, -r * 0.5); ctx.quadraticCurveTo(r * 0.55, -r * 0.1, r * 0.42, r * 0.3); ctx.stroke(); }
    ctx.restore();
  }
  function defectSpot(p) {
    const a = p.rot;
    const loc = [[Math.cos(p.ang + a) * p.r, Math.sin(p.ang + a) * p.r], [0, 0], [Math.cos((2 / 6) * 6.283 + a) * p.r * 0.8, Math.sin((2 / 6) * 6.283 + a) * p.r * 0.8], [0, 0]][p.kind];
    if (p.kind === 1) { const lx = r2(p, 0.42, -0.1); return lx; }
    return loc;
  }
  function r2(p, px, py) { const c = Math.cos(p.rot), s = Math.sin(p.rot); const x = px * p.r, y = py * p.r; return [x * c - y * s, x * s + y * c]; }
  function frame(ms) {
    const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0; last = ms;
    if (cv.clientWidth !== W) size();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0b0c11'; ctx.fillRect(0, 0, W, H);
    const speed = W * 0.11, y = H * 0.56, cam = W * 0.5;
    belt = (belt + speed * dt) % 24;
    ctx.fillStyle = '#15171f'; ctx.fillRect(0, y - H * 0.27, W, H * 0.54);
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    for (let x = -24 + belt; x < W; x += 24) ctx.fillRect(x, y - H * 0.27, 2, H * 0.54);
    // camera gantry
    ctx.fillStyle = '#20232d'; ctx.fillRect(cam - 34, 0, 68, 22);
    ctx.fillStyle = '#ffb224'; ctx.beginPath(); ctx.arc(cam, 22, 5, 0, 6.283); ctx.fill();
    spawnAt -= dt;
    if (spawnAt <= 0) { const np = newPart(); if (!parts.length && !nIn) np.x = W * 0.3; parts.push(np); spawnAt = (H * 0.6 + W * 0.12) / speed; }
    let under = false;
    for (const p of parts) {
      p.x += speed * dt;
      drawPart(p, y);
      if (Math.abs(p.x - cam) < p.r) under = true;
      if (!p.done && p.x >= cam) {
        p.done = true; nIn++; p.bad ? nNg++ : nOk++;
        sIn.textContent = nIn; sOk.textContent = nOk; sNg.textContent = nNg;
        sLast.textContent = p.bad ? `Flagged: ${DEF[p.kind]} · ${p.conf}% confidence` : `Part ${1000 + nIn} passed · ${p.conf}% confidence`;
      }
      if (p.done) {
        const col = p.bad ? '#ff5a4e' : '#3ddc97';
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash([]);
        const b = p.r * 1.18; ctx.strokeRect(p.x - b, y - b, b * 2, b * 2);
        ctx.fillStyle = col; ctx.font = '600 12px Inter, system-ui, sans-serif';
        const label = p.bad ? DEF[p.kind].toUpperCase() : 'PASS';
        const tw = ctx.measureText(label).width + 12; ctx.fillRect(p.x - b, y - b - 20, tw, 20);
        ctx.fillStyle = '#0b0c11'; ctx.fillText(label, p.x - b + 6, y - b - 6);
        if (p.bad) { const [dx, dy] = defectSpot(p); ctx.strokeStyle = col; ctx.setLineDash([3, 3]); ctx.strokeRect(p.x + dx - 12, y + dy - 12, 24, 24); ctx.setLineDash([]); }
      }
    }
    parts = parts.filter((p) => p.x < W + p.r * 2);
    scan += dt * (under ? 3 : 1.2);
    const bx = cam + Math.sin(scan * 3) * (under ? H * 0.2 : 0);
    const g = ctx.createLinearGradient(0, 22, 0, y + H * 0.27);
    g.addColorStop(0, 'rgba(255,178,36,.65)'); g.addColorStop(1, 'rgba(255,178,36,0)');
    ctx.strokeStyle = g; ctx.lineWidth = under ? 2 : 1; ctx.beginPath(); ctx.moveTo(cam, 22); ctx.lineTo(bx, y + H * 0.27); ctx.stroke();
    if (under) { ctx.fillStyle = 'rgba(255,178,36,.06)'; ctx.beginPath(); ctx.moveTo(cam, 22); ctx.lineTo(cam - H * 0.3, y + H * 0.27); ctx.lineTo(cam + H * 0.3, y + H * 0.27); ctx.fill(); }
    raf = requestAnimationFrame(frame);
  }
  size(); addEventListener('resize', size, { passive: true });
  if (reduce) { parts = [newPart()]; parts[0].x = W * 0.5; frame(0); cancelAnimationFrame(raf); raf = 0; }
  else whenVisible(cv, () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }, () => { cancelAnimationFrame(raf); raf = 0; });
}

/* ---------- figures roll in on 3D odometers ---------- */
$$('.figs b[data-count]').forEach((b) => odometer(b, reduce));

/* ---------- contact (EmailJS, same account as before) ---------- */
{
  const EMAILJS = { sdk: 'https://cdn.jsdelivr.net/npm/emailjs-com@3/dist/email.min.js', key: '-7wkbGnC_50wjRavn', service: 'service_8unkljg', template: 'template_7bvvb7l' };
  let ready = null;
  const load = () => ready || (ready = new Promise((res, rej) => {
    if (window.emailjs) return res(window.emailjs);
    const s = document.createElement('script'); s.src = EMAILJS.sdk;
    s.onload = () => { window.emailjs.init(EMAILJS.key); res(window.emailjs); };
    s.onerror = () => { ready = null; rej(new Error('EmailJS failed to load')); };
    document.head.append(s);
  }));
  const form = $('#form'), status = $('#fStatus'), send = $('#fSend');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const fd = new FormData(form);
    const topics = fd.getAll('topic');
    const params = {
      user_name: fd.get('user_name'), user_email: fd.get('user_email'), user_phone: fd.get('user_phone') || '',
      message: (topics.length ? `Interested in: ${topics.join(', ')}\n\n` : '') + fd.get('message'),
    };
    status.className = 'form__status'; status.textContent = 'Sending…'; send.disabled = true;
    try {
      const ej = await load();
      await ej.send(EMAILJS.service, EMAILJS.template, params);
      status.classList.add('ok'); status.textContent = 'Thanks, your message is with us. We’ll be in touch soon.';
      form.reset();
    } catch (err) {
      console.warn('[contact]', err);
      status.classList.add('err'); status.textContent = 'We couldn’t send that just now. Please email jeygroups@gmail.com or call +91 84380 74230.';
    } finally { send.disabled = false; }
  });
}

/* ---------- 3D: tilt cards, swing product visuals, cursor, magnets, wordmark ---------- */
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
if (!reduce) {
  // pointer tilt with moving glare
  $$('[data-tilt]').forEach((el) => {
    const k = el.dataset.tilt === 'soft' ? 6 : el.dataset.tilt === 'deep' ? 16 : 10;
    if (!fine) return;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.classList.add('is-tilting');
      el.style.setProperty('--ry3', ((x - 0.5) * 2 * k).toFixed(2) + 'deg');
      el.style.setProperty('--rx3', (-(y - 0.5) * 2 * k * 0.8).toFixed(2) + 'deg');
      el.style.setProperty('--gx', (x * 100).toFixed(1) + '%'); el.style.setProperty('--gy', (y * 100).toFixed(1) + '%'); el.style.setProperty('--go', 1);
    });
    el.addEventListener('pointerleave', () => { el.classList.remove('is-tilting'); el.style.setProperty('--ry3', '0deg'); el.style.setProperty('--rx3', '0deg'); el.style.setProperty('--go', 0); });
  });

  // product visuals swing through 3D as they cross the viewport
  const vis = $$('.prod__vis');
  let ticking = false, lastY = scrollY, vel = 0;
  const swing = () => {
    ticking = false;
    vel += (Math.max(-1, Math.min(1, (scrollY - lastY) / 60)) - vel) * 0.25; lastY = scrollY;
    if (Math.abs(vel) > 0.002) { if (!ticking) { ticking = true; requestAnimationFrame(swing); } } else vel = 0;
    const vh = innerHeight;
    vis.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) return;
      const sp = Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / (vh * 0.75)));
      el.style.setProperty('--sp', sp.toFixed(3)); el.style.setProperty('--sa', Math.abs(sp).toFixed(3));
      el.style.setProperty('--vel', vel.toFixed(3));
    });
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(swing); } }, { passive: true });
  swing();

}

if (fine && !reduce) {
  // cursor
  const cur = $('#cursor');
  document.body.classList.add('has-cursor');
  let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y;
  addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; }, { passive: true });
  const loopC = () => {
    rx += (x - rx) * 0.2; ry += (y - ry) * 0.2;
    cur.style.setProperty('--cx', x + 'px'); cur.style.setProperty('--cy', y + 'px');
    cur.style.setProperty('--rx', rx + 'px'); cur.style.setProperty('--ry', ry + 'px');
    requestAnimationFrame(loopC);
  };
  loopC();
  addEventListener('pointerover', (e) => {
    const t = e.target;
    const hover = t.closest('a,button,label,.chips span');
    cur.classList.toggle('is-hover', !!hover);
  });
  document.addEventListener('pointerleave', () => cur.style.opacity = 0);
  document.addEventListener('pointerenter', () => cur.style.opacity = 1);

  // magnetic buttons
  $$('.btn').forEach((b) => {
    b.addEventListener('pointermove', (e) => {
      const r = b.getBoundingClientRect();
      b.style.setProperty('--bx', ((e.clientX - r.left - r.width / 2) * 0.25).toFixed(1) + 'px');
      b.style.setProperty('--by', ((e.clientY - r.top - r.height / 2) * 0.35).toFixed(1) + 'px');
    });
    b.addEventListener('pointerleave', () => { b.style.setProperty('--bx', '0px'); b.style.setProperty('--by', '0px'); });
  });
}

/* ---------- kinetic type ---------- */
{
  // split headings into words that assemble in 3D
  const heads = $$('.prod h2, .about .statement, .group h2, .team h2, .careers h2, .contact h2, .foot__cta h2, .split__head h2');
  heads.forEach((h) => {
    h.setAttribute('aria-label', h.textContent.replace(/\s+/g, ' ').trim());
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const parts = n.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach((w) => {
            if (!w) return;
            if (/^\s+$/.test(w)) { frag.append(' '); return; }
            const sp = document.createElement('span'); sp.className = 'wd'; sp.textContent = w; sp.style.setProperty('--i', i++); sp.setAttribute('aria-hidden', 'true');
            frag.append(sp);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(h); h.classList.add('sw');
  });
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
  heads.forEach((h) => (reduce ? h.classList.add('in') : io.observe(h)));

  // hero headline: letters flip in, then lift toward the cursor
  const h1 = $('.hero h1');
  h1.setAttribute('aria-label', h1.textContent.replace(/\s+/g, ' ').trim());
  let ci = 0;
  const split = (node) => {
    [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((w) => {
          if (!w) return;
          if (/^\s+$/.test(w)) { frag.append(' '); return; }
          const word = document.createElement('span'); word.className = 'w'; word.setAttribute('aria-hidden', 'true');
          [...w].forEach((c) => { const sp = document.createElement('span'); sp.className = 'ch'; sp.textContent = c; sp.style.setProperty('--i', ci++); word.append(sp); });
          frag.append(word);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) split(n);
    });
  };
  split(h1);
  const chars = $$('.ch', h1);
  requestAnimationFrame(() => { h1.classList.add('lit'); setTimeout(() => h1.classList.add('done'), 900 + chars.length * 28); });
  if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let px = -1e4, py = -1e4, pend = false;
    const paint = () => {
      pend = false;
      chars.forEach((c) => {
        const r = c.getBoundingClientRect();
        const d = Math.hypot(r.left + r.width / 2 - px, r.top + r.height / 2 - py);
        const k = Math.max(0, 1 - d / 160);
        c.style.setProperty('--k', k.toFixed(3));
        c.classList.toggle('hot', k > 0.35);
      });
    };
    $('#hero').addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; if (!pend) { pend = true; requestAnimationFrame(paint); } });
    $('#hero').addEventListener('pointerleave', () => { px = py = -1e4; requestAnimationFrame(paint); });
  }
}

/* ---------- footer field ---------- */
{
  fieldApi = startField($('#field'), $('#foot'), reduce, (x) => sound.ripple(x));
  if (!fieldApi) $('#field').remove();
  if (matchMedia('(pointer: coarse)').matches) $('#fieldHint').textContent = 'Touch the field. Every idea starts as a ripple.';
}

/* ---------- smooth scroll (desktop) ---------- */
addEventListener('load', () => {
  if (reduce || !window.Lenis || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const lenis = new window.Lenis({ duration: 1.15, smoothWheel: true, wheelMultiplier: 0.95 });
  window.__lenis = lenis;
  const tick = (t) => { lenis.raf(t); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  document.addEventListener('click', (e) => {
    const a = e.target.closest('.pnav a[href^="#"]');
    if (!a || a.getAttribute('href').length < 2) return;
    const el = document.querySelector(a.getAttribute('href'));
    if (!el) return;
    e.preventDefault();
    lenis.scrollTo(el, { offset: -96 });
  });
});

/* ---------- section warp, liquid screenshots, sound ---------- */
{
  const menu = $('#menu'), burger = $('#burger');
  warp = startWarp({
    reduce,
    onStart: () => {
      sound.whoosh();
      if (!menu.hidden) { menu.hidden = true; burger.setAttribute('aria-expanded', 'false'); document.body.style.overflow = ''; }
    },
    jump: (el) => {
      if (window.__lenis) window.__lenis.scrollTo(el, { offset: el === document.body ? 0 : -96, immediate: true, force: true });
      else window.scrollTo({ top: el === document.body ? 0 : el.getBoundingClientRect().top + scrollY - 96, behavior: 'instant' });
    },
  });
  if (!reduce) startLiquid();
  const btn = $('#sound');
  btn.addEventListener('click', async () => {
    const on = await sound.toggle();
    btn.setAttribute('aria-pressed', String(on));
    btn.querySelector('span').textContent = on ? 'Sound on' : 'Sound';
  });
}

/* ---------- gyroscope, sparks, decode, storm ---------- */
if (!reduce) {
  const tilts = $$('[data-tilt]'), foot = $('#foot');
  startGyro({
    askButton: $('#gyroBtn'),
    onTilt: (x, y) => {
      mindLoop?.tilt(x, y);
      const vh = innerHeight;
      if (fieldApi && foot.getBoundingClientRect().top < vh) fieldApi.tilt(x, y);
      tilts.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        const k = el.dataset.tilt === 'deep' ? 16 : el.dataset.tilt === 'soft' ? 7 : 11;
        el.style.setProperty('--ry3', (x * k).toFixed(2) + 'deg'); el.style.setProperty('--rx3', (-y * k * 0.8).toFixed(2) + 'deg');
        el.style.setProperty('--gx', (50 + x * 50).toFixed(1) + '%'); el.style.setProperty('--gy', (50 + y * 50).toFixed(1) + '%');
        el.style.setProperty('--go', Math.min(1, Math.abs(x) + Math.abs(y)).toFixed(2));
      });
    },
  });
  startTrail();
  if (matchMedia('(hover: hover)').matches) $$('.nav__links a, .foot nav a').forEach((a) => a.addEventListener('pointerenter', () => decode(a, a.dataset.text || a.textContent, 380)));
  const toast = $('#toast');
  startStorm(() => {
    mindLoop?.storm();
    for (let i = 0; i < 6; i++) setTimeout(() => sound.fire(), i * 110);
    toast.textContent = 'Neural storm unleashed. Scroll up to watch it.';
    if ($('#split').getBoundingClientRect().bottom > 0) toast.textContent = 'Neural storm unleashed.';
    toast.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => toast.classList.remove('on'), 2600);
  });
}

$('#year').textContent = new Date().getFullYear();
