// Run: node test/radial.test.mjs
// The 24-hour drag dial and the estimated light-sleep moments.
import { angleOf, minutesOf, pointAngle, snap, dragTo, lightSleep, nearLight, sleepLength, norm } from '../radial.js';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('radial');
check('midnight at the top, 6 AM right, noon at the bottom, 6 PM left', [angleOf(0), angleOf(360), angleOf(720), angleOf(1080)], [0, 90, 180, 270]);
check('and back', [minutesOf(0), minutesOf(90), minutesOf(180), minutesOf(270), minutesOf(-90)], [0, 360, 720, 1080, 1080]);
check('a point straight up / right / down / left of the centre', [pointAngle(100, 100, 100, 0), pointAngle(100, 100, 200, 100), pointAngle(100, 100, 100, 200), pointAngle(100, 100, 0, 100)], [0, 90, 180, 270]);
check('snaps to 5 minutes', [snap(452), snap(453), snap(1438)], [450, 455, 0]);
check('normalises', [norm(-15), norm(1445)], [1425, 5]);
const d1 = dragTo(7 * 60, angleOf(7 * 60 + 20));
check('drag 7:00 -> 7:20 crosses one quarter hour', [d1.mins, d1.quarters, d1.hour], [440, 1, false]);
const d2 = dragTo(6 * 60 + 50, angleOf(7 * 60));
check('reaching the hour is a bigger tick', [d2.mins, d2.hour], [420, true]);
const d3 = dragTo(1435, angleOf(5));
check('dragging past midnight wraps (1 quarter crossed)', [d3.mins, d3.quarters], [5, 1]);
check('no movement, no tick', dragTo(420, angleOf(420)).quarters, 0);

const ls = lightSleep(23 * 60);
check('bed at 11 PM: light sleep about 5:15, 6:45, 8:15', ls.map((l) => l.mins), [5 * 60 + 15, 6 * 60 + 45, 8 * 60 + 15]);
check('after 6, 7.5 and 9 hours asleep', ls.map((l) => l.sleep), [360, 450, 540]);
check('7:00 is not near one; 6:50 is', [nearLight(23 * 60, 7 * 60), nearLight(23 * 60, 6 * 60 + 50)?.cycles], [null, 5]);
ok('works across midnight', nearLight(22 * 60 + 30, 4 * 60 + 45) !== null);
check('sleep length over midnight', sleepLength(23 * 60, 7 * 60), 480);

done();
