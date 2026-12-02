// Run: node test/sounds.test.mjs
// The alarm song: five levels of one loop (4 sung bars + a break), with the AI voice singing in it.
import { renderLevel, voiceStems, singWord, lineAt, LEVELS, LOOP, LINES, E, SR, wavBytes } from '../sounds.js';
import { TUNE, WORDS } from '../song.js';
import { CENTERS, Q, WORD_DATA } from '../vocals.js';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('sounds');
const rms = (b, from, to) => { let s = 0; for (let i = from; i < to; i++) s += b[i] * b[i]; return Math.sqrt(s / Math.max(1, to - from)); };
const peak = (b, from, to) => { let m = 0; for (let i = from; i < to; i++) m = Math.max(m, Math.abs(b[i])); return m; };
const sung = Math.round(32 * E * SR);

// ---- the song
check('one word per note', TUNE.every((n) => typeof n[3] === 'string'), true);
check('every sung word has voice data', WORDS.filter((w) => !WORD_DATA[w]), []);
check('four lines of words', LINES.length, 4);
ok('a loop is 8 to 12 seconds', LOOP > 8 && LOOP < 12, LOOP.toFixed(2));
check('the words on screen follow the song', [lineAt(0.1), lineAt(8 * E + 0.1), lineAt(31 * E), lineAt(33 * E)], [0, 1, 3, -1]);

// ---- five levels
check('five levels', LEVELS.length, 5);
const { low } = voiceStems();
let last = 0;
for (let l = 0; l < 5; l++) {
  const b = renderLevel(l);
  check(`level ${l}: one loop long`, b.length, Math.round(LOOP * SR));
  ok(`level ${l}: starts with sound (no dead air at the top)`, peak(b, 0, Math.round(0.05 * SR)) > 0.02);
  ok(`level ${l}: ends quietly, so it loops and steps up cleanly`, peak(b, b.length - 20, b.length) < 0.01);
  ok(`level ${l}: never past full scale`, peak(b, 0, b.length) <= 1);
  const loud = rms(b, 0, sung);
  ok(`level ${l}: louder than level ${l - 1}`, loud > last * 1.15, `${loud.toFixed(3)} vs ${last.toFixed(3)}`);
  last = loud;
  let xy = 0, xx = 0, yy = 0;
  for (let i = 0; i < sung; i++) { xy += b[i] * low[i]; xx += b[i] * b[i]; yy += low[i] * low[i]; }
  const voice = xy / Math.sqrt(xx * yy);
  ok(`level ${l}: the voice is clearly in it${l >= 3 ? ' (over the chaos)' : ''}`, voice > (l >= 3 ? 0.3 : 0.5), voice.toFixed(2));
}
ok('level 4 is pushed hard', last > 0.6, last.toFixed(3));
check('same sound every time', rms(renderLevel(2), 0, SR), rms(renderLevel(2), 0, SR));

// ---- the singer: each sung word keeps the sound of the spoken word (its spectrum, band by band)
const NB = CENTERS.length;
const sungSpectrum = (x) => CENTERS.map((f) => {
  const w = (2 * Math.PI * f) / SR, al = Math.sin(w) / (2 * Q), a0 = 1 + al;
  const b0 = al / a0, b2 = -al / a0, a1 = (-2 * Math.cos(w)) / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, s = 0;
  for (const v of x) { const y = b0 * v + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; s += y * y; }
  return 10 * Math.log10(s / x.length + 1e-12);
});
const spokenSpectrum = (word) => {
  const b = Uint8Array.from(atob(WORD_DATA[word]), (c) => c.charCodeAt(0)), F = b[0] | (b[1] << 8);
  return Array.from({ length: NB }, (_, k) => {
    let s = 0;
    for (let f = 0; f < F; f++) s += (10 ** (((b[2 + f * (NB + 1) + k] / 255) * 60 - 60) / 20)) ** 2;
    return 10 * Math.log10(s / F + 1e-12);
  });
};
const corr = (a, b) => {
  const ma = a.reduce((x, y) => x + y) / a.length, mb = b.reduce((x, y) => x + y) / b.length;
  let xy = 0, xx = 0, yy = 0;
  a.forEach((v, i) => { xy += (v - ma) * (b[i] - mb); xx += (v - ma) ** 2; yy += (b[i] - mb) ** 2; });
  return xy / Math.sqrt(xx * yy);
};
const worst = Math.min(...WORDS.map((w) => corr(sungSpectrum(singWord(w, 196, 0.45)), spokenSpectrum(w))));
ok('every sung word sounds like the spoken word (spectrum match)', worst > 0.7, worst.toFixed(2));
ok('the singer is on pitch (a sung G3 is about 196 Hz)', (() => {
  const x = singWord('no', 196, 0.6), from = Math.round(0.2 * SR), to = Math.round(0.5 * SR);
  let best = 0, bestLag = 0;
  for (let lag = 100; lag < 400; lag++) { let s = 0; for (let i = from; i < to; i++) s += x[i] * x[i + lag]; if (s > best) { best = s; bestLag = lag; } }
  return Math.abs(SR / bestLag - 196) < 6;
})());

// ---- WAV files
const wav = new DataView(wavBytes(new Float32Array([0, 1, -1])));
check('WAV header: 16-bit mono at SR', [wav.getUint16(22, true), wav.getUint32(24, true), wav.getUint16(34, true)], [1, SR, 16]);
check('WAV samples clip to 16-bit', [wav.getInt16(46, true), wav.getInt16(48, true)], [32767, -32767]);

done();
