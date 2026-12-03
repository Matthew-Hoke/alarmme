// nlp.js: set an alarm by typing (or dictating with the keyboard's mic) the way you'd say it:
//   "tomorrow 6:45", "in 20 minutes", "fri 7am", "45 min before my first class on Friday",
//   "every weekday at 7", "half past 6", "noon".
// No AI and no internet: a small parser that runs on the phone. Pure: tested in test/nlp.test.mjs.
// parseAlarm(text, { now, firstClass(dow) -> 'HH:MM' | null }) returns one of
//   { kind: 'once', key: 'YYYY-MM-DD', time: 'HH:MM', before?: { mins, dow } }
//   { kind: 'weekly', days: [dow, …], time: 'HH:MM' }
//   { error: 'what to fix' }

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_RE = '(sun|mon|tue|tues|wed|weds|thu|thur|thurs|fri|sat)(?:day|nesday|rsday|urday)?s?';
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (mins) => `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`;
const dayIndex = (word) => DAYS.indexOf(word.slice(0, 3));
const NUMS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty five': 45, ninety: 90 };
const num = (s) => (s in NUMS ? NUMS[s] : Number(s));

export function parseAlarm(input, { now = new Date(), firstClass = () => null } = {}) {
  let s = ` ${String(input || '').toLowerCase().replace(/[’']/g, '').replace(/[,!?]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  if (!s.trim()) return { error: 'Type when, like "tomorrow 6:45" or "in 20 minutes".' };
  s = s.replace(/\b(please|wake me( up)?|set( an| my)? alarm( for)?|alarm|remind me|get me up)\b/g, ' ');
  s = s.replace(/\bhalf an hour\b/g, '30 minutes').replace(/\ban hour and a half\b/g, '90 minutes').replace(/\bforty five\b/g, '45');

  // 1. "in 20 minutes", "in an hour", "in 1.5 hours", "in 2h 30m"
  const rel = /\bin (\d+(?:\.\d+)?|an?|one|two|three|ten|fifteen|twenty|thirty|forty|ninety) ?(hours?|hrs?|h|minutes?|mins?|m)\b(?: (?:and )?(\d+) ?(?:minutes?|mins?|m)\b)?/.exec(s);
  if (rel) {
    const n = num(rel[1]), mins = /^h/.test(rel[2]) ? n * 60 + Number(rel[3] || 0) : n;
    if (!(mins > 0 && mins <= 24 * 60)) return { error: 'That\'s more than a day away. Pick a day and a time instead.' };
    const at = new Date(now.getTime() + Math.round(mins) * 60e3);
    return { kind: 'once', key: keyOf(at), time: hm(at.getHours() * 60 + at.getMinutes()) };
  }

  // 2. which day(s)
  let days = null, once = null, repeat = false;
  if (/\b(every ?day|daily|each day)\b/.test(s)) { days = [0, 1, 2, 3, 4, 5, 6]; repeat = true; }
  else if (/\b(every )?week ?days\b|\bevery weekday\b|\bmon(day)?(-| to | through | thru )fri(day)?\b/.test(s)) { days = [1, 2, 3, 4, 5]; repeat = true; }
  else if (/\b(every )?week ?ends\b/.test(s)) { days = [0, 6]; repeat = true; }
  else {
    const found = [...s.matchAll(new RegExp(`\\b${DAY_RE}\\b`, 'g'))].map((m) => dayIndex(m[1]));
    repeat = /\b(every|each)\b/.test(s) || new RegExp(`\\b${DAY_RE.replace('s?', 's')}\\b`).test(s.replace(/\b(tues|weds|thurs)\b/g, ''));
    if (found.length) days = [...new Set(found)];
    if (days && days.length > 1) repeat = true;
  }
  const tomorrow = /\btomorrow\b|\btmrw?\b/.test(s), today = /\b(today|tonight|this (morning|afternoon|evening))\b/.test(s), next = /\bnext\b/.test(s);

  // 3. "45 min before my first class [on friday / tomorrow]"
  const before = /(?:\b(\d+(?:\.\d+)?|an?|one|two|ten|fifteen|twenty|thirty|forty|ninety) ?(hours?|hrs?|h|minutes?|mins?|m)\b(?: (?:and )?(\d+) ?(?:minutes?|mins?|m)\b)?)? before (?:my |the )?(?:first )?(class|lecture|lab|school)\b/.exec(s);
  if (before) {
    if (!before[1]) return { error: 'How long before? Like "45 min before my first class".' };
    if (repeat) return { error: 'For every week, use Week: "Wake up … before my first class" already does that.' };
    const n = num(before[1]), mins = Math.round(/^h/.test(before[2]) ? n * 60 + Number(before[3] || 0) : n);
    if (!(mins >= 0 && mins <= 12 * 60)) return { error: 'Pick up to 12 hours before.' };
    const pick = (d) => { const t = firstClass(d.getDay()); return t ? (Number(t.slice(0, 2)) * 60 + Number(t.slice(3))) - mins : null; };
    for (let i = 0; i < 8; i++) {
      const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i);
      if (tomorrow && i !== 1) continue;
      if (today && i !== 0) continue;
      if (days && !days.includes(d.getDay())) continue;
      if (next && i === 0) continue;
      const m = pick(d);
      if (m === null) { if (tomorrow || today || days) return { error: `No class ${tomorrow ? 'tomorrow' : today ? 'today' : `on ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()]}`}.` }; continue; }
      if (m < 0) return { error: 'That would be the day before. Pick a time instead.' };
      const at = new Date(d); at.setMinutes(m);
      if (at <= now) { if (tomorrow || today || days) return { error: 'That time has already passed.' }; continue; }
      return { kind: 'once', key: keyOf(d), time: hm(m), before: { mins, dow: d.getDay() } };
    }
    return { error: 'No class in the next week. Add your classes first.' };
  }

  // 4. the time
  let mins = null, mer = null;
  if (/\bnoon\b|\bmidday\b/.test(s)) mins = 12 * 60;
  else if (/\bmidnight\b/.test(s)) mins = 0;
  else {
    const phrase = /\b(half|quarter) (past|after|to|til|till) (\d{1,2})\b/.exec(s);
    const clock = /(?:^|\s|at|@)(\d{1,2})(?:[:.h ](\d{2}))? ?(a\.?m?\.?|p\.?m?\.?)?(?=\s|$)/.exec(s.replace(/\b\d{1,2}(?=\s?(?:minutes?|mins?|hours?|hrs?)\b)/g, ' '));
    const compact = /(?:^|\s|at|@)(\d{3,4}) ?(a\.?m?\.?|p\.?m?\.?)?(?=\s|$)/.exec(s);
    let h = null, m = 0;
    if (phrase) {
      h = Number(phrase[3]); const q = phrase[1] === 'half' ? 30 : 15;
      if (/^(to|til|till)$/.test(phrase[2])) { if (phrase[1] === 'half') return { error: 'Say "half past", like "half past 6".' }; h -= 1; m = 60 - q; } else m = q;
      if (h === 0) h = 12;
    } else if (compact && !clock?.[2]) {
      h = Math.floor(Number(compact[1]) / 100); m = Number(compact[1]) % 100; mer = compact[2] || null;
    } else if (clock) {
      h = Number(clock[1]); m = Number(clock[2] || 0); mer = clock[3] || null;
    }
    if (h === null) return { error: 'Add a time, like "tomorrow 6:45" or "fri 7am".' };
    if (h > 23 || m > 59 || (mer && (h < 1 || h > 12))) return { error: 'That isn\'t a time. Try "6:45 am".' };
    if (mer) mer = mer[0];
    else if (/\b(morning|am)\b/.test(s)) mer = 'a';
    else if (/\b(afternoon|evening|tonight|pm)\b/.test(s)) mer = 'p';
    if (mer === 'a') h = h % 12; else if (mer === 'p') h = (h % 12) + 12;
    mins = h * 60 + m;
    // No am/pm: morning (it's an alarm), except 1 to 6 when that morning has passed and the
    // afternoon hasn't ("3" at lunchtime is a nap, not tomorrow at 3 AM).
    if (!mer && h >= 1 && h <= 6 && !days && !tomorrow) {
      const am = new Date(now); am.setHours(h, m, 0, 0);
      const pm = new Date(now); pm.setHours(h + 12, m, 0, 0);
      if (am <= now && pm > now) mins = (h + 12) * 60 + m;
    }
  }

  // 5. put the day and time together
  if (repeat && days) return { kind: 'weekly', days: [...days].sort(), time: hm(mins) };
  const base = new Date(now); base.setHours(0, 0, 0, 0);
  for (let i = 0; i < 8; i++) {
    const d = new Date(base); d.setDate(d.getDate() + i);
    if (tomorrow && i !== 1) continue;
    if (today && i !== 0) continue;
    if (days && !days.includes(d.getDay())) continue;
    if (next && i === 0) continue;
    const at = new Date(d); at.setMinutes(mins);
    if (at <= now) { if (today) return { error: 'That time has already passed today.' }; continue; }
    return { kind: 'once', key: keyOf(d), time: hm(mins) };
  }
  return { error: 'Couldn\'t place that. Try "tomorrow 6:45".' };
}
