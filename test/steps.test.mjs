// Run: node test/steps.test.mjs
// The step counter: walking counts, standing still and shaking the phone don't.
import { StepCounter, STEPS_NEEDED } from '../steps.js';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('steps');
let seed = 5;
const noise = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 - 0.5; };
// Readings at 50 per second for `secs`: gravity on z plus a bounce of `amp` at `hz`.
function run(secs, hz, amp, jitter = 0.15) {
  const c = new StepCounter();
  let r = { steps: 0 };
  for (let i = 0; i < secs * 50; i++) {
    const t = i * 20, b = amp * Math.max(0, Math.sin(2 * Math.PI * hz * (t / 1000)));
    r = c.update({ t, x: noise() * jitter, y: noise() * jitter + 0.3, z: 9.81 + b + noise() * jitter });
  }
  return r.steps;
}
check('30 steps to turn it off', STEPS_NEEDED, 30);
const walk = run(20, 1.8, 3.2);
ok('walking 20 s at 1.8 steps a second: about 36 steps', walk >= 32 && walk <= 38, String(walk));
const slow = run(20, 1.2, 2.5);
ok('a slow walk counts too', slow >= 21 && slow <= 26, String(slow));
check('lying on the nightstand: no steps', run(20, 0, 0, 0.3), 0);
ok('shaking the phone fast hardly counts', run(10, 7, 6) <= 3, String(run(10, 7, 6)));
check('a few tiny wobbles: no steps', run(10, 1.5, 0.6), 0);
const c = new StepCounter();
check('a bad reading is ignored', c.update({ t: 0, x: NaN, y: 0, z: 0 }).steps, 0);

done();
