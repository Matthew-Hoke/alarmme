// Run: node test/semester.test.mjs
// A semester of class-based alarms. Dates are local time; 2027-01-12 is a Tuesday.
import { DAY_SHORT, sceneTimes, alarmStreak, newSemester, cleanSemester, cleanClass, classesOn, firstClass, wakeFor, weekPlan, breakOn,
  alarmOn, nextAlarm, cleanOnce, cleanOneOffs, setOneOff, dropOneOff, wakeToday, clockAlarms, daysText, semesterProgress, addDays, dayKeyOf,
  fromMin, toMin } from '../semester.js';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('semester');
const at = (y, mo, d, h = 12, mi = 0) => new Date(y, mo - 1, d, h, mi);
const strip = (c) => ({ name: c.name, days: c.days, time: c.time });

// A spring semester: Jan 11 - May 7, spring break Mar 15-19.
const sem = cleanSemester({
  start: '2027-01-11', end: '2027-05-07', ready: 90,
  breaks: [{ from: '2027-03-15', to: '2027-03-19' }],
  classes: [
    { name: 'Calc II', days: [1, 3, 5], time: '09:00', place: 'Math 204' },
    { name: 'Biology', days: [2, 4], time: '10:30' },
    { name: 'Art History', days: [2, 4], time: '13:00' },
    { name: 'Lab', days: [3], time: '08:00' },
  ],
});
check('test date is a Tuesday', DAY_SHORT[at(2027, 1, 12).getDay()], 'Tue');

// ---- cleaning
const fresh = newSemester(at(2027, 1, 4));
check('new semester starts today', fresh.start, '2027-01-04');
check('new semester is 16 weeks', fresh.end, addDays('2027-01-04', 111));
check('new semester: every day on auto', fresh.days.every((d) => d.mode === 'auto'), true);
check('junk becomes a new semester', cleanSemester('junk', at(2027, 1, 4)).start, '2027-01-04');
check('reversed dates are swapped', [cleanSemester({ start: '2027-05-01', end: '2027-01-01' }).start], ['2027-01-01']);
check('impossible dates are refused', cleanSemester({ start: '2027-02-30' }, at(2027, 1, 4)).start, '2027-01-04');
check('class with no days is dropped', cleanSemester({ classes: [{ name: 'X', days: [] }] }).classes.length, 0);
check('class with no name is dropped', cleanSemester({ classes: [{ name: '  ', days: [1] }] }).classes.length, 0);
check('class days cleaned and sorted', cleanClass({ name: 'A', days: [5, 1, 1, 9, -1, '3'] }).days, [1, 3, 5]);
check('class name capped', cleanClass({ name: 'x'.repeat(99), days: [1] }).name.length, 40);
check('bad class time gets 9:00', cleanClass({ name: 'A', days: [1], time: '9am' }).time, '09:00');
check('odd ready time becomes 90', cleanSemester({ ready: 17 }).ready, 90);
check('control characters removed', cleanClass({ name: 'Calc\nII', days: [1] }).name, 'Calc II');

// ---- each weekday
check('Monday classes', classesOn(sem, 1).map((c) => c.name), ['Calc II']);
check('Wednesday: earliest first', classesOn(sem, 3).map((c) => c.name), ['Lab', 'Calc II']);
check('Tuesday first class', firstClass(sem, 2).name, 'Biology');
check('Monday wake: 90 min before 9:00', wakeFor(sem, 1).time, '07:30');
check('Wednesday wake: 90 min before the 8:00 lab', wakeFor(sem, 3).time, '06:30');
check('Tuesday wake: 90 min before 10:30', wakeFor(sem, 2).time, '09:00');
check('Saturday: no class, no alarm', [wakeFor(sem, 6).time, wakeFor(sem, 6).source], [null, 'none']);
const manual = cleanSemester({ ...sem, days: sem.days.map((d, i) => (i === 6 ? { mode: 'manual', time: '10:00' } : d)) });
check('Saturday set by hand', [wakeFor(manual, 6).time, wakeFor(manual, 6).source], ['10:00', 'manual']);
const friOff = cleanSemester({ ...sem, days: sem.days.map((d, i) => (i === 5 ? { mode: 'off', time: '07:00' } : d)) });
check('Friday switched off', wakeFor(friOff, 5).time, null);
check('earlier get-ready time', wakeFor(cleanSemester({ ...sem, ready: 45 }), 1).time, '08:15');
check('a very early class never goes before midnight', fromMin(toMin('00:30') - 90), '00:00');
check('week plan has 7 days', weekPlan(sem).length, 7);

