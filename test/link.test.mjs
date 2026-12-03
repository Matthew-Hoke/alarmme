// Run: node test/link.test.mjs
// The wake link carries the whole setup to Safari, and only a newer copy replaces what's saved.
import { pack, unpack, linkData, wakeLink, readLink, applyLink } from '../link.js';
import { cleanSemester } from '../semester.js';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('link');
const now = new Date(2027, 0, 12, 12);
const sem = cleanSemester({
  start: '2027-01-11', end: '2027-05-07', ready: 75, breaks: [{ from: '2027-03-15', to: '2027-03-19' }],
  classes: [{ name: 'Calc II', days: [1, 3, 5], time: '09:00', place: 'Math 204' }, { name: 'Écologie', days: [2, 4], time: '10:30' }],
  days: [{ mode: 'off', time: '07:00' }, { mode: 'auto', time: '07:00' }, { mode: 'auto', time: '07:00' }, { mode: 'auto', time: '07:00' },
    { mode: 'auto', time: '07:00' }, { mode: 'auto', time: '07:00' }, { mode: 'manual', time: '10:15' }],
}, now);
const home = { name: 'Alex', stopWith: 'hops', ramp: 20, sirenMax: 3, sem, editedAt: 1_800_000_000_000 };

check('pack round trip with accents', unpack(pack({ a: 'Écologie ✓' })), { a: 'Écologie ✓' });
const url = wakeLink('https://example.github.io/alarmme/', home);
ok('link starts with the app address', url.startsWith('https://example.github.io/alarmme/?wake=1&d='));
ok('link is short enough for a Shortcut', url.length < 1200, `${url.length} characters`);
ok('link is URL-safe', /^[A-Za-z0-9_-]+$/.test(new URL(url).searchParams.get('d')));

const got = readLink(new URL(url).searchParams, now);
check('name', got.name, 'Alex');
check('turn-off method', got.stopWith, 'hops');
check('walk 30 steps survives the link', readLink(new URL(wakeLink('https://x.test/', { ...home, stopWith: 'walk' })).searchParams, now).stopWith, 'walk');
check('ramp', got.ramp, 20);
check('loudest siren', got.sirenMax, 3);
check('stamp', got.editedAt, home.editedAt);
check('semester dates', [got.sem.start, got.sem.end], ['2027-01-11', '2027-05-07']);
check('breaks', got.sem.breaks, sem.breaks);
check('get-ready time', got.sem.ready, 75);
check('classes', got.sem.classes.map((c) => [c.name, c.days, c.time, c.place]), sem.classes.map((c) => [c.name, c.days, c.time, c.place]));
check('day modes', got.sem.days, sem.days);

const safari = { name: '', editedAt: 0 };
ok('a newer link is applied', applyLink(safari, new URL(url).searchParams, now));
check('applied classes', safari.sem.classes.length, 2);
ok('an older link is ignored', !applyLink({ editedAt: home.editedAt + 1 }, new URL(url).searchParams, now));
ok('a broken link is ignored', !applyLink({ editedAt: 0 }, new URLSearchParams('wake=1&d=%%%'), now));
ok('a link with no setup is ignored', readLink(new URLSearchParams('wake=1'), now) === null);

// Anything in a link is cleaned: a hand-edited link can't sneak in odd values.
const evil = linkData(home);
evil.n = 'x'.repeat(200) + '\u0007';
evil.m = 'explode';
evil.r = 5;
evil.x = 99;
evil.s.c.push(['<b>', '19', '9999', ''], ['', '1', '0900', '']);
const bad = readLink(new URLSearchParams(`d=${pack(evil)}`), now);
check('long name capped', bad.name.length, 24);
check('unknown method -> type check', bad.stopWith, 'type');
check('odd ramp -> 40 s', bad.ramp, 40);
check('siren capped at max', bad.sirenMax, 4);
check('bad class days and times repaired, empty names dropped', bad.sem.classes.map((c) => [c.name, c.days, c.time]).slice(2),
  [['<b>', [1], '09:00']]);

done();
