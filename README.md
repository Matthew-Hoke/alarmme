# alarmMe

An iPhone alarm for a semester of classes. Set it up **once a semester**: your classes, the
semester's dates and breaks, and how long you need before your first class. alarmMe works out each
weekday's alarm from that day's first class, so the 7-day schedule repeats all semester with no
resetting. There is **no snooze**: it rings, louder and louder, until you pass a wake-up check.

**Open it:** https://matthew-hoke.github.io/alarmme/ in Safari on your iPhone.

## How it works

- **Classes**: the first and last day of the semester, breaks (no alarms), and your classes
  (name, days, start time, room). Tap **+ Add a class**; tap a class to edit it.
- **Week**: "Wake up [1 h 30] before my first class" sets every day at once. Each day shows **AUTO**
  (from its first class), **BY HAND** (a time you typed) or **OFF**.
- **Today**: the next alarm (tap the time to change just that one), the next 7 days in a small
  strip (tap it to open Week), and your recent alarms with your first-alarm streak.
- **The alarm**: a short tune that comes round again louder and faster each time. Between rounds a
  calm voice says the time and your first class, then plainer and plainer instructions.
- **Turning it off**: tap *I'm up*, then type a short check ("I am up for Calc II", small typos are
  fine) or do the camera check (stand up, 3 hops). An emergency stop (hold 5 s) is always there and
  doesn't count toward the streak.
- **First-alarm streak**: alarm days in a row you were up within 6 minutes of the first alarm, before the
  backups. Weekends with no class and breaks don't break it.

## With the phone locked

iPhone only lets its own Clock app ring while the phone is locked; no web page can. alarmMe uses that:
Clock rings on the lock screen, you stop it, and a Shortcut opens alarmMe, which rings until you pass
the check. **Settings › Lock-screen alarm** walks you through it in four steps, once a semester:

1. **Add your classes.**
2. **Make the Clock alarms** it lists (one per wake-up time, with its days, plus two backups). Snooze off.
3. **Add the Shortcut**: Automation › Alarm › Is Stopped › Run Immediately, with *Set Volume* 100% and
   *Open URLs* with your alarmMe link (copy it there; it carries your whole schedule).
4. **Test it**: a Clock alarm 1 minute ahead, phone locked. This step ticks itself when it works.

The status on Today shows until all four are done, and comes back to tell you when to copy your link
again (you changed your schedule) or update Clock (your alarm times changed). On a break day alarmMe stays quiet; a
backup alarm after you've passed the check says you're already up.

Or tap **Lock in for tonight** in Settings and leave alarmMe on screen, plugged in, with the volume
up (it rings at the media volume): it rings by itself.

## Files

| File | What it does |
| --- | --- |
| `index.html`, `style.css`, `motion.css`, `app.js` | Screens, the alarm itself, and how it moves |
| `semester.js` | The semester schedule: classes → wake times, breaks, next alarm, Clock list, streak |
| `link.js` | The wake link that carries your setup to Safari |
| `why.js`, `hop.js`, `sounds.js` | Type check, camera check and the alarm tune |
| `sw.js` | Offline copy of every app file |

No build step and no dependencies. Tests: `for t in test/*.mjs; do node $t; done` (logic) and
`node test/e2e/flow.mjs` (the whole app in headless Microsoft Edge, including the lock-screen setup,
offline use and the wake link). `node test/e2e/shots.mjs` saves iPhone-size screenshots.
