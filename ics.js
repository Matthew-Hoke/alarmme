// ics.js: import classes from a calendar file (.ics). School portals, Google Calendar, Apple
// Calendar and Outlook can all export one. Weekly repeating events become classes (name, days,
// start time, room); so do events that appear on the same weekday at the same time at least twice
// (some portals export every meeting separately). Read on the phone: nothing is uploaded.
// Pure: tested in test/ics.test.mjs. Times with a time zone are taken as this phone's local time.

const DAYS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const clean = (s, n) => String(s ?? '').replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const pad = (n) => String(n).padStart(2, '0');

// Lines, unfolded (a line starting with a space or tab continues the one before).
function lines(text) {
  return String(text || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}
// "20260112T090000Z" / "20260112T090000" / "20260112" -> a Date in local time (null if not a date).
export function icsDate(value, utc) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(value || '').trim());
  if (!m) return null;
  const [, y, mo, d, h = '0', mi = '0', s = '0', z] = m;
  const date = z || utc ? new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s)) : new Date(+y, +mo - 1, +d, +h, +mi, +s);
  return Number.isNaN(date.getTime()) ? null : { date, allDay: m[4] === undefined };
}

// Every VEVENT: { name, place, start: Date, allDay, rrule: { FREQ, BYDAY, UNTIL, … } | null, cancelled }
export function parseEvents(text) {
  const out = [];
  let ev = null;
  for (const raw of lines(text)) {
    const line = raw.trim();
    if (line === 'BEGIN:VEVENT') { ev = { name: '', place: '', start: null, allDay: false, rrule: null, cancelled: false }; continue; }
    if (line === 'END:VEVENT') { if (ev && ev.start) out.push(ev); ev = null; if (out.length >= 2000) break; continue; }
    if (!ev) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const head = line.slice(0, i), value = line.slice(i + 1), [prop] = head.split(';');
    if (prop === 'SUMMARY') ev.name = clean(value, 40);
    else if (prop === 'LOCATION') ev.place = clean(value, 30);
    else if (prop === 'STATUS') ev.cancelled = /CANCELLED/i.test(value);
    else if (prop === 'DTSTART') { const d = icsDate(value); if (d) { ev.start = d.date; ev.allDay = d.allDay || /VALUE=DATE(?!-)/.test(head); } }
    else if (prop === 'RRULE') ev.rrule = Object.fromEntries(value.split(';').map((kv) => kv.split('=')).filter((kv) => kv.length === 2).map(([k, v]) => [k.toUpperCase(), v]));
  }
  return out;
}

// The classes in a calendar file: [{ name, days: [dow…], time: 'HH:MM', place }], sorted, at most 40.
export function classesFromIcs(text, now = new Date()) {
  const groups = new Map();
  const add = (name, place, time, dows, weight) => {
    const key = `${name.toLowerCase()}|${time}`;
    const g = groups.get(key) || { name, place, time, days: new Map() };
    for (const d of dows) g.days.set(d, (g.days.get(d) || 0) + weight);
    if (!g.place && place) g.place = place;
    groups.set(key, g);
  };
  for (const ev of parseEvents(text)) {
    if (ev.cancelled || ev.allDay || !ev.name) continue;
    const time = `${pad(ev.start.getHours())}:${pad(ev.start.getMinutes())}`;
    const r = ev.rrule;
    if (r && r.FREQ === 'WEEKLY') {
      const until = r.UNTIL ? icsDate(r.UNTIL, /Z$/.test(r.UNTIL)) : null;
      if (until && until.date < now) continue; // a past term
      const dows = r.BYDAY ? r.BYDAY.split(',').map((d) => DAYS[d.replace(/^[+-]?\d+/, '').toUpperCase()]).filter((d) => d !== undefined) : [ev.start.getDay()];
      add(ev.name, ev.place, time, dows, 2); // a weekly rule counts as a repeat by itself
    } else if (!r) {
      add(ev.name, ev.place, time, [ev.start.getDay()], 1);
    }
  }
  const out = [];
  for (const g of groups.values()) {
    const days = [...g.days].filter(([, n]) => n >= 2).map(([d]) => d).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    if (days.length) out.push({ name: g.name, days, time: g.time, place: g.place });
  }
  return out.sort((a, b) => ((a.days[0] + 6) % 7) - ((b.days[0] + 6) % 7) || a.time.localeCompare(b.time)).slice(0, 40);
}
