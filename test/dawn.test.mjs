// Run: node test/dawn.test.mjs
// The gentle wake-up: louder and brighter over time, bells more often and higher, the sunrise
// colours, and the haptic taps speeding up.
import { dawnCurve, dawnNotes, chordAt, CHORDS, SCALE, sunriseColor, hapticEvery, hapticLength, WINDOWS } from '../dawn.js';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('dawn');
const a = dawnCurve(0), m = dawnCurve(0.5), z = dawnCurve(1);
ok('starts almost silent and dark', a.gain < 0.05 && a.cutoff < 300);
ok('gets louder, and faster towards the end', m.gain < (a.gain + z.gain) / 2 && z.gain > 0.45 && z.gain <= 0.6);
ok('opens from warm lows to crisp highs', a.cutoff === 220 && z.cutoff > 6000 && m.cutoff > a.cutoff && m.cutoff < z.cutoff);
ok('bells come more often', a.bellEvery > m.bellEvery && m.bellEvery > z.bellEvery && z.bellEvery >= 2);
check('out of range is clamped', dawnCurve(2), dawnCurve(1));
check('choices: off, 3, 5, 10 minutes', WINDOWS, [0, 3, 5, 10]);

const notes = dawnNotes(300);
ok('a 5-minute dawn has bells all the way through', notes.length > 40 && notes[0].t < 3 && notes[notes.length - 1].t > 290, String(notes.length));
ok('every bell is in the scale', notes.every((n) => SCALE.includes(n.midi)));
const avg = (xs) => xs.reduce((s, n) => s + n.midi, 0) / xs.length;
ok('the bells climb higher as it gets lighter', avg(notes.slice(-10)) > avg(notes.slice(0, 10)) + 6);
const gaps = (xs) => xs.slice(1).map((n, i) => n.t - xs[i].t);
ok('and come closer together', avg(gaps(notes.slice(-10)).map((g) => ({ midi: g }))) < avg(gaps(notes.slice(0, 10)).map((g) => ({ midi: g }))));
ok('they get louder too', notes[notes.length - 1].vel > notes[0].vel);
check('same seed, same dawn', JSON.stringify(dawnNotes(120, 3)), JSON.stringify(dawnNotes(120, 3)));
check('chords change every 12 seconds and loop', [chordAt(0), chordAt(13), chordAt(48)], [CHORDS[0], CHORDS[1], CHORDS[0]]);

check('sunrise colours: black, then solar gold', [sunriseColor(0), sunriseColor(1)], ['#000000', '#e9a23b']);
// 0.25 is exactly the indigo stop (#0b0820): blue is its strongest channel.
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const [ir, ig, ib] = rgb(sunriseColor(0.25));
ok('indigo early, crimson in the middle', sunriseColor(0.25) === '#0b0820' && ib > ir && ib > ig && sunriseColor(0.62) === '#5a1f2e');
ok('always a solid colour', [0, 0.1, 0.33, 0.5, 0.71, 0.9, 1].every((p) => /^#[0-9a-f]{6}$/.test(sunriseColor(p))));
ok('taps speed up and get longer', hapticEvery(0) === 8 && hapticEvery(1) === 1.5 && hapticLength(1) > hapticLength(0));

done();
