// link.js: the wake link. The iPhone Shortcut opens it in Safari when you stop a Clock alarm.
// Safari doesn't share storage with the home-screen app, so the link carries your whole setup
// (semester, classes, settings), stamped with when it last changed; the newer copy wins.
// Pure functions: tested in test/link.test.mjs.
import { cleanSemester } from './semester.js';

const STOP = ['type', 'hops', 'walk'];
const RAMPS = [20, 40, 90];
const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24);
const hm = (t) => t.replace(':', '');               // '07:30' -> '0730'
const unhm = (s) => (/^\d{4}$/.test(s || '') ? `${s.slice(0, 2)}:${s.slice(2)}` : '');

// base64url of UTF-8 JSON (class names can have any letters).
export function pack(obj) {
  let bin = '';
  for (const b of new TextEncoder().encode(JSON.stringify(obj))) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unpack(s) {
  const bin = atob(String(s).replace(/-/g, '+').replace(/_/g, '/'));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
}

// Short keys keep the link small: a full semester of classes is a few hundred characters.
export function linkData(state) {
  const s = state.sem;
  return {
    v: 1, n: cleanName(state.name), m: state.stopWith, r: state.ramp, x: state.sirenMax, t: Math.floor(state.editedAt || 0),
    s: { a: s.start, b: s.end, k: s.breaks.map((b) => [b.from, b.to]), r: s.ready,
      c: s.classes.map((c) => [c.name, c.days.join(''), hm(c.time), c.place]),
      d: s.days.map((d) => `${d.mode[0]}${hm(d.time)}`) },
  };
}

export function wakeLink(base, state) { return `${base}?wake=1&d=${pack(linkData(state))}`; }

// What a link carries, cleaned and checked, or null if it carries nothing usable.
export function readLink(params, now = new Date()) {
  let d;
  try { d = unpack(params.get('d') || ''); } catch { return null; }
  if (!d || d.v !== 1 || !d.s) return null;
  const mode = { a: 'auto', m: 'manual', o: 'off' };
  const s = d.s;
  const sem = cleanSemester({
    start: s.a, end: s.b, ready: s.r,
    breaks: (Array.isArray(s.k) ? s.k : []).map((b) => ({ from: b && b[0], to: b && b[1] })),
    classes: (Array.isArray(s.c) ? s.c : []).map((c) => ({ name: c && c[0], days: String((c && c[1]) || '').split('').map(Number), time: unhm(c && c[2]), place: c && c[3] })),
    days: Array.isArray(s.d) ? s.d.map((x) => ({ mode: mode[String(x)[0]], time: unhm(String(x).slice(1)) })) : null,
  }, now);
  return {
    name: cleanName(d.n),
    stopWith: STOP.includes(d.m) ? d.m : 'type',
    ramp: RAMPS.includes(Number(d.r)) ? Number(d.r) : 40,
    sirenMax: Math.min(4, Math.max(2, Math.round(Number(d.x)) || 4)),
    sem,
    editedAt: Number.isFinite(Number(d.t)) ? Number(d.t) : 0,
  };
}

// Applies a link's setup if it's newer than what's saved here. Returns true if applied.
export function applyLink(state, params, now = new Date()) {
  const got = readLink(params, now);
  if (!got || got.editedAt <= (state.editedAt || 0)) return false;
  Object.assign(state, got);
  return true;
}