// ---- dates
check('inside the semester', alarmOn(sem, null, '2027-01-12').time, '09:00');
check('before the semester', alarmOn(sem, null, '2027-01-05').reason, 'before');
check('after the semester', alarmOn(sem, null, '2027-05-10').reason, 'after');
check('spring break', alarmOn(sem, null, '2027-03-16').reason, 'break');
ok('break lookup', breakOn(sem, '2027-03-19') && !breakOn(sem, '2027-03-20'));
check('one-day change', alarmOn(sem, { day: '2027-01-12', time: '06:00' }, '2027-01-12').time, '06:00');
check('one-day skip', alarmOn(sem, { day: '2027-01-12', time: null }, '2027-01-12').reason, 'skipped');

let n = nextAlarm(sem, null, at(2027, 1, 12, 6, 0));
check('Tue 6:00 -> today 9:00', [n.key, n.time, n.first.name], ['2027-01-12', '09:00', 'Biology']);
n = nextAlarm(sem, null, at(2027, 1, 12, 9, 30));
check('Tue 9:30 -> Wed 6:30 (lab)', [n.key, n.time, n.first.name], ['2027-01-13', '06:30', 'Lab']);
n = nextAlarm(sem, null, at(2027, 1, 15, 8, 0));
check('Fri after the alarm -> Mon (weekend has no classes)', [DAY_SHORT[n.day], n.key], ['Mon', '2027-01-18']);
n = nextAlarm(sem, null, at(2027, 3, 12, 8, 0));
check('Fri before spring break -> Mon after it', n.key, '2027-03-22');
n = nextAlarm(sem, null, at(2027, 1, 1, 8, 0));
check('before the semester -> its first Monday', n.key, '2027-01-11');
check('after the semester -> no alarm', nextAlarm(sem, null, at(2027, 5, 7, 12, 0)), null);
n = nextAlarm(sem, { day: '2027-01-13', time: null }, at(2027, 1, 12, 10, 0));
check('skipping Wednesday -> Thursday', n.key, '2027-01-14');
n = nextAlarm(sem, { day: '2027-05-15', time: '08:00' }, at(2027, 5, 8, 12, 0));
check('a one-day alarm after the semester still rings', [n.key, n.once], ['2027-05-15', true]);
check('no classes, all auto: no alarm', nextAlarm(newSemester(at(2027, 1, 4)), null, at(2027, 1, 4)), null);
check('old one-day change dropped', cleanOnce({ day: '2027-01-11', time: '05:00' }, at(2027, 1, 12)), null);
check('today\'s one-day change kept', cleanOnce({ day: '2027-01-12', time: '05:00' }, at(2027, 1, 12)).time, '05:00');

// ---- one-time alarms (Set new alarm on Today): a list, one per date
let list = setOneOff([], '2027-01-12', '06:15', at(2027, 1, 12, 1));
list = setOneOff(list, '2027-01-14', '11:00', at(2027, 1, 12, 1));
check('two one-time alarms, by date', list.map((o) => o.day), ['2027-01-12', '2027-01-14']);
check('a one-time alarm replaces the weekly one that day', alarmOn(sem, list, '2027-01-12').time, '06:15');
check('days without one keep the weekly alarm', alarmOn(sem, list, '2027-01-13').time, '06:30');
check('setting a date again replaces it', setOneOff(list, '2027-01-14', '07:00', at(2027, 1, 12, 1)).find((o) => o.day === '2027-01-14').time, '07:00');
check('next alarm sees the list', nextAlarm(sem, list, at(2027, 1, 12, 5, 0)).time, '06:15');
check('after the one-time alarm today: the weekly Wednesday', nextAlarm(sem, list, at(2027, 1, 12, 7, 0)).key, '2027-01-13');
check('removing one', dropOneOff(list, '2027-01-12', at(2027, 1, 12, 1)).map((o) => o.day), ['2027-01-14']);
check('past dates fall off the list', cleanOneOffs(list, at(2027, 1, 13)).map((o) => o.day), ['2027-01-14']);
check('an old single one-day change still reads', cleanOneOffs({ day: '2027-01-14', time: '05:00' }, at(2027, 1, 12)), [{ day: '2027-01-14', time: '05:00' }]);
check('junk in the list is dropped', cleanOneOffs([null, 5, { day: 'x' }, { day: '2027-01-14', time: '99:99' }], at(2027, 1, 12)), [{ day: '2027-01-14', time: null }]);
check('at most 14', cleanOneOffs(Array.from({ length: 20 }, (_, i) => ({ day: addDays('2027-01-12', i), time: '07:00' })), at(2027, 1, 12)).length, 14);
check('a one-time alarm on a weekend with no class', nextAlarm(sem, setOneOff([], '2027-01-16', '10:00', at(2027, 1, 15)), at(2027, 1, 15, 12)).key, '2027-01-16');

