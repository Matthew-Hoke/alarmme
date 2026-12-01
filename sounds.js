// sounds.js: alarmMe's alarm, built in code (no audio files to download).
// One short original tune, arranged five ways, each louder, faster and harsher than the last.
// Every loop is a CYCLE: the tune, then a quiet gap. app.js has the voice talk in the gap, so you
// hear music, then a few words, then music again. Level 4 is the tune in hard-clipped square
// waves at full scale: the loudest a phone speaker can be driven at a given volume setting.

export const SR = 44100;

// The tune: 4 bars of eighth notes over C, Am, F, G. [start eighth, length in eighths, MIDI note]
const TUNE = [
  [0, 1, 76], [1, 1, 79], [2, 2, 84], [4, 1, 83], [5, 1, 84], [6, 2, 79],
  [8, 1, 76], [9, 1, 81], [10, 2, 84], [12, 1, 83], [13, 1, 81], [14, 2, 76],
  [16, 1, 77], [17, 1, 81], [18, 2, 84], [20, 1, 86], [21, 1, 84], [22, 2, 81],
  [24, 1, 79], [25, 1, 83], [26, 1, 86], [27, 1, 91], [28, 2, 89], [30, 2, 86],
];
const CHORDS = [[48, 60, 64, 67], [45, 57, 60, 64], [41, 53, 57, 60], [43, 55, 59, 62]]; // bass + 3 chord notes per bar
const ARP = [1, 2, 3, 2, 3, 2, 1, 2];                                                   // which chord note, each eighth
const EIGHTHS = 32;

// Each level: tempo, the gap after the tune (seconds, for the voice), and how hard it's pushed.
//   peak: the loudest sample before clipping; drive > 1 pushes past full scale into clipping (louder).
export const LEVELS = [
  { bpm: 112, gap: 4.5, peak: 0.6, drive: 1 },   // 0: soft mallets
  { bpm: 120, gap: 4.5, peak: 0.85, drive: 1 },  // 1: mallets, bass, hi-hats
  { bpm: 128, gap: 4, peak: 1, drive: 1.5 },     // 2: bright lead, kick and clap
  { bpm: 138, gap: 3.5, peak: 1, drive: 2.6 },   // 3: driven lead, alarm beeps between notes
  { bpm: 150, gap: 3.5, peak: 1, drive: 6 },     // 4: hard-clipped squares, everything, full scale
];

// Where the tune ends and the gap starts, and the whole loop's length, in seconds.
export function cycle(level) {
  const L = LEVELS[level];
  const music = (EIGHTHS * 30) / L.bpm;
  return { music, len: music + L.gap };
}

const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const ms = (s) => Math.round(s * SR);

// The same "random" noise every time, so every copy of the alarm sounds the same.
function noise(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) / 4294967296) * 2 - 1; };
}

// A struck bar (marimba-like): a few partials that ring and die away.
function mallet(buf, at, dur, f, amp) {
  const i0 = ms(at), n = ms(Math.min(dur + 0.3, 1.4)), attack = ms(0.002);
  for (const [ratio, gain, decay] of [[1, 1, 4.5], [4, 0.3, 16], [9.2, 0.07, 36]]) {
    const w = (2 * Math.PI * f * ratio) / SR;
    if (f * ratio > SR / 2.4) continue;
    for (let i = 0; i < n && i0 + i < buf.length; i++) {
      buf[i0 + i] += Math.sin(w * i) * gain * amp * Math.min(1, i / attack) * Math.exp((-decay * i) / SR);
    }
  }
}

// A held note. drive > 0 turns the sine into a near-square wave (louder, harsher).
function lead(buf, at, dur, f, amp, drive) {
  const i0 = ms(at), n = ms(dur), fade = ms(0.006), w = (2 * Math.PI * f) / SR, norm = drive > 0 ? Math.tanh(drive) : 1;
  for (let i = 0; i < n && i0 + i < buf.length; i++) {
    const v = drive > 0 ? Math.tanh(drive * Math.sin(w * i)) / norm : Math.sin(w * i);
    const env = Math.min(1, i / fade, (n - i) / fade) * (0.75 + 0.25 * Math.exp((-10 * i) / SR));
    buf[i0 + i] += v * amp * env;
  }
}

function bass(buf, at, dur, f, amp) {
  const i0 = ms(at), n = ms(dur), fade = ms(0.01), w = (2 * Math.PI * f) / SR;
  for (let i = 0; i < n && i0 + i < buf.length; i++) {
    const v = Math.tanh(1.6 * Math.sin(w * i)) / Math.tanh(1.6);
    buf[i0 + i] += v * amp * Math.min(1, i / fade, (n - i) / fade) * Math.exp((-3 * i) / SR);
  }
}

