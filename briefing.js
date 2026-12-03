// briefing.js: what the phone says once you're up, after the morning reading: good morning, the time,
// the weather (weather.js spoken(): now, the high, what to bring), the chance of rain later, every class
// today with its room (up to three by name), and the first-alarm streak. Pure: tested in
// test/briefing.test.mjs; app.js morningLine() gathers the values.

const MAX_NAMED = 3;
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// classes: [{ name, timeText, place }] in time order. rainPop: today's chance of rain (0-100) or null.
export function briefing({ name = '', timeText = '', weatherLine = '', rainPop = null, classes = [], streak = 0 } = {}) {
  const parts = [];
  const n = clean(name);
  parts.push(`Good morning${n ? `, ${n}` : ''}.${timeText ? ` It's ${clean(timeText)}.` : ''}`);
  const w = clean(weatherLine);
  if (w) parts.push(w);
  // spoken() already gives the advice ("Take an umbrella"); the day's chance adds what it can't see.
  if (Number.isFinite(rainPop) && rainPop >= 30 && !/umbrella|rain/i.test(w)) parts.push(`${Math.round(rainPop)} percent chance of rain today.`);
  const list = classes.filter((c) => c && clean(c.name));
  if (!list.length) parts.push('No classes today.');
  else {
    const say = (c) => `${clean(c.name)} at ${clean(c.timeText)}${clean(c.place) ? ` in ${clean(c.place)}` : ''}`;
    const named = list.slice(0, MAX_NAMED).map(say), more = list.length - named.length;
    const head = list.length === 1 ? 'One class today:' : `${list.length} classes today:`;
    const joined = named.length > 1 ? `${named.slice(0, -1).join(', ')}${more ? ', ' : ' and '}${named[named.length - 1]}` : named[0];
    parts.push(`${head} ${joined}${more ? `, and ${more} more` : ''}.`);
  }
  if (streak >= 2) parts.push(`${streak} days in a row up on the first alarm.`);
  return parts.join(' ');
}
