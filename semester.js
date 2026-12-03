// semester.js: a whole semester of alarms, set up once.
// You enter the semester's dates, any breaks, your classes, and how long you need before your
// first class. Each weekday's alarm is worked out from that day's first class (or a time you set,
// or off), so the 7-day schedule repeats all semester with no resetting.
// Pure functions, no DOM: tested in test/semester.test.mjs.
// Days are numbered like JavaScript's getDay(): 0 = Sunday … 6 = Saturday. Dates are 'YYYY-MM-DD'.

export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first, like a class timetable
export const READY_CHOICES = [30, 45, 60, 75, 90, 120]; // minutes between the alarm and the first class
export const MODES = ['auto', 'manual', 'off'];     // auto = from your first class that day
export const LIMITS = { className: 40, place: 30, classes: 20, breaks: 12, oneOffs: 14 };

const okTime = (t) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(t || '') ? t : null);
const okDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return null;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(y, m - 1, d, 12);
  return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d ? s : null;
};
const cleanText = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export const dayKeyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dateOf = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (key, n) => { const d = dateOf(key); d.setDate(d.getDate() + n); return dayKeyOf(d); };
export const daysBetween = (a, b) => Math.round((dateOf(b) - dateOf(a)) / 864e5);
export const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const fromMin = (n) => { const c = Math.min(1439, Math.max(0, Math.round(n))); return `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`; };
export const atTime = (key, hhmm) => { const d = dateOf(key); const [h, m] = hhmm.split(':').map(Number); d.setHours(h, m, 0, 0); return d.getTime(); };

