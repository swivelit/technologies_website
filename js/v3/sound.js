/* Optional ambient sound, off by default. A low pad, a heartbeat thump locked to the
   Swico orb's pulse, and soft notes for neuron clicks and field ripples. Web Audio only. */

const PERIOD = 1 / 0.63;                 // matches the orb shader: fract(uTime * .63)
const SCALE = [0, 3, 5, 7, 10, 12, 15];  // minor pentatonic-ish, in semitones

export function createSound(getT0) {
  let ctx = null, master, bus, on = false, timer = 0, beatGain = 0.35, nextBeat = -1;

  function init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3; comp.connect(master);
    bus = ctx.createGain(); bus.gain.value = 0.9; bus.connect(comp);

    // pad: three soft oscillators through a slowly breathing low-pass
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.6;
    const pg = ctx.createGain(); pg.gain.value = 0.05; lp.connect(pg); pg.connect(bus);
    [55, 82.41, 110].forEach((f, i) => { const o = ctx.createOscillator(); o.type = i === 1 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = (i - 1) * 7; o.connect(lp); o.start(); });
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 170; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    return true;
  }

  function thump(when, s) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'sine'; f.type = 'lowpass'; f.frequency.value = 180;
    o.frequency.setValueAtTime(92, when); o.frequency.exponentialRampToValueAtTime(40, when + 0.2);
    g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(0.55 * s, when + 0.014); g.gain.exponentialRampToValueAtTime(0.0001, when + 0.34);
    o.connect(f); f.connect(g); g.connect(bus); o.start(when); o.stop(when + 0.36);
  }

  // schedule lub-dub a little ahead, aligned to the shader clock (performance.now based)
  function schedule() {
    if (!on || !ctx) return;
    const t0 = getT0(); if (t0 == null) return;
    const nowPerf = performance.now(), horizon = 0.25;
    const tSec = (nowPerf - t0) / 1000;
    let k = Math.floor(tSec / PERIOD);
    if (nextBeat < 0) nextBeat = k;
    for (; nextBeat <= k + 1; nextBeat++) {
      for (const [ph, s] of [[0.06, 1], [0.27, 0.62]]) {
        const tb = (nextBeat + ph) * PERIOD;
        const ahead = tb - tSec;
        if (ahead >= -0.01 && ahead <= horizon + PERIOD) thump(ctx.currentTime + Math.max(0, ahead), s * beatGain);
      }
    }
  }

  function note(freq, dur, vol, type = 'sine', when = ctx.currentTime) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(vol, when + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(bus); o.start(when); o.stop(when + dur + 0.05);
  }

  return {
    get on() { return on; },
    async toggle() {
      if (!ctx && !init()) return false;
      on = !on;
      if (on) {
        await ctx.resume();
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setTargetAtTime(0.85, ctx.currentTime, 0.4);
        nextBeat = -1; schedule(); timer = setInterval(schedule, Math.round(PERIOD * 1000 * 0.9));
      } else {
        clearInterval(timer);
        master.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
        setTimeout(() => { if (!on) ctx.suspend(); }, 700);
      }
      return on;
    },
    focus(isSwico) { beatGain = isSwico ? 1 : 0.35; },
    fire() { if (on) { note(660, 0.5, 0.05); note(990, 0.7, 0.03, 'sine', ctx.currentTime + 0.06); } },
    ripple(xNorm) {
      if (!on) return;
      const step = SCALE[Math.max(0, Math.min(SCALE.length - 1, Math.floor(xNorm * SCALE.length)))];
      const f = 220 * Math.pow(2, step / 12);
      note(f, 1.4, 0.09, 'triangle'); note(f * 2, 0.9, 0.025);
    },
    whoosh() {
      if (!on) return;
      const n = ctx.createBufferSource(), len = ctx.sampleRate * 0.9, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      n.buffer = buf;
      const f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
      f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2400, t + 0.45); f.frequency.exponentialRampToValueAtTime(500, t + 0.9);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      n.connect(f); f.connect(g); g.connect(bus); n.start(t);
    },
  };
}
