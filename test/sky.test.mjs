// Run: node test/sky.test.mjs
// The sky under the clock: where the sun or moon is for a time of day, and its colours.
import { skyAt, skyLook, skyWord, arcPoint, mix, COLORS } from '../sky.js';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('sky');
const hm = (h, m = 0) => h * 60 + m;

check('7 AM: the sun, just up on the left', [skyAt(hm(7)).body, skyAt(hm(7)).t < 0.1], ['sun', true]);
check('noon: the sun at the top, no glow', [skyAt(hm(12)).t, skyAt(hm(12)).glow], [0.5, 0]);
check('5:59 PM: still the sun, far right, setting', [skyAt(hm(17, 59)).body, skyAt(hm(17, 59)).t > 0.99, skyAt(hm(17, 59)).setting], ['sun', true, true]);
check('6 PM: the moon rises on the left', [skyAt(hm(18)).body, skyAt(hm(18)).t], ['moon', 0]);
check('midnight: the moon at the top', [skyAt(0).body, skyAt(0).t], ['moon', 0.5]);
check('5:55 AM: the moon, far right', [skyAt(hm(5, 55)).body, skyAt(hm(5, 55)).t > 0.99], ['moon', true]);
ok('the sun moves right through the day', [7, 9, 12, 15, 17].every((h, i, a) => !i || skyAt(hm(h)).t > skyAt(hm(a[i - 1])).t));
ok('the glow grows as the sun sinks', skyAt(hm(16, 30)).glow === 0 && skyAt(hm(17)).glow > 0.3 && skyAt(hm(17, 45)).glow > skyAt(hm(17)).glow);
check('no jump at sunset or sunrise: the same ember sky either side', [skyLook(hm(17, 59)).sky === skyLook(hm(18)).sky || skyLook(hm(17, 59)).glow > 0.98, skyLook(hm(18)).sky, skyLook(hm(6)).sky], [true, COLORS.ember, COLORS.ember]);
check('noon: a gold sun with rays in a day sky, no stars', [skyLook(hm(12)).sun, skyLook(hm(12)).rays, skyLook(hm(12)).sky, skyLook(hm(12)).stars], [COLORS.noon, 1, COLORS.day, 0]);
ok('sunset: the sun is red-orange and its rays are nearly gone', skyLook(hm(17, 55)).sun !== COLORS.noon && skyLook(hm(17, 55)).rays < 0.2 && mix(COLORS.noon, COLORS.set, 1) === COLORS.set);
check('sunrise is orange, not red', skyLook(hm(6)).sun, COLORS.rise);
check('11 PM: a night sky full of stars, no rays', [skyLook(hm(23)).sky, skyLook(hm(23)).stars, skyLook(hm(23)).rays], [COLORS.night, 1, 0]);
ok('stars fade in after sunset', skyLook(hm(18, 10)).stars < skyLook(hm(18, 40)).stars && skyLook(hm(18, 45)).stars === 1);
check('the arc: left end, top, right end', [arcPoint(0), arcPoint(0.5), arcPoint(1)], [[8, 72], [175, 24], [342, 72]]);
check('mixing colours', [mix('#000000', '#ffffff', 0.5), mix('#102030', '#102030', 0.7), mix('#000000', '#ff0000', 2)], ['#808080', '#102030', '#ff0000']);
check('words for the time of day', [5.5, 6.5, 9, 13, 17.5, 18.5, 22, 2].map((h) => skyWord(h * 60)), ['Sunrise', 'Sunrise', 'Morning', 'Afternoon', 'Sunset', 'Sunset', 'Night', 'Night']);
check('times wrap round the day', [skyAt(1440 + hm(12)).t, skyAt(-60).body], [0.5, 'moon']);

done();
