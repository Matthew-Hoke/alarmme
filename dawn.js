// dawn.js: the gentle wake-up before the alarm (only while alarmMe is open, "Lock in for tonight").
// For the last few minutes before the alarm, a soft generative soundscape fades in: a warm pad of
// slow chords, a breeze of filtered noise, and bell notes that come more often and climb higher as
// it gets closer. A low-pass filter opens from deep warmth to crisp highs. The screen goes from
// black through indigo and crimson to solar gold, and the phone taps (where it can) faster and
// faster. Then the alarm song takes over.
// The shapes (loudness, brightness, notes, colours, taps) are pure and tested in
// test/dawn.test.mjs; startDawn() plays them with Web Audio.

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const WINDOWS = [0, 3, 5, 10];          // minutes of gentle wake-up you can choose (0 = off)

// How far through the dawn (0 to 1) shapes everything. Loudness rises slowly, then faster.
export function dawnCurve(p) {
  p = clamp(p);
  return {
    gain: 0.02 + 0.5 * p * p,                    // quiet to medium (the song is louder)
    cutoff: Math.round(220 * Math.pow(30, p)),   // 220 Hz (warm) to 6.6 kHz (bright)
    bellEvery: 9 - 6.5 * p,                      // seconds between bells: 9 down to 2.5
    breeze: 0.06 + 0.16 * p,
  };
}

// Small seeded random numbers, so the same morning sounds the same in a test.
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
// D major pentatonic, from low to high.
export const SCALE = [50, 52, 54, 57, 59, 62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86];
// The bell notes over a dawn of `secs` seconds: [{ t, midi, vel }], climbing as it gets lighter.
export function dawnNotes(secs, seed = 7) {
  const r = rng(seed), out = [];
  let t = 1.5;
  while (t < secs) {
    const p = t / secs, top = 6 + Math.round(p * (SCALE.length - 7));
    const i = clamp(Math.floor(top - 6 + r() * 7), 0, SCALE.length - 1);
    out.push({ t: Math.round(t * 100) / 100, midi: SCALE[i], vel: Math.round((0.35 + 0.5 * p + r() * 0.15) * 100) / 100 });
    t += dawnCurve(p).bellEvery * (0.75 + r() * 0.5);
  }
  return out;
}
// The pad's chords, 12 seconds each: Dmaj9, Bm9, Gmaj9, A6sus (MIDI notes).
export const CHORDS = [[50, 57, 61, 64, 66], [47, 54, 57, 61, 62], [43, 50, 54, 57, 62], [45, 52, 54, 59, 62]];
export const chordAt = (t) => CHORDS[Math.floor(Math.max(0, t) / 12) % CHORDS.length];

// The sunrise on screen: black -> indigo -> violet -> crimson -> amber -> solar gold.
const STOPS = [[0, '#000000'], [0.25, '#0b0820'], [0.45, '#241038'], [0.62, '#5a1f2e'], [0.8, '#a8501f'], [1, '#e9a23b']];
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export function sunriseColor(p) {
  p = clamp(p);
  let i = 0;
  while (i < STOPS.length - 2 && p > STOPS[i + 1][0]) i++;
  const [p0, c0] = STOPS[i], [p1, c1] = STOPS[i + 1], f = (p - p0) / (p1 - p0);
  const a = hex(c0), b = hex(c1);
  return `#${a.map((v, k) => Math.round(v + (b[k] - v) * f).toString(16).padStart(2, '0')).join('')}`;
}

// Haptic taps: every 8 seconds at first, every 1.5 seconds at the end, a little longer each time.
export const hapticEvery = (p) => 8 - 6.5 * clamp(p);
export const hapticLength = (p) => Math.round(15 + 45 * clamp(p));

const freq = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Plays the dawn on an AudioContext, `secs` long, starting `from` seconds in (if alarmMe was
// reopened partway). Returns { stop(fadeSecs) }. Sounds are scheduled a few seconds ahead at a time.
export function startDawn(ctx, secs, from = 0) {
  const t0 = ctx.currentTime - from, out = ctx.createGain(), lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.Q.value = 0.7;
  lp.connect(out); out.connect(ctx.destination);
  const curve = (key) => Float32Array.from({ length: 64 }, (_, i) => dawnCurve(from / secs + (i / 63) * (1 - from / secs))[key]);
  const left = Math.max(0.5, secs - from);
  out.gain.setValueAtTime(dawnCurve(from / secs).gain, ctx.currentTime);
  out.gain.setValueCurveAtTime(curve('gain'), ctx.currentTime + 0.01, left);
  lp.frequency.setValueCurveAtTime(curve('cutoff'), ctx.currentTime + 0.01, left);
  // breeze: looped noise through a slowly moving band-pass
  const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = n.getChannelData(0);
  let b = 0;
  for (let i = 0; i < d.length; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 6; }
  const noise = ctx.createBufferSource(), band = ctx.createBiquadFilter(), bg = ctx.createGain(), lfo = ctx.createOscillator(), lfoG = ctx.createGain();
  noise.buffer = n; noise.loop = true; band.type = 'bandpass'; band.frequency.value = 700; band.Q.value = 0.6;
  lfo.frequency.value = 0.07; lfoG.gain.value = 400; lfo.connect(lfoG); lfoG.connect(band.frequency);
  bg.gain.setValueCurveAtTime(curve('breeze'), ctx.currentTime + 0.01, left);
  noise.connect(band); band.connect(bg); bg.connect(lp); noise.start(); lfo.start();
  const nodes = [noise, lfo];
  const notes = dawnNotes(secs);
  let doneTo = from, chordFrom = Math.floor(from / 12) * 12;
  const voice = (f, at, dur, peak, type = 'sine') => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + Math.min(0.02 + dur * 0.3, 3));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(lp); o.start(at); o.stop(at + dur + 0.05);
  };
  const schedule = () => {
    const until = Math.min(secs, ctx.currentTime - t0 + 6);
    for (const nt of notes) if (nt.t >= doneTo && nt.t < until) {
      voice(freq(nt.midi), t0 + nt.t, 4, 0.12 * nt.vel);
      voice(freq(nt.midi) * 2.76, t0 + nt.t, 1.6, 0.03 * nt.vel); // the bell's bright overtone
    }
    while (chordFrom < until) {
      for (const m of chordAt(chordFrom)) voice(freq(m), t0 + chordFrom, 14, 0.05, 'triangle');
      chordFrom += 12;
    }
    doneTo = until;
  };
  schedule();
  const timer = setInterval(schedule, 2000);
  return {
    stop(fade = 1.2) {
      clearInterval(timer);
      const now = ctx.currentTime;
      try { out.gain.cancelScheduledValues(now); out.gain.setValueAtTime(out.gain.value, now); out.gain.linearRampToValueAtTime(0, now + fade); } catch {}
      setTimeout(() => { for (const s of nodes) { try { s.stop(); } catch {} } try { out.disconnect(); } catch {} }, fade * 1000 + 100);
    },
  };
}
