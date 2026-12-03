// Run: node test/briefing.test.mjs
// The morning briefing: the time, the weather, every class today (up to three named), the streak.
import { briefing } from '../briefing.js';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('briefing');
const calc = { name: 'Calc II', timeText: '9:00 AM', place: 'Room 210' };
const bio = { name: 'Bio', timeText: '11:00 AM', place: '' };
const lab = { name: 'Chem Lab', timeText: '2:00 PM', place: 'Lab 3' };
const wx = "It's 41 degrees and clear, with a high of 55.";

check('a normal day', briefing({ name: 'Sam', timeText: '7:02 AM', weatherLine: wx, classes: [calc, bio], streak: 4 }),
  "Good morning, Sam. It's 7:02 AM. It's 41 degrees and clear, with a high of 55. 2 classes today: Calc II at 9:00 AM in Room 210 and Bio at 11:00 AM. 4 days in a row up on the first alarm.");
check('one class', briefing({ timeText: '7:02 AM', classes: [calc] }), "Good morning. It's 7:02 AM. One class today: Calc II at 9:00 AM in Room 210.");
check('no classes, no weather', briefing({ timeText: '9:15 AM' }), "Good morning. It's 9:15 AM. No classes today.");
const five = [calc, bio, lab, { name: 'History', timeText: '3:00 PM' }, { name: 'Gym', timeText: '4:00 PM' }];
check('five classes: three named, then how many more', briefing({ timeText: '7 AM', classes: five }),
  "Good morning. It's 7 AM. 5 classes today: Calc II at 9:00 AM in Room 210, Bio at 11:00 AM, Chem Lab at 2:00 PM in Lab 3, and 2 more.");
ok('a 1-day streak is not spoken', !/in a row/.test(briefing({ classes: [calc], streak: 1 })));
ok('rain later is added when the weather line does not say it', /60 percent chance of rain today\./.test(briefing({ weatherLine: wx, rainPop: 60 })));
ok('not twice when it already says umbrella', !/percent chance/.test(briefing({ weatherLine: `${wx} Take an umbrella.`, rainPop: 80 })));
ok('a low chance is left out', !/percent chance/.test(briefing({ weatherLine: wx, rainPop: 10 })));
ok('class names are cleaned of extra spaces', /Calc II at/.test(briefing({ classes: [{ name: '  Calc   II ', timeText: '9:00 AM' }] })));
ok('a normal day stays short enough to say (under 45 words)', briefing({ name: 'Sam', timeText: '7:02 AM', weatherLine: wx, classes: [calc, bio], streak: 4 }).split(' ').length < 45);

done();
