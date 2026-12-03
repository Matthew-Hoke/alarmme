// Run: node test/clock.test.mjs
// The clock face's geometry: hand angles, where the alarm hand points, and the sleep arc.
import { polar, handAngles, hourAngle, arcPath, sleepArc, pointAngle, dialMinutes, nearestHalf, soonestHalf, timeAngles, glide } from '../clock.js';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('clock');
const at = (h, m, s = 0) => new Date(2026, 11, 2, h, m, s);

check('12 o\'clock is straight up', polar(0, 50), [100, 50]);
check('3 o\'clock is right', polar(90, 50), [150, 100]);
check('6 o\'clock is down', polar(180, 50), [100, 150]);
check('noon: all hands up', handAngles(at(12, 0)), { h: 0, m: 0, s: 0 });
check('3:00', handAngles(at(15, 0)).h, 90);
check('7:30: the hour hand is halfway to 8', handAngles(at(7, 30)).h, 225);
check('seconds sweep', handAngles(new Date(2026, 11, 2, 9, 0, 15, 500)).s, 93);
check('the minute hand glides with the seconds', handAngles(at(9, 10, 30)).m, 63);
check('alarm hand: 7:30 AM and 7:30 PM point the same way', [hourAngle(at(7, 30).getTime()), hourAngle(at(19, 30).getTime())], [225, 225]);

const p = arcPath(0, 90, 50);
check('a quarter arc, clockwise', p, 'M100 50A50 50 0 0 1 150 100');
ok('more than half: the long way round', / 0 1 1 /.test(arcPath(0, 270, 50)));
ok('wraps past 12', arcPath(300, 30, 50).endsWith(`${polar(30, 50).join(' ')}`));
check('no arc for no time', arcPath(45, 45, 50), '');

const now = at(23, 30).getTime();
ok('sleep arc: 11:30 PM to 7:30 AM', sleepArc(now, at(31, 30).getTime()).startsWith(`M${polar(345, 93.5).join(' ')}`));
check('no arc 12+ hours out', sleepArc(now, now + 13 * 3600e3), '');
check('no arc for a past alarm or none', [sleepArc(now, now - 1000), sleepArc(now, null)], ['', '']);

// dragging the rim to set an alarm
check('a point above the centre is 12, right is 3, below is 6, left is 9', [pointAngle(0, 0, 0, -5), pointAngle(0, 0, 5, 0), pointAngle(0, 0, 0, 5), pointAngle(0, 0, -5, 0)], [0, 90, 180, 270]);
check('the dial in 5-minute steps: 3 o\'clock, 7:30, a hair past 3, just before 12', [dialMinutes(90), dialMinutes(225), dialMinutes(91.2), dialMinutes(359.5)], [180, 450, 180, 0]);
check('2.5 degrees is one 5-minute step', dialMinutes(92.5), 185);
check('dragging stays in the same half of the day', [nearestHalf(420, 400), nearestHalf(420, 1120)], [420, 1140]);
check('dragging past 12 flips AM and PM', [nearestHalf(10, 710), nearestHalf(710, 730), nearestHalf(5, 1435)], [730, 710, 5]);
check('first touch at 9 PM: 7 means 7 AM, 10 means 10 PM', [soonestHalf(420, 21 * 60), soonestHalf(600, 21 * 60)], [420, 1320]);
check('first touch at noon: 7 means 7 PM', soonestHalf(420, 12 * 60), 1140);
check('touching the time it is now means 12 hours on', soonestHalf(180, 180), 900);

// the hands glide to the alarm you're setting
check('7:30 AM and 7:30 PM put the hands in the same place', [timeAngles(450), timeAngles(1170)], [{ h: 225, m: 180 }, { h: 225, m: 180 }]);
check('a hand glides part of the way, the short way round', [glide(350, 10, 0.5), glide(10, 350, 0.5), glide(90, 180, 0.5)], [0, 0, 135]);
check('k = 1 arrives; a hair away snaps', [glide(40, 200, 1), glide(199.98, 200, 0.1)], [200, 200]);

done();
