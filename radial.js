// radial.js: the 24-hour dial you drag to pick an alarm time (midnight at the top, noon at the
// bottom), and the estimated light-sleep moments it marks. A web app can't read a watch's sleep
// stages, so these are estimates from 90-minute sleep cycles: about 15 minutes to fall asleep,
// then light sleep comes round at the end of each cycle. Pure: tested in test/radial.test.mjs.

export const DAY = 1440;
export const norm = (m) => ((Math.round(m) % DAY) + DAY) % DAY;
// Minutes of the day <-> degrees clockwise from the top.
export const angleOf = (mins) => (norm(mins) / DAY) * 360;
export const minutesOf = (deg) => norm((((deg % 360) + 360) % 360) / 360 * DAY);
// The angle of a point (x, y) around a centre (cx, cy), clockwise from the top, 0 to 360.
export function pointAngle(cx, cy, x, y) {
  const a = (Math.atan2(x - cx, cy - y) * 180) / Math.PI;
  return (a + 360) % 360;
}
export const snap = (mins, step = 5) => norm(Math.round(mins / step) * step);

// Dragging: the time under your finger, snapped, and how many quarter hours you crossed
// (for the haptic ticks). Going past midnight just wraps.
export function dragTo(prevMins, deg, step = 5) {
  const mins = snap(minutesOf(deg), step);
  let diff = mins - prevMins;
  if (diff > DAY / 2) diff -= DAY;
  if (diff < -DAY / 2) diff += DAY;
  const quarters = Math.abs(Math.floor((prevMins + diff) / 15) - Math.floor(prevMins / 15));
  return { mins, quarters, hour: quarters > 0 && mins % 60 === 0 };
}

// Light-sleep moments if you went to sleep at bedMins: after 4, 5 and 6 full cycles.
export const FALL_ASLEEP = 15, CYCLE = 90;
export function lightSleep(bedMins, cycles = [4, 5, 6]) {
  return cycles.map((n) => ({ cycles: n, mins: norm(bedMins + FALL_ASLEEP + n * CYCLE), sleep: n * CYCLE }));
}
// Is a wake time within `slack` minutes of one of those moments? Returns that moment, or null.
export function nearLight(bedMins, wakeMins, slack = 10) {
  for (const l of lightSleep(bedMins, [3, 4, 5, 6, 7])) {
    let d = Math.abs(norm(wakeMins) - l.mins);
    d = Math.min(d, DAY - d);
    if (d <= slack) return l;
  }
  return null;
}
// How long from bedtime to the alarm, in minutes (0 to 24 h).
export const sleepLength = (bedMins, wakeMins) => norm(wakeMins - bedMins);
