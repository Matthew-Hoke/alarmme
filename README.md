# alarmMe

An iPhone alarm for a semester of classes. Set it up **once a semester**: your classes, the
semester's dates and breaks, and how long you need before your first class. alarmMe works out each
weekday's alarm from that day's first class, so the 7-day schedule repeats all semester with no
resetting. There is **no snooze**: it rings, louder and louder, until you pass a wake-up check.

**Open it:** https://matthew-hoke.github.io/alarmme/ in Safari on your iPhone.

## How it works

- **Classes**: the first and last day of the semester, breaks (no alarms), and your classes
  (name, days, start time, room). Tap **+ Add a class**; tap a class to edit it. Or **Import from a
  calendar file (.ics)**: export your class schedule from your school portal or calendar app, pick
  the file, check the list and add it. The file is read on the phone; classes already there are skipped.
- **Week**: "Wake up [1 h 30] before my first class" sets every day at once. Each day shows **AUTO**
  (from its first class), **BY HAND** (a time you typed) or **OFF**.
- **Today** is a clock: a classic watch dial (minute track, hour markers, a date window, a sweeping
  seconds hand) with an **alarm hand** that points at your next alarm and a lime arc around the edge
  for the time left to sleep (when it's under 12 hours away). The small dial at 6 shows the weather.
  Under it: the time, the next alarm, **Set an alarm**, the weather, the next 7 days (tap: Week) and
  your recent alarms with your first-alarm streak.
- **Set an alarm**: tap the time to pick it; it's for today unless you pick another day (a time
  that's already gone today means tomorrow), and just that one day unless you switch on **Add to my
  week** (then that weekday's alarm, every week). A one-time alarm replaces that day's usual one;
  remove it on the next-alarm card or in Week. Or **type it** the way you'd say it: "fri 7am", "in 20
  min", "45 min before my first class", "every weekday at 7" (works offline; the keyboard's mic works too).
  For an alarm 3 to 12 hours away it also says whether that's near the end of a 90-minute sleep
  cycle if you fall asleep soon, or which times would be (an estimate; a web page can't read sleep).
- **Weather** (off until you pick a place): tap the weather card, then **Use my location** or search
  for your town. Today shows it now and **at your alarm time** ("Take an umbrella"), the alarm and done
  screens show it, and the good-morning voice says it. It comes from
  [Open-Meteo](https://open-meteo.com) (free, no account): alarmMe sends only the place rounded to
  about 10 km, never your name or schedule. The last forecast is kept on the phone, so it still shows
  with no internet. °F or °C in the same place.
- **Morning reading**: a thought for the start of the day, on Today and on the screen you see once
  you're up (when the alarm turns off, the voice reads it out, then says good morning), on **gratitude**, **hunger** (drive and
  discipline), **angst**, **sin** (doing wrong, and owning it) and **hope**. From the Stoics (Marcus
  Aurelius, Seneca, Epictetus), David Goggins, modern voices and myth (Camus' Sisyphus, Hermes via
  the Kybalion, Nietzsche, Dostoevsky, Frankl, Mister Rogers, Bruce Lee, Steve Jobs, Jocko Willink)
  and anime (Gurren Lagann, Vinland Saga, Attack on Titan, Fullmetal Alchemist, One Piece, Naruto).
  Tap **The story behind it** for what it's about, with a link to the full text where it's public
  domain. The Stoic quotes are word for word from public-domain translations (George Long, Elizabeth
  Carter, Richard Mott Gummere); modern and anime lines are short quotes, marked where translations
  differ; the stories are written for alarmMe. Pick themes and sources in Settings › Morning
  reading; **Another one** moves on for the day.
- **The alarm**: a short original song with an AI voice singing over it ("Rise and shine, wake up
  now…"), louder and more chaotic each time round, with the words on screen. The singing is part of
  the sound itself; the phone's own voice only says good night and good morning, never over the
  alarm (on iPhone it can cut the alarm's sound off).
- **Voice** (Settings): alarmMe uses the most natural voice the phone has. For a more human one,
  download a *Premium* or *Enhanced* voice on the iPhone (Settings › Accessibility › Spoken Content ›
  Voices › English) and pick it there.
- **Turning it off**: tap *I'm up*, then type a short check ("I am up for Calc II", small typos are
  fine), do the camera check (stand up, 3 hops) or **walk 30 steps** holding the phone (the motion
  sensor counts them; iPhone asks once; shaking doesn't count; it goes quiet while you keep walking).
  An emergency stop (hold 5 s) is always there and doesn't count toward the streak.
- **Good morning**: once it's off, the voice reads the morning reading, then the time, the weather,
  every class today with its room and your streak.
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
again (you changed your schedule) or update Clock (your alarm times changed). When the Shortcut opens
alarmMe it rings, except on days the Clock app can't know are off (a break, before or after the
semester), and a backup alarm after you've passed the check says you're already up. A one-time
alarm rings with the phone locked only if a Clock alarm goes off then, so make a one-time Clock alarm
for it too (Today says so when you set it).

Or tap **Lock in for tonight** in Settings and leave alarmMe on screen, plugged in, with the volume
up (it rings at the media volume): it rings by itself. While it waits, nothing plays as media, so the
lock screen doesn't show a music player.

### Keep alarmMe open: gentle wake-up and the amber night screen

With **Lock in for tonight** (Settings), alarmMe stays on screen and rings by itself. For the last
3, 5 or 10 minutes before the alarm (Settings; 5 by default, or off) a **gentle wake-up** plays: soft
sounds fade in, the screen turns from night to sunrise, and the phone taps faster. Then the alarm
rings as usual. The night screen glows **amber** instead of lime (less blue light; switch it off in
Settings). This only works while alarmMe is open: iPhone won't play sound from a locked page.

### Smart lights (optional)

The lock-screen setup lists times for a Home-app automation 15 minutes before each Clock alarm, so
smart lights can rise before you do. It isn't one of the four steps.

## Files

| File | What it does |
| --- | --- |
| `index.html`, `style.css`, `motion.css`, `app.js` | Screens, the alarm itself, and how it moves |
| `semester.js` | The semester schedule: classes → wake times, breaks, next alarm, Clock list, streak |
| `link.js` | The wake link that carries your setup to Safari |
| `why.js`, `hop.js` | Type check and camera check |
| `clock.js` | The clock face: hands, the alarm hand, the sleep arc |
| `weather.js` | The forecast from Open-Meteo: places, reading it, the weather at alarm time, advice |
| `quotes.js` | The morning reading: the quotes, their sources and stories, one a day |
| `nlp.js` | Typed alarms: "fri 7am", "in 20 min", "45 min before my first class" |
| `ics.js` | Classes from a calendar file (.ics) |
| `steps.js` | The walk check: steps from the motion sensor |
| `dawn.js` | The gentle wake-up: sounds, sunrise colours, taps |
| `radial.js` | Sleep-cycle estimates |
| `briefing.js` | What the voice says once you're up |
| `song.js`, `sounds.js`, `vocals.js` | The alarm song: its notes and words, the music and the AI singer (a vocoder) |
| `tools/make-vocals.mjs` | Makes `vocals.js`: says each sung word with Windows' built-in voice and keeps only its sound fingerprint |
| `fonts/bitter-latin.woff` | Bitter, the font for the morning reading (SIL Open Font License, `fonts/Bitter-OFL.txt`), cut down to Latin letters |
| `sw.js` | Offline copy of every app file |

No build step and no dependencies. Tests: `for t in test/*.mjs; do node $t; done` (logic) and
`node test/e2e/flow.mjs` (the whole app in headless Microsoft Edge, including the lock-screen setup,
offline use, the wake link, the weather, typed alarms, calendar import, the walk check and the gentle wake-up, with Open-Meteo answered locally so the tests never go
online). `node test/e2e/shots.mjs` saves iPhone-size screenshots.