// ---------------------------------------------------------------- cleaning (user text is data)
let idSeq = 0;
export function cleanClass(c = {}) {
  const days = [...new Set((Array.isArray(c.days) ? c.days : []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
  return {
    id: /^[a-z0-9]{1,16}$/.test(c.id || '') ? c.id : `c${Date.now().toString(36)}${(idSeq++).toString(36)}`,
    name: cleanText(c.name, LIMITS.className),
    days,
    time: okTime(c.time) || '09:00',
    place: cleanText(c.place, LIMITS.place),
  };
}
const cleanBreak = (b = {}) => {
  const from = okDate(b.from), to = okDate(b.to) || from;
  if (!from) return null;
  return from <= to ? { from, to } : { from: to, to: from };
};

// A new semester: starts today, 16 weeks long, no classes yet, every day on "auto".
export function newSemester(now = new Date()) {
  const start = dayKeyOf(now);
  return { start, end: addDays(start, 16 * 7 - 1), breaks: [], classes: [], ready: 90,
    days: Array.from({ length: 7 }, () => ({ mode: 'auto', time: '07:00' })) };
}

export function cleanSemester(s, now = new Date()) {
  const base = newSemester(now);
  if (!s || typeof s !== 'object') return base;
  let start = okDate(s.start) || base.start, end = okDate(s.end) || addDays(start, 16 * 7 - 1);
  if (end < start) [start, end] = [end, start];
  const days = Array.isArray(s.days) && s.days.length === 7
    ? s.days.map((d) => ({ mode: MODES.includes(d && d.mode) ? d.mode : 'auto', time: okTime(d && d.time) || '07:00' }))
    : base.days;
  return {
    start, end,
    breaks: (Array.isArray(s.breaks) ? s.breaks : []).map(cleanBreak).filter(Boolean).slice(0, LIMITS.breaks)
      .sort((a, b) => (a.from < b.from ? -1 : 1)),
    classes: (Array.isArray(s.classes) ? s.classes : []).map(cleanClass).filter((c) => c.name && c.days.length).slice(0, LIMITS.classes),
    ready: READY_CHOICES.includes(Number(s.ready)) ? Number(s.ready) : 90,
    days,
  };
}

// ---------------------------------------------------------------- one weekday
export const classesOn = (sem, dow) => sem.classes.filter((c) => c.days.includes(dow)).sort((a, b) => toMin(a.time) - toMin(b.time));
export const firstClass = (sem, dow) => classesOn(sem, dow)[0] || null;

// This weekday's alarm: { time | null, source: 'class' | 'manual' | 'off' | 'none', first }.
// 'none' = set to auto, but there's no class that day.
export function wakeFor(sem, dow) {
  const d = sem.days[dow], first = firstClass(sem, dow);
  if (d.mode === 'off') return { time: null, source: 'off', first };
  if (d.mode === 'manual') return { time: d.time, source: 'manual', first };
  if (!first) return { time: null, source: 'none', first: null };
  return { time: fromMin(toMin(first.time) - sem.ready), source: 'class', first };
}
export const weekPlan = (sem) => Array.from({ length: 7 }, (_, dow) => ({ dow, ...wakeFor(sem, dow) }));

// ---------------------------------------------------------------- one date
export const inSemester = (sem, key) => key >= sem.start && key <= sem.end;
export const breakOn = (sem, key) => sem.breaks.find((b) => key >= b.from && key <= b.to) || null;

// One-time alarms: { day, time | null } sets that date's alarm (instead of the weekly one), or skips
// it when time is null. `once` is one of them, or a list (at most one per date).
const onceList = (once) => (Array.isArray(once) ? once : once ? [once] : []).filter((o) => o && typeof o.day === 'string');
const onceOn = (once, key) => onceList(once).find((o) => o.day === key) || null;

// The alarm for one date: { time | null, source, first, once, reason }.
export function alarmOn(sem, once, key) {
  const dow = dateOf(key).getDay(), o = onceOn(once, key);
  if (o) return { time: okTime(o.time), source: 'once', first: firstClass(sem, dow), once: true, reason: o.time ? 'once' : 'skipped' };
  if (!inSemester(sem, key)) return { time: null, source: 'off', first: null, once: false, reason: key < sem.start ? 'before' : 'after' };
  if (breakOn(sem, key)) return { time: null, source: 'off', first: null, once: false, reason: 'break' };
  const w = wakeFor(sem, dow);
  return { ...w, once: false, reason: w.time ? 'scheduled' : w.source };
}

// The next alarm after `now`: { at, key, day, time, source, first, once } or null (semester over, nothing on).
export function nextAlarm(sem, once, now = new Date()) {
  const today = dayKeyOf(now);
  const last = [sem.end, ...onceList(once).map((o) => o.day)].sort().pop();
  const span = Math.min(400, Math.max(0, daysBetween(today, last)));
  for (let i = 0; i <= span; i++) {
    const key = addDays(today, i);
    const a = alarmOn(sem, once, key);
    if (!a.time) continue;
    const at = atTime(key, a.time);
    if (at > now.getTime()) return { at, key, day: dateOf(key).getDay(), time: a.time, source: a.source, first: a.first, once: a.once };
  }
  return null;
}

// A one-day change is dropped once its day has passed.
export const cleanOnce = (once, now = new Date()) => (once && okDate(once.day) && once.day >= dayKeyOf(now) ? { day: once.day, time: okTime(once.time) } : null);

// The list of one-time alarms, cleaned: valid, not in the past, one per date, by date, at most 14.
export function cleanOneOffs(list, now = new Date()) {
  const byDay = new Map();
  for (const o of onceList(list)) { const c = cleanOnce(o, now); if (c) byDay.set(c.day, c); }
  return [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(0, LIMITS.oneOffs);
}
// Sets (or, with time null, skips) one date's alarm; replaces anything already set for that date.
export const setOneOff = (list, day, time, now = new Date()) => cleanOneOffs([...onceList(list).filter((o) => o.day !== day), { day, time }], now);
export const dropOneOff = (list, day, now = new Date()) => cleanOneOffs(onceList(list).filter((o) => o.day !== day), now);

// What alarmMe does when the Shortcut opens it (a Clock alarm just went off): it rings, unless today
// is a day the Clock app can't know is off (a break, outside the semester, a skipped day).
// A Clock alarm on any other day means you want to get up, even if this copy of alarmMe has no
// alarm that day (an alarm set in the Home Screen copy isn't in Safari's copy).
// Returns { ring: true, key, scheduledAt } or { ring: false, key, reason }.
export const QUIET_REASONS = ['break', 'before', 'after', 'skipped'];
export function wakeToday(sem, once, now = new Date()) {
  const key = dayKeyOf(now), a = alarmOn(sem, once, key);
  if (QUIET_REASONS.includes(a.reason)) return { ring: false, key, reason: a.reason };
  return { ring: true, key, scheduledAt: a.time ? Math.min(now.getTime(), atTime(key, a.time)) : now.getTime() };
}

// ---------------------------------------------------------------- the iPhone Clock setup
// The Clock alarms to make once a semester: one per distinct time, repeating on its days, each
// with backups a few minutes later. Sorted by time; days Monday first.
export function clockAlarms(sem, backups = [5, 10]) {
  const groups = new Map();
  for (const p of weekPlan(sem)) {
    if (!p.time) continue;
    if (!groups.has(p.time)) groups.set(p.time, []);
    groups.get(p.time).push(p.dow);
  }
  return [...groups.entries()]
    .map(([time, days]) => ({ time, days: WEEK_ORDER.filter((d) => days.includes(d)), backups: backups.map((m) => fromMin(toMin(time) + m)) }))
    .sort((a, b) => toMin(a.time) - toMin(b.time));
}

// The smart-home "Sunrise" scene times: `lead` minutes before each Clock alarm, on the same days
// (a scene before a just-after-midnight alarm moves to the evening before).
export function sceneTimes(alarms, lead = 15) {
  return alarms.map((a) => {
    const m = toMin(a.time) - lead;
    return m >= 0 ? { time: fromMin(m), days: [...a.days], alarm: a.time }
      : { time: fromMin(m + 1440), days: a.days.map((d) => (d + 6) % 7).sort((x, y) => x - y), alarm: a.time };
  });
}

// "Mon, Wed, Fri", "Weekdays", "Every day", "Weekends".
export function daysText(days) {
  const s = [...days].sort((a, b) => a - b).join(',');
  if (s === '0,1,2,3,4,5,6') return 'Every day';
  if (s === '1,2,3,4,5') return 'Weekdays';
  if (s === '0,6') return 'Weekends';
  return WEEK_ORDER.filter((d) => days.includes(d)).map((d) => DAY_SHORT[d]).join(', ');
}

// Where you are in the semester: { state: 'before' | 'during' | 'after', week, weeks, daysLeft }.
export function semesterProgress(sem, now = new Date()) {
  const today = dayKeyOf(now);
  const weeks = Math.max(1, Math.ceil((daysBetween(sem.start, sem.end) + 1) / 7));
  if (today < sem.start) return { state: 'before', week: 0, weeks, daysLeft: daysBetween(today, sem.start) };
  if (today > sem.end) return { state: 'after', week: weeks, weeks, daysLeft: 0 };
  return { state: 'during', week: Math.floor(daysBetween(sem.start, today) / 7) + 1, weeks, daysLeft: daysBetween(today, sem.end) };
}

// First-alarm streak: alarm days in a row you got up on the first alarm, counting back from today.
// Days with no alarm (weekends with no class, breaks) don't break it. Today's alarm doesn't break
// it before you've had the chance. hits = Set of 'YYYY-MM-DD' days you were up on the first alarm.
export function alarmStreak(sem, hits, now = new Date()) {
  let key = dayKeyOf(now), n = 0;
  for (let i = 0; i < 400; i++, key = addDays(key, -1)) {
    if (hits.has(key)) { n++; continue; }
    if (!alarmOn(sem, null, key).time) continue;
    if (i === 0) continue;
    break;
  }
  return n;
}
