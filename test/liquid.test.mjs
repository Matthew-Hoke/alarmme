// Run: node test/liquid.test.mjs
// The liquid on the clock: the drops that chase your finger, and the ripple on the band.
import { makeDrops, stepDrops, placeDrops, ripple, spot, OUTER, DEPTH } from '../liquid.js';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('liquid');
const far = (drops, x, y) => Math.max(...drops.map((d) => Math.hypot(d.x - x, d.y - y)));

const drops = makeDrops();
check('18 drops, the same every run', [drops.length, JSON.stringify(makeDrops()) === JSON.stringify(drops)], [18, true]);
ok('big stiff drops lead, small loose ones trail', drops[0].r > drops[17].r && drops[0].k > drops[17].k && drops[0].orbit < drops[17].orbit);
ok('every drop is big enough to see', drops.every((d) => d.r >= 1.3));

placeDrops(drops, 100, 20);
check('placed drops start on the spot, at rest', [far(drops, 100, 20), drops.every((d) => d.vx === 0 && d.vy === 0)], [0, true]);
stepDrops(drops, 160, 100, 0.016, 0);
ok('one step: they set off towards the finger', drops.every((d) => d.x > 100 && d.y > 20));
ok('the stiff drop moves first', Math.hypot(drops[0].x - 100, drops[0].y - 20) > Math.hypot(drops[17].x - 100, drops[17].y - 20));
for (let i = 1; i <= 240; i++) stepDrops(drops, 160, 100, 0.016, i * 0.016);
ok('after 4 seconds they circle the finger, within their orbits', far(drops, 160, 100) < 14, String(far(drops, 160, 100)));
ok('and they keep moving (a swirl, not a full stop)', drops.some((d) => Math.hypot(d.vx, d.vy) > 1));
for (let i = 0; i < 400; i++) stepDrops(drops, 160, 100, 5, i); // a huge time step (a frozen tab) is capped
ok('a long pause never throws them off the dial', drops.every((d) => Number.isFinite(d.x) && Math.hypot(d.x - 160, d.y - 100) < 40));

ok('the band ripples, by less than a tenth of its depth', [0, 1, 2, 3, 4, 5].every((a) => Math.abs(ripple(a, a * 1.7) - 1) <= 0.08) && ripple(0.3, 0) !== ripple(0.3, 1));
check('the band covers the numbers (drawn at 65 from the centre)', OUTER - DEPTH * 1.08 < 60, true);
check('a spot at 3 o\'clock', spot(90, 50).map(Math.round), [150, 100]);

done();