function kick(buf, at, amp) {
  const i0 = ms(at), n = ms(0.22);
  let phase = 0;
  for (let i = 0; i < n && i0 + i < buf.length; i++) {
    const t = i / SR;
    phase += (2 * Math.PI * (45 + 110 * Math.exp(-t * 30))) / SR;
    buf[i0 + i] += Math.sin(phase) * amp * Math.exp(-t * 14);
  }
}

// Noise burst, high-passed (first difference): a clap when long, a hi-hat when short.
function hiss(buf, at, dur, decay, amp, rnd) {
  const i0 = ms(at), n = ms(dur);
  let prev = 0;
  for (let i = 0; i < n && i0 + i < buf.length; i++) {
    const x = rnd(), v = x - prev;
    prev = x;
    buf[i0 + i] += v * 0.5 * amp * Math.exp((-decay * i) / SR);
  }
}

// Scales the tune to its level's peak (and past full scale when driven), then clips.
function finish(buf, musicEnd, { peak, drive }) {
  let top = 0;
  for (let i = 0; i < buf.length; i++) top = Math.max(top, Math.abs(buf[i]));
  const k = top ? (peak * drive) / top : 0;
  for (let i = 0; i < buf.length; i++) buf[i] = Math.max(-1, Math.min(1, buf[i] * k));
  // the gap: fade any ringing tail out quickly so the voice is clear, then silence
  const f0 = ms(musicEnd), f1 = Math.min(buf.length, f0 + ms(0.35));
  for (let i = f0; i < buf.length; i++) buf[i] *= i < f1 ? 1 - (i - f0) / (f1 - f0) : 0;
  return buf;
}

// Returns Float32Array samples (mono, SR) for loudness level 0..4: one cycle, tune then gap.
export function renderLevel(level) {
  const L = LEVELS[level], { music, len } = cycle(level), e = 30 / L.bpm; // e = seconds per eighth
  const buf = new Float32Array(ms(len));
  const rnd = noise(level + 7);

  for (const [s, d, m] of TUNE) {
    const at = s * e, dur = d * e;
    if (level <= 1) mallet(buf, at, dur, hz(m), 0.5);
    else if (level === 2) { lead(buf, at, dur * 0.92, hz(m), 0.32, 2.5); mallet(buf, at, dur, hz(m + 12), 0.22); }
    else if (level === 3) { lead(buf, at, dur * 0.85, hz(m), 0.42, 6); lead(buf, at, dur * 0.85, hz(m + 12), 0.14, 6); }
    else { lead(buf, at, dur * 0.8, hz(m), 0.5, 20); lead(buf, at, dur * 0.8, hz(m + 12), 0.25, 20); }
  }
  for (let bar = 0; bar < 4; bar++) {
    const [root, ...notes] = CHORDS[bar], b0 = bar * 8 * e;
    for (let k = 0; k < 8; k++) { // the chord, one note per eighth
      const at = b0 + k * e;
      if (level <= 2) mallet(buf, at, e, hz(notes[ARP[k] - 1]), level === 0 ? 0.22 : 0.18);
    }
    if (level >= 1) for (let q = 0; q < 4; q++) bass(buf, b0 + q * 2 * e, 2 * e * 0.9, hz(root), level >= 3 ? 0.4 : 0.3);
    if (level >= 1) for (let k = 0; k < 8; k++) hiss(buf, b0 + k * e + (level >= 2 ? e / 2 : 0), 0.04, 90, level >= 3 ? 0.3 : 0.18, rnd);
    if (level >= 2) for (let q = 0; q < 4; q++) {
      kick(buf, b0 + q * 2 * e, level >= 4 ? 0.7 : 0.55);
      if (q % 2) hiss(buf, b0 + q * 2 * e, 0.16, 22, level >= 3 ? 0.55 : 0.4, rnd);
    }
    if (level >= 3) for (let q = 0; q < 4; q++) { // alarm beeps on the off-beats
      lead(buf, b0 + q * 2 * e + e, e * 0.45, 2900, level >= 4 ? 0.3 : 0.18, 12);
      if (level >= 4) lead(buf, b0 + q * 2 * e + e * 1.5, e * 0.45, 2050, 0.3, 12);
    }
  }
  return finish(buf, music, L);
}

// Nearly silent loop. Playing it keeps iPhone's audio session open all night,
// so the alarm can start later without a tap and plays through the silent switch.
export function renderSilence() {
  const buf = new Float32Array(SR); // 1 s
  for (let i = 0; i < buf.length; i++) buf[i] = (i % 2 ? 1 : -1) / 32768; // inaudible dither
  return buf;
}

export function wavBlob(samples) {
  return new Blob([wavBytes(samples)], { type: 'audio/wav' });
}

// 16-bit mono WAV file bytes.
export function wavBytes(samples) {
  const n = samples.length;
  const ab = new ArrayBuffer(44 + n * 2);
  const v = new DataView(ab);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE');
  w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true);
  return ab;
}
