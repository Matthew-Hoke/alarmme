// Run: node test/clock.test.mjs
// The clock face's geometry: hand angles, where the alarm hand points, and the sleep arc.
import { polar, handAngles, hourAngle, arcPath, sleepArc } from '../clock.js';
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

done();
