// clock.js: the clock face on Today and on the night screen. A classic watch dial (a railway
// minute track, baton hour markers, a date window at 3, a small dial at 6 for the weather) with
// thin luminous hands, a sweeping lime seconds hand, and an alarm hand, like a wind-up alarm
// clock's, pointing at the next alarm. When the alarm is less than 12 hours away, a lime arc
// runs around the edge from the hour hand to it: the time you have left to sleep.
// The geometry is pure (tested in test/clock.test.mjs); makeDial draws into an <svg>.

const NS = 'http://www.w3.org/2000/svg';
const C = 100; // the dial is drawn on a 200 x 200 grid
const f = (v) => Math.round(v * 100) / 100;

// A point at an angle (degrees clockwise from 12 o'clock) and a distance from the centre.
export const polar = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return [f(C + r * Math.cos(a)), f(C + r * Math.sin(a))]; };

// Hand angles for a moment: hour, minute, second (smooth, so the hands glide).
export function handAngles(d) {
  const s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
  return { h: h * 30, m: m * 6, s: s * 6 };
}
// Where the hour hand will point at a time (ms): that's where the alarm hand goes.
export const hourAngle = (ms) => { const d = new Date(ms); return ((d.getHours() % 12) + d.getMinutes() / 60) * 30; };

