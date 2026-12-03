// Run: node test/nlp.test.mjs
// Setting an alarm by typing it: times, days, "in 20 minutes", "45 min before my first class",
// "every weekday at 7", and helpful errors.
import { parseAlarm } from '../nlp.js';
import { suite } from './lib/t.mjs';

const { check, done } = suite('nlp');
// Wednesday 2 December 2026, 10:00 PM (local time)
const NOW = new Date(2026, 11, 2, 22, 0);
const classes = { 1: '09:00', 3: '09:00', 5: '10:30', 2: '11:00', 4: '11:00' }; // Mon/Wed 9:00, Tue/Thu 11:00, Fri 10:30
const opts = { now: NOW, firstClass: (d) => classes[d] || null };
const p = (t, o = opts) => parseAlarm(t, o);

// ---- times and days
check('tomorrow 6:45', p('tomorrow 6:45'), { kind: 'once', key: '2026-12-03', time: '06:45' });
check('a bare time already gone today: tomorrow', p('7'), { kind: 'once', key: '2026-12-03', time: '07:00' });
check('6:45 am', p('wake me up at 6:45 am'), { kind: 'once', key: '2026-12-03', time: '06:45' });
check('7am (no space)', p('7am'), { kind: 'once', key: '2026-12-03', time: '07:00' });
check('7 p.m. tomorrow', p('7 p.m. tomorrow'), { kind: 'once', key: '2026-12-03', time: '19:00' });
check('24-hour 18:30', p('18:30'), { kind: 'once', key: '2026-12-03', time: '18:30' });
check('compact 630', p('630'), { kind: 'once', key: '2026-12-03', time: '06:30' });
check('compact 0645', p('set alarm for 0645'), { kind: 'once', key: '2026-12-03', time: '06:45' });
check('tonight 11', p('tonight 11'), { kind: 'once', key: '2026-12-02', time: '23:00' });
check('noon', p('noon'), { kind: 'once', key: '2026-12-03', time: '12:00' });
check('half past 6', p('half past 6'), { kind: 'once', key: '2026-12-03', time: '06:30' });
check('quarter to 7', p('quarter to 7'), { kind: 'once', key: '2026-12-03', time: '06:45' });
check('friday 7am', p('fri 7am'), { kind: 'once', key: '2026-12-04', time: '07:00' });
check('on Saturday at 9', p('on Saturday at 9'), { kind: 'once', key: '2026-12-05', time: '09:00' });
check('Wednesday (today) at 10 PM has passed: next Wednesday', p('wednesday 6:00'), { kind: 'once', key: '2026-12-09', time: '06:00' });
check('next friday', p('next friday 8'), { kind: 'once', key: '2026-12-04', time: '08:00' });
check('morning hint', p('tomorrow morning 8'), { kind: 'once', key: '2026-12-03', time: '08:00' });
const lunch = { ...opts, now: new Date(2026, 11, 2, 12, 30) };
check('"3" at lunchtime is a nap: 3 PM today', p('3', lunch), { kind: 'once', key: '2026-12-02', time: '15:00' });
check('"7" at 10 AM is tomorrow morning', p('7', { ...opts, now: new Date(2026, 11, 2, 10, 0) }), { kind: 'once', key: '2026-12-03', time: '07:00' });
check('curly apostrophes and caps', p('TOMORROW’S 6:45 AM'), { kind: 'once', key: '2026-12-03', time: '06:45' });

// ---- relative
check('in 20 minutes', p('in 20 minutes'), { kind: 'once', key: '2026-12-02', time: '22:20' });
check('in an hour', p('in an hour'), { kind: 'once', key: '2026-12-02', time: '23:00' });
check('in 1.5 hours', p('in 1.5 hours'), { kind: 'once', key: '2026-12-02', time: '23:30' });
check('in 2h 30m crosses midnight', p('in 2h 30m'), { kind: 'once', key: '2026-12-03', time: '00:30' });
check('in half an hour', p('in half an hour'), { kind: 'once', key: '2026-12-02', time: '22:30' });

// ---- before my first class
check('45 min before my first class: tomorrow (Thursday 11:00)', p('45 min before my first class'), { kind: 'once', key: '2026-12-03', time: '10:15', before: { mins: 45, dow: 4 } });
check('an hour before class on friday', p('an hour before class on friday'), { kind: 'once', key: '2026-12-04', time: '09:30', before: { mins: 60, dow: 5 } });
check('1 hour 30 min before my first class tomorrow', p('1 hour 30 minutes before my first class tomorrow'), { kind: 'once', key: '2026-12-03', time: '09:30', before: { mins: 90, dow: 4 } });
check('no class that day', p('30 min before class saturday').error, 'No class on Saturday.');
check('no amount', p('before my first class').error.startsWith('How long before?'), true);
check('no classes at all', p('30 min before class', { now: NOW, firstClass: () => null }).error.startsWith('No class in the next week'), true);

// ---- every week
check('every weekday at 7', p('every weekday at 7'), { kind: 'weekly', days: [1, 2, 3, 4, 5], time: '07:00' });
check('weekdays 6:30', p('weekdays 6:30'), { kind: 'weekly', days: [1, 2, 3, 4, 5], time: '06:30' });
check('every day 8', p('every day at 8'), { kind: 'weekly', days: [0, 1, 2, 3, 4, 5, 6], time: '08:00' });
check('weekends 10', p('weekends at 10'), { kind: 'weekly', days: [0, 6], time: '10:00' });
check('mondays and wednesdays', p('mondays and wednesdays 7:15'), { kind: 'weekly', days: [1, 3], time: '07:15' });
check('every tues', p('every tues 8'), { kind: 'weekly', days: [2], time: '08:00' });
check('tues alone is once', p('tues 8'), { kind: 'once', key: '2026-12-08', time: '08:00' });

// ---- errors
check('nothing typed', p('').error.startsWith('Type when'), true);
check('no time', p('tomorrow').error.startsWith('Add a time'), true);
check('not a time', p('25:00').error.startsWith('That isn'), true);
check('13 pm', p('13 pm').error.startsWith('That isn'), true);
check('too far', p('in 30 hours').error.startsWith('That\'s more than a day'), true);
check('today, already gone', p('today 6am').error, 'That time has already passed today.');

done();
