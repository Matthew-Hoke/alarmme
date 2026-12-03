// Run: node test/ics.test.mjs
// Importing classes from a calendar file: weekly events, repeated single events, folded lines,
// escaped text, and what's left out (all-day, cancelled, past terms, one-offs).
import { classesFromIcs, parseEvents, icsDate } from '../ics.js';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('ics');
const NOW = new Date(2026, 0, 5, 12, 0);
const ICS = [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//School portal//EN',
  'BEGIN:VEVENT', 'SUMMARY:MATH 221 Calculus II', 'LOCATION:Math 204', 'DTSTART;TZID=America/Chicago:20260112T090000',
  'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;UNTIL=20260508T235959Z', 'END:VEVENT',
  'BEGIN:VEVENT', 'SUMMARY:Biology Lab\\, Section 3', 'LOCATION:Sci', ' ence 112', 'DTSTART:20260113T143000', 'RRULE:FREQ=WEEKLY;BYDAY=TU', 'END:VEVENT',
  // Old term: ended before now
  'BEGIN:VEVENT', 'SUMMARY:Last fall', 'DTSTART:20250901T080000', 'RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20251212T000000Z', 'END:VEVENT',
  // Each meeting exported on its own: Thursday 11:00 twice
  'BEGIN:VEVENT', 'SUMMARY:History 101', 'DTSTART:20260115T110000', 'END:VEVENT',
  'BEGIN:VEVENT', 'SUMMARY:History 101', 'DTSTART:20260122T110000', 'END:VEVENT',
  // One-off, all-day, cancelled: left out
  'BEGIN:VEVENT', 'SUMMARY:Dentist', 'DTSTART:20260120T100000', 'END:VEVENT',
  'BEGIN:VEVENT', 'SUMMARY:Spring break', 'DTSTART;VALUE=DATE:20260316', 'RRULE:FREQ=WEEKLY;COUNT=1', 'END:VEVENT',
  'BEGIN:VEVENT', 'SUMMARY:Cancelled seminar', 'STATUS:CANCELLED', 'DTSTART:20260114T160000', 'RRULE:FREQ=WEEKLY', 'END:VEVENT',
  'END:VCALENDAR'].join('\r\n');

const got = classesFromIcs(ICS, NOW);
check('three classes found', got.map((c) => c.name), ['MATH 221 Calculus II', 'Biology Lab, Section 3', 'History 101']);
check('weekly with days', got[0], { name: 'MATH 221 Calculus II', days: [1, 3, 5], time: '09:00', place: 'Math 204' });
check('folded lines and escapes', [got[1].name, got[1].place, got[1].days, got[1].time], ['Biology Lab, Section 3', 'Science 112', [2], '14:30']);
check('repeated single events become a class', [got[2].days, got[2].time], [[4], '11:00']);
check('UTC times move to local time', icsDate('20260112T150000Z').date.getTime(), Date.UTC(2026, 0, 12, 15, 0));
check('dates without a time are all-day', icsDate('20260316').allDay, true);
check('not a date', icsDate('soon'), null);
check('events read', parseEvents(ICS).length, 8);
check('garbage in, nothing out', classesFromIcs('hello\nworld', NOW), []);
const many = ['BEGIN:VCALENDAR', ...Array.from({ length: 60 }, (_, i) => `BEGIN:VEVENT\nSUMMARY:C${i}\nDTSTART:20260112T0${i % 10}0000\nRRULE:FREQ=WEEKLY\nEND:VEVENT`), 'END:VCALENDAR'].join('\n');
check('at most 40 classes', classesFromIcs(many, NOW).length, 40);
ok('names are capped', classesFromIcs(`BEGIN:VEVENT\nSUMMARY:${'x'.repeat(90)}\nDTSTART:20260112T090000\nRRULE:FREQ=WEEKLY\nEND:VEVENT`, NOW)[0].name.length === 40);

done();