// ---- the wake link (a Clock alarm just went off): ring, unless it's a day the Clock can't know is off
let w = wakeToday(sem, null, at(2027, 1, 12, 9, 2));
check('class day: rings, scored from the alarm time', [w.ring, w.scheduledAt], [true, at(2027, 1, 12, 9, 0).getTime()]);
w = wakeToday(sem, null, at(2027, 1, 12, 8, 50));
check('Clock rang before the alarmMe time: scored from now', w.scheduledAt, at(2027, 1, 12, 8, 50).getTime());
check('spring break: quiet', [wakeToday(sem, null, at(2027, 3, 16, 7)).ring, wakeToday(sem, null, at(2027, 3, 16, 7)).reason], [false, 'break']);
check('after the semester: quiet', wakeToday(sem, null, at(2027, 6, 1, 7)).reason, 'after');
check('skipped day: quiet', wakeToday(sem, [{ day: '2027-01-12', time: null }], at(2027, 1, 12, 7)).ring, false);
check('Saturday, no class (a Clock alarm you made): rings', wakeToday(sem, null, at(2027, 1, 16, 9)).ring, true);
check('a one-time alarm during the break: rings', wakeToday(sem, [{ day: '2027-03-16', time: '08:00' }], at(2027, 3, 16, 8)).ring, true);

// ---- the iPhone Clock alarms to make once a semester
const clock = clockAlarms(sem);
check('one Clock alarm per distinct time', clock.map((c) => c.time), ['06:30', '07:30', '09:00']);
check('6:30 on Wednesday', clock[0].days, [3]);
check('7:30 on Mon and Fri', clock[1].days, [1, 5]);
check('9:00 on Tue and Thu', clock[2].days, [2, 4]);
check('backups 5 and 10 minutes later', clock[1].backups, ['07:35', '07:40']);
check('days text', [daysText([1, 3, 5]), daysText([1, 2, 3, 4, 5]), daysText([0, 6]), daysText([0, 1, 2, 3, 4, 5, 6])],
  ['Mon, Wed, Fri', 'Weekdays', 'Weekends', 'Every day']);
check('Sunday listed last', daysText([0, 1]), 'Mon, Sun');

// ---- progress
check('before', semesterProgress(sem, at(2027, 1, 4)).state, 'before');
check('week 1', semesterProgress(sem, at(2027, 1, 11)).week, 1);
check('week 2', semesterProgress(sem, at(2027, 1, 18)).week, 2);
check('17 weeks long', semesterProgress(sem, at(2027, 1, 18)).weeks, 17);
check('after', semesterProgress(sem, at(2027, 5, 8)).state, 'after');
check('day key', dayKeyOf(at(2027, 1, 12)), '2027-01-12');

// ---- first-alarm streak (weekends and breaks don't break it)
const hits = (...keys) => new Set(keys);
check('streak: Thu + Fri, checked Sat', alarmStreak(sem, hits('2027-01-14', '2027-01-15'), at(2027, 1, 16)), 2);
check('streak: Fri, weekend, Mon morning before the alarm', alarmStreak(sem, hits('2027-01-15'), at(2027, 1, 18, 6)), 1);
check('streak: Fri + Mon', alarmStreak(sem, hits('2027-01-15', '2027-01-18'), at(2027, 1, 18, 12)), 2);
check('streak: missed Thu breaks it', alarmStreak(sem, hits('2027-01-13', '2027-01-15'), at(2027, 1, 15, 12)), 1);
check('streak: across spring break', alarmStreak(sem, hits('2027-03-12', '2027-03-22'), at(2027, 3, 22, 12)), 2);
check('streak: none', alarmStreak(sem, hits(), at(2027, 1, 15, 12)), 0);
check('classes keep their details', strip(sem.classes[0]), { name: 'Calc II', days: [1, 3, 5], time: '09:00' });

// ---- the smart-home Sunrise scene, before each Clock alarm
check('scene 15 min before', sceneTimes([{ time: '07:30', days: [1, 3, 5] }], 15), [{ time: '07:15', days: [1, 3, 5], alarm: '07:30' }]);
check('before a 00:10 alarm: the evening before', sceneTimes([{ time: '00:10', days: [1, 2] }], 20), [{ time: '23:50', days: [0, 1], alarm: '00:10' }]);
check('Sunday 00:05 alarm: Saturday evening scene', sceneTimes([{ time: '00:05', days: [0] }], 15)[0].days, [6]);

done();