// An arc clockwise from angle a0 to a1 at radius r ('' if they're the same).
export function arcPath(a0, a1, r) {
  const sweep = (((a1 - a0) % 360) + 360) % 360;
  if (sweep < 0.5) return '';
  const [x0, y0] = polar(a0, r), [x1, y1] = polar(a0 + sweep, r);
  return `M${x0} ${y0}A${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}
// The arc from now to the alarm, only when it's under 12 hours away (a 12-hour dial can't show more).
export const sleepArc = (now, alarmAt, r = 93.5) => (alarmAt && alarmAt > now && alarmAt - now < 12 * 3600e3 ? arcPath(hourAngle(now), hourAngle(alarmAt), r) : '');

// Setting an alarm by dragging the rim. The angle of a point (x, y) around a centre, clockwise from 12.
export const pointAngle = (cx, cy, x, y) => ((Math.atan2(x - cx, cy - y) * 180) / Math.PI + 360) % 360;
// That angle as minutes on the 12-hour dial (0 to 715), in steps of 5.
export const dialMinutes = (deg, step = 5) => (Math.round(((((deg % 360) + 360) % 360) / 360) * 720 / step) * step) % 720;
const apart = (a, b) => { const d = Math.abs(a - b) % 1440; return Math.min(d, 1440 - d); };
// A dial position means two times of day (AM and PM). While dragging: the one nearer the time you
// were on, so going past 12 flips AM/PM, like winding a clock.
export const nearestHalf = (pos, prev) => (apart(pos, prev) <= apart(pos + 720, prev) ? pos : pos + 720);
// On the first touch: the one that comes round sooner after now (minutes of the day).
export function soonestHalf(pos, nowMins) {
  const wait = (t) => ((t - nowMins + 1440) % 1440) || 1440;
  return wait(pos) <= wait(pos + 720) ? pos : pos + 720;
}

// The hour and minute hand angles for a time of day in minutes (0 to 1439).
export const timeAngles = (mins) => ({ h: ((mins % 720) / 720) * 360, m: (mins % 60) * 6 });
// One step of a hand gliding from angle cur to angle target the short way round (k: 0 = stay, 1 = arrive).
export function glide(cur, target, k) {
  const d = ((((target - cur) % 360) + 540) % 360) - 180;
  const a = Math.abs(d) < 0.05 ? target : cur + d * k;
  return ((a % 360) + 360) % 360;
}

function node(parent, tag, attrs = {}, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text != null) e.textContent = text;
  parent.append(e);
  return e;
}

// Draws the dial into an empty <svg>. Returns set({ now, alarmAt, date, sub }) to move it:
// sub = { icon: path, text: '48°' } for the small dial at 6 (weather), or { label: 'TUE' }.
// hands = { h, m } turns the hour and minute hands to those angles instead of the time now (the
// alarm you're setting); arc = false hides the sleep arc (the liquid is drawn in its place).
export function makeDial(svg, { id = 'dial', seconds = true, drag = false } = {}) {
  svg.setAttribute('viewBox', '0 0 200 200');
  const defs = node(svg, 'defs');
  const face = node(defs, 'radialGradient', { id: `${id}Face`, cx: '50%', cy: '42%', r: '62%' });
  node(face, 'stop', { offset: '0%', class: 'faceIn' });
  node(face, 'stop', { offset: '100%', class: 'faceOut' });

  node(svg, 'circle', { cx: C, cy: C, r: 99, class: 'bezel' });
  node(svg, 'circle', { cx: C, cy: C, r: 90.5, fill: `url(#${id}Face)`, class: 'face' });
  const arc = node(svg, 'path', { class: 'sleepArc', d: '' });
  const mark = node(svg, 'path', { class: 'alarmMark', d: 'M100 9.8l-2.7-4.6h5.4z' });
  // the railway minute track: two hairlines with 60 ticks between them
  node(svg, 'circle', { cx: C, cy: C, r: 88, class: 'track' });
  node(svg, 'circle', { cx: C, cy: C, r: 84.5, class: 'track' });
  for (let i = 0; i < 60; i++) {
    const [x1, y1] = polar(i * 6, 84.5), [x2, y2] = polar(i * 6, 88);
    node(svg, 'line', { x1, y1, x2, y2, class: i % 5 ? 'tick' : 'tick five' });
  }
  // hour markers: batons, a double one at 12, none at 3 (date) or 6 (small dial)
  for (let i = 0; i < 12; i++) {
    if (i === 3 || i === 6) continue;
    for (const off of i === 0 ? [-2.6, 2.6] : [0]) {
      const [x1, y1] = polar(i * 30 + off, 74.5), [x2, y2] = polar(i * 30 + off, 81);
      node(svg, 'line', { x1, y1, x2, y2, class: 'index' });
    }
  }
  // the hours, 1 to 12, inside the markers
  for (let i = 1; i <= 12; i++) {
    const [x, y] = polar(i * 30, 65);
    node(svg, 'text', { x, y: f(y + 3.2), class: 'num' }, String(i));
  }
  node(svg, 'text', { x: C, y: 52, class: 'brand' }, 'alarmMe');
  node(svg, 'text', { x: C, y: 60.5, class: 'brandSub' }, 'NO SNOOZE');
  // date window at 3
  node(svg, 'rect', { x: 140, y: 93.5, width: 19, height: 13, rx: 1.6, class: 'dateWin' });
  const date = node(svg, 'text', { x: 149.5, y: 103.2, class: 'dateText' }, '');
  // small dial at 6
  node(svg, 'circle', { cx: C, cy: 136, r: 17.5, class: 'sub' });
  for (let i = 0; i < 12; i++) {
    const a = ((i * 30 - 90) * Math.PI) / 180;
    node(svg, 'line', { x1: f(C + 15.6 * Math.cos(a)), y1: f(136 + 15.6 * Math.sin(a)), x2: f(C + 17 * Math.cos(a)), y2: f(136 + 17 * Math.sin(a)), class: 'subTick' });
  }
  const subIcon = node(svg, 'path', { class: 'subIcon', transform: 'translate(93 121.5) scale(.58)', d: '' });
  const subText = node(svg, 'text', { x: C, y: 145.5, class: 'subText' }, '');
  const subLabel = node(svg, 'text', { x: C, y: 139, class: 'subLabel' }, '');
  // hands, drawn pointing at 12 and turned around the centre
  const alarmHand = node(svg, 'g', { class: 'alarmHand' });
  node(alarmHand, 'line', { x1: C, y1: 104, x2: C, y2: 36 });
  node(alarmHand, 'path', { d: 'M100 29.5l3.2 6.5h-6.4z' });
  const hour = node(svg, 'g', { class: 'hand hourHand' });
  node(hour, 'path', { d: 'M97.4 108L98.2 55L100 49.5L101.8 55L102.6 108Z' });
  node(hour, 'line', { x1: C, y1: 58, x2: C, y2: 90, class: 'lume' });
  const minute = node(svg, 'g', { class: 'hand minuteHand' });
  node(minute, 'path', { d: 'M98.5 110L99.1 26L100 20L100.9 26L101.5 110Z' });
  node(minute, 'line', { x1: C, y1: 28, x2: C, y2: 90, class: 'lume' });
  let second = null;
  if (seconds) {
    second = node(svg, 'g', { class: 'secondHand' });
    node(second, 'line', { x1: C, y1: 118, x2: C, y2: 34.5 });
    node(second, 'line', { x1: C, y1: 29.5, x2: C, y2: 15 });
    node(second, 'circle', { cx: C, cy: 32, r: 2.6, class: 'lolly' });
  }
  node(svg, 'circle', { cx: C, cy: C, r: 4.2, class: 'cap' });
  node(svg, 'circle', { cx: C, cy: C, r: 1.6, class: 'pin' });
  // an unseen ring over the rim (from the numbers out) that you drag to set an alarm; the middle still scrolls the page
  const grab = drag ? node(svg, 'circle', { cx: C, cy: C, r: 77, class: 'grab' }) : null;

  const turn = (g, a) => g.setAttribute('transform', `rotate(${f(a)} ${C} ${C})`);
  let last = {};
  return {
    grab,
    set({ now = new Date(), alarmAt = null, sub = null, hands = null, arc: showArc = true } = {}) {
      const a = handAngles(now);
      turn(hour, hands ? hands.h : a.h); turn(minute, hands ? hands.m : a.m);
      if (second) turn(second, a.s);
      const day = String(now.getDate());
      if (last.day !== day) { date.textContent = day; last.day = day; }
      const arcD = showArc ? sleepArc(now.getTime(), alarmAt) : '';
      if (last.arc !== arcD) { arc.setAttribute('d', arcD); last.arc = arcD; }
      alarmHand.style.display = mark.style.display = alarmAt ? '' : 'none';
      if (alarmAt) { const aa = hourAngle(alarmAt); turn(alarmHand, aa); turn(mark, aa); }
      const s = sub || {};
      const key = `${s.icon || ''}|${s.text || ''}|${s.label || ''}`;
      if (last.sub !== key) {
        last.sub = key;
        subIcon.setAttribute('d', s.icon || '');
        subText.textContent = s.icon ? s.text || '' : '';
        subLabel.textContent = s.icon ? '' : s.label || '';
      }
    },
  };
}

// The small clock in the corner of Today: a bezel, 12 ticks and two hands. set({ h, m }) turns them.
export function makeMini(svg) {
  svg.setAttribute('viewBox', '0 0 200 200');
  node(svg, 'circle', { cx: C, cy: C, r: 94, class: 'bezel' });
  for (let i = 0; i < 12; i++) {
    const [x1, y1] = polar(i * 30, i % 3 ? 76 : 68), [x2, y2] = polar(i * 30, 82);
    node(svg, 'line', { x1, y1, x2, y2, class: 'miniTick' });
  }
  const hour = node(svg, 'line', { x1: C, y1: 108, x2: C, y2: 56, class: 'miniHand hourHand' });
  const minute = node(svg, 'line', { x1: C, y1: 110, x2: C, y2: 30, class: 'miniHand minuteHand' });
  node(svg, 'circle', { cx: C, cy: C, r: 8, class: 'cap' });
  const turn = (g, a) => g.setAttribute('transform', `rotate(${f(a)} ${C} ${C})`);
  return { set({ h, m }) { turn(hour, h); turn(minute, m); } };
}
