// Run: node test/sounds.test.mjs
// The alarm tune: five levels, each one loop of "tune, then a quiet gap for the voice".
import { renderLevel, cycle, LEVELS, SR, wavBytes } from '../sounds.js';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('sounds');
const rms = (b, from, to) => { let s = 0; for (let i = from; i < to; i++) s += b[i] * b[i]; return Math.sqrt(s / Math.max(1, to - from)); };
const peak = (b, from, to) => { let m = 0; for (let i = from; i < to; i++) m = Math.max(m, Math.abs(b[i])); return m; };

check('five levels', LEVELS.length, 5);
let last = 0;
for (let l = 0; l < 5; l++) {
  const b = renderLevel(l), c = cycle(l), m = Math.round(c.music * SR);
  check(`level ${l}: one loop long`, b.length, Math.round(c.len * SR));
  ok(`level ${l}: the tune is 6 to 9 seconds`, c.music >= 6 && c.music <= 9, c.music.toFixed(2));
  ok(`level ${l}: a gap of at least 3.5 s for the voice`, c.len - c.music > 3.49);
  ok(`level ${l}: the gap is silent (after a short fade)`, peak(b, m + Math.round(0.35 * SR), b.length) === 0);
  ok(`level ${l}: the loop starts with sound (no dead air at the top)`, peak(b, 0, Math.round(0.05 * SR)) > 0.05);
  ok(`level ${l}: never past full scale`, peak(b, 0, b.length) <= 1);
  const loud = rms(b, 0, m);
  ok(`level ${l}: louder than level ${l - 1}`, loud > last * 1.15, `${loud.toFixed(3)} vs ${last.toFixed(3)}`);
  last = loud;
}
ok('level 4 is pushed hard (as loud as the old siren\'s top level, nearly)', last > 0.7, last.toFixed(3));
check('same sound every time', rms(renderLevel(2), 0, SR), rms(renderLevel(2), 0, SR));
const wav = new DataView(wavBytes(new Float32Array([0, 1, -1])));
check('WAV header: 16-bit mono at SR', [wav.getUint16(22, true), wav.getUint32(24, true), wav.getUint16(34, true)], [1, SR, 16]);
check('WAV samples clip to 16-bit', [wav.getInt16(46, true), wav.getInt16(48, true)], [32767, -32767]);

done();
