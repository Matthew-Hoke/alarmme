// sounds.js: alarmMe's alarm, built in code (no audio files to download).
// A short original song (song.js) with an AI voice singing the words over it: a vocoder plays each
// word's sound fingerprint (vocals.js) over a synth note at the tune's pitch. Five levels, each
// louder and more chaotic, with the voice always on top. Level 4 is hard-clipped at full scale:
// the loudest a phone speaker can be driven at a given volume setting.
// The voice is part of the sound itself, so nothing (like the phone's speech) can cut the alarm off.
import { BPM, EIGHTHS, TUNE, CHORDS, LINES } from './song.js';
import { FPS, Q, CENTERS, WORD_DATA } from './vocals.js';

export const SR = 44100;
export const E = 30 / BPM;          // seconds per eighth note
export const LOOP = EIGHTHS * E;    // one loop of the song, seconds (4 sung bars + a break)
export { LINES };

// What each level adds. peak: loudest music sample before clipping; drive > 1 pushes the music past
// full scale into clipping (louder); voice: the singer's level; high: a second voice an octave up;
// dip: how far the music drops under each sung word.
export const LEVELS = [
  { peak: 0.5, drive: 1, voice: 0.6, high: 0, dip: 0.45 },      // 0: soft mallets, the AI sings softly
  { peak: 0.7, drive: 1, voice: 0.75, high: 0, dip: 0.45 },     // 1: + bass and hi-hats
  { peak: 0.9, drive: 1.4, voice: 0.85, high: 0.4, dip: 0.5 },  // 2: + bright lead, kick, clap; two voices
  { peak: 1, drive: 2.4, voice: 0.95, high: 0.45, dip: 0.6 },   // 3: driven lead, alarm beeps, noise
  { peak: 1, drive: 5, voice: 1, high: 0.5, dip: 0.6 },         // 4: full chaos, hard-clipped
];

// Which sung line is playing t seconds into the loop (0-3), or -1 during the break.
export const lineAt = (t) => { const bar = Math.floor((((t % LOOP) + LOOP) % LOOP) / (8 * E)); return bar < 4 ? bar : -1; };

const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const ms = (s) => Math.round(s * SR);

// The same "random" noise every time, so every copy of the alarm sounds the same.
function noise(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) / 4294967296) * 2 - 1; };
}

