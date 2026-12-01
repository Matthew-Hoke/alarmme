// Run: node test/why.test.mjs
// Type-your-why (typo-tolerant, word by word), saved reasons, bedtime line, mornings streak.
import { whyTarget, lev, wordClose, whyProgress, rememberWhy, bedtimeLine, dayKey, streak } from '../why.js';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('why');

check('no why: type "I am up"', whyTarget(''), 'I am up');
check('only punctuation: type "I am up"', whyTarget('!!!'), 'I am up');
check('why is the target', whyTarget('  Gym '), 'Gym');

check('edit distance', lev('kitten', 'sitting'), 3);
ok('short words must be exact', !wordClose('gym', 'gim'));
ok('4+ letters allow one typo', wordClose('build', 'biuld') === false && wordClose('build', 'buid'));
ok('8+ letters allow two typos', wordClose('prototype', 'prototpye'));
ok('too different', !wordClose('matters', 'mattress'));

let p = whyProgress('build something that matters', 'build somthing');
check('partial progress', [p.done, p.total, p.complete], [2, 4, false]);
p = whyProgress('build something that matters', 'Build something that matters.');
check('complete with capitals and a full stop', p.complete, true);
p = whyProgress('Gym!', 'gym');
check('punctuation in the target', p.complete, true);
p = whyProgress('Gym & coffee', 'gym coffee');
check('a symbol needs no typing', p.complete, true);
p = whyProgress('build something', 'something build');
check('words count in order', p.done, 0);
check('nothing typed', whyProgress('I am up', '').done, 0);

check('saved reasons: newest first, no repeats', rememberWhy(['Gym', 'work'], 'gym'), ['gym', 'work']);
check('saved reasons capped', rememberWhy(['a', 'b', 'c', 'd', 'e', 'f'], 'g').length, 6);
check('empty reason not saved', rememberWhy(['a'], '  '), ['a']);

check('bedtime line', bedtimeLine({ name: 'Alex', why: 'build something', time: '6:00 AM' }),
  "Alarm set for 6:00 AM. Tomorrow you're getting up to build something. Good night, Alex.");
check('bedtime line, no why or name', bedtimeLine({ name: '', why: '', time: '6:00 AM' }), 'Alarm set for 6:00 AM. Good night.');

const day = (d, h = 7) => new Date(2026, 11, d, h).getTime();
check('day key', dayKey(day(1)), '2026-12-01');
check('streak: today and yesterday', streak([day(5), day(4)], day(5, 20)), 2);
check('streak: not up yet today', streak([day(4), day(3)], day(5, 6)), 2);
check('streak: broken', streak([day(5), day(3)], day(5, 20)), 1);
check('streak: none', streak([], day(5)), 0);
check('streak: two alarms on one day count once', streak([day(5, 6), day(5, 7)], day(5, 20)), 1);

done();
