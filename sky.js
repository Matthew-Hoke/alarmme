// sky.js: the little sky under the clock. It shows where the sun or the moon is at your alarm's
// time of day: the sun rises on the left at 6 AM, is highest at noon and sets on the right at 6 PM,
// turning from gold to orange to red as it sinks; then the sky goes dark and the moon crosses the
// same way until 6 AM. Fixed times (no location needed). Pure: tested in test/sky.test.mjs.

export const RISE = 360, SET = 1080;     // minutes of the day
const clamp = (v) => Math.max(0, Math.min(1, v));
const day0 = (m) => ((Math.round(m) % 1440) + 1440) % 1440;

// For a time of day: which body is up, how far across the sky it is (t: 0 = left horizon, 1 = right)
// and how close the sun is to the horizon (glow: 1 at sunrise and sunset, fading over 90 minutes
// of day and 45 minutes of night, so day turns into night without a jump).
export function skyAt(mins) {
  const m = day0(mins), day = m >= RISE && m < SET;
  const since = day ? m - RISE : (m - SET + 1440) % 1440, len = day ? SET - RISE : 1440 - (SET - RISE);
  const glow = clamp(1 - Math.min(since, len - since) / (day ? 90 : 45));
  return { body: day ? 'sun' : 'moon', t: since / len, glow, setting: since > len / 2 };
}
// A point on the arc the bodies travel along (the same curve as the dotted line in index.html).
export function arcPoint(t) {
  const u = 1 - t;
  return [Math.round((u * u * 8 + 2 * u * t * 175 + t * t * 342) * 10) / 10, Math.round((u * u * 72 + 2 * u * t * -24 + t * t * 72) * 10) / 10];
}
// Mixes two '#rrggbb' colours: k = 0 is a, 1 is b.
export function mix(a, b, k) {
  const n = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * clamp(k)).toString(16).padStart(2, '0')).join('')}`;
}
export const COLORS = { day: '#16303f', night: '#0a0f26', ember: '#4a1d14', noon: '#ffe08a', rise: '#ffa94d', set: '#ff4f3a' };
// What to draw: the sky's colour, the sun's colour, how much of its rays and of the stars show (0 to 1).
export function skyLook(mins) {
  const s = skyAt(mins), day = s.body === 'sun';
  return {
    ...s,
    sky: mix(day ? COLORS.day : COLORS.night, COLORS.ember, s.glow),
    sun: mix(COLORS.noon, s.setting ? COLORS.set : COLORS.rise, s.glow),
    rays: day ? Math.round((1 - 0.9 * s.glow) * 100) / 100 : 0,
    stars: day ? 0 : Math.round((1 - s.glow) * 100) / 100,
  };
}
// A word for the time of day.
export function skyWord(mins) {
  const m = day0(mins);
  if (m >= RISE - 45 && m < RISE + 60) return 'Sunrise';
  if (m >= SET - 60 && m < SET + 45) return 'Sunset';
  return m >= RISE && m < 720 ? 'Morning' : m >= 720 && m < SET ? 'Afternoon' : 'Night';
}