// ---------------------------------------------------------------- instruments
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
    buf[i0 + i] += v * amp * Math.min(1, i / fade, (n - i) / fade) * (0.75 + 0.25 * Math.exp((-10 * i) / SR));
  }
}
function bass(buf, at, dur, f, amp) {
  const i0 = ms(at), n = ms(dur), fade = ms(0.01), w = (2 * Math.PI * f) / SR;
  for (let i = 0; i < n && i0 + i < buf.length; i++) {
    buf[i0 + i] += (Math.tanh(1.6 * Math.sin(w * i)) / Math.tanh(1.6)) * amp * Math.min(1, i / fade, (n - i) / fade) * Math.exp((-3 * i) / SR);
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
// Noise burst, high-passed (first difference): a clap when long, a hi-hat when short; rise > 0 swells.
function hiss(buf, at, dur, decay, amp, rnd, rise = 0) {
  const i0 = ms(at), n = ms(dur);
  let prev = 0;
  for (let i = 0; i < n && i0 + i < buf.length; i++) {
    const x = rnd(), v = x - prev;
    prev = x;
    const env = rise ? (i / n) ** rise : Math.exp((-decay * i) / SR);
    buf[i0 + i] += v * 0.5 * amp * env;
  }
}

// ---------------------------------------------------------------- the singer (channel vocoder)
const NB = CENTERS.length;
// RBJ band-pass (0 dB peak) for each band: b0, b2, a1, a2 (b1 = 0). tools/make-vocals.mjs measured
// the words through the same bands.
const BP = new Float64Array(NB * 4);
CENTERS.forEach((f, b) => {
  const w = (2 * Math.PI * f) / SR, al = Math.sin(w) / (2 * Q), a0 = 1 + al;
  BP.set([al / a0, -al / a0, (-2 * Math.cos(w)) / a0, (1 - al) / a0], b * 4);
});
const decoded = {};
function word(w) {
  if (decoded[w]) return decoded[w];
  const bytes = Uint8Array.from(atob(WORD_DATA[w]), (c) => c.charCodeAt(0));
  const frames = bytes[0] | (bytes[1] << 8), lvl = new Float32Array(frames * NB), hissy = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    for (let b = 0; b < NB; b++) { const v = bytes[2 + f * (NB + 1) + b]; lvl[f * NB + b] = v ? 10 ** (((v / 255) * 60 - 60) / 20) : 0; }
    hissy[f] = bytes[2 + f * (NB + 1) + NB] / 255;
  }
  return (decoded[w] = { frames, lvl, hissy });
}
// Band-limited sawtooth correction (polyBLEP).
function blep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
// Sings one word at pitch f for dur seconds, starting at `at`. The word is stretched to fit the
// note: its start and end keep their speed (so consonants stay clear), the vowel takes up the rest.
function sing(buf, at, dur, f, w, rnd) {
  const W = word(w), natural = W.frames / FPS, D = dur * 0.95, n = ms(D), i0 = ms(at);
  const on = Math.min(0.3 * natural, 0.08), off = Math.min(0.3 * natural, 0.1);
  const src = natural >= D ? (t) => (t * natural) / D
    : (t) => (t < on ? t : t > D - off ? natural - (D - t) : on + ((t - on) * (natural - on - off)) / (D - on - off));
  const X1 = new Float64Array(NB), X2 = new Float64Array(NB), Y1 = new Float64Array(NB), Y2 = new Float64Array(NB);
  const fol = new Float64Array(NB).fill(0.05), target = new Float64Array(NB), FA = 1 - Math.exp(-1 / (0.008 * SR));
  const pre = ms(0.02); // run the carrier through the bands first, so the first moment isn't a blast
  let phase = 0, h = 0;
  for (let i = -pre; i < n && i0 + i < buf.length; i++) {
    if (i >= 0 && i % 32 === 0) {
      const p = Math.min(W.frames - 1.001, Math.max(0, src(i / SR) * FPS)), fi = Math.floor(p), k = p - fi;
      for (let b = 0; b < NB; b++) target[b] = W.lvl[fi * NB + b] * (1 - k) + W.lvl[(fi + 1) * NB + b] * k;
      h = W.hissy[fi] * (1 - k) + W.hissy[fi + 1] * k;
    }
    const t = Math.max(0, i) / SR, vib = t > 0.12 ? 1 + 0.006 * Math.sin(2 * Math.PI * 5.5 * t) : 1, dt = (f * vib) / SR;
    phase += dt; if (phase >= 1) phase -= 1;
    const c = (2 * phase - 1 - blep(phase, dt)) * (1 - h) + rnd() * h * 0.9;
    let out = 0;
    for (let b = 0, j = 0; b < NB; b++, j += 4) {
      const y = BP[j] * c + BP[j + 1] * X2[b] - BP[j + 2] * Y1[b] - BP[j + 3] * Y2[b];
      X2[b] = X1[b]; X1[b] = c; Y2[b] = Y1[b]; Y1[b] = y;
      fol[b] += FA * (Math.abs(y) - fol[b]);
      out += y * Math.min(40, target[b] / (fol[b] * 1.11 + 1e-3));
    }
    if (i >= 0 && i0 + i >= 0) buf[i0 + i] += out * Math.min(1, i / ms(0.005), (n - i) / ms(0.012));
  }
}
// One word sung on its own (for tests and for listening): Float32Array at SR.
export function singWord(w, f, dur) { const b = new Float32Array(Math.round(dur * SR)); sing(b, 0, dur, f, w, noise(5)); return b; }
export const WORDS_SUNG = Object.keys(WORD_DATA);
const normalize = (b, to = 1) => { let m = 0; for (const v of b) m = Math.max(m, Math.abs(v)); if (m) for (let i = 0; i < b.length; i++) b[i] *= to / m; return b; };

// The sung part, made once and shared by every level: the voice, the same voice an octave up, and
// how loud the voice is at each moment (the music dips under it so the words come through).
let stems = null;
export function voiceStems() {
  if (stems) return stems;
  const n = ms(LOOP), low = new Float32Array(n), high = new Float32Array(n), rnd = noise(99);
  for (const [s, d, m, w] of TUNE) { sing(low, s * E, d * E, hz(m - 24), w, rnd); sing(high, s * E, d * E, hz(m - 12), w, rnd); }
  for (const b of [low, high]) { normalize(b); for (let i = 0; i < n; i++) b[i] = Math.tanh(2.5 * b[i]) / Math.tanh(2.5); } // even out loud and soft
  const duck = new Float32Array(n), a = 1 - Math.exp(-1 / (0.03 * SR));
  let e = 0;
  for (let i = 0; i < n; i++) { e += a * (Math.min(1, Math.abs(low[i]) * 3) - e); duck[i] = e; }
  return (stems = { low, high, duck });
}

// ---------------------------------------------------------------- one level of the song
const ARP = [1, 2, 3, 2, 3, 2, 1, 2]; // which chord note, each eighth
function music(level) {
  const buf = new Float32Array(ms(LOOP)), rnd = noise(level + 7);
  for (const [s, d, m] of TUNE) { // the tune, on instruments, high above the voice
    const at = s * E, dur = d * E;
    if (level <= 1) mallet(buf, at, dur, hz(m), 0.5);
    else if (level === 2) { lead(buf, at, dur * 0.92, hz(m), 0.3, 2.5); mallet(buf, at, dur, hz(m + 12), 0.2); }
    else if (level === 3) { lead(buf, at, dur * 0.85, hz(m), 0.4, 6); lead(buf, at, dur * 0.85, hz(m + 12), 0.14, 6); }
    else { lead(buf, at, dur * 0.8, hz(m), 0.5, 20); lead(buf, at, dur * 0.8, hz(m + 12), 0.25, 20); }
  }
  for (let bar = 0; bar < CHORDS.length; bar++) {
    const [root, ...notes] = CHORDS[bar], b0 = bar * 8 * E, brk = bar === 4, steps = brk ? 7 : 8; // the last eighth stays quiet
    for (let k = 0; k < steps; k++) if (level <= 2) mallet(buf, b0 + k * E, E, hz(notes[ARP[k] - 1]), level === 0 ? 0.22 : 0.18);
    if (level >= 1) for (let q = 0; q < (brk ? 3 : 4); q++) bass(buf, b0 + q * 2 * E, 2 * E * 0.9, hz(root), level >= 3 ? 0.4 : 0.3);
    if (level >= 1) for (let k = 0; k < steps; k++) hiss(buf, b0 + k * E + (level >= 2 ? E / 2 : 0), 0.04, 90, level >= 3 ? 0.3 : 0.18, rnd);
    if (level >= 2) {
      for (const k of brk ? [0, 2, 4, 5, 6] : [0, 2, 4, 6]) kick(buf, b0 + k * E, level >= 4 ? 0.7 : 0.55);
      for (const k of [2, 6]) hiss(buf, b0 + k * E, 0.16, 22, level >= 3 ? 0.55 : 0.4, rnd);
      if (brk) hiss(buf, b0, 7 * E, 0, level >= 3 ? 0.7 : 0.4, rnd, 2); // noise swell into the top of the loop
    }
    if (level >= 3) { // alarm beeps: on the off-beats while it sings, then a rapid burst in the break
      const beeps = brk ? [4, 4.5, 5, 5.5, 6, 6.5] : [1, 3, 5, 7];
      for (const k of beeps) lead(buf, b0 + k * E, E * 0.42, k % 1 ? 2050 : 2900, level >= 4 ? 0.3 : 0.18, 12);
      if (level >= 4 && !brk) for (const k of [1.5, 3.5, 5.5, 7.5]) lead(buf, b0 + k * E, E * 0.42, 2050, 0.3, 12);
    }
  }
  const L = LEVELS[level];
  return normalize(buf, L.peak * L.drive).map((v) => Math.max(-1, Math.min(1, v)));
}

// Returns Float32Array samples (mono, SR) for loudness level 0..4: one loop of the song.
export function renderLevel(level) {
  const L = LEVELS[level], buf = music(level), { low, high, duck } = voiceStems();
  const dip = L.dip, grit = level >= 4;
  for (let i = 0; i < buf.length; i++) {
    let v = (low[i] + high[i] * L.high) * L.voice;
    if (grit) v = Math.tanh(v * 2.2) / Math.tanh(2.2);
    buf[i] = Math.max(-1, Math.min(1, buf[i] * (1 - dip * duck[i]) + v));
  }
  const tail = ms(0.1); // the loop's last moment fades to nothing, so it loops (and steps up a level) cleanly
  for (let i = 0; i < tail; i++) buf[buf.length - 1 - i] *= i / tail;
  return buf;
}

// Nearly silent loop: keeps the audio running all night while alarmMe waits (see app.js).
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
