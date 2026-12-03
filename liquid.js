// liquid.js: the lime liquid on the clock while you set an alarm by dragging the rim. A band of it
// pours round the edge of the dial from the hour hand now to the alarm (the time left to sleep),
// with a wavy inner surface, and a cluster of drops chases your finger: stiff drops lead, loose
// ones trail behind and swirl. It's drawn on a <canvas> over the dial with the "difference" blend,
// so the numbers, markers and hands it flows over are cut out of it in dark: negative space.
// The motion (stepDrops) is pure and tested in test/liquid.test.mjs; makeLiquid draws.

const C = 100;                           // same 200 x 200 grid as the dial
export const OUTER = 90.5, DEPTH = 32;   // the band runs from the face's edge in past the numbers
const rad = (deg) => ((deg - 90) * Math.PI) / 180;
// A point at an angle (degrees clockwise from 12) and a distance from the centre.
export const spot = (deg, r) => [C + r * Math.cos(rad(deg)), C + r * Math.sin(rad(deg))];

// The drops: big stiff ones first, small loose ones last. No randomness, so every run is the same.
export function makeDrops(n = 18) {
  const drops = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    drops.push({ x: C, y: C, vx: 0, vy: 0, r: 5.6 - 4.2 * Math.sqrt(u), k: 210 - 180 * u, orbit: 1.5 + 9.5 * u, phase: i * 2.399, spin: (i % 2 ? 1 : -1) * (1.1 + 1.7 * u) });
  }
  return drops;
}
// One step of time (dt seconds, at time t): each drop is a spring pulled to its own spot circling
// the target (tx, ty). A little under-damped, so they overshoot and slosh.
export function stepDrops(drops, tx, ty, dt, t) {
  const h = Math.min(dt, 0.033);
  for (const d of drops) {
    const gx = tx + d.orbit * Math.cos(d.phase + t * d.spin), gy = ty + d.orbit * Math.sin(d.phase + t * d.spin);
    const damp = 1.2 * Math.sqrt(d.k);
    d.vx += ((gx - d.x) * d.k - d.vx * damp) * h;
    d.vy += ((gy - d.y) * d.k - d.vy * damp) * h;
    d.x += d.vx * h; d.y += d.vy * h;
  }
  return drops;
}
export function placeDrops(drops, x, y) { for (const d of drops) { d.x = x; d.y = y; d.vx = d.vy = 0; } return drops; }
// How deep the band is at an angle (radians) and time: its inner surface ripples.
export const ripple = (a, t) => 1 + 0.05 * Math.sin(a * 7 + t * 2.4) + 0.03 * Math.sin(a * 13 - t * 3.3);

// Draws into a <canvas> laid over the dial. aim() says what to show; frame(ms) draws one frame and
// returns false once there's nothing left to draw (the liquid has drained away).
export function makeLiquid(canvas, color = '#d6f74a') {
  const ctx = canvas.getContext('2d');
  const drops = makeDrops();
  let want = { on: false, start: 0, sweep: 0, finger: null };
  let amount = 0, sweep = 0, last = 0, placed = false, drawn = false;
  const clear = () => { if (drawn) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); drawn = false; } };
  return {
    // on: show it; start: the angle the band starts at (the hour hand now); sweep: degrees round to
    // the alarm (0 to 360); finger: [x, y] on the dial's grid while a finger is down, or null.
    aim(next) { want = { ...want, ...next }; },
    frame(ms) {
      if (!want.on && amount < 0.02) { clear(); amount = 0; sweep = 0; last = 0; placed = false; return false; }
      const t = ms / 1000, dt = last ? Math.min(0.05, Math.max(0, t - last)) : 0.016;
      last = t;
      amount += ((want.on ? 1 : 0) - amount) * (1 - Math.exp(-dt * (want.on ? 8 : 5)));
      if (want.on) sweep += (want.sweep - sweep) * (1 - Math.exp(-dt * 9));
      const depth = DEPTH * amount, head = want.start + sweep;
      const [tx, ty] = want.finger || spot(head, OUTER - DEPTH / 2);
      if (!placed) { placeDrops(drops, tx, ty); placed = true; }
      stepDrops(drops, tx, ty, dt, t);

      const css = canvas.clientWidth || 300, px = Math.round(css * Math.min(globalThis.devicePixelRatio || 1, 3));
      if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, px, px);
      ctx.setTransform(px / 200, 0, 0, px / 200, 0, 0);
      ctx.fillStyle = color;
      if (sweep > 0.3 && depth > 0.2) {
        const steps = Math.max(2, Math.ceil(sweep / 2.5));
        ctx.beginPath();
        ctx.arc(C, C, OUTER, rad(want.start), rad(head));
        for (let i = steps; i >= 0; i--) {
          const a = rad(want.start + (sweep * i) / steps), r = OUTER - depth * ripple(a, t);
          ctx.lineTo(C + r * Math.cos(a), C + r * Math.sin(a));
        }
        ctx.closePath();
        ctx.fill();
        for (const [deg, grow] of [[want.start, 1], [head, 1.12]]) { // round ends; the leading one swells
          const [x, y] = spot(deg, OUTER - depth / 2);
          ctx.beginPath(); ctx.arc(x, y, (depth / 2) * grow, 0, Math.PI * 2); ctx.fill();
        }
      }
      for (const d of drops) { ctx.beginPath(); ctx.arc(d.x, d.y, d.r * amount, 0, Math.PI * 2); ctx.fill(); }
      drawn = true;
      return true;
    },
  };
}
