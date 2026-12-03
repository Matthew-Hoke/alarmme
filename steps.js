// steps.js: the "walk it off" wake-up check. Counts steps from the phone's motion sensor
// (accelerometer, with gravity): a step is a bump in total acceleration above the moving average,
// with a dip in between (so one long shake isn't many steps), no faster than walking (at least 0.3 s apart).
// Fast shaking doesn't count. Pure: tested in test/steps.test.mjs.

export const STEPS_NEEDED = 30;
const UP = 1.3, DOWN = 0.35;          // m/s² above / near the average
const MIN_GAP = 300;                  // ms: closer together than this is shaking, not walking

export class StepCounter {
  constructor() { this.reset(); }
  reset() { this.steps = 0; this.avg = null; this.armed = true; this.last = 0; this.peakAt = 0; this.fast = 0; }
  // One sensor reading: t in ms, x/y/z in m/s² (including gravity). Returns { steps, event }.
  update({ t, x, y, z }) {
    const m = Math.hypot(x || 0, y || 0, z || 0);
    if (!Number.isFinite(m) || m === 0) return { steps: this.steps, event: null };
    this.avg = this.avg === null ? m : this.avg + (m - this.avg) * 0.04; // slow average (gravity)
    const a = m - this.avg;
    let event = null;
    if (this.armed && a > UP) {
      this.armed = false;
      if (t - this.last < MIN_GAP) { // too fast for walking: shaking. A few in a row take the first one back.
        this.fast++;
        if (this.fast === 3 && this.steps > 0) this.steps--;
      } else { this.fast = 0; this.steps++; event = 'step'; }
      this.last = t;
    } else if (!this.armed && a < DOWN) this.armed = true;
    return { steps: this.steps, event };
  }
}
