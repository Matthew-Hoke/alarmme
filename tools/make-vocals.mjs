// Run: node tools/make-vocals.mjs
// Makes vocals.js: the sung words of the alarm song, as a channel-vocoder "fingerprint".
// 1. tools/say-words.ps1 says each word with Windows' built-in voice into tools/.words/*.wav.
// 2. Each word is split into frequency bands and the loudness of every band is measured every
//    5 ms, plus how hissy each moment is (the "s", "t", "f" sounds).
// 3. sounds.js plays those band loudnesses back over a synth note at the tune's pitch: the
//    robotic "AI singing". Only these numbers are published, not the recordings.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WORDS } from '../song.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const WAVS = join(HERE, '.words');

// The vocoder's bands: 16, evenly spaced on a log scale. sounds.js uses the same ones.
export const NB = 16, LO = 150, HI = 6000, Q = 4, FPS = 200;
export const CENTERS = Array.from({ length: NB }, (_, b) => Math.round(LO * (HI / LO) ** (b / (NB - 1))));

const missing = WORDS.filter((w) => !existsSync(join(WAVS, `${w}.wav`)));
if (missing.length) {
  console.log(`saying ${missing.length} words with the Windows voice…`);
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(HERE, 'say-words.ps1'),
    '-Words', missing.join(','), '-Out', WAVS], { stdio: 'inherit' });
}

function readWav(file) {
  const b = readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error(`${file}: not a WAV`);
  let o = 12, sr = 0, bits = 0, ch = 0, data = null;
  while (o + 8 <= b.length) {
    const id = b.toString('ascii', o, o + 4), size = b.readUInt32LE(o + 4);
    if (id === 'fmt ') { ch = b.readUInt16LE(o + 10); sr = b.readUInt32LE(o + 12); bits = b.readUInt16LE(o + 22); }
    if (id === 'data') data = b.subarray(o + 8, o + 8 + size);
    o += 8 + size + (size & 1);
  }
  if (bits !== 16 || ch !== 1 || !data) throw new Error(`${file}: want 16-bit mono`);
  const x = new Float32Array(data.length / 2);
  for (let i = 0; i < x.length; i++) x[i] = data.readInt16LE(i * 2) / 32768;
  return { sr, x };
}

// RBJ band-pass (0 dB peak), as [b0, b2, a1, a2] (b1 = 0).
export function bandpass(f, q, sr) {
  const w = (2 * Math.PI * f) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al;
  return [al / a0, -al / a0, (-2 * Math.cos(w)) / a0, (1 - al) / a0];
}

function analyse(word) {
  const { sr, x } = readWav(join(WAVS, `${word}.wav`));
  const hop = Math.round(sr / FPS);
  // trim silence: keep from the first to the last 5 ms that's within 40 dB of the loudest
  const nF = Math.floor(x.length / hop);
  const fr = Array.from({ length: nF }, (_, f) => { let s = 0; for (let i = f * hop; i < (f + 1) * hop; i++) s += x[i] * x[i]; return Math.sqrt(s / hop); });
  const top = Math.max(...fr), keep = fr.map((v) => v > top * 0.01);
  const f0 = Math.max(0, keep.indexOf(true) - 1), f1 = Math.min(nF, keep.lastIndexOf(true) + 2);
  const frames = f1 - f0;
  // band loudness per frame (RMS over 10 ms around each frame)
  const env = Array.from({ length: frames }, () => new Float32Array(NB));
  for (let b = 0; b < NB; b++) {
    const [b0, b2, a1, a2] = bandpass(CENTERS[b], Q, sr);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    const y = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) {
      const v = b0 * x[i] + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
    }
    for (let f = 0; f < frames; f++) {
      const c = (f0 + f) * hop + hop / 2, from = Math.max(0, c - hop), to = Math.min(x.length, c + hop);
      let s = 0; for (let i = from; i < to; i++) s += y[i] * y[i];
      env[f][b] = Math.sqrt(s / Math.max(1, to - from));
    }
  }
  // how hissy each frame is: zero crossings per sample
  const hiss = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let z = 0; const from = (f0 + f) * hop;
    for (let i = from + 1; i < from + hop; i++) if ((x[i] >= 0) !== (x[i - 1] >= 0)) z++;
    hiss[f] = Math.min(1, Math.max(0, (z / hop - 0.12) / 0.25));
  }
  // bytes: frames (2), then per frame NB band levels (0..255 = -60..0 dB of the word's loudest band) and hiss
  let peak = 0; for (const e of env) for (const v of e) peak = Math.max(peak, v);
  const out = new Uint8Array(2 + frames * (NB + 1));
  out[0] = frames & 255; out[1] = frames >> 8;
  for (let f = 0; f < frames; f++) {
    for (let b = 0; b < NB; b++) {
      const db = 20 * Math.log10(Math.max(1e-9, env[f][b] / peak));
      out[2 + f * (NB + 1) + b] = Math.round(Math.min(1, Math.max(0, (db + 60) / 60)) * 255);
    }
    out[2 + f * (NB + 1) + NB] = Math.round(hiss[f] * 255);
  }
  return { out, ms: Math.round((frames * 1000) / FPS) };
}

const lines = [];
for (const w of WORDS) {
  const { out, ms } = analyse(w);
  lines.push(`  ${/^[a-z]+$/.test(w) ? w : JSON.stringify(w)}: '${Buffer.from(out).toString('base64')}', // ${ms} ms`);
}
writeFileSync(join(ROOT, 'vocals.js'), `// vocals.js: made by tools/make-vocals.mjs. Don't edit by hand.
// The alarm song's sung words as vocoder data: for each word, its loudness in ${NB} frequency bands
// every ${1000 / FPS} ms, plus how hissy it is. sounds.js sings them over the tune ("AI singing").
// Bytes per word: frame count (2, little-endian), then per frame ${NB} band levels (0..255 = -60..0 dB) and hiss (0..255).
export const FPS = ${FPS};
export const Q = ${Q};
export const CENTERS = [${CENTERS.join(', ')}];
export const WORD_DATA = {
${lines.join('\n')}
};
`);
console.log(`vocals.js: ${WORDS.length} words`);
